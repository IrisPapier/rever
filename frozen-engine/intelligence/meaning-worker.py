# SPDX-License-Identifier: AGPL-3.0-only
"""Retrieve glosses locally. Sparse search works with the Python standard library."""
import hashlib,json,os,pathlib,re,sqlite3,sys
root=pathlib.Path(__file__).resolve().parents[1]
index=pathlib.Path(sys.argv[1]).resolve()
meta=json.loads((index/'index.json').read_text())
def digest(path):
    with path.open('rb') as fp:return hashlib.file_digest(fp,'sha256').hexdigest()
if meta.get('schema')!=1 or digest(index/'catalog.sqlite')!=meta['files']['catalog.sqlite']:
    raise ValueError('catalog mismatch')
db=sqlite3.connect((index/'catalog.sqlite').as_uri()+'?mode=ro&immutable=1',uri=True)
stop=set('a an and or of as the this that is be being to for with which by who in on at from when you where it something someone'.split())
encoder=None
vectors=None
postings=None

def load_dense():
    global encoder,vectors
    if encoder is not None:return
    if os.getenv('LI_DISABLE_MODEL')=='1':raise ValueError('model disabled')
    import numpy as np
    from embeddings import Encoder,MANIFEST
    if meta['model']!=MANIFEST or digest(index/'glosses.npy')!=meta['files']['glosses.npy']:
        raise ValueError('vector mismatch')
    asset=pathlib.Path(os.getenv('LI_SEMANTIC_DIR',root/'.runs/models'/MANIFEST['revision']))
    prepared=Encoder(asset)
    matrix=np.load(index/'glosses.npy',mmap_mode='r',allow_pickle=False)
    if matrix.shape!=(meta['rows'],meta['dim']):raise ValueError('vector shape')
    encoder,vectors=prepared,matrix

def permitted(words):
    global postings
    if words is None:return None
    if postings is None:
        postings={}
        for rid,members in db.execute('select rowid,members from senses'):
            for w in json.loads(members):postings.setdefault(w.lower(),[]).append(rid)
    return sorted({rid for word in words for rid in postings.get(word.lower(),())})

def retrieve(q):
    query=q['meaning']
    subset=permitted(q.get('allowed'))
    selected=None if subset is None else set(subset)
    terms=[t for t in re.findall("[a-z]+",query.lower()) if t not in stop]
    match=' OR '.join('"'+term+'"' for term in dict.fromkeys(terms))
    sparse=[]
    if match:
        for rid, in db.execute('select rowid from gloss where gloss match ? order by rank,rowid',(match,)):
            if selected is None or rid in selected:sparse.append(rid)
            if len(sparse)>=1500:break
    dense=[]; degraded=None;scores={}
    if q.get('mode')!='baseline' and (subset is None or subset):
        try:
            load_dense()
            import numpy as np
            query_vector=encoder.encode([query])[0]
            # The index uses rowid 1 for matrix row 0. Chunk conversion keeps
            # scratch memory below 7 MiB, regardless of catalog size.
            indices=np.arange(len(vectors)) if subset is None else np.array(subset)-1
            similarities=np.empty(len(indices),np.float32)
            for start in range(0,len(indices),4096):
                chunk=indices[start:start+4096]
                similarities[start:start+len(chunk)]=np.einsum('ij,j->i',vectors[chunk].astype(np.float32),query_vector)
            order=np.argsort(-similarities,kind='stable')[:1500]
            dense=[int(indices[j])+1 for j in order]
            scores={rid:round(float(similarities[j]),6) for rid,j in zip(dense,order)}
        except (OSError,ValueError,ImportError,RuntimeError) as e:degraded=type(e).__name__
    sr={rid:i+1 for i,rid in enumerate(sparse)}
    dr={rid:i+1 for i,rid in enumerate(dense)}
    if q.get('strategy')=='dense' and dense:
        ranked=dense
    elif dense:
        def fusion(rid):return (1/(60+dr[rid]) if rid in dr else 0)+(1/(60+sr[rid]) if rid in sr else 0)
        ranked=sorted(set(sparse+dense),key=lambda rid:(-fusion(rid),dr.get(rid,999999),rid))
    else:ranked=sparse
    rows=[]
    wn_pos={'NOUN':{'n'},'PROPN':{'n'},'VERB':{'v'},'ADJ':{'a','s'},'ADV':{'r'}}
    requested_pos=q.get('pos')
    for rid in ranked:
        sid,pos,gloss,members=db.execute('select id,pos,definition,members from senses where rowid=?',(rid,)).fetchone()
        if requested_pos and pos not in wn_pos.get(requested_pos,set()):continue
        forms=[w for w in json.loads(members) if (' ' in w)==q['phrase']]
        if not forms:continue
        rows.append(dict(senseId=sid,pos=pos,definition=gloss,members=forms,sparseRank=sr.get(rid),denseRank=dr.get(rid),cosine=scores.get(rid)))
        if len(rows)>=500:break
    return [dict(rows=rows,mode='combined' if dense else 'lexical',degraded=degraded,
                 glosses=meta['rows'],eligibleGlosses=len(subset) if subset is not None else None,examined=len(ranked))]

def compare(payload):
    load_dense()
    choices=payload['options']
    if not choices or len(choices)>120:raise ValueError('semantic options')
    query=encoder.encode([payload['brief']])[0]
    values=[]
    for start in range(0,len(choices),16):
        vectors=encoder.encode(choices[start:start+16])
        values.extend(float(v @ query) for v in vectors)
    return values

for line in sys.stdin:
    try:
        q=json.loads(line)
        value=compare(q['payload']) if q['op']=='compare' else retrieve(q['payload'])
        r={'value':value}
    except Exception as e:r={'error':type(e).__name__}
    print(json.dumps(r),flush=True)
