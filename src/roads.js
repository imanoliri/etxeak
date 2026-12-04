import { haversineKm } from "./geography.js";

export const ROAD_LINK_TOLERANCE_KM = 0.6;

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

  for (let i = 0; i < roads.length; i += 1) {
    const road = roads[i];
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    const fromIdx = nodes.length;
    nodes.push(road.from);
    const toIdx = nodes.length;
    nodes.push(road.to);
    edges.push([fromIdx, toIdx]);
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
  for (const road of roads) {
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    const fromIdx = nodes.length;
    nodes.push(road.from);
    const toIdx = nodes.length;
    nodes.push(road.to);
    edges.push([fromIdx, toIdx]);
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
