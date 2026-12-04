import { STARTING_SCENARIOS } from "./scenarios.js";
import { getOtherFamiliesForDisplay } from "./families-view.js";
import { getPartnerFamily } from "./neighbors.js";
import { buildSaveFilename, parseAndValidateSave, serializeSave } from "./save.js";
import { tradeWithFamily } from "./commerce.js";
import { establishEtxeWithMarriage, isEligibleFoundingSpouse, getMarriageCandidate, validateEtxeFounder } from "./households.js";
import {
  advanceSeason,
  createGame,
  movePerson,
  setOccupation,
  slaughterAnimal,
  startProject
} from "./simulation.js";
import {
  clearCommercePartners,
  clearOtherFamilies,
  clearPlacementTerrain,
  clearScenarioPreviews,
  createMap,
  focusOn,
  renderGameState,
  renderMineralDeposits,
  renderOtherFamilies,
  renderPortSites,
  showCommercePartners,
  showPlacementTerrain,
  showScenarioPreviews
} from "./map.js";
import {
  bindStaticActions,
  closePanel,
  hidePlacement,
  openAssetPanel,
  openCommercePanel,
  openBuildPanel,
  openFamilyPanel,
  openMarriagePanel,
  openResidencePanel,
  openSavePanel,
  renderHud,
  renderScenarioSelection,
  renderSeasonTimer,
  setCommerceActive,
  showPlacement,
  showToast,
  startGameUI,
  triggerLoadSavePicker
} from "./ui.js";

const DEFAULT_SEASON_SECONDS = 7;
const MIN_SEASON_SECONDS = 1;
const MAX_SEASON_SECONDS = 300;
const TIMER_TICK_MS = 100;

let state = null;
let placementType = null;
let autoplaySeconds = DEFAULT_SEASON_SECONDS;
let autoplayPaused = false;
let remainingMs = autoplaySeconds * 1000;
let deadlineMs = null;
let timerId = null;
let lastSeasonSummary = null;
let commerceMode = false;
let commerceSelection = { giveResource: null, receiveResource: null, amount: 1 };
let pendingEtxeOpening = null;
let selectedFamilyEtxeId = null;
let familyPanelOpen = false;
let hasUnsavedChanges = false;

const mapContext = createMap(handleMapClick);

bindStaticActions({
  onFamily: () => {
    if (!state) return;
    clearExternalFamilyMode();
    if (!state.residences.some((entry) => entry.id === selectedFamilyEtxeId)) {
      selectedFamilyEtxeId = state.residences[0]?.id ?? null;
    }
    familyPanelOpen = true;
    openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  },
  onBuild: () => {
    if (!state) return;
    familyPanelOpen = false;
    clearExternalFamilyMode();
    openBuildPanel(state, beginPlacement);
  },
  onCommerce: toggleCommerce,
  onOpenSave: handleOpenSave,
  onLoadSaveFile: handleLoadSaveFile,
  onSlaughter: handleSlaughter,
  onNextSeason: handleNextSeason,
  onToggleAutoplay: toggleAutoplay,
  onTimerSeconds: setAutoplaySeconds,
  onCancelPlacement: cancelPlacement,
  onClosePanel: () => {
    familyPanelOpen = false;
  }
});

renderScenarioSelection(STARTING_SCENARIOS, startScenario);
showScenarioPreviews(mapContext, STARTING_SCENARIOS, startScenario);
renderTimer();

function startScenario(scenarioId) {
  const scenario = STARTING_SCENARIOS.find((entry) => entry.id === scenarioId);
  if (!scenario) return;

  state = createGame(scenario);
  lastSeasonSummary = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  selectedFamilyEtxeId = state.residences[0]?.id ?? null;
  familyPanelOpen = false;
  hasUnsavedChanges = true;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  clearScenarioPreviews(mapContext);
  startGameUI(state);
  focusOn(mapContext, scenario.center, 13);
  refreshMap();
  resetAutoplayCountdown();
  showToast(`${scenario.familyName} begins in Spring 1100.`);
}

function refresh() {
  if (!state) return;
  renderHud(state, lastSeasonSummary);
  renderTimer();
  refreshMap();
  if (familyPanelOpen) {
    if (!state.residences.some((entry) => entry.id === selectedFamilyEtxeId)) {
      selectedFamilyEtxeId = state.residences[0]?.id ?? null;
    }
    openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  }
}

function refreshMap() {
  if (!state) return;
  renderMineralDeposits(mapContext, state);
  renderPortSites(mapContext, state);
  if (!commerceMode && !pendingEtxeOpening) {
    renderOtherFamilies(mapContext, getOtherFamiliesForDisplay(state, STARTING_SCENARIOS));
  } else {
    clearOtherFamilies(mapContext);
  }
  renderGameState(mapContext, state, {
    onResidence: (residenceId) => {
      familyPanelOpen = false;
      openResidencePanel(state, residenceId, residenceHandlers);
    },
    onAsset: (assetId) => {
      familyPanelOpen = false;
      openAssetPanel(state, assetId);
    },
    seasonSummary: lastSeasonSummary
  });
}

const familyHandlers = {
  onSelectEtxe(residenceId) {
    const residence = state?.residences?.find((entry) => entry.id === residenceId);
    if (!residence) return;
    selectedFamilyEtxeId = residence.id;
    familyPanelOpen = true;
    focusOn(mapContext, residence.coords, 13);
    openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  },
  onOpenResidence(residenceId) {
    const residence = state?.residences?.find((entry) => entry.id === residenceId);
    if (!residence) return;
    familyPanelOpen = false;
    focusOn(mapContext, residence.coords, 13);
    openResidencePanel(state, residence.id, residenceHandlers);
  },
  onOccupation(personId, occupation) {
    if (setOccupation(state, personId, occupation)) {
      hasUnsavedChanges = true;
      refresh();
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    }
  },
  onMovePerson(personId, residenceId) {
    if (movePerson(state, personId, residenceId)) {
      hasUnsavedChanges = true;
      refresh();
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    } else {
      showToast("That etxe is full or has not been opened yet.");
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    }
  }
};

const residenceHandlers = {
  onBeginOpening(residenceId, manId) {
    beginEtxeOpening(residenceId, manId);
  }
};

function beginEtxeOpening(residenceId, manId) {
  if (!state) return;

  const man = state.people.find((person) => person.id === manId && person.alive);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    showToast(founderCheck.message);
    openResidencePanel(state, residenceId, residenceHandlers);
    return;
  }

  cancelPlacement();
  commerceMode = false;
  pendingEtxeOpening = { residenceId, manId };
  clearOtherFamilies(mapContext);
  setCommerceActive(true);
  showCommercePartners(
    mapContext,
    STARTING_SCENARIOS.map((scenario) => getPartnerFamily(state, scenario.id, STARTING_SCENARIOS)),
    state.scenarioId,
    state,
    openMarriagePartner
  );
  showToast("Choose the family the wife will come from.");
}

function openMarriagePartner(scenarioId) {
  if (!state || !pendingEtxeOpening) return;

  const man = state.people.find((person) => person.id === pendingEtxeOpening.manId && person.alive);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    const residenceId = pendingEtxeOpening.residenceId;
    showToast(founderCheck.message);
    clearExternalFamilyMode();
    openResidencePanel(state, residenceId, residenceHandlers);
    return;
  }

  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const candidate = getMarriageCandidate(state, partner);
  if (!isEligibleFoundingSpouse(candidate)) {
    showToast("The founding spouse for a new etxe must be an eligible woman.");
    return;
  }

  openMarriagePanel(
    state,
    pendingEtxeOpening.residenceId,
    pendingEtxeOpening.manId,
    partner,
    { onConfirmMarriage: handleConfirmMarriage }
  );
}

function handleConfirmMarriage(
  residenceId,
  manId,
  scenarioId,
  paymentResource
) {
  if (!state) return;

  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const result = establishEtxeWithMarriage(
    state,
    residenceId,
    manId,
    partner,
    paymentResource
  );
  showToast(result.message);
  if (!result.ok) return;

  hasUnsavedChanges = true;
  pendingEtxeOpening = null;
  commerceMode = false;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  refresh();
  focusOn(mapContext, result.residence.coords, 13);
  openResidencePanel(state, residenceId, residenceHandlers);
}

function beginPlacement(type) {
  clearExternalFamilyMode();
  placementType = type;
  showPlacementTerrain(mapContext, type, state);
  showPlacement(type, state);
}

function cancelPlacement() {
  placementType = null;
  clearPlacementTerrain(mapContext);
  hidePlacement();
}

function handleMapClick(coords) {
  if (!state || !placementType) return;

  const result = startProject(state, placementType, coords);
  if (!result.ok) {
    showToast(result.message);
    return;
  }

  const label = result.project.name;
  hasUnsavedChanges = true;
  placementType = null;
  clearPlacementTerrain(mapContext);
  hidePlacement();
  refresh();
  openBuildPanel(state, beginPlacement);
  showToast(`${label} project started.`);
}


function toggleCommerce() {
  if (!state) return;
  if (commerceMode || pendingEtxeOpening) {
    clearExternalFamilyMode();
    return;
  }

  cancelPlacement();
  commerceMode = true;
  clearOtherFamilies(mapContext);
  setCommerceActive(true);
  showCommercePartners(
    mapContext,
    STARTING_SCENARIOS.map((scenario) => getPartnerFamily(state, scenario.id, STARTING_SCENARIOS)),
    state.scenarioId,
    state,
    openTradePartner
  );
  showToast("Commerce: select another family location on the map.");
}

function clearExternalFamilyMode(refocus = true) {
  commerceMode = false;
  pendingEtxeOpening = null;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  refreshMap();
  if (refocus && state?.residences?.[0]) {
    focusOn(mapContext, state.residences[0].coords, 13);
  }
}

function openTradePartner(scenarioId) {
  if (!state || !commerceMode) return;
  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;
  openCommercePanel(
    state,
    partner,
    {
      onTrade: handleTrade,
      onSelectionChange: handleCommerceSelectionChange
    },
    commerceSelection
  );
}

function handleCommerceSelectionChange(giveResource, receiveResource, amount = 1) {
  commerceSelection = { giveResource, receiveResource, amount };
}

function handleTrade(scenarioId, giveResource, receiveResource, amount = 1) {
  if (!state) return;
  commerceSelection = { giveResource, receiveResource, amount };
  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const result = tradeWithFamily(state, partner, giveResource, receiveResource, amount);
  showToast(result.message);
  if (!result.ok) return;

  hasUnsavedChanges = true;
  refresh();
  openCommercePanel(
    state,
    partner,
    {
      onTrade: handleTrade,
      onSelectionChange: handleCommerceSelectionChange
    },
    commerceSelection
  );
}

function handleSlaughter() {
  if (!state) return;
  const result = slaughterAnimal(state);
  showToast(result.message);
  if (result.ok) {
    hasUnsavedChanges = true;
    refresh();
  }
}

function handleOpenSave() {
  if (!state) return;
  familyPanelOpen = false;
  clearExternalFamilyMode();
  openSavePanel(
    state,
    {
      onExportSave: () => {
        handleExportSave();
        handleOpenSave();
      },
      onLoadSave: triggerLoadSavePicker
    },
    { hasUnsavedChanges }
  );
}

function handleExportSave() {
  if (!state) return;
  const json = serializeSave(state);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildSaveFilename(state);
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  hasUnsavedChanges = false;
  showToast(`Exported save (${link.download}).`);
}

async function handleLoadSaveFile(file) {
  let rawText = "";
  try {
    rawText = await file.text();
  } catch {
    showToast("Could not read the selected save file.");
    return;
  }

  const parsed = parseAndValidateSave(rawText);
  if (!parsed.ok) {
    showToast(parsed.message);
    return;
  }

  if (state && hasUnsavedChanges) {
    const wasRunning = !autoplayPaused;
    if (wasRunning) pauseAutoplay();
    const confirmed = window.confirm(
      "You have unsaved progress in the current game. Replace it with the loaded save?"
    );
    if (!confirmed) {
      if (wasRunning) toggleAutoplay();
      showToast("Kept current game intact.");
      return;
    }
  }

  state = parsed.state;
  lastSeasonSummary = null;
  placementType = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  familyPanelOpen = false;
  selectedFamilyEtxeId = state.residences[0]?.id ?? null;
  hasUnsavedChanges = false;

  closePanel();
  clearPlacementTerrain(mapContext);
  hidePlacement();
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  clearScenarioPreviews(mapContext);
  startGameUI(state);
  focusOn(mapContext, state.residences[0].coords, 13);
  refresh();
  resetAutoplayCountdown();
  showToast(`Loaded save: ${state.familyName}.`);
}

function handleNextSeason() {
  if (!state) return;

  const wasRunning = !autoplayPaused;
  resolveSeason();
  showToast("Season resolved. Results are shown on the map and resource bar.");

  if (wasRunning) resetAutoplayCountdown();
}

function resolveSeason() {
  lastSeasonSummary = advanceSeason(state);
  hasUnsavedChanges = true;
  refresh();
  return lastSeasonSummary;
}

function resolveSeasonAutomatically() {
  if (!state || autoplayPaused) return;

  clearTimer();
  deadlineMs = null;
  resolveSeason();
  resetAutoplayCountdown();
}

function toggleAutoplay() {
  if (!state) return;

  if (autoplayPaused) {
    autoplayPaused = false;
    startAutoplayTimer(false);
  } else {
    pauseAutoplay();
  }
}

function setAutoplaySeconds(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    renderTimer();
    return;
  }

  autoplaySeconds = Math.min(
    MAX_SEASON_SECONDS,
    Math.max(MIN_SEASON_SECONDS, Math.round(parsed))
  );
  remainingMs = autoplaySeconds * 1000;

  if (autoplayPaused || !state) {
    clearTimer();
    deadlineMs = null;
    renderTimer();
  } else {
    startAutoplayTimer(true);
  }
}

function resetAutoplayCountdown() {
  remainingMs = autoplaySeconds * 1000;

  if (!state || autoplayPaused) {
    clearTimer();
    deadlineMs = null;
    renderTimer();
    return;
  }

  startAutoplayTimer(true);
}

function startAutoplayTimer(resetCountdown) {
  clearTimer();

  if (!state || autoplayPaused) {
    renderTimer();
    return;
  }

  if (resetCountdown || remainingMs <= 0 || remainingMs > autoplaySeconds * 1000) {
    remainingMs = autoplaySeconds * 1000;
  }

  deadlineMs = Date.now() + remainingMs;
  renderTimer();

  timerId = window.setInterval(() => {
    if (!state || autoplayPaused || deadlineMs === null) return;

    remainingMs = Math.max(0, deadlineMs - Date.now());
    renderTimer();

    if (remainingMs <= 0) {
      resolveSeasonAutomatically();
    }
  }, TIMER_TICK_MS);
}

function pauseAutoplay() {
  if (deadlineMs !== null) {
    remainingMs = Math.max(0, deadlineMs - Date.now());
  }

  autoplayPaused = true;
  clearTimer();
  deadlineMs = null;
  renderTimer();
}

function clearTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function renderTimer() {
  renderSeasonTimer({
    paused: autoplayPaused,
    seconds: autoplaySeconds,
    remainingSeconds: remainingMs / 1000,
    seasonIndex: state?.date?.seasonIndex ?? 0,
    year: state?.date?.year ?? 1100
  });
}
