# Roadmap

This document describes the intended development sequence for Etxeak. It is directional rather than a promise of dates or exact scope. Current implemented behavior remains authoritative in [FEATURES.md](FEATURES.md), while deferred ideas and alternatives live in [FUTURE.md](FUTURE.md).

## 1. MVP-0: One House

Complete and balance the playable household loop:

**family → people → occupations → seasonal work → production and consumption → construction → additional family etxeak → movement of family members**

The immediate goal is a coherent single-family simulation with deterministic tests, clear seasonal feedback, and explicit people, livestock, residences, productive assets, and projects.

## 2. Geographic land and construction layer

**In progress.** The campaign geography query (`src/geography.js` + `src/terrain-grid.js`) now evaluates 100% of the playable region against an offline real SRTM/Terrarium DEM elevation, slope, and TPI raster (~350 m grid) with Bay of Biscay water masking, historically sourced, date-enabled mining districts (such as Arditurri and Irugurutzeta), and predefined open-sea port sites (`PORT_SITES`). Etxe, field, pasture, forest, road, mine, and port placement use distinct suitability rules, share the normal work-radius constraint, and expose transparent green/red previews with reasons. Researched historical soil fertility, rivers/flooding, access rights, construction difficulty, and productivity modifiers remain to be added.

Replace provisional manually defined build zones with a deterministic campaign geography layer that can evaluate locations independently of the visual basemap.

This layer should progressively incorporate:

- elevation and slope;
- terrain and land-cover types;
- geology, mineral deposits, and quarryable stone;
- soils, fertility, and drainage;
- rivers, flood risk, coastline, routes, and settlement access;
- historical land use, ownership, customary rights, and other access restrictions.

Building and development rules should query these properties to decide what can be placed, how difficult construction is, and how productive the finished asset can be. Mines, quarries, fields, pastures, mills, ports, dwellings, roads, bridges, forests, and workshops should therefore have distinct geographic requirements rather than relying on one generic placement radius.

The UI should preview suitability with transparent map overlays and explain why a location is valid, invalid, expensive, or inefficient. Campaign geography and simulation rules remain authoritative; OpenStreetMap and OpenTopoMap tiles remain presentation only.

## 3. Fuller Urumea family world

**First pass started:** neighboring families now simulate deterministically alongside the player under the same resource, geography, and founding rules (`src/neighbors.js`). Remaining work includes kinship networks across families, migration, succession, inheritance, reciprocal labour, obligations, reputation, and a dynamic local economy.

## 4. Historical institutions and change

Add historically timed institutions, technologies, markets, obligations, conflicts, environmental pressures, and opportunities. These systems should change household choices rather than form a linear upgrade tree. Note: standalone MVP-0 baseline gold payouts from completed ports (`#64`) remain distinct from the broader Era 3 `hiriak` / gold economy (`#53`) and Era 4 ocean-expedition design (`#13`).

## 5. Additional regions and periods

Generalize campaign data and tools so the same simulation engine can support other Basque regions, historical periods, economic landscapes, and household structures without hard-coding Urumea-specific assumptions into the core.
