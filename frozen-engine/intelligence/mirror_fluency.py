# SPDX-License-Identifier: AGPL-3.0-only
"""Score natural continuations of a short English opening, within one batch.
The first token (often the mandatory anchor) does not count toward fluency.
This ranks proposals only. The verifier is independent.
"""
import mlx.core as mx
from mlx_lm.models.cache import make_prompt_cache

def continuation(q,model,tokenizer):
    values=q['options']
    if not 1<=len(values)<=64:raise ValueError('batch')
    context=tokenizer.encode('An anthology of short English sentences, observations and witty exchanges.\n“',add_special_tokens=False)
    terms=[tokenizer.encode(s.rstrip('.?!')+'.”' if not s.endswith('?') else s+'”',add_special_tokens=False) for s in values]
    if any(not x or len(x)>56 for x in terms):raise ValueError('length')
    cache=make_prompt_cache(model)
    model.model(mx.array([context]),cache=cache)
    mx.eval([layer.state for layer in cache])
    order=sorted(range(len(terms)),key=lambda i:len(terms[i]))
    result=[None]*len(terms)
    for start in range(0,len(order),8):
        group=order[start:start+8]
        width=max(len(terms[i]) for i in group)
        if width<2:
            for i in group:result[i]=-12.
            continue
        chunk=make_prompt_cache(model)
        for layer,pre in zip(chunk,cache):
            k,v,n=pre.state
            layer.state=(mx.repeat(k[:,:,:n],len(group),axis=0),mx.repeat(v[:,:,:n],len(group),axis=0),n)
        ids=mx.array([terms[i]+[0]*(width-len(terms[i])) for i in group])
        logits=model(ids[:,:-1],cache=chunk).astype(mx.float32)
        ll=mx.take_along_axis(logits,ids[:,1:,None],axis=2).squeeze(-1)-mx.logsumexp(logits,axis=-1)
        for i,row in zip(group,ll.tolist()):
            scores=row[:len(terms[i])-1]
            result[i]=(.8*sum(scores)/len(scores)+.2*min(scores)) if scores else -12.
    return result
