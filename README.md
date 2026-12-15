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

Document YAML overrides plugin defaults for `eqnPrefix`, `figPrefix`, `tblPrefix`, `secPrefix` (one string for all counts or a list indexed by reference count, repeating the last entry), `figureTitle`, `tableTitle`, `rangeDelim` and `pairDelim` (plain strings). Invalid YAML falls back to settings.

The preview accepts plain strings for `chapDelim`, `titleDelim`, `refDelim` and `lastDelim`. The reference separators apply after consecutive numbers are compressed into ranges. Use literal spaces in quoted separators where needed. Figure IDs may be followed by attributes such as `{#fig:orbit width=50%}`. The preview recognizes the caption and leaves image sizing to Obsidian.

Set `autoSectionLabels: true` to reference plain ATX headings by slug. For example, `## Next Step` becomes `[@sec:next-step]` and a second occurrence becomes `[@sec:next-step-1]`. Explicit identifiers such as `{#methods}` become `[@sec:methods]`. Prefer explicit IDs for headings with complex formatting or punctuation.

### Code listings and multiline references

Use fenced code with an identifier and quoted caption on the opener. Both backtick and tilde fences are supported.

~~~~markdown
~~~{#lst:add .python caption="Add numbers"}
x = 1
~~~
~~~~

Alternatively set `codeBlockCaptions: true` in YAML and put `Listing: Add numbers {#lst:add}` or `: Add numbers {#lst:add}` immediately before or after a fenced block, optionally separated by blank lines. Use one caption per block. Customize `listingTitle` and `lstPrefix` or change the listing controls in settings. Code contents remain literal.

Single-line Setext headings underlined with equals signs or hyphens support section labels. Bracketed cross-references may wrap after a semicolon. See [the test note](examples/Listing-test.md) for both listing forms and a wrapped group.

On Linux or WSL with a graphical session, Obsidian and Node on PATH, run `bash benchmark/obsidian-smoke.sh` after building. It opens a temporary vault in a separate profile, checks the rendered labels in Live Preview and Reading view, compares the source, then closes the test instance. The temporary files remain available for inspection.

### Numbering and reference examples

Use `[-@eq:energy]` for the number alone and `[@Eq:energy]` to capitalize the configured prefix. With defaults these render as `1` and `Eq. 1`. The same forms work for figures, tables and sections. Identifier suffixes remain case-sensitive.

~~~yaml
---
chapters: true
chaptersDepth: 1
numberSections: true
sectionsDepth: 2
autoEqnLabels: true
---
~~~

- With chapters enabled, equations, figures and tables restart at each chapter. Set `chaptersDepth` to 2 to include subsections such as `1.2.1`.
- The preview keeps numbering all headings when no numbering options are supplied. Set `numberSections: false` to hide heading numbers while keeping numbered section references. With `numberSections: true`, the default depth follows `chaptersDepth`. Set `sectionsDepth` to 0 for that behavior or -1 for every level. Avoid also passing `--number-sections` when the filter numbers headings.
- Headings ending in `{-}` or `{#sec:preface .unnumbered}` do not advance counters or provide numbered cross-references. A heading below the display depth still supports references.
- By default, omit the equation label to skip numbering. With `autoEqnLabels: true`, standalone dollar display equations without labels also count. Only explicitly labelled equations can be referenced.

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

### Compatibility test requirements

The Obsidian plugin requires Obsidian 1.6.0 or newer. Pandoc and its filter are optional external tools for export and integration tests. The build and test environment uses Node.js 24 or newer with npm. No Python packages are required.

The reference environment uses [Pandoc 3.14](https://github.com/jgm/pandoc/releases/tag/3.14) and [pandoc-crossref v0.3.26b](https://github.com/lierdakil/pandoc-crossref/releases/tag/v0.3.26b). This filter reports version 0.3.26 and was built with Pandoc 3.14. The integration suite accepts these or newer versions and checks that the filter build version matches the running Pandoc exactly. The compatibility workflow pins both Linux x64 release archives and checks their SHA-256 digests.

Run `PANDOC_TEST=1 npm test` on Linux or `$env:PANDOC_TEST=1; npm test` in Windows PowerShell. On Windows the tests use the default WSL distribution. Put Pandoc on PATH. Tests look for pandoc-crossref on PATH first and fall back to `~/.cabal/bin/pandoc-crossref`. If using the fallback for the export command below, replace `--filter pandoc-crossref` with `--filter ~/.cabal/bin/pandoc-crossref` in your Linux shell.

The suite checks version compatibility and compares plain-text output for equations, sections, chapter resets, automatic labels, figure captions, grouped references and custom delimiters. Running without PANDOC_TEST skips the external checks.

For PDF export from your manuscript directory, supply your own bibliography and installed TeX tools.

~~~sh
pandoc manuscript.md --filter pandoc-crossref --citeproc --bibliography=refs.bib --number-sections --pdf-engine=lualatex -o manuscript.pdf
~~~

The sample includes intentional unresolved references. SVG export may need an SVG converter.

## Scope and verification

The parser, counters, index and formatter are independent TypeScript modules in src. In Live Preview, prose edits parse the affected lines and map positions through CodeMirror changes. Selection changes use binary searches to reveal the relevant source ranges. Structural edits splice parsed tokens into the index, renumber affected categories and refresh dependent references. Two well-separated changes are parsed independently so moving an equation can skip the intervening text. Notes without multiline references or fenced caption widgets and with more than 256 definitions and references combined use CodeMirror's visible ranges to limit widget creation. The index still covers the entire note.

Structural edits can still require a document-wide pass over token positions and lookups. Changing definitions in chapter mode or editing headings with custom numbering can trigger a full rebuild. Editing YAML, code delimiters or ambiguous multiline boundaries can trigger a full rebuild. Transactions with more than two simultaneous edits share one enclosing parse range.

Reading view uses the full active preview text when available and falls back to a shared vault read for other files. It skips fragments without labels, references or headings and seeks directly to each fragment's tokens by source line. It replaces eligible text in batches while skipping MathJax, links and code. Up to five preview snapshots and five full source builds are cached in memory. Editor changes, file modifications, renames, deletions and settings changes invalidate preview snapshots. See [benchmark notes](benchmark/README.md) for the WSL2 measurement method and results.

Automated coverage uses Node, CodeMirror state, simulated DOM fragments and an optional real filter. The guided note was also checked in Obsidian 1.15.1 on WSL2 with the default theme in Live Preview and Reading view. Checks included equation alignment, captions, navigation, completion, duplicate warnings, renumbering and undo. The note matched the original byte for byte after edits were reversed. PDF export, mobile, custom themes and unusually wide equations remain unverified. Alignment depends on adjacent math blocks in the rendered layout.

This is a line-based subset of [pandoc-crossref](https://lierdakil.github.io/pandoc-crossref/). It skips fenced code, inline backticks and initial YAML. Use simple plain-text captions and labels. Nested Markdown, escaped or split text nodes, block quotes, embeds, indented code, rich captions, arbitrary citation line breaks, mixed bibliography/reference clusters, custom templates, section offsets and external metadata files are outside the supported subset. A caption line is sufficient to define a table. The plugin does not validate the preceding table. Unclosed display math can hide later definitions. Reading view requires a file and section information. Numbering can differ from export with unsupported options.
