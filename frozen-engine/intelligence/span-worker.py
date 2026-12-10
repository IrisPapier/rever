# SPDX-License-Identifier: AGPL-3.0-only
"""Offline bounded beam search over T5 sentinel spans for a fixed editing slot."""
import hashlib,json,os,pathlib,re,sys
from peak_rss import peak_mib

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

ort.disable_telemetry_events()
root=pathlib.Path(sys.argv[1])
manifest=json.loads(pathlib.Path(__file__).with_name('span-assets.json').read_text())
for name,sha in manifest['sha256'].items():
    with (root/pathlib.Path(name).name).open('rb') as source:
        if hashlib.file_digest(source,'sha256').hexdigest()!=sha:raise ValueError('span model checksum')
opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1
def module(name):return ort.InferenceSession(str(root/name),sess_options=opts,providers=['CPUExecutionProvider'])
enc=module('encoder_model_quantized.onnx');dec=module('decoder_model_quantized.onnx')
tok=Tokenizer.from_file(str(root/'tokenizer.json'))
start,finish,eos,pad,unk=[tok.token_to_id(t) for t in ('<extra_id_0>','<extra_id_1>','</s>','<pad>','<unk>')]
def generate(q):
    left,right=q['draft'].split('◇')
    a=tok.encode(left,add_special_tokens=False).ids;b=tok.encode(right,add_special_tokens=False).ids
    keep=min(len(a),max(128,254-len(b)))
    ids=(a[-keep:] if keep else [])+[start]+b[:254-keep]+[eos]
    x=np.array([ids],dtype=np.int64);mask=np.ones_like(x)
    h=enc.run(['last_hidden_state'],{'input_ids':x,'attention_mask':mask})[0]
    minimum=2 if q.get('phrase') else 1
    active=[((),0.0)];done={};width=8
    for depth in range(13):
        n=len(active)
        if not n:break
        prefix=np.array([[pad,start,*seq] for seq,_ in active],dtype=np.int64)
        logits=dec.run(['logits'],{'input_ids':prefix,'encoder_hidden_states':np.repeat(h,n,axis=0),
                                   'encoder_attention_mask':np.repeat(mask,n,axis=0)})[0][:,-1,:]
        logits-=logits.max(axis=1,keepdims=True)
        logp=logits-np.log(np.exp(logits).sum(axis=1,keepdims=True))
        future=[]
        for (seq,total),row in zip(active,logp):
            # Record a closed span for every explored prefix, using the actual
            # sentinel probability even when it falls outside the top expansions.
            if seq:
                value=tok.decode(list(seq),skip_special_tokens=False).strip()
                if re.fullmatch(r"[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*){0,5}",value) and len(value.split())>=minimum:
                    score=(total+float(row[finish]))/((len(seq)+1)**.75)
                    if value not in done or done[value]<score:done[value]=score
            for idx in np.argpartition(-row,23)[:24]:
                idx=int(idx)
                if idx in (pad,unk,eos) or idx>=finish-99:continue
                token=tok.id_to_token(idx)
                if not token or not re.fullmatch("[A-Za-z▁'’-]+",token):continue
                future.append((seq+(idx,),total+float(row[idx])))
        future.sort(key=lambda pair:(-pair[1],pair[0]))
        active=future[:width]
    return [[value,score] for value,score in sorted(done.items(),key=lambda v:-v[1])[:32]]

for line in sys.stdin:
    try:
        value=generate(json.loads(line)['payload'])
        peak=peak_mib()
        r={'value':value,'peakMiB':round(peak,1)}
    except Exception as e:r={'error':type(e).__name__}
    print(json.dumps(r),flush=True)
