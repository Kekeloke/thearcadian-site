// Chantier Piégé : jeu officiel Arcadian (rythme mixte, sans écran privé).
//
// Rôle : une manche enchaîne des rondes. Chacun son tour pose sur le chantier une pièce tirée au sort
//   (plateforme, pics, ressort, ventilateur, scie), sous les yeux de tous ; puis tous courent ensemble du
//   départ au drapeau. Arriver rapporte, arriver premier un peu plus, mais si tout le monde arrive personne
//   ne marque ; un piège qui fait tomber quelqu'un rapporte à son poseur. Les pièces restent d'une ronde à l'autre.
// Contrat : sdk/SPEC.md, rythme mixte (§12, a.together, M13, M14). Une pose qui rend le drapeau inatteignable
//   est refusée : reachable rejoue la course avec la physique du jeu (physStep) ; dernier tiers : deux pièces par tour.
// Invariants : tout l'état vit dans s, hasard par a.rand ; draw ne fait que lire ; rien n'est secret : la pièce,
//   sa place et son poseur se voient sur le grand écran dès le tour (B6, M7) ; le robot ne lit que l'écran commun (N9).
// Testé par : node sdk/validator/cli.js sdk/games/chantier-piege.js ; npm test ; node scripts/make-shots.js chantier-piege.
//
// NOTE 2026-11 : la pièce était secrète, montrée sur le téléphone. Comme on pose un par un, savoir ce que les
//   autres ont posé est le cœur du jeu : tout passe sur le grand écran et le jeu n'a plus de fonction phone.
//   Le dernier à poser voit tout ; l'ordre de pose tourne donc d'un cran à chaque ronde (voir openRun).

// NOTE 2026-11 : le validateur fait tourner le jeu dans un contexte vm, où lire une globale (Math, ou une
//   function de la racine) coûte cent fois plus qu'une const : le juge du parcours rejoue des milliers de pas
//   de physique par pose. Ses fonctions sont donc des const, et Math se lit par ces alias.
const floor = Math.floor
const min = Math.min
const max = Math.max
const round = Math.round

// Grille du chantier : 30 × 14 cases de 10 px, sous la bande du banc (y de 36 à 176).
const CELL = 10
const COLS = 30
const ROWS = 14
const GX = 10
const GY = 36
const FLAG_C = 28
const SAFE_LEFT = 3
const SAFE_RIGHT = 26
const PIT_FROM = 13
const PIT_TO = 15

// Contenu d'une case. Solides : sol, plateforme, ressort, ventilateur ; dangereux : pics, rail de scie.
const EMPTY = 0
const GROUND = 1
const PLAT = 2
const SPIKES = 3
const SPRING = 4
const FAN = 5
const SAW = 6
const NOBODY = -1

// Les cinq pièces : largeur en cases et contenu posé. La scie va et vient sur son rail.
const PIECES = [
  { name: 'PLATEFORME', w: 3, cell: PLAT },
  { name: 'PICS', w: 2, cell: SPIKES },
  { name: 'RESSORT', w: 1, cell: SPRING },
  { name: 'VENTILO', w: 1, cell: FAN },
  { name: 'SCIE', w: 4, cell: SAW },
]

// Mouvement (px/s, px/s²) : un saut monte de 36,6 px, assez pour se poser 3 cases plus haut, et la tête entre
// alors dans la quatrième rangée au-dessus ; le ressort monte de 86 px ; le ventilateur souffle sur 5 cases.
const RUN_SPEED = 72
const GRAVITY = 520
const JUMP_V = 195
const SPRING_V = 300
const FAN_RANGE = 5
const FAN_ACCEL = 900
const FAN_MAX = 150
const FALL_MAX = 240
const BODY = 8
const SAW_R = 5
const SAW_SPEED = 0.6
const BLAME_SECONDS = 2

// Rythme : 6 s pour poser (turn.seconds), 20 s de course ; dernier tiers, deux pièces par tour.
const RUN_SECONDS = 20
const REVEAL_WAIT = 1.5
const PLACE_WAIT = 0.4
const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const BLINK_HZ = 2
const CURSOR_FIRST = 0.22
const CURSOR_REPEAT = 0.09

// Points : arrivée 2, premier +1, chute dans ton piège 1 ; si tous arrivent, aucun point d'arrivée.
// Une chute met le coureur hors course jusqu'à la ronde suivante : 26 s au plus (B11).
const FINISH_POINTS = 2
const FIRST_BONUS = 1
const TRAP_POINTS = 1
const VENUE_MAX = 16

// NOTE 2026-11 : chacun part à sa place, 4 px plus à droite que le précédent, pour qu'on distingue les six
//   avatars au départ. Toutes ces places sont dans la zone de départ, sur le sol plat : en tenant la croix à
//   gauche, chacun arrive pile au mur (x = GX), d'où le juge du parcours prouve que le drapeau est atteignable.
const START_GAP = 4
function newRunner(id) {
  return { x: GX + id * START_GAP, y: GY + (ROWS - 1) * CELL - BODY, vx: 0, vy: 0,
    ground: false, done: 0, dead: false, by: NOBODY, byT: 0, face: 1 }
}

function initState(a) {
  const grid = []
  const own = []
  for (let i = 0; i < COLS * ROWS; i++) {
    const c = i % COLS
    const r = floor(i / COLS)
    grid.push(r === ROWS - 1 && (c < PIT_FROM || c > PIT_TO) ? GROUND : EMPTY)
    own.push(NOBODY)
  }
  return {
    grid: grid, own: own, saws: [], step: 'build', round: 1,
    hand: a.players.map(function () { return [a.randInt(0, PIECES.length - 1), a.randInt(0, PIECES.length - 1)] }),
    placed: a.players.map(function () { return false }),
    slot: 0, left: 1, hint: null, cool: 0, cur: { c: 12, r: 8, dx: 0, dy: 0, hold: 0 },
    run: a.players.map(function (p) { return newRunner(p.id) }),
    finishers: 0, last: null, lastAge: 9, finale: false, lastCall: false, recent: [],
  }
}

// Hors de la grille : murs à gauche, à droite et au plafond (E12) ; sous le sol, le vide.
const cellAt = function (s, c, r) {
  if (c < 0 || c >= COLS || r < 0) return GROUND
  if (r >= ROWS) return EMPTY
  return s.grid[r * COLS + c]
}

const isSolid = function (t) {
  return t === GROUND || t === PLAT || t === SPRING || t === FAN
}

function isOpen(s, c, r) {
  return c >= 0 && c < COLS && r >= 0 && r < ROWS && s.grid[r * COLS + c] === EMPTY
}

// Un ventilateur souffle sur les cinq cases au-dessus de lui, tant que rien ne le couvre.
const fanBelow = function (s, c, r) {
  for (let k = 1; k <= FAN_RANGE; k++) {
    const t = cellAt(s, c, r + k)
    if (t === FAN) return true
    if (t !== EMPTY) return false
  }
  return false
}

// Rangée de la première case pleine sous les coins de la boîte du coureur posée en (x, y), rangée du haut
// d'abord ; NO_ROW si aucune. Sans allocation : le juge du parcours l'appelle des milliers de fois.
const NO_ROW = -9
const NO_CELL = -1
const solidRow = function (s, x, y) {
  const c0 = floor((x - GX) / CELL)
  const c1 = floor((x + BODY - 1 - GX) / CELL)
  const r0 = floor((y - GY) / CELL)
  const r1 = floor((y + BODY - 1 - GY) / CELL)
  if (isSolid(cellAt(s, c0, r0)) || isSolid(cellAt(s, c1, r0))) return r0
  if (isSolid(cellAt(s, c0, r1)) || isSolid(cellAt(s, c1, r1))) return r1
  return NO_ROW
}

// Un pas de physique, le même pour la course (stepRunner) et pour le juge du parcours (reachable) : croix
// gauche-droite, saut, souffle, gravité, puis collisions un axe après l'autre. Rend la case du ressort qui
// vient de faire rebondir le coureur, ou NO_CELL.
const physStep = function (s, u, ix, jump, dt) {
  u.vx = ix * RUN_SPEED
  if (ix !== 0) u.face = ix
  if (u.ground && jump) u.vy = -JUMP_V
  if (fanBelow(s, floor((u.x + BODY / 2 - GX) / CELL), floor((u.y + BODY / 2 - GY) / CELL))) {
    u.vy = max(-FAN_MAX, u.vy - FAN_ACCEL * dt)
  }
  u.vy = min(FALL_MAX, u.vy + GRAVITY * dt)
  const nx = min(max(u.x + u.vx * dt, GX), GX + COLS * CELL - BODY)
  if (solidRow(s, nx, u.y) === NO_ROW) u.x = nx
  // NOTE 2026-11 : en descente, la boîte est sondée un pixel plus bas. Sans cela, un coureur posé glissait de
  //   moins d'un pixel sans toucher le sol trois images sur quatre, et un appui sur A tombant sur l'une
  //   d'elles ne sautait pas : le robot restait bloqué contre une marche d'une case.
  const hit = solidRow(s, u.x, u.y + u.vy * dt + (u.vy > 0 ? 1 : 0))
  u.ground = false
  if (hit === NO_ROW) { u.y += u.vy * dt; return NO_CELL }
  if (u.vy <= 0) { u.y = GY + (hit + 1) * CELL; u.vy = 0; return NO_CELL }
  u.y = GY + hit * CELL - BODY
  u.vy = 0
  u.ground = true
  const fc = floor((u.x + BODY / 2 - GX) / CELL)
  if (cellAt(s, fc, hit) !== SPRING) return NO_CELL
  u.vy = -SPRING_V
  u.ground = false
  return hit * COLS + fc
}

const spikeAt = function (s, x, y) {
  return cellAt(s, floor((x - GX) / CELL), floor((y - GY) / CELL)) === SPIKES
}

// Danger pour le juge du parcours : pics sous la boîte rétrécie d'un pixel, comme killer ; scie partout sur
// son rail, où qu'elle soit à cet instant, pour qu'un passage jugé sûr le soit à tout moment ; chute.
const SAW_REACH = SAW_R + BODY / 2 - 1
const risky = function (s, u) {
  if (u.y > GY + ROWS * CELL) return true
  const x1 = u.x + 1
  const y1 = u.y + 1
  const x2 = u.x + BODY - 2
  const y2 = u.y + BODY - 2
  if (spikeAt(s, x1, y1) || spikeAt(s, x2, y1) || spikeAt(s, x1, y2) || spikeAt(s, x2, y2)) return true
  const cx = u.x + BODY / 2
  const cy = u.y + BODY / 2
  const c0 = floor((cx - SAW_REACH - GX) / CELL)
  const r0 = floor((cy - SAW_REACH - GY) / CELL)
  for (let r = r0; r <= r0 + 2; r++) {
    for (let c = c0; c <= c0 + 2; c++) {
      if (cellAt(s, c, r) !== SAW) continue
      const dx = max(GX + c * CELL - cx, 0, cx - GX - (c + 1) * CELL)
      const dy = GY + (r + 0.5) * CELL - cy
      if (dx * dx + dy * dy < SAW_REACH * SAW_REACH) return true
    }
  }
  return false
}

// Gestes essayés depuis chaque place debout, vers la droite d'abord : [croix, de l'image, jusqu'à l'image,
// saut]. Marcher un peu, sauter en avançant tout du long, après être monté, en s'arrêtant tôt, filer jusqu'à
// retomber, sauter sur place ; puis les mêmes vers la gauche.
const MOVES = [
  [1, 0, 8, false], [1, 0, 99, true], [1, 12, 99, true], [1, 0, 14, true], [1, 0, 60, false], [0, 0, 0, true],
  [-1, 0, 8, false], [-1, 0, 99, true], [-1, 12, 99, true], [-1, 0, 14, true], [-1, 0, 60, false],
]
const MOVE_FRAMES = 150
const STEP_DT = 1 / 60
// Budget du juge, en pas de physique et en gestes : il borne le pire pas de jeu (I1).
const MAX_STEPS = 3000
const MAX_MOVES = 600

// NOTE 2026-11 : l'ancien juge suivait des cases (« monter de dy puis avancer de 4 ») et laissait passer des
//   chantiers infranchissables : un vrai saut monte toujours de 36,6 px, et la tête entre dans la quatrième
//   rangée au-dessus. Le juge rejoue désormais des gestes avec physStep, la physique même de la course ; un
//   chantier jugé ouvert se franchit donc vraiment. Profondeur d'abord, gestes vers la droite en premier :
//   sur un chantier ouvert, la réponse vient vite.
//   NOTE 2026-11 : il part du mur de gauche, où tout coureur arrive exactement en tenant la croix à gauche
//   (newRunner) : le parcours trouvé vaut ainsi pour les six places de départ, pas seulement pour une.
function reachable(s) {
  const seen = {}
  // Pile de places debout [x, y, prochain geste] : chaque place nouvelle est explorée aussitôt.
  const stack = [[GX, GY + (ROWS - 1) * CELL - BODY, 0]]
  const u = { x: 0, y: 0, vx: 0, vy: 0, ground: true, face: 1 }
  seen[round(stack[0][0] / 2) + round(stack[0][1]) * 256] = true
  // Budget épuisé : le chantier est jugé fermé ; refuser une pose vaut mieux qu'un faux « ouvert ».
  let steps = 0
  let guard = 0
  while (stack.length > 0 && guard++ < MAX_MOVES && steps < MAX_STEPS) {
    const spot = stack[stack.length - 1]
    if (spot[2] >= MOVES.length) { stack.pop(); continue }
    const mv = MOVES[spot[2]++]
    u.x = spot[0]
    u.y = spot[1]
    u.vy = 0
    u.ground = true
    let air = false
    for (let f = 0; f < MOVE_FRAMES; f++) {
      steps++
      physStep(s, u, f >= mv[1] && f < mv[2] ? mv[0] : 0, mv[3] && f === 0, STEP_DT)
      if (risky(s, u)) break
      if (u.x + BODY / 2 >= GX + FLAG_C * CELL) return true
      if (!u.ground) { air = true; continue }
      if (!air && f + 1 < mv[2]) continue
      const key = round(u.x / 2) + round(u.y) * 256
      if (!seen[key]) { seen[key] = true; stack.push([u.x, u.y, 0]) }
      break
    }
  }
  return false
}

function setPiece(s, t, c, r, value, owner) {
  for (let k = 0; k < PIECES[t].w; k++) {
    s.grid[r * COLS + c + k] = value
    if (s.own) s.own[r * COLS + c + k] = owner
  }
}

// Pose permise : cases libres, hors des zones de départ et d'arrivée, et le drapeau reste atteignable.
function fits(s, t, c, r) {
  for (let k = 0; k < PIECES[t].w; k++) {
    if (c + k < SAFE_LEFT || c + k > SAFE_RIGHT || !isOpen(s, c + k, r)) return false
  }
  return true
}

// L'essai se fait sur une copie de la grille : le robot peut l'appeler sans toucher à s.
function canPlace(s, t, c, r) {
  if (!fits(s, t, c, r)) return false
  const trial = { grid: s.grid.slice() }
  setPiece(trial, t, c, r, PIECES[t].cell, NOBODY)
  return reachable(trial)
}

// Pseudo-hasard pur du robot (tour, joueur, ronde, sel) : il ne consomme pas le hasard du jeu.
const HASH_TURN = 12.9898
const HASH_ID = 78.233
const HASH_ROUND = 37.719
const HASH_SCALE = 43758.5453
const BOT_THINK = 0.8
const BOT_THINK_SPREAD = 1.4
const PLACE_BURST = 14
const REFUSE_RUMBLE = 90

function botNoise(s, a, p, salt) {
  const v = Math.sin(a.turn.number * HASH_TURN + p.id * HASH_ID + s.round * HASH_ROUND + salt) * HASH_SCALE
  return v - floor(v)
}

function pieceNow(s, p) {
  return s.hand[p.id][min(s.slot, 1)]
}

// Une pièce posée apparaît aussitôt sur le chantier commun, liserée à la couleur de son poseur ; jusqu'à la
// course, son pseudo reste affiché dessus (s.recent) pour que les suivants sachent qui a posé quoi (B6).
function placePiece(s, a, p, t, c, r) {
  setPiece(s, t, c, r, PIECES[t].cell, p.id)
  s.recent.push({ c: c, r: r, w: PIECES[t].w, o: p.id })
  if (PIECES[t].cell === SAW) s.saws.push({ c: c, r: r, w: PIECES[t].w, o: p.id, ph: a.rand() })
  a.sfx('blip')
  a.burst(GX + (c + PIECES[t].w / 2) * CELL, GY + (r + 0.5) * CELL, p.color, PLACE_BURST)
  s.slot++
  s.left--
  if (s.left > 0) { s.hint = suggest(s, a, p); return }
  s.placed[p.id] = true
  a.endTurn(PLACE_WAIT)
}

// Croix : un pas tout de suite, puis un pas toutes les 0,09 s tant qu'elle reste tenue (C9).
function moveCursor(s, a, p, t) {
  const inp = a.input(p)
  const cur = s.cur
  const moved = inp.x !== 0 || inp.y !== 0
  if (moved && (inp.x !== cur.dx || inp.y !== cur.dy)) {
    cur.hold = CURSOR_FIRST
    cur.c += inp.x
    cur.r += inp.y
  } else if (moved) {
    cur.hold -= a.dt
    if (cur.hold <= 0) { cur.hold += CURSOR_REPEAT; cur.c += inp.x; cur.r += inp.y }
  }
  cur.dx = inp.x
  cur.dy = inp.y
  cur.c = a.clamp(cur.c, SAFE_LEFT, SAFE_RIGHT - PIECES[t].w + 1)
  cur.r = a.clamp(cur.r, 1, ROWS - 1)
}

const DEATH_BURST = 20
const FINISH_BURST = 24
const DEATH_SHAKE = 3
const DEATH_SHAKE_SECONDS = 0.2
const POPUP_LIFT = 8

// Tous au départ, la course s'ouvre pour tout le monde (M13), annoncée à l'écran et sur chaque téléphone (M14).
// NOTE 2026-11 : elle s'ouvre pendant le tour du premier poseur de la ronde, revenu après le dernier ; à la
//   fin de la course, le SDK passe la main à son suivant. L'ordre de pose tourne donc d'un cran à chaque
//   ronde : celui qui pose en dernier, et voit tout le chantier, n'est jamais le même deux rondes de suite.
function openRun(s, a) {
  s.step = 'run'
  s.recent = []
  s.finishers = 0
  s.run = a.players.map(function (p) { return newRunner(p.id) })
  a.together(RUN_SECONDS)
  a.sfx('power')
  a.players.forEach(function (p) { a.tell(p, 'COURS ! A = SAUTER') })
}

function cellIndex(x, y) {
  return { c: floor((x - GX) / CELL), r: floor((y - GY) / CELL) }
}

// Premier coin d'une boîte carrée dont la case passe le test, ou null.
function boxCell(s, x, y, size, test) {
  const pts = [[x, y], [x + size - 1, y], [x, y + size - 1], [x + size - 1, y + size - 1]]
  for (let i = 0; i < pts.length; i++) {
    const k = cellIndex(pts[i][0], pts[i][1])
    if (test(cellAt(s, k.c, k.r))) return k
  }
  return null
}

function sawPos(sw, a) {
  const u = a.t * SAW_SPEED + sw.ph
  const f = u - floor(u)
  const tri = f < 0.5 ? f * 2 : 2 - f * 2
  return { x: GX + (sw.c + 0.5 + tri * (sw.w - 1)) * CELL, y: GY + (sw.r + 0.5) * CELL }
}

function isSpike(t) { return t === SPIKES }

// Qui a fait tomber le coureur : poseur des pics, de la scie, ou du ressort et du ventilateur touchés juste avant.
function killer(s, a, u) {
  const k = boxCell(s, u.x + 1, u.y + 1, BODY - 2, isSpike)
  if (k) return s.own[k.r * COLS + k.c]
  for (let i = 0; i < s.saws.length; i++) {
    const q = sawPos(s.saws[i], a)
    if (a.dist(q.x, q.y, u.x + BODY / 2, u.y + BODY / 2) < SAW_R + BODY / 2 - 1) return s.saws[i].o
  }
  return u.y > GY + ROWS * CELL ? u.by : null
}

function kill(s, a, p, owner) {
  const u = s.run[p.id]
  a.burst(u.x + BODY / 2, min(u.y, a.H - 4), p.color, DEATH_BURST)
  a.shake(DEATH_SHAKE, DEATH_SHAKE_SECONDS)
  a.sfx('hit')
  if (owner !== null && owner >= 0 && owner !== p.id) {
    const o = a.players[owner]
    a.addScore(o, TRAP_POINTS)
    a.popup(u.x + BODY / 2, min(u.y, a.H - 12) - POPUP_LIFT, '+' + TRAP_POINTS, o.color)
  }
  u.dead = true
  a.tell(p, 'TOMBE ! ATTENDS')
}

function finish(s, a, p) {
  const u = s.run[p.id]
  s.finishers++
  u.done = s.finishers
  a.sfx('coin')
  a.burst(u.x + BODY / 2, u.y, p.color, FINISH_BURST)
  a.popup(u.x + BODY / 2, u.y - POPUP_LIFT, u.done === 1 ? 'PREMIER !' : 'ARRIVE', p.color)
}

// Poseur du ventilateur qui souffle sur la case (c, r), ou NOBODY.
function fanOwner(s, c, r) {
  for (let k = 1; k <= FAN_RANGE; k++) {
    const t = cellAt(s, c, r + k)
    if (t === FAN) return s.own[(r + k) * COLS + c]
    if (t !== EMPTY) return NOBODY
  }
  return NOBODY
}

function blame(u, owner) {
  if (owner === NOBODY) return
  u.by = owner
  u.byT = BLAME_SECONDS
}

// Un pas de course : la physique de physStep (croix gauche-droite, A pour sauter), puis qui blâmer d'une
// chute, pièges et arrivée.
function stepRunner(s, a, p) {
  const u = s.run[p.id]
  if (u.done || u.dead) return
  u.byT = max(0, u.byT - a.dt)
  if (u.byT === 0) u.by = NOBODY
  const mid = cellIndex(u.x + BODY / 2, u.y + BODY / 2)
  blame(u, fanOwner(s, mid.c, mid.r))
  const spring = physStep(s, u, a.input(p).x, a.pressed(p, 'a'), a.dt)
  if (spring !== NO_CELL) { blame(u, s.own[spring]); a.sfx('bounce') }
  if (u.y > GY + ROWS * CELL) { kill(s, a, p, u.by); return }
  const o = killer(s, a, u)
  if (o !== null) { kill(s, a, p, o); return }
  if (u.x + BODY / 2 >= GX + FLAG_C * CELL) finish(s, a, p)
}

function updateRun(s, a) {
  a.players.forEach(function (p) { if (a.connected(p)) stepRunner(s, a, p) })
  if (!a.players.some(function (p) { return a.connected(p) && !s.run[p.id].done && !s.run[p.id].dead })) a.endTurn(REVEAL_WAIT)
}

// Fin de course : arrivée 2, premier +1 ; si tous les présents sont arrivés, le parcours était trop facile.
function resolveRun(s, a) {
  const present = a.players.filter(function (p) { return a.connected(p) })
  const all = present.length > 0 && present.every(function (p) { return s.run[p.id].done > 0 })
  a.players.forEach(function (p) {
    const d = s.run[p.id].done
    if (all || d === 0) return
    const gain = FINISH_POINTS + (d === 1 ? FIRST_BONUS : 0)
    a.addScore(p, gain)
    a.popup(GX + FLAG_C * CELL, GY + (ROWS - 3) * CELL - d * POPUP_LIFT, '+' + gain, p.color)
  })
  if (all) a.popup(a.W / 2, GY + 3 * CELL, 'TROP FACILE !', 'white')
  a.sfx(all ? 'bounce' : 'coin')
  s.last = { all: all, n: s.finishers }
  s.lastAge = 0
  s.step = 'build'
  s.round++
  s.placed = a.players.map(function () { return false })
  s.hand = a.players.map(function () { return [a.randInt(0, PIECES.length - 1), a.randInt(0, PIECES.length - 1)] })
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

// Dernier tiers : deux pièces par tour (D6) ; dix dernières secondes : le cadre clignote (D7).
function watchClock(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    a.sfx('power')
    a.popup(a.W / 2, GY + 2 * CELL, 'DOUBLE POSE !', 'white')
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) { s.lastCall = true; a.sfx('blip') }
}

function updateRound(s, a) {
  s.lastAge = min(s.lastAge + a.dt, 99)
  watchClock(s, a)
  if (a.turn.together) { if (s.step === 'run') updateRun(s, a); return }
  if (s.step === 'build') updateBuild(s, a)
}

// Pose refusée : le drapeau deviendrait inatteignable, ou la place est prise (C8).
// Après un refus, A reste sans effet un quart de seconde : marteler ne noie ni le son (H2) ni le pas de jeu
// sous les essais du juge (I1).
const REFUSE_COOL = 0.25
function refuse(s, a, p) {
  s.cool = REFUSE_COOL
  a.sfx('bounce')
  a.rumble(p, REFUSE_RUMBLE)
  a.popup(GX + (s.cur.c + 1) * CELL, GY + s.cur.r * CELL - 4, 'BLOQUE', 'white')
}

function updateBuild(s, a) {
  s.cool = max(0, s.cool - a.dt)
  const p = a.turn.player
  if (!p || a.turn.resolving) return
  if (s.placed[p.id]) { openRun(s, a); return }
  const t = pieceNow(s, p)
  moveCursor(s, a, p, t)
  if (!a.pressed(p, 'a') || s.cool > 0) return
  if (canPlace(s, t, s.cur.c, s.cur.r)) placePiece(s, a, p, t, s.cur.c, s.cur.r)
  else refuse(s, a, p)
}

// Place conseillée pour la pièce du joueur du tour, calculée une fois par pièce : le robot la suit
// sans rejouer le parcours à chaque pas (I1). Elle ne sert qu'au robot et ne s'affiche pas.
function suggest(s, a, p) {
  return firstPlace(s, pieceNow(s, p), a.randInt(0, SAFE_RIGHT - SAFE_LEFT))
}

function startTurn(s, p, a) {
  s.slot = 0
  s.left = s.finale ? 2 : 1
  s.cur.hold = 0
  s.hint = s.step === 'build' && !s.placed[p.id] ? suggest(s, a, p) : null
  if (s.step === 'build' && !s.placed[p.id]) a.tell(p, s.finale ? 'POSE TES 2 PIECES' : 'POSE TA PIECE')
}

// Chrono tombé : chaque pièce restante va à la place conseillée, déjà jugée permise au début du tour ou
// après la pièce d'avant (M6) ; la réutiliser évite de rejouer le juge plusieurs fois sur une seule image (I1).
function timeoutTurn(s, p, a) {
  for (let k = 0; k < 2 && s.step === 'build' && !s.placed[p.id]; k++) {
    const t = pieceNow(s, p)
    const spot = s.hint
    if (spot) placePiece(s, a, p, t, spot.c, spot.r)
    else { s.placed[p.id] = true; s.slot++ }
  }
}

// Première pose permise en partant de la colonne from, posée sur quelque chose si possible (M6) ;
// quatre essais au plus : chacun rejoue la course (reachable), et un chantier presque bouché ne doit pas
// coûter un pas entier (I1).
const MAX_TRIES = 4
function firstPlace(s, t, from) {
  const span = SAFE_RIGHT - SAFE_LEFT + 1
  let tries = 0
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < span; i++) {
      const c = SAFE_LEFT + (from + i) % span
      for (let r = ROWS - 2; r >= 2; r--) {
        if (pass === 0 && !isSolid(cellAt(s, c, r + 1))) continue
        if (!fits(s, t, c, r)) continue
        if (++tries > MAX_TRIES) return null
        if (canPlace(s, t, c, r)) return { c: c, r: r }
      }
    }
  }
  return null
}

// Écran commun : banc des joueurs en haut (y de 14 à 36), chantier dessous. Décor en gris, bleu et blanc,
// couleurs qu'aucun joueur ne porte à 6 (B5) ; pics et scies en rouge (F7) ; liseré du poseur sous chaque pièce.
const BENCH_Y = 21
const BENCH_TAG_Y = 30
const BENCH_STEP = 50
const AVATAR = 9
const DIM = 0.35
const WIND_ALPHA = 0.35
const WIND_SPEED = 30
const ZONE_ALPHA = 0.12
const SAW_SPIN = 9
const FLAG_H = 22

function rimColor(a) {
  return a.timeLeft > LAST_SECONDS || floor(a.t * BLINK_HZ) % 2 !== 0 ? 'blue' : 'white'
}

function drawWind(s, g, a, c, r) {
  const x = GX + c * CELL
  g.alpha(WIND_ALPHA)
  for (let k = 1; k <= FAN_RANGE && cellAt(s, c, r - k) === EMPTY; k++) {
    const y = GY + (r - k) * CELL + floor((CELL - (a.t * WIND_SPEED) % CELL))
    g.line(x + 3, y, x + 3, min(y + 4, GY + (r - k + 1) * CELL), 'white')
    g.line(x + 7, y - 3, x + 7, y, 'white')
  }
  g.alpha(1)
}

function drawCell(s, g, a, c, r) {
  const t = s.grid[r * COLS + c]
  paintCell(g, t, GX + c * CELL, GY + r * CELL)
  if (t === FAN) drawWind(s, g, a, c, r)
  const o = s.own[r * COLS + c]
  if (o >= 0 && o < a.players.length) g.rect(GX + c * CELL + 1, GY + r * CELL + CELL - 1, CELL - 2, 1, a.players[o].color)
}

// Une case selon son contenu, coin en (x, y) : pour le chantier et pour l'aperçu de la pièce sous le curseur.
function paintCell(g, t, x, y) {
  if (t === GROUND || t === PLAT) {
    g.rect(x, y, CELL, t === PLAT ? CELL - 4 : CELL, 'gray')
    g.rect(x, y, CELL, 2, t === PLAT ? 'white' : 'blue')
  } else if (t === SPIKES) {
    g.poly([[x, y + CELL], [x + 2, y + 2], [x + 5, y + CELL]], 'red')
    g.poly([[x + 5, y + CELL], [x + 8, y + 2], [x + CELL, y + CELL]], 'red')
  } else if (t === SPRING) {
    g.rect(x + 1, y + 7, CELL - 2, 3, 'gray')
    g.line(x + 2, y + 7, x + 8, y + 5, 'white')
    g.line(x + 8, y + 5, x + 2, y + 3, 'white')
    g.rect(x, y + 1, CELL, 2, 'white')
  } else if (t === FAN) {
    g.rect(x, y + 3, CELL, CELL - 3, 'gray')
    g.line(x + 2, y + 5, x + 8, y + 8, 'white')
    g.line(x + 8, y + 5, x + 2, y + 8, 'white')
  } else if (t === SAW) {
    g.line(x, y + CELL / 2, x + CELL - 1, y + CELL / 2, 'gray')
  }
}

function drawCourse(s, g, a) {
  g.frame(GX - 2, GY - 2, COLS * CELL + 4, ROWS * CELL + 4, rimColor(a))
  g.alpha(ZONE_ALPHA)
  g.rect(GX, GY, SAFE_LEFT * CELL, ROWS * CELL, 'white')
  g.rect(GX + (SAFE_RIGHT + 1) * CELL, GY, (COLS - SAFE_RIGHT - 1) * CELL, ROWS * CELL, 'white')
  g.alpha(1)
  for (let i = 0; i < COLS * ROWS; i++) if (s.grid[i] !== EMPTY) drawCell(s, g, a, i % COLS, floor(i / COLS))
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (venue.length > 0) g.text(venue, GX + 6 * CELL, GY + (ROWS - 1) * CELL + 2, 'bg', { align: 'center' })
  const fx = GX + FLAG_C * CELL + 3
  const fy = GY + (ROWS - 1) * CELL
  g.rect(fx, fy - FLAG_H, 1, FLAG_H, 'white')
  g.glow(true)
  g.poly([[fx + 1, fy - FLAG_H], [fx + 13, fy - FLAG_H + 4], [fx + 1, fy - FLAG_H + 8]], 'white')
  g.glow(false)
  s.saws.forEach(function (sw) {
    const q = sawPos(sw, a)
    const ang = a.t * SAW_SPIN
    g.circle(round(q.x), round(q.y), SAW_R, 'red')
    g.line(q.x - Math.cos(ang) * SAW_R, q.y - Math.sin(ang) * SAW_R, q.x + Math.cos(ang) * SAW_R, q.y + Math.sin(ang) * SAW_R, 'bg')
    g.circle(round(q.x), round(q.y), 1, 'white')
  })
}

const CHECK = ['.....w', '....ww', 'w..ww.', 'wwww..', '.ww...']
const TURN_RING = 7
const TAG_LIFT = 10
const TOP_Y = 18

function benchX(a, id) {
  return round(a.W / 2 + (id - (a.players.length - 1) / 2) * BENCH_STEP)
}

// Joueur qui pose en ce moment, ou null.
// NOTE 2026-11 : pendant la résolution qui suit la course (REVEAL_WAIT), a.turn.player est encore celui dont le
//   tour a été suspendu pour l'ouvrir. Personne ne pose alors : le banc ne cercle personne, sinon l'anneau
//   montrerait un joueur puis sauterait au vrai poseur (M7).
function poserNow(s, a) {
  const p = a.turn.player
  return p && !(a.turn.resolving && s.lastAge < REVEAL_WAIT) ? p : null
}

// Pièces qu'il reste à p à poser dans la ronde : elles ne sont secrètes pour personne.
function piecesLeft(s, a, p, now) {
  if (s.step !== 'build' || s.placed[p.id]) return []
  if (now && now.id === p.id) return s.hand[p.id].slice(min(s.slot, 1), min(s.slot + s.left, 2))
  return s.hand[p.id].slice(0, s.finale ? 2 : 1)
}

const ICON_GAP = 6
// Banc : chacun à sa couleur, pseudo dessous (B6) ; le joueur qui pose est cerclé (M7) ; à côté de chacun, ses
// pièces de la ronde, que tous voient, puis une coche quand il a posé.
function drawBench(s, g, a) {
  const now = poserNow(s, a)
  a.players.forEach(function (p) {
    const x = benchX(a, p.id)
    g.alpha(a.connected(p) ? 1 : DIM)
    if (now && now.id === p.id) {
      g.glow(true)
      g.ring(x, BENCH_Y, TURN_RING, p.color)
      g.glow(false)
    }
    g.avatar(p, x, BENCH_Y, AVATAR)
    if (s.placed[p.id]) g.sprite(CHECK, x + TURN_RING + 1, BENCH_Y - 3)
    piecesLeft(s, a, p, now).forEach(function (t, k) {
      drawIcon(g, t, x + TURN_RING + 1 + ICONS[t][0].length / 2, BENCH_Y - 4 + k * ICON_GAP, 1)
    })
    g.tag(p, x, BENCH_TAG_Y)
    g.alpha(1)
  })
}

// Étiquettes du chantier (pseudos, nom de la pièce) : une ligne de texte [x0, x1, y], où y est le milieu de la
// ligne comme pour g.tag (texte de y - 3 à y + 3, fond d'un pixel tout autour) ; une ligne fait 9 px.
// NOTE 2026-11 : deux pièces voisines mêlaient les pseudos de leurs poseurs, et le pseudo du curseur mordait le
//   nom de sa pièce. Chaque étiquette part de sa place et remonte d'une ligne tant qu'elle recoupe une étiquette
//   déjà posée dans l'image ; passé le plafond du chantier, elle descend sous sa pièce. Le calcul est refait à
//   chaque image dans un tableau local : draw ne touche pas s.
const LINE = 9
const CHAR_W = 6
const TAG_CHARS = 8
const TEXT_UP = 3
const LABEL_TOP = GY + 2
const LABEL_GUARD = 32

// Étendue d'un texte centré en cx, recadré dans l'écran comme g.tag le fait, fond compris.
function labelSpan(a, text, cx) {
  const w = text.length * CHAR_W - 1
  const x0 = a.clamp(round(cx - w / 2), 1, a.W - w - 1)
  return [x0 - 1, x0 + w + 1]
}

function tagText(p) {
  return p.name.slice(0, TAG_CHARS).trim()
}

// Les boîtes déjà posées sont des rectangles [x0, x1, y0, y1[ : étiquettes, et cadre du curseur (drawRound).
function clash(boxes, span, y) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (span[0] < b[1] && b[0] < span[1] && y - TEXT_UP - 1 < b[3] && b[2] < y + TEXT_UP + 2) return true
  }
  return false
}

function keepLine(boxes, span, y) {
  boxes.push([span[0], span[1], y - TEXT_UP - 1, y + TEXT_UP + 2])
  return y
}

// Première ligne libre en remontant depuis up, sinon en descendant depuis down (sous la pièce) ; retenue dans boxes.
function freeLine(boxes, span, up, down) {
  let y = up
  while (y >= LABEL_TOP && clash(boxes, span, y)) y -= LINE
  if (y < LABEL_TOP) {
    // Une étiquette déjà posée bloque au plus deux lignes : quatorze étiquettes (douze pièces, le pseudo du
    // curseur et son nom) en bloquent moins de trente.
    y = down
    let guard = 0
    while (guard++ < LABEL_GUARD && clash(boxes, span, y)) y += LINE
  }
  return keepLine(boxes, span, y)
}

// Pièce du joueur du tour en aperçu sous son curseur, cadre à sa couleur, pseudo dessus et nom de la pièce
// dessous, ou au-dessus du pseudo près du sol (M7, B6) : tout le monde voit ce qu'il s'apprête à poser, et où.
const GHOST_ALPHA = 0.6
const NAME_BACK = 0.7
const NAME_DROP = 4
const TAG_ABOVE = 6
const TAG_BELOW = 5
// Pièce que le joueur du tour s'apprête à poser, ou -1 quand personne ne pose.
function shownPiece(s, a) {
  const p = a.turn.player
  return !p || a.turn.resolving || s.step !== 'build' || s.placed[p.id] ? -1 : pieceNow(s, p)
}

// Cadre du curseur, retenu avant les pseudos de la ronde : aucun ne passe sous l'aperçu de la pièce.
function cursorBox(s, a, boxes) {
  const t = shownPiece(s, a)
  if (t < 0) return
  const x = GX + s.cur.c * CELL
  const y = GY + s.cur.r * CELL
  boxes.push([x - 1, x + PIECES[t].w * CELL + 1, y - 1, y + CELL + 1])
}

function drawCursor(s, g, a, boxes) {
  const t = shownPiece(s, a)
  if (t < 0) return
  const p = a.turn.player
  const w = PIECES[t].w
  const x = GX + s.cur.c * CELL
  const y = GY + s.cur.r * CELL
  g.alpha(GHOST_ALPHA)
  for (let k = 0; k < w; k++) paintCell(g, PIECES[t].cell, x + k * CELL, y)
  if (PIECES[t].cell === SAW) g.circle(x + CELL / 2, y + CELL / 2, SAW_R, 'red')
  g.alpha(1)
  g.glow(true)
  g.frame(x - 1, y - 1, w * CELL + 2, CELL + 2, p.color)
  g.glow(false)
  const cx = x + w * CELL / 2
  const up = y - TAG_ABOVE
  const down = y + CELL + TAG_BELOW
  g.tag(p, cx, freeLine(boxes, labelSpan(a, tagText(p), cx), up, down))
  // Le nom va sous la pièce si la ligne est libre et au-dessus du sol, sinon sur une ligne libre au-dessus.
  const name = PIECES[t].name
  const span = labelSpan(a, name, cx)
  const below = y + CELL + NAME_DROP + TEXT_UP
  let ny = below
  if (below - TEXT_UP + CHAR_ROOM > GY + (ROWS - 1) * CELL || clash(boxes, span, below)) ny = freeLine(boxes, span, up, down)
  else keepLine(boxes, span, below)
  // Fond sombre, comme sous un pseudo : le nom reste lisible sur les pièces et les scies qu'il croise.
  g.alpha(NAME_BACK)
  g.rect(span[0], ny - TEXT_UP - 1, span[1] - span[0], LINE, 'bg')
  g.alpha(1)
  g.text(name, cx, ny - TEXT_UP, 'white', { align: 'center' })
}

// Pseudo du poseur sur chaque pièce de la ronde, jusqu'au départ de la course (B6), sans recouvrement.
const CHAR_ROOM = 6
const RECENT_UP = 4
function drawRecent(s, g, a, boxes) {
  s.recent.forEach(function (q) {
    if (q.o >= a.players.length) return
    const p = a.players[q.o]
    const cx = GX + (q.c + q.w / 2) * CELL
    const y = GY + q.r * CELL
    g.tag(p, cx, freeLine(boxes, labelSpan(a, tagText(p), cx), y - RECENT_UP, y + CELL + TAG_BELOW))
  })
}

// Coureurs : pseudo au-dessus (B6) ; dans la zone de départ, où ils se serrent, chacun a sa ligne, une par
// joueur (six hauteurs) ; grisés après une chute.
function drawRunners(s, g, a) {
  a.players.forEach(function (p) {
    const u = s.run[p.id]
    const cx = round(u.x + BODY / 2)
    // Tombé dans le trou, le coureur reste visible, grisé, au fond du chantier (B6).
    const cy = round(min(u.y, GY + ROWS * CELL - BODY) + BODY / 2)
    g.alpha(!a.connected(p) || u.dead ? DIM : 1)
    g.avatar(p, cx, cy, AVATAR)
    const crowded = u.x < GX + SAFE_LEFT * CELL ? p.id * LINE : 0
    g.tag(p, cx, max(LABEL_TOP, cy - TAG_LIFT - crowded))
    g.alpha(1)
  })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawCourse(s, g, a)
  const racing = a.turn.together || s.lastAge < REVEAL_WAIT
  if (racing) drawRunners(s, g, a)
  else {
    const boxes = []
    cursorBox(s, a, boxes)
    drawRecent(s, g, a, boxes)
    drawCursor(s, g, a, boxes)
  }
  if (!a.turn.together) { drawBench(s, g, a); return }
  g.glow(true)
  g.text('COUREZ !', a.W / 2, TOP_Y, 'white', { size: 2, align: 'center' })
  g.glow(false)
}

// Robot poseur : réfléchit 1 à 2 s, puis va à la place conseillée (s.hint), sur le chemin des coureurs.
// Robot coureur : file vers le drapeau, saute devant un mur, un trou ou un piège, parfois trop tard.
const SALT_THINK = 0.31
const SALT_RUN = 0.83
const BOT_MISS = 0.35
const BOT_HESITATE = 0.12
const BOT_LOOK = 2

function botBuild(s, p, a) {
  if (s.step !== 'build' || s.placed[p.id]) return {}
  if (a.turn.seconds - a.turn.timeLeft < BOT_THINK + botNoise(s, a, p, SALT_THINK) * BOT_THINK_SPREAD) return {}
  const goal = s.hint
  if (!goal) return {}
  const dx = Math.sign(goal.c - s.cur.c)
  const dy = Math.sign(goal.r - s.cur.r)
  return { x: dx, y: dy, a: dx === 0 && dy === 0 }
}

function isDanger(t) { return t === SPIKES || t === SAW }

function botRun(s, p, a) {
  const u = s.run[p.id]
  if (u.done) return {}
  const here = cellIndex(u.x + BODY / 2, u.y + BODY / 2)
  let threat = isSolid(cellAt(s, here.c + 1, here.r))
  for (let k = 1; k <= BOT_LOOK; k++) {
    if (isDanger(cellAt(s, here.c + k, here.r)) || isDanger(cellAt(s, here.c + k, here.r + 1))) threat = true
    if (k === 1 && !isSolid(cellAt(s, here.c + k, here.r + 1))) threat = true
  }
  const tick = floor(a.t * 4)
  const sure = botNoise(s, a, p, SALT_RUN + tick) > BOT_MISS
  const pause = botNoise(s, a, p, SALT_THINK + tick) < BOT_HESITATE
  return { x: pause ? 0 : 1, a: threat && sure && a.frame % 2 === 0 }
}

// Le robot ne lit que ce que montre l'écran commun : chantier, pièces du banc, coureurs (N9).
function botInput(s, p, a) {
  return a.turn.together ? botRun(s, p, a) : botBuild(s, p, a)
}

// Pictogrammes des cinq pièces, dans l'ordre de PIECES, pour le banc.
const ICONS = [
  ['wwwwwwwwwwww', 'ssssssssssss', 'ssssssssssss'],
  ['.r...r...r..', 'rrr.rrr.rrr.', 'rrrrrrrrrrrr'],
  ['wwwwww', '..w...', '...w..', '..w...', '...w..', 'ssssss'],
  ['.w..w.', 'w.ww.w', '..ww..', 'w.ww.w', '.w..w.', 'ssssss'],
  ['....rrrr........', '...rrwwrr.......', 'ssrrwwwwrrssssss', '...rrwwrr.......', '....rrrr........'],
]
function drawIcon(g, t, cx, cy, scale) {
  const rows = ICONS[t]
  g.sprite(rows, round(cx - rows[0].length * scale / 2), round(cy - rows.length * scale / 2), { scale: scale })
}

Arcadian.game({
  title: 'Chantier Piégé',
  bot: botInput,
  tagline: 'Piège le parcours sous les yeux de tous, puis cours au drapeau',
  players: { min: 2, max: 6 },
  controls: 'dpad+a',
  duration: 180,
  genre: ['strategie', 'reflexe'],
  tags: ['plateforme', 'pieges', 'chantier', 'saut', 'course'],
  mode: 'mixed',
  turn: { seconds: 6 },
  // NOTE 2026-11 : la croix et A ont un rôle par moment du tour (pose, puis course) : chaque légende dit les
  //   deux et reprend les mots des a.tell du jeu (« POSE TA PIECE » au tour de pose, « A = SAUTER » à la course).
  howto: {
    aim: 'Arrive au drapeau et fais tomber les autres dans tes pièges',
    pad: { dpad: 'Déplacer ou courir', a: 'Poser ou sauter' },
    tips: ['Si tout le monde arrive, personne ne marque', 'Une pose qui ferme le chemin du drapeau est refusée'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'ARCADIAN' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  turnStart: startTurn,
  timeout: timeoutTurn,
  togetherEnd: resolveRun,
})
