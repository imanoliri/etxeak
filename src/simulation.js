import { OCCUPATIONS, STARTING_SCENARIOS } from "./scenarios.js";
import { checkEraTransition, getEraInfo, isFeatureUnlocked, isOccupationUnlocked } from "./eras.js";
import { ensureToolState, resolveSmithyWork, useToolBonus } from "./tools.js";
import { ensureMaritimeState, resolveExpeditionsSeason } from "./maritime.js";
import {
  awardMonumentCompletionRenown,
  ensureRenownState,
  resolveAnnualMonumentRenown
} from "./renown.js";
import { ensureInvasionState, resolveInvasionSeason } from "./invasions.js";
import {
  ETXE_RADIUS_KM,
  HERRI_CAPACITY,
  HERRI_HOUSEHOLD_CAP,
  HERRI_RADIUS_KM,
  HIRI_CAPACITY,
  HIRI_HOUSEHOLD_CAP,
  HIRI_RADIUS_KM,
  autoMigrateSurplusAdultsToHiri,
  canResidenceWorkCoords,
  ensureSettlementHouseholds,
  getHiriSummary,
  getResidenceManagingCenter,
  getResidenceTier,
  getSettlementOverview,
  getUnifiedWorkResidences,
  hasHiriPolicy,
  isPortChartered,
  resolveSettlementAssignments,
  setResidenceCenterOverride
} from "./settlements.js";
import {
  expireSettlementPriorities,
  getSettlementWorkPlanSteering,
  recordSettlementProductionForGoals,
  runSettlementClerks
} from "./clerk.js";
import { createFoundingHeraldry, ensureHeraldryState } from "./heraldry.js";
import { evaluateBuildSite, getMonumentSiteAt, getPortSiteAt } from "./geography.js";
import { generateInitialFinds } from "./finds.js";
import { getEtxeWarningState } from "./households.js";
import { ensureProposalState, syncHouseholdProposals } from "./proposals.js";
import { advanceNeighborsSeason, createNeighborStates } from "./neighbors.js";
import {
  findNearestBuildAnchor,
  getConnectedForeignFoundingEtxeak,
  isResidenceConnectedToCoords,
  resolveRoadStart,
  ROAD_LINK_TOLERANCE_KM
} from "./roads.js";
import { buildChildSurnames, getPersonSurnames, pickNewbornGivenName } from "./names.js";
import {
  closeOccupationSpell,
  ensureChronicleState,
  recordChronicleEvent,
  recordOccupationSpell
} from "./chronicles.js";
import {
  addNewbornLivestock,
  ageLivestockOneYear,
  ensureLivestockState,
  getLivingLivestock,
  getLivestockLifeStage,
  getLivestockSummary,
  getSlaughterFoodYield,
  hasBreedingPair,
  removeLivestock,
  slaughterOneForEmergency
} from "./livestock.js";

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
export const WORK_AGE = 12;
export const MOTHER_MIN_BIRTH_AGE = 18;
export const MOTHER_MAX_BIRTH_AGE = 42;
export const ETXE_CAPACITY = 8;
export const ETXE_WORK_RADIUS_KM = 1.5;

export const BUILD_TYPES = {
  etxe: {
    label: "New etxe",
    cost: { wood: 8, stone: 4 },
    workRequired: 4,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "etxe"
  },
  field: {
    label: "Clear field",
    cost: { wood: 3 },
    workRequired: 3,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "field"
  },
  pasture: {
    label: "Establish pasture",
    cost: { wood: 2 },
    minLivestock: 2,
    workRequired: 2,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "pasture"
  },
  forest: {
    label: "Establish woodland",
    cost: { food: 2 },
    workRequired: 2,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "forest"
  },
  mine: {
    label: "Establish mine",
    cost: { wood: 10, stone: 10 },
    workRequired: 10,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "mine"
  },
  ironMine: {
    label: "Establish iron mine",
    minEra: 1,
    cost: { wood: 10, stone: 8 },
    workRequired: 8,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "ironMine"
  },
  smithy: {
    label: "Build burdinola",
    minEra: 1,
    cost: { wood: 10, stone: 8 },
    workRequired: 6,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "smithy"
  },
  port: {
    label: "Build port",
    minEra: 2,
    cost: { wood: 12, stone: 8 },
    workRequired: 6,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "port"
  },
  herri: {
    label: "Found herri",
    minEra: 2,
    cost: { wood: 18, stone: 14 },
    workRequired: 8,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "herri"
  },
  hiri: {
    label: "Charter hiri",
    minEra: 3,
    cost: { wood: 24, stone: 32 },
    workRequired: 12,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "hiri"
  },
  monument: {
    label: "Build monument",
    minEra: 4,
    cost: { stone: 28, wood: 14, gold: 15 },
    workRequired: 12,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "monument"
  },
  fishery: {
    label: "Establish fishery",
    cost: { wood: 3 },
    workRequired: 2,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "fishery"
  },
  road: {
    label: "Build road",
    cost: { wood: 14 },
    workRequired: 3,
    placement: "near-etxe",
    maxDistanceKm: ETXE_WORK_RADIUS_KM,
    resultType: "road"
  }
};

export function hasCompletedPort(familyOrState) {
  return Boolean((familyOrState?.assets ?? []).some((asset) => asset.type === "port"));
}

const clone = (value) => JSON.parse(JSON.stringify(value));

export function createGame(scenario, options = {}) {
  const state = {
    version: 4,
    scenarioId: scenario.id,
    familyName: scenario.familyName,
    placeName: scenario.placeName,
    date: { year: 1100, seasonIndex: 0 },
    rngState: scenario.seed >>> 0,
    stores: {
      ...clone(scenario.stores),
      gold: Math.max(0, Math.trunc(scenario.stores?.gold ?? 0)),
      iron: Math.max(0, Math.trunc(scenario.stores?.iron ?? 0)),
      tools: Math.max(0, Math.trunc(scenario.stores?.tools ?? 0)),
      renown: Math.max(0, Math.trunc(scenario.stores?.renown ?? 0))
    },
    seedReserve: 0,
    annualIncome: { lastPaidYear: null, lastYearBreakdown: null },
    commerce: { tradeYearsByPartner: {} },
    foodSecurity: { shortageSeasonsThisYear: 0, shortageFoodThisYear: 0 },
    people: clone(scenario.people),
    residences: [
      {
        id: "etxe-1",
        name: scenario.familyName,
        coords: clone(scenario.center),
        foundedYear: 1100,
        opened: true,
        openedYear: 1100,
        headPersonIds: scenario.people.filter((person) => person.role === "head").map((person) => person.id),
        capacity: scenario.etxeCapacity ?? ETXE_CAPACITY,
        heraldry: createFoundingHeraldry(scenario)
      }
    ],
    assets: clone(scenario.assets),
    roads: [],
    projects: [],
    finds: options.includeFinds === false ? [] : generateInitialFinds(scenario),
    history: [],
    counters: {
      person: scenario.people.length + 1,
      residence: 2,
      asset: scenario.assets.length + 1,
      road: 1,
      project: 1
    }
  };

  ensureLivestockState(state);
  ensureToolState(state);
  ensureMaritimeState(state);
  ensureRenownState(state);
  ensureInvasionState(state);

  state.people
    .filter((person) => person.role === "head")
    .forEach((person) => {
      person.headOfResidenceId = "etxe-1";
    });

  state.assets.forEach((asset) => {
    if (asset.type === "field") {
      asset.state = { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null };
    }
  });

  state.people.forEach((person) => {
    if (!Array.isArray(person.surnames)) {
      const normalized = getPersonSurnames(person);
      if (normalized.length > 0) {
        person.surnames = normalized;
      }
    }
    if (canWork(person) && person.occupation === "Unassigned") {
      person.occupation = "Auto";
    }
    person.unemployedSeasons = Math.max(0, Math.trunc(person.unemployedSeasons ?? 0));
    if (
      canWork(person) &&
      person.occupation !== "Builder" &&
      person.occupation !== "Unassigned"
    ) {
      person.lastNonBuilderOccupation = person.occupation;
    }
  });
  const initialAutoPreview = previewAutoOccupations(state);
  state.people.forEach((person) => {
    if (canWork(person) && person.occupation === "Auto") {
      person.autoOccupation = initialAutoPreview.get(person.id) ?? null;
    }
  });

  if (options.includeNeighbors !== false) {
    state.neighbors = createNeighborStates(scenario, options.scenarios ?? STARTING_SCENARIOS);
  }

  ensureChronicleState(state);
  ensureHeraldryState(state);
  ensureProposalState(state);
  syncHouseholdProposals(state, options.scenarios ?? STARTING_SCENARIOS);
  recordChronicleEvent(state, {
    category: "household",
    residenceId: "etxe-1",
    personIds: state.residences[0]?.headPersonIds ?? [],
    text: `${state.familyName} chronicle begins in ${state.placeName}.`
  });

  return state;
}

export function getLivingPeople(state) {
  return state.people.filter((person) => person.alive);
}

export function getPopulation(state) {
  return getLivingPeople(state).length;
}

export function getResidencePopulation(state, residenceId) {
  return getLivingPeople(state).filter((person) => person.residenceId === residenceId).length;
}

export function getResidenceCapacity(residence) {
  return residence?.capacity ?? ETXE_CAPACITY;
}

export function hasResidenceCapacity(state, residenceId) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return false;
  return getResidencePopulation(state, residenceId) < getResidenceCapacity(residence);
}

export function getCurrentSeason(state) {
  return SEASONS[state.date.seasonIndex];
}

export function canWork(person) {
  return person.alive && person.age >= WORK_AGE;
}

const ASSET_DEMAND_OCCUPATIONS = [
  ["Farmer", ["field"]],
  ["Fisher", ["fishery"]],
  ["Herder", ["pasture"]],
  ["Forestry", ["forest"]],
  ["Miner", ["mine", "ironMine"]],
  ["Smith", ["smithy"]]
];

export const OCCUPATION_AUTO_PRIORITY = [
  "Builder",
  "Miner",
  "Forestry",
  "Herder",
  "Farmer"
];

function matchExternalWorkersToTargets(externalWorkers, targets, residenceById, canReachTarget) {
  if (externalWorkers.length === 0 || targets.length === 0) return 0;

  // Maximum bipartite matching (Kuhn's algorithm) so each external worker
  // claims at most one reachable local site and cannot mask unreachable sites
  // of the same occupation (e.g., stone vs. iron mines).
  const adj = externalWorkers.map((worker) => {
    const otherResidence = residenceById.get(worker.residenceId);
    if (!otherResidence) return [];
    const reachable = [];
    for (let t = 0; t < targets.length; t += 1) {
      if (canReachTarget(otherResidence, targets[t])) {
        reachable.push(t);
      }
    }
    return reachable;
  });

  const targetOwner = new Array(targets.length).fill(-1);
  function tryAugment(workerIdx, visited) {
    for (const t of adj[workerIdx]) {
      if (visited[t]) continue;
      visited[t] = true;
      if (targetOwner[t] === -1 || tryAugment(targetOwner[t], visited)) {
        targetOwner[t] = workerIdx;
        return true;
      }
    }
    return false;
  }

  let matched = 0;
  for (let w = 0; w < externalWorkers.length; w += 1) {
    if (adj[w].length === 0) continue;
    const visited = new Array(targets.length).fill(false);
    if (tryAugment(w, visited)) matched += 1;
  }
  return matched;
}

function buildDemandEntry(
  occupation,
  targets,
  workingPeople,
  residenceId,
  residenceById,
  canReachTarget,
  getTargetSlots = () => 1,
  effectiveOccupations = null
) {
  const demand = targets.reduce((sum, target) => sum + Math.max(0, getTargetSlots(target)), 0);
  let occupied = 0;
  const externalCandidates = [];

  for (const other of workingPeople) {
    const otherOccupation = effectiveOccupations?.get(other.id) ?? other.occupation;
    if (otherOccupation !== occupation) continue;
    if (other.residenceId === residenceId) {
      occupied += 1;
      continue;
    }
    externalCandidates.push(other);
  }

  if (externalCandidates.length > 0 && targets.length > 0) {
    if (targets.every((target) => getTargetSlots(target) === 1)) {
      occupied += matchExternalWorkersToTargets(
        externalCandidates,
        targets,
        residenceById,
        canReachTarget
      );
    } else {
      for (const other of externalCandidates) {
        const otherResidence = residenceById.get(other.residenceId);
        if (otherResidence && targets.some((target) => canReachTarget(otherResidence, target))) {
          occupied += 1;
        }
      }
    }
  }

  return {
    occupation,
    demand,
    occupied,
    free: Math.max(0, demand - occupied),
    ratio: demand > 0 ? occupied / demand : Infinity,
    openRatio: demand > 0 ? (demand - occupied) / demand : -Infinity
  };
}

export const PAUSABLE_ASSET_TYPES = new Set([
  "field",
  "forest",
  "pasture",
  "mine",
  "ironMine",
  "fishery",
  "smithy"
]);

export function isSitePaused(site) {
  return Boolean(site?.paused);
}

export function isPausableAsset(asset) {
  return Boolean(asset && PAUSABLE_ASSET_TYPES.has(asset.type));
}

export function getPausedSiteNoteForOccupation(state, residenceId, occupation) {
  if (!state || !residenceId || !occupation || occupation === "Auto" || occupation === "Unassigned") {
    return null;
  }
  const residence = (state.residences ?? []).find((entry) => entry.id === residenceId);
  if (!residence) return null;

  if (occupation === "Builder") {
    const projects = state.projects ?? [];
    const reachable = projects.filter(
      (project) =>
        !(
          project.dependsOnProjectId &&
          projects.some((other) => other.id === project.dependsOnProjectId)
        ) &&
        canResidenceWorkCoords(state, residence, project.coords, {
          etxeRadiusKm: ETXE_WORK_RADIUS_KM,
          isRoadConnected: isResidenceConnectedToCoords
        })
    );
    const active = reachable.filter((project) => !isSitePaused(project));
    const paused = reachable.filter((project) => isSitePaused(project));
    if (active.length === 0 && paused.length > 0) {
      return `Work paused at ${paused.map((entry) => entry.name).join(", ")} — resume it or choose another job.`;
    }
    return null;
  }

  const entryDef = ASSET_DEMAND_OCCUPATIONS.find(([occ]) => occ === occupation);
  if (!entryDef) return null;
  const assetTypes = entryDef[1];
  const reachable = (state.assets ?? []).filter(
    (asset) =>
      assetTypes.includes(asset.type) &&
      canResidenceWorkCoords(state, residence, asset.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })
  );
  const active = reachable.filter((asset) => !isSitePaused(asset));
  const paused = reachable.filter((asset) => isSitePaused(asset));
  if (active.length === 0 && paused.length > 0) {
    return `Work paused at ${paused.map((entry) => entry.name).join(", ")} — resume it or choose another job.`;
  }
  return null;
}

export function setAssetPaused(state, assetId, paused) {
  const asset = (state?.assets ?? []).find((entry) => entry.id === assetId);
  if (!asset) {
    return { ok: false, message: "Building not found." };
  }
  if (!isPausableAsset(asset)) {
    return { ok: false, message: `${asset.name} cannot be paused.` };
  }
  const nextPaused = Boolean(paused);
  asset.paused = nextPaused;
  syncWorkersAfterStructureChange(state);
  return {
    ok: true,
    paused: nextPaused,
    asset,
    message: nextPaused
      ? `${asset.name}: work paused. Workers will skip this site until resumed.`
      : `${asset.name}: work resumed.`
  };
}

export function setProjectPaused(state, projectId, paused) {
  const project = (state?.projects ?? []).find((entry) => entry.id === projectId);
  if (!project) {
    return { ok: false, message: "Construction project not found." };
  }
  const nextPaused = Boolean(paused);
  project.paused = nextPaused;
  syncWorkersAfterStructureChange(state);
  return {
    ok: true,
    paused: nextPaused,
    project,
    message: nextPaused
      ? `${project.name}: construction paused without canceling or refunding.`
      : `${project.name}: construction resumed.`
  };
}

export function getLocalOccupationDemand(state, residenceId, options = {}) {
  const allowBuilder = options.allowBuilder !== false;
  const excludePersonId = options.excludePersonId ?? null;
  const effectiveOccupations = options.effectiveOccupations ?? null;
  const residence = (state.residences ?? []).find((entry) => entry.id === residenceId);
  if (!residence) return [];

  const residenceById = new Map((state.residences ?? []).map((entry) => [entry.id, entry]));
  const workingPeople = getLivingPeople(state).filter(
    (other) => canWork(other) && other.id !== excludePersonId
  );
  const assets = state.assets ?? [];
  const projects = state.projects ?? [];
  const entries = [];

  for (const [occupation, assetTypes] of ASSET_DEMAND_OCCUPATIONS) {
    const matchingAssets = assets.filter(
      (asset) =>
        assetTypes.includes(asset.type) &&
        !isSitePaused(asset) &&
        canResidenceWorkCoords(state, residence, asset.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })
    );
    entries.push(
      buildDemandEntry(
        occupation,
        matchingAssets,
        workingPeople,
        residenceId,
        residenceById,
        (otherResidence, asset) =>
          canResidenceWorkCoords(state, otherResidence, asset.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM }),
        () => 1,
        effectiveOccupations
      )
    );
  }

  if (allowBuilder) {
    const reachableProjects = projects.filter(
      (project) =>
        !isSitePaused(project) &&
        !(
          project.dependsOnProjectId &&
          projects.some((other) => other.id === project.dependsOnProjectId)
        ) &&
        canResidenceWorkCoords(state, residence, project.coords, {
          etxeRadiusKm: ETXE_WORK_RADIUS_KM,
          isRoadConnected: isResidenceConnectedToCoords
        })
    );
    entries.push(
      buildDemandEntry(
        "Builder",
        reachableProjects,
        workingPeople,
        residenceId,
        residenceById,
        (otherResidence, project) =>
          canResidenceWorkCoords(state, otherResidence, project.coords, {
            etxeRadiusKm: ETXE_WORK_RADIUS_KM,
            isRoadConnected: isResidenceConnectedToCoords
          }),
        (project) => Math.max(1, project.workRequired - project.progress),
        effectiveOccupations
      )
    );
  }

  return entries;
}

export function chooseAutomaticOccupation(state, person, options = {}) {
  if (!person || !canWork(person)) return "Unassigned";

  const allowBuilder = options.allowBuilder !== false;
  const entries = getLocalOccupationDemand(state, person.residenceId, {
    allowBuilder,
    excludePersonId: person.id,
    effectiveOccupations: options.effectiveOccupations ?? null
  });
  const available = entries.filter((entry) => entry.demand > 0);

  if (available.length > 0) {
    const sorted = [...available].sort((a, b) => {
      const ratioDiff = a.occupied * b.demand - b.occupied * a.demand;
      if (ratioDiff !== 0) return ratioDiff;
      const rankA = OCCUPATION_AUTO_PRIORITY.indexOf(a.occupation);
      const rankB = OCCUPATION_AUTO_PRIORITY.indexOf(b.occupation);
      const prioA = rankA === -1 ? OCCUPATION_AUTO_PRIORITY.length : rankA;
      const prioB = rankB === -1 ? OCCUPATION_AUTO_PRIORITY.length : rankB;
      if (prioA !== prioB) return prioA - prioB;
      return 0;
    });
    return sorted[0].occupation;
  }

  if (
    person.lastNonBuilderOccupation &&
    person.lastNonBuilderOccupation !== "Builder" &&
    person.lastNonBuilderOccupation !== "Unassigned" &&
    person.lastNonBuilderOccupation !== "Auto"
  ) {
    return person.lastNonBuilderOccupation;
  }

  return "Farmer";
}

export const WORK_PLAN_REASON_CODES = Object.freeze({
  MANUAL_LOCK: "manual_lock",
  FOOD_GUARD: "food_guard",
  CLERK_GOAL: "clerk_goal",
  CLERK_PRIORITY: "clerk_priority",
  CONSTRUCTION_PRIORITY: "construction_priority",
  IRON_NEED: "iron_need",
  STONE_NEED: "stone_need",
  BALANCED_DEMAND: "balanced_demand",
  SITE_PAUSED: "site_paused",
  PROJECT_BLOCKED: "project_blocked_dependency",
  VACANT_NO_LABOR: "vacant_no_labor",
  MANUAL_UNASSIGNED: "manual_unassigned",
  MANUAL_NON_SITE_ROLE: "manual_non_site_role",
  MANUAL_SITE_PAUSED: "manual_site_paused",
  MANUAL_NO_OPEN_SITE: "manual_no_open_site",
  AUTO_WAITING: "auto_waiting"
});

const ASSET_OCCUPATION_BY_TYPE = Object.freeze({
  field: "Farmer",
  fishery: "Fisher",
  pasture: "Herder",
  forest: "Forestry",
  mine: "Miner",
  ironMine: "Miner",
  smithy: "Smith"
});

function pickHybridAutoRole(state, entries, localFields, { allowBuilder = true, steering = null } = {}) {
  const byOcc = new Map(entries.map((entry) => [entry.occupation, entry]));
  const season = getCurrentSeason(state);
  const population = getPopulation(state);
  const lowFoodThreshold = Math.max(8, Math.ceil(population * 2));
  const isLowFood = (state.stores?.food ?? 0) < lowFoodThreshold;

  const hasUnsownSpringField = season === "Spring" && localFields.some((f) => !f.state?.sown);
  const hasSownAutumnField = season === "Autumn" && localFields.some((f) => f.state?.sown);
  const builderEntry = byOcc.get("Builder");
  const hasBuildCompetition = Boolean(allowBuilder && builderEntry && builderEntry.free > 0);
  const needsSpringSowingGuard =
    hasUnsownSpringField && (isLowFood || hasBuildCompetition || (state.stores?.food ?? 0) < Math.max(24, population * 4));

  // Tier 1: Food-safety floor, Autumn harvest of sown crops & Spring sowing guard
  const farmerEntry = byOcc.get("Farmer");
  if ((needsSpringSowingGuard || hasSownAutumnField) && farmerEntry?.free > 0) {
    return {
      occupation: "Farmer",
      reasonCode: WORK_PLAN_REASON_CODES.FOOD_GUARD,
      reason: isLowFood
        ? "Low food safety guard"
        : season === "Spring"
          ? "Spring sowing"
          : "Autumn harvest"
    };
  }

  if (isLowFood) {
    for (const foodOcc of ["Farmer", "Fisher", "Herder"]) {
      const candidate = byOcc.get(foodOcc);
      if (candidate && candidate.free > 0) {
        return {
          occupation: foodOcc,
          reasonCode: WORK_PLAN_REASON_CODES.FOOD_GUARD,
          reason: "Low food safety guard"
        };
      }
    }
  }

  // Tier 1.5: Active Clerk goals & temporary priorities (never overrides urgent food safety)
  if (steering?.active && Array.isArray(steering.boostedOccupations)) {
    for (const occ of steering.boostedOccupations) {
      const candidate = byOcc.get(occ);
      if (candidate && candidate.free > 0 && candidate.demand > 0) {
        const code = steering.reasonCodeByOccupation?.[occ] === "clerk_goal"
          ? WORK_PLAN_REASON_CODES.CLERK_GOAL
          : WORK_PLAN_REASON_CODES.CLERK_PRIORITY;
        return {
          occupation: occ,
          reasonCode: code,
          reason: steering.reasonByOccupation?.[occ] ?? "Clerk goal"
        };
      }
    }
  }

  // Tier 2: Active construction projects
  if (hasBuildCompetition) {
    return {
      occupation: "Builder",
      reasonCode: WORK_PLAN_REASON_CODES.CONSTRUCTION_PRIORITY,
      reason: "Active construction project"
    };
  }

  // Tier 3: Balanced crowding fill across open sites
  const openEntries = entries.filter((entry) => entry.free > 0 && entry.demand > 0);
  if (openEntries.length > 0) {
    const sorted = [...openEntries].sort((a, b) => {
      const ratioDiff = a.occupied * b.demand - b.occupied * a.demand;
      if (ratioDiff !== 0) return ratioDiff;
      const rankA = OCCUPATION_AUTO_PRIORITY.indexOf(a.occupation);
      const rankB = OCCUPATION_AUTO_PRIORITY.indexOf(b.occupation);
      const prioA = rankA === -1 ? OCCUPATION_AUTO_PRIORITY.length : rankA;
      const prioB = rankB === -1 ? OCCUPATION_AUTO_PRIORITY.length : rankB;
      return prioA - prioB;
    });
    return {
      occupation: sorted[0].occupation,
      reasonCode: WORK_PLAN_REASON_CODES.BALANCED_DEMAND,
      reason: "Balanced local demand"
    };
  }

  return {
    occupation: null,
    reasonCode: WORK_PLAN_REASON_CODES.AUTO_WAITING,
    reason: "Waiting — all local sites staffed"
  };
}

export function chooseHybridAutoOccupation(state, person, options = {}) {
  if (!person || !canWork(person)) {
    return { occupation: "Unassigned", reasonCode: WORK_PLAN_REASON_CODES.AUTO_WAITING, reason: "Below working age" };
  }

  const allowBuilder = options.allowBuilder !== false;
  const entries = getLocalOccupationDemand(state, person.residenceId, {
    allowBuilder,
    excludePersonId: person.id,
    effectiveOccupations: options.effectiveOccupations ?? null
  });
  const residence = (state.residences ?? []).find((r) => r.id === person.residenceId);
  const localFields = (state.assets ?? []).filter(
    (asset) =>
      asset.type === "field" &&
      !isSitePaused(asset) &&
      residence &&
      canResidenceWorkCoords(state, residence, asset.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })
  );

  return pickHybridAutoRole(state, entries, localFields, { allowBuilder });
}

function buildSettlementDemandEntries(settlementAssets, settlementProjects, workers, excludePersonId, effectiveOccupations, allProjects) {
  const entries = [];
  const countedWorkers = workers.filter((w) => w.id !== excludePersonId);

  for (const [occupation, assetTypes] of ASSET_DEMAND_OCCUPATIONS) {
    const demand = settlementAssets.filter(
      (asset) => assetTypes.includes(asset.type) && !isSitePaused(asset)
    ).length;
    let occupied = 0;
    for (const worker of countedWorkers) {
      if (effectiveOccupations.get(worker.id) === occupation) occupied += 1;
    }
    entries.push({
      occupation,
      demand,
      occupied,
      free: Math.max(0, demand - occupied),
      ratio: demand > 0 ? occupied / demand : Infinity,
      openRatio: demand > 0 ? (demand - occupied) / demand : -Infinity
    });
  }

  const builderDemand = settlementProjects
    .filter(
      (project) =>
        !isSitePaused(project) &&
        !(
          project.dependsOnProjectId &&
          allProjects.some((other) => other.id === project.dependsOnProjectId)
        )
    )
    .reduce((sum, project) => sum + Math.max(1, project.workRequired - project.progress), 0);

  let builderOccupied = 0;
  for (const worker of countedWorkers) {
    if (effectiveOccupations.get(worker.id) === "Builder") builderOccupied += 1;
  }
  entries.push({
    occupation: "Builder",
    demand: builderDemand,
    occupied: builderOccupied,
    free: Math.max(0, builderDemand - builderOccupied),
    ratio: builderDemand > 0 ? builderOccupied / builderDemand : Infinity,
    openRatio: builderDemand > 0 ? (builderDemand - builderOccupied) / builderDemand : -Infinity
  });

  return entries;
}

export function buildSettlementWorkPlan(state, centerId, options = {}) {
  if (!state || !centerId) return null;
  const assignments =
    options.assignments ??
    resolveSettlementAssignments(state, {
      etxeRadiusKm: ETXE_WORK_RADIUS_KM,
      isRoadConnected: isResidenceConnectedToCoords
    });

  let settlement = assignments.settlementsByCenterId.get(centerId) ?? null;
  if (!settlement && !options.strictCenter) {
    const assignedCenterId = assignments.residenceAssignments.get(centerId)?.centerId;
    if (assignedCenterId) {
      settlement = assignments.settlementsByCenterId.get(assignedCenterId) ?? null;
    }
  }
  if (!settlement) return null;

  const residenceById = new Map((state.residences ?? []).map((entry) => [entry.id, entry]));
  const allProjects = state.projects ?? [];
  const workers = getLivingPeople(state).filter(
    (person) => canWork(person) && settlement.memberResidenceIds.has(person.residenceId)
  );
  const settlementAssets = settlement.worksites.filter((asset) => isPausableAsset(asset));
  const settlementProjects = [...settlement.projects];

  const effectiveOccupations = new Map();
  const autoReasons = new Map();
  const autoReasonCodes = new Map();

  for (const person of workers) {
    if (person.occupation !== "Auto" && person.occupation !== "Unassigned") {
      effectiveOccupations.set(person.id, person.occupation);
    }
  }

  const localFields = settlementAssets.filter((asset) => asset.type === "field" && !isSitePaused(asset));
  const steering = getSettlementWorkPlanSteering(state, settlement);

  // Precompute demand and initial occupied counts once (O(N + A) instead of O(N^2 + N*A)).
  const demandByOccupation = new Map();
  for (const [occupation, assetTypes] of ASSET_DEMAND_OCCUPATIONS) {
    let demand = 0;
    for (const asset of settlementAssets) {
      if (assetTypes.includes(asset.type) && !isSitePaused(asset)) demand += 1;
    }
    demandByOccupation.set(occupation, demand);
  }
  let builderDemand = 0;
  for (const project of settlementProjects) {
    if (isSitePaused(project)) continue;
    if (
      project.dependsOnProjectId &&
      allProjects.some((other) => other.id === project.dependsOnProjectId)
    ) {
      continue;
    }
    builderDemand += Math.max(1, project.workRequired - project.progress);
  }
  demandByOccupation.set("Builder", builderDemand);

  const occupiedByOccupation = new Map();
  for (const occ of effectiveOccupations.values()) {
    occupiedByOccupation.set(occ, (occupiedByOccupation.get(occ) ?? 0) + 1);
  }

  for (const person of workers) {
    if (person.occupation !== "Auto") continue;
    const entries = [];
    for (const [occupation] of ASSET_DEMAND_OCCUPATIONS) {
      const demand = demandByOccupation.get(occupation) ?? 0;
      const occupied = occupiedByOccupation.get(occupation) ?? 0;
      entries.push({
        occupation,
        demand,
        occupied,
        free: Math.max(0, demand - occupied),
        ratio: demand > 0 ? occupied / demand : Infinity,
        openRatio: demand > 0 ? (demand - occupied) / demand : -Infinity
      });
    }
    const bOccupied = occupiedByOccupation.get("Builder") ?? 0;
    entries.push({
      occupation: "Builder",
      demand: builderDemand,
      occupied: bOccupied,
      free: Math.max(0, builderDemand - bOccupied),
      ratio: builderDemand > 0 ? bOccupied / builderDemand : Infinity,
      openRatio: builderDemand > 0 ? (builderDemand - bOccupied) / builderDemand : -Infinity
    });
    const picked = pickHybridAutoRole(state, entries, localFields, { allowBuilder: true, steering });
    autoReasons.set(person.id, picked.reason);
    autoReasonCodes.set(person.id, picked.reasonCode);
    if (picked.occupation && picked.occupation !== "Auto" && picked.occupation !== "Unassigned") {
      effectiveOccupations.set(person.id, picked.occupation);
      occupiedByOccupation.set(picked.occupation, (occupiedByOccupation.get(picked.occupation) ?? 0) + 1);
    }
  }

  // Build per-occupation pools: manual workers first, then Auto workers (preserving state.people order).
  const pools = new Map();
  for (const person of workers) {
    if (person.occupation === "Unassigned" || person.occupation === "Auto") continue;
    if (!pools.has(person.occupation)) pools.set(person.occupation, []);
    pools.get(person.occupation).push(person);
  }
  for (const person of workers) {
    if (person.occupation !== "Auto") continue;
    const resolved = effectiveOccupations.get(person.id);
    if (!resolved || resolved === "Unassigned" || resolved === "Auto") continue;
    if (!pools.has(resolved)) pools.set(resolved, []);
    pools.get(resolved).push(person);
  }

  const usedWorkerIds = new Set();
  const slots = [];
  const siteAssignments = new Map();
  const assignedAssetWorkers = new Map();
  const assignedProjectWorkers = new Map();

  const takeFromPool = (occupation, targetCoords, { isProject = false, skipReachCheck = false } = {}) => {
    const available = pools.get(occupation) ?? [];
    let bestIndex = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < available.length; i += 1) {
      const candidate = available[i];
      if (usedWorkerIds.has(candidate.id)) continue;
      const home = residenceById.get(candidate.residenceId);
      if (!home) continue;
      if (
        !skipReachCheck &&
        !canResidenceWorkCoords(state, home, targetCoords, {
          etxeRadiusKm: ETXE_WORK_RADIUS_KM,
          isRoadConnected: isProject ? isResidenceConnectedToCoords : null,
          assignments
        })
      ) {
        continue;
      }
      const dist = haversineKm(home.coords, targetCoords);
      if (dist < bestDistance - 1e-9) {
        bestDistance = dist;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) return null;
    return available.splice(bestIndex, 1)[0];
  };

  // Pre-plan mines together so #115 ironMine vs mine resource-need weighting stays intact.
  const activeSettlementMines = settlementAssets.filter(
    (asset) => (asset.type === "mine" || asset.type === "ironMine") && !isSitePaused(asset)
  );
  const minePlan = planMineAssignments(state, pools.get("Miner") ?? [], {
    eligibleAssets: activeSettlementMines,
    preferredTypeOverride: steering?.preferredMineType ?? null
  });
  const reservedMineWorkerIds = new Set();
  for (const [assetId, worker] of minePlan.assignedSites.entries()) {
    if (!usedWorkerIds.has(worker.id)) {
      reservedMineWorkerIds.add(worker.id);
    }
  }
  if (reservedMineWorkerIds.size > 0) {
    pools.set(
      "Miner",
      (pools.get("Miner") ?? []).filter((person) => !reservedMineWorkerIds.has(person.id))
    );
  }

  for (const asset of settlementAssets) {
    const occ = ASSET_OCCUPATION_BY_TYPE[asset.type];
    if (!occ) continue;

    if (isSitePaused(asset)) {
      slots.push({
        targetType: "asset",
        targetId: asset.id,
        targetName: asset.name,
        assetType: asset.type,
        occupation: occ,
        status: "paused",
        workerId: null,
        workerName: null,
        source: null,
        reasonCode: WORK_PLAN_REASON_CODES.SITE_PAUSED,
        reason: "Work paused"
      });
      continue;
    }

    let worker = null;
    if (asset.type === "mine" || asset.type === "ironMine") {
      const planned = minePlan.assignedSites.get(asset.id) ?? null;
      if (planned && !usedWorkerIds.has(planned.id)) {
        worker = planned;
      }
    } else {
      worker = takeFromPool(occ, asset.coords);
    }

    if (worker) {
      usedWorkerIds.add(worker.id);
      assignedAssetWorkers.set(asset.id, worker);
      const isManual = worker.occupation !== "Auto";
      const source = isManual ? "manual" : "auto";
      let reasonCode;
      let reason;
      if (asset.type === "ironMine") {
        reasonCode = isManual ? WORK_PLAN_REASON_CODES.MANUAL_LOCK : WORK_PLAN_REASON_CODES.IRON_NEED;
        reason = isManual ? "Locked Miner · iron mine need" : "Iron need weighting";
      } else if (asset.type === "mine") {
        reasonCode = isManual ? WORK_PLAN_REASON_CODES.MANUAL_LOCK : WORK_PLAN_REASON_CODES.STONE_NEED;
        reason = isManual ? "Locked Miner · stone mine need" : "Stone need weighting";
      } else if (isManual) {
        reasonCode = WORK_PLAN_REASON_CODES.MANUAL_LOCK;
        reason = `Locked · ${occ}`;
      } else {
        reasonCode = autoReasonCodes.get(worker.id) ?? WORK_PLAN_REASON_CODES.BALANCED_DEMAND;
        reason = autoReasons.get(worker.id) ?? "Balanced local demand";
      }

      siteAssignments.set(worker.id, {
        targetType: "asset",
        targetId: asset.id,
        targetName: asset.name,
        assetType: asset.type,
        occupation: occ,
        source,
        reasonCode,
        reason
      });
      slots.push({
        targetType: "asset",
        targetId: asset.id,
        targetName: asset.name,
        assetType: asset.type,
        occupation: occ,
        status: "filled",
        workerId: worker.id,
        workerName: `${worker.givenName} ${worker.surname}`,
        source,
        reasonCode,
        reason
      });
    } else {
      slots.push({
        targetType: "asset",
        targetId: asset.id,
        targetName: asset.name,
        assetType: asset.type,
        occupation: occ,
        status: "vacant",
        workerId: null,
        workerName: null,
        source: null,
        reasonCode: WORK_PLAN_REASON_CODES.VACANT_NO_LABOR,
        reason: `No available ${occ}`
      });
    }
  }

  const simulatedCompletedProjectIds = new Set();
  for (const project of settlementProjects) {
    if (isSitePaused(project)) {
      slots.push({
        targetType: "project",
        targetId: project.id,
        targetName: project.name,
        assetType: project.type,
        occupation: "Builder",
        status: "paused",
        workerId: null,
        workerName: null,
        source: null,
        reasonCode: WORK_PLAN_REASON_CODES.SITE_PAUSED,
        reason: "Construction paused"
      });
      continue;
    }

    const blockedByDependency = Boolean(
      project.dependsOnProjectId &&
        allProjects.some((other) => other.id === project.dependsOnProjectId) &&
        !simulatedCompletedProjectIds.has(project.dependsOnProjectId)
    );
    if (blockedByDependency) {
      slots.push({
        targetType: "project",
        targetId: project.id,
        targetName: project.name,
        assetType: project.type,
        occupation: "Builder",
        status: "blocked",
        workerId: null,
        workerName: null,
        source: null,
        reasonCode: WORK_PLAN_REASON_CODES.PROJECT_BLOCKED,
        reason: "Waiting on prerequisite project"
      });
      continue;
    }

    const remaining = Math.max(1, project.workRequired - project.progress);
    const canSkipReachCheck = Boolean(
      project.dependsOnProjectId && simulatedCompletedProjectIds.has(project.dependsOnProjectId)
    );
    const assigned = [];
    while (assigned.length < remaining) {
      const builder = takeFromPool("Builder", project.coords, {
        isProject: true,
        skipReachCheck: canSkipReachCheck
      });
      if (!builder) break;
      usedWorkerIds.add(builder.id);
      assigned.push(builder);
      const isManual = builder.occupation !== "Auto";
      const source = isManual ? "manual" : "auto";
      const reasonCode = isManual
        ? WORK_PLAN_REASON_CODES.MANUAL_LOCK
        : (autoReasonCodes.get(builder.id) ?? WORK_PLAN_REASON_CODES.CONSTRUCTION_PRIORITY);
      const reason = isManual
        ? "Locked · Builder"
        : (autoReasons.get(builder.id) ?? "Active construction project");
      siteAssignments.set(builder.id, {
        targetType: "project",
        targetId: project.id,
        targetName: project.name,
        assetType: project.type,
        occupation: "Builder",
        source,
        reasonCode,
        reason
      });
      slots.push({
        targetType: "project",
        targetId: project.id,
        targetName: project.name,
        assetType: project.type,
        occupation: "Builder",
        status: "filled",
        workerId: builder.id,
        workerName: `${builder.givenName} ${builder.surname}`,
        source,
        reasonCode,
        reason
      });
    }
    if (assigned.length > 0) {
      assignedProjectWorkers.set(project.id, assigned);
    }
    for (let u = assigned.length; u < remaining; u += 1) {
      slots.push({
        targetType: "project",
        targetId: project.id,
        targetName: project.name,
        assetType: project.type,
        occupation: "Builder",
        status: "vacant",
        workerId: null,
        workerName: null,
        source: null,
        reasonCode: WORK_PLAN_REASON_CODES.VACANT_NO_LABOR,
        reason: "No available Builder"
      });
    }
    if (assigned.length >= remaining) {
      simulatedCompletedProjectIds.add(project.id);
    }
  }

  const nonSiteRoles = new Set(["Clerk", "Merchant", "Soldier", "Churchman"]);
  const workerPlans = [];
  for (const person of workers) {
    const assigned = siteAssignments.get(person.id);
    if (assigned) {
      workerPlans.push({
        personId: person.id,
        personName: `${person.givenName} ${person.surname}`,
        residenceId: person.residenceId,
        declaredOccupation: person.occupation,
        effectiveOccupation: assigned.occupation,
        status: "assigned",
        targetType: assigned.targetType,
        targetId: assigned.targetId,
        targetName: assigned.targetName,
        source: assigned.source,
        reasonCode: assigned.reasonCode,
        reason: assigned.reason
      });
    } else if (person.occupation === "Unassigned") {
      workerPlans.push({
        personId: person.id,
        personName: `${person.givenName} ${person.surname}`,
        residenceId: person.residenceId,
        declaredOccupation: "Unassigned",
        effectiveOccupation: null,
        status: "idle",
        targetType: null,
        targetId: null,
        targetName: null,
        source: "manual",
        reasonCode: WORK_PLAN_REASON_CODES.MANUAL_UNASSIGNED,
        reason: "Locked · Idle"
      });
    } else if (person.occupation === "Auto") {
      workerPlans.push({
        personId: person.id,
        personName: `${person.givenName} ${person.surname}`,
        residenceId: person.residenceId,
        declaredOccupation: "Auto",
        effectiveOccupation: effectiveOccupations.get(person.id) ?? null,
        status: "waiting",
        targetType: null,
        targetId: null,
        targetName: null,
        source: "auto",
        reasonCode: autoReasonCodes.get(person.id) ?? WORK_PLAN_REASON_CODES.AUTO_WAITING,
        reason: autoReasons.get(person.id) ?? "Waiting — all local sites staffed"
      });
    } else if (nonSiteRoles.has(person.occupation)) {
      workerPlans.push({
        personId: person.id,
        personName: `${person.givenName} ${person.surname}`,
        residenceId: person.residenceId,
        declaredOccupation: person.occupation,
        effectiveOccupation: person.occupation,
        status: "role",
        targetType: null,
        targetId: null,
        targetName: null,
        source: "manual",
        reasonCode: WORK_PLAN_REASON_CODES.MANUAL_NON_SITE_ROLE,
        reason: `Locked · ${person.occupation}`
      });
    } else {
      const pausedNote = getPausedSiteNoteForOccupation(state, person.residenceId, person.occupation);
      workerPlans.push({
        personId: person.id,
        personName: `${person.givenName} ${person.surname}`,
        residenceId: person.residenceId,
        declaredOccupation: person.occupation,
        effectiveOccupation: person.occupation,
        status: "waiting",
        targetType: null,
        targetId: null,
        targetName: null,
        source: "manual",
        reasonCode: pausedNote
          ? WORK_PLAN_REASON_CODES.MANUAL_SITE_PAUSED
          : WORK_PLAN_REASON_CODES.MANUAL_NO_OPEN_SITE,
        reason: pausedNote ?? `Locked · ${person.occupation} (no open site)`
      });
    }
  }

  const summary = {
    totalWorkers: workers.length,
    assignedCount: slots.filter((s) => s.status === "filled").length,
    vacantCount: slots.filter((s) => s.status === "vacant").length,
    pausedCount: slots.filter((s) => s.status === "paused").length,
    blockedCount: slots.filter((s) => s.status === "blocked").length,
    waitingCount: workerPlans.filter((w) => w.status === "waiting" || w.status === "idle").length
  };

  return {
    centerId: settlement.centerId,
    center: settlement.center,
    tier: settlement.tier,
    radiusKm: settlement.radiusKm,
    memberResidences: settlement.memberResidences,
    memberEtxeak: settlement.memberEtxeak,
    worksites: settlementAssets,
    projects: settlementProjects,
    season: getCurrentSeason(state),
    year: state.date.year,
    effectiveOccupations,
    autoReasons,
    autoReasonCodes,
    siteAssignments,
    assignedAssetWorkers,
    assignedProjectWorkers,
    slots,
    workerPlans,
    summary
  };
}

export function buildFamilyWorkPlan(state, options = {}) {
  const assignments =
    options.assignments ??
    resolveSettlementAssignments(state, {
      etxeRadiusKm: ETXE_WORK_RADIUS_KM,
      isRoadConnected: isResidenceConnectedToCoords
    });

  const plansByCenterId = new Map();
  const plans = [];
  const effectiveOccupations = new Map();
  const autoReasons = new Map();
  const autoReasonCodes = new Map();
  const siteAssignments = new Map();
  const assignedAssetWorkers = new Map();
  const assignedProjectWorkers = new Map();
  const assignedSites = new Map();

  for (const center of assignments.centers) {
    const plan = buildSettlementWorkPlan(state, center.centerId, {
      assignments,
      strictCenter: true
    });
    if (!plan) continue;
    plansByCenterId.set(center.centerId, plan);
    plans.push(plan);

    for (const [k, v] of plan.effectiveOccupations.entries()) effectiveOccupations.set(k, v);
    for (const [k, v] of plan.autoReasons.entries()) autoReasons.set(k, v);
    for (const [k, v] of plan.autoReasonCodes.entries()) autoReasonCodes.set(k, v);
    for (const [k, v] of plan.siteAssignments.entries()) siteAssignments.set(k, v);
    for (const [assetId, worker] of plan.assignedAssetWorkers.entries()) {
      assignedAssetWorkers.set(assetId, worker);
      assignedSites.set(assetId, worker.id);
    }
    for (const [projectId, builders] of plan.assignedProjectWorkers.entries()) {
      assignedProjectWorkers.set(projectId, builders);
    }
  }

  return {
    assignments,
    plansByCenterId,
    plans,
    effectiveOccupations,
    autoReasons,
    autoReasonCodes,
    siteAssignments,
    assignedAssetWorkers,
    assignedProjectWorkers,
    assignedSites
  };
}

export function resolveAutoOccupations(state, { mutate = true, returnDetails = false } = {}) {
  const plan = buildFamilyWorkPlan(state);
  const livingWorkers = getLivingPeople(state).filter((person) => canWork(person));

  if (mutate) {
    for (const person of livingWorkers) {
      if (person.occupation !== "Auto") {
        if (person.occupation !== "Unassigned") delete person.autoReason;
        continue;
      }
      const picked = plan.effectiveOccupations.get(person.id);
      if (picked && picked !== "Auto" && picked !== "Unassigned") {
        person.autoOccupation = picked;
      } else {
        person.autoOccupation = null;
      }
      person.autoReason =
        plan.autoReasons.get(person.id) ?? "Waiting — all local sites staffed";
    }
  }

  if (returnDetails) {
    return {
      effectiveOccupations: plan.effectiveOccupations,
      autoReasons: plan.autoReasons,
      autoReasonCodes: plan.autoReasonCodes
    };
  }
  return plan.effectiveOccupations;
}

export function planMineAssignments(state, minerPool = [], options = {}) {
  const eligibleMines = (options.eligibleAssets ?? state.assets ?? []).filter(
    (asset) => (asset.type === "mine" || asset.type === "ironMine") && !isSitePaused(asset)
  );
  const assignedSites = new Map(); // assetId -> person
  const siteAssignments = new Map(); // personId -> { targetType, targetId, targetName, assetType, occupation }

  if (eligibleMines.length === 0 || minerPool.length === 0) {
    return { assignedSites, siteAssignments };
  }

  const residenceById = new Map((state.residences ?? []).map((entry) => [entry.id, entry]));
  const remainingMines = [...eligibleMines];
  const remainingMiners = [...minerPool];
  const smithyCount = (state.assets ?? []).filter(
    (asset) => asset.type === "smithy" && !isSitePaused(asset)
  ).length;

  let projectedStone = Math.max(0, state.stores?.stone ?? 0);
  let projectedIron = Math.max(0, state.stores?.iron ?? 0);

  while (remainingMines.length > 0 && remainingMiners.length > 0) {
    // Compute reachability matrix for currently available miners and unstaffed mines.
    const mineReachableMiners = new Map();
    const minerReachableCount = new Map();

    for (const miner of remainingMiners) {
      minerReachableCount.set(miner.id, 0);
    }

    for (const mine of remainingMines) {
      const reachable = [];
      for (const miner of remainingMiners) {
        const residence = residenceById.get(miner.residenceId);
        if (!residence) continue;
        if (canResidenceWorkCoords(state, residence, mine.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })) {
          reachable.push({
            miner,
            distance: haversineKm(residence.coords, mine.coords)
          });
          minerReachableCount.set(miner.id, (minerReachableCount.get(miner.id) ?? 0) + 1);
        }
      }
      if (reachable.length > 0) {
        mineReachableMiners.set(mine.id, reachable);
      }
    }

    const staffableMines = remainingMines.filter((mine) => mineReachableMiners.has(mine.id));
    if (staffableMines.length === 0) break;

    const effectiveStone = projectedStone;
    const effectiveIron = projectedIron - (smithyCount > 0 ? 3 * smithyCount : 0);
    const preferredType =
      options.preferredTypeOverride === "ironMine" || options.preferredTypeOverride === "mine"
        ? options.preferredTypeOverride
        : effectiveIron < effectiveStone
          ? "ironMine"
          : "mine";

    staffableMines.sort((a, b) => {
      const prefDiff = Number(a.type !== preferredType) - Number(b.type !== preferredType);
      if (prefDiff !== 0) return prefDiff;

      const reachA = mineReachableMiners.get(a.id);
      const reachB = mineReachableMiners.get(b.id);
      if (reachA.length !== reachB.length) return reachA.length - reachB.length;

      const minDistA = Math.min(...reachA.map((entry) => entry.distance));
      const minDistB = Math.min(...reachB.map((entry) => entry.distance));
      if (Math.abs(minDistA - minDistB) > 1e-9) return minDistA - minDistB;

      return String(a.id).localeCompare(String(b.id));
    });

    const chosenMine = staffableMines[0];
    const candidates = [...mineReachableMiners.get(chosenMine.id)].sort((a, b) => {
      const flexA = minerReachableCount.get(a.miner.id) ?? 0;
      const flexB = minerReachableCount.get(b.miner.id) ?? 0;
      if (flexA !== flexB) return flexA - flexB;
      if (Math.abs(a.distance - b.distance) > 1e-9) return a.distance - b.distance;
      return String(a.miner.id).localeCompare(String(b.miner.id));
    });
    const chosenMiner = candidates[0].miner;

    assignedSites.set(chosenMine.id, chosenMiner);
    siteAssignments.set(chosenMiner.id, {
      targetType: "asset",
      targetId: chosenMine.id,
      targetName: chosenMine.name,
      assetType: chosenMine.type,
      occupation: "Miner"
    });

    if (chosenMine.type === "ironMine") {
      projectedIron += 2;
    } else {
      projectedStone += 2;
    }

    const mineIdx = remainingMines.indexOf(chosenMine);
    if (mineIdx >= 0) remainingMines.splice(mineIdx, 1);
    const minerIdx = remainingMiners.indexOf(chosenMiner);
    if (minerIdx >= 0) remainingMiners.splice(minerIdx, 1);
  }

  return { assignedSites, siteAssignments };
}

export function previewAutoOccupationDetails(state) {
  const plan = buildFamilyWorkPlan(state);
  return {
    effectiveOccupations: plan.effectiveOccupations,
    autoReasons: plan.autoReasons,
    autoReasonCodes: plan.autoReasonCodes,
    siteAssignments: plan.siteAssignments,
    assignedSites: plan.assignedSites,
    plansByCenterId: plan.plansByCenterId,
    assignments: plan.assignments
  };
}

export function previewAutoOccupations(state) {
  return resolveAutoOccupations(state, { mutate: false });
}

export function setOccupation(state, personId, occupation) {
  if (!OCCUPATIONS.includes(occupation)) return false;
  if (occupation !== "Auto" && occupation !== "Unassigned" && !isOccupationUnlocked(state, occupation)) {
    return false;
  }
  const person = state.people.find((entry) => entry.id === personId && entry.alive);
  if (!person || !canWork(person)) return false;
  const previous = person.occupation;

  if (
    occupation === "Builder" &&
    person.occupation !== "Builder" &&
    person.occupation !== "Unassigned"
  ) {
    person.lastNonBuilderOccupation = person.occupation;
  } else if (occupation !== "Builder" && occupation !== "Unassigned") {
    person.lastNonBuilderOccupation = occupation;
  }

  person.occupation = occupation;
  if (occupation === "Auto") {
    const details = previewAutoOccupationDetails(state);
    person.autoOccupation = details.effectiveOccupations.get(person.id) ?? null;
    person.autoReason = details.autoReasons.get(person.id) ?? "Waiting — all local sites staffed";
  } else {
    delete person.autoOccupation;
    delete person.autoReason;
  }
  if (previous !== occupation) {
    recordOccupationSpell(state, person, occupation);
    const occupationLabel =
      occupation === "Auto"
        ? "set to Auto"
        : occupation === "Unassigned"
          ? "unassigned"
          : `a ${occupation}`;
    recordChronicleEvent(state, {
      category: "occupation",
      personIds: [person.id],
      text: `${person.givenName} ${person.surname} became ${occupationLabel}.`
    });
  }
  return true;
}

export function movePerson(state, personId, residenceId) {
  const person = state.people.find((entry) => entry.id === personId && entry.alive);
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!person || !residence) return false;
  if (person.residenceId === residenceId) return true;
  if (person.headOfResidenceId && person.headOfResidenceId !== residenceId) return false;
  if (person.headOfHouseholdId) return false;
  if (!residence.opened) return false;
  if (!hasResidenceCapacity(state, residenceId)) return false;
  const origin = state.residences.find((entry) => entry.id === person.residenceId);
  person.residenceId = residenceId;
  person.householdId = null;
  const originTier = origin ? getResidenceTier(origin) : "etxe";
  const destTier = getResidenceTier(residence);
  if (origin && (originTier === "herri" || originTier === "hiri")) {
    ensureSettlementHouseholds(state, origin);
  }
  if (destTier === "herri" || destTier === "hiri") {
    ensureSettlementHouseholds(state, residence);
  }
  recordChronicleEvent(state, {
    category: "move",
    personIds: [person.id],
    text: `${person.givenName} ${person.surname} moved to ${residence.name}.`
  });
  return true;
}

export function getAnimalAgeSummary(state) {
  return getLivestockSummary(state);
}

export function slaughterAnimal(state) {
  if (getCurrentSeason(state) !== "Autumn") {
    return { ok: false, message: "Animals are only slaughtered through this action in autumn." };
  }

  const removed = removeLivestock(state, 1, { protectBreedingPair: true });
  if (removed.length !== 1) {
    return { ok: false, message: "No slaughterable animal is available without losing the breeding pair." };
  }

  const animal = removed[0];
  const stage = getLivestockLifeStage(animal);
  const food = getSlaughterFoodYield(animal);
  if (food <= 0) {
    animal.alive = true;
    ensureLivestockState(state);
    return { ok: false, message: "Newborn animals are too young to slaughter." };
  }

  state.stores.food += food;
  const message = `1 ${stage} sheep slaughtered: +${food} food.`;
  state.history.push({
    year: state.date.year,
    season: "Autumn",
    text: message
  });
  recordChronicleEvent(state, {
    category: "livestock",
    text: message
  });

  return { ok: true, message, animal, food };
}

export function canAfford(state, cost) {
  return Object.entries(cost).every(([resource, amount]) => (state.stores[resource] ?? 0) >= amount);
}

export function startProject(state, type, coords, options = {}) {
  const definition = BUILD_TYPES[type];
  if (!definition) return { ok: false, message: "Unknown project type." };
  if (definition.minEra && getEraInfo(state).id < definition.minEra) {
    return {
      ok: false,
      message: `${definition.label} unlocks in Era ${definition.minEra}.`
    };
  }
  if (definition.minLivestock) {
    const livingAnimals = getLivingLivestock(state).length;
    if (livingAnimals < definition.minLivestock) {
      return {
        ok: false,
        message: `Need at least ${definition.minLivestock} animals to establish a pasture.`
      };
    }
  }
  if (!canAfford(state, definition.cost)) {
    return { ok: false, message: formatMissingResources(state, definition.cost) };
  }

  const anchorOptions = { includePlannedRoads: type === "road" };
  let explicitRoadStart = null;
  if (type === "road" && (options.fromCoords !== undefined || options.requireExplicitStart)) {
    const startCheck = resolveRoadStart(state, options.fromCoords, {
      includePlannedRoads: true,
      snapToleranceKm: options.snapToleranceKm
    });
    if (!startCheck.ok) {
      return { ok: false, message: startCheck.message };
    }
    explicitRoadStart = startCheck;
  }

  let targetCoords = [...coords];
  if (type === "road") {
    const partners = (options.scenarios ?? STARTING_SCENARIOS).filter(
      (entry) => entry && entry.id !== state.scenarioId && Array.isArray(entry.center)
    );
    const nearbyPartner = partners.find(
      (entry) => haversineKm(targetCoords, entry.center) <= ROAD_LINK_TOLERANCE_KM
    );
    if (nearbyPartner) {
      if (explicitRoadStart) {
        const distFromStartToPartner = haversineKm(explicitRoadStart.coords, nearbyPartner.center);
        if (distFromStartToPartner >= 0.04 && distFromStartToPartner <= definition.maxDistanceKm) {
          targetCoords = [...nearbyPartner.center];
        }
      } else {
        const snappedNearest = findNearestBuildAnchor(state, nearbyPartner.center, anchorOptions);
        if (snappedNearest && snappedNearest.distanceKm <= definition.maxDistanceKm) {
          targetCoords = [...nearbyPartner.center];
        }
      }
    }
  }

  const site = evaluateBuildSite(type, targetCoords, state.date.year);
  if (!site.valid) {
    return {
      ok: false,
      message: `${site.reason} Choose a green highlighted area.`
    };
  }

  let portSite = null;
  if (type === "port") {
    portSite = getPortSiteAt(targetCoords);
    if (!portSite) {
      return {
        ok: false,
        message: "A port can only be built at a predefined open-sea port site."
      };
    }
    const existing = state.assets.some((asset) => asset.type === "port" && asset.portSiteId === portSite.id) ||
      state.projects.some((project) => project.type === "port" && project.portSiteId === portSite.id);
    if (existing) {
      return {
        ok: false,
        message: `A port is already built or under construction at ${portSite.name}.`
      };
    }
  }

  let monumentSite = null;
  if (type === "monument") {
    monumentSite = getMonumentSiteAt(targetCoords);
    if (!monumentSite) {
      return {
        ok: false,
        message: "A monument can only be built at a predefined historical monument site."
      };
    }
    const existing = state.assets.some((asset) => asset.type === "monument" && asset.monumentSiteId === monumentSite.id) ||
      state.projects.some((project) => project.type === "monument" && project.monumentSiteId === monumentSite.id);
    if (existing) {
      return {
        ok: false,
        message: `${monumentSite.name} is already erected or under construction.`
      };
    }
  }

  let residenceId = null;
  let fromCoords = null;
  let dependsOnProjectId = null;
  if (definition.placement === "near-etxe") {
    if (explicitRoadStart) {
      const distKm = haversineKm(explicitRoadStart.coords, targetCoords);
      if (distKm > definition.maxDistanceKm) {
        return {
          ok: false,
          message: `Road destination must be within ${definition.maxDistanceKm} km of the chosen start.`
        };
      }
      if (distKm < 0.04) {
        return {
          ok: false,
          message: "Choose a road endpoint away from the starting point."
        };
      }
      fromCoords = [...explicitRoadStart.coords];
      if (explicitRoadStart.kind === "road-project") {
        dependsOnProjectId = explicitRoadStart.projectId;
      }
      residenceId =
        explicitRoadStart.residenceId ??
        findNearestResidence(state, targetCoords)?.residence?.id ??
        state.residences[0]?.id ??
        null;
    } else {
      const nearestAnchor = findNearestBuildAnchor(state, targetCoords, anchorOptions);
      if (!nearestAnchor || nearestAnchor.distanceKm > definition.maxDistanceKm) {
        return {
          ok: false,
          message:
            type === "field"
              ? `A field must be within ${definition.maxDistanceKm} km of one of your etxeak or roads.`
              : `${definition.label} must be within ${definition.maxDistanceKm} km of an existing etxe or road so builders can reach it.`
        };
      }
      fromCoords = [...nearestAnchor.anchor.coords];
      if (type === "road" && nearestAnchor.anchor.kind === "road-project") {
        dependsOnProjectId = nearestAnchor.anchor.projectId;
      }
      residenceId =
        nearestAnchor.anchor.residenceId ??
        findNearestResidence(state, targetCoords)?.residence?.id ??
        state.residences[0]?.id ??
        null;
    }
  }

  Object.entries(definition.cost).forEach(([resource, amount]) => {
    state.stores[resource] -= amount;
  });

  const depositName = type === "mine" || type === "ironMine" ? site.geography?.mineralDeposit?.name ?? null : null;
  const zoneName =
    type === "forest"
      ? site.geography?.forestZone?.name ?? null
      : type === "pasture"
        ? site.geography?.pastureZone?.name ?? null
        : type === "fishery"
          ? site.geography?.fishingZone?.name ?? site.geography?.portSite?.name ?? null
          : null;
  const shortDeposit = depositName ? depositName.replace(/\s+mining district$/i, "") : null;

  const project = {
    id: `project-${state.counters.project++}`,
    type,
    name: monumentSite
      ? monumentSite.name
      : portSite
        ? `Port (${portSite.name})`
        : shortDeposit
          ? `${type === "ironMine" ? "Iron Mine" : "Mine"} (${shortDeposit})`
          : definition.label,
    coords: targetCoords,
    ...(fromCoords ? { fromCoords } : {}),
    ...(dependsOnProjectId ? { dependsOnProjectId } : {}),
    residenceId,
    ...(portSite ? { portSiteId: portSite.id, portSiteName: portSite.name } : {}),
    ...(monumentSite
      ? {
          monumentSiteId: monumentSite.id,
          monumentSiteName: monumentSite.name,
          century: monumentSite.century,
          burstRenown: monumentSite.burstRenown,
          annualRenown: monumentSite.annualRenown
        }
      : {}),
    ...(depositName ? { depositName } : {}),
    ...(zoneName ? { zoneName } : {}),
    progress: 0,
    workRequired: definition.workRequired,
    startedYear: state.date.year,
    startedSeason: getCurrentSeason(state)
  };

  state.projects.push(project);
  return { ok: true, project };
}

export function startRoadProject(state, fromCoords, toCoords, options = {}) {
  return startProject(state, "road", toCoords, {
    ...options,
    fromCoords,
    requireExplicitStart: true
  });
}

export function isBuildTerrainEligible(type, coords) {
  return evaluateBuildSite(type, coords).valid;
}

export function advanceSeason(state, options = {}) {
  const completedSeason = getCurrentSeason(state);
  const completedYear = state.date.year;
  const messages = [];
  const activities = [];
  const before = captureHudResources(state);

  const workPlan = buildFamilyWorkPlan(state);
  for (const person of getLivingPeople(state)) {
    if (!canWork(person)) continue;
    if (person.occupation !== "Auto") {
      if (person.occupation !== "Unassigned") delete person.autoReason;
      continue;
    }
    const picked = workPlan.effectiveOccupations.get(person.id);
    person.autoOccupation =
      picked && picked !== "Auto" && picked !== "Unassigned" ? picked : null;
    person.autoReason =
      workPlan.autoReasons.get(person.id) ?? "Waiting — all local sites staffed";
  }
  const productionByCenter = resolveProduction(state, messages, activities, workPlan);
  recordSettlementProductionForGoals(state, productionByCenter, messages);
  resolveProjects(state, messages, activities, workPlan);
  resolveConsumption(state, messages);

  const hadShortage = (state.foodSecurity?.shortageSeasonsThisYear ?? 0) > 0;
  const workedIds = new Set(activities.flatMap((entry) => entry.workerIds ?? []));
  updateUnemploymentCounters(state, workedIds);

  if (completedSeason === "Winter") {
    resolveAnnualLivestockAging(state, messages);
    resolveAnnualGoldIncome(state, messages, completedYear, {
      scenarios: options.scenarios ?? STARTING_SCENARIOS
    });
    const monumentRenown = resolveAnnualMonumentRenown(state, messages, completedYear, {
      canReachMonument(person, monument) {
        const res = state.residences.find((entry) => entry.id === person.residenceId);
        return Boolean(
          res &&
          canResidenceWorkCoords(state, res, monument.coords, {
            etxeRadiusKm: ETXE_WORK_RADIUS_KM,
            isRoadConnected: isResidenceConnectedToCoords
          })
        );
      }
    });
    if (monumentRenown > 0) {
      recordChronicleEvent(state, {
        category: "household",
        year: completedYear,
        seasonIndex: 3,
        text: `Monuments staffed by Churchmen generated +${monumentRenown} annual Renown.`
      });
    }
    state.date.year += 1;
    state.date.seasonIndex = 0;
    expireSettlementPriorities(state);
    const eraTransition = checkEraTransition(state, completedYear, messages);
    if (eraTransition) {
      recordChronicleEvent(state, {
        category: "household",
        year: state.date.year,
        seasonIndex: 0,
        text: eraTransition.message
      });
    }
    resolveAnnualDemography(state, messages);
  } else {
    state.date.seasonIndex += 1;
  }

  resolveAtRiskUnemploymentRelocations(state, messages, { hadShortage });
  autoMigrateSurplusAdultsToHiri(state, messages, {
    workAge: WORK_AGE,
    getFreeJobsAtResidence(currentState, resId, personId) {
      const demand = getLocalOccupationDemand(currentState, resId, {
        allowBuilder: true,
        excludePersonId: personId
      });
      return demand.reduce((sum, entry) => sum + Math.max(0, entry.free ?? 0), 0);
    },
    onMoved(person, hiri, text) {
      recordChronicleEvent(state, {
        category: "move",
        personIds: [person.id],
        residenceId: hiri.id,
        text
      });
    }
  });
  const expeditionResult = resolveExpeditionsSeason(state, messages, (text) => {
    recordChronicleEvent(state, {
      category: "trade",
      year: state.date.year,
      seasonIndex: state.date.seasonIndex,
      text
    });
  });
  const invasionResult = resolveInvasionSeason(state, messages, {
    allowRandomInvasion: options.allowRandomInvasion !== false,
    onEvent(text) {
      recordChronicleEvent(state, {
        category: "household",
        year: state.date.year,
        seasonIndex: state.date.seasonIndex,
        text
      });
    }
  });
  let clerkResults = [];
  if (options.runClerks !== false) {
    clerkResults = runSettlementClerks(state, {
      partnerScenarios: options.scenarios ?? STARTING_SCENARIOS,
      messages
    });
    if (clerkResults.some((entry) => entry.report?.actions?.length > 0)) {
      syncWorkersAfterStructureChange(state);
    }
  }
  if (!options.skipProposals) {
    syncHouseholdProposals(state, options.scenarios ?? STARTING_SCENARIOS);
  }

  if (options.advanceNeighbors !== false && Array.isArray(state.neighbors)) {
    advanceNeighborsSeason(state, options.scenarios ?? STARTING_SCENARIOS);
  }

  const after = captureHudResources(state);
  const resourceDeltas = Object.fromEntries(
    Object.keys(after).map((key) => [key, after[key] - before[key]])
  );

  const summary = {
    season: completedSeason,
    year: completedYear,
    messages,
    resourceDeltas,
    activities,
    victoryTriggered: expeditionResult.victoryTriggered,
    invasionBattle: invasionResult.battle
  };

  if (options.returnDiagnostics) {
    summary.workPlan = workPlan;
    summary.clerkResults = clerkResults;
    summary.productionByCenter = productionByCenter;
  }

  if (options.recordHistory !== false) {
    state.history.push(
      ...messages.map((text) => ({ year: completedYear, season: completedSeason, text }))
    );
  }

  return summary;
}

const YEAR_HIGHLIGHT_PATTERNS = [
  /opened/i,
  /inherit/i,
  /succession/i,
  /shortage/i,
  /famine/i,
  /starv/i,
  /americas/i,
  /victory/i,
  /monument/i,
  /era \d/i,
  /hiri/i,
  /herri/i,
  /clerk/i,
  /goal completed/i,
  /scouts spot/i,
  /raid at/i,
  /battle/i,
  /expedition/i
];

export function extractYearHighlights(
  state,
  {
    startDate,
    endDate,
    summaries = [],
    stopReason = null,
    stopMessage = null,
    chronicleStartIndex = 0
  } = {}
) {
  const highlights = [];
  const seen = new Set();
  const pushUnique = (text) => {
    const clean = String(text ?? "").trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    highlights.push(clean);
  };

  if (stopReason && stopMessage) {
    const label = endDate ? `${endDate.season} ${endDate.year}` : `${getCurrentSeason(state)} ${state.date.year}`;
    pushUnique(`Stopped at ${label}: ${stopMessage}`);
  }

  // Read existing Chronicle entries created during the batch (never generate duplicates).
  const newChronicleEvents = (state?.chronicle?.events ?? []).slice(chronicleStartIndex);
  for (const event of newChronicleEvents) {
    const text = String(event?.text ?? "");
    if (!text) continue;
    if (
      event.category === "death" ||
      event.category === "marriage" ||
      YEAR_HIGHLIGHT_PATTERNS.some((pattern) => pattern.test(text))
    ) {
      pushUnique(text);
    }
    if (highlights.length >= 4) break;
  }

  if (highlights.length < 4) {
    for (const summary of summaries) {
      for (const msg of summary?.messages ?? []) {
        if (/shortage|food deficit|completed|opened|scouts spot|raid at|victory|era \d/i.test(msg)) {
          pushUnique(msg);
          if (highlights.length >= 4) break;
        }
      }
      if (highlights.length >= 4) break;
    }
  }

  if (highlights.length < 4 && (state?.foodSecurity?.shortageSeasonsThisYear ?? 0) > 0) {
    const count = state.foodSecurity.shortageSeasonsThisYear;
    pushUnique(`Food shortage (${count} season${count === 1 ? "" : "s"} this year).`);
  }

  return highlights.slice(0, 4);
}

export function advanceYear(state, options = {}) {
  const startDate = {
    year: state.date.year,
    seasonIndex: state.date.seasonIndex,
    season: getCurrentSeason(state)
  };
  const chronicleStartIndex = state.chronicle?.events?.length ?? 0;
  const before = captureHudResources(state);
  const summaries = [];
  let stopReason = null;
  let stopMessage = null;
  let victoryTriggered = false;

  for (let step = 0; step < 4; step += 1) {
    const hadActiveInvasion = Boolean(state.invasions?.active);
    const summary = advanceSeason(state, options);
    summaries.push(summary);

    if (summary.victoryTriggered) {
      victoryTriggered = true;
      stopReason = "victory";
      stopMessage = "Reached the Americas — victory achieved.";
      break;
    }

    if (!hadActiveInvasion && state.invasions?.active) {
      const inv = state.invasions.active;
      stopReason = "invasion";
      stopMessage = `${inv.label} (${inv.attackerCount} fighters) spotted — ${inv.seasonsRemaining} seasons to prepare.`;
      break;
    }

    if (typeof options.shouldStop === "function") {
      const customStop = options.shouldStop(summary, state, step + 1);
      if (customStop) {
        stopReason = typeof customStop === "string" ? customStop : customStop.reason ?? "interrupted";
        stopMessage =
          typeof customStop === "object" && customStop.message
            ? customStop.message
            : String(customStop);
        break;
      }
    }
  }

  const endDate = {
    year: state.date.year,
    seasonIndex: state.date.seasonIndex,
    season: getCurrentSeason(state)
  };
  const after = captureHudResources(state);
  const resourceDeltas = Object.fromEntries(
    Object.keys(after).map((key) => [key, after[key] - before[key]])
  );
  const lastSeasonSummary = summaries[summaries.length - 1] ?? null;
  const highlights = extractYearHighlights(state, {
    startDate,
    endDate,
    summaries,
    stopReason,
    stopMessage,
    chronicleStartIndex
  });

  return {
    startDate,
    endDate,
    seasonsResolved: summaries.length,
    completedFullYear: summaries.length === 4 && !stopReason,
    stoppedEarly: Boolean(stopReason),
    stopReason,
    stopMessage,
    victoryTriggered,
    resourceDeltas,
    summaries,
    lastSeasonSummary,
    highlights
  };
}

function captureHudResources(state) {
  ensureLivestockState(state);
  ensureToolState(state);
  ensureMaritimeState(state);
  ensureRenownState(state);
  ensureInvasionState(state);
  return {
    food: state.stores.food,
    wood: state.stores.wood,
    stone: state.stores.stone,
    livestock: state.stores.livestock,
    iron: Math.max(0, Math.trunc(state.stores?.iron ?? 0)),
    tools: Math.max(0, Math.trunc(state.stores?.tools ?? 0)),
    gold: Math.max(0, Math.trunc(state.stores?.gold ?? 0)),
    renown: Math.max(0, Math.trunc(state.stores?.renown ?? 0)),
    people: getPopulation(state),
    etxeak: state.residences.length
  };
}

export function resolveAnnualGoldIncome(
  state,
  messages = [],
  payoutYear = state?.date?.year ?? 1100,
  options = {}
) {
  if (!state) return 0;
  state.stores ??= {};
  state.stores.gold = Math.max(0, Math.trunc(state.stores.gold ?? 0));
  state.annualIncome ??= { lastPaidYear: null, lastYearBreakdown: null };
  if (state.annualIncome.lastPaidYear === payoutYear) {
    return 0;
  }

  if (!isFeatureUnlocked(payoutYear, "gold")) {
    state.annualIncome.lastPaidYear = payoutYear;
    state.annualIncome.lastYearBreakdown = {
      year: payoutYear,
      lockedUntilYear: 1260,
      ports: 0,
      portNames: [],
      roadLinks: 0,
      roadLinkedFamilies: [],
      total: 0
    };
    return 0;
  }

  const completedPorts = (state.assets ?? []).filter((asset) => asset.type === "port");
  let charteredPortBonus = 0;
  let portMerchantBonus = 0;
  for (const port of completedPorts) {
    if (isPortChartered(state, port, { isRoadConnected: isResidenceConnectedToCoords })) {
      charteredPortBonus += 1;
    }
    const nearMerchant = getLivingPeople(state).some(
      (person) =>
        person.occupation === "Merchant" &&
        canWork(person) &&
        canResidenceWorkCoords(
          state,
          state.residences.find((r) => r.id === person.residenceId),
          port.coords,
          { etxeRadiusKm: ETXE_WORK_RADIUS_KM, isRoadConnected: isResidenceConnectedToCoords }
        )
    );
    if (nearMerchant) portMerchantBonus += 1;
  }
  const portGold = completedPorts.length + charteredPortBonus + portMerchantBonus;

  const partnerScenarios =
    options.scenarios ??
    (Array.isArray(state.neighbors) && state.neighbors.length > 0 ? state.neighbors : STARTING_SCENARIOS);
  const linkedForeign = getConnectedForeignFoundingEtxeak(state, partnerScenarios);
  const roadLinkGold = linkedForeign.length;

  const herriak = (state.residences ?? []).filter(
    (r) => r && r.opened !== false && getResidenceTier(r) === "herri"
  );
  const herriGold = herriak.length;

  const hiriak = (state.residences ?? []).filter(
    (r) => r && r.opened !== false && getResidenceTier(r) === "hiri"
  );
  let hiriGold = 0;
  let clerkGold = 0;
  let merchantFairGold = 0;
  let policyUpkeep = 0;
  for (const hiri of hiriak) {
    const summary = getHiriSummary(state, hiri);
    hiriGold += 3;
    clerkGold += summary.clerks;
    if (summary.policies.includes("market-fair")) {
      merchantFairGold += summary.merchants * 2 + (roadLinkGold > 0 ? 1 : 0);
    }
    policyUpkeep += summary.upkeepGold;
  }

  const grossGold = portGold + roadLinkGold + herriGold + hiriGold + clerkGold + merchantFairGold;
  const totalGold = Math.max(0, grossGold - policyUpkeep);

  state.stores.gold += totalGold;
  state.annualIncome.lastPaidYear = payoutYear;
  state.annualIncome.lastYearBreakdown = {
    year: payoutYear,
    ports: portGold,
    charteredPorts: charteredPortBonus,
    portNames: completedPorts.map((asset) => asset.name),
    herriak: herriGold,
    hiriak: hiriGold,
    clerks: clerkGold,
    merchants: portMerchantBonus + merchantFairGold,
    roadLinks: roadLinkGold,
    roadLinkedFamilies: linkedForeign.map((entry) => entry.familyName),
    policyUpkeep,
    gross: grossGold,
    total: totalGold
  };

  if (portGold > 0) {
    const text = `Annual port income (${payoutYear}): +${portGold} gold from ${portGold} completed port${portGold === 1 ? "" : "s"}.`;
    messages.push(text);
    recordChronicleEvent(state, {
      category: "trade",
      year: payoutYear,
      seasonIndex: 3,
      text
    });
  }

  if (roadLinkGold > 0) {
    const names = linkedForeign.map((entry) => entry.familyName).join(", ");
    const text = `Annual road-link income (${payoutYear}): +${roadLinkGold} gold from ${roadLinkGold} linked foreign founding etxe${roadLinkGold === 1 ? "" : "ak"} (${names}).`;
    messages.push(text);
    recordChronicleEvent(state, {
      category: "trade",
      year: payoutYear,
      seasonIndex: 3,
      text
    });
  }

  const municipalNet = herriGold + hiriGold + clerkGold + merchantFairGold - policyUpkeep;
  if (herriak.length > 0 || hiriak.length > 0 || policyUpkeep > 0) {
    const text = `Municipal dues (${payoutYear}): ${municipalNet >= 0 ? "+" : ""}${municipalNet} gold (${hiriak.length} hiri, ${clerkGold} clerk bonus, ${merchantFairGold} fair merchant bonus, -${policyUpkeep} policy upkeep).`;
    messages.push(text);
    recordChronicleEvent(state, {
      category: "trade",
      year: payoutYear,
      seasonIndex: 3,
      text
    });
  }

  return totalGold;
}

function toTitleLabel(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

function uniqueAssetName(state, baseName, seq) {
  if (!state.assets.some((asset) => asset.name === baseName)) {
    return baseName;
  }
  return `${baseName} #${seq - 1}`;
}

function resolveProduction(state, messages, activities, workPlan = null) {
  const season = getCurrentSeason(state);
  const plan = workPlan ?? buildFamilyWorkPlan(state);
  const assetCenterById = plan.assignments?.assetCenterById ?? new Map();
  const productionByCenter = new Map();
  const recordProd = (assetId, metric, amount) => {
    if (!amount || amount <= 0) return;
    const centerId = assetCenterById.get(assetId);
    if (!centerId) return;
    let bucket = productionByCenter.get(centerId);
    if (!bucket) {
      bucket = { food: 0, wood: 0, stone: 0, iron: 0, tools: 0 };
      productionByCenter.set(centerId, bucket);
    }
    bucket[metric] = (bucket[metric] ?? 0) + amount;
  };
  let workedPastures = 0;

  for (const asset of state.assets) {
    if (asset.type === "field") {
      const worker = isSitePaused(asset) ? null : (plan.assignedAssetWorkers.get(asset.id) ?? null);
      const harvested = resolveField(state, asset, season, worker, messages, activities);
      if (harvested > 0) recordProd(asset.id, "food", harvested);
      continue;
    }
    if (isSitePaused(asset)) {
      continue;
    }
    if (asset.type === "forest") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        const toolBonus = useToolBonus(state, "Forestry");
        const amount = (season === "Winter" ? 3 : 2) + toolBonus;
        state.stores.wood += amount;
        recordProd(asset.id, "wood", amount);
        messages.push(`${asset.name}: +${amount} wood${toolBonus ? " (+1 tool)" : ""}.`);
      }
    } else if (asset.type === "pasture") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        workedPastures += 1;
        const toolBonus = useToolBonus(state, "Herder");
        const livestockYield = (season === "Summer" ? 1 : 0) + toolBonus;
        if (livestockYield > 0) {
          state.stores.food += livestockYield;
          recordProd(asset.id, "food", livestockYield);
          messages.push(
            `${asset.name}: +${livestockYield} food from livestock work${toolBonus ? " (+1 tool)" : ""}.`
          );
        }
      }
    } else if (asset.type === "mine") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        const toolBonus = useToolBonus(state, "Miner");
        const amount = 2 + toolBonus;
        state.stores.stone += amount;
        recordProd(asset.id, "stone", amount);
        messages.push(`${asset.name}: +${amount} stone${toolBonus ? " (+1 tool)" : ""}.`);
      }
    } else if (asset.type === "ironMine") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        const toolBonus = useToolBonus(state, "Miner");
        const amount = 2 + toolBonus;
        state.stores.iron += amount;
        recordProd(asset.id, "iron", amount);
        messages.push(`${asset.name}: +${amount} iron${toolBonus ? " (+1 tool)" : ""}.`);
      }
    } else if (asset.type === "fishery") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        const toolBonus = useToolBonus(state, "Fisher");
        const amount = (season === "Winter" ? 1 : 3) + toolBonus;
        state.stores.food += amount;
        recordProd(asset.id, "food", amount);
        messages.push(`${asset.name}: +${amount} food from fishing${toolBonus ? " (+1 tool)" : ""}.`);
      }
    } else if (asset.type === "smithy") {
      const worker = plan.assignedAssetWorkers.get(asset.id) ?? null;
      if (worker) {
        recordActivity(activities, asset, worker);
        const maxCraft = hasHiriPolicy(state, "ironworks-ordinance", asset.coords) ? 2 : 1;
        const crafted = resolveSmithyWork(state, asset, worker, messages, { maxCraft });
        if (crafted > 0) recordProd(asset.id, "tools", crafted);
      }
    }
  }

  if (season === "Spring" && workedPastures > 0) {
    resolveLivestockBirths(state, workedPastures, messages);
  }
  return productionByCenter;
}

function resolveLivestockBirths(state, workedPastures, messages) {
  ensureLivestockState(state);
  const adults = state.animals.filter(
    (animal) => animal.alive && getLivestockLifeStage(animal) === "adult"
  );
  const adultFemales = adults.filter((animal) => animal.sex === "F").length;
  if (!hasBreedingPair(state) || adultFemales === 0) return;

  const births = Math.min(workedPastures, adultFemales);
  for (let index = 0; index < births; index += 1) {
    addNewbornLivestock(state, random(state) < 0.5 ? "F" : "M");
  }
  if (births > 0) {
    const birthText = `${births} lamb${births === 1 ? " was" : "s were"} born in spring.`;
    messages.push(birthText);
    recordChronicleEvent(state, {
      category: "livestock",
      text: birthText
    });
  }
}

function resolveAnnualLivestockAging(state, messages) {
  const result = ageLivestockOneYear(state);
  if (result.matured > 0) {
    const maturedText = `${result.matured} sheep matured into breeding-age adults.`;
    messages.push(maturedText);
    recordChronicleEvent(state, { category: "livestock", text: maturedText });
  }
  if (result.becameOld > 0) {
    const oldText = `${result.becameOld} sheep entered old age.`;
    messages.push(oldText);
    recordChronicleEvent(state, { category: "livestock", text: oldText });
  }
}

function resolveField(state, asset, season, worker, messages, activities) {
  const paused = isSitePaused(asset);
  const effectiveWorker = paused ? null : worker;
  const worked = Boolean(effectiveWorker);
  if (effectiveWorker) recordActivity(activities, asset, effectiveWorker);

  if (season === "Spring") {
    asset.state.sown = false;
    asset.state.tended = false;
    asset.state.sowingFailed = false;
    asset.state.sowingFailureReason = null;

    if (!worked) {
      return;
    }
    state.seedReserve = Math.max(0, Math.trunc(state.seedReserve ?? 0));
    if (state.seedReserve >= 1) {
      state.seedReserve -= 1;
      asset.state.sown = true;
      messages.push(`${asset.name}: sown (from reserved harvest seed).`);
      return;
    }
    if (state.stores.food < 1) {
      asset.state.sowingFailed = true;
      asset.state.sowingFailureReason = "no-seed";
      messages.push(`${asset.name}: could not be sown because no seed reserve was available.`);
      return;
    }

    state.stores.food -= 1;
    asset.state.sown = true;
    messages.push(`${asset.name}: sown (-1 food as seed).`);
    return;
  }

  if (season === "Summer") {
    if (worked && asset.state.sown) {
      asset.state.tended = true;
      messages.push(`${asset.name}: crop tended.`);
    }
    return;
  }

  if (season === "Autumn") {
    let harvested = 0;
    if (worked && asset.state.sown) {
      const toolBonus = useToolBonus(state, "Farmer");
      const yieldAmount = (asset.state.tended ? 9 : 6) + toolBonus;
      harvested = yieldAmount;
      const fieldCount = state.assets.filter((entry) => entry.type === "field").length;
      state.seedReserve = Math.max(0, Math.trunc(state.seedReserve ?? 0));
      const seedNeeded = Math.max(0, fieldCount - state.seedReserve);
      const seedSetAside = Math.min(yieldAmount, seedNeeded);
      const foodToStores = yieldAmount - seedSetAside;
      state.seedReserve += seedSetAside;
      state.stores.food += foodToStores;
      messages.push(
        seedSetAside > 0
          ? `${asset.name}: harvested +${yieldAmount} food (${seedSetAside} reserved for seeding fields, +${foodToStores} to stores).`
          : `${asset.name}: harvested +${yieldAmount} food.`
      );
    }

    asset.state.sown = false;
    asset.state.tended = false;
    return harvested;
  }
  return 0;
}

function createWorkerPools(state, effectiveOccupations = null) {
  const pools = new Map();
  const livingWorkers = getLivingPeople(state).filter((person) => canWork(person));

  for (const person of livingWorkers) {
    if (person.occupation === "Unassigned" || person.occupation === "Auto") continue;
    if (!pools.has(person.occupation)) pools.set(person.occupation, []);
    pools.get(person.occupation).push(person);
  }

  for (const person of livingWorkers) {
    if (person.occupation !== "Auto") continue;
    const resolved = effectiveOccupations?.get(person.id);
    if (!resolved || resolved === "Unassigned" || resolved === "Auto") continue;
    if (!pools.has(resolved)) pools.set(resolved, []);
    pools.get(resolved).push(person);
  }

  return pools;
}

function takeWorkerNear(state, pools, coords, occupation, residenceById = null) {
  const available = pools.get(occupation) ?? [];
  let bestIndex = -1;
  let bestDistance = Infinity;

  for (let index = 0; index < available.length; index += 1) {
    const person = available[index];
    const residence = residenceById
      ? residenceById.get(person.residenceId)
      : state.residences.find((entry) => entry.id === person.residenceId);
    if (!residence) continue;
    if (!canResidenceWorkCoords(state, residence, coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })) continue;
    const distance = haversineKm(residence.coords, coords);
    if (distance < bestDistance) {
      bestIndex = index;
      bestDistance = distance;
    }
  }

  if (bestIndex < 0) return null;
  return available.splice(bestIndex, 1)[0];
}

function recordActivity(activities, target, worker) {
  activities.push({
    targetType: "asset",
    targetId: target.id,
    label: target.name,
    coords: [...target.coords],
    workers: 1,
    workerIds: [worker.id]
  });
}

function takeBuilderForProject(state, pools, coords, residenceById = null) {
  const available = pools.get("Builder") ?? [];
  let bestIndex = -1;
  let bestDistance = Infinity;

  for (let index = 0; index < available.length; index += 1) {
    const person = available[index];
    const residence = residenceById
      ? residenceById.get(person.residenceId)
      : state.residences.find((entry) => entry.id === person.residenceId);
    if (!residence) continue;
    if (
      !canResidenceWorkCoords(state, residence, coords, {
        etxeRadiusKm: ETXE_WORK_RADIUS_KM,
        isRoadConnected: isResidenceConnectedToCoords
      })
    ) {
      continue;
    }
    const distance = haversineKm(residence.coords, coords);
    if (distance < bestDistance) {
      bestIndex = index;
      bestDistance = distance;
    }
  }

  if (bestIndex < 0) return null;
  return available.splice(bestIndex, 1)[0];
}

function resolveProjects(state, messages, activities, workPlan = null) {
  if (state.projects.length === 0) {
    restoreIdleBuilders(state, messages);
    return;
  }

  const plan = workPlan ?? buildFamilyWorkPlan(state);

  for (const project of [...state.projects]) {
    if (isSitePaused(project)) {
      continue;
    }
    if (
      project.dependsOnProjectId &&
      state.projects.some((other) => other.id === project.dependsOnProjectId)
    ) {
      continue;
    }
    const appliedBuilders = plan.assignedProjectWorkers.get(project.id) ?? [];
    if (appliedBuilders.length === 0) continue;

    const applied = appliedBuilders.length;
    project.progress += applied;

    const builderIds = appliedBuilders.map((person) => person.id);
    activities.push({
      targetType: "project",
      targetId: project.id,
      label: project.name,
      coords: [...project.coords],
      workers: applied,
      workerIds: builderIds
    });
    messages.push(`${project.name}: +${applied} construction work.`);

    if (project.progress >= project.workRequired) {
      completeProject(state, project, messages, builderIds);
    }
  }

  if (state.projects.length === 0) {
    restoreIdleBuilders(state, messages);
  }
}

export function syncWorkersAfterStructureChange(state) {
  if (!state) return;
  const messages = [];
  if ((state.projects ?? []).length === 0) {
    restoreIdleBuilders(state, messages);
  }
  const details = previewAutoOccupationDetails(state);
  for (const person of getLivingPeople(state)) {
    if (canWork(person) && person.occupation === "Auto") {
      person.autoOccupation = details.effectiveOccupations.get(person.id) ?? null;
      person.autoReason = details.autoReasons.get(person.id) ?? "Waiting — all local sites staffed";
    }
  }
}

function restoreIdleBuilders(state, messages) {
  if (state.projects.length > 0) return;

  for (const person of getLivingPeople(state)) {
    if (!canWork(person) || person.occupation !== "Builder") continue;

    const remembered =
      person.lastNonBuilderOccupation &&
      person.lastNonBuilderOccupation !== "Builder" &&
      person.lastNonBuilderOccupation !== "Unassigned"
        ? person.lastNonBuilderOccupation
        : null;

    let nextOccupation = remembered;
    if (!nextOccupation) {
      const entries = getLocalOccupationDemand(state, person.residenceId, {
        allowBuilder: false,
        excludePersonId: person.id
      });
      nextOccupation = entries.some((entry) => entry.free > 0)
        ? chooseAutomaticOccupation(state, person, { allowBuilder: false })
        : "Unassigned";
    }

    if (!nextOccupation || nextOccupation === "Builder") continue;

    person.occupation = nextOccupation;
    if (nextOccupation === "Auto") {
      person.autoOccupation = previewAutoOccupations(state).get(person.id) ?? null;
    } else if (nextOccupation !== "Unassigned") {
      person.lastNonBuilderOccupation = nextOccupation;
    }
    const text =
      nextOccupation === "Auto"
        ? `${person.givenName} finished construction and returned to Auto work.`
        : nextOccupation === "Unassigned"
          ? `${person.givenName} finished construction and is awaiting new work.`
          : `${person.givenName} finished construction and returned to work as a ${nextOccupation}.`;
    messages.push(text);
    recordOccupationSpell(state, person, nextOccupation);
    recordChronicleEvent(state, {
      category: "occupation",
      personIds: [person.id],
      text
    });
  }
}

function completeProject(state, project, messages, builderIds = []) {
  const startMsgCount = messages.length;
  if (project.type === "hiri") {
    const seq = state.counters.residence++;
    const residence = {
      id: `hiri-${seq}`,
      tier: "hiri",
      name: `Hiri ${seq - 1}`,
      coords: [...project.coords],
      foundedYear: state.date.year,
      opened: true,
      openedYear: state.date.year,
      headPersonIds: [],
      capacity: HIRI_CAPACITY,
      householdCap: HIRI_HOUSEHOLD_CAP,
      influenceRadiusKm: HIRI_RADIUS_KM,
      policies: [],
      households: [],
      heraldry: null
    };
    state.residences.push(residence);
    messages.push(
      `${residence.name} received its municipal charter (up to ${HIRI_HOUSEHOLD_CAP} urban households, ${HIRI_RADIUS_KM} km dispatch radius).`
    );
  }

  if (project.type === "herri") {
    const seq = state.counters.residence++;
    const residence = {
      id: `herri-${seq}`,
      tier: "herri",
      name: `Herri ${seq - 1}`,
      coords: [...project.coords],
      foundedYear: state.date.year,
      opened: true,
      openedYear: state.date.year,
      headPersonIds: [],
      capacity: HERRI_CAPACITY,
      householdCap: HERRI_HOUSEHOLD_CAP,
      influenceRadiusKm: HERRI_RADIUS_KM,
      households: [],
      heraldry: null
    };
    state.residences.push(residence);
    const unified = getUnifiedWorkResidences(state, residence).filter((r) => r.id !== residence.id);
    messages.push(
      `${residence.name} was founded, housing up to ${HERRI_HOUSEHOLD_CAP} rural households and unifying ${unified.length} etxe${unified.length === 1 ? "" : "ak"} within ${HERRI_RADIUS_KM} km.`
    );
  }

  if (project.type === "etxe") {
    const residence = {
      id: `etxe-${state.counters.residence++}`,
      name: `Etxe ${state.counters.residence - 1}`,
      coords: [...project.coords],
      foundedYear: state.date.year,
      opened: false,
      openedYear: null,
      headPersonIds: [],
      capacity: ETXE_CAPACITY,
      heraldry: null
    };
    state.residences.push(residence);
    messages.push(`${residence.name} was completed. Choose a working-age man and a wife family to open it.`);
  }

  if (project.type === "field") {
    const asset = {
      id: `a${state.counters.asset++}`,
      type: "field",
      name: `Field ${state.counters.asset - 1}`,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was cleared and is ready for the next sowing season.`);
  }

  if (project.type === "pasture") {
    const seq = state.counters.asset++;
    const baseName = project.zoneName ? toTitleLabel(project.zoneName) : `Pasture ${seq - 1}`;
    const name = uniqueAssetName(state, baseName, seq);
    const asset = {
      id: `a${seq}`,
      type: "pasture",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was enclosed and is ready for herders.`);
  }

  if (project.type === "forest") {
    const seq = state.counters.asset++;
    const baseName = project.zoneName ? toTitleLabel(project.zoneName) : `Woodland ${seq - 1}`;
    const name = uniqueAssetName(state, baseName, seq);
    const asset = {
      id: `a${seq}`,
      type: "forest",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was established and is ready for foresters.`);
  }

  if (project.type === "mine") {
    const seq = state.counters.asset++;
    const shortDeposit = project.depositName
      ? project.depositName.replace(/\s+mining district$/i, "")
      : null;
    const baseName = shortDeposit ? `${shortDeposit} Mine` : `Mine ${seq - 1}`;
    const name = uniqueAssetName(state, baseName, seq);
    const asset = {
      id: `a${seq}`,
      type: "mine",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was established and is ready for miners.`);
  }

  if (project.type === "ironMine") {
    const seq = state.counters.asset++;
    const shortDeposit = project.depositName
      ? project.depositName.replace(/\s+mining district$/i, "")
      : null;
    const baseName = shortDeposit ? `${shortDeposit} Iron Mine` : `Iron Mine ${seq - 1}`;
    const name = uniqueAssetName(state, baseName, seq);
    const asset = {
      id: `a${seq}`,
      type: "ironMine",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was established and is ready to extract iron ore.`);
  }

  if (project.type === "smithy") {
    const seq = state.counters.asset++;
    const name = uniqueAssetName(state, `Burdinola ${seq - 1}`, seq);
    const asset = {
      id: `a${seq}`,
      type: "smithy",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} smithy was built and is ready for a Smith.`);
  }

  if (project.type === "port") {
    const asset = {
      id: `a${state.counters.asset++}`,
      type: "port",
      name: `${project.portSiteName ?? "Open-sea"} Port`,
      coords: [...project.coords],
      residenceId: project.residenceId,
      portSiteId: project.portSiteId ?? null,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was completed. Trade with other port families now has zero transport food cost.`);
  }

  if (project.type === "monument") {
    const asset = {
      id: `a${state.counters.asset++}`,
      type: "monument",
      name: project.monumentSiteName ?? project.name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      monumentSiteId: project.monumentSiteId ?? null,
      century: project.century ?? null,
      burstRenown: project.burstRenown ?? 14,
      annualRenown: project.annualRenown ?? 3,
      state: {}
    };
    state.assets.push(asset);
    awardMonumentCompletionRenown(state, asset, messages);
  }

  if (project.type === "fishery") {
    const seq = state.counters.asset++;
    const baseName = project.zoneName ? toTitleLabel(project.zoneName) : `Fishery ${seq - 1}`;
    const name = uniqueAssetName(state, baseName, seq);
    const asset = {
      id: `a${seq}`,
      type: "fishery",
      name,
      coords: [...project.coords],
      residenceId: project.residenceId,
      state: {}
    };
    state.assets.push(asset);
    messages.push(`${asset.name} was established and is ready for fishers.`);
  }

  if (project.type === "road") {
    state.roads ??= [];
    state.counters.road ??= state.roads.length + 1;
    const fromCoords = project.fromCoords ?? state.residences[0]?.coords ?? project.coords;
    state.roads.push({
      id: `road-${state.counters.road++}`,
      from: [...fromCoords],
      to: [...project.coords],
      lengthKm: Number(haversineKm(fromCoords, project.coords).toFixed(2))
    });
    messages.push("Road segment completed, expanding build reach.");
  }

  for (let i = startMsgCount; i < messages.length; i += 1) {
    recordChronicleEvent(state, {
      category: "build",
      personIds: builderIds,
      text: messages[i]
    });
  }

  state.projects = state.projects.filter((entry) => entry.id !== project.id);
}

function resolveConsumption(state, messages) {
  const population = getPopulation(state);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  state.foodSecurity ??= { shortageSeasonsThisYear: 0, shortageFoodThisYear: 0 };

  const sacrificed = [];
  let totalFoodGained = 0;
  while (state.stores.food < requiredFood) {
    const slaughtered = slaughterOneForEmergency(state);
    if (!slaughtered) break;
    state.stores.food += slaughtered.food;
    sacrificed.push(slaughtered);
    totalFoodGained += slaughtered.food;
  }

  if (sacrificed.length > 0) {
    const emergencyText =
      sacrificed.length === 1
        ? `Emergency slaughter to prevent hunger: 1 ${sacrificed[0].stage} sheep (+${totalFoodGained} food).`
        : `Emergency slaughter to prevent hunger: ${sacrificed.length} sheep (+${totalFoodGained} food).`;
    messages.push(emergencyText);
    recordChronicleEvent(state, {
      category: "livestock",
      text: emergencyText
    });
  }

  if (state.stores.food >= requiredFood) {
    state.stores.food -= requiredFood;
    messages.push(`Household consumption: -${requiredFood} food for ${population} people.`);
  } else {
    const shortage = requiredFood - state.stores.food;
    state.stores.food = 0;
    state.foodSecurity.shortageSeasonsThisYear += 1;
    state.foodSecurity.shortageFoodThisYear += shortage;
    const seasons = state.foodSecurity.shortageSeasonsThisYear;
    const shortageText = `Food shortage: ${shortage} food missing this season. Hunger has affected ${seasons} season${seasons === 1 ? "" : "s"} this year; mortality risk is higher and births are less likely at year end.`;
    messages.push(shortageText);
    recordChronicleEvent(state, {
      category: "shortage",
      text: shortageText
    });
  }
}

function hasActiveParentCouple(state, residence, livingPeople = getLivingPeople(state)) {
  if (!residence?.opened) return false;
  const livingById = new Map(livingPeople.map((person) => [person.id, person]));
  const heads = (residence.headPersonIds ?? [])
    .map((personId) => livingById.get(personId))
    .filter((person) => person && person.residenceId === residence.id);
  const hasFather = heads.some((person) => person.sex === "M");
  const hasMother = heads.some(
    (person) =>
      person.sex === "F" &&
      person.age >= MOTHER_MIN_BIRTH_AGE &&
      person.age <= MOTHER_MAX_BIRTH_AGE
  );
  return hasFather && hasMother;
}

export const BASELINE_MALE_BIRTH_PROB = 0.5;
export const MAX_MALE_BIRTH_PROB = 0.68;
export const UNEMPLOYED_RELOCATION_SEASONS = 4;

function updateUnemploymentCounters(state, workedIds) {
  for (const person of state.people ?? []) {
    if (!person.alive || !canWork(person)) {
      person.unemployedSeasons = 0;
      continue;
    }
    if (workedIds.has(person.id)) {
      person.unemployedSeasons = 0;
    } else {
      person.unemployedSeasons = Math.max(0, Math.trunc(person.unemployedSeasons ?? 0)) + 1;
    }
  }
}

export function isEtxeAtRiskForUnemployment(state, residence, hadShortage = false) {
  if (!residence || residence.opened === false) return false;
  if (hadShortage) return true;
  const warning = getEtxeWarningState(state, residence);
  return Boolean(warning?.missingHeads || warning?.missingSuccessor);
}

export function resolveAtRiskUnemploymentRelocations(state, messages = [], options = {}) {
  if (!state || !Array.isArray(state.residences) || state.residences.length < 2) return [];
  const hadShortage = Boolean(
    options.hadShortage || (state.foodSecurity?.shortageSeasonsThisYear ?? 0) > 0
  );
  const residenceById = new Map(state.residences.map((entry) => [entry.id, entry]));

  const candidates = getLivingPeople(state)
    .filter((person) => {
      if (!canWork(person)) return false;
      if ((person.unemployedSeasons ?? 0) < UNEMPLOYED_RELOCATION_SEASONS) return false;
      const origin = residenceById.get(person.residenceId);
      if (!origin || origin.opened === false) return false;
      if (
        person.headOfResidenceId === origin.id ||
        person.headOfHouseholdId ||
        (origin.headPersonIds ?? []).includes(person.id)
      ) {
        return false;
      }
      return isEtxeAtRiskForUnemployment(state, origin, hadShortage);
    })
    .sort(
      (a, b) =>
        (b.unemployedSeasons ?? 0) - (a.unemployedSeasons ?? 0) ||
        a.age - b.age ||
        String(a.id).localeCompare(String(b.id))
    );

  const moved = [];
  for (const person of candidates) {
    const origin = residenceById.get(person.residenceId);
    if (!origin) continue;
    const destCandidates = state.residences
      .filter((dest) => dest.opened !== false && dest.id !== origin.id)
      .map((dest) => {
        const freePlaces = Math.max(
          0,
          getResidenceCapacity(dest) - getResidencePopulation(state, dest.id)
        );
        if (freePlaces < 1) return null;
        const demand = getLocalOccupationDemand(state, dest.id, {
          allowBuilder: true,
          excludePersonId: person.id
        });
        const openJobs = demand
          .filter((entry) => entry.free > 0 && entry.demand > 0)
          .map((entry) => ({
            ...entry,
            relativeOpenings: entry.openRatio ?? entry.free / entry.demand,
            priorityIndex: OCCUPATION_AUTO_PRIORITY.indexOf(entry.occupation)
          }))
          .sort(
            (a, b) =>
              b.relativeOpenings - a.relativeOpenings ||
              (a.priorityIndex === -1 ? 99 : a.priorityIndex) -
                (b.priorityIndex === -1 ? 99 : b.priorityIndex) ||
              b.free - a.free ||
              String(a.occupation).localeCompare(String(b.occupation))
          );
        if (openJobs.length === 0) return null;
        return {
          residence: dest,
          topJob: openJobs[0],
          freePlaces,
          distanceKm: haversineKm(origin.coords, dest.coords)
        };
      })
      .filter(Boolean)
      .sort(
        (a, b) =>
          b.topJob.relativeOpenings - a.topJob.relativeOpenings ||
          b.topJob.free - a.topJob.free ||
          a.distanceKm - b.distanceKm ||
          String(a.residence.id).localeCompare(String(b.residence.id))
      );

    if (destCandidates.length === 0) continue;
    const chosen = destCandidates[0];
    const fromName = origin.name;
    person.residenceId = chosen.residence.id;
    person.occupation = chosen.topJob.occupation;
    if (chosen.topJob.occupation !== "Builder") {
      person.lastNonBuilderOccupation = chosen.topJob.occupation;
    }
    person.unemployedSeasons = 0;
    recordOccupationSpell(state, person, person.occupation);

    const text = `${person.givenName} ${person.surname} left at-risk ${fromName} after 1 year without work, moving to ${chosen.residence.name} as ${person.occupation}.`;
    messages.push(text);
    recordChronicleEvent(state, {
      category: "move",
      personIds: [person.id],
      residenceId: chosen.residence.id,
      text
    });
    moved.push({
      personId: person.id,
      fromResidenceId: origin.id,
      toResidenceId: chosen.residence.id,
      occupation: person.occupation
    });
  }

  return moved;
}

function isEligibleMaleSuccessor(person, headIds) {
  return Boolean(
    person &&
    person.alive &&
    person.sex === "M" &&
    person.age >= WORK_AGE &&
    person.role !== "head" &&
    !person.headOfResidenceId &&
    !person.headOfHouseholdId &&
    !person.spouseId &&
    !headIds.has(person.id)
  );
}

export function computeMaleBirthProbability(state) {
  if (!state) return BASELINE_MALE_BIRTH_PROB;
  const living = getLivingPeople(state);
  const byId = new Map(living.map((person) => [person.id, person]));
  const residences = state.residences ?? [];
  const headIds = new Set(residences.flatMap((residence) => residence.headPersonIds ?? []));

  const eligibleFounders = living.filter((person) => isEligibleMaleSuccessor(person, headIds));
  const unopenedResidences = residences.filter((residence) => residence.opened === false);
  const openedResidences = residences.filter((residence) => residence.opened !== false);

  let urgentNeedCount = unopenedResidences.length;
  let longestHealthyWindowYears = 0;
  for (const residence of openedResidences) {
    const heads = (residence.headPersonIds ?? []).map((id) => byId.get(id)).filter(Boolean);
    const mother = heads.find(
      (person) =>
        person.sex === "F" &&
        person.age >= MOTHER_MIN_BIRTH_AGE &&
        person.age <= MOTHER_MAX_BIRTH_AGE
    );
    const father = heads.find((person) => person.sex === "M");
    if (!mother || !father) {
      urgentNeedCount += 1;
      continue;
    }
    const yearsUntilTransition = Math.max(0, 48 - Math.max(mother.age, father.age));
    longestHealthyWindowYears = Math.max(longestHealthyWindowYears, yearsUntilTransition);
    if (yearsUntilTransition <= 8) {
      urgentNeedCount += 1;
    }
  }

  const youngBoys = living.filter(
    (person) =>
      person.sex === "M" &&
      person.age < WORK_AGE &&
      person.role !== "head" &&
      !person.headOfResidenceId &&
      !person.spouseId &&
      !headIds.has(person.id)
  );
  const horizonYears = Math.max(8, longestHealthyWindowYears);
  const timelyBoys = youngBoys.filter((boy) => WORK_AGE - boy.age <= horizonYears);

  const requiredSupply = Math.max(1, urgentNeedCount);
  const totalTimelySupply = eligibleFounders.length + timelyBoys.length;

  if (
    eligibleFounders.length >= requiredSupply &&
    totalTimelySupply >= Math.max(1, Math.ceil(openedResidences.length * 0.5))
  ) {
    return BASELINE_MALE_BIRTH_PROB;
  }
  if (totalTimelySupply >= requiredSupply && urgentNeedCount === 0) {
    return BASELINE_MALE_BIRTH_PROB;
  }

  if (eligibleFounders.length === 0 && timelyBoys.length === 0) {
    return MAX_MALE_BIRTH_PROB;
  }

  const deficit = Math.max(0, requiredSupply - totalTimelySupply);
  const founderShortageBonus = eligibleFounders.length === 0 ? 0.08 : 0;
  const nudge = Math.min(0.18, founderShortageBonus + deficit * 0.05);
  return Number(Math.min(MAX_MALE_BIRTH_PROB, BASELINE_MALE_BIRTH_PROB + nudge).toFixed(4));
}

function resolveAnnualDemography(state, messages) {
  const livingBefore = getLivingPeople(state);
  const previouslyActiveResidenceIds = new Set(
    (state.residences ?? [])
      .filter((residence) => hasActiveParentCouple(state, residence, livingBefore))
      .map((residence) => residence.id)
  );
  const shortageSeasons = state.foodSecurity?.shortageSeasonsThisYear ?? 0;

  if (shortageSeasons > 0) {
    const hungerText = `Year-end hunger: ${shortageSeasons} shortage season${shortageSeasons === 1 ? "" : "s"} increased mortality risk and reduced the household birth chance.`;
    messages.push(hungerText);
    recordChronicleEvent(state, {
      category: "shortage",
      text: hungerText
    });
  }

  livingBefore.forEach((person) => {
    person.age += 1;
    if (person.age === WORK_AGE && person.occupation === "Unassigned") {
      person.occupation = "Auto";
      person.lastNonBuilderOccupation = "Auto";
      person.autoOccupation = previewAutoOccupations(state).get(person.id) ?? null;
      const text = `${person.givenName} reached working age and began Auto work.`;
      messages.push(text);
      recordOccupationSpell(state, person, "Auto");
      recordChronicleEvent(state, {
        category: "occupation",
        personIds: [person.id],
        text: `${person.givenName} ${person.surname} reached working age and began Auto work.`
      });
    }
  });

  for (const person of [...getLivingPeople(state)]) {
    const deathChance = annualDeathChance(person.age, shortageSeasons);
    if (random(state) < deathChance) {
      person.alive = false;
      person.diedYear = state.date.year;
      person.diedSeasonIndex = state.date.seasonIndex;
      person.ageAtDeath = person.age;
      person.diedResidenceId = person.residenceId ?? null;
      closeOccupationSpell(state, person.id);
      messages.push(`${person.givenName} died at age ${person.age}.`);
      recordChronicleEvent(state, {
        category: "death",
        personIds: [person.id],
        text: `${person.givenName} ${person.surname} died at age ${person.age}.`
      });
    }
  }

  const livingNow = getLivingPeople(state);
  const livingBeforeById = new Map(livingBefore.map((person) => [person.id, person]));
  const previouslyActiveHouseholdIds = new Set();
  for (const res of state.residences ?? []) {
    if (!res?.opened) continue;
    const t = getResidenceTier(res);
    if (t !== "herri" && t !== "hiri") continue;
    for (const hh of res.households ?? []) {
      const heads = (hh.headPersonIds ?? [])
        .map((id) => livingBeforeById.get(id))
        .filter((p) => p && p.residenceId === res.id);
      const hasF = heads.some((p) => p.sex === "M");
      const hasM = heads.some(
        (p) => p.sex === "F" && p.age >= MOTHER_MIN_BIRTH_AGE && p.age <= MOTHER_MAX_BIRTH_AGE
      );
      if (hasF && hasM) previouslyActiveHouseholdIds.add(hh.id);
    }
  }

  for (const residence of state.residences.filter((entry) => entry.opened)) {
    const tier = getResidenceTier(residence);
    if (tier === "herri" || tier === "hiri") {
      ensureSettlementHouseholds(state, residence);
      for (const hh of residence.households ?? []) {
        const heads = (hh.headPersonIds ?? [])
          .map((personId) => livingNow.find((person) => person.id === personId))
          .filter((p) => p && p.residenceId === residence.id);
        const headMother = heads.find(
          (person) =>
            person.sex === "F" &&
            person.age >= MOTHER_MIN_BIRTH_AGE &&
            person.age <= MOTHER_MAX_BIRTH_AGE
        );
        const headFather = heads.find((person) => person.sex === "M");
        const activeNow = Boolean(headMother && headFather);
        if (previouslyActiveHouseholdIds.has(hh.id) && !activeNow) {
          messages.push(
            `${hh.name} in ${residence.name} needs an heir — arrange succession to continue the household.`
          );
          recordChronicleEvent(state, {
            category: "household",
            residenceId: residence.id,
            personIds: hh.headPersonIds ?? [],
            text: `${hh.name} in ${residence.name} no longer has an active father and mother and needs an heir.`
          });
        }
        if (!activeNow) continue;
        if (!hasResidenceCapacity(state, residence.id)) continue;
        if (random(state) >= annualBirthChance(shortageSeasons)) continue;

        const femaleProb = 1 - computeMaleBirthProbability(state);
        const sex = random(state) < femaleProb ? "F" : "M";
        const givenName = pickNewbornGivenName(sex, state, random(state));
        const childSurnames = buildChildSurnames(headFather, headMother);
        const primarySurname = childSurnames[0] ?? headFather.surname;
        const baby = {
          id: `p${state.counters.person++}`,
          givenName,
          surname: primarySurname,
          surnames: childSurnames,
          sex,
          age: 0,
          bornYear: state.date.year,
          role: "child",
          occupation: "Unassigned",
          alive: true,
          residenceId: residence.id,
          householdId: hh.id,
          parentIds: [headFather.id, headMother.id]
        };
        state.people.push(baby);
        livingNow.push(baby);
        recordOccupationSpell(state, baby, "Child");
        messages.push(`${givenName} was born in ${hh.name} (${residence.name}).`);
        recordChronicleEvent(state, {
          category: "birth",
          residenceId: residence.id,
          personIds: [baby.id, headFather.id, headMother.id],
          text: `${givenName} ${baby.surname} was born in ${hh.name} (${residence.name}).`
        });
      }
      continue;
    }

    if (previouslyActiveResidenceIds.has(residence.id) && !hasActiveParentCouple(state, residence, livingNow)) {
      messages.push(
        `${residence.name} needs an heir — arrange inheritance to continue the household.`
      );
      recordChronicleEvent(state, {
        category: "household",
        personIds: residence.headPersonIds ?? [],
        text: `${residence.name} no longer has an active father and mother and needs an heir.`
      });
    }

    const heads = (residence.headPersonIds ?? [])
      .map((personId) => livingNow.find((person) => person.id === personId))
      .filter(Boolean);

    const headMother = heads.find(
      (person) =>
        person.sex === "F" &&
        person.age >= MOTHER_MIN_BIRTH_AGE &&
        person.age <= MOTHER_MAX_BIRTH_AGE
    );
    const headFather = heads.find((person) => person.sex === "M");

    if (!headMother || !headFather) continue;
    if (headMother.residenceId !== residence.id || headFather.residenceId !== residence.id) continue;
    if (!hasResidenceCapacity(state, residence.id)) continue;
    if (random(state) >= annualBirthChance(shortageSeasons)) continue;

    const femaleProb = 1 - computeMaleBirthProbability(state);
    const sex = random(state) < femaleProb ? "F" : "M";
    const givenName = pickNewbornGivenName(sex, state, random(state));
    const childSurnames = buildChildSurnames(headFather, headMother);
    const primarySurname = childSurnames[0] ?? headFather.surname;
    const baby = {
      id: `p${state.counters.person++}`,
      givenName,
      surname: primarySurname,
      surnames: childSurnames,
      sex,
      age: 0,
      bornYear: state.date.year,
      role: "child",
      occupation: "Unassigned",
      alive: true,
      residenceId: residence.id,
      parentIds: [headFather.id, headMother.id]
    };
    state.people.push(baby);
    recordOccupationSpell(state, baby, "Child");
    messages.push(`${givenName} was born in ${residence.name}.`);
    recordChronicleEvent(state, {
      category: "birth",
      personIds: [baby.id, headFather.id, headMother.id],
      text: `${givenName} ${baby.surname} was born in ${residence.name}.`
    });
  }

  if (state.foodSecurity) {
    state.foodSecurity.shortageSeasonsThisYear = 0;
    state.foodSecurity.shortageFoodThisYear = 0;
  }
}

export function annualBirthChance(shortageSeasons = 0) {
  return Math.max(0, Number((0.32 - 0.08 * Math.max(0, shortageSeasons)).toFixed(4)));
}

export function annualDeathChance(age, shortageSeasons = 0) {
  let baseChance;
  if (age < 1) baseChance = 0.05;
  else if (age < 12) baseChance = 0.015;
  else if (age < 45) baseChance = 0.006;
  else if (age < 60) baseChance = 0.02;
  else if (age < 70) baseChance = 0.05;
  else baseChance = 0.1;

  const shortageCount = Math.max(0, shortageSeasons);
  let hungerPerSeason = 0.006;
  if (age < 5 || age >= 60) hungerPerSeason = 0.02;
  else if (age < 12 || age >= 45) hungerPerSeason = 0.012;

  return Math.min(0.95, baseChance + hungerPerSeason * shortageCount);
}

function random(state) {
  state.rngState = (1664525 * state.rngState + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function formatMissingResources(state, cost) {
  const missing = Object.entries(cost)
    .filter(([resource, amount]) => (state.stores[resource] ?? 0) < amount)
    .map(([resource, amount]) => `${amount - (state.stores[resource] ?? 0)} ${resource}`);
  return `Missing ${missing.join(" and ")}.`;
}

export function findNearestResidence(state, coords) {
  let best = null;

  for (const residence of state.residences) {
    const distanceKm = haversineKm(coords, residence.coords);
    if (!best || distanceKm < best.distanceKm) {
      best = { residence, distanceKm };
    }
  }

  return best;
}

export function haversineKm(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(h));
}
