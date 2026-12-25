// Micro Folies : jeu officiel Arcadian, cabaret de défis éclair pour 1 à 8 joueurs.
// Rôle : un mot géant dit quoi faire, chacun a quelques secondes pour réussir le défi, une réussite vaut un point ;
//   ça accélère tous les quatre défis et la finale compte triple.
// Contrat : sdk/SPEC.md (règles A à T, temps réel, v1.6 : a.announce, a.award, a.sfx avec step) ; le pseudo suit
//   chaque Zigoto, et le viseur au stand de tir (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans s ; hasard par a.rand() seulement ;
//   draw et bot ne font que lire.
// Testé par : npm run validate -- sdk/games/micro-folies.js ; npm run shots -- micro-folies ; scripts/test-sdk.js.

// Défis, dans l'ordre des numéros de genre de défi (s.kind). end : 'survive' réussi si jamais raté,
// 'achieve' réussi seulement par l'exploit, 'final' jugé sur la position au coup de sifflet.
const KINDS = [
  { word: 'ESQUIVEZ !', end: 'survive', duel: false, title: "AS DE L'ESQUIVE" },
  { word: 'TAPEZ VITE !', end: 'achieve', duel: false, title: "POUCE D'ACIER" },
  { word: 'STOP AU ROUGE', end: 'achieve', duel: false, title: 'ROI DU FEU ROUGE' },
  { word: 'VISEZ !', end: 'achieve', duel: false, title: 'OEIL DE LYNX' },
  { word: 'COUREZ !', end: 'achieve', duel: false, title: 'PIEDS DE FEU' },
  { word: 'FIGEZ-VOUS !', end: 'survive', duel: false, title: 'STATUE VIVANTE' },
  { word: 'ATTRAPEZ !', end: 'achieve', duel: false, title: 'CROQUE CROISSANT' },
  { word: 'SAUTEZ !', end: 'survive', duel: false, title: 'AS DU SAUT' },
  { word: 'POUSSEZ !', end: 'final', duel: true, title: 'PIRATE DU RADEAU' },
  { word: 'CACHEZ-VOUS !', end: 'final', duel: false, title: 'PRO DE LA CACHE' },
  { word: 'VOLEZ UN CHAPEAU', end: 'final', duel: true, title: 'CHAPELIER FOU' },
  { word: 'LÂCHEZ PILE !', end: 'achieve', duel: false, title: 'MAÎTRE BOULANGER' },
  { word: 'FUYEZ !', end: 'survive', duel: false, title: 'ANTI CITROUILLE' },
  { word: "SUR L'ÉTOILE", end: 'final', duel: false, title: 'ÉTOILE FILANTE' },
]
const DODGE = 0
const MASH = 1
const REDLIGHT = 2
const AIM = 3
const RACE = 4
const FREEZE = 5
const CATCH = 6
const JUMP = 7
const PUSH = 8
const HIDE = 9
const HATS = 10
const GAUGE = 11
const FLEE = 12
const TILES = 13

// Ambiances tirées à chaque manche (T10), annoncées au lever de rideau.
const MOODS = [
  { text: 'TEMPS CALME', color: 'cyan' },
  { text: 'GRAND VENT', color: 'white' },
  { text: 'SOL GLISSANT', color: 'blue' },
  { text: 'GÉANTS !', color: 'purple' },
]
const MOOD_WIND = 1
const MOOD_ICE = 2
const MOOD_GIANT = 3
const WIND_SPEED = 14
// Sur la glace, 63 % de la vitesse voulue en 0,15 s : on glisse sans perdre la réponse au premier pas (C9).
const ICE_GRIP_SECONDS = 0.15

// Déroulé : 12 défis en trois paliers de quatre, puis la finale. Environ 81 s, sous les 85 du chrono.
const CHALLENGES = 12
const TIER_SIZE = 4
const INTRO_SECONDS = 1.6
const CARD_SECONDS = [1.2, 1.0, 1.0]
const PLAY_SECONDS = [5.0, 4.2, 3.6]
const RESULT_SECONDS = [0.7, 0.6, 0.6]
const FINALE_CARD_SECONDS = 1.4
const FINALE_PLAY_SECONDS = 5.0
const FINALE_RESULT_SECONDS = 1.2
const FINALE_POINTS = 3
const FINALE_TIER = 2
const MUSIC_BY_TIER = [0.4, 0.6, 0.8]
const MUSIC_FINALE = 1
const LAST_TICKS = 5
// D7 : 10 dernières secondes comptées sur la fin prévue (vers 81 s), pas sur le chrono du SDK (85 s).
const LAST_SECONDS = 10
const STAR_FROM = 4
const LEAD_MIN_SCORE = 1

// Zigotos : rayon selon l'effectif et l'ambiance (B10), vitesse, poussée de A.
const RADIUS = 6
const RADIUS_GIANT = 8
const RADIUS_GIANT_CROWD = 7
const CROWD_FROM = 7
const MOVE_SPEED = 72
const DEAD_ZONE = 0.2
const SHOVE_SECONDS = 0.18
const SHOVE_SPEED = 190
const SHOVE_COOLDOWN = 0.9
const SHOVE_FORCE = 150
const KNOCK_FRICTION = 5
const DENY_SECONDS = 0.2
const FIELD_TOP = 36
const FIELD_BOTTOM = 172
const EDGE = 4
const SQUASH_SECONDS = 0.5

// ESQUIVEZ : un pot tombe d'un balcon, son ombre grandit 0,6 s avant l'impact (E11).
const POT_WARN_SECONDS = 0.6
const POT_RADIUS = 9
const POT_EVERY = [0.55, 0.45, 0.38]
const POT_EVERY_CROWD = 0.75
const POT_AIM_SHARE = 0.6
const POT_JITTER = 14
const POT_FIRST_SECONDS = 0.4
// TAPEZ VITE : appuis pour gonfler le ballon, selon le palier ; le premier gagne un point de plus.
const PUMPS = [14, 13, 12]
// Gonflé, le ballon s'envole (px/s) : la réussite se voit de loin (F12).
const BALLOON_RISE = 70
const BALLOON_FULL = 17
// STOP AU ROUGE : feu vert, orange d'avertissement, rouge ; 0,4 s de grâce après le passage au rouge (C11).
const LIGHT_GREEN = [0.9, 1.4]
const LIGHT_ORANGE = 0.5
const LIGHT_RED = [0.7, 1.0]
const LIGHT_GRACE = 0.4
const TRACK_START = 24
const TRACK_END = 290
const GREEN_SHARE = 0.55
// VISEZ : viseur au stick, un seul tir ; chaussettes qui rebondissent dans le stand.
const SIGHT_SPEED = 150
const SOCK_RADIUS = 7
const SOCK_SPEED = [45, 60, 72]
const SOCK_EXTRA = 2
const SHOT_SECONDS = 0.3
// COUREZ : flaques qui ralentissent ; les trois premiers arrivés gagnent un point de plus.
const RACE_SPEED_SHARE = 0.62
const PUDDLES = 5
const PUDDLE_SLOW = 0.45
const PUDDLE_W = 26
const PUDDLE_H = 12
const PODIUM_BONUS = 3
// FIGEZ-VOUS : 0,4 s de grâce au départ, puis le moindre geste se voit.
const FREEZE_GRACE = 0.4
const FEATHERS = 4
// ATTRAPEZ : un croissant pour deux joueurs, chute de 1,1 s avec son ombre ; ramassé au sol si personne au-dessous.
const CROISSANT_FALL = 1.1
const CROISSANT_REACH = 11
const CROISSANT_FIRST = 0.3
const CROISSANT_SPREAD = 0.55
const CROISSANT_GROUND = 1.2
// SAUTEZ : la corde passe toutes les ROPE_PERIOD s ; un saut tient JUMP_SECONDS en l'air (fenêtre de 0,45 s).
const ROPE_PERIOD = [1.25, 1.1, 0.95]
const ROPE_FIRST = 0.9
const ROPE_DANGER = 0.1
const JUMP_SECONDS = 0.55
const JUMP_HEIGHT = 12
// Mamies au bord, corde entre elles : les Zigotos s'alignent entre les deux, jamais derrière.
const ROPE_POST_X = 30
const ROPE_END_X = 36
const JUMP_LINE_X = 54
// POUSSEZ : radeau elliptique ; A pousse le voisin.
const RAFT_RX = 74
const RAFT_RY = 40
const RAFT_SWAY = 6
// CACHEZ-VOUS : l'œil s'ouvre 1 s avant de flasher ; une caisse ne cache qu'un Zigoto.
const EYE_WARN = 1.0
const CRATE_SHARE = 0.75
const CRATE_W = 22
const CRATE_H = 18
// VOLEZ UN CHAPEAU : la moitié est coiffée ; après un vol, le voleur est intouchable un moment.
const STEAL_SHIELD = 0.8
const STEAL_REACH = 13
// LÂCHEZ PILE : la jauge se remplit en GAUGE_FILL s (maintien de moins de 2 s, C12) ; zone verte de 0,36 s au moins.
const GAUGE_FILL = 1.6
const GAUGE_ZONE = [0.3, 0.26, 0.225]
const GAUGE_ZONE_LO = 0.45
const GAUGE_ZONE_HI = 0.8
// FUYEZ : citrouille annoncée par une flèche, puis lancée vers le Zigoto le plus proche.
const PUMPKIN_RADIUS = 9
const PUMPKIN_WARN = 0.6
const PUMPKIN_SPEED = [52, 58, 64]
const PUMPKIN_ACCEL = 3
const PUMPKIN_RETARGET = 0.5
const PUMPKIN_CROWD = 5
// SUR L'ÉTOILE : dalles en grille ; les étoiles changent de place, en clignotant 0,6 s avant (E11).
const TILE_COLS = 7
const TILE_ROWS = 4
const TILE_SWAPS = 2
const TILE_WARN = 0.6
const TILE_LAST = 1.3

// Retours : gerbes, secousses, vibrations, sons (6 par seconde au plus, H2).
const BURST_OK = 12
const BURST_FAIL = 10
const BURST_SMALL = 5
const SHAKE_FAIL = 2
const SHAKE_SECONDS = 0.15
const RUMBLE_OK_MS = 80
const RUMBLE_FAIL_MS = 220
const POPUP_RISE = 10
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const STEP_MAX = 12
const MAX_OBJS = 60

// Titres de fin (E15) : attribués dans cet ordre, chacun au meilleur joueur qui n'a encore rien, au seuil atteint.
// Ensuite, chacun reçoit le titre du défi qu'il a le mieux réussi, sinon TOUJOURS PARTANT.
const AWARDS = [
  { key: 'best', min: 3, title: 'ROI DU COMBO' },
  { key: 'untouched', min: 2, title: 'INTOUCHABLE' },
  { key: 'fin', min: 1, title: 'ROI DE LA FINALE' },
  { key: 'firsts', min: 1, title: 'FUSÉE' },
  { key: 'steals', min: 1, title: 'PICKPOCKET' },
  { key: 'aims', min: 2, title: "TIREUR D'ÉLITE" },
  { key: 'gain', min: 2, title: 'RETOUR GAGNANT' },
  { key: 'fidget', min: 1, title: 'BOUGEOTTE' },
  { key: 'fails', min: 4, title: 'AIMANT À PÉPINS' },
]
const FALLBACK_TITLE = 'TOUJOURS PARTANT'
const COMEBACK_FROM = 8

// Robots : réaction tirée d'un pseudo-hasard pur (image, identifiant), sans toucher à s ni à a.rand (N9).
const BOT_REACT_CHANCE = 0.07
const BOT_MASH_FRAMES = 8
const BOT_MISS_SHARE = 0.1
const BOT_JUMP_LEAD = 0.32
const BOT_NEAR = 3
const BOT_SHOVE_RANGE = 18
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Dessin : rideau, ampoules qui clignotent à 2 Hz dans la finale (D7, F14), mot géant, rappel du mot en jeu.
const BULBS = 16
const BULB_BLINK_RATE = 4
const CURTAIN_W = 18
const WORD_Y = 76
// L'annonce du SDK couvre la bande y 76 à 104 pendant 1,2 s : sur une carte annoncée, le mot passe juste dessous.
const WORD_Y_CUED = 112
const WORD_SIZE = 3
const REMIND_Y = 18
const SIGN_Y = 48
// Au lever de rideau, les Zigotos attendent devant la scène, sous Madame Minute.
const INTRO_Y = 150
const TAG_RISE = 10
// À 6 et plus, alignés à 40 px pour 48 px de pseudo : un pseudo sur deux descend d'une ligne (B6).
const TAG_STAGGER = 8
const TAG_STAGGER_FROM = 6
const LINED_KINDS = [MASH, FREEZE, JUMP, GAUGE]
const SHADOW_ALPHA = 0.4
const GHOST_ALPHA = 0.35
const STAR_RISE = 13
const HAT_RISE = 9

const CROWN = ['y.y.y', 'yyyyy', 'yyyyy']
const STAR = ['..y..', 'yyyyy', '.yyy.', '.y.y.', 'y...y']
const CROISSANT = ['..yyy..', '.yyyyy.', 'yyy.yyy', 'yy...yy']
const POT = ['.r.r.', 'rrrrr', 'ooooo', '.ooo.', '.ooo.']
const SOCK = ['yyy..', 'yyy..', 'yyy..', 'yyyyy', 'yyyyy']

function radiusOf(s, a) {
  if (s.mood !== MOOD_GIANT) return RADIUS
  return a.players.length >= CROWD_FROM ? RADIUS_GIANT_CROWD : RADIUS_GIANT
}

function isFinale(s) {
  return s.idx >= CHALLENGES
}

function tierOf(s) {
  return isFinale(s) ? FINALE_TIER : Math.min(FINALE_TIER, Math.floor(s.idx / TIER_SIZE))
}

function cardLen(s) {
  return isFinale(s) ? FINALE_CARD_SECONDS : CARD_SECONDS[tierOf(s)]
}

function playLen(s) {
  return isFinale(s) ? FINALE_PLAY_SECONDS : PLAY_SECONDS[tierOf(s)]
}

function resultLen(s) {
  return isFinale(s) ? FINALE_RESULT_SECONDS : RESULT_SECONDS[tierOf(s)]
}

// Défis permis : sans les duels en solo ou si l'option les retire.
function allowedKinds(a) {
  const duels = a.opt.duels && a.players.length >= 2
  const list = []
  KINDS.forEach(function (k, i) {
    if (duels || !k.duel) list.push(i)
  })
  return list
}

function makeOrder(a) {
  const order = a.shuffle(allowedKinds(a)).slice(0, CHALLENGES)
  // Finale : un défi déjà joué, dans sa variante la plus dure (palier 3, durée de la finale).
  if (a.opt.finale) order.push(order[a.randInt(0, order.length - 1)])
  return order
}

function makeZig(a, p) {
  const n = a.players.length
  return {
    x: ((p.id + 0.5) * a.W) / n, y: INTRO_Y, vx: 0, vy: 0, kx: 0, ky: 0, face: 1, ax: 1, ay: 0,
    bonus: 0, star: false,
    state: 0, squash: 0, flash: 0, deny: 0, shove: 0, cool: 0, air: 0, pump: 0, gauge: 0, held: false,
    sx: 0, sy: 0, shot: 0, hat: 0, shield: 0, done: -1, moved: false,
    streak: 0, best: 0, fails: 0, firsts: 0, steals: 0, aims: 0, fidget: 0, fin: 0, gain: 0,
    dangerSeen: 0, dangerFails: 0, untouched: 0, placeAt: -1, per: KINDS.map(function () { return 0 }),
  }
}

// Durée prévue de la manche, phase par phase : sert au signal des dernières secondes (D7).
function plannedLength(count) {
  let t = INTRO_SECONDS
  for (let i = 0; i < count; i++) {
    const tier = Math.min(FINALE_TIER, Math.floor(i / TIER_SIZE))
    if (i >= CHALLENGES) t += FINALE_CARD_SECONDS + FINALE_PLAY_SECONDS + FINALE_RESULT_SECONDS
    else t += CARD_SECONDS[tier] + PLAY_SECONDS[tier] + RESULT_SECONDS[tier]
  }
  return t
}

function initState(a) {
  const order = makeOrder(a)
  return {
    phase: 'intro', phaseT: INTRO_SECONDS, idx: 0, order: order, kind: order[0], endAt: plannedLength(order.length),
    mood: a.randInt(0, MOODS.length - 1), dir: 1, clock: 0, finishers: 0,
    ppl: a.players.map(function (p) { return makeZig(a, p) }),
    objs: [], box: { x0: EDGE, y0: FIELD_TOP, x1: a.W - EDGE, y1: FIELD_BOTTOM },
    light: 0, lightT: 0, ropeT: 0, eyeT: 0, zoneLo: 0, zoneHi: 0, raftX: a.W / 2, raftY: 104,
    swaps: [], swapped: 0, spawnT: 0, flashed: false, redT: 0, lead: -1, told: 0, announced: false, lastTick: -1, sfxFrames: [],
  }
}

// Garde-fou H2 : 6 sons par seconde au plus ; step borné de 0 à 12 (H6).
function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) { return a.frame - f < SFX_WINDOW_FRAMES })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.max(0, Math.min(STEP_MAX, Math.floor(step))))
}

// Le stick puis A, redits au lever de rideau (C5) ; un message par téléphone à la fois, d'où l'écart.
function tellControls(s, a) {
  if (s.told === 0) {
    s.told = 1
    a.players.forEach(function (p) { a.tell(p, 'STICK = SE DÉPLACER') })
  } else if (s.told === 1 && a.t >= INTRO_SECONDS / 2) {
    s.told = 2
    a.players.forEach(function (p) { a.tell(p, 'A = AGIR') })
  }
}

function announceMood(s, a) {
  if (s.announced) return
  s.announced = true
  a.announce(MOODS[s.mood].text, MOODS[s.mood].color)
  playSfx(s, a, 'power')
}

function leaderOf(s, a) {
  let best = -1
  let peak = LEAD_MIN_SCORE - 1
  let tie = false
  a.players.forEach(function (p) {
    const v = a.score(p)
    if (v > peak) { peak = v; best = p.id; tie = false } else if (v === peak) tie = true
  })
  return tie ? -1 : best
}

// Rattrapage (E6, T5) : à partir du 5e défi, les derniers au score portent une étoile, leur réussite rapporte un
// point de plus (le double d'un défi ordinaire).
function markStars(s, a) {
  let low = Infinity
  let high = -Infinity
  a.players.forEach(function (p) {
    low = Math.min(low, a.score(p))
    high = Math.max(high, a.score(p))
  })
  s.ppl.forEach(function (z, i) {
    z.star = s.idx >= STAR_FROM && high > low && a.score(i) === low
  })
}

function placeOf(s, a, i) {
  let place = 1
  a.players.forEach(function (q) {
    if (a.score(q) > a.score(i)) place++
  })
  return place
}

// Cartes qui ouvrent un palier, et la finale : le SDK y pose son annonce sur la bande du milieu de l'écran.
function cuesTier(s) {
  return isFinale(s) || (s.idx > 0 && s.idx % TIER_SIZE === 0)
}

function cueTier(s, a) {
  if (isFinale(s)) {
    a.announce('FINALE X3', 'yellow')
    playSfx(s, a, 'power')
    a.intensity(MUSIC_FINALE)
    return
  }
  if (cuesTier(s)) {
    a.announce('PLUS VITE !', 'orange')
    playSfx(s, a, 'power')
  }
  a.intensity(MUSIC_BY_TIER[tierOf(s)])
}

function startCard(s, a) {
  s.kind = s.order[s.idx]
  s.phase = 'card'
  s.phaseT = cardLen(s)
  s.lead = leaderOf(s, a)
  markStars(s, a)
  if (s.idx === COMEBACK_FROM) s.ppl.forEach(function (z, i) { z.placeAt = placeOf(s, a, i) })
  cueTier(s, a)
  playSfx(s, a, 'blip')
  setupKind(s, a)
}

function resetZig(z) {
  z.state = 0
  z.done = -1
  z.shove = 0
  z.cool = 0
  z.air = 0
  z.pump = 0
  z.gauge = 0
  z.held = false
  z.fired = false
  z.shot = 0
  z.hat = 0
  z.shield = 0
  z.moved = false
  z.bonus = 0
  z.kx = 0
  z.ky = 0
  z.vx = 0
  z.vy = 0
}

function lineUp(s, a, y, x0, x1) {
  const n = a.players.length
  const from = x0 === undefined ? 0 : x0
  const to = x1 === undefined ? a.W : x1
  s.ppl.forEach(function (z, i) {
    z.x = from + ((i + 0.5) * (to - from)) / n
    z.y = y
  })
}

function lanes(s, a, x) {
  const n = a.players.length
  const h = (FIELD_BOTTOM - FIELD_TOP - 8) / n
  s.ppl.forEach(function (z, i) {
    z.x = x
    z.y = FIELD_TOP + 8 + (i + 0.5) * h
  })
}

function randomSpot(a, x0, y0, x1, y1) {
  return { x: x0 + a.rand() * (x1 - x0), y: y0 + a.rand() * (y1 - y0) }
}

// Cases d'une grille tirées sans remise : des caisses ou des flaques qui ne se chevauchent jamais (I8).
function gridSpots(a, count, cols, rows, x0, y0, x1, y1) {
  const cells = []
  for (let k = 0; k < cols * rows; k++) cells.push(k)
  return a.shuffle(cells).slice(0, count).map(function (c) {
    return { x: x0 + ((c % cols) + 0.5) * ((x1 - x0) / cols), y: y0 + (Math.floor(c / cols) + 0.5) * ((y1 - y0) / rows) }
  })
}

function setupKind(s, a) {
  const n = a.players.length
  const k = s.kind
  const tier = tierOf(s)
  const play = playLen(s)
  s.ppl.forEach(resetZig)
  s.objs = []
  s.clock = 0
  s.finishers = 0
  s.dir = a.rand() < 0.5 ? 1 : -1
  s.box = { x0: EDGE, y0: FIELD_TOP, x1: a.W - EDGE, y1: FIELD_BOTTOM }
  s.spawnT = POT_FIRST_SECONDS
  s.flashed = false
  s.redT = 0
  lineUp(s, a, (FIELD_TOP + FIELD_BOTTOM) / 2)
  if (k === MASH || k === GAUGE) lineUp(s, a, 150)
  if (k === FREEZE) lineUp(s, a, 128)
  if (k === JUMP) lineUp(s, a, 128, JUMP_LINE_X, a.W - JUMP_LINE_X)
  if (k === REDLIGHT || k === RACE) lanes(s, a, s.dir > 0 ? TRACK_START : TRACK_END)
  if (k === REDLIGHT) {
    s.light = 0
    s.lightT = LIGHT_GREEN[0] + a.rand() * (LIGHT_GREEN[1] - LIGHT_GREEN[0])
  }
  if (k === AIM) {
    lineUp(s, a, 164)
    s.ppl.forEach(function (z) { z.sx = z.x; z.sy = 100 })
    for (let j = 0; j < n + SOCK_EXTRA; j++) {
      const at = randomSpot(a, 30, 44, 290, 124)
      const ang = a.rand() * Math.PI * 2
      s.objs.push({ x: at.x, y: at.y, vx: Math.cos(ang) * SOCK_SPEED[tier], vy: Math.sin(ang) * SOCK_SPEED[tier], t: 0, owner: -1 })
    }
  }
  if (k === RACE) gridSpots(a, PUDDLES, 5, 3, 70, FIELD_TOP + 6, 250, FIELD_BOTTOM - 6).forEach(function (p) { s.objs.push({ x: p.x, y: p.y, t: 0, owner: -1 }) })
  if (k === FREEZE) for (let j = 0; j < FEATHERS; j++) s.objs.push({ x: a.rand() * a.W, y: 50 + a.rand() * 60, t: a.rand() * Math.PI * 2, owner: -1 })
  if (k === CATCH) {
    const count = Math.max(1, Math.ceil(n / 2))
    const spread = CROISSANT_SPREAD * (play / FINALE_PLAY_SECONDS)
    for (let j = 0; j < count; j++) {
      const at = randomSpot(a, 30, 64, 290, FIELD_BOTTOM - 8)
      s.objs.push({ x: at.x, y: at.y, t: -(CROISSANT_FIRST + j * spread), owner: -1 })
    }
  }
  if (k === JUMP) s.ropeT = 0
  if (k === PUSH) {
    s.raftX = a.W / 2
    s.raftY = (FIELD_TOP + FIELD_BOTTOM) / 2
    s.ppl.forEach(function (z, i) {
      const ang = (i * Math.PI * 2) / n + a.rand() * 0.3
      z.x = s.raftX + Math.cos(ang) * RAFT_RX * 0.55
      z.y = s.raftY + Math.sin(ang) * RAFT_RY * 0.55
    })
  }
  if (k === HIDE) {
    gridSpots(a, Math.max(1, Math.round(n * CRATE_SHARE)), 6, 2, 20, 60, 300, FIELD_BOTTOM - 4).forEach(function (p) { s.objs.push({ x: p.x, y: p.y, t: 0, owner: -1 }) })
    s.eyeT = play - 0.15
  }
  if (k === HATS) setupHats(s, a)
  if (k === GAUGE) {
    s.zoneLo = GAUGE_ZONE_LO + a.rand() * (GAUGE_ZONE_HI - GAUGE_ZONE_LO - GAUGE_ZONE[tier])
    s.zoneHi = s.zoneLo + GAUGE_ZONE[tier]
  }
  if (k === FLEE) {
    for (let j = 0; j < (n >= PUMPKIN_CROWD ? 2 : 1); j++) {
      const left = (j === 0) === (s.dir > 0)
      s.objs.push({ x: left ? 20 : a.W - 20, y: FIELD_TOP + 20 + j * 90, vx: 0, vy: 0, t: PUMPKIN_WARN, w: 0, owner: -1 })
    }
  }
  if (k === TILES) setupTiles(s, a, play)
}

// Le meneur porte toujours le chapeau doré : c'est lui qu'on vise (T5).
function setupHats(s, a) {
  const n = a.players.length
  let ids = a.shuffle(a.players.map(function (p) { return p.id }))
  if (s.lead >= 0) ids = [s.lead].concat(ids.filter(function (i) { return i !== s.lead }))
  ids.slice(0, Math.max(1, Math.floor(n / 2))).forEach(function (i, j) {
    s.ppl[i].hat = j === 0 ? 2 : 1
  })
}

function tileCount(a) {
  const n = a.players.length
  return n === 1 ? 1 : n <= 4 ? 2 : 3
}

function pickTiles(a, avoid) {
  const cells = []
  for (let c = 0; c < TILE_COLS * TILE_ROWS; c++) if (avoid.indexOf(c) < 0) cells.push(c)
  return a.shuffle(cells).slice(0, tileCount(a))
}

// Dernier saut sur une dalle voisine : tirée n'importe où, l'étoile tombait parfois hors de portée (E10).
function hopTiles(a, from) {
  const out = []
  from.forEach(function (c) {
    const col = c % TILE_COLS
    const row = Math.floor(c / TILE_COLS)
    const near = []
    if (col > 0) near.push(c - 1)
    if (col < TILE_COLS - 1) near.push(c + 1)
    if (row > 0) near.push(c - TILE_COLS)
    if (row < TILE_ROWS - 1) near.push(c + TILE_COLS)
    const free = near.filter(function (d) { return from.indexOf(d) < 0 && out.indexOf(d) < 0 })
    out.push(free.length > 0 ? free[a.randInt(0, free.length - 1)] : c)
  })
  return out
}

function setupTiles(s, a, play) {
  s.objs = pickTiles(a, []).map(function (c) { return { x: c, y: 0, t: 0, owner: -1 } })
  s.swaps = []
  let last = s.objs.map(function (o) { return o.x })
  for (let k = 0; k < TILE_SWAPS; k++) {
    const tiles = k === TILE_SWAPS - 1 ? hopTiles(a, last) : pickTiles(a, last)
    s.swaps.push({ t: k === TILE_SWAPS - 1 ? play - TILE_LAST : (play * (k + 1)) / (TILE_SWAPS + 1), tiles: tiles })
    last = tiles
  }
  s.swapped = 0
}

function tileW(a) {
  return (a.W - 2 * EDGE) / TILE_COLS
}

function tileH() {
  return (FIELD_BOTTOM - FIELD_TOP) / TILE_ROWS
}

function tileAt(a, x, y) {
  const c = a.clamp(Math.floor((x - EDGE) / tileW(a)), 0, TILE_COLS - 1)
  const r = a.clamp(Math.floor((y - FIELD_TOP) / tileH()), 0, TILE_ROWS - 1)
  return r * TILE_COLS + c
}

function stickOf(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(1, norm) }
}

function confine(s, a, z) {
  const r = radiusOf(s, a)
  z.x = a.clamp(z.x, s.box.x0 + r, s.box.x1 - r)
  z.y = a.clamp(z.y, s.box.y0 + r, s.box.y1 - r)
}

// Déplacement libre : vitesse voulue tout de suite, ou rattrapée en 0,15 s sur la glace ; le vent pousse un peu.
function moveFree(s, a, z, p, mul) {
  const st = stickOf(a, p)
  const wantX = st.x * MOVE_SPEED * mul
  const wantY = st.y * MOVE_SPEED * mul
  const k = s.mood === MOOD_ICE ? 1 - Math.exp(-a.dt / ICE_GRIP_SECONDS) : 1
  z.vx += (wantX - z.vx) * k
  z.vy += (wantY - z.vy) * k
  if (st.norm > 0) {
    z.ax = st.x / st.norm
    z.ay = st.y / st.norm
  }
  if (Math.abs(z.vx) > 1) z.face = z.vx > 0 ? 1 : -1
  const wind = s.mood === MOOD_WIND ? s.dir * WIND_SPEED : 0
  const dash = z.shove > 0 ? SHOVE_SPEED : 0
  z.x += (z.vx + z.kx + wind + z.ax * dash) * a.dt
  z.y += (z.vy + z.ky + z.ay * dash) * a.dt
  const keep = Math.max(0, 1 - KNOCK_FRICTION * a.dt)
  z.kx *= keep
  z.ky *= keep
  confine(s, a, z)
  return st
}

function tryShove(s, a, z, p) {
  if (!a.pressed(p, 'a')) return
  if (z.cool > 0) {
    z.deny = DENY_SECONDS
    return
  }
  z.shove = SHOVE_SECONDS
  z.cool = SHOVE_COOLDOWN
  playSfx(s, a, 'shoot')
  a.burst(z.x, z.y, p.color, BURST_SMALL)
}

// Deux Zigotos qui se chevauchent s'écartent de moitié chacun (E13) ; une bourrade lance l'autre.
function collide(s, a) {
  const r = radiusOf(s, a)
  const n = a.players.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const zi = s.ppl[i]
      const zj = s.ppl[j]
      if (zi.state === 2 || zj.state === 2) continue
      const d = a.dist(zi.x, zi.y, zj.x, zj.y)
      if (d >= 2 * r) continue
      const nx = d > 0.001 ? (zj.x - zi.x) / d : 1
      const ny = d > 0.001 ? (zj.y - zi.y) / d : 0
      if (zi.shove > 0) knock(s, a, zj, j, nx, ny, zi)
      if (zj.shove > 0) knock(s, a, zi, i, -nx, -ny, zj)
      const half = (2 * r - d) / 2
      zi.x -= nx * half
      zi.y -= ny * half
      zj.x += nx * half
      zj.y += ny * half
      confine(s, a, zi)
      confine(s, a, zj)
    }
  }
}

function knock(s, a, z, id, nx, ny, by) {
  z.kx = nx * SHOVE_FORCE
  z.ky = ny * SHOVE_FORCE
  by.shove = 0
  playSfx(s, a, 'bounce')
  a.rumble(id, RUMBLE_OK_MS)
}

function failZig(s, a, i) {
  const z = s.ppl[i]
  if (z.state !== 0) return
  z.state = 2
  z.squash = SQUASH_SECONDS
  a.burst(z.x, z.y, a.players[i].color, BURST_FAIL)
  a.shake(SHAKE_FAIL, SHAKE_SECONDS)
  playSfx(s, a, 'hit')
  a.rumble(i, RUMBLE_FAIL_MS)
}

function winZig(s, a, i) {
  const z = s.ppl[i]
  if (z.state !== 0) return
  z.state = 1
  z.done = s.clock
  s.finishers++
  if (s.finishers === 1) z.firsts++
  a.burst(z.x, z.y, 'yellow', BURST_OK)
  playSfx(s, a, 'coin', z.streak + 1)
  a.rumble(i, RUMBLE_OK_MS)
}

function denyPress(a, z, p) {
  if (a.pressed(p, 'a')) z.deny = DENY_SECONDS
}

// Le dessin montre ce même cercle (E11).
function potReach(s, a) {
  return POT_RADIUS + radiusOf(s, a) * 0.6
}

function stepDodge(s, a) {
  const n = a.players.length
  s.spawnT -= a.dt
  if (s.spawnT <= 0 && s.objs.length < MAX_OBJS) {
    s.spawnT = POT_EVERY[tierOf(s)] * (n >= PUMPKIN_CROWD ? POT_EVERY_CROWD : 1)
    const alive = s.ppl.filter(function (z) { return z.state === 0 })
    let at = randomSpot(a, 20, FIELD_TOP + 10, a.W - 20, FIELD_BOTTOM - 8)
    if (alive.length > 0 && a.rand() < POT_AIM_SHARE) {
      const z = alive[a.randInt(0, alive.length - 1)]
      at = { x: a.clamp(z.x + (a.rand() - 0.5) * 2 * POT_JITTER, 20, a.W - 20), y: a.clamp(z.y + (a.rand() - 0.5) * 2 * POT_JITTER, FIELD_TOP + 10, FIELD_BOTTOM - 8) }
    }
    s.objs.push({ x: at.x, y: at.y, t: POT_WARN_SECONDS, owner: -1 })
  }
  const reach = potReach(s, a)
  s.objs.forEach(function (o) {
    const was = o.t
    o.t -= a.dt
    if (was > 0 && o.t <= 0) {
      a.burst(o.x, o.y, 'orange', BURST_SMALL)
      playSfx(s, a, 'bounce')
      s.ppl.forEach(function (z, i) {
        if (z.state === 0 && a.dist(z.x, z.y, o.x, o.y) < reach) failZig(s, a, i)
      })
    }
  })
  s.objs = s.objs.filter(function (o) { return o.t > -SHOT_SECONDS })
}

function stepMash(s, a, z, i, p) {
  if (!a.pressed(p, 'a')) return
  if (z.state !== 0) {
    z.deny = DENY_SECONDS
    return
  }
  z.pump++
  if (z.pump >= PUMPS[tierOf(s)]) {
    if (s.finishers === 0) z.bonus = 1
    winZig(s, a, i)
  }
}

// Feu : vert, orange qui prévient (E11), rouge ; le rouge ne compte qu'après 0,4 s de grâce (C11).
function stepLight(s, a) {
  s.lightT -= a.dt
  if (s.light === 2) s.redT += a.dt
  if (s.lightT > 0) return
  if (s.light === 0) {
    s.light = 1
    s.lightT = LIGHT_ORANGE
  } else if (s.light === 1) {
    s.light = 2
    s.redT = 0
    s.lightT = LIGHT_RED[0] + a.rand() * (LIGHT_RED[1] - LIGHT_RED[0])
    playSfx(s, a, 'blip')
  } else {
    s.light = 0
    s.lightT = LIGHT_GREEN[0] + a.rand() * (LIGHT_GREEN[1] - LIGHT_GREEN[0])
  }
}

function crossed(s, z) {
  return s.dir > 0 ? z.x >= TRACK_END : z.x <= TRACK_START
}

function stepRedlight(s, a, z, i, p) {
  denyPress(a, z, p)
  if (z.state !== 0) return
  const st = stickOf(a, p)
  if (s.light === 2 && s.redT > LIGHT_GRACE && st.norm > 0) {
    z.fidget++
    failZig(s, a, i)
    return
  }
  const speed = (TRACK_END - TRACK_START) / (playLen(s) * GREEN_SHARE)
  z.x = a.clamp(z.x + st.x * speed * a.dt, TRACK_START - 10, TRACK_END + 10)
  if (Math.abs(st.x) > 0) z.face = st.x > 0 ? 1 : -1
  if (crossed(s, z)) winZig(s, a, i)
}

function stepSocks(s, a) {
  s.objs.forEach(function (o) {
    if (o.owner >= 0) {
      o.y += SOCK_SPEED[0] * 2 * a.dt
      return
    }
    o.x += o.vx * a.dt
    o.y += o.vy * a.dt
    if (o.x < 20 || o.x > a.W - 20) o.vx = -o.vx
    if (o.y < FIELD_TOP + 8 || o.y > 128) o.vy = -o.vy
    o.x = a.clamp(o.x, 20, a.W - 20)
    o.y = a.clamp(o.y, FIELD_TOP + 8, 128)
  })
  s.objs = s.objs.filter(function (o) { return o.y < FIELD_BOTTOM })
}

function stepAim(s, a, z, i, p) {
  const st = stickOf(a, p)
  z.sx = a.clamp(z.sx + st.x * SIGHT_SPEED * a.dt, EDGE + 4, a.W - EDGE - 4)
  z.sy = a.clamp(z.sy + st.y * SIGHT_SPEED * a.dt, FIELD_TOP + 4, 136)
  if (!a.pressed(p, 'a')) return
  if (z.fired || z.state !== 0) {
    z.deny = DENY_SECONDS
    return
  }
  z.fired = true
  z.shot = SHOT_SECONDS
  playSfx(s, a, 'shoot')
  const hit = s.objs.filter(function (o) { return o.owner < 0 && a.dist(o.x, o.y, z.sx, z.sy) < SOCK_RADIUS + 2 })
  if (hit.length > 0) {
    hit[0].owner = i
    winZig(s, a, i)
  } else failZig(s, a, i)
}

function inPuddle(s, z) {
  return s.objs.some(function (o) { return Math.abs(o.x - z.x) < PUDDLE_W / 2 && Math.abs(o.y - z.y) < PUDDLE_H / 2 })
}

function stepRace(s, a, z, i, p) {
  denyPress(a, z, p)
  if (z.state !== 0) return
  const base = (TRACK_END - TRACK_START) / (playLen(s) * RACE_SPEED_SHARE) / MOVE_SPEED
  moveFree(s, a, z, p, inPuddle(s, z) ? base * PUDDLE_SLOW : base)
  if (crossed(s, z)) {
    if (s.finishers < PODIUM_BONUS) z.bonus = 1
    winZig(s, a, i)
  }
}

function stepFreeze(s, a, z, i, p) {
  if (z.state !== 0 || s.clock < FREEZE_GRACE) {
    denyPress(a, z, p)
    return
  }
  if (stickOf(a, p).norm > 0 || a.input(p).a) {
    z.fidget++
    failZig(s, a, i)
  }
}

function nearestFree(s, a, x, y, reach) {
  let best = -1
  let bestD = reach
  s.ppl.forEach(function (z, i) {
    const d = a.dist(z.x, z.y, x, y)
    if (z.state === 0 && d < bestD) {
      best = i
      bestD = d
    }
  })
  return best
}

// Un croissant tombe sur son ombre ; au sol, le premier Zigoto qui le touche le prend.
function stepCroissants(s, a) {
  s.objs.forEach(function (o) {
    o.t += a.dt
    if (o.owner >= 0 || o.t < CROISSANT_FALL) return
    const i = nearestFree(s, a, o.x, o.y, CROISSANT_REACH)
    if (i >= 0) {
      o.owner = i
      winZig(s, a, i)
    }
  })
  s.objs = s.objs.filter(function (o) { return o.owner < 0 && o.t < CROISSANT_FALL + CROISSANT_GROUND })
}

function freeMover(s, a, z, i, p) {
  if (z.state === 2) {
    denyPress(a, z, p)
    return
  }
  tryShove(s, a, z, p)
  moveFree(s, a, z, p, 1)
}

function ropePhase(s) {
  const period = ROPE_PERIOD[tierOf(s)]
  return ((s.ropeT - ROPE_FIRST) / period + 1000) % 1
}

function ropeDanger(s) {
  const half = ROPE_DANGER / 2 / ROPE_PERIOD[tierOf(s)]
  const ph = ropePhase(s)
  return s.ropeT >= ROPE_FIRST - ROPE_DANGER && (ph < half || ph > 1 - half)
}

function stepJump(s, a, z, i, p) {
  if (a.pressed(p, 'a')) {
    if (z.air > 0 || z.state !== 0) z.deny = DENY_SECONDS
    else {
      z.air = JUMP_SECONDS
      playSfx(s, a, 'jump')
    }
  }
  if (z.state === 0 && z.air <= 0 && ropeDanger(s)) failZig(s, a, i)
}

function onRaft(s, z) {
  const dx = (z.x - s.raftX) / RAFT_RX
  const dy = (z.y - s.raftY) / RAFT_RY
  return dx * dx + dy * dy <= 1
}

function stepPush(s, a, z, i, p) {
  freeMover(s, a, z, i, p)
  if (z.state === 0 && !onRaft(s, z)) {
    a.burst(z.x, z.y, 'blue', BURST_FAIL)
    failZig(s, a, i)
  }
}

function inCrate(o, z) {
  return Math.abs(o.x - z.x) < CRATE_W / 2 && Math.abs(o.y - z.y) < CRATE_H / 2
}

// Au flash, chaque caisse cache le Zigoto le plus proche de son centre ; les autres sont vus.
function flashEye(s, a) {
  s.flashed = true
  const hidden = s.ppl.map(function () { return false })
  s.objs.forEach(function (o) {
    let best = -1
    let bestD = Infinity
    s.ppl.forEach(function (z, i) {
      const d = a.dist(z.x, z.y, o.x, o.y)
      if (z.state === 0 && inCrate(o, z) && d < bestD) {
        best = i
        bestD = d
      }
    })
    if (best >= 0) hidden[best] = true
  })
  a.shake(SHAKE_FAIL, SHAKE_SECONDS)
  s.ppl.forEach(function (z, i) {
    if (!hidden[i]) failZig(s, a, i)
    else if (z.state === 0) {
      // Tous cachés au même instant : personne n'est « premier », la cachette ne compte pas pour FUSÉE.
      z.state = 1
      a.burst(z.x, z.y, 'yellow', BURST_SMALL)
    }
  })
}

function stepSteals(s, a) {
  s.ppl.forEach(function (thief, i) {
    if (thief.hat > 0 || thief.state === 2) return
    s.ppl.forEach(function (victim, j) {
      if (thief.hat > 0 || victim.hat === 0 || victim.shield > 0 || i === j) return
      if (a.dist(thief.x, thief.y, victim.x, victim.y) >= STEAL_REACH) return
      thief.hat = victim.hat
      victim.hat = 0
      thief.shield = STEAL_SHIELD
      thief.steals++
      a.burst(thief.x, thief.y - HAT_RISE, 'yellow', BURST_SMALL)
      playSfx(s, a, 'coin', thief.streak)
      a.rumble(j, RUMBLE_FAIL_MS)
    })
  })
}

// Maintenir A remplit la jauge, la lâcher juge : dans le vert, c'est réussi ; à 100 %, le pain brûle.
function stepGauge(s, a, z, i, p) {
  if (z.state !== 0) {
    denyPress(a, z, p)
    return
  }
  if (a.input(p).a) {
    z.held = true
    z.gauge = Math.min(1, z.gauge + a.dt / GAUGE_FILL)
    if (z.gauge >= 1) failZig(s, a, i)
  } else if (z.held) {
    z.held = false
    if (z.gauge >= s.zoneLo && z.gauge <= s.zoneHi) winZig(s, a, i)
    else failZig(s, a, i)
  }
}

function stepPumpkins(s, a) {
  const reach = PUMPKIN_RADIUS + radiusOf(s, a)
  s.objs.forEach(function (o) {
    if (o.t > 0) {
      o.t -= a.dt
      return
    }
    o.w -= a.dt
    if (o.w <= 0) {
      o.w = PUMPKIN_RETARGET
      o.owner = nearestFree(s, a, o.x, o.y, Infinity)
    }
    const z = o.owner >= 0 ? s.ppl[o.owner] : null
    if (z !== null) {
      const d = Math.max(0.001, a.dist(o.x, o.y, z.x, z.y))
      const speed = PUMPKIN_SPEED[tierOf(s)] + PUMPKIN_ACCEL * s.clock
      o.vx = ((z.x - o.x) / d) * speed
      o.vy = ((z.y - o.y) / d) * speed
    }
    o.x = a.clamp(o.x + o.vx * a.dt, EDGE + PUMPKIN_RADIUS, a.W - EDGE - PUMPKIN_RADIUS)
    o.y = a.clamp(o.y + o.vy * a.dt, FIELD_TOP + PUMPKIN_RADIUS, FIELD_BOTTOM - PUMPKIN_RADIUS)
    s.ppl.forEach(function (q, i) {
      if (q.state === 0 && a.dist(q.x, q.y, o.x, o.y) < reach) failZig(s, a, i)
    })
  })
}

function stepTiles(s, a) {
  if (s.swapped >= s.swaps.length || s.clock < s.swaps[s.swapped].t) return
  s.objs = s.swaps[s.swapped].tiles.map(function (c) { return { x: c, y: 0, t: 0, owner: -1 } })
  s.swapped++
  playSfx(s, a, 'blip')
}

function moveOnly(s, a, z, i, p) {
  denyPress(a, z, p)
  if (z.state !== 2) moveFree(s, a, z, p, 1)
}

function stepWorld(s, a) {
  const k = s.kind
  if (k === DODGE) stepDodge(s, a)
  if (k === REDLIGHT) stepLight(s, a)
  if (k === AIM) stepSocks(s, a)
  if (k === CATCH) stepCroissants(s, a)
  if (k === JUMP) s.ropeT += a.dt
  if (k === PUSH) s.raftX = a.W / 2 + Math.sin(s.clock * 1.3) * RAFT_SWAY
  if (k === HIDE && !s.flashed && s.clock >= s.eyeT) flashEye(s, a)
  if (k === FLEE) stepPumpkins(s, a)
  if (k === TILES) stepTiles(s, a)
  if (k === FREEZE) s.objs.forEach(function (o) { o.t += a.dt })
}

const PER_PLAYER = [moveOnly, stepMash, stepRedlight, stepAim, stepRace, stepFreeze, freeMover, stepJump, stepPush, freeMover, freeMover, stepGauge, moveOnly, moveOnly]
const FREE_KINDS = [DODGE, RACE, CATCH, PUSH, HIDE, HATS, FLEE, TILES]

function stepPlay(s, a) {
  s.clock += a.dt
  stepWorld(s, a)
  const fn = PER_PLAYER[s.kind]
  a.players.forEach(function (p) {
    if (a.connected(p)) fn(s, a, s.ppl[p.id], p.id, p)
  })
  if (FREE_KINDS.indexOf(s.kind) >= 0) collide(s, a)
  if (s.kind === HATS) stepSteals(s, a)
}

const DANGER_KINDS = [DODGE, JUMP, PUSH, HIDE, FLEE]

// Coup de sifflet : un défi « survive » est réussi par qui n'a rien raté, « achieve » raté sans exploit,
// « final » jugé sur la position (radeau, chapeau, dalle étoile ; la cachette est jugée au flash).
function judge(s, a, z) {
  if (z.state !== 0) return
  const end = KINDS[s.kind].end
  let ok = end === 'survive'
  if (s.kind === PUSH) ok = true
  if (s.kind === HATS) {
    ok = z.hat > 0
    if (z.hat === 2) z.bonus = 1
  }
  if (s.kind === TILES) {
    const here = tileAt(a, z.x, z.y)
    ok = s.objs.some(function (o) { return o.x === here })
  }
  z.state = ok ? 1 : 2
  if (!ok) z.squash = SQUASH_SECONDS
}

function scoreZig(s, a, z, p) {
  const danger = DANGER_KINDS.indexOf(s.kind) >= 0
  if (danger) z.dangerSeen++
  if (z.state === 1) {
    const pts = (isFinale(s) ? FINALE_POINTS : 1) + (z.star ? 1 : 0) + z.bonus
    a.addScore(p, pts)
    a.popup(z.x, z.y - POPUP_RISE, '+' + pts, p.color)
    z.streak++
    z.best = Math.max(z.best, z.streak)
    z.per[s.kind]++
    if (isFinale(s)) z.fin = 1
    if (s.kind === AIM || s.kind === GAUGE) z.aims++
  } else {
    z.streak = 0
    z.fails++
    if (danger) z.dangerFails++
  }
  z.untouched = z.dangerFails === 0 ? z.dangerSeen : 0
}

function endPlay(s, a) {
  s.phase = 'result'
  s.phaseT = resultLen(s)
  let peak = -1
  let anyFail = false
  a.players.forEach(function (p) {
    const z = s.ppl[p.id]
    // Un joueur parti ne marque rien et ne rate rien : son Zigoto reste inerte (B7).
    if (!a.connected(p)) return
    judge(s, a, z)
    scoreZig(s, a, z, p)
    if (z.state === 1) peak = Math.max(peak, z.streak)
    else anyFail = true
  })
  if (peak >= 0) playSfx(s, a, 'coin', peak)
  if (anyFail) playSfx(s, a, 'hit')
  if (s.idx >= COMEBACK_FROM) {
    s.ppl.forEach(function (z, i) {
      if (z.placeAt > 0) z.gain = Math.max(z.gain, z.placeAt - placeOf(s, a, i))
    })
  }
  giveAwards(s, a)
}

// Titres sans doublon : chaque titre spécial au meilleur qui n'a rien, puis le défi le mieux réussi (E15, T9).
function giveAwards(s, a) {
  const given = s.ppl.map(function () { return '' })
  const used = []
  AWARDS.forEach(function (w) {
    let best = -1
    let peak = w.min - 1
    s.ppl.forEach(function (z, i) {
      if (given[i] === '' && z[w.key] > peak) {
        best = i
        peak = z[w.key]
      }
    })
    if (best >= 0) {
      given[best] = w.title
      used.push(w.title)
    }
  })
  s.ppl.forEach(function (z, i) {
    if (given[i] !== '') return
    let pick = -1
    z.per.forEach(function (count, k) {
      if (count > 0 && used.indexOf(KINDS[k].title) < 0 && (pick < 0 || count > z.per[pick])) pick = k
    })
    given[i] = pick >= 0 ? KINDS[pick].title : FALLBACK_TITLE
    used.push(given[i])
  })
  a.players.forEach(function (p) { a.award(p, given[p.id]) })
}

function nextChallenge(s, a) {
  s.idx++
  if (s.idx < s.order.length) {
    startCard(s, a)
    return
  }
  s.phase = 'over'
  giveAwards(s, a)
  a.end()
}

function tickZigs(s, a) {
  s.ppl.forEach(function (z) {
    z.shove = Math.max(0, z.shove - a.dt)
    z.cool = Math.max(0, z.cool - a.dt)
    z.deny = Math.max(0, z.deny - a.dt)
    z.squash = Math.max(0, z.squash - a.dt)
    z.air = Math.max(0, z.air - a.dt)
    z.shot = Math.max(0, z.shot - a.dt)
    z.shield = Math.max(0, z.shield - a.dt)
  })
}

// Au lever de rideau, chacun bouge déjà son Zigoto (D4) ; A répond par l'anneau blanc (C8).
function stepIntro(s, a) {
  a.players.forEach(function (p) {
    const z = s.ppl[p.id]
    if (!a.connected(p)) return
    denyPress(a, z, p)
    moveFree(s, a, z, p, 1)
  })
  collide(s, a)
}

// Les 10 dernières secondes de la manche (D7).
function inLastStretch(s, a) {
  return s.phase !== 'intro' && a.t >= s.endAt - LAST_SECONDS
}

// Dernières secondes de la manche (D7) : un bip par seconde sur les cinq dernières, quelle que soit la phase.
function tickLast(s, a) {
  const left = s.endAt - a.t
  const second = Math.ceil(left)
  if (left > 0 && second <= LAST_TICKS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function updateRound(s, a) {
  if (s.phase === 'over') return
  tellControls(s, a)
  announceMood(s, a)
  tickZigs(s, a)
  s.phaseT -= a.dt
  if (s.phase === 'intro') {
    stepIntro(s, a)
    if (s.phaseT <= 0) startCard(s, a)
  } else if (s.phase === 'card') {
    a.players.forEach(function (p) { denyPress(a, s.ppl[p.id], p) })
    if (s.phaseT <= 0) {
      s.phase = 'play'
      s.phaseT = playLen(s)
      s.clock = 0
    }
  } else if (s.phase === 'play') {
    stepPlay(s, a)
    if (s.phaseT <= 0) endPlay(s, a)
  } else {
    // Pendant le résultat, A répond encore par l'anneau blanc (C8).
    a.players.forEach(function (p) { denyPress(a, s.ppl[p.id], p) })
    if (s.phaseT <= 0) nextChallenge(s, a)
  }
  if (s.phase !== 'over') tickLast(s, a)
}

// ===== Dessin : décor du défi, objets, Zigotos, pseudos, rideau et mots. =====

function drawShadow(g, x, y, r) {
  g.alpha(SHADOW_ALPHA)
  g.circle(Math.round(x), Math.round(y), Math.max(1, Math.round(r)), 'black')
  g.alpha(1)
}

function drawBalconies(s, g, a) {
  g.rect(0, FIELD_TOP - 2, a.W, 3, 'gray')
  for (let k = 0; k < 6; k++) {
    const x = 12 + k * 52
    g.rect(x, FIELD_TOP - 1, 34, 6, 'panel')
    g.frame(x, FIELD_TOP - 1, 34, 6, 'gray')
    g.line(x + 11, FIELD_TOP, x + 11, FIELD_TOP + 5, 'gray')
    g.line(x + 22, FIELD_TOP, x + 22, FIELD_TOP + 5, 'gray')
  }
}

function drawPots(s, g, a) {
  s.objs.forEach(function (o) {
    if (o.t <= 0) {
      g.rect(Math.round(o.x - 5), Math.round(o.y - 1), 10, 3, 'orange')
      return
    }
    const k = 1 - o.t / POT_WARN_SECONDS
    drawShadow(g, o.x, o.y, POT_RADIUS * (0.3 + 0.7 * k))
    // L'ombre se perd selon le style : le cercle rouge montre la zone touchée (E11, F7).
    g.ring(Math.round(o.x), Math.round(o.y), Math.round(potReach(s, a)), 'red')
    const y = a.lerp(FIELD_TOP, o.y - 3, k)
    g.sprite(POT, Math.round(o.x - 5), Math.round(y - 5), { scale: 2 })
  })
}

function drawFair(s, g, a) {
  for (let k = 0; k < 8; k++) g.rect(k * 40, FIELD_TOP, 20, 70, 'panel')
  g.rect(0, FIELD_TOP, a.W, 3, 'blue')
  g.rect(0, 160, a.W, 2, 'gray')
}

function drawBalloons(s, g, a) {
  const need = PUMPS[tierOf(s)]
  a.players.forEach(function (p) {
    const z = s.ppl[p.id]
    const x = Math.round(z.x)
    g.rect(x - 2, 144, 4, 6, 'gray')
    const full = z.state === 1
    const r = full ? BALLOON_FULL : Math.round(3 + ((BALLOON_FULL - 3) * z.pump) / need)
    const y = full ? Math.round(130 - r - (s.clock - z.done) * BALLOON_RISE) : 130 - r
    if (y - r <= FIELD_TOP) return
    if (!full) g.line(x, y + r, x, 144, 'white')
    g.circle(x, y, r, p.color)
    g.rect(x - Math.round(r / 2), y - Math.round(r / 2), 2, 2, 'white')
  })
}

function drawRoad(s, g, a) {
  const n = a.players.length
  const h = (FIELD_BOTTOM - FIELD_TOP - 8) / n
  for (let i = 1; i < n; i++) g.line(TRACK_START, Math.round(FIELD_TOP + 8 + i * h), TRACK_END, Math.round(FIELD_TOP + 8 + i * h), 'gray')
  const goal = s.dir > 0 ? TRACK_END : TRACK_START
  const from = s.dir > 0 ? TRACK_START : TRACK_END
  g.line(from, FIELD_TOP + 8, from, FIELD_BOTTOM, 'gray')
  for (let k = 0; k < 8; k++) {
    g.rect(goal - 2, FIELD_TOP + 8 + k * 16, 2, 8, 'white')
    g.rect(goal, FIELD_TOP + 16 + k * 16, 2, 8, 'white')
  }
}

// Feu tricolore : rouge en haut, orange au milieu, vert en bas ; le rouge s'écrit aussi en toutes lettres (Q2).
function drawLight(s, g, a) {
  const x = a.W / 2
  g.rect(x - 7, FIELD_TOP - 1, 14, 34, 'gray')
  g.circle(x, FIELD_TOP + 6, 4, s.light === 2 ? 'red' : 'panel')
  g.circle(x, FIELD_TOP + 16, 4, s.light === 1 ? 'orange' : 'panel')
  g.circle(x, FIELD_TOP + 26, 4, s.light === 0 ? 'green' : 'panel')
  if (s.light === 2) g.text('STOP', x + 12, FIELD_TOP + 6, 'red', { size: 2 })
}

function drawBooth(s, g, a) {
  for (let k = 0; k < 10; k++) g.rect(k * 32, FIELD_TOP - 1, 16, 5, k % 2 === 0 ? 'white' : 'blue')
  g.rect(0, 146, a.W, 6, 'gray')
  g.rect(0, 152, a.W, 20, 'panel')
  s.objs.forEach(function (o) {
    g.sprite(SOCK, Math.round(o.x - 5), Math.round(o.y - 5), { scale: 2 })
    if (o.owner >= 0) g.ring(Math.round(o.x), Math.round(o.y), SOCK_RADIUS + 1, a.players[o.owner].color)
  })
}

function drawSights(s, g, a) {
  a.players.forEach(function (p) {
    const z = s.ppl[p.id]
    const x = Math.round(z.sx)
    const y = Math.round(z.sy)
    g.ring(x, y, 6, p.color)
    g.line(x - 9, y, x - 3, y, p.color)
    g.line(x + 3, y, x + 9, y, p.color)
    g.line(x, y - 9, x, y - 3, p.color)
    g.line(x, y + 3, x, y + 9, p.color)
    if (z.shot > 0) g.circle(x, y, 3, 'white')
  })
}

function drawTrack(s, g, a) {
  const goal = s.dir > 0 ? TRACK_END : TRACK_START
  const from = s.dir > 0 ? TRACK_START : TRACK_END
  g.line(from, FIELD_TOP + 4, from, FIELD_BOTTOM, 'gray')
  for (let k = 0; k < 9; k++) g.rect(goal - 1, FIELD_TOP + 4 + k * 15, 3, 8, 'white')
  s.objs.forEach(function (o) {
    g.rect(Math.round(o.x - PUDDLE_W / 2), Math.round(o.y - PUDDLE_H / 2) + 2, PUDDLE_W, PUDDLE_H - 4, 'blue')
    g.rect(Math.round(o.x - PUDDLE_W / 2) + 3, Math.round(o.y - PUDDLE_H / 2), PUDDLE_W - 6, PUDDLE_H, 'blue')
  })
}

function drawMuseum(s, g, a) {
  for (let k = 0; k < 4; k++) g.frame(20 + k * 80, FIELD_TOP + 6, 40, 28, 'white')
  s.ppl.forEach(function (z) { g.rect(Math.round(z.x - 9), 136, 18, 36, 'gray') })
  s.objs.forEach(function (o) {
    const x = Math.round(o.x + Math.sin(o.t * 2) * 12)
    const y = Math.round(o.y + Math.cos(o.t * 3) * 6)
    g.line(x - 4, y + 2, x + 4, y - 2, 'white')
  })
}

function drawBakery(s, g, a) {
  for (let k = 0; k < 10; k++) g.rect(k * 32, FIELD_TOP - 1, 16, 5, k % 2 === 0 ? 'white' : 'gray')
  g.rect(8, FIELD_TOP + 8, 60, 3, 'gray')
  g.rect(252, FIELD_TOP + 8, 60, 3, 'gray')
  s.objs.forEach(function (o) {
    if (o.t < 0) return
    const k = Math.min(1, o.t / CROISSANT_FALL)
    drawShadow(g, o.x, o.y + 2, 3 + 5 * k)
    // Cercle jaune : où tombe le croissant et d'où on l'attrape (F7).
    g.ring(Math.round(o.x), Math.round(o.y), CROISSANT_REACH, 'yellow')
    g.sprite(CROISSANT, Math.round(o.x - 7), Math.round(a.lerp(FIELD_TOP, o.y - 4, k) - 4), { scale: 2 })
  })
}

// La corde passe par les pieds des Zigotos à la phase 0 et monte au plus haut à la phase 0,5.
function drawRope(s, g, a) {
  const hand = 112
  const feet = 135
  const ph = ropePhase(s)
  const low = a.lerp(feet, FIELD_TOP + 10, (1 - Math.cos(ph * Math.PI * 2)) / 2)
  ;[ROPE_POST_X, a.W - ROPE_POST_X].forEach(function (x) {
    g.rect(x - 5, hand, 10, 24, 'gray')
    g.circle(x, hand - 6, 5, 'white')
    g.circle(x, hand - 12, 3, 'gray')
  })
  g.rect(0, feet + 1, a.W, 2, 'gray')
  let px = ROPE_END_X
  let py = hand
  for (let k = 1; k <= 10; k++) {
    const u = k / 10
    const x = a.lerp(ROPE_END_X, a.W - ROPE_END_X, u)
    const y = hand + (low - hand) * Math.sin(Math.PI * u)
    g.line(Math.round(px), Math.round(py), Math.round(x), Math.round(y), 'orange')
    px = x
    py = y
  }
}

function drawPond(s, g, a) {
  g.rect(0, FIELD_TOP, a.W, FIELD_BOTTOM - FIELD_TOP, 'blue')
  const pts = []
  for (let k = 0; k < 16; k++) {
    const ang = (k * Math.PI * 2) / 16
    pts.push([Math.round(s.raftX + Math.cos(ang) * RAFT_RX), Math.round(s.raftY + Math.sin(ang) * RAFT_RY)])
  }
  g.poly(pts, 'gray')
  for (let k = -3; k <= 3; k++) {
    const x = Math.round(s.raftX + k * 18)
    const h = Math.round(RAFT_RY * Math.sqrt(Math.max(0, 1 - (k * 18 * k * 18) / (RAFT_RX * RAFT_RX))))
    g.line(x, s.raftY - h + 2, x, s.raftY + h - 2, 'panel')
  }
}

function drawAttic(s, g, a) {
  g.line(0, FIELD_TOP + 30, a.W / 2, FIELD_TOP, 'gray')
  g.line(a.W / 2, FIELD_TOP, a.W, FIELD_TOP + 30, 'gray')
  g.rect(0, FIELD_BOTTOM - 2, a.W, 2, 'gray')
}

function drawCrates(s, g, a) {
  g.alpha(0.8)
  s.objs.forEach(function (o) {
    const x = Math.round(o.x - CRATE_W / 2)
    const y = Math.round(o.y - CRATE_H / 2)
    g.rect(x, y, CRATE_W, CRATE_H, 'gray')
    g.frame(x, y, CRATE_W, CRATE_H, 'white')
    g.line(x, y, x + CRATE_W - 1, y + CRATE_H - 1, 'panel')
  })
  g.alpha(1)
}

// L'œil dort, s'ouvre en orange 1 s avant le flash (E11), puis flashe une seule fois (F14).
function drawEye(s, g, a) {
  const x = a.W / 2
  const y = FIELD_TOP + 12
  if (s.flashed) {
    g.alpha(0.3)
    g.rect(0, FIELD_TOP, a.W, FIELD_BOTTOM - FIELD_TOP, 'white')
    g.alpha(1)
  }
  if (s.clock < s.eyeT - EYE_WARN && !s.flashed) {
    g.line(x - 9, y, x + 9, y, 'white')
    return
  }
  g.circle(x, y, 9, 'white')
  g.ring(x, y, 10, 'orange')
  g.circle(x, y + 1, 4, 'black')
}

function drawWardrobe(s, g, a) {
  g.rect(0, FIELD_TOP + 2, a.W, 2, 'gray')
  for (let k = 0; k < 9; k++) g.line(18 + k * 36, FIELD_TOP + 4, 18 + k * 36, FIELD_TOP + 10, 'gray')
  g.frame(6, 60, 24, 60, 'white')
  g.frame(a.W - 30, 60, 24, 60, 'white')
}

// Four et jauge : la zone à viser est encadrée de blanc, la forme suffit à la lire dans tous les styles (Q2).
function drawOvens(s, g, a) {
  const barTop = 50
  const len = 42
  a.players.forEach(function (p) {
    const z = s.ppl[p.id]
    const x = Math.round(z.x)
    g.rect(x - 10, 100, 20, 18, 'gray')
    g.rect(x - 7, 104, 14, 10, z.held ? 'orange' : 'panel')
    g.frame(x - 3, barTop, 6, len + 2, 'white')
    const h = Math.round(z.gauge * len)
    if (h > 0) g.rect(x - 2, barTop + 1 + len - h, 4, h, p.color)
    g.frame(x - 6, Math.round(barTop + 1 + len - s.zoneHi * len), 12, Math.max(2, Math.round((s.zoneHi - s.zoneLo) * len)), 'white')
    if (z.state === 1) g.rect(x - 6, 96, 12, 4, 'yellow')
  })
}

function drawGarden(s, g, a) {
  for (let k = 0; k < 5; k++) g.rect(0, FIELD_TOP + 12 + k * 28, a.W, 6, 'panel')
}

function drawPumpkins(s, g, a) {
  s.objs.forEach(function (o) {
    const x = Math.round(o.x)
    const y = Math.round(o.y)
    if (o.t > 0) {
      const d = x < a.W / 2 ? 1 : -1
      g.poly([[x + d * 13, y - 5], [x + d * 21, y], [x + d * 13, y + 5]], 'orange')
    }
    drawShadow(g, x, y + 6, 7)
    g.circle(x, y, PUMPKIN_RADIUS, 'orange')
    g.line(x - 3, y - 7, x - 3, y + 7, 'red')
    g.line(x + 3, y - 7, x + 3, y + 7, 'red')
    g.rect(x - 1, y - PUMPKIN_RADIUS - 3, 3, 4, 'gray')
  })
}

function drawTiles(s, g, a) {
  const tw = tileW(a)
  const th = tileH()
  for (let c = 0; c < TILE_COLS * TILE_ROWS; c++) {
    const col = c % TILE_COLS
    const row = Math.floor(c / TILE_COLS)
    g.rect(Math.round(EDGE + col * tw), Math.round(FIELD_TOP + row * th), Math.ceil(tw), Math.ceil(th), (col + row) % 2 === 0 ? 'panel' : 'bg')
  }
  const next = s.swapped < s.swaps.length && s.clock >= s.swaps[s.swapped].t - TILE_WARN ? s.swaps[s.swapped].tiles : []
  const blinkOn = Math.floor(a.t * BULB_BLINK_RATE) % 2 === 0
  s.objs.forEach(function (o) { drawStarTile(g, a, o.x, 1) })
  if (blinkOn) next.forEach(function (c) { drawStarTile(g, a, c, 0.5) })
}

function drawStarTile(g, a, c, alpha) {
  const tw = tileW(a)
  const th = tileH()
  const x = EDGE + (c % TILE_COLS) * tw
  const y = FIELD_TOP + Math.floor(c / TILE_COLS) * th
  g.alpha(alpha)
  g.frame(Math.round(x + 1), Math.round(y + 1), Math.floor(tw) - 2, Math.floor(th) - 2, 'white')
  g.sprite(STAR, Math.round(x + tw / 2 - 5), Math.round(y + th / 2 - 5), { scale: 2 })
  g.alpha(1)
}

function drawUnder(s, g, a) {
  const k = s.kind
  if (k === DODGE) drawBalconies(s, g, a)
  if (k === MASH) {
    drawFair(s, g, a)
    drawBalloons(s, g, a)
  }
  if (k === REDLIGHT) {
    drawRoad(s, g, a)
    drawLight(s, g, a)
  }
  if (k === AIM) drawBooth(s, g, a)
  if (k === RACE) drawTrack(s, g, a)
  if (k === FREEZE) drawMuseum(s, g, a)
  if (k === PUSH) drawPond(s, g, a)
  if (k === HIDE) drawAttic(s, g, a)
  if (k === HATS) drawWardrobe(s, g, a)
  if (k === GAUGE) drawOvens(s, g, a)
  if (k === FLEE) drawGarden(s, g, a)
  if (k === TILES) drawTiles(s, g, a)
}

function drawOver(s, g, a) {
  const k = s.kind
  if (k === DODGE) drawPots(s, g, a)
  if (k === CATCH) drawBakery(s, g, a)
  if (k === JUMP) drawRope(s, g, a)
  if (k === HIDE) {
    drawCrates(s, g, a)
    drawEye(s, g, a)
  }
  if (k === FLEE) drawPumpkins(s, g, a)
  if (k === AIM) drawSights(s, g, a)
}

function zigY(s, a, z) {
  if (s.kind === JUMP && z.air > 0) return z.y - JUMP_HEIGHT * Math.sin(Math.PI * (1 - z.air / JUMP_SECONDS))
  if (s.phase === 'result' && z.state === 1) return z.y - 3 * Math.abs(Math.sin(a.t * 12))
  return z.y
}

function drawHat(g, x, y, r, kind) {
  g.rect(x - 4, y - r - 6, 8, 5, 'yellow')
  g.rect(x - 6, y - r - 2, 12, 2, 'yellow')
  if (kind === 2) g.line(x - 4, y - r - 3, x + 3, y - r - 3, 'white')
}

// Raté : le Zigoto s'aplatit, yeux en croix (T4) ; sinon rond, deux yeux qui regardent où il va.
function drawZig(s, g, a, p) {
  const z = s.ppl[p.id]
  const r = radiusOf(s, a)
  const x = Math.round(z.x)
  const y = Math.round(zigY(s, a, z))
  drawShadow(g, z.x, z.y + r * 0.7, r * 0.9)
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  if (z.state === 2) {
    const fy = Math.round(z.y) + r - 4
    g.rect(x - r - 2, fy, 2 * r + 4, 5, p.color)
    g.line(x - 4, fy + 1, x - 2, fy + 3, 'black')
    g.line(x - 4, fy + 3, x - 2, fy + 1, 'black')
    g.line(x + 2, fy + 1, x + 4, fy + 3, 'black')
    g.line(x + 2, fy + 3, x + 4, fy + 1, 'black')
  } else {
    g.circle(x, y, r, p.color)
    const look = z.face > 0 ? 1 : 0
    g.rect(x - 3, y - 3, 2, 3, 'white')
    g.rect(x + 1, y - 3, 2, 3, 'white')
    g.rect(x - 3 + look, y - 2, 1, 2, 'black')
    g.rect(x + 1 + look, y - 2, 1, 2, 'black')
  }
  g.alpha(1)
  if (z.deny > 0) g.ring(x, y, r + 3, 'white')
  if (s.kind === HATS && z.hat > 0 && s.phase !== 'intro') drawHat(g, x, y, r, z.hat)
  else if (s.lead === p.id) g.sprite(CROWN, x - 5, y - r - 7, { scale: 2 })
  if (z.star) g.sprite(STAR, x - 2, y - r - STAR_RISE)
}

function tagSpot(s, a, z, i) {
  const r = radiusOf(s, a)
  if (s.kind === AIM && s.phase !== 'intro') return { x: z.sx, y: z.sy + 13 }
  if (s.kind === REDLIGHT && s.phase !== 'intro') return { x: z.x < a.W / 2 ? z.x + 34 : z.x - 34, y: z.y }
  const lined = s.phase === 'intro' || LINED_KINDS.indexOf(s.kind) >= 0
  const drop = lined && a.players.length >= TAG_STAGGER_FROM && i % 2 === 1 ? TAG_STAGGER : 0
  const below = z.y + r + 7 + drop
  return { x: z.x, y: below > FIELD_BOTTOM + 2 ? z.y - r - TAG_RISE : below }
}

// Ampoules du rideau : blanches, puis rouges et orange en alternance à 2 Hz sur les 10 dernières secondes (D7, F14).
function drawBulbs(s, g, a) {
  const last = inLastStretch(s, a)
  const blink = Math.floor(a.t * BULB_BLINK_RATE) % 2 === 0
  for (let k = 0; k < BULBS; k++) {
    const x = Math.round(6 + (k * (a.W - 12)) / (BULBS - 1)) - 1
    if (last) g.rect(x - 1, 14, 4, 4, (k % 2 === 0) === blink ? 'red' : 'orange')
    else g.rect(x, 15, 2, 2, 'white')
  }
}

function drawCurtain(g, a, open) {
  const w = Math.round((a.W / 2) * (1 - open))
  if (w <= 0) return
  g.rect(0, a.top, w, a.H - a.top, 'panel')
  g.rect(a.W - w, a.top, w, a.H - a.top, 'panel')
  for (let x = CURTAIN_W / 2; x < w; x += CURTAIN_W) {
    g.line(Math.round(x), a.top, Math.round(x), a.H - 1, 'gray')
    g.line(Math.round(a.W - x), a.top, Math.round(a.W - x), a.H - 1, 'gray')
  }
}

// Madame Minute, réveil à moustache, sonne au lever de rideau ; le nom du cabaret vient de l'option (J3, J4).
function drawIntro(s, g, a) {
  drawCurtain(g, a, 0)
  const x = a.W / 2 + Math.round(Math.sin(a.t * 40))
  g.text('CABARET', a.W / 2, SIGN_Y - 18, 'white', { size: 2, align: 'center' })
  const name = String(a.opt.salle)
  if (name.length > 0) g.text(name, a.W / 2, SIGN_Y, 'cyan', { size: 2, align: 'center' })
  g.circle(x - 14, 82, 5, 'gray')
  g.circle(x + 14, 82, 5, 'gray')
  g.circle(x, 98, 16, 'white')
  g.ring(x, 98, 17, 'gray')
  g.line(x, 98, x, 87, 'black')
  g.line(x, 98, x + 9, 98, 'black')
  g.rect(x - 10, 104, 8, 3, 'black')
  g.rect(x + 2, 104, 8, 3, 'black')
}

// Le mot géant tient la scène pendant l'annonce ; en jeu, il reste rappelé en haut (G3, G4).
function drawWords(s, g, a) {
  const word = KINDS[s.kind].word
  if (s.phase === 'card') {
    const y = cuesTier(s) ? WORD_Y_CUED : WORD_Y
    g.alpha(0.85)
    g.rect(0, y - 8, a.W, 37, 'panel')
    g.alpha(1)
    g.glow(true)
    g.text(word, a.W / 2, y, isFinale(s) ? 'yellow' : 'white', { size: WORD_SIZE, align: 'center' })
    g.glow(false)
  } else if (s.phase === 'play' || s.phase === 'result') {
    g.text(word, a.W / 2, REMIND_Y, 'white', { size: 2, align: 'center' })
    if (isFinale(s)) g.text('X3', a.W - EDGE, REMIND_Y, 'yellow', { size: 2, align: 'right' })
  }
}

function drawRound(s, g, a) {
  g.clear('bg')
  const order = a.players.slice().sort(function (p, q) { return s.ppl[p.id].y - s.ppl[q.id].y })
  if (s.phase === 'intro') drawIntro(s, g, a)
  else drawUnder(s, g, a)
  if (s.phase === 'card' && s.idx === 0) drawCurtain(g, a, 1 - s.phaseT / cardLen(s))
  order.forEach(function (p) { drawZig(s, g, a, p) })
  if (s.phase !== 'intro') drawOver(s, g, a)
  a.players.forEach(function (p) {
    const t = tagSpot(s, a, s.ppl[p.id], p.id)
    g.tag(p, Math.round(t.x), Math.round(t.y))
  })
  drawBulbs(s, g, a)
  drawWords(s, g, a)
}

// ===== Robots : une règle par défi, avec un temps de réaction et une part d'erreur tirés d'un hachage. =====

function botNoise(a, p, salt) {
  const v = Math.sin(a.frame * HASH_MUL_FRAME + p.id * HASH_MUL_ID + salt) * HASH_SCALE
  return v - Math.floor(v)
}

function toward(z, x, y) {
  const dx = x - z.x
  const dy = y - z.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < BOT_NEAR) return { x: 0, y: 0, a: false }
  return { x: dx / d, y: dy / d, a: false }
}

function away(a, z, x, y) {
  const go = toward(z, x, y)
  // Loin du danger, mais rappelé vers le centre pour ne pas finir coincé dans un coin.
  const back = toward(z, a.W / 2, (FIELD_TOP + FIELD_BOTTOM) / 2)
  const vx = -go.x + back.x * 0.5
  const vy = -go.y + back.y * 0.5
  const d = Math.max(0.001, Math.sqrt(vx * vx + vy * vy))
  return { x: vx / d, y: vy / d, a: false }
}

function nearestObj(s, a, z, ok) {
  let best = null
  let bestD = Infinity
  s.objs.forEach(function (o) {
    const d = a.dist(z.x, z.y, o.x, o.y)
    if (ok(o) && d < bestD) {
      best = o
      bestD = d
    }
  })
  return best
}

function nearestRival(s, a, i, ok) {
  const z = s.ppl[i]
  let best = -1
  let bestD = Infinity
  s.ppl.forEach(function (q, j) {
    const d = a.dist(z.x, z.y, q.x, q.y)
    if (j !== i && q.state !== 2 && ok(q) && d < bestD) {
      best = j
      bestD = d
    }
  })
  return best
}

// Chance fixée pour un moment donné (un feu rouge, un passage de corde) : le robot rate parfois, toujours pareil.
function botLuck(p, salt) {
  const v = Math.sin(salt * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return v - Math.floor(v)
}

const IDLE = { x: 0, y: 0, a: false }

function botDodge(s, a, z) {
  const pot = nearestObj(s, a, z, function (o) { return o.t > 0 })
  if (pot !== null && a.dist(z.x, z.y, pot.x, pot.y) < POT_RADIUS + 16) return away(a, z, pot.x, pot.y)
  return IDLE
}

function botMash(s, a, z, p) {
  return { x: 0, y: 0, a: (a.frame + p.id * 3) % BOT_MASH_FRAMES < BOT_MASH_FRAMES / 2 }
}

function botRedlight(s, a, z, p) {
  const late = botLuck(p, s.idx * 31 + Math.floor(s.clock)) < BOT_MISS_SHARE
  const stop = s.light === 2 && s.redT > (late ? LIGHT_GRACE + 0.1 : 0.15)
  return { x: stop ? 0 : s.dir, y: 0, a: false }
}

function botAim(s, a, z, p) {
  const sight = { x: z.sx, y: z.sy }
  const sock = nearestObj(s, a, sight, function (o) { return o.owner < 0 })
  if (sock === null) return IDLE
  const go = toward(sight, sock.x, sock.y)
  go.a = !z.fired && a.dist(sight.x, sight.y, sock.x, sock.y) < SOCK_RADIUS - 2 && botNoise(a, p, 1) < BOT_REACT_CHANCE * 3
  return go
}

function botRace(s) {
  return { x: s.dir, y: 0, a: false }
}

function botCatch(s, a, z, p) {
  if (z.state !== 0) return IDLE
  const o = nearestObj(s, a, z, function (q) { return q.t >= 0 && q.owner < 0 })
  const go = o === null ? IDLE : toward(z, o.x, o.y)
  const rival = nearestRival(s, a, p.id, function () { return true })
  const close = rival >= 0 && a.dist(z.x, z.y, s.ppl[rival].x, s.ppl[rival].y) < BOT_SHOVE_RANGE
  return { x: go.x, y: go.y, a: close && z.cool <= 0 && botNoise(a, p, 2) < BOT_REACT_CHANCE }
}

function botJump(s, a, z, p) {
  const period = ROPE_PERIOD[tierOf(s)]
  const pass = Math.max(0, Math.ceil((s.ropeT - ROPE_FIRST) / period))
  const delta = ROPE_FIRST + pass * period - s.ropeT
  const skip = botLuck(p, s.idx * 17 + pass) < BOT_MISS_SHARE
  return { x: 0, y: 0, a: !skip && z.air <= 0 && delta < BOT_JUMP_LEAD && delta > BOT_JUMP_LEAD - 0.15 }
}

function botPush(s, a, z, p) {
  const dx = (z.x - s.raftX) / RAFT_RX
  const dy = (z.y - s.raftY) / RAFT_RY
  if (dx * dx + dy * dy > 0.2) return toward(z, s.raftX, s.raftY)
  const rival = nearestRival(s, a, p.id, function () { return true })
  if (rival < 0) return IDLE
  const q = s.ppl[rival]
  const go = toward(z, q.x, q.y)
  go.a = a.dist(z.x, z.y, q.x, q.y) < BOT_SHOVE_RANGE && z.cool <= 0 && botNoise(a, p, 3) < BOT_REACT_CHANCE * 2
  return go
}

function botHide(s, a, z, p) {
  const crate = nearestObj(s, a, z, function () { return true })
  if (crate === null) return IDLE
  const go = toward(z, crate.x, crate.y)
  const rival = nearestRival(s, a, p.id, function (q) { return inCrate(crate, q) })
  go.a = rival >= 0 && inCrate(crate, z) && z.cool <= 0 && botNoise(a, p, 4) < BOT_REACT_CHANCE
  return go
}

function botHats(s, a, z, p) {
  const want = z.hat > 0
  const rival = nearestRival(s, a, p.id, function (q) { return want ? q.hat === 0 : q.hat > 0 && q.shield <= 0 })
  if (rival < 0) return IDLE
  const q = s.ppl[rival]
  return want ? away(a, z, q.x, q.y) : toward(z, q.x, q.y)
}

function botGauge(s, a, z, p) {
  if (z.state !== 0) return IDLE
  const luck = botLuck(p, s.idx * 13)
  if (!z.held && s.clock < 0.3 + luck * 0.6) return IDLE
  const target = (s.zoneLo + s.zoneHi) / 2 + (luck - 0.5) * (s.zoneHi - s.zoneLo) * 1.6
  return { x: 0, y: 0, a: z.gauge < target }
}

function botFlee(s, a, z) {
  const o = nearestObj(s, a, z, function () { return true })
  if (o !== null && a.dist(z.x, z.y, o.x, o.y) < 70) return away(a, z, o.x, o.y)
  return IDLE
}

function botTiles(s, a, z) {
  let best = null
  let bestD = Infinity
  s.objs.forEach(function (o) {
    const x = EDGE + ((o.x % TILE_COLS) + 0.5) * tileW(a)
    const y = FIELD_TOP + (Math.floor(o.x / TILE_COLS) + 0.5) * tileH()
    const d = a.dist(z.x, z.y, x, y)
    if (d < bestD) {
      best = { x: x, y: y }
      bestD = d
    }
  })
  return best === null ? IDLE : toward(z, best.x, best.y)
}

function botIdle() {
  return IDLE
}

const BOTS = [botDodge, botMash, botRedlight, botAim, botRace, botIdle, botCatch, botJump, botPush, botHide, botHats, botGauge, botFlee, botTiles]

function botInput(s, p, a) {
  if (s.phase !== 'play') return IDLE
  const z = s.ppl[p.id]
  return BOTS[s.kind](s, a, z, p)
}

Arcadian.game({
  title: 'Micro Folies',
  tagline: 'Réussis un max de défis éclair, de plus en plus vite',
  players: { min: 1, max: 8 },
  controls: 'stick+a',
  duration: 85,
  genre: ['reflexe', 'libre'],
  tags: ['micro-defis', 'chaos', 'cabaret', 'eclair', 'fete'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'papier',
  music: 'fete',
  // NOTE 2026-11 : A n'a qu'un rôle, « Agir » ; le mot géant dit lequel à chaque défi (C4, C5).
  howto: {
    aim: 'Marque un point par défi réussi, trois en finale',
    pad: { stick: 'Se déplacer', a: 'Agir' },
    tips: ['Lis le mot géant : il dit quoi faire', 'Une étoile sur toi ? Ton défi réussi compte double'],
  },
  options: {
    salle: { label: 'Nom du cabaret', type: 'text', max: 12, default: 'LE TRAC' },
    finale: { label: 'Finale triple', type: 'toggle', default: true, labels: { true: 'Finale triplée', false: 'Sans finale' } },
    duels: { label: 'Défis en duel', type: 'toggle', default: true, labels: { true: 'Avec duels', false: 'Sans duels' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
