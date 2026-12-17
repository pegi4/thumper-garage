#!/usr/bin/env python3
"""Compose research/sounds/yt/<bike>.json from yt-dlp metadata (meta/*.json) + seg_run output + manual notes.
Metadata only, no audio. usage: python3 -I fb_build_json.py <bike>"""
import json, os, sys
HERE = '/home/pegi4/Documents/motors3d/research/sounds/yt-raw/_work/fz6-f900xr'  # gitignored work dir: meta/ (yt-dlp info), out/ (analysis json), png/
OUT = '/home/pegi4/Documents/motors3d/research/sounds/yt'

NOTES = {
 'fz6': {
  '_bike': 'Yamaha FZ6 / FZ6 Fazer (S1 2004-06 RJ07/RJ14; S2 2007-09 shares the 600 cc engine)',
  '_layout': 'inline-4, flat-plane crank, firing 1-2-4-3: 4 evenly spaced firings per 720 deg. f_fire = rpm/30, cycle fc = rpm/120. '
             'Non-firing cycle orders k != 4n are reported vs firing orders (k = 4n); k = 2 mod 4 = engine orders 3, 5, 7.',
  'jUVrbHEXX7k': dict(exhaust='stock (title)', variant='FZ6, uploaded 2007-08 -> S1 2004-06', mic='phone/camera at the rear, mono, close',
                      grades={'idle_b': 'B', 'idle_a': 'B', 'rev_a': 'B', 'rev_b': 'B', 'rev_c': 'B'},
                      note='Short owner clip; strong low-frequency rumble (handling/wind), no speech.'),
  'u5vcFoKoTls': dict(exhaust='stock (desc: "this video is before the change when I put the sport exhaust"; desc also says "modified stock exhaust" - ambiguous)',
                      variant='2005 FZ6 Fazer (S1)', mic='camera, stereo, near the tail', grades={'idle': 'B', 'rev': 'B'},
                      note='0-13 s near-silent ambience before the engine clip.'),
  'PbC2Vk2IgJM': dict(exhaust='A: stock (title order, unverified); B: LeoVince SBK slip-on (title order)', variant='FZ6 (year not stated)',
                      mic='camera; clip A far/thin (centroid ~1 kHz), clip B close and bassy',
                      grades={'A_idle': 'B', 'A_rev': 'B', 'B_idle': 'C', 'B_rev': 'C', 'B_idle2': 'C'},
                      note='Which clip is which exhaust is inferred from the title order only. Clip B has a speech-band modulation (0.28-0.35) '
                           'and off-comb tonal peaks: probable voice/music bed; idle rpm unstable in B.'),
  'QElXFgsRcfs': dict(exhaust='stock vs LeoVince SBK Alu (clip assignment unverified)', variant='FZ6 Fazer', mic='camera',
                      grades={'c1_idle': 'B', 'c2_idle': 'C', 'c2_idle_b': 'C', 'c3_idle': 'A', 'c3_idle_b': 'A'},
                      note='Clip 2 (34-127 s) runs under an assembly-photo slideshow; low envelope modulation, unstable comb: probably music or heavy processing. '
                           'Clip 3 (130-148 s) has the stock-like signature (non-firing -17 dB, very regular) - possibly the stock exhaust; clip 1 has '
                           'non-firing ~0 dB (k2mod4 -5 dB), the aftermarket-like signature.'),
  'YcOuDcIP-ZY': dict(exhaust='presumably stock (not stated)', variant='FZ6 (year not stated)', mic='camera, mono',
                      grades={'idle': 'A'}, note='Owner: warm idle adjusted to spec 1250-1350 rpm; measured 1316 rpm agrees.'),
  'Ayq75K48VTw': dict(exhaust='stock (desc: "stock Fazer on 92 octane")', variant='FZ6 Fazer (S1 body per thumbnail/title not verified)',
                      mic='onboard camera, wind-exposed', grades={'idle': 'B', 'pull_low': 'C', 'top_a': 'B', 'top_b': 'B', 'top_c': 'B',
                                                                  'decel': 'C', 'idle_b': 'A', 'flyby': 'C'},
                      note='Top-gear WOT at 12.1-12.2 k rpm (f_fire 404-406 Hz, peak list confirms) for ~50 s. k1-k3 polluted by wind rumble '
                           '(SNR 6-8 dB), so nonFiring_dB there is not an engine number; k6/k10 (-11/-7 dB) are real (SNR 13-24 dB). '
                           'Firing-level jitter not resolvable at 400 Hz firing rate in this audio.'),
  '0zu0pyAZ_9c': dict(exhaust='stock vs Dominator slip-on (S1-specific Dominator links in desc); pull 1 presumably stock, pull 2 Dominator (unverified)',
                      variant='FZ6 Fazer S1 (Dominator 2004-2010 S1 part links)', mic='dyno room, close',
                      grades={'idle': 'C', 'dyno1_pull': 'B', 'dyno1_down': 'C', 'dyno2_pull': 'B', 'dyno2_down': 'B', 'idle_end': 'C'},
                      note='0-60 s and 113-124 s: intro/outro with a music bed (stationary tonal lines + beat transients in the spectrogram). '
                           'Two clean dyno sweeps (spectrogram): pull 1 rises from ~5 k to ~12.9 k rpm (64-72.5 s), pull 2 from ~4 k to ~13.3 k rpm '
                           '(88-98 s); clipping 2-4 % at the top of each pull. A constant hum line set (dyno/fan) underlies both. '
                           'Wide-range rpm tracks in the pulls are approximate; the end-points above come from the spectrogram.'),
  'QEooLECQTAo': dict(exhaust='Two Brothers (desc: "Sound by Two Brothers")', variant='FZ6 Fazer, first start of season 2013', mic='camera close, clips at start',
                      grades={'start': 'C', 'fastidle': 'B', 'hold': 'C', 'fastidle2': 'B'},
                      note='0-35 s near silence. Cold fast idle 1590-1790 rpm, very regular, non-firing -20.5 dB at 1760 rpm.'),
  '9mupW2B7TIY': dict(exhaust='Two Brothers titanium slip-on WITH baffles; title also mentions FZ1 OEM exhaust (which clip is unclear)', variant='FZ6',
                      mic='camera', grades={'idle': 'A', 'revs': 'B'}, note='Idle 1440 rpm, non-firing -10.6 dB.'),
  'pyaINPi4wJw': dict(exhaust='Akrapovic (title; model not stated)', variant='2004 FZ6 (S1)', mic='phone',
                      grades={'idle': 'C', 'idle_b': 'B'}, note='Speech-band modulation high in the first idle part (talking or handling).'),
 },
 'f900xr': {
  '_bike': 'BMW F 900 XR (2020-24 K84; 2025+ same layout, new exhaust cam), also F 900 R references (same engine/exhaust family)',
  '_layout': 'parallel twin, 90 deg crankpins (270/450 firing). Cycle fc = rpm/120 is the signal fundamental; mean firing 2 fc = rpm/60. '
             'oddEven_dB = energy of odd cycle harmonics / even ones (270-deg signature; a 360-deg twin sits at -24..-26 dB).',
  'bqGoPVKIeKU': dict(exhaust='stock (title)', variant='F 900 XR 2020', mic='camera, two clips at different distances',
                      grades={'c1': 'C', 'c2_revs': 'B', 'c3_revs': 'B'}, note='Free revs only; rpm tracks in revs approximate.'),
  'Yk_tY9xAJIo': dict(exhaust='stock (13-41 s) then MIVV X-M1 titanium slip-on, dB-killer in (57-95 s) (desc)', variant='F 900 XR',
                      mic='camera at the rear, same position both clips (levels match)',
                      grades={'stock_fastidle': 'A', 'stock_rev': 'B', 'stock_idle': 'A', 'mivv_fastidle': 'A', 'mivv_idle': 'A', 'mivv_rev': 'B'},
                      note='Best stock-vs-aftermarket A/B for this bike. Both start at a cold fast idle (~2000 rpm), MIVV clip then settles to 1343 rpm.'),
  'bLHTurpPa0A': dict(exhaust='stock (dealer, new bike)', variant='F 900 XR 2020', mic='camera', grades={'fastidle': 'A', 'rev': 'B', 'idle': 'B'}, note=''),
  'NOEoWewHY_Y': dict(exhaust='stock (2025 F 900 XR, dealer bike)', variant='F 900 XR 2025', mic='camera, presenter nearby',
                      grades={'fastidle': 'B', 'idle_b': 'B', 'revs': 'C'},
                      note='Downloaded section only (video 1:40-2:48 chapter "BMW 900 XR sound check"); segment times are FILE times, '
                           'file t=0 is about video t=100 s (section start not frame-exact). Presenter talks over the revs.'),
  'XlCh_dzF2fs': dict(exhaust='Akrapovic titanium (title; slip-on presumably)', variant='F 900 XR', mic='camera close to the can',
                      grades={'idle': 'A', 'revs': 'B'}, note=''),
  '7aHEDUtJDTs': dict(exhaust='Akrapovic slip-on, black (title/desc)', variant='F 900 XR Triple Black', mic='camera, moved closer after ~65 s',
                      grades={'start': 'A', 'idle_a': 'A', 'idle_b': 'B', 'rev': 'C'},
                      note='0-20 s speech, 22-36 s silence; first start at 37 s with a 2000 rpm flare; clipping 1-5 % in the closer part.'),
  'ipAsuCf-uj8': dict(exhaust='REMUS NXT slip-on (official REMUS video)', variant='F 900 R/XR', mic='production video, ride-bys/onboard mix',
                      grades={'pulls_a': 'B', 'pulls_b': 'B', 'idle': 'A'},
                      note='Edited marketing video (cuts between shots); levels possibly normalised/compressed.'),
  'eAtdgn4TQDY': dict(exhaust='REMUS (distributor video; presumably NXT slip-on)', variant='F 900 R/XR', mic='production video',
                      grades={'pulls_a': 'B', 'idle': 'B', 'rev': 'B'}, note='Shares footage/sound with ipAsuCf-uj8 (same idle rpm, same pull pattern) - not independent.'),
  'KqEOzpGanCs': dict(exhaust='F 900 R MY2020: stock (8-16 s), Dominator HPS slip-on (16-33 s), Dominator GP slip-on (33-48 s), full systems later (chapters)',
                      variant='F 900 R 2020', mic='dyno room, close',
                      grades={'stock': 'C', 'dom_hps': 'C', 'dom_gp': 'C', 'idle_end': 'B'},
                      note='Clipping 2-6 % in every chapter and short chapters; usable for loudness/tonality ranking only.'),
  'W8pa_L_U8-c': dict(exhaust='stock (desc: "all stock ... stock exhaust")', variant='F 900 XR 2020, Dynamic mode', mic='onboard (Schaaf RAW Onboard, rider-position mics)',
                      grades={'cruise_5000': 'B', 'cruise_5100': 'B', 'cruise_4300': 'B', 'cruise_4500': 'B', 'cruise_3700': 'B',
                              'pull_a': 'B', 'pull_b': 'B', 'pull_c': 'B'},
                      note='16 min of continuous riding at 3.5-6.5 k rpm, no music/talk; spectrum very dark (centroid ~100 Hz: wind rumble + intake/exhaust '
                           'lows); above 1 kHz the level is 30-45 dB down. Treat HF band levels as mic/wind-shaped.'),
  'LrRiIiyiqG4': dict(exhaust='stock (desc: "pure stock exhaust and engine raw sound")', variant='F 900 XR 2025', mic='onboard POV',
                      grades={'cruise_3700': 'A', 'cruise_3800': 'A', 'cruise_4300': 'A', 'cruise_3000': 'A', 'pull_a': 'A', 'pull_b': 'A'},
                      note='Cleanest onboard: no wind rumble (60 Hz band -14..-26 dB re 60-200), clear 270-deg signature (odd/even +5.6..+9 dB at 3-4.3 k rpm).'),
 }}

def auto_grade(s):
    q = s.get('quality', {}); issues = []; minor = []
    sp = q.get('speechMod', 0) or 0; cl = s.get('segClipPct', 0) or 0; wd = q.get('wind_dB', -99); to = q.get('tonalOffComb', 0) or 0
    cf = (s.get('rpm') or {}).get('conf', 0) or 0
    (issues if sp > 0.3 else minor if sp > 0.2 else []).append('speech-band modulation %.2f' % sp)
    (issues if cl > 1 else minor if cl > 0.1 else []).append('clipping %.2f %%' % cl)
    (issues if wd > 0 else minor if wd > -5 else []).append('LF rumble/wind (20-60 Hz re 60-200 Hz) %.1f dB' % wd)
    if to >= 0.5: issues.append('off-comb tonal peaks %.2f (music/whine?)' % to)
    (issues if cf < 2.5 else minor if cf < 4 else []).append('rpm-track confidence %.1f' % cf)
    g = 'A' if not issues and len(minor) <= 1 else 'B' if len(issues) <= 1 and len(minor) <= 3 else 'C'
    return g, issues, minor

def main():
    bike = sys.argv[1]
    seg = json.load(open(os.path.join(HERE, 'out', f'seg_{bike}.json')))
    N = NOTES[bike]
    out = dict(bike=bike, model=N['_bike'], layout=N['_layout'], generated='2026-12-17',
               policy='YouTube audio used for local measurement only; audio stored under research/sounds/yt-raw/ (gitignored), never committed or shipped. '
                      'This file holds metadata and measurements only.',
               method=dict(
                   scripts='research/sounds/scripts/yt/ (fb_analyse.py, fb_seg_run.py, fb_spectro_png.py, fb_peaks.py, fb_build_json.py)',
                   decode='ffmpeg -> mono 24 kHz float; YouTube audio is lossy (opus ~130 kbps / AAC 128 kbps), HF above ~16 kHz gone',
                   rpm='harmonic-comb tracker (whitened spectrum + 150-3000 Hz envelope spectrum, Viterbi) inside a per-segment rpm hint range chosen '
                       'from the spectrogram + context (resolves octave ambiguity); stationary segments re-fitted from line frequencies (orders.rpm)',
                   bands='Welch power per band; bands_dB_re_total = re 60 Hz-8 kHz energy; bands_dB_re_firing = re +-25 % around the mean firing '
                         'frequency (for idle twins that band is 20-40 Hz where phone mics roll off, so prefer re_total)',
                   orders='cycle harmonics k=1..16 (fc = rpm/120) on the most stationary 2.5 s; dB re strongest; snr_dB = line over local median',
                   jitter='cycle-locked envelope (150-3000 Hz) peak timing vs phase model: intervalJitterRobustPct (MAD-based, % of mean firing '
                          'interval); validated on synthetic trains (2 % true -> 1.8-1.9 % measured at idle); reported only when envModDepth >= 0.1, '
                          'otherwise the firings are not resolvable (high rpm, reverb, wind) and the value is null. firingEnergyJitterPct = std/mean '
                          'of per-firing envelope energy (includes noise; upper bound)',
                   quality='speechMod = 3-7 Hz modulation share of the 300-3400 Hz envelope (speech > ~0.3); wind_dB = 20-60 Hz re 60-200 Hz; '
                           'tonalOffComb = share of prominent narrow peaks off the k*fc comb (music/whine); clip = |x| > 0.985',
                   grades='A clean and rpm-certain; B one real issue or uncertain rpm; C several issues / music / clipping - texture only'),
               videos=[])
    for vid, v in seg.items():
        m = json.load(open(os.path.join(HERE, 'meta', vid + '.json')))
        nn = N.get(vid, {})
        segs = []
        for s in v['segments']:
            g, iss, mi = auto_grade(s)
            gm = nn.get('grades', {}).get(s['label'], g)
            cyc = s.get('cycle') or {}
            if cyc and (cyc.get('envModDepth') or 0) < 0.1:
                cyc = dict(cyc, intervalJitterPct=None, intervalJitterRobustPct=None, note='firings not resolvable (envModDepth < 0.1)')
            seg_out = dict(t0=s['t0'], t1=s['t1'], label=s['label'], condition=s.get('condition'), note=s.get('note') or None,
                           rpm=s.get('rpm'), rpmHint=s.get('rpmHint'), rpmTrack=s.get('rpmTrack'), firingHz=s.get('firingHz'),
                           quality=dict(grade=gm, autoGrade=g, issues=iss, minor=mi, **(s.get('quality') or {}),
                                        segPeak_dBFS=s.get('segPeak_dBFS'), segClipPct=s.get('segClipPct')),
                           metrics=dict(level_dBFS=s.get('level_dBFS'), centroidHz=s.get('centroidHz'), crest_dB=s.get('crest_dB'),
                                        bands_dB_re_total=s.get('bands_dB_re_total'), bands_dB_re_firing=s.get('bands_dB_re_firing'),
                                        firingBand_dB_re_total=s.get('firingBand_dB_re_total'), orders=s.get('orders'), cycle=cyc or None))
            segs.append(seg_out)
        f = [x for x in os.listdir(f'/home/pegi4/Documents/motors3d/research/sounds/yt-raw/{bike}') if x.rsplit('.', 1)[0] == vid]
        out['videos'].append(dict(
            id=vid, url=f'https://www.youtube.com/watch?v={vid}', title=m.get('title'), channel=m.get('channel'),
            uploadDate=m.get('upload_date'), durationS=m.get('duration'), localFile=f'research/sounds/yt-raw/{bike}/{f[0]}' if f else None,
            downloadedSection='video 100-168 s' if vid == 'NOEoWewHY_Y' else None,
            exhaust=nn.get('exhaust'), variant=nn.get('variant'), mic=nn.get('mic'), note=nn.get('note'),
            descriptionExcerpt=(m.get('description') or '')[:300], segments=segs))
    rej = REJECTED.get(bike, [])
    out['notKept'] = rej
    os.makedirs(OUT, exist_ok=True)
    json.dump(out, open(os.path.join(OUT, f'{bike}.json'), 'w'), indent=1, ensure_ascii=False)
    print('wrote', os.path.join(OUT, f'{bike}.json'), len(out['videos']), 'videos')

REJECTED = {
 'fz6': [
  dict(id='2TP9J6WMfyw', reason='"Yamaha FZ6 Stock Exhaust Sound" (link in MODELING-SHEET.md section 7): YouTube says "This video is unavailable"'),
  dict(id='wOCp8X3CynI', reason='Lumenatic RJ14 stock vs Akrapovic vs no dB-killer: media URL HTTP 403 (no bypass attempted)'),
  dict(id='gBkx79TdER0', reason='Lumenatic Akrapovic install + sound: media URL HTTP 403 (no bypass attempted)'),
  dict(id='KAfDijzPeSc', reason='onboard "POV pure sound top speed": uploader says the video is sped up (pitch/rpm invalid)'),
  dict(id='dfPWQ6xxaRc / dpleip7xOZI / d0rrBTt-6cg', reason='long onboard rides with unknown exhaust; not needed after Ayq75K48VTw (stock, onboard)'),
 ],
 'f900xr': [
  dict(id='AIWDsBkIpG8', reason='"BMW F 900 XR Original Silencer VS Akrapovic": YouTube says "This video is not available"'),
  dict(id='m87OPjxs9UE', reason='Akrapovic onboard with a non-standard dB-killer (larger aperture); skipped to stay within ~10 videos'),
  dict(id='iEk9TNYlEaM / TvO7W9LAfM4', reason='multi-exhaust compilations with emoji titles, likely music beds; not downloaded'),
 ]}

main()
