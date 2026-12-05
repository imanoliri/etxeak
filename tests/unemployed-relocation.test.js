import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  advanceSeason,
  createGame,
  getResidencePopulation
} from "../src/simulation.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";

function makeRelocationScenario({
  originAtRisk = true,
  destCapacity = 8,
  destOccupied = 1,
  destHasOpenField = true,
  includeSecondCandidate = false,
  originOccupied = 2
} = {}) {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.food = 500;
  state.stores.wood = 100;
  state.stores.stone = 100;

  const originCoords = [...state.residences[0].coords];
  // Put destination > 3 km away so assets do not overlap origin work radius
  const destCoords = [originCoords[0] + 0.05, originCoords[1] + 0.05];

  state.residences = [
    {
      id: "etxe-1",
      name: "Origin Etxe",
      coords: originCoords,
      foundedYear: 1100,
      opened: true,
      openedYear: 1100,
      headPersonIds: originAtRisk ? [] : ["p-head-m", "p-head-f"],
      capacity: 8
    },
    {
      id: "etxe-2",
      name: "Oak Annex",
      coords: destCoords,
      foundedYear: 1102,
      opened: true,
      openedYear: 1102,
      headPersonIds: ["p-dest-m", "p-dest-f"],
      capacity: destCapacity
    }
  ];

  // Zero origin assets so worker has no local job at origin
  state.assets = destHasOpenField
    ? [
        {
          id: "a-dest-field",
          type: "field",
          name: "Annex Field",
          coords: [...destCoords],
          residenceId: "etxe-2",
          state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
        }
      ]
    : [];

  state.people = [];
  if (!originAtRisk) {
    state.people.push(
      {
        id: "p-head-m",
        givenName: "Aitor",
        surname: "Irizar",
        surnames: ["Irizar"],
        sex: "M",
        age: 32,
        role: "head",
        headOfResidenceId: "etxe-1",
        spouseId: "p-head-f",
        residenceId: "etxe-1",
        occupation: "Unassigned",
        unemployedSeasons: 0,
        alive: true
      },
      {
        id: "p-head-f",
        givenName: "Maite",
        surname: "Irizar",
        surnames: ["Irizar"],
        sex: "F",
        age: 29,
        role: "head",
        headOfResidenceId: "etxe-1",
        spouseId: "p-head-m",
        residenceId: "etxe-1",
        occupation: "Unassigned",
        unemployedSeasons: 0,
        alive: true
      },
      {
        id: "p-boy-heir",
        givenName: "Mikel",
        surname: "Irizar",
        surnames: ["Irizar"],
        sex: "M",
        age: 16,
        role: "family",
        residenceId: "etxe-1",
        occupation: "Farmer",
        unemployedSeasons: 0,
        alive: true
      }
    );
  }

  state.people.push({
    id: "p-worker",
    givenName: "Ane",
    surname: "Irizar",
    surnames: ["Irizar"],
    sex: "F",
    age: 20,
    role: "family",
    residenceId: "etxe-1",
    occupation: "Unassigned",
    unemployedSeasons: 0,
    alive: true
  });

  if (includeSecondCandidate) {
    state.people.push({
      id: "p-worker-2",
      givenName: "Nerea",
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "F",
      age: 24,
      role: "family",
      residenceId: "etxe-1",
      occupation: "Unassigned",
      unemployedSeasons: 0,
      alive: true
    });
  }

  // Children must never be treated as unemployed workers
  state.people.push({
    id: "p-child",
    givenName: "Txiki",
    surname: "Irizar",
    surnames: ["Irizar"],
    sex: "F",
    age: 6,
    role: "child",
    residenceId: "etxe-1",
    occupation: "Child",
    unemployedSeasons: 0,
    alive: true
  });

  for (let i = 0; i < destOccupied; i += 1) {
    state.people.push({
      id: i === 0 ? "p-dest-m" : i === 1 ? "p-dest-f" : `p-dest-${i}`,
      givenName: `Dest${i}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: i === 1 ? "F" : "M",
      age: 46,
      role: i < 2 ? "head" : "family",
      headOfResidenceId: i < 2 ? "etxe-2" : null,
      residenceId: "etxe-2",
      occupation: "Unassigned",
      unemployedSeasons: 0,
      alive: true
    });
  }

  return state;
}

test("relocates a continuous 1-year (4-season) unemployed resident from an at-risk etxe to an etxe with housing and job", () => {
  const state = makeRelocationScenario({ originAtRisk: true, destCapacity: 8, destOccupied: 2, destHasOpenField: true });

  // Seasons 1, 2, 3: timer builds to 3, resident stays in origin
  for (let s = 1; s <= 3; s += 1) {
    advanceSeason(state, { advanceNeighbors: false });
    const worker = state.people.find((p) => p.id === "p-worker");
    const child = state.people.find((p) => p.id === "p-child");
    assert.equal(worker.residenceId, "etxe-1");
    assert.equal(worker.unemployedSeasons, s);
    assert.equal(child.unemployedSeasons, 0);
  }

  // Season 4 (1 full year): relocates atomically with Farmer occupation at etxe-2
  const summary = advanceSeason(state, { advanceNeighbors: false });
  const worker = state.people.find((p) => p.id === "p-worker");
  const child = state.people.find((p) => p.id === "p-child");
  assert.equal(worker.residenceId, "etxe-2");
  assert.equal(worker.occupation, "Farmer");
  assert.equal(worker.unemployedSeasons, 0);
  assert.equal(child.residenceId, "etxe-1");
  assert.equal(child.unemployedSeasons, 0);
  assert.ok(summary.messages.some((m) => /left at-risk Origin Etxe.*Oak Annex/i.test(m)));
  assert.ok(
    state.chronicle.events.some(
      (ev) => ev.category === "move" && ev.personIds?.includes("p-worker") && /1 year without work/i.test(ev.text)
    )
  );
});

test("resets unemployment counter if resident works before 4 seasons and keeps healthy non-at-risk origins stationary", () => {
  const interrupted = makeRelocationScenario({ originAtRisk: true });
  for (let s = 0; s < 3; s += 1) {
    advanceSeason(interrupted, { advanceNeighbors: false });
  }
  assert.equal(interrupted.people.find((p) => p.id === "p-worker").unemployedSeasons, 3);

  // Give origin a reachable field & assign Farmer for 1 season -> counter resets to 0
  interrupted.assets.push({
    id: "temp-field",
    type: "field",
    name: "Temp Field",
    coords: [...interrupted.residences[0].coords],
    residenceId: "etxe-1",
    state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
  });
  interrupted.people.find((p) => p.id === "p-worker").occupation = "Farmer";
  advanceSeason(interrupted, { advanceNeighbors: false });
  assert.equal(interrupted.people.find((p) => p.id === "p-worker").unemployedSeasons, 0);
  assert.equal(interrupted.people.find((p) => p.id === "p-worker").residenceId, "etxe-1");

  // Non-at-risk origin never triggers relocation even after 5 idle seasons
  const healthy = makeRelocationScenario({ originAtRisk: false });
  for (let s = 0; s < 5; s += 1) {
    advanceSeason(healthy, { advanceNeighbors: false });
  }
  const healthyWorker = healthy.people.find((p) => p.id === "p-worker");
  assert.equal(healthyWorker.unemployedSeasons, 5);
  assert.equal(healthyWorker.residenceId, "etxe-1");
});

test("requires both free housing and an open job at destination and avoids overbooking competing candidates", () => {
  // Missing open job at destination -> stays at origin
  const noJob = makeRelocationScenario({ originAtRisk: true, destCapacity: 8, destOccupied: 2, destHasOpenField: false });
  for (let s = 0; s < 5; s += 1) {
    advanceSeason(noJob, { advanceNeighbors: false });
  }
  assert.equal(noJob.people.find((p) => p.id === "p-worker").residenceId, "etxe-1");

  // Missing free housing at full destination -> stays at origin
  const noRoom = makeRelocationScenario({ originAtRisk: true, destCapacity: 2, destOccupied: 2, destHasOpenField: true });
  for (let s = 0; s < 5; s += 1) {
    advanceSeason(noRoom, { advanceNeighbors: false });
  }
  assert.equal(noRoom.people.find((p) => p.id === "p-worker").residenceId, "etxe-1");

  // Two candidates competing for ONE last job/housing slot -> youngest winner moves, loser stays cleanly
  const competing = makeRelocationScenario({
    originAtRisk: true,
    destCapacity: 3,
    destOccupied: 2,
    destHasOpenField: true,
    includeSecondCandidate: true
  });
  competing.rngState = 42;
  for (let s = 0; s < 4; s += 1) {
    advanceSeason(competing, { advanceNeighbors: false });
  }
  const winner = competing.people.find((p) => p.id === "p-worker"); // age 20
  const loser = competing.people.find((p) => p.id === "p-worker-2"); // age 24
  assert.equal(winner.residenceId, "etxe-2");
  assert.equal(loser.residenceId, "etxe-1");
  assert.ok(getResidencePopulation(competing, "etxe-2") <= 3);

  // Even when destination housing has 6 free slots, 1 open field admits at most 1 mover
  const competingByJob = makeRelocationScenario({
    originAtRisk: true,
    destCapacity: 8,
    destOccupied: 2,
    destHasOpenField: true,
    includeSecondCandidate: true
  });
  competingByJob.rngState = 42;
  for (let s = 0; s < 4; s += 1) {
    advanceSeason(competingByJob, { advanceNeighbors: false });
  }
  assert.equal(competingByJob.people.find((p) => p.id === "p-worker").residenceId, "etxe-2");
  assert.equal(competingByJob.people.find((p) => p.id === "p-worker-2").residenceId, "etxe-1");
});

test("save/load preserves unemployedSeasons counter and matches un-saved continuation deterministically", () => {
  const a = makeRelocationScenario({ originAtRisk: true });
  advanceSeason(a, { advanceNeighbors: false });
  advanceSeason(a, { advanceNeighbors: false });
  assert.equal(a.people.find((p) => p.id === "p-worker").unemployedSeasons, 2);

  const payload = exportSavePayload(a);
  const loaded = parseAndValidateSave(payload);
  assert.equal(loaded.ok, true);
  const b = loaded.state;

  for (let s = 0; s < 3; s += 1) {
    advanceSeason(a, { advanceNeighbors: false });
    advanceSeason(b, { advanceNeighbors: false });
  }
  assert.equal(
    a.people.find((p) => p.id === "p-worker").residenceId,
    b.people.find((p) => p.id === "p-worker").residenceId
  );
  assert.deepEqual(a.chronicle.events, b.chronicle.events);

  // Legacy save missing unemployedSeasons upgrades cleanly to 0
  delete payload.state.people[0].unemployedSeasons;
  const legacy = parseAndValidateSave(payload);
  assert.equal(legacy.ok, true);
  assert.equal(legacy.state.people[0].unemployedSeasons, 0);
});
