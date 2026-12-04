import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { getOtherFamiliesForDisplay } from "../src/families-view.js";
import { createGame, movePerson, setOccupation } from "../src/simulation.js";

test("other families view excludes the selected family and marks every other family read-only", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const others = getOtherFamiliesForDisplay(state, STARTING_SCENARIOS);

  assert.equal(others.length, STARTING_SCENARIOS.length - 1);
  assert.equal(others.some((f) => f.id === state.scenarioId), false);
  for (const family of others) {
    assert.equal(family.controllable, false);
    assert.ok(family.residences.length >= 1);
    assert.ok(family.assets.length >= 1);
    assert.ok(family.population >= 1);
  }
});

test("switching the selected family updates which families are shown as muted context", () => {
  const first = createGame(STARTING_SCENARIOS[0]);
  const second = createGame(STARTING_SCENARIOS[1]);

  const othersFirst = getOtherFamiliesForDisplay(first, STARTING_SCENARIOS);
  const othersSecond = getOtherFamiliesForDisplay(second, STARTING_SCENARIOS);

  assert.equal(othersFirst.some((f) => f.id === STARTING_SCENARIOS[1].id), true);
  assert.equal(othersFirst.some((f) => f.id === STARTING_SCENARIOS[0].id), false);

  assert.equal(othersSecond.some((f) => f.id === STARTING_SCENARIOS[0].id), true);
  assert.equal(othersSecond.some((f) => f.id === STARTING_SCENARIOS[1].id), false);
});

test("player controls cannot mutate other families", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const otherScenario = STARTING_SCENARIOS[1];
  const otherPersonId = `${otherScenario.id}-p1`;

  assert.equal(setOccupation(state, otherPersonId, "Builder"), false);
  assert.equal(movePerson(state, otherPersonId, "etxe-1"), false);
});
