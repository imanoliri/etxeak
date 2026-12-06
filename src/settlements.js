// Pure-domain settlement hierarchy: Etxe -> Herri (#14) -> Hiri (#53).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";

export const HERRI_RADIUS_KM = 3.0;
export const HERRI_HOUSEHOLD_CAP = 4;
export const HERRI_CAPACITY = 24;

function haversineDistanceKm(a, b) {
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

export function getUnifiedWorkResidences(state, residence) {
  if (!residence) return [];
  const all = (state?.residences ?? []).filter((entry) => entry && entry.opened !== false);
  const byId = new Map([[residence.id, residence]]);

  if (isFeatureUnlocked(state, "herri")) {
    const herriak = all.filter(
      (entry) =>
        getResidenceTier(entry) === "herri" &&
        haversineDistanceKm(entry.coords, residence.coords) <= (entry.influenceRadiusKm ?? HERRI_RADIUS_KM)
    );
    for (const herri of herriak) {
      byId.set(herri.id, herri);
      const radiusKm = herri.influenceRadiusKm ?? HERRI_RADIUS_KM;
      for (const member of all) {
        if (haversineDistanceKm(herri.coords, member.coords) <= radiusKm) {
          byId.set(member.id, member);
        }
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
    const radiusKm = residence.influenceRadiusKm ?? 5.5;
    return haversineDistanceKm(residence.coords, targetCoords) <= radiusKm;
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
