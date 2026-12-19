import pytest
from app.services.storage import StorageService


def test_generate_safe_filename():
    service = StorageService()
    name = service.generate_safe_filename("پیراهن ابریشم زنانه_v1.PNG", default_stem="product")
    assert name.endswith(".png")
    assert "v1" in name or "product" in name


@pytest.mark.asyncio
async def test_local_fallback_when_disabled():
    service = StorageService()
    service.enabled = False
    content = b"Local storage fallback test"
    filename = "test-fallback-image.webp"
    url = await service.upload_file(content, filename, subfolder="test")
    assert url == f"/images/test/{filename}"


@pytest.mark.asyncio
async def test_minio_upload_success(monkeypatch):
    calls = {}

    class DummyMinio:
        def __init__(self, endpoint, access_key, secret_key, secure):
            calls["init"] = (endpoint, access_key, secret_key, secure)

        def bucket_exists(self, bucket):
            return False

        def make_bucket(self, bucket):
            calls["make_bucket"] = bucket

        def set_bucket_policy(self, bucket, policy):
            calls["policy_bucket"] = bucket

        def put_object(self, bucket, object_name, data, length, content_type):
            calls["put_object"] = (bucket, object_name, length, content_type)

    monkeypatch.setattr("app.services.storage.Minio", DummyMinio)

    service = StorageService()
    service.enabled = True
    service.storage_type = "minio"
    service.endpoint = "minio:9000"
    service.access_key = "testkey"
    service.secret_key = "testsecret"
    service.bucket = "keras-media"
    service.cdn_url = "https://dl.kerass.ir"

    url = await service.upload_file(b"webp-bytes", "coat.webp", subfolder="products")
    assert url == "https://dl.kerass.ir/keras-media/products/coat.webp"
    assert calls["make_bucket"] == "keras-media"
    assert calls["put_object"] == ("keras-media", "products/coat.webp", 10, "image/webp")


def test_optimize_image_bytes_skips_svg_and_falls_back_safely():
    service = StorageService()
    svg_bytes = b"<svg></svg>"
    out_bytes, out_name = service.optimize_image_bytes(svg_bytes, "logo.svg")
    assert out_bytes == svg_bytes
    assert out_name == "logo.svg"

    raw_bytes = b"not-a-real-image"
    out_bytes2, out_name2 = service.optimize_image_bytes(raw_bytes, "photo.jpg")
    assert out_bytes2 == raw_bytes
    assert out_name2 == "photo.jpg"

