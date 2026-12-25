// Rôle : jeu officiel « Foot Ressort », foot vu de côté entre deux équipes de diablotins à ressort, à un seul bouton.
// Contrat : sdk/SPEC.md v1.6, règles A à T, temps réel ; le pseudo suit chaque diablotin (B6), titres de fin (E15).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/foot-ressort.js, puis node scripts/make-shots.js foot-ressort.

// Terrain vu de côté : sol, murs, cages au ras des bords ; le bandeau du SDK occupe y < 14.
const GROUND_Y = 164
const WALL_L = 3
const WALL_R = 317
const MID_X = 160
const CAGE_DEPTH = 14
const CAGE_H = { petites: 34, normales: 44, grandes: 56 }
// Rattrapage (E6) : la cage de l'équipe qui mène grandit de 4 px par but d'écart au-delà du premier.
const CAGE_LEAD_STEP = 4
const CAGE_LEAD_MAX = 16
// Équipe en sous-nombre : sa cage rétrécit au rapport des effectifs, sans descendre sous 60 % (B3).
const CAGE_MIN_RATIO = 0.6
const LOW_CEIL_Y = 72
const BUMP_H = 14
const BUMP_HALF_W = 64
// Chaque équipe s'aligne dans sa moitié, entre ces deux abscisses.
const TEAM_ZONES = [[40, 136], [184, 280]]

// Diablotin : une tête ronde sur un ressort ; (x, y) est la ventouse posée au sol.
const HEAD_R = 6
const BIG_HEAD_R = 9
const SPRING_H = 11
const BODY_R = 5
const FOOT_W = 8
const PLAYER_MIN_X = 22
const PLAYER_MAX_X = 298
// Le pseudo garde sa place au-dessus de la tête : aucune tête ne monte au-dessus de HEAD_CEIL (B6).
const HEAD_CEIL = 27
const TAG_LIFT = 5
const TAG_MIN_Y = 20
// Balancier lent, environ 3 s pour un aller-retour : seul le sens de la bascule compte (C11).
const LEAN_MAX = 0.9
const LEAN_PERIOD_MIN = 2.6
const LEAN_PERIOD_MAX = 3.4
const JUMP_VX = 125
const JUMP_VY = 215
// Option « Force ressort » de 1 à 5.
const SPRING_FORCE = [0.8, 0.9, 1, 1.1, 1.2]
const GRAVITY = 540
const GROUND_FRICTION = 10
const ICE_FRICTION = 0.5
const BUMP_CLASH = 0.5
// Coup de ressort retourné : un appui en l'air, une fois par saut, frappe large pendant 0,3 s.
const KICK_SECONDS = 0.3
const KICK_REACH = 12
const KICK_SPEED = 260
const KICK_AIM = 0.35
const DENY_SECONDS = 0.25
const LAND_SECONDS = 0.15

// Ballon : vif, rebondissant, plafonné en vitesse pour rester lisible de loin (T14).
const BALL_R = 4
const BEACH_R = 7
const BALL_BOUNCE = 0.72
const BALL_DRAG = 0.15
const BALL_ROLL = 1.2
const BALL_MAX_SPEED = 330
const HIT_BOUNCE = 0.85
const HIT_BOOST = 70
const PLAYER_PUSH = 0.6
const BAR_PUSH = 60

// Terrains tirés au départ (T10) et règles folles, une nouvelle à chaque but, tirées sans remise.
const TERRAINS = ['TERRAIN PLAT', 'LA BOSSE', 'PLAFOND BAS']
const RULES = ['BALLON PLAGE', 'GRAVITE BASSE', 'TERRAIN GLACE', 'DEUX BALLONS', 'GROSSES TETES', 'VENT FOU', 'TRAMPOLINE', 'BOULET']
const NO_RULE = ''
const LOW_GRAVITY = 0.5
const BEACH_GRAVITY = 0.45
const BEACH_DRAG = 0.9
const BOULET_GRAVITY = 1.3
const BOULET_BOUNCE = 0.4
const BOULET_KICK = 0.6
const TRAMPO_BOUNCE = 0.95
const TRAMPO_KEEP = 0.65
const TRAMPO_MIN_VY = 90
const WIND_ACCEL = 90
const WIND_PLAYER = 40
const WIND_MIN = 4
const WIND_MAX = 7
// Les flèches du vent clignotent 0,6 s avant qu'il tourne (E11).
const WIND_WARN = 0.6

// Phases : engagement (point de chute montré 0,9 s avant, E11), jeu, but fêté, changement de côté.
const KICKOFF_SECONDS = 0.9
const KICKOFF_DY = 26
const KICKOFF_SHIFT = 44
const GOAL_SECONDS = 1.6
const SWAP_SECONDS = 2
const RETURN_SPEED = 170
const HALF_AT = 0.5
const DOUBLE_AT = 2 / 3
const DOUBLE_MULT = 2
const LAST_SECONDS = 10
const BEEP_FROM = 5
const BLINK_HZ = 2

// Points : chaque but rapporte à toute l'équipe qui marque, un de plus au buteur (T12).
const TEAM_POINTS = 3
const SCORER_POINTS = 1
// Un ballon repoussé à moins de 70 px de sa propre cage compte comme un arrêt.
const SAVE_ZONE = 70
const DOTS_MAX = 8

// Annonces espacées de 3 s au moins (G8) ; sons limités à 6 par seconde (H2) ; combo d'une octave au plus (H6).
const ANNOUNCE_GAP_FRAMES = 190
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const COMBO_MAX = 12
const AWARD_EVERY_FRAMES = 30
// Un titre décrit ce qu'a fait le joueur (T9) : ZEN ABSOLU ne va qu'à qui a très peu sauté, sinon BEAU RESSORT.
const ZEN_MAX_JUMPS = 10
// Titres de fin (E15, T9), par ordre de priorité ; `low` : le plus petit total l'emporte ; `max` : plafond.
const TITLES = [
  { text: 'BUTEUR FOU', stat: 'goals', min: 1 },
  { text: 'PASSEUR DE GENIE', stat: 'assists', min: 1 },
  { text: 'LE MUR', stat: 'saves', min: 1 },
  { text: 'ROI DU RETOURNE', stat: 'airHits', min: 1 },
  { text: 'CONTRE SON CAMP', stat: 'own', min: 1 },
  { text: "TETE EN L'AIR", stat: 'maxH', min: 1 },
  { text: 'AIMANT A BALLON', stat: 'touches', min: 1 },
  { text: 'KANGOUROU', stat: 'jumps', min: 1 },
  { text: 'ZEN ABSOLU', stat: 'jumps', min: 0, max: ZEN_MAX_JUMPS, low: true },
]
const FALLBACK_TITLE = 'BEAU RESSORT'

// Robot : il appuie sur des fronts (un appui toutes les 8 images au plus) et hésite parfois, sans a.rand.
const BOT_TAP_FRAMES = 8
const BOT_REACH = 70
const BOT_AIR_REACH = 22
const BOT_SKIP = 0.3
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Décor : public en points gris, nom du stade pâle sur le mur du fond, filets gris, lignes blanches.
const STAND_TOP = 20
const STAND_ROWS = 3
const STAND_GAP_X = 9
const STAND_GAP_Y = 5
const STAND_HOP = 2
const VENUE_Y = 46
const VENUE_MAX = 12
const VENUE_ALPHA = 0.16
const GHOST_ALPHA = 0.35
const NET_STEP = 6
const DOT_GAP = 6
const RULE_TEXT_Y = 169
// « BUT ! » et le pseudo du buteur restent au-dessus de la bande des annonces du SDK (y de 76 à 104).
const GOAL_TEXT_Y = 44
const NAME_TEXT_Y = 60
const WIND_Y = 40
const WIND_ARROWS = 5
const MARK_W = 5

function totalTime(a) {
  return a.t + a.timeLeft
}

function progress(a) {
  const total = totalTime(a)
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function hasRule(s, name) {
  return s.rule === name
}

// Sol : plat, ou relevé en bosse au centre ; la pente renvoie le ballon d'un côté ou de l'autre.
function groundAt(s, x) {
  if (s.terrain !== 'LA BOSSE') return GROUND_Y
  return GROUND_Y - BUMP_H * Math.max(0, 1 - Math.abs(x - MID_X) / BUMP_HALF_W)
}

function groundSlope(s, x) {
  if (s.terrain !== 'LA BOSSE' || Math.abs(x - MID_X) >= BUMP_HALF_W) return 0
  return x < MID_X ? -BUMP_H / BUMP_HALF_W : BUMP_H / BUMP_HALF_W
}

function ceilY(s, a) {
  return s.terrain === 'PLAFOND BAS' ? LOW_CEIL_Y : a.top + 2
}

function headRadius(s) {
  return hasRule(s, 'GROSSES TETES') ? BIG_HEAD_R : HEAD_R
}

function gravity(s) {
  return GRAVITY * (hasRule(s, 'GRAVITE BASSE') ? LOW_GRAVITY : 1)
}

// Équipe 0 à gauche, qui attaque à droite ; équipe 1 à droite, qui attaque à gauche.
function attackDir(s, id) {
  return s.side[id] === 0 ? 1 : -1
}

function teamSize(s, team) {
  return s.side.filter(function (t) {
    return t === team
  }).length
}

// Hauteur de la cage défendue par l'équipe `team` (0 : cage de gauche) : base, effectif, rattrapage.
function cageHeight(s, a, team) {
  const base = CAGE_H[a.opt.cages] === undefined ? CAGE_H.normales : CAGE_H[a.opt.cages]
  const mine = teamSize(s, team)
  const other = teamSize(s, 1 - team)
  const ratio = other > 0 ? a.clamp(mine / other, CAGE_MIN_RATIO, 1) : 1
  const lead = s.halfGoals[team] - s.halfGoals[1 - team]
  const bonus = lead >= 2 ? Math.min(CAGE_LEAD_MAX, (lead - 1) * CAGE_LEAD_STEP) : 0
  return Math.round(base * ratio) + bonus
}

function barY(s, a, team) {
  return GROUND_Y - cageHeight(s, a, team)
}

function ballRadius(s) {
  return hasRule(s, 'BALLON PLAGE') ? BEACH_R : BALL_R
}

function makeStats() {
  return { goals: 0, assists: 0, saves: 0, airHits: 0, own: 0, maxH: 0, touches: 0, jumps: 0 }
}

function makePlayer(a) {
  return {
    x: MID_X, y: GROUND_Y, vx: 0, vy: 0, air: false, homeX: MID_X,
    leanP: a.rand() * Math.PI * 2,
    leanW: (Math.PI * 2) / a.lerp(LEAN_PERIOD_MIN, LEAN_PERIOD_MAX, a.rand()),
    kickT: 0, kickUsed: false, kickHit: false, denyT: 0, landT: 0, jumpY: GROUND_Y,
    st: makeStats(),
  }
}

// Le ballon d'engagement attend sous le plafond, même bas : sinon il se montrait dans le plafond, puis sautait
// d'un coup sous lui au coup d'envoi (F11).
function makeBall(x, terrain, a) {
  const roof = terrain === 'PLAFOND BAS' ? LOW_CEIL_Y : a.top
  return {
    x: x, y: roof + KICKOFF_DY, vx: 0, vy: 0, held: true, last: -1, prev: -1, streak: 0, streakTeam: -1,
    touchF: -TOUCH_GAP_FRAMES,
  }
}

function lean(pl) {
  return LEAN_MAX * Math.sin(pl.leanP)
}

// Chacun se range dans la moitié de son équipe, à intervalles égaux, dans l'ordre des id ; à quatre par équipe,
// 24 px séparent deux voisins, moins qu'un pseudo : drawTags étage alors les pseudos (B6).
function placeHomes(s, a) {
  [0, 1].forEach(function (team) {
    const ids = a.players.filter(function (p) {
      return s.side[p.id] === team
    })
    const zone = TEAM_ZONES[team]
    ids.forEach(function (p, i) {
      s.pl[p.id].homeX = zone[0] + ((i + 0.5) * (zone[1] - zone[0])) / ids.length
    })
  })
}

// Équipes tirées au sort, effectifs à un près ; le terrain est tiré à chaque manche (B3, T10).
function initState(a) {
  const order = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const side = a.players.map(function () {
    return 0
  })
  order.forEach(function (id, i) {
    side[id] = i % 2
  })
  // Tiré avant l'état, dans le même ordre qu'avant (après les équipes) : le premier ballon en dépend.
  const terrain = TERRAINS[a.randInt(0, TERRAINS.length - 1)]
  const s = {
    terrain: terrain,
    rule: NO_RULE, bag: a.shuffle(RULES), phase: 'kickoff', phaseT: KICKOFF_SECONDS,
    half: 1, mult: 1, side: side, halfGoals: [0, 0], goals: [0, 0],
    balls: [makeBall(MID_X, terrain, a)], pl: a.players.map(function () {
      return makePlayer(a)
    }),
    wind: { dir: a.rand() < 0.5 ? -1 : 1, t: a.lerp(WIND_MIN, WIND_MAX, a.rand()) },
    // Le terrain tiré s'annonce au coup d'envoi (T10).
    ann: { lastF: -ANNOUNCE_GAP_FRAMES, beat: { text: terrain, color: 'white' }, rule: null },
    tells: 0, sfxFrames: [], lastTick: -1, goalTeam: -1, scorer: -1, own: false,
    doubled: false, lastCall: false, titles: a.players.map(function () {
      return ''
    }),
  }
  placeHomes(s, a)
  s.pl.forEach(function (pl) {
    pl.x = pl.homeX
    pl.y = groundAt(s, pl.x)
    pl.jumpY = pl.y
  })
  return s
}

// Le sens d'attaque est redit 2 s après la consigne du bouton, le temps de lire la première (G4).
const TELL_SIDE_AT = 2
// Trois mots au plus par consigne (G3).
const SIDE_TELLS = ['ATTAQUE A DROITE', 'ATTAQUE A GAUCHE']

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, a.clamp(Math.round(step), 0, COMBO_MAX))
}

// Deux annonces en attente au plus, lancées dès que 3 s ont passé (G8) : un temps fort de la manche (terrain,
// mi-temps, X2, fin) passe d'abord ; la règle folle du moment remplace celle qui attendait encore.
function queueAnnounce(s, text, color, isRule) {
  const item = { text: text, color: color }
  if (isRule) s.ann.rule = item
  else s.ann.beat = item
}

// Un temps fort tombe-t-il avant la fin de l'écart de 3 s ? Une mi-temps retardée par un but fêté est imminente.
function beatSoon(s, a) {
  const total = totalTime(a)
  const gap = ANNOUNCE_GAP_FRAMES * a.dt
  const due = [
    s.half === 1 ? HALF_AT * total - a.t : gap,
    s.doubled ? gap : DOUBLE_AT * total - a.t,
    s.lastCall ? gap : a.timeLeft - LAST_SECONDS,
  ]
  return due.some(function (t) {
    return t < gap
  })
}

// NOTE 2026-11 : avec une seule annonce en attente, une règle tombée juste après effaçait BUTS X2 ou
// 10 SECONDES. La règle attend qu'un temps fort proche soit passé ; elle reste écrite en bas du terrain.
function flushAnnounce(s, a) {
  if (a.frame - s.ann.lastF < ANNOUNCE_GAP_FRAMES) return
  let item = s.ann.beat
  if (item !== null) s.ann.beat = null
  else if (s.ann.rule !== null && !beatSoon(s, a)) {
    item = s.ann.rule
    s.ann.rule = null
  }
  if (item === null) return
  a.announce(item.text, item.color)
  s.ann.lastF = a.frame
}

function tellSide(s, a, p) {
  a.tell(p, SIDE_TELLS[s.side[p.id]])
}

function updateTells(s, a) {
  if (s.tells === 0) {
    s.tells = 1
    a.players.forEach(function (p) {
      a.tell(p, 'BONDIR ET FRAPPER')
    })
  } else if (s.tells === 1 && a.t >= TELL_SIDE_AT) {
    s.tells = 2
    a.players.forEach(function (p) {
      tellSide(s, a, p)
    })
  }
}

// Engagement : deux ballons partent chacun d'une moitié, un seul part du côté de l'équipe qui vient d'encaisser.
function resetBalls(s, a, x) {
  if (hasRule(s, 'DEUX BALLONS')) {
    s.balls = [makeBall(MID_X - KICKOFF_SHIFT, s.terrain, a), makeBall(MID_X + KICKOFF_SHIFT, s.terrain, a)]
  } else {
    s.balls = [makeBall(x, s.terrain, a)]
  }
  // Le ballon quitte le filet d'un coup : une gerbe marque sa réapparition à l'engagement (F11).
  s.balls.forEach(function (b) {
    a.burst(b.x, b.y, 'white', 6)
  })
  s.phase = 'kickoff'
  s.phaseT = KICKOFF_SECONDS
}

// Mi-temps mêlée : serpentin selon les scores, le meneur avec les derniers (T3, T5) ; à deux, on change de côté.
function redraft(s, a) {
  const ids = a.players.map(function (p) {
    return p.id
  })
  ids.sort(function (i, j) {
    return a.score(j) - a.score(i) || i - j
  })
  ids.forEach(function (id, k) {
    s.side[id] = k % 4 === 0 || k % 4 === 3 ? 0 : 1
  })
}

function startSwap(s, a) {
  s.half = 2
  s.halfGoals = [0, 0]
  if (a.opt.mix && a.players.length >= 3) redraft(s, a)
  else s.side = s.side.map(function (t) {
    return 1 - t
  })
  placeHomes(s, a)
  resetBalls(s, a, MID_X)
  s.phase = 'swap'
  s.phaseT = SWAP_SECONDS
  queueAnnounce(s, 'MI-TEMPS', 'white')
  playSfx(s, a, 'power')
  a.players.forEach(function (p) {
    tellSide(s, a, p)
  })
}

// Dernier tiers : buts doublés ; dix dernières secondes : annonce, lignes qui clignotent, un bip par seconde (D6, D7).
function updateTimeline(s, a) {
  if (s.half === 1 && s.phase !== 'goal' && progress(a) >= HALF_AT) startSwap(s, a)
  if (!s.doubled && progress(a) >= DOUBLE_AT) {
    s.doubled = true
    s.mult = DOUBLE_MULT
    queueAnnounce(s, 'BUTS X2', 'yellow')
    playSfx(s, a, 'power')
    a.intensity(0.85)
  }
  if (!s.lastCall && a.timeLeft <= LAST_SECONDS) {
    s.lastCall = true
    queueAnnounce(s, '10 SECONDES', 'white')
  }
  const second = Math.ceil(a.timeLeft)
  if (second <= BEEP_FROM && second > 0 && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function springForce(a) {
  return SPRING_FORCE[a.clamp(Math.round(a.opt.spring), 1, SPRING_FORCE.length) - 1]
}

// Au sol, le saut part dans le sens où le diablotin penche, souvent le mauvais : c'est là qu'on rit (T4).
function jump(s, a, pl) {
  const force = springForce(a)
  pl.vx = (Math.sin(lean(pl)) / Math.sin(LEAN_MAX)) * JUMP_VX * force
  pl.vy = -JUMP_VY * force
  pl.air = true
  pl.kickUsed = false
  pl.jumpY = pl.y
  pl.st.jumps += 1
  playSfx(s, a, 'jump')
}

// Tout appui a sa réponse à l'image : saut, coup de ressort, ou ressort écrasé quand l'appui est refusé (C8).
function onTap(s, a, pl) {
  if (s.phase === 'goal' || s.phase === 'swap') {
    pl.denyT = DENY_SECONDS
    return
  }
  if (!pl.air) {
    jump(s, a, pl)
    return
  }
  if (pl.kickUsed) {
    pl.denyT = DENY_SECONDS
    return
  }
  pl.kickUsed = true
  pl.kickT = KICK_SECONDS
  pl.kickHit = false
  playSfx(s, a, 'shoot')
}

function clampPlayerX(pl) {
  if (pl.x < PLAYER_MIN_X) {
    pl.x = PLAYER_MIN_X
    pl.vx = Math.abs(pl.vx) / 2
  } else if (pl.x > PLAYER_MAX_X) {
    pl.x = PLAYER_MAX_X
    pl.vx = -Math.abs(pl.vx) / 2
  }
}

// Le trampoline renvoie en l'air et rend le coup de ressort ; sinon le diablotin se pose et glisse un peu.
function land(s, pl, ground) {
  pl.y = ground
  if (hasRule(s, 'TRAMPOLINE') && pl.vy > TRAMPO_MIN_VY) {
    pl.vy = -pl.vy * TRAMPO_KEEP
    pl.kickUsed = false
    pl.jumpY = pl.y
    return
  }
  pl.vy = 0
  pl.air = false
  pl.kickT = 0
  pl.landT = LAND_SECONDS
}

function flyPlayer(s, a, pl) {
  pl.vy += gravity(s) * a.dt
  if (hasRule(s, 'VENT FOU')) pl.vx += WIND_PLAYER * s.wind.dir * a.dt
  pl.x += pl.vx * a.dt
  pl.y += pl.vy * a.dt
  clampPlayerX(pl)
  const highest = Math.max(HEAD_CEIL, ceilY(s, a) + 1) + SPRING_H + 2 * headRadius(s)
  if (pl.y < highest) {
    pl.y = highest
    pl.vy = Math.max(0, pl.vy)
  }
  pl.st.maxH = Math.max(pl.st.maxH, Math.round(pl.jumpY - pl.y))
  const ground = groundAt(s, pl.x)
  if (pl.y >= ground && pl.vy >= 0) land(s, pl, ground)
}

// Pendant un but fêté ou la mi-temps, chacun regagne sa place en glissant, sans téléportation (F11).
function walkPlayer(s, a, pl) {
  if (s.phase === 'goal' || s.phase === 'swap') {
    const gap = pl.homeX - pl.x
    const step = RETURN_SPEED * a.dt
    pl.x = Math.abs(gap) <= step ? pl.homeX : pl.x + Math.sign(gap) * step
    pl.vx = 0
  } else {
    const friction = hasRule(s, 'TERRAIN GLACE') ? ICE_FRICTION : GROUND_FRICTION
    pl.vx *= Math.max(0, 1 - friction * a.dt)
    pl.x += pl.vx * a.dt
    clampPlayerX(pl)
  }
  pl.y = groundAt(s, pl.x)
}

// Un joueur parti garde son diablotin, qui se balance sans sauter (B7).
function stepPlayer(s, a, p) {
  const pl = s.pl[p.id]
  pl.leanP = (pl.leanP + pl.leanW * a.dt) % (Math.PI * 2)
  pl.kickT = Math.max(0, pl.kickT - a.dt)
  pl.denyT = Math.max(0, pl.denyT - a.dt)
  pl.landT = Math.max(0, pl.landT - a.dt)
  if (a.connected(p) && a.pressed(p, 'a')) onTap(s, a, pl)
  if (pl.air) flyPlayer(s, a, pl)
  else walkPlayer(s, a, pl)
}

// Deux diablotins ne restent jamais l'un dans l'autre (E13) ; en l'air, les têtes qui se cognent rebondissent.
function separatePlayers(s, a) {
  const reach = 2 * headRadius(s) + 1
  const tall = SPRING_H + 2 * headRadius(s)
  for (let i = 0; i < s.pl.length; i++) {
    for (let j = i + 1; j < s.pl.length; j++) {
      const p = s.pl[i]
      const q = s.pl[j]
      const dx = q.x - p.x
      if (Math.abs(dx) >= reach || Math.abs(q.y - p.y) >= tall) continue
      const dir = dx >= 0 ? 1 : -1
      const push = (reach - Math.abs(dx)) / 2
      p.x = a.clamp(p.x - dir * push, PLAYER_MIN_X, PLAYER_MAX_X)
      q.x = a.clamp(q.x + dir * push, PLAYER_MIN_X, PLAYER_MAX_X)
      if (p.air || q.air) {
        const swap = (p.vx - q.vx) * BUMP_CLASH
        p.vx -= swap
        q.vx += swap
      }
    }
  }
}

function ballGravity(s) {
  if (hasRule(s, 'BALLON PLAGE')) return gravity(s) * BEACH_GRAVITY
  return gravity(s) * (hasRule(s, 'BOULET') ? BOULET_GRAVITY : 1)
}

function groundBounce(s) {
  if (hasRule(s, 'TRAMPOLINE')) return TRAMPO_BOUNCE
  return hasRule(s, 'BOULET') ? BOULET_BOUNCE : BALL_BOUNCE
}

function kickPower(s) {
  return hasRule(s, 'BOULET') ? BOULET_KICK : 1
}

function capSpeed(b) {
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
  if (v <= BALL_MAX_SPEED || v === 0) return
  b.vx *= BALL_MAX_SPEED / v
  b.vy *= BALL_MAX_SPEED / v
}

// Renvoie le ballon sur une surface de normale (nx, ny), unitaire et tournée vers lui ; rend la vitesse d'impact.
function reflect(b, nx, ny, bounce) {
  const vn = b.vx * nx + b.vy * ny
  if (vn >= 0) return 0
  b.vx -= (1 + bounce) * vn * nx
  b.vy -= (1 + bounce) * vn * ny
  return -vn
}

// Bout de poteau : un point dur, renvoyé comme un petit cercle.
function bouncePoint(b, px, py, r) {
  const dx = b.x - px
  const dy = b.y - py
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= r || d === 0) return
  b.x = px + (dx / d) * r
  b.y = py + (dy / d) * r
  reflect(b, dx / d, dy / d, BALL_BOUNCE)
}

// Barres transversales : le ballon roule dessus vers le terrain ou rebondit sur le bout du poteau.
function bounceBars(s, a, b, r) {
  [0, 1].forEach(function (team) {
    const bar = barY(s, a, team)
    const edge = team === 0 ? CAGE_DEPTH : a.W - CAGE_DEPTH
    const inside = team === 0 ? b.x <= edge : b.x >= edge
    if (inside && b.y < bar && b.y + r > bar) {
      b.y = bar - r
      reflect(b, 0, -1, BALL_BOUNCE)
      b.vx += (team === 0 ? 1 : -1) * BAR_PUSH * a.dt
    } else if (!inside) {
      bouncePoint(b, edge, bar, r)
    }
  })
}

function bounceBox(s, a, b, r) {
  if (b.x - r < WALL_L) {
    b.x = WALL_L + r
    b.vx = Math.abs(b.vx) * BALL_BOUNCE
  } else if (b.x + r > WALL_R) {
    b.x = WALL_R - r
    b.vx = -Math.abs(b.vx) * BALL_BOUNCE
  }
  if (b.y - r < ceilY(s, a)) {
    b.y = ceilY(s, a) + r
    b.vy = Math.abs(b.vy) * BALL_BOUNCE
  }
}

// Au sol, la série de touches s'arrête (combo) ; sur la bosse, la pente renvoie le ballon de son côté.
function bounceGround(s, a, b, r) {
  const ground = groundAt(s, b.x)
  if (b.y + r <= ground) return
  b.y = ground - r
  const slope = groundSlope(s, b.x)
  const norm = Math.sqrt(1 + slope * slope)
  reflect(b, slope / norm, -1 / norm, groundBounce(s))
  if (!hasRule(s, 'TERRAIN GLACE')) b.vx *= Math.max(0, 1 - BALL_ROLL * a.dt)
  b.streak = 0
  b.streakTeam = -1
}

function moveBall(s, a, b) {
  const r = ballRadius(s)
  b.vy += ballGravity(s) * a.dt
  if (hasRule(s, 'VENT FOU')) b.vx += WIND_ACCEL * s.wind.dir * a.dt
  const drag = Math.max(0, 1 - (hasRule(s, 'BALLON PLAGE') ? BEACH_DRAG : BALL_DRAG) * a.dt)
  b.vx *= drag
  b.vy *= drag
  capSpeed(b)
  b.x += b.vx * a.dt
  b.y += b.vy * a.dt
  bounceBox(s, a, b, r)
  bounceBars(s, a, b, r)
  bounceGround(s, a, b, r)
}

// La tête et le ressort penchent ensemble : ce qu'on voit est ce qui frappe.
function headPos(s, pl) {
  const l = lean(pl)
  const d = SPRING_H + headRadius(s)
  return { x: pl.x + Math.sin(l) * d, y: pl.y - Math.cos(l) * d }
}

function bodyPos(pl) {
  const l = lean(pl)
  return { x: pl.x + (Math.sin(l) * SPRING_H) / 2, y: pl.y - (Math.cos(l) * SPRING_H) / 2 }
}

// Un ballon posé sur une tête la touche à chaque image : une touche ne compte qu'une fois par 10 images.
const TOUCH_GAP_FRAMES = 10

// Touche : statistiques des titres, passeur possible, et combo d'équipe qui monte d'un demi-ton (T7, H6).
function touched(s, a, b, p, incoming, forced) {
  if (!forced && b.last === p.id && a.frame - b.touchF < TOUCH_GAP_FRAMES) return
  const team = s.side[p.id]
  const st = s.pl[p.id].st
  st.touches += 1
  const home = team === 0 ? 0 : a.W
  const toward = team === 0 ? incoming < 0 : incoming > 0
  if (toward && Math.abs(b.x - home) < SAVE_ZONE) st.saves += 1
  if (b.last !== p.id) {
    b.prev = b.last
    b.last = p.id
  }
  if (b.streakTeam === team) b.streak = Math.min(COMBO_MAX, b.streak + 1)
  else {
    b.streak = 0
    b.streakTeam = team
  }
  b.touchF = a.frame
  playSfx(s, a, 'bounce', b.streak)
}

// Choc ballon contre tête ou ressort : renvoi selon la normale, élan du diablotin transmis en partie.
function hitCircle(s, a, b, p, c, cr) {
  const r = ballRadius(s)
  const pl = s.pl[p.id]
  const dx = b.x - c.x
  const dy = b.y - c.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d >= cr + r) return
  const nx = d > 0 ? dx / d : 0
  const ny = d > 0 ? dy / d : -1
  const incoming = b.vx
  b.x = c.x + nx * (cr + r)
  b.y = c.y + ny * (cr + r)
  b.vx -= pl.vx * PLAYER_PUSH
  b.vy -= pl.vy * PLAYER_PUSH
  const impact = reflect(b, nx, ny, HIT_BOUNCE)
  b.vx += pl.vx * PLAYER_PUSH
  b.vy += pl.vy * PLAYER_PUSH
  // NOTE 2026-11 : avec l'élan donné même aux diablotins posés, des robots immobiles marquaient cinq buts par
  // manche ; seul celui qui a sauté donne de l'élan, pour que l'adresse décide plus que le hasard (E10).
  if (impact > 0) {
    const boost = pl.air ? HIT_BOOST * kickPower(s) : 0
    b.vx += nx * boost
    b.vy += ny * boost
    touched(s, a, b, p, incoming, false)
  }
  capSpeed(b)
}

// Coup de ressort retourné : frappe franche, loin du corps, un peu vers la cage adverse et vers le haut.
function tryKick(s, a, b, p) {
  const pl = s.pl[p.id]
  if (pl.kickT <= 0 || pl.kickHit) return
  const h = headPos(s, pl)
  const reach = headRadius(s) + ballRadius(s) + KICK_REACH
  if (a.dist(b.x, b.y, h.x, h.y) > reach) return
  const c = bodyPos(pl)
  const len = Math.max(1, a.dist(b.x, b.y, c.x, c.y))
  const dirX = (b.x - c.x) / len + attackDir(s, p.id) * KICK_AIM
  const dirY = (b.y - c.y) / len - KICK_AIM
  const norm = Math.max(0.01, Math.sqrt(dirX * dirX + dirY * dirY))
  const incoming = b.vx
  b.vx = (dirX / norm) * KICK_SPEED * kickPower(s)
  b.vy = (dirY / norm) * KICK_SPEED * kickPower(s)
  pl.kickHit = true
  pl.st.airHits += 1
  a.burst(b.x, b.y, 'white', 8)
  a.shake(2, 0.12)
  touched(s, a, b, p, incoming, true)
}

// But : toute l'équipe marque, le buteur un point de plus ; un but contre son camp compte pour l'adversaire.
function scoreGoal(s, a, b, team) {
  s.phase = 'goal'
  s.phaseT = GOAL_SECONDS
  s.goalTeam = team
  s.goals[team] += 1
  s.halfGoals[team] += 1
  s.balls.forEach(function (ball) {
    ball.held = true
  })
  const scorer = b.last
  s.scorer = scorer
  s.own = scorer >= 0 && s.side[scorer] !== team
  if (scorer >= 0 && s.own) s.pl[scorer].st.own += 1
  if (scorer >= 0 && !s.own) s.pl[scorer].st.goals += 1
  if (!s.own && b.prev >= 0 && b.prev !== scorer && s.side[b.prev] === team) s.pl[b.prev].st.assists += 1
  a.players.forEach(function (p) {
    if (s.side[p.id] !== team || !a.connected(p)) return
    const n = (TEAM_POINTS + (p.id === scorer ? SCORER_POINTS : 0)) * s.mult
    const h = headPos(s, s.pl[p.id])
    a.addScore(p, n)
    a.popup(Math.round(h.x), Math.round(h.y - 10), '+' + n, p.color)
    a.rumble(p, 200)
  })
  a.burst(b.x, b.y, 'white', 30)
  a.shake(4, 0.3)
  playSfx(s, a, 'coin')
}

function checkGoal(s, a, b) {
  if (b.x < CAGE_DEPTH && b.y > barY(s, a, 0)) scoreGoal(s, a, b, 1)
  else if (b.x > a.W - CAGE_DEPTH && b.y > barY(s, a, 1)) scoreGoal(s, a, b, 0)
}

// Une nouvelle règle à chaque but, tirée sans remise jusqu'à épuisement du sac (T10).
function nextRule(s, a, color) {
  if (!a.opt.crazy) return
  if (s.bag.length === 0) {
    s.bag = a.shuffle(RULES.filter(function (r) {
      return r !== s.rule
    }))
  }
  s.rule = s.bag.shift()
  queueAnnounce(s, s.rule, color, true)
}

function updateWind(s, a) {
  if (!hasRule(s, 'VENT FOU')) return
  s.wind.t -= a.dt
  if (s.wind.t > 0) return
  s.wind.dir = -s.wind.dir
  s.wind.t = a.lerp(WIND_MIN, WIND_MAX, a.rand())
  playSfx(s, a, 'blip')
}

// Après un but, l'engagement tombe dans la moitié de l'équipe qui vient d'encaisser (E6).
function updatePhase(s, a) {
  if (s.phase === 'play') return
  s.phaseT -= a.dt
  if (s.phaseT > 0) return
  if (s.phase === 'goal') {
    nextRule(s, a, s.scorer >= 0 ? a.players[s.scorer].color : 'white')
    resetBalls(s, a, s.goalTeam === 1 ? MID_X - KICKOFF_SHIFT : MID_X + KICKOFF_SHIFT)
  } else if (s.phase === 'swap') {
    s.phase = 'kickoff'
    s.phaseT = KICKOFF_SECONDS
  } else {
    s.phase = 'play'
    s.balls.forEach(function (b) {
      b.held = false
    })
  }
}

function stepBalls(s, a) {
  s.balls.forEach(function (b) {
    if (b.held) return
    moveBall(s, a, b)
    a.players.forEach(function (p) {
      const pl = s.pl[p.id]
      tryKick(s, a, b, p)
      hitCircle(s, a, b, p, headPos(s, pl), headRadius(s))
      hitCircle(s, a, b, p, bodyPos(pl), BODY_R)
    })
    if (s.phase === 'play') checkGoal(s, a, b)
  })
}

// Titres (E15, T9) : chaque titre va au meilleur de sa statistique parmi ceux qui n'en ont pas encore.
function pickTitles(s, a) {
  const out = a.players.map(function () {
    return ''
  })
  TITLES.forEach(function (t) {
    let best = -1
    a.players.forEach(function (p) {
      const v = s.pl[p.id].st[t.stat]
      if (out[p.id] !== '' || v < t.min || (t.max !== undefined && v > t.max)) return
      if (best < 0 || (t.low ? v < s.pl[best].st[t.stat] : v > s.pl[best].st[t.stat])) best = p.id
    })
    if (best >= 0) out[best] = t.text
  })
  return out.map(function (text) {
    return text === '' ? FALLBACK_TITLE : text
  })
}

// Les titres suivent la manche deux fois par seconde, et une dernière fois au tout dernier pas.
function updateAwards(s, a) {
  if (a.frame % AWARD_EVERY_FRAMES !== 0 && a.timeLeft > a.dt * 1.5) return
  const titles = pickTitles(s, a)
  a.players.forEach(function (p) {
    if (titles[p.id] === s.titles[p.id]) return
    s.titles[p.id] = titles[p.id]
    a.award(p, titles[p.id])
  })
}

function updateRound(s, a) {
  updateTells(s, a)
  updateTimeline(s, a)
  updateWind(s, a)
  a.players.forEach(function (p) {
    stepPlayer(s, a, p)
  })
  separatePlayers(s, a)
  stepBalls(s, a)
  updatePhase(s, a)
  flushAnnounce(s, a)
  updateAwards(s, a)
}

function lastBlink(a) {
  return a.timeLeft <= LAST_SECONDS && Math.floor(a.t * BLINK_HZ * 2) % 2 === 1
}

// Le public saute quand un but est fêté.
function drawStands(s, g, a) {
  const cheer = s.phase === 'goal'
  for (let row = 0; row < STAND_ROWS; row++) {
    for (let x = 6 + (row % 2) * 4; x < a.W - 4; x += STAND_GAP_X) {
      const hop = cheer && Math.floor(a.t * 8 + x / STAND_GAP_X) % 2 === 0 ? STAND_HOP : 0
      g.rect(x, STAND_TOP + row * STAND_GAP_Y - hop, 2, 2, 'gray')
    }
  }
}

function drawVenue(g, a) {
  g.alpha(VENUE_ALPHA)
  g.text(a.opt.venue, MID_X, VENUE_Y, 'white', { size: 2, align: 'center' })
  g.alpha(1)
}

function drawCeiling(s, g, a) {
  if (s.terrain !== 'PLAFOND BAS') return
  g.rect(0, a.top, a.W, LOW_CEIL_Y - a.top, 'panel')
  g.rect(0, LOW_CEIL_Y - 3, a.W, 3, 'gray')
}

// Sol et lignes ; les lignes clignotent pendant les dix dernières secondes (D7, F14 : 2 Hz).
function drawGround(s, g, a) {
  const line = lastBlink(a) ? 'gray' : 'white'
  if (s.terrain === 'LA BOSSE') {
    const left = MID_X - BUMP_HALF_W
    const right = MID_X + BUMP_HALF_W
    const peak = GROUND_Y - BUMP_H
    g.poly([[0, GROUND_Y], [left, GROUND_Y], [MID_X, peak], [right, GROUND_Y], [a.W, GROUND_Y], [a.W, a.H], [0, a.H]], 'panel')
    g.line(0, GROUND_Y, left, GROUND_Y, line)
    g.line(left, GROUND_Y, MID_X, peak, line)
    g.line(MID_X, peak, right, GROUND_Y, line)
    g.line(right, GROUND_Y, a.W, GROUND_Y, line)
  } else {
    g.rect(0, GROUND_Y, a.W, a.H - GROUND_Y, 'panel')
    g.line(0, GROUND_Y, a.W, GROUND_Y, line)
  }
  g.rect(MID_X - 1, Math.round(groundAt(s, MID_X)) + 3, 2, 6, 'gray')
}

// Cage : poteau et barre blancs, filet gris ; au-dessus, une pastille par but encaissé depuis la mi-temps (G5).
function drawCage(s, g, a, team) {
  const bar = barY(s, a, team)
  const edge = team === 0 ? CAGE_DEPTH : a.W - CAGE_DEPTH
  const back = team === 0 ? WALL_L : WALL_R
  const lo = Math.min(edge, back)
  for (let y = bar + NET_STEP; y < GROUND_Y; y += NET_STEP) g.line(lo, y, lo + CAGE_DEPTH - WALL_L, y, 'gray')
  for (let x = lo + NET_STEP; x < lo + CAGE_DEPTH - WALL_L; x += NET_STEP) g.line(x, bar, x, GROUND_Y, 'gray')
  g.line(back, bar, back, GROUND_Y, 'gray')
  g.rect(lo, bar - 1, CAGE_DEPTH - WALL_L + 1, 2, 'white')
  g.rect(edge - 1, bar - 1, 2, GROUND_Y - bar + 1, 'white')
  const dots = Math.min(DOTS_MAX, s.halfGoals[1 - team])
  for (let i = 0; i < dots; i++) {
    const x = team === 0 ? WALL_L + 3 + i * DOT_GAP : WALL_R - 3 - i * DOT_GAP
    g.circle(x, bar - 6, 2, 'white')
  }
}

// Vent : flèches grises en haut du terrain, qui clignotent 0,6 s avant de tourner (E11).
function drawWind(s, g, a) {
  if (!hasRule(s, 'VENT FOU')) return
  if (s.wind.t < WIND_WARN && Math.floor(a.t * 8) % 2 === 0) return
  const d = s.wind.dir
  for (let i = 0; i < WIND_ARROWS; i++) {
    const x = Math.round(((i + 0.5) * a.W) / WIND_ARROWS)
    g.line(x - 3 * d, WIND_Y - 3, x, WIND_Y, 'gray')
    g.line(x, WIND_Y, x - 3 * d, WIND_Y + 3, 'gray')
    g.line(x - 8 * d, WIND_Y, x, WIND_Y, 'gray')
  }
}

// Point de chute de l'engagement, montré tant que le ballon est tenu en l'air (E11).
function drawMarkers(s, g) {
  if (s.phase !== 'kickoff' && s.phase !== 'swap') return
  s.balls.forEach(function (b) {
    const x = Math.round(b.x)
    const y = Math.round(groundAt(s, b.x))
    g.poly([[x - MARK_W, y - 7], [x + MARK_W, y - 7], [x, y - 2]], 'white')
    g.line(x, Math.round(b.y) + 6, x, y - 9, 'gray')
  })
}

function drawBall(s, g, b) {
  const r = ballRadius(s)
  const x = Math.round(b.x)
  const y = Math.round(b.y)
  const color = s.mult > 1 ? 'yellow' : hasRule(s, 'BOULET') ? 'gray' : 'white'
  g.glow(s.mult > 1)
  g.circle(x, y, r, color)
  g.glow(false)
  if (hasRule(s, 'BALLON PLAGE')) g.rect(x - r + 1, y - 1, 2 * r - 1, 2, 'gray')
  else if (hasRule(s, 'BOULET')) g.ring(x, y, r, 'white')
  else g.rect(x - 1, y - 1, 2, 2, 'black')
}

// Pseudo de 8 lettres au plus (PROTOCOL §10.3), 6 px par lettre en taille 1.
const TAG_CHARS = 8
const TAG_CHAR_W = 6
// Hauteur d'un pseudo avec son fond (7 + 2 px) : un pseudo qui en chevauche un autre monte d'autant.
const TAG_STAGGER = 9
const ZIG_W = 2
const COILS = 4
const SQUASH = 0.6

function tagClash(spots, x, y, w) {
  return spots.some(function (sp) {
    return Math.abs(sp.x - x) * 2 < sp.w + w && Math.abs(sp.y - y) < TAG_STAGGER
  })
}

// NOTE 2026-11 : autour du ballon, les diablotins se serrent et leurs pseudos se couvraient (« TOMX » dans les
// aperçus) ; un étage fixe par place d'équipe ne tenait qu'à l'arrêt. Chacun, dans l'ordre des id pour ne pas
// sauter d'une image à l'autre, monte d'un cran tant qu'il chevauche un pseudo déjà posé (B6, F9).
function drawTags(s, g, a) {
  const spots = []
  a.players.forEach(function (p) {
    const h = headPos(s, s.pl[p.id])
    const w = TAG_CHAR_W * Math.min(TAG_CHARS, p.name.trim().length)
    const half = Math.ceil(w / 2) + 1
    const x = a.clamp(Math.round(h.x), half, a.W - half)
    let y = Math.round(h.y - headRadius(s) - TAG_LIFT)
    for (let k = 0; k < spots.length && tagClash(spots, x, y, w); k++) y -= TAG_STAGGER
    y = Math.max(TAG_MIN_Y, y)
    spots.push({ x: x, y: y, w: w })
    g.tag(p, x, y)
  })
}

// Diablotin : ventouse, ressort en zigzag, tête ronde à sa couleur ; il fait la culbute pendant un coup en l'air.
function drawPlayer(s, g, a, p) {
  const pl = s.pl[p.id]
  const hr = headRadius(s)
  const spin = pl.kickT > 0 ? Math.PI * 2 * (1 - pl.kickT / KICK_SECONDS) : 0
  const th = lean(pl) + spin
  const ux = Math.sin(th)
  const uy = -Math.cos(th)
  const c = bodyPos(pl)
  const len = SPRING_H * (pl.denyT > 0 || pl.landT > 0 ? SQUASH : 1)
  const fx = c.x - (ux * SPRING_H) / 2
  const fy = c.y - (uy * SPRING_H) / 2
  const hx = Math.round(fx + ux * (len + hr))
  const hy = Math.round(fy + uy * (len + hr))
  const dir = attackDir(s, p.id)
  g.alpha(a.connected(p) ? 1 : GHOST_ALPHA)
  g.rect(Math.round(fx - FOOT_W / 2), Math.round(fy - 1), FOOT_W, 2, 'gray')
  for (let k = 0; k < COILS; k++) {
    const z0 = k === 0 ? 0 : (k % 2 === 1 ? ZIG_W : -ZIG_W)
    const z1 = k + 1 === COILS ? 0 : ((k + 1) % 2 === 1 ? ZIG_W : -ZIG_W)
    const x0 = fx + (ux * len * k) / COILS - uy * z0
    const y0 = fy + (uy * len * k) / COILS + ux * z0
    const x1 = fx + (ux * len * (k + 1)) / COILS - uy * z1
    const y1 = fy + (uy * len * (k + 1)) / COILS + ux * z1
    g.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), p.color)
  }
  g.circle(hx, hy, hr, p.color)
  g.line(hx, hy - hr, hx + dir * 2, hy - hr - 3, p.color)
  g.rect(hx - 3, hy - 2, 2, 2, 'white')
  g.rect(hx + 1, hy - 2, 2, 2, 'white')
  g.rect(hx + (dir > 0 ? 2 : -3), hy - 1, 1, 1, 'black')
  g.rect(hx + (dir > 0 ? -2 : 1), hy - 1, 1, 1, 'black')
  if (pl.denyT > 0) g.ring(hx, hy, hr + 2, 'white')
  g.alpha(1)
  const ay = Math.round(fy) - 3
  const ax = Math.round(fx) + dir * 7
  g.poly([[ax + dir * 3, ay], [ax, ay - 3], [ax, ay + 3]], 'white')
}

// « BUT ! » près de la cage touchée, et le pseudo du buteur à sa couleur, sans un mot de plus (T13).
function drawTexts(s, g, a) {
  if (s.phase === 'goal') {
    const x = s.goalTeam === 1 ? CAGE_DEPTH + 40 : a.W - CAGE_DEPTH - 40
    g.glow(true)
    g.text('BUT !', x, GOAL_TEXT_Y, 'white', { size: 2, align: 'center' })
    g.glow(false)
    if (s.scorer >= 0) {
      const p = a.players[s.scorer]
      g.text(p.name, MID_X, NAME_TEXT_Y, p.color, { size: 2, align: 'center' })
    }
  }
  if (s.rule !== NO_RULE) g.text(s.rule, MID_X, RULE_TEXT_Y, 'white', { align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawCeiling(s, g, a)
  drawStands(s, g, a)
  drawVenue(g, a)
  drawWind(s, g, a)
  drawGround(s, g, a)
  drawCage(s, g, a, 0)
  drawCage(s, g, a, 1)
  drawMarkers(s, g)
  a.players.forEach(function (p) {
    drawPlayer(s, g, a, p)
  })
  // Pseudos après les diablotins, qu'une tête ne cache plus (F10) ; le ballon reste devant tout.
  drawTags(s, g, a)
  s.balls.forEach(function (b) {
    drawBall(s, g, b)
  })
  drawTexts(s, g, a)
}

// Pseudo-hasard pur (image, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(a, id) {
  const n = Math.sin(a.frame * HASH_MUL_FRAME + id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

function nearestBall(s, a, pl) {
  let best = null
  s.balls.forEach(function (b) {
    if (best === null || a.dist(b.x, b.y, pl.x, pl.y) < a.dist(best.x, best.y, pl.x, pl.y)) best = b
  })
  return best
}

// Le robot ne lit que l'écran : il saute quand il penche du bon côté, frappe en l'air quand le ballon passe.
const BOT_CLOSE = 16
const BOT_LEAN_MIN = 0.3

function botInput(s, p, a) {
  const id = typeof p === 'number' ? p : p.id
  const pl = s.pl[id]
  const edge = (a.frame + id * 3) % BOT_TAP_FRAMES === 0
  if (!edge || s.phase === 'goal' || s.phase === 'swap' || botNoise(a, id) < BOT_SKIP) return { a: false }
  const b = nearestBall(s, a, pl)
  if (b === null) return { a: false }
  if (pl.air) {
    const h = headPos(s, pl)
    return { a: !pl.kickUsed && a.dist(b.x, b.y, h.x, h.y) < BOT_AIR_REACH }
  }
  const dx = b.x - pl.x
  const ahead = dx * attackDir(s, id) > 0
  const want = Math.abs(dx) < BOT_CLOSE && ahead ? attackDir(s, id) : dx >= 0 ? 1 : -1
  const tilt = Math.sin(lean(pl))
  return { a: tilt * want > BOT_LEAN_MIN && (Math.abs(dx) < BOT_REACH || botNoise(a, id + 1) < 0.5) }
}

Arcadian.game({
  title: 'Foot Ressort',
  tagline: "Saute sur ton ressort et marque dans la cage d'en face",
  players: { min: 2, max: 8 },
  controls: 'tap',
  duration: 120,
  genre: ['sport', 'reflexe'],
  tags: ['foot', 'ressort', 'equipes', 'physique', 'stade'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'neon',
  music: 'fete',
  // NOTE 2026-11 : la légende de A redit le a.tell de début de manche (BONDIR ET FRAPPER), SPEC C5 et S6.
  howto: {
    aim: 'Marque des buts : chacun rapporte à toute ton équipe',
    pad: { a: 'Bondir et frapper' },
    tips: ['Saute quand tu penches vers la cage adverse', "Appuie en l'air pour un coup de ressort retourné"],
  },
  options: {
    venue: { label: 'Nom du stade', type: 'text', max: 12, default: 'LE BOND' },
    crazy: { label: 'Règles folles', type: 'toggle', default: true, labels: { true: 'Règles folles', false: 'Règles normales' } },
    mix: { label: 'Mi-temps mêlée', type: 'toggle', default: true, labels: { true: 'Avec mélange', false: 'Sans mélange' } },
    spring: { label: 'Force ressort', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très faible', 2: 'Faible', 3: 'Normale', 4: 'Forte', 5: 'Très forte' } },
    cages: { label: 'Taille des cages', type: 'choice', choices: ['petites', 'normales', 'grandes'], default: 'normales' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
