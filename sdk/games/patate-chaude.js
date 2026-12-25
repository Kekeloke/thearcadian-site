// Patate Chaude : jeu officiel Arcadian.
// Rôle : 3 à 8 joueurs se lancent une patate à mèche cachée ; qui la tient quand elle saute perd des points, les autres
//   gagnent selon le temps qu'ils l'ont gardée ; après chaque explosion, une règle surprise change la ronde suivante.
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à L, temps réel) ; le pseudo suit chaque joueur toute la manche (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/patate-chaude.js ; node scripts/make-shots.js patate-chaude ; scripts/test-sdk.js.

// L'arène grandit avec l'effectif : à 3 on se croise sans cesse, à 8 on garde de quoi fuir.
const ARENA_W_BASE = 196
const ARENA_W_PER_PLAYER = 14
const ARENA_H_BASE = 116
const ARENA_H_PER_PLAYER = 5
const SHRINK_MIN = 0.55
const SHRINK_SECONDS = 12

const BODY_R = 5
const MOVE_SPEED = 72
// Le porteur court un peu plus vite : sans cela, à deux, le fuyard s'échappe pour toujours.
const HOLDER_BOOST = 1.18
const GIANT_SLOW = 0.85
const DEAD_ZONE = 0.2
// Réponse du déplacement : vitesse visée atteinte en un dixième de seconde (C9), bien plus lente sur la glace.
const GRIP = 16
const ICE_GRIP = 1.6
const EDGE_MARGIN = 3

const THROW_RANGE = 74
const THROW_COS = 0.3
const FLIGHT_SPEED = 250
const CATCH_REACH = 7
const CATCH_FREEZE = 0.5
const DENY_SECONDS = 0.25
const POTATO_R = 3
const GIANT_R = 7
const GIANT_SPEED = 150
const GIANT_IMMUNE = 0.35
const GIANT_MAX_FLIGHT = 3

// Mèche : 12 à 20 s, première ronde plus courte pour que le premier point tombe avant 20 s (E4).
const FUSE_MIN = 12
const FUSE_SPAN = 8
const FUSE_FIRST_SPAN = 3
const FUSE_FINALE_MIN = 9
const FUSE_FINALE_SPAN = 5
const FUSE_LEVEL_STEP = 0.2
const FUSE_END_MARGIN = 0.5
const FUSE_SHORTEST = 2
const TICK_SLOW = 0.9
const TICK_FAST = 0.17
const TICK_CURVE = 1.6
const DOUBLE_GAP = 2

// NOTE 2026-11 : à 3 points de perte, garder la patate rapportait trop sûrement (écarts de 60 points entre robots) ; 5 rééquilibre.
const BOOM_LOSS = 5
const SURVIVE_POINTS = 1
const HELD_POINTS_PER_SECOND = 1
const FINALE_FROM = 2 / 3
const FINALE_MULT = 2

const BOOM_SECONDS = 1.6
const ANNOUNCE_SECONDS = 1.2
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const RULES = ['double', 'shrink', 'ice', 'giant']

// Retours : secousse forte réservée à l'explosion (F13), sons bornés sous le plafond de H2.
const SHAKE_BOOM = 7
const SHAKE_BOOM_SECONDS = 0.45
const SHAKE_FINALE = 3
const SHAKE_FINALE_SECONDS = 0.3
const BURST_BOOM = 40
const BURST_THROW = 6
const BURST_CATCH = 8
const RUMBLE_BOOM_MS = 350
const RUMBLE_CATCH_MS = 120
const POPUP_RISE = 9
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const RED_PLAYER_HEX = '#ff1744'

const FUSE_TAIL = 5
const SPAWN_RATIO = 0.36

const KID = [
  '...####...',
  '..######..',
  '.##w##w##.',
  '.##k##k##.',
  '##########',
  '###kkkk###',
  '.########.',
  '..######..',
  '..##..##..',
  '.##....##.',
]

const POTATO = [
  '...ooo...',
  '.ooooooo.',
  'ooovooooo',
  'ooooooovo',
  'oooooooo.',
  '.ovoooooo',
  '..oooooo.',
  '...ooo...',
]

function fullArena(a) {
  const n = a.players.length
  const w = Math.min(a.W - 2 * EDGE_MARGIN - 4, ARENA_W_BASE + ARENA_W_PER_PLAYER * n)
  const h = Math.min(a.H - a.top - 2 * EDGE_MARGIN - 4, ARENA_H_BASE + ARENA_H_PER_PLAYER * n)
  return { x: (a.W - w) / 2, y: a.top + (a.H - a.top - h) / 2, w: w, h: h }
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

function makeBody(a, p, offset) {
  const arena = fullArena(a)
  const angle = offset + (p.id * Math.PI * 2) / a.players.length
  return {
    x: arena.x + arena.w / 2 + Math.cos(angle) * arena.w * SPAWN_RATIO,
    y: arena.y + arena.h / 2 + Math.sin(angle) * arena.h * SPAWN_RATIO,
    vx: 0,
    vy: 0,
    aimX: -Math.cos(angle),
    aimY: -Math.sin(angle),
    frozenT: 0,
    denyT: 0,
  }
}

function initState(a) {
  // Un seul tirage fait tourner tout le cercle de départ : personne n'est avantagé (B3).
  const offset = a.rand() * Math.PI * 2
  const s = {
    bodies: a.players.map(function (p) {
      return makeBody(a, p, offset)
    }),
    held: a.players.map(function () {
      return 0
    }),
    potatoes: [],
    phase: 'play',
    phaseT: 0,
    rule: 'normal',
    nextRule: 'normal',
    roundNo: 1,
    roundT: 0,
    arena: fullArena(a),
    loser: -1,
    boomX: 0,
    boomY: 0,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    told: false,
    sfxFrames: [],
  }
  startRound(s, a)
  return s
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function fuseLevel(a) {
  const level = a.clamp(Number(a.opt.fuse) || 2, 1, 3)
  return 1 + (level - 2) * FUSE_LEVEL_STEP
}

function pickFuse(s, a) {
  let base = FUSE_MIN + a.rand() * FUSE_SPAN
  if (s.roundNo === 1) base = FUSE_MIN + a.rand() * FUSE_FIRST_SPAN
  else if (s.finale) base = FUSE_FINALE_MIN + a.rand() * FUSE_FINALE_SPAN
  let fuse = base * fuseLevel(a)
  // Pas de ronde minuscule en fin de manche : la dernière patate saute juste avant le gong.
  const left = Number(a.timeLeft)
  const room = isFinite(left) && left > 0 ? left - FUSE_END_MARGIN : Infinity
  if (room - fuse < BOOM_SECONDS + ANNOUNCE_SECONDS + FUSE_TAIL) fuse = room
  return Math.max(FUSE_SHORTEST, fuse)
}

function makePotato(s, a, holder, giant) {
  const b = s.bodies[holder]
  const fuse = pickFuse(s, a)
  // Le tic-tac suit une mèche un peu plus longue que la vraie : la patate peut sauter avant le tic le plus rapide.
  const tempo = fuse * (1 + a.rand() * TEMPO_SLACK)
  return { holder: holder, from: holder, target: -1, x: b.x, y: b.y, vx: 0, vy: 0, fuse: fuse, fuseMax: fuse, tempo: tempo, tick: 0, flightT: 0, giant: giant }
}

const TEMPO_SLACK = 0.3
const HELD_CAP = 10

function allIds(a) {
  return a.players.map(function (p) {
    return p.id
  })
}

// Le perdant de la ronde précédente ne reprend pas la patate aussitôt : il vient d'exploser.
function pickHolders(s, a, count) {
  const pool = allIds(a).filter(function (id) {
    return id !== s.loser && a.connected(id)
  })
  const ids = a.shuffle(pool.length > 0 ? pool : allIds(a))
  return ids.slice(0, Math.min(count, ids.length))
}

function startRound(s, a) {
  s.phase = 'play'
  s.roundT = 0
  s.rule = s.nextRule
  s.arena = fullArena(a)
  s.held = s.held.map(function () {
    return 0
  })
  const giant = s.rule === 'giant'
  const holders = pickHolders(s, a, s.rule === 'double' ? 2 : 1)
  s.potatoes = holders.map(function (id) {
    return makePotato(s, a, id, giant)
  })
  if (s.roundNo > 1) {
    holders.forEach(function (id) {
      a.tell(id, 'A TOI LA PATATE')
    })
  }
}

function pickNextRule(s, a) {
  if (!a.opt.surprises) return 'normal'
  return a.pick(
    RULES.filter(function (r) {
      return r !== s.rule
    })
  )
}

function holderOf(s, id) {
  return s.potatoes.some(function (pt) {
    return pt.holder === id
  })
}

function holdsGiant(s, id) {
  return s.potatoes.some(function (pt) {
    return pt.holder === id && pt.giant
  })
}

// L'arène rétrécie revient en douceur à sa taille entre deux rondes : aucun mur ne saute d'un coup (F11).
function updateArena(s, a) {
  const shrinking = s.rule === 'shrink' && s.phase === 'play'
  const goal = shrinking ? a.lerp(1, SHRINK_MIN, a.clamp(s.roundT / SHRINK_SECONDS, 0, 1)) : 1
  const current = typeof s.arenaK === 'number' ? s.arenaK : 1
  s.arenaK = current + a.clamp(goal - current, -ARENA_EASE * a.dt, ARENA_EASE * a.dt)
  const full = fullArena(a)
  const w = full.w * s.arenaK
  const h = full.h * s.arenaK
  s.arena = { x: full.x + (full.w - w) / 2, y: full.y + (full.h - h) / 2, w: w, h: h }
}

function confine(s, b) {
  const ar = s.arena
  const minX = ar.x + BODY_R
  const maxX = ar.x + ar.w - BODY_R
  const minY = ar.y + BODY_R
  const maxY = ar.y + ar.h - BODY_R
  if (b.x < minX || b.x > maxX) b.vx = -b.vx * WALL_BOUNCE
  if (b.y < minY || b.y > maxY) b.vy = -b.vy * WALL_BOUNCE
  b.x = Math.min(maxX, Math.max(minX, b.x))
  b.y = Math.min(maxY, Math.max(minY, b.y))
}

function moveBody(s, a, b, p) {
  b.frozenT = Math.max(0, b.frozenT - a.dt)
  b.denyT = Math.max(0, b.denyT - a.dt)
  const free = a.connected(p) && b.frozenT <= 0
  const stick = free ? readStick(a, p) : { x: 0, y: 0, norm: 0 }
  if (stick.norm > 0) {
    b.aimX = stick.x / stick.norm
    b.aimY = stick.y / stick.norm
  }
  let speed = MOVE_SPEED
  if (holderOf(s, p.id)) speed *= holdsGiant(s, p.id) ? GIANT_SLOW : HOLDER_BOOST
  // Sur la glace, la vitesse suit le stick avec retard : on glisse, on rate ses virages, on rit.
  const grip = s.rule === 'ice' && s.phase === 'play' ? ICE_GRIP : GRIP
  const k = Math.min(1, grip * a.dt)
  b.vx += (stick.x * speed - b.vx) * k
  b.vy += (stick.y * speed - b.vy) * k
  b.x += b.vx * a.dt
  b.y += b.vy * a.dt
  confine(s, b)
}

// Deux joueurs ne restent jamais empilés : chacun recule de la moitié du chevauchement (E13, I5).
function separate(s, a) {
  const n = a.players.length
  const reach = BODY_R * 2
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const bi = s.bodies[i]
      const bj = s.bodies[j]
      const dx = bj.x - bi.x
      const dy = bj.y - bi.y
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= reach) continue
      const nx = d > 0.001 ? dx / d : 1
      const ny = d > 0.001 ? dy / d : 0
      const half = (reach - d) / 2
      bi.x -= nx * half
      bi.y -= ny * half
      bj.x += nx * half
      bj.y += ny * half
    }
  }
  s.bodies.forEach(function (b) {
    confine(s, b)
  })
}

// Cible d'un lancer : le plus proche dans le cône visé, à portée ; un joueur parti n'est jamais visé (B7).
function throwTarget(s, a, id) {
  const b = s.bodies[id]
  let best = -1
  let bestScore = Infinity
  a.players.forEach(function (q) {
    if (q.id === id || !a.connected(q)) return
    const o = s.bodies[q.id]
    const d = a.dist(b.x, b.y, o.x, o.y)
    const cos = d > 0.001 ? ((o.x - b.x) * b.aimX + (o.y - b.y) * b.aimY) / d : 1
    if (d > THROW_RANGE || cos < THROW_COS) return
    const score = d * (2 - cos)
    if (score < bestScore) {
      bestScore = score
      best = q.id
    }
  })
  return best
}

function nearestTo(s, a, x, y, except) {
  let best = -1
  let bestD = Infinity
  a.players.forEach(function (q) {
    if (q.id === except || !a.connected(q)) return
    const d = a.dist(x, y, s.bodies[q.id].x, s.bodies[q.id].y)
    if (d < bestD) {
      bestD = d
      best = q.id
    }
  })
  return best
}

function sendTo(s, a, pt, from, target) {
  pt.holder = -1
  pt.from = from
  pt.target = target
  pt.flightT = 0
  playSfx(s, a, 'shoot')
  a.burst(pt.x, pt.y, 'orange', BURST_THROW)
}

function launchGiant(s, a, pt, b, id) {
  sendTo(s, a, pt, id, -1)
  pt.vx = b.aimX * GIANT_SPEED
  pt.vy = b.aimY * GIANT_SPEED
}

function tryThrow(s, a, p) {
  if (!a.pressed(p, 'a')) return
  const b = s.bodies[p.id]
  const pt = s.potatoes.find(function (q) {
    return q.holder === p.id
  })
  // Refus visible tout de suite (C8) : pas de patate, encore figé, ou personne dans la direction visée.
  if (!pt || b.frozenT > 0 || s.phase !== 'play') {
    b.denyT = DENY_SECONDS
    return
  }
  if (pt.giant) {
    launchGiant(s, a, pt, b, p.id)
    return
  }
  const target = throwTarget(s, a, p.id)
  if (target < 0) {
    b.denyT = DENY_SECONDS
    return
  }
  sendTo(s, a, pt, p.id, target)
}

// Recevoir fige une demi-seconde : le lanceur a le temps de filer, pas de renvoi immédiat.
function catchPotato(s, a, pt, id) {
  const b = s.bodies[id]
  pt.holder = id
  pt.target = -1
  pt.vx = 0
  pt.vy = 0
  pt.x = b.x
  pt.y = b.y
  pt.catchAt = s.roundT
  b.frozenT = CATCH_FREEZE
  playSfx(s, a, 'hit')
  a.burst(b.x, b.y, 'orange', BURST_CATCH)
  a.rumble(id, RUMBLE_CATCH_MS)
}

const ARENA_EASE = 0.5
const WALL_BOUNCE = 0.4

// Patate géante : elle part tout droit, rebondit sur les murs et colle au premier qu'elle touche, lanceur compris.
function flyGiant(s, a, pt) {
  pt.x += pt.vx * a.dt
  pt.y += pt.vy * a.dt
  const ar = s.arena
  const minX = ar.x + GIANT_R
  const maxX = ar.x + ar.w - GIANT_R
  const minY = ar.y + GIANT_R
  const maxY = ar.y + ar.h - GIANT_R
  let bounced = false
  if (pt.x < minX || pt.x > maxX) {
    pt.vx = pt.x < minX ? Math.abs(pt.vx) : -Math.abs(pt.vx)
    bounced = true
  }
  if (pt.y < minY || pt.y > maxY) {
    pt.vy = pt.y < minY ? Math.abs(pt.vy) : -Math.abs(pt.vy)
    bounced = true
  }
  pt.x = a.clamp(pt.x, minX, maxX)
  pt.y = a.clamp(pt.y, minY, maxY)
  if (bounced) playSfx(s, a, 'bounce')
  let catcher = -1
  let bestD = Infinity
  a.players.forEach(function (q) {
    if (!a.connected(q) || (q.id === pt.from && pt.flightT < GIANT_IMMUNE)) return
    const d = a.dist(s.bodies[q.id].x, s.bodies[q.id].y, pt.x, pt.y)
    if (d < GIANT_R + BODY_R && d < bestD) {
      bestD = d
      catcher = q.id
    }
  })
  if (catcher >= 0) catchPotato(s, a, pt, catcher)
  else if (pt.flightT > GIANT_MAX_FLIGHT) pt.target = nearestTo(s, a, pt.x, pt.y, -1)
}

function flyHoming(s, a, pt) {
  if (!a.connected(pt.target)) pt.target = nearestTo(s, a, pt.x, pt.y, -1)
  if (pt.target < 0) return
  const t = s.bodies[pt.target]
  const dx = t.x - pt.x
  const dy = t.y - pt.y
  const d = Math.sqrt(dx * dx + dy * dy)
  const step = FLIGHT_SPEED * a.dt
  if (d <= Math.max(CATCH_REACH, step)) {
    catchPotato(s, a, pt, pt.target)
    return
  }
  pt.x += (dx / d) * step
  pt.y += (dy / d) * step
}

function stepPotato(s, a, pt) {
  pt.fuse -= a.dt
  if (pt.holder >= 0) {
    const b = s.bodies[pt.holder]
    pt.x = b.x
    pt.y = b.y
    s.held[pt.holder] += a.dt
    // Un joueur parti ne garde pas la patate : elle file vers le plus proche (B7).
    const heir = a.connected(pt.holder) ? -1 : nearestTo(s, a, b.x, b.y, pt.holder)
    if (heir >= 0) sendTo(s, a, pt, pt.holder, heir)
    return
  }
  pt.flightT += a.dt
  if (pt.target >= 0) flyHoming(s, a, pt)
  else flyGiant(s, a, pt)
}

// Le tic-tac s'emballe à mesure que la mèche brûle, sans jamais dire combien il en reste.
function tickInterval(pt) {
  const k = pt.tempo > 0 ? Math.min(1, Math.max(0, (pt.fuseMax - pt.fuse) / pt.tempo)) : 1
  return TICK_SLOW + (TICK_FAST - TICK_SLOW) * Math.pow(k, TICK_CURVE)
}

// Une seule horloge sonne, celle de la patate la plus pressée : deux tic-tac mêlés ne s'entendraient plus.
function stepTicks(s, a) {
  let first = null
  s.potatoes.forEach(function (pt) {
    if (first === null || pt.fuse < first.fuse) first = pt
  })
  s.potatoes.forEach(function (pt) {
    pt.tick -= a.dt
    if (pt.tick > 0) return
    pt.tick = tickInterval(pt)
    if (pt === first) playSfx(s, a, 'blip')
  })
}

const BOOM_FREEZE = 0.8

// Qui tient la patate perd ; chaque autre présent gagne 1 point plus 1 par seconde où il l'a gardée (le risque paie).
// En vol, c'est le lanceur qui saute : il a trop attendu.
function resolveBoom(s, a, blown) {
  const mult = s.finale ? FINALE_MULT : 1
  const loss = BOOM_LOSS * mult
  const losers = []
  blown.forEach(function (pt) {
    const id = pt.holder >= 0 ? pt.holder : pt.from
    if (losers.indexOf(id) < 0) losers.push(id)
    a.burst(pt.x, pt.y, 'orange', BURST_BOOM)
    a.burst(pt.x, pt.y, 'yellow', BURST_BOOM / 2)
    s.boomX = pt.x
    s.boomY = pt.y
  })
  losers.forEach(function (id) {
    const b = s.bodies[id]
    a.setScore(id, Math.max(0, a.score(id) - loss))
    a.popup(b.x, b.y - POPUP_RISE, '-' + loss, 'red')
    a.rumble(id, RUMBLE_BOOM_MS)
    a.tell(id, 'BOUM ! -' + loss)
    b.frozenT = BOOM_FREEZE
  })
  a.players.forEach(function (q) {
    if (losers.indexOf(q.id) >= 0 || !a.connected(q)) return
    const gain = (SURVIVE_POINTS + Math.floor(Math.min(HELD_CAP, s.held[q.id]) * HELD_POINTS_PER_SECOND)) * mult
    const b = s.bodies[q.id]
    a.addScore(q.id, gain)
    a.popup(b.x, b.y - POPUP_RISE, '+' + gain, q.color)
  })
  playSfx(s, a, 'boom')
  a.shake(SHAKE_BOOM, SHAKE_BOOM_SECONDS)
  s.loser = losers[0]
  s.losers = losers
  s.potatoes = []
  s.phase = 'boom'
  s.phaseT = BOOM_SECONDS
  s.nextRule = pickNextRule(s, a)
}

function stepPhase(s, a) {
  if (s.phase === 'play') {
    s.roundT += a.dt
    s.potatoes.forEach(function (pt) {
      stepPotato(s, a, pt)
    })
    stepTicks(s, a)
    const blown = s.potatoes.filter(function (pt) {
      return pt.fuse <= 0
    })
    if (blown.length > 0) resolveBoom(s, a, blown)
    return
  }
  s.phaseT -= a.dt
  if (s.phaseT > 0) return
  if (s.phase === 'boom') {
    // La règle suivante s'affiche une seconde avant la remise en jeu.
    s.phase = 'announce'
    s.phaseT = ANNOUNCE_SECONDS
    playSfx(s, a, 'power')
  } else {
    s.roundNo += 1
    s.losers = []
    startRound(s, a)
  }
}

function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
    a.shake(SHAKE_FINALE, SHAKE_FINALE_SECONDS)
  }
  s.finaleT = Math.max(0, s.finaleT - a.dt)
}

function updateRound(s, a) {
  if (!s.told) {
    s.told = true
    a.players.forEach(function (p) {
      a.tell(p, 'A = LANCER')
    })
  }
  updateFinale(s, a)
  a.players.forEach(function (p) {
    moveBody(s, a, s.bodies[p.id], p)
  })
  separate(s, a)
  a.players.forEach(function (p) {
    tryThrow(s, a, p)
  })
  stepPhase(s, a)
  updateArena(s, a)
}

const EDGE_BLINK_RATE = 4
const ICE_ALPHA = 0.18
const MARK_ALPHA = 0.3
const VENUE_ALPHA = 0.55
const SHADOW_ALPHA = 0.45
const METER_MAX = 12
const METER_PER_SECOND = 1.2
const TAG_RISE = 11
const TAG_LINE = 8
const TAG_TRIES = 8
const GLYPH_WIDTH = 6
const SMOKE_ALPHA = 0.6

function redIsTaken(a) {
  return a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
}

// Bleu au repos ; rouge qui clignote à 2 Hz dans les dix dernières secondes, blanc si un joueur est déjà rouge (B5, D7).
function edgeColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return 'blue'
  return redIsTaken(a) ? 'white' : 'red'
}

function drawArena(s, g, a) {
  const ar = s.arena
  const x = Math.round(ar.x)
  const y = Math.round(ar.y)
  const w = Math.round(ar.w)
  const h = Math.round(ar.h)
  g.glow(true)
  g.rect(x - 2, y - 2, w + 4, h + 4, edgeColor(a))
  g.glow(false)
  g.rect(x, y, w, h, 'panel')
  if (s.rule === 'ice' && s.phase === 'play') {
    g.alpha(ICE_ALPHA)
    g.rect(x, y, w, h, 'blue')
    g.alpha(1)
  }
  g.alpha(MARK_ALPHA)
  g.ring(Math.round(x + w / 2), Math.round(y + h / 2), Math.round(h / 4), 'gray')
  g.alpha(VENUE_ALPHA)
  // Le nom choisi par l'organisateur s'affiche tel quel au rond central, comme un logo de terrain (J4).
  const venue = String(a.opt.venue)
  if (venue.length > 0) g.text(venue, Math.round(x + w / 2), Math.round(y + h / 2) - 3, 'gray', { align: 'center' })
  g.alpha(1)
}

function isSooty(s, id) {
  return s.phase !== 'play' && Array.isArray(s.losers) && s.losers.indexOf(id) >= 0
}

function drawBody(s, g, a, p) {
  const b = s.bodies[p.id]
  const x = Math.round(b.x)
  const y = Math.round(b.y)
  g.alpha(SHADOW_ALPHA)
  g.circle(x, y + BODY_R, BODY_R - 1, 'black')
  g.alpha(a.connected(p) ? 1 : 0.35)
  // Figé après une réception : il tremble d'un pixel, le joueur voit qu'il ne répond plus.
  const shiver = b.frozenT > 0 ? (a.frame % 4 < 2 ? -1 : 1) : 0
  g.sprite(KID, x - 5 + shiver, y - 5, { color: p.color, flipX: b.aimX < 0 })
  g.alpha(1)
  if (b.frozenT > 0) g.ring(x, y, BODY_R + 2, 'white')
  if (b.denyT > 0) g.ring(x, y, BODY_R + 3, 'gray')
  if (isSooty(s, p.id)) {
    g.alpha(SMOKE_ALPHA)
    g.circle(x - 2, y - 8, 2, 'gray')
    g.circle(x + 2, y - 10, 3, 'gray')
    g.alpha(1)
  }
  // Jauge du risque : plus on a gardé la patate pendant la ronde, plus elle rapportera aux survivants.
  const held = Math.min(METER_MAX, Math.round(s.held[p.id] * METER_PER_SECOND))
  if (held > 0) g.rect(x - Math.round(METER_MAX / 2), y + BODY_R + 2, held, 2, 'yellow')
}

const TICK_FLASH = 0.08
const INTRO_SECONDS = 2.5
const RULE_ALPHA = 0.7
const RULE_TEXT = {
  normal: 'PASSEZ LA PATATE',
  double: 'DEUX PATATES',
  shrink: 'ARENE RETRECIE',
  ice: 'SOL GLISSANT',
  giant: 'PATATE GEANTE',
}

function tagWidth(p) {
  return p.name.length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Les pseudos montent d'un cran quand les joueurs se groupent : à 8, tous restent lisibles (B6).
function drawTags(s, g, a) {
  const placed = []
  a.players.forEach(function (p) {
    const b = s.bodies[p.id]
    const half = tagWidth(p) / 2 + 2
    const x = Math.min(a.W - half, Math.max(half, b.x))
    let y = b.y - TAG_RISE
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    y = Math.max(a.top + 5, y)
    placed.push({ p: p, x: x, y: y })
    g.tag(p, Math.round(x), Math.round(y))
  })
}

function potatoSpot(s, pt) {
  if (pt.holder < 0) return { x: pt.x, y: pt.y - (pt.giant ? 2 : 4) }
  const b = s.bodies[pt.holder]
  if (pt.giant) return { x: b.x, y: b.y - BODY_R - GIANT_R + 2 }
  return { x: b.x + (b.aimX < 0 ? -1 : 1) * (BODY_R + 2), y: b.y - 2 }
}

// La patate brille à chaque tic : son clignotement suit le tic-tac qui s'emballe.
function drawPotato(s, g, a, pt) {
  const at = potatoSpot(s, pt)
  const scale = pt.giant ? 2 : 1
  const w = POTATO[0].length * scale
  const h = POTATO.length * scale
  const x = Math.round(at.x - w / 2)
  const y = Math.round(at.y - h / 2)
  const flash = pt.tick > tickInterval(pt) - TICK_FLASH
  if (pt.holder < 0) {
    g.alpha(SHADOW_ALPHA)
    g.circle(Math.round(pt.x), Math.round(pt.y + 3), pt.giant ? 5 : 2, 'black')
    g.alpha(1)
  }
  // Le porteur est cerclé d'orange en permanence : tout le monde sait qui fuir.
  if (pt.holder >= 0) g.ring(Math.round(s.bodies[pt.holder].x), Math.round(s.bodies[pt.holder].y), BODY_R + 4, flash ? 'white' : 'orange')
  g.glow(flash)
  g.sprite(POTATO, x, y, { scale: scale })
  g.glow(false)
  const fx = Math.round(at.x + w / 4)
  g.line(fx, y, fx + 2, y - 3 * scale, 'gray')
  g.circle(fx + 2, y - 3 * scale - 1, flash ? 2 : 1, flash ? 'white' : 'red')
}

function drawTexts(s, g, a) {
  const cx = Math.round(a.W / 2)
  const cy = Math.round(a.top + (a.H - a.top) / 2)
  if (s.phase === 'play' && s.rule !== 'normal') {
    g.alpha(RULE_ALPHA)
    g.text(RULE_TEXT[s.rule] || '', cx, Math.round(s.arena.y + s.arena.h) - 10, 'gray', { align: 'center' })
    g.alpha(1)
  }
  g.glow(true)
  if (s.phase === 'boom') {
    const bx = Math.round(a.clamp(s.boomX, 60, a.W - 60))
    const by = Math.round(a.clamp(s.boomY - 26, a.top + 6, a.H - 30))
    g.text('BOUM !', bx, by, 'orange', { size: 3, align: 'center' })
  } else if (s.phase === 'announce') {
    g.text(RULE_TEXT[s.nextRule] || '', cx, cy - 7, 'white', { size: 2, align: 'center' })
  } else if (s.roundNo === 1 && s.roundT < INTRO_SECONDS) {
    g.text(RULE_TEXT.normal, cx, cy - 30, 'white', { size: 2, align: 'center' })
  }
  if (s.finaleT > 0) g.text('POINTS DOUBLES', cx, cy + 22, 'yellow', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawArena(s, g, a)
  const order = a.players.slice().sort(function (p, q) {
    return s.bodies[p.id].y - s.bodies[q.id].y
  })
  order.forEach(function (p) {
    drawBody(s, g, a, p)
  })
  s.potatoes.forEach(function (pt) {
    drawPotato(s, g, a, pt)
  })
  drawTags(s, g, a)
  drawTexts(s, g, a)
}

const BOT_THROW_RANGE = 58
const BOT_GIANT_RANGE = 90
const BOT_REACT_CHANCE = 0.12
const BOT_PANIC_TICK = 0.4
const BOT_PATIENCE_BASE = 1
const BOT_PATIENCE_SPREAD = 3
const BOT_STALK = 0.55
const BOT_FLEE_RANGE = 90
const BOT_WALL_ZONE = 28
const BOT_WALL_PULL = 1.6
const BOT_HOME = 0.6
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Pseudo-hasard pur (image, identifiant) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function hashNoise(a, id) {
  const n = Math.sin(a.frame * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function unit(dx, dy) {
  const d = Math.sqrt(dx * dx + dy * dy)
  return d > 0.001 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 }
}

// Chaque robot a son tempérament : certains gardent la patate pour marquer gros, d'autres la lâchent aussitôt.
function botPatience(p) {
  const n = Math.sin(p.id * HASH_MUL_ID + 1) * HASH_SCALE
  return BOT_PATIENCE_BASE + (n - Math.floor(n)) * BOT_PATIENCE_SPREAD
}

// Le robot n'entend que ce que tout le monde entend : le rythme du tic-tac, et depuis quand il tient la patate.
function botCarry(s, a, p, b, pt) {
  const target = nearestTo(s, a, b.x, b.y, p.id)
  if (target < 0) return { x: 0, y: 0, a: false }
  const o = s.bodies[target]
  const dir = unit(o.x - b.x, o.y - b.y)
  const d = a.dist(b.x, b.y, o.x, o.y)
  const wants = tickInterval(pt) < BOT_PANIC_TICK || s.roundT - (pt.catchAt || 0) > botPatience(p)
  if (!wants) return { x: dir.x * BOT_STALK, y: dir.y * BOT_STALK, a: false }
  const ready = d < (pt.giant ? BOT_GIANT_RANGE : BOT_THROW_RANGE)
  return { x: dir.x, y: dir.y, a: ready && hashNoise(a, p.id) < BOT_REACT_CHANCE }
}

function threatOf(s, a, me) {
  const b = s.bodies[me]
  let best = null
  s.potatoes.forEach(function (pt) {
    if (pt.holder === me) return
    const at = pt.holder >= 0 ? s.bodies[pt.holder] : pt
    const d = a.dist(at.x, at.y, b.x, b.y)
    if (best === null || d < best.d) best = { x: at.x, y: at.y, d: d }
  })
  return best
}

// Sans patate, il fuit la plus proche en se gardant des coins, où l'on finit toujours par la recevoir.
function botFlee(s, a, p, b) {
  const ar = s.arena
  const cx = ar.x + ar.w / 2
  const cy = ar.y + ar.h / 2
  const home = unit(cx - b.x, cy - b.y)
  const threat = threatOf(s, a, p.id)
  if (threat === null || threat.d > BOT_FLEE_RANGE) {
    const far = a.dist(b.x, b.y, cx, cy) > ar.h / 4
    return far ? { x: home.x * BOT_HOME, y: home.y * BOT_HOME, a: false } : { x: 0, y: 0, a: false }
  }
  const away = unit(b.x - threat.x, b.y - threat.y)
  const edge = Math.min(b.x - ar.x, ar.x + ar.w - b.x, b.y - ar.y, ar.y + ar.h - b.y)
  const pull = a.clamp(1 - edge / BOT_WALL_ZONE, 0, 1) * BOT_WALL_PULL
  const v = unit(away.x + home.x * pull, away.y + home.y * pull)
  return { x: v.x, y: v.y, a: false }
}

function botInput(s, p, a) {
  const b = s.bodies[p.id]
  if (b.frozenT > 0) return { x: 0, y: 0, a: false }
  const pt = s.potatoes.find(function (q) {
    return q.holder === p.id
  })
  return pt ? botCarry(s, a, p, b, pt) : botFlee(s, a, p, b)
}

Arcadian.game({
  title: 'Patate Chaude',
  tagline: 'Refile la patate avant qu\'elle saute, mais garde-la assez pour marquer',
  players: { min: 3, max: 8 },
  controls: 'stick+a',
  duration: 120,
  genre: ['arene', 'hasard'],
  tags: ['patate', 'explosion', 'passe', 'surprise', 'fete'],
  // NOTE 2026-11 : fiche du jeu (SPEC §18), valeurs littérales (S2). « Lancer » redit le a.tell de updateRound (C5, S6) ;
  // « Courir et viser » car le stick règle aussi la visée (throwTarget, launchGiant) ; les astuces suivent la portée du lancer
  // (THROW_RANGE) et le tic-tac (tickInterval) : à garder alignés si le jeu change.
  howto: {
    aim: 'Finis en tête sans tenir la patate quand elle explose',
    pad: { stick: 'Courir et viser', a: 'Lancer' },
    tips: ['Vise un joueur proche avant de lancer', 'Écoute le tic-tac : quand il accélère, lance-la vite'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: 14, default: 'LE FOUR' },
    surprises: { label: 'Règles surprises', type: 'toggle', default: true, labels: { true: 'Avec surprises', false: 'Sans surprises' } },
    fuse: { label: 'Durée de mèche', type: 'range', min: 1, max: 3, default: 2,
      labels: { 1: 'Courte', 2: 'Normale', 3: 'Longue' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
