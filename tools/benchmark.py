"""Time for one prediction on this computer's CPU (preprocessing + model), after a warm-up.

    python tools/benchmark.py [image]
"""
import os
import platform
import statistics as st
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from inference import PlantModel  # noqa: E402

MODEL_DIR = Path(os.environ.get("PLANT_MODEL_DIR", ROOT / "model"))

path = Path(sys.argv[1]) if len(sys.argv) > 1 else sorted((ROOT / "samples").glob("*.jp*g"))[0]
data = path.read_bytes()
model = PlantModel(MODEL_DIR)
for _ in range(5):
    model.predict_bytes(data)                              # warm-up (first call is slower)
runs = []
for _ in range(50):
    t = time.perf_counter(); p = model.predict_bytes(data); runs.append((time.perf_counter() - t) * 1000)
pre = p.ms_preprocess
print(f"CPU: {platform.processor() or platform.machine()} | {platform.system()} {platform.release()} | Python {platform.python_version()}")
print(f"model: {model.config['model_name']} | image: {path.name}")
print(f"one prediction (decode + preprocess + model), 50 runs: mean {st.mean(runs):.1f} ms | "
      f"median {st.median(runs):.1f} ms | min {min(runs):.1f} ms | max {max(runs):.1f} ms")
print(f"  of which model only (last run): {p.ms_model:.1f} ms")
