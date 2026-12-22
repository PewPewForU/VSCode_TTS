"""Accelerated synthesis test, no playback. Never writes audio to disk."""
import ctypes, pathlib, sys, time
from ctypes import wintypes
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import engine

class Memory(ctypes.Structure):
    _fields_ = [('cb', wintypes.DWORD), ('faults',wintypes.DWORD)] + [
        (name, ctypes.c_size_t) for name in 'peak rss maxpaged paged maxnonpaged nonpaged pagefile maxpagefile'.split()]

def rss():
    info=Memory()
    info.cb=ctypes.sizeof(info)
    if not ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.c_void_p(-1),ctypes.byref(info),info.cb):
        raise ctypes.WinError()
    return (round(info.rss/1048576),round(info.peak/1048576))

engine.isolate()
import numpy as np
model=engine.Engine('cuda')
model.select('af_heart')
lines=[
    'Dr. Lee measured 3.14 seconds. The API returned JSON, and the SQL query ran twice.',
    'Build number {} is ready. We checked all the links before opening the local report.',
    'Check version 2.1.0 before continuing. The server returned a response in six milliseconds.',
    'Choose pause, wait a moment, and resume. This is the end of the local audio check.'
]
for speed in [1.,1.5]:
    before=time.monotonic()
    cpu=time.process_time()
    count=0
    duration=0
    while duration < 1800:
        for pcm in model.speech(lines[count%len(lines)].format(count),speed):
            assert np.isfinite(pcm).all() and abs(pcm).max() > .01
            duration+=len(pcm)/engine.RATE
        count+=1
        if count%60==0 or duration>=1800:
            elapsed=time.monotonic()-before
            print('x',speed,'n',count,'audio',round(duration,2),'wall',round(elapsed,2),
                  'rtf',round(elapsed/duration,3),'rss/peak MiB',rss(),'cuda reserved peak MiB',
                  model.torch.cuda.max_memory_reserved()//1048576,'cpu seconds',round(time.process_time()-cpu,2),flush=True)
print('Blocked events',engine.blocked)
