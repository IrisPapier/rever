# SPDX-License-Identifier: AGPL-3.0-only
"""Local spaCy worker. Return advisory spans only for the two tested dependencies."""
import json
import sys
from time import perf_counter

started = perf_counter()

import spacy

imported = perf_counter()

WINDOWS = "--clause-windows" in sys.argv[1:]
nlp = spacy.load("en_core_web_sm", exclude=["ner"] if WINDOWS else ["ner", "lemmatizer"])
if spacy.__version__ != "3.8.18" or nlp.meta["version"] != "3.8.0":
    raise RuntimeError("Untested parser or model version")
BE = {"is": ("Sing", "are"), "are": ("Plur", "is"),
      "was": ("Sing", "were"), "were": ("Plur", "was")}
SUBJECT = {"nsubj", "nsubjpass"}


def modifier_kind(span, head):
    modifiers = [t for t in head.children if head.i < t.i < span.end
                 and t.dep_ in ("acl", "relcl")]
    if len(modifiers) != 1:
        return None
    mod = modifiers[0]
    if mod.dep_ == "acl" and mod.tag_ == "VBN":
        return "past-participle"
    if mod.dep_ == "relcl" and any(t.dep_ == "nsubj" for t in mod.children):
        if not any(t.tag_ in {"WDT", "WP", "WP$", "WRB"} for t in mod.children):
            return "zero-object-relative"
    return None


def observations(doc):
    for sentence in doc.sents:
        root = sentence.root
        subjects = [t for t in root.children if t.dep_ in SUBJECT]
        verbs = [t for t in [root, *root.children] if t.lower_ in BE
                 and (t == root or t.dep_ in ("aux", "auxpass", "cop"))]
        if len(subjects) != 1 or len(verbs) != 1:
            continue
        head, verb = subjects[0], verbs[0]
        if head.tag_ not in ("NN", "NNS") or head.i >= verb.i:
            continue
        numbers = head.morph.get("Number")
        expected, replacement = BE[verb.lower_]
        if len(numbers) != 1 or expected == numbers[0]:
            continue
        if any(t.dep_ in ("conj","cc") for t in head.children):
            continue
        # Require an overt determiner and a complete, contiguous modifying
        # phrase. A draft gap in another sentence or after the verb is harmless.
        if not any(t.dep_ == "det" and t.i < head.i for t in head.children):
            continue
        window = doc[head.i + 1:verb.i]
        if any(t.is_punct or t.text == "◇" for t in window):
            continue
        kind = modifier_kind(window, head)
        if not kind or any(head not in t.ancestors for t in window):
            continue
        yield head, verb, replacement, kind


def utf16(text):
    return len(text.encode("utf-16-le")) // 2


# Restrict clause isolation to evidential and reporting readings. A separate
# sentence would lose the licensing context of a mandative or irrealis clause.
INDICATIVE = {"say", "claim", "think", "know", "believe", "notice", "report",
              "observe", "learn", "realize", "recall", "remember", "see", "hear",
              "discover", "explain", "understand"}


def clause_windows(doc):
    windows = []
    for verb in doc:
        if verb.dep_ != "ccomp" or verb.head.lemma_ not in INDICATIVE:
            continue
        if verb.tag_ not in ("VB", "VBP") or verb.pos_ != "VERB":
            continue
        if any(t.dep_ in ("aux", "auxpass", "neg") for t in verb.children):
            continue
        subs = [t for t in verb.children if t.dep_ == "nsubj"]
        if len(subs) != 1 or subs[0].lower_ not in ("he", "she", "it"):
            continue
        sub = subs[0]
        if not (verb.head.i < sub.i < verb.i) or verb.i-sub.i > 4:
            continue
        if any(t.dep_ != "advmod" for t in doc[sub.i+1:verb.i]):
            continue
        if any(t.text == "◇" or t.is_punct for t in doc[verb.head.i:verb.i]):
            continue
        start = sub.idx
        end = verb.idx + len(verb.text)
        # Include ordinary complements that help LanguageTool disambiguate
        # transitive verb uses. Truncate at a gap or punctuation.
        for t in doc[verb.i+1:min(verb.right_edge.i+1,verb.i+15)]:
            if t.is_punct or t.text == "◇":
                break
            end = t.idx + len(t.text)
        windows.append(dict(start=utf16(doc.text[:start]),end=utf16(doc.text[:end]),
                            target=utf16(doc.text[:verb.idx]),length=utf16(verb.text),
                            governor=verb.head.text,subject=sub.text))
        if len(windows) == 4:
            break
    return windows


def analyze(text):
    doc = nlp(text)
    issues = []
    for head, verb, replacement, kind in observations(doc):
        start = utf16(text[:verb.idx])
        end = start + utf16(verb.text)
        subject = utf16(text[:head.idx])
        issues.append(dict(id="modifier-subject-agreement", kind="Grammar", engine="spaCy",
            severity="review", start=start, end=end, source=verb.text, suggestions=[replacement],
            message=f'The main subject “{head.text}” takes “{replacement}” here.',
            evidence=dict(head=head.text, headStart=subject, headEnd=subject+utf16(head.text),
                          number=head.morph.get("Number")[0], dependency=head.dep_, modifier=kind,
                          model="en_core_web_sm@3.8.0", parser="spaCy@3.8.18")))
    return issues, clause_windows(doc) if WINDOWS else []


if '--ready-signal' in sys.argv[1:]:
    print(json.dumps({'event':'ready','importMs':round((imported-started)*1000),
                      'loadMs':round((perf_counter()-imported)*1000)}), flush=True)

for line in sys.stdin:
    request = {}
    try:
        request = json.loads(line)
        issues, windows = analyze(request["text"])
        response = dict(id=request["id"], status="available", issues=issues, windows=windows)
    except (KeyError, TypeError, ValueError, RuntimeError):
        response = dict(id=request.get("id"), status="error", issues=[])
    print(json.dumps(response, ensure_ascii=False), flush=True)
