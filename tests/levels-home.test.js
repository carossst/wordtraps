"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  createWindowLike,
  loadBrowserScript
} = require("./helpers/browser-loader");

const root = path.resolve(__dirname, "..");
const items = JSON.parse(
  fs.readFileSync(path.join(root, "content.json"), "utf8")
).items;

function loadAll() {
  const windowLike = createWindowLike({ open: () => {} });
  loadBrowserScript("config.js", { window: windowLike });
  loadBrowserScript("levels-logic.js", { window: windowLike });
  loadBrowserScript("ui.js", { window: windowLike });
  return windowLike;
}

function idsFor(level, n) {
  return items
    .filter((it) => it.level === level)
    .slice(0, n)
    .map((it) => Number(it.id));
}

function progressWith(levels) {
  return { version: 1, name: "", levels };
}

function renderHome(win, opts) {
  const o = opts || {};
  const cfg = win.WT_CONFIG;
  if (o.progress) {
    win.localStorage.setItem(
      cfg.levelsPath.progressStorageKey,
      JSON.stringify(o.progress)
    );
  }
  const storage = {
    isPremium: () => o.premium === true,
    getRunsBalance: () => (o.runsLeft == null ? 3 : o.runsLeft),
    getRunNumber: () => o.runs || 0,
    getCounters: () => ({ runCompletes: o.runs || 0, runStarts: o.runs || 0 })
  };
  const fakeThis = {
    config: cfg,
    wording: win.WT_WORDING,
    storage,
    _nav: {},
    _runtime: {
      contentItems: o.loading ? [] : items,
      contentTotal: o.loading ? 0 : items.length
    }
  };
  return win.WT_UI.prototype._renderLanding.call(fakeThis);
}

function text(html) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("levels-first home (v3.9.2)", () => {
  it("homeModel leads a new player to A1 practice", () => {
    const api = loadAll().WT_Levels;
    const m = api.homeModel(items, null, false, {});
    expect(m.started).toBe(false);
    expect(m.next).toEqual({ kind: "practice", level: "A1", resume: false });
    expect(m.levels.map((x) => x.access.reason)).toEqual([
      "",
      "premium",
      "premium",
      "premium",
      "premium"
    ]);
    expect(m.levels[0].current).toBe(true);
  });

  it("homeModel asks for the exam once enough A1 words are known", () => {
    const api = loadAll().WT_Levels;
    const p = progressWith({ A1: { knownIds: idsFor("A1", 20) } });
    const m = api.homeModel(items, p, false, {});
    expect(m.next).toEqual({ kind: "exam", level: "A1", resume: true });
  });

  it("homeModel asks a free player to unlock A2 after passing A1", () => {
    const api = loadAll().WT_Levels;
    const p = progressWith({
      A1: { bestExam: 19, passedAt: "2026-12-01T00:00:00Z", knownIds: [] }
    });
    expect(api.homeModel(items, p, false, {}).next).toEqual({
      kind: "paid",
      level: "A2",
      resume: false
    });
    expect(api.homeModel(items, p, true, {}).next).toEqual({
      kind: "practice",
      level: "A2",
      resume: false
    });
  });

  it("homeModel has nothing left once every level is passed", () => {
    const api = loadAll().WT_Levels;
    const passed = {};
    api.LEVELS.forEach((l) => {
      passed[l] = { bestExam: 18, passedAt: "2026-12-01T00:00:00Z" };
    });
    const m = api.homeModel(items, progressWith(passed), true, {});
    expect(m.next.kind).toBe("done");
    expect(m.levels.every((x) => !x.current)).toBe(true);
  });

  it("shows one main step, the 5-level road and the offer to a new player", () => {
    const html = renderHome(loadAll());
    const t = text(html);
    expect(html).toContain("wt-card--levels-home");
    expect(t).toContain("French false friends in 5 levels");
    expect(html.match(/wt-btn--primary/g)).toHaveLength(1);
    expect(html).toContain('data-levels-query="level=A1&amp;start=practice"');
    expect(t).toContain("Start level A1");
    expect(html.match(/class="wt-road__item/g)).toHaveLength(5);
    expect(t).toContain("All levels, exams and certificates.");
    expect(html).toContain('data-action="start-run"');
    // The daily five waits for a first finished game.
    expect(html).not.toContain('data-levels-query="start=daily"');
  });

  it("keeps the free A1 path first when the free games are used up", () => {
    const p = progressWith({ A1: { knownIds: idsFor("A1", 6) } });
    const html = renderHome(loadAll(), { progress: p, runsLeft: 0, runs: 3 });
    const t = text(html);
    expect(t).toContain("Continue level A1");
    expect(t).toContain("6 of 59 words known so far");
    expect(html).not.toContain('data-action="start-run"');
  });

  it("opens free A2 practice after A1 is passed, then asks for Full access for the exam", () => {
    const p = progressWith({
      A1: { bestExam: 19, passedAt: "2026-12-01T00:00:00Z" }
    });
    const html = renderHome(loadAll(), { progress: p, runs: 2 });
    const t = text(html);
    expect(t).toContain("Start level A2");
    expect(html).toContain('data-levels-query="level=A2&amp;start=practice"');
    expect(t).toContain("Passed · 19/20");
    expect(t).toContain("Free practice");
    expect(html.match(/is-locked/g)).toHaveLength(3);

    const ready = progressWith({
      A1: { bestExam: 19, passedAt: "2026-12-01T00:00:00Z" },
      A2: { knownIds: idsFor("A2", 20) }
    });
    const t2 = text(renderHome(loadAll(), { progress: ready, runs: 2 }));
    expect(t2).toContain("Unlock the A2 exam");
  });

  it("keeps A2 practice locked until A1 is passed, and paid with an empty config", () => {
    const win = loadAll();
    const api = win.WT_Levels;
    const cfg = win.WT_CONFIG;
    const before = api.levelAccess(items, "A2", progressWith({}), false, cfg);
    expect(before).toEqual({ status: "locked", reason: "premium" });
    expect(api.canPractice(before)).toBe(false);

    const p = progressWith({
      A1: { bestExam: 19, passedAt: "2026-12-01T00:00:00Z" }
    });
    const after = api.levelAccess(items, "A2", p, false, cfg);
    expect(after).toEqual({
      status: "locked",
      reason: "premium",
      practiceFree: true
    });
    expect(api.canPractice(after)).toBe(true);
    expect(api.levelAccess(items, "A2", p, true, cfg)).toEqual({
      status: "open",
      reason: ""
    });
    expect(api.levelAccess(items, "A2", p, false, {}).practiceFree).toBe(
      undefined
    );
    const b1 = progressWith({
      A1: { bestExam: 19, passedAt: "2026-12-01T00:00:00Z" },
      A2: { bestExam: 18, passedAt: "2026-12-02T00:00:00Z" }
    });
    expect(api.levelAccess(items, "B1", b1, false, cfg).practiceFree).toBe(
      undefined
    );
  });

  it("shows today's 5 traps as a card, then the series once played", () => {
    const win = loadAll();
    loadBrowserScript("daily-habit.js", { window: win });
    const fresh = renderHome(win, { runs: 1 });
    expect(fresh).toContain("wt-daily-card");
    expect(text(fresh)).toContain(
      "Five word pairs a day, the same for everyone. Free."
    );
    expect(text(fresh)).toContain("Play today&#39;s 5");
    expect(fresh).toContain('href="/reminder.ics"');

    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const today =
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    const key = win.WT_CONFIG.storage.storageKey + ":daily-habit";
    win.WT_DailyHabit.record(key, win.WT_DailyHabit.shiftDay(today, -1));
    win.WT_DailyHabit.record(key, today);
    const done = text(renderHome(win, { runs: 1 }));
    expect(done).toContain("Done for today. 2-day streak. New traps tomorrow.");
    expect(done).toContain("Play them again");
    expect(done).toContain("Missing one day a week keeps your streak.");
  });

  it("shows the first step disabled while the words load", () => {
    const html = renderHome(loadAll(), { loading: true });
    expect(html).toMatch(/wt-btn--primary"[^>]*disabled/);
    expect(text(html)).toContain("Start level A1");
    expect(text(html)).not.toContain("Coming soon");
    expect(text(html)).toContain("Full access");
  });
});
