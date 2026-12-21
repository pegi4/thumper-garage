# Listen to eight stock engines

The local audition includes eight stock engines. Hear the Tomos APN 6 (`tomos_apn6`), Tomos Automatic A35 (`tomos_a35`), Husqvarna SM 610 i.e. (`sm610`), 2021 Aprilia SX 125 Euro 5 (`sx125`), Husqvarna Vitpilen 401 Gen 1 (`vit401g1`), 2005 Yamaha FZ6-S Fazer S1 (`fz6`), 2024 Husqvarna Vitpilen 401 Gen 2 (`vit401g2`) and 2020 BMW F 900 XR (`f900xr`), with their assembled and exploded views. The twelve portable model builds reuse these same eight recordings: the `sm610-road`, `sm610-track`, `vit401g2-white` and `f900xr-sport` paint/trim aliases play their base bike's take. The four aliases are photographed/catalogue trims, not separately measured motorcycles, and every clip is captured from the simulator's physical engine through the same stereo recorder as the Sound panel; none is a real motorcycle recording. The page works offline. It includes no microphone input, private source recording or remote service.

Open `build/iteration-04/audition/listen.html` in a browser. Start at a comfortable volume. The Husqvarna and BMW models include a louder mix than the Tomos models. Use the event buttons to hear a rev, launch, upshift or throttle release. Each shift starts playback just before the change. The automatic's first and second ratios appear as D1 and D2. Switch views without interrupting playback. **Save WAV** preserves the captured samples at their original gain. The bike selector reflows to three columns on narrow phone screens and the page has no horizontal overflow at 320, 390, 844 and 1080 CSS pixels.

The waveform shows peak amplitude over time. The speed, gear and RPM readouts use the nearest preceding simulation frame. Audio-block delivery and the rendering clock can introduce a few frames of alignment error. Speed is the rolling-road speed. No actual motorcycle was used to record the clips.

The SX 125 uses the stock Euro 5 exhaust (`sx125-stock-e5`). Its take starts with idle and a neutral rev, then follows a clutch launch and three loaded upshifts. It finishes with the throttle closed in fourth. The run leaves room to hear both the idle and overrun within the recorder's 20-second limit.

The Vitpilen 401 Gen 1 (`vit401g1`) is a 373 cc four-stroke single with a six-speed manual gearbox, 15/45 final drive, electric start and the stock exhaust (`vit401g1-stock`). Its take starts at idle after the electric start, follows a timed neutral throttle blip and clutch launch, records three loaded upshifts (1→2, 2→3, 3→4) triggered near 0.93 of the 9,500 rpm redline, then closes the throttle in fourth and coasts within the same recorder limit. The cue times come from the captured trace, so live frame scheduling can move them by a few frames.

The FZ6-S Fazer S1 (`fz6`) adds the 2005 600 cc inline-four with its stock exhaust (`fz6-stock`). The Vitpilen 401 Gen 2 (`vit401g2`) adds the 2024 EU 399 cc single with its under-engine stock exhaust (`vit401g2-stock`), shifting near 0.89 of its 9,500 rpm redline. The F 900 XR (`f900xr`) adds the 2020 895 cc parallel twin with a 270° crank and stock exhaust (`f900xr-stock`), shifting near 0.90 of its 9,000 rpm redline. All three follow the same idle/blip, clutch-launch, three-upshift and closed-throttle sequence within the recorder limit.

The earlier iteration-03 audition under `build/iteration-03/audition/` is kept intact. All three tools default to `build/iteration-04/audition/`.

## Reproduce

From the repository root on the development machine, run the three steps in order. The first captures all eight stock bikes.

```sh
CHROME_SLOTS=1 node tools/garage-audition.mjs
node tools/garage-audition-page.mjs
CHROME_SLOTS=1 node tools/garage-audition-page-test.mjs
```

To refresh one bike while keeping the other takes, pass its bike ID and rebuild the page. This example refreshes the 373 cc single.

```sh
CHROME_SLOTS=1 node tools/garage-audition.mjs vit401g1
node tools/garage-audition-page.mjs
```

For a visual change, use `CHROME_SLOTS=1 node tools/garage-audition.mjs --stills-only vit401g1` and rebuild the page. This refreshes both photographs and preserves the WAV and its timing trace.

The capture needs a free Chrome slot and the local GPU. It writes the stock WAVs, screenshots and `report.json` under the ignored `build/iteration-04/audition/` directory. The page builder embeds those files in one HTML document. The last test disables network access and checks playback, seeking, both views and each gear transition at 320, 390, 844 and 1080 CSS pixels. It also checks each browser download against the original WAV. The captures use live timing, so shift times and exact frame counts can vary between runs.

The numerical checks can catch clipping, empty audio blocks and failed recordings. A listener still needs to judge timbre and realism.
