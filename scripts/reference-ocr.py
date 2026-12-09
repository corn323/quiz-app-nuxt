import json
from pathlib import Path

from rapid_latex_ocr import LaTeXOCR

model_dir = Path("resources/ocr/models/rapid-latex-ocr")
engine = LaTeXOCR(
    image_resizer_path=str(model_dir / "image_resizer.onnx"),
    encoder_path=str(model_dir / "encoder.onnx"),
    decoder_path=str(model_dir / "decoder.onnx"),
    tokenizer_json=str(model_dir / "tokenizer.json"),
)

samples = json.loads(Path("ocr-samples/ground-truth.json").read_text(encoding="utf-8"))
results = []
for sample in samples:
    data = (Path("ocr-samples") / sample["file"]).read_bytes()
    latex, elapsed = engine(data)
    results.append({"id": sample["id"], "latex": latex, "elapsed": elapsed})
    print(f"{sample['id']:18s} {elapsed:6.2f}s  {latex}")

Path("ocr-samples/reference.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
