/* word-art.js - Word Traps
   v3.10.0: a small animated picture above the two words, like the theme
   pictures of the Pickleball Rules Quiz (same .wt-q-art classes).
   Before the answer it shows the theme of the word (everyday life, business,
   food) and never hints at the answer. After the answer it shows a trap that
   snaps shut (false friends) or a bridge between FR and EN (same meaning).
   Pure SVG strings and CSS animations, no images. */
(() => {
  "use strict";

  const THEME_BY_CATEGORY = {
    "Vie quotidienne": "daily",
    Business: "business",
    Gastronomie: "food"
  };

  const LABELS = {
    daily: "Everyday life",
    business: "Business",
    food: "Food and drink",
    bridge: "Same meaning: a bridge between French and English",
    trap: "Different meanings: it's a trap!"
  };

  const NAVY = "#0e5a8a";
  const SKY = "#e0f2fe";

  function themeFor(item) {
    const cat = item && typeof item.category === "string" ? item.category.trim() : "";
    return THEME_BY_CATEGORY[cat] || "daily";
  }

  // Two speech bubbles, FR on the left and EN on the right, gently bobbing.
  function bubbles() {
    const bubble = (x, label, cls, tailX) =>
      `<g class="wa-bob ${cls}">` +
      `<rect x="${x}" y="10" width="58" height="34" rx="12" fill="#fff" stroke="${NAVY}" stroke-width="3"/>` +
      `<path d="M${tailX} 43 l6 9 l6 -9" fill="#fff" stroke="${NAVY}" stroke-width="3" stroke-linejoin="round"/>` +
      `<rect x="${tailX - 1}" y="40" width="14" height="5" fill="#fff"/>` +
      `<text x="${x + 29}" y="34" fill="${NAVY}" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="19" text-anchor="middle">${label}</text>` +
      `</g>`;
    return bubble(14, "FR", "wa-bob--a", 30) + bubble(158, "EN", "wa-bob--b", 188);
  }

  const SCENE = {
    // A cup of coffee with rising steam
    daily: () =>
      `<rect x="70" y="104" width="90" height="5" rx="2.5" fill="#94a3b8"/>` +
      `<ellipse cx="115" cy="103" rx="26" ry="4" fill="#fff" stroke="${NAVY}" stroke-width="2"/>` +
      `<path d="M99 76 h32 v16 a10 10 0 0 1 -10 10 h-12 a10 10 0 0 1 -10 -10 z" fill="#ef4444" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<path d="M131 81 a7 7 0 0 1 0 13" fill="none" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<g class="wa-steam" fill="none" stroke="#64748b" stroke-width="2.5" stroke-linecap="round">` +
      `<path class="wa-steam__a" d="M108 70 q-4 -6 0 -12 q4 -6 0 -12"/>` +
      `<path class="wa-steam__b" d="M120 70 q-4 -6 0 -12 q4 -6 0 -12"/></g>`,
    // A briefcase and a chart whose bars grow
    business: () =>
      `<rect x="62" y="80" width="46" height="30" rx="5" fill="#92400e" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<path d="M77 80 v-6 h16 v6" fill="none" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<line x1="62" y1="92" x2="108" y2="92" stroke="${NAVY}" stroke-width="2"/>` +
      `<line x1="120" y1="110" x2="170" y2="110" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<rect class="wa-bar wa-bar--1" x="125" y="96" width="10" height="14" fill="#3b82f6"/>` +
      `<rect class="wa-bar wa-bar--2" x="140" y="86" width="10" height="24" fill="#f59e0b"/>` +
      `<rect class="wa-bar wa-bar--3" x="155" y="72" width="10" height="38" fill="#22c55e"/>`,
    // A croissant on a plate, still warm
    food: () =>
      `<ellipse cx="115" cy="104" rx="40" ry="8" fill="#fff" stroke="${NAVY}" stroke-width="2.5"/>` +
      `<path d="M85 99 q30 -34 60 0 q-8 -4 -14 2 q-8 -10 -16 -10 q-8 0 -16 10 q-6 -6 -14 -2 z" fill="#f59e0b" stroke="#92400e" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<g class="wa-steam" fill="none" stroke="#64748b" stroke-width="2.5" stroke-linecap="round">` +
      `<path class="wa-steam__a" d="M106 76 q-4 -6 0 -12 q4 -6 0 -12"/>` +
      `<path class="wa-steam__b" d="M124 76 q-4 -6 0 -12 q4 -6 0 -12"/></g>`
  };

  // Between the bubbles: a question mark before the answer.
  const ASK = () =>
    `<g class="wa-ask"><circle cx="115" cy="28" r="14" fill="#fff" stroke="${NAVY}" stroke-width="2.5"/>` +
    `<text x="115" y="35" fill="${NAVY}" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="20" text-anchor="middle">?</text></g>`;

  // Same meaning: a bridge builds itself from the FR side to the EN side,
  // then a check pops up between the two words.
  const BRIDGE = () =>
    `<rect x="0" y="100" width="230" height="20" fill="#bae6fd"/>` +
    `<g fill="none" stroke="#0369a1" stroke-linecap="round" stroke-linejoin="round">` +
    `<path class="wa-bridge" d="M28 96 H202" stroke-width="7" pathLength="100"/>` +
    `<path class="wa-bridge wa-bridge--arch" d="M40 96 Q115 46 190 96" stroke-width="5" pathLength="100"/>` +
    `<path class="wa-bridge wa-bridge--struts" d="M77 96 V79 M115 96 V71 M153 96 V79" stroke-width="3.5" pathLength="100"/></g>` +
    `<g class="wa-pop"><circle cx="115" cy="28" r="15" fill="#0369a1" stroke="#fff" stroke-width="3"/>` +
    `<path d="M107 28 l6 6 l10 -12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>`;

  // Colours: the drawings never use green or red, which belong to the player's
  // result (right or wrong). Same meaning is a blue bridge, a false friend is a
  // steel trap with an amber warning.
  // Different meanings: a big trap snaps shut under the two words.
  function TRAP() {
    const teeth = (dir) =>
      [80, 90, 100, 110, 120, 130, 140]
        .map((x) => `<path d="M${x} 82 l5 ${dir * 9} l5 ${-dir * 9}" fill="#fff" stroke="#334155" stroke-width="1.5" stroke-linejoin="round"/>`)
        .join("");
    return (
      `<rect x="66" y="106" width="98" height="7" rx="3.5" fill="#475569"/>` +
      `<path d="M78 106 q-8 -10 -2 -22 M152 106 q8 -10 2 -22" fill="none" stroke="#475569" stroke-width="3"/>` +
      `<g class="wa-jaw wa-jaw--top">` +
      `<path d="M76 82 a39 26 0 0 1 78 0 z" fill="#64748b" stroke="#1e293b" stroke-width="3"/>${teeth(1)}</g>` +
      `<g class="wa-jaw wa-jaw--bottom">` +
      `<path d="M76 82 a39 22 0 0 0 78 0 z" fill="#475569" stroke="#1e293b" stroke-width="3"/>${teeth(-1)}</g>` +
      `<g class="wa-snap" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round">` +
      `<line x1="64" y1="66" x2="52" y2="58"/><line x1="166" y1="66" x2="178" y2="58"/>` +
      `<line x1="62" y1="84" x2="48" y2="84"/><line x1="168" y1="84" x2="182" y2="84"/></g>` +
      `<g class="wa-pop"><circle cx="115" cy="28" r="15" fill="#f59e0b" stroke="#fff" stroke-width="3"/>` +
      `<text x="115" y="36" fill="#fff" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="22" text-anchor="middle">!</text></g>`
    );
  }

  // The game re-renders the feedback screen once or twice. The result picture
  // plays its animation the first time only, then stays still.
  let lastRevealKey = "";

  /**
   * @param {object} item  a content item (termFr, termEn, category, correctAnswer)
   * @param {object} [opts] { reveal: true } to show the result picture after the answer
   * @returns {string} a <figure> or "" when there is nothing to draw
   */
  function render(item, opts) {
    if (!item) return "";
    const reveal = !!(opts && opts.reveal);
    const theme = themeFor(item);
    let middle = ASK();
    let state = "ask";
    let label = LABELS[theme];
    if (reveal) {
      const same = item.correctAnswer === true;
      middle = same ? BRIDGE() : TRAP();
      state = same ? "bridge" : "trap";
      label = LABELS[state];
    }
    let still = false;
    if (reveal) {
      const key = `${item.id ?? ""}|${item.termFr ?? ""}|${item.termEn ?? ""}`;
      still = key === lastRevealKey;
      lastRevealKey = key;
    } else {
      lastRevealKey = "";
    }
    const scene = reveal ? "" : SCENE[theme]();
    return (
      `<figure class="wt-q-art wt-word-art" data-theme="${theme}" data-state="${state}"${still ? ' data-still="1"' : ""}>` +
      `<svg class="wt-q-art__img" viewBox="0 0 230 120" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
      `<rect x="0" y="0" width="230" height="120" rx="12" fill="${SKY}"/>` +
      `${scene}${bubbles()}${middle}</svg>` +
      `<figcaption class="wt-q-art__label">${label}</figcaption>` +
      `</figure>`
    );
  }

  const api = { render, themeFor, THEME_BY_CATEGORY, LABELS };
  if (typeof window !== "undefined") window.WT_WordArt = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
