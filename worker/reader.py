"""Local Reader JSON Lines v1. Run only from the installed directory with -I -u."""
import json
import os
from pathlib import Path
from queue import Empty, Queue
import sys
from threading import Thread
from time import monotonic, sleep

sys.path.insert(0, str(Path(__file__).resolve().parent))
import engine
from player import Player

MAX_LINE = 4096
WINDOW = 3
protocol = sys.stdout.buffer

def emit(session, kind, **data):
    packet = dict(v=1, session=session, type=kind, **data)
    protocol.write(json.dumps(packet, allow_nan=False, separators=(',', ':')).encode() + b'\n')
    protocol.flush()

def integer(value, low=1, high=2147483647):
    return type(value) is int and low <= value <= high

def decode(line):
    if len(line) > MAX_LINE or not line.endswith(b'\n'):
        raise ValueError()
    msg = json.loads(line.decode('utf-8'))
    if not isinstance(msg, dict) or not integer(msg.get('v'),1,1) or not integer(msg.get('session')):
        raise ValueError()
    kind = msg.get('type')
    expected = {'v','session','type'}
    if kind == 'initialize':
        expected.update(('device','voice','speed','buffer','idle'))
        if (msg.get('device') not in ('auto','cpu','cuda') or msg.get('voice') not in engine.VOICES
                or type(msg.get('speed')) not in (int,float) or not 0.75 <= msg['speed'] <= 1.75
                or not integer(msg.get('buffer'),1,15) or not integer(msg.get('idle'),0,600)):
            raise ValueError()
    elif kind == 'enqueue':
        expected.update(('id','text'))
        text = msg.get('text')
        if (not integer(msg.get('id'),0) or type(text) is not str or not 0 < len(text) <= 400
                or not text.strip() or '\0' in text):
            raise ValueError()
        text.encode('utf-8')
    elif kind not in ('end','pause','resume','stop','shutdown'):
        raise ValueError()
    if set(msg) != expected:
        raise ValueError()
    return msg

def read_commands(commands):
    # Avoid holding the Windows CRT stdin lock during native DLL initialization.
    # Read only bytes already available from the parent's anonymous pipe.
    import ctypes
    import msvcrt
    fd = sys.stdin.fileno()
    handle = ctypes.c_void_p(msvcrt.get_osfhandle(fd))
    available = ctypes.c_ulong()
    peek = ctypes.windll.kernel32.PeekNamedPipe
    pending = b''
    try:
        while True:
            if not peek(handle, None, 0, None, ctypes.byref(available), None):
                commands.put(None)
                return
            if not available.value:
                sleep(0.01)
                continue
            pending += os.read(fd, min(MAX_LINE, available.value))
            while b'\n' in pending:
                line, pending = pending.split(b'\n', 1)
                commands.put(decode(line + b'\n'))
            if len(pending) >= MAX_LINE:
                raise ValueError()
    except Exception:
        commands.put(False)

class Session:
    def __init__(self, config):
        self.config = config
        self.id = config['session']
        self.player = Player(config['buffer'])
        self.requests = Queue(WINDOW+1)
        self.outstanding = 0
        self.next_id = 0
        self.ready = self.ended = False
        self.boundary = None

    def close(self):
        self.player.close()
        while True:
            try:
                self.requests.get_nowait()
            except Empty:
                break
        self.requests.put_nowait(None)

    def accept(self, msg):
        kind = msg['type']
        if kind == 'enqueue':
            if not self.ready or self.ended or self.outstanding >= WINDOW or msg['id'] != self.next_id:
                raise ValueError()
            self.requests.put_nowait(msg)
            self.outstanding += 1
            self.next_id += 1
        elif kind == 'end':
            if not self.ready or self.ended:
                raise ValueError()
            self.ended = True
            self.requests.put_nowait(None)
        elif kind in ('pause','resume'):
            self.player.pause(kind == 'pause')
            emit(self.id, 'paused' if kind == 'pause' else 'resumed')

    def update(self):
        while True:
            if self.boundary is None:
                try:
                    self.boundary = self.player.events.get_nowait()
                except Empty:
                    break
            when, kind, index = self.boundary
            if monotonic() < when:
                break
            self.boundary = None
            if kind == 'segmentFinished':
                self.outstanding -= 1
            emit(self.id, kind, id=index)
        if self.player.stream is not None and not self.player.stream.active:
            raise OSError()
        return self.ended and self.outstanding == 0

def generate(sessions, results):
    # A single inference thread owns the model, including during replacement.
    model = None
    while True:
        current = sessions.get()
        player, config = current.player, current.config
        if player.cancelled:
            continue
        device = config['device']
        try:
            if model and device not in ('auto',model.device):
                model = None
            if model is None:
                model = engine.Engine(device)
            model.select(config['voice'])
            results.put((current, 'ready', model.device))
            while player.wait():
                request = current.requests.get()
                if request is None or not player.wait():
                    break
                index = request['id']
                for chunk in model.speech(request['text'],config['speed']):
                    if len(chunk) > 60*engine.RATE or not len(chunk):
                        raise ValueError('audio length')
                    if not player.write(index,chunk):
                        break
                if not player.write(index,None):
                    break
                del request, chunk
            request = chunk = None
        except FileNotFoundError:
            results.put((current,'error','missingAsset'))
        except (ImportError, ModuleNotFoundError):
            results.put((current,'error','dependencies'))
        except Exception as exc:
            code = ('asset' if str(exc) == 'asset' else 'cuda' if str(exc) == 'cuda'
                    or (model and model.device == 'cuda' and isinstance(exc,RuntimeError))
                    or 'cuda' in str(exc).lower() else 'synthesis')
            results.put((current,'error',code))
            model = None

def run():
    # Import the native numerical stack before a background thread blocks on stdin.
    # On Windows concurrent DLL initialization and pipe reads can stall the loader.
    try:
        import numpy
        import torch
        import sounddevice
    except Exception:
        emit(1, 'error', code='dependencies')
        return
    commands, sessions, results = Queue(16), Queue(4), Queue(8)
    Thread(target=read_commands,args=(commands,),daemon=True).start()
    Thread(target=generate,args=(sessions,results),daemon=True).start()
    current = None
    last = 0
    deadline = monotonic() + 30
    try:
        while True:
            try:
                msg = commands.get(timeout=0.01)
            except Empty:
                msg = {}
            if msg is None:
                return
            if msg is False:
                raise ValueError()
            if msg:
                sid, kind = msg['session'], msg['type']
                if kind == 'shutdown':
                    return
                if kind == 'initialize':
                    if sid <= last:
                        continue
                    if current:
                        current.close()
                    current = Session(msg)
                    last = sid
                    if sessions.full():
                        raise ValueError()
                    sessions.put_nowait(current)
                elif current and sid == current.id:
                    if kind == 'stop':
                        current.close()
                        deadline = monotonic() + current.config['idle']
                        current = None
                        emit(sid,'stopped')
                    else:
                        current.accept(msg)
            while not results.empty():
                owner, kind, value = results.get_nowait()
                if owner is not current:
                    continue
                if kind == 'error':
                    emit(last,'error',code=value)
                    return
                current.ready = True
                emit(last,'ready',device=value,capacity=WINDOW,rate=engine.RATE)
            if current:
                if current.outstanding and current.player.stream is None:
                    current.player.open()
                if current.update():
                    current.close()
                    deadline = monotonic() + current.config['idle']
                    current = None
                    emit(last,'complete')
            elif monotonic() >= deadline:
                return
    except (ValueError, KeyError, TypeError, RecursionError):
        emit(last or 1,'error',code='protocol')
    except Exception:
        emit(last or 1,'error',code='audio')
    finally:
        if current:
            current.close()

if __name__ == '__main__':
    # Upstream warnings and exceptions must never enter the IPC or output logs.
    sys.stdout = sys.stderr = open(os.devnull,'w')
    engine.isolate()
    try:
        run()
    finally:
        # Avoid waiting on a blocked input reader or an obsolete native inference.
        os._exit(0)
