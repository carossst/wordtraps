// levels.js — Word Traps CEFR levels page UI (/levels/)
// Depends on: config.js (WT_CONFIG, WT_WORDING, WT_UTILS), levels-logic.js (WT_Levels).
// Reads Full access from the game save (read-only). Writes only its own progress key.
(() => {
  "use strict";

  const cfg = window.WT_CONFIG || {};
  const W = (window.WT_WORDING && window.WT_WORDING.levelsPath) || {};
  const api = window.WT_Levels;
  const esc = (window.WT_UTILS && window.WT_UTILS.escapeHtml) || ((s) => String(s));
  const S = api ? api.settings(cfg) : null;
  const lp = cfg.levelsPath || {};

  const root = document.getElementById("wt-levels-app");
  if (!root || !api) return;

  const t = (key) => String(W[key] || "");
  const fill = (tpl, vars) => String(tpl || "").replace(/\{(\w+)\}/g, (_, k) => (vars && k in vars ? String(vars[k]) : ""));
  const levelName = (l) => (W.levelName && W.levelName[l]) || l;

  let items = [];
  let progress = loadProgress();
  let session = null;

  // ---------- storage ----------
  function isPremium() {
    try {
      const key = cfg.storage && cfg.storage.storageKey;
      if (!key) return false;
      const raw = window.localStorage.getItem(key);
      const data = raw ? JSON.parse(raw) : null;
      return !!(data && data.isPremium === true);
    } catch (_) {
      return false;
    }
  }

  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(S.progressStorageKey);
      return api.sanitizeProgress(raw ? JSON.parse(raw) : null);
    } catch (_) {
      return api.emptyProgress();
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(S.progressStorageKey, JSON.stringify(progress));
    } catch (_) {
      /* storage full or blocked: progress stays for this visit */
    }
  }

  function track(name) {
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "levels-" + name, title: name, event: true });
      }
    } catch (_) {
      /* silent */
    }
  }

  function todayKey() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function siteUrl(path) {
    const base = String((cfg.identity && cfg.identity.appUrl) || "https://wordtraps.com").replace(/\/+$/, "");
    return base + path;
  }

  // Share text: native share sheet when there is one, else copy to the clipboard.
  async function shareText(text, statusEl, copyOnly = false, isDaily = false) {
    if (statusEl) statusEl.textContent = "";
    if (!copyOnly && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        // A closed share sheet is a cancellation, not permission to change the clipboard.
        // InvalidStateError: a second tap while the sheet is already open.
        if (!isDaily || (err && (err.name === "AbortError" || err.name === "InvalidStateError"))) return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      if (statusEl) statusEl.textContent = t("shareCopied");
    } catch (_) {
      if (!statusEl || !statusEl.isConnected) return;
      const field = document.createElement("textarea");
      field.readOnly = true;
      field.rows = 6;
      field.className = "wt-lv-copy-field";
      field.setAttribute("aria-label", t("dailyCopyManually"));
      field.value = text;
      statusEl.textContent = t("dailyCopyManually");
      statusEl.appendChild(field);
      field.select();
    }
  }

  function nextLevel(level) {
    const i = api.LEVELS.indexOf(level);
    return i >= 0 && i < api.LEVELS.length - 1 ? api.LEVELS[i + 1] : "";
  }

  // "Next step" block after a pass: the next level's own way in (open, Full access, or coming soon).
  function nextStepHtml(level) {
    const nl = nextLevel(level);
    if (!nl) return "";
    const acc = api.levelAccess(items, nl, progress, isPremium(), cfg);
    if (acc.status === "soon") return "";
    const line = `<p class="wt-lv-next">${esc(fill(t("nextStepTemplate"), { level: nl, name: levelName(nl) }))}</p>`;
    if (acc.status === "open") {
      return `${line}<div class="wt-actions"><button class="wt-btn wt-btn--secondary" data-lv-action="practice" data-lv-level="${nl}">${esc(fill(t("nextPracticeTemplate"), { level: nl }))}</button></div>`;
    }
    if (acc.practiceFree) {
      return `${line}<p class="wt-muted">${esc(t("practiceFreeBody"))}</p><div class="wt-actions"><button class="wt-btn wt-btn--secondary" data-lv-action="practice" data-lv-level="${nl}">${esc(fill(t("nextPracticeTemplate"), { level: nl }))}</button></div>`;
    }
    if (acc.reason === "premium") {
      return `${line}<p class="wt-muted">${esc(t("lockedPremiumBody"))}</p><div class="wt-actions"><a class="wt-btn wt-btn--secondary" href="${esc(lp.paywallUrl || "/")}" data-lv-track="unlock-${nl}-after-${level}">${esc(fill(t("nextUnlockTemplate"), { level: nl }))}</a></div>`;
    }
    return line;
  }

  // ---------- render helpers ----------
  function pill(text, mod) {
    return text ? `<span class="wt-lv-pill wt-lv-pill--${mod}">${esc(text)}</span>` : "";
  }

  // v3.9.2: during a practice, exam or daily card, the page intro is hidden so the
  // word and both answers fit on a phone screen.
  // Today's 5 result: intro hidden too, so the score comes first.
  function render(html, inSession, dailyDone) {
    document.body.classList.toggle("wt-lv-in-session", inSession === true);
    document.body.classList.toggle("wt-lv-daily-done", dailyDone === true);
    root.innerHTML = html;
    root.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  // ---------- list of levels ----------
  function renderList() {
    session = null;
    const premium = isPremium();
    const stats = api.levelStats(items);

    const cards = api.LEVELS.map((l, i) => {
      const acc = api.levelAccess(items, l, progress, premium, cfg);
      const entry = progress.levels[l];
      const passed = api.isLevelPassed(progress, l);
      const best = entry && entry.bestExam > 0 ? fill(t("bestTemplate"), { score: entry.bestExam, size: S.examSize }) : "";

      let pills = "";
      if (passed) pills += pill(t("passedPill"), "passed");
      if (acc.status === "open" && S.freeLevels.indexOf(l) >= 0) pills += pill(t("freePill"), "free");
      if (acc.practiceFree) pills += pill(t("practiceFreePill"), "free");
      else if (acc.reason === "premium") pills += pill(t("lockedPremiumPill"), "premium");
      if (acc.reason === "previous") pills += pill(t("lockedPreviousPill"), "locked");
      if (acc.status === "soon") pills += pill(t("soonPill"), "soon");

      let body = "";
      let actions = "";
      if (acc.status === "open") {
        actions = `
          <button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${l}">${esc(t("practiceCta"))}</button>
          <button class="wt-btn wt-btn--secondary" data-lv-action="exam" data-lv-level="${l}">${esc(t("examCta"))}</button>
          ${passed ? `<button class="wt-btn wt-btn--ghost" data-lv-action="certificate" data-lv-level="${l}">${esc(t("certificateCta"))}</button>` : ""}`;
      } else if (acc.practiceFree) {
        body = `<p class="wt-muted">${esc(t("practiceFreeBody"))}</p>`;
        actions = `
          <button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${l}">${esc(t("practiceCta"))}</button>
          <a class="wt-btn wt-btn--secondary" href="${esc(lp.paywallUrl || "/")}" data-lv-track="unlock-exam-${l}">${esc(t("examUnlockCta"))}</a>`;
      } else if (acc.reason === "premium") {
        const laterFree = (S.freePracticeLevels || []).indexOf(l) >= 0 && t("practiceFreeLaterTemplate");
        body = laterFree
          ? `<p class="wt-muted">${esc(fill(t("practiceFreeLaterTemplate"), { previous: api.LEVELS[i - 1] }))}</p>`
          : `<p class="wt-muted">${esc(t("lockedPremiumBody"))}</p>`;
        actions = `<a class="wt-btn wt-btn--secondary" href="${esc(lp.paywallUrl || "/")}" data-lv-track="unlock-${l}">${esc(t("unlockCta"))}</a>`;
      } else if (acc.reason === "previous") {
        body = `<p class="wt-muted">${esc(fill(t("lockedPreviousTemplate"), { previous: api.LEVELS[i - 1] }))}</p>`;
      } else if (acc.status === "soon") {
        body = `<p class="wt-muted">${esc(t("soonBody"))}</p>`;
      }

      return `
        <section class="wt-lv-level wt-lv-level--${acc.status}" aria-labelledby="wt-lv-${l}">
          <div class="wt-lv-level-head">
            <h2 class="wt-h2" id="wt-lv-${l}">${l} <span class="wt-lv-name">${esc(levelName(l))}</span></h2>
            <div class="wt-lv-pills">${pills}</div>
          </div>
          <p class="wt-muted wt-lv-meta">${esc(fill(t("countTemplate"), { total: stats[l].total }))}${best ? " · " + esc(best) : ""}</p>
          ${body}
          ${actions ? `<div class="wt-actions wt-lv-actions">${actions}</div>` : ""}
        </section>`;
    }).join("");

    const daily = `
        <section class="wt-lv-level wt-lv-level--daily" aria-labelledby="wt-lv-daily">
          <div class="wt-lv-level-head">
            <h2 class="wt-h2" id="wt-lv-daily">${esc(t("dailyTitle"))}</h2>
            <div class="wt-lv-pills">${pill(t("freePill"), "free")}</div>
          </div>
          <p class="wt-muted">${esc(t("dailyBody"))}</p>
          <div class="wt-actions wt-lv-actions">
            <button class="wt-btn wt-btn--primary" data-lv-action="daily">${esc(t("dailyCta"))}</button>
          </div>
        </section>`;

    const friend = `
        <section class="wt-lv-level wt-lv-level--daily" aria-labelledby="wt-lv-duel">
          <div class="wt-lv-level-head">
            <h2 class="wt-h2" id="wt-lv-duel">${esc(t("duelTitle"))}</h2>
            <div class="wt-lv-pills">${pill(t("freePill"), "free")}</div>
          </div>
          <p class="wt-muted">${esc(t("duelBody"))}</p>
          <div class="wt-actions wt-lv-actions">
            <button class="wt-btn wt-btn--secondary" data-lv-action="duel">${esc(t("duelCta"))}</button>
          </div>
        </section>`;

    render(`<div class="wt-lv-list">${daily}${friend}${cards}</div>`);
  }

  // ---------- practice / exam ----------
  function startSession(kind, level) {
    if (kind === "daily") {
      const day = todayKey();
      const dailyCards = api.buildDaily(items, day, cfg, 5);
      if (!dailyCards.length) return renderList();
      session = { kind, level: "", day, cards: dailyCards, outcomes: [], index: 0, score: 0, answered: false, missed: [] };
      track("daily-start");
      renderCard();
      return;
    }

    if (kind === "duel") {
      const duelCards = api.buildDuel(items, cfg);
      if (!duelCards.length) return renderList();
      startDuel(duelCards, null);
      return;
    }

    const premium = isPremium();
    const access = api.levelAccess(items, level, progress, premium, cfg);
    if (kind === "exam" ? access.status !== "open" : !api.canPractice(access)) return renderList();

    const entry = progress.levels[level];
    const cards =
      kind === "exam"
        ? api.buildExam(items, level, cfg, null, api.lastExamIds(progress, level))
        : api.buildPractice(items, level, cfg, null, entry ? entry.knownIds : []);
    if (!cards.length) return renderList();

    session = { kind, level, cards, index: 0, score: 0, answered: false, missed: [] };
    track(kind + "-start-" + level);
    renderCard();
  }

  // ---------- friend challenge ----------
  // The first score on a set of cards is the one that counts, on this device.
  let duels = null;
  function duelStoreKey() {
    return ((cfg.storage && cfg.storage.storageKey) || "wordtraps") + ":duels";
  }

  function readDuels() {
    if (duels) return duels;
    try {
      const raw = JSON.parse(window.localStorage.getItem(duelStoreKey()) || "{}");
      duels = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch (_) {
      duels = {};
    }
    return duels;
  }

  function keepDuel(key, entry) {
    const all = readDuels();
    if (all[key]) return;
    all[key] = entry;
    const keys = Object.keys(all);
    keys.slice(0, Math.max(0, keys.length - 50)).forEach((k) => delete all[k]);
    try {
      window.localStorage.setItem(duelStoreKey(), JSON.stringify(all));
    } catch (_) {
      /* storage full or blocked: kept for this visit */
    }
  }

  let pendingDuel = null;

  function startDuel(cards, opponent) {
    session = { kind: "duel", level: "", cards, opponent, index: 0, score: 0, answered: false, missed: [] };
    track("duel-start");
    renderCard();
  }

  function openDuel(code) {
    const duel = api.parseDuel(items, code, cfg);
    if (!duel) {
      renderList();
      root.insertAdjacentHTML("afterbegin", `<p class="wt-muted" role="status">${esc(t("duelInvalid"))}</p>`);
      return;
    }
    const mine = readDuels()[duel.key];
    if (mine) {
      // Already played (or sent) on this device: no second try.
      session = {
        kind: "duel", level: "", cards: duel.cards, opponent: mine.own ? null : duel.score,
        score: mine.mine, missed: [], answered: true, index: duel.cards.length - 1
      };
      renderDuelResult(mine.own ? t("duelOwn") : t("duelFirstKept"));
      return;
    }
    session = null;
    pendingDuel = duel;
    render(`
      <div class="wt-lv-result">
        <h2 class="wt-h2">${esc(t("duelTitle"))}</h2>
        <p class="wt-lv-score">${esc(fill(t("duelTargetTemplate"), { score: duel.score, total: duel.cards.length }))}</p>
        <p class="wt-muted">${esc(t("duelIntro"))}</p>
        <div class="wt-actions">
          <button class="wt-btn wt-btn--primary" data-lv-action="duel-accept">${esc(t("duelAccept"))}</button>
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
        </div>
      </div>`, false, true);
  }

  function duelShareText(s) {
    if (s.opponent == null) {
      return fill(t("duelMessageTemplate"), {
        score: s.score,
        total: s.cards.length,
        url: siteUrl("/levels/?duel=" + api.duelCode(s.cards, s.score) + "&wt-source=challenge")
      });
    }
    return fill(t("duelReplyTemplate"), {
      mine: s.score,
      other: s.opponent,
      total: s.cards.length,
      url: siteUrl("/?wt-source=challenge")
    });
  }

  function renderDuelResult(note) {
    const s = session;
    const sent = s.opponent == null;
    let title = t("duelTitle");
    if (!sent) title = s.score > s.opponent ? t("duelWon") : s.score === s.opponent ? t("duelTie") : t("duelLost");
    const line = sent
      ? fill(t("examScoreTemplate"), { score: s.score, size: s.cards.length })
      : fill(t("duelScoresTemplate"), { mine: s.score, other: s.opponent });
    render(`
      <div class="wt-lv-result">
        <h2 class="wt-h2">${esc(title)}</h2>
        <p class="wt-lv-score">${esc(line)}</p>
        ${note ? `<p class="wt-muted">${esc(note)}</p>` : ``}
        <div class="wt-actions">
          ${navigator.share ? `<button class="wt-btn wt-btn--primary" data-lv-action="share-duel">${esc(sent ? t("duelSend") : t("duelReply"))}</button>` : ``}
          <button class="wt-btn wt-btn--${navigator.share ? "secondary" : "primary"}" data-lv-action="copy-duel">${esc(sent ? t("duelCopy") : t("duelReplyCopy"))}</button>
        </div>
        <p class="wt-muted wt-lv-share-status" id="wt-lv-share-status" role="status"></p>
        ${reviewList(s.missed)}
        <div class="wt-actions">
          <button class="wt-btn wt-btn--secondary" data-lv-action="duel">${esc(sent ? t("duelAgain") : t("duelBackCta"))}</button>
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
        </div>
      </div>`, false, true);
  }

  // v3.10.0: animated picture above the words (word-art.js), same as the main game.
  function wordArt(it, reveal) {
    try {
      return window.WT_WordArt ? window.WT_WordArt.render(it, { reveal }) : "";
    } catch (_) {
      return "";
    }
  }

  function renderCard() {
    const s = session;
    const it = s.cards[s.index];
    const titleKey = s.kind === "exam" ? "examTitleTemplate" : s.kind === "daily" ? "dailyTitle" : s.kind === "duel" ? "duelTitle" : "practiceTitleTemplate";
    const title = fill(t(titleKey), { level: s.level });
    const progressText = fill(t("progressTemplate"), { current: s.index + 1, total: s.cards.length });

    render(`
      <div class="wt-lv-play">
        <div class="wt-lv-play-head">
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
          <p class="wt-muted wt-lv-progress">${esc(title)} · ${esc(progressText)}</p>
        </div>
        <div id="wt-lv-art">${wordArt(it, false)}</div>
        <div class="wt-lv-pair" aria-live="polite">
          <p class="wt-lv-term"><span class="wt-lv-lang">FR</span> ${esc(it.termFr)}</p>
          <p class="wt-lv-term"><span class="wt-lv-lang">EN</span> ${esc(it.termEn)}</p>
          ${it.exampleFr && it.exampleEn ? `<p class="wt-lv-example" lang="fr">${esc(it.exampleFr)}</p><p class="wt-lv-example" lang="en">${esc(it.exampleEn)}</p>` : ""}
        </div>
        <p class="wt-lv-question">${esc(t("question"))}</p>
        <div class="wt-choices wt-lv-answers" id="wt-lv-answers">
          <button class="wt-choice wt-choice--same" data-lv-answer="true"><span class="wt-choice-icon" aria-hidden="true">=</span><span class="wt-choice-label">${esc(t("sameLabel"))}</span></button>
          <button class="wt-choice wt-choice--diff" data-lv-answer="false"><span class="wt-choice-icon" aria-hidden="true">\u2260</span><span class="wt-choice-label">${esc(t("differentLabel"))}</span></button>
        </div>
        ${s.kind === "exam" ? `<p class="wt-muted wt-lv-exam-note">${esc(t("examNoFeedback"))}</p>` : ""}
        <div id="wt-lv-feedback"></div>
      </div>`, true);
  }

  function answer(value) {
    const s = session;
    if (!s || s.answered) return;
    s.answered = true;
    const it = s.cards[s.index];
    const right = value === it.correctAnswer;
    if (s.kind === "daily") s.outcomes.push(right);
    if (right) s.score++;
    else s.missed.push(it);
    s.streak = right ? (s.streak || 0) + 1 : 0;

    // v3.9.2: +1 and streak flourishes in practice and today's 5 (play-fx.js). Not in the exam.
    if (s.kind !== "exam" && window.WT_PlayFx) {
      try {
        window.WT_PlayFx.note({ correct: right, streak: s.streak });
      } catch (_) {
        /* decoration only */
      }
    }

    if (s.kind === "practice") {
      api.recordPracticeAnswer(progress, s.level, it.id, right);
      saveProgress();
    }

    const answers = document.getElementById("wt-lv-answers");
    if (answers) answers.querySelectorAll("button").forEach((b) => (b.disabled = true));

    // Exam: no right/wrong or explanation per card (they come at the end), so a retry is a real test.
    if (s.kind === "exam") {
      next();
      return;
    }

    const art = document.getElementById("wt-lv-art");
    if (art) art.innerHTML = wordArt(it, true);

    const last = s.index >= s.cards.length - 1;
    const fb = document.getElementById("wt-lv-feedback");
    if (fb) {
      fb.innerHTML = `
        <div class="wt-lv-feedback wt-lv-feedback--${right ? "right" : "wrong"}" role="status">
          <p class="wt-lv-verdict">${esc(right ? t("rightLabel") : t("wrongLabel"))}. ${esc(it.correctAnswer ? t("sameVerdict") : t("differentVerdict"))}</p>
          <p>${esc(it.explanationShort || "")}</p>
          ${usageLine(it, "p")}
        </div>
        <div class="wt-actions">
          <button class="wt-btn wt-btn--primary" data-lv-action="next">${esc(last ? t("finishLabel") : t("nextLabel"))}</button>
        </div>`;
      const nextBtn = fb.querySelector("[data-lv-action='next']");
      if (nextBtn) nextBtn.focus();
    }
  }

  function next() {
    const s = session;
    if (!s || !s.answered) return;
    if (s.index < s.cards.length - 1) {
      s.index++;
      s.answered = false;
      renderCard();
      return;
    }
    finish();
  }

  // v3.9.0: a French sentence using the word, shown only after the answer.
  function usageLine(it, tag) {
    const label = t("usageLabel");
    if (!label || !it || !it.usageFr || !it.usageEn) return "";
    return `<${tag} class="wt-lv-usage">${esc(label)} <span lang="fr">${esc(it.usageFr)}</span> <span lang="en">(${esc(it.usageEn)})</span></${tag}>`;
  }

  function reviewList(missed) {
    if (!missed.length) return "";
    const rows = missed
      .map(
        (it) => `<li><strong>${esc(it.termFr)}</strong> / ${esc(it.termEn)}: ${esc(it.correctAnswer ? t("sameVerdict") : t("differentVerdict"))} ${esc(it.explanationShort || "")} ${usageLine(it, "span")}</li>`
      )
      .join("");
    return `<h3 class="wt-h2">${esc(t("reviewTitle"))}</h3><ul class="wt-lv-review">${rows}</ul>`;
  }

  // Today's first finished try is the one players share: a replay already knows the answers.
  let firstDaily = null;
  function firstDailyOutcomes(s) {
    const key = ((cfg.storage && cfg.storage.storageKey) || "wordtraps") + ":daily-first";
    try {
      firstDaily = JSON.parse(window.localStorage.getItem(key) || "null") || firstDaily;
    } catch (_) { /* storage blocked: kept for this visit */ }
    const valid = firstDaily && firstDaily.day === s.day && Array.isArray(firstDaily.outcomes) &&
      firstDaily.outcomes.length === s.cards.length;
    if (valid) return firstDaily.outcomes.map((ok) => ok === true);
    firstDaily = { day: s.day, outcomes: s.outcomes };
    try {
      window.localStorage.setItem(key, JSON.stringify(firstDaily));
    } catch (_) { /* storage full or blocked */ }
    return null;
  }

  function dailyShareText(s) {
    const outcomes = s.firstOutcomes || s.outcomes;
    return fill(t("dailyShareTemplate"), {
      day: s.day,
      score: outcomes.filter(Boolean).length,
      total: s.cards.length,
      url: siteUrl("/levels/?start=daily&wt-source=share")
    });
  }

  function finish() {
    const s = session;
    if (s.kind === "duel") {
      track("duel-done-" + s.score);
      keepDuel(s.cards.map((it) => Number(it.id)).join("-"), { mine: s.score, own: s.opponent == null });
      renderDuelResult(s.opponent == null ? t("duelSentNote") : "");
      return;
    }
    if (s.kind === "daily") {
      track("daily-done-" + s.score);
      // Daily habit: one missed day per week keeps the series (daily-habit.js).
      let habit = null;
      try {
        const store = (cfg.storage && cfg.storage.storageKey) || "wordtraps";
        habit = window.WT_DailyHabit ? window.WT_DailyHabit.record(store + ":daily-habit", s.day || todayKey()) : null;
      } catch (_) { habit = null; }
      s.firstOutcomes = firstDailyOutcomes(s);
      const firstNote = s.firstOutcomes
        ? fill(t("dailyFirstScoreTemplate"), { score: s.firstOutcomes.filter(Boolean).length, total: s.cards.length }) : "";
      const landing = window.WT_WORDING.landing || {};
      const reminder = landing.dailyReminderFile && landing.dailyReminderCta
        ? `<a class="wt-daily-card__remind" href="/${esc(landing.dailyReminderFile)}">${esc(landing.dailyReminderCta)}</a>` : "";
      const cells = s.outcomes.map((ok) => `<span class="wt-lv-cell wt-lv-cell--${ok ? "right" : "wrong"}">${ok ? "✓" : "×"}</span>`).join("");
      const labels = s.outcomes.map((ok) => t(ok ? "rightLabel" : "wrongLabel")).join(", ");
      const streakLine = habit && habit.streak > 0 ? fill(t("dailyStreakTemplate"), { n: habit.streak }) : "";
      render(`
        <div class="wt-lv-result">
          <h2 class="wt-h2">${esc(t("dailyTitle"))}</h2>
          <p class="wt-lv-score">${esc(fill(t("examScoreTemplate"), { score: s.score, size: s.cards.length }))}</p>
          <div class="wt-lv-outcomes" role="img" aria-label="${esc(labels)}">${cells}</div>
          ${streakLine ? `<p class="wt-lv-streak">${esc(streakLine)}</p>` : ``}
          ${firstNote ? `<p class="wt-muted">${esc(firstNote)}</p>` : ``}
          <div class="wt-actions">
            ${navigator.share ? `<button class="wt-btn wt-btn--primary" data-lv-action="share-daily">${esc(t("dailyShareCta"))}</button>` : ``}
            <button class="wt-btn wt-btn--${navigator.share ? "secondary" : "primary"}" data-lv-action="copy-daily">${esc(t("dailyCopyCta"))}</button>
          </div>
          <p class="wt-muted wt-lv-share-status" id="wt-lv-share-status" role="status"></p>
          <p class="wt-muted">${esc(t("dailyTomorrow"))} ${reminder}</p>
          ${reviewList(s.missed)}
          <div class="wt-actions">
            <button class="wt-btn wt-btn--secondary" data-lv-action="practice" data-lv-level="A1">${esc(fill(t("nextPracticeTemplate"), { level: "A1" }))}</button>
            <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
          </div>
        </div>`, false, true);
      return;
    }
    if (s.kind === "practice") {
      track("practice-done-" + s.level);
      const examOpen = api.levelAccess(items, s.level, progress, isPremium(), cfg).status === "open";
      render(`
        <div class="wt-lv-result">
          <h2 class="wt-h2">${esc(fill(t("practiceTitleTemplate"), { level: s.level }))}</h2>
          <p class="wt-lv-score">${esc(fill(t("practiceDoneTemplate"), { score: s.score, total: s.cards.length }))}</p>
          ${reviewList(s.missed)}
          <div class="wt-actions">
            <button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${s.level}">${esc(t("practiceAgain"))}</button>
            ${examOpen
              ? `<button class="wt-btn wt-btn--secondary" data-lv-action="exam" data-lv-level="${s.level}">${esc(t("examCta"))}</button>`
              : `<a class="wt-btn wt-btn--secondary" href="${esc(lp.paywallUrl || "/")}" data-lv-track="unlock-exam-${s.level}-after-practice">${esc(t("examUnlockCta"))}</a>`}
            <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
          </div>
        </div>`);
      return;
    }

    const passed = api.isPassed(s.score, cfg);
    api.recordExam(progress, s.level, s.score, cfg, new Date().toISOString());
    api.rememberExamCards(progress, s.level, s.cards.map((it) => it.id));
    saveProgress();
    track((passed ? "exam-passed-" : "exam-failed-") + s.level);

    render(`
      <div class="wt-lv-result">
        <h2 class="wt-h2">${esc(passed ? t("passedTitle") : t("notPassedTitle"))}</h2>
        <p class="wt-lv-score">${esc(fill(t("examScoreTemplate"), { score: s.score, size: s.cards.length }))}</p>
        ${passed ? "" : `<p class="wt-muted">${esc(fill(t("notPassedTemplate"), { pass: api.passMark(cfg), size: S.examSize }))}</p>`}
        ${reviewList(s.missed)}
        <div class="wt-actions">
          ${passed
            ? `<button class="wt-btn wt-btn--primary" data-lv-action="certificate" data-lv-level="${s.level}">${esc(t("certificateCta"))}</button>`
            : `<button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${s.level}">${esc(t("practiceCta"))}</button>
               <button class="wt-btn wt-btn--secondary" data-lv-action="exam" data-lv-level="${s.level}">${esc(t("retryExam"))}</button>`}
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
        </div>
        ${passed ? nextStepHtml(s.level) : ""}
      </div>`);
  }

  // ---------- certificate ----------
  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
    } catch (_) {
      return String(iso || "").slice(0, 10);
    }
  }

  function renderCertificate(level) {
    if (!api.isLevelPassed(progress, level)) return renderList();
    const entry = progress.levels[level];
    track("certificate-" + level);

    render(`
      <div class="wt-lv-cert-wrap">
        <div class="wt-lv-cert-controls wt-lv-noprint">
          <label class="wt-muted" for="wt-lv-name-input">${esc(t("certificateNameLabel"))}</label>
          <input id="wt-lv-name-input" class="wt-lv-input" type="text" maxlength="60" autocomplete="name"
            placeholder="${esc(t("certificateNamePlaceholder"))}" value="${esc(progress.name || "")}">
        </div>
        <article class="wt-lv-cert" aria-label="${esc(t("certificateTitle"))}">
          <p class="wt-lv-cert-kicker">${esc(t("certificateTitle"))}</p>
          <h2 class="wt-lv-cert-title">${esc(t("certificateHeading"))}</h2>
          <p class="wt-lv-cert-name" id="wt-lv-cert-name">${esc(progress.name || "")}</p>
          <p class="wt-lv-cert-level">${esc(fill(t("certificateLevelTemplate"), { level, name: levelName(level) }))}</p>
          <p>${esc(fill(t("certificateLine"), { level }))}</p>
          <p>${esc(fill(t("certificateScoreTemplate"), { score: entry.bestExam, size: S.examSize }))}</p>
          <p>${esc(fill(t("certificateDateTemplate"), { date: formatDate(entry.passedAt) }))}</p>
          <p class="wt-lv-cert-by">${esc(t("certificateBy"))}</p>
          <p class="wt-muted wt-lv-cert-disclaimer">${esc(t("certificateDisclaimer"))}</p>
        </article>
        <div class="wt-actions wt-lv-noprint">
          <button class="wt-btn wt-btn--primary" data-lv-action="print">${esc(t("printCta"))}</button>
          <button class="wt-btn wt-btn--secondary" data-lv-action="share-certificate" data-lv-level="${level}">${esc(t("certificateShareCta"))}</button>
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
        </div>
        <p class="wt-muted wt-lv-noprint wt-lv-share-status" id="wt-lv-share-status" role="status"></p>
        <div class="wt-lv-noprint">${nextStepHtml(level)}</div>
      </div>`);

    const input = document.getElementById("wt-lv-name-input");
    const nameEl = document.getElementById("wt-lv-cert-name");
    if (input && nameEl) {
      input.addEventListener("input", () => {
        progress.name = String(input.value || "").slice(0, 60);
        nameEl.textContent = progress.name;
        saveProgress();
      });
    }
  }

  // ---------- events ----------
  root.addEventListener("click", (e) => {
    const target = e.target && e.target.closest ? e.target.closest("[data-lv-action],[data-lv-answer],[data-lv-track]") : null;
    if (!target) return;

    if (target.hasAttribute("data-lv-track")) {
      track(target.getAttribute("data-lv-track"));
      return;
    }
    if (target.hasAttribute("data-lv-answer")) {
      answer(target.getAttribute("data-lv-answer") === "true");
      return;
    }
    const action = target.getAttribute("data-lv-action");
    const level = target.getAttribute("data-lv-level");
    if (action === "practice" || action === "exam") startSession(action, level);
    else if (action === "next") next();
    else if (action === "back") renderList();
    else if (action === "certificate") renderCertificate(level);
    else if (action === "print") window.print();
    else if (action === "daily") startSession("daily", "");
    else if (action === "duel") startSession("duel", "");
    else if (action === "duel-accept" && pendingDuel) startDuel(pendingDuel.cards, pendingDuel.score);
    else if ((action === "share-duel" || action === "copy-duel") && session && session.kind === "duel") {
      const copy = action === "copy-duel";
      track(copy ? "duel-copy" : "duel-share");
      shareText(duelShareText(session), document.getElementById("wt-lv-share-status"), copy, true);
    }
    else if ((action === "share-daily" || action === "copy-daily") && session && session.kind === "daily") {
      const copy = action === "copy-daily";
      track(copy ? "daily-copy" : "daily-share");
      shareText(dailyShareText(session), document.getElementById("wt-lv-share-status"), copy, true);
    } else if (action === "share-certificate" && api.isLevelPassed(progress, level)) {
      track("certificate-share-" + level);
      const entry = progress.levels[level];
      const text = fill(t("certificateShareTemplate"), {
        level,
        name: levelName(level),
        score: entry.bestExam,
        size: S.examSize,
        url: siteUrl("/levels/?wt-source=share")
      });
      shareText(text, document.getElementById("wt-lv-share-status"));
    }
  });

  // Refresh lock state if Full access is bought in another tab.
  window.addEventListener("storage", (e) => {
    if (!session && cfg.storage && e.key === cfg.storage.storageKey) renderList();
  });

  // ---------- boot ----------
  root.innerHTML = `<p class="wt-muted">${esc(t("loading"))}</p>`;
  const url = "/content.json" + (cfg.version ? "?v=" + encodeURIComponent(cfg.version) : "");
  fetch(url, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
    .then((data) => {
      items = Array.isArray(data && data.items) ? data.items : [];
      if (!items.length) throw new Error("empty");
      let start = "";
      let level = "";
      let duel = "";
      try {
        const q = new URLSearchParams(window.location.search);
        start = q.get("start") || "";
        duel = q.get("duel") || "";
        level = String(q.get("level") || "").toUpperCase();
      } catch (_) {
        start = "";
      }
      if (api.LEVELS.indexOf(level) < 0) level = "";
      // v3.9.2: the home page opens a level (?level=A2) or starts a session there (&start=practice|exam).
      // startSession falls back to the list when the level is not open.
      if (duel) openDuel(duel);
      else if (start === "duel") startSession("duel", "");
      else if (start === "daily") startSession("daily", "");
      else if (level && (start === "practice" || start === "exam")) startSession(start, level);
      else {
        renderList();
        if (level) {
          const el = document.getElementById("wt-lv-" + level);
          const box = el && el.closest(".wt-lv-level");
          if (box && box.scrollIntoView) box.scrollIntoView({ block: "start" });
        }
      }
    })
    .catch(() => {
      root.innerHTML = `<p class="wt-muted">${esc(t("loadError"))}</p>`;
    });
})();
