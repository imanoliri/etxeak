import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { PORT_SITES } from "../src/geography.js";
import {
  advanceSeason,
  createGame,
  resolveAnnualGoldIncome,
  setOccupation,
  startProject
} from "../src/simulation.js";
import {
  HIRI_CAPACITY,
  HIRI_HOUSEHOLD_CAP,
  HIRI_RADIUS_KM,
  getHiriSummary,
  isPortChartered,
  relocateAdultToHiri,
  toggleHiriPolicy
} from "../src/settlements.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("Era 3 Hiri chartering gates until 1260+ and establishes 5.5 km dispatch with up to 16 urban households", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 60;
  state.stores.stone = 60;

  const locked = startProject(state, "hiri", state.residences[0].coords);
  assert.equal(locked.ok, false);
  assert.match(locked.message, /Era 3/i);

  state.date.year = 1260;
  const started = startProject(state, "hiri", state.residences[0].coords);
  assert.equal(started.ok, true);
  started.project.workRequired = 1;
  setOccupation(state, "p3", "Builder");

  advanceSeason(state, { advanceNeighbors: false });
  const hiri = state.residences.find((r) => r.tier === "hiri");
  assert.ok(hiri, "Hiri residence should be created on completion");
  assert.equal(hiri.householdCap, HIRI_HOUSEHOLD_CAP);
  assert.equal(hiri.capacity, HIRI_CAPACITY);
  assert.equal(hiri.influenceRadiusKm, HIRI_RADIUS_KM);
});

test("Hiri policies, Clerks, Merchants, Chartered Ports, Ironworks Ordinance, and surplus migration work end to end", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.date.year = 1260;
  state.stores.wood = 40;
  state.stores.iron = 10;
  state.stores.tools = 0;
  state.stores.food = 120;

  const hiri = {
    id: "hiri-2",
    tier: "hiri",
    name: "Donostia Hiri",
    coords: [...PORT_SITES[0].center],
    foundedYear: 1260,
    opened: true,
    openedYear: 1260,
    headPersonIds: [],
    capacity: HIRI_CAPACITY,
    householdCap: HIRI_HOUSEHOLD_CAP,
    influenceRadiusKm: HIRI_RADIUS_KM,
    policies: []
  };
  state.residences.push(hiri);

  // Port and nearby smithy inside 5.5 km Hiri dispatch reach
  const portAsset = {
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: [...PORT_SITES[0].center],
    residenceId: hiri.id,
    portSiteId: PORT_SITES[0].id,
    state: {}
  };
  const smithyAsset = {
    id: "a-smithy-1",
    type: "smithy",
    name: "Donostia Burdinola",
    coords: [PORT_SITES[0].center[0] + 0.025, PORT_SITES[0].center[1]], // ~2.8 km (< 5.5 km, > 1.5 km)
    residenceId: hiri.id,
    state: {}
  };
  state.assets.push(portAsset, smithyAsset);

  assert.equal(isPortChartered(state, portAsset), false);

  // Move non-head workers into Hiri and assign Clerk, Merchant, Smith
  const moveP3 = relocateAdultToHiri(state, "p3", hiri.id);
  const moveP4 = relocateAdultToHiri(state, "p4", hiri.id);
  assert.equal(moveP3.ok, true);
  assert.equal(moveP4.ok, true);
  setOccupation(state, "p3", "Clerk");
  setOccupation(state, "p4", "Merchant");

  // Enact Port Charter, Market Fair, and Ironworks Ordinance
  assert.equal(toggleHiriPolicy(state, hiri.id, "port-charter").enabled, true);
  assert.equal(toggleHiriPolicy(state, hiri.id, "market-fair").enabled, true);
  assert.equal(toggleHiriPolicy(state, hiri.id, "ironworks-ordinance").enabled, true);
  assert.equal(isPortChartered(state, portAsset), true);

  // Add a Hiri Smith to test Ironworks Ordinance 2x craft + 5.5 km dispatch
  state.people.push({
    id: "p-smith",
    givenName: "Iker",
    surname: "Otegi",
    sex: "M",
    age: 24,
    alive: true,
    residenceId: hiri.id,
    occupation: "Smith",
    role: "member"
  });
  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.stores.tools, 2, "Ironworks Ordinance doubles smithy output inside Hiri 5.5 km reach");

  // Resolve 1260 annual gold:
  // Hiri (+3) + Clerk (+1) + Port (+1 base +1 chartered +1 merchant) + Market Fair (Merchant +2) - upkeep (5) = +4 gold
  const breakdownYear = 1261;
  const messages = [];
  const netGold = resolveAnnualGoldIncome(state, messages, breakdownYear);
  assert.equal(netGold, 4);
  assert.equal(state.annualIncome.lastYearBreakdown.charteredPorts, 1);
  assert.equal(state.annualIncome.lastYearBreakdown.clerks, 1);
  assert.equal(state.annualIncome.lastYearBreakdown.policyUpkeep, 5);

  // Surplus non-head adult at overstaffed rural etxe migrates cleanly to Hiri
  const beforeHiriPop = getHiriSummary(state, hiri).population;
  state.assets = state.assets.filter((a) => a.type === "port" || a.type === "smithy"); // remove rural farms/pastures
  state.people.push({
    id: "p-rural-idle",
    givenName: "Ander",
    surname: "Irizar",
    sex: "M",
    age: 20,
    alive: true,
    residenceId: "etxe-1",
    occupation: "Auto",
    role: "member",
    unemployedSeasons: 2
  });
  advanceSeason(state, { advanceNeighbors: false });
  const movedAdult = state.people.find((p) => p.id === "p-rural-idle");
  assert.equal(movedAdult.residenceId, hiri.id);
  assert.ok(getHiriSummary(state, hiri).population > beforeHiriPop);

  // Save/load preserves Hiri policies and tier cleanly
  const saved = parseAndValidateSave(serializeSave(state));
  assert.equal(saved.ok, true);
  const reloadedHiri = saved.state.residences.find((r) => r.id === hiri.id);
  assert.equal(reloadedHiri.tier, "hiri");
  assert.deepEqual(reloadedHiri.policies, ["port-charter", "market-fair", "ironworks-ordinance"]);
});
