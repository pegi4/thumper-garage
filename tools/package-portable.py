"""Bundle the verified garage exports only. No account data or source photos."""
import base64
import gzip
import hashlib
from html import escape
import json
from pathlib import Path
import re
import struct
import subprocess
import tempfile
import zipfile


REPO = Path(__file__).resolve().parents[1]
OUT = REPO / 'build/iteration-04'
MODELS = OUT / 'models'
AUDIO = OUT / 'audition'
FRIENDS = ['vit401g2', 'vit401g2-white', 'sm610-road', 'sm610-track']
GUIDE = """These are independent procedural models in metres. The part names and service
references distinguish individual components from groups. Hidden shapes, mount
locations, some dimensions and finishes are estimates. The photo builds use a
reference engine and exhaust. Neither their exact year nor their tune is known.
"""


def verify(condition, message):
    if not condition:
        raise ValueError(message)


def inventory():
    script = """import { portableModel, portableModelIds } from './tools/portable-models.mjs';
console.log(JSON.stringify(portableModelIds.map(portableModel)));"""
    rows = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=REPO))
    verify(all(re.fullmatch(r'[a-z0-9_-]+', r[k]) for r in rows for k in ('id', 'bikeId')),
           'Unexpected model ID')
    return {r['id']: r for r in rows}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def embedded(page, field):
    marker = b'<script type="application/octet-stream" id="' + field + b'">'
    block = page.split(marker, 1)[1].split(b'</script>', 1)[0]
    data = base64.b64decode(block, validate=True)
    return gzip.decompress(data) if data.startswith(b'\x1f\x8b') else data


def check_assembly(row):
    model = row['id']
    report = json.loads((MODELS / (model + '-verification.json')).read_text())
    for key in ('id', 'bikeId', 'colorIndex', 'name', 'expectedParts'):
        verify(report[key] == row[key], model + ' has a stale export')
    verify(report['animation'] and not report['validator']['numErrors']
           and not report['validator']['numWarnings'], model + ' validation failed')
    glb = (MODELS / (model + '.glb')).read_bytes()
    magic, version, length, size, kind = struct.unpack_from('<4sIIII', glb)
    verify((magic, version, length, kind) == (b'glTF', 2, len(glb), 0x4e4f534a), model)
    verify(digest(glb) == report['sha256'], model + ' changed after validation')
    doc = json.loads(glb[20:20+size])
    verify(all('uri' not in a for a in doc['buffers'] + doc.get('images', [])), model)
    verify([a['name'] for a in doc['animations']] == ['Explode and reassemble'], model)
    parts = [n['extras']['partId'] for n in doc['nodes'] if 'partId' in n.get('extras', {})]
    verify(len(set(parts)) == len(parts) == row['expectedParts'], model)
    page = (MODELS / (model + '.html')).read_bytes()
    verify(embedded(page, b'model-bytes') == glb, model + ' viewer needs a new model')
    verify(embedded(page, b'audio-bytes') == (AUDIO / (row['bikeId'] + '.wav')).read_bytes(),
           model + ' viewer needs new audio')


def index(models, listen):
    items = []
    for model, row in models.items():
        name = escape(row['name'])
        count = row['expectedParts']
        image = base64.b64encode((MODELS / (model + '-assembled.png')).read_bytes()).decode('ascii')
        items.append(f'<a href="{model}.html"><img width="1000" height="620" alt="" '
                     f'src="data:image/png;base64,{image}"><b>{name}</b><span>{count} parts ↗</span></a>')
    player = '<a class="listen" href="listen.html">Listen to the engines →</a>' if listen else ''
    return ("""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>Thumper Garage · Offline workshop</title><style>
*{box-sizing:border-box}body{margin:0;color:#ebedf1;background:#111317;font:15px/1.45 system-ui,sans-serif}
main{width:min(1140px,100%);margin:auto;padding:clamp(16px,4vw,48px)}
header{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
small{font-weight:bold;letter-spacing:.18em;color:#ffbb56}h1{font-size:clamp(27px,4vw,46px);margin:2px 0;letter-spacing:-.04em}
a{display:block;color:inherit;text-decoration:none;background:#242730;border-radius:14px;overflow:hidden;border:1px solid #343841}
a:hover,a:focus-visible{outline:2px solid #ffbb56;outline-offset:2px}.listen{color:#121317;background:#ffbb56;font-weight:650;padding:12px 16px}
div.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:15px;margin-top:24px}
img{display:block;width:100%;height:auto}b,span{display:block;padding:0 16px}b{font-size:16px}
span{margin:3px 0 15px;color:#ffbb56;font-size:13px}p{color:#bfc4cd;max-width:76ch}
</style></head><body><main><header><div><small>THUMPER GARAGE</small><h1>Offline workshop</h1></div>"""
            + player + """</header><p>Choose a bike to rotate it, inspect its parts and hear the simulated engine.
Use the separation slider to open the assembly. The audio plays independently.</p><div class="grid">"""
            + ''.join(items) + """</div><p>Dimensions and hidden surfaces include estimates. Finish variants use the
same engine recording as their base bike. Ride mode and live throttle are in the browser game.</p></main></body></html>""").encode()


def archive(name, models, glb=False, listen=False):
    guide = GUIDE
    with tempfile.TemporaryDirectory(dir=OUT) as work:
        filename = Path(work) / (name + '.zip')
        manifest = {}
        with zipfile.ZipFile(filename, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=5) as z:
            def add(path, data):
                verify(Path(path).name == path and path not in manifest, path)
                if path.endswith('.html'):
                    verify(b'<html' in data[:512].lower() and b'@@MODEL@@' not in data, path)
                for token in (b'/home/', b'/tmp/', b'file:///', b'OPENROUTER_', b'sk-or-v1-'):
                    verify(token not in data, 'Local-only data detected in ' + path)
                z.writestr(path, data)
                manifest[path] = digest(data)
            if glb:
                guide += """
Open a .glb in a glTF 2.0 editor or viewer and play Explode and reassemble.
Pause at three seconds for full separation. Named nodes contain the parts.
"""
            else:
                add('START.html', index(models, listen))
                guide += """
Extract the whole ZIP and open START.html in a WebGL 2 browser. Each bike
also works as an individual HTML file. Drag to rotate, zoom to inspect and
select a part. Details shows available catalogue numbers. The standalone
recordings are simulated and play independently of the assembly controls.
"""
            if listen:
                add('listen.html', (AUDIO / 'listen.html').read_bytes())
                guide += 'Open listen.html to compare engines or save individual stereo WAV files.\n'
            for model, row in models.items():
                path = model + ('.glb' if glb else '.html')
                add(path, (MODELS / path).read_bytes())
                guide += f"\n{path}    {row['name']}    {row['expectedParts']} parts"
            add('README.txt', (guide+'\n').encode())
        with zipfile.ZipFile(filename) as z:
            verify(set(z.namelist()) == set(manifest), name)
            for path, expected in manifest.items():
                verify(digest(z.read(path)) == expected, path)
        print(filename.name, len(models), 'models, verified', len(manifest), 'files,',
              round(filename.stat().st_size/1048576, 2), 'MiB')
        filename.replace(OUT / filename.name)


def main():
    models = inventory()
    for row in models.values():
        check_assembly(row)
    archive('Thumper-Garage-Husqvarna', {k: models[k] for k in FRIENDS})
    archive('Thumper-Garage-GLB', models, glb=True)
    archive('Thumper-Garage-Offline', models, listen=True)


if __name__ == '__main__':
    main()
