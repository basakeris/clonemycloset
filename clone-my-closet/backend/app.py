"""FastAPI service for local clothing-photo background removal."""

from __future__ import annotations

import logging
import threading
from io import BytesIO
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
import numpy as np
from scipy.ndimage import binary_fill_holes
from rembg import new_session
from starlette.concurrency import run_in_threadpool

from .weather_api import router as weather_router


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 30_000_000
MODEL_NAME = "isnet-general-use"

app = FastAPI(title="Clone My Closet API", docs_url=None, redoc_url=None)
app.include_router(weather_router)
_model_session = None
_model_lock = threading.Lock()


def fill_garment_holes(mask: Image.Image) -> Image.Image:
    """Fill enclosed holes, keeping the model's soft edges outside the silhouette."""
    values = np.asarray(mask.convert("L")).copy()
    foreground = values >= 128
    holes = binary_fill_holes(foreground) & ~foreground
    values[holes] = 255
    return Image.fromarray(values)


def suspicious_mask(mask: Image.Image) -> bool:
    values = np.asarray(mask.convert("L"))
    fraction = float((values >= 128).mean())
    return fraction < 0.18 or fraction > 0.95


def remove_background(image_bytes: bytes) -> tuple[bytes, bool]:
    """Run rembg once per process and return a lossless transparent PNG."""
    global _model_session

    try:
        with Image.open(BytesIO(image_bytes)) as opened_image:
            if opened_image.width * opened_image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Görsel boyutu çok büyük. Daha küçük bir fotoğraf seçin.",
                )
            source_image = ImageOps.exif_transpose(opened_image).convert("RGBA")
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(
            status_code=400,
            detail="Geçerli bir JPG, PNG veya WEBP fotoğrafı seçin.",
        ) from error

    try:
        with _model_lock:
            if _model_session is None:
                logger.info("Loading rembg model: %s", MODEL_NAME)
                _model_session = new_session(MODEL_NAME)
            mask = fill_garment_holes(_model_session.predict(source_image.convert("RGB"))[0])
            warning = suspicious_mask(mask)
            # Keep the original RGB pixels, including prints and fabric texture.
            result_image = source_image.copy()
            result_image.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(source_image.getchannel("A")))))

        output = BytesIO()
        result_image.convert("RGBA").save(output, format="PNG", optimize=True)
        return output.getvalue(), warning
    except Exception as error:
        logger.exception("rembg failed to process an uploaded clothing photo")
        raise HTTPException(
            status_code=500,
            detail="Arka plan kaldırılamadı. Biraz sonra tekrar deneyin.",
        ) from error


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/api/remove-background")
async def remove_background_endpoint(file: UploadFile = File(...)) -> Response:
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Lütfen bir görsel dosyası seçin.")

    image_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    await file.close()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Seçilen dosya boş.")
    if len(image_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Fotoğraf en fazla 15 MB olabilir.",
        )

    transparent_png, warning = await run_in_threadpool(remove_background, image_bytes)
    return Response(
        content=transparent_png,
        media_type="image/png",
        headers={"Cache-Control": "no-store", "X-Mask-Warning": "1" if warning else "0"},
    )


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(PROJECT_ROOT / "index.html")


for folder in ("assets", "css", "js", "pages"):
    folder_path = PROJECT_ROOT / folder
    if folder_path.is_dir():
        app.mount(f"/{folder}", StaticFiles(directory=folder_path), name=folder)
