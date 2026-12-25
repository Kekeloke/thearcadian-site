// Chars en furie : jeu officiel Arcadian en temps réel, sans écran privé.
//
// Rôle : duel de chars vu de dessus. Le joystick roule et oriente le canon, A tire ; détruire un char rapporte
//   des points, le char détruit revient après RESPAWN_SECONDS. Rien n'est secret dans un duel : tout se joue sur
//   le grand écran, y compris l'épave qui dit qui a détruit qui et quand le char revient.
// Contrat : sdk/SPEC.md, règles A à L ; aucun écran privé (§13) : pas de fonction phone.
// Invariants :
//   - le pseudo de chaque joueur suit son char toute la manche, puis son épave pendant l'attente du retour (B6), posé
//     sans recouvrir un autre texte tant qu'une place est libre ;
//   - tout réglage est une constante nommée ; tout ce qui change vit dans l'état `s` ;
//   - draw ne modifie jamais `s` ;
//   - bot ne modifie pas s et ne consomme pas le hasard : son bruit est un hachage pur (image, identifiant).
// Testé par : node sdk/validator/cli.js sdk/games/chars-en-furie.js ; node scripts/make-shots.js chars-en-furie.

// Le dernier tiers de la manche est la furie : points doublés, obus plus rapides, bonus plus fréquents.
const FURY_SHARE = 3
const LAST_SECONDS = 10
const BANNER_SECONDS = 2.5

// Grille de 32 x 16 cases de 10 px, posée sous le bandeau du SDK.
const TILE = 10
const COLS = 32
const ROWS = 16
const FIELD_Y = 16
const ARENA_CX = 160
const ARENA_CY = 96

const EMPTY = 0
const STEEL = 1
const BRICK = 2
const STEEL_CHANCE = 0.5
const BRICK_CHANCE = 0.3
// Départs symétriques deux à deux : les 4 coins d'abord, puis 4 places intérieures.
const SPAWN_TILES = [[2, 2], [29, 13], [29, 2], [2, 13], [10, 5], [21, 10], [21, 5], [10, 10]]

const TANK_HALF = 4
const TANK_SPEED = 42
const SPEED_BASE = 0.6
const SPEED_STEP = 0.2
const DEAD_ZONE = 0.2
// NOTE 2026-11 : 2 s de retour laissaient chaque char hors jeu 46 % de la manche à 8 joueurs (37 % à 4) ;
// à 1,5 s, 35 % et 29 % avec la protection entière de respawn().
const RESPAWN_SECONDS = 1.5
const SAFE_SECONDS = 1.5
const BLINK_STEPS = 8
const DRY_SECONDS = 0.2

const FIRE_DELAY = 0.5
const RAPID_DELAY = 0.2
const FIRE_BUFFER = 0.1
const SHELL_SPEED = 115
const FURY_SHELL_BOOST = 1.35
const SHELL_SECONDS = 4
const SHELL_HIT = 5.5
const SHELLS_PER_TANK = 5
const MAX_BOUNCES = 1
const MUZZLE = 5
const SPREAD = 0.24

const KILL_POINTS = 10
const FURY_FACTOR = 2
const LEADER_BONUS = 5

const BONUS_KINDS = ['rapid', 'triple', 'shield']
const BONUS_NAMES = { rapid: 'TIR RAPIDE', triple: 'TIR TRIPLE', shield: 'BOUCLIER' }
const BONUS_DELAYS = { rares: 12, normaux: 7, pluie: 3.5 }
const BONUS_FIRST = 4
const BONUS_EFFECT = 8
const BONUS_LIFE = 12
const BONUS_WARN = 2
const BONUS_MAX = 4
const BONUS_REACH = 8
const BONUS_CLEARANCE = 24
const FURY_BONUS_FACTOR = 0.5
const PLACE_TRIES = 50

// Garde-fou H2 : 6 sons par seconde au plus, sous le plafond de 8 de la plateforme.
const SFX_WINDOW_STEPS = 60
const SFX_PER_WINDOW = 6
// Un nom de 12 caractères fait 72 px : centré à 38 px du bord au moins, il reste à l'écran (L4).
const TAG_MARGIN = 38
const POPUP_MARGIN = 32
const NAME_MAX = 12
const TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-/'%"

const BOT_TAP_STEPS = 16
const BOT_PROBE = 8
const BOT_MISS = 4
const BOT_NUDGE = 2
const SIGHT_STEP = 5
const SIGHT_MAX = 80
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Boîte de collision plus petite que le dessin : un char de 8 px passe sans accrocher dans un couloir de 10 px (E12).
const WALL_HALF = 3
const PILLAR_COL_STEP = 4
const PILLAR_ROW_STEP = 3
const SPAWN_CLEAR = 1
const BRICK_POINTS = 1
const BARREL = 7
const AIM_STEP = Math.PI / 4
const SEPARATE = 8
const SHELL_TRAIL = 3
const GHOST_ALPHA = 0.35
const ARENA_ALPHA = 0.3
const CROWN_RISE = 9
const TAG_RISE = 10
// Le nom du meneur passe au-dessus de sa couronne (3 pixels de haut), avec 3 pixels d'air.
const TAG_RISE_CROWNED = 15
const TAG_MIN_Y = 20
const ANNOUNCE_Y = 60
const BANNER_W = 212
const BANNER_H = 22
const BANNER_PAD = 4
// Épave : le char détruit reste à l'écran jusqu'à son retour (anneau qui se resserre, chiffre des secondes, « PAR <pseudo> »).
// Rien de cela n'est secret : tout passe par le grand écran, sans écran privé.
const WRECK_ALPHA = 0.4
const WRECK_RING_MAX = 8
const WRECK_RING_MIN = 3
// Air entre le centre de l'épave et le haut de la ligne « PAR ... » ; 8 lettres au plus, comme g.tag.
const WRECK_GAP = 7
const WRECK_NAME_CHARS = 8
// « PAR » et 8 lettres font 71 px : centrée à 40 px du bord au moins, la ligne reste à 4 px de l'écran (F9, G2).
const WRECK_MARGIN = 40
// Plaque sombre sous chaque ligne de l'épave, comme celle de g.tag ; lettre de 6 px avec son espacement, de 7 px de haut (G2).
const PLATE_ALPHA = 0.6
const PLATE_PAD = 1
const GLYPH_W = 6
const GLYPH_H = 7
// g.tag pose la lettre du haut 3 px au-dessus du y qu'on lui donne ; 2 px d'air au moins avec le bord de l'écran (F9).
const TAG_TOP = 3
const EDGE_AIR = 2
// Deux lignes à cet écart (lettre de 7 px, plaque de 1 px de chaque côté) se touchent sans se recouvrir.
const LINE_STEP = GLYPH_H + 2 * PLATE_PAD
// NOTE 2026-11 : deux épaves proches, ou un tueur en vie, sont le cas courant (aux robots du jeu, un texte d'épave était
// recouvert dans 64 à 82 % des images) : chaque texte prend la place qui en recouvre le moins d'autres, parmi des rangées
// (décalage de la lettre du haut par rapport au centre de l'épave) et des décalages horizontaux, du plus proche au plus loin.
const NAME_ROWS = [-TAG_RISE - TAG_TOP, WRECK_GAP]
const PAR_ROWS = [WRECK_GAP, WRECK_GAP + LINE_STEP, WRECK_GAP + 2 * LINE_STEP]
const SHIFT_STEP = 12
const SHIFTS = [0, -SHIFT_STEP, SHIFT_STEP, -2 * SHIFT_STEP, 2 * SHIFT_STEP]
// Air autour d'un texte posé : deux lettres, sinon « PAR MAX » et le pseudo MAX côte à côte se lisent « PAR MAX MAX ».
const LABEL_GAP = 12
// NOTE 2026-11 : le « +N » du coup naissait pile sur le pseudo de l'épave et le recouvrait 0,85 s sur 1,5 s. Il naît au-dessus
// de la plaque ; plaqué sous le bandeau (POPUP_FLOOR, épave du haut), il couvrirait un pseudo posé au-dessus : il passe dessous.
const POPUP_LIFT = TAG_RISE + TAG_TOP + PLATE_PAD + GLYPH_H
const POPUP_FLOOR = 4

// Le canon n'est pas dans le sprite : une ligne le dessine dans l'une des 8 directions de visée.
// NOTE 2026-11 : caisse pleine à la couleur du joueur. Avec un centre blanc, il ne restait que 16 pixels
// de couleur par char et deux verts voisins (#39ff14, #00ff88) se confondaient à 8 joueurs (B4, B10).
const TANK_V = [
  'ss....ss',
  'ss####ss',
  'ss####ss',
  'ss####ss',
  'ss####ss',
  'ss####ss',
  'ss####ss',
  'ss....ss',
]
const TANK_H = [
  'ssssssss',
  'ssssssss',
  '.######.',
  '.######.',
  '.######.',
  '.######.',
  'ssssssss',
  'ssssssss',
]
const ICON_SHIELD = ['ggggggg', 'gwwwwwg', 'gwgggwg', 'gwgggwg', '.gwgwg.', '..gwg..', '...g...']
const ICON_RAPID = ['yyyyyyy', 'y...wwy', 'y..ww.y', 'y.www.y', 'y..ww.y', 'y.ww..y', 'yyyyyyy']
const ICON_TRIPLE = ['yyyyyyy', 'y.....y', 'yw.w.wy', 'yw.w.wy', 'y.....y', 'y..w..y', 'yyyyyyy']
const CROWN = ['y.y.y', 'yyyyy', 'yyyyy']

function optValue(a, key, fallback) {
  const opt = a.opt
  if (!opt || opt[key] === null || typeof opt[key] === 'undefined') return fallback
  return opt[key]
}

// Le texte d'option vient de l'organisateur : accents détachés puis écartés, on ne garde que ce que la police pixel sait afficher.
function cleanText(raw, maxLen) {
  const src = (typeof raw === 'string' ? raw : '').normalize('NFD').toUpperCase()
  let out = ''
  for (let i = 0; i < src.length && out.length < maxLen; i++) {
    if (TEXT_CHARS.indexOf(src[i]) >= 0) out += src[i]
  }
  return out
}

function tileAt(s, col, row) {
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return STEEL
  return s.grid[row][col]
}

function colOf(x) {
  return Math.floor(x / TILE)
}

function rowOf(y) {
  return Math.floor((y - FIELD_Y) / TILE)
}

function solidAt(s, x, y) {
  return tileAt(s, colOf(x), rowOf(y)) !== EMPTY
}

function tileCenterX(col) {
  return col * TILE + TILE / 2
}

function tileCenterY(row) {
  return FIELD_Y + row * TILE + TILE / 2
}

function isBorder(col, row) {
  return col === 0 || row === 0 || col === COLS - 1 || row === ROWS - 1
}

function nearSpawn(col, row) {
  return SPAWN_TILES.some(function (t) {
    return Math.abs(t[0] - col) <= SPAWN_CLEAR && Math.abs(t[1] - row) <= SPAWN_CLEAR
  })
}

// L'acier n'occupe que des piliers isolés : il ne peut jamais enfermer un char (E12) ; les briques, elles, se cassent.
function rollTile(a, col, row) {
  if (nearSpawn(col, row)) return EMPTY
  if (col % PILLAR_COL_STEP === 0 && row % PILLAR_ROW_STEP === 0) return a.rand() < STEEL_CHANCE ? STEEL : EMPTY
  return optValue(a, 'bricks', true) && a.rand() < BRICK_CHANCE ? BRICK : EMPTY
}

// Un seul quart de l'arène est tiré au sort puis reflété : chaque départ offre le même terrain (B3).
function buildGrid(a) {
  const grid = []
  for (let row = 0; row < ROWS; row++) {
    const line = []
    for (let col = 0; col < COLS; col++) line.push(isBorder(col, row) ? STEEL : EMPTY)
    grid.push(line)
  }
  for (let row = 1; row < ROWS / 2; row++) {
    for (let col = 1; col < COLS / 2; col++) {
      const tile = rollTile(a, col, row)
      grid[row][col] = tile
      grid[row][COLS - 1 - col] = tile
      grid[ROWS - 1 - row][col] = tile
      grid[ROWS - 1 - row][COLS - 1 - col] = tile
    }
  }
  return grid
}

// NOTE 2026-11 : canon de départ tourné vers le centre, calé sur les 8 directions. Pointés à l'horizontale, les
// départs intérieurs se visaient sur la même ligne : à 8 joueurs, un char sautait à 0,4 s, avant d'avoir compris
// la manette. Vers le centre, un premier appui casse plutôt une brique (D4).
function makeTank(slot) {
  const tile = SPAWN_TILES[slot % SPAWN_TILES.length]
  const x = tileCenterX(tile[0])
  const y = tileCenterY(tile[1])
  const angle = Math.round(Math.atan2(ARENA_CY - y, ARENA_CX - x) / AIM_STEP) * AIM_STEP
  return {
    x: x,
    y: y,
    aimX: Math.cos(angle),
    aimY: Math.sin(angle),
    cool: 0,
    queued: false,
    deadT: 0,
    // NOTE 2026-11 : au coup d'envoi, A tire dès le premier appui (C8, D4) et ce tir coupe la protection, comme
    // avant. Sans protection du tout, le premier char tombait à 0,5 s à 8 joueurs (0,9 s avec), avant même
    // d'avoir touché la manette. La protection d'un retour, elle, ne se coupe pas (voir fire).
    safeT: SAFE_SECONDS,
    kickoff: true,
    rapidT: 0,
    tripleT: 0,
    shield: false,
    dryT: 0,
    // Auteur de la dernière destruction : l'épave l'affiche à tous, la victime sait sur qui prendre sa revanche.
    killer: -1,
    // Où l'épave pose son pseudo et sa ligne « PAR » (placeWreck) ; rien n'est lu avant la première destruction.
    spots: [0, 0, 0, 0],
  }
}

// Les départs sont tirés au sort : avec 5 joueurs ou plus, personne n'est sûr d'avoir un coin (B3).
function initState(a) {
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  return {
    grid: buildGrid(a),
    tanks: a.players.map(function (p) {
      return makeTank(order.indexOf(p.id))
    }),
    shells: [],
    bonuses: [],
    bonusT: BONUS_FIRST,
    fury: false,
    bannerT: 0,
    lastTick: -1,
    sfxFrames: [],
    told: false,
  }
}

// Les sons de fond n'ont droit qu'à la moitié du budget : le reste revient aux destructions et aux bonus.
// NOTE 2026-11 : au premier venu, les tirs et les briques couvraient 55 % des « boom » à 8 joueurs
// (23 % même à 2) : on n'entendait plus un char exploser.
const MINOR_SFX = ['shoot', 'bounce', 'coin']
const SFX_MINOR_PER_WINDOW = 3

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde moins.
function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_STEPS
  })
  const cap = MINOR_SFX.indexOf(name) >= 0 ? SFX_MINOR_PER_WINDOW : SFX_PER_WINDOW
  if (s.sfxFrames.length >= cap) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A = TIRER')
  })
}

// Dernier tiers : points doublés, obus plus rapides et bonus deux fois plus fréquents (D6).
function updateFury(s, a) {
  if (!s.fury && roundProgress(a) >= 1 - 1 / FURY_SHARE) {
    s.fury = true
    s.bannerT = BANNER_SECONDS
    playSfx(s, a, 'power')
    a.shake(3, 0.3)
  }
  s.bannerT = Math.max(0, s.bannerT - a.dt)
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

// La visée se cale sur 8 directions : un tir en diagonale reste lisible et son rebond prévisible.
function aimFrom(t, stick) {
  if (stick.norm <= 0) return
  const angle = Math.round(Math.atan2(stick.y, stick.x) / AIM_STEP) * AIM_STEP
  t.aimX = Math.cos(angle)
  t.aimY = Math.sin(angle)
}

function tickTimers(t, a) {
  t.cool = Math.max(0, t.cool - a.dt)
  t.safeT = Math.max(0, t.safeT - a.dt)
  t.rapidT = Math.max(0, t.rapidT - a.dt)
  t.tripleT = Math.max(0, t.tripleT - a.dt)
  t.dryT = Math.max(0, t.dryT - a.dt)
}

function speedFactor(a) {
  return SPEED_BASE + SPEED_STEP * optValue(a, 'speed', 3)
}

function boxHitsWall(s, x, y) {
  return solidAt(s, x - WALL_HALF, y - WALL_HALF) || solidAt(s, x + WALL_HALF, y - WALL_HALF) ||
    solidAt(s, x - WALL_HALF, y + WALL_HALF) || solidAt(s, x + WALL_HALF, y + WALL_HALF)
}

// Chaque axe est tenté séparément : un char qui frôle un mur glisse le long au lieu de s'arrêter net.
function slide(s, t, dx, dy) {
  if (!boxHitsWall(s, t.x + dx, t.y)) t.x += dx
  if (!boxHitsWall(s, t.x, t.y + dy)) t.y += dy
}

function moveTank(s, a, t, stick) {
  const speed = TANK_SPEED * speedFactor(a) * a.dt
  slide(s, t, stick.x * speed, stick.y * speed)
}

function isActive(t) {
  return t.deadT <= 0
}

function shellCount(s, id) {
  return s.shells.filter(function (sh) {
    return sh.owner === id
  }).length
}

// L'obus part du centre, jamais logé dans un mur, et le char le cache pendant ses premiers pixels.
function launchShell(s, t, id, angle) {
  const speed = s.fury ? SHELL_SPEED * FURY_SHELL_BOOST : SHELL_SPEED
  s.shells.push({
    x: t.x,
    y: t.y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    owner: id,
    bounces: 0,
    life: SHELL_SECONDS,
  })
}

// Un appui tombé dans les 100 ms qui précèdent la fin du rechargement est gardé et part dès que le canon
// est prêt : la réponse reste sous les 100 ms (C8) et un joueur qui martèle A ne perd plus ses tirs.
function fire(s, a, t, p) {
  if (a.pressed(p, 'a')) {
    t.queued = t.cool <= FIRE_BUFFER
    // Refus visible tout de suite (C8) : le joueur sait que son appui est bien arrivé.
    if (!t.queued) t.dryT = DRY_SECONDS
  }
  if (!t.queued || t.cool > 0) return
  t.queued = false
  // NOTE 2026-11 : tirer coupait la protection ; le char revenu tirait aussitôt et tombait dans la seconde
  // (24 % des destructions à 8 joueurs). Elle dure désormais 1,5 s entières (E8), sans tir : pas d'attaque sans risque.
  // Seule celle du coup d'envoi cède encore au premier tir.
  if ((t.safeT > 0 && !t.kickoff) || shellCount(s, p.id) >= SHELLS_PER_TANK) {
    t.dryT = DRY_SECONDS
    return
  }
  t.safeT = 0
  const base = Math.atan2(t.aimY, t.aimX)
  launchShell(s, t, p.id, base)
  if (t.tripleT > 0) {
    launchShell(s, t, p.id, base - SPREAD)
    launchShell(s, t, p.id, base + SPREAD)
  }
  t.cool = t.rapidT > 0 ? RAPID_DELAY : FIRE_DELAY
  playSfx(s, a, 'shoot')
  a.burst(t.x + t.aimX * MUZZLE, t.y + t.aimY * MUZZLE, p.color, 3)
}

function nearestEnemy(s, a, id, x, y) {
  let best = Infinity
  s.tanks.forEach(function (o, j) {
    if (j === id || !isActive(o) || !a.connected(j)) return
    best = Math.min(best, a.dist(o.x, o.y, x, y))
  })
  return best
}

// Retour au départ le plus éloigné des adversaires : personne ne peut guetter une sortie (E7).
function safestSpawn(s, a, id) {
  let best = SPAWN_TILES[0]
  let bestDist = -1
  SPAWN_TILES.forEach(function (tile) {
    const d = nearestEnemy(s, a, id, tileCenterX(tile[0]), tileCenterY(tile[1]))
    if (d > bestDist) {
      best = tile
      bestDist = d
    }
  })
  return best
}

function respawn(s, a, t, p) {
  const tile = safestSpawn(s, a, p.id)
  t.x = tileCenterX(tile[0])
  t.y = tileCenterY(tile[1])
  t.safeT = SAFE_SECONDS
  t.kickoff = false
  t.cool = 0
  // Un appui gardé juste avant la destruction ne doit pas devenir, à la sortie, un refus que personne n'a demandé.
  t.queued = false
  // La gerbe d'arrivée et le clignotement habillent la réapparition (F11, E8).
  a.burst(t.x, t.y, p.color, 10)
  a.tell(p, 'DE RETOUR !')
}

function stepTank(s, a, t, p) {
  tickTimers(t, a)
  if (!isActive(t)) {
    t.deadT = Math.max(0, t.deadT - a.dt)
    if (t.deadT === 0) respawn(s, a, t, p)
  } else if (a.connected(p)) {
    // NOTE 2026-11 : la visée passe avant le tir. L'ancien jeu tirait dans l'ancienne direction
    // quand le joystick et A arrivaient au même pas, d'où des tirs « mal pris en compte ».
    const stick = readStick(a, p)
    aimFrom(t, stick)
    fire(s, a, t, p)
    moveTank(s, a, t, stick)
  } else {
    t.queued = false
  }
}

function canTouch(s, a, i) {
  return a.connected(i) && isActive(s.tanks[i])
}

function separatePair(s, i, j) {
  const ti = s.tanks[i]
  const tj = s.tanks[j]
  const dx = tj.x - ti.x
  const dy = tj.y - ti.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= SEPARATE) return
  // Deux chars pile superposés se séparent sur l'axe horizontal (E13, I5).
  const nx = d > 0.001 ? dx / d : 1
  const ny = d > 0.001 ? dy / d : 0
  const half = (SEPARATE - d) / 2
  slide(s, ti, -nx * half, -ny * half)
  slide(s, tj, nx * half, ny * half)
}

function separateAll(s, a) {
  const n = a.players.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (canTouch(s, a, i) && canTouch(s, a, j)) separatePair(s, i, j)
    }
  }
}

function popupAt(a, x, y, text, color) {
  a.popup(a.clamp(x, POPUP_MARGIN, a.W - POPUP_MARGIN), Math.max(a.top + POPUP_FLOOR, y), text, color)
}

// Meneur seul en tête et au-dessus de zéro : sa couronne est une prime pour les poursuivants (E6).
function leaderId(a) {
  let best = -1
  let bestScore = 0
  a.players.forEach(function (p) {
    const score = a.score(p)
    if (score > bestScore) {
      best = p.id
      bestScore = score
    } else if (score === bestScore) {
      best = -1
    }
  })
  return best
}

// Le son va avec la cause : « coin » pour une brique, « boom » suffit à une destruction et ne double pas le compte des sons.
function gainPoints(a, id, points, x, y) {
  a.addScore(id, points)
  popupAt(a, x, y, '+' + points, a.players[id].color)
}

function breakBrick(s, a, ownerId, col, row) {
  s.grid[row][col] = EMPTY
  const x = tileCenterX(col)
  const y = tileCenterY(row)
  a.burst(x, y, 'blue', 8)
  gainPoints(a, ownerId, BRICK_POINTS, x, y - 4)
  playSfx(s, a, 'coin')
}

function hitTank(s, a, victimId, killerId) {
  const t = s.tanks[victimId]
  const p = a.players[victimId]
  if (t.shield) {
    t.shield = false
    playSfx(s, a, 'hit')
    a.shake(2, 0.1)
    a.burst(t.x, t.y, 'green', 8)
    a.rumble(p, 100)
    return
  }
  const bounty = victimId === leaderId(a) ? LEADER_BONUS : 0
  t.deadT = RESPAWN_SECONDS
  t.rapidT = 0
  t.tripleT = 0
  playSfx(s, a, 'boom')
  a.shake(4, 0.25)
  a.burst(t.x, t.y, p.color, 20)
  a.burst(t.x, t.y, 'orange', 12)
  a.rumble(p, 300)
  a.tell(p, 'DÉTRUIT !')
  t.killer = killerId
  placeWreck(s, a, victimId, false)
  gainPoints(a, killerId, KILL_POINTS * (s.fury ? FURY_FACTOR : 1) + bounty, t.x, t.y - POPUP_LIFT)
  a.rumble(killerId, 100)
}

function shellHitsTank(s, a, sh) {
  for (let id = 0; id < s.tanks.length; id++) {
    const t = s.tanks[id]
    if (id !== sh.owner && canTouch(s, a, id) && t.safeT <= 0 && a.dist(sh.x, sh.y, t.x, t.y) < SHELL_HIT) {
      hitTank(s, a, id, sh.owner)
      return true
    }
  }
  return false
}

// Retourne true quand l'obus doit disparaître : brique cassée ou second rebond.
function shellMeetsWall(s, a, sh, col, row) {
  if (tileAt(s, col, row) === BRICK) {
    breakBrick(s, a, sh.owner, col, row)
    return true
  }
  sh.bounces++
  if (sh.bounces > MAX_BOUNCES) {
    a.burst(sh.x, sh.y, 'white', 4)
    return true
  }
  playSfx(s, a, 'bounce')
  return false
}

function moveShell(s, a, sh) {
  sh.life -= a.dt
  if (sh.life <= 0) return false
  const nx = sh.x + sh.vx * a.dt
  if (!solidAt(s, nx, sh.y)) sh.x = nx
  else if (shellMeetsWall(s, a, sh, colOf(nx), rowOf(sh.y))) return false
  else sh.vx = -sh.vx
  const ny = sh.y + sh.vy * a.dt
  if (!solidAt(s, sh.x, ny)) sh.y = ny
  else if (shellMeetsWall(s, a, sh, colOf(sh.x), rowOf(ny))) return false
  else sh.vy = -sh.vy
  return !shellHitsTank(s, a, sh)
}

function updateShells(s, a) {
  s.shells = s.shells.filter(function (sh) {
    return moveShell(s, a, sh)
  })
}

function bonusDelay(s, a) {
  const base = BONUS_DELAYS[optValue(a, 'bonus', 'normaux')] || BONUS_DELAYS.normaux
  return s.fury ? base * FURY_BONUS_FACTOR : base
}

function isFreeTile(s, a, col, row) {
  if (tileAt(s, col, row) !== EMPTY) return false
  const x = tileCenterX(col)
  const y = tileCenterY(row)
  const crowded = s.bonuses.some(function (b) {
    return a.dist(b.x, b.y, x, y) < TILE
  })
  return !crowded && nearestEnemy(s, a, -1, x, y) >= BONUS_CLEARANCE
}

// Une case vide au hasard, loin de tous les chars ; après 50 essais, le départ le plus dégagé (E9, I8).
function bonusSpot(s, a) {
  for (let k = 0; k < PLACE_TRIES; k++) {
    const col = a.randInt(1, COLS - 2)
    const row = a.randInt(1, ROWS - 2)
    if (isFreeTile(s, a, col, row)) return [col, row]
  }
  return safestSpawn(s, a, -1)
}

function spawnBonus(s, a) {
  const tile = bonusSpot(s, a)
  const x = tileCenterX(tile[0])
  const y = tileCenterY(tile[1])
  s.bonuses.push({ x: x, y: y, kind: a.pick(BONUS_KINDS), life: BONUS_LIFE })
  a.burst(x, y, 'yellow', 6)
  playSfx(s, a, 'blip')
}

function updateBonusClock(s, a) {
  s.bonusT -= a.dt
  if (s.bonusT > 0) return
  s.bonusT = bonusDelay(s, a)
  if (s.bonuses.length < BONUS_MAX) spawnBonus(s, a)
}

function takerOf(s, a, b) {
  for (let id = 0; id < s.tanks.length; id++) {
    const t = s.tanks[id]
    // Un char déjà protégé laisse passer le bouclier : un second ne lui servirait à rien et serait perdu pour les autres.
    if (b.kind === 'shield' && t.shield) continue
    if (canTouch(s, a, id) && a.dist(t.x, t.y, b.x, b.y) < BONUS_REACH) return id
  }
  return -1
}

function applyBonus(s, a, id, b) {
  const t = s.tanks[id]
  if (b.kind === 'rapid') t.rapidT = BONUS_EFFECT
  else if (b.kind === 'triple') t.tripleT = BONUS_EFFECT
  else t.shield = true
  a.burst(b.x, b.y, 'green', 12)
  popupAt(a, b.x, b.y - 8, BONUS_NAMES[b.kind], 'green')
  playSfx(s, a, 'power')
  a.rumble(id, 80)
}

function collectBonuses(s, a) {
  s.bonuses = s.bonuses.filter(function (b) {
    b.life -= a.dt
    if (b.life <= 0) return false
    const id = takerOf(s, a, b)
    if (id >= 0) applyBonus(s, a, id, b)
    return id < 0
  })
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFury(s, a)
  a.players.forEach(function (p) {
    stepTank(s, a, s.tanks[p.id], p)
  })
  separateAll(s, a)
  updateShells(s, a)
  // Les textes d'une épave restent en place tant que rien ne les recouvre ; un char qui arrive dessus les déplace.
  a.players.forEach(function (p) {
    if (!isActive(s.tanks[p.id])) placeWreck(s, a, p.id, true)
  })
  updateBonusClock(s, a)
  collectBonuses(s, a)
}

// Le nom choisi par l'organisateur est peint au sol, sous les murs : c'est l'arène du lieu (J3, J4).
function drawArenaName(s, g, a) {
  const name = cleanText(optValue(a, 'arena', ''), NAME_MAX)
  if (name.length === 0) return
  g.alpha(ARENA_ALPHA)
  g.text(name, ARENA_CX, ARENA_CY - 7, s.fury ? 'white' : 'blue', { size: 2, align: 'center' })
  g.alpha(1)
}

// Bordure grise ; dans les 10 dernières secondes elle clignote en blanc à 2 Hz (D7, F14).
function borderColor(a) {
  return a.timeLeft <= LAST_SECONDS && Math.floor(a.t * 4) % 2 === 0 ? 'white' : 'gray'
}

function drawBrick(g, x, y) {
  g.rect(x, y, TILE, TILE, 'blue')
  g.line(x, y + 4, x + TILE - 1, y + 4, 'panel')
  g.line(x + 4, y, x + 4, y + 3, 'panel')
  g.line(x + 7, y + 5, x + 7, y + TILE - 1, 'panel')
}

function drawSteel(g, x, y, color) {
  g.rect(x, y, TILE, TILE, color)
  g.frame(x + 2, y + 2, TILE - 4, TILE - 4, 'panel')
}

function drawWalls(s, g, a) {
  const edge = borderColor(a)
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = s.grid[row][col]
      const x = col * TILE
      const y = FIELD_Y + row * TILE
      if (tile === BRICK) drawBrick(g, x, y)
      else if (tile === STEEL) drawSteel(g, x, y, isBorder(col, row) ? edge : 'gray')
    }
  }
}

function bonusIcon(kind) {
  if (kind === 'rapid') return ICON_RAPID
  if (kind === 'triple') return ICON_TRIPLE
  return ICON_SHIELD
}

function drawBonuses(s, g) {
  g.glow(true)
  s.bonuses.forEach(function (b) {
    // Un bonus sur le point de disparaître clignote : personne ne court vers un bonus déjà perdu.
    if (b.life < BONUS_WARN && Math.floor(b.life * 4) % 2 === 0) return
    g.sprite(bonusIcon(b.kind), Math.round(b.x - 3), Math.round(b.y - 3))
  })
  g.glow(false)
}

// Obus orange (danger, F7) suivi d'une traînée à la couleur du tireur : on sait qui a tiré.
function drawShells(s, g, a) {
  s.shells.forEach(function (sh) {
    const speed = Math.max(0.001, Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy))
    const x = Math.round(sh.x)
    const y = Math.round(sh.y)
    const tx = Math.round(sh.x - (sh.vx / speed) * SHELL_TRAIL)
    const ty = Math.round(sh.y - (sh.vy / speed) * SHELL_TRAIL)
    g.line(tx, ty, x, y, a.players[sh.owner].color)
    g.rect(x - 1, y - 1, 3, 3, 'orange')
    g.rect(x, y, 1, 1, 'white')
  })
}

// Clignotement de la protection de réapparition (E8), à 4 Hz sur le seul char concerné.
function tankHidden(t) {
  return t.safeT > 0 && Math.floor(t.safeT * BLINK_STEPS) % 2 === 0
}

function drawTank(s, g, a, p) {
  const t = s.tanks[p.id]
  if (!isActive(t)) {
    drawWreckBody(g, t, p)
    return
  }
  const x = Math.round(t.x)
  const y = Math.round(t.y)
  if (t.shield) g.ring(x, y, TANK_HALF + 3, 'green')
  // Appui refusé : l'anneau blanc répond tout de suite (C8).
  if (t.dryT > 0) g.ring(x, y, TANK_HALF + 2, 'white')
  if (tankHidden(t)) return
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.sprite(hullRows(t), x - TANK_HALF, y - TANK_HALF, { color: p.color })
  g.line(x, y, Math.round(t.x + t.aimX * BARREL), Math.round(t.y + t.aimY * BARREL), 'white')
  g.alpha(1)
}

// Orientation de la caisse selon la dernière visée : le char et son épave se dessinent pareil.
function hullRows(t) {
  return Math.abs(t.aimX) > Math.abs(t.aimY) ? TANK_H : TANK_V
}

// Épave : la caisse à la couleur du joueur (B4), estompée ; l'anneau se resserre jusqu'au retour du char.
function drawWreckBody(g, t, p) {
  const x = Math.round(t.x)
  const y = Math.round(t.y)
  const share = Math.max(0, Math.min(1, t.deadT / RESPAWN_SECONDS))
  g.ring(x, y, WRECK_RING_MIN + Math.round((WRECK_RING_MAX - WRECK_RING_MIN) * share), p.color)
  g.alpha(WRECK_ALPHA)
  g.sprite(hullRows(t), x - TANK_HALF, y - TANK_HALF, { color: p.color })
  g.alpha(1)
}

// Une ligne de texte sur une plaque sombre translucide : lisible sur les briques comme sur le sol. La dernière lettre
// n'a pas d'espacement, d'où le -1 de la largeur ; la plaque suit le centrage de g.text, à l'arrondi près.
function plateText(g, text, cx, y, color) {
  const w = text.length * GLYPH_W - 1
  g.alpha(PLATE_ALPHA)
  g.rect(Math.round(cx - w / 2) - PLATE_PAD, y - PLATE_PAD, w + 2 * PLATE_PAD, GLYPH_H + 2 * PLATE_PAD, 'bg')
  g.alpha(1)
  g.text(text, cx, y, color, { align: 'center' })
}

function drawCrown(s, g, a) {
  const id = leaderId(a)
  if (id < 0 || !isActive(s.tanks[id])) return
  const t = s.tanks[id]
  g.sprite(CROWN, Math.round(t.x - 2), Math.round(Math.max(a.top + 2, t.y - CROWN_RISE)))
}

// Rectangle d'un texte de len lettres centré en cx, lettre du haut en y, plaque comprise (ce que g.tag et plateText tracent).
function labelRect(len, cx, y) {
  const w = len * GLYPH_W - 1
  return { x: Math.round(cx - w / 2) - PLATE_PAD, y: y - PLATE_PAD, w: w + 2 * PLATE_PAD, h: GLYPH_H + 2 * PLATE_PAD }
}

// Surface de r qui empiète sur o ou sur les gap px d'air autour de lui ; presque toujours nulle, d'où le refus d'abord (I1).
function overlapArea(r, o, gap) {
  if (r.x >= o.x + o.w + gap || o.x - gap >= r.x + r.w || r.y >= o.y + o.h || o.y >= r.y + r.h) return 0
  const w = Math.min(r.x + r.w, o.x + o.w + gap) - Math.max(r.x, o.x - gap)
  const h = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
  return w > 0 && h > 0 ? w * h : 0
}

// Surface totale de r qui empiète sur les textes déjà posés.
function takenArea(taken, r, gap) {
  let area = 0
  for (let i = 0; i < taken.length; i++) area += overlapArea(r, taken[i], gap)
  return area
}

// g.tag ne montre que 8 lettres du pseudo.
function tagLength(p) {
  return p.name.slice(0, WRECK_NAME_CHARS).trim().length
}

// Ligne du chiffre des secondes, au centre de l'anneau.
function digitTop(t) {
  return Math.round(t.y) - Math.floor(GLYPH_H / 2)
}

// Une rangée au-dessus de l'épave serait traversée par son « +N » plaqué sous le bandeau ; aucune ne sort de l'écran.
function rowFits(a, y, dy) {
  if (dy < 0 && y - POPUP_LIFT < a.top + POPUP_FLOOR) return false
  return y + dy + GLYPH_H + PLATE_PAD <= a.H - EDGE_AIR
}

// Place d'un texte d'épave, [décalage, rangée] : la première de rows x SHIFTS que rien n'empiète, sinon la moins empiétée
// sur les textes posés (taken). La place actuelle (keep) ne cède qu'à une place libre, et seulement si elle est recouverte :
// deux places à demi recouvertes feraient osciller le texte d'une image à l'autre.
function pickSpot(a, taken, rows, len, cx, y, keep) {
  let best = keep || [0, rows[0]]
  let bestArea = keep ? 0 : Infinity
  if (keep && takenArea(taken, labelRect(len, cx + keep[0], y + keep[1]), 0) === 0) return keep
  for (let i = 0; i < rows.length; i++) {
    if (!rowFits(a, y, rows[i])) continue
    for (let j = 0; j < SHIFTS.length; j++) {
      const r = labelRect(len, cx + SHIFTS[j], y + rows[i])
      if (r.x < EDGE_AIR || r.x + r.w > a.W - EDGE_AIR) continue
      const area = takenArea(taken, r, LABEL_GAP)
      if (area === 0) return [SHIFTS[j], rows[i]]
      if (area < bestArea) {
        bestArea = area
        best = [SHIFTS[j], rows[i]]
      }
    }
  }
  return best
}

// Place du pseudo d'un char en vie : centré au-dessus de lui, plus haut pour le meneur, qui porte la couronne.
function tagAt(a, t, crowned) {
  const rise = crowned ? TAG_RISE_CROWNED : TAG_RISE
  return { cx: Math.round(a.clamp(t.x, TAG_MARGIN, a.W - TAG_MARGIN)), y: Math.round(Math.max(TAG_MIN_Y, t.y - rise)) }
}

// Ligne « PAR <pseudo> » de l'auteur de la destruction.
function parText(a, t) {
  const killer = a.players[t.killer]
  const name = killer ? cleanText(killer.name, WRECK_NAME_CHARS).trim() : ''
  return 'PAR ' + (name.length > 0 ? name : '?')
}

// Textes déjà posés autour de l'épave id : pseudos des chars en vie, chiffre et textes des autres épaves.
function wreckObstacles(s, a, id) {
  const crowned = leaderId(a)
  const taken = []
  a.players.forEach(function (p) {
    const t = s.tanks[p.id]
    if (p.id === id) return
    if (isActive(t)) {
      const at = tagAt(a, t, p.id === crowned)
      taken.push(labelRect(tagLength(p), at.cx, at.y - TAG_TOP))
      return
    }
    taken.push(labelRect(1, Math.round(t.x), digitTop(t)))
    taken.push(labelRect(tagLength(p), t.spots[0], t.spots[1]))
    taken.push(labelRect(parText(a, t).length, t.spots[2], t.spots[3]))
  })
  return taken
}

// Les textes d'une épave se posent à sa destruction et restent en place tant que rien ne les recouvre (keep) : un texte
// qui saute à chaque passage d'un char se lit mal. spots : x et haut du pseudo, x et haut de « PAR », que draw ne fait que lire.
function placeWreck(s, a, id, keep) {
  const t = s.tanks[id]
  const taken = wreckObstacles(s, a, id)
  const cx = Math.round(a.clamp(t.x, WRECK_MARGIN, a.W - WRECK_MARGIN))
  const y = Math.round(t.y)
  const len = tagLength(a.players[id])
  const name = pickSpot(a, taken, NAME_ROWS, len, cx, y, keep && [t.spots[0] - cx, t.spots[1] - y])
  taken.push(labelRect(len, cx + name[0], y + name[1]))
  const par = pickSpot(a, taken, PAR_ROWS, parText(a, t).length, cx, y, keep && [t.spots[2] - cx, t.spots[3] - y])
  t.spots = [cx + name[0], y + name[1], cx + par[0], y + par[1]]
}

// Près de l'épave : le pseudo de la victime, le chiffre des secondes avant son retour et « PAR <pseudo> » à la couleur de
// l'auteur ; les places viennent de l'état (placeWreck). NOTE 2026-11 : ces infos vivaient sur le téléphone de la victime
// alors que rien n'y est secret (SPEC §13 : l'écran privé ne sert qu'à ce qui doit rester caché).
function drawWreckInfo(s, g, a, p) {
  const t = s.tanks[p.id]
  g.tag(p, t.spots[0], t.spots[1] + TAG_TOP)
  g.text(String(Math.ceil(t.deadT)), Math.round(t.x), digitTop(t), 'white', { align: 'center' })
  plateText(g, parText(a, t), t.spots[2], t.spots[3], (a.players[t.killer] || p).color)
}

// Le nom suit son char toute la manche (SPEC B6), puis son épave pendant l'attente du retour.
// NOTE 2026-11 : les noms ne s'affichaient que les trois premières secondes, quand personne n'avait encore
// de couronne ; affichés toute la manche, celui du meneur la couvrait, d'où TAG_RISE_CROWNED.
function drawTags(s, g, a) {
  const crowned = leaderId(a)
  a.players.forEach(function (p) {
    const t = s.tanks[p.id]
    if (!isActive(t)) {
      drawWreckInfo(s, g, a, p)
      return
    }
    const at = tagAt(a, t, p.id === crowned)
    g.tag(p, at.cx, at.y)
  })
}

function drawBanner(s, g, a) {
  if (s.bannerT <= 0) return
  g.rect(ARENA_CX - BANNER_W / 2, ANNOUNCE_Y - BANNER_PAD, BANNER_W, BANNER_H, 'panel')
  g.glow(true)
  g.text('FURIE : POINTS X2', ARENA_CX, ANNOUNCE_Y, 'white', { size: 2, align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawArenaName(s, g, a)
  drawWalls(s, g, a)
  drawBonuses(s, g)
  drawShells(s, g, a)
  a.players.forEach(function (p) {
    drawTank(s, g, a, p)
  })
  drawCrown(s, g, a)
  drawTags(s, g, a)
  drawBanner(s, g, a)
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, p, salt) {
  const n = Math.sin(salt * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function headTo(t, x, y) {
  const dx = x - t.x
  const dy = y - t.y
  const d = Math.sqrt(dx * dx + dy * dy)
  return d < 0.001 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d }
}

function lineIsClear(s, from, to) {
  const d = Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y))
  const steps = Math.min(Math.ceil(d / SIGHT_STEP), Math.ceil(SIGHT_MAX / SIGHT_STEP))
  for (let k = 1; k < steps; k++) {
    const f = k / steps
    if (solidAt(s, from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f)) return false
  }
  return true
}

function botTarget(s, a, me) {
  const mine = s.tanks[me.id]
  let best = null
  let bestDist = Infinity
  s.tanks.forEach(function (o, j) {
    if (j === me.id || !canTouch(s, a, j) || o.safeT > 0) return
    const d = a.dist(mine.x, mine.y, o.x, o.y)
    if (d < bestDist) {
      best = o
      bestDist = d
    }
  })
  return best
}

// Un bonus plus proche que l'adversaire passe avant lui ; sans adversaire, le robot rejoint le centre.
function botGoal(s, a, t, target) {
  let goal = target === null ? { x: ARENA_CX, y: ARENA_CY } : target
  let goalDist = a.dist(t.x, t.y, goal.x, goal.y)
  s.bonuses.forEach(function (b) {
    // Bouclier déjà porté : le robot ne camperait que sur un bonus qu'il ne peut pas prendre.
    if (b.kind === 'shield' && t.shield) return
    const d = a.dist(t.x, t.y, b.x, b.y)
    if (d < goalDist) {
      goal = b
      goalDist = d
    }
  })
  return goal
}

function inSight(s, a, t, target) {
  return target !== null && a.dist(t.x, t.y, target.x, target.y) <= SIGHT_MAX && lineIsClear(s, t, target)
}

// La visée étant calée sur 8 directions, on mesure de combien l'obus manquerait le centre de la cible.
function missDistance(a, t, target) {
  const angle = Math.atan2(target.y - t.y, target.x - t.x)
  const snapped = Math.round(angle / AIM_STEP) * AIM_STEP
  return a.dist(t.x, t.y, target.x, target.y) * Math.abs(Math.sin(angle - snapped))
}

// Pas de côté pour se mettre dans l'axe de la cible ; null si un mur barre ce pas.
function alignWith(s, t, target) {
  const dx = target.x - t.x
  const dy = target.y - t.y
  const move = Math.abs(dx) < Math.abs(dy) ? { x: Math.sign(dx), y: 0, a: false } : { x: 0, y: Math.sign(dy), a: false }
  return isBlocked(s, t, move) ? null : move
}

// Teste la vraie boîte de collision : un coin de pilier bloque le char même quand son centre passe.
function isBlocked(s, t, dir) {
  return boxHitsWall(s, t.x + dir.x * BOT_NUDGE, t.y + dir.y * BOT_NUDGE)
}

// Le robot tire sur l'adversaire en vue, se décale pour l'avoir dans l'axe, casse les briques et contourne l'acier.
function botInput(s, p, a) {
  const t = s.tanks[p.id]
  if (!isActive(t)) return { x: 0, y: 0, a: false }
  // Protégé après un retour, le char ne peut pas tirer : le robot n'appuie pas pour rien.
  const tap = (t.safeT <= 0 || t.kickoff) && (a.frame + p.id * 5) % BOT_TAP_STEPS < BOT_TAP_STEPS / 2
  const target = botTarget(s, a, p)
  if (inSight(s, a, t, target)) {
    if (missDistance(a, t, target) < BOT_MISS) {
      const aim = headTo(t, target.x, target.y)
      return { x: aim.x, y: aim.y, a: tap }
    }
    const step = alignWith(s, t, target)
    if (step !== null) return step
  }
  const goal = botGoal(s, a, t, target)
  const dir = headTo(t, goal.x, goal.y)
  const ahead = tileAt(s, colOf(t.x + dir.x * BOT_PROBE), rowOf(t.y + dir.y * BOT_PROBE))
  if (ahead === BRICK) return { x: dir.x, y: dir.y, a: tap }
  if (ahead === STEEL || isBlocked(s, t, dir)) {
    const side = botNoise(a, p, Math.floor(a.t)) < 0.5 ? 1 : -1
    return { x: -dir.y * side, y: dir.x * side, a: false }
  }
  return { x: dir.x, y: dir.y, a: false }
}

Arcadian.game({
  title: 'Chars en furie',
  tagline: 'Pulvérise les chars adverses : le plus destructeur gagne la manche',
  players: { min: 2, max: 8 },
  controls: 'stick+a',
  duration: 120,
  genre: ['arene', 'reflexe'],
  tags: ['chars', 'tir', 'obus', 'bonus'],
  // NOTE 2026-11 : fiche du jeu (SPEC §18) ; « Tirer » redit le a.tell de tellControls (C5, S6) et le 5 de l'astuce
  // couronne vaut LEADER_BONUS : à garder alignés (littéraux, S2).
  howto: {
    aim: 'Détruis des chars pour finir avec le plus de points',
    pad: { stick: 'Rouler et viser', a: 'Tirer' },
    tips: ['Ramasse les bonus : tir rapide, tir triple, bouclier', 'Vise le char couronné : il vaut 5 points de plus'],
  },
  options: {
    arena: { label: "Nom de l'arène", type: 'text', max: 12, default: 'LA FOSSE' },
    speed: { label: 'Vitesse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    bonus: { label: 'Bonus', type: 'choice', choices: ['rares', 'normaux', 'pluie'], default: 'normaux' },
    bricks: { label: 'Murs de briques', type: 'toggle', default: true, labels: { true: 'Avec briques', false: 'Sans briques' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
