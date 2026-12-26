import { ETXE_WORK_RADIUS_KM, getResidenceCapacity, getResidencePopulation, isSitePaused } from "./simulation.js";
import {
  getHerriSummary,
  getHiriSummary,
  getResidenceManagingCenter,
  getResidenceTier,
  HERRI_RADIUS_KM,
  HIRI_RADIUS_KM
} from "./settlements.js";
import { getScenarioProducedResources, getTradeDistanceKm, getResourceLabel } from "./commerce.js";
import { CAMPAIGN_BOUNDS, evaluateAllMineralDeposits, evaluateAllPortSites, evaluateBuildSite, getGeographyAt } from "./geography.js";
import { computeMarkerScaleForZoom, getMapPeoplePlacements } from "./map-people.js";
import { getEtxeWarningState, isEtxeInheritable } from "./households.js";
import { getBuildAnchors, isResidenceConnectedToCoords } from "./roads.js";
import { FIND_TYPES, evaluateResourceFinds } from "./finds.js";
import { resolvePartnerHeraldry } from "./heraldry.js";
import { renderShieldSvg } from "./heraldry-svg.js";

const PLAYABLE_BOUNDS = window.L.latLngBounds(
  [42.88, -2.42],
  [43.48, -1.65]
);

const markerKinds = {
  field: "field",
  fishery: "fishery",
  forest: "forest",
  pasture: "pasture",
  mine: "mine",
  ironMine: "ironMine",
  smithy: "smithy",
  port: "port",
  monument: "monument",
  herri: "herri",
  hiri: "hiri"
};

const RESOURCE_EMOJI = {
  food: "🌾",
  wood: "🌲",
  stone: "⛰️",
  livestock: "🐑",
  iron: "⚒️",
  tools: "🛠️",
  gold: "💰"
};


function markerSvg(kind) {
  const icons = {
    home: '<path d="M4 11.5 12 5l8 6.5v8H14v-5h-4v5H4z"/>',
    field: '<path d="M12 21V5"/><path d="M12 8c-3 0-5-1.8-5-4 3 0 5 1.8 5 4Z"/><path d="M12 11c3 0 5-1.8 5-4-3 0-5 1.8-5 4Z"/><path d="M12 14c-3 0-5-1.8-5-4 3 0 5 1.8 5 4Z"/><path d="M12 17c3 0 5-1.8 5-4-3 0-5 1.8-5 4Z"/>',
    fishery: '<path d="M3 16c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 6 0"/><path d="M5 10c3-3 7-3 10 0 2-1.5 3.5-1.8 4-1.5-.2 1.5-.8 3-2 4.5-3 2-7 2-10 0l-2-3Z"/>',
    forest: '<path d="M12 3 7 10h3l-5 7h5v4h4v-4h5l-5-7h3z"/>',
    pasture: '<path d="M7 11.5c0-2.5 2-4.5 4.5-4.5H15c2.8 0 5 2.2 5 5v2.5h-2v4h-2v-4H9v4H7v-4H5.5A1.5 1.5 0 0 1 4 13v-1.5h3Z"/><path d="M7 11.5V8.8A2.8 2.8 0 0 0 4.2 6H3"/><circle cx="16.5" cy="10" r=".7"/>',
    mine: '<path d="m7 6 10 10M17 6 7 16"/><path d="M5 5h5M14 5h5"/>',
    ironMine: '<path d="m6 6 12 12M18 6 6 18"/><circle cx="12" cy="12" r="3"/>',
    smithy: '<path d="M4 14h16l-2 5H6z"/><path d="M7 14V9h7l2 5"/><path d="M16 7l3-3"/>',
    port: '<circle cx="12" cy="5.5" r="2"/><path d="M12 7.5v12"/><path d="M8 11h8"/><path d="M5 14a7 7 0 0 0 14 0"/>',
    monument: '<path d="M12 3l3 4H9z"/><path d="M9 7v12h6V7"/><path d="M5 19h14"/><path d="M11 19v-4h2v4"/>',
    herri: '<path d="M3 12 7.5 8 12 12v7H3z"/><path d="M11 11 16 7l5 4v8H11z"/><path d="M6.5 19v-3h2v3M15 19v-4h2v4"/>',
    hiri: '<path d="M3 20V9l4-3 4 3v11H3z"/><path d="M11 20V5l5-2 5 2v15h-10z"/><path d="M15 20v-4h2v4M5.5 20v-3h2v3"/>',
    project: '<path d="M5 18h14M7 18l2-9h6l2 9M10 9V6h4v3"/>',
    scenario: '<path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/>',
    trade: '<path d="M4 7h13"/><path d="m14 4 3 3-3 3"/><path d="M20 17H7"/><path d="m10 14-3 3 3 3"/>',
    marriage: '<circle cx="9.2" cy="12" r="4.5"/><circle cx="14.8" cy="12" r="4.5"/>'
  };

  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[kind] ?? icons.project}</svg>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function divIcon(kind, className = "", badgeText = "", warningBadges = []) {
  const isHome = kind === "home";
  const warningsHtml =
    Array.isArray(warningBadges) && warningBadges.length > 0
      ? `<div class="marker-warnings">${warningBadges
          .map(
            (badge) =>
              `<span class="marker-warning-badge is-${escapeHtml(badge.kind)}${badge.tone ? ` is-${escapeHtml(badge.tone)}` : ""}"><span aria-hidden="true">${escapeHtml(badge.icon ?? "⚠")}</span> ${escapeHtml(badge.label)}</span>`
          )
          .join("")}</div>`
      : "";
  return window.L.divIcon({
    className: "",
    html: `<div class="marker-stack${isHome ? " is-etxe-stack" : ""}"><div class="game-marker ${className}" data-kind="${kind}">${markerSvg(kind)}</div>${badgeText ? `<span class="marker-capacity">${badgeText}</span>` : ""}${warningsHtml}</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19]
  });
}

function heraldicMarkerIcon(
  heraldry,
  { className = "", badgeText = "", warningBadges = [], needsHeir = false, muted = false, unopened = false } = {}
) {
  const shieldHtml = renderShieldSvg(heraldry, {
    width: muted ? 20 : 24,
    height: muted ? 24 : 28,
    compact: true,
    muted,
    unopened
  });
  const warnPip = needsHeir ? '<span class="marker-warn-pip" aria-hidden="true">!</span>' : "";
  const warningsHtml =
    Array.isArray(warningBadges) && warningBadges.length > 0
      ? `<div class="marker-warnings">${warningBadges
          .map(
            (badge) =>
              `<span class="marker-warning-badge is-${escapeHtml(badge.kind)}${badge.tone ? ` is-${escapeHtml(badge.tone)}` : ""}"><span aria-hidden="true">${escapeHtml(badge.icon ?? "⚠")}</span> ${escapeHtml(badge.label)}</span>`
          )
          .join("")}</div>`
      : "";
  const classes = ["is-heraldic-home", className].filter(Boolean).join(" ");
  return window.L.divIcon({
    className: "",
    html: `<div class="marker-stack is-etxe-stack is-heraldic-stack"><div class="game-marker ${classes}" data-kind="heraldic-home">${shieldHtml}${warnPip}</div>${badgeText ? `<span class="marker-capacity">${badgeText}</span>` : ""}${warningsHtml}</div>`,
    iconSize: muted ? [34, 34] : [38, 38],
    iconAnchor: muted ? [17, 17] : [19, 19]
  });
}

export function createMap(onMapClick) {
  const map = window.L.map("map", {
    zoomControl: false,
    boxZoom: false,
    attributionControl: true,
    minZoom: 9,
    maxZoom: 19,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    wheelPxPerZoomLevel: 180,
    wheelDebounceTime: 60,
    maxBounds: PLAYABLE_BOUNDS.pad(0.65),
    maxBoundsViscosity: 0.82
  });

  const topo = window.L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxNativeZoom: 17,
    maxZoom: 19,
    detectRetina: true,
    attribution:
      'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style © <a href="https://opentopomap.org">OpenTopoMap</a>'
  });

  const street = window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxNativeZoom: 19,
    maxZoom: 19,
    detectRetina: true,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });

  topo.addTo(map);

  const roadsPane = map.createPane("roadsPane");
  roadsPane.style.zIndex = "460";

  const otherFamiliesLayer = window.L.layerGroup().addTo(map);
  const gameLayer = window.L.layerGroup().addTo(map);
  const depositsLayer = window.L.layerGroup().addTo(map);
  const portsLayer = window.L.layerGroup().addTo(map);
  const findsLayer = window.L.layerGroup().addTo(map);
  const previewLayer = window.L.layerGroup().addTo(map);
  const commerceLayer = window.L.layerGroup().addTo(map);
  const placementLayer = window.L.layerGroup().addTo(map);

  window.L.control.layers(
    {
      "Topographic": topo,
      "OpenStreetMap": street
    },
    {
      "Other families": otherFamiliesLayer,
      "Mineral deposits": depositsLayer,
      "Open-sea ports": portsLayer,
      "Resource finds": findsLayer
    },
    { collapsed: true, position: "topright" }
  ).addTo(map);

  window.L.control.zoom({ position: "topright" }).addTo(map);

  window.L.rectangle(PLAYABLE_BOUNDS, {
    color: "#263b31",
    weight: 2,
    opacity: 0.5,
    fillColor: "#f1e5bd",
    fillOpacity: 0.035,
    dashArray: "8 7",
    interactive: false
  }).addTo(map);

  map.fitBounds(PLAYABLE_BOUNDS, {
    paddingTopLeft: [18, 112],
    paddingBottomRight: [18, 70]
  });

  const syncCameraAttrs = () => {
    const c = map.getCenter();
    const z = Number(map.getZoom().toFixed(2));
    const container = map.getContainer();
    container.dataset.zoom = String(z);
    container.dataset.center = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
    container.style.setProperty("--map-marker-scale", String(computeMarkerScaleForZoom(z)));
  };
  map.on("zoom moveend zoomend", syncCameraAttrs);
  syncCameraAttrs();

  map.on("click", (event) =>
    onMapClick?.([event.latlng.lat, event.latlng.lng], {
      shiftKey: Boolean(event.originalEvent?.shiftKey)
    })
  );

  return {
    map,
    otherFamiliesLayer,
    gameLayer,
    depositsLayer,
    portsLayer,
    findsLayer,
    previewLayer,
    commerceLayer,
    placementLayer,
    roadPreviewLine: null,
    isPlacing: false,
    _layerSigs: new Map(),
    _gameRegistry: new Map(),
    _gameHandlers: {}
  };
}

export function buildMapRenderSignature(kind, data = {}) {
  return `${kind}|${JSON.stringify(data)}`;
}

function getGameRegistry(mapContext) {
  if (!mapContext._gameRegistry) mapContext._gameRegistry = new Map();
  return mapContext._gameRegistry;
}

function getLayerSigs(mapContext) {
  if (!mapContext._layerSigs) mapContext._layerSigs = new Map();
  return mapContext._layerSigs;
}

function syncGameRegistry(mapContext, entries) {
  const registry = getGameRegistry(mapContext);
  const seen = new Set();

  for (const entry of entries) {
    seen.add(entry.key);
    const existing = registry.get(entry.key);
    if (existing && existing.sig === entry.sig) {
      continue;
    }
    if (existing) {
      for (const layer of existing.layers) {
        mapContext.gameLayer.removeLayer(layer);
      }
    }
    const created = entry.create();
    const layers = Array.isArray(created) ? created : [created];
    for (const layer of layers) {
      layer.addTo(mapContext.gameLayer);
    }
    registry.set(entry.key, { sig: entry.sig, layers });
  }

  for (const [key, existing] of registry.entries()) {
    if (seen.has(key)) continue;
    for (const layer of existing.layers) {
      mapContext.gameLayer.removeLayer(layer);
    }
    registry.delete(key);
  }
}

export function renderOtherFamilies(mapContext, otherFamilies = []) {
  const sig = buildMapRenderSignature(
    "otherFamilies",
    otherFamilies.map((family) => ({
      id: family.scenarioId ?? family.familyName,
      pop: family.population,
      proj: (family.projects ?? []).length,
      res: (family.residences ?? []).map((r) => [r.id, r.name, r.coords, r.opened]),
      assets: (family.assets ?? []).map((a) => [a.id, a.type, a.name, a.coords])
    }))
  );
  const layerSigs = getLayerSigs(mapContext);
  if (layerSigs.get("otherFamilies") === sig) return;
  layerSigs.set("otherFamilies", sig);

  mapContext.otherFamiliesLayer.clearLayers();
  for (const family of otherFamilies) {
    for (const residence of family.residences ?? []) {
      const marker = window.L.marker(residence.coords, {
        icon: heraldicMarkerIcon(residence.heraldry, {
          className: `is-other-family ${residence.opened ? "" : "unopened"}`.trim(),
          muted: Boolean(residence.opened),
          unopened: !residence.opened
        })
      });
      const activeProjects = (family.projects ?? []).length;
      const projectText = activeProjects > 0 ? ` · ${activeProjects} active project${activeProjects === 1 ? "" : "s"}` : "";
      marker.bindPopup(
        `<strong>${family.familyName}</strong><br><span>${family.placeName}</span><br><span>Other family (read-only)</span><br><span>🏠 ${family.residences.length} · 👥 ${family.population} · ${family.assets.length} assets${projectText}</span>`
      );
      marker.bindTooltip(`${family.familyName} · ${residence.name}`, { direction: "top" });
      marker.addTo(mapContext.otherFamiliesLayer);
    }

    const primaryCoords = family.residences?.[0]?.coords;
    if (primaryCoords) {
      const labelMarker = window.L.marker(primaryCoords, {
        icon: window.L.divIcon({
          className: "map-pill-anchor",
          html: `<div class="other-family-label">${family.familyName}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        }),
        interactive: false,
        keyboard: false
      });
      labelMarker.addTo(mapContext.otherFamiliesLayer);
    }

    for (const asset of family.assets ?? []) {
      const marker = window.L.marker(asset.coords, {
        icon: divIcon(markerKinds[asset.type] ?? "project", "asset is-other-family")
      });
      marker.bindTooltip(`${asset.name} · ${family.familyName}`, { direction: "top" });
      marker.addTo(mapContext.otherFamiliesLayer);
    }
  }
}

export function clearOtherFamilies(mapContext) {
  getLayerSigs(mapContext).delete("otherFamilies");
  mapContext.otherFamiliesLayer.clearLayers();
}

export function renderPortSites(mapContext, state, options = {}) {
  if (!state) {
    getLayerSigs(mapContext).delete("ports");
    mapContext.portsLayer.clearLayers();
    return;
  }

  const interactive = options.interactive ?? !mapContext.isPlacing;
  const evaluations = evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM);
  const sig = buildMapRenderSignature("ports", {
    interactive,
    items: evaluations.map((e) => [e.site.id, e.eligible, e.alreadyBuilt, e.inProgress, e.reason])
  });
  const layerSigs = getLayerSigs(mapContext);
  if (layerSigs.get("ports") === sig) return;
  layerSigs.set("ports", sig);

  mapContext.portsLayer.clearLayers();
  for (const evaluation of evaluations) {
    const { site, eligible, alreadyBuilt, inProgress, reason } = evaluation;
    const statusClass = alreadyBuilt ? "is-built" : eligible ? "is-eligible" : "is-out-of-range";
    const statusLabel = alreadyBuilt
      ? "Port built"
      : inProgress
        ? "Building"
        : eligible
          ? "Port site"
          : "Out of range";
    const circle = window.L.circle(site.center, {
      radius: site.radiusKm * 1000,
      color: alreadyBuilt || eligible ? "#255e7a" : "#6c767c",
      weight: 2,
      opacity: 0.9,
      fillColor: alreadyBuilt || eligible ? "#3c8eb3" : "#7e8a91",
      fillOpacity: alreadyBuilt || eligible ? 0.24 : 0.14,
      dashArray: alreadyBuilt ? undefined : "5 5",
      interactive
    });
    const detailHtml = `<strong>${site.name}</strong><br><span>Predefined open-sea port site</span><br><span>${reason}</span>`;
    if (interactive) {
      circle.bindPopup(detailHtml);
      circle.bindTooltip(`${site.name} · ${statusLabel}<br>${reason}`, { direction: "top" });
    }
    circle.addTo(mapContext.portsLayer);

    const labelIcon = window.L.divIcon({
      className: "map-pill-anchor",
      html: `<div class="port-pill ${statusClass}">⚓ ${site.name}${alreadyBuilt || eligible ? " ✓" : ""}</div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    const labelMarker = window.L.marker(site.center, {
      icon: labelIcon,
      interactive,
      keyboard: interactive
    });
    if (interactive) {
      labelMarker.bindPopup(detailHtml);
      labelMarker.bindTooltip(reason, { direction: "top" });
    }
    labelMarker.addTo(mapContext.portsLayer);
  }
}

export function renderResourceFinds(mapContext, state, options = {}) {
  if (options.onSelectFind) {
    mapContext.onSelectFind = options.onSelectFind;
  }
  if (!state) {
    getLayerSigs(mapContext).delete("finds");
    mapContext.findsLayer.clearLayers();
    return;
  }

  const interactive = options.interactive ?? !mapContext.isPlacing;
  const evaluations = evaluateResourceFinds(state, ETXE_WORK_RADIUS_KM);
  const sig = buildMapRenderSignature("finds", {
    interactive,
    items: evaluations
      .filter((e) => !e.find.collected)
      .map((e) => [e.find.id, e.reachable, e.reason])
  });
  const layerSigs = getLayerSigs(mapContext);
  if (layerSigs.get("finds") === sig) return;
  layerSigs.set("finds", sig);

  mapContext.findsLayer.clearLayers();
  for (const evaluation of evaluations) {
    const { find, reachable, reason } = evaluation;
    if (find.collected) continue;
    const spec = FIND_TYPES[find.type] ?? { icon: "✦", label: find.label };
    const statusClass = reachable ? "is-reachable" : "is-out-of-range";
    const marker = window.L.marker(find.coords, {
      icon: window.L.divIcon({
        className: "map-pill-anchor",
        html: `<div class="find-pill ${statusClass}">${spec.icon} +${find.amount}${reachable ? " ✓" : ""}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      }),
      interactive,
      keyboard: interactive
    });
    if (interactive) {
      marker.bindTooltip(
        `<strong>${find.label}</strong> (+${find.amount} ${find.resource})<br>${reason}`,
        { direction: "top" }
      );
      marker.on("click", (event) => {
        window.L.DomEvent?.stopPropagation?.(event);
        mapContext.onSelectFind?.(find.id);
      });
    }
    marker.addTo(mapContext.findsLayer);
  }
}

export function renderMineralDeposits(mapContext, state, options = {}) {
  if (!state) {
    getLayerSigs(mapContext).delete("deposits");
    mapContext.depositsLayer.clearLayers();
    return;
  }

  const interactive = options.interactive ?? !mapContext.isPlacing;
  const evaluations = evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM);
  const sig = buildMapRenderSignature("deposits", {
    interactive,
    items: evaluations.map((e) => [e.deposit.id, e.eligible, e.reason])
  });
  const layerSigs = getLayerSigs(mapContext);
  if (layerSigs.get("deposits") === sig) return;
  layerSigs.set("deposits", sig);

  mapContext.depositsLayer.clearLayers();
  for (const evaluation of evaluations) {
    const { deposit, eligible, reason } = evaluation;
    const circle = window.L.circle(deposit.center, {
      radius: deposit.radiusKm * 1000,
      color: eligible ? "#2f7441" : "#6c767c",
      weight: 2,
      opacity: 0.9,
      fillColor: eligible ? "#4b9b5d" : "#7e8a91",
      fillOpacity: eligible ? 0.25 : 0.16,
      dashArray: eligible ? undefined : "5 5",
      interactive
    });
    const detailHtml = `<strong>${deposit.name}</strong><br><span>Resources: ${deposit.resources.join(", ")}</span><br><span>${reason}</span>`;
    if (interactive) {
      circle.bindPopup(detailHtml);
      circle.bindTooltip(`${deposit.name} · ${eligible ? "Eligible" : "Out of range"}<br>${reason}`, { direction: "top" });
    }
    circle.addTo(mapContext.depositsLayer);

    const shortName = deposit.name.replace(/\s+mining district$/i, "");
    const labelIcon = window.L.divIcon({
      className: "map-pill-anchor",
      html: `<div class="deposit-pill ${eligible ? "is-eligible" : "is-out-of-range"}">⛏ ${shortName}${eligible ? " ✓" : ""}</div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    const labelMarker = window.L.marker(deposit.center, {
      icon: labelIcon,
      interactive,
      keyboard: interactive
    });
    if (interactive) {
      labelMarker.bindPopup(detailHtml);
      labelMarker.bindTooltip(reason, { direction: "top" });
    }
    labelMarker.addTo(mapContext.depositsLayer);
  }
}

export function clearMineralDeposits(mapContext) {
  getLayerSigs(mapContext).delete("deposits");
  mapContext.depositsLayer.clearLayers();
}

export function updateRoadHoverPreview(mapContext, startCoords, hoverCoords, state = null) {
  if (!mapContext?.map) return;
  if (mapContext.roadPreviewLine) {
    mapContext.placementLayer.removeLayer(mapContext.roadPreviewLine);
    mapContext.roadPreviewLine = null;
  }
  if (!Array.isArray(startCoords) || !Array.isArray(hoverCoords)) return;
  const distKm = window.L.latLng(startCoords).distanceTo(window.L.latLng(hoverCoords)) / 1000;
  const siteValid =
    distKm <= ETXE_WORK_RADIUS_KM &&
    distKm >= 0.04 &&
    evaluateBuildSite("road", hoverCoords, state?.date?.year ?? 1100).valid;
  mapContext.roadPreviewLine = window.L.polyline([startCoords, hoverCoords], {
    pane: "roadsPane",
    color: siteValid ? "#2f7441" : "#b5433f",
    weight: 5,
    opacity: 0.9,
    dashArray: "7 6",
    interactive: false,
    className: "road-hover-preview"
  }).addTo(mapContext.placementLayer);
}

export function showPlacementTerrain(mapContext, type, state, options = {}) {
  mapContext.isPlacing = true;
  mapContext.map.closePopup?.();
  mapContext.map.getContainer?.()?.classList.add("is-placing");
  renderMineralDeposits(mapContext, state, { interactive: false });
  renderPortSites(mapContext, state, { interactive: false });
  renderResourceFinds(mapContext, state, { interactive: false });
  mapContext.placementLayer.clearLayers();
  mapContext.roadPreviewLine = null;

  if (type === "road" && !options.roadStart) {
    const anchors = getBuildAnchors(state, { includePlannedRoads: true });
    for (const anchor of anchors) {
      window.L.circleMarker(anchor.coords, {
        radius: 10,
        color: "#17261f",
        weight: 2.5,
        fillColor: "#f3c75f",
        fillOpacity: 0.72,
        interactive: false
      }).addTo(mapContext.placementLayer);
    }
    for (const road of state?.roads ?? []) {
      if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
      window.L.polyline([road.from, road.to], {
        pane: "roadsPane",
        color: "#f3c75f",
        weight: 10,
        opacity: 0.55,
        interactive: false
      }).addTo(mapContext.placementLayer);
    }
    return;
  }

  window.L.rectangle(
    [[CAMPAIGN_BOUNDS.south, CAMPAIGN_BOUNDS.west], [CAMPAIGN_BOUNDS.north, CAMPAIGN_BOUNDS.east]],
    { stroke: false, fillColor: "#b5433f", fillOpacity: 0.16, interactive: false }
  ).addTo(mapContext.placementLayer);

  const latitudeStep = 0.002;
  const longitudeStep = 0.0025;
  const renderedCells = new Set();
  const placementAnchors =
    type === "road" && options.roadStart
      ? [{ coords: options.roadStart.coords }]
      : getBuildAnchors(state, { includePlannedRoads: type === "road" });

  for (const anchor of placementAnchors) {
    const latitudeRange = ETXE_WORK_RADIUS_KM / 110.574;
    const longitudeRange = ETXE_WORK_RADIUS_KM / (111.32 * Math.cos((anchor.coords[0] * Math.PI) / 180));
    for (let latitude = anchor.coords[0] - latitudeRange; latitude <= anchor.coords[0] + latitudeRange; latitude += latitudeStep) {
      for (let longitude = anchor.coords[1] - longitudeRange; longitude <= anchor.coords[1] + longitudeRange; longitude += longitudeStep) {
        const coords = [latitude + latitudeStep / 2, longitude + longitudeStep / 2];
        if (window.L.latLng(coords).distanceTo(window.L.latLng(anchor.coords)) > ETXE_WORK_RADIUS_KM * 1000) continue;
        const cellKey = `${Math.round(latitude / latitudeStep)},${Math.round(longitude / longitudeStep)}`;
        if (renderedCells.has(cellKey)) continue;
        renderedCells.add(cellKey);

        const site = evaluateBuildSite(type, coords, state.date.year);
        const land = site.geography ?? getGeographyAt(coords, state.date.year);
        const isRoadStep2 = type === "road" && Boolean(options.roadStart);
        const rectangle = window.L.rectangle(
          [[latitude, longitude], [latitude + latitudeStep, longitude + longitudeStep]],
          {
            stroke: false,
            fillColor: site.valid ? "#4b9b5d" : "#b5433f",
            fillOpacity: site.valid ? 0.34 : 0.24,
            interactive: !isRoadStep2,
            bubblingMouseEvents: true
          }
        );
        if (!isRoadStep2) {
          const siteName =
            land.forestZone?.name ?? land.pastureZone?.name ?? land.mineralDeposit?.name ?? land.portSite?.name ?? "";
          const siteLabel = siteName ? ` · ${siteName}` : "";
          const needsLocalEtxeNote =
            site.valid &&
            ["field", "pasture", "forest", "mine"].includes(type) &&
            !(state?.residences ?? []).some(
              (residence) =>
                window.L.latLng(coords).distanceTo(window.L.latLng(residence.coords)) <= ETXE_WORK_RADIUS_KM * 1000
            )
              ? `<br><em>Note: outside ${ETXE_WORK_RADIUS_KM} km of any etxe — build an etxe nearby so workers can work here.</em>`
              : "";
          rectangle.bindTooltip(
            `${site.valid ? "Suitable" : "Unsuitable"} · ${land.terrain} (${land.soil})${siteLabel} · ${land.elevationM ?? "?"} m · slope ${land.slopePercent ?? "?"}%<br>${site.reason}${needsLocalEtxeNote}`
          );
        }
        rectangle.addTo(mapContext.placementLayer);
      }
    }
  }

  if (type === "road" && options.roadStart) {
    window.L.circleMarker(options.roadStart.coords, {
      radius: 9,
      color: "#17261f",
      weight: 3,
      fillColor: "#f3c75f",
      fillOpacity: 1,
      interactive: false
    }).addTo(mapContext.placementLayer);
  }

  if (type === "mine" || type === "ironMine") {
    for (const evaluation of evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM)) {
      const { deposit, eligible, reason } = evaluation;
      const circle = window.L.circle(deposit.center, {
        radius: deposit.radiusKm * 1000,
        color: eligible ? "#2f7441" : "#8b5e20",
        weight: 2,
        opacity: 0.95,
        fillColor: eligible ? "#4b9b5d" : "#b5433f",
        fillOpacity: eligible ? 0.34 : 0.25,
        dashArray: "6 5",
        interactive: true,
        bubblingMouseEvents: true
      });
      circle.bindTooltip(
        `<strong>${deposit.name}</strong> · ${deposit.confidence} confidence<br>${deposit.evidence}<br>${reason}`
      );
      circle.addTo(mapContext.placementLayer);
    }
  }

  if (type === "port") {
    for (const evaluation of evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM)) {
      const { site, eligible, reason } = evaluation;
      const circle = window.L.circle(site.center, {
        radius: site.radiusKm * 1000,
        color: eligible ? "#2f7441" : "#8b5e20",
        weight: 2,
        opacity: 0.95,
        fillColor: eligible ? "#4b9b5d" : "#b5433f",
        fillOpacity: eligible ? 0.36 : 0.24,
        dashArray: "6 5",
        interactive: true,
        bubblingMouseEvents: true
      });
      circle.bindTooltip(`<strong>${site.name}</strong><br>${reason}`);
      circle.addTo(mapContext.placementLayer);
    }
  }
}

export function clearPlacementTerrain(mapContext, state = null) {
  mapContext.isPlacing = false;
  mapContext.roadPreviewLine = null;
  mapContext.map.getContainer?.()?.classList.remove("is-placing");
  mapContext.placementLayer.clearLayers();
  if (state) {
    renderMineralDeposits(mapContext, state, { interactive: true });
    renderPortSites(mapContext, state, { interactive: true });
    renderResourceFinds(mapContext, state, { interactive: true });
  }
}

export function showScenarioPreviews(mapContext, scenarios, onChoose) {
  mapContext.previewLayer.clearLayers();

  scenarios.forEach((scenario) => {
    const marker = window.L.marker(scenario.center, {
      icon: divIcon("scenario")
    });
    marker.bindPopup(
      `<strong>${scenario.familyName}</strong><br><span>${scenario.placeName}</span>`
    );
    marker.on("click", () => onChoose?.(scenario.id));
    marker.addTo(mapContext.previewLayer);
  });
}

export function clearScenarioPreviews(mapContext) {
  mapContext.previewLayer.clearLayers();
}

function fitCoordsInView(mapContext, coordsList, { rightPadding = 28, maxZoom = 11.5 } = {}) {
  const valid = (coordsList ?? []).filter(
    (entry) => Array.isArray(entry) && entry.length >= 2 && Number.isFinite(entry[0]) && Number.isFinite(entry[1])
  );
  if (valid.length === 0 || !mapContext?.map?.fitBounds) return;
  const bounds = window.L.latLngBounds(valid);
  mapContext.map.fitBounds(bounds, {
    paddingTopLeft: [28, 128],
    paddingBottomRight: [rightPadding, 86],
    maxZoom,
    animate: true,
    duration: 0.45
  });
}

export function showCommercePartners(mapContext, scenarios, activeScenarioId, state, onChoose) {
  mapContext.commerceLayer.clearLayers();

  const partners = scenarios.filter((scenario) => scenario.id !== activeScenarioId);
  const frameCoords = [];
  if (Array.isArray(state?.residences?.[0]?.coords)) {
    frameCoords.push(state.residences[0].coords);
  }
  for (const scenario of partners) {
    if (Array.isArray(scenario.center)) frameCoords.push(scenario.center);
    const produced = getScenarioProducedResources(scenario);
    const distanceKm = getTradeDistanceKm(state, scenario);
    const shieldHtml = renderShieldSvg(resolvePartnerHeraldry(scenario), {
      width: 22,
      height: 26,
      compact: true
    });
    const icon = window.L.divIcon({
      className: "",
      html: `<div class="game-marker commerce commerce-shield-marker" data-kind="trade" title="${escapeHtml(scenario.familyName)}">${shieldHtml}<span class="marker-role-pip" aria-hidden="true">${markerSvg("trade")}</span></div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 19]
    });
    const marker = window.L.marker(scenario.center, {
      icon,
      zIndexOffset: 1000
    });

    const producedText = produced.map((resource) => RESOURCE_EMOJI[resource] ?? getResourceLabel(resource)).join(" ");
    marker.bindPopup(
      `<div class="popup-shield-row">${shieldHtml}<div><strong>${escapeHtml(scenario.familyName)}</strong><br><span>${escapeHtml(scenario.placeName)}</span></div></div><span>${distanceKm.toFixed(1)} km away</span><br><span>Produces: ${producedText || "none"}</span>`
    );
    marker.bindTooltip(`${scenario.familyName} · trade`, { direction: "top" });
    marker.on("click", () => onChoose?.(scenario.id));
    marker.addTo(mapContext.commerceLayer);
  }
  fitCoordsInView(mapContext, frameCoords, { rightPadding: 32, maxZoom: 11.5 });
}

export function closeMapPopups(mapContext) {
  mapContext?.map?.closePopup?.();
}

export function showMarriagePartners(
  mapContext,
  marriageOptions,
  state,
  onChoose,
  { selectedScenarioId = null, fitView = false } = {}
) {
  mapContext.commerceLayer.clearLayers();

  const frameCoords = [];
  if (Array.isArray(state?.residences?.[0]?.coords)) {
    frameCoords.push(state.residences[0].coords);
  }
  for (const option of marriageOptions ?? []) {
    const { partner, candidate, requiredValue } = option;
    if (Array.isArray(partner?.center)) frameCoords.push(partner.center);
    const isSelected = partner.id === selectedScenarioId;
    const shieldHtml = renderShieldSvg(resolvePartnerHeraldry(partner), {
      width: 20,
      height: 24,
      compact: true
    });

    const marker = window.L.marker(partner.center, {
      icon: window.L.divIcon({
        className: "",
        html: `<div class="game-marker marriage commerce-shield-marker${isSelected ? " is-selected" : ""}" data-kind="marriage">${shieldHtml}<span class="marker-role-pip" aria-hidden="true">${markerSvg("marriage")}</span></div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19]
      }),
      zIndexOffset: isSelected ? 1200 : 1000
    });
    marker.bindTooltip(
      `${candidate.givenName} ${candidate.surname} (${candidate.age}) · ${partner.familyName} · Value ${requiredValue}`,
      { direction: "top" }
    );
    marker.on("click", () => onChoose?.(partner.id));
    marker.addTo(mapContext.commerceLayer);

    const pillMarker = window.L.marker(partner.center, {
      icon: window.L.divIcon({
        className: "map-pill-anchor",
        html: `<div class="marriage-map-pill${isSelected ? " is-selected" : ""}"><span class="marriage-pill-crest">${shieldHtml}</span><strong>${candidate.givenName} ${candidate.surname}</strong> · <span>Val ${requiredValue}</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      }),
      zIndexOffset: isSelected ? 1210 : 1010
    });
    pillMarker.on("click", () => onChoose?.(partner.id));
    pillMarker.addTo(mapContext.commerceLayer);
  }
  if (fitView) {
    fitCoordsInView(mapContext, frameCoords, {
      rightPadding: typeof window !== "undefined" && window.innerWidth > 700 ? 420 : 28,
      maxZoom: 11.5
    });
  }
}

export function clearCommercePartners(mapContext) {
  mapContext.commerceLayer.clearLayers();
}

export function clearActiveGameLayers(mapContext) {
  getGameRegistry(mapContext).clear();
  getLayerSigs(mapContext).clear();
  mapContext.gameLayer.clearLayers();
  mapContext.otherFamiliesLayer.clearLayers();
  mapContext.depositsLayer.clearLayers();
  mapContext.portsLayer.clearLayers();
  mapContext.findsLayer.clearLayers();
  mapContext.previewLayer.clearLayers();
  mapContext.commerceLayer.clearLayers();
  mapContext.placementLayer.clearLayers();
  mapContext.isPlacing = false;
  mapContext.map.getContainer?.()?.classList.remove("is-placing");
  mapContext.map.closePopup?.();
}

export function clearRemovalHighlight(mapContext) {
  mapContext?.previewLayer?.clearLayers();
}

export function highlightRemovalTarget(mapContext, target) {
  if (!mapContext?.previewLayer) return;
  mapContext.previewLayer.clearLayers();
  if (!target?.coords) return;

  if (Array.isArray(target.coords[0])) {
    window.L.polyline(target.coords, {
      pane: "roadsPane",
      color: "#b53328",
      weight: 16,
      opacity: 0.45,
      interactive: false
    }).addTo(mapContext.previewLayer);
    window.L.polyline(target.coords, {
      pane: "roadsPane",
      color: "#ffd966",
      weight: 8,
      opacity: 0.92,
      dashArray: "8 6",
      interactive: false
    }).addTo(mapContext.previewLayer);
    return;
  }

  window.L.circleMarker(target.coords, {
    radius: 26,
    color: "#b53328",
    weight: 3,
    dashArray: "5 4",
    fillColor: "#e35d4b",
    fillOpacity: 0.25,
    interactive: false
  }).addTo(mapContext.previewLayer);
}

export function renderGameState(mapContext, state, handlers = {}) {
  mapContext._gameHandlers = handlers;
  const seasonSummary = handlers.seasonSummary ?? null;
  const entries = [];
  const roadEndpoints = new Map();

  for (const road of state.roads ?? []) {
    if (!Array.isArray(road?.from) || !Array.isArray(road?.to)) continue;
    const roadId = road.id;
    entries.push({
      key: `road:${roadId}`,
      sig: buildMapRenderSignature("road", { from: road.from, to: road.to, len: road.lengthKm }),
      create() {
        const layers = [];
        const segments = [
          { color: "#0e1a14", weight: 14, opacity: 0.36, interactive: false, className: "road-shadow" },
          { color: "#17261f", weight: 10.5, opacity: 0.98, interactive: false, className: "road-casing" },
          { color: "#fff8e6", weight: 6, opacity: 1, interactive: true, className: "road-surface", tooltip: `Road · ${road.lengthKm ?? ""} km` },
          { color: "#b53f2a", weight: 2.2, opacity: 0.9, dashArray: "7 7", interactive: false, className: "road-centerline" }
        ];
        for (const style of segments) {
          const { tooltip, ...options } = style;
          const line = window.L.polyline([road.from, road.to], {
            pane: "roadsPane",
            lineCap: "round",
            lineJoin: "round",
            ...options
          });
          if (tooltip) line.bindTooltip(tooltip, { sticky: true });
          if (options.interactive) {
            line.on("click", (event) => {
              if (mapContext.isPlacing) return;
              window.L.DomEvent.stopPropagation(event);
              mapContext._gameHandlers?.onRoad?.(roadId);
            });
          }
          layers.push(line);
        }
        return layers;
      }
    });

    for (const coords of [road.from, road.to]) {
      const key = `${Number(coords[0]).toFixed(5)},${Number(coords[1]).toFixed(5)}`;
      if (!roadEndpoints.has(key)) roadEndpoints.set(key, coords);
    }
  }

  for (const [epKey, coords] of roadEndpoints.entries()) {
    entries.push({
      key: `road-ep:${epKey}`,
      sig: buildMapRenderSignature("road-ep", coords),
      create() {
        return [
          window.L.circleMarker(coords, {
            pane: "roadsPane",
            radius: 5.5,
            color: "#17261f",
            weight: 2.5,
            fillColor: "#fff8e6",
            fillOpacity: 1,
            interactive: false,
            className: "road-node"
          }),
          window.L.circleMarker(coords, {
            pane: "roadsPane",
            radius: 2,
            stroke: false,
            fillColor: "#b53f2a",
            fillOpacity: 1,
            interactive: false,
            className: "road-node-core"
          })
        ];
      }
    });
  }

  const activeProjectIds = new Set((state.projects ?? []).map((entry) => entry.id));

  for (const project of state.projects ?? []) {
    if (project.type !== "road" || !Array.isArray(project.fromCoords)) continue;
    const projectId = project.id;
    const paused = isSitePaused(project);
    const waitingOnStage = Boolean(
      project.dependsOnProjectId && activeProjectIds.has(project.dependsOnProjectId)
    );
    const statusText = waitingOnStage
      ? `queued behind previous road stage (${project.progress}/${project.workRequired} work)`
      : `${project.progress}/${project.workRequired} work`;
    entries.push({
      key: `road-proj:${projectId}`,
      sig: buildMapRenderSignature("road-proj", {
        from: project.fromCoords,
        to: project.coords,
        name: project.name,
        progress: project.progress,
        req: project.workRequired,
        waitingOnStage,
        paused
      }),
      create() {
        const casing = window.L.polyline([project.fromCoords, project.coords], {
          pane: "roadsPane",
          color: paused ? "#4a534f" : "#17261f",
          weight: 10,
          opacity: paused ? 0.5 : waitingOnStage ? 0.65 : 0.82,
          dashArray: paused ? "3 10" : waitingOnStage ? "4 9" : "10 8",
          lineCap: "round",
          lineJoin: "round",
          interactive: false,
          className: paused ? "road-project-casing is-paused" : "road-project-casing"
        });
        const track = window.L.polyline([project.fromCoords, project.coords], {
          pane: "roadsPane",
          color: paused ? "#9aa39e" : waitingOnStage ? "#f08a5d" : "#e05a33",
          weight: waitingOnStage ? 4.5 : 5.5,
          opacity: paused ? 0.8 : 1,
          dashArray: paused ? "3 10" : waitingOnStage ? "4 9" : "10 8",
          lineCap: "round",
          lineJoin: "round",
          interactive: true,
          className: ["road-project-track", waitingOnStage ? "is-queued" : "", paused ? "is-paused" : ""]
            .filter(Boolean)
            .join(" ")
        });
        track.bindTooltip(`${project.name}: ${statusText}${paused ? " · Work paused" : ""}`, { sticky: true });
        track.on("click", (event) => {
          if (mapContext.isPlacing) return;
          window.L.DomEvent.stopPropagation(event);
          mapContext._gameHandlers?.onProject?.(projectId);
        });
        const node = window.L.circleMarker(project.coords, {
          pane: "roadsPane",
          radius: 4.5,
          color: "#17261f",
          weight: 2,
          fillColor: paused ? "#9aa39e" : waitingOnStage ? "#f08a5d" : "#e05a33",
          fillOpacity: 1,
          interactive: false,
          className: paused ? "road-project-node is-paused" : "road-project-node"
        });
        return [casing, track, node];
      }
    });
  }

  for (const residence of state.residences) {
    const residenceId = residence.id;
    const residents = getResidencePopulation(state, residenceId);
    const capacity = getResidenceCapacity(residence);
    const tier = getResidenceTier(residence);
    const herriSummary = tier === "herri" ? getHerriSummary(state, residence) : null;
    const hiriSummary = tier === "hiri" ? getHiriSummary(state, residence) : null;
    const warning = getEtxeWarningState(state, residence);
    const needsHeir = residence.opened && isEtxeInheritable(state, residence);
    const mapBadges = warning.badges.filter((badge) => badge.kind === "missing-heads");
    const hasMapWarning = warning.missingHeads || needsHeir;
    const managing = residence.opened
      ? getResidenceManagingCenter(state, residenceId, { isRoadConnected: isResidenceConnectedToCoords })
      : null;
    const managedSuffix =
      managing && managing.centerId !== residenceId
        ? ` · Managed by ${managing.center.name}`
        : "";
    const clerkBadge = residence.clerk?.enabled ? " · Clerk auto" : "";
    const tierLine = hiriSummary
      ? `Hiri · ${hiriSummary.radiusKm} km dispatch · ${hiriSummary.householdsUsed}/${hiriSummary.householdCap} urban households${clerkBadge}`
      : herriSummary
        ? `Herri · ${herriSummary.radiusKm} km unified labor (${herriSummary.unifiedEtxeak.length + 1}/${herriSummary.householdCap} etxeak · ${herriSummary.householdsUsed} hub households)${clerkBadge}`
        : `${ETXE_WORK_RADIUS_KM} km work radius${managedSuffix}`;

    entries.push({
      key: `res:${residenceId}`,
      sig: buildMapRenderSignature("res", {
        coords: residence.coords,
        name: residence.name,
        residents,
        capacity,
        opened: Boolean(residence.opened),
        tier,
        tierLine,
        hasMapWarning,
        missingHeadsLabel: warning.missingHeadsLabel ?? "",
        badgeLabels: mapBadges.map((b) => b.label)
      }),
      create() {
        const layers = [];
        if (herriSummary) {
          layers.push(
            window.L.circle(residence.coords, {
              radius: (residence.influenceRadiusKm ?? HERRI_RADIUS_KM) * 1000,
              color: "#7a4b2a",
              weight: 2,
              opacity: 0.45,
              fillColor: "#7a4b2a",
              fillOpacity: 0.03,
              dashArray: "8 6",
              interactive: false
            })
          );
        }
        if (hiriSummary) {
          layers.push(
            window.L.circle(residence.coords, {
              radius: (residence.influenceRadiusKm ?? HIRI_RADIUS_KM) * 1000,
              color: "#9b6b1f",
              weight: 2.2,
              opacity: 0.5,
              fillColor: "#9b6b1f",
              fillOpacity: 0.035,
              dashArray: "10 6",
              interactive: false
            })
          );
        }
        layers.push(
          window.L.circle(residence.coords, {
            radius: ETXE_WORK_RADIUS_KM * 1000,
            color: "#315642",
            weight: 1.5,
            opacity: 0.4,
            fillColor: "#315642",
            fillOpacity: 0.045,
            dashArray: "5 6",
            interactive: false
          })
        );
        const homeClass = [
          "etxe-marker",
          tier === "herri" ? "is-herri-marker" : "",
          tier === "hiri" ? "is-hiri-marker" : "",
          residence.opened ? "" : "unopened",
          hasMapWarning ? "needs-heir" : "",
          warning.missingHeads ? "has-missing-heads" : ""
        ]
          .filter(Boolean)
          .join(" ");
        const marker = window.L.marker(residence.coords, {
          icon: heraldicMarkerIcon(residence.heraldry, {
            className: homeClass,
            badgeText: residence.opened ? `${residents}/${capacity}` : "new",
            warningBadges: mapBadges,
            needsHeir: hasMapWarning,
            unopened: !residence.opened
          }),
          zIndexOffset: hasMapWarning ? 220 : tier === "hiri" ? 180 : tier === "herri" ? 160 : 120
        });
        const warningPopup = warning.missingHeadsLabel ? ` · ⚠ ${escapeHtml(warning.missingHeadsLabel)}` : "";
        marker.bindPopup(
          `<strong>${escapeHtml(residence.name)}</strong><br><span>${residence.opened ? `👥 ${residents}/${capacity}` : "Built · not yet opened"}${warningPopup}</span><br><span>${tierLine}</span>`
        );
        marker.on("click", () => {
          if (mapContext.isPlacing) return;
          mapContext._gameHandlers?.onResidence?.(residenceId);
        });
        layers.push(marker);
        return layers;
      }
    });
  }

  for (const asset of state.assets) {
    const assetId = asset.id;
    const paused = isSitePaused(asset);
    const sowingFailed =
      asset.type === "field" &&
      asset.state?.sowingFailed === true &&
      asset.state?.sowingFailureReason === "no-seed";
    entries.push({
      key: `asset:${assetId}`,
      sig: buildMapRenderSignature("asset", {
        coords: asset.coords,
        type: asset.type,
        name: asset.name,
        sowingFailed,
        paused
      }),
      create() {
        const markerClass = ["asset", sowingFailed ? "sowing-failed" : "", paused ? "is-paused" : ""]
          .filter(Boolean)
          .join(" ");
        const marker = window.L.marker(asset.coords, {
          icon: divIcon(markerKinds[asset.type] ?? "project", markerClass, paused ? "⏸" : "")
        });
        const failureText = sowingFailed ? " · sowing failed: no seed" : "";
        const pausedText = paused ? " · Work paused" : "";
        marker.bindTooltip(`${asset.name}${failureText}${pausedText}`, { direction: "top" });
        marker.on("click", () => {
          if (mapContext.isPlacing) return;
          mapContext._gameHandlers?.onAsset?.(assetId);
        });
        return marker;
      }
    });
  }

  for (const project of state.projects) {
    const projectId = project.id;
    const paused = isSitePaused(project);
    const waitingOnStage = Boolean(
      project.dependsOnProjectId && activeProjectIds.has(project.dependsOnProjectId)
    );
    entries.push({
      key: `proj:${projectId}`,
      sig: buildMapRenderSignature("proj", {
        coords: project.coords,
        name: project.name,
        progress: project.progress,
        req: project.workRequired,
        waitingOnStage,
        paused
      }),
      create() {
        const markerClass = paused ? "project is-paused" : "project";
        const marker = window.L.marker(project.coords, {
          icon: divIcon("project", markerClass, paused ? "⏸" : "")
        });
        const pausedText = paused ? " · Work paused" : "";
        marker.bindTooltip(
          `${project.name}: ${project.progress}/${project.workRequired} work${waitingOnStage ? " · queued behind previous stage" : ""}${pausedText}`,
          { direction: "top" }
        );
        marker.on("click", (event) => {
          if (mapContext.isPlacing) return;
          window.L.DomEvent.stopPropagation(event);
          mapContext._gameHandlers?.onProject?.(projectId);
        });
        return marker;
      }
    });
  }

  const placements = getMapPeoplePlacements(state, seasonSummary);
  for (const placement of placements) {
    const { person, kind, statusText, coords, offsetPx } = placement;
    const personId = person.id;
    const fullName = escapeHtml(`${person.givenName} ${person.surname}`);
    const safeStatus = escapeHtml(statusText);
    const glyph = kind === "baby" || kind === "child" ? "👶" : "👤";
    entries.push({
      key: `person:${personId}`,
      sig: buildMapRenderSignature("person", {
        coords,
        offsetPx,
        kind,
        age: person.age,
        name: `${person.givenName} ${person.surname}`,
        statusText
      }),
      create() {
        const icon = window.L.divIcon({
          className: "map-person-icon",
          html: `<div class="worker-marker map-person is-${kind}" data-person-id="${escapeHtml(personId)}" data-person-kind="${kind}" style="--dx:${offsetPx[0]}px;--dy:${offsetPx[1]}px" role="button" tabindex="0" aria-label="${fullName}, ${safeStatus}">${glyph}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        const marker = window.L.marker(coords, {
          icon,
          interactive: true,
          keyboard: false,
          riseOnHover: true,
          zIndexOffset: 650
        });
        marker.bindTooltip(`${fullName} (${person.age}) · ${safeStatus}`, {
          direction: "top",
          offset: [offsetPx[0], offsetPx[1] - 12]
        });
        marker.on("click", (event) => {
          if (mapContext.isPlacing) return;
          window.L.DomEvent.stopPropagation(event);
          mapContext._gameHandlers?.onPerson?.(personId);
        });
        return marker;
      }
    });
  }

  syncGameRegistry(mapContext, entries);
}

export function focusOn(mapContext, coords, zoom = 13) {
  mapContext.map.flyTo(coords, zoom, { duration: 0.6 });
}

export function focusResidenceWithPanelOffset(
  mapContext,
  coords,
  { zoom = 14, sidePanelOpen = true } = {}
) {
  if (!mapContext?.map || !Array.isArray(coords)) return;
  const map = mapContext.map;
  if (!sidePanelOpen || typeof map.project !== "function" || typeof map.unproject !== "function") {
    map.flyTo(coords, zoom, { duration: 0.55 });
    return;
  }
  const isWide = typeof window !== "undefined" && window.innerWidth > 700;
  const point = map.project(coords, zoom);
  const shifted = window.L.point(
    point.x + (isWide ? 190 : 0),
    point.y + (isWide ? 0 : 55)
  );
  const targetCenter = map.unproject(shifted, zoom);
  map.flyTo(targetCenter, zoom, { duration: 0.55 });
}

export function highlightFocusTarget(mapContext, coords) {
  if (!mapContext?.previewLayer) return;
  mapContext.previewLayer.clearLayers();
  if (!Array.isArray(coords)) return;
  window.L.circleMarker(coords, {
    radius: 28,
    color: "#c83b2b",
    weight: 3,
    dashArray: "6 4",
    fillColor: "#e6aa3a",
    fillOpacity: 0.18,
    interactive: false
  }).addTo(mapContext.previewLayer);
}

export function getMapViewportBounds(mapContext) {
  const bounds = mapContext?.map?.getBounds?.();
  if (!bounds) return null;
  return {
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast()
  };
}
