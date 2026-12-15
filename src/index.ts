import { parse, frontmatter } from "./parse.ts";
import { numberDefinitions } from "./number.ts";
import {
  defaults,
  kinds,
  type Options,
  type Numbering,
  type Definition,
} from "./model.ts";
export function build(
  source: string,
  settings: Options = defaults,
  yaml: (s: string) => unknown = () => ({}),
) {
  const header = frontmatter(source);
  const options: Options = { ...settings, prefixes: {} };
  let meta: Record<string, unknown> = {};
  if (header)
    try {
      const parsed = yaml(header.split(/\r?\n/).slice(1, -1).join("\n"));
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
    if (
      values.length &&
      values.every((v): v is string => typeof v === "string")
    )
      options.prefixes![k] = [...values];
  }
  for (const [key, out] of [
    ["figureTitle", "figCaption"],
    ["tableTitle", "tblCaption"],
    ["listingTitle", "lstCaption"],
  ] as const)
    if (typeof meta[key] === "string")
      options[out] = meta[key] + " {n}: {text}";
  const titleDelim = meta.titleDelim;
  if (typeof titleDelim === "string") {
    for (const key of ["figCaption", "tblCaption", "lstCaption"] as const)
      options[key] = options[key].replace("{n}:", () => "{n}" + titleDelim);
  }
  if (typeof meta.refDelim === "string") options.refDelim = meta.refDelim;
  if (typeof meta.lastDelim === "string") options.lastDelim = meta.lastDelim;
  if (typeof meta.rangeDelim === "string") options.range = meta.rangeDelim;
  if (typeof meta.pairDelim === "string") options.pair = meta.pairDelim;
  const depth = (n: unknown, fallback: number) =>
    typeof n === "number" && Number.isInteger(n) ? n : fallback;
  const chapter = Math.max(1, Math.min(6, depth(meta.chaptersDepth, 1)));
  const numberSections =
    typeof meta.numberSections === "boolean" ? meta.numberSections : undefined;
  const numbering: Numbering = {
    numberSections,
    chapDelim: typeof meta.chapDelim === "string" ? meta.chapDelim : ".",
    autoSectionLabels: meta.autoSectionLabels === true,
    sectionsDepth:
      depth(meta.sectionsDepth, numberSections ? 0 : -1) || chapter,
    chaptersDepth: meta.chapters === true ? chapter : 0,
    codeBlockCaptions: meta.codeBlockCaptions === true,
    autoEqnLabels: meta.autoEqnLabels === true,
  };
  const { defs, refs, protectedSpans, unclosed } = parse(
    source,
    false,
    numbering.autoEqnLabels,
    header,
    numbering.autoSectionLabels,
    numbering.codeBlockCaptions,
  );
  return assemble(
    numberDefinitions(defs, numbering),
    refs,
    options,
    header,
    protectedSpans,
    unclosed,
    numbering,
  );
}
export function assemble(
  definitions: Definition[],
  refs: ReturnType<typeof parse>["refs"],
  options: Options,
  header: string,
  protectedSpans: ReturnType<typeof parse>["protectedSpans"],
  unclosed: boolean,
  numbering: Numbering,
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
    multiline:
      definitions.some((d) => d.fenced) ||
      refs.some((r) => r.raw.includes("\n")),
    duplicates,
    refs,
    options,
    missing,
    header,
    protectedSpans,
    unclosed,
    numbering,
  };
}
export type Index = ReturnType<typeof build>;
