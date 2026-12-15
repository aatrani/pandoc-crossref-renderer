"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => Renderer
});
module.exports = __toCommonJS(main_exports);
var import_obsidian4 = require("obsidian");

// src/alignment.ts
function alignEquation(el) {
  const Resize = el.ownerDocument.defaultView?.ResizeObserver;
  if (!Resize) return () => {
  };
  let target = null;
  let offset = 0;
  const observer = new Resize(() => {
    const parent = el.parentElement;
    if (!parent || !el.isConnected) return;
    const math = parent.matches(".cm-line") ? parent.querySelector(".math-block") ?? parent.previousElementSibling?.closest(".math-block") : parent.parentElement?.previousElementSibling?.querySelector(
      ".math-block"
    );
    if (!math) return;
    if (math !== target) {
      if (target) observer.unobserve(target);
      target = math;
      observer.observe(math);
    }
    const box = math.getBoundingClientRect();
    const label2 = el.getBoundingClientRect();
    if (!box.height || !label2.height) return;
    const delta = box.top - label2.top + (box.height - label2.height) / 2;
    if (Math.abs(delta) < 0.25) return;
    offset += delta;
    el.style.transform = `translateY(${offset}px)`;
  });
  observer.observe(el);
  return () => observer.disconnect();
}

// src/model.ts
var kinds = ["eq", "fig", "tbl", "lst", "sec"];
var defaults = {
  eq: true,
  fig: true,
  tbl: true,
  lst: true,
  lstPrefix: "lst.",
  lstPlural: "lsts.",
  lstCaption: "Listing {n}: {text}",
  sec: true,
  live: true,
  reading: true,
  warn: true,
  eqPrefix: "eq.",
  eqPlural: "eqns.",
  figPrefix: "fig.",
  figPlural: "figs.",
  tblPrefix: "tbl.",
  tblPlural: "tbls.",
  secPrefix: "sec.",
  secPlural: "secs.",
  equation: "({n})",
  eqRef: "{n}",
  figCaption: "Figure {n}: {text}",
  tblCaption: "Table {n}: {text}",
  range: "-",
  pair: ", "
};
var kindOf = (id) => id.split(":")[0];

// src/parse.ts
function frontmatter(source) {
  const match = source.match(
    /^---[ \t]*\r?\n[\s\S]*?^(?:---|\.\.\.)[ \t]*\r?$/m
  );
  return match?.index === 0 ? match[0] : "";
}
function parse(source, fragment = false, auto = false, header = fragment ? "" : frontmatter(source), autoSections = false, codeCaptions = false) {
  const defs = [], refs = [];
  const mask = (s) => s.replace(/[^\r\n]/g, "\0");
  const protectedSpans = [];
  function protect(s, _group, from) {
    protectedSpans.push({ from, to: from + s.length });
    return mask(s);
  }
  const fences = /* @__PURE__ */ new Map();
  const fenceEnds = /* @__PURE__ */ new Set();
  let body = mask(header) + source.slice(header.length);
  body = body.replace(
    /^ {0,3}(\x60{3,}|~{3,})[^\n]*(?:\n|$)[\s\S]*?(?:^ {0,3}\1[\x60~]*[ \t]*\r?$|(?![\s\S]))/gm,
    (block, ticks, from) => {
      fences.set(from, block.split("\n", 1)[0].trimEnd());
      fenceEnds.add(from + block.length - Number(block.endsWith("\r")));
      return protect(block, ticks, from);
    }
  ).replace(
    /(^|[^\x60])(\x60+)(?!\x60)[\s\S]*?[^\x60]\2(?!\x60)/g,
    (whole, prefix, ticks, offset2) => prefix + protect(whole.slice(prefix.length), ticks, offset2 + prefix.length)
  );
  const anchors = /* @__PURE__ */ new Set();
  const lines = body.split("\n");
  let offset = 0, math = -1, close = -1;
  for (let line = 0; line < lines.length; line++) {
    let add2 = function(kind, id, title, start2, from, level = 0) {
      defs.push({
        kind,
        id,
        title: title.trim(),
        start: start2,
        from: base + from,
        to: base + s.length,
        raw: source.slice(base + from, base + s.length),
        line,
        level,
        num: ""
      });
    };
    var add = add2;
    const s = lines[line].replace(/\r$/, "");
    const base = offset;
    offset += lines[line].length + 1;
    const fence = fences.get(base);
    if (fence && math < 0) {
      const id = fence.match(/(?:\{|\s)#(lst:[^\s{}]+)/)?.[1];
      const title = fence.match(/\bcaption=(?:"([^"]+)"|'([^']+)')/);
      if (id && title && fence.includes("{")) {
        add2("lst", id, title[1] ?? title[2], base, fence.indexOf("{"));
        defs[defs.length - 1].fenced = true;
      }
    }
    if (codeCaptions && math < 0) {
      const cap = s.match(/^ *(?:Listing)?:\s+(.+?)\s*\{#(lst:[^\s{}]+)\}\s*$/);
      if (cap) {
        const next = offset + (body.slice(offset).match(/^(?:[ \t]*\r?\n)*/)?.[0].length ?? 0);
        const prev = base - (body.slice(0, base).match(/\s*$/)?.[0].length ?? 0);
        if (fences.has(next) || fenceEnds.has(prev))
          add2("lst", cap[2], cap[1], base, 0);
      }
    }
    let rest = s;
    for (const m of s.matchAll(/\$\$/g)) {
      if (s[m.index - 1] === "\\") continue;
      if (math < 0) math = base + m.index;
      else {
        close = base + m.index + 2;
        if (math < base) protectedSpans.push({ from: math, to: close });
        const label2 = body.slice(close).match(/^[ \t]*(?:\r?\n[ \t]*)?\{#(eq:[^\s{}]+)\}[ \t]*(?=\r?\n|$)/);
        if (!label2 && auto && !s.slice(close - base).trim() && !source.slice(source.lastIndexOf("\n", math - 1) + 1, math).trim()) {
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
            num: ""
          });
        } else if (label2) {
          const from = close + label2[0].indexOf("{");
          defs.push({
            kind: "eq",
            id: label2[1],
            title: source.slice(math + 2, close - 2).trim(),
            start: math,
            from,
            to: close + label2[0].length,
            raw: label2[0].trimStart(),
            line: line + Number(label2[0].includes("\n")),
            level: 0,
            num: ""
          });
        }
        math = -1;
      }
    }
    if (math >= 0) continue;
    if (close > base)
      rest = mask(s.slice(0, close - base)) + s.slice(close - base);
    const fig = rest.match(
      /^ *!\[(.*)\]\(.+\)[ \t]*\{#(fig:[^\s{}]+)(?:\s+[^{}]*)?\}\s*$/
    );
    const tbl = rest.match(/^ *(?::|Table:)\s+(.*?)\s*\{#(tbl:[^\s{}]+)\}\s*$/);
    const underline = lines[line + 1]?.match(/^ {0,3}(=+|-+)\s*$/);
    const setext = underline && /^ {0,3}[^\s\0#>|]/.test(rest) && !fig && !tbl && !/^[-=]+\s*$/.test(rest);
    const h = rest.match(/^ {0,3}(#{1,6})\s+(.*)$/) ?? (setext ? [rest, underline[1][0] === "=" ? "#" : "##", rest] : null);
    if (fig)
      add2(
        "fig",
        fig[2],
        source.slice(base + s.indexOf("[") + 1, base + s.lastIndexOf("](")),
        base,
        s.lastIndexOf("{")
      );
    if (tbl)
      add2(
        "tbl",
        tbl[2],
        source.slice(base, base + s.lastIndexOf("{")).replace(/^ *(?:Table)?:\s*/, ""),
        base,
        0
      );
    if (h) {
      const attrs = h[2].match(/\{([^{}]*)\}\s*$/)?.[1]?.trim().split(/\s+/) ?? [];
      const skip = attrs.includes(".unnumbered") || attrs.includes("-");
      const explicit = attrs.find((a) => a.startsWith("#"))?.slice(1);
      const from = skip || explicit?.startsWith("sec:") || autoSections && explicit ? s.lastIndexOf("{") : s.length;
      const title = s.slice(s.length - h[2].length, from);
      let id = explicit?.startsWith("sec:") ? explicit : "";
      if (autoSections) {
        const slug = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_.\s-]/gu, "").replace(/^[^\p{L}]+/u, "").trim().replace(/\s+/g, "-") || "section";
        let key = explicit || slug;
        if (!explicit)
          for (let suffix = 1; anchors.has(key); suffix++)
            key = slug + "-" + suffix;
        anchors.add(key);
        id = id || "sec:" + key;
      }
      if (skip) id = "";
      add2("sec", id, title, base, from, h[1].length);
      if (skip) defs[defs.length - 1].unnumbered = true;
    }
    const width = rest.length;
    if (/\[-?@[^\[\]]*$/.test(rest) && /;\s*$/.test(rest)) {
      let next = line + 1;
      while (next < lines.length && /^\s*-?@/.test(lines[next])) {
        rest += (lines[next - 1].endsWith("\r") ? "\r\n" : "\n") + lines[next].replace(/\r$/, "");
        if (!/;\s*$/.test(lines[next++])) break;
      }
    }
    for (const m of rest.matchAll(
      /\[-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[^\s;[\]\0]+(?:\s*;\s*-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[^\s;[\]\0]+)*\]/g
    )) {
      if (m.index >= width || rest[m.index - 1] === "\\") continue;
      const from = base + m.index;
      const items = m[0].slice(1, -1).split(/\s*;\s*/);
      const styles = items.map(
        (t) => t.startsWith("-") ? "silent" : /^@[A-Z]/.test(t) ? "capital" : ""
      );
      refs.push({
        raw: m[0],
        from,
        to: from + m[0].length,
        line,
        ids: items.map(
          (t) => t.replace(/^-?@/, "").replace(/^./, (c) => c.toLowerCase())
        ),
        ...styles.some(Boolean) ? { styles } : {}
      });
    }
  }
  if (math >= 0) protectedSpans.push({ from: math, to: source.length });
  return { defs, refs, header, protectedSpans, unclosed: math >= 0 };
}

// src/number.ts
function numberDefinitions(input, config) {
  const counts = { eq: 0, fig: 0, tbl: 0, lst: 0 }, levels = [];
  return input.map((d) => {
    if (d.unnumbered) return d;
    if (d.kind !== "sec")
      return {
        ...d,
        num: [...levels.slice(0, config.chaptersDepth), ++counts[d.kind]].join(
          config.chapDelim
        )
      };
    if (d.level <= config.chaptersDepth)
      counts.eq = counts.fig = counts.tbl = counts.lst = 0;
    if (!levels.length && config.numberSections)
      while (levels.length < d.level - 1) levels.push(1);
    while (levels.length < d.level) levels.push(0);
    levels.length = d.level;
    levels[d.level - 1]++;
    return { ...d, num: levels.join(config.chapDelim) };
  });
}
function showSection(d, config) {
  return !d.unnumbered && config.numberSections !== false && (config.sectionsDepth < 0 || d.level <= config.sectionsDepth);
}
function renumber(all, at, removed, count, changed) {
  const inserted = all.slice(at, at + count);
  const kinds2 = new Set([...removed, ...inserted].map((d) => d.kind));
  for (const d of removed) changed.add(d.id);
  for (const kind of kinds2) {
    let previous = "";
    for (let j = at - 1; j >= 0; j--)
      if (all[j].kind === kind) {
        previous = all[j].num;
        break;
      }
    const levels = previous ? previous.split(".").map(Number) : [];
    let counter = Number(previous);
    const delta = inserted.filter((d) => d.kind === kind).length - removed.filter((d) => d.kind === kind).length;
    for (let j = at; j < all.length; j++) {
      if (j >= at + count && kind !== "sec" && !delta) break;
      const d = all[j];
      if (d.kind !== kind) continue;
      let num;
      if (kind === "sec") {
        while (levels.length < d.level) levels.push(0);
        levels.length = d.level;
        levels[d.level - 1]++;
        num = levels.join(".");
      } else num = String(++counter);
      if (j >= at + count && d.num === num) break;
      all[j] = { ...d, num };
      changed.add(d.id);
    }
  }
}

// src/index.ts
function build(source, settings = defaults, yaml = () => ({})) {
  const header = frontmatter(source);
  const options = { ...settings, prefixes: {} };
  let meta = {};
  if (header)
    try {
      const parsed = yaml(header.split(/\r?\n/).slice(1, -1).join("\n"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        meta = parsed;
    } catch {
      meta = {};
    }
  for (const k of kinds) {
    const value = meta[(k === "eq" ? "eqn" : k) + "Prefix"];
    const values = Array.isArray(value) ? value : [value];
    const [one, many] = values;
    if (typeof one === "string") options[`${k}Prefix`] = one;
    if (typeof many === "string") options[`${k}Plural`] = many;
    if (values.length && values.every((v) => typeof v === "string"))
      options.prefixes[k] = [...values];
  }
  for (const [key, out] of [
    ["figureTitle", "figCaption"],
    ["tableTitle", "tblCaption"],
    ["listingTitle", "lstCaption"]
  ])
    if (typeof meta[key] === "string")
      options[out] = meta[key] + " {n}: {text}";
  const titleDelim = meta.titleDelim;
  if (typeof titleDelim === "string") {
    for (const key of ["figCaption", "tblCaption", "lstCaption"])
      options[key] = options[key].replace("{n}:", () => "{n}" + titleDelim);
  }
  if (typeof meta.refDelim === "string") options.refDelim = meta.refDelim;
  if (typeof meta.lastDelim === "string") options.lastDelim = meta.lastDelim;
  if (typeof meta.rangeDelim === "string") options.range = meta.rangeDelim;
  if (typeof meta.pairDelim === "string") options.pair = meta.pairDelim;
  const depth = (n, fallback) => typeof n === "number" && Number.isInteger(n) ? n : fallback;
  const chapter = Math.max(1, Math.min(6, depth(meta.chaptersDepth, 1)));
  const numberSections = typeof meta.numberSections === "boolean" ? meta.numberSections : void 0;
  const numbering = {
    numberSections,
    chapDelim: typeof meta.chapDelim === "string" ? meta.chapDelim : ".",
    autoSectionLabels: meta.autoSectionLabels === true,
    sectionsDepth: depth(meta.sectionsDepth, numberSections ? 0 : -1) || chapter,
    chaptersDepth: meta.chapters === true ? chapter : 0,
    codeBlockCaptions: meta.codeBlockCaptions === true,
    autoEqnLabels: meta.autoEqnLabels === true
  };
  const { defs, refs, protectedSpans, unclosed } = parse(
    source,
    false,
    numbering.autoEqnLabels,
    header,
    numbering.autoSectionLabels,
    numbering.codeBlockCaptions
  );
  return assemble(
    numberDefinitions(defs, numbering),
    refs,
    options,
    header,
    protectedSpans,
    unclosed,
    numbering
  );
}
function assemble(definitions, refs, options, header, protectedSpans, unclosed, numbering) {
  const lookup = /* @__PURE__ */ new Map(), duplicates = /* @__PURE__ */ new Set();
  for (const d of definitions)
    if (d.id) {
      if (lookup.has(d.id)) duplicates.add(d.id);
      else lookup.set(d.id, d);
    }
  const missing = /* @__PURE__ */ new Set();
  for (const r of refs)
    for (const id of r.ids) if (!lookup.has(id)) missing.add(id);
  return {
    definitions,
    lookup,
    multiline: definitions.some((d) => d.fenced) || refs.some((r) => r.raw.includes("\n")),
    duplicates,
    refs,
    options,
    missing,
    header,
    protectedSpans,
    unclosed,
    numbering
  };
}

// src/live.ts
var import_obsidian = require("obsidian");

// src/decorations.ts
var import_state2 = require("@codemirror/state");
var import_view = require("@codemirror/view");

// src/incremental.ts
var import_state = require("@codemirror/state");
function snapshot(index, length) {
  return { index, map: import_state.ChangeSet.empty(length).desc };
}
var start = (t) => "start" in t ? t.start : t.from;
function bounds(tokens, map, from, to) {
  let lo = 0, hi = tokens.length;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (map.mapPos(tokens[mid].to) < from) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  hi = tokens.length;
  while (end < hi) {
    const mid = end + hi >>> 1;
    if (map.mapPos(start(tokens[mid])) <= to) end = mid + 1;
    else hi = mid;
  }
  return [lo, end];
}
function move(t, doc, map) {
  const from = map.mapPos(t.from), to = map.mapPos(t.to);
  const line = doc.lineAt(from).number - 1;
  if (from === t.from && line === t.line && to === t.to) return t;
  return {
    ...t,
    from,
    to,
    line,
    ..."start" in t ? { start: map.mapPos(t.start) } : {}
  };
}
function updateIndex(s, tr, build2) {
  const old = tr.startState.doc;
  const edits = [];
  tr.changes.iterChanges(
    (from, to, _a, _b, insert) => edits.push({ from, to, insert })
  );
  if (edits.length === 2 && old.lineAt(edits[0].to).number + 2 < old.lineAt(edits[1].from).number) {
    const right = import_state.ChangeSet.of(edits[1], old.length);
    const middle = right.apply(old);
    const first = splice(s, old, middle, right, build2);
    const next = splice(
      first,
      middle,
      tr.newDoc,
      import_state.ChangeSet.of(edits[0], middle.length),
      build2
    );
    return { ...next, dirty: null };
  }
  return splice(s, old, tr.newDoc, tr.changes, build2);
}
function splice(s, old, doc, changes, build2) {
  const i = s.index;
  const full = () => ({
    ...snapshot(build2(doc.toString()), doc.length),
    dirty: null
  });
  let a = old.length, b = 0;
  changes.iterChangedRanges((from2, to2) => {
    a = Math.min(a, from2);
    b = Math.max(b, to2);
  });
  let left = old.lineAt(a), right = old.lineAt(b);
  if (i.header && left.from <= i.header.length || !i.header && /^---\s*$/.test(old.line(1).text) || left.number === 1 && /^---\s*$/.test(doc.line(1).text))
    return full();
  const map = s.map.composeDesc(changes.desc);
  if (left.number > 1 && /\$\$\s*$/.test(old.line(left.number - 1).text))
    left = old.line(left.number - 1);
  if (right.number < old.lines && (/\$\$\s*$/.test(right.text) || /\$\$\s*$/.test(doc.lineAt(changes.mapPos(right.to, 1)).text)))
    right = old.line(right.number + 1);
  let from = left.from, to = right.to;
  const [lo, hi] = bounds(i.definitions, s.map, from, to);
  if (hi > lo) {
    from = Math.min(
      from,
      old.lineAt(s.map.mapPos(i.definitions[lo].start)).from
    );
    to = Math.max(to, s.map.mapPos(i.definitions[hi - 1].to));
  }
  const end = changes.mapPos(to, 1);
  const before = old.sliceString(from, to), after = doc.sliceString(from, end);
  if (/[\x60]|^ {0,3}~{3}/m.test(before) || /[\x60]|^ {0,3}~{3}/m.test(after))
    return full();
  if (i.multiline || i.numbering.codeBlockCaptions || [before, after].some(
    (t) => /^ {0,3}(?:=+|-+)\s*$|;[ \t]*$|^[ \t]*-?@/m.test(t)
  ) || right.number < old.lines && /^ {0,3}(?:=+|-+)\s*$/.test(old.line(right.number + 1).text))
    return full();
  const [rl, rh] = bounds(i.refs, s.map, from, to);
  const parsed = parse(after, true, i.numbering.autoEqnLabels);
  if (parsed.unclosed) return full();
  if (lo === hi && !parsed.defs.length && rh - rl === parsed.refs.length && !/[$]/.test(before) && !/[$]/.test(after) && parsed.refs.every((r, j) => {
    const prev = i.refs[rl + j];
    return prev.raw === r.raw && map.mapPos(prev.from) === from + r.from && map.mapPos(prev.to) === from + r.to && !changes.touchesRange(s.map.mapPos(prev.from), s.map.mapPos(prev.to));
  }))
    return { index: i, map };
  if (i.numbering.chaptersDepth && (lo !== hi || parsed.defs.length) || (parsed.defs.some((d) => d.kind === "sec") || i.definitions.slice(lo, hi).some((d) => d.kind === "sec")) && (i.numbering.autoSectionLabels || i.numbering.chapDelim !== "." || i.numbering.numberSections || parsed.defs.some((d) => d.unnumbered) || i.definitions.some((d) => d.unnumbered)))
    return full();
  const spans = [];
  for (const span2 of i.protectedSpans) {
    const x = s.map.mapPos(span2.from), y = s.map.mapPos(span2.to);
    if (x <= to && y >= from) {
      if (x < from || y > to || i.unclosed) return full();
    } else spans.push({ from: map.mapPos(span2.from), to: map.mapPos(span2.to) });
  }
  if (parse(before, true).unclosed) return full();
  const line = old.lineAt(from).number - 1;
  for (const t of parsed.protectedSpans)
    spans.push({ from: from + t.from, to: from + t.to });
  const defs = parsed.defs.map((d) => ({
    ...d,
    start: d.start + from,
    from: d.from + from,
    to: d.to + from,
    line: d.line + line
  }));
  const refs = parsed.refs.map((r) => ({
    ...r,
    from: r.from + from,
    to: r.to + from,
    line: r.line + line
  }));
  const changed = /* @__PURE__ */ new Set();
  const merge = (tokens, l, h, insert) => {
    const result = tokens.slice(0, l);
    if (!s.map.empty)
      for (let j = 0; j < l; j++) result[j] = move(tokens[j], doc, map);
    for (const t of insert) result.push(t);
    const chars = doc.length - old.length, lines = doc.lines - old.lines;
    for (let j = h; j < tokens.length; j++) {
      const t = tokens[j];
      if (!s.map.empty) result.push(move(t, doc, map));
      else if (!chars && !lines) result.push(t);
      else {
        const shifted = {
          ...t,
          from: t.from + chars,
          to: t.to + chars,
          line: t.line + lines
        };
        if ("start" in shifted) shifted.start += chars;
        result.push(shifted);
      }
    }
    return result;
  };
  const definitions = merge(i.definitions, lo, hi, defs);
  renumber(definitions, lo, i.definitions.slice(lo, hi), defs.length, changed);
  const index = assemble(
    definitions,
    merge(i.refs, rl, rh, refs),
    i.options,
    i.header,
    spans,
    i.unclosed,
    i.numbering
  );
  return {
    ...snapshot(index, doc.length),
    dirty: { from, to: end, ids: changed }
  };
}

// src/format.ts
function consecutive(delim, a, b) {
  if (!a || !b) return false;
  if (!delim) return false;
  const cut = a.lastIndexOf(delim) < 0 ? 0 : a.lastIndexOf(delim) + delim.length;
  return b.lastIndexOf(delim) === a.lastIndexOf(delim) && a.slice(0, cut) === b.slice(0, cut) && Number(a.slice(cut)) + 1 === Number(b.slice(cut));
}
function caption(d, o) {
  const pattern = d.kind === "eq" ? o.equation : d.kind === "sec" ? "{n}" : o[`${d.kind}Caption`];
  return pattern.replace(
    /\{(n|text)\}/g,
    (_, key) => key === "n" ? d.num : d.title
  );
}
function format(ids, index, styles) {
  if (!styles || ids.length === 1) return groupParts(ids, index, styles);
  const result = [];
  for (let start2 = 0; start2 < ids.length; ) {
    let end = start2 + 1;
    const silent = styles?.[start2] === "silent";
    while (end < ids.length && styles?.[end] === "silent" === silent) end++;
    if (start2) result.push({ text: index.options.pair, id: "" });
    result.push(
      ...groupParts(ids.slice(start2, end), index, styles?.slice(start2, end))
    );
    start2 = end;
  }
  return result;
}
function groupParts(ids, index, styles) {
  function styled(prefix, id) {
    const style = styles?.[ids.indexOf(id)];
    return style === "silent" ? "" : style === "capital" ? prefix.replace(/^./, (c) => c.toUpperCase()) : prefix;
  }
  const o = index.options;
  const parts = [];
  const push = (text, id = "", warning = false) => parts.push({ text, id, warning });
  if (ids.length === 1) {
    const id = ids[0], kind = kindOf(id), prefix = styled(o[`${kind}Prefix`], id);
    const num = index.lookup.get(id)?.num;
    if (prefix) push(prefix + " ", id);
    push(
      num ? kind === "eq" ? o.eqRef.replace("{n}", num) : num : "@" + id + "?",
      id,
      !num || index.duplicates.has(id)
    );
    return parts;
  }
  for (const k of new Set(ids.map(kindOf))) {
    let item2 = function(id) {
      const n = number(id);
      push(
        n ? k === "eq" ? o.eqRef.replace("{n}", n) : n : "@" + id + "?",
        id,
        !n || index.duplicates.has(id)
      );
    };
    var item = item2;
    const group = ids.filter((id) => kindOf(id) === k).sort(
      (a, b) => (index.lookup.get(a)?.num ?? "z").localeCompare(
        index.lookup.get(b)?.num ?? "z",
        "en",
        { numeric: true }
      )
    );
    if (parts.length) push(", ");
    const prefixes = o.prefixes?.[k];
    const prefix = styled(
      prefixes?.[Math.min(group.length, prefixes.length) - 1] ?? (group.length > 1 ? o[`${k}Plural`] : o[`${k}Prefix`]),
      ids.find((id) => kindOf(id) === k)
    );
    if (prefix) push(prefix + " ", group[0]);
    const number = (id) => index.lookup.get(id)?.num;
    const ranges = [];
    for (let i = 0; i < group.length; i++) {
      let j = i;
      while (j + 1 < group.length && consecutive(
        index.numbering.chapDelim,
        number(group[j]),
        number(group[j + 1])
      ))
        j++;
      if (j - i >= 2) {
        ranges.push([group[i], group[j]]);
        i = j;
      } else ranges.push([group[i]]);
    }
    ranges.forEach(([first, last], idx) => {
      if (idx)
        push(
          ranges.length === 2 ? o.pair : idx === ranges.length - 1 ? o.lastDelim ?? ", " : o.refDelim ?? ", "
        );
      item2(first);
      if (last) {
        push(o.range);
        item2(last);
      }
    });
  }
  return parts;
}

// src/render.ts
function span(doc) {
  return doc.defaultView?.createSpan?.() ?? createSpan();
}
function enabled(ids, i) {
  return ids.every((id) => i.options[kindOf(id)]);
}
function reference(doc, ids, i, jump, styles) {
  const el = span(doc);
  el.className = "pcr-ref";
  el.title = ids.join("; ");
  for (const p of format(ids, i, styles)) {
    const d = i.lookup.get(p.id);
    const part = el.createEl(d ? "a" : "span");
    part.textContent = p.text;
    if (p.warning && i.options.warn) part.className = "pcr-warning";
    if (p.id) part.title = p.id + (d ? "\n" + d.title : " (unresolved)");
    if (d) {
      part.tabIndex = 0;
      part.setAttribute("role", "link");
      part.onmousedown = (e) => e.preventDefault();
      part.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        jump(d);
      };
      part.onkeydown = (e) => {
        if (e.key === "Enter") part.click();
      };
    }
  }
  return el;
}
function label(doc, d, i) {
  const el = span(doc);
  el.className = "pcr-label pcr-" + d.kind;
  el.textContent = caption(d, i.options);
  el.title = d.id;
  if (i.duplicates.has(d.id)) {
    el.classList.add("pcr-warning");
    el.title = "Duplicate " + d.id;
    el.append(" \u26A0");
  }
  return el;
}

// src/decorations.ts
function tokenOf(mark) {
  return mark.spec.token;
}
var _Inline = class _Inline extends import_view.WidgetType {
  constructor(token, current, visibleIndex) {
    super();
    __publicField(this, "token");
    __publicField(this, "current");
    __publicField(this, "signature");
    __publicField(this, "settings");
    this.token = token;
    this.current = current;
    if (visibleIndex) {
      const i = visibleIndex;
      this.settings = i.options;
      this.signature = JSON.stringify(
        "ids" in token ? token.ids.map((id) => [
          id,
          token.raw,
          i.lookup.get(id)?.num,
          i.lookup.get(id)?.title,
          i.duplicates.has(id)
        ]) : [
          token.id,
          token.kind,
          token.title,
          token.num,
          i.duplicates.has(token.id)
        ]
      );
    }
  }
  eq(other) {
    return this === other || this.current === other.current && this.settings === other.settings && this.signature !== void 0 && this.signature === other.signature;
  }
  toDOM(v) {
    const t = this.token;
    const i = this.current(v.state).index;
    if ("ids" in t)
      return reference(
        v.dom.ownerDocument,
        t.ids,
        i,
        (d) => {
          const { map, index } = this.current(v.state);
          const target = index.lookup.get(d.id);
          if (!target) return;
          v.dispatch({
            selection: { anchor: map.mapPos(target.start) },
            scrollIntoView: true
          });
          v.focus();
        },
        t.styles
      );
    const el = label(v.dom.ownerDocument, t, i);
    if (t.kind === "eq") _Inline.cleanup.set(el, alignEquation(el));
    return el;
  }
  destroy(el) {
    _Inline.cleanup.get(el)?.();
  }
  ignoreEvent() {
    return "ids" in this.token;
  }
};
__publicField(_Inline, "cleanup", /* @__PURE__ */ new WeakMap());
var Inline = _Inline;
function affected(dirty, from, to, t) {
  return from <= dirty.to && to >= dirty.from || ("ids" in t ? t.ids.some((id) => dirty.ids.has(id)) : dirty.ids.has(t.id));
}
function additions(state, i, current, dirty, visible) {
  const marks = [];
  for (const d of i.definitions) {
    if (!i.options[d.kind] || dirty && !affected(dirty, d.start, d.to, d))
      continue;
    const widget = new Inline(d, current, visible?.index);
    if (d.kind === "sec") {
      const pos = d.start + (state.doc.lineAt(d.start).text.match(/^ *#+\s+/)?.[0].length ?? 0);
      if (showSection(d, i.numbering))
        marks.push(import_view.Decoration.widget({ widget, side: 1, token: d }).range(pos));
      if (d.raw)
        marks.push(import_view.Decoration.replace({ token: d }).range(d.from, d.to));
    } else if (d.fenced) {
      marks.push(
        import_view.Decoration.widget({ widget, side: -1, block: true, token: d }).range(
          d.start
        )
      );
    } else if (!d.raw)
      marks.push(
        import_view.Decoration.widget({ widget, side: 1, token: d }).range(d.from)
      );
    else
      marks.push(import_view.Decoration.replace({ widget, token: d }).range(d.from, d.to));
  }
  for (const r of i.refs) {
    if (dirty && !affected(dirty, r.from, r.to, r) || !enabled(r.ids, i))
      continue;
    marks.push(
      import_view.Decoration.replace({
        widget: new Inline(r, current, visible?.index),
        token: r
      }).range(r.from, r.to)
    );
  }
  return marks;
}
function reveal(state, s, all) {
  let marks = all;
  for (const range of state.selection.ranges) {
    for (const tokens of [s.index.definitions, s.index.refs]) {
      const [a, b] = bounds(tokens, s.map, range.from, range.to);
      if (a === b) continue;
      const from = s.map.mapPos(start(tokens[a])), to = s.map.mapPos(tokens[b - 1].to);
      const definition = "kind" in tokens[a];
      marks = marks.update({
        filterFrom: from,
        filterTo: to,
        filter: (x, y, m) => x < from || y > to || "kind" in tokenOf(m) !== definition
      });
    }
  }
  return marks;
}
var large = (s) => !s.index.multiline && s.index.definitions.length + s.index.refs.length > 256;
function viewportMarks(state, s, current, ranges) {
  const marks = [];
  const i = s.index;
  let defEnd = 0, refEnd = 0;
  for (const { from, to } of ranges) {
    const [a, b] = bounds(i.definitions, s.map, from, to), [c, d] = bounds(i.refs, s.map, from, to);
    const definitions = i.definitions.slice(Math.max(defEnd, a), b);
    const refs = i.refs.slice(Math.max(refEnd, c), d);
    defEnd = b;
    refEnd = d;
    if (!s.map.empty) {
      for (let j = 0; j < definitions.length; j++) {
        const t = definitions[j];
        definitions[j] = {
          ...t,
          start: s.map.mapPos(t.start),
          from: s.map.mapPos(t.from),
          to: s.map.mapPos(t.to)
        };
      }
      for (let j = 0; j < refs.length; j++) {
        const t = refs[j];
        refs[j] = { ...t, from: s.map.mapPos(t.from), to: s.map.mapPos(t.to) };
      }
    }
    marks.push(
      ...additions(state, { ...i, definitions, refs }, current, void 0, s)
    );
  }
  return reveal(state, s, import_view.Decoration.set(marks, true));
}
function visibleEditor(field) {
  const current = (state) => state.field(field);
  function render(view) {
    const s = view.state.field(field);
    return s?.windowed ? viewportMarks(view.state, s, current, view.visibleRanges) : import_view.Decoration.none;
  }
  return import_view.ViewPlugin.fromClass(
    class {
      constructor(view) {
        __publicField(this, "marks");
        this.marks = render(view);
      }
      update(u) {
        const s = u.state.field(field), prior = u.startState.field(field);
        if (!s?.windowed) {
          this.marks = import_view.Decoration.none;
          return;
        }
        if (u.viewportChanged || s !== prior) this.marks = render(u.view);
      }
    },
    { decorations: (v) => v.marks }
  );
}
function editorField(index, active) {
  const current = (state) => state.field(field);
  function create(state) {
    if (!active(state)) return null;
    const i = index(state.doc.toString());
    if (!i.options.live) return null;
    const s = snapshot(i, state.doc.length);
    if (large(s))
      return {
        ...s,
        all: import_view.Decoration.none,
        marks: import_view.Decoration.none,
        windowed: true
      };
    const all = import_view.Decoration.set(additions(state, i, current), true);
    return { ...s, all, marks: reveal(state, s, all), windowed: false };
  }
  const field = import_state2.StateField.define({
    create,
    update(value, tr) {
      if (!active(tr.state)) return null;
      if (!value)
        return tr.reconfigured || !active(tr.startState) ? create(tr.state) : null;
      if (!tr.docChanged && !tr.selection) return value;
      const s = tr.docChanged ? updateIndex(value, tr, index) : { index: value.index, map: value.map };
      let all = value.all;
      if (large(s))
        return {
          index: s.index,
          map: s.map,
          all: import_view.Decoration.none,
          marks: import_view.Decoration.none,
          windowed: true
        };
      const dirty = s.dirty;
      if (dirty === null || value.windowed)
        all = import_view.Decoration.set(additions(tr.state, s.index, current), true);
      else if (tr.docChanged) {
        all = all.map(tr.changes);
        if (dirty)
          all = all.update({
            filter: (a, b, m) => !affected(dirty, a, b, tokenOf(m)),
            add: additions(tr.state, s.index, current, dirty),
            sort: true
          });
      }
      return {
        index: s.index,
        map: s.map,
        all,
        marks: reveal(tr.state, s, all),
        windowed: false
      };
    },
    provide: (f) => import_view.EditorView.decorations.from(f, (v) => v?.marks ?? import_view.Decoration.none)
  });
  return field;
}

// src/live.ts
function live(index) {
  const field = editorField(
    index,
    (state) => !!state.field(import_obsidian.editorLivePreviewField, false)
  );
  return [field, visibleEditor(field)];
}

// src/reading.ts
function candidate(root) {
  const text = root.textContent ?? "";
  return /\[-?@/.test(text) || text.includes("{#") || !!root.querySelector("h1,h2,h3,h4,h5,h6,pre,.math-block,.math.is-block");
}
function section(items, start2, end) {
  let lo = 0, hi = items.length;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (items[mid].line < start2) lo = mid + 1;
    else hi = mid;
  }
  let last = lo;
  while (last < items.length && items[last].line <= end) last++;
  return items.slice(lo, last);
}
function reading(root, i, start2, end, jump, standalone) {
  const defs = section(i.definitions, start2, end), refs = section(i.refs, start2, end);
  if (!defs.length && !refs.length) return;
  const doc = root.ownerDocument;
  for (const ref of refs) {
    if (!ref.raw.includes("\n") || !enabled(ref.ids, i)) continue;
    const lines = ref.raw.split(/\r?\n/).map((l) => l.trim());
    for (const br of root.querySelectorAll("br")) {
      const first = br.previousSibling;
      if (first?.nodeType !== 3 || !first.textContent?.trimEnd().endsWith(lines[0]) || br.closest("code,pre,a,.math"))
        continue;
      let last = first;
      let count = 1;
      while (count < lines.length && last.nextSibling?.nodeName === "BR") {
        const next = last.nextSibling.nextSibling;
        if (next?.nodeType !== 3 || !next.textContent?.trimStart().startsWith(lines[count]))
          break;
        if (count < lines.length - 1 && next.textContent.trim() !== lines[count])
          break;
        last = next;
        count++;
      }
      if (count !== lines.length) continue;
      const range = doc.createRange();
      range.setStart(first, first.textContent.lastIndexOf(lines[0]));
      range.setEnd(
        last,
        last.textContent.indexOf(lines.at(-1)) + lines.at(-1).length
      );
      range.deleteContents();
      range.insertNode(reference(doc, ref.ids, i, jump, ref.styles));
      break;
    }
  }
  const walker = doc.createTreeWalker(root, 5, {
    acceptNode(n) {
      if (n.nodeType === 3) return /\[-?@|\{/.test(n.nodeValue ?? "") ? 1 : 3;
      return n.matches(
        "pre,code,a,script,style,.math,mjx-container,.pcr-label,.pcr-ref"
      ) ? 2 : 3;
    }
  });
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    nodes.push(n);
  const byText = /* @__PURE__ */ new Map();
  function add(raw, create) {
    const key = raw.trim().replace(/;\s+/g, "; ");
    if (!key) return;
    const queue = byText.get(key);
    if (queue) queue.push(create);
    else byText.set(key, [create]);
  }
  const headings = Array.from(root.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  const blocks = i.numbering.autoEqnLabels ? Array.from(root.querySelectorAll(".math-block,.math.is-block")) : [];
  const codeBlocks = Array.from(root.querySelectorAll("pre"));
  let mathIndex = 0;
  for (const d of defs) {
    if (!i.options[d.kind]) continue;
    if (d.fenced) {
      const pre = codeBlocks.shift();
      if (pre && !pre.previousElementSibling?.matches(".pcr-lst"))
        pre.before(label(doc, d, i));
    } else if (d.kind === "sec") {
      const pos = headings.findIndex(
        (h) => h.matches("h" + d.level) && (!d.raw || h.textContent?.includes(d.raw.trim()))
      );
      const heading = pos < 0 ? null : headings.splice(pos, 1)[0];
      if (showSection(d, i.numbering) && !heading?.querySelector(".pcr-sec"))
        heading?.prepend(label(doc, d, i), " ");
      if (d.raw) add(d.raw, () => span(doc));
    } else if (d.kind === "eq" && i.numbering.autoEqnLabels) {
      const block = blocks[mathIndex++];
      if (d.raw) add(d.raw, () => label(doc, d, i));
      else if (block && !block.closest(".pcr-row")) {
        const row = span(doc);
        row.className = "pcr-row";
        block.before(row);
        row.append(block, label(doc, d, i));
      }
    } else add(d.raw, () => label(doc, d, i));
  }
  for (const r of refs)
    if (enabled(r.ids, i))
      add(r.raw, () => reference(doc, r.ids, i, jump, r.styles));
  if (!byText.size) return;
  for (const queue of byText.values()) if (queue.length > 1) queue.reverse();
  const tables = defs.filter(
    (d) => (d.kind === "tbl" || d.kind === "lst" && !d.fenced) && i.options[d.kind]
  );
  const matcher = tables.length ? new RegExp(
    tables.map((d) => d.raw.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + "|" + marker.source,
    "g"
  ) : marker;
  for (const node of nodes) {
    const text = node.data;
    let offset = 0;
    const fragment = doc.defaultView?.createFragment?.() ?? createFragment();
    const equations = [];
    for (const m of text.matchAll(matcher)) {
      const create = byText.get(m[0].replace(/;\s+/g, "; "))?.pop();
      if (!create) continue;
      if (m.index > offset) fragment.append(text.slice(offset, m.index));
      const widget = create();
      fragment.append(widget);
      if (widget.classList.contains("pcr-eq")) equations.push(widget);
      offset = m.index + m[0].length;
    }
    if (!offset) continue;
    if (offset < text.length) fragment.append(text.slice(offset));
    node.replaceWith(fragment);
    for (const widget of equations) {
      const previous = widget.previousElementSibling;
      if (previous?.matches(".math-block,.math.is-block")) {
        const row = span(doc);
        row.className = "pcr-row";
        previous.before(row);
        row.append(previous, widget);
      } else if (widget.matches("p > :only-child")) {
        widget.parentElement?.classList.add("pcr-equation-line");
        standalone?.(widget);
      }
    }
  }
}
var marker = /\[-?@[^[\]]+\]|\{[^{}\n]+\}/g;

// src/reading-cache.ts
var ReadingCache = class {
  constructor() {
    __publicField(this, "entries", /* @__PURE__ */ new Map());
  }
  clear() {
    this.entries.clear();
  }
  invalidate(path) {
    this.entries.delete(path);
  }
  get(file, read, index) {
    const {
      path,
      stat: { mtime, size }
    } = file;
    const existing = this.entries.get(path);
    if (existing && existing.mtime === mtime && existing.size === size)
      return existing.value;
    if (!existing && this.entries.size >= 5)
      this.entries.delete(this.entries.keys().next().value);
    const data = read();
    if (typeof data === "string") {
      const value = { source: data, index: index(data) };
      this.entries.set(path, { mtime, size, value });
      return value;
    }
    const entry = {
      mtime,
      size,
      value: data.then((source) => {
        if (this.entries.get(path) !== entry) return;
        return entry.value = { source, index: index(source) };
      }).catch((error) => {
        if (this.entries.get(path) === entry) this.invalidate(path);
        throw error;
      })
    };
    this.entries.set(path, entry);
    return entry.value;
  }
};

// src/settings.ts
var import_obsidian2 = require("obsidian");
var names = {
  eq: "Equations",
  fig: "Figures",
  tbl: "Tables",
  lst: "Code listings",
  lstCaption: "Listing caption",
  lstPrefix: "Listing singular prefix",
  lstPlural: "Listing plural prefix",
  sec: "Sections",
  live: "Live Preview",
  reading: "Reading view",
  warn: "Highlight unresolved references",
  equation: "Display equation",
  eqRef: "Inline equation number",
  figCaption: "Figure caption",
  tblCaption: "Table caption",
  pair: "Pair separator",
  range: "Range separator",
  eqPrefix: "Equation singular prefix",
  eqPlural: "Equation plural prefix",
  figPrefix: "Figure singular prefix",
  figPlural: "Figure plural prefix",
  tblPrefix: "Table singular prefix",
  tblPlural: "Table plural prefix",
  secPrefix: "Section singular prefix",
  secPlural: "Section plural prefix"
};
var Settings = class extends import_obsidian2.PluginSettingTab {
  constructor(owner) {
    super(owner.app, owner);
    __publicField(this, "owner", owner);
  }
  getSettingDefinitions() {
    return Object.entries(names).map(([key, name]) => ({
      name,
      desc: [
        "equation",
        "eqRef",
        "figCaption",
        "tblCaption",
        "lstCaption"
      ].includes(key) ? "Use {n} for the number and {text} for caption text." : void 0,
      control: {
        key,
        type: typeof this.getControlValue(key) === "boolean" ? "toggle" : "text"
      }
    }));
  }
  getControlValue(key) {
    return this.owner.options[key];
  }
  async setControlValue(key, value) {
    if (!Object.hasOwn(defaults, key) || typeof value !== typeof this.getControlValue(key))
      return;
    this.owner.options = { ...this.owner.options, [key]: value };
    await this.owner.refresh();
  }
  // Older Obsidian versions call display directly.
  display() {
    this.containerEl.empty();
    for (const { name, desc, control } of this.getSettingDefinitions()) {
      const row = new import_obsidian2.Setting(this.containerEl).setName(name);
      if (typeof desc === "string") row.setDesc(desc);
      const value = this.getControlValue(control.key);
      if (typeof value === "boolean")
        row.addToggle(
          (t) => t.setValue(value).onChange((v) => this.setControlValue(control.key, v))
        );
      else
        row.addText(
          (t) => t.setValue(String(value)).onChange((v) => this.setControlValue(control.key, v))
        );
    }
  }
};

// src/suggest.ts
var import_obsidian3 = require("obsidian");
var Suggest = class extends import_obsidian3.EditorSuggest {
  constructor(owner) {
    super(owner.app);
    __publicField(this, "owner", owner);
  }
  onTrigger(end, editor) {
    const query = editor.getLine(end.line).slice(0, end.ch).match(/-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[\w.:-]*$/)?.[0];
    return query ? {
      start: { line: end.line, ch: end.ch - query.length },
      end,
      query: query.replace(/^-?@/, "").replace(/^./, (c) => c.toLowerCase())
    } : null;
  }
  getSuggestions(c) {
    return [...this.owner.index(c.editor.getValue()).lookup.values()].filter(
      (d) => d.id.startsWith(c.query)
    );
  }
  renderSuggestion(d, el) {
    el.textContent = d.id + "   " + d.num + "   " + d.title.slice(0, 100);
  }
  selectSuggestion(d) {
    if (!this.context) return;
    const { editor, start: start2, end } = this.context;
    const line = editor.getLine(start2.line);
    const open = /\[[^\]]*$/.test(line.slice(0, start2.ch));
    const close = /^[^[]*?\]/.test(line.slice(end.ch));
    const typed = line.slice(start2.ch, end.ch);
    const marker2 = typed.startsWith("-") ? "-@" : "@";
    const id = /^@[A-Z]/.test(typed) ? d.id.replace(/^./, (c) => c.toUpperCase()) : d.id;
    editor.replaceRange(
      (open ? "" : "[") + marker2 + id + (close ? "" : "]"),
      start2,
      end
    );
  }
};

// src/main.ts
var Renderer = class extends import_obsidian4.Plugin {
  constructor() {
    super(...arguments);
    __publicField(this, "options", { ...defaults });
    __publicField(this, "extensions", []);
    __publicField(this, "cache", /* @__PURE__ */ new Map());
    __publicField(this, "previews", new ReadingCache());
    __publicField(this, "index", (source) => {
      let result = this.cache.get(source);
      if (!result) {
        result = build(source, this.options, import_obsidian4.parseYaml);
        if (this.cache.size >= 5)
          this.cache.delete(this.cache.keys().next().value);
        this.cache.set(source, result);
      }
      return result;
    });
  }
  async refresh() {
    this.cache.clear();
    this.previews.clear();
    this.extensions[0] = live(this.index);
    this.app.workspace.updateOptions();
    await this.saveData(this.options);
  }
  async onload() {
    Object.assign(this.options, await this.loadData());
    this.extensions.push(live(this.index));
    this.registerEditorExtension(this.extensions);
    this.registerEditorSuggest(new Suggest(this));
    this.addSettingTab(new Settings(this));
    const vault = this.app.vault;
    const rendered = /* @__PURE__ */ new WeakMap();
    const changed = /* @__PURE__ */ new WeakSet();
    const refreshPreview = () => {
      const view = this.app.workspace.getActiveViewOfType(import_obsidian4.MarkdownView);
      if (!view || !changed.has(view) || view.getMode() !== "preview") return;
      changed.delete(view);
      if (view.file && rendered.get(view) === view.file)
        view.previewMode.rerender(true);
    };
    this.registerEvent(this.app.workspace.on("layout-change", refreshPreview));
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", refreshPreview)
    );
    this.registerEvent(
      this.app.workspace.on("editor-change", (_editor, info) => {
        if (info.file) this.previews.invalidate(info.file.path);
        if (info instanceof import_obsidian4.MarkdownView && rendered.get(info) === info.file)
          changed.add(info);
      })
    );
    this.registerEvent(
      vault.on("modify", (f) => this.previews.invalidate(f.path))
    );
    this.registerEvent(
      vault.on("delete", (f) => this.previews.invalidate(f.path))
    );
    this.registerEvent(
      vault.on("rename", (f, old) => {
        this.previews.invalidate(old);
        this.previews.invalidate(f.path);
      })
    );
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.options.reading || !candidate(el)) return;
      const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      if (!(file instanceof import_obsidian4.TFile)) return;
      const active = this.app.workspace.getActiveViewOfType(import_obsidian4.MarkdownView);
      if (active?.file === file && active.getMode() === "preview")
        rendered.set(active, file);
      const render = (note2) => {
        if (!note2) return;
        const info = ctx.getSectionInfo(el);
        if (!info) return;
        const { source, index: i } = note2;
        reading(
          el,
          i,
          info.lineStart,
          info.lineEnd,
          (d) => {
            const leaf = this.app.workspace.getLeavesOfType("markdown").find(
              (l) => l.view instanceof import_obsidian4.MarkdownView && l.view.containerEl.contains(el)
            ) ?? this.app.workspace.getLeaf();
            const line = source.slice(0, d.start).split("\n").length - 1;
            void leaf.openFile(file, { eState: { line } });
          },
          (number) => {
            const child = new import_obsidian4.MarkdownRenderChild(el);
            child.register(alignEquation(number));
            ctx.addChild(child);
          }
        );
      };
      const note = this.previews.get(
        file,
        () => {
          const view = this.app.workspace.getActiveViewOfType(import_obsidian4.MarkdownView);
          if (view?.file === file && view.getMode() === "preview") {
            const source = view.getViewData();
            if (source) return source;
          }
          return vault.cachedRead(file);
        },
        this.index
      );
      if (note instanceof Promise) return note.then(render);
      render(note);
    });
  }
};
