"""Synthetic installed-worker integration check. No audible output."""
import os, sys, subprocess, pathlib, time, json, queue, threading
from time import monotonic

root=pathlib.Path(os.environ['LOCALAPPDATA'])/'LocalMarkdownReader'
allowed=('SystemRoot','WINDIR','LOCALAPPDATA','USERPROFILE','TEMP','TMP','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE')
env={k:os.environ[k] for k in allowed}
env['PATH']=str(pathlib.Path(env['SystemRoot'])/'System32')
cpu_only=sys.argv[1:]==['--no-cuda']
if cpu_only:
    env['CUDA_VISIBLE_DEVICES']='-1'
python=root/'venv'/'Scripts'/'python.exe'
start=monotonic()
proc=subprocess.Popen([str(python),'-I','-u','-X','utf8',str(root/'silent_worker.py')],cwd=root,
                      env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
events=queue.Queue()
def collect():
    for line in proc.stdout:
        events.put(json.loads(line))
    events.put(None)
threading.Thread(target=collect,daemon=True).start()
def send(sid,kind,**data):
    packet=dict(v=1,type=kind,session=sid,**data)
    proc.stdin.write(json.dumps(packet).encode()+b'\n')
    proc.stdin.flush()
def init(sid,**config):
    cfg=dict(device='auto',voice='af_heart',speed=1,buffer=2,idle=3)
    send(sid,'initialize',**(cfg|config))
def expect(sid,kind,timeout=10,**data):
    event=events.get(timeout=timeout)
    print(round(monotonic()-start,3),event,flush=True)
    assert event and event['session']==sid and event['type']==kind
    assert all(event[k]==v for k,v in data.items())
try:
    init(1)
    expect(1,'ready',120,**({'device':'cpu'} if cpu_only else {}))
    send(1,'enqueue',id=0,text='This is a test of the local reader. It has a short pause.')
    send(1,'enqueue',id=1,text='This segment must be cleared on stop.')
    send(1,'end')
    expect(1,'segmentStarted',id=0)
    send(1,'pause')
    expect(1,'paused',0.5)
    time.sleep(0.4)
    assert events.empty()
    send(1,'resume')
    expect(1,'resumed',0.5)
    send(1,'stop')
    expect(1,'stopped',0.5)
    init(2)
    expect(2,'ready')
    send(2,'enqueue',id=0,text='This sentence is replaced during synthesis.')
    time.sleep(0.02)
    init(3,speed=1.5,voice='am_michael',idle=1)
    send(2,'stop')
    expect(3,'ready')
    for i in range(2):
        send(3,'enqueue',id=i,text='Local test number '+str(i+1)+'.')
    send(3,'end')
    for i in range(2):
        expect(3,'segmentStarted',id=i)
        expect(3,'segmentFinished',id=i)
    expect(3,'complete')
    assert proc.wait(timeout=6)==0 and not proc.stderr.read()
    print('Idle exit at',round(monotonic()-start,3))
finally:
    proc.stdin.close()
    if proc.poll() is None:
        proc.wait(timeout=6)
