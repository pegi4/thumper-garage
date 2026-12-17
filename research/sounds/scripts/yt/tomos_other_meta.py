# Print compact metadata (title/channel/date/duration/description head) from yt-dlp .info.json files.
# usage: python3 -I tomos_other_meta.py <yt-raw/bike dir>...   (JSON parsing only; untrusted data)
import json, sys, os, glob
for d in sys.argv[1:]:
    for p in sorted(glob.glob(os.path.join(d, '*.info.json'))):
        j = json.load(open(p, encoding='utf-8'))
        desc = (j.get('description') or '').replace('\n', ' | ')[:400]
        print(f"{os.path.basename(d)}\t{j['id']}\t{j.get('duration')}s\t{j.get('upload_date')}\t{j.get('channel')}\t{j.get('title')}\n    asr={j.get('asr')} acodec={j.get('acodec')} tags={(j.get('tags') or [])[:8]}\n    DESC: {desc}")
