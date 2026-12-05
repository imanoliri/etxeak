import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame, getResidencePopulation, ETXE_CAPACITY } from "../src/simulation.js";
import { inheritEtxeWithMarriage, planSuccessionRelocations } from "../src/households.js";

function makeFullEtxeFixture({
  heirInside = true,
  residents = [],
  destFreeCapacity = 4,
  secondDestFree = 0
} = {}) {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.stores.food = 300;
  state.stores.wood = 100;
  state.stores.stone = 100;

  // Etche-1 needs inheritance (surviving elderly head deceased -> no active couple)
  state.residences[0].headPersonIds = [];
  state.people = residents.map((entry) => ({
    surname: "Irizar",
    surnames: ["Irizar"],
    alive: true,
    residenceId: "etxe-1",
    role: "family",
    ...entry
  }));

  if (!heirInside) {
    state.residences.push({
      id: "etxe-2",
      name: "Second Etxe",
      coords: [state.residences[0].coords[0] + 0.004, state.residences[0].coords[1]],
      foundedYear: 1105,
      opened: true,
      openedYear: 1105,
      headPersonIds: ["p-heir"],
      capacity: ETXE_CAPACITY
    });
  }

  if (destFreeCapacity > 0 || secondDestFree > 0) {
    state.residences.push({
      id: "etxe-dest-1",
      name: "Oiarbide Annex",
      coords: [state.residences[0].coords[0] + 0.005, state.residences[0].coords[1]],
      foundedYear: 1108,
      opened: true,
      openedYear: 1108,
      headPersonIds: [],
      capacity: destFreeCapacity
    });
  }
  if (secondDestFree > 0) {
    state.residences.push({
      id: "etxe-dest-2",
      name: "Hilltop Annex",
      coords: [state.residences[0].coords[0] + 0.01, state.residences[0].coords[1]],
      foundedYear: 1109,
      opened: true,
      openedYear: 1109,
      headPersonIds: [],
      capacity: secondDestFree
    });
  }

  state.counters.person = 100;
  return state;
}

test("relocates up to two youngest unemployed working-age adults to free space for succession", () => {
  const partner = STARTING_SCENARIOS[1];
  // 8 residents in capacity-8 etxe-1, heir lives outside -> needs 2 slots freed
  const state = makeFullEtxeFixture({
    destFreeCapacity: 3,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 24, occupation: "Farmer", residenceId: "etxe-dest-1" },
      { id: "r1", givenName: "OlderUnemp", sex: "F", age: 30, occupation: "Unassigned" },
      { id: "r2", givenName: "YoungUnempA", sex: "F", age: 15, occupation: "Unassigned" },
      { id: "r3", givenName: "YoungUnempB", sex: "M", age: 18, occupation: "Unassigned" },
      { id: "r4", givenName: "YoungFarmer", sex: "F", age: 14, occupation: "Farmer" },
      { id: "r5", givenName: "ChildA", sex: "F", age: 6, occupation: "Child" },
      { id: "r6", givenName: "ChildB", sex: "M", age: 8, occupation: "Child" },
      { id: "r7", givenName: "FarmerA", sex: "F", age: 26, occupation: "Farmer" },
      { id: "r8", givenName: "FarmerB", sex: "F", age: 28, occupation: "Farmer" }
    ]
  });

  // Note r1-r8 = 8 residents inside etxe-1, heir lives in etxe-dest-1 (slotsNeeded = 2 -> overflow = 2)
  const preview = planSuccessionRelocations(state, "etxe-1", "p-heir", 2);
  assert.equal(preview.ok, true);
  assert.equal(preview.overflow, 2);
  assert.equal(preview.usedEmployedFallback, false);
  assert.deepEqual(
    preview.moves.map((m) => m.personId),
    ["r2", "r3"] // 15 & 18 youngest unemployed over r1 (30) and r4 (14 employed)
  );

  const result = inheritEtxeWithMarriage(state, "etxe-1", "p-heir", partner, "food");
  assert.equal(result.ok, true);
  assert.equal(result.relocations.length, 2);
  assert.equal(getResidencePopulation(state, "etxe-1"), 8); // 8 - 2 + 2 = 8
  assert.equal(getResidencePopulation(state, "etxe-dest-1"), 2); // had p-heir (moved out), + 2 moved in
  assert.ok(
    state.chronicle.events.some(
      (ev) => ev.category === "move" && ev.personIds?.includes("r2")
    )
  );
  assert.ok(
    state.chronicle.events.some(
      (ev) => ev.category === "move" && ev.personIds?.includes("r3")
    )
  );
});

test("handles mixed (1 unemployed + 1 employed fallback) and almost-full (1 slot overflow) houses visibly", () => {
  const partner = STARTING_SCENARIOS[1];
  // Almost-full house (8/8, heir inside -> slotsNeeded = 1, overflow = 1)
  const almostFull = makeFullEtxeFixture({
    destFreeCapacity: 2,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 23, occupation: "Farmer" },
      { id: "r1", givenName: "EmpYoung", sex: "F", age: 14, occupation: "Farmer" },
      { id: "r2", givenName: "UnempMid", sex: "F", age: 21, occupation: "Unassigned" },
      { id: "r3", givenName: "Emp2", sex: "F", age: 25, occupation: "Farmer" },
      { id: "r4", givenName: "Emp3", sex: "F", age: 26, occupation: "Farmer" },
      { id: "r5", givenName: "Emp4", sex: "F", age: 27, occupation: "Farmer" },
      { id: "r6", givenName: "Emp5", sex: "F", age: 28, occupation: "Farmer" },
      { id: "r7", givenName: "Child", sex: "F", age: 5, occupation: "Child" }
    ]
  });
  const plan1 = planSuccessionRelocations(almostFull, "etxe-1", "p-heir", 1);
  assert.equal(plan1.ok, true);
  assert.equal(plan1.overflow, 1);
  assert.deepEqual(plan1.moves.map((m) => m.personId), ["r2"]);
  assert.equal(plan1.usedEmployedFallback, false);

  // Mixed case: need 2 places, only 1 unemployed resident + 1 youngest employed fallback
  const mixed = makeFullEtxeFixture({
    destFreeCapacity: 3,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 23, occupation: "Farmer", residenceId: "etxe-dest-1" },
      { id: "r1", givenName: "OnlyUnemp", sex: "F", age: 29, occupation: "Unassigned" },
      { id: "r2", givenName: "YoungEmp", sex: "F", age: 15, occupation: "Farmer" },
      { id: "r3", givenName: "OlderEmp", sex: "F", age: 22, occupation: "Farmer" },
      { id: "r4", givenName: "Emp4", sex: "F", age: 24, occupation: "Farmer" },
      { id: "r5", givenName: "Emp5", sex: "F", age: 25, occupation: "Farmer" },
      { id: "r6", givenName: "Emp6", sex: "F", age: 26, occupation: "Farmer" },
      { id: "r7", givenName: "ChildA", sex: "F", age: 4, occupation: "Child" },
      { id: "r8", givenName: "ChildB", sex: "F", age: 6, occupation: "Child" }
    ]
  });
  const mixedPlan = planSuccessionRelocations(mixed, "etxe-1", "p-heir", 2);
  assert.equal(mixedPlan.ok, true);
  assert.equal(mixedPlan.usedEmployedFallback, true);
  assert.equal(mixedPlan.unemployedMoved, 1);
  assert.equal(mixedPlan.employedFallbackCount, 1);
  assert.deepEqual(mixedPlan.moves.map((m) => m.personId), ["r1", "r2"]);
});

test("falls back to two youngest employed adults when zero unemployed exist", () => {
  const state = makeFullEtxeFixture({
    destFreeCapacity: 3,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 25, occupation: "Farmer", residenceId: "etxe-dest-1" },
      { id: "r1", givenName: "Emp14", sex: "F", age: 14, occupation: "Farmer" },
      { id: "r2", givenName: "Emp19", sex: "F", age: 19, occupation: "Farmer" },
      { id: "r3", givenName: "Emp30", sex: "F", age: 30, occupation: "Farmer" },
      { id: "r4", givenName: "Emp31", sex: "F", age: 31, occupation: "Farmer" },
      { id: "r5", givenName: "Emp32", sex: "F", age: 32, occupation: "Farmer" },
      { id: "r6", givenName: "Emp33", sex: "F", age: 33, occupation: "Farmer" },
      { id: "r7", givenName: "ChildA", sex: "F", age: 5, occupation: "Child" },
      { id: "r8", givenName: "ChildB", sex: "F", age: 7, occupation: "Child" }
    ]
  });
  const plan = planSuccessionRelocations(state, "etxe-1", "p-heir", 2);
  assert.equal(plan.ok, true);
  assert.equal(plan.usedEmployedFallback, true);
  assert.deepEqual(plan.moves.map((m) => m.personId), ["r1", "r2"]);
});

test("blocks relocation when only children exist, when destinations lack free capacity, or on simultaneous stale attempt", () => {
  const partner = STARTING_SCENARIOS[1];

  // Children only + heir -> overflow = 1, 0 working-age non-participant candidates
  const childrenOnly = makeFullEtxeFixture({
    destFreeCapacity: 4,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 20, occupation: "Farmer" },
      ...Array.from({ length: 7 }, (_, i) => ({
        id: `c${i}`,
        givenName: `Child${i}`,
        sex: "F",
        age: 3 + i,
        occupation: "Child"
      }))
    ]
  });
  const blockedChildren = inheritEtxeWithMarriage(childrenOnly, "etxe-1", "p-heir", partner, "food");
  assert.equal(blockedChildren.ok, false);
  assert.match(blockedChildren.message, /children|succession participants/i);
  assert.equal(childrenOnly.stores.food, 300);

  // No destination free capacity
  const noDest = makeFullEtxeFixture({
    destFreeCapacity: 0,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 22, occupation: "Farmer" },
      { id: "r1", givenName: "Adult1", sex: "F", age: 18, occupation: "Unassigned" },
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `c${i}`,
        givenName: `Child${i}`,
        sex: "F",
        age: 14 + i,
        occupation: "Farmer"
      }))
    ]
  });
  const blockedNoDest = inheritEtxeWithMarriage(noDest, "etxe-1", "p-heir", partner, "food");
  assert.equal(blockedNoDest.ok, false);
  assert.match(blockedNoDest.message, /free residential place/i);
  assert.equal(noDest.stores.food, 300);

  // Simultaneous attempts sharing last destination slot -> second attempt revalidates and blocks without overbooking
  const sharedDest = makeFullEtxeFixture({
    destFreeCapacity: 1,
    residents: [
      { id: "p-heir", givenName: "Mikel", sex: "M", age: 22, occupation: "Farmer" },
      { id: "r1", givenName: "Adult1", sex: "F", age: 18, occupation: "Unassigned" },
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `c${i}`,
        givenName: `Child${i}`,
        sex: "F",
        age: 15 + i,
        occupation: "Farmer"
      }))
    ]
  });
  sharedDest.residences.push({
    id: "etxe-3",
    name: "Third Etxe",
    coords: [sharedDest.residences[0].coords[0] + 0.008, sharedDest.residences[0].coords[1]],
    foundedYear: 1106,
    opened: true,
    openedYear: 1106,
    headPersonIds: [],
    capacity: 8
  });
  sharedDest.people.push(
    { id: "p-heir-2", givenName: "Jon", surname: "Irizar", sex: "M", age: 21, role: "family", residenceId: "etxe-3", occupation: "Farmer", alive: true },
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `t${i}`,
      givenName: `T${i}`,
      surname: "Irizar",
      sex: "F",
      age: 16 + i,
      role: "family",
      residenceId: "etxe-3",
      occupation: "Unassigned",
      alive: true
    }))
  );

  // First succession consumes the 1 free place in etxe-dest-1
  assert.equal(inheritEtxeWithMarriage(sharedDest, "etxe-1", "p-heir", partner, "food").ok, true);
  assert.equal(getResidencePopulation(sharedDest, "etxe-dest-1"), 1);

  // Second succession tries to free 1 slot into etxe-dest-1 -> cleanly rejected!
  const secondAttempt = inheritEtxeWithMarriage(sharedDest, "etxe-3", "p-heir-2", partner, "food");
  assert.equal(secondAttempt.ok, false);
  assert.equal(getResidencePopulation(sharedDest, "etxe-dest-1"), 1);
  assert.equal(getResidencePopulation(sharedDest, "etxe-3"), 8);
});
