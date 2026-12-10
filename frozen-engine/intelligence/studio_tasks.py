# SPDX-License-Identifier: AGPL-3.0-only
"""Prompt policies for independent creative tasks. All generation is local."""
import re, os

def lines(answer, maximum=10):
    replies=[]
    for line in answer.splitlines():
        value=re.sub(r'^\s*(?:[-*•]\s+|\d+[.)]\s*)','',line).strip(' \t"“”*')
        if value and value.casefold() not in {x.casefold() for x in replies}:
            replies.append(value)
    return replies[:maximum]

def reverse_lookup(q,complete):
    output=('natural English expressions of 2 to 7 words. Give the conventional name or idiom first. '
            'If no fixed expression is exact, also give concise compositional phrases that capture the whole meaning.'
            if q['phrase'] else 'single English dictionary words. Prefer the base form for actions.')
    instruction=('You are an English reverse dictionary. Infer what the writer is trying to name, even in imperfect English. '
                 'Resolve the role, purpose and relationships between things. If several qualities are requested, capture them together. '
                 'For an action give verbs, not people, tools or related topics. For an object give the object itself, not its parts or surroundings. '
                 'Return six different '+output+' One answer per line. No explanations or labels.')
    alternatives=lines(complete(instruction,q,72),8)
    if not q['phrase']:
        return alternatives
    name=complete('You are solving a reverse dictionary puzzle. Read this informal definition. '
                  'Reply with the single most likely conventional English expression, usually two or three words. '
                  'Only the expression itself.',q['description'],20)
    return [name,*alternatives]

def replacements(q,complete):
    instruction=('Rewrite only the blank in an English passage. Read both sides as fixed text. '
                 'Return five idiomatic alternatives of two to six words that fit verbatim, without repeating adjacent words. '
                 'When the original is supplied, preserve its meaning, reference, tense and register unless the writer requests a change. '
                 'Respect every cue after the blank. One insertion per line. No numbering or explanations.')
    return lines(complete(instruction,q,75),7)

def rewrite_passage(q,complete):
    left,right=q['passage'].split('◇',1)
    original=q.get('original')
    data={'before':left[-320:],'after':right[:320],'author_request':q.get('direction'),'constraints':q.get('constraints')}
    if original:
        data['original_sentence']=left[-320:]+'['+original+']'+right[:320]
    system=('Propose four different MULTI-WORD English phrases to fit exactly between before and after. '
            'First read the original sentence if present. Preserve the meaning and tense of the bracketed words. '
            'Each phrase must have at least two separate words, at most six. A single synonym will be discarded. '
            'Use a short descriptive phrase, phrasal verb, idiom or other natural group of words. '
            'Mentally read each completed sentence from start to finish. Check its verb form and prepositions. '
            'Follow the author request. Output one phrase per line inside square brackets, no surrounding sentence.')
    answer=complete(system,data,80)
    return re.findall(r'\[([^\[\]\n]+)\]',answer)[:6] or lines(answer,6)

def run(op,q,complete):
    if op=='mirror_images':
        task=('You are choosing concrete English images for a writer. Read the intended subject, not the writing instructions. '
              'Choose four individual words from the supplied vocabulary that best evoke the subject. '
              'Then add four short everyday words of your own, especially visible objects, expressive verbs and vivid contrasts. '
              'Prioritize a close association. Ignore spelling and do not compose a sentence. Return only eight words separated by commas.')
        raw=complete(task,q,42)
        return list(dict.fromkeys(re.findall(r'\b[a-z]{3,12}\b',raw.lower())))[:10]
    if op=='voice_lines':
        # Ask for a reading, never trust the model to check a palindrome.
        task=('Choose up to three lines whose meaning can be brought out through punctuation. Imagine a title, '
              'a real conversation or a command with an afterthought. Respect the subject if given. '
              'Copy the words of each selected line EXACTLY, in their original order. Only adjust capitalization and punctuation. '
              'Use a question and an answer only when the second idea clearly responds to the first. '
              'Do not invent proper names. Skip arbitrary lists or clumsy lines. If nothing works, reply NONE. '
              'One punctuated line per row, no labels, quotation marks, IDs or commentary.')
        return lines(complete(task,q,55),3)
    if op=='read_clauses':
        options=q['options']
        task=('Read these numbered fragments as potential lines in an English literary anthology. Ignore spelling tricks. '
              'Select up to four lines that express a clear thought, command, picture, or witty exchange, strongest first. '
              'Give priority to a surprising idea that makes sense. Reject implausible word salads and empty juxtapositions. '
              'You may select none. Output only the selected integer IDs separated by commas or NONE.')
        raw=complete(task,{'theme':q.get('theme',[]),'lines':{str(i+1):v for i,v in enumerate(options)}},24)
        if not re.fullmatch(r'\s*\d+(?:\s*,\s*\d+){0,3}\s*',raw):return []
        return list(dict.fromkeys(int(i)-1 for i in raw.split(',') if 1<=int(i)<=len(options)))
    return {'headline':headline,'short_poster':short_poster,'cue_fill':cue_fill,'prose':prose,'source_copy':source_copy,'concept_copy':concept_copy,'poster_series':poster_series,'rewrite_lines':rewrite_lines,'rewrite_passage':rewrite_passage,'connections':connections,'paraphrases':paraphrases,'choose_term':choose_term,'campaign':campaign,'reverse_lookup':reverse_lookup,'replacements':replacements}[op](q,complete)

def campaign(q,complete):
    instruction=('Write eight competing English taglines for one poster. Read the purpose and audience, then speak to that audience directly. '
                 'Every single line must name the specific product, event or action in the brief. Assume there is no picture, no logo and no other text. '
                 'A stranger must know what this campaign promotes from that line alone. Use inviting, respectful, safe language. '
                 'Keep the promise grounded in the brief. Vary the hooks: a two-beat contrast, a sound echo, '
                 'a striking physical image, an unexpected turn, a tiny story, an invitation, an apt pun, a spare line. '
                 'Favor two to seven words. Never invent a price, guarantee or factual claim. Avoid generic motivational filler. '
                 'Each line must stand alone and respect all required words and limits. Output one finished tagline per line, '
                 'without numbering, labels, commentary or quotation marks.')
    placement=q.get('placement')
    if placement:
        scene={'standalone':'This is the only text on a poster without pictures. Keep the concrete subject, intended action and distinguishing detail or destination. A reader should understand the offer without seeing the brief. Avoid telegraphic fragments.',
               'onsite':'The object is visible at the point of use. Give a short, specific action someone can take right here. Use natural spoken English and one recognizable cue.',
               'brand':'The line appears with a logo. Express one distinctive product benefit through an image, contrast or memorable sound. Avoid instructions unless essential.'}[placement]
        size='Aim for 5 to 10 words.' if placement=='standalone' else 'Aim for 3 to 7 words.'
        instruction=('Write seven different English slogans. '+scene+size+' Retain the action in the brief. Do not invent equipment or how to use it. Never assume a date, color, location, mechanism or offer. Use only details stated by the author. '+' Address the intended audience. Vary the rhythm, imagery, contrasts, wordplay and invitations. Never sacrifice meaning for brevity. Respect explicit limits. Do not invent facts or offers. One line per slogan, no labels, numbering or quotes.')
    replies=lines(complete(instruction,q,160 if placement else 132),7 if placement else 8)
    second=('Create four English campaign lines, each naming the concrete subject AND its distinctive benefit, event or action. '
            'Each must fit a small poster without other context. Use a clear, warm voice, vivid verbs and balanced rhythm. '
            'Try a repeated opening, a before-and-after contrast, a question with a punchline and one clean statement. '
            'Prefer four to nine words each. Follow mandatory constraints. Avoid shock, invented facts, stock phrases, '
            'generic calls to action, and anything dangerous if taken literally. Return only the four lines without labels.')
    if placement:
        second=('Write five alternative English lines. '+('Name the object or event explicitly AND the action requested by the brief in every line. These signs are read where the action happens. No unexplained pronouns. Do not invent instructions for equipment.' if placement=='onsite' else scene)+' Start with a complete, inviting line that names the specific subject. Try a question and answer, a pair of balanced clauses and a conversational invitation. Include what makes this brief unique. Omit generic filler and unsupported claims. Do not add dates, colors, promises or technical details. '+size+' Follow all constraints. Output only the lines.')
    if placement and os.getenv('LI_MESSAGE','off') in ('draft','both'):
        channel={'standalone':'Name the specific offer, action AND what sets it apart. A passerby sees nothing but your line. Use 6 to 12 words if permitted.',
                 'onsite':'People are already there. Lead with an immediately useful action and name the object or activity. Use 4 to 9 words if permitted.',
                 'brand':'Give a distinctive image of what makes this product different. Use a concrete word from its field and let the benefit land in the final beat. Use 4 to 9 words if permitted.'}[placement]
        hinge=('In every line put the required words INSIDE or at the END of the line. They are a language constraint, not a change of topic. '
               'Use them in a natural collocation, a comparison or a payoff that makes sense in this field. ' if q.get('constraints',{}).get('requiredWords') else '')
        second=('Write five polished English slogans. '+channel+' '+hinge+
                'Protect the distinctive relation in the brief, including who does what to what. Never undermine the point of the product. '
                'Use five different openings. Try a concrete transformation, a before and after, a witty contrast, a question and a vivid invitation. '
                'Be accurate and idiomatic. Avoid dates, invented features, empty calls to action and unexplained pronouns. '
                'Respect all constraints. Return just five finished lines, one per line without labels or numbering.')
    material=q
    if placement and os.getenv('LI_MESSAGE') in ('source2','source2rank'):
        original=q['brief'].rsplit('\nPlacement — ',1)[0]
        subject=original.split('\nCreative direction — ',1)[0]
        subject=re.sub(r'^(?:please\s+)?(?:promote|advertise|launch|introduce|announce|create a slogan for)\s+','',subject,flags=re.I)
        essential={'standalone':'Identify exactly what is offered or requested and what makes it special. The reader sees no illustration. Give the concrete destination or audience when it matters. Aim for 6–12 words.',
                   'brand':'Pair the product category with a distinctive benefit or an image of it in use. The reader sees the logo. Aim for 4–9 words.',
                   'onsite':'Give the next action a person can take here and identify the relevant object or activity. Aim for 4–9 words.'}[placement]
        must=q['constraints'].get('requiredWords',[])
        material={'subject':subject,'requirements':q['constraints']}
        if original!=subject and '\n' in original:material['full_brief']=original
        if must:
            colloquial=complete('Write three everyday English phrases of 2–5 words that use the exact required words naturally, in their usual sense. Prefer phrases ending with the required word. One per line, no commentary.',must,32)
            material['optional_phrasing']=lines(colloquial,3)
        second=('Write five very different English advertising lines for the given SUBJECT. '+essential+
                ' Each line must include at least TWO important words from the SUBJECT, including the word that distinguishes this offer from similar ones. '
                'Keep a meaningful action or image. Vary the opening, sentence structure and rhythm. Avoid clichés, unsupported features, facts or promises. '
                +('Start every line with a word from the subject. Work the mandatory words into the second half as a natural payoff. Use the exact spelling. ' if must else '')+
                'Honor every requirement. Give finished slogans only, one per line.')
    if placement and os.getenv('LI_MESSAGE') in ('editor','editorrank'):
        original=q['brief'].rsplit('\nPlacement — ',1)[0]
        # Draft the underlying action without the lexical distraction first.
        task=original.split('\nCreative direction — ',1)[0]
        intent=complete('What specifically is this asking people to do, use or try? In one plain English sentence, explain the actual offer and its defining feature to a reader who knows nothing about it. No slogans, imagined features or commentary.',task,46)
        medium={'standalone':'a poster with no picture. Say exactly what is on offer, for whom or where relevant, and its special feature. Use 7 to 12 words',
                'onsite':'a sign where this happens. Tell the reader what to do with which object. Use 5 to 9 words',
                'brand':'a line beneath the logo. Turn the defining feature into a vivid, relevant benefit. Use 5 to 10 words'}[placement]
        material={'source':original,'plain-language reading (check against source)':intent,'limits':q['constraints']}
        must=q['constraints'].get('requiredWords',[])
        second=('Rewrite the plain-language sentence as five memorable English public messages for '+medium+' unless the author specifies otherwise. '
                'Retain the actual subject and its defining feature in each. Give one direct invitation, one playful line, one question, one contrast and one surprise. '
                +('Include '+', '.join('“'+word+'”' for word in must)+' in every message, but never as the first word. Build each message around the subject. ' if must else '')+
                'Only the source supplies facts. No invention, vague hype or explanation. Return five lines with no labels or numbers.')
    if placement=='onsite' and os.getenv('LI_MESSAGE')=='dispatch':
        # Preserve the first pool. Work out the action before the rhetorical device.
        material={'request':q['brief'].rsplit('\nPlacement — ',1)[0],'constraints':q['constraints']}
        second=('Write five short signs for readers already at the place described. Address them directly. '
                'Start each with a different clear verb or an object they recognize. Give the precise next step. '
                'Identify what to use, where to go or what to do with the item. Keep the verb and object together. '
                'If promoting a product, invite people to try its defining feature. Never invent buttons, locations, '
                'special offers or instructions. Keep any prohibition intact. Aim for four to nine words. '
                'Respect all constraints. '+('Place the required words in a short second beat after the instruction, '
                'or embed them naturally without replacing the action or its object. ' if q['constraints'].get('requiredWords') else '')+
                'Only five distinct finished lines, no labels, quotes or numbers.')
    if placement and os.getenv('LI_MESSAGE')=='situated':
        # Give the second writer the subject before showing lexical constraints.
        # Do not feed the first drafts back in as a source of facts.
        source=q['brief'].rsplit('\nPlacement — ',1)[0]
        material={'source':source,'limits':q['constraints']}
        if q.get('explore'):material['explore']=q['explore']
        lens={'onsite': 'Place the reader at the point of use. Begin with an ordinary action verb and name its actual object. Keep a location if supplied and useful. Avoid reciting goals. Use four to nine words.',
              'standalone': 'The reader has no picture or context. Give the actual offer or invitation with its distinguishing feature. Keep the destination or audience when relevant. Aim for seven to twelve words.',
              'brand': 'The reader sees the logo. Make the distinctive benefit memorable with a physical image, a contrast or a turn of phrase. Anchor every line in the particular product or service. Aim for four to ten words.'}[placement]
        hinge=(' Work the required words naturally into the second half of each line as a payoff. Keep the literal subject, action and object clear even without that payoff. Never replace a product or action with a required metaphor.' if q['constraints'].get('requiredWords') else '')
        second=('Write five English campaign lines using five different openings. '+lens+hinge+
                ' Follow explicit constraints before suggested lengths. Keep who does what to whom exactly as in the source. '
                'No invented features, locations, dates, offers or instructions. Each line must make sense on its own. '
                'Only five finished lines, one per line, no labels or numbers.')
    if not placement or os.getenv('LI_MESSAGE') not in ('leads','leadscore','diverse','varied'):
        replies.extend(lines(complete(second,material,114 if placement else 94),5 if placement else 4))
    return [s for s in replies if not re.search(r'^(?:tagline|slogan|option|contrast|hook|image|pun|line|invitation)\b[^:]{0,12}:',s,re.I)
            and 0<len(s.split())<=18 and not s.endswith((',',':','—','-'))]

def connections(q,complete):
    prompt=('Write the missing English words. Decide what kind of phrase or discourse marker belongs in the blank, '
            'guided by the intentions and events on BOTH sides of the blank. Offer four everyday two to six word answers, '
            'one per line, without numbering.')
    return lines(complete(prompt,q['draft'].replace('◇','_____'),58),5)

def paraphrases(q,complete):
    prompt=('Write a small English thesaurus entry for this sense. Start with a natural concise paraphrase, '
            'then give three familiar expressions that would be understood without an explanation. Output four lines, '
            'no labels or numbering.')
    return lines(complete(prompt,q['description'],60),4)

def choose_term(q,complete):
    instruction=('A writer is trying to find an expression. Choose exactly one proposed English answer. '
                 'It must capture the whole intended concept, including purpose and all coexisting properties. '
                 'Prefer established, idiomatic expressions over an invented label. If no standard name exists, prefer a precise '
                 'natural paraphrase over a catchy but misleading answer. Avoid repeating the question. '
                 'For an action choose a verb expression, for a thing choose a noun expression. '
                 'Return only the integer number of your choice, or 0 if none fit.')
    result=[]
    for order in (list(range(len(q['options']))),list(reversed(range(len(q['options']))))):
        opts={str(i+1):q['options'][idx] for i,idx in enumerate(order)}
        answer=complete(instruction,{'description':q['description'],'options':opts},6)
        match=re.fullmatch(r'\s*(\d+)\.?\s*',answer)
        choice=int(match[1]) if match else 0
        result.append(order[choice-1] if 0<choice<=len(order) else -1)
    return result

def rewrite_lines(q,complete):
    system=('Complete this exact English sentence in three different ways. Replace the diamond with a phrase of 2 to 6 words. '
            'Honor the writing direction. If an original is given, preserve its sense and tense. '
            'Write the entire completed sentence each time, one per line. Copy text to the left and right exactly. '
            'Only the new words may change. No explanations, brackets or numbering.')
    return lines(complete(system,q,120),3)

def poster_series(q,complete):
    instruction=('You are a senior copywriter. A short line will appear alone on a poster. '
                 'Find the distinctive offer or the one behavior this audience should remember. '
                 'Write eight substantially different lines that communicate THAT point, not just the general topic. '
                 'Do not lose a distinctive property, condition, or beneficiary. Use concrete everyday words. '
                 'Make the connection obvious without a picture. Each line should earn its last word. '
                 'Vary the rhetorical approach. Try a two-part turn, a rhythmic imperative, a familiar expression '
                 'with one surprising change, a visual image, a sound echo, and a candid invitation. '
                 'No unsupported claims, false promises, instructions that could hurt someone, or shock tactics. '
                 'Keep each to three to eight words unless the constraints require otherwise. '
                 'Return eight finished English lines only. No labels, numbering, hashtags, or explanations.')
    return [s for s in lines(complete(instruction,q,124),8)
            if 0<len(s.split())<=16 and not s.endswith((',',':','—','-'))]

def concept_copy(q,complete):
    # Create a working concept first. Repeating its concrete terms is optional
    # at selection time; the document proof remains independent.
    discover=('From this poster brief identify the ONE concrete offer or action that distinguishes it from other campaigns. '
              'Compress it to one precise English phrase of up to eight words. Include the essential qualifier. '
              'Name the thing and say what makes it different. Omit the audience unless essential. No new claims.')
    core=complete(discover,q['brief'],25)
    system=('Write eight alternatives for the main line on a poster. The poster has no other words or pictures. '
            'A reader who has never seen the brief must understand the concrete offer or action. '
            'Each slogan must express the central idea, including its distinctive qualifier. '
            'Try tight parallel clauses, reversal, an unexpected concrete image, repeated sounds, or a direct invitation. '
            'Economical everyday English. Use an active verb. Cut stock marketing filler. Avoid jokes at anyone’s expense. '
            'Never introduce unsupported prices, dates, promises or unsafe advice. Follow constraints. '
            'Usually 4 to 9 words. Output one standalone line per option. No numbering, labels or explanation.')
    result=lines(complete(system,{**q,'central_idea':core},144),8)
    return [{'text':v,'concept':core} for v in result if 0<len(v.split())<=17 and not v.endswith((',',':','—','-'))]

def source_copy(q,complete):
    # No generated premise. The source describes the product, not the prompt
    # interface, and a separate direction is not a factual sales promise.
    source=q['brief'].split('\nCreative direction — ')[0]
    core=re.sub(r'^(?:please\\s+)?(?:promote|advertise|launch|introduce|announce|encourage|invite|ask|raise awareness of|create a slogan for)\\s+','',source,flags=re.I)
    instruction=('Produce English poster headlines for this brief. Name the concrete thing AND its distinctive benefit or the action. '
        'Be truthful. Do not invent a fact, number, date, offer, feature, or problem. Keep roles straight: who does what, and for whom? '
        'Use the words people use. One standalone idea per line. Give three direct invitations with a playful sound or image, '
        'then three lines with a balanced two-part structure or a twist, then two spare but specific alternatives. '
        'Keep clear enough to understand with no picture. Obey the constraints. Around four to eight words each. '
        'Only the eight lines, no numbers or labels.')
    answers=lines(complete(instruction,q,145),8)
    return [{'text':s,'concept':core} for s in answers if 0<len(s.split())<=16 and not s.endswith((',',':','—','-'))]

def prose(q,complete):
    instruction=('Act as an English line editor. Give six alternatives that can be inserted verbatim at the blank in this sentence. '
        'Each edited sentence must stand on its own as grammatical prose. Preserve the original tense, subject agreement and meaning '
        'where possible. Correct a likely typo if necessary. Do not drop the finite verb of a clause. '
        'If a word already follows the blank, do not include it. Imagine all of the resulting sentence before answering. '
        'Output only the missing words, one to five words per alternative, one per line, no explanations.')
    if q.get('original'):
        inner=q['original']
        example=q['sentence'].replace('[BLANK]','[['+inner+']]')
        instruction=('Help an author revise ONE highlighted expression inside double brackets. Read the original passage below. '
           'Suggest close synonyms or concise rephrasings of the highlighted expression, inflected so that each fits '
           'the SAME grammatical position when replacing it. Correct obvious spelling errors in the original. '
           'Retain tense, subject, referent, participles, prepositions and the surrounding meaning. '
           'Do not copy the highlighted expression. Never include words already outside the brackets. '
           'Give six alternatives of one to five words. Return only the replacement words, one per line, without any brackets.')
        return lines(complete(instruction,{'passage':example,'constraints':q.get('constraints')},78),6)
    return lines(complete(instruction,q,74),6)

def cue_fill(q,complete):
    system=('Finish the English sentence using the specified meaning, not the wording of the definition. '
            'First decide whether it tells where, how, when, why, who, what or what action. '
            'Express the entire answer AS IT APPEARS IN THE SENTENCE, including all necessary articles, '
            'prepositions and helping verbs. Do not turn the location into the direct object. '
            'Return four different two-to-seven-word insertions, each inside [square brackets] on a separate line. '
            'For an action you may use an idiom, phrasal verb or a verb with a modifying adverb. '
            'Read the resulting sentence silently. Do not include the words already present or any commentary.')
    answer=complete(system,q,86)
    return re.findall(r'\[([^\[\]\n]+)\]',answer)[:5] or lines(answer,4)

def short_poster(q,complete):
    c=q['constraints']
    n=c['maxWords']
    if n==1:
        instruction=('Choose four one-word calls to action for this campaign. Start with the actual verb or product the '
                     'audience needs to remember. No vague inspiration or unrelated words.')
    else:
        instruction=(f'Write six distinctive English poster headlines. Use exactly {n} words in each headline. '
            'Choose a concrete noun or verb that identifies this specific subject. Keep it in EVERY line. '
            'Imagine there is no image, brand name, caption or supporting text. Avoid strings of unrelated words. '
            'Try a sound echo, a balanced contrast, an invitation, a visual metaphor, an unexpected twist and a punchy question. '
            'Make the phrasing natural. Punctuation can mark two short beats. No made-up claims, no promises or prices.')
    return lines(complete(instruction+' Follow all constraints. Return one line per option, no labels or explanations.',q,85),6)

def headline(q,complete):
    c=q['constraints']
    n=c['maxWords']
    instruction=(f'Give the specific title for this event, product or activity. Then give four witty, pithy variations on that title '
                 f'that make the point clear even without other text. Use at most {n} words in each entry. '
                 'Keep strictly to the facts in the brief. One per line, without labels or numbering.')
    brief=q['brief']
    if c.get('requiredWords'):brief+='\nInclude literally: '+', '.join(c['requiredWords'])
    if c.get('bannedWords'):brief+='\nAvoid: '+', '.join(c['bannedWords'])
    return lines(complete(instruction,brief,20+6*n),5)
