import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, BUILD_TYPES, createGame, setOccupation, startProject } from "../src/simulation.js";
import { getTradeQuote, tradeWithFamily } from "../src/commerce.js";
import { areStartingEtxeakConnectedByRoad } from "../src/roads.js";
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
