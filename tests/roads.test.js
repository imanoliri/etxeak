import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, BUILD_TYPES, createGame, setOccupation, startProject, startRoadProject } from "../src/simulation.js";
import { getTradeQuote, tradeWithFamily } from "../src/commerce.js";
import { areStartingEtxeakConnectedByRoad, isResidenceConnectedToCoords, resolveRoadStart } from "../src/roads.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { haversineKm } from "../src/geography.js";

test("road projects require heavy wood cost (14 wood), stay within anchor reach, and complete into roads", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  assert.equal(BUILD_TYPES.road.cost.wood, 14);
  state.stores.wood = 10;

  const rejectedCost = startProject(state, "road", [43.272, -1.968]);
  assert.equal(rejectedCost.ok, false);
  assert.match(rejectedCost.message, /wood/i);

  state.stores.wood = 20;
  const rejectedDist = startProject(state, "road", [43.29, -1.95]);
  assert.equal(rejectedDist.ok, false);

  setOccupation(state, "p3", "Builder");
  const started = startProject(state, "road", [43.272, -1.968]);
  assert.equal(started.ok, true);
  assert.equal(state.stores.wood, 6);
  started.project.workRequired = 1;

  advanceSeason(state);
  assert.equal(state.roads.length, 1);
  assert.deepEqual(state.roads[0].from, state.residences[0].coords);
  assert.deepEqual(state.roads[0].to, [43.272, -1.968]);
});

test("roads expand where you can build and let Builders finish distant fields, without expanding Farmer work reach", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // Hernani center [43.2641, -1.9748]
  state.stores.wood = 40;
  state.stores.food = 100;
  setOccupation(state, "p3", "Builder");

  // Extend road chain > 2.2 km north toward valley floor ([43.2835, -1.975] is outside 1.5 km of etxe-1)
  state.roads.push({
    id: "road-1",
    from: [...state.residences[0].coords],
    to: [43.276, -1.975],
    lengthKm: 1.32
  });

  // Remote alluvial coordinate ~2.1 km north of Hernani center
  const remoteFieldCoords = [43.282, -1.975];
  assert.ok(haversineKm(state.residences[0].coords, remoteFieldCoords) > 1.5);

  const started = startProject(state, "field", remoteFieldCoords);
  assert.equal(started.ok, true, started.message);
  started.project.workRequired = 1;

  // Complete construction in Spring -> Builder can travel via road to build it
  advanceSeason(state); // Spring -> Summer
  const remoteField = state.assets.find((asset) => asset.type === "field" && asset.coords[0] === 43.282);
  assert.ok(remoteField, "Builder should build remote field along road");

  // Ensure Builders finish and Farmers are working; advance Summer -> Autumn -> Winter -> Spring
  advanceSeason(state); // Summer
  advanceSeason(state); // Autumn
  advanceSeason(state); // Winter
  advanceSeason(state); // Spring resolves sowing

  // Local fields near etxe-1 are sown, but remoteField > 1.5 km from any etxe has no worker reach!
  assert.equal(remoteField.state.sown, false, "Remote field > 1.5 km from any etxe must NOT be worked by etxe-1 farmers");
});

test("connecting your starting etxe to another family's starting etxe by road waives commerce transport food", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // Irizar Etxezarreta [43.2641, -1.9748]
  const partner = STARTING_SCENARIOS[1]; // Oiarbide Aranburu [43.2992, -1.858]
  state.stores.food = 0;
  state.stores.stone = 10;

  assert.equal(areStartingEtxeakConnectedByRoad(state, partner), false);
  const blockedQuote = getTradeQuote(state, partner, "stone", "wood", 1);
  assert.ok(blockedQuote.transportFoodCost > 0);
  assert.equal(blockedQuote.roadTradeFree, false);
  assert.equal(tradeWithFamily(state, partner, "stone", "wood", 1).ok, false);

  // Build an incomplete road halfway -> still does NOT connect starting etxeak
  state.roads.push({ id: "road-1", from: [...state.residences[0].coords], to: [43.28, -1.92], lengthKm: 4.8 });
  assert.equal(areStartingEtxeakConnectedByRoad(state, partner), false);

  // Connect from halfway point to partner's starting etxe
  state.roads.push({ id: "road-2", from: [43.28, -1.92], to: [...partner.center], lengthKm: 5.5 });
  assert.equal(areStartingEtxeakConnectedByRoad(state, partner), true);

  const freeQuote = getTradeQuote(state, partner, "stone", "wood", 1);
  assert.equal(freeQuote.ok, true);
  assert.equal(freeQuote.roadTradeFree, true);
  assert.equal(freeQuote.transportFoodCost, 0);

  const tradeResult = tradeWithFamily(state, partner, "stone", "wood", 1);
  assert.equal(tradeResult.ok, true);
  assert.match(tradeResult.message, /connected by road/i);
  assert.equal(state.stores.food, 0);

  // Save/load preserves road network
  const parsed = parseAndValidateSave(serializeSave(state));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.roads.length, 2);
});

test("multi-stage road projects can be chained from unbuilt road endpoints while non-road builds still require finished roads", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // [43.2641, -1.9748]
  state.stores.wood = 80;
  state.stores.food = 120;

  const p1 = [43.2681, -1.9618]; // ~1.14 km ENE
  const p2 = [43.2721, -1.9488]; // ~2.28 km ENE (outside 1.5 km of etxe-1, inside 1.5 km of p1)
  const p3 = [43.2761, -1.9358]; // ~3.42 km ENE (inside 1.5 km of p2)

  const s1 = startProject(state, "road", p1);
  assert.equal(s1.ok, true, s1.message);
  assert.equal(s1.project.dependsOnProjectId, undefined);

  const s2 = startProject(state, "road", p2);
  assert.equal(s2.ok, true, s2.message);
  assert.deepEqual(s2.project.fromCoords, p1);
  assert.equal(s2.project.dependsOnProjectId, s1.project.id);

  const s3 = startProject(state, "road", p3);
  assert.equal(s3.ok, true, s3.message);
  assert.deepEqual(s3.project.fromCoords, p2);
  assert.equal(s3.project.dependsOnProjectId, s2.project.id);
  assert.equal(state.stores.wood, 80 - 14 * 3);

  // A field near unbuilt p1 (but > 1.5 km from etxe-1) must STILL be rejected until stage 1 completes
  const nearP1OutsideEtxe = [43.279, -1.962];
  assert.ok(haversineKm(state.residences[0].coords, nearP1OutsideEtxe) > 1.5);
  assert.ok(haversineKm(p1, nearP1OutsideEtxe) <= 1.5);
  const blockedField = startProject(state, "field", nearP1OutsideEtxe);
  assert.equal(blockedField.ok, false);
});

test("builders complete chained road stages strictly in order without player intervention", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 80;
  state.stores.food = 200;
  const builder = state.people.find((person) => person.id === "p3");
  setOccupation(state, builder.id, "Builder");
  const rememberedOccupation = builder.lastNonBuilderOccupation;

  // Stage 1 and Stage 2 both sit within 1.5 km of etxe-1 so only dependency ordering blocks Stage 2
  const p1 = [43.2681, -1.9618];
  const p2 = [43.2721, -1.9618];
  const p3 = [43.2791, -1.9548]; // Outside 1.5 km of etxe-1; reachable once p2 road completes

  const s1 = startProject(state, "road", p1);
  const s2 = startProject(state, "road", p2);
  const s3 = startProject(state, "road", p3);
  assert.equal(s1.ok && s2.ok && s3.ok, true);
  assert.equal(s2.project.dependsOnProjectId, s1.project.id);
  assert.equal(s3.project.dependsOnProjectId, s2.project.id);

  // Set each stage to 2 workRequired so one builder takes 2 seasons per stage
  s1.project.workRequired = 2;
  s2.project.workRequired = 2;
  s3.project.workRequired = 2;

  advanceSeason(state); // Season 1: Stage 1 goes 1/2, Stage 2 & 3 stay at 0/2
  assert.equal(s1.project.progress, 1);
  assert.equal(s2.project.progress, 0);
  assert.equal(s3.project.progress, 0);

  advanceSeason(state); // Season 2: Stage 1 finishes into state.roads
  assert.equal(state.roads.length, 1);
  assert.equal(s2.project.progress, 0);
  assert.equal(builder.occupation, "Builder");

  advanceSeason(state); // Season 3: Builder automatically moves on to Stage 2 (1/2)
  assert.equal(s2.project.progress, 1);
  assert.equal(s3.project.progress, 0);

  advanceSeason(state); // Season 4: Stage 2 finishes
  assert.equal(state.roads.length, 2);

  advanceSeason(state); // Season 5: Builder automatically progresses remote Stage 3 (1/2)
  assert.equal(s3.project.progress, 1);

  advanceSeason(state); // Season 6: Stage 3 completes, all roads built, Builder returns to remembered role
  assert.equal(state.roads.length, 3);
  assert.equal(state.projects.length, 0);
  assert.equal(builder.occupation, rememberedOccupation);
});

test("multi-builder handoff, partner snap, and save/load preserve chained road dependencies", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1]; // Oiarbide Aranburu
  state.stores.wood = 80;
  state.stores.food = 150;

  // Plan 2-stage road heading from a built road near partner, then snapping onto partner center
  const pMid = [43.294, -1.870]; // ~1.13 km SW of Oiarbide center [43.2992, -1.858]
  state.roads.push({
    id: "road-seed",
    from: [...state.residences[0].coords],
    to: [43.290, -1.882], // ~1.07 km SW of pMid
    lengthKm: 8.1
  });
  const stageA = startProject(state, "road", pMid);
  assert.equal(stageA.ok, true, stageA.message);

  // Near partner center (within 1.5 km of pMid and 0.6 km of partner.center): snaps onto partner.center
  const nearPartner = [partner.center[0] - 0.002, partner.center[1] - 0.002];
  const stageB = startProject(state, "road", nearPartner);
  assert.equal(stageB.ok, true, stageB.message);
  assert.deepEqual(stageB.project.coords, partner.center);
  assert.equal(stageB.project.dependsOnProjectId, stageA.project.id);

  // Save/load preserves dependsOnProjectId cleanly
  const parsed = parseAndValidateSave(serializeSave(state));
  assert.equal(parsed.ok, true);
  const reloadedB = parsed.state.projects.find((entry) => entry.id === stageB.project.id);
  assert.equal(reloadedB.dependsOnProjectId, stageA.project.id);

  // 2 Builders: stageA has 1 work left, so in ONE season Builder 1 completes stageA and Builder 2 advances stageB!
  const workers = parsed.state.people.filter((person) => person.alive && person.age >= 12);
  setOccupation(parsed.state, workers[0].id, "Builder");
  setOccupation(parsed.state, workers[1].id, "Builder");
  const reloadedA = parsed.state.projects.find((entry) => entry.id === stageA.project.id);
  reloadedA.workRequired = 1;
  reloadedB.workRequired = 1;

  advanceSeason(parsed.state);
  assert.equal(parsed.state.projects.length, 0);
  assert.equal(areStartingEtxeakConnectedByRoad(parsed.state, partner), true);
});

test("explicit two-step road placement supports etxe, road endpoint, and road interior starts while rejecting free ground", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // [43.2641, -1.9748]
  state.stores.wood = 60;

  // Reject unconnected free-ground start without spending wood
  const freeGroundStart = resolveRoadStart(state, [43.271, -1.969]);
  assert.equal(freeGroundStart.ok, false);
  const failedFreeStart = startRoadProject(state, [43.271, -1.969], [43.272, -1.968]);
  assert.equal(failedFreeStart.ok, false);
  assert.equal(state.stores.wood, 60);

  // Valid start from etxe, invalid far endpoint -> spends 0 wood
  const tooFarEnd = startRoadProject(state, state.residences[0].coords, [43.29, -1.95]);
  assert.equal(tooFarEnd.ok, false);
  assert.equal(state.stores.wood, 60);

  // Valid start from etxe -> creates road-1
  const fromEtxe = startRoadProject(state, state.residences[0].coords, [43.272, -1.9748]);
  assert.equal(fromEtxe.ok, true, fromEtxe.message);
  assert.equal(state.stores.wood, 46);
  fromEtxe.project.workRequired = 1;
  setOccupation(state, "p3", "Builder");
  advanceSeason(state);
  assert.equal(state.roads.length, 1);

  // Valid start from road endpoint
  const fromEndpoint = startRoadProject(state, [43.272, -1.9748], [43.279, -1.9748]);
  assert.equal(fromEndpoint.ok, true, fromEndpoint.message);

  // Valid start from road interior (T-junction midpoint along road-1)
  const midpoint = [43.268, -1.9748];
  const interiorStart = resolveRoadStart(state, midpoint);
  assert.equal(interiorStart.ok, true);
  assert.equal(interiorStart.kind, "road-junction");

  const branchTarget = [43.268, -1.964];
  const fromInterior = startRoadProject(state, midpoint, branchTarget);
  assert.equal(fromInterior.ok, true, fromInterior.message);
  fromEndpoint.project.workRequired = 1;
  fromInterior.project.workRequired = 1;
  setOccupation(state, "p3", "Builder");
  setOccupation(state, "p4", "Builder");
  advanceSeason(state);
  advanceSeason(state);

  assert.equal(state.roads.length, 3);
  assert.equal(
    isResidenceConnectedToCoords(state, state.residences[0], branchTarget, 0.2),
    true,
    "T-junction branch from road interior must connect cleanly to the starting etxe"
  );
});

