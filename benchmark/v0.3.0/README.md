# Pandoc Crossref Renderer 0.3.0 versus TurboRef 0.1.0

December 15, 2026 · Obsidian 1.15.1 · WSL2 · 1100 × 850 · GPU acceleration disabled

Each pair is **v0.3.0 / TurboRef**. Lower values are better. All numbers come from fresh sessions. With 5,000 equations v0.3.0 took 56% less time to open Live Preview and 68% less time for a continuous typing edit. At 100–1,000 equations the median typing differences were under 1 ms.

| Equations | Live Preview open ms | Reading switch ms | Live RSS MiB | Reading RSS MiB |
|---:|---:|---:|---:|---:|
|100|74.3 / 77.8|56.8 / 83.1|256.6 / 264.9|257.7 / 267.2|
|500|81.3 / 96.7|74.1 / 160.7|258.6 / 267.6|275.5 / 277.2|
|1,000|74.6 / 108.2|156.6 / 175.5|261.4 / 271.8|293.9 / 304.3|
|5,000|85.5 / 192.8|207.7 / 261.9|278.9 / 296.3|340.3 / 357.8|

| Equations | Typing median ms | Typing p95 ms | Synchronous editor ms | Alternating edits median ms |
|---:|---:|---:|---:|---:|
|100|16.5 / 16.7|17.2 / 33.3|2.2 / 3.8|16.7 / 16.6|
|500|16.8 / 16.6|17.1 / 32.5|2.3 / 7.6|16.6 / 17.2|
|1,000|16.9 / 17.4|33.2 / 37.7|2.4 / 12.0|16.4 / 20.3|
|5,000|16.8 / 51.9|32.4 / 70.1|2.3 / 48.0|16.6 / 57.2|

The [original method](../README.md#measurements) was repeated with the recorded 0.3.0 and TurboRef binary hashes. Rendering and memory are medians of three sessions per plugin and size. Rendering measures initial visible math and the resolved final reference, excluding full-document typesetting. Reading view follows Live Preview. RSS covers the note's renderer after garbage collection, including Obsidian and MathJax. Warm-up memory already differed by 8.5 MiB at 5,000 equations. The median increases over warm-up in Live Preview were 7.6 and 16.3 MiB respectively.

Typing used one separate session per plugin and size with 36 distinct single-character insertions. Alternating edits used 12 insertions or deletions per session across three rounds. Frame timings include two animation frame callbacks and exclude keyboard delivery. Synchronous editor time measures the API call alone. Small differences and individual p95 estimates should be interpreted cautiously. In the separate typing session the 5,000-equation Reading switch was nearly tied at 279.7 / 280.2 ms, so that advantage depends on workload.

All 32 sessions rendered math and resolved the final reference in both views. Run `node benchmark/v0.3.0/compare.mjs` to validate the 576 edit observations and regenerate [comparison.csv](comparison.csv), [series.csv](series.csv) and [typing.csv](typing.csv) from the two JSONL files.
