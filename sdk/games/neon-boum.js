// Néon Boum : jeu officiel Arcadian, arène à bombes sur grille, et exemple de référence pour le Studio.
// Rôle : manche en temps réel de 2 à 8 joueurs qui posent des bombes, percent des blocs et ramassent des
//   bonus ; les bonus de chacun se lisent par tous dans la plinthe de l'arène, sans écran privé (rien de secret).
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à L) ; pas de `phone`, car aucune information n'est cachée (§13).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
//   draw et bot lisent `s` sans jamais l'écrire ni consommer le hasard du jeu.
// Testé par : npm run validate -- sdk/games/neon-boum.js, scripts/test-sdk.js, scripts/test-e2e.js,
//   node scripts/make-shots.js neon-boum.

const TILE = 10
// [effectif maximal, colonnes, lignes] : dimensions impaires dont le centre a des coordonnées impaires,
// pour que la case centrale (repli de réapparition) ne soit jamais un pilier. Plus de joueurs, plus de place (B10).
const GRID_SIZES = [
  [3, 19, 11],
  [5, 23, 15],
  [8, 31, 15],
]
const EMPTY = 0
const PILLAR = 1
const BLOCK = 2
const CLOSED = 3

const ITEM_NONE = 0
const ITEM_RANGE = 1
const ITEM_BOMB = 2
const ITEM_SPEED = 3
const ITEM_KINDS = 3
const ITEM_LABELS = ['', 'PORTEE +1', 'BOMBE +1', 'VITESSE +1']
const ITEM_MAX_LABELS = ['', 'PORTEE MAX', 'BOMBES MAX', 'VITESSE MAX']

// Densité des blocs : base + palier * niveau de l'option « Blocs ».
const BLOCK_DENSITY_BASE = 0.3
const BLOCK_DENSITY_STEP = 0.1
// Rayon dégagé autour de chaque départ, un cran au-delà de la portée de départ : la case juste après
// le coin de la croix reste libre, donc une bombe posée sur la case de départ laisse toujours un abri.
// NOTE 2026-11 : à 2, cet abri manquait dans 13 % des départs (44 % avec « Blocs » au maximum).
const SPAWN_CLEAR = 3

const MOVE_SPEED = 45
const SPEED_STEP = 9
const MAX_SPEED_LEVEL = 3
const START_RANGE = 2
const MAX_RANGE = 6
const START_BOMBS = 1
const MAX_BOMBS = 5
const ARRIVE_EPSILON = 0.001

// Mèche selon l'option « Mèche », en secondes : toujours au-dessus de 0,5 s de préavis (E11).
const FUSES = { courte: 2, normale: 2.5, longue: 3 }
const FLAME_SECONDS = 0.5
const CHAIN_GUARD = 64

const BONUS_DROP_CHANCE = 0.3
const BONUS_EVERY = 8
// Premier bonus tôt : un point tombe avant 20 secondes même si personne n'a encore percé de bloc (E4).
const BONUS_FIRST = 3
// Une bombe touchée par une flamme attend d'avoir été visible 0,5 s avant de sauter à son tour (E11).
const MIN_WARNING = 0.5
const PLACE_TRIES = 50

const KO_SECONDS = 2.5
const INVULN_SECONDS = 1.5
const POINTS_KO = 3
const POINTS_PICKUP = 1
const FINALE_MULTIPLIER = 2
// Rattrapage (E6) : le meneur seul porte une couronne jaune, bonne à prendre (F7), qui vaut ce supplément.
// NOTE 2026-11 : sans elle, une manche à 8 a fini à 93 points contre 5.
const POINTS_CROWN = 3
const CROWN = ['y.y.y', 'yyyyy', 'yyyyy']
// Au-dessus de la tête ; le nom du meneur monte d'autant.
const CROWN_GAP = 4
const CROWN_LIFT = 5

// Dernier tiers : les anneaux extérieurs se referment un à un (D6), chacun après 4 s de clignotement
// (E11) où personne n'y réapparaît, aucun bonus n'y naît et les robots s'en écartent.
// NOTE 2026-11 : le préavis visible ne durait qu'une seconde ; à plus de 4 cases de la sortie, on était perdu.
const FINALE_FROM = 2 / 3
const CLOSE_UNTIL = 0.92
const OPEN_RINGS_LEFT = 2
const WARN_SECONDS = 4

const TAG_LIFT = 9
// Un nom qui en toucherait un autre monte d'une ligne, au plus sept fois : 8 noms tiennent sur une case.
const TAG_LINE = 8
const TAG_TRIES = 7
const TAG_GAP = 2
const BANNER_SECONDS = 2.5
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const DENY_SECONDS = 0.2
const BLINK_SECONDS = 0.1
const EDGE_MARGIN = 2
const FIRE_CORE_RATIO = 0.5
const BURST_KO = 18
const BURST_BLOCK = 4
const BURST_PICKUP = 10
const BURST_RESPAWN = 10
const BURST_BLAST = 12
const BOMB_PANIC_SECONDS = 0.8
const BOMB_PULSE_SLOW = 2
const BOMB_PULSE_FAST = 6
const BOMB_RING = 5
const FIRE_SHRINK = 3
const HALO_RADIUS = 6
// Décalage entre personnages empilés, en pixels, et étalement total au plus.
const STACK_SPREAD = 2
const STACK_WIDTH = 6
const DISCONNECTED_ALPHA = 0.35
const BANNER_BACK_ALPHA = 0.75
const ARENA_NAME_MAX = 12
// Épaisseur du cadre de l'arène : la plinthe des bonus s'arrête à sa limite.
const FRAME_W = 2
// Police pixel du SDK (G2) : 6 pixels de large par caractère et 7 de haut en taille 1.
const CHAR_W = 6
const CHAR_H = 7
const TEXT_PAD = 4

// Couleur du 8e joueur (SPEC §7) : le cadre ne passe au rouge que si personne ne la porte (B5).
const RED_PLAYER_HEX = '#ff1744'

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Robots : réaction humaine (pas de pose à chaque image) et recherche bornée sur la grille (I4).
const BOT_BOMB_CHANCE = 0.25
const BOT_THINK_EVERY = 3
const BOT_ESCAPE_STEPS = 5
const BOT_HUNT_RANGE = 2
const BOT_HUNT_AFTER = 20
const BOT_REACT_SECONDS = 0.4
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

const HERO = [
  '..####..',
  '.######.',
  '#ww##ww#',
  '#wk##wk#',
  '.######.',
  '..wwww..',
  '.##..##.',
  '.#....#.',
]

const BOMB = [
  '.....y..',
  '....s...',
  '..rrrr..',
  '.rwrrrr.',
  '.rwrrrr.',
  '.rrrrrr.',
  '.rrrrrr.',
  '..rrrr..',
]

// Bonus : cadre jaune et pictogramme vert, couleurs « bon à prendre » (F7).
const ICONS = [
  ['yyyyyyy', 'y..g..y', 'y.ggg.y', 'ygggggy', 'y.ggg.y', 'y..g..y', 'yyyyyyy'],
  ['yyyyyyy', 'y...g.y', 'y.ggg.y', 'ygwgggy', 'ygggggy', 'y.ggg.y', 'yyyyyyy'],
  ['yyyyyyy', 'y.g...y', 'y.gg..y', 'y.ggg.y', 'y.gg..y', 'y.g...y', 'yyyyyyy'],
]

function gridSize(a) {
  const n = a.players.length
  for (let k = 0; k < GRID_SIZES.length; k++) {
    if (n <= GRID_SIZES[k][0]) return GRID_SIZES[k]
  }
  return GRID_SIZES[GRID_SIZES.length - 1]
}

function originX(s, a) {
  return Math.floor((a.W - s.cols * TILE) / 2)
}

function originY(s, a) {
  return a.top + Math.floor((a.H - a.top - s.rows * TILE) / 2)
}

function inGrid(s, cx, cy) {
  return cx >= 0 && cy >= 0 && cx < s.cols && cy < s.rows
}

function cellIndex(s, cx, cy) {
  return cy * s.cols + cx
}

function cellAt(s, cx, cy) {
  return inGrid(s, cx, cy) ? s.grid[cellIndex(s, cx, cy)] : PILLAR
}

function fireAt(s, cx, cy) {
  return inGrid(s, cx, cy) ? s.fire[cellIndex(s, cx, cy)] : 0
}

function bombAt(s, cx, cy) {
  return s.bombs.findIndex(function (b) {
    return b.x === cx && b.y === cy
  })
}

function isWalkable(s, cx, cy) {
  return cellAt(s, cx, cy) === EMPTY && bombAt(s, cx, cy) < 0
}

function isPillarCell(s, cx, cy) {
  const edge = cx === 0 || cy === 0 || cx === s.cols - 1 || cy === s.rows - 1
  return edge || (cx % 2 === 0 && cy % 2 === 0)
}

// Anneau d'une case intérieure : 0 pour la couronne collée au mur, croissant vers le centre.
function ringOf(s, cx, cy) {
  return Math.min(cx - 1, cy - 1, s.cols - 2 - cx, s.rows - 2 - cy)
}

function closableRings(s) {
  return Math.max(0, (s.rows - 3) / 2 + 1 - OPEN_RINGS_LEFT)
}

function buildGrid(s, a) {
  const density = BLOCK_DENSITY_BASE + BLOCK_DENSITY_STEP * a.opt.blocks
  for (let cy = 0; cy < s.rows; cy++) {
    for (let cx = 0; cx < s.cols; cx++) {
      const pillar = isPillarCell(s, cx, cy)
      const block = !pillar && a.rand() < density
      s.grid.push(pillar ? PILLAR : block ? BLOCK : EMPTY)
      s.fire.push(0)
      s.fireBy.push(-1)
      s.items.push(ITEM_NONE)
    }
  }
}

function clearAround(s, cx, cy) {
  for (let dy = -SPAWN_CLEAR; dy <= SPAWN_CLEAR; dy++) {
    for (let dx = -SPAWN_CLEAR; dx <= SPAWN_CLEAR; dx++) {
      const x = cx + dx
      const y = cy + dy
      if (Math.abs(dx) + Math.abs(dy) <= SPAWN_CLEAR && cellAt(s, x, y) === BLOCK) s.grid[cellIndex(s, x, y)] = EMPTY
    }
  }
}

// Coins d'abord, milieux de bord ensuite : tous à la même distance du mur, aucun départ avantagé (B3).
function startSpots(s, a) {
  const right = s.cols - 2
  const bottom = s.rows - 2
  const midX = (s.cols - 1) / 2
  const midY = (s.rows - 1) / 2
  const corners = a.shuffle([[1, 1], [right, bottom], [right, 1], [1, bottom]])
  const middles = a.shuffle([[midX, 1], [midX, bottom], [1, midY], [right, midY]])
  return a.shuffle(corners.concat(middles).slice(0, a.players.length))
}

function makeHero(spot) {
  return {
    x: spot[0],
    y: spot[1],
    gx: spot[0],
    gy: spot[1],
    dx: 0,
    dy: 0,
    face: 1,
    range: START_RANGE,
    bombs: START_BOMBS,
    speed: 0,
    koT: 0,
    invuln: 0,
    denyT: 0,
  }
}

function initState(a) {
  const size = gridSize(a)
  const s = {
    cols: size[1],
    rows: size[2],
    grid: [],
    fire: [],
    fireBy: [],
    items: [],
    bombs: [],
    heroes: [],
    closed: 0,
    bonusT: BONUS_FIRST,
    told: false,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    sfxFrames: [],
  }
  buildGrid(s, a)
  const spots = startSpots(s, a)
  s.heroes = a.players.map(function (p) {
    clearAround(s, spots[p.id][0], spots[p.id][1])
    return makeHero(spots[p.id])
  })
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

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function pointsFor(s, base) {
  return s.finale ? base * FINALE_MULTIPLIER : base
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A : POSER UNE BOMBE')
  })
}

function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
    a.shake(3, 0.3)
    a.players.forEach(function (p) {
      a.tell(p, 'POINTS DOUBLES !')
    })
  }
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

// Heure de fermeture de l'anneau k, répartie du début du dernier tiers jusqu'à CLOSE_UNTIL.
function closeAt(s, a, k) {
  const count = closableRings(s)
  const share = count > 1 ? k / (count - 1) : 0
  return (a.t + a.timeLeft) * (FINALE_FROM + (CLOSE_UNTIL - FINALE_FROM) * share)
}

function closeRing(s, a, k) {
  for (let cy = 1; cy < s.rows - 1; cy++) {
    for (let cx = 1; cx < s.cols - 1; cx++) {
      if (ringOf(s, cx, cy) !== k) continue
      const i = cellIndex(s, cx, cy)
      s.grid[i] = CLOSED
      s.fire[i] = 0
      s.items[i] = ITEM_NONE
    }
  }
  s.bombs = s.bombs.filter(function (b) {
    return ringOf(s, b.x, b.y) !== k
  })
  playSfx(s, a, 'boom')
  a.shake(5, 0.25)
}

function updateClosing(s, a) {
  if (!a.opt.shrink || s.closed >= closableRings(s)) return
  if (a.t < closeAt(s, a, s.closed)) return
  closeRing(s, a, s.closed)
  s.closed++
}

function heroCell(h) {
  return { x: Math.round(h.x), y: Math.round(h.y) }
}

function isMoving(h) {
  return h.x !== h.gx || h.y !== h.gy
}

function readPad(a, p) {
  const input = a.input(p)
  return { x: input.x > 0 ? 1 : input.x < 0 ? -1 : 0, y: input.y > 0 ? 1 : input.y < 0 ? -1 : 0 }
}

// Diagonale tenue : l'axe perpendiculaire au dernier pas passe d'abord, ce qui fait tourner aux carrefours.
function wantedDirs(pad, h) {
  const horiz = pad.x !== 0 ? [[pad.x, 0]] : []
  const vert = pad.y !== 0 ? [[0, pad.y]] : []
  return h.dx !== 0 ? vert.concat(horiz) : horiz.concat(vert)
}

function startStep(s, h, pad) {
  const dirs = wantedDirs(pad, h)
  for (let k = 0; k < dirs.length; k++) {
    const nx = h.gx + dirs[k][0]
    const ny = h.gy + dirs[k][1]
    if (dirs[k][0] !== 0) h.face = dirs[k][0]
    if (isWalkable(s, nx, ny)) {
      h.gx = nx
      h.gy = ny
      h.dx = dirs[k][0]
      h.dy = dirs[k][1]
      return
    }
  }
}

function reverseStep(h) {
  h.gx -= h.dx
  h.gy -= h.dy
  h.dx = -h.dx
  h.dy = -h.dy
  if (h.dx !== 0) h.face = h.dx
}

// Demi-tour possible en plein pas : le personnage répond tout de suite, sans finir sa case (C9).
function wantsBack(s, h, pad) {
  const opposite = (pad.x !== 0 && pad.x === -h.dx) || (pad.y !== 0 && pad.y === -h.dy)
  return opposite && isWalkable(s, h.gx - h.dx, h.gy - h.dy)
}

function advance(s, a, h, pad) {
  if (cellAt(s, h.gx, h.gy) !== EMPTY || wantsBack(s, h, pad)) reverseStep(h)
  const step = ((MOVE_SPEED + SPEED_STEP * h.speed) / TILE) * a.dt
  const remaining = Math.abs(h.gx - h.x) + Math.abs(h.gy - h.y)
  if (step >= remaining - ARRIVE_EPSILON) {
    h.x = h.gx
    h.y = h.gy
  } else {
    h.x += h.dx * step
    h.y += h.dy * step
  }
}

function moveHero(s, a, h, p) {
  const pad = readPad(a, p)
  if (!isMoving(h)) startStep(s, h, pad)
  if (isMoving(h)) advance(s, a, h, pad)
}

function centerX(s, a, cx) {
  return originX(s, a) + cx * TILE + TILE / 2
}

function centerY(s, a, cy) {
  return originY(s, a) + cy * TILE + TILE / 2
}

function fuseSeconds(a) {
  const fuse = FUSES[a.opt.fuse]
  return typeof fuse === 'number' ? fuse : FUSES.normale
}

function bombsOut(s, id) {
  return s.bombs.filter(function (b) {
    return b.owner === id
  }).length
}

function tryBomb(s, a, h, p) {
  if (!a.pressed(p, 'a')) return
  const c = heroCell(h)
  if (bombsOut(s, p.id) >= h.bombs || bombAt(s, c.x, c.y) >= 0 || cellAt(s, c.x, c.y) !== EMPTY) {
    // Refus visible tout de suite (C8) : le joueur sait que son appui est arrivé.
    h.denyT = DENY_SECONDS
    return
  }
  s.bombs.push({ x: c.x, y: c.y, owner: p.id, t: fuseSeconds(a), range: h.range })
  // Poser une bombe met fin à la protection de retour : pas d'attaque sans risque.
  h.invuln = 0
  playSfx(s, a, 'shoot')
}

function setFire(s, i, owner) {
  s.fire[i] = FLAME_SECONDS
  s.fireBy[i] = owner
}

// Une flamme brûle le bonus posé là et fait sauter aussitôt la bombe voisine (réaction en chaîne).
function ignite(s, a, cx, cy, owner) {
  const i = cellIndex(s, cx, cy)
  setFire(s, i, owner)
  if (s.items[i] !== ITEM_NONE) {
    s.items[i] = ITEM_NONE
    a.burst(centerX(s, a, cx), centerY(s, a, cy), 'gray', BURST_BLOCK)
  }
  const other = bombAt(s, cx, cy)
  if (other < 0) return
  const bomb = s.bombs[other]
  const age = fuseSeconds(a) - bomb.t
  bomb.t = Math.min(bomb.t, Math.max(0, MIN_WARNING - age))
}

// Le bonus révélé par le bloc survit à la flamme qui l'a libéré.
function breakBlock(s, a, cx, cy, owner) {
  const i = cellIndex(s, cx, cy)
  s.grid[i] = EMPTY
  setFire(s, i, owner)
  if (a.rand() < BONUS_DROP_CHANCE) s.items[i] = a.randInt(1, ITEM_KINDS)
  a.burst(centerX(s, a, cx), centerY(s, a, cy), 'gray', BURST_BLOCK)
}

// Flamme en croix : arrêtée par les piliers et les murs, elle détruit le premier bloc rencontré.
function blastLine(s, a, b, dir) {
  for (let k = 1; k <= b.range; k++) {
    const cx = b.x + dir[0] * k
    const cy = b.y + dir[1] * k
    const cell = cellAt(s, cx, cy)
    if (cell === PILLAR || cell === CLOSED) return
    if (cell === BLOCK) {
      breakBlock(s, a, cx, cy, b.owner)
      return
    }
    ignite(s, a, cx, cy, b.owner)
  }
}

function explode(s, a, b) {
  ignite(s, a, b.x, b.y, b.owner)
  DIRS.forEach(function (dir) {
    blastLine(s, a, b, dir)
  })
  a.burst(centerX(s, a, b.x), centerY(s, a, b.y), 'orange', BURST_BLAST)
}

// Les bombes touchées par une flamme passent à zéro et sautent dans la même image ; la garde borne la chaîne (I4).
function updateBombs(s, a) {
  s.bombs.forEach(function (b) {
    b.t = Math.max(0, b.t - a.dt)
  })
  let blasts = 0
  for (let guard = 0; guard < CHAIN_GUARD; guard++) {
    const k = s.bombs.findIndex(function (b) {
      return b.t <= 0
    })
    if (k < 0) break
    const b = s.bombs[k]
    s.bombs.splice(k, 1)
    explode(s, a, b)
    blasts++
  }
  if (blasts === 0) return
  playSfx(s, a, 'boom')
  a.shake(Math.min(5, 2 + blasts), 0.2)
}

function updateFire(s, a) {
  for (let i = 0; i < s.fire.length; i++) {
    if (s.fire[i] > 0) s.fire[i] = Math.max(0, s.fire[i] - a.dt)
  }
}

function heroX(s, a, h) {
  return originX(s, a) + h.x * TILE + TILE / 2
}

function heroY(s, a, h) {
  return originY(s, a) + h.y * TILE + TILE / 2
}

// Seul en tête avec au moins un point, sinon -1 : à égalité, personne ne porte la couronne.
function leaderId(a) {
  let best = -1
  let high = 0
  let tied = false
  a.players.forEach(function (p) {
    const v = a.score(p)
    if (v > high) {
      high = v
      best = p.id
      tied = false
    } else if (v === high && v > 0) tied = true
  })
  return tied ? -1 : best
}

function awardKo(s, a, by, x, y, crowned) {
  const points = pointsFor(s, POINTS_KO + (crowned ? POINTS_CROWN : 0))
  a.addScore(by, points)
  a.popup(x, y - 8, '+' + points, a.players[by].color)
  playSfx(s, a, 'coin')
  a.rumble(by, 120)
  if (crowned) a.tell(a.players[by], 'COURONNE PRISE ! +' + points)
}

// La flamme est créditée au poseur de la bombe ; se faire sauter soi-même ne rapporte ni ne coûte rien.
function knockOut(s, a, h, p, by) {
  const x = heroX(s, a, h)
  const y = heroY(s, a, h)
  const crowned = leaderId(a) === p.id
  h.koT = KO_SECONDS
  h.gx = h.x
  h.gy = h.y
  playSfx(s, a, 'lose')
  a.shake(5, 0.3)
  a.burst(x, y, p.color, BURST_KO)
  a.rumble(p, 300)
  a.tell(p, 'BOUM ! RETOUR VITE')
  if (by >= 0 && by < a.players.length && by !== p.id) awardKo(s, a, by, x, y, crowned)
}

function checkHazards(s, a, h, p) {
  const c = heroCell(h)
  if (h.koT > 0 || !inGrid(s, c.x, c.y)) return
  const i = cellIndex(s, c.x, c.y)
  if (s.grid[i] === CLOSED) knockOut(s, a, h, p, -1)
  else if (h.invuln <= 0 && a.connected(p) && s.fire[i] > 0) knockOut(s, a, h, p, s.fireBy[i])
}

// Réflexe humain du robot de p : une bombe adverse ne compte qu'après un instant (sans p, toutes comptent).
function botSees(a, p, b) {
  return !p || b.owner === p.id || fuseSeconds(a) - b.t >= BOT_REACT_SECONDS
}

function isThreatened(s, cx, cy, p, a) {
  return s.bombs.some(function (b) {
    if (p && !botSees(a, p, b)) return false
    return (b.x === cx && Math.abs(b.y - cy) <= b.range) || (b.y === cy && Math.abs(b.x - cx) <= b.range)
  })
}

function ringClosingSoon(s, a) {
  if (!a.opt.shrink || s.closed >= closableRings(s)) return false
  return a.t >= closeAt(s, a, s.closed) - WARN_SECONDS
}

function isClosingSoon(s, a, cx, cy) {
  return ringOf(s, cx, cy) <= s.closed && ringClosingSoon(s, a)
}

function isOccupied(s, cx, cy) {
  return s.heroes.some(function (h) {
    return h.koT <= 0 && Math.round(h.x) === cx && Math.round(h.y) === cy
  })
}

// Case sûre pour réapparaître ou faire naître un bonus : libre, inoccupée, hors des croix de bombe et des anneaux qui se ferment.
function isSafeCell(s, a, cx, cy) {
  if (!inGrid(s, cx, cy) || !isWalkable(s, cx, cy) || isOccupied(s, cx, cy)) return false
  const i = cellIndex(s, cx, cy)
  return s.fire[i] === 0 && s.items[i] === ITEM_NONE && !isThreatened(s, cx, cy) && !isClosingSoon(s, a, cx, cy)
}

// NOTE 2026-11 : sur toute la grille, les tirages échouaient une fois sur quatre dans l'arène refermée
// et le repli tombait dans une croix de bombe : on tire dans la partie encore ouverte (I8).
function randomSafeCell(s, a, allowed) {
  const lo = 1 + s.closed
  for (let k = 0; k < PLACE_TRIES; k++) {
    const cx = a.randInt(lo, s.cols - 1 - lo)
    const cy = a.randInt(lo, s.rows - 1 - lo)
    if (allowed && !allowed[cellIndex(s, cx, cy)]) continue
    if (isSafeCell(s, a, cx, cy)) return { x: cx, y: cy, found: true }
  }
  return fallbackCell(s, a)
}

// Repli sans tirage : une case praticable hors flammes, hors croix et hors anneau menacé, même déjà
// occupée ; à défaut la case centrale, jamais un pilier, jamais refermée, dégagée si besoin.
function fallbackCell(s, a) {
  for (let cy = 1; cy < s.rows - 1; cy++) {
    for (let cx = 1; cx < s.cols - 1; cx++) {
      const calm = s.fire[cellIndex(s, cx, cy)] === 0 && !isThreatened(s, cx, cy) && !isClosingSoon(s, a, cx, cy)
      if (calm && isWalkable(s, cx, cy)) return { x: cx, y: cy, found: false }
    }
  }
  const mx = (s.cols - 1) / 2
  const my = (s.rows - 1) / 2
  if (s.grid[cellIndex(s, mx, my)] === BLOCK) s.grid[cellIndex(s, mx, my)] = EMPTY
  return { x: mx, y: my, found: false }
}

function respawn(s, a, h, p) {
  const c = randomSafeCell(s, a)
  h.x = c.x
  h.y = c.y
  h.gx = c.x
  h.gy = c.y
  h.dx = 0
  h.dy = 0
  h.invuln = INVULN_SECONDS
  // La gerbe d'arrivée et le clignotement habillent la réapparition (F11).
  a.burst(heroX(s, a, h), heroY(s, a, h), p.color, BURST_RESPAWN)
  playSfx(s, a, 'jump')
}

// Cases accessibles à pied depuis un personnage en jeu.
function reachableCells(s) {
  const seen = new Array(s.cols * s.rows).fill(false)
  const queue = []
  s.heroes.forEach(function (h) {
    const i = cellIndex(s, h.gx, h.gy)
    if (h.koT > 0 || seen[i]) return
    seen[i] = true
    queue.push(i)
  })
  for (let head = 0; head < queue.length; head++) {
    const x = queue[head] % s.cols
    const y = Math.floor(queue[head] / s.cols)
    DIRS.forEach(function (dir) {
      const j = cellIndex(s, x + dir[0], y + dir[1])
      if (!isWalkable(s, x + dir[0], y + dir[1]) || seen[j]) return
      seen[j] = true
      queue.push(j)
    })
  }
  return seen
}

// Des bonus tombent n'importe où, pour que personne ne les monopolise (E9), mais jamais dans une poche
// close. NOTE 2026-11 : hors d'atteinte, ils ont retardé le premier point d'une manche à 60 s (E4).
function spawnBonus(s, a) {
  s.bonusT = Math.max(0, s.bonusT - a.dt)
  if (s.bonusT > 0) return
  s.bonusT = BONUS_EVERY
  const c = randomSafeCell(s, a, reachableCells(s))
  if (!c.found) return
  s.items[cellIndex(s, c.x, c.y)] = a.randInt(1, ITEM_KINDS)
  a.burst(centerX(s, a, c.x), centerY(s, a, c.y), 'yellow', BURST_PICKUP)
}

// Retourne faux quand la caractéristique est déjà au plafond : le joueur doit le lire, pas croire à un gain.
function applyItem(h, item) {
  const before = h.range + h.bombs + h.speed
  if (item === ITEM_RANGE) h.range = Math.min(MAX_RANGE, h.range + 1)
  if (item === ITEM_BOMB) h.bombs = Math.min(MAX_BOMBS, h.bombs + 1)
  if (item === ITEM_SPEED) h.speed = Math.min(MAX_SPEED_LEVEL, h.speed + 1)
  return h.range + h.bombs + h.speed > before
}

function pickUp(s, a, h, p) {
  const c = heroCell(h)
  if (!inGrid(s, c.x, c.y)) return
  const i = cellIndex(s, c.x, c.y)
  const item = s.items[i]
  if (item === ITEM_NONE) return
  s.items[i] = ITEM_NONE
  // NOTE 2026-11 : au plafond, la bulle annonçait « +1 » sans rien changer (un bonus sur trois avec
  // « Blocs » au maximum) ; et le point du bonus ne doublait pas en finale malgré « POINTS DOUBLES ».
  const gained = applyItem(h, item)
  a.addScore(p, pointsFor(s, POINTS_PICKUP))
  a.popup(centerX(s, a, c.x), centerY(s, a, c.y) - 8, gained ? ITEM_LABELS[item] : ITEM_MAX_LABELS[item], 'green')
  a.burst(centerX(s, a, c.x), centerY(s, a, c.y), 'green', BURST_PICKUP)
  playSfx(s, a, 'power')
  a.rumble(p, 80)
}

function tickHero(h, a) {
  h.invuln = Math.max(0, h.invuln - a.dt)
  h.denyT = Math.max(0, h.denyT - a.dt)
}

// Un joueur parti reste à sa place, inerte et intouchable, sans bloquer personne (B7).
function stepHero(s, a, h, p) {
  tickHero(h, a)
  if (h.koT > 0) {
    h.koT = Math.max(0, h.koT - a.dt)
    if (h.koT === 0) respawn(s, a, h, p)
    return
  }
  if (!a.connected(p)) return
  tryBomb(s, a, h, p)
  moveHero(s, a, h, p)
  pickUp(s, a, h, p)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  updateClosing(s, a)
  updateFire(s, a)
  spawnBonus(s, a)
  a.players.forEach(function (p) {
    stepHero(s, a, s.heroes[p.id], p)
  })
  updateBombs(s, a)
  a.players.forEach(function (p) {
    checkHazards(s, a, s.heroes[p.id], p)
  })
}

function redIsTaken(a) {
  return a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
}

// Cadre bleu au repos ; rouge qui clignote à 2 Hz sur les dernières secondes, blanc si un joueur est déjà rouge (B5, D7).
function wallColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * 4) % 2 !== 0) return 'blue'
  return redIsTaken(a) ? 'white' : 'red'
}

function drawCell(s, g, a, cx, cy) {
  const x = originX(s, a) + cx * TILE
  const y = originY(s, a) + cy * TILE
  const cell = s.grid[cellIndex(s, cx, cy)]
  if (cell === PILLAR) {
    g.rect(x, y, TILE, TILE, 'blue')
    g.rect(x + 2, y + 2, TILE - 4, TILE - 4, 'bg')
  } else if (cell === BLOCK) {
    g.rect(x + 1, y + 1, TILE - 2, TILE - 2, 'gray')
    g.rect(x + 2, y + 2, 3, 1, 'white')
  } else if (cell === CLOSED) {
    g.rect(x, y, TILE, TILE, 'gray')
    g.rect(x + 3, y + 3, TILE - 6, TILE - 6, 'blue')
  }
}

// Les cases de l'anneau suivant clignotent à 3 Hz pendant tout le préavis : ce que le joueur voit est
// exactement ce que le jeu tient pour dangereux (E11).
function drawWarning(s, g, a) {
  if (!ringClosingSoon(s, a)) return
  const color = Math.floor(a.t * 6) % 2 === 0 ? 'red' : 'orange'
  for (let cy = 1; cy < s.rows - 1; cy++) {
    for (let cx = 1; cx < s.cols - 1; cx++) {
      if (ringOf(s, cx, cy) !== s.closed) continue
      g.frame(originX(s, a) + cx * TILE + 1, originY(s, a) + cy * TILE + 1, TILE - 2, TILE - 2, color)
    }
  }
}

function drawArena(s, g, a) {
  const x = originX(s, a)
  const y = originY(s, a)
  g.rect(x, y, s.cols * TILE, s.rows * TILE, wallColor(a))
  g.rect(x + FRAME_W, y + FRAME_W, s.cols * TILE - 2 * FRAME_W, s.rows * TILE - 2 * FRAME_W, 'bg')
  g.rect(x + TILE, y + TILE, (s.cols - 2) * TILE, (s.rows - 2) * TILE, 'panel')
  for (let cy = 1; cy < s.rows - 1; cy++) {
    for (let cx = 1; cx < s.cols - 1; cx++) {
      drawCell(s, g, a, cx, cy)
    }
  }
  drawWarning(s, g, a)
}

function drawItems(s, g, a) {
  const inset = Math.floor((TILE - ICONS[0][0].length) / 2)
  for (let i = 0; i < s.items.length; i++) {
    const item = s.items[i]
    if (item === ITEM_NONE || !ICONS[item - 1]) continue
    const x = originX(s, a) + (i % s.cols) * TILE + inset
    const y = originY(s, a) + Math.floor(i / s.cols) * TILE + inset
    g.sprite(ICONS[item - 1], x, y)
  }
}

// L'anneau orange bat de plus en plus vite quand la mèche raccourcit : le danger se lit sans chiffre.
function drawBomb(s, g, a, b) {
  const x = originX(s, a) + b.x * TILE + 1
  const y = originY(s, a) + b.y * TILE + 1
  const beat = b.t < BOMB_PANIC_SECONDS ? BOMB_PULSE_FAST : BOMB_PULSE_SLOW
  g.sprite(BOMB, x, y)
  if (Math.floor(a.t * beat * 2) % 2 === 0) g.ring(x + 4, y + 5, BOMB_RING, 'orange')
}

// La flamme rétrécit en s'éteignant ; son cœur rouge marque la demi-seconde la plus vive.
function drawFire(s, g, a) {
  for (let i = 0; i < s.fire.length; i++) {
    if (s.fire[i] <= 0) continue
    const k = s.fire[i] / FLAME_SECONDS
    const inset = Math.round((1 - k) * FIRE_SHRINK)
    const x = originX(s, a) + (i % s.cols) * TILE
    const y = originY(s, a) + Math.floor(i / s.cols) * TILE
    g.rect(x + inset, y + inset, TILE - 2 * inset, TILE - 2 * inset, 'orange')
    if (k > FIRE_CORE_RATIO) g.rect(x + FIRE_SHRINK, y + FIRE_SHRINK, TILE - 2 * FIRE_SHRINK, TILE - 2 * FIRE_SHRINK, 'red')
  }
}

// Personnages sur la même case : chacun décalé d'un cran, pour que toutes les couleurs restent visibles (B4).
// NOTE 2026-11 : en fin de manche à 8, jusqu'à 7 personnages s'empilaient sur une case et un seul se voyait.
function stackShift(s, a, p) {
  const h = s.heroes[p.id]
  let rank = 0
  let count = 0
  a.players.forEach(function (q) {
    const o = s.heroes[q.id]
    if (o.koT > 0 || Math.round(o.x) !== Math.round(h.x) || Math.round(o.y) !== Math.round(h.y)) return
    if (q.id < p.id) rank++
    count++
  })
  if (count < 2) return 0
  return Math.round((rank - (count - 1) / 2) * Math.min(STACK_SPREAD, STACK_WIDTH / (count - 1)))
}

function drawHero(s, g, a, p) {
  const h = s.heroes[p.id]
  if (h.koT > 0) return
  const cx = Math.round(heroX(s, a, h))
  const cy = Math.round(heroY(s, a, h))
  if (h.invuln > 0) g.ring(cx, cy, HALO_RADIUS, p.color)
  // Appui refusé : l'anneau blanc répond tout de suite (C8).
  if (h.denyT > 0) g.ring(cx, cy, HALO_RADIUS + 1, 'white')
  if (h.invuln > 0 && Math.floor(h.invuln / BLINK_SECONDS) % 2 === 0) return
  const x = cx + stackShift(s, a, p)
  g.alpha(a.connected(p) ? 1 : DISCONNECTED_ALPHA)
  g.sprite(HERO, x - HERO[0].length / 2, cy - HERO.length / 2, { color: p.color, flipX: h.face < 0 })
  if (leaderId(a) === p.id) g.sprite(CROWN, x - Math.floor(CROWN[0].length / 2), cy - HERO.length / 2 - CROWN_GAP)
  g.alpha(1)
}

// Texte d'annonce au centre de l'arène, sur un bandeau sombre qui le garde lisible au-dessus des blocs.
function drawCenterText(s, g, a, text) {
  const size = text.length * CHAR_W * 2 <= a.W - 4 * TEXT_PAD ? 2 : 1
  const w = text.length * CHAR_W * size + 2 * TEXT_PAD
  const h = CHAR_H * size + 2 * TEXT_PAD
  const cx = Math.round(a.W / 2)
  const cy = Math.round(originY(s, a) + (s.rows * TILE) / 2)
  g.alpha(BANNER_BACK_ALPHA)
  g.rect(Math.round(cx - w / 2), Math.round(cy - h / 2), w, h, 'bg')
  g.alpha(1)
  g.glow(true)
  g.text(text, cx, Math.round(cy - (CHAR_H * size) / 2), 'white', { size: size, align: 'center' })
  g.glow(false)
}

function drawBanner(s, g, a) {
  const name = String(a.opt.arena).slice(0, ARENA_NAME_MAX)
  if (a.t < BANNER_SECONDS && name.trim().length > 0) drawCenterText(s, g, a, name)
  else if (s.finaleT > 0) drawCenterText(s, g, a, 'POINTS DOUBLES')
}

function tagWidth(p) {
  return p.name.length * CHAR_W - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + TAG_GAP
  })
}

// Le nom suit son personnage (B6) et monte d'une ligne s'il en toucherait un autre : à 8, tous restent lisibles.
// NOTE 2026-11 : il ne s'affichait que 3 s. Pendant un KO, il disparaît avec le personnage ; le bandeau garde pseudo et score.
function drawTags(s, g, a) {
  const placed = []
  const leader = leaderId(a)
  a.players.forEach(function (p) {
    const h = s.heroes[p.id]
    if (h.koT > 0) return
    const x = Math.round(heroX(s, a, h))
    let y = Math.round(heroY(s, a, h) - TAG_LIFT - (p.id === leader ? CROWN_LIFT : 0))
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    placed.push({ p: p, x: x, y: y })
    g.tag(p, x, Math.max(a.top + 5, y))
  })
}

// Bonus de chacun, lus par tous dans la plinthe de l'arène (bande du bas, dans le cadre) : portée, bombes et vitesse
// n'ont rien de secret, et savoir qu'un adversaire a six cases de flamme change la façon de l'aborder.
// NOTE 2026-11 : ils vivaient sur l'écran privé du téléphone, que personne ne regarde en pleine manche. Ce jeu n'a
// aucun secret, donc plus de `phone` (SPEC §13) : tout se joue sur l'écran commun, à la couleur du propriétaire (B6).
const STAT_BAR_W = 2
const STAT_GAP = 1
// Plus large que l'écart pictogramme-chiffre : les groupes se lisent comme des paires, pas comme « 2 + 3 ».
const STAT_GROUP_GAP = 2
const STAT_DIGIT_W = 5
// La bande du bas fait une case (10 px) moins le cadre : le texte, de 7 px, s'y pose à 1 px du terrain.
const STAT_TOP = 1
const STAT_OUT_ALPHA = 0.35
// Mêmes formes que les bonus du terrain (bombe, losange, flèche) : le pictogramme dit la caractéristique, le chiffre le niveau.
const STAT_GLYPHS = [
  ['...#.', '.###.', '#####', '#####', '.###.'],
  ['.#.', '#.#', '.#.'],
  ['#..', '##.', '###', '##.', '#..'],
]

function statValues(h) {
  return [h.bombs, h.range, h.speed]
}

// Barre de couleur, puis un pictogramme et un chiffre par caractéristique.
function statWidth() {
  const groups = STAT_GLYPHS.reduce(function (sum, glyph) {
    return sum + glyph[0].length + STAT_GAP + STAT_DIGIT_W + STAT_GROUP_GAP
  }, 0)
  return STAT_BAR_W + STAT_GAP + groups - STAT_GROUP_GAP
}

// Hors jeu ou parti, le bloc s'efface comme le personnage (B7, B8).
function drawStat(s, g, a, p, x, y) {
  const h = s.heroes[p.id]
  let cx = x + STAT_BAR_W + STAT_GAP
  g.alpha(h.koT > 0 || !a.connected(p) ? STAT_OUT_ALPHA : 1)
  g.rect(x, y, STAT_BAR_W, CHAR_H, p.color)
  statValues(h).forEach(function (v, k) {
    const glyph = STAT_GLYPHS[k]
    g.sprite(glyph, cx, y + Math.floor((CHAR_H - glyph.length) / 2), { color: p.color })
    g.text(String(v), cx + glyph[0].length + STAT_GAP, y, p.color)
    cx += glyph[0].length + STAT_GAP + STAT_DIGIT_W + STAT_GROUP_GAP
  })
  g.alpha(1)
}

// Un bloc par joueur, dans l'ordre du bandeau, répartis sur la largeur de l'arène.
function drawStats(s, g, a) {
  const slot = Math.floor((s.cols * TILE - 2 * FRAME_W) / a.players.length)
  const y = originY(s, a) + (s.rows - 1) * TILE + STAT_TOP
  a.players.forEach(function (p, k) {
    drawStat(s, g, a, p, originX(s, a) + FRAME_W + k * slot + Math.floor((slot - statWidth()) / 2), y)
  })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawArena(s, g, a)
  drawStats(s, g, a)
  drawItems(s, g, a)
  s.bombs.forEach(function (b) {
    drawBomb(s, g, a, b)
  })
  drawFire(s, g, a)
  a.players.forEach(function (p) {
    drawHero(s, g, a, p)
  })
  drawTags(s, g, a)
  drawBanner(s, g, a)
}

// Croix réelle d'une bombe, arrêtée par le premier obstacle : sert aux robots pour lire le danger.
function markCross(s, map, bx, by, range) {
  map[cellIndex(s, bx, by)] = true
  DIRS.forEach(function (dir) {
    for (let k = 1; k <= range; k++) {
      const cx = bx + dir[0] * k
      const cy = by + dir[1] * k
      if (cellAt(s, cx, cy) !== EMPTY) return
      map[cellIndex(s, cx, cy)] = true
    }
  })
}

function dangerMap(s, a, p) {
  const danger = s.fire.map(function (f) {
    return f > 0
  })
  s.bombs.forEach(function (b) {
    if (botSees(a, p, b)) markCross(s, danger, b.x, b.y, b.range)
  })
  if (!ringClosingSoon(s, a)) return danger
  for (let i = 0; i < danger.length; i++) {
    if (ringOf(s, i % s.cols, Math.floor(i / s.cols)) <= s.closed) danger[i] = true
  }
  return danger
}

// Parcours en largeur borné par la taille de la grille (I4, I7) : premier pas vers la case la plus proche qui convient.
function firstStepTo(s, start, danger, goal, avoidDanger) {
  const total = s.cols * s.rows
  const seen = new Array(total).fill(false)
  const queue = [{ x: start.x, y: start.y, first: -1, d: 0 }]
  seen[cellIndex(s, start.x, start.y)] = true
  for (let head = 0; head < queue.length && head < total; head++) {
    const node = queue[head]
    if (head > 0 && goal(node.x, node.y)) return { dir: node.first, dist: node.d }
    for (let k = 0; k < DIRS.length; k++) {
      const nx = node.x + DIRS[k][0]
      const ny = node.y + DIRS[k][1]
      if (!isWalkable(s, nx, ny)) continue
      const i = cellIndex(s, nx, ny)
      if (seen[i] || s.fire[i] > 0 || (avoidDanger && danger[i])) continue
      seen[i] = true
      queue.push({ x: nx, y: ny, first: node.first < 0 ? k : node.first, d: node.d + 1 })
    }
  }
  return null
}

function nextToBlock(s, x, y) {
  return DIRS.some(function (dir) {
    return cellAt(s, x + dir[0], y + dir[1]) === BLOCK
  })
}

// only : seul adversaire visé (la couronne), ou -1.
function nearEnemy(s, a, p, x, y, only) {
  return a.players.some(function (q) {
    const o = s.heroes[q.id]
    if (q.id === p.id || o.koT > 0 || !a.connected(q) || (only >= 0 && q.id !== only)) return false
    return Math.abs(Math.round(o.x) - x) + Math.abs(Math.round(o.y) - y) <= BOT_HUNT_RANGE
  })
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botReacts(a, p) {
  const noise = Math.sin(a.frame * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise) < BOT_BOMB_CHANCE
}

// Le robot ne pose que s'il voit une case hors de sa propre croix à quelques pas.
function hasEscape(s, h, danger) {
  const cross = danger.slice()
  markCross(s, cross, h.gx, h.gy, h.range)
  const step = firstStepTo(s, { x: h.gx, y: h.gy }, danger, function (x, y) {
    return !cross[cellIndex(s, x, y)]
  }, false)
  return step !== null && step.dist <= BOT_ESCAPE_STEPS
}

function wantsBomb(s, a, h, p) {
  if (bombsOut(s, p.id) >= h.bombs || bombAt(s, h.gx, h.gy) >= 0) return false
  return nextToBlock(s, h.gx, h.gy) || nearEnemy(s, a, p, h.gx, h.gy)
}

function isCellRisky(s, a, p, cx, cy) {
  return fireAt(s, cx, cy) > 0 || isThreatened(s, cx, cy, p, a) || isClosingSoon(s, a, cx, cy)
}

// Entre deux réflexions, le robot poursuit son dernier pas tant que la case suivante est sans risque.
function coast(s, a, h, p) {
  const nx = h.gx + h.dx
  const ny = h.gy + h.dy
  // Il s'arrête là où poser a un sens. NOTE 2026-11 : il dépassait cette case et piétinait parfois 65 s.
  const free = !wantsBomb(s, a, h, p) && (h.dx !== 0 || h.dy !== 0) && isWalkable(s, nx, ny) && !isCellRisky(s, a, p, nx, ny)
  return free ? { x: h.dx, y: h.dy, a: false } : { x: 0, y: 0, a: false }
}

function dirInput(step) {
  if (step === null || step.dir < 0) return { x: 0, y: 0, a: false }
  return { x: DIRS[step.dir][0], y: DIRS[step.dir][1], a: false }
}

// Le robot fuit d'abord le danger, pose une bombe quand il peut s'abriter, sinon va vers un bonus, un bloc ou un adversaire.
function botInput(s, p, a) {
  const h = s.heroes[p.id]
  if (h.koT > 0) return { x: 0, y: 0, a: false }
  if (isMoving(h)) return { x: h.dx, y: h.dy, a: false }
  const here = { x: h.gx, y: h.gy }
  const urgent = isCellRisky(s, a, p, here.x, here.y)
  // Hors urgence, un robot ne réfléchit qu'une image sur trois : le coût reste faible même à 7 robots (I1).
  if (!urgent && (a.frame + p.id) % BOT_THINK_EVERY !== 0) return coast(s, a, h, p)
  const danger = dangerMap(s, a, p)
  if (danger[cellIndex(s, here.x, here.y)]) {
    return dirInput(firstStepTo(s, here, danger, function (x, y) {
      return !danger[cellIndex(s, x, y)]
    }, false))
  }
  // Bien placé, le robot attend son réflexe au lieu de repartir : il pose avec un temps de réaction humain.
  if (wantsBomb(s, a, h, p)) {
    if (!botReacts(a, p)) return { x: 0, y: 0, a: false }
    if (hasEscape(s, h, danger)) return { x: 0, y: 0, a: true }
  }
  // Déjà au contact sans avoir posé, il va ailleurs plutôt que tourner autour.
  const close = nearEnemy(s, a, p, here.x, here.y)
  const goTo = function (prey, blocks) {
    return firstStepTo(s, here, danger, function (x, y) {
      const i = cellIndex(s, x, y)
      return s.items[i] !== ITEM_NONE || (blocks && nextToBlock(s, x, y)) || (!close && nearEnemy(s, a, p, x, y, prey))
    }, true)
  }
  // Passé le début, il chasse la couronne, puis tout adversaire, sinon les blocs.
  const crown = leaderId(a) === p.id ? -1 : leaderId(a)
  const hunt = !close && (a.t >= BOT_HUNT_AFTER || h.range > START_RANGE)
  return dirInput((hunt && crown >= 0 && goTo(crown, false)) || (hunt && goTo(-1, false)) || goTo(-1, true))
}

Arcadian.game({
  title: 'Néon Boum',
  tagline: 'Fais sauter tes amis à la bombe et rafle les bonus',
  players: { min: 2, max: 8 },
  controls: 'dpad+a',
  duration: 120,
  genre: ['arene', 'strategie'],
  tags: ['bombes', 'explosions', 'labyrinthe', 'bonus'],
  // NOTE 2026-11 : fiche SPEC §18, à tenir d'accord avec le a.tell de tellControls (C5) et POINTS_KO (3 points).
  howto: {
    aim: 'Finis la manche avec le plus de points',
    pad: { dpad: 'Se déplacer', a: 'Poser une bombe' },
    tips: ['Un ami touché par ta bombe te rapporte 3 points', 'Pose ta bombe puis fuis : la flamme part en croix'],
  },
  options: {
    arena: { label: "Nom de l'arène", type: 'text', max: ARENA_NAME_MAX, default: 'LA SOUTE' },
    blocks: { label: 'Blocs', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très peu', 2: 'Peu', 3: 'Normal', 4: 'Beaucoup', 5: 'Énormément' } },
    fuse: { label: 'Mèche', type: 'choice', choices: ['courte', 'normale', 'longue'], default: 'normale' },
    shrink: { label: 'Arène rétrécit', type: 'toggle', default: true, labels: { true: 'Elle rétrécit', false: 'Arène fixe' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
