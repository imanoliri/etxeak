import { CAMPAIGN_BOUNDS, getGeographyAt, haversineKm } from "./geography.js";
import { ensureLivestockState, receiveLivestock } from "./livestock.js";
import { recordChronicleEvent } from "./chronicles.js";

export const DEFAULT_FIND_WORK_RADIUS_KM = 1.5;

export const FIND_TYPES = Object.freeze({
  "fish-shoal": {
    type: "fish-shoal",
    label: "Fish shoal",
    resource: "food",
    amount: 12,
    icon: "🐟",
    description: "A rich seasonal shoal along wet river flats ready to haul in."
  },
  "fallen-timber": {
    type: "fallen-timber",
    label: "Fallen timber",
    resource: "wood",
    amount: 8,
    icon: "🌲",
    description: "Wind-felled oak and beech trunks waiting to be dragged home."
  },
  "stone-pocket": {
    type: "stone-pocket",
    label: "Stone pocket",
    resource: "stone",
    amount: 6,
    icon: "⛰️",
    description: "Loose dressed-grade hillside stones rather than a permanent quarry."
  },
  "wild-herd": {
    type: "wild-herd",
    label: "Wild herd",
    resource: "livestock",
    amount: 3,
    icon: "🐎",
    description: "Wild hill horses and pigs that can join the family flock."
  }
});

const FIND_TYPE_ORDER = ["fish-shoal", "fallen-timber", "stone-pocket", "wild-herd"];
export const FINDS_PER_TYPE = 7;

function nextFindRand(rngHolder) {
  rngHolder.seed = (Math.imul(1664525, rngHolder.seed) + 1013904223) >>> 0;
  return rngHolder.seed / 4294967296;
}

export function scoreFindTerrain(type, land) {
  if (!land?.insideCampaign || land.terrain === "outside" || land.terrain === "water") {
    return 0;
  }

  switch (type) {
    case "fish-shoal":
      if (land.drainage === "wet") return 7;
      if (land.terrain === "valley" && (land.elevationM ?? 999) <= 95) return 4;
      if (land.terrain === "valley") return 1.5;
      if (land.terrain === "hillside" && (land.elevationM ?? 999) <= 180) return 0.35;
      return 0;

    case "fallen-timber":
      if (land.forestZone && land.soil === "woodland") return 7;
      if (land.soil === "woodland" || land.forestZone) return 5;
      if (land.terrain === "hillside") return 1.8;
      if (land.terrain === "valley") return 0.45;
      return 0;

    case "stone-pocket":
      if (land.terrain === "exposed-rock" || land.soil === "rocky" || land.mineralDeposit) return 7;
      if (land.terrain === "upland" || (land.slopePercent ?? 0) >= 18) return 4.5;
      if (land.terrain === "hillside") return 1.4;
      if (land.terrain === "valley") return 0.3;
      return 0;

    case "wild-herd":
      if (land.pastureZone && land.soil === "meadow") return 7;
      if (land.soil === "meadow" || land.pastureZone) return 5;
      if (land.terrain === "hillside" || land.terrain === "upland") return 2.2;
      if (land.terrain === "valley") return 0.45;
      return 0;

    default:
      return 0;
  }
}

function buildFindGridCandidates(rngHolder) {
  const candidates = [];
  const latMin = CAMPAIGN_BOUNDS.south + 0.04;
  const latSpan = CAMPAIGN_BOUNDS.north - 0.04 - latMin;
  const lonMin = CAMPAIGN_BOUNDS.west + 0.06;
  const lonSpan = CAMPAIGN_BOUNDS.east - 0.06 - lonMin;
  const rows = 12;
  const cols = 14;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const lat =
        Math.round((latMin + ((row + 0.2 + nextFindRand(rngHolder) * 0.6) / rows) * latSpan) * 10000) /
        10000;
      const lon =
        Math.round((lonMin + ((col + 0.2 + nextFindRand(rngHolder) * 0.6) / cols) * lonSpan) * 10000) /
        10000;
      const coords = [lat, lon];
      const land = getGeographyAt(coords, 1100);
      if (!land?.insideCampaign || land.terrain === "water" || land.terrain === "outside") {
        continue;
      }
      candidates.push({ coords, land });
    }
  }
  return candidates;
}

function pickWeightedCandidate(candidates, rngHolder) {
  const total = candidates.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) return null;
  let roll = nextFindRand(rngHolder) * total;
  for (const item of candidates) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return candidates[candidates.length - 1];
}

export function generateInitialFinds(scenario) {
  const rngHolder = {
    seed: ((Number(scenario?.seed) || 1) ^ 0x51f15e53) >>> 0 || 1
  };
  const grid = buildFindGridCandidates(rngHolder);
  const chosen = [];
  const homeCenter = Array.isArray(scenario?.center) ? scenario.center : null;
  const gridEntries = grid.map((candidate) => ({
    coords: candidate.coords,
    land: candidate.land,
    homeDist: homeCenter ? haversineKm(candidate.coords, homeCenter) : Infinity,
    minPeerDist: Infinity
  }));

  for (const type of FIND_TYPE_ORDER) {
    const spec = FIND_TYPES[type];
    const typed = [];
    for (const entry of gridEntries) {
      const weight = scoreFindTerrain(type, entry.land);
      if (weight > 0) {
        typed.push({ entry, weight });
      }
    }

    for (let slot = 0; slot < FINDS_PER_TYPE; slot += 1) {
      const collectPool = (minHomeKm, minPeerKm) => {
        const pool = [];
        for (const item of typed) {
          if (homeCenter && item.entry.homeDist < minHomeKm) continue;
          if (item.entry.minPeerDist < minPeerKm) continue;
          pool.push({ coords: item.entry.coords, land: item.entry.land, weight: item.weight });
        }
        return pool;
      };

      let pool = collectPool(1.9, 2.2);
      if (pool.length === 0) pool = collectPool(1.6, 1.4);
      if (pool.length === 0) pool = collectPool(0, 0.5);
      const picked = pickWeightedCandidate(pool, rngHolder);
      if (!picked) continue;

      chosen.push({
        id: `find-${chosen.length + 1}`,
        type: spec.type,
        label: spec.label,
        resource: spec.resource,
        amount: spec.amount,
        coords: [...picked.coords],
        terrain: picked.land.terrain,
        soil: picked.land.soil,
        zoneName: picked.land.zoneName ?? "Countryside",
        collected: false,
        collectedYear: null,
        collectedSeason: null
      });

      for (const entry of gridEntries) {
        const peerDist = haversineKm(entry.coords, picked.coords);
        if (peerDist < entry.minPeerDist) {
          entry.minPeerDist = peerDist;
        }
      }
    }
  }

  return chosen;
}

export function evaluateFindReach(state, find, maxDistanceKm = DEFAULT_FIND_WORK_RADIUS_KM) {
  const openedResidences = (state?.residences ?? []).filter((residence) => residence?.opened !== false);
  let nearestResidence = null;
  let nearestDistance = Infinity;

  for (const residence of openedResidences) {
    const distanceKm = haversineKm(find.coords, residence.coords);
    if (distanceKm < nearestDistance) {
      nearestDistance = distanceKm;
      nearestResidence = residence;
    }
  }

  const reachable = !find.collected && nearestResidence !== null && nearestDistance <= maxDistanceKm;
  const reason = find.collected
    ? `Already collected in ${find.collectedYear ?? state?.date?.year ?? 1100}.`
    : nearestResidence === null
      ? "No opened etxe is available to collect this find."
      : reachable
        ? `Within ${maxDistanceKm} km reach of ${nearestResidence.name} (${nearestDistance.toFixed(1)} km).`
        : `Out of reach: ${nearestDistance.toFixed(1)} km from ${nearestResidence.name} (requires ${maxDistanceKm} km).`;

  return {
    find,
    reachable,
    nearestResidence,
    distanceKm: Number.isFinite(nearestDistance) ? nearestDistance : null,
    reason
  };
}

export function evaluateResourceFinds(state, maxDistanceKm = DEFAULT_FIND_WORK_RADIUS_KM) {
  return (state?.finds ?? []).map((find) => evaluateFindReach(state, find, maxDistanceKm));
}

export function collectResourceFind(state, findId, maxDistanceKm = DEFAULT_FIND_WORK_RADIUS_KM) {
  if (!state || !Array.isArray(state.finds)) {
    return { ok: false, message: "No resource finds exist in this game." };
  }

  const find = state.finds.find((entry) => entry.id === findId);
  if (!find) {
    return { ok: false, message: "Selected resource find could not be found." };
  }
  if (find.collected) {
    return { ok: false, message: `${find.label} has already been collected.` };
  }

  const reach = evaluateFindReach(state, find, maxDistanceKm);
  if (!reach.reachable) {
    return { ok: false, message: reach.reason };
  }

  ensureLivestockState(state);
  find.collected = true;
  find.collectedYear = state.date.year;
  find.collectedSeason = state.date.seasonIndex;

  if (find.resource === "livestock") {
    receiveLivestock(state, find.amount);
  } else {
    state.stores[find.resource] = (state.stores[find.resource] ?? 0) + find.amount;
  }

  const message = `Collected ${find.label} near ${reach.nearestResidence.name}: +${find.amount} ${find.resource}.`;
  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: find.resource === "livestock" ? "livestock" : "household",
    residenceId: reach.nearestResidence.id,
    text: message
  });

  return {
    ok: true,
    find,
    nearestResidence: reach.nearestResidence,
    message
  };
}
