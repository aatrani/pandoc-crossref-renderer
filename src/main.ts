import {
  Plugin,
  parseYaml,
  MarkdownView,
  MarkdownRenderChild,
  TFile,
} from "obsidian";
import { alignEquation } from "./alignment.ts";
import type { Extension } from "@codemirror/state";
import { defaults } from "./model.ts";
import { build, type Index } from "./index.ts";
import { live } from "./live.ts";
import { reading, candidate } from "./reading.ts";
import { ReadingCache } from "./reading-cache.ts";
import { Settings } from "./settings.ts";
import { Suggest } from "./suggest.ts";
export default class Renderer extends Plugin {
  options = { ...defaults };
  extensions: Extension[] = [];
  cache = new Map<string, Index>();
  private previews = new ReadingCache();
  index = (source: string) => {
    let result = this.cache.get(source);
    if (!result) {
      result = build(source, this.options, parseYaml);
      if (this.cache.size >= 5)
        this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(source, result);
    }
    return result;
  };
  async refresh() {
    this.cache.clear();
    this.previews.clear();
    this.extensions[0] = live(this.index);
    this.app.workspace.updateOptions();
    await this.saveData(this.options);
  }
  async onload() {
    Object.assign(this.options, await this.loadData());
    this.extensions.push(live(this.index));
    this.registerEditorExtension(this.extensions);
    this.registerEditorSuggest(new Suggest(this));
    this.addSettingTab(new Settings(this));
    const vault = this.app.vault;
    // Obsidian retains unchanged preview sections across mode switches.
    // A label inserted elsewhere can invalidate every one of those numbers.
    const rendered = new WeakMap<MarkdownView, TFile>();
    const changed = new WeakSet<MarkdownView>();
    const refreshPreview = () => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view || !changed.has(view) || view.getMode() !== "preview") return;
      changed.delete(view);
      if (view.file && rendered.get(view) === view.file)
        view.previewMode.rerender(true);
    };
    this.registerEvent(this.app.workspace.on("layout-change", refreshPreview));
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", refreshPreview),
    );
    this.registerEvent(
      this.app.workspace.on("editor-change", (_editor, info) => {
        if (info.file) this.previews.invalidate(info.file.path);
        if (info instanceof MarkdownView && rendered.get(info) === info.file)
          changed.add(info);
      }),
    );
    this.registerEvent(
      vault.on("modify", (f) => this.previews.invalidate(f.path)),
    );
    this.registerEvent(
      vault.on("delete", (f) => this.previews.invalidate(f.path)),
    );
    this.registerEvent(
      vault.on("rename", (f, old) => {
        this.previews.invalidate(old);
        this.previews.invalidate(f.path);
      }),
    );
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!this.options.reading || !candidate(el)) return;
      const file = this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      if (!(file instanceof TFile)) return;
      const active = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (active?.file === file && active.getMode() === "preview")
        rendered.set(active, file);
      const render = (note?: { source: string; index: Index }) => {
        if (!note) return;
        const info = ctx.getSectionInfo(el);
        if (!info) return;
        const { source, index: i } = note;
        reading(
          el,
          i,
          info.lineStart,
          info.lineEnd,
          (d) => {
            const leaf =
              this.app.workspace
                .getLeavesOfType("markdown")
                .find(
                  (l) =>
                    l.view instanceof MarkdownView &&
                    l.view.containerEl.contains(el),
                ) ?? this.app.workspace.getLeaf();
            const line = source.slice(0, d.start).split("\n").length - 1;
            void leaf.openFile(file, { eState: { line } });
          },
          (number) => {
            const child = new MarkdownRenderChild(el);
            child.register(alignEquation(number));
            ctx.addChild(child);
          },
        );
      };
      const note = this.previews.get(
        file,
        () => {
          const view = this.app.workspace.getActiveViewOfType(MarkdownView);
          if (view?.file === file && view.getMode() === "preview") {
            const source = view.getViewData();
            if (source) return source;
          }
          return vault.cachedRead(file);
        },
        this.index,
      );
      if (note instanceof Promise) return note.then(render);
      render(note);
    });
  }
}
