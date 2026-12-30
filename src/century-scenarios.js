// 3 Playable Era 3 Clerk Challenge Scenarios derived from the 300-village 100-year study (#130).
// Pure domain module — zero DOM or Leaflet dependencies.
// Keeps STARTING_SCENARIOS in src/scenarios.js completely untouched.

import { STARTING_SCENARIOS } from "./scenarios.js";
import {
  CENTURY_START_YEAR,
  createEra3VillageState,
  simulateCenturyVillage
} from "./century-sim.js";

export const CLERK_CHALLENGE_SCENARIOS = Object.freeze([
  {
    id: "iron-fever-backfire",
    title: "The Burdinola Boom",
    badge: "Short-Term Boom → Late Backfire",
    highlightType: "backfire",
    baseScenarioId: "aizpea-goierri",
    strategyId: "iron_rush",
    compareStrategyId: "balanced_steward",
    seed: 133261,
    startYear: CENTURY_START_YEAR,
    defaultScrubYear: 1285,
    shortSummary:
      "Locked Miners & a Smith surge ahead early (16 pop, 4 hearths by 1285 vs Balanced 11/2), then starve the parish into collapse.",
    description:
      "Zerain's Aizpea parish enters Era 3 (1260) committed to Iron Fever: 2 locked Miners, 1 locked Smith, sole-heir conservation OFF, and aggressive iron/tool goals. Left on autopilot it wins the first 25 years, then crashes to 1 surviving resident with 14 household disappearances.",
    lesson:
      "Short-term industrial surges look heroic on Year-25 charts, yet rigid labor locks and unguarded heirs collapse food resilience over a century. Unlock workers or enable sole-heir conservation early to turn boom into longevity.",
    verifiedOutcome: {
      year25Pop: 16,
      year25Hearths: 4,
      year100Pop: 1,
      year100Hearths: 0,
      baselineYear25Pop: 11,
      baselineYear25Hearths: 2,
      baselineYear100Pop: 8,
      baselineYear100Hearths: 1,
      idleIronPct: 20.0,
      disappearances: 14
    }
  },
  {
    id: "granary-bottleneck",
    title: "The Hoarded Granary",
    badge: "High Reserves · Idle Mines",
    highlightType: "idle_mine",
    baseScenarioId: "zubia-ormaetxea",
    strategyId: "conservative_granary",
    compareStrategyId: "balanced_steward",
    seed: 126411,
    startYear: CENTURY_START_YEAR,
    defaultScrubYear: 1285,
    shortSummary:
      "Conservative 3× food reserves protect early iron+tools (+32 vs Balanced) while idling the iron mine 38.5% of seasons.",
    description:
      "Tolosa's Oria parish runs Conservative Granary stewardship: 3× food reserve floor, high timber/stone minimums, and persistent Secure Food priority. On autopilot food-guard preemption idles the iron mine nearly 2 in 5 seasons and rigid reserves stall succession until the house empties.",
    lesson:
      "Over-conservative buffers reduce agility: food-safety preemption crowds out iron extraction and blocks marriages when surplus dips below 3× reserves. Relax the reserve floor to Balanced once the granary stabilizes.",
    verifiedOutcome: {
      year25Pop: 11,
      year25Hearths: 1,
      year100Pop: 0,
      year100Hearths: 0,
      baselineYear100Pop: 16,
      earlyIronDeltaVsBalanced: 32,
      idleIronPct: 38.5,
      disappearances: 14
    }
  },
  {
    id: "vanishing-hearths",
    title: "The Vanishing Hearths",
    badge: "Hands-Off Drift · No Clerk",
    highlightType: "drift",
    baseScenarioId: "irizar-etxezarreta",
    strategyId: "proposal_only",
    compareStrategyId: "balanced_steward",
    seed: 133672,
    startYear: CENTURY_START_YEAR,
    defaultScrubYear: 1290,
    shortSummary:
      "Delegation starts OFF in Hernani. Without a Clerk, all active hearths vanish within 25 years and the iron mine sits idle 50% of the time.",
    description:
      "Hernani's balanced Urumea parish starts Era 3 (1260) with aging satellite etxeak, an iron mine, and a burdinola—but Clerk delegation is switched OFF (proposal-only mode). Left unattended, succession stalls, workers dwindle, and the mine stands idle half the century.",
    lesson:
      "Even rich valleys vanish through quiet neglect. Across 60 hands-off runs in the 300-village study, 0% survived 100 years—turning on Clerk delegation with Balanced stewardship lifts survival above 91%.",
    verifiedOutcome: {
      year25Pop: 8,
      year25Hearths: 0,
      year100Pop: 0,
      year100Hearths: 0,
      idleIronPct: 50.0,
      disappearances: 2
    }
  }
]);

export function getClerkScenarioById(scenarioId) {
  return CLERK_CHALLENGE_SCENARIOS.find((entry) => entry.id === scenarioId) ?? null;
}

export function createClerkScenarioGame(scenarioId, { includeNeighbors = true, includeFinds = true } = {}) {
  const sc = getClerkScenarioById(scenarioId);
  if (!sc) return null;
  const state = createEra3VillageState({
    baseScenarioId: sc.baseScenarioId,
    seed: sc.seed,
    strategyId: sc.strategyId,
    startYear: sc.startYear,
    includeNeighbors,
    includeFinds,
    scenarios: STARTING_SCENARIOS
  });
  state.challengeScenarioId = sc.id;
  return state;
}

export function simulateClerkScenarioPreview(scenarioId) {
  const sc = getClerkScenarioById(scenarioId);
  if (!sc) return null;
  return simulateCenturyVillage({
    baseScenarioId: sc.baseScenarioId,
    seed: sc.seed,
    strategyId: sc.strategyId,
    startYear: sc.startYear,
    years: 100,
    keepHearths: false
  });
}
