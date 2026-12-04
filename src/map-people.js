import { WORK_AGE, getLivingPeople } from "./simulation.js";

export const BABY_MAX_AGE = 3;

const ETXE_RING_LAT_RADIUS = 0.0024;
const ETXE_RING_LON_RADIUS = 0.0033;
const WORKSITE_LAT_RADIUS = 0.0014;
const WORKSITE_LON_RADIUS = 0.002;
const SINGLE_WORKER_LAT_OFFSET = 0.001;
const SINGLE_WORKER_LON_OFFSET = 0.0014;

const KIND_SORT_ORDER = {
  worker: 0,
  idle: 1,
  child: 2,
  baby: 3
};

function compareGroupEntries(a, b) {
  const kindDelta = (KIND_SORT_ORDER[a.kind] ?? 9) - (KIND_SORT_ORDER[b.kind] ?? 9);
  if (kindDelta !== 0) return kindDelta;
  if (b.person.age !== a.person.age) return b.person.age - a.person.age;
  return a.person.id.localeCompare(b.person.id);
}

function buildActivityByWorkerId(seasonSummary) {
  const byWorker = new Map();
  for (const activity of seasonSummary?.activities ?? []) {
    if (!Array.isArray(activity?.coords) || activity.coords.length < 2) continue;
    for (const workerId of activity.workerIds ?? []) {
      if (!byWorker.has(workerId)) {
        byWorker.set(workerId, activity);
      }
    }
  }
  return byWorker;
}

function computeGroupOffsetCoords(anchorCoords, anchorType, index, total, referenceCoords = null) {
  const [baseLat, baseLon] = anchorCoords;
  if (anchorType === "etxe") {
    const ringIndex = Math.floor(index / 8);
    const itemsInRing = ringIndex === 0 ? Math.min(8, total) : total - 8;
    const slotInRing = ringIndex === 0 ? index : index - 8;
    const step = (2 * Math.PI) / Math.max(1, itemsInRing);
    const angle = -Math.PI / 2 + slotInRing * step + (ringIndex > 0 ? step * 0.5 : 0);
    const scale = ringIndex === 0 ? 1 : 1.6;
    return [
      Number((baseLat + Math.sin(angle) * ETXE_RING_LAT_RADIUS * scale).toFixed(6)),
      Number((baseLon + Math.cos(angle) * ETXE_RING_LON_RADIUS * scale).toFixed(6))
    ];
  }

  if (total === 1) {
    if (Array.isArray(referenceCoords) && referenceCoords.length >= 2) {
      const dLat = baseLat - referenceCoords[0];
      const dLon = baseLon - referenceCoords[1];
      if (Math.abs(dLat) > 1e-6 || Math.abs(dLon) > 1e-6) {
        const angle = Math.atan2(dLat, dLon);
        return [
          Number((baseLat + Math.sin(angle) * SINGLE_WORKER_LAT_OFFSET).toFixed(6)),
          Number((baseLon + Math.cos(angle) * SINGLE_WORKER_LON_OFFSET).toFixed(6))
        ];
      }
    }
    return [
      Number((baseLat + SINGLE_WORKER_LAT_OFFSET).toFixed(6)),
      Number((baseLon + SINGLE_WORKER_LON_OFFSET).toFixed(6))
    ];
  }

  const step = (2 * Math.PI) / total;
  const angle = Math.PI / 4 + index * step;
  return [
    Number((baseLat + Math.sin(angle) * WORKSITE_LAT_RADIUS).toFixed(6)),
    Number((baseLon + Math.cos(angle) * WORKSITE_LON_RADIUS).toFixed(6))
  ];
}

export function getMapPeoplePlacements(state, seasonSummary = null) {
  if (!state) return [];

  const activityByWorkerId = buildActivityByWorkerId(seasonSummary);
  const residencesById = new Map((state.residences ?? []).map((entry) => [entry.id, entry]));
  const groups = new Map();

  for (const person of getLivingPeople(state)) {
    const residence = residencesById.get(person.residenceId) ?? state.residences?.[0] ?? null;
    if (!residence) continue;

    const activity = activityByWorkerId.get(person.id) ?? null;
    let kind = "idle";
    if (person.age < BABY_MAX_AGE) {
      kind = "baby";
    } else if (person.age < WORK_AGE) {
      kind = "child";
    } else if (person.occupation !== "Unassigned" && activity) {
      kind = "worker";
    }

    let anchorType = "etxe";
    let anchorKey = `etxe:${residence.id}`;
    let anchorCoords = residence.coords;
    let locationLabel = residence.name;
    let statusText =
      kind === "baby"
        ? `Baby at ${residence.name}`
        : kind === "child"
          ? `Child at ${residence.name}`
          : person.occupation === "Unassigned"
            ? `Unassigned at ${residence.name}`
            : `${person.occupation} (at ${residence.name})`;

    if (kind === "worker" && activity) {
      anchorType = activity.targetType ?? "asset";
      anchorCoords = activity.coords;
      anchorKey = `${anchorType}:${activity.targetId ?? activity.label}:${activity.coords.join(",")}`;
      locationLabel = activity.label;
      statusText = `Working at ${activity.label}`;
    }

    if (!groups.has(anchorKey)) {
      groups.set(anchorKey, {
        anchorType,
        anchorCoords,
        entries: []
      });
    }

    groups.get(anchorKey).entries.push({
      person,
      kind,
      residence,
      anchorType,
      locationLabel,
      statusText
    });
  }

  const placements = [];
  for (const group of groups.values()) {
    group.entries.sort(compareGroupEntries);
    const total = group.entries.length;
    group.entries.forEach((entry, index) => {
      placements.push({
        ...entry,
        coords: computeGroupOffsetCoords(
          group.anchorCoords,
          group.anchorType,
          index,
          total,
          entry.residence?.coords ?? null
        )
      });
    });
  }

  return placements;
}
