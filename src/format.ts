import type { Index } from "./index.ts";
import { kindOf, type Definition, type Options } from "./model.ts";
function consecutive(delim: string, a?: string, b?: string) {
  if (!a || !b) return false;
  if (!delim) return false;
  const cut =
    a.lastIndexOf(delim) < 0 ? 0 : a.lastIndexOf(delim) + delim.length;
  return (
    b.lastIndexOf(delim) === a.lastIndexOf(delim) &&
    a.slice(0, cut) === b.slice(0, cut) &&
    Number(a.slice(cut)) + 1 === Number(b.slice(cut))
  );
}
export function caption(d: Definition, o: Options) {
  const pattern =
    d.kind === "eq"
      ? o.equation
      : d.kind === "sec"
        ? "{n}"
        : o[`${d.kind}Caption`];
  return pattern.replace(/\{(n|text)\}/g, (_, key) =>
    key === "n" ? d.num : d.title,
  );
}
export function format(ids: string[], index: Index, styles?: string[]) {
  if (!styles || ids.length === 1) return groupParts(ids, index, styles);
  const result: { text: string; id: string; warning?: boolean }[] = [];
  for (let start = 0; start < ids.length;) {
    let end = start + 1;
    const silent = styles?.[start] === "silent";
    while (end < ids.length && (styles?.[end] === "silent") === silent) end++;
    if (start) result.push({ text: index.options.pair, id: "" });
    result.push(
      ...groupParts(ids.slice(start, end), index, styles?.slice(start, end)),
    );
    start = end;
  }
  return result;
}
function groupParts(ids: string[], index: Index, styles?: string[]) {
  function styled(prefix: string, id: string) {
    const style = styles?.[ids.indexOf(id)];
    return style === "silent"
      ? ""
      : style === "capital"
        ? prefix.replace(/^./, (c) => c.toUpperCase())
        : prefix;
  }
  const o = index.options;
  const parts: { text: string; id: string; warning?: boolean }[] = [];
  const push = (text: string, id = "", warning = false) =>
    parts.push({ text, id, warning });
  if (ids.length === 1) {
    const id = ids[0],
      kind = kindOf(id),
      prefix = styled(o[`${kind}Prefix`], id);
    const num = index.lookup.get(id)?.num;
    if (prefix) push(prefix + " ", id);
    push(
      num
        ? kind === "eq"
          ? o.eqRef.replace("{n}", num)
          : num
        : "@" + id + "?",
      id,
      !num || index.duplicates.has(id),
    );
    return parts;
  }
  for (const k of new Set(ids.map(kindOf))) {
    const group = ids
      .filter((id) => kindOf(id) === k)
      .sort((a, b) =>
        (index.lookup.get(a)?.num ?? "z").localeCompare(
          index.lookup.get(b)?.num ?? "z",
          "en",
          { numeric: true },
        ),
      );
    if (parts.length) push(", ");
    const prefixes = o.prefixes?.[k];
    const prefix = styled(
      prefixes?.[Math.min(group.length, prefixes.length) - 1] ??
        (group.length > 1 ? o[`${k}Plural`] : o[`${k}Prefix`]),
      ids.find((id) => kindOf(id) === k)!,
    );
    if (prefix) push(prefix + " ", group[0]);
    const number = (id: string) => index.lookup.get(id)?.num;
    function item(id: string) {
      const n = number(id);
      push(
        n ? (k === "eq" ? o.eqRef.replace("{n}", n) : n) : "@" + id + "?",
        id,
        !n || index.duplicates.has(id),
      );
    }
    const ranges: string[][] = [];
    for (let i = 0; i < group.length; i++) {
      let j = i;
      while (
        j + 1 < group.length &&
        consecutive(
          index.numbering.chapDelim,
          number(group[j]),
          number(group[j + 1]),
        )
      )
        j++;
      if (j - i >= 2) {
        ranges.push([group[i], group[j]]);
        i = j;
      } else ranges.push([group[i]]);
    }
    ranges.forEach(([first, last], idx) => {
      if (idx)
        push(
          ranges.length === 2
            ? o.pair
            : idx === ranges.length - 1
              ? (o.lastDelim ?? ", ")
              : (o.refDelim ?? ", "),
        );
      item(first);
      if (last) {
        push(o.range);
        item(last);
      }
    });
  }
  return parts;
}
