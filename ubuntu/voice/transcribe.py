import sys
from pathlib import Path
root = Path(__file__).resolve().parent
sys.path.insert(0, str(root / 'lib'))
import numpy as np
import sherpa_onnx

samples = np.frombuffer(sys.stdin.buffer.read(), dtype='<i2').astype(np.float32) / 32768
if samples.size < 4800 or np.max(np.abs(samples)) < 0.004:
    sys.exit()
model = sherpa_onnx.OfflineRecognizer.from_paraformer(
    paraformer=str(root / 'model.int8.onnx'), tokens=str(root / 'tokens.txt'), num_threads=2)
stream = model.create_stream()
stream.accept_waveform(16000, samples)
model.decode_stream(stream)
print(stream.result.text.strip())
