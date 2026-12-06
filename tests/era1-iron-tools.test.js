import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { MINERAL_DEPOSITS, evaluateBuildSite } from "../src/geography.js";
import { advanceSeason, createGame, setOccupation, startProject } from "../src/simulation.js";
import { TOOL_WEAR_SEASONS } from "../src/tools.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { buildResourceBreakdown } from "../src/resource-view.js";

test("Era 1 iron mines and burdinola smithies are gated until 1140+ and separate iron from stone", () => {
  const zerain = STARTING_SCENARIOS.find((s) => s.id === "aizpea-goierri");
  const aizpea = MINERAL_DEPOSITS.find((d) => d.id === "aizpea-mining-district");
  assert.ok(zerain && aizpea);

  const state = createGame(zerain, { includeNeighbors: false });
  state.stores.wood = 40;
  state.stores.stone = 40;

  // Era 0 (1100): Era 1 projects blocked
  assert.equal(startProject(state, "ironMine", aizpea.center).ok, false);
  assert.equal(startProject(state, "smithy", zerain.center).ok, false);

  // Era 1 (1140+): ironMine & smithy unlock cleanly
  state.date.year = 1140;
  assert.equal(evaluateBuildSite("ironMine", aizpea.center, 1140).valid, true);
  assert.equal(evaluateBuildSite("smithy", [43.0165, -2.2680], 1140).valid, true);

  const ironProj = startProject(state, "ironMine", aizpea.center);
  const smithyProj = startProject(state, "smithy", [43.0165, -2.2680]);
  assert.equal(ironProj.ok, true);
  assert.equal(smithyProj.ok, true);

  ironProj.project.workRequired = 1;
  smithyProj.project.workRequired = 1;
  setOccupation(state, "p1", "Builder");
  setOccupation(state, "p3", "Builder");
  advanceSeason(state, { advanceNeighbors: false });

  assert.ok(state.assets.some((a) => a.type === "ironMine"));
  assert.ok(state.assets.some((a) => a.type === "smithy"));
});

test("Burdinola smiths craft Iron+Wood into pooled tools granting +1 gather (incl. livestock) with slow wear", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date.year = 1140;
  state.date.seasonIndex = 1; // Summer (pasture produces food + livestock work bonus)
  state.stores.iron = 3;
  state.stores.wood = 10;
  state.stores.stone = 0;
  state.stores.food = 50;
  state.stores.tools = 0;

  state.assets.push(
    {
      id: "a-iron",
      type: "ironMine",
      name: "Test Iron Mine",
      coords: [43.265, -1.974],
      residenceId: "etxe-1",
      state: {}
    },
    {
      id: "a-smithy",
      type: "smithy",
      name: "Test Burdinola",
      coords: [43.264, -1.975],
      residenceId: "etxe-1",
      state: {}
    }
  );

  // Assign Smith, Herder, Forestry; check unequipped vs equipped output
  setOccupation(state, "p1", "Herder");
  setOccupation(state, "p2", "Forestry");
  setOccupation(state, "p3", "Smith");
  setOccupation(state, "p4", "Unassigned");

  const summaryNoTools = advanceSeason(state, { advanceNeighbors: false });
  // During this turn tools=0 at start: Herder got +1 (Summer), Forestry got +2, Smith crafted +1 tool (-1 iron, -1 wood)
  assert.equal(state.stores.tools, 1);
  assert.equal(state.stores.iron, 2);
  assert.ok(summaryNoTools.messages.some((m) => /forged \+1 tool/i.test(m)));

  // Now tools >= 1: every equipped gatherer gets +1 bonus, including Herder livestock work!
  const foodBefore = state.stores.food;
  const woodBefore = state.stores.wood;
  state.date.seasonIndex = 1; // Summer
  const summaryWithTools = advanceSeason(state, { advanceNeighbors: false });
  assert.ok(summaryWithTools.messages.some((m) => /\+2 food from livestock work \(\+1 tool\)/i.test(m)));
  assert.ok(summaryWithTools.messages.some((m) => /\+3 wood \(\+1 tool\)/i.test(m)));
  assert.ok(state.stores.food > foodBefore - Math.ceil(state.people.filter((p) => p.alive).length * 0.65));
  assert.ok(state.stores.wood >= woodBefore + 2); // +3 wood - 1 smithy wood = +2 net wood
  assert.ok(state.toolWear.ticks >= 2);
  assert.equal(state.toolWear.threshold, TOOL_WEAR_SEASONS);

  // Slow wear consumes 1 tool when ticks reach threshold
  state.stores.tools = 1;
  state.toolWear.ticks = TOOL_WEAR_SEASONS - 1;
  setOccupation(state, "p3", "Unassigned"); // no new smithing
  setOccupation(state, "p1", "Unassigned");
  advanceSeason(state, { advanceNeighbors: false }); // Forestry alone uses 1 tick -> reaches threshold -> tool consumed
  assert.equal(state.stores.tools, 0);
  assert.equal(state.toolWear.ticks, 0);

  const breakdown = buildResourceBreakdown(state, "tools");
  assert.equal(breakdown.title, "Tools");

  const roundTrip = parseAndValidateSave(serializeSave(state));
  assert.equal(roundTrip.ok, true);
  assert.deepEqual(roundTrip.state.toolWear, state.toolWear);
});
