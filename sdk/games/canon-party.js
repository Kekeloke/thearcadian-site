// Canon Party : jeu officiel Arcadian au tour par tour, et exemple de référence pour le Studio.
//
// Rôle : artillerie vue de profil. Chaque joueur a un canon posé sur un relief destructible. À son tour, il règle
//   l'angle (haut, bas) et la puissance (gauche, droite) sous les yeux de tous, puis tire avec A.
// Contrat : sdk/SPEC.md, règles A à M ; tour par tour §12 (a.endTurn(wait)) ; pas d'écran privé (§13) : rien de
//   secret dans ce jeu, le téléphone reste une manette.
// Invariants :
//   - le relief est une hauteur par colonne de COL_W pixels, symétrique au départ, jamais creusé sous FLOOR_Y ;
//   - la visée de chaque canon (elev, power) est publique : son fût la montre toujours ; pendant le tour, l'arc
//     prévu (sans le vent) et les valeurs s'affichent sur l'écran commun ;
//   - un canon touché garde un bouclier (guard) jusqu'au début de son tour suivant : il tire entre deux pertes ;
//   - un obus vole FLIGHT_MAX secondes au plus, puis éclate en l'air : le coup se résout en moins de SHOT_WAIT (M8) ;
//   - bot ne modifie pas s et ne consomme pas le hasard : son bruit est un hachage pur du numéro de tour.
// Testé par : node sdk/validator/cli.js sdk/games/canon-party.js ; node scripts/make-shots.js canon-party.

// Relief : une hauteur (y du sol) par colonne ; le plancher FLOOR_Y n'est jamais creusé (E12).
const COL_W = 2
const COLS = 160
const FLOOR_Y = 172
const GROUND_BASE = 116
const GROUND_TOP_MIN = 62
const HILL_AMPS = [24, 11, 5]
const HILL_WAVES = [1.1, 2.6, 5.3]
const PAD_HALF = 8
// NOTE 2026-11 : marge réduite de 20 à 4 pixels. À 6 joueurs, deux canons sont à 52 pixels l'un de l'autre, plus
// que l'étiquette d'un pseudo de 8 lettres (49) : les noms ne se touchent plus, quel que soit le relief.
const SLOT_MARGIN = 4

// Canons : le centre du fût est à CANNON_MID pixels au-dessus du sol sur lequel il repose.
const CANNON_MID = 4
const CANNON_HIT_R = 6
const BLAST_R = 20
const CRATER_R = 13
const CRATER_R_FINALE = 17
const FALL_SPEED = 90
const MUZZLE_DIST = 7
const HIT_FLASH = 0.25

// Visée : élévation en degrés vers l'avant du canon (au-delà de 90, par-dessus l'épaule), puissance en %.
const ELEV_MIN = 10
const ELEV_MAX = 170
const ELEV_START = 50
const ELEV_SPEED = 45
const POWER_MIN = 20
const POWER_MAX = 100
const POWER_START = 60
const POWER_SPEED = 40

// Vol : gravité forte et départ rapide, pour qu'un tir traverse l'écran en une seconde environ.
const GRAVITY = 1000
const SPEED_MAX = 560
const SUBSTEPS = 3
const FLIGHT_MAX = 1.2
const SHOT_WAIT = 1.5
const TRAIL_MAX = 10
const WIND_STEP = 45
const WIND_LEVELS = { calme: 1, normal: 3, 'tempête': 5 }

// Rythme : la manche ne finit jamais dans ses premières secondes (D3) ; le dernier tiers et le duel final
// doublent les dégâts ; un canon touché garde un bouclier jusqu'à son prochain tour.
const MIN_ROUND_SECONDS = 6
const FINALE_FROM = 2 / 3
const DAMAGE = 1
const DAMAGE_FINALE = 2
const LAST_SECONDS = 10
const TEXT_SECONDS = 2
const BLAST_SECONDS = 0.45
const BLASTS_MAX = 6
const SFX_WINDOW = 60
const SFX_MAX = 7

// Décor : cinq couleurs, aucune n'est une couleur joueur (B5, F6).
const SKY = 'bg'
const EARTH = '#14204a'
const EDGE = 'blue'
const STAR = 'gray'
const INK = 'white'
const STAR_COUNT = 60
const MOON_X = 282
const MOON_Y = 40
const MOON_R = 13
const MOON_BITE = 5
const STAR_DEPTH = 80
const STAR_ALPHA_MIN = 0.45
const BIG_STAR_SHARE = 0.85
const EDGE_H = 2
const VEIN_DEPTH = 8
const VEIN_ALPHA = 0.35
const WRECK_ALPHA = 0.6

// Repères au-dessus d'un canon, en pixels depuis le sol où il repose : les vies passent au-dessus du fût dressé.
const LIFE_GAP = 4
const LIFE_LIFT = 6
const MARKER_LIFT = 23
const MARKER_BOB_SPEED = 6
const AIM_ECHO = 0.2
const AIM_RING_R = 9
const GUARD_R = 10
const GUARD_ALPHA = 0.7
const TAG_LIFT = 30
const TAG_STAGGER = 8
const TAG_X_MIN = 25

// Ciel : flèche du vent au centre, alerte de fin dessous, message de l'organisateur gravé dans le plancher.
const WIND_X = 160
const WIND_Y = 22
const WIND_LABEL_GAP = 40
const WIND_ARROW_STEP = 6
const ALERT_Y = 46
const BANNER_Y = 172
const SHELL_R = 2
const BLAST_CORE = 0.3

// Visée publique : fût long jusqu'à la bouche d'où part l'obus, bout blanc ; arc prévu sur ARC_DOTS points espacés
// de ARC_DOT_STEPS pas de vol ; angle et force du joueur du tour de part et d'autre du vent.
const BARREL_LEN = MUZZLE_DIST
const BARREL_HALF = 1.5
const BARREL_TIP = 2
const ARC_DOTS = 14
const ARC_DOT_STEPS = 2
const ARC_ALPHA_MIN = 0.35
const AIM_TEXT_X = 4

// Robot : réfléchit, vise à peu près, puis s'améliore à chaque tir (erreur multipliée par BOT_ERROR_DECAY).
const BOT_THINK = 1.2
const BOT_ELEVS = [42, 56, 70]
const BOT_POWER_STEPS = 32
const BOT_SIM_DT = 1 / 60
const BOT_ERROR_START = 24
const BOT_ERROR_DECAY = 0.72
const BOT_TOLERANCE = 1.5
const BOT_LEADER_PULL = 40
const HASH_U = 12.9898
const HASH_V = 78.233
const HASH_SCALE = 43758.5453

// Affût et tourelle ; les rangées vides du haut gardent la place du fût, dessiné à part selon la visée (drawBarrel).
// `#` prend la couleur du joueur.
const CANNON = ['...........', '...........', '...........', '...#####...', '.#########.', '###########', '#w##w#w##w#', '.#.#...#.#.']
const WRECK = ['...........', '...........', '...........', '.....#.....', '..#.###.#..', '.#########.', '###.###.###', '.#.#...#.#.']

function isFinale(s) {
  return s.finaleT >= 0
}

// NOTE 2026-11 : le dernier tiers seul n'arrivait jamais quand les canons tombent vite (manches de 22 à 61 s
// entre robots) ; le duel final, dès 3 joueurs, double aussi les dégâts : il dure moins et le second peut revenir (E6).
function finaleDue(a) {
  const total = a.t + a.timeLeft
  const duel = a.players.length > 2 && a.alive().length === 2
  return duel || (total > 0 && a.t >= total * FINALE_FROM)
}

// Pseudo-hasard pur : le décor et le robot en ont besoin sans toucher à s ni décaler a.rand().
function hash01(u, v) {
  const n = Math.sin(u * HASH_U + v * HASH_V) * HASH_SCALE
  return n - Math.floor(n)
}

// Garde-fou H2 : la plateforme ignore le neuvième son d'une seconde. Une explosion qui touche trois canons
// en demande sept d'un coup : on compte les sons des SFX_WINDOW derniers pas et on s'arrête à SFX_MAX.
function playSound(s, a, name) {
  s.sounds = s.sounds.filter(function (frame) {
    return a.frame - frame < SFX_WINDOW
  })
  if (s.sounds.length >= SFX_MAX) return
  s.sounds.push(a.frame)
  a.sfx(name)
}

function columnAt(x) {
  return Math.max(0, Math.min(COLS - 1, Math.floor(x / COL_W)))
}

function groundAt(s, x) {
  return s.ground[columnAt(x)]
}

// Relief symétrique : la colonne col et son miroir ont la même hauteur, deux places miroirs se valent (B3).
function buildGround(a) {
  const phases = HILL_WAVES.map(function () {
    return a.rand() * Math.PI * 2
  })
  const ground = []
  for (let col = 0; col < COLS; col++) {
    const fromEdge = Math.min(col, COLS - 1 - col) / (COLS / 2)
    let y = GROUND_BASE
    for (let k = 0; k < HILL_WAVES.length; k++) {
      y -= HILL_AMPS[k] * Math.sin(fromEdge * Math.PI * HILL_WAVES[k] + phases[k])
    }
    ground.push(Math.round(a.clamp(y, GROUND_TOP_MIN, FLOOR_Y - 20)))
  }
  return ground
}

// Un replat sous chaque canon : aucun ne commence penché au bord d'une pente.
function flattenPad(ground, x) {
  const level = ground[columnAt(x)]
  for (let col = columnAt(x - PAD_HALF); col <= columnAt(x + PAD_HALF); col++) ground[col] = level
}

function slotX(a, slot, count) {
  return SLOT_MARGIN + ((slot + 0.5) * (a.W - 2 * SLOT_MARGIN)) / count
}

// Places réparties sur toute la largeur et tirées au sort ; chaque canon regarde vers le centre.
function initState(a) {
  const ground = buildGround(a)
  const slots = a.shuffle(a.players.map(function (p) {
    return p.id
  }))
  const cannons = a.players.map(function (p) {
    const x = Math.round(slotX(a, slots[p.id], a.players.length))
    flattenPad(ground, x)
    // La visée (elev, power) vit avec le canon et se garde d'un tour à l'autre : son fût la montre à tous.
    return {
      x: x, y: ground[columnAt(x)], face: x < a.W / 2 ? 1 : -1, slot: slots[p.id], lives: a.opt.lives, hitT: -1,
      elev: ELEV_START, power: POWER_START, shots: 0, told: false, guard: false,
    }
  })
  return {
    ground: ground,
    cannons: cannons,
    shells: [],
    blasts: [],
    sounds: [],
    wind: 0,
    aimT: -1,
    finaleT: -1,
    beepSecond: 0,
  }
}

// Angle d'un tir en radians (0 vers la droite, PI / 2 vers le haut), selon le côté où regarde le canon.
// Partagé par l'obus et le fût dessiné : le canon pointe toujours là d'où part le tir.
function aimRadians(cannon, elev) {
  return ((cannon.face > 0 ? elev : 180 - elev) * Math.PI) / 180
}

// Départ d'un tir : position à la bouche du fût et vitesse, pour une élévation et une puissance données.
function launch(s, pid, elev, power) {
  const cannon = s.cannons[pid]
  const rad = aimRadians(cannon, elev)
  const speed = (SPEED_MAX * power) / 100
  return {
    x: cannon.x + Math.cos(rad) * MUZZLE_DIST,
    y: cannon.y - CANNON_MID - Math.sin(rad) * MUZZLE_DIST,
    vx: Math.cos(rad) * speed,
    vy: -Math.sin(rad) * speed,
  }
}

// Un pas de vol, partagé par l'obus, l'arc prévu à l'écran et le calcul du robot : tous suivent la même physique.
function advance(body, wind, dt) {
  body.vx += wind * dt
  body.vy += GRAVITY * dt
  body.x += body.vx * dt
  body.y += body.vy * dt
}

// Croix maintenue : haut lève le fût (au-delà de 90, il passe par-dessus l'épaule), droite ajoute de la puissance.
function adjustAim(s, p, a) {
  const input = a.input(p)
  const cannon = s.cannons[p.id]
  cannon.elev = a.clamp(cannon.elev - input.y * ELEV_SPEED * a.dt, ELEV_MIN, ELEV_MAX)
  cannon.power = a.clamp(cannon.power + input.x * POWER_SPEED * a.dt, POWER_MIN, POWER_MAX)
  if (input.x !== 0 || input.y !== 0) s.aimT = a.t
}

function fireShell(s, p, a) {
  const cannon = s.cannons[p.id]
  const shell = launch(s, p.id, cannon.elev, cannon.power)
  shell.owner = p.id
  shell.wind = s.wind * WIND_STEP
  shell.age = 0
  shell.trail = []
  s.shells.push(shell)
  cannon.shots++
  playSound(s, a,'shoot')
  a.burst(shell.x, shell.y, INK, 8)
  // NOTE 2026-11 : la durée du vol n'est pas connue d'avance. La main passe au plus tard dans SHOT_WAIT,
  // ou dès l'impact (finishShot) ; pendant l'attente, le noyau fige le chrono et neutralise les manettes.
  a.endTurn(SHOT_WAIT)
}

// Cratère dans une carte de hauteurs : tout ce qui est au-dessus du fond du cercle part, colonne par colonne.
function carveCrater(s, x, y, radius) {
  for (let col = columnAt(x - radius); col <= columnAt(x + radius); col++) {
    const dx = col * COL_W + COL_W / 2 - x
    if (Math.abs(dx) >= radius) continue
    const bottom = y + Math.sqrt(radius * radius - dx * dx)
    if (bottom > s.ground[col]) s.ground[col] = Math.min(FLOOR_Y, Math.round(bottom))
  }
}

// Le tireur ne marque rien sur son propre canon ; chaque vie retirée à un autre rapporte un point.
function damageCannon(s, a, victim, owner, amount) {
  const cannon = s.cannons[victim.id]
  const lost = Math.min(amount, cannon.lives)
  cannon.lives -= lost
  cannon.hitT = a.t
  // NOTE 2026-11 : bouclier jusqu'au prochain tour du touché (levé dans startTurn). Sans lui, à 6, les tirs
  // s'acharnaient sur le plus faible et un canon pouvait sauter avant d'avoir tiré une seule fois.
  cannon.guard = true
  playSound(s, a,'hit')
  a.rumble(victim, 250)
  if (owner !== victim.id) {
    a.addScore(owner, lost)
    a.popup(cannon.x, cannon.y - 26, '+' + lost, a.players[owner].color)
  }
  if (cannon.lives > 0) return
  a.eliminate(victim)
  a.tell(victim, 'CANON DÉTRUIT')
  playSound(s, a,'lose')
  a.shake(7, 0.5)
  a.burst(cannon.x, cannon.y - CANNON_MID, victim.color, 30)
}

function explode(s, a, x, y, owner) {
  const finale = isFinale(s)
  carveCrater(s, x, y, finale ? CRATER_R_FINALE : CRATER_R)
  s.blasts.push({ x: x, y: y, age: 0 })
  if (s.blasts.length > BLASTS_MAX) s.blasts.shift()
  playSound(s, a,'boom')
  a.shake(3, 0.25)
  a.burst(x, y, 'orange', 24)
  a.players.forEach(function (p) {
    const cannon = s.cannons[p.id]
    if (a.isOut(p) || a.dist(x, y, cannon.x, cannon.y - CANNON_MID) > BLAST_R) return
    if (cannon.guard) {
      a.popup(cannon.x, cannon.y - 26, 'PROTÉGÉ', INK)
      return
    }
    damageCannon(s, a, p, owner, finale ? DAMAGE_FINALE : DAMAGE)
  })
}

function touchesCannon(s, a, shell) {
  return a.players.some(function (p) {
    const cannon = s.cannons[p.id]
    return !a.isOut(p) && a.dist(shell.x, shell.y, cannon.x, cannon.y - CANNON_MID) <= CANNON_HIT_R
  })
}

// Petits pas : à pleine vitesse, un obus ne traverse ni une colonne ni un canon sans le toucher.
function stepShell(s, a, shell) {
  for (let k = 0; k < SUBSTEPS; k++) {
    advance(shell, shell.wind, a.dt / SUBSTEPS)
    if (shell.x < 0 || shell.x >= a.W) return 'gone'
    if (shell.y >= groundAt(s, shell.x) || touchesCannon(s, a, shell)) return 'hit'
  }
  shell.age += a.dt
  if (shell.age >= FLIGHT_MAX) return 'hit'
  if (a.frame % 2 === 0) shell.trail.push([Math.round(shell.x), Math.round(shell.y)])
  if (shell.trail.length > TRAIL_MAX) shell.trail.shift()
  return 'flying'
}

// Le coup est résolu : la main passe tout de suite au lieu d'attendre la fin de SHOT_WAIT.
function stepShells(s, a) {
  const flying = []
  s.shells.forEach(function (shell) {
    const result = stepShell(s, a, shell)
    if (result === 'flying') {
      flying.push(shell)
      return
    }
    if (result === 'hit') explode(s, a, shell.x, shell.y, shell.owner)
    if (a.turn.resolving) a.endTurn()
  })
  s.shells = flying
}

// Un canon dont le sol a été creusé glisse jusqu'au nouveau sol, sans téléportation (F11).
function settleCannons(s, a) {
  s.cannons.forEach(function (cannon) {
    const floor = groundAt(s, cannon.x)
    if (cannon.y < floor) cannon.y = Math.min(floor, cannon.y + FALL_SPEED * a.dt)
  })
  s.blasts.forEach(function (blast) {
    blast.age += a.dt
  })
  s.blasts = s.blasts.filter(function (blast) {
    return blast.age < BLAST_SECONDS
  })
}

// Annonce des dégâts doublés (D6), bip à chaque seconde de la fin (D7).
function announce(s, a) {
  if (!isFinale(s) && finaleDue(a)) {
    s.finaleT = a.t
    playSound(s, a,'power')
    a.shake(2, 0.3)
  }
  const second = Math.ceil(a.timeLeft)
  if (second > 0 && second <= LAST_SECONDS && second !== s.beepSecond) {
    s.beepSecond = second
    playSound(s, a,'blip')
  }
}

function updateRound(s, a) {
  announce(s, a)
  stepShells(s, a)
  settleCannons(s, a)
  const p = a.turn.player
  if (p) {
    adjustAim(s, p, a)
    if (a.pressed(p, 'a')) fireShell(s, p, a)
  }
  // NOTE 2026-12-25 (D-453, D8) : le dernier humain est tombé, les IA ne finissent pas entre elles.
  if ((a.alive().length <= 1 || a.onlyBots()) && a.t >= MIN_ROUND_SECONDS) a.end()
}

// Vent nouveau à chaque tour, bouclier du joueur levé ; au premier tour de chacun, ses commandes (C5).
// NOTE 2026-11 : un seul message, au moment où il sert. Le noyau ne garde qu'un message en attente par joueur :
// « A = TIRER », envoyé à tous au premier pas, effaçait « CROIX = VISER » du premier joueur de chaque manche, qui
// n'apprenait jamais le geste de visée. Le téléphone n'a plus d'écran privé : ce message est sa seule aide.
function startTurn(s, p, a) {
  const level = WIND_LEVELS[a.opt.wind]
  s.wind = a.randInt(-level, level)
  s.cannons[p.id].guard = false
  if (s.cannons[p.id].told) return
  s.cannons[p.id].told = true
  a.tell(p, 'CROIX VISE, A TIRE')
}

// Nuit étoilée fixe (positions hachées, la même à chaque image : A8) et lune, rouge et pleine aux dégâts doublés.
function drawSky(s, g, a) {
  g.clear(SKY)
  for (let i = 0; i < STAR_COUNT; i++) {
    const size = hash01(i, 4) > BIG_STAR_SHARE ? 2 : 1
    g.alpha(STAR_ALPHA_MIN + (1 - STAR_ALPHA_MIN) * hash01(i, 3))
    g.rect(Math.round(hash01(i, 1) * a.W), Math.round(a.top + 3 + hash01(i, 2) * STAR_DEPTH), size, size, INK)
  }
  g.alpha(1)
  if (isFinale(s)) {
    g.glow(true)
    g.circle(MOON_X, MOON_Y, MOON_R, 'red')
    g.glow(false)
    return
  }
  g.circle(MOON_X, MOON_Y, MOON_R, INK)
  g.circle(MOON_X - MOON_BITE, MOON_Y - MOON_BITE, MOON_R - 1, SKY)
}

// Relief en colonnes : corps sombre, veine à mi-profondeur, arête néon qui épouse chaque cratère.
function drawTerrain(s, g, a) {
  for (let col = 0; col < COLS; col++) g.rect(col * COL_W, s.ground[col], COL_W, a.H - s.ground[col], EARTH)
  g.alpha(VEIN_ALPHA)
  for (let col = 0; col < COLS; col++) {
    const vein = Math.max(s.ground[col] + VEIN_DEPTH, Math.round((s.ground[col] + a.H) / 2))
    if (vein < a.H - 1) g.rect(col * COL_W, vein, COL_W, 1, EDGE)
  }
  g.alpha(1)
  for (let col = 0; col < COLS; col++) g.rect(col * COL_W, s.ground[col], COL_W, EDGE_H, EDGE)
}

// Vies au-dessus du canon : pleines à la couleur du joueur, perdues en gris.
function drawLives(s, g, a, p) {
  const cannon = s.cannons[p.id]
  const total = a.opt.lives
  const left = Math.round(cannon.x - (total * LIFE_GAP - 1) / 2)
  const y = Math.round(cannon.y) - CANNON.length - LIFE_LIFT
  for (let i = 0; i < total; i++) g.rect(left + i * LIFE_GAP, y, LIFE_GAP - 1, 2, i < cannon.lives ? p.color : STAR)
}

// Tronçon du fût entre from et to pixels de l'axe de la tourelle, épais de deux BARREL_HALF.
function barrelPoints(x, y, rad, from, to) {
  const dx = Math.cos(rad)
  const dy = -Math.sin(rad)
  const nx = -dy * BARREL_HALF
  const ny = dx * BARREL_HALF
  return [
    [x + dx * from + nx, y + dy * from + ny],
    [x + dx * to + nx, y + dy * to + ny],
    [x + dx * to - nx, y + dy * to - ny],
    [x + dx * from - nx, y + dy * from - ny],
  ]
}

// Le fût pointe là où vise son canon, bout blanc à la bouche : chacun voit où les autres visent.
function drawBarrel(s, g, a, p, color) {
  const cannon = s.cannons[p.id]
  const rad = aimRadians(cannon, cannon.elev)
  const x = Math.round(cannon.x)
  const y = Math.round(cannon.y) - CANNON_MID
  g.poly(barrelPoints(x, y, rad, 0, BARREL_LEN - BARREL_TIP), color)
  g.poly(barrelPoints(x, y, rad, BARREL_LEN - BARREL_TIP, BARREL_LEN), INK)
}

function drawCannon(s, g, a, p) {
  const cannon = s.cannons[p.id]
  const x = Math.round(cannon.x) - (CANNON[0].length - 1) / 2
  const y = Math.round(cannon.y) - CANNON.length
  if (a.isOut(p)) {
    g.alpha(WRECK_ALPHA)
    g.sprite(WRECK, x, y, { color: STAR })
    g.alpha(1)
    return
  }
  const color = a.t - cannon.hitT < HIT_FLASH ? INK : p.color
  drawBarrel(s, g, a, p, color)
  g.sprite(CANNON, x, y, { color: color })
  drawLives(s, g, a, p)
  // Bouclier visible de tous : on voit qui ne peut pas être touché avant d'avoir rejoué (E11).
  if (!cannon.guard) return
  g.alpha(GUARD_ALPHA)
  g.ring(Math.round(cannon.x), Math.round(cannon.y) - CANNON_MID, GUARD_R, p.color)
  g.alpha(1)
}

// Le canon du tour est désigné par une flèche à sa couleur (M7) ; un anneau répond à chaque geste de visée,
// même en butée, quand ni le fût ni l'arc ne bougent plus (C8).
function drawTurnMarker(s, g, a) {
  const p = a.turn.player
  if (!p || a.turn.resolving) return
  const cannon = s.cannons[p.id]
  const x = Math.round(cannon.x)
  const y = Math.round(cannon.y) - MARKER_LIFT + Math.round(Math.sin(a.t * MARKER_BOB_SPEED) * 2)
  g.glow(true)
  g.poly([[x - 4, y], [x + 4, y], [x, y + 5]], p.color)
  if (a.t - s.aimT < AIM_ECHO) g.ring(x, Math.round(cannon.y) - CANNON_MID, AIM_RING_R, p.color)
  g.glow(false)
}

// NOTE 2026-11 : la visée n'est plus secrète. On tire chacun son tour : cacher l'angle et la force n'apportait
// rien, et voir le coup se préparer occupe ceux qui attendent (M9). L'écran privé, qui ne servait qu'à cela, est
// retiré. Arc prévu sans le vent (au tireur d'estimer la dérive d'après la flèche), angle et force de part et
// d'autre du vent à la couleur du joueur du tour ; pendant le vol, l'arc s'efface et les valeurs restent.
function drawAim(s, g, a) {
  const p = a.turn.player
  if (!p || a.isOut(p)) return
  const me = s.cannons[p.id]
  g.text('ANGLE ' + Math.round(me.elev), AIM_TEXT_X, WIND_Y - 3, p.color)
  g.text('FORCE ' + Math.round(me.power), a.W - AIM_TEXT_X, WIND_Y - 3, p.color, { align: 'right' })
  if (a.turn.resolving) return
  const body = launch(s, p.id, me.elev, me.power)
  for (let i = 0; i < ARC_DOTS; i++) {
    for (let k = 0; k < ARC_DOT_STEPS; k++) advance(body, 0, a.dt)
    if (body.x < 0 || body.x >= a.W || body.y >= groundAt(s, body.x)) break
    if (body.y < a.top) continue
    g.alpha(1 - ((1 - ARC_ALPHA_MIN) * i) / (ARC_DOTS - 1))
    g.rect(Math.round(body.x) - 1, Math.round(body.y) - 1, 2, 2, p.color)
  }
  g.alpha(1)
}

// NOTE 2026-11 : le nom de chacun reste au-dessus de son canon toute la manche, même éliminé (le SDK le grise
// sur l'épave) : on sait toujours qui est qui (B6). C'est l'écart des places (SLOT_MARGIN) qui sépare les noms ; la
// hauteur alternée, comptée depuis le sol de chaque canon, ne fait qu'aérer. TAG_X_MIN garde entier un nom de
// 8 lettres sans décaler celui de la place du bord (x = 30 à 6 joueurs), donc sans le rapprocher de son voisin.
function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const cannon = s.cannons[p.id]
    const y = Math.round(cannon.y) - TAG_LIFT - (cannon.slot % 2) * TAG_STAGGER
    g.tag(p, a.clamp(Math.round(cannon.x), TAG_X_MIN, a.W - TAG_X_MIN), y)
  })
}

// Obus rouge (danger, F7) et sa traînée ; quand il passe au-dessus du ciel visible, un repère le suit au bord (E11).
function drawShells(s, g, a) {
  s.shells.forEach(function (shell) {
    shell.trail.forEach(function (point, i) {
      if (point[1] < a.top) return
      g.alpha((i + 1) / (shell.trail.length + 1))
      g.rect(point[0], point[1], 1, 1, 'orange')
    })
    g.alpha(1)
    const x = Math.round(shell.x)
    if (shell.y < a.top + 2) g.poly([[x - 3, a.top + 6], [x + 3, a.top + 6], [x, a.top + 2]], 'red')
    else g.circle(x, Math.round(shell.y), SHELL_R, 'red')
  })
}

// Un seul halo par explosion, et BLASTS_MAX explosions au plus : la limite de 20 halos tient toujours (F15).
function drawBlasts(s, g, a) {
  s.blasts.forEach(function (blast) {
    const k = blast.age / BLAST_SECONDS
    const x = Math.round(blast.x)
    const y = Math.round(blast.y)
    if (k < BLAST_CORE) g.circle(x, y, Math.round(BLAST_R * (BLAST_CORE - k)), INK)
    g.glow(true)
    g.ring(x, y, Math.max(1, Math.round(BLAST_R * k)), 'orange')
    g.glow(false)
  })
}

// Flèche du vent au centre du ciel, longue selon sa force ; elle passe au rouge dans les dix dernières secondes.
function drawWind(s, g, a) {
  const color = a.timeLeft <= LAST_SECONDS ? 'red' : INK
  g.text('VENT', WIND_X - WIND_LABEL_GAP, WIND_Y - 3, STAR, { align: 'right' })
  if (s.wind === 0) {
    g.ring(WIND_X, WIND_Y, 2, color)
    return
  }
  const tip = WIND_X + s.wind * WIND_ARROW_STEP
  const side = s.wind > 0 ? 1 : -1
  g.glow(true)
  g.rect(Math.min(WIND_X, tip), WIND_Y - 1, Math.abs(tip - WIND_X), 2, color)
  g.poly([[tip + side * 5, WIND_Y], [tip, WIND_Y - 4], [tip, WIND_Y + 4]], color)
  g.glow(false)
}

// Dégâts doublés (dernier tiers ou duel) annoncés en grand puis rappelés sous le vent (D6) ; cadre rouge à 1 Hz
// pour la fin (D7, F14).
function drawAlerts(s, g, a) {
  const sinceFinale = isFinale(s) ? a.t - s.finaleT : -1
  if (sinceFinale >= 0 && sinceFinale < TEXT_SECONDS) {
    g.text('DÉGÂTS DOUBLÉS', a.W / 2, ALERT_Y, 'red', { size: 2, align: 'center' })
  } else if (sinceFinale >= 0) {
    g.text('DÉGÂTS X2', a.W / 2, WIND_Y + 8, 'red', { align: 'center' })
  }
  if (a.timeLeft <= LAST_SECONDS && Math.floor(a.timeLeft * 2) % 2 === 0) {
    g.frame(1, a.top + 1, a.W - 2, a.H - a.top - 2, 'red')
  }
  g.text(a.opt.banner, a.W / 2, BANNER_Y, STAR, { align: 'center' })
}

function drawRound(s, g, a) {
  drawSky(s, g, a)
  drawTerrain(s, g, a)
  drawShells(s, g, a)
  a.players.forEach(function (p) {
    drawCannon(s, g, a, p)
  })
  drawBlasts(s, g, a)
  drawTurnMarker(s, g, a)
  drawAim(s, g, a)
  drawTags(s, g, a)
  drawWind(s, g, a)
  drawAlerts(s, g, a)
}

// Cible du robot : un canon sans bouclier, le plus proche, tiré vers le meneur de BOT_LEADER_PULL pixels par
// point ; tout cela se voit sur l'écran commun (N9). Viser le meneur, pas le plus faible, laisse revenir (E6).
function botTarget(s, p, a) {
  const me = s.cannons[p.id]
  let best = null
  a.players.forEach(function (q) {
    if (q.id === p.id || a.isOut(q)) return
    const other = s.cannons[q.id]
    const rank = (other.guard ? a.W * a.W : 0) + Math.abs(other.x - me.x) - a.score(q) * BOT_LEADER_PULL
    if (best === null || rank < best.rank) best = { x: other.x, rank: rank }
  })
  return best
}

// Point de chute d'un tir essayé en pensée, avec le vent affiché et la même physique que l'obus.
function predictLanding(s, a, pid, elev, power) {
  const body = launch(s, pid, elev, power)
  const wind = s.wind * WIND_STEP
  for (let t = 0; t < FLIGHT_MAX; t += BOT_SIM_DT) {
    advance(body, wind, BOT_SIM_DT)
    if (body.x < 0 || body.x >= a.W || body.y >= groundAt(s, body.x)) return body.x
  }
  return body.x
}

// Meilleur couple élévation et puissance vers la cible, puis une erreur de puissance qui fond à chaque tir :
// le robot rate souvent ses premiers coups et se règle comme un joueur qui apprend le vent.
function botPlan(s, p, a) {
  const target = botTarget(s, p, a)
  if (target === null) return null
  const me = s.cannons[p.id]
  const ahead = (target.x - me.x) * me.face > 0
  let best = null
  BOT_ELEVS.forEach(function (lift) {
    const elev = ahead ? lift : 180 - lift
    for (let k = 0; k <= BOT_POWER_STEPS; k++) {
      const power = POWER_MIN + (k * (POWER_MAX - POWER_MIN)) / BOT_POWER_STEPS
      const miss = Math.abs(predictLanding(s, a, p.id, elev, power) - target.x)
      if (best === null || miss < best.miss) best = { elev: elev, power: power, miss: miss }
    }
  })
  const error = BOT_ERROR_START * Math.pow(BOT_ERROR_DECAY, me.shots)
  best.power = a.clamp(best.power + error * (2 * hash01(a.turn.number, p.id) - 1), POWER_MIN, POWER_MAX)
  return best
}

// Le robot réfléchit un instant, mène sa croix vers son plan, puis tire. Il ne lit que sa propre visée.
function botInput(s, p, a) {
  const idle = { x: 0, y: 0, a: false }
  if (!a.isTurn(p) || a.turn.resolving || a.turn.seconds - a.turn.timeLeft < BOT_THINK) return idle
  const plan = botPlan(s, p, a)
  if (plan === null) return { x: 0, y: 0, a: true }
  const me = s.cannons[p.id]
  const x = Math.abs(plan.power - me.power) > BOT_TOLERANCE ? Math.sign(plan.power - me.power) : 0
  const y = Math.abs(plan.elev - me.elev) > BOT_TOLERANCE ? -Math.sign(plan.elev - me.elev) : 0
  return { x: x, y: y, a: x === 0 && y === 0 }
}

Arcadian.game({
  title: 'Canon Party',
  // NOTE 2026-11 : le podium du SDK classe aux points (une vie retirée = un point), la survie ne départage
  // que les égalités ; l'ancienne accroche promettait la victoire au dernier debout, faux dans 4 manches sur 10.
  tagline: 'Joue avec le vent et touche les canons voisins : chaque touche vaut un point',
  players: { min: 2, max: 6 },
  controls: 'dpad+a',
  duration: 150,
  genre: ['strategie', 'arene'],
  tags: ['artillerie', 'canons', 'vent', 'terrain'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La croix règle deux valeurs (angle, force) : une seule
  // légende pour la zone, la nuance va dans la première astuce. Les légendes redisent le a.tell de startTurn (CROIX
  // VISE, A TIRE) ; la seconde astuce vient de drawAim, dont l'arc prévu est tracé sans le vent.
  howto: {
    aim: 'Marque le plus de points en touchant les autres canons',
    pad: { dpad: 'Régler la visée', a: 'Tirer' },
    tips: [
      "Haut et bas règlent l'angle, gauche et droite la force",
      "L'arc prévu ignore le vent : corrige avec la flèche",
    ],
  },
  mode: 'turns',
  turn: { seconds: 10 },
  options: {
    banner: { label: 'Message au sol', type: 'text', max: 16, default: 'EN JOUE' },
    lives: { label: 'Vies par canon', type: 'range', min: 1, max: 5, default: 3 },
    wind: { label: 'Vent', type: 'choice', choices: ['calme', 'normal', 'tempête'], default: 'normal' },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  turnStart: startTurn,
  timeout: fireShell,
})
