import test from "node:test";
import assert from "node:assert/strict";

import { OCCUPATIONS, STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  OCCUPATION_AUTO_PRIORITY,
  WORK_AGE,
  advanceSeason,
  chooseAutomaticOccupation,
  createGame,
  getLocalOccupationDemand,
  previewAutoOccupationDetails,
  previewAutoOccupations,
  setOccupation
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
      {
        id: "field-1",
        type: "field",
        name: "Soro 1",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      }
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

test("annual aging in Winter advances age to WORK_AGE, sets Auto occupation, and works top relative role in Spring", () => {
  const youth = makeYouth("y-winter", WORK_AGE - 1);
  const state = makeCustomSurroundingState({
    stores: { food: 100, wood: 20, stone: 0, livestock: 0 },
    assets: [
      { id: "mine-1", type: "mine", name: "Mina 1", coords: [43.267, -1.976] },
      { id: "mine-2", type: "mine", name: "Mina 2", coords: [43.265, -1.977] },
      {
        id: "field-1",
        type: "field",
        name: "Soro 1",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      }
    ],
    people: [youth]
  });

  advanceSeason(state);

  assert.equal(youth.age, WORK_AGE);
  assert.equal(youth.occupation, "Auto");
  assert.equal(youth.lastNonBuilderOccupation, "Auto");
  assert.equal(youth.autoOccupation, "Miner");
  assert.ok(
    state.chronicle.events.some(
      (event) => event.category === "occupation" && event.personIds.includes(youth.id)
    )
  );

  // Next season: youth remains Auto and produces stone as Miner
  advanceSeason(state);
  assert.equal(youth.occupation, "Auto");
  assert.equal(state.stores.stone, 2);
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

test("Builder demand uses remaining project work slots and distributes proportionally by relative openings", () => {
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
  assert.deepEqual(picks, ["Builder", "Farmer", "Builder", "Builder"]);
});

test("Auto occupation picks highest relative openings over raw free count and breaks ties by build > stone > wood > sheep > farm", () => {
  assert.equal(OCCUPATIONS.includes("Auto"), true);
  assert.deepEqual(OCCUPATION_AUTO_PRIORITY, ["Builder", "Miner", "Forestry", "Herder", "Farmer"]);

  // Relative openings: 1 empty mine (1/1 = 100% open) beats 3 fields with 1 farmer (2/3 = 66.7% open)
  const autoWorker = { ...makeYouth("auto-rel", 22), occupation: "Auto" };
  const farmer1 = { ...makeYouth("f-1", 25), occupation: "Farmer" };
  const relativeState = makeCustomSurroundingState({
    assets: [
      {
        id: "field-1",
        type: "field",
        name: "Soro 1",
        coords: [43.266, -1.975],
        state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
      },
      { id: "field-2", type: "field", name: "Soro 2", coords: [43.2662, -1.9752] },
      { id: "field-3", type: "field", name: "Soro 3", coords: [43.2664, -1.9754] },
      { id: "mine-1", type: "mine", name: "Mina 1", coords: [43.2665, -1.976] }
    ],
    people: [farmer1, autoWorker]
  });
  assert.equal(chooseAutomaticOccupation(relativeState, autoWorker), "Miner");

  // Exact equality tie-breaker at 100% open: Builder > Miner > Forestry > Herder > Farmer
  const tieSteps = [
    {
      expected: "Builder",
      assets: [
        { id: "mine-1", type: "mine", name: "Mina", coords: [43.2665, -1.976] },
        { id: "forest-1", type: "forest", name: "Basoa", coords: [43.2666, -1.976] },
        { id: "pasture-1", type: "pasture", name: "Larrea", coords: [43.2667, -1.976] },
        { id: "field-1", type: "field", name: "Soroa", coords: [43.2668, -1.976] }
      ],
      projects: [
        {
          id: "proj-1",
          type: "field",
          name: "Clear field",
          coords: [43.2662, -1.976],
          workRequired: 2,
          progress: 0
        }
      ]
    },
    {
      expected: "Miner",
      assets: [
        { id: "mine-1", type: "mine", name: "Mina", coords: [43.2665, -1.976] },
        { id: "forest-1", type: "forest", name: "Basoa", coords: [43.2666, -1.976] },
        { id: "pasture-1", type: "pasture", name: "Larrea", coords: [43.2667, -1.976] },
        { id: "field-1", type: "field", name: "Soroa", coords: [43.2668, -1.976] }
      ],
      projects: []
    },
    {
      expected: "Forestry",
      assets: [
        { id: "forest-1", type: "forest", name: "Basoa", coords: [43.2666, -1.976] },
        { id: "pasture-1", type: "pasture", name: "Larrea", coords: [43.2667, -1.976] },
        { id: "field-1", type: "field", name: "Soroa", coords: [43.2668, -1.976] }
      ],
      projects: []
    },
    {
      expected: "Herder",
      assets: [
        { id: "pasture-1", type: "pasture", name: "Larrea", coords: [43.2667, -1.976] },
        { id: "field-1", type: "field", name: "Soroa", coords: [43.2668, -1.976] }
      ],
      projects: []
    },
    {
      expected: "Farmer",
      assets: [{ id: "field-1", type: "field", name: "Soroa", coords: [43.2668, -1.976] }],
      projects: []
    }
  ];

  for (const step of tieSteps) {
    const worker = makeYouth("tie-w", 22);
    const tieState = makeCustomSurroundingState({
      assets: step.assets,
      projects: step.projects,
      people: [worker]
    });
    assert.equal(chooseAutomaticOccupation(tieState, worker), step.expected);
  }

  // Exact equality tie-breaker at 50% open (1/2 Forestry vs 2/4 Farmer -> Forestry)
  const halfOpenWorker = makeYouth("tie-half", 22);
  const halfOpenState = makeCustomSurroundingState({
    assets: [
      { id: "forest-1", type: "forest", name: "Baso 1", coords: [43.2661, -1.976] },
      { id: "forest-2", type: "forest", name: "Baso 2", coords: [43.2662, -1.976] },
      { id: "field-1", type: "field", name: "Soro 1", coords: [43.2663, -1.976] },
      { id: "field-2", type: "field", name: "Soro 2", coords: [43.2664, -1.976] },
      { id: "field-3", type: "field", name: "Soro 3", coords: [43.2665, -1.976] },
      { id: "field-4", type: "field", name: "Soro 4", coords: [43.2666, -1.976] }
    ],
    people: [
      { ...makeYouth("fo-1", 24), occupation: "Forestry" },
      { ...makeYouth("fa-1", 25), occupation: "Farmer" },
      { ...makeYouth("fa-2", 26), occupation: "Farmer" },
      halfOpenWorker
    ]
  });
  assert.equal(chooseAutomaticOccupation(halfOpenState, halfOpenWorker), "Forestry");
});

test("Auto adults dynamically take the most open job or building role during advanceSeason while Unassigned stays idle", () => {
  // Case A: active project with existing assets staffed -> Auto worker builds and keeps Auto occupation
  const farmer = { ...makeYouth("f-staffed", 25), occupation: "Farmer" };
  const autoAdult = { ...makeYouth("auto-1", 22), occupation: "Auto" };
  const unassignedAdult = { ...makeYouth("idle-unassigned", 23), occupation: "Unassigned" };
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
    people: [farmer, autoAdult, unassignedAdult]
  });

  assert.equal(setOccupation(projectState, autoAdult.id, "Auto"), true);
  assert.equal(previewAutoOccupations(projectState).get(autoAdult.id), "Builder");

  advanceSeason(projectState);
  assert.equal(autoAdult.occupation, "Auto");
  assert.equal(autoAdult.autoOccupation, "Builder");
  assert.equal(unassignedAdult.occupation, "Unassigned");
  assert.equal(projectState.projects[0].progress, 1);

  // Case B: unstaffed mine (100% open) vs staffed field (0% open) -> Auto worker mines immediately
  const minerAuto = { ...makeYouth("auto-miner", 21), occupation: "Auto" };
  const staffedFarmer = { ...makeYouth("f-2", 25), occupation: "Farmer" };
  const mineState = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 0, livestock: 0 },
    assets: [
      { id: "field-1", type: "field", name: "Soroa", coords: [43.266, -1.975] },
      { id: "mine-1", type: "mine", name: "Mina", coords: [43.2665, -1.976] }
    ],
    people: [staffedFarmer, minerAuto]
  });

  advanceSeason(mineState);
  assert.equal(minerAuto.occupation, "Auto");
  assert.equal(minerAuto.autoOccupation, "Miner");
  assert.equal(mineState.stores.stone, 2);
});

test("Auto workers wait without stealing fixed sites, build projects when started, and move into new mines", () => {
  const farmer = { ...makeYouth("f-1", 25), occupation: "Farmer" };
  const autoWorker = { ...makeYouth("a-1", 23), occupation: "Auto" };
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
    people: [farmer, autoWorker]
  });

  // 1. All local productive sites staffed and no projects -> stays Auto with autoOccupation === null
  advanceSeason(state);
  assert.equal(autoWorker.occupation, "Auto");
  assert.equal(autoWorker.autoOccupation, null);

  // 2. Road project starts (1 workRemaining) -> Auto worker automatically builds it and stays Auto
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
  assert.equal(autoWorker.occupation, "Auto");
  assert.equal(previewAutoOccupations(state).get(autoWorker.id), undefined);

  // 3. New Mine project finishes -> Auto worker builds it, then sees 1 free Mine slot next season and mines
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
  assert.equal(autoWorker.occupation, "Auto");
  assert.equal(previewAutoOccupations(state).get(autoWorker.id), "Miner");

  advanceSeason(state);
  assert.equal(autoWorker.autoOccupation, "Miner");
  assert.equal(state.stores.stone, 12);
});

test("#115: two Auto workers staff both reachable stone and iron mines in the same season", () => {
  const w1 = { ...makeYouth("auto-1", 22), occupation: "Auto" };
  const w2 = { ...makeYouth("auto-2", 24), occupation: "Auto" };
  const state = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 20, iron: 0, livestock: 0 },
    assets: [
      { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] },
      { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] }
    ],
    people: [w1, w2]
  });

  const preview = previewAutoOccupationDetails(state);
  assert.equal(preview.effectiveOccupations.get(w1.id), "Miner");
  assert.equal(preview.effectiveOccupations.get(w2.id), "Miner");
  const previewTargets = new Set(
    [w1.id, w2.id].map((id) => preview.siteAssignments.get(id)?.targetId)
  );
  assert.deepEqual(previewTargets, new Set(["mine-stone", "mine-iron"]));

  const summary = advanceSeason(state);
  assert.equal(state.stores.stone, 22);
  assert.equal(state.stores.iron, 2);
  const workedTargets = new Set(summary.activities.map((a) => a.targetId));
  assert.deepEqual(workedTargets, new Set(["mine-stone", "mine-iron"]));
  for (const id of [w1.id, w2.id]) {
    const actual = summary.activities.find((a) => a.workerIds.includes(id));
    assert.equal(actual?.targetId, preview.siteAssignments.get(id)?.targetId);
  }
});

test("#115: mixed manual Miner + Auto worker both become Miners and work both mines", () => {
  const manual = { ...makeYouth("manual-1", 26), occupation: "Miner" };
  const auto = { ...makeYouth("auto-1", 22), occupation: "Auto" };
  const state = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 20, iron: 0, livestock: 0 },
    assets: [
      { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] },
      { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] }
    ],
    people: [manual, auto]
  });

  const preview = previewAutoOccupationDetails(state);
  assert.equal(preview.effectiveOccupations.get(manual.id), "Miner");
  assert.equal(preview.effectiveOccupations.get(auto.id), "Miner");

  const summary = advanceSeason(state);
  assert.equal(state.stores.stone, 22);
  assert.equal(state.stores.iron, 2);
  assert.equal(summary.activities.length, 2);
});

test("#115: single miner picks by resource need deterministically regardless of asset order", () => {
  for (const role of ["Auto", "Miner"]) {
    // Case 1: stone abundant, iron zero -> ironMine regardless of order
    for (const order of ["stone-first", "iron-first"]) {
      const stoneMine = { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] };
      const ironMine = { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] };
      const worker = { ...makeYouth("solo-1", 23), occupation: role };
      const state = makeCustomSurroundingState({
        date: { year: 1850, seasonIndex: 0 },
        stores: { food: 100, wood: 0, stone: 20, iron: 0, livestock: 0 },
        assets: order === "stone-first" ? [stoneMine, ironMine] : [ironMine, stoneMine],
        people: [worker]
      });

      const preview = previewAutoOccupationDetails(state);
      assert.equal(preview.siteAssignments.get(worker.id)?.targetId, "mine-iron");

      const summary = advanceSeason(state);
      assert.equal(state.stores.stone, 20, `${role}/${order} should not mine stone`);
      assert.equal(state.stores.iron, 2, `${role}/${order} should mine iron`);
      assert.equal(summary.activities[0]?.targetId, "mine-iron");
    }

    // Case 2: stone shortage, iron plentiful -> mine (stone) regardless of order (not always iron!)
    for (const order of ["stone-first", "iron-first"]) {
      const stoneMine = { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] };
      const ironMine = { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] };
      const worker = { ...makeYouth("solo-2", 23), occupation: role };
      const state = makeCustomSurroundingState({
        date: { year: 1850, seasonIndex: 0 },
        stores: { food: 100, wood: 0, stone: 0, iron: 6, livestock: 0 },
        assets: order === "stone-first" ? [stoneMine, ironMine] : [ironMine, stoneMine],
        people: [worker]
      });

      const preview = previewAutoOccupationDetails(state);
      assert.equal(preview.siteAssignments.get(worker.id)?.targetId, "mine-stone");

      const summary = advanceSeason(state);
      assert.equal(state.stores.stone, 2, `${role}/${order} should mine stone on shortage`);
      assert.equal(state.stores.iron, 6, `${role}/${order} should skip iron when stone scarce`);
      assert.equal(summary.activities[0]?.targetId, "mine-stone");
    }

    // Case 3: low iron with an active smithy beats modest stone stores -> ironMine
    {
      const stoneMine = { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] };
      const ironMine = { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] };
      const smithy = { id: "smithy-1", type: "smithy", name: "Burdinola", coords: [43.2662, -1.9761] };
      const worker = { ...makeYouth("solo-3", 23), occupation: role };
      const state = makeCustomSurroundingState({
        date: { year: 1850, seasonIndex: 0 },
        stores: { food: 100, wood: 10, stone: 2, iron: 2, livestock: 0 },
        assets: [stoneMine, ironMine, smithy],
        people: [worker]
      });

      const preview = previewAutoOccupationDetails(state);
      assert.equal(preview.siteAssignments.get(worker.id)?.targetId, "mine-iron");
      advanceSeason(state);
      assert.equal(state.stores.iron, 4);
      assert.equal(state.stores.stone, 2);
    }
  }
});

test("#115: unreachable iron mine falls back cleanly to reachable stone mine, and stone-only stays unchanged", () => {
  const worker = { ...makeYouth("solo-reach", 23), occupation: "Auto" };
  const state = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 20, iron: 0, livestock: 0 },
    assets: [
      { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] },
      { id: "mine-iron-far", type: "ironMine", name: "Far Iron", coords: [43.35, -1.9] }
    ],
    people: [worker]
  });

  const preview = previewAutoOccupationDetails(state);
  assert.equal(preview.siteAssignments.get(worker.id)?.targetId, "mine-stone");
  advanceSeason(state);
  assert.equal(state.stores.stone, 22);
  assert.equal(state.stores.iron, 0);

  // Stone-only setup
  const stoneOnlyWorker = { ...makeYouth("solo-stone", 23), occupation: "Auto" };
  const stoneOnlyState = makeCustomSurroundingState({
    date: { year: 1850, seasonIndex: 0 },
    stores: { food: 100, wood: 0, stone: 0, iron: 0, livestock: 0 },
    assets: [{ id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] }],
    people: [stoneOnlyWorker]
  });
  advanceSeason(stoneOnlyState);
  assert.equal(stoneOnlyState.stores.stone, 2);
});

