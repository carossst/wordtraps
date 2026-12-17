"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const content = JSON.parse(read("content.json"));

describe("French sentences and the complete C1 level (3.9.0)", () => {
  it("gives every A1 card a French sentence with its English translation", () => {
    const a1 = content.items.filter((it) => it.level === "A1");
    expect(a1.length).toBeGreaterThan(0);
    for (const it of a1) {
      expect(it.usageFr.trim().length).toBeGreaterThan(0);
      expect(it.usageEn.trim().length).toBeGreaterThan(0);
    }
  });

  it("gives sentences in pairs only", () => {
    for (const it of content.items) {
      expect(Boolean(it.usageFr)).toBe(Boolean(it.usageEn));
    }
  });

  it("has at least 20 same and 20 different cards in C1, so the exam draws from more than its 20", () => {
    const c1 = content.items.filter((it) => it.level === "C1");
    expect(
      c1.filter((it) => it.correctAnswer === true).length
    ).toBeGreaterThanOrEqual(20);
    expect(
      c1.filter((it) => it.correctAnswer === false).length
    ).toBeGreaterThanOrEqual(20);
  });

  it("keeps ids unique and the declared total in step", () => {
    const ids = content.items.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(content.totalItems).toBe(content.items.length);
    expect(read("config.js")).toContain(`poolSize: ${content.items.length},`);
  });

  it("shows the sentence after the answer only, in the game and on the levels page", () => {
    const ui = read("ui.js");
    expect(ui).toContain('class="wt-usage"');
    expect(ui).toContain("stableExplanation && usageFr && usageEn");
    expect(ui).toContain("wt-mistake-usage");
    const levels = read("levels.js");
    expect(levels).toContain("wt-lv-usage");
    expect(read("config.js")).toContain('usageLabel: "In a sentence:"');
  });
});
