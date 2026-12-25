// Rôle : jeu officiel « Sprint Pouce », course au bouton en plusieurs sprints, avec un feu qui fige les coureurs.
// Contrat : sdk/SPEC.md, règles A à L, temps réel ; le pseudo de chacun suit son coureur toute la manche (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/sprint-pouce.js, puis node scripts/make-shots.js sprint-pouce.

// Piste : départ et arrivée communs à tous les couloirs ; le feu occupe la marge droite.
const START_X = 18
const FINISH_X = 272
const LIGHT_X = 297
const LIGHT_R = 7
const LIGHT_GAP = 18
const HOUSING_W = 24
const HOUSING_H = 56
const LANE_MAX_H = 40
const LANE_GAP = 2
const BIG_LANE_FROM = 30

// Un appui avance la cible du coureur ; le corps la rejoint en glissant, sans téléportation (F11).
const TAP_STEPS = { courte: 9, normale: 6.5, longue: 4.5 }
const RUN_SPEED = 170
const BACK_SPEED = 260
const RED_PENALTY = 24
const HOP_SECONDS = 0.12
const DENY_SECONDS = 0.25
const OUCH_SECONDS = 0.6
// Rattrapage : chaque point de retard sur le meneur allonge le pas de 2 %, sans dépasser +25 %.
const CATCHUP_PER_POINT = 0.02
const CATCHUP_MAX = 0.25
// Traits de vitesse dessinés derrière un coureur dont le pas est allongé d'au moins 10 %.
const TRAIL_FROM = 1.1
const TRAIL_LEN = 6
const TRAIL_ALPHA = 0.6

// Feu : l'orange prévient 0,7 s avant le rouge (E11) ; un appui parti juste avant le rouge est pardonné (C11).
const WARN_SECONDS = 0.7
const RED_GRACE = 0.15
const RED_MIN = 1
const RED_MAX = 1.8
const GREEN_MIN = 1.5
const GREEN_MAX = 3
const FIRST_GREEN = 1.4
// Facteur de durée du vert selon l'option « Feux rouges » (1 = rares, 5 = fréquents).
const GREEN_SCALE_BY_LEVEL = [2.2, 1.6, 1.2, 0.9, 0.7]
const FINALE_GREEN_SCALE = 0.75

const READY_SECONDS = 1.2
const GO_TEXT_SECONDS = 1
// NOTE 2026-11 : le premier arrivé attendait jusqu'à 6,8 s sans rien faire (D5). Les retardataires marquant désormais
// selon leur place, la course s'arrête 2,5 s après la première arrivée et la pause dure juste le retour au départ.
const DONE_SECONDS = 1.2
const LATE_SECONDS = 2.5
const RACE_MAX_SECONDS = 20
// Au dernier pas de la manche, a.timeLeft vaut un pas : c'est là que la course en cours se classe.
const LAST_STEP_FACTOR = 1.5

// Points selon l'ordre d'arrivée ; tout coureur qui franchit la ligne marque au moins 1 point.
const POINTS_BY_RANK = [5, 3, 2]
const POINTS_FINISHER = 1
const FINALE_FROM = 2 / 3
const FINALE_MULT = 2

// Pseudo de 8 lettres au plus (PROTOCOL §10.3) : 48 px de large ; son centre se tient 5 px au-dessus du coureur.
const TAG_HALF_W = 24
const TAG_LIFT = 5
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const BLINK_HZ = 2
const ROW_STRIPE = 4
// Textes centrés entre le départ et le feu ; dessinés après les pseudos, ils restent lisibles (L4).
const TEXT_X = 165
const TOP_TEXT_DY = -20
const BOTTOM_TEXT_DY = 8
const STOP_TEXT_GAP = 4
const RANK_OFFSET = 34
const VENUE_MAX = 12
const VENUE_ALPHA = 0.18
const GHOST_ALPHA = 0.35
const LAMPS = ['red', 'warn', 'green']

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

const RED_TINT = '#2a0610'
const LAMP_OFF = '#1c1c28'

// Robot : un appui toutes les 8 images (7,5 par seconde), un temps de réaction humain à l'orange, et de rares fautes.
const BOT_TAP_FRAMES = 8
const BOT_REACT_SECONDS = 0.3
const BOT_MISTAKE_CHANCE = 0.006
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

const RUNNER_RUN = [
  '....###...',
  '...#####..',
  '...###wk..',
  '...#####..',
  '....###...',
  '..######..',
  '.#.####.#.',
  '...####...',
  '..##..##..',
  '.##....##.',
]

const RUNNER_STEP = [
  '....###...',
  '...#####..',
  '...###wk..',
  '...#####..',
  '....###...',
  '..######..',
  '..#####.#.',
  '..#####...',
  '...####...',
  '...##.##..',
]

const RUNNER_OUCH = [
  '....###...',
  '...#####..',
  '...##kwk..',
  '...#####..',
  '....###...',
  '.########.',
  '...####...',
  '...####...',
  '...#..#...',
  '..##..##..',
]

// Caractères que la police pixel sait afficher (G1) ; les lettres accentuées passent, le SDK retire l'accent.
const TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-/'%"

// Les couloirs se partagent la hauteur utile : 20 px chacun à 8 joueurs, 40 px au plus à 2.
function laneHeight(a) {
  return Math.min(LANE_MAX_H, Math.floor((a.H - a.top) / Math.max(1, a.players.length)))
}

function laneTop(a, id) {
  const used = laneHeight(a) * a.players.length
  return a.top + Math.floor((a.H - a.top - used) / 2) + id * laneHeight(a)
}

function laneMidY(a, id) {
  return laneTop(a, id) + laneHeight(a) / 2
}

function trackMidY(a) {
  return a.top + (a.H - a.top) / 2
}

function runnerScale(a) {
  return laneHeight(a) >= BIG_LANE_FROM ? 2 : 1
}

function tapStep(a) {
  const step = TAP_STEPS[a.opt.track]
  return step === undefined ? TAP_STEPS.normale : step
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function cleanText(raw) {
  const upper = String(raw).toUpperCase()
  let out = ''
  for (let i = 0; i < upper.length; i++) {
    const c = upper[i]
    if (TEXT_CHARS.indexOf(c) >= 0 || c.toLowerCase() !== c.toUpperCase()) out += c
  }
  return out
}

function makeRunner() {
  return { x: START_X, goal: START_X, rank: 0, legs: 0, hopT: 0, denyT: 0, ouchT: 0 }
}

// Tous les coureurs partent de la même ligne : aucun couloir n'est avantagé (B3).
function initState(a) {
  return {
    runners: a.players.map(makeRunner),
    phase: 'ready',
    phaseT: READY_SECONDS,
    race: 1,
    raceT: 0,
    light: 'green',
    lightT: FIRST_GREEN,
    redT: 0,
    finished: 0,
    firstAt: -1,
    goT: 0,
    told: false,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    sfxFrames: [],
  }
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'TAPE POUR COURIR')
  })
}

// Dernier tiers : points doublés et feux plus nerveux ; dix dernières secondes : un bip par seconde (D6, D7).
function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
    a.shake(3, 0.3)
  }
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function greenSeconds(s, a) {
  const level = a.clamp(Math.round(a.opt.lights), 1, GREEN_SCALE_BY_LEVEL.length)
  const scale = GREEN_SCALE_BY_LEVEL[level - 1] * (s.finale ? FINALE_GREEN_SCALE : 1)
  return a.lerp(GREEN_MIN, GREEN_MAX, a.rand()) * scale
}

function setLight(s, light, seconds) {
  s.light = light
  s.lightT = seconds
  s.redT = 0
}

// Cycle vert, orange, rouge : l'orange sonne et s'allume avant chaque rouge, rien ne tombe par surprise (E11).
function updateLight(s, a) {
  s.lightT -= a.dt
  if (s.light === 'red') s.redT += a.dt
  if (s.lightT > 0) return
  if (s.light === 'green') {
    setLight(s, 'warn', WARN_SECONDS)
    playSfx(s, a, 'blip')
  } else if (s.light === 'warn') {
    setLight(s, 'red', a.lerp(RED_MIN, RED_MAX, a.rand()))
    a.shake(1, 0.1)
  } else {
    setLight(s, 'green', greenSeconds(s, a))
    playSfx(s, a, 'bounce')
  }
}

function startRace(s, a) {
  s.phase = 'run'
  s.raceT = 0
  s.finished = 0
  s.lineAt = -1
  s.lineRank = 0
  s.firstAt = -1
  s.goT = GO_TEXT_SECONDS
  setLight(s, 'green', Math.max(FIRST_GREEN, greenSeconds(s, a)))
  playSfx(s, a, 'bounce')
}

// Les coureurs regagnent la ligne de départ en glissant pendant la pause (F11).
function finishRace(s, a) {
  scoreStragglers(s, a)
  s.phase = 'done'
  s.phaseT = DONE_SECONDS
  s.runners.forEach(function (r) {
    r.goal = START_X
  })
}

function nextRace(s) {
  s.race += 1
  s.phase = 'ready'
  s.phaseT = READY_SECONDS
  s.runners.forEach(function (r) {
    r.rank = 0
    r.x = START_X
    r.goal = START_X
  })
}

function stillRunning(s, a) {
  return a.players.filter(function (p) {
    return a.connected(p) && s.runners[p.id].rank === 0
  }).length
}

// La course s'arrête quand tous les présents sont arrivés, peu après le premier, ou au bout d'un délai maximal.
function checkRaceEnd(s, a) {
  const late = s.firstAt >= 0 && s.raceT - s.firstAt >= LATE_SECONDS
  if (stillRunning(s, a) === 0 || late || s.raceT >= RACE_MAX_SECONDS) finishRace(s, a)
}

function racePoints(s, rank) {
  const base = rank <= POINTS_BY_RANK.length ? POINTS_BY_RANK[rank - 1] : POINTS_FINISHER
  return base * (s.finale ? FINALE_MULT : 1)
}

function award(s, a, p, rank, x) {
  const points = racePoints(s, rank)
  const y = laneMidY(a, p.id)
  s.runners[p.id].rank = rank
  a.addScore(p, points)
  a.popup(x, y - 8, '+' + points, p.color)
  a.burst(x, y, p.color, 12)
  a.rumble(p, 150)
}

function arrive(s, a, r, p) {
  s.finished += 1
  if (s.firstAt < 0) s.firstAt = s.raceT
  // NOTE 2026-12-25 (D-457) : sur la ligne au même pas, même place et mêmes points ; le numéro de place départageait.
  if (s.raceT !== s.lineAt) { s.lineAt = s.raceT; s.lineRank = s.finished }
  award(s, a, p, s.lineRank, FINISH_X)
  playSfx(s, a, 'coin')
}

// NOTE 2026-11 : les pouces les plus lents ne franchissaient jamais la ligne avant la fin de la course et finissaient la
// manche à 0 point, et la course coupée par la sonnerie ne comptait pour personne. Désormais, à la fin de chaque course,
// ceux qui sont encore en piste marquent selon leur place ; deux coureurs au même endroit partagent la même place.
function scoreStragglers(s, a) {
  const left = a.players.filter(function (p) {
    const r = s.runners[p.id]
    return a.connected(p) && r.rank === 0 && r.goal > START_X
  })
  left.sort(function (p, q) {
    return s.runners[q.id].goal - s.runners[p.id].goal
  })
  left.forEach(function (p, i) {
    const prev = i > 0 ? s.runners[left[i - 1].id] : null
    const tied = prev !== null && prev.goal === s.runners[p.id].goal
    award(s, a, p, tied ? prev.rank : s.finished + i + 1, s.runners[p.id].x)
  })
  if (left.length > 0) playSfx(s, a, 'coin')
}

// Un seul recul par faute : marteler au rouge coûte cher sans renvoyer le coureur tout au départ.
function penalize(s, a, r, p) {
  r.goal = Math.max(START_X, r.goal - RED_PENALTY)
  r.ouchT = OUCH_SECONDS
  playSfx(s, a, 'hit')
  a.shake(2, 0.15)
  a.burst(r.x, laneMidY(a, p.id), 'red', 8)
  a.rumble(p, 200)
  a.tell(p, 'FEU ROUGE !')
}

// NOTE 2026-11 : sans rattrapage, le pouce le plus rapide gagnait presque toutes les courses et le meneur ne changeait
// pas de la manche. Le pas s'allonge avec le retard au score ; plafonné, il laisse le plus rapide favori (E6, E10).
function catchUp(a, p) {
  const best = a.players.reduce(function (m, q) {
    return Math.max(m, a.score(q))
  }, 0)
  return 1 + Math.min(CATCHUP_MAX, CATCHUP_PER_POINT * (best - a.score(p)))
}

// Tout appui reçoit une réponse immédiate : un pas, un recul ou l'anneau de refus (C8).
function onTap(s, a, r, p) {
  const canRun = s.phase === 'run' && r.rank === 0
  const forgiven = s.light === 'red' && (s.redT < RED_GRACE || r.ouchT > 0)
  if (!canRun || forgiven) {
    r.denyT = DENY_SECONDS
    return
  }
  if (s.light === 'red') {
    penalize(s, a, r, p)
    return
  }
  r.goal = Math.min(FINISH_X, r.goal + tapStep(a) * catchUp(a, p))
  r.legs = 1 - r.legs
  r.hopT = HOP_SECONDS
  if (r.goal >= FINISH_X) arrive(s, a, r, p)
}

function moveRunner(a, r) {
  const speed = r.goal < r.x ? BACK_SPEED : RUN_SPEED
  const step = speed * a.dt
  const gap = r.goal - r.x
  r.x = Math.abs(gap) <= step ? r.goal : r.x + Math.sign(gap) * step
}

function tickTimers(r, a) {
  r.hopT = Math.max(0, r.hopT - a.dt)
  r.denyT = Math.max(0, r.denyT - a.dt)
  r.ouchT = Math.max(0, r.ouchT - a.dt)
}

// Un joueur parti garde son couloir mais n'avance plus et ne retient pas la course (B7).
function stepRunner(s, a, p) {
  const r = s.runners[p.id]
  tickTimers(r, a)
  if (a.connected(p) && a.pressed(p, 'a')) onTap(s, a, r, p)
  moveRunner(a, r)
}

function updatePhase(s, a) {
  if (s.phase === 'run') {
    s.raceT += a.dt
    s.goT = Math.max(0, s.goT - a.dt)
    updateLight(s, a)
    checkRaceEnd(s, a)
    return
  }
  s.phaseT -= a.dt
  if (s.phaseT > 0) return
  if (s.phase === 'ready') startRace(s, a)
  else nextRace(s)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  a.players.forEach(function (p) {
    stepRunner(s, a, p)
  })
  updatePhase(s, a)
  // La sonnerie tombe presque toujours en pleine course : celle-ci se classe comme les autres, chaque appui sert jusqu'au bout.
  if (s.phase === 'run' && a.timeLeft <= a.dt * LAST_STEP_FACTOR) scoreStragglers(s, a)
}

function lastSecondsBlink(a) {
  return a.timeLeft <= LAST_SECONDS && Math.floor(a.t * BLINK_HZ * 2) % 2 === 1
}

// Au rouge, toute la piste s'assombrit de rouge : le danger se voit sans regarder le feu (F7).
function drawLanes(s, g, a) {
  const h = laneHeight(a)
  const fill = s.phase === 'run' && s.light === 'red' ? RED_TINT : 'panel'
  a.players.forEach(function (p) {
    const y = laneTop(a, p.id)
    g.rect(2, y + 1, FINISH_X + 8, h - LANE_GAP, fill)
    g.line(START_X, y + 1, START_X, y + h - LANE_GAP, 'gray')
  })
}

function drawVenue(g, a) {
  const label = cleanText(a.opt.venue).slice(0, VENUE_MAX)
  if (label.length === 0) return
  g.alpha(VENUE_ALPHA)
  g.text(label, TEXT_X, Math.round(trackMidY(a) - 7), 'blue', { size: 2, align: 'center' })
  g.alpha(1)
}

// Damier d'arrivée ; il clignote dans les dix dernières secondes (D7).
function drawFinishLine(g, a) {
  const firstY = laneTop(a, 0)
  const lastY = laneTop(a, a.players.length - 1) + laneHeight(a)
  const light = lastSecondsBlink(a) ? 'gray' : 'white'
  for (let y = firstY; y < lastY; y += ROW_STRIPE) {
    const h = Math.min(ROW_STRIPE, lastY - y)
    const odd = Math.floor((y - firstY) / ROW_STRIPE) % 2 === 1
    g.rect(FINISH_X + 2, y, 2, h, odd ? 'black' : light)
    g.rect(FINISH_X + 4, y, 2, h, odd ? light : 'black')
  }
}

function lampColor(s, lamp) {
  if (s.phase !== 'run' || s.light !== lamp) return LAMP_OFF
  if (lamp === 'red') return 'red'
  return lamp === 'warn' ? 'orange' : 'green'
}

function drawLight(s, g, a) {
  const cy = Math.round(trackMidY(a))
  const left = LIGHT_X - HOUSING_W / 2
  g.rect(left, cy - HOUSING_H / 2, HOUSING_W, HOUSING_H, 'black')
  g.frame(left, cy - HOUSING_H / 2, HOUSING_W, HOUSING_H, 'gray')
  LAMPS.forEach(function (lamp, k) {
    const color = lampColor(s, lamp)
    g.glow(color !== LAMP_OFF)
    g.circle(LIGHT_X, cy + (k - 1) * LIGHT_GAP, LIGHT_R, color)
    g.glow(false)
  })
}

function runnerRows(r) {
  if (r.ouchT > 0) return RUNNER_OUCH
  return r.legs === 1 ? RUNNER_STEP : RUNNER_RUN
}

// Chaque appui fait sauter le coureur d'un cran ; un coureur puni tremble (C8, F12).
function drawRunner(s, g, a, p) {
  const r = s.runners[p.id]
  const scale = runnerScale(a)
  const rows = runnerRows(r)
  const w = rows[0].length * scale
  const h = rows.length * scale
  const hop = r.hopT > 0 ? scale : 0
  const shiver = r.ouchT > 0 ? (a.frame % 4 < 2 ? -1 : 1) : 0
  const x = Math.round(r.x - w / 2) + shiver
  const y = Math.round(laneMidY(a, p.id) - h / 2 - hop)
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.sprite(rows, x, y, { scale: scale, color: p.color })
  g.alpha(1)
  if (r.hopT > 0 && catchUp(a, p) >= TRAIL_FROM) drawTrail(g, p, x, y, h)
  if (r.denyT > 0) g.frame(x - 2, y - 1, w + 4, h + 2, 'white')
}

// Le coureur aidé par le rattrapage laisse des traits de vitesse à chaque foulée : l'aide se voit (E11).
function drawTrail(g, p, x, y, h) {
  g.alpha(TRAIL_ALPHA)
  g.line(x - TRAIL_LEN - 2, Math.round(y + h / 3), x - 2, Math.round(y + h / 3), p.color)
  g.line(x - TRAIL_LEN, Math.round(y + (2 * h) / 3), x - 2, Math.round(y + (2 * h) / 3), p.color)
  g.alpha(1)
}

function rankLabel(rank) {
  return rank === 1 ? '1ER' : rank + 'E'
}

function drawRank(s, g, a, p) {
  const r = s.runners[p.id]
  if (r.rank === 0) return
  g.text(rankLabel(r.rank), FINISH_X - RANK_OFFSET, Math.round(laneMidY(a, p.id) - 3), p.color, { align: 'center' })
}

// NOTE 2026-11 : le pseudo suit son coureur toute la manche (B6), juste au-dessus de lui dans son couloir, et
// s'arrête avant le boîtier du feu pour n'en masquer aucune lampe. Dessiné avant les coureurs, il ne cache aucun saut.
function drawTag(s, g, a, p) {
  const head = laneMidY(a, p.id) - (RUNNER_RUN.length * runnerScale(a)) / 2
  const x = a.clamp(s.runners[p.id].x, TAG_HALF_W, LIGHT_X - HOUSING_W / 2 - TAG_HALF_W)
  g.tag(p, Math.round(x), Math.round(head - TAG_LIFT))
}

function centerText(g, a, text, dy) {
  g.glow(true)
  g.text(text, TEXT_X, Math.round(trackMidY(a) + dy), 'white', { size: 2, align: 'center' })
  g.glow(false)
}

function drawMessages(s, g, a) {
  if (s.phase === 'ready') centerText(g, a, 'COURSE ' + s.race, TOP_TEXT_DY)
  if (s.phase === 'run' && s.goT > 0) centerText(g, a, 'FONCEZ !', TOP_TEXT_DY)
  if (s.finaleT > 0) centerText(g, a, 'POINTS DOUBLES', BOTTOM_TEXT_DY)
  if (s.phase === 'run' && s.light === 'red') {
    g.text('STOP', LIGHT_X, Math.round(trackMidY(a) + HOUSING_H / 2 + STOP_TEXT_GAP), 'white', { align: 'center' })
  }
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawLanes(s, g, a)
  drawVenue(g, a)
  drawFinishLine(g, a)
  drawLight(s, g, a)
  a.players.forEach(function (p) {
    drawTag(s, g, a, p)
  })
  a.players.forEach(function (p) {
    drawRunner(s, g, a, p)
    drawRank(s, g, a, p)
  })
  drawMessages(s, g, a)
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, id) {
  const n = Math.sin(a.frame * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

// Le robot martèle au vert, lâche le bouton peu après l'orange et ne craque que rarement au rouge.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const r = s.runners[id]
  const tapping = (a.frame + id) % BOT_TAP_FRAMES < BOT_TAP_FRAMES / 2
  if (s.phase !== 'run' || r.rank > 0) return { a: false }
  if (s.light === 'warn' && WARN_SECONDS - s.lightT > BOT_REACT_SECONDS) return { a: false }
  if (s.light === 'red') return { a: tapping && botNoise(a, id) < BOT_MISTAKE_CHANCE }
  return { a: tapping }
}

Arcadian.game({
  title: 'Sprint Pouce',
  tagline: 'Tape pour courir, fige-toi au feu rouge : premier arrivé, plus de points',
  players: { min: 2, max: 8 },
  controls: 'tap',
  duration: 90,
  genre: ['course', 'reflexe'],
  tags: ['sprint', 'feu-rouge', 'athletisme', 'stade'],
  // NOTE 2026-11 : la légende de A redit le a.tell de début de manche (TAPE POUR COURIR), SPEC C5 et S6 ; les astuces
  // décrivent le feu tel que update le tient (orange 0,7 s avant le rouge, un appui au rouge fait reculer).
  howto: {
    aim: 'Finis les courses en tête pour cumuler le plus de points',
    pad: { a: 'Taper pour courir' },
    tips: [
      'Au rouge, arrête de taper : un appui te fait reculer',
      'Le feu orange prévient : le rouge arrive tout de suite',
    ],
  },
  options: {
    venue: { label: 'Nom du stade', type: 'text', max: 12, default: 'LA PISTE' },
    track: { label: 'Longueur course', type: 'choice', choices: ['courte', 'normale', 'longue'], default: 'normale' },
    lights: { label: 'Feux rouges', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très rares', 2: 'Rares', 3: 'Normaux', 4: 'Fréquents', 5: 'Très fréquents' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
