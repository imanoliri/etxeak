import test from "node:test";
import assert from "node:assert/strict";

import {
  evaluateAllMineralDeposits,
  evaluateBuildSite,
  getActiveMineralDeposits,
  getGeographyAt
} from "../src/geography.js";
import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame, startProject } from "../src/simulation.js";

test("campaign geography resolves the same coordinate deterministically", () => {
  const coords = [43.2641, -1.9748];
  assert.deepEqual(getGeographyAt(coords), getGeographyAt(coords));
});

test("campaign geography exposes terrain, elevation, slope, and drainage", () => {
  const land = getGeographyAt([43.2641, -1.9748]);
  assert.equal(land.insideCampaign, true);
  assert.equal(typeof land.terrain, "string");
  assert.equal(Number.isFinite(land.elevationM), true);
  assert.equal(Number.isFinite(land.slopePercent), true);
  assert.ok(["wet", "drained"].includes(land.drainage));
});

test("a mine requires an explicit mineral deposit", () => {
  const deposit = evaluateBuildSite("mine", [43.2788083, -1.8077961]);
  const ordinaryLand = evaluateBuildSite("mine", [43.2641, -1.9748]);
  assert.equal(deposit.valid, true);
  assert.ok(deposit.geography.mineralDeposit);
  assert.equal(ordinaryLand.valid, false);
  assert.match(ordinaryLand.reason, /mineral deposit/i);
});

test("field and dwelling rules return explainable suitability", () => {
  const field = evaluateBuildSite("field", [43.265, -1.973]);
  const dwellingOnDeposit = evaluateBuildSite("etxe", [43.2788083, -1.8077961]);
  assert.equal(field.valid, true);
  assert.match(field.reason, /suitable/i);
  assert.equal(dwellingOnDeposit.valid, false);
  assert.match(dwellingOnDeposit.reason, /dwelling/i);
});

test("historical deposits are enabled only during their evidenced campaign period", () => {
  const coords = [43.2788083, -1.8077961];
  assert.equal(evaluateBuildSite("mine", coords, 1100).valid, true);
  assert.equal(evaluateBuildSite("mine", coords, 1700).valid, false);
});

test("coordinates outside the campaign are rejected explicitly", () => {
  const result = evaluateBuildSite("field", [42.5, -2.8]);
  assert.equal(result.valid, false);
  assert.match(result.reason, /outside the campaign/i);
});

test("starting families see active mineral deposits as out of range with plain explanations", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario);
    const evaluations = evaluateAllMineralDeposits(state);
    assert.equal(evaluations.length, 2);
    for (const entry of evaluations) {
      assert.equal(entry.eligible, false);
      assert.match(entry.reason, /no etxe within 1\.5 km/i);
    }
  }
});

test("an etxe within 1.5 km of a deposit marks it eligible consistently with startProject", () => {
  const state = createGame(STARTING_SCENARIOS[1]);
  state.stores.wood = 20;
  state.stores.stone = 20;
  state.residences.push({
    id: "etxe-2",
    name: "Oiarbide East",
    coords: [43.279, -1.81],
    foundedYear: 1100,
    opened: true,
    openedYear: 1100,
    headPersonIds: [],
    capacity: 8
  });

  const evaluations = evaluateAllMineralDeposits(state);
  const arditurri = evaluations.find((e) => e.deposit.id === "arditurri-mining-district");
  assert.equal(arditurri.eligible, true);
  assert.match(arditurri.reason, /eligible mine site/i);

  const started = startProject(state, "mine", arditurri.deposit.center);
  assert.equal(started.ok, true);

  assert.equal(getActiveMineralDeposits(1700).length, 0);
});
