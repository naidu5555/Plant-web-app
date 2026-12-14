# Plant Care - plant disease check (Flask)

A small web application that takes a leaf photo in the browser and returns the most likely
crop/condition (94 classes), a calibrated confidence and the three best matches. It runs fully offline
on the CPU using an ONNX model exported from the training notebook.

```
browser  ->  Flask route (app.py)  ->  inference module (inference.py)  ->  ONNX model (model/)
```

## Run it

Windows (PowerShell):

```powershell
git clone <your-repo-url> plant_web
cd plant_web
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

macOS / Linux: replace the activate line with `source .venv/bin/activate`.

Open http://127.0.0.1:5000. Pages: Home, Diagnose (upload, webcam or phone camera), Garden (saved plants and scan
history), Reminders, Care tips with a searchable disease library, and Settings. Plants and reminders are saved in the
browser (localStorage); only the photo you analyse is sent to the server.

## Model files (copy from the Colab export)

Run `notebook_export_cell.py` in Colab. It writes a `web_artifacts` folder on Google Drive. Copy into this project:

| from `web_artifacts/` | to |
|---|---|
| `plant_effnet_lite0.onnx`, `labels.json`, `model_config.json`, `reference_probs.json` | `model/` |
| `samples/*.jpg` | `samples/` |

`model/descriptions.json` (one-line descriptions) is already included.

## Tests and evidence

```powershell
python -m pytest -q                  # routes + invalid-input handling (23 tests)
python tools/parity_check.py         # notebook vs application probabilities on the same 3 images
python tools/benchmark.py            # time for one prediction on this CPU
```

Without the real model files, `pytest` uses a tiny stand-in model (so the routes and input validation are
still tested); `parity_check.py` and `benchmark.py` need the real files.

## Project layout

```
app.py                  Flask routes: pages, /predict (HTML), /api/predict (JSON), /health, error handlers
inference.py            image checks, preprocessing, ONNX Runtime session, thresholds
content.py              general care tips (same text as the Android app)
model/                  ONNX weights, labels.json, model_config.json, descriptions.json, disease_info.json, reference_probs.json
templates/, static/     pages, "Botanical Glass" styling, app.js (garden, reminders, webcam), background images
samples/                images for the parity check
tests/                  pytest suite
tools/                  parity_check.py, benchmark.py, make_dummy_model.py (tests only)
notebook_export_cell.py the Colab code that writes the artefacts
```

## Limits (honest statement)

- Coursework demonstration, not a diagnostic tool. Confirm any result on the plant and with a local extension office.
- The model must choose one of 94 classes: a plant or problem it was not trained on still gets an answer, usually with low confidence.
- Measured top-1 accuracy of the shipped model: PlantVillage 98.6 % (lab photos), PlantWild 69.0 % and PlantDoc 55.3 % (field photos).

## Not included in this repository

`plant_convnext_f32.tflite` (112 MB, the larger ConvNeXt-Tiny model used by the Android app) exceeds GitHub's 100 MB file limit and is not needed for the web app, which uses the 14 MB `plant_effnet_lite0.onnx`.

## Look and feel

The app ships with three looks, chosen in **Settings > Appearance** (stored in the browser):

- **Natural** (default): forest greens, soft light, slowly growing plants in the background and a small 3D plant on the home page (three.js, bundled in `static/vendor`, so it works offline).
- **Neon**: the same effects with glowing colours.
- **Classic**: the plain, fast style.

The themes are decoration only; the model code is identical in all three. At a "Not sure" result the app does not offer "Save to My Garden".
