import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { PORT_SITES } from "../src/geography.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { HIRI_CAPACITY, HIRI_HOUSEHOLD_CAP, HIRI_RADIUS_KM, toggleHiriPolicy } from "../src/settlements.js";
import {
  buildShip,
  canLaunchExpedition,
  continueAfterVictory,
  launchExpedition
} from "../src/maritime.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

function setupCharteredPortInEra4() {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.date.year = 1350;
  state.stores = {
    ...state.stores,
    food: 400,
    wood: 150,
    stone: 80,
    iron: 60,
    tools: 20,
    gold: 150,
    renown: 0
  };
  state.residences.push({
    id: "hiri-port",
    tier: "hiri",
    name: "Donostia Hiri",
    coords: [...PORT_SITES[0].center],
    foundedYear: 1350,
    opened: true,
    openedYear: 1350,
    headPersonIds: [],
    capacity: HIRI_CAPACITY,
    householdCap: HIRI_HOUSEHOLD_CAP,
    influenceRadiusKm: HIRI_RADIUS_KM,
    policies: []
  });
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: [...PORT_SITES[0].center],
    residenceId: "hiri-port",
    portSiteId: PORT_SITES[0].id,
    state: {}
  });
  return state;
}

test("Era 4 shipyards require 1350+ and a Chartered Port (Hiri + Port Charter)", () => {
  const preEra4 = setupCharteredPortInEra4();
  preEra4.date.year = 1349;
  const locked = buildShip(preEra4, "txalupa");
  assert.equal(locked.ok, false);
  assert.match(locked.message, /Era 4/i);

  const state = setupCharteredPortInEra4();
  const unchartered = buildShip(state, "txalupa");
  assert.equal(unchartered.ok, false);
  assert.match(unchartered.message, /Chartered Port/i);

  assert.equal(toggleHiriPolicy(state, "hiri-port", "port-charter").enabled, true);
  const built = buildShip(state, "txalupa");
  assert.equal(built.ok, true);
  assert.equal(built.ship.classId, "txalupa");
});

test("Coastal Whaling -> Iceland -> Americas triggers Victory + Keep Playing unlocking Terra Nova & Circumnavigation", () => {
  const state = setupCharteredPortInEra4();
  toggleHiriPolicy(state, "hiri-port", "port-charter");
  // Ensure ample living working-age adults to crew a Galeón across 2 years of aging
  while (state.people.filter((p) => p.alive && p.age >= 12).length < 8) {
    state.people.push({
      id: `crew-${state.counters.person++}`,
      givenName: "Iker",
      surname: "Arana",
      sex: "M",
      age: 22,
      alive: true,
      residenceId: "hiri-port",
      occupation: "Fisher",
      role: "member"
    });
  }

  const tx = buildShip(state, "txalupa").ship;
  const nao = buildShip(state, "nao").ship;
  const galeon = buildShip(state, "galeon").ship;

  // Hard gate: Terra Nova & Circumnavigation blocked before Americas Victory
  assert.equal(canLaunchExpedition(state, "terra-nova", nao.id).ok, false);
  assert.equal(canLaunchExpedition(state, "circumnavigation", galeon.id).ok, false);

  // Coastal Whaling (2 seasons) with Txalupa
  assert.equal(launchExpedition(state, "coastal-whaling", tx.id).ok, true);
  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.maritime.expeditions.length, 1);
  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.maritime.completedByRoute["coastal-whaling"], 1);
  assert.equal(state.stores.renown, 3);

  // Voyage to the Americas (6 seasons) with Nao
  assert.equal(launchExpedition(state, "americas", nao.id).ok, true);
  let lastSummary = null;
  for (let i = 0; i < 6; i += 1) {
    lastSummary = advanceSeason(state, { advanceNeighbors: false });
  }
  assert.equal(lastSummary.victoryTriggered, true);
  assert.equal(state.maritime.victoryAchieved, true);
  assert.equal(state.maritime.keepPlaying, false);
  assert.equal(state.stores.renown, 28);

  // Keep Playing unlocks Terra Nova and Circumnavigation
  continueAfterVictory(state);
  assert.equal(state.maritime.keepPlaying, true);
  assert.equal(canLaunchExpedition(state, "terra-nova", nao.id).ok, true);
  assert.equal(canLaunchExpedition(state, "circumnavigation", galeon.id).ok, true);

  // Save/load preserves ships, completed routes, victoryAchieved & renown deterministically
  const saved = parseAndValidateSave(serializeSave(state));
  assert.equal(saved.ok, true);
  assert.equal(saved.state.maritime.victoryAchieved, true);
  assert.equal(saved.state.maritime.ships.length, 3);
  assert.equal(saved.state.stores.renown, 28);
});
