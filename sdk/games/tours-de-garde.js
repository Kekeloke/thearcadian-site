// Tours de Garde : jeu officiel Arcadian, lac de nuit semé de tours-lanternes.
// Rôle : 2 à 6 joueurs envoient leurs lucioles prendre les lanternes des autres ; chaque tour tenue rapporte au gong.
// Contrat : sdk/SPEC.md v1.6 (a.announce, a.award, a.sfx avec step) ; carte symétrique par rotation, une part par joueur (B3).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans s ; hasard par a.rand() ; draw ne fait que lire.
// Testé par : npm run validate -- sdk/games/tours-de-garde.js ; node scripts/make-shots.js tours-de-garde ; scripts/test-sdk.js.

// Lac : ellipse centrée dans la zone utile, plus large que haute pour remplir l'écran 320 × 166.
const LAKE_RX = 126
const LAKE_RY = 60
const EDGE = 2
const BANNER_TOP = 3

// Tours : rayon de prise, garnison de départ, plafond, production (gardes par seconde = base + pas × réglage).
const TOWER_R = 6
const ISLAND_R = 10
const HOME_START = 10
const TOWER_CAP = 60
const PROD_BASE = 0.4
const PROD_STEP = 0.2
const STAR_PROD = 2
const GOLD_PROD = 3
const GOLD_START = 30
const GOLD_POINTS = 3
const RAGE_PROD = 1.5
const RAGE_FROM = 10
const LEADER_PROD = 0.75
const FINAL_PROD = 1.5

// Lucioles : de 30 à 75 px/s (E11 : un envoi se voit 0,5 s avant d'arriver), 15 par seconde et par filet.
const DOT_SPEED_BASE = 30
const DOT_SPEED_STEP = 9
const DOT_SPEED_MAX = 75
const STORM_SPEED = 1.3
const STORM_PROD = 1.3
const STREAM_RATE = 15
const STREAM_DOTS = 24
const DOTS_MAX = 400
const STREAMS_MAX = 48
const DOT_HIT = 3
const GRID_CELL = 8

// Curseur : vitesse, zone morte (C10), aimant vers la tour la plus proche (C11 : rien ne se joue au pixel près).
const CURSOR_SPEED = 140
const DEAD_ZONE = 0.2
const PICK_R = 12
const MAGNET_R = 12
const MAGNET_PULL = 10
const DENY_SECONDS = 0.25

// Points : un gong toutes les 2 s (E4 : premier point à 2 s), prises, rattrapage sur le meneur (E6, T5).
const GONG_SECONDS = 2
const GONG_FLASH = 0.3
const CAPTURE_POINTS = 2
const KING_POINTS = 3
const FINAL_FROM = 2 / 3
const FINAL_GONG = 2
const LAST_SECONDS = 10
const COMBO_SECONDS = 6
const COMBO_TOP = 12
const RAFALE_AT = 5

// Retour en jeu (B11, E8) : choix libre pendant 5 s, puis le jeu choisit ; tour rendue protégée 1,5 s.
const BACK_SECONDS = 5
const BACK_GUARDS = 8
const GUARD_SECONDS = 1.5
const BLINK_SECONDS = 0.1

// Grands messages (G8) et titres de fin (E15) : 3 s entre deux annonces, titres revus toutes les 0,5 s.
const ANNOUNCE_GAP = 3.2
const AWARD_EVERY = 30
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Retours : vibrations (ms), gerbes, secousses (F13 : moins de 6 hors événement rare), anneaux.
const RUMBLE_CAPTURE_MS = 80
const RUMBLE_LOST_MS = 160
const BURST_CAPTURE = 14
const BURST_CLASH = 4
const BURST_BACK = 10
const SHAKE_KING = 4
const SHAKE_KING_SECONDS = 0.25
const PULSE_RATE = 4
const EDGE_BLINK_RATE = 4
const RIPPLE_ALPHA = 0.25
const SHADOW_ALPHA = 0.5
const TAG_RISE = 10

// Robots : une décision toutes les 0,6 à 1 s selon p.id, un appui franc au plus toutes les 20 images.
const BOT_THINK_BASE = 36
const BOT_THINK_STEP = 6
const BOT_PRESS_FRAMES = 20
const BOT_AIM_PX = 4
const BOT_MIN_SOURCE = 6
const BOT_DIST_COST = 30

// Cartes : chaque part (une par joueur) reprend les mêmes îlots, tournés autour du centre.
// r : distance au centre (1 = bord du lac) ; da : décalage dans la part (0,5 = entre deux départs) ; n : gardiens.
const MAPS = {
  couronne: { center: { n: 12, kind: 'star' }, slice: [{ r: 0.92, da: 0.5, n: 4, kind: 'base' }, { r: 0.52, da: 0, n: 6, kind: 'base' }] },
  'deux rives': { center: { n: 10, kind: 'base' }, slice: [{ r: 0.92, da: 0.5, n: 5, kind: 'star' }, { r: 0.55, da: 0.25, n: 4, kind: 'base' }] },
  croix: { center: { n: 14, kind: 'base' }, slice: [{ r: 0.62, da: 0.5, n: 8, kind: 'star' }, { r: 0.5, da: 0, n: 4, kind: 'base' }] },
  archipel: { center: { n: 10, kind: 'base' }, slice: [{ r: 0.8, da: 0.33, n: 3, kind: 'base' }, { r: 0.8, da: 0.67, n: 3, kind: 'base' }] },
}
const MAP_NAMES = ['couronne', 'deux rives', 'croix', 'archipel']
const RULES = ['classique', 'tour d’or', 'tempête']
const RULE_TEXT = { classique: 'CLASSIQUE', 'tour d’or': "TOUR D'OR", tempête: 'TEMPÊTE' }
// Au-delà de 4 parts, les îlots se touchent : chaque part ne garde que son premier îlot.
const CROWDED_FROM = 5

function lakeX(a) {
  return a.W / 2
}

function lakeY(a) {
  return a.top + (a.H - a.top) / 2
}

function progress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_TOP))
}

// Les annonces d'étape (assaut final, dix secondes) passent toujours : un exploit qui tombe moins de 3 s avant
// l'une d'elles reste en petit texte, sinon l'écart de G8 ferait taire l'étape qui double les points (T8).
function stageSoon(s, a) {
  const toFinal = (a.t + a.timeLeft) * FINAL_FROM - a.t
  const toLast = a.timeLeft - LAST_SECONDS
  return (!s.final && toFinal > 0 && toFinal < ANNOUNCE_GAP) || (!s.last10 && toLast > 0 && toLast < ANNOUNCE_GAP)
}

// Un seul grand message toutes les 3 s au plus (G8) ; sinon l'exploit passe en petit texte.
function announce(s, a, text, color, x, y) {
  const exploit = x !== undefined
  if (a.t - s.lastAnn >= ANNOUNCE_GAP && !(exploit && stageSoon(s, a))) {
    s.lastAnn = a.t
    a.announce(text, color)
  } else if (exploit) {
    a.popup(x, y, text, color)
  }
}

function makeTower(x, y, owner, n, kind, home) {
  return { x: x, y: y, owner: owner, n: n, kind: kind, home: home, acc: 0, guard: 0 }
}

// Même part pour chacun, tournée d'un même angle tiré au sort (B3) : personne n'a la meilleure place.
function buildTowers(a, map, rule, offset) {
  const def = MAPS[map]
  const count = a.players.length
  const slice = (Math.PI * 2) / Math.max(1, count)
  const cx = lakeX(a)
  const cy = lakeY(a)
  const gold = rule === 'tour d’or'
  const towers = [makeTower(cx, cy, -1, gold ? GOLD_START : def.center.n, gold ? 'gold' : def.center.kind, -1)]
  const items = count >= CROWDED_FROM ? def.slice.slice(0, 1) : def.slice
  a.players.forEach(function (p) {
    const angle = offset + p.id * slice
    towers.push(makeTower(cx + Math.cos(angle) * LAKE_RX, cy + Math.sin(angle) * LAKE_RY, p.id, HOME_START, 'base', p.id))
    items.forEach(function (it) {
      const b = angle + it.da * slice
      towers.push(makeTower(cx + Math.cos(b) * LAKE_RX * it.r, cy + Math.sin(b) * LAKE_RY * it.r, -1, it.n, it.kind, -1))
    })
  })
  return towers
}

function makeStats() {
  return { caps: 0, kingCaps: 0, clash: 0, lost: 0, sent: 0, combo: 0, comboT: 0, best: 0, phoenix: 0, peak: 1, rage: false }
}

function initState(a) {
  const rule = a.opt.rule === 'hasard' ? a.pick(RULES) : a.opt.rule
  const map = a.opt.map === 'hasard' ? a.pick(MAP_NAMES) : a.opt.map
  const towers = buildTowers(a, map, rule, a.rand() * Math.PI * 2)
  return {
    towers: towers,
    dots: [],
    streams: [],
    cur: a.players.map(function (p) {
      const home = towers.find(function (t) {
        return t.home === p.id
      })
      return { x: home.x, y: home.y, sel: -1, denyT: 0, okT: 0, back: false, backT: 0 }
    }),
    st: a.players.map(makeStats),
    rule: rule,
    map: map,
    nextGong: GONG_SECONDS,
    final: false,
    last10: false,
    lastTick: -1,
    lastAnn: -10,
    sfxFrames: [],
    leader: -1,
    nextAward: 0,
    told: false,
  }
}

function towerCount(s, owner) {
  let n = 0
  s.towers.forEach(function (t) {
    if (t.owner === owner) n++
  })
  return n
}

function kindProd(kind) {
  if (kind === 'gold') return GOLD_PROD
  return kind === 'star' ? STAR_PROD : 1
}

// Production d'une tour tenue : réglage, type, tempête, assaut final, et la rage de qui n'a plus qu'une tour (E6).
function prodRate(s, a, t) {
  if (t.owner < 0) return 0
  let rate = (PROD_BASE + PROD_STEP * a.opt.prod) * kindProd(t.kind)
  if (s.rule === 'tempête') rate *= STORM_PROD
  if (s.final) rate *= FINAL_PROD
  if (s.st[t.owner].rage) rate *= RAGE_PROD
  // La couronne pèse : les tours du meneur produisent moins, le petit peut encore abattre le géant (E6, T5).
  // NOTE 2026-11 : banc de 24 manches de robots, 2 à 6 joueurs : sans elle, le dernier finissait à 38 % des
  // points du premier ; avec elle, à 50 %.
  if (t.owner === s.leader) rate *= LEADER_PROD
  return rate
}

function produce(s, a) {
  s.towers.forEach(function (t) {
    t.guard = Math.max(0, t.guard - a.dt)
    if (t.owner < 0) return
    t.acc += prodRate(s, a, t) * a.dt
    const add = Math.floor(t.acc)
    if (add <= 0) return
    t.acc -= add
    t.n = Math.min(TOWER_CAP, t.n + add)
  })
}

// La tour la plus proche du point, à moins de r pixels, ou -1.
function pickTower(s, x, y, r) {
  let best = -1
  let bestD = r
  s.towers.forEach(function (t, i) {
    const dx = t.x - x
    const dy = t.y - y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d <= bestD) {
      best = i
      bestD = d
    }
  })
  return best
}

function dotSpeed(s, a) {
  const base = DOT_SPEED_BASE + DOT_SPEED_STEP * a.opt.speed
  return Math.min(DOT_SPEED_MAX, base * (s.rule === 'tempête' ? STORM_SPEED : 1))
}

// La moitié de la garnison part en filet : une luciole porte plusieurs gardes au-delà de 24 (I3).
function send(s, a, p, from, to) {
  const src = s.towers[from]
  const amount = Math.floor(src.n / 2)
  if (amount < 1 || s.streams.length >= STREAMS_MAX) return false
  src.n -= amount
  // acc à 1 : la première luciole part au pas même de l'appui (C8).
  s.streams.push({ from: from, to: to, owner: p.id, left: amount, per: Math.max(1, Math.ceil(amount / STREAM_DOTS)), acc: 1 })
  s.st[p.id].sent += amount
  return true
}

function emitStreams(s, a) {
  s.streams.forEach(function (st) {
    st.acc += STREAM_RATE * a.dt
    const src = s.towers[st.from]
    for (let k = 0; k < 4 && st.acc >= 1 && st.left > 0 && s.dots.length < DOTS_MAX; k++) {
      const v = Math.min(st.per, st.left)
      s.dots.push({ x: src.x, y: src.y, to: st.to, owner: st.owner, v: v })
      st.left -= v
      st.acc -= 1
    }
    st.acc = Math.min(st.acc, 2)
  })
  s.streams = s.streams.filter(function (st) {
    return st.left > 0
  })
}

// Deux lucioles ennemies qui se croisent s'annulent garde contre garde. Grille de cases refaite à chaque pas,
// dans une variable locale : jamais dans s (I3), et 400 lucioles se comparent sans double boucle complète (I1).
function clashDots(s, a) {
  const grid = {}
  s.dots.forEach(function (d, i) {
    const key = Math.floor(d.y / GRID_CELL) * 64 + Math.floor(d.x / GRID_CELL)
    if (!grid[key]) grid[key] = []
    grid[key].push(i)
  })
  let bursts = 0
  s.dots.forEach(function (d, i) {
    const gx = Math.floor(d.x / GRID_CELL)
    const gy = Math.floor(d.y / GRID_CELL)
    for (let oy = -1; oy <= 1 && d.v > 0; oy++) {
      for (let ox = -1; ox <= 1 && d.v > 0; ox++) {
        const cell = grid[(gy + oy) * 64 + gx + ox]
        if (!cell) continue
        cell.forEach(function (j) {
          const e = s.dots[j]
          if (j <= i || e.v <= 0 || d.v <= 0 || e.owner === d.owner) return
          if (Math.abs(e.x - d.x) > DOT_HIT || Math.abs(e.y - d.y) > DOT_HIT) return
          const m = Math.min(d.v, e.v)
          d.v -= m
          e.v -= m
          s.st[d.owner].clash += m
          s.st[e.owner].clash += m
          if (bursts < 3) a.burst((d.x + e.x) / 2, (d.y + e.y) / 2, 'white', BURST_CLASH)
          bursts++
        })
      }
    }
  })
  if (bursts > 0) playSfx(s, a, 'hit')
  s.dots = s.dots.filter(function (d) {
    return d.v > 0
  })
}

function computeLeader(s, a) {
  let best = -1
  let bestScore = 0
  let tie = false
  a.players.forEach(function (p) {
    const sc = a.score(p)
    if (sc > bestScore) {
      best = p.id
      bestScore = sc
      tie = false
    } else if (sc === bestScore && sc > 0) {
      tie = true
    }
  })
  return tie ? -1 : best
}

function capture(s, a, ti, by, rest) {
  const t = s.towers[ti]
  const prev = t.owner
  const onKing = prev >= 0 && prev === s.leader
  const pts = (onKing ? KING_POINTS : CAPTURE_POINTS) * (s.final ? FINAL_GONG : 1)
  t.owner = by
  t.n = Math.min(TOWER_CAP, rest)
  t.acc = 0
  const st = s.st[by]
  st.caps++
  if (onKing) st.kingCaps++
  // Combo : les prises qui s'enchaînent font monter la note (T7) ; une tour perdue la ramène à 0.
  st.combo = a.t - st.comboT <= COMBO_SECONDS ? st.combo + 1 : 1
  st.comboT = a.t
  st.best = Math.max(st.best, st.combo)
  st.peak = Math.max(st.peak, towerCount(s, by))
  a.addScore(by, pts)
  a.popup(t.x, t.y - TAG_RISE, '+' + pts, a.players[by].color)
  a.burst(t.x, t.y, a.players[by].color, BURST_CAPTURE)
  a.rumble(by, RUMBLE_CAPTURE_MS)
  playSfx(s, a, 'coin', st.combo - 1)
  if (prev >= 0) {
    s.st[prev].lost++
    s.st[prev].combo = 0
    a.rumble(prev, RUMBLE_LOST_MS)
    if (s.cur[prev].sel === ti) s.cur[prev].sel = -1
  }
  if (onKing && t.home === prev) {
    a.shake(SHAKE_KING, SHAKE_KING_SECONDS)
    announce(s, a, 'LE ROI TOMBE', 'white', t.x, t.y)
  } else if (st.combo === RAFALE_AT) {
    announce(s, a, 'RAFALE X5', a.players[by].color, t.x, t.y)
  }
}

// Une luciole arrivée renforce sa tour ou use la garnison adverse ; sous zéro, la tour change de couleur.
function arrive(s, a, d) {
  const t = s.towers[d.to]
  if (t.owner === d.owner) {
    t.n = Math.min(TOWER_CAP, t.n + d.v)
    return
  }
  // Tour rendue à un joueur revenu en jeu : protégée 1,5 s (E8), les lucioles s'y éteignent.
  if (t.guard > 0) return
  t.n -= d.v
  if (t.n < 0) capture(s, a, d.to, d.owner, -t.n)
}

function moveDots(s, a) {
  const step = dotSpeed(s, a) * a.dt
  s.dots.forEach(function (d) {
    const t = s.towers[d.to]
    const dx = t.x - d.x
    const dy = t.y - d.y
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist <= step + 1) {
      arrive(s, a, d)
      d.v = 0
    } else {
      d.x += (dx / dist) * step
      d.y += (dy / dist) * step
    }
  })
  s.dots = s.dots.filter(function (d) {
    return d.v > 0
  })
}

function deny(s, a, c) {
  c.denyT = DENY_SECONDS
  playSfx(s, a, 'blip')
}

// A : choisir une de ses tours, puis envoyer la moitié vers toute autre tour ; le choix reste (C4 : un seul rôle).
function press(s, a, p, c) {
  const ti = pickTower(s, c.x, c.y, PICK_R)
  if (c.back) {
    // Plus aucune tour grise : l'appui rend aussitôt la tour que le jeu aurait choisie au bout de 5 s (T11).
    const gray = weakest(s, function (t) { return t.owner < 0 }) >= 0
    const auto = gray ? -1 : rebirthTower(s, p)
    if (ti >= 0 && s.towers[ti].owner < 0) rebirth(s, a, p, ti)
    else if (auto >= 0) rebirth(s, a, p, auto)
    else deny(s, a, c)
    return
  }
  if (c.sel >= 0 && s.towers[c.sel].owner !== p.id) c.sel = -1
  if (ti < 0) {
    c.sel = -1
    deny(s, a, c)
  } else if (c.sel < 0) {
    if (s.towers[ti].owner !== p.id) return deny(s, a, c)
    c.sel = ti
    c.okT = DENY_SECONDS
    playSfx(s, a, 'blip')
  } else if (ti === c.sel) {
    c.sel = -1
    c.okT = DENY_SECONDS
    playSfx(s, a, 'blip')
  } else if (send(s, a, p, c.sel, ti)) {
    c.okT = DENY_SECONDS
    playSfx(s, a, 'shoot')
  } else {
    deny(s, a, c)
  }
}

function stepCursor(s, a, p) {
  const c = s.cur[p.id]
  c.denyT = Math.max(0, c.denyT - a.dt)
  c.okT = Math.max(0, c.okT - a.dt)
  if (!a.connected(p)) return
  const stick = readStick(a, p)
  if (stick.norm > 0) {
    c.x += stick.x * CURSOR_SPEED * a.dt
    c.y += stick.y * CURSOR_SPEED * a.dt
  } else {
    // Stick lâché : le curseur glisse sur la tour la plus proche, l'appui tombe juste malgré la latence (C11).
    const ti = pickTower(s, c.x, c.y, MAGNET_R)
    if (ti >= 0) {
      const k = Math.min(1, MAGNET_PULL * a.dt)
      c.x += (s.towers[ti].x - c.x) * k
      c.y += (s.towers[ti].y - c.y) * k
    }
  }
  c.x = a.clamp(c.x, EDGE + 2, a.W - EDGE - 2)
  c.y = a.clamp(c.y, a.top + EDGE + 2, a.H - EDGE - 2)
  if (a.pressed(p, 'a')) press(s, a, p, c)
}

function inFlight(s, id) {
  return s.dots.some(function (d) { return d.owner === id }) || s.streams.some(function (st) { return st.owner === id })
}

function weakest(s, ok) {
  let best = -1
  s.towers.forEach(function (t, i) {
    if (ok(t) && (best < 0 || t.n < s.towers[best].n)) best = i
  })
  return best
}

// Sans choix au bout de 5 s : la grise la plus faible, sinon la plus faible du meneur (T5), sinon la plus faible.
function rebirthTower(s, p) {
  const gray = weakest(s, function (t) { return t.owner < 0 })
  if (gray >= 0) return gray
  const king = s.leader >= 0 && s.leader !== p.id ? weakest(s, function (t) { return t.owner === s.leader && t.guard <= 0 }) : -1
  if (king >= 0) return king
  // Une tour qu'on vient de rendre reste protégée 1,5 s (E8) : sinon deux joueurs sans tour se la reprendraient
  // à chaque appui. Toutes protégées : -1, l'appui est refusé et le compte à rebours réessaie au pas suivant.
  return weakest(s, function (t) { return t.owner !== p.id && t.guard <= 0 })
}

function rebirth(s, a, p, ti) {
  const t = s.towers[ti]
  const c = s.cur[p.id]
  if (t.owner >= 0) {
    s.st[t.owner].lost++
    if (s.cur[t.owner].sel === ti) s.cur[t.owner].sel = -1
  }
  t.owner = p.id
  t.n = BACK_GUARDS
  t.acc = 0
  t.guard = GUARD_SECONDS
  c.back = false
  c.sel = -1
  // Le curseur saute sur la tour rendue, habillé d'une gerbe (F11).
  c.x = t.x
  c.y = t.y
  s.st[p.id].phoenix++
  a.burst(t.x, t.y, p.color, BURST_BACK)
  a.popup(t.x, t.y - TAG_RISE, 'RETOUR', p.color)
  playSfx(s, a, 'power')
}

function updatePlayerState(s, a, p) {
  const c = s.cur[p.id]
  const st = s.st[p.id]
  const held = towerCount(s, p.id)
  // La rage aide qui est resté ou retombé à une seule tour, pas l'ouverture où chacun n'en a qu'une : sans ce
  // délai, tout le monde s'affichait RAGE à la première seconde et produisait une fois et demie plus (E6).
  const rage = held === 1 && a.t >= RAGE_FROM
  if (rage && !st.rage) {
    const t = s.towers[weakest(s, function (q) { return q.owner === p.id })]
    a.popup(t.x, t.y - TAG_RISE, 'RAGE', p.color)
  }
  st.rage = rage
  if (held > 0) c.back = false
  if (!a.connected(p)) return
  if (held === 0 && !c.back && !inFlight(s, p.id)) {
    c.back = true
    c.backT = BACK_SECONDS
    c.sel = -1
    a.tell(p, 'CHOISIS UNE TOUR')
  }
  if (!c.back) return
  c.backT -= a.dt
  if (c.backT <= 0) {
    const ti = rebirthTower(s, p)
    if (ti >= 0) rebirth(s, a, p, ti)
  }
}

function gongPoints(s, id) {
  let pts = 0
  s.towers.forEach(function (t) {
    if (t.owner === id) pts += t.kind === 'gold' ? GOLD_POINTS : 1
  })
  return pts * (s.final ? FINAL_GONG : 1)
}

function updatePhases(s, a) {
  if (!s.told) {
    s.told = true
    a.players.forEach(function (p) {
      a.tell(p, 'A = CHOISIR, ENVOYER')
    })
    announce(s, a, RULE_TEXT[s.rule], 'white')
  }
  if (a.t >= s.nextGong) {
    s.nextGong += GONG_SECONDS
    a.players.forEach(function (p) {
      const pts = gongPoints(s, p.id)
      if (pts > 0) a.addScore(p, pts)
    })
  }
  if (!s.final && progress(a) >= FINAL_FROM) {
    s.final = true
    playSfx(s, a, 'power')
    announce(s, a, 'ASSAUT FINAL', 'white')
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= LAST_SECONDS && second !== s.lastTick) {
    s.lastTick = second
    if (!s.last10) announce(s, a, '10 SECONDES', 'red')
    s.last10 = true
    playSfx(s, a, 'blip', LAST_SECONDS - second)
  }
  a.intensity(0.3 + 0.7 * progress(a))
}

// Ordre d'attribution : chaque titre va au meilleur encore sans titre ; qui reste repart GARDE FIDÈLE (E15, T9).
const AWARD_TITLES = ['CONQUÉRANT', 'TUEUR DE ROI', 'CASSE-FLOTS', 'ROI DU COMBO', 'INÉBRANLABLE', 'PHÉNIX', 'BÂTISSEUR', 'PACIFISTE']
const AWARD_FALLBACK = 'GARDE FIDÈLE'
const AWARD_INVERT = 100000
// Un titre dit ce qu'a fait le joueur (T9) : sous son seuil il ne se donne pas, même au dernier sans titre.
// Sans ces seuils, INÉBRANLABLE allait à qui avait perdu dix tours et PACIFISTE à qui en avait envoyé cent.
const BUILDER_MIN = 3
const PACIFIST_MAX = 20

function awardValue(st, k) {
  const steady = st.lost === 0 ? st.peak : 0
  const builder = st.peak >= BUILDER_MIN ? st.peak : 0
  const calm = st.sent <= PACIFIST_MAX ? AWARD_INVERT - st.sent : 0
  return [st.caps, st.kingCaps, st.clash, st.best >= 2 ? st.best : 0, steady, st.phoenix, builder, calm][k]
}

function giveAwards(s, a) {
  if (a.frame < s.nextAward) return
  s.nextAward = a.frame + AWARD_EVERY
  const titles = a.players.map(function () { return '' })
  for (let k = 0; k < AWARD_TITLES.length; k++) {
    let best = -1
    let bestV = 0
    a.players.forEach(function (p) {
      const v = awardValue(s.st[p.id], k)
      if (titles[p.id] === '' && v > bestV) {
        best = p.id
        bestV = v
      }
    })
    if (best >= 0) titles[best] = AWARD_TITLES[k]
  }
  a.players.forEach(function (p) {
    a.award(p, titles[p.id] || AWARD_FALLBACK)
  })
}

function updateRound(s, a) {
  updatePhases(s, a)
  s.leader = computeLeader(s, a)
  produce(s, a)
  a.players.forEach(function (p) {
    stepCursor(s, a, p)
  })
  emitStreams(s, a)
  moveDots(s, a)
  clashDots(s, a)
  a.players.forEach(function (p) {
    updatePlayerState(s, a, p)
  })
  giveAwards(s, a)
}

// Dessin : eau sombre, rides bleues, berge en panneau ; le pourtour pulse en rouge à 2 Hz sur la fin (D7, F14).
function drawLake(s, g, a) {
  const cx = Math.round(lakeX(a))
  const cy = Math.round(lakeY(a))
  g.rect(0, a.top, a.W, a.H - a.top, 'panel')
  g.poly(lakePoints(a, cx, cy, LAKE_RX + 18, LAKE_RY + 14), 'bg')
  g.alpha(RIPPLE_ALPHA)
  for (let k = 1; k <= 3; k++) {
    const w = Math.round((LAKE_RX * k) / 3)
    const y = cy + Math.round(((k * 2 - 4) * LAKE_RY) / 5)
    g.line(cx - w / 2, y + (Math.floor(a.t + k) % 2), cx + w / 2, y + (Math.floor(a.t + k) % 2), 'blue')
  }
  g.alpha(1)
  if (s.last10 && Math.floor(a.t * EDGE_BLINK_RATE) % 2 === 0) {
    g.frame(EDGE, a.top + EDGE, a.W - EDGE * 2, a.H - a.top - EDGE * 2, 'red')
    g.frame(EDGE + 1, a.top + EDGE + 1, a.W - EDGE * 2 - 2, a.H - a.top - EDGE * 2 - 2, 'red')
  }
  // Le nom choisi par l'organisateur s'écrit tel quel sur la berge haute (J3, J4).
  const banner = String(a.opt.banner)
  if (banner.length > 0) g.text(banner, cx, a.top + BANNER_TOP, 'blue', { align: 'center' })
}

const LAKE_SIDES = 24

function lakePoints(a, cx, cy, rx, ry) {
  const pts = []
  for (let k = 0; k < LAKE_SIDES; k++) {
    const ang = (k * Math.PI * 2) / LAKE_SIDES
    pts.push([Math.round(cx + Math.cos(ang) * rx), Math.round(a.clamp(cy + Math.sin(ang) * ry, a.top + 1, a.H - 1))])
  }
  return pts
}

const LANTERN = ['...w...', '..###..', '.#####.', '.#w#w#.', '.#####.', '.#w#w#.', '.#####.', '..###..', '.sssss.']
const STAR = ['..w..', '.www.', 'wwwww', '.www.', '.w.w.']
const CROWN = ['w.w.w', 'wwwww']
const NUMBER_DROP = 7
const MARK_RISE = 12

function towerColor(s, a, t) {
  return t.owner >= 0 ? a.players[t.owner].color : 'gray'
}

function drawTower(s, g, a, t, i) {
  const x = Math.round(t.x)
  const y = Math.round(t.y)
  g.circle(x, y + 2, ISLAND_R, 'panel')
  if (t.kind === 'gold') {
    g.glow(true)
    g.ring(x, y + 2, ISLAND_R + 2, 'white')
    g.glow(false)
  }
  const hidden = t.guard > 0 && Math.floor(t.guard / BLINK_SECONDS) % 2 === 0
  if (t.guard > 0) g.ring(x, y + 2, ISLAND_R + 1, towerColor(s, a, t))
  // Au gong, chaque tour tenue s'entoure de la couleur de son gardien : on voit d'où viennent les points (F12, E2).
  if (t.owner >= 0 && a.t - (s.nextGong - GONG_SECONDS) < GONG_FLASH) g.ring(x, y + 2, ISLAND_R + 2, towerColor(s, a, t))
  if (!hidden) {
    g.alpha(SHADOW_ALPHA)
    g.rect(x - 3, y + 4, 7, 2, 'black')
    g.alpha(1)
    g.sprite(LANTERN, x - 3, y - 5, { color: towerColor(s, a, t) })
  }
  // L'étoile et l'or se lisent à leur marque blanche, la couronne désigne le meneur (Q2 : jamais une teinte seule).
  // Toute tour du meneur porte la couronne, au-dessus de l'étoile s'il y en a une : c'est elle qui vaut plus.
  if (t.kind !== 'base') g.sprite(STAR, x - 2, y - MARK_RISE, {})
  if (t.owner >= 0 && t.owner === s.leader) g.sprite(CROWN, x - 2, y - MARK_RISE + (t.kind === 'base' ? 2 : -3), {})
  g.text(String(t.n), x, y + NUMBER_DROP, t.owner >= 0 ? towerColor(s, a, t) : 'white', { align: 'center' })
}

function drawDots(s, g, a) {
  s.dots.forEach(function (d) {
    const big = d.v > 1 ? 3 : 2
    g.rect(Math.round(d.x) - 1, Math.round(d.y) - 1, big, big, a.players[d.owner].color)
  })
}

function drawSelections(s, g, a) {
  a.players.forEach(function (p) {
    const c = s.cur[p.id]
    if (c.sel < 0 || s.towers[c.sel].owner !== p.id) return
    const t = s.towers[c.sel]
    const pulse = Math.floor(a.t * PULSE_RATE) % 2
    g.ring(Math.round(t.x), Math.round(t.y + 2), ISLAND_R + 3 + pulse, p.color)
    g.alpha(0.5)
    g.line(Math.round(t.x), Math.round(t.y), Math.round(c.x), Math.round(c.y), p.color)
    g.alpha(1)
  })
}

function drawCursor(s, g, a, p) {
  const c = s.cur[p.id]
  const x = Math.round(c.x)
  const y = Math.round(c.y)
  g.alpha(a.connected(p) ? 1 : 0.35)
  g.ring(x, y, 5, p.color)
  g.rect(x - 8, y, 4, 1, p.color)
  g.rect(x + 5, y, 4, 1, p.color)
  g.rect(x, y - 8, 1, 4, p.color)
  g.rect(x, y + 5, 1, 4, p.color)
  g.alpha(1)
  // Appui refusé : anneau blanc ; appui pris : anneau à la couleur du joueur (C8).
  if (c.denyT > 0) g.ring(x, y, 8, 'white')
  else if (c.okT > 0) g.ring(x, y, 7, p.color)
  if (c.back) g.text('CHOISIS', a.clamp(x, 24, a.W - 24), Math.min(y + 10, a.H - 10), p.color, { align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawLake(s, g, a)
  s.towers.forEach(function (t, i) {
    drawTower(s, g, a, t, i)
  })
  drawDots(s, g, a)
  drawSelections(s, g, a)
  a.players.forEach(function (p) {
    drawCursor(s, g, a, p)
  })
  drawTags(s, g, a)
}

// Pseudo : 8 lettres au plus, 6 pixels chacune ; places essayées autour du curseur, au-dessus d'abord.
const TAG_CHARS = 8
const CHAR_PX = 6
const TAG_ROW = 9
const TAG_SLOTS = [-TAG_RISE - 2, TAG_RISE + 8, -TAG_RISE - 11, TAG_RISE + 17]

// Le pseudo suit chaque curseur toute la manche (B6). Deux curseurs sur la même tour : le second pseudo passe
// dessous, puis plus haut, au lieu de recouvrir le premier et de rendre les deux illisibles.
function drawTags(s, g, a) {
  const placed = []
  a.players.forEach(function (p) {
    const c = s.cur[p.id]
    const x = Math.round(c.x)
    const w = Math.min(TAG_CHARS, p.name.length) * CHAR_PX
    let spot = null
    TAG_SLOTS.forEach(function (dy) {
      const y = a.clamp(Math.round(c.y) + dy, a.top + 5, a.H - 5)
      const free = placed.every(function (q) {
        return Math.abs(q.x - x) * 2 >= q.w + w + 2 || Math.abs(q.y - y) >= TAG_ROW
      })
      if (spot === null && free) spot = { x: x, y: y, w: w }
    })
    if (spot === null) spot = { x: x, y: a.clamp(Math.round(c.y) + TAG_SLOTS[0], a.top + 5, a.H - 5), w: w }
    placed.push(spot)
    g.tag(p, spot.x, spot.y)
  })
}

function botAim(c, t, press) {
  const dx = t.x - c.x
  const dy = t.y - c.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d <= BOT_AIM_PX) return { x: 0, y: 0, a: press }
  return { x: dx / d, y: dy / d, a: false }
}

// Lucioles ennemies en route vers chaque tour : relevé local, le robot ne touche pas à s.
function incoming(s, id) {
  const sums = s.towers.map(function () { return 0 })
  s.dots.forEach(function (d) {
    if (d.owner !== id) sums[d.to] += d.v
  })
  return sums
}

// Défense d'abord : la tour qui va tomber reçoit des renforts de la plus garnie des autres.
function botPlan(s, p, a) {
  const style = p.id % 3
  const threat = incoming(s, p.id)
  let source = -1
  s.towers.forEach(function (t, i) {
    if (t.owner === p.id && t.n >= BOT_MIN_SOURCE && (source < 0 || t.n > s.towers[source].n)) source = i
  })
  if (source < 0) return null
  const src = s.towers[source]
  let danger = -1
  s.towers.forEach(function (t, i) {
    if (t.owner === p.id && i !== source && threat[i] > t.n) danger = i
  })
  if (danger >= 0) return { source: source, target: danger }
  let target = -1
  let bestScore = 0
  s.towers.forEach(function (t, i) {
    if (t.owner === p.id) return
    const need = t.n + 1
    // Chacun ne vise que ce qu'il peut prendre (le fonceur avec ses trois quarts) : sinon ses gardes s'usent pour
    // rien et les robots fonceur et chasseur finissaient loin derrière le prudent, à cinq fois moins de points.
    const force = style === 1 ? Math.floor((src.n * 3) / 4) : Math.floor(src.n / 2)
    if (force < need + (style === 0 ? 2 : 1)) return
    let value = t.kind === 'gold' ? GOLD_POINTS : t.kind === 'star' ? STAR_PROD : 1
    if (t.owner >= 0 && t.owner === s.leader) value += style === 2 ? 2 : 1
    const score = value / (need + a.dist(src.x, src.y, t.x, t.y) / BOT_DIST_COST)
    if (score > bestScore) {
      bestScore = score
      target = i
    }
  })
  return target < 0 ? null : { source: source, target: target }
}

// Un appui franc toutes les 20 images au plus ; le fonceur (p.id % 3 = 1) double son envoi : les trois quarts.
function botInput(s, p, a) {
  const c = s.cur[p.id]
  const gate = (a.frame + p.id * 7) % BOT_PRESS_FRAMES === 0
  if (c.back) {
    const gray = weakest(s, function (t) { return t.owner < 0 })
    return gray < 0 ? { x: 0, y: 0, a: gate } : botAim(c, s.towers[gray], gate)
  }
  const plan = botPlan(s, p, a)
  if (plan === null) return { x: 0, y: 0, a: false }
  if (c.sel >= 0 && c.sel !== plan.source && s.towers[c.sel].owner === p.id) return botAim(c, s.towers[c.sel], gate)
  if (c.sel !== plan.source) return botAim(c, s.towers[plan.source], gate)
  const think = BOT_THINK_BASE + BOT_THINK_STEP * (p.id % 5)
  const presses = p.id % 3 === 1 ? 2 : 1
  const sendSlot = (a.frame + p.id * 13) % think < BOT_PRESS_FRAMES * presses
  return botAim(c, s.towers[plan.target], gate && sendSlot)
}

Arcadian.game({
  title: 'Tours de Garde',
  tagline: 'Envoie tes lucioles allumer les tours de tes amis',
  players: { min: 2, max: 6 },
  controls: 'stick+a',
  duration: 120,
  genre: ['strategie', 'arene'],
  tags: ['tours', 'lanternes', 'lucioles', 'conquete'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'epique',
  howto: {
    aim: 'Tiens le plus de tours, le plus longtemps possible',
    pad: { stick: 'Viser une tour', a: 'Choisir puis envoyer' },
    tips: ['Appuie deux fois : tu envoies les trois quarts', 'Prends une tour au meneur : elle vaut plus'],
  },
  options: {
    prod: { label: 'Production', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
    speed: { label: 'Vitesse lucioles', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    rule: { label: 'Règle du jour', type: 'choice', choices: ['hasard', 'classique', 'tour d’or', 'tempête'], default: 'hasard' },
    map: { label: 'Carte', type: 'choice', choices: ['hasard', 'couronne', 'deux rives', 'croix', 'archipel'], default: 'hasard' },
    banner: { label: 'Nom du lac', type: 'text', max: 16, default: 'LUCIOLE' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
