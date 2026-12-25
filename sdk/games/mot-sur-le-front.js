// Mot sur le Front : jeu officiel Arcadian (devinettes à voix haute, écran privé en temps réel).
//
// Rôle : à tour de rôle, un joueur devine pendant que tous les autres lisent le mot sur leur téléphone et le
//   lui font deviner à voix haute, en un seul mot, en chantant ou en mimant, avant la fin du sablier.
// Contrat : sdk/SPEC.md v1.6, temps réel, manette 'ab' (A = trouvé, B = passe, lus chez les faiseurs seuls),
//   écran privé (§13 : le mot pour les faiseurs, DEVINE ! pour le devin), a.announce (G8), a.award (E15),
//   a.sfx(name, step) (H6). Chacun devine une fois ; a.end() après le dernier tour.
// Invariants : le mot en cours ne passe jamais par draw (N4), il n'arrive sur l'écran commun qu'une fois
//   trouvé ou passé ; le premier appui reçu après le verrou compte, TROUVÉ l'emporte au même pas (C11) ;
//   le robot ne lit que son écran, le mot et son âge (N9) ; draw et phone ne modifient jamais s (A8, N1).
// Testé par : npm run validate -- sdk/games/mot-sur-le-front.js ; npm test (jeux officiels) ;
//   npm run shots -- mot-sur-le-front (aperçus du catalogue).

// Durée d'un tour : clamp(floor(270 / n) - 3, 25, 40), soit 40 s à 3 joueurs (manche de 131 s) et 30 s à 8
// (269 s avec les changements de devin et la pause finale) : la manche finit toujours avant ses 300 s.
const TURN_BUDGET = 270
const TURN_MARGIN = 3
const TURN_MIN = 25
const TURN_MAX = 40
// Changement de devin : on voit qui devine et la contrainte avant que le sablier parte. NOTE 2026-11 : 1,8 s au
// départ au lieu de 2,5 : avec le verrou d'1 s, le premier mot arrive sur les téléphones avant 3 s (D4).
const SWAP_SECONDS = 3.5
const FIRST_SWAP_SECONDS = 1.8
// Après le dernier tour, le dernier mot révélé reste 2 s à l'écran avant le podium (G4).
const END_HOLD_SECONDS = 2
// Après chaque mot, 1 s de verrou : un appui en retard ne valide pas le suivant (C11, plus de 300 ms) et le mot
// révélé reste au moins 1 s sur l'écran commun avant d'être remplacé (G4).
const LOCK_SECONDS = 1
const END_MIN_T = 5

// Contraintes d'un tour, qui montent avec la manche, comme les manches à mêmes cartes (note de conception).
const SAY = 0
const ONE_WORD = 1
const SING = 2
const MIME = 3
const CONSTRAINT_WORDS = ['PARLEZ !', 'UN SEUL MOT', 'CHANTEZ !', 'MIMEZ !']
const THIRDS = 3
const FINAL_THIRD = 2

// Points : devin +3 par mot, +1 tous les 3 d'affilée ; chaque faiseur +1 ; tout double au dernier tiers ;
// le mot d'or donne 3 de plus à tous (E6 : le hasard décide où il tombe). Une passe coupe la série, sans perte.
const GUESS_POINTS = 3
const STREAK_EVERY = 3
const STREAK_BONUS = 1
const MAKER_POINTS = 1
const FINALE_FACTOR = 2
const GOLD_BONUS = 3
const GOLD_DRAW_MIN = 2
const GOLD_DRAW_MAX = 6
const COMBO_ANNOUNCE = 5
const STEP_MAX = 12
// Rappels : au dernier tiers, un mot sur trois revient parmi ceux déjà trouvés dans la manche, à mimer.
const RECALL_CHANCE = 0.34
const FOUND_LOG_MAX = 150

// Annonces : 3 s d'écart au moins (G8), file d'attente bornée dans s.
const ANNOUNCE_GAP = 3.1
const ANNOUNCE_QUEUE_MAX = 4
// Sablier : les 5 dernières secondes d'un tour sont rouges et bipent chaque seconde. Au dernier tour, ce sont
// les 10 dernières, celles de la manche (D7) : le chrono du SDK, réglé sur 300 s, n'arrive jamais à sa fin.
const HURRY_SECONDS = 5
const FINAL_HURRY_SECONDS = 10
const BLINK_HZ = 2
// Retour d'un appui (C8) : l'avatar s'allume, le téléphone vibre.
const PRESS_FLASH = 0.25
const RUMBLE_MS = 40
const RUMBLE_FOUND_MS = 120
const BURST_COUNT = 24
const SHAKE_FORCE = 2
const SHAKE_SECONDS = 0.25

// Musique : l'énergie suit la série et le dernier tiers.
const INTENSITY_BASE = 0.35
const INTENSITY_STEP = 0.1
const INTENSITY_STREAK_MAX = 5
const INTENSITY_FINALE = 0.2

// Robot (N9) : il ne lit que le mot de son écran et son âge ; il valide TROUVÉ entre 4 et 10 s six fois sur
// dix, sinon il passe à 12 s. Ses délais sortent d'un hachage (mot, joueur, sel) : il ne consomme pas le hasard.
const BOT_FOUND_CHANCE = 0.6
const BOT_FOUND_MIN = 4
const BOT_FOUND_SPREAD = 6
const BOT_PASS_AFTER = 12
const HASH_MUL_DRAW = 12.9898
const HASH_MUL_ID = 78.233
const HASH_MUL_SALT = 91.7
const HASH_SCALE = 43758.5453
const SALT_ROLL = 0.31
const SALT_DELAY = 0.77

// Titres de fin de manche (16 caractères au plus), dans l'ordre où on les attribue ; BON PUBLIC pour les autres.
const AWARD_FALLBACK = 'BON PUBLIC'
const AWARD_MIN_STREAK = 3

// Banque maison de 150 mots français tout public, en 12 catégories annoncées sur l'écran commun. Écrits sans
// accent (G1) ; 24 caractères au plus, et 13 par ligne une fois coupés à une espace pour l'écran privé (G2, G3).
const CATEGORIES = [
  { name: 'ANIMAUX', words: ['CHAT', 'GIRAFE', 'PINGOUIN', 'KANGOUROU', 'CROCODILE', 'ESCARGOT', 'PAPILLON',
    'ELEPHANT', 'HERISSON', 'PERROQUET', 'MOUTON', 'REQUIN', 'CHAUVE-SOURIS'] },
  { name: 'CUISINE', words: ['PIZZA', 'CREPE', 'SPAGHETTIS', 'OMELETTE', 'POMME DE TERRE', 'CROISSANT', 'SOUPE',
    'GATEAU', 'POPCORN', 'SANDWICH', 'FROMAGE', 'BANANE', 'CHOCOLAT CHAUD'] },
  { name: 'METIERS', words: ['POMPIER', 'BOULANGER', 'DENTISTE', 'ASTRONAUTE', 'JARDINIER', 'FACTEUR', 'MAGICIEN',
    'PILOTE', 'CUISINIER', 'COIFFEUR', 'PLONGEUR', 'CLOWN', 'DETECTIVE'] },
  { name: 'A LA MAISON', words: ['CANAPE', 'FRIGO', 'ASPIRATEUR', 'BAIGNOIRE', 'ESCALIER', 'OREILLER', 'LAMPE',
    'MACHINE A LAVER', 'GRENIER', 'PARAPLUIE', 'REVEIL', 'BROSSE A DENTS', 'TELECOMMANDE'] },
  { name: 'SPORTS', words: ['FOOTBALL', 'NATATION', 'TENNIS', 'SKI', 'JUDO', 'BOXE', 'SURF', 'ESCALADE', 'BASKET',
    'PING-PONG', 'VELO', 'PATINAGE', 'BOWLING'] },
  { name: 'NATURE', words: ['VOLCAN', 'ARC-EN-CIEL', 'CASCADE', 'TEMPETE', 'DESERT', 'ORAGE', 'ETOILE FILANTE',
    'MONTAGNE', 'PLAGE', 'GROTTE', 'NEIGE', 'TORNADE', 'LUNE'] },
  { name: 'TRANSPORTS', words: ['FUSEE', 'TRAIN', 'SOUS-MARIN', 'HELICOPTERE', 'TROTTINETTE', 'MONTGOLFIERE',
    'BATEAU', 'TRACTEUR', 'AMBULANCE', 'SKATEBOARD', 'TELEPHERIQUE', 'CAMION'] },
  { name: 'LOISIRS', words: ['KARAOKE', 'PIQUE-NIQUE', 'CAMPING', 'CINEMA', 'CERF-VOLANT', 'PUZZLE', 'BALANCOIRE',
    'TOBOGGAN', 'PECHE', 'DESSIN', 'CHATEAU DE SABLE', 'MANEGE'] },
  { name: 'LE CORPS', words: ['NEZ', 'GENOU', 'SOURCIL', 'OREILLE', 'NOMBRIL', 'COUDE', 'MOUSTACHE', 'DENT',
    'CHEVEUX', 'ORTEIL', 'EPAULE', 'MENTON'] },
  { name: 'VETEMENTS', words: ['CHAUSSETTE', 'ECHARPE', 'PYJAMA', 'CASQUETTE', 'BOTTES', 'CRAVATE',
    'MAILLOT DE BAIN', 'LUNETTES', 'GANTS', 'CHAPEAU', 'TUTU', 'PANTOUFLES'] },
  { name: 'FETES', words: ['ANNIVERSAIRE', 'BOUGIE', "FEU D'ARTIFICE", 'GUIRLANDE', 'DEGUISEMENT', 'CONFETTIS',
    'MARIAGE', 'CADEAU', 'BALLON', 'DEFILE', 'SAPIN', 'MASQUE'] },
  { name: 'OBJETS', words: ['PARACHUTE', 'BOUSSOLE', 'LOUPE', 'ARROSOIR', 'TROMPETTE', 'AIMANT', 'MARTEAU',
    'SAC A DOS', 'TIRELIRE', 'ECHELLE', 'GUITARE', 'TAMBOUR'] },
]
const RECALL_NAME = 'RAPPEL'
const PHONE_LINE_MAX = 13

// Écran commun (zone utile y >= 14) : un plateau de jeu télé vu de face, rideau de bandes, le devin sur une
// estrade sous un grand panneau « ? », les faiseurs en arc devant, le sablier en jauge sans chiffres (G5).
const VENUE_Y = 17
const VENUE_MAX = 16
const CATEGORY_Y = 25
const CONSTRAINT_Y = 41
const CURTAIN_TOP = 14
const CURTAIN_H = 92
const CURTAIN_BAND = 16
const CURTAIN_ALPHA = 0.35
const SIGN_W = 26
const SIGN_H = 22
const SIGN_Y = 50
const GUESSER_Y = 81
const GUESSER_SIZE = 14
const STAGE_W = 56
const STAGE_H = 5
const STAGE_Y = 89
const GUESSER_TAG_Y = 98
const REVEAL_LABEL_Y = 105
const REVEAL_WORD_Y = 114
// Pseudo de qui a validé, à droite de l'étiquette (MOT D'OR ! finit à x = 190, un pseudo fait 48 px au plus).
const REVEAL_BY_DX = 58
const REVEAL_BY_DY = 2
// NOTE 2026-11 : arc abaissé de 146 à 150 : à 7 et 8 joueurs, les pseudos du dessus mordaient sur le bas d'un
// mot révélé long (taille 2, y = 114 à 127) ; ceux du dessous restent au-dessus du sablier (L4, B6).
const MAKER_Y = 150
const MAKER_ARC = 6
const MAKER_SIZE = 12
const MAKER_LEFT = 28
const MAKER_RIGHT = 292
const TAG_BELOW = 11
const TAG_ABOVE = 12
// À partir de 6 faiseurs, les pseudos alternent dessous et dessus : ils ne se chevauchent jamais (B6, L4).
const TAG_ALTERNATE_FROM = 6
const TAG_HALF_MAX = 24
const EDGE_MARGIN = 2
const FLASH_RING = 9
const POPUP_LIFT = 12
const TIMER_X = 8
const TIMER_Y = 169
const TIMER_W = 304
const TIMER_H = 4
const DIM_ALPHA = 0.3
const BADGE_X = 292
const BADGE_Y = 28

// Écran privé (160 × 90, sans bandeau) : la contrainte, le mot en taille 2 sur deux lignes au plus (G3 v1.6),
// et les deux boutons du faiseur ; le devin n'y lit que DEVINE ! (N10). Trois lignes de texte au plus (N5).
const PHONE_TOP_Y = 6
const PHONE_WORD_Y = 30
const PHONE_WORD_ONE_Y = 36
const PHONE_LINE_GAP = 17
const PHONE_KEYS_Y = 66
const PHONE_KEY_X = 8
const PHONE_KEY_W = 70
const PHONE_KEY_H = 18
const PHONE_KEY_GAP = 4
const PHONE_LABEL_DY = 6
const PHONE_BIG_Y = 30
const PHONE_SMALL_Y = 56

// Un bouton, un rôle (C4), aux couleurs de la manette 'ab' : A rose à gauche, B cyan à droite.
const KEY_FOUND = 'a'
const KEY_PASS = 'b'
const KEY_COLORS = { a: 'pink', b: 'cyan' }
const KEY_WORDS = { a: 'TROUVE', b: 'PASSE' }
// La contrainte du tour, redite au faiseur sur son téléphone : il a les yeux sur son mot, pas sur la télé.
// Au singulier, puisqu'un seul joueur la lit (G7) ; trois mots au plus (G3).
const PHONE_CONSTRAINT = ['PARLE !', 'UN SEUL MOT', 'CHANTE !', 'MIME !']
// Le +N du devin part à côté de lui : au-dessus, il cacherait le « ! » de son panneau (G4).
const GUESSER_POPUP_DX = 22

function fill(n, value) {
  const out = []
  for (let i = 0; i < n; i++) out.push(value)
  return out
}

function turnSecondsFor(n) {
  return Math.max(TURN_MIN, Math.min(TURN_MAX, Math.floor(TURN_BUDGET / Math.max(1, n)) - TURN_MARGIN))
}

function wordText(word) {
  return CATEGORIES[word.c].words[word.w]
}

// Coupe un mot trop long pour une ligne de l'écran privé à l'espace qui équilibre le mieux les deux lignes.
function splitWord(text) {
  if (text.length <= PHONE_LINE_MAX) return [text]
  let best = -1
  let bestLen = text.length
  for (let i = 1; i < text.length - 1; i++) {
    if (text.charAt(i) !== ' ') continue
    const longest = Math.max(i, text.length - i - 1)
    if (longest < bestLen) { best = i; bestLen = longest }
  }
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)]
}

function initState(a) {
  const n = a.players.length
  const s = {
    // 'swap' : on présente le devin suivant ; 'guess' : le sablier tourne ; 'over' : tout le monde a deviné.
    phase: 'swap',
    phaseEnd: FIRST_SWAP_SECONDS,
    // Ordre des devins tiré au sort (B3) ; chacun devine une fois.
    order: a.shuffle(a.players.map(function (p) { return p.id })),
    turnIdx: 0,
    guesser: -1,
    turnSeconds: turnSecondsFor(n),
    constraint: SAY,
    x2: false,
    // Une catégorie par tour, jamais deux fois la même dans une manche (12 catégories, 8 tours au plus).
    catOrder: a.shuffle(CATEGORIES.map(function (c, i) { return i })),
    category: 0,
    deck: [],
    drawn: 0,
    goldAt: 0,
    // Mot en cours { c, w, gold, recall } : secret du devin, il ne passe jamais par draw (N4).
    word: null,
    wordAt: 0,
    lockUntil: 0,
    streak: 0,
    turnFound: 0,
    turnPassed: 0,
    // Faits de chacun pendant la manche (B2) : ils décident des titres de fin (E15).
    found: fill(n, 0),
    bestStreak: fill(n, 0),
    validated: fill(n, 0),
    passed: fill(n, 0),
    mimeFound: fill(n, 0),
    chantFound: fill(n, 0),
    gold: fill(n, false),
    clean: fill(n, false),
    flash: fill(n, 0),
    // Mots trouvés dans la manche { c, w, turn } : la pioche des rappels du dernier tiers.
    foundLog: [],
    // Dernier mot sorti du jeu { c, w, ok, gold, by, age } : seul mot que montre l'écran commun.
    reveal: null,
    announceQ: [],
    announceAt: -ANNOUNCE_GAP,
    beepAt: -1,
    toldPad: false,
    // Tiré une fois par manche : sans lui, les robots rejoueraient les mêmes délais à chaque partie.
    botSalt: a.rand(),
  }
  setupTurn(s, a)
  return s
}

function isGuesser(s, id) {
  return s.guesser === id
}

// Tiers de la manche où tombe le tour : il décide de la contrainte et du X2 (D6).
function thirdOf(s) {
  return Math.floor((s.turnIdx * THIRDS) / Math.max(1, s.order.length))
}

// La contrainte monte : PARLEZ, puis UN SEUL MOT ou CHANTEZ, puis MIMEZ au dernier tiers (sauf option).
// Le tirage a lieu à chaque tour, même quand il ne sert pas : la suite du hasard ne dépend pas de l'option.
function pickConstraint(s, a, third) {
  const voice = a.rand() < 0.5 ? ONE_WORD : SING
  if (third === 0) return SAY
  if (third >= FINAL_THIRD && a.opt.mime) return MIME
  return voice
}

function setupTurn(s, a) {
  s.guesser = s.order[s.turnIdx]
  const third = thirdOf(s)
  s.x2 = third >= FINAL_THIRD
  s.constraint = pickConstraint(s, a, third)
  s.category = s.catOrder[s.turnIdx % s.catOrder.length]
  s.word = null
}

// File d'attente des grands messages : un toutes les 3 s au plus (G8) ; urgent passe devant.
function queueAnnounce(s, text, color, urgent) {
  if (s.announceQ.length >= ANNOUNCE_QUEUE_MAX) s.announceQ.pop()
  const item = { text: text, color: color }
  if (urgent) s.announceQ.unshift(item)
  else s.announceQ.push(item)
}

function flushAnnounce(s, a) {
  if (s.announceQ.length === 0 || a.t - s.announceAt < ANNOUNCE_GAP) return
  const item = s.announceQ.shift()
  a.announce(item.text, item.color)
  s.announceAt = a.t
}

// À chaque tour, chacun apprend son rôle ; les faiseurs se voient redire les deux boutons (C5).
function tellRoles(s, a) {
  a.players.forEach(function (p) {
    a.tell(p, isGuesser(s, p.id) ? 'A TOI DE DEVINER' : 'A TROUVÉ, B PASSE')
  })
}

// Devin suivant : un déconnecté est sauté (B7) ; après le dernier, la manche finit.
function startSwap(s, a) {
  const wasX2 = s.x2
  s.turnIdx++
  if (s.turnIdx >= s.order.length) {
    finishRound(s, a)
    return
  }
  setupTurn(s, a)
  s.phase = 'swap'
  s.phaseEnd = a.t + SWAP_SECONDS
  if (s.x2 && !wasX2) queueAnnounce(s, 'POINTS X2', 'yellow', false)
  if (s.turnIdx === s.order.length - 1) queueAnnounce(s, 'DERNIER DEVIN', 'white', false)
  tellRoles(s, a)
  a.sfx('jump')
}

// Le sablier part : nouvelle pioche mélangée dans la catégorie du tour, mot d'or caché à une place tirée au sort.
function startGuess(s, a) {
  s.phase = 'guess'
  s.phaseEnd = a.t + s.turnSeconds
  s.deck = a.shuffle(CATEGORIES[s.category].words.map(function (w, i) { return i }))
  s.drawn = 0
  s.goldAt = a.randInt(GOLD_DRAW_MIN, GOLD_DRAW_MAX)
  s.streak = 0
  s.turnFound = 0
  s.turnPassed = 0
  s.reveal = null
  s.beepAt = -1
  nextWord(s, a)
  queueAnnounce(s, CONSTRAINT_WORDS[s.constraint], 'white', true)
  a.sfx('power')
}

// Au tour mimé, un mot sur trois revient parmi ceux trouvés aux tours précédents (RAPPEL) : les fous rires
// reviennent avec lui. Pioche vide : elle se remélange, le mot qu'on vient de jouer reste au fond.
function nextWord(s, a) {
  s.drawn++
  // NOTE 2026-11 : un mot ne revient qu'une fois par manche ; sans le drapeau recalled, le même rappel pouvait
  // sortir trois fois dans un tour mimé et tuer le gag.
  const old = s.foundLog.filter(function (e) { return e.turn !== s.turnIdx && !e.recalled })
  let word = null
  if (s.constraint === MIME && old.length > 0 && a.rand() < RECALL_CHANCE) {
    const e = old[a.randInt(0, old.length - 1)]
    e.recalled = true
    // Le mot d'or ne se perd pas sur un rappel : il glisse au tirage suivant (E6).
    if (s.drawn === s.goldAt) s.goldAt++
    word = { c: e.c, w: e.w, gold: false, recall: true }
  } else {
    if (s.deck.length === 0) {
      s.deck = a.shuffle(CATEGORIES[s.category].words.map(function (w, i) { return i }))
      const last = s.word
      if (last && !last.recall && last.c === s.category && s.deck[0] === last.w) s.deck.push(s.deck.shift())
    }
    word = { c: s.category, w: s.deck.shift(), gold: s.drawn === s.goldAt, recall: false }
  }
  s.word = word
  s.wordAt = a.t
  s.lockUntil = a.t + LOCK_SECONDS
}

function makerIds(s, a) {
  return a.players.filter(function (p) { return !isGuesser(s, p.id) }).map(function (p) { return p.id })
}

// Le devin sur l'estrade au centre, les faiseurs en arc devant lui, à égale distance (B3).
function seatOf(s, a, id) {
  if (isGuesser(s, id)) return { x: a.W / 2, y: GUESSER_Y }
  const makers = makerIds(s, a)
  const k = Math.max(0, makers.indexOf(id))
  const t = (k + 0.5) / Math.max(1, makers.length)
  return {
    x: Math.round(MAKER_LEFT + (MAKER_RIGHT - MAKER_LEFT) * t),
    y: Math.round(MAKER_Y - MAKER_ARC * Math.sin(Math.PI * t)),
  }
}

function addPoints(s, a, id, n) {
  a.addScore(id, n)
  const seat = seatOf(s, a, id)
  if (isGuesser(s, id)) a.popup(seat.x + GUESSER_POPUP_DX, seat.y, '+' + n, a.players[id].color)
  else a.popup(seat.x, seat.y - POPUP_LIFT, '+' + n, a.players[id].color)
}

// Mot trouvé : le devin marque (bonus tous les 3 d'affilée), chaque faiseur présent aussi ; le mot d'or
// donne 3 de plus à tous. La note du son monte avec la série (H6).
function scoreFound(s, a, word, by) {
  const g = s.guesser
  const factor = s.x2 ? FINALE_FACTOR : 1
  s.streak++
  s.turnFound++
  s.found[g]++
  s.validated[by]++
  s.bestStreak[g] = Math.max(s.bestStreak[g], s.streak)
  if (s.constraint === MIME) s.mimeFound[g]++
  if (s.constraint === SING) s.chantFound[g]++
  const bonus = s.streak % STREAK_EVERY === 0 ? STREAK_BONUS : 0
  const gold = word.gold ? GOLD_BONUS : 0
  a.players.forEach(function (p) {
    if (p.id === g) addPoints(s, a, p.id, (GUESS_POINTS + bonus) * factor + gold)
    else if (a.connected(p)) addPoints(s, a, p.id, MAKER_POINTS * factor + gold)
  })
  if (word.gold) {
    s.gold[g] = true
    queueAnnounce(s, "MOT D'OR !", 'yellow', false)
    a.burst(a.W / 2, SIGN_Y + SIGN_H / 2, 'yellow', BURST_COUNT)
  }
  if (!word.recall && s.foundLog.length < FOUND_LOG_MAX) s.foundLog.push({ c: word.c, w: word.w, turn: s.turnIdx })
  if (s.streak === COMBO_ANNOUNCE) queueAnnounce(s, 'COMBO X5', 'white', false)
  a.sfx('coin', Math.min(s.streak - 1, STEP_MAX))
  a.burst(a.W / 2, GUESSER_Y, 'green', BURST_COUNT)
  a.rumble(a.players[by], RUMBLE_FOUND_MS)
}

// Le mot sort du jeu, trouvé ou passé, et se révèle à tous sur l'écran commun ; le suivant arrive verrouillé.
function resolveWord(s, a, ok, by) {
  const word = s.word
  if (!word) return
  s.reveal = { c: word.c, w: word.w, ok: ok, gold: word.gold && ok, by: by, age: 0, late: false }
  if (ok) scoreFound(s, a, word, by)
  else {
    s.streak = 0
    s.turnPassed++
    s.passed[by]++
    a.sfx('bounce', 0)
  }
  nextWord(s, a)
}

// Sablier vide : le mot en cours se révèle (TEMPS !), on fait les comptes du tour, puis devin suivant.
function endGuess(s, a) {
  const word = s.word
  if (word) s.reveal = { c: word.c, w: word.w, ok: false, gold: false, by: -1, age: 0, late: true }
  s.word = null
  if (s.turnPassed === 0 && s.turnFound > 0) s.clean[s.guesser] = true
  a.shake(SHAKE_FORCE, SHAKE_SECONDS)
  a.sfx('hit')
  giveAwards(s, a)
  startSwap(s, a)
}

function finishRound(s, a) {
  s.phase = 'over'
  s.phaseEnd = a.t + END_HOLD_SECONDS
  s.word = null
  giveAwards(s, a)
}

// Premier appui reçu après le verrou ; au même pas, TROUVÉ l'emporte sur PASSE (C11). Chaque appui, même
// refusé (devin, verrou, entre deux tours), allume l'avatar et vibre (C8).
function readPresses(s, a) {
  const open = s.phase === 'guess' && s.word !== null && a.t >= s.lockUntil
  let foundBy = -1
  let passBy = -1
  a.players.forEach(function (p) {
    const pa = a.pressed(p, KEY_FOUND)
    const pb = a.pressed(p, KEY_PASS)
    if (!pa && !pb) return
    s.flash[p.id] = PRESS_FLASH
    a.rumble(p, RUMBLE_MS)
    if (!open || isGuesser(s, p.id)) return
    if (pa && foundBy < 0) foundBy = p.id
    if (pb && !pa && passBy < 0) passBy = p.id
  })
  if (foundBy >= 0) resolveWord(s, a, true, foundBy)
  else if (passBy >= 0) resolveWord(s, a, false, passBy)
}

// Secondes rouges du sablier : 5 à chaque tour, 10 au dernier, qui finit la manche (D7).
function hurryOf(s) {
  return s.turnIdx === s.order.length - 1 ? FINAL_HURRY_SECONDS : HURRY_SECONDS
}

// Les dernières secondes du sablier bipent une fois par seconde (D7).
function watchHurry(s, a) {
  const left = s.phaseEnd - a.t
  if (left > hurryOf(s) || left <= 0) return
  const second = Math.ceil(left)
  if (second === s.beepAt) return
  s.beepAt = second
  a.sfx('blip')
}

// Titres mérités pendant la manche (T9), un par joueur, dans cet ordre ; un titre va au meilleur qui n'en a pas
// encore (à égalité, le premier) ; BON PUBLIC pour qui n'a rien d'autre : tout le monde repart avec un titre (E15).
const AWARDS = [
  { text: 'MEILLEUR DEVIN', key: 'found', min: 1 },
  { text: 'ROI DU COMBO', key: 'bestStreak', min: AWARD_MIN_STREAK },
  { text: 'MAIN RAPIDE', key: 'validated', min: 1 },
  { text: 'MIME DE GENIE', key: 'mimeFound', min: 1 },
  { text: 'BELLE VOIX', key: 'chantFound', min: 1 },
  { text: "COEUR D'OR", key: 'gold', min: 1 },
  { text: 'SANS FAUTE', key: 'clean', min: 1 },
  { text: 'PASSE-PARTOUT', key: 'passed', min: 1 },
]

function giveAwards(s, a) {
  const given = a.players.map(function () { return '' })
  AWARDS.forEach(function (rule) {
    let best = -1
    let bestValue = rule.min - 1
    a.players.forEach(function (p) {
      const value = Number(s[rule.key][p.id])
      if (given[p.id] === '' && value >= rule.min && value > bestValue) {
        best = p.id
        bestValue = value
      }
    })
    if (best >= 0) given[best] = rule.text
  })
  a.players.forEach(function (p) { a.award(p, given[p.id] || AWARD_FALLBACK) })
}

function updateRound(s, a) {
  // Dès le premier pas, chacun porte un titre (BON PUBLIC au pire) : une manche coupée par l'hôte en laisse
  // un à tout le monde (E15) ; les titres mérités le remplacent à chaque fin de tour.
  if (!s.toldPad) {
    s.toldPad = true
    tellRoles(s, a)
    giveAwards(s, a)
  }
  for (let i = 0; i < s.flash.length; i++) s.flash[i] = Math.max(0, s.flash[i] - a.dt)
  if (s.reveal) s.reveal.age += a.dt
  readPresses(s, a)
  if (s.phase === 'swap' && a.t >= s.phaseEnd) {
    if (a.connected(a.players[s.guesser])) startGuess(s, a)
    else {
      a.popup(a.W / 2, GUESSER_Y - POPUP_LIFT, 'DEVIN ABSENT', 'white')
      startSwap(s, a)
    }
  } else if (s.phase === 'guess') {
    watchHurry(s, a)
    if (a.t >= s.phaseEnd) endGuess(s, a)
  }
  if (s.phase === 'over' && a.t >= Math.max(END_MIN_T, s.phaseEnd)) a.end()
  flushAnnounce(s, a)
  const energy = INTENSITY_BASE + INTENSITY_STEP * Math.min(s.streak, INTENSITY_STREAK_MAX) + (s.x2 ? INTENSITY_FINALE : 0)
  a.intensity(Math.min(1, energy))
}

// Pseudo-hasard pur (tour, mot, joueur, sel de la manche) : le robot ne modifie pas s, ne consomme pas le hasard.
const BOT_TURN_STRIDE = 100
function botNoise(s, p, salt) {
  const key = s.turnIdx * BOT_TURN_STRIDE + s.drawn
  const v = Math.sin(key * HASH_MUL_DRAW + p.id * HASH_MUL_ID + s.botSalt * HASH_MUL_SALT + salt) * HASH_SCALE
  return v - Math.floor(v)
}

// Faiseur robot (N9) : il ne lit que son écran, le mot et depuis quand il est là ; il ne peut pas entendre,
// alors il valide au hasard de son hachage. Devin robot : il ne voit pas le mot et ne touche à rien.
function botInput(s, p, a) {
  const input = { a: false, b: false }
  if (s.phase !== 'guess' || s.word === null || isGuesser(s, p.id) || a.t < s.lockUntil) return input
  const age = a.t - s.lockUntil
  const found = botNoise(s, p, SALT_ROLL) < BOT_FOUND_CHANCE
  if (found) input.a = age >= BOT_FOUND_MIN + botNoise(s, p, SALT_DELAY) * BOT_FOUND_SPREAD
  else input.b = age >= BOT_PASS_AFTER
  return input
}

// Après un mot trouvé, le panneau du devin passe de « ? » à « ! » pendant 1 s, pas moins (G4).
const SIGN_POP_SECONDS = 1

// Rideau de bandes grises et estrade bleue : deux couleurs qu'aucun joueur ne porte (B5, F6).
function drawCurtain(g, a) {
  g.alpha(CURTAIN_ALPHA)
  for (let x = 0; x < a.W; x += CURTAIN_BAND * 2) g.rect(x, CURTAIN_TOP, CURTAIN_BAND, CURTAIN_H, 'gray')
  g.alpha(1)
  g.line(0, CURTAIN_TOP + CURTAIN_H, a.W - 1, CURTAIN_TOP + CURTAIN_H, 'blue')
}

function drawStage(g, a) {
  g.glow(true)
  g.rect(Math.round(a.W / 2 - STAGE_W / 2), STAGE_Y, STAGE_W, STAGE_H, 'blue')
  g.glow(false)
}

// Le grand panneau au-dessus de la tête du devin : tout le monde sait qui devine (B6).
function drawSign(s, g, a) {
  const x = Math.round(a.W / 2 - SIGN_W / 2)
  const pop = s.reveal !== null && s.reveal.ok && s.reveal.age < SIGN_POP_SECONDS
  g.rect(x, SIGN_Y, SIGN_W, SIGN_H, 'panel')
  g.glow(true)
  g.frame(x, SIGN_Y, SIGN_W, SIGN_H, 'white')
  g.glow(false)
  g.text(pop ? '!' : '?', a.W / 2, SIGN_Y + 4, 'white', { size: 2, align: 'center' })
}

function drawFlash(s, g, p, x, y) {
  if (s.flash[p.id] <= 0) return
  g.ring(x, y, FLASH_RING, 'white')
}

function drawGuesser(s, g, a) {
  const p = a.players[s.guesser]
  g.alpha(a.connected(p) ? 1 : DIM_ALPHA)
  g.avatar(p, a.W / 2, GUESSER_Y, GUESSER_SIZE)
  drawFlash(s, g, p, a.W / 2, GUESSER_Y)
  g.tag(p, a.W / 2, GUESSER_TAG_Y)
  g.alpha(1)
}

// Faiseurs en arc ; à partir de 6, un pseudo sur deux passe au-dessus pour ne pas chevaucher son voisin.
function drawMakers(s, g, a) {
  const makers = makerIds(s, a)
  const alternate = makers.length >= TAG_ALTERNATE_FROM
  makers.forEach(function (id, k) {
    const p = a.players[id]
    const seat = seatOf(s, a, id)
    g.alpha(a.connected(p) ? 1 : DIM_ALPHA)
    g.avatar(p, seat.x, seat.y, MAKER_SIZE)
    drawFlash(s, g, p, seat.x, seat.y)
    const tagY = alternate && k % 2 === 1 ? seat.y - TAG_ABOVE : seat.y + TAG_BELOW
    g.tag(p, a.clamp(seat.x, EDGE_MARGIN + TAG_HALF_MAX, a.W - EDGE_MARGIN - TAG_HALF_MAX), tagY)
    g.alpha(1)
  })
}

// Seul le mot sorti du jeu se lit sur l'écran commun (N4) : trouvé en blanc, passé ou raté en gris, et le mot
// pour le dire (Q2 : la teinte seule ne porte aucune règle).
function drawReveal(s, g, a) {
  const r = s.reveal
  if (!r) return
  const label = r.late ? 'TEMPS !' : (r.ok ? (r.gold ? "MOT D'OR !" : 'TROUVE !') : 'PASSE')
  g.text(label, a.W / 2, REVEAL_LABEL_Y, r.gold ? 'yellow' : 'white', { align: 'center' })
  // T13, L2 : le pseudo de qui a validé ou passé suit le mot ; un appui trop rapide (ou complaisant) se voit.
  if (r.by >= 0) g.tag(a.players[r.by], a.W / 2 + REVEAL_BY_DX, REVEAL_LABEL_Y + REVEAL_BY_DY)
  g.text(CATEGORIES[r.c].words[r.w], a.W / 2, REVEAL_WORD_Y, r.ok ? 'white' : 'gray', { size: 2, align: 'center' })
}

// Sablier en jauge sans chiffres (G5) : rouge et clignotant à 2 Hz dans ses dernières secondes (D7, F14).
function drawTimer(s, g, a) {
  g.frame(TIMER_X - 1, TIMER_Y - 1, TIMER_W + 2, TIMER_H + 2, 'gray')
  if (s.phase !== 'guess') return
  const left = Math.max(0, s.phaseEnd - a.t)
  const width = Math.round((TIMER_W * left) / Math.max(1, s.turnSeconds))
  const hurry = left <= hurryOf(s) && Math.floor(a.t * BLINK_HZ) % 2 === 0
  if (width > 0) g.rect(TIMER_X, TIMER_Y, width, TIMER_H, hurry ? 'red' : 'white')
}

// Lieu, catégorie du tour (RAPPEL quand le mot revient) et contrainte en cours, trois mots au plus (G3).
function drawHeader(s, g, a) {
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (venue.length > 0) g.text(venue, a.W / 2, VENUE_Y, 'gray', { align: 'center' })
  if (s.phase === 'over') return
  // RAPPEL s'affiche dès que le mot sort, verrou compris : il reste ainsi 1 s au moins, même validé aussitôt (G4).
  const recall = s.phase === 'guess' && s.word !== null && s.word.recall
  g.text(recall ? RECALL_NAME : CATEGORIES[s.category].name, a.W / 2, CATEGORY_Y, 'white', { size: 2, align: 'center' })
  g.text(s.phase === 'swap' ? 'DEVIN SUIVANT' : CONSTRAINT_WORDS[s.constraint], a.W / 2, CONSTRAINT_Y, 'white', { align: 'center' })
  if (!s.x2) return
  g.glow(true)
  g.text('X2', BADGE_X, BADGE_Y, 'yellow', { size: 2, align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawCurtain(g, a)
  drawStage(g, a)
  drawSign(s, g, a)
  drawGuesser(s, g, a)
  drawMakers(s, g, a)
  drawReveal(s, g, a)
  drawTimer(s, g, a)
  drawHeader(s, g, a)
}

// Les deux boutons du faiseur, à leurs couleurs et avec leur lettre (Q2 : pas de règle portée par une teinte).
function drawPhoneKeys(g, lit) {
  g.alpha(lit ? 1 : DIM_ALPHA)
  g.rect(PHONE_KEY_X, PHONE_KEYS_Y, PHONE_KEY_W, PHONE_KEY_H, KEY_COLORS[KEY_FOUND])
  g.rect(PHONE_KEY_X + PHONE_KEY_W + PHONE_KEY_GAP, PHONE_KEYS_Y, PHONE_KEY_W, PHONE_KEY_H, KEY_COLORS[KEY_PASS])
  g.text('A ' + KEY_WORDS[KEY_FOUND], PHONE_KEY_X + PHONE_KEY_W / 2, PHONE_KEYS_Y + PHONE_LABEL_DY, 'bg', { align: 'center' })
  g.text('B ' + KEY_WORDS[KEY_PASS], PHONE_KEY_X + PHONE_KEY_W * 1.5 + PHONE_KEY_GAP, PHONE_KEYS_Y + PHONE_LABEL_DY, 'bg', { align: 'center' })
  g.alpha(1)
}

// Le mot à faire deviner, en taille 2 sur deux lignes au plus, sous la contrainte du tour (ou MOT D'OR !) :
// le faiseur sait comment faire deviner sans lever les yeux ; la catégorie, utile au seul devin, reste sur la télé.
function drawPhoneWord(s, g, a) {
  const word = s.word
  const label = word.gold ? "MOT D'OR !" : (word.recall ? RECALL_NAME + ' : ' : '') + PHONE_CONSTRAINT[s.constraint]
  g.text(label, a.PW / 2, PHONE_TOP_Y, word.gold ? 'yellow' : 'white', { align: 'center' })
  const lines = splitWord(wordText(word))
  const firstY = lines.length > 1 ? PHONE_WORD_Y : PHONE_WORD_ONE_Y
  lines.forEach(function (line, i) {
    g.text(line, a.PW / 2, firstY + i * PHONE_LINE_GAP, 'white', { size: 2, align: 'center' })
  })
}

function drawPhoneTitle(g, a, big, small) {
  g.text(big, a.PW / 2, PHONE_BIG_Y, 'white', { size: 2, align: 'center' })
  g.text(small, a.PW / 2, PHONE_SMALL_Y, 'gray', { align: 'center' })
}

// Écran privé : le mot pour les faiseurs, DEVINE ! pour le devin, qui ne voit jamais celui d'un autre (N10).
// Il ne change qu'aux événements : nouveau devin, nouveau mot, fin du verrou (N6).
function drawPhone(s, g, p, a) {
  g.clear('panel')
  g.frame(0, 0, a.PW, a.PH, p.color)
  if (s.phase === 'over') {
    g.text('BIEN JOUE !', a.PW / 2, PHONE_BIG_Y, 'white', { size: 2, align: 'center' })
    return
  }
  if (isGuesser(s, p.id)) {
    drawPhoneTitle(g, a, 'DEVINE !', s.phase === 'swap' ? 'PREPARE-TOI' : 'REGARDE LA TELE')
    return
  }
  if (s.phase === 'swap') {
    drawPhoneTitle(g, a, 'FAIS DEVINER', PHONE_CONSTRAINT[s.constraint])
    return
  }
  const ready = s.word !== null && a.t >= s.lockUntil
  if (ready) drawPhoneWord(s, g, a)
  else g.text('...', a.PW / 2, PHONE_WORD_ONE_Y, 'gray', { size: 2, align: 'center' })
  drawPhoneKeys(g, ready)
}

Arcadian.game({
  title: 'Mot sur le Front',
  tagline: 'Devine le mot que tous voient sauf toi, avant la fin du sablier',
  players: { min: 3, max: 8 },
  controls: 'ab',
  duration: 300,
  genre: ['libre', 'cooperation'],
  tags: ['mots', 'mime', 'devinette', 'soiree', 'parole'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'fete',
  // NOTE 2026-11 : manette 'ab' de la v1.6 ; seuls les faiseurs valident, au premier appui. Les légendes
  // redisent l'a.tell de chaque tour (C5).
  howto: {
    aim: 'Fais trouver et trouve le plus de mots possible',
    pad: { a: 'Valider trouvé', b: 'Passer le mot' },
    tips: [
      'Fais deviner le mot de ton téléphone sans le dire',
      'Le premier appui compte : ne valide que le bon mot',
    ],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'LE DIVAN' },
    mime: { label: 'Tours mimés', type: 'toggle', default: true, labels: { true: 'Avec mimes', false: 'Sans mimes' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  phone: drawPhone,
})
