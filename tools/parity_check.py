"""Parity check: do the notebook and this application give the same probabilities?

The notebook cell (see notebook_export_cell.py) saves model/reference_probs.json:
for each sample image, the 94 probabilities computed in PyTorch. This script runs the SAME image
files through the Flask application's inference module and compares.

    python tools/parity_check.py
"""
import json
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from inference import PlantModel  # noqa: E402

MODEL_DIR = Path(os.environ.get("PLANT_MODEL_DIR", ROOT / "model"))

model = PlantModel(MODEL_DIR)
ref = json.loads((MODEL_DIR / "reference_probs.json").read_text())
ok_all = True
print(f"model: {model.config['model_name']}")
print(f"{'image':14s} {'top-1 (notebook)':34s} {'top-1 (app)':34s} max|diff|  3-decimals")
for name, r in ref.items():
    p_nb = np.array(r["probs"], dtype=np.float64)
    pred = model.predict_bytes((ROOT / "samples" / name).read_bytes())
    d = float(np.abs(p_nb - pred.probs).max())
    same = model.labels[int(p_nb.argmax())] == pred.label
    three = bool(np.all(np.round(p_nb, 3) == np.round(pred.probs, 3)))
    ok_all &= same and d < 5e-3
    nb_top = f"{model.labels[int(p_nb.argmax())]} {p_nb.max():.3f}"
    ap_top = f"{pred.label} {pred.confidence:.3f}"
    print(f"{name:14s} {nb_top:34s} {ap_top:34s} {d:.6f}  {'identical' if three else 'differs'}")
print("PARITY OK" if ok_all else "PARITY FAILED")
sys.exit(0 if ok_all else 1)
