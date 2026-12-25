// Traître à Bord : jeu officiel Arcadian (rôles cachés à écran privé, temps réel, 4 à 8 joueurs).
// Rôle : sur un brise-glace vu de dessus, les équipiers réparent des consoles (A maintenu) pendant qu'un traître,
//   deux à 7 joueurs et plus, pose en douce des pièges de givre invisibles ; qui passe sur un piège armé gèle.
//   Toucher un bloc de glace lance la réunion : chacun marche sur la plaque d'un suspect et verrouille son vote.
// Contrat : sdk/SPEC.md v1.6, temps réel, écran privé (§13 : le rôle, le piège prêt, le complice), a.announce
//   (G8), a.award (E15), a.sfx avec step (H6) ; personne n'est éliminé : gelés et débarqués deviennent des
//   fantômes qui réparent et votent encore (B11, T11).
// Invariants : draw ne montre ni rôle, ni piège qui dort, ni recharge (N4) ; le geste A est le même pour tous
//   (réparer, sonder ou piéger, voter : « agir sur place », C4) ; bot ne lit que l'écran commun et son propre
//   téléphone (N9) ; tout l'état est dans s, hasard par a.rand() seulement ; draw et phone ne font que lire.
// Testé par : npm run validate -- sdk/games/traitre-a-bord.js ; scripts/test-sdk.js (jeux officiels).

// Terrain : le nom du navire et la barre commune de réparation occupent le haut de la zone utile, le pont commence
// dessous. NOTE 2026-11 : le nom (option J3, 16 caractères, 96 px) se lit à gauche de la barre, « l'état du navire » ;
// posé sur le pont, il était barré par les cabines et caché par les pseudos des joueurs aux consoles du haut.
const FIELD_TOP = 24
const FIELD_BOTTOM = 176
const FIELD_LEFT = 4
const FIELD_RIGHT = 316
const SHIP_X = 6
const BAR_X = 108
const BAR_Y = 16
const BAR_W = 206
const BAR_H = 5

// Déplacement (px/s) ; sur pont gelé (incident GLISSADE), la vitesse suit le stick avec retard. NOTE 2026-11 : prise
// de 3 par seconde (21 px de glissade à pleine vitesse) ; à 2,2, on ressortait de la portée d'une console à chaque arrêt.
const MOVE_SPEED = 64
const GHOST_SPEED = 72
const DEAD_ZONE = 0.2
const SLIDE_GRIP = 3
const BODY_R = 5

// Consoles : portée d'action, temps d'un cran, objectif commun par équipier.
const CONSOLE_COUNT = 6
const CONSOLE_REACH = 13
const CRAN_SECONDS = 3
const CRAN_SECONDS_STORM = 2.2
const REPAIR_PER_CREW = 24

// Pièges du traître : armés après un délai, recharge qui raccourcit en alerte, givre visible avant le gel (E11).
const TRAP_ARM_SECONDS = 4
const TRAP_ARM_STORM = 3
const TRAP_FIRST_AT = 10
const TRAP_COOLDOWN = 20
const TRAP_COOLDOWN_ALERT = 14
const TRAP_R = 8
const TRAP_MAX = 8
const FROST_SECONDS = 0.6
const GHOST_AFTER = 2
const REPORT_R = 12

// Réunion : cloche automatique, plaques autour du centre, verdict lisible avant la reprise.
// Une plaque s'élargit à son pseudo entier (12 caractères de 6 px, L4) ; l'ovale reste dans le pont, sans chevauchement.
const BELL_SECONDS = 60
const PLATE_W = 34
const PLATE_H = 14
const PLATE_PAD = 4
const CHAR_W = 6
const PLATE_RING_X = 110
const PLATE_RING_Y = 54
const MEET_CX = 160
const MEET_CY = 104
const MEET_FADE = 0.6
const VERDICT_SECONDS = 3.5
const SPAWN_RING = 26

// Points : un cran de console, un gel, un vote juste ; bonus de fin d'équipe ; doublés en alerte (E6).
const POINTS_CRAN = 1
const POINTS_FREEZE = 3
const POINTS_VOTE = 3
const POINTS_CREW_WIN = 10
const POINTS_TRAITOR_WIN = 15
const ALERT_FROM = 2 / 3
const LAST_SECONDS = 10
const END_GRACE = 0.05

// Rôles : un traître, deux à partir de 7 joueurs ; le traître gagne s'il reste trop peu d'équipiers libres.
const CREW = 0
const TRAITOR = 1
const TWO_TRAITORS_FROM = 7
const PASS = -2
const NOBODY = -1

// Incidents tirés au départ (option « Incidents ») ; BOUGEOTTE déplace deux consoles à mi-manche.
const INCIDENTS = ['GLISSADE !', 'BOUGEOTTE !', 'TEMPETE !']
const INCIDENT_NONE = -1
const INCIDENT_SLIDE = 0
const INCIDENT_SWAP = 1
const INCIDENT_STORM = 2
const SWAP_AT = 0.5
const SWAP_COUNT = 2

// Retours : sons (H2 : 6 par seconde au plus), annonces (G8 : 3 s d'écart), gerbes, secousses (F13).
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const ANNOUNCE_GAP = 3.2
const TELL_PAD_AT = 2.5
const PING_SECONDS = 0.35
const DENY_SECONDS = 0.25
const BURST_CRAN = 8
const BURST_FREEZE = 20
const BURST_MOVE = 10
const SHAKE_FREEZE = 3
const SHAKE_SECONDS = 0.2
const RUMBLE_MS = 160
const POPUP_RISE = 10
const STEP_MAX = 12

// Dessin : fantômes et gelés à demi effacés, bord du pont qui clignote à 2 Hz sur la fin (D7, F14).
const GHOST_ALPHA = 0.4
const DECK_ALPHA = 0.5
const EDGE_BLINK_RATE = 4
const TAG_RISE = 11
const BLOCK_TAG_RISE = 10
const LABEL_DROP = 9
const LABEL_PAD = 2
const LABEL_H = 9
const PROG_W = 12
const RED_PLAYER_HEX = '#ff1744'
const BLUE_RANK = 6
const RED_RANK = 7
const NAME_CHARS = 12

// Robots : vue limitée à l'écran commun, temps de réflexion au vote, distance de prudence du traître.
// Un robot se tient à côté de sa console (à gauche ou à droite selon son numéro), pas dessus : on voit qui répare.
// Il ralentit à l'approche (il glisse moins loin sur pont gelé) et tient A tant qu'il est à portée de la console.
const BOT_SEE = 60
const BOT_ALONE = 50
const BOT_STAND_DX = 7
const BOT_STAND_DY = 3
const BOT_STOP = 2
const BOT_CREEP = 0.25
const BOT_SLOW = 24
const BOT_THINK_MIN = 3
const BOT_THINK_SPREAD = 5
const BOT_SWITCH_SECONDS = 12
const BOT_FAKE_SECONDS = 3
const SUSPECT_R = 70
const SUSPECT_FREEZE = 1
// Un cran qui ne fait pas monter la barre se remarque mal à plusieurs : dix au moins pour qu'un robot soupçonne (N9).
const SUSPECT_FAKE = 0.1

// Écran privé (160 × 90) : rôle en taille 2, puis l'état du piège ou le complice.
const PHONE_ROLE_Y = 14
const PHONE_LINE_Y = 44
const PHONE_LINE2_Y = 62
const PHONE_GAUGE_STEPS = 4
const PHONE_GAUGE_W = 80
const PHONE_GAUGE_H = 8

// Titres de fin (a.award, 16 caractères au plus) : un par joueur, le premier mérité dans cet ordre.
const AWARD_GENIUS = 'TRAITRE DE GENIE'
const AWARD_UNSEEN = 'INSOUPCONNE'
const AWARD_MECANO = 'MECANO EN CHEF'
const AWARD_SLEUTH = 'FIN LIMIER'
const AWARD_DODGE = "ROI DE L'ESQUIVE"
const AWARD_GHOST = 'FANTOME ZELE'
const AWARD_SCAPEGOAT = 'BOUC EMISSAIRE'
const AWARD_PARANO = 'PARANO'
const AWARD_FIRST_ICE = 'PREMIER GLACON'
const AWARD_CAUGHT = 'DEMASQUE'
const AWARD_NEAR = 'PRESQUE PRIS'
const AWARD_LOYAL = 'EQUIPIER FIDELE'

const CONSOLE_KINDS = ['CHAUDIERE', 'RADAR', 'BARRE', 'ANTENNE', 'TREUIL', 'PHARE']

// Quatre plans du navire : des cabines pour le décor et huit emplacements de console chacun.
// L'étiquette la plus longue (CHAUDIERE, 54 px) reste dans le cadre du pont : x de 34 à 286, y de 158 au plus
// (étiquette de 167 à 173, au-dessus du bord du pont en 175).
const LAYOUTS = [
  { decks: [[16, 30, 288, 142], [44, 64, 70, 36], [206, 64, 70, 36]],
    slots: [[40, 44], [160, 40], [280, 44], [60, 116], [260, 116], [40, 158], [160, 158], [280, 158]] },
  { decks: [[10, 34, 300, 70], [40, 110, 240, 62], [130, 50, 60, 100]],
    slots: [[34, 60], [100, 42], [220, 42], [286, 60], [34, 150], [110, 158], [210, 158], [286, 150]] },
  { decks: [[24, 30, 120, 142], [176, 30, 120, 142], [100, 80, 120, 50]],
    slots: [[50, 50], [270, 50], [120, 86], [200, 86], [120, 134], [200, 134], [50, 158], [270, 158]] },
  { decks: [[60, 30, 200, 60], [10, 96, 300, 76], [140, 40, 40, 132]],
    slots: [[160, 48], [72, 66], [248, 66], [34, 120], [286, 120], [100, 158], [220, 158], [160, 116]] },
]

const MECANO = [
  '....ww....',
  '...####...',
  '..######..',
  '..ssssss..',
  '..wkwwkw..',
  '..wwwwww..',
  '.########.',
  '.##s##s##.',
  '..##..##..',
  '..ss..ss..',
]

// Bloc de glace : le pompon du gelé (couleur du joueur) dépasse en haut (K2 : aucune violence).
// NOTE 2026-11 (B5) : glace blanche à reflets bleus, silhouette grise dedans. Au style glace, les huit couleurs de
// joueur sont celles de la palette : le cyan d'avant était celui du 3e joueur, toujours présent (4 joueurs au moins).
const ICE_BLOCK = [
  '.....##.....',
  '....####....',
  '.wwwwwwwwww.',
  'wbbwwwwwwwww',
  'wbwwwwwwwwww',
  'wwwwwsswwwww',
  'wwwwsssswwww',
  'wwwwwsswwwww',
  'wwwwwwwwwwbw',
  'wwwwwwwwwbbw',
  '.wwwwwwwwww.',
]

// Console : gris, blanc et noir ; les voyants (#) prennent la couleur des lignes du pont, blanc au cran gagné (B5 :
// le cyan, le jaune et le vert d'avant étaient ceux des joueurs 3, 4 et 1).
const CONSOLE = [
  '.ssssssssss.',
  'swwwwwwwwwws',
  'swkkkkkkkkws',
  'swk#kkkk#kws',
  'swkkk##kkkws',
  'swwwwwwwwwws',
  'ssssssssssss',
  '.s#s#s#s#s#.',
  '.ssssssssss.',
]

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function pointsMul(s) {
  return s.alert ? 2 : 1
}

function traitorCount(a) {
  return a.players.length >= TWO_TRAITORS_FROM ? 2 : 1
}

// Garde-fou H2 : on reste sous 6 sons par seconde ; step borné de 0 à 12 (H6).
function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) { return a.frame - f < SFX_WINDOW_FRAMES })
  if (s.sfxFrames.length >= SFX_MAX_PER_WINDOW) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, Math.max(0, Math.min(STEP_MAX, Math.floor(step))))
}

// G8 : deux annonces sont espacées de 3 s ; une annonce trop proche attend son tour (la dernière demandée gagne).
function announce(s, a, text, color) {
  if (a.t - s.announceAt >= ANNOUNCE_GAP) {
    s.announceAt = a.t
    s.pending = null
    a.announce(text, color)
  } else {
    s.pending = { text: text, color: color }
  }
}

function flushAnnounce(s, a) {
  if (s.pending !== null && a.t - s.announceAt >= ANNOUNCE_GAP) announce(s, a, s.pending.text, s.pending.color)
}

// Rôles tirés à chaque manche : le plus timide peut être le traître (T3).
function pickRoles(a) {
  const order = a.shuffle(a.players.map(function (p) { return p.id }))
  const roles = a.players.map(function () { return CREW })
  for (let k = 0; k < traitorCount(a); k++) roles[order[k]] = TRAITOR
  return roles
}

function placeConsoles(s, a) {
  const slots = LAYOUTS[s.layout].slots
  const order = a.shuffle(slots.map(function (sl, i) { return i }))
  s.consoles = []
  for (let k = 0; k < CONSOLE_COUNT; k++) {
    s.consoles.push({ slot: order[k], x: slots[order[k]][0], y: slots[order[k]][1], kind: k, flash: 0 })
  }
}

function makeStats() {
  return { crans: 0, ghostCrans: 0, gels: 0, rightVotes: 0, wrongVotes: 0, esquives: 0, against: 0 }
}

// Départ sur un cercle qui tourne au hasard : personne n'est plus près des consoles qu'un autre (B3).
function makePlayer(a, p, role, offset) {
  const angle = offset + (p.id * Math.PI * 2) / a.players.length
  return {
    x: MEET_CX + Math.cos(angle) * SPAWN_RING,
    y: MEET_CY + Math.sin(angle) * SPAWN_RING,
    vx: 0, vy: 0, role: role, ghost: false, out: false,
    frozenAt: -1, blockX: 0, blockY: 0, block: false,
    frost: 0, frostTrap: -1, ready: TRAP_FIRST_AT, prog: 0, at: -1, bank: 0,
    pingT: 0, denyT: 0, combo: 0, stats: makeStats(),
  }
}

function initState(a) {
  const roles = pickRoles(a)
  const offset = a.rand() * Math.PI * 2
  const crew = roles.filter(function (r) { return r === CREW }).length
  const s = {
    phase: 'play', phaseStart: 0, phaseEnd: 0,
    layout: a.randInt(0, LAYOUTS.length - 1),
    incident: a.opt.incidents ? a.randInt(0, INCIDENTS.length - 1) : INCIDENT_NONE,
    consoles: [], repair: 0, target: crew * REPAIR_PER_CREW,
    pl: a.players.map(function (p) { return makePlayer(a, p, roles[p.id], offset) }),
    traps: [], trapSeq: 0, suspicion: a.players.map(function () { return 0 }),
    votes: a.players.map(function () { return NOBODY }), plates: [],
    lastMeetingAt: 0, meetings: 0, ejected: NOBODY, verdict: '',
    announceAt: -ANNOUNCE_GAP, pending: null, told: 0,
    alert: false, last10: false, swapped: false, over: false,
    firstFrozen: NOBODY, firstSleuth: NOBODY, sfxFrames: [],
  }
  placeConsoles(s, a)
  return s
}

function isFrozen(pl) {
  return pl.frozenAt >= 0 && !pl.ghost
}

// Libre : ni gelé ni fantôme ; c'est le compte des équipiers libres qui décide de la victoire du traître.
function isFree(pl) {
  return pl.frozenAt < 0 && !pl.ghost
}

function readStick(a, p) {
  const input = a.input(p)
  const norm = Math.sqrt(input.x * input.x + input.y * input.y)
  if (!(norm >= DEAD_ZONE)) return { x: 0, y: 0, norm: 0 }
  const scale = norm > 1 ? 1 / norm : 1
  return { x: input.x * scale, y: input.y * scale, norm: Math.min(norm, 1) }
}

function confine(pl) {
  pl.x = Math.max(FIELD_LEFT + BODY_R, Math.min(FIELD_RIGHT - BODY_R, pl.x))
  pl.y = Math.max(FIELD_TOP + BODY_R, Math.min(FIELD_BOTTOM - BODY_R, pl.y))
}

// Sur pont gelé, on démarre tout de suite (C9) mais on glisse longtemps à l'arrêt (T4).
function movePlayer(s, a, p, pl) {
  if (isFrozen(pl) || !a.connected(p)) { pl.vx = 0; pl.vy = 0; return }
  const stick = readStick(a, p)
  const speed = pl.ghost ? GHOST_SPEED : MOVE_SPEED
  const slide = s.incident === INCIDENT_SLIDE && s.phase === 'play' && !pl.ghost
  if (stick.norm > 0 || !slide) {
    pl.vx = stick.x * speed
    pl.vy = stick.y * speed
  } else {
    const keep = Math.max(0, 1 - SLIDE_GRIP * a.dt)
    pl.vx *= keep
    pl.vy *= keep
  }
  pl.x += pl.vx * a.dt
  pl.y += pl.vy * a.dt
  confine(pl)
}

function nearConsole(s, x, y) {
  let best = -1
  let bestD = CONSOLE_REACH
  s.consoles.forEach(function (c, i) {
    const d = Math.sqrt((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y))
    if (d < bestD) { best = i; bestD = d }
  })
  return best
}

function cranSeconds(s) {
  return s.incident === INCIDENT_STORM ? CRAN_SECONDS_STORM : CRAN_SECONDS
}

// Un cran : l'équipier fait monter la barre commune. NOTE 2026-11 : le traître qui fait semblant reçoit le même point,
// le même son et la même gerbe, car le bandeau du SDK montre les scores en direct : un traître resté à 0, ou un son à
// part, se démasquerait d'un coup d'œil. Seule la barre ne monte pas : c'est l'indice public (N4). Un traître débarqué
// ne fait plus semblant, son geste ne rapporte rien.
function completeCran(s, a, p, pl, c) {
  c.flash = DENY_SECONDS
  pl.combo = Math.min(STEP_MAX, pl.combo + 1)
  if (pl.role === TRAITOR && pl.ghost) return
  const pts = POINTS_CRAN * pointsMul(s)
  a.addScore(p, pts)
  playSfx(s, a, 'coin', pl.combo)
  a.popup(c.x, c.y - POPUP_RISE, '+' + pts, p.color)
  a.burst(c.x, c.y, p.color, BURST_CRAN)
  if (pl.role === TRAITOR) {
    s.suspicion[p.id] += SUSPECT_FAKE
    return
  }
  s.repair = Math.min(s.target, s.repair + 1)
  if (pl.ghost) pl.stats.ghostCrans++
  else pl.stats.crans++
}

// A maintenu sur une console : la jauge du joueur monte, un cran à chaque remplissage.
function stepRepair(s, a, p, pl) {
  const idx = isFrozen(pl) ? -1 : nearConsole(s, pl.x, pl.y)
  if (idx < 0 || !a.input(p).a) {
    if (pl.prog > 0 && idx < 0) pl.combo = 0
    pl.prog = 0
    pl.at = -1
    return
  }
  if (pl.at !== idx) { pl.at = idx; pl.prog = 0 }
  pl.prog += a.dt / cranSeconds(s)
  if (pl.prog >= 1) {
    pl.prog = 0
    completeCran(s, a, p, pl, s.consoles[idx])
  }
}

function trapCooldown(s) {
  return s.alert ? TRAP_COOLDOWN_ALERT : TRAP_COOLDOWN
}

// Tout appui de A peut poser le piège du traître, sur une console comme ailleurs. Hors console, l'appui fait un
// sondage (anneau), le même pour tous ; rien ne dit à l'écran commun si un piège est parti (N4). Sur une console,
// la jauge et le son répondent à l'appui (C8).
function pressAction(s, a, p, pl) {
  if (!a.pressed(p, 'a') || isFrozen(pl)) return
  if (nearConsole(s, pl.x, pl.y) < 0) pl.pingT = PING_SECONDS
  playSfx(s, a, 'blip')
  if (pl.role !== TRAITOR || pl.ghost || a.t < pl.ready || s.traps.length >= TRAP_MAX) return
  const arm = s.incident === INCIDENT_STORM ? TRAP_ARM_STORM : TRAP_ARM_SECONDS
  s.traps.push({ id: s.trapSeq, x: pl.x, y: pl.y, owner: p.id, armAt: a.t + arm })
  s.trapSeq++
  pl.ready = a.t + trapCooldown(s)
}

function armedTrapNear(s, a, x, y) {
  let found = null
  s.traps.forEach(function (t) {
    if (found === null && a.t >= t.armAt && a.dist(t.x, t.y, x, y) < TRAP_R) found = t
  })
  return found
}

// Le gel : bloc de glace à la place du joueur, points du traître mis de côté jusqu'à la fin (le bandeau du SDK
// montre les scores : un +3 en direct le trahirait). Les voisins du lieu deviennent suspects (fait public).
function freeze(s, a, p, pl, trap) {
  pl.frozenAt = a.t
  pl.block = true
  pl.blockX = pl.x
  pl.blockY = pl.y
  pl.frost = 0
  pl.frostTrap = -1
  pl.prog = 0
  s.traps = s.traps.filter(function (t) { return t.id !== trap.id })
  const owner = s.pl[trap.owner]
  owner.stats.gels++
  owner.bank += POINTS_FREEZE * pointsMul(s)
  if (s.firstFrozen === NOBODY) s.firstFrozen = p.id
  a.players.forEach(function (q) {
    const o = s.pl[q.id]
    if (q.id !== p.id && !o.ghost && a.dist(o.x, o.y, pl.x, pl.y) < SUSPECT_R) s.suspicion[q.id] += SUSPECT_FREEZE
  })
  playSfx(s, a, 'hit')
  a.shake(SHAKE_FREEZE, SHAKE_SECONDS)
  a.burst(pl.x, pl.y, 'blue', BURST_FREEZE)
  a.rumble(p, RUMBLE_MS)
  a.tell(p, 'GELÉ ! TU ES FANTÔME')
}

// Givre visible 0,6 s avant le gel (E11, C11) : qui ressort du cercle à temps s'en tire.
function stepFrost(s, a, p, pl) {
  if (pl.role !== CREW || !isFree(pl)) return
  const trap = armedTrapNear(s, a, pl.x, pl.y)
  if (trap === null) {
    if (pl.frost > 0) {
      pl.stats.esquives++
      a.popup(pl.x, pl.y - POPUP_RISE, 'OUF !', 'white')
    }
    pl.frost = 0
    pl.frostTrap = -1
    return
  }
  if (pl.frostTrap !== trap.id) { pl.frostTrap = trap.id; pl.frost = 0 }
  pl.frost += a.dt / FROST_SECONDS
  if (pl.frost >= 1) freeze(s, a, p, pl, trap)
}

// Deux secondes après le gel, le joueur sort du bloc en fantôme : il répare et vote encore (B11, T11).
function stepGhostRise(s, a, p, pl) {
  if (!isFrozen(pl) || a.t - pl.frozenAt < GHOST_AFTER) return
  pl.ghost = true
  a.burst(pl.x, pl.y, p.color, BURST_MOVE)
  playSfx(s, a, 'power')
}

// Un joueur libre qui touche un bloc de glace donne l'alerte : réunion.
function reportedBlock(s, a, pl) {
  if (!isFree(pl)) return false
  return s.pl.some(function (o) { return o.block && a.dist(o.blockX, o.blockY, pl.x, pl.y) < REPORT_R })
}

// Candidats au vote : les joueurs encore libres ; un fantôme vote mais ne peut plus être débarqué.
function candidates(s, a) {
  return a.players.filter(function (p) { return isFree(s.pl[p.id]) }).map(function (p) { return p.id })
}

function plateLabel(a, id) {
  return id === PASS ? 'PASSER' : a.players[id].name.slice(0, NAME_CHARS)
}

// Largeur figée à la pose : la plaque PASSER reste étroite, personne n'apparaît dessus au retour au carré.
function plateWidth(a, id) {
  return Math.max(PLATE_W, plateLabel(a, id).length * CHAR_W + PLATE_PAD)
}

function layPlates(s, a) {
  const ids = candidates(s, a)
  s.plates = ids.map(function (id, i) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, ids.length)
    return {
      id: id, w: plateWidth(a, id),
      x: Math.round(MEET_CX + Math.cos(angle) * PLATE_RING_X), y: Math.round(MEET_CY + Math.sin(angle) * PLATE_RING_Y),
    }
  })
  s.plates.push({ id: PASS, w: plateWidth(a, PASS), x: MEET_CX, y: MEET_CY })
}

// Tous au carré (F11 : fondu et gerbe à chaque arrivée) ; les gelés sortent de leur bloc, les blocs fondent.
function startMeeting(s, a, reporter) {
  s.phase = 'meeting'
  s.phaseStart = a.t
  s.phaseEnd = a.t + a.opt.vote
  s.meetings++
  layPlates(s, a)
  s.votes = a.players.map(function () { return NOBODY })
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    if (pl.frozenAt >= 0) pl.ghost = true
    pl.block = false
    pl.frost = 0
    pl.frostTrap = -1
    pl.prog = 0
    const angle = (p.id * Math.PI * 2) / a.players.length
    pl.x = MEET_CX + Math.cos(angle) * SPAWN_RING
    pl.y = MEET_CY + Math.sin(angle) * SPAWN_RING
    pl.vx = 0
    pl.vy = 0
    a.burst(pl.x, pl.y, p.color, BURST_MOVE)
  })
  playSfx(s, a, 'power')
  announce(s, a, 'REUNION !', 'yellow')
  a.players.forEach(function (p) { a.tell(p, p.id === reporter ? "TU AS DONNE L'ALERTE" : 'VA SUR UN NOM PUIS A') })
}

function plateUnder(s, pl) {
  let found = null
  s.plates.forEach(function (pt) {
    if (Math.abs(pl.x - pt.x) <= pt.w / 2 && Math.abs(pl.y - pt.y) <= PLATE_H / 2) found = pt
  })
  return found
}

// A sur une plaque verrouille le vote (on ne vote pas pour soi) ; ailleurs, l'appui est refusé, mais visible (C8).
function pressVote(s, a, p, pl) {
  if (!a.pressed(p, 'a')) return
  const pt = plateUnder(s, pl)
  if (s.votes[p.id] !== NOBODY || pt === null || pt.id === p.id) {
    pl.denyT = DENY_SECONDS
    playSfx(s, a, 'bounce')
    return
  }
  s.votes[p.id] = pt.id
  pl.pingT = PING_SECONDS
  playSfx(s, a, 'blip')
  a.rumble(p, RUMBLE_MS)
}

function allVoted(s, a) {
  return a.players.every(function (p) { return !a.connected(p) || s.votes[p.id] !== NOBODY })
}

// Majorité simple : le plus voté, seul en tête et devant les votes « passer », est débarqué ; égalité = personne.
function tallyVotes(s, a) {
  const counts = a.players.map(function () { return 0 })
  let pass = 0
  s.votes.forEach(function (v) {
    if (v === PASS) pass++
    else if (v >= 0) counts[v]++
  })
  let lead = NOBODY
  let best = 0
  let tie = false
  counts.forEach(function (c, id) {
    if (c > best) { best = c; lead = id; tie = false } else if (c === best && c > 0) tie = true
  })
  counts.forEach(function (c, id) { s.pl[id].stats.against += c })
  return tie || best <= pass ? NOBODY : lead
}

// Verdict : le débarqué devient fantôme et son rôle est révélé à tous ; voter contre un traître rapporte.
function resolveMeeting(s, a) {
  const out = tallyVotes(s, a)
  s.ejected = out
  s.phase = 'verdict'
  s.phaseStart = a.t
  s.phaseEnd = a.t + VERDICT_SECONDS
  if (out === NOBODY) { s.verdict = 'PERSONNE'; playSfx(s, a, 'bounce'); return }
  const pl = s.pl[out]
  pl.out = true
  pl.ghost = true
  pl.frozenAt = a.t
  const traitor = pl.role === TRAITOR
  s.verdict = traitor ? 'TRAITRE !' : 'INNOCENT !'
  announce(s, a, s.verdict, traitor ? 'green' : 'white')
  a.shake(SHAKE_FREEZE, SHAKE_SECONDS)
  playSfx(s, a, traitor ? 'power' : 'hit')
  a.players.forEach(function (p) {
    if (s.votes[p.id] !== out) return
    if (!traitor) { s.pl[p.id].stats.wrongVotes++; return }
    s.pl[p.id].stats.rightVotes++
    if (s.firstSleuth === NOBODY) s.firstSleuth = p.id
    a.addScore(p, POINTS_VOTE * pointsMul(s))
    a.popup(s.pl[p.id].x, s.pl[p.id].y - POPUP_RISE, '+' + POINTS_VOTE * pointsMul(s), p.color)
  })
  a.tell(out, traitor ? 'DÉMASQUÉ ! FANTÔME' : 'DÉBARQUÉ : FANTÔME')
}

function endVerdict(s, a) {
  s.phase = 'play'
  s.lastMeetingAt = a.t
  s.ejected = NOBODY
  s.verdict = ''
}

function freeCrew(s, a) {
  return a.players.filter(function (p) { return s.pl[p.id].role === CREW && isFree(s.pl[p.id]) }).length
}

function traitorsLeft(s, a) {
  return a.players.filter(function (p) { return s.pl[p.id].role === TRAITOR && !s.pl[p.id].out }).length
}

function bestOf(s, value) {
  let best = 0
  s.pl.forEach(function (o, i) { if (value(o) > value(s.pl[best])) best = i })
  return best
}

// Un titre par joueur, le premier mérité dans l'ordre ; repli pour qui n'a rien fait de marquant (E15).
function titleFor(s, a, p, crewWon) {
  const pl = s.pl[p.id]
  const st = pl.stats
  // Un seul MECANO EN CHEF et un seul FANTOME ZELE : à égalité, le premier inscrit ; les autres prennent la suite.
  const most = bestOf(s, function (o) { return o.stats.crans })
  const ghostMost = bestOf(s, function (o) { return o.stats.ghostCrans })
  // T9 : DEMASQUE pour le seul traître débarqué ; celui qui a reçu des voix sans tomber l'a échappé belle.
  if (pl.role === TRAITOR) {
    if (!crewWon && !pl.out) return AWARD_GENIUS
    if (pl.out) return AWARD_CAUGHT
    return st.against === 0 ? AWARD_UNSEEN : AWARD_NEAR
  }
  if (st.crans > 0 && most === p.id) return AWARD_MECANO
  if (s.firstSleuth === p.id) return AWARD_SLEUTH
  if (st.esquives > 0) return AWARD_DODGE
  if (st.ghostCrans > 0 && ghostMost === p.id) return AWARD_GHOST
  if (pl.out) return AWARD_SCAPEGOAT
  if (st.wrongVotes >= 2) return AWARD_PARANO
  if (s.firstFrozen === p.id) return AWARD_FIRST_ICE
  return AWARD_LOYAL
}

// Fin de manche : bonus du camp gagnant, points de gel du traître rendus, titres, puis a.end() (D8).
function finish(s, a, crewWon) {
  if (s.over) return
  s.over = true
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    if (pl.bank > 0) a.addScore(p, pl.bank)
    if (crewWon && pl.role === CREW) a.addScore(p, POINTS_CREW_WIN)
    if (!crewWon && pl.role === TRAITOR) a.addScore(p, POINTS_TRAITOR_WIN)
    a.award(p, titleFor(s, a, p, crewWon))
  })
  a.end()
}

// NOTE 2026-11 : le verdict reste à l'écran jusqu'au bout avant la fin (on découvre le rôle ensemble, c'est le grand
// moment du jeu) ; seul le chrono l'abrège, et le camp gagnant se lit alors sur l'état du moment.
function checkEnd(s, a) {
  if (s.phase === 'verdict' && a.timeLeft > END_GRACE) return
  if (s.repair >= s.target || traitorsLeft(s, a) === 0) { finish(s, a, true); return }
  // Un traître encore à bord par équipier libre suffit : à 7 ou 8, s'il en reste un seul, il lui faut un seul libre.
  if (freeCrew(s, a) <= traitorsLeft(s, a) || a.timeLeft <= END_GRACE) finish(s, a, false)
}

// Début de manche : chacun lit son rôle, puis la manette redit le rôle de A (C5, N7). NOTE 2026-11 : l'équipier
// reçoit la légende de la fiche (« Réparer, voter ») ; le traître, sur son seul téléphone, apprend que son A pose
// le piège (E2) : la fiche, commune à tous, ne peut pas le dire sans trahir le geste.
function tellStart(s, a) {
  if (s.told === 0) {
    s.told = 1
    a.players.forEach(function (p) { a.tell(p, 'REGARDE TON ÉCRAN') })
    a.intensity(0.4)
    if (s.incident !== INCIDENT_NONE) announce(s, a, INCIDENTS[s.incident], 'cyan')
  } else if (s.told === 1 && a.t >= TELL_PAD_AT) {
    s.told = 2
    a.players.forEach(function (p) { a.tell(p, s.pl[p.id].role === TRAITOR ? 'A = PIÉGER, VOTER' : 'A = REPARER, VOTER') })
  }
}

// Deux consoles changent de place, avec une gerbe au départ et à l'arrivée (F11).
function swapConsoles(s, a) {
  const used = s.consoles.map(function (c) { return c.slot })
  const free = a.shuffle(LAYOUTS[s.layout].slots.map(function (sl, i) { return i }).filter(function (i) { return used.indexOf(i) < 0 }))
  const movers = a.shuffle(s.consoles.map(function (c, i) { return i }))
  for (let k = 0; k < Math.min(SWAP_COUNT, free.length); k++) {
    const c = s.consoles[movers[k]]
    const slot = LAYOUTS[s.layout].slots[free[k]]
    a.burst(c.x, c.y, 'cyan', BURST_MOVE)
    c.slot = free[k]
    c.x = slot[0]
    c.y = slot[1]
    a.burst(c.x, c.y, 'cyan', BURST_MOVE)
  }
  playSfx(s, a, 'power')
}

// Dernier tiers : ALERTE ROUGE, points doublés, pièges plus fréquents ; 10 dernières secondes signalées (D6, D7).
function timeline(s, a) {
  if (!s.alert && roundProgress(a) >= ALERT_FROM) {
    s.alert = true
    a.intensity(1)
    announce(s, a, 'ALERTE ROUGE', 'red')
    a.shake(SHAKE_FREEZE, SHAKE_SECONDS)
  }
  if (!s.last10 && a.timeLeft <= LAST_SECONDS) {
    s.last10 = true
    announce(s, a, '10 SECONDES !', 'orange')
  }
  if (!s.swapped && s.incident === INCIDENT_SWAP && roundProgress(a) >= SWAP_AT && s.phase === 'play') {
    s.swapped = true
    swapConsoles(s, a)
  }
}

function updatePlay(s, a) {
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    movePlayer(s, a, p, pl)
    pressAction(s, a, p, pl)
    stepRepair(s, a, p, pl)
    stepFrost(s, a, p, pl)
    stepGhostRise(s, a, p, pl)
  })
  const reporter = a.players.find(function (p) { return reportedBlock(s, a, s.pl[p.id]) })
  if (reporter !== undefined) startMeeting(s, a, reporter.id)
  else if (a.t - s.lastMeetingAt >= BELL_SECONDS) startMeeting(s, a, NOBODY)
}

function updateMeeting(s, a) {
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    movePlayer(s, a, p, pl)
    pressVote(s, a, p, pl)
  })
  if (allVoted(s, a) || a.t >= s.phaseEnd) resolveMeeting(s, a)
}

function tickEffects(s, a) {
  s.pl.forEach(function (pl) {
    pl.pingT = Math.max(0, pl.pingT - a.dt)
    pl.denyT = Math.max(0, pl.denyT - a.dt)
  })
  s.consoles.forEach(function (c) { c.flash = Math.max(0, c.flash - a.dt) })
}

// Pendant le verdict, on ne joue pas : un appui reste visible, refusé (C8).
function denyPresses(s, a) {
  a.players.forEach(function (p) { if (a.pressed(p, 'a')) s.pl[p.id].denyT = DENY_SECONDS })
}

function updateRound(s, a) {
  if (s.over) return
  tellStart(s, a)
  timeline(s, a)
  flushAnnounce(s, a)
  if (s.phase === 'play') updatePlay(s, a)
  else if (s.phase === 'meeting') updateMeeting(s, a)
  else {
    denyPresses(s, a)
    if (a.t >= s.phaseEnd) endVerdict(s, a)
  }
  tickEffects(s, a)
  checkEnd(s, a)
}

// B5 : hors néon (la glace, style du jeu, comprise), le joueur de rang 6 est bleu et celui de rang 7 rouge, aux valeurs
// mêmes de la palette ; le hex du néon n'y suffit plus, mais les couleurs sont données dans l'ordre (SPEC §7).
function redIsTaken(a) {
  return a.players.length > RED_RANK || a.players.some(function (p) { return p.color === RED_PLAYER_HEX })
}

// Lignes du pont : bleu glace, gris dès qu'un joueur peut porter le bleu.
function deckLine(a) {
  return a.players.length > BLUE_RANK ? 'gray' : 'blue'
}

// Repos à la couleur du pont ; rouge qui clignote à 2 Hz dans les 10 dernières secondes, blanc si le rouge est pris.
function edgeColor(a) {
  if (a.timeLeft > LAST_SECONDS || Math.floor(a.t * EDGE_BLINK_RATE) % 2 !== 0) return deckLine(a)
  return redIsTaken(a) ? 'white' : 'red'
}

function drawBar(s, g, a) {
  const fill = s.target > 0 ? Math.round((BAR_W * s.repair) / s.target) : 0
  g.rect(BAR_X, BAR_Y, BAR_W, BAR_H, 'panel')
  g.rect(BAR_X, BAR_Y, fill, BAR_H, 'green')
  g.frame(BAR_X - 1, BAR_Y - 1, BAR_W + 2, BAR_H + 2, s.alert ? 'orange' : 'white')
  g.text(String(a.opt.ship), SHIP_X, BAR_Y - 1, 'gray')
}

function drawDecks(s, g, a) {
  g.alpha(DECK_ALPHA)
  LAYOUTS[s.layout].decks.forEach(function (d) {
    g.rect(d[0], d[1], d[2], d[3], 'panel')
    g.frame(d[0], d[1], d[2], d[3], deckLine(a))
  })
  g.alpha(1)
  g.frame(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP, edgeColor(a))
}

// L'étiquette pose sur une plaque sombre : sans elle, les lignes des cabines la barraient (« je l'ai vu au RADAR »
// doit se lire de loin).
function drawConsoles(s, g, a) {
  s.consoles.forEach(function (c) {
    const label = CONSOLE_KINDS[c.kind]
    const w = label.length * CHAR_W + LABEL_PAD
    g.sprite(CONSOLE, Math.round(c.x - CONSOLE[0].length / 2), Math.round(c.y - CONSOLE.length / 2), { color: c.flash > 0 ? 'white' : deckLine(a) })
    g.rect(Math.round(c.x - w / 2), Math.round(c.y + LABEL_DROP - 1), w, LABEL_H, 'bg')
    g.text(label, Math.round(c.x), Math.round(c.y + LABEL_DROP), 'gray', { align: 'center' })
  })
}

// Blocs de glace et givre qui se forme : tout ce qui gèle se voit avant de geler (E11) ; le piège qui dort, non.
// L'anneau qui se resserre est le danger, donc rouge (F7) : il bouge avec le joueur et garde sa couleur de sens (B5).
function drawIce(s, g, a) {
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    if (pl.block) {
      g.sprite(ICE_BLOCK, Math.round(pl.blockX - ICE_BLOCK[0].length / 2), Math.round(pl.blockY - ICE_BLOCK.length / 2), { color: p.color })
    }
    if (pl.frost > 0) {
      g.alpha(0.3 + 0.5 * pl.frost)
      g.circle(Math.round(pl.x), Math.round(pl.y), TRAP_R, 'blue')
      g.alpha(1)
      g.ring(Math.round(pl.x), Math.round(pl.y), Math.round(TRAP_R + 6 * (1 - pl.frost)), 'red')
    }
  })
}

// Un mécano : bonnet à pompon à la couleur du joueur ; un fantôme est à demi effacé.
function drawMecano(s, g, a, p) {
  const pl = s.pl[p.id]
  if (isFrozen(pl)) return
  if (pl.pingT > 0) g.ring(Math.round(pl.x), Math.round(pl.y), Math.round(BODY_R + 2 + (1 - pl.pingT / PING_SECONDS) * 8), p.color)
  if (pl.denyT > 0) g.ring(Math.round(pl.x), Math.round(pl.y), BODY_R + 3, 'white')
  g.alpha(pl.ghost ? GHOST_ALPHA : 1)
  g.sprite(MECANO, Math.round(pl.x - MECANO[0].length / 2), Math.round(pl.y - MECANO.length / 2), { color: p.color, flipX: pl.vx < 0 })
  g.alpha(1)
  if (pl.prog > 0) {
    g.rect(Math.round(pl.x - PROG_W / 2), Math.round(pl.y - TAG_RISE + 3), PROG_W, 2, 'bg')
    g.rect(Math.round(pl.x - PROG_W / 2), Math.round(pl.y - TAG_RISE + 3), Math.round(PROG_W * pl.prog), 2, p.color)
  }
}

function byDepth(s, a) {
  return a.players.slice().sort(function (p, q) { return s.pl[p.id].y - s.pl[q.id].y })
}

// B6 : le pseudo suit le joueur, au-dessus de son bloc s'il est gelé.
function drawTags(s, g, a) {
  a.players.forEach(function (p) {
    const pl = s.pl[p.id]
    if (isFrozen(pl)) g.tag(p, Math.round(pl.blockX), Math.round(pl.blockY - BLOCK_TAG_RISE))
    else g.tag(p, Math.round(pl.x), Math.round(pl.y - TAG_RISE - 3))
  })
}

function drawPlay(s, g, a) {
  drawDecks(s, g, a)
  drawBar(s, g, a)
  drawConsoles(s, g, a)
  drawIce(s, g, a)
  byDepth(s, a).forEach(function (p) { drawMecano(s, g, a, p) })
  drawTags(s, g, a)
}

// Une plaque par suspect, à sa couleur et à son pseudo ; les votes verrouillés s'y empilent en carrés de couleur,
// à la vue de tous (on accuse devant la télé).
function drawPlate(s, g, a, pt) {
  const x = Math.round(pt.x - pt.w / 2)
  const y = Math.round(pt.y - PLATE_H / 2)
  const color = pt.id === PASS ? 'white' : a.players[pt.id].color
  g.rect(x, y, pt.w, PLATE_H, 'bg')
  g.frame(x, y, pt.w, PLATE_H, color)
  g.text(plateLabel(a, pt.id), Math.round(pt.x), y + 4, color, { align: 'center' })
  let k = 0
  a.players.forEach(function (v) {
    if (s.votes[v.id] !== pt.id) return
    g.rect(x + 1 + k * 4, y + PLATE_H + 1, 3, 3, v.color)
    k++
  })
}

function drawMeeting(s, g, a) {
  g.rect(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP, 'panel')
  // B5 : le jaune d'avant était la couleur du 4e joueur, toujours là ; seule sa plaque doit porter sa couleur.
  g.frame(FIELD_LEFT, FIELD_TOP, FIELD_RIGHT - FIELD_LEFT, FIELD_BOTTOM - FIELD_TOP, s.phase === 'verdict' ? 'white' : deckLine(a))
  drawBar(s, g, a)
  s.plates.forEach(function (pt) { drawPlate(s, g, a, pt) })
  byDepth(s, a).forEach(function (p) { drawMecano(s, g, a, p) })
  drawTags(s, g, a)
  if (s.phase === 'meeting') {
    g.text('VOTEZ !', a.W / 2, FIELD_TOP + 4, 'white', { align: 'center' })
  } else {
    const who = s.ejected === NOBODY ? '' : a.players[s.ejected].name.slice(0, NAME_CHARS)
    g.rect(MEET_CX - 70, MEET_CY - 16, 140, 32, 'bg')
    g.frame(MEET_CX - 70, MEET_CY - 16, 140, 32, 'white')
    g.text(s.verdict, MEET_CX, MEET_CY - 11, 'white', { size: 2, align: 'center' })
    if (who !== '') g.text(who, MEET_CX, MEET_CY + 6, a.players[s.ejected].color, { align: 'center' })
  }
  // Fondu d'arrivée au carré (F11) : personne ne se téléporte sans effet.
  const k = (a.t - s.phaseStart) / MEET_FADE
  if (s.phase === 'meeting' && k < 1) {
    g.alpha(1 - Math.max(0, k))
    g.rect(0, a.top, a.W, a.H - a.top, 'bg')
    g.alpha(1)
  }
}

function drawRound(s, g, a) {
  g.clear('bg')
  if (s.phase === 'play') drawPlay(s, g, a)
  else drawMeeting(s, g, a)
}

// Le robot ralentit dans ses derniers pixels (sur pont gelé, il glisse d'autant moins loin) et appuie à l'arrivée.
function headTo(pl, tx, ty, press) {
  const dx = tx - pl.x
  const dy = ty - pl.y
  const d = Math.sqrt(dx * dx + dy * dy)
  if (d < BOT_STOP) return { x: 0, y: 0, a: press }
  const k = Math.max(BOT_CREEP, Math.min(1, d / BOT_SLOW))
  return { x: (dx / d) * k, y: (dy / d) * k, a: false }
}

// Poste d'un robot : à gauche ou à droite de la console selon son numéro, pour qu'on voie qui répare.
function standAt(p, c) {
  return { x: c.x + (p.id % 2 === 0 ? -BOT_STAND_DX : BOT_STAND_DX), y: c.y + BOT_STAND_DY }
}

// Réparer : A tenu dès qu'il est à portée, car un seul pas sans A remet la jauge à zéro. NOTE 2026-11 : avant, A
// n'était tenu qu'à 2 px du poste ; sous GLISSADE, les robots glissaient autour et ne gagnaient aucun cran.
// Sur pont gelé, à portée, il lâche le stick et laisse la glissade mourir.
function workAt(s, pl, p, c) {
  const inReach = vecLen(c.x - pl.x, c.y - pl.y) < CONSOLE_REACH - 1
  if (inReach && s.incident === INCIDENT_SLIDE) return { x: 0, y: 0, a: true }
  const spot = standAt(p, c)
  const go = headTo(pl, spot.x, spot.y, false)
  return { x: go.x, y: go.y, a: inReach }
}

function vecLen(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy)
}

// Console du moment : chaque robot change de poste toutes les 12 s, pas tous en même temps.
function botConsole(s, a, p) {
  return s.consoles[(p.id + Math.floor(a.t / BOT_SWITCH_SECONDS)) % s.consoles.length]
}

function nearestBlock(s, a, pl) {
  let best = null
  let bestD = BOT_SEE
  s.pl.forEach(function (o) {
    const d = a.dist(o.blockX, o.blockY, pl.x, pl.y)
    if (o.block && d < bestD) { best = o; bestD = d }
  })
  return best
}

function aloneFor(s, a, p, pl) {
  return a.players.every(function (q) {
    const o = s.pl[q.id]
    return q.id === p.id || !isFree(o) || a.dist(o.x, o.y, pl.x, pl.y) >= BOT_ALONE
  })
}

// Robot du traître : il fait semblant de réparer et, piège prêt (son téléphone le lui dit) et seul, il file vers
// une autre console et y pose son piège en appuyant ; il ne lit rien que son joueur ne verrait pas (N9).
function botPlay(s, p, a, pl) {
  const c = botConsole(s, a, p)
  if (pl.role === CREW && isFree(pl)) {
    const block = nearestBlock(s, a, pl)
    if (block !== null) return headTo(pl, block.blockX, block.blockY, false)
  }
  // Piège prêt et seul, le traître file le poser à une autre console ; sinon il fait semblant de réparer, comme un
  // équipier : un traître robot qui lâche A reste à 0 point dans le bandeau et se démasque.
  if (pl.role === TRAITOR && isFree(pl) && a.t >= pl.ready && aloneFor(s, a, p, pl)) {
    const next = s.consoles[(p.id + Math.floor(a.t / BOT_FAKE_SECONDS)) % s.consoles.length]
    const spot = standAt(p, next)
    if (next !== c) return headTo(pl, spot.x, spot.y, true)
  }
  return workAt(s, pl, p, c)
}

function suspectOf(s, a, p, pl) {
  let best = PASS
  let bestScore = SUSPECT_FREEZE
  s.plates.forEach(function (pt) {
    if (pt.id === PASS || pt.id === p.id) return
    if (pl.role === TRAITOR && s.pl[pt.id].role === TRAITOR) return
    if (s.suspicion[pt.id] >= bestScore) { best = pt.id; bestScore = s.suspicion[pt.id] }
  })
  return best
}

// Au vote, le robot réfléchit 3 à 8 s puis marche vers la plaque du plus suspect (faits publics seulement).
function botVote(s, p, a, pl) {
  const think = BOT_THINK_MIN + (p.id % 5) * (BOT_THINK_SPREAD / 5)
  if (s.votes[p.id] !== NOBODY || a.t - s.phaseStart < think) return { x: 0, y: 0, a: false }
  const target = suspectOf(s, a, p, pl)
  const pt = s.plates.find(function (q) { return q.id === target })
  if (pt === undefined) return { x: 0, y: 0, a: false }
  return headTo(pl, pt.x, pt.y, true)
}

function botInput(s, p, a) {
  const pl = s.pl[p.id]
  if (s.over || isFrozen(pl) || s.phase === 'verdict') return { x: 0, y: 0, a: false }
  if (s.phase === 'meeting') return botVote(s, p, a, pl)
  return botPlay(s, p, a, pl)
}

function complice(s, a, p) {
  return a.players.find(function (q) { return q.id !== p.id && s.pl[q.id].role === TRAITOR })
}

// Recharge du piège en 4 crans : l'image ne change que 4 fois par recharge (N6), rien n'y presse (N8).
function drawPhoneGauge(s, g, a, pl) {
  const left = a.clamp((pl.ready - a.t) / trapCooldown(s), 0, 1)
  const steps = Math.floor((1 - left) * PHONE_GAUGE_STEPS)
  const w = PHONE_GAUGE_W / PHONE_GAUGE_STEPS
  const x0 = (a.PW - PHONE_GAUGE_W) / 2
  for (let k = 0; k < PHONE_GAUGE_STEPS; k++) {
    if (k < steps) g.rect(x0 + k * w + 1, PHONE_LINE_Y, w - 2, PHONE_GAUGE_H, 'blue')
    else g.frame(x0 + k * w + 1, PHONE_LINE_Y, w - 2, PHONE_GAUGE_H, 'gray')
  }
}

// Écran privé : le rôle, et pour le traître l'état de son piège et, à 7 ou 8, son complice (N4, N5, N11).
function drawPhone(s, g, p, a) {
  g.clear('panel')
  g.frame(0, 0, a.PW, a.PH, p.color)
  const pl = s.pl[p.id]
  const traitor = pl.role === TRAITOR
  g.text(traitor ? 'TRAITRE' : 'EQUIPIER', a.PW / 2, PHONE_ROLE_Y, traitor ? 'red' : 'cyan', { size: 2, align: 'center' })
  if (isFrozen(pl)) {
    g.text('GELE !', a.PW / 2, PHONE_LINE_Y, 'blue', { size: 2, align: 'center' })
  } else if (pl.ghost) {
    g.text('FANTOME', a.PW / 2, PHONE_LINE_Y, 'white', { align: 'center' })
    g.text(traitor ? 'VOTE ENCORE' : 'REPARE ENCORE', a.PW / 2, PHONE_LINE2_Y, 'gray', { align: 'center' })
  } else if (traitor) {
    if (a.t >= pl.ready) g.text('A : POSE TON PIEGE', a.PW / 2, PHONE_LINE_Y, 'green', { align: 'center' })
    else drawPhoneGauge(s, g, a, pl)
    const mate = complice(s, a, p)
    if (mate !== undefined) g.text('COMPLICE ' + mate.name.slice(0, NAME_CHARS), a.PW / 2, PHONE_LINE2_Y, mate.color, { align: 'center' })
  } else {
    g.text('REPARE ET VOTE', a.PW / 2, PHONE_LINE_Y, 'white', { align: 'center' })
  }
}

Arcadian.game({
  title: 'Traître à Bord',
  tagline: 'Répare le navire ou gèle tes amis sans te faire prendre',
  players: { min: 4, max: 8 },
  controls: 'stick+a',
  duration: 180,
  genre: ['bluff', 'strategie'],
  tags: ['traitre', 'navire', 'givre', 'deduction', 'vote'],
  mode: 'realtime',
  format: 'round',
  goal: 'versus',
  style: 'glace',
  music: 'mystere',
  // NOTE 2026-11 : un seul bouton (C4) : réparer sur une console, voter sur une plaque ; le traître y pose aussi son
  // piège, ce que seul son téléphone lui dit. La légende, commune à tous, redit le « A = REPARER, VOTER » de
  // l'équipier (C5, S6) ; « Agir sur place » ne disait pas quoi faire.
  howto: {
    aim: 'Équipier, répare tout ; traître, gèle sans être pris',
    pad: { stick: 'Se déplacer', a: 'Réparer, voter' },
    tips: [
      'Maintiens A sur une console pour la réparer',
      'Touche un bloc de glace pour lancer la réunion',
    ],
  },
  options: {
    ship: { label: 'Nom du navire', type: 'text', max: 16, default: 'PINGOUIN ROUGE' },
    vote: { label: 'Temps de vote', type: 'range', min: 12, max: 25, default: 20 },
    incidents: { label: 'Incidents', type: 'toggle', default: true, labels: { true: 'Avec incidents', false: 'Sans incidents' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
  phone: drawPhone,
})
