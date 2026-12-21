"""Local cutout (background removal) with BRIA RMBG-1.4 ONNX via onnxruntime.

Usage:
    python tools/cutout.py <input.jpg/png> <output.png> [--model path] [--feather 0.6] [--shift-edge 0]

No network needed once the model is present (tools/fetch_model.py downloads it).
"""
import argparse
import os
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_MODEL = os.path.join(ROOT, ".models", "models", "bria-rmbg", "model.onnx")

_session = None


def get_session(model_path=DEFAULT_MODEL):
    global _session
    if _session is None:
        if not os.path.exists(model_path):
            raise FileNotFoundError(
                f"model not found: {model_path}\nrun: python tools/fetch_model.py "
                "https://hf-mirror.com/briaai/RMBG-1.4/resolve/main/onnx/model.onnx "
                ".models/models/bria-rmbg/model.onnx 12"
            )
        so = ort.SessionOptions()
        so.log_severity_level = 3
        _session = ort.InferenceSession(model_path, sess_options=so, providers=["CPUExecutionProvider"])
    return _session


def predict_mask(img: Image.Image, model_path=DEFAULT_MODEL) -> Image.Image:
    """Return an 'L' alpha mask at the original image size (0..255)."""
    sess = get_session(model_path)
    rgb = img.convert("RGB")
    w, h = rgb.size
    x = np.asarray(rgb.resize((1024, 1024), Image.LANCZOS), dtype=np.float32) / 255.0
    x = (x - 0.5) / 1.0
    x = np.transpose(x, (2, 0, 1))[None].astype(np.float32)
    name = sess.get_inputs()[0].name
    out = sess.run(None, {name: x})[0]
    m = out[0][0]
    mn, mx = float(m.min()), float(m.max())
    m = (m - mn) / (mx - mn + 1e-8)
    mask = Image.fromarray((m * 255).clip(0, 255).astype(np.uint8), "L").resize((w, h), Image.LANCZOS)
    return mask


def refine_mask(mask: Image.Image, feather: float = 0.6, shift_edge: int = 0) -> Image.Image:
    """Clean alpha: optional edge shrink/grow, light blur, keep blacks/whites solid."""
    if shift_edge:
        # positive grows the figure, negative shrinks it (removes halo)
        k = abs(int(shift_edge)) * 2 + 1
        mask = mask.filter(ImageFilter.MaxFilter(k) if shift_edge > 0 else ImageFilter.MinFilter(k))
    if feather > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(feather))
    arr = np.asarray(mask, dtype=np.float32) / 255.0
    # contrast curve to keep edges crisp
    arr = np.clip((arr - 0.06) / 0.88, 0, 1)
    return Image.fromarray((arr * 255).astype(np.uint8), "L")


def cutout(src_path, out_path, model_path=DEFAULT_MODEL, feather=0.6, shift_edge=0, crop=False):
    img = Image.open(src_path)
    alpha = refine_mask(predict_mask(img, model_path), feather, shift_edge)
    rgba = img.convert("RGB").convert("RGBA")
    rgba.putalpha(alpha)
    if crop:
        bbox = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    rgba.save(out_path)
    return rgba


def subject_bbox(png_path, thresh=32):
    im = Image.open(png_path).convert("RGBA")
    a = im.split()[-1].point(lambda v: 255 if v > thresh else 0)
    return im.size, a.getbbox()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--feather", type=float, default=0.6)
    ap.add_argument("--shift-edge", type=int, default=0)
    ap.add_argument("--crop", action="store_true")
    a = ap.parse_args()
    im = cutout(a.src, a.out, a.model, a.feather, a.shift_edge, a.crop)
    size, bbox = subject_bbox(a.out)
    print(f"saved {a.out} {im.size} bbox={bbox}")
