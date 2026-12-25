// Rôle : jeu officiel « Tir à la corde » en mode foule, exemple de référence pour le Studio. L'équipe 0 tire
// vers la gauche, l'équipe 1 vers la droite.
// Contrat : sdk/SPEC.md, règles A à L, mode foule (§4, teams: 2) ; le nom de chaque équipe reste sous ses tireurs (B6).
// Invariants : tout réglage est une constante nommée ci-dessous ; tout ce qui change vit dans l'état `s` ;
// draw et bot ne modifient jamais `s` ; le hasard passe par a.rand() seulement.
// Testé par : node sdk/validator/cli.js sdk/games/tir-a-la-corde.js, puis node scripts/make-shots.js tir-a-la-corde.

// La corde se lit de -1 (point pour la gauche) à +1 (point pour la droite).
const WIN_LINE = 1
const WIN_DIST = 64
// Les mains des tireurs (ligne 8 du sprite) tiennent la corde : ROPE_Y = GROUND_Y - 13 + 7.
const ROPE_Y = 112
const ROPE_LEFT = 4
const ROPE_RIGHT = 316
const GROUND_Y = 118
const LINE_GAP = 12
const DASH_STEP = 6

// Vitesses en longueurs de corde par seconde : une équipe entière contre personne marque en 4 s.
const PULL_SPEED = 0.25
const PENALTY_SPEED = 0.5
const SPEED_MID_LEVEL = 3
const SPEED_PER_LEVEL = 0.2
// Plus un point dure, plus la corde file : deux équipes très proches finissent quand même par marquer (E4).
const POINT_RAMP = 0.12
const POINT_RAMP_MAX = 3
const FINALE_BOOST = 1.4
// Deux équipes qui tirent à fond se neutralisent : la corde glisse alors vers le camp qui a pris
// l'avantage, aucun point ne reste figé (E4), et l'équipe menacée guette une faute adverse au STOP.
const SLIDE_RATE = 0.3
// Une faute arrache la corde d'un coup, au prorata des tireurs fautifs : lâcher à temps compte autant que tirer.
const FOUL_YANK = 0.2
const YANK_SPEED = 1.5

// Phases courtes : aucun appui maintenu ne dépasse 2 secondes (C12). Le clignotement dure de 0,5 à 0,9 s :
// on ne peut pas compter jusqu'au STOP, il faut le voir (E11 garde 0,5 s de préavis).
const PULL_MIN = 1.5
const PULL_MAX = 2
const WARN_MIN = 0.5
const WARN_MAX = 0.9
const STOP_MIN = 1
const STOP_MAX = 1.6
// Le STOP ne punit qu'après ce délai : la latence réseau ne fait pas de faute (C11).
const STOP_GRACE = 0.35
const FOUL_SHARE = 0.2
const FOUL_SECONDS = 1.2

const POINTS_NORMAL = 1
const POINTS_FINALE = 2
const FINALE_FROM = 2 / 3
const FINALE_TEXT_SECONDS = 2
const POINT_PAUSE = 1.6
const RETURN_RATE = 4
// Rattrapage (E6) : après un point, le ruban repart du côté de l'équipe menée, d'autant plus que l'écart est grand.
const CATCHUP_PER_POINT = 0.04
const CATCHUP_MAX = 0.2
const POINT_TEXT_SECONDS = 1.4
const LAST_SECONDS = 10

// Une foule de 2000 se dessine avec 5 tireurs au plus par équipe : le terrain reste lisible.
const PULLERS_MAX = 5
const PULLER_FIRST = 12
const PULLER_GAP = 15
const PULLER_SHIFT = 10
const TEAM_X_LEFT = 54
const TEAM_X_RIGHT = 266
const SHARE_Y = 78
const TAG_Y = 128
const SIZE_Y = 138
const FOUL_Y = 150
const PHASE_Y = 20
const INFO_Y = 48
const BANNER_Y = 166
const BANNER_MAX = 16
const SIGNAL_SCALE = 2
const RIBBON_SCALE = 2
const SIGNAL_OFFSET = 96
const WARN_BLINK_HZ = 2.5
const LAST_BLINK_HZ = 2

// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6

// Robots : une équipe engagée tire presque à fond ; son ardeur ondule lentement, décalée d'une équipe à l'autre.
const BOT_PULL_SHARE = 0.85
const BOT_WAVE_AMP = 0.12
const BOT_WAVE_SPEED = 0.45
const BOT_WAVE_PHASE = 2.1
// Réaction tirée à chaque phase, comme un groupe humain : au-delà de STOP_GRACE, c'est la faute (un STOP sur quatre).
const BOT_REACT_MIN = 0.15
const BOT_REACT_MAX = 0.42
const HASH_MUL_FRAME = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SCALE = 43758.5453

// Tireur debout ; `#` prend la couleur de l'équipe.
const PULLER_STAND = [
  '...####...',
  '..######..',
  '..#w##w#..',
  '..######..',
  '...####...',
  '....##....',
  '..######..',
  '..#####www',
  '..######..',
  '...####...',
  '...#..#...',
  '..##..##..',
  '..#....#..',
]

// Tireur penché en arrière quand son équipe appuie.
const PULLER_LEAN = [
  '.####.....',
  '######....',
  '#w##w#....',
  '######....',
  '.####.....',
  '..##......',
  '.######...',
  '..######ww',
  '...######.',
  '....####..',
  '.....#..#.',
  '.....##.##',
  '......#..#',
]

const SIGNAL = ['ssssss', 's####s', 's####s', 's####s', 's####s', 'ssssss', '..ss..', '..ss..']
const RIBBON = ['.www.', 'wwwww', 'wwwww', '.www.', '..w..']

function roundProgress(a) {
  const total = a.t + a.timeLeft
  return total > 0 ? a.clamp(a.t / total, 0, 1) : 1
}

function randomBetween(a, lo, hi) {
  return lo + a.rand() * (hi - lo)
}

function speedFactor(a) {
  return Math.max(0, 1 + (a.opt.speed - SPEED_MID_LEVEL) * SPEED_PER_LEVEL)
}

function makeTeam() {
  return { share: 0, foulT: 0 }
}

function initState(a) {
  return {
    teams: a.players.map(makeTeam),
    rope: 0,
    yank: 0,
    phase: 'pull',
    phaseT: randomBetween(a, PULL_MIN, PULL_MAX),
    warnT: randomBetween(a, WARN_MIN, WARN_MAX),
    phaseAge: 0,
    pointAge: 0,
    pauseT: 0,
    winner: -1,
    pointTextT: 0,
    finale: false,
    finaleT: 0,
    lastTick: -1,
    told: false,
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

function tellControls(s, a) {
  if (s.told) return
  s.told = true
  a.players.forEach(function (p) {
    a.tell(p, 'APPUIE = TIRER')
  })
}

// En mode foule, a.share donne la part de l'équipe qui appuie : la force ne dépend pas de l'effectif.
function readShares(s, a) {
  s.teams.forEach(function (t, i) {
    const v = a.share(i, 'a')
    t.share = isFinite(v) ? a.clamp(v, 0, 1) : 0
  })
}

function teamShare(s, i) {
  return i < s.teams.length ? s.teams[i].share : 0
}

function teamX(i) {
  return i === 0 ? TEAM_X_LEFT : TEAM_X_RIGHT
}

function startPull(s, a) {
  s.phase = 'pull'
  s.phaseT = randomBetween(a, PULL_MIN, PULL_MAX)
  s.warnT = randomBetween(a, WARN_MIN, WARN_MAX)
  s.phaseAge = 0
  playSfx(s, a, 'jump')
}

function startStop(s, a) {
  s.phase = 'stop'
  s.phaseT = randomBetween(a, STOP_MIN, STOP_MAX)
  s.phaseAge = 0
  playSfx(s, a, 'bounce')
  a.shake(1, 0.1)
}

function advancePhase(s, a) {
  s.phaseAge += a.dt
  s.phaseT = Math.max(0, s.phaseT - a.dt)
  if (s.phaseT > 0) return
  if (s.phase === 'pull') startStop(s, a)
  else startPull(s, a)
}

// Le feu clignote avant chaque STOP : rien ne punit sans prévenir (E11).
function isWarning(s) {
  return s.phase === 'pull' && s.phaseT <= s.warnT
}

function isPunishing(s) {
  return s.phase === 'stop' && s.phaseAge >= STOP_GRACE
}

function ropeSpeed(s, a) {
  const ramp = Math.min(POINT_RAMP_MAX, 1 + POINT_RAMP * s.pointAge)
  const boost = s.finale ? FINALE_BOOST : 1
  return ramp * boost * speedFactor(a)
}

// TIREZ : chaque équipe tire vers son camp, et la corde glisse vers celui qui mène quand les deux tirent.
// STOP : l'équipe qui appuie encore fait reculer la corde chez elle. Une faute ajoute sa secousse, rendue
// en quelques images pour que le ruban file sans sauter (F11).
function moveRope(s, a) {
  const diff = teamShare(s, 1) - teamShare(s, 0)
  const both = Math.min(teamShare(s, 0), teamShare(s, 1))
  const k = ropeSpeed(s, a) * a.dt
  if (s.phase === 'pull') s.rope += (diff * PULL_SPEED + s.rope * both * SLIDE_RATE) * k
  else if (isPunishing(s)) s.rope -= diff * PENALTY_SPEED * k
  const step = a.clamp(s.yank, -YANK_SPEED * a.dt, YANK_SPEED * a.dt)
  s.yank -= step
  s.rope = a.clamp(s.rope + step, -WIN_LINE, WIN_LINE)
}

// Une faute ne sonne et ne secoue qu'à son début : une équipe qui insiste ne sature pas le son.
function checkFouls(s, a) {
  s.teams.forEach(function (t, i) {
    t.foulT = Math.max(0, t.foulT - a.dt)
    if (!isPunishing(s) || t.share < FOUL_SHARE) return
    if (t.foulT <= 0) {
      s.yank += (i === 0 ? 1 : -1) * FOUL_YANK * t.share
      playSfx(s, a, 'hit')
      a.shake(2, 0.12)
      a.rumble(i, 150)
      a.burst(teamX(i), ROPE_Y, 'red', 10)
    }
    t.foulT = FOUL_SECONDS
  })
}

function ribbonX(s, a) {
  return a.W / 2 + s.rope * WIN_DIST
}

function pointValue(s, a) {
  return s.finale && a.opt.double ? POINTS_FINALE : POINTS_NORMAL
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
  if (second <= LAST_SECONDS && second > 0 && second !== s.lastTick) {
    s.lastTick = second
    playSfx(s, a, 'blip')
  }
}

function scorePoint(s, a, winner) {
  const points = pointValue(s, a)
  const color = a.players[winner].color
  a.addScore(winner, points)
  a.popup(teamX(winner), SHARE_Y - 10, '+' + points, color)
  playSfx(s, a, 'coin')
  a.shake(4, 0.25)
  a.burst(ribbonX(s, a), ROPE_Y, color, 30)
  a.rumble(winner, 300)
  s.pointTextT = POINT_TEXT_SECONDS
}

function checkPoint(s, a) {
  if (Math.abs(s.rope) < WIN_LINE) return
  const winner = s.rope < 0 ? 0 : 1
  s.pauseT = POINT_PAUSE
  s.yank = 0
  s.winner = winner < a.players.length ? winner : -1
  if (s.winner >= 0) scorePoint(s, a, s.winner)
}

function restartRope(a) {
  if (a.players.length < 2) return 0
  const gap = a.score(a.players[0]) - a.score(a.players[1])
  return a.clamp(gap * CATCHUP_PER_POINT, -CATCHUP_MAX, CATCHUP_MAX)
}

// Après un point, la corde glisse jusqu'à son départ au lieu d'y sauter (F11).
function updatePause(s, a) {
  const start = restartRope(a)
  s.pauseT = Math.max(0, s.pauseT - a.dt)
  s.rope = a.lerp(s.rope, start, a.clamp(RETURN_RATE * a.dt, 0, 1))
  if (s.pauseT > 0) return
  s.rope = start
  s.pointAge = 0
  s.winner = -1
  startPull(s, a)
}

function updateRound(s, a) {
  tellControls(s, a)
  updateFinale(s, a)
  readShares(s, a)
  s.pointTextT = Math.max(0, s.pointTextT - a.dt)
  if (s.pauseT > 0) {
    updatePause(s, a)
    return
  }
  s.pointAge += a.dt
  advancePhase(s, a)
  moveRope(s, a)
  checkFouls(s, a)
  checkPoint(s, a)
}

// Lignes cyan ; rouge et blanc en alternance à 2 Hz sur les dernières secondes (D7, F14).
function lineColor(a) {
  if (a.timeLeft > LAST_SECONDS) return 'cyan'
  return Math.floor(a.t * LAST_BLINK_HZ * 2) % 2 === 0 ? 'red' : 'white'
}

function drawGround(s, g, a) {
  const cx = Math.round(a.W / 2)
  const lineTop = SHARE_Y + LINE_GAP
  g.rect(0, GROUND_Y, a.W, a.H - GROUND_Y, 'panel')
  g.rect(0, GROUND_Y, a.W, 1, 'gray')
  g.alpha(0.5)
  for (let y = lineTop; y < GROUND_Y; y += DASH_STEP) g.rect(cx, y, 1, DASH_STEP / 2, 'gray')
  g.alpha(1)
  g.glow(true)
  g.rect(cx - WIN_DIST - 1, lineTop, 2, GROUND_Y - lineTop, lineColor(a))
  g.rect(cx + WIN_DIST - 1, lineTop, 2, GROUND_Y - lineTop, lineColor(a))
  g.glow(false)
}

function drawRope(s, g, a) {
  g.rect(ROPE_LEFT, ROPE_Y, ROPE_RIGHT - ROPE_LEFT, 2, 'yellow')
  g.glow(true)
  const half = (RIBBON[0].length * RIBBON_SCALE) / 2
  g.sprite(RIBBON, Math.round(ribbonX(s, a) - half), ROPE_Y + 1 - half, { scale: RIBBON_SCALE })
  g.glow(false)
}

function pullerCount(a, p) {
  const size = isFinite(p.size) ? Math.floor(p.size) : 1
  return a.clamp(size, 1, PULLERS_MAX)
}

// Les tireurs penchés montrent la part de l'équipe qui appuie : chaque appui se voit tout de suite (C8).
function drawPullers(s, g, a, p) {
  const team = s.teams[p.id]
  const side = p.id === 0 ? -1 : 1
  const count = pullerCount(a, p)
  const leaning = Math.round(team.share * count)
  const shift = Math.round(s.rope * PULLER_SHIFT)
  const shiver = team.foulT > 0 && a.frame % 6 < 3 ? 1 : 0
  g.alpha(a.connected(p) ? 1 : 0.35)
  for (let k = 0; k < count; k++) {
    const rows = k < leaning ? PULLER_LEAN : PULLER_STAND
    const x = a.W / 2 + side * (WIN_DIST + PULLER_FIRST + k * PULLER_GAP) + shift
    g.sprite(rows, Math.round(x - rows[0].length / 2) + shiver, GROUND_Y - rows.length, {
      color: p.color,
      flipX: side > 0,
    })
  }
  g.alpha(1)
}

function sizeLabel(p) {
  const size = isFinite(p.size) ? Math.max(0, Math.floor(p.size)) : 0
  return size + (size > 1 ? ' JOUEURS' : ' JOUEUR')
}

function drawTeamInfo(s, g, a, p) {
  const team = s.teams[p.id]
  const x = teamX(p.id)
  g.text(Math.round(team.share * 100) + '%', x, SHARE_Y, p.color, { size: 2, align: 'center' })
  g.tag(p, x, TAG_Y)
  g.text(sizeLabel(p), x, SIZE_Y, 'white', { align: 'center' })
  if (team.foulT > 0) g.text('FAUTE !', x, FOUL_Y, 'red', { align: 'center' })
}

function signalColor(s, a) {
  if (s.pauseT > 0) return 'white'
  if (s.phase === 'stop') return 'red'
  if (isWarning(s) && Math.floor(a.t * WARN_BLINK_HZ * 2) % 2 === 0) return 'red'
  return 'cyan'
}

function drawSignals(s, g, a) {
  const color = signalColor(s, a)
  const half = (SIGNAL[0].length * SIGNAL_SCALE) / 2
  g.glow(true)
  for (let side = -1; side <= 1; side += 2) {
    const x = Math.round(a.W / 2 + side * SIGNAL_OFFSET - half)
    g.sprite(SIGNAL, x, PHASE_Y, { scale: SIGNAL_SCALE, color: color })
  }
  g.glow(false)
}

// Pendant la pause d'un point, l'ordre reste affiché en sourdine : aucun texte ne disparaît avant 1 s (G4).
function drawPhaseText(s, g, a) {
  const stop = s.phase === 'stop'
  g.alpha(s.pauseT > 0 ? 0.3 : 1)
  g.glow(s.pauseT <= 0)
  g.text(stop ? 'STOP !' : 'TIREZ !', a.W / 2, PHASE_Y, stop ? 'red' : 'cyan', { size: 3, align: 'center' })
  g.glow(false)
  g.alpha(1)
}

function drawInfoText(s, g, a) {
  const cx = a.W / 2
  if (s.pointTextT > 0 && s.winner >= 0) {
    g.text('POINT !', cx, INFO_Y, a.players[s.winner].color, { size: 2, align: 'center' })
  }
  if (s.finaleT > 0) {
    g.text(a.opt.double ? 'POINTS DOUBLES' : 'SPRINT FINAL', cx, SHARE_Y, 'white', { align: 'center' })
  }
}

function drawBanner(g, a) {
  const text = String(a.opt.banner).slice(0, BANNER_MAX)
  if (text.length > 0) g.text(text, a.W / 2, BANNER_Y, 'gray', { align: 'center' })
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawGround(s, g, a)
  drawRope(s, g, a)
  const teams = a.players.filter(function (p) {
    return p.id < s.teams.length && p.id < 2
  })
  teams.forEach(function (p) {
    drawPullers(s, g, a, p)
  })
  drawSignals(s, g, a)
  teams.forEach(function (p) {
    drawTeamInfo(s, g, a, p)
  })
  drawPhaseText(s, g, a)
  drawInfoText(s, g, a)
  drawBanner(g, a)
}

// Pseudo-hasard pur (clé, identifiant) : un robot ne doit ni modifier s ni décaler le hasard du jeu.
function botNoise(key, p) {
  const n = Math.sin(key * HASH_MUL_FRAME + p.id * HASH_MUL_ID) * HASH_SCALE
  return n - Math.floor(n)
}

// Un robot joue une équipe entière : il rend une part (0 à 1), se met à tirer au TIREZ et lâche au STOP
// avec un délai tiré une fois par phase (la clé est le pas où la phase a commencé).
function botInput(s, p, a) {
  if (s.pauseT > 0) return { x: 0, y: 0, a: 0 }
  const phaseStep = Math.round((a.t - s.phaseAge) / a.dt)
  const react = BOT_REACT_MIN + botNoise(phaseStep, p) * (BOT_REACT_MAX - BOT_REACT_MIN)
  const wave = Math.sin(a.t * BOT_WAVE_SPEED + p.id * BOT_WAVE_PHASE) * BOT_WAVE_AMP
  const pull = a.clamp(BOT_PULL_SHARE + wave, 0, 1)
  const reacting = s.phaseAge < react
  if (s.phase === 'pull') return { x: 0, y: 0, a: reacting ? 0 : pull }
  return { x: 0, y: 0, a: reacting ? pull : 0 }
}

Arcadian.game({
  title: 'Tir à la corde',
  tagline: 'Appuie pour tirer, lâche au STOP : ramène le ruban dans ton camp',
  players: { min: 2, max: 2000, teams: 2 },
  controls: 'tap',
  duration: 90,
  genre: ['sport', 'cooperation'],
  tags: ['equipes', 'foule', 'corde', 'kermesse'],
  // NOTE 2026-11 : fiche montrée entre deux jeux (SPEC §18). La légende de `a` redit le a.tell de tellControls (C5) :
  // elles changent ensemble. Le feu qui clignote avant STOP et la force d'équipe vont dans les astuces.
  howto: {
    aim: 'Marque le plus de points en amenant le ruban sur ta ligne',
    pad: { a: 'Tirer' },
    tips: [
      'Un clignotement rouge annonce STOP : prépare-toi à lâcher',
      'Ton équipe tire plus fort quand tous appuient ensemble',
    ],
  },
  options: {
    banner: { label: 'Message au sol', type: 'text', max: 16, default: 'HO HISSE' },
    speed: { label: 'Vitesse corde', type: 'range', min: 1, max: 5, default: 3,
      labels: { 1: 'Très lente', 2: 'Lente', 3: 'Normale', 4: 'Rapide', 5: 'Très rapide' } },
    double: { label: 'Points doubles', type: 'toggle', default: true, labels: { true: 'Points doubles', false: 'Points simples' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
