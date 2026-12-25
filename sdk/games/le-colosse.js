// Le Colosse : jeu officiel Arcadian en temps réel, tous ensemble contre le jeu (goal 'coop').
//
// Rôle : un colosse géant trône au centre de l'arène ; le groupe tourne autour, esquive et le crible de tirs.
//   Trois phases annoncées à l'écran : bras qui balaient l'arène, éventails de projectiles, zones qui
//   explosent. Le colosse vise toujours celui qui lui a fait le plus de dégâts. Un joueur touché tombe à
//   terre : un équipier le relève en restant à son contact, sinon il se relève seul après SELF_REVIVE_SECONDS.
// Contrat : sdk/SPEC.md, règles A à L ; §14 (format 'round', goal 'coop', a.win, a.lose, règles P),
//   §16 (music 'epique', règle Q).
// Invariants :
//   - le pseudo de chaque joueur suit son personnage toute la manche, debout ou à terre (B6) ;
//   - tout réglage est une constante nommée ; tout ce qui change vit dans l'état `s` ;
//   - draw ne modifie jamais `s` ; la partie finit par a.win (colosse abattu), a.lose (tout le monde à
//     terre) ou par le temps, jamais par a.end (P3) ;
//   - tout danger est annoncé WARN_SECONDS avant de toucher (E11) et dessiné en rouge ou orange (F7) ;
//   - bot ne modifie pas s et ne consomme pas le hasard : son bruit est un hachage pur (image, identifiant).
// Testé par : node sdk/validator/cli.js sdk/games/le-colosse.js ; node scripts/make-shots.js le-colosse.

// Arène : tout l'écran utile, sous le bandeau du SDK.
const ARENA_X = 4
const ARENA_Y = 18
const ARENA_W = 312
const ARENA_H = 158
const BOSS_X = 160
const BOSS_Y = 97
const BOSS_R = 22
const BOSS_SCALE = 3
// Réglé pour qu'un groupe de robots l'abatte vers 90 secondes sur 150 : il reste de la marge aux humains.
const BOSS_HP_PER_PLAYER = 320
// Le colosse change de phase aux deux tiers puis au tiers de sa vie.
const PHASE_TWO_SHARE = 2 / 3
const PHASE_THREE_SHARE = 1 / 3
const PHASE_NAMES = ['', 'BALAYAGES', 'EVENTAILS', 'ZONES']
const ANNOUNCE_SECONDS = 2
const FIRST_ATTACK_SECONDS = 2.5
const LAST_SECONDS = 10
const HURT_SECONDS = 0.12

const PLAYER_R = 4
const PLAYER_SPEED = 72
const DEAD_ZONE = 0.2
const FIRE_DELAY = 0.22
const BULLET_SPEED = 190
const BULLET_LIFE = 1.6
const BULLETS_MAX = 120
const SAFE_SECONDS = 1.5
const BLINK_STEPS = 8
const START_RING = 62

// Relever un équipier : rester REVIVE_SECONDS à son contact. Seul, on se relève en SELF_REVIVE_SECONDS (P5, P6).
const REVIVE_RADIUS = 15
const REVIVE_SECONDS = 0.8
const SELF_REVIVE_SECONDS = 3
const REVIVE_POINTS = 5

// Tout danger s'annonce au moins une demi-seconde avant de toucher (E11).
const WARN_SECONDS = 0.7
// Un balayage couvre un secteur connu d'avance : on l'esquive en sortant du secteur pendant l'alerte.
// NOTE 2026-11 : un bras qui tournait sans fin était impossible à fuir loin du colosse (il y allait
// plus vite qu'un joueur) ; le secteur borné se lit et s'esquive à toute distance.
const BEAM_LEN = 190
const BEAM_HALF = 4
const SWEEP_ARC = 1.5
const SWEEP_WARN = 0.9
const BEAM_ACTIVE = 0.8
const BEAM_PAUSE = 1.1
const SWEEP_STEPS = 6
const DOUBLE_SWEEP_FROM = 3
const FAN_COUNT = 5
const FAN_SPREAD = 0.95
const FAN_PAUSE = 1.3
const ORB_SPEED = 70
const ORB_R = 3
const ORBS_MAX = 160
const ZONE_R = 18
const ZONE_WARN = 1.1
const ZONE_BLAST = 0.35
const ZONE_PAUSE = 1.5
const ZONE_EXTRA = 2
const ZONES_MAX = 12
// La difficulté réglée par l'organisateur rapproche les attaques : de 0,8 à 1,2 fois la cadence normale.
const FORCE_BASE = 0.7
const FORCE_STEP = 0.1
const RUSH_FACTOR = 0.8

// Garde-fou H2 : 6 sons par seconde au plus, sous le plafond de 8 de la plateforme.
const SFX_WINDOW_STEPS = 60
const SFX_PER_WINDOW = 6
const TAG_RISE = 9
const TAG_MIN_Y = 20
const TAG_MARGIN = 38
const POPUP_MARGIN = 20
const POPUP_EVERY = 25
const NAME_MAX = 12
const TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-/'%"

function optValue(a, key, fallback) {
  const opt = a.opt
  if (!opt || opt[key] === null || typeof opt[key] === 'undefined') return fallback
  return opt[key]
}

// Le texte d'option vient de l'organisateur : accents détachés puis écartés, on ne garde que ce que la police sait afficher.
function cleanText(raw, maxLen) {
  const src = (typeof raw === 'string' ? raw : '').normalize('NFD').toUpperCase()
  let out = ''
  for (let i = 0; i < src.length && out.length < maxLen; i++) {
    if (TEXT_CHARS.indexOf(src[i]) >= 0) out += src[i]
  }
  return out
}

function forceFactor(a) {
  return FORCE_BASE + FORCE_STEP * optValue(a, 'force', 3)
}

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde moins.
function playSfx(s, a, name) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_STEPS
  })
  if (s.sfxFrames.length >= SFX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  a.sfx(name)
}

// Départs répartis à égale distance sur un cercle autour du colosse : personne n'est avantagé (B3).
function makeHero(i, n) {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
  return {
    x: BOSS_X + Math.cos(angle) * START_RING,
    y: BOSS_Y + Math.sin(angle) * START_RING,
    cool: 0,
    down: false,
    downT: 0,
    reviveT: 0,
    safeT: SAFE_SECONDS,
    dmg: 0,
  }
}

function initState(a) {
  const n = a.players.length
  const hp = BOSS_HP_PER_PLAYER * n
  return {
    heroes: a.players.map(function (p, i) {
      return makeHero(i, n)
    }),
    boss: { hp: hp, max: hp, phase: 1, announceT: ANNOUNCE_SECONDS, attackT: FIRST_ATTACK_SECONDS, hurtT: 0, combo: 0 },
    bullets: [],
    orbs: [],
    beams: [],
    zones: [],
    aim: null,
    sfxFrames: [],
    told: false,
    lastTick: 0,
    over: false,
  }
}

function standing(s, a) {
  return a.players.filter(function (p) {
    return !s.heroes[p.id].down
  })
}

// Le colosse vise celui qui lui a fait le plus de dégâts ; à égalité, le premier de la liste.
function targetId(s, a) {
  let best = null
  standing(s, a).forEach(function (p) {
    if (best === null || s.heroes[p.id].dmg > s.heroes[best].dmg) best = p.id
  })
  return best
}

// Personne ne traverse le colosse ni ne sort de l'arène (E12).
function keepInArena(h) {
  const dx = h.x - BOSS_X
  const dy = h.y - BOSS_Y
  const d = Math.sqrt(dx * dx + dy * dy)
  const min = BOSS_R + PLAYER_R
  if (d < min) {
    const nx = d > 0.001 ? dx / d : 0
    const ny = d > 0.001 ? dy / d : 1
    h.x = BOSS_X + nx * min
    h.y = BOSS_Y + ny * min
  }
  h.x = Math.max(ARENA_X + PLAYER_R, Math.min(ARENA_X + ARENA_W - PLAYER_R, h.x))
  h.y = Math.max(ARENA_Y + PLAYER_R, Math.min(ARENA_Y + ARENA_H - PLAYER_R, h.y))
}

// Un bras part du centre du colosse ; il touche ce qui se trouve dans sa bande, sur toute sa longueur.
function beamTouches(beam, x, y, r) {
  const dx = x - BOSS_X
  const dy = y - BOSS_Y
  const along = dx * Math.cos(beam.ang) + dy * Math.sin(beam.ang)
  if (along < 0 || along > BEAM_LEN) return false
  const across = Math.abs(-dx * Math.sin(beam.ang) + dy * Math.cos(beam.ang))
  return across <= BEAM_HALF + r
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale }
}

function popupX(x) {
  return Math.max(POPUP_MARGIN, Math.min(320 - POPUP_MARGIN, x))
}

function knockDown(s, a, p) {
  const h = s.heroes[p.id]
  if (h.down || h.safeT > 0) return
  h.down = true
  h.downT = SELF_REVIVE_SECONDS
  h.reviveT = 0
  playSfx(s, a, 'hit')
  a.shake(4, 0.25)
  a.burst(h.x, h.y, p.color, 16)
  a.rumble(p, 200)
  a.tell(p, 'A TERRE ! ATTENDS')
}

// helper vaut l'identifiant de l'équipier qui relève, ou null quand on se relève seul.
function standUp(s, a, p, helper) {
  const h = s.heroes[p.id]
  h.down = false
  h.safeT = SAFE_SECONDS
  h.reviveT = 0
  a.burst(h.x, h.y, 'green', 14)
  playSfx(s, a, 'power')
  a.tell(p, 'DEBOUT !')
  if (helper === null) return
  a.addScore(helper, REVIVE_POINTS)
  a.popup(popupX(h.x), h.y - TAG_RISE - 6, '+' + REVIVE_POINTS, 'green')
}

function helperOf(s, a, p) {
  const h = s.heroes[p.id]
  let helper = null
  standing(s, a).forEach(function (q) {
    const o = s.heroes[q.id]
    if (helper === null && a.dist(o.x, o.y, h.x, h.y) <= REVIVE_RADIUS) helper = q.id
  })
  return helper
}

// À terre, on attend : un équipier au contact relève vite, sinon on se relève seul (P5, P6).
function updateDowned(s, a, p) {
  const h = s.heroes[p.id]
  const helper = helperOf(s, a, p)
  h.downT -= a.dt
  h.reviveT = helper === null ? Math.max(0, h.reviveT - a.dt) : h.reviveT + a.dt
  if (helper !== null && h.reviveT >= REVIVE_SECONDS) standUp(s, a, p, helper)
  else if (h.downT <= 0) standUp(s, a, p, null)
}

// Maintenir A tire en rafale vers le colosse : le geste à apprendre, c'est l'esquive.
function fire(s, a, p) {
  const h = s.heroes[p.id]
  h.cool = Math.max(0, h.cool - a.dt)
  if (!a.input(p).a || h.cool > 0 || s.bullets.length >= BULLETS_MAX) return
  h.cool = FIRE_DELAY
  const angle = a.angle(h.x, h.y, BOSS_X, BOSS_Y)
  s.bullets.push({ x: h.x, y: h.y, vx: Math.cos(angle) * BULLET_SPEED, vy: Math.sin(angle) * BULLET_SPEED, owner: p.id, life: BULLET_LIFE })
}

function updateHero(s, a, p) {
  const h = s.heroes[p.id]
  if (h.down) return updateDowned(s, a, p)
  h.safeT = Math.max(0, h.safeT - a.dt)
  const stick = readStick(a, p)
  h.x += stick.x * PLAYER_SPEED * a.dt
  h.y += stick.y * PLAYER_SPEED * a.dt
  keepInArena(h)
  fire(s, a, p)
}

function hurtBoss(s, a, b) {
  const boss = s.boss
  const h = s.heroes[b.owner]
  boss.hurtT = HURT_SECONDS
  if (boss.announceT > 0) return
  boss.hp = Math.max(0, boss.hp - 1)
  h.dmg += 1
  a.addScore(b.owner, 1)
  // Le +25 monte au-dessus du tireur, pas sur le colosse : à huit, les chiffres s'y empileraient.
  if (h.dmg % POPUP_EVERY === 0) a.popup(popupX(h.x), Math.max(TAG_MIN_Y, h.y - TAG_RISE - 6), '+' + POPUP_EVERY, a.players[b.owner].color)
}

function updateBullets(s, a) {
  s.bullets.forEach(function (b) {
    b.x += b.vx * a.dt
    b.y += b.vy * a.dt
    b.life -= a.dt
    if (a.dist(b.x, b.y, BOSS_X, BOSS_Y) > BOSS_R) return
    b.life = 0
    hurtBoss(s, a, b)
  })
  s.bullets = s.bullets.filter(function (b) {
    return b.life > 0
  })
}

// Le secteur est centré sur la cible ; après l'alerte, le bras le parcourt d'un bord à l'autre.
function startBeams(s, a, count) {
  const tid = targetId(s, a)
  const dir = a.rand() < 0.5 ? 1 : -1
  const aimed = tid === null ? a.rand() * Math.PI * 2 : a.angle(BOSS_X, BOSS_Y, s.heroes[tid].x, s.heroes[tid].y)
  for (let i = 0; i < count; i++) {
    const from = aimed + (i * 2 * Math.PI) / count - (dir * SWEEP_ARC) / 2
    s.beams.push({ ang: from, from: from, arc: dir * SWEEP_ARC, warnT: SWEEP_WARN, life: BEAM_ACTIVE })
  }
  playSfx(s, a, 'power')
}

// Angle ramené dans [0, 2π) : sert à savoir où l'on se trouve dans un secteur de balayage.
function wrapAngle(v) {
  const full = Math.PI * 2
  return ((v % full) + full) % full
}

function startFan(s, a) {
  const tid = targetId(s, a)
  if (tid === null) return
  const t = s.heroes[tid]
  s.aim = { ang: a.angle(BOSS_X, BOSS_Y, t.x, t.y), warnT: WARN_SECONDS }
}

function launchFan(s, a) {
  const ang0 = s.aim.ang - FAN_SPREAD / 2
  for (let i = 0; i < FAN_COUNT && s.orbs.length < ORBS_MAX; i++) {
    const ang = ang0 + (FAN_SPREAD * i) / (FAN_COUNT - 1)
    s.orbs.push({
      x: BOSS_X + Math.cos(ang) * BOSS_R,
      y: BOSS_Y + Math.sin(ang) * BOSS_R,
      vx: Math.cos(ang) * ORB_SPEED,
      vy: Math.sin(ang) * ORB_SPEED,
    })
  }
  s.aim = null
  playSfx(s, a, 'shoot')
}

// Une zone tombe sous la cible, les autres au hasard dans l'arène : il faut bouger, et vite.
function startZones(s, a) {
  const tid = targetId(s, a)
  const spots = []
  if (tid !== null) spots.push({ x: s.heroes[tid].x, y: s.heroes[tid].y })
  const extra = ZONE_EXTRA + (a.players.length > 4 ? 1 : 0)
  for (let i = 0; i < extra; i++) {
    spots.push({ x: ARENA_X + ZONE_R + a.rand() * (ARENA_W - 2 * ZONE_R), y: ARENA_Y + ZONE_R + a.rand() * (ARENA_H - 2 * ZONE_R) })
  }
  spots.forEach(function (sp) {
    if (s.zones.length < ZONES_MAX) s.zones.push({ x: sp.x, y: sp.y, warnT: ZONE_WARN, blastT: ZONE_BLAST, blown: false })
  })
  playSfx(s, a, 'blip')
}

function hitStanding(s, a, touches) {
  standing(s, a).forEach(function (p) {
    const h = s.heroes[p.id]
    if (h.safeT <= 0 && touches(h)) knockDown(s, a, p)
  })
}

function updateBeams(s, a) {
  s.beams.forEach(function (b) {
    if (b.warnT > 0) {
      b.warnT -= a.dt
      return
    }
    b.ang += (b.arc / BEAM_ACTIVE) * a.dt
    b.life -= a.dt
    hitStanding(s, a, function (h) {
      return beamTouches(b, h.x, h.y, PLAYER_R)
    })
  })
  s.beams = s.beams.filter(function (b) {
    return b.life > 0
  })
}

function updateOrbs(s, a) {
  if (s.aim !== null) {
    s.aim.warnT -= a.dt
    if (s.aim.warnT <= 0) launchFan(s, a)
  }
  s.orbs.forEach(function (o) {
    o.x += o.vx * a.dt
    o.y += o.vy * a.dt
    hitStanding(s, a, function (h) {
      const touched = a.dist(o.x, o.y, h.x, h.y) <= ORB_R + PLAYER_R
      if (touched) o.x = -ORB_R * 10
      return touched
    })
  })
  s.orbs = s.orbs.filter(function (o) {
    return o.x > ARENA_X - ORB_R && o.x < ARENA_X + ARENA_W + ORB_R && o.y > ARENA_Y - ORB_R && o.y < ARENA_Y + ARENA_H + ORB_R
  })
}

function updateZones(s, a) {
  s.zones.forEach(function (z) {
    if (z.warnT > 0) {
      z.warnT -= a.dt
      return
    }
    if (!z.blown) {
      z.blown = true
      a.burst(z.x, z.y, 'orange', 18)
      a.shake(3, 0.2)
      playSfx(s, a, 'boom')
    }
    z.blastT -= a.dt
    hitStanding(s, a, function (h) {
      return a.dist(z.x, z.y, h.x, h.y) <= ZONE_R + PLAYER_R
    })
  })
  s.zones = s.zones.filter(function (z) {
    return z.blastT > 0
  })
}

// Dernier tiers du temps : le colosse s'emballe et ses attaques se rapprochent (D6).
function pace(a) {
  const total = a.t + a.timeLeft
  const rush = total > 0 && a.timeLeft < total / 3 ? RUSH_FACTOR : 1
  return rush / forceFactor(a)
}

// Phase 3, la plus dure : zones, éventail et bras s'enchaînent et se chevauchent.
function nextAttack(s, a) {
  const boss = s.boss
  const k = pace(a)
  boss.combo += 1
  if (boss.phase === 1) {
    startBeams(s, a, boss.combo >= DOUBLE_SWEEP_FROM ? 2 : 1)
    boss.attackT = (SWEEP_WARN + BEAM_ACTIVE + BEAM_PAUSE) * k
  } else if (boss.phase === 2) {
    startFan(s, a)
    boss.attackT = (WARN_SECONDS + FAN_PAUSE) * k
  } else if (boss.combo % 3 === 0) {
    startBeams(s, a, 1)
    boss.attackT = (SWEEP_WARN + FAN_PAUSE) * k
  } else if (boss.combo % 3 === 1) {
    startZones(s, a)
    boss.attackT = (ZONE_WARN + ZONE_PAUSE) * k
  } else {
    startFan(s, a)
    boss.attackT = (WARN_SECONDS + FAN_PAUSE) * k
  }
}

// Changer de phase efface les menaces en cours : l'annonce laisse respirer avant la suite.
function updatePhase(s, a) {
  const boss = s.boss
  const share = boss.hp / boss.max
  const phase = share <= PHASE_THREE_SHARE ? 3 : share <= PHASE_TWO_SHARE ? 2 : 1
  if (phase <= boss.phase) return
  boss.phase = phase
  boss.announceT = ANNOUNCE_SECONDS
  boss.attackT = FIRST_ATTACK_SECONDS
  s.beams = []
  s.aim = null
  playSfx(s, a, 'boom')
  a.shake(6, 0.5)
  a.burst(BOSS_X, BOSS_Y, 'orange', 30)
  a.intensity(phase / 3)
}

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'MAINTIENS A = TIRER')
  })
}

// Les 10 dernières secondes battent la mesure (D7), en plus du chrono du SDK.
function updateLastSeconds(s, a) {
  const second = Math.ceil(a.timeLeft)
  if (second > LAST_SECONDS || second === s.lastTick) return
  s.lastTick = second
  playSfx(s, a, 'blip')
}

function checkEnd(s, a) {
  if (s.boss.hp <= 0) {
    s.over = true
    a.burst(BOSS_X, BOSS_Y, 'yellow', 40)
    a.shake(8, 0.8)
    a.win()
  } else if (standing(s, a).length === 0) {
    s.over = true
    a.lose()
  }
}

function updateRound(s, a) {
  if (s.over) return
  tellControls(s, a)
  const boss = s.boss
  boss.announceT = Math.max(0, boss.announceT - a.dt)
  boss.hurtT = Math.max(0, boss.hurtT - a.dt)
  a.players.forEach(function (p) {
    updateHero(s, a, p)
  })
  updateBullets(s, a)
  updateBeams(s, a)
  updateOrbs(s, a)
  updateZones(s, a)
  updatePhase(s, a)
  if (boss.announceT <= 0) boss.attackT -= a.dt
  if (boss.announceT <= 0 && boss.attackT <= 0) nextAttack(s, a)
  updateLastSeconds(s, a)
  checkEnd(s, a)
}

// Colosse de pierre grise aux yeux rouges ; son cœur (#) prend la couleur de la phase.
const BOSS_SPRITE = [
  '.....ssssss.....',
  '...ssswwwwsss...',
  '..sswwwwwwwwss..',
  '.sswwsswwsswwss.',
  '.swwrrrsssrrrws.',
  '.swwrrrsssrrrws.',
  '.sswwwwsswwwwss.',
  '..sswwwkkwwwss..',
  '..sswkkkkkkwss..',
  '...sswwwwwwss...',
  'ss..ssssssss..ss',
  'sws.s######s.sws',
  'swwss######sswws',
  'swws.s####s.swws',
  'sss..ssssss..sss',
  '.s....s..s....s.',
]
const CORE_COLORS = ['blue', 'blue', 'orange', 'red']
const BOSS_HALF = 24
const BAR_X = 60
const BAR_Y = 15
const BAR_W = 200
const BAR_H = 3
const HERO_SIZE = 10
const DOWN_ALPHA = 0.4
const BLINK_ALPHA = 0.35
const WARN_ALPHA = 0.55
const SECTOR_ALPHA = 0.22
const FAN_PREVIEW = 46
const MARK_RISE = 8
// Le nom du lieu s'écrit au sol, sous le cercle où le groupe tourne, en pâle pour ne masquer personne.
const PLACE_Y = 158
const PLACE_ALPHA = 0.28
const BANNER_Y = 30
const BANNER_W = 244
const BANNER_H = 22
const FLASH_HZ = 2

// Un bras s'arrête au bord de l'arène : on ne dessine jamais dans le bandeau du SDK (F9).
function beamReach(ang) {
  const c = Math.cos(ang)
  const n = Math.sin(ang)
  let reach = BEAM_LEN
  if (c > 0.001) reach = Math.min(reach, (ARENA_X + ARENA_W - BOSS_X) / c)
  if (c < -0.001) reach = Math.min(reach, (ARENA_X - BOSS_X) / c)
  if (n > 0.001) reach = Math.min(reach, (ARENA_Y + ARENA_H - BOSS_Y) / n)
  if (n < -0.001) reach = Math.min(reach, (ARENA_Y - BOSS_Y) / n)
  return reach
}

// Pendant l'alerte, le secteur à quitter se colore en rouge pâle, bordé de ses deux traits.
function drawSweepWarning(g, b) {
  const points = [[BOSS_X, BOSS_Y]]
  for (let i = 0; i <= SWEEP_STEPS; i++) {
    const ang = b.from + (b.arc * i) / SWEEP_STEPS
    const reach = beamReach(ang)
    points.push([BOSS_X + Math.cos(ang) * reach, BOSS_Y + Math.sin(ang) * reach])
  }
  g.alpha(SECTOR_ALPHA)
  g.poly(points, 'red')
  g.alpha(WARN_ALPHA)
  g.line(BOSS_X, BOSS_Y, points[1][0], points[1][1], 'red')
  g.line(BOSS_X, BOSS_Y, points[SWEEP_STEPS + 1][0], points[SWEEP_STEPS + 1][1], 'red')
  g.alpha(1)
}

function drawBeam(g, b) {
  const reach = beamReach(b.ang)
  const ex = BOSS_X + Math.cos(b.ang) * reach
  const ey = BOSS_Y + Math.sin(b.ang) * reach
  if (b.warnT > 0) return drawSweepWarning(g, b)
  const px = -Math.sin(b.ang) * BEAM_HALF
  const py = Math.cos(b.ang) * BEAM_HALF
  g.poly([[BOSS_X + px, BOSS_Y + py], [ex + px, ey + py], [ex - px, ey - py], [BOSS_X - px, BOSS_Y - py]], 'red')
  g.glow(true)
  g.line(BOSS_X, BOSS_Y, ex, ey, 'orange')
  g.glow(false)
}

// L'éventail s'annonce par trois traits : son axe, qui vise la cible, et ses deux bords.
function drawAim(g, aim) {
  g.alpha(WARN_ALPHA)
  ;[-FAN_SPREAD / 2, 0, FAN_SPREAD / 2].forEach(function (d) {
    const ang = aim.ang + d
    g.line(BOSS_X, BOSS_Y, BOSS_X + Math.cos(ang) * FAN_PREVIEW, BOSS_Y + Math.sin(ang) * FAN_PREVIEW, 'red')
  })
  g.alpha(1)
}

function drawZone(g, z) {
  if (z.warnT > 0) {
    const grow = 1 - z.warnT / ZONE_WARN
    g.ring(z.x, z.y, ZONE_R, 'red')
    g.alpha(WARN_ALPHA)
    g.circle(z.x, z.y, Math.max(1, ZONE_R * grow), 'orange')
    g.alpha(1)
    return
  }
  g.glow(true)
  g.circle(z.x, z.y, ZONE_R, 'orange')
  g.glow(false)
}

function drawThreats(s, g) {
  s.zones.forEach(function (z) {
    drawZone(g, z)
  })
  s.beams.forEach(function (b) {
    drawBeam(g, b)
  })
  if (s.aim !== null) drawAim(g, s.aim)
}

// Bordure grise ; dans les 10 dernières secondes elle clignote en rouge à 2 Hz (D7, F14).
function drawArena(g, a) {
  const urgent = a.timeLeft <= LAST_SECONDS && Math.floor(a.t * FLASH_HZ * 2) % 2 === 0
  g.frame(ARENA_X, ARENA_Y, ARENA_W, ARENA_H, urgent ? 'red' : 'gray')
  g.ring(BOSS_X, BOSS_Y, START_RING, 'panel')
  g.ring(BOSS_X, BOSS_Y, BOSS_R + 6, 'panel')
  const place = cleanText(optValue(a, 'place', ''), NAME_MAX)
  if (place.length === 0) return
  g.alpha(PLACE_ALPHA)
  g.text(place, BOSS_X, PLACE_Y, 'blue', { size: 2, align: 'center' })
  g.alpha(1)
}

function drawBoss(s, g) {
  const boss = s.boss
  g.sprite(BOSS_SPRITE, BOSS_X - BOSS_HALF, BOSS_Y - BOSS_HALF, { scale: BOSS_SCALE, color: CORE_COLORS[boss.phase] })
  if (boss.hurtT > 0 && boss.announceT <= 0) g.ring(BOSS_X, BOSS_Y, BOSS_R + 1, 'white')
  const share = boss.max > 0 ? boss.hp / boss.max : 0
  g.rect(BAR_X, BAR_Y, BAR_W, BAR_H, 'panel')
  g.rect(BAR_X, BAR_Y, Math.round(BAR_W * share), BAR_H, CORE_COLORS[boss.phase])
  g.rect(BAR_X + Math.round(BAR_W * PHASE_THREE_SHARE), BAR_Y, 1, BAR_H, 'white')
  g.rect(BAR_X + Math.round(BAR_W * PHASE_TWO_SHARE), BAR_Y, 1, BAR_H, 'white')
}

function drawShots(s, g, a) {
  s.bullets.forEach(function (b) {
    g.rect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2, a.players[b.owner].color)
  })
  s.orbs.forEach(function (o) {
    g.circle(o.x, o.y, ORB_R, 'orange')
    g.ring(o.x, o.y, ORB_R, 'red')
  })
}

function tagY(h) {
  return Math.max(TAG_MIN_Y, Math.round(h.y - TAG_RISE))
}

// À terre : grisé, avec la jauge de relève qui se remplit quand un équipier est au contact.
function drawHero(s, g, a, p, target) {
  const h = s.heroes[p.id]
  const x = Math.round(h.x)
  const y = Math.round(h.y)
  const blink = h.safeT > 0 && Math.floor(a.frame / BLINK_STEPS) % 2 === 1
  g.alpha(h.down ? DOWN_ALPHA : blink ? BLINK_ALPHA : 1)
  g.avatar(p, x, y, HERO_SIZE)
  g.alpha(1)
  if (h.down) {
    g.ring(x, y, REVIVE_RADIUS, 'white')
    g.rect(x - 6, y + 7, 12, 2, 'panel')
    g.rect(x - 6, y + 7, Math.round(12 * Math.min(1, h.reviveT / REVIVE_SECONDS)), 2, 'green')
  }
  const tx = Math.max(TAG_MARGIN, Math.min(320 - TAG_MARGIN, x))
  g.tag(p, tx, tagY(h))
  if (p.id !== target) return
  const my = tagY(h) - MARK_RISE
  g.poly([[tx - 3, my - 3], [tx + 3, my - 3], [tx, my + 1]], 'red')
}

function drawBanner(s, g) {
  const boss = s.boss
  if (boss.announceT <= 0) return
  g.rect(BOSS_X - BANNER_W / 2, BANNER_Y - 6, BANNER_W, BANNER_H, 'panel')
  g.glow(true)
  g.text('PHASE ' + boss.phase + ' : ' + PHASE_NAMES[boss.phase], BOSS_X, BANNER_Y, 'white', { size: 2, align: 'center' })
  g.glow(false)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawArena(g, a)
  drawThreats(s, g)
  drawBoss(s, g)
  drawShots(s, g, a)
  const target = targetId(s, a)
  a.players.forEach(function (p) {
    drawHero(s, g, a, p, target)
  })
  drawBanner(s, g)
}

const BOT_ORBIT = 64
// Le cercle des robots tourne de 0,25 radian par seconde ; à BOT_GAIN pixels de sa place, le robot pousse à fond.
const BOT_DRIFT = 0.25
const BOT_GAIN = 12
const BOT_ZONE_MARGIN = 10
const BOT_ORB_SIGHT = 34
const BOT_BEAM_MARGIN = 10
const BOT_FIRE_CYCLE = 40
const BOT_FIRE_ON = 33
const BOT_FIRE_SHIFT = 7

// Esquive d'un balayage : sortir du secteur par le bord le plus proche, en tournant autour du colosse.
function botBeamAway(s, h) {
  const out = { x: 0, y: 0 }
  const d = Math.max(1, Math.sqrt((h.x - BOSS_X) * (h.x - BOSS_X) + (h.y - BOSS_Y) * (h.y - BOSS_Y)))
  const theta = Math.atan2(h.y - BOSS_Y, h.x - BOSS_X)
  const margin = (PLAYER_R + BOT_BEAM_MARGIN) / d
  s.beams.forEach(function (b) {
    const width = Math.abs(b.arc) + 2 * margin
    const offset = wrapAngle(theta - Math.min(b.from, b.from + b.arc) + margin)
    if (offset > width) return
    const side = offset < width / 2 ? -1 : 1
    out.x += -Math.sin(theta) * side
    out.y += Math.cos(theta) * side
  })
  return out
}

function botThreatAway(s, a, h) {
  const out = botBeamAway(s, h)
  s.zones.forEach(function (z) {
    const d = a.dist(z.x, z.y, h.x, h.y)
    if (d > ZONE_R + BOT_ZONE_MARGIN) return
    out.x += d > 0.5 ? (h.x - z.x) / d : 1
    out.y += d > 0.5 ? (h.y - z.y) / d : 0
  })
  s.orbs.forEach(function (o) {
    if (a.dist(o.x, o.y, h.x, h.y) > BOT_ORB_SIGHT) return
    const len = Math.sqrt(o.vx * o.vx + o.vy * o.vy) || 1
    const cross = (h.x - o.x) * o.vy - (h.y - o.y) * o.vx
    const side = cross >= 0 ? 1 : -1
    out.x += (o.vy / len) * side
    out.y += (-o.vx / len) * side
  })
  return out
}

// L'équipier debout le plus proche d'un joueur à terre va le relever.
function botRescue(s, a, p) {
  let goal = null
  a.players.forEach(function (q) {
    const d = s.heroes[q.id]
    if (!d.down || goal !== null) return
    let nearest = null
    standing(s, a).forEach(function (r) {
      const o = s.heroes[r.id]
      if (nearest === null || a.dist(o.x, o.y, d.x, d.y) < a.dist(s.heroes[nearest].x, s.heroes[nearest].y, d.x, d.y)) nearest = r.id
    })
    if (nearest === p.id) goal = { x: d.x, y: d.y }
  })
  return goal
}

// Sans danger ni équipier à relever, chaque robot tient sa place sur un cercle qui tourne lentement
// autour du colosse : le groupe reste écarté et une seule attaque ne fauche pas tout le monde.
function botOrbit(h, p, a) {
  const slot = (p.id * 2 * Math.PI) / a.players.length + a.t * BOT_DRIFT
  const gx = BOSS_X + Math.cos(slot) * BOT_ORBIT
  const gy = BOSS_Y + Math.sin(slot) * BOT_ORBIT
  return { x: (gx - h.x) / BOT_GAIN, y: (gy - h.y) / BOT_GAIN }
}

function botInput(s, p, a) {
  const h = s.heroes[p.id]
  if (h.down) return { x: 0, y: 0, a: false }
  const away = botThreatAway(s, a, h)
  const rescue = botRescue(s, a, p)
  let move = away
  if (away.x === 0 && away.y === 0) move = rescue === null ? botOrbit(h, p, a) : { x: rescue.x - h.x, y: rescue.y - h.y }
  const len = Math.sqrt(move.x * move.x + move.y * move.y)
  const fire = (a.frame + p.id * BOT_FIRE_SHIFT) % BOT_FIRE_CYCLE < BOT_FIRE_ON
  if (len < DEAD_ZONE) return { x: 0, y: 0, a: fire }
  const k = len > 1 ? 1 / len : 1
  return { x: move.x * k, y: move.y * k, a: fire }
}

Arcadian.game({
  title: 'Le Colosse',
  tagline: 'Abats le colosse avec ta bande avant qu’il ne vous écrase tous',
  players: { min: 2, max: 8 },
  controls: 'stick+a',
  duration: 150,
  genre: ['cooperation', 'arene', 'reflexe'],
  tags: ['boss', 'tir', 'esquive', 'geant'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). Les légendes redisent le a.tell du début de manche
  // (MAINTIENS A = TIRER) ; la relève et les alertes tiennent dans les astuces, une seule légende par commande (C5).
  howto: {
    aim: 'Vide la barre de vie du colosse avant la fin du temps',
    pad: { stick: 'Se déplacer', a: 'Tirer (maintenir)' },
    tips: ['Chaque attaque s’annonce : sors de sa zone à temps', 'Reste au contact d’un équipier à terre pour le relever'],
  },
  format: 'round',
  goal: 'coop',
  music: 'epique',
  options: {
    place: { label: 'Nom du lieu', type: 'text', max: 12, default: 'LE RAVIN' },
    force: { label: 'Force du colosse', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
