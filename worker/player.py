"""One bounded PCM queue per playback session. The PortAudio callback never runs inference."""
from collections import deque
from queue import SimpleQueue
from threading import Condition
from time import monotonic
from engine import RATE

BLOCK = RATE // 50

class Player:
    def __init__(self, seconds):
        self.limit = seconds * RATE
        self.condition = Condition()
        self.pending = deque()
        self.events = SimpleQueue()
        self.frames = self.peak = self.consumed = self.underruns = 0
        self.paused = self.cancelled = False
        self.stream = None
        self.latency = 0
        self.active_id = None
        self.last_output = 0.0

    def open(self):
        import sounddevice as sd
        self.stream = sd.OutputStream(samplerate=RATE, channels=1, dtype='float32',
                                     latency='low', blocksize=BLOCK, callback=self.callback)
        self.latency = self.stream.latency
        self.stream.start()

    def callback(self, out, frames, timing, status):
        out.fill(0)
        now = monotonic()
        if status.output_underflow:
            self.underruns += 1
        with self.condition:
            if self.cancelled or self.paused:
                return
            offset = 0
            while self.pending and offset < frames:
                index, data = self.pending[0]
                if data is None:
                    self.pending.popleft()
                    self.events.put((self.last_output, 'segmentFinished', index))
                    self.active_id = None
                    continue
                t = now + max(0, timing.outputBufferDacTime - timing.currentTime) + offset / RATE
                if self.active_id != index:
                    self.events.put((t, 'segmentStarted', index))
                    self.active_id = index
                count = min(len(data), frames - offset)
                out[offset:offset+count, 0] = data[:count]
                if count == len(data):
                    self.pending.popleft()
                else:
                    self.pending[0] = (index, data[count:])
                self.frames -= count
                self.consumed += count
                offset += count
                self.last_output = t + count / RATE
            if offset:
                self.condition.notify_all()

    def wait(self):
        with self.condition:
            self.condition.wait_for(lambda: self.cancelled or (not self.paused and self.frames < self.limit))
            return not self.cancelled

    def write(self, index, data):
        # A None marker closes the segment after all its phoneme chunks.
        with self.condition:
            while self.wait():
                if data is None:
                    self.pending.append((index, None))
                    return True
                count = min(len(data), self.limit - self.frames)
                self.pending.append((index, data[:count].copy()))
                self.frames += count
                self.peak = max(self.frames, self.peak)
                if count == len(data):
                    return True
                data = data[count:]
            return False

    def pause(self, state):
        with self.condition:
            self.paused = state
            self.condition.notify_all()

    def close(self):
        with self.condition:
            self.cancelled = True
            self.pending.clear()
            self.frames = 0
            self.condition.notify_all()
        if self.stream is not None:
            try:
                self.stream.abort()
            finally:
                self.stream.close()
                self.stream = None
