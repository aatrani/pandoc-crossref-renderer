import fs from "node:fs";
const rows = fs
  .readFileSync(process.argv[2], "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
function quantile(values, p = 0.5) {
  const sorted = [...values].sort((a, b) => a - b);
  const i = (sorted.length - 1) * p,
    frac = i - Math.floor(i);
  return sorted[Math.floor(i)] * (1 - frac) + sorted[Math.ceil(i)] * frac;
}
const headings = [
  "Equations",
  "Plugin",
  "Runs",
  "LP open ms",
  "Reading switch ms",
  "Edit sync ms",
  "Edit frame ms",
  "Edit frame p95 ms",
  "Warm RSS MiB",
  "LP RSS MiB",
  "Reading RSS MiB",
  "LP RSS change MiB",
  "Reading RSS change MiB",
  "LP JS heap MiB",
  "Reading JS heap MiB",
];
const out = [headings.join(",")];
for (const n of [100, 500, 1000, 5000]) {
  for (const id of ["turboref", "pandoc-crossref-renderer"]) {
    const runs = rows.filter((r) => r.n === n && r.id === id);
    if (!runs.length) continue;
    for (const r of runs) {
      for (const v of [r.live, r.reading]) {
        if (!v.math || !v.ref?.endsWith(" " + n))
          throw Error(JSON.stringify(v));
      }
      if (![12, 36].includes(r.edits.length))
        throw Error("Incomplete edit sequence");
    }
    const median = (f) => quantile(runs.map(f));
    const edits = runs.flatMap((r) => r.edits);
    const stats = [
      median((r) => r.live.ms),
      median((r) => r.reading.ms),
      quantile(edits.map((e) => e[0])),
      quantile(edits.map((e) => e[1])),
      quantile(
        edits.map((e) => e[1]),
        0.95,
      ),
      median((r) => r.warm.rss),
      median((r) => r.liveMemory.rss),
      median((r) => r.readingMemory.rss),
      median((r) => r.liveMemory.rss - r.warm.rss),
      median((r) => r.readingMemory.rss - r.warm.rss),
      median((r) => r.liveMemory.heap),
      median((r) => r.readingMemory.heap),
    ];
    out.push([n, id, runs.length, ...stats.map((x) => x.toFixed(1))].join(","));
  }
}
console.log(out.join("\n"));
