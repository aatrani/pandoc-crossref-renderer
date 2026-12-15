import { PluginSettingTab, Setting } from "obsidian";
import type Renderer from "./main.ts";
import { defaults, kinds } from "./model.ts";
export class Settings extends PluginSettingTab {
  constructor(private owner: Renderer) {
    super(owner.app, owner);
  }
  display() {
    const el = this.containerEl;
    el.empty();
    const o = this.owner.options;
    const names = {
      eq: "Equations",
      fig: "Figures",
      tbl: "Tables",
      sec: "Sections",
      live: "Live Preview",
      reading: "Reading view",
      warn: "Highlight unresolved references",
    };
    for (const key of Object.keys(names) as (keyof typeof names)[]) {
      new Setting(el).setName(names[key]).addToggle((t) =>
        t.setValue(o[key]).onChange(async (v) => {
          o[key] = v;
          await this.owner.refresh();
        }),
      );
    }
    el.createEl("p", {
      text: "Use {n} for the number and {text} for caption text. Reopen Reading view after changes.",
    });
    const fields: Partial<Record<keyof typeof defaults, string>> = {
      equation: "Display equation",
      eqRef: "Inline equation number",
      figCaption: "Figure caption",
      tblCaption: "Table caption",
      pair: "Pair separator",
      range: "Range separator",
    };
    for (const k of kinds) {
      fields[`${k}Prefix`] = names[k] + " singular prefix";
      fields[`${k}Plural`] = names[k] + " plural prefix";
    }
    for (const [key, name] of Object.entries(fields)) {
      const values = o as Record<string, string | boolean>;
      new Setting(el).setName(name).addText((t) =>
        t.setValue(String(values[key])).onChange(async (v) => {
          values[key] = v;
          await this.owner.refresh();
        }),
      );
    }
  }
}
