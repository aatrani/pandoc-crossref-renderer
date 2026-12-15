# Obsidian cross-reference benchmark

See the [v0.4.0 Reading view comparison](reading.md) for the latest preview results and the [v0.3.0 versus TurboRef rerun](v0.3.0/README.md) for the earlier rendering, typing and memory comparison.

## Structural edits in Live Preview (0.3.0)

Median elapsed milliseconds until two animation frame callbacks and a correctly numbered forward reference. Each cell lists **0.2.0 / 0.3.0 / TurboRef**. Lower is better.

| Equations | Insert | Delete | Reorder |
|---:|---:|---:|---:|
|100|16.6 / 16.5 / 16.6|16.5 / 16.6 / 17.0|16.7 / 16.8 / 16.8|
|500|16.8 / 16.5 / 16.6|16.5 / 16.9 / 17.0|17.0 / 16.8 / 16.6|
|1,000|16.6 / 16.2 / 17.3|16.9 / 17.3 / 17.7|17.7 / 16.8 / 20.7|
|5,000|31.7 / 16.2 / 51.1|26.1 / 16.9 / 50.0|33.0 / 16.7 / 50.4|

At 5,000 equations the synchronous editor calls took 2.4, 2.4 and 2.9 ms respectively in 0.3.0, compared with 13.4, 12.9 and 23.3 ms in 0.2.0. Frame quantization dominates smaller notes. The measurements exclude keyboard delivery and any later background work.

The 24 WSL2 sessions used the same notes and environment described below. Each build ran twice at each size. TurboRef and 0.2.0 ran in alternating order before 0.3.0 was built. The optimized runs followed separately. Small differences across runs are inconclusive. Each session repeated three positions three times, with the cursor in the first line. The target positions were 1, N/2 and N−1. Each cycle inserted a new labelled display equation before the target, deleted it, moved the last equation before the target in one editor transaction, then moved it back. Citations stayed in place. This gives 18 observations per operation, build and size. The renderer was checked for the expected number of the original last equation after each transaction and the source was checked after each cycle. Restoration timings are separate from reorders.

See [position breakdown and p95](structural.csv), [raw baseline](struct-baseline.jsonl) and [raw optimized sessions](struct-optimized.jsonl). Run `node benchmark/structural.mjs` to validate and summarize the saved measurements. For new data, run `node benchmark/run.mjs "$out" struct-baseline` from a 0.2.0 build with this harness and `node benchmark/run.mjs "$out" struct-optimized --renderer-only` from 0.3.0, then copy both JSONL files to benchmark/ before summarizing. Use a fresh output directory, since the harness appends samples. The 0.3.0 main.js SHA-256 is `f78daab8767b6f3ac5f3d29cfb859be3b3ceb8478f4ceed6a59729a3dfc20c0a`.

## Incremental editor update (0.2.0)

Each pair below is **original / optimized** in milliseconds. The new run used the same WSL2 harness, sizes and workloads, with only Pandoc Crossref Renderer enabled. The baseline comes from the earlier comparison below. These runs were separate, so small differences can reflect session variation.

| Equations | Typing sync | Typing median to frame | Typing p95 to frame | Alternating median to frame | Live Preview open | Reading switch |
|---:|---:|---:|---:|---:|---:|---:|
|100|3.5 / 2.4|16.8 / 16.9|33.0 / 33.4|16.5 / 16.8|71.7 / 78.0|61.3 / 56.5|
|500|5.4 / 2.4|16.8 / 16.6|32.9 / 21.9|16.7 / 16.9|83.4 / 84.1|64.7 / 71.2|
|1,000|8.0 / 2.7|16.7 / 16.8|33.1 / 33.2|17.2 / 16.5|97.6 / 91.5|158.8 / 159.0|
|5,000|29.0 / 3.3|47.4 / 16.9|52.7 / 33.5|33.5 / 16.7|170.2 / 166.7|222.9 / 207.5|

The main improvement is typing in large notes. Initial rendering still needs a full index. Measurements for ordinary typing do not predict the cost of inserting or deleting a definition. A separate verification on 5,000 equations confirmed reference DOM identity after a prose edit, navigation to the shifted target, renumbering to 5,001 on insertion, undo and source restoration.

See [optimized series](optimized-series.csv) and [optimized typing](optimized-typing.csv), including the corresponding raw JSONL files. Optimized main.js SHA-256 is `6c45a774e334d1f4243c84b0472a1517e46fc5526169d893c6ba93a5a6172ffd`. To repeat either workload append `--renderer-only` to its run command. Use `node benchmark/run.mjs "$out" verify --renderer-only` for the structural check.

## Original 0.1.0 results on WSL2

Each pair is **Pandoc Crossref Renderer / TurboRef**. Lower values are better. Open, switch, alternating edits and memory use the three-round series. Continuous typing uses a separate 36-insertion session for each size and plugin.

| Equations | Live Preview open ms | Reading switch ms | Typing median ms | Typing p95 ms | Alternating edits median ms | Live RSS MiB | Reading RSS MiB |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 71.7 / 75.3 | 61.3 / 70.7 | 16.8 / 16.6 | 33.0 / 33.3 | 16.5 / 16.5 | 257.4 / 266.3 | 260.2 / 269.0 |
| 500 | 83.4 / 91.1 | 64.7 / 151.7 | 16.8 / 16.5 | 32.9 / 33.3 | 16.7 / 17.1 | 261.3 / 270.7 | 279.0 / 279.3 |
| 1,000 | 97.6 / 100.6 | 158.8 / 177.8 | 16.7 / 20.3 | 33.1 / 33.4 | 17.2 / 25.3 | 264.4 / 273.8 | 297.6 / 306.1 |
| 5,000 | 170.2 / 192.5 | 222.9 / 262.6 | 47.4 / 51.0 | 52.7 / 66.5 | 33.5 / 66.4 | 283.1 / 297.7 | 346.3 / 358.8 |

At 5,000 equations the TypeScript plugin took 12% less time to open and 15% less time to switch views. Its median typing latency was 7% lower. The larger difference on alternating edits is consistent with a cache benefit. Both plugins exceeded a 16.7 ms frame budget for ordinary typing at that size. The results compare these builds and workloads only. They do not isolate the cost of the implementation language.

All 32 measured sessions resolved the final reference in both views. See [series](series.csv), [typing](typing.csv) and the matching JSONL files for raw data.

The WSL2 harness launches a new Obsidian 1.15.1 process and temporary vault for every plugin, size and round. It enables the local plugin copy in that vault. Run only with trusted plugin builds. No other community plugins are installed. A local Electron debugging connection drives the app. The benchmark uses private APIs for instrumentation only.

## Reproduce

Run in WSL2 from the repository root, using Node 22, Obsidian on PATH, the 1.15.1 app archive in ~/.config/obsidian and a built TurboRef checkout at ~/turboref. Use a new temporary directory each time. Allow about 1 GB for profiles. The output directory contains synthetic notes and disposable Obsidian profiles plus the raw results.

~~~bash
out=$(mktemp -d)
node benchmark/run.mjs "$out" series
node benchmark/run.mjs "$out" typing
node benchmark/summarize.mjs "$out/series.jsonl"
node benchmark/summarize.mjs "$out/typing.jsonl"
~~~

## Measurements

The test machine used an i7-12700H, 20 logical CPUs and 15 GiB of RAM available in WSL2. The viewport was 1100 × 850 at 1×, with GPU acceleration disabled, focus emulated and Chromium background throttling disabled. Every note starts with a line of prose and a forward reference to its last equation. Each single-line display equation has a unique ID and its own reference. The 5,000-equation case has 5,001 references.

- **Series** has three fresh sessions per plugin per size. TurboRef ran first in rounds one and three. The middle round reversed the order. A ten-equation warm-up note must resolve before timing starts. Each session opens the target in Live Preview, performs twelve alternating single-character insertions and deletions, then switches to Reading view. Repeated versions can benefit from caching.
- **Typing** uses one additional fresh session per plugin per size, TurboRef first. It inserts 36 successive letters into the first line. Each insertion produces a distinct document. Both workloads wait 100 ms between the previous frame measurement and the next edit. They use the editor API and exclude OS keyboard event delivery.
- **Render time** starts at open or view switch, polls at 8 ms intervals for a MathJax expression and the resolved final reference near the top, then waits two animation frame callbacks. This measures initial visible content, excluding startup and scrolling. It does not time full-document typesetting. Reading view follows Live Preview and may reuse work.
- **Editing** records synchronous editor call time and elapsed time through two animation frame callbacks, which approximates a paint opportunity. Frame timing is quantized and may miss deferred work. Median and interpolated p95 use 36 edits per workload per plugin and size. No equation labels change during these edits.
- **Memory** is RSS of the note's Electron renderer from Linux /proc after forced JavaScript garbage collection. This includes Obsidian, MathJax, shared pages and native memory. It excludes other processes. It measures neither peak nor plugin-only allocations. Reading view can retain editor resources. The CSV also reports differences from the warm note and JavaScript heap. Small RSS differences can reflect process variation.

The raw JSONL includes each observation and a short rendered text excerpt. Each edit pair is [synchronous milliseconds, elapsed milliseconds through two frame callbacks]. The CSV reports session medians for open, switch and memory. The summarizer rejects missing math and incorrect final references.

## Builds

Both manifests reported 0.1.0. Local TurboRef checkout HEAD was 88a95f4. SHA-256 fingerprints identify the actual binaries.

| Artifact | SHA-256 |
| --- | --- |
| Renderer main.js | b13fb45616fd8523aac796525545ca1d2cf1ffca79d2ccbaaeca1de86e17eda9 |
| TurboRef main.js | 6a9bcd2c7124722a424410b012d65b5e0a6e273cf353eb857b630ba89f955f3b |
| TurboRef WASM | d79c81c85dda95eb0756ec810176a869dfb17f3104a4e0c163268620bca5b14a |
