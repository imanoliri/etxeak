export const INK_HEX = "#17261f";

export const TINCTURES = {
  gules: { id: "gules", kind: "color", hex: "#9E2A2B", label: "Gules · Red", short: "Gules", es: "gules" },
  vert: { id: "vert", kind: "color", hex: "#24593A", label: "Vert · Sinople", short: "Vert", es: "sinople" },
  azure: { id: "azure", kind: "color", hex: "#1F4A7C", label: "Azure · Blue", short: "Azure", es: "azur" },
  sable: { id: "sable", kind: "color", hex: "#222629", label: "Sable · Black", short: "Sable", es: "sable" },
  or: { id: "or", kind: "metal", hex: "#E5B942", label: "Or · Gold", short: "Or", es: "oro" },
  argent: { id: "argent", kind: "metal", hex: "#F4EFE3", label: "Argent · Silver", short: "Argent", es: "plata" }
};

export const SHIELD_SHAPES = {
  iberian: { id: "iberian", label: "Escudo Español", desc: "Rounded Basque / Iberian solar base" },
  pointed: { id: "pointed", label: "Ojival Navarro", desc: "Pointed medieval Navarrese arch" },
  french: { id: "french", label: "Francés / Iparralde", desc: "Accolade-pointed northern Basque outline" }
};

export const DIVISIONS = {
  plain: { id: "plain", label: "Plain", desc: "Undivided Basque solar field" },
  pales: { id: "pales", label: "3 Pales", desc: "Three vertical pales (palos)" },
  bends: { id: "bends", label: "3 Bends", desc: "Three diagonal bends (bandas)" },
  chequy: { id: "chequy", label: "Chequy", desc: "Jaquelado chequy grid (Baztan)" },
  waves: { id: "waves", label: "Over Waves", desc: "Charge set above Azure & Argent water waves" },
  partido: { id: "partido", label: "Partido", desc: "Two distinct ancestral halves (no split-beast)" },
  quarterly: { id: "quarterly", label: "Quarterly", desc: "4-quarter fusion (2 houses, 1-level cap)" }
};

export const CHARGES = {
  oak: { id: "oak", label: "Oak (Haritza)", desc: "Rooted Basque oak tree" },
  "oak-wolf": { id: "oak-wolf", label: "Oak & Wolf", desc: "Rooted oak with passant upland wolf" },
  "oak-bear": { id: "oak-bear", label: "Oak & Bear", desc: "Rooted oak with climbing black bear" },
  wolf: { id: "wolf", label: "Wolf (Otsoa)", desc: "Passant Basque wolf" },
  boar: { id: "boar", label: "Boar (Basurdea)", desc: "Passant wild mountain boar" },
  cauldron: { id: "cauldron", label: "Cauldron (Kaldera)", desc: "Lordly hearth & retinue cauldron" },
  tower: { id: "tower", label: "Tower (Dorrea)", desc: "Battlemented dorretxea stone tower" },
  panelas5: { id: "panelas5", label: "5 Panelas", desc: "Five heart-shaped poplar leaves in saltire" },
  scallops5: { id: "scallops5", label: "5 Veneras", desc: "Five pilgrim scallops in saltire" },
  stars5: { id: "stars5", label: "5 Izarrak", desc: "Five six-pointed stars in saltire" },
  lion: { id: "lion", label: "Lion (Lehoia)", desc: "Rampant coastal/viscounty lion" },
  ship: { id: "ship", label: "Ship (Ontzia)", desc: "Basque coastal sailing vessel" },
  bridge: { id: "bridge", label: "Oak & Bridge", desc: "Oak above arched river bridge (Zubia)" }
};

export const BORDURES = {
  none: { id: "none", label: "None", desc: "Undifferenced solar border" },
  "bordure-saltires": { id: "bordure-saltires", label: "8 Aspas (Saltires)", desc: "Bordure of 8 St. Andrew's saltires (Baeza 1227)" },
  "bordure-panelas": { id: "bordure-panelas", label: "8 Panelas", desc: "Bordure charged with 8 poplar leaves" },
  "bordure-veneras": { id: "bordure-veneras", label: "8 Veneras", desc: "Bordure charged with 8 pilgrim scallops" },
  "bordure-chains": { id: "bordure-chains", label: "Navarre Chains", desc: "Bordure of linked Navarrese chains" },
  "bordure-plain": { id: "bordure-plain", label: "Plain Bordure", desc: "Solid contrasting cadet bordure" }
};

export const BORDURE_POOL = [
  "bordure-saltires",
  "bordure-panelas",
  "bordure-veneras",
  "bordure-chains",
  "bordure-plain"
];

export const MARKS = BORDURES;
export const MARK_POOL = BORDURE_POOL;

const COLOR_IDS = Object.keys(TINCTURES).filter((id) => TINCTURES[id].kind === "color");
const METAL_IDS = Object.keys(TINCTURES).filter((id) => TINCTURES[id].kind === "metal");
const SHAPE_IDS = Object.keys(SHIELD_SHAPES);
const SIMPLE_PATTERNS = ["plain", "pales", "bends", "chequy", "waves"];
const CHARGE_IDS = Object.keys(CHARGES);

const LEGACY_SHAPES = new Set(["iberian", "heater", "pointed", "square-base"]);
const LEGACY_DIVISIONS = new Set(["per-pale", "per-bend", "chevron", "fess", "quarterly"]);
const LEGACY_CHARGES = new Set(["oak", "wolf", "lion", "dragon"]);
const LEGACY_MARKS = new Set(["none", "mullet", "crescent", "bordure", "chief-band", "bezants", "label-3"]);

export const FOUNDING_HERALDRY_BY_SCENARIO = {
  "irizar-etxezarreta": {
    shape: "iberian",
    groundKind: "metal",
    division: "quarterly",
    color: "sable",
    metal: "argent",
    charge: "wolf",
    bordure: "bordure-saltires",
    bordureColor: "or",
    bordureItem: "gules",
    secondary: { groundKind: "metal", color: "gules", metal: "or", pattern: "pales", charge: "none" },
    primaryMotif: { groundKind: "metal", color: "sable", metal: "argent", pattern: "plain", charge: "wolf" },
    foundingSeed: 110011,
    familyName: "Irizar Etxezarreta"
  },
  "oiarbide-aranburu": {
    shape: "iberian",
    groundKind: "metal",
    division: "plain",
    color: "vert",
    metal: "argent",
    charge: "oak-bear",
    bordure: "bordure-saltires",
    bordureColor: "gules",
    bordureItem: "or",
    secondary: null,
    primaryMotif: { groundKind: "metal", color: "vert", metal: "argent", pattern: "plain", charge: "oak-bear" },
    foundingSeed: 110022,
    familyName: "Oiarbide Aranburu"
  },
  "aldaz-goienetxe": {
    shape: "pointed",
    groundKind: "color",
    division: "partido",
    color: "gules",
    metal: "or",
    charge: "scallops5",
    bordure: "none",
    bordureColor: null,
    bordureItem: null,
    secondary: { groundKind: "metal", color: "sable", metal: "argent", pattern: "chequy", charge: "none" },
    primaryMotif: { groundKind: "color", color: "gules", metal: "or", pattern: "plain", charge: "scallops5" },
    foundingSeed: 110033,
    familyName: "Aldaz Goienetxe"
  },
  "zubia-ormaetxea": {
    shape: "iberian",
    groundKind: "color",
    division: "partido",
    color: "azure",
    metal: "or",
    charge: "stars5",
    bordure: "bordure-saltires",
    bordureColor: "gules",
    bordureItem: "or",
    secondary: { groundKind: "metal", color: "vert", metal: "argent", pattern: "plain", charge: "bridge" },
    primaryMotif: { groundKind: "color", color: "azure", metal: "or", pattern: "plain", charge: "stars5" },
    foundingSeed: 110044,
    familyName: "Zubia Ormaetxea"
  },
  "etxeberria-zarautz": {
    shape: "iberian",
    groundKind: "color",
    division: "partido",
    color: "sable",
    metal: "or",
    charge: "lion",
    bordure: "none",
    bordureColor: null,
    bordureItem: null,
    secondary: { groundKind: "color", color: "azure", metal: "argent", pattern: "plain", charge: "ship" },
    primaryMotif: { groundKind: "color", color: "sable", metal: "or", pattern: "plain", charge: "lion" },
    foundingSeed: 110055,
    familyName: "Etxeberria Zarautz"
  },
  "aizpea-goierri": {
    shape: "iberian",
    groundKind: "metal",
    division: "plain",
    color: "sable",
    metal: "or",
    charge: "boar",
    bordure: "bordure-panelas",
    bordureColor: "gules",
    bordureItem: "argent",
    secondary: null,
    primaryMotif: { groundKind: "metal", color: "sable", metal: "or", pattern: "plain", charge: "boar" },
    foundingSeed: 110066,
    familyName: "Aizpea Goierri"
  },
  "bidasoa-jaizkibel": {
    shape: "french",
    groundKind: "color",
    division: "waves",
    color: "gules",
    metal: "or",
    charge: "tower",
    bordure: "none",
    bordureColor: null,
    bordureItem: null,
    secondary: null,
    primaryMotif: { groundKind: "color", color: "gules", metal: "or", pattern: "waves", charge: "tower" },
    foundingSeed: 110077,
    familyName: "Bidasoa Jaizkibel"
  },
  "aralar-amezketa": {
    shape: "pointed",
    groundKind: "metal",
    division: "plain",
    color: "vert",
    metal: "or",
    charge: "oak-wolf",
    bordure: "none",
    bordureColor: null,
    bordureItem: null,
    secondary: null,
    primaryMotif: { groundKind: "metal", color: "vert", metal: "or", pattern: "plain", charge: "oak-wolf" },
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

function cloneMotif(motif) {
  return motif
    ? {
        groundKind: motif.groundKind,
        color: motif.color,
        metal: motif.metal,
        pattern: motif.pattern,
        charge: motif.charge
      }
    : null;
}

function isValidMotif(motif, allowNoneCharge = false) {
  if (!motif || typeof motif !== "object" || Array.isArray(motif)) return false;
  if (motif.groundKind !== "metal" && motif.groundKind !== "color") return false;
  if (TINCTURES[motif.color]?.kind !== "color") return false;
  if (TINCTURES[motif.metal]?.kind !== "metal") return false;
  if (!SIMPLE_PATTERNS.includes(motif.pattern)) return false;
  if (motif.charge === "none") return allowNoneCharge;
  return Boolean(CHARGES[motif.charge]);
}

export function isLegacyV1Heraldry(heraldry) {
  if (!heraldry || typeof heraldry !== "object" || Array.isArray(heraldry)) {
    return false;
  }
  if (heraldry.version === 2 || heraldry.groundKind || heraldry.bordure || heraldry.secondary) {
    return false;
  }
  if (!LEGACY_SHAPES.has(heraldry.shape)) return false;
  if (!LEGACY_DIVISIONS.has(heraldry.division)) return false;
  if (TINCTURES[heraldry.color]?.kind !== "color") return false;
  if (TINCTURES[heraldry.metal]?.kind !== "metal") return false;
  if (!LEGACY_CHARGES.has(heraldry.charge)) return false;
  if (!LEGACY_MARKS.has(heraldry.mark ?? "none")) return false;

  if (heraldry.division === "quarterly") {
    if (TINCTURES[heraldry.secondaryColor]?.kind !== "color") return false;
    if (!LEGACY_CHARGES.has(heraldry.secondaryCharge)) return false;
  } else {
    if (heraldry.secondaryColor !== null && heraldry.secondaryColor !== undefined) return false;
    if (heraldry.secondaryCharge !== null && heraldry.secondaryCharge !== undefined) return false;
  }
  return true;
}

export function isValidHeraldry(heraldry) {
  if (!heraldry || typeof heraldry !== "object" || Array.isArray(heraldry)) {
    return false;
  }
  if (!SHIELD_SHAPES[heraldry.shape]) return false;
  if (heraldry.groundKind !== "metal" && heraldry.groundKind !== "color") return false;
  if (!DIVISIONS[heraldry.division]) return false;
  if (TINCTURES[heraldry.color]?.kind !== "color") return false;
  if (TINCTURES[heraldry.metal]?.kind !== "metal") return false;
  if (!CHARGES[heraldry.charge] && !(heraldry.division === "chequy" && heraldry.charge === "none")) {
    return false;
  }

  const bordure = heraldry.bordure ?? "none";
  if (!BORDURES[bordure]) return false;
  if (bordure !== "none") {
    if (heraldry.bordureColor && !TINCTURES[heraldry.bordureColor]) return false;
    if (heraldry.bordureItem && !TINCTURES[heraldry.bordureItem]) return false;
  }

  if (heraldry.division === "quarterly" || heraldry.division === "partido") {
    if (!isValidMotif(heraldry.secondary, true)) return false;
  } else if (heraldry.secondary !== null && heraldry.secondary !== undefined) {
    return false;
  }

  if (heraldry.primaryMotif !== null && heraldry.primaryMotif !== undefined) {
    if (!isValidMotif(heraldry.primaryMotif, heraldry.division === "chequy")) return false;
  }

  return true;
}

function mapLegacyShape(shape) {
  if (shape === "heater") return "pointed";
  if (shape === "square-base") return "iberian";
  return SHIELD_SHAPES[shape] ? shape : "iberian";
}

function mapLegacyCharge(charge) {
  if (charge === "dragon") return "boar";
  return CHARGES[charge] ? charge : "oak";
}

function mapLegacyPattern(division) {
  if (division === "per-bend" || division === "chevron") return "bends";
  return "plain";
}

function mapLegacyBordure(mark, color, metal) {
  switch (mark) {
    case "label-3":
    case "mullet":
      return { bordure: "bordure-saltires", bordureColor: color, bordureItem: metal };
    case "bordure":
      return { bordure: "bordure-plain", bordureColor: metal, bordureItem: color };
    case "bezants":
      return { bordure: "bordure-panelas", bordureColor: color, bordureItem: metal };
    case "crescent":
      return { bordure: "bordure-veneras", bordureColor: color, bordureItem: metal };
    case "chief-band":
      return { bordure: "bordure-chains", bordureColor: color, bordureItem: metal };
    default:
      return { bordure: "none", bordureColor: null, bordureItem: null };
  }
}

export function upgradeLegacyHeraldry(heraldry) {
  if (isValidHeraldry(heraldry)) return heraldry;
  if (!isLegacyV1Heraldry(heraldry)) return null;

  const shape = mapLegacyShape(heraldry.shape);
  const charge = mapLegacyCharge(heraldry.charge);
  const division =
    heraldry.division === "quarterly"
      ? "quarterly"
      : heraldry.division === "per-pale"
        ? "partido"
        : mapLegacyPattern(heraldry.division);
  const pattern = SIMPLE_PATTERNS.includes(division) ? division : "plain";
  const primaryMotif = {
    groundKind: "color",
    color: heraldry.color,
    metal: heraldry.metal,
    pattern,
    charge
  };
  const secondary =
    division === "quarterly"
      ? {
          groundKind: "color",
          color: heraldry.secondaryColor,
          metal: heraldry.metal,
          pattern: "plain",
          charge: mapLegacyCharge(heraldry.secondaryCharge)
        }
      : division === "partido"
        ? {
            groundKind: "metal",
            color: heraldry.color,
            metal: heraldry.metal,
            pattern: "pales",
            charge: "none"
          }
        : null;
  const bordureFields = mapLegacyBordure(heraldry.mark, heraldry.color, heraldry.metal);

  return {
    version: 2,
    shape,
    groundKind: "color",
    division,
    color: heraldry.color,
    metal: heraldry.metal,
    charge,
    ...bordureFields,
    secondary,
    primaryMotif,
    foundingSeed: heraldry.foundingSeed ?? 0,
    ...(heraldry.combinedSeed !== undefined ? { combinedSeed: heraldry.combinedSeed } : {}),
    lineageChain: Array.isArray(heraldry.lineageChain) ? [...heraldry.lineageChain] : [],
    dropped: Array.isArray(heraldry.dropped) ? [...heraldry.dropped] : [],
    provenance: heraldry.provenance ?? { mode: "Upgraded from V1 arms" }
  };
}

function buildBaselineHeraldry(spec, originName, seed) {
  const bordure = spec.bordure ?? "none";
  return {
    version: 2,
    shape: spec.shape,
    groundKind: spec.groundKind,
    division: spec.division,
    color: spec.color,
    metal: spec.metal,
    charge: spec.charge,
    bordure,
    bordureColor: bordure !== "none" ? (spec.bordureColor ?? spec.color) : null,
    bordureItem: bordure !== "none" ? (spec.bordureItem ?? spec.metal) : null,
    secondary: cloneMotif(spec.secondary),
    primaryMotif: cloneMotif(spec.primaryMotif) ?? {
      groundKind: spec.groundKind,
      color: spec.color,
      metal: spec.metal,
      pattern: SIMPLE_PATTERNS.includes(spec.division) ? spec.division : "plain",
      charge: spec.charge
    },
    foundingSeed: seed,
    lineageChain: [`${originName} (1100)`],
    dropped: [],
    provenance: {
      mode: "Documented Solar Baseline",
      shape: { origin: originName, kind: "baseline" },
      groundKind: { origin: originName, kind: "baseline" },
      color: { origin: originName, kind: "baseline" },
      metal: { origin: originName, kind: "baseline" },
      division: { origin: originName, kind: "baseline" },
      charge: { origin: originName, kind: "baseline" },
      bordure: { origin: bordure === "none" ? "None" : originName, kind: "baseline" }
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
  const originName = (typeof scenarioOrId === "object" && scenarioOrId?.familyName) || key;

  const shape = SHAPE_IDS[Math.floor(rng() * SHAPE_IDS.length)];
  const groundKind = rng() < 0.6 ? "metal" : "color";
  const division = SIMPLE_PATTERNS[Math.floor(rng() * SIMPLE_PATTERNS.length)];
  const color = COLOR_IDS[Math.floor(rng() * COLOR_IDS.length)];
  const metal = METAL_IDS[Math.floor(rng() * METAL_IDS.length)];
  const charge = CHARGE_IDS[Math.floor(rng() * CHARGE_IDS.length)];

  return buildBaselineHeraldry(
    {
      shape,
      groundKind,
      division,
      color,
      metal,
      charge,
      bordure: "none",
      secondary: null,
      primaryMotif: { groundKind, color, metal, pattern: division, charge }
    },
    originName,
    seed
  );
}

function resolveParentArms(node) {
  const raw = node?.arms ?? node;
  if (isValidHeraldry(raw)) return raw;
  return upgradeLegacyHeraldry(raw);
}

export function deriveChildHeraldry(paternalNode, maternalNode, foundingSeed, meta = {}) {
  const p = resolveParentArms(paternalNode);
  const m = resolveParentArms(maternalNode);
  if (!p || !m) {
    throw new Error("Both paternal and maternal heraldry must be valid.");
  }

  const pName = paternalNode?.shortName ?? paternalNode?.familyName ?? p.provenance?.color?.origin ?? "Paternal";
  const mName = maternalNode?.shortName ?? maternalNode?.familyName ?? m.provenance?.color?.origin ?? "Maternal";
  const pId = paternalNode?.id ?? pName;
  const mId = maternalNode?.id ?? mName;

  const seedInt = (Number(foundingSeed) || 0) >>> 0;
  const combinedSeed = fnv1a32(`${seedInt}|${pId}|${mId}`);
  const rng = mulberry32(combinedSeed);

  const pMotif = cloneMotif(p.primaryMotif) ?? {
    groundKind: p.groundKind,
    color: p.color,
    metal: p.metal,
    pattern: SIMPLE_PATTERNS.includes(p.division) ? p.division : "plain",
    charge: p.charge
  };
  const mMotif = cloneMotif(m.primaryMotif) ?? {
    groundKind: m.groundKind,
    color: m.color,
    metal: m.metal,
    pattern: SIMPLE_PATTERNS.includes(m.division) ? m.division : "plain",
    charge: m.charge
  };

  const pCompound = p.division === "quarterly" || p.division === "partido";
  const mCompound = m.division === "quarterly" || m.division === "partido";
  const canFuse =
    !pCompound && !mCompound && (pMotif.color !== mMotif.color || pMotif.charge !== mMotif.charge);

  const modeRoll = rng();
  let mode;
  if (canFuse && modeRoll < 0.25) {
    mode = "quarterly";
  } else if (canFuse && modeRoll < 0.5) {
    mode = "partido";
  } else if (modeRoll < (canFuse ? 0.75 : 0.5)) {
    mode = "split-a";
  } else {
    mode = "split-b";
  }

  const shapeFromP = rng() < 0.65;
  const shape = shapeFromP ? p.shape : m.shape;
  const dropped = [];

  let groundKind;
  let division;
  let color;
  let metal;
  let charge;
  let secondary = null;
  let primaryMotif;
  let divisionOrigin;
  let chargeOrigin;
  let colorOrigin;
  let metalOrigin;

  if (mode === "quarterly" || mode === "partido") {
    division = mode;
    groundKind = pMotif.groundKind;
    color = pMotif.color;
    metal = pMotif.metal;
    charge = pMotif.charge;
    secondary = cloneMotif(mMotif);
    primaryMotif = cloneMotif(pMotif);
    divisionOrigin = `${pName} × ${mName} (${DIVISIONS[mode].label})`;
    chargeOrigin = `${pName} & ${mName}`;
    colorOrigin = pName;
    metalOrigin = pName;
  } else if (mode === "split-a") {
    groundKind = pMotif.groundKind;
    color = pMotif.color;
    metal = mMotif.metal;
    division = mMotif.pattern;
    charge = pMotif.charge;
    primaryMotif = { groundKind, color, metal, pattern: division, charge };
    divisionOrigin = `${mName} (${DIVISIONS[division].label})`;
    chargeOrigin = pName;
    colorOrigin = pName;
    metalOrigin = mName;
    if (mMotif.charge !== charge && mMotif.charge !== "none") {
      dropped.push(`${CHARGES[mMotif.charge]?.label ?? mMotif.charge} (${mName})`);
    }
    if (pCompound) dropped.push(`${DIVISIONS[p.division].label} collapsed (${pName})`);
    if (mCompound) dropped.push(`${DIVISIONS[m.division].label} collapsed (${mName})`);
  } else {
    groundKind = mMotif.groundKind;
    color = pMotif.color;
    metal = mMotif.metal;
    division = pMotif.pattern;
    charge = mMotif.charge;
    primaryMotif = { groundKind, color, metal, pattern: division, charge };
    divisionOrigin = `${pName} (${DIVISIONS[division].label})`;
    chargeOrigin = mName;
    colorOrigin = pName;
    metalOrigin = mName;
    if (pMotif.charge !== charge && pMotif.charge !== "none") {
      dropped.push(`${CHARGES[pMotif.charge]?.label ?? pMotif.charge} (${pName})`);
    }
    if (pCompound) dropped.push(`${DIVISIONS[p.division].label} collapsed (${pName})`);
    if (mCompound) dropped.push(`${DIVISIONS[m.division].label} collapsed (${mName})`);
  }

  const pB = p.bordure && p.bordure !== "none" ? p.bordure : null;
  const mB = m.bordure && m.bordure !== "none" ? m.bordure : null;
  const parentB = pB ?? mB;
  const parentBHolder = pB ? pName : mB ? mName : null;

  let bordure = "none";
  let bordureColor = null;
  let bordureItem = null;
  let bordureProvenance;
  const bRoll = rng();
  const bPickRoll = rng();

  if (!parentB) {
    if (bRoll < 0.4) {
      bordure = BORDURE_POOL[Math.floor(bPickRoll * BORDURE_POOL.length)];
      bordureColor = groundKind === "metal" ? color : metal;
      bordureItem = groundKind === "metal" ? metal : color;
      bordureProvenance = {
        origin: meta.foundedYear ? `New in ${meta.foundedYear}` : "New cadet bordure",
        kind: "mutated"
      };
    } else {
      bordureProvenance = { origin: "None", kind: "inherited" };
    }
  } else if (bRoll < 0.55) {
    bordure = parentB;
    bordureColor = pB ? (p.bordureColor ?? p.color) : (m.bordureColor ?? m.color);
    bordureItem = pB ? (p.bordureItem ?? p.metal) : (m.bordureItem ?? m.metal);
    bordureProvenance = { origin: `Retained from ${parentBHolder}`, kind: "retained" };
  } else if (bRoll < 0.8) {
    bordure = "none";
    bordureProvenance = {
      origin: `Dropped (${BORDURES[parentB].label} from ${parentBHolder})`,
      kind: "dropped"
    };
    dropped.push(`${BORDURES[parentB].label} (${parentBHolder})`);
  } else {
    const alts = BORDURE_POOL.filter((item) => item !== parentB);
    bordure = alts[Math.floor(bPickRoll * alts.length)];
    bordureColor = groundKind === "metal" ? "gules" : metal;
    bordureItem = groundKind === "metal" ? "or" : "gules";
    bordureProvenance = {
      origin: `Replaced ${BORDURES[parentB].label} (${parentBHolder})`,
      kind: "mutated"
    };
    dropped.push(`${BORDURES[parentB].label} → ${BORDURES[bordure].label}`);
  }

  const modeLabel =
    mode === "quarterly"
      ? "Quarterly Fusion (25%)"
      : mode === "partido"
        ? "Partido Fusion (25%)"
        : mode === "split-a"
          ? "Split-A (P: Charge · M: Pattern+Metal)"
          : "Split-B (P: Pattern+Color · M: Charge)";

  return {
    version: 2,
    shape,
    groundKind,
    division,
    color,
    metal,
    charge,
    bordure,
    bordureColor,
    bordureItem,
    secondary,
    primaryMotif,
    foundingSeed: seedInt,
    combinedSeed,
    lineageChain: [...(p.lineageChain ?? [pName]), meta.familyName ?? `${pName} × ${mName}`],
    dropped: [...new Set(dropped)],
    provenance: {
      mode: modeLabel,
      shape: { origin: shapeFromP ? pName : mName, kind: "inherited" },
      groundKind: { origin: mode === "split-b" ? mName : pName, kind: "inherited" },
      color: { origin: colorOrigin, kind: "inherited" },
      metal: { origin: metalOrigin, kind: "inherited" },
      division: { origin: divisionOrigin, kind: "inherited" },
      charge: { origin: chargeOrigin, kind: "inherited" },
      bordure: bordureProvenance
    }
  };
}

export function formatHeraldrySummary(heraldry) {
  const arms = isValidHeraldry(heraldry) ? heraldry : upgradeLegacyHeraldry(heraldry);
  if (!arms) return "";

  const ground = arms.groundKind === "metal" ? TINCTURES[arms.metal].short : TINCTURES[arms.color].short;
  const bordureSuffix =
    arms.bordure && arms.bordure !== "none" ? ` · +${BORDURES[arms.bordure].label}` : "";
  const primaryCharge = CHARGES[arms.charge]?.label ?? arms.charge;

  if ((arms.division === "quarterly" || arms.division === "partido") && arms.secondary) {
    const secCharge =
      arms.secondary.charge && arms.secondary.charge !== "none"
        ? (CHARGES[arms.secondary.charge]?.label ?? arms.secondary.charge)
        : DIVISIONS[arms.secondary.pattern]?.label ?? arms.secondary.pattern;
    return `${DIVISIONS[arms.division].label}: ${primaryCharge} & ${secCharge}${bordureSuffix}`;
  }

  return `${ground} (${DIVISIONS[arms.division].label}) · ${primaryCharge}${bordureSuffix}`;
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
    if (isLegacyV1Heraldry(residence.heraldry)) {
      residence.heraldry = upgradeLegacyHeraldry(residence.heraldry);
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

export function resolvePartnerHeraldry(partnerScenario) {
  if (!partnerScenario || typeof partnerScenario !== "object") {
    return createFoundingHeraldry("default");
  }
  if (isValidHeraldry(partnerScenario.heraldry)) {
    return partnerScenario.heraldry;
  }
  if (isLegacyV1Heraldry(partnerScenario.heraldry)) {
    return upgradeLegacyHeraldry(partnerScenario.heraldry);
  }
  const residences = Array.isArray(partnerScenario.residences) ? partnerScenario.residences : [];
  const primaryRes = residences.find((entry) => entry?.opened !== false && entry?.heraldry) ?? residences[0];
  if (isValidHeraldry(primaryRes?.heraldry)) {
    return primaryRes.heraldry;
  }
  if (isLegacyV1Heraldry(primaryRes?.heraldry)) {
    return upgradeLegacyHeraldry(primaryRes.heraldry);
  }
  return createFoundingHeraldry(partnerScenario);
}
