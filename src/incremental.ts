import {
  ChangeSet,
  type ChangeDesc,
  type Text,
  type Transaction,
} from "@codemirror/state";
import { parse } from "./parse.ts";
import { assemble, type Index } from "./index.ts";
import { renumber } from "./number.ts";
import type { Definition, Reference } from "./model.ts";

export interface Snapshot {
  index: Index;
  // Accumulated prose edits. Tokens remain in the coordinates of the last
  // structural edit. ChangeDesc holds positions, never deleted text.
  map: ChangeDesc;
}
export function snapshot(index: Index, length: number): Snapshot {
  return { index, map: ChangeSet.empty(length).desc };
}

type Token = Definition | Reference;
export const start = (t: Token) => ("start" in t ? t.start : t.from);
export function bounds(
  tokens: Token[],
  map: ChangeDesc,
  from: number,
  to: number,
) {
  let lo = 0,
    hi = tokens.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (map.mapPos(tokens[mid].to) < from) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  hi = tokens.length;
  while (end < hi) {
    const mid = (end + hi) >>> 1;
    if (map.mapPos(start(tokens[mid])) <= to) end = mid + 1;
    else hi = mid;
  }
  return [lo, end] as const;
}

function move<T extends Token>(t: T, doc: Text, map: ChangeDesc): T {
  const from = map.mapPos(t.from),
    to = map.mapPos(t.to);
  const line = doc.lineAt(from).number - 1;
  if (from === t.from && line === t.line && to === t.to) return t;
  return {
    ...t,
    from,
    to,
    line,
    ...("start" in t ? { start: map.mapPos(t.start) } : {}),
  };
}

export function materialize(s: Snapshot, doc: Text) {
  const i = s.index;
  if (s.map.empty) return i;
  return assemble(
    i.definitions.map((t) => move(t, doc, s.map)),
    i.refs.map((t) => move(t, doc, s.map)),
    i.options,
    i.header,
    i.protectedSpans.map((t) => ({
      from: s.map.mapPos(t.from),
      to: s.map.mapPos(t.to),
    })),
    i.unclosed,
    i.numbering,
  );
}

export interface Patch extends Snapshot {
  // undefined means only positions changed. null requests a full redraw.
  dirty?: null | { from: number; to: number; ids: Set<string> };
}

// A move normally arrives as two disjoint edits. Apply each to the
// persistent text from right to left, so offsets on the left stay valid.
// Only the final snapshot is published to CodeMirror.
export function updateIndex(
  s: Snapshot,
  tr: Transaction,
  build: (source: string) => Index,
): Patch {
  const old = tr.startState.doc;
  const edits: { from: number; to: number; insert: Text }[] = [];
  tr.changes.iterChanges((from, to, _a, _b, insert) =>
    edits.push({ from, to, insert }),
  );
  if (
    edits.length === 2 &&
    old.lineAt(edits[0].to).number + 2 < old.lineAt(edits[1].from).number
  ) {
    const right = ChangeSet.of(edits[1], old.length);
    const middle = right.apply(old);
    const first = splice(s, old, middle, right, build);
    const next = splice(
      first,
      middle,
      tr.newDoc,
      ChangeSet.of(edits[0], middle.length),
      build,
    );
    // Both sides can affect numbering between the edited blocks.
    return { ...next, dirty: null };
  }
  return splice(s, old, tr.newDoc, tr.changes, build);
}
function splice(
  s: Snapshot,
  old: Text,
  doc: Text,
  changes: ChangeSet,
  build: (source: string) => Index,
): Patch {
  const i = s.index;
  const full = (): Patch => ({
    ...snapshot(build(doc.toString()), doc.length),
    dirty: null,
  });
  let a = old.length,
    b = 0;
  changes.iterChangedRanges((from, to) => {
    a = Math.min(a, from);
    b = Math.max(b, to);
  });
  let left = old.lineAt(a),
    right = old.lineAt(b);
  if (
    (i.header && left.from <= i.header.length) ||
    (!i.header && /^---\s*$/.test(old.line(1).text)) ||
    (left.number === 1 && /^---\s*$/.test(doc.line(1).text))
  )
    return full();
  const map = s.map.composeDesc(changes.desc);
  // A display equation may consume a label on the following line.
  if (left.number > 1 && /\$\$\s*$/.test(old.line(left.number - 1).text))
    left = old.line(left.number - 1);
  if (
    right.number < old.lines &&
    (/\$\$\s*$/.test(right.text) ||
      /\$\$\s*$/.test(doc.lineAt(changes.mapPos(right.to, 1)).text))
  )
    right = old.line(right.number + 1);
  let from = left.from,
    to = right.to;
  // Include multiline equations even when only a middle line changed.
  const [lo, hi] = bounds(i.definitions, s.map, from, to);
  if (hi > lo) {
    from = Math.min(
      from,
      old.lineAt(s.map.mapPos(i.definitions[lo].start)).from,
    );
    to = Math.max(to, s.map.mapPos(i.definitions[hi - 1].to));
  }
  const end = changes.mapPos(to, 1);
  const before = old.sliceString(from, to),
    after = doc.sliceString(from, end);
  // A delimiter can change interpretation arbitrarily far away.
  if (/[\x60]|^ {0,3}~{3}/m.test(before) || /[\x60]|^ {0,3}~{3}/m.test(after))
    return full();
  // These forms depend on lines outside the edit range.
  if (
    i.multiline ||
    i.numbering.codeBlockCaptions ||
    [before, after].some((t) =>
      /^ {0,3}(?:=+|-+)\s*$|;[ \t]*$|^[ \t]*-?@/m.test(t),
    ) ||
    (right.number < old.lines &&
      /^ {0,3}(?:=+|-+)\s*$/.test(old.line(right.number + 1).text))
  )
    return full();
  const [rl, rh] = bounds(i.refs, s.map, from, to);
  const parsed = parse(after, true, i.numbering.autoEqnLabels);
  if (parsed.unclosed) return full();
  // Edits in prose containing citations are cheap too, provided every
  // citation survives at its mapped position with both boundaries intact.
  if (
    lo === hi &&
    !parsed.defs.length &&
    rh - rl === parsed.refs.length &&
    !/[$]/.test(before) &&
    !/[$]/.test(after) &&
    parsed.refs.every((r, j) => {
      const prev = i.refs[rl + j];
      return (
        prev.raw === r.raw &&
        map.mapPos(prev.from) === from + r.from &&
        map.mapPos(prev.to) === from + r.to &&
        !changes.touchesRange(s.map.mapPos(prev.from), s.map.mapPos(prev.to))
      );
    })
  )
    return { index: i, map };
  // Chapter boundaries and skipped headings can affect all downstream counters.
  if (
    (i.numbering.chaptersDepth && (lo !== hi || parsed.defs.length)) ||
    ((parsed.defs.some((d) => d.kind === "sec") ||
      i.definitions.slice(lo, hi).some((d) => d.kind === "sec")) &&
      (i.numbering.autoSectionLabels ||
        i.numbering.chapDelim !== "." ||
        i.numbering.numberSections ||
        parsed.defs.some((d) => d.unnumbered) ||
        i.definitions.some((d) => d.unnumbered)))
  )
    return full();
  const spans = [];
  for (const span of i.protectedSpans) {
    const x = s.map.mapPos(span.from),
      y = s.map.mapPos(span.to);
    if (x <= to && y >= from) {
      if (x < from || y > to || i.unclosed) return full();
    } else spans.push({ from: map.mapPos(span.from), to: map.mapPos(span.to) });
  }
  // Unmatched delimiters in the old fragment require global context too.
  if (parse(before, true).unclosed) return full();
  const line = old.lineAt(from).number - 1;
  for (const t of parsed.protectedSpans)
    spans.push({ from: from + t.from, to: from + t.to });
  const defs = parsed.defs.map((d) => ({
    ...d,
    start: d.start + from,
    from: d.from + from,
    to: d.to + from,
    line: d.line + line,
  }));
  const refs = parsed.refs.map((r) => ({
    ...r,
    from: r.from + from,
    to: r.to + from,
    line: r.line + line,
  }));
  const changed = new Set<string>();
  const merge = <T extends Token>(
    tokens: T[],
    l: number,
    h: number,
    insert: T[],
  ) => {
    const result = tokens.slice(0, l);
    if (!s.map.empty)
      for (let j = 0; j < l; j++) result[j] = move(tokens[j], doc, map);
    for (const t of insert) result.push(t);
    // Every token beyond the splice has the same character and line
    // displacement unless there are older, deferred prose edits.
    const chars = doc.length - old.length,
      lines = doc.lines - old.lines;
    for (let j = h; j < tokens.length; j++) {
      const t = tokens[j];
      if (!s.map.empty) result.push(move(t, doc, map));
      else if (!chars && !lines) result.push(t);
      else {
        const shifted = {
          ...t,
          from: t.from + chars,
          to: t.to + chars,
          line: t.line + lines,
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
    i.numbering,
  );
  return {
    ...snapshot(index, doc.length),
    dirty: { from, to: end, ids: changed },
  };
}
