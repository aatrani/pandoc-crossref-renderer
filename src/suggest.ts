import {
  EditorSuggest,
  type Editor,
  type EditorPosition,
  type EditorSuggestContext,
} from "obsidian";
import type Renderer from "./main.ts";
import type { Definition } from "./model.ts";
export class Suggest extends EditorSuggest<Definition> {
  constructor(private owner: Renderer) {
    super(owner.app);
  }
  onTrigger(end: EditorPosition, editor: Editor) {
    const query = editor
      .getLine(end.line)
      .slice(0, end.ch)
      .match(/-?@(?:[Ee]q|[Ff]ig|[Tt]bl|[Ll]st|[Ss]ec):[\w.:-]*$/)?.[0];
    return query
      ? {
          start: { line: end.line, ch: end.ch - query.length },
          end,
          query: query
            .replace(/^-?@/, "")
            .replace(/^./, (c) => c.toLowerCase()),
        }
      : null;
  }
  getSuggestions(c: EditorSuggestContext) {
    return [...this.owner.index(c.editor.getValue()).lookup.values()].filter(
      (d) => d.id.startsWith(c.query),
    );
  }
  renderSuggestion(d: Definition, el: HTMLElement) {
    el.textContent = d.id + "   " + d.num + "   " + d.title.slice(0, 100);
  }
  selectSuggestion(d: Definition) {
    if (!this.context) return;
    const { editor, start, end } = this.context;
    const line = editor.getLine(start.line);
    const open = /\[[^\]]*$/.test(line.slice(0, start.ch));
    const close = /^[^[]*?\]/.test(line.slice(end.ch));
    const typed = line.slice(start.ch, end.ch);
    const marker = typed.startsWith("-") ? "-@" : "@";
    const id = /^@[A-Z]/.test(typed)
      ? d.id.replace(/^./, (c) => c.toUpperCase())
      : d.id;
    editor.replaceRange(
      (open ? "" : "[") + marker + id + (close ? "" : "]"),
      start,
      end,
    );
  }
}
