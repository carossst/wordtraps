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
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// Plays today's 5 on the levels page (all "same"), then returns the result screen.
async function playDaily(navigatorLike, saved) {
  let onClick;
  const app = {
    innerHTML: "",
    focus() {},
    addEventListener: (type, fn) => (onClick = fn)
  };
  const status = { textContent: "", isConnected: true };
  const win = createWindowLike({
    navigator: navigatorLike,
    location: { hostname: "localhost", search: "?start=daily" },
    scrollTo() {},
    fetch: async () => ({ ok: true, json: async () => content })
  });
  const events = [];
  win.goatcounter = { count: (e) => events.push(e.path) };
  const document = {
    body: { classList: { toggle() {} } },
    getElementById: (id) =>
      ({ "wt-levels-app": app, "wt-lv-share-status": status })[id] || null
  };
  for (const file of ["config.js", "levels-logic.js", "daily-habit.js"])
    loadBrowserScript(file, { window: win, document });
  if (saved)
    win.localStorage.setItem(
      win.WT_CONFIG.storage.storageKey + ":daily-first",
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
  for (let i = 0; i < 5; i++) {
    await click("data-lv-answer", "true");
    await click("data-lv-action", "next");
  }
  return {
    app,
    status,
    events,
    press: (action) => click("data-lv-action", action)
  };
}

describe("today's 5 traps: share and copy", () => {
  it("copies the date, the score, a matching grid and the tagged link", async () => {
    const writeText = vi.fn(async () => {});
    const { app, status, press } = await playDaily({
      clipboard: { writeText }
    });
    await press("copy-daily");
    const text = writeText.mock.calls[0][0];
    const [, score] = text.match(/^Word Traps · \d{4}-\d\d-\d\d · (\d)\/5\n/);
    expect(text.match(/🟩/gu)).toHaveLength(Number(score));
    expect(text.match(/🟥/gu)).toHaveLength(5 - Number(score));
    expect(text).toContain("/levels/?start=daily&wt-source=share");
    expect(status.textContent).toMatch(/^Copied/);
    // Same as the home card: no download attribute, so phones can open the calendar.
    expect(app.innerHTML).toMatch(/href="\/reminder\.ics">/);
  });

  it("shares the first score of the day after a replay", async () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const writeText = vi.fn(async () => {});
    const nav = { clipboard: { writeText } };
    const first = [true, false, false, false, false];
    const replay = await playDaily(nav, { day, outcomes: first });
    await replay.press("copy-daily");
    expect(writeText.mock.calls[0][0]).toContain("1/5\n🟩🟥🟥🟥🟥\n");
    expect(replay.app.innerHTML).toContain("Your first score today, 1/5");
    // Yesterday's score is not today's first.
    const fresh = await playDaily(nav, { day: "2020-01-01", outcomes: first });
    expect(fresh.app.innerHTML).not.toContain("Your first score today");
  });

  it("shows Share only when the browser has it, and counts copies apart", async () => {
    const clipboard = { writeText: async () => {} };
    const without = await playDaily({ clipboard });
    expect(without.app.innerHTML).not.toContain("share-daily");
    await without.press("copy-daily");
    expect(without.events).toContain("levels-daily-copy");
    expect(without.events).not.toContain("levels-daily-share");
    const phone = await playDaily({ clipboard, share: async () => {} });
    expect(phone.app.innerHTML).toContain("share-daily");
    await phone.press("share-daily");
    expect(phone.events).toContain("levels-daily-share");
  });

  it.each([
    ["AbortError", 0],
    ["InvalidStateError", 0],
    ["NotAllowedError", 1]
  ])("after a share %s, copies %i time(s)", async (name, copies) => {
    const writeText = vi.fn(async () => {});
    const share = vi.fn(async () => {
      throw Object.assign(new Error(name), { name });
    });
    const { press } = await playDaily({ share, clipboard: { writeText } });
    await press("share-daily");
    expect(share).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledTimes(copies);
  });
});
