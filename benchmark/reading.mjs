import fs from "node:fs";
import assert from "node:assert/strict";

const file = (name) => new URL(name, import.meta.url);
const load = (name) =>
  fs
    .readFileSync(file(name), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
// The first pass included an intermediate build. Only the comparisons
// with TurboRef and 0.3.0 are retained from that pass.
const data = load("reading.jsonl").filter(
  (r) => r.previous || r.id === "turboref",
);
if (!process.argv.includes("--single-pass")) {
  const final = load("reading-final.jsonl");
  assert.equal(final.length, 12);
  assert.ok(
    final.every((r) => r.id === "pandoc-crossref-renderer" && !r.previous),
  );
  data.push(...final);
} else
  data.push(
    ...load("reading.jsonl").filter((r) => !r.previous && r.id !== "turboref"),
  );
assert.equal(data.length, 36);
function median(values) {
  const sorted = values.sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)].toFixed(1);
}
const rows = [
  "Equations,Build,Switch median ms,Switch min ms,Switch max ms,Scroll median ms,Renderer RSS MiB,JS heap MiB",
];
for (const n of [100, 500, 1000, 5000]) {
  for (const build of ["0.3.0", "0.4.0", "TurboRef"]) {
    const sessions = data.filter(
      (r) =>
        r.n === n &&
        (r.id === "turboref" ? "TurboRef" : r.previous ? "0.3.0" : "0.4.0") ===
          build,
    );
    assert.deepEqual(
      sessions.map((s) => s.round),
      [0, 1, 2],
    );
    for (const { reading, readingMemory, jumps } of sessions) {
      assert.ok(
        reading.ref.endsWith(" " + n) && reading.math > 0 && reading.ms < 30000,
      );
      assert.ok(readingMemory.rss > 0 && readingMemory.heap > 0);
      assert.equal(jumps.length, 3);
      for (const jump of jumps) {
        assert.ok(
          Number(jump.actual?.split(" ").at(-1)) > jump.previous &&
            jump.ms < 4000,
          JSON.stringify(jump),
        );
      }
    }
    const times = sessions.map((s) => s.reading.ms);
    rows.push(
      [
        n,
        build,
        median(times),
        Math.min(...times).toFixed(1),
        Math.max(...times).toFixed(1),
        median(sessions.flatMap((s) => s.jumps.map((j) => j.ms))),
        median(sessions.map((s) => s.readingMemory.rss)),
        median(sessions.map((s) => s.readingMemory.heap)),
      ].join(","),
    );
  }
}
fs.writeFileSync(file("reading.csv"), rows.join("\n") + "\n");
console.log(rows.join("\n"));
