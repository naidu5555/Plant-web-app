"""Inference module: everything between "image bytes" and "probabilities".

The Flask layer (app.py) never touches the model or the preprocessing. It only calls
PlantModel.predict_bytes() and shows the result. This keeps the code that must match the
notebook in one place.

Preprocessing is identical to the notebook's evaluation transform
(torchvision Resize(256) -> CenterCrop(224) -> ToTensor); the ImageNet mean/std
normalisation and the final softmax (with the calibration temperature) are inside the
ONNX file, so this module only produces RGB values in 0..1.
"""
from __future__ import annotations

import io
import json
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "BMP"}


class InvalidImage(ValueError):
    """The upload is not a usable image. The message is safe to show to the user."""


@dataclass
class Prediction:
    label: str                      # e.g. "Tomato___early_blight"
    confidence: float               # calibrated probability of the top class, 0..1
    tier: str                       # "likely" | "possible" | "unsure"
    top3: list[tuple[str, float]]
    probs: np.ndarray = field(repr=False)
    ms_preprocess: float = 0.0
    ms_model: float = 0.0

    @property
    def ms_total(self) -> float:
        return self.ms_preprocess + self.ms_model


def pretty(label: str) -> tuple[str, str]:
    """'Tomato___early_blight' -> ('Tomato', 'Early blight')"""
    crop, _, cond = label.partition("___")
    cond = cond.replace("_", " ")
    return crop.replace("_", " "), (cond[:1].upper() + cond[1:]) if cond else ""


def _resized_size(w: int, h: int, short_target: int) -> tuple[int, int]:
    """Same rule as torchvision.transforms.Resize(int): shorter side -> target, long side truncated."""
    if w <= h:
        return short_target, int(short_target * h / w)
    return int(short_target * w / h), short_target


def preprocess(im: Image.Image, resize: int = 256, crop: int = 224) -> np.ndarray:
    """PIL image -> float32 array [1, 3, crop, crop], RGB, values 0..1."""
    im = ImageOps.exif_transpose(im).convert("RGB")      # phone rotation tag, drop alpha/palette
    nw, nh = _resized_size(im.width, im.height, resize)
    im = im.resize((nw, nh), Image.BILINEAR)              # torchvision uses PIL BILINEAR for PIL input
    top = int(round((nh - crop) / 2.0))                   # torchvision CenterCrop rule
    left = int(round((nw - crop) / 2.0))
    im = im.crop((left, top, left + crop, top + crop))
    arr = np.asarray(im, dtype=np.float32) / 255.0        # HWC
    return np.ascontiguousarray(arr.transpose(2, 0, 1))[None]


class PlantModel:
    def __init__(self, model_dir: str | Path):
        d = Path(model_dir)
        self.config = json.loads((d / "model_config.json").read_text(encoding="utf-8"))
        self.labels: list[str] = json.loads((d / self.config["labels_file"]).read_text(encoding="utf-8"))
        desc_file = d / "descriptions.json"
        self.descriptions: dict[str, str] = (
            json.loads(desc_file.read_text(encoding="utf-8")) if desc_file.exists() else {}
        )
        info_file = d / "disease_info.json"
        self.disease_info: dict[str, dict] = (
            json.loads(info_file.read_text(encoding="utf-8")) if info_file.exists() else {}
        )
        so = ort.SessionOptions()
        so.log_severity_level = 3
        self.session = ort.InferenceSession(
            str(d / self.config["onnx_file"]), so, providers=["CPUExecutionProvider"]
        )
        self.input_name = self.session.get_inputs()[0].name
        n_out = self.session.get_outputs()[0].shape[-1]
        if isinstance(n_out, int) and n_out != len(self.labels):
            raise RuntimeError(f"model has {n_out} outputs but labels.json has {len(self.labels)}")
        self.likely = float(self.config.get("likely_threshold", 0.70))
        self.possible = float(self.config.get("possible_threshold", 0.30))
        self.resize = int(self.config.get("resize", 256))
        self.crop = int(self.config.get("input_size", 224))

    # ---- public API -------------------------------------------------------------------
    def describe(self, label: str) -> str:
        if label.endswith("___healthy"):
            return ("No disease signs found. The model can also confuse healthy leaves of "
                    "similar-looking plants, so check the plant name as well.")
        return self.descriptions.get(label, "No description for this class yet.")

    def open_image(self, data: bytes) -> Image.Image:
        if not data:
            raise InvalidImage("The file is empty.")
        try:
            im = Image.open(io.BytesIO(data))
            fmt = im.format
            im.load()                                    # forces a real decode: catches truncated files
        except Image.DecompressionBombError:
            raise InvalidImage("The image is too large to process safely.") from None
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
            raise InvalidImage("This file is not a readable image. Upload a JPG, PNG, WEBP or BMP photo.") from None
        if fmt not in ALLOWED_FORMATS:
            raise InvalidImage(f"Unsupported image type ({fmt}). Upload a JPG, PNG, WEBP or BMP photo.")
        if min(im.size) < 32:
            raise InvalidImage("The image is too small (at least 32 pixels on the short side).")
        return im

    def predict_image(self, im: Image.Image) -> Prediction:
        t0 = time.perf_counter()
        x = preprocess(im, self.resize, self.crop)
        t1 = time.perf_counter()
        probs = self.session.run(None, {self.input_name: x})[0][0].astype(np.float64)
        t2 = time.perf_counter()
        order = np.argsort(-probs)
        top3 = [(self.labels[i], float(probs[i])) for i in order[:3]]
        conf = top3[0][1]
        tier = "likely" if conf >= self.likely else ("possible" if conf >= self.possible else "unsure")
        return Prediction(top3[0][0], conf, tier, top3, probs,
                          (t1 - t0) * 1000, (t2 - t1) * 1000)

    def predict_bytes(self, data: bytes) -> Prediction:
        return self.predict_image(self.open_image(data))
