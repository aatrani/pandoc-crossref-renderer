import {
  PluginSettingTab,
  Setting,
  type SettingDefinitionControl,
} from "obsidian";
import type Renderer from "./main.ts";
import { defaults } from "./model.ts";

const names: Record<keyof typeof defaults, string> = {
  eq: "Equations",
  fig: "Figures",
  tbl: "Tables",
  lst: "Code listings",
  lstCaption: "Listing caption",
  lstPrefix: "Listing singular prefix",
  lstPlural: "Listing plural prefix",
  sec: "Sections",
  live: "Live Preview",
  reading: "Reading view",
  warn: "Highlight unresolved references",
  equation: "Display equation",
  eqRef: "Inline equation number",
  figCaption: "Figure caption",
  tblCaption: "Table caption",
  pair: "Pair separator",
  range: "Range separator",
  eqPrefix: "Equation singular prefix",
  eqPlural: "Equation plural prefix",
  figPrefix: "Figure singular prefix",
  figPlural: "Figure plural prefix",
  tblPrefix: "Table singular prefix",
  tblPlural: "Table plural prefix",
  secPrefix: "Section singular prefix",
  secPlural: "Section plural prefix",
};

export class Settings extends PluginSettingTab {
  constructor(private owner: Renderer) {
    super(owner.app, owner);
  }
  getSettingDefinitions(): SettingDefinitionControl[] {
    return Object.entries(names).map(([key, name]) => ({
      name,
      desc: [
        "equation",
        "eqRef",
        "figCaption",
        "tblCaption",
        "lstCaption",
      ].includes(key)
        ? "Use {n} for the number and {text} for caption text."
        : undefined,
      control: {
        key,
        type:
          typeof this.getControlValue(key) === "boolean" ? "toggle" : "text",
      },
    }));
  }
  getControlValue(key: string): unknown {
    return this.owner.options[key as keyof typeof defaults];
  }
  async setControlValue(key: string, value: unknown) {
    if (
      !Object.hasOwn(defaults, key) ||
      typeof value !== typeof this.getControlValue(key)
    )
      return;
    this.owner.options = { ...this.owner.options, [key]: value };
    await this.owner.refresh();
  }
  // Older Obsidian versions call display directly.
  display() {
    this.containerEl.empty();
    for (const { name, desc, control } of this.getSettingDefinitions()) {
      const row = new Setting(this.containerEl).setName(name);
      if (typeof desc === "string") row.setDesc(desc);
      const value = this.getControlValue(control.key);
      if (typeof value === "boolean")
        row.addToggle((t) =>
          t
            .setValue(value)
            .onChange((v) => this.setControlValue(control.key, v)),
        );
      else
        row.addText((t) =>
          t
            .setValue(String(value))
            .onChange((v) => this.setControlValue(control.key, v)),
        );
    }
  }
}
