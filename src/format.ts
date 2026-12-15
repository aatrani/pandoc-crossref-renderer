import type { Index } from "./index.ts";
import { kindOf, type Definition, type Options } from "./model.ts";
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
export function format(ids: string[], index: Index) {
  const o = index.options;
  const parts: { text: string; id: string; warning?: boolean }[] = [];
  const push = (text: string, id = "", warning = false) =>
    parts.push({ text, id, warning });
  if (ids.length === 1) {
    const id = ids[0],
      kind = kindOf(id),
      prefix = o[`${kind}Prefix`];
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
    if (parts.length) push("; ");
    const prefix = group.length > 1 ? o[`${k}Plural`] : o[`${k}Prefix`];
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
    for (let i = 0; i < group.length; i++) {
      if (i) push(group.length === 2 ? o.pair : ", ");
      item(group[i]);
      let j = i;
      while (
        j + 1 < group.length &&
        Number(number(group[j + 1])) === Number(number(group[j])) + 1
      )
        j++;
      if (j - i >= 2) {
        push(o.range);
        item(group[j]);
        i = j;
      }
    }
  }
  return parts;
}
