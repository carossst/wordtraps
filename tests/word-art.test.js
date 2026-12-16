"use strict";

const fs = require("node:fs");
const path = require("node:path");

const art = require("../word-art.js");

function read(relativePath) {
  return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
}

const content = JSON.parse(read("content.json"));

describe("word art above the words (v3.10.0)", () => {
  test("every content category has its own drawing", () => {
    const categories = new Set(content.items.map((it) => it.category));
    for (const category of categories) {
      expect(Object.keys(art.THEME_BY_CATEGORY)).toContain(category);
    }
    expect(art.themeFor({ category: "Business" })).toBe("business");
    expect(art.themeFor({ category: "Gastronomie" })).toBe("food");
    expect(art.themeFor({ category: "Unknown" })).toBe("daily");
  });

  test("before the answer the picture never hints at it", () => {
    const same = art.render({
      id: 1,
      category: "Business",
      correctAnswer: true
    });
    const diff = art.render({
      id: 2,
      category: "Business",
      correctAnswer: false
    });
    expect(same).toBe(diff);
    expect(same).toContain('data-state="ask"');
    expect(same).not.toContain("wa-jaw");
    expect(same).not.toContain("wa-bridge");
  });

  test("after the answer: a trap for false friends, a bridge for same meaning", () => {
    const trap = art.render(
      { id: 3, category: "Gastronomie", correctAnswer: false },
      { reveal: true }
    );
    const bridge = art.render(
      { id: 4, category: "Gastronomie", correctAnswer: true },
      { reveal: true }
    );
    expect(trap).toContain('data-state="trap"');
    expect(trap).toContain("wa-jaw");
    expect(bridge).toContain('data-state="bridge"');
    expect(bridge).toContain("wa-bridge");
  });

  test("a re-rendered result does not play its animation twice", () => {
    const item = { id: 5, category: "Business", correctAnswer: false };
    art.render(item);
    expect(art.render(item, { reveal: true })).not.toContain("data-still");
    expect(art.render(item, { reveal: true })).toContain('data-still="1"');
    art.render({ id: 6, category: "Business", correctAnswer: true });
    expect(art.render(item, { reveal: true })).not.toContain("data-still");
  });

  test("the game, the levels page and the offline cache load it", () => {
    expect(read("index.html")).toContain('src="./word-art.js"');
    expect(read("levels/index.html")).toContain('src="/word-art.js"');
    const sw = read("sw.js");
    expect(sw).toContain('"./word-art.js"');
    expect(sw).toContain('path === "/word-art.js"');
  });

  test("app style: white word card and white answer buttons, like the rest of the game", () => {
    const css = read("style.css");
    expect(css).toContain("v3.12.0: APP STYLE");
    expect(css).not.toContain("--wt-panel: 30 58 138;");
    const block = css.slice(css.indexOf("v3.12.0: APP STYLE"));
    expect(block).not.toContain("--answer-fill: 3 105 161;");
    expect(block).toMatch(
      /\.wt-choice--diff \{\s*background: rgb\(var\(--surface\)\)/
    );
    expect(css).toContain(".wt-word-art[data-still]");
    expect(css).toContain("prefers-reduced-motion");
  });
  test("the drawings keep green and red for the player's result only", () => {
    const all = [true, false].map((same) =>
      art.render(
        {
          id: 1,
          termFr: "a",
          termEn: "b",
          category: "Business",
          correctAnswer: same
        },
        { reveal: true }
      )
    );
    for (const svg of all) {
      expect(svg).not.toMatch(
        /#(16a34a|22c55e|15803d|dc2626|b91c1c|ef4444|7f1d1d)/i
      );
    }
  });
});
