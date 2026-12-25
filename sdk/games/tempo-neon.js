// Rôle : jeu officiel « Tempo Néon ». Des notes tombent sur quatre pistes aux couleurs des boutons ; tout le monde
// joue la même partition en même temps et marque selon sa précision, avec une série qui fait monter le multiplicateur.
// Contrat : sdk/SPEC.md, règles A à L, temps réel ; chaque pastille porte le pseudo de son joueur toute la manche (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; draw et bot ne modifient jamais `s` ;
// la partition sort de a.rand() seulement. Testé par : node sdk/validator/cli.js sdk/games/tempo-neon.js.

// Boutons du téléphone dans l'ordre de la manette : rose, cyan, vert, jaune. Une piste par bouton.
const KEYS = ['a', 'b', 'c', 'd']
const KEY_COLORS = ['pink', 'cyan', 'green', 'yellow']
const LANE_COUNT = 4

// Piste : les notes descendent de TOP_Y à la ligne de frappe en FALL_SECONDS, à vitesse constante.
const HW_X = 100
const LANE_W = 30
const TOP_Y = 15
const HIT_Y = 108
const HW_BOTTOM = 113
const NOTE_W = 22
const NOTE_H = 6
const FALL_SECONDS = 1.5
const FIRST_NOTE_T = 2

// Paliers de tempo (D6) : début de chaque palier en secondes, battements par minute, motifs de plus en plus syncopés.
const STAGE_FROM = [0, 20, 42, 66]
const STAGE_BPM = [96, 112, 128, 144]
const FINALE_STAGE = 3
const PACE_FACTORS = { doux: 0.85, normal: 1, fou: 1.12 }
const SLOTS_PER_MEASURE = 8
const PATTERNS = [
  [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 1, 0], [1, 0, 1, 0, 0, 0, 1, 0]],
  [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 1, 1, 0, 0, 1, 0], [0, 0, 1, 0, 1, 0, 1, 1]],
  [[1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 0, 1, 0, 1, 1, 0], [1, 0, 1, 1, 0, 1, 0, 0], [1, 1, 0, 1, 0, 0, 1, 0]],
  [[1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 1, 1, 1, 0, 1, 1], [1, 1, 1, 0, 1, 1, 0, 1], [1, 0, 1, 1, 0, 1, 1, 1]],
]
// Deux notes plus proches que ce délai ne tombent jamais sur la même piste.
const SAME_LANE_GAP = 0.3

// Fenêtres de frappe, en secondes autour de la note, identiques pour tous. Elles penchent vers le retard :
// la latence d'un téléphone (jusqu'à 150 ms) fait toujours arriver la frappe après le geste (C11).
const GOOD_EARLY = -0.15
const GOOD_LATE = 0.28
const PERFECT_EARLY = -0.07
const PERFECT_LATE = 0.14
const POINTS_PERFECT = 3
const POINTS_GOOD = 1
const STREAK_STEP = 8
const MULT_MAX = 4
const FINALE_FACTOR = 2
const JUDGE_GOOD = 1
const JUDGE_PERFECT = 2
const JUDGE_MISS = 3

// Passage des séries : la plus longue série tenue pendant ce passage rapporte une prime.
const SERIES_FROM = 44
const SERIES_TO = 60
const SERIES_BONUS = 50
const LAST_SECONDS = 10
const FLASH_SECONDS = 0.3
const BANNER_SECONDS = 1.6
const MISS_RUMBLE_FROM = 8
const RUMBLE_MS = 120
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 7

function stageAt(t) {
  let stage = 0
  for (let i = 1; i < STAGE_FROM.length; i++) if (t >= STAGE_FROM[i]) stage = i
  return stage
}

function paceFactor(a) {
  const factor = PACE_FACTORS[a.opt.pace]
  return typeof factor === 'number' ? factor : 1
}

// Une case de la partition vaut une croche : la moitié d'un battement.
function slotSeconds(a, stage) {
  return 30 / (STAGE_BPM[stage] * paceFactor(a))
}

function multiplier(streak) {
  return Math.min(MULT_MAX, 1 + Math.floor(streak / STREAK_STEP))
}

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 7 au plus.
function playSfx(s, a, name) {
  s.sfxLog = s.sfxLog.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxLog.length >= SFX_MAX_PER_WINDOW) return
  s.sfxLog.push(a.frame)
  a.sfx(name)
}

function showBanner(s, text) {
  s.banner = text
  s.bannerT = BANNER_SECONDS
}

// Premier palier : des escaliers, un pas à gauche ou à droite ; ensuite des sauts libres, jamais deux fois la même
// piste quand les notes se suivent de près.
function pickLane(s, a, t, stage) {
  const close = t - s.lastNoteT < SAME_LANE_GAP
  const step = stage === 0 ? a.pick([1, 3]) : a.randInt(close ? 1 : 0, 3)
  return (s.lane + step) % LANE_COUNT
}

function addSlot(s, a) {
  const t = s.chartT
  if (s.slot === 0) {
    s.measureStage = stageAt(t)
    s.slotDur = slotSeconds(a, s.measureStage)
    s.pattern = a.pick(PATTERNS[s.measureStage]).slice()
  }
  if (s.slot % 2 === 0) s.beats.push({ t: t, down: s.slot === 0, stage: s.measureStage, played: false })
  if (s.pattern[s.slot] === 1) {
    s.lane = pickLane(s, a, t, s.measureStage)
    s.notes.push({ id: s.nextId, t: t, lane: s.lane, j: a.players.map(function () { return 0 }) })
    s.nextId += 1
    s.lastNoteT = t
  }
  s.chartT = t + s.slotDur
  s.slot = (s.slot + 1) % SLOTS_PER_MEASURE
}

// La partition s'écrit juste avant d'entrer à l'écran : FALL_SECONDS d'avance.
function scheduleChart(s, a) {
  let guard = 0
  while (s.chartT < a.t + FALL_SECONDS + a.dt && guard < SLOTS_PER_MEASURE) {
    addSlot(s, a)
    guard += 1
  }
}

// Le métronome marque chaque battement ; le premier battement d'un palier annonce le nouveau tempo.
function playBeats(s, a) {
  s.beats.forEach(function (b) {
    if (b.played || a.t < b.t) return
    b.played = true
    playSfx(s, a, b.down ? 'bounce' : 'blip')
    if (b.stage <= s.shownStage) return
    s.shownStage = b.stage
    showBanner(s, b.stage === FINALE_STAGE ? 'FINAL X2' : 'TEMPO +')
  })
  s.beats = s.beats.filter(function (b) {
    return a.t - b.t < FLASH_SECONDS
  })
}

function initState(a) {
  return {
    racers: a.players.map(function () {
      return { streak: 0, best: 0, run: 0, seriesMax: 0, flash: 0, judge: 0 }
    }),
    notes: [], beats: [], sfxLog: [], nextId: 0,
    chartT: FIRST_NOTE_T, slot: 0, slotDur: 0.3, pattern: PATTERNS[0][0].slice(), measureStage: 0,
    lane: 0, lastNoteT: -1, shownStage: 0, banner: '', bannerT: 0, series: 'before', told: false,
  }
}

// Mise en page : rangée des pastilles sous la piste, pseudos en dessous, sur deux ou trois lignes quand on est nombreux.
const PAD_Y = 134
const PAD_R = 6
const PAD_SPACING_MAX = 76
const PAD_SPAN = 244
const TAG_Y = 149
const TAG_ROW_GAP = 8
const TWO_ROWS_FROM = 5
const THREE_ROWS_FROM = 7
const DIM_ALPHA = 0.35
const GONE_ALPHA = 0.2
const BEAT_ALPHA = 0.35
const PASSED_ALPHA = 0.4
const TARGET_R = 5
const CROSS_HALF = 3
const MULT_LIFT = 3
const RUN_LIFT = 22
const VENUE_MAX = 14
const SIDE_LEFT_X = 50
const SIDE_RIGHT_X = 270
const BANNER_Y = 52

// Pendant le passage des séries, on ne compte que les notes jouées dans le passage : un retardataire a sa chance.
function updateSeries(s, a) {
  if (s.series === 'before' && a.t >= SERIES_FROM) {
    s.series = 'on'
    s.racers.forEach(function (r) {
      r.run = 0
      r.seriesMax = 0
    })
    showBanner(s, 'SERIES !')
    return
  }
  if (s.series !== 'on' || a.t < SERIES_TO) return
  s.series = 'after'
  const record = s.racers.reduce(function (m, r) { return Math.max(m, r.seriesMax) }, 0)
  if (record <= 0) return
  a.players.forEach(function (p) {
    if (s.racers[p.id].seriesMax !== record) return
    a.addScore(p, SERIES_BONUS)
    a.popup(padX(a, p.id), PAD_Y - PAD_R - 12, '+' + SERIES_BONUS, 'yellow')
    a.burst(padX(a, p.id), PAD_Y, p.color, 12)
  })
  playSfx(s, a, 'power')
  showBanner(s, 'RECORD +' + SERIES_BONUS)
}

function laneCenter(lane) {
  return HW_X + lane * LANE_W + LANE_W / 2
}

// Pastilles en rangée sous la ligne de frappe, resserrées au centre quand on est peu nombreux.
function padX(a, id) {
  const n = a.players.length
  if (n <= 1) return a.W / 2
  const spacing = Math.min(PAD_SPACING_MAX, PAD_SPAN / (n - 1))
  return Math.round(a.W / 2 + (id - (n - 1) / 2) * spacing)
}

function scoreHit(s, a, p, note, gap) {
  const r = s.racers[p.id]
  const perfect = gap >= PERFECT_EARLY && gap <= PERFECT_LATE
  note.j[p.id] = perfect ? JUDGE_PERFECT : JUDGE_GOOD
  const factor = s.shownStage === FINALE_STAGE ? FINALE_FACTOR : 1
  const points = (perfect ? POINTS_PERFECT : POINTS_GOOD) * multiplier(r.streak) * factor
  r.streak += 1
  r.best = Math.max(r.best, r.streak)
  if (s.series === 'on') {
    r.run += 1
    r.seriesMax = Math.max(r.seriesMax, r.run)
  }
  r.flash = FLASH_SECONDS
  r.judge = note.j[p.id]
  a.addScore(p, points)
  // Pendant le passage des séries, le compteur au-dessus de la pastille sert de retour : pas de points volants.
  if (s.series !== 'on') a.popup(padX(a, p.id), PAD_Y - PAD_R - 4, '+' + points, perfect ? 'white' : p.color)
  if (!perfect || note.rang) return
  note.rang = true
  playSfx(s, a, 'coin')
  a.burst(laneCenter(note.lane), HIT_Y, KEY_COLORS[note.lane], 6)
}

function breakStreak(s, a, p) {
  const r = s.racers[p.id]
  if (r.streak >= MISS_RUMBLE_FROM) a.rumble(p, RUMBLE_MS)
  r.streak = 0
  r.run = 0
  r.flash = FLASH_SECONDS
  r.judge = JUDGE_MISS
}

// La note la plus proche sur la piste du bouton, pas encore jouée par ce joueur, dans la fenêtre de frappe.
function findNote(s, a, id, lane) {
  let best = null
  let bestGap = Infinity
  s.notes.forEach(function (n) {
    const gap = a.t - n.t
    if (n.lane !== lane || n.j[id] !== 0 || gap < GOOD_EARLY || gap > GOOD_LATE) return
    if (Math.abs(gap) < bestGap) {
      best = n
      bestGap = Math.abs(gap)
    }
  })
  return best
}

// Une frappe sans note casse la série : marteler les quatre boutons ne paie jamais.
function judgeInputs(s, a) {
  a.players.forEach(function (p) {
    KEYS.forEach(function (key, lane) {
      if (!a.pressed(p, key)) return
      const note = findNote(s, a, p.id, lane)
      if (note) scoreHit(s, a, p, note, a.t - note.t)
      else breakStreak(s, a, p)
    })
  })
}

function closeNotes(s, a) {
  s.notes.forEach(function (n) {
    if (n.closed || a.t - n.t <= GOOD_LATE) return
    n.closed = true
    a.players.forEach(function (p) {
      if (n.j[p.id] !== 0) return
      n.j[p.id] = JUDGE_MISS
      breakStreak(s, a, p)
    })
  })
  s.notes = s.notes.filter(function (n) {
    return a.t - n.t < GOOD_LATE + FLASH_SECONDS
  })
}

function updateRound(s, a) {
  if (!s.told) a.players.forEach(function (p) { a.tell(p, '4 BOUTONS = 4 PISTES') })
  s.told = true
  scheduleChart(s, a)
  playBeats(s, a)
  judgeInputs(s, a)
  closeNotes(s, a)
  updateSeries(s, a)
  s.racers.forEach(function (r) { r.flash = Math.max(0, r.flash - a.dt) })
  s.bannerT = Math.max(0, s.bannerT - a.dt)
}

function noteY(a, t) {
  return HIT_Y - ((t - a.t) / FALL_SECONDS) * (HIT_Y - TOP_Y)
}

function inLastSeconds(a) {
  return a.timeLeft <= LAST_SECONDS
}

// Les lignes de mesure descendent avec les notes : on voit le temps arriver avant de l'entendre.
function drawHighway(s, g, a) {
  const width = LANE_W * LANE_COUNT
  g.rect(HW_X - 2, TOP_Y, width + 4, HW_BOTTOM - TOP_Y, 'panel')
  g.alpha(BEAT_ALPHA)
  for (let i = 1; i < LANE_COUNT; i++) g.line(HW_X + i * LANE_W, TOP_Y, HW_X + i * LANE_W, HW_BOTTOM - 1, 'gray')
  s.beats.forEach(function (b) {
    const y = Math.round(noteY(a, b.t))
    if (y < TOP_Y || y > HIT_Y) return
    g.line(HW_X, y, HW_X + width - 1, y, b.down ? 'white' : 'gray')
  })
  g.alpha(1)
  // Dix dernières secondes : la ligne de frappe clignote à 2 Hz (D7, F14).
  const hot = inLastSeconds(a) && Math.floor(a.t * 4) % 2 === 0
  g.rect(HW_X - 2, HIT_Y - 1, width + 4, 2, hot ? 'blue' : 'white')
  for (let lane = 0; lane < LANE_COUNT; lane++) g.ring(laneCenter(lane), HIT_Y, TARGET_R, KEY_COLORS[lane])
}

// Une note brille dans la fenêtre « parfait » ; passée la ligne, elle s'éteint.
function drawNotes(s, g, a) {
  s.notes.forEach(function (n) {
    const y = Math.round(noteY(a, n.t))
    if (y < TOP_Y + NOTE_H / 2 || y > HW_BOTTOM - NOTE_H / 2) return
    const x = Math.round(laneCenter(n.lane) - NOTE_W / 2)
    const gap = a.t - n.t
    const now = gap >= PERFECT_EARLY && gap <= PERFECT_LATE
    g.alpha(gap > PERFECT_LATE ? PASSED_ALPHA : 1)
    g.glow(now)
    g.rect(x, y - NOTE_H / 2, NOTE_W, NOTE_H, KEY_COLORS[n.lane])
    g.glow(false)
    g.rect(x + 2, y - NOTE_H / 2, NOTE_W - 4, 1, 'white')
  })
  g.alpha(1)
}

function tagRows(a) {
  const n = a.players.length
  return n >= THREE_ROWS_FROM ? 3 : n >= TWO_ROWS_FROM ? 2 : 1
}

function bestRun(s) {
  return s.racers.reduce(function (m, r) { return Math.max(m, r.run) }, 0)
}

// La pastille s'allume à la couleur du joueur quand il frappe juste, cerclée de blanc sur un « parfait » ;
// une croix dit la note ratée. Au-dessus : le multiplicateur, ou la série en grand pendant le passage des séries.
function drawPads(s, g, a) {
  const rows = tagRows(a)
  const record = bestRun(s)
  a.players.forEach(function (p) {
    const r = s.racers[p.id]
    const x = padX(a, p.id)
    const lit = r.flash > 0 && r.judge !== JUDGE_MISS
    g.alpha(!a.connected(p) ? GONE_ALPHA : lit ? 1 : DIM_ALPHA)
    g.circle(x, PAD_Y, PAD_R, p.color)
    g.alpha(1)
    g.glow(lit && r.judge === JUDGE_PERFECT)
    if (lit) g.ring(x, PAD_Y, PAD_R + 2, r.judge === JUDGE_PERFECT ? 'white' : p.color)
    g.glow(false)
    if (r.flash > 0 && r.judge === JUDGE_MISS) {
      g.line(x - CROSS_HALF, PAD_Y - CROSS_HALF, x + CROSS_HALF, PAD_Y + CROSS_HALF, 'white')
      g.line(x - CROSS_HALF, PAD_Y + CROSS_HALF, x + CROSS_HALF, PAD_Y - CROSS_HALF, 'white')
    }
    // Le chiffre du multiplicateur s'inscrit dans la pastille : le dessus reste aux points qui montent.
    const mult = multiplier(r.streak)
    if (mult > 1) g.text(String(mult), x + 1, PAD_Y - MULT_LIFT, lit ? 'black' : 'white', { align: 'center' })
    if (s.series === 'on') {
      const lead = record > 0 && r.run === record
      g.text(String(r.run), x, PAD_Y - RUN_LIFT, lead ? 'yellow' : 'white', { size: 2, align: 'center' })
    }
    g.alpha(a.connected(p) ? 1 : GONE_ALPHA)
    g.tag(p, x, TAG_Y + (p.id % rows) * TAG_ROW_GAP)
    g.alpha(1)
  })
}

// À gauche : le lieu, puis la règle des points, ou le record du passage des séries. À droite : le tempo et ses paliers.
function drawSides(s, g, a) {
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (venue.length > 0) g.text(venue, SIDE_LEFT_X, 20, 'white', { align: 'center' })
  if (s.series === 'on') {
    const record = bestRun(s)
    const leader = a.players.find(function (p) { return record > 0 && s.racers[p.id].run === record })
    g.text('SERIES', SIDE_LEFT_X, 44, 'yellow', { size: 2, align: 'center' })
    g.text(String(record), SIDE_LEFT_X, 64, leader ? leader.color : 'white', { size: 3, align: 'center' })
    if (leader) g.tag(leader, SIDE_LEFT_X, 94)
  } else {
    g.text('PARFAIT +3', SIDE_LEFT_X, 48, 'white', { align: 'center' })
    g.text('BIEN +1', SIDE_LEFT_X, 60, 'white', { align: 'center' })
    g.text('SERIE = X2 X3', SIDE_LEFT_X, 76, 'yellow', { align: 'center' })
  }
  g.text('TEMPO', SIDE_RIGHT_X, 22, 'gray', { align: 'center' })
  g.text(String(Math.round(STAGE_BPM[s.shownStage] * paceFactor(a))), SIDE_RIGHT_X, 33, 'white', { size: 2, align: 'center' })
  for (let i = 0; i < STAGE_BPM.length; i++) g.rect(SIDE_RIGHT_X - 22 + i * 12, 54, 8, 4, i <= s.shownStage ? 'white' : 'gray')
  // Sans halo : en taille 1, le halo rend le texte illisible.
  if (s.shownStage === FINALE_STAGE) g.text('FINAL X2', SIDE_RIGHT_X, 70, 'yellow', { align: 'center' })
  if (inLastSeconds(a)) g.text('DERNIERES', SIDE_RIGHT_X, 88, 'white', { align: 'center' })
  if (inLastSeconds(a)) g.text('NOTES', SIDE_RIGHT_X, 98, 'white', { align: 'center' })
}

// Texte seul, sans cadre : les notes restent visibles sous l'annonce.
function drawBanner(s, g, a) {
  if (s.bannerT <= 0 || s.banner.length === 0) return
  g.glow(true)
  g.text(s.banner, a.W / 2, BANNER_Y, 'yellow', { size: 2, align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawHighway(s, g, a)
  drawNotes(s, g, a)
  drawPads(s, g, a)
  drawSides(s, g, a)
  drawBanner(s, g, a)
}

// Robot : son niveau (option) règle l'écart de ses frappes autour de la note et ses oublis.
const BOT_SPREAD = [0.26, 0.19, 0.13, 0.09, 0.06]
const BOT_SKIP = [0.22, 0.12, 0.07, 0.04, 0.015]
const BOT_LAG = 0.03
const BOT_STRAIN = 0.2
const BOT_HOLD = 0.05
const HASH_MUL_NOTE = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SALT_SKIP = 0.618
const HASH_SALT_WRONG = 2.414
const HASH_SCALE = 43758.5453

// Pseudo-hasard pur (note, joueur) : un robot ne modifie pas s et ne décale pas le hasard de la partition.
function botNoise(note, pid, salt) {
  const v = Math.sin(note.t * HASH_MUL_NOTE + note.id + pid * HASH_MUL_ID + salt) * HASH_SCALE
  return v - Math.floor(v)
}

// Le robot vise la prochaine note qu'il n'a pas jouée, frappe un peu avant ou après, en oublie parfois,
// et se trompe de piste de temps en temps : il ne lit que ce qui est à l'écran. Plus le tempo monte, moins il est précis.
function botInput(s, p, a) {
  const input = { a: false, b: false, c: false, d: false }
  const level = a.clamp(Math.round(Number(a.opt.botLevel) || 3), 1, BOT_SPREAD.length) - 1
  const strain = 1 + BOT_STRAIN * s.shownStage
  let target = null
  s.notes.forEach(function (n) {
    if (n.j[p.id] === 0 && (!target || n.t < target.t)) target = n
  })
  if (!target || botNoise(target, p.id, HASH_SALT_SKIP) < BOT_SKIP[level] * strain) return input
  const pressAt = target.t + BOT_LAG + (botNoise(target, p.id, 0) * 2 - 1) * BOT_SPREAD[level] * strain
  if (a.t < pressAt || a.t >= pressAt + BOT_HOLD) return input
  const wrong = botNoise(target, p.id, HASH_SALT_WRONG) < BOT_SKIP[level] / 2
  input[KEYS[wrong ? (target.lane + 1) % LANE_COUNT : target.lane]] = true
  return input
}

Arcadian.game({
  title: 'Tempo Néon',
  tagline: 'Frappe chaque note pile en rythme et garde ta série plus longtemps que tes amis',
  players: { min: 1, max: 8 },
  controls: 'abcd',
  duration: 90,
  genre: ['reflexe', 'sport'],
  tags: ['rythme', 'musique', 'notes', 'tempo', 'serie'],
  // NOTE 2026-11 : fiche du jeu (SPEC §18). Les boutons ont la couleur de leur piste (KEY_COLORS) : la légende nomme la
  // piste par sa couleur et rejoint le a.tell du début de manche (S6). Les astuces reprennent judgeInputs et STREAK_STEP.
  howto: {
    aim: 'Marque le plus de points : frappe juste et enchaîne',
    pad: { a: 'Frapper rose', b: 'Frapper cyan', c: 'Frapper vert', d: 'Frapper jaune' },
    tips: ['Une frappe sans note casse ta série : ne martèle pas', 'Tous les 8 coups justes de suite, ton multiplicateur monte'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: 14, default: 'LE TEMPO' },
    pace: { label: 'Tempo', type: 'choice', choices: ['doux', 'normal', 'fou'], default: 'normal' },
    botLevel: { label: 'Niveau des IA', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Débutant', 2: 'Facile', 3: 'Moyen', 4: 'Fort', 5: 'Expert' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
