# ==== COLAB CELL: export everything the web application needs =========================================
# Run in the Colab notebook after training/calibration. Writes ONE folder, web_artifacts/, on Drive:
#   plant_effnet_lite0.onnx   weights + preprocessing (ImageNet normalisation) + softmax with the
#                             calibration temperature, as a single file
#   labels.json               the 94 class names, in the model's output order
#   model_config.json         input size, resize, thresholds, temperature, model name, measured accuracy
#   samples/*.jpg             three images used for the parity check
#   reference_probs.json      the notebook's 94 probabilities for those images (PyTorch)
from google.colab import drive
drive.mount('/content/drive')
!pip install -q timm onnx onnxruntime

import json, os, shutil
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F, timm
import onnxruntime as ort
import torchvision.transforms as T
from PIL import Image

base = "/content/drive/MyDrive/plant_project"
out = f"{base}/web_artifacts"; os.makedirs(f"{out}/samples", exist_ok=True)

labels = json.load(open(f"{base}/labels.json")); NUM = len(labels)          # order == model output order
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
T_cal = json.load(open(f"{base}/calibration.json"))["temperature"]           # fitted on PlantWild validation

net = timm.create_model("efficientnet_lite0.ra_in1k", pretrained=False, num_classes=NUM)
net.load_state_dict(torch.load(f"{base}/effnet_lite0_kd_best.pt", map_location="cpu"))

class Deployed(nn.Module):
    """Input RGB 0..1 NCHW 224x224 -> calibrated probabilities. Normalisation lives INSIDE the file."""
    def __init__(self, net, T):
        super().__init__()
        self.net = net.eval(); self.T = T
        self.register_buffer("mean", torch.tensor(MEAN).view(1, 3, 1, 1))
        self.register_buffer("std",  torch.tensor(STD).view(1, 3, 1, 1))
    def forward(self, x):
        return F.softmax(self.net((x - self.mean) / self.std) / self.T, dim=1)

dep = Deployed(net, T_cal).eval()
onnx_path = f"{out}/plant_effnet_lite0.onnx"
dummy = torch.rand(1, 3, 224, 224)
try:
    torch.onnx.export(dep, dummy, onnx_path, input_names=["image"], output_names=["probs"],
                      opset_version=17, dynamo=False)
except TypeError:
    torch.onnx.export(dep, dummy, onnx_path, input_names=["image"], output_names=["probs"], opset_version=17)

json.dump(labels, open(f"{out}/labels.json", "w"), indent=1)
json.dump({
    "model_name": "EfficientNet-Lite0 (distilled from ConvNeXt-Tiny)",
    "onnx_file": "plant_effnet_lite0.onnx",
    "labels_file": "labels.json",
    "input_size": 224, "resize": 256,
    "input_format": "float32 NCHW RGB 0..1 (normalisation inside the model)",
    "temperature": T_cal,
    "likely_threshold": 0.70, "possible_threshold": 0.30,
    "training_data": "PlantVillage + PlantWild (train) ; PlantDoc held out for testing only",
    "test_accuracy_top1": {"PlantVillage": 0.986, "PlantWild": 0.690, "PlantDoc": 0.553},
}, open(f"{out}/model_config.json", "w"), indent=1)

# ---- parity reference: 3 images, the notebook's own pipeline (torchvision) on the ORIGINAL files ----
src = f"{base}/app_test_images"                       # eight saved test photos from earlier
names = ["test0.jpg", "test1.jpg", "test2.jpg"]      # <- change these to any three images you like
tf = T.Compose([T.Resize(256), T.CenterCrop(224), T.ToTensor()])
sess = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
ref = {}
for n in names:
    shutil.copy(f"{src}/{n}", f"{out}/samples/{n}")
    with Image.open(f"{src}/{n}") as im:
        x = tf(im.convert("RGB"))[None]
    with torch.no_grad():
        p_torch = dep(x).numpy()[0].astype(np.float64)
    p_onnx = sess.run(None, {"image": x.numpy()})[0][0]
    print(f"{n}: top-1 {labels[p_torch.argmax()]} {p_torch.max():.4f} | torch vs ONNX max diff {np.abs(p_torch - p_onnx).max():.2e}")
    ref[n] = {"top1": labels[int(p_torch.argmax())], "probs": p_torch.tolist()}
json.dump(ref, open(f"{out}/reference_probs.json", "w"))
print("\nWritten to", out, ":", sorted(os.listdir(out)), "| ONNX size:", round(os.path.getsize(onnx_path) / 1e6, 1), "MB")
