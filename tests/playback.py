"""Audible, synthetic, in-memory smoke test. Run from the installed engine directory."""
import sys, pathlib, time, threading, queue
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import engine
engine.isolate()
from player import Player
model = engine.Engine('auto')
model.select('af_heart')
sample = next(model.speech('This is a local voice test. The reader is running on this computer. Playback will now stop.',1.0))
print('device',model.device,'seconds',len(sample)/engine.RATE)
p=Player(8)
try:
    p.open()
    print('Device output latency ms',round(1000*p.latency,1))
    p.write(1,sample)
    p.write(1,None)
    print('first callback',p.events.get(timeout=3)[1])
    time.sleep(1.45)
    t=time.monotonic()
    p.pause(True)
    pos=p.consumed
    print('pause command ms',round((time.monotonic()-t)*1000,2))
    time.sleep(0.6)
    assert pos == p.consumed and pos > 0
    p.pause(False)
    time.sleep(max(0.6,len(sample)/engine.RATE-2.00))
    assert p.consumed > pos
    t=time.monotonic()
    p.close()
    print('stop ms',round((time.monotonic()-t)*1000,2),'peak frames',p.peak,'consumed',p.consumed,'underflows',p.underruns)
    assert p.consumed < len(sample) and p.frames==0
finally:
    p.close()
print('Blocked events',engine.blocked)
