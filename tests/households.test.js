import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { MALE_GIVEN_NAMES, FEMALE_GIVEN_NAMES } from "../src/names.js";
import {
  BASE_BRIDE_VALUE,
  MIN_BRIDE_VALUE,
  establishEtxeWithMarriage,
  getBridePaymentQuote,
  getBrideRequiredValue,
  getEligibleEtxeFounders,
  getEtxeHouseholdSummary,
  getFamilyEtxeSummaries,
  getMarriageOptions,
  isEligibleFoundingSpouse,
  validateEtxeFounder
} from "../src/households.js";
import { advanceSeason, createGame, ETXE_CAPACITY, movePerson } from "../src/simulation.js";

function addClosedEtxe(state) {
  const residence = {
    id: "etxe-2",
    name: "Etxe 2",
    coords: [43.3, -1.855],
    foundedYear: state.date.year,
    opened: false,
    openedYear: null,
    headPersonIds: [],
    capacity: ETXE_CAPACITY
  };
  state.residences.push(residence);
  return residence;
}

test("eligible etxe founders are working-age unmarried men who are not already heads", () => {
  const state = createGame(STARTING_SCENARIOS[1]);
  const eligible = getEligibleEtxeFounders(state);

  assert.ok(eligible.length >= 1);
  assert.ok(
    eligible.every(
      (person) =>
        person.sex === "M" &&
        person.age >= 12 &&
        !person.spouseId &&
        !person.headOfResidenceId
    )
  );
  assert.equal(
    eligible.some((person) => person.role === "head"),
    false
  );
});

test("bride value starts at 10 and falls by one per distinct trade year to a minimum of 3", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partnerId = STARTING_SCENARIOS[1].id;

  assert.equal(BASE_BRIDE_VALUE, 10);
  assert.equal(MIN_BRIDE_VALUE, 3);
  assert.equal(getBrideRequiredValue(state, partnerId), 10);

  state.commerce.tradeYearsByPartner[partnerId] = [1100, 1101, 1102];
  assert.equal(getBrideRequiredValue(state, partnerId), 7);

  state.commerce.tradeYearsByPartner[partnerId] = [
    1100, 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109
  ];
  assert.equal(getBrideRequiredValue(state, partnerId), 3);
});

test("marriage payment rounds up when a resource cannot match the exact value", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partnerId = STARTING_SCENARIOS[1].id;

  const quote = getBridePaymentQuote(state, partnerId, "stone");
  assert.equal(quote.requiredValue, 10);
  assert.equal(quote.amount, 4);
  assert.equal(quote.paidValue, 12);
  assert.equal(quote.overpayValue, 2);
});

test("opening a new etxe marries an eligible man to a woman from the selected family", () => {
  const state = createGame(STARTING_SCENARIOS[1]);
  const residence = addClosedEtxe(state);
  const founder = getEligibleEtxeFounders(state)[0];
  const partner = STARTING_SCENARIOS[0];
  state.stores.stone = 20;

  const beforeStone = state.stores.stone;
  const result = establishEtxeWithMarriage(
    state,
    residence.id,
    founder.id,
    partner,
    "stone"
  );

  assert.equal(result.ok, true);
  assert.equal(residence.opened, true);
  assert.deepEqual(residence.headPersonIds, [founder.id, result.woman.id]);
  assert.equal(founder.residenceId, residence.id);
  assert.equal(founder.headOfResidenceId, residence.id);
  assert.equal(founder.spouseId, result.woman.id);
  assert.equal(result.woman.spouseId, founder.id);
  assert.equal(result.woman.residenceId, residence.id);
  assert.equal(result.woman.originScenarioId, partner.id);
  assert.equal(state.stores.stone, beforeStone - 4);
  assert.equal(residence.name, founder.surname + " " + result.woman.surname);
});

test("an etxe head cannot be used to found another etxe", () => {
  const state = createGame(STARTING_SCENARIOS[1]);
  const first = addClosedEtxe(state);
  const founder = getEligibleEtxeFounders(state)[0];
  const partner = STARTING_SCENARIOS[0];
  state.stores.food = 100;

  assert.equal(
    establishEtxeWithMarriage(state, first.id, founder.id, partner, "food").ok,
    true
  );

  const second = {
    id: "etxe-3",
    name: "Etxe 3",
    coords: [43.302, -1.857],
    foundedYear: state.date.year,
    opened: false,
    openedYear: null,
    headPersonIds: [],
    capacity: ETXE_CAPACITY
  };
  state.residences.push(second);

  const result = establishEtxeWithMarriage(
    state,
    second.id,
    founder.id,
    STARTING_SCENARIOS[2],
    "food"
  );
  assert.equal(result.ok, false);
});

test("female family members cannot found a new etxe and invalid spouse candidates are rejected", () => {
  const state = createGame(STARTING_SCENARIOS[1]);
  const residence = addClosedEtxe(state);
  const woman = state.people.find((person) => person.sex === "F" && person.age >= 12 && !person.headOfResidenceId);
  assert.ok(woman);
  state.stores.stone = 20;

  assert.equal(validateEtxeFounder(woman).ok, false);
  const femaleFounderAttempt = establishEtxeWithMarriage(
    state,
    residence.id,
    woman.id,
    STARTING_SCENARIOS[0],
    "stone"
  );
  assert.equal(femaleFounderAttempt.ok, false);
  assert.match(femaleFounderAttempt.message, /man/i);
  assert.equal(residence.opened, false);
  assert.equal(state.stores.stone, 20);

  const maleFounder = getEligibleEtxeFounders(state)[0];
  assert.ok(maleFounder);
  assert.equal(isEligibleFoundingSpouse({ givenName: "Eneko", surname: "Irizar", sex: "M", age: 20 }), false);
  const invalidSpouseAttempt = establishEtxeWithMarriage(
    state,
    residence.id,
    maleFounder.id,
    STARTING_SCENARIOS[0],
    "stone",
    { spouseCandidate: { givenName: "Eneko", surname: "Irizar", sex: "M", age: 20, originScenarioId: STARTING_SCENARIOS[0].id } }
  );
  assert.equal(invalidSpouseAttempt.ok, false);
  assert.match(invalidSpouseAttempt.message, /woman/i);
  assert.equal(residence.opened, false);
  assert.equal(state.stores.stone, 20);
});

test("newborn children receive sex-appropriate given names and existing headship is untouched", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const initialHeadIds = [...state.residences[0].headPersonIds];
  const maleNames = new Set(MALE_GIVEN_NAMES);
  const femaleNames = new Set(FEMALE_GIVEN_NAMES);

  for (let i = 0; i < 40; i += 1) {
    state.stores.food = 100;
    advanceSeason(state);
  }

  const newborns = state.people.filter((person) => person.id.startsWith("p") && Number(person.id.slice(1)) > 7);
  for (const child of newborns) {
    if (child.sex === "M") assert.ok(maleNames.has(child.givenName), `Unexpected male name: ${child.givenName}`);
    if (child.sex === "F") assert.ok(femaleNames.has(child.givenName), `Unexpected female name: ${child.givenName}`);
  }
  assert.deepEqual(state.residences[0].headPersonIds, initialHeadIds);
});

test("etxe household browser lists each etxe, tracks living residents across moves/births/deaths, and preserves kinship", () => {
  const state = createGame(STARTING_SCENARIOS[1]); // Oiarbide Aranburu
  const second = addClosedEtxe(state);
  const founder = getEligibleEtxeFounders(state)[0]; // Eneko Oiarbide
  const originalParents = [...founder.parentIds];
  state.stores.stone = 20;

  assert.equal(getFamilyEtxeSummaries(state).length, 2);
  assert.equal(getEtxeHouseholdSummary(state, second.id).population, 0);

  const opened = establishEtxeWithMarriage(state, second.id, founder.id, STARTING_SCENARIOS[0], "stone");
  assert.equal(opened.ok, true);

  const mover = state.people.find((p) => p.alive && !p.headOfResidenceId && p.residenceId === "etxe-1");
  assert.ok(mover);
  assert.equal(movePerson(state, mover.id, second.id), true);

  let etxe1 = getEtxeHouseholdSummary(state, "etxe-1");
  let etxe2 = getEtxeHouseholdSummary(state, second.id);
  assert.equal(etxe2.population, 3);
  assert.ok(etxe2.residents.some((p) => p.id === founder.id));
  assert.ok(etxe2.residents.some((p) => p.id === mover.id));
  assert.equal(etxe1.residents.some((p) => p.id === founder.id), false);
  // Kinship stays intact even after moving to the new etxe
  assert.deepEqual(founder.parentIds, originalParents);

  // Deceased relative disappears from current household roster while staying in ancestry
  mover.alive = false;
  etxe2 = getEtxeHouseholdSummary(state, second.id);
  assert.equal(etxe2.population, 2);
  assert.equal(etxe2.residents.some((p) => p.id === mover.id), false);
  assert.ok(state.people.some((p) => p.id === mover.id && !p.alive));
});

test("getMarriageOptions excludes player family, sorts discounted/closest partners first, and picks exact affordable payment", () => {
  const state = createGame(STARTING_SCENARIOS[0]); // Irizar Etxezarreta
  const tradedPartner = STARTING_SCENARIOS[2];
  state.commerce.tradeYearsByPartner[tradedPartner.id] = [1100, 1101, 1102];
  state.stores.food = 10;
  state.stores.wood = 0;
  state.stores.stone = 2;

  const options = getMarriageOptions(state, STARTING_SCENARIOS);
  assert.equal(options.length, STARTING_SCENARIOS.length - 1);
  assert.equal(options.some((opt) => opt.partner.id === state.scenarioId), false);

  const first = options[0];
  assert.equal(first.partner.id, tradedPartner.id);
  assert.equal(first.tradeYears, 3);
  assert.equal(first.requiredValue, 7);
  assert.equal(first.affordable, true);
  assert.equal(first.defaultPaymentResource, "food");

  for (let i = 1; i < options.length - 1; i += 1) {
    assert.equal(options[i].requiredValue <= options[i + 1].requiredValue, true);
    if (options[i].requiredValue === options[i + 1].requiredValue) {
      assert.equal(options[i].distanceKm <= options[i + 1].distanceKm, true);
    }
  }
});
