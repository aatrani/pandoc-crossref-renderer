import { JSDOM as BaseDOM } from "jsdom";

// Obsidian adds createEl to Nodes in each window.
export class JSDOM extends BaseDOM {
  constructor(...args) {
    super(...args);
    this.window.createSpan = () => this.window.document.createElement("span");
    this.window.createFragment = () =>
      this.window.document.createDocumentFragment();
    this.window.Node.prototype.createEl = function (tag) {
      return this.appendChild(this.ownerDocument.createElement(tag));
    };
  }
}
