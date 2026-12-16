# Procedural Basque Solar Heraldry (`#70` · Option A V2)

Specification for Etxeak's historically grounded Basque *casa solar* heraldry engine.  
Interactive visual reference sheet: [docs/mockups/basque-solar-heraldry.html](mockups/basque-solar-heraldry.html)

---

## 1. Historical Sources & Design Principles

Grounded in the *Libro de Armería del Reino de Navarra* (1572, Archivo Real y General de Navarra; ed. Faustino Menéndez Pidal & Juan José Martinena Ruiz), Juan Carlos de Guerra (*Estudios de heráldica vasca*, 1910), Endika de Mogrobejo (*Blasones y linajes de Euskalerria*, 1991), and Hubert Lamant-Duhart (*Armorial du Pays Basque*, 1997):

- **House-bound *solar* continuity:** Just as Basque *armarriak* belonged to the physical *etxea* / *palacio cabo de armería*, `residence.heraldry` stays attached to the house across generations (`inheritEtxeWithMarriage`), while opening a new cadet *etxe* (`establishEtxeWithMarriage`) blends both parents' arms deterministically.
- **Metal-ground majority & Rule of Tincture:** Authentic Basque *casas solares* frequently place dark charges (`Vert` oaks, `Sable` wolves/boars/cauldrons, `Gules` pales/bends) on light metal fields (`Or`, `Argent`), alongside `Gules`, `Azure`, `Vert`, and `Sable` fields carrying metal charges.
- **No fantasy dragons or sliced-in-half animals:** Replaces winged wyverns (`dragon`), Anglo-French `chevron`/`label-3`, and counterchanged splits with Basque *Tree + Beast* compositions, wild boars, cauldrons, towers, *panelas*, scallops (*veneras*), stars (*izarrak*), waves, true two-side *partido*, and Basque cadency bordures.
- **Deterministic & save-stable (V1→V2 migration):** Derived once at founding from an isolated `FNV-1a` + `mulberry32` PRNG (`state.rngState` untouched). Existing V1 saves (`heater`, `chevron`, `dragon`, `label-3`, etc.) upgrade deterministically in-place via `upgradeLegacyHeraldry`.
- **Map state separation:** Ownership rings (`player` `#17261f` / `#f8f6ef` vs. muted `neighbor`), occupancy pills, and `needs-heir` warning halos/pips live outside the shield.

---

## 2. Option A V2 Schema (`src/heraldry.js`)

| Field | Allowed Values | Notes |
|---|---|---|
| `version` | `2` | V2 Basque solar schema |
| `shape` | `iberian`, `pointed`, `french` | *Escudo Español*, *Ojival Navarro*, *Francés / Iparralde* |
| `groundKind` | `metal`, `color` | Controls whether primary field background is a metal (`Or`/`Argent`) or color |
| `division` | `plain`, `pales`, `bends`, `chequy`, `waves`, `partido`, `quarterly` | Simple ordinaries or 1-level compound fusions |
| `color` | `gules` (`#9E2A2B`), `vert` (`#24593A`), `azure` (`#1F4A7C`), `sable` (`#222629`) | Dark color tincture |
| `metal` | `or` (`#E5B942`), `argent` (`#F4EFE3`) | Light metal tincture |
| `charge` | `oak`, `oak-wolf`, `oak-bear`, `wolf`, `boar`, `cauldron`, `tower`, `panelas5`, `scallops5`, `stars5`, `lion`, `ship`, `bridge` | 13 authentic Basque charges (`none` allowed when `division === "chequy"`) |
| `bordure` | `none`, `bordure-saltires`, `bordure-panelas`, `bordure-veneras`, `bordure-chains`, `bordure-plain` | Basque perimeter bordures (*8 Aspas de Baeza*, *panelas*, *veneras*, Navarrese chains) |
| `bordureColor` / `bordureItem` | Tincture IDs (or `null` when `bordure === "none"`) | Contrasting bordure ring & perimeter charges |
| `primaryMotif` | `{ groundKind, color, metal, pattern, charge }` | Canonical motif anchor used to collapse compound parents cleanly |
| `secondary` | `{ groundKind, color, metal, pattern, charge }` or `null` | Maternal/secondary motif when `division` is `quarterly` or `partido` |
| `foundingSeed` | Unsigned 32-bit integer | Deterministic seed recorded at founding |
| `provenance` | `{ mode, shape, groundKind, color, metal, division, charge, bordure }` + `dropped[]` | Human-readable trait lineage |

**Compact Map-LOD (`src/heraldry-svg.js`):**
- Thickens outer borders (`5.2` vs `3.6`), omits fine interior hairlines/tusks/ribs, and renders bordures as solid contrasting perimeter rings below 32 px so shields stay crisp inside 24–28 px map markers.

---

## 3. Founding House Baselines (1100 · All 8 Scenarios)

| Scenario ID | Founding House | Shape | Division / Ground | Primary / Secondary | Bordure | Historical Basis |
|---|---|---|---|---|---|---|
| `irizar-etxezarreta` | **Irizar Etxezarreta** | `iberian` | `quarterly` / `metal` | Q1/Q4 `argent` wolf `sable`; Q2/Q3 `or` 3 pales `gules` | `bordure-saltires` (`or`/`gules`) | *Irizar Gorrotxategi* (Gabiria, Guerra 1910) |
| `oiarbide-aranburu` | **Oiarbide Aranburu** | `iberian` | `plain` / `metal` (`argent`) | `oak-bear` (`vert`/`sable`) | `bordure-saltires` (`gules`/`or`) | *Aranburu* & *Oiarbide* (Zumarraga, Mogrobejo 1991) |
| `aldaz-goienetxe` | **Aldaz Goienetxe** | `pointed` | `partido` / `color` | L: `gules` `scallops5` `or`; R: `chequy` `argent`/`sable` | `none` | *Aldaz* (Larraun) + *Goienetxe* (*Baztan*) |
| `zubia-ormaetxea` | **Zubia Ormaetxea** | `iberian` | `partido` / `color` | L: `azure` `stars5` `or`; R: `argent` `bridge` (oak & bridge) | `bordure-saltires` (`gules`/`or`) | *Ormaetxea* (Zarautz) + *Zubia* (Araotz/Oñati) |
| `etxeberria-zarautz` | **Etxeberria Zarautz** | `iberian` | `partido` / `color` | L: `sable` `lion` `or`; R: `azure` `ship` `argent` | `none` | *Zarautz* solar + Getaria maritime coast |
| `aizpea-goierri` | **Aizpea Goierri** | `iberian` | `plain` / `metal` (`or`) | `boar` (`sable`) | `bordure-panelas` (`gules`/`argent`) | Goierri upland solar grammar |
| `bidasoa-jaizkibel` | **Bidasoa Jaizkibel** | `french` | `waves` / `color` (`gules`) | `tower` (`or`) over `Azure`/`Argent` waves | `none` | Hondarribia / Bidasoa estuary defense |
| `aralar-amezketa` | **Aralar Amezketa** | `pointed` | `plain` / `metal` (`or`) | `oak-wolf` (`vert`/`sable`) | `none` | *Amezketa* pastoral solar arms |

---

## 4. Inheritance, 1-Level Cap & V1→V2 Migration

1. **Parent Resolution & `primaryMotif`:** Both V2 and legacy V1 parent arms are accepted (V1 auto-upgraded via `upgradeLegacyHeraldry`). Compound parents (`quarterly` or `partido`) pass their `primaryMotif` rather than nesting sub-quarters.
2. **Mode Roll:**
   - Two simple (non-compound) parents with distinct color or charge: `25%` `quarterly`, `25%` `partido`, `25%` `split-a`, `25%` `split-b`.
   - When either parent is already `quarterly` or `partido`: collapses cleanly to `50%` `split-a`, `50%` `split-b`.
3. **Shape Roll:** `65%` paternal shape, `35%` maternal shape.
4. **Basque Bordure Cadency:**
   - Neither parent has a bordure: `40%` roll a new bordure from `BORDURE_POOL`, `60%` `none`.
   - At least one parent has a bordure: `55%` retain, `25%` drop to `none`, `20%` replace with a different bordure from `BORDURE_POOL`.
5. **Save Validation & Legacy Migration (`src/save.js` & `src/heraldry.js`):**
   - `parseAndValidateSave` accepts both V2 (`isValidHeraldry`) and valid V1 (`isLegacyV1Heraldry`) payloads, upgrading V1 arms deterministically in-place during `ensureHeraldryState` (`heater → pointed`, `square-base → iberian`, `dragon → boar`, `per-pale → partido`, `per-bend/chevron → bends`, `fess → plain`, `label-3/mullet → bordure-saltires`, `bordure → bordure-plain`, `bezants → bordure-panelas`, `crescent → bordure-veneras`, `chief-band → bordure-chains`), while still rejecting corrupted tinctures or unknown fields.
