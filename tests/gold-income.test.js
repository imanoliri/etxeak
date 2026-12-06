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
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { buildResourceBreakdown } from "../src/resource-view.js";
import { removeRoad } from "../src/demolition.js";
import { getConnectedForeignFoundingEtxeak } from "../src/roads.js";

test("completed ports award 1 gold per year at winter rollover, stacking across ports and ignoring unfinished ports", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  assert.equal(state.stores.gold, 0);

  // Year 1259 with no ports (and pre-1260 gate) -> 0 gold
  state.date.year = 1259;
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.year, 1260);
  assert.equal(state.stores.gold, 0);

  // Unfinished port project in Era 3 (1260+) -> still 0 gold at rollover
  state.stores.wood = 40;
  state.stores.stone = 40;
  state.residences[0].coords = [...PORT_SITES[0].center];
  const proj = startProject(state, "port", PORT_SITES[0].center);
  assert.equal(proj.ok, true);
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.year, 1261);
  assert.equal(state.stores.gold, 0);

  // Complete port 1 -> pays +1 gold at 1261 winter rollover
  setOccupation(state, "p3", "Builder");
  proj.project.workRequired = 1;
  advanceSeason(state, { advanceNeighbors: false }); // Spring 1261 completes port 1
  assert.equal(state.assets.filter((a) => a.type === "port").length, 1);

  for (let i = 0; i < 3; i += 1) advanceSeason(state, { advanceNeighbors: false }); // Summer, Autumn, Winter 1261
  assert.equal(state.date.year, 1262);
  assert.equal(state.stores.gold, 1);
  assert.equal(state.annualIncome.lastYearBreakdown.ports, 1);

  // Add second completed port -> pays +2 gold at 1262 winter rollover (total 3)
  state.assets.push({
    id: "a-port-2",
    type: "port",
    name: "Getaria Port",
    coords: PORT_SITES[1].center,
    residenceId: "etxe-1",
    portSiteId: PORT_SITES[1].id,
    state: {}
  });
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.year, 1263);
  assert.equal(state.stores.gold, 3);
  assert.equal(state.annualIncome.lastYearBreakdown.ports, 2);

  // Resource breakdown surfaces gold balance, completed ports, and annual payout
  const breakdown = buildResourceBreakdown(state, "gold");
  assert.equal(breakdown.title, "Gold");
  assert.equal(breakdown.sites.length, 2);
  assert.equal(breakdown.metrics[0].value, "3");
});

test("annual gold payout gates before 1260, does not double-pay across save/load around rollover, and upgrades legacy saves", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: PORT_SITES[0].center,
    residenceId: "etxe-1",
    portSiteId: PORT_SITES[0].id,
    state: {}
  });

  // Pre-1260 rollover yields 0 gold even with a completed port
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.stores.gold, 0);

  // Advance Spring, Summer, Autumn -> Winter 1260
  state.date.year = 1260;
  for (let i = 0; i < 3; i += 1) advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.seasonIndex, 3);
  // Advance Winter -> pays 1260 rollover -> Spring 1261
  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.date.year, 1261);
  assert.equal(state.stores.gold, 1);

  const savedJson = serializeSave(state);
  const reloaded = parseAndValidateSave(savedJson);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.state.stores.gold, 1);
  assert.equal(reloaded.state.annualIncome.lastPaidYear, 1260);

  // Re-invoking payout for 1260 must NOT pay twice
  assert.equal(resolveAnnualGoldIncome(reloaded.state, [], 1260), 0);
  assert.equal(reloaded.state.stores.gold, 1);

  // Legacy save missing stores.gold and annualIncome loads cleanly with gold: 0
  const legacyObj = JSON.parse(savedJson);
  delete legacyObj.state.stores.gold;
  delete legacyObj.state.annualIncome;
  const legacyLoaded = parseAndValidateSave(JSON.stringify(legacyObj));
  assert.equal(legacyLoaded.ok, true);
  assert.equal(legacyLoaded.state.stores.gold, 0);
});

test("road links to foreign founding etxeak award 1 gold per year, stack with ports, exclude later/incomplete roads, and stop on road removal", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // [43.2641, -1.9748]
  const partner1 = JSON.parse(JSON.stringify(STARTING_SCENARIOS[1])); // Oiarbide
  const partner2 = JSON.parse(JSON.stringify(STARTING_SCENARIOS[2])); // Aldaz
  // Add a later-founded second etxe to partner1 that should NOT grant an extra payout
  partner1.residences = [
    { id: "p-etxe-1", name: "Oiarbide Aranburu", coords: [...partner1.center], opened: true },
    { id: "p-etxe-2", name: "Oiarbide New", coords: [43.306, -1.852], opened: true }
  ];
  const customScenarios = [STARTING_SCENARIOS[0], partner1, partner2];

  // Incomplete road project to partner1 does NOT count
  state.projects.push({
    id: "project-road-inc",
    type: "road",
    name: "Build road",
    fromCoords: [...state.residences[0].coords],
    coords: [...partner1.center],
    progress: 1,
    workRequired: 3
  });
  assert.equal(getConnectedForeignFoundingEtxeak(state, customScenarios).length, 0);

  // Connect player etxe-1 to partner1 founding etxe via two routes (duplicate paths must still count once!)
  state.roads.push(
    { id: "road-a1", from: [...state.residences[0].coords], to: [43.282, -1.915], lengthKm: 5 },
    { id: "road-a2", from: [43.282, -1.915], to: [...partner1.center], lengthKm: 5 },
    { id: "road-dup", from: [...state.residences[0].coords], to: [...partner1.center], lengthKm: 10 },
    // Connect only to partner1's later-founded etxe-2 -> excluded if founding etxe disconnected, already counted at most once
    { id: "road-later", from: [...state.residences[0].coords], to: [43.306, -1.852], lengthKm: 10 }
  );
  // Also add a completed port to test stacking (#64 + #68)
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: PORT_SITES[0].center,
    residenceId: "etxe-1",
    portSiteId: PORT_SITES[0].id,
    state: {}
  });

  const linked1 = getConnectedForeignFoundingEtxeak(state, customScenarios);
  assert.equal(linked1.length, 1);
  assert.equal(linked1[0].id, partner1.id);

  // Advance 1 full year in Era 3 (1260 rollover): +1 port + 1 foreign founding link = +2 gold
  state.date.year = 1260;
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false, scenarios: customScenarios });
  assert.equal(state.stores.gold, 2);
  assert.equal(state.annualIncome.lastYearBreakdown.ports, 1);
  assert.equal(state.annualIncome.lastYearBreakdown.roadLinks, 1);
  assert.deepEqual(state.annualIncome.lastYearBreakdown.roadLinkedFamilies, [partner1.familyName]);

  // Connect second foreign founding etxe from a second player etxe -> 2 links + 1 port = +3 gold at 1261 rollover
  state.residences.push({
    id: "etxe-2",
    name: "Irizar Branch",
    coords: [43.22, -1.92],
    opened: true,
    headPersonIds: [],
    capacity: 8
  });
  state.roads.push({ id: "road-p2", from: [43.22, -1.92], to: [...partner2.center], lengthKm: 7 });
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false, scenarios: customScenarios });
  assert.equal(state.stores.gold, 5);
  assert.equal(state.annualIncome.lastYearBreakdown.roadLinks, 2);

  // Sever road to partner2 using #66 removeRoad -> next year pays only 1 port + 1 remaining link = +2 gold
  assert.equal(removeRoad(state, "road-p2", customScenarios).ok, true);
  assert.equal(getConnectedForeignFoundingEtxeak(state, customScenarios).length, 1);
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false, scenarios: customScenarios });
  assert.equal(state.stores.gold, 7);
  assert.equal(state.annualIncome.lastYearBreakdown.roadLinks, 1);

  // Double-pay guard still holds across save/load
  const saved = parseAndValidateSave(serializeSave(state));
  assert.equal(saved.ok, true);
  assert.equal(resolveAnnualGoldIncome(saved.state, [], 1262, { scenarios: customScenarios }), 0);
  assert.equal(saved.state.stores.gold, 7);
});
