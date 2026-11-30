// Boom Royal : jeu officiel Arcadian, tournoi de pétardiers sur grille, réécriture du jeu de plateau MATLAB du propriétaire.
// Rôle : quatre modes (Plateau au tour par tour, Arcade en manches temps réel, Aventure et Puits en coop), un même cœur.
// Contrat : sdk/SPEC.md (v1.7) et sdk/PROTOCOL.md §17 (render 'flat', variants, match, robots à niveaux, save).
// Invariants : tout ce qui change vit dans `s` ; hasard par a.rand() seulement ; draw et bot ne font que lire.
// Testé par : npm run validate -- sdk/games/boom-royal.js, scripts/test-sdk.js (assemblé par boom-royal/assemble.js).

// ===== Grille (§4.1, §11.1) =====
const CELL_FLOOR = 0
const CELL_PILLAR = 1
const CELL_CRATE = 2
const CELL_STONE = 3

const FLOOR_PLAIN = 0
const FLOOR_ICE = 1
const FLOOR_PASSAGE = 2
const FLOOR_TRAP = 3
const FLOOR_BAR = 4
const FLOOR_EXIT = 5

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const NO_OWNER = -1

// [effectif maximal, colonnes, lignes] pour Largeur et Hauteur en « auto » (§4.1, A21). À 8, toujours 11 × 11
// (terSizeWH) : seul ce carré loge huit départs exactement égaux.
const AUTO_PLATEAU = [[2, 7, 7], [4, 9, 9], [7, 11, 11], [8, 11, 11]]
const AUTO_ARCADE = [[3, 13, 11], [5, 15, 11], [7, 17, 11], [8, 11, 11]]
// Côté du seul carré qui loge huit départs en orbite des huit symétries, abris disjoints (sur 9 × 9, deux abris
// voisins se touchent en (4, 0)).
const SQUARE_EIGHT = 11
const ADV_COLS = 15
const ADV_ROWS = 11
// Densité de caisses : chaque case libre devient caisse avec la probabilité caisses / CRATE_STEPS (C1-026).
const CRATE_STEPS = 5
const GRID_MAX_CELLS = 500
// Placement à l'écran (terLayout) : panneaux latéraux du Plateau (MATLAB L51-104), marge, liseré de pierre autour de
// la grille, où courent les revenants de l'Arcade.
const LAYOUT_SIDE_PLATEAU = 58
const LAYOUT_SIDE = 4
const LAYOUT_MARGIN = 3
const LAYOUT_RIM = 6
// Bande réservée au-dessus du liseré hors coopération : compteur des pierres, jauge et ligne du défi n'y couvrent
// plus la rangée du haut ni ses pseudos (le bas du terrain ne bouge pas).
const LAYOUT_TOP_BAND = 9
// Départs à pas inégal (terRimSpread, A3) : un départ ne vient pas à plus de 3 cases du pas égal vers un voisin, et
// l'ajustement le fait glisser d'une case par essai.
const SPAWN_GAP_SLACK = 3
const SPAWN_MOVE = 1
// Pseudo posé à TAG_DY case au-dessus du centre de son pétardier : le dessin le pose là, les noms de technique
// naissent juste au-dessus (rulTechAward).
const TAG_DY = 0.78

// Genres de monstres, de boss et d'alertes d'Aventure et du Puits : lus par le socle, le dessin et les robots.
const MON_MECHON = 0
const MON_FOUINEUR = 1
const MON_SPECTRE = 2
const MON_GOBE = 3
const MON_CARAPACE = 4
const MON_ECLAIR = 5
const BOSS_TONNEAU = 0
const BOSS_REINE = 1
const BOSS_ARTIFICIER = 2
const WARN_DROP = 0
const WARN_FROST = 1
const WARN_FIRE = 2
const WARN_SUMMON = 3
// Pierre folle du Puits (A15).
const WARN_STONE = 4

// ===== Joueurs au départ (C1-005, §4.2) =====
const START_CAP = 2
const START_RANGE = 1
const START_MOVES = 3
const START_FUSE_TURNS = 4
const START_PUSH = 1
const MAX_LIVES_RT = 5
const MAX_RANGE_RT = 8
const SPEED_START = 3.2
const SPEED_STEP = 0.5
const SPEED_MAX = 6
const SPEED_MIN = 2
// Mèche en temps réel, en secondes (converties en pas par FPS).
const FUSE_RT = 2.4
const FUSE_STEP_RT = 0.4
const FUSE_MIN_RT = 1.2
const FUSE_MAX_RT = 4
const FPS = 60
// Invulnérabilité après un coup, en temps réel seulement (E8) ; le Plateau n'en a pas, comme le MATLAB (C2-079).
const INVULN_RT = 2
const PUSH_BASE_SPEED = 6
const PUSH_STEP_SPEED = 2

// ===== Objets (§4.2, tirage exact C2-073) =====
const IT_NONE = 0
const IT_BOMB = 1
const IT_RANGE = 2
const IT_MOVE = 3
const IT_SHORT = 4
const IT_LIFE = 5
const IT_BOMB_DOWN = 6
const IT_RANGE_DOWN = 7
const IT_MOVE_DOWN = 8
const IT_LONG = 9
const IT_LIFE_DOWN = 10
const IT_DEATH = 11
const IT_PUSH = 12
const ITEM_NAMES = ['', '+1 PETARD', '+1 PORTEE', '+1 PAS', 'MECHE COURTE', '+1 VIE', '-1 PETARD', '-1 PORTEE',
  '-1 PAS', 'MECHE LONGUE', '-1 VIE', 'MORT SUBITE', 'POUSSEE']
// Couleur de sens de chaque objet (nom de palette) : vert bonus, or, rouge malus, violet.
// NOTE 2026-11 : POUSSEE, un bonus, était en bleu glace ; F7 veut vert ou jaune ce qui est bon à prendre.
const ITEM_TONES = ['ink', 'good', 'good', 'good', 'band', 'band', 'bad', 'bad', 'bad', 'portal', 'bad', 'bad', 'good']
// Malus (pour le titre GOURMAND et l'IA).
const ITEM_BAD = [false, false, false, false, false, false, true, true, true, true, true, true, false]
// Tirage : a = 1..7 ; a ≤ 5 → objet a ; sinon b = 1..7 : (6,1..3) → 6..8, (7,1..3) → 9..11, b ∈ {4,5} → c = 1..5, b ∈ {6,7} → rien.
const DRAW_SIDES = 7
const DRAW_GOOD = 5
const DRAW_BAD_ROWS = 3
const DRAW_REROLL_MAX = 5
// Temps réel : « rien » devient POUSSEE une fois sur deux (§4.2).
const PUSH_DRAW_CHANCE = 0.5
// Couleurs de joueurs (SPEC §7) qu'un bonus vert ferait confondre (B5).
const GREEN_PLAYERS = ['#39ff14', '#00ff88']
// Couleurs passées aux effets du SDK (a.announce, a.popup, a.burst). NOTE 2026-11 : au 2026-11-28, le noyau ne lit
// def.palette que pour g ; un nom propre au jeu donné à un effet lève F5. Copie des valeurs de `palette` du contrat
// (qui doit rester littéral, F21), à tenir égale ; rulFxColor la lit.
const FX_HEX = { band: '#ffcf4a', good: '#4fd27a', bad: '#ff4d5e', portal: '#b48cff', ice: '#a9def5', ink: '#f4f1ff',
  fire: '#ff7a2f', stone: '#8a8fa8' }
// MORT SUBITE (objet 11) : l'échéance des pierres avance de 5 tours (Plateau) ou de 10 s (temps réel).
const DEATH_TURNS = 5
const DEATH_SECONDS_RT = 10

// ===== Arène qui se referme (§4.4, C1-051, C3-014 à C3-025) =====
// Plateau : D = round((floor(caisses0^0.6) + ceil(cols × rows / 2.5) + 10) × (perçant ? 1 : 1.2)).
const STONE_POW = 0.6
const STONE_AREA_DIV = 2.5
const STONE_BASE = 10
const STONE_SLOW = 1.2
// Plus de caisses : une fois, D = min(D, n + 1 + 10), le MATLAB testant au tour suivant (C1-063).
const STONE_LAST_CRATE = 10
// Temps réel : mort subite à 75 % du temps de manche (90 s), une pierre toutes les 0,35 s.
// NOTE 2026-11 : la manche durait 150 s, au-delà des 120 s qu'un match permet (P9) ; la mort subite reste à 90 s.
const RT_ROUND_SECONDS = 120
const RT_SUDDEN_RATIO = 0.75
const RT_STONE_SECONDS = 0.35
// Pierres ombrées (avenant A1) : les 3 prochaines au plus, chacune marquée 3 tours de joueur (Plateau) ou 3 intervalles
// de pierre, 1,05 s (temps réel), avant sa chute. rulStoneWarned donne aussi le délai de chaque ombre.
const STONE_WARN = 3
// Temps réel : MORT SUBITE est annoncée 3 s avant la première pierre.
const STONE_WARN_SECONDS = 3
// Temps réel : une pierre n'écrase qu'une case ombrée depuis 0,5 s au moins, sinon elle attend un intervalle (A1).
const STONE_MARK_MIN_SECONDS = 0.5
// Compte à rebours en gros chiffres (5 à 1) avant la mort subite (A1).
const STONE_COUNT_SECONDS = 5
// Cour en miroir (A4) : butin pas encore tiré (cartes d'Aventure), et durée de l'étincelle des caisses jumelles.
const LOOT_NONE = -1
const ECHO_SECONDS = 1

// ===== Rythme et animation (en secondes, converties en pas) =====
const WAVE_SECONDS = 0.3
const FLAME_SECONDS = 0.45
const REPEAT_SECONDS = 0.22
const SOOT_SECONDS = 1.6
const SPARK_SECONDS = 0.5
const ZOOM_SECONDS = 0.6
const STONE_FALL_SECONDS = 0.4
const DROP_SECONDS = 0.5
// Limiteur de sons commun (rulSfx, H2 : 8 par seconde au plus) : 7 sons du jeu dans une fenêtre d'une seconde, une
// place laissée au noyau ; une explosion peut prendre la place du plus ancien son si la fenêtre n'en a pas encore.
const SFX_WINDOW_MAX = 7
const SFX_WINDOW_STEPS = FPS
// Aventure : pas de pierres (échéance hors d'atteinte, nombre fini pour survivre à JSON).
const NO_DEADLINE = 1e9
// Bornes des tableaux de s (§11, 500 éléments au plus).
const MAX_BOMBS = 120
const MAX_FLAMES = 400
const MAX_FX = 80
const WAVE_GUARD = 64

// ===== Score affiché et classement (§4.5) =====
const PTS_CRATE = 1
const PTS_LIFE = 5
const PTS_SURVIVE = 25

// ===== Phases (§11.1) =====
const PH_STAKES = 'stakes'
const PH_PLAY = 'play'
const PH_RESOLVE = 'resolve'
const PH_BILAN = 'bilan'
const PH_OVER = 'over'
const PH_STAGE = 'stage'

// ===== Options (§3) =====
const THEMES = ['bois', 'brique', 'sable', 'marais', 'amethyste', 'lagon']
// Caisse et lattes par thème (crate, crate2 = 30 % plus sombre).
const THEME_CRATE = {
  bois: ['#c98a4b', '#8d6134'], brique: ['#c4553b', '#893b29'], sable: ['#d8a657', '#97743d'],
  marais: ['#7a8f3c', '#55642a'], amethyste: ['#8e5fc7', '#63438b'], lagon: ['#2fa8b5', '#21767f'],
}
// Terrains que « Terrain surprise » peut ajouter (T10) ; le perçant reste l'affaire de son option.
const SURPRISES = ['ice', 'passages', 'bars', 'traps', 'belts']
const SURPRISE_NAMES = { ice: 'SOL DE GLACE', passages: 'PASSAGES', bars: 'BARRES DE FER', traps: 'DALLES PIEGEES',
  belts: 'TAPIS ROULANTS' }

// ===== Cartes d'Aventure (lecture par terLoadMap) =====
// Légende d'une carte en texte : une ligne par rangée, ADV_COLS caractères. Les chiffres 1 à 4 marquent les départs.
// '.' sol, '#' pilier, 'x' caisse, '?' caisse au hasard (probabilité ADV_RANDOM_CRATE), '~' glace, 'o' passage,
// '^' dalle, '=' barre, 'E' sortie (sous une caisse si la case est aussi marquée par 'e'), 'e' caisse sur la sortie.
const ADV_RANDOM_CRATE = 0.5

// ===== Piliers de glace (C1-037 à C1-040), coordonnées du MATLAB : x de 1 à x1, y de 1 (bas) à y1 (haut) =====
// Une valeur v ≤ 0 se lit « taille + v » (0 = x1 ou y1, -1 = x1 - 1…). Au-delà de 11, la table de 11 sert.
// NOTE 2026-11 : les 5 × 5 du MATLAB sont écartés (DESIGN §12), leur table et sa borne de joueurs avec.
const ICE_BY_COLS = {
  7: [[4, 1], [4, 0], [3, -1], [5, 2]],
  9: [[5, -3], [4, 1], [6, 0], [3, -1], [7, 2]],
  11: [[4, 1], [8, 0], [3, -1], [5, -1], [9, 2], [7, 2], [5, -3], [7, -3], [5, -5]],
}
const ICE_BY_ROWS = {
  7: [[1, 4], [0, 4], [2, 3], [-1, 5]],
  9: [[-3, 5], [1, 6], [0, 4], [2, 3], [-1, 7]],
  11: [[1, 8], [0, 4], [2, 3], [-1, 9], [2, 5], [-1, 7], [-3, 5], [-3, 7], [-5, 5]],
}

// ===== Robots, titres, annonces : constantes partagées par plusieurs modules =====
const BOT_LEVELS = 5
const ANNOUNCE_GAP = 186
const AWARD_FALLBACK = 'BON PUBLIC'

// ===== Coup de grâce et duel (avenant A8) =====
// Le ralenti suit la manche jouée, vainqueur connu : il ne touche à aucune fenêtre de réaction (C11).
const SLOW_SECONDS = 1.2
// Pendant le ralenti, flammes, suie et étincelles n'avancent qu'un pas sur SLOW_RATE (gameUpdate).
const SLOW_RATE = 4
const SLOW_ZOOM = 1.35
const DUEL_NAMES_SECONDS = 2

// ===== Techniques nommées (avenant A10, tableau « Techniques à découvrir ») =====
// L'indice de chaque technique est sa place dans TECH_NAMES : le carnet (A17) et le défi (A14) le gardent, l'ordre ne
// doit donc plus changer. Noms de 16 caractères au plus (G1) ; CHAINE reçoit son compte à l'affichage (« CHAINE 4 »).
const TECH_CHAIN = 0
const TECH_RELAY = 1
const TECH_DOUBLE = 2
const TECH_TRIPLE = 3
const TECH_KICK = 4
const TECH_FAST = 5
const TECH_SYNC = 6
const TECH_BARS = 7
const TECH_TRAP = 8
const TECH_SLIDE = 9
const TECH_PORTAL = 10
const TECH_CANON = 11
const TECH_CATCH = 12
const TECH_CLOSE = 13
const TECH_CRUSH = 14
const TECH_LAST = 15
const TECH_REVENGE = 16
const TECH_REGICIDE = 17
const TECH_DELIVERY = 18
const TECH_NAMES = ['CHAINE', 'RELAIS', 'DOUBLE', 'TRIPLE', 'BUTEUR', 'MECHE ECLAIR', 'SYNCHRO', 'BARRES', 'PIEGE',
  'GLISSADE', 'PORTAIL', 'CANON', 'AMORTI', 'AU RAS', 'ECRASE', 'DERNIER MOT', 'VENGEANCE', 'REGICIDE', 'LIVRAISON']
// Points de style (p.stats.style), à part du score : ni classement, ni manches, ni survie (A10).
const TECH_STYLE = [1, 3, 2, 4, 2, 2, 4, 3, 4, 3, 4, 3, 2, 1, 3, 3, 3, 3, 4]
// CHAINE : il faut 3 de ses pétards dans la même chaîne ; +1 de style par pétard au-delà, 5 au plus.
const TECH_CHAIN_MIN = 3
const TECH_STYLE_MAX = 5
// MECHE ECLAIR en temps réel : le pétard touche moins de 1,4 s après sa pose. SYNCHRO : deux poses à 0,5 s d'écart au moins.
const TECH_FAST_RT = 1.4
const TECH_SYNC_GAP = 0.5
// Série de la manche (a.sfx('coin', k)) : 12 au plus, comme le palier du SDK.
const TECH_RUN_MAX = 12

// ===== Dalle-canon (avenant A12) =====
// La cible se montre 0,6 s avant la chute (E11, C11) ; 20 chutes en attente au plus (§11, tableaux bornés).
const DROP_WARN_SECONDS = 0.6
const MAX_DROPS = 20

// ===== Générateur d'étages du Puits (avenant A16, terGen* dans 10-terrain.js) =====
// Gabarits : la moitié gauche (colonnes 0 à 7 d'une grille de 15 × 11, la colonne 7 est l'axe) ; l'autre moitié se fait
// en miroir gauche-droite ou en symétrie centrale. '#' pilier, '.' sol.
const GEN_E = '........'
const GEN_O = '.#.#.#.#'
const GEN_W = '.......#'
const GEN_SHAPES = [
  [GEN_E, GEN_O, GEN_E, GEN_O, GEN_E, GEN_O, GEN_E, GEN_O, GEN_E, GEN_O, GEN_E],
  [GEN_E, GEN_O, GEN_E, GEN_O, '....#...', '.#.#....', '....#...', GEN_O, GEN_E, GEN_O, GEN_E],
  [GEN_E, GEN_O, GEN_E, '##.####.', GEN_E, GEN_O, GEN_E, '##.####.', GEN_E, GEN_O, GEN_E],
  [GEN_W, GEN_O, GEN_E, GEN_O, GEN_W, GEN_O, GEN_W, GEN_O, GEN_E, GEN_O, GEN_W],
  [GEN_E, GEN_O, GEN_E, '.#.#.##.', '.....#..', '.#.#....', '.....#..', '.#.#.##.', GEN_E, GEN_O, GEN_E],
  [GEN_E, '.##.##.#', '.#...#..', '...#...#', '.#.##.#.', '.#......', '.#.##.#.', '...#...#', '.#...#..', '.##.##.#',
    GEN_E],
]
// Départs sur un côté, par effectif : colonnes (côté haut ou bas) ou rangées (côté gauche ou droit). Impaires pour
// que l'abri en L tombe sur une case paire, hors des piliers du damier.
const GEN_LANES_COL = [[7], [5, 9], [3, 7, 11], [1, 5, 9, 13]]
const GEN_LANES_ROW = [[5], [3, 7], [1, 5, 9], [1, 3, 7, 9]]
// Menace (étape 5) : coût et étage d'arrivée de chaque genre (ordre de ADV_MONS), budget selon l'effectif.
const GEN_MON_COST = [1, 2, 2, 3, 3, 4]
const GEN_MON_FROM = [1, 3, 5, 7, 9, 12]
const GEN_TEAM_MULT = [1, 1.3, 1.6, 1.9]
const GEN_MON_MAX = 24
// Monstres du Puits plus vifs avec la profondeur : vitesse × (1 + min(GEN_SPEED_CAP, GEN_SPEED_STEP × étage)).
const GEN_SPEED_STEP = 0.01
const GEN_SPEED_CAP = 0.35
const GEN_TRIES = 8
const GEN_SAFE_DIST = 6
const GEN_AXIS_DIST = 5
const GEN_EXIT_DIST = 10
// Contrats et étage d'ouverture ; un étage de boss tous les PIT_BOSS_EVERY.
const GEN_GOALS = ['chase', 'relays', 'rubble']
const GEN_GOAL_FROM = [1, 3, 6]
const PIT_BOSS_EVERY = 10
const GEN_TERRAINS = ['ice', 'passages', 'bars', 'traps', 'pierce']
// Lettres de plus dans les cartes produites : fusée-relais et fusée jumelle (lues comme du sol par terLoadMap).
const GEN_RELAY = 'R'
const GEN_TWIN = 'T'

// ===== Le Puits (avenant A15) : descente sans fin en coop =====
// Mèche de l'étage : PIT_FUSE_START s à l'étage 1, une de moins par étage, PIT_FUSE_MIN au moins, PIT_FUSE_FLOOR
// avec MECHE COURTE ; puis la spirale de la mort subite (A1, A2) ferme l'étage.
const PIT_FUSE_START = 75
const PIT_FUSE_MIN = 40
const PIT_FUSE_FLOOR = 30
// Étage franchi : PIT_PTS_FLOOR, plus PIT_PTS_SEC par seconde de mèche restante, PIT_SPEED_CAP au plus.
const PIT_PTS_FLOOR = 100
const PIT_PTS_SEC = 2
const PIT_SPEED_CAP = 50
const PIT_TIER = 5
const PIT_RUBBLE_SECONDS = 4
// Paliers (P7). Effet au niveau k : lv[k - 1], puis le dernier plus step par niveau. fuse : secondes de mèche en
// moins ; bolt : Éclairs de plus par étage ; shell : coups d'une Carapace ; gobble : rechargement du Gobe-pétard en s ;
// trap : une caisse minée sur lv ; stray : secondes entre deux pierres errantes.
// NOTE 2026-11 : CAISSES PIEGEES et PIERRES ERRANTES dépassaient les 14 caractères d'a.announce.
const PIT_MUTS = [
  { key: 'fuse', name: 'MECHE COURTE', lv: [5], step: 5 },
  { key: 'bolt', name: 'ECLAIRS', lv: [1], step: 1 },
  { key: 'shell', name: 'CARAPACES', lv: [3], step: 1 },
  { key: 'gobble', name: 'GOBEURS', lv: [1.5, 1, 0.67, 0.6], step: 0 },
  { key: 'trap', name: 'CAISSES MINEES', lv: [8, 6, 4], step: 0 },
  { key: 'stray', name: 'PIERRES FOLLES', lv: [12, 9, 6], step: 0 },
  // A19 : belt, nombre de segments posés en miroir par terGenBelts (3 au plus) ; l'ordre revient tous les 35 étages.
  { key: 'belt', name: 'TAPIS', lv: [1, 2, 3], step: 0 },
]
// Caisse minée : butin LOOT_TRAP ; cassée, elle lâche un pétard sans poseur de mèche PIT_TRAP_FUSE s.
const LOOT_TRAP = -2
const PIT_TRAP_FUSE = 1.2

// ===== Largeur et hauteur (avenant A21) : impaires, 5 au moins ; Aventure et Puits gardent leurs cartes =====
const SIDE_MIN = 5
const ROWS_MAX = 11
const COLS_MAX_PLATEAU = 13
const COLS_MAX_ARCADE = 17

// ===== Tapis roulants (avenant A19) =====
// s.belt[i] : 0 sans tapis, 1 à 4 le sens (haut, droite, bas, gauche), dans cet ordre dans les cartes (BELT_LETTERS).
const BELT_DIRS = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]]
const BELT_LETTERS = 'A>v<'
// 1 à 3 segments de 3 à 7 cases et leurs images, sur un cinquième de la grille au plus : au-delà, c'est un manège.
const BELT_SEGS = 3
const BELT_SEG_MIN = 3
const BELT_SEG_MAX = 7
const BELT_AREA_DIV = 5
const BELT_TRIES = 150
// Temps réel : un objet immobile avance d'une case par BELT_STEP_SECONDS ; un marcheur, plus vite dans le sens, moins
// vite à contre-sens, jamais arrêté.
const BELT_STEP_SECONDS = 0.5
const BELT_BEAT = Math.round(BELT_STEP_SECONDS * FPS)
const BELT_SPEED_WITH = 1.5
const BELT_SPEED_AGAINST = 0.5
// Indice dans DIRS du sens de chaque code de s.belt (les pas des modes temps réel le demandent) ; en deçà de BELT_EPS
// case, un marcheur au bout du tapis est déjà au centre.
const BELT_TO_DIR = [-1, 3, 0, 2, 1]
const BELT_EPS = 0.001

// ===== Terrain (socle) : tailles, grille, départs, terrains, lecture des cartes d'Aventure =====
// Repère : colonne c de 0 à cols - 1 (gauche à droite), rangée r de 0 à rows - 1 (haut en bas). Le MATLAB comptait
// x de 1 à x1 et y de 1 (en bas) à y1 : c = x - 1, r = y1 - y (C1-017).

function terIdx(s, c, r) {
  return r * s.cols + c
}

function terIn(s, c, r) {
  return c >= 0 && r >= 0 && c < s.cols && r < s.rows
}

// Pilier fixe aux cases (paire, paire) en comptant de 1, soit (impaire, impaire) en comptant de 0 (C1-024).
function terIsPillarSpot(c, r) {
  return c % 2 === 1 && r % 2 === 1
}

// Joueur vivant (ni éliminé, ni fantôme) sur la case, ou -1.
function terPlayerAt(s, c, r) {
  for (let i = 0; i < s.pl.length; i++) {
    const p = s.pl[i]
    if (p && p.alive && !p.ghost && p.c === c && p.r === r) return i
  }
  return -1
}

// Case où l'on peut entrer : ni pilier, ni caisse, ni pierre, ni pétard, ni joueur vivant (C2-016, C2-098).
function terFree(s, c, r) {
  if (!terIn(s, c, r)) return false
  if (s.grid[terIdx(s, c, r)] !== CELL_FLOOR) return false
  if (rulBombAt(s, c, r) >= 0) return false
  return terPlayerAt(s, c, r) < 0
}

// Case entièrement libre : en plus, sans objet (chute d'un pétard de dalle, C2-046).
function terEmpty(s, c, r) {
  return terFree(s, c, r) && s.items[terIdx(s, c, r)] === IT_NONE
}

// Case entièrement libre la plus proche de (c, r), elle comprise, ou -1 (dalle-canon, avenant A12). Parcours en
// largeur dans l'ordre de DIRS, à travers toute case de la grille, borné à cols × rows : deux tables identiques
// donnent la même case, ce qui laisse la cible s'apprendre.
function terNearestEmpty(s, c, r) {
  const total = s.cols * s.rows
  if (!terIn(s, c, r)) return -1
  const seen = new Array(total).fill(false)
  const queue = [terIdx(s, c, r)]
  seen[queue[0]] = true
  for (let head = 0; head < queue.length && head < total; head++) {
    const i = queue[head]
    const ic = i % s.cols
    const ir = (i - ic) / s.cols
    if (terEmpty(s, ic, ir)) return i
    for (let d = 0; d < DIRS.length; d++) {
      const nc = ic + DIRS[d][0]
      const nr = ir + DIRS[d][1]
      if (!terIn(s, nc, nr) || seen[terIdx(s, nc, nr)]) continue
      seen[terIdx(s, nc, nr)] = true
      queue.push(terIdx(s, nc, nr))
    }
  }
  return -1
}

// [colonnes, lignes] selon le mode, les options Largeur et Hauteur (A21) et l'effectif (§4.1) ; cartes fixes en coop.
function terSize(s, a) {
  return rulCoop(s) ? [ADV_COLS, ADV_ROWS] : terSizeWH(s, a)
}

// [colonnes, lignes] selon Largeur et Hauteur (A21) ; auto suit AUTO_PLATEAU ou AUTO_ARCADE. Trop petite pour l'effectif,
// la grille prend la plus petite surface qui le loge, la plus large à égalité ; s.terGrown garde la demande, sinon null.
function terSizeWH(s, a) {
  const n = a.players.length
  const auto = s.v === 'arcade' ? AUTO_ARCADE : AUTO_PLATEAU
  let pick = auto[auto.length - 1]
  for (let i = auto.length - 1; i >= 0; i--) if (n <= auto[i][0]) pick = auto[i]
  const maxW = s.v === 'arcade' ? COLS_MAX_ARCADE : COLS_MAX_PLATEAU
  const odd = function (v, d, max) {
    const x = Math.floor(Number(v))
    return v === 'auto' || !(x > 0) ? Math.min(d, max) : a.clamp(x - 1 + x % 2, SIDE_MIN, max)
  }
  const w0 = odd(a.opt.largeur, pick[1], maxW)
  const h0 = odd(a.opt.hauteur, pick[2], ROWS_MAX)
  // NOTE 2026-11 (décision du propriétaire) : à 8, seul le carré de SQUARE_EIGHT met les huit départs en orbite des
  // huit symétries, donc exactement égaux ; toute autre demande est ajustée, et s.terAdjusted le fait dire à l'écran.
  s.terAdjusted = n === 8 && (w0 !== SQUARE_EIGHT || h0 !== SQUARE_EIGHT)
  if (n === 8) {
    s.terGrown = s.terAdjusted ? [w0, h0] : null
    return [SQUARE_EIGHT, SQUARE_EIGHT]
  }
  let best = terFits(s, a, n, w0, h0) ? [w0, h0] : null
  for (let w = maxW; w >= w0 && !(best && best[0] === w0 && best[1] === h0); w -= 2) {
    for (let h = h0; h <= ROWS_MAX; h += 2) {
      if ((!best || w * h < best[0] * best[1]) && terFits(s, a, n, w, h)) best = [w, h]
    }
  }
  if (!best) best = [maxW, ROWS_MAX]
  s.terGrown = best[0] !== w0 || best[1] !== h0 ? [w0, h0] : null
  return best
}

// Vrai si w × h loge n pétardiers : départs distincts, abris (terReserve) sans case commune. Les départs y sont ceux
// du calcul rapide (terSpawns), que terSpawns reprend si les plus justes ne laissent pas les abris disjoints.
function terFits(s, a, n, w, h) {
  const was = [s.cols, s.rows]
  s.cols = w
  s.rows = h
  const ok = terApart(s, terSpawns(s, a, n, true))
  s.cols = was[0]
  s.rows = was[1]
  return ok
}

// Vrai si les abris des départs n'ont aucune case commune.
function terApart(s, sp) {
  let sum = 0
  for (let k = 0; k < sp.length; k++) sum += terReserve(s, [sp[k]]).filter(Boolean).length
  return terReserve(s, sp).filter(Boolean).length === sum
}

// Les quatre passages, au milieu des bords, reliés deux à deux (C1-032, C2-037) : [c, r] dans l'ordre
// haut, bas, gauche, droite ; le portail opposé de k est k ^ 1.
function terPortals(s) {
  const mc = (s.cols - 1) / 2
  const mr = (s.rows - 1) / 2
  return [[mc, 0], [mc, s.rows - 1], [0, mr], [s.cols - 1, mr]]
}

// Portail opposé d'un passage (s.portals, rangés par paires k et k ^ 1), ou -1 ; le jeu teste ensuite si la sortie
// est libre (C2-037) : une sortie occupée laisse le marcheur sur place (C2-119).
function terPortalExit(s, c, r) {
  const list = s.portals
  for (let k = 0; k < list.length; k++) {
    if (list[k][0] === c && list[k][1] === r) {
      const o = list[k ^ 1]
      return o ? terIdx(s, o[0], o[1]) : -1
    }
  }
  return -1
}

// Case [c, r] d'indice k sur le pourtour, compté depuis (0, 0) dans le sens des aiguilles d'une montre : haut, droite,
// bas, gauche (avenant A3). Le pourtour a P = 2 × (W + H) cases ; k est pris modulo P.
function terRimCell(s, k) {
  const W = s.cols - 1
  const H = s.rows - 1
  const P = 2 * (W + H)
  const q = ((k % P) + P) % P
  if (q < W) return [q, 0]
  if (q < W + H) return [W, q - W]
  if (q < 2 * W + H) return [W - (q - W - H), H]
  return [0, H - (q - 2 * W - H)]
}

// Vrai si aucun des départs (indices du pourtour, glissés de `shift`) n'est à moins de `reach` cases d'un portail.
function terRimClear(s, at, shift, reach) {
  const gates = terPortals(s)
  return at.every(function (q) {
    const cell = terRimCell(s, q + shift)
    return gates.every(function (g) { return Math.abs(g[0] - cell[0]) + Math.abs(g[1] - cell[1]) > reach })
  })
}

// Départs (§4.1, A3) : à 2 et 4 joueurs, les coins (diagonale à deux, C1-020) ; à 8, une orbite du carré ; sinon,
// sur le pourtour, qui n'a jamais de pilier (W et H pairs), les plus justes (terRimSpread). `quick` garde le calcul
// d'avant, à pas égal et décalé d'un bloc, assez rapide pour les essais de taille de terFits.
// NOTE 2026-11 : coins puis milieux laissaient, à 3 sur 9 × 9, un départ à 8 cases de ses voisins, eux à 16 (B3).
// Avec les passages, les départs se tiennent à plus d'une case des portails, ou au moins pas dessus (7 × 7 à 3).
function terSpawns(s, a, n, quick) {
  const W = s.cols - 1
  const H = s.rows - 1
  if (n === 2) return [[0, 0], [W, H]]
  if (n === 4) return [[0, 0], [W, H], [W, 0], [0, H]]
  // Une orbite des huit symétries du carré, dans le sens horaire.
  if (n === 8 && W === H) return [[2, 0], [W - 2, 0], [W, 2], [W, H - 2], [W - 2, H], [2, H], [0, H - 2], [0, 2]]
  // La recherche coûte jusqu'à 110 ms (Arcade 17 × 11 à 7) : gardée par taille, les manches suivantes la relisent.
  const key = s.cols + 'x' + s.rows + 'n' + n + (s.terrain && s.terrain.passages ? 'p' : '')
  if (!quick && s.terMemo && s.terMemo[key]) return s.terMemo[key].map(function (p) { return p.slice() })
  const P = 2 * (W + H)
  const at = terRimSpread(s, n, P, quick)
  let shift = 0
  if (quick && s.terrain && s.terrain.passages) {
    for (let reach = 1, found = false; reach >= 0 && !found; reach--) {
      for (let t = 0; t < P && !found; t++) {
        if (terRimClear(s, at, t, reach)) { shift = t; found = true }
      }
    }
  }
  const cells = at.map(function (q) { return terRimCell(s, q + shift) })
  if (quick) return cells
  const out = terApart(s, cells) ? cells : terSpawns(s, a, n, true)
  s.terMemo = s.terMemo || {}
  s.terMemo[key] = out.map(function (p) { return p.slice() })
  // I1 : une manche d'Arcade peut tirer ou retirer les passages (surprise) ; l'autre variante se calcule tout de suite,
  // à l'init, pour qu'aucune image de manche ne refasse la recherche.
  const other = s.cols + 'x' + s.rows + 'n' + n + (s.terrain && s.terrain.passages ? '' : 'p')
  if (s.terrain && !s.terMemo[other]) {
    s.terrain.passages = !s.terrain.passages
    terSpawns(s, a, n)
    s.terrain.passages = !s.terrain.passages
  }
  return out
}

// Places de départ (A3, décision du propriétaire du 2026-11-28) : seat[id] est l'indice dans s.spawns de la place de
// id. Les id se suivent dans le sens horaire autour de la cour (terSpawns rend ses départs dans cet ordre, sauf à 4),
// à partir de la place `off`. Le Plateau tire `off` une fois par a.randInt (mêmes chances pour chacun à chaque place) ;
// l'Arcade l'avance d'un cran à chaque manche, si bien qu'à 3, 5, 6 et 7 chacun passe par chaque place.
function terSeats(s, n, off) {
  const ring = n === 4 ? [0, 2, 1, 3] : []
  for (let k = ring.length; k < n; k++) ring.push(k)
  const out = []
  for (let id = 0; id < n; id++) out.push(ring[((id + off) % n + n) % n])
  return out
}

// Indices sur le pourtour des n départs (3, 5, 6 ou 7 : 2, 4 et 8 ont leurs places exactes dans terSpawns).
// NOTE 2026-11 (décision du propriétaire du 2026-11-28) : à ces effectifs, aucune disposition n'est exactement égale
// (une orbite de la cour compte 1, 2, 4 ou 8 cases) ; le salon propose des robots pour atteindre 4 ou 8. Sans eux,
// on essaie tous les pas de step − 1 à step + 1 depuis chaque décalage, on garde le jeu de parts le plus serré, puis
// on ajuste départ par départ ; les places tournent en Arcade et sont tirées au Plateau (terSeats).
// Écarts restants (parts de territoire, sans passages) : DESIGN §12.
function terRimSpread(s, n, P, quick) {
  const at = []
  for (let k = 0; k < n; k++) at.push(Math.round(k * P / n))
  // Cartes de distance gardées le temps de l'appel : sans elles, chaque essai refaisait n parcours.
  const memo = {}
  const spreadOf = function (list) {
    const w = terRimShares(s, list.map(function (q) { return terRimCell(s, q) }), memo)
    let lo = w[0]
    let hi = w[0]
    for (let k = 1; k < w.length; k++) { lo = Math.min(lo, w[k]); hi = Math.max(hi, w[k]) }
    return hi - lo
  }
  const step = Math.floor(P / n)
  // Rang d'un jeu de départs face aux passages : 2 à plus d'une case de chaque portail, 1 hors d'eux, 0 dessus.
  const pass = !quick && s.terrain && s.terrain.passages
  const clear = function (list) { return !pass ? 2 : terRimClear(s, list, 0, 1) ? 2 : terRimClear(s, list, 0, 0) ? 1 : 0 }
  // Un jeu dont deux abris se touchent n'est jamais gardé (terFits a vérifié la taille sur le calcul rapide).
  const apart = function (list) { return terApart(s, list.map(function (q) { return terRimCell(s, q) })) }
  const trial = at.slice()
  let spread = s.cols * s.rows
  let rank = -1
  const keep = function () {
    const r = clear(trial)
    const sp = r < rank ? spread : spreadOf(trial)
    if (r < rank || (r === rank && sp >= spread - 1e-9) || !apart(trial)) return
    rank = r
    spread = sp
    for (let j = 0; j < n; j++) at[j] = trial[j]
  }
  const walk = function (k) {
    if (k === n) {
      const last = trial[0] + P - trial[n - 1]
      if (last >= step - 1 && last <= step + 2) keep()
      return
    }
    for (let g = step - 1; g <= step + 1; g++) { trial[k] = trial[k - 1] + g; walk(k + 1) }
  }
  for (let t = 0; t < Math.ceil(P / n); t++) {
    trial[0] = t
    if (!quick) walk(1)
    else {
      for (let k = 1; k < n; k++) trial[k] = Math.round(k * P / n) + t
      keep()
    }
  }
  // Ajustement ensuite, tant que l'écart baisse : un départ glisse de 1 à SPAWN_MOVE cases, sans venir à moins de
  // SPAWN_GAP_SLACK cases du pas égal de ses voisins sur le pourtour.
  const gap = step - SPAWN_GAP_SLACK
  for (let pass = 0; pass < 4 * n && !quick; pass++) {
    let moved = false
    for (let k = 0; k < n; k++) {
      for (let dq = -SPAWN_MOVE; dq <= SPAWN_MOVE; dq++) {
        if (dq === 0) continue
        const q = at[k] + dq
        const prev = at[(k + n - 1) % n] - (k === 0 ? P : 0)
        const next = at[(k + 1) % n] + (k === n - 1 ? P : 0)
        if (q - prev < gap || next - q < gap) continue
        const old = at[k]
        at[k] = q
        const sp = spreadOf(at)
        if (sp < spread - 1e-9 && clear(at) >= rank && apart(at)) { spread = sp; moved = true } else at[k] = old
      }
    }
    if (!moved) break
  }
  return at
}

// Territoire de chaque départ : les cases (piliers fixes exceptés, caisses comprises) plus proches de lui que des
// autres en pas de grille, une égalité partagée. Sans hasard : terSpawns s'en sert pour équilibrer (A3).
// memo (facultatif) garde la carte de distance de chaque case de départ déjà vue.
function terRimShares(s, cells, memo) {
  const C = s.cols
  const R = s.rows
  const N = C * R
  // Parcours écrit à la main (terIn, terIdx et terIsPillarSpot en ligne) : appelé des centaines de fois par terSpawns.
  const D = cells.map(function (cell) {
    const from = cell[1] * C + cell[0]
    if (memo && memo[from]) return memo[from]
    const d = new Array(N).fill(-1)
    const q = [from]
    d[from] = 0
    for (let h = 0; h < q.length && h < N; h++) {
      const c = q[h] % C
      const r = (q[h] - c) / C
      for (let j = 0; j < 4; j++) {
        const nc = c + DIRS[j][0]
        const nr = r + DIRS[j][1]
        const ni = nr * C + nc
        if (nc < 0 || nr < 0 || nc >= C || nr >= R || (nc % 2 === 1 && nr % 2 === 1) || d[ni] >= 0) continue
        d[ni] = d[q[h]] + 1
        q.push(ni)
      }
    }
    if (memo) memo[from] = d
    return d
  })
  const out = new Array(cells.length).fill(0)
  for (let i = 0; i < N; i++) {
    let best = N
    let who = 0
    for (let k = 0; k < D.length; k++) {
      const v = D[k][i]
      if (v < 0 || v > best) continue
      if (v < best) { best = v; who = 1 } else who++
    }
    if (who > 0) for (let k = 0; k < D.length; k++) if (D[k][i] === best) out[k] += 1 / who
  }
  return out
}

// Sens d'un départ du pourtour vers le milieu de son côté (un coin suit sa rangée), ou null hors du pourtour.
// NOTE 2026-11 (B3) : le sens du parcours horaire envoyait l'abri de (0, 0) le long de la rangée et celui de (W, 0)
// le long de la colonne ; à 4, deux coins gagnaient ainsi une caisse ou un +1 VIE (Arcade 13 × 9, graine 4 : 2,5
// vies contre 1,5). Vers le milieu, les abris de départs images l'un de l'autre sont images l'un de l'autre.
function terRimToward(s, c, r) {
  const W = s.cols - 1
  const H = s.rows - 1
  if (r === 0 || r === H) return [c * 2 < W ? 1 : -1, 0]
  if (c === 0 || c === W) return [0, r * 2 < H ? 1 : -1]
  return null
}

// Abri vide des départs (C1-021, A3) : le départ et deux voisines en L. Coude au départ si sa voisine intérieure est
// libre (coin, case paire), sinon sur la case suivante vers le milieu du côté. En temps réel, une case de plus
// prolonge le L (neon-boum.js : sans elle, un pétard posé au départ laissait parfois sans issue). Identique à une
// symétrie près à 2, 4 et 8 ; à 3, 5, 6 et 7, un départ sur une case impaire du pourtour a son coude une case plus
// loin (premier pétard sûr en 2 coups au Plateau, 3 ailleurs), ce que les places compensent (terSeats).
// NOTE 2026-11 : un coin gardait une case de moins qu'un milieu de côté (B3) ; hors du pourtour (carte d'Aventure
// sans départ lisible), toutes les voisines restent libres.
function terReserve(s, spawns) {
  const keep = new Array(s.cols * s.rows).fill(false)
  const mark = function (c, r) {
    if (terIn(s, c, r) && !terIsPillarSpot(c, r)) keep[terIdx(s, c, r)] = true
  }
  const live = s.v !== 'plateau'
  for (let k = 0; k < spawns.length; k++) {
    const c = spawns[k][0]
    const r = spawns[k][1]
    keep[terIdx(s, c, r)] = true
    const d = terRimToward(s, c, r)
    if (!d) {
      for (let j = 0; j < DIRS.length; j++) mark(c + DIRS[j][0], r + DIRS[j][1])
      continue
    }
    // Vers l'intérieur, perpendiculaire au côté suivi.
    const nc = d[0] !== 0 ? 0 : (c === 0 ? 1 : -1)
    const nr = d[0] !== 0 ? (r === 0 ? 1 : -1) : 0
    mark(c + d[0], r + d[1])
    if (!terIsPillarSpot(c + nc, r + nr)) {
      mark(c + nc, r + nr)
      if (live) mark(c + 2 * d[0], r + 2 * d[1])
    } else {
      mark(c + d[0] + nc, r + d[1] + nr)
      if (live) mark(c + d[0] + 2 * nc, r + d[1] + 2 * nr)
    }
  }
  return keep
}

// Tout le sol glisse quand la glace est en jeu (C2-041) ; en Aventure, seules les cases de glace de la carte.
function terIce(s, c, r) {
  // A19 : un tapis n'est jamais de la glace, même quand tout le sol glisse ; une glissade s'y arrête.
  if (s.belt && s.belt[terIdx(s, c, r)] > 0) return false
  return s.terrain.ice || s.floor[terIdx(s, c, r)] === FLOOR_ICE
}

// Piliers de glace (C1-037 à C1-040) en cases [c, r] ; jamais sur un départ, ses abords ni un passage.
// NOTE 2026-11 : la glace du MATLAB effaçait les quatre passages d'un 7 × 7 (C1-041) ; ici le pilier de glace saute.
// Ses tables, dissymétriques, collaient à gauche au-delà de 11 colonnes (à 8 en 17 × 11, 15 cases proches pour un
// départ, 10 pour son symétrique, B3) : chaque pilier reçoit son demi-tour (et ses deux miroirs à 4 joueurs),
// les x positifs de la table de 11 comptés depuis le centre ; la parité évite les piliers fixes.
function terIcePillars(s, n) {
  const X1 = s.cols
  const Y1 = s.rows
  // A21 : sur 5 de large ou de haut, un pilier de glace fermerait l'une des trois allées (C1-047) ; aucun.
  if (Math.min(X1, Y1) < 7) return []
  let list = []
  if (ICE_BY_COLS[Math.min(X1, 11)]) list = list.concat(ICE_BY_COLS[Math.min(X1, 11)])
  const fromCols = list.length
  if (Y1 >= 7 && ICE_BY_ROWS[Math.min(Y1, 11)]) list = list.concat(ICE_BY_ROWS[Math.min(Y1, 11)])
  // Décalage pair : la parité des colonnes, donc l'écart aux piliers fixes, ne change pas.
  const shift = X1 > 11 ? 2 * Math.round((X1 - 11) / 4) : 0
  const seen = []
  const out = []
  const add = function (c, r) {
    if (!terIn(s, c, r) || seen.indexOf(terIdx(s, c, r)) >= 0) return
    seen.push(terIdx(s, c, r))
    out.push([c, r])
  }
  for (let i = 0; i < list.length; i++) {
    const x = list[i][0] > 0 ? list[i][0] + (i < fromCols ? shift : 0) : X1 + list[i][0]
    const y = list[i][1] > 0 ? list[i][1] : Y1 + list[i][1]
    if (x === 5 && y === 2 && X1 >= 9 && Y1 <= 7) continue
    if (x === 2 && y === Y1 - 4 && X1 <= 7 && Y1 >= 9) continue
    const c = x - 1
    const r = Y1 - y
    add(c, r)
    add(X1 - 1 - c, Y1 - 1 - r)
    // NOTE 2026-11 : à 4 sur un rectangle, le demi-tour seul laissait à (0, 0) et (W, H) 4 cases de territoire de
    // moins qu'aux deux autres coins ; les deux miroirs rendent les quatre coins pareils, carré compris. X1 - 1 et
    // Y1 - 1 sont pairs : un miroir garde la parité et ne tombe jamais sur un pilier fixe.
    if (n === 4 || n === 8) {
      add(X1 - 1 - c, r)
      add(c, Y1 - 1 - r)
    }
  }
  // À 8 sur le carré, chaque pilier a aussi son image par la diagonale (terOrbit) ; elle garde la parité.
  if (n === 8 && X1 === Y1) for (let k = out.length - 1; k >= 0; k--) add(out[k][1], out[k][0])
  return out
}

// Anneau de rang k (0 = bord) : vrai si la case est sur son pourtour.
function terOnRing(s, c, r, k) {
  const inside = c >= k && r >= k && c <= s.cols - 1 - k && r <= s.rows - 1 - k
  return inside && (c === k || r === k || c === s.cols - 1 - k || r === s.rows - 1 - k)
}

// Grille neuve, vide, aux dimensions de s.cols × s.rows.
function terClear(s) {
  const n = s.cols * s.rows
  s.grid = new Array(n).fill(CELL_FLOOR)
  s.floor = new Array(n).fill(FLOOR_PLAIN)
  s.items = new Array(n).fill(IT_NONE)
  // Butin des caisses (avenant A4) : LOOT_NONE tant qu'il n'est pas tiré, ce qui reste le cas des cartes d'Aventure.
  s.loot = new Array(n).fill(LOOT_NONE)
  s.belt = new Array(n).fill(0)
  s.portals = []
  s.exit = -1
}

// Génération d'une partie ou d'une manche (C1-023, priorités) : départ, pilier (fixe ou de glace), passage, dalle,
// vide (abords d'un départ ou tirage), sinon caisse avec la probabilité caisses / 5 (C1-026), tirée par a.rand() une
// fois par orbite de la cour en miroir, butin compris (avenant A4).
function terBuild(s, a) {
  const size = terSize(s, a)
  s.cols = size[0]
  s.rows = size[1]
  terClear(s)
  const n = a.players.length
  s.spawns = terSpawns(s, a, n)
  const keep = terReserve(s, s.spawns)
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) if (terIsPillarSpot(c, r)) s.grid[terIdx(s, c, r)] = CELL_PILLAR
  }
  if (s.terrain.passages) {
    s.portals = terPortals(s)
    for (let k = 0; k < s.portals.length; k++) {
      const i = terIdx(s, s.portals[k][0], s.portals[k][1])
      s.floor[i] = FLOOR_PASSAGE
      keep[i] = true
    }
  }
  if (s.terrain.ice) {
    for (let i = 0; i < s.floor.length; i++) if (s.floor[i] === FLOOR_PLAIN) s.floor[i] = FLOOR_ICE
    const extra = terIcePillars(s, n)
    for (let k = 0; k < extra.length; k++) {
      const i = terIdx(s, extra[k][0], extra[k][1])
      if (!keep[i] && s.floor[i] !== FLOOR_PASSAGE) s.grid[i] = CELL_PILLAR
    }
  }
  // NOTE 2026-11 (A19) : les tapis passent avant les couronnes de dalles et de barres ; posés après, ils n'avaient
  // aucune place au Plateau à 4 une partie sur deux quand la surprise tirait l'une d'elles. Leur pose en miroir laisse
  // dans les couronnes des trous symétriques (A4).
  if (s.terrain.belts) terBelts(s, a, keep)
  // A19 : un tapis tiré en surprise sans place cède le tirage à un autre terrain, que gameInit et arcRound annoncent.
  if (s.surprise === 'belts' && !s.terrain.belts) {
    const left = SURPRISES.filter(function (k) { return k !== 'belts' && !s.terrain[k] })
    if (left.length > 0) {
      s.surprise = left[a.randInt(0, left.length - 1)]
      s.terrain[s.surprise] = true
      terBuild(s, a)
      return
    }
    s.surprise = ''
  }
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const i = terIdx(s, c, r)
      if (s.grid[i] !== CELL_FLOOR) continue
      // Dalles sur la deuxième couronne, jamais sous une caisse ni aux abords d'un départ (C1-034 à C1-036).
      if (s.terrain.traps && terOnRing(s, c, r, 1) && !keep[i] && s.floor[i] !== FLOOR_PASSAGE) {
        s.floor[i] = FLOOR_TRAP
        keep[i] = true
      }
      // Barres sur la troisième couronne, caisses permises dessus (C1-045, C1-046, C2-069).
      if (s.terrain.bars && (s.cols > 5 || s.rows > 5) && terOnRing(s, c, r, 2) && s.floor[i] !== FLOOR_TRAP &&
        !(s.belt[i] > 0)) {
        s.floor[i] = FLOOR_BAR
      }
    }
  }
  terFillCrates(s, a, keep, a.opt.caisses / CRATE_STEPS)
  terFillLoot(s, a)
}

// Images d'une case par les deux miroirs de la cour (c ↔ W − c, r ↔ H − r), qui sont aussi ceux de la grille de
// piliers : 1, 2 ou 4 indices sans doublon, la case elle-même en tête. À 2 joueurs, les départs sont sur une
// diagonale : le demi-tour suffit (avenant A4). À 8 sur le carré, les diagonales s'y ajoutent : jusqu'à 8 images.
function terOrbit(s, c, r) {
  const W = s.cols - 1
  const H = s.rows - 1
  const quad = s.spawns.length === 2 ? [[c, r], [W - c, H - r]] : [[c, r], [W - c, r], [c, H - r], [W - c, H - r]]
  const pairs = s.spawns.length === 8 && W === H ? quad.concat(quad.map(function (p) { return [p[1], p[0]] })) : quad
  const out = []
  for (let k = 0; k < pairs.length; k++) {
    const i = terIdx(s, pairs[k][0], pairs[k][1])
    if (out.indexOf(i) < 0) out.push(i)
  }
  return out
}

// Caisses en miroir (avenant A4) : un seul tirage par orbite, fait sur sa première case, et la caisse se pose sur
// chaque image encore libre (sol nu, hors cases gardées, dalles, passages et sortie) ; compte s.crates0 (C1-044).
// NOTE 2026-11 : tirées case par case, un quartier pouvait sortir plein et un autre vide (E9, E10). Les abris des
// départs, qui ne sont pas en miroir à 3, 5, 6 et 7 joueurs, restent vides sans vider leurs images.
function terFillCrates(s, a, keep, chance) {
  const open = function (i) {
    return s.grid[i] === CELL_FLOOR && !keep[i] && s.floor[i] !== FLOOR_TRAP && s.floor[i] !== FLOOR_PASSAGE &&
      s.floor[i] !== FLOOR_EXIT
  }
  for (let i = 0; i < s.grid.length; i++) {
    const c = i % s.cols
    const orbit = terOrbit(s, c, (i - c) / s.cols)
    if (orbit.some(function (j) { return j < i })) continue
    const spots = orbit.filter(open)
    if (spots.length === 0 || a.rand() >= chance) continue
    for (let k = 0; k < spots.length; k++) s.grid[spots[k]] = CELL_CRATE
  }
  let count = 0
  for (let i = 0; i < s.grid.length; i++) if (s.grid[i] === CELL_CRATE) count++
  s.crates0 = count
}

// Butin tiré à la génération (avenant A4), exactement par le tirage du MATLAB (rulDrawItem, C2-073), une fois par
// orbite, et recopié sur les caisses jumelles : les probabilités ne changent pas, seule la place de l'objet devient
// la même pour tous. Les robots ne lisent jamais s.loot (N9). Puits (A15) : orbites de la symétrie `sym` de l'étage
// (terGenFloor), et une orbite sur `trap` minée (CAISSES MINEES, 0 sans ce palier), que l'écran montre dès le départ.
function terFillLoot(s, a, sym, trap) {
  s.loot = new Array(s.grid.length).fill(LOOT_NONE)
  for (let i = 0; i < s.grid.length; i++) {
    if (s.grid[i] !== CELL_CRATE) continue
    const c = i % s.cols
    const orbit = sym === 0 || sym === 1 ? [i, terGenImage(i, sym)] : terOrbit(s, c, (i - c) / s.cols)
    if (orbit.some(function (j) { return j < i && s.grid[j] === CELL_CRATE })) continue
    const it = trap > 0 && a.rand() < 1 / trap ? LOOT_TRAP : rulDrawItem(s, a)
    for (let k = 0; k < orbit.length; k++) if (s.grid[orbit[k]] === CELL_CRATE) s.loot[orbit[k]] = it
  }
}

// ===== Tapis roulants (avenant A19) =====
// Sens [dc, dr] du tapis de la case, ou null.
function terBeltDir(s, c, r) {
  const k = terIn(s, c, r) && s.belt ? s.belt[terIdx(s, c, r)] : 0
  return k > 0 ? BELT_DIRS[k] : null
}

// Segment au hasard dans la part de la symétrie, box = [longueur à plat, debout, lignes debout, à plat] : il ne court
// jamais à travers un axe. Sur une ligne paire (sans pilier fixe), cases dans le sens de la marche ; [] si trop étroit.
function terBeltDraw(a, cols, box) {
  const flat = a.rand() < 0.5
  const span = box[flat ? 0 : 1]
  if (span < BELT_SEG_MIN) return []
  const len = Math.min(span, a.randInt(BELT_SEG_MIN, BELT_SEG_MAX))
  const line = 2 * a.randInt(0, (box[flat ? 3 : 2] - 1) >> 1)
  const from = a.randInt(0, span - len)
  const back = a.rand() < 0.5
  const out = []
  for (let k = 0; k < len; k++) {
    const u = from + (back ? len - 1 - k : k)
    out.push(flat ? line * cols + u : u * cols + line)
  }
  return out
}

// Un segment et ses images : [[case, sens]…], ou null si une case n'est pas libre (ok), si un bout finit à moins de
// 2 cases d'un départ ou si un départ est droit devant son bout (aucun tapis ne pousse vers un départ : un pétard
// porté jusqu'au bout l'atteindrait). Le sens se lit sur les deux premières cases de chaque image, si bien qu'un
// miroir retourne la flèche ; sur un axe, le segment est sa propre image.
function terBeltGroup(seg, imgs, ok, spawns, cols) {
  const out = []
  const used = []
  const gap = function (i, j) { return Math.abs(i % cols - j % cols) + Math.abs(Math.floor(i / cols) - Math.floor(j / cols)) }
  for (let t = 0; t < imgs.length && seg.length >= BELT_SEG_MIN; t++) {
    const cells = seg.map(imgs[t])
    const end = cells[cells.length - 1]
    const d = gap(cells[0], cells[1]) === 1 ? cells[1] - cells[0] : 0
    const sense = d === -cols ? 1 : d === 1 ? 2 : d === cols ? 3 : d === -1 ? 4 : 0
    const ahead = function (q) {
      const dc = q % cols - end % cols
      const dr = Math.floor(q / cols) - Math.floor(end / cols)
      return d === 1 || d === -1 ? dr === 0 && dc * d > 0 : dc === 0 && dr * d > 0
    }
    if (!sense || spawns.some(function (q) { return gap(q, end) < 2 || ahead(q) })) return null
    for (let k = 0; k < cells.length; k++) {
      const u = used.indexOf(cells[k])
      if (u >= 0 && out[u][1] === sense) continue
      if (u >= 0 || !ok(cells[k])) return null
      used.push(cells[k])
      out.push([cells[k], sense])
    }
  }
  return out.length > 0 ? out : null
}

// Tapis de la cour, avant les caisses : segments et images par les miroirs de terOrbit (A4), sur sol nu ou glace hors
// des cases gardées, jamais collés à un autre tapis ; la case devient sol nu et gardée. Sans place (grille trop
// petite pour les abris, ou glace, passages et départs partout), le terrain s'éteint ; tiré par la surprise, il cède
// le tirage à un autre (terBuild).
function terBelts(s, a, keep) {
  const W = (s.cols - 1) / 2
  const H = (s.rows - 1) / 2
  const four = s.spawns.length !== 2
  // À 8 sur le carré, les images 4 à 7 passent par la diagonale, comme terOrbit.
  const eight = s.spawns.length === 8 && W === H
  const imgs = (eight ? [0, 1, 2, 3, 4, 5, 6, 7] : four ? [0, 1, 2, 3] : [0, 3]).map(function (t) {
    return function (i) {
      const c0 = i % s.cols
      const r0 = (i - c0) / s.cols
      const c = t > 3 ? r0 : c0
      const r = t > 3 ? c0 : r0
      return terIdx(s, t % 2 ? 2 * W - c : c, t % 4 > 1 ? 2 * H - r : r)
    }
  })
  const ok = function (i) {
    const c = i % s.cols
    const r = (i - c) / s.cols
    if (keep[i] || s.grid[i] !== CELL_FLOOR || (s.floor[i] !== FLOOR_PLAIN && s.floor[i] !== FLOOR_ICE)) return false
    return DIRS.every(function (d) { return !terBeltDir(s, c + d[0], r + d[1]) })
  }
  const spawns = s.spawns.map(function (p) { return terIdx(s, p[0], p[1]) })
  const want = a.randInt(1, BELT_SEGS)
  let room = Math.max(BELT_SEG_MIN * imgs.length, Math.floor(s.cols * s.rows / BELT_AREA_DIV))
  for (let t = 0, got = 0; t < BELT_TRIES && got < want; t++) {
    const g = terBeltGroup(terBeltDraw(a, s.cols, four ? [W, H, W + 1, H + 1] : [s.cols, H, s.cols, H]), imgs, ok, spawns, s.cols)
    if (!g || g.length > room) continue
    room -= g.length
    got++
    for (let k = 0; k < g.length; k++) { s.belt[g[k][0]] = g[k][1]; s.floor[g[k][0]] = FLOOR_PLAIN; keep[g[k][0]] = true }
  }
  if (!s.belt.some(function (k) { return k > 0 })) s.terrain.belts = false
}

// Lecture d'une carte d'Aventure en texte (légende dans 00-tete.js). Rend true si la carte a pu être lue ; une carte
// sans départ reprend les coins. Les caisses « ? » sont tirées par a.rand(), les passages « o » se lisent par paires
// dans l'ordre de lecture.
function terLoadMap(s, a, rows) {
  if (!Array.isArray(rows) || rows.length < 3 || typeof rows[0] !== 'string') return false
  s.rows = Math.min(rows.length, ADV_ROWS)
  s.cols = Math.min(rows[0].length, ADV_COLS)
  if (s.cols < 3 || s.cols * s.rows > GRID_MAX_CELLS) return false
  terClear(s)
  const starts = []
  for (let r = 0; r < s.rows; r++) {
    const line = typeof rows[r] === 'string' ? rows[r] : ''
    for (let c = 0; c < s.cols; c++) {
      const ch = c < line.length ? line.charAt(c) : '.'
      const i = terIdx(s, c, r)
      const digit = '1234'.indexOf(ch)
      if (digit >= 0) starts.push([digit, c, r])
      else if (ch === '#') s.grid[i] = CELL_PILLAR
      else if (ch === 'x') s.grid[i] = CELL_CRATE
      else if (ch === '?') { if (a.rand() < ADV_RANDOM_CRATE) s.grid[i] = CELL_CRATE }
      else if (ch === '~') s.floor[i] = FLOOR_ICE
      else if (ch === 'o') { s.floor[i] = FLOOR_PASSAGE; s.portals.push([c, r]) }
      else if (ch === '^') s.floor[i] = FLOOR_TRAP
      else if (ch === '=') s.floor[i] = FLOOR_BAR
      else if (ch === 'E' || ch === 'e') { s.floor[i] = FLOOR_EXIT; s.exit = i; if (ch === 'e') s.grid[i] = CELL_CRATE }
      else if (BELT_LETTERS.indexOf(ch) >= 0) s.belt[i] = BELT_LETTERS.indexOf(ch) + 1
    }
  }
  if (s.portals.length % 2 === 1) s.portals.pop()
  starts.sort(function (p, q) { return p[0] - q[0] })
  s.spawns = starts.length > 0 ? starts.map(function (p) { return [p[1], p[2]] }) : terSpawns(s, a, a.players.length)
  // Moins de départs que de joueurs : les suivants reprennent les premiers départs (coop, on part ensemble).
  const base = s.spawns.length
  for (let k = base; k < a.players.length; k++) s.spawns.push(s.spawns[k % base].slice())
  let count = 0
  for (let i = 0; i < s.grid.length; i++) if (s.grid[i] === CELL_CRATE) count++
  s.crates0 = count
  return true
}

// Placement de la grille à l'écran, seule source pour update (popups, a.burst) et pour draw : coin haut gauche (x, y)
// de la case (0, 0), côté d'une case `cell` (fractionnaire en rendu plat), taille totale. Le liseré de pierre
// (LAYOUT_RIM) entoure la grille ; au Plateau, les panneaux des joueurs occupent les côtés.
function terLayout(s, a) {
  const side = s.v === 'plateau' ? LAYOUT_SIDE_PLATEAU : LAYOUT_SIDE
  const pad = LAYOUT_MARGIN + LAYOUT_RIM
  const availW = a.W - 2 * side - 2 * pad
  const band = rulCoop(s) ? 0 : LAYOUT_TOP_BAND
  const availH = a.H - a.top - band - 2 * pad
  const cell = Math.max(1, Math.min(availW / Math.max(1, s.cols), availH / Math.max(1, s.rows)))
  const w = cell * s.cols
  const h = cell * s.rows
  return { x: (a.W - w) / 2, y: a.top + band + (a.H - a.top - band - h) / 2, cell: cell, w: w, h: h, rim: LAYOUT_RIM,
    band: band }
}

// Centre d'une case à l'écran (c et r peuvent être fractionnaires en temps réel).
function terCellX(L, c) {
  return L.x + (c + 0.5) * L.cell
}

function terCellY(L, r) {
  return L.y + (r + 0.5) * L.cell
}

// Terrains d'une partie (Plateau) ou d'une manche (Arcade, à rappeler à chaque manche) : les options, plus, avec
// « Terrain surprise », une variante tirée par a.rand() parmi celles qui ne sont pas déjà en jeu (T10). Rend la clé
// tirée ('' sinon), que le jeu annonce au départ. En coop, le niveau ou l'étage fixe les terrains : rien n'est tiré ici.
function terPickTerrain(s, a) {
  const o = a.opt
  if (rulCoop(s)) {
    s.terrain = { ice: false, passages: false, bars: false, traps: false, pierce: false }
    s.surprise = ''
    return ''
  }
  s.terrain = { ice: o.glace === true, passages: o.passages === true, bars: o.barres === true, traps: o.dalles === true,
    pierce: o.traverse === true }
  s.terrain.belts = o.tapis === true
  s.surprise = ''
  if (o.surprise !== true) return ''
  const left = SURPRISES.filter(function (k) { return !s.terrain[k] })
  if (left.length === 0) return ''
  s.surprise = left[a.randInt(0, left.length - 1)]
  s.terrain[s.surprise] = true
  return s.surprise
}

// ===== Générateur d'étages du Puits (avenant A16) =====
// Un étage est une carte en texte (légende des cartes d'Aventure, plus GEN_RELAY et GEN_TWIN), lue par terLoadMap et
// advSpawnFromMap comme un niveau écrit. Hasard par a.rand, a.randInt et a.shuffle : même graine, même étage.

// Image d'une case : miroir gauche-droite (sym 0) ou demi-tour (sym 1).
function terGenImage(i, sym) {
  const c = i % ADV_COLS
  const r = (i - c) / ADV_COLS
  return (sym === 0 ? r : ADV_ROWS - 1 - r) * ADV_COLS + ADV_COLS - 1 - c
}

// Voisine de la case i dans la direction d, ou -1.
function terGenStep(i, d) {
  const c = i % ADV_COLS + DIRS[d][0]
  const r = Math.floor(i / ADV_COLS) + DIRS[d][1]
  return c < 0 || r < 0 || c >= ADV_COLS || r >= ADV_ROWS ? -1 : r * ADV_COLS + c
}

// Gabarit k déplié depuis sa moitié gauche ; en demi-tour, le bas de l'axe est l'image du haut.
function terGenShape(k, sym) {
  const mid = (ADV_COLS - 1) / 2
  const m = new Array(ADV_COLS * ADV_ROWS).fill('.')
  for (let i = 0; i < m.length; i++) {
    const c = i % ADV_COLS
    const j = c < mid || (c === mid && (sym === 0 || i < ADV_COLS * (ADV_ROWS + 1) / 2)) ? i : terGenImage(i, sym)
    m[i] = GEN_SHAPES[k][Math.floor(j / ADV_COLS)].charAt(j % ADV_COLS)
  }
  return m
}

// Pas depuis `from`, à travers tout sauf les piliers (une caisse se casse) ; -1 hors d'atteinte.
function terGenBfs(m, from) {
  const dist = new Array(m.length).fill(-1)
  const q = []
  for (let k = 0; k < from.length; k++) if (dist[from[k]] < 0) { dist[from[k]] = 0; q.push(from[k]) }
  for (let h = 0; h < q.length && h < m.length; h++) {
    for (let d = 0; d < DIRS.length; d++) {
      const j = terGenStep(q[h], d)
      if (j >= 0 && dist[j] < 0 && m[j] !== '#') { dist[j] = dist[q[h]] + 1; q.push(j) }
    }
  }
  return dist
}

// Départs sur le côté `side` (gauche, droite, haut, bas), sortie au milieu du côté opposé. Abri en L de chaque
// départ (ni sur sa ligne ni sur sa colonne : aucune croix ne l'atteint), un pilier retiré s'il le faut.
function terGenStarts(m, side, n) {
  const along = side >= 2
  const span = along ? ADV_COLS - 1 : ADV_ROWS - 1
  const deep = along ? ADV_ROWS - 1 : ADV_COLS - 1
  const lanes = (along ? GEN_LANES_COL : GEN_LANES_ROW)[n - 1]
  const edge = side % 2 === 0 ? 0 : deep
  const at = function (lane, d) { return along ? d * ADV_COLS + lane : lane * ADV_COLS + d }
  const spawns = lanes.map(function (q) { return at(q, edge) })
  const keep = spawns.slice()
  for (let k = 0; k < spawns.length; k++) m[spawns[k]] = '.'
  for (let k = 0; k < spawns.length; k++) {
    let best = null
    for (let t = 0; t < 8 && !best; t++) {
      const lane = lanes[k] + (t % 4 < 2 ? -1 : 1)
      const two = [t % 2 === 0 ? at(lane, edge) : at(lanes[k], edge + (edge ? -1 : 1)), at(lane, edge + (edge ? -1 : 1))]
      // Les quatre premiers essais sans toucher aux piliers.
      const ok = function (i) { return keep.indexOf(i) < 0 && (t >= 4 || m[i] !== '#') }
      if (lane >= 0 && lane <= span && two.every(ok)) best = two
    }
    if (!best) return null
    for (let j = 0; j < 2; j++) { m[best[j]] = '.'; keep.push(best[j]) }
  }
  let exit = -1
  for (let o = 0; o <= span && exit < 0; o++) {
    const i = at(span / 2 + (o % 2 ? (o + 1) / 2 : -o / 2), deep - edge)
    if (m[i] !== '#') exit = i
  }
  return exit < 0 ? null : { spawns: spawns, keep: keep, exit: exit }
}

// Terrains (étape 3) : aucun avant l'étage 4, jamais la combinaison de l'étage précédent (`prev`, clés triées).
// NOTE 2026-11 : deux étages nus de suite seraient la même combinaison : le second reçoit alors un terrain.
function terGenTerrains(a, depth, prev) {
  if (depth < 4) return []
  let count = Math.min(2, Math.floor(depth / 8)) + (a.rand() < 0.3 ? 1 : 0)
  if (count === 0 && prev === '') count = 1
  let pick = []
  for (let guard = 0; guard < GEN_TRIES && (guard === 0 || pick.join('+') === prev); guard++) {
    pick = a.shuffle(GEN_TERRAINS).slice(0, count).sort()
  }
  return pick
}

// Passages (appariés par terLoadMap dans l'ordre de lecture), dalles sur la 2e couronne, barres sur la 3e.
function terGenLay(m, terr, side, keep) {
  const bare = function (i) { return m[i] === '.' && keep.indexOf(i) < 0 }
  for (let o = 0; o < 3 && terr.indexOf('passages') >= 0; o++) {
    const u = (side >= 2 ? ADV_ROWS - 1 : ADV_COLS - 1) / 2 + (o === 2 ? 1 : -o)
    const two = side >= 2 ? [u * ADV_COLS, u * ADV_COLS + ADV_COLS - 1] : [u, (ADV_ROWS - 1) * ADV_COLS + u]
    if (two.every(bare)) { m[two[0]] = 'o'; m[two[1]] = 'o'; break }
  }
  for (let i = 0; i < m.length; i++) {
    const c = i % ADV_COLS
    const r = (i - c) / ADV_COLS
    const ring = Math.min(c, r, ADV_COLS - 1 - c, ADV_ROWS - 1 - r)
    if (bare(i) && ring === 1 && terr.indexOf('traps') >= 0) m[i] = '^'
    else if (bare(i) && ring === 2 && terr.indexOf('bars') >= 0) m[i] = '='
  }
}

// Caisses (étape 4) : un tirage par paire d'images, hors des cases gardées : l'étage garde sa symétrie.
function terGenCrates(a, m, density, keep, sym) {
  for (let i = 0; i < m.length; i++) {
    const j = terGenImage(i, sym)
    if (j < i || a.rand() >= density) continue
    if (m[i] === '.' && keep.indexOf(i) < 0) m[i] = 'x'
    if (m[j] === '.' && keep.indexOf(j) < 0) m[j] = 'x'
  }
}

// Menace (étape 5) : budget T(d) selon l'effectif ; moitié moins au boss et à l'éboulement.
function terGenThreat(a, depth, n, goal) {
  let budget = Math.floor((3 + Math.floor(0.6 * depth) + 2 * Math.floor(depth / 10)) * GEN_TEAM_MULT[n - 1])
  if (goal === 'boss' || goal === 'rubble') budget = Math.ceil(budget / 2)
  const max = Math.min(GEN_MON_MAX, 6 + Math.floor(depth / 3))
  const kinds = []
  for (let guard = 0; guard < GEN_MON_MAX && kinds.length < max; guard++) {
    const open = []
    for (let k = 0; k < GEN_MON_COST.length; k++) if (depth >= GEN_MON_FROM[k] && GEN_MON_COST[k] <= budget) open.push(k)
    if (open.length === 0) break
    const k = open[a.randInt(0, open.length - 1)]
    kinds.push(k)
    budget -= GEN_MON_COST[k]
  }
  return kinds
}

// Écart en cases entre deux cases.
function terGenGap(i, j) {
  return Math.abs(i % ADV_COLS - j % ADV_COLS) + Math.abs(Math.floor(i / ADV_COLS) - Math.floor(j / ADV_COLS))
}

// Sol nu hors des cases gardées, à `min` pas au moins des départs, mélangé.
function terGenPool(a, m, dist, keep, min) {
  const pool = []
  for (let i = 0; i < m.length; i++) if (m[i] === '.' && keep.indexOf(i) < 0 && dist[i] >= min) pool.push(i)
  return a.shuffle(pool)
}

// Fusées, avant les caisses : 4 pas des départs, 4 cases entre elles, deux voisines ouvertes (deux souffles).
function terGenRelays(a, m, dist, keep) {
  const pool = terGenPool(a, m, dist, keep, 4)
  const got = []
  for (let j = 0; j < pool.length && got.length < 3; j++) {
    let open = 0
    for (let d = 0; d < DIRS.length; d++) if (terGenStep(pool[j], d) >= 0 && m[terGenStep(pool[j], d)] !== '#') open++
    if (open >= 2 && got.every(function (g) { return terGenGap(g, pool[j]) >= 4 })) got.push(pool[j])
  }
  for (let k = 0; k < got.length; k++) m[got[k]] = k === 2 ? GEN_TWIN : GEN_RELAY
  return got.length === 3
}

// Boss : le sol nu le plus proche du centre, loin des départs, voisine de droite libre (corps de deux cases).
function terGenBoss(m, dist, keep) {
  const mid = (ADV_ROWS - 1) / 2 * ADV_COLS + (ADV_COLS - 1) / 2
  let best = -1
  for (let i = 0; i < m.length - 1; i++) {
    if (i % ADV_COLS === ADV_COLS - 1 || m[i] !== '.' || m[i + 1] !== '.' || dist[i] < GEN_SAFE_DIST) continue
    if (best < 0 || terGenGap(i, mid) < terGenGap(best, mid)) best = i
  }
  if (best < 0) return false
  m[best] = ADV_BOSS_LETTER
  const near = [1, 2, -1, ADV_COLS, -ADV_COLS, ADV_COLS + 1, 1 - ADV_COLS]
  for (let k = 0; k < near.length; k++) keep.push(best + near[k])
  return true
}

// Placement (étape 6) : loin des départs, et un Fouineur jamais dans l'axe proche d'un départ.
function terGenPlace(a, m, kinds, dist, keep, spawns) {
  const free = terGenPool(a, m, dist, keep, GEN_SAFE_DIST)
  const axis = function (i) {
    return spawns.some(function (sp) {
      const line = sp % ADV_COLS === i % ADV_COLS || Math.floor(sp / ADV_COLS) === Math.floor(i / ADV_COLS)
      return line && terGenGap(sp, i) <= GEN_AXIS_DIST
    })
  }
  for (let k = 0; k < kinds.length; k++) {
    const j = free.findIndex(function (i) { return i >= 0 && !(kinds[k] === MON_FOUINEUR && axis(i)) })
    if (j < 0) return false
    m[free[j]] = ADV_MON_LETTERS.charAt(kinds[k])
    free[j] = -1
  }
  return true
}

// Contrat : BOSS aux dizaines, sinon tiré parmi les contrats ouverts, jamais trois fois de suite le même.
function terGenGoal(a, d, goals) {
  if (d % PIT_BOSS_EVERY === 0) return 'boss'
  const open = GEN_GOALS.filter(function (g, k) {
    return d >= GEN_GOAL_FROM[k] && !(goals.length >= 2 && goals[0] === g && goals[1] === g)
  })
  return open.length > 0 ? open[a.randInt(0, open.length - 1)] : GEN_GOALS[0]
}

// Un tirage (étapes 1 à 6), ou le repli `last` : DAMIER en miroir à peu de caisses. Rend null s'il échoue.
function terGenTry(a, d, n, goal, terr, last) {
  const k = last ? 0 : a.randInt(0, GEN_SHAPES.length - 1)
  const sym = last ? 0 : a.randInt(0, 1)
  const side = a.randInt(0, 3)
  const m = terGenShape(k, sym)
  const st = terGenStarts(m, side, n)
  if (!st) return null
  const keep = st.keep
  keep.push(st.exit)
  m[st.exit] = 'E'
  terGenLay(m, terr, side, keep)
  const dist = terGenBfs(m, st.spawns)
  if (goal === 'relays' && !terGenRelays(a, m, dist, keep)) return null
  if (goal === 'boss' && !terGenBoss(m, dist, keep)) return null
  terGenCrates(a, m, last ? 0.15 : 0.4 + 0.15 * a.rand(), keep, sym)
  const kinds = terGenThreat(a, d, n, goal)
  if (!terGenPlace(a, m, kinds, dist, keep, st.spawns)) return null
  // Pas de glace sur les abris : le premier pas doit s'arrêter où l'on veut.
  for (let i = 0; i < m.length && terr.indexOf('ice') >= 0; i++) if (m[i] === '.' && keep.indexOf(i) < 0) m[i] = '~'
  for (let j = 0; j < st.spawns.length; j++) m[st.spawns[j]] = '1234'.charAt(j)
  return { m: m, shape: k, sym: sym, side: side, spawns: st.spawns, exit: st.exit, kinds: kinds, last: last }
}

// Garde de jouabilité (étape 7) : tout atteignable depuis le départ 1, monstres loin, sortie loin, abris.
function terGenValid(g) {
  const one = terGenBfs(g.m, [g.spawns[0]])
  const all = terGenBfs(g.m, g.spawns)
  const want = ADV_MON_LETTERS + ADV_BOSS_LETTER + GEN_RELAY + GEN_TWIN + 'E1234'
  const bare = function (c, r) { return c >= 0 && r >= 0 && c < ADV_COLS && r < ADV_ROWS && g.m[r * ADV_COLS + c] === '.' }
  for (let i = 0; i < g.m.length; i++) {
    if (want.indexOf(g.m[i]) >= 0 && one[i] < 0) return false
    if (ADV_MON_LETTERS.indexOf(g.m[i]) >= 0 && all[i] < GEN_SAFE_DIST) return false
  }
  return g.spawns.every(function (sp) {
    const c = sp % ADV_COLS
    const r = (sp - c) / ADV_COLS
    let ok = false
    for (let t = 0; t < 4; t++) ok = ok || (bare(c + (t % 2 ? 1 : -1), r + (t < 2 ? -1 : 1)) &&
      (bare(c + (t % 2 ? 1 : -1), r) || bare(c, r + (t < 2 ? -1 : 1))))
    return ok && terGenGap(sp, g.exit) >= GEN_EXIT_DIST
  })
}

// Tapis d'un étage du Puits (mutation TAPIS), en lettres de BELT_LETTERS, avec leur image par la symétrie de l'étage,
// après la garde de jouabilité, rejouée à chaque segment : un segment qui la fait échouer est retiré.
function terGenBelts(a, g, segs) {
  const imgs = [function (i) { return i }, function (i) { return terGenImage(i, g.sym) }]
  const W = (ADV_COLS - 1) / 2
  const H = (ADV_ROWS - 1) / 2
  const box = g.sym === 0 ? [W, ADV_ROWS, W + 1, ADV_ROWS] : [ADV_COLS, H, ADV_COLS, H]
  const ok = function (i) {
    // Une caisse sous le tapis saute : à 40 % de caisses, trois cases libres de suite seraient rares.
    if ('.~x'.indexOf(g.m[i]) < 0) return false
    return DIRS.every(function (d, k) { return terGenStep(i, k) < 0 || BELT_LETTERS.indexOf(g.m[terGenStep(i, k)]) < 0 })
  }
  for (let t = 0, got = 0; t < BELT_TRIES && got < segs; t++) {
    const grp = terBeltGroup(terBeltDraw(a, ADV_COLS, box), imgs, ok, g.spawns, ADV_COLS)
    if (!grp) continue
    const was = grp.map(function (x) { return g.m[x[0]] })
    for (let k = 0; k < grp.length; k++) g.m[grp[k][0]] = BELT_LETTERS.charAt(grp[k][1] - 1)
    if (terGenValid(g)) got++
    else for (let k = 0; k < grp.length; k++) g.m[grp[k][0]] = was[k]
  }
}

// Étage `depth` pour `n` joueurs : { map, boss, pierce, goal, relays, shape, sym, side, terrains, kinds, fallback } ;
// `prev` (tenu par le Puits) : { goals (deux derniers), terrains (clé) }. Même graine, même étage.
function terGenFloor(s, a, depth, n, prev) {
  const d = Math.max(1, Math.floor(depth) || 1)
  const was = prev || {}
  const goal = terGenGoal(a, d, Array.isArray(was.goals) ? was.goals : [])
  const terr = terGenTerrains(a, d, typeof was.terrains === 'string' ? was.terrains : '')
  let g = null
  for (let t = 0; t <= GEN_TRIES && !(g && (g.last || terGenValid(g))); t++) {
    g = terGenTry(a, d, a.clamp(Math.floor(n) || 1, 1, GEN_TEAM_MULT.length), goal, terr, t === GEN_TRIES)
  }
  if (!g) return null
  // A19 : la mutation TAPIS (pitMut de 50-aventure) donne le nombre de segments ; terLoadMap les lit dans s.belt.
  if (s && s.pit) terGenBelts(a, g, pitMut(s, 'belt'))
  const map = []
  const relays = []
  for (let r = 0; r < ADV_ROWS; r++) map.push(g.m.slice(r * ADV_COLS, (r + 1) * ADV_COLS).join(''))
  for (let i = 0; i < g.m.length; i++) if (g.m[i] === GEN_RELAY || g.m[i] === GEN_TWIN) relays.push({ i: i, twin: g.m[i] === GEN_TWIN })
  return { map: map, boss: goal === 'boss' ? (d / PIT_BOSS_EVERY - 1) % ADV_BOSSES.length : -1, pierce: terr.indexOf('pierce') >= 0,
    goal: goal, relays: relays, shape: g.shape, sym: g.sym, side: g.side, terrains: terr.join('+'), kinds: g.kinds, fallback: g.last }
}

// ===== Règles communes (socle) : pétards, souffle par vagues, objets, vies, élimination, pierres, classement =====
// Mèche et horloge des pierres (s.n, s.deadline) dans l'unité du mode : tour de joueur au Plateau, pas de 1/60 s en
// temps réel ; flammes et effets, toujours en pas.
// Plateau : rulIgniteDue, rulWave jusqu'à 0, rulCountdown(1), rulStone si s.n ≥ s.deadline. Temps réel, à chaque
// pas : rulCountdown(1), rulIgniteDue, rulWave. Le module du mode tient les positions (p.c, p.r ; p.x, p.y en temps
// réel), `pass` et la glissade, et appelle rulPick à chaque case franchie, rulDrop à l'arrivée sur une dalle.

// Indice dans s.bombs du pétard posé sur la case, ou -1.
function rulBombAt(s, c, r) {
  for (let i = 0; i < s.bombs.length; i++) {
    if (s.bombs[i].c === c && s.bombs[i].r === r) return i
  }
  return -1
}

// Indice de la flamme encore visible sur la case, ou -1 (le temps réel s'en sert comme danger qui dure).
function rulFlameAt(s, c, r) {
  for (let i = 0; i < s.flames.length; i++) {
    if (s.flames[i].c === c && s.flames[i].r === r) return i
  }
  return -1
}

// Ids des joueurs encore en jeu (ni éliminés ni fantômes).
function rulAlive(s) {
  const out = []
  for (let i = 0; i < s.pl.length; i++) if (s.pl[i] && s.pl[i].alive && !s.pl[i].ghost) out.push(i)
  return out
}

// Modes en coop (Aventure, Puits) : monstres et boss sont les adversaires, un allié ne l'est jamais (A10, A15).
function rulCoop(s) {
  return s.v === 'aventure' || s.v === 'puits'
}

// Effet qui dure (suie, étincelles, zoom du compteur) : l'état garde son horloge, draw le lit.
function rulFx(s, k, x, y, seconds, p) {
  if (s.fx.length >= MAX_FX) s.fx.shift()
  // NOTE 2026-11 : d garde la durée de départ. Un même genre d'effet dure plus ou moins selon sa cause (le nuage d'un
  // monstre qu'on appelle, 0,5 s, et celui d'un monstre abattu, 1,6 s) : sans elle, le dessin ne savait où en était l'effet.
  const t = Math.round(seconds * FPS)
  s.fx.push({ k: k, x: x, y: y, t: t, d: t, p: p === undefined ? -1 : p })
}

// Limiteur de sons commun (H2 : le noyau saute le 9e son d'une seconde). s.sfxLog garde les pas (a.frame) des sons
// de la dernière seconde, SFX_WINDOW_MAX au plus ; au-delà, le son est sauté, sauf une explosion (elle dit qu'un pétard
// est parti) : elle prend la place du plus ancien si la fenêtre n'en a pas (s.sfxBoom). Rend true si le son part.
// NOTE 2026-11 : remplace plaSfx et advVoice, H2 dépassé avec des entrées au hasard (raccords 8, 9, 14).
function rulSfx(s, a, name, step) {
  const now = a.frame
  const since = now - SFX_WINDOW_STEPS
  const log = Array.isArray(s.sfxLog) ? s.sfxLog.filter(function (f) { return f > since }) : []
  const boomIn = typeof s.sfxBoom === 'number' && s.sfxBoom > since
  if (log.length >= SFX_WINDOW_MAX) {
    if (name !== 'boom' || boomIn) { s.sfxLog = log; return false }
    log.shift()
  }
  log.push(now)
  s.sfxLog = log
  if (name === 'boom') s.sfxBoom = now
  a.sfx(name, step)
  return true
}

// Pétard neuf ; portée, mèche et perçant figés à la pose (C2-053, C2-103), fuse0 pour l'anneau du temps réel
// (raccord 18). Techniques (A10) : t0, la pose (s.n) ; litBy, qui l'a allumé (RELAIS) ; slide et portal, posés par
// le module du mode (GLISSADE, PORTAIL) ; drop, le marcheur d'une dalle-canon (CANON).
function rulNewBomb(s, c, r, owner, range, fuse) {
  const b = { id: s.nextBomb, c: c, r: r, x: c, y: r, owner: owner, range: range, fuse: fuse, fuse0: fuse,
    pierce: s.terrain.pierce, vx: 0, vy: 0, lit: -1, pass: owner, kick: NO_OWNER,
    t0: s.n, litBy: NO_OWNER, slide: false, portal: false, drop: NO_OWNER }
  s.nextBomb += 1
  s.bombs.push(b)
  return b
}

// Poser (A) : sur sa case, si le stock le permet et qu'aucun pétard n'y est déjà ; ne coûte aucun pas et ne finit
// pas le tour (C2-052). `pass` laisse le poseur quitter sa case en temps réel ; le module du mode l'efface ensuite.
function rulPlace(s, a, id) {
  const p = s.pl[id]
  if (!p || !p.alive || p.ghost || p.stock < 1) return false
  if (!terIn(s, p.c, p.r) || s.grid[terIdx(s, p.c, p.r)] !== CELL_FLOOR) return false
  if (rulBombAt(s, p.c, p.r) >= 0 || s.bombs.length >= MAX_BOMBS) return false
  rulNewBomb(s, p.c, p.r, id, p.range, p.fuse)
  p.stock -= 1
  rulSfx(s, a, 'shoot')
  return true
}

// Allume un pétard : il part à la vague suivante, avec tous ceux que la même vague a touchés (§4.2). `by`, le poseur
// du pétard dont le souffle l'allume (RELAIS) ; absent quand la mèche arrive au bout ou qu'une flamme qui dure l'allume.
function rulIgnite(s, a, bomb, by) {
  if (!bomb || bomb.lit >= 0) return
  bomb.lit = s.wave + 1
  if (typeof by === 'number') bomb.litBy = by
}

// Allume tous les pétards dont la mèche est à 0 ; rend leur nombre. Une mèche négative part aussi : le MATLAB ne
// voyait que la mèche exactement nulle (C2-115).
function rulIgniteDue(s, a) {
  let n = 0
  for (let i = 0; i < s.bombs.length; i++) {
    const b = s.bombs[i]
    if (b.lit < 0 && b.fuse <= 0) { rulIgnite(s, a, b); n++ }
  }
  return n
}

// Toutes les mèches qui ne sont pas encore allumées baissent de `amount`, sans passer sous 0 (C2-087, C3-008).
function rulCountdown(s, a, amount) {
  for (let i = 0; i < s.bombs.length; i++) {
    const b = s.bombs[i]
    if (b.lit < 0) b.fuse = Math.max(0, b.fuse - amount)
  }
}

// Tirage exact du MATLAB à la destruction d'une caisse (C2-073, C2-074) : 79,6 % de bonus, 12,2 % de malus, 8,2 %
// de rien. En temps réel, « rien » devient POUSSEE une fois sur deux (§4.2) ; le Plateau ne la tire jamais (C2-075).
function rulDrawItem(s, a) {
  const first = a.randInt(1, DRAW_SIDES)
  if (first <= DRAW_GOOD) return first
  const second = a.randInt(1, DRAW_SIDES)
  if (second <= DRAW_BAD_ROWS) return first === DRAW_GOOD + 1 ? IT_BOMB_DOWN + second - 1 : IT_LONG + second - 1
  if (second <= DRAW_REROLL_MAX) return a.randInt(1, DRAW_GOOD)
  if (s.v !== 'plateau' && a.rand() < PUSH_DRAW_CHANCE) return IT_PUSH
  return IT_NONE
}

// Cases de l'anneau de barres que le feu peut prendre (ni pilier, ni pierre).
function rulBarCells(s) {
  const out = []
  for (let i = 0; i < s.floor.length; i++) {
    if (s.floor[i] === FLOOR_BAR && s.grid[i] !== CELL_PILLAR && s.grid[i] !== CELL_STONE) out.push(i)
  }
  return out
}

// Souffle en croix d'un pétard, lu sur la grille du début de la vague : [indice, forme] (0 centre, 1 bras, 2 bout).
// Piliers et pierres l'arrêtent sans être touchés (C2-064) ; une caisse est touchée et l'arrête, sauf souffle perçant
// (C2-065, C2-066) ; joueurs, objets et pétards ne l'arrêtent pas (C2-063, C2-067).
function rulBlast(s, b) {
  const out = [[terIdx(s, b.c, b.r), 0]]
  for (let d = 0; d < DIRS.length; d++) {
    let last = -1
    for (let k = 1; k <= b.range; k++) {
      const c = b.c + DIRS[d][0] * k
      const r = b.r + DIRS[d][1] * k
      if (!terIn(s, c, r)) break
      const i = terIdx(s, c, r)
      const cell = s.grid[i]
      if (cell === CELL_PILLAR || cell === CELL_STONE) break
      out.push([i, 1])
      last = out.length - 1
      if (cell === CELL_CRATE && !b.pierce) break
    }
    if (last > 0) out[last][1] = 2
  }
  return out
}

// Marque une case touchée par le pétard numéro k de la vague : une seule fois par pétard, mais chaque pétard compte
// (deux souffles sur un joueur = deux vies, C2-079). `who` garde le poseur de chaque pétard qui touche la case.
function rulMark(hit, i, kind, b, k) {
  if (hit.stamp[i] === k) return
  hit.stamp[i] = k
  if (hit.who[i] === null) hit.who[i] = []
  else if (hit.who[i][0] !== b.owner) hit.mixed[i] = true
  hit.who[i].push(b.owner)
  hit.kind[i] = hit.kind[i] < 0 ? kind : Math.min(hit.kind[i], kind)
  if (b.kick !== NO_OWNER) hit.kick[i] = b.kick
  // Indices dans la vague des pétards qui touchent la case : les techniques savent quel pétard a fait le coup (A10).
  if (hit.bk[i] === null) hit.bk[i] = []
  hit.bk[i].push(k)
}

// Flamme visible (une par case) : forme, premier poseur `o`, `co` si deux poseurs différents l'ont nourrie dans la
// même vague (combo de l'Aventure, P6), `w` numéro de la vague, `kick` celui qui a poussé le pétard : la prime d'un
// couronné qui entre dans la flamme va au pousseur, comme dans une vague (A9).
function rulSetFlame(s, i, kind, owner, mixed, kick) {
  const c = i % s.cols
  const r = (i - c) / s.cols
  const t = Math.round(FLAME_SECONDS * FPS)
  const f = rulFlameAt(s, c, r)
  const k = kick >= 0 ? kick : NO_OWNER
  if (f >= 0) {
    const old = s.flames[f]
    old.t = t
    old.kind = Math.min(old.kind, kind)
    old.co = old.w === s.wave ? old.co || mixed || old.o !== owner : mixed
    old.o = owner
    old.kick = k
    old.w = s.wave
    return
  }
  if (s.flames.length >= MAX_FLAMES) s.flames.shift()
  s.flames.push({ c: c, r: r, t: t, kind: kind, o: owner, co: mixed, w: s.wave, kick: k })
}

// Suivi de la chaîne en cours : vagues consécutives qui font partir au moins un pétard (titre ROI DU COMBO).
function rulChain(s, going) {
  // cnt[id] : pétards de id partis dans cette chaîne ; told[id] : compte de CHAINE déjà nommé pour lui (0 : pas encore),
  // pour que « CHAINE 4 » remplace « CHAINE 3 » quand la chaîne continue (A10).
  if (!s.chain || s.chain.w !== s.wave - 1) {
    s.chain = { w: s.wave, n: 0, waves: 0, owners: [], cnt: new Array(s.pl.length).fill(0),
      told: new Array(s.pl.length).fill(0) }
  }
  s.chain.w = s.wave
  s.chain.n += going.length
  s.chain.waves += 1
  for (let k = 0; k < going.length; k++) {
    const o = going[k].owner
    if (o >= 0 && s.chain.owners.indexOf(o) < 0) s.chain.owners.push(o)
    if (o >= 0 && o < s.chain.cnt.length) s.chain.cnt[o] += 1
  }
  for (let k = 0; k < s.chain.owners.length; k++) {
    const p = s.pl[s.chain.owners[k]]
    if (p) p.stats.chain = Math.max(p.stats.chain, s.chain.n)
  }
}

// Une vague (§4.2) : tous les pétards allumés pour cette vague partent ensemble, sur la grille telle qu'elle était au
// début de la vague ; ceux qu'ils touchent partiront à la vague suivante. Rend le nombre de pétards partis.
// NOTE 2026-11 : le MATLAB les faisait partir un à un dans l'ordre de balayage (C2-059, C3-004) : le premier ouvrait
// la voie au second (C2-078), la position départageait deux morts (C2-083). Les vagues ne dépendent pas de l'ordre.
function rulWave(s, a) {
  s.wave += 1
  const going = []
  const staying = []
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b.lit >= 0 && b.lit <= s.wave) going.push(b)
    else staying.push(b)
  }
  if (going.length === 0) return 0
  const n = s.grid.length
  const hit = { stamp: new Array(n).fill(-1), who: new Array(n).fill(null), mixed: new Array(n).fill(false),
    kind: new Array(n).fill(-1), kick: new Array(n).fill(NO_OWNER), bk: new Array(n).fill(null),
    trap: rulTechTrapAll(s), mtrap: rulTechTrapMons(s), last: rulTechLastOf(s, going), vics: [] }
  s.bombs = staying
  const bars = rulBarCells(s)
  for (let k = 0; k < going.length; k++) {
    const b = going[k]
    // Le poseur récupère son pétard à l'explosion, même éliminé (C2-060) ; un pétard de dalle n'en rend aucun (C2-047).
    if (b.owner >= 0 && s.pl[b.owner]) s.pl[b.owner].stock += 1
    const cells = rulBlast(s, b)
    let ring = false
    for (let j = 0; j < cells.length; j++) {
      rulMark(hit, cells[j][0], cells[j][1], b, k)
      if (s.floor[cells[j][0]] === FLOOR_BAR) ring = true
    }
    // Barres de fer : une case de l'anneau touchée embrase tout l'anneau, à travers les piliers (C2-069, C2-070).
    if (ring) for (let j = 0; j < bars.length; j++) rulMark(hit, bars[j], 3, b, k)
  }
  rulChain(s, going)
  let crates = 0
  const mined = []
  for (let i = 0; i < n; i++) {
    if (hit.who[i] === null) continue
    const c = i % s.cols
    const r = (i - c) / s.cols
    const by = hit.who[i][0]
    // Caisse cassée : l'objet tiré sort sur sa case et survit à cette vague, pas aux suivantes (C2-071, C2-077).
    // Le butin vient de la cour en miroir (s.loot, avenant A4) ; une carte d'Aventure le tire encore à l'ouverture.
    if (s.grid[i] === CELL_CRATE) {
      const mine = Array.isArray(s.loot) && s.loot[i] === LOOT_TRAP
      const kept = mine ? IT_NONE : Array.isArray(s.loot) && s.loot[i] >= 0 ? s.loot[i] : LOOT_NONE
      if (mine) mined.push(i)
      s.grid[i] = CELL_FLOOR
      s.items[i] = kept >= 0 ? kept : rulDrawItem(s, a)
      if (kept >= 0) {
        s.loot[i] = LOOT_NONE
        if (kept !== IT_NONE) rulEcho(s, i, kept, hit)
      }
      crates++
      if (by >= 0 && s.pl[by]) { s.pl[by].stats.crates += 1; a.addScore(by, PTS_CRATE) }
    } else if (s.items[i] !== IT_NONE) s.items[i] = IT_NONE
    for (let id = 0; id < s.pl.length; id++) {
      const p = s.pl[id]
      if (!p || !p.alive || p.ghost || p.c !== c || p.r !== r) continue
      let took = false
      for (let j = 0; j < hit.who[i].length; j++) if (rulHit(s, a, id, hit.who[i][j])) took = true
      const kicker = hit.kick[i]
      if (took && kicker !== NO_OWNER && kicker !== id && s.pl[kicker]) s.pl[kicker].stats.kicked += 1
      if (took) hit.vics.push({ id: id, i: i, dead: !p.alive })
    }
    const bi = rulBombAt(s, c, r)
    if (bi >= 0) rulIgnite(s, a, s.bombs[bi], by)
    rulSetFlame(s, i, hit.kind[i], by, hit.mixed[i], hit.kick[i])
  }
  if (crates > 0) rulCratesGone(s, a)
  // Caisse minée (A15) : son pétard sort après la vague, sinon elle l'allumerait aussitôt.
  for (let k = 0; k < mined.length && s.bombs.length < MAX_BOMBS; k++) {
    const c = mined[k] % s.cols
    rulNewBomb(s, c, (mined[k] - c) / s.cols, NO_OWNER, 1, Math.round(PIT_TRAP_FUSE * FPS))
  }
  rulRelays(s, a, hit)
  rulTechScan(s, a, going, hit)
  rulSfx(s, a, 'boom', a.clamp(s.chain.waves - 1, 0, 12))
  a.shake(Math.min(2 + going.length, 8), 0.25)
  return going.length
}

// Caisse en miroir ouverte (avenant A4) : ses jumelles encore fermées, sauf celles qui s'ouvrent dans la même vague,
// lancent une étincelle d'ECHO_SECONDS, l'objet en p pour sa couleur de sens. Montrée à tous, elle ouvre une course ;
// c'est aussi tout ce qu'un robot sait du butin.
function rulEcho(s, i, it, hit) {
  const c = i % s.cols
  const orbit = terOrbit(s, c, (i - c) / s.cols)
  for (let k = 1; k < orbit.length; k++) {
    const j = orbit[k]
    if (s.grid[j] !== CELL_CRATE || hit.who[j] !== null) continue
    const jc = j % s.cols
    rulFx(s, 'echo', jc, (j - jc) / s.cols, ECHO_SECONDS, it)
  }
}

// Fusées-relais du contrat FUSEES (A15), s.pit.relays : un souffle allume une fusée. La jumelle veut deux pétards de
// joueur dans la vague (P6) : de deux joueurs, ou deux à soi quand on reste seul en jeu. Chaque poseur compte la
// fusée (titre ALLUMEUR).
// NOTE 2026-11 : « seul » se lit sur les joueurs en jeu, pas sur l'effectif : un partenaire revenant ne bloque pas.
function rulRelays(s, a, hit) {
  const list = s.v === 'puits' && s.pit && Array.isArray(s.pit.relays) ? s.pit.relays : []
  for (let k = 0; k < list.length; k++) {
    const f = list[k]
    const who = hit.who[f.i]
    if (f.lit || who === null) continue
    const mine = who.filter(function (o) { return o >= 0 && !!s.pl[o] })
    const ids = mine.filter(function (o, j) { return mine.indexOf(o) === j })
    // NOTE 2026-11 : seul, le second pétard à soi peut partir à la vague suivante (allumé par le premier, ou posé
    // juste après) : à la même vague, il fallait un troisième pétard pour déclencher les deux, et on en a 2 au départ.
    const solo = rulAlive(s).length < 2
    if (f.twin && (solo ? mine.length + (f.w === s.wave - 1 ? 1 : 0) : ids.length) < 2) {
      if (mine.length > 0) f.w = s.wave
      continue
    }
    f.lit = true
    for (let j = 0; j < ids.length; j++) s.pl[ids[j]].stats.relays += 1
    rulSfx(s, a, 'power')
  }
}

// Plus aucune caisse : une seule fois, l'échéance des pierres revient à s.n + 10 si c'est plus tôt (C1-063, C1-065),
// avec le zoom du compteur (C1-064). Seulement au Plateau, et seulement si le terrain avait des caisses au départ.
function rulCratesGone(s, a) {
  if (s.lastCrate || s.crates0 === 0) return
  for (let i = 0; i < s.grid.length; i++) if (s.grid[i] === CELL_CRATE) return
  s.lastCrate = true
  if (s.v !== 'plateau') return
  // NOTE 2026-11 : le MATLAB faisait ce test en tête du tour suivant, après nTour + 1 (C1-063) : l'échéance part
  // donc de s.n + 1, sinon la première pierre tombait un tour plus tôt que dans l'original.
  const due = s.n + 1 + STONE_LAST_CRATE
  if (due < s.deadline) {
    s.deadline = due
    rulFx(s, 'zoom', 0, 0, ZOOM_SECONDS)
  }
}

// Joueur touché par un pétard de `by` (-1 sans poseur) : -1 vie (C2-079), +5 au poseur si c'est un autre (§4.5).
// Temps réel : 2 s d'invulnérabilité clignotante (E8) ; le Plateau n'en a aucune, comme le MATLAB. Rend true si
// le coup a porté.
function rulHit(s, a, id, by) {
  const p = s.pl[id]
  if (!p || !p.alive || p.ghost || p.inv > 0) return false
  p.lives -= 1
  p.stats.taken += 1
  if (by === id) p.stats.self += 1
  else if (by >= 0 && s.pl[by]) {
    s.pl[by].stats.hits += 1
    a.addScore(by, PTS_LIFE)
  }
  if (s.v !== 'plateau') p.inv = Math.round(INVULN_RT * FPS)
  rulFx(s, 'spark', p.c, p.r, SPARK_SECONDS, id)
  rulSfx(s, a, 'hit')
  a.rumble(id, 200)
  // La série des techniques retombe à 0 quand on est touché (A10, H6).
  if (Array.isArray(s.techRun)) s.techRun[id] = 0
  // outBy : qui a pris la dernière vie (-1 sans poseur, ou soi-même), pour VENGEANCE et le crâne du panneau (A7).
  if (p.lives <= 0) { p.outBy = by; rulEliminate(s, a, id) }
  return true
}

// Élimination (suie, K2) : le joueur sort avec son rang `out` (1 = premier sorti), partagé par qui sort au même
// instant (clé : s.plaTick au Plateau, chaque tour joué, revenants compris ; s.n, le pas, en temps réel), ex aequo
// comme le MATLAB (C3-071).
// NOTE 2026-11 (A7) : plus d'a.eliminate au Plateau, le noirci y devient revenant ; son module l'appelle pour chaque
// sorti, dans l'ordre de s.order, en fin de partie. Toute sortie passe ici, pierre comprise (oubliée en C3-023, Z3-03).
// NOTE 2026-11 : au Plateau, la clé était s.n, qui ne compte que les tours des vivants : l'écrasé d'une pierre de la
// mort subite au tour d'un revenant sortait ex aequo avec les noircis du tour vivant d'avant (plaTurnStart).
function rulEliminate(s, a, id) {
  const p = s.pl[id]
  if (!p || !p.alive) return
  p.alive = false
  p.lives = 0
  p.inv = 0
  const last = s.order.length > 0 ? s.pl[s.order[s.order.length - 1]] : null
  const key = s.v === 'plateau' ? (s.plaTick || 0) : s.n
  p.outKey = key
  p.out = last && last.outKey === key ? last.out : (last ? last.out + 1 : 1)
  s.order.push(id)
  rulFx(s, 'soot', p.c, p.r, SOOT_SECONDS, id)
  // NOTE 2026-11 (v1.8, sons en fichiers) : elimine, et non plus lose, garde le sens d'élimination (H3) : lose est
  // devenu le tuba de défaite de 3,7 s que le SDK joue en fin de partie (H5), trop long pour chaque sortie.
  rulSfx(s, a, 'elimine')
}

// Effet d'un objet au Plateau (unités : tours, pas par tour), C2-022 à C2-034.
function rulApplyTurns(s, a, p, it) {
  if (it === IT_BOMB) { p.cap += 1; p.stock += 1 }
  else if (it === IT_RANGE) p.range += 1
  else if (it === IT_MOVE) { p.moves += 1; p.movesLeft += 1 }
  else if (it === IT_SHORT) p.fuse = Math.max(0, p.fuse - 1)
  else if (it === IT_LIFE) p.lives += 1
  // NOTE 2026-11 : à capacité 1, le MATLAB rendait un pétard en plus (C2-027) ; ici la capacité s'arrête à 1 sans
  // cadeau, et un stock passé sous 0 se rattrape quand les pétards déjà posés explosent.
  else if (it === IT_BOMB_DOWN) { if (p.cap > 1) { p.cap -= 1; p.stock -= 1 } }
  else if (it === IT_RANGE_DOWN) p.range = Math.max(1, p.range - 1)
  // NOTE 2026-11 : même correction pour les pas (C2-029) : jamais de pas regagné par un malus.
  else if (it === IT_MOVE_DOWN) { if (p.moves > 1) { p.moves -= 1; p.movesLeft = Math.max(0, p.movesLeft - 1) } }
  else if (it === IT_LONG) p.fuse += 1
  else if (it === IT_LIFE_DOWN) p.lives = Math.max(1, p.lives - 1)
  else if (it === IT_DEATH) rulHurryStones(s, a, DEATH_TURNS)
  else if (it === IT_PUSH) p.push += 1
}

// Effet d'un objet en temps réel (unités : pas de 1/60 s, cases par seconde), §4.2.
function rulApplyRealtime(s, a, p, it) {
  const fuseStep = Math.round(FUSE_STEP_RT * FPS)
  if (it === IT_BOMB) { p.cap += 1; p.stock += 1 }
  else if (it === IT_RANGE) p.range = Math.min(MAX_RANGE_RT, p.range + 1)
  else if (it === IT_MOVE) p.speed = Math.min(SPEED_MAX, p.speed + SPEED_STEP)
  else if (it === IT_SHORT) p.fuse = Math.max(Math.round(FUSE_MIN_RT * FPS), p.fuse - fuseStep)
  else if (it === IT_LIFE) p.lives = Math.min(MAX_LIVES_RT, p.lives + 1)
  else if (it === IT_BOMB_DOWN) { if (p.cap > 1) { p.cap -= 1; p.stock -= 1 } }
  else if (it === IT_RANGE_DOWN) p.range = Math.max(1, p.range - 1)
  else if (it === IT_MOVE_DOWN) p.speed = Math.max(SPEED_MIN, p.speed - SPEED_STEP)
  else if (it === IT_LONG) p.fuse = Math.min(Math.round(FUSE_MAX_RT * FPS), p.fuse + fuseStep)
  else if (it === IT_LIFE_DOWN) p.lives = Math.max(1, p.lives - 1)
  else if (it === IT_DEATH) rulHurryStones(s, a, Math.round(DEATH_SECONDS_RT * FPS))
  else if (it === IT_PUSH) p.push += 1
}

// Nom de palette du jeu vers une couleur qu'un effet du SDK accepte (voir FX_HEX).
function rulFxColor(name) {
  return FX_HEX[name] || name
}

// Couleur de sens d'un objet (§9) : vert ou or ce qui est bon à prendre, rouge ce qui nuit (F7).
// NOTE 2026-11 : les bonus passaient au blanc dès qu'un joueur vert était là, donc à chaque partie (B5 : un objet
// qui bouge garde sa couleur de sens). Le vert 'good' n'est aucune des couleurs des joueurs ; le dessin cerne de blanc
// le jeton d'un bonus quand un joueur vert est présent (drwItem).
function rulTone(s, a, it) {
  return ITEM_TONES[it] || 'ink'
}

// Ramassage (C2-021) : l'objet de la case du joueur prend effet tout de suite et disparaît ; aussi pendant une
// glissade ou après un passage (C2-043, C2-099), c'est au module du mode d'appeler cette fonction à chaque case.
// Rend le numéro de l'objet pris (0 si rien).
function rulPick(s, a, id) {
  const p = s.pl[id]
  if (!p || !p.alive || p.ghost || !terIn(s, p.c, p.r)) return IT_NONE
  const i = terIdx(s, p.c, p.r)
  const it = s.items[i]
  if (it === IT_NONE) return IT_NONE
  s.items[i] = IT_NONE
  if (s.v === 'plateau') rulApplyTurns(s, a, p, it)
  else rulApplyRealtime(s, a, p, it)
  p.stats.picks += 1
  if (ITEM_BAD[it]) p.stats.bad += 1
  const L = terLayout(s, a)
  // B6 : le texte part au-dessus du pseudo (TAG_DY), sous le nom de technique.
  a.popup(terCellX(L, p.c), terCellY(L, p.r) - L.cell * TAG_DY - 8, ITEM_NAMES[it], rulFxColor(rulTone(s, a, it)))
  rulSfx(s, a, ITEM_BAD[it] ? 'bounce' : 'power')
  return it
}

// MORT SUBITE (objet 11) : l'échéance avance pour tous, au plus tôt maintenant ; déjà échue, elle ne bouge plus
// (C2-032, C2-104) mais le compteur fait quand même son zoom, comme le MATLAB.
function rulHurryStones(s, a, amount) {
  if (s.deadline > s.n) s.deadline = Math.max(s.n, s.deadline - amount)
  rulFx(s, 'zoom', 0, 0, ZOOM_SECONDS)
  a.shake(3, 0.3)
}

// Dalle piégée (C2-046 à C2-048), appelée à l'arrivée seulement (C2-050) : un pétard sans poseur, à la mèche du
// marcheur, aucun sans case libre. Plateau : sur une case libre tirée, tout de suite (MATLAB) ; rend le pétard ou null.
// Temps réel (dalle-canon, A12) : sur la case opposée par le centre, ou la plus proche libre, visée DROP_WARN_SECONDS
// avant la chute (s.drops, posé par rulDropTick) ; rend null.
// NOTE 2026-11 : en temps réel, le hasard décidait seul de qui le pétard menaçait (E10) ; la cible s'apprend et se voit.
function rulDrop(s, a, c, r) {
  const walker = terPlayerAt(s, c, r)
  const fallback = s.v === 'plateau' ? START_FUSE_TURNS : Math.round(FUSE_RT * FPS)
  const fuse = walker >= 0 ? s.pl[walker].fuse : fallback
  if (s.v !== 'plateau') {
    if (!Array.isArray(s.drops)) s.drops = []
    const at = terNearestEmpty(s, s.cols - 1 - c, s.rows - 1 - r)
    if (at < 0 || s.drops.length >= MAX_DROPS) return null
    s.drops.push({ i: at, t: Math.round(DROP_WARN_SECONDS * FPS), fuse: fuse, by: walker })
    rulSfx(s, a, 'blip')
    return null
  }
  const free = []
  for (let rr = 0; rr < s.rows; rr++) {
    for (let cc = 0; cc < s.cols; cc++) if (terEmpty(s, cc, rr)) free.push([cc, rr])
  }
  if (free.length === 0 || s.bombs.length >= MAX_BOMBS) return null
  const spot = free[a.randInt(0, free.length - 1)]
  const b = rulNewBomb(s, spot[0], spot[1], NO_OWNER, 1, fuse)
  b.pass = NO_OWNER
  rulFx(s, 'drop', spot[0], spot[1], DROP_SECONDS)
  rulSfx(s, a, 'jump')
  return b
}

// Chutes de dalle-canon en attente (A12), une fois par pas, appelé par le module du mode (Arcade, Aventure, Puits) :
// le pétard tombe sur sa cible quand t arrive à 0, avec b.drop, le marcheur, pour CANON. Une cible prise entre-temps
// par un pilier, une caisse, une pierre ou un pétard annule la chute : elle ne tombe jamais ailleurs que là où elle a
// été montrée. Un joueur sur la cible peut en sortir (pass).
function rulDropTick(s, a) {
  if (!Array.isArray(s.drops) || s.drops.length === 0) return
  const keep = []
  for (let k = 0; k < s.drops.length; k++) {
    const d = s.drops[k]
    d.t -= 1
    if (d.t > 0) { keep.push(d); continue }
    const c = d.i % s.cols
    const r = (d.i - c) / s.cols
    if (s.grid[d.i] !== CELL_FLOOR || rulBombAt(s, c, r) >= 0 || s.bombs.length >= MAX_BOMBS) continue
    const b = rulNewBomb(s, c, r, NO_OWNER, 1, d.fuse)
    b.pass = terPlayerAt(s, c, r)
    b.drop = d.by
    s.items[d.i] = IT_NONE
    rulFx(s, 'drop', c, r, DROP_SECONDS)
    rulSfx(s, a, 'jump')
  }
  s.drops = keep
}

// k-ième case de la spirale du premier front, du bord vers le centre, ou -1 au-delà (lue par rulStoneCell seul, A2).
// Ordre du MATLAB (C3-016 à C3-018) : bas vers la droite, droite en montant, haut vers la gauche, gauche en descendant,
// puis l'anneau suivant. NOTE 2026-11 : le MATLAB laissait 8, 16, 24 tours sans pierre entre deux anneaux intérieurs
// (C3-025, Z3-01) ; ici la spirale est continue.
function rulSpiralCell(s, k) {
  let rest = k
  for (let p = 0; p * 2 < Math.min(s.cols, s.rows); p++) {
    const w = s.cols - 2 * p
    const h = s.rows - 2 * p
    if (w === 1 || h === 1) {
      if (rest >= w * h) return -1
      return h === 1 ? terIdx(s, p + rest, p) : terIdx(s, p, s.rows - 1 - p - rest)
    }
    const size = 2 * (w - 1) + 2 * (h - 1)
    if (rest >= size) { rest -= size; continue }
    const bottom = s.rows - 1 - p
    const right = s.cols - 1 - p
    if (rest < w - 1) return terIdx(s, p + rest, bottom)
    rest -= w - 1
    if (rest < h - 1) return terIdx(s, right, bottom - rest)
    rest -= h - 1
    if (rest < w - 1) return terIdx(s, right - rest, p)
    rest -= w - 1
    return terIdx(s, p, p + rest)
  }
  return -1
}

// j-ième pierre (A2) : un front par image de la cour (terOrbit), la case k de la spirale puis ses images ; -1 au-delà.
// NOTE 2026-11 : le seul front du MATLAB fermait le bas de la cour une trentaine de tours avant la gauche. Nombre et
// rythme des pierres restent (un anneau et ses images se recouvrent) ; la dernière case libre reste au centre.
// NOTE 2026-11 (B3) : deux fronts en demi-tour couvraient à 4 deux coins dès les premières pierres et les deux autres
// une rangée plus tard (17 × 11 : premières pierres sur les départs aux rangs 33, 32, 1 et 0) ; quatre fronts en
// miroir (huit à 8 sur le carré) touchent chaque départ au même tour de fronts. Deux fronts à 2 et en coop.
function rulStoneCell(s, j) {
  const n = s.v === 'plateau' || s.v === 'arcade' ? s.spawns.length : 2
  const g = n === 2 ? 2 : n === 8 && s.cols === s.rows ? 8 : 4
  const i = rulSpiralCell(s, Math.floor(j / g))
  if (i < 0) return -1
  if (g === 2) return j % 2 === 0 ? i : s.cols * s.rows - 1 - i
  const t = j % g
  const c0 = i % s.cols
  const r0 = (i - c0) / s.cols
  const c = t > 3 ? r0 : c0
  const r = t > 3 ? c0 : r0
  return terIdx(s, t % 2 ? s.cols - 1 - c : c, t % 4 > 1 ? s.rows - 1 - r : r)
}

// k-ième case à venir des pierres (0 = la prochaine), piliers, pierres et doublons sautés (les fronts se croisent,
// et la case du centre est sa propre image), sans toucher s.spiral. rulStone, les ombres, les robots et la fin de
// manche lisent cette même suite : aucun module n'en garde de copie. Rend -1 au-delà.
// NOTE 2026-11 : au Puits, la sortie est au bord (terGenStarts), là où la spirale commence : elle tombait sous une
// pierre 5 à 15 s après la mèche, ou se trouvait murée, et un étage fini ne se quittait plus (capture du propriétaire,
// étage 2, bug-porte-puits). Une pierre y attend donc tant qu'elle tomberait sur la sortie ou sur une fusée éteinte, ou
// couperait de la sortie une case qui lui est encore reliée : l'étage se ferme toujours, mais vers la porte, dernière
// case ouverte, et un joueur vivant a toujours un chemin jusqu'à elle. Caisses et pétards comptent comme passables (on
// les casse, ils sautent). Ne dépend que de la grille : les ombres (A1) annoncent exactement les pierres qui tombent.
// Cases reliées à la sortie (1), hors piliers, pierres, cases promises (gone) et case `cut`.
function rulExitReach(s, gone, cut) {
  const seen = new Array(s.grid.length).fill(0)
  const open = function (j) { return j !== cut && s.grid[j] !== CELL_PILLAR && s.grid[j] !== CELL_STONE && gone.indexOf(j) < 0 }
  if (s.exit < 0 || !open(s.exit)) return seen
  const q = [s.exit]
  seen[s.exit] = 1
  for (let h = 0; h < q.length; h++) {
    const c = q[h] % s.cols
    const r = (q[h] - c) / s.cols
    for (let d = 0; d < DIRS.length; d++) {
      const j = terIdx(s, c + DIRS[d][0], r + DIRS[d][1])
      if (terIn(s, c + DIRS[d][0], r + DIRS[d][1]) && !seen[j] && open(j)) { seen[j] = 1; q.push(j) }
    }
  }
  return seen
}

// Vrai si une pierre du Puits doit épargner la case i pour l'instant ; `before` : rulExitReach(s, gone, -1).
function rulStoneHold(s, i, gone, before) {
  if (s.v !== 'puits' || !s.pit || s.exit < 0) return false
  if (i === s.exit || s.pit.relays.some(function (f) { return f.i === i && !f.lit })) return true
  if (!before[i]) return false
  const after = rulExitReach(s, gone, i)
  let lost = 0
  for (let j = 0; j < before.length; j++) lost += before[j] - after[j]
  return lost > 1
}

// Prochaine case des pierres, dans l'ordre de la spirale, cases promises (gone) sautées, garde du Puits comprise ;
// -1 s'il n'y en a plus (au Puits, seules restent alors la porte et ce qui la relie aux fusées éteintes).
function rulStonePick(s, gone) {
  const total = s.cols * s.rows
  const before = s.v === 'puits' ? rulExitReach(s, gone, -1) : null
  for (let j = s.spiral, guard = 0; guard < total * 8; j++, guard++) {
    const i = rulStoneCell(s, j)
    if (i < 0) return -1
    if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE || gone.indexOf(i) >= 0) continue
    if (before && rulStoneHold(s, i, gone, before)) continue
    return i
  }
  return -1
}

function rulStoneNext(s, k) {
  if (s.v === 'puits') {
    const gone = []
    for (let n = 0; n <= k; n++) {
      const i = rulStonePick(s, gone)
      if (i < 0 || n === k) return i
      gone.push(i)
    }
    return -1
  }
  const total = s.cols * s.rows
  const seen = []
  for (let j = s.spiral, guard = 0; guard < total * 8; j++, guard++) {
    const i = rulStoneCell(s, j)
    if (i < 0) return -1
    if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE || seen.indexOf(i) >= 0) continue
    if (seen.length === k) return i
    seen.push(i)
  }
  return -1
}

// Une pierre tombe sur la case de tête de la spirale, et sur elle seule. Rend true si une pierre est tombée.
function rulStone(s, a) {
  const total = s.cols * s.rows
  if (s.v === 'puits') {
    const i = rulStonePick(s, [])
    if (i < 0) return false
    rulStoneAt(s, a, i)
    for (let guard = 0; guard < total * 8; guard++) {
      const j = rulStoneCell(s, s.spiral)
      if (j < 0 || (s.grid[j] !== CELL_PILLAR && s.grid[j] !== CELL_STONE)) break
      s.spiral += 1
    }
    return true
  }
  for (let guard = 0; guard < total * 8; guard++) {
    const i = rulStoneCell(s, s.spiral)
    s.spiral += 1
    if (i < 0) return false
    if (rulStoneAt(s, a, i)) return true
  }
  return false
}

// Pierre sur la case i, de la spirale ou d'ailleurs (rangées d'EBOULEMENT, pierres folles du Puits, A15) : elle
// écrase le joueur (toutes ses vies, C3-022), la caisse et son butin, l'objet (C3-029 corrigé) et le pétard dessous,
// que le poseur perd (C3-028, fidèle). Rend false sur un pilier ou une pierre, qui la gardent.
function rulStoneAt(s, a, i) {
  if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) return false
  const c = i % s.cols
  const r = (i - c) / s.cols
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (!p || !p.alive || p.ghost || p.c !== c || p.r !== r) continue
    p.outBy = NO_OWNER
    rulTechCrush(s, a, id)
    rulEliminate(s, a, id)
  }
  const bi = rulBombAt(s, c, r)
  if (bi >= 0) s.bombs.splice(bi, 1)
  s.items[i] = IT_NONE
  if (Array.isArray(s.loot)) s.loot[i] = LOOT_NONE
  s.grid[i] = CELL_STONE
  rulFx(s, 'stone', c, r, STONE_FALL_SECONDS)
  a.shake(2, 0.15)
  return true
}

// Cases ombrées (A1) : [{ i, t }], les STONE_WARN prochaines pierres au plus, t étant le délai dans l'unité du mode.
// Plateau : t tours (1 = fin du tour en cours), ombre dès t = 3. Temps réel : t pas, une pierre par intervalle de
// RT_STONE_SECONDS plus le pas de chute, décompté en mort subite par stoneT de s.arc (de s.pit dans le Puits, même
// sens) ; ombre dès 3 intervalles. C'est tout ce que l'écran montre de la spirale et ce qu'en lisent les robots (N9).
function rulStoneWarned(s) {
  const out = []
  if (!(s.deadline > 0 && s.deadline < NO_DEADLINE) || !s.grid) return out
  const turns = s.v === 'plateau'
  const every = turns ? 1 : Math.round(RT_STONE_SECONDS * FPS) + 1
  const run = s.v === 'arcade' ? s.arc : s.v === 'puits' ? s.pit : null
  const sudden = !turns && !!run && run.sudden === true
  let head = Math.max(0, s.deadline - s.n)
  if (turns) head = Math.max(1, s.deadline - s.n + 1)
  else if (sudden) head = Math.max(0, run.stoneT) + 1
  for (let k = 0; k < STONE_WARN; k++) {
    const t = head + k * every
    if (t > STONE_WARN * every) break
    const i = rulStoneNext(s, k)
    if (i < 0) break
    out.push({ i: i, t: t })
  }
  // NOTE 2026-11 : les pierres folles du Puits (A15) s'ombrent comme la spirale, et les robots les lisent par là.
  const W = s.v === 'puits' && s.adv ? s.adv.warn : []
  for (let k = 0; k < W.length; k++) if (W[k].k === WARN_STONE) out.push({ i: W[k].i, t: W[k].t })
  return out
}

// Échéance des pierres (§4.4) dans l'unité du mode. Plateau : formule du MATLAB, arrondie (C1-051, C1-053, Z3-16 :
// une échéance de 45,6 n'aurait jamais fait tomber de pierre). Temps réel : 60 % de la manche. Aventure : aucune.
function rulDeadline(s, a) {
  if (s.v === 'plateau') {
    const base = Math.floor(Math.pow(s.crates0, STONE_POW)) + Math.ceil(s.cols * s.rows / STONE_AREA_DIV) + STONE_BASE
    return Math.round(base * (s.terrain.pierce ? 1 : STONE_SLOW))
  }
  if (s.v === 'arcade') return Math.round(RT_ROUND_SECONDS * RT_SUDDEN_RATIO * FPS)
  return NO_DEADLINE
}

// Fin d'une partie ou d'une manche (§4.5) : l'ordre de survie fait foi (s.rank[id], 1 = meilleur ; ex aequo 1, 1, 3).
// NOTE 2026-11 : corrige Z3-05 (égalité à trois mal rangée) ; un seul appel par manche compte (s.ranked).
// NOTE 2026-11 : le podium du noyau trie au score avant l'ordre de sortie ; avec +25 aux seuls survivants, un sorti
// riche en caisses passait devant celui qui avait tenu plus longtemps (C2-082, C3-051). Au Plateau, une place vaut
// plus que tout score de jeu possible (rulPlaceStep) ; en Arcade, où le noyau trie d'abord aux manches gagnées, +25.
function rulRankFinish(s, a) {
  if (s.ranked) return s.rank
  s.ranked = true
  const ids = []
  for (let i = 0; i < s.pl.length; i++) ids.push(i)
  const key = function (id) {
    const p = s.pl[id]
    return p.alive && !p.ghost ? 1000 + p.lives : p.out
  }
  ids.sort(function (x, y) { return key(y) - key(x) || x - y })
  s.rank = new Array(s.pl.length).fill(0)
  for (let k = 0; k < ids.length; k++) {
    const same = k > 0 && key(ids[k]) === key(ids[k - 1])
    s.rank[ids[k]] = same ? s.rank[ids[k - 1]] : k + 1
  }
  const step = s.v === 'plateau' ? rulPlaceStep(s) : PTS_SURVIVE
  for (let id = 0; id < s.pl.length; id++) {
    let behind = 0
    for (let j = 0; j < s.pl.length; j++) if (s.rank[j] > s.rank[id]) behind += 1
    if (behind > 0) a.addScore(id, step * behind)
  }
  return s.rank
}

// Valeur d'une place au Plateau : une puissance de 10 au-dessus du plus haut score de jeu possible (+1 la caisse,
// +5 la vie prise ; vies en jeu : celles du départ, plus un +1 VIE par caisse au plus). Le score se lit alors
// « places, puis points » : 3059, c'est trois adversaires derrière soi et 59 points de jeu.
function rulPlaceStep(s) {
  const most = s.crates0 * PTS_CRATE + PTS_LIFE * (s.pl.length * MAX_LIVES_RT + s.crates0)
  let step = 10
  for (let guard = 0; guard < 12 && step <= most; guard++) step *= 10
  return step
}

// Ce qui s'éteint à chaque pas, quel que soit le mode : flammes, effets, invulnérabilité du temps réel.
function rulTick(s, a) {
  for (let i = 0; i < s.flames.length; i++) s.flames[i].t -= 1
  for (let i = 0; i < s.fx.length; i++) s.fx[i].t -= 1
  if (s.flames.some(function (f) { return f.t <= 0 })) s.flames = s.flames.filter(function (f) { return f.t > 0 })
  if (s.fx.some(function (f) { return f.t <= 0 })) s.fx = s.fx.filter(function (f) { return f.t > 0 })
  for (let i = 0; i < s.pl.length; i++) if (s.pl[i] && s.pl[i].inv > 0) s.pl[i].inv -= 1
}

// Fiche neuve d'un pétardier au départ (C1-005, §4.2), dans les unités du mode ; les statistiques nourrissent les
// titres (§6) et les gains (§7).
function rulPlayer(s, a, id, spawn) {
  const turns = s.v === 'plateau'
  const lives = a.clamp(Math.round(a.opt.vies), 1, MAX_LIVES_RT)
  return {
    c: spawn[0], r: spawn[1], x: spawn[0], y: spawn[1], dir: 2, alive: true, out: 0, outKey: -1, lives: lives,
    cap: START_CAP, stock: START_CAP, range: START_RANGE, moves: START_MOVES, movesLeft: 0,
    fuse: turns ? START_FUSE_TURNS : Math.round(FUSE_RT * FPS), speed: SPEED_START, push: START_PUSH,
    inv: 0, ghost: false, back: false, anim: 0, outBy: NO_OWNER,
    // tech : réussites par technique (indices de TECH_NAMES), style : leurs points, catches : pétards amortis (A10,
    // A13) ; relays : fusées allumées dans le Puits (A15).
    stats: { crates: 0, hits: 0, taken: 0, self: 0, picks: 0, bad: 0, chain: 0, kicked: 0, monsters: 0,
      tech: new Array(TECH_NAMES.length).fill(0), style: 0, catches: 0, relays: 0, wave: 0 },
  }
}

// Départ d'une partie, d'une manche ou d'un niveau, une fois la grille faite (terBuild ou terLoadMap) : pétardiers
// sur leurs départs, plateau vidé, classement et horloge des pierres remis à zéro.
function rulStartRound(s, a) {
  s.bombs = []
  s.flames = []
  s.fx = []
  s.order = []
  s.wave = 0
  s.chain = null
  s.ranked = false
  s.rank = []
  s.n = 0
  s.spiral = 0
  s.lastCrate = false
  // Chutes de dalle-canon en attente (A12) et série des techniques de chacun dans la manche (A10).
  s.drops = []
  s.techRun = new Array(a.players.length).fill(0)
  s.techSnd = -1
  s.pl = []
  for (let id = 0; id < a.players.length; id++) {
    s.pl.push(rulPlayer(s, a, id, s.spawns[rulSeatOf(s, id) % s.spawns.length]))
  }
  s.deadline = rulDeadline(s, a)
}

// Place de départ de id (A3) : s.seat[id], indice dans s.spawns, tirée par un cran de terSeats au Plateau, tournante
// d'une manche à l'autre en Arcade (arcSeats) ; l'id à défaut. Les robots la lisent pour l'ordre de leurs sens
// (aiMirrorDir).
// NOTE 2026-11 : le départ (0, 0) gagnait près de la moitié des manches d'Arcade à 3 ou 4 et revenait toujours à
// l'id 0 ; tirées puis équilibrées, les places ne reviennent plus au dernier arrivé au salon (B3).
function rulSeatOf(s, id) {
  const k = Array.isArray(s.seat) ? s.seat[id] : -1
  return typeof k === 'number' && k >= 0 ? k : id
}

// ===== Tapis roulants (avenant A19) =====
// Case où le tapis porte ce qui est en i (la suivante du même segment), ou -1 : en bout de segment, rien n'avance.
function rulBeltNext(s, i) {
  const k = s.belt ? s.belt[i] : 0
  if (!(k > 0)) return -1
  const c = i % s.cols + BELT_DIRS[k][0]
  const r = Math.floor(i / s.cols) + BELT_DIRS[k][1]
  return terIn(s, c, r) && s.belt[terIdx(s, c, r)] === k ? terIdx(s, c, r) : -1
}

// Un pas des tapis pour `who` ('p' joueurs, 'b' pétards immobiles non allumés, 'i' butin ; tout par défaut) : chacun
// passe à la case suivante si elle est libre (un joueur y ramasse l'objet). Du bout de chaque segment vers son début,
// pour qu'une file avance d'un bloc. b.belt marque un pétard porté (LIVRAISON). Rend [{ k, id, from, to }] à animer.
function rulBeltStep(s, a, who) {
  const w = typeof who === 'string' ? who : 'pbi'
  const cells = []
  for (let i = 0; s.belt && i < s.belt.length; i++) {
    if (!(s.belt[i] > 0)) continue
    let d = 0
    for (let j = rulBeltNext(s, i); j >= 0 && d < s.belt.length; j = rulBeltNext(s, j)) d++
    cells.push([d, i])
  }
  cells.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] })
  const moves = []
  for (let n = 0; n < cells.length; n++) {
    const i = cells[n][1]
    const j = rulBeltNext(s, i)
    if (j < 0) continue
    const c = i % s.cols
    const r = (i - c) / s.cols
    const nc = j % s.cols
    const nr = (j - nc) / s.cols
    const bi = rulBombAt(s, c, r)
    const b = bi >= 0 ? s.bombs[bi] : null
    if (w.indexOf('b') >= 0 && b && b.lit < 0 && !b.vx && !b.vy && terEmpty(s, nc, nr)) {
      b.c = nc; b.r = nr; b.x = nc; b.y = nr; b.belt = true
      moves.push({ k: 'b', id: bi, from: i, to: j })
    }
    const id = terPlayerAt(s, c, r)
    if (w.indexOf('p') >= 0 && id >= 0 && terFree(s, nc, nr)) {
      const p = s.pl[id]
      p.c = nc; p.r = nr; p.x = nc; p.y = nr
      moves.push({ k: 'p', id: id, from: i, to: j })
      rulPick(s, a, id)
    }
    if (w.indexOf('i') >= 0 && s.items[i] !== IT_NONE && terEmpty(s, nc, nr)) {
      s.items[j] = s.items[i]
      s.items[i] = IT_NONE
      moves.push({ k: 'i', id: -1, from: i, to: j })
    }
  }
  return moves
}

// Temps réel (Arcade, Aventure) : toutes les BELT_STEP_SECONDS, pétards immobiles et butin avancent d'une case ; les
// marcheurs sont portés en continu par rulBeltCarry.
function rulBeltBeat(s, a) {
  if (s.belt && s.n % BELT_BEAT === 0) rulBeltStep(s, a, 'bi')
}

// Poussée d'un tapis sur un marcheur en temps réel, après son pas (A19). go : sens de sa marche dans DIRS (-1 immobile),
// speed : sa vitesse en cases/s ; open(c, r, strict) : il peut y entrer (strict : sans autre joueur, bien qu'à la marche
// on se traverse) ; step(d, dist) le déplace sur les couloirs du mode. Immobile, il est porté ; dans le sens ou à
// contre-sens, sa marche passe à BELT_SPEED_WITH ou BELT_SPEED_AGAINST fois sa vitesse, jamais arrêtée ; en travers, il
// descend du tapis, sauf contre un mur (pousser le mur tiendrait tête au tapis). En bout de segment, devant un obstacle,
// un pétard ou un autre joueur, il n'est plus porté que jusqu'au centre de sa case. Rend vrai s'il a bougé.
// NOTE 2026-11 : porté en continu, à 1 / BELT_STEP_SECONDS cases/s : sauter d'une case comme pétards et butin le ferait
// disparaître de sous la croix au milieu d'un pas, et casserait l'aide aux coins.
function rulBeltCarry(s, a, id, go, speed, open, step) {
  const p = s.pl[id]
  const k = s.belt ? s.belt[terIdx(s, p.c, p.r)] : 0
  if (!(k > 0)) return false
  const v = BELT_DIRS[k]
  let dist = a.dt / BELT_STEP_SECONDS
  if (go >= 0) {
    const along = DIRS[go][0] * v[0] + DIRS[go][1] * v[1]
    if (along === 0 && open(p.c + DIRS[go][0], p.r + DIRS[go][1], false)) return false
    if (along !== 0) dist = speed * a.dt * Math.abs((along > 0 ? BELT_SPEED_WITH : BELT_SPEED_AGAINST) - 1)
  }
  if (rulBeltNext(s, terIdx(s, p.c, p.r)) < 0 || !open(p.c + v[0], p.r + v[1], true)) {
    dist = Math.min(dist, v[0] !== 0 ? (p.c - p.x) * v[0] : (p.r - p.y) * v[1])
  }
  return dist > BELT_EPS && step(BELT_TO_DIR[k], dist) > 0
}

// ===== Techniques nommées (avenant A10) : un détecteur qui lit les vagues, sans changer aucune règle =====
// Tout est compté dans p.stats.tech (indices de TECH_NAMES) et p.stats.style, à part du score. Un auteur ne voit
// qu'un nom par vague, celui qui vaut le plus de style ; les autres sont comptés en silence.

// Au début de la vague, joueur par joueur : ses 4 cases voisines sont-elles toutes fermées (pilier, caisse, pierre,
// pétard ou bord) ? La vague casse des caisses : PIEGE lit la grille d'avant, d'où cette pré-passe.
function rulTechTrapAll(s) {
  const out = []
  for (let id = 0; id < s.pl.length; id++) out.push(rulTechTrap(s, id))
  return out
}

function rulTechTrap(s, id) {
  const p = s.pl[id]
  if (!p || !p.alive || p.ghost) return false
  return rulTechShut(s, p.c, p.r)
}

// Avenant A10 : en coop, un monstre compte comme adversaire pour PIEGE, lu sur la même grille d'avant la vague
// (indices de s.adv.mons, comme les victimes de rulTechVictims). Le boss, sur deux cases, n'y entre pas.
function rulTechTrapMons(s) {
  const mons = rulCoop(s) && s.adv && Array.isArray(s.adv.mons) ? s.adv.mons : []
  return mons.map(function (m) { return !m.dead && rulTechShut(s, Math.round(m.x), Math.round(m.y)) })
}

// Les 4 cases voisines de (c0, r0) sont-elles toutes fermées : pilier, caisse, pierre, pétard ou bord ?
function rulTechShut(s, c0, r0) {
  for (let d = 0; d < DIRS.length; d++) {
    const c = c0 + DIRS[d][0]
    const r = r0 + DIRS[d][1]
    if (!terIn(s, c, r)) continue
    if (s.grid[terIdx(s, c, r)] !== CELL_FLOOR) continue
    if (rulBombAt(s, c, r) < 0) return false
  }
  return true
}

// Plateau (DERNIER MOT) : pastille de chaque pétard de la vague, lue dans s.plaLast (A5, aligné sur s.bombs) avant
// que la vague ne retire les partants de la liste. Ailleurs, rien.
function rulTechLastOf(s, going) {
  const out = []
  if (s.v !== 'plateau' || !Array.isArray(s.plaLast)) return out
  for (let k = 0; k < going.length; k++) {
    const at = s.bombs.indexOf(going[k])
    out.push(at >= 0 && typeof s.plaLast[at] === 'number' ? s.plaLast[at] : -1)
  }
  return out
}

// Compte une technique sans la montrer : réussites, style, défi de la manche (A14). Rend le style gagné.
function rulTechCount(s, a, id, k, n) {
  const p = s.pl[id]
  if (!p || k < 0 || k >= TECH_NAMES.length) return 0
  const style = k === TECH_CHAIN ? Math.min(TECH_STYLE_MAX, TECH_STYLE[k] + (n || 0) - TECH_CHAIN_MIN) : TECH_STYLE[k]
  if (!Array.isArray(p.stats.tech)) p.stats.tech = new Array(TECH_NAMES.length).fill(0)
  p.stats.tech[k] += 1
  p.stats.style = (p.stats.style || 0) + style
  metDareCheck(s, a, id, k)
  return style
}

// Nomme une technique au-dessus de la case (c, r), à la couleur de l'auteur, et la compte. La série de la manche
// monte d'un cran (a.sfx('coin', k), un son par pas au plus, H2) et les flammes de l'auteur nées à cette vague
// prennent l'étoile à sa couleur (f.tk). n : le compte de CHAINE ; seen : CHAINE déjà comptée, seulement remontrée.
function rulTechAward(s, a, id, k, c, r, n, seen) {
  if (!s.pl[id] || !a.players[id]) return
  if (!seen) rulTechCount(s, a, id, k, n)
  const L = terLayout(s, a)
  const name = k === TECH_CHAIN ? TECH_NAMES[k] + ' ' + n : TECH_NAMES[k]
  // NOTE 2026-11 : né au milieu de la case, le nom montait à travers le pseudo de l'auteur, de la même couleur, et
  // aucun des deux ne se lisait ; il naît au-dessus du pseudo (fond de 9 px, posé à TAG_DY case du centre).
  a.popup(terCellX(L, c), terCellY(L, r) - L.cell * TAG_DY - 14, name, a.players[id].color)
  if (!Array.isArray(s.techRun)) s.techRun = new Array(s.pl.length).fill(0)
  s.techRun[id] = Math.min(TECH_RUN_MAX, (s.techRun[id] || 0) + 1)
  if (s.techSnd !== a.frame) {
    s.techSnd = a.frame
    rulSfx(s, a, 'coin', s.techRun[id])
  }
  for (let i = 0; i < s.flames.length; i++) {
    if (s.flames[i].w === s.wave && s.flames[i].o === id) s.flames[i].tk = true
  }
}

// ECRASE (Plateau, Arcade) : la pierre tombe sur la victime alors qu'un pétard d'un autre joueur, sur une case voisine,
// lui fermait la sortie. Appelé par rulStone avant l'élimination ; le premier pétard dans l'ordre de DIRS l'emporte.
function rulTechCrush(s, a, victim) {
  const p = s.pl[victim]
  if (!p || rulCoop(s)) return
  for (let d = 0; d < DIRS.length; d++) {
    const bi = rulBombAt(s, p.c + DIRS[d][0], p.r + DIRS[d][1])
    if (bi < 0) continue
    const o = s.bombs[bi].owner
    if (o < 0 || o === victim || !s.pl[o]) continue
    rulTechAward(s, a, o, TECH_CRUSH, p.c, p.r)
    return
  }
}

// Victimes de la vague : { id, i, dead }. Les joueurs qui ont perdu une vie (hit.vics) ; en coop, où un allié ne
// compte jamais, les monstres et le boss touchés à la place (id -1 - k, boss -100), lus sans rien changer.
function rulTechVictims(s, hit) {
  if (!rulCoop(s)) return hit.vics
  const out = []
  const mons = s.adv && Array.isArray(s.adv.mons) ? s.adv.mons : []
  for (let k = 0; k < mons.length; k++) {
    const m = mons[k]
    const c = Math.round(m.x)
    const r = Math.round(m.y)
    if (m.dead || m.inv > 0 || m.hide > 0 || !terIn(s, c, r) || hit.who[terIdx(s, c, r)] === null) continue
    out.push({ id: -1 - k, i: terIdx(s, c, r), dead: false })
  }
  const B = s.adv ? s.adv.boss : null
  if (B && terIn(s, B.c, B.r) && hit.who[terIdx(s, B.c, B.r)] !== null) out.push({ id: -100, i: terIdx(s, B.c, B.r), dead: false })
  return out
}

// Fin de rulWave : lit ce que la vague a fait et nomme les techniques (tableau « Techniques à découvrir »).
// REGICIDE et AMORTI viennent de l'Arcade, ECRASE de rulStone : tous passent par rulTechAward.
function rulTechScan(s, a, going, hit) {
  const n = s.pl.length
  const cand = []
  for (let id = 0; id < n; id++) cand.push([])
  // Une technique au plus par auteur et par vague, quel que soit le nombre de victimes.
  const add = function (id, k, nn) {
    if (id < 0 || id >= n || !s.pl[id] || cand[id].some(function (x) { return x[0] === k })) return
    cand[id].push([k, nn || 0])
  }
  const rt = s.v !== 'plateau'
  const foes = []
  const touched = []
  for (let id = 0; id < n; id++) { foes.push([]); touched.push([]) }
  const vics = rulTechVictims(s, hit)
  for (let v = 0; v < vics.length; v++) {
    const V = vics[v]
    const bk = hit.bk[V.i] || []
    for (let j = 0; j < bk.length; j++) {
      const b = going[bk[j]]
      const o = b.owner
      // Le tireur d'un pétard poussé est le pousseur ; se toucher soi-même à travers un passage ne se nomme pas.
      const shooter = b.kick >= 0 ? b.kick : o
      if (b.kick >= 0 && b.kick !== V.id) add(b.kick, TECH_KICK)
      if (b.portal && shooter !== V.id) add(shooter, TECH_PORTAL)
      // NOTE 2026-11 (A9, A10) : REGICIDE est un candidat comme les autres, pour un seul nom par vague et par auteur ;
      // arcBounty paie ensuite ce même auteur (le pousseur, pas le poseur d'un pétard poussé).
      if (s.v === 'arcade' && s.arc && V.dead && V.id >= 0 && V.id === s.arc.crown && !(s.arc.regicideBy >= 0) &&
        shooter >= 0 && shooter !== V.id && s.pl[shooter]) {
        s.arc.regicideBy = shooter
        add(shooter, TECH_REGICIDE)
      }
      if (b.drop >= 0 && b.drop !== V.id) add(b.drop, TECH_CANON)
      if (b.litBy >= 0 && o >= 0 && b.litBy !== o && o !== V.id && b.litBy !== V.id) add(b.litBy, TECH_RELAY)
      if (o < 0 || o === V.id || !s.pl[o]) continue
      // LIVRAISON (A19) : un pétard porté par un tapis élimine un adversaire, ou touche un monstre en coop.
      if (b.belt && (V.dead || V.id < 0)) add(o, TECH_DELIVERY)
      if (foes[o].indexOf(V.id) < 0) foes[o].push(V.id)
      if (touched[o].indexOf(bk[j]) < 0) touched[o].push(bk[j])
      const age = s.n - b.t0
      if (rt ? age < TECH_FAST_RT * FPS : b.fuse0 === 0 && age === 0) add(o, TECH_FAST)
      if (b.slide) add(o, TECH_SLIDE)
      if (hit.kind[V.i] === 3) add(o, TECH_BARS)
      if (V.id >= 0 ? hit.trap[V.id] : V.id > -100 && hit.mtrap[-1 - V.id]) add(o, TECH_TRAP)
      if (!rt && hit.last[bk[j]] === V.id) add(o, TECH_LAST)
      // Revenant d'Arcade (p.ghost) ou du Plateau (fiche s.plaGhost, sans p.ghost : A7).
      const ghost = s.pl[o].ghost || (!s.pl[o].alive && !!s.plaGhost && !!s.plaGhost[o])
      if (V.dead && V.id >= 0 && ghost && s.pl[o].outBy === V.id) add(o, TECH_REVENGE)
    }
  }
  // again[o] : compte de CHAINE déjà nommé dans cette chaîne ; la chaîne qui continue remontre « CHAINE n » et ajoute
  // l'écart de style, sans compter une nouvelle réussite (A10 : 1, +1 par pétard au-delà de 3, 5 au plus).
  const again = new Array(n).fill(0)
  const chainStyle = function (m) { return Math.min(TECH_STYLE_MAX, TECH_STYLE[TECH_CHAIN] + m - TECH_CHAIN_MIN) }
  for (let o = 0; o < n; o++) {
    // Record « touchés dans une même vague » (A17) : le compte exact, maximum de la manche.
    if (foes[o].length > 0) s.pl[o].stats.wave = Math.max(s.pl[o].stats.wave || 0, foes[o].length)
    if (foes[o].length >= 3) add(o, TECH_TRIPLE)
    else if (foes[o].length === 2) add(o, TECH_DOUBLE)
    if (touched[o].length > 0 && rulTechSync(s, going, o, touched[o])) add(o, TECH_SYNC)
    const ch = s.chain
    if (ch && ch.waves >= 2 && ch.cnt && ch.cnt[o] >= TECH_CHAIN_MIN && ch.cnt[o] > ch.told[o]) {
      again[o] = ch.told[o]
      ch.told[o] = ch.cnt[o]
      add(o, TECH_CHAIN, ch.cnt[o])
    }
  }
  rulTechClose(s, going, hit, add)
  for (let id = 0; id < n; id++) {
    if (cand[id].length === 0) continue
    let best = 0
    const styleOf = function (x) { return x[0] === TECH_CHAIN ? TECH_STYLE[x[0]] + x[1] - TECH_CHAIN_MIN : TECH_STYLE[x[0]] }
    for (let j = 1; j < cand[id].length; j++) if (styleOf(cand[id][j]) > styleOf(cand[id][best])) best = j
    const raise = function (x) {
      const up = x[0] === TECH_CHAIN && again[id] > 0
      if (up) s.pl[id].stats.style = (s.pl[id].stats.style || 0) + chainStyle(x[1]) - chainStyle(again[id])
      return up
    }
    for (let j = 0; j < cand[id].length; j++) {
      if (j !== best && !raise(cand[id][j])) rulTechCount(s, a, id, cand[id][j][0], cand[id][j][1])
    }
    const seen = raise(cand[id][best])
    const p = s.pl[id]
    // NOTE 2026-11 : le revenant du Plateau n'a pas de p.x sur le liseré (fiche s.plaGhost, A7) ; sans ce cas, son nom
    // s'écrivait sur la case où il était tombé. On le pose sur la case de la grille la plus proche de sa place.
    const G = !p.alive && s.plaGhost ? s.plaGhost[id] : null
    const at = G ? arcRimPos(s, G.t) : [Math.round(p.x), Math.round(p.y)]
    rulTechAward(s, a, id, cand[id][best][0], a.clamp(at[0], 0, s.cols - 1), a.clamp(at[1], 0, s.rows - 1),
      cand[id][best][1], seen)
  }
}

// SYNCHRO : deux pétards de o, posés à des tours différents (en temps réel, à TECH_SYNC_GAP d'écart au moins), partent
// dans cette vague par leur propre mèche, sans chaîne entre eux, et l'un d'eux au moins touche un adversaire.
function rulTechSync(s, going, o, touched) {
  const gap = s.v === 'plateau' ? 1 : Math.round(TECH_SYNC_GAP * FPS)
  for (let x = 0; x < going.length; x++) {
    const bx = going[x]
    if (bx.owner !== o || bx.litBy !== NO_OWNER || bx.fuse > 0) continue
    for (let y = x + 1; y < going.length; y++) {
      const by = going[y]
      if (by.owner !== o || by.litBy !== NO_OWNER || by.fuse > 0) continue
      if (Math.abs(bx.t0 - by.t0) < gap) continue
      if (touched.indexOf(x) >= 0 || touched.indexOf(y) >= 0) return true
    }
  }
  return false
}

// AU RAS, la technique défensive : un bras du souffle d'un autre s'arrête par sa portée sur la case voisine de la
// sienne, et la case du joueur n'a rien pris de la vague.
function rulTechClose(s, going, hit, add) {
  for (let k = 0; k < going.length; k++) {
    const b = going[k]
    for (let d = 0; d < DIRS.length; d++) {
      const tc = b.c + DIRS[d][0] * b.range
      const tr = b.r + DIRS[d][1] * b.range
      const nc = tc + DIRS[d][0]
      const nr = tr + DIRS[d][1]
      if (!terIn(s, tc, tr) || !terIn(s, nc, nr)) continue
      const ti = terIdx(s, tc, tr)
      if (!hit.bk[ti] || hit.bk[ti].indexOf(k) < 0 || hit.who[terIdx(s, nc, nr)] !== null) continue
      const id = terPlayerAt(s, nc, nr)
      if (id >= 0 && id !== b.owner) add(id, TECH_CLOSE)
    }
  }
}

// ===== Plateau (tour par tour, fidèle au MATLAB) : DESIGN §5, inventaires C1, C2, C3 =====
// Le SDK tient l'ordre des tours, le chrono et le bandeau ; ce module, les pas, la pose et la fin du tour en trois
// temps. p.c et p.r sont la case logique, qui change dès le début d'un pas comme au MATLAB (C2-017) ; p.x et p.y
// suivent l'animation. Fin de partie par metSettle, sons par rulSfx (H2, budget commun).

// NOTE 2026-11 (A23) : le pas reprend une allure naturelle de 0,2 s ; 0,15 s compensait le temps d'animation
// compté dans le chrono, que a.holdTurn ne compte plus.
const PLA_STEP_SECONDS = 0.2
const PLA_STEP = Math.round(PLA_STEP_SECONDS * FPS)
const PLA_REPEAT = Math.round(REPEAT_SECONDS * FPS)
const PLA_WAVE = Math.round(WAVE_SECONDS * FPS)
const PLA_FLAME = Math.round(FLAME_SECONDS * FPS)
const PLA_STONE = Math.round(STONE_FALL_SECONDS * FPS)
// M8 v1.7 : la fin d'un tour dure 3 s au plus ; une longue chaîne resserre ses vagues pour y tenir.
const PLA_MAX_WAIT = 3 * FPS
const PLA_TAIL = Math.max(PLA_FLAME, PLA_STONE)
const PLA_QUEUE_MAX = 4
const PLA_SLIDE_GUARD = 64
const PLA_AXIS = 0.5
const PLA_TELL = 'A PETARD B FIN'
const PLA_SALUTE = 'LES IA SALUENT'
// Le salut des robots se voit (suie dorée, annonce) avant que le BILAN ne couvre le terrain.
const PLA_SALUTE_SECONDS = 2.5
// Rideau de pierres de fin de partie : pause avant la première pierre (C3-043), puis une case par pas.
const PLA_CURTAIN_PAUSE = 1
// A7 : le revenant a un tour court que le jeu ferme lui-même (a.limitTurn le montre au bandeau), 4 pas sur le
// liseré et un pétard fantôme plus faible qu'un vrai (portée 1, mèche 2, 3 cases au plus), un lancer tous les 2 tours.
const PLA_GHOST_SECONDS = 4

// NOTE 2026-11 (A23) : à 6 joueurs au chrono de 16 s, 11 parties sur 24 dépassaient au pire les 1 800 s du mode et
// finissaient sur le classement du moment (metUpdate), sans dernier debout ; à 8 places, c'est pire. À PLA_RUSH_SECONDS
// de la fin, les pierres tombent à chaque tour, revenants compris, et le tour passe à PLA_RUSH_TURN s. Une pierre par
// tour, 113 cases de sol au plus (13 × 11) : un tour de revenant dure 4 s ; un tour vivant, 4 s de chrono plus 3 s de
// fin de tour (a.endTurn), soit 791 s pour 113 tours, mais le gel du chrono (plaHoldSync, a.holdTurn) reste actif et
// le noyau l'admet jusqu'à 8 s par tour : au pire 15 s par tour et 1 695 s, au-delà des 900 s. La limite du mode
// tranche alors au classement du moment (metUpdate) ; un pas n'en gèle que PLA_STEP_SECONDS.
const PLA_RUSH_SECONDS = 900
const PLA_RUSH_TURN = 4
const PLA_GHOST_STEPS = 4
const PLA_GHOST_REACH = 3
const PLA_GHOST_RANGE = 1
const PLA_GHOST_FUSE = 2
const PLA_GHOST_RELOAD = 2
const PLA_TELL_GHOST = 'TU ES UN REVENANT'
// A8 : au Plateau, le dernier noirci a 1 s de ralenti (drwSlow compte la même durée).
const PLA_SLOW = FPS

// A7, A8 : s.plaGhost[id] est la fiche du revenant { t point du liseré (arcRimPos), cd tours de recharge, used
// retour déjà pris, by qui l'a noirci (-1 après la vengeance), steps pas restants, told } ; un revenant du Plateau
// n'a pas p.ghost (c'est la fiche, avec !p.alive, que lisent le dessin et les robots). s.plaGhostT : pas restants du
// tour fantôme. s.plaSlow { t, c, r, winner, ko } : ralenti du dernier noirci. s.plaDuel { t } : FACE A FACE annoncé.
function plaEnsure(s, a) {
  if (s.plaQueue) return
  s.plaGhost = new Array(a.players.length).fill(null)
  s.plaGhostT = 0
  s.plaSlow = null
  s.plaDuel = null
  s.plaCur = -1
  s.plaLive = false
  // NOTE 2026-11 : s.plaTick compte tous les tours joués, revenants compris ; c'est la clé de sortie du Plateau
  // (rulEliminate). s.n ne compte que les tours des vivants : une pierre de la mort subite tombée au tour d'un
  // revenant rangeait son écrasé ex aequo avec ceux du tour vivant d'avant.
  s.plaTick = 0
  s.plaMove = null
  s.plaQueue = []
  s.plaHold = { d: -1, t: 0 }
  s.plaRes = null
  s.plaReach = []
  s.plaTold = new Array(a.players.length).fill(false)
  s.plaHumans = 0
  for (let i = 0; i < a.players.length; i++) if (!a.players[i].bot) s.plaHumans += 1
  s.plaOrder = new Array(a.players.length).fill(0)
  s.plaLast = []
  plaTableInit(s)
}

// Case où l'on peut entrer (terFree), sauf que le joueur `id` ne se bloque pas lui-même : il a quitté sa case de
// départ quand on calcule où mène un pas suivant.
function plaFreeFor(s, c, r, id) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR || rulBombAt(s, c, r) >= 0) return false
  const who = terPlayerAt(s, c, r)
  return who < 0 || who === id
}

// Sortie libre du passage de (c, r), en indice de case, ou -1 : un passage dont la sortie est prise se comporte comme
// une case normale (C2-037, C2-119).
function plaExit(s, c, r, id) {
  const exit = terPortalExit(s, c, r)
  if (exit < 0) return -1
  const ec = exit % s.cols
  return plaFreeFor(s, ec, (exit - ec) / s.cols, id) ? exit : -1
}

// Case où finit un pas lancé de (c, r) vers d, sans les effets (objets, dalles) : passage pris si sa sortie est libre,
// puis arrêt (C2-040) ; sur la glace, glissade jusqu'à la butée (C2-041, C2-042, C2-044). -1 si le pas est refusé.
function plaLand(s, c, r, d, id) {
  let x = c + DIRS[d][0]
  let y = r + DIRS[d][1]
  if (!plaFreeFor(s, x, y, id)) return -1
  for (let guard = 0; guard < PLA_SLIDE_GUARD; guard++) {
    const exit = plaExit(s, x, y, id)
    if (exit >= 0) return exit
    const nx = x + DIRS[d][0]
    const ny = y + DIRS[d][1]
    if (!terIce(s, x, y) || !plaFreeFor(s, nx, ny, id)) break
    x = nx
    y = ny
  }
  return terIdx(s, x, y)
}

// Cases que le joueur du tour atteint encore avec ses pas restants, par un parcours en largeur sur les pas entiers
// (glissades et passages compris) : draw les éclaire faiblement (DESIGN §5).
function plaReach(s, id) {
  s.plaReach = []
  const p = s.pl[id]
  if (!p || !p.alive || p.movesLeft <= 0) return
  const dist = new Array(s.grid.length).fill(-1)
  const start = terIdx(s, p.c, p.r)
  dist[start] = 0
  const todo = [start]
  for (let k = 0; k < todo.length && k < GRID_MAX_CELLS; k++) {
    const i = todo[k]
    if (dist[i] >= p.movesLeft) continue
    const c = i % s.cols
    for (let d = 0; d < DIRS.length; d++) {
      const j = plaLand(s, c, (i - c) / s.cols, d, id)
      if (j < 0 || dist[j] >= 0) continue
      dist[j] = dist[i] + 1
      todo.push(j)
      s.plaReach.push(j)
    }
  }
}

// A7 : fiche du revenant id (noirci, pas encore revenu), ou null.
function plaGhostOf(s, id) {
  const p = s.pl[id]
  return p && !p.alive && s.plaGhost && s.plaGhost[id] ? s.plaGhost[id] : null
}

// A5 : joueurs qui auront la main, dans l'ordre, après le joueur du tour (lui en dernier s'il est encore en jeu).
// C'est la règle du SDK : ordre des id ; les revenants gardent leur tour (A7), et `live` ne garde que les vivants,
// dont les fins de tour sont seules à faire baisser les mèches. Un téléphone déconnecté, que le SDK saute aussi, ne
// se voit pas d'ici : le chiffre peut alors avancer d'un cran trop tôt.
// NOTE 2026-11 (A22) : l'ordre des id se lit dans le sens tiré par le noyau, décroissant quand a.turn.dir vaut -1.
function plaRing(s, a, live) {
  const n = a.players.length
  const ring = []
  if (s.plaCur < 0) return ring
  for (let d = 1; d <= n; d++) {
    const id = ((s.plaCur + d * plaDir(a)) % n + n) % n
    const p = s.pl[id]
    if (p && (p.alive || (!live && plaGhostOf(s, id)))) ring.push(id)
  }
  return ring
}

// A5 : dans combien de tours joue chaque id : 1 pour le suivant, n pour le joueur du tour (il rejoue dans n tours),
// 0 hors du tour. L'habitué comptait l'ordre de tête ; le panneau le montre à tous (E11, M7).
function plaOrder(s, a) {
  const out = new Array(a.players.length).fill(0)
  const ring = plaRing(s, a, false)
  for (let k = 0; k < ring.length; k++) out[ring[k]] = k + 1
  return out
}

// A5 : id du vivant à la fin du tour duquel part le pétard b, ou -1. La mèche baisse à chaque fin de tour d'un vivant
// et part à 0 (C2-087) : une mèche f part à la (f + 1)-ième de ces fins, celle du tour en cours comprise s'il est à un
// vivant et que ses mèches n'ont pas encore baissé (s.plaRes.done). Les tours des revenants ne comptent pas (A7). Une
// chaîne peut le faire partir plus tôt : la pastille dit la mèche, comme le chiffre affiché.
function plaLastBefore(s, a, b) {
  if (s.plaCur < 0) return -1
  const f = b.lit >= 0 ? 0 : Math.max(0, b.fuse)
  const ends = plaRing(s, a, true)
  const me = s.pl[s.plaCur]
  // plaRing range le joueur du tour en dernier : la fin de son tour, encore à venir, passe en tête.
  if (me && me.alive && !(s.plaRes && s.plaRes.done) && ends.length > 0) ends.unshift(ends.pop())
  return ends.length > 0 ? ends[f % ends.length] : -1
}

// A5 : rangés dans l'état au début de chaque tour et à chaque changement de s.bombs (pose, dalle, vague, pierre) :
// s.plaLast[k] est la pastille de s.bombs[k] et reste aligné sur la liste.
function plaPlan(s, a) {
  s.plaOrder = plaOrder(s, a)
  s.plaLast = []
  for (let k = 0; k < s.bombs.length; k++) s.plaLast.push(plaLastBefore(s, a, s.bombs[k]))
  s.plaBeltIn = plaBeltIn(s, a)
}

// Début d'un tour (C1-066, C1-067). Pendant les enjeux ou le bilan, le tour du SDK tourne à vide.
// NOTE 2026-11 : s.n compte les tours joués, pas a.turn.number : les tours que le chrono du SDK mange pendant
// l'écran des enjeux ne comptent pas. À leur fin, la méta relance le tour en cours par a.keepTurn(0) (RACCORDS 1) :
// turnStart revient alors en phase play, et c'est ce tour-là qui se joue (s.plaLive).
function plaTurnStart(s, a, p) {
  plaEnsure(s, a)
  // NOTE 2026-11 : une fin de tour réglée par la méta au bout du temps ne se rejoue pas après le BILAN : scores et
  // sorties auraient bougé après les gains et les sauvegardes.
  if (s.plaRes) { if (s.meta && s.meta.settled) s.plaRes = null; else plaRushResolve(s, a) }
  if (s.plaMove) plaRushMove(s, a)
  s.plaQueue = []
  s.plaHold = { d: -1, t: 0 }
  s.plaReach = []
  s.plaGhostT = 0
  s.plaCur = p && s.pl[p.id] ? p.id : -1
  s.plaLive = s.plaCur >= 0 && s.phase === PH_PLAY && !(s.plaSaluteT > 0) && !s.curtain
  plaTableStart(s, a)
  plaPlan(s, a)
  if (s.plaLive && !s.plaRush && a.timeLeft < PLA_RUSH_SECONDS + MET_BILAN_SECONDS + MET_TIME_MARGIN) {
    s.plaRush = true
    rulHurryStones(s, a, s.deadline)
    metQueue(s, 'MORT SUBITE', rulFxColor('fire'))
  }
  if (s.plaLive && s.plaRush) a.limitTurn(PLA_RUSH_TURN)
  if (s.plaCur < 0) return
  const me = s.pl[p.id]
  me.movesLeft = me.moves
  if (!s.plaLive) return
  s.plaTick += 1
  const G = plaGhostOf(s, p.id)
  if (G) { plaGhostStart(s, a, p, G); return }
  s.n += 1
  plaReach(s, p.id)
  if (!p.bot && !s.plaTold[p.id]) {
    s.plaTold[p.id] = true
    a.tell(p, PLA_TELL)
  }
}

// A7 : début d'un tour de revenant. s.n n'avance pas : ses tours ne comptent ni pour les mèches ni pour les pierres,
// et le compte des tours des vivants reste celui du MATLAB. Recharge d'un cran, 4 pas, chrono ramené à 4 s (SDK-3,
// a.limitTurn) ; le jeu ferme quand même le tour au bout de ce temps (s.plaGhostT), le chrono choisi pouvant être plus
// court. Le premier tour fantôme dit au joueur ce qu'il est devenu (B8), à la place de l'ancien « SPECTATEUR ».
function plaGhostStart(s, a, p, G) {
  G.cd = Math.max(0, G.cd - 1)
  G.steps = PLA_GHOST_STEPS
  s.plaGhostT = PLA_GHOST_SECONDS * FPS
  a.limitTurn(PLA_GHOST_SECONDS)
  if (!p.bot && !G.told) {
    G.told = true
    a.tell(p, PLA_TELL_GHOST)
  }
}

// Chrono tombé (C1-081) : le tour finit comme sur B, les pas restants sont perdus ; le SDK passe la main et garde
// l'attente demandée ici (M6 : le coup par défaut est de passer, comme le MATLAB). Hors d'un tour joué (enjeux,
// bilan), rien : le SDK passe la main sans attente (RACCORDS 1).
function plaTimeout(s, a, p) {
  plaEnsure(s, a)
  if (s.plaLive && s.phase === PH_PLAY && p && p.id === s.plaCur) plaEndTurn(s, a)
}

// NOTE 2026-11 : la relance du premier tour après les enjeux est passée à la méta (RACCORDS 1). Un tour ouvert
// pendant les enjeux ne se joue pas (s.plaLive) : un B pressé au pas même où ils finissent l'aurait clos, et son
// a.endTurn aurait remplacé le a.keepTurn(0) de la relance (le dernier appel du pas l'emporte).
function plaUpdate(s, a) {
  plaEnsure(s, a)
  // A8 : les pseudos du FACE A FACE ne se comptent qu'en phase de jeu, où le dessin les montre.
  if (s.plaDuel && s.plaDuel.t > 0 && s.phase === PH_PLAY) s.plaDuel.t -= 1
  // A8 : pendant le ralenti du dernier noirci, seuls les effets avancent (au quart, gameUpdate) : ni rideau, ni
  // salut, ni entrées. La partie est jouée, aucune fenêtre de réaction n'en dépend (C11).
  if (s.plaSlow && s.plaSlow.t > 0) { s.plaSlow.t -= 1; return }
  if (s.curtain) {
    s.curtain.t += 1
    if (s.curtain.t >= s.curtain.end) metSettle(s, a)
    return
  }
  if (s.plaSaluteT > 0) {
    s.plaSaluteT -= 1
    if (s.plaSaluteT === 0) plaFinish(s, a)
    return
  }
  if (s.phase === PH_RESOLVE) { plaResolveStep(s, a); return }
  plaTableTick(s)
  plaHoldSync(s, a)
  if (s.phase !== PH_PLAY || !s.plaLive || a.turn.resolving) return
  const id = s.plaCur
  if (id < 0 || !s.pl[id]) return
  if (plaGhostOf(s, id)) { plaGhostTurn(s, a, id); return }
  if (!s.pl[id].alive) return
  plaListen(s, a, a.players[id])
  // A19 : les commandes attendent que les tapis aient fini de porter.
  if (s.plaBelt) return
  if (s.plaMove) plaMoveStep(s, a)
  else if (s.plaQueue.length > 0) plaCommand(s, a, s.plaQueue.shift())
}

// A7 : un pas du tour d'un revenant. La croix l'avance d'un cran du liseré par appui (projetée sur le sens du bord où
// il se tient, comme en Arcade), 4 au plus ; A lance le pétard fantôme ; B, ou les 4 s écoulées, finit le tour. Un
// appui refusé se fait entendre (C8).
function plaGhostTurn(s, a, id) {
  const G = s.plaGhost[id]
  const pp = a.players[id]
  const d = plaDirOf(a.input(pp))
  if (d !== s.plaHold.d) {
    s.plaHold.d = d
    if (d >= 0 && !plaGhostStep(s, G, d)) rulSfx(s, a, 'blip')
  }
  if (a.pressed(pp, 'a') && !plaGhostThrow(s, a, id, G)) rulSfx(s, a, 'blip')
  s.plaGhostT -= 1
  if (a.pressed(pp, 'b') || s.plaGhostT <= 0) plaGhostEnd(s, a)
}

// Un cran du liseré dans la direction d, ou false : pas épuisés, ou croix vers l'intérieur ou l'extérieur du bord.
function plaGhostStep(s, G, d) {
  if (!(G.steps > 0)) return false
  const len = arcRimLen(s)
  const tangent = [[1, 0], [0, 1], [-1, 0], [0, -1]][arcRimPos(s, G.t)[2]]
  const along = DIRS[d][0] * tangent[0] + DIRS[d][1] * tangent[1]
  if (along === 0) return false
  G.t = (G.t + along + len) % len
  G.steps -= 1
  return true
}

// A7 : pétard fantôme lancé vers l'intérieur, sur la première case libre de sa rangée ou de sa colonne, à 3 cases au
// plus du liseré, une fois tous les 2 tours du revenant ; false si le lancer est refusé.
// NOTE 2026-11 : mèche de 2 au sens du MATLAB, comme tout pétard : elle part à la 3e fin de tour d'un vivant après le
// lancer (l'avenant écrit la 2e, en comptant autrement) ; le chiffre et la pastille d'A5 le montrent sur le pétard.
function plaGhostThrow(s, a, id, G) {
  if (G.cd > 0 || s.bombs.length >= MAX_BOMBS) return false
  const pos = arcRimPos(s, G.t)
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][pos[2]]
  let c = a.clamp(pos[0], 0, s.cols - 1)
  let r = a.clamp(pos[1], 0, s.rows - 1)
  for (let k = 0; k < PLA_GHOST_REACH && terIn(s, c, r); k++) {
    if (plaFreeFor(s, c, r, NO_OWNER)) {
      const b = rulNewBomb(s, c, r, id, PLA_GHOST_RANGE, PLA_GHOST_FUSE)
      b.pass = NO_OWNER
      b.ghost = true
      G.cd = PLA_GHOST_RELOAD
      rulSfx(s, a, 'shoot')
      plaPlan(s, a)
      return true
    }
    c += inward[0]
    r += inward[1]
  }
  return false
}

// A7 : fin d'un tour de revenant : rien ne part, aucune mèche ne baisse, aucune pierre ne tombe (sauf en mort
// subite) ; la main passe tout de suite au suivant.
function plaGhostEnd(s, a) {
  s.plaLive = false
  s.plaGhostT = 0
  s.plaQueue = []
  // Mort subite (A23) : le tour d'un revenant fait aussi tomber sa pierre, sinon les revenants rallongeaient la fin.
  if (s.plaRush && s.n >= s.deadline) {
    const out0 = s.order.length
    rulStone(s, a)
    const fell = s.order.slice(out0)
    // NOTE 2026-11 : un vivant écrasé ici sort comme à la fin d'un tour vivant (plaAfterWaves). Sans contrôle de fin
    // ni fiche de revenant, il recevait plus tard un tour vivant vide, et le dernier debout pouvait perdre sa victoire
    // (relecture : à 8, graines 1, 2 et 4, trois premiers ex aequo).
    if (fell.length > 0) {
      plaCheckEnd(s, a)
      if (s.curtain || s.plaSaluteT > 0) plaSlowStart(s, a, fell)
      else {
        plaGhostify(s, a)
        plaDuelCheck(s, a)
      }
    }
    // La pierre a pu écraser un pétard : les pastilles d'A5 se recalculent.
    plaPlan(s, a)
  }
  a.endTurn(0)
}

// Direction de la croix (indice de DIRS) ou -1 au neutre ; jamais de diagonale (C2-097).
function plaDirOf(inp) {
  const ax = Math.abs(inp.x)
  const ay = Math.abs(inp.y)
  if (ax < PLA_AXIS && ay < PLA_AXIS) return -1
  if (ax >= ay) return inp.x > 0 ? 0 : 1
  return inp.y > 0 ? 2 : 3
}

function plaPush(s, cmd) {
  if (s.plaQueue.length < PLA_QUEUE_MAX) s.plaQueue.push(cmd)
}

// Manette du joueur du tour : un pas au front montant d'une direction depuis le neutre, puis un toutes les 0,22 s
// tant qu'on la tient ; A et B au front montant (C7). Ce qui arrive pendant l'animation d'un pas attend, dans l'ordre.
function plaListen(s, a, pp) {
  const d = plaDirOf(a.input(pp))
  const hold = s.plaHold
  if (d !== hold.d) {
    hold.d = d
    hold.t = 0
    if (d >= 0) plaPush(s, { k: 'd', d: d })
  } else if (d >= 0) {
    hold.t += 1
    if (hold.t >= PLA_REPEAT && !s.plaMove && s.plaQueue.length === 0) {
      hold.t = 0
      plaPush(s, { k: 'd', d: d })
    }
  }
  if (a.pressed(pp, 'a')) plaPush(s, { k: 'a' })
  if (a.pressed(pp, 'b')) plaPush(s, { k: 'b' })
}

// Une commande : B finit le tour (C2-056) ; A pose sans coûter de pas ni finir le tour (C2-052) ; la croix fait un pas.
function plaCommand(s, a, cmd) {
  const id = s.plaCur
  if (cmd.k === 'b') plaEndTurn(s, a)
  else if (cmd.k === 'a') {
    if (rulPlace(s, a, id)) { plaReach(s, id); plaPlan(s, a) } else rulSfx(s, a, 'blip')
  }
  else plaStepStart(s, a, id, cmd.d)
}

// Un pas (C2-016, C2-017) : vers une case libre s'il reste des pas ; il en coûte un, glissade comprise (C2-042).
// Un pas refusé ne coûte rien (C2-045) ; le regard se tourne quand même vers la direction demandée.
function plaStepStart(s, a, id, d) {
  const p = s.pl[id]
  p.dir = d
  // NOTE 2026-11 : plus de son à chaque pas (H4), l'animation suffit ; un pas refusé, lui, se fait entendre (C8).
  if (p.movesLeft <= 0 || !plaFreeFor(s, p.c + DIRS[d][0], p.r + DIRS[d][1], id)) { rulSfx(s, a, 'blip'); return }
  p.movesLeft -= 1
  s.plaMove = { id: id, d: d, fc: p.c, fr: p.r, t: 0, warp: false }
  plaGlide(s, id, p.c + DIRS[d][0], p.r + DIRS[d][1], false)
}

// Lance l'animation vers (nc, nr) : la case logique change tout de suite (C2-017), la position affichée la rejoint en
// PLA_STEP_SECONDS ; un passage fait traverser le plateau dans le même temps, comme le MATLAB (C2-039).
// NOTE 2026-11 (A23) : chaque case glissée dure un pas, comme au MATLAB ; le chrono gelé (plaHoldSync) ne compte
// plus l'animation (C1-079, C2-010), la glissade trois fois plus rapide qui la compensait n'a plus lieu d'être.
function plaGlide(s, id, nc, nr, warp, dur) {
  const p = s.pl[id]
  const m = s.plaMove
  m.fc = p.c
  m.fr = p.r
  m.t = 0
  m.dur = dur || PLA_STEP
  m.warp = warp
  p.c = nc
  p.r = nr
  p.anim = m.dur
}

function plaMoveStep(s, a) {
  const m = s.plaMove
  const p = s.pl[m.id]
  m.t += 1
  const dur = m.dur || PLA_STEP
  const k = Math.min(1, m.t / dur)
  p.x = m.fc + (p.c - m.fc) * k
  p.y = m.fr + (p.r - m.fr) * k
  p.anim = Math.max(0, dur - m.t)
  if (m.t < dur) return
  plaArrive(s, a)
  if (!s.plaMove) plaReach(s, m.id)
}

// Arrivée sur une case, dans l'ordre du MATLAB (C2-043) : objet ramassé (C2-021, aussi en glissant ou au sortir d'un
// passage, C2-099), passage si sa sortie est libre (un seul par pas, sans glissade ensuite, C2-038, C2-040), dalle
// (C2-046, C2-100 : chaque arrivée compte, rester dessus non, C2-050), puis glissade si la glace porte plus loin.
// NOTE 2026-11 : la glissade se décide après la chute du pétard de dalle, qui peut donc l'arrêter (le MATLAB
// décidait avant, L825 contre L839).
function plaArrive(s, a) {
  const m = s.plaMove
  const p = s.pl[m.id]
  rulPick(s, a, m.id)
  if (!m.warp) {
    const exit = plaExit(s, p.c, p.r, m.id)
    if (exit >= 0) {
      const ec = exit % s.cols
      rulFx(s, 'warp', p.c, p.r, SPARK_SECONDS, m.id)
      rulFx(s, 'warp', ec, (exit - ec) / s.cols, SPARK_SECONDS, m.id)
      rulSfx(s, a, 'jump', 7)
      plaGlide(s, m.id, ec, (exit - ec) / s.cols, true)
      return
    }
  }
  if (s.floor[terIdx(s, p.c, p.r)] === FLOOR_TRAP && rulDrop(s, a, p.c, p.r)) plaPlan(s, a)
  const nx = p.c + DIRS[m.d][0]
  const ny = p.r + DIRS[m.d][1]
  if (!m.warp && terIce(s, p.c, p.r) && plaFreeFor(s, nx, ny, m.id)) {
    plaGlide(s, m.id, nx, ny, false)
    return
  }
  p.x = p.c
  p.y = p.r
  p.anim = 0
  s.plaMove = null
}

// Finit sur-le-champ le pas en cours, glissade comprise (chrono tombé au milieu d'une animation).
function plaRushMove(s, a) {
  for (let guard = 0; s.plaMove && guard < PLA_SLIDE_GUARD; guard++) {
    s.plaMove.t = PLA_STEP - 1
    plaMoveStep(s, a)
  }
  s.plaMove = null
}

// Nombre de vagues que fera la fin du tour, rejouée sans hasard sur une copie de la grille : seules les caisses
// cassées changent la portée des souffles suivants (C2-078), les objets tirés n'y jouent aucun rôle. Même lecture
// que rulWave : souffles sur la grille du début de la vague, anneau de barres, pétards touchés pour la suivante.
function plaCountWaves(s) {
  const sim = { cols: s.cols, rows: s.rows, grid: s.grid.slice(), floor: s.floor }
  const list = []
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    list.push({ c: b.c, r: b.r, range: b.range, pierce: b.pierce, lit: b.lit >= 0 || b.fuse <= 0, gone: false })
  }
  let waves = 0
  for (let guard = 0; guard < WAVE_GUARD; guard++) {
    const hit = new Array(sim.grid.length).fill(false)
    const bars = rulBarCells(sim)
    let going = 0
    for (let k = 0; k < list.length; k++) {
      const b = list[k]
      if (!b.lit || b.gone) continue
      b.gone = true
      going += 1
      const cells = rulBlast(sim, b)
      let ring = false
      for (let j = 0; j < cells.length; j++) {
        hit[cells[j][0]] = true
        if (sim.floor[cells[j][0]] === FLOOR_BAR) ring = true
      }
      if (ring) for (let j = 0; j < bars.length; j++) hit[bars[j]] = true
    }
    if (going === 0) break
    waves += 1
    for (let i = 0; i < hit.length; i++) if (hit[i] && sim.grid[i] === CELL_CRATE) sim.grid[i] = CELL_FLOOR
    for (let k = 0; k < list.length; k++) {
      if (!list[k].gone && hit[terIdx(sim, list[k].c, list[k].r)]) list[k].lit = true
    }
  }
  return waves
}

// Fin du tour (B ou chrono, C2-056, C2-058) en trois temps : (1) les pétards de mèche 0 partent par vagues de 0,3 s
// (C3-003) ; (2) les autres mèches baissent d'un cran (C3-008, C2-087) ; (3) une pierre tombe si s.n ≥ s.deadline
// (C3-014). La durée de l'animation est connue d'avance (plaCountWaves) et va telle quelle à a.endTurn (M8).
// NOTE 2026-11 : le MATLAB montrait chaque pétard 0,5 s, l'un après l'autre (C2-116, C3-006) ; une vague les fait
// partir ensemble, et une longue chaîne resserre ses vagues pour tenir dans les 3 s du SDK.
function plaEndTurn(s, a) {
  if (s.plaRes || s.phase !== PH_PLAY) return
  // A7 : le chrono tombé sur un tour de revenant ne fait ni vague, ni mèche, ni pierre.
  if (plaGhostOf(s, s.plaCur)) { plaGhostEnd(s, a); return }
  plaRushMove(s, a)
  plaTableStop(s)
  s.plaQueue = []
  s.plaReach = []
  const me = s.pl[s.plaCur]
  // C2-056 : les pas reviennent à leur nombre plein, celui que montre le panneau d'un joueur qui attend.
  if (me) me.movesLeft = me.moves
  const waves = plaCountWaves(s)
  const gap = waves > 0 ? a.clamp(Math.floor((PLA_MAX_WAIT - PLA_TAIL) / waves), 1, PLA_WAVE) : PLA_WAVE
  let end = s.n >= s.deadline ? PLA_STONE : 0
  if (waves > 0) end = Math.max((waves - 1) * gap + PLA_FLAME, waves * gap + end)
  end = Math.min(end, PLA_MAX_WAIT)
  s.plaRes = { t: 0, next: 0, gap: gap, end: end, waves: 0, done: false, out0: s.order.length }
  s.phase = PH_RESOLVE
  rulIgniteDue(s, a)
  plaResolveStep(s, a)
  a.endTurn(end / FPS)
}

// Un pas de la fin du tour : une vague quand son heure vient ; la chaîne éteinte, mèches, pierre et fin de partie ;
// la fin du tour se referme quand l'animation est jouée, au pas même où le SDK passe la main.
function plaResolveStep(s, a) {
  const R = s.plaRes
  if (!R) return
  if (!R.done && R.t >= R.next) {
    const going = R.waves < WAVE_GUARD ? rulWave(s, a) : 0
    if (going > 0) {
      R.waves += 1
      R.next = R.t + R.gap
      plaPlan(s, a)
    } else plaAfterWaves(s, a, R)
  }
  if (R.done && R.t >= R.end) plaCloseResolve(s)
  else R.t += 1
}

// Chaîne éteinte : mèches, pierre, retours des revenants (A7), contrôle de fin, puis ralenti du dernier noirci si la
// partie est jouée (A8), sinon les noircis du tour deviennent revenants et le duel s'annonce s'il le faut.
function plaAfterWaves(s, a, R) {
  R.done = true
  rulCountdown(s, a, 1)
  if (s.n >= s.deadline) rulStone(s, a)
  const fell = s.order.slice(R.out0)
  plaGhostReturn(s, a, fell)
  // Un pétard de revenant rend aussi un pétard à son lanceur, revenu ou non : le stock ne dépasse jamais la capacité.
  for (let id = 0; id < s.pl.length; id++) if (s.pl[id]) s.pl[id].stock = Math.min(s.pl[id].stock, s.pl[id].cap)
  plaCheckEnd(s, a)
  if (s.curtain || s.plaSaluteT > 0) plaSlowStart(s, a, fell)
  else {
    plaGhostify(s, a)
    plaDuelCheck(s, a)
  }
  plaPlan(s, a)
}

// A7 : un revenant dont le pétard vient de prendre la dernière vie de quelqu'un revient sur la case de sa victime, une
// seule fois par partie ; la victime devient revenante à son tour. S'il abat celui qui l'avait noirci, c'est la
// VENGEANCE et le crâne de son panneau s'efface (by = -1). outBy (socle) dit qui a pris la dernière vie : la flamme de
// la case, qu'un autre pétard de la même vague a pu recouvrir, ne le dit pas toujours. Les vengeances passent d'abord,
// pour qu'un revenant qui abat son tueur et un autre dans la même vague revienne chez son tueur.
function plaGhostReturn(s, a, fell) {
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < fell.length; k++) {
      const v = s.pl[fell[k]]
      const o = v ? v.outBy : NO_OWNER
      const G = o >= 0 && o !== fell[k] ? plaGhostOf(s, o) : null
      if (!G || (G.by === fell[k]) !== (pass === 0)) continue
      if (G.by === fell[k]) {
        G.by = NO_OWNER
        metQueue(s, 'VENGEANCE', a.players[o].color)
      }
      // NOTE 2026-11 : la pierre du même tour a pu tomber sur la case de la victime ; on n'y revient pas (E12).
      if (G.used || s.grid[terIdx(s, v.c, v.r)] !== CELL_FLOOR) continue
      G.used = true
      plaComeBack(s, a, o, v.c, v.r)
    }
  }
}

// Retour en jeu (A7) : 1 vie et les valeurs de départ du socle (rulPlayer), sans aucun objet ; il quitte la liste des
// sortis et reprend sa place parmi les vivants.
function plaComeBack(s, a, o, c, r) {
  const g = s.pl[o]
  const fresh = rulPlayer(s, a, o, [c, r])
  g.alive = true
  g.back = true
  g.lives = 1
  g.c = c
  g.r = r
  g.x = c
  g.y = r
  g.anim = 0
  g.cap = fresh.cap
  g.stock = fresh.stock
  g.range = fresh.range
  g.moves = fresh.moves
  g.movesLeft = fresh.moves
  g.fuse = fresh.fuse
  g.push = fresh.push
  g.out = 0
  g.outKey = -1
  g.outBy = NO_OWNER
  s.order = s.order.filter(function (id) { return id !== o })
  const L = terLayout(s, a)
  // NOTE 2026-11 : DE RETOUR, comme l'Aventure et l'Arcade ; REVENANT se dit à la chute (plaGhostify).
  a.popup(terCellX(L, c), terCellY(L, r) - L.cell / 2, 'DE RETOUR', a.players[o].color)
  a.burst(terCellX(L, c), terCellY(L, r), a.players[o].color, 24)
  rulSfx(s, a, 'power')
}

// A7 : les noircis de ce tour deviennent revenants, au point du liseré le plus proche de leur chute, rechargés ; un
// retour déjà pris le reste. by : qui a pris la dernière vie (personne pour soi-même, une pierre ou une dalle). key
// (rang de sortie du socle, outKey) distingue une nouvelle chute de la fiche gardée d'un revenu.
function plaGhostify(s, a) {
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    const old = s.plaGhost[id]
    if (!p || p.alive || (old && old.key === p.outKey)) continue
    s.plaGhost[id] = { t: arcRimNear(s, p.c, p.r), cd: 0, used: !!(old && old.used), by: p.outBy !== id ? p.outBy : NO_OWNER,
      steps: 0, told: !!(old && old.told), key: p.outKey }
    // Décision du propriétaire (2026-11-29) : le mot REVENANT s'élève de la case de la chute, dans tous les modes.
    const L = terLayout(s, a)
    if (a.players[id]) a.popup(terCellX(L, p.c), terCellY(L, p.r) - L.cell / 2, 'REVENANT', a.players[id].color)
  }
}

// A8 : FACE A FACE, une fois par partie, quand il ne reste que deux vivants d'une partie commencée à 3 ou plus ; les
// deux pseudos s'affichent 2 s (drwDuelNames). NOTE 2026-11 : pas de pouls de la mèche au Plateau : sans horloge de
// manche il battrait des minutes, et le blip y dit déjà un appui refusé (C8).
function plaDuelCheck(s, a) {
  if (s.plaDuel || a.players.length < 3 || rulAlive(s).length !== 2) return
  s.plaDuel = { t: Math.round(DUEL_NAMES_SECONDS * FPS) }
  metQueue(s, 'FACE A FACE', rulFxColor('band'))
}

// A8 : coup de grâce. La partie vient de se jouer sur une sortie : 1 s de ralenti sur la case du dernier noirci, avant
// le rideau ou le salut ; DOUBLE KO si personne ne reste debout et que deux au moins sont tombés à ce tour.
// NOTE 2026-11 : l'attente déjà donnée à a.endTurn ne s'allonge pas après coup ; la partie est jouée, et les tours que
// le SDK passe ensuite ne se jouent pas (s.plaLive). Le ralenti tient dans l'état : le miroir le rejoue tel quel.
function plaSlowStart(s, a, fell) {
  let v = -1
  for (let k = 0; k < fell.length; k++) if (s.pl[fell[k]] && !s.pl[fell[k]].alive) v = fell[k]
  if (v < 0) return
  const alive = rulAlive(s)
  const ko = alive.length === 0 && fell.length >= 2
  s.plaSlow = { t: PLA_SLOW, c: s.pl[v].c, r: s.pl[v].r, winner: alive.length === 1 ? alive[0] : NO_OWNER, ko: ko }
  if (ko) metQueue(s, 'DOUBLE KO', rulFxColor('bad'))
}

function plaCloseResolve(s) {
  s.plaRes = null
  if (s.phase === PH_RESOLVE) s.phase = PH_PLAY
}

// Finit sur-le-champ une fin de tour restée ouverte (sûreté : un tour qui commencerait avant la fin de l'animation).
function plaRushResolve(s, a) {
  for (let guard = 0; s.plaRes && guard < WAVE_GUARD + 2; guard++) {
    s.plaRes.next = s.plaRes.t
    s.plaRes.end = 0
    plaResolveStep(s, a)
  }
  plaCloseResolve(s)
}

// Fin de partie (C3-038 à C3-042, C2-117, DESIGN §4.5) : un joueur ou moins en jeu ; partie commencée à deux
// humains ou plus : les robots saluent et se retirent dès qu'il ne reste qu'un humain ; un humain seul contre des
// robots qui tombe perd tout de suite. Robots entre eux : jusqu'au dernier debout.
function plaCheckEnd(s, a) {
  const alive = rulAlive(s)
  let humans = 0
  for (let k = 0; k < alive.length; k++) if (!a.players[alive[k]].bot) humans += 1
  const bots = alive.length - humans
  if (s.plaHumans >= 2 && humans <= 1 && bots > 0) {
    // NOTE 2026-11 : le BILAN s'ouvrait aussitôt, sous l'annonce du salut qui le barrait ; le salut a ses 2,5 s.
    plaSalute(s, a, alive)
    s.plaLive = false
    s.plaSaluteT = Math.round(PLA_SALUTE_SECONDS * FPS)
  } else if ((s.plaHumans === 1 && humans === 0) || alive.length <= 1) plaFinish(s, a)
}

// Les robots se retirent ensemble, dans une suie dorée (effet 'salute' au lieu de 'soot') : ils sortent au même
// instant, donc ex aequo, derrière l'humain qui reste. NOTE 2026-11 : le MATLAB ne les inscrivait pas au classement
// (C3-039, C3-074, Z3-04) ; ici ils y entrent comme toute sortie.
// NOTE 2026-11 : s'il reste un humain, les robots ont survécu à la résolution qui vient de finir, mais rulEliminate
// les rangeait ex aequo avec ceux qu'elle a noircis (même s.n) : ils passent devant eux d'un rang (p.out, que lit
// rulRankFinish). Si les derniers humains sont tombés ensemble, c'est l'égalité du MATLAB (C3-108) : une IA ne gagne
// jamais une partie d'humains, les robots retirés (out = 0) se rangent derrière tous les humains.
function plaSalute(s, a, alive) {
  const before = s.order.length > 0 ? s.pl[s.order[s.order.length - 1]].out : 0
  const humanLeft = alive.some(function (id) { return !a.players[id].bot })
  for (let k = 0; k < alive.length; k++) {
    const id = alive[k]
    if (!a.players[id].bot) continue
    rulEliminate(s, a, id)
    s.pl[id].out = humanLeft ? before + 1 : 0
    const f = s.fx[s.fx.length - 1]
    if (f && f.k === 'soot' && f.p === id) f.k = 'salute'
  }
  metQueue(s, PLA_SALUTE, rulFxColor('band'))
}

// Fin de partie par metSettle (RACCORDS 1 et 10). NOTE 2026-11 : ni metAwards ici, que metSettle donne déjà, ni
// phase ou minuterie posées à la main : le BILAN appartient à la méta.
// NOTE 2026-11 : le rideau de pierres du MATLAB (C3-043 à C3-049, C3-114) manquait : 1 s de pause, puis la spirale
// couvre le plateau (les deux fronts de pierres d'A2), sauf les cases des survivants, avant le verdict. Purement visuel (C3-046) : le résultat est
// joué, la grille ne change pas ; le BILAN s'ouvre à sa fin (plaUpdate).
function plaFinish(s, a) {
  s.plaLive = false
  s.plaRes = null
  s.plaReach = []
  s.plaQueue = []
  const cells = plaCurtainCells(s)
  s.curtain = { cells: cells, t: 0, end: Math.round(PLA_CURTAIN_PAUSE * FPS) + cells.length }
}

// Cases que couvre le rideau, dans l'ordre des pierres du socle (rulStoneCell : un front par image de la
// cour, A2), à partir de la prochaine : ni pilier, ni pierre, ni doublon (les fronts se croisent au centre), ni
// survivant.
// NOTE 2026-11 : un seul passage sur la suite, plutôt que rulStoneNext pour chaque case, qui la reprend du début.
function plaCurtainCells(s) {
  const out = []
  const total = s.cols * s.rows
  for (let j = s.spiral, guard = 0; guard < total * 8 && out.length < total; j++, guard++) {
    const i = rulStoneCell(s, j)
    if (i < 0) break
    if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE || out.indexOf(i) >= 0) continue
    const c = i % s.cols
    const r = (i - c) / s.cols
    if (s.pl.some(function (p) { return p && p.alive && p.c === c && p.r === r })) continue
    out.push(i)
  }
  return out
}

// ===== Lot 6 : sens tiré (A22), tour de table des tapis (A19), chrono qui ne compte que la réflexion (A23) =====
// La carte SENS du début de manche reste 2 s (le dessin la lit dans s.plaSensT, le sens dans s.plaDir).
const PLA_SENS_SECONDS = 2
// A23 : quelques pas sans rien à jouer gardent le gel, pour qu'une croix tenue ne relâche pas le chrono entre deux pas
// (chaque gel et chaque dégel redisent le tour à l'hôte et aux téléphones).
const PLA_HOLD_GRACE = 3

// A22 : sens de la rotation tiré par le noyau, 1 ou -1 ; 1 sans turn.order 'random'.
function plaDir(a) {
  return a.turn && a.turn.dir === -1 ? -1 : 1
}

// Rang de id dans le tour de table, compté dans le sens du tour depuis le premier joueur de la manche.
function plaSeat(s, a, id) {
  const n = a.players.length
  return (((id - s.plaFirst) * plaDir(a)) % n + n) % n
}

// Champs du lot 6 : s.plaFirst premier joueur de la manche, s.plaPrev joueur du tour précédent, s.plaDir sens lu à
// chaque tour (dessin, robots, miroir), s.plaSensT carte SENS, s.plaBelt animation des tapis { t, k (0 à 1), from :
// [genre 'p' ou 'b', id, c, r] des joueurs et pétards portés, moves de rulBeltStep }, s.plaBeltIn tours avant le
// prochain mouvement (pastilles), s.plaHeld gel demandé, s.plaIdle pas sans rien à jouer.
function plaTableInit(s) {
  s.plaRush = false
  s.plaFirst = -1
  s.plaPrev = -1
  s.plaDir = 1
  s.plaSensT = 0
  s.plaBelt = null
  s.plaBeltIn = 0
  s.plaHeld = false
  s.plaIdle = 0
}

// Un tour s'ouvre ou se ferme : l'animation des tapis se finit sur-le-champ, et le noyau a déjà rendu le chrono dégelé.
function plaTableStop(s) {
  plaBeltDone(s)
  s.plaHeld = false
  s.plaIdle = 0
}

// Début d'un tour (plaTurnStart). Le premier tour joué de la manche montre la carte SENS ; ensuite, la main qui revient
// au premier de la rotation ou le dépasse (un éliminé ne la reprend plus) ferme un tour de table : les tapis avancent.
function plaTableStart(s, a) {
  plaTableStop(s)
  if (!s.plaLive) return
  const id = s.plaCur
  s.plaDir = plaDir(a)
  if (s.plaFirst < 0) {
    s.plaFirst = id
    s.plaPrev = id
    s.plaSensT = Math.round(PLA_SENS_SECONDS * FPS)
    return
  }
  const wrap = plaSeat(s, a, id) <= plaSeat(s, a, s.plaPrev)
  s.plaPrev = id
  if (wrap) plaBeltGo(s, a)
}

// A19 : les tapis avancent d'une case (rulBeltStep, socle : joueurs, pétards et butin, ordre de résolution, LIVRAISON),
// chrono gelé (A23). Tout est déjà sur sa nouvelle case : joueurs et pétards portés y glissent en un pas (x, y) depuis
// la case d'avant ; le butin glisse au dessin, d'après s.plaBelt.moves et s.plaBelt.k (0 à 1).
// NOTE 2026-11 : pétards et butin sautaient d'une case quand les joueurs glissaient ; on ne voyait pas ce qui avançait.
function plaBeltGo(s, a) {
  if (!s.belt) return
  const moves = rulBeltStep(s, a, 'pbi')
  if (!Array.isArray(moves) || moves.length === 0) return
  const from = []
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k]
    const f = [m.k, m.k === 'b' && s.bombs[m.id] ? s.bombs[m.id].id : m.id, m.from % s.cols, Math.floor(m.from / s.cols)]
    const o = plaBeltObj(s, f)
    if (!o) continue
    from.push(f)
    o.x = f[2]
    o.y = f[3]
    if (m.k === 'p') o.anim = PLA_STEP
  }
  s.plaBelt = { t: 0, k: 0, from: from, moves: moves }
  plaHoldSync(s, a)
}

// Objet porté d'une entrée [genre, id, c, r] de s.plaBelt.from : joueur par son id, pétard par b.id (l'indice dans
// s.bombs peut changer), ou null ; le butin n'a pas de position à lui.
function plaBeltObj(s, f) {
  if (f[0] === 'p') return s.pl[f[1]] || null
  if (f[0] !== 'b') return null
  for (let k = 0; k < s.bombs.length; k++) if (s.bombs[k].id === f[1]) return s.bombs[k]
  return null
}

// Un pas de la carte SENS et de l'animation des tapis (plaUpdate, hors fin de tour).
function plaTableTick(s) {
  if (s.plaSensT > 0) s.plaSensT -= 1
  const B = s.plaBelt
  if (!B) return
  B.t += 1
  B.k = Math.min(1, B.t / PLA_STEP)
  for (let j = 0; j < B.from.length; j++) {
    const f = B.from[j]
    const o = plaBeltObj(s, f)
    if (!o) continue
    o.x = f[2] + (o.c - f[2]) * B.k
    o.y = f[3] + (o.r - f[3]) * B.k
    if (f[0] === 'p') o.anim = Math.max(0, PLA_STEP - B.t)
  }
  if (B.t >= PLA_STEP) plaBeltDone(s)
}

function plaBeltDone(s) {
  const B = s.plaBelt
  s.plaBelt = null
  if (!B) return
  for (let j = 0; j < B.from.length; j++) {
    const o = plaBeltObj(s, B.from[j])
    if (!o) continue
    o.x = o.c
    o.y = o.r
    if (B.from[j][0] === 'p') o.anim = 0
  }
}

// A19 : dans combien de tours les tapis avancent (1 : à la fin de ce tour), pour les pastilles des flèches et les
// robots ; 0 sans tapis ou avant le premier tour joué. Le rang monte le long de plaRing jusqu'au tour de table qui se
// ferme : même caveat qu'A5 pour un téléphone déconnecté.
function plaBeltIn(s, a) {
  if (!s.belt || s.plaFirst < 0 || s.plaCur < 0) return 0
  const ring = plaRing(s, a, false)
  const me = plaSeat(s, a, s.plaCur)
  for (let k = 0; k < ring.length; k++) if (plaSeat(s, a, ring[k]) <= me) return k + 1
  return Math.max(1, ring.length)
}

// A23 : le chrono du tour ne compte que la réflexion. Il gèle (a.holdTurn) tant que bouge ce que le joueur ne décide
// plus : pas, glissade, passage, tapis, commandes déjà en file ; la fin du tour, elle, est figée par a.endTurn.
// NOTE 2026-11 : au Plateau, la dalle pose son pétard d'un coup (C2-046), aucun pétard n'y file et rien n'explose hors
// de la fin du tour : rien d'autre à geler. Le noyau borne le gel à 8 s par tour, puis le chrono repart seul.
function plaHoldSync(s, a) {
  const can = s.phase === PH_PLAY && s.plaLive && !a.turn.resolving
  const busy = can && (!!s.plaMove || !!s.plaBelt || s.plaQueue.length > 0)
  s.plaIdle = busy ? 0 : Math.min(s.plaIdle + 1, PLA_HOLD_GRACE + 1)
  const want = busy || (can && s.plaHeld && s.plaIdle <= PLA_HOLD_GRACE)
  if (want === s.plaHeld) return
  s.plaHeld = want
  a.holdTurn(want)
}

// ===== Arcade (temps réel, match de manches) : déplacement fluide, poussée, revenants, mort subite, manches =====
// DESIGN §6. Positions en cases, temps en pas de 1/60 s. Le noyau tient le match : round(s, a) prépare chaque
// manche, metRoundEnd la clôt ; ce qui court sur tout le match (titres, revenus) vit dans s.arc.
// NOTE 2026-11 : tous les sons passent par rulSfx (budget de sons par seconde du socle, H2) : des entrées au hasard
// dépassaient 8 sons par seconde quand chaque geste appelait a.sfx directement.

// Croix : en deçà de ce seuil, la manette est au neutre (un pouce qui repose ne doit pas faire marcher).
const ARC_DEAD_ZONE = 0.35
// Aide aux coins : on est guidé dans un couloir si l'on est à moins de 40 % de case de son axe (DESIGN §6).
const ARC_ALIGN = 0.4
// Glace : part de l'écart de vitesse rattrapée à chaque pas ; sous ARC_ICE_STOP (cases/s), la glissade s'arrête.
const ARC_ICE_GRIP = 0.045
const ARC_ICE_STOP = 0.3
// Poussée : le pétard file au plus ARC_PUSH_CELLS + ARC_PUSH_CELLS_STEP × (poussée - 1) cases, « plus loin » à
// chaque objet POUSSEE (§4.2).
const ARC_PUSH_CELLS = 5
const ARC_PUSH_CELLS_STEP = 2
// Revenants (T11) : vitesse sur le liseré, premier lancer et rechargement (6 s), pétard lancé vers l'intérieur.
const ARC_GHOST_SPEED = 4.5
const ARC_GHOST_FIRST = 3
const ARC_GHOST_COOLDOWN = 6
const ARC_GHOST_THROW_SPEED = 9
const ARC_GHOST_THROW_CELLS = 5
const ARC_GHOST_RANGE = 2
// Amorti (A13) : B arrête un pétard qui file vers soi s'il doit arriver sur sa case dans 0,35 s au plus, quelle que
// soit sa vitesse (au-dessus des 300 ms de C11) ; un appui sans effet reste valable 9 pas (0,15 s), pour qu'un appui
// un peu tôt ou un téléphone un peu lent ne perde pas le coup.
const ARC_CATCH_SECONDS = 0.35
const ARC_B_BUFFER = 9
// Couronne (A9) : prime de qui retire sa dernière vie au seul meneur des manches gagnées.
const ARC_BOUNTY = 25
// Duel (A8) : pouls de la mèche toutes les 0,5 s, puis toutes les 0,35 s sous 10 s de manche.
const ARC_PULSE_SECONDS = 0.5
const ARC_PULSE_FAST_SECONDS = 0.35
const ARC_PULSE_FAST_LEFT = 10
// Téléphone (C5, B8) : les commandes au départ de chaque manche ; la règle du revenant quand on tombe, puisque
// l'Arcade n'appelle pas a.eliminate (le bandeau ne grise personne) ; le retour en jeu.
// NOTE 2026-11 (A13) : B arrête aussi un pétard qui file vers soi ; 20 caractères au plus (a.tell).
const ARC_TELL_PAD = 'A POSE B POUSSE/STOP'
const ARC_TELL_GHOST = 'TU ES UN REVENANT'
const ARC_TELL_BACK = 'DE RETOUR EN JEU'
// Titres de fin (T9), dans l'ordre où ils se distribuent ; stat : mesure du match, min : seuil pour le mériter.
// REGICIDE ouvre la liste (A9), DEFI RELEVE la suit : le défi réussi a la priorité sur les autres titres (A14).
const ARC_TITLES = [
  { text: 'REGICIDE', stat: 'regicide', min: 1 },
  { text: 'DEFI RELEVE', stat: 'dares', min: 1 },
  { text: 'ROI DU COMBO', stat: 'chain', min: 3 },
  { text: 'REVENANT', stat: 'backs', min: 1 },
  { text: 'BUTEUR', stat: 'kicked', min: 1 },
  { text: 'GARDIEN', stat: 'catches', min: 1 },
  { text: 'DEMOLISSEUR', stat: 'crates', min: 2 },
  { text: 'KAMIKAZE', stat: 'self', min: 1 },
  { text: 'AIMANT A BOMBES', stat: 'taken', min: 2 },
  { text: 'GOURMAND', stat: 'bad', min: 1 },
  { text: 'COLLECTIONNEUR', stat: 'picks', min: 2 },
  { text: 'INTOUCHABLE', stat: 'clean', min: 1 },
]
const ARC_MASTER_AT = ARC_TITLES.findIndex(function (t) { return t.text === 'DEFI RELEVE' }) + 1

// Fiche propre à l'Arcade d'un pétardier pour la manche : élan (glace), dernière direction, revenant (position sur
// le liseré, rechargement), passage d'arrivée (pour ne pas repartir aussitôt par le portail opposé), glissade croix
// lâchée (coast, pour GLISSADE), appui B gardé (bBuf, A13).
function arcSlot() {
  return { v: 0, dx: 0, dy: 1, gt: 0, gcd: 0, portal: -1, coast: false, bBuf: 0 }
}

// Mesures du match entier pour un joueur : les fiches de s.pl repartent à zéro à chaque manche (rulStartRound).
// tech et style cumulent les techniques (A10) pour la méta (A17) ; dares compte les défis relevés (A14).
function arcTotals() {
  return { chain: 0, backs: 0, kicked: 0, crates: 0, self: 0, taken: 0, bad: 0, picks: 0, rounds: 0, lived: 0,
    regicide: 0, catches: 0, dares: 0, style: 0, tech: [] }
}

// Appelée par init, une fois : la première manche est déjà construite (terBuild, rulStartRound du socle).
function arcInit(s, a) {
  const tot = []
  for (let id = 0; id < a.players.length; id++) tot.push(arcTotals())
  s.arc = { m: [], tot: tot, stoneT: 0, sudden: false, marks: [], final: null, roundsDone: 0, crown: -1,
    regicideBy: NO_OWNER }
  arcResetRound(s, a)
}

// État de manche propre à l'Arcade, remis à neuf à chaque manche (T6 : chacun repart à égalité). duel : annonce
// FACE A FACE faite ({ n, ids }, A8) ; slow : coup de grâce au ralenti ({ t, c, r, winner, ko }) ; kingDown : A BAS
// LE ROI déjà annoncé (une fois par manche) ; pulse : pas avant le prochain battement du duel.
function arcResetRound(s, a) {
  s.arc.m = []
  for (let id = 0; id < a.players.length; id++) s.arc.m.push(arcSlot())
  s.arc.duel = null
  s.arc.slow = null
  s.arc.kingDown = false
  s.arc.pulse = 0
  s.arc.stoneT = 0
  s.arc.sudden = false
  s.arc.marks = []
  s.arc.warned = false
  s.arc.final = null
  s.arc.regicideBy = NO_OWNER
}

// round vient avant chaque manche, la première comprise, déjà prête depuis init : chacun y est seulement remis sur
// sa place (A3). Les suivantes retirent leur terrain (T10).
// NOTE 2026-11 : arcSeats passe après terBuild, et non avant comme l'écrit l'avenant (A3) : le type d'une place se lit
// sur les départs de la manche, que terBuild retrace (l'option Passages peut les faire glisser d'une case).
function arcRound(s, a) {
  if (!s.arc) arcInit(s, a)
  if (a.round > 1) { terPickTerrain(s, a); terBuild(s, a) }
  // A19 : terBuild peut céder un tapis tiré sans place à un autre terrain ; l'annonce suit donc s.surprise, relu après lui.
  const surprise = a.round > 1 ? s.surprise : ''
  arcSeats(s, a)
  rulStartRound(s, a)
  if (surprise !== '' && s.terrain[surprise]) metQueue(s, SURPRISE_NAMES[surprise], rulFxColor('band'))
  // A19 : l'option Tapis sans aucune place cette manche (petite grille, sol pris par le terrain surprise) se dit ; à la
  // première manche, les ENJEUX l'écrivent déjà (metGrown).
  if (a.round > 1 && a.opt.tapis === true && !s.terrain.belts) metQueue(s, 'SANS TAPIS', rulFxColor('band'))
  // A14 : le défi, tiré par la méta pour cette manche, s'annonce après le terrain surprise (metPickDare l'empile).
  metPickDare(s, a)
  if (a.round > 1 && s.phase !== PH_STAKES) s.phase = PH_PLAY
  arcResetRound(s, a)
  arcCrown(s, a)
  // P9 : la manche qui peut tout décider s'annonce.
  for (let id = 0; id < a.players.length; id++) {
    if (a.roundWins(id) === a.rounds.wins - 1 || a.round === a.rounds.max) {
      metQueue(s, 'BALLE DE MATCH', rulFxColor('bad'))
      break
    }
  }
}

// La couronne (A9) : au seul meneur des manches gagnées, pour toute la manche ; personne à égalité en tête ni avant
// la première manche gagnée. Le dessin la lit ici (une seule vérité) ; les robots ne la lisent pas.
function arcCrown(s, a) {
  let best = 0
  let lead = -1
  for (let id = 0; id < a.players.length; id++) {
    const w = a.roundWins(id)
    if (w > best) { best = w; lead = id } else if (w === best) lead = -1
  }
  s.arc.crown = lead
}

// ===== Places de la manche (A3) =====

// Les places tournent (décision du propriétaire, 2026-11-28) : terSeats suit l'ordre du tour de la cour, et le
// cran avance d'une place à chaque manche depuis un cran tiré au début du match ; sur n manches, chacun passe par
// chaque place. s.seat[id] est l'indice dans s.spawns de la place de id, que rulStartRound lit (rulSeatOf).
// NOTE 2026-11 : à 2, 4 et 8 joueurs, toutes les places se valent (A3) ; à 3, 5, 6 et 7, aucune disposition n'est
// égale (DESIGN §12) et la rotation compense quand le groupe refuse les robots. Elle remplace le rééquilibrage par
// territoire cumulé, qui ne garantissait à personne de passer par chaque place.
function arcSeats(s, a) {
  if (a.round <= 1) s.seatOff = a.randInt(0, a.players.length - 1)
  s.seat = terSeats(s, a.players.length, s.seatOff + a.round - 1)
}

// ===== Déplacement fluide (DESIGN §6) =====

// Case où un pétardier peut entrer en temps réel : sol, sans pétard, sauf celui qu'il vient de poser et dont il
// n'est pas encore sorti (`pass`, §4.2). Les pétardiers se croisent sans se bloquer.
// NOTE 2026-11 : écart voulu au MATLAB (C2-098 : un joueur y bloquait comme un mur, et une sortie de passage occupée
// refusait le saut, C2-037) : en temps réel, un joueur qui bloque un couloir enferme les autres (DESIGN §12).
function arcCanEnter(s, id, c, r) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR) return false
  const bi = rulBombAt(s, c, r)
  return bi < 0 || s.bombs[bi].pass === id
}

// Indice dans DIRS du sens voulu, ou -1 au neutre. En diagonale, l'axe dont la case d'en face est ouverte gagne :
// on tourne au carrefour sans avoir à lâcher la croix.
function arcWantedDir(s, id, inp) {
  const p = s.pl[id]
  const ax = Math.abs(inp.x) >= ARC_DEAD_ZONE ? (inp.x > 0 ? 0 : 1) : -1
  const ay = Math.abs(inp.y) >= ARC_DEAD_ZONE ? (inp.y > 0 ? 2 : 3) : -1
  if (ax < 0 || ay < 0) return ax >= 0 ? ax : ay
  const openX = arcCanEnter(s, id, p.c + DIRS[ax][0], p.r)
  const openY = arcCanEnter(s, id, p.c, p.r + DIRS[ay][1])
  if (openX !== openY) return openX ? ax : ay
  return Math.abs(inp.x) >= Math.abs(inp.y) ? ax : ay
}

function arcDirIndex(dx, dy) {
  for (let d = 0; d < DIRS.length; d++) if (DIRS[d][0] === dx && DIRS[d][1] === dy) return d
  return 2
}

// Avance de `dist` cases dans le sens d : si la case d'en face (dans le couloir le plus proche) est ouverte, on se
// recentre sur le couloir en avançant (aide aux coins) ; sinon on s'arrête au centre de sa case. Rend la distance
// réellement parcourue, pour que la glace sache qu'elle a buté.
function arcStep(s, id, d, dist) {
  const p = s.pl[id]
  const horiz = DIRS[d][0] !== 0
  const sign = horiz ? DIRS[d][0] : DIRS[d][1]
  const along = horiz ? p.x : p.y
  const across = horiz ? p.y : p.x
  const lane = Math.round(across)
  const cell = Math.round(along)
  const off = across - lane
  const open = horiz ? arcCanEnter(s, id, cell + sign, lane) : arcCanEnter(s, id, lane, cell + sign)
  let nextAlong = along
  let nextAcross = across
  if (open) {
    const slide = Math.min(Math.abs(off), dist)
    nextAcross = across - Math.sign(off) * slide
    // Loin de l'axe (au-delà de 40 % de case), on se recentre d'abord ; tout près, on glisse et on avance ensemble.
    const rest = Math.abs(off) > ARC_ALIGN ? dist - slide : dist
    nextAlong = along + sign * rest
  } else if ((cell - along) * sign > 0) {
    nextAlong = along + sign * Math.min(dist, Math.abs(cell - along))
  }
  if (horiz) { p.x = nextAlong; p.y = nextAcross } else { p.y = nextAlong; p.x = nextAcross }
  return Math.abs(nextAlong - along) + Math.abs(nextAcross - across)
}

// Arrivée sur une nouvelle case : ramassage (aussi en glissade, C2-043), dalle à l'arrivée seulement (C2-050),
// passage vers le portail opposé si sa sortie est libre (C2-037, C2-119).
function arcEnterCell(s, a, id, c, r) {
  const p = s.pl[id]
  const m = s.arc.m[id]
  p.c = c
  p.r = r
  rulPick(s, a, id)
  const i = terIdx(s, c, r)
  if (s.floor[i] === FLOOR_TRAP) rulDrop(s, a, c, r)
  if (s.floor[i] !== FLOOR_PASSAGE) { m.portal = -1; return }
  if (m.portal === i) return
  const e = terPortalExit(s, c, r)
  if (e < 0) return
  const ec = e % s.cols
  const er = (e - ec) / s.cols
  if (s.grid[e] !== CELL_FLOOR || rulBombAt(s, ec, er) >= 0) return
  p.x = ec
  p.y = er
  p.c = ec
  p.r = er
  m.portal = e
  const L = terLayout(s, a)
  a.burst(terCellX(L, ec), terCellY(L, er), rulFxColor('portal'), 12)
  rulSfx(s, a, 'jump')
  rulPick(s, a, id)
}

// Un pas de déplacement d'un pétardier : sur la glace, l'élan se prend et se perd lentement, et l'on glisse encore
// croix lâchée jusqu'à la butée (§4.3) ; ailleurs, la vitesse suit la croix. Puis la case la plus proche est tenue.
function arcMove(s, a, id, inp) {
  const p = s.pl[id]
  const m = s.arc.m[id]
  const d = arcWantedDir(s, id, inp)
  const ice = terIce(s, p.c, p.r)
  if (d >= 0) { m.dx = DIRS[d][0]; m.dy = DIRS[d][1]; p.dir = d }
  const want = d >= 0 ? p.speed : 0
  m.v = ice ? m.v + (want - m.v) * ARC_ICE_GRIP : want
  if (ice && d < 0 && m.v < ARC_ICE_STOP) m.v = 0
  // Glissade croix lâchée : un pétard posé maintenant est une GLISSADE (A10).
  m.coast = ice && d < 0 && m.v > 0
  const go = d >= 0 ? d : (m.v > 0 ? arcDirIndex(m.dx, m.dy) : -1)
  if (go >= 0 && m.v > 0) {
    const moved = arcStep(s, id, go, m.v * a.dt)
    if (ice && moved < 1e-6) m.v = 0
  }
  // A19 : le tapis porte après la marche (rulBeltCarry) ; à la marche on se traverse, pas sous la poussée du tapis.
  rulBeltCarry(s, a, id, go, m.v, function (c, r, strict) {
    return arcCanEnter(s, id, c, r) && (!strict || terPlayerAt(s, c, r) < 0)
  }, function (d, dist) { return arcStep(s, id, d, dist) })
  // Le pétard qu'on vient de poser redevient un obstacle dès qu'on n'empiète plus sur sa case.
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b.pass === id && (Math.abs(p.x - b.c) >= 0.95 || Math.abs(p.y - b.r) >= 0.95)) b.pass = NO_OWNER
  }
  const nc = Math.round(p.x)
  const nr = Math.round(p.y)
  if (nc !== p.c || nr !== p.r) arcEnterCell(s, a, id, nc, nr)
}

// Une flamme qui dure (0,45 s) touche encore qui y entre : en temps réel, on ne traverse pas un souffle.
function arcFlameTouch(s, a, id) {
  const p = s.pl[id]
  if (!p.alive || p.ghost || p.inv > 0) return
  const f = rulFlameAt(s, p.c, p.r)
  if (f >= 0) rulHit(s, a, id, s.flames[f].o)
}

// Case où un pétard qui file peut entrer : sol, sans autre pétard, sans pétardier vivant (un joueur l'arrête, §6).
function arcBombCan(s, c, r) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR) return false
  return rulBombAt(s, c, r) < 0 && terPlayerAt(s, c, r) < 0
}

// Les cases strictement entre (c, r) et (tc, tr), dans le sens (dc, dr), laissent-elles passer un pétard ?
function arcLineClear(s, c, r, dc, dr, tc, tr) {
  for (let k = 0; k < s.cols + s.rows; k++) {
    c += dc
    r += dr
    if (c === tc && r === tr) return true
    if (!arcBombCan(s, c, r)) return false
  }
  return false
}

// Amortir (B, A13) : le pétard qui file vers soi, sur sa ligne ou sa colonne, sans obstacle entre les deux, et qui
// doit arriver sur sa case dans ARC_CATCH_SECONDS au plus, s'arrête net au centre de sa case ; le plus proche d'abord.
// Un pétard arrêté peut être repoussé aussitôt : c'est le renvoi.
function arcCatch(s, a, id) {
  const p = s.pl[id]
  let pick = -1
  let soon = ARC_CATCH_SECONDS
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    const speed = Math.abs(b.vx) + Math.abs(b.vy)
    if (speed === 0 || !(b.left > 0)) continue
    const dc = Math.sign(b.vx)
    const dr = Math.sign(b.vy)
    const cells = dc !== 0 ? (p.c - b.c) * dc : (p.r - b.r) * dr
    if ((dc !== 0 ? b.r !== p.r : b.c !== p.c) || cells <= 0 || cells - 1 > b.left) continue
    const t = (dc !== 0 ? Math.abs(p.c - b.x) : Math.abs(p.r - b.y)) / speed
    if (t > soon || !arcLineClear(s, b.c, b.r, dc, dr, p.c, p.r)) continue
    soon = t
    pick = k
  }
  if (pick < 0) return false
  const b = s.bombs[pick]
  b.x = b.c
  b.y = b.r
  b.vx = 0
  b.vy = 0
  b.left = 0
  p.stats.catches = (p.stats.catches || 0) + 1
  // Le petit nuage de poussière d'A13, le même qu'en Aventure, tenu dans l'état : le miroir le rejoue.
  rulFx(s, 'poof', b.c, b.r, SPARK_SECONDS, id)
  // AMORTI (A10) : le détecteur du socle le nomme à la couleur de celui qui arrête, avec le son de la série.
  rulTechAward(s, a, id, TECH_CATCH, b.c, b.r)
  return true
}

// Pousser (B) : le pétard sous soi (qu'on vient de poser) ou devant soi, dans le sens du regard, file à
// 6 + 2 × poussée cases/s jusqu'au premier obstacle (§6). `kick` garde le pousseur pour le titre BUTEUR.
function arcPush(s, a, id) {
  const p = s.pl[id]
  const dc = DIRS[p.dir][0]
  const dr = DIRS[p.dir][1]
  let bi = rulBombAt(s, p.c, p.r)
  let c = p.c
  let r = p.r
  if (bi < 0) { c = p.c + dc; r = p.r + dr; bi = rulBombAt(s, c, r) }
  if (bi < 0) return false
  const b = s.bombs[bi]
  if (b.vx !== 0 || b.vy !== 0 || b.lit >= 0 || !arcBombCan(s, c + dc, r + dr)) return false
  const speed = PUSH_BASE_SPEED + PUSH_STEP_SPEED * p.push
  b.vx = dc * speed
  b.vy = dr * speed
  b.kick = id
  b.left = ARC_PUSH_CELLS + ARC_PUSH_CELLS_STEP * Math.max(0, p.push - 1)
  b.pass = NO_OWNER
  rulSfx(s, a, 'bounce')
  return true
}

// Pétards qui filent (poussés ou lancés par un revenant) : de centre de case en centre de case ; ils s'arrêtent net
// devant un obstacle ou au bout de leur course, et une flamme qui dure les allume au passage.
function arcBombsMove(s, a) {
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b.vx === 0 && b.vy === 0) continue
    const dc = Math.sign(b.vx)
    const dr = Math.sign(b.vy)
    let dist = (Math.abs(b.vx) + Math.abs(b.vy)) * a.dt
    for (let guard = 0; guard < 4 && dist > 0; guard++) {
      const tc = b.c + dc
      const tr = b.r + dr
      if (!(b.left > 0) || !arcBombCan(s, tc, tr)) {
        b.x = b.c
        b.y = b.r
        b.vx = 0
        b.vy = 0
        break
      }
      const rem = Math.abs(tc - b.x) + Math.abs(tr - b.y)
      if (dist < rem) { b.x += dc * dist; b.y += dr * dist; break }
      b.x = tc
      b.y = tr
      b.c = tc
      b.r = tr
      // A11 : sur la glace, un pétard qui file ne s'use plus : il va jusqu'à la butée.
      if (!terIce(s, tc, tr)) b.left -= 1
      dist -= rem
      if (rulFlameAt(s, tc, tr) >= 0) rulIgnite(s, a, b)
      arcBombWarp(s, a, b)
    }
  }
}

// Billard (A11) : un pétard qui file et entre dans un passage ressort par le portail opposé si la sortie est libre,
// dans le même sens et à la même vitesse (vx, vy gardés). Il n'entre pas dans le portail de sortie, où il est posé :
// il ne revient donc pas sur ses pas. b.portal le garde pour la technique PORTAIL (A10) ; le dessin allume le portail
// de sortie dès que le pétard en approche (E11).
function arcBombWarp(s, a, b) {
  if (s.floor[terIdx(s, b.c, b.r)] !== FLOOR_PASSAGE) return
  const e = terPortalExit(s, b.c, b.r)
  if (e < 0) return
  const ec = e % s.cols
  const er = (e - ec) / s.cols
  if (!arcBombCan(s, ec, er)) return
  b.x = ec
  b.y = er
  b.c = ec
  b.r = er
  b.portal = true
  const L = terLayout(s, a)
  a.burst(terCellX(L, ec), terCellY(L, er), rulFxColor('portal'), 8)
  rulSfx(s, a, 'jump')
}

// ===== Revenants (T11) : les éliminés courent sur le liseré et lancent des pétards vers l'intérieur =====
// Le liseré est l'anneau de cases juste hors de la grille (x de -1 à cols, y de -1 à rows), parcouru par un
// paramètre t : bord du haut vers la droite, bord droit vers le bas, bord du bas vers la gauche, bord gauche vers le haut.

function arcRimLen(s) {
  return 2 * (s.cols + 1) + 2 * (s.rows + 1)
}

// [x, y, côté] du point t du liseré ; côté 0 haut, 1 droite, 2 bas, 3 gauche.
function arcRimPos(s, t) {
  const W1 = s.cols + 1
  const H1 = s.rows + 1
  if (t < W1) return [-1 + t, -1, 0]
  if (t < W1 + H1) return [s.cols, -1 + (t - W1), 1]
  if (t < 2 * W1 + H1) return [s.cols - (t - W1 - H1), s.rows, 2]
  return [-1, s.rows - (t - 2 * W1 - H1), 3]
}

// Point du liseré le plus proche d'une case : le revenant part d'où il est tombé.
function arcRimNear(s, c, r) {
  const W1 = s.cols + 1
  const H1 = s.rows + 1
  const gaps = [r + 1, s.cols - c, s.rows - r, c + 1]
  let side = 0
  for (let k = 1; k < gaps.length; k++) if (gaps[k] < gaps[side]) side = k
  if (side === 0) return c + 1
  if (side === 1) return W1 + r + 1
  if (side === 2) return W1 + H1 + (s.cols - c)
  return 2 * W1 + H1 + (s.rows - r)
}

// Tout éliminé de la manche devient revenant (suie déjà posée par rulEliminate) ; il lance son premier pétard après
// ARC_GHOST_FIRST secondes, pour que sa chute se voie avant sa vengeance.
// NOTE 2026-11 : B8 (raccord 7) : sans a.eliminate, seul le téléphone dit au joueur ce qu'il est devenu ; et le
// fantôme est posé sur le liseré dès ce pas-ci, pour que le dessin ne le montre jamais un instant dans l'arène.
function arcGhostify(s, a) {
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (!p || p.alive || p.ghost) continue
    p.ghost = true
    const m = s.arc.m[id]
    m.gt = arcRimNear(s, p.c, p.r)
    m.gcd = Math.round(ARC_GHOST_FIRST * FPS)
    m.v = 0
    const pos = arcRimPos(s, m.gt)
    // Décision du propriétaire (2026-11-29) : le mot REVENANT s'élève de la case de la chute, dans tous les modes.
    const L = terLayout(s, a)
    if (a.players[id]) a.popup(terCellX(L, p.c), terCellY(L, p.r) - L.cell / 2, 'REVENANT', a.players[id].color)
    p.x = pos[0]
    p.y = pos[1]
    if (a.players[id]) a.tell(a.players[id], ARC_TELL_GHOST)
  }
}

// Un pas d'un revenant : la croix le fait courir le long du liseré (projetée sur le sens du bord), A ou B lance un
// pétard vers l'intérieur sur la première case libre de sa ligne, toutes les ARC_GHOST_COOLDOWN secondes.
function arcGhostUpdate(s, a, id, inp) {
  const p = s.pl[id]
  const m = s.arc.m[id]
  const len = arcRimLen(s)
  const here = arcRimPos(s, m.gt)
  const tangent = [[1, 0], [0, 1], [-1, 0], [0, -1]][here[2]]
  const along = inp.x * tangent[0] + inp.y * tangent[1]
  if (Math.abs(along) >= ARC_DEAD_ZONE) m.gt = (m.gt + Math.sign(along) * ARC_GHOST_SPEED * a.dt + len) % len
  const pos = arcRimPos(s, m.gt)
  p.x = pos[0]
  p.y = pos[1]
  const who = a.players[id]
  const pressed = a.pressed(who, 'a') || a.pressed(who, 'b')
  // NOTE 2026-11 : un revenant qui appuie pendant son rechargement n'avait aucun retour (C8).
  if (m.gcd > 0) {
    m.gcd -= 1
    if (pressed) rulSfx(s, a, 'blip')
    return
  }
  if (!pressed) return
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][pos[2]]
  let c = a.clamp(Math.round(pos[0]), 0, s.cols - 1)
  let r = a.clamp(Math.round(pos[1]), 0, s.rows - 1)
  for (let k = 0; k < ARC_GHOST_THROW_CELLS; k++) {
    if (arcBombCan(s, c, r) && s.bombs.length < MAX_BOMBS) {
      const b = rulNewBomb(s, c, r, id, ARC_GHOST_RANGE, Math.round(FUSE_RT * FPS))
      b.pass = NO_OWNER
      b.ghost = true
      b.vx = inward[0] * ARC_GHOST_THROW_SPEED
      b.vy = inward[1] * ARC_GHOST_THROW_SPEED
      b.left = 2
      m.gcd = Math.round(ARC_GHOST_COOLDOWN * FPS)
      const L = terLayout(s, a)
      a.burst(terCellX(L, c), terCellY(L, r), who.color, 10)
      rulSfx(s, a, 'shoot')
      return
    }
    c += inward[0]
    r += inward[1]
    if (!terIn(s, c, r)) return
  }
}

// Un revenant dont le pétard vient d'éliminer quelqu'un revient à la place de sa victime, avec une vie, une seule
// fois par manche (T11). La flamme de la case dit qui a frappé (rulSetFlame garde le poseur).
function arcGhostReturns(s, a, before) {
  for (let k = 0; k < before.length; k++) {
    const v = s.pl[before[k]]
    if (!v || v.alive) continue
    const f = rulFlameAt(s, v.c, v.r)
    // NOTE 2026-11 : la pierre du même pas a pu tomber sur la case de la victime ; on n'y revient pas (E12).
    if (f < 0 || s.grid[terIdx(s, v.c, v.r)] !== CELL_FLOOR) continue
    const o = s.flames[f].o
    const g = o >= 0 ? s.pl[o] : null
    if (!g || !g.ghost || g.back || o === before[k]) continue
    g.alive = true
    g.ghost = false
    g.back = true
    g.lives = 1
    g.x = v.c
    g.y = v.r
    g.c = v.c
    g.r = v.r
    g.inv = Math.round(INVULN_RT * FPS)
    g.stock = g.cap
    g.out = 0
    g.outKey = -1
    s.order = s.order.filter(function (id) { return id !== o })
    s.arc.m[o].v = 0
    s.arc.m[o].portal = -1
    s.arc.tot[o].backs += 1
    const L = terLayout(s, a)
    // Une VENGEANCE (la victime l'avait noirci, p.outBy) est déjà nommée sur cette case par rulTechScan : pas de second
    // popup par-dessus.
    // NOTE 2026-11 : DE RETOUR, comme l'Aventure et le téléphone (ARC_TELL_BACK) ; REVENANT se dit à la chute.
    if (g.outBy !== before[k]) a.popup(terCellX(L, v.c), terCellY(L, v.r) - L.cell / 2, 'DE RETOUR', a.players[o].color)
    a.burst(terCellX(L, v.c), terCellY(L, v.r), a.players[o].color, 24)
    rulSfx(s, a, 'power')
    a.tell(a.players[o], ARC_TELL_BACK)
  }
}

// Couronne abattue (A9) : qui retire sa dernière vie au couronné, par un pétard posé, poussé ou lancé par un revenant,
// gagne la prime (au score seulement : elle départage sans voler de manche). Comme pour les retours, on compare les
// vivants d'avant la vague à ceux d'après, sans toucher au socle ; une pierre ou son propre pétard ne paient rien.
// NOTE 2026-11 (A9, A10) : l'auteur est celui que rulTechScan a retenu pour REGICIDE (le pousseur d'un pétard poussé,
// pas son poseur), déjà nommé dans la vague ; avant, la prime allait au poseur et un second nom s'affichait.
function arcBounty(s, a, before) {
  const king = s.arc.crown
  const named = s.arc.regicideBy >= 0 ? s.arc.regicideBy : NO_OWNER
  s.arc.regicideBy = NO_OWNER
  if (king < 0 || before.indexOf(king) < 0 || s.pl[king].alive) return
  const v = s.pl[king]
  let by = named
  if (by < 0) {
    // Couronné entré dans une flamme qui dure : pas de vague, la flamme garde son tireur (rulSetFlame).
    const f = rulFlameAt(s, v.c, v.r)
    if (f < 0 || s.grid[terIdx(s, v.c, v.r)] !== CELL_FLOOR) return
    by = s.flames[f].kick >= 0 ? s.flames[f].kick : s.flames[f].o
  }
  if (by < 0 || by === king || !a.players[by]) return
  a.addScore(by, ARC_BOUNTY)
  s.arc.tot[by].regicide += 1
  const L = terLayout(s, a)
  // REGICIDE (A10) : nommé par la vague au-dessus de la case ; la prime s'écrit juste dessous.
  if (named < 0) rulTechAward(s, a, by, TECH_REGICIDE, v.c, v.r)
  a.popup(terCellX(L, v.c), terCellY(L, v.r) + L.cell / 2, '+' + ARC_BOUNTY, a.players[by].color)
  rulSfx(s, a, 'power')
  if (!s.arc.kingDown) {
    s.arc.kingDown = true
    metQueue(s, 'A BAS LE ROI', a.players[by].color)
  }
}

// Mort subite (§4.4, T8) : à 75 % de la manche (avancée de 10 s par chaque MORT SUBITE ramassée), une pierre toutes
// les 0,35 s sur les deux fronts de la spirale (A2, rulStone) ; l'annonce part une fois, 3 s avant.
// NOTE 2026-11 : l'annonce tombait avec la première pierre et couvrait le centre au pire moment ; elle la précède.
// NOTE 2026-11 : un tiers des manches finissaient nulles : la spirale écrasait le dernier debout pendant le temps de
// grâce, ou les deux derniers serrés sur la dernière case libre. Plus de pierre pendant la grâce, et une pierre qui
// noircirait à elle seule tous les survivants attend : le bout de la manche les départage alors aux vies.
// NOTE 2026-11 (A1) : la mort subite s'ouvre STONE_WARN intervalles avant la première chute, s.arc.stoneT comptant à
// rebours jusqu'à elle : chaque case est ombrée 1,05 s avant sa pierre, la première comprise, et rulStoneWarned
// déduit les délais de s.arc.stoneT. Une échéance avancée d'un coup (objet MORT SUBITE) laisse aussi ces 1,05 s.
function arcSudden(s, a) {
  const every = Math.round(RT_STONE_SECONDS * FPS)
  if (!s.arc.warned && s.n >= s.deadline - Math.round(STONE_WARN_SECONDS * FPS)) {
    s.arc.warned = true
    metQueue(s, 'MORT SUBITE', rulFxColor('bad'))
  }
  if (!s.arc.sudden) {
    // Un intervalle dure every + 1 pas, la recharge puis le pas de la chute : c'est le rythme que lit rulStoneWarned.
    const lead = STONE_WARN * (every + 1)
    if (s.n < s.deadline - lead) return
    s.arc.sudden = true
    s.arc.stoneT = lead
  }
  arcStoneMarks(s)
  if (s.arc.stoneT > 0) { s.arc.stoneT -= 1; return }
  const head = s.arc.marks.length > 0 ? s.arc.marks[0] : null
  if (!head) return
  // Ombre trop récente pour qu'on ait pu la voir et fuir (spirale dérangée, échéance avancée) : la pierre attend un
  // intervalle (A1).
  if (s.n - head.n < Math.round(STONE_MARK_MIN_SECONDS * FPS)) { s.arc.stoneT = every; return }
  if (arcStoneWouldTie(s, head.i)) return
  rulStone(s, a)
  s.arc.stoneT = every
}

// Retient le pas où chaque case ombrée l'a été pour la première fois (s.arc.marks, dans l'ordre des chutes) : c'est
// ce que montre l'écran, et la seule chose qui autorise une pierre à écraser.
function arcStoneMarks(s) {
  const warned = rulStoneWarned(s)
  const marks = []
  for (let k = 0; k < warned.length; k++) {
    const i = warned[k].i
    let since = s.n
    for (let j = 0; j < s.arc.marks.length; j++) if (s.arc.marks[j].i === i) since = s.arc.marks[j].n
    marks.push({ i: i, n: since })
  }
  s.arc.marks = marks
}

// La pierre de la case i (la tête des ombres) tomberait-elle sur tous les survivants à la fois (deux au moins) ?
function arcStoneWouldTie(s, i) {
  const alive = rulAlive(s)
  if (alive.length < 2) return false
  return alive.every(function (id) { return terIdx(s, s.pl[id].c, s.pl[id].r) === i })
}

// FACE A FACE (A8) : quand il ne reste que deux joueurs debout, l'annonce part une fois par manche ; les deux pseudos
// s'affichent DUEL_NAMES_SECONDS (s.arc.duel.t, pas restants, lu par le dessin), puis le pouls de la mèche bat, plus
// vite sous 10 s de manche. Le jeu garde sa vitesse : seuls le texte et le son changent.
// NOTE 2026-11 : à deux joueurs, la manche est un duel dès le départ, et l'annonce couvrirait le terrain surprise et le
// défi au moment où on les lit : elle ne vaut, comme au Plateau, que pour une partie commencée à trois ou plus.
function arcDuel(s, a) {
  const d = s.arc.duel
  const alive = rulAlive(s)
  if (!d) {
    if (alive.length !== 2 || a.players.length < 3) return
    s.arc.duel = { t: Math.round(DUEL_NAMES_SECONDS * FPS), ids: alive }
    metQueue(s, 'FACE A FACE', rulFxColor('band'))
    return
  }
  if (d.t > 0) { d.t -= 1; return }
  // Un revenant revenu en jeu rompt le duel : le pouls se tait tant qu'ils sont plus de deux.
  if (alive.length !== 2) return
  s.arc.pulse -= 1
  if (s.arc.pulse > 0) return
  const fast = s.n >= Math.round((RT_ROUND_SECONDS - ARC_PULSE_FAST_LEFT) * FPS)
  s.arc.pulse = Math.round((fast ? ARC_PULSE_FAST_SECONDS : ARC_PULSE_SECONDS) * FPS)
  rulSfx(s, a, 'blip', fast ? 2 : 1)
}

// Le seul debout, sinon le seul qui a le plus de vies parmi les debout ; -1 pour une manche nulle.
function arcLeader(s, alive) {
  let best = -1
  for (let k = 0; k < alive.length; k++) if (s.pl[alive[k]].lives > best) best = s.pl[alive[k]].lives
  const leaders = alive.filter(function (id) { return s.pl[id].lives === best })
  return leaders.length === 1 ? leaders[0] : -1
}

// Fin de manche (§4.5, A8) : au pas où la vague laisse au plus un debout, la manche est jouée et le vainqueur connu.
// Le coup de grâce au ralenti la montre (s.arc.slow, SLOW_SECONDS, sur la case de la victime, entre les deux pour un
// DOUBLE KO), puis arcUpdate la clôt. Au bout des 120 s, le plus de vies l'emporte, sans ralenti ; l'égalité est nulle.
// NOTE 2026-11 : le ralenti remplace la seconde de grâce (ARC_END_DELAY) : une manche nulle ne vient plus que de
// derniers tombés dans la même vague, et l'annonce DOUBLE KO le dit.
function arcCheckEnd(s, a, before) {
  if (s.ranked || s.arc.slow) return
  const alive = rulAlive(s)
  const timeUp = s.n >= Math.round(RT_ROUND_SECONDS * FPS)
  if (alive.length > 1 && !timeUp) return
  const fallen = before.filter(function (id) { return !s.pl[id].alive })
  if (alive.length > 1 || fallen.length === 0) { arcCloseRound(s, a, arcLeader(s, alive)); return }
  let c = 0
  let r = 0
  for (let k = 0; k < fallen.length; k++) { c += s.pl[fallen[k]].c; r += s.pl[fallen[k]].r }
  const ko = alive.length === 0 && fallen.length > 1
  s.arc.slow = { t: Math.round(SLOW_SECONDS * FPS), c: Math.round(c / fallen.length), r: Math.round(r / fallen.length),
    winner: arcLeader(s, alive), ko: ko }
  if (ko) metQueue(s, 'DOUBLE KO', rulFxColor('bad'))
}

// Clôt la manche : classement et +25 aux survivants (rulRankFinish), mesures du match, puis metRoundEnd à la place de
// a.roundEnd (contrat de la méta) : manche ordinaire, a.roundEnd tout de suite ; manche décisive, BILAN d'abord (§7.2),
// a.roundEnd ensuite, pour que le noyau compte aussi la dernière manche. s.arc.final garde l'issue pour le dessin.
// Les titres passent après : le règlement de la méta en donne sur la seule dernière manche, ceux du match font foi (E15).
function arcCloseRound(s, a, winner) {
  rulRankFinish(s, a)
  arcAccumulate(s, a)
  if (winner >= 0) {
    const L = terLayout(s, a)
    const p = s.pl[winner]
    a.burst(terCellX(L, p.x), terCellY(L, p.y), a.players[winner].color, 30)
  }
  s.arc.final = { winner: winner }
  metRoundEnd(s, a, winner >= 0 ? winner : null)
  arcAwards(s, a)
}

// ===== Titres de fin (T9, E15) : lus sur le match entier, redonnés à chaque fin de manche (le dernier compte) =====

// Les fiches de s.pl repartent à zéro à chaque manche : leurs mesures s'ajoutent à celles du match.
function arcAccumulate(s, a) {
  for (let id = 0; id < s.pl.length; id++) {
    const st = s.pl[id].stats
    const tot = s.arc.tot[id]
    tot.chain = Math.max(tot.chain, st.chain)
    tot.kicked += st.kicked
    tot.crates += st.crates
    tot.self += st.self
    tot.taken += st.taken
    tot.bad += st.bad
    tot.picks += st.picks
    tot.catches += st.catches || 0
    // A10 : techniques et style de la manche, cumulés sur le match pour la méta (A17).
    tot.style += st.style || 0
    if (Array.isArray(st.tech)) for (let k = 0; k < st.tech.length; k++) tot.tech[k] = (tot.tech[k] || 0) + st.tech[k]
    tot.rounds += 1
    if (s.pl[id].alive && !s.pl[id].ghost) tot.lived += 1
  }
  // A14 : le défi relevé de la manche compte pour le titre DEFI RELEVE.
  if (s.dare && s.dare.by >= 0 && s.arc.tot[s.dare.by]) s.arc.tot[s.dare.by].dares += 1
}

// Mesure d'un joueur pour un titre ; INTOUCHABLE : aucun coup reçu de tout le match et au moins une manche finie debout
// (écrasé par une pierre sans avoir été touché, on n'est pas intouchable).
function arcTitleValue(s, id, title) {
  const tot = s.arc.tot[id]
  if (title.stat === 'clean') return tot.taken === 0 && tot.lived > 0 ? 1 : 0
  return tot[title.stat]
}

// Chaque titre va d'abord au meilleur joueur qui n'en a pas encore et le mérite ; puis chacun des autres prend le
// premier titre qu'il mérite (partagé), sinon BON PUBLIC : tout le monde repart avec quelque chose, le dernier compris.
function arcAwards(s, a) {
  const n = a.players.length
  const given = new Array(n).fill('')
  // Titre de maître (A17), posé au règlement seulement ('' avant) : ces titres remplacent ceux de metAwards, il passe
  // donc ici juste après REGICIDE et DEFI RELEVE, au même rang que dans metAwards.
  const master = s.meta && Array.isArray(s.meta.master) ? s.meta.master : []
  for (let t = 0; t < ARC_TITLES.length; t++) {
    if (t === ARC_MASTER_AT) for (let id = 0; id < n; id++) if (given[id] === '' && master[id]) given[id] = master[id]
    let best = -1
    for (let id = 0; id < n; id++) {
      if (given[id] !== '' || arcTitleValue(s, id, ARC_TITLES[t]) < ARC_TITLES[t].min) continue
      if (best < 0 || arcTitleValue(s, id, ARC_TITLES[t]) > arcTitleValue(s, best, ARC_TITLES[t])) best = id
    }
    if (best >= 0) given[best] = ARC_TITLES[t].text
  }
  for (let id = 0; id < n; id++) {
    for (let t = 0; t < ARC_TITLES.length && given[id] === ''; t++) {
      if (arcTitleValue(s, id, ARC_TITLES[t]) >= ARC_TITLES[t].min) given[id] = ARC_TITLES[t].text
    }
    a.award(a.players[id], given[id] !== '' ? given[id] : AWARD_FALLBACK)
  }
}

// ===== Un pas de manche =====
// A pose (GLISSADE si l'on glisse croix lâchée, A10) ; B amortit le pétard qui arrive, sinon pousse (A13). Un B sans
// effet reste gardé ARC_B_BUFFER pas ; le refus ne sonne qu'au bout (C8).
// NOTE 2026-11 : un appui refusé (sans pétard en stock, rien à pousser) restait muet (C8).
function arcButtons(s, a, id, who) {
  const p = s.pl[id]
  const m = s.arc.m[id]
  if (a.pressed(who, 'a')) {
    if (rulPlace(s, a, id)) s.bombs[rulBombAt(s, p.c, p.r)].slide = m.coast
    else rulSfx(s, a, 'blip')
  }
  if (a.pressed(who, 'b')) m.bBuf = ARC_B_BUFFER
  if (!(m.bBuf > 0)) return
  if (arcCatch(s, a, id) || arcPush(s, a, id)) { m.bBuf = 0; return }
  m.bBuf -= 1
  if (m.bBuf === 0) rulSfx(s, a, 'blip')
}

// Ordre : entrées (déplacement, A poser, B amortir ou pousser ; revenants sur le liseré), pétards qui filent, chutes
// des dalles-canons (rulDropTick, A12), mèches et vague (rulCountdown, rulIgniteDue, rulWave, dans l'ordre du socle),
// flammes qui durent, pierres, couronne abattue, retours et nouveaux revenants, duel, fin de manche.
function arcUpdate(s, a) {
  if (!s.arc) arcInit(s, a)
  if (s.phase !== PH_PLAY || s.ranked) return
  // A8 : pendant le coup de grâce, le temps du jeu est figé et les entrées ne sont plus lues (90-jeu ralentit les
  // flammes et la suie, le dessin resserre la cour) ; la manche se clôt au bout.
  if (s.arc.slow) {
    s.arc.slow.t -= 1
    if (s.arc.slow.t > 0) return
    const winner = s.arc.slow.winner
    s.arc.slow = null
    arcCloseRound(s, a, winner)
    return
  }
  s.n += 1
  // C5 : les commandes se redisent au premier pas d'action de chaque manche, après l'écran des enjeux.
  if (s.n === 1) for (let id = 0; id < a.players.length; id++) a.tell(a.players[id], ARC_TELL_PAD)
  const before = rulAlive(s)
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    const who = a.players[id]
    if (!p || !who) continue
    const inp = a.input(who)
    if (p.ghost) { arcGhostUpdate(s, a, id, inp); continue }
    if (!p.alive) continue
    arcMove(s, a, id, inp)
    arcButtons(s, a, id, who)
  }
  arcBombsMove(s, a)
  rulBeltBeat(s, a)
  rulDropTick(s, a)
  rulCountdown(s, a, 1)
  rulIgniteDue(s, a)
  rulWave(s, a)
  for (let id = 0; id < s.pl.length; id++) if (s.pl[id]) arcFlameTouch(s, a, id)
  arcSudden(s, a)
  arcBounty(s, a, before)
  arcGhostReturns(s, a, before)
  arcGhostify(s, a)
  // Un pétard de revenant rend aussi un pétard à son lanceur : le stock ne dépasse jamais la capacité.
  for (let id = 0; id < s.pl.length; id++) if (s.pl[id]) s.pl[id].stock = Math.min(s.pl[id].stock, s.pl[id].cap)
  arcDuel(s, a)
  arcCheckEnd(s, a, before)
}

// ===== Aventure (coop en temps réel, 12 niveaux, DESIGN §8) et Puits (A15) =====
// Monstres et boss inventés (K1), état dans s.adv ; sans vie, revenant jusqu'au niveau suivant.

// Monstres (k) : nom, coups, vitesse (cases/s), pièces, points.
const ADV_MONS = [
  { name: 'MECHON', hp: 1, speed: 1.6, coins: 1, pts: 10 },
  { name: 'FOUINEUR', hp: 1, speed: 1.7, coins: 1, pts: 15 },
  { name: 'SPECTRE', hp: 1, speed: 1.0, coins: 2, pts: 15 },
  { name: 'GOBE-PETARD', hp: 1, speed: 1.4, coins: 2, pts: 20 },
  { name: 'CARAPACE', hp: 2, speed: 1.3, coins: 2, pts: 20 },
  { name: 'ECLAIR', hp: 1, speed: 3.4, coins: 3, pts: 25 },
]
// Lettres des monstres (ordre d'ADV_MONS) et du boss dans les cartes, lues comme du sol.
const ADV_MON_LETTERS = 'mfsgcz'
const ADV_BOSS_LETTER = 'B'
// Fouineur : vitesse de chasse et portée du regard (cases, pilier ou caisse coupe la vue).
const ADV_CHASE_SPEED = 2.5
const ADV_SIGHT = 7
// Chance de tourner à un carrefour ; un Spectre hante une fois sur deux.
const ADV_TURN_CHANCE = 0.3
const ADV_HAUNT_CHANCE = 0.5
// Gobe-pétard : garde 2 s, recrache (mèche 0,6 s, E11), jeûne 3 s ; Carapace : 1 s cachée.
const ADV_SPIT_SECONDS = 2
const ADV_SPIT_FUSE = 0.6
const ADV_EAT_COOLDOWN = 3
const ADV_HIDE_SECONDS = 1
// Un monstre touché reste intouchable 0,4 s : une flamme qui dure ne compte qu'une fois.
const ADV_MON_INV = 0.4
// Contact (en cases) d'un monstre ou du boss : -1 vie.
const ADV_TOUCH = 0.65
// Place de retour d'un revenant : un monstre à moins de 2,5 cases d'un départ le rend bien plus cher que la distance.
const ADV_RESPAWN_NEAR = 2.5
const ADV_RESPAWN_NEAR_COST = 10
const ADV_BOSS_TOUCH = 1.1
// Furie : passé 75 s dans un niveau, 30 % plus vite (P4).
const ADV_RAGE_SECONDS = 75
const ADV_RAGE = 1.3

// Boss : gardes = seuils de vie que seul un combo brise (P6) ; every : secondes entre attaques.
const ADV_BOSSES = [
  { name: 'TONNEAU GEANT', hp: 8, gates: [4, 1], speed: 0.9, every: 3.2 },
  { name: 'REINE GIVRE', hp: 10, gates: [7, 4, 1], speed: 1.1, every: 2.8 },
  { name: "L'ARTIFICIER", hp: 12, gates: [8, 4, 1], speed: 1.2, every: 2.6 },
]
const ADV_BOSS_SPEED_STEP = 0.3
// Chaque phase attaque plus souvent (facteur sur every).
const ADV_BOSS_HASTE = 0.8
// Fenêtre d'un combo : les coups des 0,3 s qui suivent le premier comptent ensemble.
const ADV_COMBO_SECONDS = 0.3
const ADV_COMBO_DAMAGE = 2
// Attaques annoncées : case marquée 0,5 s avant le coup (E11, O5).
const ADV_WARN_SECONDS = 0.5
// Tonneau : pétards lâchés autour des joueurs, 3 puis 5 par attaque.
const ADV_DROP_RANGE = 2
const ADV_DROP_FUSE = 0.9
const ADV_DROP_COUNT = 3
const ADV_DROP_STEP = 2
// Reine Givre : croix de 3 cases, une de plus par phase ; le givre glace le sol.
const ADV_FROST_REACH = 3
// Artificier : bouquets en croix autour des joueurs, 2 puis 3 puis 4.
const ADV_FIRE_COUNT = 2
// Invocations de chaque boss (genre, nombre par phase passée) ; plafond des monstres.
const ADV_SUMMONS = [[MON_MECHON, 1], [MON_ECLAIR, 1], [MON_FOUINEUR, 2]]
const ADV_MAX_MONS = 24

// Joueurs : 2 s dehors après un coup (P5, E8) ; revenant : un lancer toutes les 6 s.
const ADV_AWAY_SECONDS = 2
const ADV_THROW_SECONDS = 6
const ADV_GHOST_SPEED = 4
const ADV_CORNER = 0.4
const ADV_EPS = 0.001
// Or (§7.2) : 30 pièces au plus par niveau pour l'équipe (s.adv.coins, lu par la méta).
const ADV_GOLD_LEVEL = 30
const ADV_PTS_COIN = 2
const ADV_PTS_BOSS = 50
const ADV_MAX_DROPS = 60
const ADV_MAX_WARN = 120
// Titres redonnés toutes les 10 s, pour une fin au bout du temps (E15).
const ADV_AWARD_EVERY = 600
// Une vague toutes les 0,1 s : lisible à l'oeil, sans saturer le son (H2).
const ADV_WAVE_STEPS = 6

// Mondes, annoncés au premier niveau de chacun (§8).
const ADV_WORLDS = ['LES JARDINS', 'CAVES DE GIVRE', 'FORGE ROYALE']
const ADV_PER_WORLD = 4
// Les 12 niveaux, 15 × 11 : idée annoncée (P4), boss (-1 sans), souffle perçant.
const ADV_LEVELS = [
  { idea: 'EN AVANT !', boss: -1, pierce: false, map: [
    '....?x?..?x?..m',
    '.#.#?#.#x#?#.#.',
    '...?..x?..?..x.',
    '.#.#.#?#?#.#?#.',
    '1.3.?x..m.?x?..',
    '.#.#?#x#.#?#.#e',
    '2.4.?x..?.?x?.m',
    '.#.#.#?#?#.#?#.',
    '...?..x?..?..x.',
    '.#.#?#.#x#?#.#.',
    '....?x?..?x?..m'] },
  { idea: 'FOUINEURS', boss: -1, pierce: false, map: [
    '..?x?x.?x?x..fe',
    '.#?#.#x#.#?#.#.',
    '..x?..?x?..x?.m',
    '.#.#x#.#?#x#.#.',
    '1.3..?x?.f.?x?.',
    '.#.#?#.#x#.#?#.',
    '2.4..?x?.m.?x?.',
    '.#.#x#.#?#x#.#.',
    '..x?..?x?..x?.f',
    '.#?#.#x#.#?#.#.',
    '..?x?x.?x?x..m.'] },
  { idea: 'PASSAGES', boss: -1, pierce: false, map: [
    '....?x?.?x?...m',
    '.#?#.#x#x#.#?#.',
    'o..x?..m..?x..o',
    '.#.#x#?#?#x#.#.',
    '1.3..?x.x?..?f.',
    '.#.#?#.#.#?#.#e',
    '2.4..?x.x?..?m.',
    '.#.#x#?#?#x#.#.',
    'o..x?..f..?x..o',
    '.#?#.#x#x#.#?#.',
    '....?x?.?x?...f'] },
  { idea: 'TONNEAU GEANT', boss: BOSS_TONNEAU, pierce: false, map: [
    '...............',
    '.#..?.#.#.?..#.',
    '..?.......?....',
    '.#...#...#...#.',
    '1.3..........?.',
    '.#.#...E...B.#.',
    '2.4..........?.',
    '.#...#...#...#.',
    '..?.......?....',
    '.#..?.#.#.?..#.',
    '...............'] },
  { idea: 'SOL DE GLACE', boss: -1, pierce: false, map: [
    '..~~?x?~~?x?~~s',
    '.#~#.#x#.#?#~#.',
    '..~..?~~~?..~.m',
    '.#~#x#~#~#x#~#.',
    '1.3.~~~s~~~.?x.',
    '.#.#~#?#?#~#.#e',
    '2.4.~~~m~~~.?x.',
    '.#~#x#~#~#x#~#.',
    '..~..?~~~?..~.s',
    '.#~#.#x#.#?#~#.',
    '..~~?x?~~?x?~~m'] },
  { idea: 'DALLES PIEGEES', boss: -1, pierce: false, map: [
    '....?x^x?...?.g',
    '.#.#?#.#.#x#.#.',
    '..?^..?x?..^?.m',
    '.#x#.#^#^#.#x#.',
    '1.3..?x.g.x?...',
    '.#.#^#.#.#.#^#e',
    '2.4..?x.m.x?...',
    '.#x#.#^#^#.#x#.',
    '..?^..?x?..^?.g',
    '.#.#?#.#.#x#.#.',
    '....?x^x?...?.m'] },
  { idea: 'CARAPACES', boss: -1, pierce: false, map: [
    '..~~?x?^?x?~~.c',
    '.#~#.#x#x#.#~#.',
    '..~.?^.c.^?.~.m',
    '.#x#~#?#?#~#x#.',
    '1.3.~~x.x~~.?.s',
    '.#.#~#^#^#~#.#e',
    '2.4.~~x.x~~.?.c',
    '.#x#~#?#?#~#x#.',
    '..~.?^.m.^?.~.m',
    '.#~#.#x#x#.#~#.',
    '..~~?x?^?x?~~.c'] },
  { idea: 'REINE GIVRE', boss: BOSS_REINE, pierce: false, map: [
    '~~~~~~~~~~~~~~~',
    '~#~~?~#~#~?~~#~',
    '~~?~~~~~~~~~?~~',
    '~#~~~#~~~#~~~#~',
    '1.3~~~~~~~~~~?~',
    '.#.#~~~E~~~B~#~',
    '2.4~~~~~~~~~~?~',
    '~#~~~#~~~#~~~#~',
    '~~?~~~~~~~~~?~~',
    '~#~~?~#~#~?~~#~',
    '~~~~~~~~~~~~~~~'] },
  { idea: 'BARRES DE FER', boss: -1, pierce: false, map: [
    '....?x?.?x?...z',
    '.#?#.#x#x#.#?#.',
    '..===========.m',
    '.#=#x#?#?#x#=#.',
    '13=.?x.z.x?.=..',
    '.#=#.#?#?#.#=#e',
    '24=.?x.m.x?.=..',
    '.#=#x#?#?#x#=#.',
    '..===========.z',
    '.#?#.#x#x#.#?#.',
    '....?x?.?x?...m'] },
  { idea: 'FEU PERCANT', boss: -1, pierce: true, map: [
    '..xx?xxx?xx?x.c',
    '.#x#x#?#x#x#?#.',
    '..?xx?.g.?xx?.f',
    '.#x#?#x#x#?#x#.',
    '1.3.xx?.?xx?.c.',
    '.#.#x#x#x#x#.#e',
    '2.4.xx?.?xx?.g.',
    '.#x#?#x#x#?#x#.',
    '..?xx?.f.?xx?.c',
    '.#x#x#?#x#x#?#.',
    '..xx?xxx?xx?x.f'] },
  { idea: 'TOUT A LA FOIS', boss: -1, pierce: true, map: [
    '..~~?x?.?x?~~.z',
    '.#~#^#x#x#^#~#.',
    'o.===========.o',
    '.#=#x#?#?#x#=#.',
    '13=.?^.s.^?.=.g',
    '.#=#~#?#?#~#=#e',
    '24=.?^.c.^?.=.f',
    '.#=#x#?#?#x#=#.',
    'o.===========.o',
    '.#~#^#x#x#^#~#.',
    '..~~?x?.?x?~~.m'] },
  { idea: "L'ARTIFICIER", boss: BOSS_ARTIFICIER, pierce: true, map: [
    '...............',
    '.#..?.#.#.?..#.',
    '..===========..',
    '.#=..#...#..=#.',
    '13=..........=?',
    '.#=#...E...B=#.',
    '24=..........=?',
    '.#=..#...#..=#.',
    '..===========..',
    '.#..?.#.#.?..#.',
    '...............'] },
]

// Fiches de toute l'aventure, créées une fois : pièces, titres, away, slide, throwT, came.
function advFresh(s, a) {
  const A = s.adv
  if (Array.isArray(A.coinsN) && A.coinsN.length === a.players.length) return
  const n = a.players.length
  const zeros = function () { return new Array(n).fill(0) }
  A.coins = 0; A.lvCoins = 0; A.coinsN = zeros(); A.saves = zeros(); A.bossDmg = zeros(); A.firstOut = zeros()
  A.comebacks = zeros(); A.taken = zeros(); A.hits = zeros(); A.away = zeros(); A.throwT = zeros()
  A.streak = zeros(); A.slide = new Array(n).fill(-1); A.came = new Array(n).fill(false)
  A.bBuf = zeros()
  A.drops = []; A.warn = []; A.t = 0; A.leaving = false; A.rage = false; A.world = 0
}

// Plateau vidé (les pétardiers gardent leurs bonus), dalles-canon comprises (A12).
function advClearBoard(s) {
  s.bombs = []; s.flames = []; s.fx = []; s.order = []; s.drops = []
  s.wave = 0; s.chain = null; s.ranked = false; s.rank = []
  s.n = 0; s.spiral = 0; s.lastCrate = false; s.deadline = NO_DEADLINE
}

// Remise en jeu (revenant : une vie, bonus du départ) ; `shield` : invulnérable (E8).
function advReturn(s, a, id, spot, shield) {
  let p = s.pl[id]
  if (!p || !p.alive || p.ghost) {
    const o = p
    p = rulPlayer(s, a, id, spot)
    if (o) { p.stats = o.stats; p.lives = 1 }
    // NOTE 2026-11 : au Puits, les objets ramassés restent toute la descente, revenant compris (A15, T6).
    if (o && s.pit) { p.cap = o.cap; p.range = o.range; p.fuse = o.fuse; p.speed = o.speed; p.push = o.push }
    s.pl[id] = p
  }
  p.c = spot[0]; p.r = spot[1]; p.x = spot[0]; p.y = spot[1]; p.dir = 2
  p.stock = p.cap
  p.inv = shield ? Math.round(INVULN_RT * FPS) : 0
  s.adv.away[id] = 0; s.adv.slide[id] = -1; s.adv.throwT[id] = 0
  s.order = s.order.filter(function (k) { return k !== id })
}

// Présent : ni sorti, ni revenant, ni en attente de retour.
function advPresent(s, id) {
  const p = s.pl[id]
  return !!p && p.alive && !p.ghost && s.adv.away[id] === 0
}

// Retour près du groupe (P5, O4), loin des monstres.
function advRespawnSpot(s, a, id) {
  let gx = 0, gy = 0, n = 0
  for (let k = 0; k < s.pl.length; k++) if (k !== id && advPresent(s, k)) { gx += s.pl[k].x; gy += s.pl[k].y; n++ }
  const own = s.spawns[id % s.spawns.length]
  if (n === 0) return s.pit ? pitSafe(s, a, own) : own
  let best = own, bestCost = 1e9
  for (let j = 0; j < s.spawns.length; j++) {
    const sp = s.spawns[j]
    let cost = a.dist(sp[0], sp[1], gx / n, gy / n)
    for (let m = 0; m < s.adv.mons.length; m++) {
      if (a.dist(sp[0], sp[1], s.adv.mons[m].x, s.adv.mons[m].y) < ADV_RESPAWN_NEAR) cost += ADV_RESPAWN_NEAR_COST
    }
    if (cost < bestCost) { bestCost = cost; best = sp }
  }
  return s.pit ? pitSafe(s, a, best) : best
}

// Monstre neuf : case visée (tc, tr), d (DIRS, -1 arrêté), minuteries en pas, meal.
function advNewMon(s, k, c, r) {
  if (s.adv.mons.length >= ADV_MAX_MONS) return null
  const m = { k: k, c: c, r: r, x: c, y: r, tc: c, tr: r, d: -1, hp: (k === MON_CARAPACE && pitMut(s, 'shell')) || ADV_MONS[k].hp, inv: 0, hide: 0, eat: 0,
    meal: null, cool: 0, dead: false }
  s.adv.mons.push(m)
  return m
}

// Boss neuf : gates (gardes), atk (pas avant l'attaque), win/wb/wo (fenêtre de combo).
function advNewBoss(s, k, c, r) {
  const def = ADV_BOSSES[k]
  s.adv.boss = { k: k, c: c, r: r, x: c, y: r, tc: c, tr: r, d: -1, hp: def.hp, max: def.hp, phase: 0,
    gates: def.gates.slice(), guard: false, inv: 0, atk: Math.round(def.every * FPS), win: 0, wb: 0, wo: [], dead: false }
}

function advSpawnFromMap(s, a, lvl) {
  s.adv.mons = []
  s.adv.boss = null
  for (let r = 0; r < lvl.map.length && r < s.rows; r++) {
    for (let c = 0; c < lvl.map[r].length && c < s.cols; c++) {
      const ch = lvl.map[r].charAt(c)
      const k = ADV_MON_LETTERS.indexOf(ch)
      if (k >= 0) advNewMon(s, k, c, r)
      else if (ch === ADV_BOSS_LETTER && lvl.boss >= 0) advNewBoss(s, lvl.boss, c, r)
    }
  }
}

// Ouverture d'un niveau ou d'un étage (revenant ou écrasé : une vie).
function advOpen(s, a, lvl) {
  const back = []
  for (let id = 0; id < a.players.length; id++) back.push(!!(s.pl && s.pl[id] && (s.pl[id].ghost || !s.pl[id].alive)))
  advFresh(s, a)
  const A = s.adv
  A.tellBack = back
  s.terrain = { ice: false, passages: false, bars: false, traps: false, pierce: lvl.pierce === true }
  s.surprise = ''
  if (!terLoadMap(s, a, lvl.map)) terBuild(s, a)
  s.terrain.passages = s.portals.length > 1
  s.terrain.bars = s.floor.indexOf(FLOOR_BAR) >= 0
  s.terrain.traps = s.floor.indexOf(FLOOR_TRAP) >= 0
  advClearBoard(s)
  for (let id = 0; id < a.players.length; id++) advReturn(s, a, id, s.spawns[id % s.spawns.length], false)
  advSpawnFromMap(s, a, lvl)
  A.drops = []; A.warn = []; A.t = 0; A.exitOpen = false; A.leaving = false; A.rage = false; A.lvCoins = 0
  for (let id = 0; id < a.players.length; id++) {
    A.came[id] = false; A.streak[id] = 0
    A.taken[id] = s.pl[id].stats.taken; A.hits[id] = s.pl[id].stats.hits
  }
  s.phase = PH_PLAY
}

// Niveau donné par le SDK : ouverture, annonces du monde et de l'idée (P4, T10).
function advStage(s, a) {
  const k = a.clamp(Math.round(a.stage) || 1, 1, ADV_LEVELS.length) - 1
  const lvl = ADV_LEVELS[k]
  advOpen(s, a, lvl)
  s.adv.stage = k + 1
  s.adv.world = Math.floor(k / ADV_PER_WORLD)
  if (k % ADV_PER_WORLD === 0) metQueue(s, ADV_WORLDS[s.adv.world], rulFxColor('band'))
  metQueue(s, lvl.idea, rulFxColor(lvl.boss >= 0 ? 'bad' : 'ice'))
}

// Sol libre sans pétard, sauf celui que le pétardier quitte (sans y revenir).
function advPass(s, p, c, r) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR) return false
  return rulBombAt(s, c, r) < 0 || (c === p.c && r === p.r)
}

// Avance d'au plus `dist` cases sur les couloirs (aide aux coins, §6) ; rend la distance.
function advStep(s, p, d, dist) {
  const horiz = DIRS[d][0] !== 0
  const sgn = horiz ? DIRS[d][0] : DIRS[d][1]
  const along = horiz ? p.x : p.y
  const across = horiz ? p.y : p.x
  const at = Math.round(along)
  const open = function (ln) { return horiz ? advPass(s, p, at + sgn, ln) : advPass(s, p, ln, at + sgn) }
  let lane = Math.round(across)
  const side = across > lane ? 1 : -1
  if (!open(lane) && Math.abs(across - lane) > ADV_CORNER && open(lane + side)) lane += side
  let na = along
  let nx = across
  const off = lane - across
  if (Math.abs(off) > ADV_EPS) {
    if (!open(lane)) return 0
    const shift = Math.min(dist, Math.abs(off))
    nx = across + (off > 0 ? shift : -shift)
    na = along + sgn * (dist - shift)
  } else if (open(lane)) {
    nx = lane
    na = along + sgn * dist
  } else {
    nx = lane
    na = Math.abs(at - along) <= dist ? at : along + (at > along ? dist : -dist)
  }
  const moved = Math.abs(na - along) + Math.abs(nx - across)
  if (horiz) { p.x = na; p.y = nx } else { p.y = na; p.x = nx }
  return moved
}

// En diagonale, on tente de tourner ; sur la glace, l'élan dure jusqu'à la butée (§4.3).
function advMovePlayer(s, a, id) {
  const p = s.pl[id]
  const A = s.adv
  const inp = a.input(id)
  const ix = inp.x > 0.5 ? 1 : (inp.x < -0.5 ? -1 : 0)
  const iy = inp.y > 0.5 ? 1 : (inp.y < -0.5 ? -1 : 0)
  const onIce = terIce(s, p.c, p.r)
  const h = ix > 0 ? 0 : 1
  const v = iy > 0 ? 2 : 3
  let order = []
  if (ix !== 0 && iy !== 0) order = DIRS[p.dir][0] !== 0 ? [v, h] : [h, v]
  else if (ix !== 0) order = [h]
  else if (iy !== 0) order = [v]
  else if (onIce && A.slide[id] >= 0) order = [A.slide[id]]
  let moved = 0
  for (let k = 0; k < order.length && moved <= 0; k++) {
    moved = advStep(s, p, order[k], p.speed * a.dt)
    if (moved > 0) p.dir = order[k]
  }
  if (order.length > 0 && moved <= 0) p.dir = order[0]
  A.slide[id] = onIce && moved > 0 ? p.dir : -1
  const nc = a.clamp(Math.round(p.x), 0, s.cols - 1)
  const nr = a.clamp(Math.round(p.y), 0, s.rows - 1)
  if (nc !== p.c || nr !== p.r) {
    p.c = nc
    p.r = nr
    advEnter(s, a, id)
  }
}

// Arrivée : objet, pièces, dalle piégée, passage vers le jumeau libre (C2-037).
function advEnter(s, a, id) {
  const p = s.pl[id]
  rulPick(s, a, id)
  advTakeCoins(s, a, id)
  const f = s.floor[terIdx(s, p.c, p.r)]
  if (f === FLOOR_TRAP) rulDrop(s, a, p.c, p.r)
  if (f !== FLOOR_PASSAGE) return
  const j = terPortalExit(s, p.c, p.r)
  if (j < 0) return
  const c = j % s.cols
  const r = (j - c) / s.cols
  if (!terFree(s, c, r)) return
  rulFx(s, 'portal', p.c, p.r, SPARK_SECONDS, id)
  p.c = c; p.r = r; p.x = c; p.y = r
  rulPick(s, a, id)
  advTakeCoins(s, a, id)
  rulSfx(s, a, 'jump')
}

// Pièces : 30 or au plus par niveau pour l'équipe ; la série monte la note (H6).
function advTakeCoins(s, a, id) {
  const p = s.pl[id]
  const A = s.adv
  for (let k = A.drops.length - 1; k >= 0; k--) {
    const d = A.drops[k]
    if (d.c !== p.c || d.r !== p.r) continue
    A.drops.splice(k, 1)
    const got = Math.min(Math.max(0, ADV_GOLD_LEVEL - A.lvCoins), d.n)
    A.lvCoins += got; A.coins += got; A.coinsN[id] += d.n
    a.addScore(id, ADV_PTS_COIN * d.n)
    rulSfx(s, a, 'coin', a.clamp(A.streak[id], 0, 12))
    A.streak[id] += 1
    const L = terLayout(s, a)
    a.popup(terCellX(L, p.c), terCellY(L, p.r) - L.cell / 2, '+' + d.n, rulFxColor('band'))
  }
}

// NOTE 2026-11 (A13) : B arrête un pétard qui file vers soi s'il arrive dans 0,35 s, fenêtre en temps (C11).
const ADV_CATCH_SECONDS = 0.35
const ADV_CATCH_KEEP = 0.15

// Amorti au centre de sa case, le pétard se repousse aussitôt (renvoi).
function advCatch(s, a, id) {
  const p = s.pl[id]
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    const v = Math.abs(b.vx) + Math.abs(b.vy)
    if (v === 0) continue
    const horiz = b.vx !== 0
    const sx = Math.sign(b.vx)
    const sy = Math.sign(b.vy)
    if (horiz ? b.r !== p.r : b.c !== p.c) continue
    const gap = horiz ? (p.c - b.x) * sx : (p.r - b.y) * sy
    if (gap <= 0 || gap > v * ADV_CATCH_SECONDS) continue
    const cells = horiz ? (p.c - b.c) * sx : (p.r - b.r) * sy
    let clear = true
    for (let j = 1; j < cells && clear; j++) clear = advBombRoom(s, b.c + sx * j, b.r + sy * j)
    if (!clear) continue
    b.x = b.c; b.y = b.r; b.vx = 0; b.vy = 0
    p.stats.catches += 1
    rulFx(s, 'poof', b.c, b.r, SPARK_SECONDS, id)
    rulTechAward(s, a, id, TECH_CATCH, p.c, p.r)
    return true
  }
  return false
}

// Pousser (B) : le pétard voisin du regard file (§6) ; l'amorti passe avant (A13, C4).
function advKick(s, a, id) {
  if (advCatch(s, a, id)) return true
  const p = s.pl[id]
  const bi = rulBombAt(s, p.c + DIRS[p.dir][0], p.r + DIRS[p.dir][1])
  if (bi < 0) return false
  const b = s.bombs[bi]
  if (b.vx !== 0 || b.vy !== 0 || b.lit >= 0) return false
  const v = PUSH_BASE_SPEED + PUSH_STEP_SPEED * p.push
  b.vx = DIRS[p.dir][0] * v
  b.vy = DIRS[p.dir][1] * v
  b.kick = id
  rulSfx(s, a, 'bounce')
  return true
}

// Point du liseré le plus proche de (x, y), pris tel quel s'il y est déjà.
function advRim(s, x, y) {
  if (x > -1 && x < s.cols && y > -1 && y < s.rows) {
    const m = Math.min(x + 1, s.cols - x, y + 1, s.rows - y)
    if (m === x + 1) x = -1
    else if (m === s.cols - x) x = s.cols
    else if (m === y + 1) y = -1
    else y = s.rows
  }
  return [x, y]
}

// Tombé pour de bon (Aventure, Puits) : sur le liseré dès ce pas, comme arcGhostify (B8), et le mot REVENANT s'élève
// de sa case (décision du propriétaire, 2026-11-29).
// NOTE 2026-11 : seul le téléphone le disait, et le revenant restait dans la grille jusqu'à son premier appui ; la
// capture du 2026-11-29 a pris une revenante pour une joueuse sortie du terrain (banc avant-partie/bug-hors-terrain).
function advToRim(s, a, id) {
  const p = s.pl[id]
  const L = terLayout(s, a)
  if (a.players[id]) a.popup(terCellX(L, p.c), terCellY(L, p.r) - L.cell / 2, 'REVENANT', a.players[id].color)
  const rim = advRim(s, p.x, p.y)
  p.x = rim[0]
  p.y = rim[1]
}

// Revenant (§8, T11) : sur le liseré, un lancer toutes les 6 s par la case du bord en face.
function advGhost(s, a, id) {
  const p = s.pl[id]
  const A = s.adv
  const inp = a.input(id)
  const v = ADV_GHOST_SPEED * a.dt
  const at = advRim(s, a.clamp(p.x + Math.sign(inp.x) * v, -1, s.cols), a.clamp(p.y + Math.sign(inp.y) * v, -1, s.rows))
  const x = at[0]
  const y = at[1]
  p.x = x
  p.y = y
  if (A.throwT[id] > 0) { A.throwT[id] -= 1; return }
  if (!a.pressed(id, 'a') && !a.pressed(id, 'b')) return
  let d = 1
  if (y <= -1) d = 2
  else if (y >= s.rows) d = 3
  else if (x <= -1) d = 0
  const c = d === 0 ? 0 : (d === 1 ? s.cols - 1 : a.clamp(Math.round(x), 0, s.cols - 1))
  const r = d === 2 ? 0 : (d === 3 ? s.rows - 1 : a.clamp(Math.round(y), 0, s.rows - 1))
  if (!terFree(s, c, r) || s.bombs.length >= MAX_BOMBS) return
  const b = rulNewBomb(s, c, r, id, p.range, p.fuse)
  const sp = PUSH_BASE_SPEED + PUSH_STEP_SPEED * p.push
  b.pass = NO_OWNER
  b.vx = DIRS[d][0] * sp
  b.vy = DIRS[d][1] * sp
  b.kick = id
  p.dir = d
  A.throwT[id] = Math.round(ADV_THROW_SECONDS * FPS)
  rulSfx(s, a, 'shoot')
}

function advBombRoom(s, c, r) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR || rulBombAt(s, c, r) >= 0) return false
  if (terPlayerAt(s, c, r) >= 0) return false
  for (let k = 0; k < s.adv.mons.length; k++) {
    const m = s.adv.mons[k]
    if (Math.round(m.x) === c && Math.round(m.y) === r) return false
  }
  return !(s.adv.boss && advOnBoss(s, s.adv.boss, terIdx(s, c, r)))
}

// Pétards qui filent jusqu'au centre de leur case devant un obstacle (§6).
function advSlideBombs(s, a) {
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    const owner = b.pass >= 0 ? s.pl[b.pass] : null
    if (owner && (owner.c !== b.c || owner.r !== b.r)) b.pass = NO_OWNER
    if (b.vx === 0 && b.vy === 0) continue
    const sx = Math.sign(b.vx)
    const sy = Math.sign(b.vy)
    const nx = b.x + b.vx * a.dt
    const ny = b.y + b.vy * a.dt
    const ahead = (nx - b.c) * sx > 0 || (ny - b.r) * sy > 0
    if (ahead && !advBombRoom(s, b.c + sx, b.r + sy)) {
      b.x = b.c; b.y = b.r; b.vx = 0; b.vy = 0
      continue
    }
    const pc = b.c
    const pr = b.r
    b.x = nx
    b.y = ny
    b.c = a.clamp(Math.round(b.x), 0, s.cols - 1)
    b.r = a.clamp(Math.round(b.y), 0, s.rows - 1)
    if (b.c !== pc || b.r !== pr) advBombPortal(s, b)
  }
}

// NOTE 2026-11 (A11) : un pétard qui entre dans un passage ressort du jumeau libre avec son élan (b.portal),
// une seule fois par entrée dans la case.
function advBombPortal(s, b) {
  if (s.floor[terIdx(s, b.c, b.r)] !== FLOOR_PASSAGE) return
  const j = terPortalExit(s, b.c, b.r)
  if (j < 0) return
  const c = j % s.cols
  const r = (j - c) / s.cols
  if (!advBombRoom(s, c, r)) return
  b.x = c + (b.x - b.c)
  b.y = r + (b.y - b.r)
  b.c = c
  b.r = r
  b.portal = true
  rulFx(s, 'portal', c, r, SPARK_SECONDS, b.kick)
}

// Le boss couvre deux cases de large : case touchée à moins d'une case de lui.
function advOnBoss(s, B, i) {
  const c = i % s.cols
  const r = (i - c) / s.cols
  return Math.abs(c - B.x) < 1 && Math.abs(r - B.y) < 1
}

// Avant la vague : un souffle de joueur sur le boss entre dans la fenêtre de combo.
function advBossBlast(s, a) {
  const B = s.adv.boss
  if (!B) return
  let bars = null
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b.lit < 0 || b.lit > s.wave + 1 || b.owner < 0) continue
    const cells = rulBlast(s, b)
    let touch = false
    let ring = false
    for (let j = 0; j < cells.length && !touch; j++) {
      if (s.floor[cells[j][0]] === FLOOR_BAR) ring = true
      touch = advOnBoss(s, B, cells[j][0])
    }
    if (!touch && ring) {
      if (!bars) bars = rulBarCells(s)
      for (let j = 0; j < bars.length && !touch; j++) touch = advOnBoss(s, B, bars[j])
    }
    if (!touch) continue
    if (B.win <= 0) { B.win = Math.round(ADV_COMBO_SECONDS * FPS); B.wb = 0; B.wo = [] }
    B.wb += 1
    if (B.wo.indexOf(b.owner) < 0) B.wo.push(b.owner)
  }
}

// Seul le Spectre traverse les caisses (pas le boss, qui a m.max).
function advMonFree(s, m, c, r) {
  if (!terIn(s, c, r) || rulBombAt(s, c, r) >= 0) return false
  const cell = s.grid[terIdx(s, c, r)]
  return cell === CELL_FLOOR || (cell === CELL_CRATE && m.k === MON_SPECTRE && !m.max)
}

// Joueur vu dans l'axe à ADV_SIGHT cases, rien entre (Fouineur), ou -1.
function advSeen(s, m) {
  for (let id = 0; id < s.pl.length; id++) {
    if (!advPresent(s, id)) continue
    const p = s.pl[id]
    const dc = p.c - m.c
    const dr = p.r - m.r
    if ((dc !== 0 && dr !== 0) || (dc === 0 && dr === 0) || Math.abs(dc + dr) > ADV_SIGHT) continue
    const d = dc > 0 ? 0 : (dc < 0 ? 1 : (dr > 0 ? 2 : 3))
    let clear = true
    for (let k = 1; k < Math.abs(dc + dr) && clear; k++) {
      clear = s.grid[terIdx(s, m.c + DIRS[d][0] * k, m.r + DIRS[d][1] * k)] === CELL_FLOOR
    }
    if (clear) return d
  }
  return -1
}

function advToward(s, a, m, opts) {
  let best = -1
  let bestD = 1e9
  for (let id = 0; id < s.pl.length; id++) {
    if (!advPresent(s, id)) continue
    for (let k = 0; k < opts.length; k++) {
      const d = a.dist(m.c + DIRS[opts[k]][0], m.r + DIRS[opts[k]][1], s.pl[id].x, s.pl[id].y)
      if (d < bestD) { bestD = d; best = opts[k] }
    }
  }
  return best
}

// Le boss (m.max) vise le plus proche, avec un écart au hasard.
function advMonChoose(s, a, m) {
  if (m.k === MON_GOBE && !m.max && m.meal === null && m.cool === 0) {
    for (let d = 0; d < DIRS.length; d++) {
      const bi = rulBombAt(s, m.c + DIRS[d][0], m.r + DIRS[d][1])
      if (bi < 0 || s.bombs[bi].lit >= 0 || s.bombs[bi].vx !== 0 || s.bombs[bi].vy !== 0) continue
      m.meal = s.bombs[bi]
      s.bombs.splice(bi, 1)
      m.eat = Math.round(ADV_SPIT_SECONDS * FPS)
      rulSfx(s, a, 'jump')
      return d
    }
  }
  const opts = []
  for (let d = 0; d < DIRS.length; d++) if (advMonFree(s, m, m.c + DIRS[d][0], m.r + DIRS[d][1])) opts.push(d)
  if (opts.length === 0) return -1
  const back = m.d >= 0 ? m.d ^ 1 : -1
  const ahead = opts.filter(function (d) { return d !== back })
  const pool = ahead.length > 0 ? ahead : opts
  // NOTE 2026-11 : plus de caisse et un ou deux monstres : ils viennent aux joueurs, sinon la chasse au dernier n'a pas
  // de fin, un robot de portée 1 ne pouvant les attendre que sur leur route (tout le monde reste dans la partie, §0).
  if (!m.max && s.v === 'aventure' && !s.adv.boss && s.adv.mons.length <= 2 && s.grid.indexOf(CELL_CRATE) < 0) {
    return a.rand() < ADV_TURN_CHANCE ? a.pick(pool) : advToward(s, a, m, opts)
  }
  if (m.max) return a.rand() < ADV_TURN_CHANCE ? a.pick(opts) : advToward(s, a, m, opts)
  if (m.k === MON_FOUINEUR) {
    const seen = advSeen(s, m)
    if (seen >= 0 && opts.indexOf(seen) >= 0) return seen
  }
  if (m.k === MON_SPECTRE && a.rand() < ADV_HAUNT_CHANCE) {
    const to = advToward(s, a, m, opts)
    if (to >= 0) return to
  }
  if (m.k === MON_ECLAIR && opts.length >= 3) {
    const turn = pool.filter(function (d) { return d !== m.d })
    return a.pick(turn.length > 0 ? turn : pool)
  }
  if (m.d >= 0 && opts.indexOf(m.d) >= 0 && (opts.length <= 2 || a.rand() >= ADV_TURN_CHANCE)) return m.d
  return a.pick(pool)
}

// Une case visée qui se ferme en route fait rebrousser chemin.
function advMoveMon(s, a, m, speed) {
  if (m.hide > 0) return
  let dist = speed * a.dt
  for (let guard = 0; guard < 3 && dist > ADV_EPS; guard++) {
    if (m.x === m.tc && m.y === m.tr) {
      m.c = m.tc
      m.r = m.tr
      m.d = advMonChoose(s, a, m)
      if (m.d < 0) return
      m.tc = m.c + DIRS[m.d][0]
      m.tr = m.r + DIRS[m.d][1]
    }
    if ((m.tc !== m.c || m.tr !== m.r) && !advMonFree(s, m, m.tc, m.tr)) {
      m.tc = m.c; m.tr = m.r; m.d = m.d >= 0 ? m.d ^ 1 : -1
    }
    const dx = m.tc - m.x
    const dy = m.tr - m.y
    const len = Math.abs(dx) + Math.abs(dy)
    if (len <= dist) { m.x = m.tc; m.y = m.tr; dist -= len; continue }
    m.x += Math.sign(dx) * Math.min(dist, Math.abs(dx))
    m.y += Math.sign(dy) * Math.min(dist, Math.abs(dy))
    dist = 0
  }
}

function advDropCoin(s, c, r, n) {
  const A = s.adv
  for (let k = 0; k < A.drops.length; k++) if (A.drops[k].c === c && A.drops[k].r === r) { A.drops[k].n += n; return }
  if (A.drops.length >= ADV_MAX_DROPS) A.drops.shift()
  A.drops.push({ c: c, r: r, n: n })
}

// Recrachat allumé (0,6 s, E11) devant soi ou sur sa case ; sans place, rendu au poseur.
function advSpit(s, a, m) {
  const b = m.meal
  m.meal = null
  m.cool = Math.round((pitMut(s, 'gobble') || ADV_EAT_COOLDOWN) * FPS)
  let c = Math.round(m.x)
  let r = Math.round(m.y)
  if ((m.tc !== c || m.tr !== r) && advBombRoom(s, m.tc, m.tr)) { c = m.tc; r = m.tr }
  if (rulBombAt(s, c, r) >= 0 || s.bombs.length >= MAX_BOMBS) {
    if (b.owner >= 0 && s.pl[b.owner]) s.pl[b.owner].stock += 1
    return
  }
  b.c = c; b.r = r; b.x = c; b.y = r; b.vx = 0; b.vy = 0; b.lit = -1; b.pass = NO_OWNER
  b.fuse = Math.round(ADV_SPIT_FUSE * FPS)
  s.bombs.push(b)
  rulFx(s, 'drop', c, r, DROP_SECONDS)
  rulSfx(s, a, 'jump')
}

// La Carapace se cache 1 s après son premier coup.
function advMonHit(s, a, k, by) {
  const m = s.adv.mons[k]
  if (!m || m.hide > 0 || m.inv > 0) return
  m.hp -= 1
  m.inv = Math.round(ADV_MON_INV * FPS)
  if (m.hp <= 0) { advMonDown(s, a, k, by); return }
  if (m.k === MON_CARAPACE) m.hide = Math.round(ADV_HIDE_SECONDS * FPS)
  rulSfx(s, a, 'bounce')
}

// Monstre vaincu : pièces, points ; le revenant qui l'abat revient (une fois par niveau).
// NOTE 2026-11 : hors de s.adv.mons, il garde dead et hp à 0 pour qui le tient dans ce pas.
function advMonDown(s, a, k, by) {
  const A = s.adv
  const m = A.mons[k]
  m.dead = true
  m.hp = 0
  A.mons.splice(k, 1)
  const c = Math.round(m.x)
  const r = Math.round(m.y)
  if (m.meal) { m.tc = c; m.tr = r; advSpit(s, a, m) }
  advDropCoin(s, c, r, ADV_MONS[m.k].coins)
  rulFx(s, 'poof', c, r, SOOT_SECONDS, m.k)
  const L = terLayout(s, a)
  a.burst(terCellX(L, m.x), terCellY(L, m.y), rulFxColor('band'), 12)
  rulSfx(s, a, 'hit')
  const p = by >= 0 ? s.pl[by] : null
  if (!p) return
  p.stats.monsters += 1
  a.addScore(by, ADV_MONS[m.k].pts)
  for (let id = 0; id < s.pl.length; id++) {
    if (id !== by && advPresent(s, id) && a.dist(m.x, m.y, s.pl[id].x, s.pl[id].y) < 2.5) { A.saves[by] += 1; break }
  }
  if (p.ghost && !A.came[by]) {
    A.came[by] = true
    A.comebacks[by] += 1
    advReturn(s, a, by, advRespawnSpot(s, a, by), true)
    a.popup(terCellX(L, s.pl[by].x), terCellY(L, s.pl[by].y) - L.cell, 'DE RETOUR', rulFxColor('band'))
    if (a.players[by]) a.tell(a.players[by], ARC_TELL_BACK)
    rulSfx(s, a, 'power')
  }
}

// Seuls les pétards de joueurs blessent les monstres.
function advMonsters(s, a, fmap) {
  const A = s.adv
  const rage = (A.rage ? ADV_RAGE : 1) * (s.pit ? 1 + Math.min(GEN_SPEED_CAP, GEN_SPEED_STEP * s.pit.depth) : 1)
  for (let k = A.mons.length - 1; k >= 0; k--) {
    const m = A.mons[k]
    if (m.inv > 0) m.inv -= 1
    if (m.hide > 0) m.hide -= 1
    if (m.cool > 0) m.cool -= 1
    if (m.meal) { m.eat -= 1; if (m.eat <= 0) advSpit(s, a, m) }
    const fi = fmap[terIdx(s, Math.round(m.x), Math.round(m.y))]
    if (fi >= 0 && s.flames[fi].o >= 0) {
      advMonHit(s, a, k, s.flames[fi].o)
      if (A.mons[k] !== m) continue
    }
    const sp = m.k === MON_FOUINEUR && advSeen(s, m) >= 0 ? ADV_CHASE_SPEED : ADV_MONS[m.k].speed
    advMoveMon(s, a, m, sp * rage)
    if (m.hide > 0) continue
    for (let id = 0; id < s.pl.length; id++) {
      const p = s.pl[id]
      if (advPresent(s, id) && p.inv === 0 && a.dist(m.x, m.y, p.x, p.y) < ADV_TOUCH) rulHit(s, a, id, NO_OWNER)
    }
  }
}

// Fin de fenêtre : 1 coup, 2 en combo ; une garde ne cède qu'à un combo (P6).
function advBossResolve(s, a) {
  const A = s.adv
  const B = A.boss
  const def = ADV_BOSSES[B.k]
  // NOTE 2026-11 : seul en jeu, deux pétards à soi font un combo (boss imbattable sinon). Seul et à capacité 1
  // (-1 PETARD), deux pétards à soi en 0,3 s sont impossibles : la garde de la Reine Givre et du Grand Artificier ne
  // tombait plus (400 s sans victoire au banc) ; un coup suffit alors.
  const solo = a.players.length === 1 || rulAlive(s).length <= 1
  const lone = solo && B.wo.length === 1 && !!s.pl[B.wo[0]] && s.pl[B.wo[0]].cap < 2
  const combo = B.wo.length >= 2 || (solo && (B.wb >= 2 || lone))
  const gate = B.gates[Math.min(B.phase, B.gates.length - 1)]
  const L = terLayout(s, a)
  const x = terCellX(L, B.x)
  const y = terCellY(L, B.y) - L.cell
  if (B.guard && !combo) { a.popup(x, y, 'BLOQUE', rulFxColor('ice')); rulSfx(s, a, 'bounce'); return }
  const dmg = combo ? ADV_COMBO_DAMAGE : 1
  for (let k = 0; k < B.wo.length; k++) A.bossDmg[B.wo[k]] += dmg
  if (combo) a.popup(x, y, 'COMBO X2', rulFxColor('band'))
  B.hp = Math.max(gate, B.hp - dmg)
  rulSfx(s, a, 'hit', a.clamp(B.max - B.hp, 0, 12))
  a.shake(4, 0.3)
  a.burst(x, y + L.cell, rulFxColor('fire'), 16)
  if (B.hp > gate) return
  if (!combo) {
    if (!B.guard) metQueue(s, 'GARDE : COMBO', rulFxColor('ice'))
    B.guard = true
    return
  }
  B.guard = false
  B.phase += 1
  if (B.phase >= B.gates.length) { advBossDown(s, a); return }
  metQueue(s, 'PHASE ' + (B.phase + 1), rulFxColor('bad'))
  B.atk = Math.min(B.atk, Math.round(ADV_WARN_SECONDS * FPS))
}

// Boss abattu : 50 points à chacun ; au dernier niveau, victoire.
function advBossDown(s, a) {
  const A = s.adv
  const B = A.boss
  const c = Math.round(B.x)
  const r = Math.round(B.y)
  B.dead = true
  B.hp = 0
  A.boss = null
  for (let id = 0; id < s.pl.length; id++) a.addScore(id, ADV_PTS_BOSS)
  for (let d = 0; d < DIRS.length; d++) {
    const cc = c + DIRS[d][0]
    const rr = r + DIRS[d][1]
    if (terIn(s, cc, rr) && s.grid[terIdx(s, cc, rr)] === CELL_FLOOR) advDropCoin(s, cc, rr, 2)
  }
  rulFx(s, 'poof', c, r, SOOT_SECONDS * 2, -1)
  const L = terLayout(s, a)
  a.burst(terCellX(L, c), terCellY(L, r), rulFxColor('band'), 40)
  a.shake(8, 0.6)
  rulSfx(s, a, 'power')
  metQueue(s, 'BOSS VAINCU', rulFxColor('band'))
  if (!s.pit && A.stage >= ADV_LEVELS.length) advFinish(s, a, true)
}

// Case de sol marquée avant le coup du boss (E11, O5) ; `m` : genre invoqué.
function advWarn(s, c, r, k, m) {
  if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR || s.adv.warn.length >= ADV_MAX_WARN) return
  s.adv.warn.push({ i: terIdx(s, c, r), t: Math.round(ADV_WARN_SECONDS * FPS), k: k, m: m === undefined ? -1 : m })
}

function advNearPlayer(s, a) {
  const ids = []
  for (let id = 0; id < s.pl.length; id++) if (advPresent(s, id)) ids.push(id)
  if (ids.length === 0) return null
  const p = s.pl[a.pick(ids)]
  return [a.clamp(p.c + a.randInt(-1, 1), 0, s.cols - 1), a.clamp(p.r + a.randInt(-1, 1), 0, s.rows - 1)]
}

// Attaques, plus nombreuses à chaque phase ; invocations dès la phase 2.
function advBossAttack(s, a, B) {
  const ph = B.phase
  if (B.k === BOSS_TONNEAU) {
    for (let k = 0; k < ADV_DROP_COUNT + ADV_DROP_STEP * ph; k++) {
      const at = advNearPlayer(s, a)
      if (at) advWarn(s, at[0], at[1], WARN_DROP)
    }
  } else if (B.k === BOSS_REINE) {
    const c = Math.round(B.x)
    const r = Math.round(B.y)
    for (let d = 0; d < DIRS.length; d++) {
      for (let k = 1; k <= ADV_FROST_REACH + ph; k++) {
        const cc = c + DIRS[d][0] * k
        const rr = r + DIRS[d][1] * k
        if (!terIn(s, cc, rr) || s.grid[terIdx(s, cc, rr)] !== CELL_FLOOR) break
        advWarn(s, cc, rr, WARN_FROST)
      }
    }
    for (let id = 0; id < s.pl.length && ph > 0; id++) {
      if (advPresent(s, id)) advWarn(s, s.pl[id].c, s.pl[id].r, WARN_FROST)
    }
  } else {
    for (let k = 0; k < ADV_FIRE_COUNT + ph; k++) {
      const at = advNearPlayer(s, a)
      if (!at) break
      advWarn(s, at[0], at[1], WARN_FIRE)
      for (let d = 0; d < DIRS.length; d++) advWarn(s, at[0] + DIRS[d][0], at[1] + DIRS[d][1], WARN_FIRE)
    }
  }
  const sum = ADV_SUMMONS[B.k]
  for (let k = 0; k < sum[1] * ph; k++) {
    const d = a.randInt(0, DIRS.length - 1)
    advWarn(s, Math.round(B.x) + DIRS[d][0] * 2, Math.round(B.y) + DIRS[d][1] * 2, WARN_SUMMON, sum[0])
  }
}

// Caisse cassée sans objet : une pièce (§7.2), MORT SUBITE comprise.
function advCrates(s, a, before) {
  for (let i = 0; i < before.length; i++) {
    if (before[i] !== CELL_CRATE || s.grid[i] !== CELL_FLOOR) continue
    if (s.items[i] === IT_DEATH) s.items[i] = IT_NONE
    if (s.items[i] === IT_NONE) advDropCoin(s, i % s.cols, Math.floor(i / s.cols), 1)
  }
}

function advFlameMap(s) {
  const map = new Array(s.grid.length).fill(-1)
  for (let k = 0; k < s.flames.length; k++) {
    const f = s.flames[k]
    if (terIn(s, f.c, f.r)) map[terIdx(s, f.c, f.r)] = k
  }
  return map
}

function advWarns(s, a) {
  const A = s.adv
  for (let k = A.warn.length - 1; k >= 0; k--) {
    const w = A.warn[k]
    w.t -= 1
    if (w.t > 0) continue
    A.warn.splice(k, 1)
    const c = w.i % s.cols
    const r = (w.i - c) / s.cols
    if (s.grid[w.i] !== CELL_FLOOR) continue
    if (w.k === WARN_STONE) {
      if (!rulStoneHold(s, w.i, [], rulExitReach(s, [], -1))) pitCrush(s, a, w.i)
      continue
    }
    if (w.k === WARN_DROP) {
      if (rulBombAt(s, c, r) < 0 && s.bombs.length < MAX_BOMBS) {
        rulNewBomb(s, c, r, NO_OWNER, ADV_DROP_RANGE, Math.round(ADV_DROP_FUSE * FPS)).pass = NO_OWNER
        rulFx(s, 'drop', c, r, DROP_SECONDS)
      }
      continue
    }
    if (w.k === WARN_SUMMON) {
      if (rulBombAt(s, c, r) < 0 && advNewMon(s, w.m, c, r)) rulFx(s, 'poof', c, r, SPARK_SECONDS, w.m)
      continue
    }
    if (w.k === WARN_FROST) {
      if (s.floor[w.i] === FLOOR_PLAIN) s.floor[w.i] = FLOOR_ICE
      rulFx(s, 'frost', c, r, SPARK_SECONDS)
    } else {
      rulSetFlame(s, w.i, 1, NO_OWNER, false)
      const bi = rulBombAt(s, c, r)
      if (bi >= 0) rulIgnite(s, a, s.bombs[bi])
    }
    for (let id = 0; id < s.pl.length; id++) {
      if (advPresent(s, id) && s.pl[id].c === c && s.pl[id].r === r) rulHit(s, a, id, NO_OWNER)
    }
  }
}

function advBoss(s, a) {
  const B = s.adv.boss
  if (!B) return
  const def = ADV_BOSSES[B.k]
  if (B.win > 0) {
    B.win -= 1
    if (B.win === 0) advBossResolve(s, a)
    if (!s.adv.boss) return
  }
  advMoveMon(s, a, B, (def.speed + ADV_BOSS_SPEED_STEP * B.phase) * (s.adv.rage ? ADV_RAGE : 1))
  B.atk -= 1
  if (B.atk <= 0) {
    advBossAttack(s, a, B)
    B.atk = Math.round(def.every * Math.pow(ADV_BOSS_HASTE, B.phase) * FPS)
  }
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (advPresent(s, id) && p.inv === 0 && a.dist(B.x, B.y, p.x, p.y) < ADV_BOSS_TOUCH) rulHit(s, a, id, NO_OWNER)
  }
}

// Coups du pas : 2 s dehors, retour invulnérable (P5, E8) ; rien pour un coup ami.
function advCasualties(s, a) {
  const A = s.adv
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (p.stats.hits > A.hits[id]) {
      a.setScore(id, Math.max(0, a.score(id) - (p.stats.hits - A.hits[id]) * PTS_LIFE))
      A.hits[id] = p.stats.hits
    }
    if (p.stats.taken <= A.taken[id]) continue
    A.taken[id] = p.stats.taken
    A.streak[id] = 0
    A.slide[id] = -1
    if (!p.alive) {
      p.ghost = true; A.away[id] = 0; A.throwT[id] = 0
      advToRim(s, a, id)
      if (a.players[id]) a.tell(a.players[id], ARC_TELL_GHOST)
      continue
    }
    const spot = advRespawnSpot(s, a, id)
    A.away[id] = Math.round(ADV_AWAY_SECONDS * FPS)
    p.c = spot[0]; p.r = spot[1]; p.x = spot[0]; p.y = spot[1]; p.dir = 2
  }
}

// Titres (T9, E15), du plus beau au plus drôle : [texte, mesure d'advMeasure].
const ADV_TITLES = [['TUEUR DE BOSS', 'boss'], ['CHASSEUR', 'mons'], ['SAUVETEUR', 'saves'], ['ALLUMEUR', 'lit'],
  ['PREMIER DEHORS', 'first'], ['REVENANT', 'back'], ['COLLECTIONNEUR', 'coins'], ['DEMOLISSEUR', 'crates'],
  ['INTOUCHABLE', 'clean'], ['KAMIKAZE', 'self']]

function advMeasure(s, id, key) {
  const A = s.adv
  const st = s.pl[id].stats
  const v = { boss: A.bossDmg[id], mons: st.monsters, saves: A.saves[id], first: A.firstOut[id], back: A.comebacks[id],
    coins: A.coinsN[id], lit: st.relays, crates: st.crates, clean: st.taken === 0 ? 1 + st.monsters : 0 }
  return v[key] !== undefined ? v[key] : st.self
}

// Un titre par joueur, au plus méritant (plus petit id à égalité).
function advAwards(s, a) {
  const got = new Array(s.pl.length).fill(false)
  // Titre de maître (A17) d'abord, comme dans metAwards dont ces titres prennent la place ; il n'est posé qu'au
  // règlement (s.meta.master vaut '' avant), les appels pendant la partie n'en voient donc aucun.
  const master = s.meta && Array.isArray(s.meta.master) ? s.meta.master : []
  for (let id = 0; id < s.pl.length; id++) {
    if (!master[id]) continue
    got[id] = true
    a.award(id, master[id])
  }
  for (let t = 0; t < ADV_TITLES.length; t++) {
    let best = -1
    let bestV = 0
    for (let id = 0; id < s.pl.length; id++) {
      const v = got[id] ? 0 : advMeasure(s, id, ADV_TITLES[t][1])
      if (v > bestV) { bestV = v; best = id }
    }
    if (best < 0) continue
    got[best] = true
    a.award(best, ADV_TITLES[t][0])
  }
  for (let id = 0; id < s.pl.length; id++) if (!got[id]) a.award(id, AWARD_FALLBACK)
}

// Fin : règlement par la méta (metSettle, s.adv.won), puis les titres de toute l'aventure.
function advFinish(s, a, won) {
  if (s.phase === PH_BILAN || s.phase === PH_OVER) return
  s.adv.won = won
  metSettle(s, a)
  advAwards(s, a)
  if (s.phase !== PH_BILAN && s.phase !== PH_OVER) s.phase = PH_BILAN
}

// Sortie : ouverte quand tout est vaincu, ou au Puits quand les fusées sont allumées (aucune en EBOULEMENT).
function advExit(s, a) {
  const A = s.adv
  const P = s.pit
  const done = P && P.goal !== 'chase' && P.goal !== 'boss' ? P.relays.every(function (f) { return f.lit })
    : A.mons.length === 0 && !A.boss
  if (!A.exitOpen && done) {
    A.exitOpen = true
    // Au Puits, l'étage suivant vient en moins d'une seconde : la sortie se voit à l'image et au panneau.
    if (!P) metQueue(s, 'SORTIE OUVERTE', rulFxColor('portal'))
    rulSfx(s, a, 'power')
  }
  if (!A.exitOpen || A.leaving) return
  if (s.exit < 0) { advNext(s, a); return }
  if (s.grid[s.exit] !== CELL_FLOOR) return
  for (let id = 0; id < s.pl.length; id++) {
    if (!advPresent(s, id) || terIdx(s, s.pl[id].c, s.pl[id].r) !== s.exit) continue
    A.firstOut[id] += 1
    rulSfx(s, a, 'power')
    advNext(s, a)
    return
  }
}

// Au Puits, l'étage suivant vient du jeu : a.nextStage est refusé en survie (P3).
function advNext(s, a) {
  s.adv.leaving = true
  if (s.pit) pitNext(s, a)
  else a.nextStage()
}

// Un pas d'Aventure ; sons par le limiteur commun rulSfx (H2).
function advUpdate(s, a) {
  const A = s.adv
  if (!Array.isArray(A.coinsN)) return
  s.n += 1
  A.t += 1
  // NOTE 2026-11 (C5, B8) : au premier pas, les commandes, puis le retour des revenants.
  if (A.t === 1) {
    for (let id = 0; id < a.players.length; id++) {
      if (A.stage === 1) a.tell(a.players[id], ARC_TELL_PAD)
      else if (A.tellBack && A.tellBack[id]) a.tell(a.players[id], ARC_TELL_BACK)
    }
    A.tellBack = null
  }
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (p.ghost) { advGhost(s, a, id); continue }
    if (!p.alive) continue
    if (A.away[id] > 0) {
      A.away[id] -= 1
      if (A.away[id] === 0) { p.inv = Math.round(INVULN_RT * FPS); rulFx(s, 'spark', p.c, p.r, SPARK_SECONDS, id) }
      continue
    }
    advMovePlayer(s, a, id)
    advBelt(s, a, id)
    // NOTE 2026-11 : un appui refusé restait muet (C8).
    if (a.pressed(id, 'a')) {
      const inp = a.input(id)
      if (!rulPlace(s, a, id)) rulSfx(s, a, 'blip')
      // A10 : posé en glissade, sans croix, le pétard porte b.slide (GLISSADE).
      else if (A.slide[id] >= 0 && Math.abs(inp.x) <= 0.5 && Math.abs(inp.y) <= 0.5) {
        s.bombs[s.bombs.length - 1].slide = true
      }
    }
    // A13 : B gardé 0,15 s ; le refus ne sonne qu'au bout, jamais avant un amorti.
    if (a.pressed(id, 'b')) A.bBuf[id] = Math.round(ADV_CATCH_KEEP * FPS)
    if (A.bBuf[id] > 0) {
      A.bBuf[id] -= 1
      if (advKick(s, a, id)) A.bBuf[id] = 0
      else if (A.bBuf[id] === 0) rulSfx(s, a, 'blip')
    }
  }
  advSlideBombs(s, a)
  // A19 : pétards et butin posés sur un tapis avancent d'une case par 0,5 s ; les joueurs glissent par advBelt.
  rulBeltBeat(s, a)
  // A12 : la dalle-canon tire sur la case symétrique 0,6 s après sa cible.
  rulDropTick(s, a)
  rulCountdown(s, a, 1)
  rulIgniteDue(s, a)
  if (s.n % ADV_WAVE_STEPS === 0) {
    advBossBlast(s, a)
    const going = s.bombs.some(function (b) { return b.lit >= 0 && b.lit <= s.wave + 1 })
    const before = going ? s.grid.slice() : null
    rulWave(s, a)
    if (before) advCrates(s, a, before)
  }
  const fmap = advFlameMap(s)
  for (let id = 0; id < s.pl.length; id++) {
    const fi = advPresent(s, id) && s.pl[id].inv === 0 ? fmap[terIdx(s, s.pl[id].c, s.pl[id].r)] : -1
    if (fi >= 0) rulHit(s, a, id, s.flames[fi].o)
  }
  advMonsters(s, a, fmap)
  advBoss(s, a)
  advWarns(s, a)
  advCasualties(s, a)
  if (rulAlive(s).length === 0) { advFinish(s, a, false); return }
  if (s.phase !== PH_PLAY) return
  advExit(s, a)
  if (!A.rage && A.t >= ADV_RAGE_SECONDS * FPS && (A.mons.length > 0 || A.boss)) {
    A.rage = true
    metQueue(s, 'FURIE !', rulFxColor('bad'))
  }
  if (s.n % ADV_AWARD_EVERY === 0) advAwards(s, a)
}

// ===== Le Puits (avenant A15) : descente sans fin en coop, sur le moteur de l'Aventure =====
// s.pit : depth, goal, prevGoals et terrains (pour A16), fuse et fuseMax (pas), relays [{ i, lit, twin }], rubble
// { row, t, dir } (colonne si dir est horizontal), card (pas), tier, muts (par indice de PIT_MUTS), order (jamais lu
// par les robots), strayT, share, sudden et stoneT (comme s.arc).
const PIT_CARD_SECONDS = 1.5
// Boss revenu (étage 40 et après) : +25 % de coups et une garde de plus par tour.
const PIT_BOSS_GROW = 0.25
const PIT_BOSS_GATES = 3

// Effet d'une mutation (0 sans elle) : lv au niveau k, puis le dernier plus step par niveau.
function pitMut(s, key) {
  const j = PIT_MUTS.map(function (m) { return m.key }).indexOf(key)
  const k = s.pit && j >= 0 ? s.pit.muts[j] : 0
  if (!(k > 0)) return 0
  const m = PIT_MUTS[j]
  return k <= m.lv.length ? m.lv[k - 1] : m.lv[m.lv.length - 1] + m.step * (k - m.lv.length)
}

// Descente neuve, à l'init (pas de stage en survie) : tout repart du départ (W2).
function pitInit(s, a) {
  s.pit = { depth: 0, goal: '', prevGoals: [], terrains: '', fuse: 0, fuseMax: 0, relays: [], rubble: null, card: 0,
    tier: 0, muts: new Array(PIT_MUTS.length).fill(0), order: [], strayT: 0, share: 0, sudden: false, stoneT: 0,
    seen: 1, fresh: 0 }
  pitFloor(s, a)
}

// Étage suivant : palier, carte du générateur, butin par paire d'images, mèche.
function pitFloor(s, a) {
  const P = s.pit
  // NOTE 2026-11 : la carte d'étage écrit elle-même le contrat (drwPitCard) ; une annonce de l'étage d'avant
  // (SORTIE OUVERTE) s'affichait sur la carte du suivant, et le contrat n'arrivait qu'après elle.
  s.ann.length = 0
  P.depth += 1
  if (P.depth % PIT_TIER === 0) pitTier(s, a)
  const g = terGenFloor(s, a, P.depth, a.players.length, { goals: P.prevGoals, terrains: P.terrains })
  P.prevGoals = [P.goal, g.goal]
  P.goal = g.goal
  P.terrains = g.terrains
  advOpen(s, a, g)
  terFillLoot(s, a, g.sym, pitMut(s, 'trap'))
  const A = s.adv
  A.stage = P.depth
  A.world = P.tier % ADV_WORLDS.length
  P.relays = g.relays.map(function (q) { return { i: q.i, lit: false, twin: q.twin } })
  P.rubble = g.goal !== 'rubble' ? null
    : { row: g.side % 2 ? (g.side < 2 ? s.cols : s.rows) - 1 : 0, t: Math.round(PIT_RUBBLE_SECONDS * FPS), dir: g.side }
  const far = pitFree(s, GEN_SAFE_DIST)
  for (let k = 0; k < pitMut(s, 'bolt') && far.length > 0; k++) {
    const i = far.splice(a.randInt(0, far.length - 1), 1)[0]
    advNewMon(s, MON_ECLAIR, i % s.cols, Math.floor(i / s.cols))
  }
  // NOTE 2026-11 : chaque genre de monstre vu pour la première fois est nommé sur la carte d'étage (P7) ; seen et
  // fresh sont des bits par genre (deux nouveaux venus sur un même étage : un seul était nommé, 8 % des descentes).
  P.fresh = 0
  for (let k = 0; k < A.mons.length; k++) {
    const bit = 1 << A.mons[k].k
    if (!(P.seen & bit)) { P.fresh |= bit; P.seen |= bit }
  }
  if (A.boss) pitBoss(A.boss, Math.floor((P.depth / PIT_BOSS_EVERY - 1) / ADV_BOSSES.length))
  const base = Math.max(PIT_FUSE_MIN, PIT_FUSE_START - P.depth + 1)
  const cut = pitMut(s, 'fuse')
  P.fuseMax = Math.round((cut > 0 ? Math.max(PIT_FUSE_FLOOR, base - cut) : base) * FPS)
  P.fuse = P.fuseMax
  s.deadline = P.fuseMax
  P.sudden = false
  P.stoneT = 0
  P.strayT = Math.round(pitMut(s, 'stray') * FPS)
  P.card = Math.round(PIT_CARD_SECONDS * FPS)
  s.phase = PH_STAGE
}

// Palier (P7) : mutation suivante d'un tirage sans remise, refait tous les PIT_MUTS.length paliers (35 étages, A19).
function pitTier(s, a) {
  const P = s.pit
  const n = PIT_MUTS.length
  if (P.tier % n === 0) P.order = a.shuffle(PIT_MUTS.map(function (m, j) { return j }))
  P.muts[P.order[P.tier % n]] += 1
  P.tier += 1
}

// Boss d'un tour suivant : plus de coups et de gardes, réparties sur sa vie.
function pitBoss(B, lap) {
  if (lap <= 0) return
  const def = ADV_BOSSES[B.k]
  const n = Math.min(PIT_BOSS_GATES, def.gates.length + lap)
  B.max = Math.round(def.hp * (1 + PIT_BOSS_GROW * lap))
  B.hp = B.max
  B.gates = []
  for (let j = 1; j < n; j++) B.gates.push(Math.round(B.max * (n - j) / n))
  B.gates.push(1)
}

// Un pas : la carte fige le jeu ; sous une pierre, monstre vaincu et joueur revenant.
function pitUpdate(s, a) {
  const P = s.pit
  if (!P) return
  if (s.phase === PH_STAGE) {
    P.card -= 1
    if (P.card <= 0) s.phase = PH_PLAY
    return
  }
  advUpdate(s, a)
  if (s.phase !== PH_PLAY) return
  pitGoal(s, a)
  pitSpiral(s, a)
  pitStray(s, a)
  for (let k = s.adv.mons.length - 1; k >= 0; k--) {
    const m = s.adv.mons[k]
    if (s.grid[terIdx(s, Math.round(m.x), Math.round(m.y))] === CELL_STONE) advMonDown(s, a, k, NO_OWNER)
  }
  for (let id = 0; id < s.pl.length; id++) {
    if (s.pl[id].alive || s.pl[id].ghost) continue
    s.pl[id].ghost = true
    advToRim(s, a, id)
    if (a.players[id]) a.tell(a.players[id], ARC_TELL_GHOST)
  }
}

// EBOULEMENT : une rangée par PIT_RUBBLE_SECONDS vers la sortie, après 1 s de clignotement.
function pitGoal(s, a) {
  const R = s.pit.rubble
  if (!R) return
  R.t -= 1
  if (R.t > 0) return
  const h = DIRS[R.dir][0] !== 0
  for (let k = 0; k < (h ? s.rows : s.cols); k++) pitCrush(s, a, h ? terIdx(s, R.row, k) : terIdx(s, k, R.row))
  R.row += DIRS[R.dir][0] + DIRS[R.dir][1]
  R.t = Math.round(PIT_RUBBLE_SECONDS * FPS)
  if (R.row < 0 || R.row >= (h ? s.cols : s.rows)) s.pit.rubble = null
  a.shake(3, 0.2)
}

// Mèche finie : la spirale de la mort subite (A1, A2) ferme l'étage (P2).
function pitSpiral(s, a) {
  const P = s.pit
  const every = Math.round(RT_STONE_SECONDS * FPS)
  const lead = STONE_WARN * (every + 1)
  P.fuse = Math.max(0, s.deadline - s.n)
  if (!P.sudden) {
    if (P.fuse > lead) return
    P.sudden = true
    P.stoneT = lead
    metQueue(s, 'MORT SUBITE', rulFxColor('bad'))
  }
  if (P.stoneT > 0) { P.stoneT -= 1; return }
  rulStone(s, a)
  P.stoneT = every
}

// PIERRES FOLLES : une pierre sur une case libre, ombrée comme la spirale (A1, T20).
function pitStray(s, a) {
  const P = s.pit
  const every = pitMut(s, 'stray')
  if (every <= 0) return
  P.strayT -= 1
  if (P.strayT > 0) return
  P.strayT = Math.round(every * FPS)
  const before = rulExitReach(s, [], -1)
  const free = pitFree(s, 0).filter(function (i) { return !rulStoneHold(s, i, [], before) })
  const n = s.adv.warn.length
  const i = free.length > 0 ? free[a.randInt(0, free.length - 1)] : -1
  if (i >= 0) advWarn(s, i % s.cols, Math.floor(i / s.cols), WARN_STONE)
  if (s.adv.warn.length > n) s.adv.warn[n].t = STONE_WARN * (Math.round(RT_STONE_SECONDS * FPS) + 1)
}

// Pierre sur la case i : comme rulStone, elle écrase joueur, pétard et butin.
function pitCrush(s, a, i) {
  if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) return
  const c = i % s.cols
  const r = (i - c) / s.cols
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    if (p.alive && !p.ghost && p.c === c && p.r === r) { p.outBy = NO_OWNER; rulEliminate(s, a, id) }
  }
  const bi = rulBombAt(s, c, r)
  if (bi >= 0) s.bombs.splice(bi, 1)
  s.items[i] = IT_NONE
  s.loot[i] = LOOT_NONE
  s.grid[i] = CELL_STONE
  rulFx(s, 'stone', c, r, STONE_FALL_SECONDS)
}

function pitFree(s, far) {
  const out = []
  for (let i = 0; i < s.grid.length; i++) {
    const c = i % s.cols
    const r = (i - c) / s.cols
    if (s.grid[i] !== CELL_FLOOR || i === s.exit || s.pit.relays.some(function (f) { return f.i === i })) continue
    if (s.spawns.every(function (sp) { return Math.abs(sp[0] - c) + Math.abs(sp[1] - r) >= far })) out.push(i)
  }
  return out
}

// Retour sûr : hors de l'éboulement à venir et des pierres qui tomberont d'ici là.
function pitSafe(s, a, spot) {
  const R = s.pit.rubble
  const every = Math.round(RT_STONE_SECONDS * FPS)
  const away = Math.round(ADV_AWAY_SECONDS * FPS)
  const bad = []
  const n = s.pit.fuse < 2 * away ? 2 * away / every : 0
  for (let k = 0; k < n; k++) bad.push(rulStoneNext(s, k))
  const ok = function (c, r) {
    const line = R ? (DIRS[R.dir][0] !== 0 ? c : r) - R.row : 2
    const step = R ? DIRS[R.dir][0] + DIRS[R.dir][1] : 1
    return s.grid[terIdx(s, c, r)] === CELL_FLOOR && bad.indexOf(terIdx(s, c, r)) < 0 && line !== 0 && line !== step
  }
  if (ok(spot[0], spot[1])) return spot
  let best = spot
  let bestD = 1e9
  for (let i = 0; i < s.grid.length; i++) {
    const c = i % s.cols
    const r = (i - c) / s.cols
    const d = Math.abs(c - spot[0]) + Math.abs(r - spot[1])
    if (d < bestD && ok(c, r)) { bestD = d; best = [c, r] }
  }
  return best
}

function pitNext(s, a) {
  pitScore(s, a, Math.ceil(Math.max(0, s.deadline - s.n) / FPS))
  pitFloor(s, a)
}

// Points d'un étage à parts égales, le reste à tour de rôle : l'effectif n'y change rien.
function pitScore(s, a, left) {
  const P = s.pit
  const n = a.players.length
  const pts = PIT_PTS_FLOOR + Math.min(PIT_SPEED_CAP, PIT_PTS_SEC * left)
  for (let id = 0; id < n; id++) a.addScore(id, Math.floor(pts / n) + ((id - P.share + n) % n < pts % n ? 1 : 0))
  P.share = (P.share + pts % n) % n
}

// ===== Tapis roulants sur le moteur de l'Aventure (avenant A19 : mutation TAPIS du Puits) =====
// Poussée du tapis après le pas du joueur (rulBeltCarry, commune avec l'Arcade), sur les couloirs d'advStep ; un
// autre pétardier présent arrête la poussée (un revenant ou un joueur sorti, non).
function advBelt(s, a, id) {
  const p = s.pl[id]
  const inp = a.input(id)
  const go = Math.abs(inp.x) > 0.5 || Math.abs(inp.y) > 0.5 ? p.dir : -1
  const open = function (c, r, strict) {
    return advPass(s, p, c, r) &&
      (!strict || !s.pl.some(function (q, j) { return j !== id && advPresent(s, j) && q.c === c && q.r === r }))
  }
  if (!rulBeltCarry(s, a, id, go, p.speed, open, function (d, dist) { return advStep(s, p, d, dist) })) return
  const c = a.clamp(Math.round(p.x), 0, s.cols - 1)
  const r = a.clamp(Math.round(p.y), 0, s.rows - 1)
  if (c !== p.c || r !== p.r) { p.c = c; p.r = r; advEnter(s, a, id) }
}

// ===== Méta-progression (DESIGN §7) : enjeux, mise, cagnotte, XP et grades, or gagné, sauvegardes, titres, annonces =====
// Formules du MATLAB (MT-074 à MT-118, C3-062 à C3-095) en entiers : en flottant, floor(-40 × (0,4 + 0,1 × 6)) fait -41.
// Les modes finissent par metSettle(s, a) (Plateau, Aventure, Puits) ou metRoundEnd(s, a, gagnant) au lieu de
// a.roundEnd (Arcade) : la méta tient le BILAN, écrit les sauvegardes, puis clôt la partie.

const MET_STAKES_SECONDS = 6
const MET_BILAN_SECONDS = 5
const MET_SAVE_VERSION = 2
// Seuil vers le grade suivant : 15 × G(G+1)/2 (MT-114), le grade n'a ni nom ni plafond (MT-116).
const MET_STEP_XP = 15
// XP de base pour battre un grade x : (x-1)² + x + 9 (MT-076, MT-077) ; un invité compte pour un grade 1.
const MET_BASE_XP = 9
// Chaque grade d'avance sur le battu retire 20 % (MT-078), en dixièmes : 10 - 2 × écart, borné à [0, 10].
const MET_TENTHS = 10
const MET_LEAD_TENTHS = 2
// Facteur de perte du dernier : (4 + grade) / 10 (MT-081).
const MET_LOSS_BASE = 4
// Parts de la cagnotte en % (MT-074) selon le nombre de participants ; au-delà de 4, la table de 4 (DESIGN §7.2).
const MET_POT_SHARES = [[100], [100, 0], [80, 20, 0], [67, 23, 10, 0]]
// Aventure : 10 or par boss vaincu (DESIGN §7.2) ; un boss garde la fin de chaque monde de 4 niveaux.
const MET_BOSS_GOLD = 10
const MET_STAGES_PER_WORLD = 4
const MET_ADV_BOSSES = 3
// Bornes d'une sauvegarde relue (un objet d'un autre jeu ou abîmé ne doit rien casser).
const MET_GOLD_MAX = 1e9
const MET_GRADE_MAX = 999
const MET_COUNT_MAX = 1e9
const MET_LIMIT = 1e15
const MET_ADV_STAGES = 12
// Avance de la cour (avenant A6) : un compte qui a moins de 5 or mise quand même min(5, mise), une fois par partie.
const MET_AID_FLOOR = 5
// Effectifs du Puits (1 à 4 joueurs) : une case par effectif dans ses records (A17).
const MET_PIT_TEAMS = 4
// Carnet (A17) : réussites par technique plafonnées à 9 999 ; paliers de statut à 1, 10 et 50 (le 3e donne le titre).
const MET_TECH_CAP = 9999
const MET_TECH_TIERS = [1, 10, 50]
// Records personnels (A17) : plus longue chaîne, style d'une partie, touchés d'une même vague, AU RAS d'une manche.
const MET_BEST_N = 4
const MET_BEST_MAX = 999999
// Titres de maître, dans l'ordre de TECH_NAMES (16 caractères au plus, G1).
const MET_TECH_TITLES = ['ROI DE LA CHAINE', 'MAITRE RELAIS', 'AS DU DOUBLE', 'ROI DU TRIPLE', 'AS DU BILLARD',
  'FOUDRE VIVANTE', 'MAITRE SYNCHRO', 'ROI DES BARRES', 'ROI DU PIEGE', "PATINEUR D'OR", 'MAITRE PORTAIL', 'ARTILLEUR',
  'MAINS DE VELOURS', 'FUNAMBULE', 'MAITRE ECRASEUR', 'MAITRE DU MOT', 'JUSTICIER', 'FAISEUR DE ROIS',
  'MAITRE LIVREUR']
// Rivalités (A18) : sceau de 6 caractères en base 36 (36^6 tirages), 24 lignes au plus, pseudo de 12 caractères ;
// au-delà de 1 900 caractères en JSON, les lignes les plus anciennes partent (garde sous les 2 000 de W1).
const MET_TAG_LEN = 6
const MET_TAG_SPAN = 2176782336
const MET_TAG_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz'
const MET_RIV_MAX = 24
const MET_NAME_CHARS = 12
const MET_SAVE_CHARS = 1900
// Bête noire : 5 défaites au moins contre le même ami. ENJEUX montre 3 paires au plus.
const MET_NEMESIS_MIN = 5
const MET_PAIRS_MAX = 3
// Caractères admis par a.tell et g.text (G1) : un pseudo entre nettoyé dans le carnet, sans faute G1 à l'affichage.
const MET_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-=/'%"
// Messages de fin au téléphone : le noyau n'en garde qu'un par pas, la file les espace de 0,75 s pendant le BILAN.
const MET_TELL_GAP = 45
const MET_TELL_MAX = 5

// Entier borné lu dans une sauvegarde, `def` s'il manque ou n'est pas un nombre fini.
function metInt(v, def, lo, hi) {
  if (typeof v !== 'number' || !(v > -MET_LIMIT && v < MET_LIMIT)) return def
  return Math.max(lo, Math.min(hi, Math.round(v)))
}

// Rangée de `len` entiers de 0 à `hi` relue dans une sauvegarde : 0 pour une case absente ou abîmée.
function metRow(v, len, hi) {
  const out = []
  for (let k = 0; k < len; k++) out.push(metInt(Array.isArray(v) ? v[k] : 0, 0, 0, hi))
  return out
}

// Sceau relu (A18) : 6 caractères de base 36, '' sinon (le compte en reçoit un neuf au règlement).
function metTagRead(v) {
  if (typeof v !== 'string' || v.length !== MET_TAG_LEN) return ''
  for (let i = 0; i < v.length; i++) if (MET_TAG_CHARS.indexOf(v[i]) < 0) return ''
  return v
}

// Texte ramené aux caractères de G1 : majuscules, accents retirés, tout autre caractère changé en espace.
function metClean(t, max) {
  const src = String(t === undefined || t === null ? '' : t).normalize('NFD').toUpperCase()
  let out = ''
  for (let i = 0; i < src.length && out.length < max; i++) {
    const code = src.charCodeAt(i)
    if (code >= 0x300 && code <= 0x36f) continue
    out += MET_CHARS.indexOf(src[i]) >= 0 ? src[i] : ' '
  }
  return out.trim()
}

// Carnet de rivalités relu (A18) : lignes [sceau, pseudo, victoires, défaites], la plus récente en tête, une par sceau.
function metRivRead(v) {
  const out = []
  if (!Array.isArray(v)) return out
  for (let k = 0; k < v.length && out.length < MET_RIV_MAX; k++) {
    const line = v[k]
    if (!Array.isArray(line)) continue
    const tag = metTagRead(line[0])
    if (tag === '' || metRivAt(out, tag) >= 0) continue
    out.push([tag, metClean(line[1], MET_NAME_CHARS), metInt(line[2], 0, 0, MET_TECH_CAP),
      metInt(line[3], 0, 0, MET_TECH_CAP)])
  }
  return out
}

// Place de la ligne du sceau `tag` dans un carnet, -1 sans.
function metRivAt(riv, tag) {
  for (let k = 0; k < riv.length; k++) if (riv[k][0] === tag) return k
  return -1
}

// Sauvegarde du joueur `id` remise en forme (DESIGN §7.1), ou null pour un invité ou un robot. Seuls nos champs
// comptent : la simulation donne aussi des objets d'une autre forme ({ or: 340, … }).
function metReadSave(s, a, id) {
  const p = a.players[id]
  if (!p || p.bot) return null
  const d = a.save(p)
  if (d === null || typeof d !== 'object') return null
  return {
    v: MET_SAVE_VERSION,
    gold: metInt(d.gold, 0, 0, MET_GOLD_MAX),
    grade: metInt(d.grade, 1, 1, MET_GRADE_MAX),
    // L'XP peut rester négative après une descente (MT-115, C3-093), comme le MATLAB.
    xp: metInt(d.xp, 0, -MET_GOLD_MAX, MET_GOLD_MAX),
    wins: metInt(d.wins, 0, 0, MET_COUNT_MAX),
    losses: metInt(d.losses, 0, 0, MET_COUNT_MAX),
    draws: metInt(d.draws, 0, 0, MET_COUNT_MAX),
    games: metInt(d.games, 0, 0, MET_COUNT_MAX),
    adv: metInt(d.adv, 0, 0, MET_ADV_STAGES),
    // Nombre d'avances de la cour reçues (A6) : un statut du compte, que les règles ne lisent jamais (W2).
    aid: metInt(d.aid, 0, 0, MET_COUNT_MAX),
    // Puits (A15, A17) : meilleure profondeur d et meilleur score s de l'équipe, par effectif.
    pit: { d: metRow(d.pit && d.pit.d, MET_PIT_TEAMS, MET_GOLD_MAX),
      s: metRow(d.pit && d.pit.s, MET_PIT_TEAMS, MET_GOLD_MAX) },
    // NOTE 2026-11 : v: 2 (lot 5, A17 et A18) ; une v: 1 se relit telle quelle, chaque champ absent valant 0 ou vide.
    tech: metRow(d.tech, TECH_NAMES.length, MET_TECH_CAP),
    best: metRow(d.best, MET_BEST_N, MET_BEST_MAX),
    tag: metTagRead(d.tag),
    riv: metRivRead(d.riv),
  }
}

// Modes en coopération (Aventure, Puits) : ni mise, ni enjeux, ni classement ; butin commun, victoire ou défaite.
function metCoop(s) {
  return s.v === 'aventure' || s.v === 'puits'
}

// Seuil pour passer du grade g au suivant (MT-114, C3-090) : 15, 45, 90, 150…
function metThreshold(g) {
  return MET_STEP_XP * g * (g + 1) / 2
}

// Début de partie (ou de match) : soldes, grades et XP lus dans les sauvegardes, participants et mise commune,
// gains de chaque rang pour l'écran ENJEUX. L'Aventure n'a ni mise ni enjeux : elle part directement en jeu.
function metInit(s, a) {
  const m = s.meta
  const n = a.players.length
  m.acc = []
  m.part = []
  m.human = []
  // NOTE 2026-11 : le palmarès (victoires, défaites) se lisait sur la ligne de chaque compte (MT-016, MT-113).
  m.wins = []
  m.losses = []
  for (let id = 0; id < n; id++) {
    const sv = metReadSave(s, a, id)
    m.acc.push(sv !== null)
    m.human.push(!a.players[id].bot)
    m.gold[id] = sv ? sv.gold : 0
    m.grade[id] = sv ? sv.grade : 1
    m.xp[id] = sv ? sv.xp : 0
    m.wins[id] = sv ? sv.wins : 0
    m.losses[id] = sv ? sv.losses : 0
  }
  m.winner = -1
  m.deferRound = false
  m.draw = false
  // Le dessin lit vd avec les autres gains (RACCORDS 4) : présent dès le départ, à 0 jusqu'au règlement.
  m.vd = new Array(n).fill(0)
  // Son d'une montée de grade (grade), en attente d'une place dans le budget de sons, joué pendant le BILAN.
  m.fanfare = ''
  m.solo = 0
  m.table = []
  m.bilan = 0
  // Avance de la cour, puis mises par paliers (A6) : fixées une fois par partie, avant l'écran ENJEUX.
  m.aid = new Array(n).fill(0)
  m.bet = new Array(n).fill(0)
  m.tiers = []
  // Défi de la manche (A14) : tiré par metPickDare, gardé d'une manche à l'autre pour ne jamais se répéter.
  s.dare = metDareNew()
  metStipend(s, a)
  metStake(s, a)
  metPrizeInit(s, a)
  if (!metCoop(s)) m.table = metTable(s, a)
  // Puits (A17) : records battus au règlement (NOUVEAU RECORD au BILAN) et REC du compteur, lu une fois.
  m.rec = new Array(n).fill(false)
  m.pitRec = s.v === 'puits' ? metPitBest(s, a) : 0
  // Carnet et sceaux (A17, A18), puis les paires de la bande RIVALITES sous les gains d'ENJEUX.
  metBookInit(s, a)
  metRivals(s, a)
  if (s.phase === PH_STAKES) s.timer = Math.round(MET_STAKES_SECONDS * FPS)
}

// Mise suivie par `id` (SDK v1.8, SPEC §22) : réglée par le chef à l'étape des mises du salon, 0 pour qui passe ou
// joue sans compte ; 0 en coopération, sans mise ni enjeux. NOTE 2026-11 : remplace l'option « Mise d'or », retirée
// des réglages ; un noyau sans a.stake (avant la v1.8) donne une partie sans mise plutôt qu'une mise inventée.
function metWant(s, a, id) {
  if (metCoop(s) || typeof a.stake !== 'function') return 0
  return metInt(Number(a.stake(id)), 0, 0, MET_GOLD_MAX)
}

// Partage de la cagnotte (A20, SPEC §22) : 'gagnant' ou 'rangs', réglé par le chef de partie. NOTE 2026-11 : a.pot()
// fait foi quand le noyau le donne ; l'option « Cagnotte », gardée dans les réglages, sert sinon.
function metPotMode(a) {
  const p = typeof a.pot === 'function' ? a.pot() : a.opt.cagnotte
  return p === 'gagnant' ? 'gagnant' : 'rangs'
}

// Avance de la cour (A6, W3) : un compte à moins de 5 or mise quand même min(5, mise). NOTE 2026-11 : l'or vient du jeu,
// jamais d'un joueur ; metNet la rend sur les gains, et la cour perd ce qu'ils ne couvrent pas. Depuis la v1.8, le salon
// plafonne la mise à l'or du plus pauvre : l'avance ne joue plus que si une mise suivie dépasse l'or relu ici.
function metStipend(s, a) {
  const m = s.meta
  for (let id = 0; id < a.players.length; id++) {
    const want = metWant(s, a, id)
    m.aid[id] = 0
    if (want > 0 && m.acc[id] && m.gold[id] < MET_AID_FLOOR) m.aid[id] = Math.max(0, Math.min(MET_AID_FLOOR, want) - m.gold[id])
  }
}

// Mises par paliers (A6, au lieu de la mise plafonnée au plus pauvre, MT-087) : chacun mise min(mise, or + avance), deux
// miseurs au moins (MT-096). Le palier k (k-ième mise distincte moins la précédente) se joue entre ceux qui l'ont misé.
// stake : plus grosse mise (ENJEUX) ; pot : somme. NOTE 2026-11 : prélevée au règlement seulement (MT-108).
// NOTE 2026-11 (v1.8) : la mise de chacun vient de a.stake ; avec une mise commune, un seul palier, sauf si l'or relu
// d'un miseur reste sous la mise suivie (les paliers gardent alors la partie juste).
function metStake(s, a) {
  const m = s.meta
  const n = a.players.length
  m.part = []
  m.tiers = []
  for (let id = 0; id < n; id++) {
    m.bet[id] = m.acc[id] ? Math.min(metWant(s, a, id), m.gold[id] + m.aid[id]) : 0
    if (m.bet[id] > 0) m.part.push(id)
  }
  if (m.part.length < 2) {
    for (let id = 0; id < n; id++) { m.bet[id] = 0; m.aid[id] = 0 }
    m.part = []
  }
  // Une mise distincte par palier : n paliers au plus (8 joueurs, borne de s.meta.tiers).
  let low = 0
  for (let t = 0; t < n; t++) {
    let next = 0
    for (let k = 0; k < m.part.length; k++) {
      const b = m.bet[m.part[k]]
      if (b > low && (next === 0 || b < next)) next = b
    }
    if (next === 0) break
    const ids = []
    for (let k = 0; k < m.part.length; k++) if (m.bet[m.part[k]] >= next) ids.push(m.part[k])
    m.tiers.push({ amount: next - low, ids: ids })
    low = next
  }
  m.stake = low
  m.pot = 0
  for (let k = 0; k < m.part.length; k++) m.pot += m.bet[m.part[k]]
}

// Nombre de joueurs humains et de comptes connectés (robots exclus) ; XP et V/D demandent deux comptes (MT-075).
function metCounts(s) {
  const m = s.meta
  let humans = 0
  let accounts = 0
  for (let id = 0; id < m.human.length; id++) {
    if (m.human[id]) humans += 1
    if (m.acc[id]) accounts += 1
  }
  return { humans: humans, accounts: accounts }
}

// XP du 1er pour le compte `id` (MT-076 à MT-079) : pour chaque autre humain battu, de grade x (1 pour un invité),
// ceil(((x-1)² + x + 9) × multi), multi = 1 - 0,2 × (grade - x) borné à [0, 1] ; les robots ne rapportent rien.
function metFirstXp(s, id) {
  const m = s.meta
  let sum = 0
  for (let j = 0; j < m.human.length; j++) {
    if (j === id || !m.human[j]) continue
    const x = m.acc[j] ? m.grade[j] : 1
    const base = (x - 1) * (x - 1) + x + MET_BASE_XP
    const tenths = Math.max(0, Math.min(MET_TENTHS, MET_TENTHS - MET_LEAD_TENTHS * (m.grade[id] - x)))
    sum += Math.ceil(base * tenths / MET_TENTHS)
  }
  return sum
}

// XP du dernier (MT-081) : floor(-(moyenne des XP de 1er des autres comptes) × (0,4 + 0,1 × grade)).
function metLastXp(s, id) {
  const m = s.meta
  let sum = 0
  let count = 0
  for (let j = 0; j < m.acc.length; j++) {
    if (j === id || !m.acc[j]) continue
    sum += metFirstXp(s, j)
    count += 1
  }
  if (count === 0) return 0
  return Math.floor(-(sum * (MET_LOSS_BASE + m.grade[id])) / (count * MET_TENTHS))
}

// XP du rang r sur h humains (MT-082) : à 3, floor((1er + dernier) / 2) ; à 4, ceil((1er × 1,33 + dernier × 0,67) / 2)
// et floor((1er × 0,67 + dernier × 1,33) / 2). NOTE 2026-11 : le MATLAB s'arrêtait à 4 ; au-delà, partage linéaire
// entre le 1er et le dernier, arrondi vers le haut dans la moitié haute comme à 4 (à 3, la formule retombe juste).
function metRankXp(first, last, r, h) {
  if (r <= 1) return first
  if (r >= h) return last
  if (h === 4) {
    return r === 2 ? Math.ceil((first * 133 + last * 67) / 200) : Math.floor((first * 67 + last * 133) / 200)
  }
  const v = (first * (h - r) + last * (r - 1)) / (h - 1)
  return 2 * (r - 1) < h - 1 ? Math.ceil(v) : Math.floor(v)
}

// Victoire, défaite ou rien au rang r sur h humains (MT-086) : 1, -1 ou 0.
function metVd(r, h) {
  const left = h - (r - 1)
  if (left >= Math.ceil(h / 2) + 1) return 1
  if (left <= Math.ceil(h / 3)) return -1
  return 0
}

// Or versé au participant de rang q (parmi les participants) sur `count` (MT-074, MT-091) : ceil(mise × part / 100) ×
// participants pour le 1er, floor(…) pour les suivants ; la cagnotte n'est jamais dépassée.
function metShare(stake, q, count) {
  const table = MET_POT_SHARES[Math.min(count, MET_POT_SHARES.length) - 1]
  const pct = q >= 1 && q <= table.length ? table[q - 1] : 0
  const raw = stake * pct / 100
  return (q === 1 ? Math.ceil(raw) : Math.floor(raw)) * count
}

// Or brut versé à `id` sur ses paliers (A6) : metShare à son rang parmi les membres de chacun. Avec `places`
// (règlement), des ex aequo s'y partagent les parts de leurs places ; sans (ENJEUX), il est r-ième des miseurs.
// NOTE 2026-11 : rang min(r, membres) : l'écran ne promet jamais plus que le pire classement possible à ce rang.
function metTierGold(m, id, places, r) {
  let sum = 0
  for (let k = 0; k < m.tiers.length; k++) {
    const ids = m.tiers[k].ids
    if (ids.indexOf(id) < 0) continue
    let q = Math.min(r, ids.length)
    let tied = 1
    if (places) {
      q = 1
      tied = 0
      for (let j = 0; j < ids.length; j++) {
        if (places[ids[j]] < places[id]) q += 1
        if (places[ids[j]] === places[id]) tied += 1
      }
    }
    let part = 0
    for (let t = 0; t < tied; t++) part += metPart(m, m.tiers[k].amount, q + t, ids.length)
    sum += Math.floor(part / tied)
  }
  return sum
}

// Or net de `id` pour un versement brut `paid` : versement moins sa mise réelle. Un compte aidé par la cour (A6) rend
// d'abord l'avance sur ses gains et garde le reste ; s'il perd, il ne perd rien de son or.
// NOTE 2026-11 : la part de son propre or (moins de 5) est gardée elle aussi : une ligne AVANCE n'a jamais de perte.
function metNet(m, id, paid) {
  const net = paid - m.bet[id]
  return m.aid[id] > 0 ? Math.max(0, net) : net
}

// Somme des niveaux des robots (or d'une victoire en solo, MT-104, C3-063, MT-126).
function metBotGold(a) {
  let sum = 0
  for (let id = 0; id < a.players.length; id++) if (a.players[id].bot) sum += a.players[id].level
  return sum
}

// Écran ENJEUX (MT-073, MT-084) : pour chaque compte, rang par rang, XP, or net et V/D en jeu ; null pour un invité ou un
// robot. Rangs parmi les humains, ou parmi tous en solo contre les robots.
function metTable(s, a) {
  const m = s.meta
  const k = metCounts(s)
  const multi = k.accounts >= 2 && k.humans >= 2
  const ranks = multi || k.humans >= 2 ? k.humans : a.players.length
  const solo = k.humans === 1
  const bots = metBotGold(a)
  const out = []
  for (let id = 0; id < a.players.length; id++) {
    if (!m.acc[id]) { out.push(null); continue }
    const first = multi ? metFirstXp(s, id) : 0
    const last = multi ? metLastXp(s, id) : 0
    const rows = []
    for (let r = 1; r <= ranks; r++) {
      let gold = 0
      // NOTE 2026-11 : la colonne r de l'or est celle du r-ième miseur (« OR PAR RANG DE MISEUR » au dessin).
      if (multi && m.bet[id] > 0 && r <= m.part.length) gold = metNet(m, id, metTierGold(m, id, null, r))
      else if (solo && r === 1) gold = bots
      rows.push({ xp: multi ? metRankXp(first, last, r, ranks) : 0, gold: gold, vd: multi ? metVd(r, ranks) : 0 })
    }
    out.push(rows)
  }
  return out
}

// Place finale de chacun (1 = meilleur, ex aequo à la même place). Plateau, Aventure : s.rank de rulRankFinish.
// Arcade : classement du match comme le noyau (PROTOCOL §17.3) : manches gagnées (la manche décisive comprise),
// puis score, puis place de la dernière manche.
function metPlaces(s, a) {
  const rank = rulRankFinish(s, a)
  const n = a.players.length
  if (s.v !== 'arcade') return rank.slice()
  const m = s.meta
  const key = []
  for (let id = 0; id < n; id++) {
    const wins = a.roundWins(id) + (m.deferRound && m.winner === id ? 1 : 0)
    key.push([wins, a.score(id), -(rank[id] || n)])
  }
  const better = function (x, y) {
    for (let i = 0; i < 3; i++) if (key[x][i] !== key[y][i]) return key[x][i] > key[y][i]
    return false
  }
  const places = []
  for (let id = 0; id < n; id++) {
    let place = 1
    for (let j = 0; j < n; j++) if (j !== id && better(j, id)) place += 1
    places.push(place)
  }
  return places
}

// Rang de `id` parmi ceux que `keep` retient, ex aequo au meilleur rang (MT-105). NOTE 2026-11 : corrige Z3-03 et
// Z3-04 : tout sorti est classé et le rang se compte entre humains au lieu de retrancher les IA.
function metRankAmong(places, id, keep) {
  let r = 1
  for (let j = 0; j < places.length; j++) if (j !== id && keep[j] && places[j] < places[id]) r += 1
  return r
}

// Grade (MT-114, MT-115) : plusieurs d'un coup en montant, surplus gardé ; un seul perdu au plus, l'XP peut alors rester
// négative, sauf au grade 1 où elle revient à 0.
function metApplyXp(grade, xp, gain) {
  let g = grade
  let x = xp + gain
  let guard = 0
  while (x >= metThreshold(g) && g < MET_GRADE_MAX && guard < MET_GRADE_MAX) { x -= metThreshold(g); g += 1; guard += 1 }
  if (x < 0) {
    if (g === 1) x = 0
    else { g -= 1; x += metThreshold(g) }
  }
  return { grade: g, xp: x }
}

// Or d'une Aventure (DESIGN §7.2) : les pièces de l'équipe (1 or la pièce, 30 au plus par niveau, tenues par le module
// aventure dans s.adv.coins) plus 10 par boss vaincu. NOTE 2026-11 : en coop, chaque compte reçoit le butin commun.
// Le Puits suit la même règle (A15) : 30 pièces par étage atteint au plus, 10 or par étage de boss franchi.
function metAdvGold(s, a) {
  const pit = s.v === 'puits'
  const stage = pit ? metPitDepth(s) : metAdvStage(s, a)
  let bosses = s.adv.won ? MET_ADV_BOSSES : Math.floor((stage - 1) / MET_STAGES_PER_WORLD)
  if (pit) bosses = Math.floor((stage - 1) / PIT_BOSS_EVERY)
  return Math.min(metInt(s.adv.coins, 0, 0, MET_GOLD_MAX), 30 * stage) + MET_BOSS_GOLD * bosses
}

// Étage atteint dans le Puits (1 au départ), tenu par le module du Puits dans s.pit.depth.
function metPitDepth(s) {
  return metInt(s.pit && s.pit.depth, 1, 1, MET_GOLD_MAX)
}

// REC du Puits (A15, A17) : a.best (record du mode chez l'hôte, SDK-2) ou, plus haut, le meilleur des comptes présents
// pour cet effectif. NOTE 2026-11 : les sauvegardes le gardent quand la base de l'hôte est effacée.
function metPitBest(s, a) {
  const k = Math.min(a.players.length, MET_PIT_TEAMS) - 1
  let best = metInt(a.best, 0, 0, MET_GOLD_MAX)
  for (let id = 0; id < a.players.length; id++) {
    const sv = metReadSave(s, a, id)
    if (sv) best = Math.max(best, sv.pit.s[k])
  }
  return best
}

// Records du Puits d'un compte au règlement (A17), pour son effectif : profondeur atteinte et score de l'équipe (la somme,
// SPEC §14). Rend true au score battu, ce qui écrit NOUVEAU RECORD au BILAN à côté de son pseudo.
function metPitSave(s, a, sv) {
  const k = Math.min(a.players.length, MET_PIT_TEAMS) - 1
  let team = 0
  for (let id = 0; id < a.players.length; id++) team += a.score(id) || 0
  // NOTE 2026-11 : battu = son record d'avant, ou le REC affiché (a.best, meilleur des comptes présents) ; une toute
  // première descente sous un REC à 0 ne dit rien, comme un premier record personnel (metBookSettle).
  const rec = s.meta.pitRec || 0
  const beat = (sv.pit.s[k] > 0 && team > sv.pit.s[k]) || (rec > 0 && team > rec)
  sv.pit.s[k] = Math.max(sv.pit.s[k], team)
  sv.pit.d[k] = Math.max(sv.pit.d[k], metPitDepth(s))
  return beat
}

// Niveau d'Aventure atteint (1 à 12), lu au noyau (a.stage vaut 1 dans un mode sans niveaux, SPEC §20).
function metAdvStage(s, a) {
  return metInt(a.stage, 1, 1, MET_ADV_STAGES)
}

// Gains au règlement (dGold, dXp, vd, draw) ; une égalité en tête annule tout (MT-107). NOTE 2026-11 : des ex aequo
// se partagent les parts de leurs places ; le MATLAB versait à chacun la meilleure, plus que la cagnotte (MT-111).
function metGains(s, a) {
  const m = s.meta
  const n = a.players.length
  m.vd = new Array(n).fill(0)
  for (let id = 0; id < n; id++) { m.dGold[id] = 0; m.dXp[id] = 0 }
  if (metCoop(s)) {
    const gold = metAdvGold(s, a)
    for (let id = 0; id < n; id++) if (m.acc[id]) m.dGold[id] = gold
    return
  }
  const places = metPlaces(s, a)
  m.places = places
  const k = metCounts(s)
  let heads = 0
  for (let id = 0; id < n; id++) if (m.human[id] && metRankAmong(places, id, m.human) === 1) heads += 1
  let leaders = 0
  for (let id = 0; id < n; id++) if (places[id] === 1) leaders += 1
  // NOTE 2026-11 : sans humain, heads vaut 0 et le BILAN titrait EGALITE malgré un premier seul.
  m.draw = k.humans === 0 ? leaders > 1 : heads !== 1 || (k.humans === 1 && leaders > 1)
  if (m.draw && m.winAll) metSplitTie(s, a, places)
  if (m.draw || k.humans === 0) return
  if (k.humans === 1) {
    for (let id = 0; id < n; id++) if (m.acc[id] && places[id] === 1) m.dGold[id] = metBotGold(a)
    return
  }
  if (k.accounts < 2) return
  for (let id = 0; id < n; id++) {
    if (!m.acc[id]) continue
    const r = metRankAmong(places, id, m.human)
    m.dXp[id] = metRankXp(metFirstXp(s, id), metLastXp(s, id), r, k.humans)
    m.vd[id] = metVd(r, k.humans)
    // Paliers de la cagnotte (A6) : chacun se partage entre ses seuls miseurs, classés entre eux.
    if (m.bet[id] > 0) m.dGold[id] = metNet(m, id, metTierGold(m, id, places, 0))
  }
  metPotRest(s, a, places)
}

// Règlement de fin (DESIGN §7.2) : gains appliqués, sauvegardes écrites (a.setSave), titres de fin, puis BILAN de 5 s ;
// metUpdate clôt la partie ensuite. `winner` (Arcade seulement, par metRoundEnd) : vainqueur de la manche décisive,
// dont a.roundEnd attend la fin du BILAN. Un seul règlement par partie (s.meta.settled).
function metSettle(s, a, winner) {
  const m = s.meta
  if (m.settled) return
  m.settled = true
  if (winner !== undefined) {
    m.deferRound = true
    m.winner = winner === null ? -1 : (typeof winner === 'object' ? winner.id : winner)
  }
  if (s.v === 'plateau') metOutOrder(s, a)
  metGains(s, a)
  metRoundBest(s)
  let up = false
  for (let id = 0; id < a.players.length; id++) {
    m.dGrade[id] = 0
    const sv = metReadSave(s, a, id)
    if (!sv || !m.acc[id]) continue
    sv.gold = Math.max(0, Math.min(MET_GOLD_MAX, sv.gold + m.dGold[id]))
    const g = metApplyXp(sv.grade, sv.xp, m.dXp[id])
    m.dGrade[id] = g.grade - sv.grade
    sv.grade = g.grade
    sv.xp = g.xp
    sv.games += 1
    if (m.aid && m.aid[id] > 0) sv.aid += 1
    if (m.vd[id] > 0) sv.wins += 1
    if (m.vd[id] < 0) sv.losses += 1
    // Une coopération n'a jamais d'égalité : metGains en sort avant de la poser.
    if (m.draw) sv.draws += 1
    if (s.v === 'aventure') sv.adv = Math.max(sv.adv, s.adv.won ? MET_ADV_STAGES : metAdvStage(s, a))
    // RECORD au BILAN : l'un des 4 records personnels (A17) ; au Puits, NOUVEAU RECORD ne parle que du record de
    // l'équipe pour l'effectif (A15), les records personnels s'y gardent sans s'afficher.
    const pit = s.v === 'puits' ? metPitSave(s, a, sv) : false
    const mine = metBookSettle(s, id, sv)
    m.rec[id] = s.v === 'puits' ? pit : mine
    m.gold[id] = sv.gold
    m.grade[id] = sv.grade
    m.xp[id] = sv.xp
    if (m.wins) { m.wins[id] = sv.wins; m.losses[id] = sv.losses }
    if (m.dGrade[id] > 0) up = true
    // NOTE 2026-11 : la progression se dit aussi sur le téléphone (W3, T16) ; 17 caractères au pire. Puis le bilan
    // contre le voisin de classement (A18) et les premières fois (A17), en file : le noyau n'en garde qu'un par pas.
    metTell(s, id, (m.dGold[id] >= 0 ? '+' : '') + m.dGold[id] + ' OR GRADE ' + sv.grade)
    metRivalUpdate(s, a, id, sv)
    // NOTE 2026-11 : la file tient 5 messages (le BILAN dure 5 s, un message toutes les 0,75 s) ; au-delà, les
    // premières fois et les paliers de 10 se perdaient sans rien dire : le dernier message résume le reste.
    const news = m.newTech[id].map(function (k) { return 'NEUF : ' + TECH_NAMES[k] })
      .concat((m.tier10[id] || []).map(function (k) { return TECH_NAMES[k] + ' X' + MET_TECH_TIERS[1] }))
    const room = MET_TELL_MAX - m.tells[id].length
    const shown = news.length > room ? room - 1 : news.length
    for (let k = 0; k < shown; k++) metTell(s, id, news[k])
    if (shown < news.length) metTell(s, id, '+' + (news.length - shown) + ' AUTRES AU CARNET')
    sv.tag = m.tag[id]
    metSaveFit(sv)
    a.setSave(a.players[id], sv)
  }
  metAwards(s, a)
  // Montée : grade, le tuba joyeux de grade.mp3 (win est au noyau). NOTE 2026-11 : joué par metUpdate via rulSfx (H2),
  // quand la dernière explosion laisse place ; pas de son pour une descente (H3, H5), que le BILAN montre.
  m.fanfare = up ? 'grade' : ''
  s.phase = PH_BILAN
  s.timer = Math.round(MET_BILAN_SECONDS * FPS)
}

// Arcade : fin de manche au lieu de a.roundEnd (vainqueur : joueur, id ou null). Manche décisive : règlement et BILAN
// d'abord, a.roundEnd ensuite, pour que l'enjeu se lise avant la fin du match.
function metRoundEnd(s, a, winner) {
  const id = winner === null || winner === undefined ? -1 : (typeof winner === 'object' ? winner.id : winner)
  // Records d'une manche (A17) : les fiches de s.pl repartent à zéro à la suivante.
  metRoundBest(s)
  const rule = a.rounds
  const decisive = !rule || a.round >= rule.max || (id >= 0 && a.roundWins(id) + 1 >= rule.wins)
  // NOTE 2026-11 : un match déjà réglé que le noyau prolonge (règle autre que la nôtre) ne se règle pas deux fois, et
  // ses manches se closent tout de suite : sans cela, metSettle rendait la main sans a.roundEnd et la manche restait figée.
  if (decisive && !s.meta.settled) metSettle(s, a, id >= 0 ? id : null)
  else a.roundEnd(id >= 0 ? id : null)
}

// Secondes de chrono en deçà desquelles le tour du premier joueur est relancé pendant les enjeux.
const MET_TURN_MARGIN = 0.25
// Secondes gardées en plus du BILAN avant la fin imposée par la durée du SDK (une image de retard ne doit pas la manquer).
// NOTE 2026-11 : 4 s et non plus 1 : une fin de tour du Plateau (3 s au plus) doit pouvoir finir avant le règlement.
const MET_TIME_MARGIN = 4

// Pas de la méta (appelé par gameUpdate à chaque pas) : minuteries des écrans ENJEUX et BILAN, fin de la partie.
function metUpdate(s, a) {
  const m = s.meta
  // NOTE 2026-11 : une partie que la durée du SDK allait couper finissait sans BILAN ni sauvegarde. Elle se règle sur
  // l'état du moment (rulRankFinish), assez tôt pour que le BILAN tienne, et jamais pendant une fin de tour du Plateau
  // (PH_RESOLVE), qui se serait rejouée après lui.
  const busy = s.phase === PH_STAKES || s.phase === PH_RESOLVE
  if (!m.settled && !busy && a.timeLeft < MET_BILAN_SECONDS + MET_TIME_MARGIN) {
    // Le Puits tenu jusqu'au bout de sa durée est une victoire de survie (A15, SPEC §14).
    if (s.v === 'puits') s.adv.won = true
    metSettle(s, a)
  }
  if (s.phase === PH_STAKES) {
    const turn = s.v === 'plateau' && a.turn && a.turn.player && !a.turn.resolving
    // NOTE 2026-11 : un chrono de 4 s tombait pendant les enjeux et passait la main : le premier la garde.
    if (turn && a.turn.timeLeft < MET_TURN_MARGIN) a.keepTurn(0)
    s.timer -= 1
    if (s.timer > 0) return
    s.phase = PH_PLAY
    // Défi de la partie au Plateau (A14), tiré à la fin des ENJEUX ; sans effet si le module plateau l'a déjà tiré.
    if (s.v === 'plateau') metPickDare(s, a)
    // NOTE 2026-11 : le chrono du SDK a couru pendant les enjeux ; le premier joueur reprend un tour entier
    // (a.keepTurn relance son chrono et rappelle turnStart ; a.turn.number avance d'un tour).
    if (turn) a.keepTurn(0)
    return
  }
  if (s.phase === PH_BILAN) {
    if (!m.settled) metSettle(s, a)
    if (m.fanfare && rulSfx(s, a, m.fanfare)) m.fanfare = ''
    metTellFlush(s, a)
    s.timer -= 1
    if (s.timer > 0) return
    s.phase = PH_OVER
    m.bilan = Math.round(MET_BILAN_SECONDS * FPS)
    metFinish(s, a)
    return
  }
  // Repli : si la manche décisive n'a pas clos le match (règle du noyau changée), la partie finit quand même.
  if (s.phase === PH_OVER && s.v === 'arcade' && m.deferRound) {
    m.bilan -= 1
    if (m.bilan <= 0) a.end()
  }
}

// Clôture après le BILAN : victoire ou défaite commune en coopération, manche décisive en Arcade, fin ailleurs.
function metFinish(s, a) {
  const m = s.meta
  if (metCoop(s)) {
    if (s.adv.won) a.win()
    else a.lose()
  } else if (s.v === 'arcade' && m.deferRound) a.roundEnd(m.winner >= 0 ? m.winner : null)
  else a.end()
}

// Titres de fin (DESIGN §6, T9) : un par joueur au plus, à qui mène seul un compteur de s.pl[id].stats, dans cet ordre,
// après DEFI RELEVE (A14) ; puis REVENANT, INTOUCHABLE, repli BON PUBLIC. Appelé une fois, au règlement.
const MET_TITLES = [['ROI DU COMBO', 'chain', 2], ['CHASSEUR', 'monsters', 1], ['DEMOLISSEUR', 'crates', 1],
  ['BUTEUR', 'kicked', 1], ['GARDIEN', 'catches', 1], ['COLLECTIONNEUR', 'picks', 1], ['AIMANT A BOMBES', 'taken', 2],
  ['KAMIKAZE', 'self', 1], ['GOURMAND', 'bad', 1]]

function metAwards(s, a) {
  const n = Math.min(a.players.length, s.pl.length)
  const title = new Array(n).fill('')
  const d = s.dare
  if (d && d.k >= 0 && d.by >= 0 && d.by < n) title[d.by] = 'DEFI RELEVE'
  // Titre de maître (A17) avant les compteurs : il ne se porte qu'en refaisant la technique dans la partie (T9).
  for (let id = 0; id < n; id++) if (title[id] === '' && s.meta.master[id]) title[id] = s.meta.master[id]
  for (let k = 0; k < MET_TITLES.length; k++) {
    const key = MET_TITLES[k][1]
    let best = -1
    let tie = false
    for (let id = 0; id < n; id++) {
      const p = s.pl[id]
      const v = p && p.stats ? p.stats[key] || 0 : 0
      if (title[id] !== '' || v < MET_TITLES[k][2]) continue
      if (best < 0 || v > s.pl[best].stats[key]) { best = id; tie = false }
      else if (v === s.pl[best].stats[key]) tie = true
    }
    if (best >= 0 && !tie) title[best] = MET_TITLES[k][0]
  }
  // Un seul REVENANT et un seul INTOUCHABLE : un titre doit distinguer celui qui le porte.
  let back = false
  let clean = false
  for (let id = 0; id < n; id++) {
    const p = s.pl[id]
    if (title[id] !== '' || !p) continue
    if (p.back && !back) { title[id] = 'REVENANT'; back = true }
    else if (p.stats && p.stats.taken === 0 && p.alive && !clean) { title[id] = 'INTOUCHABLE'; clean = true }
  }
  for (let id = 0; id < n; id++) a.award(a.players[id], title[id] !== '' ? title[id] : AWARD_FALLBACK)
}

// File d'annonces (T8, T10, G8) : a.announce n'en garde qu'une ; la file les espace de ANNOUNCE_GAP pas (8 au plus).
const MET_QUEUE_MAX = 8
const MET_ANNOUNCE_CHARS = 14

function metQueue(s, text, color) {
  const t = String(text).slice(0, MET_ANNOUNCE_CHARS)
  // NOTE 2026-11 : une annonce déjà en attente ne s'empile pas deux fois (deux modules disent parfois la même au départ).
  for (let k = 0; k < s.ann.length; k++) if (s.ann[k].text === t) return
  if (s.ann.length >= MET_QUEUE_MAX) return
  s.ann.push({ text: t, color: color })
}

function metFlush(s, a) {
  if (s.annWait > 0) { s.annWait -= 1; return }
  // NOTE 2026-11 : retenues pendant les ENJEUX, où « SOL DE GLACE » recouvrait le tableau (RACCORDS 19) ; la première
  // sort au premier pas de l'action.
  // NOTE 2026-11 : ni pendant le BILAN, que barrait « LES IA SALUENT ».
  if (s.ann.length === 0 || s.phase === PH_STAKES || s.phase === PH_BILAN || s.phase === PH_OVER) return
  const next = s.ann.shift()
  a.announce(next.text, next.color)
  s.annWait = ANNOUNCE_GAP
}

// Plateau (A7) : un noirci reste en jeu en revenant ; au règlement, chacun sort du SDK dans l'ordre de s.order (sa
// dernière sortie compte), pour que le noyau départage comme le jeu. NOTE 2026-11 : fait ici pour couvrir aussi le
// règlement imposé par la durée ; a.eliminate ignore un joueur déjà sorti.
function metOutOrder(s, a) {
  for (let k = 0; k < s.order.length; k++) {
    const id = s.order[k]
    const p = s.pl[id]
    if (p && !p.alive && s.order.lastIndexOf(id) === k) a.eliminate(id)
  }
}

// Défi de la manche (avenant A14) : nom annoncé (12 caractères au plus) et points du premier qui le relève en Arcade.
const MET_DARE_CHARS = 12
const MET_DARE_SCORE = 10
// Jamais tirées : elles dépendent d'une élimination. Les techniques du temps réel n'existent pas au Plateau.
const MET_DARE_NEVER = ['REGICIDE', 'VENGEANCE']
const MET_DARE_LIVE = ['BUTEUR', 'GLISSADE', 'PORTAIL', 'CANON', 'AMORTI']
// Terrain demandé, lu sur la cour bâtie (option ou surprise) : passages, anneau de barres, dalles, glace.
const MET_DARE_FLOOR = [['PORTAIL', FLOOR_PASSAGE], ['BARRES', FLOOR_BAR], ['CANON', FLOOR_TRAP], ['GLISSADE', FLOOR_ICE]]
// Effectif demandé. NOTE 2026-11 : DOUBLE et RELAIS aussi, à 3 (deux adversaires, ou un tiers) : à 2 ils sont impossibles.
const MET_DARE_CROWD = [['DOUBLE', 3], ['RELAIS', 3], ['TRIPLE', 4]]

// État du défi : k (dans TECH_NAMES, -1 sans), by (qui l'a relevé, lu par le dessin), prev, at (manche du tirage).
function metDareNew() {
  return { k: -1, by: -1, prev: -1, at: 0 }
}

// Le terrain et l'effectif rendent-ils la technique `name` possible ?
function metDareFits(s, name, n) {
  if (!metDareBelt(s, name)) return false
  for (let i = 0; i < MET_DARE_CROWD.length; i++) if (MET_DARE_CROWD[i][0] === name && n < MET_DARE_CROWD[i][1]) return false
  for (let i = 0; i < MET_DARE_FLOOR.length; i++) {
    if (MET_DARE_FLOOR[i][0] !== name) continue
    // Avec l'option Glace, toute la cour glisse sans case FLOOR_ICE (terIce).
    if (name === 'GLISSADE' && s.terrain && s.terrain.ice) return true
    return s.floor.indexOf(MET_DARE_FLOOR[i][1]) >= 0
  }
  return true
}

// Techniques jouables pour le défi, sans celle d'avant (jamais deux fois de suite le même défi) ; DERNIER MOT au Plateau
// seulement. Les noms suivent le tableau « Techniques à découvrir » de l'avenant.
function metDareChoices(s, a, prev) {
  const n = a.players.length
  const out = []
  for (let k = 0; k < TECH_NAMES.length; k++) {
    const name = TECH_NAMES[k]
    if (k === prev || MET_DARE_NEVER.indexOf(name) >= 0) continue
    if (s.v === 'plateau' ? MET_DARE_LIVE.indexOf(name) >= 0 : name === 'DERNIER MOT') continue
    if (metDareFits(s, name, n)) out.push(k)
  }
  return out
}

// Tirage du défi par a.rand, le même pour tous, avant le premier pas : à chaque manche d'Arcade (arcRound), une fois
// au Plateau (fin des ENJEUX) ; rend l'indice, -1 sans défi. NOTE 2026-11 : un second appel pour la même manche rend le
// défi déjà tiré : plateau et méta l'appellent tous deux à la fin des ENJEUX.
function metPickDare(s, a) {
  if (s.v !== 'arcade' && s.v !== 'plateau') return -1
  if (!s.dare) s.dare = metDareNew()
  const d = s.dare
  const at = s.v === 'arcade' ? Math.max(1, a.round || 1) : 1
  if (d.at === at) return d.k
  const list = metDareChoices(s, a, d.k)
  d.prev = d.k
  d.at = at
  d.by = -1
  d.k = list.length > 0 ? list[Math.min(list.length - 1, Math.floor(a.rand() * list.length))] : -1
  if (d.k >= 0) metQueue(s, String(TECH_NAMES[d.k]).slice(0, MET_DARE_CHARS), rulFxColor('band'))
  return d.k
}

// Défi relevé (A14), appelé par rulTechAward pour chaque technique k reconnue : le premier qui le réussit le garde ;
// en Arcade, +10 qui ne départagent qu'au score. Rend true au défi relevé.
function metDareCheck(s, a, id, k) {
  const d = s.dare
  const p = s.pl[id]
  if (!d || d.k < 0 || d.k !== k || d.by >= 0 || !p || !a.players[id]) return false
  d.by = id
  const arc = s.v === 'arcade'
  if (arc) a.addScore(id, MET_DARE_SCORE)
  const L = terLayout(s, a)
  const x = typeof p.x === 'number' ? p.x : p.c
  const y = typeof p.y === 'number' ? p.y : p.r
  // Une ligne au-dessus du nom de la technique, que rulTechAward pose sur la même case dans la même vague.
  a.popup(terCellX(L, x), terCellY(L, y) - L.cell * 1.5, arc ? 'DEFI +' + MET_DARE_SCORE : 'DEFI RELEVE',
    a.players[id].color)
  rulSfx(s, a, 'power')
  return true
}

// ===== Carnet de techniques et records personnels (avenant A17) : du statut, jamais lu par les règles (W2) =====

// État du carnet, posé par metInit : book[id] réussites de toute une vie par technique (null pour un invité ou un
// robot), newTech[id] premières fois de la partie, tier10[id] techniques passées à 10 réussites dans la partie,
// master[id] titre de maître mérité, rb[id] records d'une manche
// [touchés d'une vague, AU RAS], tells[id] messages de fin en attente.
function metBookInit(s, a) {
  const m = s.meta
  m.book = []
  m.newTech = []
  m.tier10 = []
  m.master = []
  m.rb = []
  m.tells = []
  m.tellWait = 0
  for (let id = 0; id < a.players.length; id++) {
    const sv = metReadSave(s, a, id)
    m.book.push(sv ? sv.tech : null)
    m.newTech.push([])
    m.tier10.push([])
    m.master.push('')
    m.rb.push([0, 0])
    m.tells.push([])
  }
}

// Mesures de la partie de `id` : réussites par technique, style, plus longue chaîne. En Arcade, celles du match
// (s.arc.tot), plus la manche en cours si la durée du SDK a imposé le règlement avant arcAccumulate.
function metGame(s, id) {
  const st = s.pl[id] && s.pl[id].stats ? s.pl[id].stats : null
  const tot = s.v === 'arcade' && s.arc && s.arc.tot ? s.arc.tot[id] : null
  const live = st !== null && (tot === null || !s.meta.deferRound)
  const tech = []
  for (let k = 0; k < TECH_NAMES.length; k++) {
    tech.push((tot && tot.tech[k] || 0) + (live && Array.isArray(st.tech) ? st.tech[k] || 0 : 0))
  }
  return { tech: tech, style: (tot ? tot.style : 0) + (live ? st.style || 0 : 0),
    chain: Math.max(tot ? tot.chain : 0, live ? st.chain || 0 : 0) }
}

// Records d'une manche, relevés à chaque fin de manche d'Arcade et au règlement (le maximum ne compte qu'une fois).
// Touchés d'une vague : le compte exact que rulTechScan garde dans stats.wave (monstres compris en coopération).
function metRoundBest(s) {
  const m = s.meta
  if (!m.rb) return
  for (let id = 0; id < m.rb.length; id++) {
    const st = s.pl[id] && s.pl[id].stats
    if (!st) continue
    const t = Array.isArray(st.tech) ? st.tech : []
    m.rb[id][0] = Math.max(m.rb[id][0], st.wave || 0)
    m.rb[id][1] = Math.max(m.rb[id][1], t[TECH_CLOSE] || 0)
  }
}

// Règlement du carnet d'un compte : réussites cumulées, premières fois, titre de maître (3e palier atteint et technique
// refaite dans la partie, la plus réussie l'emporte), records personnels. Rend true quand un record existant tombe.
function metBookSettle(s, id, sv) {
  const m = s.meta
  const g = metGame(s, id)
  const fresh = []
  const tier = []
  let master = -1
  for (let k = 0; k < TECH_NAMES.length; k++) {
    if (g.tech[k] <= 0) continue
    if (sv.tech[k] === 0) fresh.push(k)
    const was = sv.tech[k]
    sv.tech[k] = Math.min(MET_TECH_CAP, sv.tech[k] + g.tech[k])
    if (was < MET_TECH_TIERS[1] && sv.tech[k] >= MET_TECH_TIERS[1]) tier.push(k)
    if (sv.tech[k] >= MET_TECH_TIERS[2] && (master < 0 || g.tech[k] > g.tech[master])) master = k
  }
  m.newTech[id] = fresh
  m.tier10[id] = tier
  m.book[id] = sv.tech.slice()
  m.master[id] = master >= 0 ? MET_TECH_TITLES[master] : ''
  const now = [g.chain, g.style, m.rb[id][0], m.rb[id][1]]
  let beat = false
  for (let k = 0; k < MET_BEST_N; k++) {
    const v = Math.min(MET_BEST_MAX, now[k])
    // Le tout premier record s'écrit sans RECORD au BILAN : il n'y avait rien à battre.
    if (v > sv.best[k] && sv.best[k] > 0) beat = true
    sv.best[k] = Math.max(sv.best[k], v)
  }
  return beat
}

// Message de fin pour `id`, joué pendant le BILAN par metTellFlush (5 en attente au plus).
function metTell(s, id, text) {
  const q = s.meta.tells[id]
  if (q && q.length < MET_TELL_MAX) q.push(String(text))
}

function metTellFlush(s, a) {
  const m = s.meta
  if (m.tellWait > 0) { m.tellWait -= 1; return }
  let sent = false
  for (let id = 0; id < m.tells.length; id++) {
    if (m.tells[id].length === 0 || !a.players[id]) continue
    a.tell(a.players[id], m.tells[id].shift())
    sent = true
  }
  if (sent) m.tellWait = MET_TELL_GAP
}

// ===== Carnet de rivalités (avenant A18) : le bilan contre chaque ami, lu par la méta et le dessin seulement =====

// Sceau d'un compte : un tirage de a.rand écrit en 6 caractères de base 36. La sauvegarde ne dit pas qui est le
// compte : le sceau en tient lieu (supposé : deux sceaux égaux sont très improbables, 36^6 tirages).
function metNewTag(a) {
  let v = Math.min(MET_TAG_SPAN - 1, Math.floor(a.rand() * MET_TAG_SPAN))
  let out = ''
  for (let i = 0; i < MET_TAG_LEN; i++) {
    out = MET_TAG_CHARS[v % MET_TAG_CHARS.length] + out
    v = Math.floor(v / MET_TAG_CHARS.length)
  }
  return out
}

// Deux places dont les comptes ont chacun un sceau, distinct (un même compte sur deux téléphones n'est pas un rival).
function metRival(m, i, j) {
  return i !== j && m.tag[i] !== '' && m.tag[j] !== '' && m.tag[i] !== m.tag[j]
}

// État des rivalités, posé par metInit : tag[id] sceau ('' pour un invité ou un robot), riv[id][j] bilan [victoires,
// défaites] de id contre j tiré de son carnet (null sans ligne), nem[id] bête noire présente (-1 sans), pairs (bande
// RIVALITES d'ENJEUX), rivDelta[id] bilan qui a bougé au règlement.
// NOTE 2026-11 : un sceau neuf est tiré pour chaque place, compte ou non, pour que la suite de a.rand (terrain,
// Puits) ne dépende que de l'effectif, jamais du contenu des sauvegardes (W2).
function metRivals(s, a) {
  const m = s.meta
  const n = a.players.length
  const books = []
  m.tag = []
  m.riv = []
  m.nem = []
  m.pairs = []
  m.rivDelta = new Array(n).fill(null)
  for (let id = 0; id < n; id++) {
    const fresh = metNewTag(a)
    const sv = metReadSave(s, a, id)
    m.tag.push(sv ? sv.tag || fresh : '')
    books.push(sv ? sv.riv : [])
  }
  for (let id = 0; id < n; id++) {
    // Bête noire : sur tout le carnet, l'ami qui a battu id le plus souvent (5 fois au moins), le plus récent à égalité ;
    // elle n'est montrée que si elle est dans la pièce.
    const book = books[id]
    let worst = -1
    for (let k = 0; k < book.length; k++) {
      if (book[k][3] >= MET_NEMESIS_MIN && (worst < 0 || book[k][3] > book[worst][3])) worst = k
    }
    const vs = []
    let nem = -1
    for (let j = 0; j < n; j++) {
      const at = metRival(m, id, j) ? metRivAt(book, m.tag[j]) : -1
      vs.push(at >= 0 ? [book[at][2], book[at][3]] : null)
      if (at >= 0 && at === worst) nem = j
    }
    m.riv.push(vs)
    m.nem.push(nem)
  }
  if (!metCoop(s)) m.pairs = metPairs(s, a)
}

// Paires de la tablée pour la bande RIVALITES, 3 au plus : { a, b, wa, wb, n } (n rencontres, 0 pour 1RE RENCONTRE).
// Le bilan vient du carnet qui en a vu le plus (les deux divergent si l'un a joué ailleurs) ; tri par rencontres puis
// par sceaux, pour rester déterministe.
function metPairs(s, a) {
  const m = s.meta
  const out = []
  for (let i = 0; i < a.players.length; i++) {
    for (let j = i + 1; j < a.players.length; j++) {
      if (!metRival(m, i, j)) continue
      const x = m.riv[i][j] || [0, 0]
      const y = m.riv[j][i] || [0, 0]
      const mine = x[0] + x[1] >= y[0] + y[1]
      const wa = mine ? x[0] : y[1]
      const wb = mine ? x[1] : y[0]
      const key = m.tag[i] < m.tag[j] ? m.tag[i] + m.tag[j] : m.tag[j] + m.tag[i]
      out.push({ a: i, b: j, wa: wa, wb: wb, n: wa + wb, key: key })
    }
  }
  out.sort(function (p, q) { return p.n !== q.n ? q.n - p.n : (p.key < q.key ? -1 : 1) })
  return out.slice(0, MET_PAIRS_MAX)
}

// Rivalités d'un compte au règlement, au Plateau et en Arcade (l'Aventure et le Puits se jouent ensemble) : battre X,
// c'est finir mieux classé que X (s.meta.places, metPlaces) ; une égalité de place ne compte pas. La ligne de X
// remonte en tête du carnet sous son dernier pseudo. rivDelta[id] { j, name, w, l, won } garde le bilan qui a bougé
// contre l'adversaire le plus proche au classement (le mieux classé, puis le premier, à écart égal), dit au téléphone.
function metRivalUpdate(s, a, id, sv) {
  const m = s.meta
  const places = m.places
  if (metCoop(s) || !Array.isArray(places)) return
  let near = -1
  for (let j = 0; j < a.players.length; j++) {
    if (!metRival(m, id, j) || places[j] === places[id]) continue
    const won = places[id] < places[j]
    const at = metRivAt(sv.riv, m.tag[j])
    const line = at >= 0 ? sv.riv.splice(at, 1)[0] : [m.tag[j], '', 0, 0]
    line[1] = metClean(a.players[j].name, MET_NAME_CHARS)
    if (won) line[2] = Math.min(MET_TECH_CAP, line[2] + 1)
    else line[3] = Math.min(MET_TECH_CAP, line[3] + 1)
    sv.riv.unshift(line)
    const gap = Math.abs(places[j] - places[id])
    const was = near >= 0 ? Math.abs(places[near] - places[id]) : 0
    if (near < 0 || gap < was || (gap === was && places[j] < places[near])) {
      near = j
      m.rivDelta[id] = { j: j, name: line[1], w: line[2], l: line[3], won: won }
    }
  }
  if (sv.riv.length > MET_RIV_MAX) sv.riv.splice(MET_RIV_MAX, sv.riv.length - MET_RIV_MAX)
  const d = m.rivDelta[id]
  if (!d) return
  // 20 caractères au plus (G2) : le pseudo cède la place au score.
  const score = d.w + '-' + d.l
  const who = d.name.slice(0, Math.max(1, 20 - 3 - score.length)).trim()
  metTell(s, id, (who !== '' ? who : 'RIVAL') + ' : ' + score)
}

// Garde sous W1 : tant que la sauvegarde dépasse 1 900 caractères en JSON, la rivalité la plus ancienne part.
function metSaveFit(sv) {
  for (let k = 0; k <= MET_RIV_MAX && sv.riv.length > 0 && JSON.stringify(sv).length > MET_SAVE_CHARS; k++) sv.riv.pop()
  return sv
}

// ===== Lot 6 : LIVRAISON au défi (A19), cagnotte au gagnant (A20), terrain agrandi (A21) =====

// État du lot 6, posé par metInit après les mises et avant metTable : winAll (cagnotte au gagnant, lu par metPart et par
// le dessin aux ENJEUX et au BILAN), rest (or rendu à la banque, écrit au BILAN), grown (lignes du message ENJEUX,
// [] sinon : g.text coupe à 64 caractères).
function metPrizeInit(s, a) {
  const m = s.meta
  // Sans effet en coopération et sans mise (A20) : l'écran ne promet rien qui ne se joue pas.
  m.winAll = !metCoop(s) && metPotMode(a) === 'gagnant' && m.part.length >= 2
  m.rest = 0
  m.grown = metGrown(s, a)
}

// Versement de la place q sur un palier de `count` miseurs : par rangs (metShare), ou le palier entier au premier
// (A20), comme le 100 % de metShare. Les paliers de A6 ne changent pas : l'égalité au départ reste intacte.
function metPart(m, stake, q, count) {
  if (!m.winAll) return metShare(stake, q, count)
  return q === 1 ? stake * count : 0
}

// Égalité en tête avec la cagnotte au gagnant (A20 : DOUBLE KO, ex aequo) : les premiers se partagent chaque palier à
// parts égales arrondies vers le bas (metTierGold) ; ni XP ni V/D, comme toute égalité. NOTE 2026-11 : par rangs,
// une égalité rend toujours les mises, comme avant le lot 6.
function metSplitTie(s, a, places) {
  const m = s.meta
  for (let id = 0; id < a.players.length; id++) {
    if (m.acc[id] && m.bet[id] > 0) m.dGold[id] = metNet(m, id, metTierGold(m, id, places, 0))
  }
  metPotRest(s, a, places)
}

// Or que les arrondis d'un partage ne versent à personne (A20) : il retourne à la banque, aucune pièce n'est créée.
// NOTE 2026-11 : compté sur les versements bruts, avant l'avance de la cour (metNet), qui est une autre caisse.
function metPotRest(s, a, places) {
  const m = s.meta
  m.rest = 0
  if (!m.winAll) return
  let paid = 0
  for (let id = 0; id < a.players.length; id++) if (m.bet[id] > 0) paid += metTierGold(m, id, places, 0)
  m.rest = Math.max(0, m.pot - paid)
}

// Terrain agrandi pour loger l'effectif (A21) : seule une dimension choisie peut être dépassée, une dimension en auto
// suit déjà l'effectif. terSizeWH le signale aussi (s.terGrown, la taille demandée). X tient lieu de × (police du jeu).
// NOTE 2026-11 (décision du propriétaire, « robots qui complètent ») : à 8, la cour est le carré de 11 de côté, seul
// à rendre les huit départs exactement égaux ; elle peut rétrécir, d'où « AJUSTE ». À 3, 5, 6 ou 7 (robots refusés
// au salon), aucune disposition n'est exactement égale : l'Arcade fait tourner les places d'une manche à l'autre,
// le Plateau, joué en une manche, les tire au sort ; l'écran le dit (rien de caché).
// NOTE 2026-11 (A19, rien de caché) : sur une grille trop petite pour ses abris (Plateau 7 × 5 à 3 ou 9 × 7 à 5,
// Arcade 5 × 5), ou quand glace, passages, dalles et barres prennent tout, terBelts ne trouve aucune place et
// l'éteint ; tiré par la surprise, il cède le tirage à un autre terrain (terBuild). L'écran le dit au lieu de laisser
// chercher des tapis absents. s.terAdjusted (terSizeWH) est vrai exactement quand la cour de 8 a été ajustée.
function metGrown(s, a) {
  if (metCoop(s) || !(s.cols > 0) || !(s.rows > 0)) return []
  const n = a.players.length
  const w = Number(a.opt.largeur)
  const h = Number(a.opt.hauteur)
  const say = []
  if (n === 8 && s.terAdjusted === true) {
    say.push('TERRAIN AJUSTE : ' + s.cols + ' X ' + s.rows + ' POUR 8 JOUEURS')
  } else if (Array.isArray(s.terGrown) || (w > 0 && s.cols > w) || (h > 0 && s.rows > h)) {
    say.push('TERRAIN AGRANDI : ' + s.cols + ' X ' + s.rows + ' POUR ' + n + ' JOUEURS')
  }
  if (n !== 2 && n !== 4 && n !== 8) say.push(s.v === 'arcade' ? 'PLACES TOURNANTES' : 'PLACES TIREES AU SORT')
  if (a.opt.tapis === true && !(s.terrain && s.terrain.belts)) say.push('PAS DE PLACE POUR LES TAPIS')
  return say
}

// La LIVRAISON (A19) ne se tire en défi que sur une cour à tapis (s.belt, un sens par case, 0 sans tapis) : sans eux,
// le défi serait impossible à relever.
function metDareBelt(s, name) {
  if (name !== 'LIVRAISON') return true
  const b = s.belt
  if (!b || !(b.length > 0)) return false
  for (let i = 0; i < b.length; i++) if (b[i] > 0) return true
  return false
}

// ===== Robots des quatre modes (module IA) =====
// Plateau : le Monte-Carlo du MATLAB (IA_jouer.m, ../inv-ia.md) sur des tours complets, mêmes poids, rendu meilleur
// (coups légaux, danger exact, butin espéré) ; recherche étalée sur 1,5 s dans s.ai, plan rejoué et revérifié. Temps
// réel : carte de danger en pas, fuite et pose sûres par parcours en largeur. bot (aiInput) lit ce qu'aiThink prépare.

// Tirages par niveau (DESIGN §10). Le MATLAB en tirait 50 à 2 000 (IA-001), mais en jetait la plupart (IA-079) :
// ici chaque tirage est noté, aucun n'est perdu parce qu'un adversaire simulé finit menacé (IA-075).
const AI_SIMS = [0, 40, 100, 250, 600, 1200]
// Réflexion en 1,5 s au plus (« IA 3 », IA-003). Un plafond d'opérations par pas protège I1 (un tirage : 450
// opérations, 0,05 ms) : sur un plateau chargé, les hauts niveaux s'arrêtent à 1,5 s plutôt que de ralentir l'image.
const AI_THINK_STEPS = 90
// Tour repensé (slot.again) : un quart des tirages, 20 au moins, en un tiers des pas.
const AI_RETHINK_MIN_SIMS = 20
const AI_RETHINK_SIMS_DIV = 4
const AI_RETHINK_STEPS_DIV = 3
// Chance de poser quand la politique simulée en a envie (tirages du Plateau).
const AI_PLACE_CHANCE = 0.5
const AI_OPS_STEP = [0, 2000, 3000, 4500, 6000, 7500]
// 250 séquences candidates au plus, comme le tampon du MATLAB (IA-007) ; dès le niveau 2, une séquence n'est
// retenue qu'après 3 visites (IA-098 : une seule partie chanceuse ne doit plus battre une séquence solide).
const AI_TABLE_MAX = 250
const AI_MIN_VISITS = 3
// Une séquence de premier tour est bornée (le MATLAB la laissait grandir et plantait, IA-053, IA-081).
const AI_SEQ_MAX = 12
// Poids de la note, ceux du MATLAB (IA-083 à IA-091).
const AI_W_CRATE = 4
const AI_W_CRATE_LEFT = 6
const AI_W_OPENING = 10
const AI_W_STAT = 8
const AI_W_FUSE = 8
const AI_W_LIFE = 14
const AI_W_DEATH = 20
// Ouverture : trois tours où la caisse vaut plus (IA-084), deux sans double pose (IA-077). NOTE 2026-11 : hors
// ouverture, le coefficient résiduel au hasard du MATLAB (IA-085, zone floue 2) vaut 0, l'intention probable.
const AI_OPENING_ROUNDS = 3
const AI_OPENING_BOMB_ROUNDS = 2
// Espérance d'une caisse ouverte, au tirage C2-073 : bonus 1 à 3 et mèche courte (8) et vie (14) à 39/245 chacun,
// malus 6 à 9 (-8) et -1 vie (-14) à 1/49 chacun, environ 6,4. Le MATLAB tirait le butin (IA-065) : le niveau 1 aussi.
const AI_LOOT_EV = (3 * AI_W_STAT + AI_W_FUSE + AI_W_LIFE) * 39 / 245 - (4 * AI_W_STAT + AI_W_LIFE) / 49
// Dès le niveau 3, la note voit aussi la place : cases sûres atteignables à la fin (le MATLAB n'en voyait aucune,
// IA-082) ; une prime bornée, pour ne pas étouffer les poids d'origine.
const AI_W_ROOM = 1.5
const AI_ROOM_MAX = 4
// Rejeu : un bouton tous les 10 pas (0,17 s : le MATLAB attendait 0,1 s, IA-105, mais un pas s'anime ici en 0,15 s) ;
// une action restée sans effet 20 pas est sautée (boucle ouverte du MATLAB, IA-106 : ici le plan se revérifie).
const AI_PRESS_GAP = 10
const AI_STUCK_STEPS = 20
// Actions d'une séquence : 0 à 3 = DIRS, puis poser, puis finir le tour.
const AI_ACT_BOMB = 4
const AI_ACT_END = 5
const AI_NEVER = 1e9

// ----- Temps réel -----
// Temps de réaction (DESIGN §10 : 450 ms au niveau 1, 90 ms au niveau 5), erreur volontaire, agressivité.
const AI_REACT_MS = [0, 450, 340, 240, 150, 90]
const AI_ERROR = [0, 0.25, 0.15, 0.08, 0.03, 0]
// NOTE 2026-11 : à 0,95 d'agressivité et 30 cases de chasse, le niveau 5 ne battait le 4 que dans 53,4 % des manches
// d'Arcade ; il ne s'en distingue plus que par ses réflexes et son absence d'erreur (58,0 % sur 60 matchs au banc).
const AI_AGGRESSION = [0, 0.2, 0.4, 0.6, 0.8, 0.8]
// Marge de sécurité autour d'une flamme annoncée, en pas ; flammes à la durée du socle.
const AI_MARGIN_STEPS = 10
// Un robot vise un adversaire à cette distance de marche au plus, selon son niveau (au-delà il casse des caisses).
const AI_HUNT_CELLS = [0, 4, 6, 9, 13, 13]
// Tolérance de visée de aiRtSteer : une fraction du pas, jamais moins de AI_STEER_MIN case (sinon il oscille au centre).
const AI_STEER_MIN = 0.04
// Poussée décidée en danger : seulement si la case ne brûle pas avant ce nombre de pas (le temps de pousser, puis fuir).
const AI_PUSH_SAFE_STEPS = 40
const AI_DANGER_PUSH_TOP = 4
const AI_STEER_FRAC = 0.6
// Tolérance d'alignement sur le centre d'une case avant de tourner (le socle aide aux coins à 40 %).
const AI_CENTER_EPS = 0.12
// Amorti (avenant A13) : dès le niveau 4, B arrête un pétard qui arrive dans la fenêtre du module arcade
// (ARC_CATCH_SECONDS) ; le robot appuie 3 pas plus tard, pour qu'un arrondi ne lui fasse pas manquer la fenêtre.
const AI_CATCH_LEVEL = 4
const AI_CATCH_STEPS = Math.round(ARC_CATCH_SECONDS * FPS) - 3

// Niveau 1 à 5 d'un robot, 0 pour un humain (PROTOCOL §17.4 : lu sur a.players au moment voulu).
function aiLevel(a, id) {
  const p = a.players[id]
  if (!p || !p.bot) return 0
  return a.clamp(Math.round(p.level || 3), 1, BOT_LEVELS)
}

// Fiche complétée d'un robot : le socle crée { plan, i, sims, best, think, wait, prev }, le module y ajoute le reste.
function aiSlot(s, a, id) {
  for (let k = s.ai.length; k <= id && k < a.players.length; k++) s.ai.push(gameAiSlot())
  const slot = s.ai[id]
  if (slot.seed === undefined) {
    slot.seed = 1 + Math.floor(a.rand() * 2147483645)
    slot.turn = -1
    slot.seqs = []
    slot.vis = []
    slot.sum = []
    slot.idle = 0
    slot.next = 0
    slot.dir = -1
    slot.tc = -1
    slot.tr = -1
    slot.bomb = false
    slot.push = false
  }
  return slot
}

// Générateur propre à la recherche (Park-Miller), rangé dans la fiche : les milliers de tirages simulés ne
// décalent pas le hasard du jeu, et la partie reste rejouable (A3, piste « aléa reproductible »).
function aiRand(slot) {
  slot.seed = (slot.seed * 48271) % 2147483647
  return slot.seed / 2147483647
}

function aiRandInt(slot, n) {
  return Math.min(n - 1, Math.floor(aiRand(slot) * n))
}

// ----- Plateau : simulation d'un futur (copie compacte, IA-006) -----
// it[i] vaut -1 pour une caisse ouverte pendant la simulation dont le butin est pris à son espérance (AI_LOOT_EV).
function aiSimCopy(s) {
  const P = []
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    P.push({ c: p.c, r: p.r, al: p.alive && !p.ghost, lv: p.lives, cap: p.cap, st: p.stock, rg: p.range,
      mv: p.moves, ml: p.movesLeft, fu: p.fuse, ev: 0 })
  }
  const B = []
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    B.push({ c: b.c, r: b.r, o: b.owner, rg: b.range, f: b.lit >= 0 ? 0 : b.fuse, pc: b.pierce })
  }
  let crates = 0
  for (let i = 0; i < s.grid.length; i++) if (s.grid[i] === CELL_CRATE) crates++
  return { g: s.grid.slice(), it: s.items.slice(), b: B, P: P, n: s.n, dl: s.deadline, ws: aiWarned(s), wk: 0,
    crates: crates, last: s.lastCrate, broke: 0, ops: 0 }
}

function aiSimBombAt(m, c, r) {
  for (let k = 0; k < m.b.length; k++) if (m.b[k].c === c && m.b[k].r === r) return k
  return -1
}

// Case où un pétardier simulé peut entrer (terFree sur la copie).
function aiSimFree(s, m, c, r) {
  if (!terIn(s, c, r) || m.g[terIdx(s, c, r)] !== CELL_FLOOR || aiSimBombAt(m, c, r) >= 0) return false
  for (let k = 0; k < m.P.length; k++) if (m.P[k].al && m.P[k].c === c && m.P[k].r === r) return false
  return true
}

// Souffle exact (rulBlast sur la copie) : piliers et pierres arrêtent, caisse touchée arrête sauf perçant (IA-058,
// IA-060). Les indices touchés sont ajoutés à `out`.
function aiSimBlast(s, m, b, out) {
  out.push(terIdx(s, b.c, b.r))
  for (let d = 0; d < DIRS.length; d++) {
    for (let k = 1; k <= b.rg; k++) {
      const c = b.c + DIRS[d][0] * k
      const r = b.r + DIRS[d][1] * k
      if (!terIn(s, c, r)) break
      const i = terIdx(s, c, r)
      const cell = m.g[i]
      if (cell === CELL_PILLAR || cell === CELL_STONE) break
      out.push(i)
      if (cell === CELL_CRATE && !b.pc) break
    }
  }
  m.ops += 1 + 4 * b.rg
}

// Tirage du butin, celui du socle (rulDrawItem, C2-073) sur le générateur de la recherche : niveau 1 seulement.
function aiSimDraw(slot) {
  const first = 1 + aiRandInt(slot, DRAW_SIDES)
  if (first <= DRAW_GOOD) return first
  const second = 1 + aiRandInt(slot, DRAW_SIDES)
  if (second <= DRAW_BAD_ROWS) return first === DRAW_GOOD + 1 ? IT_BOMB_DOWN + second - 1 : IT_LONG + second - 1
  if (second <= DRAW_REROLL_MAX) return 1 + aiRandInt(slot, DRAW_GOOD)
  return IT_NONE
}

// Ramassage simulé, effets du Plateau (rulApplyTurns). NOTE 2026-11 : le MATLAB lisait l'état réel pour les
// objets 3, 8, 10 et 12 (IA-033 à IA-035) ; ici tout se lit sur la copie.
function aiSimPick(s, m, q) {
  const i = terIdx(s, q.c, q.r)
  const it = m.it[i]
  if (it === IT_NONE) return
  m.it[i] = IT_NONE
  if (it < 0) q.ev += AI_LOOT_EV
  else if (it === IT_BOMB) { q.cap += 1; q.st += 1 }
  else if (it === IT_RANGE) q.rg += 1
  else if (it === IT_MOVE) { q.mv += 1; q.ml += 1 }
  else if (it === IT_SHORT) q.fu = Math.max(0, q.fu - 1)
  else if (it === IT_LIFE) q.lv += 1
  else if (it === IT_BOMB_DOWN) { if (q.cap > 1) { q.cap -= 1; q.st -= 1 } }
  else if (it === IT_RANGE_DOWN) q.rg = Math.max(1, q.rg - 1)
  else if (it === IT_MOVE_DOWN) { if (q.mv > 1) { q.mv -= 1; q.ml = Math.max(0, q.ml - 1) } }
  else if (it === IT_LONG) q.fu += 1
  else if (it === IT_LIFE_DOWN) q.lv = Math.max(1, q.lv - 1)
  else if (it === IT_DEATH && m.dl > m.n) m.dl = Math.max(m.n, m.dl - DEATH_TURNS)
}

// Pas simulé dans la direction d, glissade et passage compris (IA-039, IA-040), ramassage à chaque case. Les dalles
// ne lâchent rien en simulation (NOTE 2026-11 : le MATLAB testait la dalle réelle, IA-042, à chaque pas ou jamais).
function aiSimStep(s, m, q, d) {
  const guard = s.cols + s.rows
  for (let k = 0; k < guard; k++) {
    const c = q.c + DIRS[d][0]
    const r = q.r + DIRS[d][1]
    if (!aiSimFree(s, m, c, r)) break
    q.c = c
    q.r = r
    aiSimPick(s, m, q)
    if (s.floor[terIdx(s, c, r)] === FLOOR_PASSAGE) {
      const o = terPortalExit(s, c, r)
      if (o >= 0 && aiSimFree(s, m, o % s.cols, (o - (o % s.cols)) / s.cols)) {
        q.c = o % s.cols
        q.r = (o - q.c) / s.cols
        aiSimPick(s, m, q)
      }
      break
    }
    if (!terIce(s, q.c, q.r)) break
  }
  m.ops += 2
}

// Fin d'un tour simulé (DESIGN §5) : vagues des pétards à 0, chaînes et barres comprises (IA-055 à IA-068), mèches
// -1 (IA-070), pierre si l'échéance est passée (IA-071). `bars` : cases de l'anneau (rulBarCells).
function aiSimEndTurn(s, m, slot, lvl, bars) {
  for (let wave = 0; wave < WAVE_GUARD; wave++) {
    const going = []
    const staying = []
    for (let k = 0; k < m.b.length; k++) (m.b[k].f <= 0 ? going : staying).push(m.b[k])
    if (going.length === 0) break
    m.b = staying
    const cells = []
    for (let k = 0; k < going.length; k++) {
      const b = going[k]
      if (b.o >= 0 && m.P[b.o]) m.P[b.o].st += 1
      cells.length = 0
      aiSimBlast(s, m, b, cells)
      let ring = false
      for (let j = 0; j < cells.length; j++) {
        if (s.floor[cells[j]] === FLOOR_BAR) ring = true
      }
      if (ring) for (let j = 0; j < bars.length; j++) cells.push(bars[j])
      // Un pétard ne compte qu'une fois par case, mais deux pétards font deux coups (IA-067).
      aiSimMark(m, cells, k)
    }
    aiSimApply(s, m, slot, lvl)
  }
  for (let k = 0; k < m.b.length; k++) m.b[k].f = Math.max(0, m.b[k].f - 1)
  if (m.n >= m.dl) aiSimStone(s, m)
  aiSimBeltTurn(s, m)
  m.n += 1
}

// Compte des coups par case pour la vague en cours : m.hit[i] = nombre de pétards distincts qui la touchent.
function aiSimMark(m, cells, k) {
  if (!m.hit || m.hit.length !== m.g.length) { m.hit = new Array(m.g.length).fill(0); m.stamp = new Array(m.g.length).fill(-1) }
  for (let j = 0; j < cells.length; j++) {
    const i = cells[j]
    if (m.stamp[i] === k) continue
    m.stamp[i] = k
    m.hit[i] += 1
  }
}

// Effets d'une vague sur la copie : caisses ouvertes (butin espéré, ou tiré au niveau 1), objets brûlés, vies,
// pétards touchés qui partiront à la vague suivante (IA-066 à IA-068).
function aiSimApply(s, m, slot, lvl) {
  for (let i = 0; i < m.g.length; i++) {
    const h = m.hit[i]
    if (h === 0) continue
    m.hit[i] = 0
    m.stamp[i] = -1
    if (m.g[i] === CELL_CRATE) {
      m.g[i] = CELL_FLOOR
      m.it[i] = lvl === 1 ? aiSimDraw(slot) : -1
      m.broke += 1
      m.crates -= 1
    } else if (m.it[i] !== IT_NONE) m.it[i] = IT_NONE
    const c = i % s.cols
    const r = (i - c) / s.cols
    for (let id = 0; id < m.P.length; id++) {
      const q = m.P[id]
      if (!q.al || q.far || q.c !== c || q.r !== r) continue
      q.lv -= h
      if (q.lv <= 0) { q.lv = 0; q.al = false }
    }
    const bi = aiSimBombAt(m, c, r)
    if (bi >= 0) m.b[bi].f = 0
  }
  // Plus aucune caisse : l'échéance des pierres se rapproche une fois (rulCratesGone).
  if (m.crates === 0 && !m.last) {
    m.last = true
    m.dl = Math.min(m.dl, m.n + 1 + STONE_LAST_CRATE)
  }
  m.ops += m.g.length
}

// Pierre simulée (rulStone sur la copie) : elle écrase pétardier, caisse, objet et pétard.
// NOTE 2026-11 : elles tombent, dans l'ordre du socle, sur les seules cases ombrées à l'écran (m.ws, lues par
// aiSimCopy) ; au-delà, la simulation n'en sait pas plus qu'un joueur (A1, A2).
function aiSimStone(s, m) {
  for (; m.wk < m.ws.length; m.wk++) {
    const i = m.ws[m.wk].i
    if (m.g[i] === CELL_PILLAR || m.g[i] === CELL_STONE) continue
    m.wk += 1
    const c = i % s.cols
    const r = (i - c) / s.cols
    for (let id = 0; id < m.P.length; id++) {
      const q = m.P[id]
      if (q.al && q.c === c && q.r === r) { q.lv = 0; q.al = false }
    }
    const bi = aiSimBombAt(m, c, r)
    if (bi >= 0) m.b.splice(bi, 1)
    if (m.g[i] === CELL_CRATE) m.crates -= 1
    m.it[i] = IT_NONE
    m.g[i] = CELL_STONE
    return
  }
}

// Carte de danger exacte en fins de tour : out[i] = rang de la fin de tour où une flamme atteint la case (1 = celle
// en cours), AI_NEVER sinon. NOTE 2026-11 : le MATLAB ignorait obstacles, chaînes, barres (IA-019, IA-020, IA-062).
// Case où le pétard b explose dans t fins de tour : le tapis le porte au tour de table (m.bt, puis toutes les
// aiSimAlive fins de tour), comme aiSimBeltTurn. NOTE 2026-11 : sans elle, la carte de danger lisait chaque souffle
// depuis la case actuelle, et le 4 ne battait plus le 3 au Plateau avec tapis (50 % des parties, 62,5 % ainsi).
function aiSimBeltAt(s, m, b, t) {
  let i = terIdx(s, b.c, b.r)
  if (!m.bo || m.bo.length === 0 || !(m.bt >= 1)) return i
  const moves = t >= m.bt ? 1 + Math.floor((t - m.bt) / Math.max(1, aiSimAlive(m))) : 0
  for (let k = 0; k < moves; k++) {
    const j = rulBeltNext(s, i)
    if (j < 0 || m.g[j] !== CELL_FLOOR || m.bm[j] > 0) break
    i = j
  }
  return i
}

function aiSimDanger(s, m, bars, out) {
  for (let i = 0; i < out.length; i++) out[i] = AI_NEVER
  const B = m.b
  if (B.length === 0) return out
  // Pétard de chaque case (indice + 1), mèche effective, fait/à faire : sans recherche, la carte sert à chaque tour
  // simulé. Du plus tôt au plus tard ; un pétard touché par un souffle prend son instant, les barres embrasent l'anneau.
  if (!m.bm) m.bm = new Array(m.g.length).fill(0)
  const eff = []
  for (let k = 0; k < B.length; k++) { m.bm[terIdx(s, B[k].c, B[k].r)] = k + 1; eff.push(B[k].f) }
  const done = new Array(B.length).fill(false)
  for (let round = 0; round < B.length; round++) {
    let k = -1
    for (let j = 0; j < B.length; j++) if (!done[j] && (k < 0 || eff[j] < eff[k])) k = j
    done[k] = true
    const t = eff[k]
    const b = B[k]
    const at = aiSimBeltAt(s, m, b, t)
    const bc = at % s.cols
    const br = (at - bc) / s.cols
    let ring = aiDangerCell(s, m, out, eff, at, t)
    for (let d = 0; d < DIRS.length; d++) {
      for (let r = 1; r <= b.rg; r++) {
        const c = bc + DIRS[d][0] * r
        const rr = br + DIRS[d][1] * r
        if (!terIn(s, c, rr)) break
        const i = terIdx(s, c, rr)
        const cell = m.g[i]
        if (cell === CELL_PILLAR || cell === CELL_STONE) break
        if (aiDangerCell(s, m, out, eff, i, t)) ring = true
        if (cell === CELL_CRATE && !b.pc) break
      }
    }
    if (ring) for (let j = 0; j < bars.length; j++) aiDangerCell(s, m, out, eff, bars[j], t)
    m.ops += 2 + 2 * b.rg + B.length
  }
  for (let k = 0; k < B.length; k++) m.bm[terIdx(s, B[k].c, B[k].r)] = 0
  return out
}

// Une case touchée à la fin de tour t (rang t + 1) ; le pétard qui s'y trouve partira au plus tard avec elle. Rend
// true si la case est une barre (l'anneau s'embrase).
function aiDangerCell(s, m, out, eff, i, t) {
  if (out[i] > t + 1) out[i] = t + 1
  const k = m.bm[i] - 1
  if (k >= 0 && eff[k] > t) eff[k] = t
  return s.floor[i] === FLOOR_BAR
}

// Filtre naïf d'origine (IA-019 à IA-021, IA-114), gardé au niveau 1 pour qu'il reste battable : la case est dans
// la croix d'un pétard (sans obstacle) dont la mèche est plus courte que le nombre de pétardiers en jeu.
function aiNaiveThreat(m, c, r, alive) {
  for (let k = 0; k < m.b.length; k++) {
    const b = m.b[k]
    if (b.f >= alive) continue
    if ((b.c === c && Math.abs(b.r - r) <= b.rg) || (b.r === r && Math.abs(b.c - c) <= b.rg)) return true
  }
  return false
}

// Pétardiers simulés encore en jeu.
function aiSimAlive(m) {
  let n = 0
  for (let k = 0; k < m.P.length; k++) if (m.P[k].al) n++
  return n
}

// Arrivée d'un pas depuis (c, r) dans la direction d, glissade et passage compris (comme aiSimStep, sans ramasser),
// -1 si la première case est prise. NOTE 2026-11 : la fuite comptait une case sur la glace, droit dans une croix.
function aiSimLand(s, m, c, r, d) {
  let cc = c
  let rr = r
  const guard = s.cols + s.rows
  for (let k = 0; k < guard; k++) {
    const nc = cc + DIRS[d][0]
    const nr = rr + DIRS[d][1]
    if (!aiSimFree(s, m, nc, nr)) break
    cc = nc
    rr = nr
    if (s.floor[terIdx(s, cc, rr)] === FLOOR_PASSAGE) {
      const o = terPortalExit(s, cc, rr)
      if (o >= 0 && aiSimFree(s, m, o % s.cols, (o - (o % s.cols)) / s.cols)) return o
      break
    }
    if (!terIce(s, cc, rr)) break
  }
  return cc === c && rr === r ? -1 : terIdx(s, cc, rr)
}

// Chemin le plus court (au plus `limit` pas) vers une case que le danger n'atteint pas avant le prochain tour de q :
// liste de directions, vide si q y est déjà, null si aucune. Parcours en largeur borné par la grille.
function aiSimFleePath(s, m, q, danger, alive, limit) {
  const start = terIdx(s, q.c, q.r)
  if (danger[start] > alive) return []
  const total = s.cols * s.rows
  // Tampons du parcours, gardés dans la copie : un tirage en fait plusieurs, sans rien allouer de plus.
  if (!m.bq) { m.bf = new Array(total); m.bd = new Array(total); m.bh = new Array(total); m.bq = [] }
  const from = m.bf
  const dirOf = m.bd
  const depth = m.bh
  for (let i = 0; i < total; i++) depth[i] = -1
  const queue = m.bq
  queue.length = 0
  queue.push(start)
  depth[start] = 0
  for (let head = 0; head < queue.length && head < total; head++) {
    const i = queue[head]
    const c = i % s.cols
    const r = (i - c) / s.cols
    if (depth[i] >= limit) continue
    for (let d = 0; d < DIRS.length; d++) {
      const j = aiSimLand(s, m, c, r, d)
      if (j < 0 || depth[j] >= 0) continue
      depth[j] = depth[i] + 1
      from[j] = i
      dirOf[j] = d
      if (danger[j] > alive) {
        const path = []
        let k = j
        for (let guard = 0; guard < total && k !== start; guard++) {
          path.unshift(dirOf[k])
          k = from[k]
        }
        m.ops += head * 4
        return path
      }
      queue.push(j)
    }
  }
  m.ops += queue.length * 4
  return null
}

function aiSimDangerHere(s, m, q, bars) {
  if (!m.dg) m.dg = new Array(m.g.length)
  return aiSimDanger(s, m, bars, m.dg)[terIdx(s, q.c, q.r)]
}

// Pose simulée sur la case de q (IA-045, IA-046) : portée et mèche du poseur, perçant de la partie.
function aiSimPlace(s, m, q, id) {
  if (q.st < 1 || aiSimBombAt(m, q.c, q.r) >= 0 || m.b.length >= MAX_BOMBS) return false
  m.b.push({ c: q.c, r: q.r, o: id, rg: q.rg, f: q.fu, pc: s.terrain.pierce })
  q.st -= 1
  return true
}

// Tour tiré parmi les coups LÉGAUX (NOTE 2026-11 : le MATLAB tirait 6 boutons, IA-013 à IA-015). Finir menacé est
// retiré : jeté au niveau 1 (IA-017, IA-025), danger exact au 2, fuite dès le 3. `seq` : premier tour (IA-028) ; false
// si jeté.
function aiSimRandomTurn(s, m, slot, id, lvl, first, seq, bars) {
  const q = m.P[id]
  if (!first) q.ml = q.mv
  const alive = aiSimAlive(m)
  const opts = []
  for (let k = 0; k < AI_SEQ_MAX; k++) {
    opts.length = 0
    if (q.ml > 0) for (let d = 0; d < DIRS.length; d++) if (aiSimFree(s, m, q.c + DIRS[d][0], q.r + DIRS[d][1])) opts.push(d)
    if (q.st >= 1 && aiSimBombAt(m, q.c, q.r) < 0) opts.push(AI_ACT_BOMB)
    opts.push(AI_ACT_END)
    let act = opts[aiRandInt(slot, opts.length)]
    const tries = lvl === 1 ? 1 : 2
    for (let t = 0; t < tries && act === AI_ACT_END && opts.length > 1; t++) {
      const bad = lvl === 1 ? aiNaiveThreat(m, q.c, q.r, alive) : aiSimDangerHere(s, m, q, bars) <= alive
      if (!bad) break
      // NOTE 2026-11 : sans fuite, le niveau 2 tirait au hasard comme le 1 et ne le battait pas (50,5 % sur 200
      // parties au Plateau) ; avec elle, 64,0 %, et le niveau 3 bat encore le 2 (66,7 %).
      if (lvl >= 2) {
        const path = aiSimFleePath(s, m, q, m.dg, alive, q.ml)
        if (path && path.length > 0) { act = path[0]; break }
      }
      act = opts[aiRandInt(slot, opts.length)]
    }
    if (act === AI_ACT_END && lvl === 1 && first && aiNaiveThreat(m, q.c, q.r, alive)) return false
    if (act === AI_ACT_END) break
    if (act === AI_ACT_BOMB) aiSimPlace(s, m, q, id)
    else { aiSimStep(s, m, q, act); q.ml -= 1 }
    if (seq) seq.push(act)
  }
  if (seq) seq.push(AI_ACT_END)
  return true
}

// Tour d'un adversaire simulé, ou des tours suivants du robot. Niveau 1 : au hasard (IA-009). Au-dessus, politique
// prudente : fuir si menacé, sinon poser contre une caisse ou la cible avec une issue, puis quelques pas hors des croix.
function aiSimPolicyTurn(s, m, slot, id, lvl, bars, target) {
  const q = m.P[id]
  if (lvl === 1) return aiSimRandomTurn(s, m, slot, id, lvl, false, null, bars)
  q.ml = q.mv
  const alive = aiSimAlive(m)
  if (aiSimDangerHere(s, m, q, bars) <= alive) {
    const path = aiSimFleePath(s, m, q, m.dg, alive, q.ml)
    if (path) for (let k = 0; k < path.length; k++) { aiSimStep(s, m, q, path[k]); q.ml -= 1 }
    return true
  }
  const t = target >= 0 && target !== id ? m.P[target] : null
  let wants = false
  for (let d = 0; d < DIRS.length && !wants; d++) {
    const c = q.c + DIRS[d][0]
    const r = q.r + DIRS[d][1]
    if (terIn(s, c, r) && m.g[terIdx(s, c, r)] === CELL_CRATE) wants = true
  }
  if (t && t.al && ((t.c === q.c && Math.abs(t.r - q.r) <= q.rg) || (t.r === q.r && Math.abs(t.c - q.c) <= q.rg))) wants = true
  if (wants && aiRand(slot) < AI_PLACE_CHANCE && aiSimPlace(s, m, q, id)) {
    aiSimDangerHere(s, m, q, bars)
    const path = aiSimFleePath(s, m, q, m.dg, alive, q.ml)
    if (!path) { m.b.pop(); q.st += 1 }
    else for (let k = 0; k < path.length; k++) { aiSimStep(s, m, q, path[k]); q.ml -= 1 }
    if (path) return true
  }
  const steps = aiRandInt(slot, q.ml + 1)
  const opts = []
  for (let k = 0; k < steps; k++) {
    opts.length = 0
    for (let d = 0; d < DIRS.length; d++) {
      const j = aiSimLand(s, m, q.c, q.r, d)
      if (j >= 0 && m.dg[j] > alive) opts.push(d)
    }
    if (opts.length === 0) break
    aiSimStep(s, m, q, opts[aiRandInt(slot, opts.length)])
    q.ml -= 1
  }
  return true
}

// Un tirage : premier tour du robot au hasard, puis tours suivants jusqu'à mèche + 1 (IA-009, IA-047), dans l'ordre
// des id du SDK (NOTE 2026-11 : le MATLAB gardait l'ordre croissant, IA-107). La note, ou null si la séquence est
// jetée ; dès le niveau 4, les adversaires simulés visent le robot.
function aiSimulate(s, a, slot, id, lvl, bars, seq) {
  const m = aiSimCopy(s)
  aiSimBeltInit(s, a, slot, m)
  const me = m.P[id]
  for (let k = 0; k < m.P.length; k++) m.P[k].far = k !== id && !aiSimNear(m.P[k], me)
  const horizon = a.clamp(s.pl[id].fuse + 1, 1, START_FUSE_TURNS + 4)
  const target = lvl >= 4 ? id : -1
  let j = id
  for (let ts = 0; ts < horizon; ts++) {
    if (ts === 0) {
      if (!aiSimRandomTurn(s, m, slot, id, lvl, true, seq, bars)) return null
      // Ouverture (IA-077) : pas deux poses dans un même tour pendant les deux premiers tours de table.
      let poses = 0
      for (let k = 0; k < seq.length; k++) if (seq[k] === AI_ACT_BOMB) poses++
      if (poses >= 2 && s.n <= a.players.length * AI_OPENING_BOMB_ROUNDS) return null
    } else if (m.P[j].al && !m.P[j].far) aiSimPolicyTurn(s, m, slot, j, lvl, bars, j === id ? -1 : target)
    aiSimEndTurn(s, m, slot, lvl, bars)
    if (!me.al) break
    for (let k = 1; k <= m.P.length; k++) {
      const nj = (j + plaDir(a) * k + m.P.length) % m.P.length
      if (m.P[nj].al) { j = nj; break }
    }
  }
  slot.ops += m.ops
  return aiScore(s, a, m, id, lvl, bars)
}

// Un adversaire loin du robot (plus que leurs pas et la portée du robot) n'est pas simulé (« far ») : il ne bouge
// ni ne prend de coup, pour que ses ennuis ne paraissent pas l'oeuvre du robot ; ses pétards partent. Gain de temps.
function aiSimNear(q, me) {
  return Math.abs(q.c - me.c) + Math.abs(q.r - me.r) <= q.mv + me.ml + me.rg + 2
}

// ----- Sens du tour et tapis roulants (avenant A19, A22) : lus comme un joueur les voit -----
const AI_DELIVER_LEVEL = 4

// Sens du tapis de la case i en indice de DIRS (BELT_TO_DIR), -1 hors tapis ; les pétards portés avancent d'une case
// toutes les BELT_BEAT pas, au battement de rulBeltBeat.
function aiBeltD(s, i) {
  const v = s.belt ? s.belt[i] : 0
  return v >= 1 && v <= 4 ? BELT_TO_DIR[v] : -1
}

// Un pas qui remonte un tapis est lent (A19) : le parcours ne le compte pas, sinon la fuite arriverait en retard.
function aiBeltAgainst(s, j, d) {
  const b = aiBeltD(s, j)
  return b >= 0 && b === (d ^ 1)
}

// Course d'un objet immobile posé en i, n avances au plus, i compris : arrêt en bout de segment ou devant une
// caisse, un pilier, une pierre ou un pétard. Les joueurs bougent : ignorés, la prévision reste prudente.
function aiBeltPath(s, i, n) {
  const out = [i]
  for (let k = 0; k < n && k < s.cols + s.rows; k++) {
    const j = rulBeltNext(s, out[out.length - 1])
    if (j < 0 || s.grid[j] !== CELL_FLOOR || rulBombAt(s, j % s.cols, (j - (j % s.cols)) / s.cols) >= 0) break
    out.push(j)
  }
  return out
}

// Temps réel : souffles d'un pétard immobile porté par un tapis, à chaque case de sa course avant sa mèche (en pas),
// ajoutés à cells ; un joueur peut l'arrêter en route, d'où toutes les cases. Rend la dernière.
function aiBeltBlasts(s, b, fuse, cells) {
  // Battement commun de rulBeltBeat, avant la mèche dans le même pas : floor(mèche / battement) manquait une avance
  // selon la phase de s.n (870 cas sur 1 800).
  const path = aiBeltPath(s, terIdx(s, b.c, b.r), Math.floor((s.n % BELT_BEAT + fuse) / BELT_BEAT))
  for (let k = 1; k < path.length; k++) {
    const c = path[k] % s.cols
    const list = rulBlast(s, { c: c, r: (path[k] - c) / s.cols, range: b.range, pierce: s.terrain.pierce })
    for (let j = 0; j < list.length; j++) cells.push(list[j][0])
  }
  return path[path.length - 1]
}

// Une case de tapis n'est un abri que si toute la course qui en part l'est aussi : jamais attendre en bout de tapis
// face à une explosion.
function aiBeltRest(s, D, i) {
  if (aiBeltD(s, i) < 0) return true
  const path = aiBeltPath(s, i, s.cols + s.rows)
  for (let k = 1; k < path.length; k++) if (D.start[path[k]] !== AI_NEVER) return false
  return true
}

// LIVRAISON (A10, technique 19), niveaux 4 et 5 : un pétard du robot posé en (c, r), porté au bout de sa course,
// prendrait une cible.
function aiBeltDeliver(s, id, c, r, targets) {
  const p = s.pl[id]
  if (aiBeltD(s, terIdx(s, c, r)) < 0) return false
  const cells = []
  const e = aiBeltBlasts(s, { c: c, r: r, range: p.range }, p.fuse, cells)
  const ec = e % s.cols
  const list = e === terIdx(s, c, r) ? [] : rulBlast(s, { c: ec, r: (e - ec) / s.cols, range: p.range, pierce: s.terrain.pierce })
  for (let k = 0; k < list.length; k++) if (targets.indexOf(list[k][0]) >= 0) return true
  return false
}

// Plateau : cases de tapis du bout de chaque segment vers son début, pour qu'une file avance d'un bloc. Rangées dans
// la fiche à chaque tour (la pose ne change pas pendant un tour), m.bt = fins de tour avant l'avance (pastilles).
function aiSimBeltInit(s, a, slot, m) {
  if (slot.boT !== a.turn.number) {
    const left = []
    slot.bo = []
    for (let i = 0; s.belt && i < s.belt.length; i++) {
      if (aiBeltD(s, i) < 0) continue
      let k = 0
      for (let j = rulBeltNext(s, i); j >= 0 && k < s.cols + s.rows; j = rulBeltNext(s, j)) k++
      left[i] = k
      slot.bo.push(i)
    }
    slot.bo.sort(function (x, y) { return left[x] - left[y] })
    slot.boT = a.turn.number
  }
  m.bo = slot.bo
  m.bt = typeof s.plaBeltIn === 'number' ? s.plaBeltIn : aiSimAlive(m)
}

// Fin d'un tour simulé : au tour de table, pétards, pétardiers et butin passent à la case suivante du segment si
// elle est libre (aiSimFree : ni caisse, ni pilier, ni pierre, ni pétard, ni joueur). Le robot voit ainsi où un
// pétard et lui-même seront portés, et la LIVRAISON entre dans la note comme tout coup qui prend une vie.
function aiSimBeltTurn(s, m) {
  if (!m.bo || m.bo.length === 0 || --m.bt > 0) return
  m.bt = Math.max(1, aiSimAlive(m))
  for (let k = 0; k < m.bo.length; k++) {
    const i = m.bo[k]
    const j = rulBeltNext(s, i)
    if (j < 0) continue
    const jc = j % s.cols
    const jr = (j - jc) / s.cols
    const ic = i % s.cols
    const ir = (i - ic) / s.cols
    // Même ordre que rulBeltStep : le pétard d'abord (case libre et sans objet), puis le pétardier si la case l'est
    // encore (le pétard qui vient d'y entrer l'arrête), puis le butin.
    const bi = aiSimBombAt(m, ic, ir)
    if (bi >= 0 && aiSimFree(s, m, jc, jr) && m.it[j] === IT_NONE) { m.b[bi].c = jc; m.b[bi].r = jr }
    for (let id = 0; id < m.P.length; id++) {
      const q = m.P[id]
      if (q.al && q.c === ic && q.r === ir && aiSimFree(s, m, jc, jr)) { q.c = jc; q.r = jr; aiSimPick(s, m, q) }
    }
    if (m.it[i] !== IT_NONE && m.it[j] === IT_NONE && aiSimFree(s, m, jc, jr)) { m.it[j] = m.it[i]; m.it[i] = IT_NONE }
  }
  m.ops += m.bo.length
}

// Note d'un futur (IA-082 à IA-091), mêmes poids que le MATLAB ; en plus, le butin espéré et, dès le niveau 3, la place.
function aiScore(s, a, m, id, lvl, bars) {
  const p = s.pl[id]
  const me = m.P[id]
  let note = 0
  if (s.crates0 > 0) {
    const coef = s.n <= a.players.length * AI_OPENING_ROUNDS ? AI_W_OPENING : 0
    note += m.broke * (AI_W_CRATE + (Math.max(0, m.crates) / s.crates0) * (AI_W_CRATE_LEFT + coef))
  }
  note += AI_W_STAT * ((me.cap + me.rg + me.mv) - (p.cap + p.range + p.moves))
  note += AI_W_FUSE * (p.fuse - me.fu)
  let foes = 0
  for (let k = 0; k < m.P.length; k++) if (k !== id && s.pl[k].alive && !s.pl[k].ghost) foes += s.pl[k].lives - m.P[k].lv
  note += AI_W_LIFE * foes
  note -= AI_W_LIFE * (p.lives - me.lv)
  if (!me.al) return note - AI_W_DEATH
  note += me.ev
  if (lvl >= 3) {
    const alive = aiSimAlive(m)
    const danger = aiSimDanger(s, m, bars, m.dg || new Array(m.g.length))
    let room = danger[terIdx(s, me.c, me.r)] > alive ? 1 : 0
    for (let d = 0; d < DIRS.length; d++) {
      const c = me.c + DIRS[d][0]
      const r = me.r + DIRS[d][1]
      if (aiSimFree(s, m, c, r) && danger[terIdx(s, c, r)] > alive) room++
    }
    note += AI_W_ROOM * Math.min(room, AI_ROOM_MAX)
    // NOTE 2026-11 : le niveau 5 coupe aussi les issues des adversaires (DESIGN §10) ; avant, doubler ses tirages ne
    // donnait rien (le Monte-Carlo sature) et il ne battait pas le 4 (47,7 % sur 199 parties ; 61,3 % après).
    if (lvl >= 5) {
      for (let k = 0; k < m.P.length; k++) {
        const f = m.P[k]
        if (k === id || !f.al || f.far) continue
        let fr = danger[terIdx(s, f.c, f.r)] > alive ? 1 : 0
        for (let d = 0; d < DIRS.length; d++) {
          const c = f.c + DIRS[d][0]
          const r = f.r + DIRS[d][1]
          if (aiSimFree(s, m, c, r) && danger[terIdx(s, c, r)] > alive) fr++
        }
        note -= AI_W_ROOM * Math.min(fr, AI_ROOM_MAX)
      }
    }
  }
  return note
}

// Range une séquence notée dans la table (IA-078) : même séquence = une visite de plus ; table pleine, la nouvelle
// est perdue (IA-080), mais les connues continuent de s'affiner.
function aiRecord(slot, seq, note) {
  const key = seq.join('')
  const k = slot.seqs.indexOf(key)
  if (k >= 0) { slot.vis[k] += 1; slot.sum[k] += note; return }
  if (slot.seqs.length >= AI_TABLE_MAX) return
  slot.seqs.push(key)
  slot.vis.push(1)
  slot.sum.push(note)
}

// Séquence gagnante : meilleure moyenne (IA-096). Niveau 1, fidèle : la dernière des ex aequo, sans seuil (IA-097,
// IA-098) ; au-dessus, AI_MIN_VISITS visites au moins (ou le maximum atteint), la plus visitée départage. Indice, ou -1.
function aiChoose(slot, lvl) {
  let most = 0
  for (let k = 0; k < slot.vis.length; k++) most = Math.max(most, slot.vis[k])
  const need = lvl === 1 ? 1 : Math.min(AI_MIN_VISITS, most)
  let best = -1
  let bestMean = -AI_NEVER
  for (let k = 0; k < slot.seqs.length; k++) {
    if (slot.vis[k] < need) continue
    const mean = slot.sum[k] / slot.vis[k]
    const better = lvl === 1 ? mean >= bestMean : mean > bestMean || (mean === bestMean && slot.vis[k] > slot.vis[best])
    if (better) { best = k; bestMean = mean }
  }
  return best
}

// Repli sans séquence retenue (IA-100). NOTE 2026-11 : le MATLAB marchait au hasard sur l'état périmé (IA-101) ;
// ici, fuite sur l'état réel si la case est menacée, puis fin du tour.
function aiFallback(s, a, id, bars) {
  const m = aiSimCopy(s)
  const q = m.P[id]
  const plan = []
  if (aiSimDangerHere(s, m, q, bars) <= aiSimAlive(m)) {
    const path = aiSimFleePath(s, m, q, m.dg, aiSimAlive(m), q.ml)
    if (path) for (let k = 0; k < path.length && k < AI_SEQ_MAX; k++) plan.push(path[k])
  }
  plan.push(AI_ACT_END)
  return plan
}

// Réflexion du robot dont c'est le tour : quelques tirages par pas, bornés par un quota (1,5 s en tout) et par un
// plafond d'opérations (I1) ; s.ai[id].think dit l'avancée (0 < think ≤ 1) pour la barre « IA n » du dessin.
function aiPlateauThink(s, a, id, lvl, bars) {
  const slot = aiSlot(s, a, id)
  // Un tour repensé (aiPlateauCheck) n'a plus qu'un quart du budget et un tiers du temps.
  const budget = slot.again ? Math.max(AI_RETHINK_MIN_SIMS, Math.round(AI_SIMS[lvl] / AI_RETHINK_SIMS_DIV)) : AI_SIMS[lvl]
  const steps = slot.again ? Math.round(AI_THINK_STEPS / AI_RETHINK_STEPS_DIV) : AI_THINK_STEPS
  const quota = Math.ceil(budget / AI_THINK_STEPS)
  slot.ops = 0
  slot.steps = (slot.steps || 0) + 1
  for (let k = 0; k < quota && slot.sims < budget && slot.ops < AI_OPS_STEP[lvl]; k++) {
    const seq = []
    const note = aiSimulate(s, a, slot, id, lvl, bars, seq)
    slot.sims += 1
    if (note !== null && seq.length > 0) aiRecord(slot, seq, note)
  }
  slot.think = a.clamp(Math.max(slot.sims / budget, slot.steps / steps), 0.01, 1)
  if (slot.sims < budget && slot.steps < steps) return
  slot.best = aiChoose(slot, lvl)
  slot.plan = slot.best >= 0 ? slot.seqs[slot.best].split('').map(Number) : aiFallback(s, a, id, bars)
  slot.seqs = []
  slot.vis = []
  slot.sum = []
  slot.i = 0
  slot.think = 0
  slot.wait = AI_PRESS_GAP
  slot.prev = null
  slot.idle = 0
}

// Rejeu pas à pas : une action est faite quand l'état réel a bougé, sautée au bout de AI_STUCK_STEPS ; un pas vers une
// case occupée ou menacée (dès le niveau 2) est sauté, et finir menacé devient une fuite (IA-106).
function aiPlateauTrack(s, a, id, lvl, bars) {
  const slot = aiSlot(s, a, id)
  const p = s.pl[id]
  if (slot.wait > 0) { slot.wait -= 1; return }
  if (slot.i >= slot.plan.length) return
  const act = slot.plan[slot.i]
  // Revenant (A7) : il bouge sur le liseré (G.t) et son lancer se lit au rechargement ou au pétard ajouté.
  const G = aiPlaGhost(s, id)
  if (slot.prev === null) {
    slot.prev = { c: p.c, r: p.r, ml: p.movesLeft, st: p.stock, t: G ? G.t : 0, cd: G ? G.cd : 0, nb: s.bombs.length }
    slot.idle = 0
    if (!G) aiPlateauCheck(s, a, slot, id, lvl, bars)
    return
  }
  const q = slot.prev
  const moved = G ? G.t !== q.t : p.c !== q.c || p.r !== q.r || p.movesLeft < q.ml
  const thrown = G ? G.cd !== q.cd || s.bombs.length > q.nb : p.stock < q.st
  const done = act === AI_ACT_BOMB ? thrown : act < AI_ACT_BOMB ? moved : false
  if (!done && s.plaMove) return
  slot.idle += 1
  if (done || slot.idle > AI_STUCK_STEPS) {
    slot.i += 1
    slot.prev = null
    slot.wait = AI_PRESS_GAP
  }
}

// Revérification de l'action à venir (appelée une fois par action, avant d'appuyer).
function aiPlateauCheck(s, a, slot, id, lvl, bars) {
  const p = s.pl[id]
  const act = slot.plan[slot.i]
  const m = aiSimCopy(s)
  const q = m.P[id]
  const alive = aiSimAlive(m)
  const danger = lvl >= 2 ? aiSimDanger(s, m, bars, new Array(m.g.length)) : null
  // Pas impossible : la partie a quitté la simulation ; sauter ce pas ferait poser hors du plan pesé (un robot
  // s'enfermait). Le robot repense une fois, budget réduit, puis finit le tour. Une case menacée reste traversable :
  // au Plateau, rien n'explose avant la fin du tour.
  if (act < AI_ACT_BOMB) {
    if (terFree(s, p.c + DIRS[act][0], p.r + DIRS[act][1]) && p.movesLeft > 0) return
    if (!slot.again) {
      slot.again = true
      slot.plan = []
      slot.sims = 0
      slot.steps = 0
      slot.think = 0.01
    } else slot.plan = slot.plan.slice(0, slot.i).concat([AI_ACT_END])
    slot.prev = null
    return
  }
  if (act === AI_ACT_BOMB && (p.stock < 1 || rulBombAt(s, p.c, p.r) >= 0)) { slot.i += 1; slot.prev = null; return }
  if (act !== AI_ACT_END || !danger || danger[terIdx(s, p.c, p.r)] > alive || p.movesLeft <= 0) return
  m.dg = danger
  const path = aiSimFleePath(s, m, q, danger, alive, q.ml)
  if (path && path.length > 0) slot.plan = slot.plan.slice(0, slot.i).concat(path, [AI_ACT_END])
}

// ----- Temps réel : carte de danger en pas (DESIGN §10) -----
// start[i] : pas avant la flamme sur la case (0 si elle brûle), AI_NEVER sinon ; end[i] : pas où elle s'éteint.
// Un pétard pris dans un souffle part avec le plus tôt.
function aiRtDanger(s, a) {
  const n = s.grid.length
  const start = new Array(n).fill(AI_NEVER)
  const end = new Array(n).fill(-1)
  const flame = Math.round(FLAME_SECONDS * FPS)
  for (let k = 0; k < s.flames.length; k++) {
    const i = terIdx(s, s.flames[k].c, s.flames[k].r)
    start[i] = 0
    end[i] = Math.max(end[i], s.flames[k].t)
  }
  const B = s.bombs
  const cells = []
  const eff = []
  const lines = []
  const bars = rulBarCells(s)
  for (let k = 0; k < B.length; k++) {
    // Un pétard qui file souffle là où sa course l'aura mené à la fin de sa mèche, au-delà d'un portail compris.
    const L = aiRtLine(s, B[k])
    lines.push(L)
    const at = L.reach > 0 ? L.cells[L.reach - 1] : -1
    const ac = at % s.cols
    const site = at < 0 ? B[k] : { c: ac, r: (at - ac) / s.cols, range: B[k].range, pierce: B[k].pierce }
    const list = rulBlast(s, site).map(function (e) { return e[0] })
    let ring = false
    for (let j = 0; j < list.length; j++) if (s.floor[list[j]] === FLOOR_BAR) ring = true
    cells.push(ring ? list.concat(bars) : list)
    if (at < 0 && B[k].lit < 0) aiBeltBlasts(s, B[k], B[k].fuse, cells[k])
    eff.push(B[k].lit >= 0 ? 0 : B[k].fuse)
  }
  for (let pass = 0; pass < B.length; pass++) {
    let changed = false
    for (let k = 0; k < B.length; k++) {
      for (let j = 0; j < B.length; j++) {
        if (j !== k && eff[j] > eff[k] && cells[k].indexOf(terIdx(s, B[j].c, B[j].r)) >= 0) { eff[j] = eff[k]; changed = true }
      }
    }
    if (!changed) break
  }
  for (let k = 0; k < B.length; k++) {
    for (let j = 0; j < cells[k].length; j++) {
      const i = cells[k][j]
      start[i] = Math.min(start[i], eff[k])
      end[i] = Math.max(end[i], eff[k] + flame)
    }
  }
  aiRtLineMark(lines, eff, start, end)
  aiRtDrops(s, start, end, flame)
  if (s.v !== 'aventure') aiRtStones(s, start, end)
  if (rulCoop(s)) aiRtMonsters(s, start, end)
  aiRtRubble(s, start, end)
  return { start: start, end: end }
}

// Course d'un pétard qui file : { cells, reach, per, frac }. reach compte les cases atteintes avant la fin de sa
// mèche, per les pas par case, frac la part de case déjà faite. Un pétard immobile a une course vide.
function aiRtLine(s, b) {
  const v = Math.abs(b.vx || 0) + Math.abs(b.vy || 0)
  if (!(v > 0)) return { cells: [], reach: 0, per: 0, frac: 0 }
  const cells = aiRtGlide(s, terIdx(s, b.c, b.r), Math.sign(b.vx || 0), Math.sign(b.vy || 0), aiRtLeft(s, b))
  const per = FPS / v
  const frac = typeof b.x === 'number' && typeof b.y === 'number' ? Math.min(1, Math.abs(b.x - b.c) + Math.abs(b.y - b.r)) : 0
  const fuse = b.lit >= 0 ? 0 : b.fuse
  const reach = Math.min(cells.length, Math.max(0, Math.floor(fuse / per + frac)))
  return { cells: cells, reach: reach, per: per, frac: frac }
}

// Ligne d'un pétard qui file (avenant A11) : chaque case de sa course se ferme le temps qu'il la traverse. Un robot
// debout sur cette ligne la voit menacée : il fuit, ou amortit si sa fuite est fermée (A13).
function aiRtLineMark(lines, eff, start, end) {
  for (let k = 0; k < lines.length; k++) {
    const L = lines[k]
    for (let j = 0; j < L.reach; j++) {
      const t = Math.max(0, Math.round((j + 1 - L.frac) * L.per))
      const i = L.cells[j]
      start[i] = Math.min(start[i], Math.min(t, eff[k]))
      end[i] = Math.max(end[i], t + Math.ceil(L.per))
    }
  }
}

// Pétards de dalle annoncés (avenant A12, s.drops du socle) : la cible clignote 0,6 s avant la chute, tout joueur la
// voit, le robot aussi. La case se ferme à la chute ; le souffle part après la mèche du marcheur.
function aiRtDrops(s, start, end, flame) {
  const list = s.drops || []
  for (let k = 0; k < list.length && k < MAX_BOMBS; k++) {
    const d = list[k]
    if (!d || !(d.i >= 0 && d.i < s.grid.length)) continue
    const t = Math.max(0, d.t || 0)
    const boom = t + Math.max(0, d.fuse || 0)
    const c = d.i % s.cols
    const blast = rulBlast(s, { c: c, r: (d.i - c) / s.cols, range: d.range || 1, pierce: s.terrain.pierce })
    start[d.i] = Math.min(start[d.i], t)
    for (let j = 0; j < blast.length; j++) {
      const i = blast[j][0]
      start[i] = Math.min(start[i], boom)
      end[i] = Math.max(end[i], boom + flame)
    }
  }
}

// Mort subite : seules comptent les cases ombrées à l'écran, au délai que le socle leur donne ; une pierre reste.
// NOTE 2026-11 : le robot lisait 40 cases de la spirale jusqu'à 6 s avant, que personne ne voyait (avenant A1).
function aiRtStones(s, start, end) {
  const warned = aiWarned(s)
  for (let k = 0; k < warned.length; k++) {
    const w = warned[k]
    start[w.i] = Math.min(start[w.i], Math.max(0, w.t))
    end[w.i] = AI_NEVER
  }
}

// Cases ombrées des prochaines pierres, [{ i, t }] : i la case, t le délai avant sa chute (tours de joueur au Plateau,
// pas en temps réel). Une copie, pour que la simulation ne touche pas la liste du socle.
function aiWarned(s) {
  return rulStoneWarned(s).map(function (w) { return { i: w.i, t: w.t } })
}

// Cases d'un monstre (m.x, m.y fractionnaires, m.hp ; vaincu, il quitte s.adv.mons, le boss devient null) ; le
// boss couvre jusqu'à quatre cases (advOnBoss). NOTE 2026-11 : vu sur une case, il se faisait poser à côté.
function aiMonsterCells(s, m, boss) {
  const out = []
  if (!m || typeof m.x !== 'number' || typeof m.y !== 'number' || m.hp <= 0) return out
  const cs = boss ? [Math.floor(m.x), Math.ceil(m.x)] : [Math.round(m.x)]
  const rs = boss ? [Math.floor(m.y), Math.ceil(m.y)] : [Math.round(m.y)]
  for (let u = 0; u < cs.length; u++) {
    for (let v = 0; v < rs.length; v++) {
      if (!terIn(s, cs[u], rs[v])) continue
      const i = terIdx(s, cs[u], rs[v])
      if (out.indexOf(i) < 0) out.push(i)
    }
  }
  return out
}

// Monstres et boss du niveau : une liste de cases par adversaire.
function aiMonsterList(s) {
  const A = s.adv
  const out = []
  if (!A || !A.mons) return out
  for (let k = 0; k < A.mons.length && k < MAX_BOMBS; k++) out.push(aiMonsterCells(s, A.mons[k], false))
  if (A.boss) out.push(aiMonsterCells(s, A.boss, true))
  return out
}

// Aventure : le contact d'un monstre coûte une vie ; ses cases et leurs voisines comptent comme une flamme qui dure.
function aiRtMonsters(s, start, end) {
  const list = aiMonsterList(s)
  for (let k = 0; k < list.length; k++) {
    for (let j = 0; j < list[k].length; j++) {
      const c0 = list[k][j] % s.cols
      const r0 = (list[k][j] - c0) / s.cols
      for (let d = -1; d < DIRS.length; d++) {
        const c = c0 + (d < 0 ? 0 : DIRS[d][0])
        const r = r0 + (d < 0 ? 0 : DIRS[d][1])
        if (!terIn(s, c, r)) continue
        const i = terIdx(s, c, r)
        start[i] = 0
        end[i] = Math.max(end[i], FPS)
      }
    }
  }
}

// Case de sol sans pétard (celle de départ exceptée : on quitte le pétard qu'on vient de poser).
function aiRtWalkable(s, c, r, from) {
  if (!terIn(s, c, r)) return false
  const i = terIdx(s, c, r)
  return s.grid[i] === CELL_FLOOR && (i === from || rulBombAt(s, c, r) < 0)
}

// Ordre des sens d'un robot en miroir de sa place de départ, comme la cour (A4) : à égalité, chaque robot penche du
// même côté vu de son coin (banc : de 0,85 à 1,14 fois sa part par numéro à 6, places de 0,88 à 1,25).
function aiMirrorDir(s, id, d) {
  const sp = s.spawns ? s.spawns[rulSeatOf(s, id)] : null
  if (!sp) return d
  // NOTE 2026-11 : à 8 sur le carré, une place d'un bord vertical est l'image par la diagonale d'une place d'un bord
  // horizontal : ses sens se transposent (droite et bas, gauche et haut : d ^ 2) avant le miroir, sinon elle essayait
  // d'abord l'horizontale, qui part vers le centre au lieu de longer son mur comme sa jumelle.
  const W = s.cols - 1
  const H = s.rows - 1
  if (s.spawns.length === 8 && s.cols === s.rows && Math.min(sp[0], W - sp[0]) < Math.min(sp[1], H - sp[1])) d = d ^ 2
  const flip = d < 2 ? sp[0] * 2 > s.cols - 1 : sp[1] * 2 > s.rows - 1
  return flip ? d ^ 1 : d
}

// Cases de sol voisines des cibles, cibles comprises : là où un robot de portée 1 guette un monstre (aiRtDecide).
function aiRtAround(s, list) {
  const out = list.slice()
  for (let k = 0; k < list.length; k++) {
    const c = list[k] % s.cols
    const r = (list[k] - c) / s.cols
    for (let d = 0; d < DIRS.length; d++) {
      const c2 = c + DIRS[d][0]
      const r2 = r + DIRS[d][1]
      if (!terIn(s, c2, r2)) continue
      const i = terIdx(s, c2, r2)
      if (s.grid[i] === CELL_FLOOR && out.indexOf(i) < 0) out.push(i)
    }
  }
  return out
}

// Parcours en largeur depuis la case du robot : la case la plus proche qui satisfait goal(i, pas d'arrivée), en ne
// traversant une case que hors de sa fenêtre de flamme, marge comprise. Rend { dir, dist, i } ou null.
function aiRtSearch(s, a, id, D, goal) {
  const p = s.pl[id]
  const total = s.cols * s.rows
  const from = terIdx(s, p.c, p.r)
  const stepT = FPS / Math.max(SPEED_MIN, p.speed)
  const first = new Array(total).fill(-2)
  const dist = new Array(total).fill(-1)
  const queue = [from]
  first[from] = -1
  dist[from] = 0
  for (let head = 0; head < queue.length && head < total; head++) {
    const i = queue[head]
    const T = dist[i] * stepT
    if (head > 0 && goal(i, T)) return { dir: first[i], dist: dist[i], i: i }
    const c = i % s.cols
    const r = (i - c) / s.cols
    // NOTE 2026-11 : dans l'ordre de DIRS, le coin (0, 0) de l'Arcade gagnait 1,37 fois sa part à 4 ; décalé par le
    // numéro du robot, l'id 3 gagnait 1,69 fois la sienne à 6. L'ordre suit donc la place en miroir (aiMirrorDir),
    // fixe sur la manche : tourner avec le pas faisait hésiter le robot (Aventure seul : mort en 23 s).
    for (let dk = 0; dk < DIRS.length; dk++) {
      const d = aiMirrorDir(s, id, dk)
      const nc = c + DIRS[d][0]
      const nr = r + DIRS[d][1]
      if (!aiRtWalkable(s, nc, nr, from)) continue
      if (aiBeltAgainst(s, terIdx(s, nc, nr), d)) continue
      const Tj = (dist[i] + 1) * stepT
      const pass = terIdx(s, nc, nr)
      if (!aiRtOpen(D, pass, Tj)) continue
      // NOTE 2026-11 : un passage téléporte dès qu'on y entre ; le parcours l'ignorait, et un robot longeant un portail
      // faisait la navette d'un bord à l'autre (banc ia-test, Aventure niveau 3).
      const e = aiRtWarp(s, pass)
      const j = e < 0 ? pass : aiRtOpen(D, e, Tj) ? e : -1
      if (j < 0 || dist[j] >= 0) continue
      dist[j] = dist[i] + 1
      first[j] = first[i] < 0 ? d : first[i]
      queue.push(j)
    }
  }
  return null
}

// Case i traversable à l'instant T (en pas) : hors de sa fenêtre de flamme, marge comprise.
function aiRtOpen(D, i, T) {
  return T + AI_MARGIN_STEPS < D.start[i] || T > D.end[i] + AI_MARGIN_STEPS
}

// Sortie du passage i si y entrer téléporte (modules arcade et aventure : sortie de sol sans pétard, et sans joueur en
// Aventure), -1 sinon.
function aiRtWarp(s, i) {
  if (s.floor[i] !== FLOOR_PASSAGE) return -1
  const c = i % s.cols
  const e = terPortalExit(s, c, (i - c) / s.cols)
  if (e < 0) return -1
  const ec = e % s.cols
  const er = (e - ec) / s.cols
  if (s.grid[e] !== CELL_FLOOR || rulBombAt(s, ec, er) >= 0) return -1
  return rulCoop(s) && !terFree(s, ec, er) ? -1 : e
}

// Souffle qu'aurait un pétard du robot posé sur (c, r) : indices des cases.
function aiRtCross(s, id, c, r) {
  const p = s.pl[id]
  return rulBlast(s, { c: c, r: r, range: p.range, pierce: s.terrain.pierce }).map(function (e) { return e[0] })
}

// Pose sûre (DESIGN §10) : avec ce pétard ajouté à la carte, une case hors de tout danger reste atteignable avant
// qu'il parte, marge comprise ; posé dans un souffle à venir (jumelle), il part avec lui. Rend la case d'abri, ou -1.
function aiRtEscape(s, a, id, D) {
  const p = s.pl[id]
  const cells = aiRtCross(s, id, p.c, p.r)
  aiBeltBlasts(s, { c: p.c, r: p.r, range: p.range }, p.fuse, cells)
  const flame = Math.round(FLAME_SECONDS * FPS)
  const boom = Math.min(p.fuse, D.start[terIdx(s, p.c, p.r)])
  const E = { start: D.start.slice(), end: D.end.slice() }
  for (let k = 0; k < cells.length; k++) {
    E.start[cells[k]] = Math.min(E.start[cells[k]], boom)
    E.end[cells[k]] = Math.max(E.end[cells[k]], boom + flame)
  }
  const lvl = aiLevel(a, id)
  const out = aiRtSearch(s, a, id, E, function (i, T) {
    return E.start[i] === AI_NEVER && aiBeltRest(s, E, i) && (lvl < 2 || aiBeltD(s, i) < 0) && T + AI_MARGIN_STEPS < boom
  })
  return out ? out.i : -1
}

// Cibles : adversaires vivants (Arcade), monstres et boss (Aventure, Puits : les joueurs y sont alliés).
// NOTE 2026-11 : la couronne (A9) n'y pèse pas, sinon les robots s'acharneraient sur l'humain en tête.
function aiRtTargets(s, id) {
  const out = []
  if (rulCoop(s)) {
    const list = aiMonsterList(s)
    for (let k = 0; k < list.length; k++) for (let j = 0; j < list[k].length; j++) out.push(list[k][j])
    return out
  }
  for (let k = 0; k < s.pl.length; k++) {
    const q = s.pl[k]
    if (k !== id && q && q.alive && !q.ghost) out.push(terIdx(s, q.c, q.r))
  }
  return out
}

// Fusées encore éteintes, comme l'écran les montre (N9, jamais s.pit.order) : les simples, puis la jumelle,
// qui veut deux souffles à la fois. [{ i, twin }]
function aiRelays(s) {
  const R = s.v === 'puits' && s.pit.goal === 'relays' ? s.pit.relays : []
  const off = R.filter(function (f) { return !f.lit && !f.twin })
  return off.length > 0 ? off : R.filter(function (f) { return !f.lit })
}

// Jumelle (A15, rulRelays) : deux souffles d'une même vague, de deux joueurs ; seul en jeu, la mèche puis un pétard à
// soi à la vague suivante. Le premier pétard qui la couvre sert de mèche : ceux posés dans son souffle partent ensemble
// à la vague suivante. Le robot y pose le sien s'il manque à la paire, si l'aller et retour tient, avec un abri.
// { bomb, goal } ou null.
function aiTwinPlan(s, a, id, D) {
  const R = aiRelays(s)
  const p = s.pl[id]
  if (R.length === 0 || !R[0].twin || p.stock < 1) return null
  const tw = R[0].i
  const at = function (b) { return terIdx(s, b.c, b.r) }
  const covers = function (b) { return rulBlast(s, b).some(function (e) { return e[0] === tw }) }
  let lead = null
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b.owner >= 0 && covers(b) && (!lead || D.start[at(b)] < D.start[at(lead)])) lead = b
  }
  if (!lead) return null
  const zone = rulBlast(s, lead).map(function (e) { return e[0] })
  const by = []
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (b !== lead && b.owner >= 0 && zone.indexOf(at(b)) >= 0 && covers(b)) by.push(b.owner)
  }
  const solo = rulAlive(s).length <= 1
  // Paire prête ou sa part posée : un pétard de plus ne serait que danger.
  if (solo ? by.length >= 1 : by.indexOf(id) >= 0 || by.some(function (o) { return o !== by[0] })) return null
  const spot = function (i) {
    const c = i % s.cols
    const r = (i - c) / s.cols
    return zone.indexOf(i) >= 0 && rulBombAt(s, c, r) < 0 && aiRtCross(s, id, c, r).indexOf(tw) >= 0
  }
  if (spot(terIdx(s, p.c, p.r))) {
    const shelter = aiRtAllyIn(s, a, id, aiRtCross(s, id, p.c, p.r), true) ? -1 : aiRtEscape(s, a, id, D)
    return shelter >= 0 ? { bomb: true, goal: shelter } : null
  }
  const go = aiRtSearch(s, a, id, D, function (i, T) { return spot(i) && 2 * T + AI_MARGIN_STEPS < D.start[i] })
  return go ? { bomb: false, goal: go.i } : null
}

// Éboulement (A15) : la rangée qui va tomber, pendant sa seconde de clignotement (s.pit.rubble : dir indice de DIRS,
// row la rangée, une colonne si dir est horizontal, t les pas avant la chute).
function aiRtRubble(s, start, end) {
  const R = s.v === 'puits' && s.pit.goal === 'rubble' ? s.pit.rubble : null
  const d = R ? DIRS[R.dir] : null
  if (!d || !(R.t >= 0 && R.t <= FPS)) return
  for (let k = 0; k < s.cols; k++) {
    const c = d[0] ? R.row : k
    const r = d[0] ? k : R.row
    if (!terIn(s, c, r)) continue
    const i = terIdx(s, c, r)
    start[i] = Math.min(start[i], R.t)
    end[i] = AI_NEVER
  }
}

// Coéquipier sur le terrain (Aventure) : vivant, pas revenant, pas sorti le temps de revenir (s.adv.away).
function aiRtAlly(s, id, k) {
  const q = s.pl[k]
  return rulCoop(s) && k !== id && !!q && q.alive && !q.ghost && !(s.adv.away && s.adv.away[k] > 0)
}

// Coéquipier dans ces cases : le souffle d'un joueur coûte une vie aux siens (advCasualties). humans : seuls les
// humains comptent pour une pose au sol, un robot voisin fuyant de lui-même le pétard qu'il voit.
// NOTE 2026-11 : compter les robots bloquait tout (banc ia-test, niveau 2 : 500 s sans un pétard).
function aiRtAllyIn(s, a, id, cells, humans) {
  for (let k = 0; k < s.pl.length; k++) {
    if (!aiRtAlly(s, id, k) || (humans && a.players[k] && a.players[k].bot)) continue
    if (cells.indexOf(terIdx(s, s.pl[k].c, s.pl[k].r)) >= 0) return true
  }
  return false
}

// Plus de case sûre : la case atteignable où le danger arrive le plus tard (la sienne à défaut). NOTE 2026-11 :
// arrêtés net, deux robots finissaient sous les dernières pierres, manche nulle cinq fois (banc ia-test, Arcade).
function aiRtLatest(s, a, id, D) {
  const p = s.pl[id]
  const here = terIdx(s, p.c, p.r)
  let best = here
  let gap = D.start[here]
  // Une case qu'un autre occupe déjà ne compte pas : deux robots sur la dernière case tomberaient ensemble.
  const taken = []
  for (let k = 0; k < s.pl.length; k++) {
    const q = s.pl[k]
    if (k !== id && q && q.alive && !q.ghost) taken.push(terIdx(s, q.c, q.r))
  }
  aiRtSearch(s, a, id, D, function (i, T) {
    if (D.start[i] - T > gap && taken.indexOf(i) < 0) { gap = D.start[i] - T; best = i }
    return false
  })
  return best
}

// Décision du temps réel, à chaque réflexe (AI_REACT_MS) : jumelle > fuir > sortie > attaquer avec une issue > bonus
// > se placer contre une cible ou une fusée > caisses (DESIGN §10, A15). Range slot.goal, slot.bomb, slot.push.
function aiRtDecide(s, a, id, lvl) {
  const slot = aiSlot(s, a, id)
  const p = s.pl[id]
  const D = aiRtDanger(s, a)
  const here = terIdx(s, p.c, p.r)
  // NOTE 2026-11 : dès le niveau 2, aucun abri sur un tapis, l'arrêt y est imprévisible (Arcade avec tapis : le 2 ne
  // gagnait plus que 50 % des manches contre le 1, 62,9 % ainsi) ; le niveau 1 garde l'erreur. Aussi dans aiRtEscape.
  const safe = function (i) { return D.start[i] === AI_NEVER && aiBeltRest(s, D, i) && (lvl < 2 || aiBeltD(s, i) < 0) }
  slot.bomb = false
  slot.push = false
  slot.pushDir = -1
  slot.brace = false
  // Jumelle (A15) : on pose dans le souffle du premier pétard, donc avant de le fuir.
  const twin = aiTwinPlan(s, a, id, D)
  if (twin) { slot.bomb = twin.bomb; slot.goal = twin.goal; return }
  if (!safe(here)) {
    // NOTE 2026-11 : un pétard voisin met toujours la case du robot dans sa croix : la poussée, testée après la fuite,
    // n'arrivait jamais (1 poussée en 17 manches, ni BUTEUR ni PORTAIL) ; elle se décide ici, dans les quatre sens,
    // si la case tient encore AI_PUSH_SAFE_STEPS. Le niveau 5 préfère fuir : en poussant aussi, il ne battait plus le 4
    // (47 % des manches d'Arcade sur 30 matchs, 56 % sans). En Aventure, robot seul de niveau 3 sur 120 graines : la
    // poussée abrège la vie au premier boss (68 s contre 88 s sans elle) mais le bat 7 fois sur 93 contre 1 ; niveau
    // moyen 3,75 contre 3,60.
    if (lvl >= 3 && lvl <= AI_DANGER_PUSH_TOP && D.start[here] >= AI_PUSH_SAFE_STEPS) {
      const tg = aiRtTargets(s, id)
      for (let d = 0; d < DIRS.length && !slot.push; d++) if (aiRtPushWorth(s, id, d, tg)) { slot.push = true; slot.pushDir = d }
    }
    const out = aiRtSearch(s, a, id, D, function (i) { return safe(i) })
    slot.goal = out ? out.i : aiRtLatest(s, a, id, D)
    // Fuite fermée : un robot de niveau 4 ou plus se tient prêt à amortir (A13) ; aiRtStep appuie quand le pétard
    // entre dans la fenêtre. Décidé ici, au rythme du réflexe : son temps de réaction compte.
    slot.brace = !out && lvl >= AI_CATCH_LEVEL
    return
  }
  // Sortie ouverte (advExit), ou dès le départ à l'Éboulement (A15) : y aller, ou se placer pour casser sa caisse.
  // NOTE 2026-11 : sans ce but, des robots seuls tournaient sans fin dans un niveau vidé (banc ia-test, niveau 1).
  // NOTE 2026-11 (N9) : une sortie d'Aventure encore sous sa caisse ('e' des cartes) se dessine comme toute caisse ;
  // le robot la cherche en cassant des caisses (dig plus bas), comme un joueur. Au Puits, elle s'est vue au départ.
  const hidden = s.v !== 'puits' && s.exit >= 0 && s.grid[s.exit] === CELL_CRATE
  const out = rulCoop(s) && (s.adv.exitOpen || (s.v === 'puits' && s.pit.goal === 'rubble')) && s.exit >= 0 && !hidden
  if (out) {
    const ex = s.exit
    if (s.grid[ex] === CELL_FLOOR) {
      if (aiRtSearch(s, a, id, D, function (i) { return i === ex })) { slot.goal = ex; return }
    } else if (s.grid[ex] === CELL_CRATE && aiRtCross(s, id, p.c, p.r).indexOf(ex) < 0) {
      const spot = aiRtSearch(s, a, id, D, function (i) {
        const c = i % s.cols
        return safe(i) && aiRtCross(s, id, c, (i - c) / s.cols).indexOf(ex) >= 0
      })
      if (spot) { slot.goal = spot.i; return }
    }
  }
  // Erreur volontaire : un réflexe sur quelques-uns, le robot flâne vers une case voisine au lieu de bien jouer.
  if (a.rand() < AI_ERROR[lvl]) {
    const d = a.randInt(0, DIRS.length - 1)
    const c = p.c + DIRS[d][0]
    const r = p.r + DIRS[d][1]
    slot.goal = aiRtWalkable(s, c, r, here) && safe(terIdx(s, c, r)) ? terIdx(s, c, r) : here
    return
  }
  const targets = aiRtTargets(s, id)
  // NOTE 2026-11 : à portée 1, la croix d'une case sûre ne touche jamais un monstre (ses voisines comptent comme une
  // flamme, aiRtMonsters) ; en coop, le robot guette donc les cases où il va passer. Sans cela, plus de caisse et il
  // restait sur place sans fin (2 parties sur 120 bloquées au niveau 1 pendant les 3 600 s de l'Aventure).
  const lure = rulCoop(s) && p.range <= 1 ? aiRtAround(s, targets) : targets
  // Fusées du Puits (A15) : le but de l'étage, avant les monstres ; poser à chaque fois, les chercher loin.
  const goals = aiRelays(s).map(function (R) { return R.i })
  const cross = aiRtCross(s, id, p.c, p.r)
  let aim = false
  let crate = false
  for (let k = 0; k < cross.length; k++) {
    if (lure.indexOf(cross[k]) >= 0) aim = true
    if (s.grid[cross[k]] === CELL_CRATE || goals.indexOf(cross[k]) >= 0) crate = true
  }
  if (lvl >= AI_DELIVER_LEVEL && aiBeltDeliver(s, id, p.c, p.r, targets)) aim = true
  // Mort subite (Arcade, Puits) ou chasse du Puits : attendre mène aux pierres ; le robot attaque à chaque fois.
  const run = s.v === 'arcade' ? s.arc : s.v === 'puits' ? s.pit : null
  const fury = !!run && (run.sudden === true || run.goal === 'chase' || run.goal === 'boss')
  if (p.stock >= 1 && rulBombAt(s, p.c, p.r) < 0 && !aiRtAllyIn(s, a, id, cross, true) &&
    ((aim && (fury || a.rand() < AI_AGGRESSION[lvl])) || crate)) {
    const shelter = aiRtEscape(s, a, id, D)
    if (shelter >= 0) { slot.bomb = true; slot.goal = shelter; return }
  }
  if (lvl >= 3) slot.push = aiRtPushWorth(s, id, slot.dir, targets)
  const item = aiRtSearch(s, a, id, D, function (i) {
    return s.items[i] !== IT_NONE && !ITEM_BAD[s.items[i]] && safe(i)
  })
  if (item && item.dist <= AI_HUNT_CELLS[lvl]) { slot.goal = item.i; return }
  const reach = function (list) {
    return list.length > 0 ? aiRtSearch(s, a, id, D, function (i) {
      if (!safe(i)) return false
      const c = i % s.cols
      const cells = aiRtCross(s, id, c, (i - c) / s.cols)
      for (let k = 0; k < cells.length; k++) if (list.indexOf(cells[k]) >= 0) return true
      return lvl >= AI_DELIVER_LEVEL && list === targets && aiBeltDeliver(s, id, c, (i - c) / s.cols, targets)
    }) : null
  }
  const fuse = reach(goals)
  if (fuse) { slot.goal = fuse.i; return }
  const hunt = reach(lure)
  if (hunt && (fury || hunt.dist <= AI_HUNT_CELLS[lvl])) { slot.goal = hunt.i; return }
  // But hors d'atteinte (fusée, sortie) : creuser vers lui, par les caisses qui en rapprochent d'abord.
  // NOTE 2026-11 : vers la caisse la plus proche, ils perdaient moitié plus de vies (banc ia-a15, 18 descentes).
  const dest = goals.length > 0 ? goals[0] : out ? s.exit : -1
  const far = function (i) {
    return Math.abs(dest % s.cols - i % s.cols) + Math.abs(Math.floor(dest / s.cols) - Math.floor(i / s.cols))
  }
  const dig = function (strict) {
    return aiRtSearch(s, a, id, D, function (i) {
      if (!safe(i)) return false
      const c = i % s.cols
      const r = (i - c) / s.cols
      for (let d = 0; d < DIRS.length; d++) {
        const j = terIn(s, c + DIRS[d][0], r + DIRS[d][1]) ? terIdx(s, c + DIRS[d][0], r + DIRS[d][1]) : -1
        if (j >= 0 && s.grid[j] === CELL_CRATE && (!strict || far(j) < far(here))) return true
      }
      return false
    })
  }
  const box = (dest >= 0 && dig(true)) || dig(false)
  if (box) { slot.goal = box.i; return }
  slot.goal = hunt ? hunt.i : here
}

// Course d'un pétard qui file depuis i dans le sens (dc, dr) jusqu'au premier obstacle fixe ou à left cases ; la
// glace ne l'use pas, un passage la renvoie au portail opposé (A11) ; joueurs et monstres bougent, ignorés.
// NOTE 2026-11 : sans elle, un tir que tout joueur voit venir surprenait le robot.
function aiRtGlide(s, i, dc, dr, left) {
  const out = []
  let c = i % s.cols
  let r = (i - c) / s.cols
  let rest = left
  for (let guard = 0; guard < s.cols * s.rows && rest > 0; guard++) {
    if (!terIn(s, c + dc, r + dr)) break
    let j = terIdx(s, c + dc, r + dr)
    if (s.grid[j] !== CELL_FLOOR || rulBombAt(s, c + dc, r + dr) >= 0) break
    if (!terIce(s, c + dc, r + dr)) rest -= 1
    const e = aiRtWarp(s, j)
    if (e >= 0) j = e
    // Un anneau de glace bouclé par deux portails ferait tourner la course sans fin : une case vue l'arrête.
    if (out.indexOf(j) >= 0) break
    out.push(j)
    c = j % s.cols
    r = (j - c) / s.cols
  }
  return out
}

// Course permise à un pétard qui file : celle que le module arcade lui donne (b.left), sans borne en Aventure.
function aiRtLeft(s, b) {
  return typeof b.left === 'number' && s.v === 'arcade' ? b.left : AI_NEVER
}

// Poussée (B) : un pétard juste devant, dans le sens de la marche, dont la course (passages et glace compris) passe
// par une cible, ou finit assez près d'elle pour que son souffle la prenne.
function aiRtPushWorth(s, id, dir, targets) {
  const p = s.pl[id]
  if (dir < 0 || targets.length === 0) return false
  const c = p.c + DIRS[dir][0]
  const r = p.r + DIRS[dir][1]
  const bi = rulBombAt(s, c, r)
  if (bi < 0) return false
  const left = s.v === 'arcade' ? ARC_PUSH_CELLS + ARC_PUSH_CELLS_STEP * Math.max(0, p.push - 1) : AI_NEVER
  const path = aiRtGlide(s, terIdx(s, c, r), DIRS[dir][0], DIRS[dir][1], left)
  if (path.length === 0) return false
  for (let k = 0; k < path.length; k++) if (targets.indexOf(path[k]) >= 0) return true
  const f = path[path.length - 1]
  const fc = f % s.cols
  const blast = rulBlast(s, { c: fc, r: (f - fc) / s.cols, range: s.bombs[bi].range, pierce: s.terrain.pierce })
  for (let k = 0; k < blast.length; k++) if (targets.indexOf(blast[k][0]) >= 0) return true
  return false
}

// Suivi du but, à chaque pas : arrivé au centre de la case visée, le robot choisit la case suivante vers son but par
// le même parcours sûr (le chemin se revérifie à chaque case, piste « replanifier à chaque décision »).
function aiRtFollow(s, a, id) {
  const slot = aiSlot(s, a, id)
  const p = s.pl[id]
  if (slot.bomb && (rulBombAt(s, p.c, p.r) >= 0 || p.stock < 1)) slot.bomb = false
  if (slot.goal === undefined || slot.goal < 0) { slot.tc = -1; return }
  const centered = Math.abs(p.x - p.c) < AI_CENTER_EPS && Math.abs(p.y - p.r) < AI_CENTER_EPS
  // Un passage vient de le téléporter : la case visée n'est plus à côté de lui, il repart d'où il est.
  if (slot.tc >= 0 && Math.abs(p.c - slot.tc) + Math.abs(p.r - slot.tr) > 1) slot.tc = -1
  if (slot.tc >= 0 && !(p.c === slot.tc && p.r === slot.tr && centered)) return
  // NOTE 2026-11 : arrivé sur la case du but par l'arrondi, le robot lâchait la croix à 0,35 case du centre, encore
  // dans la rangée d'un pétard ; le parcours suivant le croyait à une case pleine et il mourait de son propre pétard
  // (Puits, robot seul : 37 descentes sur 40 finies à l'étage 1). Il se recentre d'abord.
  if (terIdx(s, p.c, p.r) === slot.goal) {
    if (centered) slot.tc = -1
    else { slot.tc = p.c; slot.tr = p.r }
    return
  }
  const out = aiRtSearch(s, a, id, aiRtDanger(s, a), function (i) { return i === slot.goal })
  if (!out) { slot.goal = -1; slot.tc = -1; return }
  slot.dir = out.dir
  slot.tc = p.c + DIRS[out.dir][0]
  slot.tr = p.r + DIRS[out.dir][1]
}

// ----- Revenant (temps réel) : il court sur le liseré, croix projetée sur le bord, et lance par B -----
// Abscisse t sur le liseré, comme arcRimPos (sens horaire depuis le haut, un coin au bord qui y commence) ; l'Aventure
// ne tient que x, y : on recalcule t.
const AI_RIM_TANGENT = [[1, 0], [0, 1], [-1, 0], [0, -1]]
// Aligné à 0,4 case près : les deux modes arrondissent la position du revenant pour choisir la ligne du lancer.
const AI_RIM_ALIGN = 0.4
// Arcade : le pétard du revenant file 2 cases puis souffle à 2 (module arcade) ; plus loin, le lancer est perdu.
const AI_GHOST_REACH_ARC = 4
const AI_GHOST_BLOCKED = 1000
// Le revenant revoit son choix de lancer tous les 8 pas (0,13 s) : assez pour suivre des cibles qui marchent.
const AI_GHOST_EVERY = 8

function aiRimT(s, x, y) {
  const W1 = s.cols + 1
  const H1 = s.rows + 1
  if (y <= -1 && x < s.cols) return x + 1
  if (x >= s.cols && y < s.rows) return W1 + y + 1
  if (y >= s.rows && x > -1) return W1 + H1 + (s.cols - x)
  return 2 * W1 + H1 + (s.rows - y)
}

// Point du liseré face à la case (tc, tr) sur le bord side (0 haut, 1 droite, 2 bas, 3 gauche).
function aiRimGoal(s, side, tc, tr) {
  const W1 = s.cols + 1
  const H1 = s.rows + 1
  if (side === 0) return tc + 1
  if (side === 1) return W1 + tr + 1
  if (side === 2) return W1 + H1 + (s.cols - tc)
  return 2 * W1 + H1 + (s.rows - tr)
}

// Lancer depuis le bord side vers (tc, tr) : profondeur de la cible si la ligne est dégagée (sol sans pétard avant
// elle), -1 sinon ; un pilier ou une caisse arrête le pétard avant la cible. cells reçoit les cases parcourues.
function aiGhostLine(s, side, tc, tr, cells) {
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][side]
  let c = side === 1 ? s.cols - 1 : side === 3 ? 0 : tc
  let r = side === 0 ? 0 : side === 2 ? s.rows - 1 : tr
  for (let k = 0; k < s.cols + s.rows; k++) {
    if (!terIn(s, c, r)) return -1
    cells.push(terIdx(s, c, r))
    if (c === tc && r === tr) return k
    if (s.grid[terIdx(s, c, r)] !== CELL_FLOOR || rulBombAt(s, c, r) >= 0) return -1
    c += inward[0]
    r += inward[1]
  }
  return -1
}

// NOTE 2026-11 : le revenant visait la cible la plus proche sur son seul bord, souvent derrière des piliers.
// Lancer : le point du liseré le plus proche d'où une ligne dégagée atteint une cible (coins passés, jamais un
// coéquipier), sinon le plus proche, pour y attendre. Rangé dans slot.gGoal (abscisse t, -1 sans cible), slot.gOpen.
function aiGhostChoose(s, a, id, slot, t, len) {
  const targets = aiRtTargets(s, id)
  let best = AI_NEVER
  slot.gGoal = -1
  slot.gOpen = false
  for (let k = 0; k < targets.length && k < MAX_BOMBS; k++) {
    const tc = targets[k] % s.cols
    const tr = (targets[k] - tc) / s.cols
    for (let side = 0; side < AI_RIM_TANGENT.length; side++) {
      const cells = []
      const depth = aiGhostLine(s, side, tc, tr, cells)
      const g = aiRimGoal(s, side, tc, tr)
      const run = Math.abs(g - t)
      const near = Math.min(run, len - run) + 0.3 * Math.max(0, depth)
      if (near >= best) continue
      // Le souffle en croix autour de la cible ne se calcule que pour un lancer qui ferait mieux que le meilleur.
      const ally = rulCoop(s) && depth >= 0 &&
        (aiRtAllyIn(s, a, id, cells, false) || aiRtAllyIn(s, a, id, aiRtCross(s, id, tc, tr), false))
      const reach = depth >= 0 && !ally && (s.v !== 'arcade' || depth <= AI_GHOST_REACH_ARC)
      const score = near + (reach ? 0 : AI_GHOST_BLOCKED)
      if (score < best) { best = score; slot.gGoal = g; slot.gOpen = reach }
    }
  }
}

function aiGhostThink(s, a, id) {
  const slot = aiSlot(s, a, id)
  const p = s.pl[id]
  const len = 2 * (s.cols + 1) + 2 * (s.rows + 1)
  const t = aiRimT(s, p.x, p.y)
  slot.gx = 0
  slot.gy = 0
  slot.push = false
  // Le choix coûte une marche par cible et par bord : refait tous les AI_GHOST_EVERY pas, la course suit chaque pas.
  if (!(a.frame < slot.gNext)) {
    aiGhostChoose(s, a, id, slot, t, len)
    slot.gNext = a.frame + AI_GHOST_EVERY
  }
  const goal = slot.gGoal
  const open = slot.gOpen === true
  if (!(goal >= 0)) return
  const fwd = (goal - t + len) % len
  const dir = fwd <= len / 2 ? 1 : -1
  if (Math.min(fwd, len - fwd) <= AI_RIM_ALIGN) {
    // Aligné : B au front montant, un pas sur deux ; le module du mode tient le rechargement.
    if (open) slot.push = (a.frame + id) % 2 === 0
    return
  }
  const W1 = s.cols + 1
  const H1 = s.rows + 1
  const starts = [0, W1, W1 + H1, 2 * W1 + H1, len]
  const side = t < W1 ? 0 : t < W1 + H1 ? 1 : t < 2 * W1 + H1 ? 2 : 3
  slot.gx = AI_RIM_TANGENT[side][0] * dir
  slot.gy = AI_RIM_TANGENT[side][1] * dir
  // Près d'un coin, la croix pousse aussi le long du bord suivant : l'arcade projette la croix sur le bord du moment,
  // l'aventure recolle le revenant au bord le plus proche ; sans cela il resterait collé au coin.
  if ((dir > 0 && starts[side + 1] - t < 1) || (dir < 0 && t - starts[side] < 1)) {
    const next = AI_RIM_TANGENT[dir > 0 ? (side + 1) % 4 : (side + 3) % 4]
    slot.gx += next[0] * dir
    slot.gy += next[1] * dir
  }
}

function aiRtStep(s, a, id, lvl) {
  const slot = aiSlot(s, a, id)
  const p = s.pl[id]
  // Aventure : touché, le pétardier quitte le terrain le temps de revenir (s.adv.away) ; il ne prépare rien d'ici là,
  // sinon il presserait A dès son retour, pour un but choisi depuis la case où il était tombé.
  const away = rulCoop(s) && !!s.adv.away && s.adv.away[id] > 0
  if (!p || away || (!p.alive && !p.ghost)) {
    slot.goal = -1; slot.tc = -1; slot.bomb = false; slot.push = false; slot.brace = false; slot.catchB = false
    return
  }
  if (p.ghost) { slot.brace = false; slot.catchB = false; aiGhostThink(s, a, id); return }
  if (a.frame >= slot.next) {
    aiRtDecide(s, a, id, lvl)
    slot.next = a.frame + Math.max(1, Math.round(AI_REACT_MS[lvl] * FPS / 1000))
    slot.tc = -1
  }
  aiRtFollow(s, a, id)
  // Un appui sur deux pas, pour que chaque appui soit un front montant (le module arcade garde l'appui 0,15 s).
  const eta = slot.brace === true ? aiRtIncoming(s, id) : -1
  slot.catchB = eta >= 0 && eta <= AI_CATCH_STEPS && (a.frame + id) % 2 === 0
}

// Pétard qui file vers le robot sur sa ligne ou sa colonne, sans obstacle entre eux : pas avant qu'il arrive sur sa
// case, pour le plus proche ; -1 sans menace. La fenêtre de l'amorti se compte en temps, comme au module arcade.
function aiRtIncoming(s, id) {
  const p = s.pl[id]
  let best = -1
  for (let k = 0; k < s.bombs.length && k < MAX_BOMBS; k++) {
    const b = s.bombs[k]
    const v = Math.abs(b.vx || 0) + Math.abs(b.vy || 0)
    if (!(v > 0)) continue
    const dc = Math.sign(b.vx || 0)
    const dr = Math.sign(b.vy || 0)
    const bx = typeof b.x === 'number' ? b.x : b.c
    const by = typeof b.y === 'number' ? b.y : b.r
    const gap = dc !== 0 ? (p.c - bx) * dc : (p.r - by) * dr
    if ((dc !== 0 ? b.r !== p.r : b.c !== p.c) || !(gap > 0)) continue
    const n = Math.abs(p.c - b.c) + Math.abs(p.r - b.r)
    let clear = true
    for (let j = 1; j < n && j < s.cols + s.rows && clear; j++) {
      const c = b.c + dc * j
      const r = b.r + dr * j
      if (!terIn(s, c, r) || s.grid[terIdx(s, c, r)] !== CELL_FLOOR || rulBombAt(s, c, r) >= 0) clear = false
    }
    const eta = gap / v * FPS
    if (clear && (best < 0 || eta < best)) best = eta
  }
  return best
}

// ----- Revenant du Plateau (avenant A7) -----
// s.plaGhost[id] = { t (abscisse au sens d'arcRimPos), cd (tours de recharge), used, by } : la croix, projetée sur le
// bord, avance d'un pas (4 au plus), A lance, B finit le tour.
const AI_PLA_GHOST_STEPS = 4
const AI_PLA_GHOST_CELLS = 3

// Fiche du revenant du Plateau, ou null pour un vivant.
function aiPlaGhost(s, id) {
  const G = s.v === 'plateau' && s.plaGhost ? s.plaGhost[id] : null
  return G && s.pl[id] && !s.pl[id].alive ? G : null
}

// Case où tomberait le pétard fantôme lancé du point t : la première case libre de la ligne, à 3 cases au plus du
// liseré ; -1 sans case libre (le lancer serait refusé).
function aiPlaGhostLand(s, t) {
  const pos = arcRimPos(s, t)
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][pos[2]]
  let c = Math.max(0, Math.min(s.cols - 1, Math.round(pos[0])))
  let r = Math.max(0, Math.min(s.rows - 1, Math.round(pos[1])))
  for (let k = 0; k < AI_PLA_GHOST_CELLS && terIn(s, c, r); k++) {
    if (terFree(s, c, r)) return terIdx(s, c, r)
    c += inward[0]
    r += inward[1]
  }
  return -1
}

// Vivants que prendrait le souffle (portée 1) du pétard fantôme lancé du point t.
function aiPlaGhostHits(s, id, t) {
  const land = aiPlaGhostLand(s, t)
  if (land < 0) return 0
  const c = land % s.cols
  const cells = rulBlast(s, { c: c, r: (land - c) / s.cols, range: 1, pierce: s.terrain.pierce }).map(function (e) { return e[0] })
  let n = 0
  for (let k = 0; k < s.pl.length; k++) {
    const q = s.pl[k]
    if (k !== id && q && q.alive && !q.ghost && cells.indexOf(terIdx(s, q.c, q.r)) >= 0) n += 1
  }
  return n
}

// Plan d'un revenant (directions, AI_ACT_BOMB pour A, AI_ACT_END pour B), comme aiGhostChoose : vers le point du
// liseré d'où le lancer prend un vivant aligné, lancer s'il l'atteint ce tour-ci ; au niveau 1, au hasard.
function aiPlateauGhost(s, a, id, lvl) {
  const G = aiPlaGhost(s, id)
  const len = 2 * (s.cols + 1) + 2 * (s.rows + 1)
  const t0 = typeof G.t === 'number' ? ((Math.round(G.t) % len) + len) % len : 0
  const ready = !(G.cd > 0)
  let goal = t0
  let fire = false
  if (lvl <= 1) {
    goal = (t0 + a.randInt(-AI_PLA_GHOST_STEPS, AI_PLA_GHOST_STEPS) + len) % len
    fire = ready && aiPlaGhostLand(s, goal) >= 0
  } else {
    let best = AI_NEVER
    for (let u = 0; u < len; u++) {
      const hits = aiPlaGhostHits(s, id, u)
      if (hits === 0) continue
      const fwd = (u - t0 + len) % len
      const run = Math.min(fwd, len - fwd)
      const now = ready && run <= AI_PLA_GHOST_STEPS
      const score = (now ? 0 : 1000) - 10 * hits + run
      if (score < best) { best = score; goal = u; fire = now }
    }
    // Aucun vivant à portée d'un lancer : il court vers le bord le plus proche d'un vivant, pour un tour suivant.
    let near = best === AI_NEVER ? AI_NEVER : -1
    for (let k = 0; k < s.pl.length && near >= 0; k++) {
      const q = s.pl[k]
      if (k === id || !q || !q.alive || q.ghost) continue
      const gaps = [q.r, s.cols - 1 - q.c, s.rows - 1 - q.r, q.c]
      for (let side = 0; side < gaps.length; side++) {
        const u = aiRimGoal(s, side, q.c, q.r)
        const fwd = (u - t0 + len) % len
        const score = 100 * gaps[side] + Math.min(fwd, len - fwd)
        if (score < near) { near = score; goal = u }
      }
    }
  }
  const plan = []
  const fwd = (goal - t0 + len) % len
  const dir = fwd <= len / 2 ? 1 : -1
  const n = Math.min(AI_PLA_GHOST_STEPS, dir > 0 ? fwd : len - fwd)
  for (let k = 0; k < n; k++) {
    const side = arcRimPos(s, (t0 + dir * k + len) % len)[2]
    const v = AI_RIM_TANGENT[side]
    for (let d = 0; d < DIRS.length; d++) if (DIRS[d][0] === v[0] * dir && DIRS[d][1] === v[1] * dir) plan.push(d)
  }
  if (fire) plan.push(AI_ACT_BOMB)
  plan.push(AI_ACT_END)
  return plan
}

// Plateau : seul le robot dont c'est le tour réfléchit, puis rejoue son plan ; un nouveau tour remet sa fiche à zéro.
// Un revenant (A7) n'a rien à chercher : son plan se fait d'un coup, puis se rejoue comme celui d'un vivant.
function aiPlateauStep(s, a, id, lvl, bars) {
  const slot = aiSlot(s, a, id)
  const t = a.turn
  const ghost = aiPlaGhost(s, id)
  const mine = t && t.player && t.player.id === id && !t.resolving && s.phase === PH_PLAY && (s.pl[id].alive || !!ghost)
  if (!mine) {
    slot.think = 0
    // Le plan d'un tour fini ne doit pas servir au suivant : bot est appelé avant update, il appuierait encore.
    if (!(t && t.player && t.player.id === id)) { slot.plan = []; slot.prev = null }
    return
  }
  if (slot.turn !== t.number) {
    slot.turn = t.number
    slot.plan = []
    slot.i = 0
    slot.sims = 0
    slot.best = -1
    slot.seqs = []
    slot.vis = []
    slot.sum = []
    slot.prev = null
    slot.wait = 0
    slot.steps = 0
    slot.again = false
    slot.think = 0.01
  }
  if (slot.plan.length > 0) aiPlateauTrack(s, a, id, lvl, bars)
  else if (!ghost) aiPlateauThink(s, a, id, lvl, bars)
  else {
    slot.plan = aiPlateauGhost(s, a, id, lvl)
    slot.i = 0
    slot.think = 0
    slot.wait = AI_PRESS_GAP
    slot.prev = null
    slot.idle = 0
  }
}

// Appelée par update à chaque pas (DESIGN §11.2) : toute la recherche vit ici et dans s.ai.
function aiThink(s, a) {
  let bars = null
  for (let id = 0; id < a.players.length && id < s.pl.length; id++) {
    const lvl = aiLevel(a, id)
    if (lvl === 0) continue
    if (s.v !== 'plateau') { aiRtStep(s, a, id, lvl); continue }
    if (bars === null) bars = rulBarCells(s)
    aiPlateauStep(s, a, id, lvl, bars)
  }
}

// Appelée par bot (DESIGN §11.2) : lit la fiche préparée par aiThink, ne modifie rien.
function aiInput(s, p, a) {
  const neutral = { x: 0, y: 0, a: false, b: false }
  const slot = s.ai[p.id]
  const me = s.pl[p.id]
  if (!slot || !me || s.phase !== PH_PLAY) return neutral
  if (s.v === 'plateau') {
    const t = a.turn
    if (!t || !t.player || t.player.id !== p.id || slot.turn !== t.number) return neutral
    if (!slot.plan || slot.i >= slot.plan.length || slot.wait > 0 || slot.prev === null || me.anim > 0) return neutral
    // Pas en cours ou commandes en attente (module plateau : s.plaMove, s.plaQueue) : une glissade dure plusieurs cases,
    // un appui pendant ce temps poserait le pétard en chemin, pas là où le plan l'a pesé.
    if (s.plaMove || (s.plaQueue && s.plaQueue.length > 0)) return neutral
    if (slot.idle % 4 >= 2) return neutral
    const act = slot.plan[slot.i]
    if (act === AI_ACT_BOMB) return { x: 0, y: 0, a: true, b: false }
    if (act === AI_ACT_END) return { x: 0, y: 0, a: false, b: true }
    return { x: DIRS[act][0], y: DIRS[act][1], a: false, b: false }
  }
  if (me.ghost) return { x: slot.gx || 0, y: slot.gy || 0, a: false, b: slot.push === true }
  if (!me.alive) return neutral
  return aiRtSteer(s, me, slot)
}

// Croix vers le centre de la case visée : on s'aligne d'abord sur l'axe de la case courante, puis on avance ; sous un
// pas de vitesse du but, on lâche la croix pour ne pas osciller autour du centre.
function aiRtSteer(s, me, slot) {
  const out = { x: 0, y: 0, a: slot.bomb === true, b: slot.push === true || slot.catchB === true }
  // Poussée décidée en danger (aiRtDecide) : face au pétard, le pas bute mais p.dir le suit, et B pousse.
  if (slot.push === true && slot.pushDir >= 0) { out.x = DIRS[slot.pushDir][0]; out.y = DIRS[slot.pushDir][1]; return out }
  if (slot.tc < 0) return out
  const near = Math.max(AI_STEER_MIN, me.speed / FPS * AI_STEER_FRAC)
  const dx = slot.tc - me.x
  const dy = slot.tr - me.y
  if (Math.abs(dx) > near) {
    if (Math.abs(me.y - me.r) > AI_CENTER_EPS) out.y = me.r > me.y ? 1 : -1
    else out.x = dx > 0 ? 1 : -1
  } else if (Math.abs(dy) > near) {
    if (Math.abs(me.x - me.c) > AI_CENTER_EPS) out.x = me.c > me.x ? 1 : -1
    else out.y = dy > 0 ? 1 : -1
  }
  return out
}

// ===== Dessin (DESIGN §1, §9) : tout draw, en rendu plat (SPEC §6.1), qui lit l'état sans l'écrire (A8) =====
// NOTE 2026-11 : coût mesuré au validateur : un caractère de texte 9 à 30 µs, un g.tag 200 µs, un rectangle 0,4 µs :
// formes simples, peu de traits, du texte pour les seuls chiffres et pseudos qui comptent.

// Proportions, en fraction de case (pétardier, pétard, objet) : lisibles de 13 px (8 joueurs) à 21 px (Plateau à 2).
const DRW_BODY_RX = 0.4
const DRW_BODY_RY = 0.34
const DRW_BOMB_R = 0.34
const DRW_ITEM_R = 0.34
const DRW_SHADOW_ALPHA = 0.3
const DRW_SHADOW_DX = 0.09
const DRW_WHITE = '#ffffff'
const DRW_NIGHT = '#151a33'
const DRW_RIM = '#1d2347'
const DRW_RIM2 = '#343e78'
const DRW_SOOT = '#3a3d4f'
// Liseré en piste : épaisseur de la bordure claire, longueur d'un tiret en fraction de case.
const DRW_TRACK_EDGE = 0.7
const DRW_TRACK_DASH = 0.45
const DRW_BELLY_MIX = 0.55
const DRW_BREATH = 2.2
const DRW_SPARK_HZ = 9
const DRW_FLOAT = 1.6
const DRW_BLINK = 3.4
const DRW_INV_HZ = 8
const DRW_FLAME_T = Math.round(FLAME_SECONDS * FPS)
const DRW_FUSE_REF = Math.round(FUSE_RT * FPS)

function drwRgb(hex) {
  const n = parseInt(String(hex).slice(1, 7), 16)
  if (String(hex).charAt(0) !== '#' || !isFinite(n)) return [255, 255, 255]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function drwMix(c1, c2, t) {
  const p = drwRgb(c1)
  const q = drwRgb(c2)
  let out = '#'
  for (let k = 0; k < 3; k++) {
    const v = Math.max(0, Math.min(255, Math.round(p[k] + (q[k] - p[k]) * t)))
    out += (v < 16 ? '0' : '') + v.toString(16)
  }
  return out
}

function drwShade(g, x, y, rx, ry) {
  g.alpha(DRW_SHADOW_ALPHA)
  g.ellipse(x, y, rx, ry, 'shadow')
  g.alpha(1)
}

function drwView(s, a) {
  const L = terLayout(s, a)
  const n = s.cols * s.rows
  const fl = new Array(n).fill(-1)
  for (let k = 0; k < s.flames.length; k++) {
    const f = s.flames[k]
    if (terIn(s, f.c, f.r)) fl[terIdx(s, f.c, f.r)] = k
  }
  // Pierres en train de tomber : drwEffects les dessine en chute, drwBlocks les laisse de côté.
  const fall = []
  for (let k = 0; k < s.fx.length; k++) {
    const f = s.fx[k]
    if (f.k === 'stone' && terIn(s, f.x, f.y)) fall.push(terIdx(s, f.x, f.y))
  }
  return { L: L, cell: L.cell, fl: fl, fall: fall, lead: drwLeader(s, a), turn: drwTurnId(s) }
}

// NOTE 2026-11 : joueur du tour en phase de jeu seulement : aux enjeux le tour du SDK tourne à vide, à la résolution
// les pétards parlent.
function drwTurnId(s) {
  if (s.v !== 'plateau' || s.phase !== PH_PLAY || !(s.plaCur >= 0) || !s.pl[s.plaCur]) return -1
  return s.plaCur
}

// NOTE 2026-11 : en Arcade, la couronne est une cible (A9) : lue dans s.arc.crown, comme la prime comptée.
function drwLeader(s, a) {
  if (s.v === 'arcade') return s.arc && s.arc.crown >= 0 && s.pl[s.arc.crown] ? s.arc.crown : -1
  let best = -1
  let most = 0
  let tie = false
  for (let id = 0; id < a.players.length; id++) {
    // NOTE 2026-11 : au Plateau, l'ordre de survie fait foi ; un joueur sorti ne porte plus la couronne.
    if (s.v === 'plateau' && (!s.pl[id] || !s.pl[id].alive)) continue
    const v = a.score(id)
    if (v > most) { most = v; best = id; tie = false } else if (v === most && v > 0) tie = true
  }
  return tie ? -1 : best
}

function drwAll(s, g, a) {
  g.clear('night')
  if (!s || !s.grid || !(s.cols > 0) || !(s.rows > 0)) { g.rect(0, a.top, a.W, a.H - a.top, 'night'); return }
  const v = drwView(s, a)
  drwBackdrop(s, g, a, v)
  // A8 : au coup de grâce, la cour seule se resserre ; panneaux, compteur et tableaux restent hors de la pile.
  const slow = drwSlow(s, a, v)
  if (slow) { g.push(); g.translate(slow.tx, slow.ty); g.scale(slow.z) }
  drwFloor(s, g, a, v)
  drwBelts(s, g, a, v)
  drwBlocks(s, g, a, v)
  drwItems(s, g, a, v)
  if (s.pit) drwPitFloor(s, g, a, v)
  drwStoneShadows(s, g, a, v)
  drwDropTargets(s, g, a, v)
  drwPortalWarn(s, g, a, v)
  if (v.turn >= 0) drwReach(s, g, a, v)
  drwFlames(s, g, a, v)
  drwBombs(s, g, a, v)
  if (drwAdv(s)) drwMonsters(s, g, a, v)
  // Le défi avant les pétardiers : un revenant du liseré du haut passe par-dessus.
  if (!drwAdv(s)) drwDare(s, g, a, v)
  drwPlayers(s, g, a, v)
  drwSeatFlags(s, g, a, v)
  drwEffects(s, g, a, v)
  drwCurtain(s, g, a, v)
  drwLives(s, g, a, v)
  // NOTE 2026-11 : pas de pseudos sous les tableaux (ils dépassaient du cadre) (B6).
  if (s.phase !== PH_STAKES && s.phase !== PH_BILAN && s.phase !== PH_OVER) drwTags(s, g, a, v)
  drwFuseDigits(s, g, a, v)
  drwStoneShadows(s, g, a, v, true)
  if (slow) { g.pop(); drwSlowBands(g, a, slow.band) }
  drwDuelNames(s, g, a, v)
  if (s.v === 'plateau') drwPanels(s, g, a, v)
  if (s.v === 'plateau') drwSens(s, g, a, v)
  if (!drwAdv(s)) drwCounter(s, g, a, v)
  else drwCoins(s, g, a, v)
  if (s.pit) { drwPitHud(s, g, a, v); drwPitCard(s, g, a, v) }
  if (s.phase === PH_STAKES) drwStakes(s, g, a)
  else if (s.phase === PH_BILAN || s.phase === PH_OVER) drwBilan(s, g, a)
}

// A8 : coup de grâce (s.arc.slow, s.plaSlow : { t, c, r }) : zoom jusqu'à SLOW_ZOOM, bandes noires au premier tiers.
// NOTE 2026-11 : centré sur la victime ramenée dans la zone utile, pour ne jamais montrer de bord vide.
function drwSlow(s, a, v) {
  const sl = s.v === 'arcade' ? s.arc && s.arc.slow : s.v === 'plateau' ? s.plaSlow : null
  if (!sl || !(sl.t > 0) || !terIn(s, sl.c, sl.r)) return null
  const full = s.v === 'plateau' ? PLA_SLOW : Math.round(SLOW_SECONDS * FPS)
  const e = 1 - Math.pow(1 - Math.min(1, 3 * a.clamp(1 - sl.t / full, 0, 1)), 2)
  const z = 1 + (SLOW_ZOOM - 1) * e
  // NOTE 2026-11 (F9) : centré sur la victime seule, le zoom poussait le vainqueur hors de l'écran (« BARTH ») ; on
  // vise le milieu des deux. Un DOUBLE KO, sans vainqueur, reste centré sur la victime.
  const w = sl.winner >= 0 && s.pl[sl.winner] ? s.pl[sl.winner] : null
  const vx = terCellX(v.L, sl.c)
  const vy = terCellY(v.L, sl.r)
  const fx = a.clamp(w ? (vx + drwPX(s, v, w)) / 2 : vx, 0, a.W)
  const fy = a.clamp(w ? (vy + drwPY(s, v, w)) / 2 : vy, a.top, a.H)
  return { z: z, tx: fx * (1 - z), ty: fy * (1 - z), band: DRW_SLOW_BAND * e }
}

const DRW_SLOW_BAND = 10
const DRW_BLACK = '#000000'

function drwSlowBands(g, a, h) {
  if (!(h >= 0.5)) return
  g.rect(0, a.top, a.W, h, DRW_BLACK)
  g.rect(0, a.H - h, a.W, h, DRW_BLACK)
}

// A8 : FACE A FACE : pseudos en grand, « VS », puis glissement vers leur g.tag. s.arc.duel ou s.plaDuel : pas
// restants (nombre ou { t }) ; un simple drapeau ne montre rien.
function drwDuelNames(s, g, a, v) {
  const d = s.v === 'arcade' ? s.arc && s.arc.duel : s.v === 'plateau' ? s.plaDuel : null
  const t = typeof d === 'number' ? d : d ? d.t : 0
  if (!(t > 0) || s.phase !== PH_PLAY) return
  const ids = []
  for (let id = 0; id < s.pl.length && id < a.players.length; id++) {
    if (s.pl[id] && s.pl[id].alive && !drwIsGhost(s, id)) ids.push(id)
  }
  if (ids.length !== 2) return
  if (drwPX(s, v, s.pl[ids[0]]) > drwPX(s, v, s.pl[ids[1]])) ids.reverse()
  const u = a.clamp(1 - t / Math.round(DUEL_NAMES_SECONDS * FPS), 0, 1)
  const k = u < 0.75 ? 0 : (u - 0.75) / 0.25
  // NOTE 2026-11 : au dernier tiers de la hauteur, pour ne pas couvrir l'annonce FACE A FACE du SDK.
  const cy = v.L.y + v.L.h * 0.72 - 6
  if (k < 0.5) g.text('VS', v.L.x + v.L.w / 2, cy + 2, 'band', { size: 1.2, align: 'center' })
  for (let n = 0; n < 2; n++) {
    const p = s.pl[ids[n]]
    const pl = a.players[ids[n]]
    const name = String(pl.name || '').slice(0, DRW_NAME_CHARS)
    const size = 1.6 - 0.6 * k
    const w = (name.length * 6 - 1) * size
    const x0 = v.L.x + v.L.w * (n === 0 ? 0.25 : 0.75)
    // G2, F9 : un pétardier du bord tirerait son pseudo hors de l'écran ou dans le bandeau ; il reste entier à l'image.
    const x = a.clamp(x0 + (drwPX(s, v, p) - x0) * k, w / 2 + 3, a.W - w / 2 - 3)
    const y = a.clamp(cy + (drwPY(s, v, p) - v.cell * TAG_DY - 2 - cy) * k, a.top + 3, a.H - 7 * size - 3)
    g.alpha(0.8)
    g.rect(x - w / 2 - 3, y - 2, w + 6, 7 * size + 4, 'shadow', 3)
    g.alpha(1)
    g.text(name, x, y, pl.color, { size: size, align: 'center' })
  }
}

// A14 : le défi sous la pastille du compteur, à la couleur du premier qui l'a relevé (or tant que personne).
function drwDare(s, g, a, v) {
  const d = s.dare
  if (!d || !(d.k >= 0) || !TECH_NAMES[d.k] || s.phase === PH_STAKES || s.phase === PH_BILAN || s.phase === PH_OVER) return
  const L = v.L
  const left = Math.ceil((s.deadline - s.n) / FPS)
  const falling = s.n >= s.deadline
  const pill = s.deadline > 0 && s.deadline < NO_DEADLINE && (s.v !== 'arcade' || falling || left <= DRW_PILL_SECONDS)
  const big = pill && s.v === 'arcade' && !falling && left >= 1 && left <= STONE_COUNT_SECONDS
  // NOTE 2026-11 : la ligne tombait dans la rangée du haut (pseudos, pétards, chiffres d'ombre) ; elle tient sur le
  // liseré, sous la bande du compteur (LAYOUT_TOP_BAND), et se tait pendant le grand compte, qui la recouvre.
  if (big) return
  const y = L.y - L.rim - 1
  const txt = 'DEFI : ' + TECH_NAMES[d.k]
  const w = (txt.length * 6 - 1) * 0.6 + 6
  g.alpha(0.75)
  g.rect(L.x + L.w / 2 - w / 2, y, w, 6.5, 'shadow', 2)
  g.alpha(1)
  g.text(txt, L.x + L.w / 2, y + 1.1, d.by >= 0 && a.players[d.by] ? a.players[d.by].color : 'band', { size: 0.6, align: 'center' })
}

// A11 : un pétard qui file vers un passage proche allume son portail de sortie à la couleur du pousseur (E11).
function drwPortalWarn(s, g, a, v) {
  if (!Array.isArray(s.portals) || !s.portals.length || Math.floor(a.t * 6) % 2 === 1) return
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    if (!(b.vx || b.vy) || !(b.kick >= 0) || !a.players[b.kick]) continue
    const c0 = Math.round(isFinite(b.x) ? b.x : b.c)
    const r0 = Math.round(isFinite(b.y) ? b.y : b.r)
    for (let d = 0; d <= 2; d++) {
      const c = c0 + Math.sign(b.vx || 0) * d
      const r = r0 + Math.sign(b.vy || 0) * d
      if (!terIn(s, c, r)) break
      const o = terPortalExit(s, c, r)
      if (!(o >= 0)) continue
      g.ring(terCellX(v.L, o % s.cols), terCellY(v.L, Math.floor(o / s.cols)), v.cell * 0.52, a.players[b.kick].color,
        Math.max(1, v.cell * 0.1))
      break
    }
  }
}

// A12 : cible rouge à 3 Hz où tombera le pétard d'une dalle-canon (s.drops : { i, t }) ; l'Aventure a s.adv.drops.
function drwDropTargets(s, g, a, v) {
  if (!Array.isArray(s.drops) || !s.drops.length || Math.floor(a.t * 6) % 2 === 1) return
  const cs = v.cell
  const w = Math.max(1, cs * 0.08)
  for (let k = 0; k < s.drops.length; k++) {
    const i = s.drops[k] ? s.drops[k].i : -1
    if (!(i >= 0 && i < s.cols * s.rows)) continue
    const x = terCellX(v.L, i % s.cols)
    const y = terCellY(v.L, Math.floor(i / s.cols))
    g.ring(x, y, cs * 0.4, 'trap', w)
    g.rect(x - cs * 0.3, y - w / 2, cs * 0.6, w, 'trap')
    g.rect(x - w / 2, y - cs * 0.3, w, cs * 0.6, 'trap')
  }
}

// Secondes sous lesquelles l'Arcade montre la pastille du compteur (drwCounter, drwDare).
const DRW_PILL_SECONDS = 30
// La prime (A9) se lit dans ARC_BOUNTY, la valeur que l'arcade compte (arcBounty) : une seule vérité.
const DRW_BOUNTY = 'PRIME ' + ARC_BOUNTY

// A9 : bandeau doré sous le pseudo du couronné.
function drwBountyTag(g, a, x, y) {
  const yy = y + 7 + Math.sin(a.t * 3) * 0.6
  g.rect(x - 15.5, yy, 31, 6.5, 'shadow', 2)
  g.rect(x - 14.5, yy + 0.5, 29, 5.5, 'band', 2)
  g.text(DRW_BOUNTY, x, yy + 1.3, 'night', { size: 0.55, align: 'center' })
}

// Décision du propriétaire (2026-11-29) : étiquette REVENANT sous le pseudo tant qu'il l'est, comme la prime du
// couronné (drwBountyTag), au violet des pétards de revenant (b.ghost). y : celui du pseudo.
const DRW_GHOST_TAG = 'REVENANT'
const DRW_GHOST_TAG_H = 7
const DRW_GHOST_TAG_W = 31
function drwGhostTag(g, x, y) {
  g.rect(x - DRW_GHOST_TAG_W / 2, y + 6, DRW_GHOST_TAG_W, 6.5, 'shadow', 2)
  g.rect(x - DRW_GHOST_TAG_W / 2 + 1, y + 6.5, DRW_GHOST_TAG_W - 2, 5.5, 'portal', 2)
  g.text(DRW_GHOST_TAG, x, y + 7.3, 'night', { size: 0.55, align: 'center' })
}

// Bas d'un pseudo et bas de l'étiquette REVENANT sous lui, comptés depuis le y du pseudo ; crans essayés par drwFreeRow.
const DRW_TAG_LOW = 4
const DRW_GHOST_TAG_LOW = 12.5
const DRW_TAG_TRIES = 8

// Premier cran libre de 10 px pour un pseudo, en montant d'abord, puis en descendant, sans sortir de [minY, maxY]. Un
// bloc posé vaut { x, y, w, low } : du haut du pseudo (y - 4) à y + low ; sans low (pétards du Plateau), un pseudo.
// NOTE 2026-11 : l'ancienne boucle repartait du pseudo heurté et oscillait entre deux crans pris dès qu'un revenant
// portait son étiquette (rendu d'Arcade à 8, 2026-11-30) ; et l'étiquette, poussée de deux crans sous un revenant du
// liseré du bas, sortait de l'écran (G2 au validateur). Sans cran libre, le pseudo garde sa place, comme avant.
function drwFreeRow(placed, x, y, w, low, minY, maxY) {
  const free = function (yy) {
    return placed.every(function (q) {
      const ql = q.low === undefined ? DRW_TAG_LOW : q.low
      return Math.abs(q.x - x) >= (q.w + w) / 2 + 4 || yy - 4 >= q.y + ql + 1 || q.y - 4 >= yy + low + 1
    })
  }
  if (free(y)) return y
  for (let n = 1; n <= DRW_TAG_TRIES; n++) {
    if (y - 10 * n >= minY && free(y - 10 * n)) return y - 10 * n
    if (y + 10 * n <= maxY && free(y + 10 * n)) return y + 10 * n
  }
  return y
}

// A7 : revenant du Plateau (s.plaGhost[id] : { t, cd, used, by }) ou null ; revenu en jeu, il n'en est plus un.
function drwPlaGhost(s, id) {
  if (s.v !== 'plateau' || !s.plaGhost) return null
  const p = s.pl[id]
  const rec = s.plaGhost[id]
  return p && rec && !p.alive ? rec : null
}

// Revenant, quel que soit le mode : p.ghost (Arcade, Aventure) ou fiche du Plateau.
function drwIsGhost(s, id) {
  const p = s.pl[id]
  return !!p && (p.ghost === true || !!drwPlaGhost(s, id))
}

// Point du liseré d'un revenant du Plateau, [x, y] en cases (même liseré que l'Arcade, arcRimPos) ; null sinon.
function drwPlaRim(s, p) {
  const rec = s.v === 'plateau' ? drwPlaGhost(s, s.pl.indexOf(p)) : null
  if (!rec || !isFinite(rec.t)) return null
  return arcRimPos(s, ((Math.round(rec.t) % arcRimLen(s)) + arcRimLen(s)) % arcRimLen(s))
}

// A7 : id a noirci un revenant pas encore vengé (s.plaGhost[j].by).
function drwMarked(s, id) {
  if (s.v !== 'plateau' || !s.plaGhost) return false
  for (let j = 0; j < s.pl.length; j++) if (j !== id && s.plaGhost[j] && s.plaGhost[j].by === id) return true
  return false
}

// A3 : drapeaux des places pendant la carte « MANCHE n ». NOTE 2026-11 : à la première manche, l'écran des enjeux
// couvre la carte : ils restent une seconde au départ de l'action.
function drwSeatFlags(s, g, a, v) {
  if (s.v !== 'arcade' || !(s.n === 0 || (a.round <= 1 && s.n < FPS))) return
  const cs = v.cell
  const fade = s.n === 0 ? 1 : 1 - s.n / FPS
  for (let id = 0; id < s.pl.length; id++) {
    const p = s.pl[id]
    const pl = a.players[id]
    if (!p || !pl || !p.alive || !isFinite(p.c) || !isFinite(p.r)) continue
    // NOTE 2026-11 : la carte du noyau assombrit le terrain : place cerclée et drapeau plus grand.
    const cx = terCellX(v.L, p.c)
    const cy = terCellY(v.L, p.r)
    const x = cx + cs * 0.28
    const wave = Math.sin(a.t * 5 + id) * cs * 0.05
    // Rangée du haut : le pseudo est posé sur le drapeau ; il pend alors sous la case (A3).
    const fy = p.r === 0 ? cy + cs * 0.05 : cy - cs * 0.95
    g.alpha(fade)
    g.ring(cx, cy, cs * 0.5, pl.color, Math.max(1, cs * 0.09))
    g.rect(x, fy, Math.max(1, cs * 0.08), cs * 0.9, 'ink')
    g.rect(x + cs * 0.08, fy + wave, cs * 0.5, cs * 0.32, pl.color, cs * 0.05)
    g.alpha(1)
  }
}

// ===== Fond et sol =====
const DRW_STARS = [[0.04, 0.2], [0.12, 0.45], [0.07, 0.72], [0.15, 0.9], [0.9, 0.18], [0.96, 0.4], [0.86, 0.66],
  [0.93, 0.88], [0.03, 0.55], [0.97, 0.6]]
const DRW_FIREWORK = 2.6
const DRW_FIREWORK_RAYS = 8

function drwBackdrop(s, g, a, v) {
  const L = v.L
  const side = L.x - L.rim
  for (let k = 0; k < DRW_STARS.length; k++) {
    const x = DRW_STARS[k][0] * a.W
    if (x > side - 3 && x < a.W - side + 3) continue
    g.alpha(0.35 + 0.3 * Math.sin(a.t * 1.3 + k * 2.1))
    g.circle(x, a.top + DRW_STARS[k][1] * (a.H - a.top), 0.7, 'ink')
  }
  g.alpha(1)
  if (s.v !== 'plateau' && side > 24) drwFirework(g, a, side)
  const r = L.rim
  g.alpha(DRW_SHADOW_ALPHA)
  g.rect(L.x - r + 2, L.y - r + 3, L.w + 2 * r, L.h + 2 * r, 'shadow', 4)
  g.alpha(1)
  // Revenants (décision du propriétaire, 2026-11-29) : le liseré se lit comme une piste, le couloir où ils courent :
  // bordure claire au dehors et un tiret par case au milieu, à la place des joints de pierre d'avant.
  g.rect(L.x - r, L.y - r, L.w + 2 * r, L.h + 2 * r, DRW_RIM2, 4)
  g.rect(L.x - r + DRW_TRACK_EDGE, L.y - r + DRW_TRACK_EDGE, L.w + 2 * r - 2 * DRW_TRACK_EDGE,
    L.h + 2 * r - 2 * DRW_TRACK_EDGE, DRW_RIM, 4 - DRW_TRACK_EDGE)
  const dash = L.cell * DRW_TRACK_DASH
  for (let c = 0; c < s.cols; c++) {
    const x = L.x + (c + 0.5) * L.cell - dash / 2
    g.rect(x, L.y - r / 2 - 0.4, dash, 0.8, 'capital')
    g.rect(x, L.y + L.h + r / 2 - 0.4, dash, 0.8, 'capital')
  }
  for (let rr = 0; rr < s.rows; rr++) {
    const y = L.y + (rr + 0.5) * L.cell - dash / 2
    g.rect(L.x - r / 2 - 0.4, y, 0.8, dash, 'capital')
    g.rect(L.x + L.w + r / 2 - 0.4, y, 0.8, dash, 'capital')
  }
  g.rect(L.x - 1, L.y - 1, L.w + 2, L.h + 2, 'shadow')
}

function drwFirework(g, a, side) {
  const k = Math.floor(a.t / DRW_FIREWORK)
  const u = (a.t - k * DRW_FIREWORK) / DRW_FIREWORK
  if (u > 0.55) return
  const x = (k % 2 === 0 ? 0.45 : a.W / side - 0.45) * side
  const y = a.top + 18 + (k * 37) % 60
  const tones = ['band', 'fire', 'portal', 'ice']
  const tone = tones[k % tones.length]
  const rad = 4 + u * 22
  g.alpha(Math.max(0, 0.75 - u * 1.3))
  for (let i = 0; i < DRW_FIREWORK_RAYS; i++) {
    const ang = i * Math.PI * 2 / DRW_FIREWORK_RAYS + k
    g.circle(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, 1.1, tone)
  }
  g.alpha(1)
}

function drwFloor(s, g, a, v) {
  const L = v.L
  const cs = v.cell
  g.rect(L.x, L.y, L.w, L.h, 'pave')
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const i = terIdx(s, c, r)
      const x = L.x + c * cs
      const y = L.y + r * cs
      if ((c + r) % 2 === 1) g.rect(x, y, cs, cs, 'pave2')
      const fl = s.floor[i]
      if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) continue
      if (terIce(s, c, r)) {
        g.alpha(0.22)
        g.rect(x, y, cs, cs, 'ice')
        g.alpha(0.5)
        if ((c * 3 + r) % 4 === 0) g.poly([[x + cs * 0.2, y + cs * 0.75], [x + cs * 0.55, y + cs * 0.2], [x + cs * 0.68, y + cs * 0.2], [x + cs * 0.33, y + cs * 0.75]], DRW_WHITE)
        g.alpha(1)
      }
      if (fl === FLOOR_PASSAGE) drwPortal(g, a, x + cs / 2, y + cs / 2, cs, drwClash(a, DRW_PORTAL_CLASH) ? 'ice' : 'portal')
      else if (fl === FLOOR_TRAP) {
        g.rect(x + cs * 0.14, y + cs * 0.14, cs * 0.72, cs * 0.72, DRW_TRAP_DARK, cs * 0.12)
        g.circle(x + cs / 2, y + cs / 2, cs * 0.2, 'trap')
        g.circle(x + cs / 2, y + cs / 2, cs * 0.09, DRW_TRAP_HOLE)
      } else if (fl === FLOOR_BAR) drwBar(s, g, c, r, x, y, cs)
      else if (fl === FLOOR_EXIT) drwExit(s, g, a, x + cs / 2, y + cs / 2, cs)
    }
  }
}

const DRW_TRAP_DARK = '#863c42'
const DRW_TRAP_HOLE = '#67333e'
const DRW_IRON_DARK = '#5d6676'
const DRW_ICE_DARK = '#7599b1'
const DRW_STONE_HI = '#a7abbe'
const DRW_STONE_DARK = '#5b6079'
const DRW_BARREL_EVERY = 6

function drwPortal(g, a, x, y, cs, tone) {
  g.circle(x, y, cs * 0.42, tone)
  g.circle(x, y, cs * 0.32, 'night')
  g.alpha(0.55)
  g.circle(x, y, cs * (0.17 + 0.05 * Math.sin(a.t * 4)), tone)
  g.alpha(1)
  for (let k = 0; k < 3; k++) {
    const ang = a.t * 2.5 + k * 2.094
    g.circle(x + Math.cos(ang) * cs * 0.25, y + Math.sin(ang) * cs * 0.25, cs * 0.05, 'ink')
  }
}

function drwBar(s, g, c, r, x, y, cs) {
  const w = cs * 0.24
  const cx = x + cs / 2
  const cy = y + cs / 2
  if (terIn(s, c + 1, r) && s.floor[terIdx(s, c + 1, r)] === FLOOR_BAR) g.rect(cx, cy - w / 2, cs, w, 'iron')
  if (terIn(s, c, r + 1) && s.floor[terIdx(s, c, r + 1)] === FLOOR_BAR) g.rect(cx - w / 2, cy, w, cs, 'iron')
  g.rect(cx - w * 0.85, cy - w * 0.85, w * 1.7, w * 1.7, 'iron', w * 0.4)
  g.circle(cx, cy, w * 0.38, DRW_IRON_DARK)
}

function drwExit(s, g, a, x, y, cs) {
  if (s.adv && s.adv.exitOpen) {
    g.glow(true)
    drwPortal(g, a, x, y, cs * 1.12, 'band')
    g.glow(false)
    return
  }
  g.rect(x - cs * 0.4, y - cs * 0.4, cs * 0.8, cs * 0.8, 'column', cs * 0.14)
  for (let k = 0; k < 3; k++) g.rect(x - cs * 0.27 + k * cs * 0.21, y - cs * 0.3, cs * 0.1, cs * 0.6, 'night')
}

// NOTE 2026-11 : B5 : une caisse ou un passage ne prend pas la teinte d'un joueur présent ; elle repasse au bois.
const DRW_THEME_CLASH = { amethyste: '#9945ff', lagon: '#00f5ff', brique: '#ff6b35' }
const DRW_PORTAL_CLASH = '#9945ff'

function drwClash(a, color) {
  if (!color) return false
  for (let i = 0; i < a.players.length; i++) if (a.players[i].color === color) return true
  return false
}

function drwBlocks(s, g, a, v) {
  const L = v.L
  const cs = v.cell
  const crate = drwClash(a, DRW_THEME_CLASH[s.theme]) ? THEME_CRATE.bois : THEME_CRATE[s.theme] || THEME_CRATE.bois
  const hi = drwMix(crate[0], DRW_WHITE, 0.28)
  const d = cs * DRW_SHADOW_DX
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const cell = s.grid[terIdx(s, c, r)]
      if (cell === CELL_FLOOR) continue
      const x = L.x + c * cs
      const y = L.y + r * cs
      g.alpha(DRW_SHADOW_ALPHA)
      g.rect(x + d, y + d * 1.4, cs, cs, 'shadow', cs * 0.14)
      g.alpha(1)
      if (cell === CELL_PILLAR) drwPillar(g, x, y, cs, s.terrain && s.terrain.ice && !terIsPillarSpot(c, r))
      else if (cell === CELL_STONE) { if (v.fall.indexOf(terIdx(s, c, r)) < 0) drwStoneBlock(g, x, y, cs) }
      else if ((c * 7 + r * 13) % DRW_BARREL_EVERY === 0) drwBarrel(g, x, y, cs, crate)
      else drwCrate(g, x, y, cs, crate, hi)
    }
  }
}

function drwPillar(g, x, y, cs, ice) {
  g.rect(x, y, cs, cs, ice ? DRW_ICE_DARK : 'column', cs * 0.12)
  g.rect(x + cs * 0.08, y + cs * 0.06, cs * 0.84, cs * 0.68, ice ? 'ice' : 'capital', cs * 0.1)
  if (ice) g.poly([[x + cs * 0.2, y + cs * 0.6], [x + cs * 0.5, y + cs * 0.14], [x + cs * 0.64, y + cs * 0.14], [x + cs * 0.34, y + cs * 0.6]], DRW_WHITE)
  else g.rect(x + cs * 0.3, y + cs * 0.24, cs * 0.4, cs * 0.3, 'column', cs * 0.06)
}

function drwStoneBlock(g, x, y, cs) {
  g.rect(x + cs * 0.03, y + cs * 0.03, cs * 0.94, cs * 0.94, 'stone', cs * 0.16)
  g.rect(x + cs * 0.1, y + cs * 0.08, cs * 0.8, cs * 0.34, DRW_STONE_HI, cs * 0.1)
  g.poly([[x + cs * 0.28, y + cs * 0.5], [x + cs * 0.46, y + cs * 0.62], [x + cs * 0.4, y + cs * 0.86], [x + cs * 0.36, y + cs * 0.64]], DRW_STONE_DARK)
}

function drwCrate(g, x, y, cs, crate, hi) {
  g.rect(x + cs * 0.05, y + cs * 0.05, cs * 0.9, cs * 0.9, crate[1], cs * 0.1)
  g.rect(x + cs * 0.15, y + cs * 0.15, cs * 0.7, cs * 0.7, crate[0], cs * 0.05)
  g.rect(x + cs * 0.15, y + cs * 0.15, cs * 0.7, cs * 0.09, hi)
  g.poly([[x + cs * 0.15, y + cs * 0.71], [x + cs * 0.71, y + cs * 0.15], [x + cs * 0.85, y + cs * 0.29], [x + cs * 0.29, y + cs * 0.85]], crate[1])
}

function drwBarrel(g, x, y, cs, crate) {
  g.rect(x + cs * 0.1, y + cs * 0.05, cs * 0.8, cs * 0.9, crate[1], cs * 0.32)
  g.rect(x + cs * 0.17, y + cs * 0.1, cs * 0.66, cs * 0.8, crate[0], cs * 0.27)
  g.rect(x + cs * 0.12, y + cs * 0.28, cs * 0.76, cs * 0.09, crate[1])
  g.rect(x + cs * 0.12, y + cs * 0.63, cs * 0.76, cs * 0.09, crate[1])
  g.circle(x + cs * 0.5, y + cs * 0.5, cs * 0.08, 'band')
}

// A19 : au Plateau, butin porté par un tapis et encore en route vers la case i : [c, r] glissés depuis sa case d'avant
// (s.plaBelt.moves, s.plaBelt.k de 0 à 1, tenus par le plateau), ou null. Joueurs et pétards glissent par leurs x, y.
function drwBeltSlide(s, i) {
  const B = s.v === 'plateau' ? s.plaBelt : null
  if (!B || !Array.isArray(B.moves) || B.k >= 1) return null
  for (let j = 0; j < B.moves.length; j++) {
    const m = B.moves[j]
    if (m.k !== 'i' || m.to !== i) continue
    const k = B.k || 0
    const fc = m.from % s.cols
    const c = i % s.cols
    return [fc + (c - fc) * k, (m.from - fc) / s.cols + ((i - c) - (m.from - fc)) / s.cols * k]
  }
  return null
}

// ===== Objets (DESIGN §4.2) : jeton rond à la couleur de sens (rulTone), pictogramme sombre, signe + ou - =====
function drwItems(s, g, a, v) {
  const L = v.L
  const cs = v.cell
  const green = a.players.some(function (p) { return GREEN_PLAYERS.indexOf(p.color) >= 0 })
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const i = terIdx(s, c, r)
      const it = s.items[i]
      if (!it || s.grid[i] !== CELL_FLOOR) continue
      const bob = Math.sin(a.t * Math.PI * 2 / DRW_FLOAT + i) * cs * 0.05
      const tone = rulTone(s, a, it)
      const at = drwBeltSlide(s, i)
      const x = terCellX(L, at ? at[0] : c)
      const y = terCellY(L, at ? at[1] : r) + bob - cs * 0.03
      drwItem(g, it, tone, x, y, cs * DRW_ITEM_R, cs)
      // Un bonus vert reste vert (B5) ; cerclé de blanc, il ne se confond pas avec un joueur vert.
      if (tone === 'good' && green) g.arc(x, y, cs * DRW_ITEM_R + 0.6, 0, Math.PI * 2, DRW_WHITE, Math.max(0.8, cs * 0.06))
    }
  }
}

function drwItem(g, it, tone, x, y, R, cs) {
  if (cs > 0) {
    drwShade(g, x + R * 0.15, y + R * 1.15, R * 0.85, R * 0.3)
  }
  g.circle(x, y, R + Math.max(0.7, R * 0.14), 'shadow')
  g.circle(x, y, R, tone)
  g.alpha(0.55)
  g.circle(x - R * 0.42, y - R * 0.42, R * 0.18, DRW_WHITE)
  g.alpha(1)
  drwPicto(g, it, x, y, R * 0.92)
}

function drwPicto(g, it, x, y, R) {
  const ink = 'night'
  const plus = it === IT_BOMB || it === IT_RANGE || it === IT_MOVE
  const minus = it === IT_BOMB_DOWN || it === IT_RANGE_DOWN || it === IT_MOVE_DOWN
  if (it === IT_BOMB || it === IT_BOMB_DOWN || it === IT_SHORT || it === IT_LONG) {
    g.circle(x - R * 0.12, y + R * 0.14, R * 0.42, ink)
    g.rect(x + R * 0.08, y - R * 0.42, R * 0.16, R * 0.24, ink)
  }
  if (it === IT_RANGE || it === IT_RANGE_DOWN) {
    g.rect(x - R * 0.62, y - R * 0.13, R * 1.04, R * 0.26, ink, R * 0.12)
    g.rect(x - R * 0.23, y - R * 0.52, R * 0.26, R * 1.04, ink, R * 0.12)
  }
  if (it === IT_MOVE || it === IT_MOVE_DOWN) {
    g.ellipse(x - R * 0.32, y + R * 0.22, R * 0.17, R * 0.3, ink)
    g.ellipse(x + R * 0.04, y - R * 0.18, R * 0.17, R * 0.3, ink)
  }
  if (it === IT_SHORT) {
    g.poly([[x + R * 0.28, y - R * 0.05], [x + R * 0.62, y + R * 0.2], [x + R * 0.28, y + R * 0.45]], ink)
  }
  if (it === IT_LONG) {
    g.circle(x + R * 0.36, y - R * 0.52, R * 0.09, ink)
    g.circle(x + R * 0.56, y - R * 0.3, R * 0.09, ink)
    g.circle(x + R * 0.62, y - R * 0.02, R * 0.09, ink)
  }
  if (it === IT_LIFE || it === IT_LIFE_DOWN) drwHeart(g, x, y + R * 0.05, R * 0.62, ink)
  if (it === IT_LIFE_DOWN) g.poly([[x - R * 0.05, y - R * 0.4], [x + R * 0.12, y - R * 0.05], [x - R * 0.06, y + R * 0.1], [x + R * 0.08, y + R * 0.5], [x - R * 0.16, y + R * 0.1], [x + R * 0.02, y - R * 0.05]], DRW_WHITE)
  if (it === IT_DEATH) {
    g.rect(x - R * 0.42, y - R * 0.55, R * 0.84, R * 0.62, ink, R * 0.14)
    g.poly([[x - R * 0.3, y + R * 0.15], [x + R * 0.3, y + R * 0.15], [x, y + R * 0.6]], ink)
  }
  if (it === IT_PUSH) {
    g.rect(x - R * 0.62, y - R * 0.11, R * 0.6, R * 0.22, ink)
    g.poly([[x - R * 0.08, y - R * 0.34], [x + R * 0.22, y], [x - R * 0.08, y + R * 0.34]], ink)
    g.circle(x + R * 0.46, y, R * 0.2, ink)
  }
  if (plus || minus) {
    const sx = x + R * 0.48
    const sy = y - R * 0.42
    g.rect(sx - R * 0.24, sy - R * 0.08, R * 0.48, R * 0.16, ink)
    if (plus) g.rect(sx - R * 0.08, sy - R * 0.24, R * 0.16, R * 0.48, ink)
  }
}

function drwHeart(g, x, y, k, color) {
  g.circle(x - k * 0.45, y - k * 0.22, k * 0.5, color)
  g.circle(x + k * 0.45, y - k * 0.22, k * 0.5, color)
  g.poly([[x - k * 0.93, y - k * 0.08], [x + k * 0.93, y - k * 0.08], [x, y + k * 0.85]], color)
}

// ===== Flammes (DESIGN §1) : rayons de feu d'artifice, bord orange, cœur crème, étoiles au bout =====
// Deux passes (bords, puis cœurs) pour que les rayons de cases voisines se raccordent sans couture.
function drwFlames(s, g, a, v) {
  if (s.flames.length === 0) return
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < s.flames.length; k++) drwFlame(s, g, a, v, s.flames[k], pass)
  }
}

function drwFlameAt(s, v, c, r) {
  return terIn(s, c, r) && v.fl[terIdx(s, c, r)] >= 0
}

function drwFlame(s, g, a, v, f, pass) {
  const cs = v.cell
  const u = a.clamp(f.t / DRW_FLAME_T, 0, 1)
  const grow = u > 0.85 ? 0.75 + (1 - u) * 1.6 : 0.55 + 0.45 * (u / 0.85)
  const wd = cs * (pass === 0 ? 0.8 : 0.42) * grow
  const tone = pass === 0 ? 'fire' : f.co ? 'band' : 'fire2'
  const x = terCellX(v.L, f.c)
  const y = terCellY(v.L, f.r)
  const near = [drwFlameAt(s, v, f.c + 1, f.r), drwFlameAt(s, v, f.c - 1, f.r), drwFlameAt(s, v, f.c, f.r + 1),
    drwFlameAt(s, v, f.c, f.r - 1)]
  let links = 0
  for (let d = 0; d < 4; d++) {
    if (!near[d]) continue
    links += 1
    const dx = DIRS[d][0]
    const dy = DIRS[d][1]
    if (dx !== 0) g.rect(dx > 0 ? x : x - cs / 2 - 0.3, y - wd / 2, cs / 2 + 0.3, wd, tone)
    else g.rect(x - wd / 2, dy > 0 ? y : y - cs / 2 - 0.3, wd, cs / 2 + 0.3, tone)
  }
  if (f.kind === 3) g.rect(x - cs * 0.42 * grow, y - cs * 0.42 * grow, cs * 0.84 * grow, cs * 0.84 * grow, tone, cs * 0.2)
  else g.circle(x, y, wd * (f.kind === 0 ? 0.68 : 0.5), tone)
  if (pass === 1 && links <= 1 && f.kind !== 3) {
    let tx = x
    let ty = y
    for (let d = 0; d < 4; d++) {
      if (near[d]) { tx = x - DIRS[d][0] * cs * 0.32; ty = y - DIRS[d][1] * cs * 0.32 }
    }
    // A10 : la flamme d'une technique (f.tk) signe son auteur (f.o) : l'étoile prend sa couleur.
    const by = f.tk && f.o >= 0 && a.players[f.o] ? a.players[f.o].color : 'fire2'
    drwStar(g, tx, ty, cs * 0.26 * grow, a.t * 5 + f.c, by)
  }
}

function drwStar(g, x, y, R, turn, color) {
  const pts = []
  for (let k = 0; k < 8; k++) {
    const ang = turn + k * Math.PI / 4
    const rr = k % 2 === 0 ? R : R * 0.38
    pts.push([x + Math.cos(ang) * rr, y + Math.sin(ang) * rr])
  }
  g.poly(pts, color)
}

// ===== Pétards royaux (DESIGN §1) =====
// Temps réel : l'anneau se vide sur b.fuse0 (mèche de départ), pour qu'une mèche courte ou longue se lise pleine à
// la pose. Bandeau rouge : pétard de dalle (sans poseur) ; violet : pétard de revenant (b.ghost).
function drwBombs(s, g, a, v) {
  for (let k = 0; k < s.bombs.length; k++) drwBomb(s, g, a, v, s.bombs[k], k)
}

// Plateau (A5) : qui fait partir le k-ième pétard à la fin de son tour (s.plaLast) ; -1 si la liste ne correspond
// plus aux pétards (pendant la résolution).
function drwLastOf(s, k) {
  const L = s.plaLast
  if (s.v !== 'plateau' || !Array.isArray(L) || L.length !== s.bombs.length) return -1
  const id = L[k]
  return id >= 0 && s.pl[id] ? id : -1
}

// NOTE 2026-11 : pastille à la couleur du poseur, contour qui clignote à 2 Hz pour les pétards qui partiront à la
// fin du tour en cours : l'ordre ne se compte plus de tête (A5).
function drwBomb(s, g, a, v, b, k) {
  const last = drwLastOf(s, k)
  if (last >= 0 && a.players[last]) {
    const pr = v.cell * 0.12
    const px = terCellX(v.L, isFinite(b.x) ? b.x : b.c)
    const py = terCellY(v.L, isFinite(b.y) ? b.y : b.r) + v.cell * (0.04 + DRW_BOMB_R) + pr * 0.6
    g.circle(px, py, pr + Math.max(0.6, v.cell * 0.03), 'shadow')
    g.circle(px, py, pr, a.players[last].color)
  }
  const mine = last >= 0 && last === v.turn && Math.floor(a.t * 4) % 2 === 0
  const cs = v.cell
  const turns = s.v === 'plateau'
  const total = Math.max(b.fuse0 > 0 ? b.fuse0 : DRW_FUSE_REF, b.fuse, 1)
  const frac = turns ? 1 : a.clamp(b.fuse / total, 0, 1)
  const urgent = turns ? b.fuse <= 1 || b.lit >= 0 : frac < 0.3
  const pace = urgent ? 16 : 5 + 6 * (1 - frac)
  const R = cs * DRW_BOMB_R * (1 + 0.06 * Math.sin(a.t * pace))
  const x = terCellX(v.L, isFinite(b.x) ? b.x : b.c)
  const y = terCellY(v.L, isFinite(b.y) ? b.y : b.r) + cs * 0.04
  drwShade(g, x + R * 0.2, y + R * 0.95, R * 0.95, R * 0.34)
  // A11 : la traînée d'un pétard qui file est à la couleur du pousseur (b.kick) ; sur la glace, où il ne s'use plus,
  // une longue traînée blanche dit qu'il ira jusqu'à la butée.
  if (b.vx || b.vy) {
    const sx = Math.sign(b.vx || 0)
    const sy = Math.sign(b.vy || 0)
    const kick = b.kick >= 0 && a.players[b.kick] ? a.players[b.kick].color : 'ink'
    const bc = Math.round(isFinite(b.x) ? b.x : b.c)
    const br = Math.round(isFinite(b.y) ? b.y : b.r)
    if (terIn(s, bc, br) && terIce(s, bc, br)) {
      g.alpha(0.4)
      g.rect(sx ? x - sx * cs * 0.4 - (sx > 0 ? cs * 1.2 : 0) : x - R * 0.15, sy ? y - sy * cs * 0.4 - (sy > 0 ? cs * 1.2 : 0) : y - R * 0.15,
        sx ? cs * 1.2 : R * 0.3, sy ? cs * 1.2 : R * 0.3, DRW_WHITE)
    }
    g.alpha(0.55)
    g.rect(x - sx * R * 1.9 - R * 0.5, y - sy * R * 1.9 - R * 0.12, R, R * 0.24, kick)
    g.alpha(1)
  }
  g.circle(x, y, R + Math.max(0.7, R * 0.12) * (mine ? 2.2 : 1), mine ? a.players[last].color : 'shadow')
  g.circle(x, y, R, 'bomb')
  g.rect(x - R * 0.9, y - R * 0.1, R * 1.8, R * 0.28, b.ghost ? 'portal' : b.owner === NO_OWNER ? 'trap' : 'band', R * 0.13)
  // NOTE 2026-11 (N9, T20) : la portée, figée à la pose, ne se voyait pas en temps réel, et les robots la lisaient
  // (aiRtDanger) ; au Plateau, le panneau dit celle du poseur : le chiffre ne sort que si le pétard en a une autre.
  const owner = b.owner >= 0 ? s.pl[b.owner] : null
  if (turns ? !!owner && owner.range !== b.range : b.range > 1) {
    g.text(String(b.range), x, y - R * 1.6 - 3.5 * 0.55, 'ink', { size: 0.55, align: 'center' })
  }
  g.alpha(0.3)
  g.circle(x - R * 0.4, y - R * 0.42, R * 0.22, DRW_WHITE)
  g.alpha(1)
  g.rect(x + R * 0.32, y - R * 1.02, R * 0.36, R * 0.3, 'band', R * 0.08)
  const sx = x + R * 0.62 + Math.sin(a.t * 7) * R * 0.08
  const sy = y - R * 1.32
  g.line(x + R * 0.5, y - R * 1.0, sx, sy, 'fire2', Math.max(0.8, R * 0.12))
  const flick = Math.floor(a.t * DRW_SPARK_HZ + b.id) % 2
  drwStar(g, sx, sy, R * (flick ? 0.5 : 0.36), a.t * 9, flick ? 'fire2' : 'fire')
  // Au Plateau, le chiffre de mèche est posé plus tard, au-dessus des pseudos (drwFuseDigits).
  if (!turns) g.arc(x, y, R * 1.32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, urgent ? 'fire' : 'band', Math.max(1, cs * 0.08))
  if (b.lit >= 0 && Math.floor(a.t * 12) % 2 === 0) {
    g.alpha(0.5)
    g.circle(x, y, R, DRW_WHITE)
    g.alpha(1)
  }
}

// ===== Bouilles (DESIGN §1, SPEC K1 : rien d'un héros connu) =====
// o = { dir, walk (phase des pas, 0 à l'arrêt), robot, crown, soot, ghost, seed }.
function drwBouille(g, a, x, y, cs, color, o) {
  const rx = cs * DRW_BODY_RX
  const ry = cs * DRW_BODY_RY * (1 + 0.035 * Math.sin(a.t * Math.PI * 2 / DRW_BREATH + o.seed))
  const ol = Math.max(0.7, cs * 0.05)
  const body = o.soot ? DRW_SOOT : o.ghost ? drwMix(color, DRW_WHITE, 0.45) : color
  const dark = drwMix(body, DRW_NIGHT, 0.6)
  const yy = y + (o.walk ? Math.abs(Math.sin(o.walk)) * -cs * 0.05 : 0)
  if (o.ghost) {
    for (let k = -1; k <= 1; k++) g.circle(x + k * rx * 0.62, yy + ry * 0.8 + Math.sin(a.t * 6 + k) * cs * 0.03, rx * 0.36, body)
  } else {
    drwShade(g, x + rx * 0.12, y + ry * 1.12, rx * 0.95, ry * 0.32)
    const lift = o.walk ? Math.sin(o.walk) * cs * 0.06 : 0
    g.ellipse(x - rx * 0.48, y + ry * 0.92 - Math.max(0, lift), rx * 0.32, ry * 0.26, dark)
    g.ellipse(x + rx * 0.48, y + ry * 0.92 - Math.max(0, -lift), rx * 0.32, ry * 0.26, dark)
  }
  g.ellipse(x, yy, rx + ol, ry + ol, 'shadow')
  g.ellipse(x, yy, rx, ry, body)
  g.ellipse(x, yy + ry * 0.4, rx * 0.6, ry * 0.46, drwMix(body, DRW_WHITE, DRW_BELLY_MIX))
  const d = DIRS[o.dir >= 0 && o.dir < 4 ? o.dir : 2]
  const ex = d[0] * rx * 0.2
  const ey = -ry * 0.22 + d[1] * ry * 0.14
  if (o.robot) drwScreens(g, x + ex, yy + ey, rx, ry, d)
  else drwEyes(g, a, x + ex, yy + ey, rx, ry, d, o)
  if (o.robot) {
    g.rect(x + rx * 0.3, yy - ry - cs * 0.12, cs * 0.05, cs * 0.14, 'iron')
    g.rect(x + rx * 0.16, yy - ry - cs * 0.2, cs * 0.17, cs * 0.09, 'iron', cs * 0.02)
    g.rect(x + rx * 0.24, yy - ry - cs * 0.18, cs * 0.05, cs * 0.05, Math.floor(a.t * 2 + o.seed) % 2 ? 'band' : 'night')
  }
  if (o.crown) drwCrown(g, x - rx * 0.12, yy - ry * 0.86, cs)
}

function drwEyes(g, a, x, y, rx, ry, d, o) {
  const blink = o.soot || (a.t + o.seed * 0.7) % DRW_BLINK < 0.12
  for (let k = -1; k <= 1; k += 2) {
    const cx = x + k * rx * 0.34
    if (blink) {
      g.rect(cx - rx * 0.22, y - ry * 0.04, rx * 0.44, Math.max(0.6, ry * 0.1), 'night')
      continue
    }
    g.ellipse(cx, y, rx * 0.25, ry * 0.36, DRW_WHITE)
    g.circle(cx + d[0] * rx * 0.1, y + d[1] * ry * 0.13 + ry * 0.04, rx * 0.13, 'night')
  }
}

function drwScreens(g, x, y, rx, ry, d) {
  for (let k = -1; k <= 1; k += 2) {
    const cx = x + k * rx * 0.34
    g.rect(cx - rx * 0.24, y - ry * 0.26, rx * 0.48, ry * 0.52, 'night', rx * 0.1)
    g.rect(cx - rx * 0.15 + d[0] * rx * 0.05, y - ry * 0.05 + d[1] * ry * 0.08, rx * 0.3, ry * 0.12, DRW_WHITE)
  }
}

function drwCrown(g, x, y, cs) {
  const w = cs * 0.2
  const h = cs * 0.2
  g.poly([[x - w, y], [x - w * 1.1, y - h * 0.95], [x - w * 0.45, y - h * 0.5], [x, y - h * 1.1], [x + w * 0.45, y - h * 0.5],
    [x + w * 1.1, y - h * 0.95], [x + w, y]], 'band')
  g.circle(x, y - h * 0.28, cs * 0.04, 'bad')
}

// ===== Pétardiers sur le terrain =====
// Un revenant court sur le liseré (DESIGN §6) : sa case hors grille est ramenée au milieu de la pierre.
function drwAxis(L, u, n, start, len) {
  if (u >= 0 && u <= n - 1) return start + (u + 0.5) * L.cell
  const k = Math.min(1, u < 0 ? -u : u - n + 1)
  const inner = u < 0 ? start + 0.5 * L.cell : start + len - 0.5 * L.cell
  const outer = u < 0 ? start - L.rim / 2 : start + len + L.rim / 2
  return inner + (outer - inner) * k
}

function drwPX(s, v, p) {
  const rim = drwPlaRim(s, p)
  const fan = p.ghost && (p.y < 0 || p.y > s.rows - 1) ? drwFan(s, p) * v.cell : 0
  return drwAxis(v.L, rim ? rim[0] : isFinite(p.x) ? p.x : p.c, s.cols, v.L.x, v.L.w) + fan
}

// NOTE 2026-11 (B6) : à 8 en Arcade, cinq revenants s'empilaient au même point du liseré et une seule bouille se
// voyait sous une colonne de pseudos ; ils s'ouvrent en éventail le long de leur bord (dessin seul, l'état ne bouge
// pas). Rend le décalage en cases : 0, puis +0,55, -0,55, +1,1… selon les revenants déjà là.
function drwFan(s, p) {
  let k = 0
  for (let j = 0; j < s.pl.length && s.pl[j] !== p; j++) {
    const q = s.pl[j]
    if (q && q.ghost && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 0.6) k++
  }
  return k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55
}

function drwPY(s, v, p) {
  const rim = drwPlaRim(s, p)
  const fan = p.ghost && (p.x < 0 || p.x > s.cols - 1) ? drwFan(s, p) * v.cell : 0
  return drwAxis(v.L, rim ? rim[1] : isFinite(p.y) ? p.y : p.r, s.rows, v.L.y, v.L.h) + fan
}

// Sur le terrain : vivant ou revenant ; en Aventure, pas pendant les 2 s où un joueur touché attend son retour.
function drwShown(s, id) {
  const p = s.pl[id]
  if (!p || !(p.alive || drwIsGhost(s, id))) return false
  return !(drwAdv(s) && s.adv && s.adv.away && s.adv.away[id] > 0)
}

// Rechargement d'un revenant, de 0 à 1 : s.arc.m[id].gcd, s.adv.throwT[id] ou tours s.plaGhost[id].cd (A7).
function drwReload(s, id) {
  const rec = drwPlaGhost(s, id)
  if (rec) return 1 / (1 + Math.max(0, rec.cd || 0))
  let left = 0
  let full = 1
  if (s.v === 'arcade' && s.arc && s.arc.m && s.arc.m[id]) { left = s.arc.m[id].gcd; full = ARC_GHOST_COOLDOWN * FPS }
  else if (drwAdv(s) && s.adv && s.adv.throwT) { left = s.adv.throwT[id]; full = ADV_THROW_SECONDS * FPS }
  return Math.max(0, Math.min(1, 1 - (left || 0) / full))
}

function drwHalo(g, a, x, y, cs, color) {
  g.alpha(0.22)
  g.circle(x, y, cs * 0.62, color)
  g.alpha(1)
  g.ring(x, y, cs * (0.56 + 0.04 * Math.sin(a.t * 6)), color, Math.max(1, cs * 0.08))
}

function drwPlayers(s, g, a, v) {
  const cs = v.cell
  // Fin de manche (s.arc.final) : le vainqueur sous un halo d'or ; une manche nulle n'en montre aucun.
  const win = s.v === 'arcade' && s.arc && s.arc.final ? s.arc.final.winner : -1
  const ids = []
  for (let id = 0; id < s.pl.length && id < a.players.length; id++) if (drwShown(s, id)) ids.push(id)
  ids.sort(function (i, j) { return drwPY(s, v, s.pl[i]) - drwPY(s, v, s.pl[j]) || i - j })
  for (let k = 0; k < ids.length; k++) {
    const id = ids[k]
    const p = s.pl[id]
    const pl = a.players[id]
    const x = drwPX(s, v, p)
    const y = drwPY(s, v, p)
    if (id === v.turn || id === win) drwHalo(g, a, x, y + cs * 0.1, cs, id === win ? 'band' : pl.color)
    // Revenant (B8 : l'arcade ne grise pas les éliminés au bandeau) : plus petit, pâle, et son lancer qui se recharge ;
    // l'anneau plein et battant à sa couleur dit qu'il peut lancer.
    const ghost = drwIsGhost(s, id)
    if (ghost) {
      const frac = drwReload(s, id)
      const w = Math.max(1, cs * 0.07)
      if (frac >= 1) g.ring(x, y, cs * (0.5 + 0.04 * Math.sin(a.t * 8)), pl.color, w)
      else g.arc(x, y, cs * 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, 'ink', w)
    }
    const moving = (isFinite(p.x) && Math.abs(p.x - p.c) > 0.02) || (isFinite(p.y) && Math.abs(p.y - p.r) > 0.02) || p.anim > 0
    let alpha = ghost ? 0.62 : 1
    if (p.inv > 0 && Math.floor(a.t * DRW_INV_HZ) % 2 === 0) alpha = 0.35
    if (a.connected && !a.connected(pl)) alpha = Math.min(alpha, 0.45)
    g.alpha(alpha)
    drwBouille(g, a, x, y, ghost ? cs * 0.8 : cs, pl.color, { dir: p.dir, walk: moving ? a.t * 15 : 0,
      robot: pl.bot === true, crown: id === v.lead && !ghost, soot: false, ghost: ghost, seed: id * 1.7 })
    g.alpha(1)
  }
}

// Pseudos (B6) ; le robot du tour montre aussi « IA n » et sa barre de réflexion.
// NOTE 2026-11 : un pseudo qui en chevauche un autre monte d'un cran ; au rang du haut, où le compteur le cachait (vu
// à 6 joueurs), il passe sous la bouille.
function drwTags(s, g, a, v) {
  const cs = v.cell
  const placed = []
  // NOTE 2026-11 (E11) : au Plateau, un pseudo posé sur un pétard cachait la menace, et son chiffre de mèche se collait
  // au nom (« 1LEO ») ; les pétards comptent comme des pseudos déjà posés, que les suivants évitent.
  if (s.v === 'plateau') {
    for (let k = 0; k < s.bombs.length; k++) {
      const b = s.bombs[k]
      placed.push({ x: terCellX(v.L, typeof b.x === 'number' ? b.x : b.c),
        y: terCellY(v.L, typeof b.y === 'number' ? b.y : b.r), w: cs })
    }
  }
  for (let id = 0; id < s.pl.length && id < a.players.length; id++) {
    const p = s.pl[id]
    if (!drwShown(s, id)) continue
    const w = Math.min(DRW_NAME_CHARS, String(a.players[id].name).length) * 6
    // Au Puits, le panneau ETAGE tient la marge de gauche : le pseudo ne passe pas à gauche du liseré (B6).
    const x = s.pit ? Math.max(drwPX(s, v, p), v.L.x - v.L.rim + w / 2 + 1) : drwPX(s, v, p)
    const py = drwPY(s, v, p)
    const ghost = drwIsGhost(s, id)
    // NOTE 2026-11 : un revenant du liseré du haut y perdait aussi son pseudo (A7).
    const under = drwUnderCounter(s, v, x, py)
    // Un revenant du liseré du haut garderait son pseudo dans le bandeau du SDK (y < a.top) : on l'en sort.
    // Un revenant monte son pseudo d'un cran : son étiquette REVENANT passe entre le pseudo et la bouille.
    let y = under ? py + cs * 0.55 + (s.v === 'plateau' ? 0 : 4)
      : Math.max(a.top + 3, py - (ghost ? 0.8 : 1) * cs * TAG_DY - 2 - (ghost ? DRW_GHOST_TAG_H : 0))
    // Un revenant cherche la place de son pseudo et de son étiquette ensemble (bloc plus large et plus bas).
    const ww = ghost ? Math.max(w, DRW_GHOST_TAG_W) : w
    const low = ghost ? DRW_GHOST_TAG_LOW : DRW_TAG_LOW
    const maxY = a.H - low - 1
    y = drwFreeRow(placed, x, Math.min(y, maxY), ww, low, a.top + 3, maxY)
    placed.push({ x: x, y: y, w: ww, low: low })
    g.tag(a.players[id], x, y)
    if (ghost) drwGhostTag(g, x, y)
    // A14 : étoile à sa couleur après le pseudo du premier qui a relevé le défi, toute la manche.
    if (s.dare && s.dare.by === id) drwStar(g, x + w / 2 + 5, y + 3, 3.2, a.t * 2, a.players[id].color)
    // A9 : la prime suit le couronné ; un revenant ne porte plus la couronne.
    if (s.v === 'arcade' && s.arc && s.arc.crown === id && p.alive && !ghost) drwBountyTag(g, a, x, y)
    // Pseudo passé sous la bouille : « IA n » va dessous, sinon il couvrait la bouille du robot qui joue.
    if (id === v.turn && a.players[id].bot) drwThink(s, g, a, id, x, under ? y + 9 + (ghost ? DRW_GHOST_TAG_H : 0) : Math.max(a.top + 1, y - 9))
  }
}

// Bouille du rang du haut sous la pastille centrale (compteur des pierres, pièces de l'Aventure).
function drwUnderCounter(s, v, x, py) {
  return py < v.L.y + v.cell && Math.abs(x - (v.L.x + v.L.w / 2)) < (drwAdv(s) ? 24 : 52)
}

// NOTE 2026-11 : hors du Plateau, les vies ne se lisaient nulle part (+1 VIE, -1 VIE) : des cœurs sous la bouille.
function drwLives(s, g, a, v) {
  if (s.v === 'plateau') return
  const cs = v.cell
  for (let id = 0; id < s.pl.length && id < a.players.length; id++) {
    const p = s.pl[id]
    if (!p || !p.alive || p.ghost || !drwShown(s, id)) continue
    const n = Math.max(0, Math.min(MAX_LIVES_RT, p.lives))
    const x = drwPX(s, v, p)
    const y = drwPY(s, v, p) + cs * 0.55
    for (let k = 0; k < n; k++) drwHeart(g, x + (k - (n - 1) / 2) * cs * 0.3, y, Math.max(1.6, cs * 0.12), 'bad')
  }
}

// Aventure : les pièces de l'équipe (s.adv.coins), dans la pastille du haut, là où les autres modes ont le compteur.
function drwCoins(s, g, a, v) {
  if (!drwAdv(s) || !s.adv) return
  const txt = String(s.adv.coins || 0)
  const w = (txt.length * 6 - 1) * 0.95 + 14
  const x = v.L.x + v.L.w / 2
  const y = v.L.y - v.L.rim - 1
  g.rect(x - w / 2, y - 1, w, 7 * 0.95 + 3, 'shadow', 3)
  g.circle(x - w / 2 + 5, y + 3.3, 2.6, 'band')
  g.text(txt, x + 4, y + 0.6, 'ink', { size: 0.95, align: 'center' })
}

// Chiffre de mèche des pétards du Plateau, posé après les pseudos.
// NOTE 2026-11 : un pseudo cachait la mèche du pétard du dessus ; la menace passe avant (E11).
function drwFuseDigits(s, g, a, v) {
  if (s.v !== 'plateau') return
  const cs = v.cell
  const size = Math.max(0.8, cs * 0.075)
  const R = cs * DRW_BOMB_R
  for (let k = 0; k < s.bombs.length; k++) {
    const b = s.bombs[k]
    const x = terCellX(v.L, isFinite(b.x) ? b.x : b.c)
    const y = terCellY(v.L, isFinite(b.y) ? b.y : b.r) + cs * 0.04
    g.text(String(Math.max(0, b.fuse)), x, y - 3.5 * size + R * 0.1, 'ink', { size: size, align: 'center' })
  }
}

// Rideau de pierres de fin de partie au Plateau (s.curtain, tenu par plaUpdate) : une pierre de plus par pas.
function drwCurtain(s, g, a, v) {
  const cur = s.curtain
  if (!cur || !Array.isArray(cur.cells)) return
  const cs = v.cell
  const n = a.clamp(cur.t - Math.round(PLA_CURTAIN_PAUSE * FPS), 0, cur.cells.length)
  for (let k = 0; k < n; k++) {
    const c = cur.cells[k] % s.cols
    const r = (cur.cells[k] - c) / s.cols
    drwStoneBlock(g, terCellX(v.L, c) - cs / 2, terCellY(v.L, r) - cs / 2, cs)
  }
}

// Prochaines pierres (rulStoneWarned, A1), ombrées quand la chute approche : tout ce qu'en voient les joueurs et
// qu'en lisent les robots. Plateau : tours avant la chute, le « 1 » clignote à 2 Hz ; temps réel : l'ombre grandit et
// fonce pendant les 3 intervalles avant la chute.
// NOTE 2026-11 : les robots lisaient l'ordre et l'horloge des pierres, qu'aucun joueur ne voyait.
const DRW_STONE_EVERY = Math.round(RT_STONE_SECONDS * FPS) + 1
// NOTE 2026-11 : deux passes : l'ombre sous les joueurs, le chiffre du Plateau après eux, qui le cachaient.
function drwStoneShadows(s, g, a, v, digits) {
  const turns = s.v === 'plateau'
  if (digits && !turns) return
  const cells = rulStoneWarned(s)
  if (cells.length === 0) return
  const cs = v.cell
  const span = turns ? STONE_WARN : STONE_WARN * DRW_STONE_EVERY
  const size = Math.max(0.8, cs * 0.075)
  for (let k = 0; k < cells.length; k++) {
    // Le socle donne { i, t } : t en tours de joueur au Plateau, en pas en temps réel.
    const i = cells[k].i
    const t = cells[k].t
    if (t > span) continue
    const q = turns ? a.clamp(1 - (t - 1) / STONE_WARN, 0, 1) : a.clamp(1 - t / span, 0, 1)
    const c = i % s.cols
    const r = (i - c) / s.cols
    const x = terCellX(v.L, c)
    const y = terCellY(v.L, r)
    const dim = turns && t <= 1 && Math.floor(a.t * 4) % 2 ? 0.5 : 1
    if (digits) {
      g.alpha(dim)
      // NOTE 2026-11 (F7) : chiffre et anneau en rouge ; l'or des pièces et de +1 VIE disait « bon à prendre ».
      g.text(String(Math.max(1, Math.round(t))), x + cs * 0.3, y - cs * 0.46, 'bad', { size: size, align: 'center' })
      g.alpha(1)
      continue
    }
    const R = turns ? cs * 0.42 : cs * 0.5 * (0.3 + 0.7 * q)
    g.alpha((0.4 + 0.4 * q) * dim)
    g.circle(x, y, R, 'shadow')
    g.alpha(0.6 * dim)
    g.ring(x, y, R, 'bad', Math.max(1, cs * 0.06))
    g.alpha(1)
  }
}

function drwThink(s, g, a, id, x, y) {
  const ai = s.ai && s.ai[id]
  const raw = ai && isFinite(ai.think) ? ai.think : 0
  const frac = raw > 1 ? (a.t * 0.8) % 1 : a.clamp(raw, 0, 1)
  g.rect(x - 16, y - 1, 32, 7, 'shadow', 2)
  g.text('IA ' + a.clamp(a.players[id].level || 3, 1, BOT_LEVELS), x - 15, y, 'ink', { size: 0.72 })
  g.rect(x + 3.5, y + 1.2, 11, 2.6, DRW_RIM2, 1)
  if (frac > 0) g.rect(x + 3.5, y + 1.2, 11 * frac, 2.6, 'band', 1)
}

// Cases atteignables du joueur du tour (DESIGN §5). NOTE 2026-11 : lues dans s.plaReach (glissades, passages,
// dalles) : la recherche du dessin ignorait les passages. Vide pendant un pas et avant le premier tour.
function drwReach(s, g, a, v) {
  const reach = Array.isArray(s.plaReach) ? s.plaReach : []
  const pl = a.players[v.turn]
  if (reach.length === 0 || !pl) return
  const color = pl.color
  for (let q = 0; q < reach.length; q++) {
    const c = reach[q] % s.cols
    const r = (reach[q] - c) / s.cols
    g.alpha(0.14)
    g.rect(v.L.x + c * v.cell + 1, v.L.y + r * v.cell + 1, v.cell - 2, v.cell - 2, color, v.cell * 0.18)
    g.alpha(0.75)
    g.circle(terCellX(v.L, c), terCellY(v.L, r), v.cell * 0.09, color)
  }
  g.alpha(1)
}

// ===== Effets qui durent (s.fx : suie, étincelles, pierre qui tombe, pétard de dalle) =====
const DRW_FX_T = { spark: Math.round(SPARK_SECONDS * FPS), soot: Math.round(SOOT_SECONDS * FPS),
  stone: Math.round(STONE_FALL_SECONDS * FPS), drop: Math.round(DROP_SECONDS * FPS), zoom: Math.round(ZOOM_SECONDS * FPS),
  warp: Math.round(SPARK_SECONDS * FPS), portal: Math.round(SPARK_SECONDS * FPS), frost: Math.round(SPARK_SECONDS * FPS),
  poof: Math.round(SOOT_SECONDS * FPS), salute: Math.round(SOOT_SECONDS * FPS) }
const DRW_PUFFS = 5

function drwEffects(s, g, a, v) {
  const cs = v.cell
  for (let k = 0; k < s.fx.length; k++) {
    const f = s.fx[k]
    // Durée de départ : f.d si l'effet la garde, sinon celle du genre ; boss abattu (p = -1) : deux fois plus long.
    const total = f.d > 0 ? f.d : f.k === 'poof' && f.p < 0 ? DRW_FX_T.poof * 2 : DRW_FX_T[f.k]
    if (!total || !isFinite(f.x) || !isFinite(f.y)) continue
    const u = a.clamp(1 - f.t / total, 0, 1)
    const x = terCellX(v.L, f.x)
    const y = terCellY(v.L, f.y)
    if (f.k === 'spark') {
      g.alpha(1 - u)
      g.circle(x, y, cs * (0.3 + 0.5 * u), DRW_WHITE)
      for (let i = 0; i < 6; i++) {
        const ang = i * Math.PI / 3 + 0.4
        drwStar(g, x + Math.cos(ang) * cs * (0.3 + 0.6 * u), y + Math.sin(ang) * cs * (0.3 + 0.6 * u), cs * 0.16, u * 4, 'fire2')
      }
      g.alpha(1)
    } else if (f.k === 'soot' || f.k === 'salute') drwSoot(s, g, a, f, x, y, u, cs)
    else if (f.k === 'stone') {
      const fall = (1 - u) * (1 - u)
      g.alpha(0.25 + 0.35 * u)
      g.ellipse(x, y + cs * 0.1, cs * (0.2 + 0.3 * u), cs * (0.1 + 0.15 * u), 'shadow')
      g.alpha(1)
      drwStoneBlock(g, x - cs / 2, y - cs / 2 - fall * cs * 2.6, cs)
      if (u > 0.85) {
        g.alpha((1 - u) * 5)
        for (let i = 0; i < 4; i++) g.circle(x + (i - 1.5) * cs * 0.4, y + cs * 0.4, cs * 0.16, DRW_STONE_HI)
        g.alpha(1)
      }
    } else if (f.k === 'warp' || f.k === 'portal') {
      const pl = a.players[f.p]
      g.alpha(1 - u)
      g.ring(x, y, cs * (0.2 + 0.5 * u), pl ? pl.color : 'portal', Math.max(1, cs * 0.09))
      drwStar(g, x, y, cs * 0.35 * (1 - u), u * 6, 'ink')
      g.alpha(1)
    } else if (f.k === 'poof' || f.k === 'frost') {
      g.alpha(0.8 * (1 - u))
      for (let i = 0; i < DRW_PUFFS; i++) {
        const ang = i * Math.PI * 2 / DRW_PUFFS + 0.5
        const rad = cs * (0.15 + 0.5 * u)
        g.circle(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad * 0.7, cs * (0.2 + 0.1 * u), f.k === 'frost' ? 'ice' : DRW_SOOT)
      }
      drwStar(g, x, y - cs * 0.3 * u, cs * 0.3, u * 5, f.k === 'frost' ? DRW_WHITE : 'band')
      g.alpha(1)
    } else if (f.k === 'drop') {
      g.alpha(1 - u)
      g.ring(x, y, cs * (0.7 - 0.35 * u), 'trap', Math.max(1, cs * 0.1))
      g.alpha(1)
    } else if (f.k === 'echo') drwEcho(g, a, f, x, y, u, cs)
  }
}

// Étincelle d'une caisse jumelle encore fermée (A4) : la couleur de sens de l'objet, jamais l'objet, pour que la
// course s'ouvre pour tous.
function drwEcho(g, a, f, x, y, u, cs) {
  const tone = ITEM_TONES[f.p] || 'band'
  g.alpha(0.9 * (1 - u))
  g.ring(x, y, cs * (0.25 + 0.35 * u), tone, Math.max(1, cs * 0.08))
  g.alpha(1)
  const flick = Math.floor(a.t * DRW_SPARK_HZ) % 2
  drwStar(g, x + cs * 0.22, y - cs * 0.22, cs * (flick ? 0.24 : 0.17) * (1 - 0.5 * u), u * 5, tone)
}

// Suie d'un éliminé (K2, K3 : on finit noirci) ; 'salute' : suie dorée des robots qui se retirent (DESIGN §4.5).
function drwSoot(s, g, a, f, x, y, u, cs) {
  const pl = a.players[f.p]
  const gold = f.k === 'salute'
  if (pl && u < 0.75) {
    g.alpha(1 - u / 0.75 * 0.6)
    drwBouille(g, a, x, y, cs, pl.color, { dir: 2, walk: 0, robot: pl.bot === true, crown: false, soot: !gold, ghost: false, seed: f.p })
    g.circle(x, y - cs * 0.36, cs * 0.1, gold ? 'band' : pl.color)
    g.alpha(1)
  }
  g.alpha(0.7 * (1 - u))
  for (let i = 0; i < DRW_PUFFS; i++) {
    const ang = i * Math.PI * 2 / DRW_PUFFS + 0.3
    const rad = cs * (0.25 + 0.55 * u)
    const px = x + Math.cos(ang) * rad
    const py = y - cs * 0.2 * u + Math.sin(ang) * rad * 0.6
    if (gold) drwStar(g, px, py - cs * 0.3 * u, cs * (0.2 + 0.08 * u), u * 5 + i, 'band')
    else g.circle(px, py, cs * (0.22 + 0.12 * u), DRW_SOOT)
  }
  g.alpha(1)
}

// Arène qui se referme (§4.4). Plateau : plaque « 12 / 38 » (tours sur l'échéance), grossie par `zoom` ; Arcade :
// jauge le long du liseré jusqu'à la mort subite (G5 : le chrono reste au bandeau).
function drwCounter(s, g, a, v) {
  const L = v.L
  const due = s.deadline > 0 && s.deadline < NO_DEADLINE
  if (!due) return
  const falling = s.n >= s.deadline
  if (s.v === 'arcade') {
    // NOTE 2026-11 : la barre de 2 px ne se lisait pas de loin : plus épaisse, et la pastille aux 30 dernières s.
    const frac = a.clamp(s.n / s.deadline, 0, 1)
    g.rect(L.x, L.y - L.rim + 1 - L.band, L.w, 3.5, 'shadow', 1.5)
    g.rect(L.x, L.y - L.rim + 1 - L.band, L.w * frac, 3.5, falling ? 'bad' : 'stone', 1.5)
    const left = Math.max(0, Math.ceil((s.deadline - s.n) / FPS))
    if (!falling && left > DRW_PILL_SECONDS) return
    // A1 : les 5 dernières secondes en gros, cerclées de rouge : on voit venir la spirale.
    const big = !falling && left >= 1 && left <= STONE_COUNT_SECONDS
    const sz = big ? 2 : 0.95
    const txt = falling ? 'MORT SUBITE' : String(left)
    const w = (txt.length * 6 - 1) * sz + 14
    const x = L.x + L.w / 2
    const y = L.y - L.rim - 1 - L.band
    g.rect(x - w / 2, y - 1, w, 7 * sz + 3, big ? 'shadow' : falling || left <= 10 ? 'bad' : 'shadow', 3)
    if (big) g.frame(x - w / 2, y - 1, w, 7 * sz + 3, 'bad', 1, 3)
    drwStoneBlock(g, x - w / 2 + 2, y + 3.5 * (sz - 0.95), 6 * 0.95)
    const ink = big ? 'stone' : left <= 10 && Math.floor(a.t * 2) % 2 ? 'band' : 'ink'
    g.text(txt, x + 4, y + 0.6, ink, { size: sz, align: 'center' })
    return
  }
  let zoom = 1
  for (let k = 0; k < s.fx.length; k++) if (s.fx[k].k === 'zoom') zoom = 1 + 0.6 * Math.sin(Math.PI * a.clamp(1 - s.fx[k].t / DRW_FX_T.zoom, 0, 1))
  const txt = Math.min(s.n, s.deadline) + ' / ' + s.deadline
  const size = 0.95 * zoom
  const w = (txt.length * 6 - 1) * size + 14 * zoom
  const x = L.x + L.w / 2
  const y = L.y - L.rim - 1 - L.band
  g.rect(x - w / 2, y - 1, w, 7 * size + 3, falling ? 'bad' : 'shadow', 3)
  drwStoneBlock(g, x - w / 2 + 2, y, 6 * size)
  g.text(txt, x + 4 * zoom, y + 0.6, falling && Math.floor(a.t * 2) % 2 ? 'band' : 'ink', { size: size, align: 'center' })
}

// ===== Panneaux du Plateau (MATLAB L51-104, DESIGN §5) : un par joueur, pairs à gauche, impairs à droite =====
const DRW_PANEL_MAX_W = 62
const DRW_PANEL_MAX_H = 70
const DRW_PANEL_ICONS = [IT_BOMB, IT_RANGE, IT_MOVE, IT_SHORT]
// NOTE 2026-11 : pétards, portée et pas étaient trois disques de la même couleur, indiscernables de loin : chacun a
// la sienne (pétard blanc, portée feu, pas glace, mèche or).
const DRW_PANEL_TONES = ['ink', 'fire', 'ice', 'band']
const DRW_NAME_CHARS = 8

function drwPanels(s, g, a, v) {
  const n = Math.min(a.players.length, s.pl.length)
  const slots = Math.ceil(n / 2)
  const w = Math.min(DRW_PANEL_MAX_W, v.L.x - v.L.rim - 5)
  if (w < 30 || slots < 1) return
  const h = Math.min(DRW_PANEL_MAX_H, (a.H - a.top - 4) / slots - 3)
  const y0 = a.top + (a.H - a.top - slots * (h + 3) + 3) / 2
  for (let id = 0; id < n; id++) {
    const left = id % 2 === 0
    const x = left ? 2.5 : a.W - 2.5 - w
    drwPanel(s, g, a, v, id, x, y0 + Math.floor(id / 2) * (h + 3), w, h, left)
  }
}

function drwPanel(s, g, a, v, id, x, y, w, h, left) {
  const p = s.pl[id]
  const pl = a.players[id]
  if (!p || !pl) return
  const ghost = drwIsGhost(s, id)
  const out = !p.alive && !ghost
  g.alpha(0.82)
  g.rect(x, y, w, h, 'shadow', 4)
  g.alpha(1)
  g.rect(left ? x : x + w - 3, y + 3, 3, h - 6, pl.color, 1.5)
  if (id === v.turn) g.frame(x - 0.5, y - 0.5, w + 1, h + 1, pl.color, 1.4, 4.5)
  if (out) g.alpha(0.4)
  const ix = left ? x + 5 : x + 2
  drwBouille(g, a, ix + 7, y + 10, 13, pl.color, { dir: 2, walk: 0, robot: pl.bot === true, crown: id === v.lead,
    soot: out, ghost: ghost, seed: id * 1.7 })
  const name = String(pl.name || '').slice(0, DRW_NAME_CHARS)
  g.text(name, ix + 16, y + 3, pl.color, { size: Math.min(0.75, (w - 24) / Math.max(1, name.length * 6)) })
  const grade = s.meta && s.meta.grade ? s.meta.grade[id] : 0
  if (!pl.bot) drwStar(g, ix + 19, y + 14.5, 3, 0, 'band')
  g.text(pl.bot ? 'IA ' + (pl.level || 3) : String(grade || 1), pl.bot ? ix + 16 : ix + 24, y + 12, pl.bot ? 'ink' : 'band', { size: 0.7 })
  // A5 : dans combien de tours ce joueur joue (s.plaOrder) ; rien pour le joueur du tour, que son cadre désigne.
  const order = Array.isArray(s.plaOrder) ? s.plaOrder[id] : 0
  if (order >= 1 && id !== v.turn && !out) {
    const wide = w >= 44
    const ox = wide ? (left ? x + w - 7 : x + w - 10) : ix + 1
    const oy = wide ? y + 14.5 : y + 4
    g.circle(ox, oy, 4.2, order === 1 ? pl.color : DRW_RIM2)
    g.text(String(order), ox, oy - 2.4, order === 1 ? 'night' : 'ink', { size: 0.7, align: 'center' })
  }
  // NOTE 2026-11 : +1 VIE n'a pas de plafond au Plateau (C2-026) : au-delà de 5 cœurs, le surplus s'écrit.
  const lives = Math.max(0, p.lives)
  const shown = Math.min(MAX_LIVES_RT, lives)
  for (let k = 0; k < shown; k++) drwHeart(g, ix + 2.5 + k * 7, y + 24, 3.2, 'bad')
  if (lives > shown) g.text('+' + (lives - shown), ix + 2.5 + shown * 7, y + 21.5, 'bad', { size: 0.7 })
  if (out) {
    g.alpha(1)
    g.text('SORTI', ix + 2, y + 21.5, 'ink', { size: 0.75 })
    g.alpha(0.4)
  }
  // A7 : le revenant garde sa place dans la ronde ; une étoile allumée près de son nom dit qu'il peut lancer.
  if (ghost) {
    g.text('REVENANT', ix + 2, y + 22, pl.color, { size: 0.6 })
    const ready = drwReload(s, id) >= 1
    const rx = ix + Math.min(35, w - 12)
    g.circle(rx, y + 24, 3, ready ? 'bomb' : DRW_RIM2)
    if (ready) drwStar(g, rx + 2, y + 21.5, 2, a.t * 6, 'fire2')
  }
  // A7 : crâne de suie sur le panneau de qui a noirci un revenant, jusqu'à la vengeance (le plateau efface alors by).
  if (drwMarked(s, id)) {
    const kx = ix + w - 15
    g.circle(kx, y + 23.5, 3, DRW_SOOT)
    g.rect(kx - 1.8, y + 25, 3.6, 1.8, DRW_SOOT, 0.6)
    g.circle(kx - 1.1, y + 23.2, 0.8, 'night')
    g.circle(kx + 1.1, y + 23.2, 0.8, 'night')
  }
  const values = [p.stock, p.range, id === v.turn ? p.movesLeft : p.moves, p.fuse]
  const step = (w - 7) / 4
  // Panneaux bas à 8 places (Plateau) : la rangée d'icônes remonte pour rester dans le cadre.
  const sy = y + Math.min(h - 4, Math.max(36, h - 9))
  for (let k = 0; k < 4; k++) {
    const cx = ix + 1 + k * step
    drwItem(g, DRW_PANEL_ICONS[k], DRW_PANEL_TONES[k], cx + 3.6, sy, 3.6, 0)
    g.text(String(isFinite(values[k]) ? Math.max(0, values[k]) : 0), cx + 8, sy - 2.6, 'ink', { size: 0.75 })
  }
  g.alpha(1)
}

// ===== Écrans ENJEUX (6 s avant de jouer) et BILAN (5 s avant la fin), DESIGN §7.2 =====
const DRW_SHEET_TOP = 38
const DRW_SHEET_LEFT = 104
const DRW_MEDALS = ['band', 'iron', 'crate']

function drwSheet(s, g, a, title, tone) {
  g.alpha(0.93)
  g.rect(4, a.top + 2, a.W - 8, a.H - a.top - 4, 'night', 6)
  g.alpha(1)
  g.frame(4, a.top + 2, a.W - 8, a.H - a.top - 4, tone, 1.2, 6)
  g.text(title, a.W / 2, a.top + 5, tone, { size: 1.3, align: 'center' })
  const full = (s.phase === PH_STAKES ? MET_STAKES_SECONDS : MET_BILAN_SECONDS) * FPS
  const left = a.clamp((s.timer || 0) / full, 0, 1)
  if (s.phase !== PH_OVER && left > 0) g.rect(10, a.H - 5, (a.W - 20) * left, 1.5, tone, 0.75)
  const n = a.players.length
  return Math.min(20, (a.H - DRW_SHEET_TOP - 7) / Math.max(1, n))
}

// Avancée vers le grade suivant (s.meta.xp sur metThreshold du grade) ; une XP négative se lit comme zéro.
function drwXpBar(g, m, id, x, y, w) {
  const grade = m.grade ? m.grade[id] || 1 : 1
  const xp = m.xp ? Math.max(0, m.xp[id] || 0) : 0
  const frac = Math.max(0, Math.min(1, xp / Math.max(1, metThreshold(grade))))
  g.rect(x, y, w, 1.6, DRW_RIM2, 0.8)
  if (frac > 0) g.rect(x, y, w * frac, 1.6, 'good', 0.8)
}

function drwSheetRow(s, g, a, id, y, rh) {
  const pl = a.players[id]
  const m = s.meta || {}
  g.alpha(id % 2 === 0 ? 0.35 : 0.18)
  g.rect(8, y, a.W - 16, rh - 1, 'pave2', 2)
  g.alpha(1)
  drwBouille(g, a, 15, y + rh * 0.5, Math.min(12, rh * 0.85), pl.color, { dir: 2, walk: 0, robot: pl.bot === true,
    crown: false, soot: false, ghost: false, seed: id })
  const sz = Math.min(0.8, rh / 11)
  g.text(String(pl.name || '').slice(0, DRW_NAME_CHARS), 23, y + rh / 2 - 3.5 * sz, pl.color, { size: sz })
  // Palmarès sous le pseudo (MT-016, MT-113) ; aux ENJEUX, un compte aidé (A6, s.meta.aid) lit « AVANCE n ».
  const aid = s.phase === PH_STAKES && Array.isArray(m.aid) ? m.aid[id] || 0 : 0
  if (aid > 0 && rh >= 12) g.text('AVANCE ' + aid, 23, y + rh / 2 + 3.6 * sz, pl.color, { size: sz * 0.6 })
  else if (m.acc && m.acc[id] && m.wins && rh >= 12) {
    g.text((m.wins[id] || 0) + 'V ' + (m.losses[id] || 0) + 'D', 23, y + rh / 2 + 3.6 * sz, 'stone', { size: sz * 0.6 })
  }
  if (pl.bot) { g.text('IA ' + (pl.level || 3), 74, y + rh / 2 - 3.5 * sz, 'ink', { size: sz }); return }
  if (!m.acc || !m.acc[id]) { g.text('INVITE', 74, y + rh / 2 - 3.5 * sz, 'stone', { size: sz }); return }
  drwStar(g, 76, y + rh / 2, 3, 0, 'band')
  g.text(String(m.grade ? m.grade[id] : 1), 81, y + rh / 2 - 3.5 * sz, 'band', { size: sz })
  // Pièce pleine pour qui mise (s.meta.part), grise sinon ; aux ENJEUX, la mise réelle (A6), ailleurs le solde.
  const bets = Array.isArray(m.part) && m.part.indexOf(id) >= 0
  const bet = s.phase === PH_STAKES && bets ? drwStakeOf(m, id) : -1
  g.circle(92, y + rh / 2, 2.6, bets ? 'band' : 'stone')
  g.text(String(bet >= 0 ? bet : m.gold ? m.gold[id] : 0), 96, y + rh / 2 - 3.5 * sz, bet >= 0 ? 'band' : 'ink', { size: sz * 0.85 })
  drwXpBar(g, m, id, 73, y + rh / 2 + 3.6 * sz + 0.6, 26)
}

// Mise réelle d'un miseur (A6) : somme de ses paliers (s.meta.tiers), sinon la mise commune (s.meta.stake).
function drwStakeOf(m, id) {
  if (!Array.isArray(m.tiers) || m.tiers.length === 0) return m.stake > 0 ? m.stake : 0
  let sum = 0
  for (let t = 0; t < m.tiers.length; t++) {
    const tier = m.tiers[t]
    if (tier && Array.isArray(tier.ids) && tier.ids.indexOf(id) >= 0 && isFinite(tier.amount)) sum += tier.amount
  }
  return sum
}

function drwSigned(g, val, x, y, size, unit) {
  const v = isFinite(val) ? Math.round(val) : 0
  const txt = (v > 0 ? '+' : '') + v + (unit ? ' ' + unit : '')
  g.text(txt, x, y, v > 0 ? 'good' : v < 0 ? 'bad' : 'stone', { size: size, align: 'center' })
}

function drwStakes(s, g, a) {
  const m = s.meta || {}
  const n = a.players.length
  const rh0 = drwSheet(s, g, a, 'ENJEUX', 'band')
  // Rivalités (A18) : la bande se loge sous la table, dont les lignes passent alors de 20 à 16 px au plus.
  const pairs = drwPairs(m, a)
  // NOTE 2026-11 : la table laisse aussi sous elle la place des lignes de drwGrown (terrain, places, tapis) : à 8
  // joueurs, elles recouvraient la bande des rivalités ou la dernière ligne.
  const low = (Array.isArray(m.grown) ? m.grown.length : 0) * DRW_GROWN_GAP
  const rh = Math.min(pairs.length > 0 ? 16 : rh0,
    (a.H - DRW_SHEET_TOP - 7 - (pairs.length > 0 ? DRW_RIVAL_H : 0) - low) / Math.max(1, n))
  // Une bête noire dans la pièce (s.meta.nem[id], -1 sans) réserve le bout des lignes : la table se resserre.
  const foes = Array.isArray(m.nem) ? m.nem : []
  let foeCol = 0
  for (let id = 0; id < n; id++) if (foes[id] >= 0 && foes[id] !== id && a.players[foes[id]]) foeCol = 12
  const table = m.table || []
  let ranks = 0
  for (let id = 0; id < table.length; id++) if (table[id]) ranks = Math.max(ranks, table[id].length)
  const cw = ranks > 0 ? Math.min(40, (a.W - DRW_SHEET_LEFT - 30 - foeCol) / ranks) : 0
  // Sans deux participants, ni mise ni cagnotte. NOTE 2026-11 : avec les paliers (A6), « MISE n » seulement si
  // tous misent autant.
  const flat = !(Array.isArray(m.tiers) && m.tiers.length > 1)
  if (m.stake > 0 && flat) g.text('MISE ' + m.stake, 12, a.top + 7, 'band', { size: 0.8 })
  // La colonne r de l'or est celle du r-ième miseur (metTable) : à dire dès qu'un invité ou un robot joue aussi.
  if (m.stake > 0 && Array.isArray(m.part) && m.part.length < ranks) g.text('OR PAR RANG DE MISEUR', 12, a.top + 15, 'stone', { size: 0.5 })
  if (m.pot > 0) g.text('CAGNOTTE ' + m.pot, a.W - 12, a.top + 7, 'band', { size: 0.8, align: 'right' })
  drwWinAll(s, g, a, a.top + 12.6)
  for (let r = 0; r < ranks; r++) {
    const cx = DRW_SHEET_LEFT + 18 + (r + 0.5) * cw
    g.circle(cx, DRW_SHEET_TOP - 4, 3.6, DRW_MEDALS[r] || 'stone')
    g.text(String(r + 1), cx, DRW_SHEET_TOP - 6.4, 'night', { size: 0.7, align: 'center' })
  }
  for (let id = 0; id < n; id++) {
    const y = DRW_SHEET_TOP + id * rh
    drwSheetRow(s, g, a, id, y, rh)
    // Bête noire (A18) : l'adversaire, à sa couleur, cerclé de rouge au bout de la ligne ; le mot n'est jamais
    // écrit, pour que le texte ne vise personne (T13).
    const f = foes[id]
    if (f >= 0 && f !== id && a.players[f]) {
      drwBouille(g, a, a.W - 15, y + rh / 2, Math.min(9, rh * 0.6), a.players[f].color, { dir: 2, walk: 0, robot: false,
        crown: false, soot: false, ghost: false, seed: f })
      g.ring(a.W - 15, y + rh / 2, Math.min(6, rh * 0.42), 'bad', 1)
    }
    const rows = table[id]
    if (!rows) continue
    const sz = Math.min(0.62, rh / 16)
    for (let r = 0; r < rows.length; r++) {
      const cx = DRW_SHEET_LEFT + 18 + (r + 0.5) * cw
      drwSigned(g, rows[r].xp, cx, y + rh * 0.5 - 7.6 * sz, sz, '')
      if (rows[r].gold) drwSigned(g, rows[r].gold, cx, y + rh * 0.5 + 0.6 * sz, sz, '')
      // NOTE 2026-11 : le MATLAB disait aussi, par rang, la victoire ou la défaite comptée au profil (MT-084).
      if (rows[r].vd) g.text(rows[r].vd > 0 ? 'V' : 'D', cx + cw * 0.38, y + rh * 0.5 - 3.5 * sz, rows[r].vd > 0 ? 'good' : 'bad', { size: sz, align: 'center' })
    }
  }
  g.text('XP/OR', DRW_SHEET_LEFT - 4, DRW_SHEET_TOP - 6, 'stone', { size: 0.6 })
  if (pairs.length > 0) drwRivalBand(g, a, DRW_SHEET_TOP + n * rh + 1, pairs)
  drwGrown(s, g, a)
}

// ===== Carnet de rivalités (A18) : du statut pur, lu dans s.meta, jamais par les règles ni par l'IA (W3) =====
const DRW_RIVAL_H = 16

// Paires de la tablée à montrer aux ENJEUX, déjà choisies et triées par la méta (s.meta.pairs, 3 au plus) :
// { a, b, wa, wb, n }, les deux joueurs, les victoires de chacun contre l'autre et le nombre de rencontres.
function drwPairs(m, a) {
  const out = []
  const list = Array.isArray(m.pairs) ? m.pairs : []
  for (let k = 0; k < list.length && out.length < MET_PAIRS_MAX; k++) {
    const q = list[k]
    if (q && q.a !== q.b && a.players[q.a] && a.players[q.b]) out.push(q)
  }
  return out
}

// Bande RIVALITES : « ALEXIS 7 - 5 BOB », chaque pseudo à sa couleur, petite couronne au-dessus du meneur ;
// « 1RE RENCONTRE » entre deux joueurs qui ne se sont jamais affrontés.
function drwRivalBand(g, a, y0, pairs) {
  g.alpha(0.3)
  g.rect(8, y0, a.W - 16, DRW_RIVAL_H - 1, 'pave2', 2)
  g.alpha(1)
  g.text('RIVALITES', a.W / 2, y0 + 1, 'stone', { size: 0.55, align: 'center' })
  const cw = (a.W - 16) / pairs.length
  const ty = y0 + DRW_RIVAL_H - 6
  for (let k = 0; k < pairs.length; k++) {
    const q = pairs[k]
    const cx = 8 + (k + 0.5) * cw
    const wi = isFinite(q.wa) ? Math.max(0, Math.round(q.wa)) : 0
    const wj = isFinite(q.wb) ? Math.max(0, Math.round(q.wb)) : 0
    const first = wi + wj === 0
    const gap = first ? 22 : 13
    const pi = a.players[q.a]
    const pj = a.players[q.b]
    g.text(String(pi.name || '').slice(0, DRW_NAME_CHARS), cx - gap, ty, pi.color, { size: 0.55, align: 'right' })
    g.text(String(pj.name || '').slice(0, DRW_NAME_CHARS), cx + gap, ty, pj.color, { size: 0.55 })
    g.text(first ? '1RE RENCONTRE' : wi + ' - ' + wj, cx, ty, first ? 'stone' : 'ink', { size: first ? 0.5 : 0.55, align: 'center' })
    if (!first && wi !== wj) drwCrown(g, wi > wj ? cx - gap - 4 : cx + gap + 4, ty - 0.6, 9)
  }
}

function drwBilan(s, g, a) {
  const m = s.meta || {}
  // Titre : issue commune en Aventure (s.adv.won), égalité ailleurs (s.meta.draw). NOTE 2026-11 (G6) : podium,
  // places, VICTOIRE et DEFAITE restent à l'écran de fin du SDK ; le BILAN ne dit que la progression.
  const adv = drwAdv(s)
  const title = !adv && m.draw ? 'EGALITE' : 'BILAN'
  const rh = drwSheet(s, g, a, title, !adv && m.draw ? 'stone' : 'band')
  drwWinAll(s, g, a, a.top + 6)
  for (let id = 0; id < a.players.length; id++) {
    const y = DRW_SHEET_TOP + id * rh
    drwSheetRow(s, g, a, id, y, rh)
    const sz = Math.min(0.9, rh / 11)
    const mid = y + rh / 2 - 3.5 * sz
    // Record du Puits battu (A17, s.meta.rec) sous le pseudo. Un record personnel battu se lit « RECORD » au bout du
    // carnet ; au Puits, c'est le record de l'équipe.
    // NOTE 2026-11 (G6, DESIGN §7.2) : le V ou D cerclé disait « victoire » à un 3e sur 4 ; le classement reste au SDK,
    // et le palmarès (m.wins, m.losses) se lit sous le pseudo (drwSheetRow).
    const puits = s.v === 'puits'
    const rec = !!(m.rec && m.rec[id])
    if (puits && rec) g.text('NOUVEAU RECORD', 52, y + rh / 2 + 3.6 * sz, 'band', { size: 0.5 })
    if (!m.acc || !m.acc[id] || a.players[id].bot) continue
    drwSigned(g, m.dGold ? m.dGold[id] : 0, DRW_SHEET_LEFT + 60, mid, sz, 'OR')
    drwSigned(g, m.dXp ? m.dXp[id] : 0, DRW_SHEET_LEFT + 110, mid, sz, 'XP')
    drwCarnet(g, m, id, y + rh - 2.6, rec && !puits)
    // Rivalité qui a bougé (A18) : s.meta.rivDelta[id] = { j, name, w, l, won } contre l'adversaire le plus proche au
    // classement ; son pseudo puis le bilan, en vert si le joueur l'a battu, en rouge sinon.
    const rd = Array.isArray(m.rivDelta) ? m.rivDelta[id] : null
    const rival = !!rd && rd.j !== id && !!a.players[rd.j]
    if (rival) {
      const tone = rd.won ? 'good' : 'bad'
      g.text(String(a.players[rd.j].name || '').slice(0, 6), DRW_SHEET_LEFT + 175, y + rh / 2 - 4.4, tone, { size: 0.55 })
      g.text((rd.w || 0) + '-' + (rd.l || 0), DRW_SHEET_LEFT + 175, y + rh / 2 + 0.2, tone, { size: 0.55 })
    }
    const dg = m.dGrade ? m.dGrade[id] : 0
    if (dg !== 0) {
      const up = dg > 0
      const bx = DRW_SHEET_LEFT + 150
      const by = y + rh / 2
      g.poly(up ? [[bx - 4, by + 3], [bx + 4, by + 3], [bx, by - 4]] : [[bx - 4, by - 3], [bx + 4, by - 3], [bx, by + 4]], up ? 'good' : 'bad')
      // NOTE 2026-11 : avec une rivalité en bout de ligne, le grade se réduit à son nombre ; la flèche dit le sens.
      g.text((rival ? '' : 'GRADE ') + (m.grade ? m.grade[id] : 1), bx + 7, mid, up ? 'good' : 'bad', { size: Math.min(sz, 0.75) })
    }
  }
}

// Carnet des techniques au BILAN (A17) : une pastille par technique, pleine si elle est connue (s.meta.book[id],
// réussites de toute une vie, cumulées au règlement), vide sinon, dorée si elle est neuve (s.meta.newTech[id] :
// indices des premières fois) ; « CARNET n / 19 » (TECH_NAMES) en or s'il y a du neuf, puis « RECORD » pour un record battu.
// Paliers de statut (A17) : un anneau blanc à 10 réussites, doré à 50 (MET_TECH_TIERS).
function drwCarnet(g, m, id, cy, rec) {
  const tech = Array.isArray(m.book) && Array.isArray(m.book[id]) ? m.book[id] : []
  const fresh = Array.isArray(m.newTech) && Array.isArray(m.newTech[id]) ? m.newTech[id] : []
  let known = 0
  for (let k = 0; k < TECH_NAMES.length; k++) {
    const neuf = fresh.indexOf(k) >= 0
    const x = DRW_SHEET_LEFT + 30 + k * 5
    if (neuf || tech[k] > 0) {
      known++
      g.circle(x, cy, 1.6, neuf ? 'band' : 'ink')
      if (tech[k] >= MET_TECH_TIERS[1]) g.ring(x, cy, 2.3, tech[k] >= MET_TECH_TIERS[2] ? 'band' : 'ink', 0.5)
    } else g.ring(x, cy, 1.3, 'stone', 0.6)
  }
  let tx = DRW_SHEET_LEFT + 32 + TECH_NAMES.length * 5
  if (fresh.length > 0) {
    g.text('CARNET ' + known + ' / ' + TECH_NAMES.length, tx, cy - 1.75, 'band', { size: 0.5 })
    tx += 44
  }
  if (rec) g.text('RECORD', tx, cy - 1.75, 'band', { size: 0.5 })
}

// ===== Aventure (DESIGN §8) : pièces, attaques annoncées, monstres et boss originaux (SPEC K1) =====
// Teintes chaudes (F7 : ce qui fait mal est rouge ou orange), une silhouette par genre pour les reconnaître de loin.
const DRW_MON_TONES = ['#d9822b', '#b8402f', '#8a76a6', '#c95b2c', '#9c5a2a', '#ffb627']
const DRW_MON_DARK = '#2a1410'
// Attaques annoncées (WARN_DROP, WARN_FROST, WARN_FIRE, WARN_SUMMON), toutes en couleurs chaudes.
// NOTE 2026-11 (F7) : le givre clignotait en bleu glace et l'appel en violet, qui se lisaient comme une dalle de glace
// ou un passage ; tout ce qui blesse est rouge ou orange.
const DRW_WARN_TONES = ['fire', 'bad', 'bad', 'fire']
const DRW_MON_R = 0.44
const DRW_SNOUT = '#e88a7a'

function drwMonsters(s, g, a, v) {
  const A = s.adv
  if (!A) return
  const cs = v.cell
  const drops = Array.isArray(A.drops) ? A.drops : []
  for (let k = 0; k < drops.length; k++) {
    const d = drops[k]
    const x = terCellX(v.L, d.c)
    const y = terCellY(v.L, d.r) + Math.sin(a.t * 3 + k) * cs * 0.04
    const spin = Math.abs(Math.cos(a.t * 3 + k * 0.7))
    g.ellipse(x, y, cs * 0.24 * Math.max(0.2, spin), cs * 0.24, 'band')
    g.ellipse(x, y, cs * 0.13 * Math.max(0.15, spin), cs * 0.13, DRW_TRAP_HOLE)
  }
  const warn = Array.isArray(A.warn) ? A.warn : []
  for (let k = 0; k < warn.length; k++) {
    const w = warn[k]
    // Les pierres folles du Puits s'ombrent avec la spirale (rulStoneWarned).
    if (w.k === WARN_STONE) continue
    const c = w.i % s.cols
    const r = (w.i - c) / s.cols
    const u = a.clamp(w.t / Math.round(ADV_WARN_SECONDS * FPS), 0, 1)
    g.alpha(0.3 + 0.35 * Math.abs(Math.sin(a.t * 14)))
    g.rect(v.L.x + c * cs + 1, v.L.y + r * cs + 1, cs - 2, cs - 2, DRW_WARN_TONES[w.k] || 'bad', cs * 0.2)
    g.alpha(1)
    g.ring(terCellX(v.L, c), terCellY(v.L, r), cs * (0.15 + 0.3 * u), 'ink', 1)
  }
  const mons = Array.isArray(A.mons) ? A.mons : []
  // Un monstre abattu sort de s.adv.mons ; dead couvre celui qu'on tiendrait encore dans le pas (raccord 15).
  for (let k = 0; k < mons.length; k++) if (mons[k] && !mons[k].dead) drwMonster(s, g, a, v, mons[k], k)
  if (A.boss && !A.boss.dead) drwBoss(s, g, a, v, A.boss)
}

function drwMonster(s, g, a, v, m, k) {
  const cs = v.cell
  const x = terCellX(v.L, isFinite(m.x) ? m.x : m.c)
  const y = terCellY(v.L, isFinite(m.y) ? m.y : m.r)
  const tone = DRW_MON_TONES[m.k] || DRW_MON_TONES[0]
  const d = DIRS[m.d >= 0 && m.d < 4 ? m.d : 2]
  const R = cs * DRW_MON_R
  const yy = y - Math.abs(Math.sin(a.t * 8 + k)) * cs * 0.05
  g.alpha(DRW_SHADOW_ALPHA)
  g.ellipse(x + R * 0.12, y + R * 0.95, R * 0.85, R * 0.28, 'shadow')
  g.alpha(m.inv > 0 && Math.floor(a.t * 16) % 2 === 0 ? 0.4 : m.k === MON_SPECTRE ? 0.75 : 1)
  let eyes = true
  if (m.k === MON_MECHON) {
    g.rect(x - R * 0.58, yy - R * 0.8, R * 1.16, R * 1.62, DRW_MON_DARK, R * 0.45)
    g.rect(x - R * 0.48, yy - R * 0.7, R * 0.96, R * 1.42, tone, R * 0.38)
    g.rect(x - R * 0.48, yy + R * 0.25, R * 0.96, R * 0.2, 'band')
    g.rect(x - R * 0.06, yy - R * 1.12, R * 0.12, R * 0.36, DRW_MON_DARK)
    drwStar(g, x, yy - R * 1.18, R * (0.34 + 0.08 * Math.sin(a.t * 20 + k)), a.t * 6, 'fire2')
  } else if (m.k === MON_FOUINEUR) {
    g.circle(x - R * 0.55, yy - R * 0.62, R * 0.28, DRW_MON_DARK)
    g.circle(x + R * 0.55, yy - R * 0.62, R * 0.28, DRW_MON_DARK)
    g.ellipse(x, yy, R * 0.98, R * 0.84, DRW_MON_DARK)
    g.ellipse(x, yy, R * 0.86, R * 0.72, tone)
    g.ellipse(x + d[0] * R * 0.62, yy + R * 0.22 + d[1] * R * 0.3, R * 0.42, R * 0.3, DRW_SNOUT)
    g.circle(x + d[0] * R * 0.95, yy + R * 0.18 + d[1] * R * 0.48, R * 0.14, DRW_MON_DARK)
  } else if (m.k === MON_SPECTRE) {
    for (let i = 0; i < 3; i++) {
      g.circle(x - d[0] * R * (0.75 + i * 0.4), yy + R * 0.45 - d[1] * R * (0.5 + i * 0.35), R * (0.36 - i * 0.08), tone)
    }
    for (let i = -1; i <= 1; i++) g.circle(x + i * R * 0.5, yy + R * 0.62 + Math.sin(a.t * 7 + i) * R * 0.08, R * 0.3, tone)
    g.circle(x, yy, R * 0.85, tone)
  } else if (m.k === MON_GOBE) {
    g.circle(x, yy, R * 1.02, DRW_MON_DARK)
    g.circle(x, yy, R * 0.9, tone)
    const open = m.meal ? 0.08 : 0.3 + 0.14 * Math.sin(a.t * 6 + k)
    g.ellipse(x, yy + R * 0.32, R * 0.68, R * open, DRW_MON_DARK)
    if (!m.meal) {
      g.poly([[x - R * 0.42, yy + R * (0.32 - open * 0.8)], [x - R * 0.24, yy + R * (0.32 - open * 0.8)], [x - R * 0.33, yy + R * 0.42]], DRW_WHITE)
      g.poly([[x + R * 0.24, yy + R * (0.32 - open * 0.8)], [x + R * 0.42, yy + R * (0.32 - open * 0.8)], [x + R * 0.33, yy + R * 0.42]], DRW_WHITE)
    } else {
      g.circle(x + R * 0.5, yy + R * 0.55, R * 0.3, 'bomb')
      drwStar(g, x + R * 0.68, yy + R * 0.25, R * 0.26, a.t * 9, Math.floor(a.t * 8) % 2 ? 'fire2' : 'fire')
    }
  } else if (m.k === MON_CARAPACE) {
    const hiding = m.hide > 0
    const sx = x + (hiding ? Math.sin(a.t * 40) * R * 0.06 : 0)
    if (!hiding) g.circle(x + d[0] * R * 0.85, yy + R * 0.1 + d[1] * R * 0.6, R * 0.36, DRW_SHELL_HEAD)
    g.ellipse(sx, yy, R * 1.02, R * 0.86, DRW_MON_DARK)
    g.ellipse(sx, yy - R * 0.04, R * 0.9, R * 0.72, tone)
    for (let i = -1; i <= 1; i++) g.circle(sx + i * R * 0.46, yy - R * (i === 0 ? 0.22 : 0.05), R * 0.22, DRW_SHELL_HEAD)
    if (m.hp < ADV_MONS[MON_CARAPACE].hp) g.poly([[sx - R * 0.55, yy - R * 0.45], [sx - R * 0.05, yy - R * 0.08], [sx - R * 0.3, yy + R * 0.4], [sx - R * 0.15, yy - R * 0.02]], DRW_MON_DARK)
    eyes = !hiding
  } else {
    g.alpha(0.4)
    g.rect(x - d[0] * R * 1.5 - R * 0.35, yy - R * 0.3, R * 0.7, R * 0.12, tone)
    g.rect(x - d[0] * R * 1.3 - R * 0.35, yy + R * 0.25, R * 0.7, R * 0.12, tone)
    g.alpha(1)
    const bolt = [[-0.3, -1.05], [0.62, -0.25], [0.1, -0.12], [0.45, 1.05], [-0.62, 0.05], [-0.08, -0.05]]
    g.poly(bolt.map(function (q) { return [x + q[0] * R * 1.15, yy + q[1] * R * 1.1] }), DRW_MON_DARK)
    g.poly(bolt.map(function (q) { return [x + q[0] * R * 0.95, yy + q[1] * R * 0.92] }), tone)
  }
  g.alpha(1)
  if (eyes) drwMonEyes(g, x, yy - R * (m.k === MON_MECHON ? 0.25 : 0.12), R, d, m.k === MON_SPECTRE ? 'fire' : DRW_WHITE)
}

function drwMonEyes(g, x, y, R, d, white) {
  for (let e = -1; e <= 1; e += 2) {
    const ex = x + e * R * 0.3 + d[0] * R * 0.2
    g.circle(ex, y + d[1] * R * 0.1, R * 0.21, white)
    g.circle(ex + d[0] * R * 0.08, y + d[1] * R * 0.16 + R * 0.02, R * 0.1, 'night')
  }
}

// Boss : garde levée = bulle de fer (seul un combo la brise), rage = halo rouge. NOTE 2026-11 : dessiné sur ses
// deux cases de large, la zone où le souffle le touche.
const DRW_BOSS_R = 0.95
const DRW_SHELL_HEAD = '#d48a4a'
const DRW_QUEEN_FACE = '#e4f6ff'
const DRW_ARTIST = '#4b2a6b'

function drwBoss(s, g, a, v, b) {
  const cs = v.cell
  const S = cs * DRW_BOSS_R
  const x = terCellX(v.L, isFinite(b.x) ? b.x : b.c)
  const y = terCellY(v.L, isFinite(b.y) ? b.y : b.r) - Math.abs(Math.sin(a.t * 3)) * cs * 0.06
  drwShade(g, x + S * 0.1, y + S * 1.05, S, S * 0.3)
  if (s.adv.rage) {
    g.alpha(0.14 + 0.1 * Math.sin(a.t * 8))
    g.circle(x, y, S * 1.45, 'bad')
    g.alpha(1)
  }
  if (b.inv > 0 && Math.floor(a.t * 16) % 2 === 0) g.alpha(0.45)
  if (b.k === BOSS_TONNEAU) {
    g.ellipse(x - S * 0.45, y + S * 0.95, S * 0.25, S * 0.14, DRW_MON_DARK)
    g.ellipse(x + S * 0.45, y + S * 0.95, S * 0.25, S * 0.14, DRW_MON_DARK)
    g.rect(x - S * 0.85, y - S * 0.95, S * 1.7, S * 1.9, 'crate2', S * 0.5)
    g.rect(x - S * 0.72, y - S * 0.86, S * 1.44, S * 1.72, 'crate', S * 0.42)
    g.rect(x - S * 0.84, y - S * 0.5, S * 1.68, S * 0.14, 'iron')
    g.rect(x - S * 0.84, y + S * 0.45, S * 1.68, S * 0.14, 'iron')
    g.rect(x - S * 0.06, y - S * 1.25, S * 0.12, S * 0.32, DRW_MON_DARK)
    drwStar(g, x, y - S * 1.3, S * (0.3 + 0.06 * Math.sin(a.t * 18)), a.t * 7, 'fire2')
  } else if (b.k === BOSS_REINE) {
    g.poly([[x, y - S * 0.5], [x + S, y + S], [x - S, y + S]], DRW_ICE_DARK)
    g.poly([[x, y - S * 0.3], [x + S * 0.62, y + S * 0.95], [x - S * 0.62, y + S * 0.95]], 'ice')
    g.circle(x, y - S * 0.42, S * 0.48, DRW_QUEEN_FACE)
    for (let k = -2; k <= 2; k++) {
      const px = x + k * S * 0.2
      g.poly([[px - S * 0.11, y - S * 0.8], [px + S * 0.11, y - S * 0.8], [px, y - S * (1.25 - Math.abs(k) * 0.12)]], 'ice')
    }
  } else {
    g.circle(x, y + S * 0.1, S * 0.9, DRW_MON_DARK)
    g.circle(x, y + S * 0.1, S * 0.82, DRW_ARTIST)
    g.poly([[x - S * 0.85, y - S * 0.38], [x - S * 0.45, y - S * 0.75], [x - S * 0.45, y - S * 0.38]], 'bad')
    g.poly([[x + S * 0.85, y - S * 0.38], [x + S * 0.45, y - S * 0.75], [x + S * 0.45, y - S * 0.38]], 'bad')
    g.poly([[x - S * 0.5, y - S * 0.42], [x + S * 0.5, y - S * 0.42], [x + S * 0.3, y - S * 1.2], [x, y - S * 1.55], [x - S * 0.3, y - S * 1.2]], 'fire')
    g.rect(x - S * 0.42, y - S * 0.86, S * 0.84, S * 0.16, 'band')
    for (let k = -1; k <= 1; k += 2) {
      g.line(x + k * S * 0.75, y + S * 0.25, x + k * S * 1.15, y - S * 0.35, 'iron', Math.max(1, S * 0.1))
      drwStar(g, x + k * S * 1.15, y - S * 0.42, S * (0.26 + 0.08 * Math.sin(a.t * 20 + k)), a.t * 8, 'fire2')
    }
    g.ellipse(x, y + S * 0.32, S * 0.4, S * 0.12, DRW_MON_DARK)
  }
  drwBossEyes(g, a, x, y - (b.k === BOSS_REINE ? S * 0.44 : 0), S, b.k === BOSS_REINE ? 'bad' : DRW_WHITE)
  g.alpha(1)
  if (b.guard) {
    g.alpha(0.16)
    g.circle(x, y, S * 1.3, 'iron')
    g.alpha(1)
    g.ring(x, y, S * 1.3, 'iron', Math.max(1, cs * 0.08))
  }
  // Fenêtre de combo ouverte (b.win > 0, 0,3 s) : un premier pétard a frappé, il en faut un second tout de suite.
  if (b.win > 0) g.ring(x, y, S * (1.12 + 0.1 * Math.sin(a.t * 30)), 'band', Math.max(1, cs * 0.1))
  drwBossBar(g, a, b, x, Math.max(a.top + 2, y - S * 1.55 - 4), cs)
}

function drwBossEyes(g, a, x, y, S, white) {
  for (let k = -1; k <= 1; k += 2) {
    const ex = x + k * S * 0.32
    g.ellipse(ex, y - S * 0.1, S * 0.2, S * 0.24, white)
    g.circle(ex, y - S * 0.04, S * 0.1, 'night')
    g.poly([[ex - S * 0.26, y - S * (k < 0 ? 0.42 : 0.3)], [ex + S * 0.26, y - S * (k < 0 ? 0.3 : 0.42)], [ex + S * 0.26, y - S * (k < 0 ? 0.2 : 0.32)],
      [ex - S * 0.26, y - S * (k < 0 ? 0.32 : 0.2)]], DRW_MON_DARK)
  }
}

function drwBossBar(g, a, b, x, y, cs) {
  const def = ADV_BOSSES[b.k]
  const max = Math.max(1, b.max || (def ? def.hp : 1))
  const w = Math.max(30, cs * 2.4)
  g.rect(x - w / 2 - 1, y - 1, w + 2, 5, 'shadow', 2)
  g.rect(x - w / 2, y, w * a.clamp(b.hp / max, 0, 1), 3, b.guard ? 'iron' : 'bad', 1.5)
  // NOTE 2026-11 : les gardes du boss vivent sur lui (B.gates), renforcées au Puits dès l'étage 40 (A15).
  const gates = Array.isArray(b.gates) ? b.gates : []
  for (let k = 0; k < gates.length; k++) g.rect(x - w / 2 + w * gates[k] / max - 0.5, y - 1.5, 1, 6, 'ink')
}

// ===== Le Puits (A15) : l'Aventure (s.adv) et s.pit =====
function drwAdv(s) {
  return s.v === 'aventure' || s.v === 'puits'
}

// Mutations (P7) : teinte et pictogramme (fractions d'icône), par clé de PIT_MUTS.
const DRW_MUT_ICONS = {
  fuse: ['fire', [[0.2, 0], [0.8, 0], [0.56, 0.5], [0.8, 1], [0.2, 1], [0.44, 0.5]]],
  bolt: ['band', [[0.55, 0], [0.12, 0.58], [0.45, 0.58], [0.3, 1], [0.88, 0.38], [0.56, 0.38], [0.74, 0]]],
  shell: ['ice', [[0, 0.9], [0.12, 0.42], [0.5, 0.14], [0.88, 0.42], [1, 0.9]]],
  gobble: ['good', [[0, 0.2], [0.2, 0.55], [0.4, 0.2], [0.6, 0.55], [0.8, 0.2], [1, 0.55], [1, 0.95], [0, 0.95]]],
  trap: ['trap', [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]],
  stray: ['stone', [[0.2, 0.3], [0.5, 0.06], [0.86, 0.3], [0.92, 0.74], [0.5, 0.96], [0.1, 0.7]]],
  belt: ['ink', [[0.1, 0], [0.5, 0], [0.9, 0.5], [0.5, 1], [0.1, 1], [0.5, 0.5]]],
}
const DRW_GOALS = { chase: 'CHASSE', relays: 'FUSEES', rubble: 'EBOULEMENT', boss: 'BOSS' }

// Sous les joueurs : caisses minées (LOOT_TRAP), visibles dès le début de l'étage ; rangée de l'éboulement, qui clignote
// à 2 Hz sa dernière seconde (F14 ; rubble.dir : indice de DIRS, une colonne s'il va de côté) ; fusées.
function drwPitFloor(s, g, a, v) {
  const P = s.pit
  const L = v.L
  const cs = v.cell
  const R = P.goal === 'rubble' && P.rubble && P.rubble.t <= FPS && Math.floor(P.rubble.t * 4 / FPS) % 2 === 0 ? P.rubble : null
  const side = R && DIRS[R.dir] && DIRS[R.dir][0] !== 0
  for (let i = 0; i < s.grid.length; i++) {
    const c = i % s.cols
    const r = (i - c) / s.cols
    g.alpha(0.6 + 0.3 * Math.sin(a.t * 5))
    if (s.grid[i] === CELL_CRATE && s.loot && s.loot[i] === LOOT_TRAP) g.frame(L.x + c * cs, L.y + r * cs, cs, cs, 'bad', 2.2, 2)
    g.alpha(0.55)
    if (R && (side ? c : r) === R.row && s.grid[i] !== CELL_STONE && s.grid[i] !== CELL_PILLAR) g.rect(L.x + c * cs, L.y + r * cs, cs, cs, 'bad', 2)
  }
  g.alpha(1)
  const Q = P.relays || []
  for (let k = 0; k < Q.length; k++) drwRelay(g, a, Q[k], terCellX(L, Q[k].i % s.cols), terCellY(L, Math.floor(Q[k].i / s.cols)), cs * 0.17)
}

// Fusée-relais : éteinte sous un anneau d'or battant, en feu allumée ; double anneau pour la jumelle, qui veut deux
// pétards à la fois (P6).
// NOTE 2026-11 (F7, F8) : grise et petite (3 px de corps), on ne repérait pas les trois fusées, but du contrat ; l'or
// dit « bon à prendre ».
function drwRelay(g, a, q, x, y, u) {
  const tip = q.lit ? 'band' : 'ink'
  if (!q.lit) g.alpha(0.6 + 0.3 * Math.sin(a.t * 5))
  g.ring(x, y + u * 2, u * 2.8, 'band', u * 0.7)
  g.alpha(1)
  if (q.twin) g.ring(x, y + u * 2, u * 3.8, q.lit ? 'band' : 'ink', u * 0.5)
  if (q.lit) g.circle(x, y + u * 3.2 + Math.sin(a.t * 20) * u * 0.4, u * 1.1, 'fire2')
  g.poly([[x - u, y], [x - u * 2.2, y + u * 2.6], [x + u * 2.2, y + u * 2.6], [x + u, y]], tip)
  g.rect(x - u, y - u * 2, u * 2, u * 4.2, q.lit ? 'fire' : 'stone', u * 0.5)
  g.poly([[x - u, y - u * 2], [x, y - u * 3.8], [x + u, y - u * 2]], tip)
}

// Compteur du Puits, dans la marge de gauche (E11 : rien sur le terrain) ; REC : s.meta.pitRec, qui inclut a.best.
function drwPitHud(s, g, a, v) {
  const P = s.pit
  const w = v.L.x - v.L.rim - 6
  if (w < 30) return
  const x = 3 + w / 2
  const fit = (t, m) => ({ size: Math.min(m, w / (t.length * 6 + 2)), align: 'center' })
  const muts = []
  for (let j = 0; j < PIT_MUTS.length; j++) if (P.muts && P.muts[j] > 0) muts.push(j)
  const y = a.top + 38
  // NOTE 2026-11 : le bandeau du noyau écrit max(a.best, somme des scores) ; sans cette somme, le panneau disait
  // « REC 0 » à côté de « REC 537 ». Même formule, plus le record des comptes présents (A17).
  let team = 0
  for (let id = 0; id < a.players.length; id++) team += a.score(id)
  const rec = 'REC ' + Math.max(a.best || 0, (s.meta && s.meta.pitRec) || 0, team)
  const left = Math.max(0, Math.ceil(P.fuse / FPS))
  const f = a.clamp(P.fuse / Math.max(1, P.fuseMax), 0, 1)
  const t = left > 0 ? String(left) : 'MORT SUBITE'
  const Q = P.relays || []
  const goal = (DRW_GOALS[P.goal] || '') + (P.goal === 'relays' ? ' ' + Q.filter((q) => q.lit).length + '/' + Q.length : '')
  g.rect(3, a.top + 2, w, 54 + Math.ceil(muts.length / 3) * 10, 'shadow', 3)
  g.text('ETAGE', x, a.top + 4, 'stone', fit('ETAGE', 0.8))
  g.text(String(P.depth), x, a.top + 11, 'band', fit(String(P.depth), 2))
  g.text(rec, x, a.top + 27, 'ink', fit(rec, 0.8))
  g.line(6, y, w, y, 'night', 2.4)
  if (f > 0) g.line(6, y, 6 + (w - 6) * f, y, 'crate2', 2)
  if (f > 0) g.circle(6 + (w - 6) * f, y, 1.6 + 0.6 * Math.sin(a.t * 18), 'fire2')
  g.text(t, x, y + 3, left > 10 ? 'ink' : Math.floor(a.t * 2) % 2 ? 'band' : 'bad', fit(t, 0.8))
  g.text(goal, x, y + 11, 'fire', fit(goal, 0.7))
  for (let n = 0; n < muts.length; n++) {
    const ic = DRW_MUT_ICONS[PIT_MUTS[muts[n]].key]
    const lv = P.muts[muts[n]]
    const ix = 6 + (n % 3) * Math.floor((w - 4) / 3)
    const iy = y + 20 + Math.floor(n / 3) * 10
    if (ic) g.poly(ic[1].map((p) => [ix + p[0] * 7, iy + p[1] * 7]), ic[0])
    if (lv > 1) g.text(String(lv), ix + 8, iy + 1, 'ink', { size: 0.7 })
  }
}

// Carte d'étage (PH_STAGE, s.pit.card pas restants), sur le terrain assombri : « ETAGE 12 » au-dessus de l'annonce du
// contrat (a.announce, au milieu de l'écran) et, à l'étage d'un palier, la mutation qui entre en jeu en dessous.
// NOTE 2026-11 : le palier n tombe à l'étage n × PIT_TIER (7 paliers à l'étage 35, A19) et se lit dans s.pit.order[n - 1].
function drwPitCard(s, g, a, v) {
  const P = s.pit
  if (!(P.card > 0)) return
  const L = v.L
  const x = L.x + L.w / 2
  const o = P.order || []
  const m = P.tier > 0 && P.depth % PIT_TIER === 0 ? PIT_MUTS[o[(P.tier - 1) % o.length]] : null
  g.alpha(a.clamp(P.card / 6, 0, 0.85))
  g.rect(L.x, L.y, L.w, L.h, 'shadow')
  g.alpha(1)
  g.text('ETAGE ' + P.depth, x, L.y + L.h * 0.2, 'band', { size: 3, align: 'center' })
  // Contrat de l'étage, écrit par la carte (pitFloor ne l'annonce plus) : il ne peut plus arriver après elle.
  const goal = s.adv.boss ? ADV_BOSSES[s.adv.boss.k].name : DRW_GOALS[P.goal]
  if (goal) g.text(goal, x, L.y + L.h * 0.5, s.adv.boss ? 'bad' : 'band', { size: Math.min(1.6, (L.w - 8) / (goal.length * 6)), align: 'center' })
  // fresh : un bit par genre de monstre venu pour la première fois à cet étage, tous nommés (P7).
  const names = ADV_MONS.filter(function (mo, k) { return P.fresh >> k & 1 }).map(function (mo) { return mo.name })
  const neuf = 'NOUVEAU : ' + names.join(' ')
  if (names.length > 0) g.text(neuf, x, L.y + L.h * 0.88, 'bad', { size: Math.min(1.2, (L.w - 8) / (neuf.length * 6)), align: 'center' })
  if (m) g.text('PALIER ' + P.tier + ' : ' + m.name, x, L.y + L.h * 0.74, 'fire', { size: 1.2, align: 'center' })
}

// ===== Lot 6 : tapis (A19), cagnotte au gagnant (A20), terrain agrandi (A21), sens du tour (A22) =====

const DRW_BELT = '#252b4a'
const DRW_CHEVRON = [[-0.07, 0.26], [0.13, 0], [-0.07, -0.26], [-0.2, -0.26], [0, 0], [-0.2, 0.26]]
// NOTE 2026-11 : en temps réel, les chevrons vont à la vitesse du transport (une case en 0,5 s) ; au Plateau, où le
// tapis n'avance qu'au tour de table, leur défilé lent ne dit que le sens.
const DRW_BELT_HZ = 2
const DRW_BELT_HZ_PLA = 0.5

// A19 : sous les caisses, le butin et les pétards ; ombres des pierres et cibles des dalles par-dessus. Au Plateau,
// une pastille au bout de chaque segment compte les tours avant l'avance (s.plaBeltIn).
function drwBelts(s, g, a, v) {
  const B = s.belt
  if (!Array.isArray(B) || B.length !== s.cols * s.rows) return
  const cs = v.cell
  const ph = (a.t * 2 * (s.v === 'plateau' ? DRW_BELT_HZ_PLA : DRW_BELT_HZ)) % 1
  const left = s.v === 'plateau' && s.plaBeltIn > 0 ? Math.min(9, s.plaBeltIn) : 0
  for (let i = 0; i < B.length; i++) {
    const k = B[i]
    if (!(k >= 1 && k <= 4)) continue
    const c = i % s.cols
    const r = (i - c) / s.cols
    const dx = BELT_DIRS[k][0]
    const dy = BELT_DIRS[k][1]
    const x = terCellX(v.L, c)
    const y = terCellY(v.L, r)
    g.rect(x - cs * 0.42, y - cs * 0.42, cs * 0.84, cs * 0.84, DRW_BELT, cs * 0.12)
    // Deux chevrons par case, effacés au bord où ceux de la case suivante prennent le relais : un défilé sans couture.
    for (let j = 0; j < 2; j++) {
      const u = (j + ph) / 2 - 0.5
      g.alpha(0.85 * (1 - 4 * u * u))
      g.poly(DRW_CHEVRON.map((q) => [x + ((u + q[0]) * dx - q[1] * dy) * cs, y + ((u + q[0]) * dy + q[1] * dx) * cs]), DRW_WHITE)
    }
    g.alpha(1)
    if (left > 0 && (!terIn(s, c + dx, r + dy) || B[terIdx(s, c + dx, r + dy)] !== k)) {
      const R = Math.max(3, cs * 0.2)
      g.circle(x, y, R, 'band')
      g.text(String(left), x, y - 0.7 * R, 'night', { size: R / 5, align: 'center' })
    }
  }
}

// A20 : sous la cagnotte des ENJEUX, rappelé au BILAN avec l'or que les arrondis rendent à la banque (s.meta.rest).
function drwWinAll(s, g, a, y) {
  const m = s.meta || {}
  if (!m.winAll) return
  g.text('LE GAGNANT REMPORTE TOUT', a.W - 12, y, 'band', { size: 0.5, align: 'right' })
  if (s.phase !== PH_STAKES && m.rest > 0) g.text('RESTE A LA BANQUE : ' + m.rest + ' OR', a.W - 12, y + 6, 'stone', { size: 0.5, align: 'right' })
}

const DRW_GROWN_GAP = 6.5
// A21, A19 : terrain agrandi, tapis sans place (s.meta.grown, une ligne chacun), au pied des ENJEUX, la dernière en bas,
// sur un fond qui les détache d'une table pleine.
function drwGrown(s, g, a) {
  const L = s.meta && s.meta.grown
  if (!Array.isArray(L)) return
  for (let k = 0; k < L.length; k++) {
    const y = a.H - 10.5 - (L.length - 1 - k) * DRW_GROWN_GAP
    const w = (L[k].length * 6 - 1) * 0.5
    g.rect(a.W / 2 - w / 2 - 2, y - 1, w + 4, 5.5, 'night', 2)
    g.text(L[k], a.W / 2, y, 'fire', { size: 0.5, align: 'center' })
  }
}

// A22 : au premier tour de la manche (s.plaSensT, posé par le plateau), une flèche courbe fait le tour des départs
// dans l'ordre du jeu et finit sa course sur le premier joueur (s.plaFirst) ; la carte SENS montre le sens.
// NOTE 2026-11 : le sens montré se lit sur la cour (aire signée du tour des départs, y vers le bas : positive en sens
// horaire), et non sur a.turn.dir seul : avec des places tirées, l'ordre des id ne disait rien de la rotation visible
// et la flèche, qui passait par les panneaux en Z, traçait un 8 à travers la cour. À deux, a.turn.dir. Chaque courbe
// se creuse du côté du sens, donc hors de la cour, et la boucle tourne comme l'icône.
const DRW_SENS_LAP = 1.6

function drwSens(s, g, a, v) {
  const first = s.plaFirst >= 0 ? s.plaFirst : s.plaCur
  if (!(s.plaSensT > 0) || s.phase !== PH_PLAY || !(first >= 0)) return
  const turnDir = (s.plaDir || (a.turn && a.turn.dir)) === -1 ? -1 : 1
  const n = Math.min(a.players.length, s.pl.length)
  const P = []
  for (let k = 0; k < n; k++) {
    const id = ((first + turnDir * k) % n + n) % n
    const sp = Array.isArray(s.spawns) ? s.spawns[rulSeatOf(s, id)] : null
    if (s.pl[id] && s.pl[id].alive && sp) P.push([terCellX(v.L, sp[0]), terCellY(v.L, sp[1])])
  }
  const m = P.length
  let area = 0
  for (let k = 0; k < m; k++) area += P[k][0] * P[(k + 1) % m][1] - P[(k + 1) % m][0] * P[k][1]
  const dir = m >= 3 ? (area >= 0 ? 1 : -1) : turnDir
  const at = (q) => {
    const i = Math.floor(q) % m
    const t = q - Math.floor(q)
    const A = P[i]
    const B = P[(i + 1) % m]
    const cx = a.clamp((A[0] + B[0]) / 2 + (B[1] - A[1]) * 0.3 * dir, 3, a.W - 3)
    const cy = a.clamp((A[1] + B[1]) / 2 - (B[0] - A[0]) * 0.3 * dir, a.top + 3, a.H - 3)
    const u = 1 - t
    return [u * u * A[0] + 2 * u * t * cx + t * t * B[0], u * u * A[1] + 2 * u * t * cy + t * t * B[1]]
  }
  g.alpha(a.clamp(s.plaSensT / (0.5 * FPS), 0, 1))
  if (m >= 2) {
    // Compté sur le reste de la carte : la tête arrive sur P[0], le premier joueur, quand la carte s'éteint.
    const laps = s.plaSensT / (FPS * DRW_SENS_LAP)
    const q = (Math.ceil(laps) + 1 - laps) * m
    for (let k = 1; k <= 5; k++) { const p = at(q - k * 0.08); g.circle(p[0], p[1], 2.4 - k * 0.3, 'band') }
    const hd = at(q)
    const bk = at(q - 0.03)
    const len = Math.max(0.01, Math.hypot(hd[0] - bk[0], hd[1] - bk[1]))
    const ux = (hd[0] - bk[0]) / len
    const uy = (hd[1] - bk[1]) / len
    g.poly([[hd[0] + ux * 6, hd[1] + uy * 6], [hd[0] - uy * 4, hd[1] + ux * 4], [hd[0] + uy * 4, hd[1] - ux * 4]], 'band')
  }
  const x = v.L.x + v.L.w / 2
  // NOTE 2026-11 : sous le milieu, où les annonces du début de manche (terrain surprise, cour, défi) la recouvraient,
  // sauf si un pion ou un pseudo y tombe (B6, le départ du milieu du bas à 3, 5 et 6) : la première hauteur libre.
  const hit = (yy) => s.pl.some((p) => p.alive && Math.abs(drwPX(s, v, p) - x) < 40 + Math.max(v.cell / 2, 20) &&
    drwPY(s, v, p) + v.cell / 2 > yy - 11 && drwPY(s, v, p) - v.cell * (TAG_DY + 0.5) - 4 < yy + 11)
  const ys = [0.8, 0.62, 0.38, 0.2].map((f) => v.L.y + v.L.h * f)
  const free = ys.filter((yy) => !hit(yy))
  const y = free.length > 0 ? free[0] : ys[0]
  g.rect(x - 40, y - 11, 80, 22, 'shadow', 5)
  g.text('SENS :', x - 34, y - 4.9, 'band', { size: 1.4 })
  // Icône : boucle ouverte en haut, pointe dans le sens tiré (à l'écran, les angles croissent en sens horaire).
  const a0 = 0.6 - Math.PI / 2
  const a1 = a0 + Math.PI * 2 - 1.2
  const th = dir === 1 ? a1 : a0
  const nx = Math.cos(th)
  const ny = Math.sin(th)
  const px = x + 26 + nx * 6.5
  const py = y + ny * 6.5
  g.arc(x + 26, y, 6.5, a0, a1, 'band', 1.8)
  g.poly([[px - ny * dir * 4, py + nx * dir * 4], [px + nx * 2.9 + ny * dir * 0.7, py + ny * 2.9 - nx * dir * 0.7],
    [px - nx * 2.9 + ny * dir * 0.7, py - ny * 2.9 - nx * dir * 0.7]], 'band')
  g.alpha(1)
}

// ===== Contrat et aiguillage (socle) =====
// init construit tout l'état de DESIGN §11.1 ; update, draw, bot, stage, round, turnStart et timeout aiguillent vers
// les modules selon s.v (le mode du salon, a.variant).

function gameVariant(a) {
  return ['arcade', 'aventure', 'puits'].indexOf(a.variant) >= 0 ? a.variant : 'plateau'
}

// Fiche de recherche d'un robot (module IA), une par joueur.
function gameAiSlot() {
  return { plan: [], i: 0, sims: 0, best: -1, think: 0, wait: 0, prev: null }
}

function gameInit(a) {
  const v = gameVariant(a)
  const n = a.players.length
  const theme = THEMES.indexOf(a.opt.theme) >= 0 ? a.opt.theme : THEMES[0]
  const coop = v === 'aventure' || v === 'puits'
  const s = {
    v: v, phase: coop ? PH_PLAY : PH_STAKES, timer: 0,
    cols: 0, rows: 0, grid: [], floor: [], items: [], portals: [], exit: -1, spawns: [],
    bombs: [], nextBomb: 0, flames: [], fx: [], pl: [], wave: 0, chain: null,
    n: 0, deadline: 0, lastCrate: false, spiral: 0, crates0: 0,
    terrain: null, surprise: '', theme: theme,
    order: [], ranked: false, rank: [],
    meta: { stake: 0, part: [], pot: 0, gold: new Array(n).fill(0), grade: new Array(n).fill(1),
      xp: new Array(n).fill(0), dGold: new Array(n).fill(0), dXp: new Array(n).fill(0),
      dGrade: new Array(n).fill(0), settled: false },
    ai: [],
    adv: { stage: 0, mons: [], boss: null, coins: 0, exitOpen: false, won: false },
    ann: [], annWait: 0,
    // Limiteur de sons commun (rulSfx) : il court sur toute la partie, manches et niveaux compris.
    sfxLog: [], sfxBoom: -2 * SFX_WINDOW_STEPS,
    // Places de départ (avenant A3) : s.seat[id] est l'indice dans s.spawns de la place de id ; s.seatOff, le cran de
    // terSeats où l'Arcade fait tourner les places (arcSeats). Butin de la cour en miroir (A4) : s.loot, tenu par le terrain.
    seat: [], seatOff: 0, loot: [],
    // Ralenti du coup de grâce (A8), chutes de dalle-canon (A12), série et son des techniques (A10) ; rulStartRound
    // remet les trois derniers à zéro à chaque manche.
    slowTick: 0, drops: [], techRun: new Array(n).fill(0), techSnd: -1,
  }
  for (let id = 0; id < n; id++) s.ai.push(gameAiSlot())
  // NOTE 2026-11 : l'ordre d'arrivée au salon ne choisit plus la place (B3). En coop, Aventure et Puits gardent les
  // départs numérotés des cartes ; le Plateau tire un cran de terSeats, l'Arcade fait tourner les places (arcSeats).
  const ids = []
  for (let id = 0; id < n; id++) ids.push(id)
  s.seat = ids
  // A19 : terBuild peut céder un tapis tiré sans place à un autre terrain ; l'annonce suit donc s.surprise, relu après lui.
  terPickTerrain(s, a)
  terBuild(s, a)
  if (v === 'plateau') s.seat = terSeats(s, n, a.randInt(0, n - 1))
  rulStartRound(s, a)
  if (s.surprise !== '' && s.terrain[s.surprise]) metQueue(s, SURPRISE_NAMES[s.surprise], rulFxColor('band'))
  // Une fois par partie : la symétrie des caisses et de leur butin se dit, elle ne se devine pas (A4).
  if (!coop && s.crates0 > 0) metQueue(s, 'COUR EN MIROIR', rulFxColor('band'))
  metInit(s, a)
  if (v === 'arcade') arcInit(s, a)
  // Le SDK n'appelle pas stage en survie : le Puits charge son premier étage ici, puis enchaîne seul (A15).
  if (v === 'puits') pitInit(s, a)
  return s
}

// Coup de grâce en cours (avenant A8) : s.arc.slow en Arcade, s.plaSlow au Plateau, { t pas restants, c, r }.
function gameSlowing(s) {
  const sl = s.v === 'arcade' ? s.arc && s.arc.slow : s.v === 'plateau' ? s.plaSlow : null
  return !!sl && typeof sl === 'object' && sl.t > 0
}

// Un pas : les effets s'éteignent, les annonces sortent, la méta tient ses phases (enjeux, bilan) ; pendant ces
// phases le jeu fige sa propre action, pas le SDK (§7.2). Sinon le module du mode avance, robots compris.
// NOTE 2026-11 (A8) : pendant le coup de grâce, flammes, suie et étincelles n'avancent qu'un pas sur SLOW_RATE ;
// le compteur vit dans l'état, le miroir rejoue donc le même ralenti.
function gameUpdate(s, a) {
  if (gameSlowing(s)) {
    s.slowTick = (s.slowTick || 0) + 1
    if (s.slowTick % SLOW_RATE === 0) rulTick(s, a)
  } else {
    s.slowTick = 0
    rulTick(s, a)
  }
  metFlush(s, a)
  metUpdate(s, a)
  if (s.phase === PH_STAKES || s.phase === PH_BILAN || s.phase === PH_OVER) return
  aiThink(s, a)
  if (s.v === 'plateau') plaUpdate(s, a)
  else if (s.v === 'arcade') arcUpdate(s, a)
  else if (s.v === 'puits') pitUpdate(s, a)
  else advUpdate(s, a)
}

function gameDraw(s, g, a) {
  drwAll(s, g, a)
}

function gameBot(s, p, a) {
  return aiInput(s, p, a)
}

// Aventure : le SDK appelle stage au début de chaque niveau, le premier compris.
function gameStage(s, a) {
  if (s.v === 'aventure') advStage(s, a)
}

// Arcade (format match) : le SDK appelle round avant chaque manche, la première comprise.
function gameRound(s, a) {
  if (s.v === 'arcade') arcRound(s, a)
}

// Plateau : l'ordre des arguments du SDK (s, p, a) devient celui des modules (s, a, p).
function gameTurnStart(s, p, a) {
  if (s.v === 'plateau') plaTurnStart(s, a, p)
}

function gameTimeout(s, p, a) {
  if (s.v === 'plateau') plaTimeout(s, a, p)
}

Arcadian.game({
  title: 'Boom Royal',
  tagline: 'Fais sauter la cour du palais et reste le dernier debout',
  // Décision du propriétaire (2026-11-28) : huit places ; à 3, 5, 6 ou 7, le salon propose des robots jusqu'à 4 ou 8.
  players: { min: 2, max: 8, fair: [2, 4, 8] },
  controls: 'dpad+ab',
  duration: 1800,
  genre: ['arene', 'strategie', 'plateau'],
  tags: ['petards', 'grille', 'palais', 'tour-par-tour', 'coop'],
  render: 'flat',
  // Direction artistique propre (DESIGN §9) ; la caisse et ses lattes suivent l'option « Décor » (THEME_CRATE).
  palette: {
    night: '#151a33', pave: '#262d55', pave2: '#2d3563', column: '#4e5a9c', capital: '#7484d6', shadow: '#0b0e1f',
    crate: '#c98a4b', crate2: '#8d6134', bomb: '#2a1838', band: '#ffcf4a', fire: '#ff7a2f', fire2: '#ffe6a3',
    stone: '#8a8fa8', ice: '#a9def5', portal: '#b48cff', iron: '#9aa7b8', trap: '#e2584f', good: '#4fd27a',
    bad: '#ff4d5e', ink: '#f4f1ff',
  },
  // SDK v1.8 (règle Q5) : salon, étapes, podium, manette et miroir prennent l'habillage du jeu, plus rien d'Arcadian.
  // Fredoka pour les titres et Nunito pour le texte, rondes comme les bouilles ; couleurs de la palette : nuit et pavé
  // en fond, or des bandeaux en accent, feu en second. NOTE 2026-11 : muted vaut stone (5,4:1 sur night) faute
  // d'une couleur de texte discret dans la palette ; ink sur night passe 15:1 et band sur night 11:1 (Q5 : 4,5 et 3).
  theme: {
    font: { title: 'fredoka', text: 'nunito' },
    colors: { bg: 'night', panel: 'pave', ink: 'ink', muted: 'stone', accent: 'band', accent2: 'fire', good: 'good', bad: 'bad' },
    radius: 14,
    border: 2,
  },
  // SDK v1.8 (règle H7) : sons de cour en fichiers libres, tous en CC0, servis depuis web/assets/audio/boom-royal/ ;
  // le CREDITS.md de ce dossier dit l'origine, la fabrication et le poids de chacun. Les dix noms communs changent de
  // timbre et gardent leur sens (H3) ; elimine dit une sortie (rulEliminate), grade une montée de grade (metSettle).
  // NOTE 2026-11 : meche, pose, chaine, bonus et mise, fabriqués aussi, n'ont pas encore de place dans le jeu et
  // attendent l'écoute du propriétaire : déclarés sans être joués, l'écran les chargerait pour rien.
  sound: {
    files: {
      blip: 'blip.mp3', coin: 'coin.mp3', jump: 'jump.mp3', shoot: 'shoot.mp3', hit: 'hit.mp3', boom: 'boom.mp3',
      power: 'power.mp3', bounce: 'bounce.mp3', lose: 'lose.mp3', win: 'win.mp3', elimine: 'elimine.mp3',
      grade: 'grade.mp3',
    },
    music: { lobby: 'musique-salon.mp3', play: 'musique-partie.mp3', tense: 'musique-tension.mp3', podium: 'musique-podium.mp3' },
    credits: [
      { file: 'blip.mp3', title: 'Interface Sounds (pluck_001)', author: 'Kenney',
        source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
      { file: 'coin.mp3', title: 'RPG Audio (handleCoins2)', author: 'Kenney',
        source: 'https://kenney.nl/assets/rpg-audio', license: 'CC0-1.0' },
      { file: 'jump.mp3', title: 'Interface Sounds (maximize_004)', author: 'Kenney',
        source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
      { file: 'shoot.mp3', title: 'Impact Sounds (impactWood_light_002)', author: 'Kenney',
        source: 'https://kenney.nl/assets/impact-sounds', license: 'CC0-1.0' },
      { file: 'hit.mp3', title: 'Impact Sounds (impactPunch_medium_000)', author: 'Kenney',
        source: 'https://kenney.nl/assets/impact-sounds', license: 'CC0-1.0' },
      { file: 'boom.mp3', title: '25 CC0 bang / firework SFX (bang_09)', author: 'rubberduck',
        source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
      { file: 'power.mp3', title: 'Interface Sounds (confirmation_002)', author: 'Kenney',
        source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
      { file: 'bounce.mp3', title: '100 CC0 SFX (spring_03)', author: 'rubberduck',
        source: 'https://opengameart.org/content/100-cc0-sfx', license: 'CC0-1.0' },
      { file: 'lose.mp3', title: 'Happy and Sad Tuba Fanfare (fanfaresad)', author: 'Trex0n (Cal McEachern)',
        source: 'https://opengameart.org/content/happy-and-sad-tuba-fanfare', license: 'CC0-1.0' },
      { file: 'win.mp3', title: 'Trumpet Fanfare (castlefanfare)', author: 'gchoc (Graciano Choc, Bz.gamedev)',
        source: 'https://opengameart.org/content/trumpet-fanfare', license: 'CC0-1.0' },
      { file: 'elimine.mp3', title: 'Music Jingles (jingles_PIZZI01)', author: 'Kenney',
        source: 'https://kenney.nl/assets/music-jingles', license: 'CC0-1.0' },
      { file: 'grade.mp3', title: 'Happy and Sad Tuba Fanfare (fanfarehappy)', author: 'Trex0n (Cal McEachern)',
        source: 'https://opengameart.org/content/happy-and-sad-tuba-fanfare', license: 'CC0-1.0' },
      { file: 'musique-salon.mp3', title: "The Lord's Court", author: 'Umplix',
        source: 'https://opengameart.org/content/the-lords-court', license: 'CC0-1.0' },
      { file: 'musique-partie.mp3', title: 'Harpsichord Flurry', author: 'Spring Spring (Julie Damsgaard)',
        source: 'https://opengameart.org/content/harpsichord-flurry', license: 'CC0-1.0' },
      { file: 'musique-tension.mp3', title: 'Battle Theme B for RPG', author: 'cynicmusic',
        source: 'https://opengameart.org/content/battle-theme-b-for-rpg', license: 'CC0-1.0' },
      { file: 'musique-podium.mp3', title: 'Triumphant', author: 'Emma_MA',
        source: 'https://opengameart.org/content/triumphant', license: 'CC0-1.0' },
    ],
  },
  save: true,
  howto: {
    aim: 'Reste le dernier debout quand la cour se referme',
    pad: { dpad: "Avancer d'une case", a: 'Poser un pétard', b: 'Finir mon tour' },
    // NOTE 2026-11 : deux astuces au plus (S3) ; celle des revenants (décision du propriétaire, 2026-11-29) prend la
    // place de celle des pierres, que l'objectif dit déjà (la cour se referme).
    tips: ['Un pétard explose après 4 tours de joueur', 'Éliminé, tu deviens revenant et tu lances des pétards'],
  },
  variants: {
    plateau: {
      // Effectif, durée et fiche sont ceux de la base (§20).
      // A22 : le noyau tire à chaque manche le premier joueur et le sens (a.turn.dir), comme le sensTour du MATLAB.
      label: 'Plateau', mode: 'turns', turn: { seconds: 7, option: 'chrono', order: 'random' },
      // SDK v1.8 : mise commune réglée par le chef au salon (étape des mises), lue par a.stake(p) dans metWant.
      // Ni l'Aventure ni le Puits n'en ont : en coopération, ni mise, ni enjeux (metCoop).
      bets: { min: 0, max: 100000, step: [1, 10, 100], default: 10 },
    },
    arcade: {
      label: 'Arcade', format: 'match', rounds: { wins: 3, max: 9 }, players: { min: 2, max: 8, fair: [2, 4, 8] }, duration: 1800,
      bets: { min: 0, max: 100000, step: [1, 10, 100], default: 10 },
      howto: {
        aim: 'Gagne trois manches en restant le dernier debout',
        pad: { dpad: 'Se déplacer', a: 'Poser un pétard', b: 'Pousser, arrêter' },
        tips: ['Éliminé, tu deviens revenant et tu lances des pétards', 'À 90 secondes, la mort subite referme la cour'],
      },
    },
    aventure: {
      label: 'Aventure', format: 'adventure', goal: 'coop', stages: 12, players: { min: 1, max: 4 }, duration: 3600,
      // NOTE 2026-11 : l'accroche de base (dernier debout) contredisait sur la fiche le but d'un mode en équipe (E1).
      tagline: 'Traverse le palais en équipe et terrasse ses trois boss',
      howto: {
        aim: 'Bats les monstres et passe le portail avec tes amis',
        pad: { dpad: 'Se déplacer', a: 'Poser un pétard', b: 'Pousser, arrêter' },
        // NOTE 2026-11 : l'astuce des revenants (2026-11-29) remplace « Largeur et Hauteur ne comptent pas ici » (S3).
        tips: ['Deux pétards de deux joueurs ensemble font double dégât', 'Éliminé, revenant au bord : abats un monstre pour revenir'],
      },
    },
    puits: {
      label: 'Le Puits', format: 'survival', goal: 'coop', players: { min: 1, max: 4 }, duration: 3600,
      tagline: 'Plonge en équipe au fond d’un puits sans fin',
      howto: {
        aim: 'Descends le plus bas possible avec tes amis',
        pad: { dpad: 'Se déplacer', a: 'Poser un pétard', b: 'Pousser, arrêter' },
        // NOTE 2026-11 : l'astuce des revenants (2026-11-29) remplace « Largeur et Hauteur ne comptent pas ici » (S3).
        tips: ['La mèche du puits ferme chaque étage ; tous les 5, il change', 'Éliminé, revenant au bord : abats un monstre pour revenir'],
      },
    },
  },
  // NOTE 2026-11 : « Chrono du tour » au lieu du libellé du DESIGN (17 caractères, au-delà de la borne de 16 que le
  // DESIGN se fixe) ; le chrono va de 4 à 16 s par pas de 1 (le MATLAB : 4, 7, 10, 13, 16). Largeur et Hauteur (A21)
  // remplacent « Taille » : impaires, la largeur bornée à 13 au Plateau (terSizeWH).
  options: {
    largeur: { label: 'Largeur', type: 'choice', choices: ['auto', '5', '7', '9', '11', '13', '15', '17'], default: 'auto' },
    hauteur: { label: 'Hauteur', type: 'choice', choices: ['auto', '5', '7', '9', '11'], default: 'auto' },
    caisses: { label: 'Caisses', type: 'range', min: 0, max: 5, default: 5 },
    vies: { label: 'Vies', type: 'range', min: 1, max: 5, default: 2 },
    chrono: { label: 'Chrono du tour', type: 'range', min: 4, max: 16, default: 7 },
    traverse: { label: 'Souffle perçant', type: 'toggle', default: true },
    glace: { label: 'Sol de glace', type: 'toggle', default: false },
    passages: { label: 'Passages', type: 'toggle', default: false },
    barres: { label: 'Barres de fer', type: 'toggle', default: false },
    dalles: { label: 'Dalles piégées', type: 'toggle', default: false },
    tapis: { label: 'Tapis roulants', type: 'toggle', default: false },
    surprise: { label: 'Terrain surprise', type: 'toggle', default: true },
    theme: { label: 'Décor', type: 'choice', choices: ['bois', 'brique', 'sable', 'marais', 'amethyste', 'lagon'], default: 'bois' },
    // NOTE 2026-11 (SDK v1.8) : l'option « Mise d'or » est retirée ; la mise se règle à l'étape des mises du salon
    // (bets des modes Plateau et Arcade) et se lit par a.stake(p). La cagnotte reste un réglage du chef : a.pot()
    // la rend quand le noyau la donne, cette option sinon (metPotMode).
    // A20 : 'gagnant', le premier prend toute la cagnotte (metSettle) ; sans effet en coop et sans mise.
    cagnotte: { label: 'Cagnotte', type: 'choice', choices: ['rangs', 'gagnant'], default: 'rangs' },
  },
  init: gameInit,
  update: gameUpdate,
  draw: gameDraw,
  bot: gameBot,
  stage: gameStage,
  round: gameRound,
  turnStart: gameTurnStart,
  timeout: gameTimeout,
})
