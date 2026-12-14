import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const content = JSON.parse(read("content.json"));
const seo = JSON.parse(read("seo-pages.json"));
const byId = new Map(content.items.map((i) => [i.id, i]));

const norm = (s) =>
  String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function curatedRuns() {
  const src = read("config.js");
  const block = src.match(/cardIdsByRun:\s*\{([\s\S]*?)\}\s*\}/);
  const runs = {};
  for (const m of block[1].matchAll(/(\d+):\s*\[([^\]]*)\]/g)) {
    runs[m[1]] = m[2].split(",").map((x) => Number(x.trim()));
  }
  return runs;
}

describe("curated free-run openings (v3.6.4)", () => {
  it("cannot be won by guessing from spelling alone", () => {
    for (const ids of Object.values(curatedRuns())) {
      const items = ids.map((id) => byId.get(id));
      for (const it of items) expect(it).toBeTruthy();

      const same = items.filter((it) => it.correctAnswer === true).length;
      expect(same / items.length).toBeGreaterThanOrEqual(0.4);
      expect(same / items.length).toBeLessThanOrEqual(0.6);

      const spellingGuessRight = items.filter(
        (it) =>
          (norm(it.termFr) === norm(it.termEn)) === (it.correctAnswer === true)
      ).length;
      expect(spellingGuessRight / items.length).toBeLessThanOrEqual(0.6);
    }
  });

  it("never asks the same answer 3 times in a row", () => {
    for (const ids of Object.values(curatedRuns())) {
      let streak = 0;
      let prev = null;
      for (const id of ids) {
        const a = byId.get(id).correctAnswer;
        streak = a === prev ? streak + 1 : 1;
        prev = a;
        expect(streak).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe("crawlable home page (v3.6.4)", () => {
  const html = read("index.html");

  it("has a static intro with an h1 and links to every live word list", () => {
    expect(html).toContain("<h1>");
    for (const t of seo.themes.filter((t) => t.status === "live")) {
      expect(html).toContain(`href="/quiz/${t.slug}/"`);
    }
  });

  it("has valid JSON-LD", () => {
    const m = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
    );
    expect(m).toBeTruthy();
    expect(() => JSON.parse(m[1])).not.toThrow();
  });

  it("ships an llms.txt that links the live word lists", () => {
    const llms = read("llms.txt");
    for (const t of seo.themes.filter((t) => t.status === "live")) {
      expect(llms).toContain(`/quiz/${t.slug}/`);
    }
  });
});
