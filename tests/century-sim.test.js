import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceYear, getPopulation, setAssetPaused } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import {
  CLERK_STRATEGIES,
  classifyHouseholdLossCause,
  classifyIronMineIdleCause,
  createEra3VillageState,
  runCenturyCohort,
  simulateCenturyVillage
} from "../src/century-sim.js";
import {
  CLERK_CHALLENGE_SCENARIOS,
  createClerkScenarioGame,
  getClerkScenarioById
} from "../src/century-scenarios.js";

test("#130: simulateCenturyVillage is strictly deterministic for identical seed and strategy", () => {
  const a = simulateCenturyVillage({
    baseScenarioId: "irizar-etxezarreta",
    seed: 126000,
    strategyId: "balanced_steward",
    years: 30
  });
  const b = simulateCenturyVillage({
    baseScenarioId: "irizar-etxezarreta",
    seed: 126000,
    strategyId: "balanced_steward",
    years: 30
  });

  assert.equal(a.snapshots.length, 31);
  assert.deepEqual(a.snapshots, b.snapshots);
  assert.deepEqual(a.turningPoints, b.turningPoints);
  assert.deepEqual(a.summary, b.summary);
});

test("#130: classifyIronMineIdleCause distinguishes paused, food_guard, stone_need, construction, priority, and missing worker", () => {
  const state = createEra3VillageState({
    baseScenarioId: "irizar-etxezarreta",
    seed: 126001,
    strategyId: "conservative_granary"
  });
  const ironMine = state.assets.find((a) => a.type === "ironMine");
  const stoneMine = state.assets.find((a) => a.type === "mine");
  assert.ok(ironMine && stoneMine);

  // Missing mine
  assert.equal(classifyIronMineIdleCause(state, null, {}), "no_iron_mine_built");

  // Paused mine
  setAssetPaused(state, ironMine.id, true);
  assert.equal(classifyIronMineIdleCause(state, ironMine, {}), "mine_paused");
  setAssetPaused(state, ironMine.id, false);

  // Stone mine outbid iron
  assert.equal(
    classifyIronMineIdleCause(state, ironMine, { workedAssetIds: new Set([stoneMine.id]) }),
    "stone_need_outbid_iron"
  );

  // Food guard preemption
  state.stores.food = 4;
  assert.equal(
    classifyIronMineIdleCause(state, ironMine, { workedAssetIds: new Set() }),
    "food_guard_preemption"
  );

  // Construction preemption
  state.stores.food = 200;
  state.projects.push({ id: "pr-test", type: "field", progress: 0, workRequired: 3, paused: false });
  const buildPlan = { autoReasonCodes: new Map([["p1", "construction_priority"]]) };
  assert.equal(
    classifyIronMineIdleCause(state, ironMine, { workedAssetIds: new Set(), workPlan: buildPlan }),
    "construction_preemption"
  );
  state.projects = [];

  // Clerk priority redirected (conservative_granary has secure_food priority)
  const prioPlan = { autoReasonCodes: new Map([["p1", "clerk_priority"]]) };
  assert.equal(
    classifyIronMineIdleCause(state, ironMine, { workedAssetIds: new Set(), workPlan: prioPlan }),
    "clerk_priority_redirected"
  );

  // No miner in reach
  assert.equal(
    classifyIronMineIdleCause(state, ironMine, { workedAssetIds: new Set(), workPlan: { autoReasonCodes: new Map() } }),
    "no_miner_in_reach"
  );
});

test("#130: classifyHouseholdLossCause distinguishes clerk_absent, reserve_floor, capacity_full, famine, sole_heir_spent, and no_heir", () => {
  const proposalState = createEra3VillageState({
    baseScenarioId: "irizar-etxezarreta",
    seed: 126002,
    strategyId: "proposal_only"
  });
  assert.equal(
    classifyHouseholdLossCause(proposalState, { name: "Irizar Goikoa" }, { tick: 10 }),
    "clerk_disabled_or_absent"
  );

  const activeState = createEra3VillageState({
    baseScenarioId: "irizar-etxezarreta",
    seed: 126002,
    strategyId: "iron_rush"
  });
  assert.equal(
    classifyHouseholdLossCause(activeState, { name: "Irizar Goikoa" }, {
      clerkReports: [{ blocked: [{ kind: "succession", target: "Irizar Goikoa", reason: "No affordable marriage match within reserve floor." }] }]
    }),
    "reserve_floor_blocked_marriage"
  );
  assert.equal(
    classifyHouseholdLossCause(activeState, { name: "Irizar Goikoa" }, {
      clerkReports: [{ blocked: [{ kind: "succession", target: "Irizar Goikoa", reason: "Housing full in Irizar." }] }]
    }),
    "housing_capacity_full"
  );
  activeState.foodSecurity.shortageSeasonsThisYear = 2;
  assert.equal(
    classifyHouseholdLossCause(activeState, { name: "Irizar Goikoa" }, { tick: 12 }),
    "food_shortage_collapse"
  );

  // Exhaust eligible male founders (keeping a working-age female Clerk) to test sole_heir_spent_on_expansion & no_eligible_male_heir
  activeState.foodSecurity.shortageSeasonsThisYear = 0;
  for (const p of activeState.people) {
    if (p.occupation === "Clerk") {
      p.sex = "F";
      p.age = 28;
      continue;
    }
    if (p.sex === "M" && !p.headOfResidenceId && !p.headOfHouseholdId) {
      p.age = 5;
    }
  }
  assert.equal(
    classifyHouseholdLossCause(activeState, { name: "Irizar Goikoa" }, { tick: 40, lastExpansionTick: 32 }),
    "sole_heir_spent_on_expansion"
  );
  assert.equal(
    classifyHouseholdLossCause(activeState, { name: "Irizar Goikoa" }, { tick: 80, lastExpansionTick: 10 }),
    "no_eligible_male_heir"
  );
});

test("#130: runCenturyCohort aggregates multi-strategy outcomes and causal rankings cleanly", () => {
  const report = runCenturyCohort({
    strategies: CLERK_STRATEGIES.map((s) => s.id),
    baseScenarios: ["irizar-etxezarreta", "aizpea-goierri"],
    seedsPerStrategy: 2,
    baseSeed: 126000,
    years: 25
  });

  assert.equal(report.meta.totalVillages, 10);
  assert.equal(report.meta.totalSeasons, 10 * 25 * 4);
  assert.equal(report.strategies.length, 5);
  assert.ok(report.strategies.every((s) => s.villages === 2));
  assert.ok(Array.isArray(report.householdDisappearanceCauses));
  assert.ok(Array.isArray(report.idleIronMineCauses));
});

test("#130: iron-fever-backfire scenario wins short-term (Year 25) and backfires later (Year 100) vs Balanced", () => {
  const sc = getClerkScenarioById("iron-fever-backfire");
  assert.ok(sc);
  const ironRun = simulateCenturyVillage({
    baseScenarioId: sc.baseScenarioId,
    seed: sc.seed,
    strategyId: sc.strategyId,
    years: 100
  });
  const balancedRun = simulateCenturyVillage({
    baseScenarioId: sc.baseScenarioId,
    seed: sc.seed,
    strategyId: "balanced_steward",
    years: 100
  });

  // Short-term winner at Year 25
  assert.ok(ironRun.summary.year25.population > balancedRun.summary.year25.population);
  assert.ok(ironRun.summary.year25.activeHouseholds > balancedRun.summary.year25.activeHouseholds);
  // Late-century backfire at Year 100
  assert.ok(ironRun.summary.year100.population < balancedRun.summary.year100.population);
  assert.ok(ironRun.summary.householdDisappearances > balancedRun.summary.householdDisappearances);
  assert.equal(ironRun.summary.outcomeTag, "backfired");
});

test("#130: all 3 playable Clerk scenarios launch, advance, save/load, and leave STARTING_SCENARIOS intact", () => {
  assert.equal(STARTING_SCENARIOS.length, 8);
  assert.equal(CLERK_CHALLENGE_SCENARIOS.length, 3);

  for (const sc of CLERK_CHALLENGE_SCENARIOS) {
    const state = createClerkScenarioGame(sc.id, { includeNeighbors: true, includeFinds: true });
    assert.ok(state, `Expected state for ${sc.id}`);
    assert.equal(state.date.year, 1260);
    assert.equal(state.challengeScenarioId, sc.id);
    assert.ok(Array.isArray(state.neighbors) && state.neighbors.length === 7);
    assert.ok(getPopulation(state) > 0);

    const beforeYear = state.date.year;
    advanceYear(state);
    assert.equal(state.date.year, beforeYear + 1);

    const raw = serializeSave(state, { pretty: false });
    const parsed = parseAndValidateSave(raw);
    assert.equal(parsed.ok, true, `${sc.id} save round-trip failed: ${parsed.message}`);
    assert.equal(parsed.state.date.year, beforeYear + 1);
  }
});
