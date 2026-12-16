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

  const NAVY = "#1e3a8a";
  const SKY = "#dbeafe";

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
    `<g class="wa-ask"><circle cx="115" cy="28" r="14" fill="#facc15" stroke="${NAVY}" stroke-width="2.5"/>` +
    `<text x="115" y="35" fill="${NAVY}" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="20" text-anchor="middle">?</text></g>`;

  // Same meaning: a bridge draws itself from FR to EN.
  const BRIDGE = () =>
    `<path class="wa-bridge" d="M66 44 Q115 2 164 44" fill="none" stroke="#16a34a" stroke-width="6" stroke-linecap="round" pathLength="100"/>` +
    `<g class="wa-pop"><circle cx="115" cy="56" r="13" fill="#16a34a" stroke="#fff" stroke-width="3"/>` +
    `<path d="M108 56 l5 5 l9 -10" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;

  // Different meanings: the jaws of a trap snap shut between the words.
  function TRAP() {
    const teeth = (y, dir) =>
      [96, 104, 112, 120, 128]
        .map((x) => `<path d="M${x} ${y} l4 ${dir * 8} l4 ${-dir * 8}" fill="#fff" stroke="#7f1d1d" stroke-width="1.5" stroke-linejoin="round"/>`)
        .join("");
    return (
      `<rect x="88" y="62" width="54" height="5" rx="2.5" fill="#475569"/>` +
      `<g class="wa-jaw wa-jaw--top">` +
      `<path d="M90 40 a25 22 0 0 1 50 0 z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2.5"/>${teeth(40, 1)}</g>` +
      `<g class="wa-jaw wa-jaw--bottom">` +
      `<path d="M90 40 a25 22 0 0 0 50 0 z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2.5"/>${teeth(40, -1)}</g>` +
      `<g class="wa-snap" stroke="#f59e0b" stroke-width="3" stroke-linecap="round">` +
      `<line x1="80" y1="22" x2="72" y2="14"/><line x1="150" y1="22" x2="158" y2="14"/>` +
      `<line x1="78" y1="40" x2="68" y2="40"/><line x1="152" y1="40" x2="162" y2="40"/></g>`
    );
  }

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
    const scene = reveal ? "" : SCENE[theme]();
    return (
      `<figure class="wt-q-art wt-word-art" data-theme="${theme}" data-state="${state}">` +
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
