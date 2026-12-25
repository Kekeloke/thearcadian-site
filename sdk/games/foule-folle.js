// Foule Folle : jeu officiel Arcadian, fête foraine de nuit vue de dessus.
// Rôle : 2 à 8 joueurs mènent chacun une foule ; portiques (X2, +10, -5, /2), badauds à recruter et foules plus petites à avaler.
// Contrat : sdk/SPEC.md v1.6 (a.announce, a.award, a.sfx avec step) ; une foule se dessine en nuage de 40 points au plus (F2).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans s ; hasard par a.rand() ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/foule-folle.js ; node scripts/make-shots.js foule-folle ; scripts/test-sdk.js.

const EDGE = 2
const START_N = 5
// NOTE 2026-11 : plafond relevé de 999 à 9999. Avec les portes X3 du dernier tiers, deux aperçus sur quatre
// atteignaient 999 avant la fin : le meneur ne grossissait plus et un second pouvait le rejoindre à égalité.
const MAX_N = 9999
const DEAD_ZONE = 0.2
// Rattrapage (E6) : vitesse = base + bonus / (1 + n / moitié) ; 75 px/s à 5 membres, 41 à 300.
const SPEED_BASE = 34
const SPEED_BONUS = 44
const SPEED_HALF = 60
const MEGA_SPEED = 1.15
// Rayon du nuage : 6 + 2,2 * racine(n), plafonné ; plus petit au-delà de 5 joueurs (B10).
const R_BASE = 6
const R_PER_ROOT = 2.2
const R_MAX = 36
const R_MAX_CROWDED = 28
const CROWDED_FROM = 6
const DOTS_MAX = 40
const DOTS_CROWDED = 30
const DOT_SIZE = 2
const START_RING = 0.62
const START_SPOTS = 50

// Absorption continue : la plus grosse (15 % de plus) prend 60 % par seconde de la plus petite, 6 par seconde au moins.
const EAT_RATIO = 1.15
const EAT_RATE = 0.6
const EAT_MIN = 6
const APPETITE_STEP = 0.2
const LAST_APPETITE = 1.5
const BUMP_SPEED = 120
const BUMP_FRICTION = 6
const BIG_SWALLOW = 30
const EAT_FX_FRAMES = 15

const RESPAWN_SECONDS = 2
const RESPAWN_TRIES = 8
const INVULN_SECONDS = 1.5
const BLINK_SECONDS = 0.1

// Badauds : gris, 120 au plus (I3) ; grappes près des départs, puis renfort régulier sur toute l'arène (E9).
const WALKERS_MAX = 120
const WALKER_SPEED = 8
const CLUSTER_SIZE = 6
const CLUSTER_SPREAD = 9
const CLUSTER_AHEAD = 22
const WALKER_EVERY = 1.2
const WALKER_EVERY_FINALE = 0.6
const WALKER_REACH = 2
const COMBO_SECONDS = 1.2
const COMBO_TOP = 12

// Portiques : deux panneaux côte à côte, alerte 0,8 s avant d'être actifs (E11), 4 au plus.
const GATES_MAX = 4
const GATE_FIRST = 3
const GATE_EVERY_BASE = 5.5
const GATE_EVERY_STEP = 0.6
const GATE_SPEED = 26
const GATE_SPEED_FOLLES = 38
const GATE_WARN = 0.8
const PANEL_LONG = 30
const PANEL_THICK = 20
const GATE_MARGIN = 3
const ZIG_AMP = 22
const ZIG_RATE = 1.6
const FOLLES_FASTER = 0.7
const PAIRS = [['X2', '-5'], ['+10', '/2'], ['X2', '+10'], ['+20', '-10'], ['+5', 'X2']]
const PAIRS_FOLLES = [['X3', '/3'], ['X2', '-10'], ['+20', '/2'], ['X3', '+10']]

// Mégaphone : jamais près du roi, qui passe à travers sans le prendre ; 5 s pour avaler plus gros que soi (T5).
const MEGA_FIRST = 14
const MEGA_EVERY = 16
const MEGA_SECONDS = 5
const MEGA_WARN = 0.8
const MEGA_LIFE = 9
const MEGA_FAR = 90
const MEGA_R = 6

// Fanfare : 24 badauds en rangs serrés qui traversent ; le premier qui la touche la recrute (variante FANFARE).
const BAND_EVERY = 20
const BAND_FIRST = 8
const BAND_N = 24
const BAND_SPEED = 30
const BAND_R = 12
const BAND_WARN = 0.8

// Kiosques fixes de la variante CARREFOUR, en fractions de l'arène.
const KIOSKS = [[0.3, 0.33], [0.7, 0.33], [0.3, 0.72], [0.7, 0.72]]
const KIOSK_W = 34
const KIOSK_H = 22

const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const ANNOUNCE_GAP = 3.2
const AWARD_EVERY = 60
const STILL_DIST = 40
const SFX_WINDOW = 60
const SFX_MAX = 6
const EDGE_BLINK_RATE = 4
const ORANGE_HEX = '#ff6b35'
const INTRO_AT = 0.5
const POPUP_RISE = 8
const BURST_GATE = 12
const BURST_EAT = 6
const BURST_BIG = 30
const BURST_BUMP = 8
const SHAKE_BUMP = 2
const SHAKE_BIG = 6
const RUMBLE_GATE = 80
const RUMBLE_EATEN = 120
const RUMBLE_GONE = 300
const FLOOR_ALPHA = 0.18
const WARN_ALPHA = 0.35
const BOT_FLEE = 60
const BOT_CHASE = 80
const BOT_GATE_RANGE = 120
const BOT_REACT_CHANCE = 0.9
const HASH_FRAME = 12.9898
const HASH_ID = 78.233
const HASH_SCALE = 43758.5453
const GOLDEN = 2.39996

const VARIANTS = ['place', 'carrefour', 'fanfare', 'folles']
const VARIANT_TEXT = { place: 'PLACE LIBRE', carrefour: 'CARREFOUR', fanfare: 'FANFARE', folles: 'PORTES FOLLES' }

const WALKER = ['.sss.', 'sssss', '..w..', '.sss.', '.s.s.']
const CROWN = ['y..y..y', 'yy.y.yy', 'yyyyyyy', 'yyyyyyy']
const MEGAPHONE = ['....yy', '..yyyy', 'yyyyyy', 'yyyyyy', '..yyyy', '....yy']
const FLAG = ['w###', 'w###', 'w...', 'w...', 'w...']

function fieldH(a) {
  return a.H - a.top
}

function centerY(a) {
  return a.top + fieldH(a) / 2
}

function crowdR(a, n) {
  const cap = a.players.length >= CROWDED_FROM ? R_MAX_CROWDED : R_MAX
  return Math.min(cap, R_BASE + R_PER_ROOT * Math.sqrt(Math.max(0, n)))
}

function crowdSpeed(c) {
  const base = SPEED_BASE + SPEED_BONUS / (1 + c.n / SPEED_HALF)
  return c.mega > 0 ? base * MEGA_SPEED : base
}

function appetite(s, a) {
  const k = 1 + (a.opt.appetite - 3) * APPETITE_STEP
  return s.last10 ? k * LAST_APPETITE : k
}

function isIn(c) {
  return c.back <= 0
}

// Pseudo-hasard pur (image, identifiant) : un robot ne touche ni s ni le hasard du jeu.
function hash(a, id) {
  const v = Math.sin(a.frame * HASH_FRAME + id * HASH_ID) * HASH_SCALE
  return v - Math.floor(v)
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW
  })
  if (s.sfxFrames.length >= SFX_MAX) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_TOP))
}

// Un seul grand message toutes les 3 s au plus (G8) ; sinon l'événement passe en petit texte.
function announce(s, a, text, color, x, y) {
  if (a.t - s.lastAnnounce >= ANNOUNCE_GAP) {
    s.lastAnnounce = a.t
    a.announce(text, color)
  } else if (x !== undefined) {
    a.popup(x, y, text, color)
  }
}

function inKiosk(s, x, y, pad) {
  return s.kiosks.some(function (k) {
    return x > k.x - pad && x < k.x + k.w + pad && y > k.y - pad && y < k.y + k.h + pad
  })
}

// Le centre d'une foule ne traverse pas un kiosque : sortie par le côté le plus proche (E12).
function pushOutKiosks(s, c) {
  s.kiosks.forEach(function (k) {
    if (c.x <= k.x || c.x >= k.x + k.w || c.y <= k.y || c.y >= k.y + k.h) return
    const left = c.x - k.x
    const right = k.x + k.w - c.x
    const up = c.y - k.y
    const down = k.y + k.h - c.y
    const m = Math.min(left, right, up, down)
    if (m === left) c.x = k.x
    else if (m === right) c.x = k.x + k.w
    else if (m === up) c.y = k.y
    else c.y = k.y + k.h
  })
}

// Le nuage entier reste dans la zone utile (E12, F9).
function confine(a, c) {
  const r = crowdR(a, c.n)
  c.x = a.clamp(c.x, EDGE + r, a.W - EDGE - r)
  c.y = a.clamp(c.y, a.top + EDGE + r, a.H - EDGE - r)
}

// 50 essais au plus, puis le centre de l'arène, toujours libre (I8).
function freeSpot(s, a, margin) {
  for (let k = 0; k < START_SPOTS; k++) {
    const x = margin + a.rand() * (a.W - 2 * margin)
    const y = a.top + margin + a.rand() * (fieldH(a) - 2 * margin)
    if (!inKiosk(s, x, y, margin)) return { x: x, y: y }
  }
  return { x: a.W / 2, y: centerY(a) }
}

function addWalker(s, a, x, y) {
  if (s.walkers.length >= WALKERS_MAX) return
  const ang = a.rand() * Math.PI * 2
  s.walkers.push({ x: x, y: y, vx: Math.cos(ang) * WALKER_SPEED, vy: Math.sin(ang) * WALKER_SPEED })
}

// Grappe de badauds juste devant une foule : il se passe quelque chose dès la première seconde (D4).
function addCluster(s, a, x, y, count) {
  for (let k = 0; k < count; k++) {
    const wx = a.clamp(x + (a.rand() * 2 - 1) * CLUSTER_SPREAD, EDGE + 4, a.W - EDGE - 4)
    const wy = a.clamp(y + (a.rand() * 2 - 1) * CLUSTER_SPREAD, a.top + EDGE + 4, a.H - EDGE - 4)
    if (!inKiosk(s, wx, wy, 2)) addWalker(s, a, wx, wy)
  }
}

function makeCrowd(x, y) {
  return {
    x: x, y: y, n: START_N, peak: START_N, top: START_N, loss: 0, feed: 0, feedT: -10, back: 0, inv: 0, mega: 0, bx: 0, by: 0,
    st: { eaten: 0, fromKing: 0, good: 0, bad: 0, walkers: 0, revolt: 0, gone: 0, rise: 0, dist: 0 },
  }
}

function chooseVariant(a) {
  if (VARIANTS.indexOf(a.opt.terrain) >= 0) return a.opt.terrain
  return VARIANTS[Math.min(VARIANTS.length - 1, Math.floor(a.rand() * VARIANTS.length))]
}

function makeKiosks(a, variant) {
  if (variant !== 'carrefour') return []
  return KIOSKS.map(function (k) {
    return {
      x: Math.round(k[0] * a.W - KIOSK_W / 2),
      y: Math.round(a.top + k[1] * fieldH(a) - KIOSK_H / 2),
      w: KIOSK_W,
      h: KIOSK_H,
    }
  })
}

function initState(a) {
  const variant = chooseVariant(a)
  const s = {
    variant: variant, kiosks: makeKiosks(a, variant), crowds: [], walkers: [], gates: [], mega: null, band: null,
    nextGate: GATE_FIRST, nextMega: MEGA_FIRST, nextBand: variant === 'fanfare' ? BAND_FIRST : -1,
    nextWalker: WALKER_EVERY, king: -1, finale: false, last10: false, lastTick: -1, lastAnnounce: -10,
    intro: false, told: false, nextAward: 0, sfxFrames: [],
    combo: a.players.map(function () { return 0 }),
    comboT: a.players.map(function () { return -10 }),
  }
  // Un seul tirage fait tourner tout le cercle de départ : personne n'est avantagé (B3).
  const offset = a.rand() * Math.PI * 2
  const rx = START_RING * (a.W / 2 - 24)
  const ry = START_RING * (fieldH(a) / 2 - 12)
  a.players.forEach(function (p) {
    const ang = offset + (p.id * Math.PI * 2) / a.players.length
    const c = makeCrowd(a.W / 2 + Math.cos(ang) * rx, centerY(a) + Math.sin(ang) * ry)
    pushOutKiosks(s, c)
    confine(a, c)
    s.crowds.push(c)
    // La grappe se pose côté centre, sur le chemin naturel de la foule.
    addCluster(s, a, c.x - Math.cos(ang) * CLUSTER_AHEAD, c.y - Math.sin(ang) * CLUSTER_AHEAD, CLUSTER_SIZE)
  })
  return s
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

// Départ annoncé, consigne redite (C5), dernier tiers PORTES X3 (D6, T8), 10 dernières secondes (D7).
function updatePhases(s, a) {
  if (!s.told) {
    s.told = true
    a.players.forEach(function (p) {
      a.tell(p, 'GUIDE TA FOULE')
    })
  }
  if (!s.intro && a.t >= INTRO_AT) {
    s.intro = true
    announce(s, a, VARIANT_TEXT[s.variant], 'yellow')
  }
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    announce(s, a, 'PORTES X3', 'orange', a.W / 2, centerY(a))
    a.intensity(0.85)
    playSfx(s, a, 'power')
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    if (!s.last10) {
      s.last10 = true
      announce(s, a, '10 SECONDES', 'orange', a.W / 2, centerY(a))
    }
    playSfx(s, a, 'blip')
  }
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0 }
  const k = norm > 1 ? 1 / norm : 1
  return { x: input.x * k, y: input.y * k }
}

// Le meilleur de quelques points libres, le plus loin du bord des foules plus grosses que la sienne au départ :
// une foule qui revient ne réapparaît pas sous le roi pour être avalée dès la fin de son invulnérabilité (B11, T11).
function respawnSpot(s, a, me) {
  let best = null
  let bestGap = -Infinity
  for (let k = 0; k < RESPAWN_TRIES; k++) {
    const spot = freeSpot(s, a, R_MAX)
    let gap = Infinity
    s.crowds.forEach(function (c) {
      if (c === me || !isIn(c) || c.n <= START_N) return
      gap = Math.min(gap, a.dist(spot.x, spot.y, c.x, c.y) - crowdR(a, c.n))
    })
    if (gap > bestGap) {
      best = spot
      bestGap = gap
    }
  }
  return best
}

function respawn(s, a, c, p) {
  const spot = respawnSpot(s, a, c)
  c.x = spot.x
  c.y = spot.y
  c.n = START_N
  c.top = START_N
  c.loss = 0
  c.inv = INVULN_SECONDS
  c.bx = 0
  c.by = 0
  confine(a, c)
  addCluster(s, a, c.x, c.y + CLUSTER_AHEAD, CLUSTER_SIZE)
  a.burst(c.x, c.y, p.color, BURST_EAT * 2)
  a.tell(p, 'TA FOULE REVIENT')
}

function stepCrowd(s, a, c, p) {
  if (c.back > 0) {
    c.back = Math.max(0, c.back - a.dt)
    if (c.back === 0) respawn(s, a, c, p)
    return
  }
  c.inv = Math.max(0, c.inv - a.dt)
  c.mega = Math.max(0, c.mega - a.dt)
  const stick = a.connected(p) ? readStick(a, p) : { x: 0, y: 0 }
  const v = crowdSpeed(c)
  const ox = c.x
  const oy = c.y
  c.x += (stick.x * v + c.bx) * a.dt
  c.y += (stick.y * v + c.by) * a.dt
  const keep = Math.max(0, 1 - BUMP_FRICTION * a.dt)
  c.bx *= keep
  c.by *= keep
  pushOutKiosks(s, c)
  confine(a, c)
  c.st.dist += a.dist(ox, oy, c.x, c.y)
}

// Un badaud rejoint la première foule qui le touche ; une série rapide fait monter la note (H6, T7).
function pickWalkers(s, a) {
  s.walkers = s.walkers.filter(function (w) {
    w.x += w.vx * a.dt
    w.y += w.vy * a.dt
    if (w.x < EDGE + 3 || w.x > a.W - EDGE - 3 || inKiosk(s, w.x, w.y, 1)) w.vx = -w.vx
    if (w.y < a.top + EDGE + 3 || w.y > a.H - EDGE - 3 || inKiosk(s, w.x, w.y, 1)) w.vy = -w.vy
    w.x = a.clamp(w.x, EDGE + 3, a.W - EDGE - 3)
    w.y = a.clamp(w.y, a.top + EDGE + 3, a.H - EDGE - 3)
    for (let i = 0; i < a.players.length; i++) {
      const c = s.crowds[i]
      if (!isIn(c) || !a.connected(i) || c.n >= MAX_N) continue
      if (a.dist(w.x, w.y, c.x, c.y) > crowdR(a, c.n) + WALKER_REACH) continue
      c.n += 1
      c.st.walkers += 1
      s.combo[i] = a.t - s.comboT[i] <= COMBO_SECONDS ? s.combo[i] + 1 : 0
      s.comboT[i] = a.t
      playSfx(s, a, 'coin', Math.min(s.combo[i], COMBO_TOP))
      a.burst(w.x, w.y, a.players[i].color, 3)
      a.popup(c.x, c.y - crowdR(a, c.n) - POPUP_RISE, '+1', a.players[i].color)
      return false
    }
    return true
  })
  s.nextWalker -= a.dt
  if (s.nextWalker <= 0) {
    s.nextWalker = s.finale ? WALKER_EVERY_FINALE : WALKER_EVERY
    const spot = freeSpot(s, a, 10)
    addWalker(s, a, spot.x, spot.y)
  }
}

// Foule réduite à rien : elle se disperse et revient 2 s plus tard (B11, T4 : échec spectaculaire, jamais long).
function disperse(s, a, c, p) {
  c.n = 0
  c.back = RESPAWN_SECONDS
  c.mega = 0
  c.st.gone += 1
  c.st.rise = 0
  s.combo[p.id] = 0
  a.burst(c.x, c.y, p.color, BURST_BIG)
  a.shake(SHAKE_BIG, 0.25)
  a.rumble(p, RUMBLE_GONE)
  a.tell(p, 'FOULE DISPERSÉE !')
  playSfx(s, a, 'lose')
}

function gateEvery(s, a) {
  const base = GATE_EVERY_BASE - GATE_EVERY_STEP * a.opt.gates
  return s.variant === 'folles' ? base * FOLLES_FASTER : base
}

function upgrade(kind, finale) {
  if (!finale) return kind
  if (kind === 'X2') return 'X3'
  if (kind === '+10') return '+20'
  return kind
}

function spawnGate(s, a) {
  const folles = s.variant === 'folles'
  const table = folles ? PAIRS_FOLLES : PAIRS
  const pair = table[Math.min(table.length - 1, Math.floor(a.rand() * table.length))]
  const swap = a.rand() < 0.5
  const vert = a.rand() < 0.5
  const dir = a.rand() < 0.5 ? 1 : -1
  const speed = folles ? GATE_SPEED_FOLLES : GATE_SPEED
  const lane = s.variant === 'carrefour'
  const g = {
    vert: vert, dir: dir, warn: GATE_WARN, t0: a.t, zig: folles ? ZIG_AMP : 0,
    kinds: [upgrade(pair[swap ? 1 : 0], s.finale), upgrade(pair[swap ? 0 : 1], s.finale)],
    used: a.players.map(function () { return false }),
    vx: vert ? dir * speed : 0, vy: vert ? 0 : dir * speed, x: 0, y: 0, base: 0,
  }
  // Panneaux et zigzag compris, un portique reste à EDGE pixels des bords de l'arène (F9).
  const span = EDGE + PANEL_LONG + ZIG_AMP
  if (vert) {
    g.x = dir > 0 ? EDGE + PANEL_THICK / 2 : a.W - EDGE - PANEL_THICK / 2
    g.base = lane ? centerY(a) : a.top + span + a.rand() * (fieldH(a) - 2 * span)
    g.y = g.base
  } else {
    g.y = dir > 0 ? a.top + EDGE + PANEL_THICK / 2 : a.H - EDGE - PANEL_THICK / 2
    g.base = lane ? a.W / 2 : span + a.rand() * (a.W - 2 * span)
    g.x = g.base
  }
  s.gates.push(g)
}

function panelRect(g, i) {
  if (g.vert) return { x: g.x - PANEL_THICK / 2, y: g.y - PANEL_LONG + i * PANEL_LONG, w: PANEL_THICK, h: PANEL_LONG }
  return { x: g.x - PANEL_LONG + i * PANEL_LONG, y: g.y - PANEL_THICK / 2, w: PANEL_LONG, h: PANEL_THICK }
}

function applyKind(kind, n) {
  const v = parseInt(kind.slice(1), 10)
  const op = kind.charAt(0)
  let out = n
  if (op === 'X') out = n * v
  else if (op === '+') out = n + v
  else if (op === '-') out = n - v
  else if (op === '/') out = Math.floor(n / Math.max(1, v))
  return clampCount(Math.round(out))
}

function clampCount(n) {
  return Math.max(0, Math.min(MAX_N, n))
}

function passGate(s, a, g, j, c, p) {
  const before = c.n
  c.n = applyKind(g.kinds[j], c.n)
  const good = c.n > before
  const color = good ? 'green' : 'red'
  a.popup(c.x, c.y - crowdR(a, c.n) - POPUP_RISE, g.kinds[j], color)
  a.burst(c.x, c.y, good ? 'green' : 'orange', BURST_GATE)
  a.rumble(p, RUMBLE_GATE)
  if (good) {
    c.st.good += 1
    playSfx(s, a, 'power')
  } else {
    c.st.bad += 1
    a.shake(SHAKE_BUMP, 0.12)
    playSfx(s, a, 'hit')
  }
  if (c.n === 0) disperse(s, a, c, p)
}

function touchesPanel(c, r) {
  return c.x >= r.x - GATE_MARGIN && c.x <= r.x + r.w + GATE_MARGIN && c.y >= r.y - GATE_MARGIN && c.y <= r.y + r.h + GATE_MARGIN
}

function gateInside(a, g) {
  if (g.vert) return g.x >= EDGE + PANEL_THICK / 2 - 1 && g.x <= a.W - EDGE - PANEL_THICK / 2 + 1
  return g.y >= a.top + EDGE + PANEL_THICK / 2 - 1 && g.y <= a.H - EDGE - PANEL_THICK / 2 + 1
}

// Un portique ne compte qu'une fois par foule ; il traverse l'arène puis disparaît au bord opposé.
function updateGates(s, a) {
  s.nextGate -= a.dt
  if (s.nextGate <= 0) {
    s.nextGate = gateEvery(s, a)
    if (s.gates.length < GATES_MAX) spawnGate(s, a)
  }
  s.gates = s.gates.filter(function (g) {
    if (g.warn > 0) {
      g.warn = Math.max(0, g.warn - a.dt)
      return true
    }
    // La phase part de l'activation : le zigzag commence au milieu, sans saut.
    const wave = g.zig > 0 ? Math.sin((a.t - g.t0 - GATE_WARN) * ZIG_RATE) * g.zig : 0
    if (g.vert) {
      g.x += g.vx * a.dt
      g.y = g.base + wave
    } else {
      g.y += g.vy * a.dt
      g.x = g.base + wave
    }
    a.players.forEach(function (p) {
      const c = s.crowds[p.id]
      if (g.used[p.id] || !isIn(c) || !a.connected(p)) return
      for (let j = 0; j < 2; j++) {
        if (!touchesPanel(c, panelRect(g, j))) continue
        g.used[p.id] = true
        passGate(s, a, g, j, c, p)
        return
      }
    })
    return gateInside(a, g)
  })
}

// Le mégaphone apparaît loin du roi, pour que le petit puisse abattre le géant (T5, E9).
function spawnMega(s, a) {
  let spot = freeSpot(s, a, R_MAX)
  for (let k = 0; k < START_SPOTS && s.king >= 0; k++) {
    const kc = s.crowds[s.king]
    if (a.dist(spot.x, spot.y, kc.x, kc.y) >= MEGA_FAR) break
    spot = freeSpot(s, a, R_MAX)
  }
  s.mega = { x: spot.x, y: spot.y, warn: MEGA_WARN, life: MEGA_LIFE }
}

function updateMega(s, a) {
  if (!a.opt.mega) return
  if (s.mega === null) {
    s.nextMega -= a.dt
    if (s.nextMega <= 0) {
      s.nextMega = MEGA_EVERY
      spawnMega(s, a)
    }
    return
  }
  const m = s.mega
  m.warn = Math.max(0, m.warn - a.dt)
  m.life -= a.dt
  if (m.life <= 0) {
    s.mega = null
    return
  }
  if (m.warn > 0) return
  for (let i = 0; i < a.players.length; i++) {
    const c = s.crowds[i]
    if (i === s.king || !isIn(c) || !a.connected(i) || c.mega > 0) continue
    if (a.dist(c.x, c.y, m.x, m.y) > crowdR(a, c.n) + MEGA_R) continue
    c.mega = MEGA_SECONDS
    s.mega = null
    announce(s, a, 'REVOLTE !', 'yellow', c.x, c.y - crowdR(a, c.n) - POPUP_RISE)
    a.burst(c.x, c.y, 'yellow', BURST_GATE)
    a.tell(i, 'AVALE LES GROS !')
    playSfx(s, a, 'power')
    return
  }
}

// Fanfare : annoncée au bord 0,8 s avant de partir (E11), recrutée en entier par la première foule qui la touche.
function updateBand(s, a) {
  if (s.nextBand < 0) return
  if (s.band === null) {
    s.nextBand -= a.dt
    if (s.nextBand > 0) return
    s.nextBand = BAND_EVERY
    const dir = a.rand() < 0.5 ? 1 : -1
    const y = a.top + BAND_R + EDGE + a.rand() * (fieldH(a) - 2 * (BAND_R + EDGE))
    s.band = { x: dir > 0 ? EDGE + BAND_R : a.W - EDGE - BAND_R, y: y, vx: dir * BAND_SPEED, warn: BAND_WARN }
    announce(s, a, 'FANFARE !', 'yellow', s.band.x, y)
    return
  }
  const b = s.band
  if (b.warn > 0) {
    b.warn = Math.max(0, b.warn - a.dt)
    return
  }
  b.x += b.vx * a.dt
  for (let i = 0; i < a.players.length; i++) {
    const c = s.crowds[i]
    if (!isIn(c) || !a.connected(i) || a.dist(c.x, c.y, b.x, b.y) > crowdR(a, c.n) + BAND_R) continue
    c.n = clampCount(c.n + BAND_N)
    c.st.walkers += BAND_N
    a.popup(c.x, c.y - crowdR(a, c.n) - POPUP_RISE, '+' + BAND_N, 'yellow')
    a.burst(b.x, b.y, 'yellow', BURST_BIG)
    playSfx(s, a, 'power')
    s.band = null
    return
  }
  if (b.x < EDGE + BAND_R - 1 || b.x > a.W - EDGE - BAND_R + 1) s.band = null
}

function canEat(big, small) {
  if (small.inv > 0 || small.mega > 0) return false
  if (big.mega > 0) return true
  return big.n > small.n && big.n >= small.n * EAT_RATIO
}

// Absorption continue, jamais instantanée (C11) : la victime voit sa foule fondre et peut fuir.
function eat(s, a, i, j) {
  const big = s.crowds[i]
  const small = s.crowds[j]
  // Contact rompu depuis le pas précédent : le reste d'avant ne gonfle pas le popup d'une autre prise.
  if (a.frame - big.feedT > 1) big.feed = 0
  big.feedT = a.frame
  small.loss += Math.max(EAT_MIN, EAT_RATE * small.n) * appetite(s, a) * a.dt
  const whole = Math.min(small.n, Math.floor(small.loss))
  if (whole < 1) return
  small.loss -= whole
  small.n -= whole
  big.n = clampCount(big.n + whole)
  big.st.eaten += whole
  if (j === s.king) big.st.fromKing += whole
  if (big.mega > 0) big.st.revolt += whole
  // Le popup dit tout ce qui a été avalé depuis le précédent, pas la seule bouchée de cette image (T7).
  big.feed += whole
  if (small.n === 0 || a.frame % EAT_FX_FRAMES === 0) {
    a.burst(small.x, small.y, a.players[i].color, BURST_EAT)
    a.popup(big.x, big.y - crowdR(a, big.n) - POPUP_RISE, '+' + big.feed, a.players[i].color)
    big.feed = 0
    a.rumble(j, RUMBLE_EATEN)
    // La note monte à mesure que la proie fond, et repart du bas avec la proie suivante (H6, T7).
    const left = small.top > 0 ? small.n / small.top : 0
    playSfx(s, a, 'coin', Math.round(COMBO_TOP * (1 - left)))
  }
  if (small.n > 0) return
  if (small.top >= BIG_SWALLOW) announce(s, a, 'AVALEE !', 'white', small.x, small.y)
  disperse(s, a, small, a.players[j])
}

// Deux foules presque égales se bousculent : elles rebondissent une fois, avec une gerbe (E13, T4).
function bump(s, a, i, j, d) {
  const ci = s.crowds[i]
  const cj = s.crowds[j]
  const nx = d > 0.001 ? (cj.x - ci.x) / d : 1
  const ny = d > 0.001 ? (cj.y - ci.y) / d : 0
  const half = (crowdR(a, ci.n) + crowdR(a, cj.n) - d) / 2
  ci.x -= nx * half
  ci.y -= ny * half
  cj.x += nx * half
  cj.y += ny * half
  ci.bx = -nx * BUMP_SPEED
  ci.by = -ny * BUMP_SPEED
  cj.bx = nx * BUMP_SPEED
  cj.by = ny * BUMP_SPEED
  a.burst((ci.x + cj.x) / 2, (ci.y + cj.y) / 2, 'white', BURST_BUMP)
  a.shake(SHAKE_BUMP, 0.1)
  playSfx(s, a, 'bounce')
}

// Chaque paire au contact une fois par pas : la plus grosse mange, sinon bousculade.
function collideAll(s, a) {
  const n = a.players.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ci = s.crowds[i]
      const cj = s.crowds[j]
      if (!isIn(ci) || !isIn(cj) || !a.connected(i) || !a.connected(j)) continue
      const d = a.dist(ci.x, ci.y, cj.x, cj.y)
      if (d >= crowdR(a, ci.n) + crowdR(a, cj.n)) continue
      if (canEat(ci, cj)) eat(s, a, i, j)
      else if (canEat(cj, ci)) eat(s, a, j, i)
      else if (ci.inv <= 0 && cj.inv <= 0 && ci.mega <= 0 && cj.mega <= 0) bump(s, a, i, j, d)
    }
  }
}

// Le roi est la plus grosse foule, seule en tête ; à égalité, la couronne reste à qui la portait.
function updateKing(s, a) {
  let best = -1
  let bestN = -1
  let tie = false
  a.players.forEach(function (p) {
    const c = s.crowds[p.id]
    if (!isIn(c)) return
    if (c.n > bestN) {
      best = p.id
      bestN = c.n
      tie = false
    } else if (c.n === bestN) {
      tie = true
    }
  })
  if (!tie) s.king = best
  else if (s.king >= 0 && (!isIn(s.crowds[s.king]) || s.crowds[s.king].n !== bestN)) s.king = -1
}

function syncScores(s, a) {
  a.players.forEach(function (p) {
    const c = s.crowds[p.id]
    c.peak = Math.max(c.peak, c.n)
    c.top = Math.max(c.top, c.n)
    if (c.st.gone > 0 && isIn(c)) c.st.rise = Math.max(c.st.rise, c.n)
    a.setScore(p, c.n)
  })
}

const AWARD_TITLES = ['ROI DE LA FOULE', 'GRAND MANGEUR', 'TOMBEUR DE ROI', 'AS DES PORTES', 'AIMANT A BADAUDS', 'REVOLTE', 'PHENIX', 'DIVISE PAR DEUX']

function awardValue(c, k) {
  const st = c.st
  return [c.peak, st.eaten, st.fromKing, st.good, st.walkers, st.revolt, st.gone > 0 ? st.rise : 0, st.bad][k]
}

// Titres recalculés chaque seconde (le dernier compte) : chaque titre au meilleur sans titre, un repli pour les autres (E15, T9).
function giveAwards(s, a) {
  if (a.frame < s.nextAward) return
  s.nextAward = a.frame + AWARD_EVERY
  const titles = a.players.map(function () { return '' })
  for (let k = 0; k < AWARD_TITLES.length; k++) {
    let best = -1
    let bestV = 0
    a.players.forEach(function (p) {
      const v = awardValue(s.crowds[p.id], k)
      if (titles[p.id] === '' && v > bestV) {
        best = p.id
        bestV = v
      }
    })
    if (best >= 0) titles[best] = AWARD_TITLES[k]
  }
  a.players.forEach(function (p) {
    const fallback = s.crowds[p.id].st.dist < STILL_DIST ? 'STATUE' : 'GRAND MARCHEUR'
    a.award(p, titles[p.id] || fallback)
  })
}

function updateRound(s, a) {
  updatePhases(s, a)
  a.players.forEach(function (p) {
    stepCrowd(s, a, s.crowds[p.id], p)
  })
  pickWalkers(s, a)
  updateGates(s, a)
  updateMega(s, a)
  updateBand(s, a)
  collideAll(s, a)
  updateKing(s, a)
  syncScores(s, a)
  giveAwards(s, a)
}

function colorTaken(a, hex) {
  return a.players.some(function (p) {
    return p.color === hex
  })
}

// Bord bleu ; orange qui pulse à 2 Hz dans les 10 dernières secondes, blanc si un joueur porte l'orange (B5, D7, F14).
function edgeColor(s, a) {
  if (!s.last10 || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return 'blue'
  return colorTaken(a, ORANGE_HEX) ? 'white' : 'orange'
}

function drawFloor(s, g, a) {
  g.clear('bg')
  g.frame(1, a.top + 1, a.W - 2, fieldH(a) - 2, edgeColor(s, a))
  // Le nom choisi par l'organisateur s'écrit en grand et pâle au sol, sous tout le reste (J3, J4).
  g.alpha(FLOOR_ALPHA)
  g.text(String(a.opt.place), Math.round(a.W / 2), Math.round(centerY(a) - 10), 'blue', { size: 3, align: 'center' })
  g.alpha(1)
  s.kiosks.forEach(function (k) {
    g.rect(k.x, k.y, k.w, k.h, 'panel')
    g.rect(k.x, k.y, k.w, 4, 'blue')
    g.frame(k.x, k.y, k.w, k.h, 'gray')
  })
}

function drawWalkers(s, g) {
  s.walkers.forEach(function (w) {
    g.sprite(WALKER, Math.round(w.x - 2), Math.round(w.y - 2))
  })
}

function drawMega(s, g, a) {
  const m = s.mega
  if (m === null) return
  g.alpha(m.warn > 0 ? WARN_ALPHA : 1)
  g.sprite(MEGAPHONE, Math.round(m.x - 3), Math.round(m.y - 3))
  g.ring(Math.round(m.x), Math.round(m.y), MEGA_R + 2 + (a.frame % 30 < 15 ? 0 : 1), 'yellow')
  g.alpha(1)
}

// Fanfare : 4 rangs de 6 musiciens blancs autour d'une grosse caisse jaune.
function drawBand(s, g, a) {
  const b = s.band
  if (b === null) return
  g.alpha(b.warn > 0 ? WARN_ALPHA : 1)
  g.circle(Math.round(b.x), Math.round(b.y), 4, 'yellow')
  const step = a.frame % 20 < 10 ? 0 : 1
  for (let k = 0; k < BAND_N; k++) {
    const col = k % 6
    const row = Math.floor(k / 6)
    g.rect(Math.round(b.x - 11 + col * 4), Math.round(b.y - 8 + row * 5 + ((col + step) % 2)), 2, 2, 'white')
  }
  g.alpha(1)
}

function kindColor(kind) {
  const op = kind.charAt(0)
  if (op === 'X') return 'green'
  if (op === '+') return 'yellow'
  if (op === '-') return 'orange'
  return 'red'
}

// Portique à ampoules : panneau sombre, cadre lumineux à la couleur de son sens (F7), texte lisible au centre.
function drawGates(s, g, a) {
  s.gates.forEach(function (gate) {
    g.alpha(gate.warn > 0 ? WARN_ALPHA : 1)
    for (let j = 0; j < 2; j++) {
      const r = panelRect(gate, j)
      const x = Math.round(r.x)
      const y = Math.round(r.y)
      const color = kindColor(gate.kinds[j])
      g.rect(x, y, r.w, r.h, 'panel')
      g.glow(true)
      g.frame(x, y, r.w, r.h, color)
      g.glow(false)
      if (a.frame % 20 < 10) g.rect(x + 1, y + 1, 2, 2, 'white')
      else g.rect(x + r.w - 3, y + r.h - 3, 2, 2, 'white')
      g.text(gate.kinds[j], Math.round(x + r.w / 2), Math.round(y + r.h / 2 - 3), color, { align: 'center' })
    }
  })
  g.alpha(1)
}

function dotsMax(a) {
  return a.players.length >= CROWDED_FROM ? DOTS_CROWDED : DOTS_MAX
}

// Un nuage de 40 points au plus en spirale dorée, jamais un point par membre (F2) ; il tourne doucement.
function drawCloud(g, a, c, color) {
  const r = crowdR(a, c.n)
  const count = Math.max(1, Math.min(c.n, dotsMax(a)))
  const spin = a.t * 0.6
  for (let k = 0; k < count; k++) {
    const ang = k * GOLDEN + spin
    const d = r * Math.sqrt((k + 0.5) / count)
    const bob = (k + Math.floor(a.frame / 8)) % 2
    g.rect(Math.round(c.x + Math.cos(ang) * d - 1), Math.round(c.y + Math.sin(ang) * d - 1 + bob), DOT_SIZE, DOT_SIZE, color)
  }
}

function labelY(a, y) {
  return a.clamp(Math.round(y), a.top + 4, a.H - 6)
}

function drawCrowdBody(s, g, a, p) {
  const c = s.crowds[p.id]
  const r = crowdR(a, c.n)
  if (!isIn(c)) {
    // Dispersée : un repère gris là où elle est tombée ; son pseudo vient avec les étiquettes (B6, B8).
    g.ring(Math.round(c.x), Math.round(c.y), 6, 'gray')
    return
  }
  const hidden = c.inv > 0 && Math.floor(c.inv / BLINK_SECONDS) % 2 === 0
  g.alpha(a.connected(p) ? 1 : 0.35)
  if (c.inv > 0) g.ring(Math.round(c.x), Math.round(c.y), Math.round(r + 2), p.color)
  if (c.mega > 0) {
    g.glow(true)
    g.ring(Math.round(c.x), Math.round(c.y), Math.round(r + 3 + (a.frame % 12 < 6 ? 0 : 2)), 'yellow')
    g.glow(false)
  }
  if (!hidden) drawCloud(g, a, c, p.color)
  g.sprite(FLAG, Math.round(c.x - 1), Math.round(c.y - 7), { color: p.color })
  g.alpha(1)
}

// Nombres, couronne et pseudos par-dessus tous les nuages : aucun point d'une autre foule ne les cache (B6, B10).
function drawCrowdLabel(s, g, a, p) {
  const c = s.crowds[p.id]
  const r = crowdR(a, c.n)
  if (!isIn(c)) {
    g.tag(p, Math.round(c.x), labelY(a, c.y + 12))
    return
  }
  const countY = labelY(a, c.y - r - 9)
  g.text(String(c.n), Math.round(c.x), countY, 'white', { align: 'center' })
  if (s.king === p.id) g.sprite(CROWN, Math.round(c.x - 3), Math.max(a.top, countY - 6))
  g.tag(p, Math.round(c.x), labelY(a, c.y + r + 5))
}

// Les plus petites foules par-dessus : on voit toujours la proie au milieu du géant.
function drawOrder(s, a) {
  return a.players.slice().sort(function (p, q) {
    return s.crowds[q.id].n - s.crowds[p.id].n || p.id - q.id
  })
}

function drawRound(s, g, a) {
  drawFloor(s, g, a)
  drawWalkers(s, g)
  drawBand(s, g, a)
  drawMega(s, g, a)
  drawGates(s, g, a)
  const order = drawOrder(s, a)
  order.forEach(function (p) {
    drawCrowdBody(s, g, a, p)
  })
  order.forEach(function (p) {
    drawCrowdLabel(s, g, a, p)
  })
}

function headTo(c, x, y) {
  const dx = x - c.x
  const dy = y - c.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < 0.001) return { x: 0, y: 0 }
  return { x: dx / d, y: dy / d }
}

// Le meilleur panneau à portée pour sa taille (X2 vaut +n, /2 vaut -n/2), ou null.
function bestPanel(s, a, me, id) {
  let best = null
  let gain = 0
  s.gates.forEach(function (gate) {
    if (gate.warn > 0 || gate.used[id]) return
    for (let j = 0; j < 2; j++) {
      const r = panelRect(gate, j)
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const v = applyKind(gate.kinds[j], me.n) - me.n
      if (v > gain && a.dist(me.x, me.y, cx, cy) < BOT_GATE_RANGE) {
        best = { x: cx, y: cy }
        gain = v
      }
    }
  })
  return best
}

function nearestWalker(s, a, me) {
  let best = null
  let bestD = Infinity
  s.walkers.forEach(function (w) {
    const d = a.dist(me.x, me.y, w.x, w.y)
    if (d < bestD) {
      best = w
      bestD = d
    }
  })
  return best
}

// Le robot ne lit que l'écran commun et ne touche pas s : fuir, mégaphone, proie, bon panneau, puis badauds.
function botInput(s, p, a) {
  const me = s.crowds[p.id]
  if (!isIn(me) || hash(a, p.id) > BOT_REACT_CHANCE) return { x: 0, y: 0 }
  let threat = null
  let prey = null
  a.players.forEach(function (q) {
    const c = s.crowds[q.id]
    if (q.id === p.id || !isIn(c) || !a.connected(q)) return
    const d = a.dist(me.x, me.y, c.x, c.y)
    if (canEat(c, me) && d < BOT_FLEE + crowdR(a, c.n) && (threat === null || d < threat.d)) threat = { c: c, d: d }
    if (canEat(me, c) && d < BOT_CHASE + crowdR(a, me.n) && (prey === null || d < prey.d)) prey = { c: c, d: d }
  })
  if (threat !== null) {
    const away = headTo(threat.c, me.x, me.y)
    const home = headTo(me, a.W / 2, centerY(a))
    return { x: away.x + home.x * 0.5, y: away.y + home.y * 0.5 }
  }
  if (s.mega !== null && s.mega.warn <= 0 && s.king !== p.id) return headTo(me, s.mega.x, s.mega.y)
  if (prey !== null) return headTo(me, prey.c.x, prey.c.y)
  const panel = bestPanel(s, a, me, p.id)
  if (panel !== null) return headTo(me, panel.x, panel.y)
  const w = nearestWalker(s, a, me)
  return w === null ? headTo(me, a.W / 2, centerY(a)) : headTo(me, w.x, w.y)
}

Arcadian.game({
  title: 'Foule Folle',
  tagline: 'Fais grossir ta foule et avale celles de tes amis',
  players: { min: 2, max: 8 },
  controls: 'stick',
  duration: 90,
  genre: ['arene', 'reflexe'],
  tags: ['foule', 'portes', 'badauds', 'megaphone', 'fete'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'fete',
  howto: {
    aim: "Finis avec la plus grosse foule quand le temps s'arrête",
    pad: { stick: 'Guider ta foule' },
    tips: ['Une porte X2 rapporte plus quand ta foule est déjà grosse', 'Prends le mégaphone pour avaler une foule plus grosse'],
  },
  options: {
    place: { label: 'Nom de la place', type: 'text', max: 12, default: 'LA FOIRE' },
    terrain: { label: 'Terrain', type: 'choice', choices: ['hasard', 'place', 'carrefour', 'fanfare', 'folles'], default: 'hasard' },
    gates: { label: 'Portes', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très rares', 2: 'Rares', 3: 'Normales', 4: 'Fréquentes', 5: 'Très fréquentes' } },
    appetite: { label: 'Voracité', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
    mega: { label: 'Mégaphones', type: 'toggle', default: true, labels: { true: 'Avec mégaphones', false: 'Sans mégaphones' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
