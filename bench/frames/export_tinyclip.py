"""Exports TinyCLIP ViT-39M/16 + Text-19M (MIT) to the int8 ONNX files the app downloads.

Needs: pip install torch open_clip_torch onnx onnxruntime onnxscript
Weights: https://github.com/wkcn/TinyCLIP-model-zoo/releases/download/checkpoints/TinyCLIP-ViT-39M-16-Text-19M-YFCC15M.pt
Run:   python export_tinyclip.py TinyCLIP-ViT-39M-16-Text-19M-YFCC15M.pt
Writes tinyclip39_vis_int8.onnx, tinyclip39_txtf_int8.onnx (token ids as floats: OrtShim runs float
tensors only, the graph casts them back), and clip-bpe-merges.txt (OpenAI's merge list, unpacked).
"""
import gzip, os, sys, torch, open_clip
from onnxruntime.quantization import QuantType, quantize_dynamic

CFG = {"embed_dim": 512, "vision_cfg": {"image_size": 224, "layers": 12, "width": 512, "patch_size": 16},
       "text_cfg": {"context_length": 77, "vocab_size": 49408, "width": 512, "heads": 8, "layers": 6}}
sd = torch.load(sys.argv[1], map_location="cpu", weights_only=False)["state_dict"]
m = open_clip.model.CLIP(**CFG)
m.load_state_dict({k.split("module.", 1)[1] if ".module." in k else k: v for k, v in sd.items() if "logit_scale" not in k}, strict=False)
m.eval()

class V(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.m = m  # a submodule: its weights become graph initialisers, which int8 quantisation shrinks
    def forward(self, x): return torch.nn.functional.normalize(self.m.encode_image(x), dim=-1)
class T(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.m = m
    def forward(self, t): return torch.nn.functional.normalize(self.m.encode_text(t.round().long()), dim=-1)

with torch.no_grad():
    torch.onnx.export(V(), torch.randn(1, 3, 224, 224), "tinyclip39_vis.onnx", input_names=["pixel_values"], output_names=["image_embeds"], opset_version=17, dynamo=False)
    torch.onnx.export(T(), torch.randint(1, 49000, (1, 77)).float(), "tinyclip39_txtf.onnx", input_names=["input_ids"], output_names=["text_embeds"], opset_version=17, dynamo=False)
quantize_dynamic("tinyclip39_vis.onnx", "tinyclip39_vis_int8.onnx", weight_type=QuantType.QInt8)
quantize_dynamic("tinyclip39_txtf.onnx", "tinyclip39_txtf_int8.onnx", weight_type=QuantType.QInt8)
gz = os.path.join(os.path.dirname(open_clip.__file__), "bpe_simple_vocab_16e6.txt.gz")
open("clip-bpe-merges.txt", "wb").write(gzip.open(gz).read())
