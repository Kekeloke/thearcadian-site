// Rôle : jeu officiel « Lave Montante », survie en tour de 1 à 8 joueurs : on saute d'étage en étage plus vite que la
// lave ; rattrapé, on devient une braise qui saute hors de la lave et reprend sa place en touchant un grimpeur.
// Contrat : sdk/SPEC.md, règles A à L, P (format survival, goal versus), O (monde de 320 × 8 000, caméra scroll qui
// monte, carte de tuiles), Q (style, musique), §19 (a.announce, a.award, a.sfx avec step) ; aucun écran privé (N4).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ou dans la carte du noyau (a.map) ;
// draw et bot ne modifient rien ; hasard par a.rand() seulement ; le pseudo de chacun suit son personnage (B6).
// Testé par : npm run validate -- sdk/games/lave-montante.js, puis node scripts/make-shots.js lave-montante.

// Carte : 40 colonnes de 8 px sur 1 000 lignes (monde de 320 × 8 000, O1) ; murs pleins sur les côtés (E12).
const TILE = 8
const MAP_COLS = 40
const MAP_ROWS = 1000
const EMPTY = '.'
const SOLID = '#'
const HAZARD = '^'
const PLATFORM = '-'
const ICE = 'i'
const SPRING = 'r'
const GEM = 'o'
const PLATFORMS = '-ir'
const WALL_LEFT = 0
const WALL_RIGHT = 39
const INNER_MIN = 1
const INNER_MAX = 38
// Palier de départ : sol plein à la ligne 990 ; un étage toutes les 5 lignes (40 px) au-dessus, jusqu'à la ligne 15.
const START_ROW = 990
const FLOOR_GAP = 5
const TOP_ROW = 15
const START_Y = START_ROW * TILE
// Un étage ne s'écarte pas de plus de 5 tuiles du précédent : atteignable d'un saut, même sans élan (E7, O5).
const SHIFT_MAX = 5
const SEG_WIDE = [8, 13]
const SEG_NARROW = [4, 7]
const NARROW_FROM = 40
const GEM_CHANCE = 0.35

// Étages tirés au hasard : un nom répété revient plus souvent ; la variante de tour change le mélange (T10).
const VARIANTS = ['classique', 'patinoire', 'trampolines', 'ascenseurs']
const VARIANT_TEXTS = ['TOUR CLASSIQUE', 'TOUR PATINOIRE', 'TRAMPOLINES', 'ASCENSEURS']
const MODULES_BY_VARIANT = [
  ['corniche', 'escalier', 'glace', 'ressort', 'mobile', 'herse', 'zigzag', 'pont', 'corniche'],
  ['glace', 'glace', 'escalier', 'glace', 'ressort', 'herse', 'zigzag', 'glace'],
  ['ressort', 'corniche', 'ressort', 'escalier', 'herse', 'ressort', 'zigzag', 'pont'],
  ['mobile', 'corniche', 'mobile', 'escalier', 'herse', 'mobile', 'glace', 'mobile'],
]
// Les trois premiers étages sont des corniches larges : le premier saut s'apprend sans piège (D4, E2).
const EASY_FLOORS = 3

// Grimpeur : marche vive, saut plus haut en courant (un étage à l'arrêt, deux en pleine course), gravité franche.
const BODY_W = 8
const BODY_H = 8
const RUN_SPEED = 110
const ACCEL = 900
const ICE_ACCEL = 260
const FRICTION = 1100
const ICE_FRICTION = 90
const GRAVITY = 700
const FALL_MAX = 420
const JUMP_BASE = 270
const JUMP_RUN_BONUS = 0.8
const SPRING_SPEED = 470
const JUMP_CUT = 0.5
// Un appui un peu tôt ou un peu tard compte quand même : 150 ms de latence se tolèrent (C11).
const COYOTE_SECONDS = 0.1
const JUMP_BUFFER = 0.15
const TAP_FLASH = 0.15
// Pics : ils ne tuent pas, ils renvoient vers le bas et sonnent un instant (T4).
const SPIKE_KNOCK = 140
const SPIKE_STUN = 0.4
const INVULN_SECONDS = 1.5
// Tête-tremplin : retomber sur un autre grimpeur fait rebondir très haut et l'écrase une demi-seconde (T12).
const HEAD_BOUNCE = 380
const HEAD_DEPTH = 4
const SQUASH_SECONDS = 0.5

// Plateformes mobiles : 30 px/s, 60 au plus dans s (I3).
const MOVER_MAX = 60
const MOVER_W = 24
const MOVER_H = 3
const MOVER_SPEED = 30
const MOVER_SPAN = [10, 24]

// Lave : 64 px sous le palier, lente 4 s (D3, D4), puis cinq paliers de 30 s qui accélèrent de 25 % (P7, D6).
const LAVA_GAP = 64
const LAVA_START_PACE = 6
const LAVA_START_SECONDS = 4
const TIER_SECONDS = 30
const TIER_PACE = [14, 17, 22, 27, 34]
const SPEED_SCALE = [0.8, 0.9, 1, 1.1, 1.2]
const LAVA_SINK = 3
// Le premier pousse la caméra : dans le tiers haut de l'image, défilement et lave prennent jusqu'à 18 px/s de plus.
const PUSH_ZONE = 48
const PUSH_SPEED = 18
// De 100 s à la fin, chaque mètre compte double (E6, T8) ; les 10 dernières secondes sont signalées (D7).
const FURIOUS_AT = 100
const LAST_SECONDS = 10
const METER = 8

// Braise : elle bouillonne 0,5 s, visible, puis saute hors de la lave ; 10 s pour toucher un grimpeur (B11, T11).
const EMBER_W = 8
const EMBER_H = 8
const EMBER_SPEED = 90
const EMBER_JUMP = 360
const EMBER_BUBBLE = 0.5
const EMBER_SECONDS = 10
const RELIGHT_POP = 200
const BURN_KNOCK = 120
const BURN_STUN = 0.4
// Éruption toutes les 20 s, plus ou moins 3 s : chaque fumée redevient braise (personne n'attend plus de 23 s), et
// toute braise est projetée jusqu'en haut de l'image après 0,5 s de bouillon visible (E11).
// NOTE 2026-11 : à 30 s et sans projection, une braise ne portait qu'à 90 px au-dessus de la lave : dès que le meneur
// filait en haut de l'image, les autres n'avaient plus rien à faire jusqu'à la fin (aperçus, T11). La projection
// rend le retournement possible à chaque éruption (T5), et la fumée, qui glisse sur la lave, choisit d'où partir (D5).
const ERUPT_EVERY = 20
const ERUPT_JITTER = 3
const EMBER_LAUNCH = 480
const SMOKE_SPEED = 60
// Geysers verts, rares, dans la moitié basse de l'image seulement : un coup de pouce pour les derniers (E6, E9).
const GEYSER_EVERY = 11
const GEYSER_WARN = 0.6
const GEYSER_LIFE = 6
const GEYSER_W = 10
const GEYSER_H = 24
const GEYSER_SPEED = 560
const GEYSER_MAX = 4
const GEYSER_TRIES = 50

// Points : un par mètre gagné au-dessus de son meilleur, double en lave furieuse ; gemme +5 ; combo +N (T6, T7).
const GEM_POINTS = 5
const COMBO_FLOORS = 2
const COMBO_SHOW = 2
const ANNOUNCE_GAP = 3.1
const ANNOUNCE_QUEUE = 6
const AWARD_EVERY = 60

// Affichage : un pseudo qui en couvrirait un autre monte d'une ligne, ou passe sous son personnage (B6, B10).
// Le noyau écrit 8 lettres au plus, 6 px chacune, sur une ligne de 9 px avec son fond.
const TAG_CHARS = 8
const TAG_CHAR_W = 6
const TAG_H = 10
const TAG_ABOVE = 6
const TAG_BELOW = 13
const TAG_TRIES_UP = 4
const TAG_TRIES_DOWN = 2
const BLINK_HZ = 8
const BLINK_ALPHA = 0.3
const GHOST_ALPHA = 0.35
const SMOKE_ALPHA = 0.5
const HOT_HZ = 2
const BUBBLE_COUNT = 9
const VENUE_ALPHA = 0.3
const TELL_TEXT = 'A = SAUTER'
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Robot : il vise la plateforme la plus proche de l'étage du dessus, avec une hésitation propre à chacun.
const BOT_SLOW_FRAMES = 30
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453
const BOT_ROWS = 6
const BOT_NEAR = 6
const BOT_BLUNDER = 0.05
const BOT_EMBER_REACH = 60
const BOT_EMBER_NEAR = 14
const BOT_SLIDE = 20

// Explorateur rond à casque-lampe, à la couleur du joueur ; braise : goutte de feu à deux yeux.
const CLIMBER_STAND = [
  '...yy...',
  '.######.',
  '########',
  '#wk##wk#',
  '########',
  '.######.',
  '.#....#.',
  '##....##',
]
const CLIMBER_JUMP = [
  '...yy...',
  '.######.',
  '########',
  '#wk##wk#',
  '########',
  '.######.',
  '#.#..#.#',
  '........',
]
const EMBER = [
  '...oo...',
  '..oooo..',
  '.oyyyyo.',
  'oywyywyo',
  'oykyykyo',
  'oyyyyyyo',
  '.oyyyyo.',
  '..oooo..',
]

// Tour vide : murs pleins à gauche et à droite, palier de départ plein sous la ligne START_ROW.
function emptyGrid() {
  const grid = []
  for (let r = 0; r < MAP_ROWS; r++) {
    const row = []
    for (let c = 0; c < MAP_COLS; c++) {
      const wall = c === WALL_LEFT || c === WALL_RIGHT
      row.push(wall || r >= START_ROW ? SOLID : EMPTY)
    }
    grid.push(row)
  }
  return grid
}

function put(grid, col, row, ch) {
  if (row < 0 || row >= MAP_ROWS || col < INNER_MIN || col > INNER_MAX) return
  grid[row][col] = ch
}

function span(a, range) {
  return a.randInt(range[0], range[1])
}

// Colonne de départ d'un segment de largeur w, à SHIFT_MAX tuiles au plus du segment précédent (atteignable).
function nearStart(a, prev, w) {
  const lo = Math.max(INNER_MIN, prev.c0 - SHIFT_MAX - w + 1)
  const hi = Math.min(INNER_MAX - w + 1, prev.c1 + SHIFT_MAX)
  return lo <= hi ? a.randInt(lo, hi) : a.clamp(prev.c0, INNER_MIN, INNER_MAX - w + 1)
}

function laySegment(grid, row, c0, w, ch) {
  for (let c = c0; c < c0 + w; c++) put(grid, c, row, ch)
}

// Gemme jaune juste au-dessus du segment, au ras ou un peu haut : il faut parfois sauter pour la prendre.
function layGem(grid, a, row, c0, w) {
  if (a.rand() >= GEM_CHANCE) return
  put(grid, c0 + a.randInt(0, w - 1), row - 1 - a.randInt(0, 2), GEM)
}

// Plateforme mobile : elle balaie au moins la zone atteignable ; repli en corniche quand s.movers est plein (I3).
function layMover(s, grid, a, row, c0, w) {
  if (s.movers.length >= MOVER_MAX) {
    laySegment(grid, row, c0, w, PLATFORM)
    return
  }
  const reach = span(a, MOVER_SPAN) * TILE
  const x0 = Math.max(INNER_MIN * TILE, c0 * TILE - reach / 2)
  const x1 = Math.min((INNER_MAX + 1) * TILE - MOVER_W, x0 + reach)
  s.movers.push({ x: x0, y: row * TILE, x0: x0, x1: Math.max(x0, x1), dir: 1, dx: 0 })
}

// Pose l'étage de la ligne row et rend la zone { c0, c1 } que l'étage suivant doit pouvoir atteindre.
function layFloor(s, grid, a, kind, row, prev, narrow) {
  const w = kind === 'pont' ? 3 : span(a, narrow ? SEG_NARROW : SEG_WIDE)
  const c0 = nearStart(a, prev, w)
  if (kind === 'mobile') {
    layMover(s, grid, a, row, c0, w)
    return { c0: c0, c1: c0 + w - 1 }
  }
  laySegment(grid, row, c0, w, kind === 'glace' ? ICE : PLATFORM)
  if (kind === 'ressort') put(grid, c0 + a.randInt(0, w - 1), row, SPRING)
  if (kind === 'herse' && w >= 5) laySegment(grid, row, c0 + Math.floor(w / 2) - 1, 2, HAZARD)
  if (kind === 'escalier' || kind === 'zigzag') {
    const w2 = span(a, SEG_NARROW)
    const side = kind === 'zigzag' ? c0 + w + a.randInt(2, 5) : a.randInt(INNER_MIN, INNER_MAX - w2 + 1)
    laySegment(grid, row - (kind === 'zigzag' ? 2 : 0), a.clamp(side, INNER_MIN, INNER_MAX - w2 + 1), w2, PLATFORM)
  }
  layGem(grid, a, row, c0, w)
  return { c0: c0, c1: c0 + w - 1 }
}

// Toute la tour est tirée par a.rand() dans init : même graine, même tour, partout (A3, miroir).
function buildTower(s, a) {
  const grid = emptyGrid()
  const kinds = MODULES_BY_VARIANT[VARIANTS.indexOf(s.variant)]
  let prev = { c0: INNER_MIN, c1: INNER_MAX }
  let floor = 1
  let last = 'corniche'
  for (let row = START_ROW - FLOOR_GAP; row >= TOP_ROW; row -= FLOOR_GAP) {
    // Jamais deux plateformes mobiles de suite : d'un ascenseur, on saute toujours vers un appui fixe.
    const drawn = floor <= EASY_FLOORS ? 'corniche' : a.pick(kinds)
    const kind = drawn === 'mobile' && last === 'mobile' ? 'corniche' : drawn
    last = kind
    prev = layFloor(s, grid, a, kind, row, prev, floor >= NARROW_FROM)
    floor += 1
  }
  return grid.map(function (row) {
    return row.join('')
  })
}

function makeClimber() {
  return {
    state: 'climb', x: 0, y: 0, vx: 0, vy: 0, ground: true, airT: 0, bufferT: 0, tapT: 0, stunT: 0, invT: 0,
    squashT: 0, face: 1, carried: -1, best: 0, takeoff: 0, combo: 0, maxCombo: 0, emberT: 0, bubbleT: 0, launch: false,
    relights: 0, hits: 0, stomps: 0, stomped: 0, geysers: 0, gain: 0, caughtAt: -1,
  }
}

function speedScale(a) {
  const level = a.clamp(Math.round(a.opt.vitesse), 1, SPEED_SCALE.length)
  return SPEED_SCALE[level - 1]
}

// Variante choisie dans l'option « Tour », ou tirée au sort : jamais deux fois la même tour (T10).
function pickVariant(a) {
  const chosen = VARIANTS.indexOf(a.opt.tour)
  return chosen >= 0 ? VARIANTS[chosen] : a.pick(VARIANTS)
}

// Départ côte à côte sur le palier, dans un ordre tiré au sort (B3) ; la lave 64 px plus bas.
function initState(a) {
  const s = {
    variant: pickVariant(a),
    movers: [],
    geysers: [],
    ann: { queue: [], nextT: 0 },
    lavaY: START_Y + LAVA_GAP,
    pace: LAVA_START_PACE,
    tier: 0,
    furious: false,
    push: 0,
    eruptT: ERUPT_EVERY,
    geyserT: GEYSER_EVERY,
    climbers: a.players.map(makeClimber),
    told: false,
    lastTick: -1,
    sfxFrames: [],
    steps: 0,
    firstCaught: -1,
    lastStanding: -1,
    record: false,
  }
  s.eruptT = ERUPT_EVERY + (a.rand() * 2 - 1) * ERUPT_JITTER
  a.map.load(buildTower(s, a), { tile: TILE, solid: SOLID, hazard: HAZARD, platform: PLATFORMS })
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const inner = (INNER_MAX - INNER_MIN + 1) * TILE
  order.forEach(function (id, k) {
    const c = s.climbers[id]
    c.x = INNER_MIN * TILE + ((k + 0.5) * inner) / order.length - BODY_W / 2
    c.y = START_Y - BODY_H
  })
  return s
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, 12))
}

// Les grands moments passent par une file : une annonce toutes les 3 s au plus (G8), les autres attendent.
function queueAnnounce(s, text, color) {
  if (s.ann.queue.length >= ANNOUNCE_QUEUE) return
  s.ann.queue.push({ text: text, color: color })
}

function flushAnnounce(s, a) {
  if (s.ann.queue.length === 0 || a.t < s.ann.nextT) return
  const next = s.ann.queue.shift()
  a.announce(next.text, next.color)
  s.ann.nextT = a.t + ANNOUNCE_GAP
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, TELL_TEXT)
  })
  queueAnnounce(s, 'LA LAVE MONTE', 'orange')
  queueAnnounce(s, VARIANT_TEXTS[VARIANTS.indexOf(s.variant)], 'cyan')
}

function bodyOf(c) {
  return { x: c.x, y: c.y, w: BODY_W, h: BODY_H }
}

function climbing(s, a) {
  return a.players.filter(function (p) {
    return !a.isOut(p) && s.climbers[p.id].state === 'climb'
  })
}

// Le plus haut des grimpeurs pousse la caméra quand il entre dans le tiers haut de l'image (on chambre).
function leaderPush(s, a) {
  let highest = Infinity
  climbing(s, a).forEach(function (p) {
    highest = Math.min(highest, s.climbers[p.id].y)
  })
  if (highest === Infinity) return 0
  return a.clamp((PUSH_ZONE - (highest - a.view.y)) / PUSH_ZONE, 0, 1) * PUSH_SPEED
}

// Paliers de 30 s annoncés (P7) ; la lave et la caméra montent ensemble, la lave reste toujours à l'image (E11).
function updateLava(s, a) {
  const tier = Math.min(TIER_PACE.length - 1, Math.floor(a.t / TIER_SECONDS))
  if (tier > s.tier) {
    s.tier = tier
    queueAnnounce(s, 'PALIER ' + (tier + 1), 'orange')
    playSfx(s, a, 'power')
  }
  if (!s.furious && a.t >= FURIOUS_AT) {
    s.furious = true
    queueAnnounce(s, 'LAVE FURIEUSE', 'red')
    a.shake(4, 0.4)
  }
  s.pace = (a.t < LAVA_START_SECONDS ? LAVA_START_PACE : TIER_PACE[s.tier]) * speedScale(a)
  s.push = s.steps > 1 && a.t >= LAVA_START_SECONDS ? leaderPush(s, a) * speedScale(a) : 0
  const v = s.pace + s.push
  s.lavaY -= v * a.dt
  a.scroll(0, -v)
  a.intensity(a.clamp(0.3 + s.tier * 0.15 + (s.furious ? 0.1 : 0), 0, 1))
}

// Dix dernières secondes : un bip par seconde, et le bord de l'image rougeoie dans draw (D7).
function tickLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  playSfx(s, a, 'blip')
}

// Éruption : chaque fumée redevient braise, et toute braise sera projetée vers le haut de l'image (B11, T5, T11).
function updateEruption(s, a) {
  if (a.t < s.eruptT) return
  s.eruptT += ERUPT_EVERY + (a.rand() * 2 - 1) * ERUPT_JITTER
  queueAnnounce(s, 'ERUPTION !', 'orange')
  a.shake(3, 0.3)
  playSfx(s, a, 'boom')
  for (let k = 0; k < 4; k++) a.burst(INNER_MIN * TILE + 20 + k * 80, s.lavaY, 'orange', 10)
  a.players.forEach(function (p) {
    const c = s.climbers[p.id]
    if (a.isOut(p) || c.state === 'climb') return
    // Une braise en plein saut ne bouillonne pas en l'air : elle partira en retombant (F11).
    if (c.state === 'smoke' || c.y >= s.lavaY - EMBER_H / 2 - 1) c.bubbleT = EMBER_BUBBLE
    c.state = 'ember'
    c.emberT = EMBER_SECONDS
    c.launch = true
    a.tell(p, 'ÉRUPTION : VISE !')
  })
}

// Geysers dans la moitié basse de l'image, au-dessus de la lave : ils servent les derniers (E6, E9).
function spawnGeyser(s, a) {
  const yLo = a.view.y + a.view.h / 2
  const yHi = s.lavaY - GEYSER_H - TILE
  if (yHi <= yLo || s.geysers.length >= GEYSER_MAX) return
  for (let k = 0; k < GEYSER_TRIES; k++) {
    const x = a.randInt(INNER_MIN * TILE + 2, (INNER_MAX + 1) * TILE - GEYSER_W - 2)
    const y = a.randInt(Math.ceil(yLo), Math.floor(yHi))
    if (a.map.at(x + GEYSER_W / 2, y + GEYSER_H / 2) !== EMPTY) continue
    s.geysers.push({ x: x, y: y, t: 0 })
    return
  }
}

function updateGeysers(s, a) {
  if (a.opt.geysers && a.t >= s.geyserT) {
    s.geyserT = a.t + GEYSER_EVERY
    spawnGeyser(s, a)
  }
  s.geysers.forEach(function (gy) {
    gy.t += a.dt
  })
  s.geysers = s.geysers.filter(function (gy) {
    return gy.t < GEYSER_LIFE && gy.y + GEYSER_H < s.lavaY
  })
}

function updateMovers(s, a) {
  s.movers.forEach(function (m) {
    let nx = m.x + m.dir * MOVER_SPEED * a.dt
    if (nx >= m.x1) {
      nx = m.x1
      m.dir = -1
    } else if (nx <= m.x0) {
      nx = m.x0
      m.dir = 1
    }
    m.dx = nx - m.x
    m.x = nx
  })
}

// Une plateforme mobile ne retient que ce qui tombe dessus par le haut, comme les plateformes de la carte.
function landOnMovers(s, c, prevBottom) {
  c.carried = -1
  s.movers.forEach(function (m, i) {
    const overlap = c.x + BODY_W > m.x && c.x < m.x + MOVER_W
    if (c.vy >= 0 && overlap && prevBottom <= m.y + 1 && c.y + BODY_H >= m.y) {
      c.y = m.y - BODY_H
      c.vy = 0
      c.ground = true
      c.carried = i
    }
  })
}

function floorOf(c) {
  return Math.round((START_Y - (c.y + BODY_H)) / (FLOOR_GAP * TILE))
}

function tileUnder(a, c) {
  return a.map.at(c.x + BODY_W / 2, c.y + BODY_H + 1)
}

// Marche : réponse au premier pas (C9) ; sur la glace, on glisse et on freine mal.
function steer(s, a, p, c) {
  const frozen = c.stunT > 0 || c.squashT > 0 || !a.connected(p)
  const x = frozen ? 0 : a.input(p).x
  const ice = c.ground && tileUnder(a, c) === ICE
  const target = x * RUN_SPEED
  const rate = (x !== 0 ? (ice ? ICE_ACCEL : ACCEL) : ice ? ICE_FRICTION : FRICTION) * a.dt
  c.vx += a.clamp(target - c.vx, -rate, rate)
  if (x !== 0) c.face = x > 0 ? 1 : -1
}

// Tout appui laisse une trace sous les pieds (C8) et reste en mémoire 0,15 s ; plus on court, plus on saute haut.
function readJump(s, a, p, c) {
  if (a.connected(p) && a.pressed(p, 'a')) {
    c.bufferT = JUMP_BUFFER
    c.tapT = TAP_FLASH
  }
  const canJump = (c.ground || c.airT < COYOTE_SECONDS) && c.stunT <= 0 && c.squashT <= 0
  if (c.bufferT > 0 && canJump) {
    c.vy = -(JUMP_BASE + Math.abs(c.vx) * JUMP_RUN_BONUS)
    c.bufferT = 0
    c.ground = false
    c.airT = COYOTE_SECONDS
    c.takeoff = floorOf(c)
    playSfx(s, a, 'jump')
  }
  if (c.vy < 0 && a.released(p, 'a')) c.vy *= JUMP_CUT
}

// Atterrissage : un ressort relance très haut ; deux étages ou plus d'un coup font monter le combo et la note (T7).
function land(s, a, p, c) {
  const gained = floorOf(c) - c.takeoff
  if (gained >= COMBO_FLOORS) {
    c.combo += 1
    c.maxCombo = Math.max(c.maxCombo, c.combo)
    playSfx(s, a, 'coin', Math.min(c.combo, 12))
    if (c.combo >= COMBO_SHOW) {
      a.addScore(p, c.combo)
      a.popup(c.x + BODY_W / 2, c.y - 6, 'COMBO X' + c.combo, 'yellow')
    }
  } else if (gained < 1) {
    c.combo = 0
  }
  if (c.gain > 0) a.popup(c.x + BODY_W / 2, c.y - 2, '+' + c.gain, p.color)
  c.gain = 0
  c.takeoff = floorOf(c)
  if (tileUnder(a, c) !== SPRING) return
  c.vy = -SPRING_SPEED
  c.ground = false
  c.airT = COYOTE_SECONDS
  playSfx(s, a, 'bounce')
  a.burst(c.x + BODY_W / 2, c.y + BODY_H, 'white', 8)
}

// Pics : rebond vers le bas, sonné un instant, combo perdu ; jamais mortels (T4).
function prick(s, a, p, c) {
  c.vy = SPIKE_KNOCK
  c.stunT = SPIKE_STUN
  c.invT = INVULN_SECONDS
  c.combo = 0
  playSfx(s, a, 'hit')
  a.shake(2, 0.15)
  a.burst(c.x + BODY_W / 2, c.y + BODY_H, 'red', 10)
  a.rumble(p, 150)
}

function grabGems(s, a, p, c) {
  const cx = c.x + BODY_W / 2
  const probes = [c.y + 1, c.y + BODY_H - 1]
  probes.forEach(function (y) {
    if (a.map.at(cx, y) !== GEM) return
    const col = Math.floor(cx / TILE)
    const row = Math.floor(y / TILE)
    a.map.set(col, row, EMPTY)
    a.addScore(p, GEM_POINTS)
    a.popup(col * TILE + TILE / 2, row * TILE, '+' + GEM_POINTS, 'yellow')
    a.burst(col * TILE + TILE / 2, row * TILE + TILE / 2, 'yellow', 6)
    playSfx(s, a, 'coin')
  })
}

// Un point par mètre gagné au-dessus de son meilleur, double en lave furieuse ; le record du jeu s'annonce (P7).
function scoreHeight(s, a, p, c) {
  const meters = Math.floor((START_Y - (c.y + BODY_H)) / METER)
  if (meters <= c.best) return
  const points = (meters - c.best) * (s.furious ? 2 : 1)
  c.best = meters
  c.gain += points
  a.addScore(p, points)
  if (!s.record && a.best > 0 && a.score(p) > a.best) {
    s.record = true
    queueAnnounce(s, 'NOUVEAU RECORD', 'yellow')
  }
}

// Rattrapé par la lave : on devient braise, à la même abscisse, posée sur la lave (B8, T11).
function catchClimber(s, a, p, c) {
  c.state = 'ember'
  c.emberT = EMBER_SECONDS
  c.bubbleT = EMBER_BUBBLE
  c.y = s.lavaY - EMBER_H / 2
  c.vx = 0
  c.vy = 0
  c.combo = 0
  c.caughtAt = a.t
  if (s.firstCaught < 0) s.firstCaught = p.id
  a.burst(c.x + BODY_W / 2, s.lavaY, 'orange', 16)
  playSfx(s, a, 'lose')
  a.shake(3, 0.25)
  a.rumble(p, 300)
  a.tell(p, 'BRAISE : SAUTE !')
}

function stepClimber(s, a, p, c) {
  readJump(s, a, p, c)
  steer(s, a, p, c)
  const wasAir = !c.ground
  c.vy = Math.min(FALL_MAX, c.vy + GRAVITY * a.dt)
  const carry = c.carried >= 0 && s.movers[c.carried] ? s.movers[c.carried].dx : 0
  const prevBottom = c.y + BODY_H
  const body = bodyOf(c)
  const res = a.map.move(body, c.vx * a.dt + carry, c.vy * a.dt)
  c.x = body.x
  c.y = body.y
  if (res.hitX) c.vx = 0
  if (res.hitY) c.vy = 0
  c.ground = res.ground === true
  landOnMovers(s, c, prevBottom)
  c.airT = c.ground ? 0 : c.airT + a.dt
  if (c.ground && wasAir) land(s, a, p, c)
  if (res.hazard && c.invT <= 0) prick(s, a, p, c)
  grabGems(s, a, p, c)
  scoreHeight(s, a, p, c)
  if (c.y + BODY_H > s.lavaY + LAVA_SINK) catchClimber(s, a, p, c)
}

// Retomber sur la tête d'un autre : rebond très haut pour l'un, écrasé une demi-seconde pour l'autre (T4, T12).
function stompHeads(s, a) {
  const live = climbing(s, a)
  live.forEach(function (p) {
    const upper = s.climbers[p.id]
    if (upper.vy <= 0) return
    live.forEach(function (q) {
      const low = s.climbers[q.id]
      if (q.id === p.id || upper.vy <= 0 || Math.abs(upper.x - low.x) >= BODY_W) return
      const bottom = upper.y + BODY_H
      if (bottom < low.y || bottom > low.y + HEAD_DEPTH) return
      upper.y = low.y - BODY_H
      upper.vy = -HEAD_BOUNCE
      upper.ground = false
      upper.stomps += 1
      low.squashT = SQUASH_SECONDS
      low.stomped += 1
      playSfx(s, a, 'bounce')
      a.burst(low.x + BODY_W / 2, low.y, q.color, 8)
    })
  })
}

// Braise touchée : elle reprend sa place de grimpeur juste au-dessus de lui, qui encaisse une brûlure (T5).
function relight(s, a, p, c, q, target) {
  c.state = 'climb'
  c.x = target.x
  c.y = target.y - BODY_H - 2
  c.vx = 0
  c.vy = -RELIGHT_POP
  c.ground = false
  c.airT = COYOTE_SECONDS
  c.invT = INVULN_SECONDS
  c.takeoff = floorOf(c)
  c.relights += 1
  target.vy = BURN_KNOCK
  target.stunT = BURN_STUN
  target.combo = 0
  a.burst(c.x + BODY_W / 2, c.y + BODY_H, p.color, 14)
  a.popup(c.x + BODY_W / 2, c.y - 6, 'RALLUME', p.color)
  playSfx(s, a, 'power')
  a.rumble(q, 120)
  a.tell(p, 'RALLUME ! GRIMPE')
}

// Braise : elle bouillonne, puis saute hors de la lave ; elle traverse les plateformes ; 10 s, puis fumée (B11).
function stepEmber(s, a, p, c) {
  c.emberT -= a.dt
  c.bubbleT -= a.dt
  const surface = s.lavaY - EMBER_H / 2
  const onLava = c.y >= surface - 1
  // Elle ne s'éteint qu'une fois retombée : pas de saut d'image en plein vol (F11).
  if (c.emberT <= 0 && onLava) {
    c.state = 'smoke'
    c.launch = false
    c.y = surface
    a.tell(p, 'ÉRUPTION BIENTÔT')
    return
  }
  const live = a.connected(p)
  // Un appui un peu tôt, avant de retomber sur la lave, compte quand même (C11).
  if (live && a.pressed(p, 'a')) {
    c.tapT = TAP_FLASH
    c.bufferT = JUMP_BUFFER
  }
  if (onLava && c.bubbleT <= 0 && c.emberT > 0 && (c.launch || c.bufferT > 0)) {
    if (!c.launch) c.hits += 1
    c.vy = -(c.launch ? EMBER_LAUNCH : EMBER_JUMP)
    c.launch = false
    c.bufferT = 0
    playSfx(s, a, 'jump')
  }
  c.vx = (live ? a.input(p).x : 0) * EMBER_SPEED
  c.x = a.clamp(c.x + c.vx * a.dt, (INNER_MIN) * TILE, (INNER_MAX + 1) * TILE - EMBER_W)
  c.vy = Math.min(FALL_MAX, c.vy + GRAVITY * a.dt)
  c.y = Math.min(surface, c.y + c.vy * a.dt)
  if (c.y >= surface) c.vy = 0
  const me = { x: c.x, y: c.y, w: EMBER_W, h: EMBER_H }
  climbing(s, a).forEach(function (q) {
    const target = s.climbers[q.id]
    if (c.state !== 'ember' || target.invT > 0 || !a.hit(me, bodyOf(target))) return
    relight(s, a, p, c, q, target)
  })
}

// Fumée : elle glisse sur la lave pour choisir d'où l'éruption la projettera ; un appui se voit aussi (C8, D5).
function stepSmoke(s, a, p, c) {
  const live = a.connected(p)
  if (live && a.pressed(p, 'a')) c.tapT = TAP_FLASH
  c.vx = (live ? a.input(p).x : 0) * SMOKE_SPEED
  c.x = a.clamp(c.x + c.vx * a.dt, INNER_MIN * TILE, (INNER_MAX + 1) * TILE - EMBER_W)
  c.y = s.lavaY - EMBER_H / 2
  c.vy = 0
}

function tickTimers(c, a) {
  c.bufferT = Math.max(0, c.bufferT - a.dt)
  c.tapT = Math.max(0, c.tapT - a.dt)
  c.stunT = Math.max(0, c.stunT - a.dt)
  c.invT = Math.max(0, c.invT - a.dt)
  c.squashT = Math.max(0, c.squashT - a.dt)
}

// Geyser vert : il propulse vers le haut le grimpeur qui le traverse, une fois, après 0,6 s d'avertissement (E11).
function takeGeysers(s, a, p, c) {
  s.geysers.forEach(function (gy) {
    if (gy.t < GEYSER_WARN || gy.t >= GEYSER_LIFE) return
    if (!a.hit(bodyOf(c), { x: gy.x, y: gy.y, w: GEYSER_W, h: GEYSER_H })) return
    gy.t = GEYSER_LIFE
    c.vy = -GEYSER_SPEED
    c.ground = false
    c.airT = COYOTE_SECONDS
    c.takeoff = floorOf(c)
    c.geysers += 1
    a.popup(c.x + BODY_W / 2, c.y - 6, 'GEYSER', 'green')
    a.burst(c.x + BODY_W / 2, c.y + BODY_H, 'green', 14)
    playSfx(s, a, 'power')
  })
}

// Chacun reste à l'image (O2) : retenu au bord haut par a.keep, suivi par a.track, braise et fumée comprises.
function keepInView(s, a, p, c) {
  const body = { x: c.x, y: c.y, w: BODY_W, h: BODY_H }
  if (s.steps > 1 && a.keep(p, body)) {
    if (body.y > c.y && c.vy < 0) c.vy = 0
    c.x = body.x
    c.y = body.y
  }
  a.track(p, c.x + BODY_W / 2, c.y + BODY_H / 2)
}

// Titres de fin, par priorité et sans doublon ; qui n'a rien gagné repart GRIMPEUR TENACE (E15, T9).
// `top` : titre au superlatif, réservé au vrai meilleur ; s'il a déjà un titre, personne d'autre ne le reçoit.
const AWARD_TITLES = [
  { text: 'ROI DU COMBO', stat: 'maxCombo', min: COMBO_SHOW, top: true },
  { text: 'PLUS HAUT', stat: 'best', min: 1, top: true },
  { text: 'DERNIER DEBOUT', stat: 'lastStanding', min: 0 },
  { text: 'PHÉNIX', stat: 'relights', min: 1 },
  { text: 'CRACHE-FEU', stat: 'hits', min: 3 },
  { text: 'FUSÉE HUMAINE', stat: 'geysers', min: 1 },
  { text: 'TÊTE DE PONT', stat: 'stomps', min: 1 },
  { text: 'TAPIS DE SAUT', stat: 'stomped', min: 1 },
  { text: 'CHAUSSONS BRÛLÉS', stat: 'firstCaught', min: 0 },
]
const AWARD_FALLBACK = 'GRIMPEUR TENACE'

function awardHolder(s, a, title, given) {
  if (title.stat === 'lastStanding' || title.stat === 'firstCaught') {
    const id = s[title.stat]
    return id >= 0 && given[id] === null ? id : -1
  }
  let holder = -1
  let record = title.min - 1
  a.players.forEach(function (p) {
    const v = s.climbers[p.id][title.stat]
    if ((title.top || given[p.id] === null) && v > record) {
      record = v
      holder = p.id
    }
  })
  // Le second ne devient jamais PLUS HAUT parce que le premier est déjà ROI DU COMBO : un titre dit vrai (T9).
  return holder >= 0 && given[holder] === null ? holder : -1
}

function giveAwards(s, a) {
  const given = a.players.map(function () {
    return null
  })
  AWARD_TITLES.forEach(function (title) {
    const id = awardHolder(s, a, title, given)
    if (id >= 0) given[id] = title.text
  })
  a.players.forEach(function (p) {
    a.award(p, given[p.id] === null ? AWARD_FALLBACK : given[p.id])
  })
}

// Plus aucun grimpeur : braises et fumées s'éteignent, la partie finit (P2) ; un seul : DERNIER DEBOUT (T8).
function checkStanding(s, a) {
  const live = climbing(s, a)
  if (live.length === 1 && a.players.length > 1 && s.lastStanding < 0) {
    s.lastStanding = live[0].id
    queueAnnounce(s, 'DERNIER DEBOUT', live[0].color)
  }
  if (live.length > 0) return
  giveAwards(s, a)
  a.players.forEach(function (p) {
    if (!a.isOut(p)) a.eliminate(p)
  })
}

function stepPlayer(s, a, p) {
  const c = s.climbers[p.id]
  tickTimers(c, a)
  if (c.state === 'climb') {
    stepClimber(s, a, p, c)
    if (c.state === 'climb') takeGeysers(s, a, p, c)
  } else if (c.state === 'ember') {
    stepEmber(s, a, p, c)
  } else {
    stepSmoke(s, a, p, c)
  }
  keepInView(s, a, p, c)
}

function updateGame(s, a) {
  s.steps += 1
  tellControls(s, a)
  flushAnnounce(s, a)
  tickLastSeconds(s, a)
  updateLava(s, a)
  updateEruption(s, a)
  updateGeysers(s, a)
  updateMovers(s, a)
  a.players.forEach(function (p) {
    if (!a.isOut(p)) stepPlayer(s, a, p)
  })
  stompHeads(s, a)
  if (a.frame % AWARD_EVERY === 0 || a.timeLeft <= 1) giveAwards(s, a)
  checkStanding(s, a)
}

// Dessin : coordonnées du monde, le SDK décale ; seul le bord rouge des dix dernières secondes est fixe (g.fixed).
const BRICK_STEP = 16
const MARK_FLOORS = 10
const LAVA_WAVE = 3
const LAVA_WAVE_HZ = 1.5
const GEM_R = 3

// Cheminée de briques noires : des joints qui défilent avec la tour, et la hauteur peinte tous les 10 étages.
function drawBackdrop(s, g, a) {
  const y0 = Math.floor(a.view.y / BRICK_STEP) * BRICK_STEP
  for (let y = y0; y < a.view.y + a.view.h; y += BRICK_STEP) {
    g.rect(INNER_MIN * TILE, y, (INNER_MAX - INNER_MIN + 1) * TILE, 1, 'panel')
  }
  const step = FLOOR_GAP * TILE * MARK_FLOORS
  const first = Math.ceil((START_Y - (a.view.y + a.view.h)) / step)
  for (let k = Math.max(1, first); k <= Math.max(1, first) + 1; k++) {
    if (textFits(a, START_Y - k * step - 10, 7)) g.text(k * step / METER + ' M', INNER_MIN * TILE + 3, START_Y - k * step - 10, 'gray')
  }
  g.alpha(VENUE_ALPHA)
  if (textFits(a, START_Y + 14, 14)) g.text(a.opt.nom, a.W / 2, START_Y + 14, 'blue', { size: 2, align: 'center' })
  g.alpha(1)
}

// Murs et sol gris, plateformes blanches, glace bleue, ressorts bleus et blancs, pics rouges, gemmes jaunes (F7).
function drawTile(g, ch, x, y, size) {
  if (ch === EMPTY) return
  if (ch === SOLID) {
    g.rect(x, y, size, size, 'panel')
    g.rect(x, y + ((x / size) % 2) * (size / 2), size, 1, 'gray')
  } else if (ch === PLATFORM) {
    g.rect(x, y, size, 3, 'gray')
    g.rect(x, y, size, 1, 'white')
  } else if (ch === ICE) {
    g.rect(x, y, size, 3, 'blue')
    g.rect(x + 1, y, 3, 1, 'white')
  } else if (ch === SPRING) {
    g.rect(x, y + 1, size, 2, 'blue')
    g.line(x + 2, y, x + size - 3, y - 3, 'white')
    g.rect(x + 1, y - 4, size - 2, 1, 'white')
  } else if (ch === HAZARD) {
    g.poly([[x, y + 3], [x + size / 4, y - 4], [x + size / 2, y + 3]], 'red')
    g.poly([[x + size / 2, y + 3], [x + (3 * size) / 4, y - 4], [x + size, y + 3]], 'red')
  } else if (ch === GEM) {
    const cx = x + size / 2
    const cy = y + size / 2
    g.poly([[cx, cy - GEM_R], [cx + GEM_R, cy], [cx, cy + GEM_R], [cx - GEM_R, cy]], 'yellow')
    g.rect(cx - 1, cy - 1, 1, 1, 'white')
  }
}

function visible(a, y, h) {
  return y + h >= a.view.y && y <= a.view.y + a.view.h
}

// Un texte n'est écrit que s'il tient entier dans l'image, bandeau compris (G2).
function textFits(a, y, h) {
  return y >= a.view.y - a.top && y + h <= a.view.y + a.view.h
}

function drawMovers(s, g, a) {
  s.movers.forEach(function (m) {
    if (!visible(a, m.y, MOVER_H)) return
    g.rect(Math.round(m.x), m.y, MOVER_W, MOVER_H, 'white')
    g.rect(Math.round(m.x) + 2, m.y + MOVER_H, MOVER_W - 4, 1, 'gray')
  })
}

// Geyser : bouillons verts au ras de sa place pendant l'avertissement, puis colonne verte (E11, O5).
function drawGeysers(s, g, a) {
  s.geysers.forEach(function (gy) {
    if (gy.t < GEYSER_WARN) {
      if (Math.floor(gy.t * BLINK_HZ) % 2 === 0) g.rect(gy.x, gy.y + GEYSER_H - 3, GEYSER_W, 3, 'green')
      return
    }
    g.alpha(0.6)
    g.rect(gy.x, gy.y, GEYSER_W, GEYSER_H, 'green')
    g.alpha(1)
    g.glow(true)
    g.rect(gy.x + GEYSER_W / 2 - 1, gy.y, 2, GEYSER_H, 'white')
    g.glow(false)
  })
}

// Lave orange, rouge en lave furieuse, qui ondule et bouillonne ; elle ne quitte jamais l'image (E11).
function drawLava(s, g, a) {
  const color = s.furious ? 'red' : 'orange'
  const surface = Math.round(s.lavaY)
  g.rect(0, surface, a.W, Math.max(0, a.view.y + a.view.h - surface), color)
  for (let k = 0; k < BUBBLE_COUNT; k++) {
    const x = (k + 0.5) * (a.W / BUBBLE_COUNT)
    const lift = Math.round(Math.sin(a.t * LAVA_WAVE_HZ * 2 + k) * LAVA_WAVE)
    g.circle(x, surface + lift, 4, color)
    g.circle(x + 6, surface + 4 + lift, 1, 'yellow')
  }
}

// Grimpeur à sa couleur ; clignote après un retour (E8), s'aplatit sous un pied, trait blanc à chaque appui (C8).
function drawClimber(s, g, a, p, c) {
  const x = Math.round(c.x)
  const y = Math.round(c.y)
  const blink = c.invT > 0 && Math.floor(a.t * BLINK_HZ) % 2 === 1
  g.alpha(!a.connected(p) ? GHOST_ALPHA : blink ? BLINK_ALPHA : 1)
  if (c.squashT > 0) {
    g.rect(x - 1, y + BODY_H - 4, BODY_W + 2, 4, p.color)
    g.rect(x + 1, y + BODY_H - 3, 2, 1, 'white')
    g.rect(x + BODY_W - 3, y + BODY_H - 3, 2, 1, 'white')
  } else {
    g.sprite(c.ground ? CLIMBER_STAND : CLIMBER_JUMP, x, y, { color: p.color, flipX: c.face < 0 })
  }
  g.alpha(1)
  if (c.stunT > 0) g.ring(x + BODY_W / 2, y - 2, 3, 'white')
  if (c.tapT > 0) g.rect(x - 1, y + BODY_H + 1, BODY_W + 2, 1, 'white')
}

// Braise : à moitié dans la lave pendant qu'elle bouillonne ; un anneau à la couleur du joueur dit à qui elle est.
function drawEmber(s, g, a, p, c) {
  const x = Math.round(c.x)
  const y = Math.round(c.y + (c.bubbleT > 0 ? EMBER_H / 2 : 0))
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.sprite(EMBER, x, y)
  g.alpha(1)
  g.ring(x + EMBER_W / 2, y + EMBER_H / 2, EMBER_W - 2, c.tapT > 0 ? 'white' : p.color)
}

// Fumée grise : le joueur attend l'éruption, son pseudo reste à l'image (B8).
function drawSmoke(s, g, a, p, c) {
  const x = Math.round(c.x + EMBER_W / 2)
  const y = Math.round(c.y)
  const rise = Math.round(Math.sin(a.t * 2 + p.id) * 2)
  g.alpha(SMOKE_ALPHA)
  g.circle(x, y + rise, 4, 'gray')
  g.circle(x + 3, y - 3 + rise, 3, 'gray')
  g.alpha(1)
  g.ring(x, y + rise, 5, c.tapT > 0 ? 'white' : p.color)
}

function drawPlayer(s, g, a, p) {
  const c = s.climbers[p.id]
  if (a.isOut(p)) return
  if (c.state === 'climb') drawClimber(s, g, a, p, c)
  else if (c.state === 'ember') drawEmber(s, g, a, p, c)
  else drawSmoke(s, g, a, p, c)
}

// Places possibles d'un pseudo : au-dessus du personnage, puis une ligne plus haut à chaque fois, puis dessous.
function tagSpots(c) {
  const spots = []
  for (let k = 0; k < TAG_TRIES_UP; k++) spots.push(c.y - TAG_ABOVE - k * TAG_H)
  for (let k = 0; k < TAG_TRIES_DOWN; k++) spots.push(c.y + TAG_BELOW + k * TAG_H)
  return spots
}

// Pseudos lisibles à 8 (B6, B10) : du plus bas au plus haut, chacun prend la première place libre près de son
// personnage. NOTE 2026-11 : les deux hauteurs alternées ne suffisaient pas, braises et fumées s'empilent au même
// endroit et quatre pseudos se couvraient (aperçus). Tableaux locaux seulement : draw ne touche pas s (A8).
function drawTags(s, g, a) {
  const order = a.players.map(function (p) {
    return p.id
  }).sort(function (i, j) {
    return s.climbers[j].y - s.climbers[i].y || i - j
  })
  const lo = a.view.y + 4
  const hi = a.view.y + a.view.h - 6
  const placed = []
  order.forEach(function (id) {
    const p = a.players[id]
    const c = s.climbers[id]
    const half = (Math.min(TAG_CHARS, p.name.length) * TAG_CHAR_W) / 2 + 1
    const x = a.clamp(c.x + BODY_W / 2, a.view.x + half + 2, a.view.x + a.W - half - 2)
    const free = tagSpots(c).filter(function (y) {
      return y >= lo && y <= hi && placed.every(function (b) {
        return Math.abs(b.x - x) >= b.half + half || Math.abs(b.y - y) >= TAG_H
      })
    })
    const y = free.length > 0 ? free[0] : a.clamp(c.y - TAG_ABOVE, lo, hi)
    placed.push({ x: x, y: y, half: half })
    g.tag(p, Math.round(x), Math.round(y))
  })
}

// Dix dernières secondes : bord rouge qui bat à 2 Hz (D7, F14).
function drawEdge(s, g, a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * HOT_HZ * 2) % 2 === 1) return
  g.fixed(true)
  g.rect(0, a.top, a.W, 2, 'red')
  g.rect(0, a.H - 2, a.W, 2, 'red')
  g.rect(0, a.top, 2, a.H - a.top, 'red')
  g.rect(a.W - 2, a.top, 2, a.H - a.top, 'red')
  g.fixed(false)
}

function drawGame(s, g, a) {
  g.clear('bg')
  drawBackdrop(s, g, a)
  g.tiles(function (ch, x, y, size) {
    drawTile(g, ch, x, y, size)
  })
  drawMovers(s, g, a)
  drawGeysers(s, g, a)
  drawLava(s, g, a)
  a.players.forEach(function (p) {
    drawPlayer(s, g, a, p)
  })
  drawTags(s, g, a)
  drawEdge(s, g, a)
}

// Pseudo-hasard pur (instant, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, id) {
  const n = Math.sin(Math.floor(a.frame / BOT_SLOW_FRAMES) * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function standable(ch) {
  return ch === PLATFORM || ch === ICE || ch === SPRING
}

// Plateforme de la ligne row la plus proche de cx (tuiles et plateformes mobiles), ou null.
function rowTarget(s, a, row, cx) {
  let best = null
  for (let col = INNER_MIN; col <= INNER_MAX; col++) {
    const x = col * TILE + TILE / 2
    if (standable(a.map.at(x, row * TILE)) && (best === null || Math.abs(x - cx) < Math.abs(best - cx))) best = x
  }
  s.movers.forEach(function (m) {
    const x = m.x + MOVER_W / 2
    if (Math.floor(m.y / TILE) === row && (best === null || Math.abs(x - cx) < Math.abs(best - cx))) best = x
  })
  return best
}

// En l'air, il garde le cap sur l'étage visé au décollage, puis sur la première ligne garnie sous ses pieds.
function botTarget(s, a, c) {
  const cx = c.x + BODY_W / 2
  const feet = Math.floor((c.y + BODY_H) / TILE)
  if (!c.ground) {
    const aimed = rowTarget(s, a, START_ROW - FLOOR_GAP * (c.takeoff + 1), cx)
    if (aimed !== null || c.vy < 0) return aimed
  }
  for (let k = 0; k < BOT_ROWS; k++) {
    const best = rowTarget(s, a, c.ground ? feet - 2 - k : feet + k, cx)
    if (best !== null) return best
  }
  return null
}

// Fumées de robots : chacune attend un peu à côté des autres, sur quatre places espacées de 12 px.
const BOT_SMOKE_SLOTS = 4
const BOT_SMOKE_GAP = 12

// Braise : elle suit le grimpeur le plus bas, se dirige sur lui en vol et saute quand il passe au-dessus, à portée.
// Fumée : elle se place sous lui pour la prochaine éruption.
function botEmber(s, a, id, c) {
  let prey = null
  climbing(s, a).forEach(function (q) {
    const t = s.climbers[q.id]
    if (prey === null || t.y > prey.y) prey = t
  })
  if (prey === null) return { x: 0, a: false }
  const smoke = c.state === 'smoke'
  const spread = smoke ? ((id % BOT_SMOKE_SLOTS) - (BOT_SMOKE_SLOTS - 1) / 2) * BOT_SMOKE_GAP : 0
  const dx = prey.x + spread - c.x
  const near = !smoke && Math.abs(dx) < BOT_EMBER_NEAR && c.y - prey.y < BOT_EMBER_REACH
  return { x: Math.abs(dx) < 2 ? 0 : dx > 0 ? 1 : -1, a: near && (a.frame + id) % 2 === 0 }
}

// Grimpeur : un geyser tout proche d'abord, sinon la plateforme du dessus ; il saute au sol quand elle est à portée.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const c = s.climbers[id]
  if (c === undefined) return { x: 0, a: false }
  if (c.state !== 'climb') return botEmber(s, a, id, c)
  const cx = c.x + BODY_W / 2
  let goal = botTarget(s, a, c)
  s.geysers.forEach(function (gy) {
    if (gy.t >= GEYSER_WARN && Math.abs(gy.x + GEYSER_W / 2 - cx) < 40 && Math.abs(gy.y - c.y) < 40) goal = gy.x + GEYSER_W / 2
  })
  if (goal === null) goal = a.W / 2
  const dx = goal - cx
  const noise = botNoise(a, id)
  const dir = Math.abs(dx) < 2 ? 0 : dx > 0 ? 1 : -1
  // En l'air, il garde le bouton tant qu'il monte (saut entier) ; au sol, il relâche une image sur deux pour réappuyer.
  if (!c.ground) return { x: dir, a: c.vy < 0 }
  // L'étage du dessus est encore hors de l'image : il attend la caméra au lieu de buter contre le bord.
  if (c.y - FLOOR_GAP * TILE < a.view.y) return { x: 0, a: false }
  // Au bord d'une plateforme, il saute au lieu de tomber, même quand il glisse sur la glace sans rien toucher.
  const lean = dir !== 0 ? dir : Math.abs(c.vx) > BOT_SLIDE ? (c.vx > 0 ? 1 : -1) : 0
  const probe = cx + lean * (BODY_W / 2 + 2)
  const ride = c.carried >= 0 ? s.movers[c.carried] : undefined
  const off = ride !== undefined ? probe < ride.x || probe > ride.x + MOVER_W : !standable(a.map.at(probe, c.y + BODY_H + 1))
  const edge = lean !== 0 && off
  const jump = (Math.abs(dx) < BOT_NEAR || edge) && noise >= BOT_BLUNDER
  return { x: dir, a: jump && (a.frame + id) % 2 === 0 }
}

Arcadian.game({
  title: 'Lave Montante',
  tagline: 'Grimpe plus vite que la lave et monte le plus haut',
  players: { min: 1, max: 8 },
  controls: 'lr+a',
  duration: 150,
  genre: ['course', 'reflexe', 'arene'],
  tags: ['lave', 'tour', 'plateformes', 'escalade', 'volcan'],
  mode: 'realtime',
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La légende de `a` redit le a.tell du début de manche
  // (TELL_TEXT, C5) : le grimpeur et la braise sautent tous deux avec A, un seul rôle (C4).
  howto: {
    aim: 'Un point par mètre gagné : monte plus haut que les autres',
    pad: { lr: 'Se déplacer', a: 'Sauter' },
    tips: [
      'Saute plusieurs étages d’un coup pour un combo',
      'Brûlé ? Ta braise saute : touche un grimpeur pour revenir',
    ],
  },
  format: 'survival',
  goal: 'versus',
  world: { w: 320, h: 8000 },
  camera: 'scroll',
  style: 'neon',
  music: 'tension',
  options: {
    vitesse: { label: 'Vitesse lave', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    tour: { label: 'Tour', type: 'choice', choices: ['hasard', 'classique', 'patinoire', 'trampolines', 'ascenseurs'], default: 'hasard' },
    geysers: { label: 'Geysers', type: 'toggle', default: true, labels: { true: 'Avec geysers', false: 'Sans geysers' } },
    nom: { label: 'Nom du volcan', type: 'text', max: 16, default: 'PIC FONDANT' },
  },
  init: initState,
  update: updateGame,
  draw: drawGame,
  bot: botInput,
})
