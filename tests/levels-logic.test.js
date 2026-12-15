"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { loadBrowserScript } = require("./helpers/browser-loader");

const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const items = JSON.parse(read("content.json")).items;

function L() {
  return loadBrowserScript("levels-logic.js", {}).window.WT_Levels;
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const cfg = {
  levelsPath: {
    freeLevels: ["A1"],
    examSize: 20,
    passRatio: 0.8,
    practiceSize: 10
  }
};

describe("CEFR levels path (v3.7.0)", () => {
  it("counts every card under exactly one level", () => {
    const api = L();
    const stats = api.levelStats(items);
    const total = api.LEVELS.reduce((n, l) => n + stats[l].total, 0);
    expect(total).toBe(items.length);
  });

  it("has every level from A1 to C1 ready for a balanced exam (C1 since 3.9.0)", () => {
    const api = L();
    for (const l of api.LEVELS) {
      expect(api.isLevelReady(items, l, cfg)).toBe(true);
    }
    const p = api.emptyProgress();
    expect(api.levelAccess(items, "C1", p, true, cfg).status).toBe("locked");
    api.recordExam(p, "B2", 18, cfg, "2026-12-15T00:00:00Z");
    expect(api.levelAccess(items, "C1", p, true, cfg)).toEqual({
      status: "open",
      reason: ""
    });
  });

  it("builds exams of 20 cards, 10 same and 10 different, from the right level, never 3 identical answers in a row", () => {
    const api = L();
    for (const l of ["A1", "A2", "B1", "B2", "C1"]) {
      for (let seed = 1; seed <= 30; seed++) {
        const exam = api.buildExam(items, l, cfg, seeded(seed));
        expect(exam.length).toBe(20);
        expect(new Set(exam.map((it) => it.id)).size).toBe(20);
        expect(exam.filter((it) => it.correctAnswer === true).length).toBe(10);
        for (const it of exam) expect(it.level).toBe(l);
        for (let i = 2; i < exam.length; i++) {
          const run =
            exam[i].correctAnswer === exam[i - 1].correctAnswer &&
            exam[i - 1].correctAnswer === exam[i - 2].correctAnswer;
          expect(run).toBe(false);
        }
      }
    }
  });

  it("cannot be passed by guessing from spelling alone", () => {
    const api = L();
    for (const l of ["A1", "A2", "B1", "B2"]) {
      for (let seed = 1; seed <= 50; seed++) {
        const exam = api.buildExam(items, l, cfg, seeded(seed));
        const guessRight = exam.filter(
          (it) => api.sameSpelling(it) === (it.correctAnswer === true)
        ).length;
        expect(guessRight).toBeLessThanOrEqual(12);
      }
    }
  });

  it("passes at 16 out of 20", () => {
    const api = L();
    expect(api.passMark(cfg)).toBe(16);
    expect(api.isPassed(15, cfg)).toBe(false);
    expect(api.isPassed(16, cfg)).toBe(true);
  });

  it("keeps A1 free and puts A2 to C1 behind Full access, one level after another", () => {
    const api = L();
    const p = api.emptyProgress();
    expect(api.levelAccess(items, "A1", p, false, cfg)).toEqual({
      status: "open",
      reason: ""
    });
    expect(api.levelAccess(items, "A2", p, false, cfg).reason).toBe("premium");
    expect(api.levelAccess(items, "A2", p, true, cfg).reason).toBe("previous");

    api.recordExam(p, "A1", 15, cfg, "2026-12-14T00:00:00Z");
    expect(api.isLevelPassed(p, "A1")).toBe(false);
    expect(api.levelAccess(items, "A2", p, true, cfg).status).toBe("locked");

    api.recordExam(p, "A1", 17, cfg, "2026-12-14T00:00:00Z");
    expect(api.isLevelPassed(p, "A1")).toBe(true);
    expect(p.levels.A1.bestExam).toBe(17);
    expect(api.levelAccess(items, "A2", p, true, cfg).status).toBe("open");
    expect(api.levelAccess(items, "A2", p, false, cfg).reason).toBe("premium");

    api.recordExam(p, "A1", 12, cfg, "2026-12-15T00:00:00Z");
    expect(p.levels.A1.bestExam).toBe(17);
    expect(p.levels.A1.passedAt).toBe("2026-12-14T00:00:00Z");
  });

  it("serves practice cards not yet answered right first", () => {
    const api = L();
    const a1 = api.itemsForLevel(items, "A1");
    const known = a1.slice(0, a1.length - 10).map((it) => it.id);
    const set = api.buildPractice(items, "A1", cfg, seeded(7), known);
    expect(set.length).toBe(10);
    for (const it of set) expect(known.includes(it.id)).toBe(false);
  });

  it("recovers from damaged saved progress", () => {
    const api = L();
    const p = api.sanitizeProgress({
      name: 5,
      levels: { A1: { bestExam: "x", knownIds: "no" }, Z9: {} }
    });
    expect(p.name).toBe("");
    expect(p.levels.A1).toEqual({
      bestExam: 0,
      passedAt: "",
      knownIds: [],
      lastExamIds: []
    });
    expect(p.levels.Z9).toBeUndefined();
  });

  it("leans a retried exam on cards that were not in the last one", () => {
    const api = L();
    let overlap = 0;
    const runs = 200;
    for (let i = 0; i < runs; i++) {
      const first = api.buildExam(items, "A1", cfg, seeded(i + 1));
      const ids = first.map((it) => it.id);
      const second = api.buildExam(items, "A1", cfg, seeded(i + 1001), ids);
      expect(second.length).toBe(20);
      expect(second.filter((it) => it.correctAnswer).length).toBe(10);
      overlap += second.filter((it) => ids.includes(it.id)).length;
    }
    // Without avoidIds two A1 exams share about 10 cards; with it, clearly fewer.
    expect(overlap / runs).toBeLessThan(7);
  });

  it("remembers the last exam's cards per level and keeps them through a reload", () => {
    const api = L();
    const p = api.emptyProgress();
    api.rememberExamCards(p, "A1", [3, "4", "x"]);
    expect(api.lastExamIds(p, "A1")).toEqual([3, 4]);
    const back = api.sanitizeProgress(JSON.parse(JSON.stringify(p)));
    expect(api.lastExamIds(back, "A1")).toEqual([3, 4]);
    expect(api.lastExamIds(back, "B1")).toEqual([]);
  });

  it("gives everyone the same 5 traps on a given day, mixed, and new ones the next day", () => {
    const api = L();
    const a = api.buildDaily(items, "2026-12-15", cfg, 5);
    const b = api.buildDaily(items, "2026-12-15", cfg, 5);
    const c = api.buildDaily(items, "2026-12-16", cfg, 5);
    expect(a.length).toBe(5);
    expect(a.map((it) => it.id)).toEqual(b.map((it) => it.id));
    expect(a.map((it) => it.id)).not.toEqual(c.map((it) => it.id));
    const same = a.filter((it) => it.correctAnswer).length;
    expect(same === 2 || same === 3).toBe(true);
    expect(api.longestRun(a)).toBeLessThanOrEqual(2);
  });

  it("has a crawlable levels page linked from the home page, the sitemap and llms.txt", () => {
    const html = read("levels/index.html");
    expect(html).toMatch(/<h1[^>]*>[^<]*CEFR/);
    expect(html).toContain(
      'rel="canonical" href="https://wordtraps.com/levels/"'
    );
    expect(html).toContain("data-goatcounter");
    expect(html).toContain("/levels-logic.js");
    expect(read("index.html")).toContain('href="/levels/"');
    expect(read("sitemap.xml")).toContain(
      "<loc>https://wordtraps.com/levels/</loc>"
    );
    expect(read("llms.txt")).toContain("https://wordtraps.com/levels/");
  });
});
