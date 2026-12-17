#!/usr/bin/env python3
"""Merge raw/*/source.json + analysis/*.json + the hand annotations below into
RECORDINGS.json, RECORDINGS.md, analysis/SUMMARY.json and analysis/summary-harmonics.png.

  python3 -I scripts/build_index.py            (matplotlib optional; PNG skipped without it)
"""
import json, os, glob, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# Hand annotations. relation: A = big 4-stroke single >= 400 cc (closest to the five target bikes),
# B = 4-stroke single 250-350 cc, C = small 4-stroke single < 250 cc, X = contrast / not a usable thumper target.
ANN = {
 'fs-671044-suzuki-drz400s-start-pass': dict(relation='A', bike='Suzuki DR-Z400S (2007) - proxy for Suzuki DR650SE (same maker, big dual-sport single)', cc=398, engine='4-stroke single, DOHC 4-valve, liquid-cooled, e-start',
    exhaust='not stated (presumably stock)', scenario='cold?-start, idle, blips, departures and pass-bys in forest',
    quality='Zoom H1n handheld, outdoor forest ambience, distance varies; idle part close and clean; little energy below ~45 Hz (recorder low-cut / small capsules), so harmonics 1-3 at idle are under-represented.'),
 'fs-499265-bmw-f650gs-start': dict(relation='A?', bike='BMW "GS 650 F" (F650GS). If 2000-07 model: 652 cc Rotax single (closest displacement to the targets); 2008+ F650GS is a 798 cc parallel twin', cc='652 (single) or 798 (twin) - unverified', engine='probably 4-stroke single: idle firing 11.25 Hz = 1350 rpm as a single, 675 rpm as a 360-deg twin (implausible), and odd firing harmonics are present',
    exhaust='not stated', scenario='start-up (e-start), idle, ride away', quality='mono, Sennheiser e835 dynamic + Edirol R-4 Pro, 24/48; short (16.6 s); some handling noise.'),
 'bbc-07015174-norton-500-start-tickover-stop': dict(relation='A?', bike='Norton 500cc (model/year not stated; Norton built both 500 singles - ES2/International/Manx - and 500 twins - Model 7/88)', cc=500, engine='unknown: single or 360-deg twin. As a single the tickover reads 905-1860 rpm',
    exhaust='not stated (period stock)', scenario='start, tickover (2+ minutes), switch off', quality='BBC archive, analog-era recording, broadband hiss, strong low-cut below ~40 Hz; long steady tickover is useful for jitter / pulse-shape statistics.'),
 'bbc-07015180-norton-500-tickover-depart': dict(relation='A?', bike='Norton 500cc (as above)', cc=500, engine='unknown: single or twin', exhaust='not stated', scenario='approach, tickover, depart', quality='BBC archive; approach and departure include Doppler and distance changes.'),
 'bbc-07020207-scrambling-pre1965-250-500cc': dict(relation='A (mixed)', bike='Pre-1965 scrambles machines, 250-500 cc (mostly British 4-stroke singles, e.g. BSA Gold Star class; some 2-strokes possible)', cc='250-500', engine='mixed, mostly 4-stroke singles', exhaust='period open/megaphone scrambles pipes', scenario='race atmosphere, many bikes', quality='multiple bikes overlap; crowd/PA; use only for texture and band balance, not per-bike harmonics.'),
 'fs-176089-royal-enfield-group-passby': dict(relation='A/B (mixed)', bike='Group of Royal Enfield Bullets (350/500 cc long-stroke singles) at Wari-la, Ladakh (~5300 m)', cc='350/500', engine='4-stroke single, air-cooled, pushrod', exhaust='not stated (typical stock peashooter)', scenario='group ride-by on mountain pass', quality='several bikes overlapping, very high altitude (thin air lowers sound power), wind.'),
 'fs-202809-honda-xl250s-kickstart-rev': dict(relation='B', bike='Honda XL250S (1981) - XR/XL lineage ancestor of the XR650L', cc=249, engine='4-stroke single, SOHC 4-valve, air-cooled, kick only', exhaust='not stated (presumably stock)',
    scenario='kick-start, idle, two revs, shut down', quality='close, clean, quiet background; best clean idle pulse shape in the set.'),
 'fs-361407-honda-crf250-leovince-onboard': dict(relation='B', bike='Honda CRF250 (X/R not stated)', cc=249, engine='4-stroke single, 4-valve, liquid-cooled', exhaust='AFTERMARKET: Leo Vince (model not stated)',
    scenario='start-up, idle, ride away (onboard)', quality='Zoom H1 with home-made external mics on a backpack: rider perspective; wind noise rises with speed; idle sections clean. Only freely licensed aftermarket-exhaust single found.'),
 'fs-517605-honda-crf250m-exhaust-contact': dict(relation='B', bike='Honda CRF250M (supermoto road bike)', cc=249, engine='4-stroke single, DOHC 4-valve, liquid-cooled, e-start', exhaust='not stated (presumably stock)',
    scenario='start, revs, stop', quality='STRUCTURE-BORNE: stereo contact mics clipped to the header pipe - not airborne sound; spectrum is pipe-wall vibration (centroid ~1.8 kHz). Use for pulse timing/jitter only.'),
 'fs-510231-yamaha-tenere250-idle': dict(relation='B', bike='Yamaha XTZ250 Tenere (250 cc dual-sport) - small cousin of the XT600', cc=249, engine='4-stroke single, air-cooled', exhaust='not stated', scenario='idle, some acceleration, close',
    quality='close shotgun mic (RODE NTG2), MixPre-3 96 kHz; clean. The automatic "lowest-f0" segment (7.0 Hz) is an octave error / stall - use the longest-stable idle (14.5 Hz).'),
 'fs-510230-yamaha-tenere250-exhaust': dict(relation='B', bike='Yamaha XTZ250 Tenere', cc=249, engine='4-stroke single, air-cooled', exhaust='not stated; mic close to the outlet', scenario='idle at the exhaust outlet', quality='close to outlet, 96 kHz; outlet near-field.'),
 'fs-218352-nsu-max-250-engine': dict(relation='B', bike='NSU Max 250 (1954)', cc=247, engine='4-stroke single, OHC (Ultramax), air-cooled', exhaust='not stated (period stock)', scenario='garage: idle and revs', quality='recorded with a Pentax Optio S12 compact-camera mic in a garage (room reverb, AGC possible); no post-processing.'),
 'fs-255707-ajs-m350-passby': dict(relation='B', bike='AJS Model 16M 350 (1952)', cc=348, engine='4-stroke single, OHV, air-cooled', exhaust='not stated (period stock)', scenario='slow approach and pass-by on forest road', quality='Nagra analog tape (1982), Yle archive; slow pass gives steady low-rpm firing; distance changes.'),
 'fs-255704-royal-enfield-350-kickstarts': dict(relation='B', bike='Royal Enfield Bullet 350 (1961)', cc=346, engine='4-stroke single, OHV', exhaust='not stated', scenario='failed kick-starts, creaks, final start', quality='Nagra analog tape (1988); mostly kick attempts, very little steady running - cold-start transient reference.'),
 'fs-274962-royal-enfield-350-firing': dict(relation='B', bike='Royal Enfield Classic 350', cc=346, engine='4-stroke single, long stroke (70x90 mm UCE)', exhaust='not stated', scenario='start and repeated revs', quality='Zoom H4n; uploaded as MP3 (preview re-encoded); continuous revving, no steady idle; octave ambiguous at times.'),
 'wc-suzuki-gz250-start-idle': dict(relation='B', bike='Suzuki GZ250 Marauder', cc=249, engine='4-stroke single, air-cooled', exhaust='not stated', scenario='start and idle', quality='short (10 s); phone-class recording.'),
 'wc-suzuki-gz250-rev-idle': dict(relation='B', bike='Suzuki GZ250 Marauder', cc=249, engine='4-stroke single, air-cooled', exhaust='not stated', scenario='revs then idle', quality='short (11.5 s).'),
 'bbc-07020195-honda-250-rev-close-exhaust': dict(relation='B?', bike='Honda 250 (model not stated; could be a twin, e.g. CB/CD250, or an XL250 single)', cc=250, engine='unknown', exhaust='not stated; recorded close to exhaust', scenario='revving, close to exhaust', quality='BBC archive; close mic, tape-era hiss.'),
 'bbc-07020194-honda-250-kickstart-rev': dict(relation='B?', bike='Honda 250 (as above)', cc=250, engine='unknown', exhaust='not stated', scenario='kick start, revving', quality='BBC archive.'),
 'fs-575651-honda-xr125-no-muffler': dict(relation='C', bike='Honda XR125L', cc=124, engine='4-stroke single, air-cooled', exhaust='NO MUFFLER (open header) - straight-pipe reference', scenario='revs', quality='"little windy" (uploader); MP3 source; continuous revving.'),
 'fs-499236-yamaha-ybr125-idle': dict(relation='C', bike='Yamaha YBR125', cc=124, engine='4-stroke single, air-cooled', exhaust='not stated (stock)', scenario='idle (98 s)', quality='mono, e835 dynamic, 24/48; long steady idle, good for jitter statistics.'),
 'wc-pulsar-180-ug3': dict(relation='C', bike='Bajaj Pulsar 180 UG3', cc=178.6, engine='4-stroke single, air-cooled', exhaust='not stated (stock)', scenario='onboard riding, accelerations through the gears', quality='heavy wind noise; octave ambiguous in places (flagged).'),
 'fs-516621-motorcycle-kickstart-idle-rideaway': dict(relation='?', bike='unknown neighbour motorcycle (kick-started; idle firing 9.9 Hz -> 1180 rpm if 4-stroke single)', cc=None, engine='probably 4-stroke single (kick start, ~1200 rpm idle firing pattern)', exhaust='unknown', scenario='kick-start, warm-up idle, ride away', quality='indirect: recorded inside a garage through an open door (MS Schoeps, 24/192 original); an aircraft passes; the HQ preview is 48 kHz.'),
 'fs-450034-dirtbike-start-idle-rev-kick': dict(relation='X', bike='unknown motocross bike', cc=None, engine='LIKELY 2-STROKE: steady idle firing 37 Hz = 2220 rpm as a 2-stroke (4450 rpm would be an implausible 4-stroke idle)', exhaust='unknown', scenario='start, idle, rev, stop, kick start, false start, pull away / pull up', quality='close, clean, long (269 s). Contrast only - not a thumper target.'),
 'fs-450038-dirtbike-passby-jump': dict(relation='X', bike='unknown dirt bike (same session as 450034, likely 2-stroke)', cc=None, engine='unknown', exhaust='unknown', scenario='pass-by and jump', quality='Doppler, distance.'),
 'fs-450032-dirtbike-onboard': dict(relation='X', bike='unknown dirt bike (same session as 450034)', cc=None, engine='unknown', exhaust='unknown', scenario='onboard riding, medium speed', quality='8 s; onboard.'),
 'fs-715695-dirtbike-pass': dict(relation='?', bike='unknown small dirt bike', cc=None, engine='unknown', exhaust='unknown', scenario='pass-by with revs', quality='Sony M10 handheld; distance/Doppler.'),
 'fs-815156-supermoto-race-slomczyn': dict(relation='A? (mixed)', bike='Polish Supermoto Championship field (mostly 450 cc 4-stroke race singles, class mix not stated)', cc='~450 (mixed)', engine='mostly 4-stroke singles', exhaust='race exhausts (brands not stated)', scenario='trackside race, several bikes at high rpm', quality='multiple bikes; distance; Tascam DR-05X.'),
}

LIC_NAMES = {
 'http://creativecommons.org/publicdomain/zero/1.0/': 'CC0 1.0',
 'https://creativecommons.org/licenses/by/4.0/': 'CC BY 4.0',
 'http://creativecommons.org/licenses/by/3.0/': 'CC BY 3.0',
 'https://creativecommons.org/licenses/by/3.0/': 'CC BY 3.0',
}

def probe(path):
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels,codec_name:format=duration',
                         '-of', 'json', path], capture_output=True, text=True)
    j = json.loads(pr.stdout); s = j['streams'][0]
    return dict(codec=s['codec_name'], sampleRate=int(s['sample_rate']), channels=int(s['channels']), durationS=round(float(j['format']['duration']), 2))

def best_segment(an):
    segs = [s for s in an['segments'] if s.get('octaveCheck') == 'ok' and (s.get('nCycles') or 0) >= 10]
    if not segs: return None
    longest = [s for s in segs if 'longest' in s['name']]
    if longest: return longest[0]
    return min(segs, key=lambda s: s.get('jitterRobustPct') or 99)

def main():
    entries = []
    for d in sorted(glob.glob(os.path.join(ROOT, 'raw', '*', 'source.json'))):
        slug = os.path.basename(os.path.dirname(d))
        if slug not in ANN: continue
        src = json.load(open(d)); a = ANN[slug]
        audio = [f for f in os.listdir(os.path.dirname(d)) if f.rsplit('.', 1)[-1] in ('ogg', 'wav', 'mp3', 'flac')][0]
        pr = probe(os.path.join(os.path.dirname(d), audio))
        if src['source'] == 'freesound.org':
            lic = LIC_NAMES.get(src['licence_urls'][0], src['licence_urls'][0]); author = src['user']
            attribution = f'"{src["title"]}" by {author} (freesound.org/s/{src["id"]}/), {lic}'
            ship = True
        elif src['source'] == 'commons.wikimedia.org':
            lic = src['licence']; author = src['author']
            attribution = f'"{src["file"]}" by {author}, Wikimedia Commons, {lic}'
            ship = True
        else:
            lic = src['licence']; author = 'BBC'
            attribution = f'BBC Sound Effects {src["id"]} "{src["description"]}" - (c) BBC, RemArc licence'
            ship = False
        anp = os.path.join(ROOT, 'analysis', slug + '.json')
        an = json.load(open(anp)) if os.path.exists(anp) else None
        bs = best_segment(an) if an else None
        e = dict(file=f'raw/{slug}/{audio}', slug=slug, source=src['source'], bike=a['bike'], relation=a['relation'],
                 engineCc=a['cc'], engine=a['engine'], exhaust=a['exhaust'], scenario=a['scenario'],
                 durationS=pr['durationS'], sampleRate=pr['sampleRate'], channels=pr['channels'], codec=pr['codec'],
                 sampleRateOriginal=int(float(src.get('original_samplerate') or pr['sampleRate'])),
                 downloadedVariant=src.get('downloaded_variant'), licence=lic, licenceUrls=src.get('licence_urls'),
                 author=author, attribution=attribution, url=src['url'], originalDescription=src.get('description'),
                 qualityNotes=a['quality'], shippableInApp=ship,
                 analysis=dict(json=f'analysis/{slug}.json', png=f'analysis/{slug}.png'))
        if an:
            e['analysisSummary'] = dict(f0RangeHz=[an['f0Summary']['f0MinHz'], an['f0Summary']['f0MaxHz']],
                                        rpmRangeIf4StrokeSingle=[an['f0Summary']['rpm4sMin'], an['f0Summary']['rpm4sMax']],
                                        voicedFrac=an['f0Summary']['voicedFrac'])
            if bs:
                e['analysisSummary']['bestSegment'] = {k: bs.get(k) for k in ('name', 't0', 't1', 'f0Hz', 'rpmIf4StrokeSingle', 'jitterRobustPct', 'jitterLocalMedianPct', 'shimmerPct',
                                                                                'spectralCentroidHz', 'centroidOverF0', 'nhr_dB', 'nhrSpectral_dB_0_2k', 'harmonicsSync_dB', 'bandEnergyPct')}
                pul = bs.get('pulse') or {}
                e['analysisSummary']['bestSegment']['pulseEnvDuty50'] = pul.get('envDuty50')
                e['analysisSummary']['bestSegment']['pulseCrest'] = pul.get('crestFactor')
        entries.append(e)
    order = {'A': 0, 'A?': 1, 'A (mixed)': 2, 'A? (mixed)': 3, 'A/B (mixed)': 4, 'B': 5, 'B?': 6, 'C': 7, '?': 8, 'X': 9}
    entries.sort(key=lambda e: (order.get(e['relation'], 9), e['slug']))
    json.dump(entries, open(os.path.join(ROOT, 'RECORDINGS.json'), 'w'), indent=1, ensure_ascii=False)
    # summary of calibration targets
    summ = [dict(slug=e['slug'], relation=e['relation'], bike=e['bike'].split(' - ')[0].split(' (')[0], **e['analysisSummary']['bestSegment'])
            for e in entries if e.get('analysisSummary', {}).get('bestSegment') and e['relation'] != 'X']
    json.dump(summ, open(os.path.join(ROOT, 'analysis', 'SUMMARY.json'), 'w'), indent=1, ensure_ascii=False)
    write_md(entries, summ)
    try:
        plot_summary(summ)
    except ImportError:
        print('matplotlib missing: summary PNG skipped')
    print(len(entries), 'entries')

def fmt(v, n=1):
    return '-' if v is None else (f'{v:.{n}f}' if isinstance(v, float) else str(v))

def write_md(entries, summ):
    L = []
    L.append('# Real single-cylinder recordings (freely licensed) - calibration set\n')
    L.append('Collected 2026-12-16 for the Thumper Garage engine/exhaust sound model. Machine-readable index: `RECORDINGS.json`. '
             'Per-file analysis: `analysis/<slug>.json` + `analysis/<slug>.png`; cross-recording targets: `analysis/SUMMARY.json`, `analysis/summary-harmonics.png`. '
             'Scripts: `scripts/analyse_recording.py` (per file), `scripts/run_all.sh` (batch), `scripts/build_index.py` (this file).\n')
    L.append('**None of the five target bikes (XR650R, XR650L, NX650, XT600 2KF, DR650SE) exists as a freely licensed recording** on Freesound, Wikimedia Commons, '
             'BigSoundBank, BBC RemArc, Internet Archive or Pixabay (searched 2026-12-16). Everything below is a proxy. Relation: '
             '**A** = big 4-stroke single >= 400 cc, **B** = 4-stroke single 250-350 cc, **C** = < 250 cc single, **?** = engine unverified, **X** = contrast only (probably a 2-stroke).\n')
    L.append('## Licences and what may ship\n')
    L.append('- CC0 / public domain: use freely (credit is polite).\n- CC BY 3.0/4.0: may ship **with the attribution string** from `RECORDINGS.json` shown in the app credits.\n'
             '- BBC RemArc (`bbc-*`): personal, educational and research use only. **Analysis only; never ship them in the app or the repo build.**\n'
             '- Freesound files are the public **HQ previews** (OGG ~192 kbps, original sample rate kept). Lossless originals need a free Freesound login; '
             'previews are adequate below ~16 kHz.\n')
    L.append('## Recordings\n')
    L.append('| rel | file | bike | cc | exhaust | scenario | dur s | SR | licence | quality |')
    L.append('|---|---|---|---|---|---|---|---|---|---|')
    for e in entries:
        L.append(f"| {e['relation']} | [{e['slug']}]({e['url']}) | {e['bike']} | {fmt(e['engineCc'])} | {e['exhaust']} | {e['scenario']} | {e['durationS']} | {e['sampleRate']} | {e['licence'].split(':')[0]} | {e['qualityNotes']} |")
    L.append('\n## Calibration targets (best segment per recording)\n')
    L.append('Best segment = the automatically found longest stable-rpm run whose octave check passed (else the most regular one). '
             'rpm assumes a 4-stroke single (rpm = 120 x firing f0). Harmonics are from the cycle-synchronous mean (k = firing harmonic). '
             'NHR = residual / periodic energy after cycle-synchronous averaging.\n')
    L.append('| rel | slug | seg s | f0 Hz | rpm | jitter robust % | local % | shimmer % | centroid Hz | NHR bb / <500 / 0.5-2k / 2-8k dB | strongest harmonic k | env duty |')
    L.append('|---|---|---|---|---|---|---|---|---|---|---|---|')
    for s in summ:
        h = s.get('harmonicsSync_dB') or []
        kmax = (h.index(0.0) + 1) if 0.0 in h else '-'
        n = s.get('nhr_dB') or {}
        L.append(f"| {s['relation']} | {s['slug']} | {s['t0']}-{s['t1']} | {s['f0Hz']} | {s['rpmIf4StrokeSingle']} | {fmt(s.get('jitterRobustPct'),2)} | {fmt(s.get('jitterLocalMedianPct'),2)} | {fmt(s.get('shimmerPct'))} | {fmt(s.get('spectralCentroidHz'),0)} | {n.get('broadband')} / {n.get('lt500')} / {n.get('500_2k')} / {n.get('2k_8k')} | {kmax} | {fmt(s.get('pulseEnvDuty50'),2)} |")
    L.append(open(os.path.join(HERE, 'RECORDINGS-notes.md')).read() if os.path.exists(os.path.join(HERE, 'RECORDINGS-notes.md')) else '')
    open(os.path.join(ROOT, 'RECORDINGS.md'), 'w').write('\n'.join(L) + '\n')

def plot_summary(summ):
    import numpy as np
    import matplotlib; matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    rows = [s for s in summ if s.get('harmonicsSync_dB')]
    M = np.array([s['harmonicsSync_dB'] for s in rows])
    fig, ax = plt.subplots(figsize=(12, 0.38 * len(rows) + 1.8), dpi=100)
    im = ax.imshow(np.clip(M, -40, 0), aspect='auto', cmap='Blues', vmin=-40, vmax=0)
    ax.set_xticks(range(20)); ax.set_xticklabels(range(1, 21))
    ax.set_yticks(range(len(rows)))
    ax.set_yticklabels([f"[{s['relation']}] {s['slug'][:44]}  {s['f0Hz']:.1f} Hz / {s['rpmIf4StrokeSingle']} rpm" for s in rows], fontsize=8)
    ax.set_xlabel('firing harmonic k (cycle-synchronous mean of best segment)')
    ax.set_title('Relative firing-harmonic levels, dB re strongest (darker = stronger; clipped at -40 dB)', loc='left', fontsize=10)
    for sp in ax.spines.values(): sp.set_visible(False)
    cb = fig.colorbar(im, ax=ax, fraction=0.025, pad=0.01); cb.set_label('dB')
    fig.tight_layout(); fig.savefig(os.path.join(ROOT, 'analysis', 'summary-harmonics.png')); plt.close(fig)

if __name__ == '__main__':
    main()
