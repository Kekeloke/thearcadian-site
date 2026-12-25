// Rôle : jeu officiel « Raquette Party », exemple de référence pour le Studio. Une raquette par côté du terrain,
// les côtés sans joueur sont des murs ; chaque but encaissé coûte un point au gardien et en rapporte au dernier
// joueur qui a touché la balle.
// Contrat : sdk/SPEC.md, règles A à L, temps réel ; le pseudo de chacun suit sa raquette toute la manche (B6).
// Pas d'écran privé (§13) : aucune information n'est secrète, le téléphone reste une simple manette.
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/pong-party.js, puis node scripts/make-shots.js pong-party.

// À 2 joueurs le terrain est large (duel face à face) ; à 3 ou 4, un carré donne la même longueur de but à chacun (B3).
const FIELD_DUEL = { x: 42, y: 18, w: 236, h: 156 }
const FIELD_ARENA = { x: 82, y: 18, w: 156, h: 156 }
const ARENA_FROM_PLAYERS = 3

// Côtés dans l'ordre d'attribution : gauche, droite, bas, haut. (nx, ny) pointe vers l'intérieur du terrain.
const SIDES = [
  { nx: 1, ny: 0 },
  { nx: -1, ny: 0 },
  { nx: 0, ny: -1 },
  { nx: 0, ny: 1 },
]
const NO_OWNER = -1

const PADDLE_LENGTHS = { petites: 22, normales: 30, grandes: 40 }
// NOTE 2026-11 : à 3 joueurs, le gardien du bas fait face à un mur : ses renvois lui reviennent et il n'a aucune
// cible droit devant lui. Mesuré sur des milliers de manches de robots, il finissait 33 % sous les deux autres avec
// la même raquette, 15 à 17 % avec une raquette 30 % plus longue. Une seule balle d'emblée ne change rien à l'écart
// (16 %) ; seule la raquette le ferme : 50 % de plus avec deux balles le ramène à moins de 4 % (B3).
// Avec une seule balle (multi-balles coupé), 50 % de plus l'avantagerait de 13 à 19 % : on garde les 30 % d'avant.
const WALL_FACING_STRETCH = 1.5
const WALL_FACING_STRETCH_SINGLE = 1.3
const PADDLE_THICK = 4
const PADDLE_SPEED = 150
const FLASH_SECONDS = 0.15

const BALL_RADIUS = 3
const BALL_SPEED_BASE = 65
const BALL_SPEED_PER_LEVEL = 15
const SPEED_GAIN = 1.08
const BALL_SPEED_MAX = 230
// Le service part jusqu'à 40 % plus vite en fin de manche (D6).
const SERVE_RAMP = 0.4
// Angle de renvoi selon le point d'impact (environ 55 degrés au bord de la raquette) : viser est un geste d'adresse (E10).
const MAX_BOUNCE_ANGLE = 0.96
const SERVE_SPREAD = 0.6
const FIRST_SERVE_DELAY = 1.5
const SERVE_DELAY = 1.2
const SERVE_GAP = 1
const ARROW_LENGTH = 12
const OUT_MARGIN = 12

const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10
const FINALE_TEXT_SECONDS = 2
const POINTS_NORMAL = 1
const POINTS_FINALE = 2
const CONCEDE_PENALTY = 1
const BALLS_NORMAL = 1
const BALLS_CROWD = 2
const BALLS_EXTRA_FINALE = 1
const BALLS_EXTRA_LAST = 2

// Pseudo de 8 lettres au plus (PROTOCOL §10.3) : 9 px de haut avec son fond.
const TAG_HALF_H = 5
const TAG_GAP = 2
const POPUP_DEPTH = 14
const WALL_THICK = 3
const MESSAGE_ALPHA = 0.45
const GOAL_LINE_ALPHA = 0.35
const GHOST_ALPHA = 0.35
const TRAIL_STEPS = 3
const TRAIL_GAP_SECONDS = 0.02
const BLINK_PER_SECOND = 4
const CENTER_RING = 22
const DASH_LENGTH = 4
const DASH_GAP = 4
const FINALE_TEXT_OFFSET = 14

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

const BOT_DEADBAND = 2
const BOT_MISS_EXTRA = 8
const HASH_MUL_BALL = 12.9898
const HASH_MUL_HIT = 78.233
const HASH_MUL_ID = 37.719
const HASH_SCALE = 43758.5453

const BALL_SPRITE = ['.www.', 'wwwww', 'wwwww', 'wwwww', '.www.']

function fieldRect(a) {
  return a.players.length >= ARENA_FROM_PLAYERS ? FIELD_ARENA : FIELD_DUEL
}

// Gauche et droite : la raquette glisse en vertical ; bas et haut : en horizontal.
function isVertical(k) {
  return k < 2
}

// Les côtés 0 à n-1 ont un gardien ; celui dont le côté d'en face est un mur a la raquette allongée.
function paddleLength(a, side) {
  const base = PADDLE_LENGTHS[a.opt.paddle] || PADDLE_LENGTHS.normales
  const n = a.players.length
  return side < n && (side ^ 1) >= n ? base * wallFacingStretch(a) : base
}

// La rallonge suit le nombre de balles : avec une seule, le mur gêne moins le gardien du bas.
function wallFacingStretch(a) {
  return a.opt.multi ? WALL_FACING_STRETCH : WALL_FACING_STRETCH_SINGLE
}

// NOTE 2026-11 : un échange dure 3 à 4 touches ; repartie chaque fois à la vitesse de départ, la balle ne dépassait
// guère 150 px/s et l'accélération promise ne se sentait pas. Le service gagne donc en vitesse au fil de la manche.
function startSpeed(a) {
  return (BALL_SPEED_BASE + BALL_SPEED_PER_LEVEL * a.opt.speed) * (1 + SERVE_RAMP * roundProgress(a))
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function centerOf(a) {
  const f = fieldRect(a)
  return { x: f.x + f.w / 2, y: f.y + f.h / 2 }
}

// Coordonnée le long du côté k : y pour gauche et droite, x pour bas et haut.
function alongOf(k, x, y) {
  return isVertical(k) ? y : x
}

function alongRange(a, k) {
  const f = fieldRect(a)
  return isVertical(k) ? { lo: f.y, hi: f.y + f.h } : { lo: f.x, hi: f.x + f.w }
}

// Distance entre la ligne du côté k et le point, comptée vers l'intérieur du terrain.
function depthOf(a, k, x, y) {
  const f = fieldRect(a)
  if (k === 0) return x - f.x
  if (k === 1) return f.x + f.w - x
  if (k === 2) return f.y + f.h - y
  return y - f.y
}

function pointAt(a, k, along, depth) {
  const f = fieldRect(a)
  if (k === 0) return { x: f.x + depth, y: along }
  if (k === 1) return { x: f.x + f.w - depth, y: along }
  if (k === 2) return { x: along, y: f.y + f.h - depth }
  return { x: along, y: f.y + depth }
}

function makePaddle(a, k) {
  const range = alongRange(a, k)
  return { side: k, pos: (range.lo + range.hi) / 2, flashT: 0 }
}

function initState(a) {
  // Les côtés sont tirés au sort : personne ne choisit sa place (B3).
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const owners = SIDES.map(function (side, k) {
    return k < order.length ? order[k] : NO_OWNER
  })
  return {
    owners: owners,
    paddles: a.players.map(function (p) {
      return makePaddle(a, owners.indexOf(p.id))
    }),
    balls: [],
    nextBallId: 0,
    server: NO_OWNER,
    told: false,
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

// Gauche du téléphone = vers le haut pour les raquettes verticales, vers la gauche pour les autres.
function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, isVertical(s.paddles[p.id].side) ? 'GAUCHE : MONTER' : 'GAUCHE / DROITE')
  })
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

// NOTE 2026-11 : dès 3 joueurs, deux balles d'emblée. Avec une seule, un joueur pouvait passer 11 à 15 s sans
// qu'aucune balle vienne vers lui (D5). La finale en ajoute une, les 10 dernières secondes une de plus.
function targetBalls(s, a) {
  if (!a.opt.multi) return BALLS_NORMAL
  const base = a.players.length >= ARENA_FROM_PLAYERS ? BALLS_CROWD : BALLS_NORMAL
  if (!s.finale) return base
  return base + (a.timeLeft <= LAST_SECONDS ? BALLS_EXTRA_LAST : BALLS_EXTRA_FINALE)
}

// Le gardien qui vient d'encaisser sert ; sinon un joueur tiré au sort. Le serveur compte comme dernier toucheur :
// sans cela, une balle qui file droit au but ne rapporte rien et une manche peut finir sans aucun point (E4).
function serveSpot(s, a, serverId) {
  const pad = s.paddles[serverId]
  return pointAt(a, pad.side, pad.pos, PADDLE_THICK + BALL_RADIUS + SERVE_GAP)
}

// Un joueur qui tient déjà une balle en attente n'en reçoit pas une seconde : deux balles collées se confondraient.
function pickServer(s, a) {
  const free = a.players.filter(function (p) {
    return !s.balls.some(function (b) {
      return b.wait > 0 && b.last === p.id
    })
  })
  if (free.length === 0) return NO_OWNER
  if (free.some(function (p) { return p.id === s.server })) return s.server
  return free[a.randInt(0, free.length - 1)].id
}

// NOTE 2026-11 : on sert vers le but d'en face ; quand en face il n'y a qu'un mur (le joueur du bas à 3) ou un
// absent, vers un adversaire présent tiré au sort. Avant, ce joueur servait dans le mur, la balle lui revenait,
// et il finissait la manche avec un quart de points en moins que les deux autres (B3).
function serveTarget(s, a, side) {
  const facing = s.owners[side ^ 1]
  if (facing !== NO_OWNER && a.connected(a.players[facing])) return side ^ 1
  const others = a.players.filter(function (p) { return s.paddles[p.id].side !== side })
  const awake = others.filter(function (p) { return a.connected(p) })
  const pool = awake.length > 0 ? awake : others
  return s.paddles[pool[a.randInt(0, pool.length - 1)].id].side
}

function serveAngle(s, a, serverId) {
  const side = s.paddles[serverId].side
  const target = serveTarget(s, a, side)
  const range = alongRange(a, target)
  const goal = pointAt(a, target, (range.lo + range.hi) / 2, 0)
  const from = serveSpot(s, a, serverId)
  const normal = (goal.x - from.x) * SIDES[side].nx + (goal.y - from.y) * SIDES[side].ny
  const along = isVertical(side) ? goal.y - from.y : goal.x - from.x
  const angle = Math.atan2(along, normal) + (a.rand() * 2 - 1) * SERVE_SPREAD
  return a.clamp(angle, -MAX_BOUNCE_ANGLE, MAX_BOUNCE_ANGLE)
}

// La balle attend sur la raquette du serveur, flèche visible, avant de partir (E11).
function makeBall(s, a) {
  const serverId = pickServer(s, a)
  if (serverId === NO_OWNER) return null
  const dir = aimFrom(s.paddles[serverId].side, 1, serveAngle(s, a, serverId))
  const speed = startSpeed(a)
  const spot = serveSpot(s, a, serverId)
  s.server = NO_OWNER
  const ball = {
    id: s.nextBallId,
    x: spot.x,
    y: spot.y,
    vx: dir.x * speed,
    vy: dir.y * speed,
    speed: speed,
    wait: s.nextBallId === 0 ? FIRST_SERVE_DELAY : SERVE_DELAY,
    last: serverId,
    hits: 0,
  }
  s.nextBallId += 1
  return ball
}

function spawnBalls(s, a) {
  if (s.balls.length >= targetBalls(s, a)) return
  const ball = makeBall(s, a)
  if (ball !== null) s.balls.push(ball)
}

// Un joueur parti garde sa raquette immobile : son but reste ouvert, la partie continue (B7).
function movePaddle(s, a, p) {
  const pad = s.paddles[p.id]
  pad.flashT = Math.max(0, pad.flashT - a.dt)
  if (!a.connected(p)) return
  const x = a.clamp(a.input(p).x, -1, 1)
  const half = paddleLength(a, pad.side) / 2
  const range = alongRange(a, pad.side)
  pad.pos = a.clamp(pad.pos + x * PADDLE_SPEED * a.dt, range.lo + half, range.hi - half)
}

// Direction qui fait un angle donné avec la normale du côté k : inward = 1 s'éloigne du côté, -1 y va.
function aimFrom(k, inward, angle) {
  const axisX = isVertical(k) ? 0 : 1
  return {
    x: SIDES[k].nx * inward * Math.cos(angle) + axisX * Math.sin(angle),
    y: SIDES[k].ny * inward * Math.cos(angle) + (1 - axisX) * Math.sin(angle),
  }
}

function touchesPaddle(s, a, ball, k, owner) {
  const reach = paddleLength(a, k) / 2 + BALL_RADIUS
  return Math.abs(alongOf(k, ball.x, ball.y) - s.paddles[owner].pos) <= reach
}

function bouncePaddle(s, a, ball, k, owner) {
  const pad = s.paddles[owner]
  const offset = a.clamp((alongOf(k, ball.x, ball.y) - pad.pos) / (paddleLength(a, pad.side) / 2), -1, 1)
  const dir = aimFrom(k, 1, offset * MAX_BOUNCE_ANGLE)
  ball.hits += 1
  ball.speed = Math.min(BALL_SPEED_MAX, ball.speed * SPEED_GAIN)
  ball.vx = dir.x * ball.speed
  ball.vy = dir.y * ball.speed
  const spot = pointAt(a, k, alongOf(k, ball.x, ball.y), PADDLE_THICK + BALL_RADIUS)
  ball.x = spot.x
  ball.y = spot.y
  ball.last = owner
  pad.flashT = FLASH_SECONDS
  playSfx(s, a, 'bounce')
  a.burst(ball.x, ball.y, a.players[owner].color, 6)
  a.shake(1, 0.08)
  a.rumble(owner, 60)
}

function bounceWall(s, a, ball, k) {
  const vn = ball.vx * SIDES[k].nx + ball.vy * SIDES[k].ny
  ball.vx -= 2 * vn * SIDES[k].nx
  ball.vy -= 2 * vn * SIDES[k].ny
  const spot = pointAt(a, k, alongOf(k, ball.x, ball.y), BALL_RADIUS)
  ball.x = spot.x
  ball.y = spot.y
  playSfx(s, a, 'bounce')
  a.burst(ball.x, ball.y, 'blue', 3)
}

function award(s, a, scorerId) {
  const points = s.finale ? POINTS_FINALE : POINTS_NORMAL
  const pad = s.paddles[scorerId]
  const at = pointAt(a, pad.side, pad.pos, POPUP_DEPTH)
  a.addScore(scorerId, points)
  a.popup(at.x, at.y, '+' + points, a.players[scorerId].color)
  playSfx(s, a, 'coin')
  a.rumble(scorerId, 120)
}

// Le gardien perd un point (jamais sous zéro, E5) ; le dernier à avoir touché la balle marque, sauf contre son camp.
function concede(s, a, ball, k) {
  const keeper = s.owners[k]
  const range = alongRange(a, k)
  const at = pointAt(a, k, a.clamp(alongOf(k, ball.x, ball.y), range.lo, range.hi), POPUP_DEPTH)
  a.setScore(keeper, Math.max(0, a.score(keeper) - CONCEDE_PENALTY))
  a.popup(at.x, at.y, '-' + CONCEDE_PENALTY, 'white')
  playSfx(s, a, 'hit')
  a.shake(3, 0.2)
  a.burst(at.x, at.y, a.players[keeper].color, 14)
  a.rumble(keeper, 200)
  s.server = keeper
  if (ball.last !== NO_OWNER && ball.last !== keeper) award(s, a, ball.last)
}

// Renvoie le côté où la balle vient d'entrer dans le but, ou -1 ; traite au passage murs et raquettes.
function collideSides(s, a, ball) {
  for (let k = 0; k < SIDES.length; k++) {
    const vn = ball.vx * SIDES[k].nx + ball.vy * SIDES[k].ny
    const depth = depthOf(a, k, ball.x, ball.y)
    const owner = s.owners[k]
    if (vn >= 0) continue
    if (owner === NO_OWNER) {
      if (depth <= BALL_RADIUS) bounceWall(s, a, ball, k)
    } else if (depth > 0 && depth <= PADDLE_THICK + BALL_RADIUS && touchesPaddle(s, a, ball, k, owner)) {
      bouncePaddle(s, a, ball, k, owner)
    } else if (depth < -BALL_RADIUS) {
      return k
    }
  }
  return -1
}

function isLost(a, ball) {
  return ball.x < -OUT_MARGIN || ball.x > a.W + OUT_MARGIN || ball.y < -OUT_MARGIN || ball.y > a.H + OUT_MARGIN
}

// Retourne false quand la balle quitte le jeu (but marqué ou sortie de secours).
function stepBall(s, a, ball) {
  if (ball.wait > 0) {
    // Collée à la raquette du serveur, la balle suit ses déplacements : il choisit d'où il sert.
    const spot = serveSpot(s, a, ball.last)
    ball.x = spot.x
    ball.y = spot.y
    ball.wait = Math.max(0, ball.wait - a.dt)
    if (ball.wait === 0) playSfx(s, a, 'jump')
    return true
  }
  ball.x += ball.vx * a.dt
  ball.y += ball.vy * a.dt
  const goal = collideSides(s, a, ball)
  if (goal >= 0) concede(s, a, ball, goal)
  return goal < 0 && !isLost(a, ball)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  a.players.forEach(function (p) {
    movePaddle(s, a, p)
  })
  s.balls = s.balls.filter(function (ball) {
    return stepBall(s, a, ball)
  })
  spawnBalls(s, a)
}

// Bleu au repos ; rouge qui clignote à 2 Hz sur les dernières secondes (D7). Aucun joueur ne porte le rouge à 4 joueurs au plus (B5).
function borderColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * BLINK_PER_SECOND) % 2 !== 0) return 'blue'
  return 'red'
}

function wallRect(a, k) {
  const f = fieldRect(a)
  if (k === 0) return { x: f.x - WALL_THICK, y: f.y, w: WALL_THICK, h: f.h }
  if (k === 1) return { x: f.x + f.w, y: f.y, w: WALL_THICK, h: f.h }
  if (k === 2) return { x: f.x, y: f.y + f.h, w: f.w, h: WALL_THICK }
  return { x: f.x, y: f.y - WALL_THICK, w: f.w, h: WALL_THICK }
}

function drawSides(s, g, a) {
  const color = borderColor(a)
  s.owners.forEach(function (owner, k) {
    const r = wallRect(a, k)
    if (owner === NO_OWNER) {
      g.glow(true)
      g.rect(r.x, r.y, r.w, r.h, color)
      g.glow(false)
      return
    }
    // Ligne de but discrète à la couleur du gardien : chacun sait quel but il défend (B4).
    g.alpha(GOAL_LINE_ALPHA)
    g.rect(r.x, r.y, r.w, r.h, a.players[owner].color)
    g.alpha(1)
  })
  const f = fieldRect(a)
  g.rect(f.x - WALL_THICK, f.y - WALL_THICK, WALL_THICK, WALL_THICK, color)
  g.rect(f.x + f.w, f.y - WALL_THICK, WALL_THICK, WALL_THICK, color)
  g.rect(f.x - WALL_THICK, f.y + f.h, WALL_THICK, WALL_THICK, color)
  g.rect(f.x + f.w, f.y + f.h, WALL_THICK, WALL_THICK, color)
}

function drawField(s, g, a) {
  const f = fieldRect(a)
  const c = centerOf(a)
  g.rect(f.x, f.y, f.w, f.h, 'panel')
  g.alpha(MESSAGE_ALPHA)
  g.ring(Math.round(c.x), Math.round(c.y), CENTER_RING, 'gray')
  if (a.players.length < ARENA_FROM_PLAYERS) {
    for (let y = f.y + DASH_GAP; y < f.y + f.h - DASH_LENGTH; y += DASH_LENGTH + DASH_GAP) {
      if (Math.abs(y - c.y) > CENTER_RING) g.rect(Math.round(c.x), y, 1, DASH_LENGTH, 'gray')
    }
  }
  g.text(String(a.opt.message), Math.round(c.x), Math.round(c.y) - 3, 'gray', { align: 'center' })
  g.alpha(1)
  drawSides(s, g, a)
}

function paddleRect(s, a, pid) {
  const pad = s.paddles[pid]
  const f = fieldRect(a)
  const len = paddleLength(a, pad.side)
  const lo = Math.round(pad.pos - len / 2)
  if (pad.side === 0) return { x: f.x, y: lo, w: PADDLE_THICK, h: len }
  if (pad.side === 1) return { x: f.x + f.w - PADDLE_THICK, y: lo, w: PADDLE_THICK, h: len }
  if (pad.side === 2) return { x: lo, y: f.y + f.h - PADDLE_THICK, w: len, h: PADDLE_THICK }
  return { x: lo, y: f.y, w: len, h: PADDLE_THICK }
}

function drawPaddle(s, g, a, p) {
  const r = paddleRect(s, a, p.id)
  const hit = s.paddles[p.id].flashT > 0
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.glow(true)
  g.rect(r.x, r.y, r.w, r.h, hit ? 'white' : p.color)
  g.glow(false)
  // Encoche centrale : le joueur voit d'où partent les renvois droits.
  g.rect(Math.round(r.x + r.w / 2) - 1, Math.round(r.y + r.h / 2) - 1, 2, 2, 'bg')
  g.alpha(1)
}

function drawWaitingBall(g, a, ball) {
  const ux = ball.vx / ball.speed
  const uy = ball.vy / ball.speed
  const x = Math.round(ball.x)
  const y = Math.round(ball.y)
  g.alpha(Math.floor(ball.wait * BLINK_PER_SECOND) % 2 === 0 ? 1 : MESSAGE_ALPHA)
  g.line(x, y, Math.round(x + ux * ARROW_LENGTH), Math.round(y + uy * ARROW_LENGTH), 'white')
  g.sprite(BALL_SPRITE, x - 2, y - 2)
  g.alpha(1)
}

// La traîne prend la couleur du dernier joueur qui a touché la balle : on voit qui marquera.
function drawBall(g, a, ball) {
  if (ball.wait > 0) {
    drawWaitingBall(g, a, ball)
    return
  }
  if (ball.last !== NO_OWNER) {
    for (let k = 1; k <= TRAIL_STEPS; k++) {
      g.alpha(0.7 / k)
      const tx = Math.round(ball.x - ball.vx * k * TRAIL_GAP_SECONDS) - 1
      const ty = Math.round(ball.y - ball.vy * k * TRAIL_GAP_SECONDS) - 1
      g.rect(tx, ty, 3, 3, a.players[ball.last].color)
    }
    g.alpha(1)
  }
  g.glow(true)
  g.sprite(BALL_SPRITE, Math.round(ball.x) - 2, Math.round(ball.y) - 2)
  g.glow(false)
}

// NOTE 2026-11 : le pseudo suit sa raquette toute la manche (B6), plus seulement 3 s. À gauche et à droite, il
// se pose dans la marge, au-dessus de la raquette (au-dessous en haut du terrain) ; en bas et en haut, juste
// devant elle. Dessiné avant les balles, il ne cache jamais une balle, et deux pseudos ne se croisent pas (L4).
function tagSpot(a, pad) {
  if (!isVertical(pad.side)) return pointAt(a, pad.side, pad.pos, PADDLE_THICK + TAG_GAP + TAG_HALF_H)
  const half = paddleLength(a, pad.side) / 2
  const margin = -(fieldRect(a).x + WALL_THICK) / 2
  const above = pad.pos - half - TAG_GAP - TAG_HALF_H
  const along = above >= a.top + TAG_HALF_H ? above : pad.pos + half + TAG_GAP + TAG_HALF_H
  return pointAt(a, pad.side, along, margin)
}

function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const at = tagSpot(a, s.paddles[p.id])
    g.tag(p, Math.round(at.x), Math.round(at.y))
  })
}

function drawFinaleText(s, g, a) {
  if (s.finaleT <= 0) return
  const c = centerOf(a)
  g.glow(true)
  g.text('POINTS DOUBLES', Math.round(c.x), Math.round(c.y) + FINALE_TEXT_OFFSET, 'white', { align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawField(s, g, a)
  drawTags(s, g, a)
  s.balls.forEach(function (ball) {
    drawBall(g, a, ball)
  })
  a.players.forEach(function (p) {
    drawPaddle(s, g, a, p)
  })
  drawFinaleText(s, g, a)
}

// Pseudo-hasard pur (balle, rebond, joueur) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(ball, p) {
  const n = Math.sin(ball.id * HASH_MUL_BALL + ball.hits * HASH_MUL_HIT + p.id * HASH_MUL_ID) * HASH_SCALE
  return (n - Math.floor(n)) * 2 - 1
}

// Balle en jeu qui atteindra le plus tôt la raquette du côté k, avec son temps d'arrivée.
function incomingBall(s, a, k) {
  let best = null
  s.balls.forEach(function (ball) {
    const vn = ball.vx * SIDES[k].nx + ball.vy * SIDES[k].ny
    if (ball.wait > 0 || vn >= 0) return
    const time = Math.max(0, depthOf(a, k, ball.x, ball.y) - PADDLE_THICK - BALL_RADIUS) / -vn
    if (best === null || time < best.time) best = { ball: ball, time: time }
  })
  return best
}

// Le robot anticipe le point d'arrivée en ligne droite, avec une erreur qui lui fait rater environ une balle sur cinq.
function botInput(s, p, a) {
  const pad = s.paddles[p.id]
  const range = alongRange(a, pad.side)
  const threat = incomingBall(s, a, pad.side)
  let target = (range.lo + range.hi) / 2
  if (threat !== null) {
    const b = threat.ball
    const guess = alongOf(pad.side, b.x, b.y) + alongOf(pad.side, b.vx, b.vy) * threat.time
    target = a.clamp(guess, range.lo, range.hi) + botNoise(b, p) * (paddleLength(a, pad.side) / 2 + BOT_MISS_EXTRA)
  }
  const diff = target - pad.pos
  if (Math.abs(diff) <= BOT_DEADBAND) return { x: 0 }
  return { x: diff < 0 ? -1 : 1 }
}

Arcadian.game({
  title: 'Raquette Party',
  tagline: 'Défends ton but et marque dans celui des autres : la balle accélère',
  players: { min: 2, max: 4 },
  controls: 'lr',
  duration: 90,
  genre: ['sport', 'reflexe'],
  tags: ['raquette', 'balle', 'neon', 'multi-balles'],
  // SPEC §18 : le dernier à toucher la balle marque (award), et une raquette de côté monte avec la flèche gauche
  // (tellControls, « GAUCHE : MONTER »).
  howto: {
    aim: 'Termine la manche avec le plus de points',
    pad: { lr: 'Bouger ta raquette' },
    tips: ['Touche la balle en dernier : le but est pour toi', 'Sur les côtés, la flèche gauche fait monter ta raquette'],
  },
  options: {
    message:{ label: 'Message', type: 'text', max: 16, default: 'SMASH' },
    speed: { label: 'Vitesse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    paddle: { label: 'Raquettes', type: 'choice', choices: ['petites', 'normales', 'grandes'], default: 'normales' },
    multi: { label: 'Multi-balles', type: 'toggle', default: true, labels: { true: 'Plusieurs balles', false: 'Une balle' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
