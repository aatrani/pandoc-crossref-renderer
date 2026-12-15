import test from "node:test";
import assert from "node:assert/strict";
import { build } from "../src/index.ts";
import { format, caption } from "../src/format.ts";
const eq = (id) => "$$\nx+y\n$$\n{#eq:" + id + "}";
const ref = (i) =>
  format(i.refs[0].ids, i)
    .map((p) => p.text)
    .join("");
test("multiline forward and independent counts", () => {
  const i = build(
    "[@eq:b]\n" + eq("a") + "\n![Foo](x){#fig:x}\n: Hi {#tbl:x}\n" + eq("b"),
  );
  assert.deepEqual(
    i.definitions.map((d) => d.num),
    ["1", "1", "1", "2"],
  );
  assert.equal(ref(i), "eq. 2");
  assert.equal(caption(i.definitions[1], i.options), "Figure 1: Foo");
});
test("reordering and deletion", () => {
  for (const [order, result] of [
    ["ab", "eq. 2"],
    ["ba", "eq. 1"],
    ["a", "eq. @eq:b?"],
  ])
    assert.equal(
      ref(build("[@eq:b]\n" + [...order].map(eq).join("\n"))),
      result,
    );
});
test("duplicates and missing", () => {
  const i = build(eq("a") + "\n" + eq("a") + "\n[@fig:x]");
  assert.ok(i.duplicates.has("eq:a") && i.missing.has("fig:x"));
});
test("sort and compress", () => {
  assert.equal(
    ref(build("[@eq:c; @eq:a; @eq:b]\n" + [..."abc"].map(eq).join("\n"))),
    "eqns. 1-3",
  );
});
test("nested headings", () =>
  assert.deepEqual(
    build("# A\n## B\n## C {#sec:c}\n# D").definitions.map((d) => d.num),
    ["1", "1.1", "1.2", "2"],
  ));
test("code YAML and bibliography", () => {
  const i = build(
    "---\n# A {#sec:a}\n---\n~~~md\n" +
      eq("a") +
      "\n~~~\n\x60[@eq:x]\x60 [@smith] [@fig:x]\n\x60\x60\x60\n# B\n\x60\x60\x60",
  );
  assert.equal(i.definitions.length, 0);
  assert.equal(i.refs.length, 1);
});
test("YAML metadata adapter", () => {
  const i = build(
    "---\neqnPrefix: [Equation, Equations]\n---\n[@eq:a]\n" + eq("a"),
    undefined,
    (s) => ({ eqnPrefix: s.match(/\w+/g).slice(1) }),
  );
  assert.equal(ref(i), "Equation 1");
});
