import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { buildResourceBreakdown, getPeopleOccupancy } from "../src/resource-view.js";

test("getPeopleOccupancy reports living/capacity across opened etxeak", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  assert.deepEqual(getPeopleOccupancy(state), {
    living: 7,
    capacity: 8,
    label: "7/8"
  });

  // Unopened newly built etxe should not inflate occupied house capacity
  state.residences.push({
    id: "etxe-2",
    name: "Etxe 2",
    coords: [43.266, -1.972],
    opened: false,
    capacity: 8
  });
  assert.equal(getPeopleOccupancy(state).label, "7/8");

  // Once opened, capacity increases to 16
  state.residences[1].opened = true;
  assert.equal(getPeopleOccupancy(state).label, "7/16");
});

test("buildResourceBreakdown reports food metrics, fields, related etxeak, workers, and status", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const summary = advanceSeason(state);
  const food = buildResourceBreakdown(state, "food", summary);

  assert.equal(food.title, "Food");
  assert.equal(food.sites.length, 2);
  assert.equal(food.metrics[0].label, "In stores");
  assert.equal(food.metrics[0].value, String(state.stores.food));
  assert.equal(food.metrics[1].label, "Seed reserve");

  for (const site of food.sites) {
    assert.ok(site.relatedEtxeak.length >= 1);
    assert.equal(site.relatedEtxeak[0].name, "Irizar Etxezarreta");
    assert.ok(site.activeWorkers.length >= 1, `expected active farmer on ${site.asset.name}`);
    assert.match(site.statusLabel, /Sown/i);
  }

  // Flag missing seed cleanly
  food.sites[0].asset.state = {
    sown: false,
    tended: false,
    sowingFailed: true,
    sowingFailureReason: "no-seed"
  };
  const warned = buildResourceBreakdown(state, "food", summary);
  assert.equal(warned.sites[0].statusTone, "warn");
  assert.match(warned.sites[0].statusLabel, /no seed/i);
});

test("buildResourceBreakdown covers wood, stone, livestock, and etxeak cleanly", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const summary = advanceSeason(state);

  const wood = buildResourceBreakdown(state, "wood", summary);
  assert.equal(wood.sites.length, 1);
  assert.equal(wood.workers.length >= 1, true);

  const stone = buildResourceBreakdown(state, "stone", summary);
  assert.equal(stone.sites.length, 0);
  assert.equal(stone.metrics[1].value, "0");

  const livestock = buildResourceBreakdown(state, "livestock", summary);
  assert.equal(livestock.sites.length, 1);
  assert.equal(livestock.metrics.find((m) => m.label === "Breeding pair")?.value, "Yes");

  const etxeak = buildResourceBreakdown(state, "etxeak", summary);
  assert.equal(etxeak.etxeList.length, 1);
  assert.equal(etxeak.etxeList[0].population, 7);
  assert.equal(etxeak.etxeList[0].capacity, 8);
});
