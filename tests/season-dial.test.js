import test from "node:test";
import assert from "node:assert/strict";

import { computeSeasonDialState, SEASON_DIAL_SEGMENTS } from "../src/season-dial.js";
import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";

test("season dial segments cover all four seasons in order", () => {
  assert.deepEqual(
    SEASON_DIAL_SEGMENTS.map((s) => s.name),
    ["Spring", "Summer", "Autumn", "Winter"]
  );
});

test("season dial rotates wheel across each season and resets on winter-to-spring rollover", () => {
  const springStart = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 10 });
  assert.equal(springStart.seasonName, "Spring");
  assert.equal(springStart.seasonProgress, 0);
  assert.equal(springStart.wheelRotationDeg, 0);
  assert.equal(springStart.label, "Spring · 1100");

  const springMid = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 5 });
  assert.equal(springMid.seasonProgress, 0.5);
  assert.equal(springMid.wheelRotationDeg, -45);

  const summerMid = computeSeasonDialState({ seasonIndex: 1, year: 1100, seconds: 10, remainingSeconds: 5 });
  assert.equal(summerMid.seasonName, "Summer");
  assert.equal(summerMid.wheelRotationDeg, -135);

  const winterEnd = computeSeasonDialState({ seasonIndex: 3, year: 1100, seconds: 10, remainingSeconds: 0 });
  assert.equal(winterEnd.seasonName, "Winter");
  assert.equal(winterEnd.wheelRotationDeg, -360);

  const rollover = computeSeasonDialState({ seasonIndex: 0, year: 1101, seconds: 10, remainingSeconds: 10 });
  assert.equal(rollover.seasonName, "Spring");
  assert.equal(rollover.year, 1101);
  assert.equal(rollover.wheelRotationDeg, 0);
  assert.equal(rollover.label, "Spring · 1101");
});

test("season dial respects pause/resume, timer speed changes, and manual season advance", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  // Pause mid-season at 3.5s / 7s
  const paused = computeSeasonDialState({
    seasonIndex: state.date.seasonIndex,
    year: state.date.year,
    seconds: 7,
    remainingSeconds: 3.5,
    paused: true
  });
  assert.equal(paused.paused, true);
  assert.equal(paused.wheelRotationDeg, -45);

  // Speed change to 20s resets progress proportionally
  const faster = computeSeasonDialState({
    seasonIndex: state.date.seasonIndex,
    year: state.date.year,
    seconds: 20,
    remainingSeconds: 15,
    paused: false
  });
  assert.equal(faster.seasonProgress, 0.25);
  assert.equal(faster.wheelRotationDeg, -22.5);

  // Manual advance across four seasons rolls year and resets arc
  advanceSeason(state);
  assert.equal(state.date.seasonIndex, 1);
  advanceSeason(state);
  advanceSeason(state);
  advanceSeason(state);
  assert.equal(state.date.seasonIndex, 0);
  assert.equal(state.date.year, 1101);

  const afterRollover = computeSeasonDialState({
    seasonIndex: state.date.seasonIndex,
    year: state.date.year,
    seconds: 20,
    remainingSeconds: 20
  });
  assert.equal(afterRollover.wheelRotationDeg, 0);
  assert.equal(afterRollover.label, "Spring · 1101");
});
