import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import { establishEtxeWithMarriage, inheritEtxeWithMarriage } from "../src/households.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import { getOtherFamiliesForDisplay } from "../src/families-view.js";
import {
  CHARGES,
  DIVISIONS,
  MARK_POOL,
  TINCTURES,
  createFoundingHeraldry,
  deriveChildHeraldry,
  ensureHeraldryState,
  formatHeraldrySummary,
  isValidHeraldry
} from "../src/heraldry.js";
import { renderShieldSvg, resetShieldClipCounter } from "../src/heraldry-svg.js";

test("all founding scenarios have distinct valid baseline coats of arms without mutating rngState", () => {
  const seen = new Set();
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario, { includeNeighbors: false });
    assert.equal(state.rngState, scenario.seed >>> 0);
    const arms = state.residences[0].heraldry;
    assert.equal(isValidHeraldry(arms), true);
    assert.equal(TINCTURES[arms.color].kind, "color");
    assert.equal(TINCTURES[arms.metal].kind, "metal");
    assert.equal(arms.mark, "none");
    seen.add(`${arms.shape}|${arms.division}|${arms.color}|${arms.metal}|${arms.charge}`);
  }
  assert.equal(seen.size, STARTING_SCENARIOS.length);
});

test("deriveChildHeraldry is deterministic, guarantees 1 parent anchor each, and caps quarterly at 1 level", () => {
  const irizar = { id: "irizar-etxezarreta", familyName: "Irizar Etxezarreta", arms: createFoundingHeraldry("irizar-etxezarreta") };
  const oiarbide = { id: "oiarbide-aranburu", familyName: "Oiarbide Aranburu", arms: createFoundingHeraldry("oiarbide-aranburu") };
  const aldaz = { id: "aldaz-goienetxe", familyName: "Aldaz Goienetxe", arms: createFoundingHeraldry("aldaz-goienetxe") };
  const zubia = { id: "zubia-ormaetxea", familyName: "Zubia Ormaetxea", arms: createFoundingHeraldry("zubia-ormaetxea") };

  const crossA1 = deriveChildHeraldry(irizar, oiarbide, 20004, { familyName: "Irizar Olaberria", foundedYear: 1114 });
  const crossA2 = deriveChildHeraldry(irizar, oiarbide, 20004, { familyName: "Irizar Olaberria", foundedYear: 1114 });
  assert.deepEqual(crossA1, crossA2);
  assert.equal(isValidHeraldry(crossA1), true);
  assert.equal(crossA1.mark, "mullet");

  const crossC = deriveChildHeraldry(oiarbide, aldaz, 20027, { familyName: "Oiarbide Urkiola", foundedYear: 1118 });
  assert.equal(crossC.division, "quarterly");
  assert.equal(crossC.secondaryColor, "azure");
  assert.equal(crossC.secondaryCharge, "lion");

  // Crossing a quarterly parent with another house must collapse cleanly (never nested quarterly)
  for (let s = 40000; s < 40040; s += 1) {
    const child = deriveChildHeraldry(
      { id: "oiarbide-urkiola", familyName: "Oiarbide Urkiola", arms: crossC },
      zubia,
      s,
      { familyName: "Oiarbide Elorza", foundedYear: 1140 }
    );
    assert.notEqual(child.division, "quarterly");
    assert.equal(isValidHeraldry(child), true);
  }
});

test("distinguishing marks can be carried into Gen 3 or dropped in sibling branches", () => {
  const irizar = { id: "irizar-etxezarreta", familyName: "Irizar Etxezarreta", arms: createFoundingHeraldry("irizar-etxezarreta") };
  const oiarbide = { id: "oiarbide-aranburu", familyName: "Oiarbide Aranburu", arms: createFoundingHeraldry("oiarbide-aranburu") };
  const zubia = { id: "zubia-ormaetxea", familyName: "Zubia Ormaetxea", arms: createFoundingHeraldry("zubia-ormaetxea") };

  const gen2 = {
    id: "irizar-olaberria",
    familyName: "Irizar Olaberria",
    arms: deriveChildHeraldry(irizar, oiarbide, 20004, { familyName: "Irizar Olaberria", foundedYear: 1114 })
  };

  let sawRetained = false;
  let sawDropped = false;
  let sawReplaced = false;

  for (let s = 30000; s < 30100; s += 1) {
    const gen3 = deriveChildHeraldry(gen2, zubia, s, { familyName: "Irizar Branch", foundedYear: 1138 });
    if (gen3.mark === "mullet") sawRetained = true;
    else if (gen3.mark === "none") sawDropped = true;
    else if (MARK_POOL.includes(gen3.mark)) sawReplaced = true;
  }

  assert.equal(sawRetained, true);
  assert.equal(sawDropped, true);
  assert.equal(sawReplaced, true);
});

test("establishEtxeWithMarriage derives persisted heraldry without shifting rngState; inheritEtxeWithMarriage preserves ancestral arms", () => {
  const irizar = STARTING_SCENARIOS.find((s) => s.id === "irizar-etxezarreta");
  const oiarbide = STARTING_SCENARIOS.find((s) => s.id === "oiarbide-aranburu");
  const zubia = STARTING_SCENARIOS.find((s) => s.id === "zubia-ormaetxea");

  const state = createGame(irizar, { includeNeighbors: false });
  state.stores.food = 100;
  state.date.year = 1112;
  const rngBefore = state.rngState;

  // Unopened completed residence starts unblazoned
  state.residences.push({
    id: "etxe-2",
    name: "Etxe 2",
    coords: [43.266, -1.972],
    foundedYear: 1112,
    opened: false,
    openedYear: null,
    headPersonIds: [],
    capacity: 8,
    heraldry: null
  });

  // Make Gartzea (p3) eligible adult unmarried man
  const gartzea = state.people.find((p) => p.id === "p3");
  gartzea.age = 22;

  const openRes = establishEtxeWithMarriage(state, "etxe-2", gartzea.id, oiarbide, "food");
  assert.equal(openRes.ok, true);
  assert.equal(state.rngState, rngBefore);
  assert.equal(isValidHeraldry(openRes.residence.heraldry), true);
  assert.ok(formatHeraldrySummary(openRes.residence.heraldry).length > 0);
  const originalArmsJson = JSON.stringify(openRes.residence.heraldry);

  // Simulate succession on etxe-2 (father dies)
  gartzea.alive = false;
  const lope = state.people.find((p) => p.id === "p5");
  lope.age = 20;
  state.date.year = 1135;

  const inheritRes = inheritEtxeWithMarriage(state, "etxe-2", lope.id, zubia, "food");
  assert.equal(inheritRes.ok, true);
  assert.equal(JSON.stringify(inheritRes.residence.heraldry), originalArmsJson);
});

test("save export/load preserves heraldry bit-for-bit, upgrades legacy saves, and rejects invalid heraldry", () => {
  const irizar = STARTING_SCENARIOS[0];
  const state = createGame(irizar, { scenarios: STARTING_SCENARIOS });
  const payload = exportSavePayload(state, { exportedAt: "2026-12-05T00:00:00Z" });
  const parsed = parseAndValidateSave(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.state.residences[0].heraldry, state.residences[0].heraldry);
  assert.deepEqual(parsed.state.neighbors[0].residences[0].heraldry, state.neighbors[0].residences[0].heraldry);

  // Legacy save missing heraldry is upgraded deterministically
  const legacyPayload = structuredClone(payload);
  delete legacyPayload.state.residences[0].heraldry;
  const upgraded = parseAndValidateSave(legacyPayload);
  assert.equal(upgraded.ok, true);
  assert.equal(isValidHeraldry(upgraded.state.residences[0].heraldry), true);

  // Corrupted heraldry (invalid color/metal/charge) fails validation cleanly
  const corruptPayload = structuredClone(payload);
  corruptPayload.state.residences[0].heraldry.color = "or"; // metal in color slot violates Rule of Tincture
  const rejected = parseAndValidateSave(corruptPayload);
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /invalid heraldry/i);
});

test("renderShieldSvg emits valid SVG across all divisions/charges/modes with unique clipPath IDs", () => {
  resetShieldClipCounter();
  const rendered = [];

  for (const scenario of STARTING_SCENARIOS) {
    const arms = createFoundingHeraldry(scenario);
    rendered.push(renderShieldSvg(arms, { width: 100, height: 118 }));
    rendered.push(renderShieldSvg(arms, { width: 24, height: 28, compact: true, muted: true }));
  }

  // Quarterly + all marks
  const quarterlyArms = {
    shape: "heater",
    division: "quarterly",
    color: "vert",
    metal: "or",
    charge: "wolf",
    secondaryCharge: "lion",
    secondaryColor: "azure",
    mark: "bordure"
  };
  rendered.push(renderShieldSvg(quarterlyArms, { width: 96, height: 114 }));
  rendered.push(renderShieldSvg(null, { width: 24, height: 28, unopened: true }));

  const clipIds = [];
  for (const svg of rendered) {
    assert.ok(svg.startsWith("<svg "));
    assert.ok(svg.includes("</svg>"));
    assert.equal(/<script/i.test(svg), false);
    for (const match of svg.matchAll(/<clipPath id="([^"]+)"/g)) {
      clipIds.push(match[1]);
    }
  }
  assert.equal(new Set(clipIds).size, clipIds.length);
  assert.equal(Object.keys(DIVISIONS).length, 5);
  assert.equal(Object.keys(CHARGES).length, 4);

  // Neighbor read-only view exposes heraldry cleanly
  const state = createGame(STARTING_SCENARIOS[0], { scenarios: STARTING_SCENARIOS });
  ensureHeraldryState(state);
  const others = getOtherFamiliesForDisplay(state, STARTING_SCENARIOS);
  assert.equal(others.length, STARTING_SCENARIOS.length - 1);
  for (const fam of others) {
    assert.equal(isValidHeraldry(fam.residences[0].heraldry), true);
  }
});
