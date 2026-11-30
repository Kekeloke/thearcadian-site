// Évasion Néon : jeu officiel Arcadian, modèle du format aventure en coopération pour le Studio.
// Rôle : jeu de plateforme de 1 à 6 joueurs en 4 niveaux ; tous ensemble jusqu'à la sortie, pièces à ramasser,
// un piège nouveau par niveau (pics, plateformes mobiles, patrouilleurs, mur qui avance), trois vies communes.
// Contrat : sdk/SPEC.md §14 (format 'adventure', goal 'coop', règles P), §15 (carte de tuiles a.map, caméra de
// groupe a.track et a.keep, règles O), §16 (style, musique) ; le pseudo suit chaque joueur toute la partie (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans `s` (la carte vit
// dans le noyau, qui la met dans l'instantané) ; hasard par a.rand() seulement ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/evasion-neon.js ; node scripts/make-shots.js evasion-neon ; scripts/test-sdk.js.

// Carte : tuiles de 8 pixels, 23 lignes (le sol occupe les lignes 20 à 22), une colonne par tranche de 8 pixels.
const TILE = 8
const MAP_ROWS = 23
const GROUND_ROW = 20
const SURFACE_ROW = GROUND_ROW - 1
const DOOR_TOP_ROW = 14
const EXIT_TOP_ROW = 16
const EXIT_FROM_END = 6
const PLATE_OFFSETS = [5, 9]
const MAP_KEYS = { tile: 8, solid: '#', hazard: '^', platform: '-' }

// Corps du joueur, plus petit que son dessin (8 × 10) pour passer les passages d'une tuile sans accrocher.
const BODY_W = 7
const BODY_H = 10
const START_X = 16
const START_GAP = 10
const RUN_SPEED = 80
const GRAVITY = 540
const JUMP_SPEED = 196
const FALL_MAX = 300
// Tolérance de 150 ms de latence (C11) : un saut demandé juste avant d'atterrir ou juste après le bord compte.
const JUMP_GRACE = 0.12
// Relâcher A tôt coupe le saut : petit saut au tapotement, grand saut à l'appui (C7 : le maintien est voulu).
const JUMP_CUT = 0.45
const STOMP_BOUNCE = 150
// Musique : l'énergie monte de niveau en niveau, à fond devant le mur.
const INTENSITY_BASE = 0.4
const INTENSITY_STEP = 0.15
const PIT_Y = GROUND_ROW * TILE + 4

// Chute : bulle qui rejoint le groupe puis éclate près de lui (P5 : 3 secondes au plus), puis invulnérabilité (E8).
const BUBBLE_SECONDS = 1.6
const BUBBLE_EASE = 6
const INVULN_SECONDS = 1.5
const BLINK_RATE = 8
const SAFE_SEARCH_COLS = 40
// Deux points de retour sont à deux colonnes l'un de l'autre au moins (16 pixels, plus que l'écart du départ) : deux
// joueurs revenus ensemble se distinguent, pseudos compris (B6).
const RESPAWN_STRIDE = 2
const KEEP_AFTER_SECONDS = 0.05

// Plateformes mobiles (niveau 2 et suivants) et patrouilleurs (niveau 3 et suivants).
const MOVER_W = 24
const MOVER_H = 4
const MOVER_SPEED = 40
const ENEMY_W = 8
const ENEMY_H = 8
// Écrasement généreux : retomber dans les 6 pixels du haut du patrouilleur suffit, même un peu de côté.
const STOMP_DEPTH = 6
const ENEMY_SPEED_START = 22
const ENEMY_SPEED_END = 34

// Mur du dernier niveau : il part hors de l'image et accélère (a.ramp) ; on le voit venir (O5, E11).
const WALL_START_X = -48
const WALL_DELAY = 3
const WALL_SPEED_START = 16
const WALL_SPEED_END = 30
const WALL_MARGIN = 32
const WALL_TEXT_SECONDS = 2.5

const POINTS_COIN = 1
const POINTS_STOMP = 2
const POINTS_EXIT = 5
const LIVES_DEFAULT = 3
const LAST_SECONDS = 10
const TELL_SECONDS = 1

// Retours : vibrations (ms), gerbes, secousses (F13 : force 6 réservée aux événements rares).
const RUMBLE_HURT_MS = 250
const RUMBLE_COIN_MS = 40
const BURST_COIN = 6
const BURST_HURT = 14
const BURST_DOOR = 20
const BURST_STOMP = 10
const SHAKE_HURT = 3
const SHAKE_HURT_SECONDS = 0.2
const SHAKE_DOOR = 4
const SHAKE_DOOR_SECONDS = 0.3
// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Dessin : pseudos empilés quand les joueurs se serrent (B6), décor de fond fixe et léger (O3).
const TAG_RISE = 7
const TAG_LINE = 8
const TAG_TRIES = 6
const GLYPH_WIDTH = 6
const SKYLINE_STEP = 24
const SKYLINE_PARALLAX = 0.3
const STAR_COUNT = 18
const HEART_GAP = 9

// Robot : distances de regard (pixels) et approche de la porte (colonnes).
const BOT_LOOK = 6
const BOT_EDGE_LOOK = 10
const BOT_EDGE_STOP = 2
const BOT_BOARD_SLACK = 6
const BOT_ENEMY_LOOK = 30
const BOT_DOOR_COLS = 14
const BOT_DOOR_WAIT = 12
// Portée d'un grand saut en pleine course (temps de vol × vitesse), et points sondés autour du point de chute.
const BOT_JUMP_REACH = (RUN_SPEED * 2 * JUMP_SPEED) / GRAVITY
const BOT_LANDING_PROBES = [-6, 0, 6]
const BOT_HOP_NEAR = 18

const RUNNER = [
  '..####..',
  '.######.',
  '.#wk#wk.',
  '.######.',
  '..####..',
  '.######.',
  '#.####.#',
  '..####..',
  '..#..#..',
  '.##..##.',
]

const PATROLLER = ['..rrrr..', '.rrrrrr.', 'rrwkrwkr', 'rrrrrrrr', 'rorrrror', '.rrrrrr.', '.o.oo.o.', 'o..oo..o']
const HEART = ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..']

// Les quatre niveaux, en colonnes et lignes de tuiles. Chacun apporte son idée (P4) : pics et trous, puis plateformes
// mobiles, puis patrouilleurs, puis le mur qui pousse tout le monde. Trous : [colonne, largeur] ; pics : idem sur le
// sol ; corniches : [colonne, ligne, largeur], traversables par-dessous ; blocs : [colonne, ligne, largeur, hauteur] ;
// pièces : [colonne, ligne, nombre] ; plateformes mobiles : [colonne, largeur du trou qu'elles franchissent].
const LEVELS = [
  {
    len: 210, hint: 'SAUTEZ LES PICS', wall: false, door: 194,
    gaps: [[52, 3], [80, 4], [112, 3], [152, 4]], spikes: [[64, 2], [96, 3], [128, 2], [168, 3]],
    ledges: [[66, 15, 6], [72, 12, 5]], blocks: [[22, 18, 2, 2], [36, 17, 2, 3], [140, 18, 2, 2]],
    coins: [[8, 18, 4], [22, 16, 2], [36, 15, 2], [52, 16, 3], [66, 13, 4], [72, 10, 3], [80, 16, 4], [100, 18, 3],
      [112, 16, 3], [128, 17, 2], [140, 16, 2], [152, 16, 4], [168, 17, 3], [186, 18, 3]],
    movers: [], enemies: [],
  },
  {
    len: 140, hint: 'MONTEZ A BORD', wall: false, door: 124,
    gaps: [[18, 3], [62, 3]], spikes: [[52, 3], [96, 2]],
    ledges: [[54, 14, 6], [100, 13, 5]], blocks: [[88, 18, 2, 2]],
    coins: [[8, 18, 3], [18, 16, 3], [32, 15, 5], [54, 12, 4], [76, 15, 6], [100, 11, 3], [108, 15, 5]],
    movers: [[30, 9], [74, 10], [106, 9]], enemies: [],
  },
  {
    len: 190, hint: 'SAUTEZ DESSUS', wall: false, door: 176,
    gaps: [[42, 4], [84, 4], [140, 3]], spikes: [[64, 2], [110, 3], [160, 2]],
    ledges: [[68, 14, 6], [102, 14, 5]], blocks: [[56, 18, 2, 2], [92, 17, 2, 3], [150, 18, 2, 2]],
    coins: [[8, 18, 3], [28, 17, 4], [42, 16, 4], [68, 12, 4], [84, 16, 4], [102, 12, 3], [120, 17, 5], [140, 16, 3],
      [150, 16, 2], [160, 17, 2], [164, 18, 3]],
    movers: [], enemies: [24, 34, 70, 100, 124],
  },
  {
    len: 170, hint: 'LE MUR ARRIVE', wall: true, door: 156,
    gaps: [[24, 4], [96, 4]], spikes: [[44, 3], [82, 2], [140, 2]],
    ledges: [[84, 14, 5], [138, 14, 5]], blocks: [[70, 18, 2, 2]],
    coins: [[10, 18, 3], [24, 16, 4], [44, 16, 3], [58, 15, 6], [96, 16, 4], [112, 15, 6], [138, 12, 3]],
    movers: [[54, 9], [108, 9]], enemies: [36, 76, 126, 146],
  },
]

function fillTiles(grid, col, row, w, h, ch) {
  for (let r = row; r < row + h; r++) {
    for (let c = col; c < col + w; c++) {
      if (r >= 0 && r < grid.length && c >= 0 && c < grid[r].length) grid[r][c] = ch
    }
  }
}

function emptyGrid(cols) {
  const grid = []
  for (let r = 0; r < MAP_ROWS; r++) grid.push(new Array(cols).fill(' '))
  fillTiles(grid, 0, GROUND_ROW, cols, MAP_ROWS - GROUND_ROW, '#')
  return grid
}

// La porte (une colonne pleine plus haute qu'un saut) n'existe qu'à partir de trois joueurs (P6).
function levelRows(level, withDoor) {
  const grid = emptyGrid(level.len)
  level.gaps.concat(level.movers).forEach(function (g) {
    fillTiles(grid, g[0], GROUND_ROW, g[1], MAP_ROWS - GROUND_ROW, ' ')
  })
  level.spikes.forEach(function (k) {
    fillTiles(grid, k[0], SURFACE_ROW, k[1], 1, '^')
  })
  level.ledges.forEach(function (l) {
    fillTiles(grid, l[0], l[1], l[2], 1, '-')
  })
  level.blocks.forEach(function (b) {
    fillTiles(grid, b[0], b[1], b[2], b[3], '#')
  })
  level.coins.forEach(function (c) {
    fillTiles(grid, c[0], c[1], c[2], 1, 'o')
  })
  if (withDoor) fillTiles(grid, level.door, DOOR_TOP_ROW, 1, SURFACE_ROW - DOOR_TOP_ROW + 1, '#')
  fillTiles(grid, level.len - EXIT_FROM_END, EXIT_TOP_ROW, 1, SURFACE_ROW - EXIT_TOP_ROW + 1, 'E')
  return grid.map(function (row) {
    return row.join('')
  })
}

function levelMovers(level) {
  return level.movers.map(function (m) {
    const x0 = m[0] * TILE
    return { x: x0, y: GROUND_ROW * TILE, x0: x0, x1: (m[0] + m[1]) * TILE - MOVER_W, vx: MOVER_SPEED, dx: 0 }
  })
}

function levelEnemies(level) {
  return level.enemies.map(function (col) {
    return { x: col * TILE, y: GROUND_ROW * TILE - ENEMY_H, vx: -1, alive: true }
  })
}

function currentLevel(s) {
  return LEVELS[s.level]
}

function newRunner() {
  return { x: 0, y: 0, vx: 0, vy: 0, ground: false, grace: 0, buffer: 0, face: 1,
    state: 'run', bubbleT: 0, invuln: 0, safeX: 0, safeY: 0, carried: -1 }
}

function initState(a) {
  return {
    level: 0, lives: a.opt.lives, movers: [], enemies: [], wall: null, door: null, plates: [],
    exitX: 0, levelT: 0, told: false, sfxFrames: [],
    runners: a.players.map(newRunner),
  }
}

// Départs côte à côte, dans l'ordre des identifiants : personne n'est avantagé (B3).
function placeRunners(s, a) {
  a.players.forEach(function (p, i) {
    const r = s.runners[p.id]
    const fresh = newRunner()
    Object.keys(fresh).forEach(function (k) {
      r[k] = fresh[k]
    })
    r.x = START_X + i * START_GAP
    r.y = GROUND_ROW * TILE - BODY_H
    r.safeX = r.x
    r.safeY = r.y
    r.invuln = INVULN_SECONDS
  })
}

function setupStage(s, a) {
  s.level = a.clamp(a.stage - 1, 0, LEVELS.length - 1)
  const level = currentLevel(s)
  const withDoor = a.players.length >= 3
  a.map.load(levelRows(level, withDoor), MAP_KEYS)
  s.lives = a.opt.lives
  s.movers = levelMovers(level)
  s.enemies = levelEnemies(level)
  s.wall = level.wall ? WALL_START_X : null
  s.door = withDoor ? { col: level.door, open: false } : null
  s.plates = withDoor ? PLATE_OFFSETS.map(function (d) {
    return { x: (level.door - d) * TILE, y: GROUND_ROW * TILE - 2, w: TILE * 2, pressed: false }
  }) : []
  s.exitX = (level.len - EXIT_FROM_END) * TILE
  s.levelT = 0
  s.told = false
  s.losing = false
  s.cleared = false
  placeRunners(s, a)
  a.intensity(level.wall ? 1 : INTENSITY_BASE + s.level * INTENSITY_STEP)
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function bodyOf(r) {
  return { x: r.x, y: r.y, w: BODY_W, h: BODY_H }
}

// Une colonne sûre : du sol plein, rien dessus qui blesse, et pas la porte.
function safeColumn(a, col) {
  const x = col * TILE + TILE / 2
  const above = a.map.at(x, SURFACE_ROW * TILE + TILE / 2)
  return a.map.at(x, GROUND_ROW * TILE + TILE / 2) === '#' && above !== '^' && above !== '#'
}

// Première colonne interdite aux retours : la porte tant qu'elle est fermée (P6), sinon le bout de la carte.
function returnLimit(s, a) {
  return s.door !== null && !s.door.open ? s.door.col : a.map.cols
}

// Ancre du retour : le dernier sol sûr du joueur connecté le plus avancé, bulles comprises, la même pour toutes les
// bulles (P5, O4) ; devant le mur s'il y en a un, jamais au-delà d'une porte fermée.
function anchorSpot(s, a, me) {
  let spot = null
  a.players.forEach(function (q) {
    const r = s.runners[q.id]
    if (a.connected(q) && (spot === null || r.safeX > spot.x)) spot = { x: r.safeX, y: r.safeY }
  })
  if (spot === null) spot = { x: s.runners[me.id].safeX, y: s.runners[me.id].safeY }
  if (s.wall === null || spot.x >= s.wall + WALL_MARGIN) return spot
  const from = Math.max(0, Math.floor((s.wall + WALL_MARGIN) / TILE))
  const limit = Math.min(from + SAFE_SEARCH_COLS, returnLimit(s, a))
  for (let col = from; col < limit; col++) {
    if (safeColumn(a, col)) return { x: col * TILE, y: GROUND_ROW * TILE - BODY_H }
  }
  return spot
}

// Ceux qui reviennent (les bulles), dans l'ordre des joueurs : le rang de chacun dans cette liste est unique.
function returners(s, a) {
  return a.players.filter(function (q) {
    return s.runners[q.id].state === 'bubble'
  })
}

// Une colonne libre : personne debout à moins de deux colonnes (un coureur avance encore d'un pixel pendant le pas
// du retour : à une seule colonne, les deux se touchaient), aucun patrouilleur à moins de deux tuiles. En passe
// large, il suffit que personne ne soit debout sur la colonne même : des retours du même pas ne s'y superposent pas.
function columnFree(s, a, col, strict) {
  const x = col * TILE
  const clear = strict ? TILE * RESPAWN_STRIDE : TILE
  return a.players.every(function (q) {
    const r = s.runners[q.id]
    return r.state !== 'run' || Math.abs(r.x - x) >= clear
  }) && (!strict || s.enemies.every(function (e) {
    return Math.abs(e.x - x) >= TILE * 2
  }))
}

// Colonnes de retour, de la plus proche de l'ancre à la plus lointaine : d'abord en arrière (terrain déjà franchi),
// jamais derrière le mur, puis en avant ; dans les deux sens, jamais au-delà d'une porte fermée, et toujours entières
// dans l'image (O4). Passe stricte : colonnes espacées, libres, à WALL_MARGIN du mur. Passe large (strict faux), quand
// l'image n'offre pas assez de place : colonnes voisines, sans personne debout dessus, juste devant le mur.
function returnColumns(s, a, anchor, count, strict) {
  const v = a.view
  const margin = strict ? WALL_MARGIN : TILE
  const wallCol = s.wall === null ? 0 : Math.ceil((s.wall + margin) / TILE)
  const minCol = Math.max(0, Math.ceil(v.x / TILE), wallCol)
  const maxCol = Math.min(returnLimit(s, a) - 1, Math.floor((v.x + v.w - BODY_W) / TILE))
  const start = Math.floor((anchor.x + BODY_W / 2) / TILE)
  const stride = strict ? RESPAWN_STRIDE : 1
  const cols = []
  const take = function (col) {
    const apart = cols.every(function (c) {
      return Math.abs(c - col) >= stride
    })
    if (apart && safeColumn(a, col) && columnFree(s, a, col, strict)) cols.push(col)
  }
  for (let col = Math.min(start, maxCol); col >= minCol && cols.length < count; col--) take(col)
  for (let col = Math.max(start + 1, minCol); col <= maxCol && cols.length < count; col++) take(col)
  return cols
}

// NOTE 2026-11 : tous les joueurs tombés revenaient sur l'ancre, l'un sur l'autre (relevé : deux retours en 1027,150),
// et l'on ne savait plus qui était qui (B6). Chacun revient sur sa propre colonne sûre, selon son rang parmi ceux qui
// reviennent. Relevé suivant (sonde, niveau 4) : le mur collé à la porte fermée ne laissait aucune colonne à
// WALL_MARGIN, et quatre retours tombaient encore sur l'ancre ; la passe large complète la liste. Relecture : les
// bulles visent la même ancre que le retour, bulles comprises, et la même liste de colonnes (passe stricte, puis passe
// large pour ce qui manque), sinon elles se superposent ; la porte fermée borne les retours dans les deux sens, sinon
// le mur collé à la porte renvoyait de l'autre côté, sans les deux dalles (P6). L'ancre ne sert plus que s'il ne reste,
// dans l'image, aucune colonne sûre et libre devant le mur : le groupe est coincé contre la porte fermée, la défaite
// approche.
function safeSpot(s, a, me) {
  const anchor = anchorSpot(s, a, me)
  const back = returners(s, a)
  const rank = Math.max(0, back.findIndex(function (q) {
    return q.id === me.id
  }))
  const cols = returnColumns(s, a, anchor, back.length, true)
  if (cols.length < back.length) {
    returnColumns(s, a, anchor, back.length + cols.length, false).forEach(function (c) {
      if (cols.length < back.length && cols.indexOf(c) < 0) cols.push(c)
    })
  }
  if (cols.length === 0) return anchor
  return { x: cols[Math.min(rank, cols.length - 1)] * TILE, y: GROUND_ROW * TILE - BODY_H }
}

// Une chute coûte une vie commune. La dernière vie perdue, la défaite tombe quand la bulle éclate : on voit
// ce qui s'est passé avant l'écran de fin.
function hurt(s, a, p) {
  const r = s.runners[p.id]
  if (r.state !== 'run' || r.invuln > 0) return
  a.burst(r.x + BODY_W / 2, r.y + BODY_H / 2, p.color, BURST_HURT)
  a.shake(SHAKE_HURT, SHAKE_HURT_SECONDS)
  a.rumble(p, RUMBLE_HURT_MS)
  playSfx(s, a, 'hit')
  r.state = 'bubble'
  r.bubbleT = BUBBLE_SECONDS
  r.vx = 0
  r.vy = 0
  r.carried = -1
  if (s.lives > 0) s.lives -= 1
  if (s.lives === 0) s.losing = true
}

function respawn(s, a, p) {
  const r = s.runners[p.id]
  const spot = safeSpot(s, a, p)
  r.state = 'run'
  r.x = spot.x
  r.y = spot.y
  r.invuln = INVULN_SECONDS
  a.burst(r.x + BODY_W / 2, r.y + BODY_H / 2, 'white', BURST_COIN)
}

// La bulle glisse vers le point de retour ; un joueur déconnecté y reste et suit le groupe sans le gêner (B7).
function updateBubble(s, a, p) {
  const r = s.runners[p.id]
  const spot = safeSpot(s, a, p)
  const k = Math.min(1, BUBBLE_EASE * a.dt)
  r.x += (spot.x - r.x) * k
  r.y += (spot.y - TILE * 2 - r.y) * k
  if (!a.connected(p)) return
  r.bubbleT -= a.dt
  if (r.bubbleT > 0) return
  if (s.losing) a.lose()
  else respawn(s, a, p)
}

function takeCoin(s, a, p, x, y) {
  if (a.map.at(x, y) !== 'o') return
  a.map.set(Math.floor(x / TILE), Math.floor(y / TILE), ' ')
  a.addScore(p, POINTS_COIN)
  a.burst(x, y, 'yellow', BURST_COIN)
  a.popup(x, y - TILE, '+1', 'yellow')
  a.rumble(p, RUMBLE_COIN_MS)
  playSfx(s, a, 'coin')
}

function landOnMovers(s, r, prevBottom) {
  r.carried = -1
  s.movers.forEach(function (m, i) {
    const overlap = r.x + BODY_W > m.x && r.x < m.x + MOVER_W
    if (r.vy >= 0 && overlap && prevBottom <= m.y + 1 && r.y + BODY_H >= m.y) {
      r.y = m.y - BODY_H
      r.vy = 0
      r.ground = true
      r.carried = i
    }
  })
}

function jumpControl(s, a, p, r) {
  if (a.pressed(p, 'a')) r.buffer = JUMP_GRACE
  r.buffer -= a.dt
  r.grace = r.ground ? JUMP_GRACE : r.grace - a.dt
  if (r.buffer > 0 && r.grace > 0) {
    r.vy = -JUMP_SPEED
    r.buffer = 0
    r.grace = 0
    playSfx(s, a, 'jump')
  }
  if (a.released(p, 'a') && r.vy < 0) r.vy *= JUMP_CUT
}

function moveRunner(s, a, p, r) {
  const carry = r.carried >= 0 && s.movers[r.carried] ? s.movers[r.carried].dx : 0
  const prevBottom = r.y + BODY_H
  const body = bodyOf(r)
  const res = a.map.move(body, r.vx * a.dt + carry, r.vy * a.dt)
  r.x = body.x
  r.y = body.y
  if (res.hitY) r.vy = 0
  r.ground = res.ground
  landOnMovers(s, r, prevBottom)
  if (res.ground && r.carried < 0 && safeColumn(a, Math.floor((r.x + BODY_W / 2) / TILE))) {
    r.safeX = r.x
    r.safeY = r.y
  }
  return res
}

function updateRunner(s, a, p) {
  const r = s.runners[p.id]
  if (r.state === 'run' && !a.connected(p)) {
    r.state = 'bubble'
    r.bubbleT = BUBBLE_SECONDS
  }
  if (r.state === 'bubble') {
    updateBubble(s, a, p)
  } else {
    r.invuln = Math.max(0, r.invuln - a.dt)
    const x = a.input(p).x
    r.vx = x * RUN_SPEED
    if (x !== 0) r.face = x > 0 ? 1 : -1
    jumpControl(s, a, p, r)
    r.vy = Math.min(FALL_MAX, r.vy + GRAVITY * a.dt)
    const res = moveRunner(s, a, p, r)
    takeCoin(s, a, p, r.x + BODY_W / 2, r.y + 2)
    takeCoin(s, a, p, r.x + BODY_W / 2, r.y + BODY_H - 2)
    if (res.hazard || r.y > PIT_Y) hurt(s, a, p)
  }
  // NOTE 2026-11 : au premier pas d'un niveau, le cadre est encore celui du niveau précédent (la caméra ne saute sur
  // le groupe qu'après le premier a.track) ; a.keep y aurait projeté tout le monde à l'autre bout de la carte.
  if (s.levelT > KEEP_AFTER_SECONDS) {
    const body = bodyOf(r)
    a.keep(p, body)
    r.x = body.x
    r.y = body.y
  }
  a.track(p, r.x + BODY_W / 2, r.y + BODY_H / 2)
}

function updateMovers(s, a) {
  s.movers.forEach(function (m) {
    const old = m.x
    m.x = a.clamp(m.x + m.vx * a.dt, m.x0, m.x1)
    if (m.x <= m.x0) m.vx = MOVER_SPEED
    if (m.x >= m.x1) m.vx = -MOVER_SPEED
    m.dx = m.x - old
  })
}

// Le patrouilleur fait demi-tour au bord du vide, devant un mur ou des pics ; on l'écrase en lui sautant dessus.
function enemyTurns(a, e) {
  const front = e.vx < 0 ? e.x - 1 : e.x + ENEMY_W + 1
  const below = a.map.at(front, e.y + ENEMY_H + 2)
  const ahead = a.map.at(front, e.y + ENEMY_H - 2)
  return below !== '#' || ahead === '#' || ahead === '^'
}

function stompOrHurt(s, a, p, e) {
  const r = s.runners[p.id]
  if (r.state !== 'run' || !a.hit(bodyOf(r), { x: e.x, y: e.y, w: ENEMY_W, h: ENEMY_H })) return
  if (r.vy > 0 && r.y + BODY_H - e.y < STOMP_DEPTH) {
    e.alive = false
    r.vy = -STOMP_BOUNCE
    a.addScore(p, POINTS_STOMP)
    a.burst(e.x + ENEMY_W / 2, e.y + ENEMY_H / 2, 'orange', BURST_STOMP)
    a.popup(e.x + ENEMY_W / 2, e.y - 2, '+2', 'yellow')
    playSfx(s, a, 'bounce')
    return
  }
  hurt(s, a, p)
}

function updateEnemies(s, a) {
  const speed = a.ramp(ENEMY_SPEED_START, ENEMY_SPEED_END)
  s.enemies.forEach(function (e) {
    if (!e.alive) return
    if (enemyTurns(a, e)) e.vx = -e.vx
    else e.x += e.vx * speed * a.dt
    a.players.forEach(function (p) {
      stompOrHurt(s, a, p, e)
    })
  })
  s.enemies = s.enemies.filter(function (e) {
    return e.alive
  })
}

function updateWall(s, a) {
  if (s.wall === null || s.levelT < WALL_DELAY) return
  s.wall += a.ramp(WALL_SPEED_START, WALL_SPEED_END) * a.dt
  a.players.forEach(function (p) {
    if (s.runners[p.id].x < s.wall) hurt(s, a, p)
  })
}

// La porte s'ouvre pour de bon quand deux joueurs tiennent les deux dalles en même temps (P6).
function updateDoor(s, a) {
  if (s.door === null || s.door.open) return
  s.plates.forEach(function (pl) {
    pl.pressed = a.players.some(function (p) {
      const r = s.runners[p.id]
      const cx = r.x + BODY_W / 2
      return r.state === 'run' && r.ground && cx >= pl.x && cx <= pl.x + pl.w
    })
  })
  if (!s.plates.every(function (pl) { return pl.pressed })) return
  s.door.open = true
  for (let row = DOOR_TOP_ROW; row <= SURFACE_ROW; row++) a.map.set(s.door.col, row, ' ')
  const x = s.door.col * TILE + TILE / 2
  a.burst(x, SURFACE_ROW * TILE, 'white', BURST_DOOR)
  a.shake(SHAKE_DOOR, SHAKE_DOOR_SECONDS)
  a.popup(x, DOOR_TOP_ROW * TILE, 'OUVERT !', 'white')
  playSfx(s, a, 'power')
}

// Le niveau est gagné quand tous les joueurs présents ont passé la sortie ; un déconnecté ne bloque rien (B7).
function updateExit(s, a) {
  if (s.cleared || s.losing) return
  const present = a.players.filter(function (p) {
    return a.connected(p)
  })
  if (present.length === 0) return
  const all = present.every(function (p) {
    const r = s.runners[p.id]
    return r.state === 'run' && r.x >= s.exitX - TILE
  })
  if (!all) return
  s.cleared = true
  present.forEach(function (p) {
    const r = s.runners[p.id]
    a.addScore(p, POINTS_EXIT)
    a.popup(r.x + BODY_W / 2, r.y - TILE, '+5', 'yellow')
  })
  playSfx(s, a, 'power')
  a.nextStage()
}

function tellStage(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, s.level === 0 ? 'A = SAUTER' : currentLevel(s).hint)
  })
}

function updateGame(s, a) {
  s.levelT += a.dt
  if (s.levelT >= TELL_SECONDS) tellStage(s, a)
  updateMovers(s, a)
  updateEnemies(s, a)
  updateWall(s, a)
  a.players.forEach(function (p) {
    updateRunner(s, a, p)
  })
  updateDoor(s, a)
  updateExit(s, a)
}

// Fond fixe : étoiles et immeubles qui défilent plus lentement que le monde, en peu de primitives (O3).
function drawBackdrop(s, g, a) {
  g.fixed(true)
  for (let i = 0; i < STAR_COUNT; i++) g.rect((i * 73) % a.W, a.top + ((i * 37) % 60), 1, 1, 'gray')
  const shift = a.view.x * SKYLINE_PARALLAX
  const first = Math.floor(shift / SKYLINE_STEP)
  for (let i = 0; i <= a.W / SKYLINE_STEP + 1; i++) {
    const h = 24 + (((first + i) * 37) % 5) * 9
    const x = Math.round((first + i) * SKYLINE_STEP - shift)
    g.rect(x, a.H - h - 18, SKYLINE_STEP - 4, h + 18, 'panel')
    g.rect(x + 4, a.H - h - 12, 2, 2, 'blue')
  }
  g.fixed(false)
}

function drawTile(g, a, ch, x, y, size) {
  if (ch === '#') {
    // NOTE 2026-11 : le sol était 'panel' comme les immeubles du fond : sur un téléviseur, on ne voyait plus où marcher.
    // 'gray' n'est la couleur d'aucun joueur et se détache du fond dans les dix styles ; le dessus est souligné en clair.
    g.rect(x, y, size, size, 'gray')
    if (a.map.at(x + 1, y - 1) !== '#') g.rect(x, y, size, 2, 'white')
  } else if (ch === '^') {
    g.poly([[x, y + size], [x + size / 2, y + 1], [x + size, y + size]], 'red')
  } else if (ch === '-') {
    g.rect(x, y, size, 2, 'white')
  } else if (ch === 'o') {
    g.circle(x + size / 2, y + size / 2, 3, 'yellow')
  } else if (ch === 'E') {
    g.rect(x + 3, y, 2, size, 'white')
  }
}

// Un texte posé dans le monde ne s'écrit que s'il tient entier dans le cadre visible (G2).
function worldText(g, a, str, x, y, color) {
  const half = (str.length * GLYPH_WIDTH) / 2
  if (x - half < a.view.x + 2 || x + half > a.view.x + a.view.w - 2) return
  g.text(str, Math.round(x), y, color, { align: 'center' })
}

function drawLevel(s, g, a) {
  g.tiles(function (ch, x, y, size) {
    drawTile(g, a, ch, x, y, size)
  })
  const gateX = s.exitX + TILE / 2
  worldText(g, a, String(a.opt.lieu), gateX, EXIT_TOP_ROW * TILE - 18, 'white')
  worldText(g, a, 'SORTIE', gateX, EXIT_TOP_ROW * TILE - 9, 'blue')
  s.movers.forEach(function (m) {
    g.rect(Math.round(m.x), m.y, MOVER_W, MOVER_H, 'blue')
    g.rect(Math.round(m.x), m.y, MOVER_W, 1, 'white')
  })
  s.plates.forEach(function (pl) {
    g.rect(pl.x, pl.y, pl.w, 2, pl.pressed ? 'white' : 'blue')
  })
  if (s.door !== null && !s.door.open) {
    const dx = s.door.col * TILE
    g.rect(dx, DOOR_TOP_ROW * TILE, TILE, (SURFACE_ROW - DOOR_TOP_ROW + 1) * TILE, 'purple')
    worldText(g, a, 'A DEUX !', dx + TILE / 2, DOOR_TOP_ROW * TILE - 10, 'white')
  }
  s.enemies.forEach(function (e) {
    g.sprite(PATROLLER, Math.round(e.x), Math.round(e.y), { flipX: e.vx > 0 })
  })
}

// Le mur se voit avant d'arriver : un liseré orange au bord gauche dès qu'il approche du cadre (O5).
function drawWall(s, g, a) {
  if (s.wall === null) return
  const v = a.view
  if (s.wall > v.x) {
    g.alpha(0.55)
    g.rect(v.x, v.y, s.wall - v.x, v.h, 'red')
    g.alpha(1)
    g.rect(Math.round(s.wall) - 2, v.y, 2, v.h, 'orange')
  } else if (s.wall > v.x - WALL_MARGIN * 3) {
    g.rect(v.x, v.y, 2, v.h, 'orange')
  }
}

function drawRunner(s, g, a, p) {
  const r = s.runners[p.id]
  const x = Math.round(r.x - 0.5)
  const y = Math.round(r.y)
  if (r.state === 'bubble') {
    g.alpha(0.6)
    g.sprite(RUNNER, x, y, { color: p.color, flipX: r.face < 0 })
    g.alpha(1)
    g.ring(x + 4, y + 5, 8, a.connected(p) ? 'white' : 'gray')
    return
  }
  if (r.invuln > 0 && Math.floor(a.t * BLINK_RATE) % 2 === 1) return
  g.sprite(RUNNER, x, y, { color: p.color, flipX: r.face < 0 })
}

function tagWidth(p) {
  return p.name.length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Les pseudos montent d'un cran quand le groupe se serre : à 6 joueurs collés, tous restent lisibles (B6).
function drawTags(s, g, a) {
  const placed = []
  a.players.forEach(function (p) {
    const r = s.runners[p.id]
    const x = Math.round(r.x + BODY_W / 2)
    let y = Math.round(r.y) - TAG_RISE
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    y = Math.max(a.view.y + 5, y)
    placed.push({ p: p, x: x, y: y })
    g.tag(p, x, y)
  })
}

// Bandeau du jeu, en coordonnées d'écran : vies communes, consigne du niveau, alerte des dernières secondes (D7).
function drawHud(s, g, a) {
  g.fixed(true)
  for (let i = 0; i < s.lives; i++) g.sprite(HEART, 4 + i * HEART_GAP, a.top + 3)
  if (s.levelT < WALL_TEXT_SECONDS) {
    g.glow(true)
    g.text(currentLevel(s).hint, a.W / 2, a.top + 24, 'white', { align: 'center', size: 2 })
    g.glow(false)
  }
  if (a.timeLeft < LAST_SECONDS) g.text('VITE !', a.W / 2, a.top + 6, 'orange', { align: 'center' })
  g.fixed(false)
}

function drawGame(s, g, a) {
  g.clear('bg')
  drawBackdrop(s, g, a)
  drawLevel(s, g, a)
  a.players.forEach(function (p) {
    drawRunner(s, g, a, p)
  })
  drawWall(s, g, a)
  drawTags(s, g, a)
  drawHud(s, g, a)
}

// Robot : il court vers la sortie et saute devant un trou, des pics, un bloc ou un patrouilleur ; il attend la
// plateforme mobile au bord du vide et prend une dalle libre devant la porte. Il garde A tant qu'il monte.
function plateOf(s, q) {
  const o = s.runners[q.id]
  const cx = o.x + BODY_W / 2
  if (o.state !== 'run') return -1
  return s.plates.findIndex(function (pl) {
    return cx >= pl.x && cx <= pl.x + pl.w
  })
}

// Partage des dalles par ordre des joueurs : deux robots identiques ne visent jamais la même dalle.
function botDoorTarget(s, a, me, r) {
  if (s.door === null || s.door.open || r.x < (s.door.col - BOT_DOOR_COLS) * TILE) return null
  const holders = s.plates.map(function () { return -1 })
  a.players.forEach(function (q) {
    const k = plateOf(s, q)
    if (k >= 0 && holders[k] < 0) holders[k] = q.id
  })
  const mine = holders.indexOf(me.id)
  if (mine >= 0) return s.plates[mine].x + s.plates[mine].w / 2
  const free = s.plates.filter(function (pl, k) {
    return holders[k] < 0
  })
  const waiting = a.players.filter(function (q) {
    return holders.indexOf(q.id) < 0 && s.runners[q.id].state === 'run'
  })
  const rank = waiting.findIndex(function (q) {
    return q.id === me.id
  })
  if (rank >= 0 && rank < free.length) return free[rank].x + free[rank].w / 2
  return s.door.col * TILE - BOT_DOOR_WAIT
}

function botMoverMove(s, r) {
  if (r.carried >= 0) {
    const m = s.movers[r.carried]
    return m && m.x >= m.x1 - 1 ? 1 : 0
  }
  const front = r.x + BODY_W
  const waiting = s.movers.find(function (m) {
    return m.x0 - front >= 0 && m.x0 - front < BOT_EDGE_LOOK
  })
  if (!waiting) return null
  if (waiting.x0 - front > BOT_EDGE_STOP) return 1
  return waiting.x <= waiting.x0 + BOT_BOARD_SLACK ? 1 : 0
}

function botWantsJump(s, a, r) {
  const fx = r.x + BODY_W + BOT_LOOK
  const below = a.map.at(fx, r.y + BODY_H + 2)
  const feet = a.map.at(fx, r.y + BODY_H - 2)
  const onMover = s.movers.some(function (m) {
    return fx >= m.x && fx <= m.x + MOVER_W
  })
  return feet === '^' || feet === '#' || (below !== '#' && below !== '-' && !onMover)
}

function botEnemyAhead(s, r) {
  const fx = r.x + BODY_W + BOT_LOOK
  return s.enemies.some(function (e) {
    return e.x - fx >= -2 && e.x - fx < BOT_ENEMY_LOOK && Math.abs(e.y - r.y) < BODY_H
  })
}

// Le robot prudent ne saute un patrouilleur que s'il retombe sur du sol sans pics ; sinon il recule et attend que
// le patrouilleur s'éloigne du vide (un patrouilleur collé à un trou ne se saute pas d'un seul bond).
function botLandingSafe(a, r) {
  return BOT_LANDING_PROBES.every(function (d) {
    const x = r.x + BODY_W / 2 + BOT_JUMP_REACH + d
    return a.map.at(x, GROUND_ROW * TILE + TILE / 2) === '#' && a.map.at(x, SURFACE_ROW * TILE + TILE / 2) !== '^'
  })
}

function botInput(s, p, a) {
  const r = s.runners[p.id]
  if (r.state !== 'run') return { x: 0, a: false }
  const held = !r.ground && r.vy < 0
  const plate = botDoorTarget(s, a, p, r)
  if (plate !== null) {
    // Sur sa dalle, le robot saute sur place quand un patrouilleur arrive, d'un côté comme de l'autre.
    const dx = plate - (r.x + BODY_W / 2)
    const hop = r.ground && s.enemies.some(function (e) {
      return Math.abs(e.x + ENEMY_W / 2 - (r.x + BODY_W / 2)) < BOT_HOP_NEAR && Math.abs(e.y - r.y) < BODY_H
    })
    return { x: Math.abs(dx) < 2 ? 0 : (dx > 0 ? 1 : -1), a: hop || held }
  }
  if (r.x >= s.exitX + TILE) return { x: 0, a: false }
  const ride = r.ground ? botMoverMove(s, r) : null
  if (ride !== null) return { x: ride, a: held }
  if (!r.ground) return { x: 1, a: held }
  if (botEnemyAhead(s, r)) return botLandingSafe(a, r) ? { x: 1, a: true } : { x: -1, a: false }
  return { x: 1, a: botWantsJump(s, a, r) }
}

Arcadian.game({
  title: 'Évasion Néon',
  tagline: 'Passe les quatre niveaux avec ta bande : tout le monde doit sortir',
  players: { min: 1, max: 6 },
  controls: 'lr+a',
  duration: 600,
  genre: ['cooperation', 'course'],
  tags: ['plateforme', 'aventure', 'evasion', 'pieces', 'niveaux'],
  mode: 'realtime',
  // NOTE 2026-11 : fiche du jeu entre deux parties (SPEC §18). A sert à sauter à tous les niveaux (les a.tell suivants
  // annoncent le piège du niveau, pas le bouton) et sa légende redit le 'A = SAUTER' du premier (C5) ; le maintien
  // de A règle la hauteur (JUMP_CUT). Les vies sont communes et remises à chaque niveau (setupStage).
  howto: {
    aim: 'Rejoins la sortie avec tout le monde, sans épuiser les vies',
    pad: { lr: 'Courir', a: 'Sauter' },
    tips: [
      'Reste appuyé sur A pour sauter plus haut',
      'Si tu tombes ou touches un piège, la bande perd une vie',
    ],
  },
  format: 'adventure',
  goal: 'coop',
  stages: 4,
  world: { w: 1040, h: 184 },
  camera: 'group',
  style: 'synthwave',
  music: 'aventure',
  options: {
    lieu: { label: 'Nom du lieu', type: 'text', max: 12, default: 'ARCADIAN' },
    lives: { label: 'Vies par niveau', type: 'range', min: 1, max: 5, default: 3 },
  },

  init(a) {
    return initState(a)
  },
  stage(s, a) {
    setupStage(s, a)
  },
  update(s, a) {
    updateGame(s, a)
  },
  draw(s, g, a) {
    drawGame(s, g, a)
  },
  bot(s, p, a) {
    return botInput(s, p, a)
  },
})
