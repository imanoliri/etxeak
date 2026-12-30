// Pure-domain Era 3 Clerk delegation, local expansion, diverse marriage selection,
// temporary priorities, and monotonic production goals (#119 Slices 3–4).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked, isOccupationUnlocked } from "./eras.js";
import { evaluateAllMineralDeposits, evaluateAllPortSites, evaluateBuildSite, getDepositEpochKey } from "./geography.js";
import { fnv1a32 } from "./heraldry.js";
import { recordChronicleEvent } from "./chronicles.js";
import {
  compareCenterCandidates,
  ensureSettlementHouseholds,
  getResidenceTier,
  getSettlementHouseholdCap,
  getSettlementOverview,
  getUrbanHouseholdStatus,
  haversineDistanceKm,
  resolveSettlementAssignments
} from "./settlements.js";
import {
  establishEtxeWithMarriage,
  establishUrbanHouseholdMarriage,
  formatNoHeirSummary,
  getEligibleEtxeFounders,
  getEligibleEtxeHeirs,
  getEtxeParentCoupleStatus,
  getMarriageOptions,
  getUpcomingMaleHeirs,
  inheritEtxeWithMarriage,
  inheritUrbanHouseholdWithMarriage,
  isEtxeInheritable,
  planSuccessionRelocations
} from "./households.js";
import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  canAfford,
  canWork,
  getCurrentSeason,
  getLivingPeople,
  getPopulation,
  getResidenceCapacity,
  getResidencePopulation,
  isSitePaused,
  startProject,
  startRoadProject
} from "./simulation.js";
import { isResidenceConnectedToCoords } from "./roads.js";

export const CLERK_RESERVE_PRESETS = Object.freeze({
  balanced: {
    id: "balanced",
    label: "Balanced (2× food + basics)",
    foodWinterMultiplier: 2,
    minWood: 8,
    minStone: 6,
    minLivestock: 3
  },
  conservative: {
    id: "conservative",
    label: "Conservative (3× food + reserves)",
    foodWinterMultiplier: 3,
    minWood: 16,
    minStone: 12,
    minLivestock: 5
  }
});

export const CLERK_PRIORITY_KINDS = Object.freeze({
  grow_households: { id: "grow_households", label: "Grow households" },
  focus_iron: { id: "focus_iron", label: "Focus on iron" },
  develop_trade: { id: "develop_trade", label: "Develop trade" },
  secure_food: { id: "secure_food", label: "Secure food" },
  build_materials: { id: "build_materials", label: "Timber & stone" }
});

export const CLERK_GOAL_MODES = Object.freeze(["production", "stockpile"]);
export const CLERK_GOAL_METRICS = Object.freeze([
  "iron",
  "tools",
  "stone",
  "wood",
  "food",
  "households"
]);
export const MAX_GOALS_PER_SETTLEMENT = 6;

const METRIC_LABELS = Object.freeze({
  iron: "iron",
  tools: "tools",
  stone: "stone",
  wood: "wood",
  food: "food",
  households: "new households"
});

const CANDIDATE_RINGS_KM = [0.4, 0.75, 1.1, 1.35];
const CANDIDATE_BEARINGS = 12;
const MIN_SITE_SPACING_KM = 0.18;
const HYSTERESIS_SEASONS = 2;

function isHubResidence(residence) {
  if (!residence || residence.opened === false) return false;
  const tier = getResidenceTier(residence);
  return tier === "herri" || tier === "hiri";
}

function getCenterOrNull(state, centerId) {
  const res = (state?.residences ?? []).find((entry) => entry && entry.id === centerId);
  return isHubResidence(res) ? res : null;
}

export function ensureClerkConfig(residence) {
  if (!residence || (getResidenceTier(residence) !== "herri" && getResidenceTier(residence) !== "hiri")) {
    return null;
  }
  if (!residence.clerk || typeof residence.clerk !== "object") {
    residence.clerk = {
      enabled: false,
      policy: {
        reservePreset: "balanced",
        conserveOnlyHeir: true,
        maxRuralEtxeak: null,
        maxFoodSites: null
      },
      priorities: [],
      goals: [],
      marriageHistory: [],
      lastFocusKey: null,
      lastFocusAge: 0,
      nextItemId: 1,
      lastReport: null
    };
  }
  const c = residence.clerk;
  c.enabled = Boolean(c.enabled);
  if (!c.policy || typeof c.policy !== "object") {
    c.policy = {
      reservePreset: "balanced",
      conserveOnlyHeir: true,
      maxRuralEtxeak: null,
      maxFoodSites: null
    };
  }
  if (!CLERK_RESERVE_PRESETS[c.policy.reservePreset]) {
    c.policy.reservePreset = "balanced";
  }
  c.policy.conserveOnlyHeir = c.policy.conserveOnlyHeir !== false;
  c.policy.maxRuralEtxeak =
    Number.isInteger(c.policy.maxRuralEtxeak) && c.policy.maxRuralEtxeak > 0
      ? c.policy.maxRuralEtxeak
      : null;
  c.policy.maxFoodSites =
    Number.isInteger(c.policy.maxFoodSites) && c.policy.maxFoodSites > 0
      ? c.policy.maxFoodSites
      : null;
  c.priorities = Array.isArray(c.priorities) ? c.priorities : [];
  c.goals = Array.isArray(c.goals) ? c.goals : [];
  c.marriageHistory = Array.isArray(c.marriageHistory) ? c.marriageHistory : [];
  c.lastFocusKey = typeof c.lastFocusKey === "string" ? c.lastFocusKey : null;
  c.lastFocusAge = Math.max(0, Math.trunc(c.lastFocusAge ?? 0));
  c.nextItemId = Math.max(1, Math.trunc(c.nextItemId ?? 1));
  if (c.lastReport !== null && typeof c.lastReport !== "object") {
    c.lastReport = null;
  }
  return c;
}

export function ensureAllClerkConfigs(state) {
  if (!state || !Array.isArray(state.residences)) return 0;
  let count = 0;
  for (const res of state.residences) {
    if (res && res.clerk && isHubResidence(res)) {
      ensureClerkConfig(res);
      count += 1;
    }
  }
  return count;
}

export function getSettlementReserveFloor(state, center) {
  const cfg = center?.clerk ?? null;
  const presetId = cfg?.policy?.reservePreset;
  const preset = CLERK_RESERVE_PRESETS[presetId] ?? CLERK_RESERVE_PRESETS.balanced;
  const population = Math.max(1, getPopulation(state));
  const seasonFood = Math.max(1, Math.ceil(population * 0.65));
  return {
    food: Math.max(8, seasonFood * preset.foodWinterMultiplier * 2),
    wood: preset.minWood,
    stone: preset.minStone,
    livestock: preset.minLivestock,
    iron: 0,
    gold: 0
  };
}

export function getSettlementActiveClerks(state, centerId, options = {}) {
  if (!state || !centerId) return [];
  if (!isOccupationUnlocked(state, "Clerk")) return [];
  const settlement =
    options.settlement ??
    getSettlementOverview(state, centerId, {
      assignments: options.assignments,
      etxeRadiusKm: ETXE_WORK_RADIUS_KM,
      isRoadConnected: isResidenceConnectedToCoords,
      resolveMember: false
    });
  if (!settlement) return [];
  return getLivingPeople(state)
    .filter(
      (person) =>
        canWork(person) &&
        person.occupation === "Clerk" &&
        settlement.memberResidenceIds.has(person.residenceId)
    )
    .sort((a, b) => {
      const aHome = a.residenceId === centerId ? 0 : 1;
      const bHome = b.residenceId === centerId ? 0 : 1;
      if (aHome !== bHome) return aHome - bHome;
      return String(a.id).localeCompare(String(b.id));
    });
}

export function setSettlementDelegation(state, centerId, enabled) {
  const center = getCenterOrNull(state, centerId);
  if (!center) {
    return { ok: false, message: "Delegation is only available for opened Herriak and Hiriak." };
  }
  const cfg = ensureClerkConfig(center);
  cfg.enabled = Boolean(enabled);
  const eraUnlocked = isOccupationUnlocked(state, "Clerk");
  const clerks = eraUnlocked ? getSettlementActiveClerks(state, center.id) : [];
  let message;
  if (!cfg.enabled) {
    message = `${center.name}: Clerk automation disabled (proposal-only mode).`;
  } else if (!eraUnlocked) {
    message = `${center.name}: delegation saved — Clerks unlock in Era 3 (1260+). Basic shared work stays active.`;
  } else if (clerks.length === 0) {
    message = `${center.name}: delegation enabled. Assign a Clerk here to execute routine actions.`;
  } else {
    message = `${center.name}: Clerk delegation enabled (${clerks[0].givenName} ${clerks[0].surname}).`;
  }
  return { ok: true, enabled: cfg.enabled, message };
}

export function updateSettlementClerkPolicy(state, centerId, patch = {}) {
  const center = getCenterOrNull(state, centerId);
  if (!center) {
    return { ok: false, message: "Select an opened Herri or Hiri." };
  }
  const cfg = ensureClerkConfig(center);
  if (patch.reservePreset !== undefined) {
    if (!CLERK_RESERVE_PRESETS[patch.reservePreset]) {
      return { ok: false, message: "Unknown reserve floor preset." };
    }
    cfg.policy.reservePreset = patch.reservePreset;
  }
  if (patch.conserveOnlyHeir !== undefined) {
    cfg.policy.conserveOnlyHeir = Boolean(patch.conserveOnlyHeir);
  }
  if (patch.maxRuralEtxeak !== undefined) {
    cfg.policy.maxRuralEtxeak =
      Number.isInteger(patch.maxRuralEtxeak) && patch.maxRuralEtxeak > 0
        ? patch.maxRuralEtxeak
        : null;
  }
  if (patch.maxFoodSites !== undefined) {
    cfg.policy.maxFoodSites =
      Number.isInteger(patch.maxFoodSites) && patch.maxFoodSites > 0
        ? patch.maxFoodSites
        : null;
  }
  return {
    ok: true,
    policy: { ...cfg.policy },
    message: `${center.name}: Clerk policy updated.`
  };
}

export function addSettlementPriority(state, centerId, kind, options = {}) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const def = CLERK_PRIORITY_KINDS[kind];
  if (!def) return { ok: false, message: "Unknown priority type." };
  const cfg = ensureClerkConfig(center);
  const expiresYear = Number.isInteger(options.expiresYear)
    ? options.expiresYear
    : (state.date?.year ?? 1260);
  const expiresSeasonIndex = Number.isInteger(options.expiresSeasonIndex)
    ? Math.max(0, Math.min(3, options.expiresSeasonIndex))
    : 3;

  const existing = cfg.priorities.find((p) => p.kind === kind);
  if (existing) {
    existing.expiresYear = expiresYear;
    existing.expiresSeasonIndex = expiresSeasonIndex;
    return {
      ok: true,
      priority: existing,
      message: `${center.name}: "${def.label}" updated to end of ${expiresYear}.`
    };
  }

  const priority = {
    id: `prio-${cfg.nextItemId++}`,
    kind,
    label: def.label,
    createdYear: state.date?.year ?? 1260,
    expiresYear,
    expiresSeasonIndex
  };
  cfg.priorities.push(priority);
  return {
    ok: true,
    priority,
    message: `${center.name}: temporary priority "${def.label}" until end of ${expiresYear}.`
  };
}

export function extendSettlementPriority(state, centerId, priorityId, addYears = 1) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const priority = cfg.priorities.find((p) => p.id === priorityId);
  if (!priority) return { ok: false, message: "Priority not found." };
  priority.expiresYear = (priority.expiresYear ?? state.date.year) + Math.max(1, Math.trunc(addYears));
  return {
    ok: true,
    priority,
    message: `${center.name}: extended "${priority.label}" to end of ${priority.expiresYear}.`
  };
}

export function removeSettlementPriority(state, centerId, priorityId) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const idx = cfg.priorities.findIndex((p) => p.id === priorityId);
  if (idx < 0) return { ok: false, message: "Priority not found." };
  const [removed] = cfg.priorities.splice(idx, 1);
  return { ok: true, removed, message: `${center.name}: cleared "${removed.label}".` };
}

export function expireSettlementPriorities(state) {
  if (!state || !Array.isArray(state.residences)) return 0;
  const curYear = state.date?.year ?? 1100;
  const curSeason = state.date?.seasonIndex ?? 0;
  let expired = 0;
  for (const res of state.residences) {
    if (!res?.clerk?.priorities?.length) continue;
    const before = res.clerk.priorities.length;
    res.clerk.priorities = res.clerk.priorities.filter((p) => {
      const expY = p?.expiresYear ?? curYear;
      const expS = p?.expiresSeasonIndex ?? 3;
      if (curYear > expY) return false;
      if (curYear === expY && curSeason > expS) return false;
      return true;
    });
    expired += before - res.clerk.priorities.length;
  }
  return expired;
}

function formatGoalLabel(goal) {
  const metricLabel = METRIC_LABELS[goal.metric] ?? goal.metric;
  if (goal.mode === "stockpile") {
    return `Hold ${goal.target} ${metricLabel}`;
  }
  if (goal.metric === "iron") return `Mine ${goal.target} iron`;
  if (goal.metric === "tools") return `Craft ${goal.target} tools`;
  if (goal.metric === "stone") return `Quarry ${goal.target} stone`;
  if (goal.metric === "wood") return `Gather ${goal.target} wood`;
  if (goal.metric === "food") return `Produce ${goal.target} food`;
  if (goal.metric === "households") return `Form ${goal.target} new household${goal.target === 1 ? "" : "s"}`;
  return `${goal.target} ${metricLabel}`;
}

export function addSettlementGoal(state, centerId, { mode = "production", metric, target } = {}) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  if (!CLERK_GOAL_MODES.includes(mode)) return { ok: false, message: "Invalid goal mode." };
  if (!CLERK_GOAL_METRICS.includes(metric)) return { ok: false, message: "Invalid goal target metric." };
  if (mode === "stockpile" && metric === "households") {
    return { ok: false, message: "Households goals use production mode (newly formed households)." };
  }
  const qty = Math.trunc(Number(target));
  if (!Number.isFinite(qty) || qty < 1) {
    return { ok: false, message: "Goal quantity must be at least 1." };
  }
  const cfg = ensureClerkConfig(center);
  const activeCount = cfg.goals.filter((g) => g.status !== "completed").length;
  if (activeCount >= MAX_GOALS_PER_SETTLEMENT) {
    return { ok: false, message: `Keep at most ${MAX_GOALS_PER_SETTLEMENT} active goals per settlement.` };
  }
  const goal = {
    id: `goal-${cfg.nextItemId++}`,
    mode,
    metric,
    target: qty,
    progress: mode === "stockpile" ? Math.max(0, Math.trunc(state.stores?.[metric] ?? 0)) : 0,
    paused: false,
    status: "active",
    label: formatGoalLabel({ mode, metric, target: qty }),
    createdYear: state.date?.year ?? 1260,
    completedYear: null,
    nextStep: "Evaluating settlement capacity",
    blocker: null
  };
  cfg.goals.push(goal);
  evaluateSettlementGoals(state, center.id);
  return { ok: true, goal, message: `${center.name}: added goal "${goal.label}".` };
}

export function updateSettlementGoal(state, centerId, goalId, patch = {}) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const goal = cfg.goals.find((g) => g.id === goalId);
  if (!goal) return { ok: false, message: "Goal not found." };
  if (patch.mode !== undefined && CLERK_GOAL_MODES.includes(patch.mode)) {
    if (patch.mode === "stockpile" && (patch.metric ?? goal.metric) === "households") {
      return { ok: false, message: "Households goals use production mode." };
    }
    goal.mode = patch.mode;
  }
  if (patch.metric !== undefined && CLERK_GOAL_METRICS.includes(patch.metric)) {
    goal.metric = patch.metric;
  }
  if (patch.target !== undefined) {
    const qty = Math.trunc(Number(patch.target));
    if (!Number.isFinite(qty) || qty < 1) {
      return { ok: false, message: "Goal quantity must be at least 1." };
    }
    goal.target = qty;
    if (goal.mode === "production" && goal.progress >= goal.target) {
      goal.progress = goal.target;
      goal.status = "completed";
      goal.completedYear = state.date?.year ?? 1260;
    } else if (goal.status === "completed" && goal.progress < goal.target) {
      goal.status = "active";
      goal.completedYear = null;
    }
  }
  goal.label = formatGoalLabel(goal);
  evaluateSettlementGoals(state, center.id);
  return { ok: true, goal, message: `${center.name}: updated goal "${goal.label}".` };
}

export function reorderSettlementGoal(state, centerId, goalId, delta = 0) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const idx = cfg.goals.findIndex((g) => g.id === goalId);
  if (idx < 0) return { ok: false, message: "Goal not found." };
  const nextIdx = Math.max(0, Math.min(cfg.goals.length - 1, idx + Math.sign(delta)));
  if (nextIdx === idx) return { ok: true, goals: cfg.goals };
  const [item] = cfg.goals.splice(idx, 1);
  cfg.goals.splice(nextIdx, 0, item);
  return { ok: true, goals: cfg.goals };
}

export function toggleSettlementGoalPaused(state, centerId, goalId) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const goal = cfg.goals.find((g) => g.id === goalId);
  if (!goal) return { ok: false, message: "Goal not found." };
  goal.paused = !goal.paused;
  evaluateSettlementGoals(state, center.id);
  return {
    ok: true,
    paused: goal.paused,
    goal,
    message: goal.paused ? `Paused goal "${goal.label}".` : `Resumed goal "${goal.label}".`
  };
}

export function removeSettlementGoal(state, centerId, goalId) {
  const center = getCenterOrNull(state, centerId);
  if (!center) return { ok: false, message: "Select an opened Herri or Hiri." };
  const cfg = ensureClerkConfig(center);
  const idx = cfg.goals.findIndex((g) => g.id === goalId);
  if (idx < 0) return { ok: false, message: "Goal not found." };
  const [removed] = cfg.goals.splice(idx, 1);
  return { ok: true, removed, message: `Removed goal "${removed.label}".` };
}

function settlementReachesDeposit(settlement, depositCoords) {
  if (!settlement || !Array.isArray(depositCoords)) return false;
  if (haversineDistanceKm(settlement.center.coords, depositCoords) <= settlement.radiusKm) {
    return true;
  }
  return settlement.memberResidences.some(
    (member) => haversineDistanceKm(member.coords, depositCoords) <= ETXE_WORK_RADIUS_KM
  );
}

export function evaluateSettlementGoals(state, centerId, options = {}) {
  const center = getCenterOrNull(state, centerId);
  if (!center || !center.clerk) return [];
  const cfg = options.mutate === false ? center.clerk : ensureClerkConfig(center);
  const rawGoals = Array.isArray(cfg.goals) ? cfg.goals : [];
  const goals = options.mutate === false ? rawGoals.map((g) => ({ ...g })) : cfg.goals;
  const settlement =
    options.settlement ??
    getSettlementOverview(state, center.id, {
      assignments: options.assignments,
      etxeRadiusKm: ETXE_WORK_RADIUS_KM,
      isRoadConnected: isResidenceConnectedToCoords,
      resolveMember: false
    });
  if (!settlement) return goals;

  const assets = settlement.worksites ?? [];
  const projects = settlement.projects ?? [];
  const activeAssets = (type) => assets.filter((a) => a.type === type && !isSitePaused(a));
  const pausedAssets = (type) => assets.filter((a) => a.type === type && isSitePaused(a));
  const activeDeposits = evaluateAllMineralDeposits(state.date?.year ?? 1260).filter((d) => d.active);
  const hasReachableDeposit = activeDeposits.some((d) => settlementReachesDeposit(settlement, d.coords));

  for (const goal of goals) {
    goal.label = formatGoalLabel(goal);
    if (goal.mode === "stockpile") {
      const liveVal = Math.max(0, Math.trunc(state.stores?.[goal.metric] ?? 0));
      goal.progress = liveVal;
      if (liveVal >= goal.target) {
        goal.status = "completed";
        goal.completedYear ??= state.date?.year ?? 1260;
        goal.blocker = null;
        goal.nextStep = "Target held";
        continue;
      }
      if (goal.status === "completed") {
        goal.status = "active";
        goal.completedYear = null;
      }
    } else if (goal.progress >= goal.target || goal.status === "completed") {
      goal.progress = Math.min(goal.target, goal.progress);
      goal.status = "completed";
      goal.completedYear ??= state.date?.year ?? 1260;
      goal.blocker = null;
      goal.nextStep = "Goal complete";
      continue;
    }

    if (goal.paused) {
      goal.status = "active";
      goal.blocker = "Paused by player";
      goal.nextStep = "Resume to continue";
      continue;
    }

    goal.blocker = null;
    goal.status = "active";

    if (goal.metric === "iron") {
      if (!isFeatureUnlocked(state, "iron")) {
        goal.status = "blocked";
        goal.blocker = "Iron mining unlocks in Era 1 (1140+).";
        goal.nextStep = "Wait for Era 1";
      } else if (activeAssets("ironMine").length > 0) {
        goal.nextStep = "Staff iron mine with Miner";
      } else if (pausedAssets("ironMine").length > 0) {
        goal.status = "blocked";
        goal.blocker = "All reachable iron mines are paused.";
        goal.nextStep = "Resume iron mine";
      } else if (projects.some((p) => p.type === "ironMine")) {
        goal.nextStep = "Complete iron mine project";
      } else if (!hasReachableDeposit) {
        goal.status = "blocked";
        goal.blocker = "No active iron deposit within reach.";
        goal.nextStep = "Expand road or etxe toward deposit";
      } else {
        goal.nextStep = "Build iron mine on reachable deposit";
      }
    } else if (goal.metric === "tools") {
      if (!isFeatureUnlocked(state, "smithy")) {
        goal.status = "blocked";
        goal.blocker = "Burdinola smithies unlock in Era 1 (1140+).";
        goal.nextStep = "Wait for Era 1";
      } else if (activeAssets("smithy").length === 0) {
        if (pausedAssets("smithy").length > 0) {
          goal.status = "blocked";
          goal.blocker = "Smithy is paused.";
          goal.nextStep = "Resume Burdinola smithy";
        } else if (projects.some((p) => p.type === "smithy")) {
          goal.nextStep = "Complete Burdinola smithy project";
        } else {
          goal.nextStep = "Build Burdinola smithy";
        }
      } else if ((state.stores?.iron ?? 0) < 1 && activeAssets("ironMine").length === 0) {
        if (pausedAssets("ironMine").length > 0) {
          goal.status = "blocked";
          goal.blocker = "No iron and iron mine is paused.";
          goal.nextStep = "Resume iron mine";
        } else if (!hasReachableDeposit) {
          goal.status = "blocked";
          goal.blocker = "No iron stored or reachable deposit for smithy.";
          goal.nextStep = "Trade iron or extend reach to deposit";
        } else {
          goal.nextStep = "Build & staff iron mine for smithy";
        }
      } else if ((state.stores?.iron ?? 0) < 1) {
        goal.nextStep = "Mine iron ore for smithy";
      } else if ((state.stores?.wood ?? 0) < 1 && activeAssets("forest").length === 0) {
        goal.status = "blocked";
        goal.blocker = "No wood stored and no active forest site.";
        goal.nextStep = "Establish woodland or trade wood";
      } else if ((state.stores?.wood ?? 0) < 1) {
        goal.nextStep = "Gather wood for smithy";
      } else {
        goal.nextStep = "Assign Smith to forge tools";
      }
    } else if (goal.metric === "stone") {
      if (activeAssets("mine").length > 0) {
        goal.nextStep = "Staff stone mine with Miner";
      } else if (pausedAssets("mine").length > 0) {
        goal.status = "blocked";
        goal.blocker = "All reachable stone mines are paused.";
        goal.nextStep = "Resume stone mine";
      } else if (!hasReachableDeposit) {
        goal.status = "blocked";
        goal.blocker = "No active rocky deposit within reach.";
        goal.nextStep = "Extend reach to a mining deposit";
      } else {
        goal.nextStep = "Build stone mine on deposit";
      }
    } else if (goal.metric === "wood") {
      if (activeAssets("forest").length > 0) {
        goal.nextStep = "Staff woodland with Forestry";
      } else if (pausedAssets("forest").length > 0) {
        goal.status = "blocked";
        goal.blocker = "All reachable woodlands are paused.";
        goal.nextStep = "Resume woodland";
      } else {
        goal.nextStep = "Establish woodland site";
      }
    } else if (goal.metric === "food") {
      if (activeAssets("field").length > 0 || activeAssets("fishery").length > 0 || activeAssets("pasture").length > 0) {
        goal.nextStep = "Staff food sites (Farmer / Fisher / Herder)";
      } else {
        goal.nextStep = "Build field or fishery";
      }
    } else if (goal.metric === "households") {
      const founders = getEligibleEtxeFounders(state);
      if (founders.length === 0) {
        const up = getUpcomingMaleHeirs(state, center.id);
        goal.status = "blocked";
        goal.blocker = formatNoHeirSummary(up, { compact: true });
        goal.nextStep = up.total > 0 ? `Wait ${up.firstTwoYears[0]}y for next founder` : "Raise a male heir";
      } else {
        goal.nextStep = "Open new etxe or marry urban migrant household";
      }
    }
  }
  return goals;
}

function incrementHouseholdGoalProgress(state, center, amount, messages = []) {
  if (!center?.clerk?.goals?.length || amount <= 0) return;
  for (const goal of center.clerk.goals) {
    if (goal.mode !== "production" || goal.metric !== "households") continue;
    if (goal.paused || goal.status === "completed") continue;
    goal.progress = Math.min(goal.target, (goal.progress ?? 0) + amount);
    if (goal.progress >= goal.target) {
      goal.status = "completed";
      goal.completedYear = state.date?.year ?? 1260;
      goal.blocker = null;
      goal.nextStep = "Goal complete";
      const text = `${center.name} Clerk: goal completed — ${goal.label}.`;
      messages.push(text);
      recordChronicleEvent(state, { category: "household", residenceId: center.id, text });
    }
  }
}

export function recordSettlementProductionForGoals(state, productionByCenter, messages = []) {
  if (!state || !productionByCenter) return;
  for (const res of state.residences ?? []) {
    if (!res?.clerk?.goals?.length) continue;
    const prod = productionByCenter.get(res.id) ?? null;
    for (const goal of res.clerk.goals) {
      if (goal.paused || goal.status === "completed") continue;
      if (goal.mode === "stockpile") {
        const liveVal = Math.max(0, Math.trunc(state.stores?.[goal.metric] ?? 0));
        goal.progress = liveVal;
        if (liveVal >= goal.target) {
          goal.status = "completed";
          goal.completedYear = state.date?.year ?? 1260;
          goal.blocker = null;
          goal.nextStep = "Target held";
          const text = `${res.name} Clerk: goal completed — ${goal.label}.`;
          messages.push(text);
          recordChronicleEvent(state, { category: "household", residenceId: res.id, text });
        }
        continue;
      }
      if (goal.metric === "households" || !prod) continue;
      const delta = Math.max(0, Math.trunc(prod[goal.metric] ?? 0));
      if (delta <= 0) continue;
      goal.progress = Math.min(goal.target, (goal.progress ?? 0) + delta);
      if (goal.progress >= goal.target) {
        goal.status = "completed";
        goal.completedYear = state.date?.year ?? 1260;
        goal.blocker = null;
        goal.nextStep = "Goal complete";
        const text = `${res.name} Clerk: goal completed — ${goal.label}.`;
        messages.push(text);
        recordChronicleEvent(state, { category: "household", residenceId: res.id, text });
      }
    }
  }
}

export function getSettlementWorkPlanSteering(state, settlement) {
  const inactive = {
    active: false,
    boostedOccupations: [],
    preferredMineType: null,
    reasonByOccupation: {},
    reasonCodeByOccupation: {}
  };
  if (!state || !settlement?.center) return inactive;
  const center = settlement.center;
  if (!isHubResidence(center) || !center.clerk?.enabled) return inactive;
  if (!isOccupationUnlocked(state, "Clerk")) return inactive;
  const clerks = getSettlementActiveClerks(state, center.id, { settlement });
  if (clerks.length === 0) return inactive;

  const cfg = ensureClerkConfig(center);
  const boosted = [];
  const reasonByOccupation = {};
  const reasonCodeByOccupation = {};
  let preferredMineType = null;

  const addBoost = (occ, reasonCode, reason) => {
    if (!boosted.includes(occ)) {
      boosted.push(occ);
      reasonByOccupation[occ] = reason;
      reasonCodeByOccupation[occ] = reasonCode;
    }
  };

  // Evaluate active goals in player priority order (skipping paused/completed/blocked)
  const goals = evaluateSettlementGoals(state, center.id, { settlement, mutate: false });
  for (const goal of goals) {
    if (goal.paused || goal.status !== "active") continue;
    const remaining = Math.max(0, goal.target - (goal.progress ?? 0));
    if (remaining <= 0) continue;

    if (goal.metric === "tools") {
      if ((state.stores?.iron ?? 0) >= 1 && (state.stores?.wood ?? 0) >= 1) {
        addBoost("Smith", "clerk_goal", `Goal: ${goal.label}`);
      }
      if ((state.stores?.iron ?? 0) < remaining) {
        addBoost("Miner", "clerk_goal", `Goal: ${goal.label} (iron)`);
        preferredMineType ??= "ironMine";
      }
      if ((state.stores?.wood ?? 0) < remaining) {
        addBoost("Forestry", "clerk_goal", `Goal: ${goal.label} (wood)`);
      }
    } else if (goal.metric === "iron") {
      addBoost("Miner", "clerk_goal", `Goal: ${goal.label}`);
      preferredMineType ??= "ironMine";
    } else if (goal.metric === "stone") {
      addBoost("Miner", "clerk_goal", `Goal: ${goal.label}`);
      preferredMineType ??= "mine";
    } else if (goal.metric === "wood") {
      addBoost("Forestry", "clerk_goal", `Goal: ${goal.label}`);
    } else if (goal.metric === "food") {
      addBoost("Farmer", "clerk_goal", `Goal: ${goal.label}`);
      addBoost("Fisher", "clerk_goal", `Goal: ${goal.label}`);
      addBoost("Herder", "clerk_goal", `Goal: ${goal.label}`);
    }
  }

  // Apply temporary priorities after explicit goals
  for (const prio of cfg.priorities) {
    if (prio.kind === "focus_iron") {
      addBoost("Miner", "clerk_priority", "Priority: Focus on iron");
      addBoost("Smith", "clerk_priority", "Priority: Focus on iron");
      preferredMineType ??= "ironMine";
    } else if (prio.kind === "secure_food") {
      addBoost("Farmer", "clerk_priority", "Priority: Secure food");
      addBoost("Fisher", "clerk_priority", "Priority: Secure food");
      addBoost("Herder", "clerk_priority", "Priority: Secure food");
    } else if (prio.kind === "build_materials") {
      addBoost("Forestry", "clerk_priority", "Priority: Timber & stone");
      addBoost("Miner", "clerk_priority", "Priority: Timber & stone");
    } else if (prio.kind === "develop_trade") {
      addBoost("Forestry", "clerk_priority", "Priority: Develop trade");
    }
  }

  if (boosted.length === 0 && !preferredMineType) {
    return inactive;
  }

  return {
    active: true,
    boostedOccupations: boosted,
    preferredMineType,
    reasonByOccupation,
    reasonCodeByOccupation
  };
}

function chooseSafePaymentResource(state, option, reserveFloor) {
  const preferredOrder = ["stone", "wood", "livestock", "food", "gold"];
  const safeQuotes = (option.paymentQuotes ?? []).filter((q) => {
    if (!q.ok || !q.affordable) return false;
    const floor = reserveFloor?.[q.resource] ?? 0;
    return (state.stores?.[q.resource] ?? 0) - q.amount >= floor;
  });
  if (safeQuotes.length === 0) return null;
  safeQuotes.sort((a, b) => {
    const overDiff = (a.overpayValue ?? 0) - (b.overpayValue ?? 0);
    if (overDiff !== 0) return overDiff;
    return preferredOrder.indexOf(a.resource) - preferredOrder.indexOf(b.resource);
  });
  return safeQuotes[0];
}

export function selectClerkMarriageOption(
  state,
  center,
  {
    partnerScenarios = [],
    reserveFloor = null,
    purpose = "marriage",
    targetId = "",
    manId = ""
  } = {}
) {
  const cfg = ensureClerkConfig(center);
  const floor = reserveFloor ?? getSettlementReserveFloor(state, center);
  const allOptions = getMarriageOptions(state, partnerScenarios);
  const eligible = allOptions
    .map((option) => ({
      option,
      payment: chooseSafePaymentResource(state, option, floor)
    }))
    .filter((entry) => Boolean(entry.payment));

  if (eligible.length === 0) {
    return {
      ok: false,
      reason: "No affordable marriage match within reserve floor.",
      poolSize: 0
    };
  }

  if (eligible.length === 1) {
    return {
      ok: true,
      option: eligible[0].option,
      partner: eligible[0].option.partner,
      paymentResource: eligible[0].payment.resource,
      quote: eligible[0].payment,
      poolSize: 1,
      weight: 1
    };
  }

  const minVal = Math.min(...eligible.map((entry) => entry.option.requiredValue));
  const recent = (cfg?.marriageHistory ?? []).slice(-6);
  const lastPartnerId = recent.length > 0 ? recent[recent.length - 1].partnerId : null;

  const weighted = eligible.map((entry) => {
    const val = Math.max(1, entry.option.requiredValue);
    const costWeight = 0.25 + 0.75 * Math.pow(minVal / val, 1.8);
    const recentCount = recent.filter((h) => h.partnerId === entry.option.partner.id).length;
    const isImmediateRepeat = lastPartnerId === entry.option.partner.id;
    const diversityWeight = Math.max(
      0.2,
      Math.pow(0.68, recentCount) * (isImmediateRepeat ? 0.75 : 1)
    );
    return {
      ...entry,
      weight: costWeight * diversityWeight
    };
  });

  const totalWeight = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  const historyLen = cfg?.marriageHistory?.length ?? 0;
  const seedKey = `${state.rngState ?? 0}|${state.scenarioId ?? ""}|${center.id}|${purpose}|${targetId}|${manId}|${state.date?.year ?? 0}|${state.date?.seasonIndex ?? 0}|${historyLen}`;
  const draw = (fnv1a32(seedKey) >>> 0) / 4294967296;
  const target = draw * totalWeight;

  let acc = 0;
  let chosen = weighted[weighted.length - 1];
  for (const entry of weighted) {
    acc += entry.weight;
    if (target <= acc) {
      chosen = entry;
      break;
    }
  }

  return {
    ok: true,
    option: chosen.option,
    partner: chosen.option.partner,
    paymentResource: chosen.payment.resource,
    quote: chosen.payment,
    poolSize: eligible.length,
    weight: chosen.weight / totalWeight
  };
}

function recordClerkMarriage(center, partnerId, year, seasonIndex) {
  const cfg = ensureClerkConfig(center);
  cfg.marriageHistory.push({ partnerId, year, seasonIndex });
  if (cfg.marriageHistory.length > 12) {
    cfg.marriageHistory = cfg.marriageHistory.slice(-12);
  }
}

function canAffordAboveReserve(state, cost, reserveFloor) {
  if (!canAfford(state, cost)) return false;
  for (const [res, amt] of Object.entries(cost ?? {})) {
    const floor = reserveFloor?.[res] ?? 0;
    if ((state.stores?.[res] ?? 0) - amt < floor) return false;
  }
  return true;
}

function destinationCoordsForOffset(origin, distanceKm, bearingRad) {
  const dLat = (distanceKm / 111.32) * Math.cos(bearingRad);
  const dLon = (distanceKm / (111.32 * Math.cos((origin[0] * Math.PI) / 180))) * Math.sin(bearingRad);
  return [Number((origin[0] + dLat).toFixed(5)), Number((origin[1] + dLon).toFixed(5))];
}

function isFarEnoughFromExisting(state, coords, reservedCoords = []) {
  for (const r of state.residences ?? []) {
    if (haversineDistanceKm(r.coords, coords) < MIN_SITE_SPACING_KM) return false;
  }
  for (const a of state.assets ?? []) {
    if (haversineDistanceKm(a.coords, coords) < MIN_SITE_SPACING_KM) return false;
  }
  for (const p of state.projects ?? []) {
    if (haversineDistanceKm(p.coords, coords) < MIN_SITE_SPACING_KM) return false;
  }
  for (const rc of reservedCoords) {
    if (haversineDistanceKm(rc, coords) < MIN_SITE_SPACING_KM) return false;
  }
  return true;
}

const buildSiteCandidateCache = new Map();
const MAX_BUILD_SITE_CACHE = 4096;

function getEraEpoch(year = 1260) {
  if (year >= 1350) return 4;
  if (year >= 1260) return 3;
  if (year >= 1200) return 2;
  if (year >= 1140) return 1;
  return 0;
}

function getCachedBuildCandidates(originCoords, type, year) {
  const key = `${Number(originCoords[0]).toFixed(5)},${Number(originCoords[1]).toFixed(5)}|${type}|${getDepositEpochKey(year)}|${getEraEpoch(year)}`;
  const cached = buildSiteCandidateCache.get(key);
  if (cached) return cached;
  const list = [];
  for (const ringKm of CANDIDATE_RINGS_KM) {
    for (let i = 0; i < CANDIDATE_BEARINGS; i += 1) {
      const bearing = (Math.PI * 2 * i) / CANDIDATE_BEARINGS;
      const coords = destinationCoordsForOffset(originCoords, ringKm, bearing);
      if (evaluateBuildSite(type, coords, year).valid) {
        list.push(coords);
      }
    }
  }
  if (buildSiteCandidateCache.size >= MAX_BUILD_SITE_CACHE) {
    buildSiteCandidateCache.clear();
  }
  buildSiteCandidateCache.set(key, list);
  return list;
}

function findLegalSiteForBuild(state, settlement, type, reservedCoords = []) {
  const year = state.date?.year ?? 1260;

  if (type === "mine" || type === "ironMine") {
    const deposits = evaluateAllMineralDeposits(year).filter((d) => d.active);
    for (const dep of deposits) {
      if (!settlementReachesDeposit(settlement, dep.coords)) continue;
      if (!isFarEnoughFromExisting(state, dep.coords, reservedCoords)) continue;
      const check = evaluateBuildSite(type, dep.coords, year);
      if (check.valid) return dep.coords;
    }
    return null;
  }

  if (type === "port") {
    const ports = evaluateAllPortSites(year);
    for (const port of ports) {
      const coords = port.center ?? port.coords;
      if (!coords || !settlementReachesDeposit(settlement, coords)) continue;
      if (state.assets.some((a) => a.type === "port" && a.portSiteId === port.id)) continue;
      if (state.projects.some((p) => p.type === "port" && p.portSiteId === port.id)) continue;
      if (evaluateBuildSite("port", coords, year).valid) return coords;
    }
    return null;
  }

  for (const originRes of settlement.memberResidences) {
    const candidates = getCachedBuildCandidates(originRes.coords, type, year);
    for (const coords of candidates) {
      if (!isFarEnoughFromExisting(state, coords, reservedCoords)) continue;
      return coords;
    }
  }
  return null;
}

function tryBuildRoadTowardDeposit(state, settlement, reservedCoords, reserveFloor) {
  const roadDef = BUILD_TYPES.road;
  if (!roadDef || !canAffordAboveReserve(state, roadDef.cost, reserveFloor)) return null;
  if ((state.projects ?? []).some((p) => p.type === "road" && settlementReachesDeposit(settlement, p.coords))) {
    return null;
  }
  const year = state.date?.year ?? 1260;
  const deposits = evaluateAllMineralDeposits(year).filter((d) => d.active);
  const outOfReach = deposits
    .map((dep) => {
      const nearest = settlement.memberResidences
        .map((r) => ({ res: r, dist: haversineDistanceKm(r.coords, dep.coords) }))
        .sort((a, b) => a.dist - b.dist)[0];
      return nearest ? { dep, ...nearest } : null;
    })
    .filter((entry) => entry && entry.dist > ETXE_WORK_RADIUS_KM && entry.dist <= 6.5)
    .sort((a, b) => a.dist - b.dist);

  for (const target of outOfReach) {
    const start = target.res.coords;
    const stepRatio = Math.min(1, 1.3 / target.dist);
    const dest = [
      Number((start[0] + (target.dep.coords[0] - start[0]) * stepRatio).toFixed(5)),
      Number((start[1] + (target.dep.coords[1] - start[1]) * stepRatio).toFixed(5))
    ];
    if (!isFarEnoughFromExisting(state, dest, reservedCoords)) continue;
    const started = startRoadProject(state, start, dest);
    if (started.ok) {
      reservedCoords.push(dest);
      return { project: started.project, depositName: target.dep.name };
    }
  }
  return null;
}

function decideNextBuildCandidate(state, settlement, { reserveFloor, reservedPersonIds, report }) {
  const center = settlement.center;
  const cfg = ensureClerkConfig(center);
  const assets = settlement.worksites ?? [];
  const projects = settlement.projects ?? [];
  const activeTypes = new Set(projects.map((p) => p.type));
  const population = getPopulation(state);
  const food = state.stores?.food ?? 0;

  // Limit simultaneous Clerk-driven projects per settlement to avoid exhausting labor
  const unpausedProjects = projects.filter((p) => !isSitePaused(p));
  if (unpausedProjects.length >= 2) {
    return null;
  }

  const goals = evaluateSettlementGoals(state, center.id, { settlement });
  const prioKinds = new Set(cfg.priorities.map((p) => p.kind));

  const candidates = [];
  const foodSitesCount = assets.filter((a) => a.type === "field" || a.type === "fishery").length;
  const hasIdleField = assets.some((a) => a.type === "field" && isSitePaused(a));

  const maxFoodSites = cfg.policy.maxFoodSites;
  const underFoodSiteCap = maxFoodSites === null || foodSitesCount < maxFoodSites;

  // 1. Food safety first
  if (
    underFoodSiteCap &&
    !hasIdleField &&
    !activeTypes.has("field") &&
    (food < reserveFloor.food || population > foodSitesCount * 3 + 2 || prioKinds.has("secure_food"))
  ) {
    candidates.push({ type: "field", focusKey: "food:field", reason: "secure local food supply" });
  }

  // 2. Active goal-driven infrastructure
  for (const goal of goals) {
    if (goal.paused || goal.status !== "active") continue;
    if (goal.metric === "iron" || (goal.metric === "tools" && (state.stores?.iron ?? 0) < 1)) {
      if (isFeatureUnlocked(state, "iron") && !assets.some((a) => a.type === "ironMine") && !activeTypes.has("ironMine")) {
        candidates.push({ type: "ironMine", focusKey: "goal:ironMine", reason: `goal: ${goal.label}` });
      }
    }
    if (goal.metric === "tools" && isFeatureUnlocked(state, "smithy")) {
      if (!assets.some((a) => a.type === "smithy") && !activeTypes.has("smithy")) {
        candidates.push({ type: "smithy", focusKey: "goal:smithy", reason: `goal: ${goal.label}` });
      }
    }
    if (goal.metric === "wood" && !assets.some((a) => a.type === "forest") && !activeTypes.has("forest")) {
      candidates.push({ type: "forest", focusKey: "goal:forest", reason: `goal: ${goal.label}` });
    }
    if (goal.metric === "stone" && !activeTypes.has("mine")) {
      const existingStoneMines = assets.filter((a) => a.type === "mine");
      const anyIdleStoneMine = existingStoneMines.some((a) => isSitePaused(a));
      const minersCount = getLivingPeople(state).filter(
        (p) =>
          canWork(p) &&
          settlement.memberResidenceIds.has(p.residenceId) &&
          (p.occupation === "Miner" || p.autoOccupation === "Miner")
      ).length;
      if (!anyIdleStoneMine && (existingStoneMines.length === 0 || minersCount >= existingStoneMines.length)) {
        candidates.push({ type: "mine", focusKey: "goal:mine", reason: `goal: ${goal.label}` });
      }
    }
  }

  // 3. Iron bottleneck + smithy synergy (when iron is scarce)
  if (
    isFeatureUnlocked(state, "iron") &&
    (prioKinds.has("focus_iron") || (state.stores?.iron ?? 0) <= 1) &&
    !assets.some((a) => a.type === "ironMine") &&
    !activeTypes.has("ironMine")
  ) {
    candidates.push({
      type: "ironMine",
      focusKey: "iron:mine",
      reason: prioKinds.has("focus_iron") ? "priority: Focus on iron" : "iron shortage bottleneck"
    });
  }
  if (
    isFeatureUnlocked(state, "smithy") &&
    (prioKinds.has("focus_iron") || assets.some((a) => a.type === "ironMine") || (state.stores?.iron ?? 0) >= 2) &&
    !assets.some((a) => a.type === "smithy") &&
    !activeTypes.has("smithy")
  ) {
    candidates.push({ type: "smithy", focusKey: "iron:smithy", reason: "process iron into tools" });
  }

  // 4. Trade port under Develop Trade priority
  if (
    isFeatureUnlocked(state, "ports") &&
    prioKinds.has("develop_trade") &&
    !assets.some((a) => a.type === "port") &&
    !activeTypes.has("port")
  ) {
    candidates.push({ type: "port", focusKey: "trade:port", reason: "priority: Develop trade" });
  }

  // 5. Timber bottleneck
  if (
    (prioKinds.has("build_materials") || (state.stores?.wood ?? 0) < reserveFloor.wood) &&
    !assets.some((a) => a.type === "forest") &&
    !activeTypes.has("forest")
  ) {
    candidates.push({ type: "forest", focusKey: "materials:forest", reason: "local timber supply" });
  }

  // 6. New rural etxe when housing tight or growth goal/priority active
  const memberEtxeak = settlement.memberEtxeak ?? [];
  const hasUnopenedEtxe = (state.residences ?? []).some(
    (r) =>
      r &&
      r.opened === false &&
      settlement.memberResidences.some((m) => haversineDistanceKm(m.coords, r.coords) <= settlement.radiusKm)
  );
  const totalRuralCap = memberEtxeak.reduce((sum, r) => sum + getResidenceCapacity(r), 0);
  const totalRuralPop = memberEtxeak.reduce((sum, r) => sum + getResidencePopulation(state, r.id), 0);
  const housingTight = totalRuralCap === 0
    ? getResidencePopulation(state, center.id) >= Math.floor(getResidenceCapacity(center) * 0.6)
    : totalRuralPop >= Math.floor(totalRuralCap * 0.75);
  const wantsHouseholds =
    prioKinds.has("grow_households") ||
    goals.some((g) => g.metric === "households" && g.status === "active" && !g.paused);
  const unreservedFounders = getEligibleEtxeFounders(state).filter((p) => !reservedPersonIds.has(p.id));

  const maxRuralEtxeak = cfg.policy.maxRuralEtxeak;
  const underEtxeCap = maxRuralEtxeak === null || memberEtxeak.length < maxRuralEtxeak;

  if (
    underEtxeCap &&
    !hasUnopenedEtxe &&
    !activeTypes.has("etxe") &&
    unreservedFounders.length > 0 &&
    (housingTight || wantsHouseholds) &&
    food >= reserveFloor.food
  ) {
    candidates.push({
      type: "etxe",
      focusKey: "expand:etxe",
      reason: wantsHouseholds ? "household growth priority/goal" : "housing near capacity"
    });
  }

  if (candidates.length === 0) return null;

  // Apply 2-season anti-churn hysteresis when previous focus is still present & urgent food isn't overriding
  let chosen = candidates[0];
  if (
    cfg.lastFocusKey &&
    cfg.lastFocusAge < HYSTERESIS_SEASONS &&
    candidates[0].focusKey !== "food:field"
  ) {
    const stick = candidates.find((c) => c.focusKey === cfg.lastFocusKey);
    if (stick) chosen = stick;
  }

  const def = BUILD_TYPES[chosen.type];
  if (!def) return null;
  if (def.minEra && !isFeatureUnlocked(state, chosen.type === "ironMine" ? "iron" : chosen.type)) {
    return null;
  }

  if (!canAffordAboveReserve(state, def.cost, reserveFloor)) {
    report.blocked.push({
      kind: "build",
      target: def.label,
      reason: `Waiting for supplies above reserve floor (${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(", ")}).`
    });
    return null;
  }

  return chosen;
}

export function runSettlementClerks(
  state,
  { partnerScenarios = [], messages = [], assignments = null } = {}
) {
  const results = [];
  if (!state || !isOccupationUnlocked(state, "Clerk")) {
    return results;
  }

  const resolvedAssignments =
    assignments ??
    resolveSettlementAssignments(state, {
      etxeRadiusKm: ETXE_WORK_RADIUS_KM,
      isRoadConnected: isResidenceConnectedToCoords
    });

  // Shared family-wide reservation ledger so zero candidates/houses/coords are double-booked
  const reservationLedger = {
    personIds: new Set(),
    residenceIds: new Set(),
    householdIds: new Set(),
    coords: []
  };

  const delegatedCenters = resolvedAssignments.centers
    .filter((s) => isHubResidence(s.center) && s.center.clerk?.enabled)
    .sort((a, b) =>
      compareCenterCandidates(
        { center: a.center, distanceKm: 0 },
        { center: b.center, distanceKm: 0 }
      )
    );

  for (const settlement of delegatedCenters) {
    const center = settlement.center;
    const cfg = ensureClerkConfig(center);
    ensureSettlementHouseholds(state, center);

    const activeClerks = getSettlementActiveClerks(state, center.id, { settlement });
    if (activeClerks.length === 0) {
      cfg.lastReport = {
        year: state.date.year,
        season: getCurrentSeason(state),
        activeClerkId: null,
        activeClerkName: null,
        actions: [],
        reservations: [],
        blocked: [{ kind: "clerk", target: center.name, reason: "No Clerk assigned — proposal-only mode active." }],
        nextSteps: ["Assign a working-age Clerk to enable autonomous execution."]
      };
      results.push({ centerId: center.id, report: cfg.lastReport });
      continue;
    }

    const clerk = activeClerks[0];
    const reserveFloor = getSettlementReserveFloor(state, center);
    const report = {
      year: state.date.year,
      season: getCurrentSeason(state),
      activeClerkId: clerk.id,
      activeClerkName: `${clerk.givenName} ${clerk.surname}`,
      actions: [],
      reservations: [],
      blocked: [],
      nextSteps: []
    };

    // Phase 1: Urgent succession (member etxeak + urban households)
    const etxeSuccessionTargets = settlement.memberEtxeak
      .filter((r) => isEtxeInheritable(state, r) && !reservationLedger.residenceIds.has(r.id))
      .map((r) => {
        const status = getEtxeParentCoupleStatus(state, r);
        const urgency = !status.father && !status.mother ? 0 : !status.father ? 1 : 2;
        return { kind: "etxe", target: r, urgency, id: r.id };
      });

    const hhSummary = settlement.center.households ?? [];
    const urbanSuccessionTargets = hhSummary
      .filter((hh) => !reservationLedger.householdIds.has(hh.id))
      .map((hh) => ({ hh, status: getUrbanHouseholdStatus(state, center, hh) }))
      .filter(({ status }) => status.status === "needs_succession" || (status.status === "vacant" && status.inheritable))
      .map(({ hh, status }) => {
        const urgency = !status.father && !status.mother ? 0 : !status.father ? 1 : 2;
        return { kind: "household", target: hh, status, urgency, id: hh.id };
      });

    const allSuccessions = [...etxeSuccessionTargets, ...urbanSuccessionTargets].sort(
      (a, b) => a.urgency - b.urgency || String(a.id).localeCompare(String(b.id))
    );

    for (const item of allSuccessions) {
      if (item.kind === "etxe") {
        const res = item.target;
        const heirs = getEligibleEtxeHeirs(state, res.id).filter(
          (p) => !reservationLedger.personIds.has(p.id)
        );
        if (heirs.length === 0) {
          const up = getUpcomingMaleHeirs(state, res);
          report.blocked.push({
            kind: "succession",
            target: res.name,
            reason: `No eligible heir available. ${formatNoHeirSummary(up, { compact: true })}`
          });
          continue;
        }
        const heir = heirs[0];
        const slotsNeeded = heir.residenceId === res.id ? 1 : 2;
        const reloc = planSuccessionRelocations(state, res.id, heir.id, slotsNeeded);
        if (!reloc.ok) {
          report.blocked.push({
            kind: "succession",
            target: res.name,
            reason: reloc.reason
          });
          reservationLedger.residenceIds.add(res.id);
          continue;
        }
        const match = selectClerkMarriageOption(state, center, {
          partnerScenarios,
          reserveFloor,
          purpose: "inherit_etxe",
          targetId: res.id,
          manId: heir.id
        });
        if (!match.ok) {
          report.blocked.push({
            kind: "succession",
            target: res.name,
            reason: match.reason
          });
          reservationLedger.residenceIds.add(res.id);
          continue;
        }
        const executed = inheritEtxeWithMarriage(
          state,
          res.id,
          heir.id,
          match.partner,
          match.paymentResource
        );
        if (executed.ok) {
          reservationLedger.personIds.add(heir.id);
          reservationLedger.residenceIds.add(res.id);
          recordClerkMarriage(center, match.partner.id, state.date.year, state.date.seasonIndex);
          const text = `${center.name} Clerk executed succession: ${executed.man.givenName} ${executed.man.surname} inherited ${res.name} (married ${executed.woman.givenName} ${executed.woman.surname}, ${match.partner.familyName}).`;
          messages.push(text);
          report.actions.push({ kind: "succession", target: res.name, text });
        } else {
          report.blocked.push({ kind: "succession", target: res.name, reason: executed.message });
        }
      } else {
        const hh = item.target;
        const heirs = getEligibleEtxeHeirs(state, center.id).filter(
          (p) => !reservationLedger.personIds.has(p.id)
        );
        if (heirs.length === 0) {
          const up = getUpcomingMaleHeirs(state, center);
          report.blocked.push({
            kind: "succession",
            target: `${center.name} · ${hh.name}`,
            reason: `No eligible heir available. ${formatNoHeirSummary(up, { compact: true })}`
          });
          continue;
        }
        const heir = heirs[0];
        const slotsNeeded = heir.residenceId === center.id ? 1 : 2;
        if (getResidencePopulation(state, center.id) + slotsNeeded > getResidenceCapacity(center)) {
          report.blocked.push({
            kind: "succession",
            target: `${center.name} · ${hh.name}`,
            reason: `Housing full in ${center.name} (${getResidencePopulation(state, center.id)}/${getResidenceCapacity(center)}).`
          });
          continue;
        }
        const match = selectClerkMarriageOption(state, center, {
          partnerScenarios,
          reserveFloor,
          purpose: "inherit_hh",
          targetId: hh.id,
          manId: heir.id
        });
        if (!match.ok) {
          report.blocked.push({
            kind: "succession",
            target: `${center.name} · ${hh.name}`,
            reason: match.reason
          });
          continue;
        }
        const executed = inheritUrbanHouseholdWithMarriage(
          state,
          center.id,
          hh.id,
          heir.id,
          match.partner,
          match.paymentResource
        );
        if (executed.ok) {
          reservationLedger.personIds.add(heir.id);
          reservationLedger.householdIds.add(hh.id);
          recordClerkMarriage(center, match.partner.id, state.date.year, state.date.seasonIndex);
          const text = `${center.name} Clerk executed urban succession: ${executed.man.givenName} ${executed.man.surname} inherited ${hh.name} (married ${executed.woman.givenName} ${executed.woman.surname}).`;
          messages.push(text);
          report.actions.push({ kind: "succession", target: hh.name, text });
        } else {
          report.blocked.push({ kind: "succession", target: hh.name, reason: executed.message });
        }
      }
    }

    // Phase 2: Conserve sole eligible heir if any member house is at risk or aging near succession
    const unreservedHeirs = getEligibleEtxeFounders(state).filter(
      (p) => !reservationLedger.personIds.has(p.id)
    );
    const hasPendingOrNearRisk =
      settlement.memberEtxeak.some((r) => {
        const s = getEtxeParentCoupleStatus(state, r);
        return s.inheritable || (s.mother && s.mother.age >= 36);
      }) ||
      (center.households ?? []).some((hh) => {
        const s = getUrbanHouseholdStatus(state, center, hh);
        return s.status === "needs_succession" || (s.mother && s.mother.age >= 36);
      });

    if (cfg.policy.conserveOnlyHeir && unreservedHeirs.length === 1 && hasPendingOrNearRisk) {
      const conserved = unreservedHeirs[0];
      reservationLedger.personIds.add(conserved.id);
      report.reservations.push({
        personId: conserved.id,
        personName: `${conserved.givenName} ${conserved.surname}`,
        reason: "Conserved sole eligible heir for urgent or upcoming succession."
      });
    }

    // Phase 3: Open already-built unopened member etxeak
    const unopenedEtxeak = (state.residences ?? [])
      .filter(
        (r) =>
          r &&
          r.opened === false &&
          !reservationLedger.residenceIds.has(r.id) &&
          settlement.memberResidences.some(
            (member) => haversineDistanceKm(member.coords, r.coords) <= settlement.radiusKm
          )
      )
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));

    for (const unopened of unopenedEtxeak) {
      const founders = getEligibleEtxeFounders(state).filter(
        (p) => !reservationLedger.personIds.has(p.id)
      );
      if (founders.length === 0) {
        report.blocked.push({
          kind: "founding",
          target: unopened.name,
          reason: cfg.policy.conserveOnlyHeir && report.reservations.length > 0
            ? "Waiting: sole eligible heir conserved for succession."
            : "Waiting: no unreserved eligible male founder."
        });
        continue;
      }
      const founder = founders[0];
      const match = selectClerkMarriageOption(state, center, {
        partnerScenarios,
        reserveFloor,
        purpose: "open_etxe",
        targetId: unopened.id,
        manId: founder.id
      });
      if (!match.ok) {
        report.blocked.push({ kind: "founding", target: unopened.name, reason: match.reason });
        continue;
      }
      const opened = establishEtxeWithMarriage(
        state,
        unopened.id,
        founder.id,
        match.partner,
        match.paymentResource
      );
      if (opened.ok) {
        reservationLedger.personIds.add(founder.id);
        reservationLedger.residenceIds.add(unopened.id);
        recordClerkMarriage(center, match.partner.id, state.date.year, state.date.seasonIndex);
        incrementHouseholdGoalProgress(state, center, 1, messages);
        const text = `${center.name} Clerk opened ${opened.residence.name} (${opened.man.givenName} ${opened.man.surname} & ${opened.woman.givenName} ${opened.woman.surname}, ${match.partner.familyName}).`;
        messages.push(text);
        report.actions.push({ kind: "founding", target: opened.residence.name, text });
      } else {
        report.blocked.push({ kind: "founding", target: unopened.name, reason: opened.message });
      }
    }

    // Phase 4: Marry awaiting migrant single-head urban households into birth-capable couples
    const awaitingHouseholds = (center.households ?? [])
      .filter((hh) => !reservationLedger.householdIds.has(hh.id))
      .map((hh) => ({ hh, status: getUrbanHouseholdStatus(state, center, hh) }))
      .filter(({ status }) => status.status === "awaiting_spouse");

    for (const { hh } of awaitingHouseholds) {
      const singleHeadId = hh.headPersonIds?.[0];
      const singleHead = getLivingPeople(state).find((p) => p.id === singleHeadId);
      if (!singleHead || singleHead.sex !== "M" || reservationLedger.personIds.has(singleHead.id)) {
        continue;
      }
      const availableFounders = getEligibleEtxeFounders(state).filter(
        (p) => p.id === singleHead.id && !reservationLedger.personIds.has(p.id)
      );
      if (availableFounders.length === 0) continue;
      const match = selectClerkMarriageOption(state, center, {
        partnerScenarios,
        reserveFloor,
        purpose: "urban_marriage",
        targetId: hh.id,
        manId: singleHead.id
      });
      if (!match.ok) {
        report.blocked.push({ kind: "marriage", target: hh.name, reason: match.reason });
        continue;
      }
      const married = establishUrbanHouseholdMarriage(
        state,
        center.id,
        hh.id,
        singleHead.id,
        match.partner,
        match.paymentResource
      );
      if (married.ok) {
        reservationLedger.personIds.add(singleHead.id);
        reservationLedger.householdIds.add(hh.id);
        recordClerkMarriage(center, match.partner.id, state.date.year, state.date.seasonIndex);
        incrementHouseholdGoalProgress(state, center, 1, messages);
        const text = `${center.name} Clerk arranged marriage for ${married.household.name} (${married.man.givenName} & ${married.woman.givenName}).`;
        messages.push(text);
        report.actions.push({ kind: "marriage", target: married.household.name, text });
      } else {
        report.blocked.push({ kind: "marriage", target: hh.name, reason: married.message });
      }
    }

    // Phase 5: Local expansion planning (worthwhile building, connecting road, or new rural etxe)
    const buildChoice = decideNextBuildCandidate(state, settlement, {
      reserveFloor,
      reservedPersonIds: reservationLedger.personIds,
      report
    });
    if (buildChoice) {
      let site = findLegalSiteForBuild(state, settlement, buildChoice.type, reservationLedger.coords);
      if (!site && (buildChoice.type === "ironMine" || buildChoice.type === "mine")) {
        const roadStarted = tryBuildRoadTowardDeposit(
          state,
          settlement,
          reservationLedger.coords,
          reserveFloor
        );
        if (roadStarted) {
          cfg.lastFocusKey = buildChoice.focusKey;
          cfg.lastFocusAge = 1;
          const text = `${center.name} Clerk started a connecting road toward ${roadStarted.depositName}.`;
          messages.push(text);
          report.actions.push({ kind: "build", target: roadStarted.project.name, text });
        } else {
          report.blocked.push({
            kind: "build",
            target: BUILD_TYPES[buildChoice.type]?.label ?? buildChoice.type,
            reason: "No reachable eligible deposit site found."
          });
        }
      } else if (site) {
        const started = startProject(state, buildChoice.type, site);
        if (started.ok) {
          reservationLedger.coords.push(site);
          const sameFocus = cfg.lastFocusKey === buildChoice.focusKey;
          cfg.lastFocusKey = buildChoice.focusKey;
          cfg.lastFocusAge = sameFocus ? cfg.lastFocusAge + 1 : 1;
          const text = `${center.name} Clerk started ${started.project.name} (${buildChoice.reason}).`;
          messages.push(text);
          recordChronicleEvent(state, {
            category: "build",
            residenceId: center.id,
            text
          });
          report.actions.push({ kind: "build", target: started.project.name, text });
        } else {
          report.blocked.push({
            kind: "build",
            target: BUILD_TYPES[buildChoice.type]?.label ?? buildChoice.type,
            reason: started.message
          });
        }
      } else {
        report.blocked.push({
          kind: "build",
          target: BUILD_TYPES[buildChoice.type]?.label ?? buildChoice.type,
          reason: "No legal build site available nearby."
        });
      }
    } else if (cfg.lastFocusKey) {
      cfg.lastFocusAge += 1;
    }

    const updatedGoals = evaluateSettlementGoals(state, center.id, { settlement });
    for (const g of updatedGoals) {
      if (!g.paused && g.status === "active") {
        report.nextSteps.push(`${g.label}: ${g.nextStep}`);
      }
    }

    cfg.lastReport = report;
    results.push({ centerId: center.id, report });
  }

  return results;
}
