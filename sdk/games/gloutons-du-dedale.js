// Gloutons du Dédale : jeu officiel Arcadian, labyrinthe à poursuite de 2 à 8 joueurs.
// Rôle : chaque glouton croque les graines d'un potager aux haies en dédale, tiré au sort, sous l'œil de trois épouvantails ; un piment retourne la chasse.
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à L) ; le pseudo suit chaque glouton toute la manche (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans s ; hasard par a.rand() ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/gloutons-du-dedale.js ; node scripts/make-shots.js gloutons-du-dedale ; scripts/test-sdk.js.

// Grille de 39 x 19 cases de 8 px : couloirs d'une case entre des piliers, symétrique gauche-droite (B3).
const CELL = 8
const COLS = 39
const ROWS = 19
const HALF = 19
const FIELD_X = 4
const FIELD_Y = 21
const DEN_X = 19
const DEN_Y = 9

// Tracés : la moitié gauche du réseau (colonnes 0 à 19), rangées 1 à 9 ; le bas reflète le haut.
// closed[k] liste les passages fermés de la rangée k + 1 ; tunnels, les rangées ouvertes d'un bord à l'autre.
const LAYOUTS = [
  { tunnels: [7], vTunnel: false, closed: [[10], [3, 7, 13, 17], [4, 16], [1, 5, 9, 15, 19], [8, 12], [3, 11, 17], [6, 14], [7, 11, 19], [4, 16]] },
  { tunnels: [5], vTunnel: true, closed: [[6, 14], [3, 9, 11], [2, 10, 18], [5, 7, 13, 15], [4, 16], [1, 9, 11, 19], [8, 12], [5, 7, 15], [2, 10]] },
  { tunnels: [3, 9], vTunnel: false, closed: [[4, 12], [7, 9, 15], [6, 14], [1, 3, 11, 17, 19], [10], [5, 7, 13, 15], [2, 18], [9, 11], [6, 14]] },
]

// Départs : coins et milieux des bords, attribués au sort (B3).
const SPAWNS = [[1, 1], [37, 17], [37, 1], [1, 17], [19, 1], [19, 17], [1, 9], [37, 9]]

// Vitesses en cases par seconde ; l'option « Vitesse » ajoute un palier par niveau.
const PLAYER_SPEED = 4.3
const PLAYER_SPEED_STEP = 0.35
const WATCH_RATIO = [0.97, 0.86, 0.92]
const WATCH_LEVEL_UP = 0.07
const WATCH_LEVEL_MAX = 4
const WATCH_FINALE_UP = 0.08
const WATCH_SCARED_RATIO = 0.55
const WATCH_RELEASE = [1.5, 3.5, 5.5, 7.5]
const WATCH_STUN = 3
const WATCH_WARN = 0.6
// Le rôdeur change de coin toutes les 5 s et ne chasse qu'à 6 cases ; l'embusqué vise 4 cases devant le meneur.
const ROAM_SECONDS = 5
const ROAM_CHASE = 6
const AMBUSH_AHEAD = 4
const FLEE_RANGE = 8
// Un virage demandé juste après le centre d'une case s'y applique encore : le glouton répond vite (C9).
const TURN_GRACE = 0.3
const HIT_RANGE = 0.6
const BUMP_RANGE = 0.75

const SEED_POINTS = 1
const GOLD_POINTS = 2
const STUN_POINTS = 5
const CATCH_DROP = 15
// Attrapé, on lâche un quart de ses graines, 15 au plus : le meneur souffre, le dernier garde de quoi revenir (E6).
// NOTE 2026-11 : 8 au plus pesait trop peu face aux 400 points d'une manche à 2 avec le dédale en or.
const CATCH_SHARE = 0.25
const BUMP_DROP = 10
const DROP_REACH = 4
// Le dédale se remplit quand il ne reste presque rien : on ne court pas 20 s après la dernière graine.
const REFILL_AT = 8
// À partir de 6 gloutons, un gardien de plus garde le dédale tendu (B10).
const CROWD_PLAYERS = 6
const INVULN_SECONDS = 1.5
const BUMP_IMMUNE = 1.5
const PIMENT_FIRST = 9
const PIMENT_EVERY = 12
const PIMENT_LIFE = 9
const PIMENT_SECONDS = 5
const PIMENT_WARN = 1.5
const PIMENT_FAR = 6
const PIMENT_SPEED_UP = 1.1
const PIMENT_TRIES = 50
const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const BANNER_SECONDS = 2
const PLACE_MAX_CHARS = 12
const TAG_GAP = 8
const TAG_HALF_WIDTH = 38
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
// Potager : terre brune sous les allées, haies pleines d'un vert plus sourd, crête claire et pied à l'ombre.
// NOTE 2026-11 : les haies restent en dessous du vert vif pour ne jamais prendre la couleur d'un joueur (B5).
const SOIL_ALPHA = 0.34
const HEDGE_ALPHA = 0.3
const HEDGE_TOP_ALPHA = 0.8
const HEDGE_FOOT_ALPHA = 0.45
const HEDGE_TOP = 2
const UPSET_BLINK = 6
const SPRITE_CELLS = 16

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
const CORNERS = [[1, 1], [37, 1], [1, 17], [37, 17]]

// Gloutons : bestioles à grandes oreilles, deux images par direction (pattes alternées) ; les pupilles
// regardent où l'on va ; la gauche s'obtient par flipX.
const G_RIGHT = [
  ['.#..#...', '.##.##..', '.######.', '##wk#wk#', '########', '######k#', '.######.', '.#..#...'],
  ['.#..#...', '.##.##..', '.######.', '##wk#wk#', '########', '######k#', '.######.', '..#..#..'],
]
const G_UP = [
  ['.#....#.', '.##..##.', '.#k##k#.', '##w##w##', '########', '########', '.######.', '.#....#.'],
  ['.#....#.', '.##..##.', '.#k##k#.', '##w##w##', '########', '########', '.######.', '..#..#..'],
]
const G_DOWN = [
  ['.#....#.', '.##..##.', '.######.', '##w##w##', '##k##k##', '###kk###', '.######.', '.#....#.'],
  ['.#....#.', '.##..##.', '.######.', '##w##w##', '##k##k##', '###kk###', '.######.', '..#..#..'],
]
// Les trois gardiens du potager, des épouvantails plantés sur leur piquet : chapeau plat du fonceur,
// chapeau pointu du rôdeur, pot retourné de l'embusqué.
const W_SPRITES = [
  ['..####..', '########', '.#w##w#.', '.#k##k#.', '########', '.######.', '.######.', '...##...'],
  ['...##...', '..####..', '########', '.wk##wk.', '.######.', '########', '.######.', '...##...'],
  ['.######.', '.######.', '.wk##wk.', '.######.', '########', '#.####.#', '..####..', '...##...'],
]
// Étourdi ou effrayé, un gardien se retrouve cul par-dessus tête, gris et clignotant.
const W_UPSET = W_SPRITES.map(function (rows) {
  return rows.slice().reverse()
})
const W_COLORS = ['red', 'orange', 'red']
// Ce qui se ramasse : trois graines en grappe (pointe en haut ou en bas), puis la courge d'or du dernier tiers.
const SEEDS = [['.y.', 'y.y'], ['y.y', '.y.']]
const SQUASH = ['..g..', '.gg..', '.yyy.', 'ywyyy', 'yyyyy', '.yyy.']
const CHILI = ['....y..', '...y...', '..ggg..', '.ggggg.', 'gggggg.', 'ggggg..', '.ggg...']

function wrapX(x) {
  return (x + COLS) % COLS
}

function wrapY(y) {
  return (y + ROWS) % ROWS
}

function isOpenCell(lay, x, r) {
  const half = r <= DEN_Y ? r : ROWS - 1 - r
  const c = x <= HALF ? x : COLS - 1 - x
  if (r === 0 || r === ROWS - 1) return lay.vTunnel && c === HALF
  if (c === 0) return r % 2 === 1 && lay.tunnels.indexOf(half) >= 0
  const closed = lay.closed[half - 1]
  if (r % 2 === 1) return c % 2 === 1 || closed.indexOf(c) < 0
  return c % 2 === 1 && closed.indexOf(c) < 0
}

// Cellules : 0 haie, 1 allée vide, 2 graines, 3 courge d'or.
function buildGrid(lay) {
  const grid = []
  for (let r = 0; r < ROWS; r++) {
    const row = []
    for (let x = 0; x < COLS; x++) row.push(isOpenCell(lay, x, r) ? 1 : 0)
    grid.push(row)
  }
  return grid
}

// Clé numérique d'une case pour les tables de parcours.
function cellKey(x, y) {
  return y * COLS + x
}

function open(s, x, y) {
  return s.grid[wrapY(y)][wrapX(x)] > 0
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

// Position continue d'un mobile en cases, sans repli : sert au dessin et aux contacts.
function posOf(m) {
  return { x: m.cx + m.dx * m.prog, y: m.cy + m.dy * m.prog }
}

function wrapDelta(d, size) {
  if (d > size / 2) return d - size
  if (d < -size / 2) return d + size
  return d
}

function gap(m1, m2) {
  const p1 = posOf(m1)
  const p2 = posOf(m2)
  return Math.abs(wrapDelta(p1.x - p2.x, COLS)) + Math.abs(wrapDelta(p1.y - p2.y, ROWS))
}

function cellGap(x1, y1, x2, y2) {
  return Math.abs(wrapDelta(x1 - x2, COLS)) + Math.abs(wrapDelta(y1 - y2, ROWS))
}

function fillCrops(s) {
  const kind = s.finale ? 3 : 2
  let n = 0
  for (let r = 0; r < ROWS; r++) {
    for (let x = 0; x < COLS; x++) {
      if (s.grid[r][x] === 0 || (x === DEN_X && r === DEN_Y)) continue
      s.grid[r][x] = kind
      n++
    }
  }
  s.left = n
}

function makeGlouton(spawn) {
  return { cx: spawn[0], cy: spawn[1], dx: 0, dy: 0, prog: 0, wx: 0, wy: 0, inX: 0, inY: 0, home: spawn, face: 1, inv: 0, power: 0, immune: 0, eatT: 0 }
}

function makeWatcher(kind, k) {
  return { kind: kind, cx: DEN_X, cy: DEN_Y, dx: 0, dy: 0, prog: 0, wait: WATCH_RELEASE[k], scared: false, roam: k % CORNERS.length, roamT: ROAM_SECONDS }
}

const WATCH_KINDS = [0, 1, 2, 1]

function initState(a) {
  const layout = a.randInt(0, LAYOUTS.length - 1)
  const spots = a.shuffle(SPAWNS.slice(0, Math.max(2, a.players.length)))
  const watchers = []
  const count = Math.min(WATCH_KINDS.length, a.opt.watchers + (a.players.length >= CROWD_PLAYERS ? 1 : 0))
  for (let k = 0; k < count; k++) watchers.push(makeWatcher(WATCH_KINDS[k], k))
  const s = {
    layout: layout, grid: buildGrid(LAYOUTS[layout]), left: 0, finale: false, level: 0,
    gloutons: a.players.map(function (p) {
      return makeGlouton([spots[p.id][0], spots[p.id][1]])
    }),
    watchers: watchers, piments: [], pimentT: PIMENT_FIRST, banner: '', bannerT: 0,
    sfxFrames: [], told: false, lastTick: -1,
  }
  fillCrops(s)
  return s
}

function showBanner(s, text) {
  s.banner = text
  s.bannerT = BANNER_SECONDS
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'CROIX = DIRIGER')
  })
}

// Dernier tiers : le potager se couvre de courges d'or, qui valent double (D6) ; dix dernières secondes au bip (D7).
// Le remplissage relance aussi la partie à 2, où le dédale ne se vide presque jamais avant la fin.
function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    fillCrops(s)
    showBanner(s, 'COURGES EN OR : DOUBLE !')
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

// Labyrinthe vide : il se remplit et les gardiens prennent un palier de vitesse.
function refill(s, a) {
  s.level = Math.min(WATCH_LEVEL_MAX, s.level + 1)
  fillCrops(s)
  showBanner(s, 'GARDIENS PLUS RAPIDES')
  playSfx(s, a, 'power')
  a.shake(2, 0.3)
}

function eatAt(s, a, id) {
  const gl = s.gloutons[id]
  const v = s.grid[gl.cy][gl.cx]
  if (v < 2) return
  s.grid[gl.cy][gl.cx] = 1
  s.left -= 1
  gl.eatT = 0.15
  a.addScore(id, v === 3 ? GOLD_POINTS : SEED_POINTS)
  playSfx(s, a, 'coin')
  if (v === 3) a.burst(FIELD_X + gl.cx * CELL + CELL / 2, FIELD_Y + gl.cy * CELL + CELL / 2, 'yellow', 3)
  if (s.left <= REFILL_AT) refill(s, a)
}

function axis(v) {
  return v > 0 ? 1 : v < 0 ? -1 : 0
}

// Le virage voulu reste en mémoire jusqu'au prochain carrefour ; une diagonale prend l'axe qui fait tourner.
function readInput(a, p, gl) {
  const input = a.input(p)
  const x = axis(input.x)
  const y = axis(input.y)
  if (x === gl.inX && y === gl.inY) return
  gl.inX = x
  gl.inY = y
  if (x === 0 && y === 0) return
  if (x !== 0 && y !== 0) {
    gl.wx = gl.dx !== 0 ? 0 : x
    gl.wy = gl.dx !== 0 ? y : 0
  } else {
    gl.wx = x
    gl.wy = y
  }
}

// Avance un mobile de dist cases ; onCenter choisit la suite à chaque centre de case franchi.
function moveAlong(m, dist, onCenter) {
  let left = dist
  let guard = 0
  while (left > 0 && guard < 4 && (m.dx !== 0 || m.dy !== 0)) {
    guard += 1
    const step = Math.min(left, 1 - m.prog)
    m.prog += step
    left -= step
    if (m.prog >= 1 - 1e-6) {
      m.cx = wrapX(m.cx + m.dx)
      m.cy = wrapY(m.cy + m.dy)
      m.prog = 0
      onCenter(m)
    }
  }
}

// Demi-tour immédiat, même entre deux cases : la case visée devient la case de départ.
function reverse(m) {
  if (m.prog > 0) {
    m.cx = wrapX(m.cx + m.dx)
    m.cy = wrapY(m.cy + m.dy)
    m.prog = 1 - m.prog
  }
  m.dx = -m.dx
  m.dy = -m.dy
}

function pixelOf(x, y) {
  return { x: FIELD_X + x * CELL + CELL / 2, y: FIELD_Y + y * CELL + CELL / 2 }
}

// Graines lâchées : posées sur les cases vides les plus proches, à DROP_REACH pas au plus.
function scatter(s, cx, cy, points) {
  const kind = s.finale ? 3 : 2
  let count = s.finale ? Math.ceil(points / GOLD_POINTS) : points
  const seen = []
  const queue = [{ x: cx, y: cy, d: 0 }]
  seen[cellKey(cx, cy)] = true
  for (let i = 0; i < queue.length && count > 0; i++) {
    const c = queue[i]
    if (s.grid[c.y][c.x] === 1) {
      s.grid[c.y][c.x] = kind
      s.left += 1
      count -= 1
    }
    if (c.d >= DROP_REACH) continue
    DIRS.forEach(function (d) {
      const nx = wrapX(c.x + d.x)
      const ny = wrapY(c.y + d.y)
      if (s.grid[ny][nx] > 0 && !seen[cellKey(nx, ny)]) {
        seen[cellKey(nx, ny)] = true
        queue.push({ x: nx, y: ny, d: c.d + 1 })
      }
    })
  }
}

function takePiment(s, a, id) {
  const gl = s.gloutons[id]
  const k = s.piments.findIndex(function (pm) {
    return pm.x === gl.cx && pm.y === gl.cy
  })
  if (k < 0) return
  s.piments.splice(k, 1)
  gl.power = PIMENT_SECONDS
  const at = pixelOf(gl.cx, gl.cy)
  a.burst(at.x, at.y, 'green', 16)
  a.popup(at.x, at.y - 6, 'PIMENT !', 'green')
  a.tell(id, 'PIMENT : FONCE !')
  a.rumble(id, 150)
  playSfx(s, a, 'power')
}

function gloutonCenter(s, a, id) {
  return function (gl) {
    eatAt(s, a, id)
    takePiment(s, a, id)
    if ((gl.wx !== 0 || gl.wy !== 0) && open(s, gl.cx + gl.wx, gl.cy + gl.wy)) {
      gl.dx = gl.wx
      gl.dy = gl.wy
    } else if (!open(s, gl.cx + gl.dx, gl.cy + gl.dy)) {
      gl.dx = 0
      gl.dy = 0
    }
  }
}

function gloutonSpeed(a, gl) {
  const base = PLAYER_SPEED + PLAYER_SPEED_STEP * a.opt.speed
  return gl.power > 0 ? base * PIMENT_SPEED_UP : base
}

function stepGlouton(s, a, p) {
  const gl = s.gloutons[p.id]
  gl.inv = Math.max(0, gl.inv - a.dt)
  gl.immune = Math.max(0, gl.immune - a.dt)
  gl.eatT = Math.max(0, gl.eatT - a.dt)
  if (gl.power > 0) {
    gl.power = Math.max(0, gl.power - a.dt)
    if (gl.power === 0) playSfx(s, a, 'blip')
  }
  if (!a.connected(p)) return
  readInput(a, p, gl)
  const moving = gl.dx !== 0 || gl.dy !== 0
  const wants = gl.wx !== 0 || gl.wy !== 0
  const turning = wants && (gl.wx !== gl.dx || gl.wy !== gl.dy)
  if (moving && turning && gl.wx === -gl.dx && gl.wy === -gl.dy) reverse(gl)
  else if (turning && (!moving || gl.prog < TURN_GRACE) && open(s, gl.cx + gl.wx, gl.cy + gl.wy)) {
    gl.prog = 0
    gl.dx = gl.wx
    gl.dy = gl.wy
  }
  if (gl.dx !== 0 || gl.dy !== 0) gl.face = DIRS.findIndex(function (d) {
    return d.x === gl.dx && d.y === gl.dy
  })
  moveAlong(gl, gloutonSpeed(a, gl) * a.dt, gloutonCenter(s, a, p.id))
}

function sendHome(s, a, id) {
  const gl = s.gloutons[id]
  const from = pixelOf(posOf(gl).x, posOf(gl).y)
  const to = pixelOf(gl.home[0], gl.home[1])
  a.burst(from.x, from.y, a.players[id].color, 14)
  a.burst(to.x, to.y, a.players[id].color, 8)
  gl.cx = gl.home[0]
  gl.cy = gl.home[1]
  gl.dx = 0
  gl.dy = 0
  gl.prog = 0
  gl.wx = 0
  gl.wy = 0
  gl.inX = 0
  gl.inY = 0
  gl.power = 0
  gl.inv = INVULN_SECONDS
}

// Attrapé : le glouton lâche ses graines sur place et repart de son départ, protégé 1,5 s (E8).
function caught(s, a, id) {
  const gl = s.gloutons[id]
  const lost = Math.min(CATCH_DROP, Math.ceil(a.score(id) * CATCH_SHARE))
  a.setScore(id, a.score(id) - lost)
  scatter(s, gl.cx, gl.cy, lost)
  const at = pixelOf(gl.cx, gl.cy)
  if (lost > 0) a.popup(at.x, at.y - 6, '-' + lost, 'red')
  a.tell(id, 'ATTRAPE !')
  a.rumble(id, 250)
  a.shake(4, 0.3)
  playSfx(s, a, 'hit')
  sendHome(s, a, id)
}

function stunWatcher(s, a, w, id) {
  const at = pixelOf(posOf(w).x, posOf(w).y)
  a.burst(at.x, at.y, 'white', 16)
  a.popup(at.x, at.y - 6, '+' + STUN_POINTS, 'yellow')
  a.addScore(id, STUN_POINTS)
  a.shake(3, 0.2)
  playSfx(s, a, 'bounce')
  w.cx = DEN_X
  w.cy = DEN_Y
  w.dx = 0
  w.dy = 0
  w.prog = 0
  w.wait = WATCH_STUN
  w.scared = false
  const den = pixelOf(DEN_X, DEN_Y)
  a.burst(den.x, den.y, W_COLORS[w.kind], 8)
}

// Enragé par un piment, un glouton bouscule les autres : ils lâchent des graines qu'il peut gober.
function bump(s, a, by, id) {
  const gl = s.gloutons[id]
  const lost = Math.min(BUMP_DROP, a.score(id))
  a.setScore(id, a.score(id) - lost)
  scatter(s, gl.cx, gl.cy, lost)
  gl.immune = BUMP_IMMUNE
  if (gl.dx !== 0 || gl.dy !== 0) reverse(gl)
  const at = pixelOf(gl.cx, gl.cy)
  a.popup(at.x, at.y - 6, lost > 0 ? '-' + lost : 'BOUM', 'orange')
  a.burst(at.x, at.y, a.players[by].color, 10)
  a.tell(id, 'BOUSCULE !')
  a.rumble(id, 200)
  a.shake(2, 0.2)
  playSfx(s, a, 'hit')
}

function isActive(s, a, id) {
  return a.connected(id) && s.gloutons[id].inv <= 0
}

function nearestGlouton(s, a, w, powered) {
  let best = -1
  let bestGap = Infinity
  s.gloutons.forEach(function (gl, id) {
    if (!isActive(s, a, id) || (gl.power > 0) !== powered) return
    const d = cellGap(w.cx, w.cy, gl.cx, gl.cy)
    if (d < bestGap) {
      best = id
      bestGap = d
    }
  })
  return { id: best, gap: bestGap }
}

function leaderOf(s, a) {
  let best = -1
  s.gloutons.forEach(function (gl, id) {
    if (isActive(s, a, id) && (best < 0 || a.score(id) > a.score(best))) best = id
  })
  return best
}

// Chaque gardien a son caractère : le fonceur chasse le plus proche, le rôdeur patrouille les coins,
// l'embusqué guette devant le meneur, ce qui ralentit celui qui mène (E6).
function watchTarget(s, a, w) {
  const near = nearestGlouton(s, a, w, false)
  const corner = { x: CORNERS[w.roam][0], y: CORNERS[w.roam][1] }
  if (near.id < 0) return corner
  const prey = s.gloutons[near.id]
  if (w.kind === 1 && near.gap > ROAM_CHASE) return corner
  if (w.kind === 2) {
    const lead = leaderOf(s, a)
    const gl = s.gloutons[lead >= 0 ? lead : near.id]
    if (cellGap(w.cx, w.cy, gl.cx, gl.cy) <= AMBUSH_AHEAD) return { x: gl.cx, y: gl.cy }
    const ahead = DIRS[gl.face] || DIRS[0]
    return { x: gl.cx + ahead.x * AMBUSH_AHEAD, y: gl.cy + ahead.y * AMBUSH_AHEAD }
  }
  return { x: prey.cx, y: prey.cy }
}

// Au carrefour, le gardien ne fait demi-tour que dans une impasse ; un glouton pimenté proche le fait fuir.
function watchChoose(s, a, w) {
  const threat = nearestGlouton(s, a, w, true)
  w.scared = threat.id >= 0 && threat.gap <= FLEE_RANGE
  const from = w.scared ? s.gloutons[threat.id] : null
  const target = w.scared ? { x: from.cx, y: from.cy } : watchTarget(s, a, w)
  let best = null
  let bestScore = Infinity
  DIRS.forEach(function (d) {
    if (!open(s, w.cx + d.x, w.cy + d.y)) return
    const back = d.x === -w.dx && d.y === -w.dy && (w.dx !== 0 || w.dy !== 0)
    const gapTo = cellGap(wrapX(w.cx + d.x), wrapY(w.cy + d.y), target.x, target.y)
    const score = (w.scared ? -gapTo : gapTo) + (back ? COLS * 2 : 0) + a.rand() * 0.5
    if (score < bestScore) {
      best = d
      bestScore = score
    }
  })
  w.dx = best ? best.x : 0
  w.dy = best ? best.y : 0
}

function watchSpeed(s, a, w) {
  const boost = 1 + WATCH_LEVEL_UP * s.level + (s.finale ? WATCH_FINALE_UP : 0)
  const base = (PLAYER_SPEED + PLAYER_SPEED_STEP * a.opt.speed) * WATCH_RATIO[w.kind] * boost
  return w.scared ? base * WATCH_SCARED_RATIO : base
}

function stepWatcher(s, a, w) {
  w.roamT -= a.dt
  if (w.roamT <= 0) {
    w.roamT = ROAM_SECONDS
    w.roam = (w.roam + 1 + a.randInt(0, 2)) % CORNERS.length
  }
  if (w.wait > 0) {
    w.wait = Math.max(0, w.wait - a.dt)
    if (w.wait === 0) watchChoose(s, a, w)
    return
  }
  if (w.dx === 0 && w.dy === 0) watchChoose(s, a, w)
  moveAlong(w, watchSpeed(s, a, w) * a.dt, function (m) {
    watchChoose(s, a, m)
  })
}

function checkContacts(s, a) {
  s.watchers.forEach(function (w) {
    s.gloutons.forEach(function (gl, id) {
      if (w.wait > 0 || !a.connected(id) || gap(gl, w) >= HIT_RANGE) return
      if (gl.power > 0) stunWatcher(s, a, w, id)
      else if (gl.inv <= 0) caught(s, a, id)
    })
  })
  s.gloutons.forEach(function (gl, by) {
    if (gl.power <= 0 || !a.connected(by)) return
    s.gloutons.forEach(function (other, id) {
      if (id === by || other.power > 0 || other.immune > 0 || other.inv > 0 || !a.connected(id)) return
      if (gap(gl, other) < BUMP_RANGE) bump(s, a, by, id)
    })
  })
}

// Un piment naît loin de tous les gloutons, jamais près du même (E9) ; repli sur une case toujours ouverte.
function pimentSpot(s, a) {
  for (let k = 0; k < PIMENT_TRIES; k++) {
    const x = a.randInt(1, COLS - 2)
    const y = a.randInt(1, ROWS - 2)
    if (s.grid[y][x] === 0 || (x === DEN_X && y === DEN_Y)) continue
    const far = s.gloutons.every(function (gl) {
      return cellGap(x, y, gl.cx, gl.cy) >= PIMENT_FAR
    })
    if (far) return { x: x, y: y }
  }
  return { x: DEN_X, y: DEN_Y - 2 }
}

function updatePiments(s, a) {
  s.piments.forEach(function (pm) {
    pm.life -= a.dt
  })
  s.piments = s.piments.filter(function (pm) {
    return pm.life > 0
  })
  s.pimentT -= a.dt
  if (s.pimentT > 0) return
  s.pimentT = PIMENT_EVERY
  if (s.piments.length >= (a.players.length >= 5 ? 2 : 1)) return
  const spot = pimentSpot(s, a)
  s.piments.push({ x: spot.x, y: spot.y, life: PIMENT_LIFE, born: a.t })
  playSfx(s, a, 'blip')
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  updatePiments(s, a)
  a.players.forEach(function (p) {
    stepGlouton(s, a, p)
  })
  s.watchers.forEach(function (w) {
    stepWatcher(s, a, w)
  })
  checkContacts(s, a)
}

// La crête des haies est verte ; dans les dix dernières secondes, elle clignote en clair à 2 Hz (D7, F14).
function crestColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * 4) % 2 === 0) return 'green'
  return 'white'
}

function isWall(s, x, r) {
  return x >= 0 && x < COLS && r >= 0 && r < ROWS && s.grid[r][x] === 0
}

// Bords de haie libres au-dessus (side -1) ou au-dessous (side 1), fusionnés en bandes [x, y, largeur]
// le long des rangées : la crête éclairée et le pied à l'ombre donnent leur relief aux haies.
function hedgeRims(s, side) {
  const rims = []
  for (let r = 0; r < ROWS; r++) {
    let start = -1
    for (let x = 0; x <= COLS; x++) {
      const on = isWall(s, x, r) && !isWall(s, x, r + side)
      if (on && start < 0) start = x
      if (!on && start >= 0) {
        rims.push([FIELD_X + start * CELL, FIELD_Y + r * CELL, (x - start) * CELL])
        start = -1
      }
    }
  }
  return rims
}

// Les haies (hedge vrai) ou la terre des allées (hedge faux) en sprites de 16 x 16 cases à l'échelle 8 :
// six primitives au lieu de cent cinquante.
function cellFill(s, hedge) {
  const fill = []
  for (let y0 = 0; y0 < ROWS; y0 += SPRITE_CELLS) {
    for (let x0 = 0; x0 < COLS; x0 += SPRITE_CELLS) {
      const rows = []
      let any = false
      for (let r = y0; r < Math.min(ROWS, y0 + SPRITE_CELLS); r++) {
        let line = ''
        for (let x = x0; x < Math.min(COLS, x0 + SPRITE_CELLS); x++) line += isWall(s, x, r) === hedge ? '#' : '.'
        if (line.indexOf('#') >= 0) any = true
        rows.push(line)
      }
      if (any) fill.push({ x: FIELD_X + x0 * CELL, y: FIELD_Y + y0 * CELL, rows: rows })
    }
  }
  return fill
}

// NOTE 2026-11 : les haies ne bougent jamais pendant une manche ; leurs formes se calculent une fois par tracé,
// au chargement, et draw ne fait plus que les relire (I1 : le dessin du dédale coûtait la moitié de l'image).
const WALLS = LAYOUTS.map(function (lay) {
  const s = { grid: buildGrid(lay) }
  return { hedge: cellFill(s, true), soil: cellFill(s, false), tops: hedgeRims(s, -1), feet: hedgeRims(s, 1) }
})

// NOTE 2026-11 : dédale rhabillé en potager (K1 : univers original). Terre des allées, puis haies pleines,
// puis crête claire et pied sombre ; plus aucun mur en contour sur fond nu.
function drawMaze(s, g, a) {
  const shapes = WALLS[s.layout]
  g.alpha(SOIL_ALPHA)
  shapes.soil.forEach(function (f) {
    g.sprite(f.rows, f.x, f.y, { scale: CELL, color: 'orange' })
  })
  g.alpha(HEDGE_ALPHA)
  shapes.hedge.forEach(function (f) {
    g.sprite(f.rows, f.x, f.y, { scale: CELL, color: 'green' })
  })
  g.alpha(HEDGE_TOP_ALPHA)
  const crest = crestColor(a)
  shapes.tops.forEach(function (e) {
    g.rect(e[0], e[1], e[2], HEDGE_TOP, crest)
  })
  g.alpha(HEDGE_FOOT_ALPHA)
  shapes.feet.forEach(function (e) {
    g.rect(e[0], e[1] + CELL - 1, e[2], 1, 'black')
  })
  g.alpha(1)
}

// L'abri des gardiens : une cabane de jardin, toit de tuiles débordant, murs de planches et porte sombre.
function drawShed(g) {
  const x = FIELD_X + DEN_X * CELL
  const y = FIELD_Y + DEN_Y * CELL
  g.rect(x - 2, y + 1, CELL + 4, CELL - 1, 'gray')
  g.poly([[x - 4, y + 1], [x + CELL / 2, y - 5], [x + CELL + 4, y + 1]], 'orange')
  g.rect(x + 3, y + 3, 2, CELL - 3, 'black')
}

// Les graines sont semées tête-bêche une case sur deux ; au dernier tiers, chaque case porte une courge d'or.
function drawCrops(s, g, a) {
  g.alpha(0.22)
  const label = String(a.opt.place).slice(0, PLACE_MAX_CHARS)
  if (label.length > 0) g.text(label, a.W / 2, FIELD_Y + 4 * CELL + 1, 'gray', { size: 2, align: 'center' })
  g.alpha(1)
  for (let r = 0; r < ROWS; r++) {
    for (let x = 0; x < COLS; x++) {
      const v = s.grid[r][x]
      const px = FIELD_X + x * CELL
      const py = FIELD_Y + r * CELL
      if (v === 2) g.sprite(SEEDS[(x + r) % 2], px + 2, py + 3)
      else if (v === 3) g.sprite(SQUASH, px + 2, py + 1)
    }
  }
  drawShed(g)
}

// Un piment neuf s'annonce par un anneau qui se resserre ; il clignote pendant ses deux dernières secondes.
function drawPiments(s, g, a) {
  s.piments.forEach(function (pm) {
    const at = pixelOf(pm.x, pm.y)
    const age = a.t - pm.born
    if (age < 0.5) g.ring(Math.round(at.x), Math.round(at.y), Math.round(3 + (1 - age / 0.5) * 8), 'green')
    if (pm.life < 2 && Math.floor(a.t * 6) % 2 === 1) return
    g.sprite(CHILI, Math.round(at.x - 4), Math.round(at.y - 4))
  })
}

// Position à l'écran, repliée quand le mobile passe un tunnel d'un bord à l'autre.
function screenOf(m) {
  const p = posOf(m)
  const x = p.x < -0.5 ? p.x + COLS : p.x > COLS - 0.5 ? p.x - COLS : p.x
  const y = p.y < -0.5 ? p.y + ROWS : p.y > ROWS - 0.5 ? p.y - ROWS : p.y
  return { x: FIELD_X + x * CELL, y: FIELD_Y + y * CELL }
}

function gloutonSprite(gl, a) {
  const moving = gl.dx !== 0 || gl.dy !== 0
  const frames = gl.face === 2 ? G_DOWN : gl.face === 3 ? G_UP : G_RIGHT
  return frames[moving && Math.floor(a.t * 8) % 2 === 1 ? 1 : 0]
}

function drawGlouton(s, g, a, p) {
  const gl = s.gloutons[p.id]
  const at = screenOf(gl)
  if (!a.connected(p)) g.alpha(0.35)
  else if (gl.inv > 0 && Math.floor(a.t * 10) % 2 === 1) g.alpha(0.3)
  g.sprite(gloutonSprite(gl, a), Math.round(at.x), Math.round(at.y), { color: p.color, flipX: gl.face === 1 })
  g.alpha(1)
  if (gl.power > 0 && (gl.power > PIMENT_WARN || Math.floor(a.t * 6) % 2 === 0)) {
    g.glow(true)
    g.ring(Math.round(at.x + 4), Math.round(at.y + 4), 7, 'green')
    g.glow(false)
  }
}

function drawWatcher(s, g, a, w, k) {
  const at = screenOf(w)
  const x = w.wait > 0 ? at.x + (k - (s.watchers.length - 1) / 2) * 3 : at.x
  if (w.wait > 0) g.alpha(w.wait < WATCH_WARN && Math.floor(a.t * 8) % 2 === 0 ? 1 : 0.45)
  const upset = Math.floor(a.t * UPSET_BLINK) % 2 === 0 ? 'gray' : 'white'
  const rows = w.scared ? W_UPSET[w.kind] : W_SPRITES[w.kind]
  g.sprite(rows, Math.round(x), Math.round(at.y), { color: w.scared ? upset : W_COLORS[w.kind] })
  g.alpha(1)
}

function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const at = screenOf(s.gloutons[p.id])
    const above = at.y - TAG_GAP + 3
    const y = above < a.top + 5 ? at.y + CELL + TAG_GAP - 3 : above
    g.tag(p, a.clamp(at.x + 4, TAG_HALF_WIDTH, a.W - TAG_HALF_WIDTH), y)
  })
}

function drawBanner(s, g, a) {
  if (s.bannerT <= 0) return
  const y = FIELD_Y + DEN_Y * CELL - 16
  g.rect(a.W / 2 - s.banner.length * 3 - 4, y - 3, s.banner.length * 6 + 8, 13, 'bg')
  g.glow(true)
  g.text(s.banner, a.W / 2, y, 'white', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawMaze(s, g, a)
  drawCrops(s, g, a)
  drawPiments(s, g, a)
  s.watchers.forEach(function (w, k) {
    drawWatcher(s, g, a, w, k)
  })
  a.players.forEach(function (p) {
    drawGlouton(s, g, a, p)
  })
  drawTags(s, g, a)
  drawBanner(s, g, a)
}

const BOT_DEPTH = 10
const BOT_FEAR = 3
// Une tranche de temps sur six, le robot regarde ailleurs : il se fait prendre comme un humain distrait.
const BOT_CARELESS = 0.17
const BOT_FEAR_WEIGHT = 8
const BOT_NOISE = 1.5
const BOT_NOISE_FRAMES = 40
const BOT_THINK_FRAMES = 3
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Pseudo-hasard pur (tranche de temps, identifiant) : le robot ne touche ni à s ni au hasard du jeu.
function botNoise(a, id, k) {
  const n = Math.sin(Math.floor(a.frame / BOT_NOISE_FRAMES) * HASH_MUL_FRAME + (id * 5 + k) * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function botMarks(s, a, id) {
  const marks = []
  s.watchers.forEach(function (w) {
    if (w.wait > 0) return
    marks[cellKey(w.cx, w.cy)] = 'w'
    marks[cellKey(wrapX(w.cx + w.dx), wrapY(w.cy + w.dy))] = 'w'
  })
  s.piments.forEach(function (pm) {
    marks[cellKey(pm.x, pm.y)] = 'p'
  })
  s.gloutons.forEach(function (gl, k) {
    if (k !== id && gl.power <= 0 && gl.inv <= 0 && gl.immune <= 0 && a.score(k) >= 3) marks[cellKey(gl.cx, gl.cy)] = marks[cellKey(gl.cx, gl.cy)] || 'r'
  })
  return marks
}

// Parcourt le dédale par un côté : distance de la meilleure cible et du premier gardien.
function botScan(s, gl, marks, fx, fy, d) {
  const powered = gl.power > 0
  const seen = []
  seen[cellKey(fx, fy)] = true
  const queue = [{ x: wrapX(fx + d.x), y: wrapY(fy + d.y), n: 1 }]
  seen[cellKey(queue[0].x, queue[0].y)] = true
  let goal = BOT_DEPTH * 2
  let threat = BOT_DEPTH * 2
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]
    const key = cellKey(c.x, c.y)
    const v = s.grid[c.y][c.x]
    const mark = marks[key]
    if (v >= 2) goal = Math.min(goal, c.n - (v === 3 ? 0.5 : 0))
    if (mark === 'p' && !powered) goal = Math.min(goal, c.n - 4)
    if (mark === 'w' && powered) goal = Math.min(goal, c.n - 6)
    if (mark === 'r' && powered) goal = Math.min(goal, c.n - 3)
    if (mark === 'w' && !powered) threat = Math.min(threat, c.n)
    if (c.n >= BOT_DEPTH) continue
    DIRS.forEach(function (e) {
      const nx = wrapX(c.x + e.x)
      const ny = wrapY(c.y + e.y)
      if (s.grid[ny][nx] > 0 && !seen[cellKey(nx, ny)]) {
        seen[cellKey(nx, ny)] = true
        queue.push({ x: nx, y: ny, n: c.n + 1 })
      }
    })
  }
  return { goal: goal, threat: threat }
}

// Robot : à chaque pas, il note chaque côté ouvert ; il fuit un gardien à moins de 4 cases et, pimenté, chasse.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const gl = s.gloutons[id]
  if (!gl) return { x: 0, y: 0 }
  // Le robot ne repense sa route qu'une image sur trois, décalée selon son numéro : le calcul tient dans I1.
  const moving = gl.inX !== 0 || gl.inY !== 0
  if (moving && (a.frame + id) % BOT_THINK_FRAMES !== 0) return { x: gl.inX, y: gl.inY }
  const ahead = gl.prog >= 0.5
  const fx = ahead ? wrapX(gl.cx + gl.dx) : gl.cx
  const fy = ahead ? wrapY(gl.cy + gl.dy) : gl.cy
  const marks = botMarks(s, a, id)
  let best = { x: gl.inX, y: gl.inY }
  let bestScore = Infinity
  DIRS.forEach(function (d, k) {
    if (!open(s, fx + d.x, fy + d.y)) return
    const scan = botScan(s, gl, marks, fx, fy, d)
    const careless = botNoise(a, id, 9) < BOT_CARELESS
    const fear = careless || gl.inv > 0.5 || scan.threat > BOT_FEAR ? 0 : (BOT_FEAR + 2 - scan.threat) * BOT_FEAR_WEIGHT
    const score = scan.goal + fear + botNoise(a, id, k) * BOT_NOISE
    if (score < bestScore) {
      best = d
      bestScore = score
    }
  })
  return { x: best.x, y: best.y }
}

Arcadian.game({
  title: 'Gloutons du Dédale',
  tagline: 'Croque les graines du potager et pimente-toi pour chasser les gardiens',
  players: { min: 2, max: 8 },
  controls: 'dpad',
  duration: 100,
  genre: ['arene', 'reflexe'],
  tags: ['labyrinthe', 'potager', 'poursuite', 'piment', 'graines'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La légende de la croix redit le a.tell de début de manche (C5) ;
  // les astuces suivent le code : virage mémorisé jusqu'au carrefour (readInput), piment qui étourdit et bouscule (checkContacts).
  howto: {
    aim: 'Ramasse plus de graines que les autres et fuis les gardiens',
    pad: { dpad: 'Diriger ton glouton' },
    tips: [
      'Ton glouton avance seul : tu choisis juste où tourner',
      'Avec un piment, chasse les gardiens et bouscule tes rivaux',
    ],
  },
  style: 'jungle',
  options: {
    place: { label: 'Nom du lieu', type: 'text', max: 12, default: 'POTAGER' },
    speed: { label: 'Vitesse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    watchers: { label: 'Gardiens', type: 'range', min: 2, max: 4, default: 3 },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
