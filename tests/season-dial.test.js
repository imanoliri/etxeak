import test from "node:test";
import assert from "node:assert/strict";

import {
  SEASON_DIAL_SEGMENTS,
  SEASON_RIM_ARC_LENGTH,
  computeSeasonDialState
} from "../src/season-dial.js";
import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";

test("season dial segments cover all four seasons in order", () => {
  assert.deepEqual(
    SEASON_DIAL_SEGMENTS.map((s) => s.name),
    ["Spring", "Summer", "Autumn", "Winter"]
  );
});

test("season dial centers the active season with edge slivers and resets on winter-to-spring rollover", () => {
  const springStart = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 10 });
  assert.equal(springStart.seasonName, "Spring");
  assert.equal(springStart.seasonProgress, 0);
  assert.equal(springStart.wheelRotationDeg, 30);
  assert.equal(springStart.rimDashOffset, SEASON_RIM_ARC_LENGTH);
  assert.equal(springStart.label, "Spring · 1100");

  const springMid = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 5 });
  assert.equal(springMid.seasonProgress, 0.5);
  assert.equal(springMid.wheelRotationDeg, 0);
  assert.equal(springMid.rimDashOffset, Number((SEASON_RIM_ARC_LENGTH * 0.5).toFixed(2)));

  const summerMid = computeSeasonDialState({ seasonIndex: 1, year: 1100, seconds: 10, remainingSeconds: 5 });
  assert.equal(summerMid.seasonName, "Summer");
  assert.equal(summerMid.wheelRotationDeg, -90);

  const winterEnd = computeSeasonDialState({ seasonIndex: 3, year: 1100, seconds: 10, remainingSeconds: 0 });
  assert.equal(winterEnd.seasonName, "Winter");
  assert.equal(winterEnd.wheelRotationDeg, -300);
  assert.equal(winterEnd.rimDashOffset, 0);

  const rollover = computeSeasonDialState({ seasonIndex: 0, year: 1101, seconds: 10, remainingSeconds: 10 });
  assert.equal(rollover.seasonName, "Spring");
  assert.equal(rollover.year, 1101);
  assert.equal(rollover.wheelRotationDeg, 30);
  assert.equal(rollover.rimDashOffset, SEASON_RIM_ARC_LENGTH);
  assert.equal(rollover.label, "Spring · 1101");
});

test("season dial respects pause/resume, timer speed changes, and manual season advance", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const paused = computeSeasonDialState({
    seasonIndex: state.date.seasonIndex,
    year: state.date.year,
    seconds: 7,
    remainingSeconds: 3.5,
    paused: true
  });
  assert.equal(paused.paused, true);
  assert.equal(paused.wheelRotationDeg, 0);

  const faster = computeSeasonDialState({
    seasonIndex: state.date.seasonIndex,
    year: state.date.year,
    seconds: 20,
    remainingSeconds: 15,
    paused: false
  });
  assert.equal(faster.seasonProgress, 0.25);
  assert.equal(faster.wheelRotationDeg, 15);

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
  assert.equal(afterRollover.wheelRotationDeg, 30);
  assert.equal(afterRollover.rimDashOffset, SEASON_RIM_ARC_LENGTH);
  assert.equal(afterRollover.label, "Spring · 1101");
});
