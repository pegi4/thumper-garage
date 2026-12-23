# Local development checkpoints

## Model attribution

Give each model credit for the work that reached the checkpoint. The human Git identity stays intact. A model that wrote the tests gets the `tests` role. Running those tests and checking the results is `verification`. A coordinator can also integrate patches or write code. Use each role that applies. Leave unused proposals out.

```sh
CHECKPOINT_STAGED=1 npm run checkpoint -- "Improve workshop projection" \
  --work 'implementation,tests|deepseek/deepseek-v4-flash-0731|pi|low' \
  --work 'integration,verification|gpt-6.3-astra|codex|persistent'
npm run models
npm run models -- --model deepseek --role tests
npm run models -- --query Tomos
npm run --silent models -- --json
```

Each `--work` row becomes an `AI-Work` footer. Check the actual run before supplying model, harness and reasoning effort. Use `unknown` for missing effort. Keep session IDs, prompts, addresses, tokens and machine paths out of attribution. Unassisted commits can omit the option. The report never deduces a contributor from the developer's Git name or the currently selected model.

Open `build/model-history.html` after running `npm run models`. The selectors apply to the same contribution, so a model credited only as a reviewer does not match an implementation filter. Each model counts once per checkpoint. The counts overlap and give no measure of lines authored, cost or performance.

Earlier records use explicit Claude Opus 5.5 co-author footers, recorded Codex coordination sessions, and accepted Pi edits matched to the changed files. For the latter, the local comparison looked for successful edits to the same paths preceding a commit, with exact new text or substantial matching new lines. Roles were checked against the changed files. Historical roles are incomplete. A coordinator credit alone does not identify who wrote the code. The local index in `tools/model-evidence.json` leaves old commits untouched. The public snapshot gets a milestone table and a searchable page without local commit IDs or original co-author addresses.

## Public releases

Use `npm run publish:check` to test filtering and the built Pages files offline. After checking a milestone and obtaining publication authorization, pin the approved revision with `VERIFIED_COMMIT="$(git rev-parse HEAD)" npm run publish:verified`. This builds from committed files and checks the exported tree, the attribution, and the built site before pushing. Both public branches advance together. The working repository and its reference archives stay local. The full checkpoint suite needs local research fixtures. A filtered copy can run the web app, production build and attribution tests without those fixtures.

Images and other binaries are published only at an exact path with a reviewed sha256. Ride-world textures and the rider's base body are listed in `tools/public-asset-hashes.json`. After reviewing a new bake, run `node tools/public-asset-hashes.mjs`. To add a file, name it on the command line and record its source and licence in `src/sim/world/assets/CREDITS.md` or `research/RIDER.md`. An unlisted file under `src/`, a changed byte or a texture missing from the built site stops the release.

## Memory limits for worker tests

On the Linux development host, run a focused Node check in its own systemd scope. For example, use

```sh
npm run worker:test -- tools/tomos-combustion-test.mjs
npm run worker:test -- --test tools/workflows/bike-review-test.mjs
```

The test and its children share 1 GiB of RAM, zero swap, one CPU and 64 tasks. The timeout is three minutes. The command needs a user systemd manager with resource controls. It exits on a launch error and never retries a failed test without limits. These limits apply only to that invocation. Keep browser benchmarks serial and use `tools/heavy.sh` for CAD and other large checks.

A failed equality assertion on a Three.js texture can cause Node to serialize the entire object graph for its test report. Check a scalar such as the texture width, or use `assert.ok(actual === expected, 'expected the cached atlas')` for identity. Keep the error useful even if the object is huge. If a worker hits the cap, isolate the failing case and inspect its assertion before retrying.

`tools/mem-guard.sh start` runs an early guard for agent swarms as its own small user service. It checks available memory every second. Below 3.5 GB, or when one process passes 9.5 GB, it stops the largest single node, Chrome, Python, Blender or FFmpeg job that belongs to a linked worktree. Agent CLIs, servers and jobs started from the main checkout are never candidates. Read `build/mem-guard.log` after an unexplained exit code 137.

`tools/shot.mjs` keeps the page open when consecutive queries differ only in `view`, so list the views of one bike together. An extra view took about 0.4 s instead of 4 to 5 s. On six views of two bikes the difference from a full reload matched the difference between two full reloads. Use `--reload 1` to load the page every time.

## Checkpoint procedure

The [Tomos speaker and clock checks](sounds/TOMOS-SPEAKERS.md) cover a kick start, loaded shifts, terminal speed and throttle release. Use the independent sample counter to investigate a discontinuous browser timestamp. Retain the failing capture as well as a passing control.

Use a small commit for each tested milestone. This working repository has a local post-commit hook which can publish to GitHub and Pages. The hook ignores commits made in linked worktrees. The checkpoint command sets NO_PUBLISH=1 when it invokes Git. It leaves the existing publication workflow intact.

1. Inspect `git status --short` and the diff. Stage related paths explicitly, including any new source files.
2. Run the relevant browser, geometry or sound tests in addition to the quick checks.
3. Review `git diff --cached`. Run `npm run checkpoint -- "Describe the milestone"`. This runs the quick checks and production build and commits the staged files locally. It refuses to mix unstaged tracked edits into the test run. Untracked files are not included. Verify that every new dependency is staged.
4. Inspect the resulting commit and working tree. Release the filtered public snapshot separately only when publication is intended. Never push the private history.

Run `npm run check` to test without committing. The checks run in parallel, up to eight at a time or as many as free memory allows. Set `CHECK_JOBS=1` to run them serially. Every check runs even when one fails, and the build is skipped after a failure. The [quick suite](../tools/checkpoint-suite.mjs) covers engine audio, clip capture, drivetrain and geometry checks for the eight most recent bikes, measurement sources, terrain, ride handling, camera, mobile counters, review replay and a production build.

When parallel workers are editing other files in the checkout, test the staged build inputs in isolation.

Use separate T3 worktrees for implementation workers when possible. A worker on a shared checkout should touch only its assigned paths. Avoid repository-wide cleanup commands. Untracked files and changes in other paths may belong to another active task. The coordinator reviews each patch against its original commit and reruns the checks after integration.

```sh
CHECKPOINT_STAGED=1 npm run check
CHECKPOINT_STAGED=1 npm run checkpoint -- "Describe the milestone"
```

Staged mode exports `src`, `tools`, `public`, the HTML entry point, package files and Vite config to a disposable directory. The lists of checks and parts transcriptions come from the staged version of `tools/checkpoint-suite.mjs`, so another worker can introduce tests without changing a checkpoint in progress. The runner links the installed `node_modules` and runs the quick checks and build there. Keep dependencies in sync with the staged lockfile. The export excludes untracked files and unstaged changes, including edits to partially staged files. It is removed even on failure. Run any checks that need private measurements separately.

The default checkpoint still refuses unstaged tracked edits. Both checkpoint modes check staged paths for secrets, set `NO_PUBLISH=1`, and abort if the staged tree changes during testing. The commit advances the current branch and preserves unrelated edits. Run `node tools/checkpoint-test.mjs` to exercise this behavior in a disposable repository.

## Additional checks

Use the relevant commands for features that changed. The browser scripts acquire the shared Chrome lock. Run timing comparisons one at a time. Include `--no-wav` in the audio test to leave the tracked demos alone.

```sh
node tools/game-test.mjs --ride
node tools/config-test.mjs
node tools/sm610-config-test.mjs
node tools/dyno-test.mjs
node tools/a35-browser-test.mjs
node tools/sm610-browser-test.mjs
node tools/sm610-hud-test.mjs
node tools/sx125-browser-test.mjs
node tools/sx125-hud-test.mjs
node tools/a35-trail-test.mjs --fleet
node tools/ride-detail-test.mjs
node tools/phone-picker-test.mjs
node tools/a35-trail-test.mjs --fleet
node tools/multi-browser-test.mjs vit401g2
node tools/multi-browser-test.mjs f900xr
node tools/tft-hud-test.mjs
PRODUCTION=1 node tools/device-smoke.mjs
node tools/clip-browser-test.mjs
node tools/audio-test.mjs --no-wav
BIKE=tomos_apn6 TOUCH=1 node tools/mobile-bench.mjs build/apn-touch
BIKE=tomos_apn6 CPU=4 node tools/mobile-bench.mjs build/apn-bench
BIKE=tomos_apn6 CPU=4 SECONDS_RIDING=600 node tools/mobile-soak.mjs build/apn-soak
npm run build
BIKE=tomos_apn6 node tools/perf/startup.mjs build/apn-startup
node tools/perf/audio-start.mjs
```

The mobile scripts use desktop Chrome with a phone viewport. Measure an actual phone with `tools/device-check.html?bike=tomos_apn6` on the same origin as the game. Results stay on the device until the tester chooses to share them.

## Drawing and measurement checks

Open the spec sheet with **P** or use **Spec sheet** in the right drawer. **Sources** reveals the evidence recorded for each numeric row. The generic model label means that field still lacks an individual citation. **Drawing sheet** measures the assembled mesh at rest. The wheelbase comes from the rig's axle coordinates, the overall dimensions from vertex bounds and the seat point from the rider marker. The sheet includes fitted mirrors and gives the height without them when the model identifies them separately. A missing reference leaves the comparison and difference blank with a dash. The exported SVG contains a rendered image with vector dimension lines. It is unsuitable for fabrication.

```sh
node tools/measurement-sources-test.mjs
node tools/drawing-render-test.mjs
CHROME_SLOTS=1 node tools/drawing-browser-test.mjs
```

The Node checks cover both sides of all 13 bikes with the controls turned, suspension compressed, parts hidden and groups exploded. The Aprilia brake hose uses the unloaded loop so fork travel cannot change the measured height. The browser test opens source notes, switches units and sides, verifies downloaded SVGs, and checks keyboard isolation and return to the garage. It covers the APN 6, Midnight Vitpilen and both custom SM 610s on desktop and emulated touch screens.

## Thirteen-bike integration results

On 21 December 2026 the demo rider finished one loop on each registered bike without a respawn. The phone picker passed 2,584 checks. The 399 cc Vitpilen and BMW passed 72 combined rolling-road browser checks and their TFT displays were checked in portrait, landscape and desktop layouts. The [sustained runs](STARTUP.md) use a desktop GPU. Real phone thermals and audio output remain unmeasured.

## Nine-bike integration results

The [2021 Aprilia](aprilia-sx125/ASSEMBLY.md) passed 36 rolling-road checks, both the Euro 4 and Euro 5 Engine Lab launch paths and the 320 × 568 garage to 568 × 320 Ride test. The complete nine-bike picker passed 1,912 layout and touch checks. The workshop suite passed 1,302 checks. Every registered bike completed a Valley Loop on the demo pilot without respawning. All 47 browser AudioWorklet checks passed on desktop Chrome. Real phones remain unverified.

## Earlier eight-bike integration results

The rolling-road run passed 244 checks across the seven manual bikes. The A35 has a separate browser test for both centrifugal clutches, N/D controls and restoration of the previous bike's settings. The workshop suite passed 1,220 checks. The gameplay suite with a full autopilot lap passed 120. The short browser suite passed 179. Counts cover different scenarios and overlap.

The physical engine browser group passed 47 checks. The broader Node suite still reports four [BMW F 900 XR order failures](sounds/F900XR-ORDERS.md), also reproduced at `2e4d2f4`. The [DR650SE reconstruction](dr650se/VALIDATION-STATUS.md) stays optional. The [cold-start and sustained ride measurements](STARTUP.md) include their device limitations.

Use the [listening demo builder](sounds/GARAGE-AUDITION.md) for stock recordings with their live simulation data. Check subjective sound quality by listening. A numerical check for silence, clipping or discontinuities cannot establish whether a bike sounds authentic.

## Cost control

When a provider returns a capacity error, inspect the saved files and the worker's terminal report first. Count automatic retries separately from tasks. Resume with one small, verifiable job at low effort and check that it finishes before increasing concurrency. Preserve the coordinator's context by giving each worker only the files, evidence and acceptance checks for that task. Record outstanding questions in the local handoff.

Use `npm run credits` to check OpenRouter before and after a paid batch. It performs a read-only GET to the [credits endpoint](https://openrouter.ai/docs/api/api-reference/credits/get-remaining-credits), with an independent management credential. The account balance is purchased credits minus total usage, across all activity on that account. Changes can include unrelated work.

The tool reads OPENROUTER_MANAGEMENT_KEY from the calling process or a private openrouter-management.key file under ~/.config/thumper-garage. Keep that file owner-only. Never put management credentials in the Vite environment, client code, logs, or agent prompts. The listener uses its own inference key and its own spending ledger. Do not copy the management key into the listener or a provider login.

Prefer subscription capacity and local tests. Treat the budget for a paid task separately from the account balance. Log failed and retried requests as well as successes.
