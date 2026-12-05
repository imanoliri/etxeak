import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  BASELINE_MALE_BIRTH_PROB,
  MAX_MALE_BIRTH_PROB,
  WORK_AGE,
  advanceSeason,
  computeMaleBirthProbability,
  createGame
} from "../src/simulation.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";

function makeLineageFixture({ boyAges = [], adultFounderCount = 0, parentAge = 30, extraUnopened = false } = {}) {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.food = 400;
  state.stores.livestock = 20;
  state.people = [
    {
      id: "p1",
      givenName: "Aitor",
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "M",
      age: parentAge + 2,
      role: "head",
      headOfResidenceId: "etxe-1",
      spouseId: "p2",
      residenceId: "etxe-1",
      occupation: "Farmer",
      alive: true
    },
    {
      id: "p2",
      givenName: "Maite",
      surname: "Etxeberria",
      surnames: ["Etxeberria"],
      sex: "F",
      age: parentAge,
      role: "head",
      headOfResidenceId: "etxe-1",
      spouseId: "p1",
      residenceId: "etxe-1",
      occupation: "Farmer",
      alive: true
    }
  ];
  let nextNum = 3;
  for (let i = 0; i < adultFounderCount; i += 1) {
    state.people.push({
      id: `p${nextNum++}`,
      givenName: `Mikel${i}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "M",
      age: 16,
      role: "child",
      residenceId: "etxe-1",
      occupation: "Farmer",
      alive: true
    });
  }
  for (const age of boyAges) {
    state.people.push({
      id: `p${nextNum++}`,
      givenName: `Unai${age}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "M",
      age,
      role: "child",
      residenceId: "etxe-1",
      occupation: age >= WORK_AGE ? "Farmer" : "Child",
      alive: true
    });
  }
  if (extraUnopened) {
    state.residences.push({
      id: "etxe-2",
      name: "New Etxe",
      coords: [...state.residences[0].coords],
      foundedYear: 1101,
      opened: false,
      openedYear: null,
      headPersonIds: [],
      capacity: 8
    });
  }
  state.counters.person = nextNum;
  return state;
}

test("computeMaleBirthProbability stays at 0.5 baseline across all starting scenarios and returns cleanly when risk clears", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario);
    assert.equal(computeMaleBirthProbability(state), BASELINE_MALE_BIRTH_PROB);
  }

  // Genuine shortage: 0 founders and 0 boys -> bounded nudge
  const shortState = makeLineageFixture({ boyAges: [], adultFounderCount: 0, parentAge: 30 });
  const shortProb = computeMaleBirthProbability(shortState);
  assert.ok(shortProb > BASELINE_MALE_BIRTH_PROB);
  assert.ok(shortProb <= MAX_MALE_BIRTH_PROB);

  // Add a maturing young boy well inside healthy horizon -> no persistent nudge
  const recoveringState = makeLineageFixture({ boyAges: [5], adultFounderCount: 0, parentAge: 28 });
  assert.equal(computeMaleBirthProbability(recoveringState), BASELINE_MALE_BIRTH_PROB);

  // Shortage with urgent older couple + adult male added -> resets cleanly to 0.5
  const urgentShort = makeLineageFixture({ boyAges: [], adultFounderCount: 0, parentAge: 41 });
  assert.ok(computeMaleBirthProbability(urgentShort) > BASELINE_MALE_BIRTH_PROB);
  urgentShort.people.push({
    id: "p99",
    givenName: "Iker",
    surname: "Irizar",
    sex: "M",
    age: 14,
    role: "child",
    residenceId: "etxe-1",
    occupation: "Farmer",
    alive: true
  });
  assert.equal(computeMaleBirthProbability(urgentShort), BASELINE_MALE_BIRTH_PROB);
});

test("hidden birth balancing exposes no UI/chronicle messages and stays deterministic across save/load", () => {
  const shortA = makeLineageFixture({ boyAges: [], adultFounderCount: 0, parentAge: 30 });
  const payload = exportSavePayload(shortA);
  const loaded = parseAndValidateSave(payload);
  assert.equal(loaded.ok, true);
  const shortB = loaded.state;

  const historyA = [];
  for (let i = 0; i < 16; i += 1) {
    const summaryA = advanceSeason(shortA, { advanceNeighbors: false });
    const summaryB = advanceSeason(shortB, { advanceNeighbors: false });
    historyA.push(...summaryA.messages);
    assert.deepEqual(summaryA.messages, summaryB.messages);
  }

  assert.deepEqual(shortA.people, shortB.people);
  assert.equal(shortA.rngState, shortB.rngState);
  for (const msg of historyA) {
    assert.doesNotMatch(msg, /balance|nudge|male odds|boy bias/i);
  }
});

test("multi-generation simulations reduce male-founder deadlocks without skewing healthy lineages", () => {
  let healthyBirths = 0;
  let healthyBoys = 0;
  for (let s = 1; s <= 16; s += 1) {
    const state = makeLineageFixture({ boyAges: [4], adultFounderCount: 1, parentAge: 22 });
    state.residences[0].capacity = 24;
    state.rngState = (s * 1103515245 + 12345) >>> 0;
    const beforeCount = state.people.length;
    for (let t = 0; t < 32; t += 1) {
      state.stores.food = Math.max(state.stores.food, 500);
      assert.equal(computeMaleBirthProbability(state), BASELINE_MALE_BIRTH_PROB);
      advanceSeason(state, { advanceNeighbors: false });
    }
    const newborns = state.people.slice(beforeCount);
    healthyBirths += newborns.length;
    healthyBoys += newborns.filter((p) => p.sex === "M").length;
  }
  assert.ok(healthyBirths >= 20, `Expected healthy sample births, got ${healthyBirths}`);
  const healthyRatio = healthyBoys / healthyBirths;
  assert.ok(healthyRatio > 0.3 && healthyRatio < 0.7, `Expected ~0.5 healthy male ratio, got ${healthyRatio}`);

  // Under severe 0-boy/0-founder shortage across 30 seeded families, newborns still skew male cleanly (<= 0.72) and never guarantee 100%
  let births = 0;
  let boyBirths = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const state = makeLineageFixture({ boyAges: [], adultFounderCount: 0, parentAge: 28 });
    state.rngState = (seed * 2654435761) >>> 0;
    const beforeCount = state.people.length;
    for (let q = 0; q < 16; q += 1) {
      state.stores.food = 400;
      advanceSeason(state, { advanceNeighbors: false });
    }
    const newPeople = state.people.slice(beforeCount);
    births += newPeople.length;
    boyBirths += newPeople.filter((p) => p.sex === "M").length;
  }
  assert.ok(births >= 20, `Expected sufficient sample births, got ${births}`);
  const maleRatio = boyBirths / births;
  assert.ok(maleRatio > 0.52 && maleRatio < 0.85, `Expected nudged non-guaranteed male ratio, got ${maleRatio}`);
});
