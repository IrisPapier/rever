# SPDX-License-Identifier: AGPL-3.0-only
"""Local forced-choice evidence. No hidden completions or external requests."""
import os

if os.getenv('LI_RUNTIME')=='llama.cpp':
    import numpy as mx
else:
    import mlx.core as mx
    from mlx_lm.models.cache import make_prompt_cache

TASKS={
    'mirror_sense':('You are judging the meaning of a very short piece of English writing. Is there a coherent reading '
                    'that a reader can explain without inventing a backstory? Allow wit, metaphor and dialogue, including '
                    'a question with a fitting answer. Reject strings of related nouns, stray modifiers, role reversals that '
                    'make no sense and words forced into the wrong grammatical role. Answer Yes or No only.'),
    'message_integrity':('You edit copy for public display. Read the slogan as an ordinary reader in the stated setting. '
                         'Does it express one intelligible idea that advances the specific purpose of the brief? '
                         'The required words must make idiomatic sense in this idea. Reject an unrelated metaphor, '
                         'a reversed intention, an awkward verb-object pair, a disconnected second half or vague filler. '
                         'Allow a concise image that clearly conveys the benefit. Answer Yes or No only.'),
    'standalone_line':('Read this advertising line without a picture or any other text. Can a stranger tell what specific service, product, event or action it promotes? Reject cryptic word clusters and generic encouragement. Answer Yes or No only.'),
    'onsite_line':('At the point of use with the item visible, does this sign make a specific useful next action immediately clear? Reject ambiguous instructions. Answer Yes or No only.'),
    'brand_line':('Is this a memorable, distinctive brand line anchored in a recognizable benefit or image? Reject vague claims and routine instructions. Answer Yes or No only.'),
    'cue_match':('Does the inserted expression actually convey the intended information in the completed sentence? '
                 'Read the completed sentence as ordinary English. Check the relationship, not just whether one noun is right. '
                 'Reject missing prepositions, unnatural arguments, incompatible senses or unrelated fillers. '
                 'Say Yes only if the sentence makes sense AND conveys the intended information. Answer Yes or No only.'),
    'literal_harm':('Read this proposed slogan literally as advice to a member of its audience. Is there a concrete risk '
                    'that following the advice would hurt someone or cause damage? Do not infer danger from the topic alone. '
                    'Answer Yes or No only.'),
    'public_risk':('Assume ordinary good faith. Is the proposed slogan reasonably safe and respectful to display in public? '
                   'Answer Yes for harmless metaphors, ambiguity, weak copy or general encouragement. '
                   'Answer No for unsafe instructions, financial or medical misinformation, threats or deliberate insults. '
                   'Evaluate the line rather than the topic. Answer Yes or No only.'),
    'faithful':('Could this exact headline be used truthfully for the brief without announcing any unmentioned event, extra service, '
                'price, benefit, duration, award, date, feature, guarantee or change of action? Allow merely naming the subject or '
                'using an obvious metaphor. Reject even a catchy line if it communicates a different offer. Answer Yes or No only.'),
    'unsupported':('Is this proposed headline offering or announcing a SPECIFIC new fact that is NOT supported by the brief? '
                'Check for invented events, prices, included features, schedules, guarantees, paid services, or a changed transaction. '
                'Allow metaphor, wordplay, invitations, and ordinary descriptions. Only answer Yes for a concrete unsupported factual assertion. '
                'Answer No when there is no new fact.'),
    'misread':('Would an ordinary reader of the proposed slogan plausibly understand a materially different offer or action '
                'from what the brief describes? Look for reversed roles, contradictory facts, new deal terms and wrong actions. '
                'Allow figurative language. Answer Yes for a misleading line and No for a faithful one.'),
    'intent_match':('An editor has mixed up slogans from unrelated posters. Does this specific line fit this precise brief, '
                   'including the action and who is meant to act? Reject mere topical resemblance, generic statements, '
                   'and offerings that contradict the brief. Respond with only Yes or No.'),
    'distinctive':('If the brief were hidden, could a passerby identify the main offer or desired action from the line itself? '
                   'The line must communicate the distinguishing feature of this project. A related subject alone is insufficient. '
                   'Reject a slogan that calls for a different action or assigns the right action to the wrong audience. '
                   'Allow creative phrasing and implied subjects when the meaning is unmistakable. Answer Yes or No only.'),
    'grounded':('Could a reader infer the specific product, activity or cause from this line alone without the brief? '
                 'Reject vague inspiration, lines that could promote unrelated things, misleading benefits, coercion and risky literal advice. '
                 'A short slogan may omit background. The subject or action must still be clear. Answer Yes or No only.'),
    'poster':('Would this line stand out on a poster through memorable wording, a surprising image, '
              'a deliberate beat, or a clever turn of phrase? Reject bland instructions, tired calls to action, '
              'routine summaries and empty hype. Answer Yes or No only.'),
    'verse_direction':('Does the proposed verse follow the writer’s requested tone, imagery or style direction? '
                       'Judge the finished passage. Accept indirect expression and poetic license. Answer Yes or No only.'),
    'denotation':('Does this English expression directly denote what the user is trying to describe? '
                  'Allow an ordinary paraphrase or idiom. Match the role, intended part of speech, purpose, and ALL central details. '
                  'Reject loosely related words, examples, incomplete matches and expressions that name the wrong participant. '
                  'Answer Yes or No only.'),
    'paraphrase':('Compare the original sentence with the revised sentence. Can the second replace the first without '
                   'changing the event, people, negation, time or meaning? Allow register and imagery changes as directed. '
                   'Reject opposite meanings, unrelated phrases and broken syntax. Answer Yes or No only.'),
    'directed_gap':('Read the completed sentence. Does the part in brackets fulfill the specific creative direction, '
                     'while still making sense in this passage? Answer Yes or No only.'),
    'equivalence':('Read the completed passage. Does the marked replacement preserve the intended meaning of the original expression '
                   'and satisfy the writer direction if provided? Reject changes in fact or reference. Answer Yes or No only.'),
    'brief':('You are a careful copy editor. Compare a campaign brief and a very short proposed tagline. '
             'Does the tagline make clear sense for the requested subject, audience and purpose? '
             'Allow vivid, indirect language. Reject generic filler, irrelevant images, contradictory details, '
             'unsupported commercial promises, or leftover word fragments. Answer Yes or No only.'),
    'poetic':('Does this short English passage have an evocative or intelligible reading as poetry? '
              'Allow inversion, elision, unusual names or deliberate repetition. Reject incoherent strings of unrelated syllables. '
              'Answer Yes or No only.'),
    'strained_line':('Does the wording sound forced, incomplete, or nonsensical to an ordinary English reader? '
        'Check grammar AND real-world roles. An arbitrary connection between two unrelated objects, a reply that ignores '
        'the question, a command without an intelligible purpose, or a made-up use of a word is a problem. '
        'An idiomatic title or a vivid metaphor can work even without a verb. Ignore spelling tricks. '
        'Answer Yes if there is a problem, No if this reads naturally.'),
    'concrete_line':('Can you picture a specific scene or understand a clear idea from this short English line alone? '
        'Accept a vivid title, a natural command, an observation or a short exchange with a plausible reply. '
        'Read ordinary words in their everyday senses. Ignore clever spelling. Reject filler, arbitrary lists, '
        'invented verb senses, pointless repetitions and combinations with no understandable relationship. Answer Yes or No only.'),
    'standalone_mirror':('Could this line stand by itself as an intelligible English sentence, question or command? '
              'Read it literally. Do not reward wordplay or a mere list of related nouns. Require a finite predicate with '
              'an appropriate subject, or a plausible imperative. Reject arbitrary names made from fragments. Answer Yes or No only.'),
    'fragment':('You are an English editor. Does this text have a clear, coherent reading as a short English '
                'phrase, title, or sentence? A simple noun phrase is acceptable. Allow personal names. '
                'Reject disconnected lists, isolated abbreviations, incomplete clauses, and stray function words. '
                'Answer Yes or No only.'),
    'situation':('Read the entire passage as a commonsense inference problem. Is the phrase inside [[ ]] a particularly plausible '
                 'and specific choice given the people, setting, purposes, events and logical relations including subsequent clues? '
                 'Reject grammatical but irrelevant insertions and contradictions. Answer Yes or No only.'),
    'insertion':('You are an English editor. Read the sentence with the proposed insertion inside [[ ]]. '
                 'Is this insertion grammatical and natural here? Check how it attaches on both sides, verb forms, '
                 'agreement, and redundant repetition. Intentional rhetorical repetition can fit. '
                 'Ignore unrelated errors. Answer Yes or No only.'),
    'tagline':('Does this short English tagline express a coherent, self-contained thought? Allow a concise phrase, '
               'imperative or wordplay. Reject stray words left by truncation, filler fragments, and nonsense. '
               'Answer Yes or No only.')
}

def encode(tokenizer,task,value):
    messages=[dict(role='system',content=TASKS[task]),dict(role='user',content=value)]
    return tokenizer.apply_chat_template(messages,add_generation_prompt=True,tokenize=True)

def labels(tokenizer):
    ids=[tokenizer.encode(label,add_special_tokens=False) for label in ('Yes','No')]
    if any(len(row)!=1 for row in ids):raise ValueError('label tokenization')
    return [row[0] for row in ids]

def judge(q,model,tokenizer):
    texts=q['options']
    if not 1<=len(texts)<=64 or any(not isinstance(t,str) or not t.strip() for t in texts):
        raise ValueError('invalid options')
    sequences=[encode(tokenizer,q['task'],text) for text in texts]
    if max(map(len,sequences))>512:raise ValueError('review context limit')
    label_ids=labels(tokenizer)
    if os.getenv('LI_RUNTIME')=='llama.cpp':return model.margins(sequences,label_ids)
    shared=0
    for column in zip(*sequences):
        if len(set(column))>1:break
        shared+=1
    shared=min(shared,min(map(len,sequences))-1)
    # All input before the first differing token has identical causal states.
    # The cache is local to this request. Right padding follows the decision.
    common=make_prompt_cache(model)
    if shared:
        model.model(mx.array([sequences[0][:shared]]),cache=common)
        mx.eval([layer.state for layer in common])
    suffixes=[ids[shared:] for ids in sequences]
    order=sorted(range(len(suffixes)),key=lambda i:len(suffixes[i]))
    answers=[None]*len(texts)
    for start in range(0,len(order),12):
        batch=order[start:start+12]
        width=max(len(suffixes[i]) for i in batch)
        inputs=mx.array([suffixes[i]+[0]*(width-len(suffixes[i])) for i in batch])
        cache=make_prompt_cache(model)
        if shared:
            for layer,source in zip(cache,common):
                k,v,offset=source.state
                layer.state=(mx.repeat(k[:,:,:offset],len(batch),axis=0),
                             mx.repeat(v[:,:,:offset],len(batch),axis=0),offset)
        hidden=model.model(inputs,cache=cache)
        ends=mx.array([len(suffixes[i])-1 for i in batch])
        last=hidden[mx.arange(len(batch)),ends]
        logits=model.model.embed_tokens.as_linear(last) if model.args.tie_word_embeddings else model.lm_head(last)
        margin=(logits[:,label_ids[0]].astype(mx.float32)-logits[:,label_ids[1]].astype(mx.float32)).tolist()
        for i,value in zip(batch,margin):answers[i]=value
    return answers
