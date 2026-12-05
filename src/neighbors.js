import { evaluateAllMineralDeposits, evaluateAllPortSites, evaluateBuildSite } from "./geography.js";
import {
  establishEtxeWithMarriage,
  getBridePaymentQuote,
  getEligibleEtxeFounders,
  getEligibleEtxeHeirs,
  getMarriagePaymentResources,
  inheritEtxeWithMarriage,
  isEtxeInheritable
} from "./households.js";
import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  advanceSeason,
  canAfford,
  canWork,
  createGame,
  getLivingPeople,
  getPopulation,
  getResidenceCapacity,
  getResidencePopulation,
  haversineKm,
  previewAutoOccupations,
  setOccupation,
  startProject
} from "./simulation.js";

const CANDIDATE_RINGS_KM = [0.45, 0.85, 1.2];
const CANDIDATE_BEARINGS = 8;
const MIN_SITE_SPACING_KM = 0.22;

function nextAiRandom(neighborState) {
  neighborState.aiRngState = (1664525 * (neighborState.aiRngState >>> 0) + 1013904223) >>> 0;
  return neighborState.aiRngState / 4294967296;
}

export function createNeighborStates(playerScenario, allScenarios = []) {
  const playerId = playerScenario?.id ?? null;
  return (allScenarios ?? [])
    .filter((scenario) => scenario && scenario.id !== playerId)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((scenario) => {
      const neighbor = createGame(scenario, { includeNeighbors: false });
      neighbor.aiRngState = ((scenario.seed ^ 0x9e3779b9) >>> 0);
      neighbor.aiStats = { projectsStarted: 0, etxeakOpened: 0 };
      return neighbor;
    });
}

export function getPartnerFamily(state, scenarioId, scenarios = []) {
  const staticScenario = (scenarios ?? []).find((entry) => entry.id === scenarioId) ?? null;
  const neighbor = Array.isArray(state?.neighbors)
    ? state.neighbors.find((entry) => entry.scenarioId === scenarioId)
    : null;
  if (!neighbor) return staticScenario;

  return {
    ...(staticScenario ?? {}),
    id: neighbor.scenarioId,
    familyName: neighbor.familyName,
    placeName: neighbor.placeName,
    center: neighbor.residences?.[0]?.coords
      ? [...neighbor.residences[0].coords]
      : staticScenario?.center,
    residences: neighbor.residences ?? [],
    assets: neighbor.assets ?? [],
    people: neighbor.people ?? [],
    projects: neighbor.projects ?? [],
    stores: neighbor.stores,
    marriageNames: staticScenario?.marriageNames
  };
}

export function decideNeighborSeason(neighborState, allScenarios = []) {
  if (!neighborState) return;
  neighborState.aiRngState ??= ((neighborState.rngState ^ 0x9e3779b9) >>> 0);
  neighborState.aiStats ??= { projectsStarted: 0, etxeakOpened: 0 };

  tryInheritNeighborEtxe(neighborState, allScenarios);
  tryOpenCompletedEtxe(neighborState, allScenarios);
  syncNeighborWorkers(neighborState);
  tryStartModestProject(neighborState);
}

export function advanceNeighborsSeason(state, allScenarios = []) {
  if (!Array.isArray(state?.neighbors)) return;
  const ordered = [...state.neighbors].sort((a, b) => a.scenarioId.localeCompare(b.scenarioId));
  for (const neighbor of ordered) {
    decideNeighborSeason(neighbor, allScenarios);
    advanceSeason(neighbor, { advanceNeighbors: false });
  }
}

function tryInheritNeighborEtxe(neighborState, allScenarios) {
  const inheritable = neighborState.residences.find((residence) =>
    isEtxeInheritable(neighborState, residence)
  );
  if (!inheritable) return false;

  const heirs = getEligibleEtxeHeirs(neighborState, inheritable.id);
  if (heirs.length === 0) return false;

  const partners = (allScenarios ?? [])
    .filter((scenario) => scenario && scenario.id !== neighborState.scenarioId)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (partners.length === 0) return false;

  const heir = heirs[0];
  const partnerIndex = Math.floor(nextAiRandom(neighborState) * partners.length);
  const partner = partners[partnerIndex];

  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  const preferredOrder = ["stone", "wood", "food", "livestock"].filter((res) =>
    getMarriagePaymentResources().includes(res)
  );

  for (const resource of preferredOrder) {
    const quote = getBridePaymentQuote(neighborState, partner.id, resource);
    if (!quote.ok || !quote.affordable) continue;
    if (resource === "food" && neighborState.stores.food - quote.amount < requiredFood * 2 + 2) continue;
    if (resource === "livestock" && neighborState.stores.livestock - quote.amount < 3) continue;

    const result = inheritEtxeWithMarriage(
      neighborState,
      inheritable.id,
      heir.id,
      partner,
      resource
    );
    if (result.ok) {
      return true;
    }
  }
  return false;
}

function tryOpenCompletedEtxe(neighborState, allScenarios) {
  const unopened = neighborState.residences.find((residence) => !residence.opened);
  if (!unopened) return false;

  const founders = getEligibleEtxeFounders(neighborState);
  if (founders.length === 0) return false;

  const partners = (allScenarios ?? [])
    .filter((scenario) => scenario && scenario.id !== neighborState.scenarioId)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (partners.length === 0) return false;

  const founder = founders[0];
  const partnerIndex = Math.floor(nextAiRandom(neighborState) * partners.length);
  const partner = partners[partnerIndex];

  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  const preferredOrder = ["stone", "wood", "food", "livestock"].filter((res) =>
    getMarriagePaymentResources().includes(res)
  );

  for (const resource of preferredOrder) {
    const quote = getBridePaymentQuote(neighborState, partner.id, resource);
    if (!quote.ok || !quote.affordable) continue;
    if (resource === "food" && neighborState.stores.food - quote.amount < requiredFood * 2 + 2) continue;
    if (resource === "livestock" && neighborState.stores.livestock - quote.amount < 3) continue;

    const result = establishEtxeWithMarriage(
      neighborState,
      unopened.id,
      founder.id,
      partner,
      resource
    );
    if (result.ok) {
      neighborState.aiStats.etxeakOpened += 1;
      return true;
    }
  }
  return false;
}

function syncNeighborWorkers(neighborState) {
  const living = getLivingPeople(neighborState);
  for (const person of living) {
    if (canWork(person) && person.occupation === "Unassigned") {
      person.occupation = "Auto";
      person.lastNonBuilderOccupation = "Auto";
    }
  }

  if (neighborState.projects.length === 0) return;

  const autoPreview = previewAutoOccupations(neighborState);
  for (const project of neighborState.projects) {
    const hasNearbyBuilder = living.some((person) => {
      if (!canWork(person)) return false;
      const effectiveRole =
        person.occupation === "Auto" ? autoPreview.get(person.id) : person.occupation;
      if (effectiveRole !== "Builder") return false;
      const residence = neighborState.residences.find((r) => r.id === person.residenceId);
      return residence && haversineKm(residence.coords, project.coords) <= ETXE_WORK_RADIUS_KM;
    });
    if (hasNearbyBuilder) continue;

    const candidate = pickBuilderCandidate(neighborState, project.coords);
    if (candidate) {
      setOccupation(neighborState, candidate.id, "Builder");
    }
  }
}

function pickBuilderCandidate(neighborState, targetCoords) {
  const workers = getLivingPeople(neighborState)
    .filter((person) => {
      if (!canWork(person) || person.occupation === "Builder") return false;
      const residence = neighborState.residences.find((r) => r.id === person.residenceId);
      return residence && haversineKm(residence.coords, targetCoords) <= ETXE_WORK_RADIUS_KM;
    })
    .sort((a, b) => {
      // Prefer spare non-farmer workers first, then younger workers
      const aFarmer = a.occupation === "Farmer" ? 1 : 0;
      const bFarmer = b.occupation === "Farmer" ? 1 : 0;
      return aFarmer - bFarmer || a.age - b.age || a.id.localeCompare(b.id);
    });
  return workers[0] ?? null;
}

function tryStartModestProject(neighborState) {
  if (neighborState.projects.length > 0) return false;

  const workers = getLivingPeople(neighborState).filter((person) => canWork(person));
  if (workers.length < 3) return false;

  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  if ((neighborState.stores.food ?? 0) < requiredFood * 3 + 4) return false;

  const fieldsCount = neighborState.assets.filter((asset) => asset.type === "field").length;
  const openedEtxeak = neighborState.residences.filter((residence) => residence.opened);
  const hasNearFullEtxe = openedEtxeak.some(
    (residence) => getResidencePopulation(neighborState, residence.id) >= getResidenceCapacity(residence) - 1
  );
  const eligibleFounders = getEligibleEtxeFounders(neighborState);

  const candidates = [];
  if (
    (fieldsCount === 0 || population >= fieldsCount * 3 + 2 || (neighborState.stores.food ?? 0) < requiredFood * 6) &&
    canAfford(neighborState, BUILD_TYPES.field.cost)
  ) {
    candidates.push("field");
  }
  if (
    (hasNearFullEtxe || population >= openedEtxeak.length * 6 || (eligibleFounders.length > 0 && neighborState.residences.length === 1)) &&
    canAfford(neighborState, BUILD_TYPES.etxe.cost)
  ) {
    candidates.push("etxe");
  }
  if (canAfford(neighborState, BUILD_TYPES.port.cost)) {
    candidates.push("port");
  }
  if (canAfford(neighborState, BUILD_TYPES.mine.cost)) {
    candidates.push("mine");
  }

  for (const type of candidates) {
    const coords = findCandidateCoords(neighborState, type);
    if (!coords) continue;
    const result = startProject(neighborState, type, coords);
    if (result.ok) {
      neighborState.aiStats.projectsStarted += 1;
      syncNeighborWorkers(neighborState);
      return true;
    }
  }
  return false;
}

function findCandidateCoords(neighborState, type) {
  if (type === "port") {
    const eligiblePort = evaluateAllPortSites(neighborState, ETXE_WORK_RADIUS_KM).find(
      (entry) => entry.eligible
    );
    return eligiblePort ? [...eligiblePort.site.center] : null;
  }

  if (type === "mine") {
    const existingMines = neighborState.assets.filter((asset) => asset.type === "mine");
    const eligibleDeposit = evaluateAllMineralDeposits(neighborState, ETXE_WORK_RADIUS_KM).find(
      (entry) =>
        entry.eligible &&
        !existingMines.some((mine) => haversineKm(mine.coords, entry.deposit.center) <= entry.deposit.radiusKm)
    );
    return eligibleDeposit ? [...eligibleDeposit.deposit.center] : null;
  }

  const bearingOffset = Math.floor(nextAiRandom(neighborState) * CANDIDATE_BEARINGS);
  const residences = neighborState.residences.filter((residence) => residence.opened);

  for (const residence of residences) {
    const latCos = Math.max(0.2, Math.cos((residence.coords[0] * Math.PI) / 180));
    for (const distanceKm of CANDIDATE_RINGS_KM) {
      for (let step = 0; step < CANDIDATE_BEARINGS; step += 1) {
        const bearingIdx = (step + bearingOffset) % CANDIDATE_BEARINGS;
        const angleRad = (bearingIdx * 2 * Math.PI) / CANDIDATE_BEARINGS;
        const dLat = (distanceKm * Math.cos(angleRad)) / 110.574;
        const dLon = (distanceKm * Math.sin(angleRad)) / (111.32 * latCos);
        const coords = [
          Number((residence.coords[0] + dLat).toFixed(5)),
          Number((residence.coords[1] + dLon).toFixed(5))
        ];

        if (isTooCloseToExisting(neighborState, coords)) continue;
        if (evaluateBuildSite(type, coords, neighborState.date.year).valid) {
          return coords;
        }
      }
    }
  }
  return null;
}

function isTooCloseToExisting(neighborState, coords) {
  const occupied = [
    ...(neighborState.residences ?? []).map((r) => r.coords),
    ...(neighborState.assets ?? []).map((a) => a.coords),
    ...(neighborState.projects ?? []).map((p) => p.coords)
  ];
  return occupied.some((point) => haversineKm(point, coords) < MIN_SITE_SPACING_KM);
}
