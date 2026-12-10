# SPDX-License-Identifier: AGPL-3.0-only
"""Pinned Qwen llama.cpp adapter. The C bridge owns one context in this worker."""
import ctypes as C
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np

from peak_rss import peak_mib


def _bind(lib, name, result, *args):
    return _export(lib, 'rever_' + name, result, *args)


def _export(lib, name, result, *args):
    function = getattr(lib, name)
    function.restype = result
    function.argtypes = args
    return function


_CPU_FLAGS = ('sse2', 'sse42', 'fma', 'f16c', 'bmi2', 'avxUsable', 'avx2Usable')
_HASWELL_FLAGS = _CPU_FLAGS[1:]
_DLL_SAFE = 0x1000  # application directory, System32 and registered user directories
_DLL_WITH_PARENT = _DLL_SAFE | 0x100  # include the absolute DLL's own directory


def _win_load_cpu(bridge, report):
    """Preload dependencies and register one CPU backend in the exact b7940 registry."""
    folder = bridge.parent
    report.update(cpuRegistered=False, dlls=[], backendAttempts=[], selectedBackend=None)
    kernel = C.WinDLL('kernel32', use_last_error=True)
    system_feature = _export(kernel, 'IsProcessorFeaturePresent', C.c_int, C.c_uint)
    report['cpuFeatures'] = {
        'sse2': bool(system_feature(10)), 'sse42': bool(system_feature(38)),
        'avxUsable': bool(system_feature(39)), 'avx2Usable': bool(system_feature(40)),
    }
    report['stage'] = 'dll-search-policy'
    default_dirs = _export(kernel, 'SetDefaultDllDirectories', C.c_int, C.c_uint)
    if not default_dirs(_DLL_SAFE):
        code = C.get_last_error()
        report['dllSearchWinError'] = code
        raise OSError(code, 'Could not set trusted Windows DLL search directories')
    cookie = os.add_dll_directory(str(folder))
    libraries = []

    def load(name, system=False):
        path = None if system else folder / name
        row = {'file': name, 'location': 'system-or-python' if system else 'runtime/llama'}
        report['dlls'].append(row)
        if path is not None and not path.is_file():
            row.update(status='missing-file', winerror=2)
            return None
        try:
            handle = C.CDLL(str(path) if path is not None else name,
                            winmode=_DLL_WITH_PARENT if path is not None else _DLL_SAFE)
        except OSError as error:
            row.update(status='load-failed', winerror=getattr(error, 'winerror', None),
                       osError=getattr(error, 'errno', None))
            return None
        row['status'] = 'loaded'
        libraries.append(handle)
        return handle

    try:
        report['stage'] = 'dependencies'
        for name in ('MSVCP140.dll', 'VCRUNTIME140.dll', 'VCRUNTIME140_1.dll'):
            load(name, system=True)
        base = load('ggml-base.dll')
        load('libomp140.x86_64.dll')
        registry = load('ggml.dll')
        native = load(bridge.name)
        if not base or not registry or not native:
            raise RuntimeError('The bundled llama.cpp DLLs or their dependencies could not load')

        report['stage'] = 'cpu-detection'
        bitmask = _bind(native, 'windows_cpu_flags', C.c_uint)()
        features = {name: bool(bitmask & (1 << index)) for index, name in enumerate(_CPU_FLAGS)}
        report['cpuFeatures'] = features
        # b7940's score checks the CPU but explicitly does not check OS AVX state.
        # Load the optimized binary only after both checks can be satisfied.
        candidates = ['ggml-cpu-x64.dll']
        policy = os.environ.get('LI_CPU_VARIANT', 'auto')
        report['cpuPolicy'] = policy
        if policy != 'x64' and all(features[name] for name in _HASWELL_FLAGS):
            candidates.insert(0, 'ggml-cpu-haswell.dll')

        report['stage'] = 'cpu-registration'
        register = _export(registry, 'ggml_backend_load', C.c_void_p, C.c_char_p)
        cpu = _export(registry, 'ggml_backend_dev_by_type', C.c_void_p, C.c_int)
        device_name = _export(base, 'ggml_backend_dev_name', C.c_char_p, C.c_void_p)
        for name in candidates:
            attempt = {'file': name, 'registration': 'not-attempted'}
            report['backendAttempts'].append(attempt)
            dll = load(name)
            if dll is None:
                continue
            try:
                score = _export(dll, 'ggml_backend_score', C.c_int)()
            except AttributeError:
                attempt['registration'] = 'missing-score-export'
                continue
            attempt['score'] = score
            if score <= 0:
                attempt['registration'] = 'unsupported-cpu'
                continue
            # Keep the explicitly mapped module alive while the upstream loader
            # opens the same absolute file and validates the backend API version.
            registered = register(str(folder / name).encode('utf-8'))
            device = cpu(0) if registered else None  # GGML_BACKEND_DEVICE_TYPE_CPU
            if not device:
                attempt['registration'] = 'no-cpu-device' if registered else 'rejected-by-ggml'
                continue
            attempt['registration'] = 'registered'
            label = device_name(device) or b'CPU'
            report.update(cpuRegistered=True, selectedBackend=name,
                          device=label.decode('utf-8', errors='replace'))
            return native, cookie, libraries
        raise RuntimeError('No compatible llama.cpp CPU backend registered')
    except BaseException:
        cookie.close()
        raise


class QwenRuntime:
    eos_token_ids = (151645, 151643)

    def __init__(self, weights, *, vocab_only=False, startup=None):
        pin = json.loads(Path(__file__).with_name('gguf-lock.json').read_text())
        win = sys.platform == 'win32'
        if win:
            startup = {} if startup is None else startup
            startup.update(stage='bridge-file', modelIntegrity='not-checked', tokenizerIntegrity='not-checked',
                           llamaVersion=pin['llamaVersion'], modelSha256=pin['sha256'], cpuRegistered=False)
            bridge = Path(os.environ['LI_LLAMA_BRIDGE']).resolve(strict=True)
            lib, self.dll_directory, self.loaded_dlls = _win_load_cpu(bridge, startup)
            startup['stage'] = 'verify-model'
        path = weights / pin['file']
        with path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != pin['sha256']:
                if win:
                    startup['modelIntegrity'] = 'sha256-mismatch'
                raise ValueError('GGUF checksum mismatch')
        if win:
            startup.update(stage='verify-tokenizer', modelIntegrity='sha256-ok')
        tokenizer_path = weights / 'tokenizer.json'
        with tokenizer_path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != pin['vocabSha256']:
                if win:
                    startup['tokenizerIntegrity'] = 'sha256-mismatch'
                raise ValueError('tokenizer checksum mismatch')
        if win:
            startup.update(stage='tokenizer', tokenizerIntegrity='sha256-ok')
        tokenizer = json.loads(tokenizer_path.read_text(encoding='utf-8'))
        self.vocab = tokenizer['model']['vocab']
        self.vocab.update((entry['content'], entry['id']) for entry in tokenizer['added_tokens'])

        if not win:
            bridge = Path(os.environ['LI_LLAMA_BRIDGE']).resolve(strict=True)
            lib = C.CDLL(str(bridge))
        ptr, ints = C.c_void_p, C.POINTER(C.c_int32)
        open_model = _bind(lib, 'open', ptr, C.c_char_p, C.c_char_p, C.c_int, C.c_int, C.c_bool)
        self.close_model = _bind(lib, 'close', None, ptr)
        self.token_text = _bind(lib, 'token_text', C.c_char_p, ptr, C.c_int)
        self.encode_native = _bind(lib, 'encode', C.c_int, ptr, C.c_char_p, C.c_int, ints, C.c_int, C.c_bool)
        self.decode_native = _bind(lib, 'decode_text', C.c_int, ptr, ints, C.c_int, C.c_char_p, C.c_int)
        self.trim_native = _bind(lib, 'trim', C.c_bool, ptr, C.c_int)
        self.batch_margins = _bind(lib, 'margins', C.c_bool, ptr, ints, ints, C.c_int,
                                   C.c_int, C.c_int32, C.c_int32, C.POINTER(C.c_float))
        self.forward = _bind(lib, 'forward', C.POINTER(C.c_float), ptr, ints, C.c_int)
        if win:
            startup['stage'] = 'open-model'
        self.session = open_model(str(path).encode('utf-8'), str(bridge.parent).encode('utf-8'),
                                  99 if sys.platform == 'darwin' and not vocab_only else 0, 4, vocab_only)
        if not self.session:
            if win:
                native_stage = _bind(lib, 'windows_open_status', C.c_int)()
                startup['stage'] = {1:'cpu-registration', 2:'open-model', 3:'allocate-context'}.get(native_stage, 'open-model')
            raise RuntimeError('llama.cpp could not load the pinned model')
        if win:
            startup['stage'] = 'token-mapping'
        self.size = _bind(lib, 'vocab_size', C.c_int, ptr)(self.session)
        for text, index in (('<|im_start|>', 151644), ('<|im_end|>', 151645), ('<|endoftext|>', 151643)):
            if self.encode(text) != [index]:
                raise RuntimeError('unexpected Qwen special-token mapping')
        if win:
            startup['stage'] = 'ready'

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

    def logits(self, tokens):
        ids = (C.c_int32 * len(tokens))(*tokens)
        values = self.forward(self.session, ids, len(ids))
        if not values:
            raise RuntimeError('llama.cpp decode failed')
        return np.ctypeslib.as_array(values, shape=(self.size,))

    def generate(self, prompt, max_tokens, processors=()):
        if not prompt or len(prompt) + max_tokens > 4096:
            raise ValueError('generation context limit')
        self.trim()
        generated = []
        logits = self.logits(prompt)
        for step in range(max_tokens):
            if processors:
                history = np.asarray(generated, dtype=np.int32)
                logits = logits[None, :]
                for restrict in processors:
                    logits = restrict(history, logits)
            if not np.isfinite(logits).any():
                raise ValueError('no admissible token')
            chosen = int(np.argmax(logits))
            if chosen in self.eos_token_ids:
                break
            generated.append(chosen)
            if step + 1 < max_tokens:
                logits = self.logits([chosen])
        return self.decode(generated)

    @staticmethod
    def logprob(values, token):
        high = values.max()
        normalizer = high + np.log(np.exp(values - high).sum(dtype=np.float64))
        return float(values[token] - normalizer)

    def scores(self, prefix, fills):
        self.trim()
        first = self.logits(prefix).copy()
        values = []
        for fill in fills:
            self.trim(len(prefix))
            score = self.logprob(first, fill[0])
            for current, following in zip(fill, fill[1:]):
                score += self.logprob(self.logits([current]), following)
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
            self.logits(sequences[0][:shared])
        tails = [sequence[shared:] for sequence in sequences]
        lens = (C.c_int32 * len(tails))(*map(len, tails))
        tokens = (C.c_int32 * sum(lens))(*(token for tail in tails for token in tail))
        values = (C.c_float * len(tails))()
        if not self.batch_margins(self.session, tokens, lens, len(tails), shared, *labels, values):
            raise RuntimeError('llama.cpp review batch failed')
        return list(values)


def generate(model, tokenizer, *, prompt, max_tokens, sampler, verbose, logits_processors=()):
    if sampler != 0 or verbose or tokenizer is not model:
        raise ValueError('unsupported decode settings')
    return model.generate(prompt, max_tokens, logits_processors)


def make_sampler(*, temp):
    if temp != 0:
        raise ValueError('this frozen source only uses greedy sampling')
    return temp
