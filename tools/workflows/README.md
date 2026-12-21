# Reviewing a motorcycle with a team

The [review function](bike-review.mjs) asks four independent reviewers to inspect motion, sound, workshop configuration and riding. Only areas with findings get a second opinion. A stopped agent, a blocked check or an invalid reply leaves the report incomplete. A checked report means the reviewers found no outstanding issues within the checks they ran. Always run the real tests too.

## Local dispatch from T3

From the project root, choose the registered bike ID and a short run name.

```sh
node tools/workflows/run-bike-review.mjs sm610 assembly
```

The command writes JSON requests in `build/bike-review/sm610/assembly/`. It makes no provider calls and spends no credits.

1. Read the pending list. Give each area to one reviewer with a fresh context. Send that request's prompt and schema and ask for the response as plain JSON. Keep source files read-only. Choose the provider, model and effort explicitly before dispatch. Confirm the intended account before paid calls.
2. Save just the reply in the same directory using the exact `response` filename in its request. Run the command again. Assign any new verification requests to independent reviewers.
3. Rerun after each batch or interruption. Inspect `report.json` for evidence, incomplete areas and confirmed issues. Correct invalid replies or rerun those checks. Do not copy a reply across different request IDs.
4. Reproduce defects on the actual model before implementing changes. Test the final assembly, including a real gear change with audio and a return from Ride to the garage.

The exit code is 2 for pending replies, 1 for unresolved findings, blocked work or an execution error, and 0 for a checked report. The response filename depends on the prompt, schema and the contents and names of the files in `src/`. A source edit invalidates all four replies. A change to a reviewer's findings invalidates its verification. Use a fresh run name for changes outside `src/`, such as new measurements or a different build environment. Preserve the previous run directory to keep its evidence.

## Claude Code export

The [Claude Code workflow format](https://code.claude.com/docs/en/workflows) uses a metadata object, an input named `args`, phases, and agent calls in a pipeline. Generate the script for inspection and run the local replay tests.

```sh
mkdir -p build/workflows
node tools/workflows/run-bike-review.mjs --claude > build/workflows/review-bike.js
node --test tools/workflows/bike-review-test.mjs
```

The exported script takes a bike ID such as `sm610` or an object such as `{"bike":"sm610"}`. It runs in the Claude Code workflow runtime. Executing it there starts real agents subject to the selected account's permissions and limits. The tests use stub replies and require no subscription. The export command leaves Claude settings and installed workflows untouched.

## First use on the SM 610

The model lead split out the engine and cockpit while separate workers handled bodywork, drivetrain, factory data, workshop integration and sound. DeepSeek Flash and Qwen Coder Next performed the four first-pass reviews, then switched areas for independent follow-up. The second pass rejected three claims based on incomplete input to the pose and drivetrain functions. A panel graphic had already been corrected.

The live browser and mechanical checks still found issues. X-ray highlighting initially missed both sixth-gear meshes. The original valve event angles also disagreed with the physical sound model. This is why the coordinator reruns the dyno, motion and configuration tests independently before making a local checkpoint.

## Follow-up on the integrated bike

The second review used the source from `93dba60`. Both findings survived independent verification.

| Area | How to reproduce | Resolution |
|---|---|---|
| Motion | In the normal assembled view, cast a ray towards the engine from its right side. The chain and guides appeared outside the opaque casting. An oblique ray also exposed the cam sprocket. | A separate cam-drive cover, an inboard timing plane and gasket apertures. `node tools/sm610-geometry-test.mjs` now tests those rays, moving links, X-ray and explosion. |
| Ride | Select the full Dashboard on the SM 610. Its two generic analogue gauges disagreed with the bike's digital instruments. | A digital speed display and tachometer bar in Dashboard. `node tools/sm610-hud-test.mjs` also checks the existing Game and Minimal views and touch control clearance. |

Keep the original report with the revision that produced it. Use the subsequent regression tests to verify fixes. The [assembly notes](../../research/husqvarna-sm610ie/ASSEMBLY.md) identify the remaining simplified surfaces inside the model.
