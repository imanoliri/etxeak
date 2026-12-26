// Pure-domain settlement hierarchy: Etxe -> Herri (#14) -> Hiri (#53).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";

export const ETXE_RADIUS_KM = 1.5;

export const HERRI_RADIUS_KM = 3.0;
export const HERRI_HOUSEHOLD_CAP = 4;
export const HERRI_CAPACITY = 24;

export const HIRI_RADIUS_KM = 5.5;
export const HIRI_HOUSEHOLD_CAP = 16;
export const HIRI_CAPACITY = 96;

export const SETTLEMENT_TIER_RANK = Object.freeze({
  hiri: 0,
  herri: 1,
  etxe: 2
});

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

export function getSettlementRadiusKm(residence) {
  const tier = getResidenceTier(residence);
  if (tier === "hiri") return residence?.influenceRadiusKm ?? HIRI_RADIUS_KM;
  if (tier === "herri") return residence?.influenceRadiusKm ?? HERRI_RADIUS_KM;
  return residence?.influenceRadiusKm ?? ETXE_RADIUS_KM;
}

export function compareCenterCandidates(a, b) {
  const distA = a?.distanceKm ?? Infinity;
  const distB = b?.distanceKm ?? Infinity;
  if (Math.abs(distA - distB) > 1e-9) {
    return distA - distB;
  }
  const rankA = SETTLEMENT_TIER_RANK[getResidenceTier(a?.center)] ?? 9;
  const rankB = SETTLEMENT_TIER_RANK[getResidenceTier(b?.center)] ?? 9;
  if (rankA !== rankB) {
    return rankA - rankB;
  }
  const yearA = a?.center?.foundedYear ?? Infinity;
  const yearB = b?.center?.foundedYear ?? Infinity;
  if (yearA !== yearB) {
    return yearA - yearB;
  }
  return String(a?.center?.id ?? "").localeCompare(String(b?.center?.id ?? ""));
}

function isHubTier(residence) {
  const tier = getResidenceTier(residence);
  return tier === "hiri" || tier === "herri";
}

function settlementReachesCoords(state, settlement, targetCoords, { etxeRadiusKm = ETXE_RADIUS_KM, isRoadConnected = null } = {}) {
  if (!settlement || !Array.isArray(targetCoords)) return false;
  if (
    (settlement.tier === "hiri" || settlement.tier === "herri") &&
    haversineDistanceKm(settlement.center.coords, targetCoords) <= settlement.radiusKm
  ) {
    return true;
  }
  for (const member of settlement.memberResidences) {
    if (haversineDistanceKm(member.coords, targetCoords) <= etxeRadiusKm) {
      return true;
    }
  }
  if (isRoadConnected) {
    for (const member of settlement.memberResidences) {
      if (isRoadConnected(state, member, targetCoords, etxeRadiusKm)) {
        return true;
      }
    }
  }
  return false;
}

export function resolveSettlementAssignments(
  state,
  { etxeRadiusKm = ETXE_RADIUS_KM, isRoadConnected = null } = {}
) {
  const residences = (state?.residences ?? []).filter((entry) => entry && entry.opened !== false);
  const hubCenters = residences.filter(isHubTier);
  const residenceAssignments = new Map();
  const settlementsByCenterId = new Map();

  for (const hub of hubCenters) {
    const tier = getResidenceTier(hub);
    const radiusKm = getSettlementRadiusKm(hub);
    settlementsByCenterId.set(hub.id, {
      centerId: hub.id,
      center: hub,
      tier,
      radiusKm,
      memberResidences: [hub],
      memberResidenceIds: new Set([hub.id]),
      memberEtxeak: [],
      worksites: [],
      projects: []
    });
    residenceAssignments.set(hub.id, {
      residenceId: hub.id,
      centerId: hub.id,
      center: hub,
      tier,
      distanceKm: 0,
      isOverride: false,
      reason: "self_center",
      eligibleCenters: []
    });
  }

  for (const residence of residences) {
    if (isHubTier(residence)) continue;

    const coveringHubs = hubCenters
      .map((hub) => ({
        centerId: hub.id,
        center: hub,
        tier: getResidenceTier(hub),
        distanceKm: haversineDistanceKm(hub.coords, residence.coords),
        radiusKm: getSettlementRadiusKm(hub)
      }))
      .filter((entry) => entry.distanceKm <= entry.radiusKm)
      .sort(compareCenterCandidates);

    const eligibleCenters = coveringHubs.map(({ centerId, center, tier, distanceKm }) => ({
      centerId,
      center,
      tier,
      distanceKm
    }));

    const overrideId = residence.managedByCenterId;
    let chosenCenter = null;
    let distanceKm = 0;
    let isOverride = false;
    let reason = "isolated_etxe";

    if (overrideId === residence.id) {
      chosenCenter = residence;
      distanceKm = 0;
      isOverride = true;
      reason = "manual_override_independent";
    } else if (typeof overrideId === "string" && overrideId.length > 0) {
      const matchedHub = coveringHubs.find((entry) => entry.centerId === overrideId);
      if (matchedHub) {
        chosenCenter = matchedHub.center;
        distanceKm = matchedHub.distanceKm;
        isOverride = true;
        reason = "manual_override";
      }
    }

    if (!chosenCenter) {
      if (coveringHubs.length > 0) {
        chosenCenter = coveringHubs[0].center;
        distanceKm = coveringHubs[0].distanceKm;
        isOverride = false;
        reason = coveringHubs.length > 1 ? "overlap_tiebreak" : "within_radius";
      } else {
        chosenCenter = residence;
        distanceKm = 0;
        isOverride = false;
        reason = "isolated_etxe";
      }
    }

    const chosenTier = getResidenceTier(chosenCenter);
    if (!settlementsByCenterId.has(chosenCenter.id)) {
      settlementsByCenterId.set(chosenCenter.id, {
        centerId: chosenCenter.id,
        center: chosenCenter,
        tier: chosenTier,
        radiusKm: chosenCenter.influenceRadiusKm ?? etxeRadiusKm,
        memberResidences: [chosenCenter],
        memberResidenceIds: new Set([chosenCenter.id]),
        memberEtxeak: [],
        worksites: [],
        projects: []
      });
    } else if (chosenCenter.id !== residence.id) {
      const settlement = settlementsByCenterId.get(chosenCenter.id);
      settlement.memberEtxeak.push(residence);
      settlement.memberResidences.push(residence);
      settlement.memberResidenceIds.add(residence.id);
    }

    residenceAssignments.set(residence.id, {
      residenceId: residence.id,
      centerId: chosenCenter.id,
      center: chosenCenter,
      tier: chosenTier,
      distanceKm,
      isOverride,
      reason,
      eligibleCenters
    });
  }

  for (const settlement of settlementsByCenterId.values()) {
    settlement.memberEtxeak.sort((a, b) => {
      const distA = haversineDistanceKm(settlement.center.coords, a.coords);
      const distB = haversineDistanceKm(settlement.center.coords, b.coords);
      if (Math.abs(distA - distB) > 1e-9) return distA - distB;
      const yearA = a.foundedYear ?? Infinity;
      const yearB = b.foundedYear ?? Infinity;
      if (yearA !== yearB) return yearA - yearB;
      return String(a.id).localeCompare(String(b.id));
    });
    settlement.memberResidences = [settlement.center, ...settlement.memberEtxeak];
    settlement.memberResidenceIds = new Set(settlement.memberResidences.map((m) => m.id));
  }

  const centers = [...settlementsByCenterId.values()].sort((a, b) =>
    compareCenterCandidates(
      { center: a.center, distanceKm: 0 },
      { center: b.center, distanceKm: 0 }
    )
  );

  const assetCenterById = new Map();
  for (const asset of state?.assets ?? []) {
    if (!asset || !Array.isArray(asset.coords)) continue;
    const candidates = centers
      .filter((settlement) => settlementReachesCoords(state, settlement, asset.coords, { etxeRadiusKm }))
      .map((settlement) => ({
        settlement,
        center: settlement.center,
        distanceKm: haversineDistanceKm(settlement.center.coords, asset.coords)
      }))
      .sort(compareCenterCandidates);
    if (candidates.length > 0) {
      const winner = candidates[0].settlement;
      winner.worksites.push(asset);
      assetCenterById.set(asset.id, winner.centerId);
    }
  }

  const projectCenterById = new Map();
  const projects = state?.projects ?? [];
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const deferredProjects = [];

  for (const project of projects) {
    if (!project || !Array.isArray(project.coords)) continue;
    const candidates = centers
      .filter((settlement) =>
        settlementReachesCoords(state, settlement, project.coords, { etxeRadiusKm, isRoadConnected })
      )
      .map((settlement) => ({
        settlement,
        center: settlement.center,
        distanceKm: haversineDistanceKm(settlement.center.coords, project.coords)
      }))
      .sort(compareCenterCandidates);
    if (candidates.length > 0) {
      const winner = candidates[0].settlement;
      winner.projects.push(project);
      projectCenterById.set(project.id, winner.centerId);
    } else {
      deferredProjects.push(project);
    }
  }

  const resolveAncestorCenter = (project, visited = new Set()) => {
    if (!project || visited.has(project.id)) return null;
    if (projectCenterById.has(project.id)) return projectCenterById.get(project.id);
    if (!project.dependsOnProjectId) return null;
    visited.add(project.id);
    const parent = projectById.get(project.dependsOnProjectId);
    return resolveAncestorCenter(parent, visited);
  };

  for (const project of deferredProjects) {
    const ancestorCenterId = resolveAncestorCenter(project);
    if (ancestorCenterId && settlementsByCenterId.has(ancestorCenterId)) {
      settlementsByCenterId.get(ancestorCenterId).projects.push(project);
      projectCenterById.set(project.id, ancestorCenterId);
    }
  }

  return {
    centers,
    settlementsByCenterId,
    residenceAssignments,
    assetCenterById,
    projectCenterById
  };
}

export function getResidenceManagingCenter(state, residenceId, options = {}) {
  if (!state || !residenceId) return null;
  const assignments = options.assignments ?? resolveSettlementAssignments(state, options);
  return assignments.residenceAssignments.get(residenceId) ?? null;
}

export function getSettlementOverview(state, centerId, options = {}) {
  if (!state || !centerId) return null;
  const assignments = options.assignments ?? resolveSettlementAssignments(state, options);
  let settlement = assignments.settlementsByCenterId.get(centerId) ?? null;
  if (!settlement && options.resolveMember !== false) {
    const assignedCenterId = assignments.residenceAssignments.get(centerId)?.centerId;
    if (assignedCenterId) {
      settlement = assignments.settlementsByCenterId.get(assignedCenterId) ?? null;
    }
  }
  return settlement;
}

export function setResidenceCenterOverride(state, residenceId, centerId = null) {
  if (!state || !residenceId) {
    return { ok: false, message: "Select a valid etxe." };
  }
  const residence = (state.residences ?? []).find((entry) => entry && entry.id === residenceId);
  if (!residence || residence.opened === false) {
    return { ok: false, message: "Only opened player etxeak can change managing center." };
  }
  if (isHubTier(residence)) {
    return { ok: false, message: `${residence.name} is a settlement center and manages itself.` };
  }

  if (centerId === null || centerId === undefined || centerId === "" || centerId === "auto") {
    delete residence.managedByCenterId;
    return {
      ok: true,
      centerId: null,
      message: `${residence.name}: managing center reset to automatic overlap rule.`
    };
  }

  if (centerId === residence.id) {
    residence.managedByCenterId = residence.id;
    return {
      ok: true,
      centerId: residence.id,
      message: `${residence.name}: set to manage itself independently.`
    };
  }

  const center = (state.residences ?? []).find(
    (entry) => entry && entry.id === centerId && entry.opened !== false && isHubTier(entry)
  );
  if (!center) {
    return { ok: false, message: "Selected managing center must be an opened Herri or Hiri." };
  }
  const radiusKm = getSettlementRadiusKm(center);
  const distKm = haversineDistanceKm(center.coords, residence.coords);
  if (distKm > radiusKm) {
    return {
      ok: false,
      message: `${residence.name} is outside ${center.name}'s ${radiusKm} km influence radius (${distKm.toFixed(1)} km away).`
    };
  }

  residence.managedByCenterId = center.id;
  return {
    ok: true,
    centerId: center.id,
    message: `${residence.name}: assigned to ${center.name}.`
  };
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

export function getUnifiedWorkResidences(state, residence, options = {}) {
  if (!residence) return [];
  if (residence.opened === false) {
    return [residence];
  }
  const assignments = options.assignments ?? resolveSettlementAssignments(state, options);
  const centerId = assignments.residenceAssignments.get(residence.id)?.centerId;
  const settlement = centerId ? assignments.settlementsByCenterId.get(centerId) : null;
  if (!settlement || (settlement.tier !== "herri" && settlement.tier !== "hiri")) {
    return [residence];
  }
  return [...settlement.memberResidences];
}

export function canResidenceWorkCoords(
  state,
  residence,
  targetCoords,
  { etxeRadiusKm = ETXE_RADIUS_KM, isRoadConnected = null, assignments = null } = {}
) {
  if (!residence || !Array.isArray(targetCoords)) return false;

  if (residence.opened === false) {
    if (haversineDistanceKm(residence.coords, targetCoords) <= etxeRadiusKm) return true;
    return isRoadConnected ? Boolean(isRoadConnected(state, residence, targetCoords, etxeRadiusKm)) : false;
  }

  const resolved = assignments ?? resolveSettlementAssignments(state, { etxeRadiusKm, isRoadConnected });
  const centerId = resolved.residenceAssignments.get(residence.id)?.centerId;
  const settlement = centerId ? resolved.settlementsByCenterId.get(centerId) : null;
  if (!settlement) {
    if (haversineDistanceKm(residence.coords, targetCoords) <= etxeRadiusKm) return true;
    return isRoadConnected ? Boolean(isRoadConnected(state, residence, targetCoords, etxeRadiusKm)) : false;
  }

  return settlementReachesCoords(state, settlement, targetCoords, { etxeRadiusKm, isRoadConnected });
}

export function getHerriSummary(state, herri, options = {}) {
  if (!herri || getResidenceTier(herri) !== "herri") return null;
  const radiusKm = herri.influenceRadiusKm ?? HERRI_RADIUS_KM;
  const settlement = getSettlementOverview(state, herri.id, { ...options, resolveMember: false });
  const unifiedEtxeak = settlement ? [...settlement.memberEtxeak] : [];
  return {
    herri,
    radiusKm,
    householdCap: herri.householdCap ?? HERRI_HOUSEHOLD_CAP,
    unifiedEtxeak,
    worksites: settlement ? [...settlement.worksites] : [],
    projects: settlement ? [...settlement.projects] : []
  };
}

export function getHiriSummary(state, hiri, options = {}) {
  if (!hiri || getResidenceTier(hiri) !== "hiri") return null;
  const radiusKm = hiri.influenceRadiusKm ?? HIRI_RADIUS_KM;
  const settlement = getSettlementOverview(state, hiri.id, { ...options, resolveMember: false });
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
    reachablePorts,
    memberEtxeak: settlement ? [...settlement.memberEtxeak] : [],
    worksites: settlement ? [...settlement.worksites] : [],
    projects: settlement ? [...settlement.projects] : []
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
