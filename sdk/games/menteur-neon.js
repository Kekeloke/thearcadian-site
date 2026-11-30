// Menteur Néon : jeu officiel Arcadian, exemple de référence pour le Studio (bluff à écran privé).
//
// Rôle : à son tour, chaque joueur reçoit une carte secrète, ÉTOILE ou CRÂNE, visible sur son
//   seul téléphone, et l'annonce à tous en disant vrai ou en mentant. Tous les autres votent en
//   même temps, CROIRE ou DOUTER, puis la carte est retournée sur l'écran commun : chaque votant
//   qui a vu juste marque, et l'annonceur marque s'il a trompé au moins la moitié des votants.
// Contrat : sdk/SPEC.md, rythme mixte (§12, a.together, M13, M14) et écran privé (§13). Un tour :
//   1. le joueur du tour regarde sa carte et l'annonce (A = ÉTOILE, B = CRÂNE) ;
//   2. l'annonce ouvre a.together(VOTE_SECONDS) : les autres votent (C = CROIRE, D = DOUTER),
//      a.endTurn(REVEAL_WAIT) dès que tous ont voté ;
//   3. togetherEnd retourne la carte et compte les points ; la main passe au joueur suivant.
// Invariants : un bouton garde un seul rôle toute la manche (C4) ; une carte n'apparaît sur
//   l'écran commun qu'une fois retournée (N4), un vote qu'une fois la carte retournée ; le robot ne
//   lit que l'annonce, les cartes déjà retournées, son vote et sa carte (N9) ; draw et phone ne
//   modifient jamais s (A8, N1).
// Testé par : node sdk/validator/cli.js sdk/games/menteur-neon.js ; npm test (jeux officiels) ;
//   node scripts/make-shots.js menteur-neon (aperçus du catalogue).

// Cartes : l'indice sert partout (main, annonce, dessin).
const STAR = 0
const SKULL = 1
const CARD_WORDS = ['ETOILE', 'CRANE']

// Un bouton, un rôle (C4), dans l'ordre et les couleurs des quatre boutons de la manette.
const KEY_STAR = 'a'
const KEY_SKULL = 'b'
const KEY_BELIEVE = 'c'
const KEY_DOUBT = 'd'
const CLAIM_KEYS = [KEY_STAR, KEY_SKULL]
const BALLOT_KEYS = [KEY_BELIEVE, KEY_DOUBT]
const KEY_ORDER = [KEY_STAR, KEY_SKULL, KEY_BELIEVE, KEY_DOUBT]
const KEY_COLORS = { a: 'pink', b: 'cyan', c: 'green', d: 'yellow' }
const KEY_WORDS = { a: 'ETOILE', b: 'CRANE', c: 'CROIRE', d: 'DOUTER' }

// Votes : aucun, CROIRE ou DOUTER.
const NO_VOTE = -1
const BELIEVE = 0
const DOUBT = 1
// Le vote dure 8 s au plus (phase de 3 à 30 s, M13) et se ferme dès que tous ont voté.
const VOTE_SECONDS = 8
const VOTE_RUMBLE_MS = 40

// Attente donnée au SDK après le dernier vote (1,5 s au plus, M8) : le retournement.
const REVEAL_WAIT = 1.5
const FLIP_SECONDS = 0.4
// Le verdict brille 2,5 s, puis reste affiché sans halo jusqu'au retournement suivant (G4).
const VERDICT_SECONDS = 2.5
const NUDGE_SECONDS = 0.3

// Points : 1 par votant qui a vu juste, 2 à l'annonceur qui trompe au moins la moitié des votants ;
// tout double dans le dernier tiers pour laisser revenir un joueur en retard (D6, E6).
const VOTE_POINTS = 1
const BLUFF_POINTS = 2
const FINALE_FACTOR = 2
const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const BLINK_HZ = 2

// Robot : ment presque une fois sur deux, doute d'un annonceur à la mesure des mensonges qu'on lui a
// vus (part lissée et bornée), et réfléchit une à trois secondes comme un humain. NOTE 2026-11 : l'ancien
// robot, crédule puis rancunier pour toujours, se laissait exploiter : mentir trois fois, puis dire vrai.
const BOT_LIE_CHANCE = 0.45
const BOT_DOUBT_MIN = 0.2
const BOT_DOUBT_MAX = 0.8
const BOT_THINK_MIN = 1.2
const BOT_THINK_SPREAD = 1.8
const HASH_MUL_TURN = 12.9898
const HASH_MUL_ID = 78.233
const HASH_MUL_SALT = 91.7
const HASH_SCALE = 43758.5453
const SALT_THINK = 0.31
const SALT_CHOICE = 0.77

// Écran commun (zone utile y >= 14) : une table ovale, les joueurs autour, la carte retournée à
// gauche du centre et l'annonce en attente à droite.
const VENUE_Y = 17
const VENUE_MAX = 16
const TABLE_X = 160
const TABLE_Y = 98
const TABLE_RX = 100
const TABLE_RY = 44
const TABLE_POINTS = 36
const RIM = 3
const SEAT_RX = 134
const SEAT_RY = 62
const AVATAR_SIZE = 12
const TURN_RING = 9
const TAG_GAP = 10
// Demi-largeur du plus long nom que dessine g.tag (8 lettres de 6 px, PROTOCOL 10.3) : l'étiquette ne sort
// jamais de l'écran (L4) et reste sous son propre avatar, même aux places du bord.
const TAG_HALF_MAX = 24
const EDGE_MARGIN = 2
const POPUP_LIFT = 10
const REVEAL_CX = 122
const CLAIM_CX = 198
const CARD_CY = 96
const CARD_W = 28
const CARD_H = 38
const CARD_SCALE = 2
// Mot annoncé au-dessus des cartes : 5 px au-dessus du haut de carte, texte de 7 px de haut.
const WORD_Y = CARD_CY - CARD_H / 2 - 12
// VOTEZ, centré sur la table entre la carte retournée et l'annonce.
const VOTE_Y = CARD_CY - 3
const HINT_Y = 121
const HINT_ROW = 10
const HINT_ICON_GAP = 9
const HAND_DX = 12
const HAND_W = 7
const HAND_H = 10
const LIE_PIP = 3
const LIE_PIP_GAP = 4
const LIE_PIPS_MAX = 5
const BADGE_X = 296
const BADGE_Y = 20
const BURST_COUNT = 24
const SHAKE_FORCE = 3
const SHAKE_SECONDS = 0.3
const DIM_ALPHA = 0.3
// Liseré du tapis et pioche à la place de l'annonce : la table n'est jamais vide entre deux coups (F5).
const FELT_INSET = 7
const FELT_ALPHA = 0.45
const DECK_LAYERS = 2
const DECK_STEP = 2
// Bandeau du verdict sous la carte retournée, en couleurs qu'aucun joueur ne porte (B5).
const VERDICT_W = 60
const VERDICT_H = 11

const STAR_SPRITE = [
  '....y....',
  '....y....',
  '...yyy...',
  'yyyyyyyyy',
  '.yyyyyyy.',
  '..yyyyy..',
  '..yy.yy..',
  '.yy...yy.',
  '.y.....y.',
]

const SKULL_SPRITE = [
  '..wwwww..',
  '.wwwwwww.',
  'wwwwwwwww',
  'wkkwwwkkw',
  'wkkwwwkkw',
  'wwwwkwwww',
  '.wwwwwww.',
  '..w.w.w..',
  '..wwwww..',
]

const CARD_SPRITES = [STAR_SPRITE, SKULL_SPRITE]

const BUTTON_SPRITE = ['.#####.', '#######', '#######', '#######', '#######', '#######', '.#####.']

// Écran privé (160 × 90, sans bandeau). NOTE 2026-11 : il ne porte que ce qui est secret ou ne concerne qu'un
// joueur : sa carte tant qu'elle n'est pas retournée, ses deux annonces possibles, son bulletin de vote.
// L'annonce, les bulletins reçus et le verdict sont publics : ils restent sur l'écran commun, les répéter ici
// ferait regarder deux écrans pour rien. Un titre et deux gros boutons au plus (N5).
const PHONE_TITLE_Y = 5
const PHONE_CARD_X = 8
const PHONE_CARD_Y = 16
const PHONE_CARD_W = 46
const PHONE_CARD_H = 66
const PHONE_CARD_SCALE = 4
// Annonce faite : la carte reste seule, au centre.
const PHONE_CARD_SOLO_X = 57
// Boutons empilés : les deux annonces à droite de la carte, les deux votes sur toute la largeur.
const PHONE_KEYS_X = 62
const PHONE_KEYS_W = 90
const PHONE_BALLOT_X = 8
const PHONE_BALLOT_W = 144
const PHONE_KEYS_Y = 16
const PHONE_KEY_H = 31
const PHONE_KEY_GAP = 4
const PHONE_LETTER_X = 3
const PHONE_LETTER_Y = 2
const PHONE_LABEL_DY = 9
const PHONE_WAIT_Y = 38

// NOTE 2026-11 : aucun son par vote (H2, 8 par seconde au plus) : sept votes presque simultanés le
// dépasseraient, et un son par joueur trahirait l'ordre des votes. Chaque vote vibre (C8) et se voit à sa place.
function initState(a) {
  return {
    // Carte secrète du joueur du tour tant qu'il ne l'a pas annoncée, -1 sinon (B2).
    hands: a.players.map(function () { return -1 }),
    // Annonce soumise au vote : { by, said, card }. La carte reste cachée tant qu'elle est là.
    claim: null,
    // Vote de chacun sur l'annonce en cours : NO_VOTE, BELIEVE ou DOUBT.
    votes: a.players.map(function () { return NO_VOTE }),
    // Dernière carte retournée : { by, said, card, votes, voters, fooled, age, late } ; late : chrono tombé, rien annoncé.
    reveal: null,
    // Mensonges dévoilés et annonces retournées par joueur : information publique, lue par le robot.
    liesSeen: a.players.map(function () { return 0 }),
    claimsSeen: a.players.map(function () { return 0 }),
    // Tiré une fois par manche : sans lui, les robots rejoueraient les mêmes choix à chaque partie.
    botSalt: a.rand(),
    nudge: 0,
    toldRoles: false,
    finale: false,
    lastCall: false,
  }
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

// Places autour de la table, à égale distance du centre, en partant du haut (B3).
function seatAngle(a, id) {
  return (2 * Math.PI * id) / Math.max(1, a.players.length)
}

function seatX(a, id) {
  return Math.round(TABLE_X + SEAT_RX * Math.sin(seatAngle(a, id)))
}

function seatY(a, id) {
  return Math.round(TABLE_Y - SEAT_RY * Math.cos(seatAngle(a, id)))
}

// Étape 1 : la carte est tirée au début du tour ; le joueur a tout son chrono pour la lire (N8).
function dealCard(s, a, p) {
  s.hands[p.id] = a.rand() < 0.5 ? STAR : SKULL
}

function startTurn(s, p, a) {
  dealCard(s, a, p)
  a.tell(p, 'REGARDE TA CARTE')
}

// Votent tous les joueurs présents, sauf l'annonceur.
function isVoter(s, a, p) {
  return s.claim !== null && p.id !== s.claim.by && a.connected(p)
}

function allVoted(s, a) {
  return a.players.every(function (p) { return !isVoter(s, a, p) || s.votes[p.id] !== NO_VOTE })
}

// L'annonce ouvre aussitôt le vote de tous les autres, en même temps (M13) ; l'écran dit VOTEZ (M14).
function announce(s, a, p, said) {
  s.claim = { by: p.id, said: said, card: s.hands[p.id] }
  s.hands[p.id] = -1
  s.votes = s.votes.map(function () { return NO_VOTE })
  a.together(VOTE_SECONDS)
  a.sfx('blip')
  a.players.forEach(function (q) { if (q.id !== p.id) a.tell(q, 'CROIRE OU DOUTER') })
}

function score(a, p, points) {
  a.addScore(p, points)
  a.popup(seatX(a, p.id), seatY(a, p.id) - POPUP_LIFT, '+' + points, p.color)
}

// Fin du vote (togetherEnd) : la carte est retournée. Chaque votant qui a vu juste marque ; l'annonceur
// marque s'il a trompé au moins la moitié des votants. Un point par votant trompé ferait d'un tour
// d'annonce de plus, en fin de manche, un avantage de plusieurs points à 8 joueurs.
function resolveVote(s, a) {
  const claim = s.claim
  if (!claim) return
  const lied = claim.said !== claim.card
  const factor = s.finale ? FINALE_FACTOR : 1
  let voters = 0
  let fooled = 0
  a.players.forEach(function (p) {
    if (p.id === claim.by || s.votes[p.id] === NO_VOTE) return
    voters++
    if ((s.votes[p.id] === DOUBT) === lied) score(a, p, VOTE_POINTS * factor)
    else fooled++
  })
  if (voters > 0 && fooled * 2 >= voters) score(a, a.players[claim.by], BLUFF_POINTS * factor)
  if (lied) s.liesSeen[claim.by]++
  s.claimsSeen[claim.by]++
  s.reveal = { by: claim.by, said: claim.said, card: claim.card, votes: s.votes.slice(), voters: voters, fooled: fooled, age: 0 }
  s.claim = null
  a.sfx('coin')
  a.burst(REVEAL_CX, CARD_CY, claim.card === STAR ? 'yellow' : 'white', BURST_COUNT)
  if (lied && fooled * 2 < voters) a.shake(SHAKE_FORCE, SHAKE_SECONDS)
}

// Chrono tombé avant l'annonce : la carte est montrée telle quelle, sans vote ni point (M6). Ouvrir le
// vote ici le ferait tomber sur le tour du joueur suivant, qui perdrait son annonce. NOTE 2026-11 : `late`
// dit à l'écran commun que personne n'a rien annoncé : sans lui, il écrirait « VERITE » sous une carte que
// son propriétaire n'a jamais annoncée.
function timeoutTurn(s, p, a) {
  const card = s.hands[p.id]
  if (card < 0) return
  s.hands[p.id] = -1
  s.reveal = { by: p.id, said: card, card: card, votes: s.votes.map(function () { return NO_VOTE }), voters: 0, fooled: 0, age: 0, late: true }
}

function pressedAny(a, p) {
  return KEY_ORDER.some(function (key) { return a.pressed(p, key) })
}

function readClaim(s, a, p) {
  if (s.hands[p.id] < 0) return
  const star = a.pressed(p, KEY_STAR)
  if (star || a.pressed(p, KEY_SKULL)) announce(s, a, p, star ? STAR : SKULL)
  else if (pressedAny(a, p)) s.nudge = NUDGE_SECONDS
}

// Le premier appui fixe le vote ; un appui de plus ne change rien et vibre (C8). L'annonceur, lui, attend.
function readVote(s, a, p) {
  if (!pressedAny(a, p)) return
  const believe = a.pressed(p, KEY_BELIEVE)
  if (!isVoter(s, a, p) || !(believe || a.pressed(p, KEY_DOUBT))) {
    s.nudge = NUDGE_SECONDS
    return
  }
  if (s.votes[p.id] === NO_VOTE) s.votes[p.id] = believe ? BELIEVE : DOUBT
  a.rumble(p, VOTE_RUMBLE_MS)
}

// Dernier tiers : les points doublent (D6) ; dix dernières secondes : la table clignote (D7).
function watchClock(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    a.sfx('power')
    a.popup(a.W / 2, TABLE_Y, 'POINTS X2', 'white')
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) {
    s.lastCall = true
    a.sfx('blip')
  }
}

function updateRound(s, a) {
  s.nudge = Math.max(0, s.nudge - a.dt)
  if (s.reveal) s.reveal.age += a.dt
  if (!s.toldRoles) {
    s.toldRoles = true
    a.players.forEach(function (p) { a.tell(p, 'REGARDE TON ECRAN') })
  }
  watchClock(s, a)
  if (a.turn.together) {
    a.players.forEach(function (p) { readVote(s, a, p) })
    if (allVoted(s, a)) a.endTurn(REVEAL_WAIT)
    return
  }
  const p = a.turn.player
  if (p && !a.turn.resolving) readClaim(s, a, p)
}

// Bord de table bleu néon ; dans les dix dernières secondes il clignote à 2 Hz entre le bleu et le
// blanc, deux couleurs qu'aucun joueur ne porte (D7, F14, B5).
function rimColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * BLINK_HZ) % 2 !== 0) return 'blue'
  return 'white'
}

function ellipse(cx, cy, rx, ry) {
  const points = []
  for (let i = 0; i < TABLE_POINTS; i++) {
    const angle = (2 * Math.PI * i) / TABLE_POINTS
    points.push([Math.round(cx + rx * Math.cos(angle)), Math.round(cy + ry * Math.sin(angle))])
  }
  return points
}

function drawTable(g, a) {
  g.glow(true)
  g.poly(ellipse(TABLE_X, TABLE_Y, TABLE_RX + RIM, TABLE_RY + RIM), rimColor(a))
  g.glow(false)
  g.poly(ellipse(TABLE_X, TABLE_Y, TABLE_RX, TABLE_RY), 'panel')
  const felt = ellipse(TABLE_X, TABLE_Y, TABLE_RX - FELT_INSET, TABLE_RY - FELT_INSET)
  g.alpha(FELT_ALPHA)
  felt.forEach(function (point, i) {
    const next = felt[(i + 1) % felt.length]
    g.line(point[0], point[1], next[0], next[1], 'blue')
  })
  g.alpha(1)
}

// Dos de carte, cadre à la couleur de l'annonceur : rien ne laisse deviner la face (N4).
function drawCardBack(g, cx, color) {
  const x = Math.round(cx - CARD_W / 2)
  const y = Math.round(CARD_CY - CARD_H / 2)
  g.rect(x, y, CARD_W, CARD_H, 'bg')
  g.frame(x, y, CARD_W, CARD_H, color)
  g.frame(x + 3, y + 3, CARD_W - 6, CARD_H - 6, 'blue')
  g.line(x + 3, y + 3, x + CARD_W - 4, y + CARD_H - 4, 'blue')
  g.line(x + CARD_W - 4, y + 3, x + 3, y + CARD_H - 4, 'blue')
}

// Sans annonce en attente, la pioche occupe sa place, en gris : on ne la prend pas pour une annonce (B5). Pendant
// que le joueur du tour choisit, les deux annonces possibles se lisent dessous, pour tous (le choix lui-même, lui,
// reste caché jusqu'à l'annonce).
function drawDeck(s, g, a) {
  const x = Math.round(CLAIM_CX - CARD_W / 2)
  const y = Math.round(CARD_CY - CARD_H / 2)
  for (let i = DECK_LAYERS; i > 0; i--) g.frame(x + i * DECK_STEP, y - i * DECK_STEP, CARD_W, CARD_H, 'gray')
  drawCardBack(g, CLAIM_CX, 'gray')
  if (announcing(s, a)) drawHints(s, g, CLAIM_KEYS)
}

// Retournement : la carte s'amincit sur son dos puis s'élargit sur sa face (F11).
function drawRevealCard(s, g) {
  const r = s.reveal
  const k = Math.min(1, r.age / FLIP_SECONDS)
  const width = Math.max(2, Math.round(CARD_W * Math.abs(1 - 2 * k)))
  const x = Math.round(REVEAL_CX - width / 2)
  const y = Math.round(CARD_CY - CARD_H / 2)
  if (k < 0.5) {
    g.rect(x, y, width, CARD_H, 'blue')
    return
  }
  g.rect(x, y, width, CARD_H, 'bg')
  g.frame(x, y, width, CARD_H, r.card === STAR ? 'yellow' : 'white')
  if (k < 1) return
  const sprite = CARD_SPRITES[r.card]
  const size = sprite.length * CARD_SCALE
  g.sprite(sprite, Math.round(REVEAL_CX - size / 2), Math.round(CARD_CY - size / 2), { scale: CARD_SCALE })
}

// Au-dessus de la carte retournée, l'annonce ; dessous, le verdict en un mot (G3) sur un bandeau net. Sans
// annonce (chrono tombé), « TROP TARD » prend la place du mot et il n'y a pas de verdict.
function drawReveal(s, g, a) {
  const r = s.reveal
  if (!r) return
  drawRevealCard(s, g)
  g.text(r.late ? 'TROP TARD' : CARD_WORDS[r.said], REVEAL_CX, WORD_Y, a.players[r.by].color, { align: 'center' })
  if (r.age < FLIP_SECONDS || r.late) return
  const lied = r.said !== r.card
  g.glow(r.age <= VERDICT_SECONDS)
  g.rect(REVEAL_CX - VERDICT_W / 2, HINT_Y - 2, VERDICT_W, VERDICT_H, lied ? 'white' : 'blue')
  g.glow(false)
  g.text(lied ? 'MENSONGE' : 'VERITE', REVEAL_CX, HINT_Y, lied ? 'bg' : 'white', { align: 'center' })
}

function drawHint(g, y, key) {
  const x = CLAIM_CX - HINT_ICON_GAP - 12
  g.sprite(BUTTON_SPRITE, x, y, { color: KEY_COLORS[key] })
  g.text(KEY_WORDS[key], x + HINT_ICON_GAP, y, 'white')
}

// Rappel des deux boutons qui servent maintenant, sous les cartes (M7) : tout le monde voit ce que le joueur du
// tour, puis les votants, peuvent faire. Un cadre blanc dit qu'un bouton sans effet vient d'être pressé.
function drawHints(s, g, keys) {
  keys.forEach(function (key, i) { drawHint(g, HINT_Y + i * HINT_ROW, key) })
  if (s.nudge > 0) g.frame(CLAIM_CX - 26, HINT_Y - 3, 52, HINT_ROW + 12, 'white')
}

// L'annonce soumise au vote : dos de carte, mot annoncé, VOTEZ entre les deux cartes (M14), rappel de C et D.
function drawClaim(s, g, a) {
  const c = s.claim
  const color = a.players[c.by].color
  drawCardBack(g, CLAIM_CX, color)
  g.text(CARD_WORDS[c.said] + ' ?', CLAIM_CX, WORD_Y, color, { align: 'center' })
  if (!a.turn.together) return
  g.text('VOTEZ', TABLE_X, VOTE_Y, 'white', { align: 'center' })
  drawHints(s, g, BALLOT_KEYS)
}

// Carte tenue, avant puis après l'annonce : un petit dos de carte à côté de l'avatar, jamais sa face (N4).
function drawHand(g, x, y, color) {
  const left = x + HAND_DX - Math.round(HAND_W / 2)
  const cardY = y - Math.round(HAND_H / 2)
  g.rect(left, cardY, HAND_W, HAND_H, 'blue')
  g.frame(left, cardY, HAND_W, HAND_H, color)
}

// Un point blanc par mensonge dévoilé, au-dessus de l'avatar : la réputation se voit (et le robot la lit).
function drawLiePips(s, g, p, x, y) {
  const count = Math.min(LIE_PIPS_MAX, s.liesSeen[p.id])
  const left = x - Math.round(((count - 1) * LIE_PIP_GAP + LIE_PIP) / 2)
  for (let i = 0; i < count; i++) g.rect(left + i * LIE_PIP_GAP, y - TAG_GAP, LIE_PIP, LIE_PIP, 'white')
}

// À côté de l'avatar, pendant le vote : un bulletin blanc pour qui a voté, sans dire quoi (le vote reste
// secret jusqu'au retournement) ; ensuite, le bouton choisi, cadré de blanc s'il a vu juste (C8, B6).
function drawVoteMark(s, g, a, p, x, y) {
  const left = x + HAND_DX - Math.round(HAND_W / 2)
  const cardY = y - Math.round(HAND_H / 2)
  if (a.turn.together) {
    if (s.votes[p.id] !== NO_VOTE) g.rect(left, cardY, HAND_W, HAND_H, 'white')
    return
  }
  const r = s.reveal
  if (!r || r.votes[p.id] === NO_VOTE) return
  g.sprite(BUTTON_SPRITE, left, cardY + 1, { color: KEY_COLORS[r.votes[p.id] === BELIEVE ? KEY_BELIEVE : KEY_DOUBT] })
  if ((r.votes[p.id] === DOUBT) === (r.said !== r.card)) g.frame(left - 1, cardY, HAND_W + 2, HAND_H, 'white')
}

// Qui doit encore jouer : le joueur du tour, puis pendant le vote chaque votant qui n'a pas voté (M7).
function waitingFor(s, a, p) {
  if (a.turn.together) return isVoter(s, a, p) && s.votes[p.id] === NO_VOTE
  return a.isTurn(p)
}

// L'annonceur garde sa carte face cachée près de lui, de la distribution au retournement. NOTE 2026-11 : pendant le
// vote, les votants sont cerclés mais pas lui, et seule la teinte du cadre au centre disait qui avait parlé ; à 8
// joueurs, le vert vif et le vert menthe se ressemblent (B6, Q2). On ne garde de ownCard que le fait qu'une carte
// existe, jamais sa face (N4).
function holdsCard(s, p) {
  return ownCard(s, p) >= 0
}

// Chaque joueur à sa place, à sa couleur (B4) ; qui doit jouer est cerclé à sa couleur.
function drawSeat(s, g, a, p) {
  const x = seatX(a, p.id)
  const y = seatY(a, p.id)
  g.alpha(a.connected(p) ? 1 : DIM_ALPHA)
  if (waitingFor(s, a, p)) {
    g.glow(true)
    g.ring(x, y, TURN_RING, p.color)
    g.glow(false)
  }
  g.avatar(p, x, y, AVATAR_SIZE)
  if (holdsCard(s, p)) drawHand(g, x, y, p.color)
  else drawVoteMark(s, g, a, p, x, y)
  drawLiePips(s, g, p, x, y)
  g.tag(p, a.clamp(x, EDGE_MARGIN + TAG_HALF_MAX, a.W - EDGE_MARGIN - TAG_HALF_MAX), y + TAG_GAP)
  g.alpha(1)
}

// Le nom du lieu est affiché tel quel : la logique du jeu n'en dépend pas (J4).
function drawVenue(g, a) {
  const text = String(a.opt.venue).slice(0, VENUE_MAX)
  if (text.length > 0) g.text(text, a.W / 2, VENUE_Y, 'white', { align: 'center' })
}

function drawBadge(s, g) {
  if (!s.finale) return
  g.glow(true)
  g.text('X2', BADGE_X, BADGE_Y, 'yellow', { size: 2, align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawTable(g, a)
  drawReveal(s, g, a)
  if (s.claim) drawClaim(s, g, a)
  else drawDeck(s, g, a)
  a.players.forEach(function (p) { drawSeat(s, g, a, p) })
  drawVenue(g, a)
  drawBadge(s, g)
}

// Carte que le joueur p a le droit de voir : celle qu'il tient, ou celle qu'il vient d'annoncer.
function ownCard(s, p) {
  if (s.hands[p.id] >= 0) return s.hands[p.id]
  return s.claim && s.claim.by === p.id ? s.claim.card : -1
}

// L'annonce reste à faire : le joueur du tour tient sa carte, face cachée, et n'a pas encore parlé. Savoir qu'il
// la tient n'apprend rien (le dos de la carte est déjà à côté de son avatar) ; la lire, si (N4).
function announcing(s, a) {
  const p = a.turn.player
  return p !== null && !a.turn.resolving && s.hands[p.id] >= 0
}

// Les deux annonces, pour l'annonceur seul : c'est le choix qu'il fait en regardant sa carte. Le votant, lui,
// n'a besoin de rien de plus que son bulletin (drawPhoneBallot).
function claimKeys(s, p, a) {
  return announcing(s, a) && a.turn.player.id === p.id ? CLAIM_KEYS : []
}

// La carte secrète, dans un cadre à la couleur de sa face ; x la place à gauche ou, seule, au centre.
function drawPhoneCard(g, card, x) {
  g.rect(x, PHONE_CARD_Y, PHONE_CARD_W, PHONE_CARD_H, 'bg')
  g.frame(x, PHONE_CARD_Y, PHONE_CARD_W, PHONE_CARD_H, card === STAR ? 'yellow' : 'white')
  const sprite = CARD_SPRITES[card]
  const size = sprite.length * PHONE_CARD_SCALE
  const left = x + Math.round((PHONE_CARD_W - size) / 2)
  g.sprite(sprite, left, PHONE_CARD_Y + Math.round((PHONE_CARD_H - size) / 2), { scale: PHONE_CARD_SCALE })
}

function phoneKeyY(row) {
  return PHONE_KEYS_Y + row * (PHONE_KEY_H + PHONE_KEY_GAP)
}

// Un bouton : sa couleur et son mot en gros, sa lettre en coin (la manette porte A, B, C, D et aucun mot, et
// aucune règle ne tient à une teinte seule, Q2). Éteint s'il ne sert pas ; cadré de blanc s'il porte le choix fait.
function drawPhoneKey(g, x, y, w, key, lit, picked) {
  g.alpha(lit ? 1 : DIM_ALPHA)
  g.rect(x, y, w, PHONE_KEY_H, KEY_COLORS[key])
  g.text(key, x + PHONE_LETTER_X, y + PHONE_LETTER_Y, 'bg')
  g.text(KEY_WORDS[key], x + w / 2, y + PHONE_LABEL_DY, 'bg', { size: 2, align: 'center' })
  g.alpha(1)
  if (picked) g.frame(x - 1, y - 1, w + 2, PHONE_KEY_H + 2, 'white')
}

// Annonceur : sa carte secrète et, tant qu'il n'a pas parlé, ses deux annonces ; ensuite la carte seule, au
// centre, jusqu'à son retournement.
function drawPhoneClaimant(s, g, p, a, card) {
  const keys = claimKeys(s, p, a)
  g.text('TA CARTE', PHONE_CARD_X, PHONE_TITLE_Y, 'white')
  drawPhoneCard(g, card, keys.length > 0 ? PHONE_CARD_X : PHONE_CARD_SOLO_X)
  keys.forEach(function (key, i) { drawPhoneKey(g, PHONE_KEYS_X, phoneKeyY(i), PHONE_KEYS_W, key, true, false) })
}

// Votant : son bulletin, secret jusqu'au retournement. Les deux choix sont allumés tant qu'il n'a pas voté ;
// ensuite, seul le sien reste allumé, cadré de blanc.
function drawPhoneBallot(s, g, p) {
  const vote = s.votes[p.id]
  const picked = vote === NO_VOTE ? '' : (vote === BELIEVE ? KEY_BELIEVE : KEY_DOUBT)
  g.text('TON VOTE', PHONE_CARD_X, PHONE_TITLE_Y, 'white')
  BALLOT_KEYS.forEach(function (key, i) {
    drawPhoneKey(g, PHONE_BALLOT_X, phoneKeyY(i), PHONE_BALLOT_W, key, picked === '' || picked === key, picked === key)
  })
}

// Écran privé : la carte de l'annonceur, le bulletin du votant, sinon rien à lire. Rien n'y bouge entre deux
// événements (N6) ; draw, lui, ne montre jamais cette carte avant qu'elle soit retournée (N4).
function drawPhone(s, g, p, a) {
  g.clear('panel')
  g.frame(0, 0, a.PW, a.PH, p.color)
  const card = ownCard(s, p)
  if (card >= 0) drawPhoneClaimant(s, g, p, a, card)
  else if (isVoter(s, a, p)) drawPhoneBallot(s, g, p)
  else g.text('ATTENDS', a.PW / 2, PHONE_WAIT_Y, 'gray', { size: 2, align: 'center' })
}

// Pseudo-hasard pur (tour, joueur, sel de la manche) : un robot ne modifie pas s et ne consomme pas le
// hasard du jeu.
function botNoise(s, a, p, salt) {
  const noise = Math.sin(a.turn.number * HASH_MUL_TURN + p.id * HASH_MUL_ID + s.botSalt * HASH_MUL_SALT + salt) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Le robot doute selon la part de mensonges que l'annonceur a montrée jusqu'ici, lissée et bornée.
function botDoubtChance(s, by) {
  const rate = (s.liesSeen[by] + 1) / (s.claimsSeen[by] + 2)
  return Math.min(BOT_DOUBT_MAX, Math.max(BOT_DOUBT_MIN, rate))
}

// Le robot ne lit que ce que son joueur verrait (N9) : l'annonce, les cartes déjà retournées, son vote, sa carte.
function botInput(s, p, a) {
  const input = { a: false, b: false, c: false, d: false }
  const elapsed = a.turn.seconds - a.turn.timeLeft
  if (elapsed < BOT_THINK_MIN + botNoise(s, a, p, SALT_THINK) * BOT_THINK_SPREAD) return input
  const roll = botNoise(s, a, p, SALT_CHOICE)
  if (a.turn.together) {
    if (isVoter(s, a, p) && s.votes[p.id] === NO_VOTE) input[roll < botDoubtChance(s, s.claim.by) ? KEY_DOUBT : KEY_BELIEVE] = true
    return input
  }
  const card = s.hands[p.id]
  if (card < 0) return input
  const lie = roll < BOT_LIE_CHANCE
  const said = lie ? (card === STAR ? SKULL : STAR) : card
  input[said === STAR ? KEY_STAR : KEY_SKULL] = true
  return input
}

Arcadian.game({
  title: 'Menteur Néon',
  tagline: 'Annonce ta carte secrète, mens ou démasque les menteurs',
  players: { min: 3, max: 8 },
  controls: 'abcd',
  duration: 180,
  genre: ['bluff', 'strategie'],
  tags: ['cartes', 'mensonge', 'deduction'],
  mode: 'mixed',
  turn: { seconds: 10 },
  // NOTE 2026-11 : fiche affichée entre deux jeux (SPEC §18). Un bouton garde un seul rôle toute la manche (C4) :
  // A et B ne servent qu'à l'annonceur, C et D qu'aux votants, d'où quatre légendes fixes.
  howto: {
    aim: 'Gagne des points en votant juste ou en trompant les autres',
    pad: { a: 'Annoncer étoile', b: 'Annoncer crâne', c: 'Croire', d: 'Douter' },
    tips: [
      'Trompe au moins la moitié des votants : 2 points',
      'Les points blancs sont des mensonges démasqués : méfie-toi',
    ],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'ARCADIAN' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  turnStart: startTurn,
  timeout: timeoutTurn,
  togetherEnd: resolveVote,
  bot: botInput,
  phone: drawPhone,
})
