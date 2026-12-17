"""Index dvotaktol.com items for the colibri_puch family: item page -> FlipBuilder viewer -> page count.
Reads downloaded HTML/JS as text only (never executes it). Usage: python3 -I dvt_index.py <rawdir>"""
import json, re, sys, time, urllib.request, html, os
RAW = sys.argv[1]
SLUGS = """katalog-rezervnih-delov-za-moped-tomos-colibri-ms-vs-50
katalog-rezervnih-delov-za-mopede-colibri
katalog-rezervnih-delov-tomos-moped-colibri-03-12-T03-T12-en
prirocnik-za-popravilo_za_moped-tomos-colibri-vs-50-1959
navodila-za-popravilo-mopeda-tomos-colibri
kratek-opis-in-navodilo-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-ms-50
puch-ms-50-ms-50-l-najpomembnejse-informacije-na-kratko-4-izdaja
navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-colibri-1960
navodila-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-1963
navodila-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-1964
navodila-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-1965
navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-colibri
tomos-colibri-tehnicno-navodilo
moped-colibri-tehnicna-knjiga
garancijska-knjižica-tomos-1963
garancijska-knjizica-tomos-1967
podmazivanje-motornih-vozila-tvornice-tomos
vozimo-moped-skolska-knjiga-zagreb-1963
zlozenka-colibri-aos-aon-kolo-s-pomoznim-motorjem
colibri-vs-k-s-ms-50-tomos-koper-zlozenka
katalog-specialnega-orodja-za-mopede-tomos-colibri-1964
seznam-specialnih-servisnih-orodij-za-tomos-puch-2
moped-colibri-50-ccm
zlozenka-tomos-koper
letak-tovarna-motornih-koles-tomos-koper
razglednica-tovarna-motornih-koles-tomos-koper-1959
brosura-tovarna-motornih-vozil-tomos-koper
sestava-agregata-za-tomos-colibri-3-prestave
katalog-rezervnih-delov-puch-250-sg-sgs-sga-sgsa-1956
puch-250-sg-sga-sgs-sgsa-katalog-rezervnih-delov
katalog-rezervnih-delov-za-puch-r-rl-125-rla-125-sr-sra125-150-tomos-galeb
katalog-rezervnih-delov-za-puch-125-sv-125-svs-175-sv-175-svs
opis-in-delovanje-motornega-kolesa-puch-tip-250-SG-3-izdaja
puch-250-SG-SGS-navodilo-za-popravilo
navodilo-za-uporabo-in-vzdrzevanje-puch-r-rl-125-rla-125-sr-sra-125-150
navodilo-za-popravilo-puch-r-rl-125-rla-125-sr-sra-125-150
setting-up-instructions-operating-and-maintenance-for-sears-motorcycle-allstate-250-sgs
puch-ms-50l-rl-rla-125-sv-175-svs-175-sg-250-sgs-250-zlozenka
zlozenka-tovarna-motornih-koles-koper-sg-sga-sgs-sgsa
zlozenka-puch-sg-250
puch-sv-svs-175-zlozenka
puch-rl-rla-125-zlozenka
tomos-motorcycle-sg-250
tomos-motorcycle-sv-175-ccm
garancijsko-pismo-za-motorno-kolo-tomos-puch-sv-175
puchov-dvobatni-dvotaktni-motor-z-enosmerno-tuljavo
elektricne-komponente-za-motorna-kolesa-puch-125-150-in-250-ccm
prispevki/tomos-puch-250-sg-2x-6v-aku-box
tomos-koledar-1971
20-let-tomosa-tovarna-motornih-vozil-tomos-koper-1974""".split()
UA = {"User-Agent": "Mozilla/5.0 (research; low-rate)"}
def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()
out = []
os.makedirs(os.path.join(RAW, "items"), exist_ok=True)
for s in SLUGS:
    url = "https://www.dvotaktol.com/" + urllib.parse.quote(s, safe="/-_")
    rec = {"slug": s, "url": url}
    try:
        p = os.path.join(RAW, "items", s.replace("/", "_") + ".html")
        if not os.path.exists(p):
            open(p, "wb").write(get(url)); time.sleep(1.0)
        t = open(p, encoding="utf-8", errors="replace").read()
        m = re.search(r"<title>(.*?)</title>", t, re.S); rec["title"] = html.unescape(m.group(1)).strip() if m else None
        fb = re.findall(r'src="(/images/katalogi/[^"]+\.html)"', t)
        rec["flipbooks"] = sorted(set(fb))
        rec["pdfpage"] = sorted(set(re.findall(r'href="(/pdf-[^"]+)"', t)))
        # article text (short description)
        body = re.sub(r"<script.*?</script>|<style.*?</style>", "", t, flags=re.S)
        m = re.search(r'itemprop="articleBody"(.*?)</div>\s*</div>', body, re.S)
        if m:
            rec["desc"] = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", m.group(1)))).strip()[:1500]
        imgs = re.findall(r'src="(/images/(?!katalogi|games)[^"]+\.(?:jpe?g|png|webp))"', t)
        rec["images"] = sorted(set(imgs))[:40]
        rec["pages"] = {}
        for f in rec["flipbooks"]:
            base = "https://www.dvotaktol.com" + f.rsplit("/", 1)[0]
            cp = os.path.join(RAW, "items", s.replace("/", "_") + "__config.js")
            if not os.path.exists(cp):
                open(cp, "wb").write(get(base + "/javascript/config.js")); time.sleep(1.0)
            c = open(cp, encoding="utf-8", errors="replace").read()
            n = len(re.findall(r'\{"l":"files/page/\d+\.jpg"', c))
            rec["pages"][f] = {"base": base, "n": n}
    except Exception as e:
        rec["error"] = repr(e)
    out.append(rec)
    print(s, rec.get("title"), {k: v["n"] for k, v in rec.get("pages", {}).items()}, rec.get("error", ""), flush=True)
json.dump(out, open(os.path.join(RAW, "dvt_index.json"), "w"), ensure_ascii=False, indent=1)
