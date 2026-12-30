// Deterministic, campaign-owned geography for the Urumea prototype. Map tiles
// are presentation only; construction rules query this module.

import { sampleElevationM, sampleSlopePercent, sampleTpiM } from "./terrain-grid.js";
import { isFeatureUnlocked } from "./eras.js";

export const CAMPAIGN_BOUNDS = {
  south: 42.88,
  west: -2.42,
  north: 43.48,
  east: -1.65
};

export const GEOGRAPHY_ZONES = [
  { id: "hernani-valley", name: "Hernani valley floor", center: [43.2641, -1.9748], radiusKm: 3.3, terrain: "valley", elevationM: 45 },
  { id: "oiartzun-valley", name: "Oiartzun valley", center: [43.2992, -1.858], radiusKm: 3.1, terrain: "valley", elevationM: 75 },
  { id: "goizueta-valley", name: "Upper Urumea valley", center: [43.1717, -1.864], radiusKm: 2.8, terrain: "valley", elevationM: 155 },
  { id: "tolosa-valley", name: "Oria valley floor", center: [43.1348, -2.078], radiusKm: 3.2, terrain: "valley", elevationM: 90 },
  { id: "getaria-coast", name: "Getaria coast", center: [43.3010, -2.2040], radiusKm: 2.6, terrain: "valley", elevationM: 35 },
  { id: "zerain-goierri", name: "Zerain upland", center: [43.0165, -2.2730], radiusKm: 2.6, terrain: "hillside", elevationM: 340 },
  { id: "hondarribia-estuary", name: "Bidasoa estuary", center: [43.3620, -1.7970], radiusKm: 2.8, terrain: "valley", elevationM: 20 },
  { id: "amezketa-aralar", name: "Amezketa · Aralar", center: [43.0470, -2.0840], radiusKm: 2.8, terrain: "hillside", elevationM: 250 }
];

export const MINERAL_DEPOSITS = [
  {
    id: "arditurri-mining-district",
    name: "Arditurri mining district",
    center: [43.2788083, -1.8077961],
    radiusKm: 0.4,
    resources: ["iron", "silver-bearing lead"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Documented ancient mining district with medieval iron extraction and ironworks.",
    confidence: "high",
    sources: [
      "https://tourism.euskadi.eus/en/cultural-heritage/arditurri-mines/webtur00-content/en/",
      "https://zientzia.eus/artikuluak/arditurri-mendeetan-aberastasun-iturri/en/",
      "https://www.arditurribideberdea.eus/en/arditurri-meatze-gunea/"
    ]
  },
  {
    id: "irugurutzeta-mining-district",
    name: "Irugurutzeta mining district",
    center: [43.3179905, -1.7722181],
    radiusKm: 0.35,
    resources: ["iron"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Aiako Harria mining locality; municipal history records mining through the Middle Ages.",
    confidence: "medium",
    sources: [
      "https://www.irun.org/es/desarrollo-sostenible/espacios-naturales-protegidos/presentacion/coto-minero-de-irugurutzeta",
      "https://ironrouteinthepyrenees.com/re/the-irugurutzeta-mining-reserve/"
    ]
  },
  {
    id: "buruntza-mining-district",
    name: "Buruntza mining district",
    center: [43.2469, -2.0114],
    radiusKm: 0.38,
    resources: ["stone", "iron"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Rocky limestone and iron-bearing massif overlooking the Oria–Urumea divide.",
    confidence: "medium",
    sources: []
  },
  {
    id: "bizkotx-mining-district",
    name: "Bizkotx mining district",
    center: [43.1924, -1.9648],
    radiusKm: 0.42,
    resources: ["iron"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Historic Leitzaran valley iron workings supplying local ferrerías.",
    confidence: "medium",
    sources: []
  },
  {
    id: "elama-artikutza-mining-district",
    name: "Elama-Artikutza mining district",
    center: [43.2118, -1.8025],
    radiusKm: 0.42,
    resources: ["iron"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Mountain iron-ore workings and historic ferrerías of Artikutza.",
    confidence: "medium",
    sources: []
  },
  {
    id: "ernio-mining-district",
    name: "Ernio mining district",
    center: [43.1602, -2.1496],
    radiusKm: 0.42,
    resources: ["iron", "stone"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Rocky karst upland above Alkiza and Hernialde with traditional iron and stone extraction.",
    confidence: "medium",
    sources: []
  },
  {
    id: "aizpea-mining-district",
    name: "Aizpea mining district",
    center: [43.0086, -2.2738],
    radiusKm: 0.45,
    resources: ["iron"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Historic Zerain–Aizpea mountain iron mines in Goierri.",
    confidence: "high",
    sources: []
  },
  {
    id: "arritzaga-mining-district",
    name: "Arritzaga mining district",
    center: [43.0265, -2.0628],
    radiusKm: 0.45,
    resources: ["iron", "copper"],
    activeFromYear: 900,
    activeToYear: 1500,
    evidence: "Rocky high-valley mineral workings in the Sierra de Aralar above Amezketa.",
    confidence: "medium",
    sources: []
  }
];

export const FOREST_ZONES = [
  { id: "santa-barbara-woodland", name: "Santa Barbara woodland", center: [43.255, -1.985], radiusKm: 0.75 },
  { id: "santiagomendi-woodland", name: "Santiagomendi woodland", center: [43.268, -1.946], radiusKm: 0.85 },
  { id: "oindi-adarra-woodland", name: "Oindi-Adarra woodland", center: [43.235, -1.968], radiusKm: 1.3 },
  { id: "oiartzun-upper-woodland", name: "Oiartzun upper woodland", center: [43.309, -1.871], radiusKm: 0.7 },
  { id: "oiartzun-lower-woodland", name: "Oiartzun lower woodland", center: [43.289, -1.849], radiusKm: 0.65 },
  { id: "goizueta-beech-woodland", name: "Goizueta beech woodland", center: [43.178, -1.878], radiusKm: 0.75 },
  { id: "urumea-gorge-woodland", name: "Urumea gorge woodland", center: [43.162, -1.876], radiusKm: 0.65 },
  { id: "artikutza-forest", name: "Artikutza forest", center: [43.218, -1.815], radiusKm: 1.5 },
  { id: "leitzaran-beechwood", name: "Leitzaran beechwood", center: [43.188, -1.935], radiusKm: 1.5 },
  { id: "uzturre-woodland", name: "Uzturre woodland", center: [43.146, -2.057], radiusKm: 0.95 },
  { id: "amarotz-woodland", name: "Amarotz woodland", center: [43.122, -2.092], radiusKm: 0.8 },
  { id: "ernio-woodland", name: "Ernio woodland", center: [43.168, -2.132], radiusKm: 1.1 },
  { id: "aralar-beechwood", name: "Aralar beechwood", center: [43.045, -2.075], radiusKm: 1.2 },
  { id: "meaga-oakwood", name: "Meaga oakwood", center: [43.2930, -2.2040], radiusKm: 0.45 },
  { id: "zerain-beechwood", name: "Zerain beechwood", center: [43.0255, -2.2780], radiusKm: 0.55 },
  { id: "jaizkibel-pinewood", name: "Jaizkibel pinewood", center: [43.3535, -1.8055], radiusKm: 0.50 }
];

export const PASTURE_ZONES = [
  { id: "sagasti-hillside-pasture", name: "Sagasti hillside pasture", center: [43.274, -1.966], radiusKm: 0.65 },
  { id: "muniskuegana-pasture", name: "Muniskuegaña pasture", center: [43.246, -1.958], radiusKm: 0.85 },
  { id: "oiartzun-hillside-pasture", name: "Oiartzun hillside pasture", center: [43.306, -1.847], radiusKm: 0.65 },
  { id: "sorondo-upland-pasture", name: "Sorondo upland pasture", center: [43.295, -1.825], radiusKm: 0.95 },
  { id: "goizueta-upper-pasture", name: "Goizueta upper pasture", center: [43.182, -1.855], radiusKm: 0.65 },
  { id: "mandoegi-upland-pasture", name: "Mandoegi upland pasture", center: [43.155, -1.895], radiusKm: 1.1 },
  { id: "oria-meadow-pasture", name: "Oria meadow pasture", center: [43.143, -2.067], radiusKm: 0.55 },
  { id: "hernialde-grazing-slopes", name: "Hernialde grazing slopes", center: [43.156, -2.095], radiusKm: 0.9 },
  { id: "berastegi-upland-meadows", name: "Berastegi upland meadows", center: [43.125, -1.995], radiusKm: 1.1 },
  { id: "aralar-upland-pastures", name: "Aralar upland pastures", center: [43.015, -2.095], radiusKm: 1.5 },
  { id: "askizu-headland-pasture", name: "Askizu headland pasture", center: [43.2975, -2.2120], radiusKm: 0.45 },
  { id: "goierri-ridge-pasture", name: "Goierri ridge pasture", center: [43.0045, -2.2780], radiusKm: 0.45 },
  { id: "jaizkibel-lower-pasture", name: "Jaizkibel lower pasture", center: [43.3580, -1.8020], radiusKm: 0.35 },
  { id: "amezketa-ridge-pasture", name: "Aralar summer pasture", center: [43.0385, -2.0905], radiusKm: 0.45 }
];

// Predefined open-sea port sites modeled on real Gipuzkoan coastal harbors.
// Geographic site availability is separate from any future era-unlock rules.
export const PORT_SITES = [
  { id: "san-sebastian", name: "San Sebastián", center: [43.3238, -1.9922], radiusKm: 0.35 },
  { id: "getaria", name: "Getaria", center: [43.3046, -2.2016], radiusKm: 0.35 },
  { id: "pasaia", name: "Pasaia", center: [43.3266, -1.9261], radiusKm: 0.35 },
  { id: "hondarribia", name: "Hondarribia", center: [43.3712, -1.7897], radiusKm: 0.35 },
  { id: "orio", name: "Orio", center: [43.2839, -2.1319], radiusKm: 0.35 },
  { id: "mutriku", name: "Mutriku", center: [43.3075, -2.3827], radiusKm: 0.35 }
];

// Strictly 12th-16th c. historical Gipuzkoan monuments (modern post-medieval statues excluded).
export const MONUMENT_SITES = [
  {
    id: "castillo-de-la-mota",
    name: "Castillo de la Mota (Monte Urgull)",
    center: [43.3248, -1.9888],
    radiusKm: 0.45,
    century: "12th c.",
    burstRenown: 15,
    annualRenown: 3
  },
  {
    id: "san-salvador-getaria",
    name: "Iglesia de San Salvador (Getaria)",
    center: [43.3042, -2.2038],
    radiusKm: 0.45,
    century: "14th c.",
    burstRenown: 14,
    annualRenown: 3
  },
  {
    id: "santa-maria-tolosa",
    name: "Iglesia de Santa María (Tolosa)",
    center: [43.1365, -2.0736],
    radiusKm: 0.45,
    century: "16th c.",
    burstRenown: 14,
    annualRenown: 3
  },
  {
    id: "guadalupe-hondarribia",
    name: "Santuario de Guadalupe (Hondarribia)",
    center: [43.3632, -1.8058],
    radiusKm: 0.45,
    century: "16th c.",
    burstRenown: 14,
    annualRenown: 3
  },
  {
    id: "casa-torre-loiola",
    name: "Casa-Torre de Loiola (Azpeitia)",
    center: [43.1745, -2.2825],
    radiusKm: 0.45,
    century: "14th c.",
    burstRenown: 15,
    annualRenown: 3
  }
];

export const FISHING_ZONES = [
  { id: "getaria-cove", name: "Getaria coastal fishery", center: [43.3050, -2.1990], radiusKm: 0.85 },
  { id: "orio-mouth", name: "Orio river mouth", center: [43.2850, -2.1300], radiusKm: 0.85 },
  { id: "donostia-bay", name: "La Concha bay fishery", center: [43.3210, -1.9900], radiusKm: 0.85 },
  { id: "pasaia-inlet", name: "Pasaia inlet fishery", center: [43.3266, -1.9261], radiusKm: 0.85 },
  { id: "bidasoa-estuary", name: "Bidasoa estuary fishery", center: [43.3700, -1.7920], radiusKm: 0.95 },
  { id: "mutriku-cove", name: "Mutriku coastal fishery", center: [43.3075, -2.3827], radiusKm: 0.85 },
  { id: "urumea-hernani", name: "Urumea river fishery", center: [43.2640, -1.9700], radiusKm: 0.55 },
  { id: "oria-tolosa", name: "Oria river fishery", center: [43.1350, -2.0750], radiusKm: 0.55 }
];

export function getPortSiteAt(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return null;
  return (
    PORT_SITES.find((site) => haversineKm(coords, site.center) <= site.radiusKm) ??
    null
  );
}

export function getMonumentSiteAt(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return null;
  return (
    MONUMENT_SITES.find((site) => haversineKm(coords, site.center) <= site.radiusKm) ??
    null
  );
}

const EARTH_KM = 6371;

export function haversineKm([lat1, lon1], [lat2, lon2]) {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;
  const sLat = Math.sin(dLat * 0.5);
  const sLon = Math.sin(dLon * 0.5);
  const a = sLat * sLat + Math.cos(lat1Rad) * Math.cos(lat2Rad) * (sLon * sLon);
  return EARTH_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function insideBounds([lat, lon]) {
  return lat >= CAMPAIGN_BOUNDS.south && lat <= CAMPAIGN_BOUNDS.north && lon >= CAMPAIGN_BOUNDS.west && lon <= CAMPAIGN_BOUNDS.east;
}

function nearestZone(coords) {
  let best = null;
  let bestDist = Infinity;
  for (const zone of GEOGRAPHY_ZONES) {
    const distanceKm = haversineKm(coords, zone.center);
    if (best === null || distanceKm < bestDist) {
      best = { zone, distanceKm };
      bestDist = distanceKm;
    }
  }
  return best;
}

const geographyCache = new Map();
const MAX_GEOGRAPHY_CACHE = 8192;

export function getDepositEpochKey(year = 1100) {
  let mask = 0;
  for (let i = 0; i < MINERAL_DEPOSITS.length; i += 1) {
    const entry = MINERAL_DEPOSITS[i];
    if (year >= entry.activeFromYear && year <= entry.activeToYear) {
      mask |= 1 << i;
    }
  }
  return String(mask);
}

export function getGeographyAt(coords, year = 1100) {
  if (!insideBounds(coords)) {
    return {
      insideCampaign: false,
      terrain: "outside",
      soil: "unknown",
      slopePercent: null,
      elevationM: null,
      drainage: "unknown",
      mineralDeposit: null,
      portSite: null,
      fishingZone: null,
      forestZone: null,
      pastureZone: null
    };
  }

  const cacheKey = `${Number(coords[0]).toFixed(5)},${Number(coords[1]).toFixed(5)}|${getDepositEpochKey(year)}`;
  const cached = geographyCache.get(cacheKey);
  if (cached) return cached;

  const nearest = nearestZone(coords);
  const deposit = MINERAL_DEPOSITS.find(
    (entry) =>
      year >= entry.activeFromYear &&
      year <= entry.activeToYear &&
      haversineKm(coords, entry.center) <= entry.radiusKm
  ) ?? null;
  const forestZone = FOREST_ZONES.find((zone) => haversineKm(coords, zone.center) <= zone.radiusKm) ?? null;
  const pastureZone = PASTURE_ZONES.find((zone) => haversineKm(coords, zone.center) <= zone.radiusKm) ?? null;
  const portSite = getPortSiteAt(coords);
  const monumentSite = getMonumentSiteAt(coords);
  const fishingZone = FISHING_ZONES.find((zone) => haversineKm(coords, zone.center) <= zone.radiusKm) ?? null;

  const rawElev = sampleElevationM(coords);
  const rawSlope = sampleSlopePercent(coords);
  const tpi = sampleTpiM(coords);
  const elevationM = Math.round(rawElev);
  const slopePercent = Math.round(Math.min(60, rawSlope));
  const isWater = rawElev <= -2 && !portSite;

  let terrain;
  if (isWater) {
    terrain = "water";
  } else if (deposit) {
    terrain = "exposed-rock";
  } else if (slopePercent <= 14 && (elevationM <= 220 || tpi <= 20)) {
    terrain = "valley";
  } else if (slopePercent <= 25 && elevationM <= 550) {
    terrain = "hillside";
  } else {
    terrain = "upland";
  }

  const ripple = Math.abs(Math.sin(coords[0] * 173 + coords[1] * 97 + 0.1));
  const drainage =
    terrain === "water"
      ? "water"
      : terrain === "valley" && elevationM >= 0 && ripple < 0.08
        ? "wet"
        : "drained";

  const soil =
    terrain === "water"
      ? "water"
      : deposit
        ? "rocky"
        : forestZone
          ? "woodland"
          : pastureZone
            ? "meadow"
            : terrain === "valley" && drainage === "drained"
              ? "alluvial"
              : terrain === "valley" && drainage === "wet"
                ? "meadow"
                : terrain === "upland" && elevationM >= 600 && slopePercent <= 24
                  ? "meadow"
                  : Math.sin(coords[0] * 45 + coords[1] * 38) + 0.6 * Math.cos(coords[0] * 80 - coords[1] * 65) >= 0
                    ? "meadow"
                    : "woodland";

  const result = {
    insideCampaign: true,
    zoneId: nearest.zone.id,
    zoneName: nearest.zone.name,
    terrain,
    soil,
    slopePercent,
    elevationM,
    drainage,
    mineralDeposit: deposit && {
      id: deposit.id,
      name: deposit.name,
      resources: [...deposit.resources],
      evidence: deposit.evidence,
      confidence: deposit.confidence,
      sources: [...deposit.sources]
    },
    portSite: portSite && {
      id: portSite.id,
      name: portSite.name
    },
    monumentSite: monumentSite && {
      id: monumentSite.id,
      name: monumentSite.name,
      century: monumentSite.century,
      burstRenown: monumentSite.burstRenown,
      annualRenown: monumentSite.annualRenown
    },
    fishingZone: fishingZone && {
      id: fishingZone.id,
      name: fishingZone.name
    },
    forestZone: forestZone && { id: forestZone.id, name: forestZone.name },
    pastureZone: pastureZone && { id: pastureZone.id, name: pastureZone.name }
  };
  if (geographyCache.size >= MAX_GEOGRAPHY_CACHE) {
    geographyCache.clear();
  }
  geographyCache.set(cacheKey, result);
  return result;
}

const RULES = {
  etxe: {
    valid: (land) => land.terrain !== "water" && land.terrain !== "exposed-rock" && land.drainage !== "wet" && land.slopePercent <= 25,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : land.terrain === "exposed-rock"
          ? "A dwelling cannot be placed on the exposed mineral deposit."
          : land.drainage === "wet"
            ? "The ground is too wet for a dwelling."
            : "The slope is too steep for a dwelling."
  },
  field: {
    valid: (land) => land.terrain === "valley" && land.drainage === "drained" && land.slopePercent <= 14 && land.soil === "alluvial",
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : land.drainage === "wet"
          ? "The ground is too wet for a grain field."
          : land.terrain !== "valley"
            ? "A field needs arable valley land."
            : land.soil !== "alluvial"
              ? "This ground belongs to woodland or grazing meadow rather than crop fields."
              : "The slope is too steep to clear as a field."
  },
  pasture: {
    valid: (land) => land.terrain !== "water" && land.terrain !== "exposed-rock" && land.soil === "meadow" && land.slopePercent <= 28,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : land.terrain === "exposed-rock"
          ? "A pasture cannot be placed on bare rock."
          : land.slopePercent > 28
            ? "The slope is too steep for grazing livestock."
            : land.soil === "alluvial"
              ? "Rich alluvial valley flats are reserved for grain fields rather than pasture."
              : "Thick woodland here is suited to forestry rather than open pasture."
  },
  forest: {
    valid: (land) => land.terrain !== "water" && land.terrain !== "exposed-rock" && land.drainage !== "wet" && land.soil === "woodland" && land.slopePercent <= 34,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : land.terrain === "exposed-rock"
          ? "A woodland cannot be established on bare rock."
          : land.drainage === "wet"
            ? "The ground is too wet for timber woodland."
            : land.slopePercent > 34
              ? "The crag is too steep for forestry."
              : "This open valley or meadow ground lacks established woodland soil."
  },
  mine: {
    valid: (land) => land.terrain !== "water" && Boolean(land.mineralDeposit) && land.terrain === "exposed-rock",
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : "A mine requires rocky terrain with a configured exposed mineral deposit."
  },
  ironMine: {
    valid: (land) =>
      land.terrain !== "water" &&
      Boolean(land.mineralDeposit) &&
      land.terrain === "exposed-rock" &&
      land.mineralDeposit.resources.includes("iron"),
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : "An iron mine requires an exposed iron-bearing mineral deposit."
  },
  smithy: {
    valid: (land) =>
      land.terrain !== "water" &&
      land.terrain !== "exposed-rock" &&
      land.drainage !== "wet" &&
      land.slopePercent <= 25,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : land.terrain === "exposed-rock"
          ? "A burdinola cannot sit on exposed mineral rock."
          : land.drainage === "wet"
            ? "The ground is too wet for a burdinola smithy."
            : "The slope is too steep for a burdinola smithy."
  },
  road: {
    valid: (land) => land.terrain !== "water" && land.slopePercent <= 34,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot build on water."
        : "The cliff is too steep for a road."
  },
  port: {
    valid: (land) => Boolean(land.portSite),
    invalidReason: () => "A port can only be built at a predefined open-sea port site (such as San Sebastián or Getaria)."
  },
  monument: {
    valid: (land) => Boolean(land.monumentSite) && land.terrain !== "water",
    invalidReason: () => "A monument can only be erected at a named 12th-16th c. historical monument site."
  },
  herri: {
    valid: (land) =>
      land.terrain !== "water" &&
      land.terrain !== "exposed-rock" &&
      land.drainage !== "wet" &&
      land.slopePercent <= 22,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot found a herri on water."
        : land.terrain === "exposed-rock"
          ? "A herri cannot sit on exposed mineral rock."
          : land.drainage === "wet"
            ? "The ground is too wet for a herri village."
            : "The slope is too steep for a herri village."
  },
  hiri: {
    valid: (land) =>
      land.terrain !== "water" &&
      land.terrain !== "exposed-rock" &&
      land.drainage !== "wet" &&
      land.slopePercent <= 20,
    invalidReason: (land) =>
      land.terrain === "water"
        ? "Open sea — cannot charter a hiri on water."
        : land.terrain === "exposed-rock"
          ? "A hiri town cannot sit on exposed mineral rock."
          : land.drainage === "wet"
            ? "The ground is too wet for a hiri charter town."
            : "The slope is too steep for a hiri town."
  },
  fishery: {
    valid: (land) =>
      Boolean(land.fishingZone || land.portSite) &&
      land.terrain !== "exposed-rock" &&
      land.slopePercent <= 25,
    invalidReason: (land) =>
      land.terrain === "exposed-rock"
        ? "Cannot establish a fishery on exposed rocky crags."
        : land.slopePercent > 25
          ? "The bank is too steep for a fishing landing."
          : "A fishery needs a coastal cove, estuary, or major river fishing zone."
  }
};

export function evaluateBuildSite(type, coords, year = 1100) {
  const geography = getGeographyAt(coords, year);
  if (!geography.insideCampaign) return { valid: false, reason: "The site is outside the campaign geography.", geography };
  const rule = RULES[type];
  if (!rule) return { valid: false, reason: "This project has no geographic placement rule.", geography };
  if (!rule.valid(geography)) return { valid: false, reason: rule.invalidReason(geography), geography };
  const namedSite =
    type === "forest"
      ? geography.forestZone?.name
      : type === "pasture"
        ? geography.pastureZone?.name
        : type === "mine" || type === "ironMine"
          ? geography.mineralDeposit?.name
          : type === "port"
            ? geography.portSite?.name
            : type === "monument"
              ? geography.monumentSite?.name
              : type === "fishery"
                ? geography.fishingZone?.name ?? geography.portSite?.name
                : null;
  const suffix = namedSite ? ` (${namedSite})` : "";
  return { valid: true, reason: `Suitable ${geography.soil} terrain${suffix}.`, geography };
}

export function getActiveMineralDeposits(year = 1100) {
  return MINERAL_DEPOSITS.filter(
    (deposit) => year >= deposit.activeFromYear && year <= deposit.activeToYear
  );
}

function collectReachAnchors(state) {
  const anchors = [...(state?.residences ?? [])];
  for (const road of state?.roads ?? []) {
    if (Array.isArray(road?.from) && road.from.length >= 2) {
      anchors.push({ kind: "road", name: "road network", coords: road.from });
    }
    if (Array.isArray(road?.to) && road.to.length >= 2) {
      anchors.push({ kind: "road", name: "road network", coords: road.to });
    }
  }
  return anchors;
}

export function evaluateMineralDepositReach(deposit, anchors = [], maxDistanceKm = 1.5) {
  let nearestAnchor = null;
  let centerDistanceKm = Infinity;

  for (const anchor of anchors) {
    if (!anchor?.coords) continue;
    const distance = haversineKm(deposit.center, anchor.coords);
    if (distance < centerDistanceKm) {
      centerDistanceKm = distance;
      nearestAnchor = anchor;
    }
  }

  const edgeDistanceKm = Number.isFinite(centerDistanceKm)
    ? Math.max(0, centerDistanceKm - deposit.radiusKm)
    : Infinity;
  const eligible = Boolean(nearestAnchor) && edgeDistanceKm <= maxDistanceKm;
  const reachLabel = nearestAnchor?.kind === "road" ? "road network" : (nearestAnchor?.name ?? "etxe");

  const reason = eligible
    ? `Eligible mine site — within ${maxDistanceKm} km of ${reachLabel}.`
    : nearestAnchor
      ? `Out of range — no etxe within ${maxDistanceKm} km (nearest: ${reachLabel}, ${centerDistanceKm.toFixed(1)} km away).`
      : `Out of range — no etxe within ${maxDistanceKm} km.`;

  return {
    deposit,
    eligible,
    nearestResidence: nearestAnchor,
    centerDistanceKm,
    edgeDistanceKm,
    reason
  };
}

export function evaluateAllMineralDeposits(state, maxDistanceKm = 1.5) {
  const year = state?.date?.year ?? 1100;
  const anchors = collectReachAnchors(state);
  return getActiveMineralDeposits(year).map((deposit) =>
    evaluateMineralDepositReach(deposit, anchors, maxDistanceKm)
  );
}

export function evaluateAllPortSites(state, maxDistanceKm = 1.5) {
  const anchors = collectReachAnchors(state);
  const eraUnlocked = isFeatureUnlocked(state, "ports");
  const builtSiteIds = new Set(
    (state?.assets ?? [])
      .filter((asset) => asset.type === "port" && asset.portSiteId)
      .map((asset) => asset.portSiteId)
  );
  const activeSiteIds = new Set(
    (state?.projects ?? [])
      .filter((project) => project.type === "port" && project.portSiteId)
      .map((project) => project.portSiteId)
  );

  return PORT_SITES.map((site) => {
    let nearestAnchor = null;
    let centerDistanceKm = Infinity;
    for (const anchor of anchors) {
      if (!anchor?.coords) continue;
      const distance = haversineKm(site.center, anchor.coords);
      if (distance < centerDistanceKm) {
        centerDistanceKm = distance;
        nearestAnchor = anchor;
      }
    }

    const edgeDistanceKm = Number.isFinite(centerDistanceKm)
      ? Math.max(0, centerDistanceKm - site.radiusKm)
      : Infinity;
    const alreadyBuilt = builtSiteIds.has(site.id);
    const inProgress = activeSiteIds.has(site.id);
    const inRange = Boolean(nearestAnchor) && edgeDistanceKm <= maxDistanceKm;
    const eligible = eraUnlocked && !alreadyBuilt && !inProgress && inRange;
    const reachLabel = nearestAnchor?.kind === "road" ? "road network" : (nearestAnchor?.name ?? "etxe");

    const reason = alreadyBuilt
      ? `${site.name} port is already built.`
      : inProgress
        ? `${site.name} port is currently under construction.`
        : !eraUnlocked
          ? `${site.name} port unlocks in Era 2 (1200+).`
          : eligible
          ? `Eligible open-sea port site — within ${maxDistanceKm} km of ${reachLabel}.`
          : nearestAnchor
            ? `Out of range — no etxe within ${maxDistanceKm} km (nearest: ${reachLabel}, ${centerDistanceKm.toFixed(1)} km away).`
            : `Out of range — no etxe within ${maxDistanceKm} km.`;

    return {
      site,
      eligible,
      alreadyBuilt,
      inProgress,
      nearestResidence: nearestAnchor,
      centerDistanceKm,
      edgeDistanceKm,
      reason
    };
  });
}

export function evaluateAllMonumentSites(state, maxDistanceKm = 1.5) {
  const anchors = collectReachAnchors(state);
  const eraUnlocked = isFeatureUnlocked(state, "monuments");
  const builtSiteIds = new Set(
    (state?.assets ?? [])
      .filter((asset) => asset.type === "monument" && asset.monumentSiteId)
      .map((asset) => asset.monumentSiteId)
  );
  const activeSiteIds = new Set(
    (state?.projects ?? [])
      .filter((project) => project.type === "monument" && project.monumentSiteId)
      .map((project) => project.monumentSiteId)
  );

  return MONUMENT_SITES.map((site) => {
    let nearestAnchor = null;
    let centerDistanceKm = Infinity;
    for (const anchor of anchors) {
      if (!anchor?.coords) continue;
      const distance = haversineKm(site.center, anchor.coords);
      if (distance < centerDistanceKm) {
        centerDistanceKm = distance;
        nearestAnchor = anchor;
      }
    }

    const edgeDistanceKm = Number.isFinite(centerDistanceKm)
      ? Math.max(0, centerDistanceKm - site.radiusKm)
      : Infinity;
    const alreadyBuilt = builtSiteIds.has(site.id);
    const inProgress = activeSiteIds.has(site.id);
    const inRange = Boolean(nearestAnchor) && edgeDistanceKm <= maxDistanceKm;
    const eligible = eraUnlocked && !alreadyBuilt && !inProgress && inRange;
    const reachLabel = nearestAnchor?.kind === "road" ? "road network" : (nearestAnchor?.name ?? "etxe");

    const reason = alreadyBuilt
      ? `${site.name} monument is already erected.`
      : inProgress
        ? `${site.name} is currently under construction.`
        : !eraUnlocked
          ? `${site.name} unlocks in Era 4 (1350+).`
          : eligible
            ? `Eligible historical monument site (${site.century}) — within ${maxDistanceKm} km of ${reachLabel}.`
            : nearestAnchor
              ? `Out of range — no etxe within ${maxDistanceKm} km (nearest: ${reachLabel}, ${centerDistanceKm.toFixed(1)} km away).`
              : `Out of range — no etxe within ${maxDistanceKm} km.`;

    return {
      site,
      eligible,
      alreadyBuilt,
      inProgress,
      nearestResidence: nearestAnchor,
      centerDistanceKm,
      edgeDistanceKm,
      reason
    };
  });
}
