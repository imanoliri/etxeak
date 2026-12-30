/**
 * Contextual Help & Searchable In-Game Guide Content (#114).
 * Grounded directly in Etxeak's current simulation modules.
 */

export const HELP_CATEGORIES = Object.freeze(["All", "Basics", "Economy", "Dynasty", "Eras & Sea"]);

export const HELP_TOPICS = Object.freeze([
  {
    id: "season-clock",
    category: "Basics",
    title: "Season & Era Clock",
    keywords: ["season", "spring", "summer", "autumn", "winter", "timer", "pause", "era", "year", "clock"],
    whatItDoes:
      "Advances the campaign turn-by-turn through Spring, Summer, Autumn, and Winter, automatically progressing across five historical eras (1100 Era 0 -> 1140 Era 1 -> 1200 Era 2 -> 1260 Era 3 -> 1350 Era 4).",
    whyItMatters:
      "Seasonal windows govern sowing (Spring), grazing/tending (Summer), harvest and optional slaughter (Autumn), and annual aging, port/road gold income, and era transitions (Winter rollover).",
    nextStep:
      "Pause the clock anytime (P) to plan calmly, adjust the 1-300s pace, press Next Year (N or ») to resolve four ordinary seasons at once, or use +1 Season (.) for a single step."
  },
  {
    id: "food-seed",
    category: "Economy",
    title: "Food & Seed Reserve",
    keywords: ["food", "seed", "reserve", "hunger", "famine", "harvest", "sowing", "slaughter", "sheep"],
    whatItDoes:
      "Tracks edible Food alongside a protected Seed Reserve automatically set aside from Autumn harvests (1 seed per Field), plus emergency sheep sacrifice if food runs out.",
    whyItMatters:
      "In Spring, Farmers sow Fields from Seed Reserve first—keeping winter consumption from starving next autumn's crop—while sustained food shortages reduce annual births and trigger worker relocations.",
    nextStep:
      "Clear Fields on valley alluvial land or build Fisheries on rivers/coasts for steady food, and inspect Animals in Autumn before slaughtering surplus sheep."
  },
  {
    id: "auto-jobs",
    category: "Economy",
    title: "Auto Jobs & Worker Overrides",
    keywords: ["jobs", "auto", "occupation", "farmer", "herder", "builder", "smith", "miner", "fisher", "locked", "unassigned"],
    whatItDoes:
      "Food-Safe Hybrid Auto assigns working-age family members (12+) toward urgent food needs, Spring/Autumn field windows, active Builder projects, and open sites—while letting you lock any person to a specific role.",
    whyItMatters:
      "Auto adapts smoothly between farming, building, and gathering as seasons turn, while manual locks guarantee specialist roles like Smith, Soldier, or Churchman stay staffed.",
    nextStep:
      "Open Family or tap a person marker on the map to read their Auto -> Role reason badge, and lock specific workers only where needed."
  },
  {
    id: "two-point-roads",
    category: "Basics",
    title: "Two-Point Roads & Reach",
    keywords: ["road", "placement", "start", "anchor", "shift", "chain", "connect", "gold", "reach", "1.5 km"],
    whatItDoes:
      "Connects an existing etxe or road endpoint/junction (Step 1, within 0.25 km) to a passable destination within 1.5 km (Step 2), extending Builder and worker reach along the network.",
    whyItMatters:
      "Roads let your household reach distant iron deposits and coastal ports—and connecting your founding etxe to a neighbor's founding etxe waives trade transport food and earns +1 gold/year.",
    nextStep:
      "Tap Road, choose an existing etxe or road to set the start anchor (use Reselect start if you tap open terrain by mistake), then tap a green target or toggle Chain ON for multi-segment touch building."
  },
  {
    id: "commerce-trade",
    category: "Economy",
    title: "Commerce & Marriage Discounts",
    keywords: ["commerce", "trade", "barter", "transport", "discount", "bride", "marriage", "gift", "neighbor"],
    whatItDoes:
      "Barter Food (1), Wood (2), Stone (3), Animals (3), and Gold (10) with neighboring Basque houses; transport costs 1 Food per started 50 km unless waived by road link, ports, or buying Food.",
    whyItMatters:
      "Each distinct calendar year you trade with a family lowers their marriage value requirement by 1 (from 10 down to minimum 3) and unlocks Neighbor Defense Aid (1+ trade years) during Era 3-4 raids.",
    nextStep:
      "Open Trade, tap a highlighted neighboring family on the map, and complete at least one small trade per year with key neighbors."
  },
  {
    id: "succession-heir",
    category: "Dynasty",
    title: "Succession & Heir Risk",
    keywords: ["heir", "succession", "inheritance", "marriage", "etxe", "heads", "warning", "proposal", "relocation"],
    whatItDoes:
      "Monitors whether each opened etxe has a living father and childbearing-age mother (18-42), and surfaces eligible unmarried working-age male heirs (12+) or maturing boys.",
    whyItMatters:
      "Once an etxe lacks an active parent couple, births pause there until an heir inherits and marries in. If no boy or adult heir exists anywhere in the family, lineage continuity is at risk.",
    nextStep:
      "Tap an urgent Succession Alert (or open an etxe marked !) to run Arrange Inheritance in one flow, previewing any capacity moves before confirming."
  },
  {
    id: "solar-heraldry",
    category: "Dynasty",
    title: "Basque Solar Heraldry",
    keywords: ["heraldry", "shield", "arms", "crest", "blazon", "bordure", "partido", "quarterly", "chronicle"],
    whatItDoes:
      "Generates an authentic Basque casa solar coat of arms for each founding house and combines paternal and maternal motifs with cadency bordures whenever a new cadet etxe is opened.",
    whyItMatters:
      "Coats of arms visually track family branches on map markers, household tabs, and the Chronicle timeline—and ancestral shields remain intact across generational succession.",
    nextStep:
      "Open any etxe card in Family or open Chronicle to inspect full shield blazons and ancestral lineage."
  },
  {
    id: "eras-settlements",
    category: "Eras & Sea",
    title: "Era Unlocks, Herri & Hiri",
    keywords: ["era", "herri", "hiri", "iron", "burdinola", "tools", "port", "charter", "policy", "unlock", "household"],
    whatItDoes:
      "Calendar eras unlock systems without tech trees: Era 1 (1140) Iron & Burdinola Tools; Era 2 (1200) Herri villages (3.0 km unified reach) & Ports; Era 3 (1260) Chartered Hiri towns (5.5 km, 16 real named households, Gold, Clerks & Policies); Era 4 (1350) Shipyards & Monuments.",
    whyItMatters:
      "Upgrading from isolated 1.5 km etxeak to a Herri and chartered Hiri pools workers across valleys, forms real birth-capable urban households from arrivals, and enables Port Charter, Market Fair, and Ironworks Ordinance policies.",
    nextStep:
      "Open Eras · Sea / Voyages to track upcoming year milestones, build a Herri after 1200, and enact Port Charter in a Hiri after 1260."
  },
  {
    id: "clerk-automation",
    category: "Dynasty",
    title: "Clerk Automation, Priorities & Goals",
    keywords: ["clerk", "delegation", "automation", "priority", "goal", "production", "stockpile", "reserve", "succession", "marriage"],
    whatItDoes:
      "An assigned Era 3 Clerk inside a delegated Herri or Hiri executes routine local successions, opens ready etxeak, marries waiting migrant households, starts worthwhile local builds, and steers Auto workers toward your temporary priorities and monotonic production goals.",
    whyItMatters:
      "Keeps large settlements growing without click-through fatigue while preserving your reserve floor (Balanced 2× food + basics or Conservative 3×), conserving a sole eligible heir for urgent succession, and keeping independent neighbors untouched.",
    nextStep:
      "Assign a Clerk inside an opened Herri/Hiri, toggle Clerk automation On, optionally add a year-scoped priority or a production goal like Mine 12 iron, and review the seasonal Clerk report."
  },
  {
    id: "century-simulator",
    category: "Eras & Sea",
    title: "100-Year Simulator & Clerk Scenarios",
    keywords: ["100", "century", "simulator", "replay", "timeline", "cohort", "iron", "idle", "disappear", "backfire", "scenario"],
    whatItDoes:
      "Runs fast seeded 100-year simulations of Etxeak's real Era 3 village engine comparing five Clerk strategies, traces why households disappear or iron mines sit idle, and launches three curated Era 3 scenarios.",
    whyItMatters:
      "Shows how short-term wins (such as locking miners and smiths for an early Iron Fever boom) can backfire decades later under food/wood pressure and heir exhaustion, while conservative reserve floors can idle mines.",
    nextStep:
      "Open 100y Sim from the top bar (or setup screen) to scrub trajectories, jump between turning points, run a 100–300 village cohort, or jump straight into a playable scenario."
  },
  {
    id: "voyages-defense",
    category: "Eras & Sea",
    title: "Ocean Voyages & Militia Defense",
    keywords: ["voyage", "ship", "txalupa", "nao", "galeon", "americas", "victory", "invasion", "militia", "soldier", "defense"],
    whatItDoes:
      "In Era 3-4 (1260+), scouts warn 3 seasons before raids so you can muster Militia Soldiers or call trade allies; in Era 4 (1350+), Chartered Ports build Txalupa, Nao, and Galeon ships for ocean expeditions.",
    whyItMatters:
      "Outnumbering raiders 2:1 sharply reduces permanent family casualties under Lanchester combat losses, while completing a Voyage to the Americas achieves Dynasty Victory and unlocks Terra Nova & Circumnavigation.",
    nextStep:
      "When scouts spot raiders, open Defense to muster non-head adults or call allies; in Era 4 with a Chartered Port, open Voyages to build a ship and sail."
  }
]);

export const HELP_BY_ID = Object.freeze(Object.fromEntries(HELP_TOPICS.map((t) => [t.id, t])));

export function filterHelpTopics(query = "", category = "All") {
  const q = String(query ?? "").trim().toLowerCase();
  const cat = HELP_CATEGORIES.includes(category) ? category : "All";
  return HELP_TOPICS.filter((topic) => {
    if (cat !== "All" && topic.category !== cat) return false;
    if (!q) return true;
    return (
      topic.title.toLowerCase().includes(q) ||
      topic.whatItDoes.toLowerCase().includes(q) ||
      topic.whyItMatters.toLowerCase().includes(q) ||
      topic.nextStep.toLowerCase().includes(q) ||
      topic.keywords.some((kw) => kw.includes(q))
    );
  });
}
