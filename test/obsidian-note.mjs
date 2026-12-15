import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { build } from "../src/index.ts";
import { caption, format } from "../src/format.ts";

test("Obsidian manual test note matches its expected results", () => {
  const file = new URL("../examples/Obsidian-test.md", import.meta.url);
  const source = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const index = build(source, undefined, parse);
  assert.ok(readFileSync(new URL("orbit.svg", file)).length);
  assert.deepEqual(
    index.definitions.map((d) => caption(d, index.options)),
    [
      "1",
      "(1)",
      "(2)",
      "1.1",
      "(3)",
      "2",
      "Figure 1: Orbital evolution",
      "Table 1: Simulation inputs",
      "",
    ],
  );
  const rendered = (i) =>
    i.refs.map((r) =>
      format(r.ids, i, r.styles)
        .map((p) => p.text)
        .join(""),
    );
  assert.deepEqual(rendered(index), [
    "eq. 3",
    "fig. 1",
    "tbl. 1",
    "sec. 1.1",
    "eqns. 1, 3",
    "eqns. 1-3",
    "eq. @eq:missing?",
    "Eq. 3",
    "3",
  ]);
  assert.deepEqual([...index.missing], ["eq:missing"]);
  assert.equal(index.duplicates.size, 0);
  const start = index.lookup.get("eq:kinetic").start;
  const edited =
    source.slice(0, start) +
    "$$ p = mv $$ {#eq:momentum}\n\n" +
    source.slice(start);
  assert.equal(rendered(build(edited, undefined, parse))[0], "eq. 4");
  const duplicate = source.replace("{#eq:potential}", "{#eq:kinetic}");
  assert.deepEqual(
    [...build(duplicate, undefined, parse).duplicates],
    ["eq:kinetic"],
  );
});
