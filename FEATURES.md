# Features

This document defines the **current implementation target: MVP-0 — One House**.

Anything not listed here is outside the current implementation scope and belongs in [FUTURE.md](FUTURE.md).

## MVP-0 premise

The game uses the Urumea-region map, but only **one family is simulated**.

At game start, the player chooses one of several predefined families. Each option has different people, location, buildings/assets, occupations, and starting resources.

Only the chosen family is directly controlled by the player during play. The other starting scenarios evolve as **deterministic simulated neighboring households** alongside the player (using the same seasonal rules, geography, resource costs, and `#5` founding rules without hidden resources or rubber-banding) and serve as live commerce and marriage partners.

## Implementation status

Implemented on the current MVP-0 branch:

- pure calendar era progression (`src/eras.js`, `#12`): **Era 0 (`1100+` Rural Etxeak)** → **Era 1 (`1140+` Iron & Tools)** → **Era 2 (`1200+` Herriak & Ports)** → **Era 3 (`1260+` Hiriak & Gold)** → **Era 4 (`1350+` Ocean & Renown)**, unlocking occupations and systems cleanly by historical date without a research-point tech tree;
- Era 1 iron & pooled tool economy (`src/tools.js`, `#15`): separates `Iron` extraction (`ironMine` at iron-bearing mineral deposits) from ordinary stone quarries, unlocks `Burdinola` smithies (`Smith` crafts `1 iron + 1 wood → 1 tool`), and maintains a pooled tool stock auto-equipping eligible gathering workers (`Farmer`, `Herder`, `Forestry`, `Miner`, `Fisher`) for `+1` output per worked action (including livestock work) with gradual `10`-season wear;
- expanded MVP-1 occupation roster (`#75`, selectively adapted from Fantasy Worlds): adds `Fisher` (Era 0+, coastal/river fisheries producing `+3 food` Spring–Autumn and `+1 food` Winter without seed grain), `Smith` (Era 1+), `Merchant` (Era 2+), `Clerk` (Era 3+), `Churchman` (Era 3+), and `Soldier` (Era 3+), explicitly skipping `Hunter`;
- eight data-driven starting-family scenarios (`src/scenarios.js`), preserving the four original inland MVP-0 families alongside four MVP-1 regional starts (`Getaria · Coast`, `Zerain · Goierri`, `Hondarribia · Estuary`, and `Amezketa · Aralar`), each with a distinct founding coat of arms and reviewed design mockups (`docs/mockups/`);
- procedural Basque solar etxe heraldry (`src/heraldry.js`, `src/heraldry-svg.js`, documented in [docs/HERALDRY.md](docs/HERALDRY.md) and [docs/mockups/basque-solar-heraldry.html](docs/mockups/basque-solar-heraldry.html)): grounded in documented *casa solar* blazons (metal-ground fields, *Tree + Beast*, boar, cauldron, tower, *panelas*, scallops, stars, *partido*, 1-level *quarterly*, and Basque saltire/chain/*panela*/*venera* bordures), opening a new etxe deterministically combines parent motifs with cadency bordures, upgrades legacy V1 saves transparently, keeps ancestral arms intact on succession, and displays shields on scenario cards, map markers, Household tabs/rosters, and Chronicles;
- interactive topographic/OSM map with scenario, etxe, asset, project, and clickable named individual person markers;
- persistent individual people, parent/spouse links, working-age restrictions, and ordered inherited surname lists (`person.surnames`, up to 8 alternating paternal/maternal surnames for sons and daughters alike, keeping compact views readable while exposing full surnames in person details and Chronicles);
- a simple graphical family-tree view separating ancestry/kinship from current household membership, per-etxe household browsing (selecting any founding or newly built etxe by name displays its current living residents without forcing camera movement), plus a **Chronicle & Life Timeline** dialog grouping living and deceased people by individual **etxe** (with a fallback group for unknown etxe records), showing death year and age at death (`Died YYYY, age N`), opening scrolled to the latest date while preserving scroll position on updates, and displaying occupation spells and life events together on an interactive timeline SVG graph with per-person and category filters;
- **Food-Safe Hybrid `"Auto"` occupation** (`#11`, `#115`, default for working-age youths and incoming spouses): protects food safety (`stores.food < max(8, 2×pop)`) and active Spring sowing / Autumn harvest field windows first, fills reachable `Builder` construction projects next, and balances remaining open sites by `(demand - occupied) / demand` (breaking exact ties by `Builder > Miner > Forestry > Herder > Farmer`). Occupation demand groups stone quarries (`mine`) and iron mines (`ironMine`) under the single player-facing `Miner` role without double-counting workers (external overlapping miners match at most one reachable site via bipartite matching), and `planMineAssignments` allocates miners deterministically by inventory need (preferring iron when iron minus active smithy demand is lower than stone, and stone when stone is scarcer) independent of asset insertion order—used identically for both preview and seasonal production, while preserving manual locks (`Unassigned` or explicit roles) and surfacing a compact 1-line reason badge (`Auto → Farmer · Spring sowing` vs `Locked · Smith`) on each person card;
- automatic occupation-to-asset labour allocation and per-site **Pause work / Resume work** (`#116`): owned production buildings (`field`, `forest`, `pasture`, `mine`, `ironMine`, `fishery`, `smithy`) and active construction projects can be paused individually without demolishing, canceling, or refunding them. Paused sites are excluded from Auto demand, `planMineAssignments`, seasonal production, and Builder progress (while normal seasonal crop timing still progresses without harvesting/sowing), and manual workers skip paused sites to use other reachable active sites instead. Map markers display a muted dashed `⏸` **Work paused** state, person cards explain when all reachable local sites for a manual role are paused, and `paused` status persists across save/reload (legacy saves default to active);
- seasonal field cycle: spring sowing, summer tending, autumn harvest (autumn harvests always set aside seed grain first for next spring's fields before adding remaining food to stores);
- pasture, forestry, and mining production;
- family food consumption, emergency animal auto-slaughter during hunger (protecting breeding pairs when surplus stock exists, falling back to remaining slaughterable stock before letting people starve, and skipping 0-yield newborns), food-shortage consequences, and autumn animal slaughter;
- explicit sheep records with age and sex, spring reproduction, yearly aging, age classes, and age-dependent slaughter yields;
- deterministic annual aging, simple births, and deaths;
- resource HUD, seasonal summaries, and a continuously rotating 360° seasonal half-disc dial behind a fixed semicircular viewing window with readable season/year label;
- construction projects for new etxeak, roads (`14 wood`, using explicit two-step start-and-endpoint placement from an existing etxe, road endpoint, road interior/junction, or planned road endpoint—rejecting unconnected free-ground starts and allowing Reselect start / Cancel without spending wood, plus `Shift` chaining—so Builders construct each stage in order and expand where you can build without extending productive worker reach), alluvial fields, meadow/upland pastures (requiring at least 2 animals), woodlands in forested zones, rocky-terrain mines across 8 named districts, and predefined open-sea ports (each completed owned port yields **1 gold per in-game year** at Winter annual rollover in addition to waiving port-to-port trade transport food);
- removing player-owned built roads or demolishing player-owned buildings/active projects (`src/demolition.js`), with map target highlighting, consequence previews, strict ownership checks, explicit blocking of occupied or last-remaining etxeak, and clean updates to road connectivity, worker auto-assignments, port trade waivers, and chained project references;
- a deterministic full-map campaign geography layer (`src/terrain-grid.js` + `src/geography.js`) backed by an offline real SRTM/Terrarium DEM elevation, slope, and topographic-position raster covering 100% of `42.88–43.48° N, 2.42–1.65° W`, with real Bay of Biscay water masking, differentiated terrain and soil classes (`alluvial` vs `meadow` vs `woodland` vs `rocky` vs `water`), and historically grounded mineral-deposit data for every map coordinate;
- Builder labour progressing projects over multiple seasons, with automatic return to the worker's previous occupation when no projects remain;
- moving people between completed etxeak;
- value-based commerce with the unchosen family locations, including production-limited exports, distance food costs (waived when connecting starting etxeak by road, between completed ports, or when trading other resources to buy food), and trade-year relationship tracking;
- opening completed etxeak through a unified founding marriage flow: pick an eligible founding man and compare partner brides in the side panel or via synchronized ringed markers on the map, pay the discounted marriage value via an interactive resource card grid, and establish the couple as the etxe heads;
- muted read-only map display and deterministic seasonal growth/decisions (`src/neighbors.js`) for neighboring families, reflected in Commerce and marriage contacts, continuing past their first additional etxe across generations by using legal `tradeWithFamily` swaps from safe material surpluses, building missing local fields/woodlands/etxeak when sites and food buffers allow, and obeying real inheritance, `#74` space relocation, founder, and supply constraints;
- portable versioned JSON save export and local validated loading (`src/save.js`), plus automatic same-browser active-game persistence (`src/autosave.js`, compact single-pass serialization cutting autosave size ~48% with immediate reload durability) that restores paused on reload, offers **Exit to menu** / **Resume** without deleting progress, and warns before starting a **New game**, keeping portable JSON export/import independent;
- **Map-First UX, Contextual Help, Searchable Guide & Shortcuts (`#114`):** unified top HUD flow stack with founding coat of arms, clickable Era badge opening the **Era 0–4 Roadmap & 5-Step Americas Path**, neutral parchment resource ribbon (`src/ui.js`), strictly separated urgent alert rail (collapsible mobile summary tray for `2+` alerts), calm bottom routine feedback pill, responsive right-hand desktop drawer / mobile bottom-sheet inspector, quick-access `Road` and `Chain: ON/OFF` placement controls, contextual `ⓘ` help (`550 ms` desktop hover delay, non-destructive touch tap, `Enter`/`Space` keyboard activation) backed by a categorized searchable **In-Game Guide** (`src/help-content.js`, `src/help-ui.js`), and cross-layout remappable keyboard shortcuts (`src/shortcuts.js`, persisted in `etxeak-shortcuts-v1`) verified for QWERTY and German QWERTZ (`.` single-step season advance with `event.repeat` blocked, `?`/`F1` help sheet, typing-input guard, and arrow/zoom navigation when the map is focused);
- **Basque Soundscape & Persistent Audio Controls (`#113`):** autoplay-safe Web Audio engine (`src/audio.js`) shipping two original procedural Basque-inspired acoustic tracks in `audio/` — **Urumea Dawn** (`sample-a-urumea-dawn.wav`, default) and toggleable **Kosta eta Sua** (`sample-b-kosta-sua.wav`, Variant B) plus **Music Off** — paired with softly crossfaded seasonal and coastal/valley ambience, subtle building-click & worked-building acoustic foley (`etxe`/`herri`/`hiri` knock, scythe grain, *zintzarri* sheep bell, woodland timber, ore pick, *burdinola* anvil, port/fishery water, carpenter mallet, capped to `<=2` debounced voices and suppressed behind priority alerts), coalesced non-stacking gameplay cues (`2200 ms` category cooldown so fast-forward never stacks voices and season turns never restart music), optional UI clicks (default OFF), background/foreground pause/resume without replaying stale cues, and persistent `localStorage` preferences (`etxeak-audio-prefs-v1`);
- **100-Year Village Simulator, Causal Diagnostics, Replay Viewer & 3 Clerk Scenarios (`#130`):** fast deterministic Era 3 simulator (`src/century-sim.js`, `scripts/run-century-sim.mjs`) running real `advanceSeason` + Clerk rules across hundreds of seeded villages comparing `Hands-Off`, `Balanced Steward`, `Conservative Granary`, `Iron Fever`, and `Land & Hearths Rush`; causal tracing for why households disappear/stall (`sole_heir_spent_on_expansion`, `reserve_floor_blocked_marriage`, `housing_capacity_full`, `food_shortage_collapse`, `clerk_disabled_or_absent`, `no_eligible_male_heir`) and why iron mines sit idle (`mine_paused`, `food_guard_preemption`, `construction_preemption`, `stone_need_outbid_iron`, `clerk_priority_redirected`, `no_miner_in_reach`, `no_iron_mine_built`); interactive in-app `#century-overlay` Replay Viewer, chunked Strategy Cohort runner, and Scenario launcher (`src/century-viewer.js`); plus 3 playable Era 3 scenarios (`src/century-scenarios.js`) surfaced on the Setup screen alongside the 8 Era 0 starting families, explicitly including a short-term winner that backfires later;
- deterministic simulation tests run by Netlify before deploy.

Still designed but not yet implemented in MVP-0:

- explicit per-person seasonal task assignment separate from occupation;
- local per-etxe stores rather than the current pooled family stores;
- additional building/asset types such as forges and workshops;
- deeper health, disease, and nutrition-state simulation beyond the current shortage-pressure model.

## Core loop

**Choose family → plan season → work/produce → consume → build/develop → move people → advance season**

One turn equals one season. Four seasons form a year.

The optional season timer can advance automatically. Automatic passage must show the **same complete season summary and notifications** as pressing the **Next season** right-arrow button beside the date display; the timer pauses while the summary is open and resumes after the player continues.

By default, the UI automatically advances one season every **7 seconds**. The player can change the delay from **1–300 seconds**, pause/resume automatic progression, click the primary **Next Year** (`»` / `N`) button beside the season/year chip to advance four ordinary seasons in order (stopping early only for mandatory interruptions such as victory or a newly announced invasion, and displaying at most one quiet auto-dismissing summary toast without duplicating Chronicle events), or use the secondary **+1 Season** (`.`) button inside the time menu for a single step. Both buttons guard against held keys, double clicks, and rapid taps. The wall-clock timer is only UI orchestration: every transition still calls the same deterministic seasonal simulation step.

## Seasonal economy

Different activities matter in different seasons, including:

- sowing/planting;
- tending livestock and grazing;
- harvest;
- animal reproduction, aging, and slaughter;
- woodland work;
- construction and repairs;
- winter consumption/maintenance.

Assets only produce when they have the necessary workers, inputs, and seasonal conditions.

## Livestock lifecycle

Livestock is no longer only an undifferentiated resource count. The current prototype models the household's sheep as explicit animal records while keeping the aggregate **Animals** number available to the existing HUD, commerce, and household-value systems.

Each living sheep has:

- a stable animal ID;
- sex;
- age in whole years;
- one derived life stage: **newborn**, **juvenile**, **adult**, or **old**.

Current prototype thresholds are:

- newborn: under 1 year;
- juvenile: at least 1 and under 2 years;
- adult: at least 2 and under 8 years;
- old: 8 years or older.

These thresholds are provisional gameplay values rather than a final historical/livestock model.

### Reproduction

- Reproduction is resolved in **Spring**.
- At least one pasture must actually receive Herder labour that spring.
- The flock must contain at least one breeding-age adult female and one breeding-age adult male.
- Each worked pasture can produce at most one lamb that spring, capped by the number of breeding-age females.
- New lambs begin at age 0 and receive a deterministic seeded sex assignment through the normal simulation RNG.
- A pasture no longer creates livestock through an unconditional abstract `+1`; new livestock arises through this breeding state.

### Aging

- All living sheep age by one year at the end of Winter.
- The simulation records notable transitions into breeding-age adulthood and old age in the season results/history.
- Age is therefore persistent across years and directly affects breeding eligibility and slaughter value.

### Slaughter and emergency hunger sacrifice

- Ordinary slaughter remains an explicit **Autumn** action.
- If household food falls short during seasonal consumption (`resolveConsumption`), the household automatically sacrifices slaughterable sheep (`slaughterOneForEmergency`) one by one until food needs are covered or no slaughterable sheep remain, preventing avoidable hunger.
- Both ordinary and emergency slaughter select an older slaughterable animal first (`old` → `adult` → `juvenile`) rather than deleting an anonymous livestock point, and skip 0-yield newborn sheep (`age < 1`).
- Ordinary slaughter protects an existing adult breeding pair; emergency hunger slaughter protects the breeding pair while surplus slaughterable stock exists, then falls back to the remaining adult pair rather than letting people starve.
- Prototype food yields are age-sensitive: juvenile = **3 food**, adult = **5 food**, old = **4 food**.
- These yields are provisional balance values and need historical calibration.

### Commerce and household payments

Because livestock is now explicit, giving livestock in commerce or as an etxe-founding marriage payment removes actual animal records. Receiving livestock through commerce creates explicit animals. The aggregate livestock total must always stay synchronized with the number of living animal records.

## Family and people

- Every family member is a persistent individual.
- People have names, sex, age, parent/child relationships, residence, occupation, and work capacity.
- Children age naturally and gain work capacity gradually.
- Population changes organically through births and deaths.
- A genealogy view represents the selected family.

MVP-0 does **not** require external spouses or marriage with other families.

## Starting families

Provide several selectable starting scenarios.

Each scenario defines:

- family name;
- starting people and ages;
- starting map location;
- initial etxe/dwelling;
- starting fields, animals, woodland/resource access, workshops, or other assets;
- starting stores;
- initial occupations.

The scenarios should encourage different economic openings without requiring different game rules.

## Etxeak and residences

- The family begins with at least one physical etxe/dwelling.
- The family may build additional etxeak.
- Family members can be moved between the family's etxeak.
- Each etxe has local residents, assets, stores/projects as appropriate.
- Building a new etxe does not create a new AI family.

## Etxe capacity and work radius

- Each etxe has a finite population capacity. MVP-0 currently uses **8 residents per etxe** as a provisional gameplay value.
- The map shows **current residents / maximum capacity** directly on each etxe marker.
- The etxe panel shows the same occupancy, available space, and work radius.
- A full etxe cannot accept additional residents and does not generate new births until space becomes available.
- A newly constructed etxe begins **unopened**. It cannot accept ordinary residence moves until a founding couple has opened it.
- Productive assets and construction projects can only be worked by eligible people whose current etxe is within **1.5 km** of that location.
- Each etxe's 1.5 km working radius is drawn on the map as a subtle dashed circle.
- New etxe construction must begin within the working radius of an existing etxe, allowing geographic expansion to proceed outward rather than teleporting construction labour across the map.
- The 8-person capacity and 1.5 km radius are MVP-0 balance values, not final historical claims.

## Opening a new etxe

A completed etxe is only a building until a household is established there.

1. Select the unopened etxe.
2. Choose a living **working-age unmarried man** from the player's family who is not already head of another etxe (`validateEtxeFounder`). Female family members and existing heads cannot found a new etxe.
3. The map uses the same regional zoom-out as Commerce mode to show the other static family locations.
4. Select the family the eligible wife (`sex: "F"`) will come from (`isEligibleFoundingSpouse`).
5. Pay the marriage value and open the etxe. The man moves there, the woman joins the player's genealogy, and both become heads of the etxe. Both UI selection and domain rules enforce this restriction without altering existing etxe headship or succession.

Marriage payment:

- base required value: **10**;
- subtract **1** for each distinct calendar year in which the player previously completed at least one trade with the selected family;
- minimum required value: **3**;
- food value = **1**;
- wood value = **2**;
- stone value = **3**;
- livestock value = **3**;
- payment is made with one chosen resource type in MVP-0;
- because resources are indivisible, payment rounds upward to the next whole resource when an exact value is impossible.

Etxe heads are tied to the etxe they head and cannot simply be moved to another residence through the ordinary move control. Opened head couples can produce children under the current simplified annual demography rules.

### Etxe inheritance

Whenever an opened etxe lacks an active father and childbearing-age mother (`18–42`) residing there (`isEtxeInheritable` — because the father dies, the mother dies, both die, or the mother ages past childbearing years), the enlarged etxe map marker (`38px` vs `30px` asset markers at full zoom `13+`, scaling down smoothly together on zoom-out while preserving that ratio, with resident congregation radius scaled cleanly around it) renders high-contrast per-etxe missing-head `⚠` badges. Separately, when no eligible unmarried working-age male heir is available anywhere in the family (`getFamilyHeirWarningState`), a single family-wide clickable banner appears directly underneath the resource bar reporting when the first two maturing boys come of age and the total count coming (or `0 coming` when none exist), and clicking it opens a dedicated list showing each upcoming boy's name, current age, years until coming of age, and the etxe they live in:

1. Select **Arrange inheritance** from the etxe or Family panel.
2. Choose an eligible unmarried working-age man from the family (`getEligibleEtxeHeirs`, prioritizing sons of the etxe's previous heads first, then other residents).
3. Pick an eligible wife family on the map or panel and pay the marriage value.
4. **Space relocation on succession (`planSuccessionRelocations`):** When an otherwise valid inheritance would exceed the inheriting etxe's capacity by `1–2` places, the flow previews who would move, where (another opened etxe with real free capacity), and the work impact before confirming, relocating up to two non-participating working-age residents (youngest unemployed first, falling back visibly to youngest employed working-age residents if needed, while excluding children and blocking cleanly when no eligible adults or destination slots exist) and committing moves, succession, Chronicles entries, and worker re-sync atomically.
5. The etxe preserves its ancestral name, archives the previous head couple (`pastHeadCouples`), increments its `generation`, keeps any surviving former heads as resident elders, and establishes the heir couple as the new heads able to raise the next generation. Neighboring families follow the same inheritance rule automatically.
- **One-year unemployment relocation from at-risk etxeak (`resolveAtRiskUnemploymentRelocations`):** When an opened etxe is at risk (missing active heads, missing eligible successor, or food-shortage risk), non-head working-age residents who remain continuously idle with no reachable work slot for **1 full year (4 consecutive seasons)** automatically relocate within the **same family** to another opened etxe that has both a free residential place and an open eligible job slot (assigning housing + work together without overbooking, keeping children/heads stationary, resetting the timer on employment, and recording a short Chronicles move entry — distinct from future hiri migration).
- **Editable household proposals (`src/proposals.js`):** A Family panel toggle (default **On**, toggleable **Off**) evaluates provisional succession outlooks across every etxe aligned with `#62` (`ready`, `maturing` with years until working age, or `none`) and surfaces actionable non-blocking HUD notifications and an editable Proposals panel when inheritance is needed, succession outlook worsens, an unopened etxe awaits founding, or an eligible founder can build/found a new etxe (launching site placement cleanly rather than auto-placing, always requiring manual confirmation before execution). Proposals default payment to **animals (`livestock`)** while showing insufficient livestock explicitly, preview `#74` relocations on full-house inheritances, suppress duplicate notices on decline, persist through save/load, and revalidate eligibility and affordability right at player confirmation.

## Occupations and work

- Eligible people have persistent occupations (`Auto`, `Farmer`, `Herder`, `Forestry`, `Miner`, `Builder`, `Unassigned`).
- When a person reaches working age (or joins through founding/inheritance marriage), they enter **`Auto`** occupation. Anyone set to `Auto` dynamically fills whichever role has the most openings relative to total local work locations in their etxe's `1.5 km` surroundings (`ETXE_WORK_RADIUS_KM`), regardless of household resource stores:
  - each nearby productive asset (`field` → `Farmer`, `pasture` → `Herder`, `forest` → `Forestry`, `mine` → `Miner`) counts as `1` local slot, and each unblocked reachable active construction project contributes `Builder` slots equal to its remaining work (`workRequired - progress`);
  - competing workers within range of those local sites reduce remaining free slots;
  - `Auto` selects the role maximizing `(demand - occupied) / demand` (i.e. lowest crowding ratio `occupied / demand`, computed with exact cross-multiplication), breaking exact ratio ties by the priority list **`Builder` → `Miner` → `Forestry` → `Herder` → `Farmer`**;
  - when all local sites and active projects are already staffed (`free === 0`), `Auto` workers wait cleanly without displacing dedicated workers, while an explicitly **`Unassigned`** worker stays idle until assigned;
  - `Auto` workers automatically join construction projects when `Builder` openings top relative demand and shift into newly built sites on subsequent seasons.
- The player can override assignments at any time (`Auto`, any explicit role, or `Unassigned`).
- Occupation is distinct from the task performed this season.
- Children below the configured work age are not full workers.
- When a player changes a worker from a normal occupation (including `Auto`) to **Builder**, the previous non-Builder occupation is remembered. Once no active construction projects remain, that Builder automatically returns to that remembered occupation (or a sensible nearby non-construction fallback if none is known).

Initial occupations may include:

- farmer;
- herder;
- builder;
- forestry worker;
- miner;
- smith;
- other roles required by enabled starting assets.

## Productive assets

MVP-0 can support explicit assets such as:

- fields;
- livestock groups;
- pasture;
- woodland;
- mines;
- workshops/forges;
- other assets enabled by the scenario.

Each asset has a location, labour need, inputs, outputs, capacity, and seasonal rules.

## Resources and stores

The family produces and consumes real resources rather than generic income.

At minimum, the simulation should support enough resource flow to make seasonal survival and expansion meaningful:

- food;
- seed/planting reserves where required;
- livestock;
- gold (`🪙`, earned at annual rollover from completed ports at `1 gold/yr` per completed owned port and from completed road links to other families' original founding etxeak at `1 gold/yr` per qualifying foreign founding etxe);
- construction materials;
- outputs required by enabled productive assets.

If seasonal food is insufficient, the household first sacrifices slaughterable sheep (`old` → `adult` → `juvenile`) to cover the deficit. If food is still insufficient afterward, the missing amount is recorded as a **food-shortage season** for that calendar year. Each shortage season raises age-sensitive annual mortality risk and reduces the prototype annual birth chance by 8 percentage points from 32%; four shortage seasons reduce it to zero (normal non-zero seasonal food balance never penalizes births). The yearly shortage counter resets after winter demography resolves.

## Commerce

- The Commerce action temporarily shows the unchosen starting-family locations on the map and automatically zooms out to include them.
- Those families evolve deterministically alongside the player under the same resource, geography, and construction rules, and their live assets (including any newly built fields, mines, or ports) determine what they can sell and whether sea trade is free.
- Each contact can sell only resources implied by its productive assets:
  - fields → food;
  - pasture → livestock and food;
  - forest → wood;
  - mine → stone;
  - port (or positive gold reserve) → gold.
- Resource values are **food = 1, wood = 2, stone = 3, livestock = 3, gold = 10**.
- Pasture-producing families can sell livestock as well as food.
- Barter uses **equal intrinsic value**: the total value of what the player receives is the target value to pay.
- The player chooses one valued resource type to pay with; payment is `ceil(target value / payment-resource value)`, so indivisible units always round against the player.
- Rounding is performed once for the **whole requested quantity**, not once per received unit.
- The commerce panel has separate **Give** and **Receive** resource selectors plus an **8-square amount selector**. Pressing square N selects N trade units; squares 1 through N fill with the color associated with the resource being given.
- Selecting an amount only prepares the exchange. Nothing moves until the player presses **Trade**, and the quote shows the resulting total payment, received amount, and transport cost before confirmation.
- Every trade also consumes **1 food per started 50 km** between that family and the player's nearest etxe — except when **both families have a completed open-sea port**, in which case transport food cost drops to **0** while barter exchange prices and quantities remain unchanged. This transport food is a separate sunk cost and never contributes to barter value.
- A successful trade records that family as traded-with for the current calendar year; multiple trades in the same year still count as one relationship year for marriage discounts.
- Distance uses the same geographic coordinates as the map, but trade calculations are simulation/domain logic rather than Leaflet state.
- Static trade contacts have no finite stock for ordinary resources in MVP-0, while gold requests check the partner's live `stores.gold` reserve and both inventories settle `gold` on trade. Dynamic markets, bargaining, and autonomous trade belong to later systems.

## Construction and development

Projects consume labour, materials, and time.

Examples:

- clear/create farmland;
- build a new dwelling/etxe;
- expand a dwelling;
- establish a mine;
- build a workshop/forge;
- improve enabled productive assets.

Projects progress over seasons or years. They never complete instantly when purchased.

All three current construction types query the campaign geography layer before resources are spent:

- etxeak require stable, drained ground with a manageable slope and cannot occupy an exposed deposit;
- fields require drained, gently sloped valley land;
- mines require rocky terrain within a historically documented mining district enabled for the campaign year;
- ports can only be built starting in **Era 2 (`1200+`)** at predefined named open-sea port sites (`PORT_SITES` such as San Sebastián and Getaria), costing **12 wood and 8 stone** with **6 Builder work**; unlisted coastal, river, or inland sites and pre-1200 years are rejected;
- **Era 2 Herri villages (`1200+`, `src/settlements.js`):** Building a **Herri** (`18 wood, 14 stone`, `8` work) establishes a `24`-person village hub whose **`3.0 km`** district ring unifies up to `4` households' `1.5 km` work reaches so residents can serve reachable sites across neighboring member etxeak without extra micro-management;
- **Deterministic settlement overlap & unified work plan (`#119` Slice 1):** Opened player houses, worksites, and projects inside overlapping `etxe` (`1.5 km`), `herri` (`3.0 km`), and `hiri` (`5.5 km`) areas are assigned to exactly one managing center (`nearest opened center → tier hiri > herri → foundedYear → id`), with an optional manual managing-center selector in the etxe inspector (including independent self-management, saved across reload and excluding independent neighbor families). Both the inspector's **Seasonal work plan** preview and `advanceSeason` execute the same pure `buildSettlementWorkPlan(state, centerId)` planner — preserving Food-Safe Hybrid Auto, manual locks, `#116` paused sites, and `#115` `ironMine` vs `mine` weighting with zero duplicate bookings and explicit per-slot reason codes;
- **Real urban/village households & Clerk automation (`#119` Slices 2–4):** `herri` and `hiri` settlements track real named `residence.households[]` records rather than headcount estimates — migrant arrivals form actual awaiting households, urban marriages (`establishUrbanHouseholdMarriage`) and successions (`inheritUrbanHouseholdWithMarriage`) reuse canonical `#5` payments while keeping married heads from double-booking, resident urban couples produce real persistent children with `parentIds` and `surnames[]`, and legacy saves migrate seamlessly without mutating `rngState`. Enabling **Clerk automation** inside a `herri`/`hiri` with an Era 3 (`1260+`) `Clerk` lets the Clerk autonomously execute routine local successions, open built etxeak, marry awaiting migrant households, and plan worthwhile local buildings/roads/rural etxeak (never duplicating an idle stone mine) using a reserve floor (`Balanced` 2× food + basics default, or `Conservative` 3×), optional sole-heir conservation, a deterministic cost-biased + diverse marriage selector, editable year-scoped temporary priorities (reverting silently on expiry), and monotonic `Production` vs separately labeled `Stockpile` goals — while leaving proposal-only mode intact when off/unstaffed and leaving independent neighbor families untouched;
- **Era 3 Hiri charter towns & Gold economy (`1260+`, `#53`):** Chartering a **Hiri** (`24 wood, 32 stone`, `12` work) creates an urban municipality supporting up to **`16` urban households** (`96` capacity), **`5.5 km` dispatch reach**, **Clerks**, **Merchants**, voluntary/surplus rural-to-urban migration, **Gold** annual taxes/dues (`1260+` rollover; Herriak, Hiriak, Clerks, Ports, Chartered Ports, Merchants, Road links minus upkeep), and toggleable **Town Policies** (`Port Charter` unlocking Chartered Ports + Era 4 shipyards, `Market Fair`, `Ironworks Ordinance` doubling Burdinola smithy craft rate inside reach);
- **Era 4 Ocean Seafaring, Renown & Americas Victory (`1350+`, `#13`, `src/maritime.js`):** Shipyards at **Chartered Ports** (`Hiri + Port Charter`) build three ship classes (**`Txalupa`**, **`Nao`**, **`Galeón`**) for oceanic expeditions: **Coastal Whaling** (`2` seasons), **Iceland Voyage** (`4` seasons), **Voyage to the Americas** (`6` seasons; 1st completion awards Dynasty Victory with an optional **Keep Playing** continuation unlocking **Terra Nova** and **Circumnavigation**);
- **Era 4 Renown Gifts & Historical Monuments (`1350+`, `#71`, `src/renown.js`):** Diplomatic gifts (`💰6` per gift) award diminishing Renown (`+4 / +2 / +1` per partner/yr) capped at **3/yr** globally with net-outflow anti-ping-pong protection (zero favor ledgers); **5 strictly historical 12th–16th c. Gipuzkoan monuments** (Castillo de la Mota, San Salvador Getaria, Santa María Tolosa, Santuario de Guadalupe, Casa-Torre de Loiola — excluding modern 1950 statues) award completion bursts plus Churchman-staffed annual Renown;
- **Era 3–4 Outside Invasions & Nonlinear Battles (`1260+`, `#17`, `src/invasions.js`):** Periodic frontier raids announce visible attacker headcounts with a **3-season warning lead time**; players muster temporary **Militia** (`Soldier`s) and request optional **Neighbor Defense Aid** from traded families, resolving clashes along a nonlinear Lanchester squared curve (`1:1` heavy mutual casualties vs `2:1` invaders wiped at light defender losses) with persistent-person casualties recorded in Chronicles;
- all standard projects must remain within reachable etxe or unified Herri work radius;
- placement shows a translucent green/red suitability grid, and hovering a cell reports its terrain, prototype elevation, slope, and rejection reason;
- holding `Shift` while clicking during build placement starts the project and keeps the current build placement active so multiple projects of the same type can be queued consecutively without re-opening the Build panel (when building roads, planned unbuilt road endpoints also immediately expand the road-placement area so multi-stage routes can be queued straight across the map and built stage-by-stage automatically by Builders; pressing `Escape` or `Cancel` exits placement mode);
- active mineral deposits (`Arditurri`, `Irugurutzeta`) are rendered directly on a toggleable **Mineral deposits** map layer during normal play as well as during mine placement, labeled with eligibility status (`Eligible` vs `Out of range`) and plain reasons (e.g. `no etxe within 1.5 km`), using the same reach evaluation as `Establish mine` without changing mine costs or rules; during any build placement mode, mining-deposit and port-site overlays become non-interactive (`pointer-events: none`) so clicks cannot accidentally open info popups instead of placing a project.
- **Collectible resource finds:** Deterministic countryside finds (`28` total across the campaign, `7` per type: `🐟 Fish shoal` -> +12 food, `🌲 Fallen timber` -> +8 wood, `⛰️ Stone pocket` -> +6 stone, `🐎 Wild herd` -> +3 livestock) appear on a toggleable **Resource finds** map layer, weighted by terrain (with occasional believable exceptions) outside the starting etxe radius to reward geographic expansion; each find awards a finite one-time haul only when within **1.5 km** of an opened etxe, syncs explicit animals for herds, records a Chronicles entry, and persists cleanly through save/load.

The implemented mine project is a provisional MVP-0 development option:

- it costs **10 wood and 10 stone** when started;
- it requires **10 Builder work** over one or more seasons;
- it must be placed on an exposed mineral deposit and within the normal **1.5 km etxe work radius**;
- completion creates a normal mine asset, which produces **2 stone per season** when reached by an available Miner.
- no starting etxe is within immediate working distance of a documented mine; reaching Arditurri or Irugurutzeta requires geographic expansion through additional etxeak.

Altitude is visible geographic context but not an independent mine rule: the documented mining district is authoritative because suitable geology matters more than a universal elevation threshold. Arditurri is high-confidence evidence for medieval iron extraction; Irugurutzeta is marked medium-confidence because the wider Aiako Harria district is documented as medieval but the exact phase represented by the modern site is less securely dated. Site coordinates and source URLs live with the campaign data. The radius around each documented point, generated terrain/elevation/slope/drainage, costs, labour requirement, and output remain prototype gameplay abstractions rather than reconstructed historical GIS data.

## Map

The first map prototype is implemented as a full-screen interactive topographic map.

- The MVP-0 playable viewport is approximately **42.88–43.48° N, 2.42–1.65° W**, matching the selected Gipuzkoa / adjoining northern Navarre region.
- The default presentation uses a topographic basemap, with OpenStreetMap available as an alternate layer.
- The map supports pan and zoom while keeping the player near the playable region.
- Starting families will occupy different real locations inside this region.
- Assets and buildings exist at concrete map coordinates.
- Distance/location may affect where people can work and where new etxeak/assets can be established.
- No neighbouring family simulation is required.
- Starting scenarios are now defined and shown as selectable map locations before play.
- During play, the chosen family's etxe, assets, and projects render at full prominence while the other families remain visible on the map in a muted, desaturated read-only style for regional context (zero player control over other families).

## Direct seasonal feedback

When a season resolves, its results are shown directly in the main game UI rather than requiring a blocking summary modal:

- every resource type in the top bar has an emoji;
- resource changes appear as signed deltas such as **+9** or **-4** beside the current total;
- map locations use compact **color-coded pictograms** rather than emoji overlays; fields use a wheat pictogram and pastures use a sheep pictogram;
- a field that could not be sown in spring specifically because **no seed food was available** receives a visible **red warning ring** until the next spring sowing attempt; if no Farmer is available for field work, the field simply remains unworked and **no failure notification is shown**;
- every living family member is drawn directly on the map as a clickable marker (the classic `👤` badge for adults attached right to worked sites or hovering in an 8-chamber revolver circle around their etxe when unoccupied, and a `👶` badge around their etxe for babies/children); hovering shows their name and status, and clicking any person opens their interactive occupation and residence card without changing camera zoom or center;
- the non-blocking season notification strip only shows **notable events and warnings**; routine production, consumption, sowing/tending/harvest, and construction-work progress are intentionally omitted because those outcomes are already represented by resource deltas and map activity markers.

Livestock births and age-stage transitions are notable lifecycle events and therefore remain visible in seasonal feedback/history.

The same feedback is used for manual and automatic season advancement.

## Explicit exclusions

MVP-0 excludes:

- diplomacy, favours, or reputation;
- feuds or warfare;
- Church/lordship/political systems;
- complex inheritance disputes;
- inter-family migration outside marriage;
- historical technology diffusion;
- large historical event chains.

These are future systems.

## MVP-0 success criterion

The MVP succeeds if playing a single family is already interesting because the player must balance:

**people + seasonal labour + resources + construction + geographic expansion**

and can naturally grow from one etxe into several family-controlled etxeak.

## UI principles

- The map is the primary surface; HUD elements should occupy as little screen area as practical.
- Family identity sits in the compact top-left badge, while the seasonal dial, date, and timer controls sit centered directly above the compact resource bar (keeping the top-right clear for map controls and side panels).
- Resources use a single compact interactive bar (`People` shows `living/capacity`, e.g. `7/8` or `13/16`), where clicking `Food`, `Wood`, `Stone`, `Animals`, or `Etxeak` opens a contextual breakdown of stores, related assets, connected etxeak, assigned workers, and status, and clicking `People` opens the per-etxe Family browser.
- Zoom and map-layer controls live together on the right edge.
- Map entities use small pictographic markers rather than unexplained letter codes.
- Family, Build, Commerce, Chronicle, and Save live in the compact bottom dock; manual **Next season** advancement sits as a discreet right-arrow button beside the top season and year display (revealing **Next season** on hover/focus) without leaving a dock gap. The Build panel uses a compact icon-and-title mosaic grid with emoji resource costs (`🌾`, `🪵`, `🪨`, `🐑`), and resource emojis are used consistently across scenario cards, commerce, marriage payment, and placement banners.
- Selecting an etxe or productive asset opens contextual detail rather than permanently occupying map space.
- Trading, marriage selection, and Household Proposals display each partner family's procedural heraldic shield on both map markers/popups and panel cards; arranging inheritance, opening an etxe, inspecting proposals, or selecting a trade partner focuses the camera cleanly on the target location with offset framing around the side panel, paired with both a collapsible click-to-pan HUD minimap and inline contextual minimaps showing inheritance targets and `1.5 km` buildable rings when creating a new etxe.
- The basemap is visually softened so terrain and gameplay markers remain more prominent than modern map detail.
