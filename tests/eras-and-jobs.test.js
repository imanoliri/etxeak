import test from "node:test";
import assert from "node:assert/strict";

import { OCCUPATIONS, STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  ERAS,
  getEraForYear,
  getEraInfo,
  getOccupationMinEra,
  isFeatureUnlocked,
  isOccupationUnlocked
} from "../src/eras.js";
import { evaluateBuildSite } from "../src/geography.js";
import { advanceSeason, createGame, setOccupation, startProject } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("pure calendar windows unlock eras cleanly at 1100, 1140, 1200, 1260, and 1350", () => {
  assert.equal(ERAS.length, 5);
  assert.equal(getEraForYear(1100).id, 0);
  assert.equal(getEraForYear(1139).id, 0);
  assert.equal(getEraForYear(1140).id, 1);
  assert.equal(getEraForYear(1199).id, 1);
  assert.equal(getEraForYear(1200).id, 2);
  assert.equal(getEraForYear(1259).id, 2);
  assert.equal(getEraForYear(1260).id, 3);
  assert.equal(getEraForYear(1349).id, 3);
  assert.equal(getEraForYear(1350).id, 4);

  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  assert.equal(isFeatureUnlocked(state, "fishery"), true);
  assert.equal(isFeatureUnlocked(state, "iron"), false);
  assert.equal(isFeatureUnlocked(state, "herri"), false);
  assert.equal(isFeatureUnlocked(state, "hiri"), false);
  assert.equal(isFeatureUnlocked(state, "ships"), false);

  state.date.year = 1139;
  state.date.seasonIndex = 3;
  const summary = advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.year, 1140);
  assert.equal(getEraInfo(state).id, 1);
  assert.equal(isFeatureUnlocked(state, "iron"), true);
  assert.ok(summary.messages.some((msg) => /Era 1 \(Iron & Tools\) dawned in 1140/i.test(msg)));
});

test("MVP 1 adds 6 era-gated occupations (skipping Hunter) and enforces calendar occupation unlocks", () => {
  assert.equal(OCCUPATIONS.includes("Hunter"), false);
  for (const role of ["Fisher", "Smith", "Merchant", "Clerk", "Churchman", "Soldier"]) {
    assert.equal(OCCUPATIONS.includes(role), true);
  }

  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  const worker = state.people.find((p) => p.alive && p.age >= 12);

  assert.equal(isOccupationUnlocked(state, "Fisher"), true);
  assert.equal(isOccupationUnlocked(state, "Smith"), false);
  assert.equal(setOccupation(state, worker.id, "Fisher"), true);
  assert.equal(setOccupation(state, worker.id, "Smith"), false);
  assert.equal(setOccupation(state, worker.id, "Clerk"), false);

  state.date.year = 1140;
  assert.equal(getOccupationMinEra("Smith"), 1);
  assert.equal(setOccupation(state, worker.id, "Smith"), true);

  state.date.year = 1260;
  assert.equal(setOccupation(state, worker.id, "Clerk"), true);
  assert.equal(setOccupation(state, worker.id, "Soldier"), true);
});

test("coastal and river fisheries produce seasonal food without seed grain and persist in saves", () => {
  const getaria = STARTING_SCENARIOS.find((s) => s.id === "etxeberria-zarautz");
  assert.ok(getaria);
  const state = createGame(getaria, { includeNeighbors: false });
  state.stores.food = 10;
  state.seedReserve = 0;

  // Put all non-Fisher workers unassigned so only Txomin (Fisher) gathers food
  state.people.forEach((p) => {
    if (p.age >= 12 && p.id !== "p3") setOccupation(state, p.id, "Unassigned");
  });

  const springSummary = advanceSeason(state, { advanceNeighbors: false });
  assert.ok(springSummary.messages.some((m) => /Getaria cove fishery: \+3 food from fishing/i.test(m)));

  state.date.seasonIndex = 3; // Winter
  const winterSummary = advanceSeason(state, { advanceNeighbors: false });
  assert.ok(winterSummary.messages.some((m) => /Getaria cove fishery: \+1 food from fishing/i.test(m)));

  // Establish a second fishery at Urumea river near Hernani
  const hernani = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  hernani.stores.wood = 20;
  assert.equal(evaluateBuildSite("fishery", [43.2640, -1.9700]).valid, true);
  const built = startProject(hernani, "fishery", [43.2640, -1.9700]);
  assert.equal(built.ok, true);

  const reloaded = parseAndValidateSave(serializeSave(state));
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.state.stores.iron, 0);
  assert.equal(reloaded.state.stores.tools, 0);
  assert.equal(reloaded.state.stores.renown, 0);
});
