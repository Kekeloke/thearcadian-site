// Rôle : jeu officiel « Pioche Piégée », cartes au tour par tour avec main secrète sur l'écran privé.
// Contrat : sdk/SPEC.md, règles A à T ; §12 tour par tour (a.endTurn, a.keepTurn), §13 écran privé, §19 (a.award,
//   a.announce, a.sfx avec step).
// Invariants : tout ce qui change vit dans `s` ; draw et phone ne modifient jamais `s` ; draw ne montre ni les mains,
//   ni ce que REGARD a fait voir, ni la profondeur où la dynamite est remise (N4) ; jamais a.eliminate (B11) :
//   qui saute devient fantôme jusqu'à la donne suivante et hante un vivant à chacun de ses tours (T11).
// Testé par : npm run validate -- sdk/games/pioche-piegee.js, puis node scripts/make-shots.js pioche-piegee.

// Cartes : DYNAMITE (saute sans seau), SEAU (éteint la mèche), et cinq cartes d'action jouées au curseur.
const ACTIONS = ['passe', 'attaque', 'regard', 'melange', 'vol']
const CARDS = {
  bomb: { name: 'DYNAMITE', letter: 'D', color: 'red' },
  seau: { name: 'SEAU', letter: 'S', color: 'blue', help: "GARDE-LE : IL ETEINT" },
  passe: { name: 'PASSE', letter: 'P', color: 'green', help: 'FINIS SANS PIOCHER' },
  attaque: { name: 'ATTAQUE', letter: 'A', color: 'pink', help: 'LE SUIVANT PIOCHE 2' },
  regard: { name: 'REGARD', letter: 'R', color: 'cyan', help: 'VOIS LES 3 DU DESSUS' },
  melange: { name: 'MELANGE', letter: 'M', color: 'purple', help: 'MELANGE LA PIOCHE' },
  vol: { name: 'VOL', letter: 'V', color: 'yellow', help: 'PRENDS UNE CARTE' },
}

// Donne : chacun reçoit un seau et HAND_START cartes ; la pioche porte 2 + joueurs cartes d'action et une
// dynamite de moins que de vivants, sans seau : la donne est bornée par sa pioche (I3 : 20 cartes au plus).
const HAND_START = 3
const HAND_FULL_BONUS = 2
const HAND_MAX = 8
const DECK_ACTIONS_BASE = 2
const DECK_MAX = 20
const PEEK_COUNT = 3
const VOL_WEIGHT_RAIN = 2

// Variantes tirées à chaque donne (T10), jamais deux fois la même d'affilée.
const VARIANTS = ['CLASSIQUE', 'BOMBE EN PLUS', 'MAINS PLEINES', 'RADAR', 'PLUIE DE VOLS']

// Points : carte sûre, survivant de la donne, piège (sa dynamite remise saute sur un autre), vengeance du fantôme.
const SAFE_POINTS = 1
const SUDDEN_SAFE_POINTS = 2
const SURVIVOR_POINTS = 5
const LAST_SURVIVOR_POINTS = 10
const TRAP_POINTS = 2
const REVENGE_POINTS = 2
const FINAL_ALIVE_POINTS = 3

// Rythme de la manche (secondes) : la dernière donne commence à moins de LAST_DONNE_AT de la fin ; après une
// donne, s'il reste moins de END_IF_LEFT, la manche finit (D3, D8) ; MORT SUBITE dans les SUDDEN_AT dernières.
const LAST_DONNE_AT = 60
const END_IF_LEFT = 35
const SUDDEN_AT = 15
const LAST_SECONDS = 10
const FINAL_PAY_AT = 0.5
// Garde-fou : passé COLLAPSE_AFTER secondes de donne, ou GHOST_COLLAPSE secondes après le premier fantôme, la
// mine s'effondre (une carte sûre de moins par tour) ; GHOST_MAX secondes après le premier fantôme, ou DONNE_MAX
// secondes de donne, l'éboulement clôt la donne et tous les vivants marquent.
// NOTE 2026-11 : mesuré avec les robots du jeu, une donne à 5 ou 6 joueurs durait 70 à 100 s et le premier
// fantôme attendait jusqu'à 68 s : B11 interdit plus de 60 s hors jeu. L'éboulement borne l'attente à 50 s environ
// et la donne à un peu plus d'une minute (T1 : deux donnes au moins par manche, même à 6).
const COLLAPSE_AFTER = 40
const GHOST_COLLAPSE = 20
const GHOST_MAX = 38
const DONNE_MAX = 62

// Tours (M3, M8) : la remise de la dynamite et le tour d'un fantôme sont fermés par le jeu au bout de
// CHOICE_SECONDS ; un fantôme laisse ainsi plus de temps aux vivants. Dettes de pioche plafonnées.
const CHOICE_SECONDS = 5
const DEBT_EXTRA_MAX = 2
const FUSE_SECONDS = 0.6
const PLAY_LOCK = 0.4
const SAFE_WAIT = 0.6
const BOOM_WAIT = 1.4
const DONNE_WAIT = 1.5
const PASS_WAIT = 0.6
const REPEAT_DELAY = 0.4
const REPEAT_EVERY = 0.2
const LAST_CARD_SECONDS = 1.6
const ANNOUNCE_GAP = 3.2
const STREAK_STEP_MAX = 12
const SHAKE_BOOM = 7

// Garde-fou H2 : 8 sons par seconde au plus, on en garde 6.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Profondeurs de remise de la dynamite, au choix du joueur sur son écran privé.
const PLACES = ['DESSUS', '2E', '3E', 'FOND', 'HASARD']
const PLACE_RANDOM = 4

// Titres de fin (E15, T9) : une statistique par titre, MINEUR PRUDENT à défaut.
const AWARD_STATS = ['wins', 'safe', 'seau', 'vol', 'passe', 'piege', 'vengeance', 'boom']
const AWARD_TITLES = ['DERNIER DEBOUT', 'TROMPE-LA-MORT', 'DEMINEUR', 'PICKPOCKET', 'ROI DE LA PASSE', 'SADIQUE',
  'FANTOME VENGEUR', 'AIMANT A BOMBES']
const AWARD_FALLBACK = 'MINEUR PRUDENT'

// Mise en page de l'écran commun (zone utile y >= 14).
const EDGE = 2
const VENUE_X = 8
const VENUE_Y = 18
const VENUE_MAX = 16
const VARIANT_Y = 18
const WAGON_X = 128
const WAGON_Y = 56
const WAGON_W = 64
const WAGON_H = 30
const CRATE_W = 6
const CRATE_H = 5
const RISK_X = 254
const RISK_Y = 48
const LAST_X = 58
const LAST_Y = 50
const FLIP_Y = 104
// Donne vue de tous (D4) : une carte de dos vole du wagon vers chaque mineur, l'un après l'autre.
const DEAL_FLY = 0.45
const DEAL_STAGGER = 0.12
const PLAYER_ROW_Y = 142
const AVATAR_SIZE = 12
const AVATAR_SMALL = 10
const SMALL_FROM = 5
const TAG_Y = 156
const TAG_ROW_GAP = 8
const TAG_HALF_MAX = 24
const FAN_Y = 124
const FAN_MAX = 8
// Couleurs joueur (SPEC §7) que le décor emprunterait : le cadre de la mine en change quand un joueur les porte (B5).
const RED_PLAYER_HEX = '#ff1744'
const PURPLE_PLAYER_HEX = '#9945ff'
const ALERT_HZ = 2

// Écran privé (160 × 90).
const PH_CARD_W = 15
const PH_CARD_H = 20
const PH_CARD_GAP = 2
const PH_HAND_Y = 22
const PH_TITLE_Y = 6
// Le nom de la carte (taille 2) fait 14 px de haut : l'aide passe 4 px dessous, sinon les deux lignes se touchent.
const PH_INFO_Y = 48
const PH_HELP_Y = 66
const PH_LINE_Y = 79

// Robot (N9) : il réfléchit, puis fait un geste par fenêtre de BOT_STEP secondes (appui, puis relâche).
const BOT_THINK = 0.9
const BOT_STEP = 0.3
const BOT_RISK_HIGH = 0.35
const BOT_RISK_PEEK = 0.2
const BOT_STEAL_GAP = 2
const BOT_TOP_DEFUSE_HAND = 2
const HASH_MUL_TURN = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Dynamite rouge, mèche orange (F7) ; seau d'eau bleu ; fantôme à la couleur du joueur (`#`).
const DYNAMITE = ['....y.', '...o..', '..o...', 'rrrrrr', 'rwrrwr', 'rrrrrr', 'rkkkkr', 'rrrrrr', 'rwrrwr', 'rrrrrr']
const BUCKET = ['.wwwwww.', 'w......w', 'bbbbbbbb', '.bbbbbb.', '.bcbbbb.', '.bbbbbb.', '..bbbb..']
const GHOST = ['..###..', '.#####.', '##k#k##', '#######', '#######', '#######', '#.#.#.#']
const LAMP = ['.yy.', 'yyyy']

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.max(0, Math.min(STREAK_STEP_MAX, Math.round(step))))
}

// G8 : deux annonces sont espacées de ANNOUNCE_GAP au moins ; une annonce trop proche est abandonnée.
function announce(s, a, text, color) {
  if (a.t - s.announceT < ANNOUNCE_GAP) return
  s.announceT = a.t
  a.announce(text, color)
}

function isGhost(s, id) {
  return s.ghost[id] === true
}

function aliveIds(s, a) {
  return a.players
    .filter(function (p) {
      return !isGhost(s, p.id)
    })
    .map(function (p) {
      return p.id
    })
}

// Le vivant qui jouera après `id` dans l'ordre des tours du SDK (ordre des id), ou -1.
function nextAlive(s, a, id) {
  const n = a.players.length
  for (let step = 1; step < n; step++) {
    const o = (id + step) % n
    if (!isGhost(s, o) && a.connected(a.players[o])) return o
  }
  return -1
}

// NOTE 2026-11 : comptait k === 'bomb' et oubliait les dynamites remises (« bomb:3 ») : après un seau, le grand
// écran affichait AUCUNE avec des dynamites dans le wagon (aperçus). Celle qu'on est en train de cacher compte aussi.
function bombsLeft(s) {
  const held = s.phase === 'place' ? 1 : 0
  return held + s.deck.filter(function (k) {
    return kindOf(k) === 'bomb'
  }).length
}

function pickAction(s, a) {
  const pool = ACTIONS.slice()
  if (s.variant === 'PLUIE DE VOLS') for (let i = 1; i < VOL_WEIGHT_RAIN; i++) pool.push('vol')
  return pool[a.randInt(0, pool.length - 1)]
}

function newStats() {
  return { wins: 0, safe: 0, seau: 0, vol: 0, passe: 0, piege: 0, vengeance: 0, boom: 0 }
}

// Variante de la donne : tirée par a.rand, jamais la même que la précédente (option « Variantes »).
function pickVariant(s, a) {
  if (a.opt.variants !== true) return 'CLASSIQUE'
  const pool = VARIANTS.filter(function (v) {
    return v !== s.variant
  })
  return pool[a.randInt(0, pool.length - 1)]
}

// Le dernier au score (à égalité, le plus petit id), pour le rattrapage (E6).
function lastInScore(a) {
  let low = 0
  a.players.forEach(function (p) {
    if (a.score(p) < a.score(a.players[low])) low = p.id
  })
  return low
}

// Une dynamite remise porte l'id de qui l'a remise (« bomb:3 ») : PIÈGE si elle saute sur un autre.
function kindOf(card) {
  return card.slice(0, 4) === 'bomb' ? 'bomb' : card
}

function trapOwner(card) {
  return card.length > 5 ? parseInt(card.slice(5), 10) : -1
}

function perPlayer(a, value) {
  return a.players.map(function () {
    return value
  })
}

function initState(a) {
  return {
    donne: 0,
    variant: '',
    lastDonne: false,
    over: true,
    deck: [],
    deckVer: 0,
    draws: 0,
    hands: a.players.map(function () {
      return []
    }),
    ghost: perPlayer(a, false),
    extra: perPlayer(a, 0),
    haunter: perPlayer(a, -1),
    streak: perPlayer(a, 0),
    peek: perPlayer(a, null),
    stats: a.players.map(newStats),
    owner: -1,
    keep: false,
    phase: 'idle',
    debt: 0,
    cursor: 0,
    target: -1,
    choiceT: 0,
    holdX: 0,
    holdT: 0,
    lockT: 0,
    flip: null,
    last: null,
    donneT: 0,
    dealT: 0,
    endAt: -DONNE_WAIT,
    collapse: false,
    firstGhostT: -1,
    sudden: false,
    paidEnd: false,
    told: false,
    curHaunter: -1,
    lastTick: -1,
    announceT: -ANNOUNCE_GAP,
    sfxFrames: [],
  }
}

// Une donne neuve : tout le monde revit, une variante est tirée et annoncée, la pioche est battue.
function startDonne(s, a) {
  const n = a.players.length
  s.donne += 1
  s.variant = pickVariant(s, a)
  s.lastDonne = a.timeLeft < LAST_DONNE_AT
  s.over = false
  s.donneT = 0
  s.dealT = 0
  s.collapse = false
  s.firstGhostT = -1
  s.draws = 0
  s.deckVer += 1
  s.flip = null
  s.last = null
  s.ghost = perPlayer(a, false)
  s.extra = perPlayer(a, 0)
  s.haunter = perPlayer(a, -1)
  s.streak = perPlayer(a, 0)
  s.peek = perPlayer(a, null)
  const handSize = HAND_START + (s.variant === 'MAINS PLEINES' ? HAND_FULL_BONUS : 0)
  s.hands = a.players.map(function () {
    const hand = ['seau']
    for (let i = 0; i < handSize; i++) hand.push(pickAction(s, a))
    return hand
  })
  // Rattrapage (E6) : à partir de la 2e donne, le dernier au score reçoit une PASSE de plus.
  if (s.donne > 1) s.hands[lastInScore(a)].push('passe')
  const bombs = n - 1 + (s.variant === 'BOMBE EN PLUS' ? 1 : 0)
  const actions = Math.min(DECK_ACTIONS_BASE + n, DECK_MAX - bombs)
  const deck = []
  for (let i = 0; i < bombs; i++) deck.push('bomb')
  for (let i = 0; i < actions; i++) deck.push(pickAction(s, a))
  s.deck = a.shuffle(deck)
  if (s.lastDonne) announce(s, a, 'DERNIERE DONNE', 'yellow')
  else announce(s, a, s.variant, 'cyan')
  playSfx(s, a, 'power')
  // C5 : la première donne redit à chacun le rôle du bouton ; les téléphones montrent la main (N7).
  if (!s.told) {
    s.told = true
    a.players.forEach(function (p) {
      a.tell(p, 'A = JOUER / PIOCHER')
    })
  }
}

function activeAlive(s, a) {
  return aliveIds(s, a).filter(function (id) {
    return a.connected(a.players[id])
  })
}

function presentCount(a) {
  return a.players.filter(function (p) {
    return a.connected(p)
  }).length
}

// Attente à un seul présent (beginTurn) : dès qu'un joueur revient, la main passe et la donne suivante commence,
// sans attendre la fin du chrono du tour vide.
// Pause après une donne close par le chrono : le même joueur reprend un tour neuf, chrono plein (keepTurn).
function resumeIfBack(s, a) {
  const p = a.turn.player
  if (!p || s.owner !== p.id || a.turn.resolving) return
  if (s.phase === 'wait' && presentCount(a) >= 2) a.endTurn(0)
  else if (s.phase === 'pause' && a.t - s.endAt >= DONNE_WAIT) a.keepTurn(0)
}

function playerX(a, id) {
  return Math.round((a.W / a.players.length) * (id + 0.5))
}

// Titres de fin (E15, T9) : chacun prend le titre de sa meilleure statistique, sans doublon tant que possible ;
// qui n'a rien fait de notable reste MINEUR PRUDENT. Recalculés après chaque donne et juste avant la fin.
function computeAwards(s, a) {
  const entries = []
  a.players.forEach(function (p) {
    AWARD_STATS.forEach(function (key, k) {
      const v = s.stats[p.id][key]
      if (v > 0) entries.push({ id: p.id, k: k, v: v })
    })
  })
  entries.sort(function (x, y) {
    return y.v - x.v || x.k - y.k || x.id - y.id
  })
  const title = perPlayer(a, -1)
  const taken = AWARD_STATS.map(function () {
    return false
  })
  entries.forEach(function (e) {
    if (title[e.id] < 0 && !taken[e.k]) {
      title[e.id] = e.k
      taken[e.k] = true
    }
  })
  entries.forEach(function (e) {
    if (title[e.id] < 0) title[e.id] = e.k
  })
  a.players.forEach(function (p) {
    a.award(p, title[p.id] >= 0 ? AWARD_TITLES[title[p.id]] : AWARD_FALLBACK)
  })
}

// Fin de donne : les survivants présents marquent, puis la main passe ; la donne suivante (ou la fin de la
// manche) commence au tour d'après, le temps de voir les points (M8).
function endDonne(s, a, auto) {
  s.over = true
  s.endAt = a.t
  s.phase = 'over'
  // La dynamite qui vient de sauter reste à l'écran le temps de la pause (startDonne la retire).
  const points = s.lastDonne ? LAST_SURVIVOR_POINTS : SURVIVOR_POINTS
  activeAlive(s, a).forEach(function (id) {
    s.stats[id].wins += 1
    a.addScore(a.players[id], points)
    a.popup(playerX(a, id), PLAYER_ROW_Y - 16, '+' + points, 'yellow')
    a.burst(playerX(a, id), PLAYER_ROW_Y, 'yellow', 20)
  })
  playSfx(s, a, 'power')
  computeAwards(s, a)
  if (!auto && a.turn && a.turn.player) a.endTurn(DONNE_WAIT)
}

// À FINAL_PAY_AT de la fin, chaque vivant de la donne en cours touche son bonus de fin (D6, E6).
function finalPay(s, a) {
  if (s.paidEnd) return
  s.paidEnd = true
  if (!s.over) {
    activeAlive(s, a).forEach(function (id) {
      a.addScore(a.players[id], FINAL_ALIVE_POINTS)
      a.popup(playerX(a, id), PLAYER_ROW_Y - 16, '+' + FINAL_ALIVE_POINTS, 'yellow')
    })
  }
  computeAwards(s, a)
}

// Garde-fou de durée : passé COLLAPSE_AFTER secondes de donne, une carte sûre quitte le fond du wagon à chaque
// tour ; la pioche se resserre sur la dynamite et la donne finit en quelques tours.
function ghostWait(s) {
  return s.firstGhostT < 0 ? 0 : s.donneT - s.firstGhostT
}

// Éboulement (B11) : le premier fantôme ne patiente jamais plus de GHOST_MAX ; les vivants se partagent la donne.
function caveIn(s, a) {
  a.shake(SHAKE_BOOM, 0.6)
  playSfx(s, a, 'boom')
  announce(s, a, 'EBOULEMENT', 'orange')
  endDonne(s, a, false)
}

function collapseStep(s, a) {
  if (s.donneT < COLLAPSE_AFTER && ghostWait(s) < GHOST_COLLAPSE) return
  if (!s.collapse) {
    s.collapse = true
    announce(s, a, 'EFFONDREMENT', 'orange')
  }
  for (let i = 0; i < s.deck.length; i++) {
    if (kindOf(s.deck[i]) !== 'bomb') {
      s.deck.splice(i, 1)
      s.deckVer += 1
      a.shake(2, 0.3)
      return
    }
  }
}

function safePoints(s) {
  return s.sudden ? SUDDEN_SAFE_POINTS : SAFE_POINTS
}

// Croix : un appui avance d'un cran ; maintenue, elle répète, sans appui chronométré (C12).
function stepDir(s, a, p) {
  const input = a.input(p)
  const d = input.x !== 0 ? input.x : input.y
  const fresh = d !== s.holdX
  s.holdX = d
  if (d === 0) return 0
  s.holdT = fresh ? 0 : s.holdT + a.dt
  if (fresh) return d
  if (s.holdT < REPEAT_DELAY) return 0
  s.holdT -= REPEAT_EVERY
  return d
}

function cycle(list, current, d) {
  if (list.length === 0) return -1
  const i = list.indexOf(current)
  return list[(((i < 0 ? 0 : i + d) % list.length) + list.length) % list.length]
}

// Un appui refusé se dit tout de suite (C8) : petit texte au-dessus du joueur et son « bounce ».
function refuse(s, a, p, text) {
  a.popup(playerX(a, p.id), PLAYER_ROW_Y - 16, text, 'white')
  playSfx(s, a, 'bounce')
}

function endMyTurn(s, a, wait, auto) {
  s.phase = 'idle'
  s.debt = 0
  if (!auto) a.endTurn(wait)
}

function stealTargets(s, a, id) {
  return aliveIds(s, a).filter(function (o) {
    return o !== id && s.hands[o].length > 0
  })
}

function hauntTargets(s, a) {
  return aliveIds(s, a)
}

// Le fantôme vise d'abord le meneur au score parmi les vivants.
function leaderAlive(s, a) {
  let best = -1
  aliveIds(s, a).forEach(function (id) {
    if (best < 0 || a.score(a.players[id]) > a.score(a.players[best])) best = id
  })
  return best
}

function playCard(s, a, p, index) {
  const hand = s.hands[p.id]
  const card = hand[index]
  if (card === 'seau') return refuse(s, a, p, 'GARDE-LE')
  if (card === 'vol' && stealTargets(s, a, p.id).length === 0) return refuse(s, a, p, 'PERSONNE')
  hand.splice(index, 1)
  s.cursor = Math.min(s.cursor, hand.length)
  s.last = { kind: card, pid: p.id, target: -1, t: 0 }
  s.lockT = PLAY_LOCK
  playSfx(s, a, 'blip')
  if (card === 'passe') {
    s.stats[p.id].passe += 1
    s.debt -= 1
    if (s.debt <= 0) endMyTurn(s, a, PASS_WAIT, false)
  } else if (card === 'attaque') {
    const next = nextAlive(s, a, p.id)
    if (next >= 0) s.extra[next] = Math.min(DEBT_EXTRA_MAX, s.extra[next] + 1)
    s.last.target = next
    endMyTurn(s, a, PASS_WAIT, false)
  } else if (card === 'regard') {
    s.peek[p.id] = { ver: s.deckVer, draws: s.draws, cards: s.deck.slice(-PEEK_COUNT).reverse().map(kindOf) }
    a.tell(p, 'REGARDE TON ÉCRAN')
  } else if (card === 'melange') {
    s.deck = a.shuffle(s.deck)
    s.deckVer += 1
    a.shake(2, 0.3)
  } else if (card === 'vol') {
    s.phase = 'steal'
    s.target = stealTargets(s, a, p.id)[0]
  }
}

// VOL : une carte au hasard chez le vivant visé ; une main pleine la défausse.
function stealFrom(s, a, p, victim) {
  const from = s.hands[victim]
  s.phase = 'play'
  s.last = { kind: 'vol', pid: p.id, target: victim, t: 0 }
  if (from.length === 0) return
  const card = from.splice(a.randInt(0, from.length - 1), 1)[0]
  if (s.hands[p.id].length < HAND_MAX) s.hands[p.id].push(card)
  s.stats[p.id].vol += 1
  a.popup(playerX(a, victim), PLAYER_ROW_Y - 16, 'VOL !', 'yellow')
  playSfx(s, a, 'hit')
  a.tell(a.players[victim], "ON T'A VOLE")
}

// Le fantôme hante un vivant : une pioche de plus à son prochain tour, VENGEANCE s'il saute.
function haunt(s, a, p, target, auto) {
  if (target >= 0 && !isGhost(s, target)) {
    s.extra[target] = Math.min(DEBT_EXTRA_MAX, s.extra[target] + 1)
    s.haunter[target] = p.id
    s.last = { kind: 'haunt', pid: p.id, target: target, t: 0 }
    a.popup(playerX(a, target), PLAYER_ROW_Y - 16, 'HANTE', 'purple')
    playSfx(s, a, 'hit')
  }
  endMyTurn(s, a, PASS_WAIT, auto)
}

// Après chaque pioche réglée : encore une dette (ATTAQUE, hantise) et le joueur continue, sinon la main passe.
function afterDraw(s, a, p, auto) {
  s.debt -= 1
  if (s.debt > 0) {
    s.phase = 'play'
    return
  }
  endMyTurn(s, a, SAFE_WAIT, auto)
}

// La dynamite éteinte retourne dans le wagon, en secret, à la profondeur choisie (N4 : jamais sur la télé).
function placeBomb(s, a, p, choice, auto) {
  const len = s.deck.length
  let at = len
  if (choice === 1) at = Math.max(0, len - 1)
  else if (choice === 2) at = Math.max(0, len - 2)
  else if (choice === 3) at = 0
  else if (choice === PLACE_RANDOM) at = a.randInt(0, len)
  s.deck.splice(at, 0, 'bomb:' + p.id)
  s.deckVer += 1
  s.last = { kind: 'place', pid: p.id, target: -1, t: 0 }
  playSfx(s, a, 'blip')
  afterDraw(s, a, p, auto)
}

// La carte du dessus sort du wagon ; elle se révèle après FUSE_SECONDS de mèche (E11), dans update.
function drawTop(s, a, p, auto) {
  if (s.deck.length === 0) return endMyTurn(s, a, PASS_WAIT, auto)
  s.flip = { pid: p.id, card: s.deck.pop(), t: 0, done: false }
  s.draws += 1
  s.phase = 'reveal'
  playSfx(s, a, 'blip')
}

function explode(s, a, p, card, auto) {
  const x = playerX(a, p.id)
  s.ghost[p.id] = true
  if (s.firstGhostT < 0) s.firstGhostT = s.donneT
  s.streak[p.id] = 0
  s.stats[p.id].boom += 1
  s.peek[p.id] = null
  a.burst(x, PLAYER_ROW_Y, 'orange', 40)
  a.burst(x, PLAYER_ROW_Y - 8, 'red', 30)
  a.shake(SHAKE_BOOM, 0.5)
  a.rumble(p, 400)
  a.popup(x, PLAYER_ROW_Y - 24, 'BOUM', 'red')
  playSfx(s, a, 'boom')
  a.tell(p, 'TU ES FANTÔME')
  const owner = trapOwner(card)
  if (owner >= 0 && owner < a.players.length && owner !== p.id) {
    a.addScore(a.players[owner], TRAP_POINTS)
    s.stats[owner].piege += 1
    a.popup(playerX(a, owner), PLAYER_ROW_Y - 16, 'PIEGE +' + TRAP_POINTS, 'yellow')
  }
  const h = s.curHaunter
  if (h >= 0 && h < a.players.length && h !== p.id) {
    a.addScore(a.players[h], REVENGE_POINTS)
    s.stats[h].vengeance += 1
    a.popup(playerX(a, h), PLAYER_ROW_Y - 16, 'VENGEANCE +' + REVENGE_POINTS, 'purple')
  }
  s.curHaunter = -1
  if (activeAlive(s, a).length <= 1) return endDonne(s, a, auto)
  if (activeAlive(s, a).length === 2) announce(s, a, 'DUEL', 'yellow')
  endMyTurn(s, a, BOOM_WAIT, auto)
}

function resolveFlip(s, a, p, auto) {
  const f = s.flip
  f.done = true
  f.t = Math.max(f.t, FUSE_SECONDS)
  const kind = kindOf(f.card)
  const x = playerX(a, p.id)
  if (kind !== 'bomb') {
    if (s.hands[p.id].length < HAND_MAX) s.hands[p.id].push(kind)
    s.stats[p.id].safe += 1
    s.streak[p.id] += 1
    const pts = safePoints(s)
    a.addScore(p, pts)
    a.popup(x, PLAYER_ROW_Y - 16, '+' + pts, 'green')
    playSfx(s, a, 'coin', s.streak[p.id] - 1)
    s.lockT = PLAY_LOCK
    return afterDraw(s, a, p, auto)
  }
  const bucket = s.hands[p.id].indexOf('seau')
  if (bucket < 0) return explode(s, a, p, f.card, auto)
  s.hands[p.id].splice(bucket, 1)
  s.stats[p.id].seau += 1
  a.burst(x, PLAYER_ROW_Y - 10, 'blue', 24)
  a.popup(x, PLAYER_ROW_Y - 16, 'OUF !', 'blue')
  playSfx(s, a, 'power')
  if (auto) return placeBomb(s, a, p, PLACE_RANDOM, true)
  // Remise secrète : le chrono repart (keepTurn) et le jeu ferme le choix au bout de CHOICE_SECONDS (M3).
  s.phase = 'place'
  s.cursor = PLACE_RANDOM
  s.choiceT = 0
  s.keep = true
  a.tell(p, 'CACHE LA DYNAMITE')
  a.keepTurn(0)
}

// Début de chaque tour SDK, y compris quand le même joueur reprend la main pour cacher la dynamite (§12).
function beginTurn(s, p, a) {
  // Titres provisoires à chaque tour : une manche close par le SDK (départs, chrono) garde des titres à jour (E15).
  computeAwards(s, a)
  if (s.keep && s.owner === p.id) {
    s.keep = false
    return
  }
  s.keep = false
  // Un tour coupé (joueur parti) ne perd rien : la carte en vol retourne au wagon, la dynamite se cache au hasard.
  // La pioche redevient celle d'avant le tirage : ce que REGARD a montré reste vrai.
  if (s.flip && !s.flip.done) {
    s.deck.push(s.flip.card)
    s.draws -= 1
    s.flip = null
  }
  if (s.phase === 'place' && s.owner >= 0 && s.owner !== p.id) {
    s.deck.splice(a.randInt(0, s.deck.length), 0, 'bomb:' + s.owner)
    s.deckVer += 1
  }
  if (s.over) {
    // NOTE 2026-11 : une donne close par le chrono (timeout, dynamite piochée d'office) passait aussitôt à la
    // suivante : ni BOUM ni points visibles. Le joueur attend DONNE_WAIT, puis reprend un tour neuf (resumeIfBack).
    // Moitié du délai : après a.endTurn(DONNE_WAIT), a.t - s.endAt vaut DONNE_WAIT aux arrondis près.
    if (a.t - s.endAt < DONNE_WAIT / 2) {
      s.owner = p.id
      s.phase = 'pause'
      return
    }
    // La donne dite DERNIERE clôt la manche, quel que soit le temps restant : jamais deux « dernières » de suite.
    if (s.donne > 0 && (s.lastDonne || a.timeLeft < END_IF_LEFT)) {
      finalPay(s, a)
      a.end()
      return
    }
    // NOTE 2026-11 : seul présent après des départs (B7), chaque tour ouvrait et refermait une donne, +5 et une
    // annonce toutes les 1,5 s (manche « mixte » du validateur). On ne donne plus à un seul mineur : la main tourne
    // à vide jusqu'à un retour (resumeIfBack).
    if (presentCount(a) < 2) {
      s.owner = p.id
      s.phase = 'wait'
      return
    }
    startDonne(s, a)
  }
  s.owner = p.id
  s.target = -1
  s.choiceT = 0
  s.lockT = 0
  s.holdX = 0
  s.debt = 0
  s.curHaunter = -1
  if (isGhost(s, p.id)) {
    s.phase = 'haunt'
    s.target = leaderAlive(s, a)
    return
  }
  s.debt = 1 + s.extra[p.id]
  s.extra[p.id] = 0
  s.curHaunter = s.haunter[p.id]
  s.haunter[p.id] = -1
  s.phase = 'play'
  // Le curseur part sur PIOCHER : un débutant qui appuie sur A joue un coup permis (E2).
  s.cursor = s.hands[p.id].length
  collapseStep(s, a)
}

// Chrono tombé (M6) : on finit le coup en cours, puis on pioche ce qui est dû (seau d'office, remise au hasard).
function onTimeout(s, p, a) {
  if (s.owner !== p.id || s.over) return
  if (s.phase === 'haunt') return haunt(s, a, p, s.target >= 0 ? s.target : leaderAlive(s, a), true)
  if (s.phase === 'place') placeBomb(s, a, p, PLACE_RANDOM, true)
  if (s.phase === 'steal') stealFrom(s, a, p, s.target)
  if (s.phase === 'reveal' && s.flip && !s.flip.done) resolveFlip(s, a, p, true)
  for (let guard = 0; guard <= DEBT_EXTRA_MAX + 1 && s.phase === 'play' && !s.over; guard++) {
    drawTop(s, a, p, true)
    if (s.phase === 'reveal') resolveFlip(s, a, p, true)
  }
  if (!s.over) s.phase = 'idle'
}

function playTurn(s, a, p) {
  if (s.phase === 'reveal') return
  const d = stepDir(s, a, p)
  const press = a.pressed(p, 'a')
  if (s.phase === 'haunt' || s.phase === 'steal') {
    const list = s.phase === 'haunt' ? hauntTargets(s, a) : stealTargets(s, a, p.id)
    if (list.length === 0) {
      if (s.phase === 'haunt') haunt(s, a, p, -1, false)
      else s.phase = 'play'
      return
    }
    if (list.indexOf(s.target) < 0) s.target = list[0]
    if (d !== 0) s.target = cycle(list, s.target, d)
    if (!press) return
    if (s.phase === 'haunt') haunt(s, a, p, s.target, false)
    else stealFrom(s, a, p, s.target)
    return
  }
  if (s.phase === 'place') {
    if (d !== 0) s.cursor = a.clamp(s.cursor + d, 0, PLACES.length - 1)
    if (press) placeBomb(s, a, p, s.cursor, false)
    return
  }
  if (s.phase !== 'play') return
  const slots = s.hands[p.id].length + 1
  if (d !== 0) s.cursor = a.clamp(s.cursor + d, 0, slots - 1)
  if (!press) return
  if (s.lockT > 0) return refuse(s, a, p, 'ATTENDS')
  if (s.cursor >= slots - 1) return drawTop(s, a, p, false)
  playCard(s, a, p, s.cursor)
}

// Fin de manche : MORT SUBITE (cartes sûres doublées), tic des 10 dernières secondes (D7), bonus de fin.
function updateClock(s, a) {
  // NOTE 2026-11 : une donne commencée avant LAST_DONNE_AT pouvait finir sous END_IF_LEFT et clore la manche sans
  // avoir été dite dernière (aperçus : fin à 28 s du terme, survivants à +5). Elle le devient dès END_IF_LEFT.
  if (!s.over && s.donne > 0 && !s.lastDonne && a.timeLeft < END_IF_LEFT) {
    s.lastDonne = true
    announce(s, a, 'DERNIERE DONNE', 'yellow')
  }
  if (a.opt.sudden === true && !s.sudden && a.timeLeft <= SUDDEN_AT) {
    s.sudden = true
    announce(s, a, 'MORT SUBITE', 'red')
    playSfx(s, a, 'power')
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
  if (a.timeLeft <= FINAL_PAY_AT) finalPay(s, a)
}

// Un départ peut laisser un seul vivant présent : la donne se clôt aussi hors du tour qui fait sauter.
function checkDonne(s, a) {
  if (s.over || s.donne === 0 || s.phase === 'reveal' || s.phase === 'place') return
  if (activeAlive(s, a).length <= 1) endDonne(s, a, false)
}

function updateRound(s, a) {
  s.donneT += a.dt
  s.dealT += a.dt
  s.lockT = Math.max(0, s.lockT - a.dt)
  if (s.last) s.last.t += a.dt
  if (s.flip) {
    s.flip.t += a.dt
    if (s.flip.done && s.flip.t > FUSE_SECONDS + LAST_CARD_SECONDS) s.flip = null
  }
  updateClock(s, a)
  if (s.over) return resumeIfBack(s, a)
  const p = a.turn.player
  if (!p || s.owner !== p.id) return checkDonne(s, a)
  if (s.phase === 'reveal' && s.flip && !s.flip.done) {
    if (s.flip.t >= FUSE_SECONDS) resolveFlip(s, a, p, false)
    return
  }
  if (a.turn.resolving) return
  const tooLong = ghostWait(s) >= GHOST_MAX || s.donneT >= DONNE_MAX
  if ((s.phase === 'play' || s.phase === 'haunt') && tooLong) return caveIn(s, a)
  if (s.phase === 'place' || s.phase === 'haunt') {
    s.choiceT += a.dt
    if (s.choiceT >= CHOICE_SECONDS) {
      if (s.phase === 'place') placeBomb(s, a, p, PLACE_RANDOM, false)
      else haunt(s, a, p, s.target >= 0 ? s.target : leaderAlive(s, a), false)
      return
    }
  }
  playTurn(s, a, p)
  checkDonne(s, a)
}

// B5 : le décor prend `fallback` quand un joueur de la manche porte déjà la couleur `hex`.
function decorColor(a, name, hex, fallback) {
  const taken = a.players.some(function (p) {
    return p.color === hex
  })
  return taken ? fallback : name
}

function alertColor(a) {
  return decorColor(a, 'red', RED_PLAYER_HEX, 'white')
}

// Face d'une carte : cadre à la couleur de son sens (F7), lettre, ou pictogramme pour la dynamite et le seau.
function drawFace(g, kind, x, y, w, h, size) {
  const info = CARDS[kind] || CARDS.passe
  g.rect(x, y, w, h, 'panel')
  g.frame(x, y, w, h, info.color)
  const mid = Math.round(x + w / 2)
  if (kind === 'bomb') g.sprite(DYNAMITE, mid - 3 * size, Math.round(y + h / 2 - 5 * size), { scale: size })
  else if (kind === 'seau') g.sprite(BUCKET, mid - 4 * size, Math.round(y + h / 2 - 3.5 * size), { scale: size })
  else g.text(info.letter, mid, Math.round(y + h / 2 - 3.5 * size), info.color, { size: size, align: 'center' })
}

function drawBack(g, x, y, w, h, color) {
  g.rect(x, y, w, h, 'panel')
  g.frame(x, y, w, h, color)
  g.frame(x + 2, y + 2, w - 4, h - 4, 'gray')
}

// Galerie de mine : poutres de bois, rails, cadre ; il passe au rouge et clignote dans la tension finale (D7).
function drawMine(s, g, a) {
  g.clear('bg')
  g.alpha(0.35)
  for (let x = 24; x < a.W; x += 68) {
    g.rect(x, a.top + 4, 4, 112, 'gray')
    g.rect(x - 6, a.top + 4, 16, 3, 'gray')
  }
  g.alpha(1)
  g.line(EDGE + 4, WAGON_Y + WAGON_H + 9, a.W - EDGE - 4, WAGON_Y + WAGON_H + 9, 'gray')
  const hot = s.sudden || a.timeLeft <= LAST_SECONDS
  const blink = hot && Math.floor(a.t * ALERT_HZ * 2) % 2 === 0
  g.glow(true)
  g.frame(EDGE, a.top + 1, a.W - 2 * EDGE, a.H - a.top - 3, blink ? alertColor(a) : decorColor(a, 'purple', PURPLE_PLAYER_HEX, 'blue'))
  g.glow(false)
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (venue.length > 0) g.text(venue, VENUE_X, VENUE_Y, 'gray')
  if (s.donne > 0) g.text(s.variant, a.W / 2, VARIANT_Y, 'cyan', { align: 'center' })
  if (s.sudden) g.text('MORT SUBITE', a.W - VENUE_X, VENUE_Y, 'red', { align: 'right' })
  else if (s.lastDonne) g.text('DERNIERE DONNE', a.W - VENUE_X, VENUE_Y, 'yellow', { align: 'right' })
}

// Le wagon de caisses est la pioche : une caisse par carte, il maigrit à vue (tension lisible de loin).
function drawWagon(s, g, a) {
  const shake = s.phase === 'place' && a.frame % 6 < 3 ? 1 : 0
  const x0 = WAGON_X + shake
  const n = s.deck.length
  const perRow = 8
  for (let i = 0; i < n; i++) {
    const col = i % perRow
    const row = Math.floor(i / perRow)
    const cx = x0 + 4 + col * (CRATE_W + 1)
    const cy = WAGON_Y + WAGON_H - 4 - (row + 1) * (CRATE_H + 1)
    g.rect(cx, cy, CRATE_W, CRATE_H, i === n - 1 ? 'white' : 'gray')
  }
  g.rect(x0, WAGON_Y + WAGON_H - 4, WAGON_W, 10, 'panel')
  g.frame(x0, WAGON_Y + WAGON_H - 4, WAGON_W, 10, 'white')
  g.circle(x0 + 12, WAGON_Y + WAGON_H + 7, 4, 'gray')
  g.circle(x0 + WAGON_W - 12, WAGON_Y + WAGON_H + 7, 4, 'gray')
  g.text(n + (n > 1 ? ' CARTES' : ' CARTE'), WAGON_X + WAGON_W / 2, WAGON_Y + WAGON_H + 14, 'white', { align: 'center' })
  // RADAR : la carte du dessus est montrée à tous.
  if (s.variant === 'RADAR' && n > 0 && !s.over) {
    drawFace(g, kindOf(s.deck[n - 1]), WAGON_X + WAGON_W + 6, WAGON_Y - 2, 16, 22, 1)
    g.text('DESSUS', WAGON_X + WAGON_W + 14, WAGON_Y - 10, 'gray', { align: 'center' })
  }
  if (s.phase === 'place' && s.owner >= 0) {
    // Au-dessus de l'étiquette DESSUS du RADAR (y = WAGON_Y - 10), qu'elle chevauchait.
    g.text('DYNAMITE CACHEE...', WAGON_X + WAGON_W / 2, WAGON_Y - 24, 'orange', { align: 'center' })
  } else if (s.phase === 'wait') {
    g.text('EN ATTENTE', WAGON_X + WAGON_W / 2, WAGON_Y - 24, 'white', { align: 'center' })
  }
}

// Le risque est toujours affiché (E11) : dynamites restantes et « 1 SUR N ».
function drawRisk(s, g, a) {
  const bombs = bombsLeft(s)
  const n = s.deck.length + (s.phase === 'place' ? 1 : 0)
  g.sprite(DYNAMITE, RISK_X - 6, RISK_Y, { scale: 2 })
  g.text('X' + bombs, RISK_X + 10, RISK_Y + 6, 'red', { size: 2 })
  const label = bombs > 0 && n > 0 ? '1 SUR ' + Math.max(1, Math.round(n / bombs)) : 'AUCUNE'
  g.text(label, RISK_X + 8, RISK_Y + 26, 'orange', { align: 'center' })
  const w = 48
  g.frame(RISK_X - 16, RISK_Y + 36, w, 5, 'gray')
  if (n > 0) g.rect(RISK_X - 15, RISK_Y + 37, Math.max(1, Math.round(((w - 2) * bombs) / n)), 3, 'red')
}

// La dernière carte jouée, en grand, reliée à qui l'a jouée et à sa cible : on voit qui a fait quoi (T13).
function drawLast(s, g, a) {
  const last = s.last
  if (!last || last.t >= LAST_CARD_SECONDS || last.pid < 0 || last.pid >= a.players.length) return
  const owner = a.players[last.pid]
  if (last.target >= 0 && last.target < a.players.length) {
    g.alpha(0.6)
    g.line(LAST_X, LAST_Y + 32, playerX(a, last.target), FAN_Y - 6, 'white')
    g.alpha(1)
  }
  if (last.kind === 'haunt') {
    g.sprite(GHOST, LAST_X - 7, LAST_Y + 4, { scale: 2, color: owner.color })
    g.text('HANTE', LAST_X, LAST_Y + 36, 'purple', { align: 'center' })
    return
  }
  if (!CARDS[last.kind]) return
  g.alpha(0.6)
  g.line(LAST_X, LAST_Y + 32, playerX(a, last.pid), FAN_Y - 6, owner.color)
  g.alpha(1)
  drawFace(g, last.kind, LAST_X - 12, LAST_Y, 24, 32, 2)
  g.text(CARDS[last.kind].name, LAST_X, LAST_Y + 36, CARDS[last.kind].color, { align: 'center' })
}

// La carte piochée vole du wagon vers le mineur, mèche qui grésille ; seule la dynamite se montre à tous.
function drawFlip(s, g, a) {
  const f = s.flip
  if (!f || f.pid < 0 || f.pid >= a.players.length) return
  const k = Math.min(1, f.t / FUSE_SECONDS)
  const x = Math.round(a.lerp(WAGON_X + WAGON_W / 2, playerX(a, f.pid), k))
  const y = Math.round(a.lerp(WAGON_Y, FLIP_Y, k))
  if (!f.done) {
    drawBack(g, x - 8, y - 11, 16, 22, 'white')
    g.circle(x + 7, y - 12, 2, a.frame % 8 < 4 ? 'orange' : 'yellow')
    return
  }
  if (kindOf(f.card) === 'bomb') {
    g.glow(true)
    g.sprite(DYNAMITE, x - 9, y - 15, { scale: 3 })
    g.glow(false)
  } else {
    drawBack(g, x - 8, y - 11, 16, 22, 'green')
  }
}

function tagX(a, id) {
  return a.clamp(playerX(a, id), EDGE + TAG_HALF_MAX, a.W - EDGE - TAG_HALF_MAX)
}

// Chaque mineur : avatar casqué à lampe (fantôme pâli s'il a sauté), éventail de dos de ses cartes, pioches
// en plus qu'il devra faire, pseudo dessous (B6) ; le joueur du tour cerclé, la cible du curseur montrée (M7).
function drawPlayers(s, g, a) {
  const n = a.players.length
  const size = n >= SMALL_FROM ? AVATAR_SMALL : AVATAR_SIZE
  const rows = n > 4 ? 2 : 1
  const current = a.turn ? a.turn.player : null
  const aiming = s.phase === 'haunt' || s.phase === 'steal'
  a.players.forEach(function (p) {
    const x = playerX(a, p.id)
    g.alpha(a.connected(p) ? 1 : 0.3)
    if (isGhost(s, p.id)) {
      g.alpha(a.connected(p) ? 0.55 : 0.25)
      g.sprite(GHOST, x - 7, PLAYER_ROW_Y - 7, { scale: 2, color: p.color })
    } else {
      g.avatar(p, x, PLAYER_ROW_Y, size)
      g.sprite(LAMP, x - 4, Math.round(PLAYER_ROW_Y - size / 2 - 4), { scale: 2 })
    }
    g.alpha(1)
    const count = Math.min(FAN_MAX, s.hands[p.id].length)
    const left = x - Math.round((count * 3 + 1) / 2) - 3
    for (let i = 0; i < count; i++) g.frame(left + i * 3, FAN_Y, 4, 7, 'white')
    if (count > 0) g.text(String(s.hands[p.id].length), left + count * 3 + 4, FAN_Y, 'white')
    if (s.extra[p.id] > 0) g.text('+' + s.extra[p.id], x + size / 2 + 3, PLAYER_ROW_Y - 3, 'orange')
    if (current && current.id === p.id) g.ring(x, PLAYER_ROW_Y, size / 2 + 3, p.color)
    if (aiming && s.target === p.id && current) {
      g.ring(x, PLAYER_ROW_Y, size / 2 + 5, 'white')
      g.poly([[x - 4, FAN_Y - 8], [x + 4, FAN_Y - 8], [x, FAN_Y - 3]], current.color)
    }
    g.tag(p, tagX(a, p.id), TAG_Y + (p.id % rows) * TAG_ROW_GAP)
  })
}

// Distribution de la donne : une carte de dos à la couleur de chaque mineur file du wagon vers son éventail.
function drawDeal(s, g, a) {
  if (s.donne === 0 || s.over) return
  a.players.forEach(function (p) {
    const k = (s.dealT - p.id * DEAL_STAGGER) / DEAL_FLY
    if (k <= 0 || k >= 1) return
    const x = Math.round(a.lerp(WAGON_X + WAGON_W / 2, playerX(a, p.id), k))
    const y = Math.round(a.lerp(WAGON_Y, FAN_Y, k))
    drawBack(g, x - 5, y - 7, 10, 14, p.color)
  })
}

function drawRound(s, g, a) {
  drawMine(s, g, a)
  drawWagon(s, g, a)
  drawRisk(s, g, a)
  drawLast(s, g, a)
  drawPlayers(s, g, a)
  drawDeal(s, g, a)
  drawFlip(s, g, a)
}

// Ce que REGARD a montré au joueur id et qui est encore vrai : la pioche n'a été ni battue ni retouchée.
function knownTop(s, id) {
  const pk = s.peek[id]
  if (!pk || pk.ver !== s.deckVer) return []
  const gone = s.draws - pk.draws
  return gone >= 0 ? pk.cards.slice(gone) : []
}

function phoneSlotX(slots, i) {
  return Math.round((160 - slots * (PH_CARD_W + PH_CARD_GAP) + PH_CARD_GAP) / 2) + i * (PH_CARD_W + PH_CARD_GAP)
}

function drawPhoneCentered(g, a, lines, sprite, color) {
  if (sprite) g.sprite(sprite, a.PW / 2 - 7, 10, { scale: 2, color: color })
  g.text(lines[0], a.PW / 2, 34, 'white', { size: 2, align: 'center' })
  g.text(lines[1], a.PW / 2, 56, 'gray', { align: 'center' })
  if (lines[2]) g.text(lines[2], a.PW / 2, 68, 'gray', { align: 'center' })
}

// Remise de la dynamite : cinq profondeurs, le curseur à la couleur du joueur ; seul lui les voit (N4).
function drawPhonePlace(s, g, p, a) {
  g.text('CACHE LA DYNAMITE', a.PW / 2, PH_TITLE_Y, 'orange', { align: 'center' })
  g.sprite(DYNAMITE, a.PW / 2 - 6, 18, { scale: 2 })
  PLACES.forEach(function (label, i) {
    const x = i < 3 ? 2 + i * 53 : 28 + (i - 3) * 53
    const y = i < 3 ? 44 : 62
    const on = i === s.cursor
    g.rect(x, y, 50, 14, 'black')
    g.frame(x, y, 50, 14, on ? p.color : 'gray')
    if (on) g.frame(x + 1, y + 1, 48, 12, p.color)
    g.text(label, x + 25, y + 4, on ? 'white' : 'gray', { align: 'center' })
  })
  g.text('CROIX PUIS A', a.PW / 2, PH_LINE_Y, 'gray', { align: 'center' })
}

// La main : une carte par case, PIOCHER en dernier ; au tour du joueur, le curseur et le sens de la carte visée.
function drawPhoneHand(s, g, p, a, mine, myTurn) {
  const hand = s.hands[p.id]
  const slots = hand.length + (mine ? 1 : 0)
  for (let i = 0; i < slots; i++) {
    const x = phoneSlotX(slots, i)
    if (i < hand.length) drawFace(g, hand[i], x, PH_HAND_Y, PH_CARD_W, PH_CARD_H, 1)
    else drawBack(g, x, PH_HAND_Y, PH_CARD_W, PH_CARD_H, 'white')
    if (mine && i === s.cursor) {
      g.frame(x - 1, PH_HAND_Y - 1, PH_CARD_W + 2, PH_CARD_H + 2, p.color)
      g.poly([[x + 3, PH_HAND_Y - 6], [x + PH_CARD_W - 3, PH_HAND_Y - 6], [x + PH_CARD_W / 2, PH_HAND_Y - 2]], p.color)
    }
  }
  if (!mine) {
    if (!myTurn) g.text('TU ATTENDS', a.PW / 2, PH_INFO_Y, 'white', { size: 2, align: 'center' })
    return
  }
  if (s.cursor >= hand.length) {
    g.text('PIOCHER', a.PW / 2, PH_INFO_Y, 'white', { size: 2, align: 'center' })
    g.text('ET FINIR TON TOUR', a.PW / 2, PH_HELP_Y, 'gray', { align: 'center' })
    return
  }
  const info = CARDS[hand[s.cursor]] || CARDS.passe
  g.text(info.name, a.PW / 2, PH_INFO_Y, info.color, { size: 2, align: 'center' })
  g.text(info.help, a.PW / 2, PH_HELP_Y, 'gray', { align: 'center' })
}

function drawPhoneKnown(s, g, p, a) {
  const seen = knownTop(s, p.id)
  if (seen.length === 0) return
  g.text('DESSUS :', 8, PH_LINE_Y, 'gray')
  seen.forEach(function (kind, i) {
    const info = CARDS[kind] || CARDS.passe
    g.text(info.letter, 62 + i * 12, PH_LINE_Y, info.color)
  })
}

function drawPhone(s, g, p, a) {
  g.clear('panel')
  if (s.donne === 0) return drawPhoneCentered(g, a, ['PIOCHE', 'REGARDE LA TELE'], DYNAMITE, 'white')
  const current = a.turn ? a.turn.player : null
  const mine = current !== null && current.id === p.id && s.owner === p.id
  if (isGhost(s, p.id)) {
    const lines = mine ? ['FANTOME', 'HANTE UN VIVANT', 'CHOISIS SUR LA TELE'] : ['FANTOME', 'REGARDE LA TELE']
    return drawPhoneCentered(g, a, lines, GHOST, p.color)
  }
  if (mine && s.phase === 'place') return drawPhonePlace(s, g, p, a)
  let title = 'TA MAIN'
  // Consigne seulement quand A agit vraiment (pas pendant la carte qui vole ni la pause entre deux donnes).
  if (mine && s.phase === 'steal') title = 'VOL : VISE SUR LA TELE'
  else if (mine && s.phase === 'play') title = s.debt > 1 ? 'PIOCHE ' + s.debt + ' FOIS' : 'JOUE OU PIOCHE'
  g.text(title, a.PW / 2, PH_TITLE_Y, mine ? 'white' : 'gray', { align: 'center' })
  drawPhoneHand(s, g, p, a, mine && s.phase === 'play', mine)
  drawPhoneKnown(s, g, p, a)
}

// Pseudo-hasard pur (tour, identifiant) : le robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(a, p) {
  const noise = Math.sin(a.turn.number * HASH_MUL_TURN + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Robot (N9) : sa main, ce que REGARD lui a montré, le dessus en RADAR et les comptes publics du wagon.
function botGoal(s, a, p) {
  const hand = s.hands[p.id]
  const draw = hand.length
  const n = s.deck.length
  const known = knownTop(s, p.id)
  const upcoming = known.length > 0 ? known[0] : s.variant === 'RADAR' && n > 0 ? kindOf(s.deck[n - 1]) : ''
  const has = function (kind) {
    return hand.indexOf(kind)
  }
  if (upcoming !== '' && upcoming !== 'bomb') return draw
  if (upcoming === 'bomb') {
    if (has('passe') >= 0) return has('passe')
    if (has('attaque') >= 0) return has('attaque')
    if (has('melange') >= 0) return has('melange')
    return draw
  }
  const risk = bombsLeft(s) / Math.max(1, n)
  if (risk >= BOT_RISK_HIGH && has('attaque') >= 0) return has('attaque')
  if (risk >= BOT_RISK_HIGH && has('passe') >= 0) return has('passe')
  if (botNoise(a, p) < 0.25) return draw
  if (risk >= BOT_RISK_PEEK && has('regard') >= 0) return has('regard')
  const rich = stealTargets(s, a, p.id).some(function (o) {
    return s.hands[o].length >= hand.length + BOT_STEAL_GAP
  })
  if (rich && has('vol') >= 0) return has('vol')
  return draw
}

function botWant(s, a, p) {
  if (s.phase === 'haunt') return leaderAlive(s, a)
  let best = -1
  stealTargets(s, a, p.id).forEach(function (o) {
    if (best < 0 || s.hands[o].length > s.hands[best].length) best = o
  })
  return best
}

function botInput(s, p, a) {
  const idle = { x: 0, y: 0, a: false }
  if (!a.turn.player || a.turn.player.id !== p.id || a.turn.resolving || s.owner !== p.id) return idle
  const spent = a.turn.seconds - a.turn.timeLeft
  if (spent < BOT_THINK || Math.floor(spent / BOT_STEP) % 2 === 1 || s.lockT > 0) return idle
  if (s.phase === 'haunt' || s.phase === 'steal') {
    const want = botWant(s, a, p)
    return want < 0 || want === s.target ? { x: 0, y: 0, a: true } : { x: 1, y: 0, a: false }
  }
  let goal = -1
  if (s.phase === 'place') {
    const next = nextAlive(s, a, p.id)
    goal = next >= 0 && s.hands[next].length <= BOT_TOP_DEFUSE_HAND ? 0 : PLACE_RANDOM
  } else if (s.phase === 'play') {
    goal = botGoal(s, a, p)
  } else {
    return idle
  }
  const dx = Math.sign(goal - s.cursor)
  return dx !== 0 ? { x: dx, y: 0, a: false } : { x: 0, y: 0, a: true }
}

Arcadian.game({
  title: 'Pioche Piégée',
  tagline: 'Pioche sans tomber sur la dynamite et reste le dernier mineur debout',
  players: { min: 2, max: 6 },
  controls: 'dpad+a',
  duration: 150,
  genre: ['hasard', 'bluff', 'strategie'],
  tags: ['cartes', 'dynamite', 'mine', 'fantomes'],
  mode: 'turns',
  turn: { seconds: 10 },
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'tension',
  // NOTE 2026-11 : les légendes redisent le a.tell de la première donne (« A = JOUER / PIOCHER ») ; on change
  // l'un avec l'autre (C5, S6).
  howto: {
    aim: 'Marque en piochant sans sauter et survis à chaque donne',
    pad: { dpad: 'Choisir', a: 'Jouer ou piocher' },
    tips: ["Un seau d'eau éteint la dynamite : garde-le", 'Éliminé, tu deviens fantôme : hante un vivant'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: 16, default: 'LA MINE' },
    variants: { label: 'Variantes', type: 'toggle', default: true, labels: { true: 'Avec variantes', false: 'Sans variantes' } },
    sudden: { label: 'Mort subite', type: 'toggle', default: true, labels: { true: 'Avec mort subite', false: 'Sans mort subite' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  turnStart: beginTurn,
  timeout: onTimeout,
  phone: drawPhone,
})
