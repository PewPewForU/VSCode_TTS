"""Run only in the dedicated engine directory. The samples are synthetic."""
import sys, time, os, pathlib, faulthandler
start = time.perf_counter()
faulthandler.dump_traceback_later(60, repeat=True)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import engine
engine.isolate()
import torch
print('torch', torch.__version__, torch.cuda.is_available(), torch.cuda.get_arch_list(), flush=True)
if torch.cuda.is_available():
    print(torch.cuda.get_device_name(0), torch.cuda.get_device_capability(),flush=True)
import sounddevice as sd
print('Output', sd.default.device[1], sd.query_devices(kind='output')['default_samplerate'],flush=True)
sd.check_output_settings(samplerate=24000,channels=1,dtype='float32')
print('Starting model',time.perf_counter()-start,flush=True)
model = engine.Engine(sys.argv[1])
model.select('af_heart')
print('Loaded',model.device,time.perf_counter()-start,flush=True)
import numpy as np
for voice in (engine.VOICES if '--all' in sys.argv else engine.VOICES[:1]):
    model.select(voice)
    for speed in (1.,1.,1.5):
        t=time.perf_counter()
        pcm=np.concatenate(list(model.speech('Dr. Lee measured 3.14 seconds. The API returned JSON, and the SQL query ran twice.',speed)))
        dt=time.perf_counter()-t
        assert np.isfinite(pcm).all() and abs(pcm).max()>0.01
        print(voice,speed,'elapsed',round(time.perf_counter()-start,3),'synth',round(dt,3),'audio',round(len(pcm)/24000,3),'RTF',round(dt*24000/len(pcm),3),flush=True)
if model.device=='cuda':
    print('CUDA peak reserved MiB',torch.cuda.max_memory_reserved()/1048576)
print('Blocked events',engine.blocked)
faulthandler.cancel_dump_traceback_later()
