import { type Definition, type Reference } from "./model.ts";
export function parse(source: string, fragment = false) {
  const defs: Definition[] = [],
    refs: Reference[] = [];
  const yaml = fragment
    ? null
    : source.match(/^---[ \t]*\r?\n[\s\S]*?^(?:---|\.\.\.)[ \t]*\r?$/m);
  const header = yaml?.index === 0 ? yaml[0] : "";
  const mask = (s: string) => s.replace(/[^\r\n]/g, "\u0000");
  const protectedSpans: { from: number; to: number }[] = [];
  function protect(s: string, _group: string, from: number) {
    protectedSpans.push({ from, to: from + s.length });
    return mask(s);
  }
  let body = mask(header) + source.slice(header.length);
  body = body
    .replace(
      /^ {0,3}(\x60{3,}|~{3,})[^\n]*(?:\n|$)[\s\S]*?(?:^ {0,3}\1[\x60~]*[ \t]*\r?$|(?![\s\S]))/gm,
      protect,
    )
    .replace(
      /(^|[^\x60])(\x60+)(?!\x60)[\s\S]*?[^\x60]\2(?!\x60)/g,
      (whole: string, prefix: string, ticks: string, offset: number) =>
        prefix +
        protect(whole.slice(prefix.length), ticks, offset + prefix.length),
    );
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
        if (label) {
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
    const fig = rest.match(/^ *!\[(.*)\]\(.+\)[ \t]*\{#(fig:[^\s{}]+)\}\s*$/);
    const tbl = rest.match(/^ *(?::|Table:)\s+(.*?)\s*\{#(tbl:[^\s{}]+)\}\s*$/);
    const h = rest.match(/^ {0,3}(#{1,6})\s+(.*)$/);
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
    if (h && !/\{(?:[^}]*\.unnumbered|-)\}\s*$/.test(s)) {
      const id = h[2].match(/\{#(sec:[^\s{}]+)\}\s*$/)?.[1] ?? "";
      add(
        "sec",
        id,
        s.slice(h[0].indexOf(h[2]), id ? s.lastIndexOf("{") : undefined),
        base,
        id ? s.lastIndexOf("{") : s.length,
        h[1].length,
      );
    }
    for (const m of rest.matchAll(
      /\[@(?:eq|fig|tbl|sec):[^\s;[\]\0]+(?:\s*;\s*@(?:eq|fig|tbl|sec):[^\s;[\]\0]+)*\]/g,
    )) {
      if (rest[m.index - 1] === "\\") continue;
      const from = base + m.index;
      refs.push({
        raw: m[0],
        from,
        to: from + m[0].length,
        line,
        ids: m[0].slice(2, -1).split(/\s*;\s*@/),
      });
    }
  }
  if (math >= 0) protectedSpans.push({ from: math, to: source.length });
  return { defs, refs, header, protectedSpans, unclosed: math >= 0 };
}
