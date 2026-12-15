export const kinds = ["eq", "fig", "tbl", "sec"] as const;
export type Kind = (typeof kinds)[number];
export const defaults = {
  eq: true,
  fig: true,
  tbl: true,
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
  pair: ", ",
};
export type Options = typeof defaults & {
  refDelim?: string;
  lastDelim?: string;
  prefixes?: Partial<Record<Kind, string[]>>;
};
export interface Numbering {
  chaptersDepth: number;
  chapDelim: string;
  autoSectionLabels: boolean;
  sectionsDepth: number;
  numberSections?: boolean;
  autoEqnLabels: boolean;
}
export interface Token {
  from: number;
  to: number;
  raw: string;
  line: number;
}
export interface Definition extends Token {
  kind: Kind;
  id: string;
  title: string;
  start: number;
  level: number;
  num: string;
  unnumbered?: boolean;
}
export interface Reference extends Token {
  ids: string[];
  styles?: string[];
}
export const kindOf = (id: string) => id.split(":")[0] as Kind;
