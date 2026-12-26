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

export const SETTLEMENT_WORK_AGE = 12;
export const SETTLEMENT_MOTHER_MIN_AGE = 18;
export const SETTLEMENT_MOTHER_MAX_AGE = 42;

export function getSettlementHouseholdCap(residence) {
  const tier = getResidenceTier(residence);
  if (tier === "hiri") return residence?.householdCap ?? HIRI_HOUSEHOLD_CAP;
  if (tier === "herri") return residence?.householdCap ?? HERRI_HOUSEHOLD_CAP;
  return 1;
}

function isHubResidence(residence) {
  if (!residence || residence.opened === false) return false;
  const tier = getResidenceTier(residence);
  return tier === "herri" || tier === "hiri";
}

function getHouseholdLivingMembers(people, residenceId, household) {
  const headIds = new Set(household?.headPersonIds ?? []);
  return people.filter(
    (p) =>
      p &&
      p.alive &&
      p.residenceId === residenceId &&
      (p.householdId === household.id || headIds.has(p.id))
  );
}

function reconcileHouseholdsData(state, residence, { mutate = true } = {}) {
  const tier = getResidenceTier(residence);
  if (tier !== "herri" && tier !== "hiri") return [];

  const cap = getSettlementHouseholdCap(residence);
  const allPeople = state?.people ?? [];
  const livingInRes = allPeople
    .filter((p) => p && p.alive && p.residenceId === residence.id)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const livingById = new Map(livingInRes.map((p) => [p.id, p]));

  const existingRaw = Array.isArray(residence.households) ? residence.households : [];
  const households = existingRaw
    .filter((hh) => hh && typeof hh.id === "string" && hh.id.length > 0)
    .map((hh) => ({
      ...hh,
      name: typeof hh.name === "string" && hh.name.length > 0 ? hh.name : "Household",
      foundedYear: Number.isFinite(hh.foundedYear) ? hh.foundedYear : (residence.foundedYear ?? state?.date?.year ?? 1100),
      headPersonIds: Array.isArray(hh.headPersonIds) ? [...hh.headPersonIds] : [],
      pastHeadCouples: Array.isArray(hh.pastHeadCouples)
        ? hh.pastHeadCouples.map((c) => ({
            headPersonIds: Array.isArray(c?.headPersonIds) ? [...c.headPersonIds] : [],
            endedYear: Number.isFinite(c?.endedYear) ? c.endedYear : (state?.date?.year ?? 1100)
          }))
        : [],
      generation: Number.isInteger(hh.generation) && hh.generation >= 1 ? hh.generation : 1,
      originMarriageScenarioId: hh.originMarriageScenarioId ?? null
    }));

  const hhById = new Map(households.map((hh) => [hh.id, hh]));
  const assignedHouseholdByPerson = new Map();
  const marriedHeadIds = new Set();

  // Preserve valid household attachments for existing living heads
  for (const hh of households) {
    const livingHeads = hh.headPersonIds
      .map((id) => livingById.get(id))
      .filter(Boolean);
    if (hh.headPersonIds.length >= 2) {
      for (const h of livingHeads) {
        assignedHouseholdByPerson.set(h.id, hh.id);
        marriedHeadIds.add(h.id);
      }
    } else if (livingHeads.length === 1) {
      assignedHouseholdByPerson.set(livingHeads[0].id, hh.id);
    }
  }

  // Pair living married couples residing together in this hub
  const visitedSpouses = new Set();
  for (const person of livingInRes) {
    if (visitedSpouses.has(person.id) || !person.spouseId) continue;
    const spouse = livingById.get(person.spouseId);
    if (!spouse || spouse.spouseId !== person.id) continue;
    visitedSpouses.add(person.id);
    visitedSpouses.add(spouse.id);

    const existingHhId =
      assignedHouseholdByPerson.get(person.id) ?? assignedHouseholdByPerson.get(spouse.id) ?? null;
    const man = person.sex === "M" ? person : spouse.sex === "M" ? spouse : person;
    const woman = man.id === person.id ? spouse : person;

    if (existingHhId && hhById.has(existingHhId)) {
      const hh = hhById.get(existingHhId);
      if (hh.headPersonIds.length < 2) {
        hh.headPersonIds = [man.id, woman.id];
        if (!hh.pastHeadCouples.length) {
          hh.name = `${man.surname ?? ""} ${woman.surname ?? ""}`.trim() || hh.name;
        }
      }
      assignedHouseholdByPerson.set(man.id, hh.id);
      assignedHouseholdByPerson.set(woman.id, hh.id);
      marriedHeadIds.add(man.id);
      marriedHeadIds.add(woman.id);
    } else if (households.length < cap) {
      const id = `hh-${residence.id}-${(() => {
        const used = new Set(households.map((h) => h.id));
        let seq = households.length + 1;
        while (used.has(`hh-${residence.id}-${seq}`)) seq += 1;
        return seq;
      })()}`;
      const hh = {
        id,
        name: `${man.surname ?? ""} ${woman.surname ?? ""}`.trim() || "Household",
        foundedYear: residence.foundedYear ?? state?.date?.year ?? 1100,
        headPersonIds: [man.id, woman.id],
        pastHeadCouples: [],
        generation: 1,
        originMarriageScenarioId: woman.originScenarioId ?? null
      };
      households.push(hh);
      hhById.set(hh.id, hh);
      assignedHouseholdByPerson.set(man.id, hh.id);
      assignedHouseholdByPerson.set(woman.id, hh.id);
      marriedHeadIds.add(man.id);
      marriedHeadIds.add(woman.id);
    }
  }

  // Keep residents who already have a valid householdId in this hub
  for (const person of livingInRes) {
    if (assignedHouseholdByPerson.has(person.id)) continue;
    if (person.householdId && hhById.has(person.householdId)) {
      assignedHouseholdByPerson.set(person.id, person.householdId);
    }
  }

  // Attach children / offspring to a parent's household in this hub
  for (const person of livingInRes) {
    if (assignedHouseholdByPerson.has(person.id)) continue;
    const parentIds = Array.isArray(person.parentIds) ? person.parentIds : [];
    const parentHhId = parentIds
      .map((pid) => assignedHouseholdByPerson.get(pid))
      .find((hid) => hid && hhById.has(hid));
    if (parentHhId) {
      assignedHouseholdByPerson.set(person.id, parentHhId);
    }
  }

  // Remaining unattached living people: adults form named single-migrant households up to cap
  const countMembers = (hhId) => {
    let n = 0;
    for (const mapped of assignedHouseholdByPerson.values()) {
      if (mapped === hhId) n += 1;
    }
    return n;
  };

  for (const person of livingInRes) {
    if (assignedHouseholdByPerson.has(person.id)) continue;
    const activeCount = households.filter(
      (hh) => countMembers(hh.id) > 0 || hh.pastHeadCouples.length > 0
    ).length;
    if (activeCount < cap) {
      const used = new Set(households.map((h) => h.id));
      let seq = households.length + 1;
      while (used.has(`hh-${residence.id}-${seq}`)) seq += 1;
      const surname = person.surname ?? person.givenName ?? "Migrant";
      const hh = {
        id: `hh-${residence.id}-${seq}`,
        name: `${surname} Household`,
        foundedYear: residence.foundedYear ?? state?.date?.year ?? 1100,
        headPersonIds: [person.id],
        pastHeadCouples: [],
        generation: 1,
        originMarriageScenarioId: person.originScenarioId ?? null
      };
      households.push(hh);
      hhById.set(hh.id, hh);
      assignedHouseholdByPerson.set(person.id, hh.id);
    } else if (households.length > 0) {
      const smallest = [...households].sort(
        (a, b) => countMembers(a.id) - countMembers(b.id) || String(a.id).localeCompare(String(b.id))
      )[0];
      assignedHouseholdByPerson.set(person.id, smallest.id);
    }
  }

  // Drop empty households that have no lineage history (pastHeadCouples)
  const kept = households.filter(
    (hh) => countMembers(hh.id) > 0 || hh.pastHeadCouples.length > 0
  );
  const keptIds = new Set(kept.map((hh) => hh.id));

  if (mutate) {
    residence.households = kept;
    for (const person of livingInRes) {
      const hhId = assignedHouseholdByPerson.get(person.id) ?? null;
      person.householdId = hhId && keptIds.has(hhId) ? hhId : null;
      if (hhId && keptIds.has(hhId) && marriedHeadIds.has(person.id)) {
        person.headOfHouseholdId = hhId;
      } else {
        person.headOfHouseholdId = null;
      }
    }
    // Clear stale headOfHouseholdId on deceased or moved people who referenced this residence
    for (const person of allPeople) {
      if (!person || person.residenceId === residence.id) continue;
      if (person.headOfHouseholdId && (hhById.has(person.headOfHouseholdId) || String(person.headOfHouseholdId).startsWith(`hh-${residence.id}-`))) {
        person.headOfHouseholdId = null;
      }
      if (person.householdId && (hhById.has(person.householdId) || String(person.householdId).startsWith(`hh-${residence.id}-`))) {
        person.householdId = null;
      }
    }
  }

  return kept.map((hh) => ({
    ...hh,
    _memberIds: livingInRes
      .filter((p) => assignedHouseholdByPerson.get(p.id) === hh.id)
      .map((p) => p.id)
  }));
}

export function ensureSettlementHouseholds(state, residence) {
  if (!state || !residence) return [];
  const tier = getResidenceTier(residence);
  if (tier !== "herri" && tier !== "hiri") return [];
  reconcileHouseholdsData(state, residence, { mutate: true });
  return residence.households ?? [];
}

export function migrateSettlementHouseholds(state) {
  if (!state || !Array.isArray(state.residences)) return 0;
  let migrated = 0;
  for (const residence of state.residences) {
    if (!isHubResidence(residence)) continue;
    ensureSettlementHouseholds(state, residence);
    migrated += 1;
  }
  return migrated;
}

function getLocalEarliestUpcomingMaleSuccessor(state, residence, memberIds = new Set()) {
  const residences = state?.residences ?? [];
  const residenceNameById = new Map(residences.map((entry) => [entry.id, entry.name]));
  const headIds = new Set(residences.flatMap((entry) => entry.headPersonIds ?? []));
  const boys = (state?.people ?? [])
    .filter(
      (p) =>
        p &&
        p.alive &&
        p.sex === "M" &&
        p.age < SETTLEMENT_WORK_AGE &&
        p.role !== "head" &&
        !p.headOfResidenceId &&
        !p.headOfHouseholdId &&
        !p.spouseId &&
        !headIds.has(p.id)
    )
    .map((p) => ({
      id: p.id,
      name: `${p.givenName} ${p.surname}`,
      age: p.age,
      yearsUntilReady: Math.max(1, SETTLEMENT_WORK_AGE - p.age),
      residenceId: p.residenceId ?? null,
      residenceName: residenceNameById.get(p.residenceId) ?? "Unknown",
      localScore: memberIds.has(p.id) ? 0 : p.residenceId === residence?.id ? 1 : 2
    }))
    .sort(
      (a, b) =>
        a.yearsUntilReady - b.yearsUntilReady ||
        a.localScore - b.localScore ||
        String(a.id).localeCompare(String(b.id))
    );
  return boys[0] ?? null;
}

function hasAnyEligibleMaleFounder(state) {
  const headIds = new Set((state?.residences ?? []).flatMap((entry) => entry.headPersonIds ?? []));
  return (state?.people ?? []).some(
    (p) =>
      p &&
      p.alive &&
      p.sex === "M" &&
      p.age >= SETTLEMENT_WORK_AGE &&
      !p.headOfResidenceId &&
      !p.headOfHouseholdId &&
      !p.spouseId &&
      !headIds.has(p.id)
  );
}

export function getUrbanHouseholdStatus(state, residence, household, options = {}) {
  const allPeople = state?.people ?? [];
  const peopleById = new Map(allPeople.map((p) => [p.id, p]));
  const memberIdsSet = options.memberIds
    ? new Set(options.memberIds)
    : new Set(getHouseholdLivingMembers(allPeople, residence.id, household).map((p) => p.id));
  const members = [...memberIdsSet].map((id) => peopleById.get(id)).filter((p) => p && p.alive);

  const heads = (household.headPersonIds ?? [])
    .map((id) => peopleById.get(id))
    .filter((p) => p && p.alive && p.residenceId === residence.id);
  const father = heads.find((p) => p.sex === "M") ?? null;
  const livingMother = heads.find((p) => p.sex === "F") ?? null;
  const mother =
    livingMother &&
    livingMother.age >= SETTLEMENT_MOTHER_MIN_AGE &&
    livingMother.age <= SETTLEMENT_MOTHER_MAX_AGE
      ? livingMother
      : null;

  const hasHistory =
    (Array.isArray(household.pastHeadCouples) && household.pastHeadCouples.length > 0) ||
    (household.headPersonIds?.length ?? 0) >= 2;
  const capacity = residence.capacity ?? (getResidenceTier(residence) === "hiri" ? HIRI_CAPACITY : HERRI_CAPACITY);
  const resPop = allPeople.filter((p) => p && p.alive && p.residenceId === residence.id).length;
  const hasHousingRoom = resPop < capacity;

  let status = "vacant";
  let canHaveBirths = false;
  let needsSpouse = false;
  let inheritable = false;
  let blocker = null;
  let earliestSuccessor = null;

  if (members.length === 0) {
    status = "vacant";
    inheritable = hasHistory;
    blocker = hasHistory
      ? "Vacant household awaiting an inheriting couple."
      : "No living residents.";
  } else if (father && mother) {
    status = "active_couple";
    if (hasHousingRoom) {
      canHaveBirths = true;
    } else {
      blocker = `Housing full (${resPop}/${capacity}) — births paused until space opens.`;
    }
  } else if (!hasHistory && heads.length === 1 && !heads[0].spouseId) {
    status = "awaiting_spouse";
    needsSpouse = true;
    const singleHead = heads[0];
    if (singleHead.sex === "M" && singleHead.age >= SETTLEMENT_WORK_AGE) {
      blocker = hasHousingRoom
        ? "Awaiting legal marriage partner to form a birth-capable couple."
        : `Housing full (${resPop}/${capacity}) — no room for incoming spouse.`;
    } else {
      blocker = "Awaiting an eligible unmarried male founder and spouse.";
    }
  } else {
    status = "needs_succession";
    inheritable = true;
    if (!father && !livingMother) {
      blocker = "No active parent couple — needs succession.";
    } else if (!father) {
      blocker = "No active father — needs succession.";
    } else if (!livingMother) {
      blocker = "No active mother — needs succession.";
    } else {
      blocker = "Parents past childbearing age — ready for next generation.";
    }
    if (!hasHousingRoom) {
      blocker += ` Housing full (${resPop}/${capacity}).`;
    }
  }

  if ((inheritable || needsSpouse) && !hasAnyEligibleMaleFounder(state)) {
    earliestSuccessor = getLocalEarliestUpcomingMaleSuccessor(state, residence, memberIdsSet);
    if (earliestSuccessor) {
      blocker = `${blocker} Earliest eligible heir: ${earliestSuccessor.name} in ${earliestSuccessor.yearsUntilReady}y.`;
    } else {
      blocker = `${blocker} No maturing male heir in family.`;
    }
  }

  return {
    id: household.id,
    name: household.name,
    foundedYear: household.foundedYear ?? residence.foundedYear ?? 1100,
    generation: household.generation ?? 1,
    originMarriageScenarioId: household.originMarriageScenarioId ?? null,
    status,
    father,
    mother,
    livingMother,
    heads,
    headPersonIds: [...(household.headPersonIds ?? [])],
    members,
    canHaveBirths,
    needsSpouse,
    inheritable,
    blocker,
    earliestSuccessor,
    pastHeadCouples: Array.isArray(household.pastHeadCouples) ? [...household.pastHeadCouples] : []
  };
}

export function getSettlementHouseholdsSummary(state, residence) {
  const tier = getResidenceTier(residence);
  if (!residence || (tier !== "herri" && tier !== "hiri")) {
    return {
      householdCap: 1,
      householdsUsed: 0,
      households: [],
      activeCouplesCount: 0,
      awaitingSpouseCount: 0,
      needsSuccessionCount: 0
    };
  }
  const householdCap = getSettlementHouseholdCap(residence);
  const reconciled = reconcileHouseholdsData(state, residence, { mutate: false });
  const households = reconciled.map((hh) =>
    getUrbanHouseholdStatus(state, residence, hh, { memberIds: hh._memberIds })
  );
  const activeHouseholds = households.filter((hh) => hh.status !== "vacant");
  return {
    householdCap,
    householdsUsed: Math.min(householdCap, activeHouseholds.length),
    households,
    activeCouplesCount: households.filter((hh) => hh.status === "active_couple").length,
    awaitingSpouseCount: households.filter((hh) => hh.status === "awaiting_spouse").length,
    needsSuccessionCount: households.filter((hh) => hh.status === "needs_succession").length
  };
}

export function getHerriSummary(state, herri, options = {}) {
  if (!herri || getResidenceTier(herri) !== "herri") return null;
  const radiusKm = herri.influenceRadiusKm ?? HERRI_RADIUS_KM;
  const settlement = getSettlementOverview(state, herri.id, { ...options, resolveMember: false });
  const unifiedEtxeak = settlement ? [...settlement.memberEtxeak] : [];
  const hhSummary = getSettlementHouseholdsSummary(state, herri);
  const residents = (state?.people ?? []).filter(
    (person) => person && person.alive && person.residenceId === herri.id
  );
  return {
    herri,
    radiusKm,
    householdCap: herri.householdCap ?? HERRI_HOUSEHOLD_CAP,
    householdsUsed: hhSummary.householdsUsed,
    households: hhSummary.households,
    activeCouplesCount: hhSummary.activeCouplesCount,
    awaitingSpouseCount: hhSummary.awaitingSpouseCount,
    needsSuccessionCount: hhSummary.needsSuccessionCount,
    population: residents.length,
    capacity: herri.capacity ?? HERRI_CAPACITY,
    clerks: residents.filter((person) => person.occupation === "Clerk").length,
    unifiedEtxeak,
    memberEtxeak: unifiedEtxeak,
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
  const hhSummary = getSettlementHouseholdsSummary(state, hiri);

  return {
    hiri,
    radiusKm,
    householdCap: hiri.householdCap ?? HIRI_HOUSEHOLD_CAP,
    householdsUsed: hhSummary.householdsUsed,
    households: hhSummary.households,
    activeCouplesCount: hhSummary.activeCouplesCount,
    awaitingSpouseCount: hhSummary.awaitingSpouseCount,
    needsSuccessionCount: hhSummary.needsSuccessionCount,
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
  if (person.headOfHouseholdId && person.residenceId !== hiriId) {
    return { ok: false, message: "Married household heads cannot abandon their urban household." };
  }
  const currentPop = (state?.people ?? []).filter(
    (entry) => entry.alive && entry.residenceId === hiri.id
  ).length;
  const capacity = hiri.capacity ?? HIRI_CAPACITY;
  if (currentPop >= capacity) {
    return { ok: false, message: `${hiri.name} has reached its urban housing cap (${capacity}).` };
  }
  if (person.residenceId === hiri.id) {
    ensureSettlementHouseholds(state, hiri);
    return { ok: true, message: `${person.givenName} already lives in ${hiri.name}.` };
  }
  const origin = (state?.residences ?? []).find((entry) => entry.id === person.residenceId);
  person.residenceId = hiri.id;
  person.householdId = null;
  if (origin && isHubResidence(origin)) {
    ensureSettlementHouseholds(state, origin);
  }
  ensureSettlementHouseholds(state, hiri);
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
        if (person.role === "head" || person.headOfResidenceId || person.headOfHouseholdId) return false;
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
    const origin = residenceById.get(chosen.residenceId);
    const originName = origin?.name ?? "etxe";
    chosen.residenceId = hiri.id;
    chosen.householdId = null;
    chosen.unemployedSeasons = 0;
    if (origin && isHubResidence(origin)) {
      ensureSettlementHouseholds(state, origin);
    }
    ensureSettlementHouseholds(state, hiri);
    const hh = (hiri.households ?? []).find((entry) => entry.id === chosen.householdId);
    const text = hh
      ? `${chosen.givenName} ${chosen.surname} migrated from ${originName} to ${hiri.name} (${hh.name}).`
      : `${chosen.givenName} ${chosen.surname} migrated from ${originName} to ${hiri.name} for urban work.`;
    messages.push(text);
    onMoved?.(chosen, hiri, text);
    moved.push({ personId: chosen.id, toHiriId: hiri.id, householdId: chosen.householdId });
  }

  return moved;
}
