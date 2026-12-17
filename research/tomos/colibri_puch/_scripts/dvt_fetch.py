"""Fetch FlipBuilder page images (public viewer files) for dvotaktol items.
Usage: python3 -I dvt_fetch.py <rawdir> <kind: page|thumb> <slug> [pages e.g. 1-10,15]
Writes <rawdir>/pages/<slug>/<kind>/<n>.jpg ; skips existing; 0.3 s between requests."""
import json, os, sys, time, urllib.request
raw, kind, slug = sys.argv[1], sys.argv[2], sys.argv[3]
idx = {r["slug"]: r for r in json.load(open(os.path.join(raw, "dvt_index.json")))}
rec = idx[slug]; (fb, info), = rec["pages"].items()
n = info["n"]
if len(sys.argv) > 4:
    sel = []
    for part in sys.argv[4].split(","):
        a, _, b = part.partition("-"); sel += list(range(int(a), int(b or a) + 1))
else:
    sel = list(range(1, n + 1))
out = os.path.join(raw, "pages", slug.replace("/", "_"), kind); os.makedirs(out, exist_ok=True)
ok = 0
for p in sel:
    if p > n: break
    f = os.path.join(out, f"{p:03d}.jpg")
    if os.path.exists(f) and os.path.getsize(f) > 1000: continue
    url = f"{info['base']}/files/{kind}/{p}.jpg"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (research; low-rate)"})
        data = urllib.request.urlopen(req, timeout=60).read()
        if data[:3] == b"\xff\xd8\xff":
            open(f, "wb").write(data); ok += 1
        else:
            print("not jpeg", url)
    except Exception as e:
        print("ERR", url, e)
    time.sleep(0.3)
print(slug, kind, "fetched", ok, "of", len(sel))
