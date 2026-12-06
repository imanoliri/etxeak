import test from "node:test";
import assert from "node:assert/strict";

import {
  PORT_SITES,
  evaluateAllMineralDeposits,
  evaluateBuildSite,
  getActiveMineralDeposits,
  getGeographyAt,
  haversineKm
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

test("starting families see active mineral deposits as out of range unless sited at an iron-country opening", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario);
    const evaluations = evaluateAllMineralDeposits(state);
    assert.equal(evaluations.length, 8);
    for (const entry of evaluations) {
      assert.match(entry.deposit.name, /mining district$/i);
      const expectedEligible =
        scenario.id === "aizpea-goierri" && entry.deposit.id === "aizpea-mining-district";
      assert.equal(entry.eligible, expectedEligible);
      if (expectedEligible) {
        assert.match(entry.reason, /eligible mine site/i);
      } else {
        assert.match(entry.reason, /no etxe within 1\.5 km/i);
      }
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

test("every starting field, pasture, and forest asset sits on valid land for its type", () => {
  for (const scenario of STARTING_SCENARIOS) {
    for (const asset of scenario.assets) {
      if (!["field", "pasture", "forest"].includes(asset.type)) continue;
      const result = evaluateBuildSite(asset.type, asset.coords);
      assert.equal(result.valid, true, `${scenario.id} ${asset.name} (${asset.type}) invalid: ${result.reason}`);
    }
  }
});

test("field, pasture, and forest suitability zones are distinct and non-overlapping per valley", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const [clat, clon] = scenario.center;
    let fieldCount = 0;
    let pastureCount = 0;
    let forestCount = 0;

    for (let dlat = -0.012; dlat <= 0.012; dlat += 0.002) {
      for (let dlon = -0.015; dlon <= 0.015; dlon += 0.0025) {
        const coords = [clat + dlat, clon + dlon];
        const f = evaluateBuildSite("field", coords).valid;
        const p = evaluateBuildSite("pasture", coords).valid;
        const w = evaluateBuildSite("forest", coords).valid;

        assert.equal(f && p, false, `Field and pasture overlap at ${coords}`);
        assert.equal(f && w, false, `Field and forest overlap at ${coords}`);
        assert.equal(p && w, false, `Pasture and forest overlap at ${coords}`);

        if (f) fieldCount += 1;
        if (p) pastureCount += 1;
        if (w) forestCount += 1;
      }
    }

    assert.ok(fieldCount >= 5, `${scenario.id} should have field cells (${fieldCount})`);
    assert.ok(pastureCount >= 5, `${scenario.id} should have pasture cells (${pastureCount})`);
    assert.ok(forestCount >= 5, `${scenario.id} should have forest cells (${forestCount})`);
  }
});

test("full-map real DEM covers sea, every Basque valley/coastal region, road routes, port sites, and steep peaks", () => {
  // Open Bay of Biscay water is masked and unbuildable for inland/road types
  for (const seaCoords of [[43.45, -2.20], [43.42, -1.95]]) {
    const sea = getGeographyAt(seaCoords);
    assert.equal(sea.terrain, "water");
    for (const type of ["etxe", "road", "field", "pasture", "forest", "mine"]) {
      const verdict = evaluateBuildSite(type, seaCoords);
      assert.equal(verdict.valid, false, `${type} should be rejected on open sea ${seaCoords}`);
      assert.match(verdict.reason, /open sea|water/i);
    }
  }

  // Regions across the entire map outside the 4 starting valleys are buildable and grounded in real elevation
  const regionalPlaces = [
    { name: "Villabona (Oria)", coords: [43.188, -2.052] },
    { name: "Andoain (Oria)", coords: [43.219, -2.019] },
    { name: "Lasarte-Oria", coords: [43.268, -2.020] },
    { name: "Beasain (Goierri)", coords: [43.048, -2.203] },
    { name: "Azpeitia (Urola)", coords: [43.182, -2.265] },
    { name: "Zumaia (Coast)", coords: [43.298, -2.254] },
    { name: "Mutriku (Deba)", coords: [43.3075, -2.3827] },
    { name: "Hondarribia (Bidasoa)", coords: [43.3712, -1.7897] },
    { name: "Bera (Navarre)", coords: [43.282, -1.686] },
    { name: "Leitza (Navarre)", coords: [43.079, -1.915] },
    { name: "Saint-Jean-de-Luz (Labourd)", coords: [43.388, -1.665] }
  ];
  for (const place of regionalPlaces) {
    const road = evaluateBuildSite("road", place.coords);
    const etxe = evaluateBuildSite("etxe", place.coords);
    assert.equal(road.valid, true, `${place.name} road blocked: ${road.reason}`);
    assert.equal(etxe.valid, true, `${place.name} etxe blocked: ${etxe.reason}`);
    assert.notEqual(road.geography.terrain, "water");
  }

  const checkWalkablePolyline = (label, waypoints) => {
    for (let i = 0; i < waypoints.length - 1; i += 1) {
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const distKm = haversineKm(a, b);
      const steps = Math.max(1, Math.ceil(distKm / 1.4));
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const coords = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        const verdict = evaluateBuildSite("road", coords);
        assert.equal(
          verdict.valid,
          true,
          `${label} hop ${i}.${step} (${coords}) blocked: ${verdict.reason} (slope ${verdict.geography.slopePercent}%)`
        );
      }
    }
  };

  // Tolosa (Zubia) -> Orio (sea) along real Oria valley
  checkWalkablePolyline("Tolosa -> Orio", [
    [43.1348, -2.078],
    [43.188, -2.052],
    [43.219, -2.019],
    [43.268, -2.020],
    [43.271, -2.051],
    [43.276, -2.090],
    [43.284, -2.132]
  ]);

  // Tolosa -> Hernani (Irizar) -> San Sebastián
  checkWalkablePolyline("Tolosa -> Hernani -> San Sebastián", [
    [43.1348, -2.078],
    [43.188, -2.052],
    [43.219, -2.019],
    [43.247, -1.993],
    [43.2641, -1.9748],
    [43.292, -1.956],
    [43.310, -1.968],
    [43.3238, -1.9922]
  ]);

  // Hernani -> Oiartzun -> Hondarribia
  checkWalkablePolyline("Hernani -> Oiartzun -> Hondarribia", [
    [43.2641, -1.9748],
    [43.292, -1.956],
    [43.314, -1.902],
    [43.2992, -1.858],
    [43.338, -1.815],
    [43.3712, -1.7897]
  ]);

  // Orio -> Getaria -> Mutriku along western coast
  checkWalkablePolyline("Orio -> Getaria -> Mutriku", [
    [43.284, -2.132],
    [43.286, -2.170],
    [43.3046, -2.2016],
    [43.298, -2.254],
    [43.288, -2.310],
    [43.296, -2.354],
    [43.3075, -2.3827]
  ]);

  // Every predefined open-sea port site must sit on low coastal ground buildable for both roads and etxeak
  for (const site of PORT_SITES) {
    const roadSite = evaluateBuildSite("road", site.center);
    const etxeSite = evaluateBuildSite("etxe", site.center);
    assert.equal(roadSite.valid, true, `${site.name} should allow road arrival`);
    assert.equal(etxeSite.valid, true, `${site.name} should allow coastal etxe`);
    assert.ok(roadSite.geography.elevationM < 120, `${site.name} elevation too high: ${roadSite.geography.elevationM}`);
  }

  // Real steep mountain flanks remain impassable for roads
  assert.equal(evaluateBuildSite("road", [43.1602, -2.1496]).valid, false); // Ernio
  assert.equal(evaluateBuildSite("road", [43.285, -1.78]).valid, false); // Aiako Harria flank
  assert.equal(evaluateBuildSite("road", [43.027, -2.085]).valid, false); // Txindoki face
});
