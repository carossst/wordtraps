"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  createWindowLike,
  loadBrowserScript
} = require("./helpers/browser-loader");

const root = path.resolve(__dirname, "..");
const content = JSON.parse(
  fs.readFileSync(path.join(root, "content.json"), "utf8")
);
const items = content.items;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// Loads the levels page on a challenge link (or the plain list) with a fake DOM.
async function openPage(search, saved) {
  let onClick;
  const app = {
    innerHTML: "",
    focus() {},
    addEventListener: (type, fn) => (onClick = fn),
    insertAdjacentHTML(where, html) {
      this.innerHTML = html + this.innerHTML;
    }
  };
  const status = { textContent: "", isConnected: true };
  const writeText = vi.fn(async () => {});
  const win = createWindowLike({
    navigator: { clipboard: { writeText } },
    location: { hostname: "localhost", search },
    scrollTo() {},
    fetch: async () => ({ ok: true, json: async () => content })
  });
  const document = {
    body: { classList: { toggle() {} } },
    getElementById: (id) =>
      ({ "wt-levels-app": app, "wt-lv-share-status": status })[id] || null
  };
  for (const file of ["config.js", "levels-logic.js"])
    loadBrowserScript(file, { window: win, document });
  if (saved)
    win.localStorage.setItem(
      win.WT_CONFIG.storage.storageKey + ":duels",
      JSON.stringify(saved)
    );
  loadBrowserScript("levels.js", { window: win, document });
  await flush();
  const click = async (name, value) => {
    const target = {
      hasAttribute: (n) => n === name,
      getAttribute: (n) => (n === name ? value : null)
    };
    onClick({ target: { closest: () => target } });
    await flush();
  };
  const press = (action) => click("data-lv-action", action);
  const answerAll = async () => {
    for (let i = 0; i < 5; i++) {
      await click("data-lv-answer", "true");
      await press("next");
    }
  };
  return { app, win, writeText, press, answerAll };
}

function freeCards() {
  const win = createWindowLike({});
  loadBrowserScript("config.js", { window: win });
  loadBrowserScript("levels-logic.js", { window: win });
  return { api: win.WT_Levels, cfg: win.WT_CONFIG };
}

describe("friend challenge", () => {
  it("carries five free cards and the score in the link", () => {
    const { api, cfg } = freeCards();
    const cards = api.buildDuel(items, cfg);
    expect(cards).toHaveLength(5);
    expect(cards.every((c) => c.level === "A1")).toBe(true);
    const duel = api.parseDuel(items, api.duelCode(cards, 4), cfg);
    expect(duel.score).toBe(4);
    expect(duel.cards.map((c) => c.id)).toEqual(cards.map((c) => c.id));
  });

  it("refuses links with paid cards, repeats or a bad score", () => {
    const { api, cfg } = freeCards();
    const a1 = items.filter((i) => i.level === "A1").slice(0, 5);
    const paid = items.find((i) => i.level === "B1");
    const ids = a1.map((i) => i.id);
    for (const code of [
      ["1", ...ids.slice(0, 4), paid.id, 3].join("-"),
      ["1", ids[0], ids[0], ids[1], ids[2], ids[3], 3].join("-"),
      ["1", ...ids, 6].join("-"),
      "<script>"
    ])
      expect(api.parseDuel(items, code, cfg)).toBeNull();
  });

  it("lets a player start one and copy a link with their score", async () => {
    const page = await openPage("?start=duel");
    await page.answerAll();
    await page.press("copy-duel");
    expect(page.writeText.mock.calls[0][0]).toMatch(
      /\/levels\/\?duel=1(-\d+){5}-[0-5]&wt-source=challenge/
    );
  });

  it("compares the friend's score and keeps the first try", async () => {
    const ids = items
      .filter((i) => i.level === "A1")
      .slice(0, 5)
      .map((i) => i.id);
    const page = await openPage("?duel=1-" + ids.join("-") + "-5");
    expect(page.app.innerHTML).toContain("Score to beat: 5/5");
    await page.press("duel-accept");
    await page.answerAll();
    expect(page.app.innerHTML).toMatch(/Your friend wins|It’s a tie!/);
    const again = await openPage("?duel=1-" + ids.join("-") + "-5", {
      [ids.join("-")]: { mine: 2, own: false }
    });
    expect(again.app.innerHTML).toContain("Your first score counts.");
    expect(again.app.innerHTML).toContain("You 2 · Your friend 5");
  });

  it("says so when the link is your own or broken", async () => {
    const ids = items
      .filter((i) => i.level === "A1")
      .slice(0, 5)
      .map((i) => i.id);
    const own = await openPage("?duel=1-" + ids.join("-") + "-3", {
      [ids.join("-")]: { mine: 3, own: true }
    });
    expect(own.app.innerHTML).toContain("This is your own challenge.");
    const bad = await openPage("?duel=nope");
    expect(bad.app.innerHTML).toContain("This challenge link does not work.");
  });
});

describe("home dots", () => {
  it("counts sets of known words", () => {
    const { api } = freeCards();
    expect(api.lessonDots(0, 59, 10)).toEqual({ dots: 6, done: 0 });
    expect(api.lessonDots(25, 59, 10)).toEqual({ dots: 6, done: 2 });
    expect(api.lessonDots(59, 59, 10)).toEqual({ dots: 6, done: 6 });
  });
});
