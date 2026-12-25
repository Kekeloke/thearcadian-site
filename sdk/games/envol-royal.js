// Rôle : jeu officiel « Envol Royal », survie chacun pour soi au bouton : tous les piafs volent sur la même piste,
// on tape pour battre des ailes et passer les portes des pylônes ; éliminé, on devient fantôme et on souffle des rafales.
// Contrat : sdk/SPEC.md, règles A à T, §14 (format 'survival', a.ramp, a.best), §16 (style, music), v1.6 (a.sfx avec
// step, a.announce et sa file espacée de G8, a.award pour chacun, E15) ; le pseudo suit son piaf puis son fantôme (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; hasard par a.rand() seulement ;
// draw et bot ne font que lire ; une porte se voit plus de 2,2 s avant d'arriver, une rafale met plus de 1,2 s (C11, E11).
// Testé par : npm run validate -- sdk/games/envol-royal.js ; npm run shots -- envol-royal ; scripts/test-sdk.js.

// Piste : plafond qui renvoie, sol mortel une fois le filet du départ retiré (E12, P2).
const CEIL_Y = 17
const GROUND_Y = 168
const NET_Y = 158
const NET_END = 6
const NET_BLINK_FROM = 5
const NET_BOUNCE_V = 175
const CEIL_BOUNCE_V = 40

// Piafs : couloirs serrés de 8 px, assez près pour que deux voisins se cognent (T12), tirés au sort (B3).
const BIRD_R = 4
const LANE_GAP = 8
const BIRD_BASE_X = 104
const START_Y = 92
const START_SPREAD = 10
const GRAVITY = 400
const FLAP_V = -125
const MAX_FALL_V = 230
const MOON_GRAVITY = 0.65
const MOON_FLAP = 0.8
const BUMP_DIST = 9
const BUMP_V = 70
const FLAP_ANIM = 0.15

// Portes : un pylône de 14 px avec une ouverture ; largeur de base selon l'option, plus étroite en MORT SUBITE.
const GATE_W = 14
const GATE_SPAWN_X = 334
const GATE_SPACING = 122
const FIRST_GATE_T = 1.8
const GAP_BASE = 58
const GAP_OPT_STEP = 6
const GAP_OPT_MID = 3
const GAP_MIN = 40
const GAP_SHRINK = 2
const GAP_MARGIN = 12
const ZIGZAG_SHIFT = 34
const SPEED_START = 62
const SPEED_END = 95
const MAX_GATES = 8
const PILE_TOL = 4
const SHAVE_TOL = 1.5

// Variantes de porte, une par palier : ventilateur, porte qui glisse, écluse qui se resserre.
const FAN_FORCE = 230
const FAN_REACH = 22
const MOVE_AMP = 18
const MOVE_W = 1.9
const LOCK_GAP = 28
const LOCK_W = 2.4

// Paliers annoncés (P7, D6, T8) : début, nom et couleur ; le dernier tiers a son événement.
const TIERS = [
  { at: 0, name: 'ENVOL', color: 'white' },
  { at: 15, name: 'VENTILOS', color: 'cyan' },
  { at: 30, name: 'PYLONES FOUS', color: 'orange' },
  { at: 45, name: 'ECLUSES', color: 'purple' },
  { at: 60, name: 'MORT SUBITE', color: 'red' },
  { at: 80, name: 'SPRINT FINAL', color: 'yellow' },
]

// Météo du jour (T10), tirée dans init ou fixée par l'option.
const WEATHERS = {
  calme: { name: 'CIEL CALME', color: 'white' },
  lune: { name: 'GRAVITE LUNE', color: 'cyan' },
  or: { name: "PLUIE D'OR", color: 'yellow' },
  vent: { name: 'VENT FOU', color: 'orange' },
  zigzag: { name: 'ZIGZAG', color: 'purple' },
}
const WEATHER_KEYS = ['calme', 'lune', 'or', 'vent', 'zigzag']
const WIND_EVERY = 9
const WIND_FIRST = 10
const WIND_WARN = 1.2
const WIND_LEN = 1
const WIND_FORCE = 170

// Pièces dorées : rares, entre deux portes, placées loin du milieu pour départager les survivants.
const COIN_CHANCE = 0.25
const COIN_GOLD_MUL = 3
const COIN_POINTS = 3
const COIN_R = 3
const COIN_PICK = 7
const COIN_EDGE = 18
const COIN_AVOID_MID = 16
const MAX_COINS = 6
const PLACE_TRIES = 50

// Fantômes : ils flottent à droite et soufflent des rafales qui poussent sans tuer (E7, T11).
const GHOST_DELAY = 1.2
const GHOST_X = 300
const GHOST_STAGGER = 7
const GHOST_MID = 92
const GHOST_AMP = 58
const GHOST_W = 0.9
const GUST_SPEED = 120
const GUST_R = 7
const GUST_PUSH_V = 120
const GUST_IMMUNE = 0.6
const GUST_CD_BASE = 1.6
// Plus il y a de fantômes, plus chacun recharge lentement : le dernier vivant n'est pas noyé sous les rafales.
const GUST_CD_PER = 0.4
const GUST_CD_MIN = 2
const GUST_CD_MAX = 4.5
const MAX_GUSTS = 24
const KILL_WINDOW = 1.5
const KILL_POINTS = 2
const FALL_SECONDS = 1
const FALL_SPIN = 14

// Annonces (G8) : une file, 3,1 s d'écart au moins ; sons : 7 par seconde au plus (H2), step de 0 à 12 (H6).
const ANN_GAP = 3.1
const ANN_FIRST = 0.5
const MAX_ANN = 6
const SFX_WINDOW_FRAMES = 60
const SFX_MAX = 7
const STEP_MAX = 12
const LAST_SECONDS = 10

// Retours (F12, F13 : 7 pour la chute du dernier seulement), vibrations en ms.
const SHAKE_FALL = 3
const SHAKE_FALL_S = 0.25
const SHAKE_LAST = 7
const SHAKE_LAST_S = 0.5
const SHAKE_TIER = 2
const SHAKE_TIER_S = 0.2
const BURST_FEATHERS = 14
const BURST_COIN = 10
const BURST_GUST = 6
const BURST_BUMP = 4
const RUMBLE_FALL = 300
const RUMBLE_GUST = 120
const RUMBLE_BUMP = 60
const POPUP_RISE = 9

// Titres de fin (E15, T9) : un seuil de jeu réel, sinon le titre de repli.
const FIRST_FALL_BEFORE = 15
const PLANE_MIN_T = 5
const PILE_TITLE_MIN = 3

// Dessin : ville en fond (gris et bleu, aucune couleur de joueur, B5), dirigeable qui porte le nom du lieu.
const CITY_H = [38, 62, 46, 80, 54, 30, 70, 44, 58, 90, 36, 66, 50, 74, 40, 84, 48, 60, 34, 72]
const CITY_W = 16
const CITY_PARALLAX = 0.25
const STAR_COUNT = 24
const STAR_MUL_X = 73.13
const STAR_MUL_Y = 23.91
const SHIP_X = 52
const SHIP_Y = 34
const SHIP_BOB_FRAMES = 120
const PULSE_HZ = 1.5
const GHOST_ALPHA = 0.5
const GLYPH_W = 6
const TAG_RISE = 10
const TAG_LINE = 8
const TAG_TRIES = 4
const DISCONNECTED_ALPHA = 0.4

// Robot : vise le centre prévu de la porte, avec une erreur qui grandit à chaque palier : il finit par tomber.
const BOT_AIM = 8
const BOT_VY_MIN = -40
const BOT_GROUND_GUARD = 16
const BOT_BIAS = 3
const BOT_ERR_BASE = 2
const BOT_ERR_PER_TIER = 2.6
const BOT_GHOST_REACH = 6
const BOT_COIN_REACH = 25
const HASH_A = 12.9898
const HASH_B = 78.233
const HASH_SCALE = 43758.5453

const BIRD_UP = [
  '....#....',
  '...##....',
  '.######..',
  '#..####w.',
  '##.###wkw',
  '.#######.',
  '..#####..',
  '...#.#...',
]
const BIRD_DOWN = [
  '....#....',
  '...##....',
  '.######..',
  '..#####w.',
  '..####wkw',
  '#######..',
  '##.####..',
  '...#.#...',
]
const COIN = ['.yyyy.', 'yywwyy', 'yywyyy', 'yyywyy', 'yywwyy', '.yyyy.']

function tierAt(a) {
  let k = 0
  for (let i = 0; i < TIERS.length; i++) if (a.t >= TIERS[i].at) k = i
  return k
}

function laneX(a, lane) {
  return BIRD_BASE_X + (lane - (a.players.length - 1) / 2) * LANE_GAP
}

// Option « Largeur portes » : 1 resserre de 12 px, 5 élargit d'autant ; jamais sous GAP_MIN.
function baseGap(a) {
  return Math.max(GAP_MIN, GAP_BASE + (a.opt.gap - GAP_OPT_MID) * GAP_OPT_STEP)
}

function makeBird(a, p, lane) {
  return {
    x: laneX(a, lane), y: START_Y + (a.rand() * 2 - 1) * START_SPREAD, vy: 0, lane: lane,
    alive: true, ghost: false, deadT: -1, fallX: 0, fallY: 0, gPhase: a.rand() * Math.PI * 2, gCd: 0,
    doors: 0, coins: 0, combo: 0, bestCombo: 0, flaps: 0, bumps: 0, bonks: 0, shaves: 0, gusts: 0, kills: 0,
    gustBy: -1, gustT: -10, immuneT: 0, flapT: 0, windVictim: false, flyT: 0, fallOrder: 0, gy: GHOST_MID,
  }
}

function initState(a) {
  const key = a.opt.weather === 'hasard' ? a.pick(WEATHER_KEYS) : a.opt.weather
  const weather = WEATHERS[key] ? key : 'calme'
  const moon = weather === 'lune'
  const lanes = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  return {
    weather: weather,
    grav: GRAVITY * (moon ? MOON_GRAVITY : 1),
    flapV: FLAP_V * (moon ? MOON_FLAP : 1),
    tier: 0, dist: 0, sinceGate: 0, gateSeq: 0, zig: 1, suddenFrom: 0, weatherSaid: false,
    birds: a.players.map(function (p) {
      return makeBird(a, p, lanes.indexOf(p.id))
    }),
    gates: [], coins: [], gusts: [],
    wind: { next: WIND_FIRST, dir: 1, cur: 1, active: 0 },
    annQ: [], lastAnnT: -ANN_GAP, recordDone: false, lastSaid: false, lastTick: -1,
    falls: 0, told: false, sfxFrames: [],
  }
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.floor(step), 0, STEP_MAX))
}

// Les grands moments attendent leur tour : 3,1 s entre deux annonces (G8), la file reste courte (I3).
function queueAnnounce(s, text, color) {
  if (s.annQ.length < MAX_ANN) s.annQ.push({ text: text, color: color })
}

function flushAnnounce(s, a) {
  if (s.annQ.length === 0 || a.t - s.lastAnnT < ANN_GAP) return
  const next = s.annQ.shift()
  s.lastAnnT = a.t
  a.announce(next.text, next.color)
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A = BATTRE DES AILES')
  })
}

function livingIds(s, a) {
  return a.players.filter(function (p) {
    return s.birds[p.id].alive
  }).map(function (p) {
    return p.id
  })
}

function ghostCount(s) {
  return s.birds.filter(function (b) {
    return b.ghost
  }).length
}

function topScore(a) {
  return a.players.reduce(function (m, p) {
    return Math.max(m, a.score(p))
  }, 0)
}

// Ouverture d'une porte à l'instant t : la porte qui glisse monte et descend, l'écluse se resserre la moitié du temps
// (ouverte 1,3 s au moins par cycle, C11) ; le robot s'en sert pour prévoir.
function gapAt(gate, t) {
  if (gate.kind === 'move') return { y: gate.gy + Math.sin(gate.phase + t * MOVE_W) * MOVE_AMP, h: gate.gh }
  if (gate.kind === 'lock') {
    const close = Math.max(0, Math.sin(gate.phase + t * LOCK_W))
    return { y: gate.gy, h: gate.gh - (gate.gh - LOCK_GAP) * close }
  }
  return { y: gate.gy, h: gate.gh }
}

function kindFor(s, a) {
  const kinds = ['fix', 'fan', 'move', 'lock'].slice(0, Math.min(4, s.tier + 1))
  // Au palier qui l'apporte, la nouveauté domine ; à partir de MORT SUBITE, tout se mélange.
  if (s.tier >= 1 && s.tier <= 3 && a.rand() < 0.6) return kinds[kinds.length - 1]
  return a.pick(kinds)
}

function placeCoin(s, a, gy) {
  const chance = COIN_CHANCE * (s.weather === 'or' ? COIN_GOLD_MUL : 1)
  if (!a.opt.coins || s.coins.length >= MAX_COINS || a.rand() >= chance) return
  let y = CEIL_Y + COIN_EDGE
  for (let k = 0; k < PLACE_TRIES; k++) {
    const c = a.lerp(CEIL_Y + COIN_EDGE, GROUND_Y - COIN_EDGE, a.rand())
    if (Math.abs(c - gy) >= COIN_AVOID_MID) {
      y = c
      break
    }
  }
  s.coins.push({ x: GATE_SPAWN_X + GATE_SPACING / 2, y: y })
}

function spawnGate(s, a) {
  if (s.gates.length >= MAX_GATES) return
  const first = s.gateSeq === 0
  const kind = first ? 'fix' : kindFor(s, a)
  const narrow = s.tier >= 4 ? GAP_SHRINK * (s.gateSeq - s.suddenFrom) : 0
  // Porte d'envol : une arche haute comme le ciel au-dessus du filet, franchie par tous vers 5,5 s (E4, D3).
  const gh = first ? NET_Y - CEIL_Y + 2 : Math.max(GAP_MIN, baseGap(a) - narrow)
  const pad = gh / 2 + GAP_MARGIN + (kind === 'move' ? MOVE_AMP : 0)
  const lo = CEIL_Y + pad
  const hi = GROUND_Y - pad
  let gy = a.lerp(lo, hi, a.rand())
  if (first) gy = (CEIL_Y + NET_Y) / 2
  else if (s.weather === 'zigzag') {
    gy = s.zig > 0 ? lo + (hi - lo) * 0.15 : lo + (hi - lo) * 0.85
    s.zig = -s.zig
  }
  s.gates.push({
    id: s.gateSeq, x: GATE_SPAWN_X, gy: gy, gh: gh, kind: kind, phase: a.rand() * Math.PI * 2,
    fan: a.rand() < 0.5 ? -1 : 1, done: a.players.map(function () {
      return false
    }),
  })
  s.gateSeq += 1
  if (!first) placeCoin(s, a, gy)
}

// La piste défile de plus en plus vite (a.ramp) ; une porte tous les GATE_SPACING pixels.
function updateTrack(s, a) {
  const dx = a.ramp(SPEED_START, SPEED_END) * a.dt
  s.dist += dx
  s.gates.forEach(function (g) {
    g.x -= dx
  })
  s.coins.forEach(function (c) {
    c.x -= dx
  })
  s.gates = s.gates.filter(function (g) {
    return g.x > -GATE_W
  })
  s.coins = s.coins.filter(function (c) {
    return c.x > -COIN_R * 2
  })
  if (s.gateSeq === 0) {
    if (a.t >= FIRST_GATE_T) spawnGate(s, a)
    return
  }
  s.sinceGate += dx
  if (s.sinceGate >= GATE_SPACING) {
    s.sinceGate -= GATE_SPACING
    spawnGate(s, a)
  }
}

// Vent fou : une bourrasque générale toutes les 9 s, dont le sens s'affiche 1,2 s avant (E11).
function updateWind(s, a) {
  if (s.weather !== 'vent') return
  s.wind.active = Math.max(0, s.wind.active - a.dt)
  if (a.t < s.wind.next) return
  s.wind.active = WIND_LEN
  s.wind.cur = s.wind.dir
  s.wind.next += WIND_EVERY
  s.wind.dir = a.rand() < 0.5 ? -1 : 1
  // Même son que la rafale d'un fantôme : power veut dire bonus (H3), une bourrasque n'en est pas un.
  playSfx(s, a, 'shoot')
}

function pushFrom(s, b) {
  let f = s.wind.active > 0 ? s.wind.cur * WIND_FORCE : 0
  s.gates.forEach(function (g) {
    if (g.kind === 'fan' && Math.abs(g.x - b.x) < FAN_REACH) f += g.fan * FAN_FORCE
  })
  return f
}

// Tomber : le piaf part en spirale, son joueur sort de la manche (classement) et revient en fantôme (T11).
function killBird(s, a, p) {
  const b = s.birds[p.id]
  b.alive = false
  b.deadT = a.t
  b.fallX = b.x
  b.fallY = b.y
  s.falls += 1
  b.fallOrder = s.falls
  const pushed = a.t - b.gustT < KILL_WINDOW && b.gustBy >= 0 && b.gustBy !== p.id
  b.windVictim = pushed
  if (pushed) {
    const owner = s.birds[b.gustBy]
    owner.kills += 1
    a.addScore(b.gustBy, KILL_POINTS)
    a.popup(ghostX(owner), Math.round(owner.gy) - POPUP_RISE, '+' + KILL_POINTS, a.players[b.gustBy].color)
  }
  a.eliminate(p)
  const left = livingIds(s, a).length
  a.burst(b.x, b.y, p.color, BURST_FEATHERS)
  playSfx(s, a, 'lose')
  a.rumble(p, RUMBLE_FALL)
  // Le téléphone dit la chute et le nouveau rôle de A, au format du message de départ (B8, C5) : 20 caractères.
  a.tell(p, a.opt.ghosts ? 'TOMBÉ ! A = SOUFFLER' : 'TOMBÉ ! REGARDE')
  a.shake(left === 0 ? SHAKE_LAST : SHAKE_FALL, left === 0 ? SHAKE_LAST_S : SHAKE_FALL_S)
  if (left === 1 && a.players.length >= 2 && !s.lastSaid) {
    s.lastSaid = true
    queueAnnounce(s, 'DERNIER EN VOL', 'yellow')
  }
  giveAwards(s, a)
}

function moveBird(s, a, b, p) {
  b.flyT += a.dt
  b.immuneT = Math.max(0, b.immuneT - a.dt)
  b.flapT = Math.max(0, b.flapT - a.dt)
  // Un joueur parti ne bat plus des ailes (B7) : son piaf tombe, rien ne bloque.
  if (a.connected(p) && a.pressed(p, 'a')) {
    b.vy = s.flapV
    b.flaps += 1
    b.flapT = FLAP_ANIM
  }
  b.vy = Math.min(MAX_FALL_V, b.vy + (s.grav + pushFrom(s, b)) * a.dt)
  b.y += b.vy * a.dt
  if (b.y - BIRD_R < CEIL_Y) {
    b.y = CEIL_Y + BIRD_R
    b.vy = CEIL_BOUNCE_V
    b.bonks += 1
  }
  // Filet du départ : les premières secondes, le sol renvoie ; ensuite, qui ne bat pas des ailes tombe (D3, P2).
  if (a.t < NET_END && b.y + BIRD_R > NET_Y) {
    b.y = NET_Y - BIRD_R
    b.vy = -NET_BOUNCE_V
    playSfx(s, a, 'bounce')
  }
  if (b.y + BIRD_R >= GROUND_Y) killBird(s, a, p)
}

// Deux voisins qui se touchent rebondissent l'un vers le haut, l'autre vers le bas, et se séparent (E13, T4).
function bumpBirds(s, a) {
  const ids = livingIds(s, a)
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const b1 = s.birds[ids[i]]
      const b2 = s.birds[ids[j]]
      if (a.dist(b1.x, b1.y, b2.x, b2.y) >= BUMP_DIST) continue
      const up = b1.y <= b2.y ? b1 : b2
      const down = up === b1 ? b2 : b1
      up.vy = -BUMP_V
      down.vy = BUMP_V
      up.y -= 1
      down.y += 1
      b1.bumps += 1
      b2.bumps += 1
      a.burst((b1.x + b2.x) / 2, (b1.y + b2.y) / 2, 'white', BURST_BUMP)
      a.rumble(ids[i], RUMBLE_BUMP)
      a.rumble(ids[j], RUMBLE_BUMP)
      playSfx(s, a, 'bounce')
    }
  }
}

// Une porte franchie vaut 1 point ; PILE au centre fait monter la note d'un demi-ton par passage (H6, T7).
function passGate(s, a, p, b, gap) {
  const upper = gap.y - gap.h / 2
  const bottom = gap.y + gap.h / 2
  b.doors += 1
  a.addScore(p, 1)
  if (Math.abs(b.y - gap.y) <= PILE_TOL) {
    b.combo += 1
    b.bestCombo = Math.max(b.bestCombo, b.combo)
    playSfx(s, a, 'blip', Math.min(b.combo - 1, STEP_MAX))
    a.popup(b.x, b.y - POPUP_RISE, 'PILE', p.color)
  } else {
    b.combo = 0
    a.popup(b.x, b.y - POPUP_RISE, '+1', p.color)
  }
  if (Math.min(b.y - BIRD_R - upper, bottom - b.y - BIRD_R) <= SHAVE_TOL) b.shaves += 1
}

function checkGates(s, a, p) {
  const b = s.birds[p.id]
  for (let i = 0; i < s.gates.length && b.alive; i++) {
    const g = s.gates[i]
    const gap = gapAt(g, a.t)
    const inside = Math.abs(g.x - b.x) < GATE_W / 2 + BIRD_R - 1
    if (inside && (b.y - BIRD_R < gap.y - gap.h / 2 || b.y + BIRD_R > gap.y + gap.h / 2)) {
      killBird(s, a, p)
      return
    }
    if (!g.done[p.id] && g.x <= b.x) {
      g.done[p.id] = true
      passGate(s, a, p, b, gap)
    }
  }
}

function pickCoins(s, a) {
  s.coins = s.coins.filter(function (c) {
    const taker = a.players.filter(function (p) {
      const b = s.birds[p.id]
      return b.alive && a.dist(b.x, b.y, c.x, c.y) < COIN_PICK
    })[0]
    if (taker === undefined) return true
    s.birds[taker.id].coins += 1
    a.addScore(taker, COIN_POINTS)
    a.popup(c.x, c.y - POPUP_RISE, '+' + COIN_POINTS, 'yellow')
    a.burst(c.x, c.y, 'yellow', BURST_COIN)
    playSfx(s, a, 'coin')
    return false
  })
}

function ghostX(b) {
  return GHOST_X - (b.lane % 2) * GHOST_STAGGER
}

function gustCooldown(s) {
  return Math.min(GUST_CD_MAX, Math.max(GUST_CD_MIN, GUST_CD_BASE + GUST_CD_PER * ghostCount(s)))
}

// Le fantôme monte et descend seul ; un appui souffle une rafale à sa hauteur, refusée pendant la recharge (C8).
function updateGhost(s, a, p) {
  const b = s.birds[p.id]
  if (b.alive) return
  if (!b.ghost) {
    if (a.opt.ghosts && a.t - b.deadT >= GHOST_DELAY) b.ghost = true
    // Même tombé et sans fantôme, un appui se voit (C8).
    else if (a.connected(p) && a.pressed(p, 'a')) a.burst(laneX(a, b.lane), GROUND_Y - 2, 'gray', BURST_BUMP)
    return
  }
  b.gy = GHOST_MID + Math.sin(b.gPhase + a.t * GHOST_W) * GHOST_AMP
  b.gCd = Math.max(0, b.gCd - a.dt)
  if (!a.connected(p) || !a.pressed(p, 'a')) return
  if (b.gCd > 0 || s.gusts.length >= MAX_GUSTS) {
    a.burst(ghostX(b), b.gy, 'gray', BURST_BUMP)
    return
  }
  s.gusts.push({ x: ghostX(b) - BIRD_R * 2, y: b.gy, owner: p.id })
  b.gusts += 1
  b.gCd = gustCooldown(s)
  a.burst(ghostX(b), b.gy, p.color, BURST_GUST)
  playSfx(s, a, 'shoot')
}

// Une rafale traverse l'écran en plus de 1,2 s et pousse le premier piaf qu'elle touche, sans le tuer (E7, C11).
function updateGusts(s, a) {
  s.gusts = s.gusts.filter(function (g) {
    g.x -= GUST_SPEED * a.dt
    if (g.x < -GUST_R) return false
    const hit = a.players.filter(function (p) {
      const b = s.birds[p.id]
      return b.alive && b.immuneT <= 0 && Math.abs(g.x - b.x) < GUST_R && Math.abs(g.y - b.y) < GUST_R + BIRD_R
    })[0]
    if (hit === undefined) return true
    const b = s.birds[hit.id]
    b.vy = (b.y < g.y ? -1 : 1) * GUST_PUSH_V
    b.immuneT = GUST_IMMUNE
    b.gustBy = g.owner
    b.gustT = a.t
    a.burst(b.x, b.y, a.players[g.owner].color, BURST_GUST)
    a.rumble(hit, RUMBLE_GUST)
    playSfx(s, a, 'hit')
    return false
  })
}

// Titres par ordre de priorité ; chacun va au meilleur joueur qui n'en a pas encore (E15, T9).
const TITLES = ['ROI DU CIEL', 'FANTOME VENGEUR', 'PIE VOLEUSE', 'PILE AU MILIEU', 'SOUFFLEUR FOU', 'TAMPONNEUR',
  'VICTIME DU VENT', "TETE EN L'AIR", 'RASE-PYLONE', 'DECOLLAGE RATE', 'BATTEUR FOU', 'PLANEUR']
const TITLE_NONE = -1
const AWARD_EVERY = 30
// Une fin demandée plus tôt serait retenue par le SDK (D3).
const MIN_ROUND_SECONDS = 5

function titleValue(k, b, p, a) {
  switch (k) {
    // ROI DU CIEL : le premier, seul en tête ; à égalité, personne (§65.1), chacun a un autre titre.
    case 0: return a.score(p) > 0 && a.players.every((o) => o.id === p.id || a.score(o) < a.score(p)) ? a.score(p) : TITLE_NONE
    case 1: return b.kills > 0 ? b.kills : TITLE_NONE
    case 2: return b.coins > 0 ? b.coins : TITLE_NONE
    case 3: return b.bestCombo >= PILE_TITLE_MIN ? b.bestCombo : TITLE_NONE
    case 4: return b.gusts > 0 ? b.gusts : TITLE_NONE
    case 5: return b.bumps > 0 ? b.bumps : TITLE_NONE
    case 6: return b.windVictim ? 1 : TITLE_NONE
    case 7: return b.bonks > 0 ? b.bonks : TITLE_NONE
    case 8: return b.shaves > 0 ? b.shaves : TITLE_NONE
    case 9: return b.fallOrder === 1 && b.deadT < FIRST_FALL_BEFORE ? 1 : TITLE_NONE
    case 10: return b.flaps > 0 ? b.flaps : TITLE_NONE
    case 11: return b.flyT >= PLANE_MIN_T ? 1 / (1 + b.flaps / b.flyT) : TITLE_NONE
    default: return TITLE_NONE
  }
}

function giveAwards(s, a) {
  const given = a.players.map(function () {
    return ''
  })
  TITLES.forEach(function (title, k) {
    let best = -1
    let bestValue = TITLE_NONE
    a.players.forEach(function (p) {
      if (given[p.id] !== '') return
      const v = titleValue(k, s.birds[p.id], p, a)
      if (v > bestValue) {
        bestValue = v
        best = p.id
      }
    })
    if (best >= 0) given[best] = title
  })
  a.players.forEach(function (p) {
    a.award(p, given[p.id] !== '' ? given[p.id] : 'PORTES : ' + s.birds[p.id].doors)
  })
}

// Chaque palier s'annonce et pousse la musique ; MORT SUBITE resserre chaque nouvelle porte (P7, T8).
function updateTier(s, a) {
  const k = tierAt(a)
  if (k === s.tier) return
  s.tier = k
  if (k === 4) s.suddenFrom = s.gateSeq
  a.intensity(k / (TIERS.length - 1))
  queueAnnounce(s, TIERS[k].name, TIERS[k].color)
  a.shake(SHAKE_TIER, SHAKE_TIER_S)
  playSfx(s, a, 'power')
}

function updateRecord(s, a) {
  if (s.recordDone || !(a.best > 0) || topScore(a) <= a.best) return
  s.recordDone = true
  queueAnnounce(s, 'RECORD BATTU', 'yellow')
  playSfx(s, a, 'coin')
}

function updateLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  playSfx(s, a, 'blip')
}

function updateRound(s, a) {
  tellControls(s, a)
  if (!s.weatherSaid && a.t >= ANN_FIRST) {
    s.weatherSaid = true
    queueAnnounce(s, WEATHERS[s.weather].name, WEATHERS[s.weather].color)
  }
  updateTier(s, a)
  updateWind(s, a)
  updateTrack(s, a)
  a.players.forEach(function (p) {
    if (s.birds[p.id].alive) moveBird(s, a, s.birds[p.id], p)
  })
  bumpBirds(s, a)
  a.players.forEach(function (p) {
    if (s.birds[p.id].alive) checkGates(s, a, p)
  })
  pickCoins(s, a)
  a.players.forEach(function (p) {
    updateGhost(s, a, p)
  })
  updateGusts(s, a)
  updateRecord(s, a)
  updateLastSeconds(s, a)
  if (a.frame % AWARD_EVERY === 0) giveAwards(s, a)
  flushAnnounce(s, a)
  // NOTE 2026-12-25 (D-453, D8) : le dernier humain est tombé, personne ne regarde des IA voler jusqu'au bout.
  if (a.t >= MIN_ROUND_SECONDS && a.onlyBots(livingIds(s, a))) {
    giveAwards(s, a)
    a.end()
  }
}

// Ciel étoilé déduit de a.frame (A8) ; au SPRINT FINAL, un voile rouge pulse à 1,5 Hz, sous les 3 Hz de F14.
function drawSky(s, g, a) {
  for (let i = 0; i < STAR_COUNT; i++) {
    const x = Math.round((i * STAR_MUL_X) % a.W)
    const y = a.top + 2 + Math.round((i * STAR_MUL_Y) % (GROUND_Y - a.top - 60))
    g.rect(x, y, 1, 1, (a.frame + i * 7) % 90 < 45 ? 'white' : 'gray')
  }
  if (s.tier < TIERS.length - 1) return
  g.alpha(0.08 + 0.06 * Math.sin(a.t * Math.PI * 2 * PULSE_HZ))
  g.rect(0, a.top, a.W, GROUND_Y - a.top, 'red')
  g.alpha(1)
}

// Ville de nuit qui défile lentement derrière la piste (parallaxe) : décor neutre, jamais une couleur de joueur (B5).
function drawCity(s, g, a) {
  const span = CITY_W * CITY_H.length
  const offset = (s.dist * CITY_PARALLAX) % span
  CITY_H.forEach(function (h, i) {
    let x = Math.round(i * CITY_W - offset)
    if (x < -CITY_W) x += span
    g.rect(x, GROUND_Y - h, CITY_W - 2, h, 'panel')
    g.rect(x, GROUND_Y - h, CITY_W - 2, 1, 'gray')
    g.alpha(0.5)
    g.rect(x + 3, GROUND_Y - h + 5, 2, 2, (i % 3 === 0) ? 'blue' : 'gray')
    g.rect(x + 9, GROUND_Y - h + 12, 2, 2, 'blue')
    g.alpha(1)
  })
}

// Le dirigeable porte le nom du lieu (J3, J4 : passé tel quel à g.text).
function drawShip(g, a) {
  const y = SHIP_Y + (a.frame % SHIP_BOB_FRAMES < SHIP_BOB_FRAMES / 2 ? 0 : 1)
  g.alpha(0.55)
  g.circle(SHIP_X - 36, y, 7, 'gray')
  g.circle(SHIP_X + 36, y, 7, 'gray')
  g.rect(SHIP_X - 36, y - 7, 72, 15, 'gray')
  g.rect(SHIP_X - 8, y + 8, 16, 4, 'gray')
  g.alpha(0.8)
  g.text(String(a.opt.sky), SHIP_X, y - 3, 'white', { align: 'center' })
  g.alpha(1)
}

function drawGround(g, a) {
  g.rect(0, GROUND_Y, a.W, a.H - GROUND_Y, 'panel')
  g.rect(0, GROUND_Y, a.W, 1, 'gray')
  if (a.t >= NET_END) return
  if (a.t >= NET_BLINK_FROM && Math.floor(a.t * 6) % 2 === 0) return
  // Filet blanc : le vert est la couleur du premier joueur, toujours présent (B5).
  for (let x = 2; x < a.W - 2; x += 8) g.rect(x, NET_Y, 5, 1, 'white')
}

// NOTE 2026-11 : le pylône est une tour de tronçons empilés depuis l'ouverture, d'une seule largeur, sans collerette
// qui déborde : la silhouette du tuyau à rebord appartient au jeu d'origine (K1). Ce qu'on voit est aussi ce qui tue.
const SEG_H = 9
const MAX_SEGS = 20

function drawColumn(g, x, edge, end) {
  const up = end < edge
  for (let k = 0; k < MAX_SEGS && k * SEG_H < Math.abs(edge - end); k++) {
    const near = up ? edge - k * SEG_H : edge + k * SEG_H
    const far = up ? Math.max(end, near - SEG_H + 1) : Math.min(end, near + SEG_H - 1)
    g.rect(x, Math.min(near, far), GATE_W, Math.abs(far - near), 'orange')
  }
}

// Corps orange, tube rouge au cœur et bord rouge à ras de l'ouverture (F7) ; l'écluse a un liseré blanc en plus.
// Liseré et flèches restent blancs : violet et cyan sont des couleurs de joueur (B5).
function drawGate(gate, g, a) {
  const gap = gapAt(gate, a.t)
  const x = Math.round(gate.x - GATE_W / 2)
  const upper = Math.round(gap.y - gap.h / 2)
  const bottom = Math.round(gap.y + gap.h / 2)
  drawColumn(g, x, upper, a.top)
  drawColumn(g, x, bottom, GROUND_Y)
  g.rect(x + 6, a.top, 2, upper - a.top, 'red')
  g.rect(x + 6, bottom, 2, GROUND_Y - bottom, 'red')
  g.rect(x, Math.max(a.top, upper - 3), GATE_W, Math.min(3, upper - a.top), 'red')
  g.rect(x, bottom, GATE_W, 3, 'red')
  if (gate.kind === 'lock') {
    g.rect(x, upper - 5, GATE_W, 1, 'white')
    g.rect(x, bottom + 4, GATE_W, 1, 'white')
  }
  if (gate.kind !== 'fan') return
  // Ventilateur : deux flèches dans l'ouverture disent dans quel sens il souffle.
  const shift = (a.frame % 20) / 20 * 6 * gate.fan
  for (let k = 0; k < 2; k++) {
    const cy = Math.round(gap.y + (k - 0.5) * 12 + shift)
    const tip = cy + 4 * gate.fan
    g.poly([[x + 3, cy - 2 * gate.fan], [x + GATE_W - 3, cy - 2 * gate.fan], [x + GATE_W / 2, tip]], 'white')
  }
}

function drawCoins(s, g) {
  g.glow(true)
  s.coins.forEach(function (c) {
    g.sprite(COIN, Math.round(c.x) - COIN_R, Math.round(c.y) - COIN_R)
  })
  g.glow(false)
}

// Bourrasque du vent fou : flèches pâles 1,2 s avant, franches pendant qu'elle souffle (E11) ; blanches, comme celles
// des ventilateurs : un décor fixe ne prend jamais une couleur de joueur (B5).
function drawWind(s, g, a) {
  if (s.weather !== 'vent') return
  const active = s.wind.active > 0
  if (!active && a.t < s.wind.next - WIND_WARN) return
  const dir = active ? s.wind.cur : s.wind.dir
  g.alpha(active ? 0.8 : 0.4)
  for (let k = 0; k < 4; k++) {
    const x = 30 + k * 60
    const y = active ? 60 + k * 20 : 90
    g.poly([[x - 5, y - 4 * dir], [x + 5, y - 4 * dir], [x, y + 5 * dir]], 'white')
  }
  g.alpha(1)
}

// Chute en spirale (T4) : le piaf tourne sur lui-même et tombe vers le sol, à la couleur de son joueur.
function fallPos(b, a) {
  const k = Math.min(1, (a.t - b.deadT) / FALL_SECONDS)
  return {
    k: k,
    x: b.fallX - k * 30 + Math.sin(k * FALL_SPIN) * 6,
    y: b.fallY + k * k * (GROUND_Y - BIRD_R - b.fallY),
  }
}

// Où se trouve chaque joueur à l'écran : piaf, fantôme, ou piaf tombé (en chute, puis là où il s'est posé).
function anchorOf(s, a, p) {
  const b = s.birds[p.id]
  if (b.alive) return { x: b.x, y: b.y }
  if (b.ghost) return { x: ghostX(b), y: b.gy }
  return fallPos(b, a)
}

function drawBird(s, g, a, p) {
  const b = s.birds[p.id]
  const body = b.flapT > 0 ? BIRD_DOWN : BIRD_UP
  if (b.alive) {
    g.alpha(a.connected(p) ? 1 : DISCONNECTED_ALPHA)
    g.sprite(body, Math.round(b.x) - 4, Math.round(b.y) - 4, { color: p.color })
    g.alpha(1)
    return
  }
  if (b.ghost) {
    // Fantôme à sa couleur (B8) : un anneau dit que sa rafale est prête.
    const x = ghostX(b)
    g.alpha(GHOST_ALPHA)
    g.sprite(BIRD_UP, Math.round(x) - 4, Math.round(b.gy) - 4, { color: p.color, flipX: true })
    g.alpha(1)
    if (b.gCd <= 0) g.ring(Math.round(x), Math.round(b.gy), 7, p.color)
    return
  }
  const f = fallPos(b, a)
  // Sans fantôme, le piaf reste couché là où il s'est posé, grisé, sous son pseudo (B8) : rien ne saute ailleurs (F11).
  if (f.k >= 1) {
    if (!a.opt.ghosts) g.sprite(BIRD_DOWN, Math.round(f.x) - 4, Math.round(f.y) - 4, { color: 'gray', flipX: true })
    return
  }
  g.alpha(1 - f.k * 0.5)
  g.sprite(BIRD_DOWN, Math.round(f.x) - 4, Math.round(f.y) - 4, { color: p.color, flipX: Math.floor(f.k * FALL_SPIN) % 2 === 0 })
  g.alpha(1)
}

function drawGusts(s, g, a) {
  s.gusts.forEach(function (u) {
    const color = a.players[u.owner].color
    const x = Math.round(u.x)
    const y = Math.round(u.y)
    g.ring(x, y, GUST_R - 2, color)
    g.line(x + 3, y - 3, x + 12, y - 3, color)
    g.line(x + 3, y + 3, x + 12, y + 3, color)
  })
}

function tagWidth(p) {
  return p.name.length * GLYPH_W - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Le pseudo suit son piaf, sa chute puis son fantôme, et monte d'un cran quand le groupe se serre (B6, L4).
function drawTags(s, g, a) {
  const placed = []
  a.players.forEach(function (p) {
    const at = anchorOf(s, a, p)
    const half = tagWidth(p) / 2 + 2
    const x = a.clamp(at.x, half, a.W - half)
    let y = at.y - TAG_RISE
    for (let k = 0; k < TAG_TRIES && !tagFree(placed, p, x, y); k++) y -= TAG_LINE
    if (y < a.top + 4) y = at.y + TAG_RISE
    placed.push({ p: p, x: x, y: Math.min(a.H - 4, y) })
  })
  placed.forEach(function (t) {
    g.tag(t.p, Math.round(t.x), Math.round(t.y))
  })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawSky(s, g, a)
  drawShip(g, a)
  drawCity(s, g, a)
  drawGround(g, a)
  s.gates.forEach(function (gate) {
    drawGate(gate, g, a)
  })
  drawCoins(s, g)
  drawWind(s, g, a)
  // Fantômes d'abord : un piaf vivant passe toujours devant eux.
  a.players.forEach(function (p) {
    if (!s.birds[p.id].alive) drawBird(s, g, a, p)
  })
  a.players.forEach(function (p) {
    if (s.birds[p.id].alive) drawBird(s, g, a, p)
  })
  drawGusts(s, g, a)
  drawTags(s, g, a)
}

// Le robot vise le centre prévu de la porte (ou une pièce proche), avec une erreur qui grandit à chaque palier.
function nextGateOf(s, b) {
  let next = null
  s.gates.forEach(function (g) {
    if (g.x + GATE_W / 2 + BIRD_R > b.x && (next === null || g.x < next.x)) next = g
  })
  return next
}

function botTarget(s, a, p, b) {
  const next = nextGateOf(s, b)
  if (next === null) return START_Y
  const eta = Math.max(0, (next.x - b.x) / a.ramp(SPEED_START, SPEED_END))
  const err = Math.sin(next.id * HASH_A + p.id * HASH_B) * (BOT_ERR_BASE + BOT_ERR_PER_TIER * s.tier)
  let target = gapAt(next, a.t + eta).y + err + ((p.id % 3) - 1) * BOT_BIAS
  s.coins.forEach(function (c) {
    if (c.x > b.x && c.x < next.x && Math.abs(c.y - target) < BOT_COIN_REACH) target = c.y
  })
  return target
}

// Un pas sur deux seulement : l'appui doit retomber pour qu'un nouvel appui compte (a.pressed).
function botInput(s, p, a) {
  const b = s.birds[p.id]
  const tap = a.frame % 2 === 0
  if (!b.alive) {
    if (!b.ghost || b.gCd > 0) return { a: false }
    const aimed = a.players.some(function (q) {
      const o = s.birds[q.id]
      return o.alive && Math.abs(o.y - b.gy) < BOT_GHOST_REACH
    })
    return { a: aimed && tap }
  }
  const low = b.y > GROUND_Y - BOT_GROUND_GUARD
  const want = low || (b.y > botTarget(s, a, p, b) + BOT_AIM && b.vy > BOT_VY_MIN)
  return { a: want && tap }
}

Arcadian.game({
  title: 'Envol Royal',
  tagline: 'Tape pour battre des ailes et sois le dernier oiseau en vol',
  players: { min: 1, max: 8 },
  controls: 'tap',
  duration: 90,
  genre: ['reflexe', 'arene'],
  tags: ['oiseaux', 'battle-royale', 'fantomes', 'record', 'un-bouton'],
  // NOTE 2026-11 : la légende de A redit le a.tell de début de manche (A = BATTRE DES AILES, C5, S6) ; le même
  // bouton souffle les rafales du fantôme, d'où la première astuce (C4 : un rôle par état du joueur, annoncé par a.tell).
  howto: {
    aim: 'Passe le plus de portes et reste le dernier en vol',
    pad: { a: 'Battre des ailes' },
    tips: [
      'Éliminé, tu deviens fantôme : tape pour souffler',
      'La pièce dorée vaut 3 portes, mais elle est mal placée',
    ],
  },
  format: 'survival',
  goal: 'versus',
  style: 'synthwave',
  music: 'arcade',
  options: {
    sky: { label: 'Nom du lieu', type: 'text', max: 12, default: 'LES NUES' },
    weather: { label: 'Météo', type: 'choice', choices: ['hasard', 'calme', 'lune', 'or', 'vent', 'zigzag'], default: 'hasard' },
    gap: { label: 'Largeur portes', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très étroites', 2: 'Étroites', 3: 'Normales', 4: 'Larges', 5: 'Très larges' } },
    ghosts: { label: 'Fantômes', type: 'toggle', default: true, labels: { true: 'Avec fantômes', false: 'Sans fantômes' } },
    coins: { label: 'Pièces dorées', type: 'toggle', default: true, labels: { true: 'Avec pièces', false: 'Sans pièces' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
