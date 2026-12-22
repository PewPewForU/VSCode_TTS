import json
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'worker'))
import engine, reader
from player import Player
import numpy as np

CONFIG = dict(v=1,session=1,type='initialize',voice='af_heart',speed=1.0,
              device='auto',buffer=8,idle=120)

def decode(**msg):
    return reader.decode(json.dumps(msg).encode()+b'\n')

class Verify(unittest.TestCase):
    def test_config(self):
        self.assertEqual(decode(**CONFIG), CONFIG)
        for k,v in [('v',True),('session',-1),('voice','../file'),('buffer',16),('device','web'),
                    ('speed',True),('speed',float('nan')),('speed',1.76),('idle',-1),
                    ('python','bad'),('model','https://example.invalid')]:
            with self.subTest(k=k), self.assertRaises(ValueError):
                decode(**(CONFIG|{k:v}))

    def test_lines(self):
        for line in (b'{}', b'\xff\n', b'0\n', b' ' * 4096+b'\n', b'{}\n{}\n'):
            with self.assertRaises(ValueError):
                reader.decode(line)
        msg=dict(v=1,type='enqueue',session=1,id=0)
        text='fake-marker | $(echo hello) \n {"type":"shutdown"} 😀'
        self.assertEqual(decode(**msg,text=text)['text'],text)
        for bad in (' ','\0','A'*401,'\udc00',None):
            with self.assertRaises(ValueError):
                decode(**msg,text=bad)

    def test_backpressure(self):
        s=reader.Session(CONFIG)
        s.ready=True
        for i in range(reader.WINDOW):
            s.accept(dict(type='enqueue',id=i,text='test'))
        with self.assertRaises(ValueError):
            s.accept(dict(type='enqueue',id=reader.WINDOW,text='overflow'))
        s.close()

    def test_missing_and_corrupt(self):
        with tempfile.TemporaryDirectory() as path, patch.object(engine,'ROOT',Path(path)):
            name='config.json'
            (Path(path)/'assets.json').write_text(json.dumps({'assets':{name:{'bytes':2,'sha256':'0'*64}}}))
            with self.assertRaises(FileNotFoundError):
                engine.verified(name)
            (Path(path)/'models').mkdir()
            (Path(path)/'models'/name).write_text('{}')
            with self.assertRaises(ValueError):
                engine.verified(name)

    def test_pause_preserves_samples(self):
        p=Player(1)
        src=np.linspace(-1,1,960,dtype=np.float32)
        p.write(2,src)
        p.write(2,None)
        def receive():
            out=np.zeros((480,1),dtype=np.float32)
            p.callback(out,480,SimpleNamespace(outputBufferDacTime=1,currentTime=1),
                       SimpleNamespace(output_underflow=False))
            return out[:,0]
        self.assertTrue(np.array_equal(receive(),src[:480]))
        p.pause(True)
        self.assertFalse(receive().any())
        self.assertEqual(p.frames,480)
        p.pause(False)
        self.assertTrue(np.array_equal(receive(),src[480:]))
        receive()
        self.assertEqual([p.events.get_nowait()[1] for _ in range(2)],['segmentStarted','segmentFinished'])
        p.close()

    def test_cancel_wakes_writer(self):
        p=Player(1)
        p.write(1,np.zeros(engine.RATE))
        writer=threading.Thread(target=p.write,args=(2,np.ones(480)),daemon=True)
        writer.start()
        time.sleep(.02)
        self.assertTrue(writer.is_alive())
        p.close()
        writer.join(1)
        self.assertFalse(writer.is_alive())
        self.assertEqual((p.peak,p.frames),(engine.RATE,0))
        self.assertFalse(p.write(3,np.ones(480)))

if __name__=='__main__':
    unittest.main()
