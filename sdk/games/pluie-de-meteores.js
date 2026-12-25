// Pluie de Météores : jeu officiel Arcadian, exemple du format survie en coopération pour le Studio.
// Rôle : de 1 à 8 astronautes esquivent une pluie de météores qui se resserre par paliers ; un touché devient
// fantôme, un coéquipier le ranime en le touchant ; la partie finit quand tout le monde est fantôme.
// Contrat : sdk/SPEC.md (règles A à L), §14 (format 'survival', goal 'coop', a.ramp, a.best), §16 (style, music).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ;
// draw et bot ne font que lire ; chaque météore se voit au sol au moins 0,75 s avant l'impact (E11).
// Testé par : npm run validate -- sdk/games/pluie-de-meteores.js ; node scripts/make-shots.js pluie-de-meteores ; scripts/test-sdk.js.

// Terrain : toute la zone utile, avec une marge pour que personne ne colle au bord (F9, E12).
const EDGE_MARGIN = 4
const ASTRO_HALF = 5
const HIT_RADIUS = 4
const START_RADIUS = 36

const MOVE_SPEED = 74
// Un fantôme va plus vite qu'un vivant : il rejoint un ami à mi-écran en moins de 2 secondes (P5).
const GHOST_SPEED = 92
const DEAD_ZONE = 0.2

// Paliers : un toutes les 20 s, annoncé à l'écran ; a.ramp resserre la pluie en continu entre deux paliers.
const TIER_SECONDS = 20
const MAX_TIER = 12
const SALVO_BY_TIER = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5]
const PLAYERS_PER_EXTRA = 3
const INTERVAL_START = 1.1
const INTERVAL_END = 0.32
const DENSITY_STEP = 0.15
const DENSITY_MID = 3
const FIRST_SALVO_AT = 1.2
// Échauffement : avant 5 s, aucun météore ne vise ni ne tombe près d'un joueur (D3 : la partie ne finit pas si tôt).
const WARMUP_SECONDS = 5
const WARMUP_CLEARANCE = 36
const AIM_PER_PLAYER = 0.4
const AIM_PER_TIER = 0.05
const AIM_JITTER = 6

// Avertissement au sol : 1,3 s au départ, 0,75 s au plus dense, toujours plus que les 0,5 s de E11.
const WARN_START = 1.3
const WARN_END = 0.75
const BIG_FROM_TIER = 4
const BIG_SHARE = 0.2
const BIG_EXTRA_WARN = 0.35
const RADIUS_SMALL = 11
const RADIUS_BIG = 20
const MAX_METEORS = 60
const PLACE_TRIES = 50

const CRATER_SECONDS = 3
const FLASH_SECONDS = 0.3
const MAX_CRATERS = 30

// Bouclier : un toutes les 14 s, à prendre en 9 s ; il encaisse un météore à la place de son porteur.
const SHIELD_FIRST_AT = 8
const SHIELD_EVERY = 14
const SHIELD_LIFE = 9
const SHIELD_BLINK_FROM = 2
const SHIELD_PICK_RADIUS = 10
const SHIELD_CLEARANCE = 30
const SHIELD_BREAK_INVULN = 0.6

// Fantôme : un coéquipier le ranime en restant à son contact (P6 : il faut être deux), 0,5 s la première fois,
// 0,6 s de plus à chaque nouvelle chute du même joueur : sans cela, un grand groupe ne tombe jamais.
const REVIVE_SECONDS = 0.5
const REVIVE_PER_FALL = 0.6
const REVIVE_MAX = 2.5
const REVIVE_DECAY = 2
const REVIVE_REACH = 13
const REVIVE_INVULN = 1.5
const POINT_FRAMES = 60

const TIER_TEXT_SECONDS = 1.6
const RECORD_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const BLINK_SECONDS = 0.1
const GHOST_ALPHA = 0.5
const GHOST_BOB_FRAMES = 40
const BAR_WIDTH = 12

// Retours : vibrations (ms), gerbes, secousses (F13 : 6 et plus pour la chute du dernier seulement).
const RUMBLE_GHOST_MS = 300
const RUMBLE_SHIELD_MS = 120
const RUMBLE_REVIVE_MS = 150
const BURST_IMPACT = 10
const BURST_GHOST = 16
const BURST_SHIELD = 12
const BURST_REVIVE = 14
const SHAKE_IMPACT = 1.5
const SHAKE_IMPACT_SECONDS = 0.1
const SHAKE_GHOST = 4
const SHAKE_GHOST_SECONDS = 0.25
const SHAKE_LAST = 7
const SHAKE_LAST_SECONDS = 0.5
const SHAKE_TIER = 3
const SHAKE_TIER_SECONDS = 0.3
const POPUP_RISE = 10

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Dessin : le météore descend en diagonale vers sa cible, sa traînée le suit sur quatre points.
const FALL_DX = 70
const FALL_DY = 110
const TRAIL_DOTS = 4
const TRAIL_STEP = 0.07
const ZONE_ALPHA = 0.2
const ZONE_ALPHA_GROW = 0.25
const URGENT_FROM = 0.75
const URGENT_BLINK_RATE = 8
const METEOR_SIZE_SMALL = 3
const METEOR_SIZE_BIG = 5
const TRAIL_ALPHA = 0.6
const TRAIL_FADE = 0.12
const CRATER_CORE = 0.7
const CRATER_ALPHA = 0.5
const FLASH_FROM = 0.6
const FLASH_CORE = 0.45
const DECOR_INNER = 3
const BASE_RISE = 10
const STAR_PHASE = 7
const SHIELD_RING = 8
const BONUS_PULSE_FRAMES = 30
const TIER_BAR_HEIGHT = 2
const TIER_BAR_DROP = 8
const TIER_LABEL_DROP = 11
const TIER_LABEL_W = 62
const LABEL_ALPHA = 0.7
const DISCONNECTED_ALPHA = 0.35
const GHOST_PHASE = 5
const TAG_BELOW = 10
const STAR_COUNT = 36
const STAR_MUL_X = 73.13
const STAR_MUL_Y = 37.91
const TWINKLE_FRAMES = 90
const DECOR_ALPHA = 0.35
const BASE_ALPHA = 0.12
const TAG_RISE = 9
const TAG_LINE = 8
const TAG_TRIES = 8
const GLYPH_WIDTH = 6
const MID_TEXT_DROP = 18

// Cratères du décor, fixes : ils donnent du relief au sol sans jamais ressembler à un danger (gris, F7).
const DECOR_CRATERS = [
  [58, 52, 9],
  [252, 132, 12],
  [178, 40, 6],
  [38, 150, 7],
  [292, 64, 8],
  [128, 146, 5],
]

// Robot : il ne voit un météore qu'après 0,3 s, comme un humain qui lève les yeux.
const BOT_REACT_SECONDS = 0.3
const BOT_MARGIN = 8
const BOT_WALL = 22
const BOT_DANGER_MIN = 0.05
const BOT_REACT_KINDS = 3
const BOT_REACT_STEP = 0.06
const BOT_MISS_CHANCE = 0.15
const HASH_MUL_X = 12.9898
const HASH_MUL_Y = 78.233
const HASH_MUL_ID = 37.719
const HASH_SCALE = 43758.5453
const BOT_CENTER_PULL = 0.3
const BOT_HOME_RADIUS = 60
const BOT_HOME_SQUASH = 0.55
const BOT_STOP = 4

const ASTRO = [
  '...####...',
  '..######..',
  '.##wwww##.',
  '.#wwkkww#.',
  '.##wwww##.',
  '..######..',
  '.########.',
  '##.####.##',
  '...#..#...',
  '..##..##..',
]

const GHOST = [
  '...####...',
  '..######..',
  '.########.',
  '.#ww##ww#.',
  '.#wk##wk#.',
  '.########.',
  '.########.',
  '.########.',
  '.##.##.##.',
  '.#..#..#..',
]

const SHIELD_ICON = [
  '.yyyyy.',
  'yywwwyy',
  'ywyyywy',
  'yyyyyyy',
  '.yyyyy.',
  '..yyy..',
  '...y...',
]

function playLeft(a) {
  return EDGE_MARGIN + ASTRO_HALF
}

function playRight(a) {
  return a.W - EDGE_MARGIN - ASTRO_HALF
}

function playTop(a) {
  return a.top + EDGE_MARGIN + ASTRO_HALF
}

function playBottom(a) {
  return a.H - EDGE_MARGIN - ASTRO_HALF
}

function centerX(a) {
  return a.W / 2
}

function centerY(a) {
  return a.top + (a.H - a.top) / 2
}

function tierAt(a) {
  return Math.min(MAX_TIER, 1 + Math.floor(a.t / TIER_SECONDS))
}

// Départs sur un cercle tourné au hasard d'un seul tirage : personne n'est avantagé (B3).
function makeAstro(a, p, offset) {
  const angle = offset + (p.id * Math.PI * 2) / Math.max(1, a.players.length)
  const radius = a.players.length > 1 ? START_RADIUS : 0
  return {
    x: centerX(a) + Math.cos(angle) * radius,
    y: centerY(a) + Math.sin(angle) * radius,
    ghost: false,
    shield: false,
    invuln: 0,
    revive: 0,
    falls: 0,
    faceLeft: Math.cos(angle) > 0,
  }
}

function initState(a) {
  const offset = a.rand() * Math.PI * 2
  return {
    astros: a.players.map(function (p) {
      return makeAstro(a, p, offset)
    }),
    meteors: [],
    craters: [],
    bonus: null,
    nextSalvo: FIRST_SALVO_AT,
    nextBonus: SHIELD_FIRST_AT,
    tier: 0,
    tierT: 0,
    recordT: 0,
    recordDone: false,
    lastTick: -1,
    told: false,
    over: false,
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
    a.tell(p, 'STICK = ESQUIVER')
  })
}

function livingIds(s, a) {
  return a.players
    .filter(function (p) {
      return !s.astros[p.id].ghost
    })
    .map(function (p) {
      return p.id
    })
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale }
}

// Filet de sécurité (E12) : personne ne quitte la zone utile, fantômes compris.
function confine(a, f) {
  f.x = a.clamp(f.x, playLeft(a), playRight(a))
  f.y = a.clamp(f.y, playTop(a), playBottom(a))
}

// Un joueur parti reste immobile là où il était (B7) : la pluie finit par le toucher, la partie ne bloque pas.
function moveAstro(a, f, p) {
  f.invuln = Math.max(0, f.invuln - a.dt)
  if (!a.connected(p)) return
  const stick = readStick(a, p)
  const speed = f.ghost ? GHOST_SPEED : MOVE_SPEED
  f.x += stick.x * speed * a.dt
  f.y += stick.y * speed * a.dt
  if (stick.x !== 0) f.faceLeft = stick.x < 0
  confine(a, f)
}

// Option « Densité » : 1 espace les salves de 30 %, 5 les resserre d'autant.
function densityFactor(a) {
  return 1 + (DENSITY_MID - a.opt.density) * DENSITY_STEP
}

// Plus il reste de vivants, plus la salve est fournie : à 8 joueurs le ciel reste aussi menaçant qu'en solo (B10).
function salvoSize(s, a) {
  const base = SALVO_BY_TIER[a.clamp(s.tier, 1, SALVO_BY_TIER.length) - 1]
  return base + Math.floor(livingIds(s, a).length / PLAYERS_PER_EXTRA)
}

function farFromPlayers(s, a, x, y, clearance) {
  return s.astros.every(function (f) {
    return f.ghost || a.dist(f.x, f.y, x, y) >= clearance
  })
}

// 50 essais au plus (I8) ; sans place sûre, la salve compte un météore de moins plutôt qu'un tir injuste.
function freeSpot(s, a, clearance) {
  for (let k = 0; k < PLACE_TRIES; k++) {
    const x = a.lerp(EDGE_MARGIN, a.W - EDGE_MARGIN, a.rand())
    const y = a.lerp(a.top + EDGE_MARGIN, a.H - EDGE_MARGIN, a.rand())
    if (clearance <= 0 || farFromPlayers(s, a, x, y, clearance)) return { x: x, y: y }
  }
  return null
}

// Un tir visé tombe sur un vivant tiré au sort : rester immobile finit toujours mal (P2).
function aimedSpot(s, a) {
  const living = livingIds(s, a)
  if (living.length === 0) return null
  const f = s.astros[a.pick(living)]
  return {
    x: f.x + (a.rand() * 2 - 1) * AIM_JITTER,
    y: f.y + (a.rand() * 2 - 1) * AIM_JITTER,
  }
}

function addMeteor(s, a, spot, big) {
  if (spot === null || s.meteors.length >= MAX_METEORS) return
  const warn = a.ramp(WARN_START, WARN_END) + (big ? BIG_EXTRA_WARN : 0)
  s.meteors.push({ x: spot.x, y: spot.y, r: big ? RADIUS_BIG : RADIUS_SMALL, warn: warn, left: warn })
}

// Les tirs visés suivent le nombre de vivants : chacun est menacé autant en solo qu'à 8 (B10, P2).
function aimedCount(s, a) {
  if (a.t < WARMUP_SECONDS) return 0
  const perPlayer = AIM_PER_PLAYER + AIM_PER_TIER * (Math.max(1, s.tier) - 1)
  return Math.floor(livingIds(s, a).length * perPlayer + a.rand())
}

function spawnSalvo(s, a) {
  const warm = a.t < WARMUP_SECONDS
  const aimed = aimedCount(s, a)
  const count = Math.max(salvoSize(s, a), aimed)
  for (let i = 0; i < count; i++) {
    const big = s.tier >= BIG_FROM_TIER && a.rand() < BIG_SHARE
    const radius = big ? RADIUS_BIG : RADIUS_SMALL
    addMeteor(s, a, i < aimed ? aimedSpot(s, a) : freeSpot(s, a, warm ? WARMUP_CLEARANCE + radius : 0), big)
  }
}

// a.ramp resserre les salves au fil de la partie, les paliers ajoutent des météores par salve.
function updateSpawns(s, a) {
  if (a.t < s.nextSalvo) return
  spawnSalvo(s, a)
  s.nextSalvo = a.t + a.ramp(INTERVAL_START, INTERVAL_END) * densityFactor(a)
}

function addCrater(s, x, y, r) {
  s.craters.push({ x: x, y: y, r: r, age: 0 })
  if (s.craters.length > MAX_CRATERS) s.craters.shift()
}

function ageCraters(s, a) {
  s.craters.forEach(function (c) {
    c.age += a.dt
  })
  s.craters = s.craters.filter(function (c) {
    return c.age < CRATER_SECONDS
  })
}

function turnGhost(s, a, f, p) {
  f.ghost = true
  f.shield = false
  f.revive = 0
  f.falls += 1
  playSfx(s, a, 'lose')
  a.burst(f.x, f.y, p.color, BURST_GHOST)
  a.rumble(p, RUMBLE_GHOST_MS)
  a.tell(p, 'VA TOUCHER UN AMI')
  const last = livingIds(s, a).length === 0
  a.shake(last ? SHAKE_LAST : SHAKE_GHOST, last ? SHAKE_LAST_SECONDS : SHAKE_GHOST_SECONDS)
}

function breakShield(s, a, f, p) {
  f.shield = false
  f.invuln = SHIELD_BREAK_INVULN
  playSfx(s, a, 'hit')
  a.burst(f.x, f.y, 'yellow', BURST_SHIELD)
  a.rumble(p, RUMBLE_SHIELD_MS)
  a.tell(p, 'BOUCLIER PERDU')
}

// NOTE 2026-11 : avant 5 s, un impact ne blesse personne. Les premiers météores tombent loin des joueurs ;
// cette grâce couvre celui qui marche dedans, pour que la partie ne finisse jamais pendant l'échauffement (D3).
function strikeAstro(s, a, m, p) {
  const f = s.astros[p.id]
  if (f.ghost || f.invuln > 0 || a.t < WARMUP_SECONDS) return
  if (a.dist(f.x, f.y, m.x, m.y) >= m.r + HIT_RADIUS) return
  if (f.shield) breakShield(s, a, f, p)
  else turnGhost(s, a, f, p)
}

function impact(s, a, m) {
  playSfx(s, a, 'boom')
  a.burst(m.x, m.y, 'orange', BURST_IMPACT)
  a.shake(SHAKE_IMPACT, SHAKE_IMPACT_SECONDS)
  addCrater(s, m.x, m.y, m.r)
  a.players.forEach(function (p) {
    strikeAstro(s, a, m, p)
  })
}

function updateMeteors(s, a) {
  s.meteors.forEach(function (m) {
    m.left -= a.dt
  })
  const landed = s.meteors.filter(function (m) {
    return m.left <= 0
  })
  s.meteors = s.meteors.filter(function (m) {
    return m.left > 0
  })
  landed.forEach(function (m) {
    impact(s, a, m)
  })
}

function pickBonus(s, a) {
  const b = s.bonus
  const taker = a.players.filter(function (p) {
    const f = s.astros[p.id]
    return !f.ghost && !f.shield && a.dist(f.x, f.y, b.x, b.y) < SHIELD_PICK_RADIUS
  })[0]
  if (taker === undefined) return
  s.astros[taker.id].shield = true
  s.bonus = null
  playSfx(s, a, 'power')
  a.burst(b.x, b.y, 'yellow', BURST_SHIELD)
  a.popup(b.x, b.y - POPUP_RISE, 'BOUCLIER', 'yellow')
  a.tell(taker, 'BOUCLIER !')
}

// Le bouclier tombe loin de tous les joueurs, chaque fois ailleurs (E9) ; sans place libre, on attend le suivant.
function updateBonus(s, a) {
  if (s.bonus !== null) {
    s.bonus.age += a.dt
    if (s.bonus.age >= SHIELD_LIFE) s.bonus = null
    else pickBonus(s, a)
    return
  }
  if (!a.opt.shields || a.t < s.nextBonus) return
  s.nextBonus = a.t + SHIELD_EVERY
  const spot = freeSpot(s, a, SHIELD_CLEARANCE)
  if (spot === null) return
  s.bonus = { x: spot.x, y: spot.y, age: 0 }
  playSfx(s, a, 'blip')
}

function touchedByLiving(s, a, f) {
  return s.astros.some(function (o) {
    return !o.ghost && a.dist(o.x, o.y, f.x, f.y) < REVIVE_REACH
  })
}

function reviveNeed(f) {
  return Math.min(REVIVE_MAX, REVIVE_SECONDS + REVIVE_PER_FALL * Math.max(0, f.falls - 1))
}

// Ranimer est un geste voulu : la jauge sous le fantôme monte au contact et redescend, plus vite, sans lui.
function updateRevive(s, a, p) {
  const f = s.astros[p.id]
  if (!f.ghost) return
  f.revive = touchedByLiving(s, a, f) ? f.revive + a.dt : Math.max(0, f.revive - a.dt * REVIVE_DECAY)
  if (f.revive < reviveNeed(f)) return
  f.ghost = false
  f.revive = 0
  f.invuln = REVIVE_INVULN
  playSfx(s, a, 'power')
  a.burst(f.x, f.y, p.color, BURST_REVIVE)
  a.popup(f.x, f.y - POPUP_RISE, 'DE RETOUR', p.color)
  a.rumble(p, RUMBLE_REVIVE_MS)
  a.tell(p, 'DE RETOUR !')
}

function teamScore(a) {
  return a.players.reduce(function (sum, p) {
    return sum + a.score(p)
  }, 0)
}

// Le score est le temps tenu : chaque seconde en vie rapporte un point à son astronaute (P7) ;
// ranimer un ami fait donc monter le score de l'équipe.
function awardSeconds(s, a) {
  if (a.frame === 0 || a.frame % POINT_FRAMES !== 0) return
  a.players.forEach(function (p) {
    if (!s.astros[p.id].ghost) a.addScore(p, 1)
  })
}

// Chaque palier s'annonce (texte, son, secousse) et pousse la musique : la difficulté monte et se voit venir (P7).
function updateTier(s, a) {
  s.tierT = Math.max(0, s.tierT - a.dt)
  const tier = tierAt(a)
  if (tier === s.tier) return
  const first = s.tier === 0
  s.tier = tier
  a.intensity((tier - 1) / (MAX_TIER - 1))
  if (first) return
  s.tierT = TIER_TEXT_SECONDS
  playSfx(s, a, 'power')
  a.shake(SHAKE_TIER, SHAKE_TIER_SECONDS)
}

// Le record du jeu (a.best) se compare au score de l'équipe, la somme des scores (SPEC §14).
function updateRecord(s, a) {
  s.recordT = Math.max(0, s.recordT - a.dt)
  if (s.recordDone || !(a.best > 0) || teamScore(a) <= a.best) return
  s.recordDone = true
  s.recordT = RECORD_TEXT_SECONDS
  playSfx(s, a, 'coin')
}

function updateLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  playSfx(s, a, 'blip')
}

// Plus personne en vie : tous sortent de la partie, a.alive() se vide et le SDK la termine (SPEC §14).
function checkEnd(s, a) {
  if (s.over || livingIds(s, a).length > 0) return
  s.over = true
  a.players.forEach(function (p) {
    a.eliminate(p)
  })
}

function updateRound(s, a) {
  if (s.over) return
  tellControls(s, a)
  updateTier(s, a)
  a.players.forEach(function (p) {
    moveAstro(a, s.astros[p.id], p)
  })
  updateSpawns(s, a)
  updateMeteors(s, a)
  ageCraters(s, a)
  updateBonus(s, a)
  a.players.forEach(function (p) {
    updateRevive(s, a, p)
  })
  awardSeconds(s, a)
  updateRecord(s, a)
  updateLastSeconds(s, a)
  checkEnd(s, a)
}

// Le ciel scintille d'une image à l'autre sans rien stocker : tout se déduit de a.frame (A8).
function drawSky(g, a) {
  const spanX = a.W - 2 * EDGE_MARGIN
  const spanY = a.H - a.top - 2 * EDGE_MARGIN
  for (let i = 0; i < STAR_COUNT; i++) {
    const x = EDGE_MARGIN + Math.round((i * STAR_MUL_X) % spanX)
    const y = a.top + EDGE_MARGIN + Math.round((i * STAR_MUL_Y) % spanY)
    const lit = (a.frame + i * STAR_PHASE) % TWINKLE_FRAMES < TWINKLE_FRAMES / 2
    g.rect(x, y, 1, 1, lit ? 'white' : 'gray')
  }
}

// Le nom de la base, peint en grand au sol, se lit sans gêner (J4 : passé tel quel à g.text).
function drawDecor(g, a) {
  g.alpha(DECOR_ALPHA)
  DECOR_CRATERS.forEach(function (c) {
    g.ring(c[0], c[1], c[2], 'gray')
    g.ring(c[0] + 1, c[1] + 1, Math.max(1, c[2] - DECOR_INNER), 'gray')
  })
  g.alpha(BASE_ALPHA)
  const base = String(a.opt.base)
  if (base.length > 0) g.text(base, Math.round(centerX(a)), Math.round(centerY(a)) - BASE_RISE, 'blue', { size: 3, align: 'center' })
  g.alpha(1)
}

function drawCraters(s, g, a) {
  s.craters.forEach(function (c) {
    const x = Math.round(c.x)
    const y = Math.round(c.y)
    const core = Math.max(1, Math.round(c.r * CRATER_CORE))
    g.alpha(CRATER_ALPHA * (1 - c.age / CRATER_SECONDS))
    g.circle(x, y, core, 'black')
    g.ring(x, y, core, 'gray')
    if (c.age < FLASH_SECONDS) {
      const k = c.age / FLASH_SECONDS
      g.alpha(1 - k)
      g.circle(x, y, Math.round(c.r * (FLASH_FROM + k)), 'orange')
      g.circle(x, y, Math.max(1, Math.round(c.r * FLASH_CORE)), 'white')
    }
  })
  g.alpha(1)
}

function fallProgress(m) {
  return m.warn > 0 ? Math.min(1, Math.max(0, 1 - m.left / m.warn)) : 1
}

// Zone d'impact au sol : rouge qui se remplit, contour qui clignote en blanc juste avant l'impact (E11).
function drawZone(g, a, m) {
  const k = fallProgress(m)
  const x = Math.round(m.x)
  const y = Math.round(m.y)
  g.alpha(ZONE_ALPHA + k * ZONE_ALPHA_GROW)
  g.circle(x, y, m.r, 'red')
  g.alpha(1)
  const urgent = k >= URGENT_FROM && Math.floor(a.t * URGENT_BLINK_RATE) % 2 === 0
  g.ring(x, y, m.r, urgent ? 'white' : 'red')
  g.ring(x, y, Math.max(1, Math.round(m.r * k)), 'orange')
}

function meteorAt(m, k) {
  return { x: m.x + FALL_DX * (1 - k), y: m.y - FALL_DY * (1 - k) }
}

// Le météore descend en diagonale vers sa zone : on voit d'où il vient et quand il touche.
function drawMeteor(g, a, m) {
  const k = fallProgress(m)
  const size = m.r === RADIUS_BIG ? METEOR_SIZE_BIG : METEOR_SIZE_SMALL
  for (let j = TRAIL_DOTS; j >= 1; j--) {
    const q = meteorAt(m, Math.max(0, k - j * TRAIL_STEP))
    g.alpha(TRAIL_ALPHA - j * TRAIL_FADE)
    g.circle(Math.round(q.x), Math.round(q.y), Math.max(1, size - Math.floor(j / 2)), j > 2 ? 'red' : 'orange')
  }
  g.alpha(1)
  const head = meteorAt(m, k)
  g.circle(Math.round(head.x), Math.round(head.y), size, 'orange')
  g.circle(Math.round(head.x) - 1, Math.round(head.y) + 1, Math.max(1, size - 2), 'white')
}

// Le bouclier à prendre palpite en jaune (F7 : bon à prendre) et clignote ses deux dernières secondes.
function drawBonus(s, g, a) {
  const b = s.bonus
  if (b === null) return
  if (SHIELD_LIFE - b.age < SHIELD_BLINK_FROM && Math.floor(b.age / BLINK_SECONDS) % 2 === 0) return
  const pulse = a.frame % BONUS_PULSE_FRAMES < BONUS_PULSE_FRAMES / 2 ? 1 : 0
  g.glow(true)
  g.ring(Math.round(b.x), Math.round(b.y), SHIELD_RING + pulse, 'yellow')
  g.glow(false)
  g.sprite(SHIELD_ICON, Math.round(b.x - SHIELD_ICON[0].length / 2), Math.round(b.y - SHIELD_ICON.length / 2))
}

// Le palier en cours et la jauge du suivant, en bas de l'écran : on voit venir la hausse (P7).
function drawTierBar(s, g, a) {
  const tier = Math.max(1, s.tier)
  const fill = tier >= MAX_TIER ? 1 : (a.t % TIER_SECONDS) / TIER_SECONDS
  const x = EDGE_MARGIN + TIER_LABEL_W
  const w = a.W - x - EDGE_MARGIN
  g.alpha(LABEL_ALPHA)
  g.text('PALIER ' + tier, EDGE_MARGIN, a.H - TIER_LABEL_DROP, 'white')
  g.rect(x, a.H - TIER_BAR_DROP, w, TIER_BAR_HEIGHT, 'panel')
  g.rect(x, a.H - TIER_BAR_DROP, Math.round(w * fill), TIER_BAR_HEIGHT, 'cyan')
  g.alpha(1)
}

function drawReviveBar(g, a, f, p) {
  if (f.revive <= 0) return
  const x = Math.round(f.x - BAR_WIDTH / 2)
  const y = Math.min(a.H - EDGE_MARGIN, Math.round(f.y + ASTRO_HALF + 3))
  g.rect(x, y, BAR_WIDTH, 2, 'bg')
  g.rect(x, y, Math.round(BAR_WIDTH * Math.min(1, f.revive / reviveNeed(f))), 2, p.color)
}

// Un fantôme garde sa couleur, en transparence et qui flotte : on sait qui ranimer (B4, B8).
function drawGhost(s, g, a, p) {
  const f = s.astros[p.id]
  const bob = (a.frame + p.id * GHOST_PHASE) % GHOST_BOB_FRAMES < GHOST_BOB_FRAMES / 2 ? 0 : -1
  g.alpha(GHOST_ALPHA)
  g.sprite(GHOST, Math.round(f.x - GHOST[0].length / 2), Math.round(f.y - GHOST.length / 2) + bob, { color: p.color, flipX: f.faceLeft })
  g.alpha(1)
  drawReviveBar(g, a, f, p)
}

function drawLiving(s, g, a, p) {
  const f = s.astros[p.id]
  if (f.shield) {
    g.glow(true)
    g.ring(Math.round(f.x), Math.round(f.y), SHIELD_RING, 'yellow')
    g.glow(false)
  }
  // Retour en jeu : 1,5 s de clignotement, le temps où rien ne peut le toucher (E8).
  if (f.invuln > 0 && Math.floor(f.invuln / BLINK_SECONDS) % 2 === 0) return
  g.alpha(a.connected(p) ? 1 : DISCONNECTED_ALPHA)
  g.sprite(ASTRO, Math.round(f.x - ASTRO[0].length / 2), Math.round(f.y - ASTRO.length / 2), { color: p.color, flipX: f.faceLeft })
  g.alpha(1)
}

function tagWidth(p) {
  return p.name.length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Le pseudo suit chaque astronaute, fantôme compris, et monte d'un cran quand le groupe se serre (B6, L4).
function tagSlots(s, a) {
  const placed = []
  a.players.forEach(function (p) {
    const f = s.astros[p.id]
    const half = tagWidth(p) / 2 + EDGE_MARGIN
    const x = a.clamp(f.x, half, a.W - half)
    let y = f.y - ASTRO_HALF - TAG_RISE
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    if (y < a.top + TAG_LINE) y = f.y + ASTRO_HALF + TAG_BELOW
    placed.push({ p: p, x: x, y: y })
  })
  return placed
}

function drawTags(s, g, a) {
  tagSlots(s, a).forEach(function (t) {
    g.tag(t.p, Math.round(t.x), Math.round(t.y))
  })
}

// Un message à la fois, au centre, sous le nom de la base : palier, record battu, dernières secondes (D7).
function drawMessages(s, g, a) {
  const x = Math.round(centerX(a))
  const y = Math.round(centerY(a)) + MID_TEXT_DROP
  if (s.tierT > 0) {
    g.glow(true)
    g.text('PALIER ' + s.tier, x, y, 'white', { size: 2, align: 'center' })
    g.glow(false)
  } else if (s.recordT > 0) {
    g.text('RECORD BATTU !', x, y, 'yellow', { size: 2, align: 'center' })
  } else if (a.timeLeft <= LAST_SECONDS) {
    g.text('TENEZ BON !', x, y, 'white', { size: 2, align: 'center' })
  }
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawSky(g, a)
  drawDecor(g, a)
  drawCraters(s, g, a)
  s.meteors.forEach(function (m) {
    drawZone(g, a, m)
  })
  drawBonus(s, g, a)
  drawTierBar(s, g, a)
  // Fantômes d'abord : un vivant passe toujours devant eux.
  a.players.forEach(function (p) {
    if (s.astros[p.id].ghost) drawGhost(s, g, a, p)
  })
  a.players.forEach(function (p) {
    if (!s.astros[p.id].ghost) drawLiving(s, g, a, p)
  })
  s.meteors.forEach(function (m) {
    drawMeteor(g, a, m)
  })
  drawTags(s, g, a)
  drawMessages(s, g, a)
}

// Le robot ne voit un météore qu'après un temps de réaction, un peu différent d'un robot à l'autre.
function botReact(p) {
  return BOT_REACT_SECONDS + (p.id % BOT_REACT_KINDS) * BOT_REACT_STEP
}

// Fuite : chaque zone vue repousse, plus fort près de son centre et quand l'impact approche ;
// un léger rappel vers le centre évite de se faire acculer dans un coin.
// Pseudo-hasard pur (météore, robot) : le robot rate parfois une zone, comme un joueur distrait.
// Sans cela il tiendrait toujours jusqu'au bout ; il ne modifie ni s ni le hasard du jeu.
function botSees(m, p) {
  const noise = Math.sin(m.x * HASH_MUL_X + m.y * HASH_MUL_Y + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise) >= BOT_MISS_CHANCE
}

function dangerPush(s, a, f, p) {
  let x = 0
  let y = 0
  s.meteors.forEach(function (m) {
    if (m.warn - m.left < botReact(p) || !botSees(m, p)) return
    const dx = f.x - m.x
    const dy = f.y - m.y
    const d = Math.sqrt(dx * dx + dy * dy)
    const reach = m.r + HIT_RADIUS + BOT_MARGIN
    if (d >= reach) return
    const weight = (1 - d / reach) * (1 + fallProgress(m))
    x += (d > 0.001 ? dx / d : 1) * weight
    y += (d > 0.001 ? dy / d : 0) * weight
  })
  if (x === 0 && y === 0) return { x: 0, y: 0 }
  const toCenter = headTo(f, centerX(a), centerY(a), BOT_WALL)
  return { x: x + toCenter.x * BOT_CENTER_PULL, y: y + toCenter.y * BOT_CENTER_PULL }
}

function nearestAstro(s, a, f, wantGhost) {
  let best = null
  let bestDist = Infinity
  s.astros.forEach(function (o) {
    if (o === f || o.ghost !== wantGhost) return
    const d = a.dist(f.x, f.y, o.x, o.y)
    if (d < bestDist) {
      best = o
      bestDist = d
    }
  })
  return best
}

// Priorités : un fantôme va vers le vivant le plus proche ; un vivant ranime, puis va chercher le bouclier,
// sinon garde sa place autour du centre.
function botGoal(s, a, p, f) {
  if (f.ghost) return nearestAstro(s, a, f, false)
  const ghost = nearestAstro(s, a, f, true)
  if (ghost !== null) return ghost
  if (s.bonus !== null && !f.shield) return s.bonus
  const angle = (p.id * Math.PI * 2) / Math.max(1, a.players.length)
  return { x: centerX(a) + Math.cos(angle) * BOT_HOME_RADIUS, y: centerY(a) + Math.sin(angle) * BOT_HOME_RADIUS * BOT_HOME_SQUASH }
}

function headTo(f, tx, ty, stopAt) {
  const dx = tx - f.x
  const dy = ty - f.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < stopAt || d < 0.001) return { x: 0, y: 0 }
  return { x: dx / d, y: dy / d }
}

function botInput(s, p, a) {
  const f = s.astros[p.id]
  if (!f.ghost) {
    const flee = dangerPush(s, a, f, p)
    const norm = Math.sqrt(flee.x * flee.x + flee.y * flee.y)
    if (norm > BOT_DANGER_MIN) return { x: flee.x / norm, y: flee.y / norm }
  }
  const goal = botGoal(s, a, p, f)
  if (goal === null) return { x: 0, y: 0 }
  return headTo(f, goal.x, goal.y, BOT_STOP)
}

Arcadian.game({
  title: 'Pluie de Météores',
  tagline: 'Esquive la pluie de météores et ranime tes amis touchés',
  players: { min: 1, max: 8 },
  controls: 'stick',
  duration: 300,
  genre: ['reflexe', 'cooperation'],
  tags: ['meteores', 'espace', 'esquive', 'fantomes', 'record'],
  // NOTE 2026-11 : fiche du jeu (SPEC §18). Une seule légende pour la zone de direction (S4) : « Esquiver » redit le
  // a.tell de tellControls (C5) ; ranimer un ami passe par le même joystick, d'où la première astuce. Le conseil du
  // bouclier suppose l'option `shields`, cochée par défaut : un texte littéral ne peut pas la lire (S2).
  howto: {
    aim: 'Tiens le plus longtemps avec ton équipe et bats le record',
    pad: { stick: 'Esquiver' },
    tips: [
      'Touché, tu deviens fantôme : un ami te ranime à son contact',
      'Ramasse le bouclier jaune : il encaisse un météore',
    ],
  },
  format: 'survival',
  goal: 'coop',
  style: 'cosmos',
  music: 'tension',
  options: {
    base: { label: 'Nom de la base', type: 'text', max: 12, default: 'BASE 7' },
    density: { label: 'Densité', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
    shields: { label: 'Boucliers', type: 'toggle', default: true, labels: { true: 'Avec boucliers', false: 'Sans boucliers' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
