import test from "node:test";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { JSDOM } from "./dom.mjs";
import { parse } from "yaml";
import { build } from "../src/index.ts";
import { reading } from "../src/reading.ts";
import { decorations } from "../src/decorations.ts";
import { alignEquation } from "../src/alignment.ts";

test("equation numbers follow late MathJax resizing in both views", () => {
  for (const markup of [
    '<div class="math-block"></div><div class="cm-line"><span></span></div>',
    '<div class="cm-line"><div class="math-block"></div><span></span></div>',
    '<div><div class="math-block"></div></div><div><p><span></span></p></div>',
  ]) {
    const win = new JSDOM(markup).window;
    let resize,
      disconnected = false;
    win.ResizeObserver = class {
      constructor(fn) {
        resize = fn;
      }
      observe() {}
      disconnect() {
        disconnected = true;
      }
    };
    const label = win.document.querySelector("span");
    const math = win.document.querySelector(".math-block");
    let height = 40;
    math.getBoundingClientRect = () => ({ top: 0, height });
    label.getBoundingClientRect = () => ({
      top: height + (parseFloat(label.style.transform.slice(11)) || 0),
      height: 20,
    });
    const cleanup = alignEquation(label);
    resize();
    assert.equal(label.style.transform, "translateY(-30px)");
    height = 100;
    resize();
    resize();
    assert.equal(label.style.transform, "translateY(-60px)");
    cleanup();
    assert.ok(disconnected);
  }
});
const doc = "Intro\n$$ x $$\n{#eq:x}\n![Foo](x){#fig:a}\n[@eq:x] [@fig:a]";
test("separate Reading fragments resolve against full note and click", () => {
  const i = build(doc);
  const root = new JSDOM(
    "<p><span class='math'>x</span>\n{#eq:x}</p><p><img>{#fig:a}</p>",
  ).window.document.body;
  reading(root, i, 1, 3, () => {});
  assert.equal(root.querySelector(".pcr-eq").textContent, "(1)");
  assert.equal(root.querySelector(".pcr-fig").textContent, "Figure 1: Foo");
  root.innerHTML = "<code>[@eq:x]</code><p>[@eq:x] [@fig:a]</p>";
  let target;
  reading(root, i, 4, 4, (d) => (target = d.id));
  assert.equal(root.querySelector("p").textContent, "eq. 1 fig. 1");
  root.querySelector("a").click();
  assert.equal(target, "eq:x");
});
test("CM widgets, selection reveal and immediate renumbering", () => {
  const dom = new JSDOM().window.document.body;
  function output(s) {
    const result = [];
    decorations(s, build(s.doc.toString())).between(
      0,
      s.doc.length,
      (_a, _b, m) => {
        result.push(m.spec.widget.toDOM({ dom }).textContent);
      },
    );
    return result;
  }
  const s = EditorState.create({ doc });
  assert.deepEqual(output(s), ["(1)", "Figure 1: Foo", "eq. 1", "fig. 1"]);
  assert.deepEqual(output(s.update({ selection: { anchor: 8 } }).state), [
    "Figure 1: Foo",
    "eq. 1",
    "fig. 1",
  ]);
  assert.deepEqual(
    output(
      s.update({ changes: { from: 6, insert: "$$ y $$ {#eq:y}\n" } }).state,
    ),
    ["(1)", "(2)", "Figure 1: Foo", "eq. 2", "fig. 1"],
  );
  assert.equal(s.doc.toString(), doc);
});
test("YAML lists and titles", () => {
  const i = build(
    "---\nfigureTitle: Illustration\nfigPrefix: [image, images]\n---\n" + doc,
    undefined,
    parse,
  );
  assert.equal(i.options.figPlural, "images");
  assert.equal(i.options.figCaption, "Illustration {n}: {text}");
});
