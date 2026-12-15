import { type Definition, type Reference } from "./model.ts";
export function frontmatter(source: string) {
  const match = source.match(
    /^---[ \t]*\r?\n[\s\S]*?^(?:---|\.\.\.)[ \t]*\r?$/m,
  );
  return match?.index === 0 ? match[0] : "";
}
export function parse(
  source: string,
  fragment = false,
  auto = false,
  header = fragment ? "" : frontmatter(source),
  autoSections = false,
  codeCaptions = false,
) {
  const defs: Definition[] = [],
    refs: Reference[] = [];

  const mask = (s: string) => s.replace(/[^\r\n]/g, "\u0000");
  const protectedSpans: { from: number; to: number }[] = [];
  function protect(s: string, _group: string, from: number) {
    protectedSpans.push({ from, to: from + s.length });
    return mask(s);
  }
  const fences = new Map<number, string>();
  const fenceEnds = new Set<number>();
  let body = mask(header) + source.slice(header.length);
  body = body
    .replace(
      /^ {0,3}(\x60{3,}|~{3,})[^\n]*(?:\n|$)[\s\S]*?(?:^ {0,3}\1[\x60~]*[ \t]*\r?$|(?![\s\S]))/gm,
      (block: string, ticks: string, from: number) => {
        fences.set(from, block.split("\n", 1)[0].trimEnd());
        fenceEnds.add(from + block.length - Number(block.endsWith("\r")));
        return protect(block, ticks, from);
      },
    )
    .replace(
      /(^|[^\x60])(\x60+)(?!\x60)[\s\S]*?[^\x60]\2(?!\x60)/g,
      (whole: string, prefix: string, ticks: string, offset: number) =>
        prefix +
        protect(whole.slice(prefix.length), ticks, offset + prefix.length),
    );
  const anchors = new Set<string>();
  const lines = body.split("\n");
  let offset = 0,
    math = -1,
    close = -1;
  for (let line = 0; line < lines.length; line++) {
    const s = lines[line].replace(/\r$/, "");
    const base = offset;
    offset += lines[line].length + 1;
    function add(
      kind: Definition["kind"],
      id: string,
      title: string,
      start: number,
      from: number,
      level = 0,
    ) {
      defs.push({
        kind,
        id,
        title: title.trim(),
        start,
        from: base + from,
        to: base + s.length,
        raw: source.slice(base + from, base + s.length),
        line,
        level,
        num: "",
      });
    }
    const fence = fences.get(base);
    if (fence && math < 0) {
      const id = fence.match(/(?:\{|\s)#(lst:[^\s{}]+)/)?.[1];
      const title = fence.match(/\bcaption=(?:"([^"]+)"|'([^']+)')/);
      if (id && title && fence.includes("{")) {
        add("lst", id, title[1] ?? title[2], base, fence.indexOf("{"));
        defs[defs.length - 1].fenced = true;
      }
    }
    if (codeCaptions && math < 0) {
      const cap = s.match(/^ *(?:Listing)?:\s+(.+?)\s*\{#(lst:[^\s{}]+)\}\s*$/);
      if (cap) {
        const next =
          offset +
          (body.slice(offset).match(/^(?:[ \t]*\r?\n)*/)?.[0].length ?? 0);
        const prev =
          base - (body.slice(0, base).match(/\s*$/)?.[0].length ?? 0);
        if (fences.has(next) || fenceEnds.has(prev))
          add("lst", cap[2], cap[1], base, 0);
      }
    }
    let rest = s;
    for (const m of s.matchAll(/\$\$/g)) {
      if (s[m.index - 1] === "\\") continue;
      if (math < 0) math = base + m.index;
      else {
        close = base + m.index + 2;
        if (math < base) protectedSpans.push({ from: math, to: close });
        const label = body
          .slice(close)
          .match(/^[ \t]*(?:\r?\n[ \t]*)?\{#(eq:[^\s{}]+)\}[ \t]*(?=\r?\n|$)/);
        if (
          !label &&
          auto &&
          !s.slice(close - base).trim() &&
          !source.slice(source.lastIndexOf("\n", math - 1) + 1, math).trim()
        ) {
          defs.push({
            kind: "eq",
            id: "",
            title: source.slice(math + 2, close - 2).trim(),
            start: math,
            from: close,
            to: close,
            raw: "",
            line,
            level: 0,
            num: "",
          });
        } else if (label) {
          const from = close + label[0].indexOf("{");
          defs.push({
            kind: "eq",
            id: label[1],
            title: source.slice(math + 2, close - 2).trim(),
            start: math,
            from,
            to: close + label[0].length,
            raw: label[0].trimStart(),
            line: line + Number(label[0].includes("\n")),
            level: 0,
            num: "",
          });
        }
        math = -1;
      }
    }
    if (math >= 0) continue;
    if (close > base)
      rest = mask(s.slice(0, close - base)) + s.slice(close - base);
    const fig = rest.match(
      /^ *!\[(.*)\]\(.+\)[ \t]*\{#(fig:[^\s{}]+)(?:\s+[^{}]*)?\}\s*$/,
    );
    const tbl = rest.match(/^ *(?::|Table:)\s+(.*?)\s*\{#(tbl:[^\s{}]+)\}\s*$/);
    const underline = lines[line + 1]?.match(/^ {0,3}(=+|-+)\s*$/);
    const setext =
      underline &&
      /^ {0,3}[^\s\0#>|]/.test(rest) &&
      !fig &&
      !tbl &&
      !/^[-=]+\s*$/.test(rest);
    const h =
      rest.match(/^ {0,3}(#{1,6})\s+(.*)$/) ??
      (setext ? [rest, underline[1][0] === "=" ? "#" : "##", rest] : null);
    if (fig)
      add(
        "fig",
        fig[2],
        source.slice(base + s.indexOf("[") + 1, base + s.lastIndexOf("](")),
        base,
        s.lastIndexOf("{"),
      );
    if (tbl)
      add(
        "tbl",
        tbl[2],
        source
          .slice(base, base + s.lastIndexOf("{"))
          .replace(/^ *(?:Table)?:\s*/, ""),
        base,
        0,
      );
    if (h) {
      const attrs =
        h[2]
          .match(/\{([^{}]*)\}\s*$/)?.[1]
          ?.trim()
          .split(/\s+/) ?? [];
      const skip = attrs.includes(".unnumbered") || attrs.includes("-");
      const explicit = attrs.find((a) => a.startsWith("#"))?.slice(1);
      const from =
        skip || explicit?.startsWith("sec:") || (autoSections && explicit)
          ? s.lastIndexOf("{")
          : s.length;
      const title = s.slice(s.length - h[2].length, from);
      let id = explicit?.startsWith("sec:") ? explicit : "";
      if (autoSections) {
        const slug =
          title
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\p{N}_.\s-]/gu, "")
            .replace(/^[^\p{L}]+/u, "")
            .trim()
            .replace(/\s+/g, "-") || "section";
        let key = explicit || slug;
        if (!explicit)
          for (let suffix = 1; anchors.has(key); suffix++)
            key = slug + "-" + suffix;
        anchors.add(key);
        id = id || "sec:" + key;
      }
      if (skip) id = "";
      add("sec", id, title, base, from, h[1].length);
      if (skip) defs[defs.length - 1].unnumbered = true;
    }
    const width = rest.length;
    if (/\[-?@[^\[\]]*$/.test(rest) && /;\s*$/.test(rest)) {
      let next = line + 1;
      while (next < lines.length && /^\s*-?@/.test(lines[next])) {
        rest +=
          (lines[next - 1].endsWith("\r") ? "\r\n" : "\n") +
          lines[next].replace(/\r$/, "");
        if (!/;\s*$/.test(lines[next++])) break;
      }
    }
    for (const m of rest.matchAll(
      /\[-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[^\s;[\]\0]+(?:\s*;\s*-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[^\s;[\]\0]+)*\]/g,
    )) {
      if (m.index >= width || rest[m.index - 1] === "\\") continue;
      const from = base + m.index;
      const items = m[0].slice(1, -1).split(/\s*;\s*/);
      const styles = items.map((t) =>
        t.startsWith("-") ? "silent" : /^@[A-Z]/.test(t) ? "capital" : "",
      );
      refs.push({
        raw: m[0],
        from,
        to: from + m[0].length,
        line,
        ids: items.map((t) =>
          t.replace(/^-?@/, "").replace(/^./, (c) => c.toLowerCase()),
        ),
        ...(styles.some(Boolean) ? { styles } : {}),
      });
    }
  }
  if (math >= 0) protectedSpans.push({ from: math, to: source.length });
  return { defs, refs, header, protectedSpans, unclosed: math >= 0 };
}
