// Rôle : jeu officiel « Coffres Maudits », exemple de référence pour le Studio (tour par tour, écran privé).
// Contrat : sdk/SPEC.md, règles A à N ; §12 tour par tour (a.keepTurn, a.endTurn avec attente), §13 écran privé.
// Invariants : tout ce qui change vit dans `s` ; draw et phone ne modifient jamais `s` ; le crâne n'apparaît
//   sur l'écran commun qu'une fois le coffre ouvert ; seul le complice du tirage le voit sur son téléphone ;
//   les autres téléphones n'ont aucun secret : celui qui attend le lit en toutes lettres (jamais « À TOI », M10).
// Testé par : node sdk/validator/cli.js sdk/games/coffres-maudits.js, puis node scripts/make-shots.js coffres-maudits.

// Boutons du téléphone : A rose, B cyan, C vert pour les trois coffres, D jaune pour encaisser (sdk/controller).
const CHEST_KEYS = ['a', 'b', 'c']
const CHEST_COLORS = ['pink', 'cyan', 'green']
const CHEST_LETTERS = ['A', 'B', 'C']
const CASH_KEY = 'd'
const CASH_COLOR = 'yellow'

// Butin : la gemme du premier coffre vaut 2, chaque coffre ouvert d'affilée vaut 1 de plus (2, 3, 4, 5).
// NOTE 2026-11 : la valeur doublait (1, 2, 4, 8). Avec deux chances sur trois d'éviter le crâne, ouvrir
// rapportait alors toujours plus qu'encaisser (2,96 points par tour contre 2,07) : sur 30 manches à 8,
// ceux qui n'encaissaient jamais gagnaient 18 fois en étant 2 sur 8. À +1 par coffre, s'arrêter à 3 gemmes
// (2,67) ou tenter la 4e (2,77) se valent : encaisser redevient un vrai choix, selon sa place au score.
const GEM_FIRST_VALUE = 2
const GEM_STEP = 1
// NOTE 2026-11 : au plus 4 coffres par tour, le 4e encaisse tout seul. Sans ce plafond, une série de
// gemmes ferait attendre les autres plus de players.max × turn.seconds secondes (règle M3).
const MAX_CHESTS = 4
const ACCOMPLICE_POINTS = 1

// Durées de résolution données au SDK (M8) : le temps de voir le coffre s'ouvrir.
const GEM_WAIT = 0.9
const SKULL_WAIT = 1.3
const CASH_WAIT = 1
const OPEN_ANIM_SECONDS = 0.35

// NOTE 2026-11 : la manche se joue en tours de table complets et finit avec le dernier (a.end). Au seul
// chrono, à 8 joueurs qui réfléchissent 4 s par coffre, certains jouaient deux tours et d'autres un seul.
// Le dernier tour de table (gemmes doublées, D6, M12) s'ouvre au premier tour de table commencé après
// LAST_ROUND_AT secondes, ou plus tôt si le temps restant ne couvre pas ROTATION_SAFETY tours de table
// comme le précédent : le plafond `duration` ne doit jamais couper le dernier.
const LAST_ROUND_AT = 120
const ROTATION_SAFETY = 2
const FINALE_MULTIPLIER = 2
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10
const ALERT_HZ = 2

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Mise en page de l'écran commun (zone utile y >= 14).
const VENUE_Y = 17
const VENUE_MAX = 16
const CHEST_Y = 58
const CHEST_SCALE = 3
const CHEST_XS = [28, 100, 172]
const CHEST_W = 16 * CHEST_SCALE
const CHEST_H = 12 * CHEST_SCALE
const KEY_LABEL_GAP = 8
const CASH_X = 272
const CASH_Y = 62
const LOOT_X = 272
const LOOT_Y = 27
const VENUE_X = 8
const ACCOMPLICE_Y = 18
const ACCOMPLICE_X = 160
// Mur de briques du caveau derrière les coffres : décor discret, à faible opacité.
const BRICK_W = 20
const BRICK_H = 8
const BRICK_TOP = 42
const BRICK_ROWS = 6
const BRICK_ALPHA = 0.2
// Couleur du 8e joueur (SPEC §7) : l'alerte de fin ne passe au rouge que si personne ne la porte (B5).
const RED_PLAYER_HEX = '#ff1744'
const PLAYER_ROW_Y = 146
const AVATAR_SIZE = 12
const AVATAR_SMALL = 10
const SMALL_FROM_PLAYERS = 6
const TAG_Y = 160
const TAG_ROW_GAP = 8
// Demi-largeur d'un nom de 8 lettres, le plus long que dessine g.tag (PROTOCOL 10.3) : au bord de l'écran,
// le nom reste sous son propre avatar et non à mi-chemin du voisin.
const TAG_HALF_MAX = 24
const EDGE_MARGIN = 2
const TRAIL_Y = 121
const TRAIL_GAP = 14
// Demi-largeur d'une gemme de la série (7 pixels à l'échelle 2) et écart du badge X2 de la finale.
const TRAIL_GEM_HALF = 7
const TRAIL_BADGE_GAP = 6
const SHAKE_SKULL = 4

// Écran privé (160 × 90) : trois coffres, le crâne marqué chez le complice seulement.
const PHONE_CHEST_XS = [14, 62, 110]
const PHONE_CHEST_Y = 30
const PHONE_CHEST_SCALE = 2
// Écran privé de qui n'a pas de secret : un pictogramme centré dans la bande du haut, une phrase en gros,
// une ligne de détail (N5 : d'un coup d'œil, trois lignes au plus).
const PHONE_ICON_SCALE = 3
const PHONE_ICON_MID = 24
const PHONE_TITLE_Y = 46
const PHONE_DETAIL_Y = 68

// Robot : il encaisse dès que le butin en jeu atteint son seuil (doublé en finale) ; butins possibles
// 2, 5, 9 puis 14, encaissé d'office. Seuil selon sa place : 5 en tête, 9 sinon, la série complète à
// 10 points ou plus du meneur.
const BOT_THINK_SECONDS = 0.8
const BOT_STOP_LEADING = 5
const BOT_STOP_LOOT = 9
const BOT_STOP_BEHIND = 14
const BOT_BEHIND_GAP = 10
const HASH_MUL_TURN = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Coffre à la couleur de son bouton (`#`), cerclé de blanc, serrure jaune.
const CHEST = [
  '..############..',
  '.#kkkkkkkkkkkk#.',
  '#k##########k##k',
  '#k#w######w#k##k',
  '################',
  '#w#####yy####w##',
  '#w####yyyy###w##',
  '#w#####kk####w##',
  '#w###########w##',
  '#w###########w##',
  '#k###########k##',
  '################',
]

const CHEST_OPEN = [
  '.##############.',
  '#kkkkkkkkkkkkkk#',
  '.##############.',
  '................',
  '################',
  '#kkkkkkkkkkkkkk#',
  '#w####yyyy###w##',
  '#w###########w##',
  '#w###########w##',
  '#w###########w##',
  '#k###########k##',
  '################',
]

const GEM = ['..www..', '.wgggw.', 'wgggggw', 'wgggggw', '.wgggw.', '..wgw..', '...w...']

// Le crâne est le danger du jeu : rouge (F7).
const SKULL = ['.rrrrr.', 'rrrrrrr', 'rkrrrkr', 'rkrrrkr', 'rrrkrrr', '.rrrrr.', '.r.r.r.']

const CASH_BAG = ['...yy...', '..y..y..', '.yyyyyy.', 'yyyyyyyy', 'yyykkyyy', 'yyyyyyyy', '.yyyyyy.']

// Sablier de l'écran privé de qui attend : cadre blanc, sable jaune.
const HOURGLASS = ['wwwwwww', '.wyyyw.', '.wyyyw.', '..wyw..', '...y...', '..w.w..', '.w.y.w.', '.wyyyw.', 'wwwwwww']

function initState(a) {
  return {
    // Tours commencés par joueur, début du tour de table en cours, et nombre de tours visé par le dernier.
    tours: a.players.map(function () {
      return 0
    }),
    rotationAt: 0,
    lastRound: false,
    finalTarget: 0,
    owner: -1,
    accomplice: -1,
    skull: 0,
    draw: 0,
    loot: 0,
    streak: 0,
    keep: false,
    reveal: { draw: -1, key: -1, kind: 'none', t: 0 },
    finale: false,
    finaleT: 0,
    lastTick: -1,
    sfxFrames: [],
  }
}

function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

function gemValue(s) {
  const base = GEM_FIRST_VALUE + GEM_STEP * s.streak
  return s.finale ? base * FINALE_MULTIPLIER : base
}

// Le complice est tiré parmi les autres joueurs présents ; personne à 1 joueur présent.
function pickAccomplice(a, p) {
  const others = a.players.filter(function (o) {
    return o.id !== p.id && a.connected(o) && !a.isOut(o)
  })
  return others.length > 0 ? a.pick(others).id : -1
}

// Le dernier tour de table : chacun joue encore une fois, gemmes doublées si l'option est active.
function openLastRound(s, a, target) {
  s.lastRound = true
  s.finalTarget = target
  s.finale = a.opt.finale === true
  s.finaleT = FINALE_TEXT_SECONDS
  playSfx(s, a, 'power')
  a.shake(3, 0.3)
}

// Un tour de table commence quand personne n'a joué plus de tours que celui qui prend la main.
function startTour(s, a, p) {
  const done = s.tours[p.id]
  const most = s.tours.reduce(function (m, v) {
    return Math.max(m, v)
  }, 0)
  if (done === most && done > 0 && !s.lastRound) {
    const lastRotation = a.t - s.rotationAt
    s.rotationAt = a.t
    if (a.t >= LAST_ROUND_AT || a.timeLeft < ROTATION_SAFETY * lastRotation) openLastRound(s, a, done + 1)
  }
  s.tours[p.id] = done + 1
  s.owner = p.id
  s.loot = 0
  s.streak = 0
  // NOTE 2026-11 : au premier tour de la manche, tout le monde lit les commandes (C5, D4) ; à 8, le
  // dernier de la table ne les apprenait qu'à son propre tour, une minute plus tard. Le complice du
  // tirage reçoit ensuite son propre message, qui remplace celui-ci.
  const told = s.draw === 0 ? a.players : [p]
  told.forEach(function (o) {
    a.tell(o, 'ABC OUVRE D ENCAISSE')
  })
}

// Un tirage : nouveau crâne, nouveau complice, prévenu sur son téléphone (N7).
function startDraw(s, a, p) {
  s.draw += 1
  s.skull = a.randInt(0, CHEST_KEYS.length - 1)
  s.accomplice = pickAccomplice(a, p)
  if (s.accomplice >= 0) a.tell(a.players[s.accomplice], 'REGARDE TON ÉCRAN')
}

// Appelée à chaque début de tour SDK, y compris quand le joueur rejoue après une gemme (§12).
function beginTurn(s, p, a) {
  if (!s.keep || s.owner !== p.id) {
    // La main revient à qui a déjà joué son dernier tour : le tour de table final est bouclé (§12).
    if (s.lastRound && s.tours[p.id] >= s.finalTarget) {
      a.end()
      return
    }
    startTour(s, a, p)
  }
  s.keep = false
  startDraw(s, a, p)
}

function chestCenterX(i) {
  return CHEST_XS[i] + CHEST_W / 2
}

function markReveal(s, key, kind) {
  s.reveal = { draw: s.draw, key: key, kind: kind, t: 0 }
}

// Encaisser : le butin du tour devient des points, puis la main passe (D, timeout ou 4e coffre).
function bankLoot(s, a, p) {
  if (s.loot > 0) {
    a.addScore(p, s.loot)
    a.popup(LOOT_X, LOOT_Y + 14, '+' + s.loot, CASH_COLOR)
    a.burst(LOOT_X, LOOT_Y + 6, CASH_COLOR, 20)
    playSfx(s, a, 'power')
  } else {
    playSfx(s, a, 'blip')
  }
  markReveal(s, -1, 'cash')
  s.loot = 0
  s.streak = 0
}

function hitSkull(s, a, p, key) {
  const x = chestCenterX(key)
  markReveal(s, key, 'skull')
  if (s.loot > 0) a.popup(LOOT_X, LOOT_Y + 14, '-' + s.loot, 'red')
  s.loot = 0
  s.streak = 0
  a.burst(x, CHEST_Y + CHEST_H / 2, 'red', 30)
  a.shake(SHAKE_SKULL, 0.3)
  a.rumble(p, 300)
  playSfx(s, a, 'hit')
  if (s.accomplice < 0) return
  const accomplice = a.players[s.accomplice]
  a.addScore(accomplice, ACCOMPLICE_POINTS)
  a.popup(ACCOMPLICE_X, ACCOMPLICE_Y + 12, '+' + ACCOMPLICE_POINTS, accomplice.color)
}

function findGem(s, a, p, key) {
  const value = gemValue(s)
  s.loot += value
  s.streak += 1
  markReveal(s, key, 'gem')
  a.popup(chestCenterX(key), CHEST_Y - 6, '+' + value, 'green')
  a.burst(chestCenterX(key), CHEST_Y + CHEST_H / 2, 'green', 16)
  playSfx(s, a, 'coin')
}

function openChest(s, a, p, key) {
  if (key === s.skull) {
    hitSkull(s, a, p, key)
    a.endTurn(SKULL_WAIT)
    return
  }
  findGem(s, a, p, key)
  if (s.streak < MAX_CHESTS) {
    s.keep = true
    a.keepTurn(GEM_WAIT)
    return
  }
  bankLoot(s, a, p)
  a.endTurn(CASH_WAIT)
}

// Touches qui viennent d'être enfoncées (C7) : plusieurs au même pas ne comptent pas (L2).
function pressedKeys(a, p) {
  return CHEST_KEYS.concat([CASH_KEY]).filter(function (key) {
    return a.pressed(p, key)
  })
}

function refuse(s, a) {
  a.popup(a.W / 2, CHEST_Y - 6, 'UN SEUL', 'white')
  playSfx(s, a, 'bounce')
}

function playTurn(s, a, p) {
  const keys = pressedKeys(a, p)
  if (keys.length === 0) return
  if (keys.length > 1) {
    refuse(s, a)
    return
  }
  if (keys[0] === CASH_KEY) {
    bankLoot(s, a, p)
    a.endTurn(CASH_WAIT)
    return
  }
  openChest(s, a, p, CHEST_KEYS.indexOf(keys[0]))
}

function onTimeout(s, p, a) {
  bankLoot(s, a, p)
}

// Le dernier tour de table s'ouvre dans turnStart (openLastRound) ; ici, l'annonce s'efface et le chrono
// du SDK, qui ne sert plus que de plafond, reste signalé dans ses 10 dernières secondes.
function updateFinale(s, a) {
  s.finaleT = Math.max(0, s.finaleT - a.dt)
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

// Les animations avancent à chaque pas ; seul le joueur du tour agit, et jamais pendant une résolution (§12).
function updateRound(s, a) {
  updateFinale(s, a)
  s.reveal.t += a.dt
  const p = a.turn.player
  if (p && !a.turn.resolving && s.owner === p.id) playTurn(s, a, p)
}

function alertColor(a) {
  const taken = a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
  return taken ? 'white' : 'red'
}

// Dernier tour de la manche : tous les autres joueurs présents ont joué leur tour du dernier tour de table.
function isLastTour(s, a) {
  return (
    s.lastRound &&
    a.players.every(function (o) {
      return o.id === s.owner || !a.connected(o) || s.tours[o.id] >= s.finalTarget
    })
  )
}

// Briques en quinconce : une rangée sur deux décalée d'une demi-brique.
function drawBricks(g, a) {
  g.alpha(BRICK_ALPHA)
  for (let row = 0; row < BRICK_ROWS; row++) {
    const shift = row % 2 === 0 ? 0 : BRICK_W / 2
    for (let x = EDGE_MARGIN + 4 - shift; x < a.W - EDGE_MARGIN - 4; x += BRICK_W) {
      const left = Math.max(EDGE_MARGIN + 4, x)
      const right = Math.min(a.W - EDGE_MARGIN - 4, x + BRICK_W - 1)
      g.frame(left, BRICK_TOP + row * BRICK_H, right - left, BRICK_H - 1, 'purple')
    }
  }
  g.alpha(1)
}

function drawHall(s, g, a) {
  g.clear('bg')
  drawBricks(g, a)
  g.rect(EDGE_MARGIN + 4, CHEST_Y + CHEST_H - 4, a.W - 2 * EDGE_MARGIN - 8, 22, 'panel')
  const lastTour = isLastTour(s, a)
  const alert = (lastTour || a.timeLeft <= LAST_SECONDS) && Math.floor(a.t * ALERT_HZ * 2) % 2 === 0
  const border = alert ? alertColor(a) : 'purple'
  g.glow(true)
  g.frame(EDGE_MARGIN, a.top + 1, a.W - 2 * EDGE_MARGIN, a.H - a.top - 3, border)
  g.glow(false)
  // Le chrono du SDK n'est qu'un plafond : l'annonce du dernier tour de table prend la place du nom du
  // lieu, pour que la fin de manche ne surprenne personne (D7).
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (s.lastRound) g.text(lastTour ? 'DERNIER JOUEUR' : 'DERNIER TOUR', VENUE_X, VENUE_Y, CASH_COLOR)
  else if (venue.length > 0) g.text(venue, VENUE_X, VENUE_Y, 'gray')
}

// Le coffre ouvert de ce tirage montre son contenu, qui monte doucement hors du coffre (F11).
function drawOpenChest(s, g, i, color) {
  const x = CHEST_XS[i]
  g.sprite(CHEST_OPEN, x, CHEST_Y, { scale: CHEST_SCALE, color: color })
  const lift = Math.round(Math.min(1, s.reveal.t / OPEN_ANIM_SECONDS) * 12)
  const sprite = s.reveal.kind === 'skull' ? SKULL : GEM
  g.glow(true)
  g.sprite(sprite, Math.round(x + CHEST_W / 2 - 10), CHEST_Y - 4 - lift, { scale: CHEST_SCALE })
  g.glow(false)
}

function drawChests(s, g, a) {
  const p = a.turn.player
  CHEST_KEYS.forEach(function (key, i) {
    const color = CHEST_COLORS[i]
    const open = s.reveal.draw === s.draw && s.reveal.key === i
    if (open) drawOpenChest(s, g, i, color)
    else g.sprite(CHEST, CHEST_XS[i], CHEST_Y, { scale: CHEST_SCALE, color: color })
    // Socle à la couleur du joueur du tour : on voit qui choisit (M7).
    if (p) g.rect(CHEST_XS[i] + 4, CHEST_Y + CHEST_H + 2, CHEST_W - 8, 2, p.color)
    g.text(CHEST_LETTERS[i], chestCenterX(i), CHEST_Y + CHEST_H + KEY_LABEL_GAP, color, { size: 2, align: 'center' })
  })
}

function drawCash(s, g, a) {
  g.sprite(CASH_BAG, CASH_X - 12, CASH_Y, { scale: CHEST_SCALE })
  g.text('D', CASH_X, CHEST_Y + CHEST_H + KEY_LABEL_GAP, CASH_COLOR, { size: 2, align: 'center' })
  g.text('BUTIN', LOOT_X, LOOT_Y - 8, 'gray', { align: 'center' })
  g.text(String(s.loot), LOOT_X, LOOT_Y, CASH_COLOR, { size: 2, align: 'center' })
}

// Les gemmes de la série en cours, les places qui restent avant l'encaissement d'office, et ce que
// vaut le prochain coffre : l'enjeu qui grossit se lit d'un coup d'œil.
function drawTrail(s, g) {
  const firstCenter = Math.round(chestCenterX(1) - ((MAX_CHESTS - 1) * TRAIL_GAP) / 2)
  const firstLeft = firstCenter - TRAIL_GEM_HALF
  for (let i = 0; i < MAX_CHESTS; i++) {
    const x = firstLeft + i * TRAIL_GAP
    if (i < s.streak) g.sprite(GEM, x, TRAIL_Y, { scale: 2 })
    else g.frame(x + 2, TRAIL_Y + 2, 10, 10, 'gray')
  }
  const right = firstCenter + MAX_CHESTS * TRAIL_GAP
  if (s.streak < MAX_CHESTS) g.text('+' + gemValue(s), right, TRAIL_Y + 3, 'green')
  if (s.finale) g.text('X2', firstLeft - TRAIL_BADGE_GAP, TRAIL_Y, 'green', { size: 2, align: 'right' })
}

// L'écran commun dit qui est le complice, jamais ce qu'il voit (N4).
function drawAccomplice(s, g, a) {
  if (s.accomplice < 0 || s.accomplice >= a.players.length) return
  g.text('COMPLICE', ACCOMPLICE_X, ACCOMPLICE_Y, 'gray', { align: 'center' })
  g.tag(a.players[s.accomplice], ACCOMPLICE_X, ACCOMPLICE_Y + 9)
}

function rowX(a, id) {
  return Math.round((a.W / a.players.length) * (id + 0.5))
}

function tagX(a, id) {
  return a.clamp(rowX(a, id), EDGE_MARGIN + TAG_HALF_MAX, a.W - EDGE_MARGIN - TAG_HALF_MAX)
}

// NOTE 2026-11 : chaque nom reste sous son avatar toute la manche (B6), et plus seulement celui du joueur du
// tour ; au-delà de 4 joueurs, deux rangées alternées pour que deux noms voisins ne se touchent pas (B10).
function drawPlayers(s, g, a) {
  const size = a.players.length >= SMALL_FROM_PLAYERS ? AVATAR_SMALL : AVATAR_SIZE
  const current = a.turn.player
  const rows = a.players.length > 4 ? 2 : 1
  a.players.forEach(function (p) {
    const x = rowX(a, p.id)
    const isCurrent = current !== null && current.id === p.id
    g.alpha(a.connected(p) ? 1 : 0.3)
    g.avatar(p, x, PLAYER_ROW_Y, size)
    g.alpha(1)
    if (isCurrent) g.ring(x, PLAYER_ROW_Y, size / 2 + 3, p.color)
    if (p.id === s.accomplice) g.ring(x, PLAYER_ROW_Y, size / 2 + 3, 'white')
    g.tag(p, tagX(a, p.id), TAG_Y + (p.id % rows) * TAG_ROW_GAP)
  })
}

// Sous les coffres, une seule ligne à la fois : l'annonce de la finale, le crâne, ou la série en cours.
function drawStatusLine(s, g, a) {
  const lost = s.reveal.draw === s.draw && s.reveal.kind === 'skull'
  // Le haut de l'écran dit déjà « DERNIER TOUR » : la ligne annonce l'enjeu en trois mots au plus (G3).
  const news = s.finale ? 'GEMMES X2 !' : 'DERNIER TOUR'
  if (s.finaleT > 0) g.text(news, chestCenterX(1), TRAIL_Y + 3, 'green', { align: 'center' })
  else if (lost) g.text('MAUDIT !', chestCenterX(1), TRAIL_Y, 'red', { size: 2, align: 'center' })
  else drawTrail(s, g)
}

function drawRound(s, g, a) {
  drawHall(s, g, a)
  drawChests(s, g, a)
  drawCash(s, g, a)
  drawAccomplice(s, g, a)
  drawPlayers(s, g, a)
  drawStatusLine(s, g, a)
}

// Écran privé : le complice voit le crâne ; le joueur du tour est mis en garde ; les autres n'ont rien de secret.
function drawPhoneChests(s, g, showSkull) {
  CHEST_KEYS.forEach(function (key, i) {
    const x = PHONE_CHEST_XS[i]
    g.sprite(CHEST, x, PHONE_CHEST_Y, { scale: PHONE_CHEST_SCALE, color: CHEST_COLORS[i] })
    g.text(CHEST_LETTERS[i], x + 16, PHONE_CHEST_Y + 28, CHEST_COLORS[i], { size: 2, align: 'center' })
    if (showSkull && i === s.skull) g.sprite(SKULL, x + 9, PHONE_CHEST_Y - 14, { scale: 2 })
  })
}

// Joueurs qui auront la main avant p : le SDK la donne dans l'ordre des id et saute les absents (§12).
function playersBefore(a, owner, p) {
  let count = 0
  for (let step = 1; step < a.players.length; step++) {
    const o = a.players[(owner.id + step) % a.players.length]
    if (o.id === p.id) break
    if (a.connected(o) && !a.isOut(o)) count++
  }
  return count
}

// NOTE 2026-11 : l'écran de qui n'a pas de secret a changé trois fois. « PAS DE SECRET » ne disait pas
// quand viendrait son tour (à 8, la main ne revient qu'au bout d'une minute) ; « TON TOUR » en gros lui
// faisait croire qu'il avait la main, alors que sa manette affiche « TOUR DE <NOM> » (M10) ; « ENCORE 3 »
// ne disait pas de quoi. Il dit maintenant en toutes lettres qu'il attend, puis combien passent avant lui.
function waitLines(s, a, owner, p) {
  if (!owner) return ['TU ATTENDS', 'PERSONNE NE JOUE']
  if (s.lastRound && s.tours[p.id] >= s.finalTarget) return ['TU AS FINI', 'ATTENDS LES AUTRES']
  const before = playersBefore(a, owner, p)
  if (before === 0) return ['TU ATTENDS', 'TU ES LE PROCHAIN']
  return ['TU ATTENDS', before + (before > 1 ? ' JOUEURS' : ' JOUEUR') + ' AVANT TOI']
}

// Le crâne, danger du jeu, pour qui joue ; le sablier pour qui attend : d'un coup d'œil, il n'a rien à faire.
function drawPhoneIcon(g, a, sprite) {
  const w = sprite[0].length * PHONE_ICON_SCALE
  const h = sprite.length * PHONE_ICON_SCALE
  g.sprite(sprite, Math.round((a.PW - w) / 2), Math.round(PHONE_ICON_MID - h / 2), { scale: PHONE_ICON_SCALE })
}

function drawPhone(s, g, p, a) {
  g.clear('panel')
  const owner = a.turn ? a.turn.player : null
  if (p.id === s.accomplice && owner) {
    g.text('TU ES COMPLICE', a.PW / 2, 4, 'white', { align: 'center' })
    drawPhoneChests(s, g, true)
    // Le complice ne gagne qu'au crâne : la consigne dit son intérêt, à lui de bluffer à voix haute.
    g.text("+1 S'IL OUVRE LE CRANE", a.PW / 2, 80, 'gray', { align: 'center' })
    return
  }
  const mine = owner !== null && owner.id === p.id
  drawPhoneIcon(g, a, mine ? SKULL : HOURGLASS)
  const lines = mine ? ['MEFIE-TOI', 'DU COMPLICE'] : waitLines(s, a, owner, p)
  g.text(lines[0], a.PW / 2, PHONE_TITLE_Y, 'white', { size: 2, align: 'center' })
  g.text(lines[1], a.PW / 2, PHONE_DETAIL_Y, 'gray', { align: 'center' })
}

// Pseudo-hasard pur (tirage, identifiant) : le robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(s, p) {
  const noise = Math.sin(s.draw * HASH_MUL_TURN + p.id * HASH_MUL_ID) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Le robot ne voit pas le crâne (N9) : il réfléchit, puis encaisse dès que le butin en jeu atteint son seuil.
function botInput(s, p, a) {
  const input = { a: false, b: false, c: false, d: false }
  if (!a.turn.player || a.turn.player.id !== p.id || a.turn.resolving) return input
  if (a.turn.seconds - a.turn.timeLeft < BOT_THINK_SECONDS) return input
  // Les scores sont au bandeau : le robot les lit comme son joueur. En tête, il assure ; loin derrière,
  // il tente la série complète pour revenir (E6) ; sinon il encaisse après trois gemmes.
  const best = a.players.reduce(function (m, o) {
    return o.id === p.id ? m : Math.max(m, a.score(o))
  }, 0)
  const lead = a.score(p) - best
  const scale = s.finale ? FINALE_MULTIPLIER : 1
  let stop = BOT_STOP_LOOT
  if (lead > 0) stop = BOT_STOP_LEADING
  else if (lead <= -BOT_BEHIND_GAP) stop = BOT_STOP_BEHIND
  if (s.loot >= stop * scale) input[CASH_KEY] = true
  else input[CHEST_KEYS[Math.floor(botNoise(s, p) * CHEST_KEYS.length)]] = true
  return input
}

Arcadian.game({
  title: 'Coffres Maudits',
  tagline: 'Ouvre les coffres, fuis le crâne et encaisse avant de tout perdre',
  players: { min: 2, max: 8 },
  controls: 'abcd',
  duration: 240,
  genre: ['hasard', 'bluff'],
  tags: ['tresor', 'caveau', 'gemmes', 'complice'],
  mode: 'turns',
  turn: { seconds: 6 },
  // NOTE 2026-11 : les légendes de la fiche redisent le a.tell de startTour (« ABC OUVRE D ENCAISSE ») ;
  // on change l'un avec l'autre (C5, S6).
  howto: {
    aim: 'Encaisse plus de gemmes que les autres',
    pad: { a: 'Ouvrir un coffre', b: 'Ouvrir un coffre', c: 'Ouvrir un coffre', d: 'Encaisser' },
    tips: ['Plus tu enchaînes de coffres, plus ils rapportent', 'Si tu es complice, tu vois le crâne : bluffe !'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'CAVEAU 7' },
    finale: { label: 'Finale X2', type: 'toggle', default: true, labels: { true: 'Finale doublée', false: 'Sans finale' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  turnStart: beginTurn,
  timeout: onTimeout,
  phone: drawPhone,
})
