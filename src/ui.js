import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  WORK_AGE,
  annualBirthChance,
  buildSettlementWorkPlan,
  canAfford,
  getCurrentSeason,
  getLivingPeople,
  getPausedSiteNoteForOccupation,
  getResidenceCapacity,
  getResidencePopulation,
  haversineKm,
  isPausableAsset,
  isSitePaused,
  previewAutoOccupationDetails,
  previewAutoOccupations
} from "./simulation.js";
import { OCCUPATIONS } from "./scenarios.js";
import { ERAS, getEraInfo, getOccupationMinEra, isFeatureUnlocked, isOccupationUnlocked } from "./eras.js";
import { AUDIO_TRACKS } from "./audio.js";
import {
  getHerriSummary,
  getHiriPoliciesCatalog,
  getHiriSummary,
  getResidenceManagingCenter,
  getResidenceTier,
  getSettlementOverview,
  HERRI_RADIUS_KM,
  HIRI_RADIUS_KM
} from "./settlements.js";
import {
  CLERK_GOAL_METRICS,
  CLERK_PRIORITY_KINDS,
  CLERK_RESERVE_PRESETS,
  evaluateSettlementGoals,
  getSettlementActiveClerks,
  getSettlementReserveFloor
} from "./clerk.js";
import { isResidenceConnectedToCoords } from "./roads.js";
import {
  EXPEDITION_ROUTES,
  SHIP_CLASSES,
  canLaunchExpedition,
  ensureMaritimeState,
  getCharteredPorts,
  hasUnlockedAmericas
} from "./maritime.js";
import { getGiftPreview } from "./renown.js";
import { computeDefenderLossFraction, getDefenseReadiness } from "./invasions.js";
import { FIND_TYPES, evaluateFindReach } from "./finds.js";
import { evaluateSuccessionOutlooks } from "./proposals.js";
import {
  TRADEABLE_RESOURCES,
  TRADE_BATCH_MAX,
  getResourceLabel,
  getResourceValue,
  getScenarioProducedResources,
  getTradeDistanceKm,
  getTradeQuote,
  getTradeYearsWithFamily,
  getTransportFoodCost
} from "./commerce.js";
import {
  getBridePaymentQuote,
  getBrideRequiredValue,
  getEligibleEtxeFounders,
  getEligibleEtxeHeirs,
  getEtxeHouseholdSummary,
  getEtxeWarningState,
  getFamilyEtxeSummaries,
  getFamilyHeirWarningState,
  getMarriageCandidate,
  getMarriageOptions,
  getMarriagePaymentResources,
  isEligibleFoundingSpouse,
  isEtxeInheritable,
  planSuccessionRelocations,
  validateEtxeFounder
} from "./households.js";
import { computeSeasonDialState } from "./season-dial.js";
import { evaluateAllMineralDeposits, evaluateAllPortSites } from "./geography.js";
import { getMapPeoplePlacements } from "./map-people.js";
import {
  EVENT_CATEGORIES,
  OCCUPATION_COLORS,
  buildLifeTimelineData,
  computeInitialTimelineScrollLeft,
  formatChronicleDate,
  queryChronicleEvents
} from "./chronicles.js";
import { buildResourceBreakdown, getPeopleOccupancy } from "./resource-view.js";
import { formatFullName, formatShortName, getPersonSurnames } from "./names.js";
import { inspectBuildingDemolition, inspectRoadRemoval } from "./demolition.js";
import { createFoundingHeraldry, formatHeraldrySummary, resolvePartnerHeraldry } from "./heraldry.js";
import { renderShieldSvg } from "./heraldry-svg.js";
import {
  computeMinimapBounds,
  renderMinimapSvg,
  unprojectMinimapPoint
} from "./minimap.js";

const els = {
  title: document.querySelector("#game-title"),
  hudHeaderBar: document.querySelector("#hud-header-bar"),
  hudCrest: document.querySelector("#hud-crest"),
  timeBlock: document.querySelector("#time-block"),
  seasonDialWrap: document.querySelector("#season-dial-wrap"),
  seasonDial: document.querySelector("#season-dial"),
  seasonDialWheel: document.querySelector("#season-dial-wheel"),
  dateChip: document.querySelector("#date-chip"),
  seasonClock: document.querySelector("#season-clock"),
  timerToggle: document.querySelector("#timer-toggle"),
  timerSeconds: document.querySelector("#timer-seconds"),
  timerCountdown: document.querySelector("#timer-countdown"),
  resourceBar: document.querySelector("#resource-bar"),
  urgentRail: document.querySelector("#urgent-rail"),
  urgentSummaryToggle: document.querySelector("#urgent-summary-toggle"),
  urgentCards: document.querySelector("#urgent-cards"),
  foodWarningBanner: document.querySelector("#food-warning-banner"),
  successionWarningBanner: document.querySelector("#succession-warning-banner"),
  heirWarningBanner: document.querySelector("#heir-warning-banner"),
  seasonFeedback: document.querySelector("#season-feedback"),
  actionDock: document.querySelector("#action-dock"),
  familyButton: document.querySelector("#family-button"),
  familyAlertPip: document.querySelector("#family-alert-pip"),
  buildButton: document.querySelector("#build-button"),
  roadButton: document.querySelector("#road-button"),
  voyagesButton: document.querySelector("#voyages-button"),
  voyagesDockLabel: document.querySelector("#voyages-dock-label"),
  commerceButton: document.querySelector("#commerce-button"),
  chronicleButton: document.querySelector("#chronicle-button"),
  saveButton: document.querySelector("#save-button"),
  audioButton: document.querySelector("#audio-button"),
  audioPopover: document.querySelector("#audio-popover"),
  guideButton: document.querySelector("#guide-button"),
  centuryButton: document.querySelector("#century-button"),
  setupCenturyButton: document.querySelector("#setup-century-button"),
  clerkScenarioList: document.querySelector("#clerk-scenario-list"),
  shortcutsButton: document.querySelector("#shortcuts-button"),
  setupGuideButton: document.querySelector("#setup-guide-button"),
  setupAudioButton: document.querySelector("#setup-audio-button"),
  setupResumeButton: document.querySelector("#setup-resume-button"),
  setupLoadSaveButton: document.querySelector("#setup-load-save-button"),
  setupAutosaveNote: document.querySelector("#setup-autosave-note"),
  loadSaveInput: document.querySelector("#load-save-input"),
  minimapWidget: document.querySelector("#minimap-widget"),
  minimapToggle: document.querySelector("#minimap-toggle"),
  minimapBody: document.querySelector("#minimap-body"),
  minimapCaption: document.querySelector("#minimap-caption"),
  minimapCollapse: document.querySelector("#minimap-collapse"),
  minimapCanvas: document.querySelector("#minimap-canvas"),
  slaughterButton: document.querySelector("#slaughter-button"),
  nextYearButton: document.querySelector("#next-year-button"),
  nextSeasonButton: document.querySelector("#next-season-button"),
  chronicleOverlay: document.querySelector("#chronicle-overlay"),
  chronicleContent: document.querySelector("#chronicle-content"),
  closeChronicle: document.querySelector("#close-chronicle"),
  sidePanel: document.querySelector("#side-panel"),
  panelKicker: document.querySelector("#panel-kicker"),
  panelTitle: document.querySelector("#panel-title"),
  panelHelpButton: document.querySelector("#panel-help-button"),
  panelContent: document.querySelector("#panel-content"),
  closePanel: document.querySelector("#close-panel"),
  setupOverlay: document.querySelector("#setup-overlay"),
  scenarioList: document.querySelector("#scenario-list"),
  summaryOverlay: document.querySelector("#summary-overlay"),
  summaryTitle: document.querySelector("#summary-title"),
  summaryContent: document.querySelector("#summary-content"),
  closeSummary: document.querySelector("#close-summary"),
  victoryOverlay: document.querySelector("#victory-overlay"),
  victoryTitle: document.querySelector("#victory-title"),
  victoryContent: document.querySelector("#victory-content"),
  keepPlayingButton: document.querySelector("#keep-playing-button"),
  proposalBanner: document.querySelector("#proposal-banner"),
  invasionBanner: document.querySelector("#invasion-banner"),
  placementBanner: document.querySelector("#placement-banner"),
  placementText: document.querySelector("#placement-text"),
  toggleChainPlacement: document.querySelector("#toggle-chain-placement"),
  reselectRoadStart: document.querySelector("#reselect-road-start"),
  cancelPlacement: document.querySelector("#cancel-placement"),
  toast: document.querySelector("#toast")
};

let toastTimer = null;
let onHelpDomUpdated = null;

function setPanelHelpTopic(topicId) {
  if (!els.panelHelpButton || !topicId) return;
  els.panelHelpButton.dataset.helpTopic = topicId;
}

function notifyUiUpdated() {
  onHelpDomUpdated?.();
}

export function setChainPlacementActive(active) {
  if (!els.toggleChainPlacement) return;
  els.toggleChainPlacement.setAttribute("aria-pressed", active ? "true" : "false");
  els.toggleChainPlacement.classList.toggle("is-on", Boolean(active));
  els.toggleChainPlacement.textContent = active ? "Chain: ON" : "Chain: OFF";
}

export function updateShortcutHints(prefs) {
  if (!prefs) return;
  const enabled = prefs.singleKeyEnabled !== false;
  document.querySelectorAll("[data-kbd-for]").forEach((badge) => {
    const actionId = badge.dataset.kbdFor;
    const key = prefs.bindings?.[actionId] ?? "";
    badge.textContent = enabled && key ? key.toUpperCase() : "";
    badge.style.display = enabled && key ? "" : "none";
  });
}

export function setActiveDockAction(activeKey = null) {
  els.familyButton?.classList.toggle("is-active", activeKey === "family");
  els.buildButton?.classList.toggle("is-active", activeKey === "build");
  els.roadButton?.classList.toggle("is-active", activeKey === "road");
  els.voyagesButton?.classList.toggle("is-active", activeKey === "voyages");
  els.chronicleButton?.classList.toggle("is-active", activeKey === "chronicle");
  els.saveButton?.classList.toggle("is-active", activeKey === "save");
}

const RESOURCE_EMOJI = {
  food: "🌾",
  wood: "🌲",
  stone: "⛰️",
  livestock: "🐑",
  iron: "⚒️",
  tools: "🛠️",
  gold: "💰",
  renown: "⭐",
  people: "👥",
  etxeak: "🏠"
};

function resourceEmoji(resource) {
  return RESOURCE_EMOJI[resource] ?? resource;
}

function formatCostEmojis(cost, { minLivestock = 0 } = {}) {
  const parts = Object.entries(cost ?? {}).map(
    ([resource, amount]) => `${resourceEmoji(resource)}${amount}`
  );
  if (minLivestock > 0) parts.push(`🐑${minLivestock}+`);
  return parts.join(" ");
}

function escapeAttr(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const BUILD_SHORT_TITLES = {
  etxe: "Etxe",
  road: "Road",
  field: "Field",
  fishery: "Fishery",
  pasture: "Pasture",
  forest: "Woodland",
  mine: "Mine",
  ironMine: "Iron Mine",
  smithy: "Burdinola",
  port: "Port",
  monument: "Monument",
  herri: "Herri",
  hiri: "Hiri"
};

function buildIconSvg(type) {
  const icons = {
    etxe: '<path d="M4 11.5 12 5l8 6.5v8H14v-5h-4v5H4z"/>',
    road: '<path d="M5 20 9 4M19 20 15 4M12 6v2.5M12 11.5V14M12 17v2.5"/>',
    field: '<path d="M12 21V5"/><path d="M12 8c-3 0-5-1.8-5-4 3 0 5 1.8 5 4Z"/><path d="M12 11c3 0 5-1.8 5-4-3 0-5 1.8-5 4Z"/><path d="M12 14c-3 0-5-1.8-5-4 3 0 5 1.8 5 4Z"/><path d="M12 17c3 0 5-1.8 5-4-3 0-5 1.8-5 4Z"/>',
    fishery: '<path d="M3 16c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 6 0"/><path d="M5 10c3-3 7-3 10 0 2-1.5 3.5-1.8 4-1.5-.2 1.5-.8 3-2 4.5-3 2-7 2-10 0l-2-3Z"/>',
    pasture: '<path d="M7 11.5c0-2.5 2-4.5 4.5-4.5H15c2.8 0 5 2.2 5 5v2.5h-2v4h-2v-4H9v4H7v-4H5.5A1.5 1.5 0 0 1 4 13v-1.5h3Z"/><path d="M7 11.5V8.8A2.8 2.8 0 0 0 4.2 6H3"/><circle cx="16.5" cy="10" r=".7"/>',
    forest: '<path d="M12 3 7 10h3l-5 7h5v4h4v-4h5l-5-7h3z"/>',
    mine: '<path d="m7 6 10 10M17 6 7 16"/><path d="M5 5h5M14 5h5"/>',
    ironMine: '<path d="m6 6 12 12M18 6 6 18"/><circle cx="12" cy="12" r="3"/>',
    smithy: '<path d="M4 14h16l-2 5H6z"/><path d="M7 14V9h7l2 5"/><path d="M16 7l3-3"/>',
    port: '<circle cx="12" cy="5.5" r="2"/><path d="M12 7.5v12"/><path d="M8 11h8"/><path d="M5 14a7 7 0 0 0 14 0"/>',
    monument: '<path d="M12 3l3 4H9z"/><path d="M9 7v12h6V7"/><path d="M5 19h14"/><path d="M11 19v-4h2v4"/>',
    herri: '<path d="M3 12 7.5 8 12 12v7H3z"/><path d="M11 11 16 7l5 4v8H11z"/><path d="M6.5 19v-3h2v3M15 19v-4h2v4"/>',
    hiri: '<path d="M3 20V9l4-3 4 3v11H3z"/><path d="M11 20V5l5-2 5 2v15h-10z"/><path d="M15 20v-4h2v4M5.5 20v-3h2v3"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[type] ?? icons.etxe}</svg>`;
}

export function bindStaticActions(handlers) {
  onHelpDomUpdated = handlers.onHelpDomUpdated ?? null;
  els.familyButton.addEventListener("click", handlers.onFamily);
  els.buildButton.addEventListener("click", handlers.onBuild);
  els.roadButton?.addEventListener("click", () => handlers.onStartRoad?.());
  els.voyagesButton?.addEventListener("click", handlers.onVoyages);
  els.dateChip?.addEventListener("click", () => handlers.onVoyages?.());
  els.commerceButton.addEventListener("click", handlers.onCommerce);
  els.chronicleButton?.addEventListener("click", handlers.onOpenChronicle);
  els.saveButton?.addEventListener("click", handlers.onOpenSave);
  els.audioButton?.addEventListener("click", (e) => handlers.onToggleAudioPopover?.(e.currentTarget));
  els.setupAudioButton?.addEventListener("click", (e) => handlers.onToggleAudioPopover?.(e.currentTarget));
  els.guideButton?.addEventListener("click", (e) => handlers.onOpenGuide?.(e.currentTarget));
  els.centuryButton?.addEventListener("click", () => handlers.onOpenCentury?.());
  els.setupCenturyButton?.addEventListener("click", () => handlers.onOpenCentury?.());
  els.setupGuideButton?.addEventListener("click", (e) => handlers.onOpenGuide?.(e.currentTarget));
  els.shortcutsButton?.addEventListener("click", (e) => handlers.onOpenShortcuts?.(e.currentTarget));
  els.urgentSummaryToggle?.addEventListener("click", () => handlers.onToggleUrgentTray?.());
  els.toggleChainPlacement?.addEventListener("click", () => handlers.onToggleChainPlacement?.());
  els.closeChronicle?.addEventListener("click", () => {
    closeChronicleModal();
    handlers.onCloseChronicle?.();
  });
  els.chronicleOverlay?.addEventListener("click", (event) => {
    if (event.target === els.chronicleOverlay) {
      closeChronicleModal();
      handlers.onCloseChronicle?.();
    }
  });
  els.resourceBar?.addEventListener("click", (event) => {
    const item = event.target.closest("[data-resource-key]");
    if (item) {
      handlers.onSelectResource?.(item.dataset.resourceKey);
    }
  });
  els.heirWarningBanner?.addEventListener("click", () => {
    handlers.onOpenHeirStatus?.();
  });
  els.setupResumeButton?.addEventListener("click", () => {
    handlers.onResumeAutosave?.();
  });
  els.setupLoadSaveButton?.addEventListener("click", () => {
    triggerLoadSavePicker();
  });
  els.loadSaveInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handlers.onLoadSaveFile?.(file);
  });
  els.slaughterButton.addEventListener("click", handlers.onSlaughter);
  els.nextYearButton?.addEventListener("click", handlers.onNextYear);
  els.nextSeasonButton?.addEventListener("click", handlers.onNextSeason);
  els.timerToggle.addEventListener("click", handlers.onToggleAutoplay);
  els.timerSeconds.addEventListener("change", (event) => handlers.onTimerSeconds(event.target.value));
  els.closePanel.addEventListener("click", () => {
    closePanel();
    handlers.onClosePanel?.();
  });
  els.closeSummary.addEventListener("click", () => {
    els.summaryOverlay.classList.add("is-hidden");
    handlers.onCloseSummary?.();
  });
  els.keepPlayingButton?.addEventListener("click", () => {
    els.victoryOverlay?.classList.add("is-hidden");
    handlers.onKeepPlaying?.();
  });
  els.reselectRoadStart?.addEventListener("click", () => handlers.onReselectRoadStart?.());
  els.cancelPlacement.addEventListener("click", handlers.onCancelPlacement);
}

export function renderScenarioSelection(scenarios, onChoose) {
  els.scenarioList.innerHTML = "";

  scenarios.forEach((scenario) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "scenario-card";
    const crestHtml = renderShieldSvg(createFoundingHeraldry(scenario), {
      width: 44,
      height: 52,
      className: "scenario-crest"
    });
    card.innerHTML = `
      <div class="scenario-card-top">
        ${crestHtml}
        <div class="scenario-card-titles">
          <span class="scenario-place">${scenario.placeName}</span>
          <strong>${scenario.familyName}</strong>
        </div>
      </div>
      <span class="scenario-description">${scenario.description}</span>
      <span class="scenario-stats">
        <span title="People">👥 ${scenario.people.length}</span>
        <span title="Food">🌾 ${scenario.stores.food}</span>
        <span title="Wood">🌲 ${scenario.stores.wood}</span>
        <span title="Stone">⛰️ ${scenario.stores.stone}</span>
        <span title="Animals">🐑 ${scenario.stores.livestock}</span>
      </span>
    `;
    card.addEventListener("click", () => onChoose(scenario.id));
    els.scenarioList.append(card);
  });
}

export function renderClerkScenarioSelection(clerkScenarios, baseScenarios, { onPlay, onInspect } = {}) {
  if (!els.clerkScenarioList) return;
  els.clerkScenarioList.innerHTML = "";

  for (const sc of clerkScenarios ?? []) {
    const base = (baseScenarios ?? []).find((entry) => entry.id === sc.baseScenarioId) ?? baseScenarios?.[0];
    const card = document.createElement("div");
    card.className = "clerk-scenario-card";
    const crestHtml = base
      ? renderShieldSvg(createFoundingHeraldry(base), { width: 32, height: 38, compact: true })
      : "";
    const badgeCls = sc.highlightType === "backfire" ? "is-backfire" : "is-neutral";
    card.innerHTML = `
      <div class="scenario-card-top">
        ${crestHtml}
        <div class="scenario-card-titles">
          <span class="century-badge ${badgeCls}">${escapeAttr(sc.badge)}</span>
          <h4>${escapeAttr(sc.title)}</h4>
        </div>
      </div>
      <p>${escapeAttr(sc.shortSummary ?? sc.description)}</p>
      <div class="clerk-scenario-actions">
        <button type="button" class="primary" data-play-clerk="${escapeAttr(sc.id)}">Play (1260)</button>
        <button type="button" data-replay-clerk="${escapeAttr(sc.id)}">100y Replay</button>
      </div>
    `;
    card.querySelector("[data-play-clerk]")?.addEventListener("click", () => onPlay?.(sc.id));
    card.querySelector("[data-replay-clerk]")?.addEventListener("click", () => onInspect?.(sc.id));
    els.clerkScenarioList.append(card);
  }
}

export function updateSetupAutosaveUI(autosaveInfo = {}) {
  if (els.setupResumeButton) {
    if (autosaveInfo.hasSave) {
      els.setupResumeButton.classList.remove("is-hidden");
      els.setupResumeButton.textContent = autosaveInfo.label
        ? `Resume ${autosaveInfo.label}`
        : "Resume saved game";
    } else {
      els.setupResumeButton.classList.add("is-hidden");
      els.setupResumeButton.textContent = "Resume saved game";
    }
  }
  if (els.setupAutosaveNote) {
    if (autosaveInfo.hasSave && autosaveInfo.label) {
      els.setupAutosaveNote.classList.remove("is-hidden");
      els.setupAutosaveNote.textContent = `Autosaved game ready to resume (paused): ${autosaveInfo.label}.`;
    } else if (autosaveInfo.message) {
      els.setupAutosaveNote.classList.remove("is-hidden");
      els.setupAutosaveNote.textContent = autosaveInfo.message;
    } else {
      els.setupAutosaveNote.classList.add("is-hidden");
      els.setupAutosaveNote.textContent = "";
    }
  }
}

export function exitToMenuUI(autosaveInfo = {}) {
  closePanel();
  closeChronicleModal();
  hidePlacement();
  els.hudHeaderBar?.classList.add("is-hidden");
  els.actionDock.classList.add("is-hidden");
  els.timeBlock?.classList.add("is-hidden");
  els.resourceBar.classList.add("is-hidden");
  els.minimapWidget?.classList.add("is-hidden");
  els.urgentRail?.classList.add("is-hidden");
  els.heirWarningBanner?.classList.add("is-hidden");
  els.foodWarningBanner?.classList.add("is-hidden");
  els.successionWarningBanner?.classList.add("is-hidden");
  els.seasonFeedback?.classList.add("is-hidden");
  els.proposalBanner?.classList.add("is-hidden");
  els.seasonDialWrap?.classList.add("is-hidden");
  els.seasonClock.classList.add("is-hidden");
  els.setupOverlay.classList.remove("is-hidden");
  updateSetupAutosaveUI(autosaveInfo);
  notifyUiUpdated();
}

export function startGameUI(state) {
  els.setupOverlay.classList.add("is-hidden");
  els.hudHeaderBar?.classList.remove("is-hidden");
  els.actionDock.classList.remove("is-hidden");
  els.timeBlock?.classList.remove("is-hidden");
  els.resourceBar.classList.remove("is-hidden");
  els.minimapWidget?.classList.remove("is-hidden");
  els.seasonDialWrap?.classList.remove("is-hidden");
  els.seasonClock.classList.remove("is-hidden");
  renderHud(state);
}

export function setCommerceActive(active) {
  els.commerceButton.setAttribute("aria-pressed", active ? "true" : "false");
  els.commerceButton.classList.toggle("is-active", active);
}

export function renderSeasonTimer({ paused, seconds, remainingSeconds, seasonIndex = 0, year = 1100 }) {
  if (document.activeElement !== els.timerSeconds) {
    els.timerSeconds.value = String(seconds);
  }
  els.timerToggle.textContent = paused ? "Play" : "Pause";
  els.timerToggle.setAttribute("aria-pressed", paused ? "true" : "false");
  els.timerCountdown.textContent = paused ? "paused" : `${Math.max(0, remainingSeconds).toFixed(1)}s`;

  const dial = computeSeasonDialState({ seasonIndex, year, seconds, remainingSeconds, paused });
  if (els.seasonDialWheel) {
    els.seasonDialWheel.setAttribute("transform", `rotate(${dial.wheelRotationDeg} 60 88)`);
  }
  if (els.seasonDial) {
    els.seasonDial.setAttribute("aria-label", `${dial.label} (${Math.round(dial.seasonProgress * 100)}% elapsed)`);
  }
}

export function renderHud(state, seasonSummary = null, options = {}) {
  els.title.textContent = state.familyName;
  const era = getEraInfo(state);
  if (els.hudCrest) {
    const foundingHeraldry = state.residences?.[0]?.heraldry ?? createFoundingHeraldry({ id: state.scenarioId });
    els.hudCrest.innerHTML = renderShieldSvg(foundingHeraldry, { width: 28, height: 34, compact: true });
  }
  els.dateChip.textContent = `${getCurrentSeason(state)} · ${state.date.year} · ${era.shortLabel} ▾`;
  els.dateChip.title = `${era.shortLabel}: ${era.name} — ${era.summary} (Click for Era 0-4 Roadmap)`;

  const occupancy = getPeopleOccupancy(state);
  const livingCount = getLivingPeople(state).length;
  const foodSafeTarget = Math.max(8, livingCount * 2);
  const activeKey = options.activeResourceKey ?? null;
  const resources = [
    {
      key: "food",
      icon: "🌾",
      label: "Food",
      value: state.stores.food,
      isLow: (state.stores?.food ?? 0) < foodSafeTarget,
      title: (state.seedReserve ?? 0) > 0 ? `Plus ${state.seedReserve} reserved seed for spring sowing` : ""
    },
    { key: "wood", icon: "🌲", label: "Wood", value: state.stores.wood },
    { key: "stone", icon: "⛰️", label: "Stone", value: state.stores.stone },
    { key: "livestock", icon: "🐑", label: "Animals", value: state.stores.livestock },
    ...(isFeatureUnlocked(state, "iron")
      ? [
          { key: "iron", icon: "⚒️", label: "Iron", value: state.stores?.iron ?? 0 },
          { key: "tools", icon: "🛠️", label: "Tools", value: state.stores?.tools ?? 0 }
        ]
      : []),
    ...(isFeatureUnlocked(state, "gold")
      ? [{ key: "gold", icon: "💰", label: "Gold", value: state.stores?.gold ?? 0 }]
      : []),
    ...(isFeatureUnlocked(state, "renown")
      ? [{ key: "renown", icon: "⭐", label: "Renown", value: state.stores?.renown ?? 0 }]
      : []),
    { key: "people", icon: "👥", label: "People", value: occupancy.label },
    { key: "etxeak", icon: "🏠", label: "Etxeak", value: state.residences.length }
  ];

  els.resourceBar.innerHTML =
    resources
      .map(({ key, icon, label, value, isLow = false, title = "" }) => {
        const delta = seasonSummary?.resourceDeltas?.[key] ?? 0;
        const deltaText = delta === 0 ? "" : `${delta > 0 ? "+" : ""}${delta}`;
        const deltaClass = delta > 0 ? "is-positive" : delta < 0 ? "is-negative" : "";
        const isActive = activeKey === key;
        return `
          <button type="button" class="resource-item${isActive ? " is-active" : ""}${isLow ? " is-low" : ""}" data-resource-key="${key}" aria-label="Inspect ${label}"${title ? ` title="${title}"` : ""}>
            <span class="resource-label"><span class="resource-emoji" aria-hidden="true">${icon}</span>${label}</span>
            <span class="resource-value">${value}</span>
            <span class="resource-delta ${deltaClass}">${deltaText}</span>
          </button>
        `;
      })
      .join("") +
    '<button type="button" class="help-info-btn" data-help-topic="food-seed" aria-label="Help: Food, Seed &amp; Resources">ⓘ</button>';

  renderInvasionBanner(state, options.invasionHandlers);
  renderFoodWarningBanner(state, options.foodHandlers);
  renderSuccessionWarningBanner(state, options.successionHandlers);
  renderHeirWarningBanner(state);
  renderProposalBanner(state, options.proposalHandlers);
  renderSeasonFeedback(options.suppressFeedback ? null : seasonSummary);

  const urgentElements = [
    els.invasionBanner,
    els.foodWarningBanner,
    els.successionWarningBanner,
    els.heirWarningBanner,
    els.proposalBanner
  ].filter((el) => el && !el.classList.contains("is-hidden"));

  const urgentCount = urgentElements.length;
  if (els.urgentRail) {
    els.urgentRail.classList.toggle("is-hidden", urgentCount === 0);
  }
  if (els.urgentSummaryToggle && els.urgentCards) {
    const hasMultiple = urgentCount > 1;
    const expanded = Boolean(options.mobileUrgentExpanded);
    els.urgentSummaryToggle.classList.toggle("is-hidden", !hasMultiple);
    els.urgentSummaryToggle.classList.toggle("has-multiple", hasMultiple);
    els.urgentSummaryToggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    els.urgentSummaryToggle.innerHTML = hasMultiple
      ? `<span>⚠ ${urgentCount} Urgent Alerts</span><span>${expanded ? "Hide ▴" : "Inspect ▾"}</span>`
      : "";
    els.urgentCards.classList.toggle("is-collapsed-mobile", hasMultiple && !expanded);
  }

  const inheritableCount = (state.residences ?? []).filter((r) => r.opened && isEtxeInheritable(state, r)).length;
  const heirMissing = getFamilyHeirWarningState(state).hasWarning ? 1 : 0;
  const proposalsCount = state?.proposals?.enabled ? (state.proposals.items ?? []).length : 0;
  const familyAlerts = inheritableCount + heirMissing + (proposalsCount > 0 ? 1 : 0);
  if (els.familyAlertPip) {
    els.familyAlertPip.textContent = String(familyAlerts);
    els.familyAlertPip.classList.toggle("is-hidden", familyAlerts === 0);
  }

  els.slaughterButton.classList.toggle("is-hidden", getCurrentSeason(state) !== "Autumn");
  const shipsUnlocked = isFeatureUnlocked(state, "ships");
  els.voyagesButton?.classList.remove("is-hidden");
  els.voyagesButton?.classList.toggle("is-locked-era", !shipsUnlocked);
  if (els.voyagesDockLabel) {
    els.voyagesDockLabel.textContent = shipsUnlocked ? "Voyages" : "Eras · Sea";
  }
  notifyUiUpdated();
}

export function renderFoodWarningBanner(state, handlers = {}) {
  if (!els.foodWarningBanner) return;
  const livingCount = getLivingPeople(state).length;
  const foodSafe = Math.max(8, livingCount * 2);
  const currentFood = state?.stores?.food ?? 0;
  if (currentFood >= foodSafe) {
    els.foodWarningBanner.classList.add("is-hidden");
    els.foodWarningBanner.innerHTML = "";
    return;
  }
  els.foodWarningBanner.innerHTML = `
    <div>
      <strong>🌾 Low Food Reserve (${currentFood} / ${foodSafe} safe)</strong>
      <div class="muted">Seed reserve: ${state?.seedReserve ?? 0} · Add fields/fisheries or slaughter sheep in Autumn.</div>
    </div>
    <div class="urgent-card-actions">
      <button type="button" class="help-info-btn" data-help-topic="food-seed" aria-label="Help: Food &amp; Seed Reserve">ⓘ</button>
      <button id="food-plan-button" class="urgent-cta" type="button">Food Plan</button>
    </div>
  `;
  els.foodWarningBanner.querySelector("#food-plan-button")?.addEventListener("click", () => {
    handlers.onOpenFood?.();
  });
  els.foodWarningBanner.classList.remove("is-hidden");
}

export function renderSuccessionWarningBanner(state, handlers = {}) {
  if (!els.successionWarningBanner) return;
  const inheritable = (state?.residences ?? []).filter((r) => r.opened && isEtxeInheritable(state, r));
  if (inheritable.length === 0) {
    els.successionWarningBanner.classList.add("is-hidden");
    els.successionWarningBanner.innerHTML = "";
    return;
  }
  const first = inheritable[0];
  const heirs = getEligibleEtxeHeirs(state, first.id);
  const moreLabel = inheritable.length > 1 ? ` (+${inheritable.length - 1} more)` : "";
  els.successionWarningBanner.innerHTML = `
    <div>
      <strong>🏛️ ${escapeSvgText(first.name)} needs succession${moreLabel}</strong>
      <div class="muted">${heirs.length > 0 ? `${heirs.length} eligible heir(s) ready` : "No adult heir ready yet"}</div>
    </div>
    <div class="urgent-card-actions">
      <button type="button" class="help-info-btn" data-help-topic="succession-heir" aria-label="Help: Succession &amp; Heir Risk">ⓘ</button>
      <button id="urgent-inherit-button" class="urgent-cta" type="button">${heirs.length > 0 ? "Arrange Heir" : "Inspect"}</button>
    </div>
  `;
  els.successionWarningBanner.querySelector("#urgent-inherit-button")?.addEventListener("click", () => {
    if (heirs.length > 0) handlers.onArrangeInheritance?.(first.id);
    else handlers.onOpenFamily?.(first.id);
  });
  els.successionWarningBanner.classList.remove("is-hidden");
}

export function renderHeirWarningBanner(state) {
  if (!els.heirWarningBanner) return;
  const heirWarning = getFamilyHeirWarningState(state);
  if (!heirWarning.hasWarning) {
    els.heirWarningBanner.classList.add("is-hidden");
    els.heirWarningBanner.classList.remove("is-maturing", "is-critical");
    els.heirWarningBanner.innerHTML = "";
    return;
  }

  els.heirWarningBanner.classList.toggle("is-maturing", heirWarning.tone === "maturing");
  els.heirWarningBanner.classList.toggle("is-critical", heirWarning.tone === "critical");
  const ctaLabel = heirWarning.upcomingHeirsCount > 0 ? "View list" : "Details";
  els.heirWarningBanner.innerHTML = `
    <span class="heir-warning-text"><span aria-hidden="true">⚠</span> ${escapeSvgText(heirWarning.detail)}</span>
    <span class="heir-warning-cta">${ctaLabel}</span>
  `;
  els.heirWarningBanner.classList.remove("is-hidden");
}

export function openHeirStatusPanel(state, handlers = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("succession-heir");
  const heirWarning = getFamilyHeirWarningState(state);
  els.panelKicker.textContent = "SUCCESSION";
  els.panelTitle.textContent = "Upcoming heirs";

  const statusText = heirWarning.hasWarning
    ? heirWarning.detail
    : "Eligible working-age unmarried men are available now.";

  const rowsHtml = heirWarning.upcomingHeirs.length
    ? `<div class="heir-candidate-list">${heirWarning.upcomingHeirs
        .map(
          (boy) => `<button type="button" class="heir-candidate-row" data-open-person="${boy.id}">
            <div class="etxe-head">
              <strong>${escapeSvgText(boy.name)}</strong>
              <span>Age ${boy.age}</span>
            </div>
            <div class="etxe-head muted">
              <span>Ready in ${boy.yearsUntilReady} ${boy.yearsUntilReady === 1 ? "year" : "years"}</span>
              <span>Etxe: ${escapeSvgText(boy.residenceName)}</span>
            </div>
          </button>`
        )
        .join("")}</div>`
    : `<p class="muted">No unmarried boys under age ${WORK_AGE} are living in the family yet.</p>`;

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="etxe-roster-card">
        <strong>${escapeSvgText(statusText)}</strong>
        <span class="muted">Boys become eligible heirs at age ${WORK_AGE}.</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Upcoming males (${heirWarning.upcomingHeirsCount})</h3>
      ${rowsHtml}
    </section>
  `;

  els.panelContent.querySelectorAll("[data-open-person]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenPerson?.(button.dataset.openPerson);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function renderProposalBanner(state, handlers = {}) {
  if (!els.proposalBanner) return;
  const items = state?.proposals?.enabled ? state.proposals.items ?? [] : [];
  if (items.length === 0) {
    els.proposalBanner.classList.add("is-hidden");
    els.proposalBanner.innerHTML = "";
    return;
  }

  const first = items[0];
  const kindLabel = first.kind === "founding" ? "Founding Proposal" : "Inheritance Proposal";
  const targetLabel =
    first.residenceName ?? first.proposedEtxeName ?? "New etxe";
  const moreLabel = items.length > 1 ? ` (+${items.length - 1} more)` : "";

  els.proposalBanner.innerHTML = `
    <span><strong>${kindLabel}:</strong> ${targetLabel}${moreLabel} — ${first.triggerReason}</span>
    <div class="urgent-card-actions">
      <button type="button" class="help-info-btn" data-help-topic="succession-heir" aria-label="Help: Proposals &amp; Succession">ⓘ</button>
      <button id="review-proposals-button" class="primary" type="button">Review (${items.length})</button>
    </div>
  `;
  els.proposalBanner.querySelector("#review-proposals-button")?.addEventListener("click", () => {
    handlers.onOpenProposals?.();
  });
  els.proposalBanner.classList.remove("is-hidden");
}

function renderSeasonFeedback(summary) {
  if (!summary) {
    els.seasonFeedback.classList.add("is-hidden");
    els.seasonFeedback.innerHTML = "";
    return;
  }

  const messages = summary.messages.filter((message) => !isRoutineEconomicMessage(message));

  if (messages.length === 0) {
    els.seasonFeedback.classList.add("is-hidden");
    els.seasonFeedback.innerHTML = "";
    return;
  }

  els.seasonFeedback.innerHTML = `
    <strong>${summary.season} ${summary.year}</strong>
    <div class="season-feedback-items">
      ${messages.map((message) => `<span class="season-feedback-item">${message}</span>`).join("")}
    </div>
  `;
  els.seasonFeedback.classList.remove("is-hidden");
}

function isRoutineEconomicMessage(message) {
  return (
    message.startsWith("Household consumption:") ||
    message.includes(": sown (") ||
    message.includes(": could not be sown") ||
    message.includes(": crop tended.") ||
    message.includes(": harvested +") ||
    message.includes(": harvest was lost") ||
    /: \+\d+ wood\.$/.test(message) ||
    /: \+\d+ stone\.$/.test(message) ||
    message.includes(": livestock increased by ") ||
    message.includes("food from animal products") ||
    message.includes("construction work.")
  );
}

export function openFamilyPanel(state, handlers, options = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("auto-jobs");
  els.panelKicker.textContent = "FAMILY";
  els.panelTitle.textContent = state.familyName;

  const genealogy = genealogyHtml(state);
  const etxeSummaries = getFamilyEtxeSummaries(state);
  const outlooks = evaluateSuccessionOutlooks(state);
  const proposalsState = state?.proposals ?? { enabled: true, items: [] };
  const selectedId = etxeSummaries.some((entry) => entry.residence.id === options.selectedResidenceId)
    ? options.selectedResidenceId
    : etxeSummaries[0]?.residence.id;
  const selectedSummary = etxeSummaries.find((entry) => entry.residence.id === selectedId) ?? null;
  const selectedOutlook = outlooks.find((entry) => entry.residenceId === selectedId) ?? null;

  const etxeTabsHtml = etxeSummaries
    .map(({ residence, population, capacity, opened, inheritable }) => {
      const selected = residence.id === selectedId;
      const warning = getEtxeWarningState(state, residence);
      const tabStatus = opened
        ? `${population}/${capacity}${warning.missingHeads ? ` · ⚠ ${warning.missingHeadsLabel}` : ""}`
        : "unopened";
      const miniShield = renderShieldSvg(residence.heraldry, {
        width: 16,
        height: 19,
        compact: true,
        unopened: !opened,
        className: "etxe-tab-shield"
      });
      return `
        <button
          type="button"
          class="etxe-tab ${selected ? "is-selected" : ""}${inheritable || warning.missingHeads ? " is-inheritable" : ""}"
          data-select-etxe="${residence.id}"
          aria-pressed="${selected ? "true" : "false"}"
        >
          ${miniShield}
          <strong>${residence.name}</strong>
          <span>${tabStatus}</span>
        </button>
      `;
    })
    .join("");

  let selectedRosterHtml = '<p class="muted">No etxeak recorded.</p>';
  if (selectedSummary) {
    const {
      residence,
      residents,
      capacity,
      population,
      opened,
      inheritable,
      inheritanceShortReason
    } = selectedSummary;
    const autoDetails = previewAutoOccupationDetails(state);
    const rosterRows = residents.length
      ? residents.map((person) => personRow(state, person, autoDetails)).join("")
      : `<p class="muted">${opened ? "No current living residents in this etxe." : "Built, not yet opened. Open this etxe with a founding couple so people can live here."}</p>`;
    const openAction = !opened
      ? `<button type="button" class="primary wide" data-open-etxe="${residence.id}">Open ${residence.name}</button>`
      : inheritable
        ? `<button type="button" class="primary wide" data-inherit-etxe="${residence.id}">Arrange inheritance</button>`
        : "";
    const rosterCrest = renderShieldSvg(residence.heraldry, {
      width: 50,
      height: 59,
      unopened: !opened,
      className: "etxe-roster-crest"
    });
    const armsLine = opened ? formatHeraldrySummary(residence.heraldry) : "Unblazoned until opened";
    const managingInfo = opened
      ? getResidenceManagingCenter(state, residence.id, { isRoadConnected: isResidenceConnectedToCoords })
      : null;
    const managedByLine =
      managingInfo && managingInfo.centerId !== residence.id
        ? `<span class="muted">Managed by <strong>${escapeSvgText(managingInfo.center.name)}</strong> (${managingInfo.tier}${managingInfo.isOverride ? " · manual override" : ""})</span>`
        : "";
    const rosterTier = getResidenceTier(residence);
    const rosterRadiusLine =
      rosterTier === "hiri"
        ? "5.5 km dispatch"
        : rosterTier === "herri"
          ? "3.0 km unified"
          : `${ETXE_WORK_RADIUS_KM} km work radius`;
    const hubSummaryLine =
      rosterTier === "hiri"
        ? (() => {
            const hs = getHiriSummary(state, residence);
            return `<span class="muted">Urban households: <strong>${hs.householdsUsed}/${hs.householdCap}</strong> · Clerk automation: <strong>${residence.clerk?.enabled ? "On" : "Off"}</strong></span>`;
          })()
        : rosterTier === "herri"
          ? (() => {
              const hs = getHerriSummary(state, residence);
              return `<span class="muted">Hub households: <strong>${hs.householdsUsed}/${hs.householdCap}</strong> · Clerk automation: <strong>${residence.clerk?.enabled ? "On" : "Off"}</strong></span>`;
            })()
          : "";
    selectedRosterHtml = `
      <div class="etxe-roster-card">
        <div class="etxe-roster-hero">
          ${rosterCrest}
          <div class="etxe-roster-details">
            <div class="etxe-head">
              <strong>${residence.name}</strong>
              <span>${opened ? `${population}/${capacity} residents` : "Unopened"}</span>
            </div>
            <span class="muted">Founded ${residence.foundedYear}${inheritable ? ` · ${inheritanceShortReason ?? "Needs heir"}` : ""} · ${rosterRadiusLine}</span>
            ${hubSummaryLine}
            ${managedByLine}
            ${armsLine ? `<span class="etxe-heraldry-summary">${escapeSvgText(armsLine)}</span>` : ""}
            ${selectedOutlook && opened ? `<span class="muted">${selectedOutlook.summary}</span>` : ""}
          </div>
        </div>
        ${openAction}
      </div>
      <div class="etxe-roster-list">${rosterRows}</div>
    `;
  }

  const pendingCount = proposalsState.enabled ? (proposalsState.items?.length ?? 0) : 0;
  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="proposal-toggle-row">
        <div>
          <strong>Household proposals</strong>
          <small class="muted" style="display:block;">Suggest editable inheritance &amp; founding matches (manual confirm)</small>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          ${pendingCount > 0 ? `<button type="button" class="ghost-btn" data-open-proposals="true">Review (${pendingCount})</button>` : ""}
          <button type="button" class="${proposalsState.enabled ? "primary" : "ghost-btn"}" data-toggle-proposals="${proposalsState.enabled ? "off" : "on"}" aria-pressed="${proposalsState.enabled ? "true" : "false"}">${proposalsState.enabled ? "On" : "Off"}</button>
        </div>
      </div>
    </section>
    <section class="panel-section">
      <h3>Etxeak &amp; current households</h3>
      <div class="etxe-picker" role="tablist" aria-label="Family etxeak">${etxeTabsHtml}</div>
      ${selectedRosterHtml}
    </section>
    <section class="panel-section">
      <h3>Family tree &amp; kinship</h3>
      ${genealogy}
    </section>
  `;

  els.panelContent.querySelector("[data-toggle-proposals]")?.addEventListener("click", () => {
    handlers.onToggleProposals?.(!proposalsState.enabled);
  });
  els.panelContent.querySelector("[data-open-proposals]")?.addEventListener("click", () => {
    handlers.onOpenProposals?.();
  });

  els.panelContent.querySelectorAll("[data-select-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onSelectEtxe?.(button.dataset.selectEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-open-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenResidence?.(button.dataset.openEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-inherit-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onStartInheritance?.(button.dataset.inheritEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-occupation]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onOccupation(event.target.dataset.occupation, event.target.value);
    });
  });

  els.panelContent.querySelectorAll("[data-residence]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onMovePerson(event.target.dataset.residence, event.target.value);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
}

function genealogyHtml(state) {
  const heads = state.people.filter((person) => person.role === "head").slice(0, 2);
  const headIds = new Set(heads.map((person) => person.id));
  const children = state.people
    .filter((person) => person.parentIds?.some((parentId) => headIds.has(parentId)))
    .sort((a, b) => b.age - a.age);

  const personLabel = (person) => `
    <span class="genealogy-person ${person.alive ? "" : "is-deceased"}">
      <strong>${person.givenName} ${person.surname}</strong>
      <small>${person.alive ? `${person.age} years` : `died at ${person.age}`}</small>
    </span>
  `;

  const renderSuccessionBranches = (residence) => {
    const pastCount = (residence.pastHeadCouples ?? []).length;
    if (!pastCount) return "";
    const successors = (residence.headPersonIds ?? [])
      .map((id) => state.people.find((person) => person.id === id))
      .filter(Boolean);
    if (!successors.length) return "";
    const successorIds = new Set(successors.map((person) => person.id));
    const successorChildren = state.people
      .filter((person) => person.parentIds?.some((parentId) => successorIds.has(parentId)))
      .sort((a, b) => b.age - a.age);
    return `
      <div class="genealogy-tree">
        <span class="muted">${residence.name} · Gen ${residence.generation ?? pastCount + 1}${residence.inheritedYear ? ` (inherited ${residence.inheritedYear})` : ""}</span>
        <div class="genealogy-couple">
          ${successors.map(personLabel).join('<span class="genealogy-link">×</span>')}
        </div>
        ${successorChildren.length ? `<div class="genealogy-stem" aria-hidden="true"></div><div class="genealogy-children">${successorChildren.map(personLabel).join("")}</div>` : ""}
      </div>
    `;
  };

  const mainEtxe = state.residences.find((entry) => entry.id === "etxe-1");
  const mainSuccessionHtml = mainEtxe ? renderSuccessionBranches(mainEtxe) : "";

  const branchResidences = state.residences.filter(
    (residence) => residence.id !== "etxe-1" && residence.opened && (residence.headPersonIds?.length ?? 0) > 0
  );
  const allBranches = [
    ...(mainSuccessionHtml ? [mainSuccessionHtml] : []),
    ...branchResidences.map((residence) => {
      const branchHeads = (residence.pastHeadCouples?.[0]?.headPersonIds ?? residence.headPersonIds)
        .map((id) => state.people.find((person) => person.id === id))
        .filter(Boolean);
      const branchHeadIds = new Set(branchHeads.map((person) => person.id));
      const branchChildren = state.people
        .filter((person) => person.parentIds?.some((parentId) => branchHeadIds.has(parentId)))
        .sort((a, b) => b.age - a.age);
      return `
        <div class="genealogy-tree">
          <span class="muted">${residence.name} (est. ${residence.openedYear ?? residence.foundedYear})</span>
          <div class="genealogy-couple">
            ${branchHeads.map(personLabel).join('<span class="genealogy-link">×</span>')}
          </div>
          ${branchChildren.length ? `<div class="genealogy-stem" aria-hidden="true"></div><div class="genealogy-children">${branchChildren.map(personLabel).join("")}</div>` : ""}
        </div>
        ${renderSuccessionBranches(residence)}
      `;
    })
  ];

  const branchHtml = allBranches.length
    ? `<div class="genealogy-branches">${allBranches.join("")}</div>`
    : "";

  return `
    <div class="genealogy-tree">
      <div class="genealogy-couple">
        ${heads.map(personLabel).join('<span class="genealogy-link">×</span>')}
      </div>
      <div class="genealogy-stem" aria-hidden="true"></div>
      <div class="genealogy-children">
        ${children.map(personLabel).join("") || '<span class="muted">No children recorded.</span>'}
      </div>
    </div>
    ${branchHtml}
  `;
}

function personRow(state, person, autoDetails = null) {
  const child = person.age < WORK_AGE;
  const details = autoDetails ?? previewAutoOccupationDetails(state);
  const autoTarget = person.occupation === "Auto"
    ? (details.effectiveOccupations.get(person.id) ?? person.autoOccupation ?? null)
    : null;
  const autoReason = person.occupation === "Auto"
    ? (details.autoReasons.get(person.id) ?? person.autoReason ?? "Balanced local demand")
    : null;
  const pausedSiteNote = child
    ? null
    : getPausedSiteNoteForOccupation(state, person.residenceId, person.occupation);
  const pausedSiteHtml = pausedSiteNote
    ? `<span class="paused-site-note">${escapeSvgText(pausedSiteNote)}</span>`
    : "";
  const statusBadgeHtml = child
    ? ""
    : person.occupation === "Auto"
      ? `<span class="auto-reason-badge">${escapeSvgText(`Auto → ${autoTarget ?? "Waiting"} · ${autoReason}`)}</span>`
      : `<span class="auto-reason-badge is-locked">${escapeSvgText(person.occupation === "Unassigned" ? "Locked · Idle" : `Locked · ${person.occupation}`)}</span>`;
  const occupationOptions = OCCUPATIONS.map((occupation) => {
    const unlocked = isOccupationUnlocked(state, occupation);
    const minEra = getOccupationMinEra(occupation);
    const label = unlocked ? occupation : `${occupation} (Era ${minEra})`;
    return `<option value="${occupation}" ${occupation === person.occupation ? "selected" : ""} ${unlocked ? "" : "disabled"}>${label}</option>`;
  }).join("");
  const residenceOptions = state.residences
    .map((residence) => {
      const residents = getResidencePopulation(state, residence.id);
      const capacity = getResidenceCapacity(residence);
      const isCurrent = residence.id === person.residenceId;
      const full = residents >= capacity && !isCurrent;
      const closed = !residence.opened && !isCurrent;
      return `<option value="${residence.id}" ${isCurrent ? "selected" : ""} ${full || closed ? "disabled" : ""}>${residence.name} (${residents}/${capacity})${closed ? " — unopened" : full ? " — full" : ""}</option>`;
    })
    .join("");

  return `
    <div class="person-row">
      <div class="person-head">
        <strong>${person.givenName} ${person.surname}</strong>
        <span>${person.age}</span>
      </div>
      <span class="person-meta">${person.headOfResidenceId ? "Head of " + (state.residences.find((residence) => residence.id === person.headOfResidenceId)?.name ?? "etxe") : child ? "Child" : "Family member"}</span>
      ${statusBadgeHtml}
      ${pausedSiteHtml}
      <div class="person-controls">
        <label>
          Occupation
          <select data-occupation="${person.id}" ${child ? "disabled" : ""}>
            ${occupationOptions}
          </select>
        </label>
        <label>
          Residence
          <select data-residence="${person.id}" ${person.headOfResidenceId ? "disabled" : ""}>
            ${residenceOptions}
          </select>
        </label>
      </div>
    </div>
  `;
}


export function openCommercePanel(state, partnerScenario, handlers, selection = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("commerce-trade");
  const produced = getScenarioProducedResources(partnerScenario);
  const distanceKm = getTradeDistanceKm(state, partnerScenario);
  const transportFoodCost = getTransportFoodCost(distanceKm);
  const tradeYears = getTradeYearsWithFamily(state, partnerScenario.id);

  els.panelKicker.textContent = "COMMERCE";
  els.panelTitle.textContent = partnerScenario.familyName;

  if (produced.length === 0) {
    els.panelContent.innerHTML =
      '<section class="panel-section"><p class="muted">This family has no tradable production.</p></section>';
    els.sidePanel.classList.remove("is-hidden");
    return;
  }

  const defaultReceive = produced.includes(selection.receiveResource)
    ? selection.receiveResource
    : produced[0];
  const defaultGive = TRADEABLE_RESOURCES.includes(selection.giveResource)
    ? selection.giveResource
    : TRADEABLE_RESOURCES.find((resource) => resource !== defaultReceive) ??
      TRADEABLE_RESOURCES[0];
  const requestedAmount = Number(selection.amount);
  const defaultAmount = Number.isInteger(requestedAmount)
    ? Math.min(TRADE_BATCH_MAX, Math.max(1, requestedAmount))
    : 1;
  const amountButtons = Array.from({ length: TRADE_BATCH_MAX }, (_, index) => {
    const amount = index + 1;
    return `<button class="trade-amount-cell" data-trade-amount="${amount}" type="button" aria-label="Trade amount ${amount}">${amount}</button>`;
  }).join("");

  const giveOptions = TRADEABLE_RESOURCES.map(
    (resource) =>
      `<option value="${resource}" ${resource === defaultGive ? "selected" : ""}>${resourceEmoji(resource)} ${getResourceLabel(resource)} (${state.stores[resource] ?? 0}) · val ${getResourceValue(resource)}</option>`
  ).join("");
  const receiveOptions = produced.map(
    (resource) =>
      `<option value="${resource}" ${resource === defaultReceive ? "selected" : ""}>${resourceEmoji(resource)} ${getResourceLabel(resource)} · val ${getResourceValue(resource)}</option>`
  ).join("");

  const giftPreview = isFeatureUnlocked(state, "gifts")
    ? getGiftPreview(state, partnerScenario.id)
    : null;
  const giftSectionHtml = giftPreview
    ? `<section class="panel-section">
        <h3>Diplomatic Gift (Era 4)</h3>
        <p class="muted">${escapeSvgText(giftPreview.reason)}</p>
        <button id="send-gift-confirm" class="ghost-btn wide" type="button" ${giftPreview.ok ? "" : "disabled"}>Send Gift (💰${giftPreview.costGold} → ⭐+${giftPreview.nextRenown} Renown · ${giftPreview.remainingCap}/3 left)</button>
      </section>`
    : "";

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="trade-summary">
        <div class="partner-crest-header">
          ${renderShieldSvg(resolvePartnerHeraldry(partnerScenario), {
            width: 44,
            height: 52,
            className: "partner-crest-svg"
          })}
          <div class="partner-crest-meta">
            <strong>${escapeSvgText(partnerScenario.familyName)} · ${escapeSvgText(partnerScenario.placeName)}</strong>
            <small class="etxe-heraldry-summary">${escapeSvgText(formatHeraldrySummary(resolvePartnerHeraldry(partnerScenario)))}</small>
          </div>
        </div>
        <span>${distanceKm.toFixed(1)} km from your nearest etxe</span>
        <span>Produces: ${produced.map((resource) => resourceEmoji(resource)).join(" ")}</span>
        ${partnerScenario.stores?.gold != null ? `<span>Gold reserve: 💰${partnerScenario.stores.gold}</span>` : ""}
        <span>Trade relationship: ${tradeYears} year${tradeYears === 1 ? "" : "s"}</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Trade</h3>
      <p class="muted">Values: 🌾1 · 🌲2 · ⛰️3 · 🐑3 · 💰10. Equal-value barter; payment rounds up to whole units. Transport: 🌾${transportFoodCost} (1 per started 50 km, free via ports, linked road, or buying 🌾).</p>
      <div class="trade-controls">
        <label>Give<select id="trade-give">${giveOptions}</select></label>
        <label>Receive<select id="trade-receive">${receiveOptions}</select></label>
      </div>
      <div class="trade-amount-block">
        <div class="trade-amount-heading">
          <span>Amount</span>
          <strong id="trade-amount-label">${defaultAmount}</strong>
        </div>
        <div class="trade-amount-grid" role="group" aria-label="Trade amount">${amountButtons}</div>
      </div>
      <div id="trade-quote" class="trade-quote"></div>
      <button id="trade-confirm" class="primary wide" type="button">Trade</button>
    </section>
    ${giftSectionHtml}
  `;

  const giveSelect = els.panelContent.querySelector("#trade-give");
  const receiveSelect = els.panelContent.querySelector("#trade-receive");
  const quote = els.panelContent.querySelector("#trade-quote");
  const confirm = els.panelContent.querySelector("#trade-confirm");
  const amountLabel = els.panelContent.querySelector("#trade-amount-label");
  const amountCells = [...els.panelContent.querySelectorAll("[data-trade-amount]")];
  let currentAmount = defaultAmount;

  const paintAmountCells = () => {
    amountLabel.textContent = String(currentAmount);
    amountCells.forEach((cell) => {
      const amount = Number(cell.dataset.tradeAmount);
      cell.dataset.resource = giveSelect.value;
      cell.classList.toggle("is-filled", amount <= currentAmount);
      cell.classList.toggle("is-selected", amount === currentAmount);
      cell.setAttribute("aria-pressed", amount === currentAmount ? "true" : "false");
    });
  };

  const updateQuote = () => {
    const current = getTradeQuote(
      state,
      partnerScenario,
      giveSelect.value,
      receiveSelect.value,
      currentAmount
    );

    if (!current.ok) {
      quote.textContent = current.message;
      confirm.disabled = true;
      return;
    }

    const totalFood =
      current.transportFoodCost +
      (giveSelect.value === "food" ? current.giveAmount : 0);
    const giveIcon = resourceEmoji(giveSelect.value);
    const receiveIcon = resourceEmoji(receiveSelect.value);

    const transportDisplay = current.seaTradeFree
      ? `🌾0 (free sea trade · normally 🌾${current.normalTransportFoodCost})`
      : current.roadTradeFree
        ? `🌾0 (linked by road · normally 🌾${current.normalTransportFoodCost})`
        : current.foodTradeFree
          ? `🌾0 (free when buying 🌾 · normally 🌾${current.normalTransportFoodCost})`
          : `🌾${current.transportFoodCost} · ${distanceKm.toFixed(1)} km`;

    quote.innerHTML = `
      <div><strong>Receive:</strong> ${receiveIcon} ${current.receiveAmount} · val ${current.targetValue}</div>
      <div><strong>Pay:</strong> ${giveIcon} ${current.giveAmount} · val ${current.giveValuePaid}</div>
      <div><strong>Rounding loss:</strong> ${current.overpayValue} val</div>
      <div><strong>Transport:</strong> ${transportDisplay}</div>
      ${giveSelect.value === "food" ? `<div><strong>Total 🌾 deducted:</strong> 🌾${totalFood}</div>` : ""}
    `;
    confirm.disabled = false;
    confirm.textContent = `Trade ${giveIcon}${current.giveAmount} → ${receiveIcon}${current.receiveAmount}`;
  };

  giveSelect.addEventListener("change", () => {
    paintAmountCells();
    handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
    updateQuote();
  });
  receiveSelect.addEventListener("change", () => {
    handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
    updateQuote();
  });
  amountCells.forEach((cell) => {
    cell.addEventListener("click", () => {
      currentAmount = Number(cell.dataset.tradeAmount);
      paintAmountCells();
      handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
      updateQuote();
    });
  });
  confirm.addEventListener("click", () =>
    handlers.onTrade(
      partnerScenario.id,
      giveSelect.value,
      receiveSelect.value,
      currentAmount
    )
  );
  els.panelContent.querySelector("#send-gift-confirm")?.addEventListener("click", () => {
    handlers.onSendGift?.(partnerScenario.id);
  });
  paintAmountCells();
  handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
  updateQuote();
  els.sidePanel.classList.remove("is-hidden");
}

export function openBuildPanel(state, onStartPlacement) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("two-point-roads");
  els.panelKicker.textContent = "BUILD";
  els.panelTitle.textContent = "Develop the family";

  const projectHtml =
    state.projects.length === 0
      ? '<p class="muted">No active projects.</p>'
      : state.projects
          .map((project) => {
            const percent = Math.round((project.progress / project.workRequired) * 100);
            return `
              <div class="project-row">
                <div class="project-head"><strong>${project.name}</strong><span>⚒️ ${project.progress}/${project.workRequired}</span></div>
                <div class="progress-track"><div class="progress-value" style="width:${percent}%"></div></div>
              </div>
            `;
          })
          .join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="build-panel-head-note muted">
        <span>Roads extend reach; later buildings unlock by calendar Era.</span>
        <button type="button" class="help-info-btn" data-help-topic="eras-settlements" aria-label="Help: Era Unlocks &amp; Settlements">ⓘ</button>
      </div>
      <div class="build-grid">
        ${buildTile("etxe", state)}
        ${buildTile("road", state)}
        ${buildTile("field", state)}
        ${buildTile("fishery", state)}
        ${buildTile("pasture", state)}
        ${buildTile("forest", state)}
        ${buildTile("mine", state)}
        ${buildTile("ironMine", state)}
        ${buildTile("smithy", state)}
        ${buildTile("port", state)}
        ${buildTile("herri", state)}
        ${buildTile("hiri", state)}
        ${buildTile("monument", state)}
      </div>
    </section>
    <section class="panel-section">
      <h3>Active projects</h3>
      ${projectHtml}
    </section>
  `;

  els.panelContent.querySelectorAll("[data-build]").forEach((button) => {
    button.addEventListener("click", () => onStartPlacement(button.dataset.build));
  });

  els.sidePanel.classList.remove("is-hidden");
  notifyUiUpdated();
}

function buildTile(type, state) {
  const definition = BUILD_TYPES[type];
  const shortTitle = BUILD_SHORT_TITLES[type] ?? definition.label;
  const eraLocked = Boolean(definition.minEra && getEraInfo(state).id < definition.minEra);
  const unlockEraInfo = definition.minEra ? ERAS.find((e) => e.id === definition.minEra) : null;
  const costEmojis = eraLocked
    ? `Era ${definition.minEra}${unlockEraInfo ? ` · ${unlockEraInfo.minYear}` : ""}`
    : formatCostEmojis(definition.cost, {
        minLivestock: definition.minLivestock
      });
  const affordable =
    !eraLocked &&
    canAfford(state, definition.cost) &&
    (!definition.minLivestock || (state.stores?.livestock ?? 0) >= definition.minLivestock);

  let reachNote = "";
  if (type === "mine" || type === "ironMine") {
    const evaluations = evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM);
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (eligible.length > 0) {
      reachNote = ` Reachable: ${eligible.map((entry) => entry.deposit.name).join(", ")}.`;
    } else if (evaluations.length > 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      reachNote = ` Nearest: ${nearest.deposit.name} (${nearest.centerDistanceKm.toFixed(1)} km).`;
    }
  } else if (type === "port") {
    const evaluations = evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM);
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (eligible.length > 0) {
      reachNote = ` Reachable: ${eligible.map((entry) => entry.site.name).join(", ")}.`;
    } else if (evaluations.length > 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      reachNote = ` Nearest: ${nearest.site.name} (${nearest.centerDistanceKm.toFixed(1)} km).`;
    }
  }

  const requirementText =
    type === "field"
      ? "Alluvial valley land."
      : type === "fishery"
        ? "Coastal cove, estuary, or major river zone."
        : type === "pasture"
        ? "Meadow or upland grazing."
        : type === "forest"
          ? "Woodland soils or forested slopes."
          : type === "mine"
            ? "Rocky exposed mineral deposit."
            : type === "ironMine"
              ? "Era 1 iron-bearing mineral deposit."
              : type === "smithy"
                ? "Era 1 burdinola turning Iron + Wood into Tools."
                : type === "port"
              ? "Era 2 predefined open-sea port site."
              : type === "herri"
                ? `Era 2 village hub unifying etxe labor across ${HERRI_RADIUS_KM} km (up to 4 households).`
                : type === "hiri"
                  ? `Era 3 chartered town: up to 16 urban households, ${HIRI_RADIUS_KM} km dispatch, Clerks & Policies.`
                  : type === "monument"
                  ? "Era 4 historical 12th-16th c. monument site (Churchman staffing gives annual Renown)."
                  : type === "road"
                  ? "Expands build reach; linking starting etxeak removes trade transport food."
                  : "Stable, drained ground.";
  const tooltip = `${definition.label} · ⚒️${definition.workRequired} work · ${costEmojis} — ${requirementText}${reachNote}`;

  return `
    <button
      type="button"
      class="build-tile${affordable ? "" : " is-unaffordable"}"
      data-build="${type}"
      title="${escapeAttr(tooltip)}"
      aria-label="${escapeAttr(`${shortTitle}, ${costEmojis}`)}"
    >
      <span class="build-tile-icon" data-build-kind="${type}">${buildIconSvg(type)}</span>
      <strong class="build-tile-title">${shortTitle}</strong>
      <span class="build-tile-cost">${costEmojis}</span>
    </button>
  `;
}

export function openResidencePanel(state, residenceId, handlers = {}, options = {}) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return;
  setPanelHelpTopic(residence.opened ? "eras-settlements" : "succession-heir");

  const residents = getLivingPeople(state).filter(
    (person) => person.residenceId === residence.id
  );
  const capacity = getResidenceCapacity(residence);
  const assets = state.assets.filter((asset) => asset.residenceId === residence.id);
  const heads = (residence.headPersonIds ?? [])
    .map((personId) => state.people.find((person) => person.id === personId && person.alive))
    .filter(Boolean);

  const tier = getResidenceTier(residence);
  const herriSummary = tier === "herri" ? getHerriSummary(state, residence) : null;
  const hiriSummary = tier === "hiri" ? getHiriSummary(state, residence) : null;
  const urbanFlow =
    residence.opened && (options.urbanFlow === "urban_marriage" || options.urbanFlow === "urban_inherit")
      ? options.urbanFlow
      : null;
  const targetUrbanHh =
    urbanFlow && options.householdId
      ? (residence.households ?? []).find((hh) => hh.id === options.householdId) ?? null
      : null;
  const isInheritFlow = Boolean(
    residence.opened &&
    ((options.inheritanceFlow && isEtxeInheritable(state, residence)) || urbanFlow === "urban_inherit")
  );
  const tierLabel = tier === "hiri" ? "HIRI" : tier === "herri" ? "HERRI" : "ETXE";
  els.panelKicker.textContent = urbanFlow === "urban_inherit"
    ? "INHERIT HOUSEHOLD"
    : urbanFlow === "urban_marriage"
      ? "FORM HOUSEHOLD"
      : isInheritFlow
        ? `INHERIT ${tierLabel}`
        : residence.opened
          ? tierLabel
          : `OPEN ${tierLabel}`;
  els.panelTitle.textContent = targetUrbanHh ? targetUrbanHh.name : residence.name;

  if (!residence.opened || isInheritFlow || Boolean(urbanFlow)) {
    const targetShieldSvg = renderShieldSvg(residence.heraldry, {
      width: 46,
      height: 55,
      unopened: !residence.opened,
      className: "etxe-roster-crest"
    });
    const inlineMapSvg = renderMinimapSvg(state, {
      width: 280,
      height: 112,
      scope: "family",
      focusResidenceId: residence.id,
      focusLabel: residence.name,
      partnerScenarios: options.partnerScenarios ?? [],
      showBuildRadii: !residence.opened,
      ariaLabel: `Location of ${residence.name}`
    });
    const eligible = isInheritFlow
      ? getEligibleEtxeHeirs(state, residence.id)
      : getEligibleEtxeFounders(state);
    if (!eligible.length) {
      els.panelContent.innerHTML = `
        <section class="panel-section">
          <div class="etxe-heraldry-card">
            ${targetShieldSvg}
            <div class="etxe-capacity-card is-stacked">
              <strong>${urbanFlow ? `${targetUrbanHh?.name ?? residence.name} · ${urbanFlow === "urban_inherit" ? "needs heir" : "awaiting spouse"}` : isInheritFlow ? `${residence.name} · needs heir` : "Built · not yet opened"}</strong>
              <span>${urbanFlow === "urban_marriage" ? "Choose a wife to form a birth-capable household." : isInheritFlow ? "Choose an heir and wife so the household can continue." : "Choose a founding couple so people can move in."}</span>
              <small>Capacity: ${capacity} · Work radius: ${hiriSummary ? `${hiriSummary.radiusKm} km` : herriSummary ? `${herriSummary.radiusKm} km` : `${ETXE_WORK_RADIUS_KM} km`}</small>
            </div>
          </div>
          <div class="inline-minimap-box" data-focus-minimap="true" role="button" tabindex="0" title="Click to center camera on ${escapeSvgText(residence.name)}">
            ${inlineMapSvg}
            <span class="inline-minimap-hint">${isInheritFlow || urbanFlow ? `Camera & minimap centered on ${escapeSvgText(residence.name)}` : `Showing site of ${escapeSvgText(residence.name)}`} · Tap to recenter</span>
          </div>
        </section>
        <section class="panel-section">
          <p class="muted">No eligible unmarried working-age man is available yet.</p>
          ${isInheritFlow || urbanFlow ? `<button type="button" class="ghost-btn" data-cancel-inheritance="${residence.id}">← Back to ${escapeSvgText(residence.name)}</button>` : ""}
        </section>
      `;
      els.panelContent.querySelector("[data-focus-minimap]")?.addEventListener("click", () => {
        handlers.onFocusCoords?.(residence.coords);
      });
      els.panelContent.querySelector("[data-cancel-inheritance]")?.addEventListener("click", () => {
        handlers.onCancelInheritance?.(residence.id);
      });
      els.sidePanel.classList.remove("is-hidden");
      return;
    }

    const selectedManId = eligible.some((person) => person.id === options.selectedManId)
      ? options.selectedManId
      : eligible[0].id;
    const selectedMan = eligible.find((person) => person.id === selectedManId) ?? eligible[0];
    const marriageOptions = getMarriageOptions(state, options.partnerScenarios ?? []);
    const nextGen = ((targetUrbanHh?.generation ?? residence.generation) ?? 1) + 1;
    const targetName = targetUrbanHh?.name ?? residence.name;

    const founderHtml =
      eligible.length === 1
        ? `<div class="founder-selected-card">
             <strong>${selectedMan.givenName} ${selectedMan.surname}</strong>
             <span>${selectedMan.age} yrs · ${selectedMan.occupation}</span>
           </div>`
        : `<div class="founder-picker">${eligible
            .map(
              (person) => `<button type="button" class="founder-chip${person.id === selectedMan.id ? " is-selected" : ""}" data-founder-id="${person.id}">
                <strong>${person.givenName} ${person.surname}</strong>
                <span>${person.age} · ${person.occupation}</span>
              </button>`
            )
            .join("")}</div>`;

    const wifeCardsHtml = marriageOptions
      .map(({ partner, candidate, tradeYears, requiredValue, distanceKm, affordable }) => {
        const discountText =
          tradeYears > 0
            ? `${tradeYears} trade yr${tradeYears === 1 ? "" : "s"} (−${10 - requiredValue})`
            : "0 trade yrs";
        const newEtxeName = `${selectedMan.surname} ${candidate.surname}`;
        const previewLine = isInheritFlow
          ? `Inherits <strong>${escapeSvgText(targetName)}</strong> (Gen ${nextGen}) · ${discountText}${affordable ? "" : " · Need more stores"}`
          : urbanFlow === "urban_marriage"
            ? `Household: <strong>${escapeSvgText(newEtxeName)}</strong> · ${discountText}${affordable ? "" : " · Need more stores"}`
            : `New etxe: <strong>${escapeSvgText(newEtxeName)}</strong> · ${discountText}${affordable ? "" : " · Need more stores"}`;
        const partnerShieldHtml = renderShieldSvg(resolvePartnerHeraldry(partner), {
          width: 32,
          height: 38,
          compact: true,
          className: "wife-partner-shield"
        });
        return `<button type="button" class="wife-option-card wife-option-with-shield${affordable ? "" : " is-unaffordable"}" data-wife-partner="${partner.id}">
          ${partnerShieldHtml}
          <div class="wife-option-body">
            <div class="wife-option-top">
              <div><strong>${candidate.givenName} ${candidate.surname}</strong> <span class="wife-age">${candidate.age} yrs</span></div>
              <span class="marriage-value-badge${tradeYears > 0 ? " is-discounted" : ""}">Value ${requiredValue}</span>
            </div>
            <span class="wife-family-meta">${partner.familyName} · ${partner.placeName} · ${distanceKm.toFixed(1)} km</span>
            <span class="wife-etxe-preview">${previewLine}</span>
          </div>
        </button>`;
      })
      .join("");

    els.panelContent.innerHTML = `
      ${isInheritFlow || urbanFlow ? `<div class="marriage-back-row"><button type="button" class="ghost-btn" data-cancel-inheritance="${residence.id}">← Back to ${escapeSvgText(residence.name)}</button><span class="muted">${urbanFlow === "urban_marriage" ? "Urban household marriage" : `Gen ${nextGen} succession`}</span></div>` : ""}
      <section class="panel-section">
        <div class="etxe-heraldry-card">
          ${targetShieldSvg}
          <div class="etxe-capacity-card is-stacked">
            <strong>${urbanFlow === "urban_marriage" ? `${escapeSvgText(targetName)} · Awaiting spouse` : isInheritFlow ? `${escapeSvgText(targetName)} · Needs heir` : "Built · not yet opened"}</strong>
            <span>${urbanFlow === "urban_marriage" ? `Select a wife to form a birth-capable household in ${escapeSvgText(residence.name)}.` : isInheritFlow ? "Select an inheriting man and a wife to continue this household." : "Choose a founding couple so people can move in."}</span>
            <small>Capacity: ${sortedResidentsForCap(residents.length, capacity)} · Work radius: ${hiriSummary ? `${hiriSummary.radiusKm} km` : herriSummary ? `${herriSummary.radiusKm} km` : `${ETXE_WORK_RADIUS_KM} km`}</small>
          </div>
        </div>
        <div class="inline-minimap-box" data-focus-minimap="true" role="button" tabindex="0" title="Click to center camera on ${escapeSvgText(residence.name)}">
          ${inlineMapSvg}
          <span class="inline-minimap-hint">${isInheritFlow || urbanFlow ? `Location: ${escapeSvgText(residence.name)}` : `New house location: ${escapeSvgText(residence.name)}`} · Tap to recenter</span>
        </div>
      </section>
      <section class="panel-section">
        <h3>${isInheritFlow ? "1. Inheriting heir" : "1. Founding man"}</h3>
        ${founderHtml}
      </section>
      <section class="panel-section">
        <h3>2. Choose wife</h3>
        <p class="muted">Select from the list or tap a ringed family on the map.</p>
        <div class="wife-option-list">${wifeCardsHtml}</div>
      </section>
    `;

    els.panelContent.querySelector("[data-focus-minimap]")?.addEventListener("click", () => {
      handlers.onFocusCoords?.(residence.coords);
    });
    els.panelContent.querySelector("[data-cancel-inheritance]")?.addEventListener("click", () => {
      handlers.onCancelInheritance?.(residence.id);
    });
    els.panelContent.querySelectorAll("[data-founder-id]").forEach((button) => {
      button.addEventListener("click", () =>
        handlers.onSelectFounder?.(button.dataset.founderId)
      );
    });
    els.panelContent.querySelectorAll("[data-wife-partner]").forEach((button) => {
      button.addEventListener("click", () =>
        handlers.onSelectWife?.(button.dataset.wifePartner)
      );
    });
    setMarriagePanelMode(true);
    els.sidePanel.classList.remove("is-hidden");
    return;
  }

  setMarriagePanelMode(false);

  const summary = getEtxeHouseholdSummary(state, residence.id);
  const warning = getEtxeWarningState(state, residence);
  const sortedResidents = summary?.residents ?? residents;
  const heirsAvailable = summary?.inheritable ? getEligibleEtxeHeirs(state, residence.id).length : 0;
  const headWarningBadges = warning.badges.filter((badge) => badge.kind === "missing-heads");
  const warningBadgesHtml = headWarningBadges.length
    ? `<div class="etxe-warning-badges">${headWarningBadges
        .map(
          (badge) =>
            `<span class="etxe-warning-pill is-${badge.kind}${badge.tone ? ` is-${badge.tone}` : ""}"><span aria-hidden="true">${badge.icon}</span> ${badge.label}</span>`
        )
        .join("")}</div>`
    : "";
  const calloutCopy = summary?.inheritable
    ? heirsAvailable > 0
      ? `${summary.inheritanceReason ?? `${residence.name} no longer has an active father and mother.`} Arrange inheritance so an heir and wife can carry on the etxe.`
      : `${summary.inheritanceReason ?? `${residence.name} no longer has an active father and mother.`} ${warning.missingSuccessorDetail ?? ""}`.trim()
    : "";
  const inheritanceCalloutHtml = summary?.inheritable
    ? `<section class="panel-section">
        <div class="inheritance-callout">
          <strong>Succession warning</strong>
          ${warningBadgesHtml}
          <span class="muted">${calloutCopy}</span>
          ${heirsAvailable > 0 ? `<button type="button" class="primary wide" data-start-inheritance="${residence.id}">Arrange inheritance</button>` : ""}
        </div>
      </section>`
    : "";
  const assetTypeLabels = {
    field: "Field",
    fishery: "Fishery",
    forest: "Forest",
    pasture: "Pasture",
    mine: "Mine",
    ironMine: "Iron Mine",
    smithy: "Burdinola",
    port: "Port"
  };
  const workRadiusKm = hiriSummary?.radiusKm ?? herriSummary?.radiusKm ?? ETXE_WORK_RADIUS_KM;
  const workableLand = (state.assets ?? [])
    .map((asset) => ({
      asset,
      distanceKm: haversineKm(residence.coords, asset.coords)
    }))
    .filter((entry) => entry.distanceKm <= workRadiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.asset.name.localeCompare(b.asset.name));

  const autoDetails = previewAutoOccupationDetails(state);
  const residentsHtml = sortedResidents.length
    ? sortedResidents.map((person) => personRow(state, person, autoDetails)).join("")
    : '<p class="muted">No residents yet.</p>';
  const landHtml = workableLand.length
    ? workableLand
        .map(
          ({ asset, distanceKm }) =>
            `<div class="asset-row"><strong>${asset.name}</strong><span class="muted">${assetTypeLabels[asset.type] ?? asset.type} · ${distanceKm.toFixed(1)} km</span></div>`
        )
        .join("")
    : `<p class="muted">No fields, forests, pastures, mines, or ports within ${ETXE_WORK_RADIUS_KM} km yet.</p>`;

  const shortages = state.foodSecurity?.shortageSeasonsThisYear ?? 0;
  const birthChancePct = Math.round(annualBirthChance(shortages) * 100);
  const capacityStatusLine = summary?.inheritable
    ? "No births until inheritance is arranged"
    : sortedResidents.length >= capacity
      ? "Full — no births or additional residents"
      : `${capacity - sortedResidents.length} spaces · ${birthChancePct}% birth chance/yr${shortages > 0 ? ` (${shortages} hunger season${shortages === 1 ? "" : "s"})` : ""}`;

  const armsLine = residence.opened ? formatHeraldrySummary(residence.heraldry) : "Unblazoned until opened";
  const residenceCrest = renderShieldSvg(residence.heraldry, {
    width: 48,
    height: 57,
    unopened: !residence.opened,
    className: "etxe-roster-crest"
  });

  const managing = getResidenceManagingCenter(state, residence.id, {
    isRoadConnected: isResidenceConnectedToCoords
  });
  const activeCenterId = managing?.centerId ?? residence.id;
  const settlementOverview = getSettlementOverview(state, activeCenterId, {
    isRoadConnected: isResidenceConnectedToCoords,
    resolveMember: false
  });
  const workPlan = buildSettlementWorkPlan(state, activeCenterId);

  const managingReasonText = (info) => {
    if (!info) return "";
    if (info.reason === "manual_override") return "manual override";
    if (info.reason === "manual_override_independent") return "manual override · independent";
    if (info.reason === "overlap_tiebreak") return "nearest center (overlap tie-break)";
    if (info.reason === "within_radius") return `within ${info.tier} radius`;
    if (info.reason === "isolated_etxe") return "isolated etxe";
    return "settlement center";
  };

  const managingSectionHtml =
    tier === "etxe" && managing
      ? `<section class="panel-section">
          <h3>Settlement management</h3>
          <p class="muted">Managed by <strong>${escapeSvgText(managing.center.name)}</strong> (${managing.tier}${managing.centerId !== residence.id ? ` · ${managing.distanceKm.toFixed(1)} km` : ""} · ${escapeSvgText(managingReasonText(managing))}).</p>
          ${managing.eligibleCenters.length > 0
            ? `<label class="center-override-label">
                <span>Managing center</span>
                <select class="center-override-select" data-center-override="${residence.id}">
                  <option value="" ${!residence.managedByCenterId ? "selected" : ""}>Automatic (${escapeSvgText(managing.eligibleCenters[0].center.name)}, ${managing.eligibleCenters[0].distanceKm.toFixed(1)} km)</option>
                  ${managing.eligibleCenters
                    .map(
                      (entry) =>
                        `<option value="${entry.centerId}" ${residence.managedByCenterId === entry.centerId ? "selected" : ""}>${escapeSvgText(entry.center.name)} (${entry.tier} · ${entry.distanceKm.toFixed(1)} km)</option>`
                    )
                    .join("")}
                  <option value="${residence.id}" ${residence.managedByCenterId === residence.id ? "selected" : ""}>Independent (self-managed)</option>
                </select>
              </label>`
            : ""}
        </section>`
      : "";

  const memberWorksHtml =
    (herriSummary || hiriSummary) && settlementOverview
      ? `<section class="panel-section">
          <h3>Managed worksites &amp; projects</h3>
          <p class="muted">Assigned deterministically to ${escapeSvgText(residence.name)}; overlapping sites assigned to another center are excluded.</p>
          ${settlementOverview.worksites.length || settlementOverview.projects.length
            ? `${settlementOverview.worksites
                .map(
                  (asset) =>
                    `<div class="asset-row"><strong>${escapeSvgText(asset.name)}</strong><span class="muted">${assetTypeLabels[asset.type] ?? asset.type}${isSitePaused(asset) ? " · paused" : ""}</span></div>`
                )
                .join("")}${settlementOverview.projects
                .map(
                  (project) =>
                    `<div class="asset-row"><strong>${escapeSvgText(project.name)}</strong><span class="muted">Project ${project.progress}/${project.workRequired}${isSitePaused(project) ? " · paused" : ""}</span></div>`
                )
                .join("")}`
            : '<p class="muted">No worksites or projects currently assigned here.</p>'}
        </section>`
      : "";

  const workPlanSectionHtml = workPlan
    ? `<section class="panel-section">
        <h3>Seasonal work plan (${escapeSvgText(workPlan.season)} ${workPlan.year})</h3>
        <p class="muted">Preview matches seasonal resolution · <strong>${workPlan.summary.assignedCount}</strong> assigned · <strong>${workPlan.summary.vacantCount}</strong> vacant${workPlan.summary.pausedCount ? ` · <strong>${workPlan.summary.pausedCount}</strong> paused` : ""}${workPlan.summary.blockedCount ? ` · <strong>${workPlan.summary.blockedCount}</strong> waiting` : ""}</p>
        ${workPlan.slots.length
          ? `<div class="work-plan-list">${workPlan.slots
              .map(
                (slot) => `<div class="work-plan-row is-${slot.status}" data-reason-code="${escapeSvgText(slot.reasonCode)}">
                  <div class="work-plan-top">
                    <strong>${escapeSvgText(slot.targetName)}</strong>
                    <span class="work-plan-pill is-${slot.status}">${escapeSvgText(slot.status === "filled" ? slot.occupation : slot.status)}</span>
                  </div>
                  <span class="work-plan-meta">${slot.workerName ? `${escapeSvgText(slot.workerName)} · ` : ""}${escapeSvgText(slot.reason)}</span>
                </div>`
              )
              .join("")}</div>`
          : '<p class="muted">No workable sites or projects in this settlement.</p>'}
      </section>`
    : "";

  const herriSectionHtml = herriSummary
    ? `<section class="panel-section">
        <h3>Herri district (${herriSummary.radiusKm} km)</h3>
        <p class="muted">Manages ${herriSummary.unifiedEtxeak.length + 1}/${herriSummary.householdCap} linked etxeak · Real households inside hub: <strong>${herriSummary.householdsUsed}/${herriSummary.householdCap}</strong> · Clerks: <strong>${herriSummary.clerks}</strong></p>
        ${herriSummary.unifiedEtxeak.length ? herriSummary.unifiedEtxeak.map((member) => `<div class="asset-row"><strong>${escapeSvgText(member.name)}</strong><span class="muted">👥 ${getResidencePopulation(state, member.id)}/${getResidenceCapacity(member)}</span></div>`).join("") : '<p class="muted">No member etxeak assigned within 3.0 km yet.</p>'}
      </section>`
    : "";

  const hubSummary = hiriSummary ?? herriSummary;
  const urbanHouseholdsHtml = hubSummary
    ? `<section class="panel-section">
        <h3>${tier === "hiri" ? "Urban" : "Village"} households (${hubSummary.householdsUsed}/${hubSummary.householdCap})</h3>
        <p class="muted">Real named household records · <strong>${hubSummary.activeCouplesCount}</strong> active couple${hubSummary.activeCouplesCount === 1 ? "" : "s"} · <strong>${hubSummary.awaitingSpouseCount}</strong> awaiting spouse · <strong>${hubSummary.needsSuccessionCount}</strong> needing succession</p>
        ${hubSummary.households?.length
          ? `<div class="urban-household-list">${hubSummary.households
              .map((hh) => {
                const statusLabel =
                  hh.status === "active_couple"
                    ? "Active couple"
                    : hh.status === "awaiting_spouse"
                      ? "Awaiting spouse"
                      : hh.status === "needs_succession"
                        ? "Needs succession"
                        : "Vacant";
                const canMarry = hh.status === "awaiting_spouse";
                const canInherit = hh.status === "needs_succession" || (hh.status === "vacant" && hh.inheritable);
                return `<div class="urban-household-card is-${escapeSvgText(hh.status)}">
                  <div class="urban-household-top">
                    <strong>${escapeSvgText(hh.name)} <small class="muted">Gen ${hh.generation}</small></strong>
                    <span class="work-plan-pill is-${hh.status === "active_couple" ? "filled" : hh.status === "needs_succession" ? "vacant" : "paused"}">${escapeSvgText(statusLabel)}</span>
                  </div>
                  <span class="work-plan-meta">👥 ${hh.members.length} resident${hh.members.length === 1 ? "" : "s"}${hh.heads.length ? ` · Heads: ${hh.heads.map((h) => escapeSvgText(`${h.givenName} ${h.surname}`)).join(" & ")}` : ""}</span>
                  ${hh.blocker ? `<span class="urban-hh-blocker">${escapeSvgText(hh.blocker)}</span>` : ""}
                  ${canMarry ? `<button type="button" class="ghost-btn urban-hh-action" data-urban-marry="${escapeSvgText(hh.id)}">Marry &amp; form couple</button>` : ""}
                  ${canInherit ? `<button type="button" class="ghost-btn urban-hh-action" data-urban-inherit="${escapeSvgText(hh.id)}">Arrange succession</button>` : ""}
                </div>`;
              })
              .join("")}</div>`
          : `<p class="muted">No residents in ${escapeSvgText(residence.name)} yet. Arrivals form real named households automatically.</p>`}
      </section>`
    : "";

  let clerkSectionHtml = "";
  if (tier === "herri" || tier === "hiri") {
    const clerkUnlocked = isOccupationUnlocked(state, "Clerk");
    const clerkCfg = residence.clerk ?? {
      enabled: false,
      policy: { reservePreset: "balanced", conserveOnlyHeir: true },
      priorities: [],
      goals: [],
      lastReport: null
    };
    const activeClerks = clerkUnlocked ? getSettlementActiveClerks(state, residence.id) : [];
    const reserveFloor = getSettlementReserveFloor(state, residence);
    const evaluatedGoals = clerkCfg.goals?.length ? evaluateSettlementGoals(state, residence.id, { mutate: false }) : [];
    const report = clerkCfg.lastReport;
    const statusLine = !clerkUnlocked
      ? "Clerks unlock in Era 3 (1260+). Basic shared work stays active."
      : activeClerks.length === 0
        ? "No Clerk assigned — proposal-only mode active until a Clerk lives in this settlement."
        : `Active Clerk: ${escapeSvgText(`${activeClerks[0].givenName} ${activeClerks[0].surname}`)}`;

    const prioritiesHtml = clerkCfg.priorities?.length
      ? `<div class="priority-chips">${clerkCfg.priorities
          .map(
            (prio) => `<span class="priority-chip">
              <span>${escapeSvgText(prio.label)} · end of ${prio.expiresYear}</span>
              <button type="button" class="priority-chip-btn" data-extend-priority="${escapeSvgText(prio.id)}" title="Extend by 1 year">+1y</button>
              <button type="button" class="priority-chip-btn" data-remove-priority="${escapeSvgText(prio.id)}" aria-label="Remove priority">×</button>
            </span>`
          )
          .join("")}</div>`
      : '<p class="muted">Automatic mode — reassesses food, succession, housing, and shortages every season.</p>';

    const goalsHtml = evaluatedGoals.length
      ? `<div class="clerk-goals-list">${evaluatedGoals
          .map((goal, idx) => {
            const pct = Math.min(100, Math.round(((goal.progress ?? 0) / Math.max(1, goal.target)) * 100));
            const modeLabel = goal.mode === "stockpile" ? "Stockpile" : "Production";
            return `<div class="goal-card is-${escapeSvgText(goal.status)}${goal.paused ? " is-paused" : ""}">
              <div class="goal-card-top">
                <strong>${escapeSvgText(goal.label)}</strong>
                <span class="goal-mode-badge is-${escapeSvgText(goal.mode)}">${modeLabel}</span>
              </div>
              <div class="goal-progress-bar" aria-label="${goal.progress}/${goal.target}">
                <span style="width:${pct}%"></span>
              </div>
              <span class="work-plan-meta">${goal.progress}/${goal.target}${goal.status === "completed" ? " · Completed" : ` · Next: ${escapeSvgText(goal.nextStep ?? "")}`}</span>
              ${goal.blocker ? `<span class="urban-hh-blocker">Blocked: ${escapeSvgText(goal.blocker)}</span>` : ""}
              <div class="goal-actions">
                <input type="number" class="goal-edit-qty" min="1" max="999" value="${goal.target}" data-goal-edit="${escapeSvgText(goal.id)}" aria-label="Edit goal quantity" title="Edit target quantity" />
                <button type="button" class="ghost-btn goal-btn" data-goal-move="${escapeSvgText(goal.id)}" data-goal-delta="-1" ${idx === 0 ? "disabled" : ""} aria-label="Move goal up">↑</button>
                <button type="button" class="ghost-btn goal-btn" data-goal-move="${escapeSvgText(goal.id)}" data-goal-delta="1" ${idx === evaluatedGoals.length - 1 ? "disabled" : ""} aria-label="Move goal down">↓</button>
                <button type="button" class="ghost-btn goal-btn" data-goal-pause="${escapeSvgText(goal.id)}">${goal.paused ? "Resume" : "Pause"}</button>
                <button type="button" class="ghost-btn goal-btn" data-goal-remove="${escapeSvgText(goal.id)}">Remove</button>
              </div>
            </div>`;
          })
          .join("")}</div>`
      : '<p class="muted">No local goals set. Add a target like "Mine 12 iron" or "Craft 8 tools" anytime.</p>';

    const reportHtml = report
      ? `<div class="clerk-report-list">
          <small class="muted">Last report (${escapeSvgText(report.season)} ${report.year}): ${report.actions?.length ?? 0} done · ${report.reservations?.length ?? 0} reserved · ${report.blocked?.length ?? 0} blocked</small>
          ${(report.actions ?? []).slice(0, 4).map((a) => `<div class="clerk-report-line is-action">✓ ${escapeSvgText(a.text)}</div>`).join("")}
          ${(report.reservations ?? []).slice(0, 3).map((r) => `<div class="clerk-report-line is-reserve">⏸ ${escapeSvgText(r.personName)}: ${escapeSvgText(r.reason)}</div>`).join("")}
          ${(report.blocked ?? []).slice(0, 4).map((b) => `<div class="clerk-report-line is-blocked">! ${escapeSvgText(b.target)}: ${escapeSvgText(b.reason)}</div>`).join("")}
        </div>`
      : "";

    clerkSectionHtml = `<section class="panel-section clerk-section">
      <div class="clerk-header-row">
        <h3>Clerk automation</h3>
        <button type="button" class="${clerkCfg.enabled ? "primary" : "ghost-btn"} clerk-toggle-btn" data-toggle-clerk="${clerkCfg.enabled ? "off" : "on"}" aria-pressed="${clerkCfg.enabled ? "true" : "false"}">${clerkCfg.enabled ? "On" : "Off"}</button>
      </div>
      <p class="muted">${statusLine}</p>
      <div class="clerk-policy-grid">
        <label class="center-override-label">
          <span>Reserve floor</span>
          <select class="center-override-select" data-clerk-reserve="${escapeSvgText(residence.id)}">
            ${Object.values(CLERK_RESERVE_PRESETS)
              .map(
                (preset) =>
                  `<option value="${preset.id}" ${(clerkCfg.policy?.reservePreset ?? "balanced") === preset.id ? "selected" : ""}>${escapeSvgText(preset.label)}</option>`
              )
              .join("")}
          </select>
        </label>
        <small class="muted">Floor now: Food ${reserveFloor.food} · Wood ${reserveFloor.wood} · Stone ${reserveFloor.stone} · Animals ${reserveFloor.livestock}</small>
        <label class="clerk-checkbox-row">
          <input type="checkbox" data-clerk-conserve="${escapeSvgText(residence.id)}" ${clerkCfg.policy?.conserveOnlyHeir !== false ? "checked" : ""} />
          <span>Conserve last eligible heir for urgent succession</span>
        </label>
      </div>
      <div class="clerk-subsection">
        <h4>Temporary priorities</h4>
        ${prioritiesHtml}
        <div class="clerk-inline-form">
          <select class="center-override-select" id="clerk-priority-kind">
            ${Object.values(CLERK_PRIORITY_KINDS)
              .map((p) => `<option value="${p.id}">${escapeSvgText(p.label)}</option>`)
              .join("")}
          </select>
          <button type="button" class="ghost-btn" data-add-priority="${escapeSvgText(residence.id)}">Add</button>
        </div>
      </div>
      <div class="clerk-subsection">
        <h4>Local goals</h4>
        ${goalsHtml}
        <div class="clerk-goal-form">
          <select class="center-override-select" id="clerk-goal-mode" aria-label="Goal mode">
            <option value="production">Production</option>
            <option value="stockpile">Stockpile</option>
          </select>
          <select class="center-override-select" id="clerk-goal-metric" aria-label="Goal target">
            ${CLERK_GOAL_METRICS.map((m) => `<option value="${m}">${escapeSvgText(m)}</option>`).join("")}
          </select>
          <input class="clerk-goal-qty" id="clerk-goal-qty" type="number" min="1" max="999" value="8" aria-label="Goal quantity" />
          <button type="button" class="ghost-btn" data-add-goal="${escapeSvgText(residence.id)}">Add</button>
        </div>
      </div>
      ${reportHtml}
    </section>`;
  }

  const hiriSectionHtml = hiriSummary
    ? `<section class="panel-section">
        <h3>Hiri charter & policies (${hiriSummary.radiusKm} km)</h3>
        <p class="muted">Urban households: <strong>${hiriSummary.householdsUsed}/${hiriSummary.householdCap}</strong> · Member etxeak: <strong>${hiriSummary.memberEtxeak?.length ?? 0}</strong> · Clerks: <strong>${hiriSummary.clerks}</strong> · Merchants: <strong>${hiriSummary.merchants}</strong> · Policy upkeep: <strong>💰${hiriSummary.upkeepGold}/yr</strong></p>
        ${(hiriSummary.memberEtxeak?.length ?? 0) > 0
          ? `<div class="etxe-member-list">${hiriSummary.memberEtxeak
              .map(
                (member) =>
                  `<div class="asset-row"><strong>${escapeSvgText(member.name)}</strong><span class="muted">👥 ${getResidencePopulation(state, member.id)}/${getResidenceCapacity(member)}</span></div>`
              )
              .join("")}</div>`
          : ""}
        <div class="hiri-policy-list">
          ${getHiriPoliciesCatalog()
            .map((policy) => {
              const active = hiriSummary.policies.includes(policy.id);
              return `<button type="button" class="wife-option-card${active ? " is-selected" : ""}" data-hiri-policy="${policy.id}">
                <div class="wife-option-top">
                  <strong>${active ? "✓ " : ""}${escapeSvgText(policy.label)}</strong>
                  <span class="marriage-value-badge">💰${policy.upkeepGold}/yr</span>
                </div>
                <span class="wife-family-meta">${escapeSvgText(policy.summary)}</span>
              </button>`;
            })
            .join("")}
        </div>
      </section>`
    : "";

  setMarriagePanelMode(false);
  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="etxe-heraldry-card">
        ${residenceCrest}
        <div class="etxe-capacity-card">
          <strong>👥 ${sortedResidents.length}/${capacity}</strong>
          <span>${capacityStatusLine}</span>
          <small>Gen ${summary?.generation ?? 1} · Work radius: ${hiriSummary ? `${hiriSummary.radiusKm} km dispatch` : herriSummary ? `${herriSummary.radiusKm} km unified` : `${ETXE_WORK_RADIUS_KM} km`}</small>
          ${armsLine ? `<small class="etxe-heraldry-summary">${escapeSvgText(armsLine)}</small>` : ""}
        </div>
      </div>
    </section>
    ${managingSectionHtml}
    ${clerkSectionHtml}
    ${urbanHouseholdsHtml}
    ${hiriSectionHtml}
    ${herriSectionHtml}
    ${memberWorksHtml}
    ${workPlanSectionHtml}
    ${inheritanceCalloutHtml}
    <section class="panel-section">
      <h3>Residents</h3>
      <div class="etxe-roster-list">${residentsHtml}</div>
    </section>
    <section class="panel-section">
      <h3>Workable land within ${workRadiusKm} km</h3>
      <p class="muted">Fields, forests, pastures, mines, and ports residents here can reach and work.</p>
      ${landHtml}
    </section>
    ${renderDemolitionSection(
      inspectBuildingDemolition(state, "residence", residence.id),
      "Demolish etxe",
      "Confirm demolish etxe",
      `residence:${residence.id}`,
      Boolean(options.confirmingDemolition)
    )}
  `;

  wireDemolitionActions(
    handlers,
    () => handlers.onRequestConfirm?.("residence", residence.id, inspectBuildingDemolition(state, "residence", residence.id)),
    () => handlers.onCancelConfirm?.("residence", residence.id),
    () => handlers.onDemolish?.("residence", residence.id)
  );

  els.panelContent.querySelector("[data-start-inheritance]")?.addEventListener("click", () => {
    handlers.onStartInheritance?.(residence.id);
  });

  els.panelContent.querySelector("[data-center-override]")?.addEventListener("change", (event) => {
    const value = event.target.value;
    handlers.onSetCenterOverride?.(residence.id, value || null);
  });

  els.panelContent.querySelectorAll("[data-occupation]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onOccupation?.(event.target.dataset.occupation, event.target.value);
    });
  });

  els.panelContent.querySelectorAll("[data-residence]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onMovePerson?.(event.target.dataset.residence, event.target.value);
    });
  });

  els.panelContent.querySelectorAll("[data-hiri-policy]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onToggleHiriPolicy?.(residence.id, button.dataset.hiriPolicy);
    });
  });

  els.panelContent.querySelectorAll("[data-urban-marry]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenUrbanMarriage?.(residence.id, button.dataset.urbanMarry);
    });
  });

  els.panelContent.querySelectorAll("[data-urban-inherit]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenUrbanInheritance?.(residence.id, button.dataset.urbanInherit);
    });
  });

  els.panelContent.querySelector("[data-toggle-clerk]")?.addEventListener("click", (event) => {
    const nextEnabled = event.currentTarget.dataset.toggleClerk === "on";
    handlers.onToggleClerkDelegation?.(residence.id, nextEnabled);
  });

  els.panelContent.querySelector("[data-clerk-reserve]")?.addEventListener("change", (event) => {
    handlers.onUpdateClerkPolicy?.(residence.id, { reservePreset: event.target.value });
  });

  els.panelContent.querySelector("[data-clerk-conserve]")?.addEventListener("change", (event) => {
    handlers.onUpdateClerkPolicy?.(residence.id, { conserveOnlyHeir: event.target.checked });
  });

  els.panelContent.querySelector("[data-add-priority]")?.addEventListener("click", () => {
    const kind = els.panelContent.querySelector("#clerk-priority-kind")?.value;
    if (kind) handlers.onAddClerkPriority?.(residence.id, kind);
  });

  els.panelContent.querySelectorAll("[data-extend-priority]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onExtendClerkPriority?.(residence.id, button.dataset.extendPriority);
    });
  });

  els.panelContent.querySelectorAll("[data-remove-priority]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onRemoveClerkPriority?.(residence.id, button.dataset.removePriority);
    });
  });

  els.panelContent.querySelector("[data-add-goal]")?.addEventListener("click", () => {
    const mode = els.panelContent.querySelector("#clerk-goal-mode")?.value ?? "production";
    const metric = els.panelContent.querySelector("#clerk-goal-metric")?.value ?? "iron";
    const qty = Number(els.panelContent.querySelector("#clerk-goal-qty")?.value ?? 8);
    handlers.onAddClerkGoal?.(residence.id, { mode, metric, target: qty });
  });

  els.panelContent.querySelectorAll("[data-goal-edit]").forEach((input) => {
    input.addEventListener("change", () => {
      const nextTarget = Number(input.value);
      if (Number.isFinite(nextTarget) && nextTarget >= 1) {
        handlers.onUpdateClerkGoal?.(residence.id, input.dataset.goalEdit, { target: nextTarget });
      }
    });
  });

  els.panelContent.querySelectorAll("[data-goal-move]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onReorderClerkGoal?.(
        residence.id,
        button.dataset.goalMove,
        Number(button.dataset.goalDelta ?? 0)
      );
    });
  });

  els.panelContent.querySelectorAll("[data-goal-pause]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onToggleClerkGoalPaused?.(residence.id, button.dataset.goalPause);
    });
  });

  els.panelContent.querySelectorAll("[data-goal-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onRemoveClerkGoal?.(residence.id, button.dataset.goalRemove);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
}

export function openPersonPanel(state, personId, handlers = {}, seasonSummary = null) {
  setMarriagePanelMode(false);
  const person = getLivingPeople(state).find((entry) => entry.id === personId);
  if (!person) return false;

  const placement =
    getMapPeoplePlacements(state, seasonSummary).find((entry) => entry.person.id === person.id) ?? null;
  const residence =
    placement?.residence ?? state.residences.find((entry) => entry.id === person.residenceId) ?? null;
  const kind = placement?.kind ?? (person.age < 3 ? "baby" : person.age < WORK_AGE ? "child" : "idle");
  const statusText = placement?.statusText ?? (residence ? `At ${residence.name}` : "In household");

  setPanelHelpTopic("auto-jobs");
  els.panelKicker.textContent = kind === "baby" ? "BABY" : kind === "child" ? "CHILD" : "PERSON";
  els.panelTitle.textContent = formatShortName(person);

  const fullSurnames = getPersonSurnames(person);
  const fullNameLine = fullSurnames.length > 1 ? `<span class="muted">Full name: ${escapeAttr(formatFullName(person))}</span>` : "";

  const autoPreview = person.occupation === "Auto" ? previewAutoOccupations(state) : null;
  const plannedAuto = autoPreview?.get(person.id) ?? person.autoOccupation ?? null;
  const roleHint =
    kind === "baby"
      ? "Infant · gathered around the etxe until old enough to work."
      : kind === "child"
        ? `Child · begins working at age ${WORK_AGE}.`
        : kind === "worker"
          ? person.occupation === "Auto"
            ? `Auto · working as ${plannedAuto ?? "assigned"}`
            : `Active occupation: ${person.occupation}`
          : person.occupation === "Auto"
            ? plannedAuto
              ? `Auto · filling ${plannedAuto}`
              : "Auto · waiting for an open local job."
            : person.occupation === "Unassigned"
              ? "Unassigned · waiting around the etxe."
              : `${person.occupation} · currently at the etxe.`;

  const residenceButtonHtml = residence
    ? `<button type="button" class="ghost-btn" data-open-residence="${residence.id}">View ${residence.name}</button>`
    : "";

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="person-status-card">
        <strong>${statusText}</strong>
        ${fullNameLine}
        <span class="muted">${roleHint}</span>
        <div class="person-status-actions">
          ${residenceButtonHtml}
          <button type="button" class="ghost-btn" data-open-chronicle="${person.id}">Life chronicle</button>
        </div>
      </div>
    </section>
    <section class="panel-section">
      ${personRow(state, person)}
    </section>
  `;

  els.panelContent.querySelectorAll("[data-occupation]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onOccupation?.(event.target.dataset.occupation, event.target.value);
    });
  });

  els.panelContent.querySelectorAll("[data-residence]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onMovePerson?.(event.target.dataset.residence, event.target.value);
    });
  });

  els.panelContent.querySelector("[data-open-residence]")?.addEventListener("click", (event) => {
    handlers.onOpenResidence?.(event.currentTarget.dataset.openResidence);
  });

  els.panelContent.querySelector("[data-open-chronicle]")?.addEventListener("click", (event) => {
    handlers.onOpenChronicle?.(event.currentTarget.dataset.openChronicle);
  });

  els.sidePanel.classList.remove("is-hidden");
  return true;
}

function escapeSvgText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderLifeTimelineSvg(state, timeline, selectedPersonId = "all") {
  const labelWidth = 172;
  const rightPad = 24;
  const groupHeaderHeight = 22;
  const trackHeight = 30;
  const headerHeight = 26;
  const bottomPad = 14;
  const totalTicks = Math.max(4, timeline.endTick - timeline.startTick);
  const pxPerTick = Math.max(14, Math.min(44, Math.floor(660 / totalTicks)));
  const plotWidth = Math.max(360, totalTicks * pxPerTick);
  const svgWidth = labelWidth + plotWidth + rightPad;
  const groups = Array.isArray(timeline.etxeGroups) && timeline.etxeGroups.length > 0
    ? timeline.etxeGroups
    : [{ id: "all", label: state.familyName, rows: timeline.rows }];
  const totalRowsHeight = groups.reduce(
    (sum, group) => sum + groupHeaderHeight + group.rows.length * trackHeight,
    0
  );
  const svgHeight = headerHeight + Math.max(trackHeight, totalRowsHeight) + bottomPad;
  const tickToX = (tick) =>
    labelWidth + ((tick - timeline.startTick) / totalTicks) * plotWidth;

  const axisHtml = timeline.yearTicks
    .map(({ year, tick }) => {
      const x = tickToX(tick).toFixed(1);
      return `<g class="chronicle-axis-tick">
        <line x1="${x}" y1="${headerHeight - 4}" x2="${x}" y2="${svgHeight - bottomPad}" />
        <text x="${x}" y="15" text-anchor="middle">${year}</text>
      </g>`;
    })
    .join("");

  const presentX = tickToX(timeline.currentTick).toFixed(1);
  let cursorY = headerHeight;
  const rowsHtml = groups
    .map((group) => {
      const groupY = cursorY;
      cursorY += groupHeaderHeight;
      const groupHeadHtml = `<g class="chronicle-etxe-band">
        <rect x="0" y="${groupY}" width="${svgWidth}" height="${groupHeaderHeight}" fill="rgba(23, 38, 31, 0.06)" />
        <text x="10" y="${groupY + 15}" class="chronicle-etxe-band-label">${escapeSvgText(group.label)} (${group.rows.length})</text>
      </g>`;
      const memberHtml = group.rows
        .map((row) => {
          const y = cursorY;
          cursorY += trackHeight;
          const barY = y + 6;
          const barH = 16;
          const midY = barY + barH / 2;
          const isSelected = selectedPersonId === row.person.id;
          const nameText = row.alive
            ? `${row.person.givenName} (${row.person.age})`
            : `${row.person.givenName} · ${row.deathSummary ?? "Deceased"}`;

          const barsHtml = row.spells
            .map((spell) => {
              const x1 = tickToX(spell.startTick);
              const x2 = tickToX(spell.endTick);
              const w = Math.max(6, x2 - x1);
              const color = OCCUPATION_COLORS[spell.occupation] ?? OCCUPATION_COLORS.Unassigned;
              const safeTitle = escapeSvgText(
                `${formatFullName(row.person)}: ${spell.occupation} (${spell.startLabel} – ${spell.endLabel})`
              );
              const textHtml =
                w >= 54
                  ? `<text x="${(x1 + 5).toFixed(1)}" y="${midY + 3.5}" class="chronicle-bar-label">${escapeSvgText(spell.occupation)}</text>`
                  : "";
              return `<g class="chronicle-spell">
                <rect x="${x1.toFixed(1)}" y="${barY}" width="${w.toFixed(1)}" height="${barH}" rx="4" fill="${color}" />
                ${textHtml}
                <title>${safeTitle}</title>
              </g>`;
            })
            .join("");

          const eventsHtml = row.events
            .map((ev) => {
              const cx = tickToX(ev.tick);
              const meta = EVENT_CATEGORIES[ev.category] ?? EVENT_CATEGORIES.household;
              const tip = escapeSvgText(`${formatChronicleDate(ev.year, ev.seasonIndex)} · ${ev.text}`);
              if (ev.category === "birth") {
                return `<polygon points="${cx.toFixed(1)},${midY - 5} ${(cx + 5).toFixed(1)},${midY} ${cx.toFixed(1)},${midY + 5} ${(cx - 5).toFixed(1)},${midY}" fill="${meta.color}" stroke="#fbf8f1" stroke-width="1.4"><title>${tip}</title></polygon>`;
              }
              if (ev.category === "death") {
                return `<g class="chronicle-pin-death">
                  <circle cx="${cx.toFixed(1)}" cy="${midY}" r="5" fill="${meta.color}" stroke="#fbf8f1" stroke-width="1.3" />
                  <path d="M${(cx - 2.3).toFixed(1)} ${midY - 2.3}L${(cx + 2.3).toFixed(1)} ${midY + 2.3}M${(cx + 2.3).toFixed(1)} ${midY - 2.3}L${(cx - 2.3).toFixed(1)} ${midY + 2.3}" stroke="#fbf8f1" stroke-width="1.4" />
                  <title>${tip}</title>
                </g>`;
              }
              return `<circle cx="${cx.toFixed(1)}" cy="${midY}" r="4.2" fill="${meta.color}" stroke="#fbf8f1" stroke-width="1.3"><title>${tip}</title></circle>`;
            })
            .join("");

          return `<g class="chronicle-svg-row${isSelected ? " is-selected" : ""}${row.alive ? "" : " is-deceased"}" data-timeline-person="${escapeSvgText(row.person.id)}" role="button" tabindex="0">
            <rect x="0" y="${y}" width="${svgWidth}" height="${trackHeight}" class="chronicle-row-bg" />
            <text x="10" y="${midY + 4}" class="chronicle-person-label">${escapeSvgText(nameText)}<title>${escapeSvgText(`${formatFullName(row.person)}${row.deathSummary ? ` (${row.deathSummary})` : ""} — click to filter events`)}</title></text>
            <line x1="${labelWidth}" y1="${midY}" x2="${svgWidth - rightPad}" y2="${midY}" class="chronicle-row-guide" />
            ${barsHtml}
            ${eventsHtml}
          </g>`;
        })
        .join("");
      return groupHeadHtml + memberHtml;
    })
    .join("");

  return `<svg class="chronicle-svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}" role="img" aria-label="Combined family life and occupation timeline">
    ${axisHtml}
    ${rowsHtml}
    <line x1="${presentX}" y1="${headerHeight - 6}" x2="${presentX}" y2="${svgHeight - bottomPad}" class="chronicle-present-line" />
  </svg>`;
}

export function openChronicleModal(state, handlers = {}, filters = {}, options = {}) {
  if (!els.chronicleOverlay || !els.chronicleContent || !state) return;

  const existingWrap = els.chronicleContent.querySelector(".chronicle-graph-wrap");
  const prevScrollLeft = options.preserveScroll && existingWrap ? existingWrap.scrollLeft : null;

  const personId = filters.personId ?? "all";
  const categoryGroup = filters.categoryGroup ?? "all";
  const timeline = buildLifeTimelineData(state);
  const events = queryChronicleEvents(state, { personId, categoryGroup });
  const peopleMap = new Map((state.people ?? []).map((person) => [person.id, person]));

  const occupationLegend = Object.entries(OCCUPATION_COLORS)
    .map(
      ([label, color]) =>
        `<span class="chronicle-legend-item"><i style="background:${color}"></i>${label}</span>`
    )
    .join("");

  const personOptionsHtml = [
    `<option value="all" ${personId === "all" ? "selected" : ""}>All family (${timeline.rows.length})</option>`,
    ...timeline.rows.map(
      ({ person, alive, deathSummary }) =>
        `<option value="${person.id}" ${personId === person.id ? "selected" : ""}>${escapeSvgText(formatFullName(person))}${alive ? "" : ` (${deathSummary})`}</option>`
    )
  ].join("");

  const residenceMap = new Map((state.residences ?? []).map((residence) => [residence.id, residence]));
  const openedResidences = (state.residences ?? []).filter((residence) => residence.opened && residence.heraldry);
  const armorialRibbonHtml = openedResidences.length
    ? `<section class="chronicle-section">
        <div class="chronicle-section-head">
          <h3>House arms</h3>
          <span class="muted">Etxe shields persisted from founding across generations</span>
        </div>
        <div class="chronicle-heraldry-ribbon">
          ${openedResidences
            .map(
              (residence) => `<div class="chronicle-arms-chip" title="${escapeSvgText(formatHeraldrySummary(residence.heraldry))}">
                ${renderShieldSvg(residence.heraldry, { width: 24, height: 28, compact: true })}
                <div>
                  <strong>${escapeSvgText(residence.name)}</strong>
                  <small>Est. ${residence.openedYear ?? residence.foundedYear} · Gen ${residence.generation ?? 1}</small>
                </div>
              </div>`
            )
            .join("")}
        </div>
      </section>`
    : "";

  const etxeRosterHtml = (timeline.etxeGroups ?? [])
    .map((group) => {
      const groupResidence = group.residenceId ? residenceMap.get(group.residenceId) : null;
      const groupCrest =
        groupResidence?.heraldry && groupResidence.opened
          ? renderShieldSvg(groupResidence.heraldry, { width: 18, height: 21, compact: true })
          : "";
      const membersHtml = group.rows
        .map((row) => {
          const fullName = escapeSvgText(formatFullName(row.person));
          const status = row.alive
            ? `Age ${row.person.age} · ${row.person.occupation}`
            : escapeSvgText(row.deathSummary ?? "Deceased");
          return `<button type="button" class="chronicle-etxe-person${personId === row.person.id ? " is-active" : ""}${row.alive ? "" : " is-deceased"}" data-timeline-person="${escapeSvgText(row.person.id)}">
            <strong>${fullName}</strong>
            <span>${status}</span>
          </button>`;
        })
        .join("");
      return `<div class="chronicle-etxe-group">
        <div class="chronicle-etxe-head">
          <span class="chronicle-etxe-title">${groupCrest}<strong>${escapeSvgText(group.label)}</strong></span>
          <span class="muted">${group.rows.length} record${group.rows.length === 1 ? "" : "s"}</span>
        </div>
        <div class="chronicle-etxe-people">${membersHtml}</div>
      </div>`;
    })
    .join("");

  const eventsHtml = events.length
    ? events
        .map((ev) => {
          const cat = EVENT_CATEGORIES[ev.category] ?? EVENT_CATEGORIES.household;
          const evResidence = ev.residenceId ? residenceMap.get(ev.residenceId) : null;
          const evCrestHtml =
            evResidence?.heraldry && evResidence.opened
              ? `<div class="chronicle-entry-crest">${renderShieldSvg(evResidence.heraldry, { width: 22, height: 26, compact: true })}</div>`
              : "";
          const chipsHtml = (ev.personIds ?? [])
            .map((id) => peopleMap.get(id))
            .filter(Boolean)
            .map(
              (person) =>
                `<button type="button" class="chronicle-person-chip${personId === person.id ? " is-active" : ""}" data-chronicle-chip="${person.id}">${person.givenName}</button>`
            )
            .join("");
          return `<article class="chronicle-entry${evCrestHtml ? " has-crest" : ""}">
            ${evCrestHtml}
            <div class="chronicle-entry-body">
              <div class="chronicle-entry-meta">
                <span class="chronicle-date">${formatChronicleDate(ev.year, ev.seasonIndex)}</span>
                <span class="chronicle-cat" style="background:${cat.color}">${cat.label}</span>
                ${chipsHtml}
              </div>
              <p>${escapeSvgText(ev.text)}</p>
            </div>
          </article>`;
        })
        .join("")
    : '<p class="muted">No chronicle events match the current filter.</p>';

  els.chronicleContent.innerHTML = `
    ${armorialRibbonHtml}
    <section class="chronicle-section">
      <div class="chronicle-section-head">
        <h3>Combined life &amp; occupation timeline</h3>
        <span class="muted">Click a person row to filter events · scroll left for earlier years</span>
      </div>
      <div class="chronicle-legend">${occupationLegend}</div>
      <div class="chronicle-graph-wrap">${renderLifeTimelineSvg(state, timeline, personId)}</div>
    </section>
    <section class="chronicle-section">
      <div class="chronicle-section-head">
        <h3>People by etxe</h3>
      </div>
      <div class="chronicle-etxe-groups">${etxeRosterHtml}</div>
    </section>
    <section class="chronicle-section">
      <div class="chronicle-filters">
        <label class="chronicle-person-select">
          Person
          <select data-chronicle-person>${personOptionsHtml}</select>
        </label>
        <div class="chronicle-group-tabs" role="group" aria-label="Event category filter">
          <button type="button" class="chronicle-tab${categoryGroup === "all" ? " is-active" : ""}" data-chronicle-group="all">All</button>
          <button type="button" class="chronicle-tab${categoryGroup === "people" ? " is-active" : ""}" data-chronicle-group="people">People</button>
          <button type="button" class="chronicle-tab${categoryGroup === "economy" ? " is-active" : ""}" data-chronicle-group="economy">Economy &amp; Build</button>
        </div>
        <span class="chronicle-count muted">${events.length} event${events.length === 1 ? "" : "s"}</span>
      </div>
      <div class="chronicle-list">${eventsHtml}</div>
    </section>
  `;

  const graphWrap = els.chronicleContent.querySelector(".chronicle-graph-wrap");
  if (graphWrap) {
    if (prevScrollLeft !== null) {
      graphWrap.scrollLeft = prevScrollLeft;
    } else {
      const targetLeft = computeInitialTimelineScrollLeft(graphWrap.scrollWidth, graphWrap.clientWidth);
      graphWrap.scrollLeft = targetLeft;
      window.requestAnimationFrame(() => {
        graphWrap.scrollLeft = computeInitialTimelineScrollLeft(graphWrap.scrollWidth, graphWrap.clientWidth);
      });
    }
  }

  els.chronicleContent.querySelector("[data-chronicle-person]")?.addEventListener("change", (event) => {
    handlers.onChangeFilter?.({ personId: event.target.value, categoryGroup });
  });

  els.chronicleContent.querySelectorAll("[data-chronicle-group]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onChangeFilter?.({ personId, categoryGroup: button.dataset.chronicleGroup });
    });
  });

  els.chronicleContent.querySelectorAll("[data-timeline-person]").forEach((row) => {
    row.addEventListener("click", () => {
      const clickedId = row.dataset.timelinePerson;
      handlers.onChangeFilter?.({
        personId: personId === clickedId ? "all" : clickedId,
        categoryGroup
      });
    });
  });

  els.chronicleContent.querySelectorAll("[data-chronicle-chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const clickedId = chip.dataset.chronicleChip;
      handlers.onChangeFilter?.({
        personId: personId === clickedId ? "all" : clickedId,
        categoryGroup
      });
    });
  });

  els.chronicleOverlay.classList.remove("is-hidden");
}

export function closeChronicleModal() {
  els.chronicleOverlay?.classList.add("is-hidden");
}

function sortedResidentsForCap(count, capacity) {
  return `${count}/${capacity}`;
}

function setMarriagePanelMode(active) {
  els.sidePanel.classList.toggle("is-marriage", Boolean(active));
}

export function openMarriagePanel(
  state,
  residenceId,
  manId,
  partnerScenario,
  handlers = {},
  options = {}
) {
  setPanelHelpTopic("succession-heir");
  const residence = state.residences.find((entry) => entry.id === residenceId);
  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  const candidate = getMarriageCandidate(state, partnerScenario);
  if (!residence || !founderCheck.ok || !isEligibleFoundingSpouse(candidate)) return;

  const tradeYears = getTradeYearsWithFamily(state, partnerScenario.id);
  const requiredValue = getBrideRequiredValue(state, partnerScenario.id);
  const distanceKm = getTradeDistanceKm(state, partnerScenario);

  const paymentQuotes = getMarriagePaymentResources().map((resource) => ({
    resource,
    icon: resourceEmoji(resource),
    label: getResourceLabel(resource),
    available: state.stores?.[resource] ?? 0,
    ...getBridePaymentQuote(state, partnerScenario.id, resource)
  }));

  const requestedQuote = paymentQuotes.find((q) => q.resource === options.paymentResource && q.ok && q.affordable);
  let selectedPayment =
    requestedQuote?.resource ??
    paymentQuotes.find((q) => q.ok && q.affordable && q.overpayValue === 0)?.resource ??
    paymentQuotes.find((q) => q.ok && q.affordable)?.resource ??
    paymentQuotes[0]?.resource ??
    "food";

  const isInheritMode = options.mode === "inherit" || options.mode === "urban_inherit";
  const isUrbanMode = options.mode === "urban_marriage" || options.mode === "urban_inherit";
  const targetHh = isUrbanMode && options.householdId
    ? (residence.households ?? []).find((hh) => hh.id === options.householdId) ?? null
    : null;
  const targetLabel = targetHh?.name ?? residence.name;
  const nextGen = ((targetHh?.generation ?? residence.generation) ?? 1) + 1;
  const newEtxeName = `${man.surname} ${candidate.surname}`;
  const slotsNeeded = man.residenceId === residence.id ? 1 : 2;
  const relocationPlan = !isInheritMode || isUrbanMode
    ? { ok: true, overflow: 0, moves: [], reason: "" }
    : planSuccessionRelocations(state, residence.id, man.id, slotsNeeded);
  const relocationHtml = !isInheritMode || (relocationPlan.overflow === 0 && relocationPlan.ok)
    ? ""
    : relocationPlan.ok
      ? `<section class="panel-section">
          <h3>Space & relocation</h3>
          <div class="etxe-capacity-card is-stacked" id="succession-relocation-preview">
            <strong>Relocating ${relocationPlan.moves.length} resident${relocationPlan.moves.length === 1 ? "" : "s"} to fit succession${relocationPlan.usedEmployedFallback ? " (uses working-age fallback)" : ""}</strong>
            ${relocationPlan.moves
              .map(
                (move) =>
                  `<span><strong>${move.personName}</strong> (${move.age}) → <strong>${move.toResidenceName}</strong><br><small class="muted">${move.workImpact}</small></span>`
              )
              .join("")}
          </div>
        </section>`
      : `<section class="panel-section">
          <h3>Space & relocation</h3>
          <p class="muted" id="succession-relocation-error">${relocationPlan.reason}</p>
        </section>`;
  els.panelKicker.textContent = options.mode === "urban_inherit"
    ? "INHERIT HOUSEHOLD"
    : options.mode === "urban_marriage"
      ? "FORM HOUSEHOLD"
      : isInheritMode
        ? "INHERIT ETXE"
        : "OPEN ETXE";
  els.panelTitle.textContent = isUrbanMode ? (targetHh?.name ?? residence.name) : residence.name;

  const paymentCardsHtml = paymentQuotes
    .map((quote) => {
      const isSelected = quote.resource === selectedPayment && quote.affordable;
      const stockText = quote.affordable
        ? `Have ${quote.icon}${quote.available}`
        : `Have ${quote.icon}${quote.available} · short ${quote.amount - quote.available}`;
      const overpayText =
        quote.overpayValue > 0
          ? `<small class="payment-overpay">Rounds to ${quote.paidValue} val (+${quote.overpayValue})</small>`
          : "";
      return `<button type="button" class="payment-option-card${isSelected ? " is-selected" : ""}${quote.affordable ? "" : " is-unaffordable"}" data-payment-resource="${quote.resource}"${quote.affordable ? "" : " disabled"}>
        <span class="payment-option-head"><span>${quote.icon} ${quote.label}</span><small>val ${quote.resourceValue}</small></span>
        <strong class="payment-cost">${quote.icon} ${quote.amount}</strong>
        <span class="payment-stock">${stockText}</span>
        ${overpayText}
      </button>`;
    })
    .join("");

  const targetShieldHtml = renderShieldSvg(residence.heraldry, {
    width: 42,
    height: 50,
    unopened: !residence.opened,
    className: "partner-crest-svg"
  });
  const partnerHeraldry = resolvePartnerHeraldry(partnerScenario);
  const partnerShieldHtml = renderShieldSvg(partnerHeraldry, {
    width: 42,
    height: 50,
    className: "partner-crest-svg"
  });
  const inlineMapSvg = renderMinimapSvg(state, {
    width: 280,
    height: 112,
    scope: "family",
    focusResidenceId: residence.id,
    focusLabel: residence.name,
    selectedPartnerId: partnerScenario.id,
    partnerScenarios: options.partnerScenarios ?? [partnerScenario],
    ariaLabel: `${residence.name} and ${partnerScenario.familyName} minimap`
  });

  els.panelContent.innerHTML = `
    <div class="marriage-back-row">
      <button id="marriage-back" class="ghost-btn" type="button">← All wives</button>
      <span class="muted">Tap any ringed family to switch</span>
    </div>
    <section class="panel-section">
      <div class="marriage-couple-card">
        <div class="marriage-shields-row">
          <div class="shield-chip-item">${targetShieldHtml}<span>${escapeSvgText(residence.name)}</span></div>
          <span class="shield-plus" aria-hidden="true">+</span>
          <div class="shield-chip-item">${partnerShieldHtml}<span>${escapeSvgText(partnerScenario.familyName)}</span></div>
        </div>
        <span class="marriage-etxe-kicker">${isInheritMode ? `INHERITING ${isUrbanMode ? "HOUSEHOLD" : "ETXE"} (GEN ${nextGen})` : isUrbanMode ? "HOUSEHOLD NAME" : "NEW ETXE NAME"}</span>
        <strong>${isInheritMode ? escapeSvgText(targetLabel) : escapeSvgText(newEtxeName)}</strong>
        <span class="marriage-couple-pair">${man.givenName} ${man.surname} (${man.age} · ${man.occupation}) + ${candidate.givenName} ${candidate.surname} (${candidate.age})</span>
        <span class="marriage-couple-origin">From ${partnerScenario.familyName} · ${partnerScenario.placeName} · ${distanceKm.toFixed(1)} km</span>
        <span class="marriage-discount-line">Required value ${requiredValue} · Base 10 − ${tradeYears} trade yr${tradeYears === 1 ? "" : "s"} (min 3)</span>
      </div>
      <div class="inline-minimap-box" data-focus-marriage-minimap="true" role="button" tabindex="0" title="Click to recenter camera on ${escapeSvgText(residence.name)}">
        ${inlineMapSvg}
        <span class="inline-minimap-hint">${isInheritMode ? `Inheriting ${escapeSvgText(targetLabel)}` : isUrbanMode ? `Forming ${escapeSvgText(newEtxeName)} in ${escapeSvgText(residence.name)}` : `Opening ${escapeSvgText(residence.name)}`} · Tap to recenter</span>
      </div>
    </section>
    ${relocationHtml}
    <section class="panel-section">
      <h3>Pay marriage value</h3>
      <div class="payment-option-grid">${paymentCardsHtml}</div>
      <button id="marriage-confirm" class="primary wide" type="button"></button>
    </section>
  `;

  const backButton = els.panelContent.querySelector("#marriage-back");
  const confirm = els.panelContent.querySelector("#marriage-confirm");
  const paymentButtons = [...els.panelContent.querySelectorAll("[data-payment-resource]")];

  const syncSelection = () => {
    const activeQuote = paymentQuotes.find((q) => q.resource === selectedPayment);
    paymentButtons.forEach((button) => {
      const resource = button.dataset.paymentResource;
      button.classList.toggle("is-selected", resource === selectedPayment && Boolean(activeQuote?.affordable));
    });
    if (!relocationPlan.ok) {
      confirm.disabled = true;
      confirm.textContent = "Not enough room to relocate residents";
    } else if (activeQuote && activeQuote.ok && activeQuote.affordable) {
      confirm.disabled = false;
      confirm.textContent = isInheritMode
        ? `Inherit ${targetLabel} · ${activeQuote.icon}${activeQuote.amount}`
        : isUrbanMode
          ? `Form ${newEtxeName} · ${activeQuote.icon}${activeQuote.amount}`
          : `Open ${newEtxeName} · ${activeQuote.icon}${activeQuote.amount}`;
    } else {
      confirm.disabled = true;
      confirm.textContent = `Not enough stores for value ${requiredValue}`;
    }
  };

  backButton?.addEventListener("click", () => handlers.onBackToWives?.());
  els.panelContent.querySelector("[data-focus-marriage-minimap]")?.addEventListener("click", () => {
    handlers.onFocusCoords?.(residence.coords);
  });
  paymentButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const resource = button.dataset.paymentResource;
      const quote = paymentQuotes.find((q) => q.resource === resource);
      if (!quote?.affordable) return;
      selectedPayment = resource;
      handlers.onSelectPayment?.(resource);
      syncSelection();
    });
  });
  confirm?.addEventListener("click", () =>
    handlers.onConfirmMarriage?.(residenceId, manId, partnerScenario.id, selectedPayment)
  );

  syncSelection();
  setMarriagePanelMode(true);
  els.sidePanel.classList.remove("is-hidden");
}

export function triggerLoadSavePicker() {
  if (!els.loadSaveInput) return;
  els.loadSaveInput.value = "";
  els.loadSaveInput.click();
}

export function openSavePanel(state, handlers = {}, options = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("season-clock");
  els.panelKicker.textContent = "SAVE GAME";
  els.panelTitle.textContent = "Save & session";

  const living = getLivingPeople(state).length;
  const seasonLabel = `${getCurrentSeason(state)} ${state.date.year}`;
  const unsavedLabel = options.hasUnsavedChanges
    ? "Unsaved changes since last manual export/load."
    : "Up to date with last manual export/load.";
  const autosaveStatus = options.autosaveStatus;
  let autosaveNote = "Browser autosave active (restores paused on reload).";
  let autosaveError = false;
  if (autosaveStatus && autosaveStatus.ok === false) {
    autosaveNote = autosaveStatus.message || "Autosave failed in browser storage. Use Export save for a backup.";
    autosaveError = true;
  } else if (autosaveStatus?.savedAt) {
    autosaveNote = "Browser autosave up to date (restores paused on reload).";
  }

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="etxe-roster-card">
        <div class="etxe-head">
          <strong>${state.familyName}</strong>
          <span>${seasonLabel}</span>
        </div>
        <span class="muted">${state.residences.length} etxe${state.residences.length === 1 ? "" : "ak"} · ${living} people · ${state.projects.length} active project${state.projects.length === 1 ? "" : "s"}</span>
        <span class="${autosaveError ? "save-status-error" : "muted"}">${autosaveNote}</span>
        <span class="muted">${unsavedLabel}</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Session</h3>
      <p class="muted">Exit to menu preserves your autosaved progress so you can resume later. New game warns before replacing your autosave.</p>
      <div class="save-panel-actions">
        <button id="panel-exit-menu" class="wide" type="button">Exit to menu</button>
        <button id="panel-new-game" class="wide" type="button">New game</button>
      </div>
    </section>
    <section class="panel-section">
      <h3>Portable save file</h3>
      <p class="muted">Export downloads a versioned JSON save including your family, neighbors, active projects, animals, and deterministic RNG state. Loading validates the file locally first.</p>
      <div class="save-panel-actions">
        <button id="panel-export-save" class="primary wide" type="button">Export save</button>
        <button id="panel-load-save" class="wide" type="button">Load save</button>
      </div>
    </section>
  `;

  els.panelContent.querySelector("#panel-exit-menu")?.addEventListener("click", () => {
    handlers.onExitToMenu?.();
  });
  els.panelContent.querySelector("#panel-new-game")?.addEventListener("click", () => {
    handlers.onNewGame?.();
  });
  els.panelContent.querySelector("#panel-export-save")?.addEventListener("click", () => {
    handlers.onExportSave?.();
  });
  els.panelContent.querySelector("#panel-load-save")?.addEventListener("click", () => {
    handlers.onLoadSave?.();
  });

  els.sidePanel.classList.remove("is-hidden");
}

function renderDemolitionSection(inspection, actionLabel, confirmLabel, targetKey, confirming) {
  if (!inspection) return "";
  if (!inspection.ok) {
    return `
      <section class="panel-section">
        <div class="demolition-box is-blocked">
          <strong>${actionLabel}</strong>
          <span class="muted">${inspection.message}</span>
        </div>
      </section>
    `;
  }
  const consequencesHtml = (inspection.consequences ?? [])
    .map((line) => `<li>${line}</li>`)
    .join("");
  if (confirming) {
    return `
      <section class="panel-section">
        <div class="demolition-box is-confirming">
          <strong>Confirm ${actionLabel.toLowerCase()}</strong>
          <ul class="demolition-consequences">${consequencesHtml}</ul>
          <div class="demolition-actions">
            <button type="button" class="danger-btn" data-confirm-demolish="${targetKey}">${confirmLabel}</button>
            <button type="button" class="ghost-btn" data-cancel-demolish>Cancel</button>
          </div>
        </div>
      </section>
    `;
  }
  return `
    <section class="panel-section">
      <div class="demolition-box">
        <button type="button" class="danger-outline wide" data-request-demolish="${targetKey}">${actionLabel}</button>
      </div>
    </section>
  `;
}

function wireDemolitionActions(handlers, onRequest, onCancel, onConfirm) {
  els.panelContent.querySelector("[data-request-demolish]")?.addEventListener("click", () => {
    onRequest?.();
  });
  els.panelContent.querySelector("[data-cancel-demolish]")?.addEventListener("click", () => {
    onCancel?.();
  });
  els.panelContent.querySelector("[data-confirm-demolish]")?.addEventListener("click", () => {
    onConfirm?.();
  });
}

export function openRoadPanel(state, roadId, handlers = {}, options = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("two-point-roads");
  const road = (state.roads ?? []).find((entry) => entry.id === roadId);
  if (!road) return false;
  const inspection = inspectRoadRemoval(state, roadId);
  els.panelKicker.textContent = "ROAD";
  els.panelTitle.textContent = `Road (${road.lengthKm ?? "?"} km)`;
  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="asset-row">
        <strong>Completed road segment</strong>
        <span class="muted">Length: ${road.lengthKm ?? "?"} km · Extends builder placement reach and links connected sites.</span>
      </div>
    </section>
    ${renderDemolitionSection(inspection, "Remove road", "Confirm remove road", `road:${road.id}`, Boolean(options.confirming))}
  `;
  wireDemolitionActions(
    handlers,
    () => handlers.onRequestConfirm?.("road", road.id, inspection),
    () => handlers.onCancelConfirm?.("road", road.id),
    () => handlers.onRemoveRoad?.(road.id)
  );
  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function openProjectPanel(state, projectId, handlers = {}, options = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("two-point-roads");
  const project = (state.projects ?? []).find((entry) => entry.id === projectId);
  if (!project) return false;
  const paused = isSitePaused(project);
  const inspection = inspectBuildingDemolition(state, "project", project.id);
  els.panelKicker.textContent = "CONSTRUCTION";
  els.panelTitle.textContent = project.name;
  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="asset-row">
        <div class="work-status-row">
          <strong>${project.name}</strong>
          <span class="work-status-pill${paused ? " is-paused" : ""}">${paused ? "⏸ Work paused" : "In progress"}</span>
        </div>
        <span class="muted">Progress: ${project.progress}/${project.workRequired} work</span>
        ${paused ? `<span class="paused-site-note">Construction is paused without canceling or refunding materials. Resume work to let Builders continue.</span>` : ""}
        <button type="button" class="work-pause-btn${paused ? " is-resuming" : ""}" data-toggle-pause-project="${project.id}">
          ${paused ? "Resume work" : "Pause work"}
        </button>
      </div>
    </section>
    ${renderDemolitionSection(inspection, "Cancel project", "Confirm cancel project", `project:${project.id}`, Boolean(options.confirming))}
  `;
  els.panelContent.querySelector("[data-toggle-pause-project]")?.addEventListener("click", () => {
    handlers.onTogglePauseProject?.(project.id);
  });
  wireDemolitionActions(
    handlers,
    () => handlers.onRequestConfirm?.("project", project.id, inspection),
    () => handlers.onCancelConfirm?.("project", project.id),
    () => handlers.onDemolish?.("project", project.id)
  );
  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function openAssetPanel(state, assetId, handlers = {}, options = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("auto-jobs");
  const asset = state.assets.find((entry) => entry.id === assetId);
  if (!asset) return false;

  const residence = state.residences.find((entry) => entry.id === asset.residenceId);
  const assetTypeLabels = {
    field: "Field",
    forest: "Woodland",
    pasture: "Pasture",
    mine: "Mine",
    ironMine: "Iron Mine",
    fishery: "Fishery",
    smithy: "Smithy (Burdinola)",
    port: "Port"
  };
  const assetTypeLabel = assetTypeLabels[asset.type] ?? asset.type;
  const pausable = isPausableAsset(asset);
  const paused = isSitePaused(asset);
  els.panelKicker.textContent = assetTypeLabel.toUpperCase();
  els.panelTitle.textContent = asset.name;

  let detail = "";
  if (asset.type === "field") {
    const fieldCount = state.assets.filter((entry) => entry.type === "field").length;
    detail = `Sown: ${asset.state.sown ? "yes" : "no"} · Tended: ${asset.state.tended ? "yes" : "no"} · Seed reserve: ${state.seedReserve ?? 0}/${fieldCount}`;
  }
  const inspection = inspectBuildingDemolition(state, "asset", asset.id);
  const pauseSectionHtml = pausable
    ? `
        <div class="work-status-row">
          <span class="muted">Work status</span>
          <span class="work-status-pill${paused ? " is-paused" : ""}">${paused ? "⏸ Work paused" : "Active"}</span>
        </div>
        ${paused ? `<span class="paused-site-note">Work is paused here. Auto and manually assigned workers skip this site and can work other reachable sites until resumed.</span>` : ""}
        <button type="button" class="work-pause-btn${paused ? " is-resuming" : ""}" data-toggle-pause-asset="${asset.id}">
          ${paused ? "Resume work" : "Pause work"}
        </button>
      `
    : "";

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="asset-row">
        <strong>${assetTypeLabel}</strong>
        <span class="muted">Attached to ${residence?.name ?? "unknown etxe"}</span>
        ${detail ? `<span class="muted">${detail}</span>` : ""}
        ${pauseSectionHtml}
      </div>
    </section>
    ${renderDemolitionSection(inspection, "Demolish building", "Confirm demolish", `asset:${asset.id}`, Boolean(options.confirming))}
  `;
  els.panelContent.querySelector("[data-toggle-pause-asset]")?.addEventListener("click", () => {
    handlers.onTogglePauseAsset?.(asset.id);
  });
  wireDemolitionActions(
    handlers,
    () => handlers.onRequestConfirm?.("asset", asset.id, inspection),
    () => handlers.onCancelConfirm?.("asset", asset.id),
    () => handlers.onDemolish?.("asset", asset.id)
  );
  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function openResourcePanel(state, resourceKey, handlers = {}, seasonSummary = null) {
  setMarriagePanelMode(false);
  const topic =
    resourceKey === "food"
      ? "food-seed"
      : ["iron", "tools", "gold", "renown", "etxeak"].includes(resourceKey)
        ? "eras-settlements"
        : "auto-jobs";
  setPanelHelpTopic(topic);
  const breakdown = buildResourceBreakdown(state, resourceKey, seasonSummary);
  if (!breakdown) return false;

  els.panelKicker.textContent = breakdown.kicker;
  els.panelTitle.textContent = `${resourceEmoji(breakdown.key)} ${breakdown.title}`;

  const metricsHtml = `
    <section class="panel-section">
      <div class="resource-metrics-grid">
        ${breakdown.metrics
          .map(
            (metric) => `<div class="resource-metric-card">
              <span>${metric.label}</span>
              <strong>${metric.value}</strong>
            </div>`
          )
          .join("")}
      </div>
    </section>
  `;

  if (breakdown.key === "etxeak") {
    const etxeHtml = breakdown.etxeList.length
      ? breakdown.etxeList
          .map(({ residence, population, capacity, opened, inheritable, generation, nearbyAssetsCount, heads }) => {
            const headsText = heads.length
              ? `Heads: ${heads.map((person) => `${person.givenName} ${person.surname}`).join(" & ")}`
              : opened
                ? "No living heads"
                : "Unopened";
            const statusPill = !opened
              ? '<span class="resource-status-pill is-idle">Unopened</span>'
              : inheritable
                ? '<span class="resource-status-pill is-warn">Needs heir</span>'
                : '<span class="resource-status-pill is-ok">Active</span>';
            const actionBtn = !opened
              ? `<button type="button" class="ghost-btn" data-open-etxe="${residence.id}">Open</button>`
              : inheritable
                ? `<button type="button" class="ghost-btn" data-inherit-etxe="${residence.id}">Arrange inheritance</button>`
                : `<button type="button" class="ghost-btn" data-open-etxe="${residence.id}">View etxe</button>`;
            return `<div class="resource-site-card">
              <div class="etxe-head">
                <strong>${residence.name}</strong>
                ${statusPill}
              </div>
              <span class="muted">${opened ? `${population}/${capacity} residents · Gen ${generation}` : `Capacity ${capacity}`} · ${nearbyAssetsCount} workable site${nearbyAssetsCount === 1 ? "" : "s"}</span>
              <span class="muted">${headsText}</span>
              <div class="resource-chip-row">${actionBtn}</div>
            </div>`;
          })
          .join("")
      : '<p class="muted">No etxeak recorded yet.</p>';

    els.panelContent.innerHTML = `
      ${metricsHtml}
      <section class="panel-section">
        <h3>Household etxeak</h3>
        ${etxeHtml}
      </section>
    `;
  } else {
    const sitesTitle =
      breakdown.key === "food"
        ? "Fields"
        : breakdown.key === "wood"
          ? "Woodlands"
          : breakdown.key === "stone"
            ? "Mines"
            : breakdown.key === "gold"
              ? "Completed ports"
              : "Pastures";
    const workersTitle =
      breakdown.key === "food"
        ? "Farmers"
        : breakdown.key === "wood"
          ? "Foresters"
          : breakdown.key === "stone"
            ? "Miners"
            : "Herders";

    const sitesHtml = breakdown.sites.length
      ? breakdown.sites
          .map(({ asset, statusLabel, statusTone, relatedEtxeak, activeWorkers, reachableWorkers }) => {
            const etxeChips = relatedEtxeak.length
              ? relatedEtxeak
                  .map(
                    (etxe) =>
                      `<button type="button" class="resource-chip" data-open-etxe="${etxe.id}">${etxe.name}${etxe.distanceKm > 0 ? ` (${etxe.distanceKm.toFixed(1)} km)` : ""}</button>`
                  )
                  .join("")
              : '<span class="muted">None within 1.5 km</span>';

            let workerGroupHtml = "";
            if (breakdown.occupation) {
              const displayedWorkers = activeWorkers.length > 0 ? activeWorkers : reachableWorkers;
              const workersLabel = activeWorkers.length > 0 ? "Worked by:" : "Reachable workers:";
              const workerChips = displayedWorkers.length
                ? displayedWorkers
                    .map((person) => {
                      const occLabel =
                        person.occupation === "Auto"
                          ? `Auto → ${breakdown.occupation}`
                          : person.occupation;
                      return `<button type="button" class="resource-chip" data-open-person="${person.id}">${person.givenName} (${occLabel})</button>`;
                    })
                    .join("")
                : `<span class="muted">No reachable ${breakdown.occupation}</span>`;
              workerGroupHtml = `<div class="resource-chip-group">
                <span class="muted">${workersLabel}</span>
                <div class="resource-chip-row">${workerChips}</div>
              </div>`;
            }

            return `<div class="resource-site-card">
              <div class="etxe-head">
                <strong>${asset.name}</strong>
                <span class="resource-status-pill is-${statusTone}">${statusLabel}</span>
              </div>
              <div class="resource-chip-group">
                <span class="muted">${breakdown.key === "gold" ? "Owning etxe:" : "Related etxeak:"}</span>
                <div class="resource-chip-row">${etxeChips}</div>
              </div>
              ${workerGroupHtml}
            </div>`;
          })
          .join("")
      : `<p class="muted">No ${sitesTitle.toLowerCase()} established yet.</p>`;

    const workersHtml = breakdown.workers.length
      ? breakdown.workers
          .map(({ person, residence, workedSiteLabel }) => {
            const autoPrefix = person.occupation === "Auto" ? "Auto · " : "";
            const note = workedSiteLabel
              ? `${autoPrefix}Worked ${workedSiteLabel} last season`
              : residence
                ? `${autoPrefix}At ${residence.name}`
                : `${autoPrefix}No etxe`;
            return `<button type="button" class="resource-worker-row" data-open-person="${person.id}">
              <strong>${person.givenName} ${person.surname}</strong>
              <span class="muted">${note}</span>
            </button>`;
          })
          .join("")
      : `<p class="muted">No working-age person is assigned as a ${breakdown.occupation}.</p>`;

    const projectsHtml = breakdown.projects.length
      ? `<section class="panel-section">
          <h3>Under construction</h3>
          ${breakdown.projects
            .map(
              (project) => `<div class="resource-site-card">
                <div class="etxe-head">
                  <strong>${project.name}</strong>
                  <span class="resource-status-pill is-idle">${project.progress}/${project.workRequired} work</span>
                </div>
              </div>`
            )
            .join("")}
        </section>`
      : "";

    const annualBreakdownHtml =
      breakdown.key === "gold"
        ? `<section class="panel-section">
            <h3>Road links to foreign founding etxeak (${(breakdown.linkedForeign ?? []).length})</h3>
            ${
              (breakdown.linkedForeign ?? []).length
                ? breakdown.linkedForeign
                    .map(
                      (entry) => `<div class="resource-site-card">
                        <div class="etxe-head">
                          <strong>${entry.familyName}</strong>
                          <span class="resource-status-pill is-ok">+1 gold/year</span>
                        </div>
                      </div>`
                    )
                    .join("")
                : '<p class="muted">No completed road link to another family’s original founding etxe yet.</p>'
            }
            ${
              breakdown.annualBreakdown
                ? `<div class="etxe-roster-card" style="margin-top:8px">
                    <strong>Annual rollover (${breakdown.annualBreakdown.year})</strong>
                    <span>Completed ports: +${breakdown.annualBreakdown.ports ?? 0} gold</span>
                    <span>Foreign founding road links: +${breakdown.annualBreakdown.roadLinks ?? 0} gold</span>
                    <strong>Total credited: +${breakdown.annualBreakdown.total ?? 0} gold</strong>
                  </div>`
                : ""
            }
          </section>`
        : "";

    const bottomSectionHtml =
      breakdown.key === "gold"
        ? annualBreakdownHtml
        : `<section class="panel-section">
            <h3>${workersTitle} (${breakdown.workers.length})</h3>
            <div class="resource-worker-list">${workersHtml}</div>
          </section>`;

    els.panelContent.innerHTML = `
      ${metricsHtml}
      <section class="panel-section">
        <h3>${sitesTitle} (${breakdown.sites.length})</h3>
        ${sitesHtml}
      </section>
      ${projectsHtml}
      ${bottomSectionHtml}
    `;
  }

  els.panelContent.querySelectorAll("[data-open-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenResidence?.(button.dataset.openEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-open-person]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenPerson?.(button.dataset.openPerson);
    });
  });

  els.panelContent.querySelectorAll("[data-inherit-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onStartInheritance?.(button.dataset.inheritEtxe);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function openProposalsPanel(state, partnerScenarios = [], handlers = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("succession-heir");
  els.panelKicker.textContent = "PROPOSALS";
  els.panelTitle.textContent = "Household Proposals";

  const pState = state?.proposals ?? { enabled: true, items: [] };
  const items = pState.enabled ? pState.items ?? [] : [];
  const validPartners = (partnerScenarios ?? []).filter(
    (entry) => entry && entry.id !== state?.scenarioId
  );

  if (!pState.enabled) {
    els.panelContent.innerHTML = `
      <section class="panel-section">
        <p class="muted">Household proposals are currently turned off. Turn them on to receive editable inheritance and founding suggestions without automatic execution.</p>
        <button id="enable-proposals-panel-btn" class="primary wide" type="button">Turn on proposals</button>
      </section>
    `;
    els.panelContent
      .querySelector("#enable-proposals-panel-btn")
      ?.addEventListener("click", () => handlers.onToggleProposals?.(true));
    els.sidePanel.classList.remove("is-hidden");
    return true;
  }

  if (items.length === 0) {
    els.panelContent.innerHTML = `
      <section class="panel-section">
        <p class="muted">No pending household proposals right now. New succession or founding suggestions will appear automatically when needed.</p>
        <button id="disable-proposals-panel-btn" class="ghost-btn wide" type="button">Turn off proposals</button>
      </section>
    `;
    els.panelContent
      .querySelector("#disable-proposals-panel-btn")
      ?.addEventListener("click", () => handlers.onToggleProposals?.(false));
    els.sidePanel.classList.remove("is-hidden");
    return true;
  }

  const cardsHtml = items
    .map((item) => {
      const candidates =
        item.kind === "inheritance"
          ? getEligibleEtxeHeirs(state, item.residenceId)
          : getEligibleEtxeFounders(state);
      const manOptions =
        candidates.length > 0
          ? candidates
              .map(
                (person) =>
                  `<option value="${person.id}" ${person.id === item.manId ? "selected" : ""}>${person.givenName} ${person.surname} (${person.age})</option>`
              )
              .join("")
          : `<option value="">None available yet</option>`;

      const partnerOptions = validPartners
        .map(
          (partner) =>
            `<option value="${partner.id}" ${partner.id === item.partnerId ? "selected" : ""}>${partner.familyName} (${partner.placeName})</option>`
        )
        .join("");

      const paymentOptions = TRADEABLE_RESOURCES.map(
        (res) =>
          `<option value="${res}" ${res === item.paymentResource ? "selected" : ""}>${resourceEmoji(res)} ${res === "livestock" ? "Animals" : getResourceLabel(res)}</option>`
      ).join("");

      const paymentLine =
        item.paymentAmount != null
          ? `${resourceEmoji(item.paymentResource)} ${item.paymentAmount} (val ${item.requiredValue}) · have ${item.paymentAvailable ?? 0}${item.paymentShortfall > 0 ? ` · short ${item.paymentShortfall}` : ""}`
          : "Select a partner family";

      const relocationBlock =
        item.relocationPlan && item.relocationPlan.moves?.length > 0
          ? `<div class="etxe-capacity-card is-stacked"><small><strong>Space relocation preview:</strong></small>${item.relocationPlan.moves
              .map(
                (m) =>
                  `<small>${m.personName} (${m.age}) → ${m.toResidenceName} (${m.workImpact})</small>`
              )
              .join("")}</div>`
          : "";

      const unmetBlock =
        item.unmetRequirements?.length > 0
          ? `<div class="muted">${item.unmetRequirements.map((msg) => `<small style="display:block;">• ${msg}</small>`).join("")}</div>`
          : "";

      const heading =
        item.kind === "inheritance"
          ? `Inherit ${item.residenceName}`
          : item.residenceName
            ? `Found & open ${item.residenceName}`
            : `Found new etxe (${item.proposedEtxeName ?? "choose site"})`;

      const selectedPartner = validPartners.find((p) => p.id === item.partnerId) ?? validPartners[0] ?? null;
      const targetResidence = item.residenceId
        ? (state.residences ?? []).find((r) => r.id === item.residenceId)
        : null;
      const fallbackFounderResId =
        candidates.find((c) => c.id === item.manId)?.residenceId ??
        candidates[0]?.residenceId ??
        state.residences?.[0]?.id ??
        null;
      const houseShield = renderShieldSvg(
        targetResidence?.heraldry ?? state.residences?.[0]?.heraldry ?? createFoundingHeraldry({ id: state.scenarioId }),
        { width: 32, height: 38, compact: true, unopened: targetResidence ? !targetResidence.opened : false }
      );
      const partnerShield = selectedPartner
        ? renderShieldSvg(resolvePartnerHeraldry(selectedPartner), { width: 32, height: 38, compact: true })
        : "";
      const proposalMapSvg = renderMinimapSvg(state, {
        width: 260,
        height: 100,
        scope: "family",
        focusResidenceId: targetResidence?.id ?? fallbackFounderResId,
        focusLabel: targetResidence ? targetResidence.name : "New etxe zone",
        selectedPartnerId: selectedPartner?.id ?? null,
        partnerScenarios: validPartners,
        showBuildRadii: !targetResidence || !targetResidence.opened,
        ariaLabel: `Map context for ${heading}`
      });

      return `
        <article class="proposal-card" data-proposal-card="${item.id}">
          <div class="proposal-badges">
            <span class="proposal-badge ${item.kind === "founding" ? "is-founding" : ""}">
              ${item.kind === "founding" ? "FOUNDING PROPOSAL" : "INHERITANCE PROPOSAL"}
            </span>
            ${item.proactive ? '<span class="proposal-badge is-proactive">PROACTIVE OUTLOOK</span>' : ""}
            <button type="button" class="ghost-btn proposal-locate-btn" data-locate-proposal="${item.id}" title="Center camera on house location">Locate</button>
          </div>
          <div class="proposal-shields-row">
            ${houseShield}
            ${partnerShield ? `<span class="shield-plus" aria-hidden="true">+</span>${partnerShield}` : ""}
            <div>
              <strong>${heading}</strong>
              <small class="muted" style="display:block;">${item.triggerReason}</small>
            </div>
          </div>
          <div class="inline-minimap-box" data-locate-proposal="${item.id}" role="button" tabindex="0" title="Click to focus camera on house">
            ${proposalMapSvg}
          </div>
          <div class="proposal-fields">
            <label>${item.kind === "inheritance" ? "Heir" : "Founder"}
              <select data-proposal-man="${item.id}">${manOptions}</select>
            </label>
            <label>Marriage family${item.spouseName ? ` (${item.spouseName}, ${item.spouseAge})` : ""}
              <select data-proposal-partner="${item.id}">${partnerOptions}</select>
            </label>
            <label>Payment (${paymentLine})
              <select data-proposal-payment="${item.id}">${paymentOptions}</select>
            </label>
          </div>
          ${relocationBlock}
          ${unmetBlock}
          <div class="proposal-actions">
            <button type="button" class="primary" data-accept-proposal="${item.id}" ${item.canExecute ? "" : "disabled"}>
              ${item.requiresSitePlacement ? "Choose site on map" : "Accept"}
            </button>
            <button type="button" class="ghost-btn" data-decline-proposal="${item.id}">Decline</button>
          </div>
        </article>
      `;
    })
    .join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <p class="muted">Edit candidates, partner families, or payment resources below. Nothing transfers until you accept.</p>
      <div style="display:grid;gap:10px;">${cardsHtml}</div>
    </section>
  `;

  els.panelContent.querySelectorAll("[data-proposal-man]").forEach((select) => {
    select.addEventListener("change", () =>
      handlers.onEditProposal?.(select.dataset.proposalMan, { manId: select.value })
    );
  });
  els.panelContent.querySelectorAll("[data-proposal-partner]").forEach((select) => {
    select.addEventListener("change", () =>
      handlers.onEditProposal?.(select.dataset.proposalPartner, { partnerId: select.value })
    );
  });
  els.panelContent.querySelectorAll("[data-proposal-payment]").forEach((select) => {
    select.addEventListener("change", () =>
      handlers.onEditProposal?.(select.dataset.proposalPayment, { paymentResource: select.value })
    );
  });
  els.panelContent.querySelectorAll("[data-accept-proposal]").forEach((button) => {
    button.addEventListener("click", () =>
      handlers.onAcceptProposal?.(button.dataset.acceptProposal)
    );
  });
  els.panelContent.querySelectorAll("[data-decline-proposal]").forEach((button) => {
    button.addEventListener("click", () =>
      handlers.onDeclineProposal?.(button.dataset.declineProposal)
    );
  });
  els.panelContent.querySelectorAll("[data-locate-proposal]").forEach((node) => {
    node.addEventListener("click", () =>
      handlers.onLocateProposal?.(node.dataset.locateProposal)
    );
  });

  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function openFindPanel(state, findId, handlers = {}) {
  setMarriagePanelMode(false);
  const find = (state?.finds ?? []).find((entry) => entry.id === findId);
  if (!find) return false;

  const spec = FIND_TYPES[find.type] ?? {
    icon: "✦",
    description: "An unharvested seasonal find in the countryside."
  };
  const reach = evaluateFindReach(state, find, ETXE_WORK_RADIUS_KM);
  const rewardIcon = resourceEmoji(find.resource);

  els.panelKicker.textContent = "RESOURCE FIND";
  els.panelTitle.textContent = `${spec.icon} ${find.label}`;
  els.panelContent.innerHTML = `
    <section class="panel-section">
      <p class="muted">${spec.description}</p>
      <div class="stat-grid">
        <div><span>Reward</span><strong>+${find.amount} ${rewardIcon} ${getResourceLabel(find.resource)}</strong></div>
        <div><span>Terrain</span><strong>${find.terrain} (${find.zoneName})</strong></div>
        <div><span>Status</span><strong>${find.collected ? "Collected" : reach.reachable ? "Within reach" : "Out of reach"}</strong></div>
      </div>
      <p class="muted" id="find-reach-reason">${reach.reason}</p>
      <button id="collect-find-button" class="primary wide" type="button" ${reach.reachable ? "" : "disabled"}>
        ${find.collected ? "Already collected" : reach.reachable ? `Collect +${find.amount} ${rewardIcon}` : "Out of etxe reach"}
      </button>
    </section>
  `;

  els.panelContent.querySelector("#collect-find-button")?.addEventListener("click", () => {
    handlers.onCollect?.(find.id);
  });

  els.sidePanel.classList.remove("is-hidden");
  return true;
}

export function closePanel() {
  setMarriagePanelMode(false);
  els.sidePanel.classList.add("is-hidden");
}

export function showPlacement(type, state = null, options = {}) {
  const costText = BUILD_TYPES[type]
    ? formatCostEmojis(BUILD_TYPES[type].cost, { minLivestock: BUILD_TYPES[type].minLivestock })
    : "";
  const costSuffix = costText ? ` (${costText})` : "";

  if (type === "road") {
    if (options.roadStart) {
      els.placementText.textContent = `Road · Step 2/2: tap a green endpoint within ${ETXE_WORK_RADIUS_KM} km of ${options.roadStart.label}${costSuffix}. Hold Shift to chain.`;
      els.reselectRoadStart?.classList.remove("is-hidden");
    } else {
      els.placementText.textContent = `Road · Step 1/2: tap an existing etxe or road to set the start${costSuffix}.`;
      els.reselectRoadStart?.classList.add("is-hidden");
    }
    els.placementBanner.classList.remove("is-hidden");
    closePanel();
    return;
  }

  els.reselectRoadStart?.classList.add("is-hidden");
  if (type === "field") {
    els.placementText.textContent = `Tap a green alluvial valley cell within ${ETXE_WORK_RADIUS_KM} km of an etxe or road to clear a field${costSuffix}.`;
  } else if (type === "pasture") {
    els.placementText.textContent = `Tap a green meadow or upland grazing cell within ${ETXE_WORK_RADIUS_KM} km of an etxe or road${costSuffix}.`;
  } else if (type === "forest") {
    els.placementText.textContent = `Tap a green woodland or forested slope within ${ETXE_WORK_RADIUS_KM} km of an etxe or road${costSuffix}.`;
  } else if (type === "mine") {
    const evaluations = state ? evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM) : [];
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (state && eligible.length === 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      els.placementText.textContent = nearest
        ? `No mineral deposit within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.deposit.name}, ${nearest.centerDistanceKm.toFixed(1)} km away). Expand an etxe closer.`
        : `No active mineral deposit within ${ETXE_WORK_RADIUS_KM} km of your etxeak.`;
    } else {
      els.placementText.textContent = `Tap inside a highlighted green mineral deposit within ${ETXE_WORK_RADIUS_KM} km of an etxe${costSuffix}.`;
    }
  } else if (type === "port") {
    const evaluations = state ? evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM) : [];
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (state && eligible.length === 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      els.placementText.textContent = nearest
        ? `No predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.site.name}, ${nearest.centerDistanceKm.toFixed(1)} km away).`
        : `No predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km of your etxeak.`;
    } else {
      els.placementText.textContent = `Tap a highlighted green predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km of an etxe${costSuffix}.`;
    }
  } else {
    els.placementText.textContent = `Tap within ${ETXE_WORK_RADIUS_KM} km of an existing etxe so builders can reach the site${costSuffix}.`;
  }
  els.placementText.textContent = `${els.placementText.textContent} Hold Shift to place multiple.`;
  els.placementBanner.classList.remove("is-hidden");
  closePanel();
}

export function hidePlacement() {
  els.reselectRoadStart?.classList.add("is-hidden");
  els.placementBanner.classList.add("is-hidden");
}

export function showSummary(summary) {
  els.summaryTitle.textContent = `${summary.season} ${summary.year}`;
  els.summaryContent.innerHTML = (
    summary.messages.length ? summary.messages : ["Nothing notable happened this season."]
  )
    .map((message) => `<div class="summary-line">${message}</div>`)
    .join("");
  els.summaryOverlay.classList.remove("is-hidden");
}

export function setTimeControlsBusy(busy) {
  const disabled = Boolean(busy);
  if (els.nextYearButton) {
    els.nextYearButton.disabled = disabled;
    els.nextYearButton.setAttribute("aria-busy", disabled ? "true" : "false");
  }
  if (els.nextSeasonButton) {
    els.nextSeasonButton.disabled = disabled;
    els.nextSeasonButton.setAttribute("aria-busy", disabled ? "true" : "false");
  }
}

export function showToast(message, options = {}) {
  const durationMs =
    Number.isFinite(options?.durationMs) && options.durationMs > 0 ? options.durationMs : 2600;
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.toggle("is-year-summary", options?.variant === "year-summary");
  els.toast.classList.remove("is-hidden");
  toastTimer = setTimeout(() => {
    els.toast.classList.add("is-hidden");
    els.toast.classList.remove("is-year-summary");
  }, durationMs);
}

export function showVictoryModal(state) {
  if (!els.victoryOverlay) return;
  const year = state?.maritime?.victoryYear ?? state?.date?.year ?? 1350;
  els.victoryTitle.textContent = `${state.familyName} Reached the Americas (${year})`;
  els.victoryContent.innerHTML = `
    <div class="summary-line">First transatlantic crossing completed · ⭐ ${state.stores?.renown ?? 0} Renown</div>
    <div class="summary-line">Terra Nova whaling station &amp; Galeón Circumnavigation are now unlocked if you keep playing.</div>
  `;
  els.victoryOverlay.classList.remove("is-hidden");
}

export function hideVictoryModal() {
  els.victoryOverlay?.classList.add("is-hidden");
}

export function renderInvasionBanner(state, handlers = {}) {
  if (!els.invasionBanner) return;
  const active = state?.invasions?.active;
  if (!active) {
    els.invasionBanner.classList.add("is-hidden");
    els.invasionBanner.innerHTML = "";
    return;
  }
  const readiness = getDefenseReadiness(state);
  els.invasionBanner.innerHTML = `
    <span><strong>⚔️ ${escapeSvgText(active.label)}:</strong> ${active.attackerCount} attackers vs ${readiness.totalDefenders} defenders (${active.targetName}) · <strong>${active.seasonsRemaining} season${active.seasonsRemaining === 1 ? "" : "s"} left</strong></span>
    <div class="urgent-card-actions">
      <button type="button" class="help-info-btn" data-help-topic="voyages-defense" aria-label="Help: Defense &amp; Militia">ⓘ</button>
      <button id="open-defense-button" class="primary" type="button">Prepare Defense</button>
    </div>
  `;
  els.invasionBanner.querySelector("#open-defense-button")?.addEventListener("click", () => {
    handlers.onOpenDefense?.();
  });
  els.invasionBanner.classList.remove("is-hidden");
}

export function openDefensePanel(state, partners = [], handlers = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("voyages-defense");
  const readiness = getDefenseReadiness(state);
  const active = readiness.active;
  els.panelKicker.textContent = "ERA 3-4 · DEFENSE";
  els.panelTitle.textContent = active ? active.label : "Defense & Militia";

  const lossPct = Math.round(readiness.projectedDefenderLossFraction * 100);
  const example1to1 = Math.round(computeDefenderLossFraction(4, 4) * 100);
  const example2to1 = Math.round(computeDefenderLossFraction(8, 4) * 100);

  const aidHtml = active
    ? (partners ?? [])
        .filter((partner) => partner && partner.id !== state.scenarioId)
        .map((partner) => {
          const tradeYears = getTradeYearsWithFamily(state, partner.id);
          const pledged = active.neighborAidFamilies.includes(partner.id);
          return `<button type="button" class="wife-option-card${pledged || tradeYears < 1 ? " is-unaffordable" : ""}" data-aid-partner="${partner.id}" ${pledged || tradeYears < 1 ? "disabled" : ""}>
            <div class="wife-option-top"><strong>${escapeSvgText(partner.familyName)}</strong><span class="marriage-value-badge">${pledged ? "Pledged" : "+2 aid"}</span></div>
            <span class="wife-family-meta">${tradeYears >= 1 ? `${tradeYears} trade yr(s)` : "Need 1 trade year first"}</span>
          </button>`;
        })
        .join("")
    : "";

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <p class="muted">${active ? `Hostile force: <strong>${active.attackerCount} raiders</strong> marching on ${escapeSvgText(active.targetName)} (${active.seasonsRemaining} season(s) countdown).` : "No active invasion spotted."}</p>
      <p class="muted">Defenders: <strong>${readiness.soldierCount} Soldiers</strong> + <strong>${readiness.neighborAidCount} Allies</strong> = <strong>${readiness.totalDefenders}</strong> · Projected loss: <strong>${lossPct}%</strong></p>
      <p class="muted">Nonlinear Lanchester law: 1:1 costs ~${example1to1}% mutual casualties; 2:1 wipes invaders at ~${example2to1}% defender loss.</p>
    </section>
    <section class="panel-section">
      <h3>Muster Militia</h3>
      <p class="muted">${readiness.eligibleMilitiaCandidates.length} eligible non-head working-age adults can temporarily muster as Soldiers and return afterward.</p>
      <button id="mobilize-militia-button" class="primary wide" type="button" ${readiness.eligibleMilitiaCandidates.length > 0 ? "" : "disabled"}>Muster Militia (+${readiness.eligibleMilitiaCandidates.length} Soldiers)</button>
    </section>
    ${active ? `<section class="panel-section"><h3>Request Neighbor Defense Aid</h3><div class="hiri-policy-list">${aidHtml}</div></section>` : ""}
  `;

  els.panelContent.querySelector("#mobilize-militia-button")?.addEventListener("click", () => {
    handlers.onMobilizeMilitia?.();
  });
  els.panelContent.querySelectorAll("[data-aid-partner]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onRequestNeighborAid?.(button.dataset.aidPartner);
    });
  });
  els.sidePanel.classList.remove("is-hidden");
}

export function openVoyagesPanel(state, handlers = {}) {
  setMarriagePanelMode(false);
  setPanelHelpTopic("eras-settlements");
  ensureMaritimeState(state);
  const era = getEraInfo(state);
  const shipsUnlocked = isFeatureUnlocked(state, "ships");
  els.panelKicker.textContent = shipsUnlocked ? "ERA 4 · SEAFARING" : `${era.shortLabel.toUpperCase()} · ROADMAP`;
  els.panelTitle.textContent = shipsUnlocked ? "Shipyard & Voyages" : "Eras & Path to Sea";

  const charteredPorts = getCharteredPorts(state);
  const dockedShips = state.maritime.ships.filter((ship) => ship.status === "docked");
  const atSea = state.maritime.expeditions;
  const americasDone = hasUnlockedAmericas(state);
  const hasPort = (state.assets ?? []).some((a) => a.type === "port");
  const hasHerri = (state.residences ?? []).some((r) => getResidenceTier(r) === "herri");
  const hasHiri = (state.residences ?? []).some((r) => getResidenceTier(r) === "hiri");
  const hasPortCharter = (state.residences ?? []).some(
    (r) => getResidenceTier(r) === "hiri" && (r.policies ?? []).includes("port-charter")
  );

  const eraStepsHtml = ERAS.map((entry) => {
    const unlocked = era.id >= entry.id;
    const isCurrent = era.id === entry.id;
    const yearsLeft = Math.max(0, entry.minYear - (state.date?.year ?? 1100));
    const status = isCurrent ? "Current Era" : unlocked ? "Unlocked" : `In ${yearsLeft}y (${entry.minYear})`;
    return `
      <div class="era-roadmap-step${isCurrent ? " is-current" : unlocked ? "" : " is-locked"}">
        <div class="era-step-head">
          <strong>${entry.shortLabel} (${entry.minYear}): ${escapeSvgText(entry.name)}</strong>
          <span>${status}</span>
        </div>
        <span class="muted">${escapeSvgText(entry.summary)}</span>
      </div>
    `;
  }).join("");

  const checklist = [
    { label: "Era 2 (1200+): Build coastal Port on predefined open-sea site", done: hasPort },
    { label: "Era 2 (1200+): Found Herri village (3.0 km unified reach)", done: hasHerri || hasHiri },
    { label: "Era 3 (1260+): Charter Hiri town & enact Port Charter policy", done: hasHiri && hasPortCharter },
    { label: "Era 4 (1350+): Build Txalupa / Nao / Galeon at Chartered Port", done: state.maritime.ships.length > 0 },
    { label: "Era 4 (1350+): Complete Voyage to the Americas (Victory)", done: americasDone }
  ];
  const checklistHtml = checklist
    .map((step) => `<div class="asset-row"><span>${step.done ? "✓" : "○"} ${escapeSvgText(step.label)}</span></div>`)
    .join("");

  const shipsHtml = state.maritime.ships.length
    ? state.maritime.ships
        .map((ship) => {
          const active = atSea.find((exp) => exp.shipId === ship.id);
          return `<div class="asset-row"><strong>${escapeSvgText(ship.label)}</strong><span class="muted">${active ? `At sea: ${escapeSvgText(active.label)} (${active.remainingSeasons} season${active.remainingSeasons === 1 ? "" : "s"} left)` : `Docked · ${escapeSvgText(ship.portName)}`}</span></div>`;
        })
        .join("")
    : '<p class="muted">No ships built yet.</p>';

  const buildCardsHtml = Object.values(SHIP_CLASSES)
    .map((shipDef) => {
      const costText = formatCostEmojis(shipDef.cost);
      const canBuild = shipsUnlocked && charteredPorts.length > 0 && canAfford(state, shipDef.cost);
      return `<button type="button" class="wife-option-card${canBuild ? "" : " is-unaffordable"}" data-build-ship="${shipDef.id}">
        <div class="wife-option-top"><strong>${escapeSvgText(shipDef.label)}</strong><span class="marriage-value-badge">${costText}</span></div>
        <span class="wife-family-meta">${escapeSvgText(shipDef.summary)}</span>
      </button>`;
    })
    .join("");

  const routesHtml = Object.values(EXPEDITION_ROUTES)
    .map((route) => {
      const lockedByAmericas = route.hardRequiresAmericas && !americasDone;
      const compatibleShip = shipsUnlocked
        ? dockedShips.find((ship) => canLaunchExpedition(state, route.id, ship.id).ok) ?? null
        : null;
      const statusHint = !shipsUnlocked
        ? "Unlocks in Era 4 (1350)"
        : lockedByAmericas
          ? "Locked · Complete Americas first"
          : compatibleShip
            ? `Launch with ${compatibleShip.label}`
            : "Need eligible docked ship & gold";
      return `<button type="button" class="wife-option-card${compatibleShip ? "" : " is-unaffordable"}" data-launch-route="${route.id}" data-launch-ship="${compatibleShip?.id ?? ""}">
        <div class="wife-option-top"><strong>${escapeSvgText(route.label)}</strong><span class="marriage-value-badge">💰${route.supplyCostGold} · ⭐+${route.rewardRenown}</span></div>
        <span class="wife-family-meta">${escapeSvgText(route.summary)}</span>
        <span class="wife-etxe-preview">${escapeSvgText(statusHint)}</span>
      </button>`;
    })
    .join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <h3>Historical Calendar Eras (No Tech Tree)</h3>
      <div class="era-roadmap-list">${eraStepsHtml}</div>
    </section>
    <section class="panel-section">
      <h3>5-Step Path to Oceanic Voyages</h3>
      ${checklistHtml}
    </section>
    <section class="panel-section">
      <p class="muted">Chartered Ports: <strong>${charteredPorts.length}</strong>${charteredPorts.length ? ` (${escapeSvgText(charteredPorts.map((p) => p.name).join(", "))})` : " — charter a Hiri with Port Charter first"} · Renown: <strong>⭐ ${state.stores?.renown ?? 0}</strong></p>
    </section>
    <section class="panel-section">
      <h3>Build ships at Chartered Port</h3>
      <div class="hiri-policy-list">${buildCardsHtml}</div>
    </section>
    <section class="panel-section">
      <h3>Fleet (${state.maritime.ships.length})</h3>
      ${shipsHtml}
    </section>
    <section class="panel-section">
      <h3>Oceanic expeditions</h3>
      <div class="hiri-policy-list">${routesHtml}</div>
    </section>
  `;

  els.panelContent.querySelectorAll("[data-build-ship]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onBuildShip?.(button.dataset.buildShip);
    });
  });

  els.panelContent.querySelectorAll("[data-launch-route]").forEach((button) => {
    button.addEventListener("click", () => {
      const shipId = button.dataset.launchShip;
      handlers.onLaunchExpedition?.(button.dataset.launchRoute, shipId);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
  notifyUiUpdated();
}

export function updateAudioButtonState(snapshot, open = false) {
  const muted = Boolean(snapshot?.prefs?.muted);
  if (els.audioButton) {
    els.audioButton.textContent = muted ? "🔇" : "🔊";
    els.audioButton.classList.toggle("is-active", open);
    els.audioButton.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (els.setupAudioButton) {
    els.setupAudioButton.textContent = muted ? "Soundscape 🔇" : "Soundscape 🔊";
  }
}

export function renderAudioPopover(snapshot, handlers = {}, { open = false } = {}) {
  updateAudioButtonState(snapshot, open);
  if (!els.audioPopover) return;
  els.audioPopover.classList.toggle("is-hidden", !open);
  if (!open) return;

  const p = snapshot?.prefs ?? {
    master: 0.72,
    music: 0.55,
    ambience: 0.48,
    sfx: 0.7,
    muted: false,
    uiClicks: false,
    selectedTrack: "a",
    musicPaused: false
  };

  const trackButtonsHtml = AUDIO_TRACKS.map((track) => {
    const active = p.selectedTrack === track.id;
    return `
      <button type="button" class="audio-track-btn${active ? " is-active" : ""}" data-audio-track="${track.id}" aria-pressed="${active ? "true" : "false"}">
        <span>
          <strong>${escapeSvgText(track.label)}</strong><br/>
          <small>${escapeSvgText(track.subtitle)}</small>
        </span>
        <span>${active ? "Active" : "Select"}</span>
      </button>
    `;
  }).join("");

  els.audioPopover.innerHTML = `
    <div class="audio-popover-head">
      <div>
        <div class="help-kicker">BASQUE SOUNDSCAPE (#113)</div>
        <strong>Music, Ambience &amp; Cues</strong>
      </div>
      <button id="audio-popover-close" type="button" class="help-close-btn" aria-label="Close audio settings">×</button>
    </div>
    <div class="audio-track-grid" role="group" aria-label="Music track selection">
      ${trackButtonsHtml}
    </div>
    <label class="audio-slider-label">Master (${Math.round(p.master * 100)}%)<input id="audio-master" type="range" min="0" max="100" value="${Math.round(p.master * 100)}"></label>
    <label class="audio-slider-label">Music (${Math.round(p.music * 100)}%)<input id="audio-music" type="range" min="0" max="100" value="${Math.round(p.music * 100)}"></label>
    <label class="audio-slider-label">Seasonal Ambience (${Math.round(p.ambience * 100)}%)<input id="audio-ambience" type="range" min="0" max="100" value="${Math.round(p.ambience * 100)}"></label>
    <label class="audio-slider-label">Event Cues (${Math.round(p.sfx * 100)}%)<input id="audio-sfx" type="range" min="0" max="100" value="${Math.round(p.sfx * 100)}"></label>
    <div class="audio-controls-row">
      <button id="audio-mute-btn" type="button" class="${p.muted ? "is-active" : ""}" aria-pressed="${p.muted ? "true" : "false"}">${p.muted ? "Unmute All (M)" : "Mute All (M)"}</button>
      <button id="audio-music-pause-btn" type="button" aria-pressed="${p.musicPaused ? "true" : "false"}">${p.musicPaused ? "Resume Music" : "Pause Music"}</button>
    </div>
    <label class="audio-clicks-toggle"><input id="audio-clicks-toggle" type="checkbox" ${p.uiClicks ? "checked" : ""}> Optional subtle UI clicks (default OFF)</label>
  `;

  els.audioPopover.querySelector("#audio-popover-close")?.addEventListener("click", () => {
    handlers.onClose?.();
  });
  els.audioPopover.querySelectorAll("[data-audio-track]").forEach((btn) => {
    btn.addEventListener("click", () => {
      handlers.onSelectTrack?.(btn.dataset.audioTrack);
    });
  });
  for (const [id, key] of [
    ["audio-master", "master"],
    ["audio-music", "music"],
    ["audio-ambience", "ambience"],
    ["audio-sfx", "sfx"]
  ]) {
    els.audioPopover.querySelector(`#${id}`)?.addEventListener("input", (event) => {
      handlers.onUpdatePrefs?.({ [key]: Number(event.target.value) / 100 });
    });
  }
  els.audioPopover.querySelector("#audio-mute-btn")?.addEventListener("click", () => {
    handlers.onToggleMute?.();
  });
  els.audioPopover.querySelector("#audio-music-pause-btn")?.addEventListener("click", () => {
    handlers.onToggleMusicPause?.();
  });
  els.audioPopover.querySelector("#audio-clicks-toggle")?.addEventListener("change", (event) => {
    handlers.onUpdatePrefs?.({ uiClicks: event.target.checked });
  });
}

let hudMinimapExpanded = typeof window !== "undefined" ? window.innerWidth > 760 : true;
let hudMinimapBounds = null;
let hudMinimapDimensions = { width: 184, height: 116 };

function applyHudMinimapExpandedUi() {
  if (!els.minimapWidget || !els.minimapToggle || !els.minimapBody) return;
  els.minimapWidget.classList.toggle("is-collapsed", !hudMinimapExpanded);
  els.minimapToggle.setAttribute("aria-expanded", hudMinimapExpanded ? "true" : "false");
  els.minimapBody.classList.toggle("is-hidden", !hudMinimapExpanded);
}

export function initHudMinimap(handlers = {}) {
  hudMinimapExpanded = typeof window !== "undefined" ? window.innerWidth > 760 : true;
  applyHudMinimapExpandedUi();

  els.minimapToggle?.addEventListener("click", () => {
    hudMinimapExpanded = !hudMinimapExpanded;
    applyHudMinimapExpandedUi();
    handlers.onToggle?.(hudMinimapExpanded);
  });

  els.minimapCollapse?.addEventListener("click", () => {
    hudMinimapExpanded = false;
    applyHudMinimapExpandedUi();
    handlers.onToggle?.(false);
  });

  els.minimapCanvas?.addEventListener("click", (event) => {
    if (!hudMinimapBounds) return;
    const rect = els.minimapCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * hudMinimapDimensions.width;
    const y = ((event.clientY - rect.top) / rect.height) * hudMinimapDimensions.height;
    const coords = unprojectMinimapPoint(
      x,
      y,
      hudMinimapBounds,
      hudMinimapDimensions.width,
      hudMinimapDimensions.height
    );
    handlers.onPanTo?.(coords);
  });
}

export function renderHudMinimap(state, options = {}) {
  if (!state || !els.minimapWidget || !els.minimapCanvas) return;
  els.minimapWidget.classList.remove("is-hidden");
  applyHudMinimapExpandedUi();

  const focusRes = options.focusResidenceId
    ? (state.residences ?? []).find((r) => r.id === options.focusResidenceId)
    : null;
  const focusCoords = options.focusCoords ?? focusRes?.coords ?? null;
  const partnerCoords = options.selectedPartnerId
    ? (options.partnerScenarios ?? []).find((p) => p.id === options.selectedPartnerId)?.center ?? null
    : null;

  hudMinimapBounds = computeMinimapBounds(state, {
    scope: options.scope ?? "family",
    focusCoords,
    partnerCoords,
    placementHoverCoords: options.placementHoverCoords
  });
  hudMinimapCanvasRender(state, options, focusRes, focusCoords);
}

function hudMinimapCanvasRender(state, options, focusRes, focusCoords) {
  if (els.minimapCaption) {
    if (options.placementMode === "etxe") {
      els.minimapCaption.textContent = "New etxe range (1.5 km)";
    } else if (focusRes) {
      els.minimapCaption.textContent = focusRes.name;
    } else {
      els.minimapCaption.textContent = `${state.familyName} region`;
    }
  }
  els.minimapCanvas.innerHTML = renderMinimapSvg(state, {
    width: hudMinimapDimensions.width,
    height: hudMinimapDimensions.height,
    bounds: hudMinimapBounds,
    focusResidenceId: options.focusResidenceId ?? null,
    focusCoords,
    focusLabel: options.focusLabel ?? focusRes?.name ?? "",
    selectedPartnerId: options.selectedPartnerId ?? null,
    partnerScenarios: options.partnerScenarios ?? [],
    placementMode: options.placementMode ?? null,
    placementHoverCoords: options.placementHoverCoords ?? null,
    showBuildRadii: Boolean(options.showBuildRadii || options.placementMode === "etxe"),
    viewportBounds: options.viewportBounds ?? null,
    ariaLabel: options.placementMode === "etxe" ? "Minimap showing buildable 1.5 km zones for a new etxe" : "Etxeak live minimap"
  });
}
