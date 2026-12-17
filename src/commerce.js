import { findNearestResidence, hasCompletedPort, haversineKm } from "./simulation.js";
import { ensureLivestockState, receiveLivestock, removeLivestock } from "./livestock.js";
import { areStartingEtxeakConnectedByRoad } from "./roads.js";
import { recordChronicleEvent } from "./chronicles.js";

export const TRADE_DISTANCE_STEP_KM = 50;
export const TRADE_BATCH_MAX = 8;
export const RESOURCE_VALUES = Object.freeze({
  food: 1,
  wood: 2,
  stone: 3,
  livestock: 3,
  iron: 4,
  tools: 6,
  gold: 10
});
export const TRADEABLE_RESOURCES = Object.keys(RESOURCE_VALUES);

const RESOURCE_LABELS = {
  food: "Food",
  wood: "Wood",
  stone: "Stone",
  livestock: "Livestock",
  iron: "Iron",
  tools: "Tools",
  gold: "Gold"
};

const PRODUCED_BY_ASSET = {
  field: ["food"],
  fishery: ["food"],
  forest: ["wood"],
  pasture: ["food", "livestock"],
  mine: ["stone"],
  ironMine: ["iron"],
  smithy: ["tools"],
  port: ["gold"]
};

export function getResourceLabel(resource) {
  return RESOURCE_LABELS[resource] ?? resource;
}

export function getResourceValue(resource) {
  return RESOURCE_VALUES[resource] ?? null;
}

export function getScenarioProducedResources(scenario) {
  const produced = new Set();

  for (const asset of scenario?.assets ?? []) {
    if (asset?.completed === false) continue;
    for (const resource of PRODUCED_BY_ASSET[asset.type] ?? []) {
      if (RESOURCE_VALUES[resource]) produced.add(resource);
    }
  }
  if ((scenario?.stores?.gold ?? 0) > 0) {
    produced.add("gold");
  }

  return TRADEABLE_RESOURCES.filter((resource) => produced.has(resource));
}

export function getTradeDistanceKm(state, partnerScenario) {
  if (!state) return Infinity;
  const partnerPoints = Array.isArray(partnerScenario?.residences) && partnerScenario.residences.length > 0
    ? partnerScenario.residences.map((residence) => residence.coords)
    : partnerScenario?.center
      ? [partnerScenario.center]
      : [];
  if (partnerPoints.length === 0) return Infinity;

  let bestDistance = Infinity;
  for (const point of partnerPoints) {
    const nearest = findNearestResidence(state, point);
    const distance = nearest
      ? nearest.distanceKm
      : haversineKm(state.residences?.[0]?.coords ?? point, point);
    if (distance < bestDistance) bestDistance = distance;
  }
  return bestDistance;
}

export function getTransportFoodCost(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return Infinity;
  return Math.ceil(distanceKm / TRADE_DISTANCE_STEP_KM);
}

function resolvePartnerTarget(state, partnerScenario) {
  const liveNeighbor = Array.isArray(state?.neighbors)
    ? state.neighbors.find((entry) => entry.scenarioId === partnerScenario?.id) ?? null
    : null;
  const partnerStores = partnerScenario?.stores ?? liveNeighbor?.stores ?? null;
  const useLiveLivestock =
    Boolean(liveNeighbor && Array.isArray(liveNeighbor.livestock)) &&
    (!partnerScenario?.stores || partnerScenario.stores === liveNeighbor.stores);
  return { liveNeighbor, partnerStores, useLiveLivestock };
}

function settlePartnerInventory(
  state,
  partnerScenario,
  giveResource,
  giveAmount,
  receiveResource,
  receiveAmount
) {
  const { liveNeighbor, partnerStores, useLiveLivestock } = resolvePartnerTarget(
    state,
    partnerScenario
  );
  if (!partnerStores) return;

  if (giveResource === "livestock" && useLiveLivestock) {
    receiveLivestock(liveNeighbor, giveAmount);
  } else {
    partnerStores[giveResource] = (partnerStores[giveResource] ?? 0) + giveAmount;
  }

  if (receiveResource === "gold") {
    partnerStores.gold = Math.max(0, (partnerStores.gold ?? 0) - receiveAmount);
  } else if (receiveResource === "livestock" && useLiveLivestock) {
    removeLivestock(liveNeighbor, Math.min(receiveAmount, liveNeighbor.livestock.length));
  } else if (partnerStores[receiveResource] != null) {
    partnerStores[receiveResource] = Math.max(
      0,
      partnerStores[receiveResource] - receiveAmount
    );
  }
}

export function getTradeYearsWithFamily(state, partnerScenarioId) {
  const years = state?.commerce?.tradeYearsByPartner?.[partnerScenarioId];
  if (Array.isArray(years)) return new Set(years).size;
  if (typeof years === "number" && Number.isFinite(years)) return Math.max(0, Math.trunc(years));
  return 0;
}

export function getTradeQuote(
  state,
  partnerScenario,
  giveResource,
  receiveResource,
  batchCount = 1
) {
  if (!state || !partnerScenario) {
    return { ok: false, message: "Trade partner unavailable." };
  }

  if (partnerScenario.id === state.scenarioId) {
    return { ok: false, message: "You cannot trade with your own family." };
  }

  const giveValue = getResourceValue(giveResource);
  const receiveValue = getResourceValue(receiveResource);
  if (!giveValue || !receiveValue) {
    return { ok: false, message: "That resource has no commerce value." };
  }

  if (giveResource === receiveResource) {
    return { ok: false, message: "Choose two different resources." };
  }

  const produced = getScenarioProducedResources(partnerScenario);
  if (!produced.includes(receiveResource)) {
    return {
      ok: false,
      message:
        partnerScenario.familyName +
        " does not produce " +
        getResourceLabel(receiveResource).toLowerCase() +
        "."
    };
  }

  const normalizedBatchCount = Number(batchCount);
  if (!Number.isInteger(normalizedBatchCount) || normalizedBatchCount < 1) {
    return { ok: false, message: "Choose a valid trade amount." };
  }

  const { partnerStores } = resolvePartnerTarget(state, partnerScenario);
  if (receiveResource === "gold" && partnerStores) {
    const partnerGold = partnerStores.gold ?? 0;
    if (partnerGold < normalizedBatchCount) {
      return {
        ok: false,
        message:
          partnerScenario.familyName +
          " has only " +
          partnerGold +
          " gold available."
      };
    }
  }

  const targetValue = receiveValue * normalizedBatchCount;
  const giveAmount = Math.ceil(targetValue / giveValue);
  const giveValuePaid = giveAmount * giveValue;
  const distanceKm = getTradeDistanceKm(state, partnerScenario);
  const normalTransportFoodCost = getTransportFoodCost(distanceKm);
  const playerHasPort = hasCompletedPort(state);
  const partnerHasPort = hasCompletedPort(partnerScenario);
  const seaTradeFree = playerHasPort && partnerHasPort;
  const roadTradeFree = areStartingEtxeakConnectedByRoad(state, partnerScenario);
  const foodTradeFree = receiveResource === "food";
  const transportFoodCost = seaTradeFree || roadTradeFree || foodTradeFree ? 0 : normalTransportFoodCost;
  const requiredFood = transportFoodCost + (giveResource === "food" ? giveAmount : 0);

  return {
    ok: true,
    targetValue,
    giveAmount,
    giveValue,
    giveValuePaid,
    receiveAmount: normalizedBatchCount,
    batchCount: normalizedBatchCount,
    receiveValue,
    distanceKm,
    normalTransportFoodCost,
    transportFoodCost,
    playerHasPort,
    partnerHasPort,
    seaTradeFree,
    roadTradeFree,
    foodTradeFree,
    requiredFood,
    overpayValue: giveValuePaid - targetValue
  };
}

export function tradeWithFamily(
  state,
  partnerScenario,
  giveResource,
  receiveResource,
  batchCount = 1
) {
  ensureLivestockState(state);
  const quote = getTradeQuote(
    state,
    partnerScenario,
    giveResource,
    receiveResource,
    batchCount
  );
  if (!quote.ok) return quote;

  const giveAvailable = state.stores[giveResource] ?? 0;
  const foodAvailable = state.stores.food ?? 0;

  if (giveResource === "food") {
    if (foodAvailable < quote.requiredFood) {
      return {
        ok: false,
        message:
          "Need " +
          quote.requiredFood +
          " food: " +
          quote.giveAmount +
          " for the exchange and " +
          quote.transportFoodCost +
          " for transport."
      };
    }
  } else {
    if (giveAvailable < quote.giveAmount) {
      return {
        ok: false,
        message:
          "Need " +
          quote.giveAmount +
          " " +
          getResourceLabel(giveResource).toLowerCase() +
          " for this trade."
      };
    }
    if (foodAvailable < quote.transportFoodCost) {
      return {
        ok: false,
        message: "Need " + quote.transportFoodCost + " food for transport."
      };
    }
  }

  if (giveResource === "livestock") {
    const removed = removeLivestock(state, quote.giveAmount);
    if (removed.length !== quote.giveAmount) {
      return { ok: false, message: "Not enough livestock for this trade." };
    }
  } else {
    state.stores[giveResource] = (state.stores[giveResource] ?? 0) - quote.giveAmount;
  }
  state.stores.food -= quote.transportFoodCost;

  if (receiveResource === "livestock") {
    receiveLivestock(state, quote.receiveAmount);
  } else {
    state.stores[receiveResource] =
      (state.stores[receiveResource] ?? 0) + quote.receiveAmount;
  }

  settlePartnerInventory(
    state,
    partnerScenario,
    giveResource,
    quote.giveAmount,
    receiveResource,
    quote.receiveAmount
  );

  recordTradeYear(state, partnerScenario.id);

  const roundedDistance = Math.round(quote.distanceKm * 10) / 10;
  const overpayText =
    quote.overpayValue > 0 ? " (" + quote.giveValuePaid + " value paid)" : "";

  const transportText = quote.seaTradeFree
    ? "0 food spent on transport (free sea trade between ports)."
    : quote.roadTradeFree
      ? "0 food spent on transport (connected by road between starting etxeak)."
      : quote.foodTradeFree
        ? "0 food spent on transport (no food transport cost when trading for food)."
        : quote.transportFoodCost + " food spent on " + roundedDistance + " km of transport.";

  const message =
    "Traded " +
    quote.giveAmount +
    " " +
    getResourceLabel(giveResource).toLowerCase() +
    overpayText +
    " for " +
    quote.receiveAmount +
    " " +
    getResourceLabel(receiveResource).toLowerCase() +
    " with " +
    partnerScenario.familyName +
    "; " +
    transportText;

  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: "trade",
    text: message
  });

  return {
    ...quote,
    ok: true,
    message,
    giveResource,
    receiveResource
  };
}

function recordTradeYear(state, partnerScenarioId) {
  state.commerce ??= { tradeYearsByPartner: {} };
  state.commerce.tradeYearsByPartner ??= {};

  const years = state.commerce.tradeYearsByPartner[partnerScenarioId] ?? [];
  if (!years.includes(state.date.year)) years.push(state.date.year);
  state.commerce.tradeYearsByPartner[partnerScenarioId] = years;
}
