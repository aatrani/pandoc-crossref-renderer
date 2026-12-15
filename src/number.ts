import type { Definition, Numbering } from "./model.ts";
export function numberDefinitions(input: Definition[], config: Numbering) {
  const counts = { eq: 0, fig: 0, tbl: 0, lst: 0 },
    levels: number[] = [];
  return input.map((d) => {
    if (d.unnumbered) return d;
    if (d.kind !== "sec")
      return {
        ...d,
        num: [...levels.slice(0, config.chaptersDepth), ++counts[d.kind]].join(
          config.chapDelim,
        ),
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

export function showSection(d: Definition, config: Numbering) {
  return (
    !d.unnumbered &&
    config.numberSections !== false &&
    (config.sectionsDepth < 0 || d.level <= config.sectionsDepth)
  );
}

// Work on the newly spliced array only. Reuse the last counter before the
// splice and stop section propagation as soon as the hierarchy converges.
export function renumber(
  all: Definition[],
  at: number,
  removed: Definition[],
  count: number,
  changed: Set<string>,
) {
  const inserted = all.slice(at, at + count);
  const kinds = new Set([...removed, ...inserted].map((d) => d.kind));
  for (const d of removed) changed.add(d.id);
  for (const kind of kinds) {
    let previous = "";
    for (let j = at - 1; j >= 0; j--)
      if (all[j].kind === kind) {
        previous = all[j].num;
        break;
      }
    const levels = previous ? previous.split(".").map(Number) : [];
    let counter = Number(previous);
    const delta =
      inserted.filter((d) => d.kind === kind).length -
      removed.filter((d) => d.kind === kind).length;
    for (let j = at; j < all.length; j++) {
      if (j >= at + count && kind !== "sec" && !delta) break;
      const d = all[j];
      if (d.kind !== kind) continue;
      let num: string;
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
