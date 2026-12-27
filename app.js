import { Alg } from "./entry.js";
import { DATA } from "./data.js?v=8";

const $ = (id) => document.getElementById(id);
const SEED = ["Aa", "Ab", "F", "Gd", "Ra", "Rb", "T", "H", "Ua", "Ub", "Z"];
const store = JSON.parse(localStorage.getItem("ll-learned") || "null") || Object.fromEntries(SEED.map((id) => [id, true]));
const save = () => localStorage.setItem("ll-learned", JSON.stringify(store));
const pretty = (alg) => alg.replace(/'/g, "′");
const odds = (c) => `1 in ${Math.round(c.den / c.n)} solves (${((100 * c.n) / c.den).toFixed(1)}%)`;

const READ = {
  pll: "How to read the side stickers: headlights are two matching corner stickers with a different color between them. A bar is all three stickers on a side the same color. A block is two matching stickers next to each other.",
  oll: "Every OLL case is listed with the shape the yellow stickers make on top. Grey stickers in the picture aren't yellow, so you only have to look for the yellow pattern.",
};

let tab = "pll";
let current = { pll: 0, oll: 0 };
const player = $("player");

function list() { return tab === "oll" ? DATA.oll : DATA.pll; }

function show(i, play = true) {
  const set = list();
  current[tab] = (i + set.length) % set.length;
  const c = set[current[tab]];
  $("case-title").textContent = `${current[tab] + 1}. ${c.name}`;
  $("case-prob").textContent = odds(c);
  $("case-moves").textContent = `${c.moves} moves`;
  $("case-group").textContent = c.group;
  $("case-hint").textContent = tab === "pll" ? `What to look for: ${c.hint}.${c.auf ? ` The last ${pretty(c.auf)} just lines up the top layer.` : ""}` : `Shape on top: ${c.group}. ${c.edges} of 4 edges already yellow on top.`;
  player.experimentalSetupAnchor = "start";
  player.experimentalSetupAlg = c.setup;
  player.alg = c.auf ? `${c.alg} ${c.auf}` : c.alg;
  player.timestamp = 0;
  $("learned-box").checked = !!store[c.id];
  document.querySelectorAll(".row").forEach((r) => r.classList.toggle("active", r.dataset.i == current[tab]));
  if (play) setTimeout(() => player.play(), 1500);
}

const COLORS = { Y: "#ffd500", G: "#009b48", O: "#ff5800", B: "#0046ad", R: "#c41e3a" };
function thumb(c, onlyYellow) {
  const rows = c.grid.split(";").map((r) => r.split(","));
  let out = `<svg viewBox="0 0 50 50" width="64" height="64" role="img" aria-label="${c.name} pattern">`;
  rows.forEach((row, y) => row.forEach((col, x) => {
    const side = x === 0 || y === 0 || x === 4 || y === 4;
    if ((x === 0 || x === 4) && (y === 0 || y === 4)) return;
    if (side && !col) return;
    const fill = onlyYellow ? (col === "Y" ? COLORS.Y : side ? null : "var(--muted)") : COLORS[col];
    if (!fill) return;
    const w = side ? (x === 0 || x === 4 ? [3, 10] : [10, 3]) : [10, 10];
    const px = x === 0 ? 4 : x === 4 ? 43 : 8 + (x - 1) * 11.5 + 0.5;
    const py = y === 0 ? 4 : y === 4 ? 43 : 8 + (y - 1) * 11.5 + 0.5;
    out += `<rect x="${px}" y="${py}" width="${w[0]}" height="${w[1]}" rx="1.5" fill="${fill}" stroke="rgba(0,0,0,.35)" stroke-width=".5"/>`;
  }));
  return out + "</svg>";
}

function renderList() {
  const set = list();
  const done = set.filter((c) => store[c.id]).length;
  $("progress").textContent = `${done} of ${set.length} learned`;
  $("how-to-read").textContent = READ[tab];
  const box = $("list");
  box.innerHTML = "";
  set.forEach((c, i) => {
    const row = document.createElement("div");
    row.className = "row flex items-center gap-3 rounded-md p-2";
    row.dataset.i = i;
    row.innerHTML = `
      <span class="text-muted-foreground text-ui-xs" style="width:22px;text-align:right">${i + 1}</span>
      <div class="thumb">${thumb(c, tab === "oll")}</div>
      <div class="flex-1 min-w-0">
        <div class="text-ui-sm"><strong>${c.name}</strong> <span class="text-muted-foreground">${c.group}</span></div>
        <div class="text-ui-xs text-muted-foreground">${odds(c)}, ${c.moves} moves</div>
        <div class="text-ui-xs" style="font-family: var(--font-mono, monospace)">${pretty(c.alg)}</div>
      </div>
      <input type="checkbox" aria-label="Learned ${c.name}" ${store[c.id] ? "checked" : ""}>`;
    row.querySelector("input").addEventListener("click", (e) => {
      e.stopPropagation();
      store[c.id] = e.target.checked;
      save();
      renderList();
    });
    row.addEventListener("click", () => {
      show(i);
      $("learn").scrollIntoView({ behavior: "smooth" });
    });
    box.append(row);
  });
  document.querySelectorAll(".row").forEach((r) => r.classList.toggle("active", r.dataset.i == current[tab]));
}

function setTab(t) {
  tab = t === "practice" || t === "notation" ? tab : t;
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === t));
  $("learn").hidden = !(t === "pll" || t === "oll");
  $("practice").hidden = t !== "practice";
  $("notation").hidden = t !== "notation";
  if (t === "pll" || t === "oll") { renderList(); show(current[tab], false); }
  if (t === "practice" && !practiceCase) nextPractice();
}

document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
$("prev").onclick = () => show(current[tab] - 1);
$("next").onclick = () => show(current[tab] + 1);
$("speed").onchange = (e) => { player.tempoScale = Number(e.target.value); };
$("learned-box").onchange = (e) => { store[list()[current[tab]].id] = e.target.checked; save(); renderList(); };

// Practice
const pPlayer = $("p-player");
let practiceCase = null, pAuf = "", seen = 0;
function nextPractice() {
  const which = $("p-set").value;
  let pool = which === "both" ? [...DATA.pll, ...DATA.oll] : DATA[which];
  let note = "";
  if ($("p-learned").checked) {
    const mine = pool.filter((c) => store[c.id]);
    if (mine.length) pool = mine;
    else note = "You haven't ticked any cases as learned yet, so this draws from all of them.";
  }
  const total = pool.reduce((s, c) => s + c.n / c.den, 0);
  let r = Math.random() * total;
  practiceCase = pool.find((c) => (r -= c.n / c.den) < 0) || pool[pool.length - 1];
  pAuf = ["", "U", "U2", "U'"][Math.floor(Math.random() * 4)];
  pPlayer.experimentalSetupAnchor = "start";
  pPlayer.experimentalSetupAlg = `${practiceCase.setup} ${pAuf}`;
  pPlayer.alg = "";
  pPlayer.timestamp = 0;
  $("p-answer").textContent = note;
  seen++;
  $("p-score").textContent = `${seen} case${seen > 1 ? "s" : ""} this session`;
}
$("p-reveal").onclick = () => {
  const c = practiceCase;
  const undo = pAuf ? new Alg(pAuf).invert().toString() + " " : "";
  $("p-answer").innerHTML = `<strong>${c.name}</strong>, ${odds(c)}. ${undo ? `Turn the top first (${pretty(undo.trim())}), then: ` : ""}<span style="font-family: var(--font-mono, monospace)">${pretty(c.alg)}</span>${c.auf ? ` then ${pretty(c.auf)} to line up the top` : ""}`;
  pPlayer.alg = undo + c.alg + (c.auf ? " " + c.auf : "");
  pPlayer.timestamp = 0;
  setTimeout(() => pPlayer.play(), 300);
};
$("p-next").onclick = () => { $("p-answer").textContent = ""; nextPractice(); };
$("p-set").onchange = () => { $("p-answer").textContent = ""; nextPractice(); };
$("p-learned").onchange = () => { $("p-answer").textContent = ""; nextPractice(); };

// Notation
const MOVES = [
  ["R", "Right face clockwise"], ["R'", "Right face counterclockwise"], ["R2", "Right face half turn"],
  ["L", "Left face clockwise"], ["L'", "Left face counterclockwise"], ["U", "Top face clockwise"],
  ["U'", "Top face counterclockwise"], ["U2", "Top face half turn"], ["F", "Front face clockwise"],
  ["F'", "Front face counterclockwise"], ["D", "Bottom face clockwise"], ["D'", "Bottom face counterclockwise"],
  ["B", "Back face clockwise"], ["B'", "Back face counterclockwise"], ["M", "Middle slice, same way as L"],
  ["M'", "Middle slice, same way as R"], ["r", "Right two layers, same way as R"], ["r'", "Right two layers counterclockwise"],
  ["l", "Left two layers, same way as L"], ["f", "Front two layers, same way as F"], ["x", "Whole cube, same way as R"],
  ["x'", "Whole cube, same way as R′"], ["y", "Whole cube, same way as U"], ["y'", "Whole cube, same way as U′"],
];
const nPlayer = $("n-player");
for (const [m, label] of MOVES) {
  const b = document.createElement("button");
  b.textContent = pretty(m);
  b.onclick = () => {
    nPlayer.alg = m;
    nPlayer.timestamp = 0;
    $("n-label").textContent = `${pretty(m)}: ${label}`;
    setTimeout(() => nPlayer.play(), 150);
  };
  $("n-moves").append(b);
}

setTab("pll");
