"""Copy catalogue diagram pages into fiche/ (16-grey PNG) and write fiche/index.json. Run via tools/heavy.sh."""
import json, re, subprocess, sys, os
sys.path.insert(0, '_scripts')
from catalogues import CATS
raw = json.load(open('parts/_parsed_raw.json'))
def slug(s): return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')[:36]
idx = {}
for cid, meta in CATS.items():
    idx[cid] = {}
    for s, pages in raw['diagrams'][cid].items():
        en = meta['sections'][int(s)][1]
        for p in pages:
            src = 'raw/render/%s/p-%02d.png' % (cid, p)
            dst = 'fiche/%s_s%02d_%s_p%03d.png' % (cid, int(s), slug(en), p)
            if not os.path.exists(dst):
                subprocess.run(['magick', src, '-colorspace', 'Gray', '-colors', '16', '-depth', '4', dst], check=True)
            idx[cid].setdefault(s, []).append(dst)
idx['TF4L'] = {}
for f in sorted(os.listdir('raw/tomosforum')):
    if re.match(r'(4l_exploded_view_\d+|Exploded_view_4l_achterschokbreker)', f):
        dst = 'fiche/TF4L_' + f
        if not os.path.exists(dst): subprocess.run(['cp', 'raw/tomosforum/' + f, dst], check=True)
        idx['TF4L'].setdefault('all', []).append(dst)
json.dump(idx, open('fiche/index.json', 'w'), indent=1)
print({k: sum(len(v) for v in d.values()) for k, d in idx.items()})
