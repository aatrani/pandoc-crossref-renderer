// Obsidian may put the label in the next editor line or preview section.
// Only move our own widget, leaving MathJax and CodeMirror layout intact.
export function alignEquation(el: HTMLElement) {
  const Resize = el.ownerDocument.defaultView?.ResizeObserver;
  if (!Resize) return () => {};
  let target: Element | null = null;
  let offset = 0;
  const observer = new Resize(() => {
    const parent = el.parentElement;
    if (!parent || !el.isConnected) return;
    const math = parent.matches(".cm-line")
      ? (parent.querySelector(".math-block") ??
        parent.previousElementSibling?.closest(".math-block"))
      : parent.parentElement?.previousElementSibling?.querySelector(
          ".math-block",
        );
    if (!math) return;
    if (math !== target) {
      if (target) observer.unobserve(target);
      target = math;
      observer.observe(math);
    }
    const box = math.getBoundingClientRect();
    const label = el.getBoundingClientRect();
    if (!box.height || !label.height) return;
    const delta = box.top - label.top + (box.height - label.height) / 2;
    if (Math.abs(delta) < 0.25) return;
    offset += delta;
    el.style.transform = `translateY(${offset}px)`;
  });
  observer.observe(el);
  return () => observer.disconnect();
}
