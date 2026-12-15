import fs from "node:fs";
import assert from "node:assert/strict";
const load = (key) =>
  fs
    .readFileSync(new URL("struct-" + key + ".jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s));
const baseline = load("baseline"),
  optimized = load("optimized");
const versions = {
  "0.2.0": baseline.filter((r) => r.id !== "turboref"),
  "0.3.0": optimized,
  TurboRef: baseline.filter((r) => r.id === "turboref"),
};
const rows = [
  "Equations,Build,Operation,Position,Samples,Median sync ms,Median frame ms,P95 frame ms",
];
function q(values, p = 0.5) {
  const a = values.sort((x, y) => x - y);
  const x = (a.length - 1) * p;
  return (
    a[Math.floor(x)] +
    (x % 1) * (a[Math.ceil(x)] - a[Math.floor(x)])
  ).toFixed(1);
}
for (const n of [100, 500, 1000, 5000]) {
  for (const [version, runs] of Object.entries(versions)) {
    const series = runs.filter((r) => r.n === n);
    assert.deepEqual(
      series.map((r) => r.round),
      [0, 1],
    );
    for (const r of series) {
      assert.equal(r.samples.length, 36);
      for (const s of r.samples) {
        const expected =
          s.op === "insert" ? n + 1 : s.op === "reorder" ? s.k : n;
        assert.equal(Number(s.actual.split(" ").at(-1)), expected);
        assert.ok(s.frame >= s.sync && s.sync >= 0);
      }
    }
    for (const op of ["insert", "delete", "reorder", "restore"]) {
      const edits = series.flatMap((r) => r.samples).filter((s) => s.op === op);
      for (const [position, k] of [
        ["all", 0],
        ["first", 1],
        ["middle", n / 2],
        ["late", n - 1],
      ]) {
        const e = edits.filter((s) => !k || s.k === k);
        assert.equal(e.length, k ? 6 : 18);
        rows.push(
          [
            n,
            version,
            op,
            position,
            e.length,
            q(e.map((s) => s.sync)),
            q(e.map((s) => s.frame)),
            q(
              e.map((s) => s.frame),
              0.95,
            ),
          ].join(","),
        );
      }
    }
  }
}
fs.writeFileSync(
  new URL("structural.csv", import.meta.url),
  rows.join("\n") + "\n",
);
console.log(
  rows.filter((s) => s.includes(",all,") && !s.includes("restore")).join("\n"),
);
