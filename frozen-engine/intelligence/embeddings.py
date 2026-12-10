# SPDX-License-Identifier: AGPL-3.0-only
"""Pinned, CPU-only mean-pooled and L2-normalized sentence representations."""
import hashlib
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
ort.disable_telemetry_events()

MANIFEST=json.loads(Path(__file__).with_name('semantic-assets.json').read_text())
def digest(path):
    with Path(path).open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()

class Encoder:
    def __init__(self,assets):
        for name,sha in MANIFEST['sha256'].items():
            if digest(assets/Path(name).name)!=sha:raise ValueError('encoder asset mismatch')
        self.tokenizer=Tokenizer.from_file(str(assets/'tokenizer.json'))
        self.tokenizer.enable_truncation(max_length=256)
        self.tokenizer.enable_padding(pad_id=0,pad_token='[PAD]')
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=1
        opts.inter_op_num_threads=1
        self.session=ort.InferenceSession(str(assets/'model_quantized.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
        self.names={i.name for i in self.session.get_inputs()}
    def encode(self,texts):
        examples=self.tokenizer.encode_batch(texts)
        ids=np.array([e.ids for e in examples],dtype=np.int64)
        mask=np.array([e.attention_mask for e in examples],dtype=np.int64)
        inputs={'input_ids':ids,'attention_mask':mask}
        if 'token_type_ids' in self.names:inputs['token_type_ids']=np.zeros_like(ids)
        hidden=self.session.run(None,inputs)[0]
        vectors=np.einsum('ntd,nt->nd',hidden,mask.astype(np.float32),optimize=True)
        return vectors/np.maximum(np.linalg.norm(vectors,axis=1,keepdims=True),1e-12)
