import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import { getLivingLivestock } from "../src/livestock.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import {
  FIND_TYPES,
  FINDS_PER_TYPE,
  collectResourceFind,
  evaluateFindReach,
  evaluateResourceFinds,
  generateInitialFinds,
  scoreFindTerrain
} from "../src/finds.js";

test("generateInitialFinds is deterministic, covers all four find types, and never mutates simulation rngState", () => {
  const baselineA = createGame(STARTING_SCENARIOS[0]);
  const baselineB = createGame(STARTING_SCENARIOS[0]);

  assert.equal(baselineA.rngState, STARTING_SCENARIOS[0].seed >>> 0);
  assert.deepEqual(baselineA.finds, baselineB.finds);
  assert.equal(FINDS_PER_TYPE, 7);

  const finds = baselineA.finds;
  assert.equal(finds.length, FINDS_PER_TYPE * Object.keys(FIND_TYPES).length);
  assert.equal(finds.length, 28);
  for (const type of Object.keys(FIND_TYPES)) {
    const ofType = finds.filter((entry) => entry.type === type);
    assert.equal(ofType.length, FINDS_PER_TYPE, `Expected ${FINDS_PER_TYPE} finds of type ${type}`);
    ofType.forEach((entry) => {
      assert.equal(entry.collected, false);
      assert.equal(entry.resource, FIND_TYPES[type].resource);
      assert.equal(entry.amount, FIND_TYPES[type].amount);
      assert.ok(entry.terrain !== "water" && entry.terrain !== "outside");
    });
  }

  assert.deepEqual(generateInitialFinds(STARTING_SCENARIOS[0]), baselineA.finds);
});

test("scoreFindTerrain strongly prefers matching terrain while allowing believable exceptions", () => {
  assert.ok(
    scoreFindTerrain("fish-shoal", { insideCampaign: true, terrain: "valley", drainage: "wet", elevationM: 40 }) >
      scoreFindTerrain("fish-shoal", { insideCampaign: true, terrain: "hillside", drainage: "drained", elevationM: 150 })
  );
  assert.ok(
    scoreFindTerrain("fallen-timber", { insideCampaign: true, terrain: "hillside", soil: "woodland", forestZone: { id: "f1" } }) >
      scoreFindTerrain("fallen-timber", { insideCampaign: true, terrain: "valley", soil: "meadow" })
  );
  assert.ok(
    scoreFindTerrain("stone-pocket", { insideCampaign: true, terrain: "exposed-rock", soil: "rocky", slopePercent: 25 }) >
      scoreFindTerrain("stone-pocket", { insideCampaign: true, terrain: "valley", soil: "alluvial", slopePercent: 4 })
  );
  assert.ok(
    scoreFindTerrain("wild-herd", { insideCampaign: true, terrain: "hillside", soil: "meadow", pastureZone: { id: "p1" } }) >
      scoreFindTerrain("wild-herd", { insideCampaign: true, terrain: "valley", soil: "woodland" })
  );
});

test("finds reject out-of-reach collection, award finite one-time hauls within etxe reach, and sync explicit livestock", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const evaluations = evaluateResourceFinds(state);
  const farFind = evaluations.find((entry) => !entry.reachable)?.find;
  assert.ok(farFind, "Expected starting finds outside initial 1.5 km reach to reward expansion");

  const storesBefore = { ...state.stores };
  const blocked = collectResourceFind(state, farFind.id);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /out of reach/i);
  assert.deepEqual(state.stores, storesBefore);
  assert.equal(farFind.collected, false);

  // Move a newly opened etxe near the wild-herd find and collect it once
  const wildHerd = state.finds.find((entry) => entry.type === "wild-herd");
  state.residences.push({
    id: "etxe-2",
    name: "Hill Outpost",
    coords: [...wildHerd.coords],
    foundedYear: 1102,
    opened: true,
    openedYear: 1102,
    headPersonIds: [],
    capacity: 8
  });

  const inReach = evaluateFindReach(state, wildHerd);
  assert.equal(inReach.reachable, true);

  const livestockBefore = state.stores.livestock;
  const livestockCountBefore = getLivingLivestock(state).length;
  const firstCollect = collectResourceFind(state, wildHerd.id);
  assert.equal(firstCollect.ok, true);
  assert.equal(wildHerd.collected, true);
  assert.equal(state.stores.livestock, livestockBefore + wildHerd.amount);
  assert.equal(getLivingLivestock(state).length, livestockCountBefore + wildHerd.amount);

  // Second attempt must fail cleanly without double-awarding
  const secondCollect = collectResourceFind(state, wildHerd.id);
  assert.equal(secondCollect.ok, false);
  assert.equal(state.stores.livestock, livestockBefore + wildHerd.amount);

  // Unopened etxe does NOT grant collection reach
  const timber = state.finds.find((entry) => entry.type === "fallen-timber");
  state.residences.push({
    id: "etxe-unopened",
    name: "Closed Shell",
    coords: [...timber.coords],
    foundedYear: 1103,
    opened: false,
    openedYear: null,
    headPersonIds: [],
    capacity: 8
  });
  const closedBlocked = collectResourceFind(state, timber.id);
  assert.equal(closedBlocked.ok, false);
});

test("save export and load preserve collected/uncollected finds and default legacy saves cleanly", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const stoneFind = state.finds.find((entry) => entry.type === "stone-pocket");
  state.residences.push({
    id: "etxe-stone",
    name: "Ridge Etxe",
    coords: [...stoneFind.coords],
    foundedYear: 1101,
    opened: true,
    openedYear: 1101,
    headPersonIds: [],
    capacity: 8
  });
  const stoneBefore = state.stores.stone;
  assert.equal(collectResourceFind(state, stoneFind.id).ok, true);
  assert.equal(state.stores.stone, stoneBefore + stoneFind.amount);

  const payload = exportSavePayload(state);
  const loaded = parseAndValidateSave(payload);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state.finds, state.finds);

  const reloadedSecond = collectResourceFind(loaded.state, stoneFind.id);
  assert.equal(reloadedSecond.ok, false);

  // Legacy save without finds array upgrades cleanly to []
  delete payload.state.finds;
  const legacyLoaded = parseAndValidateSave(payload);
  assert.equal(legacyLoaded.ok, true);
  assert.deepEqual(legacyLoaded.state.finds, []);
});
