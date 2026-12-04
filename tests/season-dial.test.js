import test from "node:test";
import assert from "node:assert/strict";
import { SEASON_DIAL_SEGMENTS, computeSeasonDialState } from "../src/season-dial.js";

function mod360(deg) {
  return ((deg % 360) + 360) % 360;
}

test("season dial covers all four seasons with zero progress gap at boundaries", () => {
  assert.equal(SEASON_DIAL_SEGMENTS.length, 4);

  const springStart = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 10 });
  const springMid = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 5 });
  const springEnd = computeSeasonDialState({ seasonIndex: 0, year: 1100, seconds: 10, remainingSeconds: 0 });
  const summerStart = computeSeasonDialState({ seasonIndex: 1, year: 1100, seconds: 10, remainingSeconds: 10 });
  const summerMid = computeSeasonDialState({ seasonIndex: 1, year: 1100, seconds: 10, remainingSeconds: 5 });
  const summerEnd = computeSeasonDialState({ seasonIndex: 1, year: 1100, seconds: 10, remainingSeconds: 0 });
  const autumnStart = computeSeasonDialState({ seasonIndex: 2, year: 1100, seconds: 10, remainingSeconds: 10 });
  const autumnMid = computeSeasonDialState({ seasonIndex: 2, year: 1100, seconds: 10, remainingSeconds: 5 });
  const autumnEnd = computeSeasonDialState({ seasonIndex: 2, year: 1100, seconds: 10, remainingSeconds: 0 });
  const winterStart = computeSeasonDialState({ seasonIndex: 3, year: 1100, seconds: 10, remainingSeconds: 10 });
  const winterMid = computeSeasonDialState({ seasonIndex: 3, year: 1100, seconds: 10, remainingSeconds: 5 });
  const winterEnd = computeSeasonDialState({ seasonIndex: 3, year: 1100, seconds: 10, remainingSeconds: 0 });
  const nextSpringStart = computeSeasonDialState({ seasonIndex: 0, year: 1101, seconds: 10, remainingSeconds: 10 });

  assert.equal(springStart.wheelRotationDeg, 0);
  assert.equal(springMid.wheelRotationDeg, -45);
  assert.equal(springEnd.wheelRotationDeg, -90);
  assert.equal(summerStart.wheelRotationDeg, -90);
  assert.equal(summerMid.wheelRotationDeg, -135);
  assert.equal(summerEnd.wheelRotationDeg, -180);
  assert.equal(autumnStart.wheelRotationDeg, -180);
  assert.equal(autumnMid.wheelRotationDeg, -225);
  assert.equal(autumnEnd.wheelRotationDeg, -270);
  assert.equal(winterStart.wheelRotationDeg, -270);
  assert.equal(winterMid.wheelRotationDeg, -315);
  assert.equal(winterEnd.wheelRotationDeg, -360);
  assert.equal(nextSpringStart.wheelRotationDeg, 0);

  for (let s = 0; s < 4; s += 1) {
    const endOfSeason = computeSeasonDialState({ seasonIndex: s, year: 1100, seconds: 10, remainingSeconds: 0 });
    const startOfNext = computeSeasonDialState({ seasonIndex: (s + 1) % 4, year: s === 3 ? 1101 : 1100, seconds: 10, remainingSeconds: 10 });
    assert.equal(
      mod360(endOfSeason.wheelRotationDeg),
      mod360(startOfNext.wheelRotationDeg),
      `boundary between season ${s} and ${(s + 1) % 4} must be continuous modulo 360`
    );
  }
});

test("season dial clamps invalid timing inputs safely and preserves label", () => {
  const clamped = computeSeasonDialState({
    seasonIndex: 5,
    year: 1103,
    seconds: 0,
    remainingSeconds: -2,
    paused: true
  });

  assert.equal(clamped.seasonIndex, 1);
  assert.equal(clamped.seasonName, "Summer");
  assert.equal(clamped.seasonProgress, 1);
  assert.equal(clamped.wheelRotationDeg, -180);
  assert.equal(clamped.paused, true);
  assert.equal(clamped.label, "Summer · 1103");
});
