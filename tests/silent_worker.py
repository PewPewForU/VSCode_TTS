"""Run a real worker with output zeroed only in this test process."""
import os, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import reader
reader.engine.isolate()
callback = reader.Player.callback
def muted(self, out, frames, timing, status):
    try:
        callback(self, out, frames, timing, status)
    finally:
        out.fill(0)
reader.Player.callback = muted
sys.stdout = sys.stderr = open(os.devnull,'w')
try:
    reader.run()
finally:
    os._exit(0)
