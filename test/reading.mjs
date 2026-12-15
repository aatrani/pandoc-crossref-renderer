import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "./dom.mjs";
import { build } from "../src/index.ts";
import { candidate, reading } from "../src/reading.ts";
import { ReadingCache } from "../src/reading-cache.ts";

test("concurrent preview fragments share a single read and index", async () => {
  const cache = new ReadingCache();
  const file = { path: "note.md", stat: { mtime: 1, size: 20 } };
  let reads = 0,
    builds = 0;
  const get = () =>
    cache.get(
      file,
      async () => {
        reads++;
        return "$$ x $$ {#eq:a}";
      },
      (s) => {
        builds++;
        return build(s);
      },
    );
  const results = await Promise.all(Array.from({ length: 100 }, get));
  assert.ok(results.every((r) => r === results[0]));
  assert.equal(get(), results[0]);
  assert.deepEqual([reads, builds], [1, 1]);
  file.stat.mtime++;
  assert.notEqual(await get(), results[0]);
  cache.clear();
  await get();
  assert.deepEqual([reads, builds], [3, 3]);
});

test("an obsolete read cannot overwrite newer in-memory text", async () => {
  const cache = new ReadingCache();
  const file = { path: "a", stat: { mtime: 1, size: 2 } };
  const delayed = Promise.withResolvers();
  const old = cache.get(file, () => delayed.promise, build);
  cache.invalidate(file.path);
  const latest = cache.get(file, () => "[@fig:x]", build);
  delayed.resolve("old");
  assert.equal(await old, undefined);
  assert.equal(
    cache.get(file, () => assert.fail(), build),
    latest,
  );
  assert.ok(latest.index.missing.has("fig:x"));
  cache.invalidate(file.path);
  await assert.rejects(
    cache.get(
      file,
      async () => {
        throw Error("read error");
      },
      build,
    ),
  );
  assert.equal(cache.get(file, () => "ok", build).source, "ok");
});

test("batched text replacements preserve duplicate order, excluded trees and table punctuation", () => {
  const doc = new JSDOM().window.document;
  const root = doc.body;
  root.innerHTML = "<p>Plain text</p>";
  assert.equal(candidate(root), false);
  root.innerHTML = "<h1>Start</h1>";
  assert.equal(candidate(root), true);
  const source =
    "# Start\n$$ x $$ {#eq:a}\n$$ y $$ {#eq:a}\n: A (B) + C? {#tbl:z}\n[@eq:a], [@eq:a] and [@tbl:z].";
  root.innerHTML +=
    "<p><span class='math-block'>x</span>{#eq:a}</p><p><span class='math-block'>y</span>{#eq:a}</p><p>: A (B) + C? {#tbl:z}</p><p><code>[@eq:a]</code><a>[@tbl:z]</a><mjx-container>[@eq:a]</mjx-container></p><p>[@eq:a], [@eq:a] and [@tbl:z].</p>";
  reading(root, build(source), 0, 4, () => {});
  assert.deepEqual(
    [...root.querySelectorAll(".pcr-row .pcr-eq")].map((e) => e.textContent),
    ["(1) ⚠", "(2) ⚠"],
  );
  assert.equal(
    root.querySelector(".pcr-tbl").textContent,
    "Table 1: A (B) + C?",
  );
  assert.equal(root.lastChild.textContent, "eq. 1, eq. 1 and tbl. 1.");
  assert.equal(root.querySelector("code").textContent, "[@eq:a]");
  assert.equal(root.querySelector("mjx-container").textContent, "[@eq:a]");
  assert.equal(root.querySelector("h1").textContent, "1 Start");
});

test("standalone equation alignment only runs for separate label paragraphs", () => {
  const root = new JSDOM(
    "<p>{#eq:z}</p><p><span class='math-block'>x</span>{#eq:x}</p>",
  ).window.document.body;
  const seen = [];
  reading(
    root,
    build("$$ z $$\n{#eq:z}\n$$ x $$ {#eq:x}"),
    0,
    2,
    () => {},
    (el) => seen.push(el.title),
  );
  assert.deepEqual(seen, ["eq:z"]);
});
