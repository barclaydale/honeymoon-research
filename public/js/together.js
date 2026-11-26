/* Together: everything anyone has rated, one column per person, ranked by the group's votes. */
(function () {
  const HM = window.HM, UI = HM.ui, S = HM.store, esc = HM.esc;
  UI.header("together");
  const F = { show: "anyone", kind: "", isl: "" };
  const SHOW = [["anyone", "Anyone rated"], ["match", "We both like"], ["split", "We disagree"], ["todo", "My turn"], ["all", "Everything"]];
  const KINDS = [["", "All"], ["i", "Islands"], ["a", "Activities"], ["s", "Stays"], ["r", "Restaurants"]];
  const KIND_WORD = { i: "Island", a: "Activity", s: "Stay", r: "Restaurant" };
  const icon = { love: "heart", like: "up", dislike: "down" };
  const WORD = { love: "loves it", like: "likes it", dislike: "would pass" };

  const seg = (id, opts, key) => {
    const el = document.getElementById(id);
    const draw = () => (el.innerHTML = opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${F[key] === v}">${l}</button>`).join(""));
    el.onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; F[key] = b.dataset.v; draw(); render(); };
    draw();
  };
  seg("f-show", SHOW, "show");
  seg("f-kind", KINDS, "kind");
  const islEl = document.getElementById("f-isl");
  islEl.innerHTML = `<option value="">All islands</option>` + HM.order.map((id) => `<option value="${id}">${esc(HM.islands[id].name)}</option>`).join("");
  islEl.onchange = () => { F.isl = islEl.value; render(); };

  // every rateable thing, as { key, kind, name, island, href }
  const ITEMS = [].concat(
    HM.order.map((id) => ({ key: "i:" + id, kind: "i", name: HM.islands[id].name, island: id, href: "island.html?i=" + id })),
    Object.values(HM.acts).map((a) => ({ key: "a:" + a.id, kind: "a", name: a.name, island: a.island, href: "island.html?i=" + a.island })),
    Object.values(HM.stays).map((s) => ({ key: "s:" + s.id, kind: "s", name: s.name, island: s.island, href: "island.html?i=" + s.island + "#stay" })),
    Object.values(HM.eats).map((e) => ({ key: "r:" + e.id, kind: "r", name: e.name, island: e.island, href: "island.html?i=" + e.island + "#eat" }))
  );
  const keen = (r) => r === "love" || r === "like";

  function render() {
    const people = HM.people(), me = HM.meId();
    const pool = ITEMS.filter((x) => (!F.kind || x.kind === F.kind) && (!F.isl || x.island === F.isl));

    document.getElementById("people").innerHTML = people.length ? people.map((p) => {
      const mine = pool.filter((x) => S.ratingOf(x.key, p.id)), loves = mine.filter((x) => S.ratingOf(x.key, p.id) === "love").length;
      return `<div class="pcard"><span class="av" style="background:${esc(p.color)}">${esc(HM.initials(p.name))}</span><div><b>${esc(p.name)}${p.id === me ? " (you)" : ""}</b><small>${mine.length} rated · ${loves} loved</small></div><button type="button" class="pcard-x" data-remove="${esc(p.id)}" title="Remove ${esc(p.name)}" aria-label="Remove ${esc(p.name)}">×</button></div>`;
    }).join("") + (people.length < 2 ? `<p class="sub tg-hint">Waiting on your partner: once they open the site, enter the trip code and add their name, their votes show up here next to yours.</p>` : "")
      : `<p class="sub">No-one has added their name yet. <button class="linkbtn" type="button" onclick="HM.ui.who()">Add your name</button> to start rating.</p>`;

    const rows = pool.filter((x) => {
      const rs = people.map((p) => S.ratingOf(x.key, p.id)), any = rs.some(Boolean);
      if (F.show === "anyone") return any;
      if (F.show === "match") return people.length > 1 && rs.every(keen);
      if (F.show === "split") return rs.some(keen) && rs.includes("dislike");
      if (F.show === "todo") return me && !S.getRating(x.key) && people.some((p) => p.id !== me && S.ratingOf(x.key, p.id));
      return true;
    }).sort((a, b) => HM.groupScore(b.key) - HM.groupScore(a.key) || a.name.localeCompare(b.name));

    const board = document.getElementById("board");
    if (!rows.length) {
      const msg = { match: ["Nothing you both like yet", "Keep rating: anything you both love or like lands here."], split: ["No disagreements", "Nothing where one of you is keen and the other would pass."], todo: ["You're all caught up", "You've rated everything your partner has."] }[F.show] || ["No ratings yet", `Open an <a href="index.html">island</a> and tap the heart or thumbs on anything that catches your eye.`];
      board.innerHTML = `<div class="empty"><h3>${msg[0]}</h3><p>${msg[1]}</p></div>`;
      return;
    }
    board.innerHTML = `<table><thead><tr><th>#</th><th>What</th>${people.map((p) => `<th class="p" title="${esc(p.name)}"><span class="av sm" style="background:${esc(p.color)}">${esc(HM.initials(p.name))}</span></th>`).join("")}<th class="p">Score</th>${me ? "<th>Your vote</th>" : ""}</tr></thead><tbody>${rows.map((x, i) => {
      const sc = HM.groupScore(x.key);
      return `<tr><td>${i + 1}</td><td class="name"><a href="${x.href}"><b>${esc(x.name)}</b></a><small>${KIND_WORD[x.kind]}${x.kind !== "i" ? " · " + esc(HM.islands[x.island].name) : ""}</small></td>
        ${people.map((p) => { const r = S.ratingOf(x.key, p.id); return `<td class="p"><span class="vdot ${r}" title="${esc(p.name)}: ${r ? WORD[r] : "not rated"}">${r ? UI.icons[icon[r]] : "·"}</span></td>`; }).join("")}
        <td class="p score${sc < 0 ? " neg" : ""}">${sc > 0 ? "+" + sc : sc}</td>${me ? `<td>${UI.rate(x.key, false)}</td>` : ""}</tr>`;
    }).join("")}</tbody></table>`;
  }

  document.addEventListener("click", (e) => {
    const x = e.target.closest("[data-remove]"); if (!x) return;
    const p = HM.person(x.dataset.remove); if (!p) return;
    const n = Object.keys(S.ratingsOf(p.id)).length;
    if (!confirm(`Remove ${p.name}${p.id === HM.meId() ? " (you)" : ""} for everyone? Their ${n} rating${n === 1 ? "" : "s"} will be deleted. Itinerary drafts aren't affected.`)) return;
    HM.removePerson(p.id); UI.toast(`Removed ${p.name}`); UI.refreshNav(); render();
  });
  render();
  document.addEventListener("hm:rating", () => setTimeout(render, 180));
  document.addEventListener("hm:sync", render);
})();
