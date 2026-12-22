import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { build } from "../src/index.ts";
import { caption, format } from "../src/format.ts";
test("Pandoc filter output", { skip: !process.env.PANDOC_TEST }, () => {
  const input =
    "$$ x $$\n{#eq:a}\n\n$$ y $$ {#eq:b}\n\n$$ z $$ {#eq:c}\n\n![Foo](x.png){#fig:a}\n\n[@eq:a] [@eq:c; @eq:b; @eq:a] [@fig:a]";
  const out = run(input),
    i = build(input);
  for (const d of i.definitions)
    assert.ok(out.includes(caption(d, i.options)), out);
  assert.ok(
    out.includes(
      i.refs
        .map((r) =>
          format(r.ids, i, r.styles)
            .map((p) => p.text)
            .join(""),
        )
        .join(" "),
    ),
    out,
  );
});

function execute(script, input) {
  if (process.env.PANDOC_BIN && process.env.CROSSREF_BIN) {
    const [command, args] =
      script === "pandoc --version"
        ? [process.env.PANDOC_BIN, ["--version"]]
        : script === '"$filter" --version'
          ? [process.env.CROSSREF_BIN, ["--version"]]
          : [process.env.PANDOC_BIN, ["-F", process.env.CROSSREF_BIN, "-t", "plain", "--wrap=none"]];
    return checked(spawnSync(command, args, { input, encoding: "utf8", timeout: 30000 }));
  }
  const args = [
    process.platform === "win32" ? "-lc" : "-c",
    'filter=$(command -v pandoc-crossref || printf "%s" "$HOME/.cabal/bin/pandoc-crossref"); ' +
      script,
  ];
  const win = process.platform === "win32";
  const p = spawnSync(
    win ? "wsl.exe" : "sh",
    win ? ["--exec", "sh", ...args] : args,
    { input, encoding: "utf8", timeout: 30000 },
  );
  return checked(p);
}
function checked(p) {
  assert.ifError(p.error);
  assert.equal(p.status, 0, p.stderr);
  assert.doesNotMatch(p.stderr, /not supported|undefined cross-reference/i);
  return p.stdout.replace(/\s+/g, " ").trim();
}
function run(input) {
  return execute('pandoc -F "$filter" -t plain --wrap=none', input);
}
test(
  "Pandoc and filter meet the tested requirements",
  { skip: !process.env.PANDOC_TEST },
  () => {
    const version = execute("pandoc --version").match(/^pandoc ([\d.]+)/)?.[1];
    const filter = execute('"$filter" --version');
    const match = filter.match(
      /pandoc-crossref v([\d.]+).*built with Pandoc v([\d.]+)/,
    );
    assert.ok(match, filter);
    assert.equal(
      match[2],
      version,
      "Filter built against a different Pandoc version",
    );
    assert.ok(
      version.localeCompare("3.14", "en", { numeric: true }) >= 0,
      version,
    );
    assert.ok(
      match[1].localeCompare("0.3.26", "en", { numeric: true }) >= 0,
      filter,
    );
  },
);
import { parse } from "yaml";
import { showSection } from "../src/number.ts";
test(
  "Pandoc chapter, section, automatic math and reference parity",
  { skip: !process.env.PANDOC_TEST },
  () => {
    const input = `---
chapters: true
autoEqnLabels: true
numberSections: true
sectionsDepth: 1
---

# Abstract {-}

# Start

## Sub {#sec:sub}

$$ x $$

$$ y $$ {#eq:y}

# Aside {.unnumbered}

$$ z $$ {#eq:z}

# End

$$ w $$ {#eq:w}

[@Eq:y] [-@eq:w] [@sec:sub] [-@eq:y; -@eq:z]`;
    const i = build(input, undefined, parse);
    const expected = i.definitions.map((d) =>
      d.kind === "sec"
        ? (showSection(d, i.numbering) ? d.num + " " : "") + d.title
        : d.title + " " + caption(d, i.options),
    );
    for (const r of i.refs)
      expected.push(
        format(r.ids, i, r.styles)
          .map((p) => p.text)
          .join(""),
      );
    assert.equal(run(input), expected.join(" "));
  },
);
test(
  "Pandoc automatic anchors, figure width, prefixes and range separators",
  { skip: !process.env.PANDOC_TEST },
  () => {
    const input = `---
chapters: true
numberSections: true
sectionsDepth: -1
autoSectionLabels: true
chapDelim: "/"
titleDelim: "!"
refDelim: ";"
lastDelim: "&"
pairDelim: "+"
eqnPrefix: [E, Two, Many]
---

# Start {#start}

## Next Step

![Test](x){#fig:t width=50%}

$$ 1 $$ {#eq:1}

$$ 2 $$ {#eq:2}

$$ 3 $$ {#eq:3}

$$ 4 $$ {#eq:4}

$$ 5 $$ {#eq:5}

[@sec:start] [@sec:next-step] [@eq:1; @eq:2] [@eq:1; @eq:3; @eq:5] [@eq:1; @eq:2; @eq:3; @eq:5] [@fig:t; @eq:2]`;
    const i = build(input, undefined, parse);
    const expected = i.definitions.map((d) => {
      if (d.kind === "sec") return d.num + " " + d.title;
      if (d.kind === "fig") return "[" + caption(d, i.options) + "]";
      return d.title + " " + caption(d, i.options);
    });
    for (const r of i.refs)
      expected.push(
        format(r.ids, i, r.styles)
          .map((p) => p.text)
          .join(""),
      );
    assert.equal(run(input), expected.join(" "));
  },
);

test(
  "listings, Setext headings and multiline references match the filter",
  { skip: !process.env.PANDOC_TEST },
  () => {
    const input = readFileSync(
      new URL("../examples/Listing-test.md", import.meta.url),
      "utf8",
    );
    const i = build(input, undefined, parse);
    const labels = i.definitions
      .filter((d) => d.kind === "lst")
      .map((d) => caption(d, i.options));
    const refs = i.refs.map((r) =>
      format(r.ids, i, r.styles)
        .map((p) => p.text)
        .join(""),
    );
    assert.equal(
      run(input),
      `Check the numbered examples below. Methods ${labels[0]} x = 1 ${labels[1]} y = 2 ${refs[0]} and ${refs[1]} in ${refs[2]}. Compare ${refs[3]}.`,
    );
  },
);
import { readFileSync } from "node:fs";
