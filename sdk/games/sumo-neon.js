// Sumo Néon : jeu officiel Arcadian et exemple de référence pour le Studio.
// Rôle : lutte de 2 à 8 joueurs sur un ring qui rétrécit ; une charge pousse, sortir un rival rapporte un point.
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à L) ; le pseudo suit chaque lutteur toute la manche (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// hasard par a.rand() seulement ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/sumo-neon.js ; node scripts/make-shots.js sumo-neon ; scripts/test-sdk.js.

// Le ring grandit avec l'effectif pour garder la même densité de 3 à 8 joueurs.
const RING_START_BASE = 36
const RING_START_PER_PLAYER = 4
const RING_END_BASE = 22
const RING_END_PER_PLAYER = 3
// NOTE 2026-11 : en duel, aucun coup ne vient de côté ; sur le ring de la formule (rayon 44), une charge
// au centre ne sortait personne : 3 chutes en 60 s. Plus serré, chaque charge compte dès le début (B9).
const DUEL_PLAYERS = 2
const DUEL_RING_START = 35
const DUEL_RING_END = 26
const SHRINK_FROM = 0.2
const SHRINK_UNTIL = 0.9
const FINALE_FROM = 2 / 3
const RING_BORDER = 2
const FALL_MARGIN = 1

// Au-delà de 4 joueurs, des lutteurs plus petits gardent le ring lisible (B10).
const RADIUS_BIG = 7
const RADIUS_SMALL = 5
const SMALL_FROM_PLAYERS = 5
const START_RING_RATIO = 0.5
const RESPAWN_RADIUS = 12
const RESPAWN_TRIES = 8

const MOVE_SPEED = 62
const DEAD_ZONE = 0.2
const DASH_SPEED = 210
const DASH_SECONDS = 0.16
const DASH_COOLDOWN = 1.5
const DENY_SECONDS = 0.2

// Poussée de la charge : base + palier * niveau de l'option « Force des coups ».
const KNOCK_BASE = 90
const KNOCK_PER_LEVEL = 30
const KNOCK_MAX = 320
const RECOIL = 45
const FRICTION_GRIP = 4.5
const FRICTION_ICE = 2.5

// Après un coup reçu, le lutteur garde 20 % de sa vitesse : sans cela, marcher à contre-sens annule la poussée.
const STUN_SECONDS = 0.3
const STUN_CONTROL = 0.2
// Pendant le vol qui suit une charge, frôler un tiers ne lui donne pas le point : il revient à qui a chargé.
const CREDIT_HOLD_SECONDS = 0.6

const FALL_SECONDS = 0.7
const INVULN_SECONDS = 1.5
const CREDIT_SECONDS = 4
const POINTS_NORMAL = 1
const POINTS_FINALE = 2

const TAG_RISE = 9
// Sous le lutteur, le pseudo passe sous la jauge de charge.
const TAG_DROP = 10
const TAG_LINE = 8
const TAG_TRIES = 8
// g.tag n'écrit que les 8 premières lettres du pseudo (PROTOCOL.md, bandeau et pseudos).
const TAG_CHARS = 8
const GLYPH_WIDTH = 6
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const EDGE_MARGIN = 2
const BLINK_SECONDS = 0.1
const SHADOW_ALPHA = 0.45
const BAR_WIDTH = 10
const BANNER_MARGIN = 10

// Retours : vibrations (ms), gerbes de particules, secousses (force F13 : moins de 6 hors événement rare).
const RUMBLE_HIT_MS = 120
const RUMBLE_STRIKE_MS = 60
const RUMBLE_FALL_MS = 250
const RUMBLE_POINT_MS = 120
const BURST_DASH = 6
const BURST_STRIKE = 10
const BURST_FALL = 14
const BURST_RESPAWN = 8
const SHAKE_STRIKE = 2.5
const SHAKE_STRIKE_SECONDS = 0.12
const SHAKE_FALL = 4
const SHAKE_FALL_SECONDS = 0.2
const SHAKE_FINALE = 3
const SHAKE_FINALE_SECONDS = 0.3
const POPUP_RISE = 6

// Dessin : le bord clignote à 2 Hz (F14), les repères du sol restent discrets.
const EDGE_BLINK_RATE = 4
const FLOOR_MARK_ALPHA = 0.4
const FLOOR_MARK_RATIO = 0.6
const FLOOR_MARK_GAP = 4
const SHADOW_DROP = 0.7
const SHADOW_SIZE = 0.9
const TRAIL_COPIES = 2
const TRAIL_ALPHA = 0.5
const TRAIL_STEP = 6
const SINK_PIXELS = 6
const SHIVER_FRAMES = 4
const FINALE_TEXT_DROP = 12

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Couleur du 8e joueur (SPEC §7) : le bord ne passe au rouge que si personne ne la porte (B5).
const RED_PLAYER_HEX = '#ff1744'

const BOT_SAFE_RATIO = 0.7
const BOT_DASH_RANGE = 34
// Chance par image qu'un robot réagisse : ~0,2 s de délai, comme un humain, et deux robots ne chargent plus en même temps.
const BOT_REACT_CHANCE = 0.08
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

const SUMO_BIG = [
  '.....wwww.....',
  '....######....',
  '..##########..',
  '.############.',
  '.##ww####ww##.',
  '###wk####kw###',
  '##############',
  '##############',
  'ssssssssssssss',
  'sssssswwssssss',
  '.############.',
  '..##########..',
  '...###..###...',
  '...##....##...',
]

const SUMO_SMALL = [
  '...wwww...',
  '..######..',
  '.########.',
  '.#w####w#.',
  '##########',
  'ssssssssss',
  'sssswwssss',
  '.########.',
  '..##..##..',
  '..#....#..',
]

function ringCenterX(a) {
  return a.W / 2
}

function ringCenterY(a) {
  return a.top + (a.H - a.top) / 2
}

function ringStartRadius(a) {
  if (a.players.length === DUEL_PLAYERS) return DUEL_RING_START
  return RING_START_BASE + RING_START_PER_PLAYER * a.players.length
}

function ringEndRadius(a) {
  if (a.players.length === DUEL_PLAYERS) return DUEL_RING_END
  return RING_END_BASE + RING_END_PER_PLAYER * a.players.length
}

function fighterRadius(a) {
  return a.players.length >= SMALL_FROM_PLAYERS ? RADIUS_SMALL : RADIUS_BIG
}

function knockForce(a) {
  return Math.min(KNOCK_MAX, KNOCK_BASE + KNOCK_PER_LEVEL * a.opt.power)
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function slotAngle(a, id, offset) {
  return offset + (id * Math.PI * 2) / Math.max(1, a.players.length)
}

function makeFighter(a, p, offset) {
  const angle = slotAngle(a, p.id, offset)
  const dist = ringStartRadius(a) * START_RING_RATIO
  return {
    x: ringCenterX(a) + Math.cos(angle) * dist,
    y: ringCenterY(a) + Math.sin(angle) * dist,
    kx: 0,
    ky: 0,
    aimX: -Math.cos(angle),
    aimY: -Math.sin(angle),
    dashT: 0,
    cool: 0,
    // Protégé au coup d'envoi comme après une chute : le plus prompt ne marque pas avant que chacun
    // ait trouvé son lutteur (C11) ; en duel, la première charge sortait l'autre en 0,3 s.
    invuln: INVULN_SECONDS,
    fallT: 0,
    denyT: 0,
    stunT: 0,
    holdT: 0,
    lastBy: -1,
    lastT: 0,
  }
}

function initState(a) {
  // Un seul tirage : tout le cercle de départ tourne, personne n'est avantagé (B3).
  const offset = a.rand() * Math.PI * 2
  return {
    fighters: a.players.map(function (p) {
      return makeFighter(a, p, offset)
    }),
    spin: offset,
    ringR: ringStartRadius(a),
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

function isActive(f) {
  return f.fallT <= 0
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A = CHARGER')
  })
}

function updateRing(s, a) {
  if (!a.opt.shrink) return
  const k = a.clamp((roundProgress(a) - SHRINK_FROM) / (SHRINK_UNTIL - SHRINK_FROM), 0, 1)
  s.ringR = a.lerp(ringStartRadius(a), ringEndRadius(a), k)
}

function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
    a.shake(SHAKE_FINALE, SHAKE_FINALE_SECONDS)
  }
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

function tickTimers(f, a) {
  f.dashT = Math.max(0, f.dashT - a.dt)
  f.cool = Math.max(0, f.cool - a.dt)
  f.invuln = Math.max(0, f.invuln - a.dt)
  f.denyT = Math.max(0, f.denyT - a.dt)
  f.stunT = Math.max(0, f.stunT - a.dt)
  f.holdT = Math.max(0, f.holdT - a.dt)
}

function tryDash(s, a, f, p) {
  if (!a.pressed(p, 'a')) return
  if (f.cool > 0 || f.stunT > 0) {
    // Refus visible tout de suite (C8) : le joueur sait que son appui est arrivé.
    f.denyT = DENY_SECONDS
    return
  }
  f.dashT = DASH_SECONDS
  f.cool = DASH_COOLDOWN
  // Attaquer fait perdre la protection de retour : pas de charge sans risque.
  f.invuln = 0
  playSfx(s, a, 'shoot')
  a.burst(f.x, f.y, p.color, BURST_DASH)
}

function steer(a, f, p) {
  const stick = readStick(a, p)
  if (stick.norm > 0) {
    f.aimX = stick.x / stick.norm
    f.aimY = stick.y / stick.norm
  }
  return stick
}

function push(a, f, nx, ny, force) {
  f.kx = a.clamp(f.kx + nx * force, -KNOCK_MAX, KNOCK_MAX)
  f.ky = a.clamp(f.ky + ny * force, -KNOCK_MAX, KNOCK_MAX)
}

// Filet de sécurité (E12) : même lancé très fort, un lutteur ne quitte jamais la zone utile.
function confine(a, f) {
  const r = fighterRadius(a)
  f.x = a.clamp(f.x, EDGE_MARGIN + r, a.W - EDGE_MARGIN - r)
  f.y = a.clamp(f.y, a.top + EDGE_MARGIN + r, a.H - EDGE_MARGIN - r)
}

function drift(a, f) {
  const friction = a.opt.ice ? FRICTION_ICE : FRICTION_GRIP
  f.x += f.kx * a.dt
  f.y += f.ky * a.dt
  const keep = Math.max(0, 1 - friction * a.dt)
  f.kx *= keep
  f.ky *= keep
}

function moveFighter(a, f, p) {
  if (f.dashT > 0) {
    f.x += f.aimX * DASH_SPEED * a.dt
    f.y += f.aimY * DASH_SPEED * a.dt
  } else {
    const stick = steer(a, f, p)
    const control = f.stunT > 0 ? STUN_CONTROL : 1
    f.x += stick.x * MOVE_SPEED * control * a.dt
    f.y += stick.y * MOVE_SPEED * control * a.dt
  }
  drift(a, f)
  confine(a, f)
}

function strike(s, a, att, vic, attId, vicId, nx, ny) {
  push(a, vic, nx, ny, knockForce(a))
  push(a, att, -nx, -ny, RECOIL)
  att.dashT = 0
  vic.stunT = STUN_SECONDS
  vic.holdT = CREDIT_HOLD_SECONDS
  playSfx(s, a, 'hit')
  a.shake(SHAKE_STRIKE, SHAKE_STRIKE_SECONDS)
  a.burst((att.x + vic.x) / 2, (att.y + vic.y) / 2, a.players[attId].color, BURST_STRIKE)
  a.rumble(vicId, RUMBLE_HIT_MS)
  a.rumble(attId, RUMBLE_STRIKE_MS)
}

function touch(f, otherId, now) {
  f.lastBy = otherId
  f.lastT = now
}

function canCollide(s, a, i) {
  return a.connected(i) && isActive(s.fighters[i])
}

// Contacts de l'image, relevés avant toute poussée : l'issue ne dépend pas de l'ordre de lecture.
function contacts(s, a) {
  const n = a.players.length
  const reach = fighterRadius(a) * 2
  const list = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!canCollide(s, a, i) || !canCollide(s, a, j)) continue
      const d = a.dist(s.fighters[i].x, s.fighters[i].y, s.fighters[j].x, s.fighters[j].y)
      if (d < reach) list.push({ i: i, j: j, d: d })
    }
  }
  return list
}

// Le plus proche des lutteurs au contact de id qui passent le filtre ok, ou -1.
function closest(list, id, ok) {
  let best = -1
  let bestD = Infinity
  list.forEach(function (c) {
    const other = c.i === id ? c.j : c.j === id ? c.i : -1
    if (other >= 0 && c.d < bestD && ok(other)) {
      best = other
      bestD = c.d
    }
  })
  return best
}

// Deux lutteurs qui se chevauchent s'écartent chacun de moitié ; pile superposés, sur l'axe horizontal (E13, I5).
function separate(s, a, i, j) {
  const fi = s.fighters[i]
  const fj = s.fighters[j]
  const reach = fighterRadius(a) * 2
  const d = a.dist(fi.x, fi.y, fj.x, fj.y)
  if (d >= reach) return
  const nx = d > 0.001 ? (fj.x - fi.x) / d : 1
  const ny = d > 0.001 ? (fj.y - fi.y) / d : 0
  const half = (reach - d) / 2
  fi.x -= nx * half
  fi.y -= ny * half
  fj.x += nx * half
  fj.y += ny * half
}

// NOTE 2026-11 : les paires se lisaient dans l'ordre des joueurs : une charge frappait le premier inscrit
// et le point allait au dernier inscrit touché ; à 3 joueurs et plus, le dernier inscrit marquait
// 1,4 à 1,6 fois la moyenne. Charge et point vont désormais au contact le plus proche.
function collideAll(s, a) {
  const list = contacts(s, a)
  const targets = s.fighters.map(function (f, i) {
    if (f.dashT <= 0) return -1
    return closest(list, i, function (j) {
      return s.fighters[j].invuln <= 0
    })
  })
  const touchers = s.fighters.map(function (f, i) {
    return closest(list, i, function () {
      return true
    })
  })
  targets.forEach(function (j, i) {
    if (j < 0) return
    const att = s.fighters[i]
    const vic = s.fighters[j]
    const d = a.dist(att.x, att.y, vic.x, vic.y)
    // Pile superposés, la charge pousse dans sa propre direction.
    const nx = d > 0.001 ? (vic.x - att.x) / d : att.aimX
    const ny = d > 0.001 ? (vic.y - att.y) / d : att.aimY
    strike(s, a, att, vic, i, j, nx, ny)
  })
  s.fighters.forEach(function (f, i) {
    const striker = closest(list, i, function (j) {
      return targets[j] === i
    })
    if (striker >= 0) touch(f, striker, a.t)
    else if (touchers[i] >= 0 && f.holdT <= 0) touch(f, touchers[i], a.t)
  })
  list.forEach(function (c) {
    separate(s, a, c.i, c.j)
  })
}

function awardPoint(s, a, scorerId, at) {
  const points = s.finale ? POINTS_FINALE : POINTS_NORMAL
  a.addScore(scorerId, points)
  a.popup(at.x, at.y - POPUP_RISE, '+' + points, a.players[scorerId].color)
  playSfx(s, a, 'coin')
  a.rumble(scorerId, RUMBLE_POINT_MS)
}

function startFall(s, a, f, p) {
  const credited = f.lastBy >= 0 && f.lastBy !== p.id && a.t - f.lastT <= CREDIT_SECONDS
  f.fallT = FALL_SECONDS
  f.dashT = 0
  playSfx(s, a, 'lose')
  a.shake(SHAKE_FALL, SHAKE_FALL_SECONDS)
  a.burst(f.x, f.y, p.color, BURST_FALL)
  a.rumble(p, RUMBLE_FALL_MS)
  a.tell(p, 'AU CENTRE !')
  if (credited) awardPoint(s, a, f.lastBy, f)
  f.lastBy = -1
}

function isFreeSpot(s, a, id, x, y) {
  const reach = fighterRadius(a) * 2 + 1
  return s.fighters.every(function (f, j) {
    return j === id || !isActive(f) || a.dist(f.x, f.y, x, y) >= reach
  })
}

// 8 essais au plus, puis le premier candidat : les lutteurs se séparent seuls ensuite (I8).
function respawnSpot(s, a, p) {
  let fallback = null
  for (let k = 0; k < RESPAWN_TRIES; k++) {
    const angle = slotAngle(a, p.id, s.spin) + (k * Math.PI * 2) / RESPAWN_TRIES
    const spot = {
      x: ringCenterX(a) + Math.cos(angle) * RESPAWN_RADIUS,
      y: ringCenterY(a) + Math.sin(angle) * RESPAWN_RADIUS,
    }
    if (fallback === null) fallback = spot
    if (isFreeSpot(s, a, p.id, spot.x, spot.y)) return spot
  }
  return fallback
}

function respawn(s, a, f, p) {
  const spot = respawnSpot(s, a, p)
  f.x = spot.x
  f.y = spot.y
  f.kx = 0
  f.ky = 0
  f.cool = 0
  f.invuln = INVULN_SECONDS
  // La gerbe d'arrivée et le clignotement habillent la réapparition (F11).
  a.burst(f.x, f.y, p.color, BURST_RESPAWN)
}

function advanceFall(s, a, f, p) {
  f.fallT = Math.max(0, f.fallT - a.dt)
  drift(a, f)
  confine(a, f)
  if (f.fallT === 0) respawn(s, a, f, p)
}

// Un joueur parti reste sur le ring en fantôme : sans entrée, sans collision, jamais pris pour cible (B7).
function stepGhost(s, a, f) {
  f.dashT = 0
  drift(a, f)
  const cx = ringCenterX(a)
  const cy = ringCenterY(a)
  const limit = s.ringR - fighterRadius(a)
  const d = a.dist(f.x, f.y, cx, cy)
  if (d > limit && d > 0.001) {
    f.x = cx + ((f.x - cx) * limit) / d
    f.y = cy + ((f.y - cy) * limit) / d
  }
}

function stepFighter(s, a, f, p) {
  tickTimers(f, a)
  if (!isActive(f)) {
    advanceFall(s, a, f, p)
  } else if (!a.connected(p)) {
    stepGhost(s, a, f)
  } else {
    tryDash(s, a, f, p)
    moveFighter(a, f, p)
  }
}

function checkFall(s, a, f, p) {
  if (!isActive(f) || !a.connected(p)) return
  const d = a.dist(f.x, f.y, ringCenterX(a), ringCenterY(a))
  if (d > s.ringR + FALL_MARGIN) startFall(s, a, f, p)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateRing(s, a)
  updateFinale(s, a)
  a.players.forEach(function (p) {
    stepFighter(s, a, s.fighters[p.id], p)
  })
  collideAll(s, a)
  a.players.forEach(function (p) {
    checkFall(s, a, s.fighters[p.id], p)
  })
}

function redIsTaken(a) {
  return a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
}

// Bleu au repos ; rouge qui clignote à 2 Hz sur les dernières secondes, blanc si un joueur est déjà rouge (B5, D7).
function edgeColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return 'blue'
  return redIsTaken(a) ? 'white' : 'red'
}

function drawFloor(s, g, a) {
  const cx = Math.round(ringCenterX(a))
  const cy = Math.round(ringCenterY(a))
  g.glow(true)
  g.circle(cx, cy, s.ringR + RING_BORDER, edgeColor(a))
  g.glow(false)
  g.circle(cx, cy, s.ringR, 'panel')
  g.alpha(FLOOR_MARK_ALPHA)
  g.ring(cx, cy, RESPAWN_RADIUS + FLOOR_MARK_GAP, 'blue')
  g.ring(cx, cy, Math.round(s.ringR * FLOOR_MARK_RATIO), 'blue')
  g.alpha(1)
  // Le nom choisi par l'organisateur s'affiche tel quel, sous le ring et jamais sous un lutteur (J4).
  const banner = String(a.opt.ring)
  if (banner.length > 0) g.text(banner, cx, a.H - BANNER_MARGIN, 'blue', { align: 'center' })
}

function drawOrder(s, a) {
  return a.players.slice().sort(function (p, q) {
    return s.fighters[p.id].y - s.fighters[q.id].y
  })
}

function drawShadow(s, g, a, p) {
  const f = s.fighters[p.id]
  const r = fighterRadius(a)
  g.alpha(f.fallT > 0 ? 0 : SHADOW_ALPHA)
  g.circle(Math.round(f.x), Math.round(f.y + r * SHADOW_DROP), Math.round(r * SHADOW_SIZE), 'black')
  g.alpha(1)
}

function drawTrail(s, g, a, p, rows) {
  const f = s.fighters[p.id]
  for (let k = 1; k <= TRAIL_COPIES; k++) {
    g.alpha(TRAIL_ALPHA / k)
    g.sprite(rows, Math.round(f.x - f.aimX * k * TRAIL_STEP - rows[0].length / 2), Math.round(f.y - f.aimY * k * TRAIL_STEP - rows.length / 2), {
      color: p.color,
      flipX: f.aimX < 0,
    })
  }
  g.alpha(1)
}

function bodyAlpha(a, p, f) {
  if (!a.connected(p)) return 0.35
  return f.fallT > 0 ? f.fallT / FALL_SECONDS : 1
}

function drawFighter(s, g, a, p) {
  const f = s.fighters[p.id]
  const rows = fighterRadius(a) === RADIUS_BIG ? SUMO_BIG : SUMO_SMALL
  const sink = f.fallT > 0 ? (1 - f.fallT / FALL_SECONDS) * SINK_PIXELS : 0
  const blinkHidden = f.invuln > 0 && Math.floor(f.invuln / BLINK_SECONDS) % 2 === 0
  if (f.dashT > 0) drawTrail(s, g, a, p, rows)
  if (f.invuln > 0) g.ring(Math.round(f.x), Math.round(f.y), fighterRadius(a) + 2, p.color)
  if (blinkHidden) return
  // Un lutteur étourdi tremble d'un pixel : le joueur voit qu'il ne répond plus qu'à moitié.
  const shiver = f.stunT > 0 ? (a.frame % SHIVER_FRAMES < SHIVER_FRAMES / 2 ? -1 : 1) : 0
  g.alpha(bodyAlpha(a, p, f))
  g.sprite(rows, Math.round(f.x - rows[0].length / 2) + shiver, Math.round(f.y - rows.length / 2 + sink), {
    color: p.color,
    flipX: f.aimX < 0,
  })
  g.alpha(1)
}

function drawChargeBar(s, g, a, p) {
  const f = s.fighters[p.id]
  if (f.fallT > 0 || !a.connected(p)) return
  const x = Math.round(f.x - BAR_WIDTH / 2)
  const y = Math.round(f.y + fighterRadius(a) + 3)
  const ready = f.cool <= 0
  const fill = Math.round(BAR_WIDTH * (1 - a.clamp(f.cool / DASH_COOLDOWN, 0, 1)))
  g.rect(x, y, BAR_WIDTH, 2, 'bg')
  g.rect(x, y, fill, 2, ready ? p.color : 'white')
  // Appui refusé : l'anneau blanc répond tout de suite (C8).
  if (f.denyT > 0) g.ring(Math.round(f.x), Math.round(f.y), fighterRadius(a) + 3, 'white')
}

function tagWidth(p) {
  return p.name.slice(0, TAG_CHARS).trim().length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Place k du pseudo : au-dessus, en dessous, puis une ligne plus loin de chaque côté.
function tagY(a, f, k) {
  const r = fighterRadius(a)
  const lines = Math.floor(k / 2) * TAG_LINE
  return k % 2 === 0 ? f.y - r - TAG_RISE - lines : f.y + r + TAG_DROP + lines
}

// Quand les lutteurs se groupent, chaque nom prend la première place libre autour du sien (B6).
// NOTE 2026-11 : le nom suit son lutteur toute la manche, chute comprise (SPEC B6). Les noms ne faisaient
// que monter : à 8 joueurs, un sur cinq finissait à plus de 30 px de son lutteur, jusqu'à 78 px.
function tagSlots(s, a) {
  const placed = []
  a.players.forEach(function (p) {
    const f = s.fighters[p.id]
    let y = tagY(a, f, 0)
    for (let k = 0; k < TAG_TRIES; k++) {
      if (tagFree(placed, p, f.x, tagY(a, f, k))) {
        y = tagY(a, f, k)
        break
      }
    }
    placed.push({ p: p, x: f.x, y: Math.max(a.top + 5, y) })
  })
  return placed
}

function drawTags(s, g, a) {
  tagSlots(s, a).forEach(function (t) {
    g.tag(t.p, t.x, t.y)
  })
}

function drawFinaleText(s, g, a) {
  if (s.finaleT <= 0) return
  g.glow(true)
  g.text('POINTS DOUBLES', Math.round(ringCenterX(a)), Math.round(ringCenterY(a) + FINALE_TEXT_DROP), 'white', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawFloor(s, g, a)
  const order = drawOrder(s, a)
  order.forEach(function (p) {
    drawShadow(s, g, a, p)
  })
  order.forEach(function (p) {
    drawFighter(s, g, a, p)
    drawChargeBar(s, g, a, p)
  })
  drawTags(s, g, a)
  drawFinaleText(s, g, a)
}

function nearestTarget(s, a, me) {
  const mine = s.fighters[me.id]
  let best = null
  let bestDist = Infinity
  a.players.forEach(function (q) {
    const other = s.fighters[q.id]
    if (q.id === me.id || !isActive(other) || !a.connected(q)) return
    const d = a.dist(mine.x, mine.y, other.x, other.y)
    if (d < bestDist) {
      best = other
      bestDist = d
    }
  })
  return best === null ? null : { f: best, d: bestDist }
}

function headTo(f, tx, ty) {
  const dx = tx - f.x
  const dy = ty - f.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < 0.001) return { x: 0, y: 0, a: false }
  return { x: dx / d, y: dy / d, a: false }
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botReacts(a, p) {
  const noise = Math.sin(a.frame * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise) < BOT_REACT_CHANCE
}

// Le robot revient au centre dès qu'il approche du bord, sinon il fonce sur le plus proche et charge à portée.
function botInput(s, p, a) {
  const f = s.fighters[p.id]
  if (!isActive(f)) return { x: 0, y: 0, a: false }
  const cx = ringCenterX(a)
  const cy = ringCenterY(a)
  const target = nearestTarget(s, a, p)
  if (target === null || a.dist(f.x, f.y, cx, cy) > s.ringR * BOT_SAFE_RATIO) return headTo(f, cx, cy)
  const move = headTo(f, target.f.x, target.f.y)
  move.a = target.d < BOT_DASH_RANGE && f.cool <= 0 && target.f.invuln <= 0 && botReacts(a, p)
  return move
}

Arcadian.game({
  title: 'Sumo Néon',
  tagline: 'Pousse tes amis hors du ring : le dernier qui les touche marque le point',
  players: { min: 2, max: 8 },
  controls: 'stick+a',
  duration: 90,
  genre: ['arene', 'sport'],
  tags: ['sumo', 'lutte', 'ring', 'poussee'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). Le but parle de points, pas du dernier debout :
  // un lutteur tombé revient au centre. La légende de A redit le « A = CHARGER » de tellControls (C5).
  howto: {
    aim: 'Sors tes rivaux du ring pour finir avec le plus de points',
    pad: { stick: 'Se déplacer', a: 'Charger' },
    tips: ['La jauge sous ton lutteur montre si ta charge est prête'],
  },
  options: {
    ring: { label: 'Nom du ring', type: 'text', max: 12, default: 'LE ROND' },
    shrink: { label: 'Ring rétrécit', type: 'toggle', default: true, labels: { true: 'Il rétrécit', false: 'Ring fixe' } },
    ice: { label: 'Sol glissant', type: 'toggle', default: false, labels: { true: 'Sol glissant', false: 'Sol normal' } },
    power: { label: 'Force des coups', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
