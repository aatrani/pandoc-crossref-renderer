import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const sizes = [100, 500, 1000, 5000];
const plugins = ["pandoc-crossref-renderer", "turboref"];
function summarize(mode, rounds, edits) {
  const file = path(mode + ".jsonl");
  const data = readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(data.length, rounds * sizes.length * plugins.length);
  for (const n of sizes)
    for (const id of plugins) {
      const group = data.filter((r) => r.id === id && r.n === n);
      assert.deepEqual(
        group.map((r) => r.round),
        Array.from({ length: rounds }, (_, i) => i),
      );
      for (const row of group) {
        assert.equal(row.edits.length, edits);
        assert.ok(
          row.edits.every(
            ([sync, frame]) =>
              sync >= 0 && frame >= sync && Number.isFinite(frame),
          ),
        );
        for (const m of [row.warm, row.liveMemory, row.readingMemory])
          assert.ok(m.rss > 0 && m.heap > 0);
        for (const v of [row.live, row.reading])
          assert.ok(
            v.ms > 0 && v.ms < 30000 && v.math > 0 && v.ref.endsWith(" " + n),
          );
      }
    }
  const csv = execFileSync(process.execPath, [path("../summarize.mjs"), file], {
    encoding: "utf8",
  });
  writeFileSync(path(mode + ".csv"), csv);
  return new Map(
    csv
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const fields = line.split(",");
        return [fields.slice(0, 2).join(","), fields.slice(3)];
      }),
  );
}
const series = summarize("series", 3, 12),
  typing = summarize("typing", 1, 36);
const out = [
  "Equations,Plugin,Live Preview ms,Reading switch ms,Typing sync ms,Typing median ms,Typing p95 ms,Alternating median ms,Live RSS MiB,Reading RSS MiB",
];
for (const n of sizes)
  for (const id of plugins) {
    const key = n + "," + id,
      s = series.get(key),
      t = typing.get(key);
    out.push([key, s[0], s[1], t[2], t[3], t[4], s[3], s[6], s[7]].join(","));
  }
writeFileSync(path("comparison.csv"), out.join("\n") + "\n");
console.log(out.join("\n"));
