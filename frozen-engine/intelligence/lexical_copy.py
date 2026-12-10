# SPDX-License-Identifier: AGPL-3.0-only
"""Greedy lexically constrained tagline decoding with complete BPE word boundaries."""
from bisect import bisect_left
from functools import lru_cache
import gzip,json,re
from pathlib import Path
import os

if os.getenv('LI_RUNTIME')=='llama.cpp':
    import numpy as mx
else:
    import mlx.core as mx

WORD=re.compile(r"[A-Za-z]+(?:['-][A-Za-z]+)*")
ASCII_PIECE=re.compile(r"[a-zA-Z .,!?;:'-]+")
ROOT=Path(__file__).resolve().parents[1]
@lru_cache(maxsize=1)
def words():
    with gzip.open(ROOT/'data/linguistic-packs/core/candidates.json.gz') as stream:
        data=json.load(stream)['data']
    alternate=set(json.loads((ROOT/'intelligence/lowercase-members.json').read_text())['lowercase'])
    return frozenset(k for k,v in data.items() if WORD.fullmatch(k) and
                     (v[0].islower() or k in alternate or k in ('i','a')) and (len(k)>1 or k in ('i','a')))

@lru_cache(maxsize=1)
def pieces(tokenizer):
    result={}
    for part,idx in tokenizer.get_vocab().items():
        text=part.replace('Ġ',' ')
        if ASCII_PIECE.fullmatch(text):result[idx]=text
    return result

class CopyLanguage:
    def __init__(self,q):
        rules=q['constraints']
        self.limit=min(180,rules.get('maxChars',180))
        self.positions={p['index']:p['char'] for p in rules.get('positions',[])}
        self.required={w.lower() for w in rules.get('requiredWords',[])}
        self.maximum=min(rules.get('maxWords',12),24)
        self.minimum=max(1,rules.get('minWords',1))
        self.block=set(rules.get('excludeLetters','').lower())
        forbidden={w.lower() for w in rules.get('bannedWords',[])}
        self.spellings=WORD.findall(q['brief'])+rules.get('requiredWords',[])
        supplied={w.lower() for w in self.spellings}
        self.words={w for w in words()|supplied if not self.block.intersection(w) and w not in forbidden}
        self.sorted=sorted(self.words)
    def possible(self,text,final=False):
        if not text or len(text)>self.limit or self.block.intersection(text.lower()):return False
        for i,ch in self.positions.items():
            if i<len(text) and text[i]!=ch:return False
            if i>=len(text) and final:return False
        if not text[0].isalpha() or '  ' in text:return False
        # BPE pieces can include both the end of one word and the next separator.
        # Reject orphan separators before admitting a partial piece, not after EOS.
        if re.search(r" [^A-Za-z]|[.,!?;:][^ ]|['-][^A-Za-z]",text):return False
        for word in WORD.findall(text):
            if word.islower() or word.istitle() or word==word.capitalize():continue
            if not any(spelling.startswith(word) for spelling in self.spellings):return False
        chunks=WORD.findall(text.lower())
        if not chunks:return False
        if len(chunks)>self.maximum:return False
        incomplete=not final and (text[-1].isalpha() or text[-1] in "'-")
        sealed=chunks[:-1] if incomplete else chunks
        if any(word not in self.words for word in sealed):return False
        missing=self.required.difference(sealed)
        slots=self.maximum-len(sealed)
        if len(missing)>slots:return False
        if incomplete:
            partial=chunks[-1]+(text[-1] if text[-1] in "'-" else '')
            # If the unfinished word can satisfy one obligation, the matching
            # prefix is already paid for. Otherwise every missing word is extra.
            completes=any(w.startswith(partial) for w in missing)
            if slots==len(missing) and not completes:return False
            extra=sum(len(w)+1 for w in missing)
            if completes:extra-=len(partial)+1
            extra+=2*max(0,self.minimum-len(chunks)-len(missing)+int(completes))
            if len(text)+extra>self.limit:return False
            if slots==len(missing):return True
            index=bisect_left(self.sorted,partial)
            if index>=len(self.sorted) or not self.sorted[index].startswith(partial):return False
            if len(text)+extra==self.limit and not completes:return partial in self.words
            return True
        if not final:
            next_words=max(len(missing),self.minimum-len(chunks),int(text.endswith((' ', ',', ':', ';'))))
            if next_words>slots:return False
            if next_words:
                remaining=sum(map(len,missing))+next_words-len(missing)+next_words-int(text.endswith(' '))
                if len(text)+remaining>self.limit:return False
        if final and (missing or len(chunks)<self.minimum or text.rstrip()[-1] in ",;:'-"):return False
        return True

def lexical_copy(q,model,tokenizer,prompt,generate,sampler):
    language=CopyLanguage(q)
    if not language.required.issubset(language.words) or len(language.required)>language.maximum or language.minimum>language.maximum:
        return []
    vocab=pieces(tokenizer)
    # A full character budget can rule out punctuation. Record the rank of
    # any ordinary phrase boundary in the UNMASKED next-token distribution.
    boundary_ids=set(tokenizer.eos_token_ids)|{i for i,t in vocab.items() if t in ('.','!','?')}
    answers=[];traces=[];alternatives=[]
    for focus in ('Invite the reader to act.', 'Name a concrete benefit or image.', 'Write a compact memorable alternative.'):
        data={**q,'earlierOptions':answers,'approach':focus}
        if language.limit<180:
            data['style']='Very short words. Fit within '+str(language.limit)+' characters including spaces.'
        if 0 in language.positions:data['firstLetter']=language.positions[0]
        tokens=prompt('Write one complete natural English tagline that fits this brief. Output just the tagline. Use concrete everyday words. Include all required words.',data)
        current='';done=False;decisions=[];boundaries=[]
        def restrict(history,logits):
            nonlocal current,done
            choice=None
            if done:choice=next(iter(tokenizer.eos_token_ids))
            else:
                ranking=mx.argsort(-logits[0])
                if current and language.possible(current,True):
                    top=ranking[:128].tolist()
                    natural=next((i for i,idx in enumerate(top,1) if idx in boundary_ids),None)
                    boundaries.append((current.strip(),natural,len(decisions)))
                for bound in (192,2048,ranking.shape[0]):
                    for rank,idx in enumerate(ranking[:bound].tolist(),1):
                        if idx in tokenizer.eos_token_ids:
                            if language.possible(current,True):choice=idx;done=True;break
                        else:
                            piece=vocab.get(idx)
                            if piece and language.possible(current+piece):
                                choice=idx;current+=piece;break
                    if choice is not None:
                        decisions.append((len(current),rank,done));break
                if choice is None:
                    decisions.append((len(current),None,True))
                    done=True;choice=next(iter(tokenizer.eos_token_ids))
            mask=mx.full((logits.shape[-1],),-mx.inf);mask[choice]=0
            return logits+mask
        line=generate(model,tokenizer,prompt=tokens,max_tokens=min(55,language.maximum*5+8),
                      sampler=sampler,logits_processors=[restrict],verbose=False).strip()
        if language.possible(line,True) and line not in answers:
            answers.append(line)
            boundary=next((r for t,r,_ in reversed(boundaries) if t==line),None)
            traces.append(dict(boundaryRank=boundary,boundaryTopK=128,stopRank=decisions[-1][1] if done else None,closed=done,
                               maxPieceRank=max([r for _,r,eos in decisions if not eos] or [0]),
                               tailPieceRank=next((r for _,r,eos in reversed(decisions) if not eos),None)))
        # Prefer complete earlier clauses to continuations forced by a later
        # budget boundary. Each candidate is rechecked by the public verifier.
        if boundaries and not any(r and r<=8 and t==line for t,r,_ in boundaries):
            options=[(r,t,n) for t,r,n in boundaries if r and r<=8 and t!=line and t not in answers and len(WORD.findall(t))>=2]
            if options:
                r,t,n=min(options,key=lambda v:(v[0],-len(v[1])))
                alternatives.append(dict(text=t,decoding=dict(boundaryRank=r,boundaryTopK=128,stopRank=None,closed=False,earlierBoundary=True,
                    maxPieceRank=max([rank for _,rank,eos in decisions[:n] if not eos] or [0]))))
    return [dict(text=t,decoding=trace) for t,trace in zip(answers,traces)]+alternatives
