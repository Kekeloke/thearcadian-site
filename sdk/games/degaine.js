// Rôle : jeu officiel « Dégaine ! », duels de réflexe au pistolet à eau entre cactus : tirer au signal FEU !, jamais avant.
// Contrat : sdk/SPEC.md, règles A à T, temps réel, v1.6 (a.announce, a.award, a.sfx avec step) ; le pseudo suit son cactus (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/degaine.js, puis node scripts/make-shots.js degaine.

// Déroulé d'un duel : « PRÊTS ? », attente tirée au sort semée de leurres, FEU !, classement, duel suivant.
const READY_SECONDS = 1.2
const WAIT_MIN = 1.6
const WAIT_MAX = 4.2
const PACE_SCALE = { calme: 1.25, normal: 1, nerveux: 0.75 }
// a.ramp raccourcit l'attente jusqu'à 75 % en fin de manche et ajoute un leurre (D6).
const RAMP_WAIT_END = 0.75
const RAMP_DECOY_END = 1
// Le duel reste ouvert 1,2 s après le signal : 150 ms de réseau comprises, chacun a le temps de tirer (C11).
const FIRE_WINDOW = 1.2
// Un tir arrivé moins de 0,1 s après le signal est parti avant : aucun humain ne réagit si vite.
const ANTICIPATION = 0.1
// NOTE 2026-11 : l'écart naturel entre deux bons tireurs est d'environ 21 ms, la latence du réseau varie davantage :
// deux tirs à 3 pas l'un de l'autre sont ex aequo et marquent autant.
const TIE_SECONDS = 0.05
// Le chrono du tir s'additionne pas à pas (1/60 s) et dérive d'un rien : cette marge garde exacts les seuils de 6 pas
// (anticipation) et de 3 pas (ex aequo), sinon un même écart compterait ou non selon l'arrondi.
const STEP_EPSILON = 0.001
const RESULT_SECONDS = 1.4
// Un texte du panneau reste au moins une seconde (G4).
const TEXT_MIN_SECONDS = 1
// Un leurre reste affiché 1,1 s (G4) et finit avant le signal ; jamais de leurre dans la première demi-seconde.
const DECOY_SHOW = 1.1
const DECOY_GAP = 0.25
const DECOY_FIRST = 0.5
const DECOY_MAX = 6
// Une action possible toutes les 5 s au plus (D5) : l'attente ne dépasse jamais 5 s, même au rythme calme de nuit.
const WAIT_CAP = 5
// Duel à deux signaux, dès le 3e duel, un sur quatre : le premier FEU ! est un leurre ; la consigne reste lisible
// sous le panneau, et un temps mort de 0,5 s sépare les deux FEU ! pour qu'on les compte (E11).
const TWICE_FROM = 3
const TWICE_CHANCE = 0.25
const TWICE_READ = 0.6
const TWICE_GAP = 0.5
const TWICE_MIN_WAIT = 2.4
const TWICE_TEXT = 'AU 2E FEU'
const FIRE_TEXT = 'FEU !'

// Points selon l'ordre de tir ; prime pour qui bat le shérif (le meneur), revanche pour le dernier qui gagne (E6, T5).
const POINTS_BY_RANK = [3, 2, 1]
const BOUNTY = 2
const COMEBACK = 1
const X2_FROM = 2 / 3
const MULT_X2 = 2
const MULT_FINAL = 3
const FINAL_SECONDS = 10
// Le duel final doit tenir avant la sonnerie : prêts, attente d'au moins 1 s, fenêtre de tir.
const FINAL_MIN_WAIT = 1
const END_MARGIN = 0.3
const SLAM_STREAK = 5
const ANNOUNCE_GAP = 3.2
const LAST_STEP_FACTOR = 1.5
const LAST_SECONDS = 10

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const STEP_MAX = 12

// Règle du jour, tirée à chaque manche (T10) : quels leurres, combien en plus, attente plus courte ou plus longue.
const DAYS = [
  { name: 'MIDI PILE', kinds: ['word', 'word', 'bird', 'bell'], extra: 0, wait: 1, night: false },
  { name: 'JOUR DE VENT', kinds: ['bird', 'weed', 'word', 'bird'], extra: 1, wait: 1, night: false },
  { name: 'NUIT NOIRE', kinds: ['word', 'bell', 'bird', 'word'], extra: 0, wait: 1.1, night: true },
  { name: 'JOUR DE FOIRE', kinds: ['cracker', 'word', 'cracker', 'bell'], extra: 1, wait: 0.8, night: false },
]
const DECOY_WORDS = ['FEUILLE', 'FEUX', 'PEU !', 'JEU !', 'FEUTRE', 'FOU !', 'FÈVE !']
const DECOY_BOARD = { bell: 'DONG !', cracker: 'PÉTARD !' }

// Décor : panneau en bois au centre, saloon à gauche, clocher à droite, sol de sable en bas.
const BOARD_X = 160
const BOARD_Y = 20
const BOARD_W = 124
const BOARD_H = 36
const GROUND_Y = 118
const SALOON_X = 6
const SALOON_Y = 70
const SALOON_W = 74
const SALOON_H = 48
const TOWER_X = 262
const TOWER_Y = 56
const TOWER_W = 34
const SUN_X = 282
const SUN_Y = 32
const SUN_R = 9
const BIRD_Y = 64
const WEED_Y = 112
const WEED_R = 5
const VENUE_MAX = 12

// Cactus en deux rangs décalés : à 8 joueurs, deux pseudos voisins sur un même rang sont à 70 px (B6, B10).
const FIELD_LEFT = 20
const FIELD_W = 280
const FRONT_FEET_Y = 172
const BACK_FEET_Y = 150
const STAGGER_FROM = 5
const CACTUS_SCALE = 2
const TAG_LIFT = 5
const HOP_SECONDS = 0.15
const DENY_SECONDS = 0.25
const JET_SECONDS = 0.35
const JET_LEN = 22
const FLASH_SECONDS = 0.2
const FLASH_ALPHA = 0.35
const GHOST_ALPHA = 0.35
const NOTCH_MAX = 5
const SPLASH_MAX = 24
const SPLASH_SECONDS = 0.6
const BLINK_HZ = 2

const SKY_STARS = [[30, 22], [64, 40], [92, 18], [228, 26], [250, 46], [304, 58], [16, 54], [212, 60]]
const STAR_R = 1

const CACTUS = [
  '....####....',
  '...#kkkk#...',
  '.##########.',
  '...######...',
  '...#wk#wk#..',
  '...######...',
  '...##kk##...',
  '##.######...',
  '##.######bbw',
  '########bb..',
  '...######...',
  '...######...',
  '...######...',
  '...######...',
  '...##..##...',
  '..###..###..',
]

// Trempé : yeux fermés, bras ballants, gouttes ; il rejoue au duel suivant (aucune élimination, T11).
const CACTUS_WET = [
  '....####....',
  '...#kkkk#...',
  '.##########.',
  '...######...',
  '...#kk#kk#..',
  '...######...',
  '...#kkkk#...',
  '...######...',
  '.#.######.#.',
  '.#.######.#.',
  '.#.######.#.',
  '...######...',
  '.b.######...',
  '...######.b.',
  '...##..##...',
  '..###..###..',
]

const BIRD = ['s........s', '.ss....ss.', '..ssssss..', '....kk....']
const BADGE = ['..w..', 'wwwww', '.www.', '.w.w.', 'w...w']

// Titres de fin, par ordre de priorité ; chacun repart avec un titre, le dernier compris (E15, T9).
// Ordre lu par titleScore : temps moyen le plus court, duels gagnés, plus longue série, duel final gagné, aucun faux
// départ, faux départs sur un leurre, arrosages, temps moyen le plus long.
const TITLES = [
  "GÂCHETTE D'OR", 'ROI DU DUEL', 'INARRÊTABLE', 'DERNIER SURSAUT',
  "NERFS D'ACIER", 'AMI DES LEURRES', 'TOUJOURS TREMPÉ', 'TORTUE DU DÉSERT',
]
const TITLE_NONE = -1000000
// Titres de repli, mérités eux aussi (T9) : a gagné un duel, a tiré sans jamais gagner, n'a fait que des faux départs,
// n'a jamais tiré.
const TITLE_WINNER = 'BONNE DÉGAINE'
const TITLE_SHOOTER = 'PISTOLET MOUILLÉ'
const TITLE_HASTY = 'TROP PRESSÉ'
const TITLE_STILL = 'CACTUS ZEN'

// Robot : temps de réaction humain, et il se fait avoir par un leurre une fois sur dix environ.
const BOT_REACT_MIN = 0.22
const BOT_REACT_MAX = 0.5
const BOT_FOOLED_CHANCE = 0.1
const BOT_FOOL_DELAY = 0.3
const HASH_MUL_DUEL = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function cactusX(a, id) {
  return Math.round(FIELD_LEFT + (FIELD_W * (id + 0.5)) / Math.max(1, a.players.length))
}

function feetY(a, id) {
  if (a.players.length < STAGGER_FROM) return FRONT_FEET_Y
  return id % 2 === 0 ? FRONT_FEET_Y : BACK_FEET_Y
}

function makeGun() {
  return {
    shotAt: -1, early: false, place: 0, wet: false, streak: 0, best: 0, wins: 0, falseStarts: 0,
    decoyFalls: 0, soaked: 0, reactSum: 0, reactN: 0, finalWin: false, hopT: 0, denyT: 0, jetT: 0,
  }
}

// Tous les cactus sont à égale distance du panneau ; seule la règle du jour est tirée au sort (B3, T10).
function initState(a) {
  return {
    day: a.randInt(0, DAYS.length - 1),
    phase: 'ready', phaseT: READY_SECONDS, duel: 1, waitT: 0, fireAt: 0, fireT: 0, feuT: 0, twice: false,
    decoys: [], cue: null, mult: 1, x2: false, final: false, daySaid: false, x2Said: false, finalSaid: false,
    lastAnnounce: -99, sheriff: -1, tailScore: -1, lastTick: -1, flashT: 0, told: false, sfxFrames: [], splashes: [],
    gun: a.players.map(makeGun),
  }
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.floor(step), 0, STEP_MAX))
}

// G8 : deux annonces à 3,2 s au moins ; une annonce refusée se retente au pas suivant.
function sayBig(s, a, text, color) {
  if (a.t - s.lastAnnounce < ANNOUNCE_GAP) return false
  s.lastAnnounce = a.t
  a.announce(text, color)
  return true
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A = TIRER AU SIGNAL')
  })
}

// Règle du jour au départ, X2 au dernier tiers, DUEL FINAL à 10 s, un bip par seconde à la fin (T8, T10, D6, D7).
function updateMoments(s, a) {
  if (!s.daySaid) s.daySaid = sayBig(s, a, DAYS[s.day].name, 'white')
  if (!s.x2 && roundProgress(a) >= X2_FROM) s.x2 = true
  if (s.x2 && !s.x2Said && s.daySaid) s.x2Said = sayBig(s, a, 'X2', 'cyan')
  if (!s.final && a.timeLeft <= FINAL_SECONDS) s.final = true
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
  const calm = s.phase === 'wait' ? 0.2 : 0.55
  a.intensity(a.clamp(calm + (s.final ? 0.3 : 0) + (s.x2 ? 0.15 : 0), 0, 1))
}

function leaderId(a) {
  let best = 0
  let id = -1
  let tied = false
  a.players.forEach(function (p) {
    const v = a.score(p)
    if (v > best) {
      best = v
      id = p.id
      tied = false
    } else if (v === best && v > 0) tied = true
  })
  return tied ? -1 : id
}

function lowestScore(a) {
  let low = Infinity
  let high = 0
  a.players.forEach(function (p) {
    low = Math.min(low, a.score(p))
    high = Math.max(high, a.score(p))
  })
  return low < high ? low : -1
}

function waitSeconds(s, a) {
  const pace = PACE_SCALE[a.opt.pace] === undefined ? 1 : PACE_SCALE[a.opt.pace]
  const drawn = a.lerp(WAIT_MIN, WAIT_MAX, a.rand()) * DAYS[s.day].wait * pace * a.ramp(1, RAMP_WAIT_END)
  const base = Math.min(WAIT_CAP, s.twice ? Math.max(TWICE_MIN_WAIT, drawn) : drawn)
  // Le duel final tient avant la sonnerie : l'attente se raccourcit sans passer sous une seconde.
  if (!s.final) return base
  return Math.max(FINAL_MIN_WAIT, Math.min(base, a.timeLeft - FIRE_WINDOW - END_MARGIN))
}

// Leurres régulièrement espacés puis décalés d'un bloc : chacun reste 1,1 s et finit avant le signal (E11, G4).
function planDecoys(s, a, wait) {
  const day = DAYS[s.day]
  const level = a.clamp(Math.round(a.opt.decoys), 1, 5)
  const most = level + day.extra + Math.round(a.ramp(0, RAMP_DECOY_END))
  const span = wait - DECOY_SHOW - DECOY_FIRST - (s.twice ? TWICE_GAP : 0)
  const step = DECOY_SHOW + DECOY_GAP
  const room = span < 0 ? 0 : Math.floor(span / step) + 1
  const count = Math.min(Math.max(s.twice ? 1 : 0, a.randInt(0, most)), room, DECOY_MAX)
  const slack = count > 0 ? span - (count - 1) * step : 0
  const shift = a.rand() * Math.max(0, slack)
  const list = []
  for (let k = 0; k < count; k++) {
    const kind = a.pick(day.kinds)
    const text = kind === 'word' ? a.pick(DECOY_WORDS) : DECOY_BOARD[kind] || ''
    list.push({ kind: kind, text: text, at: DECOY_FIRST + shift + k * step, done: false })
  }
  // Duel à deux signaux : un des leurres devient le premier FEU !, tel que le vrai, sans l'éclair blanc.
  if (s.twice && list.length > 0) {
    const fake = list[a.randInt(0, list.length - 1)]
    fake.kind = 'fake'
    fake.text = FIRE_TEXT
  }
  return list
}

function startWait(s, a) {
  s.phase = 'wait'
  s.waitT = 0
  s.fireAt = waitSeconds(s, a)
  s.decoys = planDecoys(s, a, s.fireAt)
  s.sheriff = leaderId(a)
  s.tailScore = lowestScore(a)
}

function showDecoy(s, a, d) {
  d.done = true
  s.cue = { kind: d.kind, text: d.text, t: DECOY_SHOW, dir: s.duel % 2 === 0 ? 1 : -1 }
  if (d.kind === 'cracker') {
    a.burst(BOARD_X + (s.duel % 2 === 0 ? 50 : -50), GROUND_Y - 6, 'white', 14)
    a.shake(2, 0.15)
    playSfx(s, a, 'boom')
  } else if (d.kind === 'fake') {
    a.shake(1, 0.1)
    playSfx(s, a, 'bounce')
  } else if (d.kind === 'bird' || d.kind === 'weed') playSfx(s, a, 'jump')
  else playSfx(s, a, 'blip')
}

// FEU ! reste au panneau une seconde au moins (G4), même quand tout le monde a tiré avant.
function fire(s, a) {
  s.phase = 'fire'
  s.fireT = 0
  s.feuT = TEXT_MIN_SECONDS
  s.cue = null
  s.flashT = FLASH_SECONDS
  a.shake(1, 0.1)
  playSfx(s, a, 'bounce')
}

function headY(a, id) {
  return feetY(a, id) - CACTUS.length * CACTUS_SCALE
}

function soak(s, a, p) {
  const gun = s.gun[p.id]
  gun.wet = true
  gun.soaked += 1
  gun.streak = 0
  const x = cactusX(a, p.id)
  const y = headY(a, p.id) + 6
  a.burst(x, y, 'blue', 12)
  if (s.splashes.length < SPLASH_MAX) s.splashes.push({ x: x, y: y, t: SPLASH_SECONDS })
}

// Faux départ : le tireur est trempé devant tout le monde et perd sa série ; il rejoue au duel suivant (T4, T11).
function falseStart(s, a, p) {
  const gun = s.gun[p.id]
  gun.early = true
  gun.falseStarts += 1
  if (s.cue !== null) gun.decoyFalls += 1
  soak(s, a, p)
  playSfx(s, a, 'hit')
  a.shake(2, 0.15)
  a.rumble(p, 200)
  a.tell(p, 'TROP TÔT !')
  a.popup(cactusX(a, p.id), headY(a, p.id) - 14, 'TROP TÔT', 'red')
}

// Tout appui répond tout de suite : un jet d'eau, un faux départ, ou l'anneau de refus (C8).
function onTap(s, a, p) {
  const gun = s.gun[p.id]
  const done = gun.early || gun.shotAt >= 0
  if (s.phase === 'wait' && !done) {
    falseStart(s, a, p)
    return
  }
  if (s.phase !== 'fire' || done) {
    gun.denyT = DENY_SECONDS
    return
  }
  if (s.fireT < ANTICIPATION - STEP_EPSILON) {
    falseStart(s, a, p)
    return
  }
  gun.shotAt = s.fireT
  gun.jetT = JET_SECONDS
  gun.hopT = HOP_SECONDS
  gun.reactSum += s.fireT
  gun.reactN += 1
  playSfx(s, a, 'shoot')
  a.popup(cactusX(a, p.id), headY(a, p.id) - 14, s.fireT.toFixed(2), p.color)
}

// Joueurs présents qui peuvent encore tirer dans ce duel.
function stillArmed(s, a) {
  return a.players.filter(function (p) {
    const gun = s.gun[p.id]
    return a.connected(p) && !gun.early && gun.shotAt < 0
  }).length
}

function shootersInOrder(s, a) {
  const list = a.players.filter(function (p) {
    return s.gun[p.id].shotAt >= 0
  })
  list.sort(function (p, q) {
    return s.gun[p.id].shotAt - s.gun[q.id].shotAt
  })
  return list
}

// Places par ordre de tir ; deux tirs à 3 pas d'écart ou moins partagent la place du premier (C11).
function rankShooters(s, list) {
  let groupAt = -1
  let groupPlace = 0
  list.forEach(function (p, i) {
    const gun = s.gun[p.id]
    if (groupAt < 0 || gun.shotAt - groupAt > TIE_SECONDS + STEP_EPSILON) {
      groupAt = gun.shotAt
      groupPlace = i + 1
    }
    gun.place = groupPlace
  })
}

// Le premier marque, le shérif battu rapporte une prime, le dernier du classement qui gagne une revanche (E6, T5) ;
// le plus lent, arrosé, ne marque rien : à deux, le duel se gagne ou se perd en entier.
function scoreShooter(s, a, p) {
  const gun = s.gun[p.id]
  if (gun.wet) return
  const base = gun.place <= POINTS_BY_RANK.length ? POINTS_BY_RANK[gun.place - 1] : 0
  let points = base * s.mult
  let label = ''
  // La prime paie qui bat le shérif, pas qui tire ex aequo avec lui.
  if (gun.place === 1 && s.sheriff >= 0 && s.sheriff !== p.id && s.gun[s.sheriff].place !== 1) {
    points += BOUNTY
    label = ' PRIME'
  } else if (gun.place === 1 && s.tailScore >= 0 && a.score(p) === s.tailScore) {
    points += COMEBACK
    label = ' REVANCHE'
  }
  if (points <= 0) return
  const x = cactusX(a, p.id)
  a.addScore(p, points)
  a.popup(x, headY(a, p.id) - 24, '+' + points + label, p.color)
  a.burst(x, headY(a, p.id), p.color, 10)
  a.rumble(p, 120)
}

// La série monte d'un cran à chaque duel gagné, et la note du son avec elle ; perdre la remet à zéro (T6, T7, H6).
function countWin(s, a, p) {
  const gun = s.gun[p.id]
  gun.wins += 1
  gun.streak += 1
  gun.best = Math.max(gun.best, gun.streak)
  if (s.mult === MULT_FINAL) gun.finalWin = true
  if (gun.streak === SLAM_STREAK) sayBig(s, a, 'GRAND CHELEM', 'white')
}

// Le plus lent est arrosé : celui qui n'a pas tiré, sinon le dernier tireur (à deux, le perdant).
function soakSlowest(s, a, list) {
  const idle = a.players.filter(function (p) {
    const gun = s.gun[p.id]
    return a.connected(p) && !gun.early && gun.shotAt < 0
  })
  let wet = idle
  if (idle.length === 0 && list.length >= 2) {
    const lastPlace = s.gun[list[list.length - 1].id].place
    wet = lastPlace > 1 ? list.filter(function (p) {
      return s.gun[p.id].place === lastPlace
    }) : []
  }
  wet.forEach(function (p) {
    soak(s, a, p)
  })
  if (wet.length > 0) playSfx(s, a, 'hit')
}

function resolveDuel(s, a) {
  const list = shootersInOrder(s, a)
  rankShooters(s, list)
  // Arrosé avant de compter : scoreShooter ne paie pas le plus lent.
  soakSlowest(s, a, list)
  let topStreak = 0
  list.forEach(function (p) {
    const gun = s.gun[p.id]
    scoreShooter(s, a, p)
    if (gun.place === 1) {
      countWin(s, a, p)
      topStreak = Math.max(topStreak, gun.streak)
    } else gun.streak = 0
  })
  if (topStreak > 0) playSfx(s, a, 'coin', topStreak - 1)
  s.phase = 'result'
  // SPLASH ! ne prend le panneau qu'une fois FEU ! lu, et y reste toute sa durée (G4).
  s.phaseT = RESULT_SECONDS + s.feuT
  giveAwards(s, a)
}

// Plus le temps de finir un duel avant la sonnerie : HOLÀ ! s'il reste au moins une seconde pour le lire (G4), sinon
// le dernier résultat reste au panneau jusqu'à la sonnerie (aucune course coupée).
function nextDuel(s, a) {
  if (a.timeLeft < READY_SECONDS + FINAL_MIN_WAIT + FIRE_WINDOW) {
    if (a.timeLeft >= TEXT_MIN_SECONDS) s.phase = 'idle'
    return
  }
  s.duel += 1
  // Jamais au duel final : son attente est déjà rognée par la sonnerie.
  s.twice = !s.final && s.duel >= TWICE_FROM && a.rand() < TWICE_CHANCE
  s.phase = 'ready'
  s.phaseT = READY_SECONDS + (s.twice ? TWICE_READ : 0)
  s.cue = null
  s.decoys = []
  // L'étoile passe au nouveau meneur dès « PRÊTS ? » : le bandeau et l'étoile disent la même chose.
  s.sheriff = leaderId(a)
  s.mult = s.final ? MULT_FINAL : s.x2 ? MULT_X2 : 1
  s.gun.forEach(function (gun) {
    gun.shotAt = -1
    gun.early = false
    gun.place = 0
    gun.wet = false
  })
}

// Note d'un joueur pour le titre k (plus haut = plus mérité) ; TITLE_NONE s'il ne l'a pas gagné pendant la manche.
function titleScore(k, gun) {
  const avg = gun.reactN > 0 ? gun.reactSum / gun.reactN : 0
  switch (k) {
    case 0: return gun.reactN > 0 ? -avg : TITLE_NONE
    case 1: return gun.wins > 0 ? gun.wins : TITLE_NONE
    case 2: return gun.best >= 2 ? gun.best : TITLE_NONE
    case 3: return gun.finalWin ? 1 : TITLE_NONE
    case 4: return gun.falseStarts === 0 && gun.reactN > 0 ? gun.reactN : TITLE_NONE
    case 5: return gun.decoyFalls > 0 ? gun.decoyFalls : TITLE_NONE
    case 6: return gun.soaked > 0 ? gun.soaked : TITLE_NONE
    case 7: return gun.reactN > 0 ? avg : TITLE_NONE
    default: return TITLE_NONE
  }
}

// Repli de qui n'a remporté aucun des titres ci-dessus : il dit encore ce que le joueur a fait, jamais un tirage (T9).
function fallbackTitle(gun) {
  if (gun.wins > 0) return TITLE_WINNER
  if (gun.reactN > 0) return TITLE_SHOOTER
  if (gun.falseStarts > 0) return TITLE_HASTY
  return TITLE_STILL
}

// Chacun des huit titres va à un seul joueur, du plus beau au plus drôle ; qui n'en a aucun reçoit un titre de repli :
// personne ne repart sans rien (E15).
function giveAwards(s, a) {
  const given = a.players.map(function () {
    return ''
  })
  TITLES.forEach(function (title, k) {
    let best = -1
    let bestScore = TITLE_NONE
    a.players.forEach(function (p) {
      const v = given[p.id] === '' ? titleScore(k, s.gun[p.id]) : TITLE_NONE
      if (v > bestScore) {
        bestScore = v
        best = p.id
      }
    })
    if (best >= 0) given[best] = title
  })
  a.players.forEach(function (p) {
    if (given[p.id] === '') given[p.id] = fallbackTitle(s.gun[p.id])
    a.award(p, given[p.id])
  })
}

function updateWait(s, a) {
  s.waitT += a.dt
  s.decoys.forEach(function (d) {
    if (!d.done && s.waitT >= d.at) showDecoy(s, a, d)
  })
  if (stillArmed(s, a) === 0) resolveDuel(s, a)
  else if (s.waitT >= s.fireAt) fire(s, a)
}

function updatePhase(s, a) {
  if (s.phase === 'ready') {
    if (s.mult === MULT_FINAL && !s.finalSaid) s.finalSaid = sayBig(s, a, 'DUEL FINAL', 'white')
    s.phaseT -= a.dt
    if (s.phaseT <= 0) startWait(s, a)
  } else if (s.phase === 'wait') updateWait(s, a)
  else if (s.phase === 'fire') {
    s.fireT += a.dt
    if (s.fireT >= FIRE_WINDOW || stillArmed(s, a) === 0) resolveDuel(s, a)
  } else if (s.phase === 'result') {
    s.phaseT -= a.dt
    if (s.phaseT <= 0) nextDuel(s, a)
  }
}

function tickEffects(s, a) {
  if (s.cue !== null) {
    s.cue.t -= a.dt
    if (s.cue.t <= 0) s.cue = null
  }
  s.flashT = Math.max(0, s.flashT - a.dt)
  s.feuT = Math.max(0, s.feuT - a.dt)
  s.splashes.forEach(function (d) {
    d.t -= a.dt
  })
  s.splashes = s.splashes.filter(function (d) {
    return d.t > 0
  })
}

// Un joueur parti garde sa place mais ne tire plus et ne retient pas le duel (B7).
function stepGun(s, a, p) {
  const gun = s.gun[p.id]
  gun.hopT = Math.max(0, gun.hopT - a.dt)
  gun.denyT = Math.max(0, gun.denyT - a.dt)
  gun.jetT = Math.max(0, gun.jetT - a.dt)
  if (a.connected(p) && a.pressed(p, 'a')) onTap(s, a, p)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateMoments(s, a)
  tickEffects(s, a)
  a.players.forEach(function (p) {
    stepGun(s, a, p)
  })
  updatePhase(s, a)
  // La sonnerie peut tomber en plein tir : le duel se classe au dernier pas, et les titres sont donnés (D3, E15).
  if (a.timeLeft > a.dt * LAST_STEP_FACTOR) return
  if (s.phase === 'fire') resolveDuel(s, a)
  else giveAwards(s, a)
}

function lastSecondsBlink(a) {
  return a.timeLeft <= LAST_SECONDS && Math.floor(a.t * BLINK_HZ * 2) % 2 === 1
}

// Ciel, soleil (ou lune et étoiles la nuit) et sable : décor en gris, blanc et bleu, jamais une couleur de joueur (B5).
function drawSky(s, g, a) {
  const night = DAYS[s.day].night
  g.clear(night ? 'black' : 'bg')
  if (night) {
    g.alpha(0.6)
    SKY_STARS.forEach(function (st) {
      g.circle(st[0], st[1], STAR_R, 'white')
    })
    g.alpha(1)
    g.ring(SUN_X, SUN_Y, SUN_R, 'white')
  } else {
    g.alpha(0.3)
    g.circle(SUN_X, SUN_Y, SUN_R, 'white')
    g.alpha(1)
  }
  g.rect(0, GROUND_Y, a.W, a.H - GROUND_Y, 'panel')
  g.line(0, GROUND_Y, a.W, GROUND_Y, 'gray')
}

function drawSaloon(g, a) {
  g.rect(SALOON_X, SALOON_Y, SALOON_W, SALOON_H, 'panel')
  g.frame(SALOON_X, SALOON_Y, SALOON_W, SALOON_H, 'gray')
  g.line(SALOON_X + 4, SALOON_Y + 16, SALOON_X + SALOON_W - 4, SALOON_Y + 16, 'gray')
  g.frame(SALOON_X + SALOON_W / 2 - 8, SALOON_Y + 28, 16, SALOON_H - 28, 'gray')
  g.text(String(a.opt.venue).slice(0, VENUE_MAX), SALOON_X + SALOON_W / 2, SALOON_Y + 5, 'white', { align: 'center' })
}

// Le clocher se balance quand il sonne : un leurre qu'on voit autant qu'on l'entend.
function drawTower(s, g) {
  const ringing = s.cue !== null && s.cue.kind === 'bell'
  const swing = ringing ? (Math.floor(s.cue.t * 8) % 2 === 0 ? -2 : 2) : 0
  g.rect(TOWER_X, TOWER_Y, TOWER_W, GROUND_Y - TOWER_Y, 'panel')
  g.frame(TOWER_X, TOWER_Y, TOWER_W, GROUND_Y - TOWER_Y, 'gray')
  g.poly([[TOWER_X - 2, TOWER_Y], [TOWER_X + TOWER_W / 2, TOWER_Y - 12], [TOWER_X + TOWER_W + 2, TOWER_Y]], 'gray')
  g.circle(TOWER_X + TOWER_W / 2 + swing, TOWER_Y + 12, 6, ringing ? 'white' : 'gray')
}

function boardText(s) {
  if (s.phase === 'ready') return s.twice ? TWICE_TEXT : 'PRÊTS ?'
  if (s.phase === 'result') return 'SPLASH !'
  if (s.phase === 'idle') return 'HOLÀ !'
  if (s.cue !== null && s.cue.text !== '') return s.cue.text
  return '. . .'
}

// Le panneau dit tout : FEU ! en très grand, les leurres en plus petit ; le multiplicateur en coin (T2, Q2).
function drawBoard(s, g, a) {
  const left = BOARD_X - BOARD_W / 2
  g.line(left + 12, BOARD_Y + BOARD_H, left + 12, GROUND_Y, 'gray')
  g.line(left + BOARD_W - 12, BOARD_Y + BOARD_H, left + BOARD_W - 12, GROUND_Y, 'gray')
  g.rect(left, BOARD_Y, BOARD_W, BOARD_H, 'panel')
  g.frame(left, BOARD_Y, BOARD_W, BOARD_H, lastSecondsBlink(a) ? 'gray' : 'white')
  const mid = BOARD_Y + BOARD_H / 2
  // Le faux FEU ! d'un duel à deux signaux s'écrit comme le vrai : seule la consigne dit lequel compte.
  const fake = s.phase === 'wait' && s.cue !== null && s.cue.kind === 'fake'
  if (s.phase === 'fire' || s.feuT > 0 || fake) {
    g.glow(true)
    g.text(FIRE_TEXT, BOARD_X, mid - 10, 'white', { size: 3, align: 'center' })
    g.glow(false)
  } else {
    const quiet = s.phase === 'wait' && s.cue === null
    g.text(boardText(s), BOARD_X, mid - 7, quiet ? 'gray' : 'white', { size: 2, align: 'center' })
  }
  if (s.mult > 1) g.text('X' + s.mult, left + BOARD_W - 4, BOARD_Y + BOARD_H + 3, 'white', { align: 'right' })
  // La consigne du duel à deux signaux reste sous le panneau jusqu'au résultat (E11).
  if (s.twice) g.text(TWICE_TEXT, BOARD_X, BOARD_Y + BOARD_H + 3, 'white', { align: 'center' })
}

// Busard qui traverse le ciel, virevoltant qui roule : des leurres qui font sursauter sans rien toucher (E11).
function drawCritter(s, g, a) {
  if (s.cue === null) return
  const k = 1 - s.cue.t / DECOY_SHOW
  const from = s.cue.dir > 0 ? -20 : a.W + 20
  const x = Math.round(a.lerp(from, a.W - from, k))
  if (s.cue.kind === 'bird') g.sprite(BIRD, x - 10, BIRD_Y, { scale: 2, flipX: s.cue.dir < 0 })
  if (s.cue.kind === 'weed') {
    g.ring(x, WEED_Y, WEED_R, 'gray')
    g.line(x - WEED_R, WEED_Y, x + WEED_R, WEED_Y, 'gray')
    g.line(x, WEED_Y - WEED_R, x, WEED_Y + WEED_R, 'gray')
  }
}

function facesLeft(a, id) {
  return cactusX(a, id) > BOARD_X
}

function cactusTop(s, a, id) {
  return headY(a, id) - (s.gun[id].hopT > 0 ? 2 : 0)
}

// Le jet part du pistolet vers le panneau ; la série se lit en crans blancs sur le chapeau (T6).
function drawCactus(s, g, a, p) {
  const gun = s.gun[p.id]
  const cx = cactusX(a, p.id)
  const y = cactusTop(s, a, p.id)
  const w = CACTUS[0].length * CACTUS_SCALE
  const flip = facesLeft(a, p.id)
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.sprite(gun.wet ? CACTUS_WET : CACTUS, cx - w / 2, y, { scale: CACTUS_SCALE, color: p.color, flipX: flip })
  g.alpha(1)
  for (let k = 0; k < Math.min(gun.streak, NOTCH_MAX); k++) g.rect(cx - 5 + k * 2, y + 2, 1, 2, 'white')
  if (s.sheriff === p.id) g.sprite(BADGE, cx - 3, y + 22, { scale: 1 })
  if (gun.jetT > 0) {
    const px = flip ? cx - w / 2 : cx + w / 2
    const dir = flip ? -1 : 1
    const py = y + 17
    g.line(px, py, px + dir * JET_LEN * 0.5, py - JET_LEN, 'blue')
    g.circle(px + dir * JET_LEN * 0.5, py - JET_LEN, 2, 'blue')
  }
  if (gun.denyT > 0) g.frame(cx - w / 2 - 2, y - 1, w + 4, CACTUS.length * CACTUS_SCALE + 2, 'white')
}

function drawSplashes(s, g) {
  s.splashes.forEach(function (d) {
    const rise = Math.round((1 - d.t / SPLASH_SECONDS) * 10)
    g.circle(d.x - 5, d.y - rise, 2, 'blue')
    g.circle(d.x + 5, d.y - rise - 3, 2, 'blue')
    g.circle(d.x, d.y - rise - 6, 1, 'blue')
  })
}

// NOTE 2026-11 : le pseudo suit son cactus toute la manche (B6), juste au-dessus du chapeau, et se dessine après
// tous les cactus : au rang du fond, il passe devant le chapeau du voisin au lieu de disparaître derrière.
function drawTag(s, g, a, p) {
  const x = a.clamp(cactusX(a, p.id), 24, a.W - 24)
  g.tag(p, x, Math.round(cactusTop(s, a, p.id) - TAG_LIFT))
}

// Rang du fond d'abord, rang de devant ensuite : les cactus de devant passent devant (F10).
function drawRound(s, g, a) {
  drawSky(s, g, a)
  drawSaloon(g, a)
  drawTower(s, g)
  drawBoard(s, g, a)
  drawCritter(s, g, a)
  const order = a.players.slice().sort(function (p, q) {
    return feetY(a, p.id) - feetY(a, q.id)
  })
  order.forEach(function (p) {
    drawCactus(s, g, a, p)
  })
  drawSplashes(s, g)
  order.forEach(function (p) {
    drawTag(s, g, a, p)
  })
  if (s.flashT > 0) {
    g.alpha((FLASH_ALPHA * s.flashT) / FLASH_SECONDS)
    g.rect(0, a.top, a.W, a.H - a.top, 'white')
    g.alpha(1)
  }
}

// Pseudo-hasard pur (duel, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(seed) {
  const n = Math.sin(seed) * HASH_SCALE
  return n - Math.floor(n)
}

// Le robot ne lit que l'écran commun : il tire après un temps de réaction humain et craque parfois sur un leurre.
function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const gun = s.gun[id]
  if (gun === undefined || gun.early || gun.shotAt >= 0) return { a: false }
  if (s.phase === 'fire') {
    const react = a.lerp(BOT_REACT_MIN, BOT_REACT_MAX, botNoise(s.duel * HASH_MUL_DUEL + id * HASH_MUL_ID))
    return { a: s.fireT >= react }
  }
  const fooled = botNoise(s.duel * HASH_MUL_ID + id * HASH_MUL_DUEL) < BOT_FOOLED_CHANCE
  if (s.phase === 'wait' && s.cue !== null && fooled) return { a: DECOY_SHOW - s.cue.t >= BOT_FOOL_DELAY }
  return { a: false }
}

Arcadian.game({
  title: 'Dégaine !',
  tagline: 'Attends le signal et tire le premier, sans te faire avoir par les leurres',
  players: { min: 2, max: 8 },
  controls: 'tap',
  duration: 90,
  genre: ['reflexe', 'arene'],
  tags: ['western', 'duel', 'cactus', 'pistolet-a-eau', 'leurres'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'desert',
  music: 'tension',
  // NOTE 2026-11 : la légende de A redit le a.tell de début de manche (A = TIRER AU SIGNAL), SPEC C5 et S6 ; les astuces
  // décrivent ce que tient update (un tir avant FEU !, leurre compris, trempe son tireur ; au duel à deux signaux,
  // le premier FEU ! est un leurre).
  howto: {
    aim: 'Tire le premier après le signal FEU, jamais avant',
    pad: { a: 'Tirer au signal' },
    tips: [
      'Un tir avant le signal, même sur un leurre, te trempe',
      'AU 2E FEU : attends le second FEU, le premier est un piège',
    ],
  },
  options: {
    venue: { label: 'Nom du saloon', type: 'text', max: 12, default: 'LE LASSO' },
    decoys: { label: 'Leurres', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très rares', 2: 'Rares', 3: 'Normaux', 4: 'Fréquents', 5: 'Très fréquents' } },
    pace: { label: 'Rythme', type: 'choice', choices: ['calme', 'normal', 'nerveux'], default: 'normal' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
