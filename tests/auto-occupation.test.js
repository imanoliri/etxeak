import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  WORK_AGE,
  advanceSeason,
  chooseAutomaticOccupation,
  createGame,
  getLocalOccupationDemand
} from "../src/simulation.js";

function makeCustomSurroundingState({ assets, residences, people, projects = [], stores } = {}) {
  const base = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  return {
    ...base,
    date: { year: 1850, seasonIndex: 3 },
    stores: stores ?? { food: 0, wood: 0, stone: 999, livestock: 0 },
    residences: residences ?? [
      {
        id: "etxe-1",
        name: "Etxea",
        coords: [43.266, -1.976],
        foundedYear: 1848,
        capacity: 12,
        opened: true
      }
    ],
    assets,
    projects,
    roads: [],
    people
  };
}

function makeYouth(id, age = WORK_AGE, residenceId = "etxe-1") {
  return {
    id,
    givenName: `Youth${id}`,
    surname: "Laskurain",
    sex: "M",
    role: "child",
    age,
    alive: true,
    residenceId,
    occupation: "Unassigned"
  };
}

test("coming-of-age picks Miner over Farmer when surroundings have 2 mines and 1 field, ignoring stores", () => {
  const state = makeCustomSurroundingState({
    stores: { food: 0, wood: 0, stone: 999, livestock: 0 },
    assets: [
      { id: "mine-1", type: "mine", name: "Mina Zahar", coords: [43.267, -1.976] },
      { id: "mine-2", type: "mine", name: "Mina Berri", coords: [43.265, -1.977] },
      { id: "field-1", type: "field", name: "Soroa", coords: [43.266, -1.975] }
    ],
    people: [makeYouth("p-1")]
  });

  const demand = getLocalOccupationDemand(state, "etxe-1", { excludePersonId: "p-1" });
  const miner = demand.find((entry) => entry.occupation === "Miner");
  const farmer = demand.find((entry) => entry.occupation === "Farmer");
  assert.equal(miner.free, 2);
  assert.equal(farmer.free, 1);

  assert.equal(chooseAutomaticOccupation(state, state.people[0]), "Miner");
});

test("sequential coming-of-age stays 2:1 for 2 mines and 1 field before and after site saturation", () => {
  const youths = ["y1", "y2", "y3", "y4", "y5", "y6"].map((id) => makeYouth(id));
  const state = makeCustomSurroundingState({
    stores: { food: 0, wood: 0, stone: 999, livestock: 0 },
    assets: [
      { id: "mine-1", type: "mine", name: "Mina 1", coords: [43.267, -1.976] },
      { id: "mine-2", type: "mine", name: "Mina 2", coords: [43.265, -1.977] },
      { id: "field-1", type: "field", name: "Soro 1", coords: [43.266, -1.975] }
    ],
    people: youths
  });

  const picks = [];
  for (const youth of youths) {
    const choice = chooseAutomaticOccupation(state, youth);
    youth.occupation = choice;
    picks.push(choice);
  }

  assert.deepEqual(picks.slice(0, 3), ["Miner", "Farmer", "Miner"]);
  assert.deepEqual(picks, ["Miner", "Farmer", "Miner", "Miner", "Farmer", "Miner"]);

  const miners = picks.filter((occupation) => occupation === "Miner").length;
  const farmers = picks.filter((occupation) => occupation === "Farmer").length;
  assert.equal(miners, 4);
  assert.equal(farmers, 2);
});

test("annual aging in Winter advances age to WORK_AGE, assigns by local demand, and records chronicle", () => {
  const youth = makeYouth("y-winter", WORK_AGE - 1);
  const state = makeCustomSurroundingState({
    stores: { food: 100, wood: 20, stone: 999, livestock: 0 },
    assets: [
      { id: "mine-1", type: "mine", name: "Mina 1", coords: [43.267, -1.976] },
      { id: "mine-2", type: "mine", name: "Mina 2", coords: [43.265, -1.977] },
      { id: "field-1", type: "field", name: "Soro 1", coords: [43.266, -1.975] }
    ],
    people: [youth]
  });

  advanceSeason(state);

  assert.equal(youth.age, WORK_AGE);
  assert.equal(youth.occupation, "Miner");
  assert.equal(youth.lastNonBuilderOccupation, "Miner");
  assert.ok(
    state.chronicle.events.some(
      (event) => event.category === "occupation" && event.personIds.includes(youth.id)
    )
  );
});

test("surroundings with 3 forests and 1 pasture choose Forestry first and never assign Farmer or Miner", () => {
  const youths = ["f1", "f2", "f3", "f4", "f5"].map((id) => makeYouth(id));
  const state = makeCustomSurroundingState({
    assets: [
      { id: "forest-1", type: "forest", name: "Basoa 1", coords: [43.267, -1.976] },
      { id: "forest-2", type: "forest", name: "Basoa 2", coords: [43.265, -1.976] },
      { id: "forest-3", type: "forest", name: "Basoa 3", coords: [43.266, -1.977] },
      { id: "pasture-1", type: "pasture", name: "Larre 1", coords: [43.266, -1.975] }
    ],
    people: youths
  });

  const picks = [];
  for (const youth of youths) {
    youth.occupation = chooseAutomaticOccupation(state, youth);
    picks.push(youth.occupation);
  }

  assert.equal(picks[0], "Forestry");
  assert.equal(picks.filter((occupation) => occupation === "Forestry").length, 4);
  assert.equal(picks.filter((occupation) => occupation === "Herder").length, 1);
  assert.ok(picks.every((occupation) => occupation === "Forestry" || occupation === "Herder"));
});

test("workers at an overlapping neighboring etxe reduce free local demand for shared assets", () => {
  const neighborMiners = [
    { ...makeYouth("n-1", 25, "etxe-2"), occupation: "Miner" },
    { ...makeYouth("n-2", 26, "etxe-2"), occupation: "Miner" }
  ];
  const localYouth = makeYouth("y-local", WORK_AGE, "etxe-1");
  const state = makeCustomSurroundingState({
    residences: [
      { id: "etxe-1", name: "Etxe 1", coords: [43.266, -1.976], opened: true, capacity: 8 },
      { id: "etxe-2", name: "Etxe 2", coords: [43.267, -1.975], opened: true, capacity: 8 }
    ],
    assets: [
      { id: "mine-1", type: "mine", name: "Mina 1", coords: [43.2665, -1.976] },
      { id: "mine-2", type: "mine", name: "Mina 2", coords: [43.2668, -1.9758] },
      { id: "field-1", type: "field", name: "Soro 1", coords: [43.2658, -1.9762] }
    ],
    people: [...neighborMiners, localYouth]
  });

  const demand = getLocalOccupationDemand(state, "etxe-1", { excludePersonId: "y-local" });
  const miner = demand.find((entry) => entry.occupation === "Miner");
  const farmer = demand.find((entry) => entry.occupation === "Farmer");
  assert.equal(miner.occupied, 2);
  assert.equal(miner.free, 0);
  assert.equal(farmer.free, 1);

  assert.equal(chooseAutomaticOccupation(state, localYouth), "Farmer");
});

test("reachable active projects create Builder demand while empty surroundings keep clean fallback", () => {
  const youthWithProjects = makeYouth("yb");
  const withProjects = makeCustomSurroundingState({
    assets: [],
    projects: [
      {
        id: "proj-1",
        type: "field",
        name: "Clear field",
        coords: [43.2662, -1.976],
        workRequired: 3,
        progress: 0
      }
    ],
    people: [youthWithProjects]
  });
  assert.equal(chooseAutomaticOccupation(withProjects, youthWithProjects), "Builder");

  const bareYouth = makeYouth("ybare");
  const bareState = makeCustomSurroundingState({
    assets: [],
    projects: [],
    people: [bareYouth]
  });
  assert.equal(chooseAutomaticOccupation(bareState, bareYouth), "Farmer");

  bareYouth.lastNonBuilderOccupation = "Forestry";
  assert.equal(chooseAutomaticOccupation(bareState, bareYouth), "Forestry");
});

test("Builder demand uses remaining project work slots and outranks smaller single productive openings", () => {
  const youths = ["b1", "b2", "b3", "b4"].map((id) => makeYouth(id));
  const state = makeCustomSurroundingState({
    assets: [
      {
        id: "field-1",
        type: "field",
        name: "Soroa",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      }
    ],
    projects: [
      {
        id: "proj-road",
        type: "road",
        name: "Build road",
        coords: [43.267, -1.975],
        fromCoords: [43.266, -1.976],
        workRequired: 3,
        progress: 0
      }
    ],
    people: youths
  });

  const demand = getLocalOccupationDemand(state, "etxe-1", { excludePersonId: "b1" });
  const builderDemand = demand.find((entry) => entry.occupation === "Builder");
  assert.equal(builderDemand.demand, 3);
  assert.equal(builderDemand.free, 3);

  const picks = [];
  for (const youth of youths) {
    youth.occupation = chooseAutomaticOccupation(state, youth);
    picks.push(youth.occupation);
  }
  assert.deepEqual(picks, ["Builder", "Builder", "Farmer", "Builder"]);
});

test("unemployed adults automatically take the most free job or building role during advanceSeason", () => {
  // Case A: active project with existing assets staffed -> Unassigned worker becomes Builder and works immediately
  const farmer = { ...makeYouth("f-staffed", 25), occupation: "Farmer" };
  const idleAdult = { ...makeYouth("idle-1", 22), occupation: "Unassigned" };
  const projectState = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 40, stone: 0, livestock: 0 },
    assets: [
      {
        id: "field-1",
        type: "field",
        name: "Soroa",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      }
    ],
    projects: [
      {
        id: "proj-1",
        type: "road",
        name: "Build road",
        coords: [43.267, -1.975],
        fromCoords: [43.266, -1.976],
        workRequired: 2,
        progress: 0
      }
    ],
    people: [farmer, idleAdult]
  });

  advanceSeason(projectState);
  assert.equal(idleAdult.occupation, "Builder");
  assert.equal(idleAdult.lastNonBuilderOccupation, undefined);
  assert.equal(projectState.projects[0].progress, 1);
  assert.ok(
    projectState.chronicle.events.some(
      (event) => event.category === "occupation" && event.personIds.includes(idleAdult.id)
    )
  );

  // Case B: unstaffed mine (free = 1) vs staffed field (free = 0) -> Unassigned worker becomes Miner and mines immediately
  const minerIdle = { ...makeYouth("idle-miner", 21), occupation: "Unassigned" };
  const staffedFarmer = { ...makeYouth("f-2", 25), occupation: "Farmer" };
  const mineState = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 0, livestock: 0 },
    assets: [
      { id: "field-1", type: "field", name: "Soroa", coords: [43.266, -1.975] },
      { id: "mine-1", type: "mine", name: "Mina", coords: [43.2665, -1.976] }
    ],
    people: [staffedFarmer, minerIdle]
  });

  advanceSeason(mineState);
  assert.equal(minerIdle.occupation, "Miner");
  assert.equal(minerIdle.lastNonBuilderOccupation, "Miner");
  assert.equal(mineState.stores.stone, 2);
});

test("unemployed workers wait cleanly when all sites are filled, then join construction and fill new sites or return to Unassigned", () => {
  const farmer = { ...makeYouth("f-1", 25), occupation: "Farmer" };
  const unemployed = { ...makeYouth("u-1", 23), occupation: "Unassigned" };
  const state = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 30, stone: 10, livestock: 0 },
    assets: [
      {
        id: "field-1",
        type: "field",
        name: "Soroa",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      }
    ],
    projects: [],
    people: [farmer, unemployed]
  });

  // 1. All local productive sites staffed and no projects -> stays Unassigned
  advanceSeason(state);
  assert.equal(unemployed.occupation, "Unassigned");

  // 2. Road project starts (1 workRemaining) while all productive sites stay staffed ->
  // worker automatically builds it AND returns to Unassigned cleanly when done
  state.projects.push({
    id: "proj-road-done",
    type: "road",
    name: "Build road",
    coords: [43.267, -1.975],
    fromCoords: [43.266, -1.976],
    workRequired: 1,
    progress: 0
  });
  advanceSeason(state);
  assert.equal(state.projects.length, 0);
  assert.equal(state.roads.length, 1);
  assert.equal(unemployed.occupation, "Unassigned");

  // 3. New Mine project finishes -> formerly unemployed Builder now sees 1 free Mine slot and becomes Miner
  state.projects.push({
    id: "proj-mine-done",
    type: "mine",
    name: "Mine (Arditurri)",
    coords: [43.2665, -1.976],
    workRequired: 1,
    progress: 0
  });
  advanceSeason(state);
  assert.equal(state.projects.length, 0);
  assert.equal(unemployed.occupation, "Miner");
  assert.equal(unemployed.lastNonBuilderOccupation, "Miner");
});

