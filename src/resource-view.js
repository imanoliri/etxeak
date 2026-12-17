import {
  ETXE_WORK_RADIUS_KM,
  canWork,
  getCurrentSeason,
  getLivingPeople,
  getResidenceCapacity,
  getResidencePopulation,
  haversineKm,
  previewAutoOccupations
} from "./simulation.js";
import { canResidenceWorkCoords } from "./settlements.js";
import { getLivestockSummary, hasBreedingPair } from "./livestock.js";
import { isEtxeInheritable } from "./households.js";
import { getConnectedForeignFoundingEtxeak } from "./roads.js";
import { STARTING_SCENARIOS } from "./scenarios.js";

const RESOURCE_META = {
  food: { title: "Food", kicker: "RESOURCE", assetType: "field", occupation: "Farmer", unitLabel: "fields" },
  wood: { title: "Wood", kicker: "RESOURCE", assetType: "forest", occupation: "Forestry", unitLabel: "woodlands" },
  stone: { title: "Stone", kicker: "RESOURCE", assetType: "mine", occupation: "Miner", unitLabel: "mines" },
  livestock: { title: "Animals", kicker: "RESOURCE", assetType: "pasture", occupation: "Herder", unitLabel: "pastures" },
  iron: { title: "Iron", kicker: "RESOURCE", assetType: "ironMine", occupation: "Miner", unitLabel: "iron mines" },
  tools: { title: "Tools", kicker: "RESOURCE", assetType: "smithy", occupation: "Smith", unitLabel: "smithies" },
  gold: { title: "Gold", kicker: "RESOURCE", assetType: "port", occupation: null, unitLabel: "ports" },
  renown: { title: "Renown", kicker: "DYNASTY", assetType: null, occupation: "Churchman", unitLabel: "renown" },
  etxeak: { title: "Etxeak", kicker: "ETXEAK", assetType: null, occupation: null, unitLabel: "etxeak" }
};

export function getPeopleOccupancy(state) {
  const living = getLivingPeople(state ?? { people: [] }).length;
  const residences = state?.residences ?? [];
  const openedCapacity = residences
    .filter((residence) => residence.opened)
    .reduce((sum, residence) => sum + getResidenceCapacity(residence), 0);
  const totalCapacity = residences.reduce((sum, residence) => sum + getResidenceCapacity(residence), 0);
  const capacity = openedCapacity > 0 ? openedCapacity : totalCapacity;
  return {
    living,
    capacity,
    label: `${living}/${capacity}`
  };
}

function buildWorkedWorkersByAssetId(state, seasonSummary) {
  const byAssetId = new Map();
  const livingById = new Map(getLivingPeople(state).map((person) => [person.id, person]));
  for (const activity of seasonSummary?.activities ?? []) {
    if (activity.targetType !== "asset" || !activity.targetId) continue;
    if (!byAssetId.has(activity.targetId)) byAssetId.set(activity.targetId, []);
    const list = byAssetId.get(activity.targetId);
    for (const workerId of activity.workerIds ?? []) {
      const person = livingById.get(workerId);
      if (person && !list.some((existing) => existing.id === person.id)) {
        list.push(person);
      }
    }
  }
  return byAssetId;
}

function describeAssetStatus(state, asset, meta, activeWorkers, reachableWorkers, relatedEtxeak) {
  if (relatedEtxeak.length === 0) {
    return { statusLabel: `Out of ${ETXE_WORK_RADIUS_KM} km etxe reach`, statusTone: "warn" };
  }
  if (asset.type === "field") {
    if (asset.state?.sowingFailed && asset.state?.sowingFailureReason === "no-seed") {
      return { statusLabel: "Sowing failed: no seed", statusTone: "warn" };
    }
    if (asset.state?.sown) {
      return {
        statusLabel: asset.state.tended ? "Sown & tended" : "Sown · ready to tend/harvest",
        statusTone: "ok"
      };
    }
    if (asset.type === "fishery") {
      if (activeWorkers.length > 0) {
        const names = activeWorkers.map((p) => p.givenName).join(", ");
        return { statusLabel: `Worked last season (${names})`, statusTone: "ok" };
      }
      return reachableWorkers.length > 0
        ? { statusLabel: `Ready (${reachableWorkers.length} reachable fisher)`, statusTone: "idle" }
        : { statusLabel: "Needs a reachable Fisher", statusTone: "warn" };
    }
    if (activeWorkers.length > 0) {
      return { statusLabel: "Worked last season", statusTone: "ok" };
    }
    if (reachableWorkers.length === 0) {
      return { statusLabel: "Needs a reachable Farmer", statusTone: "warn" };
    }
    return { statusLabel: "Fallow · ready for spring sowing", statusTone: "idle" };
  }

  if (activeWorkers.length > 0) {
    const names = activeWorkers.map((p) => p.givenName).join(", ");
    return { statusLabel: `Worked last season (${names})`, statusTone: "ok" };
  }
  if (reachableWorkers.length > 0) {
    return {
      statusLabel: `Ready (${reachableWorkers.length} reachable ${meta.occupation.toLowerCase()})`,
      statusTone: "idle"
    };
  }
  return { statusLabel: `Needs a reachable ${meta.occupation}`, statusTone: "warn" };
}

export function buildResourceBreakdown(state, resourceKey, seasonSummary = null) {
  const meta = RESOURCE_META[resourceKey];
  if (!state || !meta) return null;

  const residences = state.residences ?? [];
  const livingPeople = getLivingPeople(state);
  const residencesById = new Map(residences.map((entry) => [entry.id, entry]));

  if (resourceKey === "etxeak") {
    const occupancy = getPeopleOccupancy(state);
    const openedCount = residences.filter((entry) => entry.opened).length;
    const etxeList = residences.map((residence) => {
      const population = getResidencePopulation(state, residence.id);
      const capacity = getResidenceCapacity(residence);
      const heads = (residence.headPersonIds ?? [])
        .map((id) => livingPeople.find((person) => person.id === id))
        .filter(Boolean);
      const nearbyAssetsCount = (state.assets ?? []).filter(
        (asset) => haversineKm(residence.coords, asset.coords) <= ETXE_WORK_RADIUS_KM
      ).length;
      return {
        residence,
        population,
        capacity,
        opened: Boolean(residence.opened),
        inheritable: Boolean(residence.opened && isEtxeInheritable(state, residence)),
        generation: residence.generation ?? 1,
        nearbyAssetsCount,
        heads
      };
    });

    return {
      key: "etxeak",
      kicker: meta.kicker,
      title: meta.title,
      metrics: [
        { label: "Opened etxeak", value: `${openedCount}/${residences.length}` },
        { label: "Total occupancy", value: occupancy.label },
        { label: "Roads built", value: String((state.roads ?? []).length) },
        { label: "Active projects", value: String((state.projects ?? []).length) }
      ],
      etxeList
    };
  }

  if (resourceKey === "gold") {
    const completedPorts = (state.assets ?? []).filter((asset) => asset.type === "port");
    const linkedForeign = getConnectedForeignFoundingEtxeak(state, STARTING_SCENARIOS);
    const last = state.annualIncome?.lastYearBreakdown ?? null;
    const annualPortGold = completedPorts.length;
    const annualRoadGold = linkedForeign.length;
    const projects = (state.projects ?? []).filter((project) => project.type === "port");
    const sites = completedPorts.map((asset) => {
      const owner = residencesById.get(asset.residenceId);
      return {
        asset,
        statusLabel: "+1 gold/year · Sea trade waiver",
        statusTone: "ok",
        relatedEtxeak: owner ? [{ id: owner.id, name: owner.name, distanceKm: 0 }] : [],
        activeWorkers: [],
        reachableWorkers: []
      };
    });
    return {
      key: "gold",
      kicker: meta.kicker,
      title: meta.title,
      occupation: null,
      assetType: "port",
      metrics: [
        { label: "In stores", value: String(state.stores?.gold ?? 0) },
        { label: "Completed ports", value: `${completedPorts.length} (+${annualPortGold}/yr)` },
        { label: "Foreign road links", value: `${linkedForeign.length} (+${annualRoadGold}/yr)` },
        {
          label: "Last annual payout",
          value: last ? `+${last.total} (${last.year})` : "None yet"
        }
      ],
      sites,
      linkedForeign,
      workers: [],
      projects,
      annualBreakdown: last
    };
  }

  if (resourceKey === "renown") {
    const completedVoyages = Object.values(state.maritime?.completedByRoute ?? {}).reduce(
      (sum, n) => sum + n,
      0
    );
    const monuments = (state.assets ?? []).filter((asset) => asset.type === "monument");
    return {
      key: "renown",
      kicker: meta.kicker,
      title: meta.title,
      occupation: meta.occupation,
      assetType: "monument",
      metrics: [
        { label: "Total Renown", value: String(state.stores?.renown ?? 0) },
        { label: "Ships built", value: String(state.maritime?.ships?.length ?? 0) },
        { label: "Completed voyages", value: String(completedVoyages) },
        { label: "Monuments built", value: String(monuments.length) }
      ],
      sites: [],
      workers: [],
      projects: (state.projects ?? []).filter((project) => project.type === "monument")
    };
  }

  const workedByAsset = buildWorkedWorkersByAssetId(state, seasonSummary);
  const assetTypes = resourceKey === "food" ? ["field", "fishery"] : [meta.assetType];
  const occTypes = resourceKey === "food" ? ["Farmer", "Fisher"] : [meta.occupation];
  const assetsOfType = (state.assets ?? []).filter((asset) => assetTypes.includes(asset.type));
  const autoPreview = previewAutoOccupations(state);
  const matchingWorkers = livingPeople.filter((person) => {
    if (!canWork(person)) return false;
    if (occTypes.includes(person.occupation)) return true;
    return person.occupation === "Auto" && occTypes.includes(autoPreview.get(person.id));
  });

  const workedSiteByWorkerId = new Map();
  for (const activity of seasonSummary?.activities ?? []) {
    if (activity.targetType !== "asset") continue;
    for (const workerId of activity.workerIds ?? []) {
      workedSiteByWorkerId.set(workerId, activity.label);
    }
  }

  const sites = assetsOfType.map((asset) => {
    const relatedEtxeak = residences
      .filter((residence) => residence.opened)
      .map((residence) => ({
        id: residence.id,
        name: residence.name,
        distanceKm: haversineKm(residence.coords, asset.coords),
        canWork: canResidenceWorkCoords(state, residence, asset.coords, { etxeRadiusKm: ETXE_WORK_RADIUS_KM })
      }))
      .filter((entry) => entry.canWork)
      .sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name));

    const activeWorkers = workedByAsset.get(asset.id) ?? [];
    const reachableEtxeIds = new Set(relatedEtxeak.map((entry) => entry.id));
    const reachableWorkers = matchingWorkers.filter((person) =>
      reachableEtxeIds.has(person.residenceId)
    );
    const { statusLabel, statusTone } = describeAssetStatus(
      state,
      asset,
      meta,
      activeWorkers,
      reachableWorkers,
      relatedEtxeak
    );

    return {
      asset,
      statusLabel,
      statusTone,
      relatedEtxeak,
      activeWorkers,
      reachableWorkers
    };
  });

  const workers = matchingWorkers.map((person) => ({
    person,
    residence: residencesById.get(person.residenceId) ?? null,
    workedSiteLabel: workedSiteByWorkerId.get(person.id) ?? null
  }));

  const projects = (state.projects ?? []).filter((project) => project.type === meta.assetType);
  const season = getCurrentSeason(state);

  let metrics = [];
  if (resourceKey === "food") {
    const requiredFood = Math.max(1, Math.ceil(livingPeople.length * 0.65));
    const shortageSeasons = state.foodSecurity?.shortageSeasonsThisYear ?? 0;
    const fieldCount = assetsOfType.filter((asset) => asset.type === "field").length;
    metrics = [
      { label: "In stores", value: String(state.stores?.food ?? 0) },
      { label: "Seed reserve", value: `${state.seedReserve ?? 0}/${fieldCount}` },
      { label: "Consumption", value: `−${requiredFood}/season` },
      { label: "Hunger this year", value: shortageSeasons > 0 ? `${shortageSeasons} season${shortageSeasons === 1 ? "" : "s"}` : "None" }
    ];
  } else if (resourceKey === "wood") {
    metrics = [
      { label: "In stores", value: String(state.stores?.wood ?? 0) },
      { label: "Woodlands", value: String(assetsOfType.length) },
      { label: "Foresters", value: String(workers.length) },
      { label: "Season yield", value: season === "Winter" ? "+3/site (winter)" : "+2/site" }
    ];
  } else if (resourceKey === "stone") {
    metrics = [
      { label: "In stores", value: String(state.stores?.stone ?? 0) },
      { label: "Active mines", value: String(assetsOfType.length) },
      { label: "Miners", value: String(workers.length) },
      { label: "Season yield", value: "+2/worked mine" }
    ];
  } else if (resourceKey === "livestock") {
    const summary = getLivestockSummary(state);
    const pairOk = hasBreedingPair(state);
    metrics = [
      { label: "Living animals", value: String(state.stores?.livestock ?? summary.total) },
      { label: "Breeding pair", value: pairOk ? "Yes" : "No" },
      { label: "Ages (A/J/N/O)", value: `${summary.adult}/${summary.juvenile}/${summary.newborn}/${summary.old}` },
      { label: "Pastures", value: String(assetsOfType.length) }
    ];
  } else if (resourceKey === "iron") {
    metrics = [
      { label: "In stores", value: String(state.stores?.iron ?? 0) },
      { label: "Iron mines", value: String(assetsOfType.length) },
      { label: "Miners", value: String(workers.length) },
      { label: "Season yield", value: "+2/worked mine (+1 w/ tool)" }
    ];
  } else if (resourceKey === "tools") {
    const wear = state.toolWear ?? { ticks: 0, threshold: 10 };
    metrics = [
      { label: "Pooled stock", value: String(state.stores?.tools ?? 0) },
      { label: "Burdinolak", value: String(assetsOfType.length) },
      { label: "Smiths", value: String(workers.length) },
      { label: "Wear counter", value: `${wear.ticks}/${wear.threshold} actions` }
    ];
  }

  return {
    key: resourceKey,
    kicker: meta.kicker,
    title: meta.title,
    occupation: meta.occupation,
    assetType: meta.assetType,
    metrics,
    sites,
    workers,
    projects
  };
}
