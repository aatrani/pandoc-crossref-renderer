import { parse } from "./parse.ts";
import { numberDefinitions } from "./number.ts";
import { defaults, kinds, type Options, type Definition } from "./model.ts";
export function build(
  source: string,
  settings: Options = defaults,
  yaml: (s: string) => unknown = () => ({}),
) {
  const { defs, refs, header, protectedSpans, unclosed } = parse(source);
  const options = { ...settings };
  let meta: Record<string, unknown> = {};
  if (header)
    try {
      const parsed = yaml(header.split("\n").slice(1, -1).join("\n"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        meta = parsed as Record<string, unknown>;
    } catch {
      // Incomplete frontmatter during editing should preserve user defaults.
      meta = {};
    }
  for (const k of kinds) {
    const value = meta[(k === "eq" ? "eqn" : k) + "Prefix"];
    const values: readonly unknown[] = Array.isArray(value) ? value : [value];
    const [one, many] = values;
    if (typeof one === "string") options[`${k}Prefix`] = one;
    if (typeof many === "string") options[`${k}Plural`] = many;
  }
  for (const [key, out] of [
    ["figureTitle", "figCaption"],
    ["tableTitle", "tblCaption"],
  ] as const)
    if (typeof meta[key] === "string")
      options[out] = meta[key] + " {n}: {text}";
  if (typeof meta.rangeDelim === "string") options.range = meta.rangeDelim;
  if (typeof meta.pairDelim === "string") options.pair = meta.pairDelim;
  return assemble(
    numberDefinitions(defs),
    refs,
    options,
    header,
    protectedSpans,
    unclosed,
  );
}
export function assemble(
  definitions: Definition[],
  refs: ReturnType<typeof parse>["refs"],
  options: Options,
  header: string,
  protectedSpans: ReturnType<typeof parse>["protectedSpans"],
  unclosed: boolean,
) {
  const lookup = new Map<string, Definition>(),
    duplicates = new Set<string>();
  for (const d of definitions)
    if (d.id) {
      if (lookup.has(d.id)) duplicates.add(d.id);
      else lookup.set(d.id, d);
    }
  const missing = new Set<string>();
  for (const r of refs)
    for (const id of r.ids) if (!lookup.has(id)) missing.add(id);
  return {
    definitions,
    lookup,
    duplicates,
    refs,
    options,
    missing,
    header,
    protectedSpans,
    unclosed,
  };
}
export type Index = ReturnType<typeof build>;
