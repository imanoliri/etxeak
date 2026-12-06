export const OCCUPATIONS = [
  "Auto",
  "Farmer",
  "Herder",
  "Forestry",
  "Miner",
  "Builder",
  "Fisher",
  "Smith",
  "Merchant",
  "Clerk",
  "Churchman",
  "Soldier",
  "Unassigned"
];

const people = (entries) => {
  const records = entries.map(([id, givenName, surname, sex, age, role, occupation]) => ({
    id,
    givenName,
    surname,
    sex,
    age,
    role,
    occupation,
    alive: true,
    residenceId: "etxe-1"
  }));

  const heads = records.filter((person) => person.role === "head");
  if (heads.length === 2) {
    heads[0].spouseId = heads[1].id;
    heads[1].spouseId = heads[0].id;

    records
      .filter((person) => person.role === "child")
      .forEach((child) => {
        child.parentIds = heads.map((head) => head.id);
      });
  }

  return records;
};

export const STARTING_SCENARIOS = [
  {
    id: "irizar-etxezarreta",
    familyName: "Irizar Etxezarreta",
    placeName: "Hernani · Urumea",
    description:
      "A relatively balanced valley household with two fields, livestock and woodland access. The easiest starting economy.",
    center: [43.2641, -1.9748],
    seed: 110011,
    marriageNames: ["Oneka", "Maria", "Toda", "Sancha", "Urraka", "Grazia", "Oria", "Mentzia"],
    kinSurnames: ["Arizmendi", "Etxeberria", "Uranga", "Berasategi", "Artola", "Lasa", "Agirre", "Salaberria"],
    stores: { food: 38, wood: 13, stone: 7, livestock: 5 },
    people: people([
      ["p1", "Eneko", "Irizar", "M", 36, "head", "Farmer"],
      ["p2", "Toda", "Etxezarreta", "F", 32, "head", "Herder"],
      ["p3", "Gartzea", "Irizar", "M", 15, "child", "Farmer"],
      ["p4", "Oneka", "Irizar", "F", 13, "child", "Forestry"],
      ["p5", "Lope", "Irizar", "M", 9, "child", "Unassigned"],
      ["p6", "Maria", "Irizar", "F", 6, "child", "Unassigned"],
      ["p7", "Martin", "Irizar", "M", 3, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Lower field", coords: [43.267, -1.978], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "field", name: "River field", coords: [43.261, -1.969], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "pasture", name: "Shared pasture", coords: [43.271, -1.968], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "forest", name: "Woodland", coords: [43.257, -1.982], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "oiarbide-aranburu",
    familyName: "Oiarbide Aranburu",
    placeName: "Oiartzun valley",
    description:
      "A woodland-heavy household with strong building potential but only one established field.",
    center: [43.2992, -1.858],
    seed: 110022,
    marriageNames: ["Katalin", "Urraka", "Auria", "Berdina", "Ines", "Teresa", "Belaskita", "Santsa"],
    kinSurnames: ["Olaberria", "Mendizabal", "Irureta", "Garmendia", "Iturriaga", "Azkarate", "Eskudero", "Zabaleta"],
    stores: { food: 34, wood: 20, stone: 6, livestock: 6 },
    people: people([
      ["p1", "Fortun", "Oiarbide", "M", 39, "head", "Forestry"],
      ["p2", "Urraka", "Aranburu", "F", 35, "head", "Herder"],
      ["p3", "Antso", "Oiarbide", "M", 17, "child", "Builder"],
      ["p4", "Katalin", "Oiarbide", "F", 14, "child", "Farmer"],
      ["p5", "Belasko", "Oiarbide", "M", 10, "child", "Unassigned"],
      ["p6", "Auria", "Oiarbide", "F", 5, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "House field", coords: [43.297, -1.862], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "pasture", name: "Hillside pasture", coords: [43.305, -1.85], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "forest", name: "Upper woodland", coords: [43.307, -1.867], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "forest", name: "Lower woodland", coords: [43.291, -1.851], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "aldaz-goienetxe",
    familyName: "Aldaz Goienetxe",
    placeName: "Goizueta · upper Urumea",
    description:
      "An upland household rich in animals and woodland, but with less food security and limited arable land.",
    center: [43.1717, -1.864],
    seed: 110033,
    marriageNames: ["Ximena", "Elbira", "Andregoto", "Lopa", "Domenja", "Marina", "Gontrodo", "Zuria"],
    kinSurnames: ["Urkiola", "Intxausti", "Gorrotxategi", "Ibarguren", "Zurutuza", "Alberdi", "Arrate", "Mujika"],
    stores: { food: 31, wood: 16, stone: 8, livestock: 8 },
    people: people([
      ["p1", "Ximeno", "Aldaz", "M", 41, "head", "Herder"],
      ["p2", "Andregoto", "Goienetxe", "F", 37, "head", "Forestry"],
      ["p3", "Orti", "Aldaz", "M", 18, "child", "Builder"],
      ["p4", "Ximena", "Aldaz", "F", 15, "child", "Farmer"],
      ["p5", "Otxoa", "Aldaz", "M", 12, "child", "Herder"],
      ["p6", "Elbira", "Aldaz", "F", 8, "child", "Unassigned"],
      ["p7", "Aznar", "Aldaz", "M", 4, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Valley field", coords: [43.174, -1.864], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "pasture", name: "Upper pasture", coords: [43.18, -1.857], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "forest", name: "Beech woodland", coords: [43.177, -1.875], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "forest", name: "River woodland", coords: [43.164, -1.873], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "zubia-ormaetxea",
    familyName: "Zubia Ormaetxea",
    placeName: "Tolosa · Oria",
    description:
      "A smaller river-valley household with good fields and access to stone, but fewer working-age people.",
    center: [43.1348, -2.078],
    seed: 110044,
    marriageNames: ["Madalen", "Estefania", "Margarita", "Eulalia", "Jurdana", "Klara", "Milia", "Amagoia"],
    kinSurnames: ["Elorza", "Ibarra", "Aristi", "Lizardi", "Olaizola", "Otaegi", "Igartua", "Imaz"],
    stores: { food: 36, wood: 10, stone: 13, livestock: 4 },
    people: people([
      ["p1", "Galindo", "Zubia", "M", 34, "head", "Farmer"],
      ["p2", "Auria", "Ormaetxea", "F", 29, "head", "Farmer"],
      ["p3", "Peru", "Zubia", "M", 12, "child", "Miner"],
      ["p4", "Madalen", "Zubia", "F", 7, "child", "Unassigned"],
      ["p5", "Bela", "Zubia", "M", 2, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "North field", coords: [43.138, -2.075], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "field", name: "River field", coords: [43.13, -2.074], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "pasture", name: "Low pasture", coords: [43.141, -2.07], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "mine", name: "Stone working", coords: [43.128, -2.087], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "etxeberria-zarautz",
    familyName: "Etxeberria Zarautz",
    placeName: "Getaria · Coast",
    description:
      "A coastal household above Getaria's natural harbor with sheltered terraces and steep hills, built for sea trade and future harbors.",
    center: [43.3010, -2.2040],
    seed: 110055,
    marriageNames: ["Grazia", "Toda", "Katalin", "Oria", "Marina", "Mentzia", "Ines", "Milia"],
    kinSurnames: ["Zarautz", "Azkarate", "Elkano", "Balentziaga", "Aizpurua", "Iturbe", "Larrañaga", "Alkorta"],
    stores: { food: 36, wood: 11, stone: 8, livestock: 4 },
    people: people([
      ["p1", "Joan", "Etxeberria", "M", 37, "head", "Farmer"],
      ["p2", "Grazia", "Zarautz", "F", 33, "head", "Herder"],
      ["p3", "Txomin", "Etxeberria", "M", 16, "child", "Fisher"],
      ["p4", "Marina", "Etxeberria", "F", 13, "child", "Farmer"],
      ["p5", "Mikel", "Etxeberria", "M", 8, "child", "Unassigned"],
      ["p6", "Oria", "Etxeberria", "F", 4, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Coastal terrace field", coords: [43.3010, -2.1990], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "pasture", name: "Askizu headland pasture", coords: [43.2975, -2.2120], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "forest", name: "Meaga oakwood", coords: [43.2930, -2.2040], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "fishery", name: "Getaria cove fishery", coords: [43.3050, -2.1990], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "aizpea-goierri",
    familyName: "Aizpea Goierri",
    placeName: "Zerain · Goierri",
    description:
      "An iron-country upland house beside the Aizpea mineral workings—rich in stone and future ore, but tight on valley farmland.",
    center: [43.0165, -2.2730],
    seed: 110066,
    marriageNames: ["Sancha", "Urraka", "Elbira", "Klara", "Berdina", "Madalen", "Auria", "Zuria"],
    kinSurnames: ["Tellería", "Gabilondo", "Alustiza", "Ormaetxea", "Lasa", "Agirre", "Zurutuza", "Etxezarreta"],
    stores: { food: 31, wood: 14, stone: 14, livestock: 5 },
    people: people([
      ["p1", "Iñigo", "Aizpea", "M", 40, "head", "Miner"],
      ["p2", "Sancha", "Goierri", "F", 34, "head", "Farmer"],
      ["p3", "Esteban", "Aizpea", "M", 17, "child", "Miner"],
      ["p4", "Elbira", "Aizpea", "F", 14, "child", "Herder"],
      ["p5", "Matxin", "Aizpea", "M", 10, "child", "Unassigned"],
      ["p6", "Klara", "Aizpea", "F", 5, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Zerain valley plot", coords: [43.0205, -2.2680], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "pasture", name: "Goierri ridge pasture", coords: [43.0045, -2.2780], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "mine", name: "Aizpea rock working", coords: [43.0085, -2.2730], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "bidasoa-jaizkibel",
    familyName: "Bidasoa Jaizkibel",
    placeName: "Hondarribia · Estuary",
    description:
      "A frontier estuary family guarding the Bidasoa mouth near coastal flats, woodlands, and Aiako Harria mineral slopes.",
    center: [43.3620, -1.7970],
    seed: 110077,
    marriageNames: ["Teresa", "Mentzia", "Ines", "Domenja", "Belaskita", "Estefania", "Amagoia", "Oneka"],
    kinSurnames: ["Jaizkibel", "Irun", "Altzaga", "Urdinola", "Irureta", "Salaberria", "Eskudero", "Berasategi"],
    stores: { food: 35, wood: 16, stone: 7, livestock: 5 },
    people: people([
      ["p1", "Andres", "Bidasoa", "M", 35, "head", "Farmer"],
      ["p2", "Teresa", "Jaizkibel", "F", 31, "head", "Forestry"],
      ["p3", "Haritz", "Bidasoa", "M", 15, "child", "Farmer"],
      ["p4", "Mentzia", "Bidasoa", "F", 13, "child", "Herder"],
      ["p5", "Pello", "Bidasoa", "M", 7, "child", "Unassigned"],
      ["p6", "Amagoia", "Bidasoa", "F", 3, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Bidasoa flat field", coords: [43.3660, -1.7920], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "field", name: "Estuary field", coords: [43.3580, -1.7920], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "pasture", name: "Jaizkibel meadow", coords: [43.3580, -1.8020], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "forest", name: "Jaizkibel pinewood", coords: [43.3535, -1.8055], residenceId: "etxe-1", state: {} },
      { id: "a5", type: "fishery", name: "Bidasoa mouth fishery", coords: [43.3700, -1.7920], residenceId: "etxe-1", state: {} }
    ]
  },
  {
    id: "aralar-amezketa",
    familyName: "Aralar Amezketa",
    placeName: "Amezketa · Aralar",
    description:
      "A high pastoral household below the Aralar passes with strong flocks and beechwoods, facing tighter grain yields and long roads.",
    center: [43.0470, -2.0840],
    seed: 110088,
    marriageNames: ["Lopa", "Jurdana", "Gontrodo", "Margarita", "Eulalia", "Ximena", "Aldonza", "Zuria"],
    kinSurnames: ["Amezketa", "Aralar", "Aristi", "Alberdi", "Ibarguren", "Mujika", "Otaegi", "Urkiola"],
    stores: { food: 30, wood: 17, stone: 8, livestock: 9 },
    people: people([
      ["p1", "Bitor", "Aralar", "M", 42, "head", "Herder"],
      ["p2", "Lopa", "Amezketa", "F", 36, "head", "Forestry"],
      ["p3", "Koldo", "Aralar", "M", 18, "child", "Herder"],
      ["p4", "Jurdana", "Aralar", "F", 15, "child", "Farmer"],
      ["p5", "Domingo", "Aralar", "M", 12, "child", "Builder"],
      ["p6", "Gontrodo", "Aralar", "F", 8, "child", "Unassigned"],
      ["p7", "Lukas", "Aralar", "M", 4, "child", "Unassigned"]
    ]),
    assets: [
      { id: "a1", type: "field", name: "Amezketa stream field", coords: [43.0510, -2.0940], residenceId: "etxe-1", state: {} },
      { id: "a2", type: "pasture", name: "Aralar summer pasture", coords: [43.0380, -2.0880], residenceId: "etxe-1", state: {} },
      { id: "a3", type: "pasture", name: "Errekabeltz slope pasture", coords: [43.0410, -2.0920], residenceId: "etxe-1", state: {} },
      { id: "a4", type: "forest", name: "Aralar beechwood", coords: [43.0430, -2.0840], residenceId: "etxe-1", state: {} }
    ]
  }
];
