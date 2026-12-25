// Rôle : jeu officiel « Toits Branlants ». Des bonshommes mous sur un toit qui tangue, vu de côté : A saute, B lance
// une boule de neige qui pousse. Le dernier debout marque le point, puis le décor change ; le premier au but gagne.
// Contrat : sdk/SPEC.md, règles A à T, temps réel, manette 'ab' (v1.6) ; a.sfx(name, step), a.announce, a.award.
// Pas d'écran privé (§13) : rien n'est secret, le téléphone reste une manette à deux gros boutons.
// Invariants : réglages en constantes nommées ci-dessous ; tout ce qui change vit dans `s` ; draw et bot ne modifient
// jamais `s` ; hasard par a.rand() seulement (le robot hache le numéro du pas) ; un tombé revient en mouette (B11).
// Testé par : npm run validate -- sdk/games/toits-branlants.js, puis npm run shots -- toits-branlants.

// Décors joués à tour de rôle, un par point, dans un ordre tiré au début de la manche (T10). half : demi-largeur du
// toit ; fric : frottement par seconde ; amp et period : tangage ; bob : houle verticale ; swing : balancement de la
// grue ; chimney : cheminée qui arrête les boules ; holes : trous entre les auvents ; bounce : rebond des auvents.
const DECORS = [
  { name: 'LES TOITS', half: 112, fric: 3, amp: 0.1, period: 5, bob: 0, swing: 0, chimney: true, holes: false, bounce: 0, color: 'gray' },
  { name: 'LA PATINOIRE', half: 104, fric: 0.5, amp: 0.06, period: 6, bob: 0, swing: 0, chimney: false, holes: false, bounce: 0, color: 'blue' },
  { name: 'LA PÉNICHE', half: 100, fric: 2.5, amp: 0.15, period: 3.2, bob: 5, swing: 0, chimney: false, holes: false, bounce: 0, color: 'purple' },
  { name: 'LA GRUE', half: 96, fric: 2.5, amp: 0.08, period: 4.2, bob: 0, swing: 22, chimney: false, holes: false, bounce: 0, color: 'white' },
  { name: 'LE MARCHÉ', half: 116, fric: 3, amp: 0.05, period: 5.5, bob: 0, swing: 0, chimney: false, holes: true, bounce: 0.55, color: 'purple' },
]
const ROOF_CX = 160
const ROOF_Y = 128
const ROOF_THICK = 7
const CHIMNEY_W = 10
const CHIMNEY_H = 16
const HOLE_AT = 0.42
const HOLE_HALF = 6
const SWING_PERIOD = 6.5
const BOB_PERIOD = 2.6

// Le toit s'emballe quand un point traîne : passé 12 s, le tangage grandit jusqu'au triple (E4, B11).
const RUSH_FROM = 12
const RUSH_GAIN = 0.25
const RUSH_MAX = 3
// Passé 16 s, les bords du toit s'effritent, signalés en rouge : le point finit avant 22 s, même sans un geste.
const SHRINK_FROM = 16
const SHRINK_RATE = 0.14
const SHRINK_MIN = 0.12

const GRAVITY = 300
const SLIDE = 0.55
const BODY_R = 6
const JUMP_V = 150
const JUMP_LEAN = 70
const LAND_SLACK = 5
const OUT_Y = 200
const BUMP = 40
const BOOTS_FRIC = 4
const BOOTS_SLIDE = 0.2

// Corps-pendule : le bonhomme penche avec le toit et sous les coups ; sauter penché envoie de travers (T4).
const LEAN_K = 9
const LEAN_DAMP = 2.2
const LEAN_TILT = 2.5
const LEAN_HIT = 0.012
const LEAN_MAX = 0.9
const WOBBLE = 0.45
const WOBBLE_PERIOD = 1.3

// Le bras monte et descend tout seul (1,6 s) : on lance au bon moment, l'angle décide de la portée (E10, C11).
const ARM_PERIOD = 1.6
const ARM_MIN = 0.14
const ARM_MAX = 1.43
const ARM_LEN = 9
const THROW_V = 225
const THROW_COOLDOWN = 0.6
const TRIPLE_SPREAD = 0.13
const SHOULDER_DY = 3

const BALL_G = 260
const BALL_R = 3
const BIG_K = 2
const OWNER_SAFE = 0.15
const BALLS_MAX = 40
const PUSH = 48
const PUSH_BIG = 1.5
const CRUST_GAIN = 0.35
const CRUST_MAX = 8
const HIT_LIFT = 40
const FLAKE_K = 0.5
const STRIKE_MEMORY = 3

// Mouettes : les tombés survolent le toit et lâchent des flocons qui poussent moitié moins (T11, B11).
const GULL_Y = 32
const GULL_V = 70
const GULL_MIN_X = 12
const GULL_COOLDOWN = 1
const FLAKE_R = 2

const WIND_ACC = { calme: 12, normal: 30, tempete: 55 }
const GUST_PERIOD = 1.4
const GUST_K = 1.8

const INTRO_SECONDS = 1.5
const AFTER_POINT = 1.6
const X2_FROM = 20
const LAST_SECONDS = 10
const POINTS_NORMAL = 1
const POINTS_X2 = 2
const COMBO_STEP = 2
const SFX_STEP_MAX = 12
const TRIPLE_STREAK = 3
const NOPE_SECONDS = 0.25

// Ville au loin, immobile ; l'enseigne au néon porte le texte de l'organisateur (J3).
const SKYLINE = [[0, 34, 60], [38, 26, 84], [70, 40, 52], [116, 22, 96], [214, 30, 70], [250, 24, 92], [280, 40, 58]]
const WATER_Y = 150

const BODY_LIFT = 4
const TAG_MARGIN = 36

// Titres de fin, par priorité (giveAwards) : 16 caractères au plus (G1).
const TITLES = ['ROI DU TOIT', 'BRAS EN OR', 'MOUETTE ROYALE', 'INDÉCOLLABLE', "SAUT DE L'ANGE", 'CHUTEUR PRO', 'BOULE PERDUE']

const THROW_INHERIT = 0.3
const THROW_RECOIL = 1.2
const BOT_CLOSE_DX = 60
const BOT_FLAT_ARM = 0.4
const BOT_DODGE_LUCK = 0.35
const BOT_EDGE_LUCK = 0.5
const BOT_EDGE_AT = 0.7
const BOT_NEAR_EDGE = 0.5

// Cadeaux tombés du ciel, ombre au sol pendant toute la chute (E11), du côté du dernier au score sans tomber sur lui (E9).
const GIFT_EVERY = 7
const GIFT_FALL_V = 40
const GIFT_SIZE = 7
const GIFT_LIFE = 6
const GIFT_AWAY = 22
const BOOTS_SECONDS = 6
const GIFT_KINDS = ['boots', 'triple']

// Garde-fous : la plateforme refuse plus de 8 sons par seconde (H2) et deux annonces à moins de 3 s (G8).
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const ANNOUNCE_GAP_FRAMES = 190
const ANNOUNCE_QUEUE = 3

// Titres de fin (E15) : chacun le sien, par priorité ; celui qui n'a rien fait de notable est le bonhomme mou.
const AWARD_EVERY_FRAMES = 60
const TITLE_SOFT = 'BONHOMME MOU'

// Départs symétriques en fraction de la demi-largeur du toit, tirés au sort entre joueurs (B3).
const SLOTS = [[0], [-0.6, 0.6], [-0.66, 0, 0.66], [-0.75, -0.25, 0.25, 0.75]]

const TAG_DY = 17
const GULL_TAG_DY = 11
const BLINK_PER_SECOND = 4
const FLAKE_DOTS = 14
const SIGN_Y = 52
const NOPE_R = 9

// NOTE 2026-11 : revue des aperçus. Le corps penche à vue, car c'est lui qui envoie le saut de travers : sans cela, la
// dérive semblait tirée au sort (E10). La neige collée laisse toujours voir la couleur du joueur (B4). Chaque mouette
// vole à sa hauteur, par ordre de chute : deux mouettes au-dessus du même survivant se couvraient, pseudos compris (B6).
const LEAN_DRAW = 7
const LEAN_DRAW_HAT = 10
const CRUST_DRAW_MAX = 5
const GULL_LANE_DY = 18
const GULL_LANES = 3
const POPUP_DY = 14

const BOT_RANGE_TOL = 10
const BOT_DODGE_DX = 40
const BOT_MISS_RATE = 0.2
const BOT_GULL_DX = 8
const HASH_MUL = 12.9898
const HASH_ID = 78.233
const HASH_SCALE = 43758.5453
const BOT_SLOT_FRAMES = 20

const GULL_SPRITE = ['#.....#', '##...##', '.##.##.', '..###..']
// Le cadeau est bon à prendre : boîte verte, ruban jaune (F7).
const GIFT_SPRITE = ['.yyy.', 'ggygg', 'ggygg', 'ggygg']

// Toit du point en cours : centre, pente et houle se lisent dans s, à l'instant du pas (draw lit la même chose).
function decorOf(s) {
  return DECORS[s.decor]
}

function rushOf(s) {
  return Math.min(RUSH_MAX, 1 + Math.max(0, s.pointT - RUSH_FROM) * RUSH_GAIN)
}

function shrinkOf(s) {
  return Math.max(SHRINK_MIN, 1 - Math.max(0, s.pointT - SHRINK_FROM) * SHRINK_RATE)
}

function roofGeom(s) {
  const d = decorOf(s)
  const k = Math.PI * 2
  const tilt = d.amp * rushOf(s) * Math.sin(k * s.pointT / d.period + s.tiltPhase)
  const cx = ROOF_CX + d.swing * Math.sin(k * s.pointT / SWING_PERIOD + s.tiltPhase)
  const cy = ROOF_Y + d.bob * Math.sin(k * s.pointT / BOB_PERIOD)
  return { tilt: tilt, cx: cx, cy: cy, half: d.half * shrinkOf(s), slope: Math.tan(tilt) }
}

function roofY(geo, x) {
  return geo.cy + (x - geo.cx) * geo.slope
}

// Le marché a deux trous entre ses auvents : y passer, c'est tomber.
function inHole(s, geo, x) {
  if (!decorOf(s).holes) return false
  const dx = Math.abs(x - geo.cx)
  return Math.abs(dx - geo.half * HOLE_AT) < HOLE_HALF
}

function onRoof(s, geo, x) {
  return Math.abs(x - geo.cx) <= geo.half && !inHole(s, geo, x)
}

function chimneyRect(s, geo) {
  if (!decorOf(s).chimney) return null
  const lid = roofY(geo, geo.cx) - CHIMNEY_H
  return { x: geo.cx - CHIMNEY_W / 2, y: lid, w: CHIMNEY_W, h: CHIMNEY_H }
}

// Angle du bras (radians au-dessus de l'horizontale) : il balaie seul, chacun avec son propre décalage.
function armAngle(b, a) {
  const k = 0.5 + 0.5 * Math.sin(Math.PI * 2 * a.t / ARM_PERIOD + b.armPhase)
  return ARM_MIN + (ARM_MAX - ARM_MIN) * k
}

// Haut du corps tel qu'on le voit : il penche avec b.lean, et la boule part de la main dessinée, pas d'un point caché.
function bodyTop(b) {
  return { x: b.x + Math.sin(b.lean) * LEAN_DRAW, y: b.y - BODY_LIFT - (1 - Math.cos(b.lean)) * LEAN_DRAW }
}

function handOf(b, a) {
  const chest = bodyTop(b)
  const th = armAngle(b, a)
  return { x: chest.x + b.face * Math.cos(th) * ARM_LEN, y: chest.y - SHOULDER_DY - Math.sin(th) * ARM_LEN, th: th }
}

function gullY(b) {
  return GULL_Y + b.lane * GULL_LANE_DY
}

function standing(s, a) {
  return a.players.filter(function (p) {
    const b = s.bodies[p.id]
    return !b.down
  })
}

function makeBody(a) {
  return {
    x: ROOF_CX, y: ROOF_Y - BODY_R, vx: 0, vy: 0, lean: 0, leanV: 0, ground: true, down: false, gx: ROOF_CX, gdir: 1,
    face: 1, armPhase: a.rand() * Math.PI * 2, crust: 0, big: false, boots: 0, triple: false, cooldown: 0, combo: 0,
    lastHitBy: -1, lastHitT: -99, nope: 0, lane: 0,
  }
}

function initState(a) {
  const s = {
    phase: 'intro', phaseEnd: INTRO_SECONDS, pointNo: 0, deck: a.shuffle([0, 1, 2, 3, 4]), deckPos: 0, decor: 0,
    pointT: 0, tiltPhase: 0, wind: 0, x2: false, last: false, over: false, told: false,
    bodies: a.players.map(function () { return makeBody(a) }),
    stats: a.players.map(function () { return { hits: 0, gullHits: 0, falls: 0, soloFalls: 0, misses: 0 } }),
    balls: [], gift: null, giftT: GIFT_EVERY, ann: [], annNext: 0, sfxFrames: [], awardAt: 0, roofCx: ROOF_CX,
    titles: a.players.map(function () { return '' }),
  }
  startPoint(s, a)
  return s
}

// Nouveau point : décor suivant du paquet, places tirées au sort, vent du moment, toit figé 1,5 s (E11).
function startPoint(s, a) {
  if (s.deckPos >= s.deck.length) {
    const prev = s.decor
    s.deck = a.shuffle([0, 1, 2, 3, 4])
    if (s.deck[0] === prev) s.deck.push(s.deck.shift())
    s.deckPos = 0
  }
  s.decor = s.deck[s.deckPos]
  s.deckPos += 1
  s.pointNo += 1
  s.pointT = 0
  s.tiltPhase = a.rand() * Math.PI * 2
  s.wind = (a.rand() * 2 - 1) * (WIND_ACC[a.opt.wind] || WIND_ACC.normal)
  s.phase = 'intro'
  s.phaseEnd = a.t + INTRO_SECONDS
  s.balls = []
  s.gift = null
  s.giftT = GIFT_EVERY
  const geo = roofGeom(s)
  s.roofCx = geo.cx
  const slots = SLOTS[a.players.length - 1] || SLOTS[SLOTS.length - 1]
  const order = a.shuffle(a.players.map(function (p) { return p.id }))
  order.forEach(function (pid, k) {
    const b = s.bodies[pid]
    b.x = geo.cx + slots[k % slots.length] * geo.half
    b.y = roofY(geo, b.x) - BODY_R
    b.vx = 0
    b.vy = 0
    b.lean = 0
    b.leanV = 0
    b.ground = true
    b.down = false
    b.crust = 0
    b.boots = 0
    b.triple = false
    b.cooldown = 0
    b.combo = 0
    b.lastHitBy = -1
    b.lastHitT = -99
  })
  const matchPoint = a.players.some(function (p) { return a.score(p) >= targetPoints(a) - 1 })
  queueAnnounce(s, matchPoint ? 'BALLE DE MATCH' : decorOf(s).name, matchPoint ? 'red' : 'white')
}

function targetPoints(a) {
  return a.clamp(Math.round(a.opt.points) || 5, 3, 7)
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) { return a.frame - f < SFX_WINDOW_FRAMES })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.max(0, Math.min(SFX_STEP_MAX, Math.round(step))))
}

// Les annonces attendent leur tour : 3 s au moins entre deux (G8), les plus anciennes cèdent la place.
function queueAnnounce(s, text, color) {
  s.ann.push({ text: text, color: color })
  if (s.ann.length > ANNOUNCE_QUEUE) s.ann.shift()
}

function flushAnnounce(s, a) {
  if (s.ann.length === 0 || a.frame < s.annNext) return
  const next = s.ann.shift()
  a.announce(next.text, next.color)
  s.annNext = a.frame + ANNOUNCE_GAP_FRAMES
}

// Le bonhomme penche avec le toit et sous les coups ; posé, il glisse dans la pente et suit le toit qui bouge.
function stepBody(s, a, p, geo, live) {
  const b = s.bodies[p.id]
  b.nope = Math.max(0, b.nope - a.dt)
  b.cooldown = Math.max(0, b.cooldown - a.dt)
  b.boots = Math.max(0, b.boots - a.dt)
  if (b.down) {
    stepGull(s, a, p, live)
    return
  }
  if (live) readBody(s, a, p)
  else if (a.pressed(p, 'a') || a.pressed(p, 'b')) b.nope = NOPE_SECONDS
  const d = decorOf(s)
  const wobble = WOBBLE * Math.sin(Math.PI * 2 * a.t / WOBBLE_PERIOD + b.armPhase)
  b.leanV += ((geo.tilt * LEAN_TILT + wobble - b.lean) * LEAN_K - b.leanV * LEAN_DAMP) * a.dt
  b.lean = a.clamp(b.lean + b.leanV * a.dt, -LEAN_MAX, LEAN_MAX)
  if (b.ground && !onRoof(s, geo, b.x)) b.ground = false
  if (b.ground) {
    // Le toit qui s'emballe glisse aussi davantage : un point finit toujours, même si personne ne joue (B11).
    const rush = rushOf(s)
    const slide = b.boots > 0 ? BOOTS_SLIDE : SLIDE
    const fric = (b.boots > 0 ? d.fric * BOOTS_FRIC : d.fric) / (rush * rush)
    b.vx += GRAVITY * Math.sin(geo.tilt) * slide * a.dt
    b.vx -= b.vx * Math.min(1, fric * a.dt)
    b.x += b.vx * a.dt
    b.y = roofY(geo, b.x) - BODY_R
    b.vy = 0
  } else {
    const prevFoot = b.y + BODY_R
    b.vy += GRAVITY * a.dt
    b.x += b.vx * a.dt
    b.y += b.vy * a.dt
    const surf = roofY(geo, b.x)
    if (b.vy >= 0 && onRoof(s, geo, b.x) && b.y + BODY_R >= surf && prevFoot <= surf + LAND_SLACK) land(s, a, b, d, surf)
  }
  if (b.y > OUT_Y) fall(s, a, p)
}

// Les auvents du marché font rebondir ; ailleurs, on se pose.
function land(s, a, b, d, surf) {
  b.y = surf - BODY_R
  if (d.bounce > 0 && b.vy > JUMP_V / 2) {
    b.vy = -b.vy * d.bounce
    playSfx(s, a, 'bounce')
    return
  }
  b.vy = 0
  b.ground = true
  b.leanV += b.vx * LEAN_HIT
}

// A saute (penché, on part de travers), B lance ; un appui refusé se voit aussitôt (C8).
function readBody(s, a, p) {
  const b = s.bodies[p.id]
  if (a.pressed(p, 'a')) {
    if (b.ground) {
      b.ground = false
      b.vy = -JUMP_V
      b.vx += Math.sin(b.lean) * JUMP_LEAN
      b.leanV -= b.lean * LEAN_K * 0.3
      playSfx(s, a, 'jump')
    } else {
      b.nope = NOPE_SECONDS
    }
  }
  if (a.pressed(p, 'b')) {
    if (b.cooldown <= 0) throwBall(s, a, p)
    else b.nope = NOPE_SECONDS
  }
}

// Mouette : A change de sens, B lâche un flocon ; elle ne quitte jamais l'écran.
function stepGull(s, a, p, live) {
  const b = s.bodies[p.id]
  // À deux, le tombé n'a pas de mouette (le point est déjà joué) : son appui se voit quand même, près de son pseudo (C8).
  if (a.players.length < 3) {
    if (a.pressed(p, 'a') || a.pressed(p, 'b')) b.nope = NOPE_SECONDS
    return
  }
  if (live && a.pressed(p, 'a')) b.gdir = -b.gdir
  b.gx += b.gdir * GULL_V * a.dt
  if (b.gx < GULL_MIN_X) {
    b.gx = GULL_MIN_X
    b.gdir = 1
  } else if (b.gx > a.W - GULL_MIN_X) {
    b.gx = a.W - GULL_MIN_X
    b.gdir = -1
  }
  if (live && a.pressed(p, 'b')) {
    if (b.cooldown <= 0) dropFlake(s, a, p)
    else b.nope = NOPE_SECONDS
  } else if (!live && (a.pressed(p, 'a') || a.pressed(p, 'b'))) {
    b.nope = NOPE_SECONDS
  }
}

function fall(s, a, p) {
  const b = s.bodies[p.id]
  const st = s.stats[p.id]
  b.lane = Math.min(GULL_LANES - 1, s.bodies.filter(function (o) { return o.down }).length)
  b.down = true
  st.falls += 1
  if (a.t - b.lastHitT > STRIKE_MEMORY) st.soloFalls += 1
  b.combo = 0
  b.gx = a.clamp(b.x, GULL_MIN_X, a.W - GULL_MIN_X)
  b.gdir = b.gx < ROOF_CX ? 1 : -1
  b.cooldown = GULL_COOLDOWN
  a.shake(5, 0.4)
  a.burst(b.gx, a.H - 6, 'white', 24)
  playSfx(s, a, 'boom')
  a.rumble(p, 300)
  // C4, C5 : en mouette, A ne saute plus, il fait faire demi-tour ; le téléphone redit le rôle des deux boutons.
  if (a.players.length >= 3 && s.phase === 'play') a.tell(p, 'A DEMI-TOUR B LACHER')
}

// Rattrapage (E6) : le dernier au score, quand les scores diffèrent, lance des boules géantes, visibles de tous.
function isTrailing(a, p) {
  const mine = a.score(p)
  return a.players.some(function (q) { return a.score(q) > mine }) &&
    a.players.every(function (q) { return a.score(q) >= mine })
}

function pushBall(s, ball) {
  if (s.balls.length < BALLS_MAX) s.balls.push(ball)
}

function throwBall(s, a, p) {
  const b = s.bodies[p.id]
  const hand = handOf(b, a)
  const ang = hand.th
  const big = isTrailing(a, p)
  const count = b.triple ? 3 : 1
  b.cooldown = THROW_COOLDOWN
  b.triple = false
  for (let k = 0; k < count; k++) {
    const th = ang + (k - (count - 1) / 2) * TRIPLE_SPREAD
    pushBall(s, {
      x: hand.x, y: hand.y, vx: b.face * Math.cos(th) * THROW_V + b.vx * THROW_INHERIT,
      vy: -Math.sin(th) * THROW_V, r: big ? BALL_R * BIG_K : BALL_R, big: big, owner: p.id, gull: false, age: 0,
    })
  }
  b.leanV -= b.face * THROW_RECOIL
  playSfx(s, a, 'shoot')
}

function dropFlake(s, a, p) {
  const b = s.bodies[p.id]
  b.cooldown = GULL_COOLDOWN
  pushBall(s, { x: b.gx, y: gullY(b) + 4, vx: b.gdir * GULL_V / 2, vy: 0, r: FLAKE_R, big: false, owner: p.id, gull: true, age: 0 })
  playSfx(s, a, 'blip')
}

// Vent du point ; les 10 dernières secondes, il souffle par rafales (D7).
function windNow(s, a) {
  return s.wind * (s.last ? 1 + GUST_K * Math.sin(Math.PI * 2 * a.t / GUST_PERIOD) : 1)
}

// Une boule s'écrase sur le premier obstacle : un bonhomme debout, la cheminée, le toit, ou sort de l'écran.
function stepBalls(s, a, geo) {
  const chimney = chimneyRect(s, geo)
  const wind = windNow(s, a)
  s.balls = s.balls.filter(function (ball) {
    ball.age += a.dt
    ball.vx += wind * a.dt
    ball.vy += BALL_G * a.dt
    ball.x += ball.vx * a.dt
    ball.y += ball.vy * a.dt
    const victim = a.players.find(function (p) {
      const b = s.bodies[p.id]
      if (b.down || (p.id === ball.owner && ball.age < OWNER_SAFE)) return false
      return a.hitCircle({ x: ball.x, y: ball.y, r: ball.r }, { x: b.x, y: b.y, r: BODY_R })
    })
    if (victim !== undefined) {
      hitBody(s, a, ball, victim)
      return false
    }
    const box = { x: ball.x - ball.r, y: ball.y - ball.r, w: ball.r * 2, h: ball.r * 2 }
    const overRoof = onRoof(s, geo, ball.x) && ball.y + ball.r >= roofY(geo, ball.x) && ball.y < roofY(geo, ball.x) + ROOF_THICK
    if ((chimney !== null && a.hit(box, chimney)) || overRoof) {
      a.burst(ball.x, ball.y, 'white', 5)
      missed(s, ball)
      return false
    }
    if (ball.y > a.H + 10 || ball.x < -20 || ball.x > a.W + 20) {
      missed(s, ball)
      return false
    }
    return true
  })
}

function missed(s, ball) {
  s.stats[ball.owner].misses += 1
}

// La neige collée s'épaissit à chaque boule reçue : la suivante pousse plus fort (T6, tension qui monte).
function hitBody(s, a, ball, p) {
  const b = s.bodies[p.id]
  const owner = s.bodies[ball.owner]
  const dir = ball.vx >= 0 ? 1 : -1
  const k = (1 + b.crust * CRUST_GAIN) * (ball.big ? PUSH_BIG : 1) * (ball.gull ? FLAKE_K : 1)
  b.vx += dir * PUSH * k
  b.vy = Math.min(b.vy, -HIT_LIFT * Math.min(2, k))
  b.ground = false
  b.leanV += dir * Math.abs(ball.vx) * LEAN_HIT
  b.crust = Math.min(CRUST_MAX, b.crust + 1)
  b.lastHitBy = ball.owner
  b.lastHitT = a.t
  b.combo = 0
  if (ball.gull) {
    s.stats[ball.owner].gullHits += 1
  } else {
    s.stats[ball.owner].hits += 1
    owner.combo += 1
    if (owner.combo === TRIPLE_STREAK) queueAnnounce(s, 'TRIPLÉ !', a.players[ball.owner].color)
  }
  playSfx(s, a, 'hit', owner.combo * COMBO_STEP)
  a.burst(ball.x, ball.y, 'white', ball.big ? 18 : 10)
  a.shake(2, 0.12)
  a.rumble(p, 120)
}

// C5 : chacun lit une fois sur son téléphone le rôle des deux boutons, au début de la manche.
function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) { a.tell(p, 'A SAUTER B LANCER') })
}

// Dernier tiers : points doublés à 20 s de la fin (D6) ; 10 dernières secondes : rafales, bord rouge, musique (D7).
function updateClock(s, a) {
  if (!s.x2 && a.timeLeft <= X2_FROM) {
    s.x2 = true
    queueAnnounce(s, 'POINTS X2', 'yellow')
    playSfx(s, a, 'power')
    a.intensity(0.8)
  }
  if (!s.last && a.timeLeft <= LAST_SECONDS) {
    s.last = true
    a.intensity(1)
  }
}

// Chacun regarde l'adversaire debout le plus proche : c'est vers lui que part la boule.
function faceTargets(s, a) {
  const up = standing(s, a)
  up.forEach(function (p) {
    const b = s.bodies[p.id]
    let best = null
    up.forEach(function (q) {
      if (q.id === p.id) return
      const d = Math.abs(s.bodies[q.id].x - b.x)
      if (best === null || d < best.d) best = { d: d, x: s.bodies[q.id].x }
    })
    const tx = best === null ? ROOF_CX : best.x
    if (tx !== b.x) b.face = tx > b.x ? 1 : -1
  })
}

// E13 : deux bonshommes qui se chevauchent s'écartent et partagent leur élan.
function separate(s, a) {
  const up = standing(s, a)
  for (let i = 0; i < up.length; i++) {
    for (let j = i + 1; j < up.length; j++) {
      const bi = s.bodies[up[i].id]
      const bj = s.bodies[up[j].id]
      const dx = bj.x - bi.x
      if (Math.abs(dx) >= BODY_R * 2 || Math.abs(bj.y - bi.y) >= BODY_R * 2) continue
      const dir = dx > 0 ? 1 : (dx < 0 ? -1 : (i < j ? 1 : -1))
      const push = (BODY_R * 2 - Math.abs(dx)) / 2
      bi.x -= dir * push
      bj.x += dir * push
      if ((bj.vx - bi.vx) * dir < 0) {
        const avg = (bi.vx + bj.vx) / 2
        bi.vx = avg - dir * BUMP * a.dt
        bj.vx = avg + dir * BUMP * a.dt
      }
    }
  }
}

// Le dernier debout marque (deux points en fin de manche) ; le premier au but finit la manche (D8).
function checkPoint(s, a) {
  if (s.phase !== 'play') return
  const up = standing(s, a)
  if (up.length > 1) return
  s.phase = 'after'
  s.phaseEnd = a.t + AFTER_POINT
  if (up.length === 0) {
    a.popup(ROOF_CX, ROOF_Y - 40, 'NUL', 'white')
    return
  }
  const w = up[0]
  const b = s.bodies[w.id]
  const pts = s.x2 ? POINTS_X2 : POINTS_NORMAL
  a.addScore(w, pts)
  a.popup(b.x, Math.max(a.top + 6, b.y - BODY_LIFT - TAG_DY - POPUP_DY), '+' + pts, w.color)
  a.burst(b.x, b.y, w.color, 16)
  playSfx(s, a, 'coin')
  a.rumble(w, 150)
  if (a.score(w) >= targetPoints(a)) {
    s.over = true
    giveAwards(s, a)
    a.end()
  }
}

function updateRound(s, a) {
  tellControls(s, a)
  updateClock(s, a)
  if (s.phase === 'intro' && a.t >= s.phaseEnd) s.phase = 'play'
  if (s.phase === 'after' && a.t >= s.phaseEnd && !s.over) startPoint(s, a)
  const live = s.phase === 'play'
  // Le toit ne bouge que pendant le jeu : figé à l'annonce du décor, il garde le vainqueur debout après le point.
  if (s.phase === 'play') s.pointT += a.dt
  const geo = roofGeom(s)
  const carry = geo.cx - s.roofCx
  s.roofCx = geo.cx
  faceTargets(s, a)
  a.players.forEach(function (p) {
    const b = s.bodies[p.id]
    if (b.ground && !b.down) b.x += carry
    stepBody(s, a, p, geo, live)
  })
  separate(s, a)
  stepBalls(s, a, geo)
  stepGift(s, a, geo)
  checkPoint(s, a)
  flushAnnounce(s, a)
  if (a.frame >= s.awardAt) {
    giveAwards(s, a)
    s.awardAt = a.frame + AWARD_EVERY_FRAMES
  }
}

// Le cadeau tombe entre le dernier au score et un autre joueur debout, jamais sur lui (E9) ; son ombre le précède.
function spawnGift(s, a, geo) {
  s.giftT = GIFT_EVERY
  const up = standing(s, a)
  if (up.length < 2) return
  const low = Math.min.apply(null, up.map(function (p) { return a.score(p) }))
  const lows = up.filter(function (p) { return a.score(p) === low })
  const me = a.pick(lows)
  const other = a.pick(up.filter(function (p) { return p.id !== me.id }))
  const bm = s.bodies[me.id]
  const bo = s.bodies[other.id]
  let x = (bm.x + bo.x) / 2
  if (Math.abs(x - bm.x) < GIFT_AWAY) x = bm.x + (bo.x >= bm.x ? 1 : -1) * GIFT_AWAY
  x = a.clamp(x, geo.cx - geo.half + GIFT_SIZE, geo.cx + geo.half - GIFT_SIZE)
  if (inHole(s, geo, x)) x += x > geo.cx ? -HOLE_HALF * 3 : HOLE_HALF * 3
  s.gift = { dx: x - geo.cx, y: a.top + 2, landed: false, life: GIFT_LIFE, kind: a.pick(GIFT_KINDS) }
}

function stepGift(s, a, geo) {
  if (!a.opt.gifts || s.phase !== 'play') return
  if (s.gift === null) {
    s.giftT -= a.dt
    if (s.giftT <= 0) spawnGift(s, a, geo)
    return
  }
  const gift = s.gift
  const gx = geo.cx + gift.dx
  const floor = roofY(geo, gx) - GIFT_SIZE
  if (!gift.landed) {
    gift.y = Math.min(floor, gift.y + GIFT_FALL_V * a.dt)
    if (gift.y >= floor) gift.landed = true
  } else {
    gift.y = floor
    gift.life -= a.dt
    if (gift.life <= 0) {
      s.gift = null
      return
    }
  }
  const taker = standing(s, a).find(function (p) {
    const b = s.bodies[p.id]
    return Math.abs(b.x - gx) < BODY_R + GIFT_SIZE / 2 && Math.abs(b.y - gift.y - GIFT_SIZE / 2) < BODY_R + GIFT_SIZE / 2
  })
  if (taker === undefined) return
  const b = s.bodies[taker.id]
  if (gift.kind === 'boots') b.boots = BOOTS_SECONDS
  else b.triple = true
  a.popup(gx, gift.y - 6, gift.kind === 'boots' ? 'CRAMPONS' : 'X3', 'green')
  a.burst(gx, gift.y, 'green', 14)
  playSfx(s, a, 'power')
  a.rumble(taker, 100)
  s.gift = null
}

// Titres de fin (E15) : chaque règle prend, parmi ceux qui n'ont rien, celui qui l'a le plus méritée (valeur > 0).
function titleValue(s, a, rule, p) {
  const st = s.stats[p.id]
  if (rule === 0) return a.score(p)
  if (rule === 1) return st.hits
  if (rule === 2) return st.gullHits
  if (rule === 3) {
    const most = Math.max.apply(null, s.stats.map(function (x) { return x.falls }))
    return most - st.falls
  }
  if (rule === 4) return st.soloFalls
  if (rule === 5) return st.falls
  return st.misses
}

function giveAwards(s, a) {
  const got = a.players.map(function () { return TITLE_SOFT })
  const free = a.players.map(function () { return true })
  TITLES.forEach(function (title, rule) {
    let best = null
    a.players.forEach(function (p) {
      if (!free[p.id]) return
      const v = titleValue(s, a, rule, p)
      if (v > 0 && (best === null || v > best.v)) best = { id: p.id, v: v }
    })
    if (best === null) return
    got[best.id] = title
    free[best.id] = false
  })
  a.players.forEach(function (p) {
    if (s.titles[p.id] === got[p.id]) return
    s.titles[p.id] = got[p.id]
    a.award(p, got[p.id])
  })
}

function drawSky(s, g, a) {
  g.clear('bg')
  SKYLINE.forEach(function (b) {
    g.rect(b[0], a.H - b[2], b[1], b[2], 'panel')
  })
  g.alpha(0.5)
  for (let i = 0; i < FLAKE_DOTS; i++) {
    const x = ((i * 53 + a.t * (18 + windNow(s, a) * 1.2)) % a.W + a.W) % a.W
    const y = a.top + 2 + ((i * 37 + a.t * 24) % (a.H - a.top - 4))
    g.rect(Math.round(x), Math.round(y), 1, 1, 'white')
  }
  g.alpha(1)
  g.rect(ROOF_CX - 58, SIGN_Y - 8, 116, 17, 'panel')
  g.glow(true)
  g.frame(ROOF_CX - 58, SIGN_Y - 8, 116, 17, 'purple')
  g.glow(false)
  g.text(String(a.opt.enseigne), ROOF_CX, SIGN_Y - 3, 'white', { align: 'center' })
}

// Morceaux de toit : un seul d'ordinaire, trois au marché (deux trous entre les auvents).
function roofPieces(s, geo) {
  if (!decorOf(s).holes) return [[-geo.half, geo.half]]
  const h = geo.half * HOLE_AT
  return [[-geo.half, -h - HOLE_HALF], [-h + HOLE_HALF, h - HOLE_HALF], [h + HOLE_HALF, geo.half]]
}

function slab(g, geo, x0, x1, thick, color) {
  const xl = geo.cx + x0
  const xr = geo.cx + x1
  g.poly([[xl, roofY(geo, xl)], [xr, roofY(geo, xr)], [xr, roofY(geo, xr) + thick], [xl, roofY(geo, xl) + thick]], color)
}

// Sous le toit : un immeuble, l'eau sous la péniche, le mât de la grue, les piquets du marché.
function drawSupport(s, g, a, geo) {
  const name = decorOf(s).name
  const midY = Math.round(roofY(geo, geo.cx))
  if (name === 'LA PÉNICHE') {
    slab(g, geo, -geo.half + 10, geo.half - 10, 20, 'purple')
    g.rect(0, WATER_Y, a.W, a.H - WATER_Y, 'blue')
    g.alpha(0.5)
    for (let x = 0; x < a.W; x += 16) g.rect(x + Math.round(4 * Math.sin(a.t * 2 + x)), WATER_Y + 3, 8, 1, 'white')
    g.alpha(1)
    return
  }
  if (name === 'LA GRUE') {
    const mx = Math.round(geo.cx)
    g.rect(ROOF_CX - 3, midY + ROOF_THICK, 6, a.H - midY, 'gray')
    g.line(mx, midY, ROOF_CX, a.top + 4, 'gray')
    g.line(ROOF_CX - 30, a.top + 4, ROOF_CX + 30, a.top + 4, 'gray')
    return
  }
  if (name === 'LE MARCHÉ') {
    roofPieces(s, geo).forEach(function (piece) {
      const x = Math.round(geo.cx + (piece[0] + piece[1]) / 2)
      g.rect(x - 1, Math.round(roofY(geo, x)) + ROOF_THICK, 2, a.H, 'gray')
    })
    return
  }
  const left = Math.round(geo.cx - geo.half + 8)
  const width = Math.round(geo.half * 2 - 16)
  g.rect(left, midY + 4, width, a.H - midY, 'panel')
  g.alpha(0.6)
  for (let x = left + 8; x < left + width - 8; x += 22) {
    for (let y = midY + 14; y < a.H - 6; y += 14) g.rect(x, y, 6, 7, 'gray')
  }
  g.alpha(1)
}

function drawRoof(s, g, a, geo) {
  const d = decorOf(s)
  drawSupport(s, g, a, geo)
  roofPieces(s, geo).forEach(function (piece, k) {
    slab(g, geo, piece[0], piece[1], ROOF_THICK, d.holes && k === 1 ? 'white' : d.color)
    slab(g, geo, piece[0], piece[1], 1, d.name === 'LA PATINOIRE' ? 'white' : 'gray')
  })
  if (d.name === 'LA GRUE') {
    for (let x = -geo.half; x < geo.half; x += 12) {
      const x0 = geo.cx + x
      g.line(Math.round(x0), Math.round(roofY(geo, x0)), Math.round(x0 + 12), Math.round(roofY(geo, x0 + 12) + ROOF_THICK), 'gray')
    }
  }
  const ch = chimneyRect(s, geo)
  if (ch !== null) {
    g.rect(Math.round(ch.x), Math.round(ch.y), ch.w, ch.h + 2, 'gray')
    g.rect(Math.round(ch.x) - 1, Math.round(ch.y), ch.w + 2, 2, 'white')
  }
  // 10 dernières secondes : les bords du toit clignotent en rouge, à 2 Hz (D7, F14).
  if ((s.last || shrinkOf(s) < 1) && Math.floor(a.t * BLINK_PER_SECOND) % 2 === 0) {
    slab(g, geo, -geo.half, -geo.half + 6, ROOF_THICK, 'red')
    slab(g, geo, geo.half - 6, geo.half, ROOF_THICK, 'red')
  }
}

// Le Branlant : boule molle à la couleur du joueur, bonnet à pompon, jambes en spaghetti, neige collée qui s'étale.
function drawBody(s, g, a, p) {
  const b = s.bodies[p.id]
  const chest = bodyTop(b)
  const bx = Math.round(chest.x)
  const by = Math.round(chest.y)
  const fx = Math.round(b.x)
  const fy = Math.round(b.y + BODY_R)
  g.line(bx - 2, by + BODY_R - 1, fx - 3, fy, p.color)
  g.line(bx + 2, by + BODY_R - 1, fx + 3, fy, p.color)
  if (b.boots > 0) {
    g.rect(fx - 5, fy - 1, 3, 2, 'white')
    g.rect(fx + 2, fy - 1, 3, 2, 'white')
  }
  g.circle(bx, by, BODY_R, p.color)
  if (b.crust > 0) {
    // La neige s'amasse en bosse sur le dos, qui grossit à chaque boule reçue (T6) sans couvrir l'avant du corps (B4).
    g.alpha(0.85)
    g.circle(bx - b.face * (BODY_R - 1), by + 1, Math.min(CRUST_DRAW_MAX, Math.round(1 + b.crust * 0.5)), 'white')
    g.alpha(1)
  }
  g.rect(bx + b.face * 2, by - 2, 1, 2, 'black')
  g.rect(bx + b.face * 4, by - 2, 1, 2, 'black')
  const hx = Math.round(b.x + Math.sin(b.lean) * LEAN_DRAW_HAT)
  g.rect(hx - 4, by - BODY_R - 1, 8, 3, p.color)
  g.rect(hx - 4, by - BODY_R + 1, 8, 1, 'white')
  g.circle(hx, by - BODY_R - 3, 2, 'white')
  const hand = handOf(b, a)
  const ax = Math.round(hand.x)
  const ay = Math.round(hand.y)
  g.line(bx, by - SHOULDER_DY, ax, ay, 'white')
  if (b.cooldown <= 0) g.circle(ax, ay, 2, 'white')
  if (b.triple) {
    for (let k = -1; k <= 1; k++) g.rect(hx + k * 4 - 1, by - BODY_R - 9, 2, 2, 'yellow')
  }
  if (b.nope > 0) {
    g.alpha(0.6)
    g.ring(bx, by, NOPE_R, 'gray')
    g.alpha(1)
  }
}

function drawGull(s, g, a, p) {
  const b = s.bodies[p.id]
  const flap = Math.floor(a.t * BLINK_PER_SECOND) % 2
  const gy = gullY(b)
  g.sprite(GULL_SPRITE, Math.round(b.gx) - 7, gy - 4 + flap, { scale: 2, color: p.color, flipX: b.gdir < 0 })
  if (b.nope > 0) {
    g.alpha(0.6)
    g.ring(Math.round(b.gx), gy, NOPE_R, 'gray')
    g.alpha(1)
  }
}

// Une boule en vol fait tomber, elle est donc orange (F7), avec un reflet de neige ; son liseré à la couleur du lanceur
// dit qui a visé qui (T13).
function drawBalls(s, g, a) {
  s.balls.forEach(function (ball) {
    const x = Math.round(ball.x)
    const y = Math.round(ball.y)
    const shine = ball.r > BALL_R ? 2 : 1
    g.circle(x, y, ball.r, 'orange')
    g.rect(x - shine, y - shine, shine, shine, 'white')
    g.ring(x, y, ball.r + 1, a.players[ball.owner].color)
  })
}

function drawGift(s, g, a, geo) {
  const gift = s.gift
  if (gift === null) return
  const gx = Math.round(geo.cx + gift.dx)
  if (!gift.landed) {
    g.alpha(0.5)
    g.rect(gx - 5, Math.round(roofY(geo, gx)) - 1, 10, 2, 'black')
    g.alpha(1)
  }
  if (gift.landed && gift.life < 2 && Math.floor(a.t * BLINK_PER_SECOND) % 2 === 1) return
  g.sprite(GIFT_SPRITE, gx - 5, Math.round(gift.y) - 1, { scale: 2 })
}

// Pseudo de chacun à chaque image (B6) : au-dessus du bonhomme, de la mouette, ou là où il est tombé.
function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const b = s.bodies[p.id]
    let x = b.x
    let y = b.y - BODY_LIFT - TAG_DY
    if (b.down) {
      x = b.gx
      y = a.players.length >= 3 ? gullY(b) - GULL_TAG_DY : a.H - 8
    }
    y = Math.round(a.clamp(y, a.top + 6, a.H - 6))
    const tx = Math.round(a.clamp(x, TAG_MARGIN, a.W - TAG_MARGIN))
    if (b.down && a.players.length < 3 && b.nope > 0) {
      g.alpha(0.6)
      g.ring(tx, y, NOPE_R, 'gray')
      g.alpha(1)
    }
    g.tag(p, tx, y)
  })
}

function drawRound(s, g, a) {
  const geo = roofGeom(s)
  drawSky(s, g, a)
  drawRoof(s, g, a, geo)
  drawGift(s, g, a, geo)
  a.players.forEach(function (p) {
    const b = s.bodies[p.id]
    if (!b.down) drawBody(s, g, a, p)
    else if (a.players.length >= 3) drawGull(s, g, a, p)
  })
  drawBalls(s, g, a)
  drawTags(s, g, a)
}

// Pseudo-hasard pur (tranche de temps, joueur) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function hashNoise(n) {
  const v = Math.sin(n * HASH_MUL) * HASH_SCALE
  return v - Math.floor(v)
}

function nearestFoe(s, a, p, x) {
  let best = null
  standing(s, a).forEach(function (q) {
    if (q.id === p.id) return
    const d = Math.abs(s.bodies[q.id].x - x)
    if (best === null || d < best.d) best = { d: d, b: s.bodies[q.id] }
  })
  return best === null ? null : best.b
}

// Mouette : se tourne vers la cible la plus proche et lâche son flocon avec l'avance de la chute.
function botGull(s, p, a, b) {
  const foe = nearestFoe(s, a, p, b.gx)
  if (foe === null || s.phase !== 'play') return {}
  const fallT = Math.sqrt(2 * Math.max(0, foe.y - gullY(b)) / BALL_G)
  const lead = b.gdir * GULL_V / 2 * fallT
  const dx = foe.x - b.gx
  return { a: dx * b.gdir < 0 && Math.abs(dx) > BOT_GULL_DX * 2, b: b.cooldown <= 0 && Math.abs(dx - lead) < BOT_GULL_DX }
}

// Sur le toit : esquive en sautant, lance quand la portée de l'angle du moment tombe sur la cible, se remet au centre.
function botInput(s, p, a) {
  const b = s.bodies[p.id]
  const luck = hashNoise(Math.floor(a.frame / BOT_SLOT_FRAMES) + p.id * HASH_ID)
  if (b.down) return botGull(s, p, a, b)
  if (s.phase !== 'play') return {}
  const geo = roofGeom(s)
  const threat = s.balls.some(function (ball) {
    return ball.owner !== p.id && Math.abs(ball.x - b.x) < BOT_DODGE_DX && (ball.x - b.x) * ball.vx < 0 && ball.y < b.y
  })
  const towardCenter = (geo.cx - b.x) * Math.sin(b.lean) > 0
  const nearEdge = Math.abs(b.x - geo.cx) > geo.half * BOT_NEAR_EDGE
  const edge = Math.abs(b.x - geo.cx) > geo.half * BOT_EDGE_AT && towardCenter
  let shoot = false
  const foe = nearestFoe(s, a, p, b.x)
  if (foe !== null && b.cooldown <= 0 && luck > BOT_MISS_RATE) {
    const th = armAngle(b, a)
    const dx = Math.abs(foe.x - b.x)
    const range = THROW_V * THROW_V * Math.sin(2 * th) / BALL_G
    shoot = Math.abs(range - dx) < BOT_RANGE_TOL || (dx < BOT_CLOSE_DX && th < BOT_FLAT_ARM)
  }
  const dodge = threat && luck > BOT_DODGE_LUCK && (towardCenter || !nearEdge)
  return { a: b.ground && (dodge || (edge && luck > BOT_EDGE_LUCK)), b: shoot }
}

Arcadian.game({
  title: 'Toits Branlants',
  tagline: 'Fais tomber tes amis du toit à coups de boule de neige',
  players: { min: 2, max: 4 },
  controls: 'ab',
  duration: 90,
  genre: ['arene', 'reflexe'],
  tags: ['neige', 'toits', 'physique', 'duel', 'mouette'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'glace',
  music: 'fete',
  // SPEC §18 : A et B redisent le a.tell du départ (« A SAUTER B LANCER ») ; la mouette est dite par a.tell à la chute.
  howto: {
    aim: 'Reste le dernier debout sur le toit à chaque point',
    pad: { a: 'Sauter', b: 'Lancer' },
    tips: ['Ton bras monte et descend : lance au bon moment', 'À 3 ou 4, tombé, tu voles en mouette : B lâche un flocon'],
  },
  options: {
    enseigne: { label: 'Enseigne', type: 'text', max: 16, default: 'LAVERIE' },
    points: { label: 'Points du match', type: 'range', min: 3, max: 7, default: 5 },
    gifts: { label: 'Cadeaux', type: 'toggle', default: true, labels: { true: 'Avec cadeaux', false: 'Sans cadeaux' } },
    wind: { label: 'Vent', type: 'choice', choices: ['calme', 'normal', 'tempete'], default: 'normal' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
