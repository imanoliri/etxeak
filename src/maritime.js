// Pure-domain Era 4 maritime domain: Shipyards at Chartered Ports, Ship Classes,
// Oceanic Routes, and Americas Victory (#13). Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";
import { isPortChartered } from "./settlements.js";
import { isResidenceConnectedToCoords } from "./roads.js";

export const SHIP_CLASSES = Object.freeze({
  txalupa: {
    id: "txalupa",
    label: "Txalupa",
    minEra: 4,
    cost: { wood: 12, iron: 2, gold: 4 },
    crew: 2,
    summary: "Agile coastal boat for Bay of Biscay Coastal Whaling."
  },
  nao: {
    id: "nao",
    label: "Nao",
    minEra: 4,
    cost: { wood: 24, iron: 6, tools: 2, gold: 12 },
    crew: 4,
    summary: "Deep-water carrack for Iceland, Americas, and Terra Nova."
  },
  galeon: {
    id: "galeon",
    label: "Galeón",
    minEra: 4,
    cost: { wood: 36, iron: 10, tools: 4, gold: 22 },
    crew: 6,
    summary: "Heavy ocean vessel capable of Terra Nova and Circumnavigation."
  }
});

export const EXPEDITION_ROUTES = Object.freeze({
  "coastal-whaling": {
    id: "coastal-whaling",
    label: "Coastal Whaling",
    minEra: 4,
    allowedShipClasses: ["txalupa", "nao", "galeon"],
    durationSeasons: 2,
    supplyCostGold: 2,
    rewardFood: 14,
    rewardGold: 6,
    rewardRenown: 3,
    hardRequiresAmericas: false,
    triggersVictory: false,
    summary: "Biscay coastal whaling expedition (2 seasons): +14 food, +6 gold, +3 Renown."
  },
  iceland: {
    id: "iceland",
    label: "Iceland Voyage",
    minEra: 4,
    allowedShipClasses: ["nao", "galeon"],
    durationSeasons: 4,
    supplyCostGold: 6,
    rewardFood: 6,
    rewardGold: 16,
    rewardRenown: 8,
    hardRequiresAmericas: false,
    triggersVictory: false,
    summary: "North Atlantic crossing (4 seasons, Nao+): +6 food, +16 gold, +8 Renown."
  },
  americas: {
    id: "americas",
    label: "Voyage to the Americas",
    minEra: 4,
    allowedShipClasses: ["nao", "galeon"],
    durationSeasons: 6,
    supplyCostGold: 12,
    rewardFood: 8,
    rewardGold: 30,
    rewardRenown: 25,
    hardRequiresAmericas: false,
    triggersVictory: true,
    summary: "Transatlantic crossing (6 seasons, Nao+): 1st completion triggers Dynasty Victory + unlocks Terra Nova & Circumnavigation."
  },
  "terra-nova": {
    id: "terra-nova",
    label: "Terra Nova Station",
    minEra: 4,
    allowedShipClasses: ["nao", "galeon"],
    durationSeasons: 5,
    supplyCostGold: 10,
    rewardFood: 24,
    rewardGold: 20,
    rewardRenown: 12,
    hardRequiresAmericas: true,
    triggersVictory: false,
    summary: "Post-Victory Newfoundland Basque station (5 seasons, Nao+): +24 food, +20 gold, +12 Renown."
  },
  circumnavigation: {
    id: "circumnavigation",
    label: "Circumnavigation",
    minEra: 4,
    allowedShipClasses: ["galeon"],
    durationSeasons: 8,
    supplyCostGold: 20,
    rewardFood: 6,
    rewardGold: 45,
    rewardRenown: 40,
    hardRequiresAmericas: true,
    triggersVictory: false,
    summary: "Post-Victory global voyage (8 seasons, Galeón): +6 food, +45 gold, +40 Renown."
  }
});

export function ensureMaritimeState(state) {
  if (!state) return null;
  state.stores ??= {};
  state.stores.gold = Math.max(0, Math.trunc(state.stores.gold ?? 0));
  state.stores.iron = Math.max(0, Math.trunc(state.stores.iron ?? 0));
  state.stores.tools = Math.max(0, Math.trunc(state.stores.tools ?? 0));
  state.stores.renown = Math.max(0, Math.trunc(state.stores.renown ?? 0));
  state.maritime ??= {};
  if (!Array.isArray(state.maritime.ships)) state.maritime.ships = [];
  if (!Array.isArray(state.maritime.expeditions)) state.maritime.expeditions = [];
  if (!state.maritime.completedByRoute || typeof state.maritime.completedByRoute !== "object") {
    state.maritime.completedByRoute = {};
  }
  state.maritime.victoryAchieved = Boolean(state.maritime.victoryAchieved);
  state.maritime.victoryYear ??= null;
  state.maritime.keepPlaying = Boolean(state.maritime.keepPlaying);
  state.counters ??= {};
  state.counters.ship ??= state.maritime.ships.length + 1;
  state.counters.expedition ??= state.maritime.expeditions.length + 1;
  return state.maritime;
}

export function getCharteredPorts(state) {
  if (!state || !isFeatureUnlocked(state, "gold")) return [];
  return (state.assets ?? []).filter(
    (asset) =>
      asset.type === "port" &&
      isPortChartered(state, asset, { isRoadConnected: isResidenceConnectedToCoords })
  );
}

export function hasUnlockedAmericas(state) {
  return (state?.maritime?.completedByRoute?.americas ?? 0) >= 1;
}

export function buildShip(state, classId, portAssetId = null) {
  if (!state) return { ok: false, message: "No active campaign." };
  ensureMaritimeState(state);
  if (!isFeatureUnlocked(state, "ships")) {
    return { ok: false, message: "Ocean shipyards unlock in Era 4 (1350+)." };
  }
  const shipDef = SHIP_CLASSES[classId];
  if (!shipDef) {
    return { ok: false, message: "Unknown ship class." };
  }
  const charteredPorts = getCharteredPorts(state);
  if (charteredPorts.length === 0) {
    return {
      ok: false,
      message: "Shipbuilding requires a Chartered Port (build a Port inside Hiri reach with Port Charter active)."
    };
  }
  const port = portAssetId
    ? charteredPorts.find((entry) => entry.id === portAssetId)
    : charteredPorts[0];
  if (!port) {
    return { ok: false, message: "Selected port is not chartered by an active Hiri Port Charter." };
  }

  for (const [resource, needed] of Object.entries(shipDef.cost)) {
    if ((state.stores?.[resource] ?? 0) < needed) {
      return {
        ok: false,
        message: `Need ${needed} ${resource} (have ${state.stores?.[resource] ?? 0}) to build a ${shipDef.label}.`
      };
    }
  }

  for (const [resource, needed] of Object.entries(shipDef.cost)) {
    state.stores[resource] -= needed;
  }

  const seq = state.counters.ship++;
  const ship = {
    id: `ship-${seq}`,
    classId: shipDef.id,
    label: `${shipDef.label} #${seq}`,
    portAssetId: port.id,
    portName: port.name,
    builtYear: state.date.year,
    status: "docked",
    expeditionId: null
  };
  state.maritime.ships.push(ship);

  return {
    ok: true,
    ship,
    message: `Launched ${ship.label} at Chartered Port ${port.name}.`
  };
}

export function canLaunchExpedition(state, routeId, shipId) {
  if (!state) return { ok: false, reason: "No active campaign." };
  ensureMaritimeState(state);
  if (!isFeatureUnlocked(state, "expeditions")) {
    return { ok: false, reason: "Oceanic expeditions unlock in Era 4 (1350+)." };
  }
  const route = EXPEDITION_ROUTES[routeId];
  if (!route) return { ok: false, reason: "Unknown expedition route." };
  if (route.hardRequiresAmericas && !hasUnlockedAmericas(state)) {
    return {
      ok: false,
      reason: "Complete a Voyage to the Americas first to unlock Terra Nova and Circumnavigation."
    };
  }

  const ship = state.maritime.ships.find((entry) => entry.id === shipId);
  if (!ship) return { ok: false, reason: "Build a ship first." };
  if (ship.status !== "docked") return { ok: false, reason: `${ship.label} is already at sea.` };
  if (!route.allowedShipClasses.includes(ship.classId)) {
    return {
      ok: false,
      reason: `${route.label} requires ${route.allowedShipClasses.map((c) => SHIP_CLASSES[c]?.label ?? c).join(" or ")}.`
    };
  }
  if ((state.stores?.gold ?? 0) < route.supplyCostGold) {
    return {
      ok: false,
      reason: `Need ${route.supplyCostGold} gold to provision ${route.label}.`
    };
  }
  const adults = (state.people ?? []).filter((person) => person.alive && person.age >= 12).length;
  const requiredCrew = SHIP_CLASSES[ship.classId]?.crew ?? 2;
  if (adults < requiredCrew) {
    return {
      ok: false,
      reason: `Need at least ${requiredCrew} working-age family members to crew ${ship.label}.`
    };
  }

  return { ok: true, ship, route };
}

export function launchExpedition(state, routeId, shipId) {
  const check = canLaunchExpedition(state, routeId, shipId);
  if (!check.ok) {
    return { ok: false, message: check.reason };
  }

  const { ship, route } = check;
  state.stores.gold -= route.supplyCostGold;
  const expId = `exp-${state.counters.expedition++}`;
  ship.status = "at-sea";
  ship.expeditionId = expId;

  const expedition = {
    id: expId,
    routeId: route.id,
    label: route.label,
    shipId: ship.id,
    shipLabel: ship.label,
    portName: ship.portName,
    departedYear: state.date.year,
    remainingSeasons: route.durationSeasons,
    totalSeasons: route.durationSeasons
  };
  state.maritime.expeditions.push(expedition);

  return {
    ok: true,
    expedition,
    message: `${ship.label} departed ${ship.portName} on ${route.label} (${route.durationSeasons} seasons).`
  };
}

export function resolveExpeditionsSeason(state, messages = [], onEvent = null) {
  if (!state) return { completed: [], victoryTriggered: false };
  ensureMaritimeState(state);
  if (!isFeatureUnlocked(state, "expeditions") || state.maritime.expeditions.length === 0) {
    return { completed: [], victoryTriggered: false };
  }

  const completed = [];
  const remaining = [];
  let victoryTriggered = false;

  for (const expedition of state.maritime.expeditions) {
    expedition.remainingSeasons -= 1;
    if (expedition.remainingSeasons > 0) {
      remaining.push(expedition);
      continue;
    }

    const route = EXPEDITION_ROUTES[expedition.routeId];
    const ship = state.maritime.ships.find((entry) => entry.id === expedition.shipId);
    if (ship) {
      ship.status = "docked";
      ship.expeditionId = null;
    }

    if (route) {
      state.stores.food += route.rewardFood;
      state.stores.gold += route.rewardGold;
      state.stores.renown += route.rewardRenown;
      state.maritime.completedByRoute[route.id] =
        (state.maritime.completedByRoute[route.id] ?? 0) + 1;

      const msg = `${expedition.shipLabel} returned from ${route.label}: +${route.rewardFood} food, +${route.rewardGold} gold, +${route.rewardRenown} Renown.`;
      messages.push(msg);
      onEvent?.(msg, route, expedition);
      completed.push({ expedition, route });

      if (route.triggersVictory && !state.maritime.victoryAchieved) {
        state.maritime.victoryAchieved = true;
        state.maritime.victoryYear = state.date.year;
        state.maritime.keepPlaying = false;
        victoryTriggered = true;
        const victoryMsg = `${state.familyName} completed the first Basque crossing to the Americas in ${state.date.year} — Dynasty Victory! Terra Nova and Circumnavigation are now unlocked.`;
        messages.push(victoryMsg);
        onEvent?.(victoryMsg, route, expedition);
      }
    }
  }

  state.maritime.expeditions = remaining;
  return { completed, victoryTriggered };
}

export function continueAfterVictory(state) {
  if (!state?.maritime) return false;
  state.maritime.keepPlaying = true;
  return true;
}
