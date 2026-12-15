"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const content = JSON.parse(
  fs.readFileSync(path.join(root, "content.json"), "utf8")
);
const byId = new Map(content.items.map((it) => [it.id, it]));

describe("contested answers reviewed by Caro (3.8.1)", () => {
  it("switches the 8 shared-meaning pairs to same meaning", () => {
    for (const id of [91, 99, 237, 241, 271, 275, 279, 285]) {
      const it = byId.get(id);
      expect(it.correctAnswer).toBe(true);
      expect(it.tag).toBe("true_friend");
    }
  });

  it("keeps the 6 traps as different meaning, each with an example sentence", () => {
    for (const id of [22, 214, 220, 254, 265, 280]) {
      const it = byId.get(id);
      expect(it.correctAnswer).toBe(false);
      expect(it.exampleFr.trim().length).toBeGreaterThan(0);
      expect(it.exampleEn.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps every tag in line with its answer", () => {
    for (const it of content.items) {
      expect(it.tag).toBe(it.correctAnswer ? "true_friend" : "false_friend");
    }
  });

  it("gives examples in pairs only", () => {
    for (const it of content.items) {
      expect(Boolean(it.exampleFr)).toBe(Boolean(it.exampleEn));
    }
  });

  it("keeps the content breakdown and version in step", () => {
    const same = content.items.filter((it) => it.correctAnswer).length;
    expect(content.breakdown.trueItems).toBe(same);
    expect(content.breakdown.falseItems).toBe(content.items.length - same);
    const config = fs.readFileSync(path.join(root, "config.js"), "utf8");
    expect(config).toContain(`contentVersion: "${content.version}"`);
  });

  it("shows the example sentences in the game and on the levels page", () => {
    const ui = fs.readFileSync(path.join(root, "ui.js"), "utf8");
    expect(ui).toContain('class="wt-term-examples"');
    expect(ui).toContain("exBox.hidden");
    const levels = fs.readFileSync(path.join(root, "levels.js"), "utf8");
    expect(levels).toContain("wt-lv-example");
  });
});
