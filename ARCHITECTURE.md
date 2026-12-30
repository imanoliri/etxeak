# Architecture

## Purpose

Etxeak is a simulation-first generational strategy game. The software architecture should make household life, kinship, work, land, and historical change independently testable and reusable across campaigns.

The first campaign is **Urumea, c. 1100**, but the engine must not hard-code Urumea-specific rules into the simulation core.

## Architectural principles

1. **Discrete seasonal turns** — one simulation turn is one season; four seasons form a year.
2. **Deterministic simulation** — given the same initial state, player decisions, and random seed, the simulation should produce the same result.
3. **Simulation separate from UI** — game rules must run without rendering or browser state.
4. **Data-driven campaigns** — geography, starting households, seasonal calendars, occupations, assets, historical events, and balance values belong in content/configuration data rather than engine code where practical.
5. **People are persistent entities** — every person has a stable ID and genealogy even if the UI only foregrounds household heads and other important adults.
6. **Autonomy by default, intervention by exception** — ordinary labour and life progression should resolve automatically; the player can override important choices.
7. **No hidden duplication of property or population** — births, deaths, marriages, migration, inheritance, and construction must move or transform explicit state.
8. **Historical systems are contextual** — later crops, institutions, technologies, building types, and social structures should be enabled by campaign/date/location rather than universally available.

## Core simulation loop

Each seasonal turn resolves in explicit phases:

1. **Season opens**
   - Update available seasonal activities.
   - Surface urgent conditions, events, shortages, and opportunities.
2. **Planning**
   - Auto-assign eligible workers to occupations/workplaces.
   - Apply player overrides and locked assignments.
   - Choose or continue construction and land-development projects.
   - Resolve household-level decisions such as marriage, migration, or major purchases when available.
3. **Work and production**
   - Apply labour to fields, livestock, forestry, mines, workshops, construction, transport, and other productive assets.
   - Progress multi-season and multi-year projects.
4. **Consumption and storage**
   - Consume food and other household necessities.
   - Update stores, livestock, spoilage, slaughter, seed reserves, and similar seasonal resources.
5. **Social and demographic resolution**
   - Resolve births, deaths, aging milestones, marriages, departures, arrivals, and household formation when applicable.
6. **Events and consequences**
   - Resolve local, systemic, and historical events.
   - Update relationships, obligations, rights, reputation, and memories.
7. **Season summary**
   - Present material changes and notable family events.

At the end of winter, the game also produces an **annual household summary** and advances year-based processes.

## Domain model

### World

The top-level campaign state.

Suggested shape:

- current date: year + season
- deterministic random seed/state
- places and geography
- households
- people
- assets and projects
- relationships and rights
- historical/world state
- event log
- campaign ruleset

### Person

Every individual exists as a persistent entity, including children.

Core fields:

- stable ID
- given name and surname/name components (including ordered `surnames[]` up to 8 entries interleaved from father and mother for both sons and daughters, stored separately from `id` and household names)
- sex
- birth/death dates
- biological/legal parents where known
- spouse/partner links
- household membership
- residence
- age/life stage
- occupation
- skills/aptitudes
- work capacity
- health/status as needed
- migration status
- inheritance links
- important memories/events

Children are simulated but should not require routine micromanagement. They gain work capacity gradually at historically plausible ages and become eligible for marriage/adult household roles according to period-appropriate campaign rules.

### Household

The main social-management unit.

A household contains:

- household ID
- current adult heads
- household display name, normally derived from the heads for the MVP
- members
- residence
- controlled or accessed assets
- stored resources
- obligations/debts
- rights
- household priorities
- reputation/relationships
- lineage/history references

For the initial design, a household may be displayed using the surnames of its two heads, e.g. **Irizar Etxezarreta**. Naming conventions must remain campaign-configurable rather than assumed universal across all centuries.

### Genealogy

Genealogy is derived from persistent Person relationships rather than maintained as a separate disconnected structure.

The genealogy view should be able to show:

- parents and children
- marriages/unions
- household membership over time
- departures and migrations
- founding of new households
- succession/inheritance
- deaths

### Residence / building

Code should distinguish the **social household** from the **physical building**.

Do not use one ambiguous object for both.

A residence/building may be:

- a dwelling/etxe
- later, where historically appropriate, a baserri/farmstead
- workshop
- forge
- mill
- mine structure
- port facility
- other campaign-specific structure

The recognizable later baserri should not be assumed to exist in the Urumea c. 1100 campaign.

### Campaign geography, place, and land

The world uses real geography, but the MVP does not need a full GIS simulation.

A Place can represent:

- settlement
- house site
- field parcel
- pasture
- woodland
- river location
- ford/bridge
- mine/resource site
- market
- religious site
- port
- route node

Places can have coordinates and connections/distances. Access and control are modeled through ownership, customary rights, leases, kinship, obligations, or other campaign-specific mechanisms.

The implemented prototype uses `src/geography.js` backed by `src/terrain-grid.js` (an offline `192 × 180` SRTM/Terrarium z10 elevation raster at ~350 m resolution covering 100% of `42.88–43.48° N, -2.42 to -1.65° W`) as the single campaign-owned geography query boundary. A coordinate deterministically resolves to terrain/land-cover class (`water`, `valley`, `hillside`, `upland`, `exposed-rock`), real elevation, slope, topographic position, drainage, and any configured mineral deposit. Construction asks this module for a structured suitability verdict and explanation before testing work radius or spending resources. It never infers buildability from OpenTopoMap or OpenStreetMap tiles.

The elevation, slope, and Bay of Biscay water boundary come from the offline SRTM DEM raster across the entire map (so all Basque valleys, plains, coastal ports, and hill passes—not just the four starting valleys—are accurately passable and buildable while steep peaks like Ernio and Aiako Harria block roads), while soil/land-cover heuristics outside configured zones remain gameplay scaffolding. Mineral deposits are explicit campaign records: their point locations, resource types, active date range, evidence summary, confidence, and source URLs live in `src/geography.js`. The c.1100 layer currently enables Arditurri (high confidence for medieval iron extraction) and Irugurutzeta (medium confidence for the site's precise medieval attribution within the documented Aiako Harria mining landscape). The small eligibility radius around each source point is still a gameplay abstraction, not a claim about an excavated ore-body boundary.

This boundary is deliberately replaceable by researched raster/vector campaign data later without changing simulation or UI callers. Altitude is context rather than a universal mine threshold; mines require a historically enabled deposit. `evaluateAllMineralDeposits` and `evaluateMineralDepositReach` evaluate active deposit eligibility consistently across the toggleable **Mineral deposits** map layer, the Build panel reach summary, and placement validation (`startProject("mine", ...)`). During placement, the map samples the same query and renders transparent green/red cells with terrain facts and rejection reasons.

### Productive asset

Production happens through explicit assets rather than generic income.

Examples:

- field
- herd or pig group
- pasture access
- woodland
- mine
- forge
- mill
- fishing resource
- port facility

An asset defines:

- location
- capacity
- seasonal work requirements
- required occupations/skills
- inputs
- outputs
- condition
- access/ownership
- modifiers

### Livestock animal

MVP-0 now keeps sheep as explicit simulation entities rather than allowing the pasture system to manufacture anonymous livestock points.

Each animal record contains:

- stable animal ID;
- species/kind (`sheep` in the current prototype);
- sex;
- age in whole years;
- alive/dead state.

Life stage is derived from age rather than stored as an independent source of truth:

- newborn: age < 1;
- juvenile: 1 ≤ age < 2;
- adult: 2 ≤ age < 8;
- old: age ≥ 8.

The aggregate `stores.livestock` number remains for compatibility with the existing HUD/value economy, but it is a synchronized projection of living animal records. All mutations that add/remove livestock must pass through livestock-domain helpers so the aggregate count cannot drift from explicit state.

Current reproduction rule:

- resolve in Spring;
- require at least one worked pasture with a Herder;
- require at least one adult female and one adult male;
- each worked pasture can produce at most one lamb, capped by the number of adult females;
- newborn sex uses the same deterministic seeded RNG as other simulation randomness.

At the end of Winter, every living animal ages by one year. Ordinary slaughter removes an explicit animal, prefers older slaughterable stock, protects an existing adult breeding pair where possible, and uses age-dependent prototype food yields. During seasonal food consumption, if food stores are insufficient, `slaughterOneForEmergency` automatically sacrifices slaughterable sheep (`old` → `adult` → `juvenile`, skipping 0-yield newborns) until food needs are covered or no slaughterable sheep remain—protecting a breeding pair while surplus stock exists, then falling back to the remaining adult pair rather than letting people starve.

The present age thresholds, starting-age distribution, reproduction cap, and slaughter yields are gameplay placeholders. They must remain easy to replace with campaign/species-specific historical data later.

### Occupation and work assignment

A person can have a persistent occupation such as farmer, herder, charcoal burner, miner, smith, builder, transporter, etc.

The simulation should:

1. retain an occupation until circumstances change;
2. automatically choose sensible work based on household needs, skills, season, available workplaces, distance, and existing occupation;
3. allow the player to override or lock an assignment;
4. prevent ineligible children or incapacitated people from being treated as full workers;
5. allow part-time/seasonal work where historically appropriate.

**Occupation** and **this season's task** should be separate concepts. A farmer can spend part of winter repairing a building without ceasing to be a farmer.

### Project

Construction and land development are projects with progress over time.

Examples:

- clear/create farmland
- build or expand a dwelling
- establish a mine
- build a forge
- construct a mill
- build port infrastructure

A project contains:

- site
- required labour
- required materials
- eligible seasons
- progress
- expected duration
- required skills/tools
- completion effects

Projects should take realistic numbers of seasons or years. They do not complete instantly when resources are clicked.

### Marriage and household formation

Marriage changes both kinship and residence.

Possible outcomes include:

- spouse joins the husband's existing household;
- spouse joins the wife's existing household;
- couple establishes a new household;
- couple moves into another established household where circumstances support it.

The simulation should choose a plausible default from inheritance, available space/resources, family needs, local practice, and opportunity. The player may intervene in important marriages.

### Migration

Migration can be temporary or permanent.

Reasons include:

- paid work
- apprenticeship/learning
- marriage
- service
- lack of land
- trade
- institutional/religious career
- founding a new household

A migrant remains part of the genealogy and can retain relationships, obligations, remittances, claims, or return possibilities.

### Succession and inheritance

Succession is a state transition, not a scripted cutscene.

When a household head dies, retires, or loses the role:

- determine eligible successors;
- transfer household headship;
- transfer or divide property according to campaign rules and player decisions;
- move non-inheriting members where appropriate;
- preserve all genealogy and historical ownership records;
- create new households/branches when necessary.

## Seasonal calendar

Campaigns define which activities are possible or important in each season.

The Urumea MVP should at minimum support distinct windows for:

- planting/sowing
- livestock care and grazing
- spring animal reproduction
- harvest
- slaughter and preservation
- woodland work
- construction
- winter consumption, maintenance, and annual animal aging

The calendar must be configuration, because agricultural timing and economic activities can differ by period, elevation, crop, animal species, and region.

## Demography

Population should emerge organically from people rather than from a settlement growth percentage.

Population changes through:

- births
- childhood survival
- aging
- marriage
- fertility
- death
- inward migration
- outward migration
- household splitting

Demographic rates should be historically calibrated later, but the architecture must support age-specific and context-sensitive probabilities rather than a single annual population-growth value.

MVP-0 currently implements deterministic placeholder age-specific death rates and a simple annual birth chance for the two living household heads. These values exist only to exercise organic population change and are not yet historically calibrated.

## Historical change

The simulation core should expose mechanisms; campaign content determines when new opportunities or pressures appear.

Examples:

- new political authority
- church obligations
- market access
- a mill or road
- new crop
- improved forge technology
- war or feud
- institutional career
- migration network

Historical change modifies available actions and incentives rather than awarding abstract technology points.

## Current code boundaries

The MVP-0 implementation is deliberately lightweight and framework-free:

- `src/scenarios.js` — data-driven starting families, people, initial resources, and assets;
- `src/eras.js` — pure calendar era windows (`1100+`, `1140+`, `1200+`, `1260+`, `1350+`), feature unlocks, and occupation era gates (`#12`, `#75`);
- `src/tools.js` — Era 1 pooled tool stock, `10`-season slow wear, `+1` gathering bonus (including livestock work), and `Burdinola` smithy production (`#15`);
- `src/settlements.js` — pure-domain settlement hierarchy (`Etxe 1.5 km -> Herri 3.0 km unified village district -> Hiri 5.5 km chartered town`), deterministic overlap assignment (`resolveSettlementAssignments`, `getResidenceManagingCenter`, `getSettlementOverview`, `setResidenceCenterOverride` with nearest opened center → tier `hiri > herri > etxe` → `foundedYear` → `id` tie-break and optional `managedByCenterId` override), real named urban/village household records (`residence.households[]`, `ensureSettlementHouseholds`, `migrateSettlementHouseholds`, `getUrbanHouseholdStatus`, `getSettlementHouseholdsSummary`) replacing headcount estimates, Hiri urban migration, and town charters/policies without UI coupling (`#14`, `#53`, `#119`);
- `src/clerk.js` — pure-domain Era 3 (`1260+`) Clerk delegation engine (`runSettlementClerks`, `selectClerkMarriageOption`, `getSettlementWorkPlanSteering`, `evaluateSettlementGoals`, `recordSettlementProductionForGoals`, temporary priority expiry) with shared family-wide `reservationLedger`, reserve floor presets (`balanced` 2× food + basics default, `conservative` 3× food + reserves), heir conservation policy, optional parish bounds (`maxRuralEtxeak`, `maxFoodSites`, default `null` = unlimited), static terrain build-candidate caching, deterministic cost-biased + diverse `fnv1a32` marriage selector, local expansion planning (no idle stone mine duplication), and monotonic `production` vs separately labeled `stockpile` goals (`#119` Slices 3–4, `#130`);
- `src/century-sim.js` — pure-domain fast seeded 100-year Era 3 village simulator (`createEra3VillageState`, `simulateCenturyVillage`, `runCenturyCohort`, `buildCenturyCohortTasks`, `finalizeCenturyCohort`) driving real `advanceSeason` + Clerk rules across 5 strategies (`proposal_only`, `balanced_steward`, `conservative_granary`, `iron_rush`, `rapid_expansion`), with causal classifiers (`classifyHouseholdLossCause`, `classifyIronMineIdleCause`), turning-point extraction, and automatic short-term-winner → late-backfire detection (`#130`);
- `src/century-scenarios.js` — 3 playable Era 3 Clerk challenge scenarios (`CLERK_CHALLENGE_SCENARIOS`, `createClerkScenarioGame`, `simulateClerkScenarioPreview`) derived directly from verified 300-village cohort seeds while keeping `STARTING_SCENARIOS` untouched (`#130`);
- `src/century-viewer.js` — pure HTML/SVG controller for the 3-tab `#century-overlay` modal (`Replay Viewer` with multi-series chart, turning-point pins & scrubber; chunked `Strategy Cohort` runner with Year-25 vs Year-100 table & causal bars; `3 Clerk Scenarios` launch cards) (`#130`);
- `src/maritime.js` — Era 4 shipyards at Chartered Ports (`Txalupa`, `Nao`, `Galeón`), seasonal expedition progression (`Coastal Whaling`, `Iceland`, `Americas`, post-victory `Terra Nova` & `Circumnavigation`), and Dynasty Victory state (`#13`);
- `src/renown.js` — Era 4 Renown diplomacy (3/yr global gift cap, diminishing yield, net-outflow anti-ping-pong protection) and 12th–16th c. monument completion/Churchman prestige (`#71`);
- `src/invasions.js` — Era 3–4 outside invasions with visible headcount and 3-season warning lead time, militia muster, optional neighbor defense aid, and nonlinear Lanchester casualties on persistent people (`#17`);
- `src/terrain-grid.js` — offline 192 × 180 SRTM/Terrarium z10 elevation, slope, and TPI raster covering 100% of `CAMPAIGN_BOUNDS`;
- `src/geography.js` — deterministic campaign bounds, full-map DEM terrain/soil classification, water masking, mineral/port/woodland/pasture content, coordinate queries, and per-building suitability rules;
- `src/finds.js` — deterministic terrain-weighted collectible resource finds (`generateInitialFinds`, `evaluateFindReach`, `collectResourceFind`) using an independent seed (never mutating `state.rngState`), rewarding expansion beyond the starting etxe with finite one-time hauls synced with livestock and Chronicles;
- `src/livestock.js` — explicit sheep records, age/life-stage derivation, breeding-pair checks, yearly aging, additions/removals, slaughter yields, and synchronization of the aggregate livestock count;
- `src/roads.js` — explicit road start resolution (`resolveRoadStart` snapping only to etxeak, road endpoints, road interior T-junctions, or planned road endpoints while rejecting unconnected free ground), point-to-segment projection, and road network connectivity queries;
- `src/demolition.js` — pure road removal and building/project demolition validation, consequence inspection, occupied/last-etxe blocking, ownership enforcement, dependent project cleanup, and worker resynchronization;
- `src/commerce.js` — deterministic resource values, value-based trade quotes, partner production capability, geographic distance, transport cost, distinct trade-year history, and livestock transfers through the livestock domain helpers;
- `src/households.js` — eligible etxe founders, marriage-value calculation, static wife candidates, resource payment, livestock payment through domain helpers, opening a completed etxe with a founding couple (including procedural heraldry derivation), succession capacity relocation (`planSuccessionRelocations`, moving up to two non-participant working-age adults unemployed-first into real opened destination capacity with pre-confirmation preview and atomic Chronicles/worker sync), and live per-etxe household roster queries (`getEtxeHouseholdSummary`, `getFamilyEtxeSummaries`) distinct from ancestry;
- `src/proposals.js` — household proposal (default **On**, toggleable **Off**) and provisional succession-outlook module (`evaluateSuccessionOutlooks`, `syncHouseholdProposals`, `editProposal`, `acceptProposal`, `declineProposal`), defaulting payment to `livestock` with explicit shortfall reporting, deduplicating dismissed/proactive notices, previewing `#74` relocations, handing off new-etxe site placement cleanly, and revalidating live eligibility/affordability on confirmation;
- `src/heraldry.js` — pure-domain deterministic Basque solar procedural heraldry (`createFoundingHeraldry`, `deriveChildHeraldry`, `isValidHeraldry`, `isLegacyV1Heraldry`, `upgradeLegacyHeraldry`, `formatHeraldrySummary`, `ensureHeraldryState`) using an isolated `FNV-1a` + `mulberry32` PRNG, metal-ground majority, Basque charges/bordures, and V1→V2 save upgrade (see [docs/HERALDRY.md](docs/HERALDRY.md));
- `src/heraldry-svg.js` — pure inline SVG Basque coat-of-arms renderer (`renderShieldSvg`) with full and compact Map-LOD detail levels;
- `src/families-view.js` — pure read-only projection (`getOtherFamiliesForDisplay`) separating muted contextual display of other families from the player's own family;
- `src/neighbors.js` — deterministic, seeded neighbor household growth and seasonal decisions (`createNeighborStates`, `decideNeighborSeason`, `advanceNeighborsSeason`, `getPartnerFamily`) continuing past their first additional etxe across generations using real simulation, `#74` succession relocation, legal `tradeWithFamily` resource acquisition from safe surpluses, cost, geography, and founding rules without hidden resources;
- `src/save.js` — versioned save serialization (`etxeak-save` v1), strict schema/referential validation, and deterministic restoration across player and neighbor states;
- `src/autosave.js` — browser `localStorage` active-session persistence (`etxeak-autosave-v1`) wrapping `src/save.js` with honest write-failure handling, paused restore on reload, and separate Exit-to-Menu vs New Game clearing; Android WebView host persistence remains to be verified on-device separately;
- `src/map.js` — Leaflet-only rendering and map interaction;
- `src/ui.js` — DOM rendering for setup, family, build, resources, and summaries;
- `src/main.js` — application orchestration;
- `tests/` — deterministic simulation tests, including explicit livestock lifecycle coverage.

The simulation module does not import Leaflet or browser DOM APIs. Campaign/scenario data remains separate from simulation logic.

### Runtime performance & reproducibility (`#118`)

- **Compact autosaves & single-pass serialization (`src/save.js`, `src/autosave.js`):** `serializeSave(state, { pretty })` avoids redundant deep cloning when state is already normalized (without mutating live state) and `saveAutosave` writes compact JSON (`pretty: false`, ~48% smaller, 100% compatible with `parseAndValidateSave` and immediately durable on reload).
- **Keyed map layer diffing (`src/map.js`):** `renderOtherFamilies`, `renderPortSites`, `renderResourceFinds`, and `renderMineralDeposits` skip rebuilds when their entity/interactivity signatures are unchanged, while `renderGameState` patches roads, residences, assets, projects, and people via keyed registries (`syncGameRegistry` + `buildMapRenderSignature`) dispatching click handlers through `mapContext._gameHandlers`.
- **Spatial & lookup caches (`src/roads.js`, `src/geography.js`, `src/simulation.js`, `src/clerk.js`):** `buildCompletedRoadGraph` caches in a `WeakMap` keyed by `state` and structural road signature; `getGeographyAt` keys its bounded cache (`8192` entries) by deposit-epoch bitmask (`getDepositEpochKey(year)`) so 100-year runs never thrash annually; `buildSettlementWorkPlan` precomputes site demand and occupied counts once (`O(N + A)`); `clerk.js` caches static terrain-valid build candidates per `(origin, type, depositEpoch, eraEpoch)`; and `advanceSeason` exposes backward-compatible `skipProposals`, `recordHistory`, and `returnDiagnostics` flags for fast headless causal tracing (`#130`).
- **Reproducible benchmark:** Run `node scripts/bench-perf.mjs [out.json]` to collect early + large-save Node split timings, save byte sizes, heap usage, 40-season deterministic parity snapshots, and Headless Chromium desktop (`1280×800`, 1× CPU) + mobile emulation (`390×844`, 4× CPU throttle) frame/long-task timings; run `node scripts/run-century-sim.mjs [seedsPerStrategy=60] [out.json] [--workers N]` for the 100-year Clerk cohort sweep (`#130`).

### Season-result presentation

`advanceSeason(state)` returns structured presentation metadata in addition to human-readable messages:

- `resourceDeltas` for the six HUD totals (food, wood, stone, livestock, people, etxeak);
- `activities` identifying map coordinates and worker counts for productive assets/projects worked during that season;
- the existing `messages` list for results that do not map cleanly to a single resource or location.

The UI renders this without altering simulation state: signed resource deltas in the top bar, 👤 activity markers on the map, and a compact non-blocking notification strip. The notification strip filters out routine economic messages (production, consumption, sowing/tending/harvest, and ordinary construction progress) because those are already visible through resource deltas and activity markers. It is reserved for notable events and warnings such as births, deaths, shortages, work-age transitions, livestock births/age transitions, and completed projects. Manual and automatic season passage use the same result object. The old blocking summary modal is no longer part of the normal season loop.

### Real-time season clock

MVP-0 uses a small real-time clock in `src/main.js` to invoke seasonal turns automatically. The default delay is **7 seconds per season**, configurable by the player from **1–300 seconds**, with pause/resume and manual advancement.

This timer is deliberately outside `src/simulation.js`. Wall-clock time is not part of deterministic game state: whether a season is advanced by the timer, the secondary **+1 Season** control, or the primary **Next Year** (`advanceYear(state)`) batch of four ordinary `advanceSeason` calls, every transition uses the same deterministic seasonal simulation step. `advanceYear` stops early only on mandatory interruptions (`victoryTriggered`, newly announced incoming invasions, or caller `shouldStop`) and extracts highlights directly from existing Chronicle/summary events without duplicating entries; `src/main.js` locks both time buttons against double-advance/repeat taps and persists autosave once after the batch.

As the project grows, these modules can split further into `domain/`, `systems/`, `content/`, `state/`, and `ui/` without changing the core rule that rendering is independent from simulation.

## Save games and reproducibility

Save data is implemented in `src/save.js` as versioned JSON (`format: "etxeak-save"`, `schemaVersion: 1`) containing:

- schema version & format identifier;
- simulation date;
- player & neighbor random states (`rngState`, `aiRngState`);
- full world/entity state, including explicit animal records, residences, people, assets, active projects, counters, and neighboring families;
- event/history log.

Loading validates structure, schema version, and referential integrity before touching active game state, and prompts for confirmation if the current session has unsaved progress.

A fixed seed is important for debugging and for reproducible tests.

## MVP-0 architecture: One House

MVP-0 intentionally runs only **one family simulation**. The map may contain many usable locations, but there are no AI households or neighbouring-family agents.

### Starting scenarios

A starting scenario is data, not bespoke code. Each scenario defines:

- family/household identity and display name;
- starting people and genealogy;
- starting residence/location;
- starting assets and stores;
- occupations;
- initial construction/development options.

The player selects exactly one starting family when beginning a game. Other starting families are not instantiated.

Starting scenarios currently provide only an aggregate starting livestock count. `createGame` deterministically expands that count into explicit prototype sheep records without consuming RNG state, so identical scenarios still begin identically and existing scenario content remains compact. Species/age/sex distributions should move into campaign data when historically calibrated livestock content is introduced.

### Builder occupation restoration

Builder is treated as a temporary assignment when it replaces another occupation.

- assigning a working person (including `Auto`) to Builder remembers their last non-Builder occupation;
- when the final active construction/land-development project completes, Builders automatically return to that remembered occupation (including `Auto`);
- a Builder without remembered work falls back to a sensible nearby non-construction occupation;
- occupation restoration happens in simulation state, not UI state.

### Port construction

Open-sea ports (`BUILD_TYPES.port`) cost 12 wood and 8 stone and require 6 Builder work. `src/geography.js` defines `PORT_SITES` (predefined real open-sea locations such as San Sebastián and Getaria, separated from future era unlocks); `evaluateBuildSite("port", ...)` rejects any unlisted coast, river, or inland location. Completed ports waive commerce transport food costs only when both trading families possess a completed port (`hasCompletedPort`) and credit **1 gold per in-game year** per completed owned port at Winter rollover (`resolveAnnualGoldIncome`, guarded by `annualIncome.lastPaidYear` against save/load double payout; standalone from later Era 3 `#53` and Era 4 `#13` designs). `resolveAnnualGoldIncome` also awards a separate stacking **1 gold per in-game year** per foreign family's original founding etxe (`getConnectedForeignFoundingEtxeak`) connected via completed `state.roads` to any player etxe, counting each qualifying foreign founding etxe once regardless of duplicate routes or later-founded foreign houses.

### Mine construction

Mine establishment uses the generic project lifecycle. Starting a mine deducts 10 wood and 10 stone, records a 10-work project, and requires both a location within 1.5 km of an existing etxe and a coordinate inside configured rocky terrain. Completion replaces the project with an explicit mine asset attached to the nearest etxe. Subsequent stone output uses the existing spatial Miner allocation; the mine does not produce by itself.

Rocky-terrain areas are campaign geography in `src/scenarios.js`. `src/simulation.js` owns placement validation and completion, while `src/map.js` only visualizes eligible areas during placement.

### Food shortages

MVP-0 tracks food shortages across the current calendar year.

- before declaring a shortage, `resolveConsumption` auto-sacrifices available slaughterable sheep (`slaughterOneForEmergency`) to cover missing food;
- every season in which household food remains insufficient after emergency slaughter increments yearly shortage pressure;
- at year end, each shortage season adds age-sensitive mortality risk;
- each shortage season reduces the annual household birth chance by 8 percentage points from the current 32% prototype baseline, reaching zero after four shortage seasons (normal non-zero seasonal food balance does not penalize births);
- newborn sex (`computeMaleBirthProbability`) uses the `0.5` baseline whenever existing founding/inheritance eligibility rules show adequate male founders or timely maturing boys on the way, applying a hidden bounded male-birth nudge (up to `0.68`) only under genuine lineage shortage and returning to `0.5` once coverage clears;
- continuous 1-year unemployment relocation (`resolveAtRiskUnemploymentRelocations`) tracks `person.unemployedSeasons` (resetting whenever a working-age resident fills an active job/project slot) and moves non-head working-age residents idle for 4 consecutive seasons at an at-risk etxe (`getEtxeWarningState` missing heads/successor or food shortage) atomically into same-family opened destinations offering both real housing capacity and an open eligible job (preserving family boundaries distinctly from later hiri migration);
- after annual demography resolves, the yearly shortage counter resets;
- these are provisional gameplay rates, not final historical calibration.

### Failed sowing state

Fields use the `sowingFailed` warning state specifically when a spring sowing attempt fails because there is no seed food. A missing Farmer can still prevent sowing and produce a message, but it does not set the red-ring warning state. The map renders the red ring only for `sowingFailureReason: "no-seed"`; Leaflet is not the source of truth.

### Etxe capacity and spatial labour

MVP-0 gives every residence two explicit gameplay constraints:

- **capacity** — default 8 residents;
- **work radius** — 1.5 km.

Capacity is stored on each residence so later building types/upgrades can vary it. Birth creation and movement into a residence both check available capacity. The two household heads must also reside in the same etxe for the current simplified birth rule.

Labour availability is spatial rather than tied only to an asset's nominal owning residence. For each productive asset or construction project, the simulation selects the nearest unused worker with the required occupation whose residence is within the 1.5 km work radius. A person can therefore work an asset associated with another family etxe if their own etxe is close enough, while remote assets remain inactive.

For mining specifically (`#115`), `getLocalOccupationDemand` groups `mine` and `ironMine` under the shared `Miner` occupation without double-counting workers (matching external overlapping miners 1-to-1 against reachable sites). Both `previewAutoOccupationDetails` and `resolveProduction` share `planMineAssignments`, which deterministically pairs available miners and reachable mines by resource need (`projectedIron - 3 * smithyCount < projectedStone` prefers iron mines; otherwise stone mines), constrained reachability (fewest reachable miners/sites first), distance, and stable ID — never asset insertion order.

For settlement-scale planning (`#119` Slices 1–4), `resolveSettlementAssignments` assigns each opened player `etxe`, asset, and project to at most one managing center (`hiri` 5.5 km, `herri` 3.0 km, or isolated `etxe` 1.5 km) using `nearest opened center -> tier (hiri > herri > etxe) -> foundedYear -> id`, honoring optional manual `residence.managedByCenterId` overrides (including self-managed independence; validated in `src/save.js` and cleared on center demolition in `src/demolition.js`) and never touching independent neighbor families. Both UI preview and `advanceSeason` execution call the single pure `buildSettlementWorkPlan(state, centerId)` / `buildFamilyWorkPlan(state)` pipeline so preview matches seasonal resolution slot-for-slot with zero duplicate worker, asset, or project bookings and emits explicit `reasonCode` explanations (`manual_lock`, `food_guard`, `clerk_goal`, `clerk_priority`, `construction_priority`, `iron_need`, `stone_need`, `balanced_demand`, `site_paused`, `project_blocked_dependency`, `vacant_no_labor`).

`herri` and `hiri` settlements store real named `residence.households[]` records (with `headPersonIds`, `pastHeadCouples`, `generation`, and `originMarriageScenarioId`) instead of estimating counts from headcount. Migrant arrivals form real named single-head households (`awaiting_spouse`) that can marry via `establishUrbanHouseholdMarriage` using canonical `#5` payment rules, produce persistent children with `parentIds` and `householdId` during `resolveAnnualDemography`, and inherit via `inheritUrbanHouseholdWithMarriage` while blocking double-booking of `person.headOfHouseholdId` across `validateEtxeFounder` and `isEligibleMaleSuccessor`. Legacy saves without `households[]` or `clerk` migrate deterministically via `migrateSettlementHouseholds` and `ensureAllClerkConfigs` without mutating `rngState`.

When delegation is enabled on an opened `herri`/`hiri` with an active Era 3 (`1260+`) `Clerk`, `src/clerk.js` runs strictly deterministically (independent neighbor families are always called with `runClerks: false`) using one shared family-wide `reservationLedger` ordered: (1) urgent succession for member etxeak and urban households, (2) optional `conserveOnlyHeir` reservation, (3) opening built unopened member etxeak, (4) marrying awaiting migrant urban households, and (5) worthwhile local building/road/rural etxe expansion respecting the reserve floor (`balanced` default or `conservative`), 2-season anti-churn hysteresis, and idle-mine guards. Marriages use a deterministic `fnv1a32` bounded cost-biased and recent-repeat diversity selector across all affordable reserve-safe partner families. Temporary priorities expire silently at the end of their target year, while `production` goals track monotonic progress unaffected by spending or tool wear and stop upon completion.

Individual production assets (`PAUSABLE_ASSET_TYPES`) and construction projects support optional boolean `paused` state (`#116`, validated in `src/save.js`, defaulting to active for legacy saves). `setAssetPaused` and `setProjectPaused` preserve building/project state and progress while calling `syncWorkersAfterStructureChange`. Paused sites are excluded from `getLocalOccupationDemand`, `chooseHybridAutoOccupation`, `planMineAssignments`, `resolveProduction` (fields still run seasonal `sown`/`tended` lifecycle resets without assigning a Farmer or harvesting/sowing), and `resolveProjects`. Manual assignments cannot bypass a paused site; `getPausedSiteNoteForOccupation` surfaces a clear explanation when all reachable sites for a worker's role are paused.

The work radius is simulation data expressed in kilometres; Leaflet only visualizes it as a subtle circle. Map rendering must never become the source of truth for distance checks.

For MVP-0, new etxe projects must themselves be within 1.5 km of an existing etxe so construction can be physically reached. This makes expansion a sequence of inhabited/workable nodes.

Both values are provisional balance constants and should remain easy to configure.

### Deterministic neighbor households

Alongside the player-controlled family, `createGame` initializes `state.neighbors` via `src/neighbors.js` (`createNeighborStates`). On every `advanceSeason`, each neighboring family advances deterministically in stable ID order using its own seeded `aiRngState`, the exact same seasonal economy, geography, resource costs, Builder allocation, and `#5` etxe-founding rules (never granting hidden resources or rubber-banding to the player). Commerce (`getPartnerFamily`) and the muted map layer (`getOtherFamiliesForDisplay`) read live neighbor residences, assets, and populations.

### Commerce contacts

MVP-0 still simulates exactly one family. The unchosen starting scenarios may, however, be projected onto the map as **static commerce contacts**.

Commerce is intentionally shallow:

- entering Commerce mode reveals the other scenario locations and fits the map to them;
- a contact's saleable resources are derived from its configured productive assets;
- valued resources are food = 1, wood = 2, stone = 3, livestock = 3, gold = 10;
- barter uses equal intrinsic resource value: food = 1, wood = 2, stone = 3, livestock = 3, gold = 10;
- the total value of the requested received quantity is the target value;
- the player pays with whole units of one selected valued resource, using `ceil(target value / payment-resource value)`, so any indivisible mismatch is lost by the player;
- rounding is applied once to the whole requested trade, not separately per received unit;
- transport is outside the barter value and additionally consumes 1 food per started 50 km from the player's nearest etxe, waived to 0 when both trading families have a completed port;
- successful trades record distinct calendar years per partner family;
- when requesting gold from a tracked neighbor (`stores.gold`), availability is checked against their gold reserve and both player and partner inventories settle cleanly; otherwise contacts have no simulated labour, demography, or price response in commerce.

The trade calculation lives in `src/commerce.js`, outside Leaflet/UI code. The map only displays partner locations and the UI only submits trade choices. Livestock trades delegate animal creation/removal to `src/livestock.js` so the trade abstraction cannot desynchronize explicit animal state.

This is an explicit MVP-0 exception to the otherwise single-family world: other families exist as fixed external economic endpoints, not autonomous household simulations.

### Opening a completed etxe

Construction and household establishment are separate state transitions.

A completed new etxe is created with:

- `opened: false`;
- no head-person IDs;
- zero residents;
- normal physical capacity and coordinates.

Ordinary movement into that residence is blocked until it is opened.

To open it, `src/households.js` validates a founding man via `validateEtxeFounder` (alive, `sex === "M"`, working-age, unmarried, and not already an etxe head) and validates the incoming spouse via `isEligibleFoundingSpouse` (`sex === "F"`). The UI only lists eligible male founders and re-validates both founder and female spouse across `src/main.js` and `src/ui.js` so stale UI selections cannot bypass game rules. Newborn children in `src/simulation.js` also draw sex-matched given names without altering existing saves or existing etxe leadership.

The wife payment uses the same resource-value system as commerce:

- base required value 10;
- -1 for each distinct year with at least one successful trade with that family;
- minimum required value 3;
- payment rounds upward to whole units of the chosen resource.

If livestock is used as payment, the household layer removes explicit animals through the livestock domain helper rather than decrementing only the aggregate number.

On success, the simulation deducts payment, moves the man into the residence, creates the incoming woman as a persistent person, links the spouses, records both head IDs on the residence, marks it opened, renames it from the two heads' surnames, and derives and persists `residence.heraldry` deterministically from the paternal residence's arms, maternal origin arms, and a dedicated founding seed (without mutating `state.rngState`). New opened head couples participate in the same per-residence birth logic as the original household.

Whenever an opened etxe lacks an active resident father and childbearing-age mother (`MOTHER_MIN_BIRTH_AGE`–`MOTHER_MAX_BIRTH_AGE`, currently `18–42`) — whether due to either or both heads dying or aging past childbearing age — `isEtxeInheritable` / `getEtxeParentCoupleStatus` marks the etxe ready for succession (`inheritEtxeWithMarriage`), retaining any surviving former heads as resident elders and preserving the etxe's ancestral `heraldry`.

### Controlled family and etxeak

MVP-0 has one controlled lineage/family that may occupy **multiple physical etxeak** over time.

This means:

- there is one family-level simulation context;
- there may be several household/residence groups belonging to that family;
- people can be moved between residences;
- each residence can have its own local assets and work;
- founding a new etxe does not create a competing AI faction.

For MVP-0, avoid introducing a generalized diplomacy/other-household framework unless required by later architecture boundaries.

### Simplified seasonal resolution

The current engine implements this resolution in `src/simulation.js`. Each turn resolves:

1. season opens;
2. persistent occupations generate suggested work assignments;
3. player may override assignments and choose construction/development;
4. production and project progress resolve, including spring livestock reproduction where eligible;
5. consumption/storage resolve;
6. at Winter year-end, livestock ages and then human aging/births/deaths resolve;
7. movement between the family's etxeak resolves;
8. season summary is shown.

No relationship, diplomacy, dynamic marriage negotiation, dynamic inter-family market, feud, or reputation phase exists in MVP-0. Fixed static commerce and the constrained wife-sourcing action used to open new etxeak are immediate player actions outside seasonal resolution.

### Map implementation

The first map shell uses **Leaflet** as a UI-only rendering layer. Simulation state must not depend on Leaflet objects.

The initial MVP-0 geographic viewport is approximately:

- south: **42.88° N**
- north: **43.48° N**
- west: **2.42° W**
- east: **1.65° W**

This is an intentionally simple bounding box matching the selected regional scope rather than a historical or administrative border. Simulation entities should store ordinary latitude/longitude coordinates so the rendering technology can be replaced later without changing domain state.

The initial UI offers:

- OpenTopoMap as the default terrain-oriented basemap;
- OpenStreetMap as an alternate layer;
- constrained panning around the selected region;
- responsive full-screen rendering for mobile and desktop.

External map tiles are presentation data only. Historical places, buildings, productive assets, family locations, paths, and other gameplay-relevant geography must live in repository-owned campaign data rather than being inferred from tile labels.

### MVP-0 interfaces

The first playable version needs only:

- **Start-family selection** — choose one predefined family/scenario.
- **Map view** — real geography, family etxeak, buildable/productive locations, and assets.
- **Family view** — named people, ages, genealogy, residence, occupation, and work status.
- **Etxe view** — residents, stores, buildings/assets, and current projects.
- **Season planning** — suggested labour plus player overrides.
- **Build/develop controls** — compact mosaic grid with icon, title, and emoji resource costs (`🌾`, `🪵`, `🪨`, `🐑`) plus direct `Road` and mobile-friendly `Chain: ON/OFF` placement controls, while keeping deposit/port map overlays non-interactive during placement.
- **Map-First HUD, Learnability & Shortcuts (`src/ui.js`, `src/minimap.js`, `src/help-content.js`, `src/help-ui.js`, `src/shortcuts.js`)** — top flow HUD stack keeping the interactive map dominant on both desktop (`1440×900`) and phone portrait (`390×844`), separating urgent action alerts (invasions, hunger risk, inheritance, heir outlook, proposals) from calm bottom routine season feedback, surfacing Era 0–4 progression milestones before Era 4 unlocks, rendering partner family heraldic shields on commerce/marriage/proposal panels & markers alongside panel-offset camera focus and pure-SVG HUD + contextual minimaps (`renderMinimapSvg`, highlighting inheritance targets and `1.5 km` buildable new-etxe zones), and providing contextual `ⓘ` popovers (`whatItDoes`, `whyItMatters`, `nextStep`), a searchable In-Game Guide, and QWERTY/QWERTZ-safe remappable shortcuts (`etxeak-shortcuts-v1`).
- **Audio Engine (`src/audio.js`, `audio/`)** — UI-layer Web Audio soundscape strictly decoupled from simulation determinism: user-gesture unlocked, with **Urumea Dawn** (`a`) as default track, toggleable **Kosta eta Sua** (`b`) or silence (`off`), seasonal + valley/coast ambience crossfading, restrained building-click and worked-asset acoustic foley (`playBuildingClick`, `playWorkedBuildings`, `extractWorkedBuildingKinds`), `classifySeasonSummaryCues` / `resolvePlaceType` pure helpers, `2200 ms` per-category anti-stacking cue cooldowns, `visibilitychange` / `pagehide` background suspension, and `etxeak-audio-prefs-v1` persistence.
- **Move people** — reassign eligible family members to another family etxe.
- **Season summary** — outputs, consumption, population changes, project progress, and notable livestock lifecycle events.
- **Commerce mode** — reveal static external families, inspect distance/production, and execute value-based trades.
- **Open-etxe flow** — choose an eligible male founder, reuse the external-family zoom to choose a wife family, inspect discounted marriage value, pay, and establish the founding couple.

### MVP-0 success criterion

MVP-0 proves this chain:

**family → people → occupations → seasonal work → resources → construction → new etxe → redistribution of people**

If that loop is understandable and enjoyable with no other families present, the simulation is ready for the fuller Urumea MVP.

## Post-MVP-0 architecture

Later versions can activate the already-planned broader systems:

- multiple independent households;
- marriage between families;
- kinship networks;
- inheritance and succession;
- migration outside the controlled family;
- relationships, favours, obligations, reputation, and conflict;
- markets and institutions;
- historical change.

These must layer on top of the MVP-0 simulation rather than replacing its household economy.
