# A click during cold starts on the 399 cc single

An open pipe made a short pressure discontinuity easy to hear. The old graph solver enabled or disabled 0.9 mm of peak decompressor lift at 650 rpm, even when the exhaust valve was already partway through its decompression stroke. The follow-mode crank crossed this speed several times while cranking. In one capture the engine went from 696 rpm with the mechanism off, through 618 rpm with it on, to 714 rpm with it off. A narrow pulse reached the left channel at 0.715 s. The ECU afterfire counter stayed at zero.

The automatic mechanism now approaches zero lift continuously between 570 and 740 rpm. Both endpoint slopes are zero. The 560° to 700° cam window, manual setting and no-decompressor mode are unchanged. This is a simulation estimate for the automatic mechanism in the graph engine. There is no measured lift-versus-speed curve for the photographed bike. The acoustic paths, volume, limiter, engine controls and detector thresholds are unchanged.

## Measurements

- The [cold start test](../../tools/decompressor-test.mjs) follows the actual simulated starter and throttle commands. It compares three seeds per sample rate with the old abrupt release and disabled controls. The median peak reduction above 3 kHz from 60 to 400 ms is 10.2 dB at 44.1 kHz and 9.5 dB at 48 kHz on the stock pipe. The open-pipe reductions are 33.8 and 8.6 dB respectively. These are raw values ahead of the compressor. The BMW twin has no decompressor.
- The [speaker test](../../tools/road-audio-browser-test.mjs) captures the actual stereo browser output after the protection stage. Before the fix, seven of seven saved 48 kHz open-pipe starts produced D2 or D3 flags. The repeated three-to-four-sample high-frequency pulse near 0.71 s reached each ear 18 samples apart. That agrees with the simulated exhaust propagation delay. Both channels stayed within full scale.
- Four captures after connecting the meter input before its output all had continuous stereo input. None showed a D3 step or the original 0.71 s impulse. Three passed all checks. One retained a D2 flag at 0.7585 s, −19 dBFS, when the engine had fired and passed 2200 rpm with the decompressor off. Its 3 ms packet had high-frequency energy 22.7 dB below broadband energy. The original impulse measured roughly 3 dB below. This matches neighbouring combustion waves more closely than the original impulse. The D2 comparison window includes quieter early cranking. It remains a flagged result.
- An earlier post-change trial recorded two missing inputs before the first stereo chunk while wiring the meter. Its captured chunks were consecutive. The test now connects the feed before attaching the meter to the audio destination. It still rejects any unavailable input or nonconsecutive audio block.

## Reproduction

Run these serially, repeating the last command with distinct directories to sample the timing of the browser and engine controls. Each optional output directory contains stereo float32 samples and worklet telemetry. Time zero for each sample file is the first entry in `starts`. The user action is the first entry in `marks`.

```sh
node tools/decompressor-test.mjs
CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs --bike vit401g2
CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs --bike f900xr
CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs --bike vit401g2 --exhaust vit401g2-straight --listener exhaust --out build/open-pipe-01
```

This checks clicks, gaps, startup and shifts through the browser mix. It cannot certify loudspeaker playback, exact exhaust timbre or performance on a physical phone.

## Reading the capture

The worklet tap records missing inputs while connecting separately from interruptions after the first complete stereo quantum. It requires a full 4,096-frame stereo pre-roll before the first user action and drains the last recorded block. Mono, missing channels, gaps in frame numbers and incomplete recordings fail the test. The browser test can request a particular Web Audio sample rate in the test page and verifies the rate in the captured signal.

```sh
node tools/road-tap-test.mjs
node tools/startup-transients-test.mjs
CHROME_SLOTS=1 node tools/road-audio-browser-test.mjs --bike vit401g2 --sample-rate 44100 --exhaust vit401g2-straight --listener exhaust --out build/open-pipe-44
node tools/startup-transients.mjs build/open-pipe-44 --out build/open-pipe-analysis.json
```

The offline analysis compares 3 ms high-frequency packets within one estimated firing period on each side, attaches the closest engine events and measures stereo delay. A positive delay means the right ear is later. Event time is measured from the first user mark when available. The analysis is a diagnostic aid. It cannot turn a failed speaker or timing check into a pass. A missing telemetry file is flagged and prevents an RPM attribution. A discontinuity in recorded block timestamps prevents mapping an impulse to a reliable frame.

## Repeated speaker output and limiter checks

On 21 December 2026 the instrumented Chrome test recorded 46 full drives. Each Vitpilen configuration used the exhaust listener and ten runs per rate. The BMW used the rider listener and three runs per rate. The same D2 detector used a 12 dB threshold throughout. Each row counts completed captures, excluding test harness invocations that did not start a capture.

| Bike and pipe | Rate | Passed | Flagged runs |
|---|---:|---:|---|
| Vitpilen stock | 48 kHz | 10/10 | None |
| Vitpilen stock | 44.1 kHz | 9/10 | One worklet clock discontinuity |
| Vitpilen straight | 48 kHz | 6/10 | One startup, two limiter, one worklet clock discontinuity |
| Vitpilen straight | 44.1 kHz | 9/10 | One limiter |
| BMW stock | 48 kHz | 3/3 | None |
| BMW stock | 44.1 kHz | 3/3 | None |

Both clock failures began with a repeated 128-frame timestamp on a stereo quantum followed by a jump forward. Adjacent audio buffers had distinct sample values. The test did not observe the device output, so it cannot establish whether the clock discontinuity caused a dropout. The separate Vitpilen startup flag occurred 315 ms after the start command, around 1,020 rpm. The decompressor was off in nearby telemetry. The cause remains open.

Run `node tools/vit2-limiter-probe.mjs --dur 6` for the deterministic check. The same 240 Hz EngineSim RPM and limiter command trace drives every case. The physical engine receives commands in blocks of 128 samples. The test switches the cut command to the sound generator only, leaving the RPM trace fixed. The straight pipe with the cut enabled produced 12 left and 11 right D2 events at 48 kHz, and 11 left and 10 right at 44.1 kHz. Neither the straight pipe with the audio cut disabled nor either stock control produced any events. The channels describe the same drive and are correlated.

This isolates the effect of firing and cut cycles on the open pipe. A peak relative to nearby quiet cycles can still be an ordinary firing. The test does not establish that the sound is correct, and nearby visual telemetry is too coarse to assign an individual spark reliably. Production limiter settings and speaker test criteria are unchanged.
