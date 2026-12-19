"""
One-off script to compress existing heavy images in MinIO in-place.

Usage inside Docker backend container:
  python -m scripts.compress_existing_minio --dry-run
  python -m scripts.compress_existing_minio
"""
import argparse
import io
import logging
import sys
from pathlib import Path

from minio import Minio

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings  # noqa: E402
from app.services.storage import storage_service  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("compress_existing_minio")


def main() -> None:
    parser = argparse.ArgumentParser(description="Compress existing MinIO images in-place.")
    parser.add_argument("--dry-run", action="store_true", help="Report savings without overwriting objects.")
    parser.add_argument("--min-savings-kb", type=int, default=10, help="Only overwrite if at least N KB is saved.")
    args = parser.parse_args()

    if not settings.STORAGE_ENDPOINT or not settings.STORAGE_ACCESS_KEY or not settings.STORAGE_SECRET_KEY:
        logger.error("MinIO credentials are not configured in environment.")
        sys.exit(1)

    client = Minio(
        settings.STORAGE_ENDPOINT,
        access_key=settings.STORAGE_ACCESS_KEY,
        secret_key=settings.STORAGE_SECRET_KEY,
        secure=settings.STORAGE_SECURE,
    )

    bucket = settings.STORAGE_BUCKET
    if not client.bucket_exists(bucket):
        logger.warning(f"Bucket '{bucket}' does not exist.")
        return

    total_before = 0
    total_after = 0
    updated_count = 0

    for obj in client.list_objects(bucket, recursive=True):
        key = obj.object_name
        ext = Path(key).suffix.lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp", ".avif", ".bmp"):
            continue

        resp = client.get_object(bucket, key)
        try:
            raw_bytes = resp.read()
        finally:
            resp.close()
            resp.release_conn()

        orig_size = len(raw_bytes)
        total_before += orig_size

        compressed_bytes, _ = storage_service.optimize_image_bytes(raw_bytes, key)
        new_size = len(compressed_bytes)

        saved_bytes = orig_size - new_size
        if saved_bytes < args.min_savings_kb * 1024:
            total_after += orig_size
            logger.info(f"SKIP {key}: {orig_size // 1024} KB (already optimal)")
            continue

        total_after += new_size
        updated_count += 1
        logger.info(
            f"{'[DRY-RUN] ' if args.dry_run else ''}COMPRESS {key}: "
            f"{orig_size // 1024} KB -> {new_size // 1024} KB (saved {saved_bytes // 1024} KB)"
        )

        if not args.dry_run:
            # Overwrite in-place with image/webp Content-Type so existing DB URLs stay valid
            client.put_object(
                bucket,
                key,
                io.BytesIO(compressed_bytes),
                length=new_size,
                content_type="image/webp",
            )

    saved_mb = (total_before - total_after) / (1024 * 1024)
    logger.info(
        f"Done. Processed={updated_count}, Total: {total_before / (1024 * 1024):.2f} MB -> "
        f"{total_after / (1024 * 1024):.2f} MB (saved {saved_mb:.2f} MB)"
    )


if __name__ == "__main__":
    main()
