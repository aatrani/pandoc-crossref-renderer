# Reading view in Obsidian 1.15.1 on WSL2

Each cell lists **v0.3.0 / v0.4.0 / TurboRef**. Values are medians.

| Equations | Switch (ms) | Two-screen scroll (ms) | Renderer RSS (MiB) |
|---:|---:|---:|---:|
| 100 | 62.0 / 58.6 / 82.7 | 15.8 / 16.6 / 15.9 | 258.4 / 258.4 / 266.8 |
| 500 | 64.3 / 74.2 / 163.1 | 22.7 / 22.9 / 68.4 | 278.2 / 273.2 / 277.3 |
| 1,000 | 158.6 / 114.4 / 177.5 | 31.2 / 33.0 / 64.1 | 293.4 / 290.2 / 305.3 |
| 5,000 | 231.8 / 164.7 / 270.4 | 29.5 / 31.4 / 1272.9 | 340.1 / 334.5 / 358.0 |

At 5,000 equations v0.4.0 reduced median switch time by 29% against v0.3.0 and 39% against TurboRef. At 500 equations the switch took 9.9 ms longer than v0.3.0. Short scrolls were slightly slower than v0.3.0 at all four sizes.

An additional [midpoint jump diagnostic](deep.jsonl) exposed a limitation. After a single jump from the top to halfway through 5,000 equations the preview could temporarily go blank. With the final code, math and references were absent at 2 seconds and present at 4.5 seconds. These samples do not establish the exact delay or its cause. This diagnostic is separate from the repeated short scroll measurements.

The guided sample in Obsidian verified captions, click navigation and the forward reference changing from eq. 3 to eq. 4 and back when inserting and removing a definition.

## How the test works

The benchmark uses the [same generated notes and launch settings](README.md#measurements) as the original comparison. Each of the three builds runs in a fresh temporary vault for each size and round. A ten-equation warm-up note must render before the measured note opens. After 12 alternating single-character edits in Live Preview, the benchmark waits 650 ms and switches to Reading view.

- **Switch time** starts at the view toggle. It includes the wait for visible MathJax output and a correctly resolved forward reference to the last equation, plus two animation frame callbacks. This measures the first visible content. It excludes typesetting offscreen equations and the cost of refreshing a previously opened preview after structural edits.
- **Memory** records the note renderer's Linux resident set size after an 800 ms wait and forced JavaScript garbage collection. It includes Obsidian and MathJax. It does not isolate plugin memory.
- **Scroll time** measures a two-viewport jump down from the current position, including two frame callbacks, until a later numbered reference appears within the viewport. Three successive jumps per session give nine observations for each combination. This tests short jumps near the beginning of each note. It does not measure sustained frame rate or the time to render every equation.

The first 36 sessions rotated build order across three rounds. After fixing stale preview sections, all 12 sessions for the new build were repeated separately. The report uses the final run for v0.4.0 and the original interleaved v0.3.0 and TurboRef runs. A separate pass and only three switch observations per cell limit conclusions about small differences. The [CSV](reading.csv) includes the range of switch times.

## Reproduce

Use the [WSL setup](README.md#reproduce). In a fresh output directory, put the original v0.3.0 main.js, manifest.json and styles.css in a subdirectory named previous. Run the commands from the repository root using the v0.4.0 build. The harness trusts the plugin copies in its disposable vaults, so use only trusted builds.

~~~bash
node benchmark/run.mjs "$out" reading
node benchmark/run.mjs "$out" check-reading
node benchmark/run.mjs "$out" deep
~~~

Run `node benchmark/reading.mjs` to validate and summarize the supplied [initial](reading.jsonl) and [final](reading-final.jsonl) sessions. For a new comparison with the released build, place your fresh reading.jsonl in benchmark/ in a separate checkout and run `node benchmark/reading.mjs --single-pass` instead. The `reading-final` mode runs just the current build. The benchmark's v0.4.0 main.js SHA-256 is `c2a1888c2f74beea94b031ea1ae6cc63f1f01672fccb1cfcdFA273b183e63d14`. Earlier build fingerprints are in the main benchmark report.
