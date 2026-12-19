import asyncio
import ftplib
import io
import json
import logging
import mimetypes
from pathlib import Path
import re
import time
from typing import Tuple
import uuid

try:
    from minio import Minio
except ImportError:
    Minio = None

from app.core.config import settings

logger = logging.getLogger("sage.storage")


class StorageService:
    def __init__(self):
        self.enabled = settings.STORAGE_ENABLED
        self.storage_type = settings.STORAGE_TYPE.lower()
        self.host = settings.STORAGE_HOST
        self.port = settings.STORAGE_PORT
        self.username = settings.STORAGE_USERNAME
        self.password = settings.STORAGE_PASSWORD
        self.base_path = settings.STORAGE_BASE_PATH.strip("/")
        self.cdn_url = settings.STORAGE_CDN_URL.rstrip("/")
        self.endpoint = settings.STORAGE_ENDPOINT
        self.access_key = settings.STORAGE_ACCESS_KEY
        self.secret_key = settings.STORAGE_SECRET_KEY
        self.bucket = settings.STORAGE_BUCKET
        self.secure = settings.STORAGE_SECURE
        self._bucket_ready = False

    def generate_safe_filename(self, original_filename: str, default_stem: str = "media") -> str:
        """Sanitizes filename and appends timestamp + unique hash, preserving original extension."""
        p = Path(original_filename)
        original_stem = p.stem.lower()
        ext = p.suffix.lower() if p.suffix else ".webp"
        if ext not in (".webp", ".jpg", ".jpeg", ".png", ".gif", ".avif"):
            ext = ".webp"
        safe_stem = re.sub(r"[^a-z0-9_-]", "-", original_stem)
        safe_stem = re.sub(r"-+", "-", safe_stem).strip("-") or default_stem
        unique_suffix = f"{int(time.time() * 1000)}-{uuid.uuid4().hex[:8]}"
        return f"{safe_stem}-{unique_suffix}{ext}"

    def optimize_image_bytes(
        self,
        file_content: bytes,
        filename: str,
        max_dimension: int = 1600,
        quality: int = 82,
    ) -> Tuple[bytes, str]:
        """
        Server-side image normalization & compression to WebP using Pillow.
        Ensures heavy client uploads (e.g. 2MB+ photos or Safari uploads) are
        resized and compressed regardless of browser support.
        """
        ext = Path(filename).suffix.lower()
        if ext in (".svg", ".gif"):
            return file_content, filename

        try:
            from PIL import Image, ImageOps
        except ImportError:
            logger.warning("Pillow not installed; skipping server-side image compression.")
            return file_content, filename

        try:
            with Image.open(io.BytesIO(file_content)) as img:
                img = ImageOps.exif_transpose(img)
                if img.mode in ("P", "LA"):
                    img = img.convert("RGBA")
                elif img.mode not in ("RGB", "RGBA"):
                    img = img.convert("RGB")

                width, height = img.size
                longest = max(width, height)
                if longest > max_dimension:
                    scale = max_dimension / float(longest)
                    new_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
                    img = img.resize(new_size, Image.Resampling.LANCZOS)

                out = io.BytesIO()
                img.save(out, format="WEBP", quality=quality, method=4)
                compressed = out.getvalue()

                if 0 < len(compressed) < len(file_content) or ext != ".webp":
                    webp_name = f"{Path(filename).stem}.webp"
                    logger.info(
                        f"Compressed {filename} ({len(file_content)} -> {len(compressed)} bytes)"
                    )
                    return compressed, webp_name
        except Exception as exc:
            logger.warning(f"Server-side image compression failed for {filename}: {exc}")

        return file_content, filename

    def _sync_ftp_upload(self, file_content: bytes, filename: str, subfolder: str = "products") -> str:
        """Synchronous worker that connects to FTP and writes file."""
        ftp = ftplib.FTP(timeout=15)
        try:
            logger.info(f"Connecting to FTP storage server {self.host}:{self.port}...")
            ftp.connect(self.host, self.port)
            ftp.login(self.username, self.password)
            ftp.set_pasv(True)

            # Build remote directory segments (e.g. ['public_html', 'products'])
            segments = [seg for seg in self.base_path.split("/") if seg]
            # If base_path does not already end with subfolder, append it
            if subfolder and (not segments or segments[-1] != subfolder):
                segments.append(subfolder)

            for segment in segments:
                try:
                    ftp.cwd(segment)
                except Exception:
                    # Directory might not exist, create it then cwd
                    try:
                        ftp.mkd(segment)
                    except Exception as mkd_err:
                        logger.debug(f"Directory {segment} may already exist or cannot be created: {mkd_err}")
                    ftp.cwd(segment)

            # Store the binary content
            bio = io.BytesIO(file_content)
            ftp.storbinary(f"STOR {filename}", bio)
            logger.info(f"Successfully uploaded {filename} to FTP server at {'/'.join(segments)}")

            # Construct public CDN URL
            public_url = f"{self.cdn_url}/{subfolder}/{filename}"
            return public_url
        finally:
            try:
                ftp.quit()
            except Exception:
                pass

    def _sync_minio_upload(self, file_content: bytes, filename: str, subfolder: str = "products") -> str:
        """Synchronous worker that uploads file to MinIO S3-compatible storage."""
        client = Minio(
            self.endpoint,
            access_key=self.access_key,
            secret_key=self.secret_key,
            secure=self.secure,
        )

        if not self._bucket_ready:
            if not client.bucket_exists(self.bucket):
                client.make_bucket(self.bucket)
                logger.info(f"Created MinIO bucket '{self.bucket}'")

            public_read_policy = {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Effect": "Allow",
                        "Principal": {"AWS": ["*"]},
                        "Action": ["s3:GetObject"],
                        "Resource": [f"arn:aws:s3:::{self.bucket}/*"],
                    }
                ],
            }
            client.set_bucket_policy(self.bucket, json.dumps(public_read_policy))
            self._bucket_ready = True

        object_name = f"{subfolder.strip('/')}/{filename}" if subfolder else filename
        content_type, _ = mimetypes.guess_type(filename)
        content_type = content_type or "image/webp"

        bio = io.BytesIO(file_content)
        client.put_object(
            self.bucket,
            object_name,
            bio,
            length=len(file_content),
            content_type=content_type,
        )
        logger.info(f"Successfully uploaded {object_name} to MinIO bucket '{self.bucket}'")
        return f"{self.cdn_url}/{self.bucket}/{object_name}"

    def _sync_local_upload(self, file_content: bytes, filename: str, subfolder: str = "products") -> str:
        """Fallback to local disk storage if FTP is disabled or fails."""
        backend_dir = Path(__file__).resolve().parents[2]
        target_dir = backend_dir / "public" / "images" / subfolder
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / filename

        with open(target_path, "wb") as f:
            f.write(file_content)

        logger.info(f"Stored file locally at {target_path}")
        return f"/images/{subfolder}/{filename}"

    async def upload_file(self, file_content: bytes, filename: str, subfolder: str = "products") -> str:
        """Uploads file to MinIO, FTP, or falls back to local storage."""
        if self.enabled and self.storage_type in ("minio", "s3") and self.endpoint and self.access_key and self.secret_key:
            try:
                return await asyncio.to_thread(self._sync_minio_upload, file_content, filename, subfolder)
            except Exception as exc:
                logger.error(f"MinIO upload failed for {filename}: {exc}. Falling back to local storage.")
                return await asyncio.to_thread(self._sync_local_upload, file_content, filename, subfolder)
        elif self.enabled and self.host and self.username and self.storage_type == "ftp":
            try:
                return await asyncio.to_thread(self._sync_ftp_upload, file_content, filename, subfolder)
            except Exception as exc:
                logger.error(f"FTP upload failed for {filename}: {exc}. Falling back to local storage.")
                return await asyncio.to_thread(self._sync_local_upload, file_content, filename, subfolder)
        else:
            return await asyncio.to_thread(self._sync_local_upload, file_content, filename, subfolder)


storage_service = StorageService()

