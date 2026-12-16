import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import { establishEtxeWithMarriage, inheritEtxeWithMarriage } from "../src/households.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import { getOtherFamiliesForDisplay } from "../src/families-view.js";
import {
  BORDURES,
  BORDURE_POOL,
  CHARGES,
  DIVISIONS,
  SHIELD_SHAPES,
  TINCTURES,
  createFoundingHeraldry,
  deriveChildHeraldry,
  ensureHeraldryState,
  formatHeraldrySummary,
  isLegacyV1Heraldry,
  isValidHeraldry,
  upgradeLegacyHeraldry
} from "../src/heraldry.js";
import { renderShieldSvg, resetShieldClipCounter } from "../src/heraldry-svg.js";

test("all 8 founding scenarios have distinct valid V2 Basque solar coats of arms without mutating rngState", () => {
  const seen = new Set();
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario, { includeNeighbors: false });
    assert.equal(state.rngState, scenario.seed >>> 0);
    const arms = state.residences[0].heraldry;
    assert.equal(arms.version, 2);
    assert.equal(isValidHeraldry(arms), true);
    assert.equal(TINCTURES[arms.color].kind, "color");
    assert.equal(TINCTURES[arms.metal].kind, "metal");
    seen.add(`${arms.shape}|${arms.groundKind}|${arms.division}|${arms.color}|${arms.metal}|${arms.charge}|${arms.bordure}`);
  }
  assert.equal(seen.size, STARTING_SCENARIOS.length);

  const irizar = createFoundingHeraldry("irizar-etxezarreta");
  assert.equal(irizar.division, "quarterly");
  assert.equal(irizar.charge, "wolf");
  assert.equal(irizar.secondary.pattern, "pales");
  assert.equal(irizar.bordure, "bordure-saltires");

  const aldaz = createFoundingHeraldry("aldaz-goienetxe");
  assert.equal(aldaz.division, "partido");
  assert.equal(aldaz.charge, "scallops5");
  assert.equal(aldaz.secondary.pattern, "chequy");

  const aralar = createFoundingHeraldry("aralar-amezketa");
  assert.equal(aralar.groundKind, "metal");
  assert.equal(aralar.charge, "oak-wolf");
});

test("deriveChildHeraldry is deterministic, fuses simple parents cleanly, and enforces strict 1-level cap", () => {
  const irizar = { id: "irizar-etxezarreta", familyName: "Irizar Etxezarreta", arms: createFoundingHeraldry("irizar-etxezarreta") };
  const oiarbide = { id: "oiarbide-aranburu", familyName: "Oiarbide Aranburu", arms: createFoundingHeraldry("oiarbide-aranburu") };
  const aizpea = { id: "aizpea-goierri", familyName: "Aizpea Goierri", arms: createFoundingHeraldry("aizpea-goierri") };
  const bidasoa = { id: "bidasoa-jaizkibel", familyName: "Bidasoa Jaizkibel", arms: createFoundingHeraldry("bidasoa-jaizkibel") };
  const etxeberria = { id: "etxeberria-zarautz", familyName: "Etxeberria Zarautz", arms: createFoundingHeraldry("etxeberria-zarautz") };

  const crossA1 = deriveChildHeraldry(irizar, oiarbide, 20004, { familyName: "Irizar Olaberria", foundedYear: 1114 });
  const crossA2 = deriveChildHeraldry(irizar, oiarbide, 20004, { familyName: "Irizar Olaberria", foundedYear: 1114 });
  assert.deepEqual(crossA1, crossA2);
  assert.equal(isValidHeraldry(crossA1), true);
  assert.notEqual(crossA1.division, "quarterly");
  assert.notEqual(crossA1.division, "partido");

  let sawQuarterly = false;
  let sawPartido = false;
  let sampleQuarterly = null;
  for (let s = 20000; s < 20060; s += 1) {
    const child = deriveChildHeraldry(aizpea, bidasoa, s, { familyName: "Aizpea Telleria", foundedYear: 1116 });
    assert.equal(isValidHeraldry(child), true);
    if (child.division === "quarterly") {
      sawQuarterly = true;
      sampleQuarterly = child;
    }
    if (child.division === "partido") sawPartido = true;
  }
  assert.equal(sawQuarterly, true);
  assert.equal(sawPartido, true);

  // Crossing any compound parent (quarterly or partido) must collapse cleanly (never nested compound)
  for (let s = 40000; s < 40040; s += 1) {
    const child = deriveChildHeraldry(
      { id: "aizpea-telleria", familyName: "Aizpea Telleria", arms: sampleQuarterly },
      etxeberria,
      s,
      { familyName: "Aizpea Elorza", foundedYear: 1140 }
    );
    assert.notEqual(child.division, "quarterly");
    assert.notEqual(child.division, "partido");
    assert.equal(isValidHeraldry(child), true);
  }
});

test("Basque bordure cadency can be gained, retained, dropped, or replaced across sibling branches", () => {
  const bidasoa = { id: "bidasoa-jaizkibel", familyName: "Bidasoa Jaizkibel", arms: createFoundingHeraldry("bidasoa-jaizkibel") };
  const aralar = { id: "aralar-amezketa", familyName: "Aralar Amezketa", arms: createFoundingHeraldry("aralar-amezketa") };
  const oiarbide = { id: "oiarbide-aranburu", familyName: "Oiarbide Aranburu", arms: createFoundingHeraldry("oiarbide-aranburu") };

  let sawNewBordure = false;
  for (let s = 21000; s < 21060; s += 1) {
    const gen2 = deriveChildHeraldry(bidasoa, aralar, s, { familyName: "Bidasoa Branch", foundedYear: 1115 });
    if (BORDURE_POOL.includes(gen2.bordure)) sawNewBordure = true;
  }
  assert.equal(sawNewBordure, true);

  let sawRetained = false;
  let sawDropped = false;
  let sawReplaced = false;
  for (let s = 30000; s < 30100; s += 1) {
    const gen3 = deriveChildHeraldry(oiarbide, aralar, s, { familyName: "Oiarbide Branch", foundedYear: 1138 });
    if (gen3.bordure === "bordure-saltires") sawRetained = true;
    else if (gen3.bordure === "none") sawDropped = true;
    else if (BORDURE_POOL.includes(gen3.bordure)) sawReplaced = true;
  }

  assert.equal(sawRetained, true);
  assert.equal(sawDropped, true);
  assert.equal(sawReplaced, true);
});

test("establishEtxeWithMarriage derives persisted V2 heraldry without shifting rngState; inheritEtxeWithMarriage preserves ancestral arms", () => {
  const irizar = STARTING_SCENARIOS.find((s) => s.id === "irizar-etxezarreta");
  const oiarbide = STARTING_SCENARIOS.find((s) => s.id === "oiarbide-aranburu");
  const zubia = STARTING_SCENARIOS.find((s) => s.id === "zubia-ormaetxea");

  const state = createGame(irizar, { includeNeighbors: false });
  state.stores.food = 100;
  state.date.year = 1112;
  const rngBefore = state.rngState;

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

  const gartzea = state.people.find((p) => p.id === "p3");
  gartzea.age = 22;

  const openRes = establishEtxeWithMarriage(state, "etxe-2", gartzea.id, oiarbide, "food");
  assert.equal(openRes.ok, true);
  assert.equal(state.rngState, rngBefore);
  assert.equal(isValidHeraldry(openRes.residence.heraldry), true);
  assert.ok(formatHeraldrySummary(openRes.residence.heraldry).length > 0);
  const originalArmsJson = JSON.stringify(openRes.residence.heraldry);

  gartzea.alive = false;
  const lope = state.people.find((p) => p.id === "p5");
  lope.age = 20;
  state.date.year = 1135;

  const inheritRes = inheritEtxeWithMarriage(state, "etxe-2", lope.id, zubia, "food");
  assert.equal(inheritRes.ok, true);
  assert.equal(JSON.stringify(inheritRes.residence.heraldry), originalArmsJson);
});

test("save export/load preserves V2 heraldry bit-for-bit, upgrades legacy V1 saves, and rejects invalid heraldry", () => {
  const irizar = STARTING_SCENARIOS[0];
  const state = createGame(irizar, { scenarios: STARTING_SCENARIOS });
  const payload = exportSavePayload(state, { exportedAt: "2026-12-05T00:00:00Z" });
  const parsed = parseAndValidateSave(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.state.residences[0].heraldry, state.residences[0].heraldry);
  assert.deepEqual(parsed.state.neighbors[0].residences[0].heraldry, state.neighbors[0].residences[0].heraldry);

  // Legacy save missing heraldry is backfilled deterministically
  const missingPayload = structuredClone(payload);
  delete missingPayload.state.residences[0].heraldry;
  const backfilled = parseAndValidateSave(missingPayload);
  assert.equal(backfilled.ok, true);
  assert.equal(isValidHeraldry(backfilled.state.residences[0].heraldry), true);

  // Legacy V1 save with heater/chevron/dragon/label-3 upgrades cleanly to valid V2
  const v1Payload = structuredClone(payload);
  const legacyV1Arms = {
    shape: "heater",
    division: "chevron",
    color: "azure",
    metal: "or",
    charge: "dragon",
    secondaryCharge: null,
    secondaryColor: null,
    mark: "label-3",
    foundingSeed: 110044
  };
  assert.equal(isLegacyV1Heraldry(legacyV1Arms), true);
  v1Payload.state.residences[0].heraldry = legacyV1Arms;
  const upgradedV1 = parseAndValidateSave(v1Payload);
  assert.equal(upgradedV1.ok, true);
  const migrated = upgradedV1.state.residences[0].heraldry;
  assert.equal(isValidHeraldry(migrated), true);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.shape, "pointed");
  assert.equal(migrated.division, "bends");
  assert.equal(migrated.charge, "boar");
  assert.equal(migrated.bordure, "bordure-saltires");

  // Corrupted heraldry fails validation cleanly
  const corruptPayload = structuredClone(payload);
  corruptPayload.state.residences[0].heraldry.color = "or";
  const rejected = parseAndValidateSave(corruptPayload);
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /invalid heraldry/i);

  assert.equal(upgradeLegacyHeraldry({ color: "or" }), null);
});

test("renderShieldSvg emits valid SVG across all shapes/divisions/charges/bordures with unique clipPath IDs", () => {
  resetShieldClipCounter();
  const rendered = [];

  for (const scenario of STARTING_SCENARIOS) {
    const arms = createFoundingHeraldry(scenario);
    rendered.push(renderShieldSvg(arms, { width: 100, height: 118 }));
    rendered.push(renderShieldSvg(arms, { width: 24, height: 28, compact: true, muted: true }));
  }

  for (const shape of Object.keys(SHIELD_SHAPES)) {
    for (const charge of Object.keys(CHARGES)) {
      rendered.push(
        renderShieldSvg(
          {
            version: 2,
            shape,
            groundKind: "metal",
            division: "plain",
            color: "gules",
            metal: "or",
            charge,
            bordure: "none",
            bordureColor: null,
            bordureItem: null,
            secondary: null
          },
          { width: 84, height: 100 }
        )
      );
    }
  }

  for (const bordure of Object.keys(BORDURES)) {
    rendered.push(
      renderShieldSvg(
        {
          version: 2,
          shape: "iberian",
          groundKind: "color",
          division: "partido",
          color: "azure",
          metal: "argent",
          charge: "tower",
          bordure,
          bordureColor: bordure === "none" ? null : "gules",
          bordureItem: bordure === "none" ? null : "or",
          secondary: { groundKind: "metal", color: "sable", metal: "argent", pattern: "chequy", charge: "none" }
        },
        { width: 96, height: 114 }
      )
    );
  }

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
  assert.equal(Object.keys(DIVISIONS).length, 7);
  assert.equal(Object.keys(CHARGES).length, 13);
  assert.equal(Object.keys(BORDURES).length, 6);

  // Neighbor read-only view exposes valid V2 heraldry cleanly
  const state = createGame(STARTING_SCENARIOS[0], { scenarios: STARTING_SCENARIOS });
  ensureHeraldryState(state);
  const others = getOtherFamiliesForDisplay(state, STARTING_SCENARIOS);
  assert.equal(others.length, STARTING_SCENARIOS.length - 1);
  for (const fam of others) {
    assert.equal(isValidHeraldry(fam.residences[0].heraldry), true);
  }
});
