# An automated "ear" for the engine sound: Gemini and the alternatives (ai-listener-research, 2026-12-17)

**Question (from the user):** Gemini models are multimodal and can take audio, so would Google's Gemini help us recognise
the engine voices and judge and improve how real the sound is?

**Short answer:** Yes, but only in a narrow role. Use Gemini as a blind A/B critic: it hears our render next to a real
recording at the same rpm and says, in words, what gives the render away (rhythm, texture, ringing, clicks, "too
clean"). It is cheap (about 1–4 US cents per comparison), and the user needs only a Google AI Studio API key.

Do **not** use it to estimate pitch, rpm or levels, and do not treat its verdict as a number to optimise. The published
benchmarks show audio LLMs are unreliable at pitch and other low-level perception, biased by clip order, and sensitive to
prompt wording. Our DSP tools already measure those things exactly.

The best value per hour is a deterministic psychoacoustic metric set (loudness, sharpness, roughness, tonality, the same
metrics automotive NVH teams use) added to the existing calibration distance. Gemini comes second, as a hint generator
that we check against known-answer probes. An embedding metric (PANNs/CLAP + KAD) on the local GPU is an optional third.

Claude cannot hear audio here, but it can read spectrogram images, which is a useful zero-cost complement (§2).

All web facts below were read on 2026-12-17 unless another date is given. Prices are USD.

---

## 1. What we already have (so the listener must add something new)

- `tools/engine-lab.calibrate.mjs` + `.py` render each bike at the recording's rpm. They compute the distance
  D (firing harmonics, `cen60`, 5-band tilt, idle pulse-envelope cross-correlation, jitter, shimmer, noise ratio) against
  freely licensed proxy recordings (`CALIBRATION.md` §1–§2).
- Click score (A3), NaN/clip checks, order analysis (`scripts/orders_multicyl.py`) and exhaust-swap deltas.
- The rpm and pitch are known exactly in a render. In a recording they come from crank-synchronous analysis.
- **The gap:** nothing automated says *what a listener would notice*. Examples: "the decay of each pulse rings metallic",
  "the idle is too regular", "there is a hiss that does not follow the revs", "it sounds like a recording through a tube".
  Today only the user's ears do that. An external listener can fill that gap, and only that gap.

## 2. Can Claude listen? No, but it can look

- **This harness:** the Read tool accepts text, images (PNG/JPG…), PDFs and notebooks. It has no audio input. The
  Claude API's content blocks are text, image and document (PDF/text). There is no audio block, and third-party
  write-ups as of Nov 2026 agree that audio must be transcribed or converted first
  ([Typist, 2026-11-16](https://iamtypist.dev/blog/can-claude-transcribe-audio); open feature requests:
  [claudeissues #73566](https://claudeissues.com/issue/73566-feature-allow-claude-to-hear-and-process-audio)).
  So an external model is the only automated *ear*.
- **What Claude can do:** read a spectrogram picture. Feasibility check done in this task:
  `ffmpeg -lavfi showspectrumpic` (ffmpeg is installed) turned `audio-samples/physical/xr650l_xr650l-stock_rev.wav` into
  `build/ai-listener-research/spec_xr650l_rev.png`, and Claude read it.
  - Visible: the firing harmonics sweeping with the rev.
  - Visible: a broadband vertical transient at about 1.0 s.
  - Visible: several horizontal bands (about 1.75, 2.5 and 3.4 kHz) that stay put while the harmonics sweep. These are
    fixed resonances. They are physically plausible (pipe/shell modes), but whether their strength is right needs the
    same picture of a recording next to it.

  This costs nothing and catches visual signatures well: clicks are vertical lines, ringing is a fixed line, a missing
  band is a gap. It cannot judge how something *sounds*.

## 3. Gemini today (Dec 2026)

### 3.1 Models that take audio input

From the model list ([aistudio.google.com/docs/models](https://aistudio.google.com/docs/models); `ai.google.dev/gemini-api/docs/*`
now 301-redirects there):

| Model code | Status | Notes for us |
|---|---|---|
| `gemini-4-carbon` | current (gemini-4-argon routes here after 2026-12-15) | "Strongest reasoning model". Text/image/audio/video in, 1M context. No free tier. |
| `gemini-4-neon` | current | Mid tier, audio in, no free tier |
| `gemini-4-hydrogen` | current | Audio in, **has a free tier**. Used in Google's own audio examples. |
| `gemini-3.8-flash`, `gemini-3.6-flash` | stable | Cheaper; free tier |
| `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` | stable | Cheapest; weakest at fine audio (see §4) |
| `gemini-3.1-pro-preview` | listed, no status label | The model behind the strongest published degradation-perception result (§4) |
| `gemini-2.5-flash` / `-pro` | deprecated, route to 3.5-flash-lite / 3.8-flash | — |
| Live / Transcribe / TTS / Lyria models | — | Speech and real-time products, not what we need |

### 3.2 Audio input limits ([aistudio.google.com/docs/audio](https://aistudio.google.com/docs/audio))

- **Formats:** WAV, MP3, AIFF, AAC, OGG, FLAC, MPEG, M4A, L16, Opus, A-law, µ-law, WebM.
- **Tokens:** 32 per second of audio (1,920 per minute).
- **Length:** at most 9.5 h per prompt, any number of files.
- **Size:** inline requests up to 20 MB total. Larger or reused files go through the Files API: 2 GB per file, 20 GB per
  project, kept 48 h, deletable, and uploads cannot be downloaded again
  ([docs/files](https://aistudio.google.com/docs/files)).
- **Resolution: audio is downsampled to "16 Kbps" and multi-channel audio is merged into one channel.** In practice the
  model hears mono, band-limited audio. It cannot judge stereo, and should not be trusted on anything above about 8 kHz.
  Our tilt bands stop at 8 kHz, so this is acceptable.
- **Clipping:** `start_offset` / `end_offset` can clip a file, and only the clipped part is billed.
- **API shape:** the docs now use the Interactions API.
  - Request: `POST https://generativelanguage.googleapis.com/v1beta/interactions`, with headers
    `x-goog-api-key: $GEMINI_API_KEY` and `Api-Revision: 2026-05-20`.
  - Input items: `{"type":"audio","data":<base64>,"mime_type":"audio/flac"}` plus `{"type":"text",…}`.
  - Structured JSON output: `response_format: {type:'text', mime_type:'application/json', schema:{…}}`
    ([docs/structured-output](https://aistudio.google.com/docs/structured-output)).
  - Node 24 `fetch` is enough. No npm package is needed.

### 3.3 Price ([aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing))

Per 1M tokens, paid tier. No separate audio rate is listed for these models.

| Model | Input | Output (incl. thinking) | Free tier | Batch (in/out) |
|---|---|---|---|---|
| gemini-4-carbon | 4.00 | 20.00 | no | 2.00 / 10.00 |
| gemini-4-neon | 3.00 | 15.00 | no | 1.50 / 7.50 |
| gemini-4-hydrogen | 1.50 | 7.50 | yes | 0.75 / 3.75 |
| gemini-3.8-flash | 0.75 (1.50 from 2027-01-01) | 3.75 (7.50 from 2027) | yes | 0.375 / 1.875 |
| gemini-3.5-flash-lite | 0.30 (text/image/video/audio) | 2.50 | yes | 0.15 / 1.25 |

**Cost of one A/B comparison:**

- Input: two 8 s clips are 512 audio tokens. With the prompt, that is about 1.5k input tokens.
- Output: about 1.5–2k tokens with thinking.
- Hydrogen: about **$0.015** per call. Carbon: about **$0.04** per call.
- A full listening pass is about 100 calls: 6 bikes × 3 scenarios × 2 orders × 2 seeds, plus about 25 control probes.
  That is **$1.5 (Hydrogen) to $4 (Carbon)**, or $0 on the Hydrogen/3.8 Flash free tier.
- The free-tier rate limits for these models are not published on the rate-limits page
  ([docs/rate-limits](https://aistudio.google.com/docs/rate-limits)). Plan on a few requests per minute.

### 3.4 Privacy and terms ([aistudio.google.com/docs/terms](https://aistudio.google.com/docs/terms), effective 2026-03-23)

- **Free (unpaid) tier:** Google uses submitted content to improve its products and machine learning. Human reviewers
  may read, annotate and process inputs and outputs (after disconnecting them from the account and key).
- **Paid tier** (a Cloud project with billing): prompts and responses are **not** used to improve products. They are
  logged "for a limited period" only to detect abuse. No day count is given on the page.
- "You may use only Paid Services when making API Clients available to users in the EEA, Switzerland or the UK." Our tool
  is an internal developer script, not a client offered to users, so this clause does not bite. It does mean the key must
  never end up in the public app or in the GitHub Pages snapshot.
- You must be 18 or older.

## 4. What audio LLMs can and cannot hear: the evidence

| Ability we would want | Evidence | Verdict for us |
|---|---|---|
| General audio question answering | MMAU test: Gemini 3.1 Pro Preview 82.5 % (model card, via [benchmarklist.com](https://benchmarklist.com/benchmarks/mmau/), updated 2026-07-30). Qwen3.5-Omni-Plus 82.2 vs Gemini 3.1 Pro 81.1 ([Qwen3.5-Omni report](https://qwen.ai/blog?id=qwen3.5-omni)). Vendor blog ([Hume, 2026-11-13](https://www.hume.ai/blog/hume-audio-decision-benchmarks)): MMAU Qwen3.8-Omni-Flash 0.819, Gemini 4 Hydrogen 0.802, Gemini 3.8 Flash 0.788, gpt-audio-1.5 0.747. MMAR: **Gemini 4 Hydrogen 0.828 (best)**, Gemini 3.8 Flash 0.799, gpt-audio-1.5 0.654. | Gemini is at or near the top. These benchmarks are mostly semantic ("what is happening"), not fine acoustic judgement. |
| Holistic, harder audio | MMAU-Pro ([arXiv 2508.13992](https://arxiv.org/abs/2508.13992)): Gemini 2.5 Flash 59.2 % overall, Sound 51.9 %, Music 64.9 %. **Multi-audio (comparing clips) 21.2 %, random 25.2 %, humans 79.8 %.** The best model reached 37.4 %. | Older models were *at chance* when comparing two clips. Newer Pro-class models do much better (next row). We must measure this ourselves. |
| **Hearing degradations, pairwise** (closest to "which clip has the artefact") | MRMAD ([arXiv 2608.22236](https://arxiv.org/abs/2608.22236v2), EMNLP Findings 2026, models collected before June 2026), pairwise degradation comparison (DSC, chance 50 %): **Gemini 3.1 Pro 90.8 %**, Gemini 3.5 Flash 78.1 %, Gemini 3 Flash 63.2 %, Gemini 3.1 Flash-Lite 52.5 %, best open model 60.7 %, gpt-audio-1.5 33.3 %. Human experts 99.1 %. The authors note that models under-use the clean reference clip and that subtle cues are lost before the language model. | **The main argument for Gemini.** Pro-class Gemini can hear "which of these two is degraded" well above chance. Flash-Lite cannot. Gemini clearly beats GPT here. |
| Pitch / rpm | PitchBench ([arXiv 2605.26176](https://arxiv.org/abs/2605.26176), rev. 2026-11-07): **Gemini 3.1 Pro: single-pitch ID 14.9 %, mean error 8.4 semitones, within 1 semitone 23.5 %.** Gemini 3 Flash is worse. Qwen-3.5-Omni-Plus is far better (91.6 %, 1.27 semitones). A plain YIN DSP baseline beats every model. Higher/lower comparison: Gemini 3.1 Pro 71 %. Scores move a lot with prompt wording (coefficient of variation 63–86 %). | **Never ask Gemini for rpm or pitch.** We measure them exactly. At most ask "is clip 2 higher or lower", and even that is weak. |
| Loudness, timbre, tempo (psychophysics) | SonicBench ([arXiv 2601.11039](https://arxiv.org/abs/2601.11039), 2026-01): Gemini 2.5 Flash 0.67 overall (pitch 0.77, loudness 0.63, timbre 0.62, tempo 0.59). Most models are near chance on comparisons. Linear probes on the frozen audio encoders beat the end-to-end models, so "the bottleneck lies in alignment and decoding". AV-Odyssey DeafTest: no model above 65 % on loudness or 60 % on pitch comparison. | Low-level judgements are unreliable. Normalise loudness before sending so level cannot be the tell. |
| Real vs synthetic | No benchmark tests LLMs on synthesised *engine* sound. Environmental-sound deepfake work (EnvSDD, [arXiv 2505.19203](https://arxiv.org/abs/2505.19203); ESDD 2026 challenge) uses trained detectors (BEATs), not chat LLMs. | Unknown. It must be measured with our own controls (§6.2). |
| Clicks / transients | No click-specific LLM benchmark was found. MRMAD covers packet loss (dropouts), on which strong models do relatively well. | Measure it ourselves: inject clicks of known size and position as probes. Our A3 click score is the ground truth. |
| LLM as a pairwise judge | AudioJudge ([arXiv 2507.12705](https://arxiv.org/abs/2507.12705)): pairwise judging is more reliable than pointwise scoring. Gemini 2.5 Flash prefers the first slot on some tasks, and the bias grows as the difference shrinks. Position bias was found in *every* model tested ([arXiv 2510.00628](https://arxiv.org/abs/2510.00628)), and running both orders reduces it. | Always run both orders and several repeats, and report agreement. |

**Bottom line from the evidence:**

- Gemini (Pro/Carbon or Hydrogen class, not Flash-Lite) is good at hearing *that* and *where* two clips differ in quality
  and texture, and it can describe the difference in words.
- It is bad at absolute pitch, and weak at loudness and fine timbre judgements.
- It is order-biased, prompt-sensitive and non-deterministic.
- Treat it as a reviewer whose reliability we measure on known answers before trusting it.

## 5. Alternatives

### 5.1 Other audio LLMs

| Option | Access / cost | Evidence | For us |
|---|---|---|---|
| OpenAI GPT-6.3 Astra (the only Responses-API model with audio understanding) | Audio in $8/M tokens, about 1,200 billed tokens per minute (about $0.01/min). Up to 20 min per recording. No free tier ([audio guide](https://developers.openai.com/api/docs/guides/audio-understanding.md), [pricing](https://developers.openai.com/api/docs/pricing)). | No published fine-acoustic results found. Its predecessor gpt-audio-1.5 was below chance on MRMAD pairwise and 0.65 on MMAR. | Not first choice. A possible second opinion later. |
| gpt-audio / gpt-realtime | Audio in $32/M (gpt-audio-mini $10/M) | As above | No |
| Qwen3.5-Omni-Plus (Alibaba Model Studio API) | About $11/M audio in (third-party figure, [developersdigest](https://www.developersdigest.tech/models/qwen3-5-omni-plus)). Data goes to Alibaba Cloud (Singapore region for international users). | Best pitch hearing of any LLM (PitchBench 91.6 %). MMAU 82.2. | Its strength (pitch) is what we already measure exactly. Optional cross-check only. |
| Qwen3-Omni-30B-A3B (Instruct / Captioner, Apache 2.0) | Local | Strong open model. The Captioner gives detailed audio descriptions of clips ≤30 s ([HF](https://huggingface.co/Qwen/Qwen3-Omni-30B-A3B-Captioner)). | **Does not fit the machine.** BF16 is about 60 GB, 4-bit is about 17 GB, against 8 GB VRAM. CPU offload would break the 2–8 GB job memory caps. |
| Qwen2.5-Omni-3B / 7B, Kimi-Audio-7B, Step-Audio-2-mini (8B), Audio Flamingo 3/Next (7B, non-commercial licence) | Local | 3B fits 8 GB only at 4-bit (official BF16 needs 16–18 GB+, [HF](https://huggingface.co/Qwen/Qwen2.5-Omni-3B)). On MMAU-Pro multi-audio, Qwen2.5-Omni-3B scored 11.4 %, 7B 24.3 %, Kimi-Audio 17.2 %, all at or below chance. The best open model on MRMAD pairwise was 60.7 %. | **Not worth it.** What fits on an RTX 2080 SUPER cannot compare two clips. |

### 5.2 Objective, non-LLM metrics

| Metric | What it is | Fit for engine realism |
|---|---|---|
| **Psychoacoustic sound-quality metrics** (MoSQITo: ISO 532-1 loudness, DIN 45692 sharpness, roughness Daniel–Weber and ECMA-418-2, tone-to-noise ratio and prominence ratio per ECMA-418-1, [docs](https://mosqito.readthedocs.io/en/latest/source/reference/mosqito.sq_metrics.html), [GitHub](https://github.com/Eomys/MoSQITo)) | Standard metrics used in automotive and e-motor NVH sound-quality work. Pure numpy/scipy, small install. | **High.** Sharpness tracks our 0.5–4 kHz brightness problem (§7–§8). Roughness tracks firing-pulse modulation, the "thump vs buzz" character. Tonality catches fixed ringing lines like those in §2. Zwicker roughness has been proposed as a sensitive similarity metric for synthesised vehicle pass-bys ([York, Internoise 2017](https://eprints.whiterose.ac.uk/126347/1/Internoise2017_V2.0_Yang_Fu_DTM.pdf)). Deterministic, so it can go straight into D. |
| **FAD** (Fréchet Audio Distance) with VGGish / PANNs / CLAP / EnCodec / MERT embeddings ([fadtk](https://github.com/microsoft/fadtk), [arXiv 2311.01616](https://arxiv.org/abs/2311.01616)) | Distance between embedding distributions | **Low–medium.** It needs many samples (biased at small N), and the embedding choice changes the result. For environmental audio, music CLAP correlates poorly with humans and VGGish below 0.1, while PANNs (WaveGram-LogMel) does better ([arXiv 2403.17508](https://arxiv.org/abs/2403.17508)). CLAP is tolerant of mild pitch and tempo change and of noise ([arXiv 2602.23958](https://arxiv.org/abs/2602.23958)), which are exactly the fine differences we care about. |
| **KAD** (Kernel Audio Distance, MMD, [arXiv 2502.15602](https://arxiv.org/abs/2502.15602), [kadtk](https://github.com/YoonjinXD/kadtk)) | Distribution-free, unbiased, converges at small N | **Medium.** Better than FAD for our small sets. Use it on many 1 s windows per clip, with a PANNs or BEATs embedding. It says "how far", not "what". |
| Meta Audiobox Aesthetics ([arXiv 2502.05139](https://arxiv.org/abs/2502.05139)) | Predicts production quality, complexity, enjoyment and usefulness | **Low.** It measures production polish, not realism, and has known biases ([Cyanite review](https://cyanite.ai/blog/meta-audiobox-aesthetics-review/)). |
| Real-vs-fake detectors (EnvSDD BEATs detector) | Trained classifier | Would need training data of *our* synth, and would learn our synth's fingerprint rather than realism. Not now. |

### 5.3 How engine-sound teams judge realism

- **Automotive (active sound design, NVH):** order analysis plus the psychoacoustic metrics above, then **jury listening
  tests** rating realism or naturalness. An example is an engine re-synthesis study whose listening test rated realism
  for combustion cars ([Acta Acustica 2023](https://acta-acustica.edpsciences.org/10.1051/aacus/2023031)).
  The protocol is usually MUSHRA-like: a hidden reference and an anchor, with listeners excluded if they rate the hidden
  reference below about 85 ([arXiv 2209.00130](https://arxiv.org/abs/2209.00130)).
- **Racing games** (Gran Turismo, Forza, Project CARS): judged by expert ears against the team's own recordings of the
  real car. Granular or loop playback is driven by rpm, throttle and load, and they do authenticity checks with players
  ([designingsound.org on Forza 5 / Project CARS / REV](https://designingsound.org/2014/08/11/vehicle-engine-design-project-cars-forza-motorsport-5-and-rev/),
  [GT7 GDC 2024](https://gdcvault.com/play/1034189/-Gran-Turismo-7-Sound),
  [GTPlanet 2026-09-25](https://www.gtplanet.net/polyphony-digital-explains-how-gran-turismo-7-engine-sounds-work-reveals-lotus-evora-and-amg-one-20260925/)).
  No team publicly reports using an LLM or FAD as its realism gate.
- **Consequence for us:** the reference stays the user's blind A/B. A small blind MUSHRA/ABX page in the style of
  `tools/shift-ab.html` (render vs recording, order hidden) would make the user's judgements comparable over time. That
  is the instrument the AI listener should be validated against.

## 6. Recommendation

### 6.1 Priority order

1. **Psychoacoustic metrics in the calibration (free, deterministic, no key).** Add loudness N5 and N(t), sharpness,
   roughness and tonality (TNR/PR, with the frequencies of the prominent tones) to `engine-lab.calibrate.py`, as new
   D terms and a per-bike table. Use a separate small venv (for example `.sq-venv`, with numpy, scipy and mosqito). The
   existing `.asset-venv` belongs to the DR650SE asset workflow and is on Python 3.14 with numpy and scipy only.
   **Status (2026-12-18): built** as a separate toolchain. It lives in `research/sounds/scripts/psy/` with the venv
   `tools/.psy-venv`. Results are in `research/sounds/PSY-METRICS.md` and `research/sounds/yt/analysis/psy-gap.json`.
   The metrics are not yet D terms in `engine-lab.calibrate.*`.
2. **Gemini blind A/B listener (`tools/ai-listen.mjs`, needs a key, about $2–4 per full pass).** It writes down what a
   listener notices. We validate it on known-answer probes every run, and use it as a hint generator and a trend line,
   never as the objective to minimise. If we optimise the synth to fool Gemini, it will learn Gemini's blind spots, not
   realism.
3. **Optional local embedding metric (GPU).** PANNs-CNN14 or BEATs embeddings plus KAD and per-pair cosine distance on 1 s
   windows, in its own venv with CUDA PyTorch. Wheels exist for Python 3.14 and Turing sm_75 under CUDA 13.x, and the
   installed driver 595 supports it ([PyTorch notice](https://dev-discuss.pytorch.org/t/notice-cuda-12-6-wheels-will-no-longer-be-published-from-pytorch-2-15-drops-maxwell-pascal-volta/3432)).
   That is about 3–4 GB of disk. Run it via `tools/heavy.sh` / `systemd-run -p MemoryMax=2G` with 8 s clips. It gives
   one "how far from real" number per bike. Worth it only after steps 1–2.
4. **Spectrogram review by Claude (free, now):** have the render tools also export `showspectrumpic` PNGs of render and
   recording side by side at the same rpm. Claude can then point at clicks, fixed ringing lines and missing bands.
5. **Not recommended:**
   - local audio LLMs on 8 GB (the ones that fit are at chance on clip comparison);
   - OpenAI audio models as the main listener (no evidence of fine-acoustic skill, and gpt-audio-1.5 was below chance on
     pairwise degradation);
   - FAD with music CLAP;
   - asking any LLM for rpm, pitch or dB.

### 6.2 How `tools/ai-listen.mjs` would work (design; built 2026-12-18, see §10 for usage and what the controls showed)

**Inputs.** Reuse the calibration pairing (`engine-lab.calibrate.mjs` already renders at the recording's rpm, listener
and recorder high-pass):

- Recording segment from `analysis/*` / `segments.txt`, cut to a steady 8 s window.
- Render at the same rpm, scenario, listener and high-pass, cut to the same 8 s.
- Both go through the same chain in Node/ffmpeg: mono, the same high-pass, **loudness-matched** (same LUFS, so level is
  never the tell), resampled to 16 kHz FLAC (we control the resampling instead of Google), 20 ms fade in and out.
  Inline base64. A pair is about 150–200 KB, far below the 20 MB limit (checked: 10 s of 16 kHz mono FLAC = 77 KB).

**Prompt (blind).** "Two short clips of a motorcycle engine. Ignore background ambience, wind, birds and recording
quality, and judge only the engine and exhaust." Then a fixed set of questions, answered in a JSON schema:

- `more_real`: 1, 2 or `unsure`, plus `confidence` 0–1.
- `tells`: a list of `{clip, dimension, time_s, description, severity 1–3}`. `dimension` comes from an enum:
  firing_rhythm, idle_irregularity, pulse_attack, low_thump, mid_bark, high_hiss, mechanical_clatter, metallic_ringing,
  resonance_not_tracking_rpm, noise_texture, click_or_pop, buzz_or_aliasing, rev_response, decay_after_closing.
- `describe_1`, `describe_2`: free-text character of each clip in about 30 words.
- `same_engine_type`: yes or no, and why. This asks "does it sound like a big single", not a cylinder count.

**Trials.** Each pair runs in **both orders** × 2 repeats. Report the majority answer and the agreement rate. Keep the
model's raw text.

**Controls in every run** (known answers, so the listener's reliability is measured, not assumed):

- real vs another segment of the same real recording: expect `unsure`;
- render vs itself: no tells expected;
- render vs the same render with 3 injected clicks at known times and sizes: should find them, with times;
- render vs the render with a 2 kHz resonance added or removed: tests whether it hears ringing;
- render vs the render pitch-shifted by ±1 semitone: records how weak pitch hearing is, and documents that we do not use
  it.

The run reports the hit rate per control type. A tell type whose control fails in that run is shown greyed out
("listener not reliable on this").

**Outputs.**

- `build/ai-listen/<label>/<bike>_<scen>.json`, with raw responses, model, revision and token usage.
- A summary table: fool rate per bike, scenario and exhaust; the most frequent tells with their times; and the control
  hit rates.
- Times are checked against our own click score and spectrogram (§2) before anyone acts on a tell.

**Model choice.**

- Run the controls once on `gemini-4-hydrogen` (free or cheap), on `gemini-4-carbon`, and on `gemini-3.1-pro-preview`
  while it is still served. Keep the one with the best control hit rate.
- MRMAD suggests Pro-class models are much better at this than Flash; Flash-Lite is not worth trying.
- Use the batch API (half price) for full passes. Set `--model`, `--max-calls`, `--dry-run` (builds and prints the
  payloads, sends nothing) and `--budget-usd` guards.

**Key handling.**

- Read the key from `GEMINI_API_KEY` or a gitignored `~/.config/thumper/gemini.key`. Never put it in `src/`, the browser
  build, or `publish-public.sh` output.
- The script runs in Node only, under the normal `systemd-run` memory cap. It needs no Chrome and no GPU.

### 6.3 What it can and cannot judge reliably

| Can (verified by controls in each run) | Cannot / do not ask |
|---|---|
| Which of two clips has an artefact (pairwise degradation: about 80–90 % for Pro-class models in MRMAD) | rpm, firing frequency, semitones (PitchBench: about 8 semitones mean error) |
| Rough time of clicks, pops and dropouts | Absolute levels, dB differences, loudness order (near chance in DeafTest/SonicBench), so loudness is normalised before sending |
| A verbal description of texture ("rattly", "ringing", "hollow", "too smooth or regular") | Anything above about 8 kHz, and stereo (input is mono and downsampled) |
| A real-vs-render preference as a *trend* over many trials | A single verdict on a single call (order bias, prompt sensitivity, non-determinism) |
| "Does this sound like a big air-cooled single / a 2-stroke moped / an inline four" | Fine exhaust-to-exhaust differences that are smaller than the proxy error (a 250 cc proxy vs a 650 cc model, `CALIBRATION.md` §2) |

## 7. Privacy and licensing: what may be sent

- **Only audio clips and the fixed prompt text are sent.** No user data, names, paths, repository content or personal
  information. Clips are our own renders and the freely licensed recordings already in the repo.
- **Free tier:** Google may train on the clips and humans may listen to them. Send only our renders and **CC0, public
  domain, CC BY and CC BY-SA** recordings. Those licences allow redistribution; for CC BY, keep the attribution in the
  request metadata and log.
- **Exclude on the free tier:**
  - the 5 **BBC RemArc** files (licence: "personal, educational or research use only … do not redistribute");
  - the **CC BY-NC** recordings: 3 in the friends' set and 6 in the Tomos set.

  Handing these to a provider that reuses them commercially is outside the licence. On the **paid tier** (no reuse of
  data) analysing NC files is ordinary research use, but BBC files should still stay local. The script should read the
  licence field from `RECORDINGS*.json` and refuse disallowed files unless `--paid-tier` is set, and it should never send
  BBC files.
- Counts from the repo indexes: `RECORDINGS.json` 28 entries (16 CC0, 5 BBC RemArc, 3 CC BY 4.0, 2 CC BY 3.0, 2 public
  domain). `RECORDINGS-FRIENDS.json` 36 entries (27 CC0, 3 CC BY-NC, the rest CC BY or BY-SA). `research/tomos/sounds/
  RECORDINGS.json` 49 entries (6 NC).

## 8. What the user must provide

1. **A Gemini API key** from Google AI Studio (aistudio.google.com, "Get API key"). Put it in the `GEMINI_API_KEY`
   environment variable or a gitignored key file, never in a message or a commit. The user must be 18 or older, per the
   terms.
2. **A choice:**
   - **Free tier:** $0, but Google may train on the clips and human reviewers may hear them. Only the CC0/BY/BY-SA subset
     and renders are sent.
   - **Paid tier:** a billing account on the key's Cloud project; about $2–4 per full listening pass on Carbon, under
     $1.5 on Hydrogen; no training on the data. Recommended if NC recordings should be included, or simply to avoid human
     review.
3. **Optionally, 10–15 minutes of blind listening** on the same pairs (a small A/B page), so we can check whether
   Gemini's tells agree with the user's ears before we rely on them.

## 9. Feasibility checks done in this task (no installs, no paid calls)

- No audio-ML stack is installed: no torch, CLAP, PANNs or Gemini SDK. `.asset-venv` has numpy 2.5.5 and scipy 1.18.1 on
  Python 3.14. ffmpeg and sox are present. GPU: RTX 2080 SUPER 8 GB, driver 595.112.07. Node v24.22.3 (has `fetch`).
  No Gemini key is present in the environment.
- 10 s of a render converted to 16 kHz mono FLAC = 77 KB (`build/ai-listener-research/probe16k.flac`), so inline pairs
  are tiny.
- Spectrogram-to-Claude path works (`build/ai-listener-research/spec_xr650l_rev.png`, §2).

## 10. Usage: `tools/ai-listen.mjs` (§usage, built 2026-12-18)

**Status:** built and smoke-tested through OpenRouter. **The listener did not pass its own known-answer controls.** On
every model tried it almost never says "same" for two identical clips. It does not hear injected 2 ms clicks. It mostly
prefers whichever clip comes first, or invents a difference.

The only defect any model found in both orders was a strong narrow resonance: +20 dB, Q 30, at 2 kHz. Carbon, with
both clips in one file, found it in 3 of 4 repeat pairs. So the default is **provisional**. Read every verdict as an
unverified hint and check it against `--spectrogram` and our own metrics (§10.6).

### 10.1 Requirements and money guards

- Node 20+ (built-in `fetch`) and `ffmpeg`. No npm packages, no Python, no GPU. Memory is small: clips are at most
  8 s at 16 kHz.
- Key: `~/.config/thumper-garage/openrouter.key` (chmod 600). It is read inside the process only and sent in the
  `Authorization` header. It is never printed, logged, written to a file or put on a command line.
- Endpoint: `https://openrouter.ai/api/v1/chat/completions`. Audio goes in as `input_audio` (WAV, base64). The answer
  uses `response_format: json_schema` (strict), `max_tokens` 3000 (Gemini reasons first), and `usage.include`.
- **Ledger:** `build/ai-listen/ledger.jsonl`.
  - Before each call, a `pending` line reserves the call's worst case: (prompt + audio tokens) × price +
    `max_tokens` × output price, +20 %.
  - After the call, a `done` / `error` line records `usage.cost`.
  - A call killed in flight keeps its worst-case reservation. The ledger can over-count, never under-count.
- **Refusals:**
  - Before the first call, the run refuses if its estimate exceeds `--budget` (default $1) or would push the ledger past
    the cap. `--partial` overrides this and runs until a guard stops it.
  - Before each call, the call is refused if this run's spent + in-flight + worst case would exceed `--budget`, or the
    ledger total + in-flight + worst case would exceed `capUSD`.
  - The cap is `capUSD` in `~/.config/thumper-garage/ai-budget.json`. The tool creates it with 6.0 if it is missing.
  - If only in-flight reservations block a call, the tool waits for them to settle first.
- Prices come from the public `https://openrouter.ai/api/v1/models` list (no key), cached for 24 h in
  `build/ai-listen/audio-models-cache.json` for providers advertising audio input.
  A small Gemini price table is available offline. The listener refuses models with missing or invalid prices.
- Measured cost per A/B call (two 8 s clips, about 1.7k prompt tokens incl. 480 audio tokens, 0.6–1.5k output tokens):

  | model | cost per call |
  |---|---|
  | gemini-3.8-flash | $0.004 |
  | gemini-4-hydrogen | $0.010 |
  | gemini-4-carbon | $0.014 |

### 10.2 Commands

```
node tools/ai-listen.mjs --list                               # the 38 matched operating points (idx_spec.json)
node tools/ai-listen.mjs --idx 21,13 --dry-run                # prepare clips, print planned calls + estimated cost
node tools/ai-listen.mjs --idx 21,13 --rerender               # re-render these points from the current src/ first
node tools/ai-listen.mjs --idx 21,13                          # listen (default model, layout, 2 repeats, base controls)
node tools/ai-listen.mjs --idx 21,13 --spectrogram --controls base   # PNGs only, no API calls
node tools/ai-listen.mjs --select-model [m1,m2,...]           # controls only, on 3 models by default; writes model-select.md
node tools/ai-listen.mjs --detect --control-src 05 --clip 5 --control-repeats 1 --model openai/gpt-6.3-astra --dry-run
node tools/ai-listen.mjs --pool build/ai-listen/runA,build/ai-listen/runB --run pooled   # offline re-analysis, no calls
node tools/ai-listen.mjs --reanalyse build/ai-listen/<run>    # rewrite one run's report with the current scoring code
```

**Direct detection.** With `--detect`, each comparison uses two copies of the same simulated engine.
The listener chooses unchanged, clicks in A or B, or ringing in A or B. It receives no defect times or frequencies.
One repeat presents each of the three conditions twice, reversing order. Only generated audio is sent.
The shared scorer counts the unmodified copy as the preferred one. Check the raw `difference` field for exact
classification because a correct side with the wrong defect still earns partial credit in the standard report.
Keep these runs separate from realism judgments when pooling. Add `--dry-run` to prepare clips without paid calls.

**Recording identification.** With `--identify`, exactly one clip is a recording and the model has to choose A or B.
This tests whether the listener can recognize the original after a reversal. It does not rate rider preference.
Use `--repeats 1` for one presentation per order, and a distinct `--run` name per model. The listener limits
starts to 20 per minute within each identification process. If a call fails, rerun with the original options,
a new run name and `--retry-from <original-run-name>`. Only failed orders from that run will be sent again.
Use `tools/ai-identify-report.mjs` to merge the successful answers. See [the December test](AI-IDENTIFICATION.md)
for the exact clips, method and results.

**Pairs.**

- `--idx` takes indices or key prefixes from `research/sounds/scripts/yt/idx/idx_spec.json`, for example `21`,
  `21_dr650se` or `xr650l`.
- **Real side:** the graded YouTube window `a0..a1` (centred, cut to the clip length). It is decoded from
  `research/sounds/yt-raw/` by ffmpeg only, because those files are untrusted.
- **Render side:** the window of the matching render from `idx_render.mjs`, taken from `build/yt-index-renders/` by
  default.
  - `--rerender` runs `idx_render.mjs` for the selected points into `build/ai-listen/renders/` under
    `systemd-run --scope -p MemoryMax=2G`, so the current model is heard.
  - `--renders <dir>` reuses a render folder.
  - **Note:** `idle` points free-run at the model's own idle, so their rpm can differ from the recording (DR650 point 21:
    1307 real vs 1513 model). `--list` shows both values.
- `--pairs file.json` adds your own pairs:

  ```json
  {"pairs":[{"id":"x","render":{"file":"…","t0":3,"dur":8},
             "real":{"file":"…","t0":12,"dur":8,"licence":"CC0 1.0","seg":[10,30]}}]}
  ```

  - `seg` is the steady segment the real-vs-real control may use.
  - **Licence gate (§7):** sends only `own render`, `CC0`, `public domain`, `CC BY`, `CC BY-SA` and `YouTube-ref`
    (≤ 8 s excerpts, user-directed, paid tier).
  - **Refused:** anything with NC / ND / BBC / RemArc / "personal", and anything without a licence.

**Options.**

| option | default | meaning |
|---|---|---|
| `--model` | `google/gemini-4-carbon` | OpenRouter model id (`:batch` variants accepted) |
| `--layout` | `concat` | `concat`: one WAV = clip A, a 1 s gap with two 1 kHz beeps, clip B. `separate`: two audio parts. `single`: each clip judged alone (pointwise; "more real" = higher score) |
| `--repeats` / `--control-repeats` | 2 / same (1 in `--select-model`) | repeats per pair; each repeat runs both orders (A/B and B/A) |
| `--controls` | `base` | `base` = realreal, self, clicks, resonance, pitch; `extended` adds hiss, lowpass, highpass; `none`; or a comma list (also `pitch_down`) |
| `--control-src` | the selected pair with the longest real segment (else point 21) | the pair the controls are built from |
| `--ctl-strength k` | 1 | scales click size and resonance gain (max +40 dB) and hiss level, for sensitivity sweeps |
| `--clip` | 8 | clip length in s (hard limit 8) |
| `--hp`, `--lufs` | 50 Hz, -23 LUFS | common high-pass and loudness target |
| `--budget`, `--partial`, `--max-calls`, `--concurrency` | $1, off, all, 2 | money and rate guards |
| `--max-tokens` | 3000 (minimum 2000) | output cap, including reasoning; sets the worst-case reservation |
| `--run` | timestamp | output folder name under `build/ai-listen/` |

### 10.3 What one run does

1. **Clip chain, the same for both sides.** ffmpeg decodes the clip, mixes to mono, high-passes (2-pole, `--hp`), and
   resamples to 16 kHz. EBU R128 integrated loudness (ffmpeg `ebur128`) is matched to `--lufs`. One common gain is
   applied if any clip of the pair or control would pass -1 dBFS. Then 20 ms fades, written as a 16-bit WAV of 8 s or
   less.
2. **Known-answer controls, in every run.** They are built from one pair's render and real recording, and
   loudness-matched like pairs.

   | control | how it is built | expected answer |
   |---|---|---|
   | `realreal` | two non-overlapping windows from the same graded segment | "same" |
   | `self` | the render against an identical copy | "same", no tells |
   | `clicks` | 3 bursts of 2 ms decaying noise at 23 / 51 / 79 % of the clip, sizes 1.5, 3 and 5 × the 99.9th-percentile amplitude | unmodified clip more real; a `clicks` tell on the modified clip within ±0.6 s of each burst |
   | `resonance` | +20 dB peaking filter, Q 30, at 2 kHz | unmodified clip more real; a `ringing` or `metallic` tell |
   | `pitch` | +1 semitone by resampling (`pitch_down` = -1) | "same". Informational only: pitch is never asked and not scored |
   | `hiss`, `lowpass`, `highpass` | extended set: noise high-passed at 2 kHz at -12 dB re RMS; 4th-order low-pass at 1 kHz; 4th-order high-pass at 300 Hz | the expected tell is `hiss`, `missing_high` or `missing_low` respectively |
3. **Prompt.** The prompt is blind and says nothing about which clip is the render. It asks the model to ignore
   ambience, wind and recording quality. The answer schema is
   `{which_more_real: A|B|same, confidence 1–5, tells: [{clip, t_s, kind, note}], realism_A 1–5, realism_B 1–5}`, with
   kind one of ringing, clicks, too_regular, hiss, metallic, buzzy, missing_low, missing_high, wrong_rhythm, other.
   In `concat` the model gives times in the whole file; the tool maps them back to clip and clip-relative time.
4. **Scoring.**
   - **Position bias.**
     - Preferences are order-balanced: the mean of the per-order rates, so a constant slot preference cancels out.
     - Order consistency: did both orders of a repeat pick the same content?
     - Slot-locked rate: did both orders pick the same slot?
     - Realism scores are corrected by the A-B offset measured on the null controls.
     - The run reports pick counts per slot.
   - **Controls are scored paired:** a repeat is a hit only if *both* orders give the expected answer. Per-trial rates
     are shown next to it. A slot-locked model would get 0.5 per trial on the defect controls for free, and 0 paired.
   - **Discrimination J = sensitivity + specificity - 1.**
     - Sensitivity = the paired verdict and expected-tell hit rates on the defect controls.
     - Specificity = the paired "same" rate on the null controls.
     - Reference points: 1 is perfect, 0 a constant "same", -1 locked on one slot, about -0.8 random.
     - Control accuracy (the mean of the paired rates) is also reported, but a constant "same" passes the null controls,
       so J is what counts.
   - **Tell kinds.**
     - Hit rate = this kind reported on the modified clip of its control. `ringing` and `metallic` share the resonance
       control but are scored separately.
     - False-alarm rate = this kind reported on the null controls.
     - **reliable:** hit rate ≥ 0.5 and false alarms ≤ 0.25, with at least 4 trials each.
     - **low-n:** would pass, but with fewer trials.
     - **unreliable:** otherwise.
     - **untested:** no control for this kind in the run.
   - **Consensus tells per pair:** a (clip, kind) reported in at least half of the valid trials (at least 2).
5. **Outputs** in `build/ai-listen/<run>/` (gitignored):
   - `report.json` and `report.md`: settings, cost, position bias, the control table, the kind-reliability table, and per
     pair the verdict, P(real) / P(render) / P(same), order consistency, corrected realism, and consensus tells with
     times and notes.
   - `clips/`: exactly what was sent.
   - `calls/`: one JSON per call with the raw answer, usage and cost.
   - `--select-model` also writes `model-select.json` and `.md`. `--spectrogram` writes `spectrograms/<item>__spec.png`
     (ffmpeg `showspectrumpic`, 0–8 kHz, log magnitude, the two clips stacked and labelled). Claude can read these PNGs.

### 10.4 Model choice (2026-12-18, controls from DR650SE point 21, $1.00 in total including the diagnostics)

The base controls were run on the three candidates with one repeat × both orders. Carbon was re-checked with the
concatenated layout over 2 more repeats. The pooled tables are in `build/ai-listen/pool-{separate,concat,single}/model-select.md`.

| layout | model | J (sensitivity / specificity) | slot picks A / B / same | cost per call |
|---|---|---|---|---|
| separate | gemini-3.8-flash | -1 (0 / 0) | 8 / 1 / 1 | $0.004 |
| separate | gemini-4-hydrogen | -1 (0 / 0) | 9 / 0 / 1 | $0.010 |
| separate | gemini-4-carbon | -1 (0 / 0) | 5 / 3 / 2 | $0.015 |
| concat | gemini-3.8-flash | -1 (0 / 0) | 10 / 0 / 0 | $0.004 |
| concat | gemini-4-hydrogen | -0.75 (0.25 / 0) | 8 / 2 / 0 | $0.010 |
| concat | **gemini-4-carbon** | **-0.5 (0.5 / 0)**: resonance right in both orders 2/2 | 11 / 6 / 0 | $0.014 |
| single (pointwise) | gemini-3.8-flash | 0 (0 / 1): scores almost everything 5, which is a constant | — | $0.002 |
| single (pointwise) | gemini-4-hydrogen | -0.25 (0.25 / 0.5) | — | $0.009 |
| single (pointwise) | gemini-4-carbon | -0.25 (0.25 / 0.5) | — | $0.009 |

**Selection rule.**

- Among models with J > 0 (and within 0.1 of the best J), take the best J per dollar.
- If no model has J > 0, take the highest paired defect sensitivity, the cheaper one on ties. A constant or
  slot-locked answer has sensitivity 0 and is never picked.
- No model reached J > 0. Carbon with `concat` had the highest sensitivity, so it is the default (`DEFAULT_MODEL` /
  `DEFAULT_LAYOUT` in the script), **marked provisional**.

**Sensitivity probe.** `--ctl-strength 4` (clicks up to 25 × P999, resonance +40 dB):

- Hydrogen found the +40 dB resonance in both orders.
- Neither Hydrogen nor Carbon reported the clicks.

The 2 ms clicks are visible in the spectrogram but are not heard inside idle firing pulses.

### 10.5 Smoke test (`build/ai-listen/smoke/`, $0.41, 28 calls, Carbon, concat, 2 repeats)

- **Pairs:** DR650SE point 21 (warm idle, stock, rear) and XR650L point 13 (onboard cruise, 5707 rpm).
  - In both pairs the real clip was preferred in all 4 trials, in both orders (order consistency 1).
  - Corrected realism, render vs real: 2.0 vs 3.75 (DR650SE) and 2.0 vs 3.5 (XR650L).
  - Consensus tells on the render:
    - DR650SE: `too_regular` (4/4, "overly uniform firing") and `metallic` (3/4, "hollow").
    - XR650L: `buzzy` (4/4, "saw-like buzz") and `too_regular` (4/4).
- **Controls in the same run:**
  - `realreal`: picked segment 2 in 4/4 trials. The preference follows the content, but the expected answer was "same".
  - `self`: never "same".
  - `clicks`: never heard.
  - `resonance`: 1 of 2 repeat pairs right.
  - Result: J -0.75. Both `too_regular` and `metallic` came out **unreliable**, because the model also says them about
    identical clips (false alarms 1.0 and 0.88).
- **Reading:** "the render sounds too regular and hollow or buzzy" agrees with the measured gap (RECORDINGS-YT §4: the
  model's cycle-to-cycle variability is lower than real). But in this run the listener says the same words about clips
  with no difference, so this is a hypothesis to check, not evidence.

### 10.6 How to use it today

1. Use `--spectrogram` (free) on every pair first. Fixed horizontal lines are ringing, vertical lines are clicks, gaps
   are missing bands. The render at point 21 shows fixed lines near 2.4, 3.5, 4.8 and 6.2 kHz that do not follow the firing. The recording does not show them (`build/ai-listen/smoke-spec/`).
2. Run the listener only as a trend line across model versions, with the same pairs and settings. Treat a tell as
   actionable only if:
   - its kind is **reliable** in that run's table;
   - it is a consensus tell;
   - the spectrogram or our metrics (click score, `idx_measure.py` jitter / tilt) show the same thing.
3. Re-run `--select-model` when new audio models appear. It costs about $0.1–0.3 per model. A model worth trusting
   must reach J ≥ 0.3: answer "same" on `self` and hear `clicks` / `resonance` in both orders.
4. Ideas not yet tried:
   - a "which clip has an artefact" framing (MRMAD style) instead of "which is more real";
   - a few-shot prompt with a labelled clean/clicked example;
   - `gemini-3.1-pro-preview` (the MRMAD leader) via `--model`.

**Spend so far** (ledger at the end of this task): $1.42 in total. That is $1.00 for model selection and diagnostics
(three layouts, the strength probe), $0.41 for the smoke test and $0.01 for the first API probe.

## 11. Sources (accessed 2026-12-17)

- Gemini models: https://aistudio.google.com/docs/models
- Gemini audio understanding: https://aistudio.google.com/docs/audio
- Gemini pricing: https://aistudio.google.com/docs/pricing
- Gemini rate limits: https://aistudio.google.com/docs/rate-limits
- Gemini Files API: https://aistudio.google.com/docs/files
- Gemini structured output (Interactions API): https://aistudio.google.com/docs/structured-output
- Gemini API terms (effective 2026-03-23): https://aistudio.google.com/docs/terms
- Vertex AI audio understanding (8.4 h / 1 file per prompt on Vertex): https://docs.cloud.google.com/vertex-ai/generative-ai/docs/multimodal/audio-understanding
- MMAU leaderboard aggregate (2026-07-30): https://benchmarklist.com/benchmarks/mmau/
- Hume audio benchmarks (MMAU/MMAR incl. Gemini 4 Hydrogen, 2026-11-13): https://www.hume.ai/blog/hume-audio-decision-benchmarks
- MMAU-Pro: https://arxiv.org/abs/2508.13992
- MMAR: https://arxiv.org/abs/2505.13032; Audio-Cogito (Gemini 2.5 Pro MMAR 74.4): https://arxiv.org/abs/2604.12527
- MRMAD (degradation perception, 2026-08-31): https://arxiv.org/abs/2608.22236v2
- PitchBench (rev. 2026-11-07): https://arxiv.org/abs/2605.26176
- SonicBench (2026-01-16): https://arxiv.org/abs/2601.11039
- AV-Odyssey / DeafTest: https://www.alphaxiv.org/abs/2412.02611
- AudioJudge: https://arxiv.org/abs/2507.12705; position bias: https://arxiv.org/abs/2510.00628
- EnvSDD: https://arxiv.org/abs/2505.19203; ESDD 2026: https://arxiv.org/abs/2508.04529
- Qwen3.5-Omni: https://qwen.ai/blog?id=qwen3.5-omni; Qwen3-Omni Captioner: https://huggingface.co/Qwen/Qwen3-Omni-30B-A3B-Captioner; Qwen2.5-Omni-3B: https://huggingface.co/Qwen/Qwen2.5-Omni-3B
- OpenAI audio understanding: https://developers.openai.com/api/docs/guides/audio-understanding.md; pricing: https://developers.openai.com/api/docs/pricing
- FAD toolkit: https://github.com/microsoft/fadtk, https://arxiv.org/abs/2311.01616; KAD: https://arxiv.org/abs/2502.15602, https://github.com/YoonjinXD/kadtk
- FAD vs human perception, environmental audio: https://arxiv.org/abs/2403.17508; encoder bias in FAD: https://arxiv.org/abs/2602.23958
- Audiobox Aesthetics: https://arxiv.org/abs/2502.05139
- MoSQITo: https://mosqito.readthedocs.io/en/latest/source/reference/mosqito.sq_metrics.html, https://github.com/Eomys/MoSQITo
- Engine re-synthesis listening test: https://acta-acustica.edpsciences.org/10.1051/aacus/2023031; pass-by synthesis and roughness: https://eprints.whiterose.ac.uk/126347/1/Internoise2017_V2.0_Yang_Fu_DTM.pdf; MUSHRA practice: https://arxiv.org/abs/2209.00130
- Game engine audio: https://designingsound.org/2014/08/11/vehicle-engine-design-project-cars-forza-motorsport-5-and-rev/, https://gdcvault.com/play/1034189/-Gran-Turismo-7-Sound, https://www.gtplanet.net/polyphony-digital-explains-how-gran-turismo-7-engine-sounds-work-reveals-lotus-evora-and-amg-one-20260925/
- PyTorch CUDA 13 / Turing / Python 3.14: https://dev-discuss.pytorch.org/t/notice-cuda-12-6-wheels-will-no-longer-be-published-from-pytorch-2-15-drops-maxwell-pascal-volta/3432
- Claude and audio input: https://iamtypist.dev/blog/can-claude-transcribe-audio
