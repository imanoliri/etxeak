import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { isOccupationUnlocked } from "../src/eras.js";
import {
  ETXE_RADIUS_KM,
  HERRI_CAPACITY,
  HERRI_HOUSEHOLD_CAP,
  HERRI_RADIUS_KM,
  HIRI_CAPACITY,
  HIRI_HOUSEHOLD_CAP,
  HIRI_RADIUS_KM,
  getHerriSummary,
  getHiriSummary,
  getResidenceManagingCenter,
  haversineDistanceKm,
  resolveSettlementAssignments,
  setResidenceCenterOverride,
  toggleHiriPolicy
} from "../src/settlements.js";
import {
  WORK_PLAN_REASON_CODES,
  advanceSeason,
  buildFamilyWorkPlan,
  buildSettlementWorkPlan,
  createGame,
  setAssetPaused,
  setProjectPaused
} from "../src/simulation.js";
import { demolishBuilding } from "../src/demolition.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { loadAutosave, saveAutosave } from "../src/autosave.js";
import { ensureHeraldryState } from "../src/heraldry.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function makeWorker(id, residenceId, occupation = "Auto", age = 24, overrides = {}) {
  return {
    id,
    givenName: `W${id}`,
    surname: "Etxeberria",
    sex: "M",
    age,
    alive: true,
    residenceId,
    occupation,
    role: "member",
    ...overrides
  };
}

function makeBaseState({ year = 1265, seasonIndex = 0, stores, residences, assets = [], projects = [], people = [], includeNeighbors = false } = {}) {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors });
  state.date = { year, seasonIndex };
  state.stores = {
    food: 120,
    wood: 40,
    stone: 20,
    iron: 6,
    tools: 0,
    gold: 10,
    livestock: 0,
    renown: 0,
    ...(stores ?? {})
  };
  state.animals = [];
  state.residences = residences;
  state.assets = assets;
  state.projects = projects;
  state.roads = [];
  state.people = people;
  ensureHeraldryState(state);
  return state;
}

function activityWorkerPairs(summary) {
  const pairs = [];
  for (const act of summary.activities ?? []) {
    for (const workerId of act.workerIds ?? []) {
      pairs.push(`${act.targetType}:${act.targetId}:${workerId}`);
    }
  }
  return pairs.sort();
}

function planWorkerPairs(familyPlan) {
  const pairs = [];
  for (const plan of familyPlan.plans) {
    for (const slot of plan.slots) {
      if (slot.status === "filled") {
        pairs.push(`${slot.targetType}:${slot.targetId}:${slot.workerId}`);
      }
    }
  }
  return pairs.sort();
}

test("#119 Slice 1: isolated etxe work plan honors Food-Safe Hybrid Auto, manual locks, #116 paused sites, #115 mine weighting, and matches tick", () => {
  const base = [43.266, -1.976];
  const state = makeBaseState({
    seasonIndex: 0, // Spring
    stores: { food: 6, wood: 10, stone: 20, iron: 0, tools: 0 }, // Low food triggers food_guard
    residences: [
      { id: "etxe-1", name: "Isolated Etxe", coords: base, foundedYear: 1100, opened: true, capacity: 12 }
    ],
    assets: [
      { id: "f-1", type: "field", name: "Soroa", coords: [43.2665, -1.976], state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null } },
      { id: "m-stone", type: "mine", name: "Harrobia", coords: [43.2666, -1.9759] },
      { id: "m-iron", type: "ironMine", name: "Meategia", coords: [43.2667, -1.9758] },
      { id: "for-1", type: "forest", name: "Basoa", coords: [43.2668, -1.9757] }
    ],
    projects: [
      { id: "p-paused", type: "field", name: "Paused Field", coords: [43.2664, -1.9761], workRequired: 2, progress: 0, paused: true }
    ],
    people: [
      makeWorker("w-auto-1", "etxe-1", "Auto"),
      makeWorker("w-auto-2", "etxe-1", "Auto"),
      makeWorker("w-lock", "etxe-1", "Forestry")
    ]
  });

  // Pause stone mine? No, test iron need weighting with both active and low iron / high stone
  const plan = buildSettlementWorkPlan(state, "etxe-1");
  assert.ok(plan);
  assert.equal(plan.radiusKm, ETXE_RADIUS_KM);

  const fieldSlot = plan.slots.find((s) => s.targetId === "f-1");
  assert.equal(fieldSlot.status, "filled");
  assert.equal(fieldSlot.workerId, "w-auto-1");
  assert.equal(fieldSlot.reasonCode, WORK_PLAN_REASON_CODES.FOOD_GUARD);

  const forestSlot = plan.slots.find((s) => s.targetId === "for-1");
  assert.equal(forestSlot.status, "filled");
  assert.equal(forestSlot.workerId, "w-lock");
  assert.equal(forestSlot.reasonCode, WORK_PLAN_REASON_CODES.MANUAL_LOCK);

  const projectSlot = plan.slots.find((s) => s.targetId === "p-paused");
  assert.equal(projectSlot.status, "paused");
  assert.equal(projectSlot.reasonCode, WORK_PLAN_REASON_CODES.SITE_PAUSED);

  // w-auto-2 picks Miner -> iron mine due to low iron vs abundant stone
  const ironSlot = plan.slots.find((s) => s.targetId === "m-iron");
  assert.equal(ironSlot.status, "filled");
  assert.equal(ironSlot.workerId, "w-auto-2");
  assert.equal(ironSlot.reasonCode, WORK_PLAN_REASON_CODES.IRON_NEED);

  const stoneSlot = plan.slots.find((s) => s.targetId === "m-stone");
  assert.equal(stoneSlot.status, "vacant");
  assert.equal(stoneSlot.reasonCode, WORK_PLAN_REASON_CODES.VACANT_NO_LABOR);

  // Now pause iron mine -> w-auto-2 shifts to stone mine with stone_need reasonCode
  setAssetPaused(state, "m-iron", true);
  const afterPausePlan = buildSettlementWorkPlan(state, "etxe-1");
  assert.equal(afterPausePlan.slots.find((s) => s.targetId === "m-iron").reasonCode, WORK_PLAN_REASON_CODES.SITE_PAUSED);
  assert.equal(afterPausePlan.slots.find((s) => s.targetId === "m-stone").workerId, "w-auto-2");
  assert.equal(afterPausePlan.slots.find((s) => s.targetId === "m-stone").reasonCode, WORK_PLAN_REASON_CODES.STONE_NEED);

  // Tick matches preview exactly
  const summary = advanceSeason(state, { advanceNeighbors: false });
  assert.deepEqual(
    activityWorkerPairs(summary),
    planWorkerPairs(buildFamilyWorkPlan({ ...state, assets: state.assets, projects: state.projects, date: { year: 1265, seasonIndex: 0 }, stores: { food: 6, wood: 10, stone: 20, iron: 0, tools: 0 }, people: state.people, residences: state.residences }))
  );
  assert.equal(state.stores.stone, 22);
  assert.equal(state.stores.iron, 0);
  assert.equal(state.projects[0].progress, 0);
});

test("#119 Slice 1: herri shares workers across member etxeak before Era 3 and hiri keeps Clerk gated at Era 3", () => {
  const herriState = makeBaseState({
    year: 1205, // Era 2: Clerk locked, shared herri work active
    residences: [
      { id: "herri-1", tier: "herri", name: "Goiko Herri", coords: [43.266, -1.976], foundedYear: 1200, opened: true, capacity: HERRI_CAPACITY, householdCap: HERRI_HOUSEHOLD_CAP, influenceRadiusKm: HERRI_RADIUS_KM },
      { id: "etxe-a", name: "Etxe A", coords: [43.275, -1.976], foundedYear: 1201, opened: true, capacity: 8 }, // ~1.0 km north
      { id: "etxe-b", name: "Etxe B", coords: [43.257, -1.976], foundedYear: 1202, opened: true, capacity: 8 }  // ~1.0 km south
    ],
    assets: [
      { id: "a-south", type: "forest", name: "South Wood", coords: [43.249, -1.976] } // ~0.9 km south of etxe-b, ~1.9 km from herri
    ],
    people: [
      makeWorker("w-north", "etxe-a", "Auto") // shares herri pool with etxe-b!
    ]
  });

  assert.equal(isOccupationUnlocked(herriState, "Clerk"), false);
  const herriSummary = getHerriSummary(herriState, herriState.residences[0]);
  assert.equal(herriSummary.unifiedEtxeak.length, 2);
  assert.equal(herriSummary.worksites.length, 1);

  const herriPlan = buildSettlementWorkPlan(herriState, "herri-1");
  assert.equal(herriPlan.slots.find((s) => s.targetId === "a-south").workerId, "w-north");
  const herriTick = advanceSeason(herriState, { advanceNeighbors: false });
  assert.deepEqual(activityWorkerPairs(herriTick), ["asset:a-south:w-north"]);
  assert.equal(herriState.stores.wood, 42);

  // Era 3 Hiri (5.5 km) with Clerk & Ironworks Ordinance smithy
  const hiriState = makeBaseState({
    year: 1265,
    stores: { food: 120, wood: 20, stone: 20, iron: 6, tools: 0, gold: 10 },
    residences: [
      { id: "hiri-1", tier: "hiri", name: "Tolosa Hiri", coords: [43.266, -1.976], foundedYear: 1260, opened: true, capacity: HIRI_CAPACITY, householdCap: HIRI_HOUSEHOLD_CAP, influenceRadiusKm: HIRI_RADIUS_KM, policies: [] },
      { id: "etxe-1", name: "Outskirts", coords: [43.296, -1.976], foundedYear: 1261, opened: true, capacity: 8 } // ~3.3 km north
    ],
    assets: [
      { id: "sm-1", type: "smithy", name: "Burdinola", coords: [43.240, -1.976] } // ~2.9 km south of hiri, ~6.2 km from etxe-1
    ],
    people: [
      makeWorker("w-clerk", "hiri-1", "Clerk"),
      makeWorker("w-smith", "etxe-1", "Smith")
    ]
  });

  assert.equal(isOccupationUnlocked(hiriState, "Clerk"), true);
  assert.equal(toggleHiriPolicy(hiriState, "hiri-1", "ironworks-ordinance").enabled, true);
  const hiriSummary = getHiriSummary(hiriState, hiriState.residences[0]);
  assert.equal(hiriSummary.clerks, 1);
  assert.equal(hiriSummary.memberEtxeak.length, 1);
  assert.equal(hiriSummary.worksites.length, 1);

  const hiriPlan = buildSettlementWorkPlan(hiriState, "hiri-1");
  const clerkPlan = hiriPlan.workerPlans.find((w) => w.personId === "w-clerk");
  assert.equal(clerkPlan.reasonCode, WORK_PLAN_REASON_CODES.MANUAL_NON_SITE_ROLE);
  assert.equal(hiriPlan.slots.find((s) => s.targetId === "sm-1").workerId, "w-smith");

  const hiriTick = advanceSeason(hiriState, { advanceNeighbors: false });
  assert.deepEqual(activityWorkerPairs(hiriTick), ["asset:sm-1:w-smith"]);
  assert.equal(hiriState.stores.tools, 2);
});

test("#119 Slice 1: overlap resolution uses nearest -> tier (hiri > herri) -> foundedYear -> id and ignores unopened centers", () => {
  // 1. Nearest wins even if farther center is higher tier (hiri)
  const nearState = makeBaseState({
    residences: [
      { id: "hiri-west", tier: "hiri", name: "West Hiri", coords: [43.266, -2.010], foundedYear: 1260, opened: true, influenceRadiusKm: 5.5 }, // ~2.75 km west of border
      { id: "herri-east", tier: "herri", name: "East Herri", coords: [43.266, -1.960], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 }, // ~1.30 km east of border
      { id: "etxe-border", name: "Border Etxe", coords: [43.266, -1.976], foundedYear: 1230, opened: true },
      { id: "herri-unopened", tier: "herri", name: "Closed Herri", coords: [43.266, -1.9761], foundedYear: 1200, opened: false, influenceRadiusKm: 3.0 }
    ]
  });
  const borderAssign = getResidenceManagingCenter(nearState, "etxe-border");
  assert.equal(borderAssign.centerId, "herri-east");
  assert.equal(borderAssign.reason, "overlap_tiebreak");
  assert.equal(borderAssign.eligibleCenters.length, 2); // unopened excluded

  // 2. Equidistant tie-break: hiri > herri
  const tierTieState = makeBaseState({
    residences: [
      { id: "a-herri", tier: "herri", name: "Alpha Herri", coords: [43.266, -1.996], foundedYear: 1200, opened: true, influenceRadiusKm: 3.0 },
      { id: "z-hiri", tier: "hiri", name: "Zeta Hiri", coords: [43.266, -1.956], foundedYear: 1265, opened: true, influenceRadiusKm: 5.5 },
      { id: "etxe-mid", name: "Mid Etxe", coords: [43.266, -1.976], foundedYear: 1266, opened: true }
    ]
  });
  assert.equal(getResidenceManagingCenter(tierTieState, "etxe-mid").centerId, "z-hiri");

  // 3. Equidistant same-tier tie-break: foundedYear ascending
  const yearTieState = makeBaseState({
    residences: [
      { id: "a-new", tier: "herri", name: "Newer", coords: [43.266, -1.996], foundedYear: 1250, opened: true, influenceRadiusKm: 3.0 },
      { id: "z-old", tier: "herri", name: "Older", coords: [43.266, -1.956], foundedYear: 1210, opened: true, influenceRadiusKm: 3.0 },
      { id: "etxe-mid", name: "Mid Etxe", coords: [43.266, -1.976], foundedYear: 1260, opened: true }
    ]
  });
  assert.equal(getResidenceManagingCenter(yearTieState, "etxe-mid").centerId, "z-old");

  // 4. Equidistant same-tier same-year tie-break: id ascending
  const idTieState = makeBaseState({
    residences: [
      { id: "herri-b", tier: "herri", name: "B", coords: [43.266, -1.996], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "herri-a", tier: "herri", name: "A", coords: [43.266, -1.956], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "etxe-mid", name: "Mid Etxe", coords: [43.266, -1.976], foundedYear: 1260, opened: true }
    ]
  });
  assert.equal(getResidenceManagingCenter(idTieState, "etxe-mid").centerId, "herri-a");

  // Overlapping herri summaries must NOT double-list member houses or overlapping worksites
  idTieState.assets = [{ id: "shared-wood", type: "forest", name: "Shared Forest", coords: [43.266, -1.976] }];
  const sA = getHerriSummary(idTieState, idTieState.residences[1]);
  const sB = getHerriSummary(idTieState, idTieState.residences[0]);
  assert.equal(sA.unifiedEtxeak.length, 1);
  assert.equal(sB.unifiedEtxeak.length, 0);
  assert.equal(sA.worksites.length, 1);
  assert.equal(sB.worksites.length, 0);
});

test("#119 Slice 1: manual center override supports reassign, independent, reset, out-of-range reject, and demolition cleanup", () => {
  const state = makeBaseState({
    residences: [
      { id: "hiri-west", tier: "hiri", name: "West Hiri", coords: [43.266, -2.010], foundedYear: 1260, opened: true, influenceRadiusKm: 5.5 },
      { id: "herri-east", tier: "herri", name: "East Herri", coords: [43.266, -1.960], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "herri-far", tier: "herri", name: "Far Herri", coords: [43.400, -2.200], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "etxe-border", name: "Border Etxe", coords: [43.266, -1.976], foundedYear: 1230, opened: true }
    ]
  });

  // Default is nearer East Herri
  assert.equal(getResidenceManagingCenter(state, "etxe-border").centerId, "herri-east");

  // Override to covering West Hiri
  assert.equal(setResidenceCenterOverride(state, "etxe-border", "hiri-west").ok, true);
  let info = getResidenceManagingCenter(state, "etxe-border");
  assert.equal(info.centerId, "hiri-west");
  assert.equal(info.isOverride, true);
  assert.equal(info.reason, "manual_override");

  // Reject out-of-range center
  assert.equal(setResidenceCenterOverride(state, "etxe-border", "herri-far").ok, false);
  assert.equal(getResidenceManagingCenter(state, "etxe-border").centerId, "hiri-west");

  // Reject center-to-center override
  assert.equal(setResidenceCenterOverride(state, "herri-east", "hiri-west").ok, false);

  // Set independent self-managed
  assert.equal(setResidenceCenterOverride(state, "etxe-border", "etxe-border").ok, true);
  info = getResidenceManagingCenter(state, "etxe-border");
  assert.equal(info.centerId, "etxe-border");
  assert.equal(info.reason, "manual_override_independent");

  // Reassign back to West Hiri, then demolish empty West Hiri -> override cleared cleanly
  assert.equal(setResidenceCenterOverride(state, "etxe-border", "hiri-west").ok, true);
  assert.equal(demolishBuilding(state, "residence", "hiri-west").ok, true);
  assert.equal(state.residences.find((r) => r.id === "etxe-border").managedByCenterId, undefined);
  assert.equal(getResidenceManagingCenter(state, "etxe-border").centerId, "herri-east");

  // Reset to auto explicitly
  assert.equal(setResidenceCenterOverride(state, "etxe-border", "etxe-border").ok, true);
  assert.equal(setResidenceCenterOverride(state, "etxe-border", null).ok, true);
  assert.equal(state.residences.find((r) => r.id === "etxe-border").managedByCenterId, undefined);
});

test("#119 Slice 1: independent neighbor families are never included or managed by player centers", () => {
  const state = makeBaseState({
    includeNeighbors: true,
    residences: [
      { id: "hiri-1", tier: "hiri", name: "Player Hiri", coords: [43.266, -1.976], foundedYear: 1260, opened: true, influenceRadiusKm: 5.5 }
    ],
    assets: [],
    people: [makeWorker("pw-1", "hiri-1", "Auto")]
  });

  // Put a neighbor right on top of the player Hiri
  const neighbor = state.neighbors[0];
  neighbor.residences[0].coords = [43.2665, -1.976];
  neighbor.assets.push({
    id: "n-asset-inside",
    type: "forest",
    name: "Neighbor Forest",
    coords: [43.2666, -1.976]
  });
  const neighborSnapshot = JSON.stringify(neighbor);
  assert.ok(haversineDistanceKm(state.residences[0].coords, neighbor.residences[0].coords) < 0.5);

  const assignments = resolveSettlementAssignments(state);
  assert.equal(assignments.residenceAssignments.has(neighbor.residences[0].id), false);
  assert.equal(assignments.assetCenterById.has("n-asset-inside"), false);
  assert.equal(setResidenceCenterOverride(state, neighbor.residences[0].id, "hiri-1").ok, false);

  const plan = buildSettlementWorkPlan(state, "hiri-1");
  assert.equal(plan.slots.some((s) => s.targetId === "n-asset-inside"), false);
  assert.equal(plan.workerPlans.some((w) => w.personId.startsWith("n-")), false);

  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(JSON.stringify(state.neighbors[0]), neighborSnapshot);
});

test("#119 Slice 1: multi-center preview === seasonal tick parity across all 4 seasons with zero duplicate bookings", () => {
  const state = makeBaseState({
    year: 1270,
    seasonIndex: 0,
    stores: { food: 120, wood: 50, stone: 10, iron: 2, tools: 0, gold: 10 },
    residences: [
      { id: "hiri-w", tier: "hiri", name: "West Hiri", coords: [43.266, -2.010], foundedYear: 1260, opened: true, influenceRadiusKm: 5.5 },
      { id: "herri-e", tier: "herri", name: "East Herri", coords: [43.266, -1.960], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "etxe-border", name: "Border Etxe", coords: [43.266, -1.976], foundedYear: 1230, opened: true },
      { id: "etxe-iso", name: "Solo Etxe", coords: [43.360, -2.100], foundedYear: 1240, opened: true }
    ],
    assets: [
      { id: "w-field", type: "field", name: "West Field", coords: [43.266, -2.005], state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null } },
      { id: "shared-iron", type: "ironMine", name: "Shared Iron", coords: [43.266, -1.982] },
      { id: "shared-stone", type: "mine", name: "Shared Stone", coords: [43.2665, -1.978] },
      { id: "e-forest", type: "forest", name: "East Wood", coords: [43.266, -1.958] },
      { id: "e-paused", type: "forest", name: "Paused Wood", coords: [43.267, -1.958], paused: true },
      { id: "iso-pasture", type: "pasture", name: "Solo Pasture", coords: [43.3605, -2.100] }
    ],
    projects: [
      { id: "proj-e", type: "field", name: "East Project", coords: [43.265, -1.959], workRequired: 5, progress: 0 }
    ],
    people: [
      makeWorker("hw-1", "hiri-w", "Auto"),
      makeWorker("hw-2", "hiri-w", "Miner"),
      makeWorker("ew-1", "etxe-border", "Auto"),
      makeWorker("ew-2", "herri-e", "Auto"),
      makeWorker("ew-3", "herri-e", "Forestry"),
      makeWorker("iw-1", "etxe-iso", "Auto")
    ]
  });

  for (let s = 0; s < 4; s += 1) {
    const familyPlan = buildFamilyWorkPlan(state);

    // Zero duplicate bookings across all centers
    const seenWorkers = new Set();
    const seenAssets = new Set();
    for (const plan of familyPlan.plans) {
      for (const slot of plan.slots) {
        if (slot.targetType === "asset") {
          assert.equal(seenAssets.has(slot.targetId), false, `Asset ${slot.targetId} booked twice`);
          seenAssets.add(slot.targetId);
        }
        if (slot.status === "filled") {
          assert.equal(seenWorkers.has(slot.workerId), false, `Worker ${slot.workerId} booked twice`);
          seenWorkers.add(slot.workerId);
        }
      }
    }

    const expectedPairs = planWorkerPairs(familyPlan);
    const summary = advanceSeason(state, { advanceNeighbors: false });
    const actualPairs = activityWorkerPairs(summary);
    assert.deepEqual(actualPairs, expectedPairs, `Preview !== tick in season ${summary.season}`);
  }
});

test("#119 Slice 1: save/reload and autosave preserve managedByCenterId and deterministic work plans", () => {
  const state = makeBaseState({
    residences: [
      { id: "hiri-west", tier: "hiri", name: "West Hiri", coords: [43.266, -2.010], foundedYear: 1260, opened: true, influenceRadiusKm: 5.5 },
      { id: "herri-east", tier: "herri", name: "East Herri", coords: [43.266, -1.960], foundedYear: 1220, opened: true, influenceRadiusKm: 3.0 },
      { id: "etxe-border", name: "Border Etxe", coords: [43.266, -1.976], foundedYear: 1230, opened: true }
    ],
    assets: [
      { id: "shared-mine", type: "ironMine", name: "Iron Deposit", coords: [43.266, -1.982] },
      { id: "e-wood", type: "forest", name: "East Forest", coords: [43.266, -1.958] }
    ],
    people: [
      makeWorker("w-1", "etxe-border", "Auto"),
      makeWorker("w-2", "herri-east", "Auto")
    ]
  });

  setResidenceCenterOverride(state, "etxe-border", "hiri-west");
  const planBefore = buildSettlementWorkPlan(state, "hiri-west");
  const raw = serializeSave(state, { exportedAt: "2026-12-26T00:00:00.000Z" });
  const parsed = parseAndValidateSave(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.residences.find((r) => r.id === "etxe-border").managedByCenterId, "hiri-west");

  const planAfter = buildSettlementWorkPlan(parsed.state, "hiri-west");
  assert.deepEqual(planAfter.slots, planBefore.slots);
  assert.deepEqual(planAfter.workerPlans, planBefore.workerPlans);

  const storage = createMemoryStorage();
  assert.equal(saveAutosave(state, storage).ok, true);
  const autoLoaded = loadAutosave(storage);
  assert.equal(autoLoaded.ok, true);
  assert.equal(autoLoaded.state.residences.find((r) => r.id === "etxe-border").managedByCenterId, "hiri-west");

  // Determinism across 4 seasonal ticks
  for (let i = 0; i < 4; i += 1) {
    advanceSeason(state, { advanceNeighbors: false });
    advanceSeason(parsed.state, { advanceNeighbors: false });
  }
  assert.deepEqual(parsed.state, state);

  // Invalid managedByCenterId rejected by save validation
  const bad = JSON.parse(raw);
  bad.state.residences[2].managedByCenterId = 12345;
  assert.equal(parseAndValidateSave(JSON.stringify(bad)).ok, false);
});
