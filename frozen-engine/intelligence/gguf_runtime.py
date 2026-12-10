# SPDX-License-Identifier: AGPL-3.0-only
"""Pinned Qwen llama.cpp adapter. The C bridge owns one context in this worker."""
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import sys
from collections import defaultdict
from time import perf_counter

import numpy as np

from peak_rss import peak_mib


def _bind(lib, name, result, *args):
    function = getattr(lib, 'rever_' + name)
    function.restype = result
    function.argtypes = args
    return function


class QwenRuntime:
    eos_token_ids = (151645, 151643)

    def __init__(self, weights, *, vocab_only=False):
        started = perf_counter()
        self.profile = bool(os.getenv("LI_PROFILE_TIMING"))
        experiment = os.getenv('LI_GGUF_EXPERIMENT','')
        self.prefix_enabled = experiment in ('prefix','combined')
        self.batch_enabled = experiment in ('batch','combined','batch-only')
        self.reset_metrics()
        quant = os.getenv('LI_GGUF_QUANT','q8')
        locks = {'q8':'gguf-lock.json','q5km':'gguf-q5-lock.json'}
        pin = json.loads(Path(__file__).with_name(locks[quant]).read_text())
        path = weights / pin['file']
        with path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != pin['sha256']:
                raise ValueError('GGUF checksum mismatch')
        hashed = perf_counter()
        tokenizer_path = weights / 'tokenizer.json'
        with tokenizer_path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != pin['vocabSha256']:
                raise ValueError('tokenizer checksum mismatch')
        tokenizer = json.loads(tokenizer_path.read_text(encoding='utf-8'))
        self.vocab = tokenizer['model']['vocab']
        self.vocab.update((entry['content'], entry['id']) for entry in tokenizer['added_tokens'])

        bridge = Path(os.environ['LI_LLAMA_BRIDGE']).resolve(strict=True)
        self.dll_directory = os.add_dll_directory(str(bridge.parent)) if sys.platform == 'win32' else None
        lib = C.CDLL(str(bridge))
        ptr, ints = C.c_void_p, C.POINTER(C.c_int32)
        open_model = _bind(lib, 'open', ptr, C.c_char_p, C.c_char_p, C.c_int, C.c_int, C.c_bool)
        self.close_model = _bind(lib, 'close', None, ptr)
        self.token_text = _bind(lib, 'token_text', C.c_char_p, ptr, C.c_int)
        self.encode_native = _bind(lib, 'encode', C.c_int, ptr, C.c_char_p, C.c_int, ints, C.c_int, C.c_bool)
        self.decode_native = _bind(lib, 'decode_text', C.c_int, ptr, ints, C.c_int, C.c_char_p, C.c_int)
        self.trim_native = _bind(lib, 'trim', C.c_bool, ptr, C.c_int)
        self.score_suffixes = _bind(lib, 'score_suffixes', C.c_bool, ptr, ints, ints, C.c_int,
                                    C.c_int,C.POINTER(C.c_float))
        self.batch_margins = _bind(lib, 'margins', C.c_bool, ptr, ints, ints, C.c_int,
                                   C.c_int, C.c_int32, C.c_int32, C.POINTER(C.c_float))
        self.forward = _bind(lib, 'forward', C.POINTER(C.c_float), ptr, ints, C.c_int)
        native = perf_counter()
        use_gpu = sys.platform == 'darwin' and not vocab_only and os.getenv('LI_GGUF_CPU_ONLY')!='1'
        self.session = open_model(str(path).encode('utf-8'), str(bridge.parent).encode('utf-8'),
                                  99 if use_gpu else 0, 4, vocab_only)
        if not self.session:
            raise RuntimeError('llama.cpp could not load the pinned model')
        if self.profile:
            self.report('init', {'weightsHashMs': (hashed-started)*1000,
                                 'tokenizerAndLoadLibraryMs': (native-hashed)*1000,
                                 'nativeMs': (perf_counter()-native)*1000})
        self.size = _bind(lib, 'vocab_size', C.c_int, ptr)(self.session)
        for text, index in (('<|im_start|>', 151644), ('<|im_end|>', 151645), ('<|endoftext|>', 151643)):
            if self.encode(text) != [index]:
                raise RuntimeError('unexpected Qwen special-token mapping')

    def reset_metrics(self):
        self.metrics = defaultdict(float)
        self.retained_tokens = []

    def report(self, op, metrics=None):
        if self.profile:
            data = self.metrics if metrics is None else metrics
            print('REVER_PROFILE '+json.dumps({'op': op, **{k: round(v, 3) for k,v in data.items()}}),
                  file=sys.stderr, flush=True)

    def elapsed(self, name, began):
        if self.profile:
            self.metrics[name] += (perf_counter()-began)*1000

    def close(self):
        self.close_model(self.session)

    def get_vocab(self):
        return self.vocab

    @staticmethod
    def render(turns):
        if tuple(turn['role'] for turn in turns) != ('system', 'user'):
            raise ValueError('unsupported Qwen chat roles')
        # The frozen, non-thinking 2507 no-tools template for these two roles.
        return ''.join('<|im_start|>' + turn['role'] + '\n' + turn['content'] + '<|im_end|>\n'
                       for turn in turns) + '<|im_start|>assistant\n'

    def apply_chat_template(self, turns, *, tokenize, add_generation_prompt):
        if not tokenize or not add_generation_prompt:
            raise ValueError('unsupported Qwen template options')
        return self.encode(self.render(turns))

    def encode(self, text, *, add_special_tokens=False):
        began = perf_counter()
        if add_special_tokens:
            raise ValueError('the Rêver Qwen prompt never adds BOS')
        data = text.encode('utf-8')
        tokens = (C.c_int32 * max(1, len(data)))()
        count = self.encode_native(self.session, data, len(data), tokens, len(tokens), True)
        if count < 0:
            tokens = (C.c_int32 * -count)()
            count = self.encode_native(self.session, data, len(data), tokens, len(tokens), True)
        if count < 0:
            raise ValueError('tokenization failed')
        self.elapsed('tokenizeMs', began)
        return list(tokens[:count])

    def decode(self, tokens):
        ids = (C.c_int32 * len(tokens))(*tokens)
        buf = C.create_string_buffer(max(16, len(tokens)*16))
        count = self.decode_native(self.session, ids, len(ids), buf, len(buf))
        if count < 0:
            buf = C.create_string_buffer(-count)
            count = self.decode_native(self.session, ids, len(ids), buf, len(buf))
        if count < 0:
            raise RuntimeError('detokenization failed')
        return buf.raw[:count].decode('utf-8', errors='replace')

    def trim(self, keep=0):
        if not self.trim_native(self.session, keep):
            raise RuntimeError('llama.cpp KV trim failed')

    def logits(self, tokens, kind):
        began = perf_counter()
        ids = (C.c_int32 * len(tokens))(*tokens)
        values = self.forward(self.session, ids, len(ids))
        if not values:
            raise RuntimeError('llama.cpp decode failed')
        self.elapsed(kind+'Ms', began)
        if self.profile:
            self.metrics[kind+'Tokens'] += len(tokens)
        return np.ctypeslib.as_array(values, shape=(self.size,))

    def generate(self, prompt, max_tokens, processors=()):
        if not prompt or max_tokens < 1 or len(prompt) + max_tokens > 4096:
            raise ValueError('generation context limit')
        shared = 0
        if self.prefix_enabled:
            for previous, current in zip(self.retained_tokens, prompt[:-1]):
                if previous != current:
                    break
                shared += 1
        self.trim(shared)
        self.retained_tokens = []
        generated = []
        logits = self.logits(prompt[shared:], 'prompt')
        if self.profile:
            self.metrics['prefixReusedTokens'] += shared
        for step in range(max_tokens):
            began = perf_counter()
            if processors:
                history = np.asarray(generated, dtype=np.int32)
                logits = logits[None, :]
                for restrict in processors:
                    logits = restrict(history, logits)
            if not np.isfinite(logits).any():
                raise ValueError('no admissible token')
            chosen = int(np.argmax(logits))
            self.elapsed('maskAndPickMs' if processors else 'pickMs', began)
            if self.profile:
                self.metrics['generatedTokens'] += 1
            if chosen in self.eos_token_ids:
                break
            generated.append(chosen)
            if step + 1 < max_tokens:
                logits = self.logits([chosen], 'decode')
        # The final sampled token has not been evaluated. This prefix is
        # cleared at the next worker operation, including on error.
        consumed = len(generated) if chosen in self.eos_token_ids else max(0,len(generated)-1)
        self.retained_tokens = prompt + generated[:consumed]
        return self.decode(generated)

    @staticmethod
    def logprob(values, token):
        high = values.max()
        normalizer = high + np.log(np.exp(values - high).sum(dtype=np.float64))
        return float(values[token] - normalizer)

    def scores(self, prefix, fills):
        self.trim()
        first = self.logits(prefix, 'prompt').copy()
        if self.batch_enabled:
            unique = list(dict.fromkeys(map(tuple,fills)))
            lengths = (C.c_int32 * len(unique))(*map(len, unique))
            tokens = (C.c_int32 * sum(lengths))(*(token for fill in unique for token in fill))
            num = sum(lengths) - len(unique)
            suffixes = (C.c_float * num)()
            began = perf_counter()
            if num and not self.score_suffixes(self.session, tokens, lengths, len(unique), len(prefix), suffixes):
                raise RuntimeError('llama.cpp score batch failed')
            self.elapsed('scoreBatchMs', began)
            if self.profile:
                self.metrics['scoreBatchTokens'] += num
            high = first.max()
            normalizer = high + np.log(np.exp(first-high).sum(dtype=np.float64))
            values = {}
            offset = 0
            for fill in unique:
                count = len(fill) - 1
                values[fill]=float((first[fill[0]]-normalizer+sum(suffixes[offset:offset+count]))/len(fill))
                offset += count
            return [values[tuple(fill)] for fill in fills]
        values = []
        for fill in fills:
            self.trim(len(prefix))
            began = perf_counter()
            score = self.logprob(first, fill[0])
            self.elapsed('scoreNormalizeMs', began)
            for current, following in zip(fill, fill[1:]):
                logits = self.logits([current], 'scoreDecode')
                began = perf_counter()
                score += self.logprob(logits, following)
                self.elapsed('scoreNormalizeMs', began)
            values.append(score / len(fill))
        return values

    def margins(self, sequences, labels):
        shared = 0
        for column in zip(*sequences):
            if len(set(column)) > 1:
                break
            shared += 1
        shared = min(shared, min(map(len, sequences)) - 1)
        self.trim()
        if shared:
            self.logits(sequences[0][:shared], 'prompt')
        tails = [sequence[shared:] for sequence in sequences]
        lens = (C.c_int32 * len(tails))(*map(len, tails))
        tokens = (C.c_int32 * sum(lens))(*(token for tail in tails for token in tail))
        values = (C.c_float * len(tails))()
        began = perf_counter()
        if not self.batch_margins(self.session, tokens, lens, len(tails), shared, *labels, values):
            raise RuntimeError('llama.cpp review batch failed')
        self.elapsed('reviewBatchMs', began)
        if self.profile:
            self.metrics['reviewSuffixTokens'] += sum(lens)
            self.metrics['reviewOptions'] += len(tails)
        return list(values)


def generate(model, tokenizer, *, prompt, max_tokens, sampler, verbose, logits_processors=()):
    if sampler != 0 or verbose or tokenizer is not model:
        raise ValueError('unsupported decode settings')
    return model.generate(prompt, max_tokens, logits_processors)


def make_sampler(*, temp):
    if temp != 0:
        raise ValueError('this frozen source only uses greedy sampling')
    return temp
