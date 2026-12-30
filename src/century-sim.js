// Pure-domain fast seeded 100-year village simulator & causal tracer (#130).
// Uses Etxeak's real simulation, settlement, household, and Era 3 Clerk engines.
// Zero DOM or Leaflet dependencies.

import { STARTING_SCENARIOS } from "./scenarios.js";
import { getEraInfo } from "./eras.js";
import { ensureSettlementHouseholds, getResidenceTier, getUrbanHouseholdStatus } from "./settlements.js";
import { getEligibleEtxeFounders, getEtxeParentCoupleStatus } from "./households.js";
import {
  addSettlementGoal,
  addSettlementPriority,
  setSettlementDelegation,
  updateSettlementClerkPolicy
} from "./clerk.js";
import {
  advanceSeason,
  canWork,
  createGame,
  getCurrentSeason,
  getLivingPeople,
  getPopulation,
  getResidenceCapacity,
  getResidencePopulation,
  isSitePaused,
  setOccupation
} from "./simulation.js";

export const CENTURY_START_YEAR = 1260;
export const DEFAULT_CENTURY_YEARS = 100;

export const CLERK_STRATEGIES = Object.freeze([
  {
    id: "proposal_only",
    name: "Hands-Off (No Clerk)",
    shortLabel: "Hands-Off",
    color: "#8c5a4f",
    delegationEnabled: false,
    reservePreset: "balanced",
    conserveOnlyHeir: true,
    priorities: [],
    goals: [],
    summary: "Clerk delegation stays off (proposal-only). Shows generational drift and idle sites without autonomous stewardship."
  },
  {
    id: "balanced_steward",
    name: "Balanced Steward",
    shortLabel: "Balanced",
    color: "#2d5f3e",
    delegationEnabled: true,
    reservePreset: "balanced",
    conserveOnlyHeir: true,
    priorities: [],
    goals: [],
    summary: "Standard Balanced reserve floor (2× food + basics), sole-heir conservation on, no forced industry rush."
  },
  {
    id: "conservative_granary",
    name: "Conservative Granary",
    shortLabel: "Granary",
    color: "#465878",
    delegationEnabled: true,
    reservePreset: "conservative",
    conserveOnlyHeir: true,
    priorities: ["secure_food"],
    goals: [],
    summary: "High reserve floor (3× food, 16 wood, 12 stone, 5 livestock) plus persistent Secure Food priority."
  },
  {
    id: "iron_rush",
    name: "Iron Fever (Aggressive)",
    shortLabel: "Iron Fever",
    color: "#b3541e",
    delegationEnabled: true,
    reservePreset: "balanced",
    conserveOnlyHeir: false,
    priorities: ["focus_iron"],
    lockedRoles: { Miner: 2, Smith: 1 },
    goals: [
      { mode: "production", metric: "iron", target: 300 },
      { mode: "production", metric: "tools", target: 150 }
    ],
    summary: "Locks 2 Miners and 1 Smith, disables sole-heir conservation, and pushes iron & tool goals. Surges early in iron and tools, then risks wood/food crunches and household collapse as the parish fills."
  },
  {
    id: "rapid_expansion",
    name: "Land & Hearths Rush",
    shortLabel: "Expansion",
    color: "#7d4f8a",
    delegationEnabled: true,
    reservePreset: "balanced",
    conserveOnlyHeir: false,
    priorities: ["grow_households"],
    goals: [
      { mode: "production", metric: "households", target: 12 }
    ],
    summary: "Disables sole-heir conservation and pushes rapid household founding. Expands early, risking lineage bottlenecks later."
  }
]);

export const CLERK_STRATEGY_BY_ID = Object.freeze(
  Object.fromEntries(CLERK_STRATEGIES.map((strategy) => [strategy.id, strategy]))
);

export const HOUSEHOLD_LOSS_CAUSES = Object.freeze({
  sole_heir_spent_on_expansion: {
    id: "sole_heir_spent_on_expansion",
    label: "Heir spent on expansion",
    shortLabel: "Heir spent",
    color: "#b3541e",
    explanation: "With sole-heir conservation disabled, the Clerk spent an eligible founder opening a new hearth or urban marriage shortly before this aging house needed a successor."
  },
  reserve_floor_blocked_marriage: {
    id: "reserve_floor_blocked_marriage",
    label: "Reserve floor blocked marriage",
    shortLabel: "Reserve lock",
    color: "#465878",
    explanation: "An eligible heir existed, but the Clerk's reserve floor prevented spending resources on the marriage payment."
  },
  housing_capacity_full: {
    id: "housing_capacity_full",
    label: "Housing capacity full",
    shortLabel: "House full",
    color: "#8a6c2f",
    explanation: "No free residential slot or legal relocation target was available to move the inheriting couple in."
  },
  food_shortage_collapse: {
    id: "food_shortage_collapse",
    label: "Food shortage collapse",
    shortLabel: "Famine",
    color: "#a8332c",
    explanation: "Repeated seasonal food shortages drove elevated mortality and suppressed births until the household stalled or emptied."
  },
  clerk_disabled_or_absent: {
    id: "clerk_disabled_or_absent",
    label: "No active Clerk",
    shortLabel: "No Clerk",
    color: "#8c5a4f",
    explanation: "Delegation was off or no working-age Clerk was staffed to arrange succession when the previous couple ended."
  },
  no_eligible_male_heir: {
    id: "no_eligible_male_heir",
    label: "No eligible male heir",
    shortLabel: "No heir",
    color: "#5f5266",
    explanation: "Zero unmarried working-age male heirs existed anywhere in the family when succession came due."
  }
});

export const IRON_MINE_IDLE_CAUSES = Object.freeze({
  mine_paused: {
    id: "mine_paused",
    label: "Mine paused",
    shortLabel: "Paused",
    color: "#777c82",
    explanation: "The iron mine site was manually paused."
  },
  food_guard_preemption: {
    id: "food_guard_preemption",
    label: "Food safety preemption",
    shortLabel: "Food guard",
    color: "#a8332c",
    explanation: "Low food stores triggered Food-Safe Hybrid Auto (or seasonal sowing/harvest priority) to pull workers off mining."
  },
  construction_preemption: {
    id: "construction_preemption",
    label: "Construction preemption",
    shortLabel: "Building",
    color: "#a45334",
    explanation: "Active construction projects drew Auto workers away to Builder roles."
  },
  stone_need_outbid_iron: {
    id: "stone_need_outbid_iron",
    label: "Stone mine outbid iron",
    shortLabel: "Stone need",
    color: "#626d78",
    explanation: "Miners staffed the stone quarry instead because stone looked scarcer than iron minus smithy demand."
  },
  clerk_priority_redirected: {
    id: "clerk_priority_redirected",
    label: "Clerk priority redirected",
    shortLabel: "Priority",
    color: "#465878",
    explanation: "Active Clerk priority or goal boosted non-mining work (food, timber, or smithing) over ore extraction."
  },
  no_miner_in_reach: {
    id: "no_miner_in_reach",
    label: "No free worker in reach",
    shortLabel: "No worker",
    color: "#6f5d52",
    explanation: "All reachable working-age residents were occupied elsewhere, serving as Clerk, or the local population shrank."
  },
  no_iron_mine_built: {
    id: "no_iron_mine_built",
    label: "No iron mine built",
    shortLabel: "Not built",
    color: "#9a8f7a",
    explanation: "The settlement has no completed iron mine yet."
  }
});

export const DEFAULT_VILLAGE_PROFILE = Object.freeze({
  id: "lean_era3_parish",
  startingStores: { food: 34, wood: 18, stone: 14, livestock: 5, iron: 1, tools: 1, gold: 4 },
  hubCapacity: 12,
  satelliteCount: 2,
  maxRuralEtxeak: 4,
  maxFoodSites: 4,
  includeStoneMine: true,
  includeSmithy: true,
  includeExtraClerk: true,
  autoReplaceClerk: true
});

function mixSeed(seed, salt = 0) {
  let x = (Math.trunc(Number(seed)) ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) || 1;
}

function roundCoord(value) {
  return Number(value.toFixed(5));
}

function getBaseScenario(baseScenarioId, scenarios = STARTING_SCENARIOS) {
  if (baseScenarioId) {
    const found = scenarios.find((s) => s.id === baseScenarioId);
    if (found) return found;
  }
  return scenarios[0];
}

function getActiveReasonValues(workPlan) {
  const counts = {};
  if (!workPlan?.autoReasonCodes) return counts;
  for (const code of workPlan.autoReasonCodes.values()) {
    counts[code] = (counts[code] ?? 0) + 1;
  }
  return counts;
}

function getClerkReports(clerkResults) {
  if (!Array.isArray(clerkResults)) return [];
  return clerkResults.map((entry) => entry?.report).filter(Boolean);
}

/**
 * Pure deterministic Era 3 village builder grounded in a real STARTING_SCENARIOS valley.
 * Never mutates global scenario templates.
 */
export function createEra3VillageState({
  baseScenarioId = "irizar-etxezarreta",
  seed = CENTURY_START_YEAR,
  strategyId = "balanced_steward",
  villageProfile = null,
  includeNeighbors = false,
  includeFinds = true,
  scenarios = STARTING_SCENARIOS,
  startYear = CENTURY_START_YEAR
} = {}) {
  const base = getBaseScenario(baseScenarioId, scenarios);
  const strategy = CLERK_STRATEGY_BY_ID[strategyId] ?? CLERK_STRATEGY_BY_ID.balanced_steward;
  const profile = {
    ...DEFAULT_VILLAGE_PROFILE,
    ...(villageProfile ?? {}),
    startingStores: {
      ...DEFAULT_VILLAGE_PROFILE.startingStores,
      ...(villageProfile?.startingStores ?? {})
    }
  };

  const scenarioClone = JSON.parse(JSON.stringify(base));
  scenarioClone.seed = mixSeed(seed, 0);
  scenarioClone.stores = {
    ...scenarioClone.stores,
    ...profile.startingStores
  };

  const state = createGame(scenarioClone, { includeNeighbors, includeFinds, scenarios });
  state.date.year = startYear;
  state.date.seasonIndex = 0;

  const hub = state.residences[0];
  hub.tier = "herri";
  hub.capacity = profile.hubCapacity;
  hub.foundedYear = startYear;
  hub.openedYear = startYear;

  const surnameRoot = String(base.familyName ?? "Etxe").split(" ")[0];
  const kinSurnames = base.kinSurnames?.length ? base.kinSurnames : ["Etxeberria", "Agirre", "Lasa"];

  // Set existing founding residents to born before startYear so Chronicles/demography stay coherent.
  for (const person of state.people) {
    person.bornYear = startYear - person.age;
    if (person.role === "head") {
      person.headOfResidenceId = hub.id;
    }
  }
  ensureSettlementHouseholds(state, hub);

  // Add satellite opened rural etxeak with aging parent couples so succession is live from decade 1.
  const satelliteOffsets = [
    { name: `${surnameRoot} Goikoa`, dLat: 0.0055, dLon: -0.0045, fatherAge: 45, motherAge: 39, sonAge: 14, daughterAge: 9 },
    { name: `${surnameRoot} Behekoa`, dLat: -0.005, dLon: -0.0048, fatherAge: 47, motherAge: 40, sonAge: 11, daughterAge: null }
  ];
  const satCount = Math.max(0, Math.min(satelliteOffsets.length, profile.satelliteCount));
  for (let i = 0; i < satCount; i += 1) {
    const spec = satelliteOffsets[i];
    const satId = `etxe-${state.counters.residence++}`;
    const fatherId = `p${state.counters.person++}`;
    const motherId = `p${state.counters.person++}`;
    const sonId = `p${state.counters.person++}`;
    const headPersonIds = [fatherId, motherId];
    state.residences.push({
      id: satId,
      name: spec.name,
      coords: [roundCoord(hub.coords[0] + spec.dLat), roundCoord(hub.coords[1] + spec.dLon)],
      foundedYear: startYear - 18,
      opened: true,
      openedYear: startYear - 18,
      headPersonIds,
      capacity: 8,
      heraldry: JSON.parse(JSON.stringify(hub.heraldry))
    });
    state.people.push(
      {
        id: fatherId,
        givenName: i === 0 ? "Lope" : "Orti",
        surname: surnameRoot,
        sex: "M",
        age: spec.fatherAge,
        bornYear: startYear - spec.fatherAge,
        role: "head",
        occupation: "Auto",
        alive: true,
        residenceId: satId,
        headOfResidenceId: satId,
        spouseId: motherId
      },
      {
        id: motherId,
        givenName: i === 0 ? "Sancha" : "Toda",
        surname: kinSurnames[i % kinSurnames.length],
        sex: "F",
        age: spec.motherAge,
        bornYear: startYear - spec.motherAge,
        role: "head",
        occupation: "Auto",
        alive: true,
        residenceId: satId,
        headOfResidenceId: satId,
        spouseId: fatherId
      },
      {
        id: sonId,
        givenName: i === 0 ? "Gartzea" : "Ximeno",
        surname: surnameRoot,
        sex: "M",
        age: spec.sonAge,
        bornYear: startYear - spec.sonAge,
        role: "child",
        occupation: spec.sonAge >= 12 ? "Auto" : "Unassigned",
        alive: true,
        residenceId: satId,
        parentIds: [fatherId, motherId]
      }
    );
    if (spec.daughterAge !== null) {
      const dId = `p${state.counters.person++}`;
      state.people.push({
        id: dId,
        givenName: "Urraka",
        surname: surnameRoot,
        sex: "F",
        age: spec.daughterAge,
        bornYear: startYear - spec.daughterAge,
        role: "child",
        occupation: "Unassigned",
        alive: true,
        residenceId: satId,
        parentIds: [fatherId, motherId]
      });
    }
  }

  // Ensure realistic Era 3 industrial assets inside reach of the village hub.
  if (!state.assets.some((a) => a.type === "ironMine")) {
    state.assets.push({
      id: `a${state.counters.asset++}`,
      type: "ironMine",
      name: `${base.placeName.split("·")[0].trim()} iron mine`,
      coords: [roundCoord(hub.coords[0] + 0.004), roundCoord(hub.coords[1] + 0.0042)],
      residenceId: hub.id,
      state: {}
    });
  }
  if (profile.includeStoneMine && !state.assets.some((a) => a.type === "mine")) {
    state.assets.push({
      id: `a${state.counters.asset++}`,
      type: "mine",
      name: `${base.placeName.split("·")[0].trim()} stone quarry`,
      coords: [roundCoord(hub.coords[0] - 0.0038), roundCoord(hub.coords[1] - 0.004)],
      residenceId: hub.id,
      state: {}
    });
  }
  if (profile.includeSmithy && !state.assets.some((a) => a.type === "smithy")) {
    state.assets.push({
      id: `a${state.counters.asset++}`,
      type: "smithy",
      name: `${base.placeName.split("·")[0].trim()} burdinola`,
      coords: [roundCoord(hub.coords[0] - 0.0022), roundCoord(hub.coords[1] + 0.003)],
      residenceId: hub.id,
      state: {}
    });
  }

  let clerkId = null;
  if (profile.includeExtraClerk) {
    clerkId = `p${state.counters.person++}`;
    state.people.push({
      id: clerkId,
      givenName: "Bela",
      surname: "Eskribau",
      sex: "M",
      age: 28,
      bornYear: startYear - 28,
      role: "adult",
      occupation: "Clerk",
      alive: true,
      residenceId: hub.id
    });
  }

  // Keep non-Clerk workers on Food-Safe Hybrid Auto so strategies reflect Clerk policy fairly.
  for (const person of state.people) {
    if (person.id === clerkId) continue;
    if (person.alive && canWork(person)) {
      setOccupation(state, person.id, "Auto");
    }
  }

  // Apply the strategy through Etxeak's real Clerk API.
  setSettlementDelegation(state, hub.id, Boolean(strategy.delegationEnabled));
  updateSettlementClerkPolicy(state, hub.id, {
    reservePreset: strategy.reservePreset,
    conserveOnlyHeir: strategy.conserveOnlyHeir,
    maxRuralEtxeak: profile.maxRuralEtxeak ?? null,
    maxFoodSites: profile.maxFoodSites ?? null
  });
  for (const prioKind of strategy.priorities) {
    addSettlementPriority(state, hub.id, prioKind, { expiresYear: startYear + 120 });
  }
  for (const goal of strategy.goals) {
    addSettlementGoal(state, hub.id, goal);
  }
  if (strategy.lockedRoles) {
    maintainLockedRoles(state, strategy.lockedRoles, clerkId);
  }

  return state;
}

function maintainLockedRoles(state, lockedRoles, clerkId = null) {
  if (!lockedRoles) return;
  const workers = getLivingPeople(state).filter((p) => canWork(p) && p.id !== clerkId && p.occupation !== "Clerk");
  for (const [role, targetCount] of Object.entries(lockedRoles)) {
    let current = workers.filter((p) => p.occupation === role).length;
    if (current >= targetCount) continue;
    // Prefer non-head Auto workers first, then any remaining Auto worker.
    const candidates = workers
      .filter((p) => p.occupation === "Auto")
      .sort((a, b) => Number(a.role === "head") - Number(b.role === "head") || a.age - b.age || String(a.id).localeCompare(String(b.id)));
    for (const candidate of candidates) {
      if (current >= targetCount) break;
      setOccupation(state, candidate.id, role);
      current += 1;
    }
  }
}

/**
 * Pure causal classifier for why a completed iron mine sat idle in one season.
 */
export function classifyIronMineIdleCause(state, mine, context = {}) {
  if (!mine) {
    return "no_iron_mine_built";
  }
  if (isSitePaused(mine)) {
    return "mine_paused";
  }

  const workPlan = context.workPlan ?? null;
  const clerkReports = context.clerkReports ?? [];
  const livingPop = Math.max(1, getPopulation(state));
  const foodThreshold = Math.max(8, livingPop * 2);
  const food = state.stores?.food ?? 0;
  const reasonCounts = getActiveReasonValues(workPlan);

  // Check if miners were staffed on a stone quarry instead of this iron mine.
  const stoneMineIds = new Set(
    (state.assets ?? []).filter((a) => a.type === "mine" && !isSitePaused(a)).map((a) => a.id)
  );
  const workedIds = context.workedAssetIds ?? new Set();
  const stoneWorked = [...stoneMineIds].some((id) => workedIds.has(id));
  if (stoneWorked) {
    return "stone_need_outbid_iron";
  }

  // Food safety preemption (low food stores or explicit food_guard auto assignment).
  if ((reasonCounts.food_guard ?? 0) > 0 || food < foodThreshold) {
    return "food_guard_preemption";
  }

  // Active construction pulling Auto workers into Builder slots.
  const activeProjects = (state.projects ?? []).filter((p) => !isSitePaused(p));
  if ((reasonCounts.construction_priority ?? 0) > 0 && activeProjects.length > 0) {
    return "construction_preemption";
  }

  // Clerk priority/goal explicitly redirecting Auto labor elsewhere.
  const hasNonMinerSteering =
    (reasonCounts.clerk_priority ?? 0) > 0 ||
    (reasonCounts.clerk_goal ?? 0) > 0 ||
    clerkReports.some((r) => (r.nextSteps ?? []).some((s) => /food|wood|smith/i.test(s)));
  const hubPriorities = (state.residences ?? [])
    .filter((r) => r?.clerk?.enabled)
    .flatMap((r) => r.clerk.priorities ?? []);
  if (
    hasNonMinerSteering &&
    hubPriorities.some((p) => p.kind === "secure_food" || p.kind === "build_materials" || p.kind === "develop_trade") &&
    !hubPriorities.some((p) => p.kind === "focus_iron")
  ) {
    return "clerk_priority_redirected";
  }

  return "no_miner_in_reach";
}

/**
 * Pure causal classifier for why a rural etxe or urban household stalled or disappeared.
 */
export function classifyHouseholdLossCause(state, target, context = {}) {
  const clerkReports = context.clerkReports ?? [];
  const blockedEntries = clerkReports.flatMap((r) => r.blocked ?? []);
  const targetName = String(target?.name ?? "");
  const tick = context.tick ?? 0;

  const isRecentFoodCrisis =
    (state.foodSecurity?.shortageSeasonsThisYear ?? 0) > 0 ||
    (context.lastShortageTick !== null &&
      context.lastShortageTick !== undefined &&
      tick - context.lastShortageTick <= 8);

  const hub = (state.residences ?? []).find((r) => {
    const tier = getResidenceTier(r);
    return r.opened && (tier === "herri" || tier === "hiri");
  });

  // Explicit Clerk block messages give the sharpest ground-truth evidence.
  const matchingBlocks = blockedEntries.filter(
    (entry) =>
      entry?.kind === "succession" &&
      (targetName && String(entry.target ?? "").includes(targetName) || !targetName)
  );
  if (matchingBlocks.some((b) => /reserve floor|affordable marriage/i.test(String(b.reason ?? "")))) {
    return "reserve_floor_blocked_marriage";
  }
  if (matchingBlocks.some((b) => /housing full|capacity|relocat/i.test(String(b.reason ?? "")))) {
    return "housing_capacity_full";
  }

  // Hands-off / disabled Clerk or no staffed Clerk.
  const hasEnabledDelegation = Boolean(hub?.clerk?.enabled);
  const hasActiveClerk = getLivingPeople(state).some(
    (p) => canWork(p) && p.occupation === "Clerk"
  );
  if (!hasEnabledDelegation || !hasActiveClerk) {
    return isRecentFoodCrisis ? "food_shortage_collapse" : "clerk_disabled_or_absent";
  }

  // Eligible heir exhaustion vs spent-on-expansion backfire.
  const eligibleFounders = getEligibleEtxeFounders(state);
  if (eligibleFounders.length === 0) {
    const conserveOff = hub?.clerk?.policy?.conserveOnlyHeir === false;
    const spentRecently =
      context.lastExpansionTick !== null &&
      context.lastExpansionTick !== undefined &&
      tick - context.lastExpansionTick <= 24;
    if (conserveOff && spentRecently) {
      return "sole_heir_spent_on_expansion";
    }
    if (isRecentFoodCrisis) {
      return "food_shortage_collapse";
    }
    return "no_eligible_male_heir";
  }

  if (isRecentFoodCrisis) {
    return "food_shortage_collapse";
  }

  if (matchingBlocks.some((b) => /no eligible heir/i.test(String(b.reason ?? "")))) {
    return "no_eligible_male_heir";
  }

  return "reserve_floor_blocked_marriage";
}

function inspectHouseholds(state) {
  const hearths = [];
  let activeHouseholds = 0;
  let stalledHouseholds = 0;
  let vacantHouseholds = 0;

  // Build lookup indexes once per call instead of scanning state.people per household.
  const livingByRes = new Map();
  const livingByHousehold = new Map();
  const livingById = new Map();
  for (const person of state.people ?? []) {
    if (!person || !person.alive) continue;
    livingById.set(person.id, person);
    if (person.residenceId) {
      let arr = livingByRes.get(person.residenceId);
      if (!arr) { arr = []; livingByRes.set(person.residenceId, arr); }
      arr.push(person);
    }
    if (person.householdId) {
      let hArr = livingByHousehold.get(person.householdId);
      if (!hArr) { hArr = []; livingByHousehold.set(person.householdId, hArr); }
      hArr.push(person);
    }
  }

  for (const res of state.residences ?? []) {
    if (!res?.opened) continue;
    const tier = getResidenceTier(res);
    const resLiving = livingByRes.get(res.id) ?? [];
    const cap = getResidenceCapacity(res);

    if (tier === "herri" || tier === "hiri") {
      hearths.push({
        id: res.id,
        name: res.name,
        kind: tier,
        status: resLiving.length === 0 ? "vacant" : "hub",
        population: resLiving.length,
        capacity: cap
      });
      for (const hh of res.households ?? []) {
        const hhMembers = livingByHousehold.get(hh.id) ?? [];
        let father = null;
        let livingMother = null;
        for (const hid of hh.headPersonIds ?? []) {
          const p = livingById.get(hid);
          if (!p || p.residenceId !== res.id) continue;
          if (p.sex === "M" && !father) father = p;
          else if (p.sex === "F" && !livingMother) livingMother = p;
        }
        const activeMother = livingMother && livingMother.age >= 18 && livingMother.age <= 42;
        const mapped =
          hhMembers.length === 0
            ? "vacant"
            : father && activeMother
              ? "active"
              : "stalled";
        if (mapped === "active") activeHouseholds += 1;
        else if (mapped === "vacant") vacantHouseholds += 1;
        else stalledHouseholds += 1;
        hearths.push({
          id: `${res.id}:${hh.id}`,
          name: hh.name,
          kind: "household",
          status: mapped,
          population: hhMembers.length,
          capacity: null
        });
      }
    } else {
      let father = null;
      let livingMother = null;
      for (const hid of res.headPersonIds ?? []) {
        const p = livingById.get(hid);
        if (!p || p.residenceId !== res.id) continue;
        if (p.sex === "M" && !father) father = p;
        else if (p.sex === "F" && !livingMother) livingMother = p;
      }
      const activeMother = livingMother && livingMother.age >= 18 && livingMother.age <= 42;
      const mapped =
        resLiving.length === 0
          ? "vacant"
          : father && activeMother
            ? "active"
            : "stalled";
      if (mapped === "active") activeHouseholds += 1;
      else if (mapped === "vacant") vacantHouseholds += 1;
      else stalledHouseholds += 1;
      hearths.push({
        id: res.id,
        name: res.name,
        kind: "etxe",
        status: mapped,
        population: resLiving.length,
        capacity: cap
      });
    }
  }

  return { hearths, activeHouseholds, stalledHouseholds, vacantHouseholds };
}

function topCauseFromMap(causeMap) {
  let best = null;
  let bestCount = 0;
  for (const [key, count] of Object.entries(causeMap ?? {})) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

function pushTurningPoint(list, tp, dedupKeys) {
  const key = `${tp.category}:${tp.year}:${tp.causeCode ?? ""}`;
  if (dedupKeys.has(key)) return;
  if (list.length >= 28 && tp.category !== "extinction" && tp.category !== "backfire") return;
  dedupKeys.add(key);
  list.push(tp);
}

/**
 * Run one deterministic 100-year village simulation with full annual snapshots,
 * causal tracing, and key turning-point extraction.
 */
export function simulateCenturyVillage({
  baseScenarioId = "irizar-etxezarreta",
  seed = CENTURY_START_YEAR,
  strategyId = "balanced_steward",
  years = DEFAULT_CENTURY_YEARS,
  villageProfile = null,
  startYear = CENTURY_START_YEAR,
  scenarios = STARTING_SCENARIOS,
  keepHearths = true
} = {}) {
  const strategy = CLERK_STRATEGY_BY_ID[strategyId] ?? CLERK_STRATEGY_BY_ID.balanced_steward;
  const profile = {
    ...DEFAULT_VILLAGE_PROFILE,
    ...(villageProfile ?? {})
  };
  const state = createEra3VillageState({
    baseScenarioId,
    seed,
    strategyId: strategy.id,
    villageProfile: profile,
    includeNeighbors: false,
    includeFinds: false,
    scenarios,
    startYear
  });

  const baseScenario = getBaseScenario(baseScenarioId, scenarios);
  const snapshots = [];
  const turningPoints = [];
  const dedupKeys = new Set();

  const householdCauses = {};
  const ironMineCauses = {};
  const prevHearthStatus = new Map();

  let cumulativeIronProduced = 0;
  let cumulativeToolsProduced = 0;
  let totalIdleIronSeasons = 0;
  let totalWorkedIronSeasons = 0;
  let shortageSeasonsTotal = 0;
  let householdDisappearances = 0;
  let householdStalls = 0;
  let clerkActionsTotal = 0;
  let peakPopulation = getPopulation(state);
  let peakPopulationYear = startYear;
  let peakActiveHouseholds = 0;
  let peakActiveHouseholdsYear = startYear;

  let lastExpansionTick = null;
  let lastShortageTick = null;
  let currentIdleStreak = 0;
  let longestIdleStreak = 0;
  let longestIdleStreakYear = null;
  let firstDisappearanceRecorded = false;
  let firstFamineRecorded = false;
  let extinctionRecorded = false;
  let era4Recorded = false;
  let earlyBoomRecorded = false;
  let backfireRecorded = false;

  const captureSnapshot = (year, yearStats) => {
    const hhInfo = inspectHouseholds(state);
    const living = getLivingPeople(state);
    const workers = living.filter((p) => canWork(p)).length;
    const era = getEraInfo(year);
    const snap = {
      year,
      yearOffset: year - startYear,
      era: era.id,
      eraLabel: era.shortLabel,
      population: living.length,
      workers,
      activeHouseholds: hhInfo.activeHouseholds,
      stalledHouseholds: hhInfo.stalledHouseholds,
      vacantHouseholds: hhInfo.vacantHouseholds,
      openedResidences: (state.residences ?? []).filter((r) => r.opened).length,
      stores: {
        food: Math.max(0, Math.trunc(state.stores?.food ?? 0)),
        wood: Math.max(0, Math.trunc(state.stores?.wood ?? 0)),
        stone: Math.max(0, Math.trunc(state.stores?.stone ?? 0)),
        livestock: Math.max(0, Math.trunc(state.stores?.livestock ?? 0)),
        iron: Math.max(0, Math.trunc(state.stores?.iron ?? 0)),
        tools: Math.max(0, Math.trunc(state.stores?.tools ?? 0)),
        gold: Math.max(0, Math.trunc(state.stores?.gold ?? 0))
      },
      ironProducedYear: yearStats.ironProduced,
      toolsProducedYear: yearStats.toolsProduced,
      cumulativeIronProduced,
      cumulativeToolsProduced,
      idleIronSeasonsYear: yearStats.idleIronSeasons,
      workedIronSeasonsYear: yearStats.workedIronSeasons,
      shortageSeasonsYear: yearStats.shortageSeasons,
      birthsYear: yearStats.births,
      deathsYear: yearStats.deaths,
      clerkActionsYear: yearStats.clerkActions,
      dominantIdleIronCause: topCauseFromMap(yearStats.idleCauses),
      dominantHouseholdCause: topCauseFromMap(yearStats.hhCauses),
      hearths: keepHearths ? hhInfo.hearths : []
    };
    snapshots.push(snap);
    return { snap, hhInfo };
  };

  const initialHh = inspectHouseholds(state);
  peakActiveHouseholds = initialHh.activeHouseholds;
  for (const h of initialHh.hearths) prevHearthStatus.set(h.id, h.status);
  captureSnapshot(startYear, {
    ironProduced: 0,
    toolsProduced: 0,
    idleIronSeasons: 0,
    workedIronSeasons: 0,
    shortageSeasons: 0,
    births: 0,
    deaths: 0,
    clerkActions: 0,
    idleCauses: {},
    hhCauses: {}
  });

  const totalYears = Math.max(1, Math.trunc(years));
  let tick = 0;

  for (let y = 0; y < totalYears; y += 1) {
    const yearStats = {
      ironProduced: 0,
      toolsProduced: 0,
      idleIronSeasons: 0,
      workedIronSeasons: 0,
      shortageSeasons: 0,
      births: 0,
      deaths: 0,
      clerkActions: 0,
      idleCauses: {},
      hhCauses: {}
    };

    for (let sIdx = 0; sIdx < 4; sIdx += 1) {
      tick += 1;

      // Auto-replace a deceased Clerk when delegation is enabled so policy effects stay isolated.
      if (strategy.delegationEnabled && profile.autoReplaceClerk) {
        const hasClerk = getLivingPeople(state).some((p) => canWork(p) && p.occupation === "Clerk");
        if (!hasClerk) {
          const hub = state.residences[0];
          const replacement = getLivingPeople(state).find(
            (p) => canWork(p) && p.residenceId === hub?.id && p.role !== "head"
          ) ?? getLivingPeople(state).find((p) => canWork(p) && p.role !== "head");
          if (replacement) setOccupation(state, replacement.id, "Clerk");
        }
      }
      if (strategy.lockedRoles && strategy.delegationEnabled) {
        maintainLockedRoles(state, strategy.lockedRoles);
      }

      const prevPop = getPopulation(state);
      const result = advanceSeason(state, {
        advanceNeighbors: false,
        allowRandomInvasion: false,
        skipProposals: true,
        recordHistory: false,
        returnDiagnostics: true,
        scenarios
      });

      const clerkReports = getClerkReports(result.clerkResults);
      for (const report of clerkReports) {
        for (const action of report.actions ?? []) {
          yearStats.clerkActions += 1;
          clerkActionsTotal += 1;
          if (action.kind === "founding" || action.kind === "marriage") {
            lastExpansionTick = tick;
          }
        }
      }

      // Track births/deaths from seasonal messages & population delta.
      for (const msg of result.messages) {
        if (/born/i.test(msg)) yearStats.births += 1;
        else if (/died/i.test(msg)) yearStats.deaths += 1;
        else if (/Food shortage:/i.test(msg)) {
          yearStats.shortageSeasons += 1;
          shortageSeasonsTotal += 1;
          lastShortageTick = tick;
        }
      }

      // Track iron & tool production from productionByCenter.
      if (result.productionByCenter) {
        for (const bucket of result.productionByCenter.values()) {
          if (bucket.iron > 0) {
            yearStats.ironProduced += bucket.iron;
            cumulativeIronProduced += bucket.iron;
          }
          if (bucket.tools > 0) {
            yearStats.toolsProduced += bucket.tools;
            cumulativeToolsProduced += bucket.tools;
          }
        }
      }

      // Trace iron mine activity or idle cause.
      const workedAssetIds = new Set(
        (result.activities ?? []).filter((a) => a.targetType === "asset").map((a) => a.targetId)
      );
      const ironMines = (state.assets ?? []).filter((a) => a.type === "ironMine");
      if (ironMines.length === 0) {
        const cause = "no_iron_mine_built";
        yearStats.idleIronSeasons += 1;
        totalIdleIronSeasons += 1;
        currentIdleStreak += 1;
        ironMineCauses[cause] = (ironMineCauses[cause] ?? 0) + 1;
        yearStats.idleCauses[cause] = (yearStats.idleCauses[cause] ?? 0) + 1;
      } else {
        for (const mine of ironMines) {
          if (workedAssetIds.has(mine.id)) {
            yearStats.workedIronSeasons += 1;
            totalWorkedIronSeasons += 1;
            currentIdleStreak = 0;
          } else {
            const cause = classifyIronMineIdleCause(state, mine, {
              workPlan: result.workPlan,
              clerkReports,
              workedAssetIds
            });
            yearStats.idleIronSeasons += 1;
            totalIdleIronSeasons += 1;
            currentIdleStreak += 1;
            ironMineCauses[cause] = (ironMineCauses[cause] ?? 0) + 1;
            yearStats.idleCauses[cause] = (yearStats.idleCauses[cause] ?? 0) + 1;
          }
        }
      }
      if (currentIdleStreak > longestIdleStreak) {
        longestIdleStreak = currentIdleStreak;
        longestIdleStreakYear = result.year;
      }

      // Trace household transitions (active -> stalled / vacant disappearance).
      const hhState = inspectHouseholds(state);
      for (const hearth of hhState.hearths) {
        if (hearth.kind !== "etxe" && hearth.kind !== "household") continue;
        const prevStatus = prevHearthStatus.get(hearth.id);
        if (prevStatus && prevStatus !== hearth.status) {
          if (prevStatus === "active" && (hearth.status === "stalled" || hearth.status === "vacant")) {
            const cause = classifyHouseholdLossCause(state, hearth, {
              clerkReports,
              tick,
              lastExpansionTick,
              lastShortageTick
            });
            householdCauses[cause] = (householdCauses[cause] ?? 0) + 1;
            yearStats.hhCauses[cause] = (yearStats.hhCauses[cause] ?? 0) + 1;
            if (hearth.status === "vacant") {
              householdDisappearances += 1;
            } else {
              householdStalls += 1;
            }

            if (!firstDisappearanceRecorded) {
              firstDisappearanceRecorded = true;
              pushTurningPoint(
                turningPoints,
                {
                  year: result.year,
                  season: result.season,
                  tick,
                  category: "household_loss",
                  causeCode: cause,
                  title: `${hearth.name} ${hearth.status === "vacant" ? "emptied" : "lost active couple"}`,
                  detail: HOUSEHOLD_LOSS_CAUSES[cause]?.explanation ?? cause,
                  population: getPopulation(state)
                },
                dedupKeys
              );
            }
          } else if (prevStatus === "stalled" && hearth.status === "vacant") {
            const cause = classifyHouseholdLossCause(state, hearth, {
              clerkReports,
              tick,
              lastExpansionTick,
              lastShortageTick
            });
            householdCauses[cause] = (householdCauses[cause] ?? 0) + 1;
            yearStats.hhCauses[cause] = (yearStats.hhCauses[cause] ?? 0) + 1;
            householdDisappearances += 1;
          }
        }
        prevHearthStatus.set(hearth.id, hearth.status);
      }

      if (prevPop > 0 && getPopulation(state) === 0 && !extinctionRecorded) {
        extinctionRecorded = true;
        pushTurningPoint(
          turningPoints,
          {
            year: result.year,
            season: result.season,
            tick,
            category: "extinction",
            causeCode: topCauseFromMap(householdCauses) ?? "food_shortage_collapse",
            title: "Lineage died out",
            detail: `The last living resident passed away in ${result.season} ${result.year}.`,
            population: 0
          },
          dedupKeys
        );
      }
    }

    const endYear = startYear + y + 1;
    const { snap } = captureSnapshot(endYear, yearStats);

    if (snap.population > peakPopulation) {
      peakPopulation = snap.population;
      peakPopulationYear = endYear;
    }
    if (snap.activeHouseholds > peakActiveHouseholds) {
      peakActiveHouseholds = snap.activeHouseholds;
      peakActiveHouseholdsYear = endYear;
    }

    if (!earlyBoomRecorded && y >= 4 && y <= 30 && cumulativeIronProduced + cumulativeToolsProduced >= 40) {
      earlyBoomRecorded = true;
      pushTurningPoint(
        turningPoints,
        {
          year: endYear,
          season: "Winter",
          tick,
          category: "boom",
          causeCode: null,
          title: `Industrial surge (${cumulativeIronProduced} iron, ${cumulativeToolsProduced} tools)`,
          detail: `${strategy.shortLabel} passed 40 cumulative iron & tool units by ${endYear}.`,
          population: snap.population
        },
        dedupKeys
      );
    }

    if (!firstFamineRecorded && yearStats.shortageSeasons >= 1) {
      firstFamineRecorded = true;
      pushTurningPoint(
        turningPoints,
        {
          year: endYear,
          season: "Winter",
          tick,
          category: "famine",
          causeCode: "food_shortage_collapse",
          title: `First food crisis (${yearStats.shortageSeasons} shortage seasons)`,
          detail: `Food stores fell short in ${endYear} (pop ${snap.population}), forcing hunger pressure.`,
          population: snap.population
        },
        dedupKeys
      );
    }

    if (!era4Recorded && endYear >= 1350) {
      era4Recorded = true;
      pushTurningPoint(
        turningPoints,
        {
          year: endYear,
          season: "Spring",
          tick,
          category: "era",
          causeCode: null,
          title: "Era 4 reached (Ocean & Renown)",
          detail: `Entering 1350 with ${snap.population} people and ${snap.activeHouseholds} active households.`,
          population: snap.population
        },
        dedupKeys
      );
    }

    // Flag a late-century backfire when an earlier peak collapses steeply.
    if (
      !backfireRecorded &&
      y >= 30 &&
      peakActiveHouseholds >= 3 &&
      snap.activeHouseholds <= Math.max(1, peakActiveHouseholds - 2) &&
      (householdCauses.sole_heir_spent_on_expansion ||
        yearStats.shortageSeasons > 0 ||
        snap.population <= Math.floor(peakPopulation * 0.6))
    ) {
      backfireRecorded = true;
      pushTurningPoint(
        turningPoints,
        {
          year: endYear,
          season: "Winter",
          tick,
          category: "backfire",
          causeCode: topCauseFromMap(householdCauses) ?? "sole_heir_spent_on_expansion",
          title: `Reversal in ${endYear}: hearths fell ${peakActiveHouseholds} → ${snap.activeHouseholds}`,
          detail: `Early peak of ${peakPopulation} people (${peakPopulationYear}) gave way to ${snap.population} people and ${snap.activeHouseholds} active households.`,
          population: snap.population
        },
        dedupKeys
      );
    }
  }

  if (longestIdleStreak >= 12 && longestIdleStreakYear !== null) {
    pushTurningPoint(
      turningPoints,
      {
        year: longestIdleStreakYear,
        season: "Winter",
        tick: (longestIdleStreakYear - startYear) * 4,
        category: "idle_mine",
        causeCode: topCauseFromMap(ironMineCauses) ?? "food_guard_preemption",
        title: `Iron mine idle streak (${Math.round(longestIdleStreak / 4)}y)`,
        detail: `Peak uninterrupted idle span reached ${longestIdleStreak} seasons; primary cause: ${IRON_MINE_IDLE_CAUSES[topCauseFromMap(ironMineCauses)]?.label ?? "unknown"}.`,
        population: snapshots[Math.min(snapshots.length - 1, longestIdleStreakYear - startYear)]?.population ?? 0
      },
      dedupKeys
    );
  }

  turningPoints.sort((a, b) => a.tick - b.tick || String(a.category).localeCompare(String(b.category)));

  const snapAt = (offset) => snapshots[Math.min(snapshots.length - 1, Math.max(0, offset))];
  const y20 = snapAt(20);
  const y25 = snapAt(25);
  const y50 = snapAt(50);
  const y100 = snapAt(totalYears);
  const totalIronOpportunities = totalIdleIronSeasons + totalWorkedIronSeasons;
  const idleIronRate = totalIronOpportunities > 0 ? totalIdleIronSeasons / totalIronOpportunities : 0;

  let outcomeTag = "steady";
  if (y100.population === 0) outcomeTag = "extinct";
  else if (
    backfireRecorded ||
    (peakActiveHouseholds >= 3 && y100.activeHouseholds <= peakActiveHouseholds - 2)
  ) {
    outcomeTag = "backfired";
  } else if (y100.population >= 18 && y100.activeHouseholds >= 3) outcomeTag = "thriving";
  else if (y100.population <= 10 || idleIronRate >= 0.75) outcomeTag = "stagnant";

  return {
    meta: {
      baseScenarioId: baseScenario.id,
      baseFamilyName: baseScenario.familyName,
      placeName: baseScenario.placeName,
      seed,
      strategyId: strategy.id,
      strategyName: strategy.name,
      strategyShortLabel: strategy.shortLabel,
      startYear,
      years: totalYears
    },
    snapshots,
    turningPoints,
    summary: {
      survived: y100.population > 0,
      outcomeTag,
      year20: y20,
      year25: y25,
      year50: y50,
      year100: y100,
      peakPopulation,
      peakPopulationYear,
      peakActiveHouseholds,
      peakActiveHouseholdsYear,
      cumulativeIronProduced,
      cumulativeToolsProduced,
      totalIdleIronSeasons,
      totalWorkedIronSeasons,
      idleIronRate: Number(idleIronRate.toFixed(4)),
      householdDisappearances,
      householdStalls,
      shortageSeasonsTotal,
      clerkActionsTotal,
      longestIdleStreakSeasons: longestIdleStreak,
      householdCauses,
      ironMineCauses,
      topHouseholdCause: topCauseFromMap(householdCauses),
      topIronMineCause: topCauseFromMap(ironMineCauses)
    }
  };
}

function mean(values) {
  if (!values.length) return 0;
  return Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(2));
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Number(val.toFixed(2));
}

function rankCauses(causeTotals, causeExamples, metadata) {
  const grandTotal = Object.values(causeTotals).reduce((sum, v) => sum + v, 0);
  return Object.entries(causeTotals)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, count]) => ({
      code,
      label: metadata[code]?.label ?? code,
      shortLabel: metadata[code]?.shortLabel ?? code,
      color: metadata[code]?.color ?? "#666",
      explanation: metadata[code]?.explanation ?? "",
      count,
      sharePct: grandTotal > 0 ? Number(((count / grandTotal) * 100).toFixed(1)) : 0,
      example: causeExamples[code] ?? null
    }));
}

/**
 * Aggregate a cohort of hundreds of deterministic 100-year village simulations.
 */
export function finalizeCenturyCohort(runs, { elapsedMs = 0, years = DEFAULT_CENTURY_YEARS, baseSeed = 126000 } = {}) {
  const byStrategy = new Map();
  const bySeedValley = new Map();
  const hhTotals = {};
  const hhExamples = {};
  const ironTotals = {};
  const ironExamples = {};

  for (const run of runs) {
    const sid = run.meta.strategyId;
    if (!byStrategy.has(sid)) byStrategy.set(sid, []);
    byStrategy.get(sid).push(run);

    const pairKey = `${run.meta.baseScenarioId}|${run.meta.seed}`;
    if (!bySeedValley.has(pairKey)) bySeedValley.set(pairKey, {});
    bySeedValley.get(pairKey)[sid] = run;

    for (const [code, count] of Object.entries(run.summary.householdCauses ?? {})) {
      if (count <= 0) continue;
      hhTotals[code] = (hhTotals[code] ?? 0) + count;
      if (!hhExamples[code] || count > hhExamples[code].count) {
        const tp = run.turningPoints.find((t) => t.causeCode === code);
        hhExamples[code] = {
          count,
          strategyId: sid,
          baseScenarioId: run.meta.baseScenarioId,
          placeName: run.meta.placeName,
          seed: run.meta.seed,
          year: tp?.year ?? run.summary.year100.year
        };
      }
    }
    for (const [code, count] of Object.entries(run.summary.ironMineCauses ?? {})) {
      if (count <= 0) continue;
      ironTotals[code] = (ironTotals[code] ?? 0) + count;
      if (!ironExamples[code] || count > ironExamples[code].count) {
        const tp = run.turningPoints.find((t) => t.causeCode === code);
        ironExamples[code] = {
          count,
          strategyId: sid,
          baseScenarioId: run.meta.baseScenarioId,
          placeName: run.meta.placeName,
          seed: run.meta.seed,
          year: tp?.year ?? run.summary.year50.year
        };
      }
    }
  }

  const strategyStats = CLERK_STRATEGIES
    .filter((s) => byStrategy.has(s.id))
    .map((strat) => {
      const list = byStrategy.get(strat.id);
      const survivedCount = list.filter((r) => r.summary.survived).length;
      const backfiredCount = list.filter((r) => r.summary.outcomeTag === "backfired").length;
      return {
        strategyId: strat.id,
        name: strat.name,
        shortLabel: strat.shortLabel,
        color: strat.color,
        villages: list.length,
        survivedCount,
        survivalRatePct: Number(((survivedCount / list.length) * 100).toFixed(1)),
        backfiredCount,
        avgPop25: mean(list.map((r) => r.summary.year25.population)),
        avgPop100: mean(list.map((r) => r.summary.year100.population)),
        medianPop100: median(list.map((r) => r.summary.year100.population)),
        avgActiveHH25: mean(list.map((r) => r.summary.year25.activeHouseholds)),
        avgActiveHH100: mean(list.map((r) => r.summary.year100.activeHouseholds)),
        avgIronTools25: mean(
          list.map((r) => r.summary.year25.cumulativeIronProduced + r.summary.year25.cumulativeToolsProduced)
        ),
        avgIronTools100: mean(
          list.map((r) => r.summary.cumulativeIronProduced + r.summary.cumulativeToolsProduced)
        ),
        avgIdleIronPct: Number((mean(list.map((r) => r.summary.idleIronRate * 100))).toFixed(1)),
        avgDisappearances: mean(list.map((r) => r.summary.householdDisappearances)),
        avgStalls: mean(list.map((r) => r.summary.householdStalls)),
        avgShortageSeasons: mean(list.map((r) => r.summary.shortageSeasonsTotal))
      };
    });

  // Detect authentic "short-term winner -> late backfire" pairs vs Balanced Steward.
  const backfirePairs = [];
  for (const group of bySeedValley.values()) {
    const baseline = group.balanced_steward;
    if (!baseline) continue;
    for (const [sid, candidate] of Object.entries(group)) {
      if (sid === "balanced_steward" || sid === "proposal_only") continue;
      const candEarlyIron =
        candidate.summary.year25.cumulativeIronProduced +
        candidate.summary.year25.cumulativeToolsProduced;
      const baseEarlyIron =
        baseline.summary.year25.cumulativeIronProduced +
        baseline.summary.year25.cumulativeToolsProduced;
      const earlyLead =
        candEarlyIron - baseEarlyIron >= 4 ||
        candidate.summary.year25.activeHouseholds > baseline.summary.year25.activeHouseholds ||
        candidate.summary.year25.population >= baseline.summary.year25.population + 2;
      const lateLoss =
        candidate.summary.year100.activeHouseholds < baseline.summary.year100.activeHouseholds ||
        candidate.summary.year100.population <= baseline.summary.year100.population - 3 ||
        (!candidate.summary.survived && baseline.summary.survived);
      if (earlyLead && lateLoss) {
        const score =
          (candEarlyIron - baseEarlyIron) * 0.6 +
          (baseline.summary.year100.population - candidate.summary.year100.population) * 2.5 +
          (baseline.summary.year100.activeHouseholds - candidate.summary.year100.activeHouseholds) * 6 +
          (candidate.summary.householdDisappearances - baseline.summary.householdDisappearances) * 4 +
          (candidate.summary.survived ? 0 : 25);
        backfirePairs.push({
          score: Number(score.toFixed(1)),
          strategyId: sid,
          strategyShortLabel: candidate.meta.strategyShortLabel,
          compareStrategyId: "balanced_steward",
          baseScenarioId: candidate.meta.baseScenarioId,
          placeName: candidate.meta.placeName,
          seed: candidate.meta.seed,
          earlyIronDelta: candEarlyIron - baseEarlyIron,
          earlyPopDelta: candidate.summary.year25.population - baseline.summary.year25.population,
          earlyHHDelta: candidate.summary.year25.activeHouseholds - baseline.summary.year25.activeHouseholds,
          latePopDelta: candidate.summary.year100.population - baseline.summary.year100.population,
          lateHHDelta: candidate.summary.year100.activeHouseholds - baseline.summary.year100.activeHouseholds,
          candidatePop100: candidate.summary.year100.population,
          baselinePop100: baseline.summary.year100.population,
          candidateDisappearances: candidate.summary.householdDisappearances,
          baselineDisappearances: baseline.summary.householdDisappearances
        });
      }
    }
  }
  backfirePairs.sort((a, b) => b.score - a.score);

  return {
    meta: {
      totalVillages: runs.length,
      totalSeasons: runs.length * years * 4,
      years,
      baseSeed,
      elapsedMs: Number(elapsedMs.toFixed(1))
    },
    strategies: strategyStats,
    householdDisappearanceCauses: rankCauses(hhTotals, hhExamples, HOUSEHOLD_LOSS_CAUSES),
    idleIronMineCauses: rankCauses(ironTotals, ironExamples, IRON_MINE_IDLE_CAUSES),
    backfirePairs: backfirePairs.slice(0, 12)
  };
}

/**
 * Synchronous deterministic cohort runner across strategies × seeds.
 */
export function runCenturyCohort({
  strategies = CLERK_STRATEGIES.map((s) => s.id),
  baseScenarios = STARTING_SCENARIOS.map((s) => s.id),
  seedsPerStrategy = 40,
  baseSeed = 126000,
  years = DEFAULT_CENTURY_YEARS,
  villageProfile = null
} = {}) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const runs = [];
  for (let i = 0; i < seedsPerStrategy; i += 1) {
    const baseScenarioId = baseScenarios[i % baseScenarios.length];
    const seed = baseSeed + i * 137;
    for (const strategyId of strategies) {
      runs.push(
        simulateCenturyVillage({
          baseScenarioId,
          seed,
          strategyId,
          years,
          villageProfile,
          keepHearths: false
        })
      );
    }
  }
  const elapsed = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
  return finalizeCenturyCohort(runs, { elapsedMs: elapsed, years, baseSeed });
}

/**
 * Build an ordered queue of simulation tasks for non-blocking chunked browser execution.
 */
export function buildCenturyCohortTasks({
  strategies = CLERK_STRATEGIES.map((s) => s.id),
  baseScenarios = STARTING_SCENARIOS.map((s) => s.id),
  seedsPerStrategy = 20,
  baseSeed = 126000,
  years = DEFAULT_CENTURY_YEARS,
  villageProfile = null
} = {}) {
  const tasks = [];
  for (let i = 0; i < seedsPerStrategy; i += 1) {
    const baseScenarioId = baseScenarios[i % baseScenarios.length];
    const seed = baseSeed + i * 137;
    for (const strategyId of strategies) {
      tasks.push({ baseScenarioId, seed, strategyId, years, villageProfile, keepHearths: false });
    }
  }
  return tasks;
}
