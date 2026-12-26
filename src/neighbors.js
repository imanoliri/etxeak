import { evaluateAllMineralDeposits, evaluateAllPortSites, evaluateBuildSite } from "./geography.js";
import {
  getScenarioProducedResources,
  getTradeDistanceKm,
  getTradeQuote,
  tradeWithFamily,
  TRADE_BATCH_MAX
} from "./commerce.js";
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
      neighbor.aiStats = { projectsStarted: 0, etxeakOpened: 0, tradesCompleted: 0 };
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
  neighborState.aiStats ??= { projectsStarted: 0, etxeakOpened: 0, tradesCompleted: 0 };
  neighborState.aiStats.tradesCompleted ??= 0;

  tryInheritNeighborEtxe(neighborState, allScenarios);
  tryOpenCompletedEtxe(neighborState, allScenarios);
  syncNeighborWorkers(neighborState);
  if (!tryStartModestProject(neighborState)) {
    tryNeighborTradeForNeededMaterial(neighborState, allScenarios);
    tryStartModestProject(neighborState);
  }
}

export function advanceNeighborsSeason(state, allScenarios = []) {
  if (!Array.isArray(state?.neighbors)) return;
  const ordered = [...state.neighbors].sort((a, b) => a.scenarioId.localeCompare(b.scenarioId));
  for (const neighbor of ordered) {
    decideNeighborSeason(neighbor, allScenarios);
    advanceSeason(neighbor, { advanceNeighbors: false, runClerks: false });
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

function getNeighborObjectivePriorities(neighborState) {
  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  const fieldsCount = neighborState.assets.filter((asset) => asset.type === "field").length;
  const forestsCount = neighborState.assets.filter((asset) => asset.type === "forest").length;
  const openedEtxeak = neighborState.residences.filter((residence) => residence.opened);
  const unopenedCount = neighborState.residences.filter((residence) => !residence.opened).length;
  const totalCapacity = openedEtxeak.reduce(
    (sum, residence) => sum + getResidenceCapacity(residence),
    0
  );
  const hasNearFullEtxe = openedEtxeak.some(
    (residence) =>
      getResidencePopulation(neighborState, residence.id) >= getResidenceCapacity(residence) - 1
  );
  const eligibleFounders = getEligibleEtxeFounders(neighborState);

  const objectives = [];
  if (
    fieldsCount === 0 ||
    population >= fieldsCount * 3 + 2 ||
    (neighborState.stores.food ?? 0) < requiredFood * 6
  ) {
    objectives.push("field");
  }
  if (forestsCount === 0 && (neighborState.stores.wood ?? 0) < 16) {
    objectives.push("forest");
  }
  if (
    unopenedCount === 0 &&
    (hasNearFullEtxe ||
      population >= Math.max(4, Math.ceil(totalCapacity * 0.65)) ||
      (eligibleFounders.length > 0 && population >= openedEtxeak.length * 4))
  ) {
    objectives.push("etxe");
  }
  objectives.push("port", "mine");
  return objectives;
}

function getSafeReserveForTrade(neighborState, resource, targetCost) {
  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  const reservedInCost = targetCost[resource] ?? 0;
  if (resource === "food") return Math.max(reservedInCost, requiredFood * 4 + 6);
  if (resource === "livestock") return Math.max(reservedInCost, 4);
  if (resource === "wood") return Math.max(reservedInCost, 2);
  if (resource === "stone") return reservedInCost;
  return reservedInCost;
}

function tryNeighborTradeForNeededMaterial(neighborState, allScenarios = []) {
  if (!neighborState || (neighborState.projects ?? []).length > 0) return false;
  const workers = getLivingPeople(neighborState).filter((person) => canWork(person));
  if (workers.length < 2) return false;

  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));

  const partners = (allScenarios ?? [])
    .filter((scenario) => scenario && scenario.id !== neighborState.scenarioId)
    .sort(
      (a, b) =>
        getTradeDistanceKm(neighborState, a) - getTradeDistanceKm(neighborState, b) ||
        a.id.localeCompare(b.id)
    );
  if (partners.length === 0) return false;

  // If food is below multi-season buffer, buy food legally using surplus non-food materials (buying food has 0 food transport cost)
  if ((neighborState.stores.food ?? 0) < requiredFood * 4 + 4) {
    const foodDeficit = Math.min(TRADE_BATCH_MAX, requiredFood * 4 + 4 - (neighborState.stores.food ?? 0));
    const foodPartners = partners.filter((p) => getScenarioProducedResources(p).includes("food"));
    for (const partner of foodPartners) {
      for (const giveResource of ["wood", "stone", "gold", "livestock"]) {
        const reserve = getSafeReserveForTrade(neighborState, giveResource, {});
        for (let amount = foodDeficit; amount >= 1; amount -= 1) {
          const quote = getTradeQuote(neighborState, partner, giveResource, "food", amount);
          if (!quote.ok) continue;
          if ((neighborState.stores?.[giveResource] ?? 0) - quote.giveAmount < reserve) continue;
          const traded = tradeWithFamily(neighborState, partner, giveResource, "food", amount);
          if (traded.ok) {
            neighborState.aiStats.tradesCompleted += 1;
            return true;
          }
        }
      }
    }
  }

  if (workers.length < 3) return false;
  if ((neighborState.stores.food ?? 0) < requiredFood * 3 + 4) return false;

  const objectives = getNeighborObjectivePriorities(neighborState);
  for (const type of objectives) {
    const cost = BUILD_TYPES[type]?.cost;
    if (!cost) continue;
    if (canAfford(neighborState, cost)) continue;
    if (!findCandidateCoords(neighborState, type)) continue;

    const missingEntries = Object.entries(cost)
      .map(([resource, need]) => ({
        resource,
        deficit: Math.max(0, need - (neighborState.stores?.[resource] ?? 0))
      }))
      .filter((entry) => entry.deficit > 0);
    if (missingEntries.length === 0) continue;

    const target = missingEntries[0];
    const desiredAmount = Math.min(TRADE_BATCH_MAX, target.deficit);
    const givePriority = ["wood", "stone", "gold", "food", "livestock"].filter(
      (resource) => resource !== target.resource && (cost[resource] ?? 0) <= (neighborState.stores?.[resource] ?? 0)
    );

    for (const partner of partners) {
      if (!getScenarioProducedResources(partner).includes(target.resource)) continue;
      for (const giveResource of givePriority) {
        const giveReserve = getSafeReserveForTrade(neighborState, giveResource, cost);
        const foodReserve = getSafeReserveForTrade(neighborState, "food", cost);
        for (let amount = desiredAmount; amount >= 1; amount -= 1) {
          const quote = getTradeQuote(
            neighborState,
            partner,
            giveResource,
            target.resource,
            amount
          );
          if (!quote.ok) continue;
          const giveRemaining = (neighborState.stores?.[giveResource] ?? 0) - quote.giveAmount;
          const foodAfter =
            (neighborState.stores?.food ?? 0) -
            quote.transportFoodCost -
            (giveResource === "food" ? quote.giveAmount : 0);
          if (giveRemaining < giveReserve || foodAfter < foodReserve) continue;

          const traded = tradeWithFamily(
            neighborState,
            partner,
            giveResource,
            target.resource,
            amount
          );
          if (traded.ok) {
            neighborState.aiStats.tradesCompleted += 1;
            return true;
          }
        }
      }
    }
  }
  return false;
}

function tryStartModestProject(neighborState) {
  if (neighborState.projects.length > 0) return false;

  const workers = getLivingPeople(neighborState).filter((person) => canWork(person));
  if (workers.length < 3) return false;

  const population = getPopulation(neighborState);
  const requiredFood = Math.max(1, Math.ceil(population * 0.65));
  const hasFoodBuffer = (neighborState.stores.food ?? 0) >= requiredFood * 3 + 4;

  const candidates = getNeighborObjectivePriorities(neighborState).filter((type) => {
    if (!canAfford(neighborState, BUILD_TYPES[type]?.cost ?? {})) return false;
    // Always allow clearing a field if food is tight; gate expansion projects behind safe food reserves
    if (type === "field") return true;
    return hasFoodBuffer;
  });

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
