// Pure-domain Era 1 iron, burdinola smithing, and pooled tool wear (#15).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";

export const TOOL_WEAR_SEASONS = 10;

export const TOOL_ELIGIBLE_OCCUPATIONS = new Set([
  "Farmer",
  "Herder",
  "Forestry",
  "Miner",
  "Fisher"
]);

export function ensureToolState(state) {
  if (!state) return;
  state.stores ??= {};
  state.stores.iron = Math.max(0, Math.trunc(state.stores.iron ?? 0));
  state.stores.tools = Math.max(0, Math.trunc(state.stores.tools ?? 0));
  const threshold = Math.max(1, Math.trunc(state.toolWear?.threshold ?? TOOL_WEAR_SEASONS));
  const ticks = Math.max(0, Math.trunc(state.toolWear?.ticks ?? 0));
  state.toolWear = { ticks, threshold };
}

export function useToolBonus(state, occupation) {
  if (!state) return 0;
  ensureToolState(state);
  if (!isFeatureUnlocked(state, "tools")) return 0;
  if (!TOOL_ELIGIBLE_OCCUPATIONS.has(occupation)) return 0;
  if ((state.stores.tools ?? 0) <= 0) return 0;

  state.toolWear.ticks += 1;
  while (state.toolWear.ticks >= state.toolWear.threshold && state.stores.tools > 0) {
    state.toolWear.ticks -= state.toolWear.threshold;
    state.stores.tools -= 1;
  }
  return 1;
}

export function resolveSmithyWork(state, asset, worker, messages = [], { maxCraft = 1 } = {}) {
  if (!state || !worker) return 0;
  ensureToolState(state);
  if (!isFeatureUnlocked(state, "smithy")) return 0;

  let crafted = 0;
  while (crafted < maxCraft && (state.stores.iron ?? 0) >= 1 && (state.stores.wood ?? 0) >= 1) {
    state.stores.iron -= 1;
    state.stores.wood -= 1;
    state.stores.tools += 1;
    crafted += 1;
  }

  if (crafted > 0) {
    messages.push(
      `${asset.name}: ${worker.givenName} forged +${crafted} tool${crafted === 1 ? "" : "s"} (-${crafted} iron, -${crafted} wood).`
    );
  }
  return crafted;
}
