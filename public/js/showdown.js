/* Showdown: two things this person rated the same go head to head; each pick feeds an Elo ranking
   inside that rating level (HM.duelStats in js/core.js). Mostly showmanship. */
(function () {
  const HM = window.HM, UI = HM.ui, S = HM.store, esc = HM.esc;
  UI.header("showdown");
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const F = { kind: "a", level: "love" };
  try { Object.assign(F, JSON.parse(localStorage.getItem("tiare-tide.showdown") || "{}")); } catch (e) {}
  const KINDS = [["a", "Activities"], ["s", "Stays"], ["r", "Restaurants"], ["i", "Islands"]];
  const LEVELS = [["love", "Loved"], ["like", "Liked"]];
  const KIND_PLURAL = { a: "activities", s: "stays", r: "restaurants", i: "islands" };
  const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

  const INTRO = [
    "In the red corner, all the way from {ia}… <b>{A}</b>! And in the blue corner, from {ib}… <b>{B}</b>!",
    "Two {lvl} contenders enter. Only one leaves with your heart.",
    "Ladies and gentlemen, tonight's main event: <b>{A}</b> versus <b>{B}</b>!",
    "No draws. No refunds. Pick your champion.",
    "The crowd is on its feet. <b>{A}</b> or <b>{B}</b>: who wants it more?",
    "Both of them got a {heart} from you. That ends now.",
    "Gloves on. Sunscreen on. Let's get ready to rumble!",
  ];
  const WIN = [
    "<b>{W}</b> takes it!", "And the winner, by unanimous decision… <b>{W}</b>!", "<b>{L}</b> never saw it coming.",
    "Flawless victory: <b>{W}</b>.", "<b>{W}</b> lands the knockout blow!", "Down goes <b>{L}</b>! Down goes <b>{L}</b>!",
    "The judges have spoken: <b>{W}</b>.", "<b>{L}</b> is heading back to the hotel bar.",
  ];
  const STAMP = ["K.O.!", "Winner!", "Victory!", "Boom!", "Flawless!"];
  const SKIP = ["Too close to call! We'll book a rematch.", "Split decision. The crowd demands a rematch.", "Both still standing. Let's come back to these two."];

  /* ---------- the fighters ---------- */
  function fighter(key) {
    const kind = key[0], id = key.slice(2);
    if (kind === "i") { const i = HM.islands[id]; return i && { key, kind, name: i.name, isl: i, blurb: i.tagline, href: "island.html?i=" + id }; }
    const x = kind === "a" ? HM.getAct(id) : kind === "s" ? HM.getStay(id) : HM.getEat(id);
    return x && { key, kind, name: x.name, isl: HM.islands[x.island], item: x, blurb: x.desc, href: "island.html?i=" + x.island + (kind === "s" ? "#stay" : kind === "r" ? "#eat" : "") };
  }
  // tale of the tape: [label, display, number to compare (or null), lower wins?]
  function tape(f) {
    const x = f.item;
    if (f.kind === "a") return [["Price", x.pp ? HM.money(x.pp) + " pp" : "Free", x.pp, true], ["Time", HM.durHours(x.dur), null], ["Crowd-pleaser", `<span class="dots">${UI.dots(x.pop)}</span>`, x.pop, false], ["Style", esc(HM.TIERS[x.tier] || ""), null]];
    if (f.kind === "s") return [["Per night", HM.money(x.ppn), x.ppn, true], ["Type", esc(x.type), null], ["Where", esc(x.where || f.isl.name), null]];
    if (f.kind === "r") return [["Per person", HM.money(x.pp), x.pp, true], ["Type", esc(x.type), null], ["Serves", esc(HM.mealList(x.meals).join(", ") || "—"), null]];
    const i = f.isl;
    return [["Daily spend", esc(HM.COST_LABELS[i.cost]), i.cost, true], ["Vibe", esc(i.vibe), null], ["Pace", esc(i.pace), null], ["Terrain", esc(i.terrain), null]];
  }

  const keysFor = (kind, level) => {
    const mine = S.ratingsOf();
    return Object.keys(mine).filter((k) => k[0] === kind && mine[k] === level && fighter(k));
  };

  /* ---------- matchmaking: the least-tested fighter against its closest-ranked unsettled rival ---------- */
  const skipped = new Set(), history = [];
  let bout = null, busy = false, round = 0, shown = "", introHtml = "", streak = { key: "", n: 0 };
  const pairId = (a, b) => (a < b ? a + "~" + b : b + "~" + a);
  function nextBout(keys) {
    const stats = HM.duelStats(keys);
    const open = (a, b) => !HM.duel(a, b) && !skipped.has(pairId(a, b));
    const order = keys.slice().sort((x, y) => stats.get(x).n - stats.get(y).n || Math.random() - 0.5);
    for (const a of order) {
      const rivals = keys.filter((b) => b !== a && open(a, b)).sort((x, y) => Math.abs(stats.get(x).elo - stats.get(a).elo) - Math.abs(stats.get(y).elo - stats.get(a).elo));
      if (rivals.length) { const b = pickOne(rivals.slice(0, 3)); return Math.random() < 0.5 ? [a, b] : [b, a]; }
    }
    if (skipped.size) { skipped.clear(); return nextBout(keys); }   // only rematches left: bring them back
    return null;
  }
  const settled = (keys) => { let n = 0; for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) if (HM.duel(keys[i], keys[j])) n++; return n; };

  /* ---------- rendering ---------- */
  const arena = document.getElementById("arena");
  function card(f, side) {
    const t = tape(f), rival = fighter(bout[side === "red" ? 1 : 0]), rt = tape(rival);
    const rows = t.map((r, i) => {
      const o = rt[i], edge = r[2] != null && o && o[2] != null && r[2] !== o[2] && (r[3] ? r[2] < o[2] : r[2] > o[2]);
      return `<div class="tp-row"><span>${r[0]}</span><b>${r[1]}${edge ? ' <i class="edge" title="Has the edge">edge</i>' : ""}</b></div>`;
    }).join("");
    const others = UI.others(f.key);
    return `<button type="button" class="sd-card ${side}" data-key="${esc(f.key)}" aria-label="Pick ${esc(f.name)}">
      <span class="corner">${side === "red" ? "Red corner" : "Blue corner"}</span>
      <div class="sd-art">${UI.art(f.isl, { noPalms: f.kind !== "i" })}<span class="sd-from">${esc(f.kind === "i" ? f.isl.group : f.isl.name)}</span></div>
      <div class="sd-body"><h3>${esc(f.name)}</h3><p class="sd-blurb">${esc(f.blurb || "")}</p>
        <div class="tape">${rows}</div>
        ${others ? `<p class="sd-others">Partner's take <span class="voters">${others}</span></p>` : ""}
        <span class="sd-cta">Pick ${esc(f.name.length > 26 ? "this one" : f.name)}</span></div>
      <span class="stamp" aria-hidden="true"></span><span class="crown" aria-hidden="true">👑</span>
    </button>`;
  }

  function render() {
    const keys = keysFor(F.kind, F.level), lvlWord = F.level === "love" ? "Loved" : "Liked";
    drawControls();
    if (!HM.me()) {
      arena.innerHTML = `<div class="sd-empty"><h3>Who's stepping into the ring?</h3><p>Showdowns use your own ratings, so pick your name first.</p><p><button class="btn primary" type="button" onclick="HM.ui.who()">Pick your name</button></p></div>`;
      board(keys); return;
    }
    if (keys.length < 2) {
      arena.innerHTML = `<div class="sd-empty"><h3>Not enough contenders</h3><p>You need at least two ${lvlWord.toLowerCase()} ${KIND_PLURAL[F.kind]} for a showdown${keys.length ? ` (you have one)` : ""}. Rate a few more on the <a href="index.html">islands</a>, or try another weight class above.</p></div>`;
      bout = null; board(keys); return;
    }
    bout = bout && keys.includes(bout[0]) && keys.includes(bout[1]) && !HM.duel(bout[0], bout[1]) ? bout : nextBout(keys);
    const total = (keys.length * (keys.length - 1)) / 2, done = settled(keys);
    if (!bout) {
      const champ = fighter(HM.duelOrder(keys)[0]);
      arena.innerHTML = `<div class="sd-empty champ"><div class="belt">🏆</div><p class="eyebrow">Undisputed champion</p><h3>${esc(champ.name)}</h3><p>${total === 1 ? "The only match-up" : `All ${total} match-ups`} between your ${lvlWord.toLowerCase()} ${KIND_PLURAL[F.kind]} ${total === 1 ? "is" : "are"} settled. Rate something new and the tournament reopens.</p></div>`;
      board(keys); return;
    }
    const fresh = shown !== pairId(bout[0], bout[1]);   // a sync re-render of the same bout keeps its round and intro
    if (fresh) { round++; shown = pairId(bout[0], bout[1]); }
    const A = fighter(bout[0]), B = fighter(bout[1]);
    const intro = fresh || !introHtml ? (introHtml = fill(pickOne(INTRO), { A: esc(A.name), B: esc(B.name), ia: esc(A.isl.name), ib: esc(B.isl.name), lvl: lvlWord.toLowerCase(), heart: F.level === "love" ? "heart" : "thumbs-up" })) : introHtml;
    arena.innerHTML = `<div class="sd-top"><span class="sd-round">Round ${round}</span><span class="sd-progress"><i style="width:${Math.round((done / total) * 100)}%"></i></span><span class="sd-count">${done} of ${total} settled</span></div>
      <p class="sd-mc" id="sd-mc">${intro}</p>
      <div class="sd-ring${calm || !fresh ? "" : " enter"}">${card(A, "red")}<div class="sd-vs"><span>VS</span></div>${card(B, "blue")}</div>
      <div class="sd-foot"><button type="button" class="btn ghost sm" id="sd-skip">Too close to call</button>${history.length ? `<button type="button" class="linkbtn" id="sd-undo">Undo last pick</button>` : ""}<span class="sd-keys">Tip: ← and → keys pick, ↓ skips</span></div>`;
    board(keys);
  }

  function drawControls() {
    const mine = S.ratingsOf(), count = (kind, level) => Object.keys(mine).filter((k) => k[0] === kind && mine[k] === level).length;
    document.getElementById("f-kind").innerHTML = KINDS.map(([v, l]) => `<button type="button" data-kind="${v}" aria-pressed="${F.kind === v}">${l} <small>${count(v, F.level)}</small></button>`).join("");
    document.getElementById("f-level").innerHTML = LEVELS.map(([v, l]) => `<button type="button" data-level="${v}" aria-pressed="${F.level === v}">${v === "love" ? UI.icons.heart : UI.icons.up}${l}</button>`).join("");
  }

  function board(keys) {
    const el = document.getElementById("board");
    if (keys.length < 2) { el.innerHTML = ""; return; }
    const stats = HM.duelStats(keys), order = HM.duelOrder(keys), medal = ["🥇", "🥈", "🥉"];
    el.innerHTML = `<h3>Your ${F.level === "love" ? "loved" : "liked"} ${KIND_PLURAL[F.kind]}, ranked</h3><ol class="sd-rank">${order.map((k, i) => {
      const f = fighter(k), s = stats.get(k);
      return `<li class="${s.n ? "" : "untested"}"><span class="pos">${s.n ? medal[i] || i + 1 : "–"}</span><a href="${f.href}">${esc(f.name)}</a><small>${f.kind === "i" ? "" : esc(f.isl.name)}</small><span class="wl">${s.n ? `${s.w}–${s.l}` : "unfought"}</span></li>`;
    }).join("")}</ol>`;
  }

  /* ---------- the big moment ---------- */
  function confetti(card) {
    if (calm) return;
    const box = document.createElement("div"); box.className = "confetti"; box.setAttribute("aria-hidden", "true");
    const colors = ["#f2b84b", "#ee6a50", "#12938f", "#ffffff", "#7fd6cf"];
    for (let i = 0; i < 46; i++) {
      const p = document.createElement("i");
      p.style.cssText = `left:${50 + (Math.random() - 0.5) * 30}%;background:${pickOne(colors)};--dx:${(Math.random() - 0.5) * 520}px;--dy:${-140 - Math.random() * 260}px;--r:${Math.random() * 900 - 450}deg;animation-delay:${Math.random() * 80}ms`;
      box.appendChild(p);
    }
    card.appendChild(box);
  }
  function choose(winKey) {
    if (!bout || busy) return;
    busy = true;
    const [a, b] = bout, loseKey = winKey === a ? b : a, W = fighter(winKey), L = fighter(loseKey);
    HM.setDuel(a, b, winKey);
    history.push([a, b]);
    streak = streak.key === winKey ? { key: winKey, n: streak.n + 1 } : { key: winKey, n: 1 };
    const cards = [...arena.querySelectorAll(".sd-card")], wEl = cards.find((c) => c.dataset.key === winKey), lEl = cards.find((c) => c.dataset.key === loseKey);
    arena.querySelector(".sd-ring").classList.remove("enter");
    wEl.classList.add("win"); lEl.classList.add("lose");
    wEl.querySelector(".stamp").textContent = streak.n >= 3 ? "On fire!" : pickOne(STAMP);
    confetti(wEl);
    // what did the other person pick for this same pair?
    const partner = HM.people().find((p) => p.id !== HM.meId() && HM.duel(a, b, p.id));
    const p = partner ? HM.duel(a, b, partner.id) : "";
    let line = fill(pickOne(WIN), { W: esc(W.name), L: esc(L.name) });
    if (streak.n >= 2) line += ` <span class="sd-streak">${streak.n} wins in a row!</span>`;
    if (partner) line += ` <span class="sd-partner">${esc(partner.name)} ${p === winKey ? "agrees 🤝" : "went the other way 👀"}</span>`;
    document.getElementById("sd-mc").innerHTML = line;
    arena.querySelectorAll(".sd-foot button").forEach((x) => (x.disabled = true));
    setTimeout(() => { busy = false; bout = null; render(); }, calm ? 900 : 1900);
  }
  function skip() {
    if (!bout || busy) return;
    busy = true;
    skipped.add(pairId(bout[0], bout[1]));
    document.getElementById("sd-mc").textContent = pickOne(SKIP);
    arena.querySelector(".sd-ring").classList.add("draw");
    setTimeout(() => { busy = false; bout = null; render(); }, calm ? 500 : 1100);
  }
  function undo() {
    const last = history.pop(); if (!last || busy) return;
    HM.setDuel(last[0], last[1], "");
    bout = last; round = Math.max(0, round - 1); shown = ""; streak = { key: "", n: 0 };
    render(); UI.toast("Rematch! That pick was taken back.");
  }

  document.addEventListener("click", (e) => {
    const k = e.target.closest("[data-kind]"), l = e.target.closest("[data-level]");
    if (k || l) {
      if (k) F.kind = k.dataset.kind; else F.level = l.dataset.level;
      try { localStorage.setItem("tiare-tide.showdown", JSON.stringify(F)); } catch (err) {}
      bout = null; round = 0; shown = ""; streak = { key: "", n: 0 }; history.length = 0; skipped.clear(); render(); return;
    }
    if (e.target.closest("#sd-skip")) return skip();
    if (e.target.closest("#sd-undo")) return undo();
    if (e.target.closest(".sd-card a")) return;
    const c = e.target.closest(".sd-card"); if (c) choose(c.dataset.key);
  });
  document.addEventListener("keydown", (e) => {
    if (!bout || document.querySelector("dialog[open]") || /input|select|textarea/i.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); choose(bout[0]); }
    else if (e.key === "ArrowRight") { e.preventDefault(); choose(bout[1]); }
    else if (e.key === "ArrowDown") { e.preventDefault(); skip(); }
  });
  document.addEventListener("hm:sync", () => { if (!busy) render(); });
  render();
})();
