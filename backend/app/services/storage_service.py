import io
import os
import uuid
from app.core.config import settings
from app.core.exceptions import AppError
from app.db.supabase import get_supabase
from PIL import Image, ImageOps, UnidentifiedImageError

SUPPORTED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"}
UNSUPPORTED_HEIF_EXTENSIONS = {".heic", ".heif"}


class StorageService:
    def __init__(self):
        self.bucket_name = "product-images"

        # Public URL prefix for Supabase storage
        self.public_url_base = f"{settings.SUPABASE_URL}/storage/v1/object/public/{self.bucket_name}"

    def generate_presigned_url(self, filename: str, content_type: str, folder: str = "products") -> dict:
        """
        Returns an upload URL that points to our own backend,
        so the frontend will send the file to us for processing.
        """
        normalized_type = (content_type or "").strip().lower()
        file_ext = os.path.splitext(filename or "")[1].lower()

        if file_ext in UNSUPPORTED_HEIF_EXTENSIONS or normalized_type in ("image/heic", "image/heif"):
            raise AppError(
                "HEIC/HEIF images are not currently supported on the server. Please convert to JPG, PNG, or WebP.",
                status_code=400,
            )

        is_allowed_mime = normalized_type.startswith("image/") or normalized_type in ("", "application/octet-stream")
        is_allowed_ext = file_ext in SUPPORTED_EXTENSIONS

        if not (is_allowed_mime and (normalized_type.startswith("image/") or is_allowed_ext)):
            raise AppError(
                "Only supported image files are allowed (JPG, JPEG, PNG, WebP, AVIF, GIF).",
                status_code=400,
            )

        ext = ".webp"
        unique_filename = f"{folder}/{uuid.uuid4().hex}{ext}"

        # If it's cms, we route to admin/cms, else admin/products
        if folder == "cms":
            upload_url = f"/admin/cms/upload/direct/{unique_filename}"
        else:
            upload_url = f"/admin/products/upload/direct/{unique_filename}"

        return {
            "upload_url": upload_url,
            "file_path": unique_filename,
            "public_url": f"{self.public_url_base}/{unique_filename}"
        }

    def process_and_upload_image(self, file_bytes: bytes, file_path: str):
        """
        Resize, normalize color mode/EXIF orientation, compress to WebP,
        and upload the image to Supabase Storage.
        Enforces a 10MB limit.
        """
        MAX_SIZE = 10 * 1024 * 1024 # 10MB
        if len(file_bytes) > MAX_SIZE:
            raise AppError("File size exceeds 10MB limit", status_code=400)

        try:
            with Image.open(io.BytesIO(file_bytes)) as opened:
                img = ImageOps.exif_transpose(opened)

                # Normalize color modes cleanly for WebP encoding
                if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                    img = img.convert("RGBA")
                elif img.mode != "RGB":
                    img = img.convert("RGB")

                max_width = 1200
                if img.width > max_width:
                    ratio = max_width / img.width
                    new_height = int(img.height * ratio)
                    img = img.resize((max_width, new_height), Image.Resampling.LANCZOS)

                output_buffer = io.BytesIO()
                img.save(output_buffer, format="WEBP", quality=85)
                compressed_bytes = output_buffer.getvalue()
        except UnidentifiedImageError:
            raise AppError(
                "Invalid or unsupported image format. Supported formats: JPG, JPEG, PNG, WebP, AVIF, GIF.",
                status_code=400,
            )
        except Exception as e:
            raise AppError(f"Error processing image: {str(e)}", status_code=400)
            
        supabase = get_supabase()
        try:
            res = supabase.storage.from_(self.bucket_name).upload(
                path=file_path,
                file=compressed_bytes,
                file_options={"content-type": "image/webp"}
            )
        except Exception as e:
            raise AppError(f"Failed to upload to storage: {str(e)}", status_code=400)

    def verify_object_exists(self, file_path: str) -> bool:
        """Verify that the object actually exists in Supabase Storage."""
        supabase = get_supabase()
        try:
            parts = file_path.split("/")
            if len(parts) == 2:
                folder, filename = parts
                files = supabase.storage.from_(self.bucket_name).list(folder)
                for f in files:
                    if f.get("name") == filename:
                        return True
            return False
        except Exception:
            return False

storage_service = StorageService()
