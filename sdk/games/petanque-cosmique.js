// Pétanque Cosmique : jeu officiel Arcadian au tour par tour, des boules lancées dans un champ de gravité.
//
// Rôle : chacun son tour lance une boule depuis la rampe ; les planètes courbent sa route, le trou noir l'avale,
//   les astéroïdes la renvoient. Après deux boules chacun, les trois boules les plus proches du but marquent 3, 2, 1.
// Contrat : sdk/SPEC.md, règles A à M ; tour par tour §12 (a.endTurn(wait) au lancer, a.endTurn() à l'arrêt).
// Invariants :
//   - tout ce qui roule s'arrête en SETTLE_MAX secondes au plus : le coup se résout avant 1,5 s (M8) ;
//   - le décor d'une mène est tiré par a.rand() au décompte de la précédente, puis ne bouge plus ;
//   - bot ne modifie pas s : son plan est calculé dans turnStart, d'après le seul décor visible de tous (N9).
// Testé par : node sdk/validator/cli.js sdk/games/petanque-cosmique.js ; node scripts/make-shots.js petanque-cosmique.

// Terrain : le casier des boules de chacun à gauche, le champ à droite, la rampe en bas du champ.
const RACK_W = 56
const FIELD_X0 = 60
const FIELD_X1 = 316
const FIELD_Y0 = 16
const FIELD_Y1 = 177
const LAUNCH_X = 188
const LAUNCH_Y = 166
const BALL_R = 4
const JACK_R = 3
const JACK_MASS = 0.6
const BALLS_PER_END = 2

// Visée : angle en degrés depuis la verticale (négatif vers la gauche), force en pour cent.
const ANGLE_MAX = 75
const ANGLE_SPEED = 55
const FORCE_MIN = 15
const FORCE_MAX = 100
const FORCE_START = 60
const FORCE_SPEED = 50
const SPEED_MAX = 300

// Roulement : freinage proportionnel plus frottement fixe ; au-delà de SETTLE_MAX, tout se fige.
const DRAG = 1.5
const FRICTION = 80
const STOP_SPEED = 6
const SUBSTEPS = 2
const SETTLE_MAX = 1.35
const SHOT_WAIT = 1.5
const BOUNCE = 0.85
const ROCK_BOUNCE = 0.9
const WALL_BOUNCE = 0.6
const GRAVITY_LEVELS = { douce: 0.6, normale: 1, forte: 1.5 }
const PLANET_G = 260000
const PLANET_REF_R = 12
const HOLE_G = 170000
const HOLE_R = 5
const HOLE_PULL_R = 34
const PULL_MIN_D = 9
const TRAIL_MAX = 9

// Décor d'une mène : tiré au sort, placé à l'écart du but et de la rampe, 50 essais au plus (I8).
const JACK_ZONE = { x0: 96, x1: 280, y0: 32, y1: 108 }
const PLANET_R_MIN = 9
const PLANET_R_MAX = 14
const ROCK_R_MIN = 4
const ROCK_R_MAX = 7
const CLEAR_JACK = 22
const CLEAR_LAUNCH = 34
const PLACE_TRIES = 50
const ROCKS_MIN = 2
const ROCKS_MAX = 4

// Points : 3, 2, 1 aux trois boules les plus proches ; carreau (toucher une boule adverse) : 1 tout de suite.
const RANK_POINTS = [3, 2, 1]
const CARREAU_POINTS = 1
const LAST_FROM = 1 / 3
const THROW_ESTIMATE = 5
const MIN_END_SECONDS = 10
const FINAL_COUNT = 0.6
const OVER_WAIT = 1.4
const BANNER_SECONDS = 2
const LAST_SECONDS = 10
const SFX_WINDOW = 60
const SFX_MAX = 7

// Décor : cinq couleurs au plus, aucune couleur joueur (B5, F6) ; le trou noir est rouge, il est dangereux (F7).
const SPACE = 'bg'
const PLANET_BODY = '#14204a'
const PLANET_EDGE = 'blue'
const ROCK = 'gray'
const INK = 'white'
const DANGER = 'red'
const STAR_COUNT = 46
const AIM_DOTS = 6
const AIM_DOT_GAP = 7
const GAUGE_H = 22
const RACK_ROW_H = 25
const RACK_TOP = 22

// Robot : grille de tirs essayés en pensée, puis une erreur qui fond au fil de ses lancers.
const BOT_THINK = 1.1
const BOT_ANGLES = 13
const BOT_FORCES = 9
const BOT_REFINE = 5
const BOT_SIM_DT = 1 / 30
const BOT_ANGLE_ERR = 9
const BOT_FORCE_ERR = 12
const BOT_ERR_DECAY = 0.8
const BOT_TOLERANCE = 1.5
const HASH_U = 12.9898
const HASH_V = 78.233
const HASH_SCALE = 43758.5453

// Pseudo-hasard pur : les étoiles du fond en ont besoin à chaque image sans toucher à s ni à a.rand() (A8).
function hash01(u, v) {
  const n = Math.sin(u * HASH_U + v * HASH_V) * HASH_SCALE
  return n - Math.floor(n)
}

// Garde-fou H2 : un carambolage demande beaucoup de sons d'un coup ; on s'arrête à SFX_MAX par seconde.
function playSound(s, a, name) {
  s.sounds = s.sounds.filter(function (frame) {
    return a.frame - frame < SFX_WINDOW
  })
  if (s.sounds.length >= SFX_MAX) return
  s.sounds.push(a.frame)
  a.sfx(name)
}

function inLastThird(a) {
  const total = a.t + a.timeLeft
  return total > 0 && a.t >= total * (1 - LAST_FROM)
}

// Boule au départ de la rampe : angle 0 vers le haut, positif vers la droite.
function launchBody(angle, force) {
  const rad = (angle * Math.PI) / 180
  const speed = (SPEED_MAX * force) / 100
  return { x: LAUNCH_X, y: LAUNCH_Y, vx: Math.sin(rad) * speed, vy: -Math.cos(rad) * speed, moving: true }
}

// Attraction en 1/d² des planètes (selon leur taille) et du trou noir, sur un corps qui roule.
function pull(s, x, y) {
  const acc = { ax: 0, ay: 0 }
  function add(cx, cy, strength) {
    const dx = cx - x
    const dy = cy - y
    const d = Math.max(PULL_MIN_D, Math.sqrt(dx * dx + dy * dy))
    const k = (strength * s.gk) / (d * d * d)
    acc.ax += dx * k
    acc.ay += dy * k
  }
  s.planets.forEach(function (pl) {
    add(pl.x, pl.y, (PLANET_G * pl.r * pl.r) / (PLANET_REF_R * PLANET_REF_R))
  })
  if (s.hole) add(s.hole.x, s.hole.y, HOLE_G)
  return acc
}

// Rebond sur un obstacle rond immobile (planète, astéroïde) : le corps ressort au bord, sa vitesse est réfléchie.
function bounceOff(body, cx, cy, reach, keep) {
  const dx = body.x - cx
  const dy = body.y - cy
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= reach) return false
  const nx = d > 0 ? dx / d : 0
  const ny = d > 0 ? dy / d : 1
  body.x = cx + nx * reach
  body.y = cy + ny * reach
  const vn = body.vx * nx + body.vy * ny
  if (vn < 0) {
    body.vx -= (1 + keep) * vn * nx
    body.vy -= (1 + keep) * vn * ny
  }
  return true
}

// Bords du champ : on rebondit, on ne sort jamais (E12).
function keepInside(body, radius) {
  let hit = false
  if (body.x < FIELD_X0 + radius || body.x > FIELD_X1 - radius) {
    body.x = Math.min(FIELD_X1 - radius, Math.max(FIELD_X0 + radius, body.x))
    body.vx = (body.x < LAUNCH_X ? 1 : -1) * Math.abs(body.vx) * WALL_BOUNCE
    hit = true
  }
  if (body.y < FIELD_Y0 + radius || body.y > FIELD_Y1 - radius) {
    body.y = Math.min(FIELD_Y1 - radius, Math.max(FIELD_Y0 + radius, body.y))
    body.vy = (body.y < LAUNCH_Y ? 1 : -1) * Math.abs(body.vy) * WALL_BOUNCE
    hit = true
  }
  return hit
}

// Un pas de roulement, partagé par les vraies boules et le calcul du robot : rend l'événement du pas, ou null.
function stepBody(s, body, radius, dt) {
  if (!body.moving) return null
  const acc = pull(s, body.x, body.y)
  body.vx += acc.ax * dt
  body.vy += acc.ay * dt
  const speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy)
  const slowed = speed * Math.exp(-DRAG * dt) - FRICTION * dt
  if (slowed < STOP_SPEED) {
    body.vx = 0
    body.vy = 0
    body.moving = false
    return 'stop'
  }
  body.vx *= slowed / speed
  body.vy *= slowed / speed
  body.x += body.vx * dt
  body.y += body.vy * dt
  let event = keepInside(body, radius) ? 'wall' : null
  s.planets.forEach(function (pl) {
    if (bounceOff(body, pl.x, pl.y, pl.r + radius, WALL_BOUNCE)) event = 'planet'
  })
  s.rocks.forEach(function (rock) {
    if (bounceOff(body, rock.x, rock.y, rock.r + radius, ROCK_BOUNCE)) event = 'rock'
  })
  if (s.hole && Math.hypot(body.x - s.hole.x, body.y - s.hole.y) < HOLE_R) event = 'hole'
  return event
}

// Choc de deux boules (ou d'une boule et du but, plus léger) : on les sépare, puis échange d'élan. Rend l'impulsion.
function collide(b1, r1, m1, b2, r2, m2) {
  const dx = b2.x - b1.x
  const dy = b2.y - b1.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= r1 + r2) return 0
  const nx = d > 0 ? dx / d : 0
  const ny = d > 0 ? dy / d : -1
  const share = m2 / (m1 + m2)
  const overlap = r1 + r2 - d
  b1.x -= nx * overlap * share
  b1.y -= ny * overlap * share
  b2.x += nx * overlap * (1 - share)
  b2.y += ny * overlap * (1 - share)
  const rel = (b2.vx - b1.vx) * nx + (b2.vy - b1.vy) * ny
  if (rel >= 0) return 0
  const j = (-(1 + BOUNCE) * rel) / (1 / m1 + 1 / m2)
  b1.vx -= (j * nx) / m1
  b1.vy -= (j * ny) / m1
  b2.vx += (j * nx) / m2
  b2.vy += (j * ny) / m2
  b1.moving = true
  b2.moving = true
  return j
}

// Effets d'un événement de roulement : rebond sonore, boule avalée, but renvoyé à sa place de départ.
function react(s, a, body, event, isJack) {
  if (event === 'rock' || event === 'planet') {
    playSound(s, a, 'bounce')
    a.burst(body.x, body.y, event === 'rock' ? ROCK : PLANET_EDGE, 5)
  }
  if (event !== 'hole') return
  a.burst(s.hole.x, s.hole.y, DANGER, 18)
  a.shake(3, 0.3)
  playSound(s, a, 'hit')
  if (!isJack) {
    body.gone = true
    a.popup(s.hole.x, s.hole.y - 8, 'AVALÉE', DANGER)
    return
  }
  // Le but avalé revient à sa place de départ, dans une gerbe : pas de téléportation sans effet (F11).
  body.x = s.jackHome.x
  body.y = s.jackHome.y
  body.vx = 0
  body.vy = 0
  body.moving = false
  a.burst(body.x, body.y, INK, 16)
  a.popup(body.x, body.y - 8, 'BUT REVENU', INK)
}

// Carreau : la boule lancée frappe franchement une boule adverse, son lanceur marque tout de suite.
function knock(s, a, b1, b2, j) {
  if (j < KNOCK_MIN) return
  playSound(s, a, 'bounce')
  const shot = b1.n === s.shotN ? b1 : b2.n === s.shotN ? b2 : null
  const other = shot === b1 ? b2 : b1
  if (shot === null || s.carreau || other.owner === shot.owner) return
  s.carreau = true
  const pts = CARREAU_POINTS * s.mult
  a.addScore(shot.owner, pts)
  a.popup(other.x, other.y - 8, 'CARREAU +' + pts, a.players[shot.owner].color)
  playSound(s, a, 'coin')
}

const KNOCK_MIN = 25
const OBSTACLE_ZONE = { x0: FIELD_X0 + 16, x1: FIELD_X1 - 16, y0: FIELD_Y0 + 14, y1: LAUNCH_Y - 30 }
const HOLE_CLEAR_R = 12
const HOLE_FROM_END = 2
const HOLE_CHANCE = 0.6
const GHOST_SECONDS = 1.2

// Sous-pas : à pleine vitesse, une boule ne traverse ni une autre boule ni un astéroïde sans le toucher.
function stepWorld(s, a) {
  const dt = a.dt / SUBSTEPS
  for (let k = 0; k < SUBSTEPS; k++) {
    s.balls.forEach(function (ball) {
      if (!ball.gone) react(s, a, ball, stepBody(s, ball, BALL_R, dt), false)
    })
    react(s, a, s.jack, stepBody(s, s.jack, JACK_R, dt), true)
    for (let i = 0; i < s.balls.length; i++) {
      const b1 = s.balls[i]
      if (b1.gone) continue
      for (let m = i + 1; m < s.balls.length; m++) {
        if (!s.balls[m].gone) knock(s, a, b1, s.balls[m], collide(b1, BALL_R, 1, s.balls[m], BALL_R, 1))
      }
      if (collide(b1, BALL_R, 1, s.jack, JACK_R, JACK_MASS) > KNOCK_MIN) playSound(s, a, 'bounce')
    }
  }
  s.balls = s.balls.filter(function (ball) {
    return !ball.gone
  })
  if (a.frame % 2 !== 0) return
  s.balls.forEach(function (ball) {
    if (ball.moving) ball.trail.push([Math.round(ball.x), Math.round(ball.y)])
    if (ball.trail.length > TRAIL_MAX || (!ball.moving && ball.trail.length > 0)) ball.trail.shift()
  })
}

function anyMoving(s) {
  return s.jack.moving || s.balls.some(function (ball) {
    return ball.moving
  })
}

// Le vide se fige : ce qui roule encore au bout de SETTLE_MAX s'arrête net, le coup est résolu.
function freeze(s) {
  s.balls.concat([s.jack]).forEach(function (body) {
    body.vx = 0
    body.vy = 0
    body.moving = false
  })
}

function isFree(s, x, y, r) {
  if (Math.hypot(x - s.jack.x, y - s.jack.y) < r + CLEAR_JACK) return false
  if (Math.hypot(x - LAUNCH_X, y - LAUNCH_Y) < r + CLEAR_LAUNCH) return false
  const others = s.planets.concat(s.rocks, s.hole ? [{ x: s.hole.x, y: s.hole.y, r: HOLE_CLEAR_R }] : [])
  return others.every(function (o) {
    return Math.hypot(x - o.x, y - o.y) > o.r + r + 10
  })
}

// 50 essais au plus ; sans place libre, l'obstacle n'est pas posé : c'est la position de repli sûre (I8).
function placeFree(s, a, r) {
  for (let tries = 0; tries < PLACE_TRIES; tries++) {
    const x = Math.round(OBSTACLE_ZONE.x0 + a.rand() * (OBSTACLE_ZONE.x1 - OBSTACLE_ZONE.x0))
    const y = Math.round(OBSTACLE_ZONE.y0 + a.rand() * (OBSTACLE_ZONE.y1 - OBSTACLE_ZONE.y0))
    if (isFree(s, x, y, r)) return { x: x, y: y, r: r }
  }
  return null
}

// Nouvelle mène, nouveau décor : but, une ou deux planètes, astéroïdes, et le trou noir à partir de la deuxième.
function layEnd(s, a) {
  s.endNo++
  s.last = a.timeLeft < a.players.length * BALLS_PER_END * THROW_ESTIMATE + MIN_END_SECONDS
  s.mult = s.last ? 2 : 1
  const jx = Math.round(JACK_ZONE.x0 + a.rand() * (JACK_ZONE.x1 - JACK_ZONE.x0))
  const jy = Math.round(JACK_ZONE.y0 + a.rand() * (JACK_ZONE.y1 - JACK_ZONE.y0))
  s.jack = { x: jx, y: jy, vx: 0, vy: 0, moving: false }
  s.jackHome = { x: jx, y: jy }
  s.planets = []
  s.rocks = []
  s.hole = null
  const wantHole = a.opt.hole && s.endNo >= HOLE_FROM_END && (inLastThird(a) || a.rand() < HOLE_CHANCE)
  if (wantHole) s.hole = placeFree(s, a, HOLE_CLEAR_R)
  for (let i = a.randInt(1, 2); i > 0; i--) {
    const planet = placeFree(s, a, a.randInt(PLANET_R_MIN, PLANET_R_MAX))
    if (planet) s.planets.push(planet)
  }
  for (let i = a.randInt(ROCKS_MIN, ROCKS_MAX); i > 0; i--) {
    const rock = placeFree(s, a, a.randInt(ROCK_R_MIN, ROCK_R_MAX))
    if (rock) s.rocks.push(rock)
  }
  s.left = a.players.map(function () {
    return BALLS_PER_END
  })
  s.balls = []
  s.layT = a.t
}

// Décompte : les trois boules les plus proches du but marquent 3, 2 et 1, doublés à la dernière mène.
function scoreEnd(s, a) {
  const ranked = s.balls.map(function (ball) {
    return { ball: ball, d: Math.hypot(ball.x - s.jack.x, ball.y - s.jack.y) }
  })
  ranked.sort(function (u, v) {
    return u.d - v.d
  })
  ranked.slice(0, RANK_POINTS.length).forEach(function (entry, i) {
    const pts = RANK_POINTS[i] * s.mult
    a.addScore(entry.ball.owner, pts)
    a.popup(entry.ball.x, entry.ball.y - 8, '+' + pts, a.players[entry.ball.owner].color)
  })
  // Les boules de la mène finie s'effacent doucement sur le nouveau décor : on voit qui a marqué (F11).
  s.ghosts = s.balls.map(function (ball) {
    return { x: Math.round(ball.x), y: Math.round(ball.y), owner: ball.owner }
  })
  s.ghostJack = { x: Math.round(s.jack.x), y: Math.round(s.jack.y) }
  s.ghostT = a.t
  s.winner = ranked.length > 0 ? ranked[0].ball.owner : -1
  s.bannerT = a.t
  if (ranked.length === 0) return
  playSound(s, a, 'coin')
  a.shake(2, 0.25)
}

// Mène finie : on compte, puis nouveau décor, ou fin de partie s'il ne reste plus le temps d'une mène.
function finishEnd(s, a) {
  scoreEnd(s, a)
  if (s.last || a.timeLeft < MIN_END_SECONDS) {
    s.over = true
    s.overAt = a.t + OVER_WAIT
    return
  }
  layEnd(s, a)
  if (s.last) playSound(s, a, 'power')
}

// Un joueur parti garde ses boules en poche : la mène ne l'attend pas (B7).
function allThrown(s, a) {
  return a.players.every(function (p) {
    return s.left[p.id] <= 0 || !a.connected(p)
  })
}

function initState(a) {
  const s = {
    gk: GRAVITY_LEVELS[a.opt.gravity] || 1,
    aims: a.players.map(function () {
      return { angle: 0, force: FORCE_START }
    }),
    thrown: a.players.map(function () {
      return 0
    }),
    left: [], balls: [], planets: [], rocks: [], hole: null, jack: null, jackHome: null,
    ghosts: [], ghostJack: null, ghostT: -10, winner: -1, bannerT: -10,
    endNo: 0, last: false, mult: 1, nextN: 1, shotN: -1, flying: false, flyT: 0, carreau: false,
    over: false, overAt: -1, sounds: [], started: false, lastThird: false, beepSecond: 0, aimT: -10,
    plan: null, layT: 0,
  }
  layEnd(s, a)
  return s
}

// Lancer : la boule part de la rampe ; la main passe à l'arrêt de tout ce qui roule, ou au bout de SHOT_WAIT.
function throwBall(s, p, a) {
  if (s.flying || s.over || s.left[p.id] <= 0) return
  const aim = s.aims[p.id]
  const ball = launchBody(aim.angle, aim.force)
  ball.owner = p.id
  ball.n = s.nextN++
  ball.gone = false
  ball.trail = []
  s.balls.push(ball)
  s.left[p.id]--
  s.thrown[p.id]++
  s.shotN = ball.n
  s.flying = true
  s.flyT = 0
  s.carreau = false
  playSound(s, a, 'shoot')
  a.burst(LAUNCH_X, LAUNCH_Y, p.color, 8)
  a.endTurn(SHOT_WAIT)
}

// Croix maintenue : gauche et droite tournent la visée, haut et bas règlent la force.
function adjustAim(s, p, a) {
  const input = a.input(p)
  const aim = s.aims[p.id]
  aim.angle = a.clamp(aim.angle + input.x * ANGLE_SPEED * a.dt, -ANGLE_MAX, ANGLE_MAX)
  aim.force = a.clamp(aim.force - input.y * FORCE_SPEED * a.dt, FORCE_MIN, FORCE_MAX)
  if (input.x !== 0 || input.y !== 0) s.aimT = a.t
}

// Le coup roule ; à l'arrêt de tout, fin de mène si chacun a lancé ses boules, puis la main passe tout de suite.
function stepShot(s, a) {
  if (!s.flying) return
  stepWorld(s, a)
  s.flyT += a.dt
  if (s.flyT >= SETTLE_MAX) freeze(s)
  if (anyMoving(s)) return
  s.flying = false
  if (allThrown(s, a)) finishEnd(s, a)
  if (a.turn.resolving) a.endTurn()
}

// Rappel des commandes (C5), entrée dans le dernier tiers (D6), bip à chaque seconde de la fin (D7).
function announce(s, a) {
  if (!s.started) {
    s.started = true
    a.players.forEach(function (p) {
      a.tell(p, 'CROIX VISE, A LANCE')
    })
  }
  if (!s.lastThird && inLastThird(a)) {
    s.lastThird = true
    playSound(s, a, 'power')
    a.shake(2, 0.3)
  }
  const second = Math.ceil(a.timeLeft)
  if (second > 0 && second <= LAST_SECONDS && second !== s.beepSecond) {
    s.beepSecond = second
    playSound(s, a, 'blip')
  }
}

function updateRound(s, a) {
  announce(s, a)
  stepShot(s, a)
  advancePlan(s, a)
  if (s.over) {
    if (s.overAt >= 0 && a.t >= s.overAt && a.t > 5) a.end()
    return
  }
  // Le chrono de la partie tombe en pleine mène : on compte quand même, personne ne perd ses points.
  if (a.timeLeft <= FINAL_COUNT) {
    freeze(s)
    s.flying = false
    scoreEnd(s, a)
    s.over = true
    return
  }
  const p = a.turn.player
  if (!p || s.flying || a.turn.resolving) return
  if (s.left[p.id] <= 0) {
    if (!allThrown(s, a)) {
      a.endTurn()
      return
    }
    finishEnd(s, a)
    s.plan = beginPlan(p)
    return
  }
  adjustAim(s, p, a)
  if (a.pressed(p, 'a')) throwBall(s, p, a)
}

// Point d'arrêt d'un lancer essayé en pensée, sans les autres boules ; null s'il finit dans le trou noir.
function landing(s, angle, force) {
  const body = launchBody(angle, force)
  for (let t = 0; t < SETTLE_MAX && body.moving; t += BOT_SIM_DT) {
    if (stepBody(s, body, BALL_R, BOT_SIM_DT) === 'hole') return null
  }
  return body
}

function shotCost(s, angle, force) {
  const end = landing(s, angle, force)
  return end === null ? NO_COST : Math.hypot(end.x - s.jack.x, end.y - s.jack.y)
}

const NO_COST = 1e9
const PLAN_PER_FRAME = 3
const BOT_ERR_FLOOR = 0.4
const COARSE = BOT_ANGLES * BOT_FORCES
const PLAN_TOTAL = COARSE + BOT_REFINE * BOT_REFINE

// NOTE 2026-11 : calculer tout le plan d'un coup prenait 40 ms au changement de tour (I1). update en essaie
// PLAN_PER_FRAME par pas, pendant que le robot « réfléchit » : grille grossière, puis affinage autour du meilleur.
function beginPlan(p) {
  return { pid: p.id, k: 0, angle: 0, force: FORCE_START, cost: NO_COST, cA: 0, cF: FORCE_START, done: false, aimA: 0, aimF: FORCE_START }
}

function candidate(plan, k) {
  if (k < COARSE) {
    const i = Math.floor(k / BOT_FORCES)
    const j = k % BOT_FORCES
    return [-ANGLE_MAX + (2 * ANGLE_MAX * i) / (BOT_ANGLES - 1), FORCE_MIN + ((FORCE_MAX - FORCE_MIN) * j) / (BOT_FORCES - 1)]
  }
  const i = Math.floor((k - COARSE) / BOT_REFINE)
  const j = (k - COARSE) % BOT_REFINE
  const da = ((i / (BOT_REFINE - 1) - 0.5) * 2 * ANGLE_MAX) / (BOT_ANGLES - 1)
  const df = ((j / (BOT_REFINE - 1) - 0.5) * (FORCE_MAX - FORCE_MIN)) / (BOT_FORCES - 1)
  return [Math.max(-ANGLE_MAX, Math.min(ANGLE_MAX, plan.cA + da)), Math.max(FORCE_MIN, Math.min(FORCE_MAX, plan.cF + df))]
}

// Une erreur d'angle et de force qui fond au fil des lancers, sans jamais disparaître : le robot rate encore.
function advancePlan(s, a) {
  const plan = s.plan
  if (!plan || plan.done) return
  for (let n = 0; n < PLAN_PER_FRAME && plan.k < PLAN_TOTAL; n++) {
    if (plan.k === COARSE) {
      plan.cA = plan.angle
      plan.cF = plan.force
    }
    const c = candidate(plan, plan.k)
    const cost = shotCost(s, c[0], c[1])
    if (cost < plan.cost) {
      plan.cost = cost
      plan.angle = c[0]
      plan.force = c[1]
    }
    plan.k++
  }
  if (plan.k < PLAN_TOTAL) return
  plan.done = true
  const error = Math.max(BOT_ERR_FLOOR, Math.pow(BOT_ERR_DECAY, s.thrown[plan.pid]))
  plan.aimA = a.clamp(plan.angle + (2 * a.rand() - 1) * BOT_ANGLE_ERR * error, -ANGLE_MAX, ANGLE_MAX)
  plan.aimF = a.clamp(plan.force + (2 * a.rand() - 1) * BOT_FORCE_ERR * error, FORCE_MIN, FORCE_MAX)
}

// Nouveau tour : le plan du robot se calcule une fois ici, sur le décor de la mène (bot ne fait que le suivre).
function startTurn(s, p, a) {
  s.plan = s.over ? null : beginPlan(p)
}

// Chrono du tour écoulé : la boule part avec la visée du moment, c'est le coup le plus honnête (M6).
function timeoutTurn(s, p, a) {
  throwBall(s, p, a)
}

const STAR_ALPHA_MIN = 0.3
const FIELD_PULL_K = 2.4
const RING_ALPHA = 0.22
const HOLE_DOTS = 6
const HOLE_SPIN = 3
const MID_X = (FIELD_X0 + FIELD_X1) / 2

// Fond étoilé fixe (positions hachées : la même image à chaque appel, A8), casier et bord du champ.
function drawSpace(s, g, a) {
  g.clear(SPACE)
  for (let i = 0; i < STAR_COUNT; i++) {
    g.alpha(STAR_ALPHA_MIN + (1 - STAR_ALPHA_MIN) * hash01(i, 3))
    const x = Math.round(FIELD_X0 + hash01(i, 1) * (FIELD_X1 - FIELD_X0))
    g.rect(x, Math.round(FIELD_Y0 + hash01(i, 2) * (FIELD_Y1 - FIELD_Y0)), 1, 1, INK)
  }
  g.alpha(1)
  g.rect(0, a.top, RACK_W, a.H - a.top, 'panel')
  g.frame(FIELD_X0 - 1, FIELD_Y0 - 1, FIELD_X1 - FIELD_X0 + 2, FIELD_Y1 - FIELD_Y0 + 2, a.timeLeft <= LAST_SECONDS && Math.floor(a.timeLeft * 2) % 2 === 0 ? DANGER : ROCK)
  g.alpha(0.5)
  g.text(a.opt.banner, FIELD_X0 + 4, FIELD_Y1 - 9, ROCK)
  g.alpha(1)
}

// Planètes : halo d'attraction pâle (on voit venir la courbe, E11), corps sombre, arête bleue, anneau des grosses.
function drawPlanets(s, g, a) {
  s.planets.forEach(function (pl) {
    g.alpha(RING_ALPHA)
    g.ring(pl.x, pl.y, Math.round(pl.r * FIELD_PULL_K * Math.sqrt(s.gk)), PLANET_EDGE)
    g.alpha(1)
    g.circle(pl.x, pl.y, pl.r, PLANET_BODY)
    g.ring(pl.x, pl.y, pl.r, PLANET_EDGE)
    g.circle(pl.x - Math.round(pl.r / 3), pl.y - Math.round(pl.r / 3), Math.max(1, Math.round(pl.r / 4)), PLANET_EDGE)
    if (pl.r >= PLANET_R_MAX - 2) g.line(pl.x - pl.r - 5, pl.y + 3, pl.x + pl.r + 5, pl.y - 3, PLANET_EDGE)
  })
  s.rocks.forEach(function (rock) {
    g.circle(rock.x, rock.y, rock.r, ROCK)
    g.rect(rock.x - 1, rock.y - 1, 2, 2, 'panel')
  })
}

// Trou noir : disque noir, anneau rouge qui tourne, zone d'attraction marquée (danger visible d'avance, F7, E11).
function drawHole(s, g, a) {
  if (!s.hole) return
  const h = s.hole
  g.alpha(RING_ALPHA + 0.1)
  g.ring(h.x, h.y, HOLE_PULL_R, DANGER)
  g.alpha(1)
  for (let i = 0; i < HOLE_DOTS; i++) {
    const ang = a.t * HOLE_SPIN + (i * Math.PI * 2) / HOLE_DOTS
    const r = HOLE_R + 4 + (i % 2) * 3
    g.rect(Math.round(h.x + Math.cos(ang) * r), Math.round(h.y + Math.sin(ang) * r), 2, 2, DANGER)
  }
  g.glow(true)
  g.ring(h.x, h.y, HOLE_R + 1, DANGER)
  g.glow(false)
  g.circle(h.x, h.y, HOLE_R, 'black')
}

// Boules à la couleur de leur lanceur, traînée en vol ; la boule qui tient le point porte un anneau et le pseudo.
function drawBalls(s, g, a) {
  const fade = 1 - (a.t - s.ghostT) / GHOST_SECONDS
  if (fade > 0 && fade <= 1) {
    g.alpha(fade * 0.7)
    s.ghosts.forEach(function (ghost) {
      g.circle(ghost.x, ghost.y, BALL_R, a.players[ghost.owner].color)
    })
    if (s.ghostJack) g.circle(s.ghostJack.x, s.ghostJack.y, JACK_R, INK)
    g.alpha(1)
  }
  let best = null
  s.balls.forEach(function (ball) {
    const d = Math.hypot(ball.x - s.jack.x, ball.y - s.jack.y)
    if (best === null || d < best.d) best = { ball: ball, d: d }
    const color = a.players[ball.owner].color
    ball.trail.forEach(function (point, i) {
      g.alpha((i + 1) / (ball.trail.length + 2))
      g.rect(point[0], point[1], 1, 1, color)
    })
    g.alpha(1)
    const x = Math.round(ball.x)
    const y = Math.round(ball.y)
    g.circle(x, y, BALL_R, color)
    g.rect(x - 2, y - 2, 1, 1, INK)
  })
  g.glow(true)
  g.circle(Math.round(s.jack.x), Math.round(s.jack.y), JACK_R, INK)
  g.glow(false)
  if (best === null || s.flying) return
  const bx = Math.round(best.ball.x)
  const by = Math.round(best.ball.y)
  g.ring(bx, by, BALL_R + 2, INK)
  g.tag(best.ball.owner, bx, by - 11)
}

// Rampe ; pour le joueur du tour, visée en pointillés et jauge de force à sa couleur (M7), écho à chaque geste (C8).
function drawLauncher(s, g, a) {
  g.poly([[LAUNCH_X - 9, FIELD_Y1], [LAUNCH_X + 9, FIELD_Y1], [LAUNCH_X + 5, LAUNCH_Y + 4], [LAUNCH_X - 5, LAUNCH_Y + 4]], ROCK)
  const p = a.turn.player
  if (!p || s.flying || s.over || a.turn.resolving || s.left[p.id] <= 0) return
  const aim = s.aims[p.id]
  const rad = (aim.angle * Math.PI) / 180
  const gap = AIM_DOT_GAP * (0.4 + aim.force / FORCE_MAX)
  g.glow(true)
  for (let i = 1; i <= AIM_DOTS; i++) {
    g.rect(Math.round(LAUNCH_X + Math.sin(rad) * gap * i) - 1, Math.round(LAUNCH_Y - Math.cos(rad) * gap * i) - 1, 2, 2, p.color)
  }
  g.glow(false)
  g.circle(LAUNCH_X, LAUNCH_Y, BALL_R, p.color)
  if (a.t - s.aimT < 0.2) g.ring(LAUNCH_X, LAUNCH_Y, BALL_R + 3, p.color)
  const gx = LAUNCH_X + 16
  const gy = FIELD_Y1 - 3 - GAUGE_H
  const fill = Math.round((GAUGE_H * aim.force) / FORCE_MAX)
  g.frame(gx, gy, 5, GAUGE_H + 2, INK)
  g.rect(gx + 1, gy + 1 + GAUGE_H - fill, 3, fill, p.color)
  g.tag(p, LAUNCH_X - 36, LAUNCH_Y + 5)
}

// Casier : le pseudo de chacun et ses boules restantes ; le joueur du tour est encadré à sa couleur (B6, M7).
function drawRack(s, g, a) {
  const turnP = a.turn.player
  a.players.forEach(function (p, i) {
    const y = RACK_TOP + i * RACK_ROW_H
    if (turnP && turnP.id === p.id && !s.over) g.frame(2, y - 6, RACK_W - 4, RACK_ROW_H - 2, p.color)
    g.tag(p, RACK_W / 2, y)
    for (let k = 0; k < BALLS_PER_END; k++) {
      const x = Math.round(RACK_W / 2 + (k - (BALLS_PER_END - 1) / 2) * 12)
      if (k < s.left[p.id]) g.circle(x, y + 10, BALL_R, p.color)
      else g.ring(x, y + 10, BALL_R, ROCK)
    }
  })
}

// Annonce de la mène (deux secondes), rappel des points doublés, puis qui a pris le point à la mène d'avant.
function drawTexts(s, g, a) {
  if (!s.over && a.t - s.layT < BANNER_SECONDS) {
    g.text(s.last ? 'DERNIÈRE MÈNE X2' : 'MÈNE ' + s.endNo, MID_X, FIELD_Y0 + 6, s.last ? DANGER : INK, { size: 2, align: 'center' })
  } else if (s.last && !s.over) {
    g.text('POINTS X2', FIELD_X1 - 4, FIELD_Y0 + 4, DANGER, { align: 'right' })
  }
  if (s.winner < 0 || a.t - s.bannerT >= BANNER_SECONDS) return
  g.text('POINT POUR', MID_X, FIELD_Y0 + 28, INK, { align: 'center' })
  g.tag(s.winner, MID_X, FIELD_Y0 + 40)
}

function drawRound(s, g, a) {
  drawSpace(s, g, a)
  drawPlanets(s, g, a)
  drawHole(s, g, a)
  drawBalls(s, g, a)
  drawLauncher(s, g, a)
  drawRack(s, g, a)
  drawTexts(s, g, a)
}

// Le robot réfléchit un instant, mène sa visée vers le plan du tour (calculé par startTurn), puis lance.
function botInput(s, p, a) {
  const idle = { x: 0, y: 0, a: false }
  const plan = s.plan
  if (!a.isTurn(p) || a.turn.resolving || s.flying || s.over || !plan || !plan.done || plan.pid !== p.id) return idle
  if (a.turn.seconds - a.turn.timeLeft < BOT_THINK) return idle
  const aim = s.aims[p.id]
  const x = Math.abs(plan.aimA - aim.angle) > BOT_TOLERANCE ? Math.sign(plan.aimA - aim.angle) : 0
  const y = Math.abs(plan.aimF - aim.force) > BOT_TOLERANCE ? -Math.sign(plan.aimF - aim.force) : 0
  return { x: x, y: y, a: x === 0 && y === 0 }
}

Arcadian.game({
  title: 'Pétanque Cosmique',
  tagline: 'Courbe ta boule entre les planètes et colle-la au but',
  players: { min: 2, max: 6 },
  controls: 'dpad+a',
  duration: 240,
  genre: ['sport', 'strategie'],
  tags: ['petanque', 'espace', 'gravite', 'planetes', 'boules'],
  mode: 'turns',
  turn: { seconds: 10 },
  // NOTE 2026-11 : les légendes de pad redisent le a.tell de announce() (« CROIX VISE, A LANCE ») : C5 et S6
  // veulent les mêmes mots aux deux endroits, on les change donc ensemble.
  howto: {
    aim: 'Place tes boules parmi les trois plus proches du but',
    pad: { dpad: 'Viser', a: 'Lancer' },
    tips: ['Haut et bas règlent ta force, gauche et droite ta direction'],
  },
  options: {
    banner: { label: 'Nom du terrain', type: 'text', max: 16, default: 'ORBITE 4' },
    gravity: { label: 'Gravité', type: 'choice', choices: ['douce', 'normale', 'forte'], default: 'normale' },
    hole: { label: 'Trou noir', type: 'toggle', default: true, labels: { true: 'Avec trou noir', false: 'Sans trou noir' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  turnStart: startTurn,
  timeout: timeoutTurn,
})
