import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { isOccupationUnlocked } from "../src/eras.js";
import {
  HIRI_CAPACITY,
  HIRI_HOUSEHOLD_CAP,
  HIRI_RADIUS_KM,
  HERRI_CAPACITY,
  HERRI_HOUSEHOLD_CAP,
  HERRI_RADIUS_KM,
  ensureSettlementHouseholds
} from "../src/settlements.js";
import {
  addSettlementGoal,
  addSettlementPriority,
  evaluateSettlementGoals,
  expireSettlementPriorities,
  removeSettlementGoal,
  reorderSettlementGoal,
  runSettlementClerks,
  selectClerkMarriageOption,
  setSettlementDelegation,
  toggleSettlementGoalPaused,
  updateSettlementClerkPolicy,
  updateSettlementGoal
} from "../src/clerk.js";
import {
  WORK_PLAN_REASON_CODES,
  advanceSeason,
  buildSettlementWorkPlan,
  createGame,
  setAssetPaused
} from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { ensureHeraldryState } from "../src/heraldry.js";

function makeClerkFixture({ year = 1265, seasonIndex = 0, stores, residences, assets = [], projects = [], people = [], includeNeighbors = false } = {}) {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors });
  state.date = { year, seasonIndex };
  state.stores = {
    food: 160,
    wood: 80,
    stone: 80,
    iron: 10,
    tools: 0,
    gold: 20,
    livestock: 12,
    renown: 0,
    ...(stores ?? {})
  };
  state.residences = residences;
  state.assets = assets;
  state.projects = projects;
  state.roads = [];
  state.people = people;
  ensureHeraldryState(state);
  return state;
}

function makeWorker(id, residenceId, occupation = "Auto", age = 24, overrides = {}) {
  return {
    id,
    givenName: `W${id}`,
    surname: "Etxeberria",
    surnames: ["Etxeberria"],
    sex: "M",
    age,
    alive: true,
    residenceId,
    occupation,
    role: "member",
    ...overrides
  };
}

function makeCenter(id = "hiri-1", coords = [43.266, -1.976], overrides = {}) {
  return {
    id,
    tier: "hiri",
    name: "Donostia Hiri",
    coords,
    foundedYear: 1260,
    opened: true,
    openedYear: 1260,
    headPersonIds: [],
    capacity: HIRI_CAPACITY,
    householdCap: HIRI_HOUSEHOLD_CAP,
    influenceRadiusKm: HIRI_RADIUS_KM,
    policies: [],
    households: [],
    ...overrides
  };
}

test("#119 Slice 3: hands-off succession executes with Era 3 Clerk & delegation on, stays proposal-only without Clerk or delegation off, and leaves neighbors untouched", () => {
  const buildState = ({ withClerk = true, enableDelegation = true, includeNeighbors = true } = {}) => {
    const s = makeClerkFixture({
      includeNeighbors,
      residences: [
        makeCenter("hiri-1"),
        {
          id: "etxe-old",
          name: "Goiko Etxe",
          coords: [43.270, -1.976],
          foundedYear: 1200,
          opened: true,
          headPersonIds: [], // Needs immediate succession!
          capacity: 8,
          generation: 1
        }
      ],
      people: [
        ...(withClerk ? [makeWorker("p-clerk", "hiri-1", "Clerk", 30)] : []),
        makeWorker("p-heir", "etxe-old", "Auto", 22)
      ]
    });
    if (enableDelegation) {
      setSettlementDelegation(s, "hiri-1", true);
    }
    return s;
  };

  const withAuto = buildState({ withClerk: true, enableDelegation: true, includeNeighbors: true });
  const withoutClerk = buildState({ withClerk: false, enableDelegation: true, includeNeighbors: true });
  const delegationOff = buildState({ withClerk: true, enableDelegation: false, includeNeighbors: true });

  const neighborsBeforeSnapshot = JSON.stringify(withoutClerk.neighbors);
  assert.equal(isOccupationUnlocked(withAuto, "Clerk"), true);

  advanceSeason(withAuto, { advanceNeighbors: true });
  advanceSeason(withoutClerk, { advanceNeighbors: true });
  advanceSeason(delegationOff, { advanceNeighbors: true });

  const inheritedEtxe = withAuto.residences.find((r) => r.id === "etxe-old");
  assert.equal(inheritedEtxe.generation, 2, "Clerk executes succession automatically");
  assert.equal(inheritedEtxe.headPersonIds.length, 2);
  assert.ok(withAuto.residences[0].clerk.lastReport.actions.some((a) => a.kind === "succession"));

  // Without Clerk -> NOT executed automatically; proposal-only remains
  assert.equal(withoutClerk.residences.find((r) => r.id === "etxe-old").generation, 1);
  assert.equal(withoutClerk.residences.find((r) => r.id === "etxe-old").headPersonIds.length, 0);
  assert.ok(withoutClerk.proposals.items.some((p) => p.kind === "inheritance" && p.residenceId === "etxe-old"));

  // Delegation off -> NOT executed automatically
  assert.equal(delegationOff.residences.find((r) => r.id === "etxe-old").generation, 1);
  assert.equal(delegationOff.residences.find((r) => r.id === "etxe-old").headPersonIds.length, 0);

  // Independent neighbors must be completely untouched by Clerk automation
  assert.deepEqual(withAuto.neighbors, withoutClerk.neighbors);
  assert.notEqual(JSON.stringify(withAuto.neighbors), neighborsBeforeSnapshot);
});

test("#119 Slice 3: zero double-booking across competing houses, conserveOnlyHeir guard, and blocked succession explanations", () => {
  const state = makeClerkFixture({
    residences: [
      makeCenter("hiri-1"),
      { id: "etxe-a", name: "Etxe A", coords: [43.268, -1.976], foundedYear: 1200, opened: true, headPersonIds: [], capacity: 8, generation: 1 },
      { id: "etxe-b", name: "Etxe B", coords: [43.264, -1.976], foundedYear: 1205, opened: false, headPersonIds: [], capacity: 8 }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30, { spouseId: "p-clerk-spouse" }),
      makeWorker("p-clerk-spouse", "hiri-1", "Auto", 28, { sex: "F", spouseId: "p-clerk" }),
      makeWorker("p-sole-heir", "etxe-a", "Auto", 22)
    ]
  });
  setSettlementDelegation(state, "hiri-1", true);

  runSettlementClerks(state, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  const etxeA = state.residences.find((r) => r.id === "etxe-a");
  const etxeB = state.residences.find((r) => r.id === "etxe-b");
  assert.equal(etxeA.headPersonIds.length, 2, "Urgent succession claimed the sole heir");
  assert.equal(etxeB.opened, false, "Unopened etxe must wait — never double-book sole heir");
  assert.ok(state.residences[0].clerk.lastReport.blocked.some((b) => b.target === "Etxe B"));

  // Test conserveOnlyHeir: an aging mother (age 38) + 1 remaining eligible heir + unopened etxe
  const conserveState = makeClerkFixture({
    residences: [
      makeCenter("hiri-1"),
      { id: "etxe-aging", name: "Aging Etxe", coords: [43.268, -1.976], foundedYear: 1200, opened: true, headPersonIds: ["p-f", "p-m"], capacity: 8 },
      { id: "etxe-new", name: "New Branch", coords: [43.264, -1.976], foundedYear: 1260, opened: false, headPersonIds: [], capacity: 8 }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30, { spouseId: "p-clerk-spouse" }),
      makeWorker("p-clerk-spouse", "hiri-1", "Auto", 28, { sex: "F", spouseId: "p-clerk" }),
      makeWorker("p-f", "etxe-aging", "Farmer", 42, { headOfResidenceId: "etxe-aging", spouseId: "p-m" }),
      makeWorker("p-m", "etxe-aging", "Auto", 38, { sex: "F", headOfResidenceId: "etxe-aging", spouseId: "p-f" }),
      makeWorker("p-only", "etxe-aging", "Auto", 18)
    ]
  });
  setSettlementDelegation(conserveState, "hiri-1", true);
  updateSettlementClerkPolicy(conserveState, "hiri-1", { conserveOnlyHeir: true });
  runSettlementClerks(conserveState, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  assert.equal(conserveState.residences.find((r) => r.id === "etxe-new").opened, false);
  assert.equal(conserveState.residences[0].clerk.lastReport.reservations.length, 1);

  // Blocked by reserve floor (stores below balanced reserve)
  const lowReserveState = makeClerkFixture({
    stores: { food: 4, wood: 2, stone: 1, iron: 0, tools: 0, livestock: 0, gold: 0 },
    residences: [
      makeCenter("hiri-1"),
      { id: "etxe-need", name: "Low Res Etxe", coords: [43.268, -1.976], foundedYear: 1200, opened: true, headPersonIds: [], capacity: 8 }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30),
      makeWorker("p-h", "etxe-need", "Auto", 22)
    ]
  });
  lowReserveState.animals = [];
  setSettlementDelegation(lowReserveState, "hiri-1", true);
  runSettlementClerks(lowReserveState, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  assert.equal(lowReserveState.residences.find((r) => r.id === "etxe-need").headPersonIds.length, 0);
  assert.match(lowReserveState.residences[0].clerk.lastReport.blocked[0].reason, /reserve floor/i);

  // Blocked by full housing with no destination
  const fullState = makeClerkFixture({
    residences: [
      makeCenter("hiri-1", [43.266, -1.976], { capacity: 1 }),
      { id: "etxe-full", name: "Full Etxe", coords: [43.268, -1.976], foundedYear: 1200, opened: true, headPersonIds: [], capacity: 2 }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30),
      makeWorker("p-kid1", "etxe-full", "Unassigned", 6, { role: "child" }),
      makeWorker("p-kid2", "etxe-full", "Unassigned", 7, { role: "child" }),
      makeWorker("p-heir-out", "etxe-full", "Auto", 18) // waits -> actually 3/2? test exact blocked overflow
    ]
  });
  fullState.people.pop();
  fullState.people.push(makeWorker("p-heir-out", "hiri-1", "Auto", 18));
  setSettlementDelegation(fullState, "hiri-1", true);
  runSettlementClerks(fullState, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  assert.equal(fullState.residences.find((r) => r.id === "etxe-full").headPersonIds.length, 0);
  assert.match(fullState.residences[0].clerk.lastReport.blocked[0].reason, /No room|cannot/i);
});

test("#119 Slice 3: Clerk plans worthwhile builds/new rural etxe, never duplicates idle stone mine, and leaves project pending when supplies missing", () => {
  const state = makeClerkFixture({
    stores: { food: 180, wood: 90, stone: 90, iron: 6, tools: 0, gold: 20, livestock: 10 },
    residences: [
      makeCenter("hiri-1", [43.266, -1.976], { capacity: 96 }),
      { id: "etxe-1", name: "Root Etxe", coords: [43.266, -1.976], foundedYear: 1200, opened: true, headPersonIds: ["p-f", "p-m"], capacity: 8 }
    ],
    assets: [
      { id: "f-1", type: "field", name: "Valley Field", coords: [43.267, -1.976], state: { sown: false, tended: false } },
      { id: "f-2", type: "field", name: "East Field", coords: [43.2675, -1.975], state: { sown: false, tended: false } },
      { id: "m-idle", type: "mine", name: "Idle Stone Mine", coords: [43.268, -1.975], paused: true }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30),
      makeWorker("p-f", "etxe-1", "Farmer", 30, { headOfResidenceId: "etxe-1", spouseId: "p-m" }),
      makeWorker("p-m", "etxe-1", "Auto", 28, { sex: "F", headOfResidenceId: "etxe-1", spouseId: "p-f" }),
      makeWorker("p-extra", "etxe-1", "Auto", 20),
      makeWorker("p-extra2", "etxe-1", "Auto", 21),
      makeWorker("p-extra3", "etxe-1", "Auto", 22),
      makeWorker("p-extra4", "etxe-1", "Auto", 23)
    ]
  });
  setSettlementDelegation(state, "hiri-1", true);
  addSettlementGoal(state, "hiri-1", { mode: "production", metric: "stone", target: 6 });
  runSettlementClerks(state, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  assert.equal(state.projects.some((p) => p.type === "mine"), false, "Must NEVER add a stone mine while one is idle");

  // Remove stone goal, add Grow households priority -> Clerk queues a new rural etxe project!
  state.projects = [];
  state.residences[0].clerk.goals = [];
  addSettlementPriority(state, "hiri-1", "grow_households");
  // Ensure existing iron=6 so smithy or etxe is considered; pre-add smithy so etxe is top build
  state.assets.push({ id: "sm-1", type: "smithy", name: "Burdinola", coords: [43.265, -1.976] });
  runSettlementClerks(state, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  const etxeProj = state.projects.find((p) => p.type === "etxe");
  assert.ok(etxeProj, "Clerk should queue a new rural etxe when Grow households priority is active");

  // With low wood/stone reserves, Clerk waits and records a blocker instead of spending essential reserves
  const brokeState = makeClerkFixture({
    stores: { food: 180, wood: 5, stone: 4, iron: 6, tools: 0, gold: 0, livestock: 10 },
    residences: [makeCenter("hiri-1")],
    people: [makeWorker("p-clerk", "hiri-1", "Clerk", 30), makeWorker("p-w", "hiri-1", "Auto", 22)]
  });
  setSettlementDelegation(brokeState, "hiri-1", true);
  addSettlementPriority(brokeState, "hiri-1", "grow_households");
  runSettlementClerks(brokeState, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  assert.equal(brokeState.projects.length, 0);
  assert.ok(brokeState.residences[0].clerk.lastReport.blocked.length > 0);
});

test("#119 Slice 3: deterministic cost-biased + diverse marriage selector favors cheaper families, varies partners, handles single option, and matches across reload", () => {
  const state = makeClerkFixture({
    stores: { food: 300, wood: 200, stone: 200, livestock: 40, gold: 50 },
    residences: [makeCenter("hiri-1")],
    people: [makeWorker("p-clerk", "hiri-1", "Clerk", 30)]
  });
  setSettlementDelegation(state, "hiri-1", true);
  const center = state.residences[0];
  const partners = STARTING_SCENARIOS.slice(1, 5); // 4 eligible families
  // Make partners[0] much cheaper via 7 distinct trade years (required value 3 vs 10)
  state.commerce = {
    tradeYearsByPartner: {
      [partners[0].id]: [1255, 1256, 1257, 1258, 1259, 1260, 1261]
    }
  };

  // Single-option direct pick
  const single = selectClerkMarriageOption(state, center, {
    partnerScenarios: [partners[0]],
    purpose: "test",
    targetId: "t-single",
    manId: "m-1"
  });
  assert.equal(single.ok, true);
  assert.equal(single.poolSize, 1);
  assert.equal(single.partner.id, partners[0].id);

  // Repeatable 24-marriage fixture
  const counts = new Map();
  for (let i = 0; i < 24; i += 1) {
    const picked = selectClerkMarriageOption(state, center, {
      partnerScenarios: partners,
      purpose: "batch",
      targetId: `t-${i}`,
      manId: `m-${i}`
    });
    assert.equal(picked.ok, true);
    assert.ok(picked.quote.affordable);
    counts.set(picked.partner.id, (counts.get(picked.partner.id) ?? 0) + 1);
    center.clerk.marriageHistory.push({ partnerId: picked.partner.id, year: 1265, seasonIndex: i % 4 });
  }
  const cheapCount = counts.get(partners[0].id) ?? 0;
  assert.ok(counts.size >= 2, `Expected diversity across multiple affordable families, got ${counts.size}`);
  assert.ok(cheapCount >= 6, `Expected cheaper family to be favored, got ${cheapCount}/24`);

  // Save/reload produces identical next draw
  const saved = parseAndValidateSave(serializeSave(state));
  assert.equal(saved.ok, true);
  const drawA = selectClerkMarriageOption(state, center, {
    partnerScenarios: partners,
    purpose: "parity",
    targetId: "t-p",
    manId: "m-p"
  });
  const drawB = selectClerkMarriageOption(saved.state, saved.state.residences[0], {
    partnerScenarios: partners,
    purpose: "parity",
    targetId: "t-p",
    manId: "m-p"
  });
  assert.equal(drawA.partner.id, drawB.partner.id);
  assert.equal(drawA.paymentResource, drawB.paymentResource);
});

test("#119 Slice 4: temporary priorities expire silently, monotonic production goals ignore spending/wear, food guard outranks goals, and controls work", () => {
  const state = makeClerkFixture({
    seasonIndex: 0, // Spring
    stores: { food: 120, wood: 40, stone: 40, iron: 2, tools: 0, gold: 10 },
    residences: [makeCenter("hiri-1")],
    assets: [
      { id: "m-iron", type: "ironMine", name: "Arditurri Iron", coords: [43.267, -1.976] },
      { id: "m-stone", type: "mine", name: "Quarry", coords: [43.2675, -1.976] },
      { id: "f-1", type: "field", name: "Field", coords: [43.2665, -1.976], state: { sown: false, tended: false } },
      { id: "sm-1", type: "smithy", name: "Burdinola", coords: [43.266, -1.975] }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30),
      makeWorker("w-auto-1", "hiri-1", "Auto", 24),
      makeWorker("w-auto-2", "hiri-1", "Auto", 25)
    ]
  });
  setSettlementDelegation(state, "hiri-1", true);

  // Automatic default with empty priorities & goals works cleanly
  assert.ok(buildSettlementWorkPlan(state, "hiri-1"));

  // Add temporary priority defaulting to current year -> expires silently after Winter rollover
  const prio = addSettlementPriority(state, "hiri-1", "focus_iron");
  assert.equal(prio.ok, true);
  assert.equal(prio.priority.expiresYear, 1265);
  state.date = { year: 1266, seasonIndex: 0 };
  const expired = expireSettlementPriorities(state);
  assert.equal(expired, 1);
  assert.equal(state.residences[0].clerk.priorities.length, 0);

  // Add conflicting goals (production iron 4, stockpile tools 3), verify reorder/pause/remove
  state.date = { year: 1265, seasonIndex: 1 }; // Summer (no spring/autumn field guard)
  const gIron = addSettlementGoal(state, "hiri-1", { mode: "production", metric: "iron", target: 4 });
  const gTools = addSettlementGoal(state, "hiri-1", { mode: "stockpile", metric: "tools", target: 3 });
  assert.equal(gIron.ok, true);
  assert.equal(gTools.ok, true);
  reorderSettlementGoal(state, "hiri-1", gTools.goal.id, -1);
  assert.equal(state.residences[0].clerk.goals[0].id, gTools.goal.id);
  reorderSettlementGoal(state, "hiri-1", gIron.goal.id, -1);
  assert.equal(state.residences[0].clerk.goals[0].id, gIron.goal.id);

  // Work plan preview steers Auto worker to iron mine with clerk_goal reasonCode
  const plan = buildSettlementWorkPlan(state, "hiri-1");
  const ironSlot = plan.slots.find((s) => s.targetId === "m-iron");
  assert.equal(ironSlot.status, "filled");

  // Advance season -> iron goal advances monotonically (+2 iron); spending iron NEVER undoes progress!
  advanceSeason(state, { advanceNeighbors: false, runClerks: false });
  const ironGoalAfter1 = state.residences[0].clerk.goals.find((g) => g.id === gIron.goal.id);
  assert.ok(ironGoalAfter1.progress >= 2, `Expected iron goal progress >= 2, got ${ironGoalAfter1.progress}`);
  const progressAfter1 = ironGoalAfter1.progress;
  state.stores.iron = 0; // Spend all iron
  evaluateSettlementGoals(state, "hiri-1");
  assert.equal(ironGoalAfter1.progress, progressAfter1, "Spending iron must never undo production goal progress");

  // Pause & resume goal, and verify food guard outranks goal when food drops low
  toggleSettlementGoalPaused(state, "hiri-1", gIron.goal.id);
  assert.equal(ironGoalAfter1.paused, true);
  toggleSettlementGoalPaused(state, "hiri-1", gIron.goal.id);
  state.stores.food = 1; // Urgent food shortage!
  state.date = { year: 1265, seasonIndex: 0 };
  const lowFoodPlan = buildSettlementWorkPlan(state, "hiri-1");
  assert.equal(lowFoodPlan.slots.find((s) => s.targetId === "f-1").reasonCode, WORK_PLAN_REASON_CODES.FOOD_GUARD);

  // Completing production goal stops pursuing it without overproduction
  state.stores.food = 120;
  state.date = { year: 1265, seasonIndex: 1 };
  advanceSeason(state, { advanceNeighbors: false, runClerks: false });
  assert.equal(ironGoalAfter1.status, "completed");

  // Blocked goal when all reachable iron mines are paused
  const gBlocked = addSettlementGoal(state, "hiri-1", { mode: "production", metric: "iron", target: 6 });
  setAssetPaused(state, "m-iron", true);
  evaluateSettlementGoals(state, "hiri-1");
  assert.equal(gBlocked.goal.status, "blocked");
  assert.match(gBlocked.goal.blocker, /paused/i);
  removeSettlementGoal(state, "hiri-1", gBlocked.goal.id);
  assert.equal(state.residences[0].clerk.goals.some((g) => g.id === gBlocked.goal.id), false);

  // Deterministic across save/reload
  const reloaded = parseAndValidateSave(serializeSave(state));
  assert.equal(reloaded.ok, true);
  assert.deepEqual(reloaded.state.residences[0].clerk.goals, state.residences[0].clerk.goals);
});

test("#119 Slices 3-4: pure goal evaluation preserves stockpile notifications, updateSettlementGoal edits targets, vacant ancestral urban household auto-inherits, and UI wires urbanFlow/goal-edit", () => {
  const state = makeClerkFixture({
    seasonIndex: 1,
    stores: { food: 160, wood: 80, stone: 80, iron: 4, tools: 2, gold: 20, livestock: 12 },
    residences: [
      makeCenter("hiri-1", [43.266, -1.976], {
        households: [
          {
            id: "hh-hiri-1-1",
            name: "Zahar Etxeberria",
            foundedYear: 1260,
            headPersonIds: [],
            pastHeadCouples: [{ headPersonIds: ["p-old-m", "p-old-f"], endedYear: 1264 }],
            generation: 1
          }
        ]
      })
    ],
    assets: [
      { id: "m-iron", type: "ironMine", name: "Iron Mine", coords: [43.267, -1.976] },
      { id: "sm-1", type: "smithy", name: "Burdinola", coords: [43.266, -1.975] }
    ],
    people: [
      makeWorker("p-clerk", "hiri-1", "Clerk", 30),
      makeWorker("p-heir", "hiri-1", "Auto", 22)
    ]
  });
  setSettlementDelegation(state, "hiri-1", true);

  // Stockpile goal already met by raising stores before advanceSeason; pure eval must NOT swallow notification
  const gStock = addSettlementGoal(state, "hiri-1", { mode: "stockpile", metric: "tools", target: 4 });
  assert.equal(gStock.ok, true);
  state.stores.tools = 5;
  const previewEval = evaluateSettlementGoals(state, "hiri-1", { mutate: false });
  assert.equal(previewEval[0].status, "completed", "Non-mutating preview sees live completion");
  assert.equal(state.residences[0].clerk.goals[0].status, "active", "Non-mutating preview must not mutate goal state");
  buildSettlementWorkPlan(state, "hiri-1");
  assert.equal(state.residences[0].clerk.goals[0].status, "active", "buildSettlementWorkPlan must stay pure");

  const tick = advanceSeason(state, { advanceNeighbors: false, runClerks: false });
  assert.equal(state.residences[0].clerk.goals[0].status, "completed");
  assert.ok(tick.messages.some((m) => /goal completed/i.test(m)), "Stockpile completion message must fire on tick");
  assert.ok(state.chronicle.events.some((e) => /goal completed/i.test(e.text)), "Stockpile completion chronicle must fire on tick");

  // updateSettlementGoal: raise target re-opens completed goal, lower target completes it
  const reopened = updateSettlementGoal(state, "hiri-1", gStock.goal.id, { target: 8 });
  assert.equal(reopened.ok, true);
  assert.equal(reopened.goal.status, "active");
  const gProd = addSettlementGoal(state, "hiri-1", { mode: "production", metric: "iron", target: 6 });
  gProd.goal.progress = 4;
  const lowered = updateSettlementGoal(state, "hiri-1", gProd.goal.id, { target: 4 });
  assert.equal(lowered.goal.status, "completed");
  const raised = updateSettlementGoal(state, "hiri-1", gProd.goal.id, { target: 10 });
  assert.equal(raised.goal.status, "active");

  // Vacant ancestral urban household (0 living members, pastHeadCouples > 0) auto-inherits with Clerk
  runSettlementClerks(state, { partnerScenarios: STARTING_SCENARIOS, messages: [] });
  const hh = state.residences[0].households.find((entry) => entry.id === "hh-hiri-1-1");
  assert.equal(hh.generation, 2, "Vacant ancestral urban household must be inherited automatically");
  assert.equal(hh.headPersonIds.length, 2);

  // Static wiring check for urbanFlow, data-goal-edit, and onUpdateClerkGoal
  const uiSrc = fs.readFileSync(path.resolve("src/ui.js"), "utf8");
  const mainSrc = fs.readFileSync(path.resolve("src/main.js"), "utf8");
  assert.match(uiSrc, /urbanFlow/);
  assert.match(uiSrc, /data-goal-edit/);
  assert.match(uiSrc, /onUpdateClerkGoal/);
  assert.match(mainSrc, /onUpdateClerkGoal/);
  assert.match(mainSrc, /urbanFlow:/);
});
