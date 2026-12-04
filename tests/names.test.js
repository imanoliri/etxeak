import test from "node:test";
import assert from "node:assert/strict";

import {
  FAMILY_SURNAMES,
  FEMALE_GIVEN_NAMES,
  MALE_GIVEN_NAMES,
  pickMarriageGivenName,
  pickMarriageSurname
} from "../src/names.js";
import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { establishEtxeWithMarriage, getMarriageCandidate } from "../src/households.js";

test("name and surname pools are large, unique, and disjoint by sex", () => {
  assert.equal(MALE_GIVEN_NAMES.length >= 30, true);
  assert.equal(FEMALE_GIVEN_NAMES.length >= 30, true);
  assert.equal(FAMILY_SURNAMES.length >= 36, true);

  assert.equal(new Set(MALE_GIVEN_NAMES).size, MALE_GIVEN_NAMES.length);
  assert.equal(new Set(FEMALE_GIVEN_NAMES).size, FEMALE_GIVEN_NAMES.length);
  assert.equal(new Set(FAMILY_SURNAMES).size, FAMILY_SURNAMES.length);

  const maleSet = new Set(MALE_GIVEN_NAMES);
  for (const name of FEMALE_GIVEN_NAMES) {
    assert.equal(maleSet.has(name), false, `Overlap across male/female pools: ${name}`);
  }
});

test("newborn naming avoids duplicating living family members and stays deterministic", () => {
  const runA = createGame(STARTING_SCENARIOS[0]);
  const runB = createGame(STARTING_SCENARIOS[0]);
  const initialNames = new Set(runA.people.map((person) => person.givenName));

  for (let i = 0; i < 40; i += 1) {
    runA.stores.food = 100;
    runB.stores.food = 100;
    advanceSeason(runA);
    advanceSeason(runB);
  }

  assert.deepEqual(
    runA.people.map((p) => `${p.givenName} ${p.surname}`),
    runB.people.map((p) => `${p.givenName} ${p.surname}`)
  );

  const newborns = runA.people.filter((person) => person.id.startsWith("p") && Number(person.id.slice(1)) > 7);
  for (const child of newborns) {
    assert.equal(initialNames.has(child.givenName), false, `Expected newborn not to repeat initial living name ${child.givenName}`);
  }
});

test("repeated marriages into one partner family yield distinct bride given names and branch surnames", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partner = STARTING_SCENARIOS[1]; // Oiarbide Aranburu
  state.stores.food = 100;

  // Add two eligible unmarried founders and two closed etxeak
  state.people.push(
    {
      id: "m-extra-1",
      givenName: "Antso",
      surname: "Irizar",
      sex: "M",
      age: 18,
      role: "family",
      occupation: "Farmer",
      alive: true,
      residenceId: "etxe-1"
    },
    {
      id: "m-extra-2",
      givenName: "Orti",
      surname: "Irizar",
      sex: "M",
      age: 19,
      role: "family",
      occupation: "Herder",
      alive: true,
      residenceId: "etxe-1"
    }
  );
  state.residences.push(
    { id: "r2", name: "New etxe 2", coords: [43.26, -1.97], opened: false, headPersonIds: [] },
    { id: "r3", name: "New etxe 3", coords: [43.262, -1.972], opened: false, headPersonIds: [] },
    { id: "r4", name: "New etxe 4", coords: [43.263, -1.973], opened: false, headPersonIds: [] }
  );

  const firstCand = getMarriageCandidate(state, partner);
  assert.equal(firstCand.surname, "Oiarbide");
  const m1 = establishEtxeWithMarriage(state, "r2", "p3", partner, "food");
  assert.equal(m1.ok, true);

  const secondCand = getMarriageCandidate(state, partner);
  assert.notEqual(secondCand.givenName, m1.woman.givenName);
  assert.notEqual(secondCand.surname, m1.woman.surname);
  const m2 = establishEtxeWithMarriage(state, "r3", "m-extra-1", partner, "food");
  assert.equal(m2.ok, true);

  const thirdGiven = pickMarriageGivenName(state, partner, 2);
  const thirdSurname = pickMarriageSurname(state, partner, 2);
  assert.equal(new Set([m1.woman.givenName, m2.woman.givenName, thirdGiven]).size, 3);
  assert.equal(new Set([m1.woman.surname, m2.woman.surname, thirdSurname]).size, 3);
  assert.equal(new Set([m1.residence.name, m2.residence.name, `Irizar ${thirdSurname}`]).size, 3);
});
