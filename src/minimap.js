import { CAMPAIGN_BOUNDS } from "./geography.js";
import { isEtxeInheritable } from "./households.js";

const ETXE_WORK_RADIUS_KM = 1.5;

const GIPUZKOA_COAST_COORDS = [
  [43.48, -2.42],
  [43.315, -2.42],
  [43.308, -2.383],
  [43.303, -2.295],
  [43.305, -2.204],
  [43.285, -2.13],
  [43.321, -1.99],
  [43.332, -1.922],
  [43.376, -1.792],
  [43.388, -1.65],
  [43.48, -1.65]
];

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function computeMinimapBounds(state, options = {}) {
  if (options.scope === "realm") {
    return { ...CAMPAIGN_BOUNDS };
  }

  const pts = [];
  for (const res of state?.residences ?? []) {
    if (Array.isArray(res?.coords) && res.coords.length >= 2) {
      pts.push(res.coords);
    }
  }
  if (Array.isArray(options.focusCoords) && options.focusCoords.length >= 2) {
    pts.push(options.focusCoords);
  }
  if (Array.isArray(options.partnerCoords) && options.partnerCoords.length >= 2) {
    pts.push(options.partnerCoords);
  }
  if (Array.isArray(options.placementHoverCoords) && options.placementHoverCoords.length >= 2) {
    pts.push(options.placementHoverCoords);
  }

  if (pts.length === 0) {
    return { ...CAMPAIGN_BOUNDS };
  }

  let south = pts[0][0];
  let north = pts[0][0];
  let west = pts[0][1];
  let east = pts[0][1];
  for (const [lat, lng] of pts) {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lng);
    east = Math.max(east, lng);
  }

  const minLatSpan = 0.09;
  const minLngSpan = 0.13;
  const padLat = Math.max(0.025, (north - south) * 0.25);
  const padLng = Math.max(0.035, (east - west) * 0.25);
  south -= padLat;
  north += padLat;
  west -= padLng;
  east += padLng;

  if (north - south < minLatSpan) {
    const midLat = (north + south) / 2;
    south = midLat - minLatSpan / 2;
    north = midLat + minLatSpan / 2;
  }
  if (east - west < minLngSpan) {
    const midLng = (east + west) / 2;
    west = midLng - minLngSpan / 2;
    east = midLng + minLngSpan / 2;
  }

  south = clamp(south, CAMPAIGN_BOUNDS.south, CAMPAIGN_BOUNDS.north - 0.02);
  north = clamp(north, south + 0.02, CAMPAIGN_BOUNDS.north);
  west = clamp(west, CAMPAIGN_BOUNDS.west, CAMPAIGN_BOUNDS.east - 0.02);
  east = clamp(east, west + 0.02, CAMPAIGN_BOUNDS.east);
  return { south, west, north, east };
}

export function projectCoordsToMinimap(coords, bounds, width = 180, height = 120) {
  const [lat, lng] = coords ?? [CAMPAIGN_BOUNDS.south, CAMPAIGN_BOUNDS.west];
  const lngSpan = Math.max(1e-6, bounds.east - bounds.west);
  const latSpan = Math.max(1e-6, bounds.north - bounds.south);
  const nx = clamp((lng - bounds.west) / lngSpan, 0, 1);
  const ny = clamp((bounds.north - lat) / latSpan, 0, 1);
  return {
    x: Number((nx * width).toFixed(2)),
    y: Number((ny * height).toFixed(2))
  };
}

export function unprojectMinimapPoint(x, y, bounds, width = 180, height = 120) {
  const nx = clamp(x / Math.max(1, width), 0, 1);
  const ny = clamp(y / Math.max(1, height), 0, 1);
  const lng = bounds.west + nx * (bounds.east - bounds.west);
  const lat = bounds.north - ny * (bounds.north - bounds.south);
  return [Number(lat.toFixed(6)), Number(lng.toFixed(6))];
}

function buildWaterPolygon(bounds, width, height) {
  const pts = GIPUZKOA_COAST_COORDS.map((c) => {
    const p = projectCoordsToMinimap(c, bounds, width, height);
    return `${p.x},${p.y}`;
  }).join(" ");
  return `<polygon class="minimap-sea" points="${pts}" />`;
}

export function renderMinimapSvg(state, options = {}) {
  const width = Math.max(120, Math.round(options.width ?? 180));
  const height = Math.max(80, Math.round(options.height ?? 112));
  const focusResidence = options.focusResidenceId
    ? (state?.residences ?? []).find((entry) => entry.id === options.focusResidenceId)
    : null;
  const focusCoords = options.focusCoords ?? focusResidence?.coords ?? null;
  const selectedPartner = options.selectedPartnerId
    ? (options.partnerScenarios ?? []).find((entry) => entry.id === options.selectedPartnerId)
    : null;
  const partnerCoords = selectedPartner?.center ?? null;

  const bounds =
    options.bounds ??
    computeMinimapBounds(state, {
      scope: options.scope ?? "family",
      focusCoords,
      partnerCoords,
      placementHoverCoords: options.placementHoverCoords
    });

  const waterHtml = buildWaterPolygon(bounds, width, height);
  const roadHtml = (state?.roads ?? [])
    .map((road) => {
      const fromCoords = road?.from ?? road?.fromCoords;
      const toCoords = road?.to ?? road?.toCoords;
      if (!Array.isArray(fromCoords) || !Array.isArray(toCoords)) return "";
      const a = projectCoordsToMinimap(fromCoords, bounds, width, height);
      const b = projectCoordsToMinimap(toCoords, bounds, width, height);
      return `<line class="minimap-road" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" />`;
    })
    .join("");

  const showBuildRadii = Boolean(options.showBuildRadii || options.placementMode === "etxe");
  const buildRadiiHtml = showBuildRadii
    ? (state?.residences ?? [])
        .filter((res) => res?.opened !== false && Array.isArray(res.coords))
        .map((res) => {
          const p = projectCoordsToMinimap(res.coords, bounds, width, height);
          const dLat = ETXE_WORK_RADIUS_KM / 111.32;
          const dLng =
            ETXE_WORK_RADIUS_KM / (111.32 * Math.max(0.2, Math.cos((res.coords[0] * Math.PI) / 180)));
          const rx = ((dLng / Math.max(1e-6, bounds.east - bounds.west)) * width).toFixed(2);
          const ry = ((dLat / Math.max(1e-6, bounds.north - bounds.south)) * height).toFixed(2);
          return `<ellipse class="minimap-build-ring" data-minimap-build-ring="true" cx="${p.x}" cy="${p.y}" rx="${rx}" ry="${ry}" />`;
        })
        .join("")
    : "";

  const partnerHtml = (options.partnerScenarios ?? [])
    .filter((partner) => partner && partner.id !== state?.scenarioId && Array.isArray(partner.center))
    .map((partner) => {
      const p = projectCoordsToMinimap(partner.center, bounds, width, height);
      const isSelected = partner.id === options.selectedPartnerId;
      return `<circle class="minimap-partner${isSelected ? " is-selected" : ""}" cx="${p.x}" cy="${p.y}" r="${isSelected ? 4.4 : 2.8}" />`;
    })
    .join("");

  const residencesHtml = (state?.residences ?? [])
    .filter((res) => Array.isArray(res?.coords))
    .map((res) => {
      const p = projectCoordsToMinimap(res.coords, bounds, width, height);
      const opened = res.opened !== false;
      const inheritable = isEtxeInheritable(state, res);
      const cls = `minimap-etxe ${opened ? "is-opened" : "is-unopened"}${inheritable ? " is-alert" : ""}`;
      return `<circle class="${cls}" cx="${p.x}" cy="${p.y}" r="${opened ? 4.0 : 3.6}" />`;
    })
    .join("");

  let focusHtml = "";
  if (Array.isArray(focusCoords)) {
    const fp = projectCoordsToMinimap(focusCoords, bounds, width, height);
    const label = escapeXml(options.focusLabel ?? focusResidence?.name ?? "");
    const labelX = clamp(fp.x, 26, width - 26);
    const labelY = fp.y > 22 ? fp.y - 11 : fp.y + 18;
    focusHtml = `
      <g class="minimap-focus-group" data-minimap-focus="true">
        <line class="minimap-crosshair" x1="${fp.x}" y1="0" x2="${fp.x}" y2="${height}" />
        <line class="minimap-crosshair" x1="0" y1="${fp.y}" x2="${width}" y2="${fp.y}" />
        <circle class="minimap-focus-halo" cx="${fp.x}" cy="${fp.y}" r="9.5" />
        <circle class="minimap-focus-dot" cx="${fp.x}" cy="${fp.y}" r="4.5" />
        ${label ? `<text class="minimap-focus-label" x="${labelX}" y="${labelY}" text-anchor="middle">${label}</text>` : ""}
      </g>
    `;
  }

  let candidateHtml = "";
  if (Array.isArray(options.placementHoverCoords)) {
    const cp = projectCoordsToMinimap(options.placementHoverCoords, bounds, width, height);
    candidateHtml = `
      <g class="minimap-candidate-group" data-minimap-candidate="true">
        <circle class="minimap-candidate-ring" cx="${cp.x}" cy="${cp.y}" r="6.5" />
        <circle class="minimap-candidate-dot" cx="${cp.x}" cy="${cp.y}" r="3.2" />
      </g>
    `;
  }

  let viewportHtml = "";
  const vb = options.viewportBounds;
  if (vb && Number.isFinite(vb.north) && Number.isFinite(vb.south) && Number.isFinite(vb.west) && Number.isFinite(vb.east)) {
    const nw = projectCoordsToMinimap([vb.north, vb.west], bounds, width, height);
    const se = projectCoordsToMinimap([vb.south, vb.east], bounds, width, height);
    const rw = Math.max(8, se.x - nw.x);
    const rh = Math.max(8, se.y - nw.y);
    viewportHtml = `<rect class="minimap-viewport" x="${nw.x.toFixed(1)}" y="${nw.y.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" />`;
  }

  const label = escapeXml(options.ariaLabel ?? "Etxeak minimap");
  return `<svg class="etxeak-minimap-svg" viewBox="0 0 ${width} ${height}" width="100%" height="${height}" role="img" aria-label="${label}">
    <rect class="minimap-land" x="0" y="0" width="${width}" height="${height}" />
    ${waterHtml}
    ${buildRadiiHtml}
    ${roadHtml}
    ${partnerHtml}
    ${residencesHtml}
    ${viewportHtml}
    ${focusHtml}
    ${candidateHtml}
  </svg>`;
}
