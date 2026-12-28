import { Alg } from "./entry.js";
import { DATA } from "./data.js?v=21";
import { SCRAMBLES } from "./scrambles.js?v=21";

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------------ storage */
const SEED = ["Aa", "Ab", "F", "Gd", "Ra", "Rb", "T", "H", "Ua", "Ub", "Z"];
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const store = load("ll-learned", null) || Object.fromEntries(SEED.map((id) => [id, true]));
const save = () => localStorage.setItem("ll-learned", JSON.stringify(store));
/* Cases with alternative algorithms (e.g. Ja done as a left-hand Jb). The chosen version is copied onto
   the case, so everything else (player, thumbnails, practice, combos) just reads c.alg, c.setup, ... */
const altPref = load("ll-alts", {});
const VARIANT_KEYS = ["alg", "setup", "auf", "grid", "moves", "hint", "sides"];
function applyVariant(c) {
  if (!c.alts) return;
  const i = Math.min(c.alts.length - 1, Math.max(0, altPref[c.id] ?? c.altDefault ?? 0));
  for (const k of VARIANT_KEYS) if (k in c.alts[i]) c[k] = c.alts[i][k];
  c.altIdx = i;
}
[...DATA.pll, ...DATA.oll].forEach(applyVariant);
const prefs = Object.assign({ speed: 1, loop: false, focus: false, tab: "pll", learnTab: "pll", view: "compact", cur: { pll: 0, oll: 0 }, pset: "pll" }, load("ll-prefs", {}));
if (!["pll", "oll"].includes(prefs.pset)) prefs.pset = "pll";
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
/* The played (and displayed) string: same leaf moves as c.alg + tail, but grouped by the combo segmentation,
   so each named combo is its own bracket group in the alg viewer. */
const playAlg = (c) => upM2(groupedAlg(c));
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
  /* named combos: a light tint of the combo's hue plus a 2px underline */
  .twisty-alg-grouping[data-hue] { background: color-mix(in oklab, var(--hue) 15%, transparent); box-shadow: inset 0 -2px 0 var(--hue); border-radius: .3em .3em .12em .12em; transition: background .15s; }
  .twisty-alg-grouping[data-hue="sexy"] { --hue: var(--hue-sexy); }
  .twisty-alg-grouping[data-hue="rsexy"] { --hue: var(--hue-rsexy); }
  .twisty-alg-grouping[data-hue="sledge"] { --hue: var(--hue-sledge); }
  .twisty-alg-grouping[data-hue="hedge"] { --hue: var(--hue-hedge); }
  .twisty-alg-grouping[data-hue="sune"] { --hue: var(--hue-sune); }
  .twisty-alg-grouping[data-hue="custom"] { --hue: var(--hue-custom); }
  .twisty-alg-grouping[data-hue][data-hl] { background: color-mix(in oklab, var(--hue) 34%, transparent); }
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
    const refresh = () => { relabelM2(root); decorateGroups(v); };
    refresh();
    new MutationObserver(refresh).observe(root, { childList: true, subtree: true, characterData: true });
    wireViewer(v);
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
let regripCtx = null;
function computeRegrip(c) {
  if (!regripCtx) return;
  const { kp, ref, rots } = regripCtx;
  delete REGRIP[c.id];
  const end = kp.defaultPattern().applyAlg(c.setup).applyAlg(fullAlg(c));
  if (end.isIdentical(ref)) return;
  const r = rots.find((x) => x && end.applyAlg(x).isIdentical(ref));
  if (r) REGRIP[c.id] = r;
}
customElements.whenDefined("twisty-player").then(async () => {
  const kp = await player.experimentalModel.kpuzzle.get();
  const ref = kp.defaultPattern().applyAlg("z2");
  const rots = [];
  for (const a of ["", "x", "x'", "x2", "z", "z'"]) for (const b of ["", "y", "y'", "y2"]) rots.push(`${a} ${b}`.trim());
  regripCtx = { kp, ref, rots };
  for (const c of [...DATA.pll, ...DATA.oll]) computeRegrip(c);
  segCache.clear(); // tails ("Turn back") depend on REGRIP
  // Refresh the case on stage if it needs a regrip (it is still at rest at this point).
  if (!$("learn").hidden && REGRIP[curCase().id] && !info.playing) show(curIdx(), { scroll: false });
  renderComboList();
}).catch(() => {});

/* ------------------------------------------------------------------ combos */
/* Algorithms read as named move combos (sexy move, sledgehammer, …). Each named combo is shown as its own
   colored bracket group in the algorithm; mirrors and wide versions share a hue. The owner can add his own. */
const BUILTIN_COMBOS = [
  ["Sexy move", "R U R' U'", "The most common trigger in cubing.", "sexy"],
  ["Reverse sexy", "U R U' R'", "The sexy move backwards.", "rsexy"],
  ["Left sexy", "L' U' L U", "Mirror of the sexy move, with the left hand.", "sexy"],
  ["Left reverse sexy", "U' L' U L", "Mirror of the reverse sexy move.", "rsexy"],
  ["Sledgehammer", "R' F R F'", "Often comes right after a sexy move.", "sledge"],
  ["Hedgeslammer", "F R' F' R", "The sledgehammer backwards.", "hedge"],
  ["Sune", "R U R' U R U2 R'", "A full OLL on its own (OLL 27).", "sune"],
  ["Antisune", "R U2 R' U' R U' R'", "The sune backwards (OLL 26).", "sune"],
  ["Fat sexy", "r U R' U'", "The sexy move with a wide r.", "sexy"],
  ["Fat sledgehammer", "r' F R F'", "The sledgehammer with a wide r′.", "sledge"],
  ["Fat sune", "r U R' U R U2 r'", "The sune with wide r turns (OLL 7).", "sune"],
  ["Fat antisune", "r U2 R' U' R U' r'", "The antisune with wide r turns (OLL 6).", "sune"],
].map(([name, moves, desc, hue]) => ({ name, moves, desc, hue, builtin: true }));
const hueOf = (combo) => combo.hue || "custom";

const moveKey = (m) => m.replace(/2'$/, "2"); // a half turn is the same either way
const normMoves = (str) => str.replace(/[′’‘`´]/g, "'").replace(/[(),]/g, " ").trim().split(/\s+/).filter(Boolean).join(" ");
let customCombos = (Array.isArray(load("ll-combos", [])) ? load("ll-combos", []) : [])
  .filter((x) => x && typeof x.name === "string" && typeof x.moves === "string")
  .map((x) => ({ name: x.name.trim().slice(0, 32), moves: normMoves(x.moves) }))
  .filter((x) => x.name && x.moves);
const saveCombos = () => localStorage.setItem("ll-combos", JSON.stringify(customCombos.map(({ name, moves }) => ({ name, moves }))));
const allCombos = () => [...BUILTIN_COMBOS, ...customCombos];

let comboLibCache = null;
const segCache = new Map();
function comboLib() {
  // Longest first, so at each position the longest matching combo wins (built-ins before custom on ties).
  comboLibCache ||= allCombos().map((src) => ({ src, keys: src.moves.split(" ").map(moveKey) })).sort((a, b) => b.keys.length - a.keys.length);
  return comboLibCache;
}
function tokenize(alg) {
  const toks = [];
  let g = 0, inGroup = false;
  for (const raw of alg.replace(/\(/g, " ( ").replace(/\)/g, " ) ").split(/\s+/).filter(Boolean)) {
    if (raw === "(") { inGroup = true; g++; continue; }
    if (raw === ")") { inGroup = false; continue; }
    toks.push({ m: raw, k: moveKey(raw), grp: inGroup ? `g${g}` : "free", i: toks.length });
  }
  return toks;
}
/* Chunks: { name|null, moves, start, len, wrap } with start/len in leaf moves of the played alg (one token = one leaf).
   Named combos win (longest first) and get their own group, even across his brackets. Leftover moves keep his
   bracket groups (wrapped if 2+ moves); free moves stay free. The AUF / regrip tail is last, never wrapped. */
function segment(c) {
  if (segCache.has(c.id)) return segCache.get(c.id);
  const toks = tokenize(c.alg), lib = comboLib(), out = [];
  let pend = [];
  const flush = () => {
    if (!pend.length) return;
    out.push({ name: null, moves: pend.map((t) => t.m).join(" "), start: pend[0].i, len: pend.length, wrap: pend[0].grp !== "free" && pend.length > 1 });
    pend = [];
  };
  for (let i = 0; i < toks.length; ) {
    const hit = lib.find((x) => x.keys.every((k, j) => toks[i + j] && toks[i + j].k === k));
    if (hit) {
      flush();
      out.push({ name: hit.src.name, moves: toks.slice(i, i + hit.keys.length).map((t) => t.m).join(" "), start: i, len: hit.keys.length, wrap: true, combo: hit.src });
      i += hit.keys.length;
      continue;
    }
    if (pend.length && pend[pend.length - 1].grp !== toks[i].grp) flush();
    pend.push(toks[i]);
    i++;
  }
  flush();
  const tail = [c.auf, REGRIP[c.id]].filter(Boolean).join(" ");
  if (tail) out.push({ name: null, moves: tail, start: toks.length, len: tail.split(" ").length, wrap: false, tail: true });
  segCache.set(c.id, out);
  return out;
}
const groupedAlg = (c) => segment(c).map((ch) => (ch.wrap ? `(${ch.moves})` : ch.moves)).join(" ");

/* ---- coloring the groups inside the alg viewers ---- */
const viewerGroups = new Map(); // viewer element -> its wrapped chunks, in order
function setViewerCombos(viewer, c) {
  viewerGroups.set(viewer, segment(c).filter((ch) => ch.wrap));
  if (viewer.shadowRoot) decorateGroups(viewer);
}
const plainMoves = (str) => str.replace(/[()\s]/g, "").replace(/M2'/g, "M2");
function decorateGroups(viewer) {
  const root = viewer.shadowRoot, chunks = viewerGroups.get(viewer) || [];
  const groups = [...root.querySelectorAll(".wrapper > .twisty-alg-alg > .twisty-alg-grouping")];
  groups.forEach((g, i) => {
    const ch = chunks[i];
    const named = groups.length === chunks.length && ch?.combo && plainMoves(g.textContent) === plainMoves(ch.moves);
    if (named) { g.dataset.hue = hueOf(ch.combo); g.dataset.combo = ch.name; }
    else { delete g.dataset.hue; delete g.dataset.combo; }
  });
}

/* Tooltip on a named group: pointer hover, keyboard focus, or a tap (alongside tap-to-jump). */
const tip = $("combo-tip");
let tipTimer = 0;
function showTip(group, autoHide = false) {
  const combo = allCombos().find((x) => x.name === group.dataset.combo);
  if (!combo) return;
  clearTimeout(tipTimer);
  tip.innerHTML = `<strong><i style="--hue:var(--hue-${hueOf(combo)})"></i>${esc(combo.name)}</strong>${combo.desc ? `<span>${esc(combo.desc)}</span>` : `<span>Your combo · ${esc(pretty(combo.moves))}</span>`}`;
  tip.hidden = false;
  const r = group.getBoundingClientRect(), t = tip.getBoundingClientRect();
  const left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2));
  const above = r.top - t.height - 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${above > 8 ? above : r.bottom + 8}px`;
  if (autoHide) tipTimer = setTimeout(hideTip, 2600);
}
function hideTip() { clearTimeout(tipTimer); tip.hidden = true; }
const namedGroupOf = (el) => el?.closest?.(".twisty-alg-grouping[data-combo]") || null;
function wireViewer(viewer) {
  const root = viewer.shadowRoot;
  root.addEventListener("pointerover", (e) => { const g = namedGroupOf(e.target); if (g && e.pointerType !== "touch") showTip(g); });
  root.addEventListener("pointerout", (e) => { const g = namedGroupOf(e.target); if (g && e.pointerType !== "touch" && !g.contains(e.relatedTarget)) hideTip(); });
  root.addEventListener("pointerup", (e) => { const g = namedGroupOf(e.target); if (g && e.pointerType === "touch") showTip(g, true); });
  root.addEventListener("focusin", (e) => { const g = namedGroupOf(e.target); if (g) showTip(g); });
  root.addEventListener("focusout", hideTip);
}
addEventListener("scroll", hideTip, { passive: true, capture: true });
addEventListener("resize", hideTip);
document.addEventListener("pointerdown", (e) => { if (!e.composedPath().some((n) => n.dataset?.combo)) hideTip(); });

/* Legend: one muted line under the algorithm, only when the case has named combos. */
function renderLegend(c) {
  const seen = [];
  for (const ch of segment(c)) if (ch.combo && !seen.includes(ch.combo)) seen.push(ch.combo);
  const box = $("combo-legend");
  box.hidden = !seen.length;
  box.innerHTML = seen.map((x) => `<span class="lg-item" data-combo="${esc(x.name)}"><i style="--hue:var(--hue-${hueOf(x)})"></i>${esc(x.name)}</span>`).join("");
}
function highlightGroups(name) {
  const root = $("alg-viewer").shadowRoot;
  if (!root) return;
  root.querySelectorAll(".twisty-alg-grouping[data-combo]").forEach((g) => g.toggleAttribute("data-hl", g.dataset.combo === name));
}
$("combo-legend").addEventListener("pointerover", (e) => { const it = e.target.closest(".lg-item"); if (it) highlightGroups(it.dataset.combo); });
$("combo-legend").addEventListener("pointerleave", () => highlightGroups(null));

/* ---- custom combos ---- */
const MOVE_RE = /^[RLUDFBMESrludfbxyz](2'?|')?$/;
function validateCombo(name, moves, { except = null } = {}) {
  name = (name || "").trim().replace(/\s+/g, " ");
  if (!name) return { msg: "Give it a name." };
  const others = allCombos().filter((x) => x !== except);
  if (others.some((x) => x.name.toLowerCase() === name.toLowerCase())) return { msg: `There is already a combo called “${name}”.` };
  const raw = (moves || "").replace(/[′’‘`´]/g, "'").trim();
  if (!raw) return { msg: "Type the moves, for example R U2 R′ U′." };
  let toks;
  try { toks = [...new Alg(raw).experimentalLeafMoves()].map((m) => m.toString()); } // must parse with cubing's Alg
  catch { return { msg: "Those moves don’t parse. Use notation like R U R′ U′." }; }
  const bad = toks.find((t) => !MOVE_RE.test(t));
  if (bad) return { msg: `“${pretty(bad)}” isn’t a single cube move. Use moves like R, U′, F2, r, M, x.` };
  if (toks.length < 3) return { msg: "A combo needs at least three moves." };
  const key = toks.map(moveKey).join(" ");
  const same = others.find((x) => x.moves.split(" ").map(moveKey).join(" ") === key);
  if (same) return { msg: `Those moves are already “${same.name}”.` };
  return { ok: true, name, moves: toks.join(" ") };
}
function casesUsing(combo) {
  const out = [];
  for (const t of ["pll", "oll"]) DATA[t].forEach((c, i) => { if (segment(c).some((ch) => ch.combo === combo)) out.push({ t, i, c }); });
  return out;
}
/* Custom combos change the grouping (and so the played string) of every case that contains them. */
function combosChanged() {
  comboLibCache = null; segCache.clear();
  if (!$("learn").hidden && !info.playing) show(curIdx(), { scroll: false });
  renderComboList();
}
function addCombo(name, moves) {
  const v = validateCombo(name, moves);
  if (!v.ok) return v;
  const combo = { name: v.name, moves: v.moves };
  customCombos.push(combo);
  saveCombos(); combosChanged();
  const n = casesUsing(combo).length;
  return { ok: true, combo, n, msg: `Saved “${combo.name}”. It shows up in ${n} case${n === 1 ? "" : "s"}.` };
}

/* ---- Notation: the combo library ---- */
const expandedUse = new Set();
function openCase(t, i) {
  prefs.cur[t] = i;
  Object.assign(filters[t], { status: "all", group: "", q: "" });
  setTab(t);
}
function renderComboList() {
  const box = $("combo-list");
  box.innerHTML = "";
  for (const combo of allCombos()) {
    const used = casesUsing(combo);
    const shown = expandedUse.has(combo) ? used : used.slice(0, 8);
    const art = document.createElement("article");
    art.className = `combo-item${combo.builtin ? "" : " custom"}`;
    art.style.setProperty("--hue", `var(--hue-${hueOf(combo)})`);
    art.innerHTML = `
      <button type="button" class="ci-play" aria-label="Play ${esc(combo.name)} on the cube" title="Play on the cube"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>
      <div class="ci-body">
        <div class="ci-head"><strong class="ci-name">${esc(combo.name)}</strong>${combo.builtin ? "" : `<span class="ci-badge">Yours</span>`}<code class="ci-moves">${esc(pretty(combo.moves))}</code></div>
        ${combo.desc ? `<p class="ci-desc">${esc(combo.desc)}</p>` : ""}
        <div class="ci-used">${used.length
          ? `<span class="ci-used-label">Used in</span>${shown.map((u) => `<button type="button" class="chip mini" data-t="${u.t}" data-i="${u.i}" title="Open ${esc(u.c.name)}">${esc(u.c.name)}</button>`).join("")}${used.length > shown.length ? `<button type="button" class="chip mini more" aria-label="Show all ${used.length} cases">+${used.length - shown.length} more</button>` : ""}`
          : `<span class="ci-used-label">Not used in any case yet</span>`}</div>
      </div>
      ${combo.builtin ? "" : `<div class="ci-actions">
        <button type="button" class="icon-btn small ci-rename" aria-label="Rename ${esc(combo.name)}" title="Rename"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>
        <button type="button" class="icon-btn small ci-delete" aria-label="Delete ${esc(combo.name)}" title="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/></svg></button>
      </div>`}`;
    art.querySelector(".ci-play").onclick = () => {
      $$(".combo-item").forEach((x) => x.classList.toggle("playing", x === art));
      pickMove(combo.moves, combo.desc ? `${combo.name}: ${combo.desc}` : combo.name);
    };
    art.querySelectorAll(".chip.mini[data-t]").forEach((b) => (b.onclick = () => openCase(b.dataset.t, Number(b.dataset.i))));
    const more = art.querySelector(".chip.more");
    if (more) more.onclick = () => { expandedUse.add(combo); renderComboList(); };
    if (!combo.builtin) {
      art.querySelector(".ci-delete").onclick = () => {
        if (!confirm(`Delete your combo “${combo.name}”?`)) return;
        customCombos = customCombos.filter((x) => x !== combo);
        saveCombos(); combosChanged(); toast(`Deleted “${combo.name}”`);
      };
      art.querySelector(".ci-rename").onclick = () => startRename(art, combo);
    }
    box.append(art);
  }
}
function startRename(art, combo) {
  const form = document.createElement("form");
  form.className = "ci-rename-form";
  form.noValidate = true;
  form.innerHTML = `<label class="sr-only" for="ci-rename-input">New name for ${esc(combo.name)}</label><input id="ci-rename-input" type="text" maxlength="32" value="${esc(combo.name)}" autocomplete="off"><button type="submit" class="ci-save">Save</button><button type="button" class="ci-cancel">Cancel</button><span class="ci-err" role="alert"></span>`;
  art.querySelector(".ci-name").replaceWith(form);
  const input = form.querySelector("input");
  input.focus(); input.select();
  form.querySelector(".ci-cancel").onclick = () => renderComboList();
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); renderComboList(); } });
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = validateCombo(input.value, combo.moves, { except: combo });
    if (!v.ok) { form.querySelector(".ci-err").textContent = v.msg; return; }
    combo.name = v.name;
    saveCombos(); combosChanged(); toast(`Renamed to “${v.name}”`);
  };
}
$("combo-add").addEventListener("submit", (e) => {
  e.preventDefault();
  const msg = $("ca-msg");
  const r = addCombo($("ca-name").value, $("ca-moves").value);
  msg.textContent = r.msg;
  msg.classList.toggle("bad", !r.ok);
  if (r.ok) { $("ca-name").value = ""; $("ca-moves").value = ""; toast(r.msg); }
});

/* ------------------------------------------------------------------ learn view */
function renderAltSwitch(c) {
  const box = $("alt-switch");
  if (!c.alts) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = "";
  c.alts.forEach((v, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(i === c.altIdx));
    b.textContent = v.label;
    b.onclick = () => {
      if (i === c.altIdx) return;
      altPref[c.id] = i; localStorage.setItem("ll-alts", JSON.stringify(altPref));
      applyVariant(c); computeRegrip(c); segCache.delete(c.id);
      renderLists(); show(curIdx(), { scroll: false });
    };
    box.append(b);
  });
}
function show(i, { scroll = true } = {}) {
  const s = set();
  const idx = ((i % s.length) + s.length) % s.length;
  prefs.cur[learnTab] = idx; savePrefs();
  const c = s[idx];
  renderAltSwitch(c);
  clearTimers();
  player.pause();
  player.experimentalSetupAnchor = "start";
  player.experimentalSetupAlg = c.setup;
  player.alg = playAlg(c);
  player.timestamp = 0;
  player.jumpToStart();
  computeLeaves(c);
  setViewerCombos($("alg-viewer"), c);
  renderLegend(c);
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
  const mine = times.filter((r) => r.id === c.id);
  if (!mine.length) { $("case-practice").textContent = "–"; $("case-practice-sub").textContent = "not timed yet"; return; }
  const avg = mine.reduce((a, r) => a + r.t, 0) / mine.length / 1000;
  $("case-practice").textContent = `avg ${avg.toFixed(1)} s`;
  $("case-practice-sub").textContent = `${mine.length} solve${mine.length === 1 ? "" : "s"}`;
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
  $("keys-foot-practice").hidden = t !== "practice";
  if (t !== "practice") { if (tState === "run") cancelRun(); cancelArm(); }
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
  if (t === "practice") enterPractice();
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

/* ------------------------------------------------------------------ practice: scramble-and-time drill */
/* A random scramble sets up one case from the pool; the owner does it on his cube, then times the solve
   with a standard cube timer (hold Space or the timer, release to start, any key or a tap stops). */
const pPlayer = $("p-player");
const SETS = ["pll", "oll"];
const caseById = new Map([...DATA.pll, ...DATA.oll].map((c) => [c.id, c]));
const setOf = (id) => (DATA.pll.some((c) => c.id === id) ? "pll" : "oll");
const chipLabel = (c) => (c.num ? String(c.num) : c.id);
const poolOrder = (set) => [...DATA[set]].sort((a, b) => (a.num && b.num ? a.num - b.num : a.id.localeCompare(b.id)));

const poolStore = load("ll-pool", {});
function poolIds(set) {
  const valid = new Set(DATA[set].map((c) => c.id));
  if (Array.isArray(poolStore[set])) return poolStore[set].filter((id) => valid.has(id) && SCRAMBLES[id]?.length);
  const learned = DATA[set].filter((c) => store[c.id]).map((c) => c.id); // default: learned, or all if none
  return (learned.length ? learned : DATA[set].map((c) => c.id)).filter((id) => SCRAMBLES[id]?.length);
}
function setPool(set, ids) {
  poolStore[set] = ids;
  localStorage.setItem("ll-pool", JSON.stringify(poolStore));
}

let times = load("ll-times", []);
if (!Array.isArray(times)) times = [];
const saveTimes = () => localStorage.setItem("ll-times", JSON.stringify(times));
const fmt = (ms) => {
  const s = ms / 1000;
  return s < 60 ? s.toFixed(2) : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
};

/* ---- scramble ---- */
/* The scramble on screen is kept across reloads, so the case named after a solve always belongs to the
   scramble you actually did, even if the page reloaded while you were scrambling. */
const loadCur = () => { const c = load("ll-cur", null); return c && SCRAMBLES[c.id]?.includes(c.s) ? c : null; };
let cur = loadCur(); // { id, s }
let last = null; // the last recorded solve
/* How likely each case in the pool is to come up next.
   Slower: the case's last-5 average compared with the middle case of the pool, squared, kept between ½× and 4×
   (a case 1.5× slower than the middle comes up about 2.3× as often). Cases never timed count as fairly slow (1.5×).
   Newer: fewer timed solves weigh more: 3× with none, 2× after one, about 1.3× after five, fading toward 1×. */
function caseWeights(ids) {
  const byId = new Map(ids.map((id) => [id, []]));
  for (const r of times) if (byId.has(r.id)) byId.get(r.id).push(r.t); // oldest first
  const last5 = (ts) => { const l = ts.slice(-5); return l.reduce((x, y) => x + y, 0) / l.length; };
  const avgs = [...byId.values()].filter((ts) => ts.length).map(last5).sort((x, y) => x - y);
  const mid = avgs.length ? (avgs[(avgs.length - 1) >> 1] + avgs[avgs.length >> 1]) / 2 : 0;
  return ids.map((id) => {
    const ts = byId.get(id);
    const slower = ts.length && mid ? Math.min(4, Math.max(0.5, (last5(ts) / mid) ** 2)) : 1.5;
    const newer = 1 + 2 / (1 + ts.length);
    return slower * newer;
  });
}
function newScramble() {
  const ids = poolIds(prefs.pset);
  if (!ids.length) { cur = null; renderScramble(); return; }
  // Slower and newer cases come up more often (see caseWeights); any case can still come up next,
  // repeats included, so the next case can't be guessed. Only the exact same scramble never repeats.
  const w = caseWeights(ids);
  let r = Math.random() * w.reduce((x, y) => x + y, 0), k = 0;
  for (; k < ids.length - 1; k++) { r -= w[k]; if (r < 0) break; }
  const id = ids[k];
  const list = SCRAMBLES[id];
  const fresh = list.filter((x) => !cur || x !== cur.s);
  const from = fresh.length ? fresh : list;
  cur = { id, s: from[Math.floor(Math.random() * from.length)] };
  localStorage.setItem("ll-cur", JSON.stringify(cur));
  renderScramble();
  if (cubeMode !== "watch") setCubeMode($("d-showcube").checked ? "scramble" : "hidden");
}
function renderScramble() {
  const n = poolIds(prefs.pset).length;
  $("d-meta").textContent = `${prefs.pset.toUpperCase()} · ${n} case${n === 1 ? "" : "s"} in the pool${n > 1 ? " · slower and newer cases come up more" : ""}`;
  $("d-scramble").textContent = cur ? pretty(cur.s) : "Pick at least one case to get a scramble.";
  $("d-scramble").classList.toggle("empty", !cur);
  $("d-copy").disabled = !cur;
  $("d-timer").classList.toggle("disabled", !cur);
}

/* ---- timer ---- */
let tState = "idle"; // idle | hold | ready | run
let holdTimer = 0, t0 = 0, raf = 0, swallowKey = null, ignoreUp = false, swallowClick = false;
const timeEl = $("d-time"), timerEl = $("d-timer");
function setTimerState(s) {
  tState = s;
  timerEl.dataset.state = s;
}
function armStart() {
  if (tState !== "idle" || !cur) return;
  setTimerState("hold");
  holdTimer = setTimeout(() => {
    if (tState !== "hold") return;
    setTimerState("ready");
    timeEl.textContent = fmt(0);
  }, 300);
}
function cancelArm() {
  clearTimeout(holdTimer);
  if (tState === "hold" || tState === "ready") setTimerState("idle");
}
function armRelease() {
  if (tState === "ready") startRun();
  else if (tState === "hold") cancelArm();
}
function startRun() {
  setTimerState("run");
  t0 = performance.now();
  if (cubeMode === "watch") setCubeMode($("d-showcube").checked ? "scramble" : "hidden");
  const tick = () => { timeEl.textContent = fmt(performance.now() - t0); raf = requestAnimationFrame(tick); };
  tick();
}
function stopRun() {
  const t = Math.round(performance.now() - t0);
  cancelAnimationFrame(raf);
  setTimerState("idle");
  timeEl.textContent = fmt(t);
  last = { id: cur.id, t, s: cur.s, at: Date.now() };
  times.push(last);
  if (times.length > 2000) times.splice(0, times.length - 2000);
  saveTimes();
  showResult(last);
  newScramble();
  renderStats();
}
function cancelRun() {
  cancelAnimationFrame(raf);
  setTimerState("idle");
  timeEl.textContent = fmt(0);
  toast("Solve cancelled, not recorded");
}
timerEl.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || tState === "run") return; // a running timer is stopped by the document listener
  e.preventDefault();
  try { timerEl.setPointerCapture(e.pointerId); } catch {} // keep the release even if the finger drifts
  armStart();
});
timerEl.addEventListener("pointerup", () => { if (ignoreUp) { ignoreUp = false; return; } armRelease(); });
timerEl.addEventListener("pointercancel", () => { ignoreUp = false; cancelArm(); });
timerEl.addEventListener("contextmenu", (e) => e.preventDefault());
// While running, a tap anywhere stops the clock (and that tap does nothing else).
document.addEventListener("pointerdown", (e) => {
  if (tab !== "practice" || tState !== "run") return;
  e.preventDefault();
  e.stopPropagation(); // the stopping tap must not also arm the timer again
  stopRun();
  ignoreUp = true; swallowClick = true;
}, true);
document.addEventListener("click", (e) => { if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("keyup", (e) => {
  if (tab !== "practice") return;
  if (swallowKey !== null && (e.code || e.key) === swallowKey) { swallowKey = null; e.preventDefault(); return; } // the stopping press
  if (e.key === " ") { e.preventDefault(); armRelease(); }
});
addEventListener("blur", () => { cancelArm(); swallowKey = null; });

/* ---- result + watch ---- */
let solveCtx = null;
async function solveCtxReady() {
  if (!solveCtx) {
    const kp = await pPlayer.experimentalModel.kpuzzle.get();
    const rots = [];
    for (const a of ["", "x", "x2", "x'", "z", "z'"]) for (const b of ["", "y", "y2", "y'"]) rots.push(`${a} ${b}`.trim());
    solveCtx = { kp, solved: kp.defaultPattern(), rots };
  }
  return solveCtx;
}
const AUFS = ["", "U", "U2", "U'"];
const algBody = (c) => upM2(segment(c).filter((ch) => !ch.tail).map((ch) => (ch.wrap ? `(${ch.moves})` : ch.moves)).join(" "));
const joinAlg = (...parts) => parts.filter(Boolean).join(" ");
/* AUFs around the case's algorithm for this scramble. PLL: pre + alg + auf + r + post must solve the cube;
   OLL: after pre + alg the F2L is intact and the whole top layer is oriented (no post). */
async function solveFor(rec) {
  const c = caseById.get(rec.id);
  const { solved, rots } = await solveCtxReady();
  const start = solved.applyAlg(rec.s);
  const body = algBody(c);
  if (setOf(c.id) === "pll") {
    const rs = [...new Set([REGRIP[c.id] || "", ...rots])];
    for (const r of rs) for (const pre of AUFS) for (const post of AUFS) {
      if (start.applyAlg(joinAlg(pre, body, c.auf, r, post)).isIdentical(solved)) return { c, pre, post, alg: joinAlg(pre, body, c.auf, r, post) };
    }
  } else {
    const E0 = solved.patternData.EDGES, C0 = solved.patternData.CORNERS, X0 = solved.patternData.CENTERS;
    for (const pre of AUFS) {
      const alg = joinAlg(pre, body, c.auf, REGRIP[c.id] || "");
      const { EDGES: E, CORNERS: C, CENTERS: X } = start.applyAlg(alg).patternData;
      const f2l = [4, 5, 6, 7, 8, 9, 10, 11].every((i) => E.pieces[i] === E0.pieces[i] && E.orientation[i] === E0.orientation[i])
        && [4, 5, 6, 7].every((i) => C.pieces[i] === C0.pieces[i] && C.orientation[i] === C0.orientation[i])
        && X.pieces.every((p, i) => p === X0.pieces[i]);
      if (f2l && [0, 1, 2, 3].every((i) => E.orientation[i] === 0 && C.orientation[i] === 0)) return { c, pre, post: "", alg };
    }
  }
  return null;
}
function showResult(rec) {
  const c = caseById.get(rec.id);
  $("d-result").hidden = false;
  $("d-case").textContent = c.name;
  $("d-last").textContent = `${fmt(rec.t)} s`;
  $("d-aufs").textContent = "";
  $("d-rscr").textContent = `Scramble: ${pretty(rec.s)}`;
  solveFor(rec).then((r) => {
    if (rec !== last || !r) return;
    const bits = [r.pre && `pre-AUF ${pretty(r.pre)}`, r.post && `post-AUF ${pretty(r.post)}`].filter(Boolean);
    $("d-aufs").textContent = bits.length ? bits.join(" · ") : "no AUF needed";
  });
}
let cubeMode = "hidden"; // hidden | scramble | watch
function setCubeMode(mode) {
  cubeMode = mode;
  $("d-cube").hidden = mode === "hidden";
  $("d-solution").hidden = mode !== "watch";
  clearTimeout(watchTimer);
  pPlayer.pause();
  if (mode === "scramble" && cur) {
    pPlayer.experimentalSetupAnchor = "start";
    pPlayer.experimentalSetupAlg = `z2 ${cur.s}`;
    pPlayer.alg = "";
    $("d-cube-label").textContent = "Your scramble, before you solve it";
  } else if (mode === "hidden") {
    $("d-cube-label").textContent = "";
  }
}
let watchTimer = 0;
async function watchLast() {
  if (!last || tState !== "idle") return;
  const rec = last;
  const r = await solveFor(rec);
  if (!r || rec !== last) return;
  setCubeMode("watch");
  pPlayer.experimentalSetupAnchor = "start";
  pPlayer.experimentalSetupAlg = `z2 ${rec.s}`;
  pPlayer.alg = r.alg;
  pPlayer.tempoScale = prefs.speed;
  pPlayer.timestamp = 0;
  pPlayer.jumpToStart();
  setViewerCombos($("p-alg-viewer"), r.c);
  const bits = [r.pre && `pre-AUF ${pretty(r.pre)}`, r.post && `post-AUF ${pretty(r.post)}`].filter(Boolean);
  $("d-cube-label").textContent = `${r.c.name}${bits.length ? ` · ${bits.join(" · ")}` : ""}`;
  $("d-cube").scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  watchTimer = setTimeout(() => pPlayer.play(), 700); // a beat on the scrambled state first
}

/* ---- pool ---- */
function renderPool() {
  const set = prefs.pset;
  $$("#d-set button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.set === set)));
  const ids = new Set(poolIds(set));
  $("d-chips").classList.toggle("oll", set === "oll");
  $("d-chips").innerHTML = poolOrder(set).map((c) => `<button type="button" class="pchip" data-id="${esc(c.id)}" aria-pressed="${ids.has(c.id)}" title="${esc(c.name)}">${esc(chipLabel(c))}</button>`).join("");
  $("d-pool-count").textContent = `${ids.size} of ${DATA[set].length}`;
}
$("d-chips").addEventListener("click", (e) => {
  const b = e.target.closest(".pchip");
  if (!b) return;
  const set = prefs.pset, ids = new Set(poolIds(set));
  ids.has(b.dataset.id) ? ids.delete(b.dataset.id) : ids.add(b.dataset.id);
  setPool(set, [...ids]);
  poolChanged();
});
$$(".d-pool-actions [data-pick]").forEach((b) => (b.onclick = () => {
  const set = prefs.pset;
  const pick = b.dataset.pick;
  setPool(set, pick === "all" ? DATA[set].map((c) => c.id) : pick === "none" ? [] : DATA[set].filter((c) => store[c.id]).map((c) => c.id));
  poolChanged();
}));
$$("#d-set button").forEach((b) => (b.onclick = () => {
  if (prefs.pset === b.dataset.set) return;
  prefs.pset = b.dataset.set; savePrefs();
  cur = null;
  poolChanged();
}));
function poolChanged() {
  renderPool();
  if (!cur || !poolIds(prefs.pset).includes(cur.id)) newScramble();
  else renderScramble();
  renderStats();
}

/* ---- stats ---- */
function avgOf(list, n) {
  if (list.length < n) return null;
  const xs = list.slice(-n).map((r) => r.t).sort((a, b) => a - b).slice(1, -1); // drop best and worst
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function renderStats() {
  const set = prefs.pset;
  const mine = times.filter((r) => caseById.has(r.id) && setOf(r.id) === set);
  const n = mine.length;
  const best = n ? Math.min(...mine.map((r) => r.t)) : null;
  const mean = n ? mine.reduce((a, r) => a + r.t, 0) / n : null;
  const show = (v) => (v === null ? "–" : fmt(v));
  $("st-n").textContent = n;
  $("st-best").textContent = show(best);
  $("st-mean").textContent = show(mean);
  $("st-ao5").textContent = show(avgOf(mine, 5));
  $("st-ao12").textContent = show(avgOf(mine, 12));
  // times, newest first
  $("d-empty").hidden = n > 0;
  $("d-dellast").disabled = $("d-clear").disabled = !n;
  $("d-times").innerHTML = mine.slice(-100).reverse().map((r, k) => {
    const c = caseById.get(r.id);
    return `<li${r.t === best ? ' class="pb"' : ""}><span class="tn">${n - k}</span><span class="tc" title="${esc(pretty(r.s))}">${esc(c.name)}</span><span class="tt">${fmt(r.t)}</span><button type="button" class="tx" data-at="${r.at}" aria-label="Delete ${fmt(r.t)} (${esc(c.name)})" title="Delete">×</button></li>`;
  }).join("");
  // average for every case timed in this set: all solves and the last 5, slowest first
  const per = new Map();
  for (const r of mine) { if (!per.has(r.id)) per.set(r.id, []); per.get(r.id).push(r.t); } // oldest first
  const avgMs = (ts) => ts.reduce((x, y) => x + y, 0) / ts.length;
  const rows = [...per].map(([id, ts]) => ({ c: caseById.get(id), n: ts.length, avg: avgMs(ts), last5: avgMs(ts.slice(-5)) }))
    .sort((a, b) => b.avg - a.avg);
  $("d-slow").hidden = !rows.length;
  $("d-slow").innerHTML = `<span class="label">Average by case · tap to study</span>
    <table class="d-pc"><thead><tr><th>Case</th><th>Solves</th><th>Average</th><th>Last 5</th></tr></thead><tbody>${rows.map((x) => {
      const trend = x.n > 5 ? (x.last5 < x.avg * 0.97 ? "up" : x.last5 > x.avg * 1.03 ? "down" : "") : "";
      return `<tr data-id="${esc(x.c.id)}" tabindex="0" title="Open ${esc(x.c.name)}"><td>${esc(x.c.name)}</td><td>${x.n}</td><td>${fmt(x.avg)}</td><td class="${trend}${x.n < 5 ? " few" : ""}"${x.n < 5 ? ` title="Only ${x.n} solve${x.n === 1 ? "" : "s"} so far"` : ""}>${fmt(x.last5)}</td></tr>`;
    }).join("")}</tbody></table>`;
}
$("d-times").addEventListener("click", (e) => {
  const b = e.target.closest(".tx");
  if (!b) return;
  const i = times.findIndex((r) => String(r.at) === b.dataset.at);
  if (i >= 0) { times.splice(i, 1); saveTimes(); renderStats(); }
});
$("d-dellast").onclick = () => {
  for (let i = times.length - 1; i >= 0; i--) if (caseById.has(times[i].id) && setOf(times[i].id) === prefs.pset) { times.splice(i, 1); break; }
  saveTimes(); renderStats();
};
$("d-clear").onclick = () => {
  const set = prefs.pset;
  const n = times.filter((r) => caseById.has(r.id) && setOf(r.id) === set).length;
  if (!n || !confirm(`Delete all ${n} ${set.toUpperCase()} times? This can't be undone.`)) return;
  times = times.filter((r) => !(caseById.has(r.id) && setOf(r.id) === set));
  saveTimes(); renderStats();
};
$("d-slow").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest("[data-id]")) e.target.click(); });
$("d-slow").addEventListener("click", (e) => {
  const b = e.target.closest("[data-id]");
  if (!b) return;
  const t = setOf(b.dataset.id);
  openCase(t, DATA[t].findIndex((c) => c.id === b.dataset.id));
});
$("d-new").onclick = () => { if (tState === "idle") newScramble(); };
$("d-copy").onclick = (e) => cur && copyText(cur.s, e.currentTarget);
$("d-watch").onclick = watchLast;
$("d-showcube").onchange = (e) => setCubeMode(e.target.checked ? "scramble" : "hidden");
function enterPractice() {
  renderPool();
  if (!cur || !poolIds(prefs.pset).includes(cur.id)) newScramble();
  else renderScramble();
  renderStats();
}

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
]; // named move combos (sexy move, sledgehammer, …) live in the "Move combos" section below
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
  $("n-move").classList.toggle("long", m.length > 5);
  $("n-desc").textContent = label;
  $$("#n-groups button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
  if (!m.includes(" ")) $$(".combo-item").forEach((x) => x.classList.remove("playing"));
  if (play) setTimeout(() => nPlayer.play(), 300);
}
for (const [title, moves] of MOVES) {
  const g = document.createElement("div");
  g.className = "n-group";
  g.innerHTML = `<h2>${title}</h2><div class="n-moves"></div>`;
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
  if (tab === "practice" && tState === "run") {
    e.preventDefault();
    swallowKey = e.code || e.key; // its keyup must not arm a new solve
    e.key === "Escape" ? cancelRun() : stopRun();
    return;
  }
  if (tab === "practice" && swallowKey !== null) { e.preventDefault(); return; } // the stopping key is still held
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
      "-": () => bumpSpeed(-1), "_": () => bumpSpeed(-1), "+": () => bumpSpeed(1), "=": () => bumpSpeed(1), "0": () => resetView(player),
    };
    const fn = map[k.length === 1 ? k.toLowerCase() : k];
    if (fn) { e.preventDefault(); fn(); }
  } else if (tab === "practice") {
    const kk = k.toLowerCase();
    if (k === " ") { e.preventDefault(); if (!e.repeat) armStart(); }
    else if (kk === "n" && tState === "idle") { e.preventDefault(); newScramble(); }
    else if (kk === "w") { e.preventDefault(); watchLast(); }
    else if (k === "0") { e.preventDefault(); resetView(pPlayer); }
  } else if (tab === "notation") {
    if (k === " ") { e.preventDefault(); $("n-replay").click(); }
    else if (k === "0") { e.preventDefault(); resetView(nPlayer); }
  }
});
/* ------------------------------------------------------------------ 3D view reset
   Dragging a cube tilts the camera. A small "Reset view" button appears on that cube once it has
   been moved; it (or the 0 key, or a double-click on the cube) puts the camera back to the start. */
const VIEW_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/><path d="M12 9.5v5M9.5 12h5"/></svg>';
const angleGap = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const viewResets = new Map();
function attachViewReset(p, host, corner) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `view-reset ${corner}`;
  btn.title = "Reset the cube's tilt (0, or double-click the cube)";
  btn.setAttribute("aria-label", "Reset the cube's tilt");
  btn.tabIndex = -1;
  btn.innerHTML = `${VIEW_ICON}<span>Reset view</span>`;
  host.append(btn);
  const scene = p.experimentalModel.twistySceneModel;
  let home = null;
  const reset = () => { if (home) scene.orbitCoordinatesRequest.set({ latitude: home.latitude, longitude: home.longitude }); };
  scene.orbitCoordinates.get().then((oc) => {
    home = { latitude: oc.latitude, longitude: oc.longitude };
    scene.orbitCoordinates.addFreshListener((now) => {
      const moved = angleGap(now.latitude, home.latitude) > 0.5 || angleGap(now.longitude, home.longitude) > 0.5;
      btn.classList.toggle("on", moved);
      btn.tabIndex = moved ? 0 : -1;
    });
  }).catch(() => {});
  btn.addEventListener("click", (e) => { e.stopPropagation(); reset(); });
  p.addEventListener("dblclick", (e) => { e.preventDefault(); reset(); });
  viewResets.set(p, reset);
  return reset;
}
customElements.whenDefined("twisty-player").then(() => {
  attachViewReset(player, $("cube-wrap"), "tr");
  attachViewReset(pPlayer, document.querySelector(".p-cube"), "br");
  attachViewReset(nPlayer, document.querySelector(".n-cube"), "tr");
});
const resetView = (p) => viewResets.get(p)?.();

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
  renderComboList();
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
