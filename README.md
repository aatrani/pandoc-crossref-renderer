# Pandoc Crossref Renderer

Local MIT-licensed Obsidian plugin for academic Markdown. The runtime uses Obsidian and its CodeMirror 6 modules. No network calls, account, external executable or background service. Only choosing a completion edits the note.

## Install and try it

For a guided regression test, copy [Obsidian-test.md](examples/Obsidian-test.md) and [orbit.svg](examples/orbit.svg) into the same vault folder. The note lists expected results for both views. `npm test` also checks its numbering, formatting, warnings and simulated edits.

1. Copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/pandoc-crossref-renderer/`. Alternatively extract the release zip inside `.obsidian/plugins/`.
2. Reload Obsidian and enable Pandoc Crossref Renderer under Community plugins.
3. Copy both files from [examples](examples/) into one vault folder. Open [Orbit.md](examples/Orbit.md) in Reading view, then Live Preview. Source mode remains literal.
4. Expect equations (1) through (3), Figure 1, Table 1, section 1.1 for Model and a compressed range of 1-3. The missing figure should be marked. Click a rendered number to jump. Hover for its identifier and source excerpt.
5. Put the cursor on a definition or reference to edit it. Move away to restore rendering. Reorder equations and check the forward references. Test undo, selection and a duplicate label. Type `@eq:` and choose an entry to insert a bracketed reference or complete one inside brackets.

## Syntax and settings

Use standalone dollar display math followed by `{#eq:key}` on the closing line or the next line. Use standalone `![Caption](path){#fig:key}`, a table caption line `: Caption {#tbl:key}` or `Table: Caption {#tbl:key}`, and ATX headings with optional trailing `{#sec:key}`. Unlabelled headings count. Heading levels use dotted decimal counters and reset descendants. A trailing `{-}` or `{.unnumbered}` skips a heading.

Use `[@fig:key]` or `[@eq:b; @eq:a]`. Groups sort numerically by category and compress runs of three or more integer numbers. Range endpoints link separately. Duplicate IDs resolve to the first occurrence. Ordinary bibliography citations stay literal.

Settings control individual categories, both views, missing-reference highlighting, prefixes, separators and caption templates. Use `{n}` for the number and `{text}` for caption text. Display math defaults to `({n})`. Inline math references default to `{n}` as in the tested filter. Set the inline template to `({n})` to show eq. (1). Reopen the note to refresh cached Reading sections after settings changes or edits elsewhere in the file.

Document YAML overrides plugin defaults for `eqnPrefix`, `figPrefix`, `tblPrefix`, `secPrefix` (string for singular or two-item list for singular and plural), `figureTitle`, `tableTitle`, `rangeDelim` and `pairDelim` (plain strings). Invalid YAML falls back to settings.

## Build and develop

### Verify a release

Starting with 0.4.1, the tag workflow rebuilds the JavaScript bundle and checks it against the tagged source before creating GitHub build provenance. Download the three individual release files into an empty directory. With the GitHub CLI installed, verify each file there.

~~~sh
gh attestation verify main.js --repo aatrani/pandoc-crossref-renderer
gh attestation verify styles.css --repo aatrani/pandoc-crossref-renderer
gh attestation verify manifest.json --repo aatrani/pandoc-crossref-renderer
~~~

### Local development

Use Node 24 and npm. Run `npm ci`, `npm test`, then `npm run build` from the repository root. The build type-checks and bundles to main.js. Copy the three install files into a test vault and reload after each build. The project uses the official API types and leaves Obsidian and CodeMirror external.

For integration testing run `PANDOC_TEST=1 npm test` on Linux with both executables on PATH. In Windows PowerShell use `$env:PANDOC_TEST=1; npm test` with Pandoc in the default WSL distribution and the filter in ~/.cabal/bin. The integration test compares plain text equation numbers, a figure caption and single and grouped references. The local test passed with Pandoc 3.1.3 and a filter built against 3.7.0.2, which reports an unsupported version combination. Use matching versions for production.

For PDF export from your manuscript directory, supply your own bibliography and installed TeX tools.

~~~sh
pandoc manuscript.md --filter pandoc-crossref --citeproc --bibliography=refs.bib --number-sections --pdf-engine=lualatex -o manuscript.pdf
~~~

The sample includes intentional unresolved references. SVG export may need an SVG converter.

## Scope and verification

The parser, counters, index and formatter are independent TypeScript modules in src. In Live Preview, prose edits parse the affected lines and map positions through CodeMirror changes. Selection changes use binary searches to reveal the relevant source ranges. Structural edits splice parsed tokens into the index, renumber affected categories and refresh dependent references. Two well-separated changes are parsed independently so moving an equation can skip the intervening text. Notes with more than 256 definitions and references combined use CodeMirror's visible ranges to limit widget creation. The index still covers the entire note.

Structural edits can still require a document-wide pass over token positions and lookups. Editing YAML, code delimiters or ambiguous multiline boundaries can trigger a full rebuild. Transactions with more than two simultaneous edits share one enclosing parse range.

Reading view uses the full active preview text when available and falls back to a shared vault read for other files. It skips fragments without labels, references or headings and seeks directly to each fragment's tokens by source line. It replaces eligible text in batches while skipping MathJax, links and code. Up to five preview snapshots and five full source builds are cached in memory. Editor changes, file modifications, renames, deletions and settings changes invalidate preview snapshots. See [benchmark notes](benchmark/README.md) for the WSL2 measurement method and results.

Automated coverage uses Node, CodeMirror state, simulated DOM fragments and an optional real filter. The guided note was also checked in Obsidian 1.15.1 on WSL2 with the default theme in Live Preview and Reading view. Checks included equation alignment, captions, navigation, completion, duplicate warnings, renumbering and undo. The note matched the original byte for byte after edits were reversed. PDF export, mobile, custom themes and unusually wide equations remain unverified. Alignment depends on adjacent math blocks in the rendered layout.

This is a line-based subset of [pandoc-crossref](https://lierdakil.github.io/pandoc-crossref/). It skips fenced code, inline backticks and initial YAML. Use simple plain-text captions and labels. Nested Markdown, escaped or split text nodes, block quotes, embeds, indented code, rich captions, multiline citations, mixed bibliography/reference clusters, suppressed prefixes, chapter numbering, custom templates, section offsets and external metadata files are outside the supported subset. A caption line is sufficient to define a table. The plugin does not validate the preceding table. Unclosed display math can hide later definitions. Reading view requires a file and section information. Numbering can differ from export with unsupported options.
