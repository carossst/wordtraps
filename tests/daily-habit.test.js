"use strict";

// daily-habit.js is shared with Word Traps (see shared-files.json).
const habit = require("../daily-habit.js");

const TODAY = "2026-12-16";
const ago = (n) => habit.shiftDay(TODAY, -n);

describe("daily habit series", () => {
  test("no day played gives no series", () => {
    expect(habit.compute([], TODAY)).toEqual({
      streak: 0,
      doneToday: false,
      forgivenThisWeek: false
    });
  });

  test("counts consecutive days ending today", () => {
    const r = habit.compute([ago(2), ago(1), TODAY], TODAY);
    expect(r.streak).toBe(3);
    expect(r.doneToday).toBe(true);
  });

  test("today not played yet keeps the series alive", () => {
    const r = habit.compute([ago(2), ago(1)], TODAY);
    expect(r.streak).toBe(2);
    expect(r.doneToday).toBe(false);
    expect(r.forgivenThisWeek).toBe(false);
  });

  test("one missed day in a week does not break the series", () => {
    const r = habit.compute([ago(4), ago(3), ago(1), TODAY], TODAY);
    expect(r.streak).toBe(4);
    expect(r.forgivenThisWeek).toBe(true);
  });

  test("two missed days in a row break the series", () => {
    const r = habit.compute([ago(5), ago(4), TODAY], TODAY);
    expect(r.streak).toBe(1);
  });

  test("two missed days in the same week break the series", () => {
    const r = habit.compute([ago(6), ago(4), ago(3), ago(1), TODAY], TODAY);
    expect(r.streak).toBe(4);
  });

  test("one missed day each week is forgiven every time", () => {
    const days = [];
    for (let i = 0; i <= 20; i += 1)
      if (i !== 3 && i !== 10 && i !== 17) days.push(ago(i));
    expect(habit.compute(days, TODAY).streak).toBe(18);
  });

  test("yesterday missed and today open still shows the series", () => {
    const r = habit.compute([ago(3), ago(2)], TODAY);
    expect(r.streak).toBe(2);
    expect(r.forgivenThisWeek).toBe(true);
  });

  test("record keeps each day once and survives a reload", () => {
    const store = {};
    global.window = {
      localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => {
          store[k] = String(v);
        }
      }
    };
    try {
      habit.record("t:habit", ago(1));
      habit.record("t:habit", TODAY);
      const r = habit.record("t:habit", TODAY);
      expect(r.streak).toBe(2);
      expect(JSON.parse(store["t:habit"]).days).toEqual([ago(1), TODAY]);
      expect(habit.read("t:habit", TODAY).streak).toBe(2);
    } finally {
      delete global.window;
    }
  });

  test("unreadable storage gives no series instead of an error", () => {
    global.window = {
      localStorage: {
        getItem: () => "{broken",
        setItem: () => {
          throw new Error("full");
        }
      }
    };
    try {
      expect(habit.read("t:habit", TODAY).streak).toBe(0);
      expect(habit.record("t:habit", TODAY).streak).toBe(1);
    } finally {
      delete global.window;
    }
  });
});
