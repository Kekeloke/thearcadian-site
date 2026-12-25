// Rôle : jeu officiel « Stop ou Fonce », trois courses aller-retour sur des chaînes d'usine : maintenir fait foncer, lâcher arrête net devant les machines.
// Contrat : sdk/SPEC.md, règles A à L, P (format adventure, goal versus), Q (style, musique), §18 (howto), §19 (a.announce, a.award, a.sfx avec step).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; draw et bot ne modifient rien ;
// le hasard passe par a.rand() seulement ; chaque robot porte le pseudo de son joueur, dans son couloir (B6).
// Testé par : node sdk/validator/cli.js sdk/games/stop-ou-fonce.js, puis node scripts/make-shots.js stop-ou-fonce.

// Piste : un couloir par joueur, empilés ; on va de gauche à droite, on pointe au bout, puis on revient (progression 0 à 2 L).
const TRACK_X0 = 16
const TRACK_X1 = 304
const TRACK_LEN = 288
const BODY_W = 8
const BODY_H = 10
const FIELD_TOP = 15
const FIELD_H = 163
const LANE_MIN = 18
const LANE_MAX = 40

// Vitesses en px/s (D10) : une course sans arrêt dure 13 s ; avec les arrêts et les chutes, de 20 à 45 s (P4).
const RUN_SPEED = 44
const TURBO_SCALE = 1.3
// Sol glissant : un lâcher fait encore glisser 10 px (44² / (2 × 10)), il faut lâcher plus tôt.
const SLIDE_DECEL = 97
const WIND_PUSH = 45

// Machines : repos, alerte orange de 0,6 s (E11), coup rouge. Le repos dure 0,7 s au moins (C11 : 150 ms se tolèrent).
const WARN_SECONDS = 0.6
const IDLE_MIN = 0.7
const IDLE_LOW = 0.9
const IDLE_HIGH = 1.4
const CADENCE_SCALE = [1.25, 1.12, 1, 0.9, 0.8]
const CADENCE_VARIANT = 0.7
// La zone qui touche est réduite de 2 px de chaque côté : un frôlement ne compte pas.
const HIT_SHRINK = 2
// Machines espacées de 88 px au plus : une course sûre entre deux arrêts dure moins de 2 s (C12).
const MACHINE_FROM = 76
const MACHINE_TO = 252
const MACHINES_BY_RACE = [3, 4, 5]
const KINDS = ['press', 'arm', 'trap', 'laser', 'wind', 'claw']
const KIND_W = { press: 14, arm: 12, trap: 16, laser: 6, wind: 24, claw: 12 }
const KIND_ACTIVE = { press: 0.8, arm: 0.9, trap: 1.0, laser: 0.9, wind: 1.1, claw: 0.8 }

// Touché : envol en arc, glissade visible jusqu'au dernier drapeau (F11), puis 1,5 s de clignotement (E8).
const HIT_FLY_SECONDS = 0.6
const HIT_HOP = 24
const BACK_SECONDS = 0.5
const INVULN_SECONDS = 1.5

// Course : fin forcée à 55 s ; dès le premier arrivé, 10 s pour les autres (D7), puis on classe à la distance.
const RACE_MAX = 55
const LAST_SECONDS = 10
const DONE_SECONDS = 2.5
const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1]
const FLAG_POINTS = 1
const STAR_POINTS = 2
const FINAL_MULT = 2
// Rattrapage (E6) : à la course suivante, le dernier part 24 px devant, l'avant-dernier 16, le suivant 8.
const BOOST_PX = [24, 16, 8]
const PHOTO_SECONDS = 0.2
const NEAR_PX = 8
const STAR_AFTER = 12
const STARS_MIN = 1
const STARS_MAX = 2

// Variante tirée à chaque course et annoncée au départ (T10) ; la finale compte double (T8).
const VARIANTS = ['normal', 'glisse', 'cadence', 'turbo']
const VARIANT_TEXT = { normal: '', glisse: 'SOL GLISSANT', cadence: 'CADENCE !', turbo: 'TURBO !' }
const MUSIC_BY_RACE = [0.45, 0.7, 1]
// G8 : 3 s au moins entre deux annonces ; une annonce qui attend trop longtemps n'a plus de sens et tombe.
const ANNOUNCE_GAP_FRAMES = 190
const ANNOUNCE_STALE_FRAMES = 300
const ANNOUNCE_QUEUE_MAX = 4
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const COMBO_MAX = 12
const TELL_TEXT = 'MAINTIENS = FONCE'
const TAP_FLASH = 0.15

// Titres de fin (E15, T9) : seuils sous lesquels un titre ne se mérite pas encore.
const STILL_TITLE = 3
const HOLD_TITLE = 1.5
const AWARD_EVERY_FRAMES = 60
const DEFAULT_TITLE = 'BELLE BALADE'

// Les Boulons : petits robots-boîtes de l'usine, à la couleur de leur joueur ; deux pas de jambes.
const ROBOT_A = [
  '...ww...',
  '...#....',
  '.######.',
  '.#w##w#.',
  '.#k##k#.',
  '.######.',
  '.#.##.#.',
  '..####..',
  '..#..#..',
  '.##..##.',
]
const ROBOT_B = [
  '...ww...',
  '...#....',
  '.######.',
  '.#w##w#.',
  '.#k##k#.',
  '.######.',
  '.#.##.#.',
  '..####..',
  '.#....#.',
  '##....##',
]

// Couloirs : hauteur selon l'effectif (B10 : 20 px à huit), bloc centré dans la zone utile ; un robot par couloir (E13).
function laneH(a) {
  return a.clamp(Math.floor(FIELD_H / Math.max(1, a.players.length)), LANE_MIN, LANE_MAX)
}

function laneTop(a, id) {
  const h = laneH(a)
  return FIELD_TOP + Math.floor((FIELD_H - h * a.players.length) / 2) + id * h
}

function floorY(a, id) {
  return laneTop(a, id) + laneH(a) - 2
}

// Centre du robot pour une progression d : à l'aller vers la droite, au retour vers la gauche.
function centerOf(d) {
  return TRACK_X0 + (d > TRACK_LEN ? 2 * TRACK_LEN - d : d)
}

function dirOf(d) {
  return d < TRACK_LEN ? 1 : -1
}

function cycleOf(m) {
  return m.idle + WARN_SECONDS + m.active
}

// État d'une machine à l'instant t de la course : 'idle', 'warn' ou 'hot', avec l'avancement k de 0 à 1 dans cet état.
function machineAt(m, t) {
  const period = cycleOf(m)
  const u = (((t + m.offset) % period) + period) % period
  if (u < m.idle) return { st: 'idle', k: u / m.idle }
  if (u < m.idle + WARN_SECONDS) return { st: 'warn', k: (u - m.idle) / WARN_SECONDS }
  return { st: 'hot', k: (u - m.idle - WARN_SECONDS) / m.active }
}

// Le corps du robot (centre cx) chevauche-t-il la zone qui touche de la machine m ?
function inZone(m, cx) {
  const half = m.w / 2 - HIT_SHRINK
  return cx + BODY_W / 2 > m.x - half && cx - BODY_W / 2 < m.x + half
}

function makeRunner() {
  return {
    d: 0, vel: 0, state: 'run', hitT: 0, fromD: 0, flag: 0, invT: 0, tapT: 0, combo: 0, holdT: 0,
    done: false, raceHits: 0, hits: 0, nears: 0, stillT: 0, bestHold: 0, stars: 0, bestTime: 0,
    firstRank: -1, moved: 0, nearKey: -1, hitBy: '',
  }
}

function initState(a) {
  return {
    runners: a.players.map(makeRunner),
    race: 0, variant: 'normal', phase: 'run', clock: 0, lastT: 0, doneT: 0, lastTick: -1,
    machines: [], flags: [], stars: [], arrivals: [], told: false, lastKind: '',
    announceF: -ANNOUNCE_GAP_FRAMES, queue: [], sfxFrames: [],
  }
}

// k machines parmi les six, jamais deux fois la même de suite, réparties sur la piste ; même machine pour tous (E9).
function buildMachines(s, a, count) {
  const list = []
  const step = (MACHINE_TO - MACHINE_FROM) / Math.max(1, count - 1)
  const scale = CADENCE_SCALE[a.clamp(Math.round(a.opt.cadence), 1, CADENCE_SCALE.length) - 1]
  const rush = s.variant === 'cadence' ? CADENCE_VARIANT : 1
  for (let i = 0; i < count; i++) {
    let kind = a.pick(KINDS)
    for (let guard = 0; guard < 50 && kind === s.lastKind; guard++) kind = a.pick(KINDS)
    s.lastKind = kind
    const idle = Math.max(IDLE_MIN, (IDLE_LOW + a.rand() * (IDLE_HIGH - IDLE_LOW)) * scale * rush)
    const m = { kind: kind, x: Math.round(MACHINE_FROM + i * step), w: KIND_W[kind], idle: idle, active: KIND_ACTIVE[kind], offset: 0 }
    m.offset = a.rand() * cycleOf(m)
    list.push(m)
  }
  return list
}

// Drapeaux entre deux machines, à l'aller puis au retour, et la pointeuse au bout : on repart du dernier franchi.
function buildFlags(machines) {
  const mids = []
  for (let i = 1; i < machines.length; i++) mids.push((machines[i - 1].x + machines[i].x) / 2 - TRACK_X0)
  const back = mids.map(function (f) {
    return 2 * TRACK_LEN - f
  }).reverse()
  return mids.concat([TRACK_LEN], back)
}

// Étoiles juste après une machine (risque contre récompense), à la même abscisse dans tous les couloirs (E9).
function buildStars(s, a) {
  if (!a.opt.etoiles) return []
  const picks = a.shuffle(s.machines.map(function (m, i) {
    return i
  })).slice(0, a.randInt(STARS_MIN, STARS_MAX))
  return picks.map(function (i) {
    const m = s.machines[i]
    return { x: m.x + m.w / 2 + STAR_AFTER, taken: a.players.map(function () { return false }) }
  })
}

// Rattrapage (E6) : les derniers au total partent un peu devant, jamais le meneur ; la première course part alignée (B3).
function boostOf(s, a) {
  const boost = a.players.map(function () { return 0 })
  if (s.race === 0) return boost
  const order = a.players.map(function (p) {
    return p.id
  }).sort(function (i, j) {
    return a.score(i) - a.score(j) || i - j
  })
  const lead = a.score(order[order.length - 1])
  for (let k = 0; k < BOOST_PX.length && k < order.length - 1; k++) {
    if (a.score(order[k]) < lead) boost[order[k]] = BOOST_PX[k]
  }
  return boost
}

// Place au total (0 = en tête) : mesure la remontée entre la première course et la fin (REMONTADA).
function rankOf(a, id) {
  let rank = 0
  a.players.forEach(function (p) {
    if (a.score(p) > a.score(id)) rank += 1
  })
  return rank
}

function resetRunner(r, start) {
  r.d = start
  r.vel = 0
  r.state = 'run'
  r.hitT = 0
  r.fromD = start
  r.flag = start
  r.invT = 0
  r.combo = 0
  r.holdT = 0
  r.done = false
  r.raceHits = 0
  r.nearKey = -1
}

// Une annonce attend son tour : 3 s au moins depuis la précédente (G8) ; trop vieille, elle tombe.
function queueAnnounce(s, a, text, color, delay) {
  if (s.queue.length >= ANNOUNCE_QUEUE_MAX) return
  s.queue.push({ text: text, color: color, since: a.frame, at: a.frame + (delay || 0) })
}

function flushAnnounce(s, a) {
  s.queue = s.queue.filter(function (q) {
    return a.frame - q.since < ANNOUNCE_STALE_FRAMES
  })
  if (s.queue.length === 0 || a.frame < s.queue[0].at || a.frame - s.announceF < ANNOUNCE_GAP_FRAMES) return
  const q = s.queue.shift()
  s.announceF = a.frame
  a.announce(q.text, q.color)
}

// H2 : six sons par seconde au plus ; step monte d'un demi-ton par drapeau de la série (T7, H6).
function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_MAX))
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, TELL_TEXT)
  })
}

function isFinal(s) {
  return s.race === MACHINES_BY_RACE.length - 1
}

// Début de chaque course, la première comprise : machines, drapeaux, étoiles et variante neufs (T10).
function startStage(s, a) {
  const idx = a.clamp(a.stage - 1, 0, MACHINES_BY_RACE.length - 1)
  s.race = idx
  // La première course apprend le geste (P4) : pas de variante.
  s.variant = idx === 0 ? 'normal' : a.pick(VARIANTS)
  s.machines = buildMachines(s, a, MACHINES_BY_RACE[idx])
  s.flags = buildFlags(s.machines)
  s.stars = buildStars(s, a)
  s.phase = 'run'
  s.clock = 0
  s.lastT = 0
  s.doneT = 0
  s.lastTick = -1
  s.arrivals = []
  s.told = false
  const boost = boostOf(s, a)
  a.players.forEach(function (p) {
    const r = s.runners[p.id]
    if (idx === 1) r.firstRank = rankOf(a, p.id)
    resetRunner(r, boost[p.id])
  })
  a.intensity(MUSIC_BY_RACE[idx])
  if (isFinal(s)) queueAnnounce(s, a, 'FINALE X2', 'yellow')
  if (VARIANT_TEXT[s.variant] !== '') queueAnnounce(s, a, VARIANT_TEXT[s.variant], 'orange')
}

const STAR_R = 3
// L'annonce du premier arrivé attend 0,25 s : une arrivée serrée la remplace par PHOTO-FINISH.
const FIRST_DELAY_FRAMES = 15

// Arrêt pile devant une machine en alerte ou en coup, dans son sens de course (titre ROI DU STOP). Compté une fois
// par machine et par sens : un joueur qui martèle devant la même machine n'enchaîne pas les arrêts (L2).
function nearMachine(s, r) {
  const cx = centerOf(r.d)
  const dir = dirOf(r.d)
  for (let i = 0; i < s.machines.length; i++) {
    const m = s.machines[i]
    const gap = dir > 0 ? m.x - m.w / 2 - (cx + BODY_W / 2) : cx - BODY_W / 2 - (m.x + m.w / 2)
    const key = i * 2 + (dir > 0 ? 0 : 1)
    if (gap >= -HIT_SHRINK && gap <= NEAR_PX && machineAt(m, s.clock).st !== 'idle' && key !== r.nearKey) {
      r.nearKey = key
      return true
    }
  }
  return false
}

function hotMachine(s, cx, wind) {
  return s.machines.some(function (m) {
    return (m.kind === 'wind') === wind && inZone(m, cx) && machineAt(m, s.clock).st === 'hot'
  })
}

function crossFlags(s, a, p, r, before) {
  s.flags.forEach(function (f) {
    if (before >= f || r.d < f) return
    r.flag = f
    r.combo = Math.min(COMBO_MAX, r.combo + 1)
    a.addScore(p, FLAG_POINTS)
    const x = centerOf(f)
    a.popup(x, floorY(a, p.id) - BODY_H - 4, '+' + FLAG_POINTS, p.color)
    a.burst(x, floorY(a, p.id) - BODY_H / 2, 'white', f === TRACK_LEN ? 12 : 6)
    playSfx(s, a, 'coin', r.combo - 1)
  })
}

function grabStars(s, a, p, r) {
  const cx = centerOf(r.d)
  s.stars.forEach(function (st) {
    if (st.taken[p.id] || Math.abs(st.x - cx) > BODY_W / 2 + STAR_R) return
    st.taken[p.id] = true
    r.stars += 1
    a.addScore(p, STAR_POINTS)
    a.popup(st.x, floorY(a, p.id) - BODY_H - 4, '+' + STAR_POINTS, 'yellow')
    a.burst(st.x, floorY(a, p.id) - BODY_H / 2, 'yellow', 10)
    playSfx(s, a, 'power')
  })
}

// Touché : la série retombe à 0, le robot s'envole ; il ne perd aucun point, seulement du temps.
function hitRunner(s, a, p, r) {
  const cx = centerOf(r.d)
  const by = s.machines.filter(function (m) {
    return m.kind !== 'wind' && inZone(m, cx) && machineAt(m, s.clock).st === 'hot'
  })
  r.hitBy = by.length > 0 ? by[0].kind : ''
  r.state = 'hit'
  r.hitT = 0
  r.fromD = r.d
  r.vel = 0
  r.holdT = 0
  r.combo = 0
  r.hits += 1
  r.raceHits += 1
  a.burst(centerOf(r.d), floorY(a, p.id) - BODY_H / 2, 'red', 14)
  a.shake(3, 0.2)
  a.rumble(p, 200)
  playSfx(s, a, 'hit')
}

// Envol puis glissade visible jusqu'au dernier drapeau (F11), puis clignotement invulnérable (E8, P5 : moins de 3 s).
function recoverRunner(a, r) {
  r.hitT += a.dt
  if (r.state === 'hit') {
    if (r.hitT < HIT_FLY_SECONDS) return
    r.state = 'back'
    r.hitT = 0
    return
  }
  const k = Math.min(1, r.hitT / BACK_SECONDS)
  r.d = a.lerp(r.fromD, r.flag, k)
  if (k < 1) return
  r.state = 'run'
  r.d = r.flag
  r.invT = INVULN_SECONDS
}

function finishRunner(s, a, p, r) {
  r.d = 2 * TRACK_LEN
  r.done = true
  r.vel = 0
  r.bestTime = r.bestTime === 0 ? s.clock : Math.min(r.bestTime, s.clock)
  const prev = s.arrivals.length > 0 ? s.arrivals[s.arrivals.length - 1] : null
  s.arrivals.push({ id: p.id, t: s.clock })
  a.burst(centerOf(r.d), floorY(a, p.id) - BODY_H / 2, p.color, 16)
  playSfx(s, a, 'power')
  if (s.arrivals.length === 1) {
    // Compte déjà lancé par la fin forcée (tickLast) : il garde son terme et n'est pas annoncé deux fois.
    if (s.lastTick < 0) queueAnnounce(s, a, '10 SECONDES !', 'orange', FIRST_DELAY_FRAMES)
    s.lastT = Math.min(LAST_SECONDS, RACE_MAX - s.clock)
    if (r.raceHits === 0) queueAnnounce(s, a, 'SANS FAUTE !', 'yellow')
  } else if (s.arrivals.length === 2 && prev !== null && s.clock - prev.t <= PHOTO_SECONDS) {
    // Tout ce qui est en file n'a pas encore été montré : l'arrivée serrée passe devant.
    s.queue = s.queue.filter(function (q) {
      return q.text !== '10 SECONDES !'
    })
    s.queue.unshift({ text: 'PHOTO-FINISH', color: 'white', since: a.frame, at: a.frame })
  }
}

// Maintenir = foncer, lâcher = arrêt net (glissade de 10 px sur sol glissant) ; C9 : pleine vitesse dès le premier pas.
function runRunner(s, a, p, r, hold) {
  const speed = RUN_SPEED * (s.variant === 'turbo' ? TURBO_SCALE : 1)
  if (hold) r.vel = speed
  else if (s.variant === 'glisse') r.vel = Math.max(0, r.vel - SLIDE_DECEL * a.dt)
  else r.vel = 0
  r.holdT = hold ? r.holdT + a.dt : 0
  r.bestHold = Math.max(r.bestHold, r.holdT)
  if (r.vel === 0) r.stillT += a.dt
  const before = r.d
  let next = Math.min(2 * TRACK_LEN, r.d + r.vel * a.dt)
  // Soufflerie : qui fonce dans la rafale recule, sans jamais repasser derrière son drapeau ; à l'arrêt, on tient.
  if (hold && hotMachine(s, centerOf(r.d), true)) next = Math.max(r.flag, r.d - WIND_PUSH * a.dt)
  r.d = next
  r.moved += Math.abs(next - before)
  crossFlags(s, a, p, r, before)
  grabStars(s, a, p, r)
  if (r.invT <= 0 && hotMachine(s, centerOf(r.d), false)) hitRunner(s, a, p, r)
  else if (r.d >= 2 * TRACK_LEN) finishRunner(s, a, p, r)
}

// C8 : tout appui laisse une trace sous le robot en moins de 100 ms, même pendant un envol ou entre deux courses.
function tapFeedback(s, a) {
  a.players.forEach(function (p) {
    const r = s.runners[p.id]
    r.tapT = Math.max(0, r.tapT - a.dt)
    if (a.connected(p) && a.pressed(p, 'a')) r.tapT = TAP_FLASH
  })
}

// Un joueur parti garde son robot, inerte, dans son couloir : il ne bloque personne (B7).
function stepRunner(s, a, p) {
  const r = s.runners[p.id]
  const live = a.connected(p)
  r.invT = Math.max(0, r.invT - a.dt)
  if (r.done) return
  if (r.state !== 'run') {
    recoverRunner(a, r)
    return
  }
  if (live && a.released(p, 'a') && nearMachine(s, r)) r.nears += 1
  runRunner(s, a, p, r, live && a.input(p).a === true)
}

// Dès le premier arrivé : un bip par seconde pendant les 10 s laissées aux autres (D7). Si personne n'arrive, les
// 10 s avant la fin forcée sont signalées de la même façon : une course ne s'arrête jamais par surprise.
function tickLast(s, a) {
  if (s.arrivals.length === 0) {
    if (s.clock < RACE_MAX - LAST_SECONDS) return
    if (s.lastTick < 0) {
      s.lastT = RACE_MAX - s.clock
      queueAnnounce(s, a, '10 SECONDES !', 'orange')
    }
  }
  s.lastT = Math.max(0, s.lastT - a.dt)
  const second = Math.ceil(s.lastT)
  if (second === s.lastTick) return
  s.lastTick = second
  if (second > 0) playSfx(s, a, 'blip')
}

// Fin de course : temps écoulé, compte des 10 s tombé, ou tous arrivés (les absents ne comptent pas).
function raceOver(s, a) {
  if (s.clock >= RACE_MAX) return true
  if (s.arrivals.length === 0) return false
  if (s.lastT <= 0) return true
  return a.players.every(function (p) {
    return s.runners[p.id].done || !a.connected(p)
  })
}

// Classement : les arrivés dans l'ordre, puis les autres à la distance parcourue ; la finale compte double.
function endRace(s, a) {
  s.phase = 'done'
  s.doneT = DONE_SECONDS
  const done = s.arrivals.map(function (x) {
    return x.id
  })
  const rest = a.players.map(function (p) {
    return p.id
  }).filter(function (id) {
    return done.indexOf(id) < 0
  }).sort(function (i, j) {
    return s.runners[j].d - s.runners[i].d || i - j
  })
  const order = done.concat(rest)
  // Ex aequo (arrivés au même pas, ou arrêtés à la même distance, comme deux robots restés au départ) : même place,
  // mêmes points ; sinon le numéro du joueur départagerait (E9).
  const keys = order.map(function (id, i) {
    return i < done.length ? 'a' + s.arrivals[i].t : 'd' + s.runners[id].d
  })
  const mult = isFinal(s) ? FINAL_MULT : 1
  let place = 0
  order.forEach(function (id, i) {
    if (i > 0 && keys[i] !== keys[i - 1]) place = i
    const pts = PLACE_POINTS[Math.min(place, PLACE_POINTS.length - 1)] * mult
    a.addScore(id, pts)
    a.popup(centerOf(s.runners[id].d), floorY(a, id) - BODY_H - 6, '+' + pts, a.players[id].color)
  })
  playSfx(s, a, 'coin', COMBO_MAX)
  assignAwards(s, a)
}

// Titres de fin (E15, T9) : ce que le joueur a fait pendant la partie, jamais un tirage. Chaque titre, dans cet ordre,
// va au meilleur joueur qui n'en a pas encore ; qui reste sans titre fait une BELLE BALADE : tout le monde en repart avec un.
const TITLES = ['INTOUCHABLE', 'CASSE-COU', 'FUSEE', 'ROI DU STOP', 'CHASSE-ETOILES', 'REMONTADA', 'STATUE DE SEL', 'TETE BRULEE']

// Valeur du joueur id pour un titre (la plus grande gagne), ou null s'il ne le mérite pas encore.
function titleValue(s, a, title, id) {
  const r = s.runners[id]
  if (title === 'INTOUCHABLE') return r.moved >= TRACK_LEN ? -r.hits : null
  if (title === 'CASSE-COU') return r.hits >= 1 ? r.hits : null
  if (title === 'FUSEE') return r.bestTime > 0 ? -r.bestTime : null
  if (title === 'ROI DU STOP') return r.nears >= 1 ? r.nears : null
  if (title === 'CHASSE-ETOILES') return r.stars >= 1 ? r.stars : null
  if (title === 'REMONTADA') {
    const climb = r.firstRank >= 0 ? r.firstRank - rankOf(a, id) : 0
    return climb >= 1 ? climb : null
  }
  if (title === 'STATUE DE SEL') return r.stillT >= STILL_TITLE ? r.stillT : null
  return r.bestHold >= HOLD_TITLE ? r.bestHold : null
}

// Refait à chaque course et chaque seconde : si le temps de la partie tombe en pleine course, les titres sont à jour.
function assignAwards(s, a) {
  const given = a.players.map(function () {
    return ''
  })
  TITLES.forEach(function (title) {
    let best = -1
    let bestValue = 0
    a.players.forEach(function (p) {
      if (given[p.id] !== '') return
      const v = titleValue(s, a, title, p.id)
      if (v === null) return
      if (best < 0 || v > bestValue) {
        best = p.id
        bestValue = v
      }
    })
    if (best >= 0) given[best] = title
  })
  a.players.forEach(function (p) {
    a.award(p, given[p.id] !== '' ? given[p.id] : DEFAULT_TITLE)
  })
}

function updateGame(s, a) {
  tapFeedback(s, a)
  flushAnnounce(s, a)
  if (s.phase === 'done') {
    // Les points de place restent lisibles 2,5 s, puis course suivante (le SDK affiche « NIVEAU 2 / 3 »).
    s.doneT -= a.dt
    if (s.doneT > 0) return
    s.phase = 'next'
    a.nextStage()
    return
  }
  if (s.phase !== 'run') return
  s.clock += a.dt
  tellControls(s, a)
  a.players.forEach(function (p) {
    stepRunner(s, a, p)
  })
  tickLast(s, a)
  if (a.frame % AWARD_EVERY_FRAMES === 0) assignAwards(s, a)
  if (raceOver(s, a)) endRace(s, a)
}

// Dessin : tout tient sur un écran, tout le monde voit tout (pas de monde ni de caméra). Décor gris et panel (F6, B5).
const BELT_STEP = 24
const BELT_SPEED = 20
const SIGN_ALPHA = 0.16
const GHOST_ALPHA = 0.35
const BACK_ALPHA = 0.6
const BLINK_HZ = 8
const FLIP_HZ = 10
const LEG_HZ = 10
const HOT_HZ = 2
const WARN_HZ = 6
const TAG_LIFT = 4
const TAG_MARGIN = 26
const CHECK = 4
const CLOCK_X = 308

// Enseigne de l'usine au fond, à peine visible : l'option « Nom de l'usine » en fait le jeu du lieu (J3).
function drawBackdrop(g, a) {
  g.alpha(SIGN_ALPHA)
  g.text(a.opt.usine, a.W / 2, a.H / 2 - 7, 'white', { size: 2, align: 'center' })
  g.alpha(1)
}

// Tapis roulant : le sol du couloir et des taquets gris qui défilent (sens de course de son robot).
function drawBelt(s, g, a, id) {
  const roof = laneTop(a, id)
  const fy = floorY(a, id)
  g.rect(TRACK_X0 - 6, fy, TRACK_LEN + 12, 2, 'gray')
  g.line(0, roof + laneH(a) - 1, a.W - 1, roof + laneH(a) - 1, 'panel')
  const shift = Math.floor(a.t * BELT_SPEED * dirOf(s.runners[id].d)) % BELT_STEP
  for (let x = TRACK_X0 + ((shift + BELT_STEP) % BELT_STEP); x < TRACK_X1; x += BELT_STEP) g.rect(x, fy + 1, 3, 1, 'panel')
}

// Arrivée à gauche (damier) et pointeuse à droite ; les deux s'allument en orange dans les dernières secondes (D7).
function drawEnds(s, g, a, id) {
  const roof = laneTop(a, id) + 2
  const fy = floorY(a, id)
  const hot = (s.lastT > 0 || a.timeLeft <= LAST_SECONDS) && Math.floor(a.t * HOT_HZ * 2) % 2 === 0
  for (let y = roof; y <= fy - CHECK; y += CHECK) {
    const odd = Math.floor((y - roof) / CHECK) % 2 === 1
    g.rect(TRACK_X0 - 10, y, CHECK, CHECK, odd ? 'panel' : hot ? 'orange' : 'white')
    g.rect(TRACK_X0 - 6, y, CHECK, CHECK, odd ? (hot ? 'orange' : 'white') : 'panel')
  }
  const r = s.runners[id]
  g.rect(CLOCK_X, fy - 12, 8, 12, 'panel')
  g.frame(CLOCK_X, fy - 12, 8, 12, r.d >= TRACK_LEN ? 'gray' : hot ? 'orange' : 'white')
  g.rect(CLOCK_X + 3, fy - 9, 2, 4, r.d >= TRACK_LEN ? 'gray' : 'white')
}

// Drapeaux-poinçons : fanion tourné vers le prochain passage ; vert tant qu'il rapporte un point (F7), gris une fois
// franchi dans les deux sens.
function drawFlags(s, g, a, id) {
  const r = s.runners[id]
  const fy = floorY(a, id)
  const pole = Math.min(12, laneH(a) - 6)
  s.flags.forEach(function (f) {
    if (f >= TRACK_LEN) return
    const x = Math.round(centerOf(f))
    const back = 2 * TRACK_LEN - f
    const color = r.flag >= back || r.done ? 'gray' : 'green'
    const dir = r.flag >= f ? -1 : 1
    g.line(x, fy - 1, x, fy - pole, 'gray')
    g.poly([[x, fy - pole], [x + dir * 5, fy - pole + 2], [x, fy - pole + 4]], color)
  })
  s.stars.forEach(function (st) {
    if (st.taken[id]) return
    const y = fy - BODY_H / 2 - 1
    g.circle(Math.round(st.x), y, STAR_R, 'yellow')
    g.rect(Math.round(st.x) - 1, y - 2, 1, 2, 'white')
  })
}

// F7 : au repos une machine est grise ; en alerte elle clignote orange 0,6 s (E11) ; quand elle frappe, elle est rouge.
function machineColor(a, st) {
  if (st.st === 'hot') return 'red'
  if (st.st === 'warn') return Math.floor(a.t * WARN_HZ) % 2 === 0 ? 'orange' : 'gray'
  return 'gray'
}

// Presse et pince descendent du plafond : en alerte elles s'abaissent un peu, quand elles frappent elles touchent le sol.
function drawDrop(g, m, st, color, roof, fy) {
  const reach = st.st === 'hot' ? fy - 7 : st.st === 'warn' ? roof + 3 : roof + 1
  g.line(m.x, roof, m.x, reach, 'gray')
  if (m.kind === 'press') {
    g.rect(m.x - m.w / 2, reach, m.w, 6, color)
    g.rect(m.x - m.w / 2 + 2, reach + 1, m.w - 4, 1, 'panel')
    return
  }
  g.rect(m.x - 3, reach, 6, 3, color)
  g.rect(m.x - 5, reach + 3, 2, 4, color)
  g.rect(m.x + 3, reach + 3, 2, 4, color)
}

function drawMachine(g, a, id, m, st) {
  const roof = laneTop(a, id) + 1
  const fy = floorY(a, id)
  const color = machineColor(a, st)
  const left = m.x - m.w / 2
  if (m.kind === 'press' || m.kind === 'claw') {
    drawDrop(g, m, st, color, roof, fy)
  } else if (m.kind === 'arm') {
    // Bras : un poteau, et une barre qui balaie le couloir à hauteur de tête.
    g.rect(left - 2, roof, 2, fy - roof, 'gray')
    g.rect(left, fy - 7, st.st === 'hot' ? m.w : 3, 3, color)
  } else if (m.kind === 'trap') {
    // Trappe : la plaque du sol ; ouverte, un trou noir bordé de rouge.
    if (st.st === 'hot') {
      g.rect(left, fy - 1, m.w, 3, 'black')
      g.frame(left, fy - 1, m.w, 3, 'red')
    } else {
      g.rect(left, fy, m.w, 2, color)
    }
  } else if (m.kind === 'laser') {
    // Laser de contrôle : deux émetteurs ; en alerte un pointillé, puis le rideau rouge.
    g.rect(m.x - 2, roof, 4, 2, 'gray')
    g.rect(m.x - 2, fy - 2, 4, 2, 'gray')
    if (st.st === 'hot') g.rect(m.x - 1, roof + 2, 2, fy - roof - 4, 'red')
    else if (st.st === 'warn' && color === 'orange') {
      for (let y = roof + 3; y < fy - 3; y += 4) g.rect(m.x, y, 1, 2, 'orange')
    }
  } else {
    // Soufflerie : une bouche au plafond ; la rafale se voit en traits orange qui filent.
    g.rect(left, roof, m.w, 3, color === 'red' ? 'orange' : color)
    if (st.st === 'hot') {
      const rows = 3
      const gap = Math.max(3, Math.floor((fy - roof - 6) / rows))
      for (let i = 0; i < rows; i++) {
        const off = Math.floor(a.t * 60 + i * 7) % Math.max(1, m.w - 6)
        g.rect(left + off, roof + 5 + i * gap, 6, 1, 'orange')
      }
    }
  }
}

function drawMachines(s, g, a, id) {
  s.machines.forEach(function (m) {
    drawMachine(g, a, id, m, machineAt(m, s.clock))
  })
}

const BLINK_ALPHA = 0.3
// Part de l'envol prise par le grand saut, et hauteur du rebond qui suit (fraction du saut).
const HOP_SPLIT = 0.7
const REBOUND = 0.3

// Touché, le robot s'envole en arc en tournant sur lui-même (T4 : perdre fait rire), sans sortir de la zone utile :
// un grand saut, puis un petit rebond avant de retomber.
function robotY(a, id, r) {
  let y = floorY(a, id) - BODY_H
  const k = Math.min(1, r.hitT / HIT_FLY_SECONDS)
  const hop = k < HOP_SPLIT
    ? HIT_HOP * Math.sin((Math.PI * k) / HOP_SPLIT)
    : HIT_HOP * REBOUND * Math.sin((Math.PI * (k - HOP_SPLIT)) / (1 - HOP_SPLIT))
  if (r.state === 'hit') y -= Math.round(hop)
  return Math.max(FIELD_TOP, y)
}

// Sous la presse, pas d'envol : le robot reste aplati sur le tapis pendant le coup et la glissade, environ une seconde.
function flattened(r) {
  return r.hitBy === 'press' && (r.state === 'hit' || r.state === 'back')
}

function drawFlat(g, a, p, r) {
  const x = Math.round(centerOf(r.d) - BODY_W / 2)
  const fy = floorY(a, p.id)
  g.rect(x - 2, fy - 2, BODY_W + 4, 2, p.color)
  g.rect(x + 1, fy - 2, 1, 1, 'white')
  g.rect(x + BODY_W - 2, fy - 2, 1, 1, 'white')
}

// Clignote après un retour (E8), pâlit pendant la glissade et s'il est parti ; un trait sous lui à chaque appui (C8).
function drawRunner(s, g, a, p) {
  const r = s.runners[p.id]
  const x = Math.round(centerOf(r.d) - BODY_W / 2)
  const y = robotY(a, p.id, r)
  const blink = r.invT > 0 && Math.floor(a.t * BLINK_HZ) % 2 === 1
  g.alpha(!a.connected(p) ? GHOST_ALPHA : r.state === 'back' ? BACK_ALPHA : blink ? BLINK_ALPHA : 1)
  if (flattened(r)) {
    drawFlat(g, a, p, r)
    g.alpha(1)
    if (r.tapT > 0) g.rect(x - 1, floorY(a, p.id) + 1, BODY_W + 2, 1, 'white')
    return
  }
  const moving = r.vel > 0 && r.state === 'run'
  const rows = moving && Math.floor(a.t * LEG_HZ + p.id) % 2 === 1 ? ROBOT_B : ROBOT_A
  const flip = r.state === 'hit' ? Math.floor(a.t * FLIP_HZ) % 2 === 0 : dirOf(r.d) < 0
  g.sprite(rows, x, y, { color: p.color, flipX: flip })
  g.alpha(1)
  if (r.tapT > 0) g.rect(x - 1, floorY(a, p.id) + 1, BODY_W + 2, 1, 'white')
}

// B6 : le pseudo suit le robot, dans son couloir, sans sortir de l'écran (L4 : douze caractères).
function drawTag(s, g, a, p) {
  const r = s.runners[p.id]
  const x = a.clamp(Math.round(centerOf(r.d)), TAG_MARGIN, a.W - TAG_MARGIN)
  g.tag(p, x, floorY(a, p.id) - BODY_H - TAG_LIFT)
}

function drawGame(s, g, a) {
  g.clear('bg')
  drawBackdrop(g, a)
  a.players.forEach(function (p) {
    drawBelt(s, g, a, p.id)
    drawEnds(s, g, a, p.id)
    drawFlags(s, g, a, p.id)
    drawMachines(s, g, a, p.id)
  })
  a.players.forEach(function (p) {
    drawRunner(s, g, a, p)
  })
  a.players.forEach(function (p) {
    drawTag(s, g, a, p)
  })
}

// Robot : il lit les machines comme un joueur (tout est public, N9) ; il fonce si la traversée tombe hors du coup,
// sinon il lâche à temps (plus tôt sur sol glissant). Audace propre à chacun, et une erreur de temps en temps.
const BOT_LOOK = 0.45
const BOT_SLIDE_PX = 12
const BOT_SAMPLE = 0.05
const BOT_BLUNDER = 0.12
const BOT_MARGIN_LOW = 0.02
const BOT_MARGIN_SPAN = 0.2
const BOT_SLOW_FRAMES = 30
const BOT_HESITATE = 0.5
const BOT_HESITATE_SALT = 0.37
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Pseudo-hasard pur (instant, identifiant) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(a, id) {
  const n = Math.sin(Math.floor(a.frame / BOT_SLOW_FRAMES) * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function dareOf(id) {
  const n = Math.sin((id + 1) * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

// Distances (px) avant d'entrer dans la zone de m et d'en sortir, dans le sens de course.
function gapsTo(m, d) {
  const cx = centerOf(d)
  const half = m.w / 2 - HIT_SHRINK
  const gapIn = dirOf(d) > 0 ? m.x - half - (cx + BODY_W / 2) : cx - BODY_W / 2 - (m.x + half)
  return { gapIn: gapIn, gapOut: gapIn + 2 * half + BODY_W }
}

function nextMachine(s, r) {
  let best = null
  let bestOut = Infinity
  s.machines.forEach(function (m) {
    const gaps = gapsTo(m, r.d)
    if (gaps.gapOut > 0 && gaps.gapOut < bestOut) {
      best = m
      bestOut = gaps.gapOut
    }
  })
  return best
}

function hotDuring(m, from, to) {
  for (let t = from; t < to; t += BOT_SAMPLE) {
    if (machineAt(m, t).st === 'hot') return true
  }
  return machineAt(m, to).st === 'hot'
}

function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const r = s.runners[id]
  if (r === undefined || r.done || r.state !== 'run' || s.phase !== 'run') return { a: false }
  // Arrêté, il hésite parfois une demi-seconde avant de repartir, plus souvent s'il est prudent : sans cela, des
  // robots partis ensemble passent toutes les machines dans la même fenêtre et courent en rang.
  if (r.vel === 0 && botNoise(a, id + BOT_HESITATE_SALT) < BOT_HESITATE * (1 - dareOf(id))) return { a: false }
  const m = nextMachine(s, r)
  if (m === null) return { a: true }
  const v = RUN_SPEED * (s.variant === 'turbo' ? TURBO_SCALE : 1)
  const gaps = gapsTo(m, r.d)
  if (gaps.gapIn > v * BOT_LOOK + (s.variant === 'glisse' ? BOT_SLIDE_PX : 0)) return { a: true }
  if (botNoise(a, id) < BOT_BLUNDER) return { a: true }
  const margin = BOT_MARGIN_LOW + dareOf(id) * BOT_MARGIN_SPAN
  const inside = gaps.gapIn <= 0
  const from = inside ? s.clock : s.clock + gaps.gapIn / v - margin
  const to = s.clock + gaps.gapOut / v + margin
  if (!hotDuring(m, from, to)) return { a: true }
  // Déjà dans la zone : mieux vaut en sortir vite, sauf sous la soufflerie, où l'on tient à l'arrêt.
  return { a: inside && m.kind !== 'wind' }
}

Arcadian.game({
  title: 'Stop ou Fonce',
  tagline: 'Fonce quand ça passe, freine pile devant les machines',
  players: { min: 2, max: 8 },
  controls: 'tap',
  // NOTE 2026-11 : trois courses de 55 s au plus, plus les pauses de classement et « NIVEAU 2 / 3 » : 210 s couvrent
  // le pire cas ; une partie ordinaire finit en deux minutes, par le dernier a.nextStage().
  duration: 210,
  genre: ['course', 'reflexe'],
  tags: ['usine', 'robots', 'pieges', 'feu-rouge', 'aller-retour'],
  // NOTE 2026-11 : maintenir est ici le geste voulu (C7) ; les machines sont espacées pour qu'aucune course sûre
  // n'exige plus de 2 s d'appui (C12). La légende redit le a.tell du début de course (TELL_TEXT, C5).
  howto: {
    aim: 'Fais l’aller-retour plus vite que les autres',
    pad: { a: 'Maintenir = foncer' },
    tips: [
      'Lâche dès qu’une machine vire à l’orange : elle va frapper',
      'Distancé ? Tu pars devant à la course suivante',
    ],
  },
  format: 'adventure',
  goal: 'versus',
  stages: 3,
  style: 'neon',
  music: 'fete',
  options: {
    usine: { label: "Nom de l'usine", type: 'text', max: 12, default: 'USINE 24' },
    cadence: { label: 'Cadence machines', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    etoiles: { label: 'Étoiles', type: 'toggle', default: true, labels: { true: 'Avec étoiles', false: 'Sans étoiles' } },
  },
  init: initState,
  stage: startStage,
  update: updateGame,
  draw: drawGame,
  bot: botInput,
})
