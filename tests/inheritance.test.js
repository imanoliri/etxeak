import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import {
  getEligibleEtxeHeirs,
  inheritEtxeWithMarriage,
  isEtxeInheritable
} from "../src/households.js";

test("opened etxe becomes inheritable when the male head dies while mother remains resident", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const mainEtxe = state.residences[0];
  assert.equal(isEtxeInheritable(state, mainEtxe), false);

  const father = state.people.find((person) => person.id === "p1");
  const mother = state.people.find((person) => person.id === "p2");
  father.alive = false;
  father.diedYear = 1101;

  assert.equal(isEtxeInheritable(state, mainEtxe), true);
  assert.equal(mother.alive, true);
  assert.equal(mother.residenceId, mainEtxe.id);
});

test("getEligibleEtxeHeirs prioritizes unmarried working-age sons over other family men", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const mainEtxe = state.residences[0];
  state.people.find((person) => person.id === "p1").alive = false;

  const heirs = getEligibleEtxeHeirs(state, mainEtxe.id);
  assert.ok(heirs.length >= 1);
  assert.equal(heirs[0].id, "p3"); // Gartzea, age 15 son
  assert.equal(heirs.some((person) => person.sex === "F"), false);
  assert.equal(heirs.some((person) => person.age < 12), false);
});

test("inheritEtxeWithMarriage preserves ancestral name, increments generation, keeps mother resident, and enables births", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const mainEtxe = state.residences[0];
  const father = state.people.find((person) => person.id === "p1");
  const mother = state.people.find((person) => person.id === "p2");
  const heir = state.people.find((person) => person.id === "p3");
  const partner = STARTING_SCENARIOS[1];
  const ancestralName = mainEtxe.name;

  father.alive = false;
  father.diedYear = 1101;
  state.stores.food = 40;

  const result = inheritEtxeWithMarriage(state, mainEtxe.id, heir.id, partner, "food");
  assert.equal(result.ok, true);
  assert.equal(mainEtxe.name, ancestralName);
  assert.equal(mainEtxe.generation, 2);
  assert.equal(mainEtxe.pastHeadCouples.length, 1);
  assert.deepEqual(mainEtxe.pastHeadCouples[0].headPersonIds, ["p1", "p2"]);
  assert.deepEqual(mainEtxe.headPersonIds, [heir.id, result.woman.id]);

  // Heir and bride are heads; widowed mother stays resident without headship
  assert.equal(heir.headOfResidenceId, mainEtxe.id);
  assert.equal(result.woman.headOfResidenceId, mainEtxe.id);
  assert.equal(mother.residenceId, mainEtxe.id);
  assert.equal(mother.headOfResidenceId, null);
  assert.equal(isEtxeInheritable(state, mainEtxe), false);

  // Chronicle records the inheritance marriage
  assert.ok(
    state.chronicle.events.some(
      (ev) => ev.category === "marriage" && ev.personIds.includes(heir.id) && ev.text.includes("inherited")
    )
  );

  // Save/load preserves generation & pastHeadCouples
  const loaded = parseAndValidateSave(JSON.stringify(exportSavePayload(state)));
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.residences[0].generation, 2);
  assert.equal(loaded.state.residences[0].pastHeadCouples.length, 1);

  // Resuming generations: advancing across multiple years with abundant food can produce new Gen 3 children
  state.stores.food = 200;
  const startingCount = state.people.length;
  for (let i = 0; i < 20; i += 1) {
    state.stores.food = 200;
    advanceSeason(state);
  }
  const childrenBornToSuccessors = state.people
    .slice(startingCount)
    .filter((person) => person.parentIds?.includes(heir.id) && person.parentIds?.includes(result.woman.id));
  assert.ok(childrenBornToSuccessors.length >= 1, "inherited couple should produce next-generation children");
});

test("inheritEtxeWithMarriage rejects inheritance when etxe lacks capacity", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const mainEtxe = state.residences[0];
  state.people.find((person) => person.id === "p1").alive = false;
  mainEtxe.capacity = 6; // Already 6 living residents in mainEtxe + 1 wife needed => 7 > 6

  const result = inheritEtxeWithMarriage(state, mainEtxe.id, "p3", STARTING_SCENARIOS[1], "food");
  assert.equal(result.ok, false);
  assert.match(result.message, /no room/i);
});
