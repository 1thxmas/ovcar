// Every Slovenian UI string. Flagged for proofreading by the owner (brief §7).
// Strings marked "verbatim" come from the brief and are not rewritten.
export const sl = {
  brand: "Ovčar",
  badge: "demo · izmišljeni podatki", // verbatim
  skip: "Na vsebino",
  menu: "Meni",
  nav: { kanal: "Kanal", pasti: "Pasti", rentgen: "Rentgen", how: "Kako je nastalo" }, // verbatim
  hero: {
    h1: "Tri prošnje iz marketinga. Dva načina, kako jih izpeljati.", // verbatim
    sub: "Na roke se sledenje tiho pokvari. Tukaj vsako tako napako ujame test.", // verbatim
    framing: "Demo ob prijavi: interno orodje za izmišljeno znamko. Vsi podatki so sintetični, razen tvojega klika.", // verbatim
    cta: "Pokaži mi · 90 s", // verbatim; returns with the tour (ship line 2)
    primary: "Na roke: 25 landerjev",
    window: "Kanal #dev-marketing s prvim sporočilom",
  },
  meta: {
    title: "Ovčar: tri prošnje iz marketinga, dva načina",
    description: "Interno orodje za izmišljeno znamko: vsaka prošnja marketinga na roke in z ograjo, napake ujamejo testi.",
  },
  channel: {
    name: "#dev-marketing",
    title: "Kanal",
    lead: "Tri prošnje. Vsaka ima dva izida: na roke in z ograjo.",
    later: "v naslednji različici", // verbatim
    messages: [
      { who: "Tine", role: "Meta media buyer", at: "23:47", text: "Radi bi kampanjo s 25 različnimi landerji. En lander na pasmo. Se da?" },
      { who: "Neža", role: "e-mail", at: "10:12", text: "A lahko v mailu pokažemo popust samo tistim, ki še niso kupili? Stalne stranke ga ne smejo videti." },
      { who: "Tine", role: "Meta media buyer", at: "16:30", text: "Odpiramo Italijo. Do petka rabimo vse landerje in kampanje v italijanščini." },
    ], // verbatim
  },
  arms: { byHand: "Na roke", fenced: "Z ograjo", take: "Prevzamem" }, // verbatim
  outcomes: { none: "Nakup brez oglasa", ad: "Nakup pripisan oglasu" }, // verbatim
  states: {
    retry: "Poskusi znova",
    manual: "Nadaljuj ročno",
    reset: "Ponastavi in ponovi",
    waking: "Budim bazo …",
    stepFailed: "Ta korak ni uspel. Nič ni izgubljeno, lahko ga ponoviš.",
  }, // verbatim
  traps: {
    title: "Pasti",
    lead: "Devet načinov, kako se klik izgubi med oglasom in naročilom. Vsako past poženeš v obeh izvedbah.",
    later: "v naslednji različici",
    titles: [
      "Skok na checkout v in-app brskalniku",
      "UTM brez click ID-ja",
      "Skrajšana povezava",
      "Nakup tri dni pozneje",
      "Preusmeritev odreže gclid",
      "Ime oglasa, ki ga parser ne prebere",
      "Preimenovan živ oglas",
      "Naložen, a ne porablja",
      "Zamenjan lander v testu",
    ], // verbatim
    teaserH: "Devet pasti med oglasom in naročilom",
    teaserLead: "Vsaka past teče v dveh izvedbah. Na roke se klik izgubi, z ograjo ostane. Vrstice v bazi so prave, promet je sintetičen.",
    teaserCta: "Odpri pasti",
    run: "Poženi",
    runAll: "Poženi vse",
    running: "Teče …",
    notRun: "Še ni pognano.",
    evidence: "Dokazi",
    facts: "Dejstva",
    timeline: "Časovnica",
    rows: "Zapisane vrstice",
    flags: "Zastavice",
    expected: "kot napovedano",
    unexpected: "NI kot napovedano",
    profile: "Profil",
    synthetic: "sintetični promet, prave vrstice",
    origins: "Pasti vedno tečejo na dveh sintetičnih izvorih (shop. in checkout.pfotik.example), tudi ko ta namestitev nima ločenega CHECKOUT_ORIGIN.",
    close: "Zapri",
    outcome: {
      attributed_ad: "Nakup pripisan oglasu",
      attributed_channel: "Pripisan samo kanalu",
      unattributed: "Nakup brez oglasa",
      flag_raised: "Zastavica dvignjena",
      no_flag: "Brez zastavice",
      rows_split: "Zgodovina razcepljena",
      rows_merged: "Zgodovina zlita",
      lint_rejected: "Lint zavrne",
      lint_passed: "Lint spusti",
      params_lost: "Parametri izgubljeni",
      params_kept: "Parametri ohranjeni",
    },
    sample: { no: "Past 3", lost: "click ID izgubljen", kept: "click ID ohranjen", hops: "Preusmeritve" },
  },
  task1: {
    title: "Naloga 1: 25 landerjev, en na pasmo",
    lead: "Senior-Vital za 25 pasem na nemškem trgu. Isti cilj, dve izvedbi, ista revizija.",
    handH: "Na roke",
    handLead: "25 kopij ene strani, ime pasme zamenjano ročno. Nato ista revizija kot za ograjo.",
    handRun: "Naredi na roke",
    handResult: (n: number, m: number) => `25 kopij. Brez click ID-ja: ${n}. Stara cena: ${m}.`,
    handFailing: "Strani z rdečo revizijo",
    fenceH: "Z ograjo",
    fenceLead: "Ena predloga, 25 pasem iz podatkov. Vsak korak je ponovljiv in se ne podvoji.",
    fenceRun: "Prevzamem",
    stepDone: "opravljeno",
    stepFailedShort: "ni uspelo",
    stepPending: "čaka",
    attempts: "poskusi",
    gridH: "25 živih landerjev",
    priceH: "Sprememba cene",
    priceLead: "Cena paketa 1 se spremeni enkrat, v ceniku. Strani in checkout jo preberejo ob prikazu.",
    priceRun: "Spremeni ceno",
    priceFenced: (edited: number, updated: number) => `Urejenih landerjev: ${edited}. Posodobljenih: ${updated}.`,
    priceCheckout: "Checkout zdaj zaračuna",
    priceHand: (edited: number, stillOld: number) => `Na roke: urejenih strani: ${edited}. Še s staro ceno: ${stillOld}.`,
    priceNeedsJob: "Najprej izpelji nalogo z ograjo.",
    breedsH: "Katera pasma prodaja",
    breedsLead: "Kampanja Gelenk-Fit, 21 dni, samo semenski podatki trgovine. Prihodek brez DDV, po popustu, brez poštnine.",
    cols: { breed: "Pasma", clicks: "Kliki", orders: "Naročila", cr: "Konverzija", revenue: "Prihodek" },
    noBreeds: "Ni semenskih podatkov.",
    steps: {
      validate_breeds: "Preveri podatke o pasmah",
      generate_copy: "Ustvari besedilo za vsako pasmo (vzporedno, s predpomnilnikom)",
      lint_copy: "Lint: trditve, cene v besedilu, žetoni",
      create_landers: "Ustvari lander, funnel in slot v1 za vsako pasmo",
      build_tracking: "Sestavi sledilne URL-je in imena oglasov",
      smoke_audit: "Smoke revizija landerjev",
      finish: "Mreža 25 živih povezav",
    } as Record<string, string>,
  },
  myClick: {
    title: "Tvoj klik",
    only: "Edini pravi podatek v tem demu.", // verbatim
    none: "Tvoj klik še ni zapisan. Pride s povezavo iz prijave.",
    hops: "Preusmeritve",
    referrer: "Napotitelj",
    browser: "Brskalnik",
    clickId: "Click ID platforme",
    clickIdNo: "ga ni bilo",
    stored: "Click ID je shranjen na strežniku, ne v piškotku brskalnika.",
    order: "Testno naročilo",
    keeps: "Shranjeno: pot, gostitelj napotitelja in družina brskalnika. IP-ja ne shranjujemo. Vrstica se izbriše po 30 dneh.",
  },
  footer: {
    closeH: "Tine čaka na 25 landerjev",
    closeLead: "Najprej na roke, nato z ograjo. Ista revizija sodi obe izvedbi.",
    lede: "Interno orodje, ki prošnje marketinga ogradi, da ne pokvarijo pripisovanja.",
    repo: "Koda na GitHubu",
    commit: "različica",
    modes: "načini",
    fixture: "brez ključev",
    groups: { tool: "Orodje", about: "O demu" },
    firstWeeks: "Prva dva tedna",
  },
  errors: {
    title: "Ta stran se ni naložila",
    generic: "Nekaj se je zalomilo. Nič ni izgubljeno.",
    dbHint: "Če se baza šele prebuja ali še ni napolnjena, poskusi znova čez nekaj sekund.",
    dbDown: "Baza se ne odziva. Poskusi znova čez nekaj sekund.",
    notFound: "Te strani ni.",
    home: "Na začetek",
  },
} as const;

export type Messages = typeof sl;
