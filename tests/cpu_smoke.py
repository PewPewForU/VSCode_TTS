"""Real silent Windows inference with CUDA hidden. Run in a fresh process."""
import os
from pathlib import Path
import sys
from unittest.mock import patch

os.environ['CUDA_VISIBLE_DEVICES'] = '-1'
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'worker'))
import engine
engine.isolate()
import numpy as np
import torch

assert not torch.cuda.is_available(), 'Expected a CPU-only test process'
# A Python exception may be swallowed by Transformers, so count every attempt
# to enter the native probe. Never call it, even if the regression returns.
with patch.object(torch.cuda, 'is_current_stream_capturing', return_value=False) as native:
    for device in ('cpu', 'auto'):
        model = engine.Engine(device)
        assert model.device == 'cpu'
        from transformers.utils import import_utils
        original = import_utils.is_cuda_stream_capturing
        for voice in engine.VOICES:
            model.select(voice)
            for _ in range(2):
                samples = next(model.speech('Local voice test.', 1.0))
                assert len(samples) and np.isfinite(samples).all() and abs(samples).max() > .01
                assert import_utils.is_cuda_stream_capturing is original
                native.assert_not_called()
        print(device, 'all four voices passed twice without a CUDA stream query', flush=True)
        del model
    try:
        with engine.inference_device('cpu'):
            assert not import_utils.is_cuda_stream_capturing()
            raise ValueError('synthetic failure')
    except ValueError:
        pass
    native.assert_not_called()
    assert import_utils.is_cuda_stream_capturing is original
    with engine.inference_device('cuda'):
        assert import_utils.is_cuda_stream_capturing is original
        original()
    native.assert_called_once()
print('PASS CPU, automatic fallback, exception cleanup and GPU probe preservation')
