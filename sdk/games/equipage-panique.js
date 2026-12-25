// Rôle : jeu officiel « Équipage Paniqué », survie en coopération à écran privé : chaque téléphone montre quatre
//   commandes au nom absurde et un ordre dont la commande est chez un autre joueur ; il faut le crier.
// Contrat : sdk/SPEC.md, règles A à T ; §13 écran privé, §14 (format 'survival', goal 'coop', a.best), §16 (style,
//   music), v1.6 : a.sfx(name, step), a.announce (G8), a.award (E15), sprite de plus de 16 × 16 (F3).
// Invariants : tout ce qui change vit dans `s` ; hasard par a.rand() seulement ; draw et phone ne font que lire ;
//   draw ne montre ni les commandes ni les ordres, sauf l'interphone passé 60 % du délai (relais public voulu) ;
//   bot ne lit que son panneau, l'interphone et le branle-bas (N9) ; personne n'est éliminé seul (B11, P5).
// Testé par : npm run validate -- sdk/games/equipage-panique.js ; node scripts/make-shots.js equipage-panique.

// Les quatre boutons du téléphone, dans l'ordre de la manette (A et B en haut, C et D en bas).
const KEYS = ['a', 'b', 'c', 'd']
const KEY_COLORS = ['pink', 'cyan', 'green', 'yellow']
const KEY_LETTERS = ['A', 'B', 'C', 'D']

// Noms de commandes : un préfixe et un suffixe, 11 lettres au plus pour tenir à deux par ligne sur le téléphone.
// 16 × 14 = 224 noms : le paquet n'est rebattu qu'une fois épuisé, aucun nom ne revient avant.
const NAME_HEADS = ['TURBO', 'GLOU', 'CRYO', 'PATA', 'ZIGO', 'MEGA', 'BIDO', 'FRITO',
  'CHOCO', 'PLOUF', 'GRATO', 'NANO', 'POUET', 'BIZOU', 'TOUPI', 'ZOUBI']
const NAME_TAILS = ['TRON', 'FLUX', 'BIDULE', 'ROTOR', 'MATIC', 'PHONE', 'LOPE',
  'TRUC', 'MOTEUR', 'POMPE', 'GADGET', 'VALVE', 'BOBINE', 'SCOPE']

// Délai d'un ordre selon l'option Rythme (1 à 3), moins 0,8 s par secteur, jamais sous 5 s (C11, N8).
const ORDER_BASE = [11.5, 10, 8.5]
const ORDER_SECTOR_STEP = 0.8
const ORDER_MIN = 5
// L'interphone de bord dit le nom de la commande sur le grand écran passé 60 % du délai (salle bruyante, robots).
const REVEAL_SHARE = 0.6
const ORDER_GAP = 0.6
const FIRST_ORDER_AT = 0.8
const FIRST_ORDER_STAGGER = 0.15
const SECTOR_PAUSE = 1.5
const SAVE_WINDOW = 1

// Coque, en pour cent. Un ordre qui expire coûte 36 / (joueurs + 1), borné de 4 à 12 : sans personne qui joue,
// la coque tombe en moins de 60 s à 2 joueurs et en 30 s environ à 8 (P2).
const HULL_MAX = 100
const EXPIRE_SHARE = 36
const EXPIRE_MIN = 4
const EXPIRE_MAX = 12
// NOTE 2026-11 : à 3 % par mauvais bouton sans garde, huit robots qui martèlent perçaient la coque en 5 s.
// Un mauvais bouton coûte 2 %, et rien pendant les 3 premières secondes, le temps d'essayer ses boutons.
// NOTE 2026-11 (relecture L2) : sans verrou, qui martelait les quatre boutons exécutait aussitôt tout ordre visant
// son panneau : un marteleur et un robot battaient en 64 s le score de deux robots qui jouaient bien 240 s, et le
// record récompensait le martèlement. Désormais un mauvais bouton, ou plusieurs boutons au même instant,
// court-circuite le panneau 1 s : rien n'y compte, l'écran privé le dit, et la coque perd au plus 2 % par seconde.
const WRONG_DAMAGE = 2
const WRONG_LOCK = 1
const WRONG_GRACE = 3
const EVENT_FAIL_DAMAGE = 8
const FIRE_AT = 30
const FIRE_REARM = 45
const KIT_REPAIR = 25
const KIT_REARM = 50
const COMBO_FIX_EVERY = 5
const COMBO_FIX = 6

// Points : l'exécutant +2, celui qui a crié +1 ; doublés après POINTS_X2_AT secondes (E6, T5).
const EXEC_POINTS = 2
const ASK_POINTS = 1
const HANDS_POINTS = 1
const POINTS_X2_AT = 180
const LAST_SECONDS = 10
const ALERT_HZ = 2

// Secteur : 10 + 3 ordres réussis par joueur ; chaque secteur renouvelle tous les noms.
const SECTOR_BASE = 10
const SECTOR_PER_PLAYER = 3
const INTENSITY_SECTORS = 6

// Pannes (option), débloquées par secteur : branle-bas dès le 2, méli-mélo au 3, ordres doubles au 4, coupure au 5.
const EVENT_KINDS = ['hands', 'swap', 'double', 'blackout']
const EVENT_UNLOCK = [2, 3, 4, 5]
const EVENT_GAP_MIN = 14
const EVENT_GAP_MAX = 22
const HANDS_WARN = 1
const HANDS_SECONDS = 4
const KIT_DELAY = 2
const BLACKOUT_SECONDS = 4

// Annonces (G8) : 3 s d'écart au moins, avec une marge ; file bornée.
const ANNOUNCE_GAP = 3.1
const QUEUE_MAX = 6

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const COMBO_STEP_MAX = 12

// Effets bornés (I3) et ce qui se rafraîchit chaque seconde.
const SPARKS_MAX = 40
const SPARK_SECONDS = 0.5
const ARCS_MAX = 16
const ARC_SECONDS = 0.5
const AWARD_EVERY = 60
const TELL_SECOND_AT = 2.5
const BURST_COUNT = 14
const BOOM_COUNT = 40
const SHAKE_EXPIRE = 3
const SHAKE_FAIL = 4
const SHAKE_BOOM = 8
const SHAKE_SECONDS = 0.3
const RUMBLE_WRONG = 80

// Scène du haut (y de 14 à 104) : ciel, vaisseau, jauge de coque, route du record.
const STAR_COUNT = 24
const STAR_MUL_X = 73
const STAR_MUL_Y = 37
const STAR_TOP = 16
const STAR_SPAN = 80
const SCROLL_BASE = 40
const SCROLL_PER_SECTOR = 12
const SCROLL_WRAP = 32000
const DEBRIS_COUNT = 6
const DEBRIS_GAP = 56
const DEBRIS_SPEED = 1.6
const SHIP_X = 44
const SHIP_Y = 40
const SHIP_SCALE = 3
const SHIP_W = 60
const SHIP_H = 36
const SHIP_BOB = 2
const SHIP_BOB_HZ = 1.5
const HOLE_STEP = 20
const HOLE_SIZE = 5
const HOLE_SPOTS = [[10, 14], [24, 22], [38, 14], [48, 24], [16, 26]]
const SMOKE_AT = 60
const SECTOR_X = 6
const LABEL_Y = 18
const HULL_LABEL_X = 226
const HULL_X = 262
const HULL_W = 52
const HULL_H = 6
const TRACK_Y = 98
const TRACK_X0 = 10
const TRACK_X1 = 310
const TRACK_MIN = 50
const TRACK_ROOM = 1.25
// Route du record (T6) : un repère par secteur franchi et la petite Casserole qui avance vers le drapeau ;
// la série en cours s'affiche sous la coque dès 2 ordres d'affilée (on voit venir la plaque réparée à 5).
const MARKS_MAX = 16
const MINI_SHIP_DX = 10
const MINI_SHIP_DY = 9
const COMBO_SHOW = 2
const COMBO_DY = 10
const PORT_X = 292
const PORT_Y = 58
const PORT_R_MAX = 22
const EVENT_X = 214
const EVENT_Y = 44
const EVENT_BAR_W = 90
const BORDER = 2

// Postes de l'équipage : une rangée jusqu'à 4 joueurs, deux au-delà (B10).
const ROW_ONE_Y = 136
const ROW_TWO_Y = [118, 154]
const PER_ROW_MAX = 4
const AVATAR_SIZE = 10
const BAR_W = 44
const BAR_H = 3
const BAR_DY = 8
const TAG_DY = 15
// Bulle de l'interphone : son cadre (11 px) finit juste au-dessus de l'avatar et, à deux rangées, juste sous
// le pseudo de la rangée du haut.
const INTERPHONE_DY = -14
const RING_GAP = 3
const DISCONNECTED_ALPHA = 0.3

// Écran privé (160 × 90) : l'ordre en gros, sa barre en 4 crans, puis les commandes en 2 × 2 (N5).
const PHONE_BOX = { x: 4, y: 3, w: 152, h: 32 }
const PHONE_ORDER_Y = 10
const PHONE_NOTCHES = 4
const PHONE_NOTCH_W = 30
const PHONE_NOTCH_GAP = 6
const PHONE_NOTCH_Y = 28
const PHONE_CELL_X = [2, 81]
const PHONE_CELL_Y = [48, 70]
const PHONE_SQUARE = 9
const PHONE_NAME_DX = 11

// Robot : il appuie de 1,2 à 2,5 s après que l'interphone a dit son nom, et se trompe une fois sur 20.
const BOT_DELAY_MIN = 1.2
const BOT_DELAY_SPAN = 1.3
const BOT_PRESS_SECONDS = 0.15
// Après une erreur, le robot réessaie une fois le panneau débloqué (WRONG_LOCK).
const BOT_RETRY = 1.1
const BOT_WRONG_SHARE = 0.05
const BOT_HANDS_MIN = 0.4
const BOT_HANDS_SPAN = 1.2
const HASH_MUL_T = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// « La Casserole » : cargo rond rapiécé à cheminée, qui livre des tartes au port d'Arcadia (K1 : vaisseau maison).
const SHIP = [
  '.......kkkk.........',
  '.......kssk.........',
  '..kkkkkkkkkkkkkkkk..',
  '.kwwwwwwwwwwwwwwwwk.',
  'kssssssssssssssssssk',
  'ksbbssbbssbbssbbsssk',
  'ksbbssbbssbbssbbsssk',
  'kssssssssssssssssssk',
  'kswswswswswswswswssk',
  '.kssssssssssssssssk.',
  '..kkkkkkkkkkkkkkkk..',
  '....kk........kk....',
]

// Décors de secteur (F6 : blanc, gris et bleu seulement, aucune couleur de joueur, B5) ; le nom est annoncé (T10).
const DECORS = [
  { name: 'MER DE PUREE', shape: 'blob', color: 'white' },
  { name: 'TARTINES !', shape: 'toast', color: 'gray' },
  { name: 'CHAUSSETTES !', shape: 'sock', color: 'white' },
  { name: 'BOUILLOIRES !', shape: 'kettle', color: 'gray' },
  { name: 'MEDUSES !', shape: 'jelly', color: 'blue' },
  { name: 'COMETE CREME', shape: 'comet', color: 'white' },
]

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.min(COMBO_STEP_MAX, Math.max(0, Math.floor(step))))
}

// G8 : une annonce toutes les 3 s au plus ; les autres attendent leur tour dans la file.
function queueAnnounce(s, text, color) {
  if (s.queue.length >= QUEUE_MAX) s.queue.shift()
  s.queue.push({ text: text, color: color })
}

function announceFree(s, a) {
  return a.t - s.announceAt >= ANNOUNCE_GAP
}

function updateAnnounces(s, a) {
  if (s.queue.length === 0 || !announceFree(s, a)) return
  const next = s.queue.shift()
  a.announce(next.text, next.color)
  s.announceAt = a.t
}

function orderDelay(s, a) {
  const pace = a.clamp(Math.round(a.opt.pace), 1, ORDER_BASE.length)
  return Math.max(ORDER_MIN, ORDER_BASE[pace - 1] - ORDER_SECTOR_STEP * (s.sector - 1))
}

function expireDamage(a) {
  return a.clamp(EXPIRE_SHARE / (a.players.length + 1), EXPIRE_MIN, EXPIRE_MAX)
}

// Pseudo-hasard pur pour le robot : il ne modifie pas s et ne décale pas le hasard du jeu.
function hash01(x, y) {
  const n = Math.sin(x * HASH_MUL_T + y * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function nameOf(id) {
  return NAME_HEADS[Math.floor(id / NAME_TAILS.length)] + NAME_TAILS[id % NAME_TAILS.length]
}

// Chaque secteur renouvelle les quatre noms de chacun, tirés d'un paquet battu : tous différents à l'écran.
function dealNames(s, a) {
  const need = a.players.length * KEYS.length
  if (s.deckPos + need > s.deck.length) {
    s.deck = a.shuffle(s.deck)
    s.deckPos = 0
  }
  s.names = a.players.map(function () {
    return KEYS.map(function () {
      const id = s.deck[s.deckPos]
      s.deckPos++
      return nameOf(id)
    })
  })
}

function newStats() {
  return { got: 0, done: 0, wrong: 0, saves: 0, timeSum: 0, streak: 0, bestStreak: 0, hands: 0, fixes: 0 }
}

function initState(a) {
  const deck = []
  for (let i = 0; i < NAME_HEADS.length * NAME_TAILS.length; i++) deck.push(i)
  const s = {
    sector: 1, sectorDone: 0, sectorGoal: SECTOR_BASE + SECTOR_PER_PLAYER * a.players.length,
    hull: HULL_MAX, decor: a.randInt(0, DECORS.length - 1), scrollX: 0,
    deck: a.shuffle(deck), deckPos: 0, names: [],
    orders: a.players.map(function () { return null }),
    next: a.players.map(function (p) { return FIRST_ORDER_AT + FIRST_ORDER_STAGGER * p.id }),
    blackout: a.players.map(function () { return 0 }),
    event: null, nextEventAt: EVENT_GAP_MIN, doubleLeft: 0, combo: 0,
    stats: a.players.map(newStats), wrongAt: a.players.map(function () { return -WRONG_LOCK }),
    sparks: [], arcs: [], queue: [], announceAt: -10, marks: [],
    recordDone: false, fireArmed: true, kitArmed: true, kitAt: 0, x2Done: false, lastDone: false,
    told: 0, over: false, sfxFrames: [],
  }
  dealNames(s, a)
  queueAnnounce(s, DECORS[s.decor].name, 'white')
  return s
}

// Un ordre double demande deux commandes de deux joueurs : il dure 40 % de plus.
const DOUBLE_FACTOR = 1.4

// Poste d'un joueur : centre de son avatar, une ou deux rangées selon l'effectif.
function postPos(a, id) {
  const n = a.players.length
  if (n <= PER_ROW_MAX) return { x: Math.round((a.W / n) * (id + 0.5)), y: ROW_ONE_Y }
  const perRow = Math.ceil(n / 2)
  const row = id < perRow ? 0 : 1
  const inRow = row === 0 ? perRow : n - perRow
  const col = row === 0 ? id : id - perRow
  return { x: Math.round((a.W / inRow) * (col + 0.5)), y: ROW_TWO_Y[row] }
}

function active(a, id) {
  return a.connected(id) && !a.isOut(id)
}

function pointFactor(a) {
  return a.t >= POINTS_X2_AT ? 2 : 1
}

function targeted(s, o, k) {
  return s.orders.some(function (ord) {
    return ord !== null && ((!ord.ok1 && ord.o === o && ord.k === k) || (!ord.ok2 && ord.o2 === o && ord.k2 === k))
  })
}

// Commandes qu'un ordre de p peut viser : chez un autre joueur présent, jamais deux fois la même. Seul présent,
// p reçoit ses propres commandes, pour que la partie continue (B7).
function candidates(s, a, p) {
  const list = []
  const others = a.players.filter(function (o) { return o.id !== p.id && active(a, o.id) })
  const owners = others.length > 0 ? others : [p]
  owners.forEach(function (o) {
    KEYS.forEach(function (key, k) {
      if (!targeted(s, o.id, k)) list.push({ o: o.id, k: k })
    })
  })
  return list
}

function issueOrder(s, a, p) {
  const list = candidates(s, a, p)
  if (list.length === 0) {
    s.next[p.id] = a.t + ORDER_GAP
    return
  }
  const first = a.pick(list)
  let second = null
  if (s.doubleLeft > 0) {
    const others = list.filter(function (c) { return c.o !== first.o })
    const rest = others.length > 0 ? others : list.filter(function (c) { return c.k !== first.k })
    if (rest.length > 0) {
      second = a.pick(rest)
      s.doubleLeft--
    }
  }
  const delay = orderDelay(s, a) * (second ? DOUBLE_FACTOR : 1)
  s.orders[p.id] = {
    o: first.o, k: first.k, o2: second ? second.o : -1, k2: second ? second.k : -1, ok1: false, ok2: second === null,
    start: a.t, reveal: a.t + delay * REVEAL_SHARE, end: a.t + delay,
  }
}

// L'ordre en attente sur la commande (q, k) qui finit le plus tôt, et la partie visée (1 ou 2).
function findPending(s, q, k) {
  let best = null
  s.orders.forEach(function (ord, r) {
    if (ord === null) return
    let part = 0
    if (!ord.ok1 && ord.o === q && ord.k === k) part = 1
    else if (!ord.ok2 && ord.o2 === q && ord.k2 === k) part = 2
    if (part > 0 && (best === null || ord.end < s.orders[best.r].end)) best = { r: r, part: part }
  })
  return best
}

function pushSpark(s, a, x, y) {
  s.sparks.push({ x: x, y: y, t: a.t })
  if (s.sparks.length > SPARKS_MAX) s.sparks.shift()
}

function pushArc(s, a, from, to) {
  s.arcs.push({ from: from, to: to, t: a.t })
  if (s.arcs.length > ARCS_MAX) s.arcs.shift()
}

function hullSpark(s, a) {
  pushSpark(s, a, SHIP_X + (a.frame * 7) % SHIP_W, SHIP_Y + (a.frame * 3) % SHIP_H)
}

function damage(s, amount) {
  s.hull = Math.max(0, s.hull - amount)
  s.combo = 0
}

// Combo de 5 : une plaque réparée, au crédit de celui qui a fait le 5e ordre (MÉCANO).
function comboFix(s, a, q) {
  if (s.combo % COMBO_FIX_EVERY !== 0 || s.hull >= HULL_MAX) return
  s.hull = Math.min(HULL_MAX, s.hull + COMBO_FIX)
  s.stats[q].fixes++
  a.popup(SHIP_X + SHIP_W / 2, SHIP_Y - 6, 'REPARE !', 'green')
}

function completePart(s, a, q, hit, pos) {
  const ord = s.orders[hit.r]
  if (hit.part === 1) ord.ok1 = true
  else ord.ok2 = true
  const st = s.stats[q]
  const x2 = pointFactor(a)
  st.done++
  st.timeSum += a.t - ord.start
  if (ord.end - a.t < SAVE_WINDOW) st.saves++
  st.streak++
  st.bestStreak = Math.max(st.bestStreak, st.streak)
  a.addScore(q, EXEC_POINTS * x2)
  a.popup(pos.x, pos.y - AVATAR_SIZE, '+' + EXEC_POINTS * x2, 'green')
  a.burst(pos.x, pos.y, a.players[q].color, BURST_COUNT)
  pushArc(s, a, q, hit.r)
  if (!ord.ok1 || !ord.ok2) {
    playSfx(s, a, 'blip')
    return
  }
  s.orders[hit.r] = null
  s.next[hit.r] = a.t + ORDER_GAP
  s.stats[hit.r].got++
  a.addScore(hit.r, ASK_POINTS * x2)
  s.combo++
  s.sectorDone++
  playSfx(s, a, 'coin', s.combo - 1)
  comboFix(s, a, q)
}

// Panneau court-circuité : WRONG_LOCK secondes après un mauvais bouton, aucun appui ne compte.
function locked(s, a, q) {
  return a.t - s.wrongAt[q] < WRONG_LOCK
}

// Mauvais bouton : une étincelle au poste et sur la coque, le combo retombe, le panneau se bloque (C8 : retour
// immédiat ; le verrou borne aussi le dégât à un par seconde et par joueur).
function wrongPress(s, a, q, pos) {
  if (a.t >= WRONG_GRACE) damage(s, WRONG_DAMAGE)
  s.wrongAt[q] = a.t
  s.combo = 0
  s.stats[q].wrong++
  s.stats[q].streak = 0
  pushSpark(s, a, pos.x, pos.y)
  hullSpark(s, a)
  a.rumble(q, RUMBLE_WRONG)
  playSfx(s, a, 'hit')
}

// Branle-bas : la bonne couleur compte même quand le même appui exécute aussi un ordre. Sinon le joueur qui a
// un ordre en attente sur cette couleur devrait appuyer deux fois, et le robot, qui n'appuie qu'une fois, ratait.
function handsPress(s, a, q, k, pos, loud) {
  const ev = s.event
  if (ev === null || ev.kind !== 'hands' || k !== ev.key) return false
  if (!ev.done[q]) {
    ev.done[q] = true
    s.stats[q].hands++
    a.addScore(q, HANDS_POINTS * pointFactor(a))
  }
  // C8 : un second appui sur la bonne couleur a aussi son retour visible, le son pouvant être retenu (H2).
  if (loud) {
    a.popup(pos.x, pos.y - AVATAR_SIZE, 'OK !', 'green')
    playSfx(s, a, 'blip')
  }
  return true
}

function onPress(s, a, q, k) {
  const pos = postPos(a, q)
  const hit = findPending(s, q, k)
  const hands = handsPress(s, a, q, k, pos, hit === null)
  if (hit !== null) completePart(s, a, q, hit, pos)
  else if (!hands) wrongPress(s, a, q, pos)
}

function expireOrder(s, a, r) {
  s.orders[r] = null
  s.next[r] = a.t + ORDER_GAP
  damage(s, expireDamage(a))
  hullSpark(s, a)
  a.shake(SHAKE_EXPIRE, SHAKE_SECONDS)
  playSfx(s, a, 'hit')
}

// B7 : un absent ne reçoit plus d'ordre, et un ordre qui vise ses commandes s'annule sans dégât.
function dropsOut(a, ord) {
  return !active(a, ord.o) || (ord.o2 >= 0 && !active(a, ord.o2))
}

function updateOrders(s, a) {
  a.players.forEach(function (p) {
    const ord = s.orders[p.id]
    if (!active(a, p.id)) {
      s.orders[p.id] = null
      return
    }
    if (ord !== null && dropsOut(a, ord)) {
      s.orders[p.id] = null
      s.next[p.id] = a.t + ORDER_GAP
    } else if (ord !== null && a.t >= ord.end) expireOrder(s, a, p.id)
    else if (ord === null && a.t >= s.next[p.id]) issueOrder(s, a, p)
  })
}

// Un appui à la fois : plusieurs boutons au même instant valent un mauvais bouton (marteleur, L2) ; pendant le
// verrou, l'appui ne fait qu'une étincelle au poste, sans dégât (C8).
function updatePresses(s, a) {
  a.players.forEach(function (p) {
    if (!active(a, p.id)) return
    const keys = []
    KEYS.forEach(function (key, k) {
      if (a.pressed(p, key)) keys.push(k)
    })
    if (keys.length === 0) return
    const pos = postPos(a, p.id)
    if (locked(s, a, p.id)) pushSpark(s, a, pos.x, pos.y)
    else if (keys.length > 1) wrongPress(s, a, p.id, pos)
    else onPress(s, a, p.id, keys[0])
  })
}

function swapId(id, i, j) {
  if (id === i) return j
  if (id === j) return i
  return id
}

// Branle-bas (P6) : tout l'équipage appuie sur la même couleur dans les 4 s ; annoncé 1 s avant (E11).
function startHands(s, a, repair) {
  const k = a.randInt(0, KEYS.length - 1)
  s.event = {
    kind: 'hands', key: k, repair: repair, warnAt: a.t, start: a.t + HANDS_WARN, end: a.t + HANDS_WARN + HANDS_SECONDS,
    done: a.players.map(function () { return false }),
  }
  a.announce(repair ? 'KIT DE SECOURS' : 'TOUS SUR ' + KEY_LETTERS[k], KEY_COLORS[k])
  s.announceAt = a.t
  playSfx(s, a, 'power')
}

// Méli-mélo : deux joueurs échangent leurs panneaux ; un ordre qui viserait son propre panneau est refait.
function startSwap(s, a) {
  const live = a.players.filter(function (p) { return active(a, p.id) })
  if (live.length < 2) return
  const pair = a.shuffle(live)
  const i = pair[0].id
  const j = pair[1].id
  const kept = s.names[i]
  s.names[i] = s.names[j]
  s.names[j] = kept
  s.orders.forEach(function (ord, r) {
    if (ord === null) return
    ord.o = swapId(ord.o, i, j)
    if (ord.o2 >= 0) ord.o2 = swapId(ord.o2, i, j)
    if (ord.o === r || ord.o2 === r) {
      s.orders[r] = null
      s.next[r] = a.t + ORDER_GAP
    }
  })
  // F7 : une panne est un danger, elle s'annonce en orange ou en rouge.
  a.announce('MELI-MELO !', 'orange')
  s.announceAt = a.t
  a.tell(i, 'RELIS TON ÉCRAN')
  a.tell(j, 'RELIS TON ÉCRAN')
  playSfx(s, a, 'bounce')
}

// Coupure : un téléphone s'éteint 4 s ; son ordre en cours gagne autant de temps (N8).
function startBlackout(s, a) {
  const live = a.players.filter(function (p) { return active(a, p.id) })
  if (live.length === 0) return
  const p = a.pick(live)
  s.blackout[p.id] = a.t + BLACKOUT_SECONDS
  const ord = s.orders[p.id]
  if (ord !== null) {
    ord.end += BLACKOUT_SECONDS
    ord.reveal += BLACKOUT_SECONDS
  }
  a.announce('COUPURE !', 'red')
  s.announceAt = a.t
  a.tell(p, 'COUPURE DE COURANT')
  playSfx(s, a, 'power')
}

function startDouble(s, a) {
  s.doubleLeft = a.alive().length
  a.announce('ORDRES DOUBLES', 'orange')
  s.announceAt = a.t
  playSfx(s, a, 'power')
}

function resolveHands(s, a) {
  const ev = s.event
  s.event = null
  const missing = a.players.filter(function (p) { return active(a, p.id) && !ev.done[p.id] })
  const cx = SHIP_X + SHIP_W / 2
  if (missing.length === 0) {
    if (ev.repair) s.hull = Math.min(HULL_MAX, s.hull + KIT_REPAIR)
    a.popup(cx, SHIP_Y - 6, ev.repair ? 'COQUE +25' : 'BRAVO !', 'green')
    a.burst(cx, SHIP_Y + SHIP_H / 2, 'green', BURST_COUNT)
    playSfx(s, a, 'power')
    return
  }
  damage(s, EVENT_FAIL_DAMAGE)
  hullSpark(s, a)
  a.popup(cx, SHIP_Y - 6, 'RATE !', 'orange')
  a.shake(SHAKE_FAIL, SHAKE_SECONDS)
  playSfx(s, a, 'hit')
}

function unlockedKinds(s) {
  return EVENT_KINDS.filter(function (kind, i) { return s.sector >= EVENT_UNLOCK[i] })
}

// Un seul événement à la fois, et seulement quand l'annonce est libre : « TOUS SUR B » tombe 1 s avant (G8, E11).
function updateEvents(s, a) {
  if (s.event !== null) {
    if (a.t >= s.event.end) resolveHands(s, a)
    return
  }
  if (!announceFree(s, a) || s.queue.length > 0) return
  // Rattrapage (E6) : coque à 30 % ou moins, un kit de secours se gagne tous ensemble.
  if (s.kitArmed && s.hull <= FIRE_AT && a.t >= s.kitAt) {
    s.kitArmed = false
    startHands(s, a, true)
    return
  }
  const kinds = unlockedKinds(s)
  if (!a.opt.panne || kinds.length === 0 || a.t < s.nextEventAt) return
  s.nextEventAt = a.t + a.randInt(EVENT_GAP_MIN, EVENT_GAP_MAX)
  const kind = a.pick(kinds)
  if (kind === 'hands') startHands(s, a, false)
  else if (kind === 'swap') startSwap(s, a)
  else if (kind === 'double') startDouble(s, a)
  else startBlackout(s, a)
}

// Secteur franchi : nouveaux noms pour tous (il faut relire son écran), nouveau décor, rythme qui monte (P7, D6).
function updateSector(s, a) {
  if (s.sectorDone < s.sectorGoal) return
  s.sector++
  s.sectorDone = 0
  // Chaque secteur franchi laisse un repère sur la route du record (T6) ; MARKS_MAX borne le tableau (I3).
  s.marks.push(teamScore(a))
  if (s.marks.length > MARKS_MAX) s.marks.shift()
  s.decor = (s.decor + a.randInt(1, DECORS.length - 1)) % DECORS.length
  dealNames(s, a)
  a.players.forEach(function (p) {
    s.orders[p.id] = null
    s.next[p.id] = a.t + SECTOR_PAUSE + FIRST_ORDER_STAGGER * p.id
    a.tell(p, 'NOUVEAUX NOMS !')
  })
  queueAnnounce(s, 'SECTEUR ' + s.sector, 'cyan')
  a.intensity(Math.min(1, (s.sector - 1) / INTENSITY_SECTORS))
  playSfx(s, a, 'power')
}

function teamScore(a) {
  return a.players.reduce(function (sum, p) { return sum + a.score(p) }, 0)
}

function updateMoments(s, a) {
  if (s.hull <= FIRE_AT && s.fireArmed) {
    s.fireArmed = false
    s.kitAt = a.t + KIT_DELAY
    queueAnnounce(s, 'COQUE EN FEU', 'orange')
  }
  if (s.hull > FIRE_REARM) s.fireArmed = true
  if (s.hull > KIT_REARM) s.kitArmed = true
  if (!s.recordDone && a.best > 0 && teamScore(a) > a.best) {
    s.recordDone = true
    queueAnnounce(s, 'NOUVEAU RECORD', 'yellow')
  }
  if (!s.x2Done && a.t >= POINTS_X2_AT) {
    s.x2Done = true
    queueAnnounce(s, 'POINTS X2', 'green')
  }
  if (!s.lastDone && a.timeLeft <= LAST_SECONDS) {
    s.lastDone = true
    queueAnnounce(s, 'DERNIER SAUT', 'yellow')
  }
}

// C5 : la manche redit le rôle des boutons, puis envoie chacun lire son écran (N7).
function updateTells(s, a) {
  if (s.told === 0) {
    a.players.forEach(function (p) { a.tell(p, 'ABCD = TES COMMANDES') })
    s.told = 1
  } else if (s.told === 1 && a.t >= TELL_SECOND_AT) {
    a.players.forEach(function (p) { a.tell(p, 'REGARDE TON ÉCRAN') })
    s.told = 2
  } else if (s.told === 2 && a.t >= TELL_THIRD_AT) {
    // Relecture : sans ce mot, un débutant prend le nom écrit en gros pour une de ses commandes et le cherche
    // sur son panneau au lieu de le crier (E2).
    a.players.forEach(function (p) { a.tell(p, 'CRIE TON ORDRE !') })
    s.told = 3
  }
}

const TELL_THIRD_AT = 5

// Titres de fin (E15, T9) : un par joueur, sans doublon, mérité par ce qu'il a fait ; sinon MOUSSAILLON.
const AWARD_TITLES = ['MÉGAPHONE', 'ÉCLAIR', 'SAUVEUR', 'MAIN SÛRE', 'ROI DU COMBO', 'PILIER', 'DOIGTS DE BEURRE', 'MÉCANO']
const AWARD_FALLBACK = 'MOUSSAILLON'
const FAST_MIN_DONE = 3
const FAST_SCALE = 1000

function awardValue(st, i) {
  if (i === 0) return st.got
  if (i === 1) return st.done >= FAST_MIN_DONE ? FAST_SCALE / (1 + st.timeSum / st.done) : 0
  if (i === 2) return st.saves
  if (i === 3) return st.wrong === 0 && st.done >= FAST_MIN_DONE ? st.done : 0
  if (i === 4) return st.bestStreak >= 2 ? st.bestStreak : 0
  if (i === 5) return st.hands
  if (i === 6) return st.wrong
  return st.fixes
}

function giveAwards(s, a) {
  const given = a.players.map(function () { return false })
  AWARD_TITLES.forEach(function (title, i) {
    let best = -1
    let bestValue = 0
    a.players.forEach(function (p) {
      const v = awardValue(s.stats[p.id], i)
      if (!given[p.id] && v > bestValue) {
        best = p.id
        bestValue = v
      }
    })
    if (best < 0) return
    given[best] = true
    a.award(best, title)
  })
  a.players.forEach(function (p) {
    if (!given[p.id]) a.award(p, AWARD_FALLBACK)
  })
}

// Coque à zéro : tout l'équipage sort d'un coup, personne n'est éliminé seul (B11, P2).
function explode(s, a) {
  s.over = true
  giveAwards(s, a)
  a.burst(SHIP_X + SHIP_W / 2, SHIP_Y + SHIP_H / 2, 'orange', BOOM_COUNT)
  a.shake(SHAKE_BOOM, SHAKE_SECONDS * 2)
  playSfx(s, a, 'boom')
  a.players.forEach(function (p) {
    a.tell(p, 'COQUE PERCÉE !')
    a.eliminate(p)
  })
}

function updateRound(s, a) {
  if (s.over) return
  updateTells(s, a)
  s.scrollX = (s.scrollX + (SCROLL_BASE + SCROLL_PER_SECTOR * s.sector) * a.dt) % SCROLL_WRAP
  s.sparks = s.sparks.filter(function (sp) { return a.t - sp.t < SPARK_SECONDS })
  s.arcs = s.arcs.filter(function (arc) { return a.t - arc.t < ARC_SECONDS })
  updatePresses(s, a)
  updateOrders(s, a)
  updateEvents(s, a)
  updateSector(s, a)
  updateMoments(s, a)
  updateAnnounces(s, a)
  if (a.frame % AWARD_EVERY === 0) giveAwards(s, a)
  if (s.hull <= 0) explode(s, a)
}

// Débris du secteur : décor seulement, à demi transparent, qui défile avec le ciel.
function drawDebris(s, g, a) {
  const d = DECORS[s.decor]
  const c = d.color
  g.alpha(0.5)
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const span = a.W + 40
    const x = Math.round((((i * DEBRIS_GAP - s.scrollX * DEBRIS_SPEED) % span) + span) % span - 20)
    const y = 24 + (i * 29) % 62
    if (d.shape === 'blob') {
      g.circle(x, y, 4, c)
      g.circle(x + 4, y + 2, 3, c)
    } else if (d.shape === 'toast') {
      g.frame(x - 4, y - 4, 9, 8, c)
      g.rect(x - 2, y - 2, 5, 4, c)
    } else if (d.shape === 'sock') {
      g.rect(x - 2, y - 5, 4, 8, c)
      g.rect(x - 2, y + 1, 7, 3, c)
    } else if (d.shape === 'kettle') {
      g.circle(x, y, 4, c)
      g.line(x + 4, y - 1, x + 7, y - 3, c)
      g.rect(x - 1, y - 6, 3, 2, c)
    } else if (d.shape === 'jelly') {
      g.circle(x, y, 4, c)
      g.line(x - 3, y + 3, x - 3, y + 7, c)
      g.line(x + 3, y + 3, x + 3, y + 7, c)
    } else {
      g.circle(x, y, 3, c)
      g.line(x + 3, y, x + 12, y - 3, c)
    }
  }
  g.alpha(1)
}

function drawSky(s, g, a) {
  g.clear('bg')
  for (let i = 0; i < STAR_COUNT; i++) {
    const depth = 1 + (i % 3)
    const x = Math.round((((i * STAR_MUL_X - (s.scrollX * depth) / 3) % a.W) + a.W) % a.W)
    g.rect(x, STAR_TOP + (i * STAR_MUL_Y) % STAR_SPAN, 1, 1, depth === 3 ? 'white' : 'gray')
  }
  drawDebris(s, g, a)
}

// T4 : perdre devient un spectacle ; la coque perd des plaques, fume sous 60 %, prend feu sous 30 %.
function drawShip(s, g, a) {
  const x = SHIP_X
  const y = SHIP_Y + Math.round(Math.sin(a.t * SHIP_BOB_HZ * Math.PI * 2) * SHIP_BOB)
  const flick = Math.floor(a.t * 12) % 3
  g.poly([[x, y + 14], [x - 10 - flick * 2, y + 20], [x, y + 26]], 'blue')
  g.frame(x - 6, y + 14, 6, 8, 'gray')
  g.sprite(SHIP, x, y, { scale: SHIP_SCALE })
  const holes = Math.min(HOLE_SPOTS.length, Math.floor((HULL_MAX - s.hull) / HOLE_STEP))
  for (let i = 0; i < holes; i++) g.rect(x + HOLE_SPOTS[i][0], y + HOLE_SPOTS[i][1], HOLE_SIZE, HOLE_SIZE, 'black')
  if (s.hull < SMOKE_AT) {
    g.alpha(0.6)
    for (let j = 0; j < 3; j++) g.circle(x + 27 + j, y - 4 - ((a.t * 20 + j * 8) % 24), 2 + j, 'gray')
    g.alpha(1)
  }
  if (s.hull <= FIRE_AT) {
    for (let j = 0; j < 3; j++) g.circle(x + 12 + j * 16, y + 5 - ((a.t * 30 + j * 5) % 6), 3, j === 1 ? 'red' : 'orange')
  }
  g.text(a.opt.ship, x + SHIP_W / 2, y + SHIP_H + 3, 'white', { align: 'center' })
}

// D7 : dans les 10 dernières secondes, le port d'arrivée grossit et le bord de l'écran bat à 2 Hz.
function drawFinale(s, g, a) {
  if (a.timeLeft > LAST_SECONDS) return
  const r = Math.round(4 + PORT_R_MAX * (1 - a.timeLeft / LAST_SECONDS))
  g.circle(PORT_X, PORT_Y, r, 'blue')
  g.ring(PORT_X, PORT_Y, r + 2, 'white')
  g.text('PORT', PORT_X, PORT_Y + r + 4, 'white', { align: 'center' })
  if (Math.floor(a.t * ALERT_HZ * 2) % 2 === 0) {
    for (let i = 0; i < BORDER; i++) g.frame(i, a.top + i, a.W - 2 * i, a.H - a.top - 2 * i, 'orange')
  }
}

const SECTOR_BAR_W = 60

// Interphone de bord : pour le poste q, l'ordre le plus pressé qui vise ses commandes, passé 60 % du délai.
// Lu par draw et par bot : c'est ce que tout le monde voit sur le grand écran (N9).
function interphone(s, a, q) {
  let best = null
  s.orders.forEach(function (ord, r) {
    if (ord === null || a.t < ord.reveal) return
    let k = -1
    if (!ord.ok1 && ord.o === q) k = ord.k
    else if (!ord.ok2 && ord.o2 === q) k = ord.k2
    if (k >= 0 && (best === null || ord.end < best.end)) best = { r: r, k: k, end: ord.end, reveal: ord.reveal }
  })
  return best
}

// T6 : on voit grandir le secteur, la coque en jauge, et la route du record (a.best) avec le drapeau à dépasser.
function drawHud(s, g, a) {
  g.text('SECTEUR ' + s.sector, SECTOR_X, LABEL_Y, 'white')
  g.frame(SECTOR_X, LABEL_Y + 9, SECTOR_BAR_W, 3, 'gray')
  const done = Math.round(SECTOR_BAR_W * Math.min(1, s.sectorDone / s.sectorGoal))
  if (done > 0) g.rect(SECTOR_X, LABEL_Y + 9, done, 3, 'blue')
  g.text('COQUE', HULL_LABEL_X, LABEL_Y, 'white')
  g.frame(HULL_X, LABEL_Y, HULL_W, HULL_H, 'white')
  const fill = Math.round(((HULL_W - 2) * s.hull) / HULL_MAX)
  // F7 : la coque qui faiblit passe à l'orange puis au rouge, jamais au jaune (couleur de ce qui est bon à prendre).
  const tone = s.hull > SMOKE_AT ? 'green' : s.hull > FIRE_AT ? 'orange' : 'red'
  if (fill > 0) g.rect(HULL_X + 1, LABEL_Y + 1, fill, HULL_H - 2, tone)
  if (s.combo >= COMBO_SHOW) g.text('SERIE ' + s.combo, HULL_LABEL_X, LABEL_Y + COMBO_DY, 'yellow')
  const team = teamScore(a)
  const max = Math.max(TRACK_MIN, a.best, team) * TRACK_ROOM
  const span = TRACK_X1 - TRACK_X0
  g.line(TRACK_X0, TRACK_Y, TRACK_X1, TRACK_Y, 'gray')
  s.marks.forEach(function (m) {
    const mx = Math.round(TRACK_X0 + (span * m) / max)
    g.line(mx, TRACK_Y - 2, mx, TRACK_Y + 2, 'blue')
  })
  if (a.best > 0) {
    const fx = Math.round(TRACK_X0 + (span * a.best) / max)
    g.line(fx, TRACK_Y - 7, fx, TRACK_Y, 'white')
    g.rect(fx + 1, TRACK_Y - 7, 5, 3, 'yellow')
  }
  const sx = Math.round(TRACK_X0 + (span * team) / max)
  g.sprite(SHIP, sx - MINI_SHIP_DX, TRACK_Y - MINI_SHIP_DY, { scale: 1 })
}

function drawEvent(s, g, a) {
  const ev = s.event
  if (ev === null) return
  const color = KEY_COLORS[ev.key]
  g.text('TOUS SUR ' + KEY_LETTERS[ev.key], EVENT_X, EVENT_Y, color, { size: 2, align: 'center' })
  if (ev.repair) g.text('KIT DE SECOURS', EVENT_X, EVENT_Y + 18, 'green', { align: 'center' })
  const left = a.clamp((ev.end - a.t) / (ev.end - ev.warnAt), 0, 1)
  g.frame(EVENT_X - EVENT_BAR_W / 2, EVENT_Y + 28, EVENT_BAR_W, 4, 'white')
  const w = Math.round((EVENT_BAR_W - 2) * left)
  if (w > 0) g.rect(EVENT_X - EVENT_BAR_W / 2 + 1, EVENT_Y + 29, w, 2, color)
}

// Bulle de l'interphone : le nom seul, en blanc sur un fond de panneau qui la détache des pseudos voisins.
// NOTE 2026-11 (relecture) : le nom était écrit à la couleur du bouton ; on pouvait alors jouer sans jamais crier
// ni lire son téléphone, en attendant la bulle et en appuyant sur sa couleur. Le propriétaire retrouve désormais
// le nom sur son écran privé (N7) : crier reste le plus rapide, l'interphone reste un filet pour salle bruyante.
const CALL_PAD = 2
const CALL_H = 9
const CHAR_W = 6

// Le cadre prend la couleur du poste (B6) : à deux rangées, la bulle de la rangée du bas touche presque le pseudo
// de la rangée du haut, et sa couleur dit à qui elle s'adresse.
function drawCall(g, name, pos, color) {
  const w = name.length * CHAR_W - 1 + 2 * CALL_PAD
  const x = Math.round(pos.x - w / 2)
  g.rect(x, pos.y + INTERPHONE_DY - 1, w, CALL_H, 'panel')
  g.frame(x - 1, pos.y + INTERPHONE_DY - 2, w + 2, CALL_H + 2, color)
  g.text(name, pos.x, pos.y + INTERPHONE_DY, 'white', { align: 'center' })
}

// B6 : chaque poste garde avatar et pseudo ; sa barre dit le temps de son ordre (E11), l'interphone le nom demandé.
function drawPosts(s, g, a) {
  a.players.forEach(function (p) {
    const pos = postPos(a, p.id)
    const ord = s.orders[p.id]
    g.alpha(active(a, p.id) ? 1 : DISCONNECTED_ALPHA)
    g.avatar(p, pos.x, pos.y, AVATAR_SIZE)
    g.alpha(1)
    if (ord !== null) {
      const w = Math.round(BAR_W * a.clamp((ord.end - a.t) / (ord.end - ord.start), 0, 1))
      g.rect(pos.x - BAR_W / 2, pos.y + BAR_DY, BAR_W, BAR_H, 'panel')
      if (w > 0) g.rect(pos.x - BAR_W / 2, pos.y + BAR_DY, w, BAR_H, p.color)
    }
    if (s.event !== null && s.event.done[p.id]) g.ring(pos.x, pos.y, AVATAR_SIZE / 2 + RING_GAP, 'white')
    g.tag(p, pos.x, pos.y + TAG_DY)
    const call = interphone(s, a, p.id)
    if (call !== null) drawCall(g, s.names[p.id][call.k], pos, p.color)
  })
}

function drawEffects(s, g, a) {
  s.arcs.forEach(function (arc) {
    const k = 1 - (a.t - arc.t) / ARC_SECONDS
    if (k <= 0) return
    const p0 = postPos(a, arc.from)
    const p1 = postPos(a, arc.to)
    g.alpha(k)
    g.line(p0.x, p0.y, p1.x, p1.y, a.players[arc.from].color)
    g.alpha(1)
  })
  s.sparks.forEach(function (sp) {
    const r = Math.round(2 + (6 * (a.t - sp.t)) / SPARK_SECONDS)
    g.line(sp.x - r, sp.y, sp.x + r, sp.y, 'orange')
    g.line(sp.x, sp.y - r, sp.x, sp.y + r, 'red')
  })
}

function drawRound(s, g, a) {
  drawSky(s, g, a)
  drawShip(s, g, a)
  drawHud(s, g, a)
  drawEvent(s, g, a)
  drawPosts(s, g, a)
  drawEffects(s, g, a)
  drawFinale(s, g, a)
}

// Écran privé : l'ordre à crier en gros, sa barre en 4 crans, puis ses quatre commandes comme sur la manette.
// N10 : une fois la coque percée, un écran neutre ; pendant une coupure, un écran noir qui le dit.
function drawPhone(s, g, p, a) {
  const dark = !s.over && !a.isOut(p) && a.t < s.blackout[p.id]
  g.clear(dark ? 'black' : 'panel')
  if (s.over || a.isOut(p)) {
    g.text('COQUE PERCEE', a.PW / 2, 30, 'white', { size: 2, align: 'center' })
    g.text('BEAU VOYAGE !', a.PW / 2, 56, 'gray', { align: 'center' })
    return
  }
  if (dark) {
    g.text('COUPURE !', a.PW / 2, 30, 'red', { size: 2, align: 'center' })
    g.text('RETIENS TES NOMS', a.PW / 2, 56, 'gray', { align: 'center' })
    return
  }
  const ord = s.orders[p.id]
  // Court-circuit : pendant le verrou (1 s, G4), le message prend la ligne de l'ordre et les noms passent au gris,
  // pour rester à trois lignes de texte (N5).
  const jam = locked(s, a, p.id)
  g.frame(PHONE_BOX.x, PHONE_BOX.y, PHONE_BOX.w, PHONE_BOX.h, jam ? 'red' : 'white')
  if (jam) g.text('COURT-CIRCUIT !', a.PW / 2, PHONE_ORDER_Y + 3, 'red', { align: 'center' })
  if (ord !== null) {
    const parts = []
    if (!ord.ok1) parts.push(s.names[ord.o][ord.k])
    if (!ord.ok2) parts.push(s.names[ord.o2][ord.k2])
    const text = parts.join(' + ')
    const big = text.length * 12 <= PHONE_BOX.w - 4
    if (!jam) g.text(text, a.PW / 2, big ? PHONE_ORDER_Y : PHONE_ORDER_Y + 3, 'white', { size: big ? 2 : 1, align: 'center' })
    const left = Math.ceil(PHONE_NOTCHES * a.clamp((ord.end - a.t) / (ord.end - ord.start), 0, 1))
    const x0 = Math.round((a.PW - (PHONE_NOTCHES * PHONE_NOTCH_W + (PHONE_NOTCHES - 1) * PHONE_NOTCH_GAP)) / 2)
    for (let i = 0; i < PHONE_NOTCHES; i++) {
      g.rect(x0 + i * (PHONE_NOTCH_W + PHONE_NOTCH_GAP), PHONE_NOTCH_Y, PHONE_NOTCH_W, 3, i < left ? 'white' : 'gray')
    }
  }
  KEYS.forEach(function (key, k) {
    const x = PHONE_CELL_X[k % 2]
    const y = PHONE_CELL_Y[Math.floor(k / 2)]
    g.rect(x, y - 1, PHONE_SQUARE, PHONE_SQUARE, KEY_COLORS[k])
    g.text(KEY_LETTERS[k], x + 2, y, 'black')
    g.text(s.names[p.id][k], x + PHONE_NAME_DX, y, jam ? 'gray' : 'white')
  })
}

// Robot (N9) : il ne lit que l'écran commun, l'interphone à son poste et le branle-bas, plus son écran privé :
// il retrouve sur son panneau le nom que dit la bulle (call.k). Il ne crie pas, ses propres ordres passent par
// l'interphone des autres postes.
function botInput(s, p, a) {
  const input = { a: false, b: false, c: false, d: false }
  if (!active(a, p.id)) return input
  const ev = s.event
  if (ev !== null && !ev.done[p.id]) {
    const at = ev.start + BOT_HANDS_MIN + hash01(ev.warnAt, p.id) * BOT_HANDS_SPAN
    // Un bouton à la fois : deux au même instant court-circuiteraient son panneau.
    if (a.t >= at && a.t < at + BOT_PRESS_SECONDS) {
      input[KEYS[ev.key]] = true
      return input
    }
  }
  const call = interphone(s, a, p.id)
  if (call === null) return input
  const seed = call.reveal * 7 + call.r
  const at = call.reveal + BOT_DELAY_MIN + hash01(seed, p.id) * BOT_DELAY_SPAN
  const wrong = hash01(seed + 1, p.id) < BOT_WRONG_SHARE
  if (a.t >= at && a.t < at + BOT_PRESS_SECONDS) input[KEYS[wrong ? (call.k + 1) % KEYS.length : call.k]] = true
  else if (wrong && a.t >= at + BOT_RETRY && a.t < at + BOT_RETRY + BOT_PRESS_SECONDS) input[KEYS[call.k]] = true
  return input
}

Arcadian.game({
  title: 'Équipage Paniqué',
  tagline: 'Crie les ordres de ton écran avant que la coque lâche',
  players: { min: 2, max: 8 },
  controls: 'abcd',
  duration: 240,
  genre: ['cooperation', 'reflexe'],
  tags: ['vaisseau', 'cris', 'ordres', 'panique', 'record'],
  mode: 'realtime',
  format: 'survival',
  goal: 'coop',
  style: 'cosmos',
  music: 'arcade',
  // NOTE 2026-11 : les légendes redisent le a.tell du début de manche (« ABCD = TES COMMANDES ») ; on change
  // l'un avec l'autre (C5, S6). Le nom de chaque commande change à chaque secteur : il est sur l'écran privé.
  // Relecture : légendes à l'infinitif (S6), sur le modèle de tempo-neon.js (« Frapper rose »).
  howto: {
    // On ne sait pas qui détient la commande : l'ordre se crie à tout l'équipage, d'où « tout l'équipage ».
    aim: 'Crie tes ordres à tout l\'équipage et vole le plus loin',
    pad: { a: 'Actionner rose', b: 'Actionner cyan', c: 'Actionner vert', d: 'Actionner jaune' },
    tips: ['La commande est chez un autre : crie son nom !', 'Un mauvais bouton abîme la coque et bloque ton panneau'],
  },
  options: {
    ship: { label: 'Nom du vaisseau', type: 'text', max: 12, default: 'LA CASSEROLE' },
    pace: { label: 'Rythme', type: 'range', min: 1, max: 3, default: 2,
      labels: { 1: 'Calme', 2: 'Normal', 3: 'Effréné' } },
    panne: { label: 'Pannes', type: 'toggle', default: true, labels: { true: 'Avec pannes', false: 'Sans pannes' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  phone: drawPhone,
})
