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

test("commerce uses the configured resource values", () => {
  assert.deepEqual(RESOURCE_VALUES, { food: 1, wood: 2, stone: 3, livestock: 3 });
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
