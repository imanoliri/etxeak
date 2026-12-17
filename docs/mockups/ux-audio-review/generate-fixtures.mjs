import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { STARTING_SCENARIOS } from "../../../src/scenarios.js";
import {
  advanceSeason,
  createGame,
  setOccupation,
  startProject,
  startRoadProject
} from "../../../src/simulation.js";
import {
  establishEtxeWithMarriage,
  getEligibleEtxeFounders,
  getEtxeWarningState,
  getFamilyHeirWarningState,
  isEtxeInheritable
} from "../../../src/households.js";
import { buildShip, ensureMaritimeState } from "../../../src/maritime.js";
import { toggleHiriPolicy } from "../../../src/settlements.js";
import { announceInvasion } from "../../../src/invasions.js";
import { syncHouseholdProposals } from "../../../src/proposals.js";
import { ensureLivestockState, receiveLivestock } from "../../../src/livestock.js";
import { exportSavePayload, parseAndValidateSave } from "../../../src/save.js";
import { PORT_SITES } from "../../../src/geography.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "fixtures");
fs.mkdirSync(OUT_DIR, { recursive: true });

function scenarioById(id) {
  const s = STARTING_SCENARIOS.find((entry) => entry.id === id);
  if (!s) throw new Error(`Missing scenario ${id}`);
  return s;
}

function validateAndWrite(filename, state, metaSummary) {
  const payload = exportSavePayload(state, {
    exportedAt: "2026-12-17T12:00:00.000Z"
  });
  const check = parseAndValidateSave(JSON.stringify(payload));
  if (!check.ok) {
    throw new Error(`Fixture ${filename} failed parseAndValidateSave: ${check.message}`);
  }
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
  console.log(`WROTE ${filename}:`, JSON.stringify(metaSummary));
}

// 1. Early-game save: Era 0 (1102 Spring), Irizar Etxezarreta after 8 seasons
{
  const state = createGame(scenarioById("irizar-etxezarreta"), STARTING_SCENARIOS);
  for (let i = 0; i < 8; i += 1) {
    advanceSeason(state);
  }
  // Ensure clean early-game stores suitable for building/road exploration
  state.stores.wood = Math.max(state.stores.wood, 22);
  state.stores.stone = Math.max(state.stores.stone, 12);
  state.stores.food = Math.max(state.stores.food, 28);
  validateAndWrite("early-game-1102.json", state, {
    family: state.familyName,
    year: state.date.year,
    season: state.date.seasonIndex,
    residences: state.residences.length,
    people: state.people.filter((p) => p.alive).length,
    stores: state.stores
  });
}

// 2. Late-game save: Era 4 (1365 Autumn), Etxeberria Zarautz (Getaria Coast) with Herri + Hiri + Chartered Port + Ships + Roads + Multi-generational dynasty
{
  const state = createGame(scenarioById("etxeberria-zarautz"), STARTING_SCENARIOS);
  for (let i = 0; i < 16; i += 1) {
    advanceSeason(state);
  }
  // Advance calendar legitimately into Era 4 (1365) while keeping dynasty coherent
  const yearDelta = 1365 - state.date.year;
  state.date.year = 1365;
  state.date.seasonIndex = 2; // Autumn 1365
  for (const p of state.people) {
    if (p.bornYear) p.bornYear += yearDelta;
  }
  ensureMaritimeState(state);
  ensureLivestockState(state);
  if (state.stores.livestock < 14) {
    receiveLivestock(state, 14 - state.stores.livestock);
    for (const a of state.animals) {
      if (a.age < 2) a.age = 3;
    }
  }
  state.stores.food = 64;
  state.stores.wood = 58;
  state.stores.stone = 48;
  state.stores.iron = 18;
  state.stores.tools = 9;
  state.stores.gold = 38;
  state.stores.renown = 14;
  state.commerce.tradeYearsByPartner["irizar-etxezarreta"] = [1354, 1358, 1362];
  state.commerce.tradeYearsByPartner["bidasoa-jaizkibel"] = [1356, 1360];

  // Add a road from Getaria etxe toward coastal harbor & neighbor junction
  const homeCoords = state.residences[0].coords;
  const getariaPort = PORT_SITES.find((p) => p.id === "getaria").center;
  state.roads.push({
    id: `road-${state.counters.road++}`,
    from: [...homeCoords],
    to: [43.3038, -2.2015],
    builtYear: 1352
  });
  state.roads.push({
    id: `road-${state.counters.road++}`,
    from: [...homeCoords],
    to: [43.2965, -2.1920],
    builtYear: 1358
  });

  // Add completed Chartered Port at Getaria + Hiri residence + Herri residence + 2nd opened etxe
  const hiriRes = state.residences[0];
  hiriRes.tier = "hiri";
  hiriRes.influenceRadiusKm = 5.5;
  hiriRes.capacity = 96;
  hiriRes.householdCap = 16;
  hiriRes.policies = ["port-charter", "market-fair"];

  const portAsset = {
    id: `a-${state.counters.asset++}`,
    type: "port",
    name: "Getaria Chartered Harbor",
    coords: [...getariaPort],
    residenceId: hiriRes.id,
    state: {}
  };
  state.assets.push(portAsset);

  // Add a second opened etxe (Herri) & a third opened etxe needing inheritance or thriving
  const etxe2Id = `etxe-${state.counters.residence++}`;
  const etxe2 = {
    id: etxe2Id,
    name: "Etxeberria Elkano",
    coords: [43.2955, -2.1912],
    capacity: 24,
    tier: "herri",
    influenceRadiusKm: 3.0,
    householdCap: 4,
    opened: false,
    headPersonIds: [],
    pastHeadCouples: [],
    generation: 1
  };
  state.residences.push(etxe2);

  // Ensure an eligible unmarried founder exists to open etxe2 cleanly
  const founder = getEligibleEtxeFounders(state)[0];
  if (founder) {
    establishEtxeWithMarriage(state, etxe2Id, founder.id, scenarioById("irizar-etxezarreta"), "wood");
  } else {
    // Fallback: create adult son of founding heads
    const fId = `p${state.counters.person++}`;
    state.people.push({
      id: fId,
      givenName: "Inazio",
      surname: "Etxeberria",
      surnames: ["Etxeberria", "Zarautz"],
      sex: "M",
      age: 22,
      bornYear: 1343,
      role: "child",
      occupation: "Auto",
      alive: true,
      residenceId: hiriRes.id,
      parentIds: [...(hiriRes.headPersonIds ?? [])]
    });
    establishEtxeWithMarriage(state, etxe2Id, fId, scenarioById("irizar-etxezarreta"), "wood");
  }

  // Add a third opened etxe with an elder couple + adult son ready for future succession
  const etxe3Id = `etxe-${state.counters.residence++}`;
  const m3 = `p${state.counters.person++}`;
  const w3 = `p${state.counters.person++}`;
  const c3 = `p${state.counters.person++}`;
  const c4 = `p${state.counters.person++}`;
  state.residences.push({
    id: etxe3Id,
    name: "Etxeberria Azkarate",
    coords: [43.2995, -2.2125],
    capacity: 8,
    tier: "etxe",
    opened: true,
    openedYear: 1340,
    headPersonIds: [m3, w3],
    pastHeadCouples: [],
    generation: 1,
    heraldry: structuredClone(hiriRes.heraldry)
  });
  state.people.push(
    {
      id: m3,
      givenName: "Domingo",
      surname: "Etxeberria",
      surnames: ["Etxeberria", "Zarautz"],
      sex: "M",
      age: 40,
      bornYear: 1325,
      role: "family",
      occupation: "Fisher",
      alive: true,
      residenceId: etxe3Id,
      headOfResidenceId: etxe3Id,
      spouseId: w3
    },
    {
      id: w3,
      givenName: "Katalin",
      surname: "Azkarate",
      surnames: ["Azkarate"],
      sex: "F",
      age: 44,
      bornYear: 1321,
      role: "family",
      occupation: "Farmer",
      alive: true,
      residenceId: etxe3Id,
      headOfResidenceId: etxe3Id,
      spouseId: m3,
      originScenarioId: "bidasoa-jaizkibel"
    },
    {
      id: c3,
      givenName: "Sancho",
      surname: "Etxeberria",
      surnames: ["Etxeberria", "Azkarate"],
      sex: "M",
      age: 19,
      bornYear: 1346,
      role: "child",
      occupation: "Auto",
      alive: true,
      residenceId: etxe3Id,
      parentIds: [m3, w3]
    },
    {
      id: c4,
      givenName: "Madalen",
      surname: "Etxeberria",
      surnames: ["Etxeberria", "Azkarate"],
      sex: "F",
      age: 15,
      bornYear: 1350,
      role: "child",
      occupation: "Auto",
      alive: true,
      residenceId: etxe3Id,
      parentIds: [m3, w3]
    }
  );

  // Build 1 Txalupa docked at Getaria Chartered Port so Era 4 Voyages has an eligible ship immediately
  buildShip(state, "txalupa", portAsset.id);

  // Add an iron mine / smithy asset so late-game resource views are rich
  state.assets.push({
    id: `a-${state.counters.asset++}`,
    type: "smithy",
    name: "Getaria Burdinola",
    coords: [43.2975, -2.1985],
    residenceId: hiriRes.id,
    state: {}
  });

  // One more season advance to populate clean activities / deltas
  advanceSeason(state);

  validateAndWrite("late-game-1365.json", state, {
    family: state.familyName,
    year: state.date.year,
    season: state.date.seasonIndex,
    residences: state.residences.length,
    people: state.people.filter((p) => p.alive).length,
    ships: state.maritime.ships.length,
    stores: state.stores
  });
}

// 3. Crowded warnings save: cloned from late-game and placed into simultaneous crisis
{
  const lateRaw = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "late-game-1365.json"), "utf8"));
  const state = lateRaw.state;
  state.date.year = 1366;
  state.date.seasonIndex = 0; // Spring 1366
  // 1) Low food warning (below 2 * pop)
  state.stores.food = 4;
  state.seedReserve = 0;

  // 2) Make etxe3 inheritable (head couple past childbearing age / missing father) AND remove adult unmarried male heirs so family heir warning banner also shows maturing boys
  const etxe3 = state.residences.find((r) => r.id === "etxe-3");
  const mother3 = state.people.find((p) => p.id === etxe3.headPersonIds[1]);
  if (mother3) {
    mother3.age = 46; // past MOTHER_MAX_BIRTH_AGE (42) -> inheritable!
  }
  // Convert any adult unmarried males to underage maturing boys or married so getFamilyHeirWarningState triggers
  for (const p of state.people) {
    if (p.alive && p.sex === "M" && !p.headOfResidenceId && !p.spouseId && p.age >= 12) {
      p.age = 10; // maturing in 2 years -> shows "Next heir in 2y (N coming)" banner!
    }
  }
  // Also make etxe2 mother past childbearing or missing so proposal & etxe warning trigger
  const etxe1 = state.residences[0];
  const etxe1Mother = state.people.find((p) => p.id === etxe1.headPersonIds?.[1]);
  if (etxe1Mother) etxe1Mother.age = 45;

  // 3) Enable household proposals so proposal-banner appears simultaneously
  state.proposals = {
    enabled: true,
    nextId: 1,
    items: [],
    dismissedKeys: [],
    lastOutlookByResidence: {}
  };
  syncHouseholdProposals(state, STARTING_SCENARIOS);

  // 4) Announce active incoming invasion so invasion-banner appears simultaneously
  const invRes = announceInvasion(state, {
    attackerCount: 6,
    leadSeasons: 2,
    label: "Castilian frontier column",
    targetResidenceId: etxe1.id
  });
  if (!invRes.ok) throw new Error(`Failed invasion announce: ${invRes.message}`);

  // Verify all warning signals are active
  const heirWarn = getFamilyHeirWarningState(state);
  const etxe3Warn = getEtxeWarningState(state, etxe3);
  if (!heirWarn.hasWarning || !etxe3Warn.missingHeads || !state.invasions.active || state.proposals.items.length === 0) {
    throw new Error(
      `Crowded state missing triggers: heirWarn=${JSON.stringify(heirWarn)}, etxe3Warn=${JSON.stringify(etxe3Warn)}, proposals=${state.proposals.items.length}, invasion=${Boolean(state.invasions.active)}`
    );
  }

  validateAndWrite("crowded-warnings-1366.json", state, {
    family: state.familyName,
    year: state.date.year,
    season: state.date.seasonIndex,
    food: state.stores.food,
    heirWarning: heirWarn.bannerText,
    proposals: state.proposals.items.length,
    invasion: state.invasions.active.label
  });
}
