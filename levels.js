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

  // ---------- render helpers ----------
  function pill(text, mod) {
    return text ? `<span class="wt-lv-pill wt-lv-pill--${mod}">${esc(text)}</span>` : "";
  }

  function render(html) {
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
      if (acc.reason === "premium") pills += pill(t("lockedPremiumPill"), "premium");
      if (acc.reason === "previous") pills += pill(t("lockedPreviousPill"), "locked");
      if (acc.status === "soon") pills += pill(t("soonPill"), "soon");

      let body = "";
      let actions = "";
      if (acc.status === "open") {
        actions = `
          <button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${l}">${esc(t("practiceCta"))}</button>
          <button class="wt-btn wt-btn--secondary" data-lv-action="exam" data-lv-level="${l}">${esc(t("examCta"))}</button>
          ${passed ? `<button class="wt-btn wt-btn--ghost" data-lv-action="certificate" data-lv-level="${l}">${esc(t("certificateCta"))}</button>` : ""}`;
      } else if (acc.reason === "premium") {
        body = `<p class="wt-muted">${esc(t("lockedPremiumBody"))}</p>`;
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

    render(`<div class="wt-lv-list">${cards}</div>`);
  }

  // ---------- practice / exam ----------
  function startSession(kind, level) {
    const premium = isPremium();
    if (api.levelAccess(items, level, progress, premium, cfg).status !== "open") return renderList();

    const entry = progress.levels[level];
    const cards =
      kind === "exam"
        ? api.buildExam(items, level, cfg)
        : api.buildPractice(items, level, cfg, null, entry ? entry.knownIds : []);
    if (!cards.length) return renderList();

    session = { kind, level, cards, index: 0, score: 0, answered: false, missed: [] };
    track(kind + "-start-" + level);
    renderCard();
  }

  function renderCard() {
    const s = session;
    const it = s.cards[s.index];
    const title = fill(t(s.kind === "exam" ? "examTitleTemplate" : "practiceTitleTemplate"), { level: s.level });
    const progressText = fill(t("progressTemplate"), { current: s.index + 1, total: s.cards.length });

    render(`
      <div class="wt-lv-play">
        <div class="wt-lv-play-head">
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
          <p class="wt-muted wt-lv-progress">${esc(title)} · ${esc(progressText)}</p>
        </div>
        <div class="wt-lv-pair" aria-live="polite">
          <p class="wt-lv-term"><span class="wt-lv-lang">FR</span> ${esc(it.termFr)}</p>
          <p class="wt-lv-term"><span class="wt-lv-lang">EN</span> ${esc(it.termEn)}</p>
        </div>
        <p class="wt-lv-question">${esc(t("question"))}</p>
        <div class="wt-actions wt-lv-answers" id="wt-lv-answers">
          <button class="wt-btn wt-btn--primary" data-lv-answer="true">${esc(t("sameLabel"))}</button>
          <button class="wt-btn wt-btn--secondary" data-lv-answer="false">${esc(t("differentLabel"))}</button>
        </div>
        <div id="wt-lv-feedback"></div>
      </div>`);
  }

  function answer(value) {
    const s = session;
    if (!s || s.answered) return;
    s.answered = true;
    const it = s.cards[s.index];
    const right = value === it.correctAnswer;
    if (right) s.score++;
    else s.missed.push(it);

    if (s.kind === "practice") {
      api.recordPracticeAnswer(progress, s.level, it.id, right);
      saveProgress();
    }

    const answers = document.getElementById("wt-lv-answers");
    if (answers) answers.querySelectorAll("button").forEach((b) => (b.disabled = true));

    const last = s.index >= s.cards.length - 1;
    const fb = document.getElementById("wt-lv-feedback");
    if (fb) {
      fb.innerHTML = `
        <div class="wt-lv-feedback wt-lv-feedback--${right ? "right" : "wrong"}" role="status">
          <p class="wt-lv-verdict">${esc(right ? t("rightLabel") : t("wrongLabel"))}. ${esc(it.correctAnswer ? t("sameVerdict") : t("differentVerdict"))}</p>
          <p>${esc(it.explanationShort || "")}</p>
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

  function reviewList(missed) {
    if (!missed.length) return "";
    const rows = missed
      .map(
        (it) => `<li><strong>${esc(it.termFr)}</strong> / ${esc(it.termEn)}: ${esc(it.correctAnswer ? t("sameVerdict") : t("differentVerdict"))} ${esc(it.explanationShort || "")}</li>`
      )
      .join("");
    return `<h3 class="wt-h2">${esc(t("reviewTitle"))}</h3><ul class="wt-lv-review">${rows}</ul>`;
  }

  function finish() {
    const s = session;
    if (s.kind === "practice") {
      track("practice-done-" + s.level);
      render(`
        <div class="wt-lv-result">
          <h2 class="wt-h2">${esc(fill(t("practiceTitleTemplate"), { level: s.level }))}</h2>
          <p class="wt-lv-score">${esc(fill(t("practiceDoneTemplate"), { score: s.score, total: s.cards.length }))}</p>
          ${reviewList(s.missed)}
          <div class="wt-actions">
            <button class="wt-btn wt-btn--primary" data-lv-action="practice" data-lv-level="${s.level}">${esc(t("practiceAgain"))}</button>
            <button class="wt-btn wt-btn--secondary" data-lv-action="exam" data-lv-level="${s.level}">${esc(t("examCta"))}</button>
            <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
          </div>
        </div>`);
      return;
    }

    const passed = api.isPassed(s.score, cfg);
    api.recordExam(progress, s.level, s.score, cfg, new Date().toISOString());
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
          <button class="wt-btn wt-btn--ghost" data-lv-action="back">${esc(t("backLabel"))}</button>
        </div>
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
      renderList();
    })
    .catch(() => {
      root.innerHTML = `<p class="wt-muted">${esc(t("loadError"))}</p>`;
    });
})();
