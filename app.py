"""Flask application: web routes only. All model logic lives in inference.py."""
import base64
import io
import logging
import os
from pathlib import Path

from flask import Flask, abort, jsonify, render_template, request
from werkzeug.exceptions import RequestEntityTooLarge

import content
from inference import InvalidImage, PlantModel, pretty

BASE = Path(__file__).resolve().parent
MODEL_DIR = Path(os.environ.get("PLANT_MODEL_DIR", BASE / "model"))
MAX_UPLOAD_MB = 10
ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}

FUNGICIDE_CAUTION = (
    "Sprays work best as protection at the first spots, and lose effect once many leaves are yellow. "
    "Alternate chemical families to slow resistance. Read and follow the product label (protective "
    "clothing, keep away from water: several are toxic to fish). Approved products differ by country: "
    "check your local agriculture office."
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("plantweb")


def create_app(model_dir: Path = MODEL_DIR) -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024
    model = PlantModel(model_dir)            # loaded ONCE at start-up, shared by all requests
    log.info("model loaded: %s (%d classes)", model.config["model_name"], len(model.labels))

    STATEMENT = (
        "This is a coursework demonstration, not a diagnostic tool. It matches a leaf photo to one of "
        f"{len(model.labels)} known crop/condition classes and cannot recognise anything else. "
        "Confirm any result on the plant and with a local agriculture or extension office before acting."
    )

    def view(template, status=200, **kw):
        return render_template(template, model_name=model.config["model_name"],
                               n_classes=len(model.labels), statement=STATEMENT,
                               config=model.config, **kw), status

    def diagnose_page(status=200, result=None, error=None):
        return view("diagnose.html", status, result=result, error=error, photo_tips=content.PHOTO_TIPS)

    def disease_sections(label):
        """Everything we can truthfully say about a class: description, verified info (if any), general tips."""
        info = model.disease_info.get(label)
        if info and info.get("caution") == "FUNGICIDE":
            info = {**info, "caution": FUNGICIDE_CAUTION}
        return {
            "description": model.describe(label),
            "info": info,
            "healthy": label.endswith("___healthy"),
            "general": content.GENERAL_PRACTICES,
        }

    # ---- pages ------------------------------------------------------------------------------
    @app.get("/")
    def home():
        return view("home.html", active="home", daily_tips=content.DAILY_TIPS)

    @app.get("/diagnose")
    def diagnose():
        return diagnose_page()

    @app.get("/library")
    def library():
        q = request.args.get("q", "").strip().lower()
        items = []
        for l in model.labels:
            crop, cond = pretty(l)
            name = f"{crop} - {cond}" if cond else crop
            if q and q not in name.lower() and q not in model.describe(l).lower():
                continue
            items.append({"label": l, "name": name, "healthy": l.endswith("___healthy")})
        return view("library.html", active="tips", items=items, q=request.args.get("q", ""))

    @app.get("/library/<label>")
    def disease(label):
        if label not in model.labels:
            abort(404)
        crop, cond = pretty(label)
        return view("disease.html", active="tips", label=label, crop=crop, cond=cond,
                    sec=disease_sections(label))

    @app.get("/tips")
    def tips():
        return view("tips.html", active="tips", topics=content.CARE_TOPICS, photo_tips=content.PHOTO_TIPS)

    @app.get("/garden")
    def garden():
        return view("garden.html", active="garden")

    @app.get("/reminders")
    def reminders():
        return view("reminders.html", active="garden")

    @app.get("/settings")
    def settings():
        return view("settings.html", active="settings")

    @app.get("/health")
    def health():
        return jsonify(status="ok", model=model.config["model_name"], classes=len(model.labels))

    # ---- prediction ---------------------------------------------------------------------------
    def read_upload():
        """Returns (filename, bytes) or raises InvalidImage with a user-facing message."""
        f = request.files.get("image")
        if f is None:
            raise InvalidImage("No file was sent. Choose an image first.")
        if not f.filename:
            raise InvalidImage("No file was chosen. Choose an image first.")
        ext = Path(f.filename).suffix.lower()
        if ext not in ALLOWED_EXT:
            raise InvalidImage(
                f"Unsupported file type '{ext or 'none'}'. Upload a JPG, PNG, WEBP or BMP image.")
        return f.filename, f.read()

    @app.post("/predict")
    def predict():
        try:
            name, data = read_upload()
            im = model.open_image(data)
            pred = model.predict_image(im)
        except InvalidImage as e:
            log.info("rejected upload: %s", e)
            return diagnose_page(400, error=str(e))
        crop, cond = pretty(pred.label)
        thumb = im.convert("RGB")
        thumb.thumbnail((640, 640))
        buf = io.BytesIO()
        thumb.save(buf, "JPEG", quality=85)
        preview = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
        result = {
            "filename": name,
            "preview": preview,
            "label": pred.label,
            "crop": crop,
            "condition": cond,
            "healthy": pred.label.endswith("___healthy"),
            "confidence": round(pred.confidence * 100),
            "tier": pred.tier,
            "top3": [{"label": l, "name": " - ".join(p for p in pretty(l) if p), "pct": round(p * 100, 1)}
                     for l, p in pred.top3],
            "ms": round(pred.ms_total, 1),
            "sections": disease_sections(pred.label),
            "others": [{"name": " - ".join(p for p in pretty(l) if p), "description": model.describe(l)}
                       for l, _ in pred.top3[1:]],
        }
        log.info("predicted %s %.3f (%s) in %.1f ms", pred.label, pred.confidence, pred.tier, pred.ms_total)
        return diagnose_page(result=result)

    @app.post("/api/predict")
    def api_predict():
        """Same model, JSON output. Used by the tests and for quick scripting."""
        try:
            _, data = read_upload()
            pred = model.predict_bytes(data)
        except InvalidImage as e:
            return jsonify(error=str(e)), 400
        return jsonify(
            label=pred.label,
            confidence=pred.confidence,
            tier=pred.tier,
            top3=[{"label": l, "probability": p} for l, p in pred.top3],
            milliseconds=round(pred.ms_total, 2),
        )

    # ---- errors -------------------------------------------------------------------------------
    def api_or_page(msg, status):
        if request.path.startswith("/api/"):
            return jsonify(error=msg), status
        if request.path == "/predict":
            return diagnose_page(status, error=msg)
        return view("error.html", status, message=msg)

    @app.errorhandler(RequestEntityTooLarge)
    def too_large(_e):
        return api_or_page(f"The file is larger than {MAX_UPLOAD_MB} MB. Upload a smaller photo.", 413)

    @app.errorhandler(404)
    def not_found(_e):
        return api_or_page("That page does not exist.", 404)

    @app.errorhandler(Exception)
    def unexpected(e):
        log.exception("unexpected error")
        return api_or_page("Something went wrong while processing the image. Try another photo.", 500)

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5000, debug=False)
