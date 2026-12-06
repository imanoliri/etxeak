import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  advanceSeason,
  chooseHybridAutoOccupation,
  createGame,
  previewAutoOccupationDetails,
  setOccupation,
  startProject
} from "../src/simulation.js";

test("Food-Safe Hybrid Auto protects food safety and Spring/Autumn field work before construction", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date.seasonIndex = 0; // Spring
  state.stores.food = 4; // Low food below 2x population safety floor
  state.stores.wood = 30;
  state.stores.stone = 20;

  // Set everyone to Auto and start an optional road project
  state.people.forEach((p) => {
    if (p.age >= 12) setOccupation(state, p.id, "Auto");
  });
  const roadProj = startProject(state, "road", [43.266, -1.970]);
  assert.equal(roadProj.ok, true);

  const worker = state.people.find((p) => p.alive && p.age >= 12);
  const firstPick = chooseHybridAutoOccupation(state, worker);
  assert.equal(firstPick.occupation, "Farmer");
  assert.match(firstPick.reason, /Low food safety guard/i);

  // Healthy food in Spring still prioritizes unsown field sowing first, then Builders
  state.stores.food = 100;
  const details = previewAutoOccupationDetails(state);
  const assignments = [...details.effectiveOccupations.values()];
  assert.ok(assignments.includes("Farmer"), "Spring unsown fields should receive Farmers");
  assert.ok(assignments.includes("Builder"), "Remaining Auto workers staff active construction");
  assert.ok(
    [...details.autoReasons.values()].some((r) => /Spring sowing/i.test(r)),
    "Spring field workers carry Spring sowing reason"
  );
});

test("Food-Safe Hybrid Auto prioritizes Autumn harvest on sown fields and respects manual locks", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date.seasonIndex = 2; // Autumn
  state.stores.food = 40;
  state.assets.forEach((a) => {
    if (a.type === "field") a.state.sown = true;
  });

  // Lock p1 as Forestry manually; set p2 & p3 to Auto
  setOccupation(state, "p1", "Forestry");
  setOccupation(state, "p2", "Auto");
  setOccupation(state, "p3", "Auto");
  setOccupation(state, "p4", "Unassigned");

  const details = previewAutoOccupationDetails(state);
  assert.equal(details.effectiveOccupations.get("p1"), "Forestry");
  assert.equal(details.effectiveOccupations.get("p4"), undefined);
  assert.equal(details.effectiveOccupations.get("p2"), "Farmer");
  assert.equal(details.autoReasons.get("p2"), "Autumn harvest");

  advanceSeason(state, { advanceNeighbors: false });
  const p1 = state.people.find((p) => p.id === "p1");
  const p4 = state.people.find((p) => p.id === "p4");
  assert.equal(p1.occupation, "Forestry");
  assert.equal(p4.occupation, "Unassigned");
});
