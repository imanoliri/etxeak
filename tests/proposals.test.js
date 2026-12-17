import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, ETXE_CAPACITY } from "../src/simulation.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import { getLivingLivestock } from "../src/livestock.js";
import {
  DEFAULT_PROPOSAL_PAYMENT,
  acceptProposal,
  declineProposal,
  editProposal,
  evaluateSuccessionOutlooks,
  setProposalsEnabled,
  syncHouseholdProposals
} from "../src/proposals.js";

test("proposals are enabled by default (toggleable OFF) and inheritances default to animals (livestock) without silently switching", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partners = STARTING_SCENARIOS;
  assert.equal(state.proposals.enabled, true);

  // Turn off heads so etxe-1 needs inheritance
  state.residences[0].headPersonIds = [];
  state.animals = [];
  state.stores.livestock = 0;

  // Turning proposals OFF prevents seasonal advance from creating proposals and persists across save/load
  setProposalsEnabled(state, false, partners);
  advanceSeason(state, { advanceNeighbors: false, scenarios: partners });
  assert.equal(state.proposals.enabled, false);
  assert.equal(state.proposals.items.length, 0);
  const offLoaded = parseAndValidateSave(exportSavePayload(state, partners, {}), partners);
  assert.equal(offLoaded.ok, true);
  assert.equal(offLoaded.state.proposals.enabled, false);

  // Turning proposals ON prepares editable proposal defaulting to livestock & showing shortfall explicitly
  setProposalsEnabled(state, true, partners);
  assert.equal(state.proposals.enabled, true);
  const inheritProp = state.proposals.items.find((entry) => entry.kind === "inheritance");
  assert.ok(inheritProp);
  assert.equal(inheritProp.paymentResource, DEFAULT_PROPOSAL_PAYMENT);
  assert.equal(inheritProp.canExecute, false);
  assert.ok(inheritProp.paymentShortfall > 0);
  assert.ok(
    inheritProp.unmetRequirements.some((msg) => /insufficient animals \(livestock\)/i.test(msg))
  );

  // Confirming while insufficient livestock is rejected without mutating household or stores
  const storesBefore = { ...state.stores };
  const rejected = acceptProposal(state, inheritProp.id, partners);
  assert.equal(rejected.ok, false);
  assert.deepEqual(state.stores, storesBefore);
  assert.deepEqual(state.residences[0].headPersonIds, []);

  // Player edits payment resource to wood & switches partner family, recalculating terms before confirming
  state.stores.wood = 25;
  const edited = editProposal(
    state,
    inheritProp.id,
    { partnerId: STARTING_SCENARIOS[1].id, paymentResource: "wood" },
    partners
  );
  assert.equal(edited.ok, true);
  assert.equal(edited.proposal.paymentResource, "wood");
  assert.equal(edited.proposal.canExecute, true);
  assert.equal(state.stores.wood, 25); // still unspent before confirmation

  const accepted = acceptProposal(state, inheritProp.id, partners);
  assert.equal(accepted.ok, true);
  assert.equal(state.residences[0].headPersonIds.length, 2);
  assert.ok(state.stores.wood < 25);
});

test("inheritance proposals preview #74 relocations for full houses and handle stale revalidation & decline suppression", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partners = STARTING_SCENARIOS;
  state.stores.food = 400;
  state.stores.livestock = getLivingLivestock(state).length;

  state.residences = [
    {
      id: "etxe-1",
      name: "Full Etxe",
      coords: [...state.residences[0].coords],
      foundedYear: 1100,
      opened: true,
      openedYear: 1100,
      headPersonIds: [],
      capacity: ETXE_CAPACITY
    },
    {
      id: "etxe-2",
      name: "Annex",
      coords: [state.residences[0].coords[0] + 0.005, state.residences[0].coords[1]],
      foundedYear: 1102,
      opened: true,
      openedYear: 1102,
      headPersonIds: [],
      capacity: ETXE_CAPACITY
    }
  ];
  state.people = [
    { id: "heir", givenName: "Mikel", surname: "Irizar", surnames: ["Irizar"], sex: "M", age: 22, role: "family", residenceId: "etxe-1", occupation: "Farmer", alive: true },
    { id: "unemp", givenName: "Ane", surname: "Irizar", surnames: ["Irizar"], sex: "F", age: 18, role: "family", residenceId: "etxe-1", occupation: "Unassigned", alive: true },
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `f${i}`,
      givenName: `Emp${i}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "F",
      age: 24 + i,
      role: "family",
      residenceId: "etxe-1",
      occupation: "Farmer",
      alive: true
    }))
  ];

  setProposalsEnabled(state, true, partners);
  const prop = state.proposals.items.find((entry) => entry.kind === "inheritance");
  assert.ok(prop);
  assert.ok(prop.relocationPlan.ok);
  assert.equal(prop.relocationPlan.moves.length, 1);
  assert.equal(prop.relocationPlan.moves[0].personId, "unemp");

  // Save & load preserves pending proposal state cleanly
  const payload = exportSavePayload(state);
  const loaded = parseAndValidateSave(payload);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.proposals.items.length, state.proposals.items.length);

  // If destination capacity suddenly fills before confirmation (stale), accept revalidates & rejects cleanly
  loaded.state.people.push(
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `fill-${i}`,
      givenName: `Fill${i}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "F",
      age: 30,
      role: "family",
      residenceId: "etxe-2",
      occupation: "Farmer",
      alive: true
    }))
  );
  const staleRes = acceptProposal(loaded.state, prop.id, partners);
  assert.equal(staleRes.ok, false);
  assert.match(staleRes.message, /free residential place|capacity/i);

  // Declining suppresses duplicate notice across subsequent seasons
  const declRes = declineProposal(state, prop.id);
  assert.equal(declRes.ok, true);
  syncHouseholdProposals(state, partners);
  assert.equal(state.proposals.items.some((entry) => entry.key === prop.key), false);
});

test("founding proposals cover unopened built etxeak and site-selection handoff for new houses", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partners = STARTING_SCENARIOS;
  state.stores.food = 400;
  state.stores.wood = 40;
  state.stores.stone = 40;

  // Unopened completed etxe
  state.residences.push({
    id: "etxe-2",
    name: "Etxe 2",
    coords: [state.residences[0].coords[0] + 0.004, state.residences[0].coords[1]],
    foundedYear: 1101,
    opened: false,
    openedYear: null,
    headPersonIds: [],
    capacity: ETXE_CAPACITY
  });

  setProposalsEnabled(state, true, partners);
  const openProp = state.proposals.items.find(
    (entry) => entry.kind === "founding" && entry.residenceId === "etxe-2"
  );
  assert.ok(openProp);
  assert.equal(openProp.requiresSitePlacement, false);
  const resCountBefore = state.residences.filter((r) => r.opened).length;
  assert.equal(acceptProposal(state, openProp.id, partners).ok, true);
  assert.equal(state.residences.filter((r) => r.opened).length, resCountBefore + 1);

  // When no unopened etxe exists and an eligible founder exists under occupancy threshold, propose founding new site
  const s2 = createGame(STARTING_SCENARIOS[0]);
  s2.stores.food = 400;
  s2.stores.wood = 20;
  s2.stores.stone = 20;
  setProposalsEnabled(s2, true, partners);
  const newProp = s2.proposals.items.find(
    (entry) => entry.kind === "founding" && entry.residenceId === null
  );
  assert.ok(newProp);
  assert.equal(newProp.requiresSitePlacement, true);
  const siteChoice = acceptProposal(s2, newProp.id, partners);
  assert.equal(siteChoice.ok, true);
  assert.equal(siteChoice.requiresSitePlacement, true);
  // Does NOT silently build or spend stores before player chooses site
  assert.equal(s2.projects.length, 0);
  assert.equal(s2.stores.wood, 20);
});

test("proactive succession outlook detects worsening risk once without seasonal spam and clears when recovered", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const partners = STARTING_SCENARIOS;
  setProposalsEnabled(state, true, partners);

  const initialOutlooks = evaluateSuccessionOutlooks(state);
  assert.equal(initialOutlooks[0].status, "ready");
  assert.equal(state.proposals.items.filter((entry) => entry.proactive).length, 0);

  // Simulate eligible males disappearing, leaving only an 8-year-old boy (maturing -> then none)
  state.people = state.people.filter((p) => p.role === "head" || p.sex === "F");
  state.people.push({
    id: "boy-8",
    givenName: "Pello",
    surname: "Irizar",
    surnames: ["Irizar"],
    sex: "M",
    age: 8,
    role: "child",
    residenceId: "etxe-1",
    occupation: "Child",
    alive: true
  });

  const outlooksMaturing = evaluateSuccessionOutlooks(state);
  assert.equal(outlooksMaturing[0].status, "maturing");
  assert.equal(outlooksMaturing[0].upcomingCount, 1);
  assert.equal(
    outlooksMaturing[0].summary,
    "No heir available. Next one coming in 4 years (1 coming in total)."
  );

  syncHouseholdProposals(state, partners);
  const proactiveA = state.proposals.items.filter((entry) => entry.proactive);
  assert.equal(proactiveA.length, 1);
  assert.equal(proactiveA[0].outlookStatus, "maturing");

  // Re-running sync next season does not duplicate the proactive notice
  syncHouseholdProposals(state, partners);
  assert.equal(state.proposals.items.filter((entry) => entry.proactive).length, 1);

  // Boy turns working age -> outlook recovers to ready and withdraws proactive warning automatically
  state.people.find((p) => p.id === "boy-8").age = 12;
  syncHouseholdProposals(state, partners);
  assert.equal(evaluateSuccessionOutlooks(state)[0].status, "ready");
  assert.equal(state.proposals.items.filter((entry) => entry.proactive).length, 0);
});
