"""Builds a tiny stand-in ONNX model with the SAME input/output contract as the real one
(float32 [1,3,224,224] -> 94 probabilities). It is used ONLY by the automated tests so they can run
without the real weights. It does not classify anything meaningful."""
import json
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper


def build(out_dir: Path, labels: list[str]) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    n = len(labels)
    rng = np.random.default_rng(0)
    w = numpy_helper.from_array(rng.normal(0, 3, (3, n)).astype(np.float32), "W")
    b = numpy_helper.from_array(np.zeros(n, np.float32), "B")
    nodes = [
        helper.make_node("GlobalAveragePool", ["image"], ["gap"]),
        helper.make_node("Flatten", ["gap"], ["flat"], axis=1),
        helper.make_node("Gemm", ["flat", "W", "B"], ["logits"]),
        helper.make_node("Softmax", ["logits"], ["probs"], axis=1),
    ]
    g = helper.make_graph(
        nodes, "dummy",
        [helper.make_tensor_value_info("image", TensorProto.FLOAT, [1, 3, 224, 224])],
        [helper.make_tensor_value_info("probs", TensorProto.FLOAT, [1, n])],
        [w, b])
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)])
    m.ir_version = 9
    onnx.save(m, out_dir / "dummy.onnx")
    (out_dir / "labels.json").write_text(json.dumps(labels))
    (out_dir / "model_config.json").write_text(json.dumps({
        "model_name": "dummy-for-tests", "onnx_file": "dummy.onnx", "labels_file": "labels.json",
        "input_size": 224, "resize": 256, "likely_threshold": 0.70, "possible_threshold": 0.30}))
    return out_dir


if __name__ == "__main__":
    here = Path(__file__).resolve().parent.parent
    labels = json.loads((here / "model" / "labels.json").read_text()) if (here / "model" / "labels.json").exists() \
        else [f"Crop{i}___cond{i}" for i in range(94)]
    print(build(Path(sys.argv[1]) if len(sys.argv) > 1 else here / "tests" / "_dummy_model", labels))
