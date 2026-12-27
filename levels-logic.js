// levels-logic.js — Word Traps CEFR levels path (A1 → C1)
// Pure logic, no DOM. Used by /levels/ (levels.js) and by tests (module.exports).
// - A1 is free (practice, exam, certificate).
// - A2..C1 need Full access (the existing one-time unlock) AND the previous level's exam passed.
// - freePracticeLevels (A2 since 3.15.0): practice is free once the previous exam is passed;
//   the exam and certificate still need Full access (levelAccess adds practiceFree: true).
// - A level is "ready" only when it has enough cards for a balanced exam (half same, half different).
//   Until then it shows as "coming soon" (every level is ready since 3.9.0).
(function (root) {
  "use strict";

  const LEVELS = ["A1", "A2", "B1", "B2", "C1"];

  const DEFAULTS = {
    freeLevels: ["A1"],
    freePracticeLevels: [],
    examSize: 20,
    passRatio: 0.8,
    practiceSize: 10,
    maxSameAnswerInARow: 2,
    progressStorageKey: "tyf_wordtraps_levels_v1"
  };

  function settings(cfg) {
    const src = cfg && cfg.levelsPath && typeof cfg.levelsPath === "object" ? cfg.levelsPath : {};
    const out = Object.assign({}, DEFAULTS);
    if (Array.isArray(src.freeLevels)) out.freeLevels = src.freeLevels.slice();
    if (Array.isArray(src.freePracticeLevels)) out.freePracticeLevels = src.freePracticeLevels.slice();
    ["examSize", "passRatio", "practiceSize", "maxSameAnswerInARow"].forEach((k) => {
      const n = Number(src[k]);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    });
    if (typeof src.progressStorageKey === "string" && src.progressStorageKey.trim()) {
      out.progressStorageKey = src.progressStorageKey.trim();
    }
    return out;
  }

  function normLevel(level) {
    const l = String(level || "").trim().toUpperCase();
    return LEVELS.indexOf(l) >= 0 ? l : "";
  }

  function itemsForLevel(items, level) {
    const l = normLevel(level);
    if (!l || !Array.isArray(items)) return [];
    return items.filter((it) => it && normLevel(it.level) === l && typeof it.correctAnswer === "boolean");
  }

  function levelStats(items) {
    const out = {};
    LEVELS.forEach((l) => {
      const list = itemsForLevel(items, l);
      const same = list.filter((it) => it.correctAnswer === true).length;
      out[l] = { total: list.length, same, different: list.length - same };
    });
    return out;
  }

  function isLevelReady(items, level, cfg) {
    const s = settings(cfg);
    const half = Math.ceil(s.examSize / 2);
    const st = levelStats(items)[normLevel(level)];
    return !!st && st.same >= half && st.different >= half;
  }

  function shuffle(list, rng) {
    const r = typeof rng === "function" ? rng : Math.random;
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  // Reorder so that no more than `maxRun` identical answers follow each other, when possible.
  function declusterAnswers(list, maxRun) {
    const limit = Math.max(1, Number(maxRun) || 2);
    const rest = list.slice();
    const out = [];
    while (rest.length) {
      let run = 0;
      const last = out.length ? out[out.length - 1].correctAnswer : null;
      for (let i = out.length - 1; i >= 0 && out[i].correctAnswer === last; i--) run++;
      let idx = 0;
      if (run >= limit) {
        const alt = rest.findIndex((it) => it.correctAnswer !== last);
        if (alt >= 0) idx = alt;
      }
      out.push(rest.splice(idx, 1)[0]);
    }
    return out;
  }

  function longestRun(list) {
    let best = 0;
    let run = 0;
    for (let i = 0; i < list.length; i++) {
      run = i > 0 && list[i].correctAnswer === list[i - 1].correctAnswer ? run + 1 : 1;
      if (run > best) best = run;
    }
    return best;
  }

  // Shuffle + decluster, retried a few times: the greedy pass can leave a run at the very end.
  function orderCards(list, maxRun, rng) {
    let out = declusterAnswers(shuffle(list, rng), maxRun);
    for (let i = 0; i < 40 && longestRun(out) > maxRun; i++) {
      out = declusterAnswers(shuffle(list, rng), maxRun);
    }
    return out;
  }

  function normSpelling(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function sameSpelling(it) {
    return normSpelling(it.termFr) === normSpelling(it.termEn);
  }

  // Take n cards, half spelled the same in both languages and half not (when the pool allows),
  // so "identical spelling means same meaning" cannot pass an exam.
  function pickMixedSpelling(list, n, rng) {
    const ident = shuffle(list.filter(sameSpelling), rng);
    const other = shuffle(list.filter((it) => !sameSpelling(it)), rng);
    const wantIdent = Math.min(ident.length, Math.max(Math.floor(n / 2), n - other.length));
    return ident.slice(0, wantIdent).concat(other.slice(0, n - wantIdent));
  }

  // Pick n cards, preferring those not in `avoid` (the previous exam), then topping up from the rest.
  function pickPreferFresh(list, n, rng, avoid) {
    if (!avoid || !avoid.size) return pickMixedSpelling(list, n, rng);
    const fresh = list.filter((it) => !avoid.has(Number(it.id)));
    const used = list.filter((it) => avoid.has(Number(it.id)));
    const first = pickMixedSpelling(fresh, Math.min(n, fresh.length), rng);
    return first.concat(pickMixedSpelling(used, n - first.length, rng));
  }

  // avoidIds (optional): ids of the previous exam, so a retry is not the same test again.
  function buildExam(items, level, cfg, rng, avoidIds) {
    const s = settings(cfg);
    if (!isLevelReady(items, level, cfg)) return [];
    const list = itemsForLevel(items, level);
    const avoid = new Set(Array.isArray(avoidIds) ? avoidIds.map(Number).filter(Number.isFinite) : []);
    const half = Math.ceil(s.examSize / 2);
    const same = pickPreferFresh(list.filter((it) => it.correctAnswer === true), half, rng, avoid);
    const diff = pickPreferFresh(list.filter((it) => it.correctAnswer === false), s.examSize - half, rng, avoid);
    return orderCards(same.concat(diff), s.maxSameAnswerInARow, rng);
  }

  // "Today's traps": the same few cards for everyone on a given day (seeded by the date string).
  function seededRng(seedStr) {
    let h = 2166136261;
    const str = String(seedStr || "");
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let a = h >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDaily(items, dateStr, cfg, size) {
    const s = settings(cfg);
    const n = Math.max(1, Math.floor(Number(size) || 5));
    const list = Array.isArray(items)
      ? items
          .filter((it) => it && normLevel(it.level) && typeof it.correctAnswer === "boolean")
          .slice()
          .sort((x, y) => Number(x.id) - Number(y.id))
      : [];
    if (list.length < n) return [];
    const rng = seededRng("wt-daily-" + String(dateStr || ""));
    const half = Math.floor(n / 2);
    const same = shuffle(list.filter((it) => it.correctAnswer === true), rng);
    const diff = shuffle(list.filter((it) => it.correctAnswer === false), rng);
    const wantSame = rng() < 0.5 ? half : n - half;
    const picked = same.slice(0, wantSame).concat(diff.slice(0, n - wantSame));
    if (picked.length < n) return [];
    return orderCards(picked, s.maxSameAnswerInARow, rng);
  }

  // Practice set: cards not yet answered right come first, then the rest.
  function buildPractice(items, level, cfg, rng, knownIds) {
    const s = settings(cfg);
    const list = itemsForLevel(items, level);
    const known = new Set(Array.isArray(knownIds) ? knownIds.map(Number) : []);
    const fresh = shuffle(list.filter((it) => !known.has(Number(it.id))), rng);
    const seen = shuffle(list.filter((it) => known.has(Number(it.id))), rng);
    const picked = fresh.concat(seen).slice(0, s.practiceSize);
    return orderCards(picked, s.maxSameAnswerInARow, rng);
  }

  function passMark(cfg) {
    const s = settings(cfg);
    return Math.ceil(s.examSize * s.passRatio);
  }

  function isPassed(score, cfg) {
    return Number(score) >= passMark(cfg);
  }

  function emptyProgress() {
    return { version: 1, name: "", levels: {} };
  }

  function sanitizeProgress(raw) {
    const p = emptyProgress();
    if (!raw || typeof raw !== "object") return p;
    if (typeof raw.name === "string") p.name = raw.name.slice(0, 60);
    const lv = raw.levels && typeof raw.levels === "object" ? raw.levels : {};
    LEVELS.forEach((l) => {
      const e = lv[l];
      if (!e || typeof e !== "object") return;
      const best = Number(e.bestExam);
      p.levels[l] = {
        bestExam: Number.isFinite(best) && best >= 0 ? Math.floor(best) : 0,
        passedAt: typeof e.passedAt === "string" ? e.passedAt : "",
        knownIds: Array.isArray(e.knownIds) ? e.knownIds.map(Number).filter(Number.isFinite) : [],
        lastExamIds: Array.isArray(e.lastExamIds) ? e.lastExamIds.map(Number).filter(Number.isFinite) : []
      };
    });
    return p;
  }

  function levelEntry(progress, level) {
    const l = normLevel(level);
    if (!progress.levels[l]) progress.levels[l] = { bestExam: 0, passedAt: "", knownIds: [], lastExamIds: [] };
    if (!Array.isArray(progress.levels[l].lastExamIds)) progress.levels[l].lastExamIds = [];
    return progress.levels[l];
  }

  function recordExam(progress, level, score, cfg, nowIso) {
    const e = levelEntry(progress, level);
    const n = Math.max(0, Math.floor(Number(score) || 0));
    if (n > e.bestExam) e.bestExam = n;
    if (isPassed(n, cfg) && !e.passedAt) e.passedAt = String(nowIso || new Date().toISOString());
    return progress;
  }

  // Keep the ids of the exam just taken, so the next try leans on other cards.
  function rememberExamCards(progress, level, ids) {
    const e = levelEntry(progress, level);
    e.lastExamIds = Array.isArray(ids) ? ids.map(Number).filter(Number.isFinite) : [];
    return progress;
  }

  function lastExamIds(progress, level) {
    const e = progress && progress.levels ? progress.levels[normLevel(level)] : null;
    return e && Array.isArray(e.lastExamIds) ? e.lastExamIds.slice() : [];
  }

  function recordPracticeAnswer(progress, level, itemId, wasRight) {
    const e = levelEntry(progress, level);
    const id = Number(itemId);
    if (!Number.isFinite(id)) return progress;
    const has = e.knownIds.indexOf(id) >= 0;
    if (wasRight && !has) e.knownIds.push(id);
    if (!wasRight && has) e.knownIds = e.knownIds.filter((x) => x !== id);
    return progress;
  }

  function isLevelPassed(progress, level) {
    const e = progress && progress.levels ? progress.levels[normLevel(level)] : null;
    return !!(e && e.passedAt);
  }

  // Returns { status, reason }:
  // status "open" | "locked" | "soon"; reason "premium" | "previous" | "content" | ""
  function levelAccess(items, level, progress, isPremium, cfg) {
    const s = settings(cfg);
    const l = normLevel(level);
    if (!l) return { status: "locked", reason: "content" };
    if (!isLevelReady(items, l, cfg)) return { status: "soon", reason: "content" };
    if (s.freeLevels.indexOf(l) >= 0) return { status: "open", reason: "" };
    const prev = LEVELS[LEVELS.indexOf(l) - 1];
    if (!isPremium) {
      if (s.freePracticeLevels.indexOf(l) >= 0 && (!prev || isLevelPassed(progress, prev))) {
        return { status: "locked", reason: "premium", practiceFree: true };
      }
      return { status: "locked", reason: "premium" };
    }
    if (prev && !isLevelPassed(progress, prev)) return { status: "locked", reason: "previous" };
    return { status: "open", reason: "" };
  }

  // Practice is allowed when the level is open, or locked behind Full access with free practice.
  function canPractice(access) {
    return !!access && (access.status === "open" || access.practiceFree === true);
  }

  // Home page model (v3.9.2): where the player stands on the A1 -> C1 road and the one next step.
  // next.kind: "practice" | "exam" | "paid" | "done". next.resume: the level was already started.
  function homeModel(items, progress, isPremium, cfg) {
    const s = settings(cfg);
    const p = sanitizeProgress(progress);
    const stats = levelStats(items);
    const levels = LEVELS.map((l) => {
      const e = p.levels[l] || null;
      return {
        level: l,
        access: levelAccess(items, l, p, isPremium, cfg),
        free: s.freeLevels.indexOf(l) >= 0,
        passed: isLevelPassed(p, l),
        best: e ? e.bestExam : 0,
        known: e ? e.knownIds.length : 0,
        total: stats[l].total,
        current: false
      };
    });
    const started = levels.some((x) => x.known > 0 || x.best > 0);
    const target = levels.find((x) => !x.passed && x.access.status !== "soon") || null;
    let next = { kind: "done", level: "", resume: false };
    if (target && target.access.status === "open") {
      const ready = target.known >= Math.min(target.total, s.examSize);
      next = { kind: ready ? "exam" : "practice", level: target.level, resume: target.known > 0 || target.best > 0 };
    } else if (target && target.access.practiceFree === true) {
      const ready = target.known >= Math.min(target.total, s.examSize);
      next = ready
        ? { kind: "paid", level: target.level, resume: false }
        : { kind: "practice", level: target.level, resume: target.known > 0 };
    } else if (target && target.access.reason === "premium") {
      next = { kind: "paid", level: target.level, resume: false };
    }
    if (target && next.kind !== "done") target.current = true;
    return { started, levels, next, premium: !!isPremium, examSize: s.examSize };
  }

  // Friend challenge: five free-level cards, carried in the link with the sender's score.
  // Code format: "1-<id>-<id>-<id>-<id>-<id>-<score>". No account, no server.
  const DUEL_SIZE = 5;

  function duelPool(items, cfg) {
    const s = settings(cfg);
    return s.freeLevels.reduce((all, l) => all.concat(itemsForLevel(items, l)), []);
  }

  function buildDuel(items, cfg, rng) {
    const s = settings(cfg);
    const pool = duelPool(items, cfg);
    if (pool.length < DUEL_SIZE) return [];
    const r = typeof rng === "function" ? rng : Math.random;
    const same = shuffle(pool.filter((it) => it.correctAnswer === true), r);
    const diff = shuffle(pool.filter((it) => it.correctAnswer === false), r);
    const wantSame = r() < 0.5 ? 2 : 3;
    let picked = same.slice(0, wantSame).concat(diff.slice(0, DUEL_SIZE - wantSame));
    if (picked.length < DUEL_SIZE) picked = shuffle(pool, r).slice(0, DUEL_SIZE);
    return orderCards(picked, s.maxSameAnswerInARow, r);
  }

  function duelCode(cards, score) {
    return ["1"].concat(cards.map((it) => Number(it.id)), [Number(score)]).join("-");
  }

  // Returns { cards, score, key } or null when the code is not a challenge of this game.
  function parseDuel(items, code, cfg) {
    const m = /^1((?:-\d{1,6}){5})-([0-5])$/.exec(String(code || ""));
    if (!m) return null;
    const ids = m[1].slice(1).split("-").map(Number);
    if (new Set(ids).size !== DUEL_SIZE) return null;
    const byId = new Map(duelPool(items, cfg).map((it) => [Number(it.id), it]));
    const cards = ids.map((id) => byId.get(id));
    if (cards.some((c) => !c)) return null;
    return { cards, score: Number(m[2]), key: ids.join("-") };
  }

  // One dot per set of practice cards in a level: how many sets of words are known.
  function lessonDots(known, total, size) {
    const n = Math.max(1, Math.floor(Number(size) || 10));
    const all = Math.max(0, Math.floor(Number(total) || 0));
    const k = Math.max(0, Math.min(all, Math.floor(Number(known) || 0)));
    const dots = Math.ceil(all / n);
    return { dots, done: all > 0 && k >= all ? dots : Math.min(dots, Math.floor(k / n)) };
  }

  const api = {
    LEVELS,
    buildDuel,
    duelCode,
    parseDuel,
    lessonDots,
    DEFAULTS,
    settings,
    itemsForLevel,
    levelStats,
    isLevelReady,
    shuffle,
    declusterAnswers,
    longestRun,
    sameSpelling,
    buildExam,
    buildPractice,
    buildDaily,
    seededRng,
    passMark,
    isPassed,
    emptyProgress,
    sanitizeProgress,
    recordExam,
    recordPracticeAnswer,
    rememberExamCards,
    lastExamIds,
    isLevelPassed,
    levelAccess,
    canPractice,
    homeModel
  };

  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.WT_Levels = api;
})(typeof window !== "undefined" ? window : null);
