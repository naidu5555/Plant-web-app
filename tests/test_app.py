"""Run with:  python -m pytest -q
Uses the real model in ./model if present, otherwise a tiny stand-in so the routes and the
input validation are still tested."""
import io
import json
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

from app import create_app          # noqa: E402
from inference import preprocess     # noqa: E402


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    real = ROOT / "model" / "model_config.json"
    if real.exists() and (ROOT / "model" / json.loads(real.read_text())["onnx_file"]).exists():
        mdir = ROOT / "model"
    else:
        from make_dummy_model import build
        mdir = build(tmp_path_factory.mktemp("dummy"), [f"Crop{i}___cond{i}" for i in range(94)])
    app = create_app(mdir)
    app.config["TESTING"] = True
    return app.test_client()


def img_bytes(fmt="JPEG", size=(300, 200), color=(40, 140, 60)):
    b = io.BytesIO()
    Image.new("RGB", size, color).save(b, fmt)
    return b.getvalue()


def post(client, data, name, url="/api/predict"):
    return client.post(url, data={"image": (io.BytesIO(data), name)}, content_type="multipart/form-data")


def test_home_page(client):
    r = client.get("/")
    assert r.status_code == 200 and b"Plant Care" in r.data


def test_health(client):
    assert client.get("/health").get_json()["status"] == "ok"


def test_valid_jpeg_gives_probabilities(client):
    r = post(client, img_bytes(), "leaf.jpg")
    j = r.get_json()
    assert r.status_code == 200
    assert 0 < j["confidence"] <= 1 and len(j["top3"]) == 3
    assert j["tier"] in {"likely", "possible", "unsure"}


def test_valid_png_html_page(client):
    r = post(client, img_bytes("PNG"), "leaf.png", url="/predict")
    assert r.status_code == 200 and b"Top matches" in r.data and b"coursework demonstration" in r.data


def test_no_file(client):
    r = client.post("/api/predict", data={}, content_type="multipart/form-data")
    assert r.status_code == 400 and "No file" in r.get_json()["error"]


def test_empty_filename(client):
    r = client.post("/api/predict", data={"image": (io.BytesIO(b""), "")}, content_type="multipart/form-data")
    assert r.status_code == 400


def test_wrong_extension(client):
    r = post(client, b"hello", "notes.txt")
    assert r.status_code == 400 and "Unsupported file type" in r.get_json()["error"]


def test_empty_file(client):
    r = post(client, b"", "leaf.jpg")
    assert r.status_code == 400 and "empty" in r.get_json()["error"]


def test_text_renamed_to_jpg(client):
    r = post(client, b"this is not an image at all", "fake.jpg")
    assert r.status_code == 400 and "not a readable image" in r.get_json()["error"]


def test_truncated_image(client):
    data = img_bytes(size=(600, 600))
    r = post(client, data[: len(data) // 2], "cut.jpg")
    assert r.status_code == 400


def test_tiny_image(client):
    r = post(client, img_bytes(size=(10, 10)), "tiny.png")
    assert r.status_code == 400 and "too small" in r.get_json()["error"]


def test_too_large(client):
    r = post(client, b"0" * (11 * 1024 * 1024), "big.jpg")
    assert r.status_code == 413


def test_html_form_shows_message_not_crash(client):
    r = post(client, b"nope", "x.txt", url="/predict")
    assert r.status_code == 400 and b"Unsupported file type" in r.data


def test_preprocess_shape_and_range():
    x = preprocess(Image.new("RGB", (640, 480), (255, 0, 128)))
    assert x.shape == (1, 3, 224, 224) and x.dtype == np.float32
    assert 0.0 <= x.min() and x.max() <= 1.0
    assert abs(float(x[0, 0].mean()) - 1.0) < 1e-6          # red channel of (255,0,128)


@pytest.mark.parametrize("url", ["/", "/diagnose", "/library", "/tips", "/garden", "/reminders", "/settings"])
def test_pages_load(client, url):
    assert client.get(url).status_code == 200


def test_library_search_and_detail(client):
    r = client.get("/library?q=zzzznomatch")
    assert r.status_code == 200 and b"No match" in r.data
    label = json.loads((ROOT / "model" / "labels.json").read_text())[0] if (ROOT / "model" / "labels.json").exists() else "Crop0___cond0"
    assert client.get(f"/library/{label}").status_code in (200, 404)   # 404 only for the stand-in model's own labels


def test_unknown_disease_is_404_page(client):
    r = client.get("/library/not_a_class")
    assert r.status_code == 404 and b"does not exist" in r.data
