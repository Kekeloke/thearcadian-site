// Rôle : jeu officiel « Cavale Express », course à défilement en trois niveaux : on saute trous, caisses et pics devant le train.
// Contrat : sdk/SPEC.md, règles A à L, P (format adventure, goal versus), O (camera scroll, carte de tuiles), Q (style, musique).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ou dans la carte du noyau (a.map) ;
// draw et bot ne modifient rien ; le hasard passe par a.rand() seulement ; le pseudo de chacun suit son coureur (B6).
// Testé par : node sdk/validator/cli.js sdk/games/cavale-express.js, puis node scripts/make-shots.js cavale-express.

// Carte : 23 lignes de 8 px (184 px, au moins la hauteur de l'écran, O1) ; le sol affleure à la ligne 19 (y = 152).
const TILE = 8
const MAP_ROWS = 23
const GROUND_ROW = 19
const EMPTY = '.'
const SOLID = '#'
const HAZARD = '^'
const PLATFORM = '-'
const COIN = 'o'
// Départ et arrivée plats ; entre les deux, un obstacle puis une ligne droite de 6 à 12 tuiles (O5 : on le voit venir).
const SAFE_START_COLS = 44
const SAFE_END_COLS = 44
const RUN_MIN_COLS = 6
const RUN_MAX_COLS = 12
const STAGE_COLS = [340, 420, 500]
// Le train accélère à chaque niveau ; l'option « Vitesse train » met tout à l'échelle (P4 : de 33 à 52 s par niveau).
const SCROLL_BY_STAGE = [60, 75, 90]
const SPEED_SCALE = [0.8, 0.9, 1, 1.1, 1.2]
const MUSIC_BY_STAGE = [0.45, 0.7, 1]
const FINISH_MARGIN = 2

// Saut : appuyer saute, maintenir garde une gravité faible 0,22 s au plus et porte le saut de 29 à 52 px (C12).
const BODY_W = 8
const BODY_H = 10
const GRAVITY = 900
const HOLD_GRAVITY = 380
const HOLD_MAX = 0.22
const JUMP_SPEED = 235
const FALL_MAX = 420
// Un appui un peu tôt ou un peu tard compte quand même : 150 ms de latence se tolèrent (C11).
const COYOTE_SECONDS = 0.1
const JUMP_BUFFER = 0.15

// Places dans le peloton : chacun vise la sienne, toutes espacées (E13) ; elles tournent pour que la tête change (E9).
const HOME_MIN = 72
const HOME_MAX = 232
const CATCH_UP = 45
const DRIFT_BACK = 30
const ROTATE_SECONDS = 8
// Le train occupe la marge gauche : qui la touche, ou tombe dans un trou, est rattrapé et revient près du groupe (P5).
const TRAIN_W = 16
const FALL_LINE = 6
const FLOAT_SECONDS = 1.2
const FLOAT_Y = 84
const INVULN_SECONDS = 1.5
const STUN_SECONDS = 0.6
const STUN_HOP = 150

// Points : chaque pièce rapporte (double au dernier niveau, E6) ; être rattrapé coûte ; un niveau sans faute rapporte.
const COIN_POINTS = [1, 1, 2]
const CAUGHT_PENALTY = 3
const CLEAN_BONUS = 5
const LAST_SECONDS = 10

// Affichage : pseudos sur deux hauteurs alternées pour ne pas se chevaucher à 8 joueurs (B6, B10).
const TAG_LIFT = [5, 13]
const BLINK_HZ = 8
const GHOST_ALPHA = 0.35
const SKY_STEP = 40
const SKY_PARALLAX = 0.3
const VENUE_MAX = 12
const VENUE_ALPHA = 0.22
const TELL_TEXT = 'TAPE = SAUTER'
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Robot : il regarde devant lui à une distance qui suit sa vitesse, avec une petite hésitation propre à chacun.
const BOT_LOOK_SPREAD = 0.3
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453
const BOT_SLOW_FRAMES = 30

const RUNNER_A = [
  '...###..',
  '..##wk..',
  '..####..',
  '...##...',
  '.#####..',
  '#.###.#.',
  '..###...',
  '.##.##..',
  '.#...##.',
  '##....#.',
]
const RUNNER_B = [
  '...###..',
  '..##wk..',
  '..####..',
  '...##...',
  '..####..',
  '.####.#.',
  '..###...',
  '..###...',
  '..#.##..',
  '..##.#..',
]
const RUNNER_JUMP = [
  '...###..',
  '..##wk..',
  '#.####.#',
  '.#.##.#.',
  '..####..',
  '..####..',
  '..###...',
  '.##.##..',
  '##...##.',
  '#.....#.',
]

// Obstacles par niveau : le premier apprend le saut (trous), le deuxième ajoute les caisses qui bloquent, le
// troisième les pics et les passerelles au-dessus d'eux (P4) ; un nom répété revient plus souvent.
const FEATURES_BY_STAGE = [
  ['gap', 'gap', 'coins'],
  ['gap', 'crate', 'coins', 'crate'],
  ['gap', 'spikes', 'platform', 'crate', 'gap'],
]
const GAP_COLS = [[2, 3], [2, 4], [4, 6]]
const CRATE_ROWS = [[1, 1], [1, 3], [2, 4]]
const SPIKE_COLS = [2, 3]
const PLATFORM_COLS = [5, 8]
const COIN_RUN_COLS = [4, 6]
const PLATFORM_LIFT = 4
const COIN_LIFT = 3
const COIN_HIGH = 4
// Premières pièces juste avant le premier obstacle : le premier point tombe dans les 10 premières secondes (E4).
const FIRST_COINS_COL = 30

function emptyGrid(cols) {
  const grid = []
  for (let r = 0; r < MAP_ROWS; r++) {
    const row = []
    for (let c = 0; c < cols; c++) row.push(r >= GROUND_ROW ? SOLID : EMPTY)
    grid.push(row)
  }
  return grid
}

function put(grid, col, row, ch) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= grid[0].length) return
  grid[row][col] = ch
}

// Un trou, et un arc de pièces au-dessus : le saut rapporte.
function digGap(grid, col, width) {
  for (let c = col; c < col + width; c++) {
    for (let r = GROUND_ROW; r < MAP_ROWS; r++) put(grid, c, r, EMPTY)
    const edge = c === col || c === col + width - 1
    put(grid, c, GROUND_ROW - COIN_LIFT - (edge ? 0 : 1), COIN)
  }
}

function stackCrate(grid, col, height) {
  for (let r = 1; r <= height; r++) put(grid, col, GROUND_ROW - r, SOLID)
  put(grid, col, GROUND_ROW - height - COIN_LIFT, COIN)
}

// Pièces une sur deux au ras du sol, les autres en hauteur : il faut sauter au bon moment pour tout prendre.
function layCoins(grid, col, width) {
  for (let c = col; c < col + width; c++) put(grid, c, (c - col) % 2 === 0 ? GROUND_ROW - 1 : GROUND_ROW - COIN_HIGH, COIN)
}

function laySpikes(grid, col, width) {
  for (let c = col; c < col + width; c++) put(grid, c, GROUND_ROW - 1, HAZARD)
}

// Passerelle à 32 px du sol, ses pièces au-dessus, des pics dessous : saut long en haut, ou saut court par-dessus les pics.
function layPlatform(grid, col, width) {
  for (let c = col; c < col + width; c++) {
    put(grid, c, GROUND_ROW - PLATFORM_LIFT, PLATFORM)
    put(grid, c, GROUND_ROW - PLATFORM_LIFT - 2, COIN)
  }
  laySpikes(grid, col + 2, width - 4)
}

function span(a, range) {
  return a.randInt(range[0], range[1])
}

// Pose un obstacle à la colonne col et rend sa largeur en colonnes.
function layFeature(grid, a, kind, col, stageIdx) {
  const sizes = { gap: GAP_COLS[stageIdx], spikes: SPIKE_COLS, platform: PLATFORM_COLS, coins: COIN_RUN_COLS }
  if (kind === 'crate') {
    stackCrate(grid, col, span(a, CRATE_ROWS[stageIdx]))
    return 1
  }
  const width = span(a, sizes[kind])
  if (kind === 'gap') digGap(grid, col, width)
  else if (kind === 'spikes') laySpikes(grid, col, width)
  else if (kind === 'platform') layPlatform(grid, col, width)
  else layCoins(grid, col, width)
  return width
}

// Chaque niveau est tiré par a.rand() : la même graine donne la même carte, partout (A3, miroir).
function buildMap(a, stageIdx) {
  const cols = STAGE_COLS[stageIdx]
  const grid = emptyGrid(cols)
  const kinds = FEATURES_BY_STAGE[stageIdx]
  layCoins(grid, FIRST_COINS_COL, COIN_RUN_COLS[1])
  let col = SAFE_START_COLS
  for (let guard = 0; guard < cols && col < cols - SAFE_END_COLS; guard++) {
    col += layFeature(grid, a, a.pick(kinds), col, stageIdx)
    col += span(a, [RUN_MIN_COLS, RUN_MAX_COLS])
  }
  return grid.map(function (row) {
    return row.join('')
  })
}

// Écart entre deux places du peloton : serré à deux, étalé sur toute la largeur utile à huit.
const SLOT_GAP_MAX = 28
const HOME_PULL = 3
const TAP_FLASH = 0.15

function makeRunner() {
  return {
    x: 0, y: 0, vy: 0, ground: false, airT: 0, holdT: 0, bufferT: 0, tapT: 0,
    stunT: 0, invT: 0, floatT: 0, floating: false, faults: 0,
  }
}

// L'ordre du peloton est tiré au sort, puis tourne d'un cran toutes les 8 s : personne ne garde la tête (B3, E9).
function initState(a) {
  return {
    runners: a.players.map(makeRunner),
    order: a.shuffle(a.players.map(function (p) {
      return p.id
    })),
    shift: 0,
    rotateT: ROTATE_SECONDS,
    speed: 0,
    stageT: 0,
    fresh: true,
    cleared: 0,
    told: false,
    lastTick: -1,
    sfxFrames: [],
  }
}

function speedScale(a) {
  const level = a.clamp(Math.round(a.opt.speed), 1, SPEED_SCALE.length)
  return SPEED_SCALE[level - 1]
}

function slotOf(s, a, id) {
  return (s.order.indexOf(id) + s.shift) % a.players.length
}

// Abscisse d'écran visée par le coureur id, la place 0 étant la plus proche du train.
function homeOffset(s, a, id) {
  const n = a.players.length
  const gap = n > 1 ? Math.min(SLOT_GAP_MAX, (HOME_MAX - HOME_MIN) / (n - 1)) : 0
  const mid = (HOME_MIN + HOME_MAX) / 2
  return mid + (slotOf(s, a, id) - (n - 1) / 2) * gap - BODY_W / 2
}

function groundTop() {
  return GROUND_ROW * TILE - BODY_H
}

// Début de chaque niveau, le premier compris : nouvelle carte, train plus rapide, peloton aligné au départ (B3).
function startStage(s, a) {
  const idx = a.clamp(a.stage - 1, 0, STAGE_COLS.length - 1)
  a.map.load(buildMap(a, idx), { tile: TILE, solid: SOLID, hazard: HAZARD, platform: PLATFORM })
  s.speed = SCROLL_BY_STAGE[idx] * speedScale(a)
  s.rotateT = ROTATE_SECONDS
  s.stageT = 0
  s.fresh = true
  a.scroll(s.speed, 0)
  a.intensity(MUSIC_BY_STAGE[idx])
  a.players.forEach(function (p) {
    const r = s.runners[p.id]
    const fresh = makeRunner()
    Object.keys(fresh).forEach(function (key) {
      r[key] = fresh[key]
    })
    r.x = homeOffset(s, a, p.id)
    r.y = groundTop()
    r.ground = true
  })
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
    a.tell(p, TELL_TEXT)
  })
}

function rotateSlots(s, a) {
  s.rotateT -= a.dt
  if (s.rotateT > 0) return
  s.rotateT = ROTATE_SECONDS
  s.shift = (s.shift + 1) % a.players.length
}

// Dix dernières secondes : un bip par seconde, et le train s'allume dans draw (D7).
function tickLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  playSfx(s, a, 'blip')
}

function tickTimers(r, a) {
  r.bufferT = Math.max(0, r.bufferT - a.dt)
  r.tapT = Math.max(0, r.tapT - a.dt)
  r.holdT = Math.max(0, r.holdT - a.dt)
  r.stunT = Math.max(0, r.stunT - a.dt)
  r.invT = Math.max(0, r.invT - a.dt)
  r.floatT = Math.max(0, r.floatT - a.dt)
}

// Tout appui laisse une trace sous les pieds (C8) et reste en mémoire 0,15 s : sauter un peu tôt marche aussi.
function readJump(s, a, p, r) {
  const live = a.connected(p)
  if (live && a.pressed(p, 'a')) {
    r.bufferT = JUMP_BUFFER
    r.tapT = TAP_FLASH
  }
  const canJump = r.ground || r.airT < COYOTE_SECONDS
  if (r.bufferT > 0 && canJump && r.stunT <= 0) {
    r.vy = -JUMP_SPEED
    r.holdT = HOLD_MAX
    r.bufferT = 0
    r.ground = false
    r.airT = COYOTE_SECONDS
    playSfx(s, a, 'jump')
  }
  if (!live || !a.input(p).a) r.holdT = 0
}

// Le coureur rejoint sa place en glissant ; sonné, il s'arrête net et le train se rapproche (F11).
function runSpeed(s, a, p, r) {
  if (r.stunT > 0) return 0
  const gap = a.view.x + homeOffset(s, a, p.id) - r.x
  return s.speed + a.clamp(gap * HOME_PULL, -DRIFT_BACK, CATCH_UP)
}

function moveRunner(s, a, p, r) {
  const gravity = r.holdT > 0 && r.vy < 0 ? HOLD_GRAVITY : GRAVITY
  r.vy = Math.min(FALL_MAX, r.vy + gravity * a.dt)
  const body = { x: r.x, y: r.y, w: BODY_W, h: BODY_H }
  const hit = a.map.move(body, runSpeed(s, a, p, r) * a.dt, r.vy * a.dt)
  r.x = body.x
  r.y = body.y
  if (hit.hitY) r.vy = 0
  r.ground = hit.ground === true
  r.airT = r.ground ? 0 : r.airT + a.dt
  if (hit.hazard && r.invT <= 0) stumble(s, a, p, r)
}

function stumble(s, a, p, r) {
  r.stunT = STUN_SECONDS
  r.invT = INVULN_SECONDS
  r.vy = -STUN_HOP
  r.ground = false
  playSfx(s, a, 'hit')
  a.shake(2, 0.15)
  a.burst(r.x + BODY_W / 2, r.y + BODY_H, 'red', 10)
  a.rumble(p, 150)
}

// Après une chute, le coureur plane au-dessus de sa place et ne retombe qu'au-dessus du sol (P5, O4).
function floatRunner(s, a, p, r) {
  r.x += runSpeed(s, a, p, r) * a.dt
  const overGround = a.map.at(r.x + BODY_W / 2, GROUND_ROW * TILE + 1) === SOLID
  if (r.floatT <= 0 && overGround) r.floating = false
}

function grabCoins(s, a, p, r) {
  const cx = r.x + BODY_W / 2
  const probes = [r.y + 1, r.y + BODY_H / 2, r.y + BODY_H - 1]
  probes.forEach(function (y) {
    if (a.map.at(cx, y) !== COIN) return
    const col = Math.floor(cx / TILE)
    const row = Math.floor(y / TILE)
    const points = COIN_POINTS[a.clamp(a.stage - 1, 0, COIN_POINTS.length - 1)]
    a.map.set(col, row, EMPTY)
    a.addScore(p, points)
    a.popup(col * TILE + TILE / 2, row * TILE, '+' + points, 'yellow')
    a.burst(col * TILE + TILE / 2, row * TILE + TILE / 2, 'yellow', 6)
    playSfx(s, a, 'coin')
  })
}

// Rattrapé par le train ou tombé dans un trou : 3 points de moins, et retour en planant au-dessus de sa place.
function catchRunner(s, a, p, r) {
  a.setScore(p, Math.max(0, a.score(p) - CAUGHT_PENALTY))
  a.burst(r.x + BODY_W / 2, r.y + BODY_H / 2, 'orange', 16)
  a.popup(r.x + BODY_W / 2, r.y - 4, '-' + CAUGHT_PENALTY, 'red')
  playSfx(s, a, 'hit')
  a.shake(3, 0.2)
  a.rumble(p, 300)
  a.tell(p, 'RATTRAPE ! -' + CAUGHT_PENALTY)
  r.faults += 1
  r.x = a.view.x + homeOffset(s, a, p.id)
  r.y = FLOAT_Y
  r.vy = 0
  r.stunT = 0
  r.floatT = FLOAT_SECONDS
  r.invT = FLOAT_SECONDS + INVULN_SECONDS
  r.floating = true
  a.burst(r.x + BODY_W / 2, r.y + BODY_H / 2, p.color, 12)
}

function checkCaught(s, a, p, r) {
  const view = a.view
  const fell = r.y + BODY_H > view.y + view.h - FALL_LINE
  if (fell || r.x < view.x + TRAIN_W) catchRunner(s, a, p, r)
}

// Un joueur parti reste en piste, inerte : il ne bloque personne et le train finit par le rattraper (B7).
function stepRunner(s, a, p) {
  const r = s.runners[p.id]
  tickTimers(r, a)
  if (r.floating) {
    floatRunner(s, a, p, r)
  } else {
    readJump(s, a, p, r)
    moveRunner(s, a, p, r)
    grabCoins(s, a, p, r)
    // NOTE 2026-11 : au premier pas d'un niveau, a.view montre encore le cadre du niveau précédent ; la caméra ne
    // rejoint le peloton qu'après ce pas. Sans cette garde, tout le monde était « rattrapé » au départ du niveau 2.
    if (!s.fresh) checkCaught(s, a, p, r)
  }
  a.track(p, r.x + BODY_W / 2, r.y + BODY_H / 2)
}

// Le train arrive au bout de la carte : le niveau est fini, et qui n'a jamais été rattrapé gagne un bonus.
function checkStageEnd(s, a) {
  if (s.cleared === a.stage || a.view.x < a.world.w - a.W - FINISH_MARGIN) return
  s.cleared = a.stage
  a.players.forEach(function (p) {
    const r = s.runners[p.id]
    if (r.faults > 0 || !a.connected(p)) return
    a.addScore(p, CLEAN_BONUS)
    a.popup(r.x + BODY_W / 2, r.y - 8, '+' + CLEAN_BONUS, p.color)
  })
  playSfx(s, a, 'power')
  a.nextStage()
}

function updateGame(s, a) {
  s.stageT += a.dt
  tellControls(s, a)
  rotateSlots(s, a)
  tickLastSeconds(s, a)
  a.scroll(s.speed, 0)
  a.players.forEach(function (p) {
    stepRunner(s, a, p)
  })
  s.fresh = false
  checkStageEnd(s, a)
}

// Dessin : le monde défile sous la caméra du SDK ; ciel, train et messages sont en coordonnées d'écran (g.fixed).
const LEG_HZ = 10
const BLINK_ALPHA = 0.3
const BUILD_MIN = 22
const BUILD_STEP = 14
const BUILD_GAP = 6
const VENUE_Y = 34
const TRAIN_TOP = 74
const SMOKE_RISE = 24
const SMOKE_SPEED = 18
const HOT_HZ = 2
const TAG_HALF_W = 26
const FINISH_FROM_END = 258
const CHECKER = 4
const MSG_Y = 52
const STAGE_TEXT_SECONDS = 2.5
const STAGE_TEXTS = ['SAUTEZ LES TROUS', 'GARE AUX CAISSES', 'GARE AUX PICS']

function groundY() {
  return GROUND_ROW * TILE
}

// Immeubles lointains : ils défilent trois fois moins vite que la piste, la vitesse se sent sans rien cacher.
function drawSky(g, a) {
  g.fixed(true)
  const shift = Math.floor(a.view.x * SKY_PARALLAX)
  const first = Math.floor(shift / SKY_STEP)
  for (let k = 0; k <= a.W / SKY_STEP + 1; k++) {
    const h = BUILD_MIN + ((first + k) % 3) * BUILD_STEP
    g.rect(k * SKY_STEP - (shift % SKY_STEP), groundY() - h, SKY_STEP - BUILD_GAP, h, 'panel')
  }
  g.alpha(VENUE_ALPHA)
  g.text(a.opt.venue, a.W / 2, VENUE_Y, 'blue', { size: 2, align: 'center' })
  g.alpha(1)
  g.fixed(false)
}

// Sol et rails gris, caisses bleues, passerelles blanches, pics rouges, pièces jaunes (F7).
function drawTile(g, ch, x, y, size) {
  if (ch === SOLID && y >= groundY()) {
    g.rect(x, y, size, size, 'panel')
    // Rail et traverses sur la première rangée : un trou se lit comme une coupure nette de la voie.
    if (y === groundY()) {
      g.rect(x, y, size, 2, 'gray')
      g.rect(x + 2, y + 4, size / 2, 2, 'gray')
    }
  } else if (ch === SOLID) {
    g.rect(x, y, size, size, 'panel')
    g.frame(x, y, size, size, 'blue')
    g.line(x + 1, y + 1, x + size - 2, y + size - 2, 'blue')
  } else if (ch === HAZARD) {
    g.poly([[x, y + size], [x + size / 4, y + 1], [x + size / 2, y + size]], 'red')
    g.poly([[x + size / 2, y + size], [x + (3 * size) / 4, y + 1], [x + size, y + size]], 'red')
  } else if (ch === PLATFORM) {
    g.rect(x, y, size, 3, 'white')
  } else if (ch === COIN) {
    g.circle(x + size / 2, y + size / 2, 3, 'yellow')
    g.rect(x + size / 2 - 1, y + 2, 1, 2, 'white')
  }
}

// Damier d'arrivée : chacun le franchit dans les dernières secondes du niveau, juste avant que le train s'arrête.
function drawFinish(g, a) {
  const x = a.world.w - FINISH_FROM_END
  if (x < a.view.x - CHECKER * 2 || x > a.view.x + a.W) return
  for (let y = TRAIN_TOP; y < groundY(); y += CHECKER) {
    const odd = Math.floor((y - TRAIN_TOP) / CHECKER) % 2 === 1
    g.rect(x, y, CHECKER, CHECKER, odd ? 'black' : 'white')
    g.rect(x + CHECKER, y, CHECKER, CHECKER, odd ? 'white' : 'black')
  }
}

function runnerRows(a, p, r) {
  if (!r.ground) return RUNNER_JUMP
  return Math.floor(a.t * LEG_HZ + p.id) % 2 === 0 ? RUNNER_A : RUNNER_B
}

// Clignote après une chute (E8) ; une bulle à sa couleur tant qu'il plane ; un trait sous les pieds à chaque appui (C8).
function drawRunner(s, g, a, p) {
  const r = s.runners[p.id]
  const x = Math.round(r.x)
  const y = Math.round(r.y)
  const blink = r.invT > 0 && Math.floor(a.t * BLINK_HZ) % 2 === 1
  g.alpha(!a.connected(p) ? GHOST_ALPHA : blink ? BLINK_ALPHA : 1)
  g.sprite(runnerRows(a, p, r), x, y, { color: p.color })
  g.alpha(1)
  if (r.floating) g.ring(x + BODY_W / 2, y + BODY_H / 2, BODY_H, p.color)
  if (r.tapT > 0) g.rect(x - 1, y + BODY_H + 1, BODY_W + 2, 1, 'white')
}

function drawTag(s, g, a, p, lift) {
  const r = s.runners[p.id]
  const x = a.clamp(r.x + BODY_W / 2, a.view.x + TAG_HALF_W, a.view.x + a.W - TAG_HALF_W)
  g.tag(p, Math.round(x), Math.round(r.y - lift))
}

// Le train tient la marge gauche de l'écran ; il rougeoie en orange dans les dix dernières secondes (D7, F7).
function drawTrain(g, a) {
  g.fixed(true)
  const hot = a.timeLeft <= LAST_SECONDS && Math.floor(a.t * HOT_HZ * 2) % 2 === 0
  for (let k = 0; k < 3; k++) {
    const rise = (a.t * SMOKE_SPEED + (k * SMOKE_RISE) / 3) % SMOKE_RISE
    g.alpha(1 - rise / SMOKE_RISE)
    g.circle(TRAIN_W / 2, TRAIN_TOP - 4 - rise, 3 + rise / 8, 'gray')
  }
  g.alpha(1)
  g.rect(0, TRAIN_TOP, TRAIN_W, groundY() - TRAIN_TOP, hot ? 'orange' : 'red')
  g.rect(2, TRAIN_TOP + 4, TRAIN_W - 8, 10, 'black')
  g.glow(true)
  g.circle(TRAIN_W - 3, TRAIN_TOP + 22, 3, 'white')
  g.glow(false)
  g.poly([[0, groundY()], [TRAIN_W + 6, groundY()], [TRAIN_W, groundY() - 10]], 'orange')
  for (let k = 0; k < 2; k++) {
    g.circle(3 + k * 8, groundY() - 4, 3, 'black')
    g.ring(3 + k * 8, groundY() - 4, 3, 'gray')
  }
  g.fixed(false)
}

function drawMessages(s, g, a) {
  if (s.stageT >= STAGE_TEXT_SECONDS) return
  g.fixed(true)
  g.glow(true)
  g.text(STAGE_TEXTS[a.clamp(a.stage - 1, 0, STAGE_TEXTS.length - 1)], a.W / 2, MSG_Y, 'white', { size: 2, align: 'center' })
  g.glow(false)
  g.fixed(false)
}

function drawGame(s, g, a) {
  g.clear('bg')
  drawSky(g, a)
  g.tiles(function (ch, x, y, size) {
    drawTile(g, ch, x, y, size)
  })
  drawFinish(g, a)
  a.players.forEach(function (p) {
    drawRunner(s, g, a, p)
  })
  // Deux coureurs voisins à l'écran ont toujours leurs pseudos à deux hauteurs différentes (B6).
  const byX = a.players.map(function (p) {
    return p.id
  }).sort(function (i, j) {
    return s.runners[i].x - s.runners[j].x
  })
  a.players.forEach(function (p) {
    drawTag(s, g, a, p, TAG_LIFT[byX.indexOf(p.id) % TAG_LIFT.length])
  })
  drawTrain(g, a)
  drawMessages(s, g, a)
}

// Robot : il saute au bord d'un trou, un peu avant une caisse ou des pics, sous les pièces hautes, et rate parfois.
const BOT_GAP_LEAD = 6
const BOT_WALL_LEAD = 0.2
const BOT_COIN_LEAD = 0.28
const BOT_HOLD_AHEAD = 0.6
const BOT_SCAN_MAX = 90
const BOT_BLUNDER = 0.03

// Pseudo-hasard pur (instant, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, id) {
  const n = Math.sin(Math.floor(a.frame / BOT_SLOW_FRAMES) * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function threatKind(a, x, r) {
  if (a.map.at(x, groundY() + 1) !== SOLID) return 'gap'
  const tile = a.map.at(x, r.y + BODY_H - 1)
  if (tile === SOLID || tile === HAZARD) return 'wall'
  if (a.map.at(x, groundY() - COIN_HIGH * TILE + TILE / 2) === COIN) return 'coin'
  return null
}

// Première menace devant le coureur, { dist, kind }, ou null si la voie est libre sur BOT_SCAN_MAX pixels.
function scanAhead(a, r) {
  for (let dx = 0; dx <= BOT_SCAN_MAX; dx += TILE / 2) {
    const kind = threatKind(a, r.x + BODY_W + dx, r)
    if (kind !== null) return { dist: dx, kind: kind }
  }
  return null
}

// En l'air, il maintient tant qu'un obstacle reste devant ; au sol, il relâche une image sur deux pour réappuyer.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const r = s.runners[id]
  if (r === undefined || r.floating) return { a: false }
  const next = scanAhead(a, r)
  const speed = s.speed + CATCH_UP / 2
  if (!r.ground) return { a: r.vy < 0 && next !== null && next.dist <= speed * BOT_HOLD_AHEAD }
  const noise = botNoise(a, id)
  if (next === null || noise < BOT_BLUNDER || (a.frame + id) % 2 === 1) return { a: false }
  const lead = next.kind === 'gap' ? BOT_GAP_LEAD : speed * (next.kind === 'wall' ? BOT_WALL_LEAD : BOT_COIN_LEAD)
  return { a: next.dist <= lead * (1 + (noise - 0.5) * BOT_LOOK_SPREAD) }
}

Arcadian.game({
  title: 'Cavale Express',
  tagline: 'Saute, ramasse les pièces et ne te fais pas rattraper par le train',
  players: { min: 2, max: 8 },
  controls: 'tap',
  duration: 180,
  genre: ['course', 'reflexe'],
  tags: ['train', 'plateforme', 'sauts', 'pieces', 'defilement'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La légende de `a` redit le a.tell du début de manche
  // (TELL_TEXT, C5) ; le maintien, qui règle la hauteur du saut, va dans les astuces (S4). Textes en toutes lettres.
  howto: {
    aim: 'Fais plus de points que les autres, niveau après niveau',
    pad: { a: 'Sauter' },
    tips: [
      'Maintiens le bouton pour sauter plus haut',
      'Une pièce rapporte, être rattrapé te coûte 3 points',
    ],
  },
  format: 'adventure',
  goal: 'versus',
  stages: 3,
  world: { w: 2720, h: 184 },
  camera: 'scroll',
  style: 'synthwave',
  music: 'course',
  options: {
    venue: { label: 'Nom de la gare', type: 'text', max: 12, default: 'GRANDVAL' },
    speed: { label: 'Vitesse train', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
  },
  init: initState,
  stage: startStage,
  update: updateGame,
  draw: drawGame,
  bot: botInput,
})
