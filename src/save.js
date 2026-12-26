import { ensureLivestockState } from "./livestock.js";
import { ensureToolState } from "./tools.js";
import { ensureChronicleState } from "./chronicles.js";
import { ensureProposalState } from "./proposals.js";
import { ensureHeraldryState, isLegacyV1Heraldry, isValidHeraldry } from "./heraldry.js";
import { ensureMaritimeState } from "./maritime.js";
import { ensureRenownState } from "./renown.js";
import { ensureInvasionState } from "./invasions.js";
import { migrateSettlementHouseholds } from "./settlements.js";
import { ensureAllClerkConfigs } from "./clerk.js";

export const SAVE_FORMAT = "etxeak-save";
export const SAVE_SCHEMA_VERSION = 1;

const clone = (value) => JSON.parse(JSON.stringify(value));

export function exportSavePayload(state, meta = {}) {
  if (!state || typeof state !== "object") {
    throw new Error("Cannot export save without an active game state.");
  }

  const snapshot = clone(state);
  snapshot.stores ??= {};
  snapshot.stores.gold = Math.max(0, Math.trunc(snapshot.stores.gold ?? 0));
  snapshot.stores.iron = Math.max(0, Math.trunc(snapshot.stores.iron ?? 0));
  snapshot.stores.tools = Math.max(0, Math.trunc(snapshot.stores.tools ?? 0));
  snapshot.stores.renown = Math.max(0, Math.trunc(snapshot.stores.renown ?? 0));
  snapshot.seedReserve = Math.max(0, Math.trunc(snapshot.seedReserve ?? 0));
  snapshot.roads = Array.isArray(snapshot.roads) ? snapshot.roads : [];
  snapshot.finds = Array.isArray(snapshot.finds) ? snapshot.finds : [];
  ensureLivestockState(snapshot);
  ensureToolState(snapshot);
  ensureChronicleState(snapshot);
  ensureProposalState(snapshot);
  ensureHeraldryState(snapshot);
  migrateSettlementHouseholds(snapshot);
  ensureAllClerkConfigs(snapshot);
  if (Array.isArray(snapshot.neighbors)) {
    snapshot.neighbors.forEach((neighbor) => {
      ensureChronicleState(neighbor);
      ensureHeraldryState(neighbor);
      migrateSettlementHouseholds(neighbor);
    });
  }

  return {
    format: SAVE_FORMAT,
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: meta.exportedAt ?? new Date().toISOString(),
    state: snapshot
  };
}

function prepareSaveStateForSerialize(state) {
  const needsStores =
    !state.stores ||
    state.stores.gold === undefined ||
    state.stores.iron === undefined ||
    state.stores.tools === undefined ||
    state.stores.renown === undefined ||
    !Number.isInteger(state.stores.gold) ||
    !Number.isInteger(state.stores.iron) ||
    !Number.isInteger(state.stores.tools) ||
    !Number.isInteger(state.stores.renown);
  const needsSeed = state.seedReserve === undefined || !Number.isInteger(state.seedReserve);
  const needsRoads = !Array.isArray(state.roads);
  const needsFinds = !Array.isArray(state.finds);
  const needsEnsured =
    !Array.isArray(state.animals) ||
    !state.toolWear ||
    !state.chronicle ||
    !state.proposals ||
    !(state.residences ?? []).every((r) => r?.heraldry) ||
    (state.residences ?? []).some(
      (r) => (r?.tier === "herri" || r?.tier === "hiri") && !Array.isArray(r.households)
    ) ||
    (Array.isArray(state.neighbors) &&
      state.neighbors.some((n) => !n?.chronicle || !(n?.residences ?? []).every((r) => r?.heraldry)));

  if (!needsStores && !needsSeed && !needsRoads && !needsFinds && !needsEnsured) {
    return state;
  }

  return exportSavePayload(state).state;
}

export function serializeSave(state, meta = {}) {
  if (!state || typeof state !== "object") {
    throw new Error("Cannot export save without an active game state.");
  }
  const pretty = meta.pretty !== false;
  const payload = {
    format: SAVE_FORMAT,
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: meta.exportedAt ?? new Date().toISOString(),
    state: prepareSaveStateForSerialize(state)
  };
  return pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
}

export function buildSaveFilename(state) {
  const slug = String(state?.familyName ?? "family")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "family";
  const year = state?.date?.year ?? 1100;
  const season = (state?.date?.seasonIndex ?? 0) + 1;
  return `etxeak-${slug}-y${year}-s${season}.json`;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isValidCoords(coords) {
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  );
}

function validateFamilyState(state, label = "save") {
  if (!isPlainObject(state)) {
    return `${label} state must be an object.`;
  }
  if (typeof state.scenarioId !== "string" || !state.scenarioId) {
    return `${label} is missing scenarioId.`;
  }
  if (typeof state.familyName !== "string" || !state.familyName) {
    return `${label} is missing familyName.`;
  }
  if (
    !isPlainObject(state.date) ||
    !Number.isInteger(state.date.year) ||
    !Number.isInteger(state.date.seasonIndex) ||
    state.date.seasonIndex < 0 ||
    state.date.seasonIndex > 3
  ) {
    return `${label} has an invalid date or season.`;
  }
  if (!Number.isInteger(state.rngState) || state.rngState < 0) {
    return `${label} is missing a valid random state (rngState).`;
  }
  if (!isPlainObject(state.stores)) {
    return `${label} is missing resource stores.`;
  }
  for (const key of ["food", "wood", "stone", "livestock"]) {
    if (!Number.isFinite(state.stores[key]) || state.stores[key] < 0) {
      return `${label} has invalid ${key} store count.`;
    }
  }
  if (state.stores.gold !== undefined && (!Number.isFinite(state.stores.gold) || state.stores.gold < 0)) {
    return `${label} has invalid gold store count.`;
  }
  for (const optionalKey of ["iron", "tools", "renown"]) {
    if (
      state.stores[optionalKey] !== undefined &&
      (!Number.isFinite(state.stores[optionalKey]) || state.stores[optionalKey] < 0)
    ) {
      return `${label} has invalid ${optionalKey} store count.`;
    }
  }
  if (state.seedReserve !== undefined && (!Number.isFinite(state.seedReserve) || state.seedReserve < 0)) {
    return `${label} has invalid seed reserve count.`;
  }
  if (!Array.isArray(state.residences) || state.residences.length === 0) {
    return `${label} must contain at least one etxe residence.`;
  }
  const residenceIds = new Set();
  for (const residence of state.residences) {
    if (!isPlainObject(residence) || typeof residence.id !== "string" || !residence.id || !isValidCoords(residence.coords)) {
      return `${label} contains an invalid etxe residence record.`;
    }
    if (
      residence.heraldry !== undefined &&
      residence.heraldry !== null &&
      !isValidHeraldry(residence.heraldry) &&
      !isLegacyV1Heraldry(residence.heraldry)
    ) {
      return `${label} contains an invalid heraldry coat of arms on ${residence.name ?? residence.id}.`;
    }
    if (residence.tier !== undefined && !["etxe", "herri", "hiri"].includes(residence.tier)) {
      return `${label} contains an invalid settlement tier on ${residence.name ?? residence.id}.`;
    }
    if (
      residence.influenceRadiusKm !== undefined &&
      (!Number.isFinite(residence.influenceRadiusKm) || residence.influenceRadiusKm <= 0)
    ) {
      return `${label} contains an invalid settlement radius on ${residence.name ?? residence.id}.`;
    }
    if (
      residence.policies !== undefined &&
      (!Array.isArray(residence.policies) || residence.policies.some((p) => typeof p !== "string"))
    ) {
      return `${label} contains invalid Hiri policies on ${residence.name ?? residence.id}.`;
    }
    if (
      residence.managedByCenterId !== undefined &&
      residence.managedByCenterId !== null &&
      (typeof residence.managedByCenterId !== "string" || residence.managedByCenterId.length === 0)
    ) {
      return `${label} contains an invalid managing center override on ${residence.name ?? residence.id}.`;
    }
    if (residence.households !== undefined) {
      if (!Array.isArray(residence.households)) {
        return `${label} contains an invalid households list on ${residence.name ?? residence.id}.`;
      }
      for (const hh of residence.households) {
        if (!isPlainObject(hh) || typeof hh.id !== "string" || !hh.id || typeof hh.name !== "string") {
          return `${label} contains an invalid household record on ${residence.name ?? residence.id}.`;
        }
        if (hh.headPersonIds !== undefined && !Array.isArray(hh.headPersonIds)) {
          return `${label} contains invalid headPersonIds on household ${hh.id}.`;
        }
        if (hh.pastHeadCouples !== undefined && !Array.isArray(hh.pastHeadCouples)) {
          return `${label} contains invalid pastHeadCouples on household ${hh.id}.`;
        }
      }
    }
    if (residence.clerk !== undefined && residence.clerk !== null) {
      if (!isPlainObject(residence.clerk)) {
        return `${label} contains an invalid clerk config on ${residence.name ?? residence.id}.`;
      }
      if (residence.clerk.enabled !== undefined && typeof residence.clerk.enabled !== "boolean") {
        return `${label} contains an invalid clerk enabled flag on ${residence.name ?? residence.id}.`;
      }
      if (residence.clerk.policy !== undefined && !isPlainObject(residence.clerk.policy)) {
        return `${label} contains an invalid clerk policy on ${residence.name ?? residence.id}.`;
      }
      for (const arrKey of ["priorities", "goals", "marriageHistory"]) {
        if (residence.clerk[arrKey] !== undefined && !Array.isArray(residence.clerk[arrKey])) {
          return `${label} contains an invalid clerk ${arrKey} list on ${residence.name ?? residence.id}.`;
        }
      }
    }
    residenceIds.add(residence.id);
  }
  if (!Array.isArray(state.people)) {
    return `${label} is missing people records.`;
  }
  for (const person of state.people) {
    if (!isPlainObject(person) || typeof person.id !== "string" || typeof person.givenName !== "string" || !["M", "F"].includes(person.sex)) {
      return `${label} contains an invalid person record.`;
    }
    if (!Number.isFinite(person.age) || person.age < 0) {
      return `${label} contains an invalid person age.`;
    }
    if (person.alive && !residenceIds.has(person.residenceId)) {
      return `${label} references an unknown residence (${person.residenceId}) for ${person.givenName}.`;
    }
    if (
      person.surnames !== undefined &&
      (!Array.isArray(person.surnames) || person.surnames.some((entry) => typeof entry !== "string"))
    ) {
      return `${label} contains invalid inherited surnames for ${person.givenName}.`;
    }
    if (
      person.unemployedSeasons !== undefined &&
      (!Number.isInteger(person.unemployedSeasons) || person.unemployedSeasons < 0)
    ) {
      return `${label} contains an invalid unemployedSeasons counter for ${person.givenName}.`;
    }
    if (
      person.householdId !== undefined &&
      person.householdId !== null &&
      typeof person.householdId !== "string"
    ) {
      return `${label} contains an invalid householdId for ${person.givenName}.`;
    }
    if (
      person.headOfHouseholdId !== undefined &&
      person.headOfHouseholdId !== null &&
      typeof person.headOfHouseholdId !== "string"
    ) {
      return `${label} contains an invalid headOfHouseholdId for ${person.givenName}.`;
    }
  }
  if (!Array.isArray(state.assets)) {
    return `${label} is missing productive assets.`;
  }
  for (const asset of state.assets) {
    if (!isPlainObject(asset) || typeof asset.id !== "string" || typeof asset.type !== "string" || !isValidCoords(asset.coords)) {
      return `${label} contains an invalid asset record.`;
    }
    if (asset.paused !== undefined && typeof asset.paused !== "boolean") {
      return `${label} contains an invalid paused flag on ${asset.name ?? asset.id}.`;
    }
  }
  if (state.roads !== undefined) {
    if (!Array.isArray(state.roads)) {
      return `${label} has an invalid roads list.`;
    }
    for (const road of state.roads) {
      if (!isPlainObject(road) || typeof road.id !== "string" || !isValidCoords(road.from) || !isValidCoords(road.to)) {
        return `${label} contains an invalid road segment.`;
      }
    }
  }
  if (!Array.isArray(state.projects)) {
    return `${label} is missing projects list.`;
  }
  for (const project of state.projects) {
    if (
      !isPlainObject(project) ||
      typeof project.id !== "string" ||
      typeof project.type !== "string" ||
      !isValidCoords(project.coords) ||
      !Number.isFinite(project.workRequired) ||
      project.workRequired <= 0 ||
      !Number.isFinite(project.progress) ||
      project.progress < 0 ||
      project.progress > project.workRequired
    ) {
      return `${label} contains an invalid active project record.`;
    }
    if (project.paused !== undefined && typeof project.paused !== "boolean") {
      return `${label} contains an invalid paused flag on ${project.name ?? project.id}.`;
    }
  }
  if (state.finds !== undefined) {
    if (!Array.isArray(state.finds)) {
      return `${label} contains an invalid finds list.`;
    }
    for (const find of state.finds) {
      if (
        !isPlainObject(find) ||
        typeof find.id !== "string" ||
        typeof find.resource !== "string" ||
        !Number.isFinite(find.amount) ||
        find.amount <= 0 ||
        !isValidCoords(find.coords) ||
        typeof find.collected !== "boolean"
      ) {
        return `${label} contains an invalid resource find record.`;
      }
    }
  }
  if (state.proposals !== undefined) {
    if (!isPlainObject(state.proposals)) {
      return `${label} contains an invalid proposals state.`;
    }
    if (state.proposals.items !== undefined && !Array.isArray(state.proposals.items)) {
      return `${label} contains an invalid proposals items list.`;
    }
  }
  if (state.toolWear !== undefined) {
    if (
      !isPlainObject(state.toolWear) ||
      !Number.isInteger(state.toolWear.ticks) ||
      state.toolWear.ticks < 0 ||
      !Number.isInteger(state.toolWear.threshold) ||
      state.toolWear.threshold <= 0
    ) {
      return `${label} contains an invalid toolWear state.`;
    }
  }
  if (!isPlainObject(state.counters)) {
    return `${label} is missing ID counters.`;
  }
  return null;
}

export function parseAndValidateSave(rawInput) {
  let payload = rawInput;
  if (typeof rawInput === "string") {
    try {
      payload = JSON.parse(rawInput);
    } catch {
      return { ok: false, message: "Save file is not valid JSON." };
    }
  }

  if (!isPlainObject(payload)) {
    return { ok: false, message: "Save file must be a JSON object." };
  }
  if (payload.format !== SAVE_FORMAT) {
    return {
      ok: false,
      message: "Unsupported file format: expected an Etxeak save file."
    };
  }
  if (payload.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      message: `Unsupported save version (${payload.schemaVersion}). This version supports schema v${SAVE_SCHEMA_VERSION}.`
    };
  }

  const rootError = validateFamilyState(payload.state, "Save");
  if (rootError) {
    return { ok: false, message: rootError };
  }

  if (payload.state.neighbors !== undefined) {
    if (!Array.isArray(payload.state.neighbors)) {
      return { ok: false, message: "Save contains an invalid neighbors list." };
    }
    for (const neighbor of payload.state.neighbors) {
      const neighborError = validateFamilyState(neighbor, "Neighbor");
      if (neighborError) {
        return { ok: false, message: neighborError };
      }
      if (!Number.isInteger(neighbor.aiRngState) || neighbor.aiRngState < 0) {
        return { ok: false, message: "Neighbor save state is missing aiRngState." };
      }
    }
  }

  const cloned = clone(payload.state);
  cloned.stores ??= {};
  cloned.stores.gold = Math.max(0, Math.trunc(cloned.stores.gold ?? 0));
  cloned.stores.iron = Math.max(0, Math.trunc(cloned.stores.iron ?? 0));
  cloned.stores.tools = Math.max(0, Math.trunc(cloned.stores.tools ?? 0));
  cloned.stores.renown = Math.max(0, Math.trunc(cloned.stores.renown ?? 0));
  cloned.seedReserve = Math.max(0, Math.trunc(cloned.seedReserve ?? 0));
  cloned.annualIncome ??= { lastPaidYear: null, lastYearBreakdown: null };
  cloned.roads = Array.isArray(cloned.roads) ? cloned.roads : [];
  cloned.finds = Array.isArray(cloned.finds) ? cloned.finds : [];
  cloned.counters ??= {};
  cloned.counters.road ??= cloned.roads.length + 1;
  ensureLivestockState(cloned);
  ensureToolState(cloned);
  ensureMaritimeState(cloned);
  ensureRenownState(cloned);
  ensureInvasionState(cloned);
  ensureChronicleState(cloned);
  ensureProposalState(cloned);
  ensureHeraldryState(cloned);
  migrateSettlementHouseholds(cloned);
  ensureAllClerkConfigs(cloned);
  (cloned.people ?? []).forEach((person) => {
    person.unemployedSeasons = Math.max(0, Math.trunc(person.unemployedSeasons ?? 0));
  });
  if (Array.isArray(cloned.neighbors)) {
    cloned.neighbors.forEach((neighbor) => {
      neighbor.stores ??= {};
      neighbor.stores.gold = Math.max(0, Math.trunc(neighbor.stores.gold ?? 0));
      neighbor.stores.iron = Math.max(0, Math.trunc(neighbor.stores.iron ?? 0));
      neighbor.stores.tools = Math.max(0, Math.trunc(neighbor.stores.tools ?? 0));
      neighbor.stores.renown = Math.max(0, Math.trunc(neighbor.stores.renown ?? 0));
      neighbor.seedReserve = Math.max(0, Math.trunc(neighbor.seedReserve ?? 0));
      neighbor.annualIncome ??= { lastPaidYear: null, lastYearBreakdown: null };
      neighbor.roads = Array.isArray(neighbor.roads) ? neighbor.roads : [];
      neighbor.counters ??= {};
      neighbor.counters.road ??= neighbor.roads.length + 1;
      ensureLivestockState(neighbor);
      ensureToolState(neighbor);
      ensureChronicleState(neighbor);
      ensureHeraldryState(neighbor);
      migrateSettlementHouseholds(neighbor);
      (neighbor.people ?? []).forEach((person) => {
        person.unemployedSeasons = Math.max(0, Math.trunc(person.unemployedSeasons ?? 0));
      });
    });
  }

  return {
    ok: true,
    state: cloned,
    summary: {
      familyName: cloned.familyName,
      year: cloned.date.year,
      seasonIndex: cloned.date.seasonIndex,
      exportedAt: payload.exportedAt ?? null
    }
  };
}
