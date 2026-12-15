import { StateField, type EditorState, type Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  ViewPlugin,
  type ViewUpdate,
  type DecorationSet,
} from "@codemirror/view";
import { showSection } from "./number.ts";
import type { Index } from "./index.ts";
import {
  bounds,
  snapshot,
  start,
  updateIndex,
  type Patch,
  type Snapshot,
} from "./incremental.ts";
import { enabled, label, reference } from "./render.ts";
import { alignEquation } from "./alignment.ts";
import type { Definition, Reference } from "./model.ts";

type Current = (state: EditorState) => Snapshot;
// The local range set contains only decorations created by additions().
function tokenOf(mark: Decoration) {
  return (mark.spec as { token: Definition | Reference }).token;
}

class Inline extends WidgetType {
  private static cleanup = new WeakMap<HTMLElement, () => void>();
  token: Definition | Reference;
  current: Current;
  signature?: string;
  settings?: Index["options"];
  constructor(
    token: Definition | Reference,
    current: Current,
    visibleIndex?: Index,
  ) {
    super();
    this.token = token;
    this.current = current;
    if (visibleIndex) {
      const i = visibleIndex;
      this.settings = i.options;
      this.signature = JSON.stringify(
        "ids" in token
          ? token.ids.map((id) => [
              id,
              token.raw,
              i.lookup.get(id)?.num,
              i.lookup.get(id)?.title,
              i.duplicates.has(id),
            ])
          : [
              token.id,
              token.kind,
              token.title,
              token.num,
              i.duplicates.has(token.id),
            ],
      );
    }
  }
  eq(other: Inline) {
    return (
      this === other ||
      (this.current === other.current &&
        this.settings === other.settings &&
        this.signature !== undefined &&
        this.signature === other.signature)
    );
  }
  toDOM(v: EditorView) {
    const t = this.token;
    const i = this.current(v.state).index;
    if ("ids" in t)
      return reference(
        v.dom.ownerDocument,
        t.ids,
        i,
        (d) => {
          // DOM can survive arbitrary edits before the destination.
          const { map, index } = this.current(v.state);
          const target = index.lookup.get(d.id);
          if (!target) return;
          v.dispatch({
            selection: { anchor: map.mapPos(target.start) },
            scrollIntoView: true,
          });
          v.focus();
        },
        t.styles,
      );
    const el = label(v.dom.ownerDocument, t, i);
    if (t.kind === "eq") Inline.cleanup.set(el, alignEquation(el));
    return el;
  }
  destroy(el: HTMLElement) {
    Inline.cleanup.get(el)?.();
  }
  ignoreEvent() {
    return "ids" in this.token;
  }
}

type Dirty = NonNullable<Patch["dirty"]>;
function affected(
  dirty: Dirty,
  from: number,
  to: number,
  t: Definition | Reference,
) {
  return (
    (from <= dirty.to && to >= dirty.from) ||
    ("ids" in t ? t.ids.some((id) => dirty.ids.has(id)) : dirty.ids.has(t.id))
  );
}
function additions(
  state: EditorState,
  i: Index,
  current: Current,
  dirty?: Dirty,
  visible?: Snapshot,
) {
  const marks: Range<Decoration>[] = [];
  for (const d of i.definitions) {
    if (!i.options[d.kind] || (dirty && !affected(dirty, d.start, d.to, d)))
      continue;
    const widget = new Inline(d, current, visible?.index);
    if (d.kind === "sec") {
      const pos =
        d.start +
        (state.doc.lineAt(d.start).text.match(/^ *#+\s+/)?.[0].length ?? 0);
      if (showSection(d, i.numbering))
        marks.push(Decoration.widget({ widget, side: 1, token: d }).range(pos));
      if (d.raw)
        marks.push(Decoration.replace({ token: d }).range(d.from, d.to));
    } else if (d.fenced) {
      marks.push(
        Decoration.widget({ widget, side: -1, block: true, token: d }).range(
          d.start,
        ),
      );
    } else if (!d.raw)
      marks.push(
        Decoration.widget({ widget, side: 1, token: d }).range(d.from),
      );
    else
      marks.push(Decoration.replace({ widget, token: d }).range(d.from, d.to));
  }
  for (const r of i.refs) {
    if ((dirty && !affected(dirty, r.from, r.to, r)) || !enabled(r.ids, i))
      continue;
    marks.push(
      Decoration.replace({
        widget: new Inline(r, current, visible?.index),
        token: r,
      }).range(r.from, r.to),
    );
  }
  return marks;
}

// Keep the complete set so leaving an editing region restores the same widget.
function reveal(state: EditorState, s: Snapshot, all: DecorationSet) {
  let marks = all;
  for (const range of state.selection.ranges) {
    for (const tokens of [s.index.definitions, s.index.refs]) {
      const [a, b] = bounds(tokens, s.map, range.from, range.to);
      if (a === b) continue;
      const from = s.map.mapPos(start(tokens[a])),
        to = s.map.mapPos(tokens[b - 1].to);
      const definition = "kind" in tokens[a];
      marks = marks.update({
        filterFrom: from,
        filterTo: to,
        filter: (x, y, m) =>
          x < from || y > to || "kind" in tokenOf(m) !== definition,
      });
    }
  }
  return marks;
}

export function decorations(state: EditorState, i: Index) {
  const s = snapshot(i, state.doc.length);
  return reveal(
    state,
    s,
    Decoration.set(
      additions(state, i, () => s),
      true,
    ),
  );
}

type LiveState = Snapshot & {
  all: DecorationSet;
  marks: DecorationSet;
  windowed: boolean;
};
// Small notes can keep every decoration. For long notes construct only
// the inline widgets in CodeMirror's rendered ranges, including its overscan.
const large = (s: Snapshot) =>
  !s.index.multiline && s.index.definitions.length + s.index.refs.length > 256;
export function viewportMarks(
  state: EditorState,
  s: Snapshot,
  current: Current,
  ranges: readonly { from: number; to: number }[],
) {
  const marks: Range<Decoration>[] = [];
  const i = s.index;
  let defEnd = 0,
    refEnd = 0;
  for (const { from, to } of ranges) {
    const [a, b] = bounds(i.definitions, s.map, from, to),
      [c, d] = bounds(i.refs, s.map, from, to);
    const definitions = i.definitions.slice(Math.max(defEnd, a), b);
    const refs = i.refs.slice(Math.max(refEnd, c), d);
    defEnd = b;
    refEnd = d;
    if (!s.map.empty) {
      for (let j = 0; j < definitions.length; j++) {
        const t = definitions[j];
        definitions[j] = {
          ...t,
          start: s.map.mapPos(t.start),
          from: s.map.mapPos(t.from),
          to: s.map.mapPos(t.to),
        };
      }
      for (let j = 0; j < refs.length; j++) {
        const t = refs[j];
        refs[j] = { ...t, from: s.map.mapPos(t.from), to: s.map.mapPos(t.to) };
      }
    }
    marks.push(
      ...additions(state, { ...i, definitions, refs }, current, undefined, s),
    );
  }
  return reveal(state, s, Decoration.set(marks, true));
}
export function visibleEditor(field: StateField<LiveState | null>) {
  const current: Current = (state) => state.field(field)!;
  function render(view: EditorView) {
    const s = view.state.field(field);
    return s?.windowed
      ? viewportMarks(view.state, s, current, view.visibleRanges)
      : Decoration.none;
  }
  return ViewPlugin.fromClass(
    class {
      marks: DecorationSet;
      constructor(view: EditorView) {
        this.marks = render(view);
      }
      update(u: ViewUpdate) {
        const s = u.state.field(field),
          prior = u.startState.field(field);
        if (!s?.windowed) {
          this.marks = Decoration.none;
          return;
        }
        if (u.viewportChanged || s !== prior) this.marks = render(u.view);
      }
    },
    { decorations: (v) => v.marks },
  );
}
export function editorField(
  index: (source: string) => Index,
  active: (state: EditorState) => boolean,
) {
  const current: Current = (state) => state.field(field)!;
  function create(state: EditorState): LiveState | null {
    if (!active(state)) return null;
    const i = index(state.doc.toString());
    if (!i.options.live) return null;
    const s = snapshot(i, state.doc.length);
    if (large(s))
      return {
        ...s,
        all: Decoration.none,
        marks: Decoration.none,
        windowed: true,
      };
    const all = Decoration.set(additions(state, i, current), true);
    return { ...s, all, marks: reveal(state, s, all), windowed: false };
  }
  const field: StateField<LiveState | null> =
    StateField.define<LiveState | null>({
      create,
      update(value, tr) {
        if (!active(tr.state)) return null;
        if (!value)
          return tr.reconfigured || !active(tr.startState)
            ? create(tr.state)
            : null;
        if (!tr.docChanged && !tr.selection) return value;
        const s: Patch = tr.docChanged
          ? updateIndex(value, tr, index)
          : { index: value.index, map: value.map };
        let all = value.all;
        if (large(s))
          return {
            index: s.index,
            map: s.map,
            all: Decoration.none,
            marks: Decoration.none,
            windowed: true,
          };
        const dirty = s.dirty;
        if (dirty === null || value.windowed)
          all = Decoration.set(additions(tr.state, s.index, current), true);
        else if (tr.docChanged) {
          all = all.map(tr.changes);
          if (dirty)
            all = all.update({
              filter: (a, b, m) => !affected(dirty, a, b, tokenOf(m)),
              add: additions(tr.state, s.index, current, dirty),
              sort: true,
            });
        }
        return {
          index: s.index,
          map: s.map,
          all,
          marks: reveal(tr.state, s, all),
          windowed: false,
        };
      },
      provide: (f) =>
        EditorView.decorations.from(f, (v) => v?.marks ?? Decoration.none),
    });
  return field;
}
