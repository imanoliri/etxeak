import { STARTING_SCENARIOS } from "./scenarios.js";
import {
  ETXE_WORK_RADIUS_KM,
  getLivingPeople,
  getResidencePopulation,
  haversineKm,
  syncWorkersAfterStructureChange
} from "./simulation.js";
import { areStartingEtxeakConnectedByRoad, resolveRoadStart } from "./roads.js";
import { recordChronicleEvent } from "./chronicles.js";

const ASSET_OCCUPATIONS = {
  field: "Farmer",
  pasture: "Herder",
  forest: "Forestry",
  mine: "Miner"
};

function isOwnedByNeighbor(state, collectionKey, id) {
  return (state?.neighbors ?? []).some((neighbor) =>
    (neighbor?.[collectionKey] ?? []).some((item) => item.id === id)
  );
}

function collectDependentProjects(projects, rootProjectId) {
  const removedIds = new Set([rootProjectId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const project of projects ?? []) {
      if (!removedIds.has(project.id) && project.dependsOnProjectId && removedIds.has(project.dependsOnProjectId)) {
        removedIds.add(project.id);
        changed = true;
      }
    }
  }
  return removedIds;
}

function findOrphanedRoadProjectsAfterRoadRemoval(state, remainingRoads) {
  const testState = {
    ...state,
    roads: remainingRoads,
    projects: [...(state.projects ?? [])]
  };
  const orphanedIds = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    const activePlanned = testState.projects.filter((entry) => !orphanedIds.has(entry.id));
    for (const project of activePlanned) {
      if (project.type !== "road" || !Array.isArray(project.fromCoords)) continue;
      const checkState = { ...testState, projects: activePlanned };
      const startCheck = resolveRoadStart(checkState, project.fromCoords, {
        includePlannedRoads: true,
        snapToleranceKm: 0.08
      });
      if (!startCheck.ok) {
        orphanedIds.add(project.id);
        for (const depId of collectDependentProjects(activePlanned, project.id)) {
          orphanedIds.add(depId);
        }
        changed = true;
      }
    }
  }
  return orphanedIds;
}

export function inspectRoadRemoval(state, roadId, scenarios = STARTING_SCENARIOS) {
  if (!state || !roadId) {
    return { ok: false, message: "Select a road to remove." };
  }
  const road = (state.roads ?? []).find((entry) => entry.id === roadId);
  if (!road) {
    const foreign = isOwnedByNeighbor(state, "roads", roadId);
    return {
      ok: false,
      owned: false,
      message: foreign
        ? "You cannot remove another family's road."
        : "Road segment not found."
    };
  }

  const remainingRoads = (state.roads ?? []).filter((entry) => entry.id !== roadId);
  const simulatedState = { ...state, roads: remainingRoads };
  const consequences = [];

  for (const partner of scenarios ?? []) {
    if (!partner || partner.id === state.scenarioId) continue;
    const wasConnected = areStartingEtxeakConnectedByRoad(state, partner);
    const stillConnected = areStartingEtxeakConnectedByRoad(simulatedState, partner);
    if (wasConnected && !stillConnected) {
      consequences.push(`Severs road link to ${partner.familyName} (trade transport & annual link bonuses).`);
    }
  }

  const orphanedProjectIds = findOrphanedRoadProjectsAfterRoadRemoval(state, remainingRoads);
  if (orphanedProjectIds.size > 0) {
    consequences.push(
      `Cancels ${orphanedProjectIds.size} dependent planned road project${orphanedProjectIds.size === 1 ? "" : "s"} connected only through this segment.`
    );
  }

  if (consequences.length === 0) {
    consequences.push("Updates map connectivity and removes build reach extending solely from this road.");
  }

  return {
    ok: true,
    owned: true,
    kind: "road",
    id: road.id,
    label: `Road (${road.lengthKm ?? "?"} km)`,
    coords: [road.from, road.to],
    orphanedProjectIds: [...orphanedProjectIds],
    consequences
  };
}

export function removeRoad(state, roadId, scenarios = STARTING_SCENARIOS) {
  const inspection = inspectRoadRemoval(state, roadId, scenarios);
  if (!inspection.ok) return inspection;

  state.roads = (state.roads ?? []).filter((entry) => entry.id !== roadId);
  const orphanSet = new Set(inspection.orphanedProjectIds ?? []);
  if (orphanSet.size > 0) {
    state.projects = (state.projects ?? []).filter((entry) => !orphanSet.has(entry.id));
  }

  syncWorkersAfterStructureChange(state);

  const message = `Removed ${inspection.label.toLowerCase()}.`;
  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: "build",
    text: message
  });

  return {
    ok: true,
    message,
    removedId: roadId,
    orphanedProjectIds: inspection.orphanedProjectIds,
    consequences: inspection.consequences
  };
}

export function inspectBuildingDemolition(state, targetKind, targetId) {
  if (!state || !targetKind || !targetId) {
    return { ok: false, message: "Select a building or project to demolish." };
  }

  if (targetKind === "residence") {
    const residence = (state.residences ?? []).find((entry) => entry.id === targetId);
    if (!residence) {
      const foreign = isOwnedByNeighbor(state, "residences", targetId);
      return {
        ok: false,
        owned: false,
        message: foreign
          ? "You cannot demolish another family's etxe."
          : "Etxe not found."
      };
    }
    if ((state.residences ?? []).length <= 1) {
      return {
        ok: false,
        owned: true,
        blocked: true,
        kind: "residence",
        id: residence.id,
        label: residence.name,
        coords: residence.coords,
        message: "Cannot demolish your family's last remaining etxe."
      };
    }
    const pop = getResidencePopulation(state, residence.id);
    if (pop > 0) {
      return {
        ok: false,
        owned: true,
        blocked: true,
        kind: "residence",
        id: residence.id,
        label: residence.name,
        coords: residence.coords,
        message: `${residence.name} still houses ${pop} living resident${pop === 1 ? "" : "s"}. Relocate them before demolishing.`
      };
    }
    return {
      ok: true,
      owned: true,
      blocked: false,
      kind: "residence",
      id: residence.id,
      label: residence.name,
      coords: residence.coords,
      consequences: [
        `Permanently removes ${residence.name} and its ${ETXE_WORK_RADIUS_KM} km resident work radius.`
      ]
    };
  }

  if (targetKind === "asset") {
    const asset = (state.assets ?? []).find((entry) => entry.id === targetId);
    if (!asset) {
      const foreign = isOwnedByNeighbor(state, "assets", targetId);
      return {
        ok: false,
        owned: false,
        message: foreign
          ? "You cannot demolish another family's building."
          : "Building not found."
      };
    }

    const consequences = [];
    const role = ASSET_OCCUPATIONS[asset.type];
    if (role) {
      const affectedWorkers = getLivingPeople(state).filter((person) => {
        if (person.occupation !== role && !(person.occupation === "Auto" && person.autoOccupation === role)) {
          return false;
        }
        const home = (state.residences ?? []).find((r) => r.id === person.residenceId);
        return home && haversineKm(home.coords, asset.coords) <= ETXE_WORK_RADIUS_KM;
      });
      if (affectedWorkers.length > 0) {
        consequences.push(
          `Interrupts ${role} work for ${affectedWorkers.length} nearby worker${affectedWorkers.length === 1 ? "" : "s"} (Auto workers will reassign).`
        );
      }
    }
    if (asset.type === "port") {
      consequences.push("Removes sea-trade transport fee waivers and future annual port gold from this port.");
    }
    if (asset.type === "field" && asset.state?.sown) {
      consequences.push("Destroys the currently sown crop on this field.");
    }
    if (consequences.length === 0) {
      consequences.push(`Permanently removes ${asset.name}.`);
    }

    return {
      ok: true,
      owned: true,
      blocked: false,
      kind: "asset",
      id: asset.id,
      label: asset.name,
      coords: asset.coords,
      consequences
    };
  }

  if (targetKind === "project") {
    const project = (state.projects ?? []).find((entry) => entry.id === targetId);
    if (!project) {
      const foreign = isOwnedByNeighbor(state, "projects", targetId);
      return {
        ok: false,
        owned: false,
        message: foreign
          ? "You cannot cancel another family's project."
          : "Project not found."
      };
    }

    const depIds = collectDependentProjects(state.projects ?? [], project.id);
    const consequences = [];
    if (depIds.size > 1) {
      consequences.push(
        `Also cancels ${depIds.size - 1} dependent chained road stage${depIds.size - 1 === 1 ? "" : "s"}.`
      );
    }
    consequences.push(`Cancels ${project.name} (${project.progress}/${project.workRequired} work done).`);

    return {
      ok: true,
      owned: true,
      blocked: false,
      kind: "project",
      id: project.id,
      label: project.name,
      coords: project.fromCoords ? [project.fromCoords, project.coords] : project.coords,
      dependentProjectIds: [...depIds],
      consequences
    };
  }

  return { ok: false, message: "Unsupported demolition target." };
}

export function demolishBuilding(state, targetKind, targetId) {
  const inspection = inspectBuildingDemolition(state, targetKind, targetId);
  if (!inspection.ok) return inspection;

  if (targetKind === "residence") {
    const removedRes = (state.residences ?? []).find((entry) => entry.id === targetId);
    const removedHouseholdIds = new Set((removedRes?.households ?? []).map((hh) => hh?.id).filter(Boolean));
    state.residences = (state.residences ?? []).filter((entry) => entry.id !== targetId);
    for (const residence of state.residences ?? []) {
      if (residence.managedByCenterId === targetId) {
        delete residence.managedByCenterId;
      }
    }
    for (const person of state.people ?? []) {
      if (person.headOfResidenceId === targetId) {
        person.headOfResidenceId = null;
      }
      if (person.headOfHouseholdId && removedHouseholdIds.has(person.headOfHouseholdId)) {
        person.headOfHouseholdId = null;
      }
      if (person.householdId && removedHouseholdIds.has(person.householdId)) {
        person.householdId = null;
      }
    }
  } else if (targetKind === "asset") {
    state.assets = (state.assets ?? []).filter((entry) => entry.id !== targetId);
  } else if (targetKind === "project") {
    const removeIds = new Set(inspection.dependentProjectIds ?? [targetId]);
    state.projects = (state.projects ?? []).filter((entry) => !removeIds.has(entry.id));
  }

  syncWorkersAfterStructureChange(state);

  const verb = targetKind === "project" ? "Cancelled project" : "Demolished";
  const message = `${verb}: ${inspection.label}.`;
  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: "build",
    text: message
  });

  return {
    ok: true,
    message,
    removedId: targetId,
    consequences: inspection.consequences
  };
}
