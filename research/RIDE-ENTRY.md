# Ride entry experiment · 21 December 2026

Ride entry originally waited for audio unlock or its 1.2 s deadline, waited for the loading paint, imported the simulator, then built the world and warmed the renderer. The warm garage already started the import and terrain workers on eligible devices. A cold SM610 trace at 4× CPU slowdown reached the audio worklet request at 156 ms and completed it at 237 ms. World setup began at 384 ms, built the world in 271 ms, and spent 451 ms warming the renderer. The first active render finished at 1,563 ms.

The overlap build started the audio unlock on the input event stack and let the loading paint, simulator import and world assembly progress during audio initialization. It kept the 1.2 s deadline before engine start. The existing texture and terrain preparation policy and buffer ownership were retained. It allowed on-demand studio frames before the ride camera took ownership. A second build also skipped redundant parts-tree updates, clearing of already-clear styles and explode resets when the model was already assembled.

## Measurement

Tests ran on a loopback production preview with desktop Chrome using the NVIDIA RTX 2080 SUPER, mobile touch emulation at 390 × 844 and DPR 3, and pinned low graphics. Each build used the same saved source inputs apart from the experiment. The two builds alternated in fresh browser contexts. Round 1 ran the baseline first, round 2 ran the experiment first, and round 3 ran the baseline first. The harness waited for a real rendered frame with Ride active and the loading overlay dismissed. It then tapped Free Ride when the board was open and held the mobile throttle. It captured the first rendered frame that registered throttle and the first rendered frame above 0.5 m/s. Moving times include browser input dispatch and the menu interaction. The benchmark checked a running physical sound worklet on both entries.

This benchmark uses desktop CPU emulation. The browser-wide shader cache and variable worker completion can influence the first entry. The GPU measurements need a physical phone for comparison.

## World assembly overlap results

Each cell gives first and repeat entry in milliseconds, using the median of three trials per bike and CPU setting.

| Bike | CPU slowdown | First rendered frame, baseline | First rendered frame, overlap | Moving frame, baseline | Moving frame, overlap |
| --- | ---: | ---: | ---: | ---: | ---: |
| SM 610 | 1× | 447 / 276 | 405 / 267 | 1,170 / 584 | 1,137 / 581 |
| APN 6 | 1× | 820 / 259 | 476 / 263 | 1,501 / 633 | 1,135 / 650 |
| XR650R | 1× | 437 / 258 | 365 / 264 | 887 / 590 | 820 / 597 |
| SM 610 | 4× | 1,456 / 733 | 1,388 / 795 | 2,613 / 1,748 | 2,560 / 1,835 |
| APN 6 | 4× | 1,310 / 755 | 1,232 / 829 | 2,289 / 1,516 | 2,191 / 1,643 |
| XR650R | 4× | 1,571 / 924 | 1,370 / 820 | 2,893 / 2,023 | 2,666 / 1,933 |

At 4× slowdown, world setup began 141–170 ms earlier on the first entry. The first moving frame improved 53–227 ms. SM 610 and APN 6 repeat moving frames took 87 and 127 ms longer, respectively. Timing variation was pronounced in the first-entry trials, especially when garage preparation was still in progress at the tap.

The setup-cleanup experiment also had mixed repeat results. This table is one pair per bike at 4× slowdown.

| Bike | First rendered frame, baseline → cleanup | Moving frame, baseline → cleanup |
| --- | ---: | ---: |
| SM 610 | 1,701 / 851 → 1,350 / 778 | 2,996 / 1,886 → 2,585 / 1,799 |
| APN 6 | 1,341 / 793 → 1,246 / 802 | 2,389 / 1,597 → 2,366 / 1,893 |
| XR650R | 1,590 / 930 → 1,310 / 966 | 2,900 / 2,087 → 2,704 / 2,370 |

With speculative preparation disabled, one APN 6 pair at 4× improved the first rendered frame from 4,229 to 3,539 ms and the first moving frame from 5,150 to 4,493 ms. Repeat entry slowed from 2,879 to 3,215 ms for the rendered frame and from 3,613 to 3,916 ms for the moving frame.

## First-entry paint and import overlap

This narrower experiment retained the audio gate ahead of world construction and used the existing repeat path. Its six 4× first entries reached world setup 37–144 ms earlier, but only the SM 610 consistently reached a moving frame earlier. APN 6 and XR650R changed sign when the order was reversed. On the APN 6 at 1×, the terrain worker was ready at one tap and still working at another, changing startup by hundreds of milliseconds. Audio worked on the first rendered frame in all timed runs.

The two numbers per cell are changes from baseline in the two paired rounds, in milliseconds. Negative means earlier.

| Bike | CPU slowdown | First rendered frame | First moving frame | Repeat moving frame |
| --- | ---: | ---: | ---: | ---: |
| SM 610 | 1× | −294, −282 | −283, −316 | +34, +42 |
| APN 6 | 1× | −11, +380 | −16, +348 | +52, −17 |
| XR650R | 1× | −6, +29 | −33, +34 | +1, −14 |
| SM 610 | 4× | −191, −158 | −107, −167 | −67, −20 |
| APN 6 | 4× | −34, +46 | −42, +148 | +109, −50 |
| XR650R | 4× | −174, +112 | −410, +363 | −155, +70 |

The runtime overlap experiments were left in isolated builds because they did not demonstrate a repeatable net improvement across the three bikes.

## Loading indicator ownership fix

The lifecycle check held the XR650R module request while an older Ride entry finished waiting on its audio worklet. In the baseline build the old entry hid the replacement bike's loading indicator while the module request was still pending. The fix lets an entry hide the indicator only while its Ride token is current. The focused check passed with the fix and verified that XR650R entered Ride after the request was released. The lifecycle suite also covered direct entry before an audio gesture, a stalled worklet across a return and bike switch, a suspended audio context, the classic fallback and clearing the loader when the Ride module is missing.

## Reproduction

The generated builds, source snapshot, experimental source patches and logs are under `build/iteration-03/entry-overlap`. The output JSON includes worklet times, world start, build-stage timings, warmup and the two touch response timestamps.

```sh
CHROME_SLOTS=1 ROUNDS=3 REPORT=pair node tools/perf/ride-entry.mjs baseline-fixed overlap
CHROME_SLOTS=1 ROUNDS=1 CPU_RATES=4 REPORT=clean node tools/perf/ride-entry.mjs baseline-fixed overlap-clean
CHROME_SLOTS=1 ROUNDS=1 BIKES=tomos_apn6 CPU_RATES=4 PRELOAD=0 REPORT=cold node tools/perf/ride-entry.mjs baseline-fixed overlap-clean
CHROME_SLOTS=1 ROUNDS=2 REPORT=cold-overlap node tools/perf/ride-entry.mjs baseline-fixed cold-overlap
CHROME_SLOTS=1 CASE=spinner node tools/perf/ride-entry-lifecycle.mjs baseline-fixed
npm run build -- --outDir build/iteration-03/entry-overlap/integrated
CHROME_SLOTS=1 node tools/perf/ride-entry-lifecycle.mjs integrated
```
