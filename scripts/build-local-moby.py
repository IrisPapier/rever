# SPDX-License-Identifier: AGPL-3.0-only
"""Rebuild a verified optional supplement from two explicitly supplied local files."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import runpy
import tempfile

HERE = Path(__file__).resolve().parent
pron = runpy.run_path(str(HERE / 'build-phonetic-resolver.py'))
TARGETS = ('phonetic-resolver', 'special-lexicon')
ACRONYMS = 'e1c3bfa52dd69d3753d1175bf9fdf6df3d80a254312731ac5d95d99d14523a67'


def normalize(path, separator, digest):
    raw = path.read_bytes().replace(b'\r\n', b'\n').replace(b'\r', b'\n')
    raw = raw.replace(b'\n', separator)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'Unexpected source digest for {path.name}')
    return raw


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('mpron', type=Path)
    cli.add_argument('acronyms', type=Path)
    cli.add_argument('data_directory', type=Path, help='Existing RÊVER data directory with both manifests')
    args = cli.parse_args()
    raw = normalize(args.mpron, b'\r', pron['SHA'])
    names = normalize(args.acronyms, b'\r\n', ACRONYMS).decode('ascii').splitlines()
    forms = sorted({name.strip() for name in names if name.strip()})
    short = json.dumps(dict(version=1,kind='moby',data=forms), separators=(',',':'), sort_keys=True).encode()
    outputs = (pron['build_overlay'](raw)[0], gzip.compress(short, compresslevel=9, mtime=0))
    staged = []
    try:
        for kind, payload in zip(TARGETS, outputs):
            folder = args.data_directory / kind
            meta = json.loads((folder / 'manifest.json').read_bytes())
            if kind == 'special-lexicon':
                meta = next(row for row in meta['packs'] if row['kind'] == 'moby')
            # The historical gzip container records Unix OS byte even on Windows.
            payload = payload[:9] + b'\x03' + payload[10:]
            if hashlib.sha256(payload).hexdigest() != meta['sha256']:
                raise ValueError(f'Generated {kind} bytes differ from the locked pack')
            with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
                staged.append((Path(tmp.name), folder / 'moby.json.gz'))
                tmp.write(payload)
        for temp, dest in staged:
            os.replace(temp, dest)
    finally:
        for temp, _ in staged:
            temp.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
