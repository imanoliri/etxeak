import { INK_HEX, TINCTURES, isValidHeraldry, upgradeLegacyHeraldry } from "./heraldry.js";

let clipSeq = 0;

export function resetShieldClipCounter() {
  clipSeq = 0;
}

function shieldPath(shape) {
  switch (shape) {
    case "pointed":
      return "M 10,6 L 90,6 L 90,55 C 90,84 68,106 50,117 C 32,106 10,84 10,55 Z";
    case "french":
      return "M 9,6 L 91,6 L 91,82 C 91,98 76,105 60,108 L 50,116 L 40,108 C 24,105 9,98 9,82 Z";
    case "iberian":
    default:
      return "M 9,6 L 91,6 L 91,66 C 91,95 73,114 50,114 C 27,114 9,95 9,66 Z";
  }
}

export function chargeSvg(chargeId, fillHex, strokeHex, compact = false, transform = "", alt = {}) {
  const sw = compact ? 2.4 : 1.7;
  const wrap = (inner) => (transform ? `<g transform="${transform}">${inner}</g>` : inner);
  const treeFill = alt.tree || fillHex;
  const beastFill = alt.beast || fillHex;
  let paths = "";

  if (chargeId === "oak") {
    paths = `
      <path d="M 45,58 L 44,77 L 30,92 L 39,89 L 47,82 L 50,95 L 53,82 L 61,89 L 70,92 L 56,77 L 55,58 Z" fill="${alt.trunk || "#6c4829"}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M 50,18 C 58,18 62,23 62,28 C 70,25 77,31 74,38 C 82,41 83,50 76,55 C 79,62 71,67 63,64 C 59,68 54,67 50,64 C 46,67 41,68 37,64 C 29,67 21,62 24,55 C 17,50 18,41 26,38 C 23,31 30,25 38,28 C 38,23 42,18 50,18 Z" fill="${treeFill}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<path d="M 50,58 V 34 M 50,49 L 37,39 M 50,47 L 63,38" fill="none" stroke="${strokeHex}" stroke-width="1.6" stroke-linecap="round"/>`
      }
    `;
  } else if (chargeId === "wolf") {
    paths = `
      <path d="M 15,47 L 26,41 L 31,31 L 34,38 L 39,32 L 40,40 Q 50,43 63,43 Q 72,43 76,49 C 82,44 86,36 86,28 C 90,35 86,46 79,53 L 76,58 L 80,76 L 74,85 L 69,85 L 72,74 L 67,66 L 63,74 L 65,84 L 59,84 L 57,70 L 55,64 Q 48,62 43,64 L 44,75 L 41,85 L 36,85 L 38,74 L 35,64 Q 29,66 23,66 L 19,62 L 26,60 Q 31,58 33,53 L 24,51 L 17,51 L 22,48 Z" fill="${beastFill}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<circle cx="27" cy="43" r="1.4" fill="#ffffff"/><path d="M 19,51 L 24,53" stroke="${TINCTURES.gules.hex}" stroke-width="1.7" stroke-linecap="round"/>`
      }
    `;
  } else if (chargeId === "oak-wolf") {
    return wrap(
      chargeSvg("oak", treeFill, strokeHex, compact, "translate(4,-2) scale(0.92)", alt) +
        chargeSvg("wolf", beastFill, strokeHex, true, "translate(10,36) scale(0.76)", alt)
    );
  } else if (chargeId === "oak-bear") {
    return wrap(
      chargeSvg("oak", treeFill, strokeHex, compact, "translate(6,-2) scale(0.92)", alt) +
        `<path d="M 27,89 L 33,71 L 31,58 Q 34,47 43,45 L 46,39 L 51,42 L 56,46 Q 58,53 52,58 L 54,67 L 60,64 L 61,69 L 52,74 L 48,89 L 42,89 L 43,78 L 36,78 L 33,89 Z" fill="${beastFill}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`
    );
  } else if (chargeId === "boar") {
    paths = `
      <path d="M 16,60 L 25,51 L 32,45 Q 44,39 62,41 Q 75,43 80,53 L 84,50 L 82,57 Q 80,66 74,71 L 75,83 L 69,83 L 68,72 L 60,72 L 61,83 L 55,83 L 54,71 Q 44,72 37,71 L 35,83 L 29,83 L 31,70 L 24,69 L 17,65 Z" fill="${beastFill}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<path d="M 22,63 Q 17,60 19,55" fill="none" stroke="#f4efe3" stroke-width="1.9" stroke-linecap="round"/><circle cx="27" cy="54" r="1.4" fill="#ffffff"/>`
      }
    `;
  } else if (chargeId === "cauldron") {
    paths = `
      <path d="M 28,46 C 24,33 34,23 50,23 C 66,23 76,33 72,46" fill="none" stroke="${strokeHex}" stroke-width="${compact ? 3 : 2.5}"/>
      <path d="M 25,46 H 75 L 72,53 C 77,64 70,79 50,79 C 30,79 23,64 28,53 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M 35,76 L 31,87 M 50,79 V 88 M 65,76 L 69,87" stroke="${strokeHex}" stroke-width="${compact ? 3 : 2.5}" stroke-linecap="round"/>
    `;
  } else if (chargeId === "tower") {
    paths = `
      <path d="M 31,26 H 39 V 33 H 46 V 26 H 54 V 33 H 61 V 26 H 69 V 39 L 65,43 V 83 H 35 V 43 L 31,39 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M 45,83 V 67 A 5,5 0 0,1 55,67 V 83 Z" fill="${TINCTURES.azure.hex}" stroke="${strokeHex}" stroke-width="${compact ? 1.8 : 1.3}"/>
      ${
        compact
          ? ""
          : `<rect x="40" y="47" width="6" height="9" fill="${TINCTURES.azure.hex}" stroke="${strokeHex}" stroke-width="1.2"/><rect x="54" y="47" width="6" height="9" fill="${TINCTURES.azure.hex}" stroke="${strokeHex}" stroke-width="1.2"/>`
      }
    `;
  } else if (chargeId === "bridge") {
    return wrap(
      chargeSvg("oak", treeFill, strokeHex, true, "translate(10,-8) scale(0.80)", alt) +
        `<path d="M 16,74 H 84 V 89 H 68 A 18,14 0 0,0 32,89 H 16 Z" fill="${TINCTURES.or.hex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`
    );
  } else if (chargeId === "lion") {
    paths = `
      <path d="M 35,21 L 42,17 L 45,22 L 50,19 L 49,26 L 56,28 L 51,34 L 56,40 L 50,45 L 52,58 L 58,62 C 69,57 75,47 72,36 C 70,29 75,23 81,21 C 85,24 83,31 78,34 C 80,45 73,59 61,66 L 63,83 L 59,93 L 51,93 L 56,83 L 52,74 L 46,67 L 36,71 L 30,78 L 24,76 L 31,66 L 41,59 L 37,51 Q 29,52 22,54 L 18,50 L 23,46 Q 30,45 35,44 L 33,40 Q 26,38 20,36 L 18,30 L 25,32 Q 31,34 36,37 L 34,34 L 27,33 L 31,29 L 26,28 L 27,24 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<circle cx="34" cy="25" r="1.4" fill="${strokeHex}"/>`
      }
    `;
  } else if (chargeId === "ship") {
    paths = `
      <path d="M 50,20 V 66 M 50,24 C 66,30 68,48 50,55 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      <path d="M 24,62 H 76 L 68,78 H 32 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
    `;
  } else if (chargeId === "panela") {
    paths = `<path d="M 50,28 C 36,28 28,39 32,52 C 36,63 50,74 50,74 C 50,74 64,63 68,52 C 72,39 64,28 50,28 Z M 50,28 V 20" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else if (chargeId === "panelas5") {
    return wrap(
      [[30, 32], [70, 32], [50, 55], [30, 78], [70, 78]]
        .map(([x, y]) => chargeSvg("panela", fillHex, strokeHex, true, `translate(${x - 19},${y - 19}) scale(0.38)`))
        .join("")
    );
  } else if (chargeId === "scallop") {
    paths = `
      <path d="M 50,26 C 66,26 76,38 74,55 L 62,67 L 66,74 H 34 L 38,67 L 26,55 C 24,38 34,26 50,26 Z" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>
      ${
        compact
          ? ""
          : `<path d="M 50,67 V 31 M 44,67 L 34,37 M 56,67 L 66,37" stroke="${strokeHex}" stroke-width="1.2" stroke-linecap="round"/>`
      }
    `;
  } else if (chargeId === "scallops5") {
    return wrap(
      [[31, 31], [69, 31], [50, 55], [31, 79], [69, 79]]
        .map(([x, y]) => chargeSvg("scallop", fillHex, strokeHex, true, `translate(${x - 20},${y - 20}) scale(0.40)`))
        .join("")
    );
  } else if (chargeId === "star") {
    const pts = [];
    for (let i = 0; i < 12; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? 18 : 7.5;
      pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
    }
    paths = `<polygon points="${pts.join(" ")}" fill="${fillHex}" stroke="${strokeHex}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  } else if (chargeId === "stars5") {
    return wrap(
      [[31, 32], [69, 32], [50, 56], [31, 80], [69, 80]]
        .map(([x, y]) => chargeSvg("star", fillHex, strokeHex, true, `translate(${x - 20},${y - 20}) scale(0.40)`))
        .join("")
    );
  }

  return wrap(paths);
}

function renderMotifContent(motif, x0, y0, w, h, compact) {
  const groundHex = motif.groundKind === "metal" ? TINCTURES[motif.metal].hex : TINCTURES[motif.color].hex;
  const fgHex = motif.groundKind === "metal" ? TINCTURES[motif.color].hex : TINCTURES[motif.metal].hex;
  let bg = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${groundHex}"/>`;
  let fg = "";

  if (motif.pattern === "pales") {
    const pw = w * 0.12;
    bg += `<rect x="${x0 + w * 0.2}" y="${y0}" width="${pw}" height="${h}" fill="${fgHex}"/><rect x="${x0 + w * 0.44}" y="${y0}" width="${pw}" height="${h}" fill="${fgHex}"/><rect x="${x0 + w * 0.68}" y="${y0}" width="${pw}" height="${h}" fill="${fgHex}"/>`;
  } else if (motif.pattern === "bends") {
    bg += `<polygon points="${x0},${y0 + h * 0.1} ${x0 + w * 0.18},${y0} ${x0 + w},${y0 + h * 0.82} ${x0 + w * 0.82},${y0 + h}" fill="${fgHex}"/><polygon points="${x0},${y0 + h * 0.45} ${x0 + w * 0.16},${y0 + h * 0.32} ${x0 + w * 0.68},${y0 + h} ${x0 + w * 0.48},${y0 + h}" fill="${fgHex}"/><polygon points="${x0 + w * 0.35},${y0} ${x0 + w * 0.55},${y0} ${x0 + w},${y0 + h * 0.45} ${x0 + w},${y0 + h * 0.62}" fill="${fgHex}"/>`;
  } else if (motif.pattern === "chequy") {
    const c1 = TINCTURES[motif.metal].hex;
    const c2 = TINCTURES[motif.color].hex;
    bg = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${c1}"/>`;
    const cols = 4;
    const rows = 5;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if ((r + c) % 2 === 1) {
          bg += `<rect x="${x0 + c * cw}" y="${y0 + r * ch}" width="${cw}" height="${ch}" fill="${c2}"/>`;
        }
      }
    }
  } else if (motif.pattern === "waves") {
    const wy = y0 + h * 0.68;
    bg += `<rect x="${x0}" y="${wy}" width="${w}" height="${h * 0.32}" fill="${TINCTURES.azure.hex}"/><path d="M ${x0},${wy + h * 0.11} Q ${x0 + w * 0.25},${wy + h * 0.05} ${x0 + w * 0.5},${wy + h * 0.11} T ${x0 + w},${wy + h * 0.11} V ${wy + h * 0.2} H ${x0} Z" fill="${TINCTURES.argent.hex}"/>`;
  }

  if (motif.charge && motif.charge !== "none") {
    const sx = w / 100;
    const sy = h / 120;
    const s = Math.min(sx, sy);
    const tx = x0 + (w - 100 * s) / 2;
    const ty = y0 + (h - 120 * s) / 2 - (motif.pattern === "waves" ? h * 0.08 : 0);
    const alt = {
      tree: motif.groundKind === "metal" ? TINCTURES.vert.hex : TINCTURES[motif.metal].hex,
      beast: motif.groundKind === "metal" ? TINCTURES.sable.hex : TINCTURES[motif.metal].hex
    };
    fg = chargeSvg(
      motif.charge,
      fgHex,
      INK_HEX,
      compact || s < 0.65,
      `translate(${tx.toFixed(1)},${ty.toFixed(1)}) scale(${s.toFixed(3)})`,
      alt
    );
  }

  return bg + fg;
}

function drawBordure(arms, compact) {
  if (!arms.bordure || arms.bordure === "none") return "";
  const path = shieldPath(arms.shape);
  const bFill = TINCTURES[arms.bordureColor || arms.color].hex;
  const itemFill = TINCTURES[arms.bordureItem || arms.metal].hex;
  let out = `<path d="${path}" fill="none" stroke="${bFill}" stroke-width="${compact ? 22 : 20}"/><path d="${path}" fill="none" stroke="${INK_HEX}" stroke-width="${compact ? 2 : 1.5}" transform="translate(50 60) scale(0.82) translate(-50 -60)"/>`;
  if (compact) return out;

  const pts = [
    [22, 12],
    [50, 12],
    [78, 12],
    [14, 42],
    [86, 42],
    [15, 73],
    [85, 73],
    [50, 107]
  ];
  if (arms.bordure === "bordure-saltires") {
    out += pts
      .map(
        ([x, y]) =>
          `<path d="M ${x - 4},${y - 4} L ${x + 4},${y + 4} M ${x + 4},${y - 4} L ${x - 4},${y + 4}" stroke="${itemFill}" stroke-width="2.6" stroke-linecap="round"/>`
      )
      .join("");
  } else if (arms.bordure === "bordure-panelas") {
    out += pts
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="${itemFill}" stroke="${INK_HEX}" stroke-width="1"/>`)
      .join("");
  } else if (arms.bordure === "bordure-veneras") {
    out += pts
      .map(
        ([x, y]) =>
          `<path d="M ${x},${y - 4} C ${x + 4},${y - 4} ${x + 5},${y + 1} ${x},${y + 4} C ${x - 5},${y + 1} ${x - 4},${y - 4} ${x},${y - 4} Z" fill="${itemFill}" stroke="${INK_HEX}" stroke-width="0.9"/>`
      )
      .join("");
  } else if (arms.bordure === "bordure-chains") {
    out += `<path d="${path}" fill="none" stroke="${itemFill}" stroke-width="3.2" stroke-dasharray="6 4" transform="translate(50 60) scale(0.91) translate(-50 -60)"/>`;
  }
  return out;
}

export function renderShieldSvg(
  heraldry,
  { width = 96, height = 114, compact = false, muted = false, unopened = false, className = "" } = {}
) {
  clipSeq += 1;
  const clipId = `etx-sh-${clipSeq}`;
  const arms = isValidHeraldry(heraldry) ? heraldry : upgradeLegacyHeraldry(heraldry);
  const shape = arms?.shape ?? heraldry?.shape ?? "iberian";
  const outlinePath = shieldPath(shape);
  const cls = ["heraldic-svg", className].filter(Boolean).join(" ");

  if (unopened || !arms) {
    return `<svg class="${cls}" width="${width}" height="${height}" viewBox="0 0 100 120" aria-hidden="true"><path d="${outlinePath}" fill="#ebe6d8" stroke="#6f7a72" stroke-width="4" stroke-dasharray="7 5"/><path d="M 50,42 V 74 M 34,58 H 66" stroke="#859088" stroke-width="4" stroke-linecap="round" opacity="0.55"/></svg>`;
  }

  const borderWidth = compact ? 5.2 : 3.6;
  const hasBordure = arms.bordure && arms.bordure !== "none";
  const insetTransform = hasBordure ? "translate(10,12) scale(0.80)" : "";
  const pMotif = arms.primaryMotif ?? {
    groundKind: arms.groundKind,
    color: arms.color,
    metal: arms.metal,
    pattern: ["plain", "pales", "bends", "chequy", "waves"].includes(arms.division) ? arms.division : "plain",
    charge: arms.charge
  };

  let extraDefs = "";
  let content = "";

  if (arms.division === "quarterly" && arms.secondary) {
    extraDefs += `<clipPath id="${clipId}-q1"><rect x="0" y="0" width="50" height="58"/></clipPath><clipPath id="${clipId}-q2"><rect x="50" y="0" width="50" height="58"/></clipPath><clipPath id="${clipId}-q3"><rect x="0" y="58" width="50" height="62"/></clipPath><clipPath id="${clipId}-q4"><rect x="50" y="58" width="50" height="62"/></clipPath>`;
    content = `
      <g clip-path="url(#${clipId}-q1)">${renderMotifContent(pMotif, 0, 0, 50, 58, true)}</g>
      <g clip-path="url(#${clipId}-q2)">${renderMotifContent(arms.secondary, 50, 0, 50, 58, true)}</g>
      <g clip-path="url(#${clipId}-q3)">${renderMotifContent(arms.secondary, 0, 58, 50, 62, true)}</g>
      <g clip-path="url(#${clipId}-q4)">${renderMotifContent(pMotif, 50, 58, 50, 62, true)}</g>
      <line x1="50" y1="0" x2="50" y2="120" stroke="${INK_HEX}" stroke-width="${compact ? 2.2 : 1.5}"/>
      <line x1="0" y1="58" x2="100" y2="58" stroke="${INK_HEX}" stroke-width="${compact ? 2.2 : 1.5}"/>
    `;
  } else if (arms.division === "partido" && arms.secondary) {
    extraDefs += `<clipPath id="${clipId}-l"><rect x="0" y="0" width="50" height="120"/></clipPath><clipPath id="${clipId}-r"><rect x="50" y="0" width="50" height="120"/></clipPath>`;
    content = `
      <g clip-path="url(#${clipId}-l)">${renderMotifContent(pMotif, 0, 0, 50, 120, true)}</g>
      <g clip-path="url(#${clipId}-r)">${renderMotifContent(arms.secondary, 50, 0, 50, 120, true)}</g>
      <line x1="50" y1="0" x2="50" y2="120" stroke="${INK_HEX}" stroke-width="${compact ? 2.2 : 1.5}"/>
    `;
  } else {
    content = renderMotifContent(
      {
        groundKind: arms.groundKind,
        color: arms.color,
        metal: arms.metal,
        pattern: arms.division,
        charge: arms.charge
      },
      0,
      0,
      100,
      120,
      compact
    );
  }

  const innerContent = insetTransform ? `<g transform="${insetTransform}">${content}</g>` : content;
  const bordureLayer = drawBordure(arms, compact);
  const filterStyle = muted ? ' style="filter: saturate(0.32) opacity(0.76);"' : "";

  return `<svg class="${cls}" width="${width}" height="${height}" viewBox="0 0 100 120"${filterStyle} aria-hidden="true"><defs><clipPath id="${clipId}"><path d="${outlinePath}"/></clipPath>${extraDefs}</defs><g clip-path="url(#${clipId})">${innerContent}${bordureLayer}${compact ? "" : `<path d="${outlinePath}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.5"/>`}</g><path d="${outlinePath}" fill="none" stroke="${INK_HEX}" stroke-width="${borderWidth}" stroke-linejoin="round"/></svg>`;
}
