import sys, json, time, numpy as np, onnxruntime as ort, sentencepiece as spm
from PIL import Image
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s1_eval as E
sp=spm.SentencePieceProcessor(model_file='gemma_tokenizer.model')
print('bos',sp.bos_id(),'eos',sp.eos_id(),'pad',sp.pad_id(), file=sys.stderr)
def toks(t,bos,eos):
    ids=sp.encode(t.lower()); 
    if bos: ids=[sp.bos_id()]+ids
    if eos: ids=ids+[sp.eos_id()]
    ids=ids[:64]; return ids+[0]*(64-len(ids))
def run(quant,threads,bos=False,eos=False,cache={}):
    so=ort.SessionOptions(); so.intra_op_num_threads=threads; so.inter_op_num_threads=1
    sfx='_int8' if quant else ''
    vs=ort.InferenceSession(f'siglip2b16_vis{sfx}.onnx',so); ts=ort.InferenceSession(f'siglip2b16_txt{sfx}.onnx',so)
    fr=E.frames(); embs=[]; times=[]
    for v,s,f in fr:
        t0=time.perf_counter()
        im=Image.open(f).convert('RGB').resize((224,224),Image.BILINEAR)
        x=((np.asarray(im,dtype=np.float32)/255-0.5)/0.5).transpose(2,0,1)[None]
        embs.append(vs.run(None,{'pixel_values':x})[0][0]); times.append(time.perf_counter()-t0)
    Em=E.norm(np.stack(embs)); qs=E.queries(); Q=[]; tt=[]
    for q in qs:
        t0=time.perf_counter(); Q.append(ts.run(None,{'input_ids':np.array([toks(q[3],bos,eos)],dtype=np.int64)})[0][0]); tt.append(time.perf_counter()-t0)
    S=E.norm(np.stack(Q))@Em.T; keyv=[(v,s) for v,s,_ in fr]; r1=r5=0; per={}
    for qi,(v,eid,k,t,a,b) in enumerate(qs):
        order=np.argsort(-S[qi]); h=lambda n: any(keyv[j][0]==v and a<=keyv[j][1]<=b for j in order[:n])
        h1,h5=h(1),h(5); r1+=h1; r5+=h5; d=per.setdefault(k,[0,0,0]); d[0]+=1; d[1]+=h1; d[2]+=h5
    n=len(qs)
    return dict(name='siglip2b16'+sfx,bos=bos,eos=eos,threads=threads,queries=n,frames=len(fr),recall1=round(r1/n,3),recall5=round(r5/n,3),
      ms_image_p50=round(1000*float(np.median(times)),1),ms_image_p95=round(1000*float(np.percentile(times,95)),1),
      ms_text_p50=round(1000*float(np.median(tt)),1),per_kind={k:[round(v[1]/v[0],2),round(v[2]/v[0],2)] for k,v in per.items()})
if __name__=='__main__':
    for bos,eos in [(False,False),(False,True),(True,False)]:
        print(json.dumps(run(True,1,bos,eos)),flush=True)
