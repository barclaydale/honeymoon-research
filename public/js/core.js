/* Tiare & Tide — core data helpers, routing engine, persistent store.
   Plain classic script (no modules) so the site works when opened straight from disk. */
(function () {
  const HM = (window.HM = window.HM || {});
  HM.islands = {};
  HM.order = [];
  HM.acts = {};   // id -> activity
  HM.stays = {};  // id -> stay
  HM.eats = {};   // id -> restaurant

  /* ---------- vocab ---------- */
  HM.ACT_TAGS = {
    snorkel: "Snorkeling", dive: "Scuba diving", hike: "Hiking", culture: "Culture", history: "History & marae",
    food: "Food & drink", beach: "Beaches", romance: "Romantic", wildlife: "Wildlife", water: "Water sports",
    boat: "Boats & cruises", surf: "Surfing", wellness: "Spa & wellness", shopping: "Pearls & shopping",
    scenic: "Scenic views", adventure: "Adventure", relax: "Slow & relaxed", local: "Local life",
    night: "Evening & shows", bike: "Cycling"
  };
  HM.STAY_TAGS = {
    overwater: "Overwater", beachfront: "Beachfront", pool: "Pool", spa: "Spa", allinc: "Meals included",
    reef: "Great house reef", secluded: "Secluded", local: "Local hosts", kitchen: "Kitchenette", view: "Big views"
  };
  HM.EAT_TAGS = {
    seafood: "Seafood", polynesian: "Polynesian", french: "French", asian: "Asian & fusion", italian: "Italian & pizza", vegetarian: "Vegetarian-friendly",
    romantic: "Romantic", view: "Great view", local: "Local favorite", brunch: "Breakfast & brunch", cocktails: "Cocktails & bar", sweet: "Bakery & sweets", bbq: "Grill & BBQ"
  };
  HM.EAT_TYPES = ["Fine dining", "Restaurant", "Casual", "Roulotte", "Cafe & bakery", "Bar & lounge", "Resort dining"];
  HM.MEALS = [{ k: "b", label: "Breakfast" }, { k: "l", label: "Lunch" }, { k: "d", label: "Dinner" }];
  HM.MEAL_WORD = { b: "breakfast", l: "lunch", d: "dinner" };
  HM.DEFAULT_START = "2027-09-13";   // the booked trip (HM.BOOKED below)
  HM.DEFAULT_DAYS = 15;
  HM.TIERS = { C: "Classic", U: "Uncommon", H: "Hidden gem" };
  HM.COST_LABELS = { 1: "Budget-friendly", 2: "Moderate", 3: "Pricey", 4: "Ultra-luxe" };
  HM.COST_HINT = { 1: "≈ under $300/day for two", 2: "≈ $300–550/day for two", 3: "≈ $550–1,000/day for two", 4: "≈ $1,000+/day for two" };
  HM.VIBES = ["Touristy", "Balanced", "Off the beaten path", "Rugged", "Secluded"];
  HM.PACES = ["Chill", "Mixed", "Adventurous"];
  HM.TERRAINS = ["High island", "Atoll"];

  /* ---------- small helpers ---------- */
  const slug = (s) => String(s).toLowerCase().replace(/[’'`ʻ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  HM.slug = slug;
  HM.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  HM.money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  HM.hours = (mins) => {
    mins = Math.round(mins);
    const h = Math.floor(mins / 60), m = mins % 60;
    if (!h) return m + " min";
    return m ? h + "h " + String(m).padStart(2, "0") + "m" : h + "h";
  };
  HM.durHours = (h) => (h < 1 ? Math.round(h * 60) + " min" : (Math.round(h * 10) / 10).toString().replace(/\.0$/, "") + " h");
  HM.priceLevel = (pp) => (pp <= 0 ? 0 : pp <= 40 ? 1 : pp <= 120 ? 2 : pp <= 250 ? 3 : 4);
  HM.priceLabel = (lvl) => (lvl === 0 ? "Free" : "$".repeat(lvl));
  HM.stayLevel = (ppn) => (ppn <= 200 ? 1 : ppn <= 450 ? 2 : ppn <= 1000 ? 3 : 4);

  /* ---------- link specs: "w:term" wiki, "t:term" tripadvisor, "tt:path" tahiti tourisme, "th:path" tahiti.com, "u:https://…" direct */
  HM.link = function (spec) {
    const i = spec.indexOf(":"), k = spec.slice(0, i), v = spec.slice(i + 1);
    if (k === "w") return { url: "https://en.wikipedia.org/w/index.php?search=" + encodeURIComponent(v) + "&go=Go", label: "Wikipedia" };
    if (k === "t") return { url: "https://www.tripadvisor.com/Search?q=" + encodeURIComponent(v), label: "Tripadvisor" };
    if (k === "tt") return { url: "https://www.tahititourisme.com/" + v, label: "Tahiti Tourisme" };
    if (k === "th") return { url: "https://www.tahiti.com/" + v, label: "Tahiti.com" };
    let host = "website";
    try { host = new URL(v).hostname.replace(/^www\./, ""); } catch (e) {}
    return { url: v, label: host };
  };

  /* ---------- island registration ----------
     act rows:  [name, description, "tag tag", tier(C|U|H), popularity 1-5, USD per person, hours, one-way travel minutes, "link spec"]
     stay rows: [name, type, description, "tag tag", USD per night for two, "link spec", "location"]            */
  HM.addIsland = function (o) {
    o.activities = (o.act || []).map((r) => {
      const a = { id: o.id + "/" + slug(r[0]), island: o.id, name: r[0], desc: r[1], tags: r[2].split(/\s+/).filter(Boolean), tier: r[3], pop: r[4], pp: r[5], dur: r[6], tr: r[7], link: HM.link(r[8]), mo: r[9] || "" };
      HM.acts[a.id] = a; return a;
    });
    o.lodging = (o.stay || []).map((r) => {
      const s = { id: o.id + "/stay-" + slug(r[0]), island: o.id, name: r[0], type: r[1], desc: r[2], tags: r[3].split(/\s+/).filter(Boolean), ppn: r[4], link: HM.link(r[5]), where: r[6] || "", note: r[7] || "", meals: r[8] || "" };
      HM.stays[s.id] = s; return s;
    });
    o.eats = (o.eat || []).map((r) => {
      const e = { id: o.id + "/eat-" + slug(r[0]), island: o.id, name: r[0], type: r[1], desc: r[2], tags: r[3].split(/\s+/).filter(Boolean), tier: r[4], pp: r[5], meals: r[6] || "", tr: r[7], link: HM.link(r[8]), where: r[9] || "", note: r[10] || "" };
      HM.eats[e.id] = e; return e;
    });
    delete o.act; delete o.stay; delete o.eat;
    HM.islands[o.id] = o; HM.order.push(o.id);
  };
  HM.getIsland = (id) => HM.islands[id];
  HM.getAct = (id) => HM.acts[id];
  HM.getStay = (id) => HM.stays[id];
  HM.getEat = (id) => HM.eats[id];
  // stays whose research note says they can't be booked / aren't open on the trip dates
  HM.stayUnavailable = (s) => /not bookable|unlikely to be available|do not plan around|reported closed/i.test((s && s.note) || "");
  HM.eatLevel = (pp) => (pp <= 20 ? 1 : pp <= 50 ? 2 : pp <= 100 ? 3 : 4);
  HM.mealList = (str) => str.split("").map((k) => HM.MEAL_WORD[k]).filter(Boolean);
  HM.actMins = (a) => Math.round(a.dur * 60 + a.tr * 2);   // activity + travel to and from

  /* ---------- transport graph ----------
     [from, to, mode, in-vehicle minutes, USD per person one-way, note]
     Costs/times are planning estimates (Air Tahiti / Aremiti / Terevau / Tuatea, 2025-26). */
  HM.EDGES = [
    ["tahiti", "moorea", "ferry", 35, 14, "Aremiti or Vaearai fast ferry, Papeete → Vaiare (about 30–45 min; Terevau stopped operating in 2026, so book crossings ahead)"],
    ["tahiti", "moorea", "air", 10, 60, "Air Tahiti hop, about 7 min in the air"],
    ["tahiti", "huahine", "air", 40, 145, "Air Tahiti, several flights daily"],
    ["tahiti", "raiatea", "air", 45, 150, "Air Tahiti, several flights daily"],
    ["tahiti", "borabora", "air", 50, 175, "Air Tahiti, then a short boat transfer from the airport motu"],
    ["tahiti", "maupiti", "air", 60, 200, "Air Tahiti, limited days each week (sometimes routed via Raiatea or Bora Bora)"],
    ["tahiti", "rangiroa", "air", 55, 215, "Air Tahiti, daily"],
    ["tahiti", "tikehau", "air", 55, 220, "Air Tahiti, most days"],
    ["tahiti", "fakarava", "air", 70, 235, "Air Tahiti, most days"],
    ["tahiti", "nukuhiva", "air", 220, 520, "Air Tahiti, a few flights per week, about 3 h 40 m"],
    ["tahiti", "tetiaroa", "air", 20, 330, "Air Tetiaroa, only for guests of The Brando (reported ≈ €600+ round-trip per person; confirm when booking)"],
    ["huahine", "raiatea", "air", 20, 100, "Air Tahiti"],
    ["huahine", "borabora", "air", 30, 115, "Air Tahiti"],
    ["raiatea", "borabora", "air", 20, 100, "Air Tahiti"],
    ["raiatea", "borabora", "boat", 105, 30, "Apetahi Express fast ferry (limited weekly schedule)"],
    ["raiatea", "tahaa", "boat", 30, 12, "Public shuttle boat or water taxi (resorts run private transfers, priced higher)"],
    ["raiatea", "maupiti", "air", 35, 110, "Air Tahiti, limited days"],
    ["borabora", "maupiti", "air", 20, 95, "Air Tahiti, limited days"],
    ["borabora", "maupiti", "boat", 120, 30, "Maupiti Express (a few sailings a week; can cancel in high swell)"],
    ["rangiroa", "tikehau", "air", 20, 110, "Air Tahiti, a few flights a week"],
    ["rangiroa", "fakarava", "air", 30, 125, "Air Tahiti, a few flights a week"]
  ];
  HM.BUFFER = { air: 90, ferry: 45, boat: 30 };     // check-in / boarding / bags
  HM.LAYOVER = { air: 120, ferry: 90, boat: 60 };   // connection wait (usually Papeete)
  HM.MODE_NAME = { air: "Flight", ferry: "Ferry", boat: "Boat" };

  HM.route = function (from, to, pref) {
    if (!from || !to || from === to) return null;
    const w = (e) => (pref === "value" ? e[4] * 10 + e[3] / 100 : e[3] + HM.BUFFER[e[2]]);
    const dist = {}, prev = {}, todo = new Set(Object.keys(HM.islands));
    todo.forEach((n) => (dist[n] = Infinity)); dist[from] = 0;
    while (todo.size) {
      let u = null; todo.forEach((n) => { if (u === null || dist[n] < dist[u]) u = n; });
      if (u === null || dist[u] === Infinity) break;
      todo.delete(u); if (u === to) break;
      HM.EDGES.forEach((e) => {
        const [a, b] = e; const v = a === u ? b : b === u ? a : null;
        if (!v || !todo.has(v)) return;
        const alt = dist[u] + w(e);
        if (alt < dist[v]) { dist[v] = alt; prev[v] = { u, e }; }
      });
    }
    if (dist[to] === Infinity) return null;
    const legs = []; let cur = to;
    while (cur !== from) { const p = prev[cur]; legs.unshift({ from: p.u, to: cur, mode: p.e[2], mins: p.e[3], pp: p.e[4], note: p.e[5] }); cur = p.u; }
    const tf = (HM.islands[from] || {}).transfer || 25, tt = (HM.islands[to] || {}).transfer || 25;
    let mins = tf + tt;
    legs.forEach((l, i) => { mins += l.mins + (i === 0 ? HM.BUFFER[l.mode] : HM.LAYOVER[l.mode]); });
    const pp = legs.reduce((s, l) => s + l.pp, 0);
    return { from, to, legs, mins, pp, transfers: tf + tt };
  };
  // Are there materially different options (so a Fastest / Cheapest toggle is worth showing)?
  HM.routeAlt = function (from, to) {
    const a = HM.route(from, to, "fast"), b = HM.route(from, to, "value");
    return a && b && (a.pp !== b.pp || a.mins !== b.mins) ? { fast: a, value: b } : null;
  };

  /* ---------- international gateway flights ----------
     Getting from the US mainland to Tahiti (PPT) — a fixed pair of long-haul legs via LAX, not
     part of the inter-island graph above. Rough 2025-26 per-person, one-way economy estimates;
     confirm actual fares when booking, they swing a lot by season and how far ahead you book. */
  HM.GATEWAYS = {
    phl: { code: "PHL", name: "Philadelphia (PHL)", legs: [
      ["PHL", "LAX", "air", 355, 220, "American or United, nonstop or one connection, ≈ 6 h in the air"],
      ["LAX", "PPT", "air", 500, 650, "Air Tahiti Nui or French Bee nonstop, ≈ 8h20m overnight, lands early morning"]
    ] },
    jfk: { code: "JFK", name: "New York (JFK)", legs: [
      ["JFK", "LAX", "air", 375, 230, "Delta, American or United nonstop transcontinental, ≈ 6.5 h"],
      ["LAX", "PPT", "air", 500, 650, "Air Tahiti Nui or French Bee nonstop, ≈ 8h20m overnight, lands early morning"]
    ] }
  };
  // dir "out": home → Papeete (Day 1); "back": Papeete → home (last day). Buffers reuse the same
  // check-in / connection constants as the inter-island graph, applied at the origin and at LAX.
  HM.gatewayRoute = function (code, dir) {
    const g = HM.GATEWAYS[code]; if (!g) return null;
    const raw = dir === "back" ? g.legs.slice().reverse() : g.legs;
    const legs = raw.map((l) => (dir === "back" ? { from: l[1], to: l[0], mode: l[2], mins: l[3], pp: l[4], note: l[5] } : { from: l[0], to: l[1], mode: l[2], mins: l[3], pp: l[4], note: l[5] }));
    let mins = 0; legs.forEach((l, i) => { mins += l.mins + (i === 0 ? HM.BUFFER[l.mode] : HM.LAYOVER[l.mode]); });
    const pp = legs.reduce((s, l) => s + l.pp, 0);
    return { legs, mins, pp, gateway: g.name };
  };

  /* ---------- combos (starter outlines) ---------- */
  const rep = (isl, n) => Array(n).fill(isl);
  /* The trip as actually booked: what's fixed (dates, islands, flight and ferry times), so every draft
     can be laid over it. Times are keyed by date so they stay on the right day even if a draft's start moves. */
  HM.BOOKED = {
    start: "2027-09-13",
    days: [].concat(rep("tahiti", 2), rep("moorea", 6), rep("rangiroa", 5), rep("tahiti", 2)),
    // free: hours left for activities once that day's flights, ferries and check-ins are done (other days get HM.FULL_DAY)
    times: {
      "2027-09-13": { note: "Land in Papeete at 4:00 AM", free: 6, why: "You land at 4:00 AM after the overnight flight. Rooms are rarely ready before 2–3 PM, so ask for early check-in, nap, and keep it light." },
      "2027-09-15": { note: "Ferry Papeete → Moorea", free: 8, why: "Morning ferry (about 45 min plus check-in and the drive to your hotel), so you have the afternoon on Moorea." },
      "2027-09-21": { note: "Ferry back to Papeete, then flight to Rangiroa", free: 4, why: "Ferry to Papeete, then the Air Tahiti flight. Expect to reach Rangiroa mid-afternoon, so only the late afternoon is free." },
      "2027-09-26": { note: "4:30 PM flight Rangiroa → Papeete", free: 3, also: "rangiroa", alsoHrs: 5, why: "Free on Rangiroa until about 2:30 PM (about 5 hours, good for a last snorkel or a morning dive), then the 4:30 PM flight. You land around 5:30 PM, which leaves the evening in Papeete." },
      "2027-09-27": { note: "10:30 PM flight home from Papeete", free: 9, why: "Last full day. Checkout is usually around noon, so ask for late checkout or a day room, and be at Faa'a airport by about 7:30 PM for the 10:30 PM flight." }
    }
  };
  HM.FULL_DAY = 12;   // hours: the same 720-minute day the itinerary meter uses
  HM.bookedDay = (idx) => (S.itin().start ? HM.BOOKED.times[HM.dayISO(idx)] || null : null);
  HM.freeHours = (idx) => { const b = HM.bookedDay(idx); return b ? b.free : HM.FULL_DAY; };
  /* Free activity time left on a day, split by island when a booked day spans two (the Sep 26 Rangiroa
     morning before the flight to Papeete). Travel isn't subtracted: the booked windows already leave it out. */
  HM.timeLeft = function (idx, island) {
    const d = S.itin().days[idx], b = HM.bookedDay(idx), isl = island || d.island;
    const actMins = (on) => d.items.reduce((s, x) => {
      if (x.t === "a") { const a = HM.getAct(x.id); return a && (on === null || a.island === on) ? s + HM.actMins(a) : s; }
      return on === null || on === d.island ? s + Math.round((x.hrs || 0) * 60) : s;
    }, 0);
    if (b && b.also && isl === b.also) { const used = actMins(b.also); return { cap: b.alsoHrs * 60, used, mins: b.alsoHrs * 60 - used }; }
    const cap = HM.freeHours(idx) * 60, used = b && b.also ? actMins(d.island) : actMins(null);
    return { cap, used, mins: cap - used };
  };
  HM.isBooked = (it) => it.start === HM.BOOKED.start && it.days.length === HM.BOOKED.days.length && it.days.every((d, i) => d.island === HM.BOOKED.days[i]);
  // lay the booked dates and islands over a draft; a day keeps its plans only if its island didn't change
  HM.applyBooked = function (it) {
    const old = it.days;
    it.start = HM.BOOKED.start; it.hub = true;
    it.days = HM.BOOKED.days.map((isl, i) => { const o = old[i]; return o && o.island === isl ? o : Object.assign(o || {}, blankDay(), { island: isl }); });
  };
  HM.COMBOS = [
    { id: "booked", name: "Our booked trip", blurb: "Sep 13–27, 2027: two nights in Papeete, six on Moorea, five on Rangiroa, then back to Papeete.", days: HM.BOOKED.days, booked: true },
    { id: "classic", name: "The Classic", blurb: "Papeete, six days on Moorea, eight in Bora Bora.", days: [].concat(rep("tahiti", 1), rep("moorea", 6), rep("borabora", 8), rep("tahiti", 1)) },
    { id: "loop", name: "Society Islands Loop", blurb: "Island-hop Moorea → Huahine → Raiatea → Taha'a → Bora Bora.", days: [].concat(rep("tahiti", 1), rep("moorea", 3), rep("huahine", 3), rep("raiatea", 2), rep("tahaa", 2), rep("borabora", 4), rep("tahiti", 1)) },
    { id: "reef", name: "Reef & Resort", blurb: "Dive-heavy atolls, then a Bora Bora finish.", days: [].concat(rep("tahiti", 1), rep("rangiroa", 4), rep("fakarava", 4), rep("tikehau", 2), rep("borabora", 4), rep("tahiti", 1)) },
    { id: "barefoot", name: "Barefoot & Budget-savvy", blurb: "Pensions, local food, and Maupiti's quiet lagoon.", days: [].concat(rep("tahiti", 1), rep("moorea", 4), rep("huahine", 4), rep("maupiti", 4), rep("borabora", 2), rep("tahiti", 1)) }
  ];

  /* ---------- persistent store ----------
     Multiple named itinerary drafts live side by side — e.g. "Grace's honeymoon" and "Daniel's
     honeymoon" built independently, then compared and combined into a joint plan by duplicating one
     and hand-editing it. Ratings are shared across every draft: they're your opinion of a place, not
     part of any one plan. Every draft and every day carries timestamps (itinsT / day.t / itin.mt /
     itin.dt) so two people's edits merge item-by-item (see js/merge.js), the same way ratings do.
     Timestamps are assigned centrally in S.save() by diffing against the last snapshot. Which draft
     you're currently viewing (S.active) is a per-device preference, not synced — so you and your
     partner can each be looking at a different draft on your own screens at the same time. */
  const KEY = "tiare-tide.honeymoon.v1";
  const ACTIVE_KEY = "tiare-tide.honeymoon.active";
  const MAIN_ID = "main";
  const blankDay = () => ({ island: null, lodging: null, items: [], pref: "fast", meals: {}, t: 0 });
  const blankItin = (name) => ({ name: name || "Untitled draft", days: HM.BOOKED.days.map((island) => Object.assign(blankDay(), { island })), start: HM.DEFAULT_START, hub: true, extras: 0, allow: { b: 25, l: 45, d: 90 }, gateway: "phl", mt: 0, dt: 0 });
  const defaults = () => ({ v: 5, ratings: {}, rT: {}, people: {}, pT: {}, duels: {}, dT: {}, itins: { [MAIN_ID]: blankItin("Our itinerary") }, itinsT: { [MAIN_ID]: 0 } });
  const S = (HM.store = { state: defaults(), snap: null, active: MAIN_ID });
  const dayKey = (d) => JSON.stringify([d.island, d.lodging, d.items, d.pref, d.meals]);
  const metaKey = (it) => JSON.stringify([it.name, it.start, it.hub, it.extras, it.allow, it.gateway]);
  const makeSnap = () => {
    const st = S.state, itins = {};
    Object.keys(st.itins).forEach((id) => { const it = st.itins[id]; itins[id] = { days: it.days.map(dayKey), len: it.days.length, meta: metaKey(it) }; });
    return { ratings: Object.assign({}, st.ratings), duels: Object.assign({}, st.duels), people: Object.assign({}, ...Object.keys(st.people || {}).map((id) => ({ [id]: JSON.stringify(st.people[id]) }))), ids: Object.keys(st.itins).sort(), itins };
  };
  S.rebuildSnap = () => (S.snap = makeSnap());
  // make sure S.active points at a draft that actually exists (falls back to "main", or recreates a blank one if every draft is gone)
  S.ensureActive = function () {
    if (!Object.keys(S.state.itins).length) { S.state.itins[MAIN_ID] = blankItin("Our itinerary"); S.state.itinsT[MAIN_ID] = Date.now(); }
    if (!S.state.itins[S.active]) S.active = S.state.itins[MAIN_ID] ? MAIN_ID : Object.keys(S.state.itins)[0];
    try { localStorage.setItem(ACTIVE_KEY, S.active); } catch (e) {}
  };
  S.itin = () => S.state.itins[S.active];

  S.load = function () {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.itin && !p.itins) {                        // migrate a single-itinerary save (v ≤ 3) to the multi-draft shape
          const it = p.itin;
          if (!p.v || p.v < 2) {                          // and, older still, the earliest 12-day / no-dates version
            while ((it.days || []).length < HM.DEFAULT_DAYS) (it.days = it.days || []).push(blankDay());
            if (!it.start) it.start = HM.DEFAULT_START;
            if (it.meals) it.extras = Number(it.meals) || 0;
          }
          p.itins = { [MAIN_ID]: Object.assign(blankItin("Our itinerary"), it, { name: "Our itinerary" }) };
          p.itinsT = { [MAIN_ID]: it.mt || it.dt || 1 };
          delete p.itin;
        }
        S.state = window.TTMerge ? window.TTMerge.normalize(p) : p;
      }
    } catch (e) {}
    try { S.active = localStorage.getItem(ACTIVE_KEY) || MAIN_ID; } catch (e) { S.active = MAIN_ID; }
    S.ensureActive();
    S.rebuildSnap();
  };
  S.persistLocal = function () { try { localStorage.setItem(KEY, JSON.stringify(S.state)); } catch (e) {} };
  // stamp whatever changed since the last snapshot, so the merge knows which side is newer for each item
  S.stamp = function () {
    const st = S.state, snap = S.snap || makeSnap(), now = Date.now();
    new Set([...Object.keys(st.ratings), ...Object.keys(snap.ratings)]).forEach((k) => { if ((st.ratings[k] || "") !== (snap.ratings[k] || "")) st.rT[k] = now; });
    new Set([...Object.keys(st.duels), ...Object.keys(snap.duels)]).forEach((k) => { if ((st.duels[k] || "") !== (snap.duels[k] || "")) st.dT[k] = now; });
    new Set([...Object.keys(st.people), ...Object.keys(snap.people)]).forEach((id) => { if ((st.people[id] ? JSON.stringify(st.people[id]) : "") !== (snap.people[id] || "")) st.pT[id] = now; });
    const curIds = Object.keys(st.itins);
    new Set([...curIds, ...snap.ids]).forEach((id) => { if (curIds.includes(id) !== snap.ids.includes(id)) st.itinsT[id] = now; });   // a draft appeared or disappeared
    curIds.forEach((id) => {
      const it = st.itins[id], sp = snap.itins[id]; if (!sp) return;   // brand new this cycle: already freshly timestamped at creation
      it.days.forEach((d, i) => { if (dayKey(d) !== sp.days[i]) d.t = now; });
      if (it.days.length !== sp.len) it.dt = now;
      if (metaKey(it) !== sp.meta) it.mt = now;
    });
    S.snap = makeSnap();
  };
  S.save = function () { S.stamp(); S.persistLocal(); if (S.onSave) S.onSave(); };
  // replace local state with a merged remote state (no stamping: it is not a local edit)
  S.adopt = function (state) {
    S.state = window.TTMerge ? window.TTMerge.normalize(state) : state;
    S.ensureActive(); S.rebuildSnap(); S.persistLocal();
  };
  // ratings are per person: stored as "<key>|<personId>"; getRating/rate read and write this device's person
  S.ratingOf = (key, pid) => (pid ? S.state.ratings[key + "|" + pid] || "" : "");
  S.getRating = (key) => S.ratingOf(key, HM.meId());
  S.rate = function (key, val) {  // toggles: same value again clears it
    const me = HM.meId(); if (!me) return "";
    const k = key + "|" + me;
    if (S.state.ratings[k] === val) delete S.state.ratings[k]; else S.state.ratings[k] = val;
    S.save(); return S.state.ratings[k] || "";
  };
  // { key: rating } for one person (this device's by default)
  S.ratingsOf = function (pid) {
    const out = {}, suffix = "|" + (pid === undefined ? HM.meId() : pid);
    Object.keys(S.state.ratings).forEach((k) => { if (k.endsWith(suffix)) out[k.slice(0, -suffix.length)] = S.state.ratings[k]; });
    return out;
  };
  S.uid = () => "i" + Math.random().toString(36).slice(2, 9);

  /* ---------- people ----------
     Each device remembers who's using it (localStorage, not synced); the list of people is shared.
     Every person gets a colour no-one else has: whoever joined first keeps theirs, a later clash
     (two devices adding people at the same moment) shows the next free colour instead. */
  const ME_KEY = "tiare-tide.me";
  HM.COLORS = ["#ee6a50", "#0c6e73", "#7a4fa0", "#c48a12", "#2e6d93", "#b0537a", "#2f6b4f", "#7d5a35"];
  const extraColor = (i) => `hsl(${Math.round((i * 137.508 + 20) % 360)} 48% 42%)`;
  HM.people = function () {
    const list = Object.keys(S.state.people).map((id) => Object.assign({ id }, S.state.people[id]));
    const used = new Set();
    list.sort((a, b) => (a.joined || 0) - (b.joined || 0) || (a.id < b.id ? -1 : 1)).forEach((p) => {
      let c = p.color && !used.has(p.color) ? p.color : HM.COLORS.find((x) => !used.has(x));
      for (let i = 0; !c || used.has(c); i++) c = extraColor(i);
      used.add((p.color = c));
    });
    return list;   // in joining order, so columns stay put
  };
  HM.person = (id) => (id && S.state.people[id] ? HM.people().find((p) => p.id === id) : null);
  HM.meId = () => { try { return localStorage.getItem(ME_KEY) || ""; } catch (e) { return ""; } };
  HM.me = () => HM.person(HM.meId());
  HM.setMe = (id) => { try { if (id) localStorage.setItem(ME_KEY, id); else localStorage.removeItem(ME_KEY); } catch (e) {} };
  HM.addPerson = function (name) {
    const id = "p" + Math.random().toString(36).slice(2, 9), used = HM.people().map((p) => p.color);
    let color = HM.COLORS.find((c) => !used.includes(c));
    for (let i = 0; !color || used.includes(color); i++) color = extraColor(i);
    S.state.people[id] = { name: name.trim().slice(0, 40), color, joined: Date.now() };
    S.save();
    return id;
  };
  // remove someone for everyone, ratings included
  HM.removePerson = function (id) {
    Object.keys(S.state.ratings).forEach((k) => { if (k.endsWith("|" + id)) delete S.state.ratings[k]; });
    Object.keys(S.state.duels).forEach((k) => { if (k.startsWith(id + "|")) delete S.state.duels[k]; });
    delete S.state.people[id];
    if (HM.meId() === id) HM.setMe("");
    S.save();
  };
  HM.initials = (name) => String(name || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  // ratings saved before the site knew who was who (no "|personId"): hand them to one person
  HM.legacyRatings = () => Object.keys(S.state.ratings).filter((k) => !k.includes("|"));
  HM.claimLegacy = function (pid) {
    const keys = HM.legacyRatings();
    keys.forEach((k) => { if (!S.state.ratings[k + "|" + pid]) S.state.ratings[k + "|" + pid] = S.state.ratings[k]; delete S.state.ratings[k]; });
    S.save();
    return keys.length;
  };
  /* ---------- Showdown: head-to-heads between two things one person rated the same ----------
     Stored as duels["<personId>|<keyA>~<keyB>"] = winning key (keyA < keyB). The ranking inside a
     rating level is an Elo replay of those picks in the order they were made. */
  const duelKey = (pid, a, b) => pid + "|" + (a < b ? a + "~" + b : b + "~" + a);
  HM.duel = (a, b, pid) => S.state.duels[duelKey(pid || HM.meId(), a, b)] || "";
  HM.setDuel = function (a, b, winner) {
    const k = duelKey(HM.meId(), a, b);
    if (winner) S.state.duels[k] = winner; else delete S.state.duels[k];
    S.save();
  };
  // keys: the items to rank (e.g. everything you loved). -> Map key -> { elo, w, l, n }
  HM.duelStats = function (keys, pid) {
    pid = pid || HM.meId();
    const set = new Set(keys), out = new Map(keys.map((k) => [k, { elo: 1000, w: 0, l: 0, n: 0 }]));
    const pre = pid + "|", st = S.state;
    Object.keys(st.duels).filter((k) => k.startsWith(pre)).sort((x, y) => (st.dT[x] || 0) - (st.dT[y] || 0)).forEach((k) => {
      const [a, b] = k.slice(pre.length).split("~"), win = st.duels[k];
      if (!set.has(a) || !set.has(b) || (win !== a && win !== b)) return;   // one of them was re-rated to another level since
      const W = out.get(win), L = out.get(win === a ? b : a);
      const exp = 1 / (1 + Math.pow(10, (L.elo - W.elo) / 400));
      W.elo += 32 * (1 - exp); L.elo -= 32 * (1 - exp);
      W.w++; L.l++; W.n++; L.n++;
    });
    return out;
  };
  // keys sorted best-first by this person's Showdown picks (untouched ones keep their order)
  HM.duelOrder = function (keys, pid) {
    const s = HM.duelStats(keys, pid);
    return keys.map((k, i) => [k, i]).sort((x, y) => s.get(y[0]).elo - s.get(x[0]).elo || x[1] - y[1]).map((x) => x[0]);
  };

  // love 2, like 1, pass −1, summed over everyone
  HM.SCORE = { love: 2, like: 1, dislike: -1 };
  HM.groupScore = (key) => HM.people().reduce((s, p) => s + (HM.SCORE[S.ratingOf(key, p.id)] || 0), 0);

  /* ---------- itinerary drafts: create, duplicate, rename, delete, switch ---------- */
  const commitDrafts = () => { S.save(); if (HM.ui && HM.ui.refreshNav) HM.ui.refreshNav(); document.dispatchEvent(new CustomEvent("hm:itin")); };
  HM.drafts = () => Object.keys(S.state.itins).map((id) => ({ id, name: S.state.itins[id].name }));
  // copyFromId set -> duplicate that draft's days/settings under a new name; omitted -> a fresh blank draft
  HM.newDraft = function (name, copyFromId) {
    const id = S.uid(), now = Date.now();
    const base = copyFromId && S.state.itins[copyFromId] ? JSON.parse(JSON.stringify(S.state.itins[copyFromId])) : blankItin();
    base.name = (name || "").trim() || "Untitled draft";
    base.mt = now; base.dt = now; base.days.forEach((d) => { d.t = now; });
    S.state.itins[id] = base; S.state.itinsT[id] = now;
    S.active = id; try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
    commitDrafts();
    return id;
  };
  HM.renameDraft = function (id, name) {
    const it = S.state.itins[id]; if (!it || !(name || "").trim()) return;
    it.name = name.trim(); commitDrafts();
  };
  HM.deleteDraft = function (id) {
    if (Object.keys(S.state.itins).length <= 1) return false;   // always keep at least one draft
    delete S.state.itins[id];
    if (S.active === id) S.active = Object.keys(S.state.itins)[0];
    commitDrafts();
    return true;
  };
  S.setActive = function (id) {
    if (!S.state.itins[id] || id === S.active) return;
    S.active = id; try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
    if (HM.ui && HM.ui.refreshNav) HM.ui.refreshNav();
    document.dispatchEvent(new CustomEvent("hm:itin"));
  };

  S.load();
  HM.blankDay = blankDay;

  /* ---------- season: which months does the trip cover? ---------- */
  HM.tripStart = () => { const d = new Date((S.itin().start || HM.DEFAULT_START) + "T12:00:00"); return isNaN(d) ? new Date(HM.DEFAULT_START + "T12:00:00") : d; };
  HM.tripEnd = () => { const d = HM.tripStart(); d.setDate(d.getDate() + Math.max(0, S.itin().days.length - 1)); return d; };
  HM.tripMonths = () => {
    const m = new Set(), d = HM.tripStart(), n = S.itin().days.length;
    for (let i = 0; i < n; i++) { m.add(d.getMonth() + 1); d.setDate(d.getDate() + 1); }
    return m;
  };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  HM.moLabel = (mo) => { const [a, b] = String(mo).split("-").map(Number); return b && b !== a ? MON[a - 1] + "–" + MON[b - 1] : MON[a - 1]; };
  // "in" if the activity's months overlap the trip, "out" if not, "" if year-round
  HM.season = function (mo) {
    if (!mo) return "";
    const [a, b0] = String(mo).split("-").map(Number), b = b0 || a, months = HM.tripMonths();
    const hit = [...months].some((m) => (a <= b ? m >= a && m <= b : m >= a || m <= b));
    return hit ? "in" : "out";
  };
  HM.fmtDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  HM.tripRangeLabel = () => HM.fmtDate(HM.tripStart()) + " – " + HM.fmtDate(HM.tripEnd()) + ", " + HM.tripEnd().getFullYear();

  /* ---------- where is something already planned? ---------- */
  HM.placedDays = function (kind, id) {
    const out = [];
    S.itin().days.forEach((d, i) => {
      if (kind === "a" && d.items.some((x) => x.t === "a" && x.id === id)) out.push(i + 1);
      else if (kind === "e" && d.meals && Object.values(d.meals).some((m) => m && m.r === id)) out.push(i + 1);
      else if (kind === "s" && d.lodging === id) out.push(i + 1);
    });
    return out;
  };
  HM.placedLabel = (days, kind) => {
    if (!days.length) return "";
    const list = days.length > 3 ? days.slice(0, 3).join(", ") + " +" + (days.length - 3) : days.join(", ");
    return (kind === "s" ? "Booked: Day " : "On Day ") + list;
  };

  /* ---------- trip math ---------- */
  // itin: pass another draft's object to cost it out without switching the active one (used to compare drafts)
  HM.calcTrip = function (itin) {
    const it = itin || S.itin(), out = { days: [], totals: { act: 0, travel: 0, stay: 0, meals: 0, extras: 0, intl: 0, all: 0 }, daysOn: {}, route: [] };
    let prev = null;
    it.days.forEach((d, idx) => {
      const day = { idx, island: d.island, travel: null, depart: null, gwOut: null, gwBack: null, items: [], lodging: null, mins: 0, costs: { act: 0, travel: 0, stay: 0, meals: 0, intl: 0 }, meals: {} };
      if (d.island) {
        const from = prev || (it.hub ? "tahiti" : null);
        if (from && from !== d.island) {
          day.travel = HM.route(from, d.island, d.pref || "fast");
          day.alt = HM.routeAlt(from, d.island);
        }
        if (prev !== d.island) out.route.push(d.island);
        prev = d.island;
        out.daysOn[d.island] = (out.daysOn[d.island] || 0) + 1;
      }
      if (it.hub && idx === it.days.length - 1 && prev && prev !== "tahiti") {
        day.depart = HM.route(prev, "tahiti", d.pref || "fast");
      }
      // international gateway flights — home ⇄ Papeete, on top of any inter-island leg above
      if (it.hub && it.gateway && idx === 0) day.gwOut = HM.gatewayRoute(it.gateway, "out");
      if (it.hub && it.gateway && idx === it.days.length - 1) day.gwBack = HM.gatewayRoute(it.gateway, "back");
      if (day.travel) { day.mins += day.travel.mins; day.costs.travel += day.travel.pp * 2; }
      if (day.depart) { day.mins += day.depart.mins; day.costs.travel += day.depart.pp * 2; }
      if (day.gwOut) { day.mins += day.gwOut.mins; day.costs.intl += day.gwOut.pp * 2; }
      if (day.gwBack) { day.mins += day.gwBack.mins; day.costs.intl += day.gwBack.pp * 2; }
      d.items.forEach((item) => {
        if (item.t === "a") {
          const a = HM.getAct(item.id); if (!a) return;
          const m = HM.actMins(a), c = a.pp * 2;
          day.items.push({ uid: item.uid, t: "a", a, mins: m, cost: c }); day.mins += m; day.costs.act += c;
        } else {
          const m = Math.round((item.hrs || 0) * 60), c = Number(item.cost) || 0;
          day.items.push({ uid: item.uid, t: "c", name: item.name, hrs: item.hrs, mins: m, cost: c, note: item.note || "" }); day.mins += m; day.costs.act += c;
        }
      });
      if (d.lodging) { const s = HM.getStay(d.lodging); if (s) { day.lodging = s; day.costs.stay += s.ppn; } }

      /* meals: hotel-included meals are assumed eaten at the hotel (breakfast comes from LAST night's hotel;
         lunch and dinner from tonight's), otherwise a chosen restaurant, otherwise the unplanned-meal allowance. */
      const lastNight = idx > 0 ? HM.getStay(it.days[idx - 1].lodging) : null;
      HM.MEALS.forEach(({ k }) => {
        const host = k === "b" ? lastNight : day.lodging, chosen = (d.meals || {})[k];
        let m;
        if (chosen && chosen.r && HM.getEat(chosen.r)) { const e = HM.getEat(chosen.r); m = { kind: "eat", e, cost: e.pp * 2, override: !!(host && host.meals.includes(k)) }; }
        else if (host && host.meals.includes(k) && !(chosen && (chosen.out || chosen.skip))) m = { kind: "hotel", host, cost: 0 };
        else if (chosen && chosen.skip) m = { kind: "skip", cost: 0 };
        else if (!d.island) m = { kind: "none", cost: 0 };
        else m = { kind: chosen && chosen.out ? "out" : "open", cost: Number(it.allow[k]) || 0, hostHas: !!(host && host.meals.includes(k)) };
        day.meals[k] = m; day.costs.meals += m.cost;
      });
      day.cost = day.costs.act + day.costs.travel + day.costs.stay + day.costs.meals + day.costs.intl + (d.island ? Number(it.extras) || 0 : 0);
      out.totals.act += day.costs.act; out.totals.travel += day.costs.travel; out.totals.stay += day.costs.stay; out.totals.meals += day.costs.meals; out.totals.intl += day.costs.intl;
      if (d.island) out.totals.extras += Number(it.extras) || 0;
      out.days.push(day);
    });
    out.totals.all = out.totals.act + out.totals.travel + out.totals.stay + out.totals.meals + out.totals.extras + out.totals.intl;
    return out;
  };
  HM.dayISO = function (idx) {
    const d = HM.tripStart(); d.setDate(d.getDate() + idx);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  HM.dayDate = function (idx) {
    const d = HM.tripStart(); if (!S.itin().start) return null;
    d.setDate(d.getDate() + idx);
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };
})();
