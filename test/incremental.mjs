import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { JSDOM } from "./dom.mjs";
import { parse } from "yaml";
import { editorField, decorations, viewportMarks } from "../src/decorations.ts";
import { materialize } from "../src/incremental.ts";
import { build } from "../src/index.ts";

const full = (s) => build(s, undefined, parse);
const initial =
  "Intro\n\n[@eq:b] [@fig:a]\n\n$$ x $$ {#eq:a}\n\n$$\ny\n$$\n{#eq:b}\n\n# One {#sec:a}\n## Two {#sec:b}\n![Plot](x){#fig:a}\n: Data {#tbl:a}\n\nEnd";
function entries(marks) {
  const out = [];
  for (let it = marks.iter(); it.value; it.next()) {
    const t = it.value.spec.token;
    out.push([it.from, it.to, t.id ?? t.raw, t.num, t.title]);
  }
  return out;
}
function harness(doc = initial) {
  let builds = 0;
  const field = editorField(
    (s) => {
      builds++;
      return full(s);
    },
    () => true,
  );
  let state = EditorState.create({ doc, extensions: [field] });
  function update(spec) {
    state = state.update(spec).state;
    const value = state.field(field);
    const actual = materialize(value, state.doc),
      expected = full(state.doc.toString());
    for (const k of [
      "definitions",
      "refs",
      "lookup",
      "duplicates",
      "missing",
      "options",
    ])
      assert.deepEqual(actual[k], expected[k], k + " " + JSON.stringify(spec));
    assert.deepEqual(
      entries(
        value.windowed
          ? viewportMarks(state, value, (s) => s.field(field), [
              { from: 0, to: state.doc.length },
            ])
          : value.marks,
      ),
      entries(decorations(state, expected)),
      JSON.stringify(spec),
    );
  }
  return {
    update,
    get state() {
      return state;
    },
    get builds() {
      return builds;
    },
    get live() {
      return state.field(field);
    },
  };
}

test("prose edits and cursor moves preserve widgets and remap live navigation", () => {
  const h = harness(),
    i = h.live.index,
    link = h.live.all.iter().value;
  const dom = new JSDOM().window.document.body;
  let target;
  const v = {
    dom,
    get state() {
      return h.state;
    },
    dispatch(spec) {
      target = spec.selection.anchor;
    },
    focus() {},
  };
  const el = link.spec.widget.toDOM(v);
  for (let j = 0; j < 20; j++)
    h.update({ changes: { from: 0, insert: "abc\n" } });
  assert.equal(h.live.index, i);
  assert.equal(h.live.all.iter().value, link);
  const pos = h.state.doc.toString().indexOf("[@eq:b]");
  h.update({ selection: { anchor: pos + 1 } });
  h.update({ selection: { anchor: 0 } });
  assert.equal(h.live.marks.iter().value, link);
  el.querySelector("a").click();
  assert.equal(target, h.state.doc.toString().indexOf("$$\ny"));
  assert.equal(h.builds, 1);
});
test("local splices renumber headings and equations without a global parse", () => {
  const h = harness();
  function edit(find, insert, remove = 0) {
    const from = h.state.doc.toString().indexOf(find);
    h.update({ changes: { from, to: from + remove, insert } });
  }
  edit("Intro", "more ");
  edit("$$ x", "$$ z $$ {#eq:z}\n\n");
  edit("$$ x", "", "$$ x $$ {#eq:a}\n\n".length);
  edit("y\n", "z", 1);
  edit("# One", "## Top {#sec:t}\n");
  edit("## Two", "# Two", 6);
  edit("eq:b]", "eq:z]", 5);
  edit("![Plot]", "![New](y){#fig:a}\n");
  assert.equal(h.builds, 1);
});
test("YAML, code boundaries and selection transitions match full builds", () => {
  const h = harness();
  for (const insert of [
    "~~~\n",
    "~~~\n",
    "\x60span\x60\n",
    "---\neqnPrefix: Equation\n---\n",
  ])
    h.update({ changes: { from: 0, insert } });
  h.update({ selection: { anchor: 0, head: h.state.doc.length } });
  h.update({ selection: { anchor: 5 } });
});
test("citation prose edits and unrelated structural changes keep their widgets", () => {
  const h = harness("Prose around [@eq:b] and [@fig:a].\n\n" + initial);
  const first = h.live.all.iter().value;
  const originalIndex = h.live.index;
  h.update({ changes: { from: 3, insert: "xyz" } });
  assert.equal(h.live.index, originalIndex);
  const from = h.state.doc.toString().indexOf("![Plot]");
  h.update({ changes: { from, insert: "![Before](z){#fig:new}\n" } });
  assert.equal(h.live.all.iter().value, first);
  assert.equal(h.live.index.lookup.get("fig:a").num, "2");
  assert.equal(originalIndex.lookup.get("fig:a").num, "1");
  assert.equal(h.builds, 1);
});

test("multi-range changes, duplicate removal and section convergence", () => {
  const h = harness(
    initial + "\n# Final {#sec:final}\n## Detail {#sec:detail}",
  );
  h.update({
    changes: [
      { from: 0, insert: "$$ z $$ {#eq:a}\n" },
      { from: initial.indexOf("## Two"), insert: "## Extra {#sec:extra}\n" },
    ],
  });
  assert.ok(h.live.index.duplicates.has("eq:a"));
  h.update({ changes: { from: 0, to: h.state.doc.line(2).from } });
  assert.equal(h.live.index.duplicates.size, 0);
  assert.equal(h.live.index.lookup.get("sec:detail").num, "2.1");
});

test("large notes render bounded ranges and preserve numbering after long-distance moves", () => {
  const blocks = Array.from(
    { length: 300 },
    (_, k) => "$$ x $$ {#eq:e" + k + "}\n\nSee [@eq:e" + k + "].\n\n",
  );
  const h = harness("See [@eq:e299].\n\n" + blocks.join(""));
  h.update({ changes: { from: 0, insert: "Text " } });
  const before = h.state.doc.toString();
  const last = before.indexOf(blocks[299]),
    first = before.indexOf(blocks[0]);
  const moved = blocks[299].split("See")[0];
  h.update({
    changes: [
      { from: first, insert: moved },
      { from: last, to: last + moved.length },
    ],
  });
  assert.equal(h.builds, 1);
  assert.equal(h.live.index.lookup.get("eq:e299").num, "1");
  assert.equal(h.live.all.size, 0);
  const visible = viewportMarks(h.state, h.live, () => h.live, [
    { from: 0, to: first + moved.length },
    { from: last, to: h.state.doc.length },
  ]);
  assert.ok(visible.size > 1 && visible.size < 10);
  h.update({ changes: { from: 0, to: h.state.doc.line(850).from } });
  assert.equal(h.live.windowed, false);
  h.update({ changes: { from: 0, insert: before } });
  assert.equal(h.live.windowed, true);
});

test("seeded mixed edits match a complete rebuild after each transaction", () => {
  let seed = 97;
  const rand = (n) =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
  const fragments = [
    "x",
    "\n",
    " ",
    "# H\n",
    "$$ z $$ {#eq:z}\n",
    "[@eq:a]",
    "$$",
    "{#eq:c}",
    "\x60",
    "~~~\n",
    ": T {#tbl:x}\n",
    "",
  ];
  for (let pass = 0; pass < 100; pass++) {
    const h = harness();
    for (let j = 0; j < 40; j++) {
      const len = h.state.doc.length,
        from = rand(len + 1),
        to = Math.min(len, from + rand(6));
      const insert =
        fragments[Math.floor((rand(65536) / 65536) * fragments.length)];
      h.update({
        changes: { from, to, insert },
        selection: { anchor: rand(len - to + from + insert.length + 1) },
      });
    }
  }
});

test("chapter and anonymous equation edits match full rebuilds", () => {
  for (const chapters of [true, false]) {
    const doc =
      "---\nautoEqnLabels: true\nchapters: " +
      chapters +
      "\n---\n# A\n$$ x $$\n$$ y $$ {#eq:y}\n[-@eq:y]";
    const h = harness(doc);
    const from = doc.indexOf("$$ y");
    h.update({ changes: { from, insert: "$$ z $$\n" } });
    h.update({ changes: { from, insert: "# B {-}\n" } });
    h.update({ changes: { from: from + 3, to: from + 7, insert: "" } });
    h.update({
      changes: {
        from: doc.indexOf("true"),
        to: doc.indexOf("true") + 4,
        insert: "false",
      },
    });
  }
});

test("renaming an automatic section updates duplicate anchors", () => {
  const doc =
    "---\nautoSectionLabels: true\nchapDelim: /\n---\n# Start\n## Item\n## Item\n[@sec:item-1]";
  const h = harness(doc);
  const from = doc.indexOf("Item");
  h.update({ changes: { from, to: from + 4, insert: "New" } });
  assert.ok(h.live.index.missing.has("sec:item-1"));
});

test("edits to Setext markers and multiline reference boundaries match fresh builds", () => {
  const doc = "Intro\n\nMethods {#sec:m}\n=====\n\n[@sec:m;\n@sec:m]";
  const h = harness(doc);
  const from = doc.indexOf("=====");
  h.update({ changes: { from, to: from + 5, insert: "-----" } });
  h.update({ changes: { from: doc.lastIndexOf("@sec"), insert: " " } });
  h.update({ changes: { from, to: from + 5, insert: "" } });
});
