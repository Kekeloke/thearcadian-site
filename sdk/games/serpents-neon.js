// Serpents Néon : jeu officiel Arcadian et exemple de référence pour le Studio.
// Rôle : serpents de 2 à 8 joueurs sur une grille ; manger rapporte, piéger un rival aussi, on revient après un choc.
// Contrat : sdk/SPEC.md (Arcadian.game, règles A à L) ; le pseudo suit chaque serpent toute la manche (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// hasard par a.rand() seulement ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/serpents-neon.js ; node scripts/make-shots.js serpents-neon ; scripts/test-sdk.js.

// Grille fixe de 38 x 20 cases de 8 px : même à 8 joueurs, chaque serpent garde de la place (B10).
const CELL = 8
const COLS = 38
const ROWS = 20
const FIELD_X = 8
const FIELD_Y = 16

const START_LENGTH = 3
const MAX_LENGTH = 32
const START_ROW = 4
const GROW_APPLE = 1
const GROW_GOLD = 3

// Vitesse en px/s : base + palier * niveau de l'option « Vitesse » ; la finale accélère tout le monde (D6).
const SPEED_BASE = 32
const SPEED_PER_LEVEL = 8
const FINALE_SPEED = 1.25
const FINALE_FROM = 2 / 3
// Un virage demandé avant la mi-case s'applique tout de suite : le serpent répond en moins de 100 ms (C9).
const TURN_SNAP = 0.5
const TURN_QUEUE_MAX = 2

// NOTE 2026-11 : 3 s auparavant ; à 8 joueurs, les robots passaient 21 % de la manche à attendre leur retour.
const RESPAWN_SECONDS = 2
const PREVIEW_SECONDS = 1
const INVULN_SECONDS = 1.5
// Protection de départ, la même pour tous : qui n'a pas encore trouvé la croix longe le mur au lieu d'y mourir.
// NOTE 2026-11 : sans elle, un serpent laissé tout droit au départ heurtait le mur d'en face à 2,0 s pile, à tout
// effectif : la première chose qui arrivait à un débutant était sa mort.
const START_GRACE = 3
// Prolongation de la protection quand elle tomberait en pleine traversée ; seul un empilement la prolonge au-delà.
const GHOST_HOLD_MAX = 1
const SPAWN_TRIES = 50
const SPAWN_MARGIN = 3
const SPAWN_ROOM = 5

const APPLE_TRIES = 50
const GOLD_EVERY = 12
const GOLD_LIFE = 8
const GOLD_WARN = 2
const POINTS_APPLE = 1
const POINTS_GOLD = 3
const POINTS_TRAP = 2
const FINALE_MULT = 2
// Un serpent piégé se change en pommes, une case sur trois : son piégeur, tout près, se régale. Ces pommes ne
// repoussent pas et fanent vite, en clignotant avant (E11). Mur, queue ou choc de têtes : aucune pomme.
// NOTE 2026-11 : mesuré en parties de robots, les pièges ne pesaient que 4 % des points à 2 joueurs, 16 % à 8 :
// chacun mangeait dans son coin. Une dépouille à chaque mort nourrissait l'autre joueur à chaque crash : à
// 2 joueurs, le meneur à 60 s gagnait 17 manches sur 20 (13 avant). Une case sur deux donnait la moitié des
// points à 8 joueurs aux dépouilles : les pommes du terrain doivent rester le cœur du jeu.
const DROP_EVERY = 3
const DROP_LIFE = 6
const DROP_WARN = 2
const DROP_CAP = 60

const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const BLINK_SECONDS = 0.1
const GHOST_ALPHA = 0.35
const GRID_ALPHA = 0.12
const ARENA_ALPHA = 0.22
const EAT_FLASH_SECONDS = 0.25
const APPLE_POP_SECONDS = 0.3
const ARENA_MAX_CHARS = 12
const TAG_GAP = 9
// Moitié de la largeur d'un nom de 12 caractères, plus 2 px de marge (L4).
const TAG_HALF_WIDTH = 38

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Couleurs des joueurs 5 et 8 (SPEC §7) : le danger reste orange ou rouge tant que personne ne les porte (B5, F7).
const RED_PLAYER_HEX = '#ff1744'
const ORANGE_PLAYER_HEX = '#ff6b35'

// Au-delà de 4 cases libres, la place ne compte plus : le robot se laisse alors guider par les pommes.
const BOT_LOOK = 4
const BOT_ROOM_WEIGHT = 5
const BOT_FOOD_WEIGHT = 8
const BOT_SAFE_BONUS = 1000
const BOT_NOISE = 6
const BOT_NOISE_FRAMES = 30
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Têtes vues de dessus : les pupilles regardent vers l'avant ; la gauche s'obtient par flipX.
const HEAD_SIDE = ['######..', '#######.', '####wk##', '########', '########', '####wk##', '#######.', '######..']
const HEAD_UP = ['..####..', '.######.', '##k##k##', '##w##w##', '########', '########', '########', '########']
const HEAD_DOWN = ['########', '########', '########', '########', '##w##w##', '##k##k##', '.######.', '..####..']

const APPLE = ['....w..', '...w...', '.yy.yy.', 'yywyyyy', 'ywyyyyy', 'yyyyyyy', '.yyyyy.', '..yyy..']
const GOLD = ['...yy...', '...yy...', 'yyywwyyy', '.yywwyy.', '..yyyy..', '.yyyyyy.', 'yyy..yyy', 'yy....yy']

function cellPx(cx) {
  return FIELD_X + cx * CELL
}

function cellPy(cy) {
  return FIELD_Y + cy * CELL
}

function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function snakeSpeed(s, a) {
  const base = SPEED_BASE + SPEED_PER_LEVEL * a.opt.speed
  return s.finale ? base * FINALE_SPEED : base
}

function pointsWorth(s, base) {
  return s.finale ? base * FINALE_MULT : base
}

function appleTarget(a) {
  return a.opt.apples + Math.ceil(a.players.length / 2)
}

function isAlive(sn) {
  return sn.dead <= 0 && sn.body.length > 0
}

// Un serpent qui vient de réapparaître ou dont le joueur est parti traverse tout et ne gêne personne.
function isSolid(s, a, id) {
  const sn = s.snakes[id]
  return isAlive(sn) && sn.invuln <= 0 && a.connected(id)
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function bodyAt(s, x, y) {
  for (let i = 0; i < s.snakes.length; i++) {
    const body = s.snakes[i].body
    for (let k = 0; k < body.length; k++) {
      if (body[k].x === x && body[k].y === y) return i
    }
  }
  return -1
}

function appleAt(s, x, y) {
  for (let k = 0; k < s.apples.length; k++) {
    if (s.apples[k].x === x && s.apples[k].y === y) return k
  }
  return -1
}

function goldAt(s, x, y) {
  return s.gold !== null && s.gold.x === x && s.gold.y === y
}

// Cases du corps d'un serpent qui va revenir : ni pomme ni autre retour ne s'y posent pendant l'annonce.
// NOTE 2026-11 : sans cette réserve, une pomme pouvait naître sous le serpent revenu et y rester cachée.
function reservedAt(s, x, y) {
  return s.snakes.some(function (sn) {
    const sp = sn.spawn
    if (sp === null) return false
    for (let k = 0; k < START_LENGTH; k++) {
      if (sp.x - sp.dx * k === x && sp.y - sp.dy * k === y) return true
    }
    return false
  })
}

function isFreeCell(s, x, y) {
  return inBounds(x, y) && bodyAt(s, x, y) < 0 && appleAt(s, x, y) < 0 && !goldAt(s, x, y) && !reservedAt(s, x, y)
}

// 50 essais au hasard, puis un balayage borné de la grille depuis un point tiré : jamais de boucle sans fin (I4, I8).
function randomFreeCell(s, a, margin) {
  for (let k = 0; k < APPLE_TRIES; k++) {
    const x = a.randInt(margin, COLS - 1 - margin)
    const y = a.randInt(margin, ROWS - 1 - margin)
    if (isFreeCell(s, x, y)) return { x: x, y: y }
  }
  const start = a.randInt(0, COLS * ROWS - 1)
  for (let k = 0; k < COLS * ROWS; k++) {
    const i = (start + k) % (COLS * ROWS)
    if (isFreeCell(s, i % COLS, Math.floor(i / COLS))) return { x: i % COLS, y: Math.floor(i / COLS) }
  }
  return null
}

function addApple(s, a) {
  const cell = randomFreeCell(s, a, 0)
  if (cell !== null) s.apples.push({ x: cell.x, y: cell.y, bornT: a.t })
}

// Colonnes réparties sur la largeur ; un serpent sur deux part du haut vers le bas, l'autre en miroir (B3).
function startBody(slot, n) {
  const x = Math.floor(((slot + 0.5) * COLS) / n)
  const fromTop = slot % 2 === 0
  const dy = fromTop ? 1 : -1
  const headY = fromTop ? START_ROW + START_LENGTH - 1 : ROWS - START_ROW - START_LENGTH
  const body = []
  for (let k = 0; k < START_LENGTH; k++) body.push({ x: x, y: headY - dy * k })
  return { body: body, dx: 0, dy: dy }
}

function makeSnake(slot, start) {
  return {
    slot: slot,
    body: start.body,
    dx: start.dx,
    dy: start.dy,
    queue: [],
    turned: false,
    prog: 0,
    grow: 0,
    dead: 0,
    spawn: null,
    invuln: START_GRACE,
    held: 0,
    inX: 0,
    inY: 0,
    eatT: 0,
  }
}

function initState(a) {
  const n = a.players.length
  // Les places sont tirées au sort : personne ne garde la même colonne d'une manche à l'autre (B3).
  const order = a.shuffle(
    a.players.map(function (p) {
      return p.id
    })
  )
  const s = {
    snakes: a.players.map(function (p) {
      const slot = order.indexOf(p.id)
      return makeSnake(slot, startBody(slot, n))
    }),
    apples: [],
    gold: null,
    goldT: GOLD_EVERY,
    told: false,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    sfxFrames: [],
  }
  for (let k = 0; k < appleTarget(a); k++) addApple(s, a)
  return s
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'CROIX = DIRIGER')
  })
}

function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    s.finaleT = FINALE_TEXT_SECONDS
    playSfx(s, a, 'power')
    a.shake(3, 0.3)
  }
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function axis(v) {
  return v > 0 ? 1 : v < 0 ? -1 : 0
}

function isReverse(sn, x, y) {
  return x === -sn.dx && y === -sn.dy
}

function lastTurn(sn) {
  return sn.queue.length > 0 ? sn.queue[sn.queue.length - 1] : { x: sn.dx, y: sn.dy }
}

// Chaque nouvel appui entre dans une file de deux virages : un double virage rapide n'est pas perdu.
function queueTurn(sn, d) {
  if (d.x === 0 && d.y === 0) return
  const last = lastTurn(sn)
  if ((d.x === last.x && d.y === last.y) || (d.x === -last.x && d.y === -last.y)) return
  if (sn.queue.length < TURN_QUEUE_MAX) sn.queue.push({ x: d.x, y: d.y })
}

// Diagonale de la croix, lue une seule fois, quand elle apparaît : la flèche qui vient de s'ajouter
// tourne d'abord ; celle qui était déjà tenue suit, sauf si c'est la route actuelle (pouce qui glisse
// de droite à haut : un seul virage). Prise d'un coup, la diagonale prend l'axe qui fait tourner.
// NOTE 2026-11 : l'axe était choisi à chaque pas d'après la direction courante ; une diagonale tenue
// faisait tourner à chaque case, et le serpent partait en escalier sans que le joueur le veuille.
function queueDiagonal(sn, x, y, wasX, wasY) {
  const last = lastTurn(sn)
  const fromX = wasX === x && wasY === 0
  if (!fromX && !(wasY === y && wasX === 0)) return queueTurn(sn, last.x !== 0 ? { x: 0, y: y } : { x: x, y: 0 })
  const held = fromX ? { x: x, y: 0 } : { x: 0, y: y }
  queueTurn(sn, fromX ? { x: 0, y: y } : { x: x, y: 0 })
  if (held.x !== last.x || held.y !== last.y) queueTurn(sn, held)
}

// inX, inY gardent la croix brute du pas précédent : un virage ne naît que d'un changement de la croix.
function readInput(a, p, sn) {
  const input = a.input(p)
  const x = axis(input.x)
  const y = axis(input.y)
  if (x === sn.inX && y === sn.inY) return
  if (x !== 0 && y !== 0) queueDiagonal(sn, x, y, sn.inX, sn.inY)
  else queueTurn(sn, { x: x, y: y })
  sn.inX = x
  sn.inY = y
}

// Un seul virage par case : deux virages dans la même case retourneraient le serpent sur son cou.
function applyTurn(sn) {
  if (sn.turned || sn.queue.length === 0 || sn.prog >= CELL * TURN_SNAP) return
  const d = sn.queue.shift()
  if (isReverse(sn, d.x, d.y)) return
  sn.dx = d.x
  sn.dy = d.y
  sn.turned = true
}

// Pendant sa protection, un serpent ne meurt pas contre un mur : il le longe vers le centre.
function slideAlongWall(sn) {
  const head = sn.body[0]
  if (sn.dx !== 0) {
    sn.dx = 0
    sn.dy = head.y < ROWS / 2 ? 1 : -1
  } else {
    sn.dy = 0
    sn.dx = head.x < COLS / 2 ? 1 : -1
  }
  sn.queue = []
}

function tickTimers(a, sn) {
  sn.invuln = Math.max(0, sn.invuln - a.dt)
  sn.eatT = Math.max(0, sn.eatT - a.dt)
}

// Case tenue par un corps solide ; la queue d'un serpent qui avance sans grandir se libère au même pas.
function blockerAt(s, a, x, y, movers) {
  for (let i = 0; i < s.snakes.length; i++) {
    if (!isSolid(s, a, i)) continue
    const sn = s.snakes[i]
    const freesTail = movers.indexOf(i) >= 0 && sn.grow === 0
    const last = freesTail ? sn.body.length - 1 : sn.body.length
    for (let k = 0; k < last; k++) {
      if (sn.body[k].x === x && sn.body[k].y === y) return i
    }
  }
  return -1
}

function sameCell(c1, c2) {
  return c1.x === c2.x && c1.y === c2.y
}

// Deux têtes qui visent la même case au même pas, ou qui échangent leurs cases, se percutent :
// les deux perdent et personne ne marque (E10).
// NOTE 2026-11 : l'échange passait par blockerAt, qui voyait la tête de l'autre comme un corps :
// les deux serpents mouraient et marquaient chacun les points du piège.
function headOn(s, a, movers, targets, k, swapOnly) {
  const myHead = s.snakes[movers[k]].body[0]
  for (let j = 0; j < movers.length; j++) {
    if (j === k || !isSolid(s, a, movers[j])) continue
    if (!swapOnly && sameCell(targets[j], targets[k])) return true
    if (sameCell(targets[j], myHead) && sameCell(targets[k], s.snakes[movers[j]].body[0])) return true
  }
  return false
}

function planTarget(sn) {
  const head = sn.body[0]
  if (sn.invuln > 0 && !inBounds(head.x + sn.dx, head.y + sn.dy)) slideAlongWall(sn)
  return { x: head.x + sn.dx, y: head.y + sn.dy }
}

function crashCause(s, a, movers, targets, k) {
  const id = movers[k]
  const t = targets[k]
  if (s.snakes[id].invuln > 0) return null
  if (!inBounds(t.x, t.y)) return { by: -1 }
  const by = blockerAt(s, a, t.x, t.y, movers)
  if (by >= 0 && !headOn(s, a, movers, targets, k, true)) return { by: by === id ? -1 : by }
  return by >= 0 || headOn(s, a, movers, targets, k, false) ? { by: -1 } : null
}

// Tous les serpents qui changent de case au même pas sont jugés sur la même photo du terrain : l'ordre des joueurs ne compte pas.
function resolveSteps(s, a, movers) {
  const targets = movers.map(function (id) {
    return planTarget(s.snakes[id])
  })
  const causes = movers.map(function (id, k) {
    return crashCause(s, a, movers, targets, k)
  })
  movers.forEach(function (id, k) {
    if (causes[k] !== null) killSnake(s, a, id, causes[k].by)
  })
  movers.forEach(function (id, k) {
    if (causes[k] === null) moveSnake(s, a, id, targets[k])
  })
}

function cellCenter(c) {
  return { x: cellPx(c.x) + CELL / 2, y: cellPy(c.y) + CELL / 2 }
}

function feed(s, a, id, grow, points, sound) {
  const sn = s.snakes[id]
  const at = cellCenter(sn.body[0])
  sn.grow += grow
  sn.eatT = EAT_FLASH_SECONDS
  a.addScore(id, points)
  a.popup(at.x, at.y - 6, '+' + points, a.players[id].color)
  a.burst(at.x, at.y, 'yellow', 6 + grow * 4)
  playSfx(s, a, sound)
  a.rumble(id, 60)
}

function eatAt(s, a, id) {
  const head = s.snakes[id].body[0]
  const k = appleAt(s, head.x, head.y)
  if (k >= 0) {
    const eaten = s.apples.splice(k, 1)[0]
    feed(s, a, id, GROW_APPLE, pointsWorth(s, POINTS_APPLE), 'coin')
    // Seules les pommes du terrain repoussent ; celles d'une dépouille sont un festin d'un moment.
    if (!eaten.drop) addApple(s, a)
  }
  if (goldAt(s, head.x, head.y)) {
    s.gold = null
    s.goldT = GOLD_EVERY
    feed(s, a, id, GROW_GOLD, pointsWorth(s, POINTS_GOLD), 'power')
  }
}

function moveSnake(s, a, id, t) {
  const sn = s.snakes[id]
  sn.prog = Math.max(0, sn.prog - CELL)
  sn.turned = false
  sn.body.unshift({ x: t.x, y: t.y })
  if (sn.body.length > MAX_LENGTH) sn.grow = 0
  if (sn.grow > 0) sn.grow -= 1
  else sn.body.pop()
  eatAt(s, a, id)
}

function awardTrap(s, a, by, at) {
  const points = pointsWorth(s, POINTS_TRAP)
  a.addScore(by, points)
  a.popup(at.x, Math.max(a.top + 4, at.y - 8), '+' + points, a.players[by].color)
  playSfx(s, a, 'coin')
  a.rumble(by, 120)
}

// Dépouille : une pomme tous les DROP_EVERY anneaux, sur les seules cases libres, DROP_CAP au plus sur le terrain (I3).
function dropRemains(s, a, cells) {
  let drops = s.apples.filter(function (ap) {
    return ap.drop
  }).length
  for (let k = 0; k < cells.length && drops < DROP_CAP; k += DROP_EVERY) {
    const c = cells[k]
    if (!isFreeCell(s, c.x, c.y)) continue
    s.apples.push({ x: c.x, y: c.y, bornT: a.t, drop: true, life: DROP_LIFE })
    drops += 1
  }
}

function killSnake(s, a, id, by) {
  const sn = s.snakes[id]
  const at = cellCenter(sn.body[0])
  const mid = cellCenter(sn.body[Math.floor(sn.body.length / 2)])
  a.burst(at.x, at.y, a.players[id].color, 24)
  a.burst(mid.x, mid.y, a.players[id].color, 12)
  playSfx(s, a, 'lose')
  a.shake(4, 0.25)
  a.rumble(id, 300)
  a.tell(id, 'RETOUR DANS ' + RESPAWN_SECONDS + ' S')
  const remains = sn.body
  sn.body = []
  if (by >= 0) dropRemains(s, a, remains)
  sn.queue = []
  sn.grow = 0
  sn.prog = 0
  sn.dead = RESPAWN_SECONDS
  sn.spawn = null
  if (by >= 0) awardTrap(s, a, by, at)
}

// Place de retour : le corps et cinq cases devant sont libres, la tête regarde vers le centre.
function spawnFits(s, x, y, dx) {
  for (let k = 1 - START_LENGTH; k <= SPAWN_ROOM; k++) {
    if (!isFreeCell(s, x + dx * k, y)) return false
  }
  return true
}

function findSpawn(s, a, sn) {
  for (let k = 0; k < SPAWN_TRIES; k++) {
    const x = a.randInt(SPAWN_MARGIN, COLS - 1 - SPAWN_MARGIN)
    const y = a.randInt(SPAWN_MARGIN, ROWS - 1 - SPAWN_MARGIN)
    const dx = x < COLS / 2 ? 1 : -1
    if (spawnFits(s, x, y, dx)) return { x: x, y: y, dx: dx, dy: 0, forced: false }
  }
  // Repli sûr (I8) : la place de départ du joueur ; sa protection de retour évite toute collision injuste.
  const start = startBody(sn.slot, s.snakes.length)
  return { x: start.body[0].x, y: start.body[0].y, dx: 0, dy: start.dy, forced: true }
}

// Au moment du retour : un corps a-t-il pris la place annoncée pendant la seconde d'annonce ?
function spawnTaken(s, sp) {
  for (let k = 0; k < START_LENGTH; k++) {
    if (bodyAt(s, sp.x - sp.dx * k, sp.y - sp.dy * k) >= 0) return true
  }
  return false
}

function placeSnake(s, a, id) {
  const sn = s.snakes[id]
  const sp = sn.spawn
  sn.body = []
  for (let k = 0; k < START_LENGTH; k++) sn.body.push({ x: sp.x - sp.dx * k, y: sp.y - sp.dy * k })
  sn.dx = sp.dx
  sn.dy = sp.dy
  sn.spawn = null
  sn.queue = []
  sn.turned = false
  sn.invuln = INVULN_SECONDS
  const at = cellCenter(sn.body[0])
  a.burst(at.x, at.y, a.players[id].color, 16)
}

// L'emplacement de retour est choisi une seconde avant et montré à l'écran (E11, F11).
function stepDead(s, a, id) {
  const sn = s.snakes[id]
  sn.dead = Math.max(0, sn.dead - a.dt)
  if (sn.spawn === null && sn.dead <= PREVIEW_SECONDS) sn.spawn = findSpawn(s, a, sn)
  if (sn.dead > 0) return
  // Place prise entre-temps : on en annonce une autre plutôt que de poser un serpent sur un autre.
  // Le repli, lui, est posé quoi qu'il arrive : la protection prolongée de holdGhost le couvre.
  if (!sn.spawn.forced && spawnTaken(s, sn.spawn)) {
    sn.spawn = null
    sn.dead = PREVIEW_SECONDS
  } else placeSnake(s, a, id)
}

function updateGold(s, a) {
  if (!a.opt.gold) return
  if (s.gold !== null) {
    s.gold.life = Math.max(0, s.gold.life - a.dt)
    if (s.gold.life === 0) s.gold = null
    return
  }
  s.goldT = Math.max(0, s.goldT - a.dt)
  if (s.goldT > 0) return
  const cell = randomFreeCell(s, a, 1)
  if (cell === null) return
  s.gold = { x: cell.x, y: cell.y, life: GOLD_LIFE }
  s.goldT = GOLD_EVERY
  const at = cellCenter(cell)
  a.burst(at.x, at.y, 'yellow', 12)
}

// La protection ne s'éteint pas tant qu'elle sauve quelqu'un : le serpent protégé chevauche un corps
// solide, sa prochaine case est un corps ou un mur, ou une tête solide entre au pas suivant dans son corps.
// Sinon deux serpents restent empilés, ou l'un meurt au pas même où la protection tombe (E8, E13).
// NOTE 2026-11 : relevé en parties de robots, un serpent tout juste revenu, logé dans le corps d'un autre
// à la fin de sa protection, y mourait au pas suivant ; un autre traversait le fantôme et mourait dedans.
function holdGhost(s, a, id) {
  const sn = s.snakes[id]
  if (!isAlive(sn) || sn.invuln <= 0) return
  // Pendant la protection de base, la prolongation repart de zéro (un demi-pas de marge contre les arrondis).
  if (sn.invuln > a.dt * 1.5) {
    sn.held = 0
    return
  }
  const everyone = s.snakes.map(function (o, j) {
    return j
  })
  const next = { x: sn.body[0].x + sn.dx, y: sn.body[0].y + sn.dy }
  // Le corps se compare à tous les anneaux solides, queues comprises : aucune case partagée ne survit.
  const stacked = sn.body.some(function (c) {
    return blockerAt(s, a, c.x, c.y, []) >= 0
  })
  const risky = !inBounds(next.x, next.y) || blockerAt(s, a, next.x, next.y, everyone) >= 0
  const entered = s.snakes.some(function (o, j) {
    if (j === id || !isSolid(s, a, j)) return false
    const at = { x: o.body[0].x + o.dx, y: o.body[0].y + o.dy }
    return sn.body.some(function (c) {
      return sameCell(c, at)
    })
  })
  // Plafonnée, la traversée ne devient pas un abri : seul un empilement prolonge sans limite.
  if (stacked || (sn.held < GHOST_HOLD_MAX && (risky || entered))) {
    sn.invuln += a.dt
    sn.held += a.dt
  }
}

// Un joueur parti laisse un serpent figé et translucide ; à son retour, il repart protégé (B7, E8).
function stepSnake(s, a, p, movers) {
  const sn = s.snakes[p.id]
  holdGhost(s, a, p.id)
  tickTimers(a, sn)
  if (!isAlive(sn)) {
    stepDead(s, a, p.id)
  } else if (!a.connected(p)) {
    sn.invuln = INVULN_SECONDS
  } else {
    readInput(a, p, sn)
    applyTurn(sn)
    sn.prog += snakeSpeed(s, a) * a.dt
    if (sn.prog >= CELL) movers.push(p.id)
  }
}

// Les pommes d'une dépouille fanent : sans cela, chaque mort encombrerait le terrain jusqu'à la fin.
function updateDrops(s, a) {
  s.apples.forEach(function (ap) {
    if (ap.drop) ap.life = Math.max(0, ap.life - a.dt)
  })
  s.apples = s.apples.filter(function (ap) {
    return !ap.drop || ap.life > 0
  })
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  updateGold(s, a)
  updateDrops(s, a)
  const movers = []
  a.players.forEach(function (p) {
    stepSnake(s, a, p, movers)
  })
  if (movers.length > 0) resolveSteps(s, a, movers)
}

function colorTaken(a, hex) {
  return a.players.some(function (p) {
    return p.color === hex
  })
}

// Le mur tue : rouge, sinon orange ; blanc seulement si ces deux couleurs habillent déjà des joueurs (B5 avant F7).
function dangerColor(a) {
  if (!colorTaken(a, RED_PLAYER_HEX)) return 'red'
  return colorTaken(a, ORANGE_PLAYER_HEX) ? 'white' : 'orange'
}

// Dans les 10 dernières secondes, le mur clignote à 2 Hz (D7, F14).
function wallColor(a) {
  const danger = dangerColor(a)
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * 4) % 2 === 0) return danger
  return danger === 'white' ? 'gray' : 'white'
}

function drawField(s, g, a) {
  const w = COLS * CELL
  const h = ROWS * CELL
  g.glow(true)
  g.frame(FIELD_X - 2, FIELD_Y - 2, w + 4, h + 4, wallColor(a))
  g.glow(false)
  g.frame(FIELD_X - 1, FIELD_Y - 1, w + 2, h + 2, wallColor(a))
  g.rect(FIELD_X, FIELD_Y, w, h, 'panel')
  g.alpha(GRID_ALPHA)
  for (let x = 2; x < COLS; x += 2) g.line(cellPx(x), FIELD_Y, cellPx(x), FIELD_Y + h - 1, 'gray')
  for (let y = 2; y < ROWS; y += 2) g.line(FIELD_X, cellPy(y), FIELD_X + w - 1, cellPy(y), 'gray')
  g.alpha(ARENA_ALPHA)
  const label = String(a.opt.arena).slice(0, ARENA_MAX_CHARS)
  if (label.length > 0) g.text(label, a.W / 2, FIELD_Y + h / 2 - 7, 'gray', { size: 2, align: 'center' })
  g.alpha(1)
}

// Une pomme neuve s'annonce par un anneau qui se resserre (F11) ; ensuite elle sautille d'un pixel.
function drawApples(s, g, a) {
  s.apples.forEach(function (ap) {
    const age = a.t - ap.bornT
    const at = cellCenter(ap)
    if (age < APPLE_POP_SECONDS) g.ring(Math.round(at.x), Math.round(at.y), Math.round(3 + (1 - age / APPLE_POP_SECONDS) * 6), 'yellow')
    const bob = Math.floor(a.t * 2 + ap.x) % 2
    // Pomme de dépouille sur le point de faner : elle clignote, comme la dorée.
    if (ap.drop && ap.life < DROP_WARN && Math.floor(a.t * 4) % 2 === 0) g.alpha(0.4)
    g.sprite(APPLE, cellPx(ap.x), cellPy(ap.y) - bob)
    g.alpha(1)
  })
}

// La pomme dorée clignote pendant ses deux dernières secondes : on voit qu'elle va partir.
function drawGold(s, g, a) {
  if (s.gold === null) return
  if (s.gold.life < GOLD_WARN && Math.floor(a.t * 4) % 2 === 0) g.alpha(0.4)
  g.glow(true)
  g.sprite(GOLD, cellPx(s.gold.x), cellPy(s.gold.y))
  g.glow(false)
  g.alpha(1)
}

// Chaque anneau glisse vers la case du suivant : le mouvement reste continu entre deux cases (F11).
function segmentPos(sn, k, frac) {
  const c = sn.body[k]
  const to = k === 0 ? { x: c.x + sn.dx, y: c.y + sn.dy } : sn.body[k - 1]
  const x = cellPx(c.x) + (to.x - c.x) * CELL * frac
  const y = cellPy(c.y) + (to.y - c.y) * CELL * frac
  return {
    x: Math.max(FIELD_X, Math.min(cellPx(COLS - 1), x)),
    y: Math.max(FIELD_Y, Math.min(cellPy(ROWS - 1), y)),
  }
}

function headSprite(sn) {
  if (sn.dy < 0) return HEAD_UP
  if (sn.dy > 0) return HEAD_DOWN
  return HEAD_SIDE
}

// Clignotement de la protection (E8) : le serpent reste visible, à demi effacé une image sur deux.
function snakeAlpha(a, p, sn) {
  if (!a.connected(p)) return GHOST_ALPHA
  if (sn.invuln > 0 && Math.floor(sn.invuln / BLINK_SECONDS) % 2 === 0) return GHOST_ALPHA
  return 1
}

function drawSnake(s, g, a, p) {
  const sn = s.snakes[p.id]
  if (!isAlive(sn)) return
  const frac = a.connected(p) ? a.clamp(sn.prog / CELL, 0, 1) : 0
  const last = sn.body.length - 1
  g.alpha(snakeAlpha(a, p, sn))
  for (let k = last; k >= 1; k--) {
    const pos = segmentPos(sn, k, k === last && sn.grow > 0 ? 0 : frac)
    const inset = k === last ? 2 : 1
    const x = Math.round(pos.x)
    const y = Math.round(pos.y)
    g.rect(x + inset, y + inset, CELL - inset * 2, CELL - inset * 2, p.color)
    if (k % 3 === 0) g.rect(x + 3, y + 3, 2, 2, 'panel')
  }
  const head = segmentPos(sn, 0, frac)
  g.sprite(headSprite(sn), Math.round(head.x), Math.round(head.y), { color: p.color, flipX: sn.dx < 0 })
  g.alpha(1)
  if (sn.eatT > 0) g.ring(Math.round(head.x) + 4, Math.round(head.y) + 4, 6, 'white')
}

function drawSpawnMarks(s, g, a) {
  a.players.forEach(function (p) {
    const sp = s.snakes[p.id].spawn
    if (sp === null) return
    const at = cellCenter(sp)
    const r = 3 + (Math.floor(a.t * 8) % 4)
    g.ring(Math.round(at.x), Math.round(at.y), r, p.color)
    g.rect(Math.round(at.x) - 1, Math.round(at.y) - 1, 3, 3, p.color)
  })
}

// Une place sur deux de chaque rangée de départ écrit le nom sous la tête : à 8 joueurs, deux voisins
// de rangée ne superposent plus leurs noms de 12 lettres (B6, B10). Jamais sous le bandeau ni hors du terrain (L4).
// NOTE 2026-11 : tous les noms étaient au-dessus des têtes ; en capture à 8 joueurs, trois se chevauchaient.
// NOTE 2026-11 : le nom reste affiché toute la manche (SPEC B6), et non plus les trois premières secondes ;
// pendant l'attente du retour, il accompagne la marque de la place de retour dès qu'elle paraît.
function tagAnchor(sn) {
  if (isAlive(sn)) return cellCenter(sn.body[0])
  return sn.spawn === null ? null : cellCenter(sn.spawn)
}

function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const sn = s.snakes[p.id]
    const head = tagAnchor(sn)
    if (head === null) return
    const above = head.y - TAG_GAP
    const below = head.y + TAG_GAP
    const wantBelow = Math.floor(sn.slot / 2) % 2 === 1 && below <= FIELD_Y + ROWS * CELL - TAG_GAP / 2
    const y = above < a.top + 5 || wantBelow ? below : above
    g.tag(p, a.clamp(head.x, TAG_HALF_WIDTH, a.W - TAG_HALF_WIDTH), y)
  })
}

function drawFinaleText(s, g, a) {
  if (s.finaleT <= 0) return
  g.glow(true)
  g.text('POINTS DOUBLES', a.W / 2, FIELD_Y + 6, 'white', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawField(s, g, a)
  drawApples(s, g, a)
  drawGold(s, g, a)
  drawSpawnMarks(s, g, a)
  a.players.forEach(function (p) {
    drawSnake(s, g, a, p)
  })
  drawTags(s, g, a)
  drawFinaleText(s, g, a)
}

// Pseudo-hasard pur (tranche d'une demi-seconde, identifiant) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(a, id, k) {
  const slice = Math.floor(a.frame / BOT_NOISE_FRAMES)
  const n = Math.sin(slice * HASH_MUL_FRAME + (id * 3 + k) * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

// Protégé, un serpent traverse son propre corps sans mourir ; le robot l'évite quand même, sinon il se
// noue pendant sa protection et meurt dans sa queue dès qu'elle s'éteint.
function botBlocked(s, a, sn, x, y) {
  if (!inBounds(x, y) || blockerAt(s, a, x, y, []) >= 0) return true
  return sn.invuln > 0 && sn.body.some(function (c) {
    return c.x === x && c.y === y
  })
}

function freeAhead(s, a, sn, x, y, dx, dy) {
  let room = 0
  for (let k = 1; k <= BOT_LOOK; k++) {
    if (botBlocked(s, a, sn, x + dx * k, y + dy * k)) break
    room += 1
  }
  return room
}

// Place après le pas : la plus longue ligne libre devant ou sur les côtés ; une pomme collée au mur reste
// donc prenable, on la mange puis on longe le mur.
// NOTE 2026-11 : seule la ligne droite comptait ; à 1 joueur et options minimales, un robot a tourné
// 90 secondes autour d'une pomme du bord sans jamais la prendre (manche à zéro point).
function roomAfter(s, a, sn, x, y, d) {
  const ahead = freeAhead(s, a, sn, x, y, d.x, d.y)
  return Math.max(ahead, freeAhead(s, a, sn, x, y, d.y, -d.x), freeAhead(s, a, sn, x, y, -d.y, d.x))
}

function foodDistance(s, x, y) {
  let best = COLS + ROWS
  s.apples.forEach(function (ap) {
    best = Math.min(best, Math.abs(ap.x - x) + Math.abs(ap.y - y))
  })
  if (s.gold !== null) best = Math.min(best, Math.abs(s.gold.x - x) + Math.abs(s.gold.y - y))
  return best
}

// Le robot note tout droit, gauche et droite : sûreté d'abord, un peu de place devant, puis la pomme la plus proche.
// SPEC §8 annonce un identifiant numérique, le noyau passe aujourd'hui l'objet joueur : on accepte les deux.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const sn = s.snakes[id]
  if (!sn || !isAlive(sn)) return { x: 0, y: 0 }
  // Hors de la première moitié de case, un virage ne s'appliquerait pas : le robot garde sa dernière entrée et économise le calcul.
  if (sn.turned || sn.prog >= CELL * TURN_SNAP) return { x: sn.inX, y: sn.inY }
  const head = sn.body[0]
  const dirs = [
    { x: sn.dx, y: sn.dy },
    { x: sn.dy, y: -sn.dx },
    { x: -sn.dy, y: sn.dx },
  ]
  let best = dirs[0]
  let bestScore = -Infinity
  dirs.forEach(function (d, k) {
    const x = head.x + d.x
    const y = head.y + d.y
    const safe = !botBlocked(s, a, sn, x, y)
    const room = safe ? roomAfter(s, a, sn, x, y, d) : 0
    const food = foodDistance(s, x, y) * BOT_FOOD_WEIGHT
    const score = (safe ? BOT_SAFE_BONUS : 0) + room * BOT_ROOM_WEIGHT - food + botNoise(a, id, k) * BOT_NOISE
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  })
  return { x: best.x, y: best.y }
}

Arcadian.game({
  title: 'Serpents Néon',
  tagline: 'Mange des pommes et piège les autres serpents contre ton corps',
  players: { min: 1, max: 8 },
  controls: 'dpad',
  duration: 90,
  genre: ['arene', 'reflexe'],
  tags: ['serpents', 'pommes', 'grille', 'retro'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La légende de la croix redit le a.tell de début de manche (C5).
  // S2 interdit tout calcul : les chiffres des astuces recopient POINTS_TRAP et RESPAWN_SECONDS, à tenir à jour avec eux.
  howto: {
    aim: 'Marque le plus de points avant la fin de la manche',
    pad: { dpad: 'Diriger ton serpent' },
    tips: [
      'Un rival qui heurte ton corps te rapporte 2 points',
      "Un choc ne t'élimine pas : tu reviens après 2 secondes",
    ],
  },
  options: {
    arena: { label: "Nom de l'arène", type: 'text', max: 12, default: 'VERGER' },
    speed: { label: 'Vitesse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    apples: { label: 'Pommes', type: 'range', min: 1, max: 5, default: 2 },
    gold: { label: 'Pomme dorée', type: 'toggle', default: true, labels: { true: 'Avec pomme dorée', false: 'Sans pomme dorée' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
