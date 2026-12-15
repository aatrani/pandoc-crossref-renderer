import { JSDOM as BaseDOM } from "jsdom";

// Obsidian adds createEl to Nodes in each window.
export class JSDOM extends BaseDOM {
  constructor(...args) {
    super(...args);
    this.window.Node.prototype.createSpan = function () {
      return this.createEl("span");
    };
    this.window.Node.prototype.createEl = function (tag) {
      return this.appendChild(this.ownerDocument.createElement(tag));
    };
  }
}
