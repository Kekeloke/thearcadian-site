// Colonnes Néon : jeu officiel Arcadian, exemple de référence du tour par tour pour le Studio.
// Rôle : chacun à son tour choisit une colonne et y lâche un jeton à sa couleur ; trois jetons alignés ou plus
//   éclatent, ceux du dessus retombent et peuvent enchaîner une cascade qui rapporte davantage.
// Contrat : sdk/SPEC.md, règles A à N (§12 tour par tour, coup résolu par a.endTurn(wait)). §13 sans objet : tout
//   est public sur l'écran commun, `phone` n'est pas définie et le téléphone reste une simple manette.
// Invariants : la grille `s.grid` est tassée vers le bas hors animation ; un coup se résout en 1,5 s au plus (M8) ;
//   tout ce qui change vit dans `s`, tout réglage est une constante nommée ci-dessous.
// Testé par : node sdk/validator/cli.js sdk/games/colonnes-neon.js, puis node scripts/make-shots.js colonnes-neon.

const COLS = 9
const ROWS = 7
const CELL = 18
const BOARD_X = 79
const BOARD_Y = 40
const BOARD_W = COLS * CELL
const BOARD_H = ROWS * CELL
// Le curseur flotte au-dessus du cadre ; un jeton lâché part de là et traverse le haut du cadre (F11).
const FRAME_PAD = 2
const CURSOR_LIFT = 2
const CURSOR_Y = BOARD_Y - CELL / 2 - CURSOR_LIFT
const TOKEN_R = 7
const TOKEN_CORE_R = 4
const TOKEN_CORE_ALPHA = 0.35
const HOLE_RING_ALPHA = 0.3
const GUIDE_ALPHA = 0.12
const GHOST_ALPHA = 0.7
const POP_BLINK_HZ = 10
const PREVIEW_BLINK_HZ = 3
const PREVIEW_DIM_ALPHA = 0.35
const POP_RING_GROW = 5
const DENY_CROSS = 5
const LAST_BLINK_HZ = 2
const BANNER_ALPHA = 0.6
const FINALE_STRIP_H = 15
const AVATAR_SIZE = 14
const AVATAR_Y0 = 62
const AVATAR_GAP = 56
const TAG_GAP = 13
const TURN_RING_R = 11
const PILLAR_W = 5
const PILLAR_TOP = 22
const PILLAR_ALPHA = 0.35
// Abscisses des colonnes de décor : deux dans chaque bande latérale de 79 pixels, loin des bords (F9).
const PILLAR_XS = [9, 65, 250, 306]
const GLINT_OFFSET = 4
const EMPTY = -1
const MATCH_MIN = 3
// Plus long alignement possible : la grille est plus large que haute.
const MAX_RUN = COLS
// Les quatre directions d'alignement : ligne, colonne et les deux diagonales.
const DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]]

// NOTE 2026-11 : l'animation se joue en vrai temps mais la résolution entière tient dans RESOLVE_WAIT (M8) :
// passé RESOLVE_BUDGET, les étapes restantes d'une longue cascade se jouent instantanément.
const FALL_SPEED = 420
const POP_SECONDS = 0.3
const RESOLVE_BUDGET = 1.3
const RESOLVE_WAIT = 1.5
const MOVE_REPEAT_SECONDS = 0.18
const DENY_SECONDS = 0.3

const POINTS_PER_TOKEN = 1
const FINALE_FROM = 2 / 3
const FINALE_MULTIPLIER = 2
const LAST_SECONDS = 10
const FINALE_TEXT_SECONDS = 2
const PREFILL_ROWS = 2
const PREFILL_TRIES = 50
// Sous deux lignes pleines de jetons, le coup suivant amène un renfort. À 2 et 4 joueurs, la grille de départ n'en a
// que 16 (une case vide par ligne) : le premier coup peut déjà en amener un.
const REINFORCE_BELOW = COLS * PREFILL_ROWS

const CENTER_COL = 4
const SFX_GAP_FRAMES = 9
const BURST_PER_TOKEN = 6
const CASCADE_SHAKE = 3
const CASCADE_SHAKE_SECONDS = 0.25
const SIDE_W = BOARD_X
const BANNER_Y = 170

const BOT_THINK_SECONDS = 0.7
const BOT_ATTACK_WEIGHT = 3
const BOT_BLOCK_WEIGHT = 2
const BOT_BUILD_WEIGHT = 1
const BOT_CENTER_WEIGHT = 0.2

function cellIndex(col, row) {
  return row * COLS + col
}

// Hors de la grille, une case compte comme vide : les alignements s'arrêtent au bord.
function cellAt(grid, col, row) {
  const inside = col >= 0 && col < COLS && row >= 0 && row < ROWS
  return inside ? grid[cellIndex(col, row)] : EMPTY
}

// Ligne où tomberait un jeton lâché dans la colonne, ou -1 si elle est pleine : la grille est tassée vers le bas.
function landingRow(grid, col) {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (grid[cellIndex(col, row)] === EMPTY) return row
  }
  return -1
}

// Nombre de jetons du même propriétaire à partir de (col, row) dans la direction dir, cette case comprise.
function runLength(grid, col, row, dir) {
  const owner = cellAt(grid, col, row)
  for (let k = 1; k < MAX_RUN; k++) {
    if (cellAt(grid, col + dir[0] * k, row + dir[1] * k) !== owner) return k
  }
  return MAX_RUN
}

// Indices des cases qui éclatent : toute case prise dans un alignement d'au moins MATCH_MIN jetons d'un même joueur.
function findMatches(grid) {
  const marked = []
  for (let i = 0; i < grid.length; i++) {
    const owner = grid[i]
    if (owner === EMPTY) continue
    const col = i % COLS
    const row = Math.floor(i / COLS)
    DIRECTIONS.forEach(function (dir) {
      // On ne compte un alignement qu'à partir de sa première case, pour ne pas le mesurer plusieurs fois.
      if (cellAt(grid, col - dir[0], row - dir[1]) === owner) return
      const length = runLength(grid, col, row, dir)
      if (length < MATCH_MIN) return
      for (let k = 0; k < length; k++) {
        const at = cellIndex(col + dir[0] * k, row + dir[1] * k)
        if (marked.indexOf(at) < 0) marked.push(at)
      }
    })
  }
  return marked
}

// Tasse chaque colonne vers le bas ; le décalage dessiné de chaque jeton déplacé vaut la hauteur de sa chute (F11).
function applyGravity(s) {
  for (let col = 0; col < COLS; col++) {
    let target = ROWS - 1
    for (let row = ROWS - 1; row >= 0; row--) {
      const owner = s.grid[cellIndex(col, row)]
      if (owner === EMPTY) continue
      s.grid[cellIndex(col, row)] = EMPTY
      s.offset[cellIndex(col, row)] = 0
      s.grid[cellIndex(col, target)] = owner
      s.offset[cellIndex(col, target)] = (target - row) * CELL
      target--
    }
  }
}

// Cases des jetons de `owner` qui éclateraient s'il lâchait un jeton dans `col`, null si la colonne est pleine.
// Fonction pure : l'aperçu du coup et le robot s'en servent sans toucher à l'état.
function matchesAfterDrop(grid, col, owner) {
  const row = landingRow(grid, col)
  if (row < 0) return null
  const copy = grid.slice()
  copy[cellIndex(col, row)] = owner
  return findMatches(copy).filter(function (i) { return copy[i] === owner })
}

// Nombre de ces jetons, -1 si la colonne est pleine : le robot s'en sert pour viser et pour bloquer.
function popsAfterDrop(grid, col, owner) {
  const cells = matchesAfterDrop(grid, col, owner)
  return cells ? cells.length : -1
}

// Dernier tiers de la manche : chaque point compte double, l'enjeu monte (M12).
function isFinale(a) {
  return a.t >= (a.t + a.timeLeft) * FINALE_FROM
}

// Garde-fou H2 : un son au plus tous les SFX_GAP_FRAMES pas, même quand une longue cascade se résout d'un coup.
function playSfx(s, a, name) {
  if (a.frame - s.sfxFrame < SFX_GAP_FRAMES) return
  s.sfxFrame = a.frame
  a.sfx(name)
}

function cellCenter(i) {
  return { x: BOARD_X + (i % COLS) * CELL + CELL / 2, y: BOARD_Y + Math.floor(i / COLS) * CELL + CELL / 2 }
}

// Chaque propriétaire marque ses jetons éclatés, multipliés par le rang de la cascade et doublés en fin de manche :
// celui qui est en retard peut revenir (E6).
function awardPops(s, a, cells) {
  const multiplier = s.chain * (isFinale(a) ? FINALE_MULTIPLIER : 1)
  a.players.forEach(function (p) {
    const mine = cells.filter(function (i) { return s.grid[i] === p.id })
    if (mine.length === 0) return
    const points = mine.length * POINTS_PER_TOKEN * multiplier
    a.addScore(p, points)
    let sumX = 0
    let sumY = 0
    mine.forEach(function (i) {
      const c = cellCenter(i)
      sumX += c.x
      sumY += c.y
      a.burst(c.x, c.y, p.color, BURST_PER_TOKEN)
    })
    a.popup(Math.round(sumX / mine.length), Math.round(sumY / mine.length), '+' + points, p.color)
  })
  if (s.chain > 1) {
    a.shake(CASCADE_SHAKE, CASCADE_SHAKE_SECONDS)
    a.popup(BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2, 'CASCADE X' + s.chain, 'white')
  }
  playSfx(s, a, s.chain > 1 ? 'power' : 'coin')
}

function finishMove(s, a) {
  if (s.chain === 0) playSfx(s, a, 'bounce')
  s.chain = 0
  // NOTE 2026-11 : sans renfort, les éclats vidaient la grille (5 jetons sur 63 à 2 joueurs, 11 à 3, mesuré sur
  // 40 manches) : presque plus de cascades ni de vrai choix (M9, M12). Un renfort au plus par coup, avant que la
  // main passe, et seulement avec l'option des jetons offerts.
  if (a.opt.prefill && !s.reinforced && tokenCount(s.grid) < REINFORCE_BELOW && dropReinforcement(s, a)) {
    s.reinforced = true
    s.phase = 'fall'
    return
  }
  s.phase = 'idle'
  // Plateau calme avant la fin de l'attente : la main passe tout de suite au suivant (SPEC §12).
  if (a.turn.resolving) a.endTurn()
  // Grille pleine : plus aucun coup possible, la manche s'arrête avant le chrono.
  if (firstFreeColumn(s.grid) < 0) a.end()
}

function startPops(s, a) {
  const cells = findMatches(s.grid)
  if (cells.length === 0) {
    finishMove(s, a)
    return
  }
  s.chain++
  awardPops(s, a, cells)
  s.popCells = cells
  s.popT = POP_SECONDS
  s.phase = 'pop'
}

function stepFall(s, a, rush) {
  let moving = false
  for (let i = 0; i < s.offset.length; i++) {
    if (s.offset[i] <= 0) continue
    s.offset[i] = rush ? 0 : Math.max(0, s.offset[i] - FALL_SPEED * a.dt)
    if (s.offset[i] > 0) moving = true
  }
  if (!moving) startPops(s, a)
}

function stepPop(s, a, rush) {
  s.popT = rush ? 0 : s.popT - a.dt
  if (s.popT > 0) return
  s.popCells.forEach(function (i) { s.grid[i] = EMPTY })
  s.popCells = []
  applyGravity(s)
  s.phase = 'fall'
}

// La chute et les éclats avancent à chaque pas, que ce soit le tour de quelqu'un ou non.
function stepResolution(s, a) {
  if (s.phase === 'idle') return
  s.resolveT += a.dt
  const rush = s.resolveT >= RESOLVE_BUDGET
  if (s.phase === 'fall') stepFall(s, a, rush)
  else stepPop(s, a, rush)
}

function firstFreeColumn(grid) {
  for (let col = 0; col < COLS; col++) {
    if (landingRow(grid, col) >= 0) return col
  }
  return -1
}

// Un coup joué : le jeton part de la ligne du curseur et tombe jusqu'à sa case ; la main passe au suivant après
// la chute et les cascades, 1,5 s au plus (M8). Refusé si la colonne est pleine ou le plateau encore en mouvement.
function playMove(s, a, p, col) {
  const row = landingRow(s.grid, col)
  if (row < 0 || s.phase !== 'idle') return false
  const i = cellIndex(col, row)
  s.grid[i] = p.id
  s.offset[i] = (row + 1) * CELL + CURSOR_LIFT
  s.phase = 'fall'
  s.resolveT = 0
  s.reinforced = false
  a.endTurn(RESOLVE_WAIT)
  return true
}

// Un appui déplace d'une colonne tout de suite (C9) ; un appui maintenu répète le pas.
function moveCursor(s, a, p) {
  const x = a.input(p).x
  const fresh = x !== 0 && x !== s.lastX
  s.lastX = x
  if (x === 0) return
  s.holdT = fresh ? MOVE_REPEAT_SECONDS : s.holdT - a.dt
  if (!fresh && s.holdT > 0) return
  if (!fresh) s.holdT = MOVE_REPEAT_SECONDS
  const col = a.clamp(s.cols[p.id] + x, 0, COLS - 1)
  // Contre le bord, l'appui ne déplace rien : la croix rouge le dit quand même (C8).
  if (fresh && col === s.cols[p.id]) s.denyT = DENY_SECONDS
  s.cols[p.id] = col
}

function stepTimers(s, a) {
  s.denyT = Math.max(0, s.denyT - a.dt)
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  if (!s.finale && isFinale(a)) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) {
    s.lastCall = true
    playSfx(s, a, 'blip')
  }
}

// Une ligne de la grille à parts égales (B3) : autant de jetons pour chacun, les colonnes en trop restent vides.
function shareLine(a) {
  const n = a.players.length
  const each = Math.floor(COLS / n)
  const line = []
  for (let col = 0; col < COLS; col++) line.push(col < each * n ? col % n : EMPTY)
  return line
}

function tokenCount(grid) {
  return grid.filter(function (owner) { return owner !== EMPTY }).length
}

// Renfort : une ligne à parts égales tombe du haut du cadre. Un tirage qui offrirait un alignement tout fait, ou qui
// viserait une colonne pleine, est refait : le renfort ne donne aucun point, il redonne de la matière aux cascades.
function dropReinforcement(s, a) {
  const line = shareLine(a)
  for (let t = 0; t < PREFILL_TRIES; t++) {
    const copy = s.grid.slice()
    let fits = true
    a.shuffle(line).forEach(function (owner, col) {
      const row = landingRow(copy, col)
      if (owner === EMPTY) return
      if (row < 0) fits = false
      else copy[cellIndex(col, row)] = owner
    })
    if (!fits || findMatches(copy).length > 0) continue
    copy.forEach(function (owner, i) {
      if (owner === s.grid[i]) return
      s.grid[i] = owner
      s.offset[i] = (Math.floor(i / COLS) + 1) * CELL + CURSOR_LIFT
    })
    return true
  }
  return false
}

// Bas de grille garni de PREFILL_ROWS lignes tirées au sort, autant de jetons pour chacun (B3) : on marque vite (E4)
// et les cascades viennent tôt. Un tirage qui contient déjà un alignement est refait ; à défaut, la grille reste vide.
function prefillBottom(s, a) {
  const line = shareLine(a)
  for (let t = 0; t < PREFILL_TRIES; t++) {
    for (let r = 0; r < PREFILL_ROWS; r++) {
      a.shuffle(line).forEach(function (owner, col) { s.grid[cellIndex(col, ROWS - 1 - r)] = owner })
    }
    applyGravity(s)
    s.offset.fill(0)
    if (findMatches(s.grid).length === 0) return
    s.grid.fill(EMPTY)
  }
}

function initState(a) {
  const s = {
    grid: new Array(COLS * ROWS).fill(EMPTY),
    offset: new Array(COLS * ROWS).fill(0),
    cols: a.players.map(function () { return CENTER_COL }),
    phase: 'idle', chain: 0, popCells: [], popT: 0, resolveT: 0,
    lastX: 0, holdT: 0, denyT: 0,
    finale: false, finaleT: 0, lastCall: false, told: false, sfxFrame: -SFX_GAP_FRAMES, reinforced: false,
  }
  if (a.opt.prefill) prefillBottom(s, a)
  return s
}

function updateRound(s, a) {
  if (!s.told) {
    s.told = true
    a.players.forEach(function (p) { a.tell(p, 'A = LÂCHER') })
  }
  stepTimers(s, a)
  stepResolution(s, a)
  const p = a.turn.player
  if (!p) return
  moveCursor(s, a, p)
  if (a.pressed(p, 'a') && !playMove(s, a, p, s.cols[p.id])) {
    s.denyT = DENY_SECONDS
    playSfx(s, a, 'blip')
  }
}

// Chaque joueur retrouve sa colonne ; la répétition d'appui repart de zéro pour ne pas glisser d'un tour à l'autre.
function startTurn(s) {
  s.lastX = 0
  s.holdT = 0
}

// Chrono tombé : le jeton part dans la colonne du curseur, ou dans la première colonne libre (M6).
function playTimeout(s, p, a) {
  const col = landingRow(s.grid, s.cols[p.id]) >= 0 ? s.cols[p.id] : firstFreeColumn(s.grid)
  if (col >= 0) playMove(s, a, p, col)
}

function colCenterX(col) {
  return BOARD_X + col * CELL + CELL / 2
}

// Le joueur qui a la main, ou null pendant la résolution d'un coup : son curseur n'a alors rien à montrer.
function activePlayer(a) {
  return a.turn.player && !a.turn.resolving ? a.turn.player : null
}

// Cadre bleu, violet dès la finale aux points doublés, orange clignotant dans les dix dernières secondes (D6, D7).
function frameColor(s, a) {
  if (a.timeLeft <= LAST_SECONDS) return Math.floor(a.t * LAST_BLINK_HZ * 2) % 2 === 0 ? 'orange' : 'purple'
  return s.finale ? 'purple' : 'blue'
}

// Deux colonnes de néon de chaque côté de la grille : le décor du titre, dans une couleur qu'aucun joueur ne porte (B5).
function drawPillars(g) {
  const bottom = BOARD_Y + BOARD_H
  PILLAR_XS.forEach(function (x) {
    g.alpha(PILLAR_ALPHA)
    g.rect(x, PILLAR_TOP, PILLAR_W, bottom - PILLAR_TOP, 'purple')
    g.alpha(1)
    g.line(x + 2, PILLAR_TOP, x + 2, bottom, 'purple')
    g.rect(x - 1, PILLAR_TOP - 2, PILLAR_W + 2, 2, 'purple')
    g.rect(x - 1, bottom, PILLAR_W + 2, 2, 'purple')
  })
}

function drawBoard(s, g, a) {
  const x = BOARD_X - FRAME_PAD
  const y = BOARD_Y - FRAME_PAD
  const w = BOARD_W + 2 * FRAME_PAD
  const h = BOARD_H + 2 * FRAME_PAD
  g.rect(x, y, w, h, 'panel')
  g.glow(true)
  g.frame(x, y, w, h, frameColor(s, a))
  g.glow(false)
  for (let i = 0; i < COLS * ROWS; i++) {
    const c = cellCenter(i)
    g.circle(c.x, c.y, TOKEN_R, 'bg')
    g.alpha(HOLE_RING_ALPHA)
    g.ring(c.x, c.y, TOKEN_R, 'blue')
    g.alpha(1)
  }
}

// La colonne visée et la case d'arrivée, à la couleur du joueur du tour : on voit ce qu'il peut faire (M7).
function drawGuide(s, g, a) {
  const p = activePlayer(a)
  if (!p) return
  const col = s.cols[p.id]
  g.alpha(GUIDE_ALPHA)
  g.rect(BOARD_X + col * CELL, BOARD_Y, CELL, BOARD_H, p.color)
  g.alpha(1)
  const row = landingRow(s.grid, col)
  if (row < 0 || s.phase !== 'idle') return
  const c = cellCenter(cellIndex(col, row))
  g.alpha(GHOST_ALPHA)
  g.ring(c.x, c.y, TOKEN_R, p.color)
  g.ring(c.x, c.y, TOKEN_R - 2, p.color)
  g.alpha(1)
}

// Jeton néon : disque plein, cœur assombri et reflet blanc, en formes pleines sans dégradé (F4).
function drawToken(g, x, y, color) {
  g.circle(x, y, TOKEN_R, color)
  g.alpha(TOKEN_CORE_ALPHA)
  g.circle(x, y, TOKEN_CORE_R, 'bg')
  g.alpha(1)
  g.rect(x - GLINT_OFFSET, y - GLINT_OFFSET, 2, 2, 'white')
}

function drawTokens(s, g, a) {
  const flash = Math.floor(s.popT * POP_BLINK_HZ * 2) % 2 === 0
  for (let i = 0; i < s.grid.length; i++) {
    const owner = a.players[s.grid[i]]
    if (!owner) continue
    const c = cellCenter(i)
    const y = Math.round(c.y - s.offset[i])
    const popping = s.phase === 'pop' && s.popCells.indexOf(i) >= 0
    drawToken(g, c.x, y, popping && flash ? 'white' : owner.color)
    if (popping) g.ring(c.x, y, Math.round(TOKEN_R + (1 - s.popT / POP_SECONDS) * POP_RING_GROW), 'white')
  }
}

// Les jetons qu'éclaterait le lâcher visé clignotent en blanc : le joueur voit son coup avant de le jouer, et ceux
// qui attendent le voient venir (M7, M9). Plateau calme seulement : en pleine cascade, l'aperçu mentirait.
function drawPreview(s, g, a) {
  const p = activePlayer(a)
  if (!p || s.phase !== 'idle') return
  const cells = matchesAfterDrop(s.grid, s.cols[p.id], p.id)
  if (!cells || cells.length === 0) return
  g.alpha(Math.floor(a.t * PREVIEW_BLINK_HZ * 2) % 2 === 0 ? 1 : PREVIEW_DIM_ALPHA)
  cells.forEach(function (i) {
    const c = cellCenter(i)
    g.ring(c.x, c.y, TOKEN_R + 1, 'white')
    g.ring(c.x, c.y, TOKEN_R, 'white')
  })
  g.alpha(1)
}

// Le jeton du joueur du tour flotte au-dessus de sa colonne ; une croix rouge dit qu'un lâcher est refusé (C8).
function drawCursor(s, g, a) {
  const p = activePlayer(a)
  if (!p) return
  const x = colCenterX(s.cols[p.id])
  g.glow(true)
  drawToken(g, x, CURSOR_Y, p.color)
  g.glow(false)
  if (s.denyT <= 0) return
  g.line(x - DENY_CROSS, CURSOR_Y - DENY_CROSS, x + DENY_CROSS, CURSOR_Y + DENY_CROSS, 'red')
  g.line(x - DENY_CROSS, CURSOR_Y + DENY_CROSS, x + DENY_CROSS, CURSOR_Y - DENY_CROSS, 'red')
}

// Places fixes de part et d'autre de la grille, deux par côté : pairs à gauche, impairs à droite.
function seatOf(a, p) {
  const left = p.id % 2 === 0
  return {
    x: Math.round(left ? SIDE_W / 2 : a.W - SIDE_W / 2),
    y: AVATAR_Y0 + Math.floor(p.id / 2) * AVATAR_GAP,
  }
}

// Chaque joueur garde son avatar et son nom à l'écran (B4, B6) ; celui qui a la main porte un anneau à sa couleur.
function drawSeats(s, g, a) {
  const active = activePlayer(a)
  a.players.forEach(function (p) {
    const seat = seatOf(a, p)
    if (active && active.id === p.id) {
      g.glow(true)
      g.ring(seat.x, seat.y, TURN_RING_R, p.color)
      g.glow(false)
    }
    g.avatar(p, seat.x, seat.y, AVATAR_SIZE)
    g.tag(p, seat.x, seat.y + TAG_GAP)
  })
}

function drawTexts(s, g, a) {
  g.alpha(BANNER_ALPHA)
  g.text(a.opt.banner, a.W / 2, BANNER_Y, 'white', { align: 'center' })
  g.alpha(1)
  if (s.finaleT <= 0) return
  const y = BOARD_Y + BOARD_H / 2
  g.rect(BOARD_X, y - FINALE_STRIP_H / 2, BOARD_W, FINALE_STRIP_H, 'panel')
  g.glow(true)
  g.text('POINTS DOUBLÉS', a.W / 2, y - 3, 'white', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawPillars(g)
  drawBoard(s, g, a)
  drawGuide(s, g, a)
  drawTokens(s, g, a)
  drawPreview(s, g, a)
  drawSeats(s, g, a)
  drawCursor(s, g, a)
  drawTexts(s, g, a)
}

// L'adversaire qui jouera juste après p : c'est le seul qu'il est urgent de bloquer, les autres auront changé la grille.
function nextOpponent(a, p) {
  const n = a.players.length
  for (let d = 1; d < n; d++) {
    const q = a.players[(p.id + d) % n]
    if (!a.isOut(q) && a.connected(q)) return q
  }
  return null
}

// Jetons de `owner` autour de la case (col, row) : plus il y en a, plus le coup prépare un alignement.
function ownNeighbours(grid, col, row, owner) {
  let count = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx !== 0 || dy !== 0) && cellAt(grid, col + dx, row + dy) === owner) count++
    }
  }
  return count
}

// Ce que vaut une colonne pour le robot : ses propres éclats d'abord, puis l'alignement qu'il y vole au prochain joueur,
// puis ce que le coup prépare, enfin la proximité du centre, d'où partent le plus d'alignements. -1 si elle est pleine.
function columnValue(s, a, p, col) {
  const row = landingRow(s.grid, col)
  if (row < 0) return -1
  const own = popsAfterDrop(s.grid, col, p.id)
  const next = nextOpponent(a, p)
  const threat = next ? popsAfterDrop(s.grid, col, next.id) : 0
  const build = ownNeighbours(s.grid, col, row, p.id)
  const center = COLS - Math.abs(col - CENTER_COL)
  return own * BOT_ATTACK_WEIGHT + threat * BOT_BLOCK_WEIGHT + build * BOT_BUILD_WEIGHT + center * BOT_CENTER_WEIGHT
}

function bestColumn(s, a, p) {
  let best = s.cols[p.id]
  let bestValue = -1
  for (let col = 0; col < COLS; col++) {
    const value = columnValue(s, a, p, col)
    if (value > bestValue) {
      best = col
      bestValue = value
    }
  }
  return best
}

// Le robot réfléchit un instant, glisse jusqu'à la meilleure colonne puis lâche, plateau calme seulement.
// Il ne lit que la grille, publique, et ne modifie pas l'état.
function botInput(s, p, a) {
  if (a.turn.seconds - a.turn.timeLeft < BOT_THINK_SECONDS) return { x: 0, a: false }
  const target = bestColumn(s, a, p)
  const col = s.cols[p.id]
  if (target !== col) return { x: target > col ? 1 : -1, a: false }
  return { x: 0, a: s.phase === 'idle' }
}

Arcadian.game({
  title: 'Colonnes Néon',
  tagline: 'Aligne trois jetons de ta couleur pour les faire éclater',
  players: { min: 2, max: 4 },
  controls: 'lr+a',
  duration: 120,
  genre: 'strategie',
  tags: ['jetons', 'alignement', 'cascades', 'plateau'],
  mode: 'turns',
  turn: { seconds: 8 },
  // NOTE 2026-11 : fiche de la soirée (SPEC §18). La légende de A reprend le a.tell du début de manche (S6) ; la
  // flèche déplace le curseur d'une colonne à chaque appui, la partie se gagne aux points (cascade et finale incluses).
  howto: {
    aim: 'Marque le plus de points en faisant éclater tes jetons',
    pad: { lr: 'Choisir la colonne', a: 'Lâcher' },
    tips: ['Les jetons qui clignotent vont éclater si tu lâches', 'Vise les cascades : elles multiplient les points'],
  },
  options: {
    banner: { label: 'Message', type: 'text', max: 16, default: 'ALIGNE 3' },
    // Jetons de départ et renforts : éteinte, la grille ne contient que ce que les joueurs y lâchent.
    prefill: { label: 'Jetons offerts', type: 'toggle', default: true, labels: { true: 'Jetons offerts', false: 'Grille vide' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  turnStart: startTurn,
  timeout: playTimeout,
  bot: botInput,
})
