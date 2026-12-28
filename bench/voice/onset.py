"""How far before the speech detector's start a line has to reach for its first word to be read.

Made-up questions whose first 0.25 to 0.6 s are 15 to 20 dB softer than the rest, at two levels, with a
room and faint noise, through the detector with the app's settings (SpeechEngine.newVad in MicLoop:
0.5, 0.6 s silence, 0.15 s speech, 512-sample windows) and speech-to-text on the line cut 0.4, 1.0 and
1.5 s before the detector's start. Prints how late the detector was and how many first words came out
right, of 10 (docs/BENCH.md; LookBack in Turns.kt). About 90 s.

  python onset.py MODELS_DIR OUT.json     (from the speech-to-text model's folder: its weights are a
                                          file of their own, found from there; MODELS_DIR absolute)

Needs sherpa-onnx 1.12.26, numpy, scipy, soundfile, and the models of fetch.sh.
"""
import json
import os
import re
import sys

import numpy as np
import sherpa_onnx as so
SR=16000; W=512
M,OUT=sys.argv[1:3]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen import Tts, pink, rms, room
Q=["Where do penguins live?","How many strings does a violin have?","Who discovered radium?","What do owls eat?","Which planet has rings?","Remind me to feed the fish at nine.","When did the train leave?","Why is the sky blue?","How far away is the moon?","Who built the pyramids?"]
VO=[("p",8),("p",77),("k",26),("k",3)]
tts=Tts(M); rng=np.random.default_rng(5)
c=so.VadModelConfig(); s=c.silero_vad
s.model=f"{M}/silero_vad_v6.2.3.onnx"; s.threshold=.5; s.min_silence_duration=.6; s.min_speech_duration=.15; s.max_speech_duration=25; s.window_size=W; c.sample_rate=SR
p=f"{M}/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/"
asr=so.OfflineRecognizer.from_transducer(encoder=p+"encoder.int8.onnx",decoder=p+"decoder.int8.onnx",joiner=p+"joiner.int8.onnx",tokens=p+"tokens.txt",model_type="nemo_transducer",num_threads=4,sample_rate=SR,feature_dim=80)
def text(x):
    t=asr.create_stream(); t.accept_waveform(SR,x); asr.decode_stream(t); return t.result.text.strip()
def soften(x,ms,db):
    n=int(ms*SR/1000); g=np.ones(len(x),np.float32); k=int(.08*SR)
    g[:n]=10**(db/20); g[n:n+k]=np.linspace(10**(db/20),1,k); return x*g
def segs(x):
    v=so.VoiceActivityDetector(c,60); out=[]
    for i in range(0,len(x)-W+1,W):
        v.accept_waveform(x[i:i+W])
        while not v.empty(): out.append((v.front.start,len(v.front.samples))); v.pop()
    v.flush()
    while not v.empty(): out.append((v.front.start,len(v.front.samples))); v.pop()
    return out
norm=lambda t: re.sub(r"[^a-z ]","",t.lower()).split()
rows=[]
for lvl in (0.02,0.006):
  for ms,db in ((0,0),(250,-15),(400,-20),(600,-20)):
    for qi,q in enumerate(Q):
        v=VO[qi%len(VO)]; a=tts.say(v,q,0.85); a=np.convolve(soften(a,ms,db),room(rng))[:len(a)+4000].astype(np.float32)
        a=a/rms(a)*lvl; lead=int(2.0*SR); x=np.zeros(lead+len(a)+2*SR,np.float32); x[lead:lead+len(a)]=a
        n=pink(rng,len(x)); x+=n/rms(n)*0.0006
        sg=segs(x); r={'lvl':lvl,'soft':[ms,db],'q':q}
        if sg:
            st,ln=sg[0]; end=sg[-1][0]+sg[-1][1]; r['late_ms']=(st-lead)*1000//SR
            for name,back in (('400',.4),('1000',1.0),('1500',1.5)):
                t=text(x[max(0,int(st-back*SR)):end]); r[name]=t; r[name+'_ok']=norm(t)[:1]==norm(q)[:1]
        rows.append(r)
json.dump(rows,open(OUT,'w'),indent=0)
for lvl in (0.02,0.006):
  for so_ in ((0,0),(250,-15),(400,-20),(600,-20)):
    g=[r for r in rows if r['lvl']==lvl and r['soft']==list(so_)]
    print(lvl,so_,'lines',sum('late_ms' in r for r in g),'late',sorted(r.get('late_ms',-1) for r in g),{k:sum(r.get(k+'_ok',False) for r in g) for k in ('400','1000','1500')})
