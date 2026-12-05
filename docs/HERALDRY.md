# Procedural Heraldry System (`#70`)

Foundational specification for Etxeak's procedural etxe coats of arms.  
Visual reference sheet: [docs/mockups/procedural-heraldry.html](mockups/procedural-heraldry.html)

---

## 1. Purpose & Design Principles

Every etxe in Etxeak carries a deterministic, layered coat of arms treated as **visual family history** rather than random decoration:

- **Six layered traits** (`shape`, `division`, `color`, `metal`, `charge`, `mark`, plus optional `secondaryCharge` / `secondaryColor` when `division === "quarterly"`).
- **Rule-of-Tincture contrast enforcement** keeps dark colors separated from light metals so shields remain readable both at panel size and at 24–30 px map-icon scale.
- **Guaranteed parent continuity without pile-up:** Each newly opened etxe inherits one signature anchor from each parent (plus an occasional distinguishing cadency mark that descendants can keep, lose, or replace) and caps quarterly combinations strictly at 1 level deep.
- **Deterministic & save-stable:** Derived once at founding from a dedicated `FNV-1a` + `mulberry32` PRNG (never reading or mutating `state.rngState`), persisted on `residence.heraldry`, and never rerolled on reload.
- **Separation from map state:** Ownership rings (`player` dark-forest vs. muted `neighbor`), capacity pills, and `needs-heir` warning halos/pips live outside the shield so heraldic colors never collide with gameplay warnings.

---

## 2. Six-Trait Layered Schema

| Field | Allowed Values | Notes |
|---|---|---|
| `shape` | `iberian`, `heater`, `pointed`, `square-base` | Shield outline geometry |
| `division` | `per-pale`, `per-bend`, `chevron`, `fess`, `quarterly` | Field split / ordinary |
| `color` | `gules` (`#9E2A2B`), `vert` (`#24593A`), `azure` (`#234B7A`), `sable` (`#252A2E`) | Dark field tinctures |
| `metal` | `or` (`#E2B74B`), `argent` (`#F4EFE2`) | Light metal tinctures |
| `charge` | `oak`, `wolf`, `lion`, `dragon` | Primary symbol (*Haritza*, *Otsoa*, *Lehoia*, *Herensuge*) |
| `secondaryCharge` / `secondaryColor` | Optional (`charge` / `color` when `division === "quarterly"`, else `null`) | Maternal Q2/Q3 pairing |
| `mark` | `none`, `mullet`, `crescent`, `bordure`, `chief-band`, `bezants`, `label-3` | Distinguishing cadency detail |
| `foundingSeed` | Unsigned 32-bit integer | Deterministic seed recorded at founding |
| `provenance` | `{ mode, color, metal, division, shape, charge, mark }` + `dropped[]` | Human-readable trait lineage |

**Contrast Rules (`src/heraldry-svg.js`):**
- `per-pale` and `per-bend` counterchange the charge across the color/metal boundary (`Metal` on `Color` half, `Color` on `Metal` half).
- `chevron` places the `Metal` charge cleanly above a lower `Metal` chevron on a solid `Color` field.
- `fess` places the `Color` charge centered inside a broad `Metal` horizontal fess over a `Color` field.
- `quarterly` places `Metal` charges in `Q1/Q4` (paternal `Color`) and `Q2/Q3` (maternal `Color`).
- Compact Map-LOD (`compact: true`) thickens outer outlines (`5.2` vs `3.6`) and omits fine interior detail lines below 32 px.

---

## 3. Founding House Baselines (1100)

| Scenario ID | Founding House | Shape | Division | Color / Metal | Charge | Mark |
|---|---|---|---|---|---|---|
| `irizar-etxezarreta` | **Irizar Etxezarreta** | `iberian` | `per-pale` | `gules` / `or` | `oak` | `none` |
| `oiarbide-aranburu` | **Oiarbide Aranburu** | `heater` | `per-bend` | `vert` / `argent` | `wolf` | `none` |
| `aldaz-goienetxe` | **Aldaz Goienetxe** | `pointed` | `chevron` | `azure` / `or` | `lion` | `none` |
| `zubia-ormaetxea` | **Zubia Ormaetxea** | `square-base` | `fess` | `sable` / `argent` | `dragon` | `none` |

Any custom or future scenario ID without an explicit preset deterministically derives a valid baseline from `fnv1a32(scenario.id)`.

---

## 4. Inheritance & Succession Rules

When `establishEtxeWithMarriage` opens a completed etxe:

1. **Parent Arms Resolution:**
   - **Paternal arms:** From the founding man's residence before moving (`man.residenceId`, falling back to `etxe-1` or scenario baseline).
   - **Maternal arms:** From the bride's origin partner family (`partnerScenario.residences?.[0]?.heraldry` or `createFoundingHeraldry(partnerScenario)`).
2. **Seed Derivation:** `foundingSeed = fnv1a32("${state.scenarioId}|${residence.id}|${man.id}|${partnerScenario.id}|${state.date.year}")`, combined via `fnv1a32("${foundingSeed}|${pId}|${mId}")` into `mulberry32`.
3. **Mode Selection:**
   - If `paternal.color !== maternal.color` and neither parent is already `quarterly`: **25% Quarterly Fusion** (`Q1/Q4` paternal `color` + `charge`; `Q2/Q3` maternal `color` + `charge`), **37.5% Split-A**, **37.5% Split-B**.
   - Otherwise: **50% Split-A**, **50% Split-B**.
   - **Split-A:** Paternal anchors `color` + `charge`; Maternal anchors `division` + `metal` (simplifying a quarterly maternal division to `per-pale`/`fess`).
   - **Split-B:** Paternal anchors `color` + `division` (simplifying a quarterly paternal division to `per-bend`/`chevron`); Maternal anchors `charge` + `metal`.
4. **Shape Selection:** `65%` paternal shape, `35%` maternal shape.
5. **Distinguishing Mark Lifecycle:**
   - Neither parent carries a mark: `35%` roll a new mark from `MARK_POOL`, `65%` `none`.
   - At least one parent carries a mark: `55%` retain parent's mark, `25%` drop to `none`, `20%` replace with a different mark.
6. **Succession (`inheritEtxeWithMarriage`):** Preserves the existing `residence.heraldry` intact, just as the etxe preserves its ancestral name across generations.
7. **Unopened Construction & Legacy Saves:** Newly built unopened etxeak start with `heraldry: null` until founded. `ensureHeraldryState(state)` backfills missing `heraldry` on opened residences (and validates stored heraldry in `src/save.js`) without touching valid existing arms or `state.rngState`.

---

## 5. UI & Map Placement

- **Map (`src/map.js`):** Opened player etxeak show a compact shield inside a dark-forest + ivory circular shell (`#17261f` / `#f8f6ef`) with the occupancy pill below; `needs-heir` adds an external amber halo (`#e6b85c`) and top-right `!` pip; neighbor etxeak show desaturated muted arms inside a slate frame; unopened etxeak show a dashed parchment shield silhouette.
- **Scenario Selection, Family & Etxe Panels (`src/ui.js`):**
  - Scenario cards display each house's baseline coat of arms.
  - Family `.etxe-tab` pills include `16×19` mini-shields, and `.etxe-roster-card` / `.etxe-heraldry-card` display the `50×59` crest with a 1-line armorial provenance summary.
- **Chronicles (`src/chronicles.js` & `src/ui.js`):** A dedicated **House Arms** ribbon shows all opened family shields across generations separately from the occupation SVG timeline, and marriage/founding events carry a `22×26` crest beside the entry.
