# SPDX-License-Identifier: AGPL-3.0-only
"""Construct extra campaign options from openings chosen before word constraints.
Only the unchanged document verifier may admit any resulting proposal.
"""
import re
from mlx_lm import stream_generate
from mlx_lm.sample_utils import make_sampler

def proposals(q,model,tokenizer,prompt,complete):
    import os
    anchored=os.getenv('LI_MESSAGE') in ('anchored','situated','dispatch','context')
    source=q['brief'].rsplit('\nPlacement — ',1)[0]
    placement=q['placement']
    instruction={'onsite':'Use an immediate action. Name the object or activity at the point of use. Aim for 5 to 9 words.',
        'brand':'Express a distinctive benefit through wordplay, a strong contrast or an image, for use under a logo. Aim for 5 to 10 words.',
        'standalone':'This poster has no picture. Give the offer, what makes it distinctive and the desired action. Aim for 7 to 12 words.'}[placement]
    must=q['constraints'].get('requiredWords',[])
    # Never let the extra word become a surrogate for the subject of the brief.
    openings=complete('Start five different English headlines about the given subject. '+instruction+
        ' Return ONLY the first two to four words of each, one opening per line. Include a concrete action or a specific noun from the brief in each opening. Use five different first words. No punctuation, lists or labels.',
        {'subject':source},44)
    if anchored:
        purpose=source.split('\n')[0]
        clean=re.sub(r'^(?:please +)?(?:promote|introduce|advertise|launch|announce|encourage|help|invite|ask|urge|offer|inspire) +','',purpose,flags=re.I)
        # Preserve content and modifier order. Do not convert an audience to an object.
        key=re.findall(r"[A-Za-z]+(?:[-'][A-Za-z]+)*",clean)
        if 2<=len(key)<=7 and not re.search(r'\b(?:to|at|of|for|on|with|from|in|through|into|that|who)\b',clean,re.I):
            noun=re.sub(r'^(?:a|an|the) +','',clean,flags=re.I).strip('.!? ')
            if re.fullmatch(r"[A-Za-z][A-Za-z '’-]+",noun):
                starts={'onsite':'Try the ','standalone':'Discover the ','brand':'Your '}
                openings=starts[placement]+noun+'\n'+openings
    seen=set()
    options=[]
    for line in openings.splitlines():
        clean=re.sub(r'^\s*(?:[-*•]|\d+[.)])?\s*','',line).strip(' "\'“”.,!?:-—')
        if not re.fullmatch(r"[A-Za-z]+(?:[ '’-][A-Za-z]+){0,5}",clean):continue
        first=clean.lower().split()[0]
        if first in seen or first in [w.lower() for w in must]:continue
        seen.add(first)
        if len(seen)>(2 if os.getenv('LI_MESSAGE')=='context' and q.get('enough') else 3 if anchored else 4):break
        lead=' '.join(clean.split()[:6 if anchored else 4])
        task=('Complete ONE English advertising headline starting exactly with the supplied opening. '+instruction+
            (' The finished line MUST include the literal word(s) '+', '.join(must)+'. Use the words idiomatically.' if must else '')+
            ' Keep the specific action or product and distinguishing feature. No invented claims. Finish the thought. Output the single headline, nothing else.')
        if anchored:
            task+=' Deliver a real benefit or useful action without contradicting the brief. No unsupported promises of performance, speed or availability. Avoid hollow superlatives.'
        ids=prompt(task,{'subject':source,'constraints':q['constraints'],'opening':lead})
        initial=tokenizer.encode(lead,add_special_tokens=False)
        ids+=initial
        generated=[]
        suffix=''
        for item in stream_generate(model,tokenizer,prompt=ids,max_tokens=24,sampler=make_sampler(temp=0)):
            if item.finish_reason!='stop':generated.append(item.token)
            suffix+=item.text
            if '\n' in suffix or item.finish_reason:break
        # Incremental detokenizers may strip the first space of a continuation.
        # Decode the opening and tail together so punctuation and inflections survive.
        value=tokenizer.decode(initial+generated).split('\n')[0].strip(' "“”')
        if not value.startswith(lead):continue
        if len(value)>len(lead) and len(value.split())<=18 and not value.endswith((',',':','—','-')) and (item.finish_reason!='length' or '\n' in suffix):
            options.append(value)
    return options

def alternatives(q,model,tokenizer,prompt):
    """Vary line openings without modifying bytes inside a word or any proof."""
    from mlx_lm import generate
    import mlx.core as mx
    from studio_tasks import lines
    must=q['constraints'].get('requiredWords',[])
    source=q['brief'].rsplit('\nPlacement — ',1)[0]
    medium={'onsite':'A sign at the actual point of use. Lead with a specific immediate action. Name the object or activity. Aim for 4 to 8 words.',
            'brand':'A tagline below a logo. Tie a memorable image or a benefit to the distinguishing product feature. Aim for 4 to 9 words.',
            'standalone':'A poster seen without any illustration. Name the actual product or activity AND its special feature or destination in each line. Aim for 6 to 12 words.'}[q['placement']]
    task=('Write five English advertising headlines, each with a different opening. '+medium+
          ' Keep the original purpose, who does what, and the defining detail. Prefer concrete words from the brief. '
          +('Put every mandatory word in each headline in an idiomatic phrase after the opening words. Avoid unrelated metaphors. ' if must else '')+
          'Respect the limits. No generic motivational fragments, fabricated features, dates, offers or factual promises. '
          'Return exactly one complete line per headline without commentary, labels or numbering.')
    ids=prompt(task,{'brief':source,'requirements':q['constraints']})
    blocked=set()
    def avoid(word):
        for text in {word.lower(),word.capitalize(),word.upper()}:
            for prefix in ('',' '):
                pieces=tokenizer.encode(prefix+text,add_special_tokens=False)
                if len(pieces)==1:blocked.add(pieces[0])
    for word in must:avoid(word)
    first=True
    def diversify(tokens,logits):
        nonlocal first
        if len(tokens)>len(ids):
            last=int(tokens[-1].item())
            piece=tokenizer.decode([last])
            if first and piece.strip().isalpha() and len(piece.strip())>=3:avoid(piece.strip())
            if piece.strip():first=False
            if '\n' in piece and not piece.rsplit('\n',1)[-1].strip():first=True
        if first and blocked:
            logits=logits.at[:,mx.array(sorted(blocked))].add(-mx.inf)
        return logits
    answer=generate(model,tokenizer,prompt=ids,sampler=make_sampler(temp=0),max_tokens=106,logits_processors=[diversify],verbose=False)
    return [v for v in lines(answer,5) if 1<len(v.split())<=18 and not v.endswith((',',':','—','-'))]
