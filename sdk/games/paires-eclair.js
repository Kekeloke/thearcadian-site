// Paires Éclair : jeu officiel Arcadian de mémoire au tour par tour, et exemple de référence pour le Studio.
//
// Rôle : à son tour, le joueur déplace le curseur à la croix et retourne deux cartes avec A. Une paire
//   rapporte des points et le fait rejouer (bonus croissant en série) ; sinon les deux cartes se
//   recachent et la main passe. Dernier tiers de la manche : des paires dorées valent double.
//   La mémoire se joue sur le grand écran, à la vue de tous. Le téléphone ne porte qu'un vrai secret :
//   une carte que son joueur est seul à avoir vue, remplacée dès que tout le monde l'a vue à son tour.
// Contrat : sdk/SPEC.md §12 (a.endTurn et a.keepTurn avec l'attente de l'animation) et §13 (écran privé).
// Invariants : tout ce qui change vit dans s ; draw, phone et bot ne modifient jamais s ; la carte secrète
//   de chacun ne passe que par phone, jamais par draw (N4), et ne dit rien de ce que l'écran commun a déjà
//   montré ; un joueur enchaîne STREAK_MAX paires au plus, pour que personne n'attende trop (M3) ;
//   le robot ne lit que ce qu'un joueur a vu.
// Testé par : node sdk/validator/cli.js sdk/games/paires-eclair.js, puis node scripts/make-shots.js paires-eclair.

// Plateau selon l'effectif (indice = nombre de joueurs) : plus de joueurs, plus de paires à retenir.
const BOARD_PAIRS = [8, 8, 8, 10, 12, 12, 15]
const BOARD_COLS = [4, 4, 4, 5, 6, 6, 6]
const CARD_W = 30
const CARD_H = 28
const CARD_GAP_X = 6
const CARD_GAP_Y = 4
// Le plateau occupe la droite de l'écran, la colonne des joueurs la gauche.
const BOARD_LEFT = 94
const BOARD_RIGHT = 316
const PICTO_SCALE = 2
const PICTO_SIZE = 8
const BACK_MARK_SIZE = 5
const OWNER_BAND_H = 4

const HIDDEN = 'hidden'
const UP = 'up'
const FOUND = 'found'

// Rythme d'un coup. Les attentes passées au SDK couvrent chaque animation et restent sous 1,5 s (M8).
const FLIP_SECONDS = 0.24
const REVEAL_SECONDS = 1.2
const MATCH_SECONDS = 0.6
const DEAL_SECONDS = 1.2
const DEAL_WAIT = 1.5
// NOTE 2026-11 : sans plafond, un joueur en série garderait la main indéfiniment (règle M3). Le plafond
// suit l'effectif (indice = nombre de joueurs) : à 6, deux paires au plus ramènent l'attente maximale
// de 42 à 34 s et donnent un tour de plus à chacun (mesuré sur 20 manches de robots).
const STREAK_MAX = [3, 3, 3, 3, 3, 2, 2]
const REPEAT_DELAY = 0.3
const REPEAT_EVERY = 0.12
const CURSOR_EASE = 24
const DENY_SECONDS = 0.3

// Points : une paire, plus un bonus par paire enchaînée ; une paire dorée vaut double.
const PAIR_POINTS = 10
const STREAK_BONUS = 5
const GOLD_FACTOR = 2
const GOLD_FROM = 2 / 3
const GOLD_SHARE = 0.5
const GOLD_MIN_PAIRS = 2
const LAST_SECONDS = 10
const LAST_BLINK_HZ = 2
const HINT_TELL_AT = 2.5

// Colonne des joueurs, à gauche du plateau.
const PANEL_X = 6
const PANEL_W = 84
const PANEL_CENTER = 48
const ROW_H = 24
const ROW_INNER_H = 22
const AVATAR_SIZE = 10
const STREAK_X = 70
const BANNER_Y = 168
const BANNER_MAX = 12

// Écran privé (160 × 90) : plan du plateau à gauche (où se trouve la carte secrète), la carte en grand à droite.
// NOTE 2026-11 : la colonne de droite (titre, puis pictogramme de 32 px) est centrée sur y = 45, comme le plan,
// et n'a pas de légende : le titre dit déjà que la carte est secrète, le jaune du plan dit où elle se trouve.
const MINI_CELL = 12
const MINI_GAP = 2
const MINI_X = 4
const PHONE_SIDE_X = 124
const PHONE_BIG_SCALE = 4
const PHONE_TITLE_Y = 22
const PHONE_BIG_Y = 36
// Sans carte secrète : deux lignes centrées, la seconde PHONE_EMPTY_GAP pixels sous la première.
const PHONE_EMPTY_Y = 34
const PHONE_EMPTY_GAP = 14

// Robot : il réfléchit avant chaque carte et oublie peu à peu ce qu'il a vu.
const BOT_THINK = 0.7
const BOT_RECALL = 0.95
const BOT_FORGET_PER_SECOND = 0.02
const BOT_RECALL_MIN = 0.35
const HASH_MUL_CARD = 12.9898
const HASH_MUL_ID = 78.233
const HASH_MUL_TIME = 37.719
const HASH_SCALE = 43758.5453

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Pictogrammes des cartes : quinze formes et couleurs bien distinctes, lisibles de loin.
const PICTOS = [
  ['.rr..rr.', 'rrrrrrrr', 'rrwrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...', '........'],
  ['...yy...', '...yy...', 'yyyyyyyy', '.yyyyyy.', '..yyyy..', '.yyyyyy.', '.yy..yy.', 'yy....yy'],
  ['..cccc..', '.cccc...', 'cccc....', 'ccc.....', 'ccc.....', 'cccc....', '.cccc...', '..cccc..'],
  ['........', 'o...ooo.', 'oo.ooooo', 'oooookoo', 'oo.ooooo', 'o...ooo.', '........', '........'],
  ['.....ggg', '...ggggg', '..gggggg', '.gggg.gg', '.ggg.ggg', '.gg.gggg', '.g.ggg..', 'g.......'],
  ['...b....', '...bb...', '..bbbb..', '..bbbb..', '.bbbbbb.', '.bwbbbb.', '.bbbbbb.', '..bbbb..'],
  ['...vvvvv', '...vvvvv', '...v...v', '...v...v', '...v...v', '.vvv.vvv', 'vvvvvvvv', '.vv..vv.'],
  ['..wwww..', '.wwwwww.', 'wwkwwkww', 'wwkwwkww', 'wwwwwwww', 'wwwwwwww', 'wwwwwwww', 'ww.ww.ww'],
  ['...pp...', '.pppppp.', '.ppyypp.', 'ppyyyypp', 'ppyyyypp', '.ppyypp.', '.pppppp.', '...pp...'],
  ['..rrrr..', '.rrwwrr.', 'rwrrrrwr', 'rrrrrrrr', '...ww...', '..wwww..', '..wwww..', '..wwww..'],
  ['........', 'y..yy..y', 'yy.yy.yy', 'yyyyyyyy', 'yryyyyry', 'yyyyyyyy', 'yyyyyyyy', '........'],
  ['...ww...', '..wwww..', '..wccw..', '..wccw..', '..wwww..', '.wwwwww.', 'w.wwww.w', '...oo...'],
  ['........', '.cccccc.', 'cwcccccc', 'cccccccc', '.cccccc.', '..cccc..', '...cc...', '........'],
  ['..vvvv..', '.vvvvvv.', 'vvvvvvvv', 'yyyyyyyy', 'vvvvvvvv', '.vvvvvv.', '..vvvv..', '........'],
  ['....yyy.', '...yyy..', '..yyy...', '.yyyyyy.', '...yyy..', '..yyy...', '.yyy....', 'yy......'],
]

// Dos des cartes : losange bleu ordinaire, étincelle dorée pour une paire qui vaut double.
const BACK_MARK = ['..#..', '.###.', '##.##', '.###.', '..#..']
const GOLD_MARK = ['#.#.#', '.###.', '#####', '.###.', '#.#.#']

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function boardSize(a) {
  const count = a.clamp(a.players.length, 0, BOARD_PAIRS.length - 1)
  const pairs = BOARD_PAIRS[count]
  const cols = BOARD_COLS[count]
  return { pairs: pairs, cols: cols, rows: Math.ceil((pairs * 2) / cols) }
}

// Le plateau est centré dans sa zone ; sa position se recalcule à la demande, rien n'est gardé.
function boardOrigin(s, a) {
  const width = s.cols * CARD_W + (s.cols - 1) * CARD_GAP_X
  const height = s.rows * CARD_H + (s.rows - 1) * CARD_GAP_Y
  return {
    x: Math.round(BOARD_LEFT + (BOARD_RIGHT - BOARD_LEFT - width) / 2),
    y: Math.round(a.top + (a.H - a.top - height) / 2),
  }
}

function cardPos(s, a, index) {
  const origin = boardOrigin(s, a)
  return {
    x: origin.x + (index % s.cols) * (CARD_W + CARD_GAP_X),
    y: origin.y + Math.floor(index / s.cols) * (CARD_H + CARD_GAP_Y),
  }
}

function cardCenter(s, a, index) {
  const pos = cardPos(s, a, index)
  return { x: pos.x + CARD_W / 2, y: pos.y + CARD_H / 2 }
}

// Fenêtre glissante : les pas des derniers sons joués, SFX_MAX_PER_WINDOW au plus sur une seconde.
function playSound(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (frame) { return a.frame - frame < SFX_WINDOW_FRAMES })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

// Indices des cartes encore cachées qui portent ce pictogramme (deux, une ou aucune).
function hiddenWithPic(s, pic) {
  const found = []
  s.cards.forEach(function (card, index) { if (card.pic === pic && card.state === HIDDEN) found.push(index) })
  return found
}

// Pictogrammes dont les deux cartes sont encore cachées.
function hiddenPairs(s) {
  const pics = []
  s.cards.forEach(function (card) {
    if (pics.indexOf(card.pic) < 0 && hiddenWithPic(s, card.pic).length === 2) pics.push(card.pic)
  })
  return pics
}

// NOTE 2026-11 : seule information privée du jeu, la carte secrète (me.hint) : une carte que son joueur est
// seul à avoir vue. Le carnet des cartes déjà retournées a été retiré du téléphone : elles se sont montrées
// à tous sur le grand écran, la mémoire est un bien commun et l'écran privé ne doit pas la répéter (N4).

// Pictogrammes que les joueurs gardent déjà en secret : une paire n'est confiée qu'à un seul (B3).
function heldPics(s) {
  const pics = []
  s.players.forEach(function (me) { if (me.hint >= 0) pics.push(s.cards[me.hint].pic) })
  return pics
}

// Position d'une carte secrète neuve : paire entièrement cachée et jamais retournée depuis la donne, tirée
// au sort ; -1 quand il n'en reste plus, le téléphone n'a alors rien à cacher.
// Consomme le hasard : à n'appeler que depuis init, update et turnStart, jamais depuis draw ni phone (A8, N3).
function pickSecret(s, a) {
  const taken = heldPics(s)
  const pics = hiddenPairs(s).filter(function (pic) {
    return taken.indexOf(pic) < 0 && hiddenWithPic(s, pic).every(function (index) { return s.cards[index].seenAt < 0 })
  })
  if (pics.length === 0) return -1
  const twins = hiddenWithPic(s, a.pick(pics))
  return twins[a.randInt(0, twins.length - 1)]
}

// À la donne, chacun reçoit une carte d'une paire différente : personne n'est avantagé (B3).
function giveHints(s, a) {
  s.players.forEach(function (me) { me.hint = -1 })
  s.players.forEach(function (me) { me.hint = pickSecret(s, a) })
}

// Une carte retournée est vue de tous : si c'était la carte secrète d'un joueur, elle ne l'est plus et son
// téléphone lui en donne une autre, s'il en reste une.
function burnSecret(s, a, index) {
  s.players.forEach(function (me, id) {
    if (me.hint !== index) return
    me.hint = -1
    me.hint = pickSecret(s, a)
    if (me.hint >= 0) a.tell(a.players[id], 'NOUVEL INDICE')
  })
}

// Dernier tiers : la moitié des paires encore cachées devient dorée, deux au moins (D6, M12).
function markGold(s, a) {
  const pics = hiddenPairs(s)
  const count = Math.min(pics.length, Math.max(GOLD_MIN_PAIRS, Math.ceil(pics.length * GOLD_SHARE)))
  a.shuffle(pics).slice(0, count).forEach(function (pic) {
    hiddenWithPic(s, pic).forEach(function (index) { s.cards[index].gold = true })
  })
}

// Nouvelle donne : pictogrammes tirés au sort, cartes mélangées, nouvel indice pour chacun.
function dealBoard(s, a) {
  const size = boardSize(a)
  const pics = a.shuffle(PICTOS.map(function (rows, id) { return id })).slice(0, size.pairs)
  s.cols = size.cols
  s.rows = size.rows
  s.cards = a.shuffle(pics.concat(pics)).map(function (pic) {
    return { pic: pic, gold: false, state: HIDDEN, owner: -1, flipT: 0, seenAt: -1 }
  })
  s.picked = []
  s.reveal = []
  s.revealT = 0
  s.cursor = a.clamp(s.cursor, 0, s.cards.length - 1)
  if (s.goldOn) markGold(s, a)
  giveHints(s, a)
}

function initState(a) {
  const s = {
    cards: [], cols: 1, rows: 1, cursor: 0, cursorX: 0, cursorY: 0,
    picked: [], reveal: [], revealT: 0, dealT: 0, denyT: 0,
    holdX: 0, holdY: 0, holdT: 0, streak: 0, keeping: false, lastActT: 0,
    goldOn: false, lastCall: false, rulesTold: false, hintTold: false,
    sfxFrames: [],
    players: a.players.map(function () { return { hint: -1 } }),
  }
  dealBoard(s, a)
  const start = cardPos(s, a, s.cursor)
  s.cursorX = start.x
  s.cursorY = start.y
  return s
}

// Un appui sur la croix avance d'une case ; maintenue, elle répète, sans appui chronométré (C12).
function moveCursor(s, a, p) {
  const input = a.input(p)
  const dx = input.x
  const dy = dx !== 0 ? 0 : input.y
  const fresh = dx !== s.holdX || dy !== s.holdY
  s.holdX = dx
  s.holdY = dy
  if (dx === 0 && dy === 0) return
  s.holdT = fresh ? 0 : s.holdT + a.dt
  const repeat = !fresh && s.holdT >= REPEAT_DELAY
  if (repeat) s.holdT -= REPEAT_EVERY
  if (!fresh && !repeat) return
  const col = a.clamp((s.cursor % s.cols) + dx, 0, s.cols - 1)
  const row = a.clamp(Math.floor(s.cursor / s.cols) + dy, 0, s.rows - 1)
  s.cursor = Math.min(row * s.cols + col, s.cards.length - 1)
}

function flipUp(s, a, index) {
  const card = s.cards[index]
  card.state = UP
  card.flipT = FLIP_SECONDS
  card.seenAt = a.t
  s.picked.push(index)
  s.lastActT = a.t
  burnSecret(s, a, index)
  playSound(s, a, 'blip')
}

function scorePair(s, a, p) {
  s.streak++
  const last = s.cards[s.picked[1]]
  const base = PAIR_POINTS + STREAK_BONUS * (s.streak - 1)
  const points = last.gold ? base * GOLD_FACTOR : base
  a.addScore(p, points)
  s.picked.forEach(function (index) {
    const center = cardCenter(s, a, index)
    s.cards[index].state = FOUND
    s.cards[index].owner = p.id
    a.burst(center.x, center.y, last.gold ? 'yellow' : p.color, 14)
  })
  const at = cardCenter(s, a, s.picked[1])
  a.popup(at.x, at.y - CARD_H / 2, '+' + points, last.gold ? 'yellow' : p.color)
  playSound(s, a, last.gold ? 'power' : 'coin')
  s.picked = []
  const boardDone = s.cards.every(function (card) { return card.state === FOUND })
  if (boardDone) s.dealT = DEAL_SECONDS
  const wait = boardDone ? DEAL_WAIT : MATCH_SECONDS
  // Série plafonnée (M3) : la paire est comptée, mais la main passe après le plafond de l'effectif.
  s.keeping = s.streak < STREAK_MAX[a.clamp(a.players.length, 0, STREAK_MAX.length - 1)]
  if (s.keeping) a.keepTurn(wait)
  else a.endTurn(wait)
}

// Raté : les deux cartes restent visibles REVEAL_SECONDS pour que tout le monde les retienne.
function missPair(s, a) {
  s.reveal = s.picked
  s.picked = []
  s.revealT = REVEAL_SECONDS
  s.streak = 0
  s.keeping = false
  playSound(s, a, 'bounce')
  a.shake(1, 0.15)
  a.endTurn(REVEAL_SECONDS)
}

function hideCards(s, list) {
  list.forEach(function (index) {
    const card = s.cards[index]
    if (card && card.state === UP) {
      card.state = HIDDEN
      card.flipT = FLIP_SECONDS
    }
  })
}

// Plateau vidé : nouvelle donne, donc nouvel indice pour chacun, que son téléphone annonce (N7).
function redeal(s, a) {
  s.dealT = 0
  dealBoard(s, a)
  a.players.forEach(function (p) { a.tell(p, 'NOUVEL INDICE') })
}

// Termine ce qui attendait la fin d'une animation : au début de chaque tour, plus rien n'est en suspens.
function settlePending(s, a) {
  hideCards(s, s.reveal.concat(s.picked))
  s.reveal = []
  s.picked = []
  s.revealT = 0
  if (s.dealT > 0) redeal(s, a)
}

function stepTimers(s, a) {
  s.cards.forEach(function (card) { card.flipT = Math.max(0, card.flipT - a.dt) })
  s.denyT = Math.max(0, s.denyT - a.dt)
  if (s.revealT > 0) {
    s.revealT -= a.dt
    if (s.revealT <= 0) settlePending(s, a)
  }
  // NOTE 2026-11 : settlePending ne redistribue que si dealT > 0 ; l'appeler ici, une fois le compte
  // à rebours tombé à zéro, laissait le plateau vide jusqu'à la fin de la manche (2/3 du temps à 2 joueurs).
  if (s.dealT > 0) {
    s.dealT -= a.dt
    if (s.dealT <= 0) redeal(s, a)
  }
  // Le curseur glisse vers sa case : aucun saut sans mouvement visible (F11).
  const target = cardPos(s, a, s.cursor)
  const k = Math.min(1, CURSOR_EASE * a.dt)
  s.cursorX += (target.x - s.cursorX) * k
  s.cursorY += (target.y - s.cursorY) * k
}

// Messages du téléphone : le rôle du bouton d'abord (C5), puis l'invitation à lire l'indice (N7).
function announce(s, a) {
  if (!s.rulesTold) {
    s.rulesTold = true
    a.players.forEach(function (p) { a.tell(p, 'A = RETOURNER') })
  }
  if (!s.hintTold && a.t >= HINT_TELL_AT) {
    s.hintTold = true
    a.players.forEach(function (p) { a.tell(p, 'TA CARTE SECRÈTE') })
  }
}

function updateTension(s, a) {
  if (!s.goldOn && a.opt.gold && roundProgress(a) >= GOLD_FROM) {
    s.goldOn = true
    markGold(s, a)
    a.popup((BOARD_LEFT + BOARD_RIGHT) / 2, a.top + 6, 'PAIRES DORÉES', 'yellow')
    playSound(s, a, 'power')
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) {
    s.lastCall = true
    playSound(s, a, 'blip')
  }
}

// Un coup : déplacer le curseur, puis A retourne la carte. Un appui refusé se voit et s'entend (C8).
function playTurn(s, a) {
  const p = a.turn.player
  if (!p) return
  moveCursor(s, a, p)
  if (!a.pressed(p, 'a')) return
  const card = s.cards[s.cursor]
  if (!card || card.state !== HIDDEN || s.picked.length >= 2) {
    s.denyT = DENY_SECONDS
    playSound(s, a, 'blip')
    return
  }
  flipUp(s, a, s.cursor)
  if (s.picked.length < 2) return
  if (s.cards[s.picked[0]].pic === card.pic) scorePair(s, a, p)
  else missPair(s, a)
}

// Début de tour : la série continue seulement si le joueur rejoue après une paire (a.keepTurn).
function startTurn(s, p, a) {
  settlePending(s, a)
  if (!s.keeping) s.streak = 0
  s.keeping = false
  s.lastActT = a.t
  s.holdT = 0
}

function updateRound(s, a) {
  announce(s, a)
  updateTension(s, a)
  stepTimers(s, a)
  playTurn(s, a)
}

// Dos de carte ; pendant un retournement la carte s'amincit et le motif n'est dessiné qu'à pleine largeur.
function drawBack(g, card, x, y, width) {
  const color = card.gold ? 'yellow' : 'blue'
  g.rect(x, y, width, CARD_H, 'panel')
  g.frame(x, y, width, CARD_H, color)
  if (width < CARD_W) return
  g.alpha(0.35)
  g.frame(x + 3, y + 3, width - 6, CARD_H - 6, color)
  g.alpha(1)
  const mark = card.gold ? GOLD_MARK : BACK_MARK
  const markX = x + Math.round((CARD_W - BACK_MARK_SIZE * 2) / 2)
  const markY = y + Math.round((CARD_H - BACK_MARK_SIZE * 2) / 2)
  g.sprite(mark, markX, markY, { scale: 2, color: color })
}

// Face visible : bord blanc (doré pour une paire qui vaut double) ; paire trouvée : bord à la couleur
// de celui qui l'a trouvée, pictogramme en sourdine, pour que le plateau raconte la partie.
function drawFace(g, a, card, x, y, width) {
  const owner = card.state === FOUND ? a.players[card.owner] : null
  const edge = owner ? owner.color : card.gold ? 'yellow' : 'white'
  g.rect(x, y, width, CARD_H, 'bg')
  g.glow(!owner)
  g.frame(x, y, width, CARD_H, edge)
  g.glow(false)
  // Le bandeau plein distingue une paire gagnée par le joueur jaune d'une paire dorée encore en jeu.
  if (owner) g.rect(x, y + CARD_H - OWNER_BAND_H, width, OWNER_BAND_H, owner.color)
  if (width < CARD_W) return
  g.alpha(owner ? 0.45 : 1)
  const size = PICTO_SIZE * PICTO_SCALE
  const pictoX = x + Math.round((CARD_W - size) / 2)
  const pictoY = y + Math.round((CARD_H - size) / 2)
  g.sprite(PICTOS[card.pic], pictoX, pictoY, { scale: PICTO_SCALE })
  g.alpha(1)
}

// La première moitié d'un retournement montre l'ancienne face, la seconde la nouvelle.
function drawCard(s, g, a, index) {
  const card = s.cards[index]
  const pos = cardPos(s, a, index)
  const progress = card.flipT > 0 ? 1 - card.flipT / FLIP_SECONDS : 1
  const faceNow = card.state !== HIDDEN
  const showFace = progress < 0.5 ? !faceNow : faceNow
  const width = Math.max(2, Math.round(CARD_W * Math.abs(1 - 2 * progress)))
  const x = pos.x + Math.round((CARD_W - width) / 2)
  if (showFace) drawFace(g, a, card, x, pos.y, width)
  else drawBack(g, card, x, pos.y, width)
}

// Curseur du joueur du tour, à sa couleur (M7) ; il blanchit un instant quand un appui est refusé.
function drawCursor(s, g, a) {
  const p = a.turn.player
  if (!p || s.cards.length === 0) return
  const x = Math.round(s.cursorX) - 2
  const y = Math.round(s.cursorY) - 2
  const color = s.denyT > 0 ? 'white' : p.color
  g.glow(true)
  g.frame(x, y, CARD_W + 4, CARD_H + 4, color)
  g.glow(false)
  g.frame(x - 1, y - 1, CARD_W + 6, CARD_H + 6, color)
}

// Cadre du plateau : bleu, doré au dernier tiers, orange qui pulse dans les 10 dernières secondes (D7).
function drawBoardFrame(s, g, a) {
  const origin = boardOrigin(s, a)
  const width = s.cols * CARD_W + (s.cols - 1) * CARD_GAP_X
  const height = s.rows * CARD_H + (s.rows - 1) * CARD_GAP_Y
  const last = a.timeLeft <= LAST_SECONDS
  const color = last ? 'orange' : s.goldOn ? 'yellow' : 'blue'
  g.rect(origin.x - 4, origin.y - 4, width + 8, height + 8, 'panel')
  g.alpha(last && Math.floor(a.t * LAST_BLINK_HZ * 2) % 2 === 1 ? 0.4 : 1)
  g.frame(origin.x - 4, origin.y - 4, width + 8, height + 8, color)
  g.alpha(1)
}

// Colonne des joueurs : avatar et nom à leur couleur (B4, B6), le joueur du tour encadré,
// sa série en pastilles jaunes. Aucun score ici : le bandeau du SDK s'en charge (G5).
function drawPlayers(s, g, a) {
  const listTop = Math.round(a.top + (BANNER_Y - a.top - a.players.length * ROW_H) / 2)
  a.players.forEach(function (p, i) {
    const y = listTop + i * ROW_H
    const playing = a.isTurn(p)
    if (playing) {
      g.rect(PANEL_X, y, PANEL_W, ROW_INNER_H, 'panel')
      g.frame(PANEL_X, y, PANEL_W, ROW_INNER_H, p.color)
    }
    g.alpha(a.connected(p) ? 1 : 0.35)
    g.avatar(p, PANEL_CENTER, y + 7, AVATAR_SIZE)
    g.tag(p, PANEL_CENTER, y + 17)
    g.alpha(1)
    for (let k = 0; playing && k < s.streak; k++) g.rect(STREAK_X + k * 4, y + 4, 3, 3, 'yellow')
  })
}

// Bas de colonne : le message de l'organisateur (J3), remplacé par l'enjeu en fin de manche.
function drawBanner(s, g, a) {
  if (a.timeLeft <= LAST_SECONDS) {
    g.text('FIN PROCHE', PANEL_CENTER, BANNER_Y, 'orange', { align: 'center' })
  } else if (s.goldOn) {
    g.text('OR = X2', PANEL_CENTER, BANNER_Y, 'yellow', { align: 'center' })
  } else {
    g.text(String(a.opt.banner), PANEL_CENTER, BANNER_Y, 'gray', { align: 'center' })
  }
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawBoardFrame(s, g, a)
  s.cards.forEach(function (card, index) { drawCard(s, g, a, index) })
  drawCursor(s, g, a)
  drawPlayers(s, g, a)
  drawBanner(s, g, a)
}

// Pseudo-hasard pur : un robot ne doit ni modifier s ni consommer le hasard de la partie.
function botNoise(p, index, salt) {
  const n = Math.sin(index * HASH_MUL_CARD + p.id * HASH_MUL_ID + salt * HASH_MUL_TIME) * HASH_SCALE
  return n - Math.floor(n)
}

// Mémoire imparfaite (N9) : une carte vue sur l'écran commun s'oublie peu à peu ; sa carte secrète, celle de
// son propre écran privé, jamais tant qu'elle reste secrète. Le tirage dépend de l'instant où la carte a
// été vue : il ne clignote pas.
function botRemembers(s, a, p, index) {
  const card = s.cards[index]
  if (card.state !== HIDDEN) return false
  if (s.players[p.id].hint === index) return true
  if (card.seenAt < 0) return false
  const chance = Math.max(BOT_RECALL_MIN, BOT_RECALL - (a.t - card.seenAt) * BOT_FORGET_PER_SECOND)
  return botNoise(p, index, card.seenAt) < chance
}

// Carte retenue qui porte ce pictogramme, autre que `except`, ou -1.
function rememberedWith(s, a, p, pic, except) {
  for (let i = 0; i < s.cards.length; i++) {
    if (i !== except && s.cards[i].pic === pic && botRemembers(s, a, p, i)) return i
  }
  return -1
}

// Carte à découvrir : de préférence une carte dont il ne se souvient pas, tirée au hasard pur.
function unknownCard(s, a, p, except) {
  let best = -1
  let bestScore = Infinity
  s.cards.forEach(function (card, index) {
    if (index === except || card.state !== HIDDEN) return
    const score = botNoise(p, index, a.turn.number) + (botRemembers(s, a, p, index) ? 1 : 0)
    if (score < bestScore) {
      best = index
      bestScore = score
    }
  })
  return best
}

// Première carte : une paire dont il se souvient, sinon l'inconnu ; seconde carte : le jumeau retenu.
function botTarget(s, a, p) {
  if (s.picked.length === 1) {
    const first = s.picked[0]
    const twin = rememberedWith(s, a, p, s.cards[first].pic, first)
    return twin >= 0 ? twin : unknownCard(s, a, p, first)
  }
  for (let i = 0; i < s.cards.length; i++) {
    if (botRemembers(s, a, p, i) && rememberedWith(s, a, p, s.cards[i].pic, i) >= 0) return i
  }
  return unknownCard(s, a, p, -1)
}

// Le robot réfléchit BOT_THINK secondes, mène le curseur case par case, puis appuie sur A.
function botInput(s, p, a) {
  const idle = { x: 0, y: 0, a: false }
  if (s.dealT > 0 || s.picked.length >= 2 || a.t - s.lastActT < BOT_THINK) return idle
  const target = botTarget(s, a, p)
  if (target < 0) return idle
  const dx = Math.sign((target % s.cols) - (s.cursor % s.cols))
  const dy = Math.sign(Math.floor(target / s.cols) - Math.floor(s.cursor / s.cols))
  if (dx !== 0) return { x: dx, y: 0, a: false }
  if (dy !== 0) return { x: 0, y: dy, a: false }
  return { x: 0, y: 0, a: true }
}

// Plan du plateau, même grille que l'écran commun : il situe la carte secrète, pleine et jaune. Les autres
// cases restent vides, ce qui a été retourné se lit sur le grand écran (N4) ; une paire trouvée s'éteint.
function drawPhoneBoard(s, g, me, a) {
  const height = s.rows * MINI_CELL + (s.rows - 1) * MINI_GAP
  const y0 = Math.round((a.PH - height) / 2)
  s.cards.forEach(function (card, index) {
    const x = MINI_X + (index % s.cols) * (MINI_CELL + MINI_GAP)
    const y = y0 + Math.floor(index / s.cols) * (MINI_CELL + MINI_GAP)
    if (index === me.hint) g.rect(x, y, MINI_CELL, MINI_CELL, 'yellow')
    else if (card.state === FOUND) g.rect(x, y, MINI_CELL, MINI_CELL, 'black')
    else g.frame(x, y, MINI_CELL, MINI_CELL, 'blue')
  })
}

// Colonne de droite : la carte secrète en grand, que personne d'autre n'a vue.
function drawPhoneSide(g, card) {
  const big = PICTO_SIZE * PHONE_BIG_SCALE
  g.text('SECRET', PHONE_SIDE_X, PHONE_TITLE_Y, 'yellow', { align: 'center' })
  g.sprite(PICTOS[card.pic], PHONE_SIDE_X - big / 2, PHONE_BIG_Y, { scale: PHONE_BIG_SCALE })
}

// Écran privé (§13) : il ne fait que lire s ; il change quand une carte secrète naît ou s'éteint (N6).
// Plus de carte secrète : il le dit et renvoie au grand écran, où tout le reste se joue.
function drawPhone(s, g, p, a) {
  g.clear('panel')
  const me = s.players[p.id]
  const card = me ? s.cards[me.hint] : null
  if (!card) {
    g.text('PLUS DE SECRET', a.PW / 2, PHONE_EMPTY_Y, 'gray', { align: 'center' })
    g.text('REGARDE LA TELE', a.PW / 2, PHONE_EMPTY_Y + PHONE_EMPTY_GAP, 'white', { align: 'center' })
    return
  }
  drawPhoneBoard(s, g, me, a)
  drawPhoneSide(g, card)
}

Arcadian.game({
  title: 'Paires Éclair',
  tagline: 'Retourne deux cartes : trouve les paires, rejoue et rafle les paires dorées',
  players: { min: 2, max: 6 },
  controls: 'dpad+a',
  duration: 120,
  genre: ['memoire', 'hasard'],
  tags: ['cartes', 'paires', 'series', 'indices'],
  mode: 'turns',
  turn: { seconds: 8 },
  // NOTE 2026-11 : fiche montrée sur les téléphones et le grand écran avant la manche (SPEC §18). Les légendes
  // redisent le a.tell de announce (« A = RETOURNER », C5) : modifier l'un oblige à modifier l'autre.
  howto: {
    aim: 'Marque le plus de points en trouvant des paires',
    pad: { dpad: 'Viser une carte', a: 'Retourner' },
    tips: ['Enchaîne les paires : tu rejoues et tu gagnes un bonus'],
  },
  options: {
    banner: { label: 'Message', type: 'text', max: BANNER_MAX, default: 'MEMOIRE' },
    gold: { label: 'Paires dorées', type: 'toggle', default: true, labels: { true: 'Avec paires dorées', false: 'Sans paires dorées' } },
  },
  init: initState,
  update: updateRound,
  turnStart: startTurn,
  draw: drawRound,
  bot: botInput,
  phone: drawPhone,
})
