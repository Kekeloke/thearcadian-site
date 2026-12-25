// Territoire Néon : jeu officiel Arcadian, des pinceaux de lumière qui repeignent les toits d'une ville la nuit.
// Rôle : de 2 à 8 joueurs sur une grille ; on sort de sa zone en laissant une traînée, on rentre pour peindre la
// boucle, et couper la traînée d'un autre le renvoie chez lui avec la moitié de sa zone en moins.
// Contrat : sdk/SPEC.md (règles A à T, v1.6 : a.sfx avec step, a.announce, a.award) ; aucun écran privé (N4).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` (grilles de 32 lignes de 62 cases) ;
// hasard par a.rand() seulement ; draw et bot ne font que lire ; aucune récursion, chaque parcours est borné.
// Testé par : npm run validate -- sdk/games/territoire-neon.js ; scripts/test-sdk.js ; npm run shots -- territoire-neon.

// Grille de 62 x 32 cases de 5 px : le terrain va de x 5 à 315 et de y 17 à 177, hors du bandeau (F9).
const CELL = 5
const COLS = 62
const ROWS = 32
const FIELD_X = 5
const FIELD_Y = 17

// Valeurs d'une case de la grille own : 0 neutre, id + 1 pour un joueur, ROCK pour une cheminée infranchissable.
const ROCK = -1
const START_HALF = 2
const RESPAWN_HALF = 1

// Vitesse en px/s : base + palier * niveau de l'option « Vitesse » ; ruée finale, rattrapage et turbo multiplient.
const SPEED_BASE = 24
const SPEED_PER_LEVEL = 6
const FINALE_FROM = 2 / 3
const FINALE_SPEED = 1.25
const CATCHUP_SPEED = 1.15
const TURBO_SPEED = 1.4
const TURBO_SECONDS = 4
// Un virage demandé avant la mi-case s'applique tout de suite (C9) ; deux virages au plus en attente (C11).
const TURN_SNAP = 0.5
const TURN_QUEUE_MAX = 2

const RESPAWN_SECONDS = 2
const INVULN_SECONDS = 1.5
const BLINK_SECONDS = 0.1
const GHOST_ALPHA = 0.35
const SPAWN_TRIES = 50
const SPAWN_MARGIN = 2

// Anti-camping : 4 s dans sa zone sans en sortir, puis une case du bord s'efface toutes les 0,5 s.
const CAMP_SECONDS = 4
const ERODE_EVERY = 0.5
// Une case perdue clignote une demi-seconde avant de changer de main : aucune perte silencieuse (E11).
const FADE_FRAMES = 30
// Puis la moitié perdue s'efface en vague, de la case la plus loin vers le point de retour : une demi-seconde de plus.
const WAVE_FRAMES = 30

// Pots de peinture : un toutes les 12 s, annoncé 1 s avant par un anneau (E11) ; la bombe peint 7 x 7 cases.
const POT_EVERY = 12
const POT_WARN = 1
const POT_LIFE = 10
const BOMB_HALF = 3
const POT_TRIES = 50

// Terrains : rochers (blocs gris), étoiles (cases qui comptent triple).
const ROCK_MIN = 4
const ROCK_MAX = 6
const ROCK_TRIES = 50
const ROCK_MARGIN = 3
const ROCK_GAP = 2
const STAR_GROUPS = 6
const STAR_WEIGHT = 3
const STAR_TRIES = 50
const MEGA_LOOP_PCT = 8
const COMBO_MAX = 12

const LAST_SECONDS = 10
const SHARE_MARK_T = 60
const ANNOUNCE_GAP_FRAMES = 180
const ANNOUNCE_KEEP_FRAMES = 120
const AWARD_EVERY_FRAMES = 30
const ZONE_ALPHA = 0.42
const LIEU_ALPHA = 0.18
const LIEU_MAX_CHARS = 12
const TAG_GAP = 8
// Une case de traînée ne porte qu'un peintre. Qui passe sur la traînée d'un autre (protégé, ou entré au même pas)
// la laisse intacte et note la case, peinte à sa propre boucle : aucune des deux boucles n'a de trou (I3 : borné).
const OVER_MAX = 40

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Couleur joueur n° 4 (SPEC §7) : les étoiles du décor passent au blanc quand un joueur porte le jaune (B5 avant F7).
const YELLOW_PLAYER_HEX = '#ffd700'

const TERRAINS = ['classique', 'rochers', 'etoiles']
const TERRAIN_NAMES = { classique: 'CLASSIQUE', rochers: 'ROCHERS', etoiles: 'ETOILES' }
const BONUS_KINDS = ['turbo', 'bombe']
const TITLES = {
  king: 'ROI DU TERRAIN',
  loop: 'BOUCLE GEANTE',
  cutter: 'COUPEUR FOU',
  hunter: 'CHASSEUR DE ROI',
  clean: 'INTOUCHABLE',
  comeback: 'ROI DU RETOUR',
  voyager: 'GRAND VOYAGEUR',
  kamikaze: 'KAMIKAZE',
  rest: 'PETIT PINCEAU',
}

// Pinceau vu de dessus : un prisme de lumière avec un œil, à la couleur du joueur (#). La pupille, dessinée à part,
// regarde la dernière flèche appuyée pendant LOOK_FRAMES, même refusée (demi-tour) : chaque appui se voit (C8).
const PEN = ['...##...', '..####..', '.##ww##.', '##wwww##', '##wwww##', '.##ww##.', '..####..', '...##...']
const LOOK_FRAMES = 24
const POT = ['..www..', '.w...w.', 'yyyyyyy', 'yyywyyy', 'yywwwyy', 'yyywyyy', '.yyyyy.']
const STAR = ['.#.', '###', '.#.']

function cellX(c) {
  return FIELD_X + c * CELL
}

function cellY(r) {
  return FIELD_Y + r * CELL
}

function inBounds(c, r) {
  return c >= 0 && c < COLS && r >= 0 && r < ROWS
}

function makeGrid(v) {
  const rows = []
  for (let r = 0; r < ROWS; r++) {
    const row = []
    for (let c = 0; c < COLS; c++) row.push(v)
    rows.push(row)
  }
  return rows
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_MAX))
}

// Une case étoilée compte triple ; hors du terrain Étoiles, la grille des étoiles reste vide (état plus léger).
function cellWeight(s, c, r) {
  return s.star.length > 0 && s.star[r][c] === 1 ? STAR_WEIGHT : 1
}

// Places réparties sur une ou deux rangées ; une rangée part vers le haut, l'autre vers le bas : personne ne
// fonce sur un voisin au départ (B3). Le tirage au sort des places se fait dans initState.
function startSlot(i, n) {
  const rowsUsed = n <= 3 ? 1 : 2
  const perRow = rowsUsed === 1 ? n : Math.ceil(n / 2)
  const row = Math.floor(i / perRow)
  const inRow = row === rowsUsed - 1 ? n - perRow * (rowsUsed - 1) : perRow
  const k = i - row * perRow
  const c = Math.floor(((k + 0.5) * COLS) / inRow)
  const r = rowsUsed === 1 ? Math.floor(ROWS / 2) : Math.floor(((row + 0.5) * ROWS) / 2)
  const up = rowsUsed === 1 ? k % 2 === 0 : row === 0
  return { c: c, r: r, dx: 0, dy: up ? -1 : 1 }
}

function paintSquare(s, c0, r0, half, value) {
  for (let r = r0 - half; r <= r0 + half; r++) {
    for (let c = c0 - half; c <= c0 + half; c++) {
      if (inBounds(c, r) && s.own[r][c] !== ROCK) s.own[r][c] = value
    }
  }
}

// Zone libre de toute cheminée et de toute case peinte, marge comprise : les rochers ne collent ni un mur ni
// un autre rocher, si bien qu'un pinceau qui bute dessus trouve toujours un côté libre (E12).
function areaClear(s, c0, r0, w, h, gap) {
  for (let r = r0 - gap; r < r0 + h + gap; r++) {
    for (let c = c0 - gap; c < c0 + w + gap; c++) {
      if (!inBounds(c, r) || s.own[r][c] !== 0) return false
    }
  }
  return true
}

function placeRocks(s, a) {
  const count = a.randInt(ROCK_MIN, ROCK_MAX)
  for (let k = 0; k < count; k++) {
    for (let tries = 0; tries < ROCK_TRIES; tries++) {
      const w = a.randInt(2, 4)
      const h = a.randInt(2, 3)
      const c0 = a.randInt(ROCK_MARGIN, COLS - ROCK_MARGIN - w)
      const r0 = a.randInt(ROCK_MARGIN, ROWS - ROCK_MARGIN - h)
      if (!areaClear(s, c0, r0, w, h, ROCK_GAP)) continue
      for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) s.own[r][c] = ROCK
      break
    }
  }
}

// Une étoile est une croix de cinq cases ; on n'en pose jamais sur une zone de départ.
function placeStars(s, a) {
  s.star = makeGrid(0)
  for (let k = 0; k < STAR_GROUPS; k++) {
    for (let tries = 0; tries < STAR_TRIES; tries++) {
      const c0 = a.randInt(2, COLS - 3)
      const r0 = a.randInt(2, ROWS - 3)
      if (!areaClear(s, c0 - 1, r0 - 1, 3, 3, 1) || s.star[r0][c0] === 1) continue
      const cross = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
      cross.forEach(function (d) {
        s.star[r0 + d[1]][c0 + d[0]] = 1
      })
      break
    }
  }
}

function makePen(slot, st) {
  return {
    slot: slot,
    c: st.c,
    r: st.r,
    dx: st.dx,
    dy: st.dy,
    prog: 0,
    queue: [],
    turned: false,
    inX: 0,
    inY: 0,
    lookX: st.dx,
    lookY: st.dy,
    lookAt: -LOOK_FRAMES,
    trailN: 0,
    over: [],
    dead: 0,
    invuln: 0,
    idle: 0,
    erodeT: 0,
    boost: 0,
    combo: 0,
    exits: 0,
    turnsOut: 0,
    exitC: st.c,
    exitR: st.r,
    spawnC: st.c,
    spawnR: st.r,
    stats: { cuts: 0, kingCuts: 0, bestLoop: 0, deaths: 0, maxTrail: 0, share60: -1 },
  }
}

function totalWeight(s) {
  let total = 0
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (s.own[r][c] !== ROCK) total += cellWeight(s, c, r)
  }
  return Math.max(1, total)
}

function initState(a) {
  const n = a.players.length
  // Les places sont tirées au sort : personne ne garde le même coin d'une manche à l'autre (B3).
  const order = a.shuffle(
    a.players.map(function (p) {
      return p.id
    })
  )
  const wanted = a.opt.terrain
  const terrain = TERRAINS.indexOf(wanted) >= 0 ? wanted : a.pick(TERRAINS)
  const s = {
    own: makeGrid(0),
    trail: makeGrid(0),
    fade: makeGrid(0),
    star: [],
    pens: [],
    terrain: terrain,
    bonus: a.pick(BONUS_KINDS),
    pot: null,
    potT: POT_EVERY,
    finale: false,
    lastTick: -1,
    sfxFrames: [],
    told: false,
    total: 1,
    dirty: true,
    ann: { text: TERRAIN_NAMES[terrain], color: 'cyan', prio: 1, at: 0 },
    annLast: -ANNOUNCE_GAP_FRAMES,
    awardT: 0,
  }
  s.pens = a.players.map(function (p) {
    const slot = order.indexOf(p.id)
    const st = startSlot(slot, n)
    paintSquare(s, st.c, st.r, START_HALF, p.id + 1)
    return makePen(slot, st)
  })
  if (terrain === 'rochers') placeRocks(s, a)
  if (terrain === 'etoiles') placeStars(s, a)
  s.total = totalWeight(s)
  return s
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'CROIX = DIRIGER')
  })
}

function axis(v) {
  return v > 0 ? 1 : v < 0 ? -1 : 0
}

function lastTurn(pen) {
  return pen.queue.length > 0 ? pen.queue[pen.queue.length - 1] : { x: pen.dx, y: pen.dy }
}

// Chaque nouvel appui entre dans une file de deux virages : un double virage rapide n'est pas perdu (C11).
function queueTurn(pen, d) {
  if (d.x === 0 && d.y === 0) return
  const last = lastTurn(pen)
  if ((d.x === last.x && d.y === last.y) || (d.x === -last.x && d.y === -last.y)) return
  if (pen.queue.length < TURN_QUEUE_MAX) pen.queue.push({ x: d.x, y: d.y })
}

// Diagonale de la croix, lue une seule fois quand elle apparaît : la flèche qui vient de s'ajouter tourne
// d'abord, celle qui était tenue suit (même lecture que serpents-neon.js : pas d'escalier involontaire).
function queueDiagonal(pen, x, y, wasX, wasY) {
  const last = lastTurn(pen)
  const fromX = wasX === x && wasY === 0
  if (!fromX && !(wasY === y && wasX === 0)) return queueTurn(pen, last.x !== 0 ? { x: 0, y: y } : { x: x, y: 0 })
  const held = fromX ? { x: x, y: 0 } : { x: 0, y: y }
  queueTurn(pen, fromX ? { x: 0, y: y } : { x: x, y: 0 })
  if (held.x !== last.x || held.y !== last.y) queueTurn(pen, held)
}

function readInput(a, p, pen) {
  const input = a.input(p)
  const x = axis(input.x)
  const y = axis(input.y)
  if (x === pen.inX && y === pen.inY) return
  if (x !== 0 || y !== 0) {
    pen.lookX = x
    pen.lookY = y
    pen.lookAt = a.frame
  }
  if (x !== 0 && y !== 0) queueDiagonal(pen, x, y, pen.inX, pen.inY)
  else queueTurn(pen, { x: x, y: y })
  pen.inX = x
  pen.inY = y
}

// Un seul virage par case, jamais de demi-tour : on retomberait sur sa propre traînée.
function applyTurn(pen) {
  if (pen.turned || pen.queue.length === 0 || pen.prog >= CELL * TURN_SNAP) return
  const d = pen.queue.shift()
  if (d.x === -pen.dx && d.y === -pen.dy) return
  pen.dx = d.x
  pen.dy = d.y
  pen.turned = true
  if (pen.trailN > 0) pen.turnsOut += 1
}

function blockedCell(s, c, r) {
  return !inBounds(c, r) || s.own[r][c] === ROCK
}

function ownTrail(s, id, c, r) {
  return inBounds(c, r) && s.trail[r][c] === id + 1
}

// Le bord et les cheminées ne tuent pas : on les longe, vers le centre d'abord, en évitant sa propre traînée.
// Personne ne meurt d'une latence de 150 ms contre un mur (C11).
function slide(s, id, pen) {
  const opts = pen.dx !== 0 ? [{ x: 0, y: 1 }, { x: 0, y: -1 }] : [{ x: 1, y: 0 }, { x: -1, y: 0 }]
  const pref = pen.dx !== 0 ? (pen.r < ROWS / 2 ? 0 : 1) : pen.c < COLS / 2 ? 0 : 1
  const order = [opts[pref], opts[1 - pref]]
  let choice = null
  order.forEach(function (d) {
    const c = pen.c + d.x
    const r = pen.r + d.y
    if (choice === null && !blockedCell(s, c, r) && !ownTrail(s, id, c, r)) choice = d
  })
  order.forEach(function (d) {
    if (choice === null && !blockedCell(s, pen.c + d.x, pen.r + d.y)) choice = d
  })
  if (choice === null) choice = { x: -pen.dx, y: -pen.dy }
  pen.dx = choice.x
  pen.dy = choice.y
  pen.queue = []
}

function planTarget(s, id) {
  const pen = s.pens[id]
  if (blockedCell(s, pen.c + pen.dx, pen.r + pen.dy)) slide(s, id, pen)
  return { c: pen.c + pen.dx, r: pen.r + pen.dy }
}

function isProtected(s, a, id) {
  return s.pens[id].invuln > 0 || !a.connected(id)
}

// Tous les pinceaux qui changent de case au même pas sont jugés sur la même photo des traînées : l'ordre des
// joueurs ne compte pas, et deux pinceaux qui se coupent l'un l'autre tombent ensemble.
function resolveSteps(s, a, movers) {
  const targets = movers.map(function (id) {
    return planTarget(s, id)
  })
  const kills = []
  movers.forEach(function (id, k) {
    const t = targets[k]
    if (blockedCell(s, t.c, t.r)) return
    const owner = s.trail[t.r][t.c] - 1
    if (owner < 0 || isProtected(s, a, owner)) return
    if (kills.some(function (kl) { return kl.victim === owner })) return
    kills.push({ victim: owner, by: owner === id ? -1 : id })
  })
  kills.forEach(function (kl) {
    killPen(s, a, kl.victim, kl.by)
  })
  movers.forEach(function (id, k) {
    const pen = s.pens[id]
    const t = targets[k]
    if (pen.dead > 0 || blockedCell(s, t.c, t.r)) return
    const fromC = pen.c
    const fromR = pen.r
    pen.c = t.c
    pen.r = t.r
    pen.prog = Math.max(0, pen.prog - CELL)
    pen.turned = false
    enterCell(s, a, id, fromC, fromR)
  })
}

function penCenter(pen) {
  return { x: cellX(pen.c) + CELL / 2, y: cellY(pen.r) + CELL / 2 }
}

function pctText(s, weight) {
  const pct = (100 * weight) / s.total
  return pct >= 1 ? String(Math.round(pct)) : String(Math.round(pct * 10) / 10)
}

// Meneur strict : un score plus haut que tous les autres ; à égalité, personne n'est roi.
function isLeader(s, a, id) {
  const mine = a.score(id)
  return mine > 0 && a.players.every(function (p) {
    return p.id === id || a.score(p.id) < mine
  })
}

// Parcours en largeur depuis le bord, file locale et garde (I4, I7) : tout ce que le dehors n'atteint pas sans
// traverser la zone du peintre est enfermé, donc peint. Les cheminées laissent passer le dehors.
function fillEnclosed(s, id) {
  const mark = id + 1
  const seen = makeGrid(0)
  const queue = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const edge = r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1
      if (edge && s.own[r][c] !== mark) {
        seen[r][c] = 1
        queue.push(r * COLS + c)
      }
    }
  }
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  let head = 0
  while (head < queue.length && head < COLS * ROWS) {
    const i = queue[head]
    head += 1
    const c0 = i % COLS
    const r0 = Math.floor(i / COLS)
    steps.forEach(function (d) {
      const c = c0 + d[0]
      const r = r0 + d[1]
      if (!inBounds(c, r) || seen[r][c] === 1 || s.own[r][c] === mark) return
      seen[r][c] = 1
      queue.push(r * COLS + c)
    })
  }
  let gained = 0
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (seen[r][c] === 1 || s.own[r][c] === mark || s.own[r][c] === ROCK) continue
      gained += cellWeight(s, c, r)
      s.own[r][c] = mark
      s.fade[r][c] = 0
    }
  }
  return gained
}

// Rentrer chez soi peint la traînée et tout ce qu'elle enferme ; la note monte à chaque boucle d'affilée (H6).
function closeLoop(s, a, id) {
  const pen = s.pens[id]
  const mark = id + 1
  const trailLen = pen.trailN
  let gained = 0
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (s.trail[r][c] !== mark) continue
      s.trail[r][c] = 0
      if (s.own[r][c] === mark || s.own[r][c] === ROCK) continue
      gained += cellWeight(s, c, r)
      s.own[r][c] = mark
      s.fade[r][c] = 0
    }
  }
  pen.over.forEach(function (i) {
    const c = i % COLS
    const r = Math.floor(i / COLS)
    if (s.own[r][c] === mark || s.own[r][c] === ROCK) return
    gained += cellWeight(s, c, r)
    s.own[r][c] = mark
    s.fade[r][c] = 0
  })
  pen.over = []
  gained += fillEnclosed(s, id)
  pen.trailN = 0
  pen.turnsOut = 0
  pen.combo += 1
  pen.stats.maxTrail = Math.max(pen.stats.maxTrail, trailLen)
  pen.stats.bestLoop = Math.max(pen.stats.bestLoop, gained)
  s.dirty = true
  const at = penCenter(pen)
  a.popup(at.x, Math.max(a.top + 6, at.y - 8), '+' + pctText(s, gained) + ' %', a.players[id].color)
  a.burst(at.x, at.y, a.players[id].color, Math.min(40, 8 + Math.floor(gained / 4)))
  playSfx(s, a, 'coin', pen.combo - 1)
  a.rumble(id, 80)
  if ((100 * gained) / s.total >= MEGA_LOOP_PCT) requestAnnounce(s, a, 'MEGA BOUCLE !', 'yellow', 2)
}

function enterCell(s, a, id, fromC, fromR) {
  const pen = s.pens[id]
  if (s.own[pen.r][pen.c] === id + 1) {
    if (pen.trailN > 0) closeLoop(s, a, id)
  } else {
    if (pen.trailN === 0) {
      pen.exits += 1
      pen.turnsOut = 0
      pen.exitC = fromC
      pen.exitR = fromR
    }
    const held = s.trail[pen.r][pen.c]
    if (held === 0) s.trail[pen.r][pen.c] = id + 1
    else if (held !== id + 1 && pen.over.length < OVER_MAX) pen.over.push(pen.r * COLS + pen.c)
    pen.trailN += 1
    pen.idle = 0
  }
  if (s.pot !== null && s.pot.warn <= 0 && s.pot.c === pen.c && s.pot.r === pen.r) takePot(s, a, id)
}

// Le pinceau revient sur une case de ce qui lui reste ; sans zone, sur une case neutre ; en dernier recours,
// sur sa place de départ (I8). La place est choisie à la chute et montrée pendant toute l'attente (E11).
function chooseSpawn(s, a, id) {
  const pen = s.pens[id]
  const mine = []
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) if (s.own[r][c] === id + 1 && s.fade[r][c] === 0) mine.push(r * COLS + c)
  }
  if (mine.length > 0) {
    const i = mine[a.randInt(0, mine.length - 1)]
    pen.spawnC = i % COLS
    pen.spawnR = Math.floor(i / COLS)
    return
  }
  for (let k = 0; k < SPAWN_TRIES; k++) {
    const c = a.randInt(SPAWN_MARGIN, COLS - 1 - SPAWN_MARGIN)
    const r = a.randInt(SPAWN_MARGIN, ROWS - 1 - SPAWN_MARGIN)
    if (s.own[r][c] === 0 && s.trail[r][c] === 0) {
      pen.spawnC = c
      pen.spawnR = r
      return
    }
  }
  const st = startSlot(pen.slot, s.pens.length)
  pen.spawnC = st.c
  pen.spawnR = st.r
}

// Perte lisible : la moitié de la zone la plus loin du point de retour clignote puis s'efface (ou passe au
// coupeur pendant la ruée finale). Le code de fade garde les pas restants et le nouveau propriétaire.
function loseHalf(s, id, to) {
  const pen = s.pens[id]
  const cells = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (s.own[r][c] === id + 1) cells.push({ c: c, r: r, d: Math.abs(c - pen.spawnC) + Math.abs(r - pen.spawnR) })
    }
  }
  cells.sort(function (u, v) {
    return v.d - u.d || u.r - v.r || u.c - v.c
  })
  const lost = Math.floor(cells.length / 2)
  for (let k = 0; k < lost; k++) {
    const wave = Math.floor((k * WAVE_FRAMES) / lost)
    s.fade[cells[k].r][cells[k].c] = (FADE_FRAMES + wave) * 16 + to
  }
}

function killPen(s, a, id, by) {
  const pen = s.pens[id]
  const wasKing = isLeader(s, a, id)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (s.trail[r][c] === id + 1) s.trail[r][c] = 0
  }
  const at = penCenter(pen)
  a.burst(at.x, at.y, a.players[id].color, 30)
  a.shake(6, 0.3)
  playSfx(s, a, 'lose')
  a.rumble(id, 300)
  a.tell(id, 'RETOUR DANS ' + RESPAWN_SECONDS + ' S')
  pen.trailN = 0
  pen.over = []
  pen.turnsOut = 0
  pen.queue = []
  pen.prog = 0
  pen.combo = 0
  pen.boost = 0
  pen.idle = 0
  pen.dead = RESPAWN_SECONDS
  pen.stats.deaths += 1
  chooseSpawn(s, a, id)
  loseHalf(s, id, s.finale && by >= 0 ? by + 1 : 0)
  if (by < 0) return
  const cutter = s.pens[by]
  cutter.stats.cuts += 1
  a.popup(at.x, Math.max(a.top + 6, at.y - 8), 'COUPE !', a.players[by].color)
  a.rumble(by, 120)
  if (!wasKing) return
  cutter.stats.kingCuts += 1
  requestAnnounce(s, a, 'ROI COUPE !', 'pink', 3)
}

// Peint un carré pour le joueur id : les cases y cessent de s'effacer, la traînée du peintre devient zone.
function claimSquare(s, id, c0, r0, half) {
  for (let r = r0 - half; r <= r0 + half; r++) {
    for (let c = c0 - half; c <= c0 + half; c++) {
      if (!inBounds(c, r) || s.own[r][c] === ROCK) continue
      s.own[r][c] = id + 1
      s.fade[r][c] = 0
      if (s.trail[r][c] === id + 1) s.trail[r][c] = 0
    }
  }
  s.dirty = true
}

// Longueur du chemin hors de la zone : la traînée visible, plus les cases passées sur la traînée d'un autre.
function countTrail(s, id) {
  let n = s.pens[id].over.length
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (s.trail[r][c] === id + 1) n += 1
  }
  return n
}

// Retour au bout de 2 s (B11) sur une zone sûre de 3 x 3, protégé 1,5 s en clignotant (E8), tourné vers le centre.
function placePen(s, a, id) {
  const pen = s.pens[id]
  pen.c = pen.spawnC
  pen.r = pen.spawnR
  claimSquare(s, id, pen.c, pen.r, RESPAWN_HALF)
  const dc = COLS / 2 - pen.c
  const dr = ROWS / 2 - pen.r
  pen.dx = Math.abs(dc) >= Math.abs(dr) ? (dc >= 0 ? 1 : -1) : 0
  pen.dy = pen.dx === 0 ? (dr >= 0 ? 1 : -1) : 0
  pen.prog = 0
  pen.queue = []
  pen.turned = false
  pen.invuln = INVULN_SECONDS
  pen.trailN = countTrail(s, id)
  const at = penCenter(pen)
  a.burst(at.x, at.y, a.players[id].color, 16)
}

// Les cases perdues changent de main à la fin de leur clignotement ; une case reprise entre-temps est épargnée.
function stepFades(s) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const f = s.fade[r][c]
      if (f === 0) continue
      const left = Math.floor(f / 16) - 1
      const to = f % 16
      if (left > 0) {
        s.fade[r][c] = left * 16 + to
        continue
      }
      s.fade[r][c] = 0
      if (s.own[r][c] !== ROCK) s.own[r][c] = to
      s.dirty = true
    }
  }
}

// Qui campe chez soi perd une case de bord toutes les 0,5 s, la plus loin de son pinceau ; il garde au moins 3 x 3.
function erodeOne(s, id) {
  const pen = s.pens[id]
  const mark = id + 1
  let best = null
  let bestD = -1
  let owned = 0
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (s.own[r][c] !== mark) continue
      owned += 1
      if (s.fade[r][c] !== 0) continue
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) {
        return !inBounds(c + d[0], r + d[1]) || s.own[r + d[1]][c + d[0]] !== mark
      })
      const d = Math.abs(c - pen.c) + Math.abs(r - pen.r)
      if (edge && d > bestD) {
        best = { c: c, r: r }
        bestD = d
      }
    }
  }
  if (best !== null && owned > (RESPAWN_HALF * 2 + 1) * (RESPAWN_HALF * 2 + 1)) s.fade[best.r][best.c] = FADE_FRAMES * 16
}

function stepCamp(s, a, id) {
  const pen = s.pens[id]
  if (pen.trailN > 0 || s.own[pen.r][pen.c] !== id + 1) return
  const before = pen.idle
  pen.idle += a.dt
  if (pen.idle < CAMP_SECONDS) return
  // On regarde la télé, pas le téléphone (C6) : l'alerte s'y lit aussi, en orange comme tout danger (F7).
  if (before < CAMP_SECONDS) {
    const at = penCenter(pen)
    a.tell(id, 'SORS !')
    a.popup(at.x, Math.max(a.top + 6, at.y - 8), 'SORS !', 'orange')
  }
  pen.erodeT -= a.dt
  if (pen.erodeT > 0) return
  pen.erodeT = ERODE_EVERY
  erodeOne(s, id)
}

// Un pot naît sur une case neutre sans traînée, loin des bords, tiré au sort : il n'est le voisin attitré de
// personne (E9). L'anneau qui se resserre l'annonce une seconde avant qu'on puisse le prendre (E11).
function spawnPot(s, a) {
  for (let k = 0; k < POT_TRIES; k++) {
    const c = a.randInt(SPAWN_MARGIN, COLS - 1 - SPAWN_MARGIN)
    const r = a.randInt(SPAWN_MARGIN, ROWS - 1 - SPAWN_MARGIN)
    if (s.own[r][c] === 0 && s.trail[r][c] === 0) {
      s.pot = { c: c, r: r, warn: POT_WARN, life: POT_LIFE }
      return
    }
  }
  s.potT = POT_EVERY
}

function updatePot(s, a) {
  if (!a.opt.pots) return
  if (s.pot === null) {
    s.potT -= a.dt
    if (s.potT <= 0) spawnPot(s, a)
    return
  }
  if (s.pot.warn > 0) {
    s.pot.warn = Math.max(0, s.pot.warn - a.dt)
    // Le pot dit ce qu'il contient en apparaissant : on sait pour quoi on fonce (E11, T10).
    if (s.pot.warn > 0) return
    const x = cellX(s.pot.c) + CELL / 2
    a.popup(x, Math.max(a.top + 6, cellY(s.pot.r) - 4), s.bonus === 'turbo' ? 'TURBO' : 'BOMBE', 'yellow')
    return
  }
  s.pot.life -= a.dt
  if (s.pot.life > 0) return
  s.pot = null
  s.potT = POT_EVERY
}

function takePot(s, a, id) {
  const pen = s.pens[id]
  const at = penCenter(pen)
  s.pot = null
  s.potT = POT_EVERY
  a.burst(at.x, at.y, 'yellow', 20)
  a.rumble(id, 120)
  if (s.bonus === 'turbo') {
    pen.boost = TURBO_SECONDS
    a.popup(at.x, Math.max(a.top + 6, at.y - 8), 'TURBO !', 'yellow')
    playSfx(s, a, 'power')
    return
  }
  claimSquare(s, id, pen.c, pen.r, BOMB_HALF)
  pen.trailN = countTrail(s, id)
  a.popup(at.x, Math.max(a.top + 6, at.y - 8), 'BOMBE !', 'yellow')
  a.shake(3, 0.2)
  playSfx(s, a, 'boom')
}

// Ruée finale et dernières secondes attendent s'il le faut toute la pause de 3 s : l'événement du dernier tiers
// est toujours annoncé (T8), même juste après une MEGA BOUCLE ou un ROI COUPE (sinon il s'oubliait avant son tour).
const ANNOUNCE_MUST_PRIO = 4

function announceKeep(ann) {
  return ann.prio >= ANNOUNCE_MUST_PRIO ? ANNOUNCE_GAP_FRAMES : ANNOUNCE_KEEP_FRAMES
}

// File d'une seule annonce : la plus forte attend que 3 s se soient écoulées depuis la précédente (G8), et
// s'oublie au bout de 2 s ; une annonce dépassée ne surgit pas hors de propos.
function requestAnnounce(s, a, text, color, prio) {
  if (s.ann !== null && s.ann.prio > prio && a.frame - s.ann.at < announceKeep(s.ann)) return
  s.ann = { text: text, color: color, prio: prio, at: a.frame }
}

function flushAnnounce(s, a) {
  if (s.ann === null) return
  if (a.frame - s.ann.at > announceKeep(s.ann)) {
    s.ann = null
    return
  }
  if (a.frame - s.annLast < ANNOUNCE_GAP_FRAMES) return
  a.announce(s.ann.text, s.ann.color)
  s.annLast = a.frame
  s.ann = null
}

// Dernier tiers : ruée finale (plus vite, et la moitié coupée passe au coupeur) ; 10 dernières secondes : le
// bord pulse, un blip par seconde, la musique au plus fort (D6, D7).
function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    requestAnnounce(s, a, 'RUEE FINALE', 'orange', 4)
    playSfx(s, a, 'power')
    a.shake(3, 0.3)
    a.intensity(0.8)
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    if (s.lastTick < 0 || s.lastTick > LAST_SECONDS) {
      requestAnnounce(s, a, '10 SECONDES', 'red', 5)
      a.intensity(1)
    }
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function recountScores(s, a) {
  if (!s.dirty) return
  s.dirty = false
  const weights = a.players.map(function () {
    return 0
  })
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = s.own[r][c]
      if (v > 0 && v <= weights.length) weights[v - 1] += cellWeight(s, c, r)
    }
  }
  weights.forEach(function (w, id) {
    a.setScore(id, Math.round((100 * w) / s.total))
  })
}

// Rattrapage (E6) : les deux derniers (le dernier seul à moins de 4 joueurs) vont un peu plus vite, tant qu'ils
// sont derrière le meneur.
function laggers(a) {
  const n = a.players.length
  if (n < 2) return []
  const lead = Math.max.apply(null, a.players.map(function (p) {
    return a.score(p.id)
  }))
  const ids = a.players.map(function (p) {
    return p.id
  }).sort(function (u, v) {
    return a.score(u) - a.score(v) || u - v
  })
  return ids.slice(0, n >= 4 ? 2 : 1).filter(function (id) {
    return a.score(id) < lead
  })
}

function penSpeed(s, a, id, lagging) {
  let v = SPEED_BASE + SPEED_PER_LEVEL * a.opt.speed
  if (s.finale) v *= FINALE_SPEED
  if (lagging) v *= CATCHUP_SPEED
  if (s.pens[id].boost > 0) v *= TURBO_SPEED
  return v
}

// Titres de fin (E15, T9) : chaque titre va au meilleur joueur qui n'en a pas encore, puis PETIT PINCEAU pour
// les autres ; tout le monde repart avec un titre mérité, le dernier compris. Recalculé souvent : le dernier compte.
function assignAwards(s, a) {
  const given = a.players.map(function () {
    return null
  })
  const st = function (id) {
    return s.pens[id].stats
  }
  const rules = [
    [TITLES.king, function (id) { return a.score(id) }],
    [TITLES.loop, function (id) { return st(id).bestLoop }],
    [TITLES.cutter, function (id) { return st(id).cuts }],
    [TITLES.hunter, function (id) { return st(id).kingCuts }],
    [TITLES.clean, function (id) { return st(id).deaths === 0 ? 1 + a.score(id) : 0 }],
    [TITLES.comeback, function (id) { return st(id).share60 < 0 ? 0 : a.score(id) - st(id).share60 }],
    [TITLES.voyager, function (id) { return st(id).maxTrail }],
    [TITLES.kamikaze, function (id) { return st(id).deaths }],
  ]
  rules.forEach(function (rule) {
    let best = -1
    let bestV = 0
    a.players.forEach(function (p) {
      if (given[p.id] !== null) return
      const v = rule[1](p.id)
      if (v > bestV) {
        best = p.id
        bestV = v
      }
    })
    if (best >= 0) given[best] = rule[0]
  })
  a.players.forEach(function (p) {
    a.award(p.id, given[p.id] === null ? TITLES.rest : given[p.id])
  })
}

function markShares(s, a) {
  if (a.t < SHARE_MARK_T) return
  s.pens.forEach(function (pen, id) {
    if (pen.stats.share60 < 0) pen.stats.share60 = a.score(id)
  })
}

// Un joueur parti laisse un pinceau figé et translucide, sans traînée à couper ; il repart protégé (B7, E8).
function stepPen(s, a, p, movers, lagging) {
  const pen = s.pens[p.id]
  pen.invuln = Math.max(0, pen.invuln - a.dt)
  pen.boost = Math.max(0, pen.boost - a.dt)
  if (pen.dead > 0) {
    pen.dead = Math.max(0, pen.dead - a.dt)
    if (pen.dead === 0) placePen(s, a, p.id)
    return
  }
  if (!a.connected(p)) {
    if (pen.trailN > 0) claimSquare(s, p.id, pen.c, pen.r, 0)
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (s.trail[r][c] === p.id + 1) s.trail[r][c] = 0
    pen.trailN = 0
    pen.over = []
    pen.invuln = INVULN_SECONDS
    return
  }
  readInput(a, p, pen)
  applyTurn(pen)
  stepCamp(s, a, p.id)
  pen.prog = Math.min(CELL * 2, pen.prog + penSpeed(s, a, p.id, lagging) * a.dt)
  if (pen.prog >= CELL) movers.push(p.id)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  updatePot(s, a)
  stepFades(s)
  const lag = laggers(a)
  const movers = []
  a.players.forEach(function (p) {
    stepPen(s, a, p, movers, lag.indexOf(p.id) >= 0)
  })
  if (movers.length > 0) resolveSteps(s, a, movers)
  recountScores(s, a)
  markShares(s, a)
  if (a.frame % AWARD_EVERY_FRAMES === 0 || a.timeLeft <= 1) assignAwards(s, a)
  flushAnnounce(s, a)
}

function colorTaken(a, hex) {
  return a.players.some(function (p) {
    return p.color === hex
  })
}

// Dessin par segments horizontaux de même valeur, ligne par ligne : 300 rectangles environ en partie (F2).
// keyOf(c, r) rend la valeur à grouper (0 = rien à dessiner) ; paint(value, x, y, w) dessine un segment.
function drawRuns(keyOf, paint) {
  for (let r = 0; r < ROWS; r++) {
    let start = 0
    let key = keyOf(0, r)
    for (let c = 1; c <= COLS; c++) {
      const k = c < COLS ? keyOf(c, r) : 0
      if (k === key) continue
      if (key !== 0) paint(key, cellX(start), cellY(r), (c - start) * CELL)
      start = c
      key = k
    }
  }
}

function drawField(s, g, a) {
  g.rect(FIELD_X, FIELD_Y, COLS * CELL, ROWS * CELL, 'panel')
  const label = String(a.opt.lieu).slice(0, LIEU_MAX_CHARS)
  g.alpha(LIEU_ALPHA)
  if (label.length > 0) g.text(label, a.W / 2, FIELD_Y + (ROWS * CELL) / 2 - 7, 'gray', { size: 2, align: 'center' })
  g.alpha(1)
}

// Une case qui va changer de main clignote à 4 Hz, sur elle seule (F14).
function drawZones(s, g, a) {
  const blinkOff = Math.floor(a.t * 8) % 2 === 0
  g.alpha(ZONE_ALPHA)
  drawRuns(
    function (c, r) {
      const v = s.own[r][c]
      if (v <= 0) return 0
      return s.fade[r][c] !== 0 && blinkOff ? 0 : v
    },
    function (v, x, y, w) {
      g.rect(x, y, w, CELL, a.players[v - 1].color)
    }
  )
  g.alpha(1)
  drawRuns(
    function (c, r) {
      return s.own[r][c] === ROCK ? 1 : 0
    },
    function (v, x, y, w) {
      g.rect(x, y, w, CELL, 'gray')
      g.rect(x + 1, y + 1, w - 2, 1, 'black')
    }
  )
}

function drawStars(s, g, a) {
  if (s.star.length === 0) return
  const color = colorTaken(a, YELLOW_PLAYER_HEX) ? 'white' : 'yellow'
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) if (s.star[r][c] === 1) g.sprite(STAR, cellX(c) + 1, cellY(r) + 1, { color: color })
  }
}

// Traînée : un trait plein à la couleur du peintre, plus clair que sa zone, toujours visible (E11). Une seconde
// passe relie les cases empilées : sans elle, une traînée verticale se lisait en pointillés sur le grand écran.
function drawTrails(s, g, a) {
  drawRuns(
    function (c, r) {
      return s.trail[r][c]
    },
    function (v, x, y, w) {
      g.rect(x + 1, y + 1, w - 2, CELL - 2, a.players[v - 1].color)
    }
  )
  for (let c = 0; c < COLS; c++) {
    let start = 0
    for (let r = 1; r <= ROWS; r++) {
      const v = s.trail[start][c]
      if (r < ROWS && s.trail[r][c] === v) continue
      if (v > 0 && r - start > 1) g.rect(cellX(c) + 1, cellY(start) + 1, CELL - 2, (r - start) * CELL - 2, a.players[v - 1].color)
      start = r
    }
  }
}

function drawPot(s, g, a) {
  if (s.pot === null) return
  const x = cellX(s.pot.c) + CELL / 2
  const y = cellY(s.pot.r) + CELL / 2
  if (s.pot.warn > 0) {
    g.ring(Math.round(x), Math.round(y), Math.round(3 + (s.pot.warn / POT_WARN) * 8), 'yellow')
    return
  }
  if (s.pot.life < 2 && Math.floor(a.t * 4) % 2 === 0) g.alpha(0.4)
  g.sprite(POT, Math.round(x - 3), Math.round(y - 3))
  g.alpha(1)
}

// Le pinceau glisse d'une case à l'autre : mouvement continu entre deux pas de grille (F11).
function penPos(s, a, id) {
  const pen = s.pens[id]
  const frac = a.connected(id) ? a.clamp(pen.prog / CELL, 0, 1) : 0
  const x = cellX(pen.c) + CELL / 2 + pen.dx * CELL * frac
  const y = cellY(pen.r) + CELL / 2 + pen.dy * CELL * frac
  return {
    x: a.clamp(x, FIELD_X + 4, FIELD_X + COLS * CELL - 4),
    y: a.clamp(y, FIELD_Y + 4, FIELD_Y + ROWS * CELL - 4),
  }
}

// Clignotement de la protection (E8) ; un joueur parti laisse un pinceau translucide (B7).
function penAlpha(s, a, id) {
  const pen = s.pens[id]
  if (!a.connected(id)) return GHOST_ALPHA
  if (pen.invuln > 0 && Math.floor(pen.invuln / BLINK_SECONDS) % 2 === 0) return GHOST_ALPHA
  return 1
}

function drawPens(s, g, a) {
  a.players.forEach(function (p) {
    const pen = s.pens[p.id]
    if (pen.dead > 0) {
      const sx = Math.round(cellX(pen.spawnC) + CELL / 2)
      const sy = Math.round(cellY(pen.spawnR) + CELL / 2)
      g.ring(sx, sy, 3 + (Math.floor(a.t * 8) % 4), p.color)
      g.rect(sx - 1, sy - 1, 3, 3, p.color)
      return
    }
    const at = penPos(s, a, p.id)
    const x = Math.round(at.x - 4)
    const y = Math.round(at.y - 4)
    const fresh = a.frame - pen.lookAt < LOOK_FRAMES
    g.alpha(penAlpha(s, a, p.id))
    g.sprite(PEN, x, y, { color: p.color })
    g.rect(x + 3 + (fresh ? pen.lookX : pen.dx), y + 3 + (fresh ? pen.lookY : pen.dy), 2, 2, 'black')
    g.alpha(1)
    if (pen.boost > 0) g.ring(Math.round(at.x), Math.round(at.y), 6, 'yellow')
  })
}

// Le pseudo suit chaque pinceau toute la manche, et sa place de retour pendant l'attente (B6). g.tag en montre
// 8 lettres et le recadre lui-même au bord (L4) : on lui passe le centre du pinceau, pour que le nom reste dessus.
function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const pen = s.pens[p.id]
    const at =
      pen.dead > 0
        ? { x: cellX(pen.spawnC) + CELL / 2, y: cellY(pen.spawnR) + CELL / 2 }
        : penPos(s, a, p.id)
    const above = at.y - TAG_GAP
    const y = above < a.top + 5 ? at.y + TAG_GAP : above
    g.tag(p, Math.round(at.x), Math.round(y))
  })
}

// Le bord ne tue pas : il reste gris ; dans les 10 dernières secondes, il pulse à 2 Hz (D7, F14).
function drawBorder(s, g, a) {
  const pulse = a.timeLeft <= LAST_SECONDS && Math.floor(a.t * 4) % 2 === 0
  const color = pulse ? 'white' : 'gray'
  if (pulse) g.glow(true)
  g.frame(FIELD_X - 1, FIELD_Y - 1, COLS * CELL + 2, ROWS * CELL + 2, color)
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawField(s, g, a)
  drawZones(s, g, a)
  drawStars(s, g, a)
  drawTrails(s, g, a)
  drawPot(s, g, a)
  drawPens(s, g, a)
  drawBorder(s, g, a)
  drawTags(s, g, a)
}

// Robot : sortir, tracer un rectangle de 4 à 10 cases de côté, rentrer ; rentrer tout de suite si un adversaire
// est plus près de lui que lui de chez lui (la course de distance du genre) ; couper une traînée proche quand son
// peintre est loin de chez lui. Il ne lit que l'écran commun (N9) et ne modifie pas s.
const BOT_LEG_MIN = 4
const BOT_LEG_MAX = 10
const BOT_ATTACK = 6
const BOT_ATTACK_TRAIL = 3
const BOT_AGGRO = 0.5
const BOT_DANGER_MARGIN = 2
const BOT_WANT = 100
const BOT_DIST = 10
const BOT_TRAIL_NEAR = 50
const BOT_DEADLY = 10000
const BOT_WALL = 1000
const HASH_MUL = 12.9898
const HASH_SCALE = 43758.5453

function hash01(n) {
  const v = Math.sin(n * HASH_MUL) * HASH_SCALE
  return v - Math.floor(v)
}

function manhattan(c1, r1, c2, r2) {
  return Math.abs(c1 - c2) + Math.abs(r1 - r2)
}

function botDanger(s, a, id, home) {
  const pen = s.pens[id]
  return s.pens.some(function (o, j) {
    return j !== id && o.dead <= 0 && a.connected(j) && manhattan(o.c, o.r, pen.c, pen.r) <= home + BOT_DANGER_MARGIN
  })
}

// Traînée adverse la plus proche, à BOT_ATTACK cases au plus, dont le peintre est plus loin de chez lui que nous d'elle.
function botPrey(s, id) {
  const pen = s.pens[id]
  let best = null
  let bestD = BOT_ATTACK + 1
  for (let r = Math.max(0, pen.r - BOT_ATTACK); r <= Math.min(ROWS - 1, pen.r + BOT_ATTACK); r++) {
    for (let c = Math.max(0, pen.c - BOT_ATTACK); c <= Math.min(COLS - 1, pen.c + BOT_ATTACK); c++) {
      const owner = s.trail[r][c] - 1
      if (owner < 0 || owner === id || s.pens[owner].invuln > 0) continue
      const d = manhattan(c, r, pen.c, pen.r)
      const o = s.pens[owner]
      if (d < bestD && manhattan(o.c, o.r, o.exitC, o.exitR) > d) {
        best = { c: c, r: r }
        bestD = d
      }
    }
  }
  return best
}

function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const pen = s.pens[id]
  if (!pen || pen.dead > 0) return { x: 0, y: 0 }
  if (pen.turned || pen.prog >= CELL * TURN_SNAP) return { x: pen.inX, y: pen.inY }
  const dirs = [{ x: pen.dx, y: pen.dy }, { x: pen.dy, y: -pen.dx }, { x: -pen.dy, y: pen.dx }]
  const side = hash01(id * 31 + pen.exits * 7) < 0.5 ? 1 : 2
  const leg = BOT_LEG_MIN + Math.floor(hash01(id * 17 + pen.exits * 13) * (BOT_LEG_MAX - BOT_LEG_MIN + 1))
  const home = manhattan(pen.c, pen.r, pen.exitC, pen.exitR)
  const out = pen.trailN > 0
  const goHome = out && (pen.turnsOut >= 2 || pen.trailN >= leg * 3 || (home > BOT_DANGER_MARGIN && botDanger(s, a, id, home)))
  // On ne chasse que depuis chez soi ou presque, et pas à chaque sortie : sinon deux robots se coupent sans
  // fin et ne peignent plus rien (mesuré : aucune boucle fermée de toute une manche à 2 robots).
  const hunter = hash01(id * 53 + pen.exits * 11) < BOT_AGGRO
  const prey = goHome || !hunter || pen.trailN > BOT_ATTACK_TRAIL ? null : botPrey(s, id)
  // En rentrant ou en chassant, seule la distance décide : tout droit n'a plus de bonus.
  let wanted = goHome || prey !== null ? -1 : 0
  if (out && !goHome && prey === null && pen.trailN >= leg * (pen.turnsOut + 1)) wanted = side
  let best = dirs[0]
  let bestScore = -Infinity
  dirs.forEach(function (d, k) {
    const c = pen.c + d.x
    const r = pen.r + d.y
    let score = k === wanted ? BOT_WANT : 0
    if (blockedCell(s, c, r)) score -= BOT_WALL
    if (ownTrail(s, id, c, r)) score -= BOT_DEADLY
    if (ownTrail(s, id, c + d.x, r + d.y)) score -= BOT_TRAIL_NEAR
    if (goHome) score -= manhattan(c, r, pen.exitC, pen.exitR) * BOT_DIST + (s.own[r] && s.own[r][c] === id + 1 ? -BOT_WANT : 0)
    if (prey !== null) score -= manhattan(c, r, prey.c, prey.r) * BOT_DIST
    score += hash01(a.frame * 0.01 + id * 3 + k)
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  })
  // Une direction déjà tenue ne se rejoue pas : on relâche un pas pour que le virage soit lu (readInput).
  if (best.x === pen.inX && best.y === pen.inY && (best.x !== pen.dx || best.y !== pen.dy)) return { x: 0, y: 0 }
  return { x: best.x, y: best.y }
}

Arcadian.game({
  title: 'Territoire Néon',
  tagline: 'Trace des boucles et peins le plus grand territoire',
  players: { min: 2, max: 8 },
  controls: 'dpad',
  duration: 120,
  genre: ['arene', 'strategie'],
  tags: ['territoire', 'peinture', 'boucles', 'grille', 'retro'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'arcade',
  // Fiche montrée entre deux jeux (SPEC §18) ; la légende de la croix redit le a.tell du début de manche (C5).
  howto: {
    aim: 'Possède la plus grande part du terrain à la fin',
    pad: { dpad: 'Diriger ton pinceau' },
    tips: ['Sors, rentre sans toucher ta traînée : ta boucle se peint', 'Coupe la traînée d’un autre : il perd la moitié de sa zone'],
  },
  options: {
    lieu: { label: 'Nom du lieu', type: 'text', max: 12, default: 'LA VILLE' },
    speed: { label: 'Vitesse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    terrain: { label: 'Terrain', type: 'choice', choices: ['hasard', 'classique', 'rochers', 'etoiles'], default: 'hasard' },
    pots: { label: 'Pots de peinture', type: 'toggle', default: true, labels: { true: 'Avec pots', false: 'Sans pots' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
