import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  advanceSeason,
  createGame,
  hasCompletedPort,
  movePerson,
  setOccupation,
  startProject,
  startRoadProject
} from "../src/simulation.js";
import { areStartingEtxeakConnectedByRoad } from "../src/roads.js";
import { establishEtxeWithMarriage } from "../src/households.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import {
  demolishBuilding,
  inspectBuildingDemolition,
  inspectRoadRemoval,
  removeRoad
} from "../src/demolition.js";

test("removeRoad removes owned road, updates connectivity, cleans orphaned chained road projects, and preserves save/load", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.wood = 80;
  state.roads.push(
    { id: "road-1", from: [...state.residences[0].coords], to: [43.28, -1.92], lengthKm: 4.8 },
    { id: "road-2", from: [43.28, -1.92], to: [...partner.center], lengthKm: 5.5 }
  );
  assert.equal(areStartingEtxeakConnectedByRoad(state, partner), true);

  // Queue a planned road from road-2's endpoint
  const chained = startRoadProject(state, partner.center, [43.2992, -1.864]);
  assert.equal(chained.ok, true, chained.message);

  const inspection = inspectRoadRemoval(state, "road-2");
  assert.equal(inspection.ok, true);
  assert.ok(inspection.consequences.some((c) => /Severs road link/i.test(c)));
  assert.ok(inspection.consequences.some((c) => /dependent planned road project/i.test(c)));

  const removed = removeRoad(state, "road-2");
  assert.equal(removed.ok, true);
  assert.equal(state.roads.length, 1);
  assert.equal(state.projects.length, 0);
  assert.equal(areStartingEtxeakConnectedByRoad(state, partner), false);

  // Save/load preserves removal with no ghost roads or projects
  const parsed = parseAndValidateSave(serializeSave(state));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.roads.length, 1);
  assert.equal(parsed.state.projects.length, 0);

  // #63 two-step road creation still works from remaining road-1 endpoint
  const nextRoad = startRoadProject(parsed.state, [43.28, -1.92], [43.285, -1.915]);
  assert.equal(nextRoad.ok, true);
});

test("demolishBuilding enforces ownership, blocks occupied or last etxe, and cleans up assets and jobs", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 60;
  state.stores.stone = 40;

  // Reject another family's asset/road
  const neighborAsset = state.neighbors[0].assets[0];
  neighborAsset.id = "foreign-a1";
  const foreignInspect = inspectBuildingDemolition(state, "asset", neighborAsset.id);
  assert.equal(foreignInspect.ok, false);
  assert.match(foreignInspect.message, /another family/i);
  assert.equal(demolishBuilding(state, "asset", neighborAsset.id).ok, false);

  // Block demolishing last etxe and occupied etxe
  const lastEtxeCheck = inspectBuildingDemolition(state, "residence", "etxe-1");
  assert.equal(lastEtxeCheck.ok, false);
  assert.match(lastEtxeCheck.message, /last remaining etxe/i);

  // Add an empty extra etxe and an occupied extra etxe
  const founder = state.people.find((p) => p.id === "p3");
  setOccupation(state, founder.id, "Builder");
  assert.equal(startProject(state, "etxe", [43.265, -1.976]).ok, true);
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  const etxe2 = state.residences.find((r) => !r.opened);
  assert.ok(etxe2);

  // Empty unopened extra etxe CAN be demolished cleanly
  assert.equal(inspectBuildingDemolition(state, "residence", etxe2.id).ok, true);
  assert.equal(demolishBuilding(state, "residence", etxe2.id).ok, true);
  assert.equal(state.residences.length, 1);

  // Build and open etxe3 -> occupied etxe MUST be blocked
  setOccupation(state, founder.id, "Builder");
  assert.equal(startProject(state, "etxe", [43.265, -1.976]).ok, true);
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  const etxe3 = state.residences.find((r) => !r.opened);
  assert.equal(establishEtxeWithMarriage(state, etxe3.id, founder.id, STARTING_SCENARIOS[1], "wood").ok, true);
  const occupiedCheck = inspectBuildingDemolition(state, "residence", etxe3.id);
  assert.equal(occupiedCheck.ok, false);
  assert.match(occupiedCheck.message, /living resident/i);

  // Demolishing a completed port updates hasCompletedPort cleanly
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: [43.321, -1.986],
    residenceId: "etxe-1",
    portSiteId: "donostia",
    state: {}
  });
  assert.equal(hasCompletedPort(state), true);
  const portInspect = inspectBuildingDemolition(state, "asset", "a-port-1");
  assert.equal(portInspect.ok, true);
  assert.ok(portInspect.consequences.some((c) => /port/i.test(c)));
  assert.equal(demolishBuilding(state, "asset", "a-port-1").ok, true);
  assert.equal(hasCompletedPort(state), false);

  // Cancelling an active project releases Builders back to previous work when no projects remain
  setOccupation(state, "p1", "Farmer");
  setOccupation(state, "p1", "Builder");
  const proj = startProject(state, "field", [43.266, -1.973]);
  assert.equal(proj.ok, true);
  assert.equal(demolishBuilding(state, "project", proj.project.id).ok, true);
  assert.equal(state.projects.length, 0);
  assert.equal(state.people.find((p) => p.id === "p1").occupation, "Farmer");
});
