import { editorLivePreviewField } from "obsidian";
import type { Index } from "./index.ts";
import { editorField, visibleEditor } from "./decorations.ts";
export function live(index: (s: string) => Index) {
  const field = editorField(
    index,
    (state) => !!state.field(editorLivePreviewField, false),
  );
  return [field, visibleEditor(field)];
}
