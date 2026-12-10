# SPDX-License-Identifier: AGPL-3.0-only
"""Build a deterministic pronunciation-only Moby overlay; no benchmark inputs."""
import argparse,collections,gzip,hashlib,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SHA="eab1c6dfda47178a36103041c118398c9a10ed1ce08c14d9d43865d60275b0d4"
V=dict(zip("& A eI @ E i I aI Oi AU O oU u U @r".split(),"AE AA EY AH EH IY IH AY OY AW AO OW UW UH ER".split()))
C=dict(zip("b tS d dZ f g h k l m N n p r S s T D t v w j Z z".split(),"B CH D JH F G HH K L M NG N P R SH S TH DH T V W Y ZH Z".split()))
def parse(s):
    out=[]; pending=None;i=0
    while i<len(s):
        ch=s[i]
        if ch in "',":
            if pending is not None:return None
            pending="1" if ch=="'" else "2";i+=1;continue
        if ch=="/":
            j=s.find("/",i+1)
            if j<0:return None
            sym=s[i+1:j];i=j+1
        else:
            sym=ch;i+=1
            if sym not in "bdfghklmnprstv wz".replace(" ",""):return None
        if sym in V:out.append(V[sym]+(pending or "0"));pending=None
        elif sym in C:out.append(C[sym])
        else:return None
    if pending is not None or not any(t[-1:].isdigit() for t in out):return None
    # No invented primary stress: unmarked syllables represented as 0 only
    # when the source supplied at least one stress marker; otherwise carry ?.
    if not any(t.endswith(("1","2")) for t in out):
        out=[t[:-1]+"?" if t.endswith("0") else t for t in out]
    return " ".join(out)
def build_overlay(raw):
    cmu=json.load(gzip.open(ROOT/"data/linguistic-packs/cmudict/pronunciations.json.gz"))["data"]
    rows=collections.defaultdict(set);counts=collections.Counter()
    for line in raw.decode("latin1").splitlines():
        counts["rawRows"]+=1
        if " " not in line:counts["rejected"]+=1;continue
        key,pron=line.split(" ",1);key=re.sub(r"/[a-z]+$","",key.lower())
        if not re.fullmatch(r"[a-z]+(?:['-][a-z]+)*",key):counts["rejected"]+=1;continue
        if key in cmu and any(re.search(r"[012]",p) for p in cmu[key]):counts["cmuOverlap"]+=1;continue
        p=parse(pron)
        if p is None:counts["rejected"]+=1;continue
        rows[key].add(p);counts["acceptedRows"]+=1
    pack={k:sorted(v) for k,v in sorted(rows.items())}
    b=gzip.compress(json.dumps(pack,separators=(",",":"),ensure_ascii=True).encode(),compresslevel=9,mtime=0)
    return b, pack, counts

def main():
    a=argparse.ArgumentParser();a.add_argument("source",type=Path);args=a.parse_args()
    raw=args.source.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=SHA:raise SystemExit("Unexpected source hash")
    b, pack, counts = build_overlay(raw)
    dest=ROOT/"data/phonetic-resolver";dest.mkdir(exist_ok=True)
    (dest/"moby.json.gz").write_bytes(b)
    manifest={"version":1,"source":"Moby Pronunciator II","dialect":"unspecified; optional supplementary evidence","sourceSha256":SHA,"sourceUrl":"https://raw.githubusercontent.com/Hyneman/moby-project/672f6bdca054c42d375f065ffee87e8ceba0c242/moby/mpron/mobypron.unc","license":"author public-domain grant, 2001; Project Gutenberg #3205","path":"moby.json.gz","bytes":len(b),"sha256":hashlib.sha256(b).hexdigest(),"keys":len(pack),"variants":sum(map(len,pack.values())),**counts}
    (dest/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    print(json.dumps(manifest,indent=2))
if __name__=="__main__":main()
