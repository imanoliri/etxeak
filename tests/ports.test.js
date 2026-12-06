import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { PORT_SITES, evaluateAllPortSites, evaluateBuildSite, getPortSiteAt } from "../src/geography.js";
import { getTradeQuote, tradeWithFamily } from "../src/commerce.js";
import { advanceSeason, createGame, hasCompletedPort, setOccupation, startProject } from "../src/simulation.js";

test("ports can only be built at predefined open-sea sites, rejecting unlisted coast, river, and inland sites", () => {
  const sanSebastian = PORT_SITES.find((s) => s.id === "san-sebastian");
  const getaria = PORT_SITES.find((s) => s.id === "getaria");
  assert.ok(sanSebastian);
  assert.ok(getaria);

  assert.equal(evaluateBuildSite("port", sanSebastian.center).valid, true);
  assert.equal(evaluateBuildSite("port", getaria.center).valid, true);

  // Unlisted open-sea coastline (e.g. Zarautz beach between Orio and Getaria)
  const unlistedCoast = evaluateBuildSite("port", [43.289, -2.167]);
  assert.equal(unlistedCoast.valid, false);
  assert.match(unlistedCoast.reason, /predefined open-sea port site/i);

  // River / inland location (Hernani Urumea)
  const riverInland = evaluateBuildSite("port", [43.2641, -1.9748]);
  assert.equal(riverInland.valid, false);
  assert.match(riverInland.reason, /predefined open-sea port site/i);

  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 30;
  state.stores.stone = 30;
  // Ports require Era 2 (1200+); verify pre-1200 rejection then advance to 1200
  assert.equal(startProject(state, "port", sanSebastian.center).ok, false);
  state.date.year = 1200;
  const rejectedProject = startProject(state, "port", [43.2641, -1.9748]);
  assert.equal(rejectedProject.ok, false);
  assert.equal(state.stores.wood, 30);
});

test("building and completing a port at a predefined site prevents duplicate ports there", () => {
  const sanSebastian = PORT_SITES.find((s) => s.id === "san-sebastian");
  const state = createGame(STARTING_SCENARIOS[0]);
  state.date.year = 1200;
  state.stores.wood = 30;
  state.stores.stone = 30;
  state.residences[0].coords = [...sanSebastian.center];

  const evals = evaluateAllPortSites(state);
  assert.equal(evals.find((e) => e.site.id === "san-sebastian").eligible, true);

  const started = startProject(state, "port", sanSebastian.center);
  assert.equal(started.ok, true);
  assert.equal(hasCompletedPort(state), false);

  // Duplicate in-progress port at same site rejected
  const duplicateDuringBuild = startProject(state, "port", sanSebastian.center);
  assert.equal(duplicateDuringBuild.ok, false);

  const worker = state.people.find((p) => p.alive && p.age >= 12);
  setOccupation(state, worker.id, "Builder");
  started.project.workRequired = 1;
  advanceSeason(state);

  assert.equal(hasCompletedPort(state), true);
  assert.ok(state.assets.some((a) => a.type === "port" && a.portSiteId === "san-sebastian"));

  const duplicateAfterBuild = startProject(state, "port", sanSebastian.center);
  assert.equal(duplicateAfterBuild.ok, false);
});

test("trade transport costs are waived only when both families have completed ports without altering exchange prices", () => {
  const playerScenario = STARTING_SCENARIOS[0];
  const partnerTemplate = JSON.parse(JSON.stringify(STARTING_SCENARIOS[1]));
  const state = createGame(playerScenario);
  state.stores.food = 100;
  state.stores.stone = 100;

  // Case 1: neither family has a port
  const quoteNeither = getTradeQuote(state, partnerTemplate, "stone", "wood", 6);
  assert.equal(quoteNeither.ok, true);
  assert.equal(quoteNeither.seaTradeFree, false);
  assert.equal(quoteNeither.transportFoodCost, 1);
  assert.equal(quoteNeither.giveAmount, 4);

  // Case 2a: only player has a completed port
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: PORT_SITES[0].center,
    residenceId: "etxe-1",
    portSiteId: "san-sebastian",
    state: {}
  });
  const quoteOnlyPlayer = getTradeQuote(state, partnerTemplate, "stone", "wood", 6);
  assert.equal(quoteOnlyPlayer.seaTradeFree, false);
  assert.equal(quoteOnlyPlayer.transportFoodCost, 1);

  // Case 2b: only partner has a completed port
  state.assets = state.assets.filter((a) => a.type !== "port");
  partnerTemplate.assets.push({
    id: "p-port-1",
    type: "port",
    name: "Getaria Port",
    coords: PORT_SITES[1].center,
    residenceId: "etxe-1",
    portSiteId: "getaria",
    state: {}
  });
  const quoteOnlyPartner = getTradeQuote(state, partnerTemplate, "stone", "wood", 6);
  assert.equal(quoteOnlyPartner.seaTradeFree, false);
  assert.equal(quoteOnlyPartner.transportFoodCost, 1);

  // Case 3: both families have completed ports -> 0 transport food cost, same barter price/quantity
  state.assets.push({
    id: "a-port-1",
    type: "port",
    name: "San Sebastián Port",
    coords: PORT_SITES[0].center,
    residenceId: "etxe-1",
    portSiteId: "san-sebastian",
    state: {}
  });
  const quoteBoth = getTradeQuote(state, partnerTemplate, "stone", "wood", 6);
  assert.equal(quoteBoth.seaTradeFree, true);
  assert.equal(quoteBoth.transportFoodCost, 0);
  assert.equal(quoteBoth.giveAmount, 4);
  assert.equal(quoteBoth.receiveAmount, 6);

  const beforeFood = state.stores.food;
  const beforeStone = state.stores.stone;
  const beforeWood = state.stores.wood;
  const tradeResult = tradeWithFamily(state, partnerTemplate, "stone", "wood", 6);
  assert.equal(tradeResult.ok, true);
  assert.equal(tradeResult.transportFoodCost, 0);
  assert.equal(state.stores.food, beforeFood);
  assert.equal(state.stores.stone, beforeStone - 4);
  assert.equal(state.stores.wood, beforeWood + 6);
  assert.ok(getPortSiteAt(PORT_SITES[0].center));
});
