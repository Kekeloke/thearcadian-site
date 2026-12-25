// Rôle : jeu officiel « Réflexe Couleur », exemple de référence pour le Studio. Une couleur apparaît, le premier
// qui appuie sur le bon bouton marque ; une mauvaise couleur coûte un point.
// Contrat : sdk/SPEC.md, règles A à L, temps réel ; le pseudo de chacun reste sous son avatar toute la manche (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/reflexe-couleur.js, puis node scripts/make-shots.js reflexe-couleur.

// Boutons du téléphone dans l'ordre de la manette : rose en haut à gauche, cyan, vert, jaune.
const KEYS = ['a', 'b', 'c', 'd']
const KEY_COLORS = ['pink', 'cyan', 'green', 'yellow']
const KEY_WORDS = ['ROSE', 'CYAN', 'VERT', 'JAUNE']

// Durées d'un tour en secondes, au début puis à la fin de la manche : le rythme s'accélère (D6).
const FIRST_WAIT = 2.2
const WAIT_MIN_START = 1.2
const WAIT_MIN_END = 0.6
const WAIT_SPREAD_START = 1
const WAIT_SPREAD_END = 0.6
const WINDOW_START = 2.6
const WINDOW_END = 1.1
// La consigne reste affichée au moins une seconde, même quand quelqu'un répond en 0,2 s (G4).
const REVEAL_SECONDS = 1.1
const PACE_FACTORS = { calme: 1.3, normal: 1, nerveux: 0.75 }

// Piège : le mot et son encre diffèrent. Chance par niveau de l'option, majorée en finale.
const TRAP_PER_LEVEL = 0.12
const TRAP_FINALE_BONUS = 0.1
const BLOCK_CHANCE = 0.4

const POINTS_NORMAL = 1
const POINTS_FINALE = 2
// Une mauvaise couleur coûte un point, jamais sous zéro (E5).
const MISS_PENALTY = 1
const FINALE_FROM = 2 / 3
const FINALE_TEXT_SECONDS = 2
const LAST_SECONDS = 10

const FLASH_SECONDS = 0.25
const WIN_SECONDS = 1
const MISS_SECONDS = 0.6

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Couleur du 8e joueur (SPEC §7) : la bordure ne passe au rouge que si personne ne la porte (B5).
const RED_PLAYER_HEX = '#ff1744'

// Mise en page sur la zone utile (y >= 14) : lieu, consigne au centre, couloirs des joueurs en bas.
const VENUE_Y = 17
const CARD_X = 100
const CARD_Y = 28
const CARD_W = 120
const CARD_H = 64
const WORD_SIZE = 3
const WORD_HALF_HEIGHT = 10
const BLOCK_SCALE = 4
const BAR_Y = 96
const BAR_H = 3
const LEGEND_X = 28
const LEGEND_Y = 39
const LEGEND_GAP = 3
const LEGEND_SCALE = 2
const BONUS_X = 269
const BONUS_Y = 48
const BONUS_LINE_1 = 20
const BONUS_LINE_2 = 29
const VENUE_MAX = 16
const LANE_Y = 122
const LANE_HALF = 11
const LANE_PAD = 2
const LOCKED_ALPHA = 0.3
const CROWN_LIFT = 7
const SHIVER_FRAMES = 4
const TAG_THREE_ROWS_FROM = 8
const AVATAR_BIG = 14
const AVATAR_SMALL = 12
const SMALL_FROM_PLAYERS = 5
const RING_GAP = 3
const TAG_Y = 138
const TAG_ROW_GAP = 9
// Demi-largeur du plus long nom (12 caractères de 6 px) : les étiquettes ne sortent jamais de l'écran (L4).
const TAG_HALF_MAX = 36
const EDGE_MARGIN = 2
const DOT_COUNT = 3
const DOT_SIZE = 4
const DOT_GAP = 10
const DOT_HZ = 3
const BOUNCE_HEIGHT = 4
const BLINK_HZ = 4

// Robot : délai de réaction humain, et plus d'erreurs sur les pièges.
const BOT_REACT_MIN = 0.45
const BOT_REACT_SPREAD = 0.5
const BOT_MISS_NORMAL = 0.1
const BOT_MISS_TRAP = 0.3
// Devant un mot qui ment, un humain hésite un instant : le robot aussi.
const BOT_TRAP_DELAY = 0.15
const HASH_MUL_TOUR = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SALT = 0.618
const HASH_SCALE = 43758.5453
// NOTE 2026-11 : sans sel tiré à chaque manche, le robot d'un siège réagissait pareil à chaque partie et le
// siège 1 gagnait toutes les manches entre robots. Le sel, tiré dans init, donne une forme différente par manche.
const BOT_SALT_RANGE = 1000

const BUTTON = [
  '..######..',
  '.########.',
  '##ww######',
  '##w#######',
  '##########',
  '##########',
  '##########',
  '##########',
  '.########.',
  '..######..',
]

const CROSS = ['w.....w', '.w...w.', '..w.w..', '...w...', '..w.w..', '.w...w.', 'w.....w']

const CROWN = ['w...w...w', 'ww.www.ww', 'wwwwwwwww', 'wwwwwwwww']
function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function paceFactor(a) {
  const factor = PACE_FACTORS[a.opt.pace]
  return typeof factor === 'number' ? factor : 1
}

function makeRacer() {
  return { locked: false, flashKey: -1, flashT: 0, winT: 0, missT: 0 }
}

function initState(a) {
  return {
    racers: a.players.map(function () {
      return makeRacer()
    }),
    phase: 'wait',
    phaseT: FIRST_WAIT,
    windowT: WINDOW_START,
    tour: 0,
    prompt: { kind: 'block', word: 0, ink: 0 },
    winners: [],
    noWinner: false,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    told: false,
    sfxFrames: [],
    botSalt: a.rand() * BOT_SALT_RANGE,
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

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'TOUCHE LA COULEUR')
  })
}

function waitDuration(a) {
  const k = roundProgress(a)
  const base = a.lerp(WAIT_MIN_START, WAIT_MIN_END, k)
  const spread = a.lerp(WAIT_SPREAD_START, WAIT_SPREAD_END, k)
  // Attente tirée au sort : impossible d'anticiper l'apparition en comptant.
  return (base + a.rand() * spread) * paceFactor(a)
}

function windowDuration(a) {
  return a.lerp(WINDOW_START, WINDOW_END, roundProgress(a)) * paceFactor(a)
}

function trapChance(s, a) {
  if (a.opt.traps <= 0) return 0
  return a.opt.traps * TRAP_PER_LEVEL + (s.finale ? TRAP_FINALE_BONUS : 0)
}

// La bonne réponse est toujours l'encre (`ink`) ; dans un piège, le mot écrit en désigne une autre.
function makePrompt(s, a) {
  const word = a.randInt(0, KEYS.length - 1)
  if (a.rand() < trapChance(s, a)) {
    const shift = a.randInt(1, KEYS.length - 1)
    return { kind: 'trap', word: word, ink: (word + shift) % KEYS.length }
  }
  return { kind: a.rand() < BLOCK_CHANCE ? 'block' : 'word', word: word, ink: word }
}

function startWait(s, a) {
  s.phase = 'wait'
  s.phaseT = waitDuration(a)
  s.racers.forEach(function (r) {
    r.locked = false
  })
}

function startShow(s, a) {
  s.phase = 'show'
  s.tour += 1
  s.prompt = makePrompt(s, a)
  s.windowT = windowDuration(a)
  s.phaseT = s.windowT
  s.winners = []
  s.noWinner = false
  playSfx(s, a, 'jump')
}

function startReveal(s, a) {
  s.phase = 'reveal'
  s.phaseT = REVEAL_SECONDS
  s.noWinner = s.winners.length === 0
  if (s.noWinner) playSfx(s, a, 'bounce')
}

function laneWidth(a) {
  return a.W / Math.max(1, a.players.length)
}

function laneX(a, id) {
  return Math.round(laneWidth(a) * (id + 0.5))
}

// Touches qui viennent d'être enfoncées, en indices de KEYS (C7 : l'appui compte, pas le maintien).
function pressedKeys(a, p) {
  return KEYS.map(function (key, i) {
    return a.pressed(p, key) ? i : -1
  }).filter(function (i) {
    return i >= 0
  })
}

function flash(r, key) {
  r.flashKey = key
  r.flashT = FLASH_SECONDS
}

function lockRacer(s, a, p, r, text) {
  r.locked = true
  r.missT = MISS_SECONDS
  playSfx(s, a, 'hit')
  a.rumble(p, 150)
  a.popup(laneX(a, p.id), LANE_Y - 14, text, 'white')
}

function pointsNow(s) {
  return s.finale ? POINTS_FINALE : POINTS_NORMAL
}

function scorePoint(s, a, p, r) {
  const points = pointsNow(s)
  a.addScore(p, points)
  r.winT = WIN_SECONDS
  s.winners.push(p.id)
  a.popup(laneX(a, p.id), LANE_Y - 14, '+' + points, p.color)
  a.burst(laneX(a, p.id), LANE_Y, p.color, 12)
  a.rumble(p, 120)
}

// Un appui pendant l'attente est un faux départ : le joueur perd le tour qui vient.
function handleWait(s, a, p, r, keys) {
  if (keys.length > 0 && !r.locked) lockRacer(s, a, p, r, 'TROP TÔT')
}

// NOTE 2026-11 : une erreur ne coûtait que le tour en cours ; à 8, appuyer au hasard dès l'apparition
// rapportait presque le double d'une part juste. Le point perdu rend la lecture de la couleur payante.
function missAnswer(s, a, p, r) {
  const fined = a.score(p) >= MISS_PENALTY
  if (fined) a.setScore(p, a.score(p) - MISS_PENALTY)
  lockRacer(s, a, p, r, fined ? 'RATÉ -' + MISS_PENALTY : 'RATÉ')
}

// Plusieurs touches au même pas valent une erreur : marteler tous les boutons ne paie pas (L2).
function handleShow(s, a, p, r, keys) {
  if (keys.length === 0 || r.locked) return
  if (keys.length === 1 && keys[0] === s.prompt.ink) scorePoint(s, a, p, r)
  else missAnswer(s, a, p, r)
}

function tickRacer(r, a) {
  r.flashT = Math.max(0, r.flashT - a.dt)
  r.winT = Math.max(0, r.winT - a.dt)
  r.missT = Math.max(0, r.missT - a.dt)
}

// Chaque appui allume l'anneau du joueur, même refusé (C8) ; un joueur parti reste inerte (B7).
function stepRacer(s, a, p) {
  const r = s.racers[p.id]
  tickRacer(r, a)
  if (!a.connected(p)) return
  const keys = pressedKeys(a, p)
  if (keys.length > 0) flash(r, keys[keys.length - 1])
  if (s.phase === 'wait') handleWait(s, a, p, r, keys)
  else if (s.phase === 'show') handleShow(s, a, p, r, keys)
}

function anyoneCanAnswer(s, a) {
  return a.players.some(function (p) {
    return a.connected(p) && !s.racers[p.id].locked
  })
}

function celebrate(s, a) {
  playSfx(s, a, 'coin')
  a.shake(2, 0.15)
}

function advancePhase(s, a) {
  s.phaseT = Math.max(0, s.phaseT - a.dt)
  if (s.phase === 'show') {
    if (s.winners.length > 0) celebrate(s, a)
    if (s.winners.length > 0 || s.phaseT === 0 || !anyoneCanAnswer(s, a)) startReveal(s, a)
  } else if (s.phaseT === 0) {
    if (s.phase === 'wait') startShow(s, a)
    else startWait(s, a)
  }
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

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  a.players.forEach(function (p) {
    stepRacer(s, a, p)
  })
  advancePhase(s, a)
}

function redIsTaken(a) {
  return a.players.some(function (p) {
    return p.color === RED_PLAYER_HEX
  })
}

// Au dévoilement la bordure prend la bonne couleur ; dans les dernières secondes elle clignote à 2 Hz (D7).
function cardBorderColor(s, a) {
  if (s.phase === 'reveal') return KEY_COLORS[s.prompt.ink]
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * BLINK_HZ) % 2 !== 0) return 'blue'
  return redIsTaken(a) ? 'white' : 'red'
}

function drawCard(s, g, a) {
  const border = cardBorderColor(s, a)
  g.rect(CARD_X, CARD_Y, CARD_W, CARD_H, 'panel')
  g.glow(true)
  g.frame(CARD_X, CARD_Y, CARD_W, CARD_H, border)
  g.frame(CARD_X - 1, CARD_Y - 1, CARD_W + 2, CARD_H + 2, border)
  g.glow(false)
}

// Rappel des boutons du téléphone, à la même place que sur la manette : on joue sans baisser les yeux (C6).
function drawLegend(s, g) {
  const cell = BUTTON.length * LEGEND_SCALE
  KEY_COLORS.forEach(function (color, i) {
    const x = LEGEND_X + (i % 2) * (cell + LEGEND_GAP)
    const y = LEGEND_Y + Math.floor(i / 2) * (cell + LEGEND_GAP)
    g.sprite(BUTTON, x, y, { scale: LEGEND_SCALE, color: color })
    if (s.phase === 'reveal' && i === s.prompt.ink) g.frame(x - 2, y - 2, cell + 4, cell + 4, 'white')
  })
}

function drawDots(g, a) {
  const lit = Math.floor(a.t * DOT_HZ) % DOT_COUNT
  const x0 = CARD_X + CARD_W / 2 - ((DOT_COUNT - 1) * DOT_GAP) / 2
  const y = Math.round(CARD_Y + CARD_H / 2 - DOT_SIZE / 2)
  for (let i = 0; i < DOT_COUNT; i++) {
    g.alpha(i === lit ? 1 : 0.35)
    g.rect(Math.round(x0 + i * DOT_GAP - DOT_SIZE / 2), y, DOT_SIZE, DOT_SIZE, 'white')
  }
  g.alpha(1)
}

function drawPrompt(s, g, a) {
  if (s.phase === 'wait') {
    drawDots(g, a)
    return
  }
  const cx = CARD_X + CARD_W / 2
  const cy = CARD_Y + CARD_H / 2
  const prompt = s.prompt
  if (prompt.kind === 'block') {
    const size = BUTTON.length * BLOCK_SCALE
    g.sprite(BUTTON, Math.round(cx - size / 2), Math.round(cy - size / 2), { scale: BLOCK_SCALE, color: KEY_COLORS[prompt.ink] })
  } else {
    g.text(KEY_WORDS[prompt.word], cx, cy - WORD_HALF_HEIGHT, KEY_COLORS[prompt.ink], { size: WORD_SIZE, align: 'center' })
  }
}

function drawTimeBar(s, g) {
  if (s.phase !== 'show' || s.windowT <= 0) return
  const width = Math.round(CARD_W * Math.min(1, Math.max(0, s.phaseT / s.windowT)))
  g.rect(CARD_X, BAR_Y, width, BAR_H, 'white')
}

function drawLanes(g, a) {
  const width = laneWidth(a)
  a.players.forEach(function (p) {
    g.rect(Math.round(p.id * width) + LANE_PAD, LANE_Y - LANE_HALF, Math.round(width) - 2 * LANE_PAD, 2 * LANE_HALF, 'panel')
  })
}

function avatarSize(a) {
  return a.players.length >= SMALL_FROM_PLAYERS ? AVATAR_SMALL : AVATAR_BIG
}

// Au-delà de 4 puis de 7 joueurs, les noms s'étagent sur 2 puis 3 rangées pour ne pas se chevaucher (B10).
function tagRows(a) {
  const n = a.players.length
  if (n >= TAG_THREE_ROWS_FROM) return 3
  return n >= SMALL_FROM_PLAYERS ? 2 : 1
}

function tagX(a, id) {
  return a.clamp(laneX(a, id), EDGE_MARGIN + TAG_HALF_MAX, a.W - EDGE_MARGIN - TAG_HALF_MAX)
}

function hopHeight(r) {
  if (r.winT <= 0) return 0
  return Math.round(Math.abs(Math.sin(r.winT * Math.PI * 2)) * BOUNCE_HEIGHT)
}

function drawRacer(s, g, a, p) {
  const r = s.racers[p.id]
  // Une erreur fait trembler l'avatar d'un pixel pendant un instant.
  const shiver = r.missT > 0 ? (a.frame % SHIVER_FRAMES < SHIVER_FRAMES / 2 ? -1 : 1) : 0
  const x = laneX(a, p.id) + shiver
  const half = avatarSize(a) / 2
  const y = LANE_Y - hopHeight(r)
  // Un joueur verrouillé ou parti est grisé : il sait qu'il ne peut plus répondre à ce tour.
  g.alpha(!a.connected(p) || r.locked ? LOCKED_ALPHA : 1)
  g.avatar(p, x, y, avatarSize(a))
  g.alpha(1)
  if (r.flashT > 0 && r.flashKey >= 0) g.ring(x, y, half + RING_GAP, KEY_COLORS[r.flashKey])
  if (r.locked) g.sprite(CROSS, x - 3, y - 3)
  if (r.winT > 0) g.sprite(CROWN, x - 4, y - half - CROWN_LIFT)
}

function drawTags(g, a) {
  const rows = tagRows(a)
  a.players.forEach(function (p) {
    g.alpha(a.connected(p) ? 1 : LOCKED_ALPHA)
    g.tag(p, tagX(a, p.id), TAG_Y + (p.id % rows) * TAG_ROW_GAP)
  })
  g.alpha(1)
}

// Le nom du lieu est affiché tel quel : la logique du jeu n'en dépend pas (J4).
function drawVenue(g, a) {
  const text = String(a.opt.venue).slice(0, VENUE_MAX)
  if (text.length > 0) g.text(text, a.W / 2, VENUE_Y, 'white', { align: 'center' })
}

function drawBonus(s, g) {
  if (!s.finale) return
  g.glow(true)
  g.text('X2', BONUS_X, BONUS_Y, 'white', { size: 2, align: 'center' })
  g.glow(false)
  if (s.finaleT <= 0) return
  g.text('POINTS', BONUS_X, BONUS_Y + BONUS_LINE_1, 'white', { align: 'center' })
  g.text('DOUBLES', BONUS_X, BONUS_Y + BONUS_LINE_2, 'white', { align: 'center' })
}

function drawMessages(s, g, a) {
  drawVenue(g, a)
  drawBonus(s, g)
  if (s.phase === 'reveal' && s.noWinner) g.text('PERSONNE', CARD_X + CARD_W / 2, BAR_Y + 1, 'white', { align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawLanes(g, a)
  drawCard(s, g, a)
  drawLegend(s, g)
  drawPrompt(s, g, a)
  drawTimeBar(s, g)
  a.players.forEach(function (p) {
    drawRacer(s, g, a, p)
  })
  drawTags(g, a)
  drawMessages(s, g, a)
}

// Pseudo-hasard pur (tour, identifiant) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(s, p, salt) {
  const noise = Math.sin(s.tour * HASH_MUL_TOUR + p.id * HASH_MUL_ID + s.botSalt + salt) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Le robot attend son temps de réaction, puis appuie sur l'encre ; il se trompe parfois, surtout sur un piège.
function botInput(s, p) {
  const input = { a: false, b: false, c: false, d: false }
  if (s.phase !== 'show' || s.racers[p.id].locked) return input
  const trap = s.prompt.kind === 'trap'
  const elapsed = s.windowT - s.phaseT
  const react = BOT_REACT_MIN + (trap ? BOT_TRAP_DELAY : 0) + botNoise(s, p, 0) * BOT_REACT_SPREAD
  if (elapsed < react) return input
  const missed = botNoise(s, p, HASH_SALT) < (trap ? BOT_MISS_TRAP : BOT_MISS_NORMAL)
  const wrong = trap ? s.prompt.word : (s.prompt.ink + 1) % KEYS.length
  input[KEYS[missed ? wrong : s.prompt.ink]] = true
  return input
}

Arcadian.game({
  title: 'Réflexe Couleur',
  tagline: 'Appuie le premier sur la couleur affichée, pas sur le mot écrit',
  players: { min: 2, max: 8 },
  controls: 'abcd',
  duration: 90,
  genre: 'reflexe',
  tags: ['couleurs', 'pieges', 'rapidite', 'buzzer'],
  // NOTE 2026-11 : fiche du jeu (SPEC §18). « Toucher » redit le a.tell de tellControls (« TOUCHE LA COULEUR ») et
  // chaque légende nomme la couleur de son bouton, comme KEY_WORDS sur l'écran ; l'astuce « un point » vaut
  // MISS_PENALTY. À changer ensemble (C5, S6) : les valeurs d'un howto sont des littéraux, jamais des constantes (S2).
  howto: {
    aim: 'Marque le plus de points en répondant avant les autres',
    pad: { a: 'Toucher le rose', b: 'Toucher le cyan', c: 'Toucher le vert', d: 'Toucher le jaune' },
    tips: [
      'Attends la couleur : un appui trop tôt te coûte le tour',
      'Une erreur te coûte un point : ne tape pas au hasard',
    ],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'LE LABO' },
    traps: { label: 'Pièges', type: 'range', min: 0, max: 4, default: 2,
      labels: { 0: 'Aucun', 1: 'Rares', 2: 'Normaux', 3: 'Fréquents', 4: 'Partout' } },
    pace: { label: 'Rythme', type: 'choice', choices: ['calme', 'normal', 'nerveux'], default: 'normal' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
