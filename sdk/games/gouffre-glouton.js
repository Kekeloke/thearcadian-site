// Gouffre Glouton : jeu officiel Arcadian.
// Rôle : de 2 à 8 gouffres avalent une ville de nuit vue de dessus ; tout ce qui est plus petit passe, rivaux compris.
// Contrat : sdk/SPEC.md v1.6 (a.sfx avec step, a.announce, a.award) ; le pseudo suit chaque gouffre toute la manche (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ;
// draw ne fait que lire ; bot ne lit que l'écran commun.
// Testé par : npm run validate -- sdk/games/gouffre-glouton.js ; node scripts/make-shots.js gouffre-glouton ; scripts/test-sdk.js.

// Paliers du gouffre : rayon d'affichage et de bouche. Au-delà de 4 joueurs, des gouffres plus petits
// gardent la ville lisible (B10).
const LEVEL_MAX = 7
const RADII_BIG = [5, 8, 11, 14, 17, 20, 23]
const RADII_SMALL = [4, 6, 8, 10, 13, 15, 18]
const SMALL_FROM_PLAYERS = 5
// Points d'appétit cumulés pour atteindre chaque palier : cinq miettes suffisent au premier (avant 5 s).
// NOTE 2026-11 : la ville nourrit autant à 2 qu'à 8. Avec un dernier palier à 210, le premier gouffre touchait
// le plafond vers 30 s à 2 joueurs et 48 s à 8, puis ne grandissait plus ; à 2, deux gouffres au même palier
// ne pouvaient plus s'avaler. Paliers allongés, et 10 % de plus par joueur sous 8 dès le troisième : le meneur
// touche le dernier vers 90 s à tout effectif, le monument d'or (palier 5) reste à portée de plusieurs (mesuré, robots).
const LEVEL_XP = [0, 5, 22, 55, 120, 240, 420]
const XP_FULL_PLAYERS = 8
const XP_PER_MISSING = 0.1
const XP_SCALED_FROM = 2
const GROW_SPEED = 24
// Plus on est gros, plus on est lent : les petits filent et peuvent fuir (E6, T5).
const SPEED_SMALL = 75
const SPEED_BIG = 45
const DEAD_ZONE = 0.2

// Une bouchée : l'objet glisse vers le centre en rétrécissant ; la bouche avale ce qui dépasse à moitié du bord.
const BITE_SECONDS = 0.3
const MOUTH_REACH = 0.5
const COMBO_WINDOW = 0.8
const COMBO_MAX_STEP = 12
const CHEW_SECONDS = 0.25

// Avaler un rival : 0,5 s d'aspiration visible, qu'on peut fuir (C11, E11).
// NOTE 2026-11 : 0,4 s laissait 0,25 s de réaction avec 150 ms de réseau ; E11 demande 0,5 s d'avance.
const SUCK_SECONDS = 0.5
const SUCK_DECAY = 2
const SUCK_REACH = 0.35
const PLAYER_POINTS_BASE = 5
const PLAYER_POINTS_PER_LEVEL = 2
const LEVELS_LOST = 2
const DOWN_SECONDS = 2
const INVULN_SECONDS = 1.5
const CROWN_BONUS = 15
const CROWN_MIN_SCORE = 10
const CROWN_ANNOUNCE_GAP = 4

// Ville : objets à l'écran selon l'option « Densité » (I3 : 220 au plus).
const ITEMS_BASE = 90
const ITEMS_PER_DENSITY = 20
const ITEMS_MAX = 220
const SPAWN_EVERY = 0.2
const SPAWN_TRIES = 6
const SPAWN_HOLE_MARGIN = 8
const BIG_SPACING = 22
const POP_SECONDS = 0.3
const START_CRUMBS = 8
const START_CRUMB_NEAR = 10
const START_CRUMB_FAR = 26
const START_CRUMB_JITTER = 0.5
const START_RING_X = 0.36
const START_RING_Y = 0.32
const EDGE_MARGIN = 3
const WRAP_MARGIN = 10

// Ruée vers l'or au dernier tiers (D6), annoncée par une étincelle 0,6 s avant (E9, E11).
const GOLD_FROM = 2 / 3
const GOLD_COUNT = 5
const GOLD_FACTOR = 3
const GOLD_WARN = 0.6
const GOLD_TRIES = 10
const GOLD_FAR_LEVEL = 5
const LANDMARK_POINTS = 30
const LANDMARK_NEED = 5
const LANDMARK_RADIUS = 12
const LAST_SECONDS = 10
const LAST_FACTOR = 2
const ANNOUNCE_GAP = 3
const ANNOUNCE_DISTRICT_AT = 0.5
const AWARD_EVERY_FRAMES = 10

// Retours : vibrations (ms), gerbes, secousses (force F13 : moins de 6 hors événement rare).
const RUMBLE_BITE_MS = 30
const RUMBLE_SUCK_MS = 90
const RUMBLE_LEVEL_MS = 120
const RUMBLE_EATEN_MS = 300
const RUMBLE_EAT_MS = 160
const BURST_LEVEL = 12
const BURST_EAT = 18
const BURST_RESPAWN = 10
const BURST_GOLD = 14
const BURST_BITE = 5
const SHAKE_EAT = 3
const SHAKE_EAT_SECONDS = 0.2
const SHAKE_LANDMARK = 6
const SHAKE_LANDMARK_SECONDS = 0.3
const POPUP_RISE = 6

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Couleurs joueur qui interdisent au décor la même teinte (B5).
const ORANGE_PLAYER_HEX = '#ff6b35'
const RED_PLAYER_HEX = '#ff1744'
const BLINK_SECONDS = 0.1
const EDGE_BLINK_RATE = 4
const SHIVER_FRAMES = 4
const STREET_ALPHA = 0.5
// La plaque de la ville reste en retrait : un pseudo posé dessus ne se lit pas « MAXNVILLE ».
const CITY_ALPHA = 0.7
const EYE_GAP = 0.45

// g.tag n'écrit que les 8 premières lettres du pseudo (PROTOCOL.md, bandeau et pseudos).
const TAG_RISE = 6
const TAG_DROP = 8
const TAG_LINE = 8
const TAG_TRIES = 8
const TAG_CHARS = 8
const GLYPH_WIDTH = 6

// Robots polis : ils hésitent avant de chasser (~0,3 s) et changent d'idée deux fois par seconde.
const BOT_FLEE_RANGE = 40
const BOT_CHASE_RANGE = 50
const BOT_CHASE_CHANCE = 0.55
const BOT_SAMPLES = 8
const BOT_THINK_FRAMES = 30
const BOT_NEAR_BONUS = 20
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_MUL_K = 37.719
const HASH_SCALE = 43758.5453

// Vue de dessus ; `#` prend la teinte de l'objet (gris, bleu ou blanc ; or en jaune pendant la ruée).
const SPRITES = {
  CAN: ['.sss.', 'swwws', 'swkws', 'swwws', '.sss.'],
  CONE: ['..w..', '.w#w.', 'w###w', '.w#w.', '..w..'],
  PIGEON: ['.ss...', 'swss..', '.sssss', '..ssss', '..s..s'],
  BENCH: ['########', '#ssssss#', '########', '.s....s.', '.s....s.'],
  LAMP: ['.www.', 'wwwww', '.www.', '..s..', '..s..', '.sss.'],
  CAR: ['.#######.', '##wwwww##', '#k#####k#', '#k#####k#', '##wwwww##', '.#######.'],
  CRATES: ['####.####', '#ss#.#ss#', '####.####', '.........', '####.####', '#ss#.#ss#', '####.####'],
  STALL: ['wwbbwwbbww', 'wwbbwwbbww', 'bbwwbbwwbb', '##########', '#s#s#s#s##', '##########', '.s......s.'],
  TREE: ['..#####..', '.##b####.', '##b###b##', '#########', '###b#####', '##b####b#', '.#######.', '..#####..', '....s....'],
  SHELTER: ['##########', '#wwwwwwww#', '#........#', '##########', '.s......s.'],
  CONTAINER: ['##############', '#s#s#s#s#s#s##', '#s#s#s#s#s#s##', '#s#s#s#s#s#s##', '#s#s#s#s#s#s##', '##############'],
  LORRY: ['#########ww..', '#########www.', '#ssssssss#wkw', '#ssssssss#www', '#########www.', '#########ww..'],
  // Toit rond en quartiers alternés : un anneau clair au centre sombre se prenait pour un gouffre.
  KIOSK: [
    '....##s....', '..####sss..', '.#####ssss.', '.#####ssss.', '######sssss', '#####k#####',
    'sssss######', '.ssss#####.', '.ssss#####.', '..sss####..', '....s##....',
  ],
  BUS: ['.#############.', '#s###s###s###w#', '#############ww', '#############ww', '#s###s###s###w#', '.#############.'],
  BUILDING: [
    '############', '#ssssssssss#', '#s##ssss##s#', '#s##ssss##s#', '#ssss##ssss#', '#sss#ww#sss#',
    '#sss#ww#sss#', '#ssss##ssss#', '#s##ssss##s#', '#s##ssss##s#', '#ssssssssss#', '############',
  ],
  // Monuments d'or de la ruée finale, 12 × 12 dessinés en double : un gros objet qu'on voit de loin.
  CRANE: [
    '############', '#w########w#', '############', '.##......##.', '.##......##.', '.##..##..##.',
    '.##.####.##.', '.##.#ww#.##.', '.##.####.##.', '.##..##..##.', '####....####', '####....####',
  ],
  STATUE: [
    '...###......', '..#####.....', '..#k###w....', '...####ww...', '...######...', '..########..',
    '.##########.', '.#w#######..', '..######....', '....#..#....', '..wwwwwwww..', '.wwwwwwwwww.',
  ],
  FOUNTAIN: [
    '....####....', '..##wwww##..', '.#ww####ww#.', '.#w#bbbb#w#.', '#w#bbwwbb#w#', '#w#bwwwwb#w#',
    '#w#bwwwwb#w#', '#w#bbwwbb#w#', '.#w#bbbb#w#.', '.#ww####ww#.', '..##wwww##..', '....####....',
  ],
  CLOCK: [
    '...######...', '.##wwwwww##.', '.#wwwwkwwww#', '#wwwwwkwwww#', '#wwwwwkwwww#', '#wwwwwkkkkw#',
    '#wwwwwwwwww#', '#wwwwwwwwww#', '.#wwwwwwww#.', '.##wwwwww##.', '...######...', '..########..',
  ],
  CROWN: ['w..w..w', 'y..y..y', 'yy.y.yy', 'yyyyyyy', 'ywywywy'],
}
const LANDMARK_SCALE = 2

// Familles d'objets, du plus petit au plus gros : `need` est le palier qu'il faut pour l'avaler.
// Les familles 3 et 4 changent avec le quartier ; la dernière est le monument d'or de la ruée.
const KINDS = [
  { need: 1, r: 2, pts: 1, w: 40, tint: 'gray', move: 0, sprites: ['CAN', 'CONE', 'PIGEON'] },
  { need: 2, r: 3, pts: 2, w: 22, tint: 'blue', move: 0, sprites: ['BENCH', 'LAMP'] },
  { need: 3, r: 4, pts: 4, w: 12, tint: 'blue', move: 30, sprites: ['CAR'] },
  { need: 4, r: 5, pts: 6, w: 8, tint: 'gray', move: 0, slot: 'small' },
  { need: 5, r: 7, pts: 9, w: 5, tint: 'white', move: 0, slot: 'big' },
  { need: 6, r: 8, pts: 14, w: 4, tint: 'blue', move: 0, sprites: ['BUILDING'] },
  { need: LANDMARK_NEED, r: LANDMARK_RADIUS, pts: LANDMARK_POINTS, w: 0, tint: 'yellow', move: 0, slot: 'mark' },
]
const KIND_CRUMB = 0
const KIND_LANDMARK = 6
const BIG_FROM_KIND = 3

// Quatre quartiers inventés de la ville de nuit ; un tirage par manche (T10).
const DISTRICTS = [
  { name: 'LE PORT', small: 'CRATES', big: 'CONTAINER', bigMove: 0, mark: 'CRANE' },
  { name: 'LE MARCHE', small: 'STALL', big: 'LORRY', bigMove: 20, mark: 'STATUE' },
  { name: 'LE PARC', small: 'TREE', big: 'KIOSK', bigMove: 0, mark: 'FOUNTAIN' },
  { name: 'LA GARE', small: 'SHELTER', big: 'BUS', bigMove: 22, mark: 'CLOCK' },
]
const DISTRICT_PORT = 0
const DISTRICT_MARKET = 1
const DISTRICT_PARK = 2
// Rues : lignes (fraction de la hauteur utile) où roulent les voitures, colonnes pour le dessin.
const STREET_ROWS = [0.3, 0.72]
const STREET_COLS = [0.25, 0.5, 0.75]
const STREET_JITTER = 3

function areaH(a) {
  return a.H - a.top
}

function midY(a) {
  return a.top + areaH(a) / 2
}

function radiusFor(a, lvl) {
  const table = a.players.length >= SMALL_FROM_PLAYERS ? RADII_SMALL : RADII_BIG
  return table[a.clamp(lvl, 1, LEVEL_MAX) - 1]
}

function holeSpeed(lvl) {
  return SPEED_SMALL + ((SPEED_BIG - SPEED_SMALL) * (lvl - 1)) / (LEVEL_MAX - 1)
}

// Appétit cumulé pour quitter le palier idx + 1 ; les deux premiers seuils ne bougent pas, la première bouchée reste rapide.
function xpNeed(a, idx) {
  if (idx < XP_SCALED_FROM) return LEVEL_XP[idx]
  return Math.round(LEVEL_XP[idx] * (1 + XP_PER_MISSING * (XP_FULL_PLAYERS - a.players.length)))
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function isLast(a) {
  return a.timeLeft <= LAST_SECONDS
}

function kindOf(it) {
  return KINDS[it.k]
}

function itemPoints(a, it) {
  const base = kindOf(it).pts * (it.gold ? GOLD_FACTOR : 1)
  return isLast(a) ? base * LAST_FACTOR : base
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_MAX_STEP))
}

// Un grand message toutes les 3 s au plus (G8) : celui qui tombe trop tôt est simplement oublié.
function announce(s, a, text, color) {
  if (a.t - s.announceT < ANNOUNCE_GAP) return false
  s.announceT = a.t
  a.announce(text, color)
  return true
}

// La ruée vers l'or ou les dix dernières secondes tombent dans moins de 3 s : la couronne volée se tait,
// sinon la règle des 3 s ferait sauter l'annonce de phase, l'événement du dernier tiers (T8).
function phaseSoon(s, a) {
  const toGold = s.phase === 'play' && a.opt.gold ? GOLD_FROM * (a.t + a.timeLeft) - a.t : ANNOUNCE_GAP
  const toLast = s.phase !== 'last' ? a.timeLeft - LAST_SECONDS : ANNOUNCE_GAP
  return Math.min(toGold, toLast) < ANNOUNCE_GAP
}

function colorTaken(a, hex) {
  return a.players.some(function (p) {
    return p.color === hex
  })
}

function distSq(x1, y1, x2, y2) {
  const dx = x2 - x1
  const dy = y2 - y1
  return dx * dx + dy * dy
}

function streetY(a, i) {
  return a.top + areaH(a) * STREET_ROWS[i]
}

function spriteFor(s, a, k) {
  const kind = KINDS[k]
  const d = DISTRICTS[s.district]
  if (kind.slot === 'small') return d.small
  if (kind.slot === 'big') return d.big
  if (kind.slot === 'mark') return d.mark
  return a.pick(kind.sprites)
}

function moveSpeedFor(s, k) {
  const kind = KINDS[k]
  return kind.slot === 'big' ? DISTRICTS[s.district].bigMove : kind.move
}

function makeItem(s, a, k, x, y, gold) {
  const speed = moveSpeedFor(s, k)
  return {
    x: x,
    y: y,
    k: k,
    spr: spriteFor(s, a, k),
    vx: speed > 0 ? (a.rand() < 0.5 ? -speed : speed) : 0,
    gold: gold,
    pop: POP_SECONDS,
    warn: gold ? GOLD_WARN : 0,
    fall: 0,
    by: -1,
  }
}

function pickKind(a) {
  let total = 0
  KINDS.forEach(function (kind) {
    total += kind.w
  })
  let roll = a.rand() * total
  for (let k = 0; k < KINDS.length; k++) {
    roll -= KINDS[k].w
    if (roll < 0) return k
  }
  return KIND_CRUMB
}

// Rien n'apparaît dans une bouche ni collé à un autre gros objet : la ville reste lisible (E9, F11).
function freeSpot(s, a, x, y, k) {
  const nearHole = s.holes.some(function (h) {
    const reach = h.r + SPAWN_HOLE_MARGIN
    return distSq(x, y, h.x, h.y) < reach * reach
  })
  if (nearHole) return false
  if (k < BIG_FROM_KIND) return true
  return s.items.every(function (it) {
    return it.k < BIG_FROM_KIND || distSq(x, y, it.x, it.y) >= BIG_SPACING * BIG_SPACING
  })
}

function randomSpot(a, r) {
  const m = EDGE_MARGIN + r
  return { x: m + a.rand() * (a.W - 2 * m), y: a.top + m + a.rand() * (areaH(a) - 2 * m) }
}

function spawnRandom(s, a) {
  if (s.items.length >= ITEMS_MAX) return
  const k = pickKind(a)
  for (let tries = 0; tries < SPAWN_TRIES; tries++) {
    const spot = randomSpot(a, KINDS[k].r)
    // Ce qui roule naît sur une rue, pour rouler avec le trafic.
    if (moveSpeedFor(s, k) > 0) spot.y = streetY(a, a.randInt(0, STREET_ROWS.length - 1)) + (a.rand() * 2 - 1) * STREET_JITTER
    if (freeSpot(s, a, spot.x, spot.y, k)) {
      s.items.push(makeItem(s, a, k, spot.x, spot.y, false))
      return
    }
  }
}

function itemTarget(a) {
  return Math.min(ITEMS_MAX, ITEMS_BASE + ITEMS_PER_DENSITY * a.opt.density)
}

function makeHole(a, p, offset) {
  const angle = offset + (p.id * Math.PI * 2) / a.players.length
  return {
    x: a.W / 2 + Math.cos(angle) * a.W * START_RING_X,
    y: midY(a) + Math.sin(angle) * areaH(a) * START_RING_Y,
    r: radiusFor(a, 1),
    lvl: 1,
    xp: 0,
    ax: -Math.cos(angle),
    ay: -Math.sin(angle),
    inv: 0,
    suck: 0,
    suckBy: -1,
    down: 0,
    chew: 0,
    combo: 0,
    comboT: 0,
    lastEater: -1,
    st: { items: 0, tiny: 0, gold: 0, eats: 0, biggest: 0, dist: 0, eaten: 0, revenge: 0 },
  }
}

// Des miettes serrées autour de chaque départ : la première bouchée tombe avant 1 s (D4, E4).
function seedCrumbs(s, a, h) {
  for (let k = 0; k < START_CRUMBS; k++) {
    const angle = (k * Math.PI * 2) / START_CRUMBS + a.rand() * START_CRUMB_JITTER
    const d = START_CRUMB_NEAR + a.rand() * (START_CRUMB_FAR - START_CRUMB_NEAR)
    const x = a.clamp(h.x + Math.cos(angle) * d, EDGE_MARGIN + 2, a.W - EDGE_MARGIN - 2)
    const y = a.clamp(h.y + Math.sin(angle) * d, a.top + EDGE_MARGIN + 2, a.H - EDGE_MARGIN - 2)
    s.items.push(makeItem(s, a, KIND_CRUMB, x, y, false))
  }
}

function initState(a) {
  // Un seul tirage fait tourner tout le cercle de départ : personne n'est avantagé (B3).
  const offset = a.rand() * Math.PI * 2
  const s = {
    holes: a.players.map(function (p) {
      return makeHole(a, p, offset)
    }),
    items: [],
    district: a.randInt(0, DISTRICTS.length - 1),
    phase: 'play',
    announceT: -ANNOUNCE_GAP,
    crown: -1,
    crownT: -CROWN_ANNOUNCE_GAP,
    told: false,
    introDone: false,
    lastTick: -1,
    sfxFrames: [],
    spawnT: 0,
  }
  s.holes.forEach(function (h) {
    seedCrumbs(s, a, h)
  })
  for (let i = 0; i < ITEMS_MAX && s.items.length < itemTarget(a); i++) spawnRandom(s, a)
  // La ville est déjà là au coup d'envoi : seuls les objets qui arrivent ensuite surgissent.
  s.items.forEach(function (it) {
    it.pop = 0
  })
  return s
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'STICK = SE DÉPLACER')
  })
}

// Danger en orange, en rouge si un joueur porte l'orange (F7 avant tout, B5 ensuite). Quand les deux sont pris,
// l'anneau d'aspiration, qui suit un gouffre, garde l'orange (B5 le permet) ; le bord fixe passe au blanc.
function alertColor(a, moving) {
  if (!colorTaken(a, ORANGE_PLAYER_HEX)) return 'orange'
  if (!colorTaken(a, RED_PLAYER_HEX)) return 'red'
  return moving ? 'orange' : 'white'
}

// Le meilleur de quelques tirages : le plus loin possible des gros gouffres, pour que les petits y courent (E6, E9).
function farSpot(s, a, r) {
  let best = randomSpot(a, r)
  let bestNear = -1
  for (let i = 0; i < GOLD_TRIES; i++) {
    const spot = randomSpot(a, r)
    let near = Infinity
    s.holes.forEach(function (h) {
      if (h.lvl >= GOLD_FAR_LEVEL) near = Math.min(near, distSq(spot.x, spot.y, h.x, h.y))
    })
    if (near > bestNear) {
      best = spot
      bestNear = near
    }
  }
  return best
}

function startGold(s, a) {
  announce(s, a, "RUEE VERS L'OR", 'yellow')
  playSfx(s, a, 'power')
  a.intensity(0.8)
  for (let i = 0; i < GOLD_COUNT && s.items.length < ITEMS_MAX; i++) {
    const k = a.randInt(KIND_CRUMB, BIG_FROM_KIND)
    const spot = farSpot(s, a, KINDS[k].r)
    s.items.push(makeItem(s, a, k, spot.x, spot.y, true))
  }
  if (s.items.length < ITEMS_MAX) {
    const spot = farSpot(s, a, LANDMARK_RADIUS)
    s.items.push(makeItem(s, a, KIND_LANDMARK, spot.x, spot.y, true))
  }
}

function updatePhase(s, a) {
  if (!s.introDone && a.t >= ANNOUNCE_DISTRICT_AT) {
    s.introDone = true
    announce(s, a, DISTRICTS[s.district].name, 'white')
    a.intensity(0.5)
  }
  if (s.phase === 'play' && a.opt.gold && roundProgress(a) >= GOLD_FROM) {
    s.phase = 'gold'
    startGold(s, a)
  }
  if (s.phase !== 'last' && isLast(a)) {
    s.phase = 'last'
    announce(s, a, 'DIX SECONDES', alertColor(a))
    a.intensity(1)
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function updateSpawns(s, a) {
  s.spawnT += a.dt
  if (s.spawnT < SPAWN_EVERY) return
  s.spawnT = 0
  if (s.items.length < itemTarget(a)) spawnRandom(s, a)
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

function isActive(s, a, i) {
  return s.holes[i].down <= 0 && a.connected(i)
}

// Filet de sécurité (E12) : le centre reste à un rayon du bord, la bouche atteint pourtant ce qui le longe.
function confine(a, h) {
  h.x = a.clamp(h.x, EDGE_MARGIN + h.r, a.W - EDGE_MARGIN - h.r)
  h.y = a.clamp(h.y, a.top + EDGE_MARGIN + h.r, a.H - EDGE_MARGIN - h.r)
}

function tickHole(a, h) {
  h.inv = Math.max(0, h.inv - a.dt)
  h.chew = Math.max(0, h.chew - a.dt)
  h.comboT = Math.max(0, h.comboT - a.dt)
  if (h.comboT === 0) h.combo = 0
  const target = radiusFor(a, h.lvl)
  const step = GROW_SPEED * a.dt
  h.r = h.r < target ? Math.min(target, h.r + step) : Math.max(target, h.r - step)
}

function moveHole(a, h, p) {
  const stick = readStick(a, p)
  if (stick.norm > 0) {
    h.ax = stick.x / stick.norm
    h.ay = stick.y / stick.norm
  }
  const v = holeSpeed(h.lvl)
  const ox = h.x
  const oy = h.y
  h.x += stick.x * v * a.dt
  h.y += stick.y * v * a.dt
  confine(a, h)
  h.st.dist += Math.abs(h.x - ox) + Math.abs(h.y - oy)
}

function levelUp(s, a, h, p) {
  for (let k = 0; k < LEVEL_MAX && h.lvl < LEVEL_MAX && h.xp >= xpNeed(a, h.lvl); k++) {
    h.lvl += 1
    playSfx(s, a, 'power')
    a.burst(h.x, h.y, p.color, BURST_LEVEL)
    a.rumble(p, RUMBLE_LEVEL_MS)
    a.popup(h.x, h.y - h.r - POPUP_RISE, 'PALIER ' + h.lvl, p.color)
  }
}

function bite(s, a, it, p) {
  const h = s.holes[p.id]
  const kind = kindOf(it)
  const pts = itemPoints(a, it)
  it.by = p.id
  it.fall = BITE_SECONDS
  a.addScore(p, pts)
  h.xp += kind.pts
  // Les bouchées enchaînées font monter la note d'un demi-ton ; une pause la ramène en bas (T7, H6).
  h.combo = h.comboT > 0 ? h.combo + 1 : 0
  h.comboT = COMBO_WINDOW
  h.chew = CHEW_SECONDS
  h.st.items += 1
  if (it.k === KIND_CRUMB) h.st.tiny += 1
  if (it.gold) h.st.gold += 1
  h.st.biggest = Math.max(h.st.biggest, kind.need)
  a.popup(it.x, it.y - POPUP_RISE, '+' + pts, p.color)
  if (it.k === KIND_LANDMARK) {
    playSfx(s, a, 'power')
    a.shake(SHAKE_LANDMARK, SHAKE_LANDMARK_SECONDS)
    a.burst(it.x, it.y, 'yellow', BURST_GOLD * 2)
  } else {
    playSfx(s, a, 'coin', Math.min(h.combo, COMBO_MAX_STEP))
    if (it.gold) a.burst(it.x, it.y, 'yellow', BURST_GOLD)
    // Une gerbe d'éclats à la teinte de l'objet sur toute prise plus grosse qu'une miette (F12, T7).
    else if (it.k !== KIND_CRUMB) a.burst(it.x, it.y, kind.tint, BURST_BITE)
  }
  if (kind.need >= BIG_FROM_KIND) a.rumble(p, RUMBLE_BITE_MS)
  levelUp(s, a, h, p)
}

// Chaque objet va au gouffre le plus proche qui peut l'avaler : l'issue ne dépend pas de l'ordre des joueurs.
function eatItems(s, a) {
  s.items.forEach(function (it) {
    if (it.by >= 0 || it.warn > 0) return
    const kind = kindOf(it)
    let best = -1
    let bestD = Infinity
    s.holes.forEach(function (h, i) {
      if (h.lvl < kind.need || !isActive(s, a, i)) return
      const reach = h.r - kind.r * MOUTH_REACH
      const d = distSq(it.x, it.y, h.x, h.y)
      if (reach > 0 && d < reach * reach && d < bestD) {
        best = i
        bestD = d
      }
    })
    if (best >= 0) bite(s, a, it, a.players[best])
  })
}

function moveItems(s, a) {
  s.items.forEach(function (it) {
    it.pop = Math.max(0, it.pop - a.dt)
    it.warn = Math.max(0, it.warn - a.dt)
    if (it.by >= 0) {
      // L'objet glisse vers le centre de la bouche qui l'a pris, même si elle bouge.
      const h = s.holes[it.by]
      const k = Math.min(1, a.dt / Math.max(a.dt, it.fall))
      it.x += (h.x - it.x) * k
      it.y += (h.y - it.y) * k
      it.fall = Math.max(0, it.fall - a.dt)
    } else if (it.vx !== 0) {
      it.x += it.vx * a.dt
      if (it.x > a.W + WRAP_MARGIN) it.x = -WRAP_MARGIN
      else if (it.x < -WRAP_MARGIN) it.x = a.W + WRAP_MARGIN
    }
  })
  s.items = s.items.filter(function (it) {
    return it.by < 0 || it.fall > 0
  })
}

// Deux gouffres du même palier ne s'avalent pas (E13) ; un gouffre qui revient est protégé (E8).
function canSwallow(s, a, i, j) {
  return a.opt.bites && i !== j && isActive(s, a, i) && isActive(s, a, j) && s.holes[i].lvl > s.holes[j].lvl && s.holes[j].inv <= 0
}

// Retour au bord, du côté le plus loin des gouffres qui pourraient l'avaler aussitôt.
function edgeSpot(s, a, j) {
  const h = s.holes[j]
  const m = EDGE_MARGIN + h.r
  let best = null
  let bestNear = -1
  for (let k = 0; k < SPAWN_TRIES; k++) {
    const side = a.randInt(0, 3)
    const along = a.rand()
    const x = side === 0 ? m : side === 1 ? a.W - m : m + along * (a.W - 2 * m)
    const y = side >= 2 ? (side === 2 ? a.top + m : a.H - m) : a.top + m + along * (areaH(a) - 2 * m)
    let near = Infinity
    s.holes.forEach(function (o, i) {
      if (i !== j && o.lvl > h.lvl) near = Math.min(near, distSq(x, y, o.x, o.y))
    })
    if (near > bestNear) {
      best = { x: x, y: y }
      bestNear = near
    }
  }
  return best
}

function swallow(s, a, i, j) {
  const hi = s.holes[i]
  const hj = s.holes[j]
  const pi = a.players[i]
  const pj = a.players[j]
  const crowned = s.crown === j
  const base = PLAYER_POINTS_BASE + PLAYER_POINTS_PER_LEVEL * hj.lvl
  const pts = base * (isLast(a) ? LAST_FACTOR : 1) + (crowned ? CROWN_BONUS : 0)
  a.addScore(pi, pts)
  hi.xp += base
  hi.st.eats += 1
  hj.st.eaten += 1
  if (hi.lastEater === j) {
    hi.st.revenge += 1
    hi.lastEater = -1
  }
  hj.lastEater = i
  playSfx(s, a, 'boom')
  a.shake(SHAKE_EAT, SHAKE_EAT_SECONDS)
  a.burst(hj.x, hj.y, pj.color, BURST_EAT)
  a.popup(hi.x, hi.y - hi.r - POPUP_RISE, '+' + pts, pi.color)
  a.rumble(pi, RUMBLE_EAT_MS)
  a.rumble(pj, RUMBLE_EATEN_MS)
  a.tell(pj, 'AVALÉ ! TU REVIENS')
  if (crowned && a.t - s.crownT >= CROWN_ANNOUNCE_GAP && !phaseSoon(s, a) && announce(s, a, 'COURONNE VOLEE', 'yellow')) {
    s.crownT = a.t
  }
  // Le mangé garde ses points et ne perd que deux paliers : il revient dans la course (E6, B11).
  hj.lvl = Math.max(1, hj.lvl - LEVELS_LOST)
  hj.xp = xpNeed(a, hj.lvl - 1)
  hj.r = radiusFor(a, hj.lvl)
  hj.down = DOWN_SECONDS
  hj.suck = 0
  hj.suckBy = -1
  hj.combo = 0
  hj.comboT = 0
  const spot = edgeSpot(s, a, j)
  hj.x = spot.x
  hj.y = spot.y
  levelUp(s, a, hi, pi)
}

function arrive(s, a, h, p) {
  h.inv = INVULN_SECONDS
  a.burst(h.x, h.y, p.color, BURST_RESPAWN)
}

// Aspiration de 0,5 s par le plus proche des gouffres plus gros : on la voit, on peut s'en arracher (C11, E11).
function updateSuck(s, a) {
  s.holes.forEach(function (hj, j) {
    let pred = -1
    let bestD = Infinity
    s.holes.forEach(function (hi, i) {
      if (!canSwallow(s, a, i, j)) return
      const reach = hi.r - hj.r * SUCK_REACH
      const d = distSq(hi.x, hi.y, hj.x, hj.y)
      if (reach > 0 && d < reach * reach && d < bestD) {
        pred = i
        bestD = d
      }
    })
    if (pred < 0) {
      hj.suck = Math.max(0, hj.suck - SUCK_DECAY * a.dt)
      if (hj.suck === 0) hj.suckBy = -1
      return
    }
    if (hj.suckBy !== pred) {
      hj.suckBy = pred
      hj.suck = 0
      a.rumble(j, RUMBLE_SUCK_MS)
    }
    hj.suck += a.dt
    if (hj.suck >= SUCK_SECONDS) swallow(s, a, pred, j)
  })
}

// Deux gouffres qui ne peuvent pas s'avaler se repoussent chacun de moitié ; pile superposés, à l'horizontale (E13, I5).
function separateHoles(s, a) {
  const n = s.holes.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!isActive(s, a, i) || !isActive(s, a, j) || canSwallow(s, a, i, j) || canSwallow(s, a, j, i)) continue
      const hi = s.holes[i]
      const hj = s.holes[j]
      const reach = hi.r + hj.r
      const d = a.dist(hi.x, hi.y, hj.x, hj.y)
      if (d >= reach) continue
      const nx = d > 0.001 ? (hj.x - hi.x) / d : 1
      const ny = d > 0.001 ? (hj.y - hi.y) / d : 0
      const half = (reach - d) / 2
      hi.x -= nx * half
      hi.y -= ny * half
      hj.x += nx * half
      hj.y += ny * half
      confine(a, hi)
      confine(a, hj)
    }
  }
}

// La couronne va au meneur : l'avaler rapporte un bonus, le petit a une raison de viser le géant (T5).
function updateCrown(s, a) {
  let lead = CROWN_MIN_SCORE - 1
  a.players.forEach(function (p) {
    lead = Math.max(lead, a.score(p))
  })
  if (lead < CROWN_MIN_SCORE) {
    s.crown = -1
    return
  }
  if (s.crown >= 0 && a.score(s.crown) === lead) return
  s.crown = a.players.findIndex(function (p) {
    return a.score(p) === lead
  })
}

// Titres de fin, un par joueur sans doublon (E15, T9) : chacun décrit ce que le joueur a fait.
const TITLES = [
  { text: 'GRAND GLOUTON', stat: 'items' },
  { text: 'CROQUE-GOUFFRES', stat: 'eats' },
  { text: 'INTOUCHABLE', stat: 'untouched' },
  { text: "ROI DE L'OR", stat: 'gold' },
  { text: 'GOURMET', stat: 'biggest' },
  { text: 'REVANCHARD', stat: 'revenge' },
  { text: 'RAMASSE-MIETTES', stat: 'tiny' },
  { text: 'FUSEE', stat: 'dist' },
]
const TITLE_FALLBACK = 'TOUJOURS FAIM'

function titleMetric(s, a, i, stat) {
  const st = s.holes[i].st
  if (stat === 'untouched') return st.eaten === 0 && st.items > 0 ? 1 + a.score(i) : 0
  return st[stat]
}

function updateAwards(s, a) {
  if (a.frame % AWARD_EVERY_FRAMES !== 0 && a.timeLeft > a.dt * 2) return
  const titles = a.players.map(function () {
    return ''
  })
  TITLES.forEach(function (title) {
    let best = -1
    let bestV = 0
    a.players.forEach(function (p) {
      if (titles[p.id] !== '') return
      const v = titleMetric(s, a, p.id, title.stat)
      if (v > bestV) {
        best = p.id
        bestV = v
      }
    })
    if (best >= 0) titles[best] = title.text
  })
  a.players.forEach(function (p) {
    a.award(p, titles[p.id] === '' ? TITLE_FALLBACK : titles[p.id])
  })
}

function updateRound(s, a) {
  tellControls(s, a)
  updatePhase(s, a)
  a.players.forEach(function (p) {
    const h = s.holes[p.id]
    tickHole(a, h)
    if (h.down > 0) {
      h.down = Math.max(0, h.down - a.dt)
      if (h.down === 0) arrive(s, a, h, p)
    } else if (a.connected(p)) {
      moveHole(a, h, p)
    }
  })
  moveItems(s, a)
  eatItems(s, a)
  updateSuck(s, a)
  separateHoles(s, a)
  updateSpawns(s, a)
  updateCrown(s, a)
  updateAwards(s, a)
}

// Gris au repos ; couleur d'alerte qui clignote à 2 Hz sur les dix dernières secondes (B5, D7, alertColor).
function edgeColor(a) {
  if (!isLast(a) || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return 'gray'
  return alertColor(a)
}

function drawStreets(g, a) {
  g.alpha(STREET_ALPHA)
  STREET_ROWS.forEach(function (row, i) {
    g.rect(0, Math.round(streetY(a, i)) - 5, a.W, 10, 'gray')
  })
  STREET_COLS.forEach(function (col) {
    g.rect(Math.round(a.W * col) - 5, a.top, 10, areaH(a), 'gray')
  })
  g.alpha(1)
  STREET_ROWS.forEach(function (row, i) {
    const y = Math.round(streetY(a, i))
    for (let x = 4; x < a.W; x += 16) g.rect(x, y, 6, 1, 'white')
  })
}

// Un décor par quartier, en gris et en bleu seulement : aucune couleur de joueur (B5, F6).
function drawDistrict(s, g, a) {
  const cx = Math.round(a.W / 2)
  const cy = Math.round(midY(a))
  g.alpha(STREET_ALPHA)
  if (s.district === DISTRICT_PORT) {
    g.rect(0, a.H - 12, a.W, 12, 'blue')
    for (let x = 8; x < a.W; x += 32) g.rect(x, a.H - 14, 3, 3, 'white')
  } else if (s.district === DISTRICT_MARKET) {
    for (let x = 16; x < a.W; x += 32) {
      for (let y = a.top + 12; y < a.H; y += 32) g.rect(x, y, 4, 4, 'gray')
    }
  } else if (s.district === DISTRICT_PARK) {
    g.ring(cx, cy, 34, 'gray')
    g.ring(cx, cy, 56, 'gray')
    g.circle(a.W - 30, a.H - 22, 14, 'blue')
  } else {
    const y = a.top + 6
    g.line(0, y, a.W, y, 'gray')
    g.line(0, y + 4, a.W, y + 4, 'gray')
    for (let x = 2; x < a.W; x += 8) g.rect(x, y - 1, 2, 6, 'gray')
  }
  g.alpha(1)
}

function drawGround(s, g, a) {
  g.clear('bg')
  g.rect(0, a.top, a.W, areaH(a), 'panel')
  drawDistrict(s, g, a)
  drawStreets(g, a)
  // Le nom choisi par l'organisateur s'affiche tel quel, comme une plaque de rue (J4).
  const city = String(a.opt.city)
  if (city.length > 0) {
    g.alpha(CITY_ALPHA)
    g.text(city, 4, a.H - 10, 'gray')
    g.alpha(1)
  }
  g.frame(1, a.top + 1, a.W - 2, areaH(a) - 2, edgeColor(a))
}

function drawSparkle(g, a, x, y) {
  const on = a.frame % 12 < 6
  g.line(x - 3, y, x + 3, y, on ? 'yellow' : 'white')
  g.line(x, y - 3, x, y + 3, on ? 'white' : 'yellow')
}

function drawItem(s, g, a, it) {
  const kind = kindOf(it)
  const x = Math.round(it.x)
  const y = Math.round(it.y)
  const tint = it.gold ? 'yellow' : kind.tint
  if (it.by >= 0) {
    // Bouchée : l'objet rétrécit en glissant vers le centre de la bouche (levier n° 1 de la note).
    const k = it.fall / BITE_SECONDS
    g.alpha(k)
    g.circle(x, y, Math.max(1, Math.round(kind.r * k)), tint)
    g.alpha(1)
    return
  }
  if (it.warn > 0) {
    drawSparkle(g, a, x, y)
    return
  }
  const rows = SPRITES[it.spr]
  const scale = it.k === KIND_LANDMARK ? LANDMARK_SCALE : 1
  if (it.pop > 0) g.alpha(1 - it.pop / POP_SECONDS)
  g.sprite(rows, Math.round(x - (rows[0].length * scale) / 2), Math.round(y - (rows.length * scale) / 2), { color: tint, flipX: it.vx < 0, scale: scale })
  g.alpha(1)
  if (it.gold && a.frame % 20 < 10) g.rect(x + kind.r, y - kind.r, 1, 1, 'white')
}

// Gros d'abord, petits par-dessus : on voit le petit trembler au bord de la bouche qui l'aspire.
function drawOrder(s, a) {
  return a.players.slice().sort(function (p, q) {
    return s.holes[q.id].r - s.holes[p.id].r || p.id - q.id
  })
}

// Un retour se voit venir : un anneau à la couleur du joueur grandit là où il va ressortir (F11).
function drawArrival(g, a, h, p) {
  const k = 1 - h.down / DOWN_SECONDS
  g.alpha(0.4 + 0.6 * k)
  g.ring(Math.round(h.x), Math.round(h.y), Math.max(1, Math.round(h.r * k)), p.color)
  g.alpha(1)
}

function drawEyes(g, h, x, y) {
  const eyeR = h.r >= RADII_BIG[2] ? 2 : 1
  const ey = Math.round(y - h.r - 1)
  const dx = Math.round(h.r * EYE_GAP)
  const px = Math.round(h.ax)
  const py = Math.round(h.ay)
  ;[-dx, dx].forEach(function (off) {
    g.circle(x + off, ey, eyeR, 'white')
    g.rect(x + off + px, ey + py, 1, 1, 'black')
  })
}

// Une bouche d'égout vivante : rebord à la couleur du joueur, grille au fond, deux yeux sur le rebord.
function drawHole(s, g, a, p) {
  const h = s.holes[p.id]
  if (h.down > 0) {
    drawArrival(g, a, h, p)
    return
  }
  const shiver = h.suck > 0 ? (a.frame % SHIVER_FRAMES < SHIVER_FRAMES / 2 ? -1 : 1) : 0
  const x = Math.round(h.x) + shiver
  const y = Math.round(h.y)
  const r = Math.max(2, Math.round(h.r))
  if (h.suck > 0) g.ring(x, y, r + 4, alertColor(a, true))
  if (h.inv > 0) g.ring(x, y, r + 3, p.color)
  if (h.inv > 0 && Math.floor(h.inv / BLINK_SECONDS) % 2 === 0) return
  g.alpha(a.connected(p) ? 1 : 0.35)
  g.glow(true)
  g.circle(x, y, r + (h.chew > 0 ? 2 : 1), p.color)
  g.glow(false)
  g.circle(x, y, r, 'black')
  g.alpha(0.35)
  const bar = Math.round(r * 0.6)
  g.line(x - bar, y, x + bar, y, 'gray')
  g.line(x, y - bar, x, y + bar, 'gray')
  g.alpha(a.connected(p) ? 1 : 0.35)
  drawEyes(g, h, x, y)
  g.alpha(1)
  if (s.crown === p.id) g.sprite(SPRITES.CROWN, x - 3, Math.round(y - r - 9))
}

function tagWidth(p) {
  return p.name.slice(0, TAG_CHARS).trim().length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Place k du pseudo : sous le gouffre, au-dessus (au-delà des yeux et de la couronne), puis une ligne plus loin.
function tagY(h, k) {
  const lines = Math.floor(k / 2) * TAG_LINE
  return k % 2 === 0 ? h.y + h.r + TAG_DROP + lines : h.y - h.r - TAG_RISE - TAG_LINE - lines
}

// NOTE 2026-11 : repris de sumo-neon : le nom suit son gouffre toute la manche, retour compris (B6),
// et prend la première place libre autour du sien quand les gouffres se groupent.
function tagSlots(s, a) {
  const placed = []
  a.players.forEach(function (p) {
    const h = s.holes[p.id]
    let y = tagY(h, 0)
    for (let k = 0; k < TAG_TRIES; k++) {
      if (tagFree(placed, p, h.x, tagY(h, k))) {
        y = tagY(h, k)
        break
      }
    }
    const half = tagWidth(p) / 2 + 2
    placed.push({ p: p, x: a.clamp(h.x, half, a.W - half), y: a.clamp(y, a.top + 5, a.H - 5) })
  })
  return placed
}

function drawRound(s, g, a) {
  drawGround(s, g, a)
  s.items.forEach(function (it) {
    drawItem(s, g, a, it)
  })
  drawOrder(s, a).forEach(function (p) {
    drawHole(s, g, a, p)
  })
  tagSlots(s, a).forEach(function (t) {
    g.tag(t.p, Math.round(t.x), Math.round(t.y))
  })
}

// Pseudo-hasard pur (tranche de temps, identifiant, essai) : un robot ne modifie pas s et ne décale pas
// le hasard du jeu ; la tranche de 0,5 s lui fait garder une idée au lieu de zigzaguer.
function botHash(a, p, k) {
  const noise = Math.sin(Math.floor(a.frame / BOT_THINK_FRAMES) * HASH_MUL_FRAME + p.id * HASH_MUL_ID + k * HASH_MUL_K) * HASH_SCALE
  return noise - Math.floor(noise)
}

function headTo(h, tx, ty, away) {
  const dx = away ? h.x - tx : tx - h.x
  const dy = away ? h.y - ty : ty - h.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < 0.001) return { x: 0, y: 0 }
  return { x: dx / d, y: dy / d }
}

function botFood(s, a, p, h) {
  let best = null
  let bestV = 0
  for (let k = 0; k < BOT_SAMPLES && s.items.length > 0; k++) {
    const it = s.items[Math.floor(botHash(a, p, k) * s.items.length)]
    const kind = kindOf(it)
    if (it.by >= 0 || kind.need > h.lvl) continue
    const v = (kind.pts * (it.gold ? GOLD_FACTOR : 1)) / (a.dist(h.x, h.y, it.x, it.y) + BOT_NEAR_BONUS)
    if (v > bestV) {
      best = it
      bestV = v
    }
  }
  return best
}

// Le robot fuit un plus gros tout proche, chasse un plus petit à portée une fois sur deux environ
// (jamais celui qui revient, encore protégé), sinon va vers le meilleur morceau qu'il voit.
function botInput(s, p, a) {
  const h = s.holes[p.id]
  if (h.down > 0) return { x: 0, y: 0 }
  let flee = null
  let fleeD = Infinity
  let prey = null
  let preyD = Infinity
  s.holes.forEach(function (o, i) {
    if (i === p.id || o.down > 0 || !a.connected(i) || !a.opt.bites) return
    const d = a.dist(h.x, h.y, o.x, o.y)
    if (o.lvl > h.lvl && h.inv <= 0 && d < o.r + BOT_FLEE_RANGE && d < fleeD) {
      flee = o
      fleeD = d
    }
    if (o.lvl < h.lvl && o.inv <= 0 && d < h.r + BOT_CHASE_RANGE && d < preyD) {
      prey = o
      preyD = d
    }
  })
  if (flee !== null) return headTo(h, flee.x, flee.y, true)
  if (prey !== null && botHash(a, p, BOT_SAMPLES) < BOT_CHASE_CHANCE) return headTo(h, prey.x, prey.y, false)
  const food = botFood(s, a, p, h)
  if (food !== null) return headTo(h, food.x, food.y, false)
  return headTo(h, a.W / 2, midY(a), false)
}

Arcadian.game({
  title: 'Gouffre Glouton',
  tagline: 'Avale la ville et les gouffres plus petits que le tien',
  players: { min: 2, max: 8 },
  controls: 'stick',
  duration: 120,
  genre: ['arene', 'strategie'],
  tags: ['gouffre', 'ville', 'croissance', 'glouton'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'arcade',
  // Fiche montrée entre deux jeux (SPEC §18) ; la légende redit le « STICK = SE DEPLACER » de tellControls (C5).
  howto: {
    aim: 'Avale le plus de choses, rivaux plus petits compris',
    pad: { stick: 'Se déplacer' },
    tips: ['Plus tu grossis, plus tu ralentis : les petits filent', 'Avale le gouffre couronné pour un gros bonus'],
  },
  options: {
    city: { label: 'Nom de la ville', type: 'text', max: 12, default: 'NEONVILLE' },
    density: { label: 'Densité', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très clairsemée', 2: 'Clairsemée', 3: 'Normale', 4: 'Dense', 5: 'Très dense' } },
    gold: { label: "Ruée vers l'or", type: 'toggle', default: true, labels: { true: 'Avec ruée', false: 'Sans ruée' } },
    bites: { label: 'Joueurs avalés', type: 'toggle', default: true, labels: { true: 'On peut être avalé', false: 'Personne n\'est avalé' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
