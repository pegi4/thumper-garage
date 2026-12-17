#!/usr/bin/env python3
"""Assemble research/sounds/yt/xr650r.json and xr650l.json (metadata + metrics only, no audio).

  xr_build_json.py <meta.jsonl from yt-dlp --dump-json> <seg_dir with xr650r.json / xr650l.json> <out_dir>

Annotations below (exhaust, mods, mic position, grades, notes) are hand-written from titles,
descriptions, auto-captions (read as text only) and the analysis plots (xr_plot.py).
Grades: A = clean calibration target (no speech/music, clipping < 0.1 %, unclamped crest, stable
firing f0, exhaust identified); B = usable with a stated caveat (AGC/limiter, some clipping, old
camera mic, A/B mapping not stated, wind); C = rpm / qualitative only.
Segments marked '(sweep)' are non-stationary: single-f0 metrics (rpm, harmonics, jitter, pulse)
are dropped, only the rpm track, level, band levels, crest and flags are kept.
"""
import json, sys

RAW = 'research/sounds/yt-raw'

BIKES = {
 'xr650r': dict(
  engine='Honda XR650R (RFVC 649 cc 4-stroke single, dry sump, twin exhaust ports -> 2-into-1 head pipe)',
  rpmAssumption='4-stroke single: one firing per 720 deg crank -> rpm = 120 * f_fire. Two exhaust ports share one firing, so they do not double the firing rate.',
  videos={
   '_tcog5tEbO8': dict(exhaust='stock silencer, uncorked (US insert removed + snorkel/restrictor out per title "UnCorked")', mods='uncorked (2000 model)',
       mic='handheld camera close to the rear / silencer outlet side (high level, stable distance)', grades=['A', 'B', 'B', 'B'],
       notes='Same bike, same day and same camera as ZkOG_EUUGZs (XR\'s Only slip-on): a clean stock-uncorked vs XR\'s Only A/B.'),
   'ZkOG_EUUGZs': dict(exhaust="XR's Only slip-on silencer", mods='uncorked (2000 model)',
       mic='handheld camera at the rear, same as _tcog5tEbO8', grades=['B', 'B', 'B'],
       notes='A/B partner of _tcog5tEbO8. Idle firing-period jitter reads higher here (half-order energy close to the harmonics, octave check weak); after 23 s the camera moves away (handling noise), not analysed.'),
   'MqazPrSxRjw': dict(exhaust='stock silencer on a custom exhaust manifold (head pipe)', mods='carb + air mods (description: "Stock engine. Carb + air mods.")',
       mic='phone/camera a few metres away (low level, about -26 dBFS at idle)', grades=['B', 'A', 'B', 'A', 'B', 'B', 'B'],
       notes='0-20 s are edited cuts of starting attempts. 38-46 s is choke fast idle. Idle level is low, so HF bands relative to the firing band read bright (mechanical noise and room). Best warm idle 99.5-107.5 s.'),
   'b2JBvojvcXU': dict(exhaust='presumably stock (2002 bike with about 20 h, original tyres/chain); US insert state not stated', mods='none stated',
       mic='phone/camera near the bike, moderate distance', grades=['B', 'A', 'B', 'B'],
       notes='0-37 s before start: handling / kick noise. Cold start at 37 s, choke fast idle then a long stable cold idle at about 1350 rpm: good cold-idle reference.'),
   'j-rxTEuFPAg': dict(exhaust='FMF PowerCore 4 full system (header + PowerCore 4 slip-on)', mods='not stated',
       mic='close to the silencer (channel "Motor Pure Sound RAW", no talking)', grades=['A', 'B', 'B'],
       notes='Very clean idle (half-order -25 dB, period jitter 2 %). Then 50 s of rapid free-rev blips to about 4900 rpm.'),
   'CfeqCxGgKKE': dict(exhaust='Akrapovic full system ("scarico completo akrapovic"), Dall\'Ara XR650R', mods="Dall'Ara-prepared bike (Italian XR tuner); details not stated",
       mic='camera near the rear, recording hot (about -10 dBFS RMS at idle)', grades=['B', 'B', 'C', 'C'],
       notes='Recording is level-limited: crest only 12 dB at idle and 2-4 % of samples near full scale on the two blips. Idle spectra usable; blips clipped.'),
   'l0DJ2hCdWs8': dict(exhaust='White Brothers E-Series silencer (description: emblem changed to Two Brothers)', mods='not stated',
       mic='phone close to the bike, hot level', grades=['B', 'C', 'C', 'C', 'C'],
       notes='Strong low-frequency handling/wind energy (LF flag) and 0.5-2 % near-full-scale samples. The idle at 26-55 s is the cleanest part.'),
   'WE5m6-e7BSA': dict(exhaust='stock vs FMF PowerCore 4 with spark arrestor (title/description); which block is which is not stated, assumed stock first', mods='not stated',
       mic='phone near the silencer; phone AGC/limiter (RMS about -9 dBFS, crest 9-12 dB)', grades=['B', 'B', 'B', 'C'],
       notes='Two engine blocks: 47-75 s (A) and 111-145 s (B), talking between them. Block B is darker (less energy above 500 Hz). Limiter flattens transients, so do not use crest/pulse shape.'),
   '3y-jHLyUpNo': dict(exhaust='uncorked XR650R + UNI filter: stock muffler tip, HRC tip, FMF Q4, FMF Q4 + PowerBomb header (description order)', mods='uncorked, UNI filter',
       mic='camera at the rear, same placement throughout', grades=['B', 'B', 'B', 'B', 'C', 'B', 'B', 'B'],
       notes='Parts are hard cuts without titles in the audio; mapping part 1-4 -> stock tip / HRC tip / Q4 / Q4+PowerBomb is the description order and is NOT verified. Part 1 is the brightest (HF +8..+11 dB re firing), part 4 the darkest. 75-85 s and 89-97 s look like recap clips. Otherwise clean (clipping ~0, idle jitter 3.3-3.5 %).'),
   'GgErXaK3gzc': dict(exhaust='stock exhaust (title)', mods='not stated',
       mic='camera at the roadside/yard while the bike revs and rides around (level varies 35 dB)', grades=['C', 'C', 'B', 'B', 'C'],
       notes='Loud passages clip (2-5.5 % near full scale). 46-58 s high-rpm passages usable. Idle at the end is far away and noisy.'),
   'ioVuzwkp48Q': dict(exhaust='stock silencer, uncorked (title)', mods='uncorked 2002',
       mic='onboard camera (on bike or rider); strong limiter (level stays within -5..0 dB)', grades=['B', 'B', 'B', 'C', 'C'],
       notes='Onboard acceleration video. Limiter: crest only about 11 dB and band levels squashed; use for rpm track (gear pulls up to about 7000 rpm, 6800 rpm hold at 73-79 s) and coarse spectral balance only. The "speech" flag here is engine harmonics, no talking heard in the captions.'),
   'B-ubVS5ESBU': dict(exhaust='stock silencer, fully uncorked', mods="XR's Only cam, 11:1 piston, jetting, UNI filter, fully uncorked (description)",
       mic='camera at the roadside, distant, wind on the mic; audio band-limited to about 4 kHz (2009 upload)', grades=['C', 'C'],
       notes='WOT ride-by in 5th: about 6700-7000 rpm on approach, Doppler drop to about 4600 apparent after the pass. Use for rpm only.'),
  },
  extraRefs=[dict(videoId='VAPFgkHJWzg', file=RAW + '/xr650l/VAPFgkHJWzg.m4a',
                  note='The "Exhaust" compilation (stored under xr650l) has an "XR650R Stock" chapter at 353-376 s and an Akrapovic chapter at 376-409 s; the XR650R stock chapter is byte-for-byte the same audio as its "XR650L Stock" chapter (identical metrics), so the compiler reused one clip. See xr650l.json.')]),
 'xr650l': dict(
  engine='Honda XR650L (RFVC 644 cc 4-stroke single, dry sump, twin exhaust ports -> 2-into-1)',
  rpmAssumption='4-stroke single: rpm = 120 * f_fire.',
  videos={
   'MHDtdxqfHkw': dict(exhaust='stock', mods='none stated', mic='camera at the roadside for three drive-bys, then near the idling bike', grades=['B', 'B', 'B'],
       notes='Drive-bys at about 4500-5000 rpm with Doppler. Idle about 1150 rpm, but the half-order check is weak (period jitter reads 12 %).'),
   'HpA2FWnLTFE': dict(exhaust='stock (2006)', mods='none stated', mic='2009 camera close to the bike; weak low end (HF bands read +11..+19 dB re firing)', grades=['B', 'B', 'B'],
       notes='Stable warm idle 27-51 s (jitter 4.4 %, energy jitter 12 %). Spectral tilt is the camera, not the bike.'),
   'xT-QeX5lLBM': dict(exhaust='stock muffler (2020)', mods='none stated', mic='phone near the rear', grades=['A', 'A', 'B'],
       notes='Cold start at 15 s, then 35 s of steady idle about 1700 rpm: best clean stock-XR650L idle in the set (half-order -18..-20 dB, jitter 1.8-2.3 %). Blips at the end.'),
   'QlwK8Xgq-84': dict(exhaust='stock muffler with baffle IN (1-18 s) and baffle OUT (59-71 s) (narration)', mods='rejetted (narration: did the jets so it would not run lean)',
       mic='phone close to the outlet', grades=['C', 'B'],
       notes='Auto-captions label 1-19 s as "[Music]" (could be the engine, could be a music bed); off-comb tonal flag is neutral there, but treat baffle-IN as C. 19-59 s and 71-89 s are talking, rejected. Owner says baffle-out still pops on decel.'),
   'bbxQ4EIdm38': dict(exhaust='stock muffler (59-86 s) vs Yoshimura RS-2 slip-on (121-154 s)', mods='RS-2 state also has DynoJet stage 1 (160 main, 3rd clip, 2.25 turns), snorkel out, Twin Air foam filter; stock state jetting not stated',
       mic='camera at the rear next to a dB meter, same placement for both states', grades=['A', 'A', 'A', 'A', 'B', 'B'],
       notes='Best XR650L A/B: same camera and placement. 92-111 s install montage has music (excluded); everything else outside the two engine blocks is talking. RS-2 idle carries +6..+8 dB more 60-500 Hz relative to the firing band ("raspy grumble").'),
   'cqNEOoqPBOw': dict(exhaust="XR's Only stainless silencer, quiet-core insert in and out (order not stated)", mods='not stated',
       mic='2009 digital camera near the rear; audio band-limited to about 4 kHz', grades=['C', 'C', 'B', 'B'],
       notes='Two blocks (5-42 s, 44-86 s) = the two core states; which one has the core in is not stated. Block 1 tracks poorly (half-order energy close to harmonics).'),
   'i5UJRS7e_Ok': dict(exhaust='SuperTrapp IDS2 (disc count not stated)', mods='not stated (2008 bike)',
       mic='camera at the roadside for the fly-by, then near the bike', grades=['A', 'B', 'B', 'B', 'A'],
       notes='Clean WOT fly-by at about 6000 rpm (jitter 2.5 %, half-order -21 dB). 14-34 s acceleration runs through gears. 38-50 s is a held rev (about 2900 rpm), not idle.'),
   'MCF5o5VCPpU': dict(exhaust='not stated (no mods listed; presumed stock)', mods='none stated',
       mic='rider POV action camera (Insta360 Ace Pro 2), no music, no talking (description)', grades=['A'] * 9 + ['B', 'B'],
       notes='14.9 min of clean POV road riding at dusk: steady cruise from about 3200 to 5700 rpm, gear pulls. No clipping, no limiter (level -22..-30 dBFS). Best onboard reference; includes natural wind.'),
   'AdTdjOHckcw_223': dict(exhaust='DG slip-on (narration: "one of the cheapest" DG pipe; ProCycle lists DG V2) on a 2012 XR650L', mods='smog kit removed, performance air filter (description)',
       mic='separate audio recorder velcroed under the seat on the battery box, gain set low (narration)', grades=['B', 'C', 'C', 'C', 'C'],
       notes='File = video 223-356 s ("Sound test ride"). Times below are video times. Narrator says "enjoy the music" before the ride, but no music is detectable (off-comb tonal flag at the floor); he means the exhaust. Recorder still clips on throttle (3-8 % near full scale).'),
   'AdTdjOHckcw_441': dict(exhaust='stock muffler (video 441-605 s), then comparison blocks: Big Gun (recorded on his previous XR650L), FMF Q4, DG, stock (order of blocks 2-4 not stated)', mods='as above',
       mic='same under-seat recorder', grades=['A', 'B', 'B', 'C', 'C', 'B'],
       notes='File = video 441-782 s. Narration 441-518 s over the stock ride is rejected. The stock muffler ride 524-605 s is clean (no clipping); narrator: "I hear more wind noise than engine noise".'),
   'b32YbLF-JFs': dict(exhaust='before: stock; after: Lexx MXe slip-on', mods='after: Dynojet jet kit, Twin Air foam filter, smog-delete plates (2023 XR650L)',
       mic='on-bike / rider camera on trail; audio normalised close to full scale (limiter)', grades=['B', 'B', 'B', 'B', 'B', 'B'],
       notes='Before = 17-81 s, after = 93-376 s (cut at 81-93 s). Low-rpm trail riding (mostly 1700-3500 rpm). The limiter makes absolute level and crest unusable; spectral balance and rpm are usable.'),
   'ebk3wwBly68_282': dict(exhaust='FMF Q4 slip-on (spark arrestor)', mods='airbox modified, carb rejetted (description) - 2022 XR650L',
       mic='camera on a tripod for ride-bys and idle, then onboard', grades=['B', 'B', 'B', 'A', 'A', 'B'],
       notes='File = video 282-678 s ("Sounds" chapter). Times below are video times. Ride-bys with natural Doppler, idle at the camera, then onboard riding.'),
   'VAPFgkHJWzg': dict(exhaust='compilation of 17 exhaust clips (see condition per segment)', mods='unknown per clip',
       mic='mixed: clips taken from other videos, each loudness-normalised to near full scale', grades=['C'] * 17,
       notes='Re-upload compilation ("Exhaust" channel, affiliate links). Every chapter is normalised and 2-8 % of samples sit near full scale, so absolute level and crest are meaningless; different bikes and mics per clip. The "XR650L Stock" and "XR650R Stock" chapters are the same audio. Use for rough tone colour per brand only.'),
  },
  extraRefs=[]),
}
SECTION_START = {'AdTdjOHckcw_223': 223.0, 'AdTdjOHckcw_441': 441.0, 'ebk3wwBly68_282': 282.0}
KEEP_SWEEP = ['t0', 't1', 'condition', 'rpmTrack', 'levelDbfs', 'bandsReFiring_dB', 'centroidHz', 'crestFactor_dB',
              'clipOver095Pct', 'scanFlags']


def main():
    meta = {}
    for line in open(sys.argv[1]):
        d = json.loads(line); meta[d['id']] = d
    seg_dir, out_dir = sys.argv[2], sys.argv[3]
    for bike, B in BIKES.items():
        segres = json.load(open(f'{seg_dir}/{bike}.json'))
        vids = []
        for key, ann in B['videos'].items():
            vid = key.split('_')[0] if key in SECTION_START else key
            if key in SECTION_START: vid = key[:11]
            m = meta[vid]; off = SECTION_START.get(key, 0.0)
            ext = {'AdTdjOHckcw_223': 'webm', 'AdTdjOHckcw_441': 'webm', 'ebk3wwBly68_282': 'm4a'}.get(key)
            segs = []
            for i, r in enumerate(segres[key]):
                sweep = '(sweep)' in r['condition']
                if sweep:
                    s = {k: r[k] for k in KEEP_SWEEP if k in r}
                else:
                    s = {k: v for k, v in r.items() if k not in ('f0HintHz',)}
                s['t0'] = round(r['t0'] + off, 2); s['t1'] = round(r['t1'] + off, 2)
                if off: s['fileT0'] = r['t0']; s['fileT1'] = r['t1']
                s['quality'] = ann['grades'][i]
                segs.append(s)
            chapters = [dict(t0=c['start_time'], t1=c['end_time'], title=c['title']) for c in (m.get('chapters') or [])]
            v = dict(videoId=vid, url=f'https://www.youtube.com/watch?v={vid}', title=m['title'], channel=m.get('channel'),
                     uploadDate=m.get('upload_date'), durationS=m.get('duration'),
                     downloaded=(f'audio section {off:.0f}-{off + max(r["t1"] for r in segres[key]):.0f} s (yt-dlp --download-sections)' if off else 'audio only, whole video'),
                     localFile=f'{RAW}/{bike}/{key}.{ext}' if ext else None,
                     exhaust=ann['exhaust'], mods=ann['mods'], micPosition=ann['mic'], notes=ann['notes'],
                     chapters=chapters or None, segments=segs)
            if not ext:
                import glob, os
                g = glob.glob(f'/home/pegi4/Documents/motors3d/{RAW}/{bike}/{vid}.*')
                v['localFile'] = f'{RAW}/{bike}/' + os.path.basename(g[0]) if g else None
            vids.append(v)
        doc = dict(bike=bike, engine=B['engine'], rpmAssumption=B['rpmAssumption'],
                   generated='2026-12-17', purpose='Local calibration targets only. Audio stays in research/sounds/yt-raw/ (gitignored), never committed or shipped.',
                   method=dict(
                       download='yt-dlp audio-only (opus/webm or AAC/m4a, no re-encode), --sleep-requests 1 --sleep-interval 2, no cookies/login',
                       scan='research/sounds/scripts/yt/xr_single_analyse.py scan (frozen copy of yt_single_analyse.py, two-pass): 0.7 s windows, 0.1 s hop (0.2 s for files > 150 s), firing f0 via whitened harmonic comb on the spectrum + >150 Hz envelope spectrum, Viterbi path, f range 7-75 Hz',
                       segments='research/sounds/scripts/yt/xr_seg.py -> seg_metrics(): f0 refined +-4 % around the median of the scanned track; bandsReFiring_dB = band power re power on firing harmonics 1-4 (+-0.25 f0); harmonics1to12_dB re strongest; halfOrderRatio_dB = (k-1/2) f0 vs k f0 lines (> -3 dB means the true firing rate may be f0/2); crestFactor_dB = peak/RMS of the raw segment; period jitter from per-firing markers (HF envelope or low-passed waveform); firingEnergyJitter = per-firing RMS spread (HF >150 Hz, LF <500 Hz); hfPulse = mean HF envelope over one cycle; clipOver095Pct = share of samples >= 0.95 FS; scanFlags = medians of speech (pitch glide, syllabic 2.5-7 Hz modulation), off-comb tonal (music/whine), LF wind proxies',
                       plots='research/sounds/scripts/yt/xr_plot.py (spectrogram + f0 + flags), used for picking segments; not stored',
                       caveats='All YouTube audio is lossy (Opus ~130 kb/s or AAC ~130 kb/s); decoded peaks above 0 dBFS are codec overshoot. Band levels depend on the mic (phones roll off below ~100 Hz). Loudness between videos is not comparable.'),
                   videos=vids, extraRefs=B['extraRefs'])
        json.dump(doc, open(f'{out_dir}/{bike}.json', 'w'), indent=1)
        print(bike, len(vids), 'videos', sum(len(v['segments']) for v in vids), 'segments')


if __name__ == '__main__':
    main()
