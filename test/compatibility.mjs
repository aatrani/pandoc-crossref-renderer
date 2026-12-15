import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { parse } from "yaml";
import { JSDOM } from "./dom.mjs";
import { build } from "../src/index.ts";
import { format } from "../src/format.ts";
import { decorations } from "../src/decorations.ts";
import { candidate, reading } from "../src/reading.ts";

const index = (source) => build(source, undefined, parse);
const refs = (i) =>
  i.refs.map((r) =>
    format(r.ids, i, r.styles)
      .map((p) => p.text)
      .join(""),
  );
const source = `---
chapters: true
numberSections: true
sectionsDepth: 1
autoEqnLabels: true
---
# Abstract {-}
# Start {#sec:start .main}
## Sub {#sec:sub}
$$ x $$
$$ y $$ {#eq:y}
# Aside {#sec:aside .unnumbered .unlisted}
$$ z $$
# End
$$ w $$ {#eq:w}
[@Eq:y] [-@eq:w] [@sec:sub]`;
const expected = [
  "1",
  "(1.1)",
  "(1.2)",
  "(1.3)",
  "2",
  "(2.1)",
  "Eq. 1.2",
  "2.1",
  "sec. 1.1",
];
test("Reading view numbers anonymous math, hides attributes and preserves links", () => {
  const root = new JSDOM().window.document.body;
  root.innerHTML =
    '<h1>Abstract {-}</h1><h1>Start {#sec:start .main}</h1><h2>Sub {#sec:sub}</h2><p><span class="math-block">x</span></p><p><span class="math-block">y</span>{#eq:y}</p><h1>Aside {#sec:aside .unnumbered .unlisted}</h1><p><span class="math-block">z</span></p><h1>End</h1><p><span class="math-block">w</span>{#eq:w}</p><p>[@Eq:y] [-@eq:w] [@sec:sub]</p>';
  let target;
  reading(root, index(source), 0, 99, (d) => (target = d.id));
  assert.deepEqual(
    [...root.querySelectorAll(".pcr-label,.pcr-ref")].map(
      (el) => el.textContent,
    ),
    expected,
  );
  assert.ok(!root.textContent.includes("{"));
  root.querySelectorAll(".pcr-ref")[1].querySelector("a").click();
  assert.equal(target, "eq:w");
  root.textContent = "[-@eq:w]";
  assert.ok(candidate(root));
  root.innerHTML = '<div class="math-block">x</div>';
  assert.ok(candidate(root));
});
test("Live Preview agrees with Reading view and reveals anonymous math on selection", () => {
  const dom = new JSDOM().window.document.body;
  const i = index(source);
  const render = (anchor) => {
    const s = EditorState.create({ doc: source, selection: { anchor } });
    const result = [];
    decorations(s, i).between(0, source.length, (_a, _b, m) => {
      if (m.spec.widget) result.push(m.spec.widget.toDOM({ dom }).textContent);
    });
    return result;
  };
  assert.deepEqual(render(0), expected);
  assert.ok(!render(source.indexOf("$$ x") + 3).includes("(1.1)"));
});
test("chapter subdivisions reset each category and compress only within a chapter", () => {
  const i = index(`---
chapters: true
chaptersDepth: 2
---
# A
$$ a $$ {#eq:a}
## B
$$ b $$ {#eq:b}
$$ c $$ {#eq:c}
$$ d $$ {#eq:d}
![Test](x){#fig:x}
: Data {#tbl:x}
## C
$$ e $$ {#eq:e}
![Next](x){#fig:y}
: Other {#tbl:y}
[@Eq:d; @eq:b; @eq:c] [-@eq:b; -@eq:c] [-@eq:b; @eq:c] [@Fig:y] [@Tbl:y] [@eq:c; @eq:d; @eq:e]`);
  assert.deepEqual(refs(i), [
    "Eqns. 1.1.1-1.1.3",
    "1.1.1, 1.1.2",
    "1.1.1, eq. 1.1.2",
    "Fig. 1.2.1",
    "Tbl. 1.2.1",
    "eqns. 1.1.2, 1.1.3, 1.2.1",
  ]);
});
test("unlabelled math defaults off, skipped headings stay unresolved and hidden sections remain referable", () => {
  const i = index(
    "---\nnumberSections: false\n---\n# A {#sec:a .unnumbered}\n# B {#sec:b}\n$$ x $$\n$$ y $$ {#eq:y}\n[@sec:a] [@Sec:b] [-@eq:y]",
  );
  assert.deepEqual([...i.missing], ["sec:a"]);
  assert.deepEqual(refs(i), ["sec. @sec:a?", "Sec. 1", "1"]);
  const root = new JSDOM().window.document.body;
  root.innerHTML = "<h1>A {#sec:a .unnumbered}</h1><h1>B {#sec:b}</h1>";
  reading(root, i, 0, 4, () => {});
  assert.equal(root.textContent.trim(), "A B");
});

test("implicit anchors, chapter separators and figure attributes in Reading view", () => {
  const i = index(
    "---\nchapters: true\nchapDelim: /\nautoSectionLabels: true\ntitleDelim: '!'\n---\n# First\n## 2. Next Step!\n## Next Step\n![Plot](x){#fig:a width=50%}\n[@sec:next-step] [@sec:next-step-1] [@fig:a]",
  );
  assert.deepEqual(refs(i), ["sec. 1/1", "sec. 1/2", "fig. 1/1"]);
  const root = new JSDOM().window.document.body;
  root.innerHTML =
    "<h1>First</h1><h2>2. Next Step!</h2><h2>Next Step</h2><p><img>{#fig:a width=50%}</p>";
  reading(root, i, 0, 99, () => {});
  assert.equal(root.querySelector(".pcr-fig").textContent, "Figure 1/1! Plot");
  assert.equal(root.querySelector("h1").textContent, "1 First");
});
test("plural prefixes and separators are applied after range compression", () => {
  const i = index(
    "---\neqnPrefix: [E, Two, Many]\npairDelim: '+'\nlastDelim: '&'\nrefDelim: ';'\n---\n" +
      [1, 2, 3, 4, 5].map((n) => "$$ x $$ {#eq:" + n + "}").join("\n") +
      "\n[@eq:1; @eq:2; @eq:3; @eq:5] [@eq:1; @eq:3; @eq:5] [@eq:1; @eq:3]",
  );
  assert.deepEqual(refs(i), ["Many 1-3+5", "Many 1;3&5", "Two 1+3"]);
});

test("listing styles and soft breaks render in order without mutating fenced code", () => {
  const source = readFileSync(
    new URL("../examples/Listing-test.md", import.meta.url),
    "utf8",
  ).replace(/\r?\n/g, "\r\n");
  const i = index(source);
  assert.deepEqual(
    i.definitions.map((d) => d.id),
    ["sec:methods", "lst:add", "lst:sub"],
  );
  assert.equal(
    source.slice(i.refs.at(-1).from, i.refs.at(-1).to),
    i.refs.at(-1).raw,
  );
  const root = new JSDOM().window.document.body;
  root.innerHTML =
    "<h1>Methods {#sec:methods}</h1><p>Listing: Add numbers {#lst:add}</p><p>Compare [@lst:add;<br>\n@lst:sub].</p>";
  reading(root, i, 0, 14, () => {});
  assert.equal(
    root.querySelector(".pcr-lst").textContent,
    "Listing 1: Add numbers",
  );
  root.innerHTML =
    "<pre><code>y = 2</code></pre><p>Compare [@lst:add;<br>\n@lst:sub].</p>";
  reading(root, i, 15, 25, () => {});
  assert.equal(
    root.querySelector(".pcr-lst").textContent,
    "Listing 2: Subtract numbers",
  );
  assert.equal(root.querySelector("pre").textContent, "y = 2");
  assert.equal(root.querySelector("p").textContent, "Compare lsts. 1, 2.");
});
test("listing metadata, chapter resets and syntax exclusions", () => {
  const i = index(`---
chapters: true
listingTitle: Code
lstPrefix: [sample, samples]
---
# A
~~~{#lst:a caption="One"}
[@lst:fake]
~~~
# B
~~~{#lst:b caption="Two"}
# Ignored
~~~
Listing: Not enabled {#lst:c}
[@Lst:b]`);
  assert.deepEqual(
    i.definitions.map((d) => d.num),
    ["1", "1.1", "2", "2.1"],
  );
  assert.deepEqual(refs(i), ["Sample 2.1"]);
  assert.equal(i.options.lstCaption, "Code {n}: {text}");
});
import { readFileSync } from "node:fs";
