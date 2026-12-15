import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { build } from "../src/index.ts";
import { caption, format } from "../src/format.ts";
test("Pandoc filter output", { skip: !process.env.PANDOC_TEST }, () => {
  const input =
    "$$ x $$\n{#eq:a}\n\n$$ y $$ {#eq:b}\n\n$$ z $$ {#eq:c}\n\n![Foo](x.png){#fig:a}\n\n[@eq:a] [@eq:c; @eq:b; @eq:a] [@fig:a]";
  const p =
    process.platform === "win32"
      ? spawnSync(
          "wsl.exe",
          [
            "--exec",
            "sh",
            "-lc",
            "pandoc -F ~/.cabal/bin/pandoc-crossref -t plain",
          ],
          { input },
        )
      : spawnSync("pandoc", ["-F", "pandoc-crossref", "-t", "plain"], {
          input,
        });
  assert.equal(p.status, 0, String(p.stderr));
  const out = String(p.stdout).replace(/\s+/g, " "),
    i = build(input);
  for (const d of i.definitions)
    assert.ok(out.includes(caption(d, i.options)), out);
  assert.ok(
    out.includes(
      i.refs
        .map((r) =>
          format(r.ids, i)
            .map((p) => p.text)
            .join(""),
        )
        .join(" "),
    ),
    out,
  );
});
