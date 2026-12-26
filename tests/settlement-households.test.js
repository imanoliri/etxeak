import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  HIRI_CAPACITY,
  HIRI_HOUSEHOLD_CAP,
  HIRI_RADIUS_KM,
  HERRI_CAPACITY,
  HERRI_HOUSEHOLD_CAP,
  HERRI_RADIUS_KM,
  autoMigrateSurplusAdultsToHiri,
  ensureSettlementHouseholds,
  getHerriSummary,
  getHiriSummary,
  getUrbanHouseholdStatus,
  relocateAdultToHiri
} from "../src/settlements.js";
import {
  establishUrbanHouseholdMarriage,
  inheritUrbanHouseholdWithMarriage,
  isEtxeInheritable,
  validateEtxeFounder
} from "../src/households.js";
import { syncHouseholdProposals } from "../src/proposals.js";
import {
  advanceSeason,
  createGame,
  movePerson
} from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { ensureHeraldryState } from "../src/heraldry.js";

function makeHiriState(overrides = {}) {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date = { year: 1265, seasonIndex: 3 }; // Winter so next tick triggers annual demography
  state.stores = {
    food: 150,
    wood: 60,
    stone: 60,
    iron: 6,
    tools: 0,
    gold: 20,
    livestock: 10,
    renown: 0,
    ...(overrides.stores ?? {})
  };
  state.residences = [
    {
      id: "etxe-1",
      name: "Irizar Etxe",
      coords: [43.266, -1.976],
      foundedYear: 1100,
      opened: true,
      headPersonIds: ["p1", "p2"],
      capacity: 8
    },
    {
      id: "hiri-1",
      tier: "hiri",
      name: "Donostia Hiri",
      coords: [43.270, -1.976],
      foundedYear: 1260,
      opened: true,
      openedYear: 1260,
      headPersonIds: [],
      capacity: HIRI_CAPACITY,
      householdCap: HIRI_HOUSEHOLD_CAP,
      influenceRadiusKm: HIRI_RADIUS_KM,
      policies: [],
      households: []
    }
  ];
  state.people = overrides.people ?? [
    { id: "p1", givenName: "Mikel", surname: "Irizar", surnames: ["Irizar"], sex: "M", age: 30, alive: true, residenceId: "etxe-1", headOfResidenceId: "etxe-1", spouseId: "p2", occupation: "Farmer", role: "head" },
    { id: "p2", givenName: "Miren", surname: "Etxeberria", surnames: ["Etxeberria"], sex: "F", age: 28, alive: true, residenceId: "etxe-1", headOfResidenceId: "etxe-1", spouseId: "p1", occupation: "Farmer", role: "head" },
    { id: "p3", givenName: "Ander", surname: "Irizar", surnames: ["Irizar", "Etxeberria"], sex: "M", age: 21, alive: true, residenceId: "etxe-1", occupation: "Auto", role: "member", unemployedSeasons: 3 },
    { id: "p4", givenName: "Jon", surname: "Irizar", surnames: ["Irizar", "Etxeberria"], sex: "M", age: 22, alive: true, residenceId: "etxe-1", occupation: "Auto", role: "member", unemployedSeasons: 3 }
  ];
  state.assets = [];
  state.projects = [];
  state.roads = [];
  ensureHeraldryState(state);
  return state;
}

test("#119 Slice 2: migrant arrivals form real named urban households instead of headcount estimates", () => {
  const state = makeHiriState();
  const hiri = state.residences[1];
  assert.equal(getHiriSummary(state, hiri).householdsUsed, 0);

  const moved = relocateAdultToHiri(state, "p3", hiri.id);
  assert.equal(moved.ok, true);
  assert.equal(hiri.households.length, 1);
  assert.equal(hiri.households[0].name, "Irizar Household");
  const p3 = state.people.find((p) => p.id === "p3");
  assert.equal(p3.householdId, hiri.households[0].id);
  assert.equal(p3.headOfHouseholdId, null, "Unmarried single migrant remains eligible for marriage");
  assert.equal(validateEtxeFounder(p3).ok, true);

  const summaryAfter1 = getHiriSummary(state, hiri);
  assert.equal(summaryAfter1.householdsUsed, 1);
  assert.equal(summaryAfter1.awaitingSpouseCount, 1);
  assert.match(summaryAfter1.households[0].blocker, /marriage partner/i);

  // Second surplus migrant arrives via autoMigrateSurplusAdultsToHiri -> 2 REAL households (not ceil(2/4) === 1!)
  const migrated = autoMigrateSurplusAdultsToHiri(state, [], {
    workAge: 12,
    getFreeJobsAtResidence: () => 0
  });
  assert.equal(migrated.length, 1);
  const summaryAfter2 = getHiriSummary(state, hiri);
  assert.equal(summaryAfter2.population, 2);
  assert.equal(summaryAfter2.householdsUsed, 2);
  assert.equal(summaryAfter2.households.length, 2);
});

test("#119 Slice 2: urban couple marriage uses #5 rules, prevents double-booking, and produces real births with parentage", () => {
  const state = makeHiriState();
  const hiri = state.residences[1];
  const partner = STARTING_SCENARIOS[1];
  relocateAdultToHiri(state, "p3", hiri.id);

  const hhId = hiri.households[0].id;
  const stoneBefore = state.stores.stone;
  const marriage = establishUrbanHouseholdMarriage(state, hiri.id, hhId, "p3", partner, "stone");
  assert.equal(marriage.ok, true);
  assert.ok(state.stores.stone < stoneBefore, "Canonical #5 payment must deduct real resources");

  const p3 = state.people.find((p) => p.id === "p3");
  const bride = marriage.woman;
  assert.equal(p3.headOfHouseholdId, hhId);
  assert.equal(bride.headOfHouseholdId, hhId);
  assert.equal(validateEtxeFounder(p3).ok, false, "Married urban head cannot be double-booked elsewhere");
  assert.equal(movePerson(state, p3.id, "etxe-1"), false, "Married urban head cannot abandon household");

  const hhStatus = getUrbanHouseholdStatus(state, hiri, hiri.households[0]);
  assert.equal(hhStatus.status, "active_couple");
  assert.equal(hhStatus.canHaveBirths, true);
  assert.ok(bride.surnames.length >= 1);

  // Advance Winter turns until the real urban couple has at least one child (deterministic non-fatal seed)
  state.rngState = 123456;
  let bornChild = null;
  for (let i = 0; i < 40 && !bornChild; i += 1) {
    state.date.seasonIndex = 3; // Winter rollover each step
    state.stores.food = 150;
    advanceSeason(state, { advanceNeighbors: false, runClerks: false });
    bornChild = state.people.find(
      (p) => p.residenceId === hiri.id && Array.isArray(p.parentIds) && p.parentIds.includes(p3.id) && p.parentIds.includes(bride.id)
    );
  }
  assert.ok(bornChild, "Active urban couple must produce a persistent child tied to parents and household");
  assert.equal(bornChild.householdId, hhId);
  assert.ok(Array.isArray(bornChild.surnames) && bornChild.surnames.length >= 2);
});

test("#119 Slice 2: urban household death triggers needs_succession with blocker/earliest successor and preserves lineage on inheritance", () => {
  const state = makeHiriState();
  const hiri = state.residences[1];
  relocateAdultToHiri(state, "p3", hiri.id);
  const hhId = hiri.households[0].id;
  const marriage = establishUrbanHouseholdMarriage(state, hiri.id, hhId, "p3", STARTING_SCENARIOS[1], "wood");
  assert.equal(marriage.ok, true);
  const originalName = hiri.households[0].name;

  // Kill the father and remove eligible adult heir p4, add a 9-year-old boy maturing in 3 years
  state.people.find((p) => p.id === "p3").alive = false;
  state.people = state.people.filter((p) => p.id !== "p4");
  state.people.push({
    id: "p-boy",
    givenName: "Unai",
    surname: "Irizar",
    surnames: ["Irizar"],
    sex: "M",
    age: 9,
    alive: true,
    residenceId: hiri.id,
    householdId: hhId,
    occupation: "Unassigned",
    role: "child"
  });

  const hhStatus = getUrbanHouseholdStatus(state, hiri, hiri.households[0]);
  assert.equal(hhStatus.status, "needs_succession");
  assert.equal(hhStatus.earliestSuccessor.id, "p-boy");
  assert.equal(hhStatus.earliestSuccessor.yearsUntilReady, 3);
  assert.match(hhStatus.blocker, /Unai Irizar in 3y/);

  // Mature the boy and inherit the urban household
  const boy = state.people.find((p) => p.id === "p-boy");
  boy.age = 16;
  const inherited = inheritUrbanHouseholdWithMarriage(
    state,
    hiri.id,
    hhId,
    boy.id,
    STARTING_SCENARIOS[2],
    "stone"
  );
  assert.equal(inherited.ok, true);
  assert.equal(hiri.households[0].name, originalName, "Ancestral household name preserved");
  assert.equal(hiri.households[0].generation, 2);
  assert.equal(hiri.households[0].pastHeadCouples.length, 1);
  assert.equal(marriage.woman.headOfHouseholdId, null, "Surviving former mother stays elder without double headship");
  assert.equal(boy.headOfHouseholdId, hhId);
});

test("#119 Slice 2: legacy v1 Hiri/Herri saves migrate deterministically without mutating rngState", () => {
  const legacy = makeHiriState({
    people: [
      { id: "p1", givenName: "Mikel", surname: "Irizar", sex: "M", age: 30, alive: true, residenceId: "etxe-1", headOfResidenceId: "etxe-1", spouseId: "p2", occupation: "Farmer", role: "head" },
      { id: "p2", givenName: "Miren", surname: "Etxeberria", sex: "F", age: 28, alive: true, residenceId: "etxe-1", headOfResidenceId: "etxe-1", spouseId: "p1", occupation: "Farmer", role: "head" },
      { id: "p3", givenName: "Ander", surname: "Otegi", sex: "M", age: 25, alive: true, residenceId: "hiri-1", spouseId: "p4", occupation: "Clerk", role: "member" },
      { id: "p4", givenName: "Ane", surname: "Aldaz", sex: "F", age: 24, alive: true, residenceId: "hiri-1", spouseId: "p3", occupation: "Auto", role: "member" },
      { id: "p5", givenName: "Oier", surname: "Garate", sex: "M", age: 20, alive: true, residenceId: "hiri-1", occupation: "Auto", role: "member" }
    ]
  });
  // Simulate a pre-Slice-2 legacy save lacking households[] and clerk
  delete legacy.residences[1].households;
  delete legacy.residences[1].clerk;
  legacy.residences.push({
    id: "herri-1",
    tier: "herri",
    name: "Goiko Herri",
    coords: [43.264, -1.976],
    foundedYear: 1210,
    opened: true,
    capacity: HERRI_CAPACITY,
    householdCap: HERRI_HOUSEHOLD_CAP,
    influenceRadiusKm: HERRI_RADIUS_KM
  });
  const rngBefore = legacy.rngState;
  const serialized = serializeSave(legacy, { exportedAt: "2026-12-26T12:00:00.000Z" });
  const reloaded1 = parseAndValidateSave(serialized);
  assert.equal(reloaded1.ok, true);
  assert.equal(reloaded1.state.rngState, rngBefore, "Migration must never consume rngState");

  const hiri1 = reloaded1.state.residences.find((r) => r.id === "hiri-1");
  assert.equal(hiri1.households.length, 2, "Married couple + single migrant form 2 real households");
  assert.equal(getHiriSummary(reloaded1.state, hiri1).activeCouplesCount, 1);
  assert.equal(getHiriSummary(reloaded1.state, hiri1).awaitingSpouseCount, 1);
  assert.equal(getHerriSummary(reloaded1.state, reloaded1.state.residences.find((r) => r.id === "herri-1")).householdsUsed, 0);

  // Idempotent round-trip reload
  const reloaded2 = parseAndValidateSave(serializeSave(reloaded1.state, { exportedAt: "2026-12-26T12:00:00.000Z" }));
  assert.equal(reloaded2.ok, true);
  assert.deepEqual(
    reloaded2.state.residences.find((r) => r.id === "hiri-1").households,
    hiri1.households
  );

  // Also smoke-migrate late-game-1365.json if present in repo
  const lateFixturePath = path.resolve("docs/mockups/ux-audio-review/fixtures/late-game-1365.json");
  if (fs.existsSync(lateFixturePath)) {
    const raw = fs.readFileSync(lateFixturePath, "utf8");
    const parsedLate = parseAndValidateSave(raw);
    assert.equal(parsedLate.ok, true, `late-game-1365.json should migrate cleanly: ${parsedLate.message ?? ""}`);
  }
});

test("#119 Slice 2: herri and hiri hubs are never flagged as single-couple inheritable etxeak or inheritance proposals", () => {
  const state = makeHiriState();
  state.residences.push({
    id: "herri-1",
    tier: "herri",
    name: "Goiko Herri",
    coords: [43.264, -1.976],
    foundedYear: 1210,
    opened: true,
    headPersonIds: [],
    capacity: HERRI_CAPACITY,
    householdCap: HERRI_HOUSEHOLD_CAP,
    influenceRadiusKm: HERRI_RADIUS_KM,
    households: []
  });
  const hiri = state.residences.find((r) => r.id === "hiri-1");
  const herri = state.residences.find((r) => r.id === "herri-1");
  assert.equal(isEtxeInheritable(state, hiri), false);
  assert.equal(isEtxeInheritable(state, herri), false);

  syncHouseholdProposals(state, STARTING_SCENARIOS);
  const hubInheritanceProposals = (state.proposals?.items ?? []).filter(
    (p) => p.kind === "inheritance" && (p.residenceId === "hiri-1" || p.residenceId === "herri-1")
  );
  assert.equal(hubInheritanceProposals.length, 0, "Hub buildings must never emit single-couple inheritance proposals");
});
