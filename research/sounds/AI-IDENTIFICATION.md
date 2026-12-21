# Can an audio model identify the real motorcycle?

20 December 2026 · OpenRouter · 16 recordings across 11 motorcycle models

## Results

| Listener | Correct choices | Correct in both orders | Picked the simulation in both orders | Chose the same slot twice | Cost in USD |
|---|---:|---:|---:|---:|---:|
| GPT-6.3 Astra | 24/32 | 10/16 | 2/16 | 4/16 | 0.16804 |
| Gemini 4 Neon | 22/32 | 10/16 | 4/16 | 2/16 | 0.62565 |
| Qwen3.8 Omni Flash | 16/32 | 0/16 | 0/16 | 16/16 | 0.00658 |
| Voxtral Small 24B | 16/32 | 0/16 | 0/16 | 16/16 | 0.03446 |

Astra and Neon each identified ten recordings in both orders. Their difference in total score was two calls. Both Qwen and Voxtral selected A on every call. Their results tell us nothing about fidelity. The sample is small, and a microphone, wind or recording compression may give away the real source. The two presentations of each pair are paired observations.

## What to check by ear

- **Tomos APN 6.** At warm idle every model kept its original slot after reversal. At full throttle only Astra identified the recording in both orders. The simulated idle ran around 1,757 rpm against an estimated 1,643 rpm. The full-throttle case was much closer at 6,041 vs 6,044 rpm.
- **Yamaha XT600.** Astra and Neon identified all three recordings in both orders. In these clips the simulated 2–4 kHz band accounted for 11.5 to 21.5 dB less relative energy than in the recordings. Investigate this upper-midrange gap at the exhaust and rider microphones before changing a shared sound parameter. Recordings were not made under laboratory conditions.
- **Tomos A35 cruise and DR650SE cruise.** Astra and Neon both chose the simulation twice. This demonstrates misclassification. It does not establish that people will prefer it.
- **FZ6 idle.** Astra picked the recording in both orders and Neon picked the simulation in both. A useful case for checking listener disagreement.

## Protocol

Fresh renders came from the local simulator at the indexed operating points. Each pair contained one real reference excerpt and one simulated engine. The excerpts were 3.2–5 seconds long, converted to mono 16 kHz, high-passed at 50 Hz, loudness-matched to −23 LUFS with a shared peak guard and faded for 20 ms. A one-second gap with two tones marked the boundary. The request included no source labels, filenames, model names or RPM values. Each presentation used a fresh request and required a choice between A and B. The second presentation swapped the two clips.

The 128 scored responses cost approximately $0.835 including unsuccessful attempts. Twelve rate-limited requests and four responses truncated at the output limit were retried. Only a single valid response per order was scored. The retry for the truncated responses allowed extra output tokens. Rates reflect the tested routes on the day of the run. Qwen and Astra reported zero separate audio tokens on some audio requests, so billing metadata alone does not establish how the provider processed the WAV.

## Reproduction

The following example prepares clips without sending them. The real references and generated listening files must remain local. See [the listener guide](AI-LISTENER.md) for the licensing gate, private key file and spending limits.

```sh
runs=build/ai-listen/origin-01
ids=01,02,04,05,09,11,13,15,17,18,19,22,24,28,32,35
node research/sounds/scripts/yt/idx/idx_render.mjs research/sounds/scripts/yt/idx/idx_spec.json "$runs/renders" "$ids"
node tools/ai-listen.mjs --identify --idx "$ids" --renders "$runs/renders" --repeats 1 --clip 5 --model openai/gpt-6.3-astra --run example --dry-run
```

For offline analysis, pass each saved run folder, including its retry folders, to the report tool. It verifies the WAV digests and rejects duplicated successes, missing orders, changed prompts and mismatched sets. Inputs and outputs are local to the checkout.

```sh
node tools/ai-identify-report.mjs build/ai-listen/origin-01 build/ai-listen/origin-{astra,astra2,neon,neon2,voxtral,qwen}
node tools/ai-identify-test.mjs
```
