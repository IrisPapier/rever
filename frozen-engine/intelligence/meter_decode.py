# SPDX-License-Identifier: AGPL-3.0-only
"""A small constrained decoder for local Qwen and the project's English CMUdict pack.

The fallback chooses complete single-token words. Every accepted token consumes
one attested syllable budget. The public verifier independently rechecks the
finished poem, including constraints the decoder cannot represent.
"""
import gzip
import json
import re
from functools import lru_cache
from pathlib import Path

import os

if os.getenv('LI_RUNTIME')=='llama.cpp':
    import numpy as mx
else:
    import mlx.core as mx

PACK = Path(__file__).resolve().parents[1]/'data/linguistic-packs/cmudict/pronunciations.json.gz'
# A function word can close a poetic line. It receives a soft penalty only.
WEAK_END = set('a an the of to with on in at from and but or as for by into upon his her my its our your their'.split())

@lru_cache(maxsize=1)
def vocabulary(tokenizer):
    with gzip.open(PACK) as fp:
        phones=json.load(fp)['data']
    with gzip.open(PACK.parent.parent/'core/candidates.json.gz') as fp:
        core=json.load(fp)['data']
    rows={}
    for token,idx in tokenizer.get_vocab().items():
        spaced=token.startswith('Ġ')
        word=token[1:] if spaced else token
        if not re.fullmatch("[A-Za-z]+(?:'[a-z]+)?",word) or (word.isupper() and len(word)>1):
            continue
        key=word.lower()
        if len(key)==1 and word not in ('a','A','I'):continue
        entry=core.get(key)
        # CMUdict also contains surnames, acronyms and isolated letter names.
        # Keep ordinary dictionary spellings for newly constructed lines.
        if not entry or (not entry[0].islower() and word!='I'):continue
        counts={sum(phone[-1] in '012' for phone in p.split()) for p in phones.get(key,())}
        if counts and min(counts)>0:
            # Choosing the shortest variant fixes one feasible pronunciation.
            rows[idx]=(word,spaced,min(counts))
    return rows

def compose_metered(q,tokenizer,model,prompt,generate,sampler):
    c=q['constraints']
    totals=c['syllablesPerLine']
    if len(totals)>8 or max(totals)>18:
        return []
    rows=vocabulary(tokenizer)
    letters=set(c.get('excludeLetters','').lower())
    banned={w.lower() for w in c.get('bannedWords',[])}
    table={idx:data for idx,data in rows.items() if data[0].lower() not in banned and not set(data[0].lower())&letters}
    groups={}
    for idx,(word,spaced,count) in table.items():
        groups.setdefault((spaced,count),[]).append(idx)
    groups={key:mx.array(ids) for key,ids in groups.items()}
    weak=mx.array([i for i,(word,spaced,_) in table.items() if spaced and word.lower() in WEAK_END],dtype=mx.int32)
    lines=list(q.get('previousLines',[]))
    prior_count=len(lines)
    for line_no,target in enumerate(totals):
        if line_no<prior_count:continue
        initial=c['acrostic'][line_no].upper() if 'acrostic' in c else ''
        data={'brief':q['brief'],'earlierLines':lines,'lineNumber':line_no+1,'poemLength':len(totals),
              'syllables':target,'firstLetter':initial,'constraints':c}
        tokens=prompt('Compose just the next English verse line. Develop a concrete image from the brief and previous lines. '
                      'Finish this short line on a vivid word, with no heading, explanation or repeated line.',data)
        prefix=q.get('prefix','').strip() if line_no==prior_count else ''
        spent=q.get('prefixSyllables',0) if prefix else 0
        if prefix:tokens+=tokenizer.encode(prefix,add_special_tokens=False)
        remaining=target-spent
        first=True
        def restrict(history,logits):
            nonlocal remaining,first
            if not first:
                last=int(history[-1].item())
                # MLX may dispatch one look-ahead step after the chosen EOS.
                if last in tokenizer.eos_token_ids and remaining==0:
                    return logits
                if last not in table:raise ValueError('unrecognized verse token')
                remaining-=table[last][2]
            mask=mx.full((logits.shape[-1],),-mx.inf)
            if remaining==0:
                mask[mx.array(list(tokenizer.eos_token_ids))]=0
            elif first and not prefix:
                opening=[i for i,(word,spaced,n) in table.items()
                         if n<=remaining and word[0].isupper() and (not initial or word.startswith(initial))]
                if not opening:raise ValueError('no admissible verse initial')
                mask[mx.array(opening)]=0
            else:
                for n in range(1,remaining+1):
                    ids=groups.get((True,n))
                    if ids is not None:mask[ids]=0
                if remaining==1:mask[weak]=mask[weak]-5
                if line_no and remaining==target:
                    avoid={line.lower().split()[0] for line in lines if line}
                    repeated=[idx for idx,(word,_,_) in table.items() if word.lower() in avoid]
                    if repeated:
                        keys=mx.array(repeated);mask[keys]=mask[keys]-3
            first=False
            return logits+mask
        tail=generate(model,tokenizer,prompt=tokens,max_tokens=target+1,sampler=sampler,
                      logits_processors=[restrict],verbose=False)
        line=(prefix+' '+tail.lstrip()).strip() if prefix else tail.strip()
        if not line:return []
        lines.append(line)
        if q.get('singleLine'):return [line]
    return ['\n'.join(lines)]
