/**
 * Joint Mode – Mobile web game with 3D dice
 * Enhancements:
 *  - Stop/Result button to see live results any time
 *  - Track 'hardeste ting' and 'længste hold'
 *  - Live podium in HUD (1./2./3. plads)
 *  - Cleaner status with progress bars
 *  - Safer prompt parsing + stats update on 'Udført'
 */

const TILES = 30
const DIE_SIDES = 6

// DOM refs
const els = {
  setup: document.getElementById("setup"),
  game: document.getElementById("game"),
  addPlayer: document.getElementById("addPlayer"),
  startBtn: document.getElementById("startBtn"),
  playersWrap: document.querySelector(".players"),
  board: document.getElementById("board"),
  roundLbl: document.getElementById("roundLbl"),
  turnLbl: document.getElementById("turnLbl"),
  score: document.getElementById("score"),
  // 3D dice
  cube: document.getElementById("cube"),
  diceVal: document.getElementById("diceVal"),
  sparkle: document.getElementById("sparkle"),
  // modal
  actionModal: document.getElementById("actionModal"),
  actionTitle: document.getElementById("actionTitle"),
  actionText: document.getElementById("actionText"),
  actionConfirm: document.getElementById("actionConfirm"),
  // results (replaces winners modal)
  resultsModal: document.getElementById("resultsModal"),
  winnersList: document.getElementById("winnersList"),
  hardestLbl: document.getElementById("hardestLbl"),
  longestHoldLbl: document.getElementById("longestHoldLbl"),
  resumeBtn: document.getElementById("resumeBtn"),
  restartBtn: document.getElementById("restartBtn"),
  stopBtn: document.getElementById("stopBtn"),
  pod1: document.getElementById("pod1"),
  pod2: document.getElementById("pod2"),
  pod3: document.getElementById("pod3"),
}

// App state
const state = {
  players: [], // { name, pos, id, visited:Set, finished, out, stats:{} }
  turn: 0,
  round: 1,
  started: false,
  animating: false,
  lastFace: 1, // last dice face shown
  totalPlayers: 0,
  finishedOrder: [], // [{name,id} in order]
  eliminated: [], // [{name,id}] eliminated by 'Fejlet'
  firstPromptShown: false,
  currentPrompt: null, // {text, puffs, hold, difficulty}
}

// ============ Setup ============
els.addPlayer.addEventListener("click", () => {
  const row = document.createElement("div")
  row.className = "player-row"
  const idx = els.playersWrap.querySelectorAll(".player-input").length + 1
  row.innerHTML = `<input class="player-input" placeholder="Spiller ${idx}" />`
  els.playersWrap.appendChild(row)
})

els.startBtn.addEventListener("click", () => {
  const inputs = Array.from(document.querySelectorAll(".player-input"))
  const names = inputs.map((i) => i.value.trim()).filter(Boolean)
  if (names.length < 2) {
    alert("Tilføj mindst 2 spillere.")
    return
  }
  state.players = names.map((n, i) => ({
    name: n,
    pos: 0,
    id: i,
    visited: new Set(),
    finished: false,
    out: false,
    _hit420: false,
    moves: 0,
    stats: {
      totalPuffs: 0,
      totalHold: 0,
      maxHold: 0,
      maxDifficulty: 0, // puffs * hold
      hardestText: null,
    },
  }))
  state.turn = 0
  state.round = 1
  state.started = true
  state.totalPlayers = state.players.length
  state.firstPromptShown = false
  state.currentPrompt = null

  document.getElementById("setup").classList.add("hidden")
  document.getElementById("game").classList.remove("hidden")
  buildBoard()
  renderAll()

  // Initialize dice to face 1
  els.cube.style.transform = faceRotation[1]
  state.lastFace = 1

  // First prompt
  showJointAction()
})

if (els.stopBtn) {
  els.stopBtn.addEventListener("click", () => {
    showResults()
  })
}

// ============ Board ============
function buildBoard() {
  els.board.innerHTML = ""
  for (let i = 0; i < TILES; i++) {
    const tile = document.createElement("div")
    tile.className = "tile"
    if (i === 0) tile.classList.add("start")
    if (i === TILES - 1) tile.classList.add("finish")
    tile.dataset.idx = i
    // Labels: Start, 1..TILES-2, Slut
    if (i === 0) tile.textContent = "Start"
    else if (i === TILES - 1) tile.textContent = "Slut"
    else tile.textContent = String(i)
    els.board.appendChild(tile)
  }
  placePawns()
}

function placePawns() {
  Array.from(document.querySelectorAll(".pawn")).forEach((p) => p.remove())
  state.players.forEach((p, i) => {
    const tile = els.board.querySelector(`.tile[data-idx="${p.pos}"]`)
    const pawn = document.createElement("div")
    pawn.className = "pawn " + ["one", "two", "three", "four", "five", "six"][i % 6]
    pawn.title = p.name
    pawn.dataset.pid = p.id
    pawn.style.left = 4 + (i % 3) * 14 + "px"
    pawn.style.bottom = 4 + Math.floor(i / 3) * 14 + "px"
    tile.appendChild(pawn)
  })
}

// ============ Game flow ============
function getCurrent() {
  return state.players[state.turn]
}

function nextTurn() {
  // If game already ended, don't advance
  if (maybeEndGame()) return
  let loops = 0
  do {
    state.turn = (state.turn + 1) % state.players.length
    if (state.turn === 0) state.round += 1
    loops++
    if (loops > state.players.length + 2) break
  } while (state.players[state.turn].finished || state.players[state.turn].out)
  renderHud()
}

function renderHud() {
  els.roundLbl.textContent = state.round
  const cur = state.players[state.turn]
  els.turnLbl.textContent = cur ? cur.name : "—"
  updatePodium()
}

function renderScore() {
  const score = document.getElementById("score")
  score.innerHTML = ""
  const maxPos = TILES - 1
  state.players.forEach((p) => {
    const li = document.createElement("li")
    const label = p.pos === 0 ? "Start" : p.pos === maxPos ? "Slut" : `Felt ${p.pos}`
    const pct = Math.round((p.pos / maxPos) * 100)
    li.innerHTML = `
      <div class="row space-between">
        <span>${p.name}${p.finished ? " ✅" : ""}${p.out ? " ❌" : ""}</span>
        <span class="muted">${label}/${maxPos}</span>
      </div>
      <div class="bar"><div class="fill" style="width:${pct}%"></div></div>
    `
    score.appendChild(li)
  })
}

function renderAll() {
  renderHud()
  renderScore()
  placePawns()
}

// ============ 3D Dice Logic ============
const faceRotation = {
  1: "rotateX(0deg) rotateY(0deg)",
  2: "rotateY(-90deg)",
  3: "rotateY(180deg)",
  4: "rotateY(90deg)",
  5: "rotateX(-90deg)",
  6: "rotateX(90deg)",
}

async function rollDice3D() {
  if (state.animating) return state.lastFace || 1
  state.animating = true

  const val = 1 + Math.floor(Math.random() * DIE_SIDES)
  els.diceVal.textContent = "…"

  // Freeze any prior animation and force reflow
  els.cube.style.animation = "none"
  void els.cube.offsetWidth

  // kick-off spin
  const extraX = 360 * (2 + Math.floor(Math.random() * 2))
  const extraY = 360 * (2 + Math.floor(Math.random() * 2))
  els.cube.style.transition = "transform 1s cubic-bezier(.2,.7,.2,1.05)"
  els.cube.style.transform = `rotateX(${extraX}deg) rotateY(${extraY}deg)`

  await sleep(740)

  // settle to the target face
  els.cube.style.transition = "transform .45s cubic-bezier(.25,.9,.25,1)"
  els.cube.style.transform = faceRotation[val]
  await sleep(460)

  // sparkle pop
  els.sparkle.classList.add("on")
  await sleep(120)
  els.sparkle.classList.remove("on")
  els.diceVal.textContent = String(val)
  state.lastFace = val

  state.animating = false
  return val
}

// ============ Pawn movement animation ============
async function movePawnSteps(player, steps) {
  if (steps <= 0) return
  const pawnEl = document.querySelector(`.pawn[data-pid="${player.id}"]`)
  player.moves++
  for (let s = 0; s < steps; s++) {
    await sleep(120)
    const next = Math.min(TILES - 1, player.pos + 1)
    player.pos = next
    const tile = els.board.querySelector(`.tile[data-idx="${player.pos}"]`)
    pawnEl.classList.add("animate")
    tile.appendChild(pawnEl)
    await sleep(220)
    pawnEl.classList.remove("animate")
    renderScore()
  }

  // Track visited tiles
  player.visited.add(player.pos)

  // 420 special if both 4 and 20 visited
  if (player.visited.has(4) && player.visited.has(20) && !player._hit420) {
    player._hit420 = true
    toast(`${player.name} har ramt både 4 og 20 – alle tager et sug for 420! 🔥`)
    try {
      alert(`${player.name} har ramt både 4 og 20 – alle tager et sug for 420!`)
    } catch (_) {}
  }

  // Finish check
  if (player.pos === TILES - 1) {
    toast(`${player.name} nåede målet! 🏁`)
    markFinished(player)
  }
}

// ============ Winners & elimination helpers ============
function markFinished(player) {
  if (player.finished) return
  player.finished = true
  state.finishedOrder.push({ name: player.name, id: player.id })
  updatePodium()
}

function markEliminated(player) {
  if (player.out || player.finished) return
  player.out = true
  state.eliminated.push({ name: player.name, id: player.id })
  updatePodium()
}

function maybeEndGame() {
  const done = state.finishedOrder.length + state.eliminated.length
  if (done >= state.totalPlayers && state.totalPlayers > 0) {
    showResults()
    return true
  }
  return false
}

function rankPlayers() {
  // Compose ranking: finished first, then by pos desc, then by fewer moves
  const finishIds = state.finishedOrder.map(f => f.id)
  const others = state.players
    .filter(p => !finishIds.includes(p.id) && !p.out)
    .sort((a, b) => {
      if (b.pos !== a.pos) return b.pos - a.pos
      return a.moves - b.moves
    })
  const finished = state.finishedOrder
    .map(f => state.players.find(p => p.id === f.id))
  const podium = [...finished, ...others].slice(0, 3).map(p => p?.name || "—")
  return podium
}

function updatePodium() {
  const [a="—", b="—", c="—"] = rankPlayers()
  if (els.pod1) els.pod1.textContent = a
  if (els.pod2) els.pod2.textContent = b
  if (els.pod3) els.pod3.textContent = c
}

function showResults() {
  // Podium text
  const [first="—", second="—", third="—"] = rankPlayers()
  els.winnersList.textContent = `1) ${first}   2) ${second}   3) ${third}`

  // Hardest + longest
  const alive = state.players.filter(p => !p.out)
  const hardest = [...state.players].sort((a,b)=> (b.stats.maxDifficulty||0) - (a.stats.maxDifficulty||0))[0]
  const longest = [...state.players].sort((a,b)=> (b.stats.maxHold||0) - (a.stats.maxHold||0))[0]
  els.hardestLbl.textContent = hardest && hardest.stats.maxDifficulty > 0
    ? `${hardest.name} – “${hardest.stats.hardestText}” (${hardest.stats.maxDifficulty} sværhed)`
    : "—"
  els.longestHoldLbl.textContent = longest && longest.stats.maxHold > 0
    ? `${longest.name} – ${longest.stats.maxHold} sek.`
    : "—"

  els.resultsModal.showModal()
  els.resumeBtn.onclick = () => els.resultsModal.close()
  els.restartBtn.onclick = () => location.reload()
}

// ============ Per-turn mandatory action (JOINT) ============
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }

function jointPrompt() {
  // Returns structured prompt {text, puffs, hold, difficulty}
  const puffCounts = [3, 4, 5, 6]
  const holdSeconds = [10, 15, 20, 25]
  const classicsSafe = [
    "Tag 4 dybe indhaleringer i træk. Pust langsomt ud efter 10 sekunder.",
    "1 sug (grøn) hold (gul) i 10 sek., udånd (rød). Gentag 2 gange.",
    "Tag 2 rolige indhaleringer og giv den til en, du mener ikke er skæv nok. Hvis I lige er begyndt, tager alle 1 sug.",
    "Tag 3 hurtige indhaleringer uden pause, og hold vejret i 10 sekunder.",
    "Tag 4 store indhaleringer; hold, til det bliver din tur igen.",
    "Sig et ord; næste person skal rime. Den første der stopper, taber og tager en lunge.",
    "Simon siger: Alle tager 2 sug af jointen og holder inde, indtil en bakker ud (hvis alle holder, ryger I 2 sug mere indtil en bakker ud).",
    "Giv jointen videre og fortsæt spillet :).",
    "Tag 1 lunge",
    "En person ad gangen siger et tal; siges to tal samtidig, tager alle 1 sug."
  ]

  if (Math.random() < 0.65) {
    const p = pick(puffCounts)
    const s = pick(holdSeconds)
    const text = `Tag ${p} sug og hold vejret i ${s} sekunder.`
    return { text, puffs: p, hold: s, difficulty: p * s }
  } else {
    const text = pick(classicsSafe)
    // Try to parse numbers from the free text
    const pMatch = text.match(/(\d+)\s*(?:sug|indhaleringer?)/i)
    const hMatch = text.match(/(\d+)\s*(?:sek|sekunder)/i)
    const p = pMatch ? parseInt(pMatch[1], 10) : 0
    const h = hMatch ? parseInt(hMatch[1], 10) : 0
    const difficulty = p && h ? p * h : (p ? p*10 : (h || 0))
    return { text, puffs: p || 0, hold: h || 0, difficulty: difficulty || 0 }
  }
}

function applyPromptStats(player, prompt) {
  if (!prompt) return
  if (prompt.puffs) player.stats.totalPuffs += prompt.puffs
  if (prompt.hold) {
    player.stats.totalHold += prompt.hold
    player.stats.maxHold = Math.max(player.stats.maxHold, prompt.hold)
  }
  if (prompt.difficulty && prompt.difficulty > player.stats.maxDifficulty) {
    player.stats.maxDifficulty = prompt.difficulty
    player.stats.hardestText = prompt.text
  }
}

function showJointAction() {
  if (maybeEndGame()) return
  let safety = 0
  while (
    (getCurrent()?.finished || getCurrent()?.out || getCurrent()?.pos === TILES - 1) &&
    safety < state.players.length + 2
  ) {
    nextTurn()
    if (maybeEndGame()) return
    safety++
  }
  const current = getCurrent()
  if (!current) return

  // Custom first-turn message: Spiller 1 starter, tænd jointen
  if (!state.firstPromptShown && state.turn === 0 && state.round === 1) {
    els.actionTitle.textContent = `${current.name} – du starter`
    els.actionText.textContent = `${current.name}: Tænd jointen. Når den er tændt, tryk Udført for at slå med terningen.`
    state.currentPrompt = { text: "Tænd jointen", puffs: 0, hold: 0, difficulty: 0 }
    state.firstPromptShown = true
  } else {
    // normal flow continues below
    const p = jointPrompt()
    state.currentPrompt = p
    els.actionTitle.textContent = "Joint tid"
    els.actionText.textContent = `${current.name}: ${p.text}`
  }

  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try { navigator.vibrate(40) } catch (_) {}
  }

  let failBtn = document.getElementById("actionFail")
  if (!failBtn) {
    failBtn = document.createElement("button")
    failBtn.id = "actionFail"
    failBtn.className = "btn secondary"
    failBtn.textContent = "Fejlet"
    els.actionConfirm.parentElement.appendChild(failBtn)
  } else {
    failBtn.style.display = ""
  }

  els.actionModal.showModal()

  const onConfirm = async () => {
    els.actionModal.close()
    els.actionConfirm.removeEventListener("click", onConfirm)
    failBtn.removeEventListener("click", onFail)

    const currentPlayer = getCurrent()
    applyPromptStats(currentPlayer, state.currentPrompt)

    const val = await rollDice3D()
    await movePawnSteps(currentPlayer, val)

    if (!maybeEndGame()) {
      nextTurn()
      setTimeout(showJointAction, 0)
    }
  }

  const onFail = () => {
    els.actionModal.close()
    els.actionConfirm.removeEventListener("click", onConfirm)
    failBtn.removeEventListener("click", onFail)
    const p = getCurrent()
    markEliminated(p)
    if (!maybeEndGame()) {
      nextTurn()
      setTimeout(showJointAction, 0)
    }
  }

  els.actionConfirm.addEventListener("click", onConfirm)
  failBtn.addEventListener("click", onFail)
}

// utils
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }
function toast(msg) { console.log("[TOAST]", msg) }

// initial
function init() {
  // If HTML loaded with game hidden, do nothing until start
  const hasGame = !!document.getElementById("game")
  if (hasGame) {
    // hydrate HUD labels
    renderHud()
  }
}
init()
