// Pure-domain settlement hierarchy: Etxe -> Herri (#14) -> Hiri (#53).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";

export const HERRI_RADIUS_KM = 3.0;
export const HERRI_HOUSEHOLD_CAP = 4;
export const HERRI_CAPACITY = 24;

export const HIRI_RADIUS_KM = 5.5;
export const HIRI_HOUSEHOLD_CAP = 16;
export const HIRI_CAPACITY = 96;

export const HIRI_POLICIES = Object.freeze({
  "port-charter": {
    id: "port-charter",
    label: "Port Charter",
    upkeepGold: 2,
    summary: "Charters reachable ports (+1 gold/yr bonus & unlocks Era 4 shipyards)."
  },
  "market-fair": {
    id: "market-fair",
    label: "Market Fair",
    upkeepGold: 2,
    summary: "+2 gold/yr per Hiri Merchant and +1 road-trade fair toll."
  },
  "ironworks-ordinance": {
    id: "ironworks-ordinance",
    label: "Ironworks Ordinance",
    upkeepGold: 1,
    summary: "Doubles Burdinola smithy craft rate inside 5.5 km Hiri reach."
  }
});

export function haversineDistanceKm(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length < 2 || b.length < 2) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function getResidenceTier(residence) {
  return residence?.tier ?? "etxe";
}

export function getResidencePolicies(residence) {
  return Array.isArray(residence?.policies) ? [...residence.policies] : [];
}

export function getHiriPoliciesCatalog() {
  return Object.values(HIRI_POLICIES);
}

export function hasHiriPolicy(state, policyId, nearCoords = null) {
  if (!isFeatureUnlocked(state, "policies")) return false;
  return (state?.residences ?? []).some((residence) => {
    if (!residence || residence.opened === false || getResidenceTier(residence) !== "hiri") {
      return false;
    }
    if (!getResidencePolicies(residence).includes(policyId)) {
      return false;
    }
    if (!Array.isArray(nearCoords)) return true;
    const radiusKm = residence.influenceRadiusKm ?? HIRI_RADIUS_KM;
    return haversineDistanceKm(residence.coords, nearCoords) <= radiusKm;
  });
}

export function isPortChartered(state, portAsset = null, { isRoadConnected = null } = {}) {
  if (!isFeatureUnlocked(state, "gold")) return false;
  const hiriak = (state?.residences ?? []).filter(
    (residence) =>
      residence &&
      residence.opened !== false &&
      getResidenceTier(residence) === "hiri" &&
      getResidencePolicies(residence).includes("port-charter")
  );
  if (hiriak.length === 0) return false;
  if (!portAsset || !Array.isArray(portAsset.coords)) return true;

  return hiriak.some((hiri) => {
    const radiusKm = hiri.influenceRadiusKm ?? HIRI_RADIUS_KM;
    if (haversineDistanceKm(hiri.coords, portAsset.coords) <= radiusKm) {
      return true;
    }
    if (isRoadConnected && isRoadConnected(state, hiri, portAsset.coords, 1.5)) {
      return true;
    }
    return false;
  });
}

export function getUnifiedWorkResidences(state, residence) {
  if (!residence) return [];
  if (!isFeatureUnlocked(state, "herri")) {
    return [residence];
  }

  const all = state?.residences ?? [];
  const herriak = [];
  for (const entry of all) {
    if (
      entry &&
      entry.opened !== false &&
      getResidenceTier(entry) === "herri" &&
      haversineDistanceKm(entry.coords, residence.coords) <= (entry.influenceRadiusKm ?? HERRI_RADIUS_KM)
    ) {
      herriak.push(entry);
    }
  }
  if (herriak.length === 0) {
    return [residence];
  }

  const byId = new Map([[residence.id, residence]]);
  for (const herri of herriak) {
    byId.set(herri.id, herri);
    const radiusKm = herri.influenceRadiusKm ?? HERRI_RADIUS_KM;
    for (const member of all) {
      if (member && member.opened !== false && haversineDistanceKm(herri.coords, member.coords) <= radiusKm) {
        byId.set(member.id, member);
      }
    }
  }

  return [...byId.values()];
}

export function canResidenceWorkCoords(
  state,
  residence,
  targetCoords,
  { etxeRadiusKm = 1.5, isRoadConnected = null } = {}
) {
  if (!residence || !Array.isArray(targetCoords)) return false;

  if (getResidenceTier(residence) === "hiri") {
    const radiusKm = residence.influenceRadiusKm ?? HIRI_RADIUS_KM;
    if (haversineDistanceKm(residence.coords, targetCoords) <= radiusKm) {
      return true;
    }
    return isRoadConnected ? Boolean(isRoadConnected(state, residence, targetCoords, etxeRadiusKm)) : false;
  }

  const unified = getUnifiedWorkResidences(state, residence);
  return unified.some((anchor) => {
    if (haversineDistanceKm(anchor.coords, targetCoords) <= etxeRadiusKm) {
      return true;
    }
    return isRoadConnected ? Boolean(isRoadConnected(state, anchor, targetCoords, etxeRadiusKm)) : false;
  });
}

export function getHerriSummary(state, herri) {
  if (!herri || getResidenceTier(herri) !== "herri") return null;
  const radiusKm = herri.influenceRadiusKm ?? HERRI_RADIUS_KM;
  const unifiedEtxeak = (state?.residences ?? []).filter(
    (entry) =>
      entry &&
      entry.id !== herri.id &&
      entry.opened !== false &&
      haversineDistanceKm(herri.coords, entry.coords) <= radiusKm
  );
  return {
    herri,
    radiusKm,
    householdCap: herri.householdCap ?? HERRI_HOUSEHOLD_CAP,
    unifiedEtxeak
  };
}

export function getHiriSummary(state, hiri) {
  if (!hiri || getResidenceTier(hiri) !== "hiri") return null;
  const radiusKm = hiri.influenceRadiusKm ?? HIRI_RADIUS_KM;
  const residents = (state?.people ?? []).filter(
    (person) => person && person.alive && person.residenceId === hiri.id
  );
  const clerks = residents.filter((person) => person.occupation === "Clerk").length;
  const merchants = residents.filter((person) => person.occupation === "Merchant").length;
  const soldiers = residents.filter((person) => person.occupation === "Soldier").length;
  const churchmen = residents.filter((person) => person.occupation === "Churchman").length;
  const policies = getResidencePolicies(hiri);
  const upkeepGold = policies.reduce(
    (sum, policyId) => sum + (HIRI_POLICIES[policyId]?.upkeepGold ?? 0),
    0
  );
  const reachablePorts = (state?.assets ?? []).filter(
    (asset) => asset.type === "port" && haversineDistanceKm(hiri.coords, asset.coords) <= radiusKm
  );
  const estimatedHouseholds = residents.length === 0
    ? 0
    : Math.min(hiri.householdCap ?? HIRI_HOUSEHOLD_CAP, Math.max(1, Math.ceil(residents.length / 4)));

  return {
    hiri,
    radiusKm,
    householdCap: hiri.householdCap ?? HIRI_HOUSEHOLD_CAP,
    householdsUsed: estimatedHouseholds,
    capacity: hiri.capacity ?? HIRI_CAPACITY,
    population: residents.length,
    clerks,
    merchants,
    soldiers,
    churchmen,
    policies,
    upkeepGold,
    reachablePorts
  };
}

export function toggleHiriPolicy(state, residenceId, policyId) {
  if (!isFeatureUnlocked(state, "policies")) {
    return { ok: false, message: "Town charters and policies unlock in Era 3 (1260+)." };
  }
  const policy = HIRI_POLICIES[policyId];
  if (!policy) {
    return { ok: false, message: "Unknown town policy." };
  }
  const residence = (state?.residences ?? []).find((entry) => entry.id === residenceId);
  if (!residence || getResidenceTier(residence) !== "hiri" || residence.opened === false) {
    return { ok: false, message: "Policies can only be enacted in an opened Hiri." };
  }
  const current = new Set(getResidencePolicies(residence));
  let enabled;
  if (current.has(policyId)) {
    current.delete(policyId);
    enabled = false;
  } else {
    current.add(policyId);
    enabled = true;
  }
  residence.policies = [...current];
  return {
    ok: true,
    enabled,
    policy,
    message: enabled
      ? `${residence.name}: enacted ${policy.label} (${policy.upkeepGold} gold/yr upkeep).`
      : `${residence.name}: repealed ${policy.label}.`
  };
}

export function relocateAdultToHiri(state, personId, hiriId) {
  if (!isFeatureUnlocked(state, "hiri")) {
    return { ok: false, message: "Hiri urban migration unlocks in Era 3 (1260+)." };
  }
  const person = (state?.people ?? []).find((entry) => entry.id === personId && entry.alive);
  const hiri = (state?.residences ?? []).find((entry) => entry.id === hiriId && entry.opened !== false);
  if (!person || !hiri || getResidenceTier(hiri) !== "hiri") {
    return { ok: false, message: "Select a living resident and an opened Hiri." };
  }
  if (person.headOfResidenceId && person.headOfResidenceId !== hiriId) {
    return { ok: false, message: "Etxe heads cannot abandon their ancestral seat for a Hiri." };
  }
  const currentPop = (state?.people ?? []).filter(
    (entry) => entry.alive && entry.residenceId === hiri.id
  ).length;
  const capacity = hiri.capacity ?? HIRI_CAPACITY;
  if (currentPop >= capacity) {
    return { ok: false, message: `${hiri.name} has reached its urban housing cap (${capacity}).` };
  }
  if (person.residenceId === hiri.id) {
    return { ok: true, message: `${person.givenName} already lives in ${hiri.name}.` };
  }
  person.residenceId = hiri.id;
  return {
    ok: true,
    message: `${person.givenName} ${person.surname} moved into ${hiri.name}.`
  };
}

export function autoMigrateSurplusAdultsToHiri(
  state,
  messages = [],
  { workAge = 12, getFreeJobsAtResidence = null, onMoved = null } = {}
) {
  if (!isFeatureUnlocked(state, "hiri")) return [];
  const hiriak = (state?.residences ?? []).filter(
    (entry) => entry && entry.opened !== false && getResidenceTier(entry) === "hiri"
  );
  if (hiriak.length === 0) return [];

  const moved = [];
  const residenceById = new Map((state?.residences ?? []).map((r) => [r.id, r]));

  for (const hiri of hiriak) {
    const cap = hiri.capacity ?? HIRI_CAPACITY;
    const pop = (state.people ?? []).filter((p) => p.alive && p.residenceId === hiri.id).length;
    if (pop >= cap) continue;

    const candidates = (state.people ?? [])
      .filter((person) => {
        if (!person.alive || person.age < workAge) return false;
        if (person.role === "head" || person.headOfResidenceId) return false;
        const origin = residenceById.get(person.residenceId);
        if (!origin || origin.opened === false || getResidenceTier(origin) === "hiri") return false;
        if (person.occupation !== "Auto" && (person.unemployedSeasons ?? 0) < 2) return false;
        if (getFreeJobsAtResidence) {
          const freeRuralJobs = getFreeJobsAtResidence(state, origin.id, person.id);
          if (freeRuralJobs > 0) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (b.unemployedSeasons ?? 0) - (a.unemployedSeasons ?? 0) ||
          a.age - b.age ||
          String(a.id).localeCompare(String(b.id))
      );

    if (candidates.length === 0) continue;
    const chosen = candidates[0];
    const originName = residenceById.get(chosen.residenceId)?.name ?? "etxe";
    chosen.residenceId = hiri.id;
    chosen.unemployedSeasons = 0;
    const text = `${chosen.givenName} ${chosen.surname} migrated from ${originName} to ${hiri.name} for urban work.`;
    messages.push(text);
    onMoved?.(chosen, hiri, text);
    moved.push({ personId: chosen.id, toHiriId: hiri.id });
  }

  return moved;
}
