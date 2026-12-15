import { showSection } from "./number.ts";
import type { Index } from "./index.ts";
import { label, reference, enabled, span, type Jump } from "./render.ts";
export function candidate(root: HTMLElement) {
  const text = root.textContent ?? "";
  return (
    /\[-?@/.test(text) ||
    text.includes("{#") ||
    !!root.querySelector("h1,h2,h3,h4,h5,h6,.math-block,.math.is-block")
  );
}
// Fragments are small compared with the full note. Seek to the first
// source line instead of filtering both document-wide arrays per fragment.
function section<T extends { line: number }>(
  items: T[],
  start: number,
  end: number,
) {
  let lo = 0,
    hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].line < start) lo = mid + 1;
    else hi = mid;
  }
  let last = lo;
  while (last < items.length && items[last].line <= end) last++;
  return items.slice(lo, last);
}
export function reading(
  root: HTMLElement,
  i: Index,
  start: number,
  end: number,
  jump: Jump,
  standalone?: (number: HTMLElement) => void,
) {
  const defs = section(i.definitions, start, end),
    refs = section(i.refs, start, end);
  if (!defs.length && !refs.length) return;
  const doc = root.ownerDocument;
  // Prune whole MathJax, code and link subtrees before touching text.
  const walker = doc.createTreeWalker(root, 5, {
    acceptNode(n) {
      if (n.nodeType === 3) return /\[-?@|\{/.test(n.nodeValue ?? "") ? 1 : 3;
      return (n as Element).matches(
        "pre,code,a,script,style,.math,mjx-container,.pcr-label,.pcr-ref",
      )
        ? 2
        : 3;
    },
  });
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    nodes.push(n as Text);
  // Match only indexed tokens and consume duplicates in document order.
  const byText = new Map<string, (() => HTMLElement)[]>();
  function add(raw: string, create: () => HTMLElement) {
    const key = raw.trim();
    if (!key) return;
    const queue = byText.get(key);
    if (queue) queue.push(create);
    else byText.set(key, [create]);
  }
  const headings = Array.from(root.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  const blocks = i.numbering.autoEqnLabels
    ? Array.from(root.querySelectorAll(".math-block,.math.is-block"))
    : [];
  let mathIndex = 0;
  for (const d of defs) {
    if (!i.options[d.kind]) continue;
    if (d.kind === "sec") {
      const pos = headings.findIndex(
        (h) =>
          h.matches("h" + d.level) &&
          (!d.raw || h.textContent?.includes(d.raw.trim())),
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
  const tables = defs.filter((d) => d.kind === "tbl" && i.options.tbl);
  const matcher = tables.length
    ? new RegExp(
        tables
          .map((d) => d.raw.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("|") +
          "|" +
          marker.source,
        "g",
      )
    : marker;
  for (const node of nodes) {
    const text = node.data;
    let offset = 0;
    const fragment = doc.defaultView?.createFragment?.() ?? createFragment();
    const equations: HTMLElement[] = [];
    for (const m of text.matchAll(matcher)) {
      const create = byText.get(m[0])?.pop();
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
const marker = /\[-?@[^[\]\n]+\]|\{[^{}\n]+\}/g;
