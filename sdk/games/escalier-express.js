// Escalier Express : jeu officiel Arcadian.
// Rôle : course de 2 à 8 maçons sur trois étages ; chaque brique ramassée pose une marche de son escalier, le premier au sommet gagne.
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à T ; v1.6 : a.announce, a.award, a.sfx(name, step)) ; le pseudo suit chaque maçon (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ;
// draw ne fait que lire ; les escaliers sont des couloirs personnels, personne ne bloque celui d'un autre (E7).
// Testé par : npm run validate -- sdk/games/escalier-express.js ; node scripts/make-shots.js escalier-express ; scripts/test-sdk.js.

// Plan de l'écran : trois terrasses d'échafaudage reliées par deux ponts, puis l'escalier du sommet, à droite.
const FLOOR_LEFT = [2, 112, 222]
const FLOOR_RIGHT = [72, 182, 292]
const STAIR_END = [112, 222, 316]
const STAIR_STEPS = [12, 12, 6]
const SUMMIT_STAIR = 2
const EDGE_MARGIN = 2
const LANE_PAD = 2

// Au-delà de 4 joueurs, des maçons plus petits gardent les couloirs lisibles (B10) ; 8 px au moins (F8).
const RADIUS_BIG = 5
const RADIUS_SMALL = 4
const SMALL_FROM_PLAYERS = 5

// Une grosse pile ralentit : porter beaucoup rend fort au choc mais lent à la course.
const MOVE_SPEED = 60
const CARRY_SLOW = 1.6
const MIN_SPEED = 38
const DEAD_ZONE = 0.2
// Sol glissant : la vitesse rejoint la consigne à ce rythme par seconde (63 % en 0,1 s, C9 tenu).
const SLIDE_GRIP = 10
const FRICTION = 6

// Chocs : la plus grosse pile gagne, la plus petite vole en éclats ; à égalité, les deux rebondissent (C11 : aucun réflexe chronométré).
const KNOCK_LOSER = 150
const KNOCK_EVEN = 110
const KNOCK_WINNER = 40
const KNOCK_MAX = 260
const STUN_SECONDS = 0.35
const STUN_CONTROL = 0.25
const INVULN_SECONDS = 1.5
const HIT_COOL = 0.5
const MAX_CARRY = 12
const WOBBLY_FROM = 8
const WOBBLY_LOSS = 2
const BIG_SHOCK_LOSS = 2
// Le seuil de son propre couloir est à soi (E7) : 12 px devant l'entrée, plus qu'un maçon, personne n'y barre le passage.
const DOOR_DEPTH = 12
// Sonné, le maçon tourne sur lui-même (T4) : il change de sens toutes les 4 images.
const SPIN_FRAMES = 4
// Au bord du vide sans brique, la télé le dit aussi : on regarde l'écran, pas son téléphone (C6, C8).
const EMPTY_TEXT = 'PILE VIDE'
const RUMBLE_EMPTY_MS = 80

// Briques : quatre par joueur sur son étage ; une brique reprise revient ailleurs et clignote 0,5 s avant d'être prenable (E11).
const BRICKS_PER_FLOOR = 4
const BRICK_W = 7
const BRICK_H = 5
const BRICK_MARGIN = 7
const PICK_REACH = 4
const MAGNET_FACTOR = 2
const RESPAWN_SECONDS = 3
const READY_SECONDS = 0.5
// Briques tombées d'une pile : elles volent 0,4 s, puis sont à qui les prend, puis s'effacent (I3).
const DROP_FLY_SECONDS = 0.4
const DROP_SPEED = 75
const DROP_LIFE = 9
const DROP_WARN = 2
const DROP_MAX = 60
const DROP_FRICTION = 5
// La brique d'or vaut trois briques et ne tombe que sur l'étage le plus bas encore occupé (rattrapage, E6).
const GOLD_EVERY = 9
const GOLD_LIFE = 8
const GOLD_VALUE = 3
const GOLD_W = 9
const GOLD_H = 6

const POINTS_STEP = 1
const POINTS_FLOOR = 5
const POINTS_SUMMIT = 10
const X2_FROM = 2 / 3
// Le vainqueur savoure son arrivée avant l'écran de fin : une fois montrée, l'annonce du sommet reste 1,6 s.
const FINISH_SECONDS = 1.6
// Filet de sécurité : 3,1 s au plus d'attente de l'écart G8, puis les 1,6 s de l'annonce.
const FINISH_WAIT_MAX = 5
// G8 : deux annonces sont espacées de 3 s au moins (180 pas) ; quelques pas de marge.
const ANNOUNCE_GAP_FRAMES = 186
const LAST_SECONDS = 10
const EDGE_BLINK_RATE = 4

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const NOTE_MAX = 12

// Titres de fin (E15) : recalculés toutes les demi-secondes, le dernier appel compte.
const AWARD_EVERY_FRAMES = 30
const AWARD_MIN_KNOCKED = 3
const AWARD_MIN_LOST = 3
const AWARD_MIN_CARRY = 6
const AWARD_MIN_NEUTRAL = 2
const AWARD_MIN_STREAK = 4
const AWARD_MIN_CLEAN = 4

// Dessin : pile de briques sur le dos (2 px par brique), pseudo sous le maçon puis au-dessus de sa pile.
const PILE_W = 6
const PILE_STEP = 2
const WOBBLE_FRAMES = 8
const TAG_DROP = 7
const TAG_RISE = 5
const TAG_LINE = 8
const TAG_TRIES = 6
// g.tag n'écrit que les 8 premières lettres du pseudo (PROTOCOL.md, bandeau et pseudos).
const TAG_CHARS = 8
const GLYPH_WIDTH = 6
const BLINK_SECONDS = 0.1
const LANE_ALPHA = 0.5
const GRID_ALPHA = 0.25
const GRID_GAP = 12
const TEXT_ALPHA = 0.7
const NAME_X = 147
const NAME_DROP = 8
const SHADOW_ALPHA = 0.4

// Retours : vibrations (ms), gerbes, secousses (force F13 : moins de 6, aucun choc n'est rare ici).
const RUMBLE_HIT_MS = 120
const RUMBLE_LOSE_MS = 250
const RUMBLE_FLOOR_MS = 150
const BURST_PICK = 4
const BURST_STEP = 3
const BURST_SHOCK = 10
const BURST_FLOOR = 14
const BURST_SUMMIT = 24
const BIG_PILE_BOOM = 5
const SHAKE_SHOCK = 2.5
const SHAKE_SHOCK_SECONDS = 0.12
const SHAKE_BIG = 4
const SHAKE_BIG_SECONDS = 0.2
const POPUP_RISE = 8

// Couleur du 8e joueur (SPEC §7) : le bord du sommet ne passe au rouge que si personne ne la porte (B5).
const RED_PLAYER_HEX = '#ff1744'

// Robots : ils bâtissent dès qu'ils portent de quoi avancer, fuient les grosses piles et chassent les petites.
const BOT_BUILD_AT = 5
const BOT_FLEE_RANGE = 20
const BOT_CHASE_RANGE = 25
const BOT_CHASE_CARRY = 4
const BOT_LANE_TOL = 2
const BOT_WOBBLE = 0.35
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Variante tirée à chaque manche (T10), annoncée au départ.
const VARIANTS = ['classique', 'glissant', 'aimant', 'gros chocs']
const VARIANT_TEXT = { classique: 'CLASSIQUE', glissant: 'SOL GLISSANT', aimant: 'AIMANT', 'gros chocs': 'GROS CHOCS' }

const MASON_BIG = [
  '...wwww...',
  '..wwwwww..',
  '.wwwwwwww.',
  '..######..',
  '..#k##k#..',
  '..######..',
  '.########.',
  '##.####.##',
  '...#..#...',
  '..##..##..',
]

const MASON_SMALL = [
  '..wwww..',
  '.wwwwww.',
  '.######.',
  '.#k##k#.',
  '.######.',
  '########',
  '..#..#..',
  '.##..##.',
]

function manRadius(a) {
  return a.players.length >= SMALL_FROM_PLAYERS ? RADIUS_SMALL : RADIUS_BIG
}

function laneHeight(a) {
  return (a.H - a.top) / Math.max(1, a.players.length)
}

function laneTop(s, a, stair, id) {
  return a.top + s.lanes[stair][id] * laneHeight(a)
}

function laneCenter(s, a, stair, id) {
  return laneTop(s, a, stair, id) + laneHeight(a) / 2
}

function stepWidth(stair) {
  return (STAIR_END[stair] - FLOOR_RIGHT[stair]) / STAIR_STEPS[stair]
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

// Trois grands moments au plus attendent leur tour : une annonce trop proche de la précédente patiente (G8).
const ANNOUNCE_QUEUE = 3

// Ordre des couloirs d'un escalier, rebattu pour chacun : personne n'a toujours le couloir du bord (B3).
function laneOrder(a) {
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const lane = a.players.map(function () {
    return 0
  })
  order.forEach(function (id, k) {
    lane[id] = k
  })
  return lane
}

function randomSpot(a, floor) {
  return {
    x: FLOOR_LEFT[floor] + BRICK_MARGIN + a.rand() * (FLOOR_RIGHT[floor] - FLOOR_LEFT[floor] - 2 * BRICK_MARGIN),
    y: a.top + BRICK_MARGIN + a.rand() * (a.H - a.top - 2 * BRICK_MARGIN),
  }
}

function makeBrick(a, owner, floor) {
  const spot = randomSpot(a, floor)
  return { x: spot.x, y: spot.y, owner: owner, floor: floor, hideT: 0, readyT: READY_SECONDS }
}

function makeMan(a, slot) {
  return {
    x: FLOOR_LEFT[0] + RADIUS_BIG + 4,
    y: a.top + ((slot + 0.5) * (a.H - a.top)) / Math.max(1, a.players.length),
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    floor: 0,
    carry: 0,
    stunT: 0,
    // Protégé au coup d'envoi comme après un choc perdu : personne ne perd sa pile avant d'avoir trouvé son maçon.
    invuln: INVULN_SECONDS,
    hitCool: 0,
    steps: [0, 0, 0],
    chain: 0,
    streak: 0,
    bestStreak: 0,
    knocked: 0,
    lost: 0,
    maxCarry: 0,
    neutral: 0,
    built: 0,
    faceX: 1,
    stuck: false,
  }
}

function initState(a) {
  // Les places de départ sont tirées au sort (B3) ; slotOf[id] est la rangée du maçon id.
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const slotOf = a.players.map(function () {
    return 0
  })
  order.forEach(function (id, k) {
    slotOf[id] = k
  })
  // Sans bousculade, « gros chocs » ne changerait rien : on ne l'annonce pas pour une manche où rien ne se percute (T10).
  const pool = a.opt.chocs ? VARIANTS : VARIANTS.filter(function (v) {
    return v !== 'gros chocs'
  })
  const wanted = a.opt.variante
  const variant = pool.indexOf(wanted) >= 0 ? wanted : a.pick(pool)
  const bricks = []
  a.players.forEach(function (p) {
    for (let k = 0; k < BRICKS_PER_FLOOR; k++) bricks.push(makeBrick(a, p.id, 0))
  })
  return {
    variant: variant,
    lanes: [laneOrder(a), laneOrder(a), laneOrder(a)],
    men: a.players.map(function (p) {
      return makeMan(a, slotOf[p.id])
    }),
    bricks: bricks,
    drops: [],
    gold: null,
    goldT: GOLD_EVERY,
    x2: false,
    lastFloorTold: false,
    winner: -1,
    finishT: 0,
    finishWait: 0,
    pending: [],
    lastAnnounceF: -ANNOUNCE_GAP_FRAMES,
    told: false,
    lastTick: -1,
    sfxFrames: [],
  }
}

function announce(s, text, color) {
  if (s.pending.length < ANNOUNCE_QUEUE) s.pending.push({ text: text, color: color })
}

function flushAnnounce(s, a) {
  if (s.pending.length === 0 || a.frame - s.lastAnnounceF < ANNOUNCE_GAP_FRAMES) return
  const next = s.pending.shift()
  s.lastAnnounceF = a.frame
  a.announce(next.text, next.color)
}

// step : demi-tons au-dessus du son de base (H6), borné à 12 ; une série qui dure reste sur la note la plus haute.
function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.floor(step), 0, NOTE_MAX))
}

// L'étage le plus bas où se trouve encore un joueur présent : la brique d'or y tombe pour les retardataires.
function lowestFloor(s, a) {
  let low = SUMMIT_STAIR
  a.players.forEach(function (p) {
    if (a.connected(p)) low = Math.min(low, s.men[p.id].floor)
  })
  return low
}

function tickBricks(s, a) {
  s.bricks.forEach(function (b) {
    if (b.hideT > 0) {
      b.hideT = Math.max(0, b.hideT - a.dt)
      if (b.hideT > 0) return
      // Elle revient ailleurs, et clignote avant d'être prenable : on la voit venir (E11, F11).
      const spot = randomSpot(a, b.floor)
      b.x = spot.x
      b.y = spot.y
      b.readyT = READY_SECONDS
    } else {
      b.readyT = Math.max(0, b.readyT - a.dt)
    }
  })
}

function tickDrops(s, a) {
  const keep = Math.max(0, 1 - DROP_FRICTION * a.dt)
  s.drops.forEach(function (d) {
    d.flyT = Math.max(0, d.flyT - a.dt)
    d.life -= a.dt
    d.x = a.clamp(d.x + d.vx * a.dt, FLOOR_LEFT[d.floor] + BRICK_MARGIN, FLOOR_RIGHT[d.floor] - BRICK_MARGIN)
    d.y = a.clamp(d.y + d.vy * a.dt, a.top + BRICK_MARGIN, a.H - BRICK_MARGIN)
    d.vx *= keep
    d.vy *= keep
  })
  s.drops = s.drops.filter(function (d) {
    return d.life > 0
  })
}

function tickGold(s, a) {
  if (s.gold !== null) {
    s.gold.readyT = Math.max(0, s.gold.readyT - a.dt)
    s.gold.life -= a.dt
    if (s.gold.life <= 0) s.gold = null
    return
  }
  s.goldT -= a.dt
  if (s.goldT > 0) return
  s.goldT = GOLD_EVERY
  const floor = lowestFloor(s, a)
  const spot = randomSpot(a, floor)
  s.gold = { x: spot.x, y: spot.y, floor: floor, readyT: READY_SECONDS, life: GOLD_LIFE }
}

// La pile perdue vole en éclats : des briques blanches, à qui les ramasse (T4, T5).
function scatter(s, a, m, count) {
  for (let k = 0; k < count; k++) {
    const angle = a.rand() * Math.PI * 2
    const speed = DROP_SPEED * (0.6 + 0.4 * a.rand())
    s.drops.push({ x: m.x, y: m.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, flyT: DROP_FLY_SECONDS, life: DROP_LIFE, floor: m.floor })
  }
  if (s.drops.length > DROP_MAX) s.drops.splice(0, s.drops.length - DROP_MAX)
}

function pickReach(s, a) {
  return (manRadius(a) + PICK_REACH) * (s.variant === 'aimant' ? MAGNET_FACTOR : 1)
}

// Chaque prise fait monter la note d'un demi-ton (T7) ; le choc perdu la ramène à 0.
function gain(s, a, m, n, at, color, neutral) {
  const got = Math.min(MAX_CARRY - m.carry, n)
  if (got <= 0) return false
  m.carry += got
  m.stuck = false
  m.maxCarry = Math.max(m.maxCarry, m.carry)
  if (neutral) m.neutral += got
  m.chain++
  playSfx(s, a, 'blip', m.chain)
  a.burst(at.x, at.y, color, BURST_PICK)
  return true
}

function pickUp(s, a, m, p) {
  const r = pickReach(s, a)
  s.bricks.forEach(function (b) {
    if (b.owner !== p.id || b.floor !== m.floor || b.hideT > 0 || b.readyT > 0) return
    if (a.dist(m.x, m.y, b.x, b.y) <= r && gain(s, a, m, 1, b, p.color, false)) b.hideT = RESPAWN_SECONDS
  })
  s.drops.forEach(function (d) {
    if (d.life <= 0 || d.flyT > 0 || d.floor !== m.floor) return
    if (a.dist(m.x, m.y, d.x, d.y) <= r && gain(s, a, m, 1, d, 'white', true)) d.life = 0
  })
  const gold = s.gold
  if (gold === null || gold.readyT > 0 || gold.floor !== m.floor || a.dist(m.x, m.y, gold.x, gold.y) > r) return
  if (gain(s, a, m, GOLD_VALUE, gold, 'yellow', true)) {
    a.popup(gold.x, gold.y - POPUP_RISE, '+' + GOLD_VALUE, 'yellow')
    s.gold = null
  }
}

// À l'entrée de son couloir, le maçon glisse vers son milieu au lieu d'y sauter (F11).
const FUNNEL_SPEED = 40

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale }
}

function tickTimers(m, a) {
  m.stunT = Math.max(0, m.stunT - a.dt)
  m.invuln = Math.max(0, m.invuln - a.dt)
  m.hitCool = Math.max(0, m.hitCool - a.dt)
}

function speedOf(m) {
  return Math.max(MIN_SPEED, MOVE_SPEED - CARRY_SLOW * m.carry)
}

// Marche directe ; sur sol glissant, la vitesse rejoint la consigne en un dixième de seconde environ.
function walk(s, a, m, p) {
  const stick = a.connected(p) ? readStick(a, p) : { x: 0, y: 0 }
  const control = m.stunT > 0 ? STUN_CONTROL : 1
  const tx = stick.x * speedOf(m) * control
  const ty = stick.y * speedOf(m) * control
  if (s.variant === 'glissant') {
    const k = Math.min(1, SLIDE_GRIP * a.dt)
    m.vx += (tx - m.vx) * k
    m.vy += (ty - m.vy) * k
  } else {
    m.vx = tx
    m.vy = ty
  }
  if (stick.x !== 0) m.faceX = stick.x < 0 ? -1 : 1
  const keep = Math.max(0, 1 - FRICTION * a.dt)
  m.kx *= keep
  m.ky *= keep
}

function laneRange(s, a, stair, id) {
  const upper = laneTop(s, a, stair, id)
  const lo = upper + LANE_PAD + manRadius(a)
  const hi = upper + laneHeight(a) - LANE_PAD - manRadius(a)
  return lo <= hi ? { lo: lo, hi: hi } : { lo: upper + laneHeight(a) / 2, hi: upper + laneHeight(a) / 2 }
}

function stairLimit(m, stair) {
  return FLOOR_RIGHT[stair] + m.steps[stair] * stepWidth(stair)
}

// Une brique, une marche (deux sur les ponts en PONTS X2) : la note monte à chaque marche posée d'affilée.
function buildStep(s, a, m, p) {
  const f = m.floor
  const add = Math.min(s.x2 && f !== SUMMIT_STAIR ? 2 : 1, STAIR_STEPS[f] - m.steps[f])
  m.carry--
  m.steps[f] += add
  m.built += add
  m.streak += add
  m.bestStreak = Math.max(m.bestStreak, m.streak)
  m.chain++
  a.addScore(p.id, add * POINTS_STEP)
  const sx = FLOOR_RIGHT[f] + (m.steps[f] - 0.5) * stepWidth(f)
  a.popup(sx, m.y - POPUP_RISE, '+' + add * POINTS_STEP, p.color)
  playSfx(s, a, 'coin', m.chain)
  a.burst(sx, m.y, p.color, BURST_STEP)
}

function arrive(s, a, m, p) {
  m.floor++
  m.streak = 0
  a.addScore(p.id, POINTS_FLOOR)
  a.popup(m.x, m.y - POPUP_RISE, '+' + POINTS_FLOOR, p.color)
  playSfx(s, a, 'power')
  a.burst(m.x, m.y, p.color, BURST_FLOOR)
  a.rumble(p, RUMBLE_FLOOR_MS)
  // Ses briques le suivent à l'étage : celles d'en bas ne serviraient plus à personne.
  s.bricks.forEach(function (b) {
    if (b.owner !== p.id) return
    const spot = randomSpot(a, m.floor)
    b.floor = m.floor
    b.x = spot.x
    b.y = spot.y
    b.hideT = 0
    b.readyT = READY_SECONDS
  })
  a.tell(p, m.floor === SUMMIT_STAIR ? 'DERNIER ÉTAGE !' : 'ÉTAGE ' + (m.floor + 1) + ' !')
  if (m.floor === SUMMIT_STAIR && !s.lastFloorTold) {
    s.lastFloorTold = true
    announce(s, 'DERNIER ÉTAGE', 'cyan')
  }
}

function reachSummit(s, a, m, p) {
  s.winner = p.id
  s.finishT = FINISH_SECONDS
  a.addScore(p.id, POINTS_SUMMIT)
  a.popup(STAIR_END[SUMMIT_STAIR] - GLYPH_WIDTH * 2, m.y - POPUP_RISE, '+' + POINTS_SUMMIT, p.color)
  playSfx(s, a, 'power')
  a.burst(m.x, m.y, p.color, BURST_SUMMIT)
  a.shake(SHAKE_BIG, SHAKE_BIG_SECONDS)
  a.tell(p, 'AU SOMMET !')
  // Le sommet passe devant tout grand moment encore en attente : c'est la dernière image de la manche.
  s.pending = []
  announce(s, 'AU SOMMET !', 'yellow')
}

// Une fois par arrêt au bord du vide : le pas suivant sans pousser, ou la prochaine brique, réarme l'avertissement.
function sayEmpty(a, m, p) {
  m.stuck = true
  const half = (EMPTY_TEXT.length * GLYPH_WIDTH) / 2 + EDGE_MARGIN
  a.popup(a.clamp(m.x, half, a.W - half), Math.max(a.top + POPUP_RISE, m.y - POPUP_RISE), EMPTY_TEXT, 'orange')
  a.rumble(p, RUMBLE_EMPTY_MS)
}

// Avancer dans son couloir pose une marche par brique ; sans brique, le vide arrête le maçon.
function advanceStair(s, a, m, p, x) {
  const f = m.floor
  const r = manRadius(a)
  if (x > stairLimit(m, f) && m.steps[f] < STAIR_STEPS[f]) {
    if (m.carry > 0) {
      buildStep(s, a, m, p)
    } else {
      m.streak = 0
      a.tell(p, 'PLUS DE BRIQUES !')
      if (!m.stuck) sayEmpty(a, m, p)
    }
  }
  if (m.steps[f] < STAIR_STEPS[f]) return Math.min(x, stairLimit(m, f))
  if (f === SUMMIT_STAIR) {
    if (x >= STAIR_END[f] - r && s.winner < 0) reachSummit(s, a, m, p)
    return Math.min(x, STAIR_END[f] - r)
  }
  if (x >= STAIR_END[f] + r) arrive(s, a, m, p)
  return x
}

function onStair(a, m) {
  return m.x + manRadius(a) > FLOOR_RIGHT[m.floor]
}

// Hors de son couloir, le bord de la terrasse est un mur (E12) : personne n'entre dans l'escalier d'un autre (E7).
function moveMan(s, a, m, p) {
  const r = manRadius(a)
  const f = m.floor
  let x = m.x + (m.vx + m.kx) * a.dt
  let y = a.clamp(m.y + (m.vy + m.ky) * a.dt, a.top + EDGE_MARGIN + r, a.H - EDGE_MARGIN - r)
  if (x + r > FLOOR_RIGHT[f]) {
    const range = laneRange(s, a, f, p.id)
    const upper = laneTop(s, a, f, p.id)
    if (onStair(a, m)) {
      y = a.clamp(y, range.lo, range.hi)
      x = advanceStair(s, a, m, p, x)
    } else if (y >= upper && y <= upper + laneHeight(a)) {
      const target = a.clamp(y, range.lo, range.hi)
      const fits = Math.abs(target - y) < 0.5
      y += a.clamp(target - y, -FUNNEL_SPEED * a.dt, FUNNEL_SPEED * a.dt)
      x = fits ? advanceStair(s, a, m, p, x) : FLOOR_RIGHT[f] - r
    } else {
      x = FLOOR_RIGHT[f] - r
    }
  }
  m.x = Math.max(FLOOR_LEFT[m.floor] + r, x)
  m.y = y
  // Revenu sur la terrasse, il réarme l'avertissement : un stick qui tremble au bord du vide ne le répète pas.
  if (!onStair(a, m)) m.stuck = false
}

function push(a, m, nx, ny, force) {
  m.kx = a.clamp(m.kx + nx * force, -KNOCK_MAX, KNOCK_MAX)
  m.ky = a.clamp(m.ky + ny * force, -KNOCK_MAX, KNOCK_MAX)
}

// Seuls les maçons présents, sur la terrasse et hors de leur couloir, se percutent (B7, E7).
function canClash(s, a, i) {
  const m = s.men[i]
  return a.connected(i) && !onStair(a, m)
}

// Devant l'entrée de son propre couloir, un maçon passe à travers les autres : une grosse pile postée là
// ne peut ni barrer un escalier qui n'est pas le sien, ni y vider la pile de son propriétaire à chaque essai (E7).
function atDoor(s, a, m, id) {
  if (m.x + manRadius(a) <= FLOOR_RIGHT[m.floor] - DOOR_DEPTH) return false
  const upper = laneTop(s, a, m.floor, id)
  return m.y >= upper && m.y <= upper + laneHeight(a)
}

// Contacts de l'image, du plus serré au plus lâche : l'issue ne dépend pas de l'ordre des joueurs.
function contacts(s, a) {
  const n = a.players.length
  const reach = manRadius(a) * 2
  const list = []
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const mi = s.men[i]
      const mj = s.men[j]
      if (mi.floor !== mj.floor || onStair(a, mi) || onStair(a, mj)) continue
      if (atDoor(s, a, mi, i) || atDoor(s, a, mj, j)) continue
      const d = a.dist(mi.x, mi.y, mj.x, mj.y)
      if (d < reach) list.push({ i: i, j: j, d: d })
    }
  }
  return list.sort(function (c, e) {
    return c.d - e.d || c.i - e.i || c.j - e.j
  })
}

function bounce(s, a, mi, mj, nx, ny) {
  push(a, mi, -nx, -ny, KNOCK_EVEN)
  push(a, mj, nx, ny, KNOCK_EVEN)
  mi.hitCool = HIT_COOL
  mj.hitCool = HIT_COOL
  playSfx(s, a, 'bounce')
  a.burst((mi.x + mj.x) / 2, (mi.y + mj.y) / 2, 'white', BURST_PICK)
}

// Perdre des briques : elles tombent en blanc, la série repart de zéro (H6).
function loseBricks(s, a, m, count) {
  const n = Math.min(m.carry, count)
  if (n <= 0) return 0
  m.carry -= n
  m.lost += n
  m.chain = 0
  m.streak = 0
  scatter(s, a, m, n)
  return n
}

// Une pile branlante (8 et plus) laisse deux briques à tout choc, gagné ou non, même contre des mains vides :
// le petit peut entamer le géant (T5), et c'est lui qui est compté pour BULLDOZER.
function wobbleLoss(s, a, m, other) {
  if (m.carry < WOBBLY_FROM || m.invuln > 0) return 0
  const n = loseBricks(s, a, m, WOBBLY_LOSS)
  other.knocked += n
  a.popup(m.x, m.y - POPUP_RISE, '-' + n, 'white')
  return n
}

// La plus grosse pile gagne : la plus petite vole en éclats ; une pile branlante y laisse deux briques.
function clash(s, a, c) {
  const mi = s.men[c.i]
  const mj = s.men[c.j]
  const nx = c.d > 0.001 ? (mj.x - mi.x) / c.d : 1
  const ny = c.d > 0.001 ? (mj.y - mi.y) / c.d : 0
  const iWins = mi.carry > mj.carry
  const w = iWins ? c.i : c.j
  const l = iWins ? c.j : c.i
  const mw = s.men[w]
  const ml = s.men[l]
  if (mi.carry === mj.carry || ml.carry === 0 || ml.invuln > 0) {
    // Gros chocs : deux piles égales y laissent chacune deux briques.
    if (s.variant === 'gros chocs' && mi.carry === mj.carry && mi.invuln <= 0 && mj.invuln <= 0) {
      loseBricks(s, a, mi, BIG_SHOCK_LOSS)
      loseBricks(s, a, mj, BIG_SHOCK_LOSS)
    }
    const shaken = wobbleLoss(s, a, mi, mj) + wobbleLoss(s, a, mj, mi)
    if (shaken > 0) playSfx(s, a, 'hit')
    bounce(s, a, mi, mj, nx, ny)
    return
  }
  const sign = iWins ? 1 : -1
  const dropped = loseBricks(s, a, ml, ml.carry)
  mw.knocked += dropped
  wobbleLoss(s, a, mw, ml)
  if (s.variant === 'gros chocs') loseBricks(s, a, mw, BIG_SHOCK_LOSS)
  push(a, ml, nx * sign, ny * sign, KNOCK_LOSER)
  push(a, mw, -nx * sign, -ny * sign, KNOCK_WINNER)
  ml.stunT = STUN_SECONDS
  ml.invuln = INVULN_SECONDS
  mw.hitCool = HIT_COOL
  ml.hitCool = HIT_COOL
  playSfx(s, a, dropped >= BIG_PILE_BOOM ? 'boom' : 'hit')
  a.shake(SHAKE_SHOCK, SHAKE_SHOCK_SECONDS)
  a.burst(ml.x, ml.y, a.players[w].color, BURST_SHOCK)
  a.rumble(l, RUMBLE_LOSE_MS)
  a.rumble(w, RUMBLE_HIT_MS)
  a.tell(l, 'PILE PERDUE !')
  a.popup(ml.x, ml.y - POPUP_RISE, '-' + dropped, 'white')
}

// Filet de sécurité (E12) : poussé par un autre, un maçon reste sur sa terrasse.
function confine(a, m) {
  const r = manRadius(a)
  m.x = a.clamp(m.x, FLOOR_LEFT[m.floor] + r, FLOOR_RIGHT[m.floor] - r)
  m.y = a.clamp(m.y, a.top + EDGE_MARGIN + r, a.H - EDGE_MARGIN - r)
}

// Deux maçons qui se chevauchent s'écartent chacun de moitié ; pile superposés, sur l'axe horizontal (E13, I5).
function separate(s, a, c) {
  const mi = s.men[c.i]
  const mj = s.men[c.j]
  const reach = manRadius(a) * 2
  const d = a.dist(mi.x, mi.y, mj.x, mj.y)
  if (d >= reach) return
  const nx = d > 0.001 ? (mj.x - mi.x) / d : 1
  const ny = d > 0.001 ? (mj.y - mi.y) / d : 0
  const half = (reach - d) / 2
  mi.x -= nx * half
  mi.y -= ny * half
  mj.x += nx * half
  mj.y += ny * half
  confine(a, mi)
  confine(a, mj)
}

function collideAll(s, a) {
  const list = contacts(s, a)
  if (a.opt.chocs) {
    list.forEach(function (c) {
      if (!canClash(s, a, c.i) || !canClash(s, a, c.j) || s.men[c.i].hitCool > 0 || s.men[c.j].hitCool > 0) return
      clash(s, a, c)
    })
  }
  list.forEach(function (c) {
    separate(s, a, c)
  })
}

// Le titre le plus fort d'abord ; chacun n'en reçoit qu'un, et qui n'a rien d'exceptionnel reçoit ce qu'il a bâti (E15, T9).
const TITLE_RULES = [
  ['knocked', AWARD_MIN_KNOCKED, 'BULLDOZER'],
  ['lost', AWARD_MIN_LOST, 'SAC PERCÉ'],
  ['maxCarry', AWARD_MIN_CARRY, 'TOUR DE PISE'],
  ['neutral', AWARD_MIN_NEUTRAL, 'RÉCUPÉRATEUR'],
  ['bestStreak', AWARD_MIN_STREAK, 'MAÇON EXPRESS'],
]

function bestOf(s, a, titles, value, min) {
  let best = -1
  a.players.forEach(function (p) {
    const v = value(s.men[p.id])
    if (titles[p.id] !== '' || v < min) return
    if (best < 0 || v > value(s.men[best])) best = p.id
  })
  return best
}

function fallbackTitle(m) {
  if (m.floor >= SUMMIT_STAIR) return 'ÉTAGE 3 ATTEINT'
  if (m.floor === 1) return 'ÉTAGE 2 ATTEINT'
  if (m.built > 1) return m.built + ' MARCHES'
  if (m.built === 1) return 'PREMIÈRE MARCHE'
  return 'PROMENEUR'
}

function giveAwards(s, a) {
  const titles = a.players.map(function () {
    return ''
  })
  if (s.winner >= 0) titles[s.winner] = 'ROI DU SOMMET'
  TITLE_RULES.forEach(function (rule) {
    const id = bestOf(s, a, titles, function (m) {
      return m[rule[0]]
    }, rule[1])
    if (id >= 0) titles[id] = rule[2]
  })
  const clean = bestOf(s, a, titles, function (m) {
    return m.lost === 0 ? m.built : 0
  }, AWARD_MIN_CLEAN)
  if (clean >= 0) titles[clean] = 'INTOUCHABLE'
  a.players.forEach(function (p) {
    a.award(p, titles[p.id] !== '' ? titles[p.id] : fallbackTitle(s.men[p.id]))
  })
}

// La légende du stick redit howto.pad (C5) ; la variante du jour est le premier grand moment (T10).
function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'STICK = COURIR')
  })
  announce(s, VARIANT_TEXT[s.variant], 'white')
}

// Dernier tiers, ou dès qu'un maçon atteint le dernier étage : sur les ponts, une brique pose deux marches (D6, T5) ;
// l'escalier du sommet reste à une marche par brique, le peloton revient sur le meneur ; dix dernières secondes : un bip par seconde (D7).
function updateTension(s, a) {
  if (!s.x2 && (roundProgress(a) >= X2_FROM || s.lastFloorTold)) {
    s.x2 = true
    announce(s, 'PONTS X2', 'yellow')
    playSfx(s, a, 'power')
    a.players.forEach(function (p) {
      a.tell(p, 'PONTS X2 !')
    })
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

// Le vainqueur savoure son arrivée : tout se fige, l'annonce passe en entier, puis l'écran de fin du SDK.
// NOTE 2026-11 : le compte à rebours part quand l'annonce du sommet s'affiche, pas quand le sommet est atteint.
// Retardée par l'écart G8, elle sortait sinon de la file le pas même de a.end() et n'était jamais vue.
function updateFinish(s, a) {
  if (s.pending.length === 0) s.finishT = Math.max(0, s.finishT - a.dt)
  s.finishWait += a.dt
  if (s.finishT === 0 || s.finishWait >= FINISH_WAIT_MAX) {
    giveAwards(s, a)
    a.end()
  }
}

function updateRound(s, a) {
  tellControls(s, a)
  flushAnnounce(s, a)
  tickBricks(s, a)
  tickDrops(s, a)
  tickGold(s, a)
  if (s.winner >= 0) {
    updateFinish(s, a)
    return
  }
  updateTension(s, a)
  a.players.forEach(function (p) {
    const m = s.men[p.id]
    tickTimers(m, a)
    walk(s, a, m, p)
    moveMan(s, a, m, p)
    if (a.connected(p)) pickUp(s, a, m, p)
  })
  collideAll(s, a)
  if (s.winner >= 0 || a.frame % AWARD_EVERY_FRAMES === 0) giveAwards(s, a)
}

function redIsTaken(a) {
  return a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
}

// Ligne du sommet blanche ; rouge qui clignote à 2 Hz sur les dernières secondes, bleue si un joueur est déjà rouge (B5, D7).
function summitColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return 'white'
  return redIsTaken(a) ? 'blue' : 'red'
}

// Décor en panel et gray seulement : aucune teinte de joueur (B5, F6).
function drawFloors(s, g, a) {
  const h = a.H - a.top
  for (let f = 0; f < FLOOR_LEFT.length; f++) {
    const w = FLOOR_RIGHT[f] - FLOOR_LEFT[f]
    g.rect(FLOOR_LEFT[f], a.top, w, h, 'panel')
    g.alpha(GRID_ALPHA)
    for (let x = FLOOR_LEFT[f] + GRID_GAP; x < FLOOR_RIGHT[f]; x += GRID_GAP) g.line(x, a.top, x, a.H - 1, 'gray')
    for (let y = a.top + GRID_GAP; y < a.H; y += GRID_GAP) g.line(FLOOR_LEFT[f], y, FLOOR_RIGHT[f] - 1, y, 'gray')
    g.alpha(1)
    g.frame(FLOOR_LEFT[f], a.top, w, h, 'gray')
  }
}

// Chaque couloir appartient à un maçon : contour pâle, entrée et marches posées à sa couleur (B6, E2 : on voit où monter).
function drawStairs(s, g, a) {
  const lh = laneHeight(a)
  for (let b = 0; b < STAIR_STEPS.length; b++) {
    const sw = stepWidth(b)
    const len = STAIR_END[b] - FLOOR_RIGHT[b]
    a.players.forEach(function (p) {
      const upper = Math.round(laneTop(s, a, b, p.id))
      const inner = Math.max(1, Math.round(lh) - 2 * LANE_PAD)
      g.alpha(LANE_ALPHA)
      g.frame(FLOOR_RIGHT[b], upper + 1, len, Math.max(2, Math.round(lh) - 2), p.color)
      g.alpha(1)
      g.rect(FLOOR_RIGHT[b] - 2, upper + LANE_PAD, 2, inner, p.color)
      const built = s.men[p.id].steps[b]
      for (let k = 0; k < built; k++) {
        g.rect(Math.round(FLOOR_RIGHT[b] + k * sw), upper + LANE_PAD, Math.max(1, Math.round(sw) - 1), inner, p.color)
      }
    })
  }
  g.glow(true)
  g.rect(STAIR_END[SUMMIT_STAIR], a.top, 2, a.H - a.top, summitColor(a))
  g.glow(false)
}

function blinkOn(a, t) {
  return Math.floor(t / BLINK_SECONDS) % 2 === 0
}

function drawBrick(g, x, y, w, h, color) {
  const left = Math.round(x - w / 2)
  const upper = Math.round(y - h / 2)
  g.rect(left, upper, w, h, color)
  g.line(left, upper + Math.floor(h / 2), left + w - 1, upper + Math.floor(h / 2), 'black')
}

// Une brique qui arrive clignote (E11), une brique tombée qui va s'effacer aussi.
function drawBricks(s, g, a) {
  s.bricks.forEach(function (b) {
    if (b.hideT > 0) return
    g.alpha(b.readyT > 0 && !blinkOn(a, b.readyT) ? SHADOW_ALPHA : 1)
    drawBrick(g, b.x, b.y, BRICK_W, BRICK_H, a.players[b.owner].color)
  })
  s.drops.forEach(function (d) {
    const lift = d.flyT > 0 ? Math.sin((d.flyT / DROP_FLY_SECONDS) * Math.PI) * BRICK_MARGIN : 0
    g.alpha(d.life < DROP_WARN && !blinkOn(a, d.life) ? SHADOW_ALPHA : 1)
    drawBrick(g, d.x, d.y - lift, BRICK_W, BRICK_H, 'white')
  })
  g.alpha(1)
  const gold = s.gold
  if (gold === null) return
  g.alpha((gold.readyT > 0 && !blinkOn(a, gold.readyT)) || (gold.life < DROP_WARN && !blinkOn(a, gold.life)) ? SHADOW_ALPHA : 1)
  g.glow(true)
  drawBrick(g, gold.x, gold.y, GOLD_W, GOLD_H, 'yellow')
  g.glow(false)
  // Le liseré blanc distingue l'or des briques du joueur jaune (B5 : le bonus garde sa couleur de sens).
  g.frame(Math.round(gold.x - GOLD_W / 2) - 1, Math.round(gold.y - GOLD_H / 2) - 1, GOLD_W + 2, GOLD_H + 2, 'white')
  g.alpha(1)
}

function drawOrder(s, a) {
  return a.players.slice().sort(function (p, q) {
    return s.men[p.id].y - s.men[q.id].y || p.id - q.id
  })
}

// La pile se voit de loin (T6) : une brique sur deux en blanc pour compter, branlante à partir de 8.
function drawPile(s, g, a, p, x, headY) {
  const m = s.men[p.id]
  const wobbly = m.carry >= WOBBLY_FROM
  const sway = Math.floor(a.frame / WOBBLE_FRAMES) % 2 === 0 ? -1 : 1
  for (let k = 0; k < m.carry; k++) {
    const y = headY - (k + 1) * PILE_STEP
    if (y < a.top + 1) break
    const dx = wobbly && k >= WOBBLY_FROM / 2 ? sway : 0
    g.rect(Math.round(x - PILE_W / 2) + dx, Math.round(y), PILE_W, PILE_STEP, k % 2 === 0 ? p.color : 'white')
  }
}

function drawMan(s, g, a, p) {
  const m = s.men[p.id]
  const rows = manRadius(a) === RADIUS_BIG ? MASON_BIG : MASON_SMALL
  const half = rows.length / 2
  const x = Math.round(m.x)
  const y = Math.round(m.y)
  g.alpha(SHADOW_ALPHA)
  g.circle(x, y + half - 1, Math.round(half * 0.8), 'black')
  g.alpha(1)
  // Après un choc perdu, le maçon clignote 1,5 s : il ne peut plus rien perdre (E8).
  if (m.invuln > 0) g.ring(x, y, manRadius(a) + 2, p.color)
  if (m.invuln > 0 && !blinkOn(a, m.invuln)) return
  const shiver = m.stunT > 0 ? (a.frame % 4 < 2 ? -1 : 1) : 0
  // Sonné après un choc perdu, il tourne sur lui-même : la chute fait rire, elle n'humilie pas (T4).
  const flip = m.stunT > 0 ? Math.floor(a.frame / SPIN_FRAMES) % 2 === 0 : m.faceX < 0
  g.alpha(a.connected(p) ? 1 : SHADOW_ALPHA)
  g.sprite(rows, Math.round(m.x - rows[0].length / 2) + shiver, Math.round(m.y - half), { color: p.color, flipX: flip })
  drawPile(s, g, a, p, m.x - m.faceX * 2 + shiver, m.y - half)
  g.alpha(1)
}

function tagWidth(p) {
  return p.name.slice(0, TAG_CHARS).trim().length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Place k du pseudo : sous le maçon, au-dessus de sa pile, puis une ligne plus loin de chaque côté.
function tagY(a, m, k) {
  const r = manRadius(a)
  const lines = Math.floor(k / 2) * TAG_LINE
  return k % 2 === 0 ? m.y + r + TAG_DROP + lines : m.y - r - m.carry * PILE_STEP - TAG_RISE - lines
}

// Chaque pseudo prend la première place libre autour de son maçon, à chaque image (B6).
function drawTags(s, g, a) {
  const placed = []
  drawOrder(s, a).forEach(function (p) {
    const m = s.men[p.id]
    let y = tagY(a, m, 0)
    for (let k = 0; k < TAG_TRIES; k++) {
      if (tagFree(placed, p, m.x, tagY(a, m, k))) {
        y = tagY(a, m, k)
        break
      }
    }
    const half = tagWidth(p) / 2 + EDGE_MARGIN
    placed.push({ p: p, x: a.clamp(m.x, half, a.W - half), y: a.clamp(y, a.top + 5, a.H - 5) })
  })
  placed.forEach(function (t) {
    g.tag(t.p, t.x, t.y)
  })
}

// Le nom du chantier, choisi par l'organisateur, s'écrit tel quel au pied de l'étage du milieu (J3, J4).
function drawTexts(s, g, a) {
  g.alpha(TEXT_ALPHA)
  const name = String(a.opt.chantier)
  if (name.length > 0) g.text(name, NAME_X, a.H - NAME_DROP, 'gray', { align: 'center' })
  if (s.x2) g.text('X2', (FLOOR_LEFT[0] + FLOOR_RIGHT[0]) / 2, a.H - NAME_DROP, 'white', { align: 'center' })
  g.alpha(1)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawFloors(s, g, a)
  // Nom du chantier et marque X2 sous l'action : ils ne cachent ni un maçon ni un pseudo du couloir du bas (T14, L4).
  drawTexts(s, g, a)
  drawStairs(s, g, a)
  drawBricks(s, g, a)
  const order = drawOrder(s, a)
  order.forEach(function (p) {
    drawMan(s, g, a, p)
  })
  drawTags(s, g, a)
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, p) {
  const noise = Math.sin(a.frame * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise)
}

function headTo(m, tx, ty) {
  const dx = tx - m.x
  const dy = ty - m.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < 0.5) return { x: 0, y: 0 }
  return { x: dx / d, y: dy / d }
}

function bricksNeeded(s, m) {
  const left = STAIR_STEPS[m.floor] - m.steps[m.floor]
  return s.x2 && m.floor !== SUMMIT_STAIR ? Math.ceil(left / 2) : left
}

// La brique la plus proche qu'il a le droit de prendre : la sienne, une blanche, ou l'or (compté deux fois plus près).
function nearestPickable(s, a, p, m) {
  let best = null
  let bestD = Infinity
  s.bricks.forEach(function (b) {
    const d = a.dist(m.x, m.y, b.x, b.y)
    if (b.owner === p.id && b.floor === m.floor && b.hideT <= 0 && d < bestD) {
      best = b
      bestD = d
    }
  })
  s.drops.forEach(function (d0) {
    const d = a.dist(m.x, m.y, d0.x, d0.y)
    if (d0.floor === m.floor && d0.life > DROP_WARN && d < bestD) {
      best = d0
      bestD = d
    }
  })
  const gold = s.gold
  if (gold !== null && gold.floor === m.floor && a.dist(m.x, m.y, gold.x, gold.y) / 2 < bestD) best = gold
  return best
}

// Rival le plus proche sur la même terrasse : à fuir s'il porte plus, à percuter s'il porte moins.
function nearestRival(s, a, p, m, bigger, range) {
  let best = null
  let bestD = range
  a.players.forEach(function (q) {
    const o = s.men[q.id]
    if (q.id === p.id || !a.connected(q) || o.floor !== m.floor || onStair(a, o)) return
    const fits = bigger ? o.carry > m.carry : o.carry < m.carry && o.carry > 0 && o.invuln <= 0
    const d = a.dist(m.x, m.y, o.x, o.y)
    if (fits && d < bestD) {
      best = o
      bestD = d
    }
  })
  return best
}

// Le robot ne lit que l'écran commun (N9) : piles, briques, couloirs ; il bâtit dès qu'il porte de quoi avancer.
function botInput(s, p, a) {
  const m = s.men[p.id]
  if (s.winner >= 0) return { x: 0, y: 0 }
  const f = m.floor
  const need = bricksNeeded(s, m)
  if (onStair(a, m)) return { x: need === 0 || m.carry > 0 ? 1 : -1, y: 0 }
  const laneY = laneCenter(s, a, f, p.id)
  if (need === 0 || m.carry >= MAX_CARRY || (m.carry > 0 && m.carry >= Math.min(need, BOT_BUILD_AT))) {
    if (Math.abs(m.y - laneY) > BOT_LANE_TOL) return headTo(m, FLOOR_RIGHT[f] - manRadius(a) - 3, laneY)
    return { x: 1, y: a.clamp((laneY - m.y) / 4, -1, 1) }
  }
  const wobble = (botNoise(a, p) - 0.5) * BOT_WOBBLE
  const danger = m.carry > 0 ? nearestRival(s, a, p, m, true, BOT_FLEE_RANGE) : null
  if (danger !== null) {
    const away = headTo(m, 2 * m.x - danger.x, 2 * m.y - danger.y)
    return { x: away.x - away.y * wobble, y: away.y + away.x * wobble }
  }
  const prey = m.carry >= BOT_CHASE_CARRY ? nearestRival(s, a, p, m, false, BOT_CHASE_RANGE) : null
  if (prey !== null) return headTo(m, prey.x, prey.y)
  const target = nearestPickable(s, a, p, m)
  const aim = target === null ? headTo(m, (FLOOR_LEFT[f] + FLOOR_RIGHT[f]) / 2, (a.top + a.H) / 2) : headTo(m, target.x, target.y)
  return { x: aim.x - aim.y * wobble, y: aim.y + aim.x * wobble }
}

Arcadian.game({
  title: 'Escalier Express',
  tagline: 'Ramasse tes briques et bâtis ton escalier plus vite que les autres',
  players: { min: 2, max: 8 },
  controls: 'stick',
  duration: 120,
  genre: ['course', 'arene'],
  tags: ['briques', 'escalier', 'chantier', 'bousculade'],
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'course',
  // La légende du stick redit le « STICK = COURIR » de tellControls (C5).
  howto: {
    aim: 'Monte le premier au sommet du troisième étage',
    pad: { stick: 'Courir' },
    tips: ['Fonce sur qui porte moins de briques que toi', 'Ton couloir a ta couleur : une brique, une marche'],
  },
  options: {
    chantier: { label: 'Nom du chantier', type: 'text', max: 12, default: 'LA TOUR' },
    chocs: { label: 'Bousculade', type: 'toggle', default: true, labels: { true: 'On se bouscule', false: 'Sans bousculade' } },
    variante: { label: 'Variante', type: 'choice', choices: ['hasard', 'classique', 'glissant', 'aimant', 'gros chocs'], default: 'hasard' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
