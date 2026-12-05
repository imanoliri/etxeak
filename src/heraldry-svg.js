import { INK_HEX, TINCTURES, isValidHeraldry } from "./heraldry.js";

let clipSeq = 0;

export function resetShieldClipCounter() {
  clipSeq = 0;
}

function shieldPath(shape) {
  switch (shape) {
    case "heater":
      return "M 8,6 L 92,6 L 92,46 C 92,78 72,102 50,115 C 28,102 8,78 8,46 Z";
    case "pointed":
      return "M 10,6 L 90,6 L 90,54 C 90,82 68,105 50,117 C 32,105 10,82 10,54 Z";
    case "square-base":
      return "M 8,6 L 92,6 L 92,82 C 92,101 76,113 50,114 C 24,113 8,101 8,82 Z";
    case "iberian":
    default:
      return "M 8,6 L 92,6 L 92,64 C 92,94 74,114 50,114 C 26,114 8,94 8,64 Z";
  }
}

export function chargeSvg(chargeId, fillHex, strokeHex, compact = false, transform = "") {
  const sw = compact ? 2.6 : 2.0;
  let paths = "";

  if (chargeId === "oak") {
    paths = `
      <path d="M 44,61 L 43,78 L 28,93 L 38,91 L 46,84 L 50,96 L 54,84 L 62,91 L 72,93 L 57,78 L 56,61 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M 50,20 C 57,20 61,24 61,29 C 68,26 75,31 73,38 C 81,40 83,49 77,54 C 80,61 73,67 65,65 C 61,69 55,69 50,66 C 45,69 39,69 35,65 C 27,67 20,61 23,54 C 17,49 19,40 27,38 C 25,31 32,26 39,29 C 39,24 43,20 50,20 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<path d="M 50,64 V 37 M 50,54 L 36,43 M 50,51 L 64,41" fill="none" stroke="${strokeHex}" stroke-width="1.9" stroke-linecap="round"/>
             <circle cx="50" cy="31" r="2.3" fill="${strokeHex}"/>
             <circle cx="34" cy="47" r="2.1" fill="${strokeHex}"/>
             <circle cx="66" cy="46" r="2.1" fill="${strokeHex}"/>`
      }
    `;
  } else if (chargeId === "wolf") {
    paths = `
      <path d="M 13,44 Q 20,40 26,37 L 31,28 L 33,35 L 38,29 L 40,37 Q 48,42 60,42 Q 69,42 74,47 C 81,42 86,35 87,27 C 90,34 86,44 79,51 L 76,55 Q 78,61 76,66 L 80,73 L 76,84 L 71,84 L 74,73 L 69,65 L 65,72 L 67,83 L 62,83 L 59,70 L 57,62 Q 50,60 44,62 L 45,73 L 43,84 L 38,84 L 40,73 L 37,63 Q 31,66 25,65 L 19,67 L 20,62 L 26,61 Q 31,59 34,54 Q 29,51 25,49 L 18,49 L 23,46 L 13,44 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<circle cx="27" cy="40.5" r="1.5" fill="${strokeHex}"/>
             <path d="M 35,43 Q 40,48 37,54 M 48,47 Q 55,48 63,50" fill="none" stroke="${strokeHex}" stroke-width="1.5" stroke-linecap="round"/>`
      }
    `;
  } else if (chargeId === "lion") {
    paths = `
      <path d="M 34,22 L 41,17 L 44,22 L 50,19 L 49,26 L 56,28 L 51,34 L 56,40 L 50,45 L 52,58 L 58,62 C 69,57 75,47 72,36 C 70,29 75,23 81,21 C 85,24 83,31 78,34 C 80,45 73,59 61,66 L 63,83 L 59,93 L 51,93 L 56,83 L 52,74 L 46,67 L 36,71 L 30,78 L 24,76 L 31,66 L 41,59 L 37,51 Q 29,52 22,54 L 18,50 L 23,46 Q 30,45 35,44 L 33,40 Q 26,38 20,36 L 18,30 L 25,32 Q 31,34 36,37 L 34,34 L 27,33 L 31,29 L 26,28 L 27,24 L 34,22 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<circle cx="33" cy="25.5" r="1.5" fill="${strokeHex}"/>
             <path d="M 41,28 Q 46,32 43,38 M 44,36 Q 48,40 45,45" fill="none" stroke="${strokeHex}" stroke-width="1.5" stroke-linecap="round"/>`
      }
    `;
  } else if (chargeId === "dragon") {
    paths = `
      <path d="M 16,33 L 26,29 L 30,23 L 33,28 L 38,23 L 37,31 C 41,37 44,43 45,49 C 53,33 67,21 85,18 Q 77,34 80,43 Q 69,40 67,52 Q 58,48 54,58 C 66,60 72,68 70,76 C 68,82 74,83 78,76 L 80,69 L 77,67 L 86,60 L 85,71 L 82,70 C 79,84 68,90 61,83 C 58,77 61,69 54,67 L 55,89 L 45,89 L 50,83 L 48,70 L 40,69 Q 34,75 30,82 L 22,82 L 27,75 Q 32,69 37,64 L 35,56 C 35,47 32,42 26,39 L 18,39 L 24,35 L 16,33 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<circle cx="27" cy="31" r="1.4" fill="${strokeHex}"/>
             <path d="M 46,49 L 80,43 M 46,50 L 67,52" fill="none" stroke="${strokeHex}" stroke-width="1.5" stroke-linecap="round"/>`
      }
    `;
  }

  return transform ? `<g transform="${transform}">${paths}</g>` : paths;
}

function markSvg(markId, fillHex, strokeHex, shape, compact, division = "") {
  const sw = compact ? 1.8 : 1.5;
  if (markId === "mullet") {
    const cx = division === "per-bend" ? 74 : 25;
    const cy = division === "per-bend" ? 22 : 21;
    const pts = [];
    for (let i = 0; i < 12; i += 1) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? 9.2 : 4.1;
      pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(" ")}" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  if (markId === "crescent") {
    return `<path d="M 41,19 A 10,10 0 1,0 59,19 A 8,8 0 1,1 41,19 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  if (markId === "bordure") {
    return `
      <path d="${shieldPath(shape)}" fill="none" stroke="${fillHex}" stroke-width="${compact ? 14 : 12}"/>
      <path d="${shieldPath(shape)}" fill="none" stroke="${strokeHex}" stroke-width="${compact ? 2.2 : 1.6}" transform="translate(50 60) scale(0.88) translate(-50 -60)"/>
    `;
  }
  if (markId === "chief-band") {
    return `<rect x="0" y="0" width="100" height="23" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}"/>`;
  }
  if (markId === "bezants") {
    return `
      <circle cx="29" cy="18" r="5.5" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}"/>
      <circle cx="50" cy="18" r="5.5" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}"/>
      <circle cx="71" cy="18" r="5.5" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}"/>
    `;
  }
  if (markId === "label-3") {
    return `<path d="M 16,13 H 84 V 18 H 75 L 77,26 H 68 L 70,18 H 54 L 56,26 H 44 L 46,18 H 30 L 32,26 H 23 L 25,18 H 16 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }
  return "";
}

export function renderShieldSvg(
  heraldry,
  { width = 96, height = 114, compact = false, muted = false, unopened = false, className = "" } = {}
) {
  clipSeq += 1;
  const clipId = `etx-sh-${clipSeq}`;
  const shape = heraldry?.shape ?? "iberian";
  const outlinePath = shieldPath(shape);
  const cls = ["heraldic-svg", className].filter(Boolean).join(" ");

  if (unopened || !isValidHeraldry(heraldry)) {
    return `<svg class="${cls}" width="${width}" height="${height}" viewBox="0 0 100 120" aria-hidden="true"><path d="${outlinePath}" fill="#ebe6d8" stroke="#6f7a72" stroke-width="4" stroke-dasharray="7 5"/><path d="M 50,42 V 74 M 34,58 H 66" stroke="#859088" stroke-width="4" stroke-linecap="round" opacity="0.55"/></svg>`;
  }

  const colorHex = TINCTURES[heraldry.color].hex;
  const metalHex = TINCTURES[heraldry.metal].hex;
  const secondaryColorHex = heraldry.secondaryColor
    ? TINCTURES[heraldry.secondaryColor].hex
    : colorHex;
  const borderWidth = compact ? 5.2 : 3.6;

  let fieldLayer = "";
  let chargeLayer = "";
  let extraDefs = "";

  if (heraldry.division === "quarterly") {
    fieldLayer = `
      <rect x="0" y="0" width="50" height="58" fill="${colorHex}"/>
      <rect x="50" y="0" width="50" height="58" fill="${secondaryColorHex}"/>
      <rect x="0" y="58" width="50" height="62" fill="${secondaryColorHex}"/>
      <rect x="50" y="58" width="50" height="62" fill="${colorHex}"/>
      <line x1="50" y1="0" x2="50" y2="120" stroke="${INK_HEX}" stroke-width="${compact ? 2.2 : 1.6}"/>
      <line x1="0" y1="58" x2="100" y2="58" stroke="${INK_HEX}" stroke-width="${compact ? 2.2 : 1.6}"/>
    `;
    const c1 = heraldry.charge;
    const c2 = heraldry.secondaryCharge ?? heraldry.charge;
    chargeLayer = `
      ${chargeSvg(c1, metalHex, INK_HEX, compact, "translate(8, 7) scale(0.42)")}
      ${chargeSvg(c2, metalHex, INK_HEX, compact, "translate(50, 7) scale(0.42)")}
      ${chargeSvg(c2, metalHex, INK_HEX, compact, "translate(10, 56) scale(0.40)")}
      ${chargeSvg(c1, metalHex, INK_HEX, compact, "translate(49, 56) scale(0.40)")}
    `;
  } else if (heraldry.division === "per-pale") {
    fieldLayer = `
      <rect x="0" y="0" width="50" height="120" fill="${colorHex}"/>
      <rect x="50" y="0" width="50" height="120" fill="${metalHex}"/>
      <line x1="50" y1="0" x2="50" y2="120" stroke="${INK_HEX}" stroke-width="1.4"/>
    `;
    const leftId = `${clipId}-pl`;
    const rightId = `${clipId}-pr`;
    extraDefs += `<clipPath id="${leftId}"><rect x="0" y="0" width="50" height="120"/></clipPath><clipPath id="${rightId}"><rect x="50" y="0" width="50" height="120"/></clipPath>`;
    chargeLayer = `<g clip-path="url(#${leftId})">${chargeSvg(heraldry.charge, metalHex, INK_HEX, compact)}</g><g clip-path="url(#${rightId})">${chargeSvg(heraldry.charge, colorHex, INK_HEX, compact)}</g>`;
  } else if (heraldry.division === "per-bend") {
    fieldLayer = `
      <rect x="0" y="0" width="100" height="120" fill="${metalHex}"/>
      <polygon points="0,0 100,0 100,115" fill="${colorHex}"/>
      <line x1="0" y1="0" x2="100" y2="115" stroke="${INK_HEX}" stroke-width="1.4"/>
    `;
    const botId = `${clipId}-bb`;
    const topId = `${clipId}-bt`;
    extraDefs += `<clipPath id="${botId}"><polygon points="0,0 100,115 100,120 0,120"/></clipPath><clipPath id="${topId}"><polygon points="0,0 100,0 100,115"/></clipPath>`;
    chargeLayer = `<g clip-path="url(#${botId})">${chargeSvg(heraldry.charge, colorHex, INK_HEX, compact)}</g><g clip-path="url(#${topId})">${chargeSvg(heraldry.charge, metalHex, INK_HEX, compact)}</g>`;
  } else if (heraldry.division === "chevron") {
    fieldLayer = `<rect x="0" y="0" width="100" height="120" fill="${colorHex}"/><polygon points="0,92 50,66 100,92 100,108 50,82 0,108" fill="${metalHex}" stroke="${INK_HEX}" stroke-width="1.5"/>`;
    chargeLayer = chargeSvg(heraldry.charge, metalHex, INK_HEX, compact, "translate(17, -2) scale(0.66)");
  } else if (heraldry.division === "fess") {
    fieldLayer = `<rect x="0" y="0" width="100" height="120" fill="${colorHex}"/><rect x="0" y="29" width="100" height="60" fill="${metalHex}" stroke="${INK_HEX}" stroke-width="1.5"/>`;
    chargeLayer = chargeSvg(heraldry.charge, colorHex, INK_HEX, compact, "translate(16, 17) scale(0.68)");
  }

  const markLayer = markSvg(
    heraldry.mark,
    metalHex,
    INK_HEX,
    shape,
    compact,
    heraldry.division
  );
  const filterStyle = muted ? ' style="filter: saturate(0.32) opacity(0.76);"' : "";

  return `<svg class="${cls}" width="${width}" height="${height}" viewBox="0 0 100 120"${filterStyle} aria-hidden="true"><defs><clipPath id="${clipId}"><path d="${outlinePath}"/></clipPath>${extraDefs}</defs><g clip-path="url(#${clipId})">${fieldLayer}${chargeLayer}${markLayer}${compact ? "" : `<path d="${outlinePath}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>`}</g><path d="${outlinePath}" fill="none" stroke="${INK_HEX}" stroke-width="${borderWidth}" stroke-linejoin="round"/></svg>`;
}
