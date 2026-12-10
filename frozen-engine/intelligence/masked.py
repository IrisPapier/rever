# SPDX-License-Identifier: AGPL-3.0-only
"""Single-thread offline RoBERTa proposals for a word-sized editing slot."""
import hashlib,json,pathlib,re,sys
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
ort.disable_telemetry_events()
path=pathlib.Path(sys.argv[1])
manifest=json.loads(pathlib.Path(__file__).with_name('masked-assets.json').read_text())
for name,expected in manifest['sha256'].items():
 with (path/pathlib.Path(name).name).open('rb') as f:
  if hashlib.file_digest(f,'sha256').hexdigest()!=expected:raise ValueError('asset digest mismatch')
tok=Tokenizer.from_file(str(path/'tokenizer.json'));mask=tok.token_to_id('<mask>')
opts=ort.SessionOptions();opts.intra_op_num_threads=1;opts.inter_op_num_threads=1
session=ort.InferenceSession(str(path/'model_quantized.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
def proposals(q):
 left,right=q['draft'].split('◇');f={k:v.strip() if isinstance(v,str) else v for k,v in q['wordFilters'].items()}
 # Encode the two fragments separately so a literal special token in a draft
 # cannot redirect predictions to another occurrence.
 a=tok.encode(left.rstrip(),add_special_tokens=False).ids
 b=tok.encode(right,add_special_tokens=False).ids
 nleft=min(len(a),max(255,509-len(b)));a=a[-nleft:] if nleft else []
 ids=[tok.token_to_id('<s>'),*a,mask,*b[:509-len(a)],tok.token_to_id('</s>')]
 ids=np.asarray([ids],dtype=np.int64)
 logits=session.run(None,{'input_ids':ids,'attention_mask':np.ones_like(ids)})[0][0,len(a)+1]
 allowed=q.get('allowedWords');allowed={w.lower() for w in allowed} if allowed is not None else None
 chosen=[];seen=set()
 for idx in np.argsort(-logits,kind='stable'):
  t=tok.id_to_token(int(idx))
  if bool(left) and left[-1].isspace() and not t.startswith('Ġ'):continue
  w=t.removeprefix('Ġ').lower()
  if w in seen or allowed is not None and w not in allowed or not re.fullmatch(r"[a-z]+(?:[-'][a-z]+)*",w):continue
  if not w.startswith(f.get('prefix','').lower()) or not w.endswith(f.get('suffix','').lower()) or f.get('contains','').lower() not in w:continue
  if (f.get('excludes') and f['excludes'].lower() in w) or set(w)&set(q.get('forbiddenLetters','').lower()) or len(w)<int(f.get('min') or 0) or len(w)>int(f.get('max') or 100):continue
  chosen.append([w,float(logits[idx]),t.removeprefix('Ġ')]);seen.add(w)
  if len(chosen)==min(512,q.get('limit',64)):break
 return chosen
def span_scores(q):
 left,right=q['draft'].split('◇')
 options=q['options']
 if not 1<=len(options)<=32:raise ValueError('shortlist')
 jobs=[];values=[[] for _ in options];bounds=[[] for _ in options]
 for row,value in enumerate(options):
  text=left+value+right
  encoded=tok.encode(text,add_special_tokens=False)
  first=len(left);end=first+len(value)
  words=[(first+m.start(),first+m.end(),False) for m in re.finditer(r"[A-Za-z]+(?:['’-][A-Za-z]+)*",value)]
  after=re.search(r"[A-Za-z]+(?:['’-][A-Za-z]+)*",right)
  if after:words.append((end+after.start(),end+after.end(),True))
  for a,b,boundary in words:
   positions=[i for i,(x,y) in enumerate(encoded.offsets) if x<b and a<y]
   if not positions or len(positions)>8:continue
   lo=max(0,positions[0]-20);hi=min(len(encoded.ids),positions[-1]+21)
   ids=[tok.token_to_id('<s>'),*encoded.ids[lo:hi],tok.token_to_id('</s>')]
   targets=[]
   for idx in positions:
    j=idx-lo+1;targets.append((j,ids[j]));ids[j]=mask
   jobs.append((row,ids,targets,boundary))
 for start in range(0,len(jobs),4):
  batch=jobs[start:start+4];n=max(len(j[1]) for j in batch)
  ids=np.full((len(batch),n),tok.token_to_id('<pad>'),np.int64)
  attention=np.zeros_like(ids)
  for i,(_,x,_,_) in enumerate(batch):ids[i,:len(x)]=x;attention[i,:len(x)]=1
  logits=session.run(None,{'input_ids':ids,'attention_mask':attention})[0]
  for i,(row,x,targets,boundary) in enumerate(batch):
   terms=[]
   for index,label in targets:
    logit=logits[i,index];m=logit.max()
    terms.append(float(logit[label]-m-np.log(np.exp(logit-m).sum())))
   (bounds if boundary else values)[row].append(float(np.mean(terms)))
 return [[w,float(np.mean(s)) if s else -50,float(np.mean(t)) if t else None] for w,s,t in zip(options,values,bounds)]

for line in sys.stdin:
 try:
  req=json.loads(line)
  result={'value':(span_scores if req['op']=='span-scores' else proposals)(req['payload'])}
 except Exception as e:result={'error':type(e).__name__}
 print(json.dumps(result),flush=True)
