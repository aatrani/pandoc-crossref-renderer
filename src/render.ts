import { caption, format } from "./format.ts";
import type { Index } from "./index.ts";
import { kindOf, type Definition } from "./model.ts";
export type Jump = (d: Definition) => void;
export function span(doc: Document) {
  return doc.defaultView?.createSpan?.() ?? createSpan();
}
export function enabled(ids: string[], i: Index) {
  return ids.every((id) => i.options[kindOf(id)]);
}
export function reference(
  doc: Document,
  ids: string[],
  i: Index,
  jump: Jump,
  styles?: string[],
) {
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
export function label(doc: Document, d: Definition, i: Index) {
  const el = span(doc);
  el.className = "pcr-label pcr-" + d.kind;
  el.textContent = caption(d, i.options);
  el.title = d.id;
  if (i.duplicates.has(d.id)) {
    el.classList.add("pcr-warning");
    el.title = "Duplicate " + d.id;
    el.append(" ⚠");
  }
  return el;
}
