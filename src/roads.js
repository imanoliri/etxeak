import { haversineKm } from "./geography.js";

export const ROAD_LINK_TOLERANCE_KM = 0.6;
export const ROAD_START_SNAP_KM = 0.25;
export const ROAD_JUNCTION_SNAP_KM = 0.08;

export function projectPointToSegmentKm(point, segFrom, segTo) {
  if (!Array.isArray(point) || !Array.isArray(segFrom) || !Array.isArray(segTo)) {
    return { distanceKm: Infinity, projected: null, t: 0 };
  }
  const lat0 = segFrom[0];
  const latCos = Math.max(0.2, Math.cos((lat0 * Math.PI) / 180));
  const toXY = (c) => [
    (c[1] - segFrom[1]) * 111.32 * latCos,
    (c[0] - segFrom[0]) * 110.574
  ];
  const [px, py] = toXY(point);
  const [bx, by] = toXY(segTo);
  const lenSq = bx * bx + by * by;
  const rawT = lenSq > 1e-12 ? (px * bx + py * by) / lenSq : 0;
  const t = Math.max(0, Math.min(1, rawT));
  const projected = [
    Number((segFrom[0] + (segTo[0] - segFrom[0]) * t).toFixed(5)),
    Number((segFrom[1] + (segTo[1] - segFrom[1]) * t).toFixed(5))
  ];
  return {
    distanceKm: haversineKm(point, projected),
    projected,
    t
  };
}

export function resolveRoadStart(state, coords, options = {}) {
  if (!state || !Array.isArray(coords) || coords.length < 2) {
    return {
      ok: false,
      message: "Choose a valid starting point on one of your etxeak or existing roads."
    };
  }
  const snapKm = options.snapToleranceKm ?? ROAD_START_SNAP_KM;
  const includePlannedRoads = options.includePlannedRoads !== false;

  let best = null;
  const consider = (candidate) => {
    if (!best || candidate.distanceKm < best.distanceKm) {
      best = candidate;
    }
  };

  for (const residence of state?.residences ?? []) {
    if (!Array.isArray(residence?.coords) || residence.coords.length < 2) continue;
    const distanceKm = haversineKm(coords, residence.coords);
    if (distanceKm <= snapKm) {
      consider({
        kind: "etxe",
        residenceId: residence.id,
        label: residence.name,
        coords: [...residence.coords],
        distanceKm
      });
    }
  }

  for (const road of state?.roads ?? []) {
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    for (const ep of [road.from, road.to]) {
      const distanceKm = haversineKm(coords, ep);
      if (distanceKm <= snapKm) {
        consider({
          kind: "road-endpoint",
          roadId: road.id,
          label: "existing road endpoint",
          coords: [...ep],
          distanceKm
        });
      }
    }
  }

  if (includePlannedRoads) {
    for (const project of state?.projects ?? []) {
      if (project?.type !== "road" || !Array.isArray(project?.coords)) continue;
      const distanceKm = haversineKm(coords, project.coords);
      if (distanceKm <= snapKm) {
        consider({
          kind: "road-project",
          projectId: project.id,
          label: "planned road endpoint",
          coords: [...project.coords],
          distanceKm
        });
      }
    }
  }

  // Also allow starting on the interior of an existing road (T-junction)
  if (!best) {
    for (const road of state?.roads ?? []) {
      if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
      const proj = projectPointToSegmentKm(coords, road.from, road.to);
      if (proj.projected && proj.distanceKm <= snapKm) {
        consider({
          kind: "road-junction",
          roadId: road.id,
          label: "existing road junction",
          coords: proj.projected,
          distanceKm: proj.distanceKm
        });
      }
    }
  }

  if (!best) {
    return {
      ok: false,
      message: "Roads must start at an existing etxe or road (cannot start on unconnected ground)."
    };
  }

  return {
    ok: true,
    ...best
  };
}

export function getBuildAnchors(state, options = {}) {
  const { includePlannedRoads = false } = options;
  const anchors = [];
  for (const residence of state?.residences ?? []) {
    if (!Array.isArray(residence?.coords) || residence.coords.length < 2) continue;
    anchors.push({
      kind: "etxe",
      id: residence.id,
      name: residence.name,
      residenceId: residence.id,
      coords: residence.coords
    });
  }

  for (const road of state?.roads ?? []) {
    if (Array.isArray(road?.from) && road.from.length >= 2) {
      anchors.push({
        kind: "road",
        id: `${road.id}-from`,
        roadId: road.id,
        coords: road.from
      });
    }
    if (Array.isArray(road?.to) && road.to.length >= 2) {
      anchors.push({
        kind: "road",
        id: `${road.id}-to`,
        roadId: road.id,
        coords: road.to
      });
    }
  }

  if (includePlannedRoads) {
    for (const project of state?.projects ?? []) {
      if (project?.type !== "road") continue;
      if (!Array.isArray(project?.coords) || project.coords.length < 2) continue;
      anchors.push({
        kind: "road-project",
        id: `${project.id}-to`,
        projectId: project.id,
        coords: project.coords
      });
    }
  }

  return anchors;
}

export function findNearestBuildAnchor(state, coords, options = {}) {
  if (!Array.isArray(coords) || coords.length < 2) return null;

  let bestAnchor = null;
  let bestDistanceKm = Infinity;

  for (const anchor of getBuildAnchors(state, options)) {
    const distance = haversineKm(coords, anchor.coords);
    if (distance < bestDistanceKm) {
      bestDistanceKm = distance;
      bestAnchor = anchor;
    }
  }

  return bestAnchor ? { anchor: bestAnchor, distanceKm: bestDistanceKm } : null;
}

export function isResidenceConnectedToCoords(state, residence, coords, maxDistanceKm = 1.5) {
  if (!residence?.coords || !coords) return false;
  if (haversineKm(residence.coords, coords) <= maxDistanceKm) return true;

  const roads = Array.isArray(state?.roads) ? state.roads : [];
  if (roads.length === 0) return false;

  const nodes = [];
  const edges = [];
  const segmentRefs = [];

  for (let i = 0; i < roads.length; i += 1) {
    const road = roads[i];
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    const fromIdx = nodes.length;
    nodes.push(road.from);
    const toIdx = nodes.length;
    nodes.push(road.to);
    edges.push([fromIdx, toIdx]);
    segmentRefs.push({ fromIdx, toIdx, from: road.from, to: road.to });
  }

  if (nodes.length === 0) return false;

  const adj = Array.from({ length: nodes.length }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      if (haversineKm(nodes[i], nodes[j]) <= ROAD_LINK_TOLERANCE_KM) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
    for (const seg of segmentRefs) {
      if (i === seg.fromIdx || i === seg.toIdx) continue;
      if (projectPointToSegmentKm(nodes[i], seg.from, seg.to).distanceKm <= ROAD_JUNCTION_SNAP_KM) {
        adj[i].push(seg.fromIdx, seg.toIdx);
        adj[seg.fromIdx].push(i);
        adj[seg.toIdx].push(i);
      }
    }
  }

  const visited = new Set();
  const queue = [];

  for (let i = 0; i < nodes.length; i += 1) {
    if (haversineKm(residence.coords, nodes[i]) <= maxDistanceKm) {
      visited.add(i);
      queue.push(i);
    }
  }

  while (queue.length > 0) {
    const idx = queue.shift();
    if (haversineKm(nodes[idx], coords) <= maxDistanceKm) {
      return true;
    }
    for (const next of adj[idx]) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}

export function areStartingEtxeakConnectedByRoad(state, partnerScenario) {
  const startCoords = state?.residences?.[0]?.coords;
  const partnerStart = partnerScenario?.residences?.[0]?.coords ?? partnerScenario?.center;
  const roads = state?.roads;

  if (!startCoords || !partnerStart || !Array.isArray(roads) || roads.length === 0) {
    return false;
  }

  const nodes = [];
  const edges = [];
  const segmentRefs = [];
  for (const road of roads) {
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    const fromIdx = nodes.length;
    nodes.push(road.from);
    const toIdx = nodes.length;
    nodes.push(road.to);
    edges.push([fromIdx, toIdx]);
    segmentRefs.push({ fromIdx, toIdx, from: road.from, to: road.to });
  }

  if (nodes.length === 0) return false;

  const adj = Array.from({ length: nodes.length }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      if (haversineKm(nodes[i], nodes[j]) <= ROAD_LINK_TOLERANCE_KM) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
    for (const seg of segmentRefs) {
      if (i === seg.fromIdx || i === seg.toIdx) continue;
      if (projectPointToSegmentKm(nodes[i], seg.from, seg.to).distanceKm <= ROAD_JUNCTION_SNAP_KM) {
        adj[i].push(seg.fromIdx, seg.toIdx);
        adj[seg.fromIdx].push(i);
        adj[seg.toIdx].push(i);
      }
    }
  }

  const visited = new Set();
  const queue = [];

  for (let i = 0; i < nodes.length; i += 1) {
    if (haversineKm(startCoords, nodes[i]) <= ROAD_LINK_TOLERANCE_KM) {
      visited.add(i);
      queue.push(i);
    }
  }

  while (queue.length > 0) {
    const idx = queue.shift();
    if (haversineKm(nodes[idx], partnerStart) <= ROAD_LINK_TOLERANCE_KM) {
      return true;
    }
    for (const next of adj[idx]) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}
