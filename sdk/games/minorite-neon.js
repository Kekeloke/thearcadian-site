// Minorité Néon : jeu officiel Arcadian, exemple de référence pour le Studio (rythme mixte et écran privé).
//
// Rôle : une manche enchaîne des rondes. Chacun à son tour annonce une couleur (A, B, C, D ; une de
//   moins que de joueurs à 3 ou 4), vraie intention ou bluff ; puis tous choisissent en même temps,
//   en secret sur leur téléphone, la couleur qu'ils jouent vraiment. Révélation : seul sur sa couleur
//   3 points, dans le plus petit groupe 1 point, personne si tous les groupes sont égaux ; qui a tenu
//   son annonce et marque gagne 1 point de plus. Au-delà de 5 joueurs, quatre annoncent par ronde.
// Contrat : sdk/SPEC.md, rythme mixte (§12, a.together, M13, M14) et écran privé (§13, N11). Une ronde :
//   1. tours d'annonce : une couleur ouverte, puis a.endTurn(ANNOUNCE_WAIT) ;
//   2. au tour qui suit la dernière annonce, a.together(CHOOSE_SECONDS) : chacun choisit en secret,
//      a.endTurn() dès que tous ont choisi ;
//   3. togetherEnd : révélation et points ; la ronde suivante part du joueur suivant.
// Invariants : un bouton garde une seule couleur toute la manche (C4) ; un choix secret n'apparaît
//   sur l'écran commun qu'à la révélation (N4) ; l'écran privé ne montre que ce choix verrouillé, les
//   annonces se jouent à tour de rôle et restent publiques (N11) ; le robot ne lit que les annonces
//   publiques et ses propres choix (N9) ; le pseudo reste sous chaque avatar (B6) ; draw et phone ne
//   modifient jamais s.
// Testé par : node sdk/validator/cli.js sdk/games/minorite-neon.js ; npm test (jeux officiels) ;
//   node scripts/make-shots.js minorite-neon (aperçus du catalogue).

// Les quatre couleurs du jeu sont celles des quatre boutons de la manette, dans le même ordre (C4).
const KEYS = ['a', 'b', 'c', 'd']
const LETTERS = ['A', 'B', 'C', 'D']
const COLORS = ['pink', 'cyan', 'green', 'yellow']
const NONE = -1

// Durées : l'annonce reste seule à l'écran 0,6 s (M8) ; le choix secret dure 8 s au plus (M13).
const ANNOUNCE_WAIT = 0.6
const CHOOSE_SECONDS = 8
const REVEAL_MOVE = 0.7
const REVEAL_SECONDS = 4

// Points : fréquents (E4) et doublés dans le dernier tiers pour laisser revenir un joueur en retard (D6, E6).
const POINTS_ALONE = 3
const POINTS_MINORITY = 1
const POINTS_HONEST = 1
const FINALE_FACTOR = 2
const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const BLINK_HZ = 2

// Robot : réfléchit 1 à 2,5 s ; annonce une couleur au hasard une fois sur deux, sinon la moins
// annoncée ; puis tient parole une fois sur deux, sinon change pour la couleur que les autres ont le
// moins annoncée. NOTE 2026-11 : un robot qui tenait parole et allait vers la couleur la moins
// annoncée finissait réparti à parts égales avec les autres robots : à 8, il ne trahissait jamais.
const BOT_THINK_MIN = 1
const BOT_THINK_SPREAD = 1.5
const BOT_FOLLOW_CHANCE = 1 / 2
const BOT_WILD_CHANCE = 1 / 2
const SALT_WILD = 0.19
const HASH_MUL_TURN = 12.9898
const HASH_MUL_ID = 78.233
const HASH_MUL_ROUND = 37.719
const HASH_SCALE = 43758.5453
const SALT_THINK = 0.31
const SALT_CHOICE = 0.77
const SALT_COLOR = 0.53

// Écran commun (zone utile y >= 14) : bandeau de phase en haut, quatre couloirs de couleur, puis
// les sièges sur une rangée (4 joueurs au plus) ou deux.
const TOP_Y = 18
const VENUE_Y = 22
const VENUE_MAX = 16
const BADGE_X = 302
const LANE_X0 = 5
const LANE_STEP = 79
const LANE_W = 74
const LANE_Y = 36
const LANE_H = 72
const LANE_ALPHA = 0.5
const LETTER_Y = 40
const COUNT_Y = 62
const SLOT_DX = 13
const SLOT_Y0 = 62
const SLOT_DY = 12
const SLOT_ROWS = 4
const TOKEN_SIZE = 10
const VERDICT_Y = 111
const SEAT_STEP = 80
const ONE_ROW_MAX = 4
const ONE_ROW_Y = 140
const TWO_ROWS_Y = [130, 158]
const AVATAR_SIZE = 12
const TURN_RING = 9
const TAG_GAP = 10
const BUBBLE_DX = 10
const BUBBLE_SIZE = 11
const DIM_ALPHA = 0.3

function initState(a) {
  return {
    // 'announce' : les tours d'annonce ; 'choose' : la phase tous ensemble du choix secret.
    step: 'announce',
    // Annonce publique de chaque joueur pour la ronde en cours, NONE sinon (B2).
    said: a.players.map(function () { return NONE }),
    // Choix secret de chaque joueur, NONE tant qu'il n'a pas choisi : jamais lu par draw avant la révélation (N4).
    pick: a.players.map(function () { return NONE }),
    // Dernière révélation : { said, pick, gain, age }, ou null avant la première.
    last: null,
    round: 1,
    finale: false,
    lastCall: false,
  }
}

// Effets : popup à droite de la bulle d'annonce, gerbe sur les couloirs gagnants, petite vibration au choix secret.
// NOTE 2026-11 : le popup montait de 14 px au-dessus de l'avatar : à 6 et 8 joueurs il traversait le pseudo de la
// rangée du dessus (B6), et le « +4 » d'un gagnant recouvrait « SEUL ! » ou « MINORITE ». Il part maintenant à
// 36 px à droite du siège, hors des pseudos de 8 lettres (24 px) et de la bulle (21 px), à la hauteur du pseudo :
// montant de 14 px, il finit à 7 px au-dessus du siège, sous les verdicts (bas à y = 118).
const POPUP_DX = 36
const POPUP_DY = 7
// « POINTS X2 » part du bas des couloirs : plus haut, à 3 joueurs il frôlait « FERME » du couloir C.
const X2_POPUP_Y = LANE_Y + LANE_H - 14
const BURST_COUNT = 16
const PICK_RUMBLE_MS = 60

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

// Sièges : une rangée jusqu'à 4 joueurs, sinon deux, la première prenant la moitié arrondie (B3, B10).
function firstRowSize(a) {
  const n = a.players.length
  return n <= ONE_ROW_MAX ? n : Math.ceil(n / 2)
}

function seatX(a, id) {
  const first = firstRowSize(a)
  const inFirst = id < first
  const count = inFirst ? first : a.players.length - first
  const k = inFirst ? id : id - first
  return Math.round(a.W / 2 + (k - (count - 1) / 2) * SEAT_STEP)
}

function seatY(a, id) {
  if (a.players.length <= ONE_ROW_MAX) return ONE_ROW_Y
  return TWO_ROWS_Y[id < firstRowSize(a) ? 0 : 1]
}

// Popup d'un siège : à droite de la bulle d'annonce, jamais au-dessus de l'avatar (POPUP_DX).
function seatPopup(a, id, text, color) {
  a.popup(seatX(a, id) + POPUP_DX, seatY(a, id) + POPUP_DY, text, color)
}

function laneCenter(color) {
  return LANE_X0 + color * LANE_STEP + LANE_W / 2
}

// Un absent ne bloque rien (B7) : une étape finit quand tous les joueurs présents ont joué.
function allDone(list, a) {
  return a.players.every(function (p) { return !a.connected(p) || list[p.id] !== NONE })
}

function countColors(list) {
  const counts = [0, 0, 0, 0]
  list.forEach(function (color) { if (color !== NONE) counts[color]++ })
  return counts
}

// NOTE 2026-11 : une couleur de moins que de joueurs, quatre au plus (2 à 3 joueurs, 3 à 4). Avec
// quatre couleurs pour trois joueurs, chacun pouvait rester seul : tout le monde marquait pareil, ou
// personne. Il faut qu'au moins deux joueurs se retrouvent ensemble pour qu'une minorité existe (B9).
function openColors(a) {
  return a.clamp(a.players.length - 1, 2, KEYS.length)
}

// Couleur ouverte la moins présente dans la liste ; les égalités se départagent en partant de start.
function leastColor(list, start, a) {
  const counts = countColors(list)
  const open = openColors(a)
  let best = start % open
  for (let i = 1; i < open; i++) {
    const color = (start + i) % open
    if (counts[color] < counts[best]) best = color
  }
  return best
}

// Appui sur une couleur fermée : il est refusé, mais il est senti et entendu tout de suite (C8).
function pressedColor(a, p) {
  for (let i = 0; i < KEYS.length; i++) {
    if (!a.pressed(p, KEYS[i])) continue
    if (i < openColors(a)) return i
    a.rumble(p, PICK_RUMBLE_MS)
  }
  return NONE
}

// Une minorité suppose un groupe plus gros qu'elle : seul sur sa couleur, ou dans le plus petit groupe.
// NOTE 2026-11 : si tous les groupes ont la même taille (chacun seul à 3 joueurs, deux par couleur à 8),
// personne ne marque. Avant, tout le monde marquait pareil : la moitié des rondes ne départageait
// personne et une manche de robots sur trois finissait à égalité parfaite.
function baseGain(counts, color) {
  const used = counts.filter(function (n) { return n > 0 })
  if (color === NONE || used.length < 2) return 0
  const smallest = used.reduce(function (m, n) { return Math.min(m, n) }, Infinity)
  const largest = used.reduce(function (m, n) { return Math.max(m, n) }, 0)
  if (smallest === largest || counts[color] !== smallest) return 0
  return counts[color] === 1 ? POINTS_ALONE : POINTS_MINORITY
}

// Révélation : qui n'a pas choisi joue ce qu'il a annoncé, un joueur inerte ne bloque rien (M4, M6).
function resolveRound(s, a) {
  const pick = s.pick.map(function (color, id) { return color === NONE ? s.said[id] : color })
  const counts = countColors(pick)
  const factor = s.finale ? FINALE_FACTOR : 1
  const gain = pick.map(function (color, id) {
    const base = baseGain(counts, color)
    return (base > 0 && color === s.said[id] ? base + POINTS_HONEST : base) * factor
  })
  a.players.forEach(function (p) {
    if (gain[p.id] <= 0) return
    a.addScore(p, gain[p.id])
    seatPopup(a, p.id, '+' + gain[p.id], p.color)
  })
  counts.forEach(function (n, color) {
    if (baseGain(counts, color) > 0) a.burst(laneCenter(color), LANE_Y + LANE_H / 2, COLORS[color], BURST_COUNT)
  })
  s.last = { said: s.said.slice(), pick: pick, gain: gain, age: 0 }
  s.said = s.said.map(function () { return NONE })
  s.pick = s.pick.map(function () { return NONE })
  s.step = 'announce'
  s.round++
  a.sfx(gain.some(function (n) { return n > 0 }) ? 'coin' : 'bounce')
}

// NOTE 2026-11 : l'attente passée à a.endTurn qui clôt la phase devient la résolution (PROTOCOL 10.2) :
// la révélation a ces 1,5 s pour elle seule (M8) avant la première annonce de la ronde suivante.
const REVEAL_WAIT = 1.5

// NOTE 2026-11 : à plus de 5 joueurs, quatre annonces par ronde, pas une par joueur : à 8, attendre
// sept annonces donnait des rondes de 25 s et un premier point après 20 s (E4). La ronde suivante
// repart cinq sièges plus loin (4 annonces et le tour qui ouvre le choix) : à 6, 7 ou 8 joueurs, cinq
// et l'effectif n'ont aucun diviseur commun : tous annoncent tour à tour, à deux annonces près par manche.
const ANNOUNCE_MAX = 4
const ALL_ANNOUNCE_UP_TO = 5

function announcesDone(s, a) {
  if (allDone(s.said, a)) return true
  const said = s.said.filter(function (color) { return color !== NONE }).length
  return a.players.length > ALL_ANNOUNCE_UP_TO && said >= ANNOUNCE_MAX
}

// Début d'un tour d'annonce : le joueur sait quoi faire (C5).
function startTurn(s, p, a) {
  if (s.step === 'announce' && s.said[p.id] === NONE && !announcesDone(s, a)) a.tell(p, 'ANNONCE UNE COULEUR')
}

function announce(s, a, p, color) {
  s.said[p.id] = color
  a.sfx('blip')
  seatPopup(a, p.id, LETTERS[color], COLORS[color])
}

// Tour d'annonce : A, B, C ou D, intention vraie ou bluff ; l'annonce reste seule à l'écran un instant (M8).
function readAnnounce(s, a, p) {
  const color = pressedColor(a, p)
  if (color === NONE) return
  announce(s, a, p, color)
  a.endTurn(ANNOUNCE_WAIT)
}

// Tout le monde a annoncé : le choix secret s'ouvre pour tous (M13), dit à l'écran et sur chaque téléphone (M14).
function openChoice(s, a) {
  s.step = 'choose'
  a.together(CHOOSE_SECONDS)
  a.sfx('power')
  a.players.forEach(function (p) { a.tell(p, 'CHOISIS EN SECRET') })
}

// Le premier appui fixe la vraie couleur ; un appui de plus ne change rien et vibre (C8). Aucun son :
// huit choix presque simultanés dépasseraient H2, et un son par joueur trahirait l'ordre des choix.
function readPick(s, a, p) {
  const color = pressedColor(a, p)
  if (color === NONE) return
  if (s.pick[p.id] === NONE) s.pick[p.id] = color
  a.rumble(p, PICK_RUMBLE_MS)
}

function updatePhase(s, a) {
  a.players.forEach(function (p) { readPick(s, a, p) })
  if (allDone(s.pick, a)) a.endTurn(REVEAL_WAIT)
}

// Chrono tombé pendant une annonce : la couleur la moins annoncée, un coup raisonnable (M6).
function timeoutTurn(s, p, a) {
  if (s.step === 'announce' && s.said[p.id] === NONE) announce(s, a, p, leastColor(s.said, p.id, a))
}

// Dernier tiers : les points doublent (D6) ; dix dernières secondes : le cadre clignote (D7).
function watchClock(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    a.sfx('power')
    a.popup(a.W / 2, X2_POPUP_Y, 'POINTS X2', 'white')
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) {
    s.lastCall = true
    a.sfx('blip')
  }
}

function updateRound(s, a) {
  if (s.last) s.last.age += a.dt
  watchClock(s, a)
  if (a.turn.together) {
    updatePhase(s, a)
    return
  }
  const p = a.turn.player
  if (!p || a.turn.resolving || s.step !== 'announce') return
  // Au tour qui suit la dernière annonce, la phase s'ouvre : la ronde suivante part du joueur d'après.
  if (announcesDone(s, a)) openChoice(s, a)
  else readAnnounce(s, a, p)
}

const CHECK_SPRITE = ['......w', '.....ww', 'w...ww.', 'ww.ww..', '.www...', '..w....']

// Cadre bleu néon des couloirs ; dans les dix dernières secondes, il clignote à 2 Hz entre le bleu
// et le blanc, deux couleurs qu'aucun joueur ne porte (D7, F14, B5).
function rimColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * BLINK_HZ) % 2 !== 0) return 'blue'
  return 'white'
}

function revealing(s) {
  return Boolean(s.last) && s.last.age < REVEAL_SECONDS
}

// Couloir d'une couleur, à la couleur de son bouton ; il s'allume quand sa couleur rapporte des points.
// À 3 ou 4 joueurs, un couloir fermé reste à sa place, gris et barré, pour que les boutons ne bougent pas (C4).
function drawLane(g, color, lit, closed) {
  const x = LANE_X0 + color * LANE_STEP
  g.rect(x, LANE_Y, LANE_W, LANE_H, 'panel')
  if (closed) {
    g.alpha(DIM_ALPHA)
    g.frame(x, LANE_Y, LANE_W, LANE_H, 'gray')
    g.text(LETTERS[color], laneCenter(color), LETTER_Y, 'gray', { size: 2, align: 'center' })
    g.alpha(1)
    g.text('FERME', laneCenter(color), COUNT_Y, 'gray', { align: 'center' })
    return
  }
  g.alpha(lit ? 1 : LANE_ALPHA)
  g.glow(lit)
  g.frame(x, LANE_Y, LANE_W, LANE_H, COLORS[color])
  g.glow(false)
  g.alpha(1)
  g.text(LETTERS[color], laneCenter(color), LETTER_Y, COLORS[color], { size: 2, align: 'center' })
}

// Pendant les annonces et le choix, chaque couloir montre combien l'ont annoncé : c'est tout le bluff.
function drawAnnounceCounts(s, g) {
  countColors(s.said).forEach(function (n, color) {
    if (n > 0) g.text(String(n), laneCenter(color), COUNT_Y, COLORS[color], { size: 3, align: 'center' })
  })
}

// Place d'un joueur dans le couloir de son choix : deux colonnes de quatre, au centre s'il est seul.
function slotOf(pick, id) {
  const color = pick[id]
  let rank = 0
  for (let i = 0; i < id; i++) if (pick[i] === color) rank++
  const alone = countColors(pick)[color] === 1
  const dx = alone ? 0 : (rank % 2 === 0 ? -SLOT_DX : SLOT_DX)
  return { x: laneCenter(color) + dx, y: SLOT_Y0 + (Math.floor(rank / 2) % SLOT_ROWS) * SLOT_DY }
}

// Révélation : chaque avatar glisse de son siège jusqu'au couloir qu'il a vraiment choisi (F11).
function drawTokens(s, g, a) {
  const k = Math.min(1, s.last.age / REVEAL_MOVE)
  a.players.forEach(function (p) {
    if (s.last.pick[p.id] === NONE) return
    const slot = slotOf(s.last.pick, p.id)
    const x = Math.round(a.lerp(seatX(a, p.id), slot.x, k))
    const y = Math.round(a.lerp(seatY(a, p.id), slot.y, k))
    g.avatar(p, x, y, TOKEN_SIZE)
  })
}

// Sous chaque couloir gagnant, le verdict en trois mots au plus (G3), une fois les avatars arrivés ; une
// ronde sans minorité le dit aussi, sinon on croirait à une panne (F12).
// NOTE 2026-11 : la revue du 13 novembre a relevé « PAS DE MINORITE : PERSONNE NE MARQUE », six mots pour
// trois permis (G3). « AUCUNE MINORITE » (deux mots) suffit : la raison (égalité, unanimité) se lit sur
// les couloirs, et un verdict qui l'expliquerait en phrase dépasserait de nouveau la limite.
function drawVerdicts(s, g, a) {
  const counts = countColors(s.last.pick)
  if (s.last.age < REVEAL_MOVE) return
  const winners = counts.filter(function (n, color) { return baseGain(counts, color) > 0 })
  if (winners.length === 0) g.text('AUCUNE MINORITE', a.W / 2, VERDICT_Y, 'white', { align: 'center' })
  counts.forEach(function (n, color) {
    if (baseGain(counts, color) === 0) return
    g.text(n === 1 ? 'SEUL !' : 'MINORITE', laneCenter(color), VERDICT_Y, COLORS[color], { align: 'center' })
  })
}

function drawLanes(s, g, a) {
  g.frame(LANE_X0 - 3, LANE_Y - 3, a.W - 2 * (LANE_X0 - 3), LANE_H + 6, rimColor(a))
  const counts = revealing(s) ? countColors(s.last.pick) : [0, 0, 0, 0]
  KEYS.forEach(function (key, color) {
    const lit = counts[color] > 0 && baseGain(counts, color) > 0 && s.last.age >= REVEAL_MOVE
    drawLane(g, color, lit, color >= openColors(a))
  })
  if (!revealing(s)) {
    drawAnnounceCounts(s, g)
    return
  }
  drawTokens(s, g, a)
  drawVerdicts(s, g, a)
}

// Annonce d'un joueur, à droite de son avatar ; pendant la révélation, celle de la ronde passée,
// atténuée, pour la comparer au couloir où son avatar est allé.
function drawBubble(s, g, a, p, x, y) {
  const fresh = s.said[p.id] !== NONE
  const color = fresh ? s.said[p.id] : (revealing(s) ? s.last.said[p.id] : NONE)
  if (color === NONE) return
  const left = x + BUBBLE_DX
  const boxY = y - Math.floor(BUBBLE_SIZE / 2)
  g.alpha(fresh && a.connected(p) ? 1 : DIM_ALPHA)
  g.rect(left, boxY, BUBBLE_SIZE, BUBBLE_SIZE, COLORS[color])
  g.text(LETTERS[color], left + Math.ceil(BUBBLE_SIZE / 2), boxY + 2, 'bg', { align: 'center' })
  g.alpha(1)
}

// Chaque joueur à sa place, à sa couleur (B4), pseudo dessous (B6). Au tour d'annonce, le joueur du
// tour est cerclé (M7) ; pendant le choix, un cercle marque qui hésite encore et une coche qui a
// choisi, jamais quoi (N4).
function drawSeat(s, g, a, p) {
  const x = seatX(a, p.id)
  const y = seatY(a, p.id)
  g.alpha(a.connected(p) ? 1 : DIM_ALPHA)
  if (a.turn.player && a.turn.player.id === p.id) {
    g.glow(true)
    g.ring(x, y, TURN_RING, p.color)
    g.glow(false)
  }
  if (a.turn.together && s.pick[p.id] === NONE) g.ring(x, y, TURN_RING, p.color)
  if (a.turn.together && s.pick[p.id] !== NONE) {
    g.sprite(CHECK_SPRITE, x - BUBBLE_DX - CHECK_SPRITE[0].length, y - Math.floor(CHECK_SPRITE.length / 2))
  }
  g.avatar(p, x, y, AVATAR_SIZE)
  g.tag(p, x, y + TAG_GAP)
  g.alpha(1)
  drawBubble(s, g, a, p, x, y)
}

// En haut : pendant le choix, son but en deux mots (M14) ; sinon le nom du lieu, tel quel (J4).
function drawTop(s, g, a) {
  if (a.turn.together) {
    g.glow(true)
    g.text('CHOIX SECRET', a.W / 2, TOP_Y, 'white', { size: 2, align: 'center' })
    g.glow(false)
  } else {
    const text = String(a.opt.venue).slice(0, VENUE_MAX)
    if (text.length > 0) g.text(text, a.W / 2, VENUE_Y, 'white', { align: 'center' })
  }
  if (s.finale) g.text('X2', BADGE_X, TOP_Y, 'yellow', { size: 2, align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawLanes(s, g, a)
  a.players.forEach(function (p) { drawSeat(s, g, a, p) })
  drawTop(s, g, a)
}

// Écran privé (160 × 90, sans bandeau) : ton choix secret une fois verrouillé, rien d'autre (N4, N11).
// NOTE 2026-11 : il répétait l'annonce (publique : bulle et compteur sur la télé), les quatre boutons de la
// manette et des titres d'état que disent déjà le bandeau du SDK et a.tell. Seul le choix de la phase est un
// vrai secret, et le premier appui compte : sans cette case, un double appui laisserait le joueur sans savoir
// laquelle des deux couleurs a été retenue. Avant ce choix et hors phase : un cadre à sa couleur, sans texte,
// d'où plus de « REGARDE TON ECRAN » en début de manche : il enverrait le regard vers un écran vide (N7).
const PHONE_BOX_W = 64
const PHONE_BOX_H = 44
const PHONE_BOX_Y = 8
const PHONE_LETTER_DY = 15
const PHONE_CAPTION_Y = 62

// Écran privé du joueur p : rien n'y bouge entre deux événements (N6) ; son choix secret n'est
// dessiné qu'ici, jamais par draw avant la révélation (N4). Le tour, les annonces et les couleurs
// ouvertes sont publics : ils restent sur la télé et dans le bandeau du SDK.
function drawPhone(s, g, p, a) {
  g.clear('panel')
  g.frame(0, 0, a.PW, a.PH, p.color)
  const color = s.pick[p.id]
  if (color === NONE) return
  g.rect((a.PW - PHONE_BOX_W) / 2, PHONE_BOX_Y, PHONE_BOX_W, PHONE_BOX_H, COLORS[color])
  g.text(LETTERS[color], a.PW / 2, PHONE_BOX_Y + PHONE_LETTER_DY, 'bg', { size: 2, align: 'center' })
  g.text('TON CHOIX', a.PW / 2, PHONE_CAPTION_Y, 'gray', { align: 'center' })
}

// Ce que p peut faire maintenant : annoncer à son tour, ou choisir pendant la phase (lu par le robot).
function canAct(s, p, a) {
  if (a.turn.together) return s.pick[p.id] === NONE
  const mine = Boolean(a.turn.player) && a.turn.player.id === p.id && !a.turn.resolving
  return mine && s.step === 'announce' && s.said[p.id] === NONE
}

// Pseudo-hasard pur (ronde, tour, joueur, sel) : le robot ne modifie pas s et ne consomme pas le hasard du jeu.
function botNoise(s, a, p, salt) {
  const seed = a.turn.number * HASH_MUL_TURN + s.round * HASH_MUL_ROUND + p.id * HASH_MUL_ID + salt
  const noise = Math.sin(seed) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Annonce : une fois sur deux n'importe quelle couleur ouverte, sinon la moins annoncée jusqu'ici.
function botAnnounce(s, a, p) {
  const start = Math.floor(botNoise(s, a, p, SALT_COLOR) * openColors(a))
  if (botNoise(s, a, p, SALT_WILD) < BOT_WILD_CHANCE) return start
  return leastColor(s.said, start, a)
}

// Choix secret : tient parole une fois sur deux ; sinon quitte vraiment sa couleur pour celle que
// les autres ont le moins annoncée, en espérant s'y retrouver seul.
function botPick(s, a, p) {
  const own = s.said[p.id]
  const open = openColors(a)
  const start = Math.floor(botNoise(s, a, p, SALT_COLOR) * open)
  // NOTE 2026-11 : sans annonce (au-delà de 5 joueurs), il choisit comme il aurait annoncé. Filer tous
  // vers la couleur la moins annoncée entassait les robots muets au même endroit : à 8, une annonce de
  // plus valait 5 points de plus en fin de manche.
  if (own === NONE) return botAnnounce(s, a, p)
  if (botNoise(s, a, p, SALT_CHOICE) < BOT_FOLLOW_CHANCE) return own
  const counts = countColors(s.said.map(function (color, id) { return id === p.id ? NONE : color }))
  let best = NONE
  for (let i = 0; i < open; i++) {
    const color = (start + i) % open
    if (color !== own && (best === NONE || counts[color] < counts[best])) best = color
  }
  return best
}

// Le robot ne lit que ce que son joueur verrait (N9) : les annonces publiques et la sienne.
function botInput(s, p, a) {
  const input = { a: false, b: false, c: false, d: false }
  if (!canAct(s, p, a)) return input
  const elapsed = a.turn.seconds - a.turn.timeLeft
  if (elapsed < BOT_THINK_MIN + botNoise(s, a, p, SALT_THINK) * BOT_THINK_SPREAD) return input
  input[KEYS[a.turn.together ? botPick(s, a, p) : botAnnounce(s, a, p)]] = true
  return input
}

Arcadian.game({
  title: 'Minorité Néon',
  tagline: 'Annonce une couleur, bluffe, puis sois seul sur la tienne',
  players: { min: 3, max: 8 },
  controls: 'abcd',
  duration: 150,
  genre: ['bluff', 'strategie'],
  tags: ['minorite', 'couleurs', 'annonces'],
  mode: 'mixed',
  turn: { seconds: 5 },
  // NOTE 2026-11 : les quatre boutons sont les quatre couleurs (C4). À son tour, un bouton annonce une couleur en
  // public ; pendant la phase tous ensemble, il fixe en secret la vraie couleur (le premier appui compte). Chaque
  // légende nomme donc la couleur du bouton, comme le couloir de la télé, et reprend le « CHOISIS » du a.tell.
  howto: {
    aim: 'Choisis en secret la couleur la moins choisie',
    pad: { a: 'Choisir rose', b: 'Choisir cyan', c: 'Choisir vert', d: 'Choisir jaune' },
    tips: ['Ton annonce est publique : tu peux bluffer', 'Seul sur ta couleur, tu gagnes 3 points'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'ARCADIAN' },
  },
  init: initState,
  update: updateRound,
  bot: botInput,
  turnStart: startTurn,
  timeout: timeoutTurn,
  togetherEnd: resolveRound,
  draw: drawRound,
  phone: drawPhone,
})
