import { Alg } from "./entry.js";
import { DATA } from "./data.js?v=11";

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------------ storage */
const SEED = ["Aa", "Ab", "F", "Gd", "Ra", "Rb", "T", "H", "Ua", "Ub", "Z"];
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const store = load("ll-learned", null) || Object.fromEntries(SEED.map((id) => [id, true]));
const save = () => localStorage.setItem("ll-learned", JSON.stringify(store));
const pstore = load("ll-practice", {}); // { id: { g, m, t, c } }
const savePractice = () => localStorage.setItem("ll-practice", JSON.stringify(pstore));
const prefs = Object.assign({ speed: 1, loop: false, focus: false, tab: "pll", learnTab: "pll", view: "compact", cur: { pll: 0, oll: 0 }, pset: "pll", plearned: true, pweak: false }, load("ll-prefs", {}));
if (!["compact", "cards", "list"].includes(prefs.view)) prefs.view = "compact";
prefs.cur = Object.assign({ pll: 0, oll: 0 }, prefs.cur);
const savePrefs = () => localStorage.setItem("ll-prefs", JSON.stringify(prefs));

/* ------------------------------------------------------------------ helpers */
const pretty = (alg) => alg.replace(/'/g, "′");
const fullAlg = (c) => c.alg + (c.auf ? " " + c.auf : "");
/* Some algs (Aa, Ab, Ja, V, E) leave the whole cube rotated (they start with x or contain y).
   REGRIP[id] is the rotation that brings it back to yellow-top / green-front, computed at startup,
   so every animation ends solved AND in the base orientation. */
const REGRIP = {};
/* M2 is flicked upward (front of the middle slice goes up), so it is animated as M2'.
   A half turn ends in the same place either way; the alg viewers still show "M2". */
const upM2 = (a) => a.replace(/(^|[\s(])M2(?=[\s)]|$)/g, "$1M2'");
const playAlg = (c) => upM2(fullAlg(c)) + (REGRIP[c.id] ? " " + REGRIP[c.id] : "");
const tailCount = (c) => (c.auf ? 1 : 0) + (REGRIP[c.id] ? 1 : 0);
const setupMoves = (c) => c.setup.replace(/^z2\s*/, ""); // shown for a cube already held yellow-up
const oneIn = (c) => Math.round(c.den / c.n);
const pct = (x) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)}%`;
const shortName = (c) => (c.num ? String(c.num) : c.id);
const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);

const READ = {
  pll: "The picture is the top face seen from above, with the side stickers around the edge. Headlights are two matching corner stickers with a different color between them. A bar is three matching stickers on one side. A block is two matching stickers next to each other.",
  oll: "The picture is the top face seen from above. Yellow squares are stickers already facing up; the yellow bars around the edge are yellow stickers facing sideways. Look only for the yellow pattern.",
};
const CUBE = ["var(--c-green)", "var(--c-blue)", "var(--c-red)", "var(--c-orange)", "var(--c-yellow)"];
const PLL_GROUP_COLOR = { "Edges only": "var(--c-green)", "Adjacent corner swap": "var(--c-blue)", "Diagonal corner swap": "var(--c-red)", "G perms": "var(--c-orange)" };

/* thumbnails: cube plastic tile, top color (yellow) drawn yellow */
const COLORS = { Y: "#ffd500", G: "#009b48", O: "#ff5800", B: "#0046ad", R: "#c41e3a" };
function thumb(c, ollMode) {
  const rows = c.grid.split(";").map((r) => r.split(","));
  let out = `<svg class="thumb" viewBox="0 0 50 50" role="img" aria-label="${esc(c.name)} pattern"><rect width="50" height="50" rx="8" fill="var(--plastic)"/>`;
  rows.forEach((row, y) => row.forEach((col, x) => {
    const side = x === 0 || y === 0 || x === 4 || y === 4;
    if ((x === 0 || x === 4) && (y === 0 || y === 4)) return;
    if (side && !col) return;
    const fill = ollMode ? (col === "Y" ? COLORS.Y : side ? null : "var(--plastic-2)") : COLORS[col];
    if (!fill) return;
    const w = side ? (x === 0 || x === 4 ? [4, 10.5] : [10.5, 4]) : [10.5, 10.5];
    const px = x === 0 ? 3 : x === 4 ? 43 : 8.5 + (x - 1) * 11.25;
    const py = y === 0 ? 3 : y === 4 ? 43 : 8.5 + (y - 1) * 11.25;
    out += `<rect x="${px}" y="${py}" width="${w[0]}" height="${w[1]}" rx="${side ? 1.3 : 2}" fill="${fill}"/>`;
  }));
  return out + "</svg>";
}

/* ------------------------------------------------------------------ state */
let tab = ["pll", "oll"].includes(prefs.tab) ? prefs.tab : (prefs.tab === "practice" || prefs.tab === "notation" ? prefs.tab : "pll");
let learnTab = tab === "oll" ? "oll" : tab === "pll" ? "pll" : (prefs.learnTab === "oll" ? "oll" : "pll");
const filters = { pll: { status: "all", group: "", q: "" }, oll: { status: "all", group: "", q: "" } };
const set = () => DATA[learnTab];
const curIdx = () => Math.min(prefs.cur[learnTab] || 0, set().length - 1);
const curCase = () => set()[curIdx()];

function visible() {
  const f = filters[learnTab];
  const q = f.q.trim().toLowerCase().replace(/[-\s]/g, "");
  return set().map((c, i) => i).filter((i) => {
    const c = set()[i];
    if (f.status === "todo" && store[c.id]) return false;
    if (f.status === "done" && !store[c.id]) return false;
    if (f.group && c.group !== f.group) return false;
    if (q) {
      const hay = `${c.name} ${c.id} ${c.group} ${c.num ? "oll" + c.num : ""}`.toLowerCase().replace(/[-\s()]/g, "");
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ player */
const player = $("player");
let info = { playing: false, atStart: true, atEnd: false };
let range = { start: 0, end: 1 }, stamp = 0;
let loopTimer = 0, playTimer = 0;
const clearTimers = () => { clearTimeout(loopTimer); clearTimeout(playTimer); };

function step(dir) {
  clearTimers();
  player.controller.animationController.play({ direction: dir, untilBoundary: "move", autoSkipToOtherEndIfStartingAtBoundary: false });
}
function togglePlay() {
  clearTimers();
  if (info.playing) { player.pause(); return; }
  if (info.atEnd) {
    // Show the starting position for a beat instead of snapping straight into the solve.
    player.jumpToStart();
    playTimer = setTimeout(() => player.play(), 650);
    return;
  }
  player.play();
}
function restart() { clearTimers(); player.jumpToStart(); }
function setSpeed(s) {
  prefs.speed = s; savePrefs();
  player.tempoScale = s;
  $$("#speed button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.speed) === s)));
}
function setLoop(on) {
  prefs.loop = on; savePrefs();
  $("t-loop").setAttribute("aria-pressed", String(on));
  if (!on) clearTimeout(loopTimer);
}

let wasPlaying = false;
function onInfo(i) {
  info = i;
  const btn = $("t-play");
  btn.classList.toggle("playing", i.playing);
  btn.setAttribute("aria-label", i.playing ? "Pause" : "Play");
  $("t-start").disabled = i.atStart && !i.playing;
  $("t-back").disabled = i.atStart;
  $("t-fwd").disabled = i.atEnd;
  const st = $("cube-status");
  const state = i.playing ? "playing" : i.atStart ? "start" : i.atEnd ? "solved" : "paused";
  st.dataset.state = state;
  $("cube-status-text").textContent = { playing: "Solving…", start: "Starting position", solved: "Solved", paused: "Paused" }[state];
  $("cube-wrap").classList.toggle("at-rest", state === "start" && !loopTimer);
  if (prefs.loop && wasPlaying && !i.playing && i.atEnd) {
    loopTimer = setTimeout(() => {
      player.jumpToStart();
      loopTimer = setTimeout(() => { loopTimer = 0; player.play(); }, 1300);
    }, 800);
  }
  wasPlaying = i.playing;
}
function onDetail(d) {
  range = d.timeRange; stamp = d.timestamp;
  const f = range.end > range.start ? (stamp - range.start) / (range.end - range.start) : 0;
  $("scrub-fill").style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
}

customElements.whenDefined("twisty-player").then(() => {
  player.experimentalModel.coarseTimelineInfo.addFreshListener(onInfo);
  player.experimentalModel.detailedTimelineInfo.addFreshListener(onDetail);
  player.experimentalModel.currentMoveInfo.addFreshListener(onMove);
});

/* Move counter: counts turns of the algorithm (not cube rotations), with the AUF shown separately. */
let leafInfo = { total: 0, map: [0], algLeaves: 0, leafCount: 0, hasAuf: false };
function computeLeaves(c) {
  const leaves = [...new Alg(playAlg(c)).experimentalLeafMoves()];
  const algLeaves = [...new Alg(c.alg).experimentalLeafMoves()].length;
  const map = [0];
  let n = 0;
  leaves.forEach((m, k) => { if (k < algLeaves && !/^[xyz]$/.test(m.family)) n++; map.push(n); });
  leafInfo = { total: n, map, algLeaves, leafCount: leaves.length, hasAuf: !!c.auf };
  renderCount(0, false);
}
function renderCount(done, inProgress) {
  const L = leafInfo;
  const k = Math.max(0, Math.min(L.leafCount, done));
  const shown = L.map[Math.min(L.leafCount, k + (inProgress ? 1 : 0))];
  let html = `<b>${shown}</b> / ${L.total}`;
  if (L.hasAuf) {
    const on = k > L.algLeaves || (inProgress && k >= L.algLeaves);
    html += `<span class="auf-tag${on ? " on" : ""}" title="Final top-layer turn (AUF)">+AUF</span>`;
  }
  const el = $("move-count");
  if (el.innerHTML !== html) el.innerHTML = html;
}
function onMove(m) {
  const done = (m.patternIndex ?? 0) + (m.movesFinishing?.length ?? 0) + (m.movesFinished?.length ?? 0);
  renderCount(done, (m.currentMoves?.length ?? 0) > 0);
}

/* Nicer current-move highlight + visible finger-trick groups inside the alg viewers. */
const algSheet = new CSSStyleSheet();
algSheet.replaceSync(`
  .current-move { background: var(--accent) !important; color: #fff !important; border-radius: .22em; box-shadow: 0 0 0 .1em var(--accent); }
  a { transition: background .15s; border-radius: .2em; }
  a:hover { background: color-mix(in oklab, var(--accent) 20%, transparent) !important; }
  :host(.tail-1) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem:last-child,
  :host(.tail-2) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem:last-child,
  :host(.tail-2) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem:nth-last-child(3) { opacity: .45; }
  :host(.tail-1) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem.current-move:last-child,
  :host(.tail-2) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem.current-move:last-child,
  :host(.tail-2) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem.current-move:nth-last-child(3) { opacity: 1; }
  :host(.tail-1) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem:last-child::before,
  :host(.tail-2) .wrapper > .twisty-alg-alg > twisty-alg-leaf-elem:nth-last-child(3)::before { content: "+"; margin-right: .15em; }
  .twisty-alg-grouping { white-space: nowrap; background: color-mix(in oklab, var(--ink) 6.5%, transparent); border-radius: .3em; padding: .02em .12em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
`);
/* Show the upward-flicked M2' as plain "M2" in the viewers, as written on the owner's sheet. */
function relabelM2(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue === "M2'") n.nodeValue = "M2";
}
customElements.whenDefined("twisty-alg-viewer").then(() => {
  for (const v of $$("twisty-alg-viewer")) {
    const root = v.shadowRoot;
    if (!root) continue;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, algSheet];
    relabelM2(root);
    new MutationObserver(() => relabelM2(root)).observe(root, { childList: true, subtree: true, characterData: true });
  }
});

function setTail(viewer, c) {
  viewer.classList.remove("tail-1", "tail-2");
  const n = tailCount(c);
  if (n) viewer.classList.add(`tail-${n}`);
}
function tailNote(c) {
  const parts = [];
  if (c.auf) parts.push(`Ends with <code>${pretty(c.auf)}</code> (AUF) to line the top layer up with the centers.`);
  if (REGRIP[c.id]) parts.push(`The final <code>${pretty(REGRIP[c.id])}</code> just turns the whole cube back to yellow on top, green in front.`);
  return parts.join(" ");
}
customElements.whenDefined("twisty-player").then(async () => {
  const kp = await player.experimentalModel.kpuzzle.get();
  const ref = kp.defaultPattern().applyAlg("z2");
  const rots = [];
  for (const a of ["", "x", "x'", "x2", "z", "z'"]) for (const b of ["", "y", "y'", "y2"]) rots.push(`${a} ${b}`.trim());
  for (const c of [...DATA.pll, ...DATA.oll]) {
    const end = kp.defaultPattern().applyAlg(c.setup).applyAlg(fullAlg(c));
    if (end.isIdentical(ref)) continue;
    const r = rots.find((x) => x && end.applyAlg(x).isIdentical(ref));
    if (r) REGRIP[c.id] = r;
  }
  // Refresh the case on stage if it needs a regrip (it is still at rest at this point).
  if (!$("learn").hidden && REGRIP[curCase().id] && !info.playing) show(curIdx(), { scroll: false });
}).catch(() => {});

/* ------------------------------------------------------------------ learn view */
function show(i, { scroll = true } = {}) {
  const s = set();
  const idx = ((i % s.length) + s.length) % s.length;
  prefs.cur[learnTab] = idx; savePrefs();
  const c = s[idx];
  clearTimers();
  player.pause();
  player.experimentalSetupAnchor = "start";
  player.experimentalSetupAlg = c.setup;
  player.alg = playAlg(c);
  player.timestamp = 0;
  player.jumpToStart();
  computeLeaves(c);
  setTail($("alg-viewer"), c);
  $("case-setup").textContent = pretty(setupMoves(c));
  $("start-thumb").innerHTML = `<span>Start</span>${thumb(c, learnTab === "oll")}`;
  $("auf-note").hidden = !tailCount(c);
  $("auf-note").innerHTML = tailNote(c);

  $("case-num").textContent = `#${idx + 1}`;
  $("case-group").textContent = c.group;
  $("case-title").innerHTML = `<span class="swap">${esc(c.name)}</span>`;
  $("case-odds").textContent = `1 in ${oneIn(c)}`;
  $("case-pct").textContent = `${pct(c.n / c.den)} of solves`;
  const max = Math.max(...s.map((x) => x.n / x.den));
  $("odds-fill").style.width = `${(100 * (c.n / c.den)) / max}%`;
  $("case-moves").textContent = c.moves;
  $("hint-label").textContent = learnTab === "pll" ? "Recognize it" : "Shape on top";
  $("case-hint").textContent = learnTab === "pll" ? `${c.hint}.` : `${c.group}. ${c.edges} of 4 edges already face up.`;
  updatePracticeFact(c);
  updateLearnToggle(c);
  $$(".case-card").forEach((el) => el.setAttribute("aria-current", String(Number(el.dataset.i) === idx)));
  $$(".strip-item").forEach((el) => el.setAttribute("aria-selected", String(Number(el.dataset.i) === idx)));
  const v = visible();
  const pos = v.indexOf(idx);
  $("strip-count").textContent = pos >= 0 ? `Case ${pos + 1} of ${v.length}` : `${v.length} cases match`;
  history.replaceState(null, "", `#${learnTab}/${encodeURIComponent(c.id)}`);
  if (scroll) {
    const card = document.querySelector(`.case-card[data-i="${idx}"]`);
    const strip = document.querySelector(`.strip-item[data-i="${idx}"]`);
    const behavior = reduceMotion ? "auto" : "smooth";
    if (card && $("grid").scrollHeight > $("grid").clientHeight) scrollWithin($("grid"), card, behavior);
    if (strip) $("strip").scrollTo({ left: strip.offsetLeft - $("strip").clientWidth / 2 + strip.offsetWidth / 2, behavior });
  }
}
function scrollWithin(box, el, behavior) {
  const top = el.offsetTop - box.offsetTop, bottom = top + el.offsetHeight;
  if (top < box.scrollTop + 8) box.scrollTo({ top: top - 12, behavior });
  else if (bottom > box.scrollTop + box.clientHeight - 8) box.scrollTo({ top: bottom - box.clientHeight + 12, behavior });
}
function move(delta) {
  const v = visible();
  if (!v.length) return;
  const pos = v.indexOf(curIdx());
  const next = pos < 0 ? (delta > 0 ? v.find((i) => i > curIdx()) ?? v[0] : [...v].reverse().find((i) => i < curIdx()) ?? v[v.length - 1]) : v[(pos + delta + v.length) % v.length];
  show(next);
}

function updatePracticeFact(c) {
  const r = pstore[c.id];
  const el = $("fact-practice");
  el.classList.remove("good", "bad");
  if (!r || !(r.g + r.m)) { $("case-practice").textContent = "–"; $("case-practice-sub").textContent = "not drilled yet"; return; }
  const acc = r.g / (r.g + r.m);
  $("case-practice").textContent = `${r.g}/${r.g + r.m}`;
  $("case-practice-sub").textContent = r.c ? `avg ${(r.t / r.c / 1000).toFixed(1)}s to spot` : `${Math.round(acc * 100)}% right`;
  el.classList.add(acc >= 0.8 ? "good" : acc < 0.5 ? "bad" : "x");
}
function updateLearnToggle(c) {
  const on = !!store[c.id];
  const b = $("learn-toggle");
  b.setAttribute("aria-pressed", String(on));
  b.querySelector(".lt-label").textContent = on ? "Learned" : "Mark learned";
}

function setLearned(c, on, origin) {
  store[c.id] = on; save();
  if (c === curCase()) updateLearnToggle(c);
  $$(`.cc-check[data-id="${CSS.escape(c.id)}"]`).forEach((b) => b.setAttribute("aria-pressed", String(on)));
  $$(`.strip-item[data-id="${CSS.escape(c.id)}"]`).forEach((b) => b.classList.toggle("learned", on));
  updateProgress();
  if (filters[learnTab].status !== "all") renderLists();
  if (on) {
    const s = set();
    const done = s.filter((x) => store[x.id]).length;
    if (origin) confetti(origin, done === s.length ? 70 : 26);
    const t = $("learn-toggle");
    if (c === curCase()) { t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop"); }
    toast(done === s.length ? `All ${s.length} ${learnTab.toUpperCase()} cases learned. Legend.` : `${c.name} learned · ${done} of ${s.length}`);
  }
}

function updateProgress() {
  const s = set();
  const done = s.filter((c) => store[c.id]);
  const cover = done.reduce((a, c) => a + c.n / c.den, 0);
  $("prog-count").textContent = `${done.length} of ${s.length} learned`;
  $("prog-cover").textContent = `covers ${Math.round(cover * 100)}% of solves`;
  $("prog-bar").style.width = `${(100 * done.length) / s.length}%`;
  $("prog-meter").setAttribute("aria-valuenow", String(Math.round((100 * done.length) / s.length)));
  $("prog-meter").setAttribute("aria-valuetext", `${done.length} of ${s.length} learned`);
  $("top-progress-text").textContent = `${done.length}/${s.length}`;
  $("top-progress").title = `${learnTab.toUpperCase()}: ${done.length} of ${s.length} learned, covering ${Math.round(cover * 100)}% of solves`;
  $("ring-fg").style.strokeDasharray = `${(100 * done.length) / s.length} 100`;
  $("cnt-all").textContent = s.length;
  $("cnt-done").textContent = done.length;
  $("cnt-todo").textContent = s.length - done.length;
}

function renderChips() {
  const groups = [...new Set(set().map((c) => c.group))];
  const f = filters[learnTab];
  const box = $("group-chips");
  box.innerHTML = "";
  const mk = (label, value, color) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip";
    b.setAttribute("aria-pressed", String(f.group === value));
    b.innerHTML = `${color ? `<i style="--chip:${color}"></i>` : ""}${esc(label)}`;
    b.onclick = () => { f.group = f.group === value ? "" : value; renderChips(); renderLists(); };
    box.append(b);
  };
  mk(learnTab === "pll" ? "All groups" : "All shapes", "", null);
  groups.forEach((g, k) => mk(g, g, learnTab === "pll" ? PLL_GROUP_COLOR[g] : CUBE[k % CUBE.length]));
}

function renderLists() {
  const s = set();
  const v = visible();
  const oll = learnTab === "oll";
  const grid = $("grid"), strip = $("strip");
  grid.innerHTML = ""; strip.innerHTML = "";
  grid.className = `grid view-${prefs.view}`;
  $("empty").hidden = v.length > 0;
  v.forEach((i, k) => {
    const c = s[i];
    const card = document.createElement("div");
    card.className = "case-card";
    card.setAttribute("role", "listitem");
    card.dataset.i = i;
    card.style.animationDelay = reduceMotion ? "0s" : `${Math.min(k, 24) * 14}ms`;
    card.setAttribute("aria-current", String(i === curIdx()));
    card.innerHTML = `
      <button type="button" class="cc-main" aria-label="${esc(c.name)}, 1 in ${oneIn(c)} solves, ${c.moves} moves">
        ${thumb(c, oll)}
        <span class="cc-text">
          <span class="cc-name">${esc(oll ? c.name.replace("OLL ", "OLL\u00a0") : c.name)}<small>${c.group} · 1/${oneIn(c)}</small></span>
          <span class="cc-meta"><span>1/${oneIn(c)}</span><span>·</span><span>${c.moves}mv</span></span>
          <span class="cc-alg">${esc(pretty(c.alg))}${c.auf ? ` <span class="auf">+${esc(pretty(c.auf))}</span>` : ""}</span>
        </span>
      </button>
      <span class="cc-rank" aria-hidden="true">${i + 1}</span>
      <button type="button" class="cc-check" data-id="${esc(c.id)}" aria-pressed="${!!store[c.id]}" aria-label="Learned ${esc(c.name)}" title="Learned"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>`;
    card.querySelector(".cc-main").onclick = () => {
      show(i, { scroll: false });
      if (matchMedia("(max-width: 860px)").matches) $("stage").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    };
    card.querySelector(".cc-check").onclick = (e) => setLearned(c, !store[c.id], e.currentTarget);
    grid.append(card);

    const it = document.createElement("button");
    it.type = "button";
    it.className = "strip-item" + (store[c.id] ? " learned" : "");
    it.dataset.i = i; it.dataset.id = c.id;
    it.setAttribute("role", "option");
    it.setAttribute("aria-selected", String(i === curIdx()));
    it.setAttribute("aria-label", c.name);
    it.title = c.name;
    it.innerHTML = `${thumb(c, oll)}<span>${esc(shortName(c))}</span>`;
    it.onclick = () => show(i);
    strip.append(it);
  });
  const pos = v.indexOf(curIdx());
  $("strip-count").textContent = pos >= 0 ? `Case ${pos + 1} of ${v.length}` : `${v.length} cases match`;
  // If the case on stage got filtered out, follow the filter to its first match.
  if (pos < 0 && v.length && !$("learn").hidden) show(v[0]);
}

function resetFilters(t) {
  Object.assign(filters[t], { status: "all", group: "", q: "" });
  if (t === learnTab) {
    $("search").value = "";
    $$("#status-filter button").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.status === "all")));
    renderChips(); renderLists();
  }
}
function setFocus(on) {
  prefs.focus = on; savePrefs();
  if (on) resetFilters(learnTab);
  $("learn").classList.toggle("focus", on);
  $("focus-btn").setAttribute("aria-pressed", String(on));
  if (on) show(curIdx());
}

/* ------------------------------------------------------------------ tabs */
function setTab(t, { initial = false } = {}) {
  tab = t; prefs.tab = t;
  if (t === "pll" || t === "oll") { learnTab = t; prefs.learnTab = t; }
  savePrefs();
  $$(".tabs button").forEach((b) => (b.dataset.tab === t ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  $("learn").hidden = !(t === "pll" || t === "oll");
  $("practice").hidden = t !== "practice";
  $("notation").hidden = t !== "notation";
  $("keys-foot").hidden = !(t === "pll" || t === "oll");
  if (t === "pll" || t === "oll") {
    $("search").value = filters[learnTab].q;
    $$("#status-filter button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.status === filters[learnTab].status)));
    $("how-to-read").textContent = READ[learnTab];
    renderChips(); renderLists(); updateProgress(); show(curIdx());
  } else {
    clearTimers(); player.pause();
    updateProgress();
    history.replaceState(null, "", `#${t}`);
  }
  if (t === "practice") { updatePracticeStats(); if (!practiceCase) nextPractice(); }
  if (t === "notation" && !nPicked) pickMove(...MOVES[0][1][0], false);
  if (!initial) window.scrollTo({ top: 0 });
}
$$(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

/* ------------------------------------------------------------------ learn controls */
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
$("t-play").onclick = togglePlay;
$("tap-play").onclick = togglePlay;
$("t-start").onclick = restart;
$("t-back").onclick = () => step(-1);
$("t-fwd").onclick = () => step(1);
$("t-loop").onclick = () => setLoop(!prefs.loop);
$$("#speed button").forEach((b) => (b.onclick = () => setSpeed(Number(b.dataset.speed))));
$("learn-toggle").onclick = (e) => setLearned(curCase(), !store[curCase().id], e.currentTarget);
$("focus-btn").onclick = () => setFocus(!prefs.focus);
$("scrub").addEventListener("pointerdown", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  clearTimers(); player.pause();
  player.timestamp = range.start + f * (range.end - range.start);
});
$("copy-btn").onclick = copyAlg;
function copyAlg() { copyText(fullAlg(curCase()), $("copy-btn")); }
$("search").addEventListener("input", (e) => { filters[learnTab].q = e.target.value; renderLists(); });
$$("#status-filter button").forEach((b) => (b.onclick = () => {
  filters[learnTab].status = b.dataset.status;
  $$("#status-filter button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  renderLists();
}));
$("clear-filters").onclick = () => {
  Object.assign(filters[learnTab], { status: "all", group: "", q: "" });
  $("search").value = "";
  $$("#status-filter button").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.status === "all")));
  renderChips(); renderLists();
};

function setView(v) {
  prefs.view = v; savePrefs();
  $$("#view-toggle button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === v)));
  renderLists();
  const card = document.querySelector(`.case-card[data-i="${curIdx()}"]`);
  if (card) scrollWithin($("grid"), card, "auto");
}
$$("#view-toggle button").forEach((b) => (b.onclick = () => setView(b.dataset.view)));
const VIEWS = ["compact", "cards", "list"];
const cycleView = () => { const v = VIEWS[(VIEWS.indexOf(prefs.view) + 1) % VIEWS.length]; setView(v); toast({ compact: "Compact grid", cards: "Large cards", list: "List with algorithms" }[v]); };

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
  }
  if (!btn) return;
  const label = btn.querySelector("span");
  btn.classList.add("done"); label.textContent = "Copied";
  clearTimeout(btn._t); btn._t = setTimeout(() => { btn.classList.remove("done"); label.textContent = "Copy"; }, 1400);
}
$("copy-setup").onclick = (e) => copyText(setupMoves(curCase()), e.currentTarget);

/* ------------------------------------------------------------------ practice */
const pPlayer = $("p-player");
let practiceCase = null, pAuf = "", pStart = 0, pTimerRaf = 0, pRevealed = false, pElapsed = 0;
const session = { n: 0, g: 0, streak: 0, tsum: 0, tn: 0 };
function pool() {
  const which = prefs.pset;
  let p = which === "both" ? [...DATA.pll, ...DATA.oll] : DATA[which];
  let note = "";
  if (prefs.plearned) {
    const mine = p.filter((c) => store[c.id]);
    if (mine.length) p = mine;
    else note = "No cases ticked as learned in this set yet, so drawing from all of them.";
  }
  return { p, note };
}
function nextPractice() {
  const { p, note } = pool();
  const w = (c) => {
    let x = c.n / c.den;
    if (prefs.pweak) { const r = pstore[c.id] || { g: 0, m: 0 }; x *= (1 + 3 * r.m) / (1 + r.g); }
    if (practiceCase && c.id === practiceCase.id && p.length > 1) x *= 0.15; // avoid instant repeats
    return x;
  };
  const total = p.reduce((s, c) => s + w(c), 0);
  let r = Math.random() * total;
  practiceCase = p.find((c) => (r -= w(c)) < 0) || p[p.length - 1];
  pAuf = ["", "U", "U2", "U'"][Math.floor(Math.random() * 4)];
  pPlayer.pause();
  pPlayer.experimentalSetupAnchor = "start";
  pPlayer.experimentalSetupAlg = `${practiceCase.setup} ${pAuf}`.trim();
  pPlayer.alg = "";
  pPlayer.timestamp = 0;
  pPlayer.tempoScale = prefs.speed;
  pRevealed = false;
  $("p-note").textContent = note;
  $("p-prompt").hidden = false;
  $("p-answer").hidden = true;
  $("p-auf").hidden = true;
  startTimer();
}
function startTimer() {
  cancelAnimationFrame(pTimerRaf);
  pStart = performance.now();
  const el = $("p-timer");
  el.classList.remove("stopped");
  const tick = () => {
    if (tab !== "practice") { pStart = performance.now() - pElapsed; }
    pElapsed = performance.now() - pStart;
    el.innerHTML = `${(pElapsed / 1000).toFixed(1)}<small>s</small>`;
    pTimerRaf = requestAnimationFrame(tick);
  };
  tick();
}
function reveal() {
  if (pRevealed || !practiceCase) return;
  pRevealed = true;
  cancelAnimationFrame(pTimerRaf);
  $("p-timer").classList.add("stopped");
  const c = practiceCase;
  const undo = pAuf === "U2" ? "U2" : pAuf ? new Alg(pAuf).invert().toString() : ""; // a half turn needs no prime
  $("p-name").textContent = c.name;
  $("p-answer-label").textContent = `${c.group} · 1 in ${oneIn(c)} solves`;
  $("p-auf-note").innerHTML = (undo ? `Turn the top first: <code>${pretty(undo)}</code>, then the algorithm.` : "Already lined up, no top turn needed before the algorithm.") + (c.auf ? ` Finish with <code>${pretty(c.auf)}</code> to line up the top.` : "") + (REGRIP[c.id] ? ` The last <code>${pretty(REGRIP[c.id])}</code> just turns the cube back to yellow on top.` : "");
  $("p-auf").textContent = undo ? `AUF ${pretty(undo)}` : "No AUF";
  $("p-auf").hidden = false;
  $("p-prompt").hidden = true;
  $("p-answer").hidden = false;
  pPlayer.alg = (undo ? `${undo} ` : "") + playAlg(c);
  setTail($("p-alg-viewer"), c);
  pPlayer.timestamp = 0;
  pPlayer.jumpToStart();
  // A short beat on the starting position before the solve plays.
  setTimeout(() => { if (pRevealed && practiceCase === c) pPlayer.play(); }, 600);
  $("p-got").focus({ preventScroll: true });
}
function grade(ok) {
  if (!pRevealed) return;
  const c = practiceCase;
  const r = (pstore[c.id] ||= { g: 0, m: 0, t: 0, c: 0 });
  ok ? r.g++ : r.m++;
  if (pElapsed < 60000) { r.t += pElapsed; r.c++; session.tsum += pElapsed; session.tn++; }
  savePractice();
  session.n++; if (ok) { session.g++; session.streak++; } else session.streak = 0;
  if (ok && session.streak > 0 && session.streak % 10 === 0) { confetti($("p-got"), 40); toast(`${session.streak} in a row!`); }
  updatePracticeStats();
  nextPractice();
}
function updatePracticeStats() {
  $("ps-count").textContent = session.n;
  $("ps-acc").textContent = session.n ? `${Math.round((100 * session.g) / session.n)}%` : "–";
  $("ps-streak").textContent = `streak ${session.streak}`;
  $("ps-time").textContent = session.tn ? `${(session.tsum / session.tn / 1000).toFixed(1)}s` : "–";
  const all = [...DATA.pll, ...DATA.oll];
  const weak = all.filter((c) => pstore[c.id]?.m).sort((a, b) => (pstore[b.id].m - pstore[b.id].g / 2) - (pstore[a.id].m - pstore[a.id].g / 2)).slice(0, 4);
  $("p-reset").hidden = !Object.keys(pstore).length;
  const box = $("p-weak-list");
  box.innerHTML = weak.length ? `<span class="label" style="width:100%">Most missed · tap to study</span>` : "";
  weak.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip";
    b.innerHTML = `<i style="--chip:var(--c-red)"></i>${esc(c.name)} <span style="font-family:var(--mono);font-size:11px;opacity:.7">${pstore[c.id].g}/${pstore[c.id].g + pstore[c.id].m}</span>`;
    b.onclick = () => { const t = DATA.pll.includes(c) ? "pll" : "oll"; prefs.cur[t] = DATA[t].indexOf(c); Object.assign(filters[t], { status: "all", group: "", q: "" }); setTab(t); };
    box.append(b);
  });
}
$("p-reveal").onclick = reveal;
$("p-skip").onclick = () => nextPractice();
$("p-reset").onclick = () => {
  if (!confirm("Clear all practice history (got it / missed counts and times)?")) return;
  for (const k of Object.keys(pstore)) delete pstore[k];
  savePractice(); updatePracticeStats(); toast("Practice history cleared");
};
$("p-got").onclick = () => grade(true);
$("p-miss").onclick = () => grade(false);
$("p-replay").onclick = () => { pPlayer.jumpToStart(); setTimeout(() => pPlayer.play(), 450); };
$$("#p-set button").forEach((b) => {
  b.setAttribute("aria-checked", String(b.dataset.set === prefs.pset));
  b.onclick = () => { prefs.pset = b.dataset.set; savePrefs(); $$("#p-set button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); nextPractice(); };
});
$("p-learned").checked = prefs.plearned;
$("p-weak").checked = prefs.pweak;
$("p-learned").onchange = (e) => { prefs.plearned = e.target.checked; savePrefs(); nextPractice(); };
$("p-weak").onchange = (e) => { prefs.pweak = e.target.checked; savePrefs(); nextPractice(); };

/* ------------------------------------------------------------------ notation */
const MOVES = [
  ["Face turns", [
    ["R", "Right face clockwise"], ["R'", "Right face counter-clockwise"], ["R2", "Right face half turn"],
    ["L", "Left face clockwise"], ["L'", "Left face counter-clockwise"], ["L2", "Left face half turn"],
    ["U", "Top face clockwise"], ["U'", "Top face counter-clockwise"], ["U2", "Top face half turn"],
    ["F", "Front face clockwise"], ["F'", "Front face counter-clockwise"], ["F2", "Front face half turn"],
    ["D", "Bottom face clockwise"], ["D'", "Bottom face counter-clockwise"], ["B", "Back face clockwise"], ["B'", "Back face counter-clockwise"],
  ]],
  ["Slices and wide turns", [
    ["M", "Middle slice, same way as L"], ["M'", "Middle slice, same way as R"], ["M2", "Middle slice half turn"],
    ["r", "Right two layers, same way as R"], ["r'", "Right two layers counter-clockwise"], ["l", "Left two layers, same way as L"],
    ["l'", "Left two layers counter-clockwise"], ["f", "Front two layers, same way as F"],
  ]],
  ["Whole-cube rotations", [
    ["x", "Whole cube, same way as R"], ["x'", "Whole cube, same way as R′"], ["y", "Whole cube, same way as U"],
    ["y'", "Whole cube, same way as U′"], ["z", "Whole cube, same way as F"], ["z'", "Whole cube, same way as F′"],
  ]],
  ["Common triggers", [
    ["R U R' U'", "Sexy move, the most common trigger"], ["R' F R F'", "Sledgehammer"], ["R U R' U R U2 R'", "Sune"], ["F R U R' U' F'", "The easy OLL edge flip"],
  ]],
];
const nPlayer = $("n-player");
let nPicked = null;
function pickMove(m, label, play = true) {
  nPicked = m;
  nPlayer.experimentalSetupAnchor = "start";
  nPlayer.experimentalSetupAlg = "z2"; // solved cube shown yellow on top
  nPlayer.alg = upM2(m);
  nPlayer.timestamp = 0;
  nPlayer.jumpToStart();
  $("n-move").textContent = pretty(m);
  $("n-desc").textContent = label;
  $$("#n-groups button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
  if (play) setTimeout(() => nPlayer.play(), 300);
}
for (const [title, moves] of MOVES) {
  const g = document.createElement("div");
  g.className = "n-group";
  g.innerHTML = `<h2>${title}</h2><div class="n-moves"${title === "Common triggers" ? ' style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))"' : ""}></div>`;
  for (const [m, label] of moves) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.m = m;
    b.textContent = pretty(m);
    b.title = label;
    b.setAttribute("aria-label", `${pretty(m)}: ${label}`);
    if (m.includes(" ")) b.style.fontSize = "14px";
    b.onclick = () => pickMove(m, label);
    g.querySelector(".n-moves").append(b);
  }
  $("n-groups").append(g);
}
$("n-replay").onclick = () => { if (nPicked) { nPlayer.jumpToStart(); setTimeout(() => nPlayer.play(), 250); } };

/* ------------------------------------------------------------------ delight */
function confetti(origin, n = 26) {
  if (reduceMotion || !origin) return;
  const r = origin.getBoundingClientRect();
  const box = $("confetti");
  const colors = ["#ffffff", "#ffd500", "#c41e3a", "#ff5800", "#0046ad", "#009b48"];
  for (let k = 0; k < n; k++) {
    const i = document.createElement("i");
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * (n > 40 ? 220 : 110);
    i.style.left = `${r.left + r.width / 2}px`; i.style.top = `${r.top + r.height / 2}px`;
    i.style.background = colors[k % 6];
    i.style.setProperty("--dx", `${Math.cos(a) * d}px`);
    i.style.setProperty("--dy", `${Math.sin(a) * d - 30}px`);
    i.style.setProperty("--rot", `${Math.random() * 540 - 270}deg`);
    i.style.animationDelay = `${Math.random() * 60}ms`;
    box.append(i);
    setTimeout(() => i.remove(), 1100);
  }
}
let toastTimer = 0;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ------------------------------------------------------------------ keyboard */
const help = $("help");
$("help-btn").onclick = () => help.showModal();
$("help-close").onclick = () => help.close();
help.addEventListener("click", (e) => { if (e.target === help) help.close(); });

document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  const typing = t instanceof HTMLInputElement && (t.type === "search" || t.type === "text") || t instanceof HTMLTextAreaElement;
  if (typing) {
    if (e.key === "Escape") { t.blur(); }
    if (e.key === "Enter" && t.id === "search") { const v = visible(); if (v.length) show(v[0]); t.blur(); }
    return;
  }
  if (help.open) return;
  const k = e.key;
  if (k === "?") { help.showModal(); e.preventDefault(); return; }
  if (["1", "2", "3", "4"].includes(k)) { setTab(["pll", "oll", "practice", "notation"][Number(k) - 1]); return; }

  if (tab === "pll" || tab === "oll") {
    const map = {
      " ": togglePlay, ArrowRight: () => step(1), ArrowLeft: () => step(-1),
      ArrowDown: () => move(1), ArrowUp: () => move(-1), j: () => move(1), k: () => move(-1),
      r: restart, Home: restart, l: () => setLearned(curCase(), !store[curCase().id], $("learn-toggle")),
      o: () => setLoop(!prefs.loop), f: () => setFocus(!prefs.focus), c: copyAlg, v: cycleView,
      "/": () => $("search").focus(),
      "-": () => bumpSpeed(-1), "_": () => bumpSpeed(-1), "+": () => bumpSpeed(1), "=": () => bumpSpeed(1),
    };
    const fn = map[k.length === 1 ? k.toLowerCase() : k];
    if (fn) { e.preventDefault(); fn(); }
  } else if (tab === "practice") {
    const kk = k.toLowerCase();
    if (k === " " || k === "Enter") { e.preventDefault(); if (!pRevealed) reveal(); else if (k === "Enter") grade(true); else pPlayer.togglePlay(); }
    else if (kk === "g" || k === "ArrowRight") { e.preventDefault(); grade(true); }
    else if (kk === "m" || k === "ArrowLeft") { e.preventDefault(); grade(false); }
    else if (kk === "n") { e.preventDefault(); nextPractice(); }
    else if (kk === "r" && pRevealed) { $("p-replay").click(); }
  } else if (tab === "notation") {
    if (k === " ") { e.preventDefault(); $("n-replay").click(); }
  }
});
const SPEEDS = [0.5, 0.75, 1, 1.5, 2];
function bumpSpeed(d) {
  const i = SPEEDS.indexOf(prefs.speed);
  const n = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? SPEEDS.indexOf(1) : i) + d))];
  setSpeed(n); toast(`Speed ${n}×`);
}

/* ------------------------------------------------------------------ boot */
(function boot() {
  const m = location.hash.match(/^#(pll|oll|practice|notation)(?:\/(.+))?$/);
  if (m) {
    tab = m[1];
    if (m[2] && (tab === "pll" || tab === "oll")) {
      const i = DATA[tab].findIndex((c) => c.id === decodeURIComponent(m[2]));
      if (i >= 0) prefs.cur[tab] = i;
    }
  }
  nPlayer.experimentalSetupAnchor = "start"; nPlayer.experimentalSetupAlg = "z2";
  setSpeed(SPEEDS.includes(prefs.speed) ? prefs.speed : 1);
  setLoop(!!prefs.loop);
  $$("#view-toggle button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === prefs.view)));
  $("learn").classList.toggle("focus", !!prefs.focus);
  $("focus-btn").setAttribute("aria-pressed", String(!!prefs.focus));
  setTab(tab, { initial: true });
})();
window.addEventListener("hashchange", () => {
  const m = location.hash.match(/^#(pll|oll|practice|notation)(?:\/(.+))?$/);
  if (!m) return;
  if (m[2] && (m[1] === "pll" || m[1] === "oll")) {
    const i = DATA[m[1]].findIndex((c) => c.id === decodeURIComponent(m[2]));
    if (i >= 0) { prefs.cur[m[1]] = i; Object.assign(filters[m[1]], { status: "all", group: "", q: "" }); }
  }
  setTab(m[1]);
});
