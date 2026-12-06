import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  RESOURCE_VALUES,
  getScenarioProducedResources,
  getTradeDistanceKm,
  getTradeQuote,
  getTradeYearsWithFamily,
  getTransportFoodCost,
  tradeWithFamily
} from "../src/commerce.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { receiveLivestock } from "../src/livestock.js";

test("commerce uses the configured resource values", () => {
  assert.deepEqual(RESOURCE_VALUES, {
    food: 1,
    wood: 2,
    stone: 3,
    livestock: 3,
    iron: 4,
    tools: 6,
    gold: 10
  });
});

test("trade partners only sell valued resources their assets produce", () => {
  const woodlandFamily = STARTING_SCENARIOS.find(
    (scenario) => scenario.id === "oiarbide-aranburu"
  );
  const produced = getScenarioProducedResources(woodlandFamily);

  assert.ok(produced.includes("wood"));
  assert.ok(produced.includes("food"));
  assert.equal(produced.includes("stone"), false);
  assert.ok(produced.includes("livestock"));
});

test("commerce exchanges equal value and rounds payment upward", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.stone = 20;
  state.stores.food = 20;

  const quote = getTradeQuote(state, partner, "stone", "wood");
  assert.equal(quote.ok, true);
  assert.equal(quote.targetValue, 2);
  assert.equal(quote.giveAmount, 1);
  assert.equal(quote.giveValuePaid, 3);
  assert.equal(quote.overpayValue, 1);

  const beforeStone = state.stores.stone;
  const beforeWood = state.stores.wood;
  const beforeFood = state.stores.food;
  const result = tradeWithFamily(state, partner, "stone", "wood");

  assert.equal(result.ok, true);
  assert.equal(state.stores.stone, beforeStone - 1);
  assert.equal(state.stores.wood, beforeWood + 1);
  assert.equal(
    state.stores.food,
    beforeFood - getTransportFoodCost(getTradeDistanceKm(state, partner))
  );
});

test("transport costs one food per started 50 km", () => {
  assert.equal(getTransportFoodCost(0), 0);
  assert.equal(getTransportFoodCost(0.1), 1);
  assert.equal(getTransportFoodCost(50), 1);
  assert.equal(getTransportFoodCost(50.1), 2);
  assert.equal(getTransportFoodCost(100), 2);
});

test("trade fails when the partner does not produce the requested resource", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.food = 100;
  state.stores.wood = 100;

  const before = structuredClone(state.stores);
  const result = tradeWithFamily(state, partner, "wood", "stone");

  assert.equal(result.ok, false);
  assert.deepEqual(state.stores, before);
});

test("food offered in trade also pays the distance surcharge", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.food = 30;

  const surcharge = getTransportFoodCost(getTradeDistanceKm(state, partner));
  const result = tradeWithFamily(state, partner, "food", "wood");

  assert.equal(result.ok, true);
  assert.equal(state.stores.food, 30 - 2 - surcharge);
});

test("trade relationship counts distinct years, not number of trades", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.food = 200;
  state.stores.stone = 200;

  assert.equal(tradeWithFamily(state, partner, "stone", "wood").ok, true);
  assert.equal(tradeWithFamily(state, partner, "stone", "wood").ok, true);
  assert.equal(getTradeYearsWithFamily(state, partner.id), 1);

  for (let i = 0; i < 4; i += 1) advanceSeason(state);
  state.stores.food = 200;
  state.stores.stone = 200;

  assert.equal(tradeWithFamily(state, partner, "stone", "wood").ok, true);
  assert.equal(getTradeYearsWithFamily(state, partner.id), 2);
});


test("livestock has commerce value 3 and can be traded from pasture-producing families", () => {
  const partner = STARTING_SCENARIOS.find((scenario) =>
    scenario.assets.some((asset) => asset.type === "pasture")
  );
  assert.ok(partner);

  const state = createGame(
    STARTING_SCENARIOS.find((scenario) => scenario.id !== partner.id)
  );
  state.stores.food = 100;

  const quote = getTradeQuote(state, partner, "food", "livestock");
  assert.equal(quote.ok, true);
  assert.equal(quote.receiveValue, 3);
  assert.equal(quote.targetValue, 3);
  assert.equal(quote.giveAmount, 3);
});


test("commerce rounds once across the whole requested amount and charges transport once", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.stone = 100;
  state.stores.food = 100;

  const quote = getTradeQuote(state, partner, "stone", "wood", 6);
  assert.equal(quote.ok, true);
  assert.equal(quote.receiveAmount, 6);
  assert.equal(quote.targetValue, 12);
  assert.equal(quote.giveAmount, 4);
  assert.equal(quote.giveValuePaid, 12);
  assert.equal(quote.overpayValue, 0);

  const transport = getTransportFoodCost(getTradeDistanceKm(state, partner));
  const result = tradeWithFamily(state, partner, "stone", "wood", 6);
  assert.equal(result.ok, true);
  assert.equal(state.stores.stone, 96);
  assert.equal(state.stores.wood, STARTING_SCENARIOS[0].stores.wood + 6);
  assert.equal(state.stores.food, 100 - transport);
});

test("eight wood paid with stone costs six stone plus separate transport food", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.stone = 100;
  state.stores.food = 100;

  const quote = getTradeQuote(state, partner, "stone", "wood", 8);
  assert.equal(quote.ok, true);
  assert.equal(quote.targetValue, 16);
  assert.equal(quote.giveAmount, 6);
  assert.equal(quote.giveValuePaid, 18);
  assert.equal(quote.overpayValue, 2);

  const transport = getTransportFoodCost(getTradeDistanceKm(state, partner));
  const result = tradeWithFamily(state, partner, "stone", "wood", 8);
  assert.equal(result.ok, true);
  assert.equal(state.stores.stone, 94);
  assert.equal(state.stores.wood, STARTING_SCENARIOS[0].stores.wood + 8);
  assert.equal(state.stores.food, 100 - transport);
});

test("trading other resources to buy food has zero food transport cost and works at zero food", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1];
  state.stores.food = 0;
  state.stores.wood = 4;

  const foodQuote = getTradeQuote(state, partner, "wood", "food", 4);
  assert.equal(foodQuote.ok, true);
  assert.equal(foodQuote.foodTradeFree, true);
  assert.equal(foodQuote.transportFoodCost, 0);
  assert.equal(foodQuote.giveAmount, 2);

  const foodTrade = tradeWithFamily(state, partner, "wood", "food", 4);
  assert.equal(foodTrade.ok, true);
  assert.equal(state.stores.wood, 2);
  assert.equal(state.stores.food, 4);

  // Non-food trades without ports still require transport food and fail at 0 food
  state.stores.food = 0;
  const nonFoodQuote = getTradeQuote(state, partner, "wood", "livestock", 1);
  assert.equal(nonFoodQuote.foodTradeFree, false);
  assert.ok(nonFoodQuote.transportFoodCost > 0);
  const blocked = tradeWithFamily(state, partner, "wood", "livestock", 1);
  assert.equal(blocked.ok, false);
});

test("gold can be offered and requested with port/gold partners and settles both inventories", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const livePartner = state.neighbors.find((n) => n.scenarioId === STARTING_SCENARIOS[1].id);
  livePartner.assets.push({
    id: "partner-port",
    type: "port",
    name: "Partner Port",
    coords: livePartner.residences[0].coords,
    completed: true
  });
  livePartner.stores.gold = 2;

  const partnerView = {
    ...STARTING_SCENARIOS[1],
    assets: livePartner.assets,
    stores: livePartner.stores
  };
  assert.ok(getScenarioProducedResources(partnerView).includes("gold"));

  // Buy 1 gold with wood (10 value -> 5 wood + transport food)
  state.stores.food = 50;
  state.stores.wood = 20;
  state.stores.gold = 0;

  const buyQuote = getTradeQuote(state, partnerView, "wood", "gold", 1);
  assert.equal(buyQuote.ok, true);
  assert.equal(buyQuote.giveAmount, 5);
  assert.equal(buyQuote.receiveAmount, 1);
  assert.equal(buyQuote.targetValue, 10);

  const buyRes = tradeWithFamily(state, partnerView, "wood", "gold", 1);
  assert.equal(buyRes.ok, true);
  assert.equal(state.stores.gold, 1);
  assert.equal(state.stores.wood, 15);
  assert.equal(livePartner.stores.gold, 1);
  assert.equal(livePartner.stores.wood, STARTING_SCENARIOS[1].stores.wood + 5);

  // Insufficient partner gold is rejected
  const tooMuchGold = getTradeQuote(state, partnerView, "wood", "gold", 2);
  assert.equal(tooMuchGold.ok, false);
  assert.match(tooMuchGold.message, /gold available/i);

  // Sell 1 gold for 3 livestock (target value 9 <= gold value 10)
  const sellQuote = getTradeQuote(state, partnerView, "gold", "livestock", 3);
  assert.equal(sellQuote.ok, true);
  assert.equal(sellQuote.giveAmount, 1);
  assert.equal(sellQuote.overpayValue, 1);

  const sellRes = tradeWithFamily(state, partnerView, "gold", "livestock", 3);
  assert.equal(sellRes.ok, true);
  assert.equal(state.stores.gold, 0);
  assert.equal(livePartner.stores.gold, 2);
  assert.equal(state.stores.livestock, STARTING_SCENARIOS[0].stores.livestock + 3);

  // Offering gold when player has 0 gold is rejected cleanly
  const broke = tradeWithFamily(state, partnerView, "gold", "wood", 1);
  assert.equal(broke.ok, false);
  assert.match(broke.message, /gold/i);
});

test("gold port-to-port sea trade remains free of transport food", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.assets.push({
    id: "player-port",
    type: "port",
    name: "Player Port",
    coords: state.residences[0].coords,
    completed: true
  });
  state.stores.gold = 2;
  state.stores.food = 0;

  const partner = {
    ...STARTING_SCENARIOS[1],
    assets: [
      ...STARTING_SCENARIOS[1].assets,
      {
        id: "partner-port",
        type: "port",
        name: "Partner Port",
        coords: STARTING_SCENARIOS[1].center,
        completed: true
      }
    ],
    stores: { food: 20, wood: 20, stone: 20, livestock: 10, gold: 2 }
  };

  const quote = getTradeQuote(state, partner, "gold", "wood", 5);
  assert.equal(quote.ok, true);
  assert.equal(quote.seaTradeFree, true);
  assert.equal(quote.transportFoodCost, 0);

  const res = tradeWithFamily(state, partner, "gold", "wood", 5);
  assert.equal(res.ok, true);
  assert.equal(state.stores.gold, 1);
  assert.equal(partner.stores.gold, 3);
});

test("repeat buy/sell loops with gold never create resource value through rounding", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const livePartner = state.neighbors.find((n) => n.scenarioId === STARTING_SCENARIOS[1].id);
  livePartner.assets.push(
    {
      id: "partner-mine",
      type: "mine",
      name: "Partner Quarry",
      coords: livePartner.residences[0].coords,
      completed: true
    },
    {
      id: "partner-port",
      type: "port",
      name: "Partner Port",
      coords: livePartner.residences[0].coords,
      completed: true
    }
  );
  livePartner.stores.gold = 100;

  const partnerView = {
    ...STARTING_SCENARIOS[1],
    assets: livePartner.assets,
    stores: livePartner.stores
  };

  state.stores.food = 500;
  state.stores.wood = 200;
  state.stores.stone = 200;
  receiveLivestock(state, 50);
  state.stores.gold = 10;

  const totalValue = (s) =>
    s.food * RESOURCE_VALUES.food +
    s.wood * RESOURCE_VALUES.wood +
    s.stone * RESOURCE_VALUES.stone +
    s.livestock * RESOURCE_VALUES.livestock +
    s.gold * RESOURCE_VALUES.gold;

  let previousValue = totalValue(state.stores);
  for (let i = 0; i < 4; i++) {
    for (const resource of ["wood", "stone", "livestock", "food"]) {
      const buyGold = tradeWithFamily(state, partnerView, resource, "gold", 1);
      assert.equal(buyGold.ok, true);
      const afterBuy = totalValue(state.stores);
      assert.ok(afterBuy <= previousValue);
      previousValue = afterBuy;

      const sellGold = tradeWithFamily(state, partnerView, "gold", resource, 1);
      assert.equal(sellGold.ok, true);
      const afterSell = totalValue(state.stores);
      assert.ok(afterSell <= previousValue);
      previousValue = afterSell;
    }
  }

  assert.ok(state.stores.gold <= 10);
});
