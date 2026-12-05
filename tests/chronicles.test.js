import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { tradeWithFamily } from "../src/commerce.js";
import { establishEtxeWithMarriage } from "../src/households.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import {
  advanceSeason,
  createGame,
  movePerson,
  setOccupation,
  startProject
} from "../src/simulation.js";
import {
  buildLifeTimelineData,
  closeOccupationSpell,
  computeInitialTimelineScrollLeft,
  ensureChronicleState,
  formatDeathSummary,
  groupTimelineRowsByEtxe,
  queryChronicleEvents,
  recordChronicleEvent,
  toTimelineTick
} from "../src/chronicles.js";
import fs from "node:fs";
import path from "node:path";

test("createGame initializes chronicle with founding event and initial occupation spells", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  assert.ok(state.chronicle);
  assert.ok(state.chronicle.events.length >= 1);
  assert.equal(state.chronicle.events[0].category, "household");

  const timeline = buildLifeTimelineData(state);
  assert.equal(timeline.rows.length, state.people.length);
  const childRow = timeline.rows.find((row) => row.person.age < 12);
  assert.equal(childRow.spells[0].occupation, "Child");
  const farmerRow = timeline.rows.find((row) => row.person.id === "p1");
  assert.equal(farmerRow.spells[0].occupation, "Farmer");
});

test("occupation changes, same-season updates, moves, builds, trades, marriages, and deaths record accurately", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 40;
  state.stores.stone = 20;
  const worker = state.people.find((person) => person.id === "p1");
  const eligibleFounder = state.people.find((person) => person.id === "p3");

  // Two changes in Spring 1100 should update the spell at tick 0 without zero-length duplicates
  assert.equal(setOccupation(state, worker.id, "Herder"), true);
  assert.equal(setOccupation(state, worker.id, "Forestry"), true);
  assert.equal(state.chronicle.occupationSpells[worker.id].length, 1);
  assert.equal(state.chronicle.occupationSpells[worker.id][0].occupation, "Forestry");

  advanceSeason(state); // Summer 1100
  assert.equal(setOccupation(state, worker.id, "Farmer"), true);
  const spells = state.chronicle.occupationSpells[worker.id];
  assert.equal(spells.length, 2);
  assert.equal(spells[0].occupation, "Forestry");
  assert.equal(spells[0].endTick, toTimelineTick(1100, 1));
  assert.equal(spells[1].occupation, "Farmer");
  assert.equal(spells[1].startTick, toTimelineTick(1100, 1));
  assert.equal(spells[1].endTick, null);

  // Commerce & Marriage + Move
  const partner = STARTING_SCENARIOS[1];
  const tradeRes = tradeWithFamily(state, partner, "stone", "wood", 1);
  assert.equal(tradeRes.ok, true);

  assert.equal(setOccupation(state, eligibleFounder.id, "Builder"), true);
  assert.equal(startProject(state, "etxe", [43.265, -1.976]).ok, true);
  for (let i = 0; i < 4; i += 1) advanceSeason(state);
  const etxe2 = state.residences.find((r) => !r.opened);
  assert.ok(etxe2);

  const marriageRes = establishEtxeWithMarriage(state, etxe2.id, eligibleFounder.id, partner, "wood");
  assert.equal(marriageRes.ok, true);

  const mover = state.people.find(
    (person) => person.alive && !person.headOfResidenceId && person.residenceId !== etxe2.id
  );
  assert.ok(mover);
  assert.equal(movePerson(state, mover.id, etxe2.id), true);

  // Simulate death
  mover.alive = false;
  mover.diedYear = state.date.year;
  mover.diedSeasonIndex = state.date.seasonIndex;
  closeOccupationSpell(state, mover.id);
  recordChronicleEvent(state, {
    category: "death",
    personIds: [mover.id],
    text: `${mover.givenName} ${mover.surname} died at age ${mover.age}.`
  });

  const allEvents = queryChronicleEvents(state);
  assert.ok(allEvents.length >= 6);
  for (let i = 1; i < allEvents.length; i += 1) {
    assert.ok(allEvents[i - 1].tick >= allEvents[i].tick, "events must be sorted newest first");
  }

  const workerEvents = queryChronicleEvents(state, { personId: worker.id, categoryGroup: "people" });
  assert.ok(workerEvents.some((ev) => ev.category === "occupation"));
  assert.equal(workerEvents.every((ev) => ev.personIds.includes(worker.id)), true);

  const economyEvents = queryChronicleEvents(state, { categoryGroup: "economy" });
  assert.ok(economyEvents.some((ev) => ev.category === "trade"));
  assert.ok(economyEvents.some((ev) => ev.category === "build"));

  const timeline = buildLifeTimelineData(state);
  const deadRow = timeline.rows.find((row) => row.person.id === mover.id);
  assert.ok(deadRow);
  assert.equal(deadRow.alive, false);
  assert.ok(deadRow.events.some((ev) => ev.category === "death"));
});

test("save/load preserves chronicle bit-for-bit and upgrades legacy saves missing chronicle", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  setOccupation(state, "p1", "Forestry");
  advanceSeason(state);

  const payload = exportSavePayload(state);
  const parsed = parseAndValidateSave(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.state.chronicle, state.chronicle);

  delete payload.state.chronicle;
  payload.state.history.push({ year: 1100, season: 0, text: "Legacy seasonal note." });
  const upgraded = parseAndValidateSave(JSON.stringify(payload));
  assert.equal(upgraded.ok, true);
  ensureChronicleState(upgraded.state);
  assert.ok(upgraded.state.chronicle.events.some((ev) => ev.text === "Legacy seasonal note."));
  assert.ok(upgraded.state.chronicle.occupationSpells.p1.length >= 1);
});

test("Chronicles groups living and deceased people by etxe, formats age at death, and opens scrolled to latest date", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.wood = 40;
  state.stores.stone = 20;
  const founder = state.people.find((p) => p.id === "p3");
  setOccupation(state, founder.id, "Builder");
  assert.equal(startProject(state, "etxe", [43.265, -1.976]).ok, true);
  for (let i = 0; i < 4; i += 1) advanceSeason(state, { advanceNeighbors: false });
  const etxe2 = state.residences.find((r) => !r.opened);
  assert.ok(etxe2);
  assert.equal(establishEtxeWithMarriage(state, etxe2.id, founder.id, STARTING_SCENARIOS[1], "wood").ok, true);

  // Mark one deceased in etxe-1 with exact age at death, one deceased in etxe-2, and a legacy record missing age/etxe
  const p1 = state.people.find((p) => p.id === "p1");
  p1.alive = false;
  p1.diedYear = 1162;
  p1.ageAtDeath = 47;
  p1.diedResidenceId = "etxe-1";

  const bride = state.people.find((p) => p.residenceId === etxe2.id && p.sex === "F");
  bride.alive = false;
  bride.diedYear = 1140;
  bride.bornYear = 1110;
  bride.ageAtDeath = undefined;
  bride.diedResidenceId = etxe2.id;

  state.people.push({
    id: "p-legacy",
    givenName: "Otxoa",
    surname: "Legacy",
    sex: "M",
    age: undefined,
    bornYear: undefined,
    alive: false,
    diedYear: 1125,
    residenceId: "etxe-missing"
  });

  const timeline = buildLifeTimelineData(state);
  assert.equal(timeline.etxeGroups.length, 3);
  assert.equal(timeline.etxeGroups[0].residenceId, "etxe-1");
  assert.equal(timeline.etxeGroups[1].residenceId, etxe2.id);
  assert.equal(timeline.etxeGroups[2].label, "Unknown etxe");
  assert.equal(timeline.etxeGroups[2].known, false);

  const p1Row = timeline.etxeGroups[0].rows.find((r) => r.person.id === "p1");
  assert.equal(p1Row.deathSummary, "Died 1162, age 47");

  const brideRow = timeline.etxeGroups[1].rows.find((r) => r.person.id === bride.id);
  assert.equal(brideRow.deathSummary, "Died 1140, age 30");

  const legacyRow = timeline.etxeGroups[2].rows.find((r) => r.person.id === "p-legacy");
  assert.equal(legacyRow.deathSummary, "Died 1125");
  assert.equal(formatDeathSummary(legacyRow.person), "Died 1125");

  // Timeline initial scroll starts at rightmost (latest) date and preserves scroll on updates
  assert.equal(computeInitialTimelineScrollLeft(1280, 740), 540);
  assert.equal(computeInitialTimelineScrollLeft(500, 740), 0);

  const uiJs = fs.readFileSync(path.join(process.cwd(), "src", "ui.js"), "utf8");
  const mainJs = fs.readFileSync(path.join(process.cwd(), "src", "main.js"), "utf8");
  assert.match(uiJs, /computeInitialTimelineScrollLeft/);
  assert.match(uiJs, /options\.preserveScroll/);
  assert.match(mainJs, /preserveScroll:\s*true/);
});
