# SPDX-License-Identifier: AGPL-3.0-only
"""Local pair evidence. No concatenation of unrelated passages or silent truncation."""
import hashlib
import json
import pathlib
from peak_rss import peak_mib
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

ort.disable_telemetry_events()
root = pathlib.Path(sys.argv[1])
manifest = json.loads(pathlib.Path(__file__).with_name('relation-assets.json').read_text())
for filename, digest in manifest['sha256'].items():
    with (root/pathlib.Path(filename).name).open('rb') as data:
        if hashlib.file_digest(data, 'sha256').hexdigest() != digest:
            raise ValueError('asset digest mismatch')

config = json.loads((root/'config.json').read_text())
labels = config['id2label']
tokenizer = Tokenizer.from_file(str(root/'tokenizer.json'))
tokenizer.no_truncation()
tokenizer.no_padding()
options = ort.SessionOptions()
options.intra_op_num_threads = options.inter_op_num_threads = 1
session = ort.InferenceSession(str(root/'model_quantized.onnx'), sess_options=options,
                               providers=['CPUExecutionProvider'])

def compare(premise, hypothesis):
    pair = tokenizer.encode(premise, hypothesis)
    if len(pair.ids) > config['max_position_embeddings']:
        return {'state':'skipped', 'reason':'token-limit', 'tokens':len(pair.ids)}
    inputs = {'input_ids':pair.ids, 'attention_mask':pair.attention_mask, 'token_type_ids':pair.type_ids}
    feed = {entry.name:np.asarray([inputs[entry.name]], dtype=np.int64) for entry in session.get_inputs()}
    logits = session.run(None,feed)[0][0].astype(np.float64)
    if not np.isfinite(logits).all() or len(logits)!=len(labels):
        raise ValueError('invalid logits')
    weights = np.exp(logits - logits.max())
    scores = {labels[str(i)]:float(x) for i,x in enumerate(weights/weights.sum())}
    return {'state':'scored', 'tokens':len(pair.ids), 'scores':scores, 'label':max(scores,key=scores.get)}

for line in sys.stdin:
    try:
        q = json.loads(line)['payload']
        rows = [compare(q['premise'], h) for h in q['hypotheses']]
        print(json.dumps({'value':rows,'peakMiB':peak_mib()}),flush=True)
    except Exception as error:
        print(json.dumps({'error':type(error).__name__}),flush=True)
