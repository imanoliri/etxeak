import { WORK_AGE, getLivingPeople, previewAutoOccupationDetails } from "./simulation.js";

export const BABY_MAX_AGE = 3;
export const ETXE_REVOLVER_SLOTS = 8;

const ETXE_CENTER_OFFSET = [0, 0];
const WORKSITE_CENTER_OFFSET = [-4, -4];
export const ETXE_REVOLVER_RADIUS_PX = 31;
export const ETXE_OUTER_RADIUS_PX = 50;
export const MARKER_FULL_SCALE_ZOOM = 13;
export const MIN_MARKER_SCALE = 0.44;
export const MARKER_SCALE_STEP_PER_ZOOM = 0.14;

/**
 * Compute uniform visual scale factor for map markers by Leaflet zoom level.
 * Preserves full screen-pixel marker sizes at zoom >= 13 and shrinks smoothly on zoom-out.
 */
export function computeMarkerScaleForZoom(zoom) {
  const numericZoom = Number(zoom);
  if (!Number.isFinite(numericZoom) || numericZoom >= MARKER_FULL_SCALE_ZOOM) {
    return 1;
  }
  const scaled = 1 - (MARKER_FULL_SCALE_ZOOM - numericZoom) * MARKER_SCALE_STEP_PER_ZOOM;
  return Math.round(Math.max(MIN_MARKER_SCALE, Math.min(1, scaled)) * 1000) / 1000;
}

// Clock-ordered 45-degree chambers around the etxe, filling the bottom 6:00 slot (by the capacity pill) last.
const ETXE_REVOLVER_ANGLES = [
  -Math.PI / 2,
  -Math.PI / 4,
  0,
  Math.PI / 4,
  (3 * Math.PI) / 4,
  Math.PI,
  -(3 * Math.PI) / 4,
  Math.PI / 2
];

// Tight corner-shoulder pixel slots attached directly to a worked site marker.
const WORKSITE_SLOTS_PX = [
  [10, -17],
  [-18, -17],
  [16, -2],
  [-24, -2],
  [10, 12],
  [-18, 12]
];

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

function computeGroupOffsetPx(anchorType, index, total) {
  if (anchorType === "etxe") {
    const [cx, cy] = ETXE_CENTER_OFFSET;
    if (index < ETXE_REVOLVER_SLOTS) {
      const angle = ETXE_REVOLVER_ANGLES[index];
      return [
        Math.round(cx + Math.cos(angle) * ETXE_REVOLVER_RADIUS_PX),
        Math.round(cy + Math.sin(angle) * ETXE_REVOLVER_RADIUS_PX)
      ];
    }
    const outerCount = Math.max(1, total - ETXE_REVOLVER_SLOTS);
    const outerIndex = index - ETXE_REVOLVER_SLOTS;
    const angle = -Math.PI / 2 + Math.PI / 8 + (outerIndex * 2 * Math.PI) / outerCount;
    return [
      Math.round(cx + Math.cos(angle) * ETXE_OUTER_RADIUS_PX),
      Math.round(cy + Math.sin(angle) * ETXE_OUTER_RADIUS_PX)
    ];
  }

  if (index < WORKSITE_SLOTS_PX.length) {
    return [...WORKSITE_SLOTS_PX[index]];
  }
  const [cx, cy] = WORKSITE_CENTER_OFFSET;
  const extraCount = Math.max(1, total - WORKSITE_SLOTS_PX.length);
  const angle = ((index - WORKSITE_SLOTS_PX.length) * 2 * Math.PI) / extraCount;
  return [
    Math.round(cx + Math.cos(angle) * 20),
    Math.round(cy + Math.sin(angle) * 20)
  ];
}

export function getMapPeoplePlacements(state, seasonSummary = null) {
  if (!state) return [];

  const activityByWorkerId = buildActivityByWorkerId(seasonSummary);
  const autoDetails = previewAutoOccupationDetails(state);
  const autoPreview = autoDetails.effectiveOccupations;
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
    const plannedSite = autoDetails.siteAssignments?.get(person.id) ?? null;
    let statusText =
      kind === "baby"
        ? `Baby at ${residence.name}`
        : kind === "child"
          ? `Child at ${residence.name}`
          : person.occupation === "Auto"
            ? (() => {
                const planned = autoPreview.get(person.id) ?? person.autoOccupation;
                if (plannedSite) return `Auto (${planned} → ${plannedSite.targetName}) at ${residence.name}`;
                return planned ? `Auto (${planned}) at ${residence.name}` : `Auto (awaiting work) at ${residence.name}`;
              })()
            : person.occupation === "Unassigned"
              ? `Unassigned at ${residence.name}`
              : plannedSite
                ? `${person.occupation} (→ ${plannedSite.targetName}) at ${residence.name}`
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
        slot: index,
        coords: [...group.anchorCoords],
        offsetPx: computeGroupOffsetPx(group.anchorType, index, total)
      });
    });
  }

  return placements;
}
