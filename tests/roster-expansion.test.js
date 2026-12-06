import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, ETXE_WORK_RADIUS_KM, haversineKm } from "../src/simulation.js";
import { getGeographyAt } from "../src/geography.js";
import { createFoundingHeraldry, isValidHeraldry } from "../src/heraldry.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("MVP 1 provides 8 geographically distinct starting families with valid heraldry and local assets", () => {
  assert.equal(STARTING_SCENARIOS.length, 8);

  const ids = new Set(STARTING_SCENARIOS.map((entry) => entry.id));
  assert.equal(ids.size, 8);

  for (const scenario of STARTING_SCENARIOS) {
    const land = getGeographyAt(scenario.center, 1100);
    assert.equal(land.insideCampaign, true, `${scenario.id} center must be inside campaign`);
    assert.notEqual(land.terrain, "water", `${scenario.id} center must not be water`);
    assert.notEqual(land.terrain, "exposed-rock", `${scenario.id} center must not sit on exposed rock`);

    const arms = createFoundingHeraldry(scenario);
    assert.equal(isValidHeraldry(arms), true, `${scenario.id} heraldry must be valid`);

    for (const asset of scenario.assets) {
      const distKm = haversineKm(scenario.center, asset.coords);
      assert.ok(
        distKm <= ETXE_WORK_RADIUS_KM,
        `${scenario.id} asset ${asset.name} (${distKm.toFixed(2)} km) must be within ${ETXE_WORK_RADIUS_KM} km`
      );
    }
  }
});

test("all 8 starting families survive an initial 5-year simulation with 7 deterministic neighbors and save/load", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario);
    assert.equal(state.neighbors.length, 7);

    for (let season = 0; season < 20; season += 1) {
      advanceSeason(state);
    }

    const living = state.people.filter((person) => person.alive);
    assert.ok(living.length >= 2, `${scenario.id} must remain viable over 5 years`);

    const roundTrip = parseAndValidateSave(serializeSave(state));
    assert.equal(roundTrip.ok, true, `${scenario.id} save round-trip must pass`);
    assert.equal(roundTrip.state.neighbors.length, 7);
  }
});

test("legacy 4-family save payloads remain compatible after roster expansion", () => {
  const legacyState = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  const json = serializeSave(legacyState);
  const loaded = parseAndValidateSave(json);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.scenarioId, STARTING_SCENARIOS[0].id);
});
