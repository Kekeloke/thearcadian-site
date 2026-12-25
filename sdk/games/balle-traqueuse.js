// Balle Traqueuse : jeu officiel Arcadian.
// Rôle : de 2 à 8 Gardiens dans une arène ronde ; une balle-œil fonce sur celui dont elle prend la couleur,
// A au bon moment la renvoie vers qui vise le stick ; raté, on devient un Souffle jusqu'à la reprise suivante.
// Contrat : sdk/SPEC.md v1.6 (a.announce, a.award, a.sfx avec step) ; reprises de 40 s au plus (B11), pseudo de
// chacun à chaque image (B6). Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ;
// hasard par a.rand() seulement ; draw et bot ne font que lire.
// Testé par : npm run validate -- sdk/games/balle-traqueuse.js ; scripts/test-sdk.js ; npm run shots -- balle-traqueuse.

// Arène : un seul rayon pour tous les effectifs, des Gardiens plus petits au-delà de 4 (B10).
const ARENA_R = 76
const ARENA_MIN_R = 46
const MELT_STEP = 6
const MELT_EVERY = 8
const GUARD_R_BIG = 7
const GUARD_R_SMALL = 5
const SMALL_FROM = 5
const START_RATIO = 0.62
const MOVE_SPEED = 62
const GHOST_SPEED = 80
const DEAD_ZONE = 0.2

// Balle : vitesse de départ selon l'option, x 1,12 à chaque renvoi, plafonnée.
const BALL_R = 4
const BALL_R_GIANT = 6
const BALL_START_BASE = 55
const BALL_START_PER_LEVEL = 15
const BALL_MAX = 260
const ACCEL = 1.12
const ACCEL_GIANT = 1.18
const GIANT_SLOW = 0.8
const FLASH_FAST = 1.5
// E11 : vers toute nouvelle cible, 0,6 s de vol au moins, 0,5 s quand la balle file à pleine vitesse ;
// au service, 0,8 s de visée immobile. NOTE 2026-11 : sans ce plancher, deux Gardiens collés se renvoyaient
// la balle six fois par seconde (essai des robots : 700 renvois chacun en 120 s) et un duel ne finissait jamais.
// NOTE 2026-11 (revue) : le plancher rapide était à 0,45 s, sous le demi-seconde d'E11 ; un duel cède désormais
// par l'accélération et la surchauffe, pas par un vol trop court pour réagir avec 150 ms de latence (C11).
const MIN_FLIGHT = 0.6
const MIN_FLIGHT_FAST = 0.5
// La balle doit avoir quitté le bouclier avant d'être renvoyée : fenêtre de 0,3 s au moins (C11).
const RETURN_AFTER = 0.15
const FLY_FLOOR = 30
const SERVE_LOCK = 0.8
// Au renvoi, la balle part d'abord dans l'axe du stick puis vire vers sa cible : on voit qui l'a envoyée.
const LAUNCH_KICK = 0.8
const LAUNCH_KICK_BOUNCE = 1.5
const KICK_DECAY = 4

// Frappe (C11) : appuyer quand la balle est à 0,32 s ou moins la renvoie aussitôt ; plus tôt, le bouclier
// tient 0,4 s puis la garde tombe 0,5 s, et 1,1 s si aucune balle ne visait le Gardien.
// NOTE 2026-11 : avec la même garde pour tous, un marteleur renvoyait 4 balles sur 5, autant qu'un robot
// qui vise le bon moment (essai hors projet, 2 à 8 joueurs) ; appuyer sans être visé coûte donc plus cher (L2).
const HIT_EARLY = 0.32
const GUARD_SECONDS = 0.4
const WHIFF_DOWN = 0.5
const WHIFF_IDLE_DOWN = 1.1
const DENY_SECONDS = 0.2

// Souffles : une petite poussée de côté, 15 degrés au plus, une fois toutes les 2 s.
const BLOW_RANGE = 22
const BLOW_KICK = 0.27
const BLOW_COOL = 2
const PUFF_COOL = 0.5
const PUFF_SECONDS = 0.3

// Reprises (B11) : 40 s au plus, surchauffe après 25 s, 2,5 s de pause entre deux.
const PAUSE_SECONDS = 2.5
const OVERHEAT_AT = 25
const OVERHEAT_GAIN = 10
const REP_MAX = 40
const DOUBLE_LAST = 30
const DOUBLE_MIN_ALIVE = 3
// Deux balles servies côte à côte, de part et d'autre du centre.
const DOUBLE_SHIFT = 8
const DUEL_DIST = 56
const DUEL_CALL = 3
const DUEL_ALIVE_FROM = 3
const FINALE_FROM = 2 / 3
const LAST_SECONDS = 10

const POINTS_PARRY = 1
const POINTS_KILL = 1
const POINTS_GHOST = 2
const POINTS_LAST = 3
const POINTS_SHARE = 1

// G8 : deux annonces espacées de 3 s au moins ; H2 : 6 sons par seconde au plus ; H6 : note de 0 à 12.
const ANNOUNCE_GAP = 3.1
// Une annonce qui attend plus de 1,5 s ne parle plus de ce qui se passe : on la laisse tomber.
const ANNOUNCE_STALE = 1.5
// En duel, le dernier debout se voit tout seul : l'annonce ne sert qu'à partir de 3 joueurs.
const LAST_STANDING_FROM = 3
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const STEP_MAX = 12
const AWARD_EVERY = 60
const AWARD_LAST = 1

const RUMBLE_TARGET_MS = 80
const RUMBLE_OUT_MS = 250
const RUMBLE_HIT_MS = 60
const BURST_PARRY = 10
const BURST_OUT = 18
const BURST_BLOW = 6
const SHAKE_PARRY = 2
const SHAKE_PARRY_SECONDS = 0.1
const SHAKE_OUT = 5
const SHAKE_OUT_SECONDS = 0.25
const POPUP_RISE = 10

// Dessin : trace calculée depuis la vitesse (aucun tableau dans s), bord qui pulse à 2 Hz en fin de manche (F14).
const TRAIL_COPIES = 3
const TRAIL_STEP_SECONDS = 0.02
const TRAIL_ALPHA = 0.4
const PUPIL_RATIO = 0.45
// Bord de l'œil à la couleur de la cible : 2 pixels, lisible de loin même pour la petite balle.
const EYE_RIM = 2
const TARGET_RING_GAP = 4
const SHIELD_GAP = 3
const DENY_MARK = 2
const AIM_REACH = 4
const LOCK_BLINK_RATE = 8
const EDGE_BLINK_RATE = 4
const GHOST_ALPHA = 0.45
const FLOOR_ALPHA = 0.35
const BANNER_DROP = 40
const SPOKES = 6
const TAG_DROP = 9
const TAG_LINE = 8
const TAG_TRIES = 6
// Demi-hauteur du pseudo, fond compris : g.tag l'écrit de y - 3 à y + 2 (police de 5 pixels).
const TAG_HALF = 4
// g.tag n'écrit que les 8 premières lettres du pseudo (PROTOCOL.md, bandeau et pseudos).
const TAG_CHARS = 8
const GLYPH_WIDTH = 6
const CROWN_RISE = 4
// Couleurs du 5e et du 8e joueur (SPEC §7) : le bord ne les prend que si personne ne les porte (B5).
const RED_PLAYER_HEX = '#ff1744'
const ORANGE_PLAYER_HEX = '#ff6b35'

// Robot : il frappe à 0,22 s de l'impact et rate une volée sur six, tirée de l'état sans a.rand.
const BOT_HIT = 0.22
const BOT_AIM_AT = 0.45
const BOT_MISS_EVERY = 6
const BOT_MISS_MUL = 7
const BOT_EDGE_RATIO = 0.7
const BOT_FLEE_RANGE = 40
const BOT_BLOW_RANGE = 16

// La première reprise est toujours classique : on apprend le geste avant les variantes (T10).
const VARIANTS = ['CLASSIQUE', 'BALLE GEANTE', 'BALLE ECLAIR', 'REBONDS', 'ARENE QUI FOND']
const V_CLASSIC = 0
const V_GIANT = 1
const V_FLASH = 2
const V_BOUNCE = 3
const V_MELT = 4

// Titres de fin de manche (E15), dans l'ordre où on les attribue : chacun va à un joueur différent.
const AWARDS = [
  ['INTOUCHABLE', 'wins'],
  ['ROI DU RENVOI', 'parries'],
  ["TIREUR D'ELITE", 'kills'],
  ['ROI DU DUEL', 'duel'],
  ['SOUFFLEUR FOU', 'ghostKills'],
  ['CIBLE FAVORITE', 'targeted'],
  ['REFLEXE ECLAIR', 'bestSpeed'],
]
const AWARD_GHOST = 'FANTOME FIDELE'
const AWARD_REST = 'BELLE RESISTANCE'

const CROWN = ['y.y.y', 'yyyyy']

function arenaX(a) {
  return a.W / 2
}

function arenaY(a) {
  return a.top + (a.H - a.top) / 2
}

function guardR(a) {
  return a.players.length >= SMALL_FROM ? GUARD_R_SMALL : GUARD_R_BIG
}

function ballR(s) {
  return s.rep.variant === V_GIANT ? BALL_R_GIANT : BALL_R
}

function killDist(s, a) {
  return guardR(a) + ballR(s) - 1
}

function startSpeed(s, a) {
  const base = BALL_START_BASE + BALL_START_PER_LEVEL * a.opt.speed
  if (s.rep.variant === V_GIANT) return base * GIANT_SLOW
  if (s.rep.variant === V_FLASH) return Math.min(BALL_MAX, base * FLASH_FAST)
  return base
}

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function isAlive(s, a, i) {
  return !s.gs[i].out && a.connected(i)
}

function aliveIds(s, a) {
  return a.players
    .filter(function (p) {
      return isAlive(s, a, p.id)
    })
    .map(function (p) {
      return p.id
    })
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

// Une annonce trop proche de la précédente attend son tour (G8) ; seule la plus récente reste en attente.
// Une annonce durable (POINTS X2, vrai jusqu'au bout) ne périme pas et aucun moment ne la remplace.
// NOTE 2026-11 : sans cela, POINTS X2 se perdait derrière l'annonce d'une reprise dans près d'une manche sur deux
// (58 sur 125, essai des robots de 2 à 8 joueurs) : le dernier tiers commençait sans être annoncé (T8).
function announce(s, a, text, color, lasting) {
  if (a.t - s.annLast >= ANNOUNCE_GAP) {
    a.announce(text, color)
    s.annLast = a.t
    s.annQ = null
  } else if (s.annQ === null || !s.annQ.lasting || lasting === true) {
    s.annQ = { text: text, color: color, at: a.t, lasting: lasting === true }
  }
}

function flushAnnounce(s, a) {
  if (s.annQ === null) return
  if (!s.annQ.lasting && a.t - s.annQ.at > ANNOUNCE_STALE) s.annQ = null
  else if (a.t - s.annLast >= ANNOUNCE_GAP) announce(s, a, s.annQ.text, s.annQ.color, s.annQ.lasting)
}

function newGuard() {
  return {
    x: 0,
    y: 0,
    ax: 1,
    ay: 0,
    out: false,
    guardT: 0,
    coolT: 0,
    denyT: 0,
    puffT: 0,
    stats: { wins: 0, parries: 0, kills: 0, duel: 0, ghostKills: 0, targeted: 0, bestSpeed: 0, ghostT: 0 },
  }
}

function makeBall(s, a, shift) {
  return {
    x: arenaX(a) + shift,
    y: arenaY(a),
    kx: 0,
    ky: 0,
    speed: startSpeed(s, a),
    fly: 0,
    minT: MIN_FLIGHT,
    flightT: 0,
    target: -1,
    from: -1,
    lockT: SERVE_LOCK,
    combo: 0,
    duelN: 0,
    blower: -1,
  }
}

// Une variante différente de la précédente, tirée au sort (T10).
function pickVariant(s, a) {
  if (s.rep.n <= 1) return V_CLASSIC
  const k = a.randInt(0, VARIANTS.length - 2)
  return k >= s.rep.variant ? k + 1 : k
}

// Le meneur reçoit la première balle de chaque reprise (E6) ; sans meneur, un vivant au hasard.
function leaderId(s, a) {
  let best = -1
  let bestScore = 0
  a.players.forEach(function (p) {
    if (isAlive(s, a, p.id) && a.score(p) > bestScore) {
      best = p.id
      bestScore = a.score(p)
    }
  })
  return best
}

// À chaque reprise, chacun rejoint le cercle dans une gerbe à sa couleur : pas de saut sans effet (F11).
function placeGuards(s, a, fx) {
  // Un seul tirage : tout le cercle de départ tourne, personne n'est avantagé (B3).
  const offset = a.rand() * Math.PI * 2
  const n = Math.max(1, a.players.length)
  a.players.forEach(function (p) {
    const g = s.gs[p.id]
    const angle = offset + (p.id * Math.PI * 2) / n
    if (g.out) a.tell(p, 'A = FRAPPER')
    g.x = arenaX(a) + Math.cos(angle) * ARENA_R * START_RATIO
    g.y = arenaY(a) + Math.sin(angle) * ARENA_R * START_RATIO
    g.ax = -Math.cos(angle)
    g.ay = -Math.sin(angle)
    if (fx) a.burst(g.x, g.y, p.color, BURST_BLOW)
    g.out = false
    g.guardT = 0
    g.coolT = 0
    g.denyT = 0
    g.puffT = 0
  })
}

// La cible de l'autre balle, pour que deux balles ne visent pas le même Gardien quand on peut l'éviter.
function busyTarget(s, b) {
  let busy = -1
  s.balls.forEach(function (o) {
    if (o !== b) busy = o.target
  })
  return busy
}

function candidates(s, a, b, fromId) {
  const all = aliveIds(s, a).filter(function (id) {
    return id !== fromId
  })
  const free = all.filter(function (id) {
    return id !== busyTarget(s, b)
  })
  return free.length > 0 ? free : all
}

// Le vivant le plus proche de l'axe du stick de celui qui renvoie : on choisit qui on chambre (T13).
function aimedTarget(s, a, b, fromId) {
  const g = s.gs[fromId]
  let best = -1
  let bestDot = -Infinity
  candidates(s, a, b, fromId).forEach(function (id) {
    const o = s.gs[id]
    const d = a.dist(g.x, g.y, o.x, o.y)
    const dot = d > 0.001 ? ((o.x - g.x) * g.ax + (o.y - g.y) * g.ay) / d : 0
    if (dot > bestDot) {
      best = id
      bestDot = dot
    }
  })
  return best
}

function randomTarget(s, a, b) {
  const list = candidates(s, a, b, -1)
  return list.length > 0 ? a.pick(list) : -1
}

function retarget(s, a, b, id, lock) {
  const g = s.gs[id]
  b.target = id
  b.flightT = 0
  b.lockT = lock
  b.blower = -1
  // E11 : la vitesse de ce vol est bridée pour qu'il dure assez, même à bout portant ; plus la balle va vite,
  // plus le vol minimal raccourcit : les longs duels finissent par céder.
  const base = startSpeed(s, a)
  const k = a.clamp((b.speed - base) / Math.max(1, BALL_MAX - base), 0, 1)
  b.minT = a.lerp(MIN_FLIGHT, MIN_FLIGHT_FAST, k)
  const d0 = Math.max(0, a.dist(b.x, b.y, g.x, g.y) - killDist(s, a))
  b.fly = Math.min(b.speed, Math.max(FLY_FLOOR, d0 / b.minT))
  g.stats.targeted += 1
  a.rumble(id, RUMBLE_TARGET_MS)
}

function serve(s, a, b, id) {
  b.from = -1
  b.combo = 0
  b.kx = 0
  b.ky = 0
  b.duelN = 0
  retarget(s, a, b, id, SERVE_LOCK)
}

function startRep(s, a) {
  const rep = s.rep
  rep.n += 1
  rep.t = 0
  rep.pause = 0
  rep.meltT = 0
  rep.hot = false
  rep.arenaR = ARENA_R
  rep.variant = pickVariant(s, a)
  // init a déjà placé le cercle de la première reprise : le replacer ici ferait sauter les Gardiens (F11).
  if (rep.n > 1) placeGuards(s, a, true)
  const alive = aliveIds(s, a)
  const count = a.opt.double && a.timeLeft <= DOUBLE_LAST && alive.length >= DOUBLE_MIN_ALIVE ? 2 : 1
  s.balls = []
  for (let k = 0; k < count; k++) {
    const b = makeBall(s, a, (k * 2 - (count - 1)) * DOUBLE_SHIFT)
    s.balls.push(b)
    const lead = leaderId(s, a)
    const id = k === 0 && lead >= 0 ? lead : randomTarget(s, a, b)
    if (id >= 0) serve(s, a, b, id)
  }
  announce(s, a, count === 2 ? 'DOUBLE BALLE' : VARIANTS[rep.variant], 'white')
}

function initState(a) {
  const s = {
    gs: a.players.map(newGuard),
    balls: [],
    rep: { n: 0, t: 0, variant: V_CLASSIC, arenaR: ARENA_R, pause: 0, meltT: 0, hot: false },
    finale: false,
    last10: false,
    annLast: -ANNOUNCE_GAP,
    annQ: null,
    told: false,
    sfxFrames: [],
  }
  // La première reprise part au premier pas d'update : les effets (annonce, vibration) n'existent pas dans init.
  placeGuards(s, a)
  return s
}

function points(s, base) {
  return s.finale ? base * 2 : base
}

function curSpeed(b) {
  return b.flightT < b.minT ? b.fly : b.speed
}

// Secondes avant l'impact : la distance en ligne droite, jamais moins que ce qui reste du vol minimal.
function arrival(s, a, b) {
  const g = s.gs[b.target]
  const d = Math.max(0, a.dist(b.x, b.y, g.x, g.y) - killDist(s, a))
  return Math.max(b.minT - b.flightT, d / Math.max(1, curSpeed(b)))
}

// Renvoi possible : la balle a quitté le dernier bouclier et touche dans 0,32 s au plus (C11).
function canReturn(s, a, b) {
  return b.lockT <= 0 && b.flightT >= RETURN_AFTER && arrival(s, a, b) <= HIT_EARLY
}

function incoming(s, a, id) {
  let best = null
  s.balls.forEach(function (b) {
    if (b.target !== id || b.lockT > 0) return
    if (best === null || arrival(s, a, b) < arrival(s, a, best)) best = b
  })
  return best
}

function scoreAt(s, a, id, base, at) {
  const pts = points(s, base)
  a.addScore(id, pts)
  a.popup(at.x, at.y - POPUP_RISE, '+' + pts, a.players[id].color)
}

function parry(s, a, b, id) {
  const g = s.gs[id]
  const color = a.players[id].color
  g.stats.parries += 1
  g.stats.bestSpeed = Math.max(g.stats.bestSpeed, Math.round(b.speed))
  g.guardT = 0
  g.coolT = 0
  scoreAt(s, a, id, POINTS_PARRY, g)
  // T7 : la note monte d'un demi-ton à chaque renvoi de la série, jusqu'à 12.
  b.combo += 1
  playSfx(s, a, 'bounce', b.combo)
  a.burst(b.x, b.y, color, BURST_PARRY)
  a.shake(SHAKE_PARRY, SHAKE_PARRY_SECONDS)
  a.rumble(id, RUMBLE_HIT_MS)
  const sender = b.from
  const next = aimedTarget(s, a, b, id)
  b.speed = Math.min(BALL_MAX, b.speed * (s.rep.variant === V_GIANT ? ACCEL_GIANT : ACCEL))
  b.from = id
  const kick = (s.rep.variant === V_BOUNCE ? LAUNCH_KICK_BOUNCE : LAUNCH_KICK) * b.speed
  b.kx = g.ax * kick
  b.ky = g.ay * kick
  if (next < 0) return
  // Un duel : la balle revient à celui qui l'a envoyée, de près ; au troisième échange, toute la salle le sait.
  const close = a.dist(g.x, g.y, s.gs[next].x, s.gs[next].y) < DUEL_DIST
  b.duelN = next === sender && close ? b.duelN + 1 : 0
  // NOTE 2026-11 (revue) : seuls en lice, deux Gardiens sont forcément en duel ; l'annonce n'y apprenait rien et son
  // bandeau couvrait le centre de l'arène une reprise sur deux à 2 joueurs (aperçus). Elle ne sert qu'à 3 vivants ou plus.
  if (b.duelN === DUEL_CALL && aliveIds(s, a).length >= DUEL_ALIVE_FROM) announce(s, a, 'DUEL !', 'white')
  g.stats.duel = Math.max(g.stats.duel, b.duelN)
  s.gs[next].stats.duel = Math.max(s.gs[next].stats.duel, b.duelN)
  retarget(s, a, b, next, 0)
}

function knockOut(s, a, b) {
  const id = b.target
  const g = s.gs[id]
  const p = a.players[id]
  g.out = true
  g.guardT = 0
  g.coolT = 0
  // H3 : « lose » dit l'élimination, comme dans Sumo Néon ; « boom » reste aux explosions.
  playSfx(s, a, 'lose')
  a.shake(SHAKE_OUT, SHAKE_OUT_SECONDS)
  a.burst(g.x, g.y, p.color, BURST_OUT)
  a.rumble(id, RUMBLE_OUT_MS)
  a.tell(p, a.opt.ghosts ? 'FANTÔME : SOUFFLE !' : 'TOMBÉ : ATTENDS')
  // Le Souffle qui a dévié la balle pendant ce vol prend le mérite, sinon le dernier qui l'a frappée.
  if (b.blower >= 0 && b.blower !== id) {
    s.gs[b.blower].stats.ghostKills += 1
    scoreAt(s, a, b.blower, POINTS_GHOST, s.gs[b.blower])
  } else if (b.from >= 0 && b.from !== id) {
    s.gs[b.from].stats.kills += 1
    scoreAt(s, a, b.from, POINTS_KILL, s.gs[b.from])
  }
  b.speed = startSpeed(s, a)
  b.target = -1
  if (aliveIds(s, a).length < 2) return
  const nextId = randomTarget(s, a, b)
  if (nextId >= 0) serve(s, a, b, nextId)
}

// La balle ne quitte jamais l'arène ; avec REBONDS, elle ricoche sur le bord au lieu de le longer.
function keepInside(s, a, b) {
  const cx = arenaX(a)
  const cy = arenaY(a)
  const lim = s.rep.arenaR - ballR(s)
  const d = a.dist(b.x, b.y, cx, cy)
  if (d <= lim || d < 0.001) return
  const nx = (b.x - cx) / d
  const ny = (b.y - cy) / d
  b.x = cx + nx * lim
  b.y = cy + ny * lim
  const dot = b.kx * nx + b.ky * ny
  if (dot <= 0) return
  const k = s.rep.variant === V_BOUNCE ? 2 : 1
  b.kx -= k * dot * nx
  b.ky -= k * dot * ny
}

function stepBall(s, a, b) {
  if (b.target >= 0 && !isAlive(s, a, b.target)) {
    const id = randomTarget(s, a, b)
    if (id >= 0) serve(s, a, b, id)
    else b.target = -1
  }
  if (b.target < 0) return
  if (b.lockT > 0) {
    b.lockT = Math.max(0, b.lockT - a.dt)
    return
  }
  b.flightT += a.dt
  if (s.rep.hot) b.speed = Math.min(BALL_MAX, b.speed + OVERHEAT_GAIN * a.dt)
  const g = s.gs[b.target]
  const d = a.dist(b.x, b.y, g.x, g.y)
  const v = curSpeed(b)
  if (d > 0.001) {
    b.x += ((g.x - b.x) / d) * v * a.dt + b.kx * a.dt
    b.y += ((g.y - b.y) / d) * v * a.dt + b.ky * a.dt
  }
  const keep = Math.max(0, 1 - KICK_DECAY * a.dt)
  b.kx *= keep
  b.ky *= keep
  keepInside(s, a, b)
  if (g.guardT > 0 && canReturn(s, a, b)) parry(s, a, b, b.target)
  else if (b.flightT >= b.minT && a.dist(b.x, b.y, g.x, g.y) <= killDist(s, a)) knockOut(s, a, b)
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

// Vivant, A frappe : tout de suite si la balle est à portée, sinon il lève le bouclier (C8 : retour immédiat).
function swing(s, a, p) {
  const g = s.gs[p.id]
  if (g.coolT > 0) {
    g.denyT = DENY_SECONDS
    return
  }
  const b = incoming(s, a, p.id)
  if (b !== null && canReturn(s, a, b)) {
    parry(s, a, b, p.id)
    return
  }
  g.guardT = GUARD_SECONDS
  // L'anneau de cible dit à chacun quand frapper : appuyer sans être visé, c'est marteler (L2).
  g.coolT = GUARD_SECONDS + (targetBall(s, p.id) === null ? WHIFF_IDLE_DOWN : WHIFF_DOWN)
}

// Souffle, A pousse un peu la balle la plus proche, loin de lui (C4 : le même geste, frapper la balle).
function blow(s, a, p) {
  const g = s.gs[p.id]
  if (!a.opt.ghosts || g.coolT > 0) {
    g.denyT = DENY_SECONDS
    return
  }
  let best = null
  s.balls.forEach(function (b) {
    const d = a.dist(g.x, g.y, b.x, b.y)
    if (b.target >= 0 && b.lockT <= 0 && d < BLOW_RANGE && (best === null || d < a.dist(g.x, g.y, best.x, best.y))) best = b
  })
  g.puffT = PUFF_SECONDS
  if (best === null) {
    g.coolT = PUFF_COOL
    return
  }
  const d = Math.max(0.001, a.dist(g.x, g.y, best.x, best.y))
  best.kx += ((best.x - g.x) / d) * BLOW_KICK * best.speed
  best.ky += ((best.y - g.y) / d) * BLOW_KICK * best.speed
  best.blower = p.id
  g.coolT = BLOW_COOL
  a.burst(best.x, best.y, p.color, BURST_BLOW)
  playSfx(s, a, 'shoot')
}

// Filet de sécurité (E12) : un Gardien reste dans l'arène, un Souffle flotte au-dessus de toute l'arène d'origine.
function confineGuard(s, a, g) {
  const cx = arenaX(a)
  const cy = arenaY(a)
  const lim = (g.out ? ARENA_R : s.rep.arenaR) - guardR(a)
  const d = a.dist(g.x, g.y, cx, cy)
  if (d <= lim || d < 0.001) return
  g.x = cx + ((g.x - cx) * lim) / d
  g.y = cy + ((g.y - cy) * lim) / d
}

function stepGuard(s, a, p) {
  const g = s.gs[p.id]
  g.guardT = Math.max(0, g.guardT - a.dt)
  g.coolT = Math.max(0, g.coolT - a.dt)
  g.denyT = Math.max(0, g.denyT - a.dt)
  g.puffT = Math.max(0, g.puffT - a.dt)
  // B7 : un joueur parti reste inerte, la balle ne le vise plus (isAlive).
  if (!a.connected(p)) return
  const stick = readStick(a, p)
  if (stick.norm > 0) {
    g.ax = stick.x / stick.norm
    g.ay = stick.y / stick.norm
  }
  const speed = g.out ? GHOST_SPEED : MOVE_SPEED
  g.x += stick.x * speed * a.dt
  g.y += stick.y * speed * a.dt
  confineGuard(s, a, g)
  if (g.out) {
    g.stats.ghostT += a.dt
    if (a.pressed(p, 'a')) blow(s, a, p)
  } else if (a.pressed(p, 'a')) {
    swing(s, a, p)
  }
}

// Deux Gardiens qui se chevauchent s'écartent chacun de moitié ; pile superposés, sur l'axe horizontal (E13, I5).
function separateAll(s, a) {
  const reach = guardR(a) * 2
  for (let i = 0; i < a.players.length; i++) {
    for (let j = i + 1; j < a.players.length; j++) {
      if (!isAlive(s, a, i) || !isAlive(s, a, j)) continue
      const gi = s.gs[i]
      const gj = s.gs[j]
      const d = a.dist(gi.x, gi.y, gj.x, gj.y)
      if (d >= reach) continue
      const nx = d > 0.001 ? (gj.x - gi.x) / d : 1
      const ny = d > 0.001 ? (gj.y - gi.y) / d : 0
      const half = (reach - d) / 2
      gi.x -= nx * half
      gi.y -= ny * half
      gj.x += nx * half
      gj.y += ny * half
    }
  }
}

function endRep(s, a, alive) {
  if (alive.length === 1) {
    const id = alive[0]
    s.gs[id].stats.wins += 1
    scoreAt(s, a, id, POINTS_LAST, s.gs[id])
    if (a.players.length >= LAST_STANDING_FROM) announce(s, a, 'DERNIER DEBOUT', 'white')
  }
  // Au bout de 40 s, les survivants se partagent la prime (B11) : personne n'attend plus longtemps.
  if (alive.length > 1) {
    alive.forEach(function (id) {
      scoreAt(s, a, id, POINTS_SHARE, s.gs[id])
    })
  }
  if (alive.length > 0) playSfx(s, a, 'coin')
  s.balls = []
  s.rep.pause = PAUSE_SECONDS
}

function updateRep(s, a) {
  const rep = s.rep
  if (rep.n === 0) {
    startRep(s, a)
    return
  }
  if (rep.pause > 0) {
    // Seul en ligne (B7) : la reprise attend un adversaire, sinon elle se gagnerait toute seule toutes les 2,5 s.
    const online = a.players.filter(function (p) {
      return a.connected(p)
    }).length
    if (online >= 2) rep.pause = Math.max(0, rep.pause - a.dt)
    if (rep.pause === 0) startRep(s, a)
    return
  }
  rep.t += a.dt
  if (!rep.hot && rep.t >= OVERHEAT_AT) {
    rep.hot = true
    announce(s, a, 'SURCHAUFFE', 'white')
  }
  if (rep.variant === V_MELT) {
    rep.meltT += a.dt
    if (rep.meltT >= MELT_EVERY) {
      rep.meltT = 0
      rep.arenaR = Math.max(ARENA_MIN_R, rep.arenaR - MELT_STEP)
      a.shake(SHAKE_PARRY, SHAKE_OUT_SECONDS)
      playSfx(s, a, 'blip')
    }
  }
  const alive = aliveIds(s, a)
  if (alive.length <= 1 || rep.t >= REP_MAX) endRep(s, a, alive)
}

function fastestBall(s) {
  let v = 0
  s.balls.forEach(function (b) {
    v = Math.max(v, b.speed)
  })
  return v
}

// D6, D7 : points doublés au dernier tiers, bord qui pulse et musique à fond sur les 10 dernières secondes.
function updateFinale(s, a) {
  if (!s.finale && roundProgress(a) >= FINALE_FROM) {
    s.finale = true
    announce(s, a, 'POINTS X2', 'white', true)
    playSfx(s, a, 'power')
  }
  if (!s.last10 && a.timeLeft <= LAST_SECONDS) {
    s.last10 = true
    playSfx(s, a, 'blip')
  }
  a.intensity(s.last10 ? 1 : a.clamp(fastestBall(s) / BALL_MAX, 0, 1))
}

// E15 : chaque titre va au meilleur de sa colonne qui n'en a pas encore ; les autres gardent un titre de style.
// Le dernier appel compte : on le refait chaque seconde, puis à chaque pas de la dernière seconde.
function giveAwards(s, a) {
  const given = a.players.map(function () {
    return false
  })
  AWARDS.forEach(function (pair) {
    let best = -1
    let bestValue = 0
    a.players.forEach(function (p) {
      const v = s.gs[p.id].stats[pair[1]]
      if (!given[p.id] && v > bestValue) {
        best = p.id
        bestValue = v
      }
    })
    if (best < 0) return
    given[best] = true
    a.award(best, pair[0])
  })
  a.players.forEach(function (p) {
    if (!given[p.id]) a.award(p, s.gs[p.id].stats.ghostT > 0 ? AWARD_GHOST : AWARD_REST)
  })
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'A = FRAPPER')
  })
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  flushAnnounce(s, a)
  updateRep(s, a)
  a.players.forEach(function (p) {
    stepGuard(s, a, p)
  })
  separateAll(s, a)
  s.balls.forEach(function (b) {
    stepBall(s, a, b)
  })
  if (a.frame % AWARD_EVERY === 0 || a.timeLeft <= AWARD_LAST) giveAwards(s, a)
}

function colorTaken(a, hex) {
  return a.players.some(function (p) {
    return p.color === hex
  })
}

// Bleu au repos, orange quand l'arène fond, rouge qui pulse à 2 Hz sur les 10 dernières secondes ;
// blanc à la place d'une couleur qu'un joueur porte déjà (B5).
function edgeColor(s, a) {
  if (a.timeLeft <= LAST_SECONDS && Math.floor(a.t * EDGE_BLINK_RATE) % 2 === 0) {
    return colorTaken(a, RED_PLAYER_HEX) ? 'white' : 'red'
  }
  if (s.rep.variant === V_MELT) return colorTaken(a, ORANGE_PLAYER_HEX) ? 'white' : 'orange'
  return 'blue'
}

// Le sol change avec la variante (T10) : cercles, rayons, double bord ou trace du bord d'origine.
function drawFloor(s, g, a) {
  const cx = Math.round(arenaX(a))
  const cy = Math.round(arenaY(a))
  const r = Math.round(s.rep.arenaR)
  const v = s.rep.variant
  if (v === V_MELT) {
    g.alpha(FLOOR_ALPHA)
    g.ring(cx, cy, ARENA_R, 'gray')
    g.alpha(1)
  }
  g.glow(true)
  g.circle(cx, cy, r + 2, edgeColor(s, a))
  g.glow(false)
  g.circle(cx, cy, r, 'panel')
  g.alpha(FLOOR_ALPHA)
  if (v !== V_GIANT) {
    g.ring(cx, cy, Math.round(r / 3), 'gray')
    g.ring(cx, cy, Math.round((r * 2) / 3), 'gray')
  }
  if (v === V_GIANT || v === V_FLASH) {
    for (let k = 0; k < SPOKES; k++) {
      const ang = (k * Math.PI * 2) / SPOKES
      g.line(Math.round(cx + Math.cos(ang) * r * 0.2), Math.round(cy + Math.sin(ang) * r * 0.2), Math.round(cx + Math.cos(ang) * r * 0.9), Math.round(cy + Math.sin(ang) * r * 0.9), 'gray')
    }
  }
  if (v === V_BOUNCE) g.ring(cx, cy, r - SHIELD_GAP, 'blue')
  // Le nom choisi par l'organisateur s'écrit au sol, tel quel (J4).
  const banner = String(a.opt.arena)
  if (banner.length > 0) g.text(banner, cx, cy + BANNER_DROP, 'gray', { align: 'center' })
  g.alpha(1)
}

function targetBall(s, id) {
  let found = null
  s.balls.forEach(function (b) {
    if (b.target === id) found = b
  })
  return found
}

function drawGhost(s, g, a, p) {
  const o = s.gs[p.id]
  const x = Math.round(o.x)
  const y = Math.round(o.y)
  g.alpha(GHOST_ALPHA)
  g.circle(x - 2, y, 3, p.color)
  g.circle(x + 2, y - 1, 3, p.color)
  if (o.puffT > 0) g.ring(x, y, Math.round(4 + (1 - o.puffT / PUFF_SECONDS) * BLOW_RANGE * 0.5), p.color)
  if (o.denyT > 0) g.ring(x, y, 5, 'gray')
  g.alpha(1)
}

function drawGuard(s, g, a, p, leader) {
  const o = s.gs[p.id]
  if (o.out) {
    drawGhost(s, g, a, p)
    return
  }
  const r = guardR(a)
  const x = Math.round(o.x)
  const y = Math.round(o.y)
  const b = targetBall(s, p.id)
  // E11, Q2 : la cible se lit par l'anneau à sa couleur sous elle, pas par la teinte de la balle seule.
  if (b !== null && (b.lockT <= 0 || Math.floor(a.t * LOCK_BLINK_RATE) % 2 === 0)) g.ring(x, y, r + TARGET_RING_GAP, p.color)
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.circle(x, y, r, p.color)
  g.circle(x, y, r - 2, 'bg')
  g.circle(x, y, 1, p.color)
  g.line(Math.round(o.x + o.ax * (r - 1)), Math.round(o.y + o.ay * (r - 1)), Math.round(o.x + o.ax * (r + AIM_REACH)), Math.round(o.y + o.ay * (r + AIM_REACH)), p.color)
  g.alpha(1)
  // Bouclier levé en blanc ; garde baissée en gris (C8).
  if (o.guardT > 0) g.ring(x, y, r + SHIELD_GAP, 'white')
  else if (o.denyT > 0 || o.coolT > 0) g.ring(x, y, r + SHIELD_GAP, 'gray')
  // Appui refusé pendant la garde baissée : l'anneau gris est déjà là, une croix grise dit que l'appui est vu (C8).
  if (o.denyT > 0) {
    g.line(x - DENY_MARK, y - DENY_MARK, x + DENY_MARK, y + DENY_MARK, 'gray')
    g.line(x - DENY_MARK, y + DENY_MARK, x + DENY_MARK, y - DENY_MARK, 'gray')
  }
  if (leader === p.id) g.sprite(CROWN, x - 2, y - r - CROWN_RISE, {})
}

// La couronne suit le meneur, Souffle compris : on sait qui la balle visera au prochain service.
function crownId(s, a) {
  let best = -1
  let bestScore = 0
  a.players.forEach(function (p) {
    if (a.score(p) > bestScore) {
      best = p.id
      bestScore = a.score(p)
    }
  })
  return best
}

// L'œil : iris à la couleur de la cible, pupille tournée vers elle, trace tirée de la vitesse (F2, I1).
function drawBall(s, g, a, b) {
  const r = ballR(s)
  const color = b.target >= 0 ? a.players[b.target].color : 'white'
  let ux = 0
  let uy = 0
  if (b.target >= 0) {
    const o = s.gs[b.target]
    const d = a.dist(b.x, b.y, o.x, o.y)
    if (d > 0.001) {
      ux = (o.x - b.x) / d
      uy = (o.y - b.y) / d
    }
  }
  if (b.target >= 0 && b.lockT <= 0) {
    const v = curSpeed(b)
    const vx = ux * v + b.kx
    const vy = uy * v + b.ky
    for (let k = 1; k <= TRAIL_COPIES; k++) {
      g.alpha(TRAIL_ALPHA / k)
      g.circle(Math.round(b.x - vx * k * TRAIL_STEP_SECONDS), Math.round(b.y - vy * k * TRAIL_STEP_SECONDS), Math.max(1, r - k), color)
    }
    g.alpha(1)
  }
  const pulse = b.lockT > 0 && Math.floor(a.t * LOCK_BLINK_RATE) % 2 === 0 ? 1 : 0
  const x = Math.round(b.x)
  const y = Math.round(b.y)
  g.glow(true)
  g.circle(x, y, r + pulse, color)
  g.glow(false)
  // F7 : le bord large garde la couleur de la cible (qui est visé), la pupille est rouge (ce qui fait tomber).
  const eye = r - EYE_RIM
  g.circle(x, y, eye, 'white')
  g.circle(Math.round(b.x + ux * eye * PUPIL_RATIO), Math.round(b.y + uy * eye * PUPIL_RATIO), Math.max(1, Math.round(eye / 2)), 'red')
}

function tagWidth(p) {
  return p.name.slice(0, TAG_CHARS).trim().length * GLYPH_WIDTH - 1
}

function tagFree(placed, p, x, y) {
  return placed.every(function (t) {
    return Math.abs(t.y - y) >= TAG_LINE || Math.abs(t.x - x) >= (tagWidth(t.p) + tagWidth(p)) / 2 + 2
  })
}

// Place k du pseudo : sous le Gardien, au-dessus de sa couronne, puis une ligne plus loin de chaque côté (B6).
function tagY(a, o, k) {
  const r = guardR(a)
  const lines = Math.floor(k / 2) * TAG_LINE
  return k % 2 === 0 ? o.y + r + TAG_DROP + lines : o.y - r - TAG_DROP - CROWN_RISE - lines
}

// L4 : une place sous le bandeau ou au ras du bas d'écran ne compte pas ; le noyau recadrerait le pseudo
// sur le Gardien lui-même (en bas) ou sous le bandeau (en haut).
function tagInside(a, y) {
  return y - TAG_HALF >= a.top && y + TAG_HALF <= a.H
}

function drawTags(s, g, a) {
  const placed = []
  a.players.forEach(function (p) {
    const o = s.gs[p.id]
    let y = tagY(a, o, 0)
    for (let k = 0; k < TAG_TRIES; k++) {
      if (tagInside(a, tagY(a, o, k)) && tagFree(placed, p, o.x, tagY(a, o, k))) {
        y = tagY(a, o, k)
        break
      }
    }
    placed.push({ p: p, x: o.x, y: y })
    // Un Souffle garde son pseudo, plus pâle : on sait qui souffle sur la balle.
    g.alpha(o.out ? GHOST_ALPHA : 1)
    g.tag(p, Math.round(o.x), Math.round(y))
    g.alpha(1)
  })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawFloor(s, g, a)
  const leader = crownId(s, a)
  a.players.forEach(function (p) {
    drawGuard(s, g, a, p, leader)
  })
  s.balls.forEach(function (b) {
    drawBall(s, g, a, b)
  })
  drawTags(s, g, a)
}

function headTo(o, tx, ty) {
  const dx = tx - o.x
  const dy = ty - o.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < 0.001) return { x: 0, y: 0, a: false }
  return { x: dx / d, y: dy / d, a: false }
}

function flee(o, b) {
  const move = headTo(o, b.x, b.y)
  return { x: -move.x, y: -move.y, a: false }
}

// Le robot vise le meneur s'il ne l'est pas lui-même, sinon le vivant le plus proche.
function botAim(s, a, id) {
  const lead = crownId(s, a)
  if (lead >= 0 && lead !== id && isAlive(s, a, lead)) return lead
  const o = s.gs[id]
  let best = -1
  let bestD = Infinity
  aliveIds(s, a).forEach(function (j) {
    const d = a.dist(o.x, o.y, s.gs[j].x, s.gs[j].y)
    if (j !== id && d < bestD) {
      best = j
      bestD = d
    }
  })
  return best
}

// Souffle robot : il rejoint la balle en vol et souffle dessus quand elle passe tout près.
function ghostBot(s, p, a) {
  const o = s.gs[p.id]
  let best = null
  s.balls.forEach(function (b) {
    if (b.target < 0 || b.lockT > 0) return
    if (best === null || a.dist(o.x, o.y, b.x, b.y) < a.dist(o.x, o.y, best.x, best.y)) best = b
  })
  if (best === null) return headTo(o, arenaX(a), arenaY(a))
  const move = headTo(o, best.x, best.y)
  move.a = o.coolT <= 0 && a.dist(o.x, o.y, best.x, best.y) < BOT_BLOW_RANGE
  return move
}

// Lecture seule : la volée ratée se déduit du numéro du vol, sans a.rand ni écriture dans s (comme Sumo Néon).
function botInput(s, p, a) {
  const o = s.gs[p.id]
  if (o.out) return ghostBot(s, p, a)
  const b = incoming(s, a, p.id)
  if (b !== null) {
    const t = arrival(s, a, b)
    const aimId = botAim(s, a, p.id)
    const move = aimId >= 0 && t <= BOT_AIM_AT ? headTo(o, s.gs[aimId].x, s.gs[aimId].y) : flee(o, b)
    // Compté sur ses propres ciblages : avec le numéro du vol, en duel, un des deux robots ne ratait jamais.
    const miss = (o.stats.targeted + p.id * BOT_MISS_MUL) % BOT_MISS_EVERY === 0
    move.a = t <= BOT_HIT && !miss && o.coolT <= 0
    return move
  }
  if (a.dist(o.x, o.y, arenaX(a), arenaY(a)) > s.rep.arenaR * BOT_EDGE_RATIO) return headTo(o, arenaX(a), arenaY(a))
  let near = null
  s.balls.forEach(function (q) {
    if (a.dist(o.x, o.y, q.x, q.y) < BOT_FLEE_RANGE) near = q
  })
  return near === null ? { x: 0, y: 0, a: false } : flee(o, near)
}

Arcadian.game({
  title: 'Balle Traqueuse',
  tagline: 'Renvoie la balle qui te traque vers celui que tu vises',
  players: { min: 2, max: 8 },
  controls: 'stick+a',
  duration: 120,
  genre: ['arene', 'reflexe'],
  tags: ['balle', 'parade', 'duel', 'fantomes'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'tension',
  // La légende de A redit le « A = FRAPPER » de tellControls (C5) ; vivant ou Souffle, A frappe la balle (C4).
  howto: {
    aim: 'Renvoie la balle et survis pour finir en tête',
    pad: { stick: 'Viser et bouger', a: 'Frapper la balle' },
    // NOTE 2026-11 (revue) : l'astuce des fantômes mentait quand l'option est coupée, et le téléphone le dit à la
    // chute ; la fiche apprend plutôt le geste qui décide de tout, frapper tard (un appui trop tôt baisse la garde).
    tips: ['Frappe la balle à ta couleur au dernier moment', 'Le stick choisit qui recevra la balle'],
  },
  options: {
    arena: { label: "Nom de l'arène", type: 'text', max: 12, default: 'RICOCHET' },
    speed: { label: 'Vitesse balle', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    ghosts: { label: 'Fantômes', type: 'toggle', default: true, labels: { true: 'Avec fantômes', false: 'Sans fantômes' } },
    double: { label: 'Double balle', type: 'toggle', default: true, labels: { true: 'Deux balles', false: 'Une balle' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
