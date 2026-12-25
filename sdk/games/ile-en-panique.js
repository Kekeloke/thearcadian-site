// Île en Panique : jeu officiel Arcadian, manche chacun pour soi où une catastrophe tirée au sort frappe l'île.
// Rôle : de 1 à 8 naufragés survivent à six catastrophes (vague, météores, tornade, lave, orage, crabes) ; touché,
// on devient mouette jusqu'à la catastrophe suivante ; la finale lâche deux catastrophes à la fois.
// Contrat : sdk/SPEC.md (règles A à L, T), §8 v1.6 (a.announce, a.award, a.sfx avec step), §16 (style, music).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ;
// draw et bot ne font que lire ; chaque danger se voit au moins 0,7 s avant de toucher (E11, C11).
// Testé par : npm run validate -- sdk/games/ile-en-panique.js ; node scripts/make-shots.js ile-en-panique ; scripts/test-sdk.js.

// Terrain : l'île tient dans la zone utile, avec une marge (F9, E12) ; on ne court que sur le sable.
const EDGE_MARGIN = 4
const BODY_HALF = 5
const HIT_RADIUS = 4
const CONTACT_DIST = 10
const SPAWN_GAP = 22
const PLACE_TRIES = 50
const SHORE_STEPS = 50

const RUN_SPEED = 72
const GULL_SPEED = 96
const DEAD_ZONE = 0.2
const SOFT_SAND_FACTOR = 0.85
const WIND_DRIFT = 10

// Bousculade : le contact pousse, plus fort quand on court (T12) ; l'élan s'éteint en une demi-seconde.
const SHOVE_SPEED = 70
const SHOVE_RUN_BONUS = 50
const KNOCK_DECAY = 6
const KNOCK_STOP = 2
const SHOVE_COOLDOWN = 0.4
const SHOVE_CREDIT_SECONDS = 1.5
const GULL_SHOVE = 60
const GULL_COOLDOWN = 1.2

// Cycle : annonce et alerte, catastrophe, accalmie ; la finale à deux catastrophes est la dernière que le chrono
// laisse passer (T8). Une seconde de marge couvre les arrondis du pas fixe.
const INTRO_SECONDS = 3.5
const WARN_SECONDS = 2
const ACTIVE_SECONDS = 14
const CALM_SECONDS = 3.2
const MIN_ACTIVE = 5
const FINAL_SLACK = 1
const LAST_SECONDS = 10

// Points : la survie vaut plus à chaque catastrophe (E6), double en finale ; le dernier debout empoche une prime.
const SURVIVE_BASE = 2
const LAST_BONUS = 5
const FINAL_FACTOR = 2
const SHELL_POINTS = 1
const SHELL_BASE = 4
const SHELL_PICK = 8
const SHELL_CLEARANCE = 14
const LEADER_CLEARANCE = 40
const MAX_SHELLS = 20
const STREAK_MAX = 12
const BUOY_PICK = 9
const BUOY_INVULN = 1
const RETURN_INVULN = 1.5
const FLING_SECONDS = 0.6

// Vague : un côté hachuré pendant l'alerte, l'eau monte en 5 s, reste 4 s, reflue en 3 s ; seuls les rochers abritent.
const WAVE_IN = 5
const WAVE_HOLD = 4
const WAVE_OUT = 3
// NOTE 2026-11 : de 3 à 5 rochers quel que soit l'effectif, chacun avait le sien jusqu'à 5 joueurs et personne
// ne se bousculait. Un rocher pour deux naufragés (un de plus au hasard) : dès 3 joueurs, on se serre (T12).
const ROCK_MIN = 2
const ROCK_MAX = 5
const PLAYERS_PER_ROCK = 2
const ROCK_RADIUS = 9
const ROCK_RADIUS_HIGH = 7
const ROCK_GAP = 34
const ROCK_CLEARANCE = 24

// Météores : ombre au sol 1,0 s, 0,7 s au plus dense (E11) ; une partie vise les vivants (rester immobile perd).
const METEOR_WARN_START = 1.0
const METEOR_WARN_END = 0.7
const METEOR_EVERY_START = 0.9
const METEOR_EVERY_END = 0.5
const METEOR_RADIUS = 10
const METEOR_AIM_SHARE = 0.5
const AIM_JITTER = 8
const MAX_METEORS = 60
const PLAYERS_PER_EXTRA = 3

// Tornade : toujours visible, elle poursuit un vivant tiré au sort et aspire ; seul son cœur fait tomber.
const TORNADO_SPEED_START = 30
const TORNADO_SPEED_END = 46
const TORNADO_RETARGET = 2.5
const TORNADO_PULL_RADIUS = 72
const TORNADO_PULL = 40
const TORNADO_CORE = 8
const TORNADO_SPAWN_GAP = 80

// Lave : grille de cases de 16 px ; une case se fissure 1 s (orange), puis brûle 3 s (rouge).
const CELL = 16
const CELL_COLS = 20
const CELL_ROWS = 10
const CRACK_SECONDS = 1
const BURN_SECONDS = 3
const LAVA_EVERY_START = 1.0
const LAVA_EVERY_END = 0.65
const LAVA_AIM_SHARE = 0.5
const MAX_LAVA = 200

// Orage : cercle rouge 1 s avant l'éclair ; une fois sur trois il vise le meneur (T5).
const BOLT_WARN_START = 1.0
const BOLT_WARN_END = 0.8
const BOLT_EVERY_START = 1.0
const BOLT_EVERY_END = 0.6
const BOLT_RADIUS = 13
const BOLT_LEADER_SHARE = 0.34
const PLAYERS_PER_BOLT = 2
const MAX_BOLTS = 20
const BOLT_FLASH = 0.25

// Crabes : flèches de poussière sur un couloir 1 s avant la charge ; un troupeau de trois traverse l'île.
const LANE_COUNT = 5
const CRAB_WARN = 1.0
const CRAB_EVERY_START = 1.6
const CRAB_EVERY_END = 1.0
const CRAB_SPEED = 150
const CRAB_HERD = 3
const CRAB_GAP = 22
const CRAB_HALF_W = 7
const CRAB_HALF_H = 11
const CRAB_AIM_SHARE = 0.5
const MAX_HERDS = 12

// Option « Chaos » : 1 espace les dangers de 30 %, 5 les resserre d'autant.
const CHAOS_MID = 3
const CHAOS_STEP = 0.15

// Annonces (G8) : 3 s d'écart au moins, un peu plus pour la marge ; une annonce qui attend trop est oubliée.
const ANNOUNCE_GAP_FRAMES = 186
const ANNOUNCE_STALE_FRAMES = 90
const MAX_ANNOUNCES = 4
// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const AWARD_EVERY_FRAMES = 60
const GULL_TITLE_MIN = 5

// Retours (F12 ; F13 : une secousse de 6 seulement pour l'arrivée de la finale).
const RUMBLE_OUT_MS = 300
const RUMBLE_BUOY_MS = 120
const BURST_OUT = 16
const BURST_SHELL = 8
const BURST_BUOY = 12
const BURST_IMPACT = 8
const SHAKE_SHOVE = 2
const SHAKE_SHOVE_SECONDS = 0.15
const SHAKE_OUT = 3
const SHAKE_OUT_SECONDS = 0.2
const SHAKE_FINAL = 6
const SHAKE_FINAL_SECONDS = 0.4
const POPUP_RISE = 10
const MUSIC_START = 0.3

// Dessin.
const SPAN_STEP = 2
const SAND_ALPHA = 0.45
const FOAM_ALPHA = 0.5
const RIPPLE_COUNT = 24
const RIPPLE_MUL_X = 71.37
const RIPPLE_MUL_Y = 29.13
const RIPPLE_FRAMES = 120
const RIPPLE_PHASE = 11
const SIGN_ALPHA = 0.12
const SIGN_RISE = 10
const RED_SKY_ALPHA = 0.12
const HATCH_DEPTH = 26
const HATCH_STEP = 8
const HATCH_ALPHA = 0.5
const CREST_WIDTH = 3
const WATER_ALPHA = 0.55
const BLINK_SECONDS = 0.1
const GULL_ALPHA = 0.5
const GULL_FLAP_FRAMES = 20
const DISCONNECTED_ALPHA = 0.35
const ZONE_ALPHA = 0.2
const ZONE_ALPHA_GROW = 0.3
const TORNADO_RINGS = 4
const TORNADO_SPIN = 6
const TAG_RISE = 9
const TAG_LINE = 8
const TAG_TRIES = 8
const TAG_BELOW = 10
const GLYPH_WIDTH = 6
const STATUS_Y = 17
const RULE_Y = 27
const RULE_TEXT_SECONDS = 2.5
const BUOY_RING = 7
const PULSE_FRAMES = 30
const ARROW_STEP = 24
const ARROW_LEN = 6

// Robot : il réagit en 0,3 s et rate une alerte sur sept, comme un joueur distrait (pseudo-hasard, jamais a.rand).
const BOT_REACT_SECONDS = 0.3
const BOT_MISS_CHANCE = 0.14
const BOT_MARGIN = 8
const BOT_DANGER_MIN = 0.05
const BOT_STOP = 3
const BOT_TORNADO_FLEE = 90
const BOT_LAVA_REACH = 14
// Mouette robot : elle frôle sa cible par un côté qui lui est propre, et se range au-dessus de la mer hors catastrophe.
const BOT_GULL_ORBIT = 6
const BOT_HOME_RADIUS = 60
const HASH_MUL_X = 12.9898
const HASH_MUL_Y = 78.233
const HASH_MUL_ID = 37.719
const HASH_SCALE = 43758.5453

// Formes de l'île (T10) : ellipses de sable [x, y, rx, ry] ; un trou est de la mer (baie du croissant, lagon).
const SHAPES = [
  { name: 'ILE RONDE', isles: [[160, 97, 134, 74]], holes: [] },
  { name: 'CROISSANT', isles: [[150, 97, 134, 74]], holes: [[262, 97, 74, 44]] },
  { name: 'ARCHIPEL', isles: [[84, 97, 72, 66], [236, 97, 72, 66], [160, 97, 44, 13]], holes: [] },
  { name: 'ATOLL', isles: [[160, 97, 136, 76]], holes: [[160, 97, 52, 26]] },
]

// Règle du moment, écrite en petit sous le bandeau au départ (trois mots au plus, G3).
const RULE_NONE = 0
const RULE_WIND = 1
const RULE_SOFT = 2
const RULE_HIGH = 3
const RULE_NAMES = ['', "VENT D'EST", 'SABLE MOU', 'MAREE HAUTE']

const KINDS = ['wave', 'meteor', 'tornado', 'lava', 'bolt', 'crab']
const KIND_NAMES = {
  wave: 'RAZ-DE-MAREE',
  meteor: 'METEORES',
  tornado: 'TORNADE',
  lava: 'SOL DE LAVE',
  bolt: 'ORAGE',
  crab: 'CRABES GEANTS',
}
// Le bon geste de chaque catastrophe, sous son nom pendant l'alerte et ses premières secondes (E2, T2) : rien
// d'autre ne dit qu'un rocher abrite de la vague. Trois mots au plus (G3), une ligne par catastrophe en finale.
const KIND_HINTS = {
  wave: 'AUX ROCHERS !',
  meteor: 'FUYEZ LES OMBRES',
  tornado: 'FUYEZ LA TORNADE',
  lava: 'QUITTEZ LES FISSURES',
  bolt: 'FUYEZ LES CERCLES',
  crab: 'SORTEZ DU COULOIR',
}
const HINT_SECONDS = 2
const HINT_LINE = 10
// Titres de fin (E15, T9) : un exploit, un style, ou l'échec drôle qui vous a le plus souvent fait tomber.
const HIT_TITLES = {
  wave: 'BOIT LA TASSE',
  meteor: 'CIBLE MOUVANTE',
  tornado: 'CERF-VOLANT',
  lava: 'PIEDS GRILLES',
  bolt: 'PARATONNERRE',
  crab: 'AIMANT A CRABES',
}
const FALLBACK_TITLE = 'RESCAPE'

const CASTAWAY = [
  '...####...',
  '..######..',
  '..wkwwkw..',
  '..wwwwww..',
  '...wwww...',
  '.########.',
  'w.######.w',
  '..######..',
  '..##..##..',
  '..ww..ww..',
]

const GULL_UP = [
  '#..........#',
  '##........##',
  '.##......##.',
  '..###ww###..',
  '....#ww#....',
  '.....ww.....',
  '.....ss.....',
  '............',
]

const GULL_DOWN = [
  '............',
  '............',
  '.....ww.....',
  '..###ww###..',
  '.##.#ww#.##.',
  '##...ww...##',
  '#....ss....#',
  '............',
]

const SHELL = [
  '..yyy..',
  '.ywywy.',
  'yywywyy',
  'ywywywy',
  '.yyyyy.',
  '..yyy..',
]

// Crabe géant, dessiné au double : rouge et orange, la couleur du danger (F7).
const CRAB = [
  'rr.......rr',
  'r.r.....r.r',
  '.rrooooorr.',
  '..owooowo..',
  '.ooooooooo.',
  'o.o.o.o.o.o',
]
const CRAB_SCALE = 2
const CRAB_ROWS = [-5, 5, 0]
// Repli sûr (I8) : un point du haut de la première ellipse, du sable dans les quatre formes (hors baie et lagon).
const SAFE_RISE = 0.6

function centerX(a) {
  return a.W / 2
}

function centerY(a) {
  return a.top + (a.H - a.top) / 2
}

function inEllipse(e, x, y) {
  const dx = (x - e[0]) / e[2]
  const dy = (y - e[1]) / e[3]
  return dx * dx + dy * dy <= 1
}

// Le sable : dans une ellipse de l'île, hors des trous, et loin des bords de l'écran (E12, F9).
function onLand(s, a, x, y) {
  if (x < EDGE_MARGIN + BODY_HALF || x > a.W - EDGE_MARGIN - BODY_HALF) return false
  if (y < a.top + EDGE_MARGIN + BODY_HALF || y > a.H - EDGE_MARGIN - BODY_HALF) return false
  const shape = SHAPES[s.shape]
  const inIsle = shape.isles.some(function (e) {
    return inEllipse(e, x, y)
  })
  return inIsle && !shape.holes.some(function (e) {
    return inEllipse(e, x, y)
  })
}

function safeSpot(s) {
  const e = SHAPES[s.shape].isles[0]
  return { x: e[0], y: e[1] - e[3] * SAFE_RISE }
}

// 50 essais au plus (I8) ; `ok` filtre la place (loin des joueurs, du meneur) ; null si rien ne convient.
function randomLandSpot(s, a, ok) {
  for (let k = 0; k < PLACE_TRIES; k++) {
    const x = a.lerp(EDGE_MARGIN, a.W - EDGE_MARGIN, a.rand())
    const y = a.lerp(a.top + EDGE_MARGIN, a.H - EDGE_MARGIN, a.rand())
    if (onLand(s, a, x, y) && (!ok || ok(x, y))) return { x: x, y: y }
  }
  return null
}

// Une mouette qui redevient naufragé se pose sur le sable le plus proche, sur la ligne vers le repli sûr.
function nearestLand(s, a, x, y) {
  const home = safeSpot(s)
  for (let k = 0; k <= SHORE_STEPS; k++) {
    const t = k / SHORE_STEPS
    const px = a.lerp(x, home.x, t)
    const py = a.lerp(y, home.y, t)
    if (onLand(s, a, px, py)) return { x: px, y: py }
  }
  return home
}

function farFromCast(s, a, x, y, gap) {
  return s.cast.every(function (f) {
    return f.out || a.dist(f.x, f.y, x, y) >= gap
  })
}

function makeCastaway(spot) {
  return {
    x: spot.x,
    y: spot.y,
    kx: 0,
    ky: 0,
    faceLeft: false,
    out: false,
    fling: 0,
    inv: 0,
    buoy: false,
    pushedBy: -1,
    pushedAt: -10,
    shoveCd: 0,
    gullCd: 0,
    streak: 0,
    st: { surv: 0, last: 0, shells: 0, shoves: 0, outT: 0, waves: 0, waveSurv: 0, hits: { wave: 0, meteor: 0, tornado: 0, lava: 0, bolt: 0, crab: 0 } },
  }
}

// Départs tirés au sort sur le sable, écartés les uns des autres : personne n'est avantagé (B3).
function placeCast(s, a) {
  a.players.forEach(function (p) {
    const spot = randomLandSpot(s, a, function (x, y) {
      return farFromCast(s, a, x, y, SPAWN_GAP)
    })
    s.cast.push(makeCastaway(spot === null ? safeSpot(s) : spot))
  })
}

// Ordre des catastrophes : les six sans remise, jamais deux fois de suite la même (T10).
function nextKind(s, a) {
  if (s.order.length === 0) {
    let fresh = a.shuffle(KINDS)
    if (fresh[0] === s.lastKind) fresh = fresh.slice(1).concat([fresh[0]])
    s.order = fresh
  }
  const kind = s.order.shift()
  s.lastKind = kind
  return kind
}

function initState(a) {
  const variants = a.opt.variants
  const s = {
    shape: variants ? a.randInt(0, SHAPES.length - 1) : 0,
    rule: variants ? a.randInt(0, RULE_NAMES.length - 1) : RULE_NONE,
    order: [],
    lastKind: '',
    cycle: 0,
    phase: 'intro',
    phaseT: INTRO_SECONDS,
    activeLen: ACTIVE_SECONDS,
    active: [],
    final: false,
    cast: [],
    rocks: [],
    shells: [],
    buoy: null,
    wave: null,
    meteors: [],
    tornado: null,
    lava: [],
    bolts: [],
    herds: [],
    next: { meteor: 0, lava: 0, bolt: 0, crab: 0 },
    annQ: [],
    annLast: -ANNOUNCE_GAP_FRAMES,
    sfxFrames: [],
    told: false,
    lastTick: -1,
    hot: false,
  }
  placeCast(s, a)
  queueAnnounce(s, a, SHAPES[s.shape].name, 'cyan')
  fillShells(s, a, -1)
  return s
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, step)
}

function queueAnnounce(s, a, text, color) {
  if (s.annQ.length >= MAX_ANNOUNCES) s.annQ.shift()
  s.annQ.push({ text: text, color: color, at: a.frame })
}

// G8 : une annonce part quand la précédente a 3 s ; celle qui a trop attendu ne veut plus rien dire.
function flushAnnounce(s, a) {
  s.annQ = s.annQ.filter(function (q) {
    return a.frame - q.at <= ANNOUNCE_STALE_FRAMES
  })
  if (s.annQ.length === 0 || a.frame - s.annLast < ANNOUNCE_GAP_FRAMES) return
  const q = s.annQ.shift()
  s.annLast = a.frame
  a.announce(q.text, q.color)
}

// Option « Chaos » : multiplie les intervalles entre deux dangers.
function chaosFactor(a) {
  return 1 + (CHAOS_MID - a.opt.chaos) * CHAOS_STEP
}

function livingIds(s, a) {
  return a.players
    .filter(function (p) {
      return !s.cast[p.id].out
    })
    .map(function (p) {
      return p.id
    })
}

// Le meneur (plus haut score, le premier à égalité) ; -1 quand personne n'a encore marqué.
function leaderId(s, a, livingOnly) {
  let best = -1
  let bestScore = 0
  a.players.forEach(function (p) {
    if (livingOnly && s.cast[p.id].out) return
    if (a.score(p) > bestScore) {
      best = p.id
      bestScore = a.score(p)
    }
  })
  return best
}

function shellCount(a) {
  return Math.min(MAX_SHELLS, SHELL_BASE + Math.ceil(a.players.length / 2))
}

// Les coquillages tombent loin des joueurs et jamais près du meneur (E9, rattrapage E6).
// Une fournée par catastrophe, partagée entre tous : la survie reste ce qui rapporte le plus.
function fillShells(s, a, lead) {
  const f = lead >= 0 ? s.cast[lead] : null
  for (let k = s.shells.length; k < shellCount(a); k++) {
    const spot = randomLandSpot(s, a, function (x, y) {
      return farFromCast(s, a, x, y, SHELL_CLEARANCE) && (f === null || a.dist(f.x, f.y, x, y) >= LEADER_CLEARANCE)
    })
    if (spot === null) return
    s.shells.push(spot)
  }
}

// Série de coquillages : la note monte d'un demi-ton à chacun et retombe au premier coup reçu (T7, H6).
function pickShells(s, a, p) {
  const f = s.cast[p.id]
  if (f.out) return
  s.shells = s.shells.filter(function (sh) {
    if (a.dist(f.x, f.y, sh.x, sh.y) >= SHELL_PICK) return true
    playSfx(s, a, 'coin', Math.min(f.streak, STREAK_MAX))
    f.streak = Math.min(STREAK_MAX, f.streak + 1)
    f.st.shells++
    a.addScore(p, SHELL_POINTS)
    a.burst(sh.x, sh.y, 'yellow', BURST_SHELL)
    a.popup(sh.x, sh.y - POPUP_RISE, '+' + SHELL_POINTS, 'yellow')
    return false
  })
}

// La bouée apparaît une fois par catastrophe, loin de tous et ailleurs à chaque fois (E9) ; elle encaisse un coup.
function spawnBuoy(s, a) {
  s.buoy = randomLandSpot(s, a, function (x, y) {
    return farFromCast(s, a, x, y, LEADER_CLEARANCE)
  })
}

function pickBuoy(s, a, p) {
  const f = s.cast[p.id]
  const b = s.buoy
  if (b === null || f.out || f.buoy || a.dist(f.x, f.y, b.x, b.y) >= BUOY_PICK) return
  f.buoy = true
  s.buoy = null
  playSfx(s, a, 'power')
  a.burst(b.x, b.y, 'yellow', BURST_BUOY)
  a.popup(b.x, b.y - POPUP_RISE, 'BOUEE', 'yellow')
  a.tell(p, 'BOUÉE !')
}

// Une chute qui suit de près une bousculade revient au pousseur : c'est le titre BULLDOZER (T13).
function creditShove(s, a, f) {
  if (f.pushedBy < 0 || a.t - f.pushedAt > SHOVE_CREDIT_SECONDS) return false
  const pusher = s.cast[f.pushedBy]
  pusher.st.shoves++
  a.popup(pusher.x, pusher.y - POPUP_RISE, 'BOUSCULE !', a.players[f.pushedBy].color)
  return true
}

// Touché : la bouée saute s'il en a une ; sinon il s'envole en tourbillon et devient mouette (T4, B8).
function hitPlayer(s, a, p, kind) {
  const f = s.cast[p.id]
  if (f.out || f.inv > 0) return
  f.streak = 0
  if (f.buoy) {
    f.buoy = false
    f.inv = BUOY_INVULN
    playSfx(s, a, 'hit')
    a.burst(f.x, f.y, 'yellow', BURST_BUOY)
    a.rumble(p, RUMBLE_BUOY_MS)
    a.tell(p, 'BOUÉE PERDUE')
    return
  }
  f.out = true
  f.fling = FLING_SECONDS
  f.kx = 0
  f.ky = 0
  f.st.hits[kind]++
  playSfx(s, a, 'lose')
  a.burst(f.x, f.y, p.color, BURST_OUT)
  a.rumble(p, RUMBLE_OUT_MS)
  // Le rôle de la mouette (T11) n'est écrit nulle part ailleurs : le téléphone le dit à la chute.
  a.tell(p, a.opt.gulls ? 'MOUETTE : BOUSCULE !' : 'MOUETTE !')
  if (creditShove(s, a, f)) a.shake(SHAKE_SHOVE, SHAKE_SHOVE_SECONDS)
  else a.shake(SHAKE_OUT, SHAKE_OUT_SECONDS)
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale }
}

// Glisse le long du rivage : chaque axe n'avance que s'il reste sur le sable (E12).
function slide(s, a, f, dx, dy) {
  if (onLand(s, a, f.x + dx, f.y)) f.x += dx
  if (onLand(s, a, f.x, f.y + dy)) f.y += dy
}

// Un joueur parti reste inerte là où il était (B7) ; le vent et les bousculades le déplacent encore.
function moveCastaway(s, a, p) {
  const f = s.cast[p.id]
  f.inv = Math.max(0, f.inv - a.dt)
  f.shoveCd = Math.max(0, f.shoveCd - a.dt)
  const stick = a.connected(p) ? readStick(a, p) : { x: 0, y: 0 }
  const speed = RUN_SPEED * (s.rule === RULE_SOFT ? SOFT_SAND_FACTOR : 1)
  const wind = s.rule === RULE_WIND ? -WIND_DRIFT : 0
  slide(s, a, f, (stick.x * speed + f.kx + wind) * a.dt, (stick.y * speed + f.ky) * a.dt)
  if (stick.x !== 0) f.faceLeft = stick.x < 0
  const decay = Math.max(0, 1 - KNOCK_DECAY * a.dt)
  f.kx = Math.abs(f.kx * decay) < KNOCK_STOP ? 0 : f.kx * decay
  f.ky = Math.abs(f.ky * decay) < KNOCK_STOP ? 0 : f.ky * decay
}

// La mouette survole tout l'écran ; pendant l'envol (tourbillon de la chute), elle ne se dirige pas encore.
function moveGull(s, a, p) {
  const f = s.cast[p.id]
  f.gullCd = Math.max(0, f.gullCd - a.dt)
  f.st.outT += a.dt
  if (f.fling > 0) {
    f.fling = Math.max(0, f.fling - a.dt)
    return
  }
  if (!a.connected(p)) return
  const stick = readStick(a, p)
  f.x = a.clamp(f.x + stick.x * GULL_SPEED * a.dt, EDGE_MARGIN + BODY_HALF, a.W - EDGE_MARGIN - BODY_HALF)
  f.y = a.clamp(f.y + stick.y * GULL_SPEED * a.dt, a.top + EDGE_MARGIN + BODY_HALF, a.H - EDGE_MARGIN - BODY_HALF)
  if (stick.x !== 0) f.faceLeft = stick.x < 0
}

function runAmount(a, p) {
  if (!a.connected(p)) return 0
  const st = readStick(a, p)
  return Math.sqrt(st.x * st.x + st.y * st.y)
}

function knock(s, a, from, to, nx, ny, force) {
  const o = s.cast[to]
  o.kx = nx * force
  o.ky = ny * force
  o.shoveCd = SHOVE_COOLDOWN
  o.pushedBy = from
  o.pushedAt = a.t
  playSfx(s, a, 'bounce')
}

// Contact : on sépare les deux (E13), puis le plus lancé pousse l'autre, d'autant plus fort qu'il court (T12).
function shovePair(s, a, i, j) {
  const f = s.cast[i]
  const o = s.cast[j]
  const dx = o.x - f.x
  const dy = o.y - f.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= CONTACT_DIST) return
  const nx = d > 0.001 ? dx / d : 1
  const ny = d > 0.001 ? dy / d : 0
  const half = (CONTACT_DIST - d) / 2
  slide(s, a, f, -nx * half, -ny * half)
  slide(s, a, o, nx * half, ny * half)
  const vi = runAmount(a, a.players[i])
  const vj = runAmount(a, a.players[j])
  if (vi > vj && o.shoveCd <= 0) knock(s, a, i, j, nx, ny, SHOVE_SPEED + SHOVE_RUN_BONUS * vi)
  else if (vj > vi && f.shoveCd <= 0) knock(s, a, j, i, -nx, -ny, SHOVE_SPEED + SHOVE_RUN_BONUS * vj)
}

function shovePairs(s, a) {
  const ids = livingIds(s, a)
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) shovePair(s, a, ids[i], ids[j])
  }
}

// Option « Mouettes » : une mouette qui frôle un vivant le bouscule ; l'éliminé garde un rôle (T11).
function gullShoves(s, a) {
  if (!a.opt.gulls) return
  a.players.forEach(function (p) {
    const gull = s.cast[p.id]
    if (!gull.out || gull.fling > 0) return
    a.players.forEach(function (q) {
      const f = s.cast[q.id]
      if (gull.gullCd > 0 || f.out || f.shoveCd > 0) return
      const d = a.dist(f.x, f.y, gull.x, gull.y)
      if (d >= CONTACT_DIST) return
      const nx = d > 0.001 ? (f.x - gull.x) / d : 1
      const ny = d > 0.001 ? (f.y - gull.y) / d : 0
      knock(s, a, p.id, q.id, nx, ny, GULL_SHOVE)
      gull.gullCd = GULL_COOLDOWN
    })
  })
}

// Un impact (météore, éclair) secoue à peine : la secousse forte reste aux grands moments (F13).
const SHAKE_IMPACT = 1
const SHAKE_IMPACT_SECONDS = 0.1

// Prochaine salve d'un danger : a.ramp resserre au fil de la manche, l'option « Chaos » règle la densité.
function due(s, a, key, from, to) {
  if (a.t < s.next[key]) return false
  s.next[key] = a.t + a.ramp(from, to) * chaosFactor(a)
  return true
}

function aimAt(s, a, id) {
  const f = s.cast[id]
  return { x: f.x + (a.rand() * 2 - 1) * AIM_JITTER, y: f.y + (a.rand() * 2 - 1) * AIM_JITTER }
}

function waveSpan(a, side) {
  return side < 2 ? a.W : a.H - a.top
}

// Rochers refuges loin des joueurs et loin les uns des autres : il faut courir pour s'abriter (P2, T12).
function setupWave(s, a) {
  s.wave = { side: a.randInt(0, 3), t: 0, front: 0 }
  const r = s.rule === RULE_HIGH ? ROCK_RADIUS_HIGH : ROCK_RADIUS
  const base = Math.ceil(a.players.length / PLAYERS_PER_ROCK)
  const count = a.clamp(base + a.randInt(0, 1), ROCK_MIN, ROCK_MAX)
  s.rocks = []
  for (let k = 0; k < count; k++) {
    const spot = randomLandSpot(s, a, function (x, y) {
      return farFromCast(s, a, x, y, ROCK_CLEARANCE) && s.rocks.every(function (o) {
        return a.dist(o.x, o.y, x, y) >= ROCK_GAP
      })
    })
    if (spot !== null) s.rocks.push({ x: spot.x, y: spot.y, r: r })
  }
  if (s.rocks.length === 0) {
    const home = safeSpot(s)
    s.rocks.push({ x: home.x, y: home.y, r: r })
  }
}

function waveFront(a, w) {
  const span = waveSpan(a, w.side)
  if (w.t < WAVE_IN) return span * w.t / WAVE_IN
  if (w.t < WAVE_IN + WAVE_HOLD) return span
  return span * Math.max(0, 1 - (w.t - WAVE_IN - WAVE_HOLD) / WAVE_OUT)
}

function covered(a, w, x, y) {
  if (w.side === 0) return x < w.front
  if (w.side === 1) return x > a.W - w.front
  if (w.side === 2) return y < a.top + w.front
  return y > a.H - w.front
}

function onRock(s, a, f) {
  return s.rocks.some(function (o) {
    return a.dist(o.x, o.y, f.x, f.y) <= o.r
  })
}

function updateWave(s, a) {
  const w = s.wave
  if (w === null) return
  w.t += a.dt
  w.front = waveFront(a, w)
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (!f.out && covered(a, w, f.x, f.y) && !onRock(s, a, f)) hitPlayer(s, a, p, 'wave')
  })
}

function strike(s, a, m, radius, kind) {
  playSfx(s, a, 'boom')
  a.burst(m.x, m.y, 'orange', BURST_IMPACT)
  a.shake(SHAKE_IMPACT, SHAKE_IMPACT_SECONDS)
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (!f.out && a.dist(f.x, f.y, m.x, m.y) < radius + HIT_RADIUS) hitPlayer(s, a, p, kind)
  })
}

// L'ombre se remplit, l'impact tombe quand elle est pleine, puis un éclair bref reste à l'image (F12).
function stepStrikes(s, a, list, radius, kind) {
  list.forEach(function (m) {
    const was = m.left
    m.left -= a.dt
    if (was > 0 && m.left <= 0) strike(s, a, m, radius, kind)
  })
  return list.filter(function (m) {
    return m.left > -BOLT_FLASH
  })
}

// Une part des météores vise les vivants : rester immobile finit toujours mal.
function spawnMeteors(s, a) {
  const living = livingIds(s, a)
  if (living.length === 0) return
  const aimed = Math.floor(living.length * METEOR_AIM_SHARE + a.rand())
  const count = Math.max(1 + Math.floor(living.length / PLAYERS_PER_EXTRA), aimed)
  const warn = a.ramp(METEOR_WARN_START, METEOR_WARN_END)
  for (let i = 0; i < count && s.meteors.length < MAX_METEORS; i++) {
    const spot = i < aimed ? aimAt(s, a, a.pick(living)) : randomLandSpot(s, a, null)
    if (spot !== null) s.meteors.push({ x: spot.x, y: spot.y, warn: warn, left: warn })
  }
}

// Un éclair sur trois vise le meneur (T5) ; les autres tombent sur un vivant tiré au sort.
function spawnBolts(s, a) {
  const living = livingIds(s, a)
  if (living.length === 0) return
  const lead = leaderId(s, a, true)
  const count = Math.ceil(living.length / PLAYERS_PER_BOLT)
  const warn = a.ramp(BOLT_WARN_START, BOLT_WARN_END)
  for (let i = 0; i < count && s.bolts.length < MAX_BOLTS; i++) {
    const id = lead >= 0 && a.rand() < BOLT_LEADER_SHARE ? lead : a.pick(living)
    const spot = aimAt(s, a, id)
    s.bolts.push({ x: spot.x, y: spot.y, warn: warn, left: warn })
  }
}

// La tornade naît loin de tous pendant l'alerte ; elle n'aspire qu'une fois la catastrophe lancée.
function setupTornado(s, a) {
  const spot = randomLandSpot(s, a, function (x, y) {
    return farFromCast(s, a, x, y, TORNADO_SPAWN_GAP)
  })
  const at = spot === null ? safeSpot(s) : spot
  s.tornado = { x: at.x, y: at.y, tx: at.x, ty: at.y, retarget: 0 }
}

// Elle file vers la place d'un vivant tiré au sort, plus lente qu'un coureur ; l'aspiration se fuit en courant.
function updateTornado(s, a) {
  const t = s.tornado
  if (t === null) return
  t.retarget -= a.dt
  if (t.retarget <= 0) {
    const living = livingIds(s, a)
    const goal = living.length > 0 ? s.cast[a.pick(living)] : safeSpot(s)
    t.tx = goal.x
    t.ty = goal.y
    t.retarget = TORNADO_RETARGET
  }
  const speed = a.ramp(TORNADO_SPEED_START, TORNADO_SPEED_END)
  const d = a.dist(t.x, t.y, t.tx, t.ty)
  if (d > 1) {
    t.x += ((t.tx - t.x) / d) * speed * a.dt
    t.y += ((t.ty - t.y) / d) * speed * a.dt
  }
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (f.out) return
    const r = a.dist(f.x, f.y, t.x, t.y)
    if (r < TORNADO_CORE + HIT_RADIUS) {
      hitPlayer(s, a, p, 'tornado')
      return
    }
    if (r >= TORNADO_PULL_RADIUS) return
    const pull = TORNADO_PULL * (1 - r / TORNADO_PULL_RADIUS) * a.dt
    slide(s, a, f, ((t.x - f.x) / r) * pull, ((t.y - f.y) / r) * pull)
  })
}

// Une fissure part en croix autour de sa case : 48 px à quitter en une seconde, on y arrive en courant.
const LAVA_CLUSTER = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
const LAVA_PROBE = 5

// Du sable sans les marges d'écran : une case qui mord sur l'île peut se fissurer, aucune bande n'est à l'abri.
function isSand(s, x, y) {
  const shape = SHAPES[s.shape]
  const inIsle = shape.isles.some(function (e) {
    return inEllipse(e, x, y)
  })
  return inIsle && !shape.holes.some(function (e) {
    return inEllipse(e, x, y)
  })
}

function cellOf(a, x, y) {
  return { c: Math.floor(x / CELL), r: Math.floor((y - a.top) / CELL) }
}

function cellTouchesSand(s, a, c, r) {
  const x = c * CELL + CELL / 2
  const y = a.top + r * CELL + CELL / 2
  return isSand(s, x, y) || isSand(s, x - LAVA_PROBE, y - LAVA_PROBE) || isSand(s, x + LAVA_PROBE, y - LAVA_PROBE) ||
    isSand(s, x - LAVA_PROBE, y + LAVA_PROBE) || isSand(s, x + LAVA_PROBE, y + LAVA_PROBE)
}

function crackCell(s, a, c, r) {
  if (c < 0 || c >= CELL_COLS || r < 0 || r >= CELL_ROWS || s.lava.length >= MAX_LAVA) return
  if (!cellTouchesSand(s, a, c, r)) return
  if (s.lava.some(function (l) {
    return l.c === c && l.r === r
  })) return
  s.lava.push({ c: c, r: r, t: 0 })
}

// La moitié des fissures part sous un vivant tiré au sort, les autres au hasard du sable.
function spawnLava(s, a) {
  const living = livingIds(s, a)
  let center = null
  if (living.length > 0 && a.rand() < LAVA_AIM_SHARE) {
    const f = s.cast[a.pick(living)]
    center = cellOf(a, f.x, f.y)
  } else {
    const spot = randomLandSpot(s, a, null)
    if (spot !== null) center = cellOf(a, spot.x, spot.y)
  }
  if (center === null) return
  LAVA_CLUSTER.forEach(function (d) {
    crackCell(s, a, center.c + d[0], center.r + d[1])
  })
}

function updateLava(s, a) {
  s.lava.forEach(function (l) {
    l.t += a.dt
  })
  s.lava = s.lava.filter(function (l) {
    return l.t < CRACK_SECONDS + BURN_SECONDS
  })
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (f.out) return
    const here = cellOf(a, f.x, f.y)
    const burning = s.lava.some(function (l) {
      return l.c === here.c && l.r === here.r && l.t >= CRACK_SECONDS
    })
    if (burning) hitPlayer(s, a, p, 'lava')
  })
}

function laneHeight(a) {
  return (a.H - a.top) / LANE_COUNT
}

function laneCenter(a, lane) {
  return a.top + (lane + 0.5) * laneHeight(a)
}

function laneOf(a, y) {
  return a.clamp(Math.floor((y - a.top) / laneHeight(a)), 0, LANE_COUNT - 1)
}

// Une charge sur deux prend le couloir d'un vivant tiré au sort ; la poussière la prévient 1 s avant (E11).
function spawnHerd(s, a) {
  if (s.herds.length >= MAX_HERDS) return
  const living = livingIds(s, a)
  const aimed = living.length > 0 && a.rand() < CRAB_AIM_SHARE
  const lane = aimed ? laneOf(a, s.cast[a.pick(living)].y) : a.randInt(0, LANE_COUNT - 1)
  const dir = a.rand() < 0.5 ? 1 : -1
  s.herds.push({ lane: lane, dir: dir, x: dir > 0 ? -CRAB_HALF_W : a.W + CRAB_HALF_W, left: CRAB_WARN })
}

function crabX(h, k) {
  return h.x - h.dir * CRAB_GAP * k
}

function trampled(s, a, f) {
  return s.herds.some(function (h) {
    if (h.left > 0 || Math.abs(f.y - laneCenter(a, h.lane)) >= CRAB_HALF_H) return false
    for (let k = 0; k < CRAB_HERD; k++) {
      if (Math.abs(f.x - crabX(h, k)) < CRAB_HALF_W + HIT_RADIUS) return true
    }
    return false
  })
}

function updateHerds(s, a) {
  s.herds.forEach(function (h) {
    if (h.left > 0) h.left -= a.dt
    else h.x += h.dir * CRAB_SPEED * a.dt
  })
  s.herds = s.herds.filter(function (h) {
    const tail = crabX(h, CRAB_HERD - 1)
    return h.dir > 0 ? tail < a.W + CRAB_GAP : tail > -CRAB_GAP
  })
  a.players.forEach(function (p) {
    if (!s.cast[p.id].out && trampled(s, a, s.cast[p.id])) hitPlayer(s, a, p, 'crab')
  })
}

function hasKind(s, kind) {
  return s.active.indexOf(kind) >= 0
}

// Retour au début de chaque cycle (B11 : 20 s au plus en mouette), sur le sable, 1,5 s clignotant (E8, F11).
function returnGulls(s, a) {
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (!f.out) return
    const spot = nearestLand(s, a, f.x, f.y)
    f.x = spot.x
    f.y = spot.y
    f.out = false
    f.fling = 0
    f.inv = RETURN_INVULN
    f.kx = 0
    f.ky = 0
    f.pushedBy = -1
    a.burst(f.x, f.y, p.color, BURST_BUOY)
    a.tell(p, 'DE RETOUR !')
  })
}

// Le temps qu'il faut, après une catastrophe entière, pour en lancer une autre : sans lui, celle-ci est la finale.
function isFinalCycle(a) {
  const room = WARN_SECONDS + ACTIVE_SECONDS + CALM_SECONDS + WARN_SECONDS + MIN_ACTIVE + END_MARGIN
  return a.timeLeft <= room + FINAL_SLACK
}

// Alerte : le nom de la catastrophe s'annonce et sa zone se marque 2 s avant le premier danger (E11) ;
// la dernière catastrophe de la manche en lâche deux à la fois (T8).
// NOTE 2026-11 : la finale partait à 98 s pile ; quand des catastrophes finissaient tôt (dernier debout),
// la dernière pouvait commencer à 97 s et la manche se terminait sans finale.
function startWarn(s, a) {
  returnGulls(s, a)
  fillShells(s, a, leaderId(s, a, false))
  s.cycle++
  s.final = isFinalCycle(a)
  s.active = s.final ? [nextKind(s, a), nextKind(s, a)] : [nextKind(s, a)]
  s.phase = 'warn'
  s.phaseT = WARN_SECONDS
  s.activeLen = Math.min(ACTIVE_SECONDS, a.timeLeft - WARN_SECONDS - END_MARGIN)
  a.intensity(a.ramp(MUSIC_START, 1))
  if (s.final) queueAnnounce(s, a, 'DOUBLE PEINE', 'red')
  else queueAnnounce(s, a, KIND_NAMES[s.active[0]], 'orange')
  if (hasKind(s, 'wave')) setupWave(s, a)
  if (hasKind(s, 'tornado')) setupTornado(s, a)
  if (hasKind(s, 'wave')) {
    s.cast.forEach(function (f) {
      f.st.waves++
    })
  }
  playSfx(s, a, 'blip')
}

function startActive(s, a) {
  s.phase = 'active'
  s.phaseT = s.activeLen
  s.next = { meteor: a.t, lava: a.t, bolt: a.t, crab: a.t }
  spawnBuoy(s, a)
  if (s.final) a.shake(SHAKE_FINAL, SHAKE_FINAL_SECONDS)
}

function clearHazards(s) {
  s.wave = null
  s.rocks = []
  s.meteors = []
  s.tornado = null
  s.lava = []
  s.bolts = []
  s.herds = []
  s.buoy = null
}

// Une catastrophe finit au plus tard une demi-seconde avant le chrono : ses survivants marquent toujours.
const END_MARGIN = 0.5

// Fin d'une catastrophe : chaque survivant marque, d'autant plus que la manche avance (E6), double en finale ;
// le dernier debout empoche la prime et la catastrophe s'arrête aussitôt.
function closeCatastrophe(s, a, lastId) {
  const factor = s.final ? FINAL_FACTOR : 1
  const value = (SURVIVE_BASE + s.cycle - 1) * factor
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    if (f.out) return
    f.st.surv++
    if (hasKind(s, 'wave')) f.st.waveSurv++
    a.addScore(p, value)
    a.popup(f.x, f.y - POPUP_RISE, '+' + value, p.color)
  })
  if (lastId >= 0) {
    const f = s.cast[lastId]
    f.st.last++
    a.addScore(lastId, LAST_BONUS * factor)
    a.popup(f.x, f.y - POPUP_RISE * 2, '+' + LAST_BONUS * factor, 'yellow')
    queueAnnounce(s, a, 'DERNIER DEBOUT', 'yellow')
  }
  playSfx(s, a, 'power')
  clearHazards(s)
  s.phase = 'calm'
  s.phaseT = CALM_SECONDS
  updateAwards(s, a)
}

function updateHazards(s, a) {
  if (hasKind(s, 'wave')) updateWave(s, a)
  if (hasKind(s, 'meteor') && due(s, a, 'meteor', METEOR_EVERY_START, METEOR_EVERY_END)) spawnMeteors(s, a)
  if (hasKind(s, 'bolt') && due(s, a, 'bolt', BOLT_EVERY_START, BOLT_EVERY_END)) spawnBolts(s, a)
  if (hasKind(s, 'lava') && due(s, a, 'lava', LAVA_EVERY_START, LAVA_EVERY_END)) spawnLava(s, a)
  if (hasKind(s, 'crab') && due(s, a, 'crab', CRAB_EVERY_START, CRAB_EVERY_END)) spawnHerd(s, a)
  if (hasKind(s, 'tornado')) updateTornado(s, a)
  s.meteors = stepStrikes(s, a, s.meteors, METEOR_RADIUS, 'meteor')
  s.bolts = stepStrikes(s, a, s.bolts, BOLT_RADIUS, 'bolt')
  updateLava(s, a)
  updateHerds(s, a)
}

// Intro, alerte, catastrophe, accalmie ; plus de nouvelle catastrophe quand le chrono n'en laisse plus le temps.
function updatePhase(s, a) {
  if (s.phase === 'end') return
  s.phaseT -= a.dt
  if (s.phase === 'active') {
    updateHazards(s, a)
    const living = livingIds(s, a)
    if (living.length === 0 || s.phaseT <= 0) closeCatastrophe(s, a, -1)
    else if (living.length === 1 && a.players.length > 1) closeCatastrophe(s, a, living[0])
    return
  }
  if (s.phaseT > 0) return
  if (s.phase === 'warn') startActive(s, a)
  else if (a.timeLeft > WARN_SECONDS + MIN_ACTIVE + END_MARGIN) startWarn(s, a)
  else finishRound(s, a)
}

// NOTE 2026-11 : une finale close tôt (dernier debout) laissait jusqu'à 7 s de mouettes sans rien à faire.
// Plus de catastrophe possible : tout le monde redescend et se dispute les derniers coquillages (T11).
function finishRound(s, a) {
  s.phase = 'end'
  returnGulls(s, a)
  fillShells(s, a, leaderId(s, a, false))
}

function totalHits(f) {
  return KINDS.reduce(function (sum, k) {
    return sum + f.st.hits[k]
  }, 0)
}

// Titres de fin (E15, T9) : chaque titre va à qui l'a le plus mérité, un titre par joueur, repli RESCAPE.
function updateAwards(s, a) {
  const given = a.players.map(function () {
    return ''
  })
  const rules = [
    ['DERNIER DEBOUT', function (f) { return f.st.last }],
    ['INTOUCHABLE', function (f) { return totalHits(f) === 0 ? f.st.surv : 0 }],
    ['BULLDOZER', function (f) { return f.st.shoves }],
    ['INSUBMERSIBLE', function (f) { return f.st.waves > 0 && f.st.waveSurv === f.st.waves ? f.st.waveSurv : 0 }],
    ['COLLECTIONNEUR', function (f) { return f.st.shells }],
  ]
  KINDS.forEach(function (k) {
    rules.push([HIT_TITLES[k], function (f) { return f.st.hits[k] }])
  })
  rules.push(['MOUETTE EN CHEF', function (f) { return f.st.outT >= GULL_TITLE_MIN ? Math.floor(f.st.outT) : 0 }])
  rules.forEach(function (rule) {
    let best = -1
    let bestValue = 0
    a.players.forEach(function (p) {
      const v = given[p.id] === '' ? rule[1](s.cast[p.id]) : 0
      if (v > bestValue) {
        best = p.id
        bestValue = v
      }
    })
    if (best >= 0) given[best] = rule[0]
  })
  a.players.forEach(function (p) {
    a.award(p, given[p.id] === '' ? FALLBACK_TITLE : given[p.id])
  })
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'STICK = COURIR')
  })
}

// Les 10 dernières secondes : le ciel rougit, la musique s'emballe, un bip par seconde (D7).
function updateLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  if (!s.hot) {
    s.hot = true
    a.intensity(1)
  }
  playSfx(s, a, 'blip')
}

function updateRound(s, a) {
  tellControls(s, a)
  flushAnnounce(s, a)
  a.players.forEach(function (p) {
    if (s.cast[p.id].out) moveGull(s, a, p)
    else moveCastaway(s, a, p)
  })
  shovePairs(s, a)
  gullShoves(s, a)
  updatePhase(s, a)
  a.players.forEach(function (p) {
    pickShells(s, a, p)
    pickBuoy(s, a, p)
  })
  if (a.frame % AWARD_EVERY_FRAMES === 0) updateAwards(s, a)
  updateLastSeconds(s, a)
}

// Le sable, rangée par rangée : une ellipse se dessine en bandes de 2 px (il n'y a pas d'ellipse dans g).
function drawSpans(g, list, color) {
  list.forEach(function (e) {
    for (let y = Math.ceil(e[1] - e[3]); y <= e[1] + e[3]; y += SPAN_STEP) {
      const k = (y - e[1]) / e[3]
      const half = e[2] * Math.sqrt(Math.max(0, 1 - k * k))
      if (half >= 1) g.rect(Math.round(e[0] - half), y, Math.round(half * 2), SPAN_STEP, color)
    }
  })
}

// Sable gris, puis un voile couleur de mer sur tout le terrain : le sable s'assombrit d'un coup, sans
// recouvrement visible là où deux ellipses se chevauchent (banc de sable de l'archipel).
function drawIsland(s, g, a) {
  const shape = SHAPES[s.shape]
  drawSpans(g, shape.isles, 'gray')
  drawSpans(g, shape.holes, 'bg')
  g.alpha(1 - SAND_ALPHA)
  g.rect(0, a.top, a.W, a.H - a.top, 'bg')
  g.alpha(FOAM_ALPHA)
  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const x = EDGE_MARGIN + Math.round((i * RIPPLE_MUL_X + a.frame / 4) % (a.W - 2 * EDGE_MARGIN))
    const y = a.top + EDGE_MARGIN + Math.round((i * RIPPLE_MUL_Y) % (a.H - a.top - 2 * EDGE_MARGIN))
    const lit = (a.frame + i * RIPPLE_PHASE) % RIPPLE_FRAMES < RIPPLE_FRAMES / 2
    if (!isSand(s, x, y) && !isSand(s, x + 4, y)) g.rect(x, y, 4, 1, lit ? 'blue' : 'gray')
  }
  g.alpha(SIGN_ALPHA)
  const name = String(a.opt.island)
  if (name.length > 0) g.text(name, Math.round(centerX(a)), Math.round(centerY(a)) - SIGN_RISE, 'white', { size: 3, align: 'center' })
  g.alpha(1)
}

// Rochers refuges : gris, cerclés de blanc, qui clignotent pendant l'alerte de la vague.
function drawRocks(s, g, a) {
  const blink = s.phase === 'warn' && Math.floor(a.t / BLINK_SECONDS / 2) % 2 === 0
  s.rocks.forEach(function (o) {
    const x = Math.round(o.x)
    const y = Math.round(o.y)
    g.circle(x, y, o.r, 'gray')
    g.ring(x, y, o.r, blink ? 'white' : 'panel')
    g.rect(x - 2, y - 3, 3, 2, 'white')
  })
}

const FALL_DX = 50
const FALL_DY = 80
const LAVA_ALPHA = 0.6
const LAVA_FLICKER_FRAMES = 12
const DUST_ALPHA = 0.18

// Vague : pendant l'alerte, le côté menacé se hachure de rouge ; ensuite l'eau avance, crête rouge en tête (E11).
function drawWave(s, g, a) {
  const w = s.wave
  if (w === null) return
  const fieldTop = a.top
  const fieldH = a.H - a.top
  if (s.phase === 'warn') {
    g.alpha(HATCH_ALPHA)
    for (let k = 0; k <= Math.max(a.W, fieldH); k += HATCH_STEP) {
      if (w.side === 0 && k <= fieldH) g.line(0, fieldTop + k, HATCH_DEPTH, fieldTop + k + HATCH_DEPTH / 2, 'red')
      if (w.side === 1 && k <= fieldH) g.line(a.W - 1, fieldTop + k, a.W - 1 - HATCH_DEPTH, fieldTop + k + HATCH_DEPTH / 2, 'red')
      if (w.side === 2 && k <= a.W) g.line(k, fieldTop, k + HATCH_DEPTH / 2, fieldTop + HATCH_DEPTH, 'red')
      if (w.side === 3 && k <= a.W) g.line(k, a.H - 1, k + HATCH_DEPTH / 2, a.H - 1 - HATCH_DEPTH, 'red')
    }
    g.alpha(1)
    return
  }
  const f = Math.round(w.front)
  if (f <= 0) return
  const box = [[0, fieldTop, f, fieldH], [a.W - f, fieldTop, f, fieldH], [0, fieldTop, a.W, f], [0, a.H - f, a.W, f]][w.side]
  const crest = [[f - CREST_WIDTH, fieldTop, CREST_WIDTH, fieldH], [a.W - f, fieldTop, CREST_WIDTH, fieldH],
    [0, fieldTop + f - CREST_WIDTH, a.W, CREST_WIDTH], [0, a.H - f, a.W, CREST_WIDTH]][w.side]
  g.alpha(WATER_ALPHA)
  g.rect(box[0], box[1], box[2], box[3], 'blue')
  g.alpha(1)
  g.rect(crest[0], crest[1], crest[2], crest[3], 'red')
}

function progress(m) {
  return m.warn > 0 ? Math.min(1, Math.max(0, 1 - m.left / m.warn)) : 1
}

// Ombre rouge qui se remplit au sol, puis le météore qui tombe en diagonale vers elle (E11).
function drawMeteors(s, g, a) {
  s.meteors.forEach(function (m) {
    if (m.left <= 0) return
    const k = progress(m)
    const x = Math.round(m.x)
    const y = Math.round(m.y)
    g.alpha(ZONE_ALPHA + k * ZONE_ALPHA_GROW)
    g.circle(x, y, METEOR_RADIUS, 'red')
    g.alpha(1)
    g.ring(x, y, Math.max(1, Math.round(METEOR_RADIUS * k)), 'orange')
    g.circle(Math.round(m.x + FALL_DX * (1 - k)), Math.round(m.y - FALL_DY * (1 - k)), 3, 'orange')
  })
}

// Cercle rouge une seconde avant l'éclair, puis l'éclair blanc qui tombe du ciel un court instant.
function drawBolts(s, g, a) {
  s.bolts.forEach(function (m) {
    const x = Math.round(m.x)
    const y = Math.round(m.y)
    if (m.left > 0) {
      const k = progress(m)
      g.ring(x, y, BOLT_RADIUS, 'red')
      g.alpha(ZONE_ALPHA + k * ZONE_ALPHA_GROW)
      g.circle(x, y, Math.max(1, Math.round(BOLT_RADIUS * k)), 'red')
      g.alpha(1)
      return
    }
    g.line(x + 3, a.top, x - 3, Math.round((a.top + y) / 2), 'white')
    g.line(x - 3, Math.round((a.top + y) / 2), x, y, 'white')
    g.circle(x, y, BOLT_RADIUS, 'orange')
  })
}

// Case fissurée : deux traits orange pendant 1 s ; case qui brûle : rouge plein, qui palpite.
function drawLava(s, g, a) {
  s.lava.forEach(function (l) {
    const x = l.c * CELL
    const y = a.top + l.r * CELL
    if (l.t < CRACK_SECONDS) {
      g.line(x + 2, y + 3, x + CELL - 3, y + CELL - 2, 'orange')
      g.line(x + CELL - 4, y + 2, x + 4, y + CELL - 4, 'orange')
      return
    }
    g.alpha(LAVA_ALPHA)
    g.rect(x, y, CELL, CELL, 'red')
    g.alpha(1)
    const hot = (a.frame + l.c * 3 + l.r * 5) % LAVA_FLICKER_FRAMES < LAVA_FLICKER_FRAMES / 2
    g.rect(x + 4, y + 4, CELL - 8, CELL - 8, hot ? 'orange' : 'red')
  })
}

// Couloir menacé : poussière orange et flèches dans le sens de la charge pendant 1 s, puis le troupeau (E11).
function drawHerds(s, g, a) {
  s.herds.forEach(function (h) {
    const cy = Math.round(laneCenter(a, h.lane))
    if (h.left > 0) {
      g.alpha(DUST_ALPHA)
      g.rect(0, cy - CRAB_HALF_H, a.W, CRAB_HALF_H * 2, 'orange')
      g.alpha(1)
      for (let x = ARROW_STEP / 2; x < a.W; x += ARROW_STEP) {
        g.line(x, cy - ARROW_LEN, x + h.dir * ARROW_LEN, cy, 'orange')
        g.line(x + h.dir * ARROW_LEN, cy, x, cy + ARROW_LEN, 'orange')
      }
      return
    }
    for (let k = 0; k < CRAB_HERD; k++) {
      const x = Math.round(crabX(h, k) - (CRAB[0].length * CRAB_SCALE) / 2)
      const y = Math.round(cy + CRAB_ROWS[k] - (CRAB.length * CRAB_SCALE) / 2)
      g.sprite(CRAB, x, y, { scale: CRAB_SCALE })
    }
  })
}

// Tornade : cœur rouge (ce qui fait tomber), entonnoir orange qui ondule ; sa zone d'aspiration en pointillé léger.
function drawTornado(s, g, a) {
  const t = s.tornado
  if (t === null) return
  const x = Math.round(t.x)
  const y = Math.round(t.y)
  if (s.phase === 'active') {
    g.alpha(ZONE_ALPHA)
    g.ring(x, y, TORNADO_PULL_RADIUS, 'orange')
    g.alpha(1)
  }
  g.circle(x, y, TORNADO_CORE, 'red')
  for (let i = 1; i <= TORNADO_RINGS; i++) {
    const sway = Math.round(Math.sin(a.frame / TORNADO_SPIN + i) * 2)
    g.ring(x + sway * i, y - i * 5, TORNADO_CORE + i * 3, 'orange')
  }
}

function drawPickups(s, g, a) {
  s.shells.forEach(function (sh) {
    g.sprite(SHELL, Math.round(sh.x - SHELL[0].length / 2), Math.round(sh.y - SHELL.length / 2))
  })
  const b = s.buoy
  if (b === null) return
  const x = Math.round(b.x)
  const y = Math.round(b.y)
  const pulse = a.frame % PULSE_FRAMES < PULSE_FRAMES / 2 ? 1 : 0
  g.glow(true)
  g.ring(x, y, BUOY_RING + pulse, 'yellow')
  g.glow(false)
  g.circle(x, y, 5, 'yellow')
  g.circle(x, y, 2, 'bg')
}

// Retour en jeu : 1,5 s de clignotement (E8) ; la bouée portée se voit en anneau jaune autour du naufragé.
function drawCastaway(s, g, a, p) {
  const f = s.cast[p.id]
  const x = Math.round(f.x)
  const y = Math.round(f.y)
  if (f.buoy) g.ring(x, y + 2, BUOY_RING, 'yellow')
  if (f.inv > 0 && Math.floor(f.inv / BLINK_SECONDS) % 2 === 0) return
  g.alpha(a.connected(p) ? 1 : DISCONNECTED_ALPHA)
  g.sprite(CASTAWAY, x - CASTAWAY[0].length / 2, y - CASTAWAY.length / 2, { color: p.color, flipX: f.faceLeft })
  g.alpha(1)
}

// Envol : le naufragé tourbillonne en montant (chute drôle, T4), puis plane en mouette à sa couleur, en
// transparence (B4, B8).
function drawGull(s, g, a, p) {
  const f = s.cast[p.id]
  if (f.fling > 0) {
    const k = 1 - f.fling / FLING_SECONDS
    const rise = Math.round(k * POPUP_RISE * 2)
    g.sprite(CASTAWAY, Math.round(f.x) - BODY_HALF, Math.round(f.y) - BODY_HALF - rise, { color: p.color, flipX: Math.floor(k * 8) % 2 === 0 })
    return
  }
  const up = (a.frame + p.id * 3) % GULL_FLAP_FRAMES < GULL_FLAP_FRAMES / 2
  const sprite = up ? GULL_UP : GULL_DOWN
  g.alpha(GULL_ALPHA)
  g.sprite(sprite, Math.round(f.x - sprite[0].length / 2), Math.round(f.y - sprite.length / 2), { color: p.color, flipX: f.faceLeft })
  g.alpha(1)
}

// g.tag ne montre que les 8 premières lettres du pseudo (SPEC B6, noyau) : compter les 12 d'un long pseudo
// écartait les étiquettes pour rien et les faisait monter loin de leur naufragé.
const TAG_CHARS = 8

function tagWidth(p) {
  return p.name.slice(0, TAG_CHARS).trim().length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Le pseudo suit chaque joueur, mouette comprise, et monte d'un cran quand on se serre sur un rocher (B6, L4).
function tagSlots(s, a) {
  const placed = []
  a.players.forEach(function (p) {
    const f = s.cast[p.id]
    const half = tagWidth(p) / 2 + EDGE_MARGIN
    const x = a.clamp(f.x, half, a.W - half)
    let y = f.y - BODY_HALF - TAG_RISE
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    if (y < a.top + TAG_LINE) y = f.y + BODY_HALF + TAG_BELOW
    placed.push({ p: p, x: x, y: y })
  })
  return placed
}

function drawTags(s, g, a) {
  tagSlots(s, a).forEach(function (t) {
    g.tag(t.p, Math.round(t.x), Math.round(t.y))
  })
}

// Textes : la règle du moment au départ, la catastrophe en cours en haut, « TENEZ BON » à la fin (G3, D7).
function drawTexts(s, g, a) {
  const x = Math.round(centerX(a))
  if (a.t < RULE_TEXT_SECONDS && s.rule !== RULE_NONE) g.text(RULE_NAMES[s.rule], x, RULE_Y, 'white', { align: 'center' })
  if (s.phase === 'intro' || s.phase === 'end') g.text('RAMASSEZ LES COQUILLAGES', x, STATUS_Y, 'yellow', { align: 'center' })
  if (s.phase === 'warn' || s.phase === 'active') {
    const names = s.active.map(function (k) {
      return KIND_NAMES[k]
    })
    g.text(names.join(' + '), x, STATUS_Y, s.phase === 'warn' ? 'orange' : 'white', { align: 'center' })
  }
  const hinted = s.phase === 'warn' || (s.phase === 'active' && s.activeLen - s.phaseT < HINT_SECONDS)
  if (hinted) {
    s.active.forEach(function (k, i) {
      g.text(KIND_HINTS[k], x, STATUS_Y + HINT_LINE * (i + 1), 'white', { align: 'center' })
    })
  }
  if (a.timeLeft <= LAST_SECONDS && s.phase !== 'end') g.text('TENEZ BON !', x, a.H - TAG_LINE - EDGE_MARGIN, 'white', { align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawIsland(s, g, a)
  drawLava(s, g, a)
  drawWave(s, g, a)
  drawRocks(s, g, a)
  drawPickups(s, g, a)
  drawMeteors(s, g, a)
  drawBolts(s, g, a)
  a.players.forEach(function (p) {
    if (!s.cast[p.id].out) drawCastaway(s, g, a, p)
  })
  drawTornado(s, g, a)
  drawHerds(s, g, a)
  a.players.forEach(function (p) {
    if (s.cast[p.id].out) drawGull(s, g, a, p)
  })
  if (a.timeLeft <= LAST_SECONDS) {
    g.alpha(RED_SKY_ALPHA)
    g.rect(0, a.top, a.W, a.H - a.top, 'red')
    g.alpha(1)
  }
  drawTags(s, g, a)
  drawTexts(s, g, a)
}

// Pseudo-hasard pur (objet, robot) : le robot rate parfois une alerte, comme un joueur distrait ; sans cela il
// survivrait à tout. Il ne modifie ni s ni le hasard du jeu.
function botSees(x, y, p) {
  const noise = Math.sin(x * HASH_MUL_X + y * HASH_MUL_Y + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise) >= BOT_MISS_CHANCE
}

function headTo(f, tx, ty, stopAt) {
  const dx = tx - f.x
  const dy = ty - f.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < stopAt || d < 0.001) return { x: 0, y: 0 }
  return { x: dx / d, y: dy / d }
}

function repel(f, x, y, reach, weight, acc) {
  const dx = f.x - x
  const dy = f.y - y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= reach) return
  const w = (1 - d / reach) * weight
  acc.x += (d > 0.001 ? dx / d : 1) * w
  acc.y += (d > 0.001 ? dy / d : 0) * w
}

// Un troupeau encore devant le robot, dans son couloir : il en sort par le côté le plus proche.
function herdPush(s, a, f, p, acc) {
  s.herds.forEach(function (h) {
    if (h.left > CRAB_WARN - BOT_REACT_SECONDS || !botSees(h.lane, h.dir, p)) return
    const dy = f.y - laneCenter(a, h.lane)
    if (Math.abs(dy) >= CRAB_HALF_H + BOT_MARGIN) return
    const tail = crabX(h, CRAB_HERD - 1)
    const gone = h.dir > 0 ? tail > f.x + CRAB_HALF_W + HIT_RADIUS : tail < f.x - CRAB_HALF_W - HIT_RADIUS
    if (!gone) acc.y += dy >= 0 ? 2 : -2
  })
}

// Fuite : chaque danger vu après le temps de réaction repousse, plus fort près de son centre.
function dangerPush(s, a, f, p) {
  const acc = { x: 0, y: 0 }
  s.meteors.forEach(function (m) {
    if (m.left > 0 && m.warn - m.left >= BOT_REACT_SECONDS && botSees(m.x, m.y, p)) {
      repel(f, m.x, m.y, METEOR_RADIUS + HIT_RADIUS + BOT_MARGIN, 1 + progress(m), acc)
    }
  })
  s.bolts.forEach(function (m) {
    if (m.left > 0 && m.warn - m.left >= BOT_REACT_SECONDS && botSees(m.x, m.y, p)) {
      repel(f, m.x, m.y, BOLT_RADIUS + HIT_RADIUS + BOT_MARGIN, 1 + progress(m), acc)
    }
  })
  s.lava.forEach(function (l) {
    if (l.t < BOT_REACT_SECONDS || !botSees(l.c, l.r, p)) return
    repel(f, l.c * CELL + CELL / 2, a.top + l.r * CELL + CELL / 2, CELL / 2 + BOT_LAVA_REACH, 1, acc)
  })
  if (s.tornado !== null && s.phase === 'active') repel(f, s.tornado.x, s.tornado.y, BOT_TORNADO_FLEE, 2, acc)
  herdPush(s, a, f, p, acc)
  return acc
}

function nearest(list, f, a) {
  let best = null
  let bestDist = Infinity
  list.forEach(function (o) {
    const d = a.dist(f.x, f.y, o.x, o.y)
    if (d < bestDist) {
      best = o
      bestDist = d
    }
  })
  return best
}

// Priorités : fuir ce qui arrive ; pendant la vague, gagner le rocher le plus proche ; sinon la bouée, puis
// le coquillage le plus proche. En mouette : frôler le vivant le plus proche (option « Mouettes »).
function botInput(s, p, a) {
  const f = s.cast[p.id]
  if (f.out) {
    const living = s.cast.filter(function (o) {
      return !o.out
    })
    const angle = (p.id * Math.PI * 2) / Math.max(1, a.players.length)
    const prey = a.opt.gulls && s.phase === 'active' ? nearest(living, f, a) : null
    if (prey === null) return headTo(f, centerX(a) + Math.cos(angle) * BOT_HOME_RADIUS, centerY(a) + Math.sin(angle) * BOT_HOME_RADIUS, BOT_STOP)
    return headTo(f, prey.x + Math.cos(angle) * BOT_GULL_ORBIT, prey.y + Math.sin(angle) * BOT_GULL_ORBIT, 0)
  }
  const flee = dangerPush(s, a, f, p)
  const norm = Math.sqrt(flee.x * flee.x + flee.y * flee.y)
  if (norm > BOT_DANGER_MIN) return { x: flee.x / norm, y: flee.y / norm }
  if (s.wave !== null && s.rocks.length > 0 && botSees(s.wave.side, s.cycle, p)) {
    const rock = nearest(s.rocks, f, a)
    return headTo(f, rock.x, rock.y, BOT_STOP)
  }
  const goal = s.buoy !== null && !f.buoy ? s.buoy : nearest(s.shells, f, a)
  return goal === null ? { x: 0, y: 0 } : headTo(f, goal.x, goal.y, 0)
}

Arcadian.game({
  title: 'Île en Panique',
  tagline: "Survis aux catastrophes de l'île et pousse les autres dedans",
  players: { min: 1, max: 8 },
  controls: 'stick',
  duration: 120,
  genre: ['reflexe', 'hasard', 'arene'],
  tags: ['ile', 'catastrophes', 'survie', 'esquive', 'crabes'],
  mode: 'realtime',
  // NOTE 2026-11 : fiche du jeu (SPEC §18). « Courir » redit le a.tell de tellControls (C5) ; la bousculade et le
  // rôle de la mouette passent par le même joystick, d'où les deux astuces.
  howto: {
    aim: 'Survis à chaque catastrophe et reste le dernier debout',
    pad: { stick: 'Courir' },
    tips: [
      "Touché, tu deviens mouette jusqu'à la catastrophe suivante",
      'Sur un rocher, la place manque : bouscule pour la garder',
    ],
  },
  format: 'round',
  goal: 'versus',
  style: 'jungle',
  music: 'plage',
  options: {
    island: { label: "Nom de l'île", type: 'text', max: 12, default: 'PANIQUE' },
    chaos: { label: 'Chaos', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Calme', 2: 'Léger', 3: 'Normal', 4: 'Fort', 5: 'Total' } },
    gulls: { label: 'Mouettes', type: 'toggle', default: true, labels: { true: 'Avec mouettes', false: 'Sans mouettes' } },
    variants: { label: 'Variantes', type: 'toggle', default: true, labels: { true: 'Avec variantes', false: 'Sans variantes' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
