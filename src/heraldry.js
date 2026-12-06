export const INK_HEX = "#17261f";

export const TINCTURES = {
  gules: { id: "gules", kind: "color", hex: "#9E2A2B", label: "Gules · Crimson", short: "Gules" },
  vert: { id: "vert", kind: "color", hex: "#24593A", label: "Vert · Forest", short: "Vert" },
  azure: { id: "azure", kind: "color", hex: "#234B7A", label: "Azure · Slate Blue", short: "Azure" },
  sable: { id: "sable", kind: "color", hex: "#252A2E", label: "Sable · Iron", short: "Sable" },
  or: { id: "or", kind: "metal", hex: "#E2B74B", label: "Or · Gold", short: "Or" },
  argent: { id: "argent", kind: "metal", hex: "#F4EFE2", label: "Argent · Silver", short: "Argent" }
};

export const SHIELD_SHAPES = {
  iberian: { id: "iberian", label: "Iberian", desc: "Rounded Basque / Navarrese base" },
  heater: { id: "heater", label: "Heater", desc: "Classic medieval triangular" },
  pointed: { id: "pointed", label: "Pointed", desc: "Steep arched-point Navarrese" },
  "square-base": { id: "square-base", label: "Square-Base", desc: "Flat-arch Spanish / Basque" }
};

export const DIVISIONS = {
  "per-pale": { id: "per-pale", label: "Per Pale", desc: "Vertical split (color / metal)" },
  "per-bend": { id: "per-bend", label: "Per Bend", desc: "Diagonal split (color / metal)" },
  chevron: { id: "chevron", label: "Chevron", desc: "Peaked chevron (color / metal)" },
  fess: { id: "fess", label: "Fess", desc: "Horizontal band (color / metal)" },
  quarterly: { id: "quarterly", label: "Quarterly", desc: "4-quarter fusion (2 houses, 1-level cap)" }
};

export const CHARGES = {
  oak: { id: "oak", label: "Oak (Haritza)", desc: "Rooted Basque oak tree" },
  wolf: { id: "wolf", label: "Wolf (Otsoa)", desc: "Passant upland wolf" },
  lion: { id: "lion", label: "Lion (Lehoia)", desc: "Rampant lion" },
  dragon: { id: "dragon", label: "Dragon (Herensuge)", desc: "Winged Basque wyvern" }
};

export const MARKS = {
  none: { id: "none", label: "None", desc: "Plain undifferenced arms" },
  mullet: { id: "mullet", label: "6-Point Mullet", desc: "Six-pointed star in upper canton" },
  crescent: { id: "crescent", label: "Crescent", desc: "Upward crescent in chief" },
  bordure: { id: "bordure", label: "Bordure", desc: "Contrasting perimeter border" },
  "chief-band": { id: "chief-band", label: "Chief Bar", desc: "Contrasting horizontal band in chief" },
  bezants: { id: "bezants", label: "Three Bezants", desc: "Three metal discs across the chief" },
  "label-3": { id: "label-3", label: "Label of Three", desc: "Three-point cadency label in chief" }
};

export const MARK_POOL = ["mullet", "crescent", "bordure", "chief-band", "bezants", "label-3"];

const COLOR_IDS = Object.keys(TINCTURES).filter((id) => TINCTURES[id].kind === "color");
const METAL_IDS = Object.keys(TINCTURES).filter((id) => TINCTURES[id].kind === "metal");
const SHAPE_IDS = Object.keys(SHIELD_SHAPES);
const NON_QUARTERLY_DIVISIONS = Object.keys(DIVISIONS).filter((id) => id !== "quarterly");
const CHARGE_IDS = Object.keys(CHARGES);

export const FOUNDING_HERALDRY_BY_SCENARIO = {
  "irizar-etxezarreta": {
    shape: "iberian",
    division: "per-pale",
    color: "gules",
    metal: "or",
    charge: "oak",
    mark: "none",
    foundingSeed: 110011,
    familyName: "Irizar Etxezarreta"
  },
  "oiarbide-aranburu": {
    shape: "heater",
    division: "per-bend",
    color: "vert",
    metal: "argent",
    charge: "wolf",
    mark: "none",
    foundingSeed: 110022,
    familyName: "Oiarbide Aranburu"
  },
  "aldaz-goienetxe": {
    shape: "pointed",
    division: "chevron",
    color: "azure",
    metal: "or",
    charge: "lion",
    mark: "none",
    foundingSeed: 110033,
    familyName: "Aldaz Goienetxe"
  },
  "zubia-ormaetxea": {
    shape: "square-base",
    division: "fess",
    color: "sable",
    metal: "argent",
    charge: "dragon",
    mark: "none",
    foundingSeed: 110044,
    familyName: "Zubia Ormaetxea"
  },
  "etxeberria-zarautz": {
    shape: "pointed",
    division: "per-pale",
    color: "azure",
    metal: "argent",
    charge: "dragon",
    mark: "none",
    foundingSeed: 110055,
    familyName: "Etxeberria Zarautz"
  },
  "aizpea-goierri": {
    shape: "square-base",
    division: "chevron",
    color: "gules",
    metal: "argent",
    charge: "wolf",
    mark: "none",
    foundingSeed: 110066,
    familyName: "Aizpea Goierri"
  },
  "bidasoa-jaizkibel": {
    shape: "iberian",
    division: "fess",
    color: "vert",
    metal: "or",
    charge: "lion",
    mark: "none",
    foundingSeed: 110077,
    familyName: "Bidasoa Jaizkibel"
  },
  "aralar-amezketa": {
    shape: "heater",
    division: "per-bend",
    color: "sable",
    metal: "or",
    charge: "oak",
    mark: "none",
    foundingSeed: 110088,
    familyName: "Aralar Amezketa"
  }
};

export function fnv1a32(str) {
  let h = 0x811c9dc5;
  const text = String(str ?? "");
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBaselineHeraldry(spec, originName, seed) {
  return {
    shape: spec.shape,
    division: spec.division,
    color: spec.color,
    metal: spec.metal,
    charge: spec.charge,
    secondaryCharge: null,
    secondaryColor: null,
    mark: spec.mark ?? "none",
    foundingSeed: seed,
    lineageChain: [`${originName} (1100)`],
    dropped: [],
    provenance: {
      mode: "Baseline Founding House",
      color: { origin: originName, kind: "baseline" },
      metal: { origin: originName, kind: "baseline" },
      division: { origin: originName, kind: "baseline" },
      shape: { origin: originName, kind: "baseline" },
      charge: { origin: originName, kind: "baseline" },
      mark: { origin: "None", kind: "baseline" }
    }
  };
}

export function createFoundingHeraldry(scenarioOrId) {
  const scenarioId = typeof scenarioOrId === "string" ? scenarioOrId : scenarioOrId?.id;
  const preset = scenarioId ? FOUNDING_HERALDRY_BY_SCENARIO[scenarioId] : null;
  if (preset) {
    const familyName =
      (typeof scenarioOrId === "object" && scenarioOrId?.familyName) || preset.familyName;
    const seed =
      (typeof scenarioOrId === "object" && Number.isInteger(scenarioOrId?.seed) && scenarioOrId.seed) ||
      preset.foundingSeed;
    return buildBaselineHeraldry(preset, familyName, seed);
  }

  const key = String(scenarioId || "custom-etxe");
  const seed = fnv1a32(key);
  const rng = mulberry32(seed);
  const originName =
    (typeof scenarioOrId === "object" && scenarioOrId?.familyName) || key;

  return buildBaselineHeraldry(
    {
      shape: SHAPE_IDS[Math.floor(rng() * SHAPE_IDS.length)],
      division: NON_QUARTERLY_DIVISIONS[Math.floor(rng() * NON_QUARTERLY_DIVISIONS.length)],
      color: COLOR_IDS[Math.floor(rng() * COLOR_IDS.length)],
      metal: METAL_IDS[Math.floor(rng() * METAL_IDS.length)],
      charge: CHARGE_IDS[Math.floor(rng() * CHARGE_IDS.length)],
      mark: "none"
    },
    originName,
    seed
  );
}

export function deriveChildHeraldry(paternalNode, maternalNode, foundingSeed, meta = {}) {
  const p = paternalNode?.arms ?? paternalNode;
  const m = maternalNode?.arms ?? maternalNode;
  if (!isValidHeraldry(p) || !isValidHeraldry(m)) {
    throw new Error("Both paternal and maternal heraldry must be valid.");
  }

  const pName = paternalNode?.shortName ?? paternalNode?.familyName ?? p.provenance?.color?.origin ?? "Paternal";
  const mName = maternalNode?.shortName ?? maternalNode?.familyName ?? m.provenance?.color?.origin ?? "Maternal";
  const pId = paternalNode?.id ?? pName;
  const mId = maternalNode?.id ?? mName;

  const seedInt = (Number(foundingSeed) || 0) >>> 0;
  const combinedSeed = fnv1a32(`${seedInt}|${pId}|${mId}`);
  const rng = mulberry32(combinedSeed);

  const canQuarterly =
    p.color !== m.color && p.division !== "quarterly" && m.division !== "quarterly";

  const modeRoll = rng();
  let mode;
  if (canQuarterly && modeRoll < 0.25) {
    mode = "quarterly";
  } else if (modeRoll < (canQuarterly ? 0.625 : 0.5)) {
    mode = "split-a";
  } else {
    mode = "split-b";
  }

  const shapeFromP = rng() < 0.65;
  const shape = shapeFromP ? p.shape : m.shape;

  const metalFromM = mode === "quarterly" ? rng() < 0.6 : true;
  const metal = metalFromM ? m.metal : p.metal;
  const metalOrigin = metalFromM ? mName : pName;

  const color = p.color;
  let secondaryColor = null;
  let division;
  let charge;
  let secondaryCharge = null;
  let divisionOrigin;
  let chargeOrigin;
  const dropped = [];

  if (mode === "quarterly") {
    division = "quarterly";
    divisionOrigin = `${pName} × ${mName} (Quarterly)`;
    charge = p.charge;
    secondaryCharge = m.charge;
    secondaryColor = m.color;
    chargeOrigin = `${pName} (Q1/Q4) & ${mName} (Q2/Q3)`;
    if (p.division !== "quarterly") dropped.push(`${DIVISIONS[p.division].label} (${pName})`);
    if (m.division !== "quarterly") dropped.push(`${DIVISIONS[m.division].label} (${mName})`);
  } else if (mode === "split-a") {
    division = m.division === "quarterly" ? (rng() < 0.5 ? "per-pale" : "fess") : m.division;
    divisionOrigin = m.division === "quarterly" ? `${mName} (simplified from quarterly)` : mName;
    charge = p.charge;
    chargeOrigin = pName;
    if (m.charge !== charge) dropped.push(`${CHARGES[m.charge].label} (${mName})`);
    if (p.division !== division) dropped.push(`${DIVISIONS[p.division].label} (${pName})`);
    if (m.color !== color) dropped.push(`${TINCTURES[m.color].short} (${mName})`);
  } else {
    division = p.division === "quarterly" ? (rng() < 0.5 ? "per-bend" : "chevron") : p.division;
    divisionOrigin = p.division === "quarterly" ? `${pName} (simplified from quarterly)` : pName;
    charge = m.charge;
    chargeOrigin = mName;
    if (p.charge !== charge) dropped.push(`${CHARGES[p.charge].label} (${pName})`);
    if (m.division !== division) dropped.push(`${DIVISIONS[m.division].label} (${mName})`);
    if (m.color !== color) dropped.push(`${TINCTURES[m.color].short} (${mName})`);
  }

  const pMark = p.mark && p.mark !== "none" ? p.mark : null;
  const mMark = m.mark && m.mark !== "none" ? m.mark : null;
  const parentMark = pMark ?? mMark;
  const parentMarkHolder = pMark ? pName : mMark ? mName : null;

  let mark = "none";
  let markProvenance;
  const markRoll = rng();
  const markPickRoll = rng();

  if (!parentMark) {
    if (markRoll < 0.35) {
      mark = MARK_POOL[Math.floor(markPickRoll * MARK_POOL.length)];
      markProvenance = {
        origin: meta.foundedYear ? `New in ${meta.foundedYear}` : "New distinguishing detail",
        kind: "mutated"
      };
    } else {
      markProvenance = { origin: "None", kind: "inherited" };
    }
  } else if (markRoll < 0.55) {
    mark = parentMark;
    markProvenance = { origin: `Retained from ${parentMarkHolder}`, kind: "retained" };
  } else if (markRoll < 0.80) {
    markProvenance = {
      origin: `Dropped (${MARKS[parentMark].label} from ${parentMarkHolder})`,
      kind: "dropped"
    };
    dropped.push(`${MARKS[parentMark].label} (mark from ${parentMarkHolder})`);
  } else {
    const alternatives = MARK_POOL.filter((item) => item !== parentMark);
    mark = alternatives[Math.floor(markPickRoll * alternatives.length)];
    markProvenance = {
      origin: `Replaced ${MARKS[parentMark].label} (${parentMarkHolder})`,
      kind: "mutated"
    };
    dropped.push(`${MARKS[parentMark].label} (replaced by ${MARKS[mark].label})`);
  }

  const labelMode =
    mode === "quarterly"
      ? "Quarterly Fusion (25% rule)"
      : mode === "split-a"
        ? "Split-A (P: Color+Charge · M: Division+Metal)"
        : "Split-B (P: Color+Division · M: Charge+Metal)";

  return {
    shape,
    division,
    color,
    metal,
    charge,
    secondaryCharge,
    secondaryColor,
    mark,
    foundingSeed: seedInt,
    combinedSeed,
    lineageChain: [
      ...(p.lineageChain ?? [pName]),
      meta.familyName ?? `${pName} × ${mName}`
    ],
    dropped: [...new Set(dropped)],
    provenance: {
      mode: labelMode,
      color: {
        origin: pName,
        kind: p.provenance?.color?.kind === "inherited" ? "retained" : "inherited"
      },
      metal: { origin: metalOrigin, kind: "inherited" },
      division: { origin: divisionOrigin, kind: "inherited" },
      shape: { origin: shapeFromP ? pName : mName, kind: "inherited" },
      charge: { origin: chargeOrigin, kind: "inherited" },
      mark: markProvenance
    }
  };
}

export function isValidHeraldry(heraldry) {
  if (!heraldry || typeof heraldry !== "object" || Array.isArray(heraldry)) {
    return false;
  }
  if (!SHIELD_SHAPES[heraldry.shape]) return false;
  if (!DIVISIONS[heraldry.division]) return false;
  if (TINCTURES[heraldry.color]?.kind !== "color") return false;
  if (TINCTURES[heraldry.metal]?.kind !== "metal") return false;
  if (!CHARGES[heraldry.charge]) return false;
  if (!MARKS[heraldry.mark ?? "none"]) return false;

  if (heraldry.division === "quarterly") {
    if (TINCTURES[heraldry.secondaryColor]?.kind !== "color") return false;
    if (!CHARGES[heraldry.secondaryCharge]) return false;
  } else {
    if (heraldry.secondaryColor !== null && heraldry.secondaryColor !== undefined) return false;
    if (heraldry.secondaryCharge !== null && heraldry.secondaryCharge !== undefined) return false;
  }

  return true;
}

export function formatHeraldrySummary(heraldry) {
  if (!isValidHeraldry(heraldry)) return "";
  const colorLabel = TINCTURES[heraldry.color].short;
  const metalLabel = TINCTURES[heraldry.metal].short;
  const divLabel = DIVISIONS[heraldry.division].label;
  const chargeLabel =
    heraldry.division === "quarterly"
      ? `${CHARGES[heraldry.charge].label.split(" ")[0]} & ${CHARGES[heraldry.secondaryCharge].label.split(" ")[0]}`
      : CHARGES[heraldry.charge].label.split(" ")[0];
  const markSuffix =
    heraldry.mark && heraldry.mark !== "none" ? ` · +${MARKS[heraldry.mark].label}` : "";
  const originHint = heraldry.provenance?.color?.origin
    ? ` (${heraldry.provenance.color.origin.split(" ")[0]})`
    : "";

  if (heraldry.division === "quarterly") {
    const secColor = TINCTURES[heraldry.secondaryColor].short;
    return `Quarterly ${colorLabel} & ${secColor} (${chargeLabel}) · ${metalLabel}${markSuffix}`;
  }
  return `${colorLabel} & ${chargeLabel}${originHint} · ${divLabel} & ${metalLabel}${markSuffix}`;
}

export function ensureHeraldryState(state) {
  if (!state || typeof state !== "object" || !Array.isArray(state.residences)) {
    return;
  }

  const baseScenario = {
    id: state.scenarioId,
    familyName: state.familyName
  };
  const rootEtxe = state.residences.find((entry) => entry?.id === "etxe-1") ?? state.residences[0];

  for (const residence of state.residences) {
    if (!residence || typeof residence !== "object") continue;
    if (residence.opened === false) {
      residence.heraldry ??= null;
      continue;
    }
    if (isValidHeraldry(residence.heraldry)) {
      continue;
    }

    if (residence.id === "etxe-1" || !residence.originMarriageScenarioId) {
      residence.heraldry = createFoundingHeraldry(baseScenario);
      continue;
    }

    const paternalArms = isValidHeraldry(rootEtxe?.heraldry)
      ? rootEtxe.heraldry
      : createFoundingHeraldry(baseScenario);
    const partnerSpec = FOUNDING_HERALDRY_BY_SCENARIO[residence.originMarriageScenarioId];
    const maternalArms = createFoundingHeraldry(
      partnerSpec
        ? { id: residence.originMarriageScenarioId, familyName: partnerSpec.familyName }
        : residence.originMarriageScenarioId
    );
    const seed = fnv1a32(
      `${state.scenarioId}|${residence.id}|${residence.originMarriageScenarioId}|${residence.openedYear ?? residence.foundedYear ?? 1100}`
    );
    residence.heraldry = deriveChildHeraldry(
      { id: rootEtxe?.id ?? "etxe-1", familyName: rootEtxe?.name ?? state.familyName, arms: paternalArms },
      { id: residence.originMarriageScenarioId, familyName: partnerSpec?.familyName ?? residence.originMarriageScenarioId, arms: maternalArms },
      seed,
      { familyName: residence.name, foundedYear: residence.openedYear ?? residence.foundedYear ?? 1100 }
    );
  }
}
