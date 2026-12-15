// Boom Royal : jeu officiel Arcadian, tournoi de pétardiers sur grille, réécriture du jeu de plateau MATLAB du propriétaire.
// Rôle : quatre modes (Plateau au tour par tour, Arcade en manches temps réel, Aventure et Puits en coop), un même cœur.
// Contrat : sdk/SPEC.md (v1.10) et sdk/PROTOCOL.md §17 à §20 (render 'flat', variants, match, robots à niveaux, save ;
// v1.10 : cartes `maps` prouvées par le noyau (O7), `fair` de la Cour, sols en `set`, préréglages, camps `sides` ;
// qualité de salon §23 : couleurs de places sûres (Q5), aides `aids` (Y7), priorités `sound.prio` (H2) ; v1.11 à
// v1.13, PROTOCOL §22 : ralenti, émotes, `rounds.option` ; serveur 2.11.0). Aventure et Puits de 1 à 8 (L3-35).
// Invariants : tout ce qui change vit dans `s` ; hasard par a.rand() seulement ; draw et bot ne font que lire.
// Testé par : npm run validate (et -- --bench), scripts/test-sdk.js, test-boom-cours.js ; assemblé par assemble.js.
//
// Ordre d'arrivée des notions (Q2-2, PLAN-QUALITE 58) : une à la fois, pour qu'un groupe neuf apprenne en jouant.
//   1. Première manche : poser, fuir, ramasser ; rien d'autre à l'écran (ni défi, ni couronne, ni enjeux).
//   2. Dès la première manche gagnée : la couronne du meneur. 3. Dès la manche 2 : le défi de manche (Arcade).
//   4. Groupe neuf (personne n'a de sauvegarde, s.novice) : ENJEUX réduits (or et rivalités cachés). NOTE 2026-12
//      (2.11.3, décision du propriétaire) : plus de Débutants d'office, le jeu joue ce que l'écran montre.
//   5. Sols, Règle de manche et Tournée des cours : seulement si le chef les choisit ; chaque sol est expliqué à sa
//      première rencontre (L3-49).

// ===== Grille (§4.1, §11.1) =====
const CELL_FLOOR=0,CELL_PILLAR=1,CELL_CRATE=2,CELL_STONE=3
const FLOOR_PLAIN=0,FLOOR_ICE=1,FLOOR_PASSAGE=2,FLOOR_TRAP=3,FLOOR_BAR=4,FLOOR_EXIT=5

const DIRS=[[1,0],[-1,0],[0,1],[0,-1]]
const NO_OWNER=-1

// [effectif maximal, colonnes, lignes] de la cour « Classique » (§4.1). À 8, toujours 11 × 11 (SQUARE_EIGHT).
// NOTE 2026-12 (lot 2, 38a) : plus de Largeur ni de Hauteur ; la Cour donne la taille, prouvée à chaque effectif
// proposé. Q2-18 : à 4 en Arcade, 13 × 11 et 15 × 11 tiennent tous deux le couloir de 10 à 45 s avant le premier
// contact (médianes 30,9 et 35,8 s, 24 manches de robots de niveau 3, 2026-12-13) : 13 × 11 ; 15 × 11 reste à 5.
const AUTO_PLATEAU=[[2,7,7],[4,9,9],[7,11,11],[8,11,11]]
const AUTO_ARCADE=[[4,13,11],[5,15,11],[7,17,11],[8,11,11]]
// « Classique petite » (duel seul, fair [2]) et « Classique grande » (fair [2, 4]) : [colonnes, lignes] par mode.
const CLASSIC_SMALL=[9,7],CLASSIC_BIG_ARCADE=[17,11],CLASSIC_BIG_PLATEAU=[13,11]
// Côté du seul carré qui loge huit départs en orbite des huit symétries, abris disjoints (sur 9 × 9, deux abris
// voisins se touchent en (4, 0)).
const SQUARE_EIGHT=11
const ADV_COLS=15,ADV_ROWS=11
// Densité de caisses : chaque case libre devient caisse avec la probabilité caisses / CRATE_STEPS (C1-026).
const CRATE_STEPS=5
const GRID_MAX_CELLS=500
// Placement (terLayout) : panneaux latéraux du Plateau (MATLAB L51-104), marge, liseré de pierre où courent les
// revenants de l'Arcade.
const LAYOUT_SIDE_PLATEAU=58
// NOTE 2026-12 (décision 8) : valant 4, une cour large (hauteur 5, ou 13 à 17 sur 7 ou 9) collait au bord et
// drwHudLayout n'avait plus la place d'une colonne (DRW_COL_MIN) : ni panneaux ni cartes en Arcade. La colonne
// prend le bord (LAYOUT_SIDE + LAYOUT_MARGIN + LAYOUT_RIM) moins le liseré et 6 de jeu, soit LAYOUT_SIDE - 3 : 31.
const LAYOUT_SIDE=34,LAYOUT_MARGIN=3,LAYOUT_RIM=6
// Bande au-dessus du liseré hors coop : compteur des pierres, jauge et défi n'y couvrent plus la rangée du haut ni
// ses pseudos.
const LAYOUT_TOP_BAND=9
// Départs à pas inégal (terRimSpread, A3) : 3 cases au plus du pas égal vers un voisin, glissés d'une case par essai.
const SPAWN_GAP_SLACK=3,SPAWN_MOVE=1
// Pseudo à TAG_DY case au-dessus du centre du pétardier ; les noms de technique naissent juste au-dessus.
const TAG_DY=0.78

// Genres de monstres, de boss et d'alertes d'Aventure et du Puits (WARN_STONE : pierre folle du Puits, A15).
const MON_MECHON=0,MON_FOUINEUR=1,MON_SPECTRE=2,MON_GOBE=3,MON_CARAPACE=4,MON_ECLAIR=5
const BOSS_TONNEAU=0,BOSS_REINE=1,BOSS_ARTIFICIER=2
const WARN_DROP=0,WARN_FROST=1,WARN_FIRE=2,WARN_SUMMON=3,WARN_STONE=4

// ===== Joueurs au départ (C1-005, §4.2) =====
// NOTE 2026-12 (demande du propriétaire, 2026-12-14) : personne ne pousse au départ, dans aucun mode (2.11.3 : coop
// comprise) ; la poussée vient du bonus POUSSEE, ou de la case « Poussée pour tous » du réglage Départ (rulPushStart).
const START_CAP=2,START_RANGE=1,START_MOVES=3,START_FUSE_TURNS=4,START_PUSH=0
const MAX_LIVES_RT=5,MAX_RANGE_RT=8
const SPEED_START=3.2,SPEED_STEP=0.5,SPEED_MAX=6,SPEED_MIN=2
// Mèche en temps réel, en secondes (converties en pas par FPS).
const FUSE_RT=2.4,FUSE_STEP_RT=0.4,FUSE_MIN_RT=1.2,FUSE_MAX_RT=4
const FPS=60
// NOTE 2026-12 (2.12.1) : raccourci de Array.isArray, lu 150 fois (A5).
const isArr=Array.isArray
// Même raison : Math.max, min, abs, floor, round et ceil, lus près de 800 fois.
const mMax=Math.max,mMin=Math.min,mAbs=Math.abs,mFloor=Math.floor,mRound=Math.round,mCeil=Math.ceil
// Invulnérabilité après un coup, en temps réel seulement (E8) ; le Plateau n'en a pas, comme le MATLAB (C2-079).
const INVULN_RT=2
const PUSH_BASE_SPEED=6,PUSH_STEP_SPEED=2

// ===== Objets (§4.2, tirage exact C2-073) =====
const IT_NONE=0,IT_BOMB=1,IT_RANGE=2,IT_MOVE=3,IT_SHORT=4,IT_LIFE=5,IT_BOMB_DOWN=6,
	IT_RANGE_DOWN=7,IT_MOVE_DOWN=8,IT_LONG=9,IT_LIFE_DOWN=10,IT_DEATH=11,IT_PUSH=12
// Malus (pour le titre GOURMAND et l'IA).
const ITEM_BAD=[false,false,false,false,false,false,true,true,true,true,true,true,false]
// Tirage : a = 1..7 ; a ≤ 5 → objet a ; sinon b = 1..7 : (6,1..3) → 6..8, (7,1..3) → 9..11, b ∈ {4,5} → c = 1..5, b ∈ {6,7} → rien.
const DRAW_SIDES=7,DRAW_GOOD=5,DRAW_BAD_ROWS=3,DRAW_REROLL_MAX=5
// Temps réel : « rien » devient POUSSEE une fois sur deux (§4.2).
const PUSH_DRAW_CHANCE=0.5
// Couleurs des effets du SDK (a.announce, a.popup, a.burst). NOTE 2026-11 : le noyau ne lit def.palette que pour g ;
// un nom propre au jeu donné à un effet lève F5. Copie de `palette` (littérale, F21), à tenir égale (rulFxColor).
const FX_HEX={ band: '#f6cb53',good: '#4fd27a',bad: '#ff4d5e',portal: '#b692f9',ice: '#a9def5',ink: '#f4f1ff',
	fire: '#f57d39',stone: '#8a8fa8' }
// MORT SUBITE (objet 11) : l'échéance des pierres avance de 5 tours (Plateau) ou de 10 s (temps réel).
const DEATH_TURNS=5,DEATH_SECONDS_RT=10

// ===== Arène qui se referme (§4.4, C1-051, C3-014 à C3-025) =====
// Plateau : D = round((floor(caisses0^0.6) + ceil(cols × rows / 2.5) + 10) × (perçant ? 1 : 1.2)).
const STONE_POW=0.6,STONE_AREA_DIV=2.5,STONE_BASE=10,STONE_SLOW=1.2
// Plus de caisses : une fois, D = min(D, n + 1 + 10), le MATLAB testant au tour suivant (C1-063).
const STONE_LAST_CRATE=10
// Temps réel : mort subite à 75 % de la manche (90 s), une pierre toutes les 0,35 s.
// NOTE 2026-11 : la manche durait 150 s, au-delà des 120 s qu'un match permet (P9) ; la mort subite reste à 90 s.
const RT_ROUND_SECONDS=120,RT_SUDDEN_RATIO=0.75,RT_STONE_SECONDS=0.35
// Pierres ombrées (A1) : les 3 prochaines au plus, marquées 3 tours de joueur (Plateau) ou 3 intervalles, 1,05 s
// (temps réel), avant leur chute ; délai de chaque ombre : rulStoneWarned. MORT SUBITE est annoncée STONE_WARN_SECONDS
// avant la première pierre, qui n'écrase qu'une case ombrée depuis 0,5 s au moins (sinon elle attend un intervalle) ;
// compte à rebours en gros chiffres (5 à 1) avant la mort subite.
const STONE_WARN=3,STONE_WARN_SECONDS=3,STONE_MARK_MIN_SECONDS=0.5,STONE_COUNT_SECONDS=5
// Cour en miroir (A4) : butin pas encore tiré (cartes d'Aventure), et durée de l'étincelle des caisses jumelles.
const LOOT_NONE=-1,ECHO_SECONDS=1

// ===== Rythme et animation (en secondes, converties en pas) =====
const WAVE_SECONDS=0.3,FLAME_SECONDS=0.45,REPEAT_SECONDS=0.22,SOOT_SECONDS=1.6,SPARK_SECONDS=0.5,
	ZOOM_SECONDS=0.6,STONE_FALL_SECONDS=0.4,DROP_SECONDS=0.5
// Limiteur de sons commun (rulSfx, H2 : 8 par seconde au plus) : 7 sons du jeu par seconde, une place laissée au
// noyau ; une explosion peut prendre la place du plus ancien son si la fenêtre n'en a pas encore.
const SFX_WINDOW_MAX=7,SFX_WINDOW_STEPS=FPS
// Aventure : pas de pierres (échéance hors d'atteinte, nombre fini pour survivre à JSON).
const NO_DEADLINE=1e9
// Bornes des tableaux de s (§11, 500 éléments au plus).
const MAX_BOMBS=120,MAX_FLAMES=400,MAX_FX=80,WAVE_GUARD=64

// ===== Score affiché et classement (§4.5) =====
const PTS_CRATE=1,PTS_LIFE=5,PTS_SURVIVE=25

// ===== Phases (§11.1) =====
const PH_STAKES='stakes',PH_PLAY='play',PH_RESOLVE='resolve',PH_BILAN='bilan',PH_OVER='over',
	PH_STAGE='stage'

// ===== Options (§3) =====
const THEMES=['bois','brique','sable','marais','amethyste','lagon']
// Caisse et lattes par thème (crate, crate2 = 30 % plus sombre).
const THEME_CRATE={
	bois: ['#c98a4b','#8d6134'],brique: ['#c4553b','#893b29'],sable: ['#d8a657','#97743d'],
	marais: ['#7a8f3c','#55642a'],amethyste: ['#8e5fc7','#63438b'],lagon: ['#2fa8b5','#21767f'],
}
// Terrains que la case « Surprise » peut ajouter (T10) ; le perçant reste l'affaire de son option.
const SURPRISES=['ice','passages','bars','traps','belts']
// NOTE 2026-12 (lot 2, 38b) : les six bascules de sols ne font plus qu'une option `sols` de type set ; chaque case
// donne la clé de s.terrain qu'elle allume (terPickTerrain, seul lecteur). Défaut [] (Q2-1) : la surprise ne vit
// plus que dans le préréglage Chaos.
const SOL_TERRAIN={ glace: 'ice',passages: 'passages',barres: 'bars',dalles: 'traps',tapis: 'belts' }
// NOTE 2026-12 (Q2-18) : à 8, tapis et barres seraient retirés d'office s'ils sortaient le premier contact du couloir
// de 10 à 45 s. Médianes du 2026-12-13 (24 manches d'Arcade, robots de niveau 3) : 18,6 s sans sol, 21,5 s avec
// tapis, 18,3 s avec barres, 10,6 s avec les cinq : rien n'est retiré.
const SURPRISE_NAMES={ ice: 'SOL DE GLACE',passages: 'PASSAGES',bars: 'BARRES DE FER',traps: 'DALLES PIEGEES',
	belts: 'TAPIS ROULANTS' }

// ===== Cartes d'Aventure (lecture par terLoadMap) =====
// Une ligne par rangée, ADV_COLS caractères ; 1 à 4 marquent les départs (5 à 8 posés par terZoneStarts en coop
// large). '.' sol, '#' pilier, 'x' caisse, '?' caisse au hasard (probabilité ADV_RANDOM_CRATE), '~' glace, 'o' passage,
// '^' dalle, '=' barre, 'E' sortie, 'e' caisse sur la sortie.
const ADV_RANDOM_CRATE=0.5

// ===== Piliers de glace (C1-037 à C1-040), coordonnées du MATLAB : x de 1 à x1, y de 1 (bas) à y1 (haut) =====
// Une valeur v ≤ 0 se lit « taille + v » (0 = x1 ou y1, -1 = x1 - 1…). Au-delà de 11, la table de 11 sert.
// NOTE 2026-11 : les 5 × 5 du MATLAB sont écartés (DESIGN §12), leur table et sa borne de joueurs avec.
const ICE_BY_COLS={
	7: [[4,1],[4,0],[3,-1],[5,2]],
	9: [[5,-3],[4,1],[6,0],[3,-1],[7,2]],
	11: [[4,1],[8,0],[3,-1],[5,-1],[9,2],[7,2],[5,-3],[7,-3],[5,-5]],
}
const ICE_BY_ROWS={
	7: [[1,4],[0,4],[2,3],[-1,5]],
	9: [[-3,5],[1,6],[0,4],[2,3],[-1,7]],
	11: [[1,8],[0,4],[2,3],[-1,9],[2,5],[-1,7],[-3,5],[-3,7],[-5,5]],
}

// ===== Robots, titres, annonces : constantes partagées par plusieurs modules =====
const BOT_LEVELS=5,ANNOUNCE_GAP=186,AWARD_FALLBACK='BON PUBLIC'

// ===== Coup de grâce et duel (avenant A8) =====
// Le ralenti suit la manche jouée, vainqueur connu : il ne touche à aucune fenêtre de réaction (C11). Flammes, suie
// et étincelles n'y avancent qu'un pas sur SLOW_RATE (gameUpdate).
const SLOW_SECONDS=1.2,SLOW_RATE=4,SLOW_ZOOM=1.35,DUEL_NAMES_SECONDS=2

// ===== Techniques nommées (avenant A10, tableau « Techniques à découvrir ») =====
// L'indice de chaque technique est sa place dans TECH_NAMES : le carnet (A17) et le défi (A14) le gardent, l'ordre ne
// doit donc plus changer. Noms de 16 caractères au plus (G1) ; CHAINE reçoit son compte à l'affichage (« CHAINE 4 »).
const TECH_CHAIN=0,TECH_RELAY=1,TECH_DOUBLE=2,TECH_TRIPLE=3,TECH_KICK=4,TECH_FAST=5,TECH_SYNC=6,
	TECH_BARS=7,TECH_TRAP=8,TECH_SLIDE=9,TECH_PORTAL=10,TECH_CANON=11,TECH_CATCH=12,TECH_CLOSE=13,
	TECH_CRUSH=14,TECH_LAST=15,TECH_REVENGE=16,TECH_REGICIDE=17,TECH_DELIVERY=18
const TECH_NAMES=['CHAINE','RELAIS','DOUBLE','TRIPLE','BUTEUR','MECHE ECLAIR','SYNCHRO','BARRES','PIEGE',
	'GLISSADE','PORTAIL','CANON','AMORTI','AU RAS','ECRASE','DERNIER MOT','VENGEANCE','REGICIDE','LIVRAISON']
// Points de style (p.stats.style), à part du score : ni classement, ni manches, ni survie (A10). VENGEANCE à 0 (Q2-3) :
// un titre sans points, pour ne pas payer l'acharnement.
// NOTE 2026-12 (demande du propriétaire) : AMORTI (arrêter au bouton B un pétard qui file) n'existe plus, B n'a plus
// d'action en temps réel. Son indice reste réservé (carnets déjà gardés) ; TECH_RETIRED le tient hors des conseils, des
// défis et des cases vides du carnet.
const TECH_RETIRED=[TECH_CATCH]
const TECH_STYLE=[1,3,2,4,2,2,4,3,4,3,4,3,2,1,3,3,0,3,4]
// CHAINE : il faut 3 de ses pétards dans la même chaîne ; +1 de style par pétard au-delà, 5 au plus.
const TECH_CHAIN_MIN=3,TECH_STYLE_MAX=5
// MECHE ECLAIR en temps réel : le pétard touche moins de 1,4 s après sa pose. SYNCHRO : deux poses à 0,5 s d'écart au moins.
const TECH_FAST_RT=1.4,TECH_SYNC_GAP=0.5
// Série de la manche (a.sfx('coin', k)) : 12 au plus, comme le palier du SDK.
const TECH_RUN_MAX=12

// ===== Dalle-canon (avenant A12) =====
// La cible se montre 0,6 s avant la chute (E11, C11) ; 20 chutes en attente au plus (§11, tableaux bornés).
const DROP_WARN_SECONDS=0.6,MAX_DROPS=20

// ===== Générateur d'étages du Puits (avenant A16, terGen* dans 10-terrain.js) =====
// Gabarits : la moitié gauche (colonnes 0 à 7 d'une grille de 15 × 11, la colonne 7 est l'axe) ; l'autre moitié se fait
// en miroir gauche-droite ou en symétrie centrale. '#' pilier, '.' sol. Tous symétriques haut-bas : on n'en écrit que
// les rangées 0 à 5, le bas s'en tire en miroir.
const GEN_E='........',GEN_O='.#.#.#.#',GEN_W='.......#'
const GEN_SHAPES=[
	[GEN_E,GEN_O,GEN_E,GEN_O,GEN_E,GEN_O],
	[GEN_E,GEN_O,GEN_E,GEN_O,'....#...','.#.#....'],
	[GEN_E,GEN_O,GEN_E,'##.####.',GEN_E,GEN_O],
	[GEN_W,GEN_O,GEN_E,GEN_O,GEN_W,GEN_O],
	[GEN_E,GEN_O,GEN_E,'.#.#.##.','.....#..','.#.#....'],
	[GEN_E,'.##.##.#','.#...#..','...#...#','.#.##.#.','.#......'],
].map((half)=>half.concat(half.slice(0,-1).reverse()))
// Départs sur un côté, par effectif : colonnes (côté haut ou bas) ou rangées (côté gauche ou droit). Impaires pour
// que l'abri en L tombe sur une case paire, hors des piliers du damier.
const GEN_LANES_COL=[[7],[5,9],[3,7,11],[1,5,9,13]]
const GEN_LANES_ROW=[[5],[3,7],[1,5,9],[1,3,7,9]]
// Menace (étape 5) : coût et étage d'arrivée de chaque genre (ordre de ADV_MONS), budget selon l'effectif.
const GEN_MON_COST=[1,2,2,3,3,4],GEN_MON_FROM=[1,3,5,7,9,12],GEN_TEAM_MULT=[1,1.3,1.6,1.9]
const GEN_MON_MAX=24
// Monstres du Puits plus vifs avec la profondeur : vitesse × (1 + min(GEN_SPEED_CAP, GEN_SPEED_STEP × étage)).
const GEN_SPEED_STEP=0.01,GEN_SPEED_CAP=0.35
const GEN_TRIES=8,GEN_SAFE_DIST=6,GEN_AXIS_DIST=5,GEN_EXIT_DIST=10
// Contrats (façon d'ouvrir les deux trous) et étage d'ouverture ; un étage de boss tous les PIT_BOSS_EVERY.
// NOTE 2026-12 (2.11.1, AVENTURE-PUITS P2) : PLONGEE (bouchons à casser) remplace CHASSE, contraire au Puits où les
// monstres ne sont que des obstacles ; l'éboulement n'est plus un contrat, il tombe à chaque étage.
const GEN_GOALS=['dive','relays'],GEN_GOAL_FROM=[1,3]
const PIT_BOSS_EVERY=10
const GEN_TERRAINS=['ice','passages','bars','traps','pierce']
// Lettres de plus dans les cartes produites : fusée-relais et fusée jumelle (lues comme du sol par terLoadMap).
const GEN_RELAY='R',GEN_TWIN='T'

// ===== Le Puits (avenant A15) : descente sans fin en coop =====
// NOTE 2026-12 (2.11.1, P1, P4) : le front d'effondrement et l'Élan remplacent la mèche et sa prime (retirées).
// Étage franchi : PIT_PTS_FLOOR, plus l'Élan (50-aventure) ; un palier de mutation tous les PIT_TIER étages.
const PIT_PTS_FLOOR=100
const PIT_TIER=5
// Paliers (P7). Effet au niveau k : lv[k - 1], puis le dernier plus step par niveau. fuse : SOL FRAGILE, secondes
// retirées à l'intervalle I(d) du front (2.11.1, P5 ; plancher de 1 s dans 50-aventure) ; bolt : Éclairs de plus
// par étage ; shell : coups d'une Carapace ; gobble : rechargement du Gobe-pétard en s ; trap : une caisse minée sur
// lv ; stray : secondes entre deux pierres errantes.
// NOTE 2026-11 : CAISSES PIEGEES et PIERRES ERRANTES dépassaient les 14 caractères d'a.announce.
const PIT_MUTS=[
	{ key: 'fuse',name: 'SOL FRAGILE',lv: [0.15],step: 0.15 },
	{ key: 'bolt',name: 'ECLAIRS',lv: [1],step: 1 },
	{ key: 'shell',name: 'CARAPACES',lv: [3],step: 1 },
	{ key: 'gobble',name: 'GOBEURS',lv: [1.5,1,0.67,0.6],step: 0 },
	{ key: 'trap',name: 'CAISSES MINEES',lv: [8,6,4],step: 0 },
	{ key: 'stray',name: 'PIERRES FOLLES',lv: [12,9,6],step: 0 },
	// A19 : belt, nombre de segments posés en miroir par terGenBelts (3 au plus) ; l'ordre revient tous les 35 étages.
	{ key: 'belt',name: 'TAPIS',lv: [1,2,3],step: 0 },
]
// Caisse minée : butin LOOT_TRAP ; cassée, elle lâche un pétard sans poseur de mèche PIT_TRAP_FUSE s.
const LOOT_TRAP=-2,PIT_TRAP_FUSE=1.2

// ===== Tapis roulants (avenant A19) =====
// s.belt[i] : 0 sans tapis, 1 à 4 le sens (haut, droite, bas, gauche), dans cet ordre dans les cartes (BELT_LETTERS).
const BELT_DIRS=[[0,0],[0,-1],[1,0],[0,1],[-1,0]]
const BELT_LETTERS='A>v<'
// 1 à 3 segments de 3 à 7 cases et leurs images, sur un cinquième de la grille au plus : au-delà, c'est un manège.
const BELT_SEGS=3,BELT_SEG_MIN=3,BELT_SEG_MAX=7,BELT_AREA_DIV=5,BELT_TRIES=150
// Temps réel : un objet immobile avance d'une case par BELT_STEP_SECONDS ; un marcheur, plus vite dans le sens, moins
// vite à contre-sens, jamais arrêté.
const BELT_STEP_SECONDS=0.5
const BELT_BEAT=rulSteps(BELT_STEP_SECONDS)
const BELT_SPEED_WITH=1.5,BELT_SPEED_AGAINST=0.5
// Indice dans DIRS du sens de chaque code de s.belt (les pas des modes temps réel le demandent) ; en deçà de BELT_EPS
// case, un marcheur au bout du tapis est déjà au centre.
const BELT_TO_DIR=[-1,3,0,2,1],BELT_EPS=0.001

// ===== Cours (lot 1, idées 1, 2, 3, 20 ; lot 2 : 38a, idée 8 ; réglage « Cour ») =====
// NOTE 2026-12 (lot 2, SDK v1.10) : les cours nommées sont des cartes de `maps` (90-jeu.js), dont le noyau prouve les
// départs (O7) partout : validateur, serveur, Studio. Le terrain ne lit qu'a.maps (terCourMap, terCourFair,
// terCourList, terSpawns). Légende : '#' pilier, '.' sol, ',' sol sans caisse, '*' pilier de glace (du sol sans la
// glace) ; `solid: '#*'`, la preuve vaut donc aussi avec la glace. Pourtour nu, pour que départs et abris tiennent
// comme sur la classique. Formes génériques (K1).
// 38a : la Cour absorbe Largeur et Hauteur. Petite : 9 × 7, duel seul ; Grande : 17 × 11 en Arcade, 13 × 11 au
// Plateau, à 2 et 4. Leur `fair` est écrit dans l'option (forme de C3) ; ce ne sont pas des cartes (taille par mode).
const COUR_CLASSIC='classique',COUR_SMALL='petite',COUR_BIG='grande',COUR_TURN='tournante'
const COUR_CLASSICS={ petite: [2],grande: [2,4] }
// NOTE 2026-12 : copie d'affichage des cartes, pour les seules illustrations : art.draw ne reçoit pas a.maps (noyau,
// renderArt). La vérité est `maps` dans 90-jeu.js ; scripts/test-boom-cours.js vérifie que plans et effectifs d'ici
// lui sont égaux ; aucune règle ne lit COURS. Toutes les cours ont la rangée du haut nue et sont symétriques par
// demi-tour : un plan n'écrit que ses rangées 1 jusqu'au milieu compris, courWhole ajoute la rangée 0 et le bas.
function courWhole(half) {
	const rows=['.'.repeat(half[0].length)].concat(half)
	return rows.concat(rows.slice(0,-1).reverse().map((r)=>r.split('').reverse().join('')))
}
const COURS={
	damier: { fair: [2,4,8],map: courWhole(['.#...#...#.','..**...**..','..*#...#*..','...........',
		'.#...#...#.']) },
	galeries: { fair: [2],map: courWhole(['.#####.#.#.','...*...*...','.#.#.###*#.','...*...*...']) },
	quinconce: { fair: [2,4],map: courWhole(['.#.#.#.#.#.','...........','..#*#*#*#..','...........']) },
	trone: { fair: [2,4],map: courWhole(['.#.#...#.#.','...**.**...','.#..#.#..#.','.....,.....']) },
	cloitre: { fair: [2,4,8],map: courWhole(['.#.#.#.#.#.','...*...*...','.#*##.##*#.','...#*.*#...',
		'.#.......#.']) },
	bastions: { fair: [2,4],map: courWhole(['.##.#.#.##.','.#*.....*#.','...##*##...','.#.......#.']) },
	bal: { fair: [2,4,8],map: courWhole(['.#.#.#.#.#.','...*.*.*...','.#*#...#*#.','...........','.#*..,..*#.']) },
	douves: { fair: [2,4],map: courWhole(['.#.......#.','..###*###..','..#*...*#..','.....,.....']) },
	haies: { fair: [2,4],map: courWhole(['.##..#..##.','..**...**..','..##...##..','.....#.....']) },
	rosace: { fair: [2,4,8],map: courWhole(['.#...#...#.','..#.....#..','...*#.#*...','...#*.*#...',
		'.#.......#.']) },
	joute: { fair: [2],map: courWhole(['.#.#.#.#.','...#.#...','.#.*.*.#.']) },
	// Idée 8 (lot 2, forme de C11) : une cour neuve carrée et deux grandes versions, prouvées par O7 et le banc.
	parterre: { fair: [2,4,8],map: courWhole(['.#.*.#.*.#.','....#.#....','.*.......*.','..#.....#..',
		'.#...,...#.']) },
	colonnade: { fair: [2,4],map: courWhole(['.#.#.#.#.#.#.','...*.....*...','.#.#.#.#.#.#.',
		'.............','.#...#,#...#.']) },
	granddamier: { fair: [2,4],map: courWhole(['.#...#.#...#.','..**.....**..','..*#.....#*..',
		'.............','.#...#.#...#.']) },
}
// Noms à l'écran (capitales sans accent, G1) de chaque valeur de la Cour, lus par terCourName : l'identifiant en
// capitales, sauf ceux écrits ici.
const COUR_NAMES=Object.assign({ classique: 'CLASSIQUE',petite: 'PETITE COUR',grande: 'GRANDE COUR',
	tournante: 'TOURNEE' },...Object.keys(COURS).map((id)=>({ [id]: id.toUpperCase() })),
	{ bal: 'SALLE DE BAL',granddamier: 'GRAND DAMIER' })

// ===== Réglages du lot 2 (idées 14 et 40, Q2-8 à Q2-10) : valeurs lues par les règles et les modes =====
// NOTE 2026-12 : chaque défaut rend le comportement de la 2.10.0 ; les clés d'option sont celles de 90-jeu.js, et
// interfaces.md (atelier du lot 2) dit quel module lit quoi. 16 options sur 16 : toute option future en remplace une.
// Règle de manche (idée 14, Arcade) : élimination d'avant, Feu nourri (15), La Bannière (17), ou tirée à chaque manche
// parmi les trois par a.rand. La Revanche éclair (24) n'est pas une valeur : elle rejoue toute manche nulle (Q2-7).
const REGLES=['classique','feu','banniere'],REGLE_DRAW='tirage'
// Départ (idée 40) : « Armé », 3 pétards et portée 2 dès le départ, pour tous (statut égal, jamais une aide).
// NOTE 2026-12 (demande du propriétaire, 2026-12-14) : Départ devient un `set` (Armé, Poussée pour tous), faute
// d'une dix-septième option (J1) ; « Poussée » donne la poussée 1 à tous en Arcade ; le Plateau n'a pas de poussée.
const DEPART_ARMED_CAP=3,DEPART_ARMED_RANGE=2,DEPART_ARMED='arme',DEPART_PUSH='poussee'
// Fin de manche (idée 40) : facteur sur l'échéance des pierres, Plateau (tours, rulDeadline) et temps réel (mort
// subite à RT_SUDDEN_RATIO de la manche, bornée sous sa fin).
const FIN_FACTOR={ tot: 0.75,normal: 1,tard: 1.25 }
// Revenants (idée 40, Q2-10) : [délai entre deux lancers en s, facteur de vitesse] ; « Sans » : un éliminé ne revient
// pas. Normal = 6 s et la vitesse d'avant (2.10.0).
const REVENANTS={ normal: [6,1],vifs: [4,1],lents: [6,0.6] },REVENANTS_NONE='sans'
// NOTE 2026-12 (2.11.3, demande du propriétaire) : au Plateau, la même option se compte en tours du joueur (SPEC M15) :
// l'éliminé saute 1, 2 ou 3 de ses tours, puis lance du bord (plaGhostStart).
const REVENANT_TURNS={ vifs: 1,normal: 2,lents: 3 }
// Manches à gagner (Q2-8, Arcade) : 1 à 5, défaut 3. NOTE 2026-12 : le noyau ne connaît que rounds.wins (5 dans
// 90-jeu.js, la borne haute) ; le jeu finit le match lui-même dès qu'une place (ou un camp) atteint a.opt.manches.
const WINS_DEFAULT=3
// Difficulté de la coop (Q2-9, Aventure et Puits), dans l'ordre de l'option : promenade, classique, corse, enfer.
// Vitesse des monstres, PV des boss, mèche d'étage du Puits (plus longue quand c'est plus doux). NOTE 2026-12 (2.11.3) :
// Enfer avait la vitesse de Corsé, identique hors des 3 niveaux à boss ; ses monstres vont désormais plus vite.
const DIFFS=['promenade','classique','corse','enfer']
const DIFF_MON_SPEED=[0.6,0.8,1,1.2],DIFF_BOSS_HP=[0.5,0.75,1,1.5],DIFF_PIT_FUSE=[1.5,1.25,1,0.75]

// ===== Terrain (socle) : tailles, grille, départs, terrains, lecture des cartes d'Aventure =====
// Repère : colonne c de 0 à cols - 1 (gauche à droite), rangée r de 0 à rows - 1 (haut en bas) ; le MATLAB comptait
// x de 1 à x1, y de 1 (en bas) à y1 : c = x - 1, r = y1 - y (C1-017).

function terIdx(s,c,r) {
	return r * s.cols + c
}

function terIn(s,c,r) {
	return c >= 0 && r >= 0 && c < s.cols && r < s.rows
}

// Pilier fixe aux cases (impaire, impaire) depuis 0, (paire, paire) au MATLAB (C1-024) ; sur une cour nommée, le '#'
// de sa carte. NOTE 2026-12 : s et a facultatifs pour qui ne voit que la classique (illustrations).
function terIsPillarSpot(c,r,s,a) {
	const m=terCourMap(s,a)
	return m ? (m[r] || '').charAt(c) === '#' : c % 2 === 1 && r % 2 === 1
}

// ===== Cours (lot 1, idées 1, 3, 9, 20 ; lot 2, 38a et idée 8 ; cartes `maps` de 90-jeu.js, noms dans 00-tete.js) =====
// Lignes de la carte de la cour en jeu (a.maps, prouvée par le noyau), ou null (classique, coop : s.cour vide).
function terCourMap(s,a) {
	const k=s && s.cour && a && a.maps ? a.maps[s.cour] : null
	return k ? k.rows : null
}

// Vrai si la Cour id est juste à n joueurs : une carte si ses `starts` ont n (O7), petite et grande selon
// COUR_CLASSICS (`fair` de l'option), la classique toujours.
function terCourFair(id,n,a) {
	if (id === COUR_CLASSIC) return true
	if (COUR_CLASSICS[id]) return COUR_CLASSICS[id].includes(n)
	const k=a && a.maps ? a.maps[id] : null
	return !!k && !!k.starts && !!k.starts[n]
}

// Cours jouables à n : classique, petite, grande, puis les cartes dans l'ordre de `maps` ; seules proposées et tirées
// par la Tournée (idée 9, Q3).
function terCourList(n,a) {
	const ids=[COUR_CLASSIC,COUR_SMALL,COUR_BIG].concat(Object.keys(a && a.maps ? a.maps : {}))
	return ids.filter((id)=>terCourFair(id,n,a))
}

// Nom à l'écran d'une Cour (G1), 'CLASSIQUE' si inconnue.
function terCourName(id) {
	return COUR_NAMES[id] || COUR_NAMES[COUR_CLASSIC]
}

// Cour de la partie ou de la manche (s.cour), avant la taille : la demandée si elle est juste à cet effectif, sinon la
// classique, et s.courMiss garde la demande pour l'écran (« Sans robot » reste permis). « Tournée » : s.courNext, posé
// par l'Arcade quand le dernier de la manche a choisi (idée 9), lu une fois ; sinon une cour juste tirée. Coop : aucune.
function terCourPick(s,a) {
	const n=a.players.length,o=a.opt && a.opt.cour
	s.courMiss=''
	if (rulCoop(s)) { s.cour=''; return }
	let want=o === COUR_TURN ? s.courNext || '' : COUR_NAMES[o] ? o : COUR_CLASSIC
	s.courNext=''
	if (o === COUR_TURN && !terCourFair(want,n,a)) {
		const list=terCourList(n,a)
		want=list[a.randInt(0,list.length - 1)]
	}
	if (!terCourFair(want,n,a)) { s.courMiss=want; want=COUR_CLASSIC }
	s.cour=want
	// Tribunal Q3 (c) : la Tournée ne repropose pas une cour jouée tant qu'il en reste (arcPickStart).
	s.courPlayed=(s.courPlayed || []).concat([want])
}

// Groupe de symétrie de caisses, butin, tapis et pierres (idée 5) : 2 (demi-tour) en duel, 8 à 8 sur le carré, 4
// (deux miroirs) sinon ; une cour nommée, jouée seulement où sa carte est juste, l'a toujours. Gardé dans s.sym pour
// la manche, déduit sans lui (Aventure).
function terSym(s) {
	if (s.sym) return s.sym
	const n=s.spawns ? s.spawns.length : 4
	return n === 2 ? 2 : n === 8 && s.cols === s.rows ? 8 : 4
}

// Joueur vivant (ni éliminé, ni fantôme) sur la case, ou -1.
function terPlayerAt(s,c,r) {
	for (let i=0; i < s.pl.length; i++) {
		const p=s.pl[i]
		if (p && p.alive && !p.ghost && p.c === c && p.r === r) return i
	}
	return -1
}

// Case où entrer : ni pilier, caisse, pierre, pétard, ni joueur vivant (C2-016, C2-098) ; walk : joueurs ignorés.
function terFree(s,c,r,walk) {
	return terIn(s,c,r) && s.grid[terIdx(s,c,r)] === CELL_FLOOR && rulBombAt(s,c,r) < 0 && (walk || terPlayerAt(s,c,r) < 0)
}

// Case libre et sans objet (chute d'un pétard de dalle, C2-046).
function terEmpty(s,c,r,walk) {
	return terFree(s,c,r,walk) && s.items[terIdx(s,c,r)] === IT_NONE
}

// Case entièrement libre la plus proche de (c, r), elle comprise, ou -1 (dalle-canon, A12) : parcours en largeur dans
// l'ordre de DIRS, à travers tout ; même table, même case : la cible s'apprend. NOTE 2026-12 (équité) : avec a (Décret
// royal), tirage parmi les libres à même distance : l'ordre de DIRS penche, deux places reflétées n'auraient pas la
// même chute. walk : un joueur ne ferme pas la case (la chute tombe sur lui, b.pass le laisse sortir).
function terNearestEmpty(s,c,r,a,walk) {
	const total=s.cols * s.rows
	if (!terIn(s,c,r)) return -1
	const dist=new Array(total).fill(-1),queue=[terIdx(s,c,r)]
	dist[queue[0]]=0
	for (let head=0; head < queue.length && head < total; head++) {
		const i=queue[head],ic=i % s.cols,ir=(i - ic) / s.cols
		if (terEmpty(s,ic,ir,walk)) {
			if (!a) return i
			// En largeur, toutes les cases à cette distance sont déjà dans la file.
			const tie=queue.slice(head).filter((j)=>dist[j] === dist[i] && terEmpty(s,j % s.cols,mFloor(j / s.cols),walk))
			return tie[a.randInt(0,tie.length - 1)]
		}
		for (let d=0; d < DIRS.length; d++) {
			const nc=ic + DIRS[d][0],nr=ir + DIRS[d][1],j=terIdx(s,nc,nr)
			if (!terIn(s,nc,nr) || dist[j] >= 0) continue
			dist[j]=dist[i] + 1
			queue.push(j)
		}
	}
	return -1
}

// [colonnes, lignes] selon mode, Cour (38a, une carte a sa taille) et effectif (§4.1) ; fixe en coop.
function terSize(s,a) {
	if (rulCoop(s)) return [terWide(s,a) ? TER_WIDE_COLS : ADV_COLS,ADV_ROWS]
	const m=terCourMap(s,a)
	if (m) return [m[0].length,m.length]
	return terSizeWH(s,a)
}

// [colonnes, lignes] d'une classique : AUTO_PLATEAU ou AUTO_ARCADE selon l'effectif, à 8 le carré SQUARE_EIGHT (seul à
// loger huit départs exactement égaux) ; petite et grande, taille fixe, à leurs effectifs justes. NOTE 2026-12 (lot 2,
// 38a) : plus d'autre taille manuelle ; chacune est prouvée à chaque effectif proposé (orbite, abris, « poser, fuir »,
// banc).
function terSizeWH(s,a) {
	const n=a.players.length
	if (s.cour === COUR_SMALL) return CLASSIC_SMALL.slice()
	if (s.cour === COUR_BIG) return (s.v === 'arcade' ? CLASSIC_BIG_ARCADE : CLASSIC_BIG_PLATEAU).slice()
	if (n === 8) return [SQUARE_EIGHT,SQUARE_EIGHT]
	const auto=s.v === 'arcade' ? AUTO_ARCADE : AUTO_PLATEAU
	let pick=auto[auto.length - 1]
	for (let i=auto.length - 1; i >= 0; i--) if (n <= auto[i][0]) pick=auto[i]
	return [pick[1],pick[2]]
}

// Vrai si les abris des départs sont disjoints.
function terApart(s,sp,a) {
	let sum=0
	for (let k=0; k < sp.length; k++) sum+=terReserve(s,[sp[k]],a).filter(Boolean).length
	return terReserve(s,sp,a).filter(Boolean).length === sum
}

// Les quatre passages, au milieu des bords (C1-032, C2-037) : [c, r] en haut, bas, gauche, droite ; k ^ 1 est
// l'opposé de k.
function terPortals(s) {
	const mc=(s.cols - 1) / 2,mr=(s.rows - 1) / 2
	return [[mc,0],[mc,s.rows - 1],[0,mr],[s.cols - 1,mr]]
}

// Portail opposé d'un passage (s.portals, paires k et k ^ 1), ou -1 ; le jeu teste ensuite la sortie (C2-037) :
// occupée, le marcheur reste sur place (C2-119).
function terPortalExit(s,c,r) {
	const list=s.portals
	for (let k=0; k < list.length; k++) {
		if (list[k][0] === c && list[k][1] === r) {
			const o=list[k ^ 1]
			return o ? terIdx(s,o[0],o[1]) : -1
		}
	}
	return -1
}

// Case [c, r] d'indice k (modulo P = 2 × (W + H)) sur le pourtour, compté depuis (0, 0) en sens horaire : haut,
// droite, bas, gauche (avenant A3).
function terRimCell(s,k) {
	const W=s.cols - 1,H=s.rows - 1,P=2 * (W + H),q=((k % P) + P) % P
	if (q < W) return [q,0]
	if (q < W + H) return [W,q - W]
	if (q < 2 * W + H) return [W - (q - W - H),H]
	return [0,H - (q - 2 * W - H)]
}

// Vrai si chaque départ (indice du pourtour + `shift`) est à plus de `reach` cases de tout portail.
function terRimClear(s,at,shift,reach) {
	const gates=terPortals(s)
	return at.every((q)=>{
		const cell=terRimCell(s,q + shift)
		return gates.every((g)=>mAbs(g[0] - cell[0]) + mAbs(g[1] - cell[1]) > reach)
	})
}

// Départs (§4.1, A3) : à 2 et 4, les coins (diagonale à deux, C1-020) ; à 8, une orbite du carré ; sinon, les plus
// justes du pourtour, sans pilier (W et H pairs, terRimSpread). `quick` : l'ancien calcul à pas égal, repli rapide.
// NOTE 2026-11 : coins puis milieux laissaient, à 3 sur 9 × 9, un départ à 8 cases de ses voisins, eux à 16 (B3).
// Avec passages, les départs restent à plus d'une case des portails, au moins pas dessus (7 × 7 à 3).
function terSpawns(s,a,n,quick) {
	// NOTE 2026-12 (SDK v1.10) : une cour nommée prend les starts[n].at de sa carte, prouvés par le noyau (O7) et dans
	// l'ordre d'ici, dont terSeats dépend.
	const map=terCourMap(s,a) ? a.maps[s.cour] : null,copy=(list)=>list.map((p)=>[p[0],p[1]])
	if (map && map.starts[n]) return copy(map.starts[n].at)
	const W=s.cols - 1,H=s.rows - 1
	if (n === 2) return [[0,0],[W,H]]
	if (n === 4) return [[0,0],[W,H],[W,0],[0,H]]
	// Orbite des huit symétries du carré, sens horaire.
	if (n === 8 && W === H) return [[2,0],[W - 2,0],[W,2],[W,H - 2],[W - 2,H],[2,H],[0,H - 2],[0,2]]
	// Recherche jusqu'à 110 ms (Arcade 17 × 11 à 7) : gardée par taille pour les manches suivantes.
	const base=s.cols + 'x' + s.rows + 'n' + n,pass=s.terrain && s.terrain.passages,key=base + (pass ? 'p' : '')
	if (!quick && s.terMemo && s.terMemo[key]) return copy(s.terMemo[key])
	const P=2 * (W + H),at=terRimSpread(s,n,P,quick)
	let shift=0
	for (let reach=1,found=!(quick && pass); reach >= 0 && !found; reach--) {
		for (let t=0; t < P && !found; t++) if (terRimClear(s,at,t,reach)) { shift=t; found=true }
	}
	const cells=at.map((q)=>terRimCell(s,q + shift))
	if (quick) return cells
	const out=terApart(s,cells,a) ? cells : terSpawns(s,a,n,true)
	s.terMemo=s.terMemo || {}
	s.terMemo[key]=copy(out)
	// I1 : une manche d'Arcade peut tirer ou retirer les passages (surprise) : l'autre variante se calcule dès l'init,
	// aucune image de manche ne refait la recherche.
	const other=base + (pass ? '' : 'p')
	if (s.terrain && !s.terMemo[other]) {
		s.terrain.passages=!s.terrain.passages
		terSpawns(s,a,n)
		s.terrain.passages=!s.terrain.passages
	}
	return out
}

// Places de départ (A3, décision du propriétaire du 2026-11-28) : seat[id], indice dans s.spawns de la place de id,
// en sens horaire (ordre de terSpawns, sauf à 4) depuis la place `off`. Le Plateau tire `off` une fois (mêmes chances
// à chaque place) ; l'Arcade l'avance d'un cran par manche : à 3, 5, 6 et 7, chacun passe par chaque place.
function terSeats(s,n,off) {
	const ring=n === 4 ? [0,2,1,3] : []
	for (let k=ring.length; k < n; k++) ring.push(k)
	const out=[]
	for (let id=0; id < n; id++) out.push(ring[((id + off) % n + n) % n])
	return out
}

// Places en camps (Q2, SDK v1.10 sides) : seat[id] comme terSeats, sur un départ du camp a.side(id), dans l'ordre de
// terSpawns et des starts : à 4, [0, 1] et [2, 3], coins opposés ; à 8 sur le carré, rangs pairs et impairs du tour,
// images par un quart de tour. Le miroir gauche-droite échange les camps : aucune place ne vaut mieux que celle d'en
// face. `off` tourne les places dans chaque camp (Arcade). Sans camps prouvés à cet effectif : null (terSeats).
function terSideSeats(s,a,off) {
	const n=a.players.length
	if (typeof a.side !== 'function' || a.side(0) < 0 || (n !== 4 && n !== 8)) return null
	const camps=n === 4 ? [[0,1],[2,3]] : [[0,2,4,6],[1,3,5,7]],seen=[0,0],out=[]
	for (let id=0; id < n; id++) {
		const side=a.side(id) === 1 ? 1 : 0,list=camps[side]
		out.push(list[((seen[side] + off) % list.length + list.length) % list.length])
		seen[side]++
	}
	return seen[0] === seen[1] ? out : null
}

// Indices sur le pourtour des n départs (3, 5, 6 ou 7 ; 2, 4 et 8 ont leurs places exactes dans terSpawns).
// NOTE 2026-11 (décision du propriétaire du 2026-11-28) : rien n'y est exactement égal (une orbite compte 1, 2, 4 ou
// 8 cases) ; le salon propose des robots pour atteindre 4 ou 8. Sinon : pas de step − 1 à step + 1 depuis chaque
// décalage, parts les plus serrées, ajustées départ par départ ; places tournées ou tirées (terSeats). DESIGN §12.
function terRimSpread(s,n,P,quick) {
	const at=[]
	for (let k=0; k < n; k++) at.push(mRound(k * P / n))
	// Cartes de distance de l'appel : sans elles, chaque essai refaisait n parcours.
	const memo={},spreadOf=(list)=>{
		const w=terRimShares(s,list.map((q)=>terRimCell(s,q)),memo)
		return Math.max.apply(null,w) - Math.min.apply(null,w)
	}
	const step=mFloor(P / n)
	// Rang face aux passages : 2 à plus d'une case de chaque portail, 1 hors d'eux, 0 dessus.
	const pass=!quick && s.terrain && s.terrain.passages
	const clear=(list)=>!pass ? 2 : terRimClear(s,list,0,1) ? 2 : terRimClear(s,list,0,0) ? 1 : 0
	// Jamais deux abris qui se touchent (les tailles AUTO_* les tiennent disjoints).
	const apart=(list)=>terApart(s,list.map((q)=>terRimCell(s,q))),trial=at.slice()
	let spread=s.cols * s.rows
	let rank=-1
	const keep=()=>{
		const r=clear(trial),sp=r < rank ? spread : spreadOf(trial)
		if (r < rank || (r === rank && sp >= spread - 1e-9) || !apart(trial)) return
		rank=r
		spread=sp
		for (let j=0; j < n; j++) at[j]=trial[j]
	}
	const walk=(k)=>{
		if (k === n) {
			const last=trial[0] + P - trial[n - 1]
			if (last >= step - 1 && last <= step + 2) keep()
			return
		}
		for (let g=step - 1; g <= step + 1; g++) { trial[k]=trial[k - 1] + g; walk(k + 1) }
	}
	for (let t=0; t < mCeil(P / n); t++) {
		trial[0]=t
		if (!quick) walk(1)
		else {
			for (let k=1; k < n; k++) trial[k]=mRound(k * P / n) + t
			keep()
		}
	}
	// Puis, tant que l'écart baisse, un départ glisse de 1 à SPAWN_MOVE cases, à SPAWN_GAP_SLACK cases au plus sous le
	// pas égal de ses voisins.
	const gap=step - SPAWN_GAP_SLACK
	for (let pass=0; pass < 4 * n && !quick; pass++) {
		let moved=false
		for (let k=0; k < n; k++) {
			for (let dq=-SPAWN_MOVE; dq <= SPAWN_MOVE; dq++) {
				if (dq === 0) continue
				const q=at[k] + dq,prev=at[(k + n - 1) % n] - (k === 0 ? P : 0)
				const next=at[(k + 1) % n] + (k === n - 1 ? P : 0)
				if (q - prev < gap || next - q < gap) continue
				const old=at[k]
				at[k]=q
				const sp=spreadOf(at)
				if (sp < spread - 1e-9 && clear(at) >= rank && apart(at)) { spread=sp; moved=true } else at[k]=old
			}
		}
		if (!moved) break
	}
	return at
}

// Territoire de chaque départ : cases (hors piliers fixes, caisses comprises) plus proches de lui en pas de grille,
// égalité partagée ; sans hasard (A3). memo (facultatif) : cartes de distance déjà faites.
function terRimShares(s,cells,memo) {
	const C=s.cols,R=s.rows,N=C * R
	// terIn, terIdx et terIsPillarSpot en ligne : appelé des centaines de fois par terSpawns. NOTE 2026-12 : piliers de
	// la classique seulement, car terSpawns ne cherche pas à 2, 4 ou 8, seuls effectifs d'une cour nommée.
	const D=cells.map((cell)=>{
		const from=cell[1] * C + cell[0]
		if (memo && memo[from]) return memo[from]
		const d=new Array(N).fill(-1),q=[from]
		d[from]=0
		for (let h=0; h < q.length && h < N; h++) {
			const c=q[h] % C,r=(q[h] - c) / C
			for (let j=0; j < 4; j++) {
				const nc=c + DIRS[j][0],nr=r + DIRS[j][1],ni=nr * C + nc
				if (nc < 0 || nr < 0 || nc >= C || nr >= R || (nc % 2 === 1 && nr % 2 === 1) || d[ni] >= 0) continue
				d[ni]=d[q[h]] + 1
				q.push(ni)
			}
		}
		if (memo) memo[from]=d
		return d
	})
	const out=new Array(cells.length).fill(0)
	for (let i=0; i < N; i++) {
		let best=N
		let who=0
		for (let k=0; k < D.length; k++) {
			const v=D[k][i]
			if (v < 0 || v > best) continue
			if (v < best) { best=v; who=1 } else who++
		}
		if (who > 0) for (let k=0; k < D.length; k++) if (D[k][i] === best) out[k]+=1 / who
	}
	return out
}

// Sens d'un départ du pourtour vers le milieu de son côté (un coin suit sa rangée), ou null hors du pourtour.
// NOTE 2026-11 (B3) : en sens horaire, l'abri de (0, 0) suivait la rangée, celui de (W, 0) la colonne ; à 4, deux
// coins gagnaient une caisse ou un +1 VIE (Arcade 13 × 9, graine 4 : 2,5 vies contre 1,5). Vers le milieu, deux
// départs images ont des abris images.
function terRimToward(s,c,r) {
	const W=s.cols - 1,H=s.rows - 1
	if (r === 0 || r === H) return [c * 2 < W ? 1 : -1,0]
	if (c === 0 || c === W) return [0,r * 2 < H ? 1 : -1]
	return null
}

// Abri vide des départs (C1-021, A3) : le départ et deux voisines en L, coude au départ si sa voisine intérieure est
// libre (coin, case paire), sinon une case plus loin vers le milieu du côté ; en temps réel, une case de plus au bout
// (neon-boum.js : sans elle, un pétard posé au départ laissait parfois sans issue). Égal à une symétrie près à 2, 4
// et 8 ; à 3, 5, 6 et 7, le coude plus loin (pétard sûr en 2 coups au Plateau, 3 ailleurs) est compensé par terSeats.
// NOTE 2026-11 : un coin gardait une case de moins qu'un milieu de côté (B3). Hors du pourtour (Aventure), toutes les
// voisines.
function terReserve(s,spawns,a) {
	const keep=new Array(s.cols * s.rows).fill(false),mark=(c,r)=>{
		if (terIn(s,c,r) && !terIsPillarSpot(c,r,s,a)) keep[terIdx(s,c,r)]=true
	}
	const live=s.v !== 'plateau'
	for (let k=0; k < spawns.length; k++) {
		const c=spawns[k][0],r=spawns[k][1]
		keep[terIdx(s,c,r)]=true
		const d=terRimToward(s,c,r)
		if (!d) {
			for (let j=0; j < DIRS.length; j++) mark(c + DIRS[j][0],r + DIRS[j][1])
			continue
		}
		// Vers l'intérieur, perpendiculaire au côté suivi.
		const nc=d[0] !== 0 ? 0 : (c === 0 ? 1 : -1),nr=d[0] !== 0 ? (r === 0 ? 1 : -1) : 0
		mark(c + d[0],r + d[1])
		if (!terIsPillarSpot(c + nc,r + nr,s,a)) {
			mark(c + nc,r + nr)
			if (live) mark(c + 2 * d[0],r + 2 * d[1])
		} else {
			mark(c + d[0] + nc,r + d[1] + nr)
			if (live) mark(c + d[0] + 2 * nc,r + d[1] + 2 * nr)
		}
	}
	return keep
}

// Tout le sol glisse avec la glace en jeu (C2-041) ; en Aventure, les cases de glace de la carte.
function terIce(s,c,r) {
	// A19 : un tapis n'est jamais de la glace, même si tout glisse ; une glissade s'y arrête.
	if (s.belt && s.belt[terIdx(s,c,r)] > 0) return false
	return s.terrain.ice || s.floor[terIdx(s,c,r)] === FLOOR_ICE
}

// Piliers de glace (C1-037 à C1-040) en cases [c, r] ; jamais sur un départ, ses abords ni un passage.
// NOTE 2026-11 : la glace du MATLAB effaçait les quatre passages d'un 7 × 7 (C1-041) ; ici le pilier saute. Ses
// tables, dissymétriques, collaient à gauche au-delà de 11 colonnes (à 8 en 17 × 11, 15 cases proches pour un départ,
// 10 pour son symétrique, B3) : chaque pilier a son demi-tour (et ses miroirs à 4), les x positifs de la table de 11
// comptés du centre ; la parité évite les piliers fixes. NOTE 2026-12 (idée 5) : une cour nommée porte ses piliers de
// glace ('*') sur ses symétries ; les tables y tomberaient sur ses piliers ou fermeraient ses allées.
function terIcePillars(s,n,a) {
	const m=terCourMap(s,a)
	if (m) {
		const ice=[]
		for (let r=0; r < m.length; r++) for (let c=0; c < m[r].length; c++) if (m[r].charAt(c) === '*') ice.push([c,r])
		return ice
	}
	const X1=s.cols,Y1=s.rows
	// A21 : sur 5 de large ou de haut, un pilier de glace fermerait une des trois allées (C1-047).
	if (mMin(X1,Y1) < 7) return []
	const byCols=ICE_BY_COLS[mMin(X1,11)] || [],list=byCols.concat(ICE_BY_ROWS[mMin(Y1,11)] || [])
	const fromCols=byCols.length
	// Décalage pair : la parité des colonnes, donc l'écart aux piliers fixes, tient.
	const shift=X1 > 11 ? 2 * mRound((X1 - 11) / 4) : 0,out=[],add=(c,r)=>{
		if (terIn(s,c,r) && !out.some((p)=>p[0] === c && p[1] === r)) out.push([c,r])
	}
	for (let i=0; i < list.length; i++) {
		const x=list[i][0] > 0 ? list[i][0] + (i < fromCols ? shift : 0) : X1 + list[i][0]
		const y=list[i][1] > 0 ? list[i][1] : Y1 + list[i][1]
		if (x === 5 && y === 2 && X1 >= 9 && Y1 <= 7) continue
		if (x === 2 && y === Y1 - 4 && X1 <= 7 && Y1 >= 9) continue
		const c=x - 1,r=Y1 - y
		add(c,r)
		add(X1 - 1 - c,Y1 - 1 - r)
		// NOTE 2026-11 : à 4 sur un rectangle, le demi-tour seul laissait à (0, 0) et (W, H) 4 cases de territoire de
		// moins qu'aux autres coins ; les deux miroirs les égalent, et gardent la parité (X1 - 1, Y1 - 1 pairs).
		if (n === 4 || n === 8) {
			add(X1 - 1 - c,r)
			add(c,Y1 - 1 - r)
		}
	}
	// À 8 sur le carré, plus l'image par la diagonale (terOrbit), qui garde la parité.
	if (n === 8 && X1 === Y1) for (let k=out.length - 1; k >= 0; k--) add(out[k][1],out[k][0])
	return out
}

// Vrai si toutes les cases sans pilier se rejoignent (caisses et sols passables).
function terWhole(s) {
	const open=(g)=>g !== CELL_PILLAR,start=s.grid.findIndex(open)
	if (start < 0) return true
	const dist=terFlood(s.cols,s.rows,[start],(j)=>open(s.grid[j]))
	return dist.filter((d)=>d >= 0).length === s.grid.filter(open).length
}

// Pas depuis les cases `from` d'une grille W × H, par les j où pass(j) ; -1 hors d'atteinte.
function terFlood(W,H,from,pass) {
	const dist=new Array(W * H).fill(-1),q=[]
	for (let k=0; k < from.length; k++) if (dist[from[k]] < 0) { dist[from[k]]=0; q.push(from[k]) }
	for (let h=0; h < q.length; h++) {
		const c=q[h] % W,r=(q[h] - c) / W
		for (let d=0; d < DIRS.length; d++) {
			const nc=c + DIRS[d][0],nr=r + DIRS[d][1],j=nr * W + nc
			if (nc >= 0 && nr >= 0 && nc < W && nr < H && dist[j] < 0 && pass(j)) { dist[j]=dist[q[h]] + 1; q.push(j) }
		}
	}
	return dist
}

// Vrai si la case est sur l'anneau de rang k (0 = bord).
function terOnRing(s,c,r,k) {
	const inside=c >= k && r >= k && c <= s.cols - 1 - k && r <= s.rows - 1 - k
	return inside && (c === k || r === k || c === s.cols - 1 - k || r === s.rows - 1 - k)
}

// Grille neuve et vide de s.cols × s.rows.
function terClear(s) {
	const n=s.cols * s.rows
	s.grid=new Array(n).fill(CELL_FLOOR)
	s.floor=new Array(n).fill(FLOOR_PLAIN)
	s.items=new Array(n).fill(IT_NONE)
	// Butin des caisses (avenant A4) : LOOT_NONE tant qu'il n'est pas tiré, comme sur les cartes d'Aventure.
	s.loot=new Array(n).fill(LOOT_NONE)
	s.belt=new Array(n).fill(0)
	s.portals=[]
	s.exit=-1
}

// Génération d'une partie ou d'une manche (C1-023, priorités) : départ, pilier (fixe ou de glace), passage, dalle,
// vide (abords d'un départ ou tirage), sinon caisse à caisses / 5 (C1-026), tirée par orbite, butin compris (A4). NOTE 2026-12 (idées 1 et 5) : la cour donne taille et piliers, ses ',' restent vides ; relancée
// par un tapis sans place (plus bas), la manche garde sa cour, seule la surprise change.
function terBuild(s,a,again) {
	if (!again) terCourPick(s,a)
	const size=terSize(s,a)
	s.cols=size[0]
	s.rows=size[1]
	terClear(s)
	const n=a.players.length
	s.spawns=terSpawns(s,a,n)
	s.sym=0
	s.sym=terSym(s)
	const keep=terReserve(s,s.spawns,a),m=terCourMap(s,a)
	for (let r=0; r < s.rows; r++) {
		for (let c=0; c < s.cols; c++) {
			if (terIsPillarSpot(c,r,s,a)) s.grid[terIdx(s,c,r)]=CELL_PILLAR
			else if (m && m[r].charAt(c) === ',') keep[terIdx(s,c,r)]=true
		}
	}
	if (s.terrain.passages) {
		s.portals=terPortals(s)
		for (let k=0; k < s.portals.length; k++) {
			const i=terIdx(s,s.portals[k][0],s.portals[k][1])
			s.floor[i]=FLOOR_PASSAGE
			keep[i]=true
		}
	}
	if (s.terrain.ice) {
		for (let i=0; i < s.floor.length; i++) if (s.floor[i] === FLOOR_PLAIN) s.floor[i]=FLOOR_ICE
		// NOTE 2026-12 : un pilier de glace et ses images de la liste se posent ensemble, ou pas s'ils coupaient la cour :
		// au Plateau 9 × 9 à 4, ils muraient chaque coin avec les piliers fixes (banc des cours, graine 101).
		const extra=terIcePillars(s,n,a).map((p)=>terIdx(s,p[0],p[1]))
		for (let k=0; k < extra.length; k++) {
			const set=terOrbit(s,extra[k] % s.cols,mFloor(extra[k] / s.cols),a).filter((i)=>{
				return extra.includes(i) && !keep[i] && s.floor[i] !== FLOOR_PASSAGE && s.grid[i] === CELL_FLOOR
			})
			for (let j=0; j < set.length; j++) s.grid[set[j]]=CELL_PILLAR
			if (!terWhole(s)) for (let j=0; j < set.length; j++) s.grid[set[j]]=CELL_FLOOR
		}
	}
	// NOTE 2026-11 (A19) : tapis avant les couronnes de dalles et de barres, sinon sans place au Plateau à 4 une partie
	// sur deux quand la surprise tirait l'une d'elles. En miroir, ils laissent des trous symétriques (A4).
	if (s.terrain.belts) terBelts(s,a,keep)
	// A19 : un tapis tiré en surprise sans place cède à un autre terrain, que gameInit et arcRound annoncent.
	if (s.surprise === 'belts' && !s.terrain.belts) {
		if (terSurprise(s,a,'belts')) return terBuild(s,a,true)
		s.surprise=''
	}
	for (let r=0; r < s.rows; r++) {
		for (let c=0; c < s.cols; c++) {
			const i=terIdx(s,c,r)
			if (s.grid[i] !== CELL_FLOOR) continue
			// Dalles sur la 2e couronne, ni sous une caisse ni aux abords d'un départ (C1-034 à C1-036).
			if (s.terrain.traps && terOnRing(s,c,r,1) && !keep[i] && s.floor[i] !== FLOOR_PASSAGE) {
				s.floor[i]=FLOOR_TRAP
				keep[i]=true
			}
			// Barres sur la 3e couronne, caisses permises dessus (C1-045, C1-046, C2-069).
			if (s.terrain.bars && (s.cols > 5 || s.rows > 5) && terOnRing(s,c,r,2) && s.floor[i] !== FLOOR_TRAP &&
				!(s.belt[i] > 0)) {
				s.floor[i]=FLOOR_BAR
			}
		}
	}
	terFillCrates(s,a,keep,a.opt.caisses / CRATE_STEPS)
	terFillLoot(s,a)
}

// Images d'une case par les deux miroirs de la cour (c ↔ W − c, r ↔ H − r), ceux des piliers : indices sans doublon,
// la case en tête. À 2, départs en diagonale : le demi-tour suffit (A4) ; à 8 sur le carré, plus les diagonales.
// NOTE 2026-12 (SDK v1.10) : cour nommée et a donné, l'orbite du noyau (a.map.orbit sous le groupe de starts[n], qui
// a prouvé les départs), case en tête (rulEcho saute la première). Sans a (autres modules), mêmes cases : la carte est
// invariante par ce groupe.
function terOrbit(s,c,r,a) {
	const W=s.cols - 1,H=s.rows - 1,g=terSym(s)
	const quad=g === 2 ? [[c,r],[W - c,H - r]] : [[c,r],[W - c,r],[c,H - r],[W - c,H - r]]
	const pairs=a && terCourMap(s,a) ? [[c,r]].concat(a.map.orbit(c,r,s.cour))
		: g === 8 ? quad.concat(quad.map((p)=>[p[1],p[0]])) : quad
	const out=[]
	for (let k=0; k < pairs.length; k++) {
		const i=terIdx(s,pairs[k][0],pairs[k][1])
		if (!out.includes(i)) out.push(i)
	}
	return out
}

// Caisses en miroir (A4) : un tirage par orbite, sur sa première case, caisse sur chaque image libre (sol nu, hors
// cases gardées, dalles, passages et sortie) ; compte s.crates0 (C1-044). NOTE 2026-11 : case par case, un quartier
// pouvait sortir plein et un autre vide (E9, E10). Les abris, pas en miroir à 3, 5, 6 et 7, restent vides seuls.
function terFillCrates(s,a,keep,chance) {
	const open=(i)=>{
		return s.grid[i] === CELL_FLOOR && !keep[i] && s.floor[i] !== FLOOR_TRAP && s.floor[i] !== FLOOR_PASSAGE &&
			s.floor[i] !== FLOOR_EXIT
	}
	// NOTE 2026-12 (2.11.3, fidélité) : sous « Partout », un nombre exact d'orbites, au moins une (pile ou face par
	// orbite laissait « Très peu » sans caisse, ou égal à « Peu ») ; « Partout » garde son tirage, donc ses empreintes.
	const all=[]
	for (let i=0; i < s.grid.length; i++) {
		const c=i % s.cols,orbit=terOrbit(s,c,(i - c) / s.cols,a)
		if (orbit.some((j)=>j < i)) continue
		const spots=orbit.filter(open)
		if (spots.length === 0 || (chance >= 1 && a.rand() >= chance)) continue
		all.push(spots)
	}
	const pick=chance >= 1 ? all : a.shuffle(all).slice(0,chance > 0 ? mMax(1,mRound(chance * all.length)) : 0)
	for (const spots of pick) for (let k=0; k < spots.length; k++) s.grid[spots[k]]=CELL_CRATE
	s.crates0=s.grid.filter((g)=>g === CELL_CRATE).length
}

// Butin tiré à la génération (A4), par orbite, recopié sur les caisses jumelles : même place d'objet pour tous ; les
// robots ne lisent jamais s.loot (N9). Puits (A15) : orbites de la symétrie `sym` de l'étage, une sur `trap` minée
// (CAISSES MINEES, 0 sans ce palier), montrée dès le départ. « Objets » (décision 9) : Classiques, tirage exact du
// MATLAB par orbite (rulDrawClassic, C2-073), hasard dans l'ordre d'avant ; Équilibrés, pioche de la manche (rulDeal),
// qui compte les caisses par orbite pour que chacun ait autant d'objets.
function terFillLoot(s,a,sym,trap) {
	s.loot=new Array(s.grid.length).fill(LOOT_NONE)
	const fair=rulBalanced(a),lots=[]
	for (let i=0; i < s.grid.length; i++) {
		if (s.grid[i] !== CELL_CRATE) continue
		const c=i % s.cols,orbit=sym >= 0 && sym <= 2 ? [i,terGenImage(i,sym)] : terOrbit(s,c,(i - c) / s.cols,a)
		if (orbit.some((j)=>j < i && s.grid[j] === CELL_CRATE)) continue
		const cells=orbit.filter((j,k)=>s.grid[j] === CELL_CRATE && orbit.indexOf(j) === k)
		if (trap > 0 && a.rand() < 1 / trap) { for (let k=0; k < cells.length; k++) s.loot[cells[k]]=LOOT_TRAP; continue }
		if (fair) { lots.push(cells); continue }
		const it=rulDrawClassic(s,a)
		for (let k=0; k < cells.length; k++) s.loot[cells[k]]=it
	}
	if (lots.length === 0) return
	const dealt=rulDeal(s,a,lots.map((cells)=>cells.length))
	for (let j=0; j < lots.length; j++) for (let k=0; k < lots[j].length; k++) s.loot[lots[j][k]]=dealt[j]
}

// ===== Tapis roulants (avenant A19) =====
// Sens [dc, dr] du tapis de la case, ou null.
function terBeltDir(s,c,r) {
	const k=terIn(s,c,r) && s.belt ? s.belt[terIdx(s,c,r)] : 0
	return k > 0 ? BELT_DIRS[k] : null
}

// Segment au hasard dans la part de la symétrie (box = [longueur à plat, debout, lignes debout, à plat]), sans
// traverser d'axe, sur une ligne paire (sans pilier fixe), dans le sens de la marche ; [] si trop étroit.
function terBeltDraw(a,cols,box) {
	const flat=a.rand() < 0.5,span=box[flat ? 0 : 1]
	if (span < BELT_SEG_MIN) return []
	const len=mMin(span,a.randInt(BELT_SEG_MIN,BELT_SEG_MAX))
	const line=2 * a.randInt(0,(box[flat ? 3 : 2] - 1) >> 1),from=a.randInt(0,span - len),back=a.rand() < 0.5
	const out=[]
	for (let k=0; k < len; k++) {
		const u=from + (back ? len - 1 - k : k)
		out.push(flat ? line * cols + u : u * cols + line)
	}
	return out
}

// Un segment et ses images : [[case, sens]…], ou null si une case n'est pas libre (ok), si un bout finit à moins de
// 2 cases d'un départ ou face à lui (un pétard porté au bout l'atteindrait). Sens lu sur les deux premières cases de
// chaque image (un miroir retourne la flèche) ; sur un axe, le segment est sa propre image.
function terBeltGroup(seg,imgs,ok,spawns,cols) {
	const out=[],used=[]
	for (let t=0; t < imgs.length && seg.length >= BELT_SEG_MIN; t++) {
		const cells=seg.map(imgs[t]),end=cells[cells.length - 1]
		const d=terGenGap(cells[0],cells[1],cols) === 1 ? cells[1] - cells[0] : 0
		const sense=d === -cols ? 1 : d === 1 ? 2 : d === cols ? 3 : d === -1 ? 4 : 0,ahead=(q)=>{
			const dc=q % cols - end % cols,dr=mFloor(q / cols) - mFloor(end / cols)
			return d === 1 || d === -1 ? dr === 0 && dc * d > 0 : dc === 0 && dr * d > 0
		}
		if (!sense || spawns.some((q)=>terGenGap(q,end,cols) < 2 || ahead(q))) return null
		for (let k=0; k < cells.length; k++) {
			const u=used.indexOf(cells[k])
			if (u >= 0 && out[u][1] === sense) continue
			if (u >= 0 || !ok(cells[k])) return null
			used.push(cells[k])
			out.push([cells[k],sense])
		}
	}
	return out.length > 0 ? out : null
}

// Tapis de la cour, avant les caisses : segments et images (miroirs de terOrbit, A4) sur sol nu ou glace non gardés,
// jamais collés à un autre ; la case devient sol nu et gardée. Sans place (petite grille, glace, passages et départs
// partout), le terrain s'éteint ; tiré en surprise, il cède à un autre (terBuild).
function terBelts(s,a,keep) {
	const W=(s.cols - 1) / 2,H=(s.rows - 1) / 2,sym=terSym(s),four=sym !== 2
	// À 8 sur le carré, les images 4 à 7 passent par la diagonale, comme terOrbit.
	const imgs=(sym === 8 ? [0,1,2,3,4,5,6,7] : four ? [0,1,2,3] : [0,3]).map((t)=>{
		return (i)=>{
			const c0=i % s.cols,r0=(i - c0) / s.cols,c=t > 3 ? r0 : c0,r=t > 3 ? c0 : r0
			return terIdx(s,t % 2 ? 2 * W - c : c,t % 4 > 1 ? 2 * H - r : r)
		}
	})
	const ok=(i)=>{
		const c=i % s.cols,r=(i - c) / s.cols
		if (keep[i] || s.grid[i] !== CELL_FLOOR || (s.floor[i] !== FLOOR_PLAIN && s.floor[i] !== FLOOR_ICE)) return false
		return DIRS.every((d)=>!terBeltDir(s,c + d[0],r + d[1]))
	}
	const spawns=s.spawns.map((p)=>terIdx(s,p[0],p[1])),want=a.randInt(1,BELT_SEGS)
	let room=mMax(BELT_SEG_MIN * imgs.length,mFloor(s.cols * s.rows / BELT_AREA_DIV))
	for (let t=0,got=0; t < BELT_TRIES && got < want; t++) {
		const g=terBeltGroup(terBeltDraw(a,s.cols,four ? [W,H,W + 1,H + 1] : [s.cols,H,s.cols,H]),imgs,ok,spawns,s.cols)
		if (!g || g.length > room) continue
		room-=g.length
		got++
		for (let k=0; k < g.length; k++) { s.belt[g[k][0]]=g[k][1]; s.floor[g[k][0]]=FLOOR_PLAIN; keep[g[k][0]]=true }
	}
	if (!s.belt.some((k)=>k > 0)) s.terrain.belts=false
}

// ===== Coop de 1 à 8 (L3-35) =====
// NOTE 2026-12 : de 5 à 8, Aventure et Puits se jouent en 17 × 11 : les 12 cartes écrites (15 × 11) s'élargissent à
// la lecture (terWiden), l'étage du Puits après son tirage (terGenWide). Départs 1 à 8.
const TER_WIDE_FROM=5,TER_WIDE_COLS=17,TER_STARTS='12345678'
// Zone de départ des cartes d'Aventure : colonnes 0 à 3, rangées 3 à 7.
const TER_ZONE=[0,3,3,7]

function terWide(s,a) {
	return rulCoop(s) && a.players.length >= TER_WIDE_FROM
}

// Carte de 15 colonnes élargie à 17 en dupliquant la paire centrale (7-8) : piliers, caisses et sols seulement, jamais
// une lettre unique (départ, sortie, monstre, boss, passage, fusée, tapis) ; la parité des piliers tient. La copie
// de 7 s'ouvre si elle couperait un pas de 8 à 9 ou un boss en 8 : ce qui se rejoignait se rejoint.
function terWiden(rows) {
	const h=(ADV_COLS - 1) / 2
	return rows.map((l)=>{
		const copy=(c)=>{ const ch=l.charAt(c); return '#x?~^='.indexOf(ch) >= 0 ? ch : '.' }
		const cut=l.charAt(h + 1) === ADV_BOSS_LETTER || (l.charAt(h + 1) !== '#' && l.charAt(h + 2) !== '#')
		return l.slice(0,h + 2) + (cut && copy(h) === '#' ? '.' : copy(h)) + copy(h + 1) + l.slice(h + 2)
	})
}

// Départs manquants d'une carte d'Aventure, sur le sol nu de TER_ZONE : le plus loin des départs pris (écart plafonné
// à 2, puis somme), à égalité le premier lu ; sans hasard.
function terZoneStarts(s,a) {
	for (let k=s.spawns.length; k < a.players.length; k++) {
		let best=null,hi=-1
		for (let r=TER_ZONE[2]; r <= TER_ZONE[3] && r < s.rows; r++) {
			for (let c=TER_ZONE[0]; c <= TER_ZONE[1]; c++) {
				const i=terIdx(s,c,r)
				if (s.grid[i] !== CELL_FLOOR || s.floor[i] !== FLOOR_PLAIN || s.belt[i] || s.plaque[i]) continue
				let near=2,sum=0
				for (let j=0; j < s.spawns.length; j++) {
					const d=mAbs(s.spawns[j][0] - c) + mAbs(s.spawns[j][1] - r)
					near=mMin(near,d); sum+=d
				}
				if (near > 0 && near * 1000 + sum > hi) { hi=near * 1000 + sum; best=[c,r] }
			}
		}
		if (!best) return
		s.spawns.push(best)
	}
}

// Lecture d'une carte d'Aventure en texte (légende dans 00-tete.js), false si illisible. Sans départ, les coins ;
// caisses « ? » tirées par a.rand(), passages « o » par paires dans l'ordre de lecture. NOTE 2026-12 (2.11.1, A1, P2) :
// plaques « w » « y » et herses « H » « J » des groupes 1 et 2 dans s.plaque et s.herse (posés à chaque carte, la coop
// seule lit des cartes : l'Arcade et le Plateau n'en ont pas) ; herse lue fermée, un pilier que 50-aventure ouvre. Au
// Puits, la première sortie lue est s.exit, la seconde s.pit.hole2.
function terLoadMap(s,a,rows) {
	if (!isArr(rows) || rows.length < 3 || typeof rows[0] !== 'string') return false
	const wide=terWide(s,a)
	if (wide && rows[0].length === ADV_COLS) rows=terWiden(rows)
	s.rows=mMin(rows.length,ADV_ROWS)
	s.cols=mMin(rows[0].length,wide ? TER_WIDE_COLS : ADV_COLS)
	if (s.cols < 3 || s.cols * s.rows > GRID_MAX_CELLS) return false
	terClear(s)
	// Symétrie déduite des départs de la carte (terSym), pas d'une cour d'avant.
	s.sym=0
	s.herse=new Array(s.grid.length).fill(0)
	s.plaque=new Array(s.grid.length).fill(0)
	if (s.pit) s.pit.hole2=-1
	const starts=[]
	for (let r=0; r < s.rows; r++) {
		const line=typeof rows[r] === 'string' ? rows[r] : ''
		for (let c=0; c < s.cols; c++) {
			const ch=c < line.length ? line.charAt(c) : '.',i=terIdx(s,c,r),digit=TER_STARTS.indexOf(ch)
			if (digit >= 0) starts.push([digit,c,r])
			else if (ch === '#') s.grid[i]=CELL_PILLAR
			else if (ch === 'x') s.grid[i]=CELL_CRATE
			else if (ch === '?') { if (a.rand() < ADV_RANDOM_CRATE) s.grid[i]=CELL_CRATE }
			else if ('~^='.indexOf(ch) >= 0) s.floor[i]=[FLOOR_ICE,FLOOR_TRAP,FLOOR_BAR]['~^='.indexOf(ch)]
			else if (ch === 'o') { s.floor[i]=FLOOR_PASSAGE; s.portals.push([c,r]) }
			else if (ch === 'E' || ch === 'e') {
				s.floor[i]=FLOOR_EXIT
				if (s.exit < 0) s.exit=i
				else if (s.pit) s.pit.hole2=i
				if (ch === 'e') s.grid[i]=CELL_CRATE
			} else if (ch === 'w' || ch === 'y') s.plaque[i]=ch === 'w' ? 1 : 2
			else if (ch === 'H' || ch === 'J') { s.herse[i]=ch === 'H' ? 1 : 2; s.grid[i]=CELL_PILLAR }
			else if (BELT_LETTERS.includes(ch)) s.belt[i]=BELT_LETTERS.indexOf(ch) + 1
		}
	}
	if (s.portals.length % 2 === 1) s.portals.pop()
	starts.sort((p,q)=>p[0] - q[0])
	s.spawns=starts.length > 0 ? starts.map((p)=>[p[1],p[2]]) : terSpawns(s,a,a.players.length)
	if (wide && !s.pit && starts.length > 0) terZoneStarts(s,a)
	// Moins de départs que de joueurs : les suivants reprennent les premiers. NOTE 2026-12 (L3-35) : simple garde depuis
	// la coop à 8 ; le banc de test-boom-cours.js échoue si deux joueurs partent de la même case.
	const base=s.spawns.length
	for (let k=base; k < a.players.length; k++) s.spawns.push(s.spawns[k % base].slice())
	s.crates0=s.grid.filter((g)=>g === CELL_CRATE).length
	return true
}

// Front d'effondrement du Puits (P1) : rangée de la case i le long de DIRS[dir] (colonne si dir est horizontal), à
// comparer à s.pit.rubble.row ; cases de la rangée `line`.
function terFrontLine(s,dir,i) {
	return DIRS[dir][0] !== 0 ? i % s.cols : mFloor(i / s.cols)
}

function terFrontCells(s,dir,line) {
	const h=DIRS[dir][0] !== 0,out=[]
	for (let k=0; k < (h ? s.rows : s.cols); k++) out.push(h ? terIdx(s,line,k) : terIdx(s,k,line))
	return out
}

// Grille à l'écran, seule source pour update (popups, a.burst) et draw : coin (x, y) de la case (0, 0), côté `cell`
// (fractionnaire en rendu plat), taille ; liseré LAYOUT_RIM, panneaux au Plateau.
function terLayout(s,a) {
	const side=s.v === 'plateau' ? LAYOUT_SIDE_PLATEAU : LAYOUT_SIDE,pad=LAYOUT_MARGIN + LAYOUT_RIM
	const availW=a.W - 2 * side - 2 * pad,band=rulCoop(s) ? 0 : LAYOUT_TOP_BAND
	const availH=a.H - a.top - band - 2 * pad
	const cell=mMax(1,mMin(availW / mMax(1,s.cols),availH / mMax(1,s.rows)))
	const w=cell * s.cols,h=cell * s.rows
	return { x: (a.W - w) / 2,y: a.top + band + (a.H - a.top - band - h) / 2,cell: cell,w: w,h: h,rim: LAYOUT_RIM,
		band: band }
}

// Centre d'une case à l'écran (c, r fractionnaires en temps réel).
function terCellX(L,c) { return L.x + (c + 0.5) * L.cell }

function terCellY(L,r) { return L.y + (r + 0.5) * L.cell }

// Groupe neuf (Q2-2) : en Plateau ou en Arcade, aucun joueur présent n'a de partie sauvegardée ; posé à l'init, jamais
// sauvegardé. NOTE 2026-12 (2.11.3) : il ne change plus aucun réglage (Débutants d'office retiré, le jeu joue ce que
// l'écran montre) ; il ne fait que taire or et rivalités aux ENJEUX.
function terNovice(s,a) {
	if (rulCoop(s)) return false
	// NOTE 2026-12 (relecture) : un invité (a.save(p) null) ne prouve rien ; compté neuf, il imposait Débutants à vie à
	// un groupe d'invités. Il faut un connecté au moins, aucun n'ayant de partie.
	let known=0
	for (const p of a.players) {
		const d=p.bot ? null : a.save(p)
		if (!d || typeof d !== 'object') continue
		if (Number(d.games) > 0) return false
		known++
	}
	return known > 0
}

// Terrains d'une partie (Plateau) ou d'une manche (Arcade) : les cases de `sols` (38b), plus, avec « Surprise », une
// variante pas encore en jeu (T10), clé rendue pour l'annonce ('' sinon). En coop, niveau ou étage les fixe.
function terPickTerrain(s,a) {
	if (s.novice === undefined) s.novice=terNovice(s,a)
	s.terrain={ ice: false,passages: false,bars: false,traps: false,pierce: false }
	s.surprise=''
	if (rulCoop(s)) return ''
	const sols=isArr(a.opt.sols) ? a.opt.sols : []
	s.terrain.pierce=a.opt.traverse === true
	s.terrain.belts=false
	for (let k=0; k < sols.length; k++) if (SOL_TERRAIN[sols[k]]) s.terrain[SOL_TERRAIN[sols[k]]]=true
	if (sols.includes('surprise')) terSurprise(s,a)
	return s.surprise
}

// Surprise tirée parmi les terrains pas en jeu, hors `not` ; false s'il n'en reste pas.
function terSurprise(s,a,not) {
	const left=SURPRISES.filter((k)=>k !== not && !s.terrain[k])
	if (left.length === 0) return false
	s.surprise=left[a.randInt(0,left.length - 1)]
	s.terrain[s.surprise]=true
	return true
}

// ===== Générateur d'étages du Puits (avenant A16) =====
// Un étage est une carte en texte (légende de l'Aventure, plus GEN_RELAY et GEN_TWIN), lue comme un niveau écrit ;
// hasard par a.rand, a.randInt et a.shuffle : même graine, même étage.

// Image d'une case : miroir gauche-droite (sym 0), demi-tour (sym 1) ou miroir haut-bas (sym 2). NOTE 2026-12
// (2.11.1) : les deux trous du Puits sont images l'un de l'autre à la même distance du bord des départs ; un front
// horizontal (côtés 0 et 1) veut donc le miroir haut-bas, que les gabarits, symétriques haut-bas, tiennent déjà.
function terGenImage(i,sym) {
	const c=i % ADV_COLS,r=(i - c) / ADV_COLS
	return (sym === 0 ? r : ADV_ROWS - 1 - r) * ADV_COLS + (sym === 2 ? c : ADV_COLS - 1 - c)
}

// Voisine de la case i dans la direction d, ou -1, sur un étage de W colonnes (ADV_COLS par défaut).
function terGenStep(i,d,W) {
	const w=W || ADV_COLS,c=i % w + DIRS[d][0],r=mFloor(i / w) + DIRS[d][1]
	return c < 0 || r < 0 || c >= w || r >= ADV_ROWS ? -1 : r * w + c
}

// Gabarit k déplié depuis sa moitié gauche (en miroir gauche-droite pour sym 2, les gabarits étant symétriques
// haut-bas) ; en demi-tour, le bas de l'axe est l'image du haut. Au-delà de
// GEN_SHAPES, une cour nommée (idée 13, terGenCourts).
function terGenShape(k,sym,courts) {
	if (k >= GEN_SHAPES.length) return terGenCourt(courts[k - GEN_SHAPES.length])
	const mid=(ADV_COLS - 1) / 2,m=new Array(ADV_COLS * ADV_ROWS).fill('.')
	for (let i=0; i < m.length; i++) {
		const c=i % ADV_COLS
		const j=c < mid || (c === mid && (sym !== 1 || i < ADV_COLS * (ADV_ROWS + 1) / 2)) ? i : terGenImage(i,sym % 2)
		m[i]=GEN_SHAPES[k][mFloor(j / ADV_COLS)].charAt(j % ADV_COLS)
	}
	return m
}

// Cours nommées qu'un étage peut reprendre, centrées sur un pourtour de sol : { rows, h, v }, h (v) si la carte est
// son miroir gauche-droite (haut-bas) ; glace et cases sans caisse y sont du sol. NOTE 2026-12 (lot 2, idée 13, C10) : les cours
// entrent dans le tirage des gabarits ; les étages d'une graine changent, les références des suites aussi.
function terGenCourts(a) {
	const out=[],maps=a && a.maps ? a.maps : {}
	Object.keys(maps).forEach((id)=>{
		const rows=maps[id].rows,dc=ADV_COLS - rows[0].length,dr=ADV_ROWS - rows.length
		if (dc < 0 || dr < 0 || dc % 2 || dr % 2) return
		out.push({ rows: rows,h: rows.every((l)=>l.split('').reverse().join('') === l),
			v: rows.every((l,r)=>rows[rows.length - 1 - r] === l) })
	})
	return out
}

// Gabarit d'une cour (terGenCourts) : ses piliers, centrés, le reste en sol.
function terGenCourt(court) {
	const m=new Array(ADV_COLS * ADV_ROWS).fill('.')
	const c0=(ADV_COLS - court.rows[0].length) / 2,r0=(ADV_ROWS - court.rows.length) / 2
	for (let r=0; r < court.rows.length; r++) {
		for (let c=0; c < court.rows[r].length; c++) if (court.rows[r].charAt(c) === '#') m[(r0 + r) * ADV_COLS + c0 + c]='#'
	}
	return m
}

// terFlood sur l'étage, à travers tout sauf les piliers (une caisse se casse).
function terGenBfs(m,from,W) {
	return terFlood(W || ADV_COLS,ADV_ROWS,from,(j)=>m[j] !== '#')
}

// Départs sur le côté `side` (gauche, droite, haut, bas). Abri en L de chaque
// départ (hors de sa ligne et de sa colonne : aucune croix ne l'atteint), un pilier retiré s'il le faut.
function terGenStarts(m,side,n) {
	const along=side >= 2,span=along ? ADV_COLS - 1 : ADV_ROWS - 1,deep=along ? ADV_ROWS - 1 : ADV_COLS - 1
	const lanes=(along ? GEN_LANES_COL : GEN_LANES_ROW)[n - 1],edge=side % 2 === 0 ? 0 : deep
	const at=(lane,d)=>along ? d * ADV_COLS + lane : lane * ADV_COLS + d,spawns=lanes.map((q)=>at(q,edge))
	const keep=spawns.slice()
	for (let k=0; k < spawns.length; k++) m[spawns[k]]='.'
	for (let k=0; k < spawns.length; k++) {
		let best=null
		for (let t=0; t < 8 && !best; t++) {
			const lane=lanes[k] + (t % 4 < 2 ? -1 : 1)
			const two=[t % 2 === 0 ? at(lane,edge) : at(lanes[k],edge + (edge ? -1 : 1)),at(lane,edge + (edge ? -1 : 1))]
			// Quatre premiers essais sans toucher aux piliers.
			const ok=(i)=>keep.indexOf(i) < 0 && (t >= 4 || m[i] !== '#')
			if (lane >= 0 && lane <= span && two.every(ok)) best=two
		}
		if (!best) return null
		for (let j=0; j < 2; j++) { m[best[j]]='.'; keep.push(best[j]) }
	}
	return { spawns: spawns,keep: keep }
}

// Deux trous (2.11.1, P2) : une case et son image par sym, à la même distance du bord des départs, dans le dernier
// tiers et à 6 rangées au moins de ce bord ; hors piliers, cases gardées et colonnes 6 à 8 (terWiden les touche).
// NOTE 2026-12 : retenus seulement si chaque départ atteint les deux (caisses passables) et que les trous les plus
// proches des départs sont à 2 pas près les uns des autres ; tirage parmi les justes, null s'il n'y en a pas.
function terGenHoles(a,m,side,sym,spawns,keep) {
	const along=side >= 2,deep=along ? ADV_ROWS - 1 : ADV_COLS - 1,span=along ? ADV_COLS - 1 : ADV_ROWS - 1
	const dists=spawns.map((sp)=>terGenBfs(m,[sp])),ok=[],half=(span - (along ? 2 : 0)) / 2
	for (let d=mMax(6,mCeil(2 * deep / 3)); d <= deep; d++) {
		const dd=side % 2 === 0 ? d : deep - d
		for (let t=0; t < half; t++) {
			const i=along ? dd * ADV_COLS + t : t * ADV_COLS + dd,j=terGenImage(i,sym)
			if (m[i] === '#' || keep.includes(i) || keep.includes(j)) continue
			if (dists.some((D)=>D[i] < 0 || D[j] < 0)) continue
			const near=dists.map((D)=>mMin(D[i],D[j]))
			if (Math.max.apply(null,near) - Math.min.apply(null,near) <= 2) ok.push([i,j])
		}
	}
	return ok.length > 0 ? ok[a.randInt(0,ok.length - 1)] : null
}

// Terrains (étape 3) : aucun avant l'étage 4, jamais la combinaison de l'étage d'avant (`prev`, clés triées).
// NOTE 2026-11 : deux étages nus de suite seraient la même combinaison : le second reçoit un terrain.
function terGenTerrains(a,depth,prev) {
	if (depth < 4) return []
	let count=mMin(2,mFloor(depth / 8)) + (a.rand() < 0.3 ? 1 : 0)
	if (count === 0 && prev === '') count=1
	let pick=[]
	for (let guard=0; guard < GEN_TRIES && (guard === 0 || pick.join('+') === prev); guard++) {
		pick=a.shuffle(GEN_TERRAINS).slice(0,count).sort()
	}
	return pick
}

// Passages (appariés par terLoadMap dans l'ordre de lecture), dalles sur la 2e couronne, barres sur la 3e.
function terGenLay(m,terr,side,keep) {
	const bare=(i)=>m[i] === '.' && !keep.includes(i)
	for (let o=0; o < 3 && terr.includes('passages'); o++) {
		const u=(side >= 2 ? ADV_ROWS - 1 : ADV_COLS - 1) / 2 + (o === 2 ? 1 : -o)
		const two=side >= 2 ? [u * ADV_COLS,u * ADV_COLS + ADV_COLS - 1] : [u,(ADV_ROWS - 1) * ADV_COLS + u]
		if (two.every(bare)) { m[two[0]]='o'; m[two[1]]='o'; break }
	}
	for (let i=0; i < m.length; i++) {
		const c=i % ADV_COLS,r=(i - c) / ADV_COLS,ring=mMin(c,r,ADV_COLS - 1 - c,ADV_ROWS - 1 - r)
		if (bare(i) && ring === 1 && terr.includes('traps')) m[i]='^'
		else if (bare(i) && ring === 2 && terr.includes('bars')) m[i]='='
	}
}

// Caisses (étape 4) : un tirage par paire d'images, hors cases gardées : l'étage garde sa symétrie.
function terGenCrates(a,m,density,keep,sym) {
	for (let i=0; i < m.length; i++) {
		const j=terGenImage(i,sym)
		if (j < i || a.rand() >= density) continue
		for (const q of [i,j]) if (m[q] === '.' && !keep.includes(q)) m[q]='x'
	}
}

// Menace (étape 5) : budget T(d) selon l'effectif, moitié moins au boss. NOTE 2026-12 (L3-35) : de
// 5 à 8, budget et plafond de monstres de l'équipe de 4 × ADV_TEAM_MONS (50-aventure.js).
function terGenThreat(a,depth,n,goal) {
	const more=n > GEN_TEAM_MULT.length ? ADV_TEAM_MONS[n - 1] : 1
	let budget=mFloor((3 + mFloor(0.6 * depth) + 2 * mFloor(depth / 10)) * GEN_TEAM_MULT[mMin(n,GEN_TEAM_MULT.length) - 1] * more)
	if (goal === 'boss') budget=mCeil(budget / 2)
	const max=mMin(GEN_MON_MAX,mRound((6 + mFloor(depth / 3)) * more)),kinds=[]
	for (let guard=0; guard < GEN_MON_MAX && kinds.length < max; guard++) {
		const open=[]
		for (let k=0; k < GEN_MON_COST.length; k++) if (depth >= GEN_MON_FROM[k] && GEN_MON_COST[k] <= budget) open.push(k)
		if (open.length === 0) break
		const k=open[a.randInt(0,open.length - 1)]
		kinds.push(k)
		budget-=GEN_MON_COST[k]
	}
	return kinds
}

// Écart en cases sur une grille de `cols` colonnes (l'étage par défaut).
function terGenGap(i,j,cols) {
	const w=cols || ADV_COLS
	return mAbs(i % w - j % w) + mAbs(mFloor(i / w) - mFloor(j / w))
}

// Sol nu non gardé, à `min` pas au moins des départs, mélangé.
function terGenPool(a,m,dist,keep,min) {
	const pool=[]
	for (let i=0; i < m.length; i++) if (m[i] === '.' && !keep.includes(i) && dist[i] >= min) pool.push(i)
	return a.shuffle(pool)
}

// Fusées, avant les caisses : à 4 pas des départs, 4 cases entre elles, deux voisines ouvertes (deux souffles).
function terGenRelays(a,m,dist,keep) {
	const pool=terGenPool(a,m,dist,keep,4),got=[]
	for (let j=0; j < pool.length && got.length < 3; j++) {
		let open=0
		for (let d=0; d < DIRS.length; d++) if (terGenStep(pool[j],d) >= 0 && m[terGenStep(pool[j],d)] !== '#') open++
		if (open >= 2 && got.every((g)=>terGenGap(g,pool[j]) >= 4)) got.push(pool[j])
	}
	for (let k=0; k < got.length; k++) m[got[k]]=k === 2 ? GEN_TWIN : GEN_RELAY
	return got.length === 3
}

// Boss : sol nu le plus proche du centre, loin des départs, voisine de droite libre (corps de deux cases).
function terGenBoss(m,dist,keep) {
	const mid=(ADV_ROWS - 1) / 2 * ADV_COLS + (ADV_COLS - 1) / 2
	let best=-1
	for (let i=0; i < m.length - 1; i++) {
		if (i % ADV_COLS === ADV_COLS - 1 || m[i] !== '.' || m[i + 1] !== '.' || dist[i] < GEN_SAFE_DIST) continue
		if (best < 0 || terGenGap(i,mid) < terGenGap(best,mid)) best=i
	}
	if (best < 0) return false
	m[best]=ADV_BOSS_LETTER
	const near=[1,2,-1,ADV_COLS,-ADV_COLS,ADV_COLS + 1,1 - ADV_COLS]
	for (let k=0; k < near.length; k++) keep.push(best + near[k])
	return true
}

// Placement (étape 6) : loin des départs, un Fouineur jamais dans l'axe proche d'un départ.
function terGenPlace(a,m,kinds,dist,keep,spawns) {
	const free=terGenPool(a,m,dist,keep,GEN_SAFE_DIST),axis=(i)=>{
		return spawns.some((sp)=>{
			const line=sp % ADV_COLS === i % ADV_COLS || mFloor(sp / ADV_COLS) === mFloor(i / ADV_COLS)
			return line && terGenGap(sp,i) <= GEN_AXIS_DIST
		})
	}
	for (let k=0; k < kinds.length; k++) {
		const j=free.findIndex((i)=>i >= 0 && !(kinds[k] === MON_FOUINEUR && axis(i)))
		if (j < 0) return false
		m[free[j]]=ADV_MON_LETTERS.charAt(kinds[k])
		free[j]=-1
	}
	return true
}

// Contrat : BOSS aux dizaines, sinon tiré parmi les ouverts, jamais trois fois de suite le même.
function terGenGoal(a,d,goals) {
	if (d % PIT_BOSS_EVERY === 0) return 'boss'
	const open=GEN_GOALS.filter((g,k)=>{
		return d >= GEN_GOAL_FROM[k] && !(goals.length >= 2 && goals[0] === g && goals[1] === g)
	})
	return open.length > 0 ? open[a.randInt(0,open.length - 1)] : GEN_GOALS[0]
}

// Un tirage (étapes 1 à 6), ou le repli `last` (DAMIER en miroir à peu de caisses) ; null s'il échoue.
function terGenTry(a,d,n,goal,terr,last) {
	const courts=terGenCourts(a)
	// NOTE 2026-12 (2.11.1) : le front part du bord des départs ; la symétrie garde la distance à ce bord (miroir
	// gauche-droite pour un front vertical, haut-bas pour un horizontal) : une cour sans ce miroir n'est pas tirée.
	const side=a.randInt(0,3),sym=side >= 2 ? 0 : 2,ks=[]
	for (let k=0; k < GEN_SHAPES.length + courts.length; k++) {
		const court=courts[k - GEN_SHAPES.length]
		if (!court || (sym ? court.v : court.h)) ks.push(k)
	}
	const k=last ? 0 : ks[a.randInt(0,ks.length - 1)],m=terGenShape(k,sym,courts)
	const st=terGenStarts(m,side,mMin(n,GEN_LANES_ROW.length))
	if (!st) return null
	const keep=st.keep,holes=terGenHoles(a,m,side,sym,st.spawns,keep)
	if (!holes) return null
	// PLONGEE : un bouchon (caisse sur la sortie) sur chaque trou.
	for (const h of holes) { keep.push(h); m[h]=goal === 'dive' ? 'e' : 'E' }
	terGenLay(m,terr,side,keep)
	const dist=terGenBfs(m,st.spawns)
	if (goal === 'relays' && !terGenRelays(a,m,dist,keep)) return null
	if (goal === 'boss' && !terGenBoss(m,dist,keep)) return null
	terGenCrates(a,m,last ? 0.15 : 0.4 + 0.15 * a.rand(),keep,sym)
	const kinds=terGenThreat(a,d,n,goal)
	if (!terGenPlace(a,m,kinds,dist,keep,st.spawns)) return null
	// Pas de glace sur les abris : le premier pas doit s'arrêter où l'on veut.
	for (let i=0; i < m.length && terr.includes('ice'); i++) if (m[i] === '.' && !keep.includes(i)) m[i]='~'
	for (let j=0; j < st.spawns.length; j++) m[st.spawns[j]]='1234'.charAt(j)
	return { m: m,shape: k,sym: sym,side: side,spawns: st.spawns,exit: mMin(holes[0],holes[1]),
		hole2: mMax(holes[0],holes[1]),kinds: kinds,last: last }
}

// Garde de jouabilité (étape 7) : tout atteignable du départ 1, monstres loin, abris (trous : terGenHoles).
function terGenValid(g) {
	const one=terGenBfs(g.m,[g.spawns[0]]),all=terGenBfs(g.m,g.spawns)
	const want=ADV_MON_LETTERS + ADV_BOSS_LETTER + GEN_RELAY + GEN_TWIN + 'Ee1234'
	for (let i=0; i < g.m.length; i++) {
		if (want.includes(g.m[i]) && one[i] < 0) return false
		if (ADV_MON_LETTERS.includes(g.m[i]) && all[i] < GEN_SAFE_DIST) return false
	}
	return g.spawns.every((sp)=>terGenSheltered(g.m,sp,ADV_COLS))
}

// Abri en L du départ i : une diagonale de sol nu, reliée par l'une des deux cases entre elles.
function terGenSheltered(m,i,W) {
	const c=i % W,r=(i - c) / W,bare=(x,y)=>x >= 0 && y >= 0 && x < W && y < ADV_ROWS && m[y * W + x] === '.'
	for (let t=0; t < 4; t++) {
		const dx=t % 2 ? 1 : -1,dy=t < 2 ? -1 : 1
		if (bare(c + dx,r + dy) && (bare(c + dx,r) || bare(c,r + dy))) return true
	}
	return false
}

// Tapis d'un étage du Puits (mutation TAPIS), en lettres de BELT_LETTERS, avec leur image par la symétrie de l'étage,
// après la garde de jouabilité, rejouée à chaque segment : un segment qui la fait échouer est retiré.
function terGenBelts(a,g,segs) {
	const imgs=[(i)=>i,(i)=>terGenImage(i,g.sym)],W=(ADV_COLS - 1) / 2,H=(ADV_ROWS - 1) / 2
	const box=g.sym === 0 ? [W,ADV_ROWS,W + 1,ADV_ROWS] : [ADV_COLS,H,ADV_COLS,H],ok=(i)=>{
		// Une caisse sous le tapis saute : à 40 % de caisses, trois cases libres de suite seraient rares.
		if ('.~x'.indexOf(g.m[i]) < 0) return false
		return DIRS.every((d,k)=>terGenStep(i,k) < 0 || !BELT_LETTERS.includes(g.m[terGenStep(i,k)]))
	}
	for (let t=0,got=0; t < BELT_TRIES && got < segs; t++) {
		const grp=terBeltGroup(terBeltDraw(a,ADV_COLS,box),imgs,ok,g.spawns,ADV_COLS)
		if (!grp) continue
		const was=grp.map((x)=>g.m[x[0]])
		for (let k=0; k < grp.length; k++) g.m[grp[k][0]]=BELT_LETTERS.charAt(grp[k][1] - 1)
		if (terGenValid(g)) got++
		else for (let k=0; k < grp.length; k++) g.m[grp[k][0]]=was[k]
	}
}

// Étage de 5 à 8 (L3-35) : tiré en 15 × 11 pour 4 départs, élargi (terWiden), puis départs 5 à n à 1 rangée au plus
// du bord : à 2 pas près des autres départs du trou le plus proche (2.11.1, équité), puis loin des monstres
// (GEN_SAFE_DIST) et des trous (GEN_EXIT_DIST) si possible, à 2 cases des autres au mieux, sur le bord plutôt qu'en
// retrait ; abri creusé s'il manque (terGenShelter).
function terGenWide(g,n) {
	const W=TER_WIDE_COLS,h=(ADV_COLS - 1) / 2,m=terWiden(terGenRows(g.m,ADV_COLS)).join('').split('')
	const move=(i)=>{ const c=i % ADV_COLS; return (i - c) / ADV_COLS * W + (c > h + 1 ? c + 2 : c) }
	g.spawns=g.spawns.map(move); g.exit=move(g.exit); g.hole2=move(g.hole2); g.m=m; g.w=W
	const edge=g.side % 2 === 0 ? 0 : (g.side < 2 ? W : ADV_ROWS) - 1
	const depth=(i)=>{ const c=i % W; return mAbs((g.side < 2 ? c : (i - c) / W) - edge) },mons=[]
	for (let i=0; i < m.length; i++) if ((ADV_MON_LETTERS + ADV_BOSS_LETTER).indexOf(m[i]) >= 0) mons.push(i)
	for (let k=g.spawns.length; k < n; k++) {
		let best=-1,hi=-1
		const hole=terGenBfs(m,[g.exit,g.hole2],W),got=g.spawns.map((q)=>hole[q])
		for (let i=0; i < m.length; i++) {
			if (depth(i) > 1 || '.~x'.indexOf(m[i]) < 0) continue
			const near=mMin(2,Math.min.apply(null,g.spawns.map((q)=>terGenGap(i,q,W))))
			const dist=terGenBfs(m,[i],W)
			const safe=mMin(terGenGap(i,g.exit,W),terGenGap(i,g.hole2,W)) >= GEN_EXIT_DIST && mons.every((j)=>dist[j] < 0 || dist[j] >= GEN_SAFE_DIST)
			const fair=Math.max.apply(null,got.concat(hole[i])) - Math.min.apply(null,got.concat(hole[i])) <= 2
			const v=(fair ? 1000 : 0) + (safe ? 100 : 0) + near * 10 + 1 - depth(i)
			if (near > 0 && v > hi) { hi=v; best=i }
		}
		if (best < 0) return
		m[best]=TER_STARTS.charAt(k)
		terGenShelter(m,best,W)
		g.spawns.push(best)
	}
}

// Abri en L d'un départ (terGenSheltered) ; s'il manque, creusé là où il coûte le moins de piliers.
function terGenShelter(m,i,W) {
	if (terGenSheltered(m,i,W)) return
	const c=i % W,r=(i - c) / W,cell=(x,y)=>x >= 0 && y >= 0 && x < W && y < ADV_ROWS ? y * W + x : -1
	let pick=null,cost=9
	for (let t=0; t < 4; t++) {
		const dx=t % 2 ? 1 : -1,two=[cell(c + dx,r + (t < 2 ? -1 : 1)),cell(c + dx,r)]
		const v=two.reduce((n,j)=>j < 0 || '.~x#'.indexOf(m[j]) < 0 ? 9 : n + (m[j] === '#' ? 1 : 0),0)
		if (v < cost) { cost=v; pick=two }
	}
	if (pick) for (let j=0; j < 2; j++) m[pick[j]]='.'
}

// Lignes de texte d'un étage de W colonnes.
function terGenRows(m,W) {
	const rows=[]
	for (let r=0; r < ADV_ROWS; r++) rows.push(m.slice(r * W,(r + 1) * W).join(''))
	return rows
}

// Étage `depth` pour `n` joueurs : { map, boss, pierce, goal, relays, shape, sym, side, terrains, kinds, fallback,
// holes, line } : holes, les deux trous (s.exit puis s.pit.hole2), line leur rangée du front (terFrontLine) ;
// `prev` (tenu par le Puits) : { goals (deux derniers), terrains (clé) }.
function terGenFloor(s,a,depth,n,prev) {
	const d=mMax(1,mFloor(depth) || 1),was=prev || {}
	const goal=terGenGoal(a,d,isArr(was.goals) ? was.goals : [])
	const team=mMax(1,mMin(TER_STARTS.length,mFloor(n) || 1))
	const terr=terGenTerrains(a,d,typeof was.terrains === 'string' ? was.terrains : '')
	let g=null
	for (let t=0; t <= GEN_TRIES && !(g && (g.last || terGenValid(g))); t++) {
		g=terGenTry(a,d,team,goal,terr,t === GEN_TRIES)
	}
	if (!g) return null
	// A19 : la mutation TAPIS (pitMut, 50-aventure) donne le nombre de segments ; terLoadMap les lit dans s.belt.
	if (s && s.pit) terGenBelts(a,g,pitMut(s,'belt'))
	if (team >= TER_WIDE_FROM) terGenWide(g,team)
	const map=terGenRows(g.m,g.w || ADV_COLS),relays=[]
	for (let i=0; i < g.m.length; i++) if (g.m[i] === GEN_RELAY || g.m[i] === GEN_TWIN) relays.push({ i: i,twin: g.m[i] === GEN_TWIN })
	const W=g.w || ADV_COLS
	return { holes: [g.exit,g.hole2],line: g.side >= 2 ? mFloor(g.exit / W) : g.exit % W,map: map,boss: goal === 'boss' ? (d / PIT_BOSS_EVERY - 1) % ADV_BOSSES.length : -1,pierce: terr.includes('pierce'),
		goal: goal,relays: relays,shape: g.shape,sym: g.sym,side: g.side,terrains: terr.join('+'),kinds: g.kinds,fallback: g.last }
}

// ===== Preuves de départ (Q2-18) =====
// NOTE 2026-12 : la preuve « poser, fuir » vit au banc (scripts/test-boom-cours.js), pour que le jeu ne se prouve pas
// lui-même. Au Plateau, les mèches baissent après chaque tour (rulCountdown) : à 4 et plus, un pétard de
// START_FUSE_TURNS tours part avant le tour suivant de son poseur, qui doit fuir dans le même tour. Mesuré le
// 2026-12-13 : à 3 pas, pose et fuite tiennent en un tour de chaque départ, à chaque taille, cour, effectif et portée
// (1, 2) ; à 2 pas (« Pas par tour »), seulement en se plaçant au tour d'avant.

// ===== Règles communes (socle) : pétards, souffle par vagues, objets, vies, élimination, pierres, classement =====
// Mèche et horloge des pierres (s.n, s.deadline) en tours de joueur au Plateau, en pas de 1/60 s en temps réel ;
// flammes et effets en pas. Plateau : rulIgniteDue, rulWave jusqu'à 0, rulCountdown(1), rulStone si s.n ≥ s.deadline ;
// temps réel, à chaque pas : rulCountdown(1), rulIgniteDue, rulWave. Le mode tient positions (p.c, p.r ; p.x, p.y),
// `pass` et glissade, appelle rulPick à chaque case franchie, rulDrop à l'arrivée sur une dalle.

// Indice dans list de ce qui est sur la case, ou -1 : pétard (s.bombs), flamme visible (s.flames, danger qui dure en
// temps réel).
function rulAt(list,c,r) {
	for (let i=0; i < list.length; i++) if (list[i].c === c && list[i].r === r) return i
	return -1
}
function rulBombAt(s,c,r) { return rulAt(s.bombs,c,r) }
function rulFlameAt(s,c,r) { return rulAt(s.flames,c,r) }

function rulSteps(sec) {
	return mRound(sec * FPS)
}

// s[key], refait en tableau de n fois v s'il n'en est pas un de n cases ; rendu.
function rulSized(s,key,n,v) {
	if (!isArr(s[key]) || s[key].length !== n) s[key]=new Array(n).fill(v)
	return s[key]
}

// Joueur encore en jeu : ni éliminé ni fantôme.
function rulOn(p) {
	return !!p && p.alive && !p.ghost
}

function rulAlive(s) {
	const out=[]
	for (let i=0; i < s.pl.length; i++) if (rulOn(s.pl[i])) out.push(i)
	return out
}

// Coop (Aventure, Puits) : monstres et boss sont les adversaires, jamais un allié (A10, A15).
function rulCoop(s) {
	return s.v === 'aventure' || s.v === 'puits'
}

// Effet qui dure (suie, étincelles, zoom du compteur) : l'état garde son horloge, draw le lit. NOTE 2026-11 : d,
// durée de départ, car un effet dure selon sa cause (nuage de monstre appelé 0,5 s, abattu 1,6 s) : sans elle, le
// dessin ne savait où il en était.
function rulFx(s,k,x,y,seconds,p) {
	if (s.fx.length >= MAX_FX) s.fx.shift()
	const t=rulSteps(seconds)
	const f={ k: k,x: x,y: y,t: t,d: t,p: p === undefined ? -1 : p }
	s.fx.push(f)
	return f
}

// Limiteur de sons (H2) : SFX_WINDOW_MAX sons par seconde (s.sfxLog) ; au-delà, son sauté, sauf une explosion
// (RUL_BOOMS) qui prend la place du plus ancien (s.sfxBoom). Rend true si le son part.
function rulSfx(s,a,name,step) {
	const now=a.frame
	const since=now - SFX_WINDOW_STEPS
	const log=isArr(s.sfxLog) ? s.sfxLog.filter((f)=>f > since) : []
	const boomIn=typeof s.sfxBoom === 'number' && s.sfxBoom > since
	const loud=RUL_BOOMS.includes(name)
	if (log.length >= SFX_WINDOW_MAX) {
		if (!loud || boomIn) { s.sfxLog=log; return false }
		log.shift()
	}
	log.push(now)
	s.sfxLog=log
	if (loud) s.sfxBoom=now
	a.sfx(name,step)
	return true
}

// Pétard neuf ; portée, mèche et perçant figés à la pose (C2-053, C2-103), fuse0 pour l'anneau du temps réel
// (raccord 18). Techniques (A10) : t0, pose ; litBy, allumeur (RELAIS) ; slide, portal (GLISSADE, PORTAIL) ; drop,
// marcheur d'une dalle-canon (CANON).
function rulNewBomb(s,c,r,owner,range,fuse) {
	const b={ id: s.nextBomb,c: c,r: r,x: c,y: r,owner: owner,range: range,fuse: fuse,fuse0: fuse,
		pierce: s.terrain.pierce,vx: 0,vy: 0,lit: -1,pass: owner,kick: NO_OWNER,
		t0: s.n,litBy: NO_OWNER,slide: false,portal: false,drop: NO_OWNER,chainBy: owner,camp: false }
	s.nextBomb+=1
	s.bombs.push(b)
	return b
}

// Poser (A) : sur sa case, avec du stock, si aucun pétard n'y est ; ni pas coûté ni fin de tour (C2-052). `pass`
// laisse le poseur quitter sa case en temps réel ; le mode l'efface ensuite.
function rulPlace(s,a,id) {
	const p=s.pl[id]
	if (!rulOn(p) || p.stock < 1) return false
	if (!terIn(s,p.c,p.r) || s.grid[terIdx(s,p.c,p.r)] !== CELL_FLOOR) return false
	if (rulBombAt(s,p.c,p.r) >= 0 || s.bombs.length >= MAX_BOMBS) return false
	// Q2-16 : la Pose assistée refuse la pose sans abri ; la manette vibre.
	if (rulAssisted(s,a,id) && aiRtEscape(s,a,id,aiRtDanger(s,a)) < 0) { a.rumble(id,60); return false }
	// NOTE 2026-12 : la mèche qui siffle (2,2 s) ne part que pour un pétard seul ; parmi d'autres, un toc bref (pose),
	// sinon les sifflements se recouvrent.
	const lone=!s.bombs.some((b)=>b.lit < 0)
	const b=rulNewBomb(s,p.c,p.r,id,p.range,p.wild > 0 ? p.wild : p.fuse)
	// Idée 51 : MECHE FOLLE ne vaut que pour ce pétard, qui crépite à l'écran (b.wild).
	if (p.wild > 0) { b.wild=true; p.wild=0 }
	if (s.help) s.help.at[id]=s.n
	p.stock-=1
	rulSfx(s,a,lone ? 'meche' : 'pose')
	return true
}

// Allume un pétard : il part à la vague suivante, avec ceux que la vague a touchés (§4.2). `by` : poseur du souffle
// qui l'allume (RELAIS), absent pour une mèche au bout ou une flamme qui dure.
function rulIgnite(s,a,bomb,by) {
	if (!bomb || bomb.lit >= 0) return
	bomb.lit=s.wave + 1
	const au=isArr(s.chainBy) ? s.chainBy[terIdx(s,bomb.c,bomb.r)] : NO_OWNER
	if (typeof by === 'number') bomb.litBy=by
	// NOTE 2026-12 (idée 43) : une flamme qui dure passe la chaîne à son auteur, comme une vague (s.chainBy).
	else if (au >= 0 && rulFlameAt(s,bomb.c,bomb.r) >= 0) bomb.chainBy=au
}

// Allume les pétards à mèche nulle ; rend leur nombre. Une mèche négative part aussi : le MATLAB ne voyait que la
// mèche nulle (C2-115).
function rulIgniteDue(s,a) {
	let n=0
	for (let i=0; i < s.bombs.length; i++) {
		const b=s.bombs[i]
		if (b.lit < 0 && b.fuse <= 0) { rulIgnite(s,a,b); n++ }
	}
	return n
}

// Les mèches non allumées baissent de `amount`, sans passer sous 0 (C2-087, C3-008).
function rulCountdown(s,a,amount) {
	for (let i=0; i < s.bombs.length; i++) {
		const b=s.bombs[i]
		if (b.lit < 0) b.fuse=mMax(0,b.fuse - amount)
	}
}

// ===== Objets, décision 9 (2026-12) : familles, noms, pioche de manche, plafonds, réglage « Objets » =====
// Fiche de chaque objet (IT_*) : id stable (item:<id>, = DRW_ITEMS), fam (son), slot (pioche), name et tell (nom de 16
// caractères et message du premier ramassage, temps réel puis Plateau), qui disent l'effet.
const RUL_ITEMS=[
	null,
	['petard','feu','petard',['+1 PETARD'],['UN PETARD DE PLUS']],
	['portee','feu','portee',['+1 PORTEE'],['TON FEU VA PLUS LOIN']],
	['vitesse','elan','vitesse',['+ VITESSE','+1 PAS'],['TU COURS PLUS VITE','UN PAS DE PLUS']],
	['meche-rapide','feu','meche',['MECHE RAPIDE'],['MECHE PLUS COURTE']],
	['vie','coeur','vie',['+1 VIE'],['UNE VIE DE PLUS']],
	['moins-petard','malus','malus',['-1 PETARD'],['UN PETARD DE MOINS']],
	['moins-portee','malus','malus',['-1 PORTEE'],['PORTEE REDUITE']],
	['moins-vitesse','malus','malus',['- VITESSE','-1 PAS'],['TU COURS MOINS VITE','UN PAS DE MOINS']],
	['meche-lente','malus','malus',['MECHE LENTE'],['MECHE PLUS LONGUE']],
	// NOTE 2026-12 (lot 2, idée 51) : « -1 VIE » devient MECHE FOLLE (prochain pétard seul, mèche tirée au ramassage)
	// et PIERRES PLUS TOT le DECRET ROYAL, visé sur un quart (rulDecree).
	['meche-folle','malus','malus',['MECHE FOLLE'],['MECHE FOLLE : GARE !']],
	['decret','sort','sort',['DECRET ROYAL'],['DECRET SUR UN QUART']],
	// NOTE 2026-12 (2026-12-14) : en Arcade, la première POUSSEE donne la poussée (nul ne l'a au départ) ; les
	// suivantes, la vitesse du pétard poussé, qui file toujours jusqu'au premier obstacle. Le mot POUSSEE met l'icône
	// au téléphone.
	['poussee','elan','poussee',['+1 POUSSEE'],['POUSSEE EN MARCHANT']],
	// Idée 52 : joyau du centre (des points) et coffre ouvert (deux bonus), jamais dans la pioche.
	['joyau','coeur','joyau',['JOYAU'],['LE JOYAU DU CENTRE']],
	['coffre','coeur','coffre',['COFFRE'],['COFFRE : DEUX BONUS']],
].map((x)=>x && { id: x[0],fam: x[1],slot: x[2],name: x[3],tell: x[4] })
const IT_JEWEL=13
const IT_CHEST=14
// Pioche d'Équilibrés, par joueur et par manche (niveau ou étage en coop). NOTE 2026-12 : le MATLAB mettait un objet
// dans 92 % des caisses ; la pioche en donne 1,5, moins en coop. Un sort par manche en versus, dès RUL_SORT_LOTS.
const RUL_RATES={
	versus: { petard: 2,portee: 1.5,vitesse: 1.5,meche: 1,vie: 0.5,poussee: 0.5,malus: 1.25 },
	coop: { petard: 1,portee: 1,vitesse: 0.75,meche: 0.5,vie: 0.5,poussee: 0.25,malus: 0.5 },
}
const RUL_SORT_LOTS=6,RUL_MALUS=[IT_BOMB_DOWN,IT_RANGE_DOWN,IT_MOVE_DOWN,IT_LONG,IT_LIFE_DOWN]
// Plafonds d'Équilibrés (le temps réel a aussi MAX_RANGE_RT, MAX_LIVES_RT, SPEED_MAX et ses bornes de mèche).
// NOTE 2026-12 : au Plateau, MECHE COURTE menait la mèche à 0 tour, pétard parti sous son poseur (audit des bonus,
// §1.5) : d'où RUL_FUSE_MIN_TURNS.
const RUL_CAP_BOMBS=6,RUL_CAP_BOMBS_RT=8,RUL_CAP_RANGE=6,RUL_CAP_MOVES=6,RUL_CAP_PUSH=3,
	RUL_FUSE_MIN_TURNS=2,RUL_FUSE_MAX_TURNS=7
// Durée de l'envol (rulFly), en secondes.
const RUL_PICK_SECONDS=0.8
// Cinq explosions qui alternent (décision 10, Q2-12) ; chaine dès RUL_CHAIN_SOUND pétards d'une chaîne.
const RUL_BOOMS=['boom','boom2','boom3','boom4','boom5'],RUL_CHAIN_SOUND=3

// ===== Lot 2 (2026-12) : constantes des règles de manche, objets et aides (fonctions en fin de module) =====
// Q2-4 : -1 PETARD, -1 PORTEE, - VITESSE, MECHE LENTE finissent seuls (secondes, ou tours de table) ; un éliminé
// d'Arcade rend ses bonus. Q2-5 : objet ramassable 1 s après sa pose.
const RUL_MALUS_SECONDS=12,RUL_MALUS_LAPS=3,RUL_MALUS_TIMED=[IT_BOMB_DOWN,IT_RANGE_DOWN,IT_MOVE_DOWN,IT_LONG],
	RUL_GOT_MAX=8,RUL_GOT_RADIUS=2,RUL_LAND_STEPS=60
// Idée 51 : MECHE FOLLE fixée au ramassage, connue avant la pose (au Plateau, par la parité du tour) ; BRELAN, bonus
// de suite d'une famille, style seul ; DECRET ROYAL, chutes bornées, ombre double, 1,5 s.
const RUL_FOLLE_RT=[1.5,3],RUL_FOLLE_TURNS=[2,3],RUL_BRELAN_FAMS=['feu','elan','coeur'],RUL_BRELAN_RUN=3,
	RUL_BRELAN_STYLE=3,RUL_DECREE_MAX=3,RUL_DECREE_WARN=2,RUL_DECREE_SHOW=90
// Idée 52 : coffre de deux souffles loin des départs ; joyau du centre à 30 s, 10 points.
const RUL_CHEST_HP=2,RUL_CHEST_GAP=2,RUL_JEWEL_SECONDS=30,RUL_JEWEL_PTS=10
// Feu nourri (15) : au score, sans élimination ni pierres, étincelles en plus au RÉGICIDE. Bannière (17) : un temps
// de port gagne, porteur plus lent, à terre 1 s s'il est touché. Revanche éclair (24) : 1 vie, armée, sans objet,
// pierres tôt.
const RUL_FEU_REGICIDE=2,RUL_FLAG_WIN=20,RUL_FLAG_SPEED=0.85,RUL_FLAG_DROP_SECONDS=1,RUL_REV_SUDDEN=8
// Q2-14 : deux astuces par partie au plus ; L3-49 : textes des sols (20 caractères, nom pour l'icône).
const RUL_HELP_MAX=2,RUL_HELP_IDLE=10,RUL_HELP_SELF=3,RUL_TIP_IDLE='POSE PUIS FUIS EN L',
	RUL_TIP_SELF='FUIS DERRIERE UN MUR'
const RUL_MEET=[[FLOOR_ICE,'GLACE : ON GLISSE','ice'],[FLOOR_PASSAGE,'PASSAGES TELEPORTENT','passages'],
	[FLOOR_TRAP,'DALLES : TIR EN FACE','traps'],[FLOOR_BAR,'BARRES : TOUT BRULE','bars']]
const RUL_MEET_BELT='TAPIS : IL TE PORTE'

// Réglage « Objets » : Équilibrés (défaut, valeur inconnue ou absente) ou Classiques (tirage du MATLAB).
function rulBalanced(a) {
	return !(a.opt && a.opt.objets === 'classiques')
}

// Pioche de la manche (Équilibrés) : un objet par lot de sizes[j] caisses (orbite de la cour en miroir, une caisse en
// Aventure), IT_NONE pour un lot vide. Chaque case a un besoin, taux × joueurs ; un lot de k caisses en prend une de
// besoin k / 2 au moins, tirée au prorata. Peu de caisses : la pioche s'arrête avec elles, sans report.
function rulDeal(s,a,sizes) {
	const out=new Array(sizes.length).fill(IT_NONE)
	// Revanche éclair (idée 24) : sans objet.
	if (sizes.length === 0 || rulRev(s)) return out
	const rates=RUL_RATES[rulCoop(s) ? 'coop' : 'versus']
	const n=a.players.length
	const keys=Object.keys(rates)
	const need={}
	for (let k=0; k < keys.length; k++) need[keys[k]]=keys[k] === 'poussee' && s.v === 'plateau' ? 0 : rates[keys[k]] * n
	const order=a.shuffle(sizes.map((z,j)=>j))
	const sortAt=!rulCoop(s) && sizes.length >= RUL_SORT_LOTS ? order[a.randInt(0,order.length - 1)] : -1
	for (let q=0; q < order.length; q++) {
		const j=order[q]
		if (j === sortAt) { out[j]=IT_DEATH; continue }
		const half=sizes[j] / 2
		let total=0
		for (let k=0; k < keys.length; k++) if (need[keys[k]] >= half) total+=need[keys[k]]
		if (total <= 0) continue
		let x=a.rand() * total,slot='',last=''
		for (let k=0; k < keys.length && slot === ''; k++) {
			if (need[keys[k]] < half) continue
			last=keys[k]
			x-=need[keys[k]]
			if (x < 0) slot=keys[k]
		}
		// Arrondi des flottants : x peut finir à peine au-dessus de 0 ; la dernière case retenue prend le lot.
		if (slot === '') slot=last
		need[slot]-=sizes[j]
		out[j]=slot === 'malus' ? RUL_MALUS[a.randInt(0,RUL_MALUS.length - 1)] : rulSlotItem(slot)
	}
	return out
}

// Objet d'une case de la pioche (hors malus, tiré parmi RUL_MALUS).
function rulSlotItem(slot) {
	for (let it=1; it < RUL_ITEMS.length; it++) if (RUL_ITEMS[it].slot === slot) return it
	return IT_NONE
}

// Pioche d'un niveau d'Aventure (s.deck), sans butin tiré d'avance (cartes écrites, pas en miroir) : une case par
// caisse, prise dans l'ordre à chaque caisse cassée (rulDrawItem).
function rulDeckFor(s,a) {
	const count=s.grid.filter((g)=>g === CELL_CRATE).length
	s.deck=rulBalanced(a) ? rulDeal(s,a,new Array(count).fill(1)) : []
}

// Objet d'une caisse cassée sans butin tiré d'avance. Équilibrés : case suivante de s.deck, rien s'il est vide.
// Classiques : tirage exact du MATLAB (C2-073, C2-074) : 79,6 % de bonus, 12,2 % de malus, 8,2 % de rien ; en temps
// réel, « rien » devient POUSSEE une fois sur deux (§4.2), jamais au Plateau (C2-075).
function rulDrawItem(s,a) {
	if (rulRev(s)) return IT_NONE
	if (rulBalanced(a)) return isArr(s.deck) && s.deck.length > 0 ? s.deck.pop() : IT_NONE
	return rulDrawClassic(s,a)
}

// Tirage exact du MATLAB, pour Classiques et pour la cour en miroir de ce réglage (terFillLoot).
function rulDrawClassic(s,a) {
	const first=a.randInt(1,DRAW_SIDES)
	if (first <= DRAW_GOOD) return first
	const second=a.randInt(1,DRAW_SIDES)
	if (second <= DRAW_BAD_ROWS) return first === DRAW_GOOD + 1 ? IT_BOMB_DOWN + second - 1 : IT_LONG + second - 1
	if (second <= DRAW_REROLL_MAX) return a.randInt(1,DRAW_GOOD)
	if (s.v !== 'plateau' && a.rand() < PUSH_DRAW_CHANCE) return IT_PUSH
	return IT_NONE
}

// Cases de l'anneau de barres que le feu peut prendre (ni pilier, ni pierre).
function rulBarCells(s) {
	const out=[]
	for (let i=0; i < s.floor.length; i++) {
		if (s.floor[i] === FLOOR_BAR && s.grid[i] !== CELL_PILLAR && s.grid[i] !== CELL_STONE) out.push(i)
	}
	return out
}

// Souffle en croix d'un pétard, lu sur la grille du début de la vague : [indice, forme] (0 centre, 1 bras, 2 bout).
// Piliers et pierres l'arrêtent intacts (C2-064) ; une caisse, touchée, l'arrête sauf souffle perçant (C2-065,
// C2-066) ; joueurs, objets, pétards, non (C2-063, C2-067). out.near : sol juste après un bras arrêté par sa seule
// portée (FRÔLÉ, idée 58).
function rulBlast(s,b) {
	const out=[[terIdx(s,b.c,b.r),0]]
	out.near=[]
	for (let d=0; d < DIRS.length; d++) {
		let last=-1,k=1
		for (; k <= b.range; k++) {
			const c=b.c + DIRS[d][0] * k,r=b.r + DIRS[d][1] * k
			if (!terIn(s,c,r)) break
			const i=terIdx(s,c,r),cell=s.grid[i]
			if (cell === CELL_PILLAR || cell === CELL_STONE) break
			out.push([i,1])
			last=out.length - 1
			if (cell === CELL_CRATE && !b.pierce) break
		}
		if (last > 0) out[last][1]=2
		const nc=b.c + DIRS[d][0] * k,nr=b.r + DIRS[d][1] * k
		if (k > b.range && terIn(s,nc,nr) && s.grid[terIdx(s,nc,nr)] === CELL_FLOOR) out.near.push(terIdx(s,nc,nr))
	}
	return out
}

// Case touchée par le pétard k de la vague : une marque par pétard, chacun compte (deux souffles sur un joueur =
// deux vies, C2-079). `who` : poseur de chaque pétard qui la touche.
function rulMark(hit,i,kind,b,k) {
	if (hit.stamp[i] === k) return
	hit.stamp[i]=k
	if (hit.who[i] === null) hit.who[i]=[]
	else if (hit.who[i][0] !== b.owner) hit.mixed[i]=true
	hit.who[i].push(b.owner)
	hit.kind[i]=hit.kind[i] < 0 ? kind : mMin(hit.kind[i],kind)
	if (b.kick !== NO_OWNER) hit.kick[i]=b.kick
	// Pétards qui touchent la case : les techniques savent lequel a fait le coup (A10).
	if (hit.bk[i] === null) hit.bk[i]=[]
	hit.bk[i].push(k)
}

// Flamme visible (une par case) : forme, poseur `o`, `co` si deux poseurs l'ont nourrie dans la même vague (combo,
// P6), `w` sa vague, `kick` le pousseur, à qui va la prime d'un couronné qui y entre, comme dans une vague (A9).
function rulSetFlame(s,i,kind,owner,mixed,kick) {
	const c=i % s.cols,r=(i - c) / s.cols
	const t=rulSteps(FLAME_SECONDS)
	const f=rulFlameAt(s,c,r),k=kick >= 0 ? kick : NO_OWNER
	if (f >= 0) {
		const old=s.flames[f]
		old.co=old.w === s.wave ? old.co || mixed || old.o !== owner : mixed
		Object.assign(old,{ t: t,kind: mMin(old.kind,kind),o: owner,kick: k,w: s.wave })
		return
	}
	if (s.flames.length >= MAX_FLAMES) s.flames.shift()
	s.flames.push({ c: c,r: r,t: t,kind: kind,o: owner,co: mixed,w: s.wave,kick: k })
}

// Chaîne en cours : vagues consécutives qui font partir un pétard au moins (titre ROI DU COMBO).
// cnt[id] : pétards de id partis ; told[id] : CHAINE déjà nommée (0 : pas encore), « CHAINE 4 » remplaçant
// « CHAINE 3 » (A10). by (idée 43) : l'auteur, du plus ancien pétard de la première vague qui en a un ; un seul fil
// annoncé à la fois, même à 8.
function rulChain(s,going) {
	let C=s.chain
	if (!C || C.w !== s.wave - 1) {
		let by=NO_OWNER
		for (let k=0; k < going.length && by < 0; k++) by=going[k].chainBy >= 0 ? going[k].chainBy : going[k].owner
		C=s.chain={ w: s.wave,n: 0,waves: 0,owners: [],cnt: new Array(s.pl.length).fill(0),
			told: new Array(s.pl.length).fill(0),by: by }
		s.chainLast=by
	}
	C.w=s.wave
	C.n+=going.length
	C.waves+=1
	for (let k=0; k < going.length; k++) {
		const o=going[k].owner
		if (o >= 0 && !C.owners.includes(o)) C.owners.push(o)
		if (o >= 0 && o < C.cnt.length) C.cnt[o]+=1
	}
	for (let k=0; k < C.owners.length; k++) {
		const p=s.pl[C.owners[k]]
		if (p) p.stats.chain=mMax(p.stats.chain,C.n)
	}
}

// Une vague (§4.2) : ses pétards partent ensemble, sur la grille de son début ; ceux qu'ils touchent, à la suivante.
// Rend le nombre de partis. NOTE 2026-11 : le MATLAB les faisait partir un à un, dans l'ordre de balayage (C2-059,
// C3-004) : le premier ouvrait la voie au second (C2-078), la position départageait deux morts (C2-083) ; plus ici.
function rulWave(s,a) {
	s.wave+=1
	const going=[],staying=[]
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.lit >= 0 && b.lit <= s.wave) going.push(b)
		else staying.push(b)
	}
	if (going.length === 0) return 0
	const n=s.grid.length
	const fill=(v)=>new Array(n).fill(v)
	const hit={ stamp: fill(-1),who: fill(null),mixed: fill(false),kind: fill(-1),kick: fill(NO_OWNER),bk: fill(null),
		trap: rulTechTrapAll(s),mtrap: rulTechTrapMons(s),last: rulTechLastOf(s,going),vics: [] }
	s.bombs=staying
	const bars=rulBarCells(s),near=[]
	rulSized(s,'chainBy',n,NO_OWNER)
	for (let k=0; k < going.length; k++) {
		const b=going[k]
		// Le poseur récupère son pétard à l'explosion, même éliminé (C2-060) ; un pétard de dalle, non (C2-047).
		if (b.owner >= 0 && s.pl[b.owner]) s.pl[b.owner].stock+=1
		const cells=rulBlast(s,b)
		for (let j=0; j < cells.near.length; j++) near.push([cells.near[j],k])
		let ring=false
		for (let j=0; j < cells.length; j++) {
			rulMark(hit,cells[j][0],cells[j][1],b,k)
			if (s.floor[cells[j][0]] === FLOOR_BAR) ring=true
		}
		// Barres de fer : une case de l'anneau touchée l'embrase tout, à travers les piliers (C2-069, C2-070).
		if (ring) for (let j=0; j < bars.length; j++) rulMark(hit,bars[j],3,b,k)
	}
	rulChain(s,going)
	let crates=0
	const mined=[]
	for (let i=0; i < n; i++) {
		if (hit.who[i] === null) continue
		const c=i % s.cols,r=(i - c) / s.cols
		const by=hit.who[i][0]
		const au=going[hit.bk[i][0]].chainBy
		s.chainBy[i]=au >= 0 ? au : by
		// Caisse cassée : l'objet sort sur sa case et survit à cette vague, pas aux suivantes (C2-071, C2-077) ; butin de
		// la cour en miroir (s.loot, A4), ou tiré à l'ouverture en Aventure.
		if (s.grid[i] === CELL_CRATE) {
			// Idée 52 : un coffre scellé encaisse le premier souffle et arrête la vague.
			if (rulChestHit(s,a,i)) continue
			const mine=isArr(s.loot) && s.loot[i] === LOOT_TRAP
			const kept=mine ? IT_NONE : isArr(s.loot) && s.loot[i] >= 0 ? s.loot[i] : LOOT_NONE
			if (mine) mined.push(i)
			s.grid[i]=CELL_FLOOR
			s.items[i]=kept >= 0 ? kept : rulDrawItem(s,a)
			// NOTE 2026-12 (2.11.3) : en coop, nul ne pousse plus au départ (décision du propriétaire) ; la caisse que casse un
			// pétardier sans poussée lâche POUSSEE, une seule à terre à la fois : le dosage du banc coop en dépendait.
			if (rulCoop(s) && by >= 0 && s.pl[by] && !(s.pl[by].push > 0) && !s.items.includes(IT_PUSH)) s.items[i]=IT_PUSH
			if (kept >= 0) {
				s.loot[i]=LOOT_NONE
				if (kept !== IT_NONE) rulEcho(s,i,kept,hit)
			}
			if (s.items[i] !== IT_NONE) rulLand(s,i)
			crates++
			if (by >= 0 && s.pl[by]) { s.pl[by].stats.crates+=1; a.addScore(by,PTS_CRATE) }
		} else if (s.items[i] !== IT_NONE) s.items[i]=IT_NONE
		for (let id=0; id < s.pl.length; id++) {
			const p=s.pl[id]
			if (!rulOn(p) || p.c !== c || p.r !== r) continue
			let took=false
			for (let j=0; j < hit.who[i].length; j++) {
				if (rulHit(s,a,id,hit.who[i][j],rulCause(going[hit.bk[i][j]],id))) took=true
			}
			const kicker=hit.kick[i]
			if (took && kicker !== NO_OWNER && kicker !== id && s.pl[kicker]) s.pl[kicker].stats.kicked+=1
			if (took) hit.vics.push({ id: id,i: i,dead: !p.alive })
		}
		const bi=rulBombAt(s,c,r)
		if (bi >= 0 && s.bombs[bi].lit < 0) { s.bombs[bi].chainBy=s.chainBy[i]; rulIgnite(s,a,s.bombs[bi],by) }
		rulSetFlame(s,i,hit.kind[i],by,hit.mixed[i],hit.kick[i])
	}
	rulFrole(s,going,hit,near)
	if (crates > 0) rulCratesGone(s,a)
	// Caisse minée (A15) : son pétard sort après la vague, sinon elle l'allumerait aussitôt.
	for (let k=0; k < mined.length && s.bombs.length < MAX_BOMBS; k++) {
		const c=mined[k] % s.cols
		rulNewBomb(s,c,(mined[k] - c) / s.cols,NO_OWNER,1,rulSteps(PIT_TRAP_FUSE))
	}
	rulRelays(s,a,hit)
	rulTechScan(s,a,going,hit)
	// NOTE 2026-12 : une seule explosion rejouée des centaines de fois lassait (audit son, §2.2) ; elles alternent par
	// le numéro du premier pétard de la vague, sans puiser dans le hasard.
	rulSfx(s,a,RUL_BOOMS[going[0].id % RUL_BOOMS.length],a.clamp(s.chain.waves - 1,0,12))
	// La chaîne se fait entendre une fois, à RUL_CHAIN_SOUND pétards (s.chain.rang).
	if (s.chain.n >= RUL_CHAIN_SOUND && !s.chain.rang) { s.chain.rang=true; rulSfx(s,a,'chaine') }
	// NOTE 2026-12 (idée 47, Q2-19) : secousses réduites ; à 8, les vagues s'enchaînent et l'écran ne tenait plus en
	// place. Un pétard seul qui ne touche personne ne secoue rien.
	if (going.length > 1 || hit.vics.length > 0) rulShake(s,a,0.3 + 0.1 * mMin(going.length - 1,4))
	return going.length
}

// Caisse en miroir ouverte (A4) : ses jumelles encore fermées (hors la même vague) lancent une étincelle
// d'ECHO_SECONDS, l'objet en p pour sa couleur. Vue de tous, elle ouvre une course ; seul indice du butin des robots.
function rulEcho(s,i,it,hit) {
	const c=i % s.cols
	const orbit=terOrbit(s,c,(i - c) / s.cols)
	for (let k=1; k < orbit.length; k++) {
		const j=orbit[k]
		if (s.grid[j] !== CELL_CRATE || hit.who[j] !== null) continue
		const jc=j % s.cols
		rulFx(s,'echo',jc,(j - jc) / s.cols,ECHO_SECONDS,it)
	}
}

// Fusées-relais du contrat FUSEES (A15), s.pit.relays : un souffle allume une fusée. La jumelle veut deux pétards de
// joueur dans la vague (P6), de deux joueurs, ou à soi si on reste seul en jeu. Chaque poseur compte la fusée
// (ALLUMEUR). NOTE 2026-11 : « seul » se lit sur les joueurs en jeu, pas l'effectif : un revenant ne bloque pas.
function rulRelays(s,a,hit) {
	const list=s.v === 'puits' && s.pit && isArr(s.pit.relays) ? s.pit.relays : []
	for (let k=0; k < list.length; k++) {
		const f=list[k],who=hit.who[f.i]
		if (f.lit || who === null) continue
		const mine=who.filter((o)=>o >= 0 && !!s.pl[o])
		const ids=mine.filter((o,j)=>mine.indexOf(o) === j)
		// NOTE 2026-11 : seul, le second pétard à soi peut partir à la vague suivante (allumé par le premier, ou posé
		// après) : à la même vague, il en fallait un troisième, pour 2 au départ.
		const solo=rulAlive(s).length < 2
		if (f.twin && (solo ? mine.length + (f.w === s.wave - 1 ? 1 : 0) : ids.length) < 2) {
			if (mine.length > 0) f.w=s.wave
			continue
		}
		f.lit=true
		for (let j=0; j < ids.length; j++) s.pl[ids[j]].stats.relays+=1
		rulSfx(s,a,'power')
	}
}

// Plus aucune caisse, une fois : l'échéance des pierres revient à s.n + 10 si c'est plus tôt (C1-063, C1-065), avec
// zoom du compteur (C1-064) ; au Plateau, si le terrain avait des caisses.
function rulCratesGone(s,a) {
	if (s.lastCrate || s.crates0 === 0 || s.grid.includes(CELL_CRATE)) return
	s.lastCrate=true
	if (s.v !== 'plateau') return
	// NOTE 2026-11 : le MATLAB testait en tête du tour suivant, après nTour + 1 (C1-063) : l'échéance part de s.n + 1,
	// sinon la première pierre tombait un tour plus tôt que dans l'original.
	const due=s.n + 1 + STONE_LAST_CRATE
	if (due < s.deadline) {
		s.deadline=due
		rulFx(s,'zoom',0,0,ZOOM_SECONDS)
		// NOTE 2026-12 (2.12.1) : seul le compteur grossissait ; la salle ignorait pourquoi les pierres approchaient.
		metQueue(s,'PLUS DE CAISSE',rulFxColor('stone'))
	}
}

// Joueur touché par un pétard de `by` (-1 sans poseur) : -1 vie (C2-079), +5 au poseur si c'est un autre (§4.5) ;
// 2 s intouchable en temps réel (E8), jamais au Plateau (MATLAB). Rend true si le coup porte. `why` : [cause, à
// blâmer] (rulCause), sinon lu sur la flamme (idée 44).
function rulHit(s,a,id,by,why) {
	const p=s.pl[id]
	if (!rulOn(p) || p.inv > 0) return false
	if (!why) {
		const at=terIdx(s,p.c,p.r)
		const au=isArr(s.chainBy) && s.chainBy[at] >= 0 ? s.chainBy[at] : by
		why=by < 0 && rulFlameAt(s,p.c,p.r) < 0 ? ['monstre',NO_OWNER] : rulCause({ owner: by,chainBy: au,drop: NO_OWNER },id)
	}
	// Camps (Q2) : feu ami toujours actif, sans point ; plaque FEU AMI (effet 'ami', p = l'auteur).
	const byMate=rulMate(s,by,id),mate=byMate || rulMate(s,why[1],id)
	if (mate) rulFx(s,'ami',p.c,p.r,1.2,byMate ? by : why[1])
	if (by === id && s.help) rulHelp(s,a,id,RUL_TIP_SELF)
	// La Bannière tombe sur la case du porteur touché, ramassable 1 s après (idée 17) ; B.last : il ne la reprend pas
	// intouchable (rulArcTick), sinon être touché ne coûtait qu'une seconde de port.
	const B=s.banner
	if (B && B.by === id) { B.by=NO_OWNER; B.last=id; B.c=p.c; B.r=p.r; B.t=rulSteps(RUL_FLAG_DROP_SECONDS) }
	// Feu nourri : aucune vie perdue, étincelle à l'auteur (why[1]), retour au départ ; jamais « on lâche la moitié ».
	const feu=rulRule(s) === 'feu',au=feu ? why[1] : by
	if (!feu) p.lives-=1
	p.stats.taken+=1
	if (au === id) p.stats.self+=1
	else if (au >= 0 && s.pl[au] && !mate) {
		s.pl[au].stats.hits+=1
		a.addScore(au,PTS_LIFE)
		if (feu && isArr(s.sparks)) { s.sparks[au]+=1; rulFx(s,'etincelle',p.c,p.r,0.8,au) }
	}
	rulBlame(s,id,why[0],why[1],!feu && p.lives <= 0)
	if (!feu) rulShock(s,a,id,mate)
	if (s.v !== 'plateau') p.inv=rulSteps(INVULN_RT)
	rulFx(s,'spark',p.c,p.r,SPARK_SECONDS,id)
	if (feu) {
		const home=s.spawns[rulSeatOf(s,id) % s.spawns.length]
		p.c=p.x=home[0]
		p.r=p.y=home[1]
		if (s.arc && s.arc.m && s.arc.m[id]) { s.arc.m[id].v=0; s.arc.m[id].portal=-1 }
	}
	rulSfx(s,a,'hit')
	a.rumble(id,200)
	// La série des techniques retombe à 0 quand on est touché (A10, H6).
	if (isArr(s.techRun)) s.techRun[id]=0
	// outBy : qui a pris la dernière vie (-1 sans poseur, ou soi), pour VENGEANCE et le crâne du panneau (A7).
	if (!feu && p.lives <= 0) { p.outBy=by; rulEliminate(s,a,id) }
	return true
}

// ===== Moments de soirée (lot 1, idées 44, 58) : statut seul, aucun point ni aucune règle de jeu ne change =====
const RUL_FROLE_SECONDS=1

// Cause d'un coup du pétard g sur id : [cause, pid à blâmer]. Une chaîne lancée par un autre que le poseur se blâme
// sur son auteur (« CHAINE de Lou ») ; une dalle-canon, sur son marcheur.
function rulCause(g,id) {
	if (g.chainBy >= 0 && g.chainBy !== g.owner) return ['chaine',g.chainBy]
	if (g.owner < 0) return [g.camp ? 'campe' : 'piege',g.drop >= 0 ? g.drop : NO_OWNER]
	return [g.owner === id ? 'soi' : 'souffle',g.owner]
}

// Bête noire de x : qui lui a pris le plus de vies du match, 2 au moins, sans égalité ; -1 sinon.
function rulBeast(s,x) {
	const N=s.pl.length,T=s.touch
	if (!isArr(T) || T.length !== N * N) return -1
	let best=-1,most=1,tie=false
	for (let y=0; y < N; y++) {
		const v=y === x ? 0 : T[y * N + x]
		if (v > most) { best=y; most=v; tie=false } else if (v === most && best >= 0) tie=true
	}
	return tie ? -1 : best
}

// Vie perdue (idée 44) : s.blameLast neuf (cause et gel : rulShock), journal du match « qui a touché qui »
// (s.touch), VENDETTA, défi d'honneur (s.honor), revenants qui touchent (stats.haunt).
function rulBlame(s,qui,cause,par,dead) {
	const p=s.pl[qui]
	// k compte le match : s.blameLast repart de null à chaque manche, et la méta dit chaque k neuf une fois.
	const k=s.blameN=(s.blameN || 0) + 1
	s.blameLast={ qui: qui,cause: cause,par: par,c: p.c,r: p.r,k: k,dead: dead }
	s.calmAt=s.n
	const q=par >= 0 && par !== qui ? s.pl[par] : null
	if (!q) return
	if (q.ghost) q.stats.haunt=(q.stats.haunt || 0) + 1
	// Un coup ami (coop ou même camp) n'entre pas au journal : ni vendetta ni défi d'honneur.
	if (rulCoop(s) || rulMate(s,par,qui)) return
	const N=s.pl.length
	rulSized(s,'touch',N * N,0)
	if (rulBeast(s,par) === qui) s.vendettaLast={ by: par,on: qui,k: k }
	s.touch[par * N + qui]+=1
	s.vendetta=[]
	for (let x=0; x < N; x++) {
		const y=rulBeast(s,x)
		if (y >= 0) s.vendetta.push({ by: x,on: y })
	}
	const h=s.honor
	if (h && h.win < 0 && ((h.x === par && h.y === qui) || (h.y === par && h.x === qui))) h.win=par
}

// Q1-12 (idée 44, par le SDK) : la télé dit « LOU > SAM », le téléphone de la victime le détail ; le gel ne prend que
// victime et auteur, tout l'écran à la dernière élimination d'un versus. NOTE 2026-12 : remplace le gel du jeu
// (s.gel de 90-jeu, 0,45 s), qui figeait les autres en plein geste.
const RUL_CAUSE_TEXT={ souffle: 'SOUFFLE DE PETARD',chaine: 'CHAINE DE PETARDS',soi: 'SON PROPRE PETARD',
	campe: 'A TROP CAMPE',piege: 'PIEGE DU TERRAIN',pierre: 'PIERRE TOMBEE',monstre: 'MONSTRE' }
const RUL_STOP_HIT=4,RUL_STOP_LAST=6,RUL_STOP_BUDGET=12,RUL_STOP_WINDOW=60
function rulShock(s,a,id,mate) {
	const b=s.blameLast
	if (!b || b.qui !== id || b.said) return
	b.said=true
	const by=b.par >= 0 && b.par !== id && a.players[b.par] ? b.par : NO_OWNER
	const key=b.par === id && b.cause === 'chaine' ? 'soi' : b.cause
	const text=mate ? 'FEU AMI' : key === 'piege' && by >= 0 ? 'DALLE CANON' : RUL_CAUSE_TEXT[key] || 'TOUCHE'
	if (typeof a.cause === 'function') a.cause(id,text,by >= 0 ? by : null)
	if (s.v === 'plateau' || s.phase !== PH_PLAY || (s.arc && s.arc.slow && s.arc.slow.t > 0)) return
	const rest=rulAlive(s).filter((x)=>x !== id && s.pl[x].lives > 0)
	if (b.dead && !rulCoop(s) && rest.every((x)=>x === rest[0] || rulMate(s,x,rest[0]))) return rulStop(s,a,RUL_STOP_LAST)
	rulStop(s,a,RUL_STOP_HIT,by >= 0 && rulOn(s.pl[by]) ? [id,by] : [id])
}

// Gel tenu dans le budget du noyau (HITSTOP : 12 pas figés sur 60) : au-delà, faute F13.
function rulStop(s,a,steps,who) {
	if (typeof a.hitstop !== 'function') return
	const log=(isArr(s.stopLog) ? s.stopLog : []).filter((e)=>e[0] > a.frame - RUL_STOP_WINDOW)
	const n=mMin(steps,log.reduce((m,e)=>m - e[1],RUL_STOP_BUDGET))
	s.stopLog=log
	if (n < 1) return
	log.push([a.frame,n])
	if (who) a.hitstop(n,who)
	else a.hitstop(n)
}

// Q2-19 : le noyau cumule les traumatismes, amplitude trauma² × 4 px ; s.shakeT l'estime (−0,5 par seconde) pour
// tenir 3 px, avec une marge pour un gel d'écran qui suspend la décroissance.
const RUL_SHAKE_MAX=0.8,RUL_SHAKE_DECAY=0.5
function rulShake(s,a,trauma) {
	const was=typeof s.shakeT === 'number' ? mMax(0,s.shakeT - RUL_SHAKE_DECAY * (a.frame - s.shakeAt) / FPS) : 0
	const add=mMin(trauma,RUL_SHAKE_MAX - was)
	if (add <= 0.01) return
	s.shakeT=was + add
	s.shakeAt=a.frame
	a.shake(add)
}

// Q2-16 : Pose assistée (a.players[id].assist, posé par le SDK), en temps réel : au Plateau, l'abri se calcule tour
// à tour et l'aide n'y coûterait que sa portée.
const RUL_ASSIST_RANGE=3
function rulAssisted(s,a,id) {
	const w=s.v !== 'plateau' && id >= 0 ? a.players[id] : null
	return !!w && isArr(w.assist) && w.assist.includes('pose')
}

// Défi d'honneur de la manche : la paire à la plus forte rivalité du match (2 coups entre eux au moins), la première
// à égalité ; null sans historique et en coop.
function rulHonor(s) {
	const N=s.pl.length,T=s.touch
	s.honor=null
	if (rulCoop(s) || !isArr(T) || T.length !== N * N) return
	let most=1
	for (let x=0; x < N; x++) {
		for (let y=x + 1; y < N; y++) {
			const v=T[x * N + y] + T[y * N + x]
			if (v > most) { most=v; s.honor={ x: x,y: y,win: NO_OWNER } }
		}
	}
}

// FRÔLÉ ! (idée 58), en temps réel : le souffle d'un autre s'arrête, portée épuisée, à côté d'un joueur que rien ne
// touche. Au Plateau, se mettre hors de portée se calcule : pas une esquive.
function rulFrole(s,going,hit,near) {
	if (s.v === 'plateau') return
	if (!isArr(s.frole)) s.frole=[]
	for (let j=0; j < near.length; j++) {
		const i=near[j][0],by=going[near[j][1]].owner
		if (hit.who[i] !== null) continue
		const c=i % s.cols,r=(i - c) / s.cols
		for (let id=0; id < s.pl.length; id++) {
			const p=s.pl[id]
			if (id === by || !rulOn(p) || p.inv > 0 || p.c !== c || p.r !== r) continue
			if (s.frole.some((f)=>f.id === id && f.w === s.wave)) continue
			s.frole=s.frole.filter((f)=>f.id !== id)
			s.frole.push({ id: id,by: by,t: rulSteps(RUL_FROLE_SECONDS),w: s.wave })
			p.stats.frole=(p.stats.frole || 0) + 1
		}
	}
}

// Élimination (suie, K2) : rang `out` (1 = premier sorti), partagé au même instant (s.plaTick au Plateau, s.n en
// temps réel), ex aequo comme le MATLAB (C3-071), pierre comprise (Z3-03).
function rulEliminate(s,a,id) {
	const p=s.pl[id]
	if (!p || !p.alive) return
	// Y5 : toute élimination a sa cause : celle du coup (rulShock), sinon le retrait des robots du Plateau.
	const b=s.blameLast
	if (b && b.qui === id && b.dead) rulShock(s,a,id,false)
	else if (typeof a.cause === 'function') a.cause(id,'SE RETIRE')
	p.alive=false
	p.lives=0
	p.inv=0
	const last=s.order.length > 0 ? s.pl[s.order[s.order.length - 1]] : null
	const key=s.v === 'plateau' ? (s.plaTick || 0) : s.n
	p.outKey=key
	p.out=last && last.outKey === key ? last.out : (last ? last.out + 1 : 1)
	s.order.push(id)
	rulFx(s,'soot',p.c,p.r,SOOT_SECONDS,id)
	// Q2-4 : ses bonus reviennent au pas suivant (rulTick), après les flammes de la vague.
	if (s.v === 'arcade') { if (!isArr(s.giveBack)) s.giveBack=[]; s.giveBack.push(id) }
	// Relève (idée 33) : en coop, la marque du revenant reste là où il est tombé.
	if (rulCoop(s) && !(isArr(s.reviveUsed) && s.reviveUsed[id])) {
		s.revive=(isArr(s.revive) ? s.revive : []).filter((m)=>m.id !== id)
		s.revive.push({ id: id,by: NO_OWNER,k: 0,n: 0,c: p.c,r: p.r })
	}
	// NOTE 2026-11 (v1.8, sons en fichiers) : elimine, plus lose (H3), devenu le tuba de défaite de 3,7 s de fin de
	// partie (H5), trop long pour chaque sortie.
	rulSfx(s,a,'elimine')
}

// Fiche d'un pétardier réduite à ce qu'un objet change : rulPick compare avant et après (a-t-il servi ?).
function rulStatKey(p) {
	return [p.cap,p.range,p.moves,p.fuse,p.lives,p.push,p.speed,p.wild].join(',')
}

// Plafond de portée (rulApply, rulMalusTick) : Équilibrés au Plateau, Pose assistée ou temps réel.
function rulRangeCap(s,a,p) {
	return s.v === 'plateau' ? RUL_CAP_RANGE : rulAssisted(s,a,s.pl.indexOf(p)) ? RUL_ASSIST_RANGE : MAX_RANGE_RT
}

// Effet d'un objet dans l'unité du mode : tours et pas par tour au Plateau (C2-022 à C2-034), pas de 1/60 s et cases
// par seconde en temps réel (§4.2). Équilibrés : plafonds RUL_CAP_* (en temps réel, pétards et poussée), mèche du
// Plateau de RUL_FUSE_MIN_TURNS à RUL_FUSE_MAX_TURNS tours ; Classiques : Plateau sans plafond, comme le MATLAB.
function rulApply(s,a,p,it) {
	const pl=s.v === 'plateau',fair=rulBalanced(a)
	const step=pl ? 1 : rulSteps(FUSE_STEP_RT)
	if (it === IT_BOMB) { if (!fair || p.cap < (pl ? RUL_CAP_BOMBS : RUL_CAP_BOMBS_RT)) { p.cap+=1; p.stock+=1 } }
	else if (it === IT_RANGE) p.range=pl && !fair ? p.range + 1 : mMin(rulRangeCap(s,a,p),p.range + 1)
	else if (it === IT_MOVE && !pl) p.speed=mMin(SPEED_MAX,p.speed + SPEED_STEP)
	else if (it === IT_MOVE) { if (!fair || p.moves < RUL_CAP_MOVES) { p.moves+=1; p.movesLeft+=1 } }
	else if (it === IT_SHORT) p.fuse=mMax(pl ? (fair ? mMin(p.fuse,RUL_FUSE_MIN_TURNS) : 0) : rulSteps(FUSE_MIN_RT),p.fuse - step)
	else if (it === IT_LIFE) p.lives=pl && !fair ? p.lives + 1 : mMin(MAX_LIVES_RT,p.lives + 1)
	// NOTE 2026-11 : à capacité 1, le MATLAB rendait un pétard (C2-027) ; ici elle s'arrête à 1 sans cadeau, et un
	// stock sous 0 se rattrape quand les pétards posés explosent.
	else if (it === IT_BOMB_DOWN) { if (p.cap > 1) { p.cap-=1; p.stock-=1 } }
	else if (it === IT_RANGE_DOWN) p.range=mMax(1,p.range - 1)
	else if (it === IT_MOVE_DOWN && !pl) p.speed=mMax(SPEED_MIN,p.speed - SPEED_STEP)
	// NOTE 2026-11 : même correction pour les pas (C2-029) : jamais de pas regagné par un malus.
	else if (it === IT_MOVE_DOWN) { if (p.moves > 1) { p.moves-=1; p.movesLeft=mMax(0,p.movesLeft - 1) } }
	else if (it === IT_LONG && !pl) p.fuse=mMin(rulSteps(FUSE_MAX_RT),p.fuse + step)
	else if (it === IT_LONG) p.fuse=fair ? mMin(mMax(p.fuse,RUL_FUSE_MAX_TURNS),p.fuse + 1) : p.fuse + 1
	else if (it === IT_LIFE_DOWN && pl) p.wild=RUL_FOLLE_TURNS[s.n % RUL_FOLLE_TURNS.length]
	else if (it === IT_LIFE_DOWN) p.wild=rulSteps(RUL_FOLLE_RT[0] + a.rand() * (RUL_FOLLE_RT[1] - RUL_FOLLE_RT[0]))
	else if (it === IT_DEATH && rulCoop(s)) rulHurryStones(s,a,pl ? DEATH_TURNS : rulSteps(DEATH_SECONDS_RT))
	else if (it === IT_DEATH) rulDecree(s,a,s.pl.indexOf(p))
	else if (it === IT_PUSH) p.push=fair ? mMin(RUL_CAP_PUSH,p.push + 1) : p.push + 1
	else if (it === IT_JEWEL) a.addScore(s.pl.indexOf(p),RUL_JEWEL_PTS)
}

// Nom de palette du jeu vers une couleur qu'un effet du SDK accepte (voir FX_HEX).
function rulFxColor(name) {
	return FX_HEX[name] || name
}

// Nom ou message d'un objet dans l'unité du mode : la seconde forme, s'il y en a, est celle du Plateau.
function rulItemText(s,it,key) {
	const info=RUL_ITEMS[it]
	if (!info) return ''
	const list=info[key]
	return s.v === 'plateau' && list.length > 1 ? list[1] : list[0]
}

// Ramassage (C2-021) : l'objet prend effet et disparaît, aussi en glissade ; rend son numéro (0 si rien). NOTE 2026-12
// (décision 9) : l'icône vole au panneau, le téléphone explique chaque sorte une fois (s.itSeen) ; en coop, un bonus
// inutile devient une pièce.
function rulPick(s,a,id) {
	const p=s.pl[id]
	if (!rulOn(p) || !terIn(s,p.c,p.r)) return IT_NONE
	const i=terIdx(s,p.c,p.r)
	// Appelé à chaque case franchie : c'est là qu'un sol se rencontre et qu'un pas compte (Q2-14).
	rulMeet(s,a,id,i)
	const it=s.items[i]
	if (it === IT_NONE || (isArr(s.itemWait) && s.itemWait[i] > 0)) return IT_NONE
	s.items[i]=IT_NONE
	const was=rulStatKey(p)
	const w0=Object.assign({},p)
	if (it === IT_CHEST && s.chest) {
		s.chest.it.forEach((x)=>rulGive(s,a,id,x))
		p.stats.chest=(p.stats.chest || 0) + 1
	} else rulApply(s,a,p,it)
	const idle=it !== IT_DEATH && it !== IT_JEWEL && it !== IT_CHEST && rulStatKey(p) === was
	rulMalusNote(s,p,it,w0)
	if (!idle && !ITEM_BAD[it] && it !== IT_DEATH && it !== IT_LIFE && it < IT_JEWEL && isArr(p.got) && p.got.length < RUL_GOT_MAX) p.got.push(it)
	if (it === IT_JEWEL) p.stats.jewel=(p.stats.jewel || 0) + 1
	p.stats.picks+=1
	if (ITEM_BAD[it]) p.stats.bad+=1
	const info=RUL_ITEMS[it]
	if (!info) return it
	if (idle && !ITEM_BAD[it] && rulCoop(s) && s.adv) { advDropCoin(s,p.c,p.r,1); return it }
	rulFly(s,p,id,it,idle)
	rulSfx(s,a,info.fam)
	rulSized(s,'itSeen',a.players.length,0)
	if (!(s.itSeen[id] & (1 << it))) {
		s.itSeen[id]|=1 << it
		if (a.players[id]) a.tell(a.players[id],rulItemText(s,it,'tell'))
	}
	if (it === IT_DEATH && rulCoop(s)) metQueue(s,'PIERRES -' + (s.v === 'plateau' ? DEATH_TURNS + ' T' : DEATH_SECONDS_RT + ' S'),rulFxColor('stone'))
	if (it === IT_DEATH && rulBalanced(a)) rulSpendSort(s)
	rulBrelan(s,a,id,it < IT_JEWEL ? info.fam : '')
	return it
}

// Équilibrés : un sort par manche. NOTE 2026-12 : rulDeal le pose sur un lot, que terFillLoot recopie sur l'orbite
// (même chance pour chacun) ; sans ce retrait, jusqu'à 8 « PIERRES PLUS TÔT » par manche. Le premier ramassé retire les autres.
function rulSpendSort(s) {
	for (let i=0; i < s.items.length; i++) {
		if (s.items[i] === IT_DEATH) s.items[i]=IT_NONE
		if (isArr(s.loot) && s.loot[i] === IT_DEATH) s.loot[i]=LOOT_NONE
	}
}

// MORT SUBITE (objet 11) : l'échéance avance pour tous, au plus tôt maintenant ; échue, elle ne bouge plus (C2-032,
// C2-104), mais le compteur fait son zoom, comme le MATLAB.
function rulHurryStones(s,a,amount) {
	if (s.deadline > s.n) s.deadline=mMax(s.n,s.deadline - amount)
	rulFx(s,'zoom',0,0,ZOOM_SECONDS)
	rulShake(s,a,0.5)
}

// Dalle piégée (C2-046), à l'arrivée : un pétard sans poseur. Plateau : sur une case libre tirée (rend le pétard ou
// null). Temps réel (dalle-canon, A12) : case opposée par le centre, ou la libre la plus proche, visée
// DROP_WARN_SECONDS avant (s.drops). NOTE 2026-11 : la cible s'apprend et se voit (E10).
function rulDrop(s,a,c,r) {
	const walker=terPlayerAt(s,c,r)
	const fuse=walker >= 0 ? s.pl[walker].fuse : s.v === 'plateau' ? START_FUSE_TURNS : rulSteps(FUSE_RT)
	if (s.v !== 'plateau') {
		if (!isArr(s.drops)) s.drops=[]
		// NOTE 2026-12 (banc B13, Damier à 2) : la cible ignore les joueurs. Deux marcheurs au même pas se visaient : le
		// premier voyait la case de l'autre vide, le second prise, et tirait à côté ; l'id 0 perdait 8 duels sur 10. Cible
		// prise : tirage entre les plus proches (l'ordre de DIRS penchait).
		const at=terNearestEmpty(s,s.cols - 1 - c,s.rows - 1 - r,a,true)
		if (at < 0 || s.drops.length >= MAX_DROPS) return null
		s.drops.push({ i: at,t: rulSteps(DROP_WARN_SECONDS),fuse: fuse,by: walker })
		rulSfx(s,a,'blip')
		return null
	}
	const free=[]
	for (let rr=0; rr < s.rows; rr++) {
		for (let cc=0; cc < s.cols; cc++) if (terEmpty(s,cc,rr)) free.push([cc,rr])
	}
	if (free.length === 0 || s.bombs.length >= MAX_BOMBS) return null
	const spot=free[a.randInt(0,free.length - 1)]
	const b=rulFall(s,spot[0],spot[1],fuse,NO_OWNER,NO_OWNER)
	rulSfx(s,a,'jump')
	return b
}

// Pétard sans poseur tombé en (c, r) (dalle, dalle-canon, DECRET) : pass, qui peut en sortir ; by, crédité (CANON).
function rulFall(s,c,r,fuse,pass,by) {
	const b=rulNewBomb(s,c,r,NO_OWNER,1,fuse)
	b.pass=pass
	b.drop=by
	rulFx(s,'drop',c,r,DROP_SECONDS)
	return b
}

// Chutes de dalle-canon en attente (A12), à chaque pas du temps réel : le pétard tombe sur sa cible à t = 0, b.drop
// (le marcheur) pour CANON. Une cible prise entre-temps (pilier, caisse, pierre, pétard) annule la chute, jamais
// déplacée. Un joueur sur la cible peut en sortir (pass).
function rulDropTick(s,a) {
	if (!isArr(s.drops) || s.drops.length === 0) return
	const keep=[]
	for (let k=0; k < s.drops.length; k++) {
		const d=s.drops[k]
		d.t-=1
		if (d.t > 0) { keep.push(d); continue }
		const c=d.i % s.cols,r=(d.i - c) / s.cols
		if (s.grid[d.i] !== CELL_FLOOR || rulBombAt(s,c,r) >= 0 || s.bombs.length >= MAX_BOMBS) continue
		s.items[d.i]=IT_NONE
		rulFall(s,c,r,d.fuse,terPlayerAt(s,c,r),d.by).camp=d.camp === true
		rulSfx(s,a,'jump')
	}
	s.drops=keep
}

// k-ième case de la spirale du premier front, du bord au centre, ou -1 (rulStoneCell, A2). Ordre du MATLAB (C3-016
// à C3-018) : bas vers la droite, droite en montant, haut vers la gauche, gauche en descendant, anneau suivant.
// NOTE 2026-11 : le MATLAB laissait 8, 16, 24 tours sans pierre entre anneaux intérieurs (C3-025, Z3-01) ; ici, non.
function rulSpiralCell(s,k) {
	let rest=k
	for (let p=0; p * 2 < mMin(s.cols,s.rows); p++) {
		const w=s.cols - 2 * p,h=s.rows - 2 * p
		if (w === 1 || h === 1) {
			if (rest >= w * h) return -1
			return h === 1 ? terIdx(s,p + rest,p) : terIdx(s,p,s.rows - 1 - p - rest)
		}
		const size=2 * (w - 1) + 2 * (h - 1)
		if (rest >= size) { rest-=size; continue }
		const bottom=s.rows - 1 - p,right=s.cols - 1 - p
		if (rest < w - 1) return terIdx(s,p + rest,bottom)
		rest-=w - 1
		if (rest < h - 1) return terIdx(s,right,bottom - rest)
		rest-=h - 1
		if (rest < w - 1) return terIdx(s,right - rest,p)
		rest-=w - 1
		return terIdx(s,p,p + rest)
	}
	return -1
}

// j-ième pierre (A2) : un front par image de la cour (terOrbit), la case k de la spirale puis ses images ; -1 au-delà.
// NOTE 2026-11 (B3) : un front (MATLAB) ou deux en demi-tour fermaient certains départs bien avant d'autres ; quatre
// en miroir (huit à 8 sur le carré) les touchent au même tour. Deux fronts à 2 et en coop.
function rulStoneCell(s,j) {
	const n=s.v === 'plateau' || s.v === 'arcade' ? s.spawns.length : 2
	const g=n === 2 ? 2 : n === 8 && s.cols === s.rows ? 8 : 4
	const i=rulSpiralCell(s,mFloor(j / g))
	if (i < 0) return -1
	if (g === 2) return j % 2 === 0 ? i : s.cols * s.rows - 1 - i
	const t=j % g
	const c0=i % s.cols,r0=(i - c0) / s.cols
	const c=t > 3 ? r0 : c0,r=t > 3 ? c0 : r0
	return terIdx(s,t % 2 ? s.cols - 1 - c : c,t % 4 > 1 ? s.rows - 1 - r : r)
}

// NOTE 2026-11 (bug-porte-puits) : au Puits, la sortie est au bord, où commence la spirale. Une pierre attend tant
// qu'elle tomberait sur la sortie ou une fusée éteinte, ou couperait de la sortie une case reliée : l'étage se ferme
// vers la porte, toujours joignable. Caisses et pétards passables, lu sur la grille (ombres exactes). Cases reliées à
// la sortie (1), hors piliers, pierres, cases promises (gone) et `cut`.
function rulExitReach(s,gone,cut) {
	const seen=new Array(s.grid.length).fill(0)
	const open=(j)=>j !== cut && s.grid[j] !== CELL_PILLAR && s.grid[j] !== CELL_STONE && !gone.includes(j)
	if (s.exit < 0 || !open(s.exit)) return seen
	const q=[s.exit]
	seen[s.exit]=1
	for (let h=0; h < q.length; h++) {
		const c=q[h] % s.cols,r=(q[h] - c) / s.cols
		for (let d=0; d < DIRS.length; d++) {
			const nc=c + DIRS[d][0],nr=r + DIRS[d][1],j=terIdx(s,nc,nr)
			if (terIn(s,nc,nr) && !seen[j] && open(j)) { seen[j]=1; q.push(j) }
		}
	}
	return seen
}

// Vrai si une pierre du Puits doit épargner la case i pour l'instant ; `before` : rulExitReach(s, gone, -1).
function rulStoneHold(s,i,gone,before) {
	if (s.v !== 'puits' || !s.pit || s.exit < 0) return false
	if (i === s.exit || s.pit.relays.some((f)=>f.i === i && !f.lit)) return true
	if (!before[i]) return false
	const after=rulExitReach(s,gone,i)
	let lost=0
	for (let j=0; j < before.length; j++) lost+=before[j] - after[j]
	return lost > 1
}

// Prochaine case des pierres sur la spirale, cases promises (gone) sautées, garde du Puits comprise ; -1 sinon (au
// Puits, restent alors la porte et ce qui la relie aux fusées éteintes).
function rulStonePick(s,gone) {
	const total=s.cols * s.rows
	const before=s.v === 'puits' ? rulExitReach(s,gone,-1) : null
	for (let j=s.spiral,guard=0; guard < total * 8; j++,guard++) {
		const i=rulStoneCell(s,j)
		if (i < 0) return -1
		if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE || gone.includes(i)) continue
		if (before && rulStoneHold(s,i,gone,before)) continue
		return i
	}
	return -1
}

// k-ième case à venir des pierres (0 = la prochaine), piliers, pierres et doublons sautés, s.spiral intact : seule
// suite que lisent rulStone, ombres, robots et fin de manche. Rend -1 au-delà.
function rulStoneNext(s,k) {
	const gone=[]
	for (let n=0; n <= k; n++) {
		const i=rulStonePick(s,gone)
		if (i < 0 || n === k) return i
		gone.push(i)
	}
	return -1
}

// Une pierre tombe sur la case de tête de la spirale, et sur elle seule. Rend true si une pierre est tombée.
function rulStone(s,a) {
	const guard=s.cols * s.rows * 8
	if (s.v === 'puits') {
		const i=rulStonePick(s,[])
		if (i < 0) return false
		rulStoneAt(s,a,i)
		for (let g=0; g < guard; g++) {
			const j=rulStoneCell(s,s.spiral)
			if (j < 0 || (s.grid[j] !== CELL_PILLAR && s.grid[j] !== CELL_STONE)) break
			s.spiral+=1
		}
		return true
	}
	for (let g=0; g < guard; g++) {
		const i=rulStoneCell(s,s.spiral++)
		if (i < 0) return false
		if (rulStoneAt(s,a,i)) return true
	}
	return false
}

// Pierre sur la case i, de la spirale ou non (EBOULEMENT, pierres folles du Puits, A15) : elle écrase le joueur
// (toutes ses vies, C3-022), caisse et butin, objet (C3-029 corrigé) et pétard, perdu pour le poseur (C3-028,
// fidèle). Rend false sur un pilier ou une pierre.
function rulStoneAt(s,a,i) {
	if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) return false
	const c=i % s.cols,r=(i - c) / s.cols
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (!rulOn(p) || p.c !== c || p.r !== r) continue
		p.outBy=NO_OWNER
		rulTechCrush(s,a,id)
		rulBlame(s,id,'pierre',NO_OWNER,true)
		rulEliminate(s,a,id)
	}
	const bi=rulBombAt(s,c,r)
	if (bi >= 0) s.bombs.splice(bi,1)
	s.items[i]=IT_NONE
	if (isArr(s.loot)) s.loot[i]=LOOT_NONE
	s.grid[i]=CELL_STONE
	// NOTE 2026-12 (relecture 2.11) : la Bannière, portée ou posée sous la pierre, y restait enterrée (chaque mort
	// subite finit au centre). Elle glisse à la case libre la plus proche, tirée par a à distance égale (équité),
	// ramassable après le délai d'une Bannière lâchée.
	const B=s.banner
	const held=B && B.by >= 0 && s.pl[B.by] && s.pl[B.by].c === c && s.pl[B.by].r === r
	if (B && (held || (B.by < 0 && B.c === c && B.r === r))) {
		const to=terNearestEmpty(s,c,r,a,true)
		if (held) B.last=B.by
		B.by=NO_OWNER
		if (to >= 0) { B.c=to % s.cols; B.r=(to - B.c) / s.cols }
		B.t=rulSteps(RUL_FLAG_DROP_SECONDS)
	}
	rulFx(s,'stone',c,r,STONE_FALL_SECONDS)
	// Idée 47 : en temps réel, une pierre toutes les 0,35 s ; une secousse par pierre ferait trembler toute la fin.
	if (s.v === 'plateau') rulShake(s,a,0.35)
	return true
}

// Cases ombrées (A1) : [{ i, t }], les STONE_WARN prochaines pierres au plus, t le délai. Plateau : t tours (1 = fin
// du tour), ombre dès t = 3. Temps réel : t pas, une pierre par RT_STONE_SECONDS plus le pas de chute, décompté en
// mort subite par stoneT de s.arc (s.pit au Puits), ombre dès 3 intervalles. Écran et robots ne voient que cela (N9).
function rulStoneWarned(s) {
	const out=[]
	if (!(s.deadline > 0 && s.deadline < NO_DEADLINE) || !s.grid) return out
	const turns=s.v === 'plateau'
	// NOTE 2026-12 (idée 25) : en Arcade, la spirale accélère au fil des chutes (arcStoneEvery, 40-arcade).
	const fast=s.v === 'arcade' && typeof arcStoneEvery === 'function'
	const every=turns ? 1 : (fast ? arcStoneEvery(s) : rulSteps(RT_STONE_SECONDS)) + 1
	const run=s.v === 'arcade' ? s.arc : s.v === 'puits' ? s.pit : null
	const sudden=!turns && !!run && run.sudden === true
	const head=turns ? mMax(1,s.deadline - s.n + 1) : sudden ? mMax(0,run.stoneT) + 1 : mMax(0,s.deadline - s.n)
	for (let k=0; k < STONE_WARN; k++) {
		const t=head + k * every
		if (t > STONE_WARN * every) break
		const i=rulStoneNext(s,k)
		if (i < 0) break
		out.push({ i: i,t: t })
	}
	// NOTE 2026-11 : les pierres folles du Puits (A15) s'ombrent comme la spirale, et les robots les lisent par là.
	const W=s.v === 'puits' && s.adv ? s.adv.warn : []
	for (let k=0; k < W.length; k++) if (W[k].k === WARN_STONE) out.push({ i: W[k].i,t: W[k].t })
	return out
}

// Échéance des pierres (§4.4). Plateau : formule du MATLAB, arrondie (C1-051, C1-053, Z3-16 : 45,6 n'aurait jamais
// fait tomber de pierre) ; temps réel : 60 % de la manche ; Aventure : aucune. « Fin de manche » (idée 40) la
// multiplie ; la mort subite garde 5 s au moins. Feu nourri n'élimine pas : aucune pierre. Revanche : RUL_REV_SUDDEN.
function rulDeadline(s,a) {
	const f=(s.v === 'plateau' || s.v === 'arcade') && a.opt && FIN_FACTOR[a.opt.fin] ? FIN_FACTOR[a.opt.fin] : 1
	if (s.v === 'plateau') {
		const base=mFloor(Math.pow(s.crates0,STONE_POW)) + mCeil(s.cols * s.rows / STONE_AREA_DIV) + STONE_BASE
		return mRound(base * (s.terrain.pierce ? 1 : STONE_SLOW) * f)
	}
	if (s.v !== 'arcade' || rulRule(s) === 'feu') return NO_DEADLINE
	if (rulRev(s)) return rulSteps(RUL_REV_SUDDEN)
	return rulSteps(mMin(RT_ROUND_SECONDS * RT_SUDDEN_RATIO * f,RT_ROUND_SECONDS - 5))
}

// Fin de manche (§4.5) : l'ordre de survie fait foi (s.rank[id], ex aequo 1, 1, 3 ; Z3-05), une fois (s.ranked).
// NOTE 2026-11 : le podium du noyau trie au score ; une place vaut plus que tout score de jeu au Plateau
// (rulPlaceStep), +25 en Arcade. Feu nourri : étincelles, puis moins de touches (rulFeuPts) ; Bannière : port, survie.
function rulRankFinish(s,a) {
	if (s.ranked) return s.rank
	s.ranked=true
	const ids=s.pl.map((p,i)=>i)
	const pts=rulScorePts(s),feu=rulRule(s) === 'feu'
	const key=(id)=>{
		const p=s.pl[id]
		if (feu) return pts ? rulFeuPts(s,pts,id) : 0
		return (pts ? (pts[id] || 0) * 10000 : 0) + (rulOn(p) ? 1000 + p.lives : p.out)
	}
	ids.sort((x,y)=>key(y) - key(x) || x - y)
	s.rank=new Array(s.pl.length).fill(0)
	for (let k=0; k < ids.length; k++) {
		const same=k > 0 && key(ids[k]) === key(ids[k - 1])
		s.rank[ids[k]]=same ? s.rank[ids[k - 1]] : k + 1
	}
	const step=s.v === 'plateau' ? rulPlaceStep(s) : PTS_SURVIVE
	for (let id=0; id < s.pl.length; id++) {
		const behind=s.rank.filter((x)=>x > s.rank[id]).length
		if (behind > 0) a.addScore(id,step * behind)
	}
	return s.rank
}

// Valeur d'une place au Plateau : une puissance de 10 au-dessus du meilleur score de jeu possible (+1 la caisse, +5
// la vie ; vies du départ plus un +1 VIE par caisse). Le score se lit « places, puis points » : 3059, trois
// adversaires derrière soi et 59 points.
function rulPlaceStep(s) {
	const most=s.crates0 * PTS_CRATE + PTS_LIFE * (s.pl.length * MAX_LIVES_RT + s.crates0)
	let step=10
	for (let guard=0; guard < 12 && step <= most; guard++) step*=10
	return step
}

// Ce qui s'éteint à chaque pas, dans tout mode : flammes, effets, invulnérabilité du temps réel.
function rulTick(s,a) {
	s.flames=rulAge(s.flames)
	s.fx=rulAge(s.fx)
	for (let i=0; i < s.pl.length; i++) if (s.pl[i] && s.pl[i].inv > 0) s.pl[i].inv-=1
	if (isArr(s.frole)) s.frole=rulAge(s.frole)
	// Lot 2 : bonus rendus et malus échus (Q2-4), objet posé sous un joueur arrêté (Q2-5), astuce (Q2-14).
	if (isArr(s.giveBack) && s.giveBack.length > 0) {
		s.giveBack.forEach((id)=>rulGiveBack(s,a,id))
		s.giveBack=[]
	}
	const W=s.itemWait,landed=[]
	if (isArr(W)) for (let i=0; i < W.length; i++) if (W[i] > 0 && --W[i] === 0) landed.push(i)
	if (s.decree && s.decree.t > 0) s.decree.t-=1
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (!p) continue
		if (isArr(p.mal) && p.mal.length > 0) rulMalusTick(s,a,p)
		if (rulOn(p) && terIn(s,p.c,p.r) && landed.includes(terIdx(s,p.c,p.r))) rulPick(s,a,id)
	}
	rulHelpIdle(s,a)
}

// Horloges t d'une liste baissées d'un pas : rend la liste sans celles arrivées à 0.
function rulAge(list) {
	for (let i=0; i < list.length; i++) list[i].t-=1
	return list.some((f)=>f.t <= 0) ? list.filter((f)=>f.t > 0) : list
}

// Décisions 6 et 10, à chaque pas de manche : `secs`, compte à rebours de la mécanique au bandeau (a.clock, null pour
// le plafond) ; `hot`, tension de la musique (a.intensity, SPEC §16). NOTE 2026-12 : sans a.intensity, la tension ne
// partait qu'aux 10 dernières secondes des 30 min (audit son, §1).
const RUL_HOT=0.9,RUL_WARM=0.8,RUL_CALM=0.45
function rulPulse(s,a,secs,hot) {
	// a.clock est de la v1.9 : un noyau plus ancien (aperçus d'une copie figée) ne l'a pas.
	if (typeof a.clock === 'function') a.clock(typeof secs === 'number' && isFinite(secs) ? mMax(0,secs) : null)
	a.intensity(a.clamp(hot,0,1))
}

// NOTE 2026-12 (2.11.0, Q3-1) : au Puits, l'équipe ne perd que si tous tombent, et les tombés reviennent à l'étage
// suivant ; seul ou à deux, une chute finissait presque toujours la descente. NOTE 2026-12 (2.11.3, fidélité) : on
// part avec les vies choisies, jamais plus ; seul, chaque étage rend jusqu'à 1 + PIT_TEAM_LIVES vies sans dépasser le
// choix (advOpen) ; à deux, plus rien (recalé au banc avec PIT_TEAM_FUSE).
const PIT_TEAM_LIVES=[2,0,0,0,0,0,0,0]
function rulSoloLives(s,a) {
	return s.v === 'puits' ? PIT_TEAM_LIVES[a.clamp(a.players.length,1,PIT_TEAM_LIVES.length) - 1] : 0
}
// Vies choisies (option Vies), de 1 à MAX_LIVES_RT : celles du départ, et le plafond de toute recharge.
function rulLives(a) {
	return a.clamp(mRound(Number(a.opt.vies)) || 1,1,MAX_LIVES_RT)
}

// Case du réglage Départ (un `set` : a.opt.depart, tableau des cases choisies).
function rulDepart(a,k) {
	return isArr(a.opt.depart) && a.opt.depart.indexOf(k) >= 0
}

// Poussée au départ : aucune (demande du propriétaire, 2026-12-14), sauf « Poussée pour tous », dans les quatre modes
// (2.11.3 : la coop n'a plus la sienne d'office, le Plateau pousse par plaKick). Lue aussi par le panneau.
function rulPushStart(s,a) {
	return rulDepart(a,DEPART_PUSH) ? 1 : START_PUSH
}

// Fiche neuve d'un pétardier (C1-005, §4.2), dans les unités du mode ; ses statistiques nourrissent titres (§6) et
// gains (§7).
function rulPlayer(s,a,id,spawn) {
	const turns=s.v === 'plateau'
	// Idée 40 : Départ armé, pour tous, et Pas par tour au Plateau ; la Revanche éclair se joue armée, à 1 vie (idée 24).
	const rev=rulRev(s)
	const lives=rev ? 1 : rulLives(a)
	// Q2-16, Départ renforcé (cran du téléphone, a.players[id].boost) : bit 1, une vie ; bit 2, l'armement du Départ
	// armé. Une ressource, jamais la vitesse ; la Revanche éclair reste égale pour tous.
	const w=a.players[id]
	const boost=!rev && w && typeof w.boost === 'number' ? w.boost : 0
	const armed=rev || rulDepart(a,DEPART_ARMED) || (boost & 2) > 0
	const cap=armed ? DEPART_ARMED_CAP : START_CAP
	const moves=turns && typeof a.opt.pas === 'number' ? a.clamp(mRound(a.opt.pas),2,4) : START_MOVES
	return {
		c: spawn[0],r: spawn[1],x: spawn[0],y: spawn[1],dir: 2,alive: true,out: 0,outKey: -1,
		lives: boost & 1 ? mMin(MAX_LIVES_RT,lives + 1) : lives,
		cap: cap,stock: cap,range: armed ? DEPART_ARMED_RANGE : START_RANGE,moves: moves,movesLeft: 0,
		// Lot 2 : wild, mèche du prochain pétard (51) ; mal, malus qui finissent seuls (Q2-4) ; got, bonus que
		// l'éliminé d'Arcade rend ; brelan, série en cours (fam, n) et done (51).
		wild: 0,mal: [],got: [],brelan: { fam: '',n: 0,done: false },
		fuse: turns ? START_FUSE_TURNS : rulSteps(FUSE_RT),speed: SPEED_START,push: rulPushStart(s,a),
		inv: 0,ghost: false,back: false,anim: 0,outBy: NO_OWNER,
		// tech : réussites par technique (TECH_NAMES), style : leurs points ; relays : fusées allumées au Puits (A15).
		stats: { crates: 0,hits: 0,taken: 0,self: 0,picks: 0,bad: 0,chain: 0,kicked: 0,monsters: 0,
			tech: new Array(TECH_NAMES.length).fill(0),style: 0,relays: 0,wave: 0,
			// Statut de soirée (lot 1) : vies prises en revenant, FRÔLÉ, relèves faites en coop.
			haunt: 0,frole: 0,revives: 0,brelan: 0,jewel: 0,chest: 0 },
	}
}

// Départ d'une partie, d'une manche ou d'un niveau, grille faite (terBuild, terLoadMap) : pétardiers à leurs départs,
// plateau vidé, classement et horloge des pierres à zéro.
function rulStartRound(s,a) {
	// Q2-19 : une annonce restée en file ne déborde pas sur la manche suivante (arcRound remplit la sienne après).
	if (isArr(s.ann)) s.ann.length=0
	// drops : chutes de dalle-canon en attente (A12) ; techRun : série des techniques de la manche (A10).
	Object.assign(s,{ bombs: [],flames: [],fx: [],order: [],wave: 0,chain: null,ranked: false,rank: [],n: 0,
		spiral: 0,lastCrate: false,drops: [],techRun: new Array(a.players.length).fill(0),techSnd: -1,pl: [] })
	for (let id=0; id < a.players.length; id++) {
		s.pl.push(rulPlayer(s,a,id,s.spawns[rulSeatOf(s,id) % s.spawns.length]))
	}
	// Lot 1 : cause, chaîne, frôlés, campeurs et resserrement repartent de zéro ; journal (s.touch) et vendettas
	// tiennent le match et donnent le défi d'honneur.
	Object.assign(s,{ deadline: rulDeadline(s,a),blameLast: null,chainBy: null,chainLast: NO_OWNER,frole: [],
		calmAt: 0,campAt: null,squeeze: null,tight: -1,vendettaLast: null })
	rulHonor(s)
	rulReviveReset(s)
	rulRoundLot2(s,a)
}

// ===== Resserrement (idée 25) et Relève (idée 33) =====
// NOTE 2026-12 : fin de manche sans comptage. Qui campe RUL_CAMP_SECONDS (s.arc.camp) reçoit un pétard annoncé comme
// une dalle-canon : même règle pour tous, évitée en bougeant. RUL_STILL_SECONDS sans vie perdue, après
// RUL_STILL_FROM, ouvrent la mort subite (s.tight).
const RUL_CAMP_SECONDS=8,RUL_STILL_SECONDS=25,RUL_STILL_FROM=30
// À chaque pas d'Arcade, après les entrées (40).
function rulCamp(s,a) {
	if (s.v !== 'arcade' || !s.arc || s.ranked) return
	// Lot 2 : Bannière et joyau avancent aussi à chaque pas d'Arcade.
	rulArcTick(s,a)
	const need=rulSteps(RUL_CAMP_SECONDS)
	rulSized(s,'campAt',s.pl.length,-need)
	if (!isArr(s.drops)) s.drops=[]
	const camp=isArr(s.arc.camp) ? s.arc.camp : []
	const ids=[]
	const alive=rulAlive(s)
	for (let k=0; k < alive.length; k++) {
		const id=alive[k]
		const i=terIdx(s,s.pl[id].c,s.pl[id].r)
		if (!(camp[id] >= need) || s.n - s.campAt[id] < need || s.drops.length >= MAX_DROPS) continue
		if (s.drops.some((d)=>d.i === i)) continue
		s.drops.push({ i: i,t: rulSteps(DROP_WARN_SECONDS),fuse: rulSteps(FUSE_RT),by: NO_OWNER,camp: true })
		s.campAt[id]=s.n
		ids.push(id)
	}
	// NOTE 2026-12 (2.12.1) : les deux règles qui pressent se nomment à la salle ; la cause ne venait qu'après, au
	// seul téléphone du campeur, et la mort subite avancée sautait sans un mot.
	if (ids.length > 0) { s.squeeze={ ids: ids,n: s.n }; rulSfx(s,a,'blip'); metQueue(s,'NE CAMPE PAS',rulFxColor('bad')) }
	const calm=s.n - mMax(typeof s.calmAt === 'number' ? s.calmAt : 0,rulSteps(RUL_STILL_FROM))
	const soon=s.n + rulSteps(STONE_WARN_SECONDS)
	if (!s.arc.sudden && rulRule(s) !== 'feu' && calm >= rulSteps(RUL_STILL_SECONDS) && s.deadline > soon) {
		s.deadline=soon
		metQueue(s,'TROP CALME !',rulFxColor('fire'))
		s.tight=s.n
		rulFx(s,'zoom',0,0,ZOOM_SECONDS)
		rulShake(s,a,0.5)
	}
}

// Relève (idée 33), en coop : un ami RUL_REVIVE_SECONDS sur la marque d'un revenant (rulEliminate) le ramène, une
// fois par niveau ; hors de la marque, la jauge baisse deux fois plus vite. Rend [{ id, by, c, r }] (50 : advReturn).
const RUL_REVIVE_SECONDS=2
function rulReviveTick(s,a,present) {
	const need=rulSteps(RUL_REVIVE_SECONDS),out=[]
	if (!rulCoop(s) || !isArr(s.revive)) return out
	rulSized(s,'reviveUsed',s.pl.length,false)
	s.revive=s.revive.filter((m)=>{
		const g=s.grid[terIdx(s,m.c,m.r)]
		return s.pl[m.id] && s.pl[m.id].ghost && g !== CELL_STONE && g !== CELL_PILLAR
	})
	for (let k=0; k < s.revive.length; k++) {
		const m=s.revive[k]
		m.by=NO_OWNER
		for (let id=0; id < s.pl.length && m.by < 0; id++) {
			if (id !== m.id && present(id) && s.pl[id].c === m.c && s.pl[id].r === m.r) m.by=id
		}
		m.n=m.by >= 0 ? m.n + 1 : mMax(0,m.n - 2)
		m.k=mMin(1,m.n / need)
		if (m.n < need) continue
		out.push({ id: m.id,by: m.by,c: m.c,r: m.r })
		s.reviveUsed[m.id]=true
		s.pl[m.by].stats.revives=(s.pl[m.by].stats.revives || 0) + 1
	}
	if (out.length > 0) s.revive=s.revive.filter((m)=>m.n < need)
	return out
}

// Ouverture d'un niveau ou d'un étage (50) : marques effacées, une relève permise à chacun. NOTE 2026-12 : tableau
// plein d'emblée ; rempli par indice depuis [], il gardait des trous (A7 au Puits).
function rulReviveReset(s) {
	s.revive=[]
	s.reviveUsed=new Array(s.pl.length).fill(false)
}

// Place de départ de id (A3) : s.seat[id], indice dans s.spawns (terSeats au Plateau, arcSeats en Arcade), l'id à
// défaut ; les robots en tirent l'ordre de leurs sens (aiMirrorDir). NOTE 2026-11 : le départ (0, 0) gagnait près de
// la moitié des manches d'Arcade à 3 ou 4, toujours pour l'id 0 ; tirées puis équilibrées, les places ne vont plus
// au dernier arrivé au salon (B3).
function rulSeatOf(s,id) {
	const k=isArr(s.seat) ? s.seat[id] : -1
	return typeof k === 'number' && k >= 0 ? k : id
}

// ===== Tapis roulants (avenant A19) =====
// Case où le tapis porte ce qui est en i (la suivante du segment), ou -1 : en bout de segment, rien n'avance.
function rulBeltNext(s,i) {
	const k=s.belt ? s.belt[i] : 0
	if (!(k > 0)) return -1
	const c=i % s.cols + BELT_DIRS[k][0],r=mFloor(i / s.cols) + BELT_DIRS[k][1]
	return terIn(s,c,r) && s.belt[terIdx(s,c,r)] === k ? terIdx(s,c,r) : -1
}

// Un pas des tapis pour `who` ('p' joueurs, 'b' pétards immobiles non allumés, 'i' butin ; tout par défaut) : chacun
// passe à la case suivante si elle est libre (un joueur y ramasse l'objet), du bout de chaque segment vers son début
// (une file avance d'un bloc). b.belt : porté (LIVRAISON). Rend [{ k, id, from, to }] à animer.
function rulBeltStep(s,a,who) {
	const w=typeof who === 'string' ? who : 'pbi',on=(k)=>w.indexOf(k) >= 0
	const cells=[]
	for (let i=0; s.belt && i < s.belt.length; i++) {
		if (!(s.belt[i] > 0)) continue
		let d=0
		for (let j=rulBeltNext(s,i); j >= 0 && d < s.belt.length; j=rulBeltNext(s,j)) d++
		cells.push([d,i])
	}
	cells.sort((p,q)=>p[0] - q[0] || p[1] - q[1])
	const moves=[]
	for (let n=0; n < cells.length; n++) {
		const i=cells[n][1],j=rulBeltNext(s,i)
		if (j < 0) continue
		const c=i % s.cols,r=(i - c) / s.cols
		const nc=j % s.cols,nr=(j - nc) / s.cols
		const bi=rulBombAt(s,c,r),b=bi >= 0 ? s.bombs[bi] : null
		if (on('b') && b && b.lit < 0 && !b.vx && !b.vy && terEmpty(s,nc,nr)) {
			b.c=b.x=nc; b.r=b.y=nr; b.belt=true
			moves.push({ k: 'b',id: bi,from: i,to: j })
		}
		const id=terPlayerAt(s,c,r)
		if (on('p') && id >= 0 && terFree(s,nc,nr)) {
			const p=s.pl[id]
			p.c=p.x=nc; p.r=p.y=nr
			moves.push({ k: 'p',id: id,from: i,to: j })
			rulPick(s,a,id)
		}
		if (on('i') && s.items[i] !== IT_NONE && terEmpty(s,nc,nr)) {
			s.items[j]=s.items[i]
			s.items[i]=IT_NONE
			if (isArr(s.itemWait)) { s.itemWait[j]=s.itemWait[i]; s.itemWait[i]=0 }
			moves.push({ k: 'i',id: -1,from: i,to: j })
		}
	}
	return moves
}

// Temps réel : toutes les BELT_STEP_SECONDS, pétards immobiles et butin avancent d'une case ; les marcheurs sont
// portés en continu (rulBeltCarry).
function rulBeltBeat(s,a) {
	if (s.belt && s.n % BELT_BEAT === 0) rulBeltStep(s,a,'bi')
}

// Tapis sous un marcheur en temps réel (A19). go : sens (-1 immobile) ; speed : cases/s ; open(c, r, strict), step(d,
// dist) : du mode. Immobile, porté ; dans le sens ou contre, BELT_SPEED_WITH ou BELT_SPEED_AGAINST fois sa vitesse ;
// en travers, il descend, sauf contre un mur ; en continu (l'aide aux coins tient). Vrai s'il bouge.
function rulBeltCarry(s,a,id,go,speed,open,step) {
	const p=s.pl[id],k=s.belt ? s.belt[terIdx(s,p.c,p.r)] : 0
	if (!(k > 0)) return false
	const v=BELT_DIRS[k]
	let dist=a.dt / BELT_STEP_SECONDS
	if (go >= 0) {
		const along=DIRS[go][0] * v[0] + DIRS[go][1] * v[1]
		if (along === 0 && open(p.c + DIRS[go][0],p.r + DIRS[go][1],false)) return false
		if (along !== 0) dist=speed * a.dt * mAbs((along > 0 ? BELT_SPEED_WITH : BELT_SPEED_AGAINST) - 1)
	}
	if (rulBeltNext(s,terIdx(s,p.c,p.r)) < 0 || !open(p.c + v[0],p.r + v[1],true)) {
		dist=mMin(dist,v[0] !== 0 ? (p.c - p.x) * v[0] : (p.r - p.y) * v[1])
	}
	return dist > BELT_EPS && step(BELT_TO_DIR[k],dist) > 0
}

// ===== Techniques nommées (avenant A10) : un détecteur qui lit les vagues, sans rien changer aux règles =====
// Tout est compté dans p.stats.tech (TECH_NAMES) et p.stats.style, à part du score. Un auteur ne voit qu'un nom par
// vague, celui qui vaut le plus de style ; les autres sont comptés en silence.

// Au début de la vague, chaque joueur est-il enfermé (rulTechShut) ? La vague casse des caisses : PIEGE lit la
// grille d'avant, d'où cette pré-passe.
function rulTechTrapAll(s) {
	return s.pl.map((p)=>rulOn(p) && rulTechShut(s,p.c,p.r))
}

// A10 : en coop, un monstre compte comme adversaire pour PIEGE, sur la même grille (indices de s.adv.mons, comme
// rulTechVictims). Le boss, sur deux cases, n'y entre pas.
function rulTechTrapMons(s) {
	const mons=rulCoop(s) && s.adv && isArr(s.adv.mons) ? s.adv.mons : []
	return mons.map((m)=>!m.dead && rulTechShut(s,mRound(m.x),mRound(m.y)))
}

// Les 4 voisines de (c0, r0) sont-elles toutes fermées (pilier, caisse, pierre, pétard ou bord) ?
function rulTechShut(s,c0,r0) {
	for (let d=0; d < DIRS.length; d++) {
		const c=c0 + DIRS[d][0],r=r0 + DIRS[d][1]
		if (terIn(s,c,r) && s.grid[terIdx(s,c,r)] === CELL_FLOOR && rulBombAt(s,c,r) < 0) return false
	}
	return true
}

// Plateau (DERNIER MOT) : pastille de chaque pétard de la vague, lue dans s.plaLast (A5, aligné sur s.bombs) avant
// le retrait des partants ; ailleurs, rien.
function rulTechLastOf(s,going) {
	if (s.v !== 'plateau' || !isArr(s.plaLast)) return []
	return going.map((b)=>{
		const at=s.bombs.indexOf(b)
		return at >= 0 && typeof s.plaLast[at] === 'number' ? s.plaLast[at] : -1
	})
}

// Compte une technique sans la montrer : réussites, style, défi de la manche (A14). Rend le style gagné.
function rulTechCount(s,a,id,k,n) {
	const p=s.pl[id]
	if (!p || k < 0 || k >= TECH_NAMES.length) return 0
	const style=k === TECH_CHAIN ? rulChainStyle(n || 0) : TECH_STYLE[k]
	if (!isArr(p.stats.tech)) p.stats.tech=new Array(TECH_NAMES.length).fill(0)
	p.stats.tech[k]+=1
	p.stats.style=(p.stats.style || 0) + style
	metDareCheck(s,a,id,k)
	return style
}

// Style d'une CHAINE de m pétards (A10 : 1, +1 par pétard au-delà de 3, 5 au plus).
function rulChainStyle(m) {
	return mMin(TECH_STYLE_MAX,TECH_STYLE[TECH_CHAIN] + m - TECH_CHAIN_MIN)
}

// Nomme une technique au-dessus de (c, r), à la couleur de l'auteur, et la compte. Sa série monte d'un cran
// (a.sfx('coin', k), un son par pas au plus, H2) ; ses flammes de la vague prennent l'étoile (f.tk). n : compte de
// CHAINE ; seen : CHAINE déjà comptée, remontrée.
function rulTechAward(s,a,id,k,c,r,n,seen) {
	if (!s.pl[id] || !a.players[id]) return
	if (!seen) rulTechCount(s,a,id,k,n)
	const L=terLayout(s,a)
	const name=k === TECH_CHAIN ? TECH_NAMES[k] + ' ' + n : TECH_NAMES[k]
	// NOTE 2026-11 : né au milieu de la case, le nom montait à travers le pseudo de même couleur, illisibles tous deux ;
	// il naît au-dessus du pseudo (fond de 9 px, à TAG_DY case du centre).
	a.popup(terCellX(L,c),terCellY(L,r) - L.cell * TAG_DY - 14,name,a.players[id].color)
	if (!isArr(s.techRun)) s.techRun=new Array(s.pl.length).fill(0)
	s.techRun[id]=mMin(TECH_RUN_MAX,(s.techRun[id] || 0) + 1)
	if (s.techSnd !== a.frame) {
		s.techSnd=a.frame
		rulSfx(s,a,'coin',s.techRun[id])
	}
	for (let i=0; i < s.flames.length; i++) {
		if (s.flames[i].w === s.wave && s.flames[i].o === id) s.flames[i].tk=true
	}
}

// ECRASE (Plateau, Arcade) : la pierre tombe sur la victime qu'un pétard voisin d'un autre bloquait. Par rulStone
// avant l'élimination ; le premier pétard dans l'ordre de DIRS l'emporte.
function rulTechCrush(s,a,victim) {
	const p=s.pl[victim]
	if (!p || rulCoop(s)) return
	for (let d=0; d < DIRS.length; d++) {
		const bi=rulBombAt(s,p.c + DIRS[d][0],p.r + DIRS[d][1])
		if (bi < 0) continue
		const o=s.bombs[bi].owner
		if (o < 0 || o === victim || !s.pl[o]) continue
		rulTechAward(s,a,o,TECH_CRUSH,p.c,p.r)
		return
	}
}

// Victimes de la vague : { id, i, dead }, joueurs qui ont perdu une vie (hit.vics) ; en coop, où un allié ne compte
// pas, monstres et boss touchés (id -1 - k, boss -100), lus sans rien changer.
function rulTechVictims(s,hit) {
	if (!rulCoop(s)) return hit.vics
	const out=[]
	const mons=s.adv && isArr(s.adv.mons) ? s.adv.mons : []
	for (let k=0; k < mons.length; k++) {
		const m=mons[k]
		const c=mRound(m.x),r=mRound(m.y)
		if (m.dead || m.inv > 0 || m.hide > 0 || !terIn(s,c,r) || hit.who[terIdx(s,c,r)] === null) continue
		out.push({ id: -1 - k,i: terIdx(s,c,r),dead: false })
	}
	const B=s.adv ? s.adv.boss : null
	if (B && terIn(s,B.c,B.r) && hit.who[terIdx(s,B.c,B.r)] !== null) out.push({ id: -100,i: terIdx(s,B.c,B.r),dead: false })
	return out
}

// Fin de rulWave : nomme les techniques de la vague (« Techniques à découvrir ») ; REGICIDE vient de l'Arcade, ECRASE
// de rulStone, tous par rulTechAward.
function rulTechScan(s,a,going,hit) {
	const n=s.pl.length
	const cand=s.pl.map(()=>[])
	// Une technique au plus par auteur et par vague, quelles que soient les victimes.
	const add=(id,k,nn)=>{
		if (id < 0 || id >= n || !s.pl[id] || cand[id].some((x)=>x[0] === k)) return
		cand[id].push([k,nn || 0])
	}
	const rt=s.v !== 'plateau'
	const foes=s.pl.map(()=>[]),touched=s.pl.map(()=>[])
	const vics=rulTechVictims(s,hit)
	for (let v=0; v < vics.length; v++) {
		const V=vics[v],bk=hit.bk[V.i] || []
		for (let j=0; j < bk.length; j++) {
			const b=going[bk[j]],o=b.owner
			// Le tireur d'un pétard poussé est le pousseur ; se toucher soi-même à travers un passage ne se nomme pas.
			const shooter=b.kick >= 0 ? b.kick : o
			// Camps : rien ne se nomme sur un coéquipier (feu ami, Q2).
			if (V.id >= 0 && (rulMate(s,shooter,V.id) || rulMate(s,o,V.id))) continue
			if (b.kick >= 0 && b.kick !== V.id) add(b.kick,TECH_KICK)
			if (b.portal && shooter !== V.id) add(shooter,TECH_PORTAL)
			// NOTE 2026-11 (A9, A10) : REGICIDE est un candidat comme les autres, payé ensuite par arcBounty (au pousseur
			// d'un pétard poussé). Q2-3 : prime une fois par match et par auteur (arcBountyOnce) ; en Feu nourri, toucher
			// le couronné suffit et paie RUL_FEU_REGICIDE étincelles (arcBounty ne paie qu'un couronné éliminé).
			const feu=rulRule(s) === 'feu'
			if (s.v === 'arcade' && s.arc && (V.dead || feu) && V.id >= 0 && V.id === s.arc.crown && !(s.arc.regicideBy >= 0) &&
				shooter >= 0 && shooter !== V.id && s.pl[shooter] && arcBountyOnce(s,a,shooter)) {
				s.arc.regicideBy=shooter
				add(shooter,TECH_REGICIDE)
				if (feu && isArr(s.sparks)) s.sparks[shooter]+=RUL_FEU_REGICIDE
			}
			if (b.drop >= 0 && b.drop !== V.id) add(b.drop,TECH_CANON)
			if (b.litBy >= 0 && o >= 0 && b.litBy !== o && o !== V.id && b.litBy !== V.id) add(b.litBy,TECH_RELAY)
			if (o < 0 || o === V.id || !s.pl[o]) continue
			// LIVRAISON (A19) : un pétard porté par un tapis élimine un adversaire, ou touche un monstre.
			if (b.belt && (V.dead || V.id < 0)) add(o,TECH_DELIVERY)
			if (!foes[o].includes(V.id)) foes[o].push(V.id)
			if (!touched[o].includes(bk[j])) touched[o].push(bk[j])
			const age=s.n - b.t0
			if (rt ? age < TECH_FAST_RT * FPS : b.fuse0 === 0 && age === 0) add(o,TECH_FAST)
			if (b.slide) add(o,TECH_SLIDE)
			if (hit.kind[V.i] === 3) add(o,TECH_BARS)
			if (V.id >= 0 ? hit.trap[V.id] : V.id > -100 && hit.mtrap[-1 - V.id]) add(o,TECH_TRAP)
			if (!rt && hit.last[bk[j]] === V.id) add(o,TECH_LAST)
			// Revenant d'Arcade (p.ghost) ou du Plateau (fiche s.plaGhost, sans p.ghost : A7).
			const ghost=s.pl[o].ghost || (!s.pl[o].alive && !!s.plaGhost && !!s.plaGhost[o])
			// NOTE 2026-12 (Q2-3) : VENGEANCE, ni annoncée ni payée en style, compte en silence pour son titre.
			if (V.dead && V.id >= 0 && ghost && s.pl[o].outBy === V.id) rulTechCount(s,a,o,TECH_REVENGE)
		}
	}
	// again[o] : compte de CHAINE déjà nommé ; la chaîne qui continue remontre « CHAINE n » et ajoute l'écart de style,
	// sans nouvelle réussite (rulChainStyle).
	const again=new Array(n).fill(0)
	for (let o=0; o < n; o++) {
		// Record « touchés dans une même vague » (A17), maximum de la manche.
		if (foes[o].length > 0) s.pl[o].stats.wave=mMax(s.pl[o].stats.wave || 0,foes[o].length)
		if (foes[o].length >= 3) add(o,TECH_TRIPLE)
		else if (foes[o].length === 2) add(o,TECH_DOUBLE)
		if (touched[o].length > 0 && rulTechSync(s,going,o,touched[o])) add(o,TECH_SYNC)
		const ch=s.chain
		if (ch && ch.waves >= 2 && ch.cnt && ch.cnt[o] >= TECH_CHAIN_MIN && ch.cnt[o] > ch.told[o]) {
			again[o]=ch.told[o]
			ch.told[o]=ch.cnt[o]
			add(o,TECH_CHAIN,ch.cnt[o])
		}
	}
	rulTechClose(s,going,hit,add)
	for (let id=0; id < n; id++) {
		if (cand[id].length === 0) continue
		let best=0
		const styleOf=(x)=>x[0] === TECH_CHAIN ? TECH_STYLE[x[0]] + x[1] - TECH_CHAIN_MIN : TECH_STYLE[x[0]]
		for (let j=1; j < cand[id].length; j++) if (styleOf(cand[id][j]) > styleOf(cand[id][best])) best=j
		const raise=(x)=>{
			const up=x[0] === TECH_CHAIN && again[id] > 0
			if (up) s.pl[id].stats.style=(s.pl[id].stats.style || 0) + rulChainStyle(x[1]) - rulChainStyle(again[id])
			return up
		}
		for (let j=0; j < cand[id].length; j++) {
			if (j !== best && !raise(cand[id][j])) rulTechCount(s,a,id,cand[id][j][0],cand[id][j][1])
		}
		const seen=raise(cand[id][best])
		const p=s.pl[id]
		// NOTE 2026-11 : le revenant du Plateau n'a pas de p.x sur le liseré (s.plaGhost, A7) ; son nom s'écrivait où il
		// était tombé. Il va sur la case la plus proche de sa place.
		const G=!p.alive && s.plaGhost ? s.plaGhost[id] : null
		const at=G ? arcRimPos(s,G.t) : [mRound(p.x),mRound(p.y)]
		rulTechAward(s,a,id,cand[id][best][0],a.clamp(at[0],0,s.cols - 1),a.clamp(at[1],0,s.rows - 1),
			cand[id][best][1],seen)
	}
}

// SYNCHRO : deux pétards de o, posés à des tours différents (TECH_SYNC_GAP au moins en temps réel), partent dans la
// vague par leur mèche, sans chaîne entre eux, et l'un au moins touche un adversaire.
function rulTechSync(s,going,o,touched) {
	const gap=s.v === 'plateau' ? 1 : rulSteps(TECH_SYNC_GAP)
	const own=(b)=>b.owner === o && b.litBy === NO_OWNER && !(b.fuse > 0)
	for (let x=0; x < going.length; x++) {
		if (!own(going[x])) continue
		for (let y=x + 1; y < going.length; y++) {
			if (!own(going[y]) || mAbs(going[x].t0 - going[y].t0) < gap) continue
			if (touched.includes(x) || touched.includes(y)) return true
		}
	}
	return false
}

// AU RAS, technique défensive : le souffle d'un autre s'arrête, portée épuisée, à côté du joueur, dont la case n'a
// rien pris de la vague.
function rulTechClose(s,going,hit,add) {
	for (let k=0; k < going.length; k++) {
		const b=going[k]
		for (let d=0; d < DIRS.length; d++) {
			const tc=b.c + DIRS[d][0] * b.range,tr=b.r + DIRS[d][1] * b.range
			const nc=tc + DIRS[d][0],nr=tr + DIRS[d][1]
			if (!terIn(s,tc,tr) || !terIn(s,nc,nr)) continue
			const ti=terIdx(s,tc,tr)
			if (!hit.bk[ti] || !hit.bk[ti].includes(k) || hit.who[terIdx(s,nc,nr)] !== null) continue
			const id=terPlayerAt(s,nc,nr)
			if (id < 0 || id === b.owner) continue
			add(id,TECH_CLOSE)
			// NOTE 2026-12 (2.12.1) : AU RAS nomme déjà ce frôlé (rulFrole, même vague) : un seul mot à l'écran.
			if (isArr(s.frole)) s.frole=s.frole.filter((f)=>f.id !== id || f.w !== s.wave)
		}
	}
}

// ===== Lot 2 (2026-12) : règles de manche, camps, objets, aides ; interfaces.md dit qui appelle quoi =====

// Règle de la manche : s.rule, posé par l'Arcade avant rulStartRound (14) ; 'revanche' se joue en classique.
function rulRule(s) {
	return s.v === 'arcade' && (s.rule === 'feu' || s.rule === 'banniere') ? s.rule : 'classique'
}

// Revanche éclair (24, Q2-7) : s.revanche = { ids } pendant une manche 'revanche'.
function rulRev(s) {
	return s.v === 'arcade' && s.rule === 'revanche' && !!s.revanche
}

// Camps : s.side, copie de a.side à chaque manche.
function rulMate(s,x,y) {
	const S=s.side
	return isArr(S) && x >= 0 && y >= 0 && x !== y && S[x] >= 0 && S[x] === S[y]
}

// Compteur d'une règle au score : étincelles (s.sparks), pas de port (s.banner.held) ; null sinon.
function rulScorePts(s) {
	const r=rulRule(s)
	if (r === 'feu') return isArr(s.sparks) ? s.sparks : null
	return r === 'banniere' && s.banner ? s.banner.held : null
}

// Totaux par camp [a, b] d'un compteur, ou null hors camps.
function rulSums(s,pts) {
	if (!isArr(s.side) || !s.side.some((x)=>x >= 0)) return null
	const m=[0,0]
	for (let id=0; id < pts.length; id++) if (s.side[id] >= 0) m[s.side[id]]+=pts[id] || 0
	return m
}

// Feu nourri : étincelles, puis le moins de touches subies, soi compris. NOTE 2026-12 : à 2, un 1 à 1 après 3 min
// partait en Revanche éclair (classique) : le banc ne voyait plus de Feu nourri.
const RUL_FEU_TAKEN=1000
function rulFeuPts(s,pts,id) {
	const p=s.pl[id]
	return (pts[id] || 0) * RUL_FEU_TAKEN - mMin(RUL_FEU_TAKEN - 1,p && p.stats ? p.stats.taken : 0)
}

// Vainqueur au score : le seul meilleur ; en camps, celui du camp en tête ; -1 à égalité (manche nulle, Q2-7).
function rulScoreWinner(s,a) {
	const raw=rulScorePts(s)
	const pts=raw && rulRule(s) === 'feu' ? raw.map((v,id)=>rulFeuPts(s,raw,id)) : raw
	const m=pts ? rulSums(s,pts) : null
	if (!pts || (m && m[0] === m[1])) return NO_OWNER
	let best=NO_OWNER,tie=false
	for (let id=0; id < pts.length; id++) {
		if (m && s.side[id] !== (m[0] > m[1] ? 0 : 1)) continue
		const v=pts[id] || 0
		if (best < 0 || v > pts[best]) { best=id; tie=false } else if (v === pts[best]) tie=true
	}
	return tie && !m ? NO_OWNER : best
}

// Porteur de la Bannière : RUL_FLAG_SPEED de sa vitesse (statut voyant, pas une puissance) ; 1 sinon.
function rulSpeedMul(s,id) {
	return s.banner && s.banner.by === id && rulRule(s) === 'banniere' ? RUL_FLAG_SPEED : 1
}

// Départ de manche (fin de rulStartRound) : camps, aides, compteurs, Bannière, coffre, joyau.
function rulRoundLot2(s,a) {
	const n=s.pl.length
	s.side=a.players.map((q)=>typeof a.side === 'function' ? a.side(q) : -1)
	s.itemWait=new Array(s.grid.length).fill(0)
	s.giveBack=[]
	s.decree=s.banner=s.chest=null
	s.sparks=rulRule(s) === 'feu' ? new Array(n).fill(0) : null
	s.jewel=s.v === 'arcade' && rulRule(s) !== 'banniere' && !rulRev(s)
	if (!s.help) s.help={ n: new Array(n).fill(0),self: new Array(n).fill(0),at: [] }
	s.help.at=new Array(n).fill(s.n)
	if (rulCoop(s)) return
	// Bannière (17) au centre, point fixe des symétries, à égale distance des départs ; jamais une couronne.
	const c=(s.cols - 1) / 2,r=(s.rows - 1) / 2
	if (rulRule(s) === 'banniere' && c % 1 === 0 && r % 1 === 0) {
		const i=terIdx(s,c,r)
		s.grid[i]=CELL_FLOOR
		s.items[i]=IT_NONE
		if (isArr(s.loot)) s.loot[i]=LOOT_NONE
		s.banner={ c: c,r: r,by: NO_OWNER,t: 0,held: new Array(n).fill(0),need: rulSteps(RUL_FLAG_WIN) }
	}
	if (!rulRev(s)) rulChestStart(s,a)
}

// Un pas d'Arcade (par rulCamp) : la Bannière (le porteur marque), puis le joyau (52) au centre.
function rulArcTick(s,a) {
	const B=rulRule(s) === 'banniere' ? s.banner : null
	if (B && B.by >= 0) {
		const p=s.pl[B.by]
		if (!rulOn(p)) B.by=NO_OWNER
		else {
			B.c=p.c
			B.r=p.r
			if (++B.held[B.by] % FPS === 0) a.addScore(B.by,1)
		}
	} else if (B && B.t > 0) B.t-=1
	else if (B && (B.by=rulFlagTake(s,a,B)) >= 0) {
		const L=terLayout(s,a)
		a.popup(terCellX(L,B.c),terCellY(L,B.r) - L.cell,'BANNIERE',a.players[B.by].color)
		rulSfx(s,a,'power')
	}
	if (!s.jewel || s.n < rulSteps(RUL_JEWEL_SECONDS)) return
	const c=(s.cols - 1) / 2,r=(s.rows - 1) / 2
	const i=c % 1 === 0 && r % 1 === 0 ? terIdx(s,c,r) : -1
	// NOTE 2026-12 (2.12.1) : caché dans la caisse du centre, il y entrait sans un mot ; il se dit et se voit (drwBlocks).
	if (i >= 0 && s.grid[i] === CELL_CRATE && isArr(s.loot)) { s.loot[i]=IT_JEWEL; metQueue(s,'JOYAU CACHE',rulFxColor('band')) }
	else if (i >= 0 && s.grid[i] === CELL_FLOOR) {
		if (!terEmpty(s,c,r) || rulFlameAt(s,c,r) >= 0) return
		s.items[i]=IT_JEWEL
		rulLand(s,i)
		metQueue(s,'JOYAU',rulFxColor('band'))
	}
	s.jewel=false
}

// Qui ramasse la Bannière posée : un présent sur sa case, sauf le dernier porteur encore intouchable ; à plusieurs,
// a.randInt départage (le plus petit id favorisait toujours la même place).
function rulFlagTake(s,a,B) {
	const here=[]
	for (let i=0; i < s.pl.length; i++) {
		const p=s.pl[i]
		if (rulOn(p) && p.c === B.c && p.r === B.r && !(i === B.last && p.inv > 0)) here.push(i)
	}
	return here.length ? here[here.length > 1 ? a.randInt(0,here.length - 1) : 0] : NO_OWNER
}

// Coffre scellé (52) : une orbite entière de caisses loin des départs, qui tient deux souffles ; puis l'objet COFFRE.
function rulChestStart(s,a) {
	if (!isArr(s.loot)) return
	const far=(j)=>s.spawns.every((p)=>mAbs(p[0] - j % s.cols) + mAbs(p[1] - mFloor(j / s.cols)) > RUL_CHEST_GAP)
	let cand=[]
	for (let i=0; i < s.grid.length; i++) {
		if (s.grid[i] !== CELL_CRATE) continue
		const o=terOrbit(s,i % s.cols,mFloor(i / s.cols),a)
		if (Math.min.apply(null,o) !== i || o.length < 2 || (cand.length && o.length < cand[0].length)) continue
		if (!o.every((j)=>s.grid[j] === CELL_CRATE && s.loot[j] !== LOOT_TRAP && far(j))) continue
		if (cand.length && o.length > cand[0].length) cand=[]
		cand.push(o)
	}
	if (cand.length === 0) return
	const cells=cand[a.randInt(0,cand.length - 1)]
	const pool=[IT_BOMB,IT_RANGE,IT_MOVE].concat(s.v === 'plateau' ? [] : [IT_PUSH])
	const k=a.randInt(0,pool.length - 1)
	for (let j=0; j < cells.length; j++) s.loot[cells[j]]=IT_NONE
	s.chest={ cells: cells,hp: cells.map(()=>RUL_CHEST_HP),
		it: [pool[k],pool[(k + a.randInt(1,pool.length - 1)) % pool.length]] }
}

// Souffle sur une caisse : vrai si un coffre tient encore (il arrête la vague) ; ouvert, l'objet COFFRE.
function rulChestHit(s,a,i) {
	const k=s.chest ? s.chest.cells.indexOf(i) : -1
	if (k < 0) return false
	if (--s.chest.hp[k] <= 0) { s.chest.cells[k]=-1; s.loot[i]=IT_CHEST; return false }
	rulFx(s,'chest',i % s.cols,mFloor(i / s.cols),SPARK_SECONDS)
	rulSfx(s,a,'pose')
	return true
}

// Bonus donné sans ramassage (les deux du coffre) : même effet, même envol vers le panneau.
function rulGive(s,a,id,it) {
	const p=s.pl[id]
	rulApply(s,a,p,it)
	if (p.got.length < RUL_GOT_MAX) p.got.push(it)
	rulFly(s,p,id,it,false)
}

// Envol de l'icône au panneau (effet 'pick') ; idle : l'objet n'a rien changé.
function rulFly(s,p,id,it,idle) {
	const f=rulFx(s,'pick',p.c,p.r,RUL_PICK_SECONDS,id)
	f.id=RUL_ITEMS[it].id
	f.name=rulItemText(s,it,'name')
	f.idle=idle
}

// Q2-5 : objet posé en i, ramassable dans RUL_LAND_STEPS pas (s.itemWait, décompté par rulTick ; icône qui descend).
function rulLand(s,i) {
	rulSized(s,'itemWait',s.grid.length,0)
	s.itemWait[i]=RUL_LAND_STEPS
}

// Q2-4 : malus à durée, écart exact gardé pour le rendre ; id, t, d pour le dessin.
function rulMalusNote(s,p,it,w0) {
	if (!RUL_MALUS_TIMED.includes(it)) return
	const f=it === IT_BOMB_DOWN ? 'cap' : it === IT_RANGE_DOWN ? 'range' : it === IT_LONG ? 'fuse' : s.v === 'plateau' ? 'moves' : 'speed'
	const span=s.v === 'plateau' ? RUL_MALUS_LAPS * s.pl.length : rulSteps(RUL_MALUS_SECONDS)
	if (p[f] !== w0[f]) p.mal.push({ id: RUL_ITEMS[it].id,t: span,d: span,f: f,v: p[f] - w0[f],t0: s.n,end: s.n + span })
}

// Malus échus (ou horloge remise à zéro) : l'écart revient, sans passer un plafond d'Équilibrés atteint depuis.
function rulMalusTick(s,a,p) {
	const pl=s.v === 'plateau'
	// NOTE 2026-12 (relecture 2.11) : la Pose assistée plafonne la portée à 3 ; à la fin d'un « moins portée », le
	// retour de l'écart la passait à 4, et la contrepartie de l'aide sautait.
	const HI={ cap: pl ? RUL_CAP_BOMBS : RUL_CAP_BOMBS_RT,range: rulRangeCap(s,a,p),moves: RUL_CAP_MOVES,speed: SPEED_MAX }
	p.mal=p.mal.filter((m)=>{
		if (s.n < m.end && s.n >= m.t0) { m.t=m.end - s.n; return true }
		let v=p[m.f] - m.v
		if (m.f === 'fuse') v=mMax(v,pl ? 1 : rulSteps(FUSE_MIN_RT))
		else if (rulBalanced(a) || !pl) v=mMin(v,mMax(HI[m.f],p[m.f]))
		if (m.f === 'cap') p.stock+=v - p.cap
		p[m.f]=v
		return false
	})
}

// Q2-4 : bonus rendus par un éliminé d'Arcade, cases libres proches, hors flammes (pas suivant).
function rulGiveBack(s,a,id) {
	const p=s.pl[id]
	if (!p || p.alive || rulRule(s) !== 'classique') return
	for (let d=0,k=0; d <= RUL_GOT_RADIUS && k < p.got.length; d++) {
		for (let dc=-d; dc <= d && k < p.got.length; dc++) {
			for (let e=-1; e <= 1 && k < p.got.length; e+=2) {
				const c=p.c + dc,r=p.r + e * (d - mAbs(dc))
				if (!terEmpty(s,c,r) || rulFlameAt(s,c,r) >= 0 || s.floor[terIdx(s,c,r)] === FLOOR_EXIT) continue
				s.items[terIdx(s,c,r)]=p.got[k++]
				rulLand(s,terIdx(s,c,r))
				if (d === mAbs(dc)) break
			}
		}
	}
	p.got=[]
}

// BRELAN (51) : trois bonus de suite d'une famille, une fois par manche ; statut (style) seul.
function rulBrelan(s,a,id,fam) {
	const p=s.pl[id],B=p.brelan
	if (!B || rulCoop(s)) return
	if (!RUL_BRELAN_FAMS.includes(fam)) { B.fam=''; B.n=0; return }
	B.n=B.fam === fam ? mMin(RUL_BRELAN_RUN,B.n + 1) : 1
	B.fam=fam
	if (B.n < RUL_BRELAN_RUN || B.done) return
	B.done=true
	p.stats.brelan+=1
	p.stats.style+=RUL_BRELAN_STYLE
	rulFx(s,'brelan',p.c,p.r,1.2,id)
	rulSfx(s,a,'coin',RUL_BRELAN_RUN)
}

// DECRET ROYAL (51) : chutes sur le quart au plus d'adversaires, hors celui du départ du lanceur ; sans tirage.
function rulDecree(s,a,id) {
	const cx=(s.cols - 1) / 2,cy=(s.rows - 1) / 2
	const sp=s.spawns[rulSeatOf(s,id) % s.spawns.length]
	const foes=[[],[],[],[]]
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k]
		if (k !== id && rulOn(q) && !rulMate(s,id,k) && q.c !== cx && q.r !== cy) {
			foes[(q.c > cx ? 1 : 0) + (q.r > cy ? 2 : 0)].push([q.c,q.r])
		}
	}
	let best=-1,most=-1
	for (let q=0; q < 4; q++) {
		// Quart touché par le départ : même côté sur chaque axe, ou départ sur l'axe.
		if ((sp[0] === cx || (sp[0] > cx) === (q % 2 === 1)) && (sp[1] === cy || (sp[1] > cy) === (q > 1))) continue
		const key=foes[q].length * 1000 + mAbs((q % 2 ? s.cols - 1 : 0) - sp[0]) + mAbs((q > 1 ? s.rows - 1 : 0) - sp[1])
		if (key > most) { most=key; best=q }
	}
	if (best < 0) return
	// NOTE 2026-12 (relecture d'équité) : milieu du quart par reflet (Math.round sur des moitiés montait toujours), case
	// libre tirée parmi les plus proches (l'ordre de DIRS penchait à droite).
	const mx=mRound(cx / 2),my=mRound(cy / 2)
	const spots=foes[best].concat([[best % 2 ? s.cols - 1 - mx : mx,best > 1 ? s.rows - 1 - my : my]])
	for (let k=0,n=0; k < spots.length && n < RUL_DECREE_MAX && s.bombs.length < MAX_BOMBS; k++) {
		const i=terNearestEmpty(s,spots[k][0],spots[k][1],a)
		if (i < 0 || s.drops.some((d)=>d.i === i)) continue
		n++
		if (s.v !== 'plateau') {
			if (s.drops.length < MAX_DROPS) s.drops.push({ i: i,t: rulSteps(DROP_WARN_SECONDS * RUL_DECREE_WARN),fuse: rulSteps(FUSE_RT),by: id })
			continue
		}
		rulFall(s,i % s.cols,mFloor(i / s.cols),START_FUSE_TURNS,NO_OWNER,id)
	}
	s.decree={ q: best,by: id,f: a.frame,t: RUL_DECREE_SHOW,d: RUL_DECREE_SHOW }
	metQueue(s,'DECRET ROYAL',a.players[id].color)
}

// L3-49 : un sol s'explique à la première rencontre de chacun (s.meet, jamais sauvegardé).
function rulMeet(s,a,id,i) {
	if (s.help) s.help.at[id]=s.n
	const who=a.players[id]
	if (!who || who.bot) return
	if (!isArr(s.meet)) s.meet=new Array(s.pl.length).fill(0)
	let k=s.belt && s.belt[i] > 0 ? RUL_MEET.length : -1
	for (let j=0; j < RUL_MEET.length; j++) if (s.floor[i] === RUL_MEET[j][0]) k=j
	if (k < 0 || (s.meet[id] & (1 << k))) return
	s.meet[id]|=1 << k
	const m=RUL_MEET[k] || [0,RUL_MEET_BELT,'belts']
	a.tell(who,m[1])
	rulFx(s,'meet',i % s.cols,mFloor(i / s.cols),1.5,id).sol=m[2]
}

// Q2-14 : astuce sur le téléphone seul, deux par partie ; l'inaction ne compte qu'en temps réel (chrono au Plateau).
function rulHelp(s,a,id,tip) {
	const H=s.help,who=a.players[id]
	if (tip === RUL_TIP_SELF && ++H.self[id] % RUL_HELP_SELF !== 0) return
	if (!who || who.bot || H.n[id] >= RUL_HELP_MAX) return
	H.n[id]+=1
	a.tell(who,tip)
}

function rulHelpIdle(s,a) {
	const H=s.help
	if (!H || s.v === 'plateau' || s.phase !== PH_PLAY || s.ranked) return
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (!rulOn(p)) continue
		if (!(s.n >= H.at[id])) H.at[id]=s.n
		if (s.n - H.at[id] < rulSteps(RUL_HELP_IDLE)) continue
		H.at[id]=s.n
		rulHelp(s,a,id,RUL_TIP_IDLE)
	}
}

// ===== Plateau (tour par tour, fidèle au MATLAB) : DESIGN §5, inventaires C1, C2, C3 =====
// Le SDK tient l'ordre des tours, le chrono et le bandeau ; ce module, les pas, la pose et la fin du tour en trois
// temps. p.c, p.r : case logique, changée dès le début d'un pas (C2-017) ; p.x, p.y suivent l'animation. Fin par
// metSettle, sons par rulSfx (H2, budget commun).

// NOTE 2026-11 (A23) : pas de 0,2 s ; 0,15 s compensait l'animation comptée au chrono, que a.holdTurn gèle désormais.
const PLA_STEP_SECONDS=0.2
const PLA_STEP=rulSteps(PLA_STEP_SECONDS)
const PLA_REPEAT=rulSteps(REPEAT_SECONDS)
const PLA_WAVE=rulSteps(WAVE_SECONDS)
const PLA_FLAME=rulSteps(FLAME_SECONDS)
const PLA_STONE=rulSteps(STONE_FALL_SECONDS)
// M8 v1.7 : fin d'un tour en 3 s au plus (plaEndTurn).
const PLA_MAX_WAIT=3 * FPS
const PLA_TAIL=mMax(PLA_FLAME,PLA_STONE)
const PLA_QUEUE_MAX=4
const PLA_SLIDE_GUARD=64
const PLA_AXIS=0.5
const PLA_TELL='A PETARD B FIN'
const PLA_SALUTE='LES IA SALUENT'
// Le salut des robots se voit (suie dorée, annonce) avant que le BILAN ne couvre le terrain.
const PLA_SALUTE_SECONDS=2.5
// Rideau de fin : pause avant la première pierre (C3-043), puis une case par pas.
const PLA_CURTAIN_PAUSE=1
// A7 : tour court du revenant, fermé par le jeu (a.limitTurn) ; ses pas sur le liseré et son pétard fantôme, plus
// faible, suivent.
const PLA_GHOST_SECONDS=4

// NOTE 2026-11 (A23) : à 6 au chrono de 16 s, 11 parties sur 24 dépassaient les 1 800 s du mode, sans dernier debout.
// Passé PLA_RUSH_AT s, une pierre par tour, revenants compris, tour de PLA_RUSH_TURN s ; la limite peut encore
// trancher au classement du moment.
// NOTE 2026-12 (Q2-8) : 1 200 s au plus, cadence de fin dès 720 s (au lieu de 1 800 et 900) : une soirée tient sous
// 20 minutes. Le jeu règle lui-même à PLA_LIMIT_SECONDS (BILAN compris), quelle que soit la durée du mode.
const PLA_RUSH_AT=720
const PLA_LIMIT_SECONDS=1200
const PLA_RUSH_TURN=4
const PLA_GHOST_STEPS=4
const PLA_GHOST_REACH=3
const PLA_GHOST_RANGE=1
const PLA_GHOST_FUSE=2
const PLA_GHOST_RELOAD=2
const PLA_TELL_GHOST='TU ES UN REVENANT'
// A8 : 1 s de ralenti du dernier noirci (drwSlow compte la même).
const PLA_SLOW=FPS

// A7, A8 : s.plaGhost[id], fiche du revenant { t point du liseré, cd recharge, used retour pris, by qui l'a noirci
// (-1 après la vengeance), steps, told }, sans p.ghost. s.plaGhostT : pas du tour fantôme. s.plaSlow { t, c, r,
// winner, ko } : ralenti du dernier noirci. s.plaDuel { t } : FACE A FACE annoncé.
function plaEnsure(s,a) {
	if (s.plaQueue) return
	const n=a.players.length
	// NOTE 2026-11 : s.plaTick, clé de sortie (rulEliminate), compte tous les tours, revenants compris ; s.n, ceux des
	// vivants : une pierre de mort subite au tour d'un revenant rangeait son écrasé ex aequo avec ceux du tour vivant
	// d'avant. Camps : s.sideWin, camp vainqueur (-1 chacun pour soi ou à égalité), donné par a.winSide.
	Object.assign(s,{ plaGhost: new Array(n).fill(null),plaGhostT: 0,plaSlow: null,plaDuel: null,plaCur: -1,
		plaLive: false,plaTick: 0,plaMove: null,plaQueue: [],plaHold: { d: -1,t: 0 },plaRes: null,plaReach: [],
		plaTold: new Array(n).fill(false),plaHumans: a.players.filter((p)=>!p.bot).length,
		plaOrder: new Array(n).fill(0),plaLast: [],sideWin: -1 })
	plaTableInit(s)
	if (s.n === 0) plaSideSeat(s,a)
}

// Case où entrer (terFree), sans que `id` se bloque lui-même : il a quitté sa case quand on calcule un pas suivant.
function plaFreeFor(s,c,r,id) {
	if (!terIn(s,c,r) || s.grid[terIdx(s,c,r)] !== CELL_FLOOR || rulBombAt(s,c,r) >= 0) return false
	const who=terPlayerAt(s,c,r)
	return who < 0 || who === id
}

// Sortie libre (indice) du passage de (c, r), ou -1 : sortie prise, case normale (C2-037, C2-119).
function plaExit(s,c,r,id) {
	const exit=terPortalExit(s,c,r)
	if (exit < 0) return -1
	const ec=exit % s.cols
	return plaFreeFor(s,ec,(exit - ec) / s.cols,id) ? exit : -1
}

// Case où finit un pas de (c, r) vers d, sans effets (objets, dalles) : passage pris si sa sortie est libre, puis
// arrêt (C2-040) ; glace : glissade jusqu'à la butée (C2-041, C2-042, C2-044). -1 si le pas est refusé.
function plaLand(s,c,r,d,id) {
	let x=c + DIRS[d][0]
	let y=r + DIRS[d][1]
	if (!plaFreeFor(s,x,y,id)) return -1
	for (let guard=0; guard < PLA_SLIDE_GUARD; guard++) {
		const exit=plaExit(s,x,y,id)
		if (exit >= 0) return exit
		const nx=x + DIRS[d][0]
		const ny=y + DIRS[d][1]
		if (!terIce(s,x,y) || !plaFreeFor(s,nx,ny,id)) break
		x=nx
		y=ny
	}
	return terIdx(s,x,y)
}

// Cases à portée des pas restants du joueur du tour (glissades et passages compris), éclairées par draw (DESIGN §5).
function plaReach(s,id) {
	s.plaReach=[]
	const p=s.pl[id]
	if (!p || !p.alive || p.movesLeft <= 0) return
	const dist=new Array(s.grid.length).fill(-1)
	const start=terIdx(s,p.c,p.r)
	dist[start]=0
	const todo=[start]
	for (let k=0; k < todo.length && k < GRID_MAX_CELLS; k++) {
		const i=todo[k]
		if (dist[i] >= p.movesLeft) continue
		const c=i % s.cols
		for (let d=0; d < DIRS.length; d++) {
			const j=plaLand(s,c,(i - c) / s.cols,d,id)
			if (j < 0 || dist[j] >= 0) continue
			dist[j]=dist[i] + 1
			todo.push(j)
			s.plaReach.push(j)
		}
	}
}

// A7 : fiche du revenant id (noirci, pas encore revenu), ou null.
function plaGhostOf(s,id) {
	const p=s.pl[id]
	return (p && !p.alive && s.plaGhost && s.plaGhost[id]) || null
}

// A5 : qui aura la main, dans l'ordre des places (plaSeq) et le sens tiré (A22), le joueur du tour en dernier ; les
// revenants gardent leur tour (A7), `live` ne garde que les vivants, seuls à baisser les mèches. Un téléphone
// déconnecté, sauté par le SDK, ne se voit pas d'ici : le chiffre peut avancer d'un cran trop tôt.
// NOTE 2026-12 (Q2, SDK v1.10) : en camps, le noyau alterne les camps (A1, B1, A2…), d'où plaSeq plutôt que les id.
function plaRing(s,a,live) {
	const ring=[]
	if (s.plaCur < 0) return ring
	for (let d=1; d <= a.players.length; d++) {
		const id=plaNextOf(a,s.plaCur,d)
		const p=s.pl[id]
		if (p && (p.alive || (!live && plaGhostOf(s,id)))) ring.push(id)
	}
	return ring
}

// A5 : dans combien de tours joue chaque id (1 le suivant, n le joueur du tour, 0 hors du tour) ; l'habitué le
// comptait de tête, le panneau le montre à tous (E11, M7).
function plaOrder(s,a) {
	const out=new Array(a.players.length).fill(0)
	const ring=plaRing(s,a,false)
	for (let k=0; k < ring.length; k++) out[ring[k]]=k + 1
	return out
}

// A5 : vivant à la fin du tour duquel part le pétard b, ou -1 : mèche f, (f + 1)-ième fin de tour d'un vivant
// (C2-087), celle du tour en cours comprise si ses mèches n'ont pas encore baissé (s.plaRes.done).
function plaLastBefore(s,a,b) {
	if (s.plaCur < 0) return -1
	const f=b.lit >= 0 ? 0 : mMax(0,b.fuse)
	const ends=plaRing(s,a,true)
	const me=s.pl[s.plaCur]
	// plaRing range le joueur du tour en dernier : la fin de son tour, encore à venir, passe en tête.
	if (me && me.alive && !(s.plaRes && s.plaRes.done) && ends.length > 0) ends.unshift(ends.pop())
	return ends.length > 0 ? ends[f % ends.length] : -1
}

// A5 : recalculé à chaque tour et changement de s.bombs (pose, dalle, vague, pierre) : s.plaLast[k], pastille de
// s.bombs[k], reste aligné.
function plaPlan(s,a) {
	s.plaOrder=plaOrder(s,a)
	s.plaLast=s.bombs.map((b)=>plaLastBefore(s,a,b))
	s.plaBeltIn=plaBeltIn(s,a)
}

// Début d'un tour (C1-066, C1-067). NOTE 2026-11 : s.n compte les tours joués, pas a.turn.number (le chrono mange
// des tours pendant les enjeux, après quoi la méta relance par a.keepTurn(0) : RACCORDS 1, s.plaLive).
function plaTurnStart(s,a,p) {
	plaEnsure(s,a)
	// NOTE 2026-11 : une fin de tour réglée par la méta au bout du temps ne se rejoue pas après le BILAN : scores et
	// sorties auraient bougé après les gains et les sauvegardes.
	if (s.plaRes) { if (s.meta && s.meta.settled) s.plaRes=null; else plaRushResolve(s,a) }
	if (s.plaMove) plaRushMove(s,a)
	Object.assign(s,{ plaQueue: [],plaHold: { d: -1,t: 0 },plaReach: [],plaGhostT: 0 })
	s.plaCur=p && s.pl[p.id] ? p.id : -1
	s.plaLive=s.plaCur >= 0 && s.phase === PH_PLAY && !(s.plaSaluteT > 0) && !s.curtain
	plaTableStart(s,a)
	plaPlan(s,a)
	if (s.plaLive && !s.plaRush && a.t >= PLA_RUSH_AT) {
		s.plaRush=true
		rulHurryStones(s,a,s.deadline)
		metQueue(s,'MORT SUBITE',rulFxColor('fire'))
		// NOTE 2026-12 (2.12.1) : le Chrono choisi saute ici ; la salle et le chef doivent le lire.
		metQueue(s,'CHRONO : ' + PLA_RUSH_TURN + ' S',rulFxColor('fire'))
	}
	// Même raison : le règlement des 20 minutes (PLA_LIMIT_SECONDS) tombait sans prévenir.
	if (s.plaLive && !s.plaEndSaid && a.t >= PLA_LIMIT_SECONDS - MET_BILAN_SECONDS - MET_TIME_MARGIN - 120) {
		s.plaEndSaid=true
		metQueue(s,'FIN DANS 2 MIN',rulFxColor('band'),3)
	}
	if (s.plaLive && s.plaRush) a.limitTurn(PLA_RUSH_TURN)
	if (s.plaCur < 0) return
	const me=s.pl[p.id]
	me.movesLeft=me.moves
	if (!s.plaLive) return
	s.plaTick+=1
	const G=plaGhostOf(s,p.id)
	if (G) { plaGhostStart(s,a,p,G); return }
	s.n+=1
	plaReach(s,p.id)
	if (!p.bot && !s.plaTold[p.id]) {
		s.plaTold[p.id]=true
		a.tell(p,PLA_TELL)
	}
}

// A7 : tour de revenant ; s.n n'avance pas (ni mèches ni pierres, compte du MATLAB). Le jeu ferme le chrono
// (s.plaGhostT) ; le premier dit au joueur ce qu'il est (B8).
function plaGhostStart(s,a,p,G) {
	// Tour sauté (G.w, réglage Revenants en tours) : s.plaGhostT reste à 0, plaGhostTurn le finit aussitôt.
	if (G.w > 0) { G.w-=1; return }
	G.cd=mMax(0,G.cd - 1)
	G.steps=PLA_GHOST_STEPS
	s.plaGhostT=PLA_GHOST_SECONDS * FPS
	a.limitTurn(PLA_GHOST_SECONDS)
	if (!p.bot && !G.told) {
		G.told=true
		a.tell(p,PLA_TELL_GHOST)
	}
}

// Chrono tombé (C1-081) : le tour finit comme sur B (M6 : passer, comme le MATLAB). Hors d'un tour joué, rien.
function plaTimeout(s,a,p) {
	plaEnsure(s,a)
	if (s.plaLive && s.phase === PH_PLAY && p && p.id === s.plaCur) plaEndTurn(s,a)
}

// Décisions 6 et 10 (rulPulse) : `tense` à RUL_WARM 3 tours avant la première pierre, RUL_HOT ensuite et en cadence
// de fin. NOTE 2026-12 : sans FACE A FACE, qui dure au
// Plateau et tenait `tense` la moitié d'une partie à 4 robots.
const PLA_WARM_TURNS=3
function plaPulse(s,a) {
	const live=(s.phase === PH_PLAY || s.phase === PH_RESOLVE) && s.plaLive && !s.curtain
	const secs=live && a.turn.player && !a.turn.resolving ? a.turn.timeLeft : null
	const left=s.deadline - s.n
	let hot=RUL_CALM + (RUL_WARM - 0.05 - RUL_CALM) * a.clamp(s.n / mMax(1,s.deadline),0,1)
	if (left <= PLA_WARM_TURNS) hot=RUL_WARM
	if (left <= 0 || s.plaRush) hot=RUL_HOT
	rulPulse(s,a,secs,hot)
}

// NOTE 2026-11 : un tour ouvert pendant les enjeux ne se joue pas (s.plaLive) : son a.endTurn aurait remplacé le
// a.keepTurn(0) de la relance par la méta (RACCORDS 1).
function plaUpdate(s,a) {
	plaEnsure(s,a)
	plaPulse(s,a)
	// A8 : les pseudos du FACE A FACE ne se comptent qu'en phase de jeu, où le dessin les montre.
	if (s.plaDuel && s.plaDuel.t > 0 && s.phase === PH_PLAY) s.plaDuel.t-=1
	// A8 : pendant le ralenti du dernier noirci, seuls les effets avancent (au quart, gameUpdate) ; la partie est
	// jouée, aucune fenêtre de réaction n'en dépend (C11).
	if (s.plaSlow && s.plaSlow.t > 0) { s.plaSlow.t-=1; return }
	if (s.curtain) {
		s.curtain.t+=1
		if (s.curtain.t >= s.curtain.end) metSettle(s,a)
		return
	}
	if (s.plaSaluteT > 0) {
		s.plaSaluteT-=1
		if (s.plaSaluteT === 0) plaFinish(s,a)
		return
	}
	// Q2-8 : règlement à PLA_LIMIT_SECONDS, BILAN compris, jamais pendant une fin de tour (comme metUpdate).
	if (s.phase === PH_PLAY && !(s.meta && s.meta.settled) &&
		a.t >= PLA_LIMIT_SECONDS - MET_BILAN_SECONDS - MET_TIME_MARGIN) { metSettle(s,a); return }
	plaDropStep(s,a)
	if (s.phase === PH_RESOLVE) { plaResolveStep(s,a); return }
	plaTableTick(s)
	plaHoldSync(s,a)
	if (s.phase !== PH_PLAY || !s.plaLive || a.turn.resolving) return
	const id=s.plaCur
	if (id < 0 || !s.pl[id]) return
	if (plaGhostOf(s,id)) { plaGhostTurn(s,a,id); return }
	if (!s.pl[id].alive) return
	plaListen(s,a,a.players[id])
	// A19 : les commandes attendent que les tapis aient fini de porter.
	if (s.plaBelt) return
	if (s.plaMove) plaMoveStep(s,a)
	else if (s.plaQueue.length > 0) plaCommand(s,a,s.plaQueue.shift())
}

// A7 : un pas du tour d'un revenant : chaque appui de la croix, projetée sur le sens du bord comme en Arcade, avance
// d'un cran du liseré ; A lance le pétard fantôme ; B ou le temps finit le tour. Un refus s'entend (C8).
function plaGhostTurn(s,a,id) {
	if (!(s.plaGhostT > 0)) { plaGhostEnd(s,a); return }
	const G=s.plaGhost[id]
	const pp=a.players[id]
	const d=plaDirOf(a.input(pp))
	if (d !== s.plaHold.d) {
		s.plaHold.d=d
		if (d >= 0 && !plaGhostStep(s,G,d)) rulSfx(s,a,'blip')
	}
	if (a.pressed(pp,'a') && !plaGhostThrow(s,a,id,G)) rulSfx(s,a,'blip')
	s.plaGhostT-=1
	if (a.pressed(pp,'b') || s.plaGhostT <= 0) plaGhostEnd(s,a)
}

// Sens du bord par côté du liseré (arcRimPos(…)[2]) ; l'intérieur est le sens du côté suivant.
const PLA_RIM=[[1,0],[0,1],[-1,0],[0,-1]]

// Un cran du liseré dans la direction d, ou false : pas épuisés, ou croix perpendiculaire au bord.
function plaGhostStep(s,G,d) {
	if (!(G.steps > 0)) return false
	const len=arcRimLen(s)
	const tangent=PLA_RIM[arcRimPos(s,G.t)[2]]
	const along=DIRS[d][0] * tangent[0] + DIRS[d][1] * tangent[1]
	if (along === 0) return false
	G.t=(G.t + along + len) % len
	G.steps-=1
	return true
}

// A7 : pétard fantôme lancé vers l'intérieur, sur la première case libre de sa rangée ou colonne à 3 cases au plus
// du liseré, une fois tous les 2 tours du revenant ; false si refusé.
// NOTE 2026-11 : mèche de 2 au sens du MATLAB, comme tout pétard : elle part à la 3e fin de tour d'un vivant après le
// lancer (l'avenant écrit la 2e, en comptant autrement) ; le chiffre et la pastille d'A5 le montrent.
function plaGhostThrow(s,a,id,G) {
	if (G.cd > 0 || s.bombs.length >= MAX_BOMBS) return false
	const pos=arcRimPos(s,G.t)
	const inward=PLA_RIM[(pos[2] + 1) % 4]
	let c=a.clamp(pos[0],0,s.cols - 1)
	let r=a.clamp(pos[1],0,s.rows - 1)
	for (let k=0; k < PLA_GHOST_REACH && terIn(s,c,r); k++) {
		if (plaFreeFor(s,c,r,NO_OWNER)) {
			const b=rulNewBomb(s,c,r,id,PLA_GHOST_RANGE,PLA_GHOST_FUSE)
			b.pass=NO_OWNER
			b.ghost=true
			G.cd=PLA_GHOST_RELOAD
			rulSfx(s,a,'shoot')
			plaPlan(s,a)
			return true
		}
		c+=inward[0]
		r+=inward[1]
	}
	return false
}

// A7 : fin d'un tour de revenant : ni vague, ni mèche, ni pierre (sauf en mort subite) ; la main passe tout de suite.
function plaGhostEnd(s,a) {
	Object.assign(s,{ plaLive: false,plaGhostT: 0,plaQueue: [] })
	// Mort subite (A23) : le tour d'un revenant fait aussi tomber sa pierre, sinon les revenants rallongeaient la fin.
	if (s.plaRush && s.n >= s.deadline) {
		const out0=s.order.length
		rulStone(s,a)
		const fell=s.order.slice(out0)
		// NOTE 2026-11 : un vivant écrasé ici sort comme à la fin d'un tour vivant (plaAfterWaves) ; sans contrôle de fin
		// ni fiche de revenant, il recevait un tour vivant vide, et le dernier debout pouvait perdre sa victoire
		// (relecture : à 8, graines 1, 2 et 4, trois premiers ex aequo).
		if (fell.length > 0) plaFallen(s,a,fell)
		// La pierre a pu écraser un pétard (pastilles d'A5).
		plaPlan(s,a)
	}
	a.endTurn(0)
}

// Direction de la croix (indice de DIRS) ou -1 au neutre ; jamais de diagonale (C2-097).
function plaDirOf(inp) {
	const ax=mAbs(inp.x)
	const ay=mAbs(inp.y)
	if (ax < PLA_AXIS && ay < PLA_AXIS) return -1
	if (ax >= ay) return inp.x > 0 ? 0 : 1
	return inp.y > 0 ? 2 : 3
}

function plaPush(s,cmd) {
	if (s.plaQueue.length < PLA_QUEUE_MAX) s.plaQueue.push(cmd)
}

// Manette du joueur du tour : un pas au front montant d'une direction, puis un toutes les 0,22 s tant qu'on la tient ;
// A et B au front montant (C7). Ce qui arrive pendant un pas attend, dans l'ordre.
function plaListen(s,a,pp) {
	const d=plaDirOf(a.input(pp))
	const hold=s.plaHold
	const fresh=d !== hold.d
	if (fresh) hold.t=0
	else if (d >= 0) hold.t+=1
	hold.d=d
	if (d >= 0 && (fresh || (hold.t >= PLA_REPEAT && !s.plaMove && s.plaQueue.length === 0))) {
		hold.t=0
		plaPush(s,{ k: 'd',d: d })
	}
	for (const k of ['a','b']) if (a.pressed(pp,k)) plaPush(s,{ k: k })
}

// B finit le tour (C2-056) ; A pose sans coûter de pas ni finir le tour (C2-052) ; la croix fait un pas.
function plaCommand(s,a,cmd) {
	const id=s.plaCur
	if (cmd.k === 'b') plaEndTurn(s,a)
	else if (cmd.k === 'a') {
		if (rulPlace(s,a,id)) { plaReach(s,id); plaPlan(s,a) } else rulSfx(s,a,'blip')
	}
	else plaStepStart(s,a,id,cmd.d)
}

// Un pas (C2-016, C2-017) vers une case libre coûte un pas, glissade comprise (C2-042) ; refusé, rien (C2-045), mais
// le regard se tourne.
function plaStepStart(s,a,id,d) {
	const p=s.pl[id]
	p.dir=d
	const nc=p.c + DIRS[d][0]
	const nr=p.r + DIRS[d][1]
	// NOTE 2026-11 : plus de son à chaque pas (H4), l'animation suffit ; un pas refusé, lui, se fait entendre (C8).
	if (p.movesLeft > 0 && plaKick(s,a,id,d,nc,nr)) return
	if (p.movesLeft <= 0 || !plaFreeFor(s,nc,nr,id)) { rulSfx(s,a,'blip'); return }
	p.movesLeft-=1
	s.plaMove={ id: id,d: d,fc: p.c,fr: p.r,t: 0,warp: false }
	plaGlide(s,id,nc,nr,false)
}

// NOTE 2026-12 (2.11.3) : « Poussée pour tous » vaut aussi au Plateau : un pas contre un pétard au repos le fait
// glisser jusqu'au premier obstacle ; le pas est compté, le pousseur reste sur sa case.
function plaKick(s,a,id,d,c,r) {
	const k=s.pl[id].push > 0 ? rulBombAt(s,c,r) : -1
	const b=k >= 0 ? s.bombs[k] : null
	if (!b || b.lit >= 0) return false
	let n=0
	while (n < s.cols + s.rows && plaFreeFor(s,b.c + DIRS[d][0],b.r + DIRS[d][1],NO_OWNER)) { b.c+=DIRS[d][0]; b.r+=DIRS[d][1]; n++ }
	if (!n) return false
	Object.assign(b,{ x: b.c,y: b.r,kick: id })
	s.pl[id].movesLeft-=1
	plaPlan(s,a)
	rulSfx(s,a,'bounce')
	return true
}

// Animation vers (nc, nr), passage compris (C2-039) : la case logique change tout de suite (C2-017). NOTE 2026-11
// (A23) : une case glissée dure un pas ; le chrono gelé ne compte plus l'animation.
function plaGlide(s,id,nc,nr,warp) {
	const p=s.pl[id]
	const m=s.plaMove
	Object.assign(m,{ fc: p.c,fr: p.r,t: 0,dur: PLA_STEP,warp: warp })
	p.c=nc
	p.r=nr
	p.anim=m.dur
}

function plaMoveStep(s,a) {
	const m=s.plaMove
	const p=s.pl[m.id]
	m.t+=1
	const dur=m.dur || PLA_STEP
	const k=mMin(1,m.t / dur)
	p.x=m.fc + (p.c - m.fc) * k
	p.y=m.fr + (p.r - m.fr) * k
	p.anim=mMax(0,dur - m.t)
	if (m.t < dur) return
	plaArrive(s,a)
	if (!s.plaMove) plaReach(s,m.id)
}

// Arrivée (C2-043) : objet ramassé (même en glissant, C2-099), passage à sortie libre (C2-038), dalle (C2-046, à
// chaque arrivée), glissade. NOTE 2026-11 : glissade décidée après le pétard de dalle, qui peut l'arrêter.
function plaArrive(s,a) {
	const m=s.plaMove
	const p=s.pl[m.id]
	rulPick(s,a,m.id)
	if (!m.warp) {
		const exit=plaExit(s,p.c,p.r,m.id)
		if (exit >= 0) {
			const ec=exit % s.cols
			const er=(exit - ec) / s.cols
			rulFx(s,'warp',p.c,p.r,SPARK_SECONDS,m.id)
			rulFx(s,'warp',ec,er,SPARK_SECONDS,m.id)
			rulSfx(s,a,'jump',7)
			plaGlide(s,m.id,ec,er,true)
			return
		}
	}
	if (s.floor[terIdx(s,p.c,p.r)] === FLOOR_TRAP) plaDrop(s,a,m.id,p.c,p.r)
	const nx=p.c + DIRS[m.d][0]
	const ny=p.r + DIRS[m.d][1]
	if (!m.warp && terIce(s,p.c,p.r) && plaFreeFor(s,nx,ny,m.id)) {
		plaGlide(s,m.id,nx,ny,false)
		return
	}
	Object.assign(p,{ x: p.c,y: p.r,anim: 0 })
	s.plaMove=null
}

// Chrono tombé pendant un pas : il finit sur-le-champ, glissade comprise.
function plaRushMove(s,a) {
	for (let guard=0; s.plaMove && guard < PLA_SLIDE_GUARD; guard++) {
		s.plaMove.t=PLA_STEP - 1
		plaMoveStep(s,a)
	}
	s.plaMove=null
}

// Q2-5 : la dalle-canon vise comme en temps réel (A12) : case opposée par le centre, ou la libre la plus proche,
// montrée DROP_WARN_SECONDS avant la chute (s.drops, rulDropTick, chrono gelé) ; rulDrop tirait au hasard.
function plaDrop(s,a,id,c,r) {
	if (!isArr(s.drops)) s.drops=[]
	const at=terNearestEmpty(s,s.cols - 1 - c,s.rows - 1 - r)
	if (at < 0 || s.drops.length >= MAX_DROPS) return
	s.drops.push({ i: at,t: rulSteps(DROP_WARN_SECONDS),fuse: s.pl[id].fuse,by: id })
	rulSfx(s,a,'blip')
}

// Un pas des chutes en attente ; un pétard tombé change la portée et les pastilles (A5).
function plaDropStep(s,a) {
	if (!isArr(s.drops) || s.drops.length === 0) return
	const before=s.bombs.length
	rulDropTick(s,a)
	if (s.bombs.length === before) return
	if (s.plaCur >= 0) plaReach(s,s.plaCur)
	plaPlan(s,a)
}

// Fin du tour pendant une chute : le pétard tombe tout de suite, avant les vagues et les mèches.
function plaDropFlush(s,a) {
	if (isArr(s.drops)) for (const d of s.drops) d.t=1
	plaDropStep(s,a)
}

// Vagues de la fin du tour, rejouée comme rulWave sans hasard sur une copie de la grille (seules les caisses cassées
// changent les souffles suivants, C2-078).
function plaCountWaves(s) {
	const sim={ cols: s.cols,rows: s.rows,grid: s.grid.slice(),floor: s.floor }
	const list=s.bombs.map((b)=>({ c: b.c,r: b.r,range: b.range,pierce: b.pierce,lit: b.lit >= 0 || b.fuse <= 0,
		gone: false }))
	let waves=0
	for (let guard=0; guard < WAVE_GUARD; guard++) {
		const hit=new Array(sim.grid.length).fill(false)
		const bars=rulBarCells(sim)
		let going=0
		for (let k=0; k < list.length; k++) {
			const b=list[k]
			if (!b.lit || b.gone) continue
			b.gone=true
			going+=1
			const cells=rulBlast(sim,b)
			let ring=false
			for (let j=0; j < cells.length; j++) {
				hit[cells[j][0]]=true
				if (sim.floor[cells[j][0]] === FLOOR_BAR) ring=true
			}
			if (ring) for (let j=0; j < bars.length; j++) hit[bars[j]]=true
		}
		if (going === 0) break
		waves+=1
		for (let i=0; i < hit.length; i++) if (hit[i] && sim.grid[i] === CELL_CRATE) sim.grid[i]=CELL_FLOOR
		for (let k=0; k < list.length; k++) {
			if (!list[k].gone && hit[terIdx(sim,list[k].c,list[k].r)]) list[k].lit=true
		}
	}
	return waves
}

// Fin du tour (B ou chrono, C2-056) : vagues de 0,3 s des pétards de mèche 0 (C3-003), mèches d'un cran (C3-008),
// pierre si s.n ≥ s.deadline (C3-014) ; durée connue d'avance pour a.endTurn (M8). NOTE 2026-11 : le MATLAB montrait
// les pétards un par un 0,5 s ; une longue chaîne resserre ses vagues pour tenir en 3 s.
function plaEndTurn(s,a) {
	if (s.plaRes || s.phase !== PH_PLAY) return
	// A7 : chrono tombé sur un tour de revenant.
	if (plaGhostOf(s,s.plaCur)) { plaGhostEnd(s,a); return }
	plaRushMove(s,a)
	plaDropFlush(s,a)
	plaTableStop(s)
	s.plaQueue=[]
	s.plaReach=[]
	const me=s.pl[s.plaCur]
	// C2-056 : pas pleins, ceux que montre le panneau d'un joueur qui attend.
	if (me) me.movesLeft=me.moves
	const waves=plaCountWaves(s)
	const gap=waves > 0 ? a.clamp(mFloor((PLA_MAX_WAIT - PLA_TAIL) / waves),1,PLA_WAVE) : PLA_WAVE
	let end=s.n >= s.deadline ? PLA_STONE : 0
	if (waves > 0) end=mMax((waves - 1) * gap + PLA_FLAME,waves * gap + end)
	end=mMin(end,PLA_MAX_WAIT)
	s.plaRes={ t: 0,next: 0,gap: gap,end: end,waves: 0,done: false,out0: s.order.length }
	s.phase=PH_RESOLVE
	rulIgniteDue(s,a)
	plaResolveStep(s,a)
	a.endTurn(end / FPS)
}

// Un pas de la fin du tour : une vague à son heure, puis plaAfterWaves ; refermée l'animation jouée, au pas même où
// le SDK passe la main.
function plaResolveStep(s,a) {
	const R=s.plaRes
	if (!R) return
	if (!R.done && R.t >= R.next) {
		const going=R.waves < WAVE_GUARD ? rulWave(s,a) : 0
		if (going > 0) {
			R.waves+=1
			R.next=R.t + R.gap
			plaPlan(s,a)
		} else plaAfterWaves(s,a,R)
	}
	if (R.done && R.t >= R.end) plaCloseResolve(s)
	else R.t+=1
}

// Chaîne éteinte : mèches, pierre, retours des revenants (A7), contrôle de fin.
function plaAfterWaves(s,a,R) {
	R.done=true
	rulCountdown(s,a,1)
	if (s.n >= s.deadline) rulStone(s,a)
	const fell=s.order.slice(R.out0)
	plaGhostReturn(s,a,fell)
	// Un pétard de revenant rend aussi un pétard à son lanceur, revenu ou non : stock borné à la capacité.
	for (let id=0; id < s.pl.length; id++) if (s.pl[id]) s.pl[id].stock=mMin(s.pl[id].stock,s.pl[id].cap)
	plaFallen(s,a,fell)
	plaPlan(s,a)
}

// Contrôle de fin après des noircis : ralenti du dernier si la partie est jouée (A8), sinon revenants et duel.
function plaFallen(s,a,fell) {
	plaCheckEnd(s,a)
	if (s.curtain || s.plaSaluteT > 0) plaSlowStart(s,a,fell)
	else {
		plaGhostify(s,a)
		plaDuelCheck(s,a)
	}
}

// A7 : un revenant dont le pétard prend la dernière vie d'un autre revient sur sa case, une fois par partie ; s'il abat
// qui l'avait noirci, VENGEANCE (by = -1), retours traités d'abord. outBy dit qui a pris la vie (la flamme a pu être
// recouverte). Q2-3 : VENGEANCE n'est plus qu'un titre (rulTechScan) : l'annoncer poussait à l'acharnement.
function plaGhostReturn(s,a,fell) {
	for (let pass=0; pass < 2; pass++) {
		for (let k=0; k < fell.length; k++) {
			const v=s.pl[fell[k]]
			const o=v ? v.outBy : NO_OWNER
			// Q2 : abattre un coéquipier (feu ami) ne fait jamais revenir.
			const G=o >= 0 && o !== fell[k] && !arcMates(a,o,fell[k]) ? plaGhostOf(s,o) : null
			if (!G || (G.by === fell[k]) !== (pass === 0)) continue
			if (G.by === fell[k]) G.by=NO_OWNER
			// NOTE 2026-11 : la pierre du même tour a pu tomber sur la case de la victime ; on n'y revient pas (E12).
			if (G.used || s.grid[terIdx(s,v.c,v.r)] !== CELL_FLOOR) continue
			G.used=true
			plaComeBack(s,a,o,v.c,v.r)
		}
	}
}

// Retour en jeu (A7) : 1 vie, valeurs de départ du socle (rulPlayer), sans objet ; hors de la liste des sortis.
// NOTE 2026-12 (2.12.1) : ni malus en cours ni mèche spéciale : la fin d'un malus rendait sa valeur au-dessus du départ.
function plaComeBack(s,a,o,c,r) {
	const f=rulPlayer(s,a,o,[c,r])
	Object.assign(s.pl[o],{ alive: true,back: true,lives: 1,c: c,r: r,x: c,y: r,anim: 0,cap: f.cap,stock: f.stock,
		range: f.range,moves: f.moves,movesLeft: f.moves,fuse: f.fuse,push: f.push,mal: [],wild: 0,got: [],out: 0,
		outKey: -1,outBy: NO_OWNER })
	s.order=s.order.filter((id)=>id !== o)
	const L=terLayout(s,a)
	const x=terCellX(L,c)
	const y=terCellY(L,r)
	// NOTE 2026-11 : DE RETOUR, comme l'Aventure et l'Arcade ; REVENANT se dit à la chute (plaGhostify) ;
	// 2.12.1 : un cran plus haut, même case.
	a.popup(x,y - L.cell * 1.5,'DE RETOUR',a.players[o].color)
	a.burst(x,y,a.players[o].color,24)
	rulSfx(s,a,'power')
}

// A7 : les noircis du tour deviennent revenants au point du liseré le plus proche. by : qui a pris la vie (personne
// pour soi, pierre, dalle) ; key (outKey) distingue une chute neuve de la fiche d'un revenu.
function plaGhostify(s,a) {
	// Revenants « Sans » (Q2-10) : aucune fiche, l'éliminé reste dehors.
	if (!arcGhostCfg(a)) return
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		const old=s.plaGhost[id]
		if (!p || p.alive || (old && old.key === p.outKey)) continue
		s.plaGhost[id]={ t: arcRimNear(s,p.c,p.r),cd: 0,used: !!(old && old.used),by: p.outBy !== id ? p.outBy : NO_OWNER,
			steps: 0,told: !!(old && old.told),key: p.outKey,w: REVENANT_TURNS[a.opt.revenants] || REVENANT_TURNS.normal }
		// Décision du propriétaire (2026-11-29) : le mot REVENANT s'élève de la case de la chute, dans tous les modes.
		const L=terLayout(s,a)
		if (a.players[id]) a.popup(terCellX(L,p.c),terCellY(L,p.r) - L.cell / 2,'REVENANT',a.players[id].color)
	}
}

// Pas par tour (idée 40, option `pas`, 2 à 4, sinon START_MOVES), comme rulPlayer ; lu par le dessin.
function plaMoves(a) {
	return typeof a.opt.pas === 'number' ? a.clamp(mRound(a.opt.pas),2,4) : START_MOVES
}


// A8 : FACE A FACE, une fois, à deux vivants d'une partie commencée à 3 ou plus ; pseudos 2 s (drwDuelNames).
// NOTE 2026-11 : pas de pouls de la mèche au Plateau : sans horloge de manche il battrait des minutes, et le blip y
// dit déjà un appui refusé (C8).
function plaDuelCheck(s,a) {
	const alive=rulAlive(s)
	if (s.plaDuel || a.players.length < 3 || alive.length !== 2 || arcMates(a,alive[0],alive[1])) return
	s.plaDuel={ t: rulSteps(DUEL_NAMES_SECONDS) }
	metQueue(s,'FACE A FACE',rulFxColor('band'))
}

// A8 : coup de grâce, 1 s de ralenti sur le dernier noirci avant le rideau ou le salut ; DOUBLE KO si personne ne
// reste et que deux au moins tombent. NOTE 2026-11 : l'attente donnée à a.endTurn ne s'allonge pas après coup ; le
// ralenti tient dans l'état, le miroir le rejoue.
function plaSlowStart(s,a,fell) {
	let v=-1
	for (let k=0; k < fell.length; k++) if (s.pl[fell[k]] && !s.pl[fell[k]].alive) v=fell[k]
	if (v < 0) return
	const alive=rulAlive(s)
	const ko=alive.length === 0 && fell.length >= 2
	// En camps, le vainqueur est un debout du seul camp restant (Q2).
	const won=alive.length > 0 && arcGroups(a,alive) === 1 ? alive[0] : NO_OWNER
	s.plaSlow={ t: PLA_SLOW,c: s.pl[v].c,r: s.pl[v].r,winner: won,ko: ko }
	if (ko) metQueue(s,'DOUBLE KO',rulFxColor('bad'))
}

function plaCloseResolve(s) {
	s.plaRes=null
	if (s.phase === PH_RESOLVE) s.phase=PH_PLAY
}

// Sûreté : finit une fin de tour restée ouverte si un tour commence avant la fin de l'animation.
function plaRushResolve(s,a) {
	for (let guard=0; s.plaRes && guard < WAVE_GUARD + 2; guard++) {
		s.plaRes.next=s.plaRes.t
		s.plaRes.end=0
		plaResolveStep(s,a)
	}
	plaCloseResolve(s)
}

// Fin de partie (C3-038, DESIGN §4.5) : un en jeu ou moins ; à deux humains ou plus, les robots saluent dès qu'il ne
// reste qu'un humain ; un humain seul contre des robots perd en tombant ; robots entre eux : dernier debout.
// NOTE 2026-12 (Q2) : en camps, fin quand un seul camp (ou personne) reste debout ; pas de salut, les robots
// d'appoint du salon sont des coéquipiers à part entière.
function plaCheckEnd(s,a) {
	const alive=rulAlive(s)
	if (arcSideOf(a,0) >= 0) {
		if (arcGroups(a,alive) > 1) return
		s.sideWin=alive.length > 0 ? arcSideOf(a,alive[0]) : -1
		plaFinish(s,a)
		return
	}
	const humans=alive.filter((id)=>!a.players[id].bot).length
	const bots=alive.length - humans
	if (s.plaHumans >= 2 && humans <= 1 && bots > 0) {
		// NOTE 2026-11 : le BILAN s'ouvrait aussitôt, sous l'annonce du salut qui le barrait ; le salut a ses 2,5 s.
		plaSalute(s,a,alive)
		s.plaLive=false
		s.plaSaluteT=rulSteps(PLA_SALUTE_SECONDS)
	} else if ((s.plaHumans === 1 && humans === 0) || alive.length <= 1) plaFinish(s,a)
}

// Les robots se retirent ensemble, ex aequo, dans une suie dorée ('salute' au lieu de 'soot'), derrière l'humain qui
// reste. NOTE 2026-11 : le MATLAB ne les classait pas (C3-039, C3-074, Z3-04) ; ici ils entrent au classement.
// NOTE 2026-11 : s'il reste un humain, les robots ont survécu à la résolution qui finit, mais rulEliminate les
// rangeait ex aequo avec ses noircis (même s.n) : ils passent devant d'un rang (p.out, lu par rulRankFinish). Si les
// derniers humains tombent ensemble, égalité du MATLAB (C3-108) : une IA ne gagne jamais une partie d'humains, les
// robots retirés (out = 0) se rangent derrière tous les humains.
function plaSalute(s,a,alive) {
	const before=s.order.length > 0 ? s.pl[s.order[s.order.length - 1]].out : 0
	const humanLeft=alive.some((id)=>!a.players[id].bot)
	for (let k=0; k < alive.length; k++) {
		const id=alive[k]
		if (!a.players[id].bot) continue
		rulEliminate(s,a,id)
		s.pl[id].out=humanLeft ? before + 1 : 0
		const f=s.fx[s.fx.length - 1]
		if (f && f.k === 'soot' && f.p === id) f.k='salute'
	}
	metQueue(s,PLA_SALUTE,rulFxColor('band'))
}

// Fin de partie par metSettle (RACCORDS 1 et 10). NOTE 2026-11 : ni metAwards, que metSettle donne déjà, ni phase ou
// minuterie posées à la main : le BILAN appartient à la méta.
// NOTE 2026-11 : le rideau de pierres du MATLAB (C3-043 à C3-049, C3-114) manquait : 1 s de pause, puis les deux
// fronts d'A2 couvrent le plateau, sauf les survivants. Purement visuel (C3-046), la grille ne change pas ; le BILAN
// s'ouvre à sa fin (plaUpdate).
function plaFinish(s,a) {
	Object.assign(s,{ plaLive: false,plaRes: null,plaReach: [],plaQueue: [] })
	const cells=plaCurtainCells(s)
	s.curtain={ cells: cells,t: 0,end: rulSteps(PLA_CURTAIN_PAUSE) + cells.length }
}

// Cases du rideau, dans l'ordre des pierres du socle (rulStoneCell, un front par image de la cour, A2) dès la
// prochaine : ni pilier, ni pierre, ni doublon (les fronts se croisent au centre), ni survivant.
// NOTE 2026-11 : un seul passage sur la suite, plutôt que rulStoneNext par case, qui la reprend du début.
function plaCurtainCells(s) {
	const out=[]
	const total=s.cols * s.rows
	for (let j=s.spiral,guard=0; guard < total * 8 && out.length < total; j++,guard++) {
		const i=rulStoneCell(s,j)
		if (i < 0) break
		if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE || out.includes(i)) continue
		const c=i % s.cols
		const r=(i - c) / s.cols
		if (s.pl.some((p)=>p && p.alive && p.c === c && p.r === r)) continue
		out.push(i)
	}
	return out
}

// ===== Lot 6 : sens tiré (A22), tour de table des tapis (A19), chrono qui ne compte que la réflexion (A23) =====
// Carte SENS du début de manche (s.plaSensT ; sens dans s.plaDir), lue par le dessin.
const PLA_SENS_SECONDS=2
// A23 : quelques pas sans rien à jouer gardent le gel : une croix tenue ne relâche pas le chrono entre deux pas
// (chaque gel et dégel redit le tour à l'hôte et aux téléphones).
const PLA_HOLD_GRACE=3

// A22 : sens de la rotation tiré par le noyau, 1 ou -1 ; 1 sans turn.order 'random'.
function plaDir(a) {
	return a.turn && a.turn.dir === -1 ? -1 : 1
}

// Rang de id au tour de table, dans le sens du tour depuis le premier de la manche.
function plaSeat(s,a,id) {
	const n=a.players.length
	return (((plaPos(a,id) - plaPos(a,s.plaFirst)) * plaDir(a)) % n + n) % n
}

// Camps (Q2, SDK v1.10) : ordre des places du noyau, A1, B1, A2, B2… (chaque camp par id), ou null chacun pour soi
// (ordre des id). plaPos : rang de id dans cet ordre ; plaNextOf : le joueur k crans après id dans le sens du tour
// (m-ia le lit au lieu de compter sur les id).
function plaSeq(a) {
	const A=[]
	const B=[]
	for (let id=0; id < a.players.length; id++) {
		const k=arcSideOf(a,id)
		if (k === 0) A.push(id)
		else if (k === 1) B.push(id)
	}
	if (A.length === 0 || A.length !== B.length) return null
	const out=[]
	for (let k=0; k < A.length; k++) out.push(A[k],B[k])
	return out
}
function plaPos(a,id) {
	const q=plaSeq(a)
	return q ? q.indexOf(id) : id
}
function plaNextOf(a,id,k) {
	const n=a.players.length
	const pos=((plaPos(a,id) + k * plaDir(a)) % n + n) % n
	const q=plaSeq(a)
	return q ? q[pos] : pos
}

// Camps : coéquipiers en coins opposés (terSideSeats), places tournées dans chaque camp d'un cran tiré par
// metRotateCran (idée 59a), une fois avant le premier tour (gameInit a placé chacun par terSeats). Rien hors camps.
function plaSideSeat(s,a) {
	if (!terSideSeats(s,a,0)) return
	const seatsOf=(c)=>terSideSeats(s,a,c)
	const seat=seatsOf(metRotateCran(s,a,a.players.length,seatsOf))
	s.seat=seat
	for (let id=0; id < s.pl.length; id++) {
		const sp=s.spawns[seat[id] % s.spawns.length]
		Object.assign(s.pl[id],{ c: sp[0],r: sp[1],x: sp[0],y: sp[1] })
	}
}

// Lot 6 : s.plaFirst premier joueur de la manche, s.plaPrev celui du tour d'avant, s.plaDir sens lu à chaque tour
// (dessin, robots, miroir), s.plaSensT carte SENS, s.plaBelt tapis { t, k (0 à 1), from : [genre 'p' ou 'b', id, c,
// r] des portés, moves de rulBeltStep }, s.plaBeltIn tours avant le prochain mouvement, s.plaHeld gel demandé,
// s.plaIdle pas sans rien à jouer.
function plaTableInit(s) {
	Object.assign(s,{ plaRush: false,plaFirst: -1,plaPrev: -1,plaDir: 1,plaSensT: 0,plaBelt: null,plaBeltIn: 0,
		plaHeld: false,plaIdle: 0 })
}

// Un tour s'ouvre ou se ferme : les tapis finissent sur-le-champ ; le noyau a déjà dégelé le chrono.
function plaTableStop(s) {
	plaBeltDone(s)
	s.plaHeld=false
	s.plaIdle=0
}

// Début d'un tour : le premier de la manche montre la carte SENS ; ensuite, la main qui revient au premier de la
// rotation ou le dépasse (un éliminé ne la reprend plus) ferme un tour de table, les tapis avancent.
function plaTableStart(s,a) {
	plaTableStop(s)
	if (!s.plaLive) return
	const id=s.plaCur
	s.plaDir=plaDir(a)
	if (s.plaFirst < 0) {
		s.plaFirst=id
		s.plaPrev=id
		s.plaSensT=rulSteps(PLA_SENS_SECONDS)
		// NOTE 2026-12 (lot 1, idée 9) : une seule manche au Plateau ; se nomment la cour tirée par la Tournée
		// (terCourPick) et la classique jouée à la place d'une cour injuste à cet effectif (s.courMiss).
		if (a.opt.cour === COUR_TURN || s.courMiss) metQueue(s,terCourName(s.cour),rulFxColor('band'))
		return
	}
	const wrap=plaSeat(s,a,id) <= plaSeat(s,a,s.plaPrev)
	s.plaPrev=id
	if (wrap) plaBeltGo(s,a)
}

// A19 : les tapis avancent d'une case (rulBeltStep : joueurs, pétards, butin, LIVRAISON), chrono gelé (A23). Tout est
// déjà sur sa case ; joueurs et pétards y glissent en un pas (x, y), le butin au dessin (s.plaBelt.moves, k).
// NOTE 2026-11 : pétards et butin sautaient d'une case quand les joueurs glissaient ; on ne voyait pas ce qui avançait.
function plaBeltGo(s,a) {
	if (!s.belt) return
	const moves=rulBeltStep(s,a,'pbi')
	if (!isArr(moves) || moves.length === 0) return
	const from=[]
	for (let k=0; k < moves.length; k++) {
		const m=moves[k]
		const f=[m.k,m.k === 'b' && s.bombs[m.id] ? s.bombs[m.id].id : m.id,m.from % s.cols,mFloor(m.from / s.cols)]
		if (plaBeltObj(s,f)) from.push(f)
	}
	s.plaBelt={ t: 0,k: 0,from: from,moves: moves }
	plaBeltPose(s,s.plaBelt,0,PLA_STEP)
	plaHoldSync(s,a)
}

// Objet porté d'une entrée [genre, id, c, r] de s.plaBelt.from, ou null (butin) ; un pétard par b.id, son indice
// dans s.bombs pouvant changer.
function plaBeltObj(s,f) {
	if (f[0] === 'p') return s.pl[f[1]] || null
	return (f[0] === 'b' && s.bombs.find((b)=>b.id === f[1])) || null
}

// Un pas de la carte SENS et de l'animation des tapis (plaUpdate, hors fin de tour).
function plaTableTick(s) {
	if (s.plaSensT > 0) s.plaSensT-=1
	const B=s.plaBelt
	if (!B) return
	B.t+=1
	B.k=mMin(1,B.t / PLA_STEP)
	plaBeltPose(s,B,B.k,mMax(0,PLA_STEP - B.t))
	if (B.t >= PLA_STEP) plaBeltDone(s)
}

function plaBeltDone(s) {
	const B=s.plaBelt
	s.plaBelt=null
	if (B) plaBeltPose(s,B,1,0)
}

// Objets portés au point k (0 à 1) de leur glissade ; anim pour les joueurs.
function plaBeltPose(s,B,k,anim) {
	for (let j=0; j < B.from.length; j++) {
		const f=B.from[j]
		const o=plaBeltObj(s,f)
		if (!o) continue
		o.x=f[2] + (o.c - f[2]) * k
		o.y=f[3] + (o.r - f[3]) * k
		if (f[0] === 'p') o.anim=anim
	}
}

// A19 : dans combien de tours les tapis avancent (1 : à la fin de ce tour ; 0 sans tapis ou avant le premier tour
// joué), pour les pastilles des flèches et les robots. Même réserve qu'A5 pour un téléphone déconnecté.
function plaBeltIn(s,a) {
	if (!s.belt || s.plaFirst < 0 || s.plaCur < 0) return 0
	const ring=plaRing(s,a,false)
	const me=plaSeat(s,a,s.plaCur)
	for (let k=0; k < ring.length; k++) if (plaSeat(s,a,ring[k]) <= me) return k + 1
	return mMax(1,ring.length)
}

// A23 : le chrono ne compte que la réflexion : gelé (a.holdTurn) tant que bouge ce que le joueur ne décide plus (pas,
// glissade, passage, tapis, commandes en file, chute de dalle, Q2-5) ; a.endTurn fige la fin du tour.
// NOTE 2026-11 : aucun pétard ne file au Plateau, rien n'explose hors de la fin du tour : rien d'autre à geler. Le
// noyau borne le gel à 8 s par tour, puis le chrono repart seul.
function plaHoldSync(s,a) {
	const can=s.phase === PH_PLAY && s.plaLive && !a.turn.resolving
	const drop=isArr(s.drops) && s.drops.length > 0
	const busy=can && (!!s.plaMove || !!s.plaBelt || s.plaQueue.length > 0 || drop)
	s.plaIdle=busy ? 0 : mMin(s.plaIdle + 1,PLA_HOLD_GRACE + 1)
	const want=busy || (can && s.plaHeld && s.plaIdle <= PLA_HOLD_GRACE)
	if (want === s.plaHeld) return
	s.plaHeld=want
	a.holdTurn(want)
}

// ===== Arcade (temps réel, match de manches) : déplacement fluide, poussée, revenants, mort subite, manches =====
// DESIGN §6. Positions en cases, temps en pas de 1/60 s. Le noyau tient le match : round(s, a) prépare chaque
// manche, metRoundEnd la clôt ; ce qui court sur le match (titres, revenus) vit dans s.arc.
// NOTE 2026-11 : tout son passe par rulSfx (budget du socle, H2) : a.sfx à chaque geste dépassait 8 sons par seconde.

// Croix : en deçà, neutre (un pouce qui repose ne fait pas marcher).
const ARC_DEAD_ZONE=0.35
// Aide aux coins : guidé dans un couloir à moins de 40 % de case de son axe (DESIGN §6).
const ARC_ALIGN=0.4
// Glace : part de l'écart de vitesse rattrapée par pas ; sous ARC_ICE_STOP (cases/s), la glissade s'arrête.
const ARC_ICE_GRIP=0.045
const ARC_ICE_STOP=0.3
// Poussée : le pétard file jusqu'au premier obstacle. NOTE 2026-12 (demande du propriétaire, 2026-12-14 : « jusqu'au
// prochain mur ») : plus de course de 5 + 2 × (poussée - 1) cases ; chaque POUSSEE de plus ne change que la vitesse.
// ARC_PUSH_CELLS n'est qu'une borne de sûreté, plus longue que toute cour : au billard des passages (A11), la mèche
// finit la course.
const ARC_PUSH_CELLS=99
// Revenants (T11) : vitesse sur le liseré, premier lancer, pétard lancé (recharge : REVENANTS, 00-tete).
const ARC_GHOST_SPEED=4.5
const ARC_GHOST_FIRST=3
const ARC_GHOST_THROW_SPEED=9
const ARC_GHOST_THROW_CELLS=5
const ARC_GHOST_RANGE=2
// NOTE 2026-12 (demande du propriétaire) : on pousse en marchant contre un pétard, à ARC_PUSH_REACH case du centre
// de sa case ; plus de bouton pour pousser ni arrêter (l'amorti d'A13 est parti avec B).
const ARC_PUSH_REACH=0.1
// Couronne (A9) : prime de qui retire sa dernière vie au seul meneur des manches gagnées.
const ARC_BOUNTY=25
// Duel (A8) : pouls de la mèche toutes les 0,5 s, puis 0,35 s sous 10 s de manche.
const ARC_PULSE_SECONDS=0.5
const ARC_PULSE_FAST_SECONDS=0.35
const ARC_PULSE_FAST_LEFT=10
// Téléphone (C5, B8 ; a.tell, 20 caractères) : commandes à chaque manche (A seul, on pousse en marchant), revenant
// à la chute (pas d'a.eliminate en Arcade), retour en jeu, élimination sans revenant.
const ARC_TELL_PAD='A POSE UN PETARD'
const ARC_TELL_GHOST='TU ES UN REVENANT'
const ARC_TELL_BACK='DE RETOUR EN JEU'
const ARC_TELL_OUT='TU ES ELIMINE'
// NOTE 2026-12 (idée 9) : Tournée des cours. Le dernier choisit la cour suivante dans une pause du jeu (la carte de
// manche du noyau fige update et la manette) ; après 6 s, la cour surlignée. Q3 : trois cours au plus, pour choisir
// en 6 s et lire de loin. Retouche (d) du 2026-12-13 : pause pour un humain présent seul ; sinon, le tirage aussitôt.
const ARC_PICK_SECONDS=6
const ARC_PICK_OFFERS=3
const ARC_PICK_REPEAT=rulSteps(0.3)
const ARC_TELL_PICK='CHOISIS LA COUR'
// A lu après 0,5 s : un A martelé en fin de manche ne valide pas la cour tirée.
const ARC_PICK_GUARD=rulSteps(0.5)
// NOTE 2026-12 (idée 25) : plus de fin au compte des vies. L'intervalle des pierres perd un pas toutes les 4 chutes,
// jusqu'à 10 : spirale de 17 × 11 couverte avant 120 s, ombres vues 33 pas (> STONE_MARK_MIN_SECONDS) : on fuit.
const ARC_STONE_ACCEL=4
const ARC_STONE_EVERY_MIN=10
// ===== Lot 2 : règle de manche (idée 14), Feu nourri (15), La Bannière (17), Revanche éclair (24), Q2-3, Q2-6 =====
// Noms à l'écran (G1, 14 caractères au plus) ; DERNIER DEBOUT ne se dit que tirée (`tirage`).
const ARC_REGLE_NAMES={ classique: 'DERNIER DEBOUT',feu: 'FEU NOURRI',banniere: 'LA BANNIERE' }
// Compteurs (s.sparks, s.banner) et touches : 20-regles.js ; l'Arcade tire la règle (s.arc.regle), règle la durée et
// clôt la manche. Feu nourri : 3 minutes au score, sans élimination ni pierres (idée 15).
const ARC_FEU_SECONDS=180
// La Bannière : gagnée quand son porteur (avec son camp) l'a tenue RUL_FLAG_WIN s en tout (s.banner.need, en pas).
const ARC_BANNER_WIN=RUL_FLAG_WIN
// Revanche éclair (Q2-7) : 60 s, une vie et départ armé pour tous (rulPlayer), pierres tôt (rulDeadline), plus
// petite cour juste ; « REVANCHE » tient dans les 14 caractères d'a.announce.
const ARC_REV_SECONDS=60
const ARC_REV_NAME='REVANCHE'
// Q2-3 : couronne pleine 3 s au début de manche et aux annonces, puis un contour (ni acharnement ni cible fixe).
const ARC_CROWN_FULL=3 * FPS
// Plaque de la règle au dessin (s.ruleCard, pas restants), hors carte « MANCHE n » du noyau.
const ARC_RULE_CARD=2 * FPS
// Q2-3 : points de rang de manche (1er, 2e, 3e ; 0 au-delà) : ils départagent à manches égales.
const ARC_RANK_PTS=[3,2,1]
// Q2-6 : un A sans effet (stock vide, pétard sous soi) gardé 6 pas : un pétard revenu au stock se pose aussitôt.
const ARC_A_BUFFER=6
// Titres de fin (T9) [texte, mesure du match, seuil], dans l'ordre de distribution. REGICIDE (A9) puis DEFI RELEVE :
// le défi réussi passe avant les autres (A14). Q2-3 : VENGEANCE, titre sans points (A10), précède REVENANT qu'elle
// précise. Q2-13 : titres tendres dès TEMERAIRE, aucun ne se moque d'un échec (noms de MET_TITLES).
const ARC_TITLES=[
	['REGICIDE','regicide',1],['DEFI RELEVE','dares',1],['ROI DU COMBO','chain',3],['VENGEANCE','revenge',1],
	['REVENANT','backs',1],['BUTEUR','kicked',1],['DEMOLISSEUR','crates',2],
	['TEMERAIRE','self',1],['TETE BRULEE','taken',2],['CURIEUX','bad',1],['COLLECTIONNEUR','picks',2],
	['INTOUCHABLE','clean',1],
].map((t)=>({ text: t[0],stat: t[1],min: t[2] }))
const ARC_MASTER_AT=ARC_TITLES.findIndex((t)=>t.text === 'DEFI RELEVE') + 1

// Fiche d'Arcade d'un pétardier pour la manche : élan (glace), direction, revenant (liseré, recharge), passage
// d'arrivée (pas de rebond au portail opposé), glissade croix lâchée (coast), A gardé (aBuf, Q2-6), éliminé sans
// revenant (none, Revenants « Sans », Q2-10).
function arcSlot() {
	return { v: 0,dx: 0,dy: 1,gt: 0,gcd: 0,portal: -1,coast: false,aBuf: 0,none: false }
}

// Mesures du match d'un joueur (s.pl repart à zéro à chaque manche, rulStartRound) ; tech et style : techniques
// (A10) pour la méta (A17) ; dares : défis relevés (A14).
function arcTotals() {
	return { chain: 0,backs: 0,kicked: 0,crates: 0,self: 0,taken: 0,bad: 0,picks: 0,rounds: 0,lived: 0,
		regicide: 0,dares: 0,style: 0,tech: [] }
}

// Une fois, par init : la première manche est déjà construite (terBuild, rulStartRound du socle).
function arcInit(s,a) {
	const n=a.players.length
	// Lot 2, sur le match : rp, points de rang (Q2-3) ; revUsed, Revanche éclair jouée dans la manche du noyau (Q2-7) ;
	// bounty, prime RÉGICIDE touchée (une par match et par auteur).
	s.arc={ m: [],tot: Array.from({ length: n },arcTotals),stoneT: 0,sudden: false,marks: [],final: null,
		roundsDone: 0,crown: -1,regicideBy: NO_OWNER,rp: new Array(n).fill(0),revUsed: false,
		bounty: new Array(n).fill(false) }
	arcResetRound(s,a)
}

// État de manche, neuf à chaque manche (T6 : chacun repart à égalité). duel : FACE A FACE annoncé ({ t, ids }, A8) ;
// slow : coup de grâce au ralenti ({ t, c, r, winner, ko }) ; kingDown : A BAS LE ROI dit ; pulse : pas avant le
// battement du duel. Idée 25 : stones, chutes de pierres ; camp[id], pas sur la même case (here[id]). Q2-3 :
// crownFull, couronne pleine ; crownAt, pas du départ ou d'A BAS LE ROI (dessin).
function arcResetRound(s,a) {
	const n=a.players.length
	Object.assign(s.arc,{ m: Array.from({ length: n },arcSlot),duel: null,slow: null,kingDown: false,pulse: 0,stoneT: 0,
		sudden: false,marks: [],warned: false,final: null,regicideBy: NO_OWNER,pick: null,stones: 0,
		camp: new Array(n).fill(0),here: new Array(n).fill(-1),crownFull: ARC_CROWN_FULL,crownAt: s.n,as: arcAssists(a) })
	s.ruleCard=0
}

// Q2-16 : qui a choisi la Pose assistée (le SDK repose les aides à chaque manche) ; null si personne.
function arcAssists(a) {
	const as=a.players.map((p)=>isArr(p.assist) && p.assist.includes('pose'))
	return as.includes(true) ? as : null
}

// Durée de la manche en pas (La Bannière : celle d'avant).
function arcRoundSteps(s) {
	return (s.arc && s.arc.revanche ? ARC_REV_SECONDS : rulRule(s) === 'feu' ? ARC_FEU_SECONDS : RT_ROUND_SECONDS) * FPS
}

// Prime RÉGICIDE, une par match et par auteur (Q2-3) : true, et marquée, si `by` n'en a pas touché. Aussi lue par
// rulRegicide (20-regles).
function arcBountyOnce(s,a,by) {
	if (!s.arc || by < 0 || !a.players[by]) return false
	if (!isArr(s.arc.bounty)) s.arc.bounty=new Array(a.players.length).fill(false)
	if (s.arc.bounty[by]) return false
	return (s.arc.bounty[by]=true)
}

// Q2-10 (réglage Revenants, idée 40) : [recharge en s, facteur de vitesse], ou null pour « Sans ».
function arcGhostCfg(a) {
	return a.opt.revenants === REVENANTS_NONE ? null : REVENANTS[a.opt.revenants] || REVENANTS.normal
}

// ===== Lot 2 : camps (Q2, SDK v1.10), règle de manche (idée 14), fin de match (Q2-8) =====

// Camp de id (a.side), -1 chacun pour soi ; arcMates : deux joueurs distincts d'un même camp.
function arcSideOf(a,id) {
	return typeof a.side === 'function' && id >= 0 ? a.side(id) : -1
}
function arcMates(a,i,j) {
	const k=arcSideOf(a,i)
	return i !== j && k >= 0 && k === arcSideOf(a,j)
}

// Règle de la manche, avant rulStartRound. NOTE 2026-12 : une vérité, écrite ici seule, deux lectures : s.rule
// (20-regles, 60-meta ; 'revanche', que rulRule lit comme la classique) et s.revanche ({ ids }, tous) ; en miroir
// s.arc.regle et s.arc.revanche (70-ia, 80-dessin).
function arcRuleSet(s,rule,rev) {
	s.arc.regle=rule
	s.arc.revanche=rev
	s.rule=rev ? 'revanche' : rule
	s.revanche=rev ? { ids: arcIds(s) } : null
}

// Option « Règle de manche » : fixée, ou tirée à chaque manche parmi les trois (`tirage`).
function arcRegleDraw(s,a) {
	const o=a.opt.regle
	if (o === REGLE_DRAW) return REGLES[a.randInt(0,REGLES.length - 1)]
	return REGLES.includes(o) ? o : REGLES[0]
}

// Q2-8 : manches à gagner (option, 1 à 5) et plafond de manches jouées, trois fois plus (9 pour 3, comme la 2.10.0).
// NOTE 2026-12 (2.11.0) : le noyau lit l'option (rounds.option) et la rend dans a.rounds.wins : la même lecture que
// sa carte, son bandeau et la fin du match.
function arcWinsGoal(a) {
	const w=a.rounds ? a.rounds.wins : 0
	return w >= 1 ? w : WINS_DEFAULT
}
function arcRoundsCap(a) {
	return mMin(a.rounds && a.rounds.max ? a.rounds.max : 15,3 * arcWinsGoal(a))
}
function arcDecisive(s,a,id) {
	return a.round >= arcRoundsCap(a) || (id >= 0 && a.roundWins(id) + 1 >= arcWinsGoal(a))
}

// Fin de manche vers la méta : la décisive par metSettle (BILAN, puis a.roundEnd par metFinish), les autres par
// metRoundEnd. Un match déjà réglé (durée du SDK) ne se règle pas deux fois.
function arcEndRound(s,a,winner) {
	const w=winner >= 0 ? winner : null
	if (!arcDecisive(s,a,winner)) metRoundEnd(s,a,w)
	else if (!(s.meta && s.meta.settled)) metSettle(s,a,w)
}

// round vient avant chaque manche ; la première, prête depuis init, remet seulement chacun à sa place (A3). Les
// suivantes retirent leur terrain (T10).
// NOTE 2026-11 : arcSeats passe après terBuild, et non avant comme dit l'avenant (A3) : le type d'une place se lit
// sur les départs, que terBuild retrace (l'option Passages peut les décaler d'une case).
function arcRound(s,a) {
	if (!s.arc) arcInit(s,a)
	// Q2-8 : décisive réglée (BILAN passé, rendue au noyau par metFinish, qui finit le match). Sûreté : si le noyau en
	// ouvrait une autre (plafond 3 × but, qu'il ignore), le match se clôt ici.
	if (s.meta && s.meta.settled) { a.end(); return }
	s.arc.revUsed=false
	if (a.round > 1) { terPickTerrain(s,a); terBuild(s,a) }
	// A19 : terBuild peut céder un tapis tiré sans place à un autre terrain : s.surprise se lit après.
	const surprise=a.round > 1 ? s.surprise : ''
	const band=FX_HEX.band
	arcSeats(s,a)
	// Idée 14 : règle tirée avant rulStartRound, qui en pose le décor ; une Revanche éclair meurt avec sa manche.
	arcRuleSet(s,arcRegleDraw(s,a),false)
	rulStartRound(s,a)
	// Idée 9 : la cour tournante se nomme à chaque manche, avant le terrain surprise ; une cour injuste à cet effectif
	// (s.courMiss, terCourPick) se dit une fois : on joue la classique.
	if (a.opt.cour === COUR_TURN || (a.round === 1 && s.courMiss)) metQueue(s,terCourName(s.cour),band)
	if (surprise !== '' && s.terrain[surprise]) metQueue(s,SURPRISE_NAMES[surprise],band)
	// A19 : Tapis coché sans place (petite grille, sol pris par le terrain surprise) se dit ; à la première manche, les
	// ENJEUX l'écrivent (metGrown).
	const sols=isArr(a.opt.sols) ? a.opt.sols : []
	if (a.round > 1 && sols.includes('tapis') && !s.terrain.belts) metQueue(s,'SANS TAPIS',band)
	if (a.round > 1 && s.phase !== PH_STAKES) s.phase=PH_PLAY
	arcResetRound(s,a)
	// Idée 14 : la règle s'annonce avant le défi ; la classique ne se dit que tirée au sort.
	if (a.opt.regle && a.opt.regle !== REGLES[0]) {
		metQueue(s,ARC_REGLE_NAMES[rulRule(s)],band,3)
		s.ruleCard=ARC_RULE_CARD
	}
	// A14, Q2-2 : le défi dès la manche 2 (une notion à la fois), jamais si le chef l'a coupé.
	if (a.round >= 2 && a.opt.defis !== false) metPickDare(s,a)
	else if (s.dare) { s.dare.k=-1; s.dare.by=-1 }
	arcCrown(s,a)
	// NOTE 2026-12 (Q1-14) : BALLE DE MATCH est la carte du noyau (à une manche du but) ; le jeu ne dit plus que son
	// propre plafond de manches, que le noyau ignore.
	// NOTE 2026-12 (2.12.1) : sa plaque dit ce qui décide (drwRulePlate) ; « ULTIME » seul ne le disait pas.
	if (a.round === arcRoundsCap(a)) { metQueue(s,'ULTIME MANCHE',FX_HEX.bad,3); s.ruleCard=ARC_RULE_CARD }
}

// Couronne (A9) : au seul meneur des manches gagnées, toute la manche ; à personne à égalité en tête ni avant une
// manche gagnée. Le dessin la lit ici, pas les robots.
// NOTE 2026-12 (Q2) : en camps, a.roundWins rend les manches du camp : coéquipiers à égalité, pas de couronne.
function arcCrown(s,a) {
	let best=0
	let lead=-1
	for (let id=0; id < a.players.length; id++) {
		const w=a.roundWins(id)
		if (w > best) { best=w; lead=id } else if (w === best) lead=-1
	}
	s.arc.crown=lead
}

// ===== Places de la manche (A3) =====

// Les places tournent (décision du propriétaire, 2026-11-28) : terSeats suit le tour de la cour, le cran avance d'une
// place par manche depuis un cran tiré : en n manches, chacun a eu chaque place (s.seat[id], rulSeatOf).
// NOTE 2026-11 : à 2, 4 et 8, toutes les places se valent (A3) ; à 3, 5, 6 et 7, la rotation compense si le groupe
// refuse les robots (DESIGN §12).
// NOTE 2026-12 (Q2) : en camps, terSideSeats (null sinon) met les coéquipiers en coins opposés et fait tourner les
// places dans chaque camp. Idée 59a : le cran de départ ne rend à personne sa place d'avant (metRotateCran).
function arcSeats(s,a) {
	const n=a.players.length
	const seatsOf=(c)=>terSideSeats(s,a,c) || terSeats(s,n,c)
	if (a.round <= 1) s.seatOff=metRotateCran(s,a,n,seatsOf)
	s.seat=seatsOf(s.seatOff + a.round - 1)
}

// ===== Déplacement fluide (DESIGN §6) =====

// Case où un pétardier peut entrer : sol sans pétard, sauf celui qu'il a posé sans encore le quitter (`pass`, §4.2).
// Les pétardiers se croisent. NOTE 2026-11 : écart voulu au MATLAB (C2-098 : un joueur y bloquait comme un mur, une
// sortie de passage occupée refusait le saut, C2-037) : en temps réel, bloquer un couloir enferme (DESIGN §12).
function arcCanEnter(s,id,c,r) {
	if (!terIn(s,c,r) || s.grid[terIdx(s,c,r)] !== CELL_FLOOR) return false
	const bi=rulBombAt(s,c,r)
	if (bi >= 0 && s.bombs[bi].pass !== id) return false
	// Q2-16, Pose assistée : sa propre flamme bloque comme un mur (contrepartie, portée plafonnée : 20-regles). Lue dans
	// s.arc.as (arcAssists, à chaque manche) : ici, pas de `a`.
	const f=s.arc && s.arc.as && s.arc.as[id] ? rulFlameAt(s,c,r) : -1
	return f < 0 || s.flames[f].o !== id
}

// Indice dans DIRS du sens voulu, -1 au neutre. En diagonale, l'axe ouvert gagne : on tourne au carrefour sans
// lâcher la croix.
function arcWantedDir(s,id,inp) {
	const p=s.pl[id]
	const ax=mAbs(inp.x) >= ARC_DEAD_ZONE ? (inp.x > 0 ? 0 : 1) : -1
	const ay=mAbs(inp.y) >= ARC_DEAD_ZONE ? (inp.y > 0 ? 2 : 3) : -1
	if (ax < 0 || ay < 0) return ax >= 0 ? ax : ay
	const openX=arcCanEnter(s,id,p.c + DIRS[ax][0],p.r)
	const openY=arcCanEnter(s,id,p.c,p.r + DIRS[ay][1])
	if (openX !== openY) return openX ? ax : ay
	return mAbs(inp.x) >= mAbs(inp.y) ? ax : ay
}

function arcDirIndex(dx,dy) {
	for (let d=0; d < DIRS.length; d++) if (DIRS[d][0] === dx && DIRS[d][1] === dy) return d
	return 2
}

// Avance de `dist` cases vers d : case d'en face (du couloir le plus proche) ouverte, on se recentre en avançant
// (aide aux coins), sinon arrêt au centre de sa case. Rend la distance parcourue (butée sur la glace).
function arcStep(s,id,d,dist) {
	const p=s.pl[id]
	const horiz=DIRS[d][0] !== 0
	const sign=horiz ? DIRS[d][0] : DIRS[d][1]
	const along=horiz ? p.x : p.y
	const across=horiz ? p.y : p.x
	const lane=mRound(across)
	const cell=mRound(along)
	const off=across - lane
	const open=horiz ? arcCanEnter(s,id,cell + sign,lane) : arcCanEnter(s,id,lane,cell + sign)
	let nextAlong=along
	let nextAcross=across
	if (open) {
		const slide=mMin(mAbs(off),dist)
		nextAcross=across - Math.sign(off) * slide
		// Loin de l'axe (plus de 40 % de case), on se recentre d'abord ; près, on glisse en avançant.
		const rest=mAbs(off) > ARC_ALIGN ? dist - slide : dist
		nextAlong=along + sign * rest
	} else if ((cell - along) * sign > 0) {
		nextAlong=along + sign * mMin(dist,mAbs(cell - along))
	}
	if (horiz) { p.x=nextAlong; p.y=nextAcross } else { p.y=nextAlong; p.x=nextAcross }
	return mAbs(nextAlong - along) + mAbs(nextAcross - across)
}

// Arrivée sur une case : ramassage (aussi en glissade, C2-043), dalle à l'arrivée seulement (C2-050), passage vers
// le portail opposé à sortie libre (C2-037, C2-119).
function arcEnterCell(s,a,id,c,r) {
	const p=s.pl[id]
	const m=s.arc.m[id]
	p.c=c
	p.r=r
	rulPick(s,a,id)
	const i=terIdx(s,c,r)
	if (s.floor[i] === FLOOR_TRAP) rulDrop(s,a,c,r)
	if (s.floor[i] !== FLOOR_PASSAGE) { m.portal=-1; return }
	if (m.portal === i) return
	const e=terPortalExit(s,c,r)
	if (e < 0) return
	const ec=e % s.cols
	const er=(e - ec) / s.cols
	if (!terFree(s,ec,er,true)) return
	m.portal=e
	arcWarp(s,a,p,ec,er,12)
	rulPick(s,a,id)
}

// Sortie d'un passage : o (pétardier ou pétard) au centre de (c, r), gerbe de n étincelles et son du saut.
function arcWarp(s,a,o,c,r,n) {
	o.x=o.c=c
	o.y=o.r=r
	const L=terLayout(s,a)
	a.burst(terCellX(L,c),terCellY(L,r),FX_HEX.portal,n)
	rulSfx(s,a,'jump')
}

// Un pas d'un pétardier : sur la glace, l'élan se prend et se perd lentement, on glisse croix lâchée jusqu'à la
// butée (§4.3) ; ailleurs, la vitesse suit la croix. Puis la case la plus proche est tenue.
function arcMove(s,a,id,inp) {
	const p=s.pl[id]
	const m=s.arc.m[id]
	const d=arcWantedDir(s,id,inp)
	const ice=terIce(s,p.c,p.r)
	if (d >= 0) { m.dx=DIRS[d][0]; m.dy=DIRS[d][1]; p.dir=d; arcAutoPush(s,a,id,d) }
	// Idée 17 : le porteur de la Bannière va moins vite (rulSpeedMul, statut voyant, pas une puissance).
	const want=d >= 0 ? p.speed * rulSpeedMul(s,id) : 0
	m.v=ice ? m.v + (want - m.v) * ARC_ICE_GRIP : want
	if (ice && d < 0 && m.v < ARC_ICE_STOP) m.v=0
	// Glissade croix lâchée : un pétard posé maintenant est une GLISSADE (A10).
	m.coast=ice && d < 0 && m.v > 0
	const go=d >= 0 ? d : (m.v > 0 ? arcDirIndex(m.dx,m.dy) : -1)
	if (go >= 0 && m.v > 0) {
		const moved=arcStep(s,id,go,m.v * a.dt)
		if (ice && moved < 1e-6) m.v=0
	}
	// A19 : le tapis porte après la marche (rulBeltCarry) ; on se traverse en marchant, pas porté.
	rulBeltCarry(s,a,id,go,m.v,(c,r,strict)=>{
		return arcCanEnter(s,id,c,r) && (!strict || terPlayerAt(s,c,r) < 0)
	},(d,dist)=>arcStep(s,id,d,dist))
	// Le pétard qu'on vient de poser fait obstacle dès qu'on n'empiète plus sur sa case.
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.pass === id && (mAbs(p.x - b.c) >= 0.95 || mAbs(p.y - b.r) >= 0.95)) b.pass=NO_OWNER
	}
	const nc=mRound(p.x)
	const nr=mRound(p.y)
	if (nc !== p.c || nr !== p.r) arcEnterCell(s,a,id,nc,nr)
}

// Une flamme qui dure (0,45 s) touche qui y entre : en temps réel, on ne traverse pas un souffle.
function arcFlameTouch(s,a,id) {
	const p=s.pl[id]
	if (!p.alive || p.ghost || p.inv > 0) return
	const f=rulFlameAt(s,p.c,p.r)
	if (f >= 0) rulHit(s,a,id,s.flames[f].o)
}

// Pousser en avançant (NOTE 2026-12, demande du propriétaire) : qui a la poussée et marche vers d contre un pétard
// immobile voisin, collé à lui (centre de sa case, axe du couloir), le lance à 6 + 2 × poussée cases/s jusqu'au
// premier obstacle (§6) ; pas celui qu'on chevauche encore (pass). `kick` garde le pousseur (BUTEUR).
function arcAutoPush(s,a,id,d) {
	const p=s.pl[id]
	if (!(p.push > 0)) return
	const dc=DIRS[d][0]
	const dr=DIRS[d][1]
	const c=mRound(p.x)
	const r=mRound(p.y)
	const ahead=dc !== 0 ? (p.x - c) * dc : (p.y - r) * dr
	const off=dc !== 0 ? mAbs(p.y - r) : mAbs(p.x - c)
	if (ahead < -ARC_PUSH_REACH || off > ARC_ALIGN) return
	const bi=rulBombAt(s,c + dc,r + dr)
	if (bi < 0) return
	const b=s.bombs[bi]
	if (b.vx !== 0 || b.vy !== 0 || b.lit >= 0 || b.pass === id || !terFree(s,c + 2 * dc,r + 2 * dr)) return
	const speed=PUSH_BASE_SPEED + PUSH_STEP_SPEED * p.push
	Object.assign(b,{ vx: dc * speed,vy: dr * speed,kick: id,
		left: ARC_PUSH_CELLS,pass: NO_OWNER })
	rulSfx(s,a,'bounce')
}

// Pétards qui filent (poussés, ou lancés par un revenant) de centre en centre de case ; arrêt net au centre au bout
// de leur course ou devant un obstacle (pétardier vivant compris, §6 : terFree) ; une flamme qui dure les allume.
function arcBombsMove(s,a) {
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.vx === 0 && b.vy === 0) continue
		const dc=Math.sign(b.vx)
		const dr=Math.sign(b.vy)
		let dist=(mAbs(b.vx) + mAbs(b.vy)) * a.dt
		for (let guard=0; guard < 4 && dist > 0; guard++) {
			const tc=b.c + dc
			const tr=b.r + dr
			if (!(b.left > 0) || !terFree(s,tc,tr)) { b.x=b.c; b.y=b.r; b.vx=b.vy=0; break }
			const rem=mAbs(tc - b.x) + mAbs(tr - b.y)
			if (dist < rem) { b.x+=dc * dist; b.y+=dr * dist; break }
			b.x=b.c=tc
			b.y=b.r=tr
			// A11 : sur la glace, il ne s'use plus : il va jusqu'à la butée.
			if (!terIce(s,tc,tr)) b.left-=1
			dist-=rem
			if (rulFlameAt(s,tc,tr) >= 0) rulIgnite(s,a,b)
			arcBombWarp(s,a,b)
		}
	}
}

// Billard (A11) : un pétard qui file dans un passage ressort par le portail opposé, sortie libre, même sens et
// vitesse, sans revenir sur ses pas ; b.portal le garde pour PORTAIL (A10).
function arcBombWarp(s,a,b) {
	if (s.floor[terIdx(s,b.c,b.r)] !== FLOOR_PASSAGE) return
	const e=terPortalExit(s,b.c,b.r)
	if (e < 0) return
	const ec=e % s.cols
	const er=(e - ec) / s.cols
	if (!terFree(s,ec,er)) return
	b.portal=true
	arcWarp(s,a,b,ec,er,8)
}

// ===== Revenants (T11) : les éliminés courent sur le liseré et lancent des pétards vers l'intérieur =====
// Le liseré, anneau de cases juste hors de la grille (x de -1 à cols, y de -1 à rows), se parcourt par t dans le sens
// des aiguilles d'une montre depuis le coin haut gauche.

function arcRimLen(s) {
	return 2 * (s.cols + 1) + 2 * (s.rows + 1)
}

// [x, y, côté] du point t du liseré ; côté 0 haut, 1 droite, 2 bas, 3 gauche.
function arcRimPos(s,t) {
	const W1=s.cols + 1
	const H1=s.rows + 1
	if (t < W1) return [-1 + t,-1,0]
	if (t < W1 + H1) return [s.cols,-1 + (t - W1),1]
	if (t < 2 * W1 + H1) return [s.cols - (t - W1 - H1),s.rows,2]
	return [-1,s.rows - (t - 2 * W1 - H1),3]
}

// Point du liseré le plus proche d'une case : le revenant part de sa chute.
function arcRimNear(s,c,r) {
	const W1=s.cols + 1
	const H1=s.rows + 1
	const gaps=[r + 1,s.cols - c,s.rows - r,c + 1]
	let side=0
	for (let k=1; k < gaps.length; k++) if (gaps[k] < gaps[side]) side=k
	return [c + 1,W1 + r + 1,W1 + H1 + (s.cols - c),2 * W1 + H1 + (s.rows - r)][side]
}

// Recharge pleine d'un revenant en secondes, pour la jauge du dessin.
function arcGhostReload(a) {
	return (arcGhostCfg(a) || REVENANTS.normal)[0]
}

// Tout éliminé devient revenant (suie posée par rulEliminate) ; premier pétard après ARC_GHOST_FIRST s, pour que sa
// chute se voie avant sa vengeance. NOTE 2026-11 : B8 (raccord 7) : sans a.eliminate, seul le téléphone lui dit ce
// qu'il est devenu ; posé sur le liseré dès ce pas, il n'est jamais dessiné dans l'arène.
function arcGhostify(s,a) {
	const none=!arcGhostCfg(a)
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		const m=s.arc.m[id]
		const who=a.players[id]
		if (!p || p.alive || p.ghost || !m || m.none) continue
		m.v=0
		// Revenants « Sans » : dehors jusqu'à la manche suivante, dit par son téléphone seul.
		if (none) { m.none=true; if (who) a.tell(who,ARC_TELL_OUT); continue }
		p.ghost=true
		m.gt=arcRimNear(s,p.c,p.r)
		m.gcd=rulSteps(ARC_GHOST_FIRST)
		const pos=arcRimPos(s,m.gt)
		// Décision du propriétaire (2026-11-29) : REVENANT s'élève de la case de la chute, en tout mode.
		const L=terLayout(s,a)
		if (who) a.popup(terCellX(L,p.c),terCellY(L,p.r) - L.cell / 2,'REVENANT',who.color)
		p.x=pos[0]
		p.y=pos[1]
		if (who) a.tell(who,ARC_TELL_GHOST)
	}
}

// Un pas d'un revenant : la croix (projetée sur le bord) le fait courir sur le liseré, A lance un pétard vers
// l'intérieur sur la première case libre de sa ligne, à la recharge du réglage Revenants (arcGhostCfg).
function arcGhostUpdate(s,a,id,inp) {
	const p=s.pl[id]
	const m=s.arc.m[id]
	const len=arcRimLen(s)
	const here=arcRimPos(s,m.gt)
	const tangent=[[1,0],[0,1],[-1,0],[0,-1]][here[2]]
	const along=inp.x * tangent[0] + inp.y * tangent[1]
	const cfg=arcGhostCfg(a) || REVENANTS.normal
	if (mAbs(along) >= ARC_DEAD_ZONE) m.gt=(m.gt + Math.sign(along) * ARC_GHOST_SPEED * cfg[1] * a.dt + len) % len
	const pos=arcRimPos(s,m.gt)
	p.x=pos[0]
	p.y=pos[1]
	const who=a.players[id]
	// NOTE 2026-12 : A seul lance ; B n'a plus d'action en temps réel (controls 'dpad+a').
	const pressed=a.pressed(who,'a')
	// NOTE 2026-11 : un revenant qui appuyait en rechargement n'avait aucun retour (C8).
	if (m.gcd > 0) {
		m.gcd-=1
		if (pressed) rulSfx(s,a,'blip')
		return
	}
	if (!pressed) return
	const inward=[[0,1],[-1,0],[0,-1],[1,0]][pos[2]]
	let c=a.clamp(mRound(pos[0]),0,s.cols - 1)
	let r=a.clamp(mRound(pos[1]),0,s.rows - 1)
	for (let k=0; k < ARC_GHOST_THROW_CELLS; k++) {
		if (terFree(s,c,r) && s.bombs.length < MAX_BOMBS) {
			Object.assign(rulNewBomb(s,c,r,id,ARC_GHOST_RANGE,rulSteps(FUSE_RT)),{ pass: NO_OWNER,ghost: true,
				vx: inward[0] * ARC_GHOST_THROW_SPEED,vy: inward[1] * ARC_GHOST_THROW_SPEED,left: 2 })
			m.gcd=mRound(cfg[0] * FPS)
			const L=terLayout(s,a)
			a.burst(terCellX(L,c),terCellY(L,r),who.color,10)
			rulSfx(s,a,'shoot')
			return
		}
		c+=inward[0]
		r+=inward[1]
		if (!terIn(s,c,r)) return
	}
}

// Flamme sur la case de v, sinon -1. NOTE 2026-11 : -1 aussi sous la pierre du même pas : on n'y revient pas (E12).
function arcFlameOn(s,v) {
	const f=rulFlameAt(s,v.c,v.r)
	return f >= 0 && s.grid[terIdx(s,v.c,v.r)] === CELL_FLOOR ? f : -1
}

// Un revenant dont le pétard élimine quelqu'un prend sa place, avec une vie, une fois par manche (T11). La flamme
// de la case dit qui a frappé (rulSetFlame garde le poseur).
function arcGhostReturns(s,a,before) {
	for (let k=0; k < before.length; k++) {
		const v=s.pl[before[k]]
		if (!v || v.alive) continue
		const f=arcFlameOn(s,v)
		if (f < 0) continue
		const o=s.flames[f].o
		const g=o >= 0 ? s.pl[o] : null
		// Q2 : abattre un coéquipier (feu ami) ne fait jamais revenir.
		if (!g || !g.ghost || g.back || o === before[k] || arcMates(a,o,before[k])) continue
		// NOTE 2026-12 (2.12.1) : retour au strict départ (rulPlayer) ; il gardait ses bonus, que rulGiveBack sème.
		const d=rulPlayer(s,a,o,[v.c,v.r])
		Object.assign(g,{ alive: true,ghost: false,back: true,lives: 1,x: v.c,y: v.r,c: v.c,r: v.r,
			inv: rulSteps(INVULN_RT),cap: d.cap,stock: d.cap,range: d.range,speed: d.speed,push: d.push,
			fuse: d.fuse,mal: [],wild: 0,got: [],out: 0,outKey: -1 })
		s.order=s.order.filter((id)=>id !== o)
		Object.assign(s.arc.m[o],{ v: 0,portal: -1 })
		s.arc.tot[o].backs+=1
		// Une VENGEANCE (la victime l'avait noirci, p.outBy) est déjà nommée là par rulTechScan : pas de second popup.
		// NOTE 2026-11 : DE RETOUR, comme l'Aventure et le téléphone (ARC_TELL_BACK) ; REVENANT se dit à la chute
		// (2.12.1 : même case, un cran plus haut).
		const L=terLayout(s,a)
		const who=a.players[o]
		if (g.outBy !== before[k]) a.popup(terCellX(L,v.c),terCellY(L,v.r) - L.cell * 1.5,'DE RETOUR',who.color)
		a.burst(terCellX(L,v.c),terCellY(L,v.r),who.color,24)
		rulSfx(s,a,'power')
		a.tell(who,ARC_TELL_BACK)
	}
}

// Couronne abattue (A9) : qui retire sa dernière vie au couronné gagne la prime, au score ; pierre ou propre pétard
// ne paient rien. NOTE 2026-11 (A9, A10) : l'auteur est celui de REGICIDE (rulTechScan : pousseur, non poseur).
function arcBounty(s,a,before) {
	const king=s.arc.crown
	const named=s.arc.regicideBy >= 0 ? s.arc.regicideBy : NO_OWNER
	s.arc.regicideBy=NO_OWNER
	if (king < 0 || !before.includes(king) || s.pl[king].alive) return
	const v=s.pl[king]
	let by=named
	if (by < 0) {
		// Couronné entré dans une flamme qui dure : pas de vague ; la flamme garde son tireur (rulSetFlame).
		const f=arcFlameOn(s,v)
		if (f < 0) return
		by=s.flames[f].kick >= 0 ? s.flames[f].kick : s.flames[f].o
	}
	if (by < 0 || by === king || !a.players[by] || arcMates(a,by,king)) return
	// Q2-3 : une prime par match et par auteur (arcBountyOnce, déjà vue par la vague qui l'a nommé, rulRegicide) ; un
	// second régicide ne paie ni ne se nomme.
	if (named < 0 && !arcBountyOnce(s,a,by)) return
	s.arc.tot[by].regicide+=1
	// REGICIDE (A10) : nommé par la vague au-dessus de la case ; la prime s'écrit dessous.
	if (named < 0) rulTechAward(s,a,by,TECH_REGICIDE,v.c,v.r)
	a.addScore(by,ARC_BOUNTY)
	const L=terLayout(s,a)
	a.popup(terCellX(L,v.c),terCellY(L,v.r) + L.cell / 2,'+' + ARC_BOUNTY,a.players[by].color)
	rulSfx(s,a,'power')
	if (!s.arc.kingDown) {
		s.arc.kingDown=true
		s.arc.crownFull=ARC_CROWN_FULL
		s.arc.crownAt=s.n
		metQueue(s,'A BAS LE ROI',a.players[by].color)
	}
}

// Mort subite (§4.4, T8) : à 75 % de la manche (10 s plus tôt par MORT SUBITE ramassée), pierres en spirale (A2,
// rulStone), annoncées 3 s avant. NOTE 2026-11 : un tiers des manches finissaient nulles ; pas de pierre
// en grâce, et celle qui noircirait tous les survivants attend (la fin départage aux vies).
// NOTE 2026-11 (A1) : chaque case, la première aussi, est ombrée 1,05 s avant sa pierre (stoneT, rulStoneWarned).
function arcSudden(s,a) {
	const every=arcStoneEvery(s)
	if (!s.arc.warned && s.n >= s.deadline - rulSteps(STONE_WARN_SECONDS)) {
		s.arc.warned=true
		metQueue(s,'MORT SUBITE',FX_HEX.bad)
	}
	if (!s.arc.sudden) {
		// Un intervalle dure every + 1 pas (recharge, chute) : le rythme que lit rulStoneWarned.
		const lead=STONE_WARN * (every + 1)
		if (s.n < s.deadline - lead) return
		s.arc.sudden=true
		s.arc.stoneT=lead
	}
	arcStoneMarks(s)
	if (s.arc.stoneT > 0) { s.arc.stoneT-=1; return }
	const head=s.arc.marks[0]
	if (!head) return
	// Ombre trop récente pour être fuie (spirale dérangée, échéance avancée) : la pierre attend un intervalle (A1).
	if (s.n - head.n < rulSteps(STONE_MARK_MIN_SECONDS)) { s.arc.stoneT=every; return }
	if (arcStoneWouldTie(s,head.i)) return
	rulStone(s,a)
	s.arc.stones=(s.arc.stones || 0) + 1
	s.arc.stoneT=arcStoneEvery(s)
}

// Idée 25 : s.arc.camp, mesure pour rulCamp et le dessin ; un revenant ne campe pas.
function arcCamp(s) {
	if (!s.arc.camp) { s.arc.camp=[]; s.arc.here=[] }
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		const i=p && p.alive && !p.ghost ? terIdx(s,p.c,p.r) : -1
		s.arc.camp[id]=i >= 0 && i === s.arc.here[id] ? (s.arc.camp[id] || 0) + 1 : 0
		s.arc.here[id]=i
	}
}

// Idée 25 : pas entre deux pierres, sans le pas de chute (rulStoneWarned et le dessin l'ajoutent).
function arcStoneEvery(s) {
	const base=rulSteps(RT_STONE_SECONDS)
	const k=s.arc ? mFloor((s.arc.stones || 0) / ARC_STONE_ACCEL) : 0
	return mMax(ARC_STONE_EVERY_MIN,base - k)
}

// Pas de la première ombre de chaque case (s.arc.marks, ordre des chutes) : ce que voit l'écran, droit de la pierre.
function arcStoneMarks(s) {
	const old=s.arc.marks
	s.arc.marks=rulStoneWarned(s).map((w)=>{
		let since=s.n
		for (let j=0; j < old.length; j++) if (old[j].i === w.i) since=old[j].n
		return { i: w.i,n: since }
	})
}

// La pierre de la case i (tête des ombres) écraserait-elle tous les survivants (deux au moins) ?
function arcStoneWouldTie(s,i) {
	const alive=rulAlive(s)
	if (alive.length < 2) return false
	return alive.every((id)=>terIdx(s,s.pl[id].c,s.pl[id].r) === i)
}

// FACE A FACE (A8) : deux debout, une annonce par manche, pseudos DUEL_NAMES_SECONDS (duel.t), puis pouls de la
// mèche, plus vite sous 10 s ; texte et son seuls. NOTE 2026-11 : pas à 2, duel dès le départ.
function arcDuel(s,a) {
	const d=s.arc.duel
	const alive=rulAlive(s)
	if (!d) {
		if (alive.length !== 2 || a.players.length < 3 || arcMates(a,alive[0],alive[1])) return
		s.arc.duel={ t: rulSteps(DUEL_NAMES_SECONDS),ids: alive }
		metQueue(s,'FACE A FACE',FX_HEX.band)
		return
	}
	if (d.t > 0) { d.t-=1; return }
	// Un revenant revenu rompt le duel : pouls muet tant qu'ils sont plus de deux.
	if (alive.length !== 2) return
	s.arc.pulse-=1
	if (s.arc.pulse > 0) return
	const fast=s.n >= arcRoundSteps(s) - ARC_PULSE_FAST_LEFT * FPS
	s.arc.pulse=mRound((fast ? ARC_PULSE_FAST_SECONDS : ARC_PULSE_SECONDS) * FPS)
	rulSfx(s,a,'blip',fast ? 2 : 1)
}

// Groupe de id : un par camp en camps (Q2), un par joueur sinon.
function arcGroup(a,id) {
	const side=arcSideOf(a,id)
	return side >= 0 ? 'c' + side : 'p' + id
}

// Nombre de groupes parmi ids : la manche se joue tant qu'il en reste deux.
function arcGroups(a,ids) {
	const seen=[]
	for (const id of ids) if (!seen.includes(arcGroup(a,id))) seen.push(arcGroup(a,id))
	return seen.length
}

// Meilleur groupe parmi ids pour val (somme du camp en camps) : son premier id, ou -1 à égalité en tête (nulle).
function arcBest(a,ids,val) {
	const sum={}
	const rep={}
	const keys=[]
	for (let k=0; k < ids.length; k++) {
		const g=arcGroup(a,ids[k])
		if (rep[g] === undefined) { rep[g]=ids[k]; sum[g]=0; keys.push(g) }
		sum[g]+=val(ids[k])
	}
	let best=-1
	let peak=-Infinity
	let tie=false
	for (let k=0; k < keys.length; k++) {
		const v=sum[keys[k]]
		if (v > peak) { peak=v; best=rep[keys[k]]; tie=false } else if (v === peak) tie=true
	}
	return tie ? -1 : best
}

function arcIds(s) {
	return Array.from({ length: s.pl.length },(u,id)=>id)
}

// Le seul debout (ou camp), sinon le plus de vies parmi les debout (en camps : de debout, puis de vies) ; -1 : nulle.
function arcLeader(s,a,alive) {
	return arcBest(a,alive,(id)=>1000 + s.pl[id].lives)
}

// La Bannière (idée 17) : pas tenus par id (s.banner.held, 20-regles) ; 0 sans bannière.
function arcBannerHeld(s,id) {
	return s.banner && isArr(s.banner.held) ? s.banner.held[id] || 0 : 0
}

// Le porteur, s'il (avec son camp) l'a tenue s.banner.need pas en tout ; sinon -1.
function arcBannerWinner(s,a) {
	const B=s.banner
	const by=B && B.by >= 0 ? B.by : -1
	if (by < 0 || !s.pl[by] || !s.pl[by].alive) return -1
	let sum=0
	for (let id=0; id < s.pl.length; id++) if (id === by || arcMates(a,id,by)) sum+=arcBannerHeld(s,id)
	return sum >= (B.need > 0 ? B.need : ARC_BANNER_WIN * FPS) ? by : -1
}

// Fin de manche (§4.5, A8) : une vague laisse au plus un debout (un camp) : coup de grâce au ralenti (s.arc.slow),
// que clôt arcUpdate ; au bout du temps, le plus de vies l'emporte, l'égalité est nulle.
// NOTE 2026-11 : une nulle ne vient plus que de derniers tombés dans la même vague (DOUBLE KO).
// NOTE 2026-12 (lot 2) : Feu nourri finit au chrono, au plus d'étincelles (rulScoreWinner, par camp). La Bannière
// tenue assez longtemps gagne aussitôt ; au chrono, le temps tenu départage.
function arcCheckEnd(s,a,before) {
	if (s.ranked || s.arc.slow) return
	const alive=rulAlive(s)
	const timeUp=s.n >= arcRoundSteps(s)
	const rule=rulRule(s)
	if (rule === 'feu') {
		if (timeUp) arcCloseRound(s,a,rulScoreWinner(s,a))
		return
	}
	const flag=rule === 'banniere' ? arcBannerWinner(s,a) : -1
	if (flag >= 0) { arcCloseRound(s,a,flag); return }
	if (arcGroups(a,alive) > 1 && !timeUp) return
	const fallen=before.filter((id)=>!s.pl[id].alive)
	if (arcGroups(a,alive) > 1 || fallen.length === 0) {
		const held=rule === 'banniere' ? arcBest(a,arcIds(s),(id)=>arcBannerHeld(s,id)) : -1
		arcCloseRound(s,a,held >= 0 ? held : arcLeader(s,a,alive))
		return
	}
	let c=0
	let r=0
	for (let k=0; k < fallen.length; k++) { c+=s.pl[fallen[k]].c; r+=s.pl[fallen[k]].r }
	const ko=alive.length === 0 && fallen.length > 1
	s.arc.slow={ t: rulSteps(SLOW_SECONDS),c: mRound(c / fallen.length),r: mRound(r / fallen.length),
		winner: arcLeader(s,a,alive),ko: ko }
	if (ko) metQueue(s,'DOUBLE KO',FX_HEX.bad)
	arcHighlight(s,a,fallen,s.arc.slow.winner)
}

// L3-48 (v1.11) : le KO qui décide du match se revoit au ralenti, seul appel du jeu (interfaces-jeu). Le label nomme
// le coup pour son auteur, jamais l'échec de la victime (T21) ; sans auteur (piège, pierre, son pétard, feu ami), by
// vaut null. Effet du SDK, hors de l'état.
const ARC_HL={ souffle: 'COUP DE GRACE',chaine: 'CHAINE DECISIVE',pierre: 'MORT SUBITE',piege: 'PIEGE FATAL',
	campe: 'PETARD SURPRISE' }
function arcHighlight(s,a,fallen,winner) {
	if (typeof a.highlight !== 'function' || !arcDecisive(s,a,winner)) return
	const b=s.blameLast
	const who=b && fallen.includes(b.qui) ? b.qui : fallen[fallen.length - 1]
	const cause=b && b.qui === who ? b.cause : ''
	const by=cause && b.par >= 0 && b.par !== who && a.players[b.par] && !rulMate(s,b.par,who) ? b.par : -1
	const label=by >= 0 ? ARC_HL[cause] || ARC_HL.souffle : cause !== 'souffle' && cause !== 'chaine' &&
		ARC_HL[cause] || 'DERNIER DEBOUT'
	a.highlight({ who: a.players[who],by: by >= 0 ? a.players[by] : null,label: label })
}

// Clôt la manche : classement (rulRankFinish : survie, ou compteur de la règle) et +25 aux survivants, points de rang
// (Q2-3), fin vers la méta (arcEndRound : BILAN d'abord pour la décisive, §7.2), puis titres ; s.arc.final : issue
// pour le dessin. Q2-7 : une nulle se rejoue d'abord, une fois.
function arcCloseRound(s,a,winner) {
	if (winner < 0 && arcRevancheStart(s,a)) return
	rulRankFinish(s,a)
	arcRankPoints(s,a)
	arcAccumulate(s,a)
	if (winner >= 0) {
		const L=terLayout(s,a)
		a.burst(terCellX(L,s.pl[winner].x),terCellY(L,s.pl[winner].y),a.players[winner].color,30)
	}
	s.arc.final={ winner: winner,side: winner >= 0 ? arcSideOf(a,winner) : -1 }
	// Idée 9 : cour tournante, le dernier choisit la suivante avant que le noyau l'enchaîne ; l'ordre n'importe aux
	// titres qu'à la décisive, sans choix.
	if (!arcPickStart(s,a,winner)) arcEndRound(s,a,winner)
	arcAwards(s,a)
}

// Q2-3 : 3, 2, 1, 0 points par rang de manche (s.rank, toute règle : Q3 a), au score (le noyau y départage les
// manches égales) et dans s.arc.rp (choisisseur de la Tournée, Q3 f).
function arcRankPoints(s,a) {
	if (!isArr(s.arc.rp)) s.arc.rp=new Array(a.players.length).fill(0)
	for (let id=0; id < s.pl.length; id++) {
		const pts=ARC_RANK_PTS[(s.rank[id] || 0) - 1] || 0
		if (pts <= 0 || !a.players[id]) continue
		s.arc.rp[id]+=pts
		a.addScore(id,pts)
	}
}

// ===== Revanche éclair (idée 24, Q2-7) =====
// NOTE 2026-12 : la nulle se rejoue dans la même manche du noyau (aucun a.roundEnd) : rounds.max, mises et cagnotte
// n'en voient rien. Une fois par manche : nulle encore, elle ne compte pour personne. Règles (1 vie, départ armé,
// sans objet, pierres tôt) : rulRev, 20-regles.js.

// Surface en cases de la cour id (sa carte, ou la classique à cet effectif et ce mode).
function arcCourArea(s,a,id) {
	const k=a.maps && a.maps[id] ? a.maps[id].rows : null
	if (k) return k.length * k[0].length
	const keep=s.cour
	s.cour=id
	const wh=terSizeWH(s,a)
	s.cour=keep
	return wh[0] * wh[1]
}

// La plus petite cour juste à l'effectif (jamais la grande) ; à surface égale, la première de terCourList.
function arcSmallCourt(s,a) {
	const list=terCourList(a.players.length,a)
	let best=COUR_CLASSIC
	let area=arcCourArea(s,a,COUR_CLASSIC)
	for (let k=0; k < list.length; k++) {
		if (list[k] === COUR_BIG) continue
		const v=arcCourArea(s,a,list[k])
		if (v < area) { best=list[k]; area=v }
	}
	return best
}

// Rejoue la nulle sur la petite cour, mêmes sols, règle classique, avec tous ; false si déjà rejouée ou match
// réglé. Les mesures de la nulle comptent aux titres. s.arc.revanche, posé avant rulStartRound, est lu par
// rulPlayer, rulDeal et rulDeadline (rulRev).
function arcRevancheStart(s,a) {
	if (s.arc.revUsed || (s.meta && s.meta.settled)) return false
	arcAccumulate(s,a)
	s.arc.revUsed=true
	s.cour=arcSmallCourt(s,a)
	s.courMiss=''
	terBuild(s,a,true)
	arcSeats(s,a)
	arcRuleSet(s,REGLES[0],true)
	rulStartRound(s,a)
	arcResetRound(s,a)
	s.ruleCard=ARC_RULE_CARD
	arcCrown(s,a)
	metQueue(s,ARC_REV_NAME,FX_HEX.bad,3)
	metQueue(s,terCourName(s.cour),FX_HEX.band)
	return true
}

// ===== Cour tournante (lot 1, idée 9) =====

// Choisisseur de la Tournée (Q3 a, f, g). Chacun pour soi : le dernier de la manche (s.rank), puis le moins de
// manches gagnées, de points de rang (s.arc.rp), puis a.rand. En camps, après une manche gagnée : le joueur du camp
// perdant au plus faible score, puis a.rand.
function arcPicker(s,a,winner) {
	const n=a.players.length
	const lose=winner >= 0 && arcSideOf(a,winner) >= 0 ? 1 - arcSideOf(a,winner) : -1
	const rk=s.rank || []
	const rp=s.arc.rp || []
	const key=lose >= 0
		? (id)=>[arcSideOf(a,id) === lose ? 1 : 0,-a.score(id),0,0]
		: (id)=>[rk[id] || 0,-a.roundWins(id),-(rp[id] || 0),0]
	let last=[]
	for (let id=0; id < n; id++) {
		const c=last.length ? key(last[0]) : null
		const k=key(id)
		const cmp=c ? k[0] - c[0] || k[1] - c[1] || k[2] - c[2] : 1
		if (cmp > 0) last=[id]
		else if (cmp === 0) last.push(id)
	}
	return last[a.randInt(0,last.length - 1)]
}

// Ouvre le choix si la cour tourne, que le match continue (arcDecisive) et qu'il reste une autre cour juste. list :
// trois au plus, tirées parmi les justes, sauf celle qu'on quitte et, s'il en reste, les déjà jouées ; want : tirage
// du jeu. Une seule autre cour passe sans pause. Q3 (d) : pause pour un humain présent seul ; robot, absent ou parti
// prend want aussitôt. Vrai si la pause s'ouvre.
function arcPickStart(s,a,winner) {
	if (a.opt.cour !== COUR_TURN || (s.meta && s.meta.settled) || arcDecisive(s,a,winner)) return false
	const fair=terCourList(a.players.length,a).filter((id)=>id !== s.cour)
	const fresh=fair.filter((id)=>(s.courPlayed || []).indexOf(id) < 0)
	const pool=fresh.length > 0 ? fresh : fair
	const list=[]
	for (let k=0; k < ARC_PICK_OFFERS && pool.length > 0; k++) list.push(pool.splice(a.randInt(0,pool.length - 1),1)[0])
	if (list.length === 0) return false
	if (list.length === 1) { s.courNext=list[0]; return false }
	const id=arcPicker(s,a,winner)
	const who=a.players[id]
	const want=a.randInt(0,list.length - 1)
	if (!who || who.bot || !a.connected(who)) { s.courNext=list[want]; return false }
	const max=rulSteps(ARC_PICK_SECONDS)
	s.arc.pick={ id: id,list: list,k: 0,want: want,t: max,max: max,held: 0,rep: 0 }
	a.tell(who,ARC_TELL_PICK)
	return true
}

// Un pas de la pause : la croix fait défiler, A valide ; au bout de t, la cour surlignée. held : sens tenu, rep :
// pas de la répétition (un pouce posé ne défile pas à toute allure). Partie réglée par la méta pendant la pause
// (durée du SDK) : plus de choix, le BILAN suit.
function arcPickUpdate(s,a) {
	const P=s.arc.pick
	if (s.meta && s.meta.settled) { s.arc.pick=null; return }
	const who=a.players[P.id]
	const inp=who ? a.input(who) : null
	let d=0
	if (inp) {
		const v=mAbs(inp.x) >= mAbs(inp.y) ? inp.x : inp.y
		if (mAbs(v) >= ARC_DEAD_ZONE) d=v > 0 ? 1 : -1
	}
	if (d === 0) { P.held=0; P.rep=0 } else if (d !== P.held || P.rep <= 0) {
		P.k=(P.k + d + P.list.length) % P.list.length
		P.rep=d !== P.held ? ARC_PICK_REPEAT * 2 : ARC_PICK_REPEAT
		P.held=d
		rulSfx(s,a,'blip')
	} else P.rep-=1
	P.t-=1
	const gone=!who || who.bot || !a.connected(who)
	const ok=!gone && P.max - P.t > ARC_PICK_GUARD && a.pressed(who,'a')
	if (!ok && !gone && P.t > 0) return
	// Parti ou remplacé par un robot (SDK v1.10) : want (Q3, e) ; un humain muet garde la cour surlignée.
	s.courNext=P.list[ok || !(gone || who.bot) ? P.k : P.want]
	s.arc.pick=null
	rulSfx(s,a,'coin')
	const f=s.arc.final
	arcEndRound(s,a,f && f.winner >= 0 ? f.winner : -1)
}

// ===== Titres de fin (T9, E15) : lus sur le match entier, redonnés à chaque fin de manche (le dernier compte) =====

// Les mesures des fiches de s.pl, remises à zéro à chaque manche, s'ajoutent au match ; ARC_SUMS_OPT : facultatives.
const ARC_SUMS=['kicked','crates','self','taken','bad','picks']
const ARC_SUMS_OPT=['style']
function arcAccumulate(s,a) {
	for (let id=0; id < s.pl.length; id++) {
		const st=s.pl[id].stats
		const tot=s.arc.tot[id]
		tot.chain=mMax(tot.chain,st.chain)
		for (const k of ARC_SUMS) tot[k]+=st[k]
		// A10 : techniques et style, cumulés sur le match pour la méta (A17).
		for (const k of ARC_SUMS_OPT) tot[k]+=st[k] || 0
		if (isArr(st.tech)) for (let k=0; k < st.tech.length; k++) tot.tech[k]=(tot.tech[k] || 0) + st.tech[k]
		tot.rounds+=1
		if (s.pl[id].alive && !s.pl[id].ghost) tot.lived+=1
	}
	// A14 : défi relevé de la manche, pour le titre DEFI RELEVE.
	if (s.dare && s.dare.by >= 0 && s.arc.tot[s.dare.by]) s.arc.tot[s.dare.by].dares+=1
}

// Mesure d'un joueur pour un titre ; INTOUCHABLE : aucun coup reçu, une manche au moins finie debout (pas l'écrasé
// d'une pierre).
function arcTitleValue(s,id,title) {
	const tot=s.arc.tot[id]
	if (title.stat === 'clean') return tot.taken === 0 && tot.lived > 0 ? 1 : 0
	if (title.stat === 'revenge') return tot.tech[TECH_REVENGE] || 0
	return tot[title.stat]
}

// Chaque titre va au meilleur qui le mérite et n'en a pas ; puis chaque autre prend le premier qu'il mérite
// (partagé), sinon BON PUBLIC : chacun repart avec quelque chose, le dernier compris.
function arcAwards(s,a) {
	const n=a.players.length
	const given=new Array(n).fill('')
	// Titre de maître (A17), posé au règlement seulement ('' avant) : ces titres remplacent ceux de metAwards, il passe
	// donc après REGICIDE et DEFI RELEVE, comme là-bas.
	const master=s.meta && isArr(s.meta.master) ? s.meta.master : []
	for (let t=0; t < ARC_TITLES.length; t++) {
		const T=ARC_TITLES[t]
		if (t === ARC_MASTER_AT) for (let id=0; id < n; id++) if (given[id] === '' && master[id]) given[id]=master[id]
		let best=-1
		for (let id=0; id < n; id++) {
			if (given[id] !== '' || arcTitleValue(s,id,T) < T.min) continue
			if (best < 0 || arcTitleValue(s,id,T) > arcTitleValue(s,best,T)) best=id
		}
		if (best >= 0) given[best]=T.text
	}
	for (let id=0; id < n; id++) {
		for (let t=0; t < ARC_TITLES.length && given[id] === ''; t++) {
			if (arcTitleValue(s,id,ARC_TITLES[t]) >= ARC_TITLES[t].min) given[id]=ARC_TITLES[t].text
		}
		a.award(a.players[id],given[id] !== '' ? given[id] : AWARD_FALLBACK)
	}
}

// ===== Un pas de manche =====
// A pose (GLISSADE si l'on glisse croix lâchée, A10). NOTE 2026-11 : un appui refusé (stock vide) restait muet (C8) ;
// le refus sonne au bout d'ARC_A_BUFFER pas. NOTE 2026-12 (Q2-6) : gardé jusque-là, un A perdu parce que le stock
// revenait un pas plus tard se pose au premier pas possible.
function arcButtons(s,a,id,who) {
	const p=s.pl[id]
	const m=s.arc.m[id]
	if (a.pressed(who,'a')) m.aBuf=ARC_A_BUFFER
	if (m.aBuf > 0) {
		if (rulPlace(s,a,id)) { s.bombs[rulBombAt(s,p.c,p.r)].slide=m.coast; m.aBuf=0 } else {
			m.aBuf-=1
			if (m.aBuf === 0) rulSfx(s,a,'blip')
		}
	}
}

// Décisions 6 et 10 (rulPulse). Chrono : secondes avant la mort subite (s.deadline, que PIERRES PLUS TOT avance),
// puis restant à la manche. Tension `tense` (RUL_WARM) ARC_WARM_SECONDS avant la mort subite et au FACE A FACE d'une
// manche partie à 3 ou plus, RUL_HOT sous les pierres. Feu nourri : chrono de la manche, RUL_HOT à la fin.
const ARC_WARM_SECONDS=10
function arcPulse(s,a) {
	const end=arcRoundSteps(s)
	if (rulRule(s) === 'feu') {
		const left=end - s.n
		const ramp=RUL_CALM + (RUL_WARM - RUL_CALM) * a.clamp(s.n / mMax(1,end),0,1)
		rulPulse(s,a,left / FPS,left <= ARC_WARM_SECONDS * FPS ? RUL_HOT : ramp)
		return
	}
	const toSudden=s.deadline - s.n
	const secs=(s.arc.sudden ? end - s.n : toSudden) / FPS
	let hot=RUL_CALM + (RUL_WARM - 0.05 - RUL_CALM) * a.clamp(s.n / mMax(1,s.deadline),0,1)
	if (toSudden <= ARC_WARM_SECONDS * FPS || (rulAlive(s).length === 2 && a.players.length >= 3)) hot=RUL_WARM
	if (s.arc.sudden) hot=RUL_HOT
	rulPulse(s,a,secs,hot)
}

// Ordre : entrées, pétards qui filent, dalles-canons (A12), mèches et vague (ordre du socle), flammes, pierres,
// couronne, retours et revenants, duel, fin de manche.
function arcUpdate(s,a) {
	if (!s.arc) arcInit(s,a)
	// Idée 9 : la pause du choix de cour suit le classement (s.ranked), avant metRoundEnd.
	if (s.arc.pick) { if (s.phase === PH_PLAY) arcPickUpdate(s,a); return }
	if (s.phase !== PH_PLAY || s.ranked) return
	arcPulse(s,a)
	// A8 : pendant le coup de grâce, temps figé et entrées ignorées (90-jeu ralentit flammes et suie, le dessin
	// resserre la cour) ; la manche se clôt au bout.
	const slow=s.arc.slow
	if (slow) {
		slow.t-=1
		if (slow.t > 0) return
		s.arc.slow=null
		arcCloseRound(s,a,slow.winner)
		return
	}
	s.n+=1
	if (s.arc.crownFull > 0) s.arc.crownFull-=1
	if (s.ruleCard > 0) s.ruleCard-=1
	// C5 : commandes redites au premier pas de chaque manche, après l'écran des enjeux.
	if (s.n === 1) for (let id=0; id < a.players.length; id++) a.tell(a.players[id],ARC_TELL_PAD)
	const before=rulAlive(s)
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		const who=a.players[id]
		if (!p || !who) continue
		// Q1-12 : figé par a.hitstop (victime et auteur d'un coup, 20-regles), il ne bouge ni ne pose.
		if (a.frozen(who)) continue
		const inp=a.input(who)
		if (p.ghost) { arcGhostUpdate(s,a,id,inp); continue }
		if (!p.alive) continue
		arcMove(s,a,id,inp)
		arcButtons(s,a,id,who)
	}
	arcCamp(s)
	// Idée 25 (20-regles) : qui campe trop reçoit un pétard sans poseur, annoncé ; mort subite avancée.
	rulCamp(s,a)
	arcBombsMove(s,a)
	rulBeltBeat(s,a)
	rulDropTick(s,a)
	rulCountdown(s,a,1)
	rulIgniteDue(s,a)
	rulWave(s,a)
	for (let id=0; id < s.pl.length; id++) if (s.pl[id]) arcFlameTouch(s,a,id)
	// Feu nourri : aucune élimination, donc aucune pierre (rulDeadline rend NO_DEADLINE ; idée 15).
	if (rulRule(s) !== 'feu') arcSudden(s,a)
	arcBounty(s,a,before)
	arcGhostReturns(s,a,before)
	arcGhostify(s,a)
	// Un pétard de revenant se rend aussi à son lanceur : stock plafonné à la capacité.
	for (let id=0; id < s.pl.length; id++) if (s.pl[id]) s.pl[id].stock=mMin(s.pl[id].stock,s.pl[id].cap)
	arcDuel(s,a)
	arcCheckEnd(s,a,before)
}

// ===== Aventure (coop en temps réel, 12 niveaux, DESIGN §8) et Puits (A15) =====
// Monstres et boss inventés (K1), état dans s.adv ; sans vie, revenant jusqu'au niveau suivant.

// Monstres (k) : nom, coups, vitesse (cases/s), pièces, points.
const ADV_MONS=[
	{ name: 'MECHON',hp: 1,speed: 1.6,coins: 1,pts: 10 },
	{ name: 'FOUINEUR',hp: 1,speed: 1.7,coins: 1,pts: 15 },
	{ name: 'SPECTRE',hp: 1,speed: 1.0,coins: 2,pts: 15 },
	{ name: 'GOBE-PETARD',hp: 1,speed: 1.4,coins: 2,pts: 20 },
	{ name: 'CARAPACE',hp: 2,speed: 1.3,coins: 2,pts: 20 },
	{ name: 'ECLAIR',hp: 1,speed: 3.4,coins: 3,pts: 25 },
]
// Lettres des monstres (ordre d'ADV_MONS) et du boss sur les cartes, lues comme du sol.
const ADV_MON_LETTERS='mfsgcz',ADV_BOSS_LETTER='B'
// Fouineur : vitesse de chasse, portée du regard (cases ; pilier ou caisse coupe la vue).
const ADV_CHASE_SPEED=2.5,ADV_SIGHT=7
// Chance de tourner à un carrefour ; un Spectre hante une fois sur deux.
const ADV_TURN_CHANCE=0.3,ADV_HAUNT_CHANCE=0.5
// Gobe-pétard : garde 2 s, recrache (mèche 0,6 s, E11), jeûne 3 s ; Carapace : 1 s cachée.
const ADV_SPIT_SECONDS=2,ADV_SPIT_FUSE=0.6,ADV_EAT_COOLDOWN=3,ADV_HIDE_SECONDS=1
// Monstre touché intouchable 0,4 s : une flamme qui dure ne compte qu'une fois.
const ADV_MON_INV=0.4
// Contact (en cases) d'un monstre ou du boss : -1 vie.
const ADV_TOUCH=0.65,ADV_BOSS_TOUCH=1.1
// Retour : un départ à moins de 2,5 cases d'un monstre coûte bien plus que la distance.
const ADV_RESPAWN_NEAR=2.5,ADV_RESPAWN_NEAR_COST=10
// Furie : passé 75 s dans un niveau, 30 % plus vite (P4). NOTE 2026-12 (2.11.1) : à la Galerie seule, l'Aventure n'a
// plus de chrono (on y prend son temps).
const ADV_RAGE_SECONDS=75,ADV_RAGE=1.3
// Herses (2.11.1, A1) : ouverte 0,3 s après qu'une plaque de son groupe est tenue, fermée 1 s après la relâche ; à 120 s
// sans boss, elles cèdent pour de bon (aucun niveau ne bloque). Portail : tous les présents 1,5 s dessus.
const ADV_HERSE_OPEN=0.3,ADV_HERSE_CLOSE=1,ADV_HERSE_SECONDS=120,ADV_GATHER_SECONDS=1.5
// NOTE 2026-12 (relecture 2.11.1) : un ami qui pose son téléphone allumé figeait le niveau (A2 attend le plus lent) ;
// tous les autres au portail, le groupe part sans lui au bout de ADV_LAG_SECONDS, annoncé.
const ADV_LAG_SECONDS=10
// Bouclier du boss (A3) : vers le plus proche, revu toutes les 0,5 s, flèche 0,3 s avant ; seul, il tourne toutes les
// 2,5 s ; coup dans le dos : 2. ADV_CW : quart de tour horaire de chaque indice de DIRS (droite, gauche, bas, haut).
const ADV_SHIELD_EVERY=0.5,ADV_SHIELD_WARN=0.3,ADV_SHIELD_SOLO=2.5,ADV_BACK_DAMAGE=2,ADV_CW=[2,3,1,0]

// Boss : gates, seuils de vie que seul un combo brise (P6 ; à l'Aventure, un coup dans le dos, A3) ; every, secondes
// entre attaques.
const ADV_BOSSES=[
	{ name: 'TONNEAU GEANT',hp: 8,gates: [4,1],speed: 0.9,every: 3.2 },
	{ name: 'REINE GIVRE',hp: 10,gates: [7,4,1],speed: 1.1,every: 2.8 },
	{ name: "L'ARTIFICIER",hp: 12,gates: [8,4,1],speed: 1.2,every: 2.6 },
]
// Chaque phase va plus vite et attaque plus souvent (facteur sur every).
const ADV_BOSS_SPEED_STEP=0.3,ADV_BOSS_HASTE=0.8
// Combo : les coups des 0,3 s qui suivent le premier comptent ensemble.
const ADV_COMBO_SECONDS=0.3,ADV_COMBO_DAMAGE=2
// Attaques annoncées : case marquée 0,5 s avant le coup (E11, O5).
const ADV_WARN_SECONDS=0.5
// Tonneau : pétards lâchés autour des joueurs, 3 puis 5 par attaque. Reine Givre : croix de 3 cases, une de plus par
// phase ; le givre glace le sol. Artificier : bouquets en croix autour des joueurs, 2 puis 3 puis 4.
const ADV_DROP_RANGE=2,ADV_DROP_FUSE=0.9,ADV_DROP_COUNT=3,ADV_DROP_STEP=2,ADV_FROST_REACH=3,ADV_FIRE_COUNT=2
// Invocations par boss (genre, nombre par phase passée) ; plafond des monstres.
const ADV_SUMMONS=[[MON_MECHON,1],[MON_ECLAIR,1],[MON_FOUINEUR,2]],ADV_MAX_MONS=24

// Joueurs : 2 s dehors après un coup (P5, E8) ; revenant : un lancer toutes les 6 s.
const ADV_AWAY_SECONDS=2,ADV_THROW_SECONDS=6,ADV_GHOST_SPEED=4,ADV_CORNER=0.4,ADV_EPS=0.001
// Or (§7.2) : 30 pièces au plus par niveau pour l'équipe (s.adv.coins, lu par la méta).
const ADV_GOLD_LEVEL=30,ADV_PTS_COIN=2,ADV_PTS_BOSS=50,ADV_MAX_DROPS=60,ADV_MAX_WARN=120
// Titres redonnés toutes les 10 s, pour une fin au bout du temps (E15) ; une vague toutes les 0,1 s : lisible à l'oeil,
// sans saturer le son (H2).
const ADV_AWARD_EVERY=600,ADV_WAVE_STEPS=6

// Mondes, annoncés au premier niveau de chacun (§8).
const ADV_WORLDS=['LES JARDINS','CAVES DE GIVRE','FORGE ROYALE'],ADV_PER_WORLD=4
// Les 12 niveaux, 15 × 11 : idée annoncée (P4), boss et souffle perçant s'il y en a.
// NOTE 2026-12 : carte en gabarit, rendue en tableau au chargement ; jamais d'espace en tête de rangée (assemble.js).
// NOTE 2026-12 (2.11.1, A1) : sas en mur de piliers, colonne 5 (premier de deux, herse H) et colonne 11 (dernier),
// plaques w et y de part et d'autre, jamais en colonnes 7 et 8 (terWiden) ; portail E nu en (13, 5), derrière le
// dernier sas. Boss (4, 8, 12) sans sas.
const ADV_LEVELS=[
	{ idea: 'EN AVANT !',map: `
....?x?..?x#..m
.#.#?#.#x#?#.#.
...?..x?..?#mx.
.#.#.#?#?#.#?#.
1.3.?x..m.?#...
.#.#?#x#.#?#.E.
2.4.?x..?w?#...
.#.#.#?#?#.H.#.
...?..x?..?#.w.
.#.#?#.#x#?#.#.
....?x?..?x#..m` },
	{ idea: 'FOUINEURS',map: `
..?x?#.?x?x#.fx
.#?#.#x#.#?#.#.
..xw.#?x?.m#?.m
.#.#.H.#?#x#.#.
1.3..#x?.f.#...
.#.#?#w#x#.#.E.
2.4..#x?.y.#...
.#.#x#.#?#.J.#.
..x?.#?x?..#?yf
.#?#.#x#.#?#.#.
..?x?#.?x?x#.m.` },
	{ idea: 'PASSAGES',map: `
....?#o.?x?#m.m
.#?#.#x#x#.#?#.
...x?#.m..?#.y.
.#.#x#?#?#.J.#.
1.3..#x.xy.#...
.#.#?#w#.#?#.E.
2.4..#x.x?.#...
.#.#.H.#?#x#.#.
...w?#.f..?#..f
.#?#.#x#x#.#?#.
....?#?.?xo#..f` },
	{ idea: 'TONNEAU GEANT',boss: BOSS_TONNEAU,map: `
...............
.#..?.#.#.?..#.
..?.......?....
.#...#...#...#.
1.3..........?.
.#.#...E...B.#.
2.4..........?.
.#...#...#...#.
..?.......?....
.#..?.#.#.?..#.
...............` },
	{ idea: 'SOL DE GLACE',map: `
..~~?x?~~?x#~~s
.#~#.#x#.#?#~#.
..~..?~~~?.#~wm
.#~#x#~#~#.H.#.
1.3.~~~s~w~#...
.#.#~#?#?#~#.E.
2.4.~~~m~~~#...
.#~#x#~#~#x#~#.
..~..?~~~?.#~.s
.#~#.#x#.#?#~#.
..~~?x?~~?x#~~m` },
	{ idea: 'DALLES PIEGEES',map: `
....?#^x?..#?.g
.#.#.H.#.#x#.#.
..?w.#?x?..#?.m
.#x#.#w#^#.#x#.
1.3..#x.g.x#...
.#.#^#.#.#.#.E.
2.4..#x.m.x#...
.#x#.#^#^#.#x#.
..?^.#?x?y.#?.g
.#.#?#.#.#.J.#.
....?#^x?..#?ym` },
	{ idea: 'CARAPACES',map: `
..~~?#?^?x?#~yc
.#~#.#x#x#.J.#.
..~.?#sc.y?#~.m
.#x#~#?#?#~#x#.
1.3.~#x.x~~#...
.#.#~#^#^#~#.E.
2.4.~#x.x~~#...
.#x#~#w#?#~#x#.
..~w?#.mc^?#~.m
.#~#.H.#x#.#~#.
..~~?#?^?x?#~.c` },
	{ idea: 'REINE GIVRE',boss: BOSS_REINE,map: `
~~~~~~~~~~~~~~~
~#~~?~#~#~?~~#~
~~?~~~~~~~~~?~~
~#~~~#~~~#~~~#~
1.3~~~~~~~~~~?~
.#.#~~~E~~~B~#~
2.4~~~~~~~~~~?~
~#~~~#~~~#~~~#~
~~?~~~~~~~~~?~~
~#~~?~#~#~?~~#~
~~~~~~~~~~~~~~~` },
	{ idea: 'BARRES DE FER',map: `
....?#?.?x?#..z
.#?#.#x#x#.#?#.
..=w=#=====#=.m
.#=#.H.#?#x#=#.
13=.?#.z.x?#...
.#=#.#w#?#.#.E.
24=.?#.m.x?#...
.#=#x#?#?#x#=#.
..===#===y=#=.z
.#?#.#x#x#.J.#.
....?#?.?x?#.ym` },
	{ idea: 'FEU PERCANT',pierce: true,map: `
..xx?#xx?xx#xyc
.#x#x#?#x#.J.#.
..?xx#.g.yx#?.f
.#x#?#x#x#?#x#.
1.3.x#?c?xx#...
.#.#x#w#x#x#.E.
2.4.x#?g?xx#...
.#x#.H.#x#?#x#.
..?wx#.f.?x#?.c
.#x#x#?#x#x#?#.
..xx?#xx?xx#x.f` },
	{ idea: 'TOUT A LA FOIS',pierce: true,map: `
..~~?#?.?xo#~.z
.#~#.H.#x#^#~#.
..=w=#=====#=.g
.#=#x#w#?#x#=#.
13=.?#.s.^?#...
.#=#~#?#?#~#.E.
24=.?#.c.y?#...
.#=#x#?#?#.J.#.
..===#=====#=yf
.#~#^#x#x#^#~#.
..~~?#o.?x?#~.m` },
	{ idea: "L'ARTIFICIER",boss: BOSS_ARTIFICIER,pierce: true,map: `
...............
.#..?.#.#.?..#.
..===========..
.#=..#...#..=#.
13=..........=?
.#=#...E...B=#.
24=..........=?
.#=..#...#..=#.
..===========..
.#..?.#.#.?..#.
...............` },
].map((lvl)=>{ lvl.map=lvl.map.slice(1).split('\n'); return lvl })

// Fiches de l'aventure, créées une fois.
function advFresh(s,a) {
	const A=s.adv
	if (isArr(A.coinsN) && A.coinsN.length === a.players.length) return
	const n=a.players.length,all=(v)=>new Array(n).fill(v)
	A.coins=0; A.lvCoins=0; A.coinsN=all(0); A.saves=all(0); A.bossDmg=all(0); A.firstOut=all(0)
	A.comebacks=all(0); A.taken=all(0); A.hits=all(0); A.away=all(0); A.throwT=all(0)
	A.streak=all(0); A.slide=all(-1); A.came=all(false); A.plateT=all(0)
	A.drops=[]; A.warn=[]; A.t=0; A.leaving=false; A.rage=false; A.world=0
	// Lot 1 : sceaux (idée 26) ; A.mark : marques de s.revive copiées pour les robots (idée 33).
	A.mark=all(-1)
	s.seals=new Array(ADV_LEVELS.length).fill(0)
	// Lot 2 : premier niveau joué (27), reprise, galerie (28), boss vaincus (or de la méta, jamais d'un niveau sauté),
	// vote du niveau 1 déjà proposé.
	A.from=1; A.skip=0; A.gallery=null; A.bossKills=0; A.voted=false; s.vote=null
}

// Plateau vidé, dalles-canon comprises (A12) ; les pétardiers gardent leurs bonus.
function advClearBoard(s) {
	s.bombs=[]; s.flames=[]; s.fx=[]; s.order=[]; s.drops=[]
	s.wave=0; s.chain=null; s.ranked=false; s.rank=[]
	s.n=0; s.spiral=0; s.lastCrate=false; s.deadline=NO_DEADLINE
}

// Remise en jeu (revenant : une vie, bonus du départ) ; shield : invulnérable (E8).
function advReturn(s,a,id,spot,shield) {
	let p=s.pl[id]
	if (!p || !p.alive || p.ghost) {
		const o=p
		p=rulPlayer(s,a,id,spot)
		if (o) { p.stats=o.stats; p.lives=1 }
		// NOTE 2026-12 (2.12.1) : au Puits aussi, strict départ ; il gardait ses objets toute la descente (A15, T6).
		s.pl[id]=p
	}
	p.c=p.x=spot[0]; p.r=p.y=spot[1]; p.dir=2; p.stock=p.cap; p.dove=false
	p.inv=shield ? rulSteps(INVULN_RT) : 0
	s.adv.away[id]=0; s.adv.slide[id]=-1; s.adv.throwT[id]=0
	if (s.adv.mark) s.adv.mark[id]=-1
	s.order=s.order.filter((k)=>k !== id)
}

// Présent : ni sorti (2 s), ni revenant, ni plongé (Puits).
function advPresent(s,id) {
	const p=s.pl[id]
	return !!p && p.alive && !p.ghost && !p.dove && s.adv.away[id] === 0
}

// Retour près du groupe (P5, O4), loin des monstres.
function advRespawnSpot(s,a,id) {
	let gx=0,gy=0,n=0
	for (let k=0; k < s.pl.length; k++) if (k !== id && advPresent(s,k)) { gx+=s.pl[k].x; gy+=s.pl[k].y; n++ }
	if (!s.pit && n > 0 && isArr(s.herse) && s.herse.some((h)=>h > 0)) {
		const near=advRespawnNear(s,a,id,gx / n,gy / n)
		if (near) return near
	}
	let best=s.spawns[id % s.spawns.length],bestCost=1e9
	for (let j=0; j < s.spawns.length && n > 0; j++) {
		const sp=s.spawns[j]
		let cost=a.dist(sp[0],sp[1],gx / n,gy / n)
		for (const m of s.adv.mons) if (a.dist(sp[0],sp[1],m.x,m.y) < ADV_RESPAWN_NEAR) cost+=ADV_RESPAWN_NEAR_COST
		if (cost < bestCost) { bestCost=cost; best=sp }
	}
	return s.pit ? pitSafe(s,a,best) : best
}

// NOTE 2026-12 (relecture 2.11.1) : les départs sont tous avant le premier sas ; un joueur touché plus loin y
// revenait et refaisait chaque sas fermé, seul. À un niveau à herses, il revient sur le sol libre que le groupe atteint
// herses fermées (une herse fermée est un pilier), au plus près de lui, loin des monstres ; null s'il n'y en a pas.
function advRespawnNear(s,a,id,gx,gy) {
	const from=[]
	for (let k=0; k < s.pl.length; k++) if (k !== id && advPresent(s,k)) from.push(terIdx(s,s.pl[k].c,s.pl[k].r))
	const free=(j)=>s.grid[j] === CELL_FLOOR && !(s.herse[j] > 0) && rulBombAt(s,j % s.cols,mFloor(j / s.cols)) < 0
	const dist=terFlood(s.cols,s.rows,from,free)
	let best=null,bestCost=1e9
	for (let j=0; j < dist.length; j++) {
		const c=j % s.cols,r=(j - c) / s.cols
		if (dist[j] < 0 || !free(j) || (s.floor[j] !== FLOOR_PLAIN && s.floor[j] !== FLOOR_ICE) || terPlayerAt(s,c,r) >= 0) continue
		let cost=a.dist(c,r,gx,gy)
		for (const m of s.adv.mons) if (a.dist(c,r,m.x,m.y) < ADV_RESPAWN_NEAR) cost+=ADV_RESPAWN_NEAR_COST
		if (s.adv.boss && a.dist(c,r,s.adv.boss.x,s.adv.boss.y) < ADV_RESPAWN_NEAR) cost+=ADV_RESPAWN_NEAR_COST
		if (cost < bestCost) { bestCost=cost; best=[c,r] }
	}
	return best
}

// Coups que prend un monstre neuf (une Carapace de plus sous la mutation CARAPACES).
function advMonHp(s,k) { return (k === MON_CARAPACE && pitMut(s,'shell')) || ADV_MONS[k].hp }

// Monstre neuf : case visée (tc, tr), d (-1 arrêté), minuteries en pas.
function advNewMon(s,k,c,r) {
	if (s.adv.mons.length >= ADV_MAX_MONS) return null
	const m={ k: k,c: c,r: r,x: c,y: r,tc: c,tr: r,d: -1,hp: advMonHp(s,k),inv: 0,hide: 0,eat: 0,
		meal: null,cool: 0,dead: false }
	s.adv.mons.push(m)
	return m
}

// Boss neuf : atk (pas avant l'attaque), win/wb/wo (fenêtre de combo) ; ws : côtés d'arrivée des souffles de la
// fenêtre ; bouclier à l'Aventure seule (shield, shieldNext, st : pas avant la revue, sw : avant le changement).
function advNewBoss(s,k,c,r) {
	const def=ADV_BOSSES[k]
	s.adv.boss={ k: k,c: c,r: r,x: c,y: r,tc: c,tr: r,d: -1,hp: def.hp,max: def.hp,phase: 0,
		gates: def.gates.slice(),guard: false,inv: 0,atk: rulSteps(def.every),win: 0,wb: 0,wo: [],ws: [],dead: false,
		gc: [],lap: 0,shield: s.pit ? -1 : 1,shieldNext: -1,st: rulSteps(ADV_SHIELD_EVERY),sw: 0 }
}

// NOTE 2026-12 (L3-35, Q3-1) : une carte écrite garde ceil(nombre × ADV_TEAM_MONS) monstres par genre, dans l'ordre
// de lecture (sans hasard) ; au-delà de 4, ceux de plus vont loin des départs. Le Puits dose au tirage (terGenThreat).
// Carte de 15 colonnes sur une grille élargie : relue par terWiden.
function advSpawnFromMap(s,a,lvl) {
	s.adv.mons=[]; s.adv.boss=null
	const map=isArr(lvl.map) && typeof lvl.map[0] === 'string' && s.cols > lvl.map[0].length ? terWiden(lvl.map) : lvl.map
	const f=s.pit ? 1 : advTeam(a,ADV_TEAM_MONS),keep=mMin(1,f),seen=new Array(ADV_MONS.length).fill(0)
	for (let r=0; r < map.length && r < s.rows; r++) {
		for (let c=0; c < map[r].length && c < s.cols; c++) {
			const ch=map[r].charAt(c),k=ADV_MON_LETTERS.indexOf(ch)
			if (k >= 0 && mCeil(++seen[k] * keep) > mCeil((seen[k] - 1) * keep)) advNewMon(s,k,c,r)
			else if (ch === ADV_BOSS_LETTER && lvl.boss >= 0) advNewBoss(s,lvl.boss,c,r)
		}
	}
	for (let k=0; k < seen.length && f > 1; k++) {
		for (let j=mRound(seen[k] * (f - 1)); j > 0; j--) {
			const free=advTeamFree(s)
			if (free.length === 0) return
			const i=free[a.randInt(0,free.length - 1)]
			advNewMon(s,k,i % s.cols,mFloor(i / s.cols))
		}
	}
}

// Place d'un monstre de plus : sol nu loin des départs (GEN_SAFE_DIST), hors sortie, monstres et corps du boss.
function advTeamFree(s) {
	const A=s.adv,B=A.boss
	return pitFree(s,GEN_SAFE_DIST).filter((i)=>{
		const c=i % s.cols,r=(i - c) / s.cols
		return s.floor[i] === FLOOR_PLAIN && !(B && B.r === r && (B.c === c || B.c + 1 === c)) &&
			!A.mons.some((m)=>m.c === c && m.r === r)
	})
}

// Coop par effectif (L3-35, Q3-1), monstres et PV des boss : × n/4 jusqu'à 4 (× 0,5 au plus bas), puis × 1,25 à 2 de 5
// à 8 (1,5 à 5 et 2 à 7 creusaient le Puits sous 7 étages). Banc de test-boom-cours.js : niveaux réussis et profondeur
// médiane à ± 20 % de l'équipe de 4. NOTE 2026-12 (2.11.3) : boss seul à 0,7, recalé au banc sans la poussée d'office.
const ADV_TEAM_MONS=[0.5,0.5,0.75,1,1.25,1.5,1.75,2],ADV_TEAM_BOSS=[0.7,0.5,0.75,1,1.25,1.5,1.75,2]
// Facteur d'effectif du Puits, réglé au banc sur la mèche puis l'EBOULEMENT (à 2 : médiane de 7 à 9 étages, l'équipe de 4
// à 10). NOTE 2026-12 (2.11.1, P1) : il multiplie désormais I(d), l'intervalle du front, à tous les étages. NOTE 2026-12
// (2.11.3) : recalé au banc après les vies fidèles (plus de vies cachées seul ou à deux) et la poussée retirée en coop.
const PIT_TEAM_FUSE=[1.68,1.25,1.15,1,1,1,0.95,0.9]

function advTeam(a,table) {
	return table[a.clamp(a.players.length,1,table.length) - 1]
}

// Ouverture d'un niveau ou d'un étage (revenant ou écrasé : une vie).
function advOpen(s,a,lvl) {
	const back=[]
	for (let id=0; id < a.players.length; id++) back.push(!!(s.pl && s.pl[id] && (s.pl[id].ghost || !s.pl[id].alive)))
	advFresh(s,a)
	const A=s.adv
	A.tellBack=back
	s.terrain={ ice: false,passages: false,bars: false,traps: false,pierce: lvl.pierce === true }
	s.surprise=''
	// Décision 9 : un niveau écrit a sa pioche (rulDeckFor), le Puits son butin (terFillLoot).
	if (!terLoadMap(s,a,lvl.map)) terBuild(s,a)
	else if (!s.pit) rulDeckFor(s,a)
	s.terrain.passages=s.portals.length > 1
	s.terrain.bars=s.floor.includes(FLOOR_BAR)
	s.terrain.traps=s.floor.includes(FLOOR_TRAP)
	advClearBoard(s)
	// Une relève par revenant et par niveau ou étage (idée 33) ; tout revenant revient ici.
	rulReviveReset(s)
	for (let id=0; id < a.players.length; id++) advReturn(s,a,id,s.spawns[id % s.spawns.length],false)
	// NOTE 2026-12 (2.11.0, Q3-1) : au Puits, une équipe de 4 récupère ses tombés à chaque étage ; seul ou à deux, non :
	// chaque étage rend des vies au joueur seul (PIT_TEAM_LIVES), jamais au-delà des vies choisies (2.11.3, fidélité).
	if (s.pit && rulSoloLives(s,a) > 0) {
		for (let id=0; id < s.pl.length; id++) if (s.pl[id] && s.pl[id].alive) s.pl[id].lives=mMax(s.pl[id].lives,mMin(rulLives(a),1 + rulSoloLives(s,a)))
	}
	advSpawnFromMap(s,a,lvl)
	A.drops=[]; A.warn=[]; A.t=0; A.exitOpen=false; A.leaving=false; A.rage=false; A.lvCoins=0
	// Herses des groupes 1 et 2 (A1), départ groupé (A2) : inZone, pas passés au portail par joueur (ECLAIREUR).
	A.hx=[{ open: false,t: 0 },{ open: false,t: 0 }]; A.ceded=false; A.gather=0; A.lag=0; A.inZone=new Array(a.players.length).fill(0)
	// Sceau « sans perte de vie » (idée 26) : vies déjà perdues par l'équipe.
	A.sealed=false; A.lvTaken=0
	for (let id=0; id < a.players.length; id++) {
		const st=s.pl[id].stats
		A.lvTaken+=st.taken; A.came[id]=false; A.streak[id]=0; A.taken[id]=st.taken; A.hits[id]=st.hits
	}
	s.phase=PH_PLAY
}

// Niveau donné par le SDK : ouverture, annonces du monde et de l'idée (P4, T10).
function advStage(s,a) {
	const k=a.clamp(mRound(a.stage) || 1,1,ADV_LEVELS.length) - 1
	// Reprise (27) : un niveau d'avant le monde choisi passe sans s'ouvrir (a.nextStage par advBefore).
	if (s.adv.skip > k + 1) { s.phase=PH_STAGE; return }
	s.adv.skip=0
	advLevel(s,a,k)
	// Niveau 1, une fois par partie : vote du monde de départ (27) ou de la galerie (28) s'il y a plus d'une carte ;
	// annonces après le vote (advVoted).
	if (k === 0 && !s.adv.voted) {
		s.adv.voted=true
		const cards=advWorldCards(s,a)
		if (cards.length > 1) { advVoteOpen(s,a,'monde',cards); return }
	}
	advAnnounce(s,k)
}

function advLevel(s,a,k) {
	advOpen(s,a,ADV_LEVELS[k])
	s.adv.stage=k + 1; s.adv.world=mFloor(k / ADV_PER_WORLD)
	advBossFit(s,a)
}

function advFloor(s,c,r) {
	return terIn(s,c,r) && s.grid[terIdx(s,c,r)] === CELL_FLOOR
}

// Sol libre sans pétard, sauf celui que le pétardier quitte.
function advPass(s,p,c,r) {
	if (!advFloor(s,c,r)) return false
	return rulBombAt(s,c,r) < 0 || (c === p.c && r === p.r)
}

// Avance d'au plus dist cases sur les couloirs (aide aux coins, §6) ; rend la distance faite.
function advStep(s,p,d,dist) {
	const horiz=DIRS[d][0] !== 0,sgn=horiz ? DIRS[d][0] : DIRS[d][1]
	const along=horiz ? p.x : p.y,across=horiz ? p.y : p.x,at=mRound(along)
	const open=(ln)=>horiz ? advPass(s,p,at + sgn,ln) : advPass(s,p,ln,at + sgn)
	let lane=mRound(across)
	const side=across > lane ? 1 : -1
	if (!open(lane) && mAbs(across - lane) > ADV_CORNER && open(lane + side)) lane+=side
	let na,nx=lane
	const off=lane - across
	if (mAbs(off) > ADV_EPS) {
		if (!open(lane)) return 0
		const shift=mMin(dist,mAbs(off))
		nx=across + (off > 0 ? shift : -shift)
		na=along + sgn * (dist - shift)
	} else if (open(lane)) na=along + sgn * dist
	else na=mAbs(at - along) <= dist ? at : along + (at > along ? dist : -dist)
	const moved=mAbs(na - along) + mAbs(nx - across)
	if (horiz) { p.x=na; p.y=nx } else { p.y=na; p.x=nx }
	return moved
}

// En diagonale, on tente de tourner ; sur la glace, l'élan dure jusqu'à la butée (§4.3).
function advMovePlayer(s,a,id) {
	const p=s.pl[id],A=s.adv,inp=a.input(id)
	const ix=inp.x > 0.5 ? 1 : (inp.x < -0.5 ? -1 : 0),iy=inp.y > 0.5 ? 1 : (inp.y < -0.5 ? -1 : 0)
	const onIce=terIce(s,p.c,p.r),h=ix > 0 ? 0 : 1,v=iy > 0 ? 2 : 3
	let order=[]
	if (ix !== 0 && iy !== 0) order=DIRS[p.dir][0] !== 0 ? [v,h] : [h,v]
	else if (ix !== 0) order=[h]
	else if (iy !== 0) order=[v]
	else if (onIce && A.slide[id] >= 0) order=[A.slide[id]]
	let moved=0
	for (let k=0; k < order.length && moved <= 0; k++) {
		moved=advStep(s,p,order[k],p.speed * a.dt)
		if (moved > 0) p.dir=order[k]
	}
	if (order.length > 0 && moved <= 0) { p.dir=order[0]; advAutoPush(s,a,id) }
	A.slide[id]=onIce && moved > 0 ? p.dir : -1
	advRecell(s,a,id)
}

// Case suivie de la position (pas, tapis) ; une case neuve passe par advEnter.
function advRecell(s,a,id) {
	const p=s.pl[id],c=a.clamp(mRound(p.x),0,s.cols - 1),r=a.clamp(mRound(p.y),0,s.rows - 1)
	if (c !== p.c || r !== p.r) { p.c=c; p.r=r; advEnter(s,a,id) }
}

// Arrivée : objet, pièces, dalle piégée, passage vers le jumeau libre (C2-037).
function advEnter(s,a,id) {
	const p=s.pl[id]
	rulPick(s,a,id)
	advTakeCoins(s,a,id)
	const f=s.floor[terIdx(s,p.c,p.r)]
	if (f === FLOOR_TRAP) rulDrop(s,a,p.c,p.r)
	if (f !== FLOOR_PASSAGE) return
	const j=terPortalExit(s,p.c,p.r)
	if (j < 0) return
	const c=j % s.cols,r=(j - c) / s.cols
	if (!terFree(s,c,r)) return
	rulFx(s,'portal',p.c,p.r,SPARK_SECONDS,id)
	p.c=p.x=c; p.r=p.y=r
	rulPick(s,a,id)
	advTakeCoins(s,a,id)
	rulSfx(s,a,'jump')
}

// Pièces : 30 or au plus par niveau pour l'équipe ; la série monte la note (H6).
function advTakeCoins(s,a,id) {
	const p=s.pl[id],A=s.adv
	for (let k=A.drops.length - 1; k >= 0; k--) {
		const d=A.drops[k]
		if (d.c !== p.c || d.r !== p.r) continue
		A.drops.splice(k,1)
		const got=mMin(mMax(0,ADV_GOLD_LEVEL - A.lvCoins),d.n)
		A.lvCoins+=got; A.coins+=got; A.coinsN[id]+=d.n
		a.addScore(id,ADV_PTS_COIN * d.n)
		rulSfx(s,a,'coin',a.clamp(A.streak[id],0,12))
		A.streak[id]+=1
		const L=terLayout(s,a)
		a.popup(terCellX(L,p.c),terCellY(L,p.r) - L.cell / 2,'+' + d.n,rulFxColor('band'))
	}
}

// Pousser en avançant (NOTE 2026-12, demande du propriétaire) : bloqué par un pétard immobile devant soi, collé (à
// ADV_PUSH_REACH case du centre, dans le couloir), qui a la poussée le lance (§6) s'il a la place ; plus de bouton pour
// pousser ni arrêter (l'amorti d'A13 est parti avec B).
const ADV_PUSH_REACH=0.1
function advAutoPush(s,a,id) {
	const p=s.pl[id],dc=DIRS[p.dir][0],dr=DIRS[p.dir][1]
	const along=dc !== 0 ? mAbs(p.x - p.c) : mAbs(p.y - p.r),across=dc !== 0 ? mAbs(p.y - p.r) : mAbs(p.x - p.c)
	if (!(p.push > 0) || along > ADV_PUSH_REACH || across > ADV_CORNER) return
	const bi=rulBombAt(s,p.c + dc,p.r + dr)
	if (bi < 0) return
	const b=s.bombs[bi]
	if (b.vx !== 0 || b.vy !== 0 || b.lit >= 0 || !advBombRoom(s,b.c + dc,b.r + dr)) return
	advLaunch(b,p,p.dir,id)
	rulSfx(s,a,'bounce')
}

// Pétard lancé vers d à la vitesse de poussée de p.
function advLaunch(b,p,d,id) {
	const v=PUSH_BASE_SPEED + PUSH_STEP_SPEED * p.push
	b.vx=DIRS[d][0] * v; b.vy=DIRS[d][1] * v; b.kick=id
}

// Point du liseré le plus proche de (x, y), pris tel quel s'il y est déjà.
function advRim(s,x,y) {
	if (x > -1 && x < s.cols && y > -1 && y < s.rows) {
		const m=mMin(x + 1,s.cols - x,y + 1,s.rows - y)
		if (m === x + 1) x=-1
		else if (m === s.cols - x) x=s.cols
		else if (m === y + 1) y=-1
		else y=s.rows
	}
	return [x,y]
}

// Tombé pour de bon : revenant sur le liseré dès ce pas, comme arcGhostify (B8), REVENANT s'élevant de sa case
// (propriétaire, 2026-11-29). NOTE 2026-11 : resté dans la grille jusqu'à son premier appui, il passait pour sorti du
// terrain (capture du 2026-11-29, banc avant-partie/bug-hors-terrain).
function advToRim(s,a,id) {
	const p=s.pl[id],w=a.players[id],L=terLayout(s,a)
	p.ghost=true
	if (w) a.popup(terCellX(L,p.c),terCellY(L,p.r) - L.cell / 2,'REVENANT',w.color)
	const rim=advRim(s,p.x,p.y)
	p.x=rim[0]; p.y=rim[1]
	if (w) a.tell(w,ARC_TELL_GHOST)
}

// Revenant (§8, T11) : sur le liseré, un lancer toutes les 6 s par la case du bord en face.
function advGhost(s,a,id) {
	const p=s.pl[id],A=s.adv,inp=a.input(id),v=ADV_GHOST_SPEED * a.dt
	const at=advRim(s,a.clamp(p.x + Math.sign(inp.x) * v,-1,s.cols),a.clamp(p.y + Math.sign(inp.y) * v,-1,s.rows))
	const x=p.x=at[0],y=p.y=at[1]
	if (A.throwT[id] > 0) { A.throwT[id]-=1; return }
	// NOTE 2026-12 : A seul lance, B n'a plus d'action en temps réel (controls 'dpad+a').
	if (!a.pressed(id,'a')) return
	const d=y <= -1 ? 2 : (y >= s.rows ? 3 : (x <= -1 ? 0 : 1))
	// Case du bord en face : la position du liseré bornée à la grille.
	const c=a.clamp(mRound(x),0,s.cols - 1),r=a.clamp(mRound(y),0,s.rows - 1)
	if (!terFree(s,c,r) || s.bombs.length >= MAX_BOMBS) return
	const b=rulNewBomb(s,c,r,id,p.range,p.fuse)
	b.pass=NO_OWNER
	advLaunch(b,p,d,id)
	p.dir=d
	A.throwT[id]=rulSteps(ADV_THROW_SECONDS)
	rulSfx(s,a,'shoot')
}

function advBombRoom(s,c,r) {
	if (!terFree(s,c,r)) return false
	if (s.adv.mons.some((m)=>mRound(m.x) === c && mRound(m.y) === r)) return false
	return !(s.adv.boss && advOnBoss(s,s.adv.boss,terIdx(s,c,r)))
}

// Pétards qui filent, arrêtés au centre de leur case devant un obstacle (§6).
function advSlideBombs(s,a) {
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k],owner=b.pass >= 0 ? s.pl[b.pass] : null
		if (owner && (owner.c !== b.c || owner.r !== b.r)) b.pass=NO_OWNER
		if (b.vx === 0 && b.vy === 0) continue
		const sx=Math.sign(b.vx),sy=Math.sign(b.vy),nx=b.x + b.vx * a.dt,ny=b.y + b.vy * a.dt
		const ahead=(nx - b.c) * sx > 0 || (ny - b.r) * sy > 0
		if (ahead && !advBombRoom(s,b.c + sx,b.r + sy)) {
			b.x=b.c; b.y=b.r; b.vx=0; b.vy=0
			continue
		}
		const pc=b.c,pr=b.r
		b.x=nx; b.y=ny
		b.c=a.clamp(mRound(b.x),0,s.cols - 1); b.r=a.clamp(mRound(b.y),0,s.rows - 1)
		if (b.c !== pc || b.r !== pr) advBombPortal(s,b)
	}
}

// NOTE 2026-11 (A11) : un pétard entré dans un passage ressort du jumeau libre avec son élan, une fois (b.portal).
function advBombPortal(s,b) {
	if (s.floor[terIdx(s,b.c,b.r)] !== FLOOR_PASSAGE) return
	const j=terPortalExit(s,b.c,b.r)
	if (j < 0) return
	const c=j % s.cols,r=(j - c) / s.cols
	if (!advBombRoom(s,c,r)) return
	b.x=c + (b.x - b.c); b.y=r + (b.y - b.r); b.c=c; b.r=r; b.portal=true
	rulFx(s,'portal',c,r,SPARK_SECONDS,b.kick)
}

// Le boss couvre deux cases de large : case touchée à moins d'une case de lui.
function advOnBoss(s,B,i) {
	const c=i % s.cols,r=(i - c) / s.cols
	return mAbs(c - B.x) < 1 && mAbs(r - B.y) < 1
}

// Avant la vague : un souffle de joueur sur le boss entre dans la fenêtre de combo.
function advBossBlast(s,a) {
	const B=s.adv.boss
	if (!B) return
	let bars=null
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.lit < 0 || b.lit > s.wave + 1 || b.owner < 0) continue
		const cells=rulBlast(s,b)
		let touch=false,ring=false
		for (let j=0; j < cells.length && !touch; j++) {
			if (s.floor[cells[j][0]] === FLOOR_BAR) ring=true
			touch=advOnBoss(s,B,cells[j][0])
		}
		if (!touch && ring) {
			if (!bars) bars=rulBarCells(s)
			for (let j=0; j < bars.length && !touch; j++) touch=advOnBoss(s,B,bars[j])
		}
		if (!touch) continue
		if (B.win <= 0) { B.win=rulSteps(ADV_COMBO_SECONDS); B.wb=0; B.wo=[]; B.ws=[] }
		B.wb+=1
		if (!B.wo.includes(b.owner)) B.wo.push(b.owner)
		// Côté d'arrivée (A3) : axe dominant entre le pétard et le centre du boss ; -1 dessous (compté de côté).
		const dx=b.c - B.x,dy=b.r - B.y
		B.ws.push({ o: b.owner,d: dx === 0 && dy === 0 ? -1 : mAbs(dx) >= mAbs(dy) ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3) })
	}
}

function advHerse(s,i) {
	return isArr(s.herse) && s.herse[i] > 0
}

// Seul le Spectre traverse les caisses (pas le boss, qui a m.max). Jamais sur une herse, même ouverte : elle ne se
// referme jamais sur un monstre (A1).
function advMonFree(s,m,c,r) {
	if (!terIn(s,c,r) || rulBombAt(s,c,r) >= 0 || advHerse(s,terIdx(s,c,r))) return false
	const cell=s.grid[terIdx(s,c,r)]
	return cell === CELL_FLOOR || (cell === CELL_CRATE && m.k === MON_SPECTRE && !m.max)
}

// Sens d'un joueur vu dans l'axe à ADV_SIGHT cases, rien entre (Fouineur), ou -1.
function advSeen(s,m) {
	for (let id=0; id < s.pl.length; id++) {
		if (!advPresent(s,id)) continue
		const p=s.pl[id],dc=p.c - m.c,dr=p.r - m.r
		if ((dc !== 0) === (dr !== 0) || mAbs(dc + dr) > ADV_SIGHT) continue
		const d=dc > 0 ? 0 : (dc < 0 ? 1 : (dr > 0 ? 2 : 3))
		let clear=true
		for (let k=1; k < mAbs(dc + dr) && clear; k++) {
			clear=s.grid[terIdx(s,m.c + DIRS[d][0] * k,m.r + DIRS[d][1] * k)] === CELL_FLOOR
		}
		if (clear) return d
	}
	return -1
}

function advToward(s,a,m,opts) {
	let best=-1,bestD=1e9
	for (let id=0; id < s.pl.length; id++) {
		if (!advPresent(s,id)) continue
		for (let k=0; k < opts.length; k++) {
			const d=a.dist(m.c + DIRS[opts[k]][0],m.r + DIRS[opts[k]][1],s.pl[id].x,s.pl[id].y)
			if (d < bestD) { bestD=d; best=opts[k] }
		}
	}
	return best
}

// Le boss (m.max) vise le plus proche, avec un écart au hasard.
function advMonChoose(s,a,m) {
	if (m.k === MON_GOBE && !m.max && m.meal === null && m.cool === 0) {
		for (let d=0; d < DIRS.length; d++) {
			const bi=rulBombAt(s,m.c + DIRS[d][0],m.r + DIRS[d][1]),b=s.bombs[bi]
			if (bi < 0 || b.lit >= 0 || b.vx !== 0 || b.vy !== 0) continue
			m.meal=b
			s.bombs.splice(bi,1)
			m.eat=rulSteps(ADV_SPIT_SECONDS)
			rulSfx(s,a,'jump')
			return d
		}
	}
	const opts=[]
	for (let d=0; d < DIRS.length; d++) if (advMonFree(s,m,m.c + DIRS[d][0],m.r + DIRS[d][1])) opts.push(d)
	if (opts.length === 0) return -1
	const back=m.d >= 0 ? m.d ^ 1 : -1,ahead=opts.filter((d)=>d !== back),pool=ahead.length > 0 ? ahead : opts
	// NOTE 2026-11 : sans caisse, un ou deux monstres viennent aux joueurs : un robot de portée 1 ne peut que les attendre
	// et la chasse au dernier n'avait pas de fin (tout le monde reste dans la partie, §0).
	if (!m.max && s.v === 'aventure' && !s.adv.boss && s.adv.mons.length <= 2 && !s.grid.includes(CELL_CRATE)) {
		return a.rand() < ADV_TURN_CHANCE ? a.pick(pool) : advToward(s,a,m,opts)
	}
	if (m.max) return a.rand() < ADV_TURN_CHANCE ? a.pick(opts) : advToward(s,a,m,opts)
	if (m.k === MON_FOUINEUR) {
		const seen=advSeen(s,m)
		if (seen >= 0 && opts.includes(seen)) return seen
	}
	if (m.k === MON_SPECTRE && a.rand() < ADV_HAUNT_CHANCE) {
		const to=advToward(s,a,m,opts)
		if (to >= 0) return to
	}
	if (m.k === MON_ECLAIR && opts.length >= 3) {
		const turn=pool.filter((d)=>d !== m.d)
		return a.pick(turn.length > 0 ? turn : pool)
	}
	if (m.d >= 0 && opts.includes(m.d) && (opts.length <= 2 || a.rand() >= ADV_TURN_CHANCE)) return m.d
	return a.pick(pool)
}

// Une case visée qui se ferme en route fait rebrousser chemin.
function advMoveMon(s,a,m,speed) {
	if (m.hide > 0) return
	let dist=speed * a.dt
	for (let guard=0; guard < 3 && dist > ADV_EPS; guard++) {
		if (m.x === m.tc && m.y === m.tr) {
			m.c=m.tc; m.r=m.tr
			m.d=advMonChoose(s,a,m)
			if (m.d < 0) return
			m.tc=m.c + DIRS[m.d][0]; m.tr=m.r + DIRS[m.d][1]
		}
		if ((m.tc !== m.c || m.tr !== m.r) && !advMonFree(s,m,m.tc,m.tr)) {
			m.tc=m.c; m.tr=m.r; m.d=m.d >= 0 ? m.d ^ 1 : -1
		}
		dist=advGlide(m,dist)
	}
}

// Avance d'au plus dist vers (tc, tr) ; rend le reste.
function advGlide(o,dist) {
	const dx=o.tc - o.x,dy=o.tr - o.y,len=mAbs(dx) + mAbs(dy)
	if (len <= dist) { o.x=o.tc; o.y=o.tr; return dist - len }
	o.x+=Math.sign(dx) * mMin(dist,mAbs(dx))
	o.y+=Math.sign(dy) * mMin(dist,mAbs(dy))
	return 0
}

function advDropCoin(s,c,r,n) {
	const A=s.adv
	for (let k=0; k < A.drops.length; k++) if (A.drops[k].c === c && A.drops[k].r === r) { A.drops[k].n+=n; return }
	if (A.drops.length >= ADV_MAX_DROPS) A.drops.shift()
	A.drops.push({ c: c,r: r,n: n })
}

// Recrachat allumé (0,6 s, E11) devant soi ou sur sa case ; sans place, rendu au poseur.
function advSpit(s,a,m) {
	const b=m.meal
	m.meal=null; m.cool=rulSteps(pitMut(s,'gobble') || ADV_EAT_COOLDOWN)
	let c=mRound(m.x),r=mRound(m.y)
	if ((m.tc !== c || m.tr !== r) && advBombRoom(s,m.tc,m.tr)) { c=m.tc; r=m.tr }
	if (rulBombAt(s,c,r) >= 0 || s.bombs.length >= MAX_BOMBS) {
		if (b.owner >= 0 && s.pl[b.owner]) s.pl[b.owner].stock+=1
		return
	}
	b.c=c; b.r=r; b.x=c; b.y=r; b.vx=0; b.vy=0; b.lit=-1; b.pass=NO_OWNER
	b.fuse=rulSteps(ADV_SPIT_FUSE)
	s.bombs.push(b)
	rulFx(s,'drop',c,r,DROP_SECONDS)
	rulSfx(s,a,'jump')
}

// La Carapace se cache 1 s après son premier coup.
function advMonHit(s,a,k,by) {
	const m=s.adv.mons[k]
	if (!m || m.hide > 0 || m.inv > 0) return
	m.hp-=1; m.inv=rulSteps(ADV_MON_INV)
	if (m.hp <= 0) { advMonDown(s,a,k,by); return }
	if (m.k === MON_CARAPACE) m.hide=rulSteps(ADV_HIDE_SECONDS)
	rulSfx(s,a,'bounce')
}

// Monstre vaincu : pièces, points ; le revenant qui l'abat revient (une fois par niveau). NOTE 2026-11 : hors de
// s.adv.mons, il garde dead et hp à 0 pour qui le tient dans ce pas.
function advMonDown(s,a,k,by) {
	const A=s.adv,m=A.mons[k]
	m.dead=true; m.hp=0
	A.mons.splice(k,1)
	const c=mRound(m.x),r=mRound(m.y)
	if (m.meal) { m.tc=c; m.tr=r; advSpit(s,a,m) }
	advDropCoin(s,c,r,ADV_MONS[m.k].coins)
	rulFx(s,'poof',c,r,SOOT_SECONDS,m.k)
	const L=terLayout(s,a)
	a.burst(terCellX(L,m.x),terCellY(L,m.y),rulFxColor('band'),12)
	rulSfx(s,a,'hit')
	const p=by >= 0 ? s.pl[by] : null
	if (!p) return
	p.stats.monsters+=1
	a.addScore(by,ADV_MONS[m.k].pts)
	for (let id=0; id < s.pl.length; id++) {
		if (id !== by && advPresent(s,id) && a.dist(m.x,m.y,s.pl[id].x,s.pl[id].y) < 2.5) { A.saves[by]+=1; break }
	}
	if (p.ghost && !A.came[by]) {
		A.came[by]=true; A.comebacks[by]+=1
		advReturn(s,a,by,advRespawnSpot(s,a,by),true)
		a.popup(terCellX(L,s.pl[by].x),terCellY(L,s.pl[by].y) - L.cell,'DE RETOUR',rulFxColor('band'))
		if (a.players[by]) a.tell(a.players[by],ARC_TELL_BACK)
		rulSfx(s,a,'power')
	}
}

// Seuls les pétards de joueurs blessent les monstres.
function advMonsters(s,a,fmap) {
	const A=s.adv
	const rage=(A.rage ? ADV_RAGE : 1) * (s.pit ? 1 + mMin(GEN_SPEED_CAP,GEN_SPEED_STEP * s.pit.depth) : 1) *
		advMonSpeed(s,a)
	for (let k=A.mons.length - 1; k >= 0; k--) {
		const m=A.mons[k]
		if (m.inv > 0) m.inv-=1
		if (m.hide > 0) m.hide-=1
		if (m.cool > 0) m.cool-=1
		if (m.meal && --m.eat <= 0) advSpit(s,a,m)
		const fi=fmap[terIdx(s,mRound(m.x),mRound(m.y))]
		if (fi >= 0 && s.flames[fi].o >= 0) {
			advMonHit(s,a,k,s.flames[fi].o)
			if (A.mons[k] !== m) continue
		}
		const sp=m.k === MON_FOUINEUR && advSeen(s,m) >= 0 ? ADV_CHASE_SPEED : ADV_MONS[m.k].speed
		advMoveMon(s,a,m,sp * rage)
		if (m.hide <= 0) advTouch(s,a,m.x,m.y,ADV_TOUCH)
	}
}

// Contact en (x, y) : -1 vie à qui est présent et vulnérable.
function advTouch(s,a,x,y,reach) {
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (advPresent(s,id) && p.inv === 0 && a.dist(x,y,p.x,p.y) < reach) rulHit(s,a,id,NO_OWNER)
	}
}

// Fin de fenêtre. Puits : 1 coup, 2 en combo ; une garde ne cède qu'à un combo (P6). NOTE 2026-12 (2.11.1, A3) :
// Aventure, bouclier : côté bouclier BLOQUE, dans le dos 2 (DANS LE DOS), de côté 1 ; une garde ne cède qu'à un coup
// dans le dos, et la garde de couleur (32) ne vaut qu'à la dernière phase.
function advBossResolve(s,a) {
	const A=s.adv,B=A.boss,sh=B.shield >= 0,last=B.phase >= B.gates.length - 1
	// NOTE 2026-11 : seul en jeu, deux pétards à soi font un combo (boss imbattable sinon) ; à capacité 1 (-1 PETARD),
	// impossible en 0,3 s : les gardes de la Reine et de l'Artificier ne tombaient plus (400 s sans victoire au
	// banc) : un coup suffit.
	const solo=a.players.length === 1 || rulAlive(s).length <= 1
	// NOTE 2026-12 (Q3-1) : une équipe d'un seul casse la garde d'un coup, comme à capacité 1 : au banc, le robot seul
	// restait devant la garde et ne passait aucun boss.
	const lone=solo && B.wo.length === 1 && !!s.pl[B.wo[0]] && (s.pl[B.wo[0]].cap < 2 || a.players.length === 1)
	const combo=B.wo.length >= 2 || (solo && (B.wb >= 2 || lone))
	const back=B.ws.some((h)=>h.d === (B.shield ^ 1)),strong=sh ? back : combo
	// Boss de couleur (32) : la garde ne cède qu'aux pétards de tous les B.gc, dans la même fenêtre.
	const colors=B.gc.every((id)=>B.wo.indexOf(id) >= 0)
	const breaks=sh ? back && (!last || colors) : (B.gc.length > 0 ? colors : combo)
	const gate=B.gates[mMin(B.phase,B.gates.length - 1)],L=terLayout(s,a)
	const x=terCellX(L,B.x),y=terCellY(L,B.y) - L.cell
	if ((sh && B.ws.every((h)=>h.d === B.shield)) || (B.guard && !breaks)) { a.popup(x,y,'BLOQUE',rulFxColor('ice')); rulSfx(s,a,'bounce'); return }
	const dmg=strong ? (sh ? ADV_BACK_DAMAGE : ADV_COMBO_DAMAGE) : 1
	for (let k=0; k < B.wo.length; k++) A.bossDmg[B.wo[k]]+=dmg
	if (strong) a.popup(x,y,sh ? 'DANS LE DOS' : 'COMBO X2',rulFxColor('band'))
	B.hp=mMax(gate,B.hp - dmg)
	rulSfx(s,a,'hit',a.clamp(B.max - B.hp,0,12))
	rulShake(s,a,0.5)
	a.burst(x,y + L.cell,rulFxColor('fire'),16)
	if (B.hp > gate) return
	if (!B.guard && (last || !sh) && advGuardCount(s,a,B) > 0) { advGuardUp(s,a,B,advGuardCount(s,a,B)); return }
	if (!breaks) {
		// a.announce coupe à 14 caractères.
		if (!B.guard) metQueue(s,sh ? 'GARDE : DOS' : 'GARDE : COMBO',rulFxColor('ice'))
		B.guard=true
		return
	}
	advBossPhase(s,a,B)
}

function advBossPhase(s,a,B) {
	B.guard=false; B.gc=[]; B.phase+=1
	if (B.phase >= B.gates.length) { advBossDown(s,a); return }
	metQueue(s,'PHASE ' + (B.phase + 1),rulFxColor('bad'))
	B.atk=mMin(B.atk,rulSteps(ADV_WARN_SECONDS))
}

// Un pas du bouclier : revue toutes les 0,5 s vers le présent le plus proche (seul : un quart de tour toutes les
// 2,5 s), changement 0,3 s après la flèche (shieldNext).
function advShield(s,a,B) {
	if (B.shieldNext >= 0) {
		if (--B.sw <= 0) { B.shield=B.shieldNext; B.shieldNext=-1 }
		return
	}
	if (--B.st > 0) return
	const ids=[]
	for (let id=0; id < s.pl.length; id++) if (advPresent(s,id)) ids.push(id)
	B.st=rulSteps(ids.length === 1 ? ADV_SHIELD_SOLO : ADV_SHIELD_EVERY)
	if (ids.length === 0) return
	let to=ADV_CW[B.shield]
	if (ids.length > 1) {
		let best=1e9
		for (const id of ids) {
			const p=s.pl[id],d=a.dist(p.x,p.y,B.x,B.y)
			if (d >= best) continue
			best=d
			const dx=p.x - B.x,dy=p.y - B.y
			to=mAbs(dx) >= mAbs(dy) ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3)
		}
	}
	if (to !== B.shield) { B.shieldNext=to; B.sw=rulSteps(ADV_SHIELD_WARN) }
}

// Boss abattu : 50 points à chacun ; au dernier niveau, victoire.
function advBossDown(s,a) {
	const A=s.adv,B=A.boss,c=mRound(B.x),r=mRound(B.y)
	B.dead=true; B.hp=0; A.boss=null
	A.bossKills+=1
	for (let id=0; id < s.pl.length; id++) a.addScore(id,ADV_PTS_BOSS)
	for (let d=0; d < DIRS.length; d++) {
		const cc=c + DIRS[d][0],rr=r + DIRS[d][1]
		if (advFloor(s,cc,rr)) advDropCoin(s,cc,rr,2)
	}
	rulFx(s,'poof',c,r,SOOT_SECONDS * 2,-1)
	const L=terLayout(s,a)
	a.burst(terCellX(L,c),terCellY(L,r),rulFxColor('band'),40)
	rulShake(s,a,0.8)
	rulSfx(s,a,'power')
	metQueue(s,'BOSS VAINCU',rulFxColor('band'))
	if (!s.pit && A.stage >= ADV_LEVELS.length) advFinish(s,a,true)
}

// Case de sol marquée avant le coup du boss (E11, O5) ; m : genre invoqué.
function advWarn(s,c,r,k,m) {
	if (!advFloor(s,c,r) || s.adv.warn.length >= ADV_MAX_WARN || (k === WARN_SUMMON && advHerse(s,terIdx(s,c,r)))) return
	s.adv.warn.push({ i: terIdx(s,c,r),t: rulSteps(ADV_WARN_SECONDS),k: k,m: m === undefined ? -1 : m })
}

function advNearPlayer(s,a) {
	const ids=[]
	for (let id=0; id < s.pl.length; id++) if (advPresent(s,id)) ids.push(id)
	if (ids.length === 0) return null
	const p=s.pl[a.pick(ids)]
	return [a.clamp(p.c + a.randInt(-1,1),0,s.cols - 1),a.clamp(p.r + a.randInt(-1,1),0,s.rows - 1)]
}

// Attaques, plus nombreuses à chaque phase ; invocations dès la phase 2. NOTE 2026-12 (Q3-1) : à moins de 4, chutes,
// feux et renforts × (ADV_TEAM_MONS + 0,25) arrondi au-dessus : seul, le robot prenait tout et ne passait aucun boss
// (0 sur 48).
function advBossAttack(s,a,B) {
	const ph=B.phase,few=(v)=>mCeil(v * mMin(1,advTeam(a,ADV_TEAM_MONS) + 0.25))
	if (B.k === BOSS_REINE) {
		const c=mRound(B.x),r=mRound(B.y)
		for (let d=0; d < DIRS.length; d++) {
			for (let k=1; k <= ADV_FROST_REACH + ph; k++) {
				const cc=c + DIRS[d][0] * k,rr=r + DIRS[d][1] * k
				if (!advFloor(s,cc,rr)) break
				advWarn(s,cc,rr,WARN_FROST)
			}
		}
		for (let id=0; id < s.pl.length && ph > 0; id++) {
			if (advPresent(s,id)) advWarn(s,s.pl[id].c,s.pl[id].r,WARN_FROST)
		}
	} else {
		// Sans joueur présent, plus de cible ni de tirage.
		const fire=B.k !== BOSS_TONNEAU,w=fire ? WARN_FIRE : WARN_DROP
		for (let k=0; k < few(fire ? ADV_FIRE_COUNT + ph : ADV_DROP_COUNT + ADV_DROP_STEP * ph); k++) {
			const at=advNearPlayer(s,a)
			if (!at) break
			advWarn(s,at[0],at[1],w)
			for (let d=0; d < DIRS.length && fire; d++) advWarn(s,at[0] + DIRS[d][0],at[1] + DIRS[d][1],w)
		}
	}
	const sum=ADV_SUMMONS[B.k]
	for (let k=0; k < few(sum[1] * ph); k++) {
		const d=a.randInt(0,DIRS.length - 1)
		advWarn(s,mRound(B.x) + DIRS[d][0] * 2,mRound(B.y) + DIRS[d][1] * 2,WARN_SUMMON,sum[0])
	}
}

// Caisse cassée sans objet : une pièce (§7.2), même PIERRES PLUS TOT (inutile en coop, sans pierres).
function advCrates(s,a,before) {
	for (let i=0; i < before.length; i++) {
		if (before[i] !== CELL_CRATE || s.grid[i] !== CELL_FLOOR) continue
		if (s.items[i] === IT_DEATH) s.items[i]=IT_NONE
		if (s.items[i] === IT_NONE) advDropCoin(s,i % s.cols,mFloor(i / s.cols),1)
	}
}

function advFlameMap(s) {
	const map=new Array(s.grid.length).fill(-1)
	for (let k=0; k < s.flames.length; k++) {
		const f=s.flames[k]
		if (terIn(s,f.c,f.r)) map[terIdx(s,f.c,f.r)]=k
	}
	return map
}

function advWarns(s,a) {
	const A=s.adv
	for (let k=A.warn.length - 1; k >= 0; k--) {
		const w=A.warn[k]
		if (--w.t > 0) continue
		A.warn.splice(k,1)
		const c=w.i % s.cols,r=(w.i - c) / s.cols
		if (s.grid[w.i] !== CELL_FLOOR) continue
		if (w.k === WARN_STONE) {
			if (!(s.pit && w.i === s.pit.hole2) && !rulStoneHold(s,w.i,[],rulExitReach(s,[],-1))) pitCrush(s,a,w.i)
		} else if (w.k === WARN_DROP) {
			if (rulBombAt(s,c,r) < 0 && s.bombs.length < MAX_BOMBS) {
				rulNewBomb(s,c,r,NO_OWNER,ADV_DROP_RANGE,rulSteps(ADV_DROP_FUSE)).pass=NO_OWNER
				rulFx(s,'drop',c,r,DROP_SECONDS)
			}
		} else if (w.k === WARN_SUMMON) {
			if (rulBombAt(s,c,r) < 0 && advNewMon(s,w.m,c,r)) rulFx(s,'poof',c,r,SPARK_SECONDS,w.m)
		} else {
			if (w.k === WARN_FROST) {
				if (s.floor[w.i] === FLOOR_PLAIN) s.floor[w.i]=FLOOR_ICE
				rulFx(s,'frost',c,r,SPARK_SECONDS)
			} else {
				rulSetFlame(s,w.i,1,NO_OWNER,false)
				const bi=rulBombAt(s,c,r)
				if (bi >= 0) rulIgnite(s,a,s.bombs[bi])
			}
			for (let id=0; id < s.pl.length; id++) {
				if (advPresent(s,id) && s.pl[id].c === c && s.pl[id].r === r) rulHit(s,a,id,NO_OWNER)
			}
		}
	}
}

function advBoss(s,a) {
	const B=s.adv.boss
	if (!B) return
	const def=ADV_BOSSES[B.k]
	if (B.win > 0) {
		if (--B.win === 0) advBossResolve(s,a)
		if (!s.adv.boss) return
	}
	advGuardKeep(s,a,B)
	if (B.shield >= 0) advShield(s,a,B)
	advMoveMon(s,a,B,(def.speed + ADV_BOSS_SPEED_STEP * B.phase) * (s.adv.rage ? ADV_RAGE : 1))
	if (--B.atk <= 0) {
		advBossAttack(s,a,B)
		B.atk=rulSteps(def.every * Math.pow(ADV_BOSS_HASTE,B.phase))
	}
	advTouch(s,a,B.x,B.y,ADV_BOSS_TOUCH)
}

// Coups du pas : 2 s dehors, retour invulnérable (P5, E8) ; rien pour un coup ami.
function advCasualties(s,a) {
	const A=s.adv
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (p.stats.hits > A.hits[id]) {
			a.setScore(id,mMax(0,a.score(id) - (p.stats.hits - A.hits[id]) * PTS_LIFE))
			A.hits[id]=p.stats.hits
		}
		if (p.stats.taken <= A.taken[id]) continue
		A.taken[id]=p.stats.taken; A.streak[id]=0; A.slide[id]=-1
		if (p.alive) {
			const spot=advRespawnSpot(s,a,id)
			// NOTE 2026-12 (banc 2.11) : un étage du Puits tout empierré n'a plus de case de retour, et revenir dans la pierre
			// figeait l'étage : sans case libre, le joueur tombe pour de bon (revenant).
			if (!s.pit || s.grid[terIdx(s,spot[0],spot[1])] === CELL_FLOOR) {
				A.away[id]=rulSteps(ADV_AWAY_SECONDS)
				p.c=p.x=spot[0]; p.r=p.y=spot[1]; p.dir=2
				continue
			}
			p.outBy=NO_OWNER
			rulEliminate(s,a,id)
		} else if (A.mark) A.mark[id]=terIdx(s,p.c,p.r)
		A.away[id]=0; A.throwT[id]=0
		advToRim(s,a,id)
	}
}

// ===== Relève et sceaux (lot 1, idées 33 et 26) : rien ici ne change la force d'un joueur =====

// Relève (idée 33, coop) : un ami resté 2 s sur la marque (rulReviveTick) ramène le revenant id là où il est tombé
// (c, r), une vie, invulnérable (E8) ; by compte au titre SAUVETEUR.
function advRevive(s,a,id,by,c,r) {
	const A=s.adv,p=s.pl[id]
	if (!p || !p.ghost || !terIn(s,c,r)) return false
	advReturn(s,a,id,[c,r],true)
	if (by >= 0 && by < A.saves.length && by !== id) A.saves[by]+=1
	A.comebacks[id]+=1
	rulFx(s,'spark',s.pl[id].c,s.pl[id].r,SPARK_SECONDS,id)
	rulSfx(s,a,'power')
	const who=by >= 0 && a.players[by] ? metClean(a.players[by].name,9) : ''
	if (a.players[id]) a.tell(a.players[id],who ? 'RELEVE PAR ' + who : ARC_TELL_BACK)
	return true
}

// Sceaux (idée 26), bits de s.seals[niveau - 1] : fini, TOUS VAINCUS, sans perte de vie. NOTE 2026-12 (2.11.1) :
// ADV_SEAL_FAST garde son bit et son nom (sauvegardes v4 relues telles quelles) mais vaut TOUS VAINCUS : aucun monstre
// ni boss au départ du portail, herses non cédées ; les CHRONO déjà gagnés restent acquis. Statut seul : sauvegardés
// (sv.seal, 60-meta.js), aucune règle ne les lit (W2).
const ADV_SEAL_DONE=1,ADV_SEAL_FAST=2,ADV_SEAL_CLEAN=4,ADV_MEDAL_SECONDS=4

// Niveau fini : ses sceaux, une fois, et ses médailles (s.adv.medals pour le dessin, t : pas d'affichage).
function advSeal(s,a) {
	const A=s.adv
	if (s.pit || A.sealed || !(A.stage >= 1) || !isArr(s.seals)) return
	A.sealed=true
	let taken=0
	for (let id=0; id < s.pl.length; id++) taken+=s.pl[id].stats.taken
	const fast=A.mons.length === 0 && !A.boss && !A.ceded,clean=taken === A.lvTaken
	const bits=ADV_SEAL_DONE | (fast ? ADV_SEAL_FAST : 0) | (clean ? ADV_SEAL_CLEAN : 0)
	// Lot 2 : la galerie (28) ne scelle pas l'Aventure ; ses médailles (mêmes bits, 3 par boss) vont à la méta.
	if (A.gallery) s.galMedals=(s.galMedals || 0) | bits << 3 * A.gallery.k
	else s.seals[A.stage - 1]|=bits
	A.medals={ chrono: fast,sauf: clean,stage: A.stage,t: rulSteps(ADV_MEDAL_SECONDS) }
	const say=fast && clean ? 'SANS FAUTE' : (fast ? 'TOUS VAINCUS' : (clean ? 'SANS BLESSURE' : ''))
	if (say) metQueue(s,say,rulFxColor('band'),1)
}

// Titres (T9, E15), du plus beau au plus drôle : [texte, mesure d'advMeasure]. NOTE 2026-12 (Q2-13) : aucun ne se moque
// d'un échec (PREMIER DEHORS devenu ECLAIREUR, KAMIKAZE devenu TEMERAIRE).
// PORTE-PLAQUE (2.11.1) : celui qui a tenu les herses pour les autres.
const ADV_TITLES=[['TUEUR DE BOSS','boss'],['CHASSEUR','mons'],['SAUVETEUR','saves'],['PORTE-PLAQUE','plate'],['ALLUMEUR','lit'],
	['ECLAIREUR','first'],['REVENANT','back'],['COLLECTIONNEUR','coins'],['DEMOLISSEUR','crates'],
	['INTOUCHABLE','clean'],['TEMERAIRE','self']]

function advMeasure(s,id,key) {
	const A=s.adv,st=s.pl[id].stats
	const v={ boss: A.bossDmg[id],mons: st.monsters,saves: A.saves[id],first: A.firstOut[id],back: A.comebacks[id],
		coins: A.coinsN[id],lit: st.relays,crates: st.crates,clean: st.taken === 0 ? 1 + st.monsters : 0,self: st.self,
		plate: A.plateT ? A.plateT[id] : 0 }
	return v[key]
}

// Un titre par joueur, au plus méritant (plus petit id à égalité).
function advAwards(s,a) {
	const got=new Array(s.pl.length).fill(false)
	// Titre de maître (A17) d'abord, comme dans metAwards que ces titres remplacent ; posé au règlement seulement (avant : '').
	const master=s.meta && isArr(s.meta.master) ? s.meta.master : []
	for (let id=0; id < s.pl.length; id++) if (master[id]) { got[id]=true; a.award(id,master[id]) }
	for (let t=0; t < ADV_TITLES.length; t++) {
		let best=-1,bestV=0
		for (let id=0; id < s.pl.length; id++) {
			const v=got[id] ? 0 : advMeasure(s,id,ADV_TITLES[t][1])
			if (v > bestV) { bestV=v; best=id }
		}
		if (best >= 0) { got[best]=true; a.award(best,ADV_TITLES[t][0]) }
	}
	for (let id=0; id < s.pl.length; id++) if (!got[id]) a.award(id,AWARD_FALLBACK)
}

// Fin : règlement par la méta (metSettle, s.adv.won), puis titres.
function advFinish(s,a,won) {
	if (s.phase === PH_BILAN || s.phase === PH_OVER) return
	s.adv.won=won
	// Le dernier niveau finit au boss (advBossDown), sans advNext : il se scelle ici.
	if (won) advSeal(s,a)
	if (won && s.adv.gallery) metQueue(s,'CHRONO ' + advClockText(s.adv.gallery.t),rulFxColor('band'),3)
	metSettle(s,a)
	advAwards(s,a)
	if (s.phase !== PH_BILAN && s.phase !== PH_OVER) s.phase=PH_BILAN
}

// Sortie (2.11.1). Aventure : portail ouvert dès le départ, au boss à sa chute (sans attendre ses invocations) ; le
// groupe part quand tous les présents y sont 1,5 s d'affilée (A2) : on attend le plus lent. Puits : trous ouverts
// par l'étage (pitOpen), puis chacun plonge (pitDive). NOTE 2026-12 : plus de sortie par la mort de tous les
// monstres ni de premier arrivé qui emmène tout le monde.
function advExit(s,a) {
	const A=s.adv,P=s.pit
	if (!A.exitOpen && (P ? pitOpen(s) : !A.boss)) {
		A.exitOpen=true
		// Au départ d'un niveau ou d'un étage PLONGEE, rien à annoncer.
		if (A.t > 1) {
			metQueue(s,P ? 'TROUS OUVERTS' : 'SORTIE OUVERTE',rulFxColor('portal'))
			rulSfx(s,a,'power')
		}
	}
	if (!A.exitOpen || A.leaving) return
	if (s.exit < 0) { advNext(s,a); return }
	if (P) { pitDive(s,a); return }
	if (s.grid[s.exit] !== CELL_FLOOR) return
	let all=true,n=0,m=0
	for (let id=0; id < s.pl.length; id++) {
		const on=advPresent(s,id) && advOn(a,id)
		if (on) n++
		if (on && advOnPortal(s,id)) { A.inZone[id]+=1; m++ }
		else { A.inZone[id]=0; if (on) all=false }
	}
	A.gather=n > 0 && all ? A.gather + 1 : 0
	// Un seul manque à l'appel : DEPART DANS 10, remis à zéro dès qu'un autre quitte le portail.
	A.lag=n >= 2 && m === n - 1 ? (A.lag || 0) + 1 : 0
	if (A.lag === 1) metQueue(s,'DEPART DANS ' + ADV_LAG_SECONDS,rulFxColor('band'),3)
	if (A.gather < rulSteps(ADV_GATHER_SECONDS) && A.lag < rulSteps(ADV_LAG_SECONDS)) return
	// ECLAIREUR : le premier arrivé du groupe.
	let first=-1
	for (let id=0; id < s.pl.length; id++) if (A.inZone[id] > 0 && (first < 0 || A.inZone[id] > A.inZone[first])) first=id
	if (first >= 0) A.firstOut[first]+=1
	rulSfx(s,a,'power')
	advNext(s,a)
}

// Sur la sortie ou l'une de ses 8 voisines (A2).
function advOnPortal(s,id) {
	const p=s.pl[id],c=s.exit % s.cols,r=(s.exit - c) / s.cols
	return s.exit >= 0 && mAbs(p.c - c) <= 1 && mAbs(p.r - r) <= 1
}

// Plaque i tenue : un joueur présent (jamais un revenant) ou un pétard dessus ; jamais un monstre (A1).
function advPlaqueHeld(s,i) {
	const c=i % s.cols,r=(i - c) / s.cols
	for (let id=0; id < s.pl.length; id++) if (advPresent(s,id) && s.pl[id].c === c && s.pl[id].r === r) return true
	return s.bombs.some((b)=>b.c === c && b.r === r)
}

// Herses (A1), un pas : le groupe g s'ouvre 0,3 s après qu'une de ses plaques est tenue (une de chaque côté : celui
// qui est passé libère celui qui tenait), se referme 1 s après la relâche en clignotant, jamais sur un joueur, un
// pétard ou un butin. À 120 s sans boss, toutes cèdent pour de bon. A.plateT : pas tenus par joueur (PORTE-PLAQUE).
function advHerses(s,a) {
	const A=s.adv
	if (!isArr(s.herse) || !isArr(s.plaque) || A.ceded || !s.herse.some((h)=>h > 0)) return
	if (A.t >= rulSteps(ADV_HERSE_SECONDS) && !A.boss) {
		A.ceded=true
		for (let g=1; g <= 2; g++) advHerseSet(s,a,g,true)
		metQueue(s,'HERSES CEDENT',rulFxColor('band'),3)
		return
	}
	for (let id=0; id < s.pl.length; id++) {
		if (advPresent(s,id) && s.plaque[terIdx(s,s.pl[id].c,s.pl[id].r)] > 0) A.plateT[id]+=1
	}
	for (let g=1; g <= 2; g++) {
		const H=A.hx[g - 1]
		let held=false
		for (let i=0; i < s.plaque.length && !held; i++) held=s.plaque[i] === g && advPlaqueHeld(s,i)
		if (!H.open) {
			if (!held) H.t=0
			else if (H.t === 0) H.t=rulSteps(ADV_HERSE_OPEN)
			else if (--H.t === 0) advHerseSet(s,a,g,true)
		} else if (held) H.t=0
		else if (H.t === 0) H.t=rulSteps(ADV_HERSE_CLOSE)
		else if (H.t > 1) H.t-=1
		else if (!advHerseBusy(s,g)) advHerseSet(s,a,g,false)
	}
}

function advHerseSet(s,a,g,open) {
	const H=s.adv.hx[g - 1]
	let some=false
	for (let i=0; i < s.herse.length; i++) if (s.herse[i] === g) { s.grid[i]=open ? CELL_FLOOR : CELL_PILLAR; some=true }
	H.open=open; H.t=0
	if (some) rulSfx(s,a,open ? 'power' : 'bounce')
}

// Une case de la herse g occupée : joueur (même à cheval sur deux cases), pétard ou butin.
function advHerseBusy(s,g) {
	for (let i=0; i < s.herse.length; i++) {
		if (s.herse[i] !== g) continue
		const c=i % s.cols,r=(i - c) / s.cols
		if (s.pl.some((p)=>p.alive && !p.ghost && mAbs(p.x - c) < 1 && mAbs(p.y - r) < 1)) return true
		if (s.bombs.some((b)=>mAbs(b.x - c) < 1 && mAbs(b.y - r) < 1)) return true
		if (s.items[i] !== IT_NONE || s.adv.drops.some((d)=>d.c === c && d.r === r)) return true
		// NOTE 2026-12 (relecture 2.11.1) : une herse refermée sur la marque d'un tombé la changeait en pilier, et
		// rulReviveTick l'effaçait : il ne pouvait plus être relevé. La marque tient la herse ouverte comme un joueur.
		if (isArr(s.revive) && s.revive.some((m)=>m.c === c && m.r === r)) return true
	}
	return false
}

// Au Puits, l'étage suivant vient du jeu : a.nextStage est refusé en survie (P3).
function advNext(s,a) {
	advSeal(s,a)
	s.adv.leaving=true
	const G=s.adv.gallery
	if (G) {
		if (++G.k < ADV_GALLERY.length) advGalleryOpen(s,a)
		else advFinish(s,a,true)
	} else if (s.pit) pitNext(s,a)
	else a.nextStage()
}

// Décisions 6 et 10 (rulPulse), Aventure. NOTE 2026-12 (2.11.1, A4) : plus de secondes au bandeau, rien ne presse ;
// tension RUL_WARM devant un boss ou une herse qui clignote, RUL_HOT sous la FURIE. La Galerie (28) garde son chrono.
function advPulse(s,a) {
	const A=s.adv,blink=isArr(A.hx) && A.hx.some((h)=>h.open && h.t > 0)
	const hot=A.rage ? RUL_HOT : (A.boss || blink ? RUL_WARM : RUL_CALM)
	rulPulse(s,a,A.gallery ? A.gallery.t / FPS : null,hot)
}

// Un pas d'Aventure ; sons par le limiteur commun rulSfx (H2).
function advUpdate(s,a) {
	const A=s.adv
	if (!isArr(A.coinsN)) return
	// Lot 2 : vote, niveaux sautés, carte entre deux boss de la galerie : le jeu attend (advBefore).
	if (!s.pit && advBefore(s,a)) return
	s.n+=1; A.t+=1
	if (A.gallery) A.gallery.t+=1
	if (!s.pit) advPulse(s,a)
	// NOTE 2026-11 (C5, B8) : au premier pas, les commandes, ou le retour des revenants.
	if (A.t === 1) {
		for (let id=0; id < a.players.length; id++) {
			if (A.stage === 1) a.tell(a.players[id],ARC_TELL_PAD)
			else if (A.tellBack && A.tellBack[id]) a.tell(a.players[id],ARC_TELL_BACK)
		}
		A.tellBack=null
	}
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (p.ghost) { advGhost(s,a,id); continue }
		// Plongé (Puits) : il attend l'étage suivant, hors jeu.
		if (!p.alive || p.dove) continue
		if (A.away[id] > 0) {
			if (--A.away[id] === 0) { p.inv=rulSteps(INVULN_RT); rulFx(s,'spark',p.c,p.r,SPARK_SECONDS,id) }
			continue
		}
		advMovePlayer(s,a,id)
		advBelt(s,a,id)
		// NOTE 2026-11 : un appui refusé restait muet (C8).
		if (a.pressed(id,'a')) {
			const inp=a.input(id)
			if (!rulPlace(s,a,id)) rulSfx(s,a,'blip')
			// A10 : posé en glissade, sans croix, le pétard porte b.slide (GLISSADE).
			else if (A.slide[id] >= 0 && mAbs(inp.x) <= 0.5 && mAbs(inp.y) <= 0.5) s.bombs[s.bombs.length - 1].slide=true
		}
	}
	advSlideBombs(s,a)
	// A19 : pétards et butin d'un tapis avancent d'une case par 0,5 s (joueurs : advBelt).
	rulBeltBeat(s,a)
	// A12 : la dalle-canon tire sur la case symétrique 0,6 s après sa cible.
	rulDropTick(s,a)
	rulCountdown(s,a,1)
	rulIgniteDue(s,a)
	if (s.n % ADV_WAVE_STEPS === 0) {
		advBossBlast(s,a)
		const going=s.bombs.some((b)=>b.lit >= 0 && b.lit <= s.wave + 1),before=going ? s.grid.slice() : null
		rulWave(s,a)
		if (before) advCrates(s,a,before)
	}
	const fmap=advFlameMap(s)
	for (let id=0; id < s.pl.length; id++) {
		const fi=advPresent(s,id) && s.pl[id].inv === 0 ? fmap[terIdx(s,s.pl[id].c,s.pl[id].r)] : -1
		if (fi >= 0) rulHit(s,a,id,s.flames[fi].o)
	}
	advMonsters(s,a,fmap)
	advBoss(s,a)
	advMeet(s,a)
	advWarns(s,a)
	advCasualties(s,a)
	// Relève (idée 33) : règle et marque dans 20-regles (s.revive), retour ici.
	const up=rulReviveTick(s,a,(id)=>advPresent(s,id)) || []
	for (let k=0; k < up.length; k++) advRevive(s,a,up[k].id,up[k].by,up[k].c,up[k].r)
	if (A.medals && A.medals.t > 0) A.medals.t-=1
	if (rulAlive(s).length === 0) { advFinish(s,a,false); return }
	if (s.phase !== PH_PLAY) return
	if (!s.pit) advHerses(s,a)
	advExit(s,a)
	// NOTE 2026-12 (2.11.1, A4) : la FURIE ne vaut plus qu'à la Galerie ; Aventure et Puits n'ont plus ce chrono.
	if (A.gallery && !A.rage && A.t >= ADV_RAGE_SECONDS * FPS && (A.mons.length > 0 || A.boss)) {
		A.rage=true
		metQueue(s,'FURIE !',rulFxColor('bad'))
	}
	if (s.n % ADV_AWARD_EVERY === 0) advAwards(s,a)
}

// ===== Le Puits (avenant A15) : descente sans fin en coop, sur le moteur de l'Aventure =====
// s.pit : prevGoals et terrains pour A16 ; rubble = { row, t, dir, every, stop } (row : colonne si dir est horizontal,
// stop : dernière rangée qui tombe) ; every : I(d) en pas ; hole2 : second trou ; call : pas du DERNIER APPEL ; elan :
// 1 à 5 ; muts par indice de PIT_MUTS. NOTE 2026-12 (2.11.1, P1 à P4) : le front remplace mèche et spirale partout.
const PIT_CARD_SECONDS=0.6,PIT_CALL_SECONDS=4
// I(d) entre deux rangées : 2,5 s à l'étage 1, 0,05 de moins par étage, 1,2 au moins, moins SOL FRAGILE, puis facteurs ;
// 1 s au plus bas. Première rangée 2 s + I après la carte ; au boss, 6 rangées restent debout.
const PIT_FRONT_START=2.5,PIT_FRONT_STEP=0.05,PIT_FRONT_MIN=1.2,PIT_FRONT_FLOOR=1,PIT_FRONT_LEAD=2
const PIT_FRONT_KEEP=6,PIT_FRONT_GOAL={ relays: 1.3,escort: 1.5,cortege: 1.5,boss: 2 }
// Élan (P4) : +1 sous 6 × I, inchangé jusqu'à 10 × I, sinon ou si quelqu'un reste en haut, ×1 ; 10 points par cran.
const PIT_ELAN_MAX=5,PIT_ELAN_FAST=6,PIT_ELAN_SLOW=10,PIT_ELAN_PTS=10
// Boss revenu (étage 40 et après) : +25 % de coups et une garde de plus par tour.
const PIT_BOSS_GROW=0.25,PIT_BOSS_GATES=3

// Effet d'une mutation (0 sans elle) : lv au niveau k, au-delà le dernier plus step par niveau.
function pitMut(s,key) {
	const j=PIT_MUTS.map((m)=>m.key).indexOf(key),k=s.pit && j >= 0 ? s.pit.muts[j] : 0
	if (!(k > 0)) return 0
	const m=PIT_MUTS[j]
	return k <= m.lv.length ? m.lv[k - 1] : m.lv[m.lv.length - 1] + m.step * (k - m.lv.length)
}

// Descente neuve à l'init (pas de stage en survie) : tout repart (W2).
function pitInit(s,a) {
	s.pit={ depth: 0,goal: '',prevGoals: [],terrains: '',relays: [],rubble: null,card: 0,every: 0,hole2: -1,
		call: 0,elan: 1,elanMax: 1,tier: 0,muts: new Array(PIT_MUTS.length).fill(0),order: [],strayT: 0,share: 0,
		seen: 1,fresh: 0,favs: new Array(PIT_FAVORS.length).fill(0),convoy: null }
	pitFloor(s,a)
}

// Étage suivant : palier, carte, butin par paire d'images, front.
function pitFloor(s,a) {
	const P=s.pit
	// NOTE 2026-11 : la carte d'étage écrit le contrat (drwPitCard) ; SORTIE OUVERTE de l'étage d'avant passait devant.
	s.ann.length=0
	P.depth+=1
	if (P.depth % PIT_TIER === 0) pitTier(s,a)
	const g=terGenFloor(s,a,P.depth,a.players.length,{ goals: P.prevGoals,terrains: P.terrains })
	P.prevGoals=[P.goal,g.goal]; P.goal=g.goal; P.terrains=g.terrains
	advOpen(s,a,g)
	terFillLoot(s,a,g.sym,pitMut(s,'trap'))
	const A=s.adv
	A.stage=P.depth; A.world=P.tier % ADV_WORLDS.length
	P.relays=g.relays.map((q)=>({ i: q.i,lit: false,twin: q.twin }))
	pitConvoyGoal(s,a)
	// Front parti du bord des départs (g.side, sens de DIRS) : tous à la même distance de lui et des deux trous.
	const n=DIRS[g.side][0] !== 0 ? s.cols : s.rows,step=DIRS[g.side][0] + DIRS[g.side][1],row=step > 0 ? 0 : n - 1
	P.every=pitEvery(s,a); P.call=0
	P.rubble={ row: row,t: rulSteps(PIT_FRONT_LEAD) + P.every,dir: g.side,every: P.every,
		stop: row + step * (n - 1 - (P.goal === 'boss' ? PIT_FRONT_KEEP : 0)) }
	const far=pitFree(s,GEN_SAFE_DIST)
	// Faveur RESERVE (30) : son prix, un ÉCLAIR de plus par étage, s'ajoute à la mutation ECLAIRS.
	for (let k=0; k < pitMut(s,'bolt') + pitFav(s,'reserve') && far.length > 0; k++) {
		const i=far.splice(a.randInt(0,far.length - 1),1)[0]
		advNewMon(s,MON_ECLAIR,i % s.cols,mFloor(i / s.cols))
	}
	// NOTE 2026-11 : un genre de monstre neuf est nommé sur la carte d'étage (P7) ; seen et fresh en bits par genre (de
	// deux nouveaux venus d'un étage, un seul était nommé : 8 % des descentes).
	P.fresh=0
	for (let k=0; k < A.mons.length; k++) {
		const bit=1 << A.mons[k].k
		if (!(P.seen & bit)) { P.fresh|=bit; P.seen|=bit }
	}
	if (A.boss) {
		A.boss.lap=mFloor((P.depth / PIT_BOSS_EVERY - 1) / ADV_BOSSES.length)
		pitBoss(A.boss,A.boss.lap)
		advBossFit(s,a)
	}
	P.strayT=rulSteps(pitMut(s,'stray'))
	P.card=rulSteps(PIT_CARD_SECONDS)
	s.phase=PH_STAGE
	pitFavorVote(s,a)
}

// Palier (P7) : mutation suivante d'un tirage sans remise refait tous les PIT_MUTS.length paliers (35 étages, A19).
function pitTier(s,a) {
	const P=s.pit,n=PIT_MUTS.length
	if (P.tier % n === 0) P.order=a.shuffle(PIT_MUTS.map((m,j)=>j))
	P.muts[P.order[P.tier % n]]+=1
	P.tier+=1
}

// Boss d'un tour suivant : plus de coups et de gardes, réparties sur sa vie.
function pitBoss(B,lap) {
	if (lap <= 0) return
	const def=ADV_BOSSES[B.k],n=mMin(PIT_BOSS_GATES,def.gates.length + lap)
	B.max=mRound(def.hp * (1 + PIT_BOSS_GROW * lap))
	B.hp=B.max; B.gates=[]
	for (let j=1; j < n; j++) B.gates.push(mRound(B.max * (n - j) / n))
	B.gates.push(1)
}

// Décisions 6 et 10 (rulPulse), Puits (P1) : secondes avant que le front atteigne la rangée des trous (rien au boss,
// où il s'arrête avant) ; RUL_WARM sous PIT_WARM_SECONDS et devant un boss ; DERNIER APPEL : ses secondes, RUL_HOT.
const PIT_WARM_SECONDS=10
function pitPulse(s,a) {
	const P=s.pit,left=pitFrontLeft(s)
	if (P.call > 0) { rulPulse(s,a,P.call / FPS,RUL_HOT); return }
	rulPulse(s,a,left >= 0 ? left / FPS : null,s.adv.boss || (left >= 0 && left <= PIT_WARM_SECONDS * FPS) ? RUL_WARM : RUL_CALM)
}

// Pas avant que le front fasse tomber la rangée des trous, -1 s'il n'y arrive pas (boss) ou l'a passée.
function pitFrontLeft(s) {
	const R=s.pit && s.pit.rubble
	if (!R || s.exit < 0) return -1
	const step=DIRS[R.dir][0] + DIRS[R.dir][1],k=(terFrontLine(s,R.dir,s.exit) - R.row) * step
	return k < 0 || (R.stop - R.row) * step < k ? -1 : R.t + k * R.every
}

// I(d) en pas (P1, P5) : profondeur, SOL FRAGILE, effectif, difficulté, type d'étage, faveurs SOL SOLIDE et PAS FEUTRES.
function pitEvery(s,a) {
	const P=s.pit,base=mMax(PIT_FRONT_MIN,PIT_FRONT_START - PIT_FRONT_STEP * (P.depth - 1)) - pitMut(s,'fuse')
	const k=advTeam(a,PIT_TEAM_FUSE) * DIFF_PIT_FUSE[advDiff(a)] * (PIT_FRONT_GOAL[P.goal] || 1) *
		Math.pow(1 + PIT_FAV_SOLID,pitFav(s,'meche')) * Math.pow(1 - PIT_FAV_FRAIL,pitFav(s,'calme'))
	return rulSteps(mMax(PIT_FRONT_FLOOR,base * k))
}

// Trous ouverts par l'étage (P2) : bouchons cassés (PLONGEE), fusées allumées, convoi arrivé, boss tombé.
function pitOpen(s) {
	const P=s.pit
	if (P.convoy) return P.convoy.home
	// Une fusée ensevelie par le front compte allumée : sinon l'étage ne s'ouvrirait plus.
	if (P.goal === 'relays') return P.relays.every((f)=>f.lit || s.grid[f.i] === CELL_STONE)
	return P.goal !== 'boss' || !s.adv.boss
}

// Les trous de l'étage : [s.exit, hole2] valides.
function pitHoles(s) {
	return [s.exit,s.pit ? s.pit.hole2 : -1].filter((i)=>i >= 0)
}

// Trou i ouvert : l'étage l'a ouvert et ni caisse (bouchon) ni pierre dessus.
function pitHoleOpen(s,i) {
	return !!s.adv.exitOpen && i >= 0 && s.grid[i] === CELL_FLOOR
}

// Plongeon (P3) : un présent sur un trou ouvert quitte l'étage ; au premier, DERNIER APPEL. L'étage finit quand tous
// les connectés encore en haut ont plongé ou à la fin de l'appel ; le premier compte au titre ECLAIREUR.
function pitDive(s,a) {
	const P=s.pit,A=s.adv
	let up=0
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (p.dove) continue
		const i=terIdx(s,p.c,p.r)
		if (advPresent(s,id) && pitHoles(s).indexOf(i) >= 0 && pitHoleOpen(s,i)) {
			p.dove=true; p.inv=0
			rulSfx(s,a,'power')
			if (P.call === 0) {
				P.call=rulSteps(PIT_CALL_SECONDS); A.firstOut[id]+=1
				metQueue(s,'DERNIER APPEL',rulFxColor('bad'),3)
			}
		} else if (rulOn(p) && advOn(a,id)) up++
	}
	if (P.call > 0 && (up === 0 || --P.call === 0)) advNext(s,a)
}

// Un pas : la carte fige le jeu ; sous une pierre, monstre vaincu, joueur revenant.
function pitUpdate(s,a) {
	const P=s.pit
	if (!P) return
	if (s.phase === PH_STAGE) {
		// Faveurs (30) : la carte d'étage attend la fin du vote, front arrêté.
		if (s.vote) { advVoteStep(s,a); return }
		pitPulse(s,a)
		if (--P.card <= 0) s.phase=PH_PLAY
		return
	}
	advUpdate(s,a)
	if (s.phase === PH_PLAY || s.phase === PH_STAGE) pitPulse(s,a)
	if (s.phase !== PH_PLAY) return
	pitGoal(s,a)
	if (s.phase !== PH_PLAY) return
	pitConvoy(s,a)
	pitStray(s,a)
	for (let k=s.adv.mons.length - 1; k >= 0; k--) {
		const m=s.adv.mons[k]
		if (s.grid[terIdx(s,mRound(m.x),mRound(m.y))] === CELL_STONE) advMonDown(s,a,k,NO_OWNER)
	}
	for (let id=0; id < s.pl.length; id++) if (!s.pl[id].alive && !s.pl[id].ghost) advToRim(s,a,id)
}

// Front d'effondrement (P1) : une rangée tous les I(d) depuis le bord des départs, après 1 s de clignotement (dessin).
// Passé le dernier rang sans aucun plongeon, l'équipe est écrasée : la descente finit (P3). Au boss, il s'arrête à
// stop et l'arène tient. NOTE 2026-12 (banc 2.11.1, 8 robots, graine 56301) : un boss jamais vaincu figeait l'étage
// sans fin ; passé PIT_BOSS_HOLD s d'arrêt, le front repart jusqu'au bout (R.held), comme la spirale d'avant.
const PIT_BOSS_HOLD=90
function pitGoal(s,a) {
	const P=s.pit,R=P.rubble,holes=pitHoles(s)
	// NOTE 2026-12 (relecture 2.11.1) : les deux trous en pierre sans plongeon, l'étage n'a plus d'issue ; attendre le
	// dernier rang laissait jusqu'à 16 s de jeu sans chrono ni tension. La descente finit tout de suite.
	if (P.call === 0 && holes.length > 0 && holes.every((i)=>s.grid[i] === CELL_STONE)) { P.rubble=null; advFinish(s,a,false); return }
	if (!R || --R.t > 0) return
	terFrontCells(s,R.dir,R.row).forEach((i)=>pitCrush(s,a,i,'sol'))
	rulShake(s,a,0.4)
	const step=DIRS[R.dir][0] + DIRS[R.dir][1]
	R.t=R.every
	if (R.row !== R.stop) { R.row+=step; return }
	// NOTE 2026-12 (banc 2.11.1, 2 robots, graine 48329) : boss tombé avant l'arrêt du front, l'arène tenait sans fin
	// si personne ne plongeait. Le front repart alors aussitôt, comme à un étage sans boss.
	if (P.goal === 'boss' && !R.held) {
		R.held=true; R.row+=step; R.t=s.adv.boss ? rulSteps(PIT_BOSS_HOLD) : R.every
		R.stop=step > 0 ? (DIRS[R.dir][0] !== 0 ? s.cols : s.rows) - 1 : 0
		return
	}
	P.rubble=null
	if ((P.goal !== 'boss' || R.held) && P.call === 0) advFinish(s,a,false)
}

// PIERRES FOLLES : une pierre sur une case libre, ombrée comme la spirale (A1, T20).
function pitStray(s,a) {
	const P=s.pit,every=pitMut(s,'stray')
	if (every <= 0) return
	if (--P.strayT > 0) return
	P.strayT=rulSteps(every)
	const before=rulExitReach(s,[],-1),free=pitFree(s,0).filter((i)=>!rulStoneHold(s,i,[],before))
	const n=s.adv.warn.length,i=free.length > 0 ? free[a.randInt(0,free.length - 1)] : -1
	if (i >= 0) advWarn(s,i % s.cols,mFloor(i / s.cols),WARN_STONE)
	if (s.adv.warn.length > n) s.adv.warn[n].t=STONE_WARN * (rulSteps(RT_STONE_SECONDS) + 1)
}

// Pierre sur la case i : comme rulStone, elle écrase joueur, pétard et butin ; why : cause dite au joueur ('sol' pour
// le front, MET_BLAME). Un plongé n'est plus sur l'étage.
// NOTE 2026-12 (banc 2.11, Q3-1) : seul, l'EBOULEMENT finissait une descente sur deux (aucun coéquipier pour
// continuer) : 6,5 étages contre 9,5 à quatre. Seul avec plus d'une vie, on n'en perd qu'une et on glisse à la case
// libre la plus proche ; en équipe, la pierre prend tout (C3-022, fidèle). NOTE 2026-12 (passe 2.11) : à deux aussi
// (PIT_SPARE_MAX) : 6 descentes sur 16 finissaient sous l'éboulement, 7 étages contre 10 à quatre. sparedAt est par
// joueur : un coéquipier écrasé au même pas perd bien sa vie.
const PIT_SPARE_MAX=2
function pitCrush(s,a,i,why) {
	if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) return
	const c=i % s.cols,r=(i - c) / s.cols,spared=[]
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id],on=p.alive && !p.ghost && !p.dove && p.c === c && p.r === r
		// Glissé dans la même rangée, il est repoussé encore, sans reperdre de vie au même pas.
		const again=!!s.pit && isArr(s.pit.sparedAt) && s.pit.sparedAt[id] === s.n
		if (on && a.players.length <= PIT_SPARE_MAX && (p.lives > 1 || again)) {
			if (!again) {
				p.lives-=1
				p.stats.taken+=1
				rulBlame(s,id,why || 'pierre',NO_OWNER,false)
				// NOTE 2026-12 (Y5, intégration 2.12.1) : vie perdue sous la pierre ou le sol, dite à la salle comme les autres ;
				// a.cause seul, sans rulShock, dont l'arrêt sur coup changerait le rythme du Puits.
				if (typeof a.cause === 'function') a.cause(id,why === 'sol' ? 'SOL EFFONDRE' : RUL_CAUSE_TEXT.pierre)
				if (s.pit) { if (!isArr(s.pit.sparedAt)) s.pit.sparedAt=[]; s.pit.sparedAt[id]=s.n }
			}
			spared.push(id)
		} else if (on) {
			p.outBy=NO_OWNER
			rulBlame(s,id,why || 'pierre',NO_OWNER,true)
			rulEliminate(s,a,id)
		}
	}
	const bi=rulBombAt(s,c,r)
	if (bi >= 0) s.bombs.splice(bi,1)
	s.items[i]=IT_NONE; s.loot[i]=LOOT_NONE; s.grid[i]=CELL_STONE
	rulFx(s,'stone',c,r,STONE_FALL_SECONDS)
	for (const id of spared) {
		const p=s.pl[id],to=terNearestEmpty(s,c,r,a,true)
		if (to < 0) { p.outBy=NO_OWNER; rulEliminate(s,a,id); continue }
		p.c=p.x=to % s.cols; p.r=p.y=(to - p.c) / s.cols
		if (s.arc && s.arc.m && s.arc.m[id]) { s.arc.m[id].v=0; s.arc.m[id].portal=-1 }
		p.inv=rulSteps(INVULN_RT)
		// NOTE 2026-12 (banc 2.11, graine 134062) : advCasualties voyait la vie perdue et renvoyait le joueur à son départ
		// déjà muré : seul dans la pierre, plus aucune pierre ne tombait, l'étage durait sans fin. Coup compté ici, la
		// glissade est son seul retour.
		if (s.adv && isArr(s.adv.taken)) { s.adv.taken[id]=p.stats.taken; s.adv.streak[id]=0 }
		rulFx(s,'spark',p.c,p.r,SPARK_SECONDS,id)
		rulSfx(s,a,'hit')
		a.rumble(id,200)
	}
}

// Sol loin des départs, hors sortie et fusées (Puits) ; base d'advTeamFree.
function pitFree(s,far) {
	const out=[]
	for (let i=0; i < s.grid.length; i++) {
		const c=i % s.cols,r=(i - c) / s.cols
		if (s.grid[i] !== CELL_FLOOR || i === s.exit || (s.pit && (i === s.pit.hole2 || s.pit.relays.some((f)=>f.i === i)))) continue
		if (s.spawns.every((sp)=>mAbs(sp[0] - c) + mAbs(sp[1] - r) >= far)) out.push(i)
	}
	return out
}

// Retour sûr : du sol que le front ne prendra pas pendant les 2 s dehors (une rangée de marge).
function pitSafe(s,a,spot) {
	const R=s.pit.rubble,near=R ? 1 + mCeil(rulSteps(ADV_AWAY_SECONDS) / R.every) : 0
	const ok=(c,r)=>s.grid[terIdx(s,c,r)] === CELL_FLOOR &&
		(!R || ((DIRS[R.dir][0] !== 0 ? c : r) - R.row) * (DIRS[R.dir][0] + DIRS[R.dir][1]) >= near)
	if (ok(spot[0],spot[1])) return spot
	let best=spot,bestD=1e9
	for (let i=0; i < s.grid.length; i++) {
		const c=i % s.cols,r=(i - c) / s.cols,d=mAbs(c - spot[0]) + mAbs(r - spot[1])
		if (d < bestD && ok(c,r)) { bestD=d; best=[c,r] }
	}
	return best
}

// Fin d'étage : Élan (P4) sur sa durée (A.t) et les connectés restés en haut ou revenants, points, étage suivant.
function pitNext(s,a) {
	const P=s.pit
	let left=0
	for (let id=0; id < s.pl.length; id++) if (advOn(a,id) && !s.pl[id].dove) left++
	P.elan=pitElanNext(P.elan || 1,s.adv.t,P.every,left)
	P.elanMax=mMax(P.elanMax || 1,P.elan)
	pitScore(s,a)
	pitFloor(s,a)
}

// Élan suivant (P4) : seuils en multiples de I(d), l'effectif et le type d'étage n'y changent rien.
function pitElanNext(elan,steps,every,left) {
	if (left > 0 || steps > PIT_ELAN_SLOW * every) return 1
	return steps < PIT_ELAN_FAST * every ? mMin(PIT_ELAN_MAX,elan + 1) : elan
}

// Points d'un étage sans faveur : 150 au plus, comme la prime de mèche d'avant (records comparables).
function pitFloorPoints(elan) {
	return PIT_PTS_FLOOR + PIT_ELAN_PTS * elan
}

// REC du Puits (Q2-9, L3-35) : record des comptes présents pour ce cran et cet effectif (s.meta.pitRec, metPitBest),
// ou le score de l'équipe s'il le passe ; jamais a.best, qui mêle crans et effectifs.
function pitRecord(s,a) {
	let team=0
	for (let id=0; id < a.players.length; id++) team+=a.score(id) || 0
	return mMax((s.meta && s.meta.pitRec) || 0,team)
}

// Points d'un étage (pitFloorPoints, Élan) à parts égales, le reste à tour de rôle : l'effectif n'y change rien.
function pitScore(s,a) {
	const P=s.pit,n=a.players.length
	// Faveur GROS BUTIN (30) : points de l'étage +25 % par prise.
	const pts=mFloor(pitFloorPoints(P.elan || 1) * (1 + PIT_FAV_POINTS * pitFav(s,'butin')))
	for (let id=0; id < n; id++) a.addScore(id,mFloor(pts / n) + ((id - P.share + n) % n < pts % n ? 1 : 0))
	P.share=(P.share + pts % n) % n
}

// ===== Tapis roulants sur le moteur de l'Aventure (avenant A19 : mutation TAPIS du Puits) =====
// Poussée du tapis après le pas (rulBeltCarry, comme l'Arcade), sur les couloirs d'advStep ; un autre pétardier
// présent l'arrête, pas un revenant ni un joueur sorti.
function advBelt(s,a,id) {
	const p=s.pl[id],inp=a.input(id),go=mAbs(inp.x) > 0.5 || mAbs(inp.y) > 0.5 ? p.dir : -1
	const open=(c,r,strict)=>{
		return advPass(s,p,c,r) &&
			(!strict || !s.pl.some((q,j)=>j !== id && advPresent(s,j) && q.c === c && q.r === r))
	}
	if (rulBeltCarry(s,a,id,go,p.speed,open,(d,dist)=>advStep(s,p,d,dist))) advRecell(s,a,id)
}

// ===== Lot 2 (2026-12) : difficulté, vote à la manette, reprise, galerie, faveurs, convois, boss de couleur =====
// NOTE 2026-12 : tout se choisit au grand écran, à la croix et au bouton A (C9 : Boom Royal n'a aucun phone()) ; un
// vote fige le jeu (PH_STAGE), ni front ni chrono ne courent.

// Difficulté de la coop (Q2-9) : indice dans DIFFS, relu à chaque niveau et étage ; classique par défaut.
function advDiff(a) {
	const k=DIFFS.indexOf(a.opt ? a.opt.difficulte : '')
	return k >= 0 ? k : 1
}

function advMonSpeed(s,a) {
	const fav=s.pit ? (1 + PIT_FAV_FAST * pitFav(s,'meche')) * (1 - PIT_FAV_SLOW * pitFav(s,'calme')) : 1
	return DIFF_MON_SPEED[advDiff(a)] * mMax(PIT_FAV_SPEED_MIN,fav)
}

// PV et gardes d'un boss neuf × DIFF_BOSS_HP (et GROS BUTIN au Puits) ; gardes dans l'ordre, la dernière à 1.
function advBossFit(s,a) {
	const B=s.adv.boss
	if (!B) return
	const k=DIFF_BOSS_HP[advDiff(a)] * (1 + PIT_FAV_BOSS * pitFav(s,'butin')) * advTeam(a,ADV_TEAM_BOSS)
	B.max=mMax(2,mRound(B.max * k))
	B.hp=B.max
	let hi=B.max
	B.gates=B.gates.map((g)=>{
		const v=g <= 1 ? 1 : a.clamp(mRound(g * k),2,hi - 1)
		hi=v
		return v
	}).filter((g,j,all)=>j === 0 || g < all[j - 1])
}

// Sans a.connected (aperçus d'une copie figée du noyau), tous sont connectés.
function advOn(a,id) {
	const w=a.players[id]
	return !!w && (typeof a.connected !== 'function' || a.connected(w))
}

// Vote (27, 28, 30) : 6 s au plus, moins si tous les connectés ont voté.
const ADV_VOTE_SECONDS=6,ADV_VOTE_SHOW=1
// Un robot vote à 1 s, 1,5 s, 2 s… : jamais tous au même pas, assez tôt pour ne pas faire durer.
const ADV_VOTE_BOT=0.5
const ADV_VOTE_NAMES={ monde1: 'MONDE 1',monde2: 'MONDE 2',monde3: 'MONDE 3',galerie: 'GALERIE DES BOSS' }

function advVoteOpen(s,a,kind,cards) {
	const t=rulSteps(ADV_VOTE_SECONDS),all=(v)=>new Array(a.players.length).fill(v)
	s.vote={ kind: kind,cards: cards,cur: all(0),pick: all(-1),held: all(0),t: t,max: t,won: -1,show: 0 }
	s.phase=PH_STAGE
}

// Un pas de vote ; le résultat (advVoted) au pas où l'affichage du gagnant finit. Un geste de la croix = une carte.
function advVoteStep(s,a) {
	const V=s.vote,n=V.cards.length
	rulPulse(s,a,V.won < 0 ? V.t / FPS : null,RUL_CALM)
	if (V.won >= 0) { if (--V.show <= 0) advVoted(s,a,V.won); return }
	// NOTE 2026-12 : un robot ne vote que sans humain connecté : trois robots au hasard l'emportaient sur le seul humain.
	const humans=a.players.some((w,id)=>advOn(a,id) && !w.bot)
	let all=true
	for (let id=0; id < a.players.length; id++) {
		if (!advOn(a,id)) continue
		if (a.players[id].bot) {
			if (humans) continue
			if (V.pick[id] < 0 && V.max - V.t >= rulSteps(ADV_VOTE_BOT * (id + 2))) {
				V.cur[id]=V.pick[id]=a.randInt(0,n - 1)
			}
		} else {
			const inp=a.input(id),d=inp.x > 0.5 || inp.y > 0.5 ? 1 : (inp.x < -0.5 || inp.y < -0.5 ? -1 : 0)
			if (d !== 0 && d !== V.held[id]) V.cur[id]=(V.cur[id] + d + n) % n
			V.held[id]=d
			if (a.pressed(id,'a')) { V.pick[id]=V.cur[id]; rulSfx(s,a,'blip') }
		}
		if (!(V.pick[id] >= 0 && V.pick[id] < n)) all=false
	}
	if (--V.t > 0 && !all) return
	const got=new Array(n).fill(0)
	for (let id=0; id < V.pick.length; id++) {
		if (V.pick[id] >= 0 && V.pick[id] < n && advOn(a,id) && !(humans && a.players[id].bot)) got[V.pick[id]]+=1
	}
	const most=Math.max.apply(null,got),tied=[]
	for (let k=0; k < n; k++) if (got[k] === most) tied.push(k)
	V.won=most === 0 ? 0 : tied[tied.length > 1 ? a.randInt(0,tied.length - 1) : 0]
	V.show=rulSteps(ADV_VOTE_SHOW)
	rulSfx(s,a,'power')
}

// Reprise (27) : cartes du vote du niveau 1 selon le niveau atteint (sv.adv) des humains connectés ; la galerie (28)
// si l'un d'eux est allé au bout (sv.adv vaut 12).
function advWorldCards(s,a) {
	let reach=0
	for (let id=0; id < a.players.length; id++) {
		if (!advOn(a,id) || a.players[id].bot) continue
		const sv=metReadSave(s,a,id)
		if (sv) reach=mMax(reach,sv.adv)
	}
	const cards=['monde1']
	if (reach > ADV_PER_WORLD) cards.push('monde2')
	if (reach > 2 * ADV_PER_WORLD) cards.push('monde3')
	if (reach >= ADV_LEVELS.length) cards.push('galerie')
	return cards
}

function advAnnounce(s,k) {
	const lvl=ADV_LEVELS[k]
	if (k % ADV_PER_WORLD === 0) metQueue(s,ADV_WORLDS[mFloor(k / ADV_PER_WORLD)],rulFxColor('band'))
	metQueue(s,lvl.idea,rulFxColor(lvl.boss >= 0 ? 'bad' : 'ice'))
}

// Galerie des boss (28) : les trois niveaux de boss à la suite dans le niveau 1 du noyau ; chrono par a.clock.
// NOTE 2026-12 : sauter au niveau 12 par a.nextStage coûterait 11 cartes de 1,5 s ; la galerie n'est pas une
// progression, la carte NIVEAU du noyau n'y a rien à dire.
const ADV_GALLERY=[3,7,11],ADV_GALLERY_CARD=1.5

function advGalleryOpen(s,a) {
	const A=s.adv,G=A.gallery,k=ADV_GALLERY[G.k]
	advLevel(s,a,k)
	metQueue(s,A.boss ? ADV_BOSSES[A.boss.k].name : ADV_LEVELS[k].idea,rulFxColor('bad'))
	G.card=G.k > 0 ? rulSteps(ADV_GALLERY_CARD) : 0
	if (G.card > 0) s.phase=PH_STAGE
}

function advClockText(steps) {
	const t=mFloor(steps / FPS)
	return mFloor(t / 60) + ':' + String(t % 60).padStart(2,'0')
}

// Résultat d'un vote. Monde 2 ou 3 : niveaux d'avant passés par a.nextStage (cartes et compteur du noyau justes).
function advVoted(s,a,w) {
	const V=s.vote,key=V.cards[w]
	s.vote=null
	if (V.kind === 'faveur') { pitFavor(s,a,key); return }
	const A=s.adv
	s.phase=PH_PLAY
	if (key === 'galerie') {
		A.gallery={ k: 0,t: 0,card: 0 }
		metQueue(s,'GALERIE',rulFxColor('band'))
		advGalleryOpen(s,a)
		return
	}
	const lv=1 + ADV_PER_WORLD * (key.charAt(5) - 1)
	if (lv === 1) { advAnnounce(s,0); return }
	A.from=lv; A.skip=lv; s.phase=PH_STAGE
	metQueue(s,'VERS ' + ADV_VOTE_NAMES[key],rulFxColor('band'))
	a.nextStage()
}

// Avant le jeu : vote, niveaux sautés, carte entre deux boss de la galerie ; vrai s'il a pris le pas.
function advBefore(s,a) {
	const A=s.adv
	if (s.vote) { advVoteStep(s,a); return true }
	if (A.skip > 0) {
		if (a.stage < A.skip) a.nextStage()
		return true
	}
	const G=A.gallery
	if (G && G.card > 0) {
		rulPulse(s,a,G.t / FPS,RUL_CALM)
		if (--G.card === 0) s.phase=PH_PLAY
		return true
	}
	return false
}

// Faveurs de palier (30) : après chaque boss du Puits, l'équipe vote entre deux cartes qui donnent et reprennent pour
// toute la descente (s.pit.favs). Communes à l'équipe : aucune place n'y gagne.
const PIT_FAVORS=[
	{ key: 'reserve',name: 'RESERVE',gain: '+1 PETARD',cost: '+1 ECLAIR' },
	{ key: 'meche',name: 'SOL SOLIDE',gain: 'SOL PLUS LENT',cost: 'MONSTRES +10%' },
	{ key: 'calme',name: 'PAS FEUTRES',gain: 'MONSTRES -15%',cost: 'SOL PLUS VIF' },
	{ key: 'butin',name: 'GROS BUTIN',gain: 'POINTS +25%',cost: 'BOSS +25% PV' },
]
// NOTE 2026-12 (2.11.1, P5) : mêmes clés et même tirage ; la mèche n'est plus, SOL SOLIDE (clé meche) ralentit le
// front de 15 %, PAS FEUTRES (calme) l'accélère de 10 % (PIT_FAV_SOLID, PIT_FAV_FRAIL, sur I(d) dans pitEvery).
const PIT_FAV_FAST=0.1,PIT_FAV_SLOW=0.15,PIT_FAV_SPEED_MIN=0.5,PIT_FAV_SOLID=0.15,PIT_FAV_FRAIL=0.1
const PIT_FAV_POINTS=0.25,PIT_FAV_BOSS=0.25

function pitFavIdx(key) {
	return PIT_FAVORS.findIndex((f)=>f.key === key)
}

function pitFav(s,key) {
	const j=pitFavIdx(key)
	return s.pit && isArr(s.pit.favs) && j >= 0 ? s.pit.favs[j] || 0 : 0
}

// Vote de deux faveurs tirées, sur la carte de l'étage qui suit un boss.
function pitFavorVote(s,a) {
	const P=s.pit
	if (P.depth <= 1 || (P.depth - 1) % PIT_BOSS_EVERY !== 0) return
	const two=a.shuffle(PIT_FAVORS.map((f)=>f.key)).slice(0,2)
	advVoteOpen(s,a,'faveur',two)
}

// Faveur votée : RESERVE et front dès cet étage (le vote tient sur sa carte, le front n'est pas parti), le reste aux
// suivants.
function pitFavor(s,a,key) {
	const P=s.pit,j=pitFavIdx(key)
	if (j < 0) return
	P.favs[j]+=1
	if (key === 'reserve') s.pl.forEach((p)=>{ if (p.cap < RUL_CAP_BOMBS_RT) { p.cap+=1; p.stock+=1 } })
	P.every=pitEvery(s,a)
	if (P.rubble) { P.rubble.every=P.every; P.rubble.t=rulSteps(PIT_FRONT_LEAD) + P.every }
	metQueue(s,PIT_FAVORS[j].name,rulFxColor('band'))
}

// Contrats ESCORTE et CORTEGE ROYAL (31), à la place d'un étage de fusées dès l'étage 4 : un objet à mener à la sortie.
// ESCORTE : lampion fragile qui avance seul si on l'accompagne ; CORTEGE : palanquin qui n'avance que porté, deux fois
// plus vite à deux (porteurs et éclaireurs). Seul, on y arrive aussi.
const PIT_CONVOY_FROM=4,PIT_CONVOYS={ escort: { name: 'LAMPION',hp: 3,speed: 1,reach: 2.5 },
	cortege: { name: 'CORTEGE',hp: 5,speed: 0.8,reach: 1.2 } }
const PIT_CONVOY_LOSS=1,PIT_CONVOY_BACK=3,PIT_CONVOY_INV=1,PIT_CONVOY_CRATE=4

// Étage de fusées changé en convoi deux fois sur trois, sur la même carte.
function pitConvoyGoal(s,a) {
	const P=s.pit
	P.convoy=null
	if (P.goal !== 'relays' || P.depth < PIT_CONVOY_FROM || s.exit < 0) return
	const r=a.randInt(0,2)
	if (r === 0) return
	P.goal=r === 1 ? 'escort' : 'cortege'
	P.prevGoals[1]=P.goal
	P.relays=[]
	const c=s.spawns[0][0],y=s.spawns[0][1],hp=PIT_CONVOYS[P.goal].hp
	P.convoy={ kind: P.goal,x: c,y: y,c: c,r: y,tc: c,tr: y,sc: c,sr: y,hp: hp,max: hp,inv: 0,home: false,
		carry: 0,lost: 0 }
}

// Pas vers le trou le plus proche (P2), -1 pour attendre. Chemin comme rulExitReach (caisses et pétards passables) ;
// arrêté devant une caisse ou un pétard, le convoi attend que les éclaireurs ouvrent la route.
function pitConvoyDir(s,C) {
	const best=pitConvoyNext(s,C)
	if (best < 0) return -1
	return terFree(s,C.c + DIRS[best][0],C.r + DIRS[best][1],true) ? best : -1
}

// Caisse qui barre le prochain pas du convoi, ou -1. NOTE 2026-12 (2.11.0) : lue par aiPitDig (70-ia) : seul, le robot
// restait à côté d'un convoi arrêté sans ouvrir la route (Puits à 1 : médiane 3 étages au banc).
function pitConvoyBlock(s,C) {
	const best=pitConvoyNext(s,C)
	if (best < 0) return -1
	const j=terIdx(s,C.c + DIRS[best][0],C.r + DIRS[best][1])
	return s.grid[j] === CELL_CRATE ? j : -1
}

// Sens du prochain pas vers l'un des deux trous, sol libre ou non, ou -1.
function pitConvoyNext(s,C) {
	// Une caisse coûte PIT_CONVOY_CRATE pas : un détour par le sol libre passe avant une route à ouvrir.
	const far=new Array(s.grid.length).fill(-1),done=new Array(s.grid.length).fill(false)
	pitHoles(s).forEach((i)=>{ far[i]=0 })
	for (let guard=0; guard < s.grid.length; guard++) {
		let i=-1
		for (let j=0; j < far.length; j++) if (far[j] >= 0 && !done[j] && (i < 0 || far[j] < far[i])) i=j
		if (i < 0) break
		done[i]=true
		const c=i % s.cols,r=(i - c) / s.cols
		for (let d=0; d < DIRS.length; d++) {
			const j=terIdx(s,c + DIRS[d][0],r + DIRS[d][1])
			if (!terIn(s,c + DIRS[d][0],r + DIRS[d][1]) || s.grid[j] === CELL_PILLAR || s.grid[j] === CELL_STONE) continue
			const v=far[i] + (s.grid[j] === CELL_CRATE ? PIT_CONVOY_CRATE : 1)
			if (far[j] < 0 || v < far[j]) far[j]=v
		}
	}
	let best=-1,bestD=far[terIdx(s,C.c,C.r)] >= 0 ? far[terIdx(s,C.c,C.r)] : 1e9
	for (let d=0; d < DIRS.length; d++) {
		const cc=C.c + DIRS[d][0],rr=C.r + DIRS[d][1],f=terIn(s,cc,rr) ? far[terIdx(s,cc,rr)] : -1
		if (f >= 0 && f < bestD) { bestD=f; best=d }
	}
	return best
}

// Un pas du convoi : coups, porteurs, marche. Perdu : la rangée suivante du front tombe dans 1 s (après son clignotement),
// un neuf repart près du départ 3 s plus tard ; les trous attendent son arrivée à l'un d'eux (pitOpen).
function pitConvoy(s,a) {
	const C=s.pit.convoy
	if (!C || C.home) return
	const def=PIT_CONVOYS[C.kind]
	if (C.lost > 0) {
		if (--C.lost > 0) return
		// Au plus près du départ, hors des pierres à venir (pitSafe) ; sans sol libre, plus tard.
		const sp=pitSafe(s,a,[C.sc,C.sr])
		if (s.grid[terIdx(s,sp[0],sp[1])] !== CELL_FLOOR) { C.lost=rulSteps(PIT_CONVOY_BACK); return }
		C.x=C.c=C.tc=sp[0]; C.y=C.r=C.tr=sp[1]; C.hp=C.max
		C.inv=rulSteps(PIT_CONVOY_INV)
		metQueue(s,def.name + ' REPART',rulFxColor('band'))
	}
	if (C.inv > 0) C.inv-=1
	const i=terIdx(s,C.c,C.r)
	let hit=s.grid[i] === CELL_STONE ? C.hp : 0
	if (!hit && C.inv === 0) {
		const fi=advFlameMap(s)[i],foes=s.adv.mons.concat(s.adv.boss ? [s.adv.boss] : [])
		if (fi >= 0 || foes.some((m)=>a.dist(m.x,m.y,C.x,C.y) < (m.max ? ADV_BOSS_TOUCH : ADV_TOUCH))) hit=1
	}
	if (hit > 0) {
		C.hp=mMax(0,C.hp - hit)
		C.inv=rulSteps(PIT_CONVOY_INV)
		rulSfx(s,a,'hit')
		if (C.hp > 0) return
		C.lost=rulSteps(PIT_CONVOY_BACK)
		if (s.pit.rubble) s.pit.rubble.t=mMin(s.pit.rubble.t,rulSteps(PIT_CONVOY_LOSS))
		metQueue(s,def.name + ' PERDU',rulFxColor('bad'))
		return
	}
	C.carry=0
	for (let id=0; id < s.pl.length; id++) {
		if (advPresent(s,id) && a.dist(s.pl[id].x,s.pl[id].y,C.x,C.y) <= def.reach) C.carry+=1
	}
	if (C.carry === 0) return
	let dist=def.speed * (C.kind === 'cortege' && C.carry >= 2 ? 2 : 1) * a.dt
	for (let guard=0; guard < 2 && dist > ADV_EPS; guard++) {
		if (C.x === C.tc && C.y === C.tr) {
			C.c=C.tc; C.r=C.tr
			if (pitHoles(s).indexOf(terIdx(s,C.c,C.r)) >= 0) { C.home=true; rulSfx(s,a,'power'); return }
			const d=pitConvoyDir(s,C)
			if (d < 0) return
			C.tc=C.c + DIRS[d][0]; C.tr=C.r + DIRS[d][1]
		}
		dist=advGlide(C,dist)
	}
}

// Boss de couleur (32) : la garde ne cède qu'aux pétards des joueurs de B.gc (forme et couleur dessinées), pas au
// combo. Une couleur dès deux joueurs présents ; GARDE DOUBLE à trois ou plus, au boss du monde 3 et au Puits dès le
// deuxième tour des boss. Seul, le combo en solo reste (advBossResolve).
function advGuardCount(s,a,B) {
	let n=0
	for (let id=0; id < s.pl.length; id++) if (advOn(a,id) && advPresent(s,id)) n++
	if (n < 2) return 0
	return n >= 3 && (B.k === ADV_BOSSES.length - 1 || B.lap > 0) ? 2 : 1
}

// Un joueur de plus pour la garde, connecté et en jeu (sorti 2 s : oui ; revenant : non), ou -1.
function advGuardPick(s,a,B) {
	const out=[]
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		if (advOn(a,id) && p.alive && !p.ghost && !B.gc.includes(id)) out.push(id)
	}
	return out.length > 0 ? out[a.randInt(0,out.length - 1)] : -1
}

function advGuardUp(s,a,B,n) {
	B.gc=[]
	for (let k=0; k < n; k++) {
		const id=advGuardPick(s,a,B)
		if (id >= 0) B.gc.push(id)
	}
	B.guard=true
	const name=B.gc.length === 1 && a.players[B.gc[0]] ? metClean(a.players[B.gc[0]].name,8) : ''
	metQueue(s,name ? 'GARDE ' + name : 'GARDE DOUBLE',rulFxColor('ice'))
	B.gc.forEach((id)=>advGuardTell(a,id))
}

function advGuardTell(a,id) {
	if (!a.players[id].bot) a.tell(a.players[id],'TON PETARD LA BRISE')
}

// Repli (32) : un joueur de la garde parti ou revenant passe la main ; sinon, garde sans couleur.
function advGuardKeep(s,a,B) {
	if (!B.guard || !isArr(B.gc) || B.gc.length === 0) return
	for (let k=B.gc.length - 1; k >= 0; k--) {
		const p=s.pl[B.gc[k]]
		if (advOn(a,B.gc[k]) && p && p.alive && !p.ghost) continue
		const id=advGuardPick(s,a,B)
		if (id < 0) { B.gc.splice(k,1); continue }
		B.gc[k]=id
		advGuardTell(a,id)
	}
}

// Première rencontre (49, forme réduite) : un a.tell la première fois qu'un genre de monstre ou un boss passe à moins
// de ADV_MEET cases d'un joueur. Bits par joueur dans s.monSeen (genre k, 8 + k pour le boss k), jamais sauvegardés.
// Une phrase par joueur et par vague, après la première seconde (les commandes d'abord). Sols : s.itSeen.
const ADV_MEET=5,ADV_MEET_BOSS_BIT=8
const ADV_MEET_TELLS=['MECHON : 1 COUP','FOUINEUR FONCE A VUE','SPECTRE PASSE CAISSE','GOBE-PETARD AVALE',
	'CARAPACE : 2 COUPS','ECLAIR : TRES RAPIDE']
const ADV_MEET_BOSS=['TONNEAU SEME PETARDS','REINE GLACE LE SOL','ARTIFICIER EN CROIX']

function advMeet(s,a) {
	if (s.n % ADV_WAVE_STEPS !== 0 || s.adv.t < FPS) return
	if (!isArr(s.monSeen) || s.monSeen.length !== a.players.length) s.monSeen=new Array(a.players.length).fill(0)
	const B=s.adv.boss
	for (let id=0; id < s.pl.length; id++) {
		const w=a.players[id],p=s.pl[id]
		if (!w || w.bot || !advPresent(s,id)) continue
		let say=''
		for (let k=0; k < s.adv.mons.length && !say; k++) {
			const m=s.adv.mons[k],bit=1 << m.k
			if (!(s.monSeen[id] & bit) && a.dist(m.x,m.y,p.x,p.y) < ADV_MEET) { s.monSeen[id]|=bit; say=ADV_MEET_TELLS[m.k] }
		}
		const bb=B ? 1 << (ADV_MEET_BOSS_BIT + B.k) : 0
		// Bouclier (A3) : la règle neuve passe avant l'attaque du boss.
		if (!say && B && !(s.monSeen[id] & bb) && a.dist(B.x,B.y,p.x,p.y) < ADV_MEET) { s.monSeen[id]|=bb; say=B.shield >= 0 ? 'DANS LE DOS !' : ADV_MEET_BOSS[B.k] }
		for (let k=0; k < ADV_MEET_RULES.length && !say; k++) {
			const bit=1 << (ADV_MEET_RULE_BIT + k)
			if (!(s.monSeen[id] & bit) && advMeetRule(s,p,k)) { s.monSeen[id]|=bit; say=ADV_MEET_RULES[k] }
		}
		if (say) a.tell(w,say)
	}
}

// Règles neuves (2.11.1, L3-49), une fois par joueur : plaque ou herse à ADV_MEET cases, front au premier étage du
// Puits, premier trou ouvert.
const ADV_MEET_RULE_BIT=11,ADV_MEET_RULES=['PLAQUE : TENEZ-LA','HERSE : 2 PLAQUES',"LE SOL S'EFFONDRE",'TROU : PLONGEZ']
function advMeetRule(s,p,k) {
	if (k === 2) return !!s.pit && !!s.pit.rubble && s.pit.rubble.t <= FPS
	if (k === 3) return !!s.pit && pitHoles(s).some((i)=>pitHoleOpen(s,i))
	const map=k === 0 ? s.plaque : s.herse
	if (s.pit || !isArr(map)) return false
	for (let i=0; i < map.length; i++) {
		const c=i % s.cols,r=(i - c) / s.cols
		if (map[i] > 0 && (k === 0 || s.grid[i] === CELL_PILLAR) && mAbs(c - p.x) + mAbs(r - p.y) < ADV_MEET) return true
	}
	return false
}

// ===== Méta-progression (DESIGN §7) : enjeux, mise, cagnotte, XP et grades, or gagné, sauvegardes, titres, annonces =====
// Formules du MATLAB (MT-074 à MT-118, C3-062 à C3-095) en entiers : en flottant, floor(-40 × (0,4 + 0,1 × 6)) fait -41.
// Les modes finissent par metSettle(s, a) (Plateau, Aventure, Puits) ou metRoundEnd(s, a, gagnant) au lieu de
// a.roundEnd (Arcade) : la méta tient le BILAN, écrit les sauvegardes, puis clôt la partie.

const MET_STAKES_SECONDS=6,MET_BILAN_SECONDS=5
// Secondes entre le son de la cagnotte (cagnotte.mp3, 1,54 s) et celui du grade : l'un après l'autre.
const MET_COINS_HOLD=1.6
// NOTE 2026-12 (lot 2, Q4) : v3. Une v1 ou v2 se relit telle quelle, champ absent à 0 ou vide ; champs neufs en
// entiers ou base 36, clés de 1 à 4 lettres, sans cosmétique (C8). Budget (scripts/test-boom-cours.js) : 600
// caractères de champs fixes au plus, 940 environ pour 24 rivalités, 1 900 en tout.
// NOTE 2026-12 (L3-35, C8) : v4, records du Puits de 1 à 8 joueurs ; une v3 se relit, effectifs 5 à 8 à zéro. Les 112
// caractères de plus au pire cas sont repris au carnet (`tc`, 3 caractères de base 36 par technique, pour `tech`).
const MET_SAVE_VERSION=4
// Rangs (idée 56) : un tous les 5 grades, statut pur (aucune règle ne les lit).
const MET_RANKS=['MECHE','AMORCE','POUDRIER','BOUTEFEU','SALPETRIER','CANONNIER','MAITRE-POUDRIER',
	'MAITRE DU FEU','PYROTECHNE','GRAND PYROTECHNE']
const MET_RANK_GRADES=5
// Grade prudent (Q2-17) : trois parties « en évaluation » sans descente, puis jamais sous le meilleur grade moins un.
const MET_EVAL_GAMES=3
// Sceaux de cour (idée 56) : une cour gagnée une fois ; toutes, et le titre CARTOGRAPHE se porte.
const MET_CARTO='CARTOGRAPHE'
// Défis de groupe du carnet (Q2-17), bits de `gd`, dits au seul BILAN.
const MET_GROUPS=['PUITS 10 EN EQUIPE','MONDE SANS REVENANT','VICTOIRE EN CAMPS'],MET_GROUP_DEPTH=10
// Largeurs en base 36 : sceaux d'Aventure (12 niveaux × 3 bits < 36^7), profondeur (< 36^2) et score (< 36^5) du Puits,
// sceaux de cour (17 cours < 36^4).
const MET_B36='0123456789abcdefghijklmnopqrstuvwxyz',MET_SEAL_W=7,MET_PD_W=2,MET_PS_W=5,MET_CS_W=4
const MET_TC_W=3
// Seuil vers le grade suivant : 15 × G(G+1)/2 (MT-114), le grade n'a ni nom ni plafond (MT-116).
const MET_STEP_XP=15
// XP de base pour battre un grade x : (x-1)² + x + 9 (MT-076, MT-077) ; un invité compte pour un grade 1.
const MET_BASE_XP=9
// Chaque grade d'avance sur le battu retire 20 % (MT-078), en dixièmes : 10 - 2 × écart, borné à [0, 10].
const MET_TENTHS=10,MET_LEAD_TENTHS=2
// Facteur de perte du dernier : (4 + grade) / 10 (MT-081).
const MET_LOSS_BASE=4
// Parts de la cagnotte en % (MT-074) selon le nombre de participants ; au-delà de 4, la table de 4 (DESIGN §7.2).
// NOTE 2026-12 (W4) : bets.shares (90-jeu.js) la recopie, lignes 5 à 8 complétées de zéros : les tenir égales.
const MET_POT_SHARES=[[100],[100,0],[80,20,0],[67,23,10,0],[67,23,10,0,0],[67,23,10,0,0,0],
	[67,23,10,0,0,0,0],[67,23,10,0,0,0,0,0]]
// Aventure : 10 or par boss vaincu (DESIGN §7.2) ; un boss garde la fin de chaque monde de 4 niveaux.
const MET_BOSS_GOLD=10,MET_STAGES_PER_WORLD=4,MET_ADV_BOSSES=3
// Bornes d'une sauvegarde relue : un objet d'un autre jeu ou abîmé ne doit rien casser.
const MET_GOLD_MAX=1e9,MET_GRADE_MAX=999,MET_COUNT_MAX=1e9,MET_LIMIT=1e15,MET_ADV_STAGES=12
// Avance de la cour (A6) : un compte à moins de 5 or mise quand même min(5, mise), une fois par partie.
const MET_AID_FLOOR=5
// Records du Puits (A17) : une case par cran de Difficulté (Q2-9) et par effectif (1 à 8 depuis la v4). NOTE 2026-12 :
// ceux d'une v1 ou v2 vont au cran « Corsé », la vitesse de la coop de la 2.10.0 ; jusqu'à la v3, 4 effectifs par cran.
const MET_PIT_TEAMS=8,MET_PIT_V3_TEAMS=4,MET_PIT_CRANS=4,MET_PIT_OLD_CRAN=2
// Carnet (A17) : réussites par technique plafonnées à 9 999 ; paliers de statut à 1, 10 et 50 (le 3e donne le titre).
const MET_TECH_CAP=9999,MET_TECH_TIERS=[1,10,50]
// Records personnels (A17) : plus longue chaîne, style d'une partie, touchés d'une vague, AU RAS d'une manche.
const MET_BEST_N=4,MET_BEST_MAX=999999
// Titres de maître, dans l'ordre de TECH_NAMES (16 caractères au plus, G1).
const MET_TECH_TITLES=['ROI DE LA CHAINE','MAITRE RELAIS','AS DU DOUBLE','ROI DU TRIPLE','AS DU BILLARD',
	'FOUDRE VIVANTE','MAITRE SYNCHRO','ROI DES BARRES','ROI DU PIEGE',"PATINEUR D'OR",'MAITRE PORTAIL','ARTILLEUR',
	'MAINS DE VELOURS','FUNAMBULE','MAITRE ECRASEUR','MAITRE DU MOT','JUSTICIER','FAISEUR DE ROIS',
	'MAITRE LIVREUR']
// Rivalités (A18) : sceau de 6 caractères en base 36, 24 lignes au plus, pseudo de 12 caractères ; au-delà de 1 900
// caractères en JSON, les plus vieilles lignes partent (garde sous les 2 000 de W1).
const MET_TAG_LEN=6,MET_RIV_MAX=24,MET_NAME_CHARS=12,MET_SAVE_CHARS=1900
// Bête noire : 5 défaites au moins contre le même ami. ENJEUX montre 3 paires au plus.
const MET_NEMESIS_MIN=5,MET_PAIRS_MAX=3
// Caractères admis par a.tell et g.text (G1) : un pseudo entre nettoyé au carnet, sans faute G1 à l'affichage.
const MET_CHARS="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-=/'%"
// Messages de fin au téléphone : le noyau n'en garde qu'un par pas, la file les espace de 0,75 s au BILAN.
const MET_TELL_GAP=45,MET_TELL_MAX=5

// Entier borné lu dans une sauvegarde, `def` s'il manque ou n'est pas un nombre fini.
function metInt(v,def,lo,hi) {
	if (typeof v !== 'number' || !(v > -MET_LIMIT && v < MET_LIMIT)) return def
	return mMax(lo,mMin(hi,mRound(v)))
}

// Rangée de `len` entiers de 0 à `hi` relue dans une sauvegarde, 0 par case absente ou abîmée.
function metRow(v,len,hi) {
	return Array.from({ length: len },(x,k)=>metInt(isArr(v) ? v[k] : 0,0,0,hi))
}

// Sceau relu (A18) : 6 caractères de base 36, '' sinon (le compte en reçoit un au règlement).
function metTagRead(v) {
	if (typeof v !== 'string' || v.length !== MET_TAG_LEN) return ''
	for (let i=0; i < v.length; i++) if (!MET_B36.includes(v[i])) return ''
	return v
}

// Texte ramené aux caractères de G1 : majuscules sans accents, tout autre caractère changé en espace.
function metClean(t,max) {
	const src=String(t === undefined || t === null ? '' : t).normalize('NFD').toUpperCase()
	let out=''
	for (let i=0; i < src.length && out.length < max; i++) {
		const code=src.charCodeAt(i)
		if (code >= 0x300 && code <= 0x36f) continue
		out+=MET_CHARS.includes(src[i]) ? src[i] : ' '
	}
	return out.trim()
}

// Rivalités relues (A18) : lignes [sceau, pseudo, victoires, défaites], la plus récente en tête, une par sceau.
function metRivRead(v) {
	const out=[]
	if (!isArr(v)) return out
	for (let k=0; k < v.length && out.length < MET_RIV_MAX; k++) {
		const line=v[k]
		if (!isArr(line)) continue
		const tag=metTagRead(line[0])
		if (tag === '' || metRivAt(out,tag) >= 0) continue
		out.push([tag,metClean(line[1],MET_NAME_CHARS),metInt(line[2],0,0,MET_TECH_CAP),
			metInt(line[3],0,0,MET_TECH_CAP)])
	}
	return out
}

function metRivAt(riv,tag) {
	for (let k=0; k < riv.length; k++) if (riv[k][0] === tag) return k
	return -1
}

// Sauvegarde de `id` remise en forme (DESIGN §7.1), null pour un invité ou un robot. Seuls nos champs comptent : la
// simulation donne aussi des objets d'une autre forme ({ or: 340, … }).
function metReadSave(s,a,id) {
	const p=a.players[id]
	if (!p || p.bot) return null
	const d=a.save(p)
	if (d === null || typeof d !== 'object') return null
	const n=(v)=>metInt(v,0,0,MET_COUNT_MAX)
	return {
		v: MET_SAVE_VERSION,
		gold: metInt(d.gold,0,0,MET_GOLD_MAX),
		grade: metInt(d.grade,1,1,MET_GRADE_MAX),
		// L'XP peut rester négative après une descente (MT-115, C3-093), comme le MATLAB.
		xp: metInt(d.xp,0,-MET_GOLD_MAX,MET_GOLD_MAX),
		wins: n(d.wins),
		losses: n(d.losses),
		draws: n(d.draws),
		games: n(d.games),
		adv: metInt(d.adv,0,0,MET_ADV_STAGES),
		// Avances de la cour reçues (A6) : un statut, que les règles ne lisent jamais (W2).
		aid: n(d.aid),
		// Puits (A15, A17) : meilleurs profondeur d et score s de l'équipe, par cran puis effectif (Q2-9).
		pit: metPitRead(d),
		// NOTE 2026-11 : champs de la v2 (lot 5, A17 et A18).
		tech: typeof d.tc === 'string' ? metTechRead(d.tc) : metRow(d.tech,TECH_NAMES.length,MET_TECH_CAP),
		best: metRow(d.best,MET_BEST_N,MET_BEST_MAX),
		tag: metTagRead(d.tag),
		riv: metRivRead(d.riv),
		// Sceaux d'Aventure (lot 1, idée 26) : 12 chiffres en mémoire, `se` en base 36 dès la v3, `seal` en v2.
		seal: typeof d.se === 'string' ? metSealFrom(metB36Read(d.se,0,MET_SEAL_W)) : metSealRead(d.seal),
		// v3 : meilleurs rang (1 à 10) et grade, sceaux de cour, défis de groupe, médailles de la galerie des boss (idée
		// 28, s.galMedals), dernière place de départ (revanche, idée 59a).
		br: metInt(d.br,0,0,MET_RANKS.length),
		bg: metInt(d.bg,0,0,MET_GRADE_MAX),
		cs: metB36Read(d.cs,0,MET_CS_W),
		gd: metInt(d.gd,0,0,(1 << MET_GROUPS.length) - 1),
		md: metInt(d.md,0,0,511),
		ls: metInt(d.ls,-1,-1,7),
	}
}

// Nombre écrit sur `w` caractères de base 36 dès `at` dans `str` ; 0 pour un morceau absent ou abîmé.
function metB36Read(str,at,w) {
	if (typeof str !== 'string') return 0
	let v=0
	for (let i=0; i < w; i++) {
		const k=MET_B36.indexOf(str.charAt(at + i))
		if (k < 0) return 0
		v=v * 36 + k
	}
	return v
}

// Entier de 0 à 36^w - 1 écrit sur `w` caractères (borné : jamais plus long qu'au budget de Q4).
function metB36(v,w) {
	let x=mMax(0,mMin(Math.pow(36,w) - 1,mFloor(v) || 0))
	let out=''
	for (let i=0; i < w; i++) { out=MET_B36[x % 36] + out; x=mFloor(x / 36) }
	return out
}

// Sceaux d'Aventure : 12 chiffres de 0 à 7 ↔ entier de 36 bits (chiffre k au rang 8^k), exact sous 2^53.
function metSealBits(seal) {
	let v=0
	for (let k=MET_ADV_STAGES - 1; k >= 0; k--) v=v * 8 + (seal.charCodeAt(k) - 48)
	return v
}

function metSealFrom(v) {
	let out=''
	let x=v
	for (let k=0; k < MET_ADV_STAGES; k++) { out+=x % 8; x=mFloor(x / 8) }
	return out
}

// Carnet des techniques d'une v4 : MET_TC_W caractères de base 36 par technique (9 999 < 36^3), 0 si absente.
function metTechRead(str) {
	return TECH_NAMES.map((x,k)=>mMin(MET_TECH_CAP,metB36Read(str,k * MET_TC_W,MET_TC_W)))
}

// Records du Puits relus : en base 36 (`pd`, `ps`) cran par cran depuis la v3 (4 effectifs par cran, 8 en v4) ; sinon
// les rangées d'une v1 ou v2, au cran d'avant.
function metPitRead(d) {
	const len=MET_PIT_CRANS * MET_PIT_TEAMS
	const out={ d: new Array(len).fill(0),s: new Array(len).fill(0) }
	if (typeof d.pd === 'string' || typeof d.ps === 'string') {
		const w=metInt(d.v,0,0,MET_SAVE_VERSION) >= 4 ? MET_PIT_TEAMS : MET_PIT_V3_TEAMS
		for (let k=0; k < MET_PIT_CRANS * w; k++) {
			const at=mFloor(k / w) * MET_PIT_TEAMS + k % w
			out.d[at]=metB36Read(d.pd,k * MET_PD_W,MET_PD_W)
			out.s[at]=metB36Read(d.ps,k * MET_PS_W,MET_PS_W)
		}
		return out
	}
	const old=d.pit && typeof d.pit === 'object' ? d.pit : {}
	const dd=metRow(old.d,MET_PIT_V3_TEAMS,Math.pow(36,MET_PD_W) - 1)
	const ss=metRow(old.s,MET_PIT_V3_TEAMS,Math.pow(36,MET_PS_W) - 1)
	const at=MET_PIT_OLD_CRAN * MET_PIT_TEAMS
	for (let t=0; t < MET_PIT_V3_TEAMS; t++) { out.d[at + t]=dd[t]; out.s[at + t]=ss[t] }
	return out
}

// Sauvegarde écrite : les champs lus par l'avant-partie gardent leur nom (SPEC §22), le reste compacté.
function metPack(sv) {
	const enc=(row,w)=>row.map((v)=>metB36(v,w)).join('')
	return { v: MET_SAVE_VERSION,gold: sv.gold,grade: sv.grade,xp: sv.xp,wins: sv.wins,losses: sv.losses,
		draws: sv.draws,games: sv.games,adv: sv.adv,aid: sv.aid,tc: enc(sv.tech,MET_TC_W),best: sv.best,tag: sv.tag,
		riv: sv.riv,se: metB36(metSealBits(sv.seal),MET_SEAL_W),pd: enc(sv.pit.d,MET_PD_W),ps: enc(sv.pit.s,MET_PS_W),
		br: sv.br,bg: sv.bg,cs: metB36(sv.cs,MET_CS_W),gd: sv.gd,md: sv.md,ls: sv.ls }
}

// Coopération (Aventure, Puits) : ni mise, ni enjeux, ni classement ; butin commun, victoire ou défaite.
function metCoop(s) {
	return s.v === 'aventure' || s.v === 'puits'
}

// Or, grade, XP et palmarès de `id` repris de sa sauvegarde, ou ceux d'un invité.
function metKeep(m,id,sv) {
	for (const k of ['gold','grade','xp','wins','losses']) m[k][id]=sv ? sv[k] : k === 'grade' ? 1 : 0
}

// Seuil du grade g au suivant (MT-114, C3-090) : 15, 45, 90, 150…
function metThreshold(g) {
	return MET_STEP_XP * g * (g + 1) / 2
}

// Début de partie (ou de match) : sauvegardes relues, mise commune, gains par rang pour ENJEUX. L'Aventure, sans mise
// ni enjeux, part aussitôt en jeu.
function metInit(s,a) {
	const m=s.meta
	const n=a.players.length
	const row=(v)=>new Array(n).fill(v)
	m.acc=[]
	m.human=[]
	// NOTE 2026-11 : le palmarès (victoires, défaites) se lisait sur la ligne de chaque compte (MT-016, MT-113).
	m.wins=[]
	m.losses=[]
	m.seals=[]
	// Lot 2 : rangs (56), évaluation (Q2-17), sceaux de cour, défis de groupe, rangs neufs du BILAN, revanche (59a),
	// places remplacées (53b), camps (Q2).
	m.rank=[]
	m.br=[]
	m.evalN=row(0)
	m.courtWin=row(0)
	m.groupNew=row(0)
	m.rankUp=row(false)
	m.rematch=row(false)
	m.gone=row(false)
	m.subbed=false
	m.marked=0
	m.sides=metSides(a)
	m.sideOf=[]
	for (let id=0; id < n; id++) m.sideOf.push(m.sides ? a.side(id) : -1)
	m.camps=m.sides && metPotMode(a) === 'camps'
	m.sideWin=-1
	m.campBest=-1
	m.carnet=row('')
	m.ruleN={}
	m.ruleLine=''
	m.campLine=''
	// Q2-2 : groupe neuf (nul humain présent n'a fini de partie) : ENJEUX réduits, or et rivalités cachés.
	m.lite=true
	for (let id=0; id < n; id++) {
		const sv=metReadSave(s,a,id)
		if (sv && sv.games > 0) m.lite=false
		m.rank[id]=metRankOf(sv ? sv.grade : 1)
		m.br[id]=mMax(sv ? sv.br : 0,m.rank[id] + 1)
		// NOTE 2026-12 (lot 1, idée 53a) : un robot n'a ni compte, ni mise, ni part, même si le noyau lui rend une
		// sauvegarde : paliers (metStake) et parts (metTierGold) ne comptent que les comptes.
		m.acc.push(sv !== null && !a.players[id].bot)
		m.seals[id]=sv ? metSealCount(sv.seal) : 0
		m.human.push(!a.players[id].bot)
		metKeep(m,id,sv)
	}
	m.winner=-1
	m.deferRound=false
	m.draw=false
	// Le dessin lit vd avec les autres gains (RACCORDS 4) : à 0 dès le départ, jusqu'au règlement.
	m.vd=row(0)
	// Son d'une montée de grade, joué au BILAN quand le budget de sons lui fait place.
	m.fanfare=''
	m.solo=0
	m.table=[]
	m.bilan=0
	// Avance de la cour, puis mises par paliers (A6) : fixées une fois par partie, avant ENJEUX (metStake).
	m.aid=row(0)
	m.bet=row(0)
	// Défi de la manche (A14) : gardé de manche en manche pour ne jamais se répéter.
	s.dare=metDareNew()
	metStipend(s,a)
	metStake(s,a)
	// NOTE 2026-12 (décision 10) : mise.mp3 au premier pas des ENJEUX s'il y a une cagnotte, cagnotte.mp3 au BILAN si
	// quelqu'un en touche une part ; chacun attend sa place dans le budget de sons (H2).
	m.betSnd=m.pot > 0 ? 'mise' : ''
	m.coins=''
	m.coinsHold=0
	metPrizeInit(s,a)
	if (!metCoop(s)) m.table=metTable(s,a)
	// Puits (A17) : records battus au règlement (NOUVEAU RECORD au BILAN), REC du compteur lu une fois.
	m.rec=row(false)
	m.pitRec=s.v === 'puits' ? metPitBest(s,a) : 0
	// Lot 1 : sceaux neufs (idée 26), journal du BILAN (58), derniers moments dits (44, 58).
	m.sealNew=row(0)
	m.journal=[]
	m.blameK=-1
	m.vendK=-1
	metBookInit(s,a)
	metRivals(s,a)
	if (s.novice === true) m.lite=true
	if (m.lite) m.pairs=[]
	for (let id=0; id < n; id++) m.carnet[id]=metCarnetLine(s,a,id)
	if (s.phase === PH_STAKES) s.timer=rulSteps(MET_STAKES_SECONDS)
}

// ===== Lot 2 : rangs (56), camps (Q2), cible du match (Q2-8), aides aux autres modules =====

// Rang (0 à 9) d'un grade : Mèche de 1 à 5… Grand Pyrotechne dès 46.
function metRankOf(grade) {
	return mMax(0,mMin(MET_RANKS.length - 1,mFloor((grade - 1) / MET_RANK_GRADES)))
}

// Feu de victoire (L3-57) : un pour deux rangs, de GERBE (Mèche, Amorce) à SOLEIL (les Pyrotechne). Statut pur, lu
// dans s.meta.rank (relu à l'init, neuf au règlement), sans caractère de sauvegarde.
const MET_FIRES=['GERBE','COMETE','CASCADE','PIVOINE','SOLEIL']

function metFire(s,id) {
	const r=s.meta && isArr(s.meta.rank) ? s.meta.rank[id] : 0
	return mFloor(metInt(r,0,0,MET_RANKS.length - 1) * MET_FIRES.length / MET_RANKS.length)
}

// Qui porte son feu au gel final : le vainqueur du match ou de la manche (tout son camp en camps), toute l'équipe
// d'une coop gagnée ; personne sur une égalité ou avant le règlement.
function metFireWho(s,a) {
	const m=s.meta
	const out=[]
	if (!m || !m.settled || m.draw) return out
	for (let id=0; id < a.players.length; id++) {
		if (metCoop(s) ? s.adv && s.adv.won : m.sides && m.sideWin >= 0 ? m.sideOf[id] === m.sideWin
			: m.winner >= 0 ? id === m.winner : isArr(m.places) && m.places[id] === 1) out.push(id)
	}
	return out
}

// Partie en camps (SPEC §14) : a.side rend 0 ou 1 pour chacun ; sans camps (ou noyau d'avant la v1.10), -1 partout.
function metSides(a) {
	if (typeof a.side !== 'function' || a.players.length < 4) return false
	for (let id=0; id < a.players.length; id++) if (a.side(id) !== 0 && a.side(id) !== 1) return false
	return true
}

// La manche qui finit sur `id` (-1 : nulle) clôt-elle le match ? Seul arcDecisive en juge (Q2-8) ; hors Arcade (sans
// rounds), toute partie est décisive. La Revanche éclair se joue dans la même manche du noyau.
function metDecisive(s,a,id) {
	return !a.rounds || arcDecisive(s,a,id)
}

// Cours dans l'ordre des sceaux (bit k) : les trois classiques, puis les cartes de `maps` (90-jeu.js). NOTE 2026-12 :
// une cour future s'ajoute en fin de `maps`, sinon les sceaux gagnés glissent.
function metCourtIds(a) {
	return [COUR_CLASSIC,COUR_SMALL,COUR_BIG].concat(Object.keys(a && a.maps ? a.maps : {}))
}

function metCourtBit(s,a) {
	const k=metCourtIds(a).indexOf(s.cour || COUR_CLASSIC)
	return k >= 0 ? Math.pow(2,k) : 0
}

// Ligne du carnet de `id` au BILAN (idée 56, C9), '' pour un robot ou un invité ; technique à tenter : jamais faite,
// sinon la plus près du titre de maître.
function metCarnetLine(s,a,id,sv0) {
	const sv=sv0 || metReadSave(s,a,id)
	const m=s.meta
	if (!sv || !m.acc[id]) return ''
	const r=metRankOf(sv.grade)
	let out=MET_RANKS[r]
	if (mMax(sv.br,m.br[id] || 0) - 1 > r) out+=' - MAX ' + MET_RANKS[mMax(sv.br,m.br[id]) - 1]
	const cs=sv.cs | (m.courtWin[id] || 0)
	out+=' - COURS ' + metBits(cs) + '/' + metCourtIds(a).length
	let pick=-1
	for (let k=0; k < TECH_NAMES.length; k++) {
		if (TECH_RETIRED.includes(k)) continue
		if (sv.tech[k] === 0) return out + ' - A TENTER : ' + TECH_NAMES[k]
		if (sv.tech[k] < MET_TECH_TIERS[2] && (pick < 0 || sv.tech[k] > sv.tech[pick])) pick=k
	}
	return pick >= 0 ? out + ' - VISER : ' + TECH_NAMES[pick] + ' X' + MET_TECH_TIERS[2] : out
}

function metBits(v) {
	let n=0
	let x=v
	for (let k=0; k < 32 && x > 0; k++) { n+=x % 2; x=mFloor(x / 2) }
	return n
}

// Mise suivie par `id` (SDK v1.8, SPEC §22), réglée au salon : 0 pour qui passe, joue sans compte, ou en coop.
// NOTE 2026-11 : remplace l'option « Mise d'or » ; sans a.stake (noyau d'avant la v1.8), pas de mise plutôt qu'une
// mise inventée.
function metWant(s,a,id) {
	if (metCoop(s) || typeof a.stake !== 'function') return 0
	return metInt(Number(a.stake(id)),0,0,MET_GOLD_MAX)
}

// Partage de la cagnotte (A20, SPEC §22), réglé au salon, rendu par a.pot() : 'gagnant', 'rangs', ou 'camps' (v1.10,
// X3, metCampTier). NOTE 2026-12 : plus d'option « Cagnotte » (décision 5) ; sans a.pot, par rangs.
function metPotMode(a) {
	const p=typeof a.pot === 'function' ? a.pot() : 'rangs'
	return p === 'gagnant' || p === 'camps' ? p : 'rangs'
}

// Avance de la cour (A6, W3). NOTE 2026-11 : l'or vient du jeu, jamais d'un joueur ; metNet la rend sur les gains, la
// cour perd le reste. Le salon plafonnant la mise à l'or du plus pauvre (v1.8), elle ne joue que pour une mise suivie
// au-delà de l'or relu ici.
function metStipend(s,a) {
	const m=s.meta
	for (let id=0; id < a.players.length; id++) {
		const want=metWant(s,a,id)
		const short=want > 0 && m.acc[id] && m.gold[id] < MET_AID_FLOOR
		m.aid[id]=short ? mMax(0,mMin(MET_AID_FLOOR,want) - m.gold[id]) : 0
	}
}

// Mises par paliers (A6, MT-087) : chacun mise min(mise, or + avance), deux miseurs au moins (MT-096) ; le palier k se
// joue entre ceux qui l'ont misé. stake : plus grosse mise ; pot : somme prélevée au règlement (MT-108). NOTE 2026-11
// (v1.8) : un palier, sauf si un miseur a moins d'or que la mise suivie.
function metStake(s,a) {
	const m=s.meta
	const n=a.players.length
	m.part=[]
	m.tiers=[]
	for (let id=0; id < n; id++) {
		m.bet[id]=m.acc[id] ? mMin(metWant(s,a,id),m.gold[id] + m.aid[id]) : 0
		if (m.bet[id] > 0) m.part.push(id)
	}
	if (m.part.length < 2) {
		for (let id=0; id < n; id++) { m.bet[id]=0; m.aid[id]=0 }
		m.part=[]
	}
	// Une mise distincte par palier, n au plus.
	let low=0
	for (let t=0; t < n; t++) {
		let next=0
		for (let k=0; k < m.part.length; k++) {
			const b=m.bet[m.part[k]]
			if (b > low && (next === 0 || b < next)) next=b
		}
		if (next === 0) break
		const ids=[]
		for (let k=0; k < m.part.length; k++) if (m.bet[m.part[k]] >= next) ids.push(m.part[k])
		m.tiers.push({ amount: next - low,ids: ids })
		low=next
	}
	m.stake=low
	m.pot=0
	for (let k=0; k < m.part.length; k++) m.pot+=m.bet[m.part[k]]
}

// XP et V/D demandent deux comptes (MT-075).
function metCounts(s) {
	return { humans: s.meta.human.filter(Boolean).length,accounts: s.meta.acc.filter(Boolean).length }
}

// XP du 1er pour le compte `id` (MT-076 à MT-079) : par autre humain battu, de grade x (1 pour un invité),
// ceil(((x-1)² + x + 9) × multi), multi = 1 - 0,2 × (grade - x) borné à [0, 1] ; un robot ne rapporte rien.
function metFirstXp(s,id) {
	const m=s.meta
	let sum=0
	for (let j=0; j < m.human.length; j++) {
		if (j === id || !m.human[j]) continue
		// Camps : un coéquipier n'est pas un battu.
		if (m.sides && m.sideOf[j] === m.sideOf[id]) continue
		const x=m.acc[j] ? m.grade[j] : 1
		const base=(x - 1) * (x - 1) + x + MET_BASE_XP
		const tenths=mMax(0,mMin(MET_TENTHS,MET_TENTHS - MET_LEAD_TENTHS * (m.grade[id] - x)))
		sum+=mCeil(base * tenths / MET_TENTHS)
	}
	return sum
}

// XP du dernier (MT-081) : floor(-(moyenne des XP de 1er des autres comptes) × (0,4 + 0,1 × grade)).
function metLastXp(s,id) {
	const m=s.meta
	let sum=0
	let count=0
	for (let j=0; j < m.acc.length; j++) {
		if (j === id || !m.acc[j]) continue
		sum+=metFirstXp(s,j)
		count+=1
	}
	if (count === 0) return 0
	return mFloor(-(sum * (MET_LOSS_BASE + m.grade[id])) / (count * MET_TENTHS))
}

// XP du rang r sur h humains (MT-082) : à 3, floor((1er + dernier) / 2) ; à 4, ceil((1er × 1,33 + dernier × 0,67) / 2)
// et floor((1er × 0,67 + dernier × 1,33) / 2). NOTE 2026-11 : le MATLAB s'arrêtait à 4 ; au-delà, partage linéaire,
// arrondi vers le haut dans la moitié haute comme à 4 (à 3, la formule retombe juste).
function metRankXp(first,last,r,h) {
	if (r <= 1) return first
	if (r >= h) return last
	if (h === 4) {
		return r === 2 ? mCeil((first * 133 + last * 67) / 200) : mFloor((first * 67 + last * 133) / 200)
	}
	const v=(first * (h - r) + last * (r - 1)) / (h - 1)
	return 2 * (r - 1) < h - 1 ? mCeil(v) : mFloor(v)
}

// Victoire, défaite ou rien au rang r sur h humains (MT-086) : 1, -1 ou 0.
function metVd(r,h) {
	const left=h - (r - 1)
	if (left >= mCeil(h / 2) + 1) return 1
	if (left <= mCeil(h / 3)) return -1
	return 0
}

// Or versé au q-ième de `count` participants (MT-074, MT-091) : ceil(mise × part / 100) × participants pour le 1er,
// floor(…) pour les suivants ; la cagnotte n'est jamais dépassée.
function metShare(stake,q,count) {
	const table=MET_POT_SHARES[mMin(count,MET_POT_SHARES.length) - 1]
	const pct=q >= 1 && q <= table.length ? table[q - 1] : 0
	const raw=stake * pct / 100
	return (q === 1 ? mCeil(raw) : mFloor(raw)) * count
}

// Or brut versé à `id` sur ses paliers (A6), à son rang parmi les membres de chacun. Avec `places` (règlement), les ex
// aequo se partagent les parts de leurs places ; sans (ENJEUX), il est r-ième des miseurs.
// NOTE 2026-11 : rang min(r, membres) : l'écran ne promet jamais plus que le pire classement possible à ce rang.
// NOTE 2026-12 (lot 2, 53b, X4) : au règlement, une place remplacée par un robot (m.gone) ne touche rien ni ne compte
// dans les rangs : ses parts, sa mise comprise, passent aux humains suivants.
function metTierGold(m,id,places,r) {
	let sum=0
	if (places && m.gone && m.gone[id]) return 0
	for (let k=0; k < m.tiers.length; k++) {
		const ids=m.tiers[k].ids
		if (!ids.includes(id)) continue
		if (m.camps) { sum+=metCampTier(m,m.tiers[k],id,places,r); continue }
		let q=mMin(r,ids.length)
		let tied=1
		if (places) {
			q=1
			tied=0
			for (let j=0; j < ids.length; j++) {
				if (m.gone && m.gone[ids[j]]) continue
				if (places[ids[j]] < places[id]) q+=1
				if (places[ids[j]] === places[id]) tied+=1
			}
		}
		let part=0
		for (let t=0; t < tied; t++) part+=metPart(m,m.tiers[k].amount,q + t,ids.length)
		sum+=mFloor(part / tied)
	}
	return sum
}

// Camps (SPEC §22, X3) : le palier va au camp gagnant, à parts égales arrondies au-dessous entre ses miseurs encore
// humains, le reste au mieux classé (m.campBest) ; camps égaux, ou gagnant sans miseur : chacun reprend sa mise. Sans
// `places` (ENJEUX), r = 1 : gain si son camp gagne, r = 2 : s'il perd.
function metCampTier(m,tier,id,places,r) {
	const pot=tier.amount * tier.ids.length
	const side=places ? m.sideWin : m.sideOf[id]
	if (!places && r !== 1) return 0
	if (side < 0) return tier.amount
	const win=tier.ids.filter((j)=>m.sideOf[j] === side && !(places && m.gone[j]))
	if (win.length === 0) return tier.amount
	if (!win.includes(id)) return 0
	const part=mFloor(pot / win.length)
	return part + (places && id === m.campBest ? pot - part * win.length : 0)
}

// Or net de `id` : versement brut moins sa mise. Un compte aidé par la cour (A6) rend l'avance sur ses gains et ne perd
// rien de son or. NOTE 2026-11 : même la part de son propre or (moins de 5) : une ligne AVANCE n'a jamais de perte.
function metNet(m,id,paid) {
	const net=paid - m.bet[id]
	return m.aid[id] > 0 ? mMax(0,net) : net
}

// Somme des niveaux des robots (or d'une victoire en solo, MT-104, C3-063, MT-126). NOTE 2026-12 (idée 53a) : niveau
// joué (aiLevel, 70-ia.js), celui que les robots ont vraiment tenu.
function metBotGold(a) {
	let sum=0
	for (let id=0; id < a.players.length; id++) if (a.players[id].bot) sum+=aiLevel(a,id)
	return sum
}

// Écran ENJEUX (MT-073, MT-084) : par compte et par rang, XP, or net et V/D en jeu ; null pour un invité ou un robot.
// Rangs parmi les humains, ou parmi tous en solo face aux robots.
function metTable(s,a) {
	const m=s.meta
	const k=metCounts(s)
	const multi=k.accounts >= 2 && k.humans >= 2
	// NOTE 2026-12 (Q2) : en camps, deux lignes, camp gagnant (r = 1) puis perdant (r = 2) ; le perdant a le rang d'XP
	// qu'il aura parmi les humains, derrière tout le camp adverse.
	const ranks=m.sides ? 2 : multi || k.humans >= 2 ? k.humans : a.players.length
	const solo=k.humans === 1
	const bots=metBotGold(a)
	const out=[]
	for (let id=0; id < a.players.length; id++) {
		if (!m.acc[id]) { out.push(null); continue }
		const first=multi ? metFirstXp(s,id) : 0
		const last=multi ? metLastXp(s,id) : 0
		let foes=0
		for (let j=0; j < a.players.length; j++) if (m.human[j] && m.sideOf[j] >= 0 && m.sideOf[j] !== m.sideOf[id]) foes+=1
		const rows=[]
		for (let r=1; r <= ranks; r++) {
			let gold=0
			const rr=m.sides ? (r === 1 ? 1 : mMin(k.humans,foes + 1)) : r
			// NOTE 2026-11 : colonne r de l'or = r-ième miseur (« OR PAR RANG DE MISEUR » au dessin).
			if (multi && m.bet[id] > 0 && (m.sides || r <= m.part.length)) gold=metNet(m,id,metTierGold(m,id,null,r))
			else if (solo && r === 1) gold=bots
			const h=m.sides ? k.humans : ranks
			rows.push({ xp: multi ? metRankXp(first,last,rr,h) : 0,gold: gold,vd: multi ? metVd(rr,h) : 0 })
		}
		out.push(rows)
	}
	return out
}

// Place finale de chacun (1 = meilleur, ex aequo à la même place). Plateau, Aventure : rulRankFinish. Arcade : match
// classé comme au noyau (PROTOCOL §17.3) : manches gagnées (décisive comprise), score, place de la dernière manche.
function metPlaces(s,a) {
	const rank=rulRankFinish(s,a)
	const n=a.players.length
	const m=s.meta
	if (m.sides) return metSidePlaces(s,a,rank)
	if (s.v !== 'arcade') return rank.slice()
	const key=[]
	for (let id=0; id < n; id++) {
		const wins=a.roundWins(id) + (m.deferRound && m.winner === id ? 1 : 0)
		key.push([wins,a.score(id),-(rank[id] || n)])
	}
	const better=(x,y)=>{
		for (let i=0; i < 3; i++) if (key[x][i] !== key[y][i]) return key[x][i] > key[y][i]
		return false
	}
	const places=[]
	for (let id=0; id < n; id++) {
		let place=1
		for (let j=0; j < n; j++) if (j !== id && better(j,id)) place+=1
		places.push(place)
	}
	return places
}

// Camps (SPEC §14) : gagnant au rang 1, l'autre au rang 2, les deux à 1 à égalité parfaite (m.sideWin = -1). Arcade :
// manches gagnées (décisive comprise), score du camp, meilleure place de la dernière manche ; Plateau : meilleure
// place, puis score du camp. Le mieux classé des miseurs gagnants prend le reste des parts.
function metSidePlaces(s,a,rank) {
	const m=s.meta
	const n=a.players.length
	const won=[0,0]
	const sc=[0,0]
	const best=[n + 1,n + 1]
	for (let id=0; id < n; id++) {
		const sd=m.sideOf[id]
		if (sd !== 0 && sd !== 1) continue
		const bonus=m.deferRound && m.winner >= 0 && m.sideOf[m.winner] === sd ? 1 : 0
		if (s.v === 'arcade') won[sd]=mMax(won[sd],a.roundWins(id) + bonus)
		sc[sd]+=a.score(id) || 0
		best[sd]=mMin(best[sd],rank[id] || n)
	}
	let win=-1
	// Le Plateau dit le camp debout (s.sideWin, 30-plateau) ; sinon, lecture du noyau (sideWinner).
	if (s.v === 'plateau' && (s.sideWin === 0 || s.sideWin === 1)) win=s.sideWin
	else if (won[0] !== won[1]) win=won[0] > won[1] ? 0 : 1
	else if (s.v !== 'arcade' && best[0] !== best[1]) win=best[0] < best[1] ? 0 : 1
	else if (sc[0] !== sc[1]) win=sc[0] > sc[1] ? 0 : 1
	else if (best[0] !== best[1]) win=best[0] < best[1] ? 0 : 1
	m.sideWin=win
	m.campBest=-1
	for (let id=0; id < n; id++) {
		if (m.sideOf[id] !== win || m.gone[id] || !(m.bet[id] > 0)) continue
		if (m.campBest < 0 || a.score(id) > a.score(m.campBest)) m.campBest=id
	}
	const places=[]
	for (let id=0; id < n; id++) places.push(win < 0 || m.sideOf[id] === win ? 1 : 2)
	return places
}

// Rang de `id` parmi ceux que `keep` retient, ex aequo au meilleur rang (MT-105). NOTE 2026-11 (Z3-03, Z3-04) : tout
// sorti est classé, le rang se compte entre humains au lieu de retrancher les IA.
function metRankAmong(places,id,keep) {
	let r=1
	for (let j=0; j < places.length; j++) if (j !== id && keep[j] && places[j] < places[id]) r+=1
	return r
}

// Grade (MT-114, MT-115) : plusieurs d'un coup en montant, surplus gardé ; un seul perdu au plus, l'XP restant alors
// négative, sauf au grade 1 (remise à 0).
function metApplyXp(grade,xp,gain) {
	let g=grade
	let x=xp + gain
	let guard=0
	while (x >= metThreshold(g) && g < MET_GRADE_MAX && guard < MET_GRADE_MAX) { x-=metThreshold(g); g+=1; guard+=1 }
	if (x < 0) {
		if (g === 1) x=0
		else { g-=1; x+=metThreshold(g) }
	}
	return { grade: g,xp: x }
}

// Or d'une Aventure (DESIGN §7.2) : pièces de l'équipe (s.adv.coins, 30 au plus par niveau), 10 par boss vaincu ; de
// même au Puits par étage (A15). NOTE 2026-11 : en coop, chaque compte reçoit tout le butin commun.
function metAdvGold(s,a) {
	const pit=s.v === 'puits'
	const stage=pit ? metPitDepth(s) : metAdvStage(s,a)
	let bosses=mFloor((stage - 1) / (pit ? PIT_BOSS_EVERY : MET_STAGES_PER_WORLD))
	if (!pit && s.adv.won) bosses=MET_ADV_BOSSES
	// NOTE 2026-12 (idées 27, 28) : une reprise au monde 2 ou 3 ne paie ni niveaux sautés ni leurs boss (s.adv.bossKills,
	// s.adv.from).
	const from=pit ? 1 : metInt(s.adv.from,1,1,stage)
	if (!pit && typeof s.adv.bossKills === 'number') bosses=metInt(s.adv.bossKills,0,0,MET_ADV_BOSSES)
	return mMin(metInt(s.adv.coins,0,0,MET_GOLD_MAX),30 * (stage - from + 1)) + MET_BOSS_GOLD * bosses
}

function metPitDepth(s) {
	return metInt(s.pit && s.pit.depth,1,1,MET_GOLD_MAX)
}

// Élan le plus haut de la descente (2.11.1), dit au BILAN ; s.pit.elan si 50-aventure ne garde pas le maximum.
function metPitElan(s) {
	const P=s.pit || {}
	return metInt(typeof P.elanMax === 'number' ? P.elanMax : P.elan,1,1,5)
}

// REC du Puits (A15, A17) : le meilleur des comptes présents à ce cran et cet effectif ; les sauvegardes le gardent si
// la base de l'hôte est effacée. NOTE 2026-12 (Q2-9) : a.best, qui mêle crans et effectifs (un record de Promenade
// passait pour un de Classique), n'entre plus dans ce REC ni dans NOUVEAU RECORD.
function metPitBest(s,a) {
	const k=metPitSlot(s,a)
	let best=0
	for (let id=0; id < a.players.length; id++) {
		const sv=metReadSave(s,a,id)
		if (sv) best=mMax(best,sv.pit.s[k])
	}
	return best
}

// Records du Puits d'un compte au règlement (A17) : profondeur et score (somme) de l'équipe, SPEC §14. Rend true si
// le score est battu (NOUVEAU RECORD). NOTE 2026-12 (2.11.1) : l'Élan remplace la prime de mèche à plafond égal (150
// points par étage au plus, pitScore) : les records d'avant restent comparables, ni remis à zéro ni convertis.
function metPitSave(s,a,sv) {
	// NOTE 2026-12 (SDK v1.14, J11) : une descente ralentie (rapidité sous Normale) n'écrit pas de record ; Vive, si.
	if (a.opt.rapidite < 4) return false
	const k=metPitSlot(s,a)
	let team=0
	for (let id=0; id < a.players.length; id++) team+=a.score(id) || 0
	// NOTE 2026-11 : battu = son record d'avant, ou le REC des comptes présents ; une première descente sous un REC à 0
	// ne dit rien, comme un premier record personnel (metBookSettle).
	const rec=s.meta.pitRec || 0
	const beat=(sv.pit.s[k] > 0 && team > sv.pit.s[k]) || (rec > 0 && team > rec)
	sv.pit.s[k]=mMax(sv.pit.s[k],team)
	sv.pit.d[k]=mMax(sv.pit.d[k],metPitDepth(s))
	return beat
}

// Case des records du Puits : cran de Difficulté tel que joué (advDiff, Q2-9), puis effectif.
function metPitSlot(s,a) {
	return advDiff(a) * MET_PIT_TEAMS + mMin(a.players.length,MET_PIT_TEAMS) - 1
}

// Niveau d'Aventure atteint, lu au noyau (1 dans un mode sans niveaux, SPEC §20).
function metAdvStage(s,a) {
	return metInt(a.stage,1,1,MET_ADV_STAGES)
}

// Gains au règlement (dGold, dXp, vd, draw) ; une égalité en tête annule tout (MT-107). NOTE 2026-11 : des ex aequo
// se partagent les parts de leurs places ; le MATLAB donnait à chacun la meilleure, plus que la cagnotte (MT-111).
function metGains(s,a) {
	const m=s.meta
	const n=a.players.length
	m.vd=new Array(n).fill(0)
	for (let id=0; id < n; id++) { m.dGold[id]=0; m.dXp[id]=0 }
	if (metCoop(s)) {
		const gold=metAdvGold(s,a)
		for (let id=0; id < n; id++) if (m.acc[id]) m.dGold[id]=gold
		return
	}
	const places=metPlaces(s,a)
	m.places=places
	const k=metCounts(s)
	let heads=0
	let leaders=0
	for (let id=0; id < n; id++) {
		if (m.human[id] && metRankAmong(places,id,m.human) === 1) heads+=1
		if (places[id] === 1) leaders+=1
	}
	// NOTE 2026-11 : sans humain, heads vaut 0, et le BILAN titrait EGALITE malgré un premier seul.
	m.draw=k.humans === 0 ? leaders > 1 : heads !== 1 || (k.humans === 1 && leaders > 1)
	// Camps : seule leur égalité parfaite est nulle, chacun reprend sa mise (X3).
	if (m.sides) m.draw=m.sideWin < 0
	if (m.draw && m.winAll) metSplitTie(s,a,places)
	if (m.draw || k.humans === 0) return
	if (k.humans === 1) {
		for (let id=0; id < n; id++) if (m.acc[id] && places[id] === 1) m.dGold[id]=metBotGold(a)
		return
	}
	if (k.accounts < 2) return
	for (let id=0; id < n; id++) {
		if (!m.acc[id]) continue
		const r=metRankAmong(places,id,m.human)
		m.dXp[id]=metRankXp(metFirstXp(s,id),metLastXp(s,id),r,k.humans)
		m.vd[id]=metVd(r,k.humans)
		// Paliers de la cagnotte (A6) : chacun partagé entre ses seuls miseurs, classés entre eux.
		if (m.bet[id] > 0) m.dGold[id]=metNet(m,id,metTierGold(m,id,places,0))
	}
	metPotRest(s,a,places)
}

// Vainqueur donné en joueur, en id, null ou absent (-1).
function metWinnerId(w) {
	return w === null || w === undefined ? -1 : (typeof w === 'object' ? w.id : w)
}

// Règlement de fin (DESIGN §7.2), un par partie (m.settled) : gains, sauvegardes, titres, puis BILAN de 5 s, que
// metUpdate clôt. `winner` (Arcade) : vainqueur de la manche décisive, dont a.roundEnd attend la fin du BILAN.
function metSettle(s,a,winner) {
	const m=s.meta
	if (m.settled) return
	m.settled=true
	if (winner !== undefined) {
		m.deferRound=true
		m.winner=metWinnerId(winner)
		metRoundMark(s,a,m.winner)
	}
	// NOTE 2026-12 (lot 2, 53b, X4) : mises et robots relus au moment de payer, pas à l'init : une place remplacée
	// (humaine au départ, robot maintenant) ne touche aucune part ; remboursée, sa mise sort des paliers.
	for (let id=0; id < a.players.length; id++) m.gone[id]=m.human[id] && !!a.players[id].bot
	m.subbed=m.gone.includes(true)
	if (!metCoop(s)) {
		metStipend(s,a)
		metStake(s,a)
		m.winAll=metPotMode(a) === 'gagnant' && m.part.length >= 2
	}
	if (s.v === 'plateau') metOutOrder(s,a)
	metGains(s,a)
	metRoundBest(s)
	if (!metCoop(s)) m.journal=metJournal(s,a)
	// Sceaux de cour du Plateau (une manche) : la 1re place, ou tout le camp gagnant.
	if (s.v === 'plateau' && !m.draw && isArr(m.places)) {
		for (let id=0; id < a.players.length; id++) if (m.places[id] === 1) m.courtWin[id]|=metCourtBit(s,a)
	}
	let up=false
	for (let id=0; id < a.players.length; id++) if (metSettleOne(s,a,id)) up=true
	metAwards(s,a)
	// Montée : grade.mp3 (win est au noyau). NOTE 2026-11 : joué par metUpdate (rulSfx, H2) quand la dernière explosion
	// laisse place ; pas de son pour une descente (H3, H5), le BILAN la montre.
	m.fanfare=up ? 'grade' : ''
	const paid=m.bet.some((b,id)=>b > 0 && m.dGold[id] > 0)
	m.coins=!metCoop(s) && m.pot > 0 && paid ? 'cagnotte' : ''
	// Ligne du BILAN en camps (X3).
	m.campLine=m.camps && m.pot > 0 ? (m.sideWin >= 0 && paid ? 'CAGNOTTE AU CAMP GAGNANT' : 'MISES RENDUES') : ''
	s.phase=PH_BILAN
	s.timer=rulSteps(MET_BILAN_SECONDS)
}

// Règlement d'un compte, jusqu'à sa sauvegarde. Rend true à une montée de grade.
function metSettleOne(s,a,id) {
	const m=s.meta
	m.dGrade[id]=0
	const sv=metReadSave(s,a,id)
	if (!sv || !m.acc[id]) return false
	const games0=sv.games
	const rank0=metRankOf(sv.grade)
	let vanq=0
	sv.gold=mMax(0,mMin(MET_GOLD_MAX,sv.gold + m.dGold[id]))
	const g=metPrudent(sv,metApplyXp(sv.grade,sv.xp,m.dXp[id]),games0)
	m.dGrade[id]=g.grade - sv.grade
	sv.grade=g.grade
	sv.xp=g.xp
	sv.games+=1
	sv.bg=mMax(sv.bg,sv.grade)
	m.evalN[id]=games0 < MET_EVAL_GAMES ? sv.games : 0
	if (m.aid && m.aid[id] > 0) sv.aid+=1
	if (m.vd[id] > 0) sv.wins+=1
	if (m.vd[id] < 0) sv.losses+=1
	// Une coop n'a jamais d'égalité : metGains en sort avant de la poser.
	if (m.draw) sv.draws+=1
	if (s.v === 'aventure') {
		// La galerie des boss (idée 28) ne fait pas avancer l'Aventure : ni niveau ni sceau.
		if (!s.adv.gallery) sv.adv=mMax(sv.adv,s.adv.won ? MET_ADV_STAGES : metAdvStage(s,a))
		vanq=metVanqNew(s,sv)
		m.sealNew[id]=metSealMerge(s,sv)
		sv.md|=metInt(s.galMedals,0,0,511)
	}
	m.seals[id]=metSealCount(sv.seal)
	// RECORD au BILAN : un des 4 records personnels (A17) ; au Puits, celui de l'équipe à cet effectif (A15).
	// NOTE 2026-12 (Q2-17) : une descente finie avec un robot remplaçant n'est pas inscrite.
	const pit=s.v === 'puits' && !m.subbed ? metPitSave(s,a,sv) : false
	const mine=metBookSettle(s,id,sv,false)
	m.rec[id]=s.v === 'puits' ? pit : mine
	const r=metRankOf(sv.grade)
	m.rankUp[id]=r > rank0 && r + 1 > sv.br
	m.rank[id]=r
	sv.br=mMax(sv.br,r + 1)
	m.br[id]=sv.br
	const cs0=sv.cs
	sv.cs|=m.courtWin[id]
	// CARTOGRAPHE (56) : toutes les cours gagnées, la dernière dans cette partie ; il remplace le titre de maître.
	if (sv.cs !== cs0 && metBits(sv.cs) === metCourtIds(a).length) m.master[id]=MET_CARTO
	const gd=metGroupMask(s,a,id)
	m.groupNew[id]=gd & ~sv.gd
	sv.gd|=gd
	sv.ls=isArr(s.seat) && s.seat[id] >= 0 ? mMin(7,s.seat[id]) : -1
	metKeep(m,id,sv)
	metSettleTells(s,a,id,sv,vanq)
	sv.tag=m.tag[id]
	a.setSave(a.players[id],metPack(metSaveFit(sv)))
	m.carnet[id]=metCarnetLine(s,a,id,sv)
	return m.dGrade[id] > 0
}

// Grade prudent (Q2-17). Une sauvegarde d'avant la v3 prend son grade pour meilleur grade.
function metPrudent(sv,g,games0) {
	if (games0 < MET_EVAL_GAMES && g.grade < sv.grade) return { grade: sv.grade,xp: 0 }
	const floor=mMax(1,mMax(sv.bg,sv.grade) - 1)
	return g.grade < floor ? { grade: floor,xp: 0 } : g
}

function metGroupMask(s,a,id) {
	const m=s.meta
	let v=0
	if (s.v === 'puits' && !m.subbed && metCounts(s).humans >= 2 && metPitDepth(s) >= MET_GROUP_DEPTH) v|=1
	if (s.v === 'aventure' && metCleanWorld(s)) v|=2
	if (m.sides && m.sideWin >= 0 && m.sideOf[id] === m.sideWin) v|=4
	return v
}

// Un monde d'Aventure fini sans revenant : s.adv.cleanWorlds s'il existe ; sinon, plus strict, ses quatre niveaux
// scellés « fini » et « sans perte de vie » dans cette partie.
function metCleanWorld(s) {
	const A=s.adv || {}
	if (isArr(A.cleanWorlds)) return A.cleanWorlds.some((w)=>!!w)
	if (!isArr(s.seals)) return false
	for (let w=0; w < MET_ADV_BOSSES; w++) {
		let ok=true
		for (let k=0; k < MET_STAGES_PER_WORLD; k++) {
			if ((metInt(s.seals[w * MET_STAGES_PER_WORLD + k],0,0,7) & 5) !== 5) ok=false
		}
		if (ok) return true
	}
	return false
}

// Messages de fin au téléphone (Q2-17) : éloge, or et grade, rival le plus proche, bourreau. NOTE 2026-11 : la file
// tient 5 messages (un toutes les 0,75 s du BILAN) ; l'éloge qui déborde se résume en une ligne, l'or ne saute jamais.
function metSettleTells(s,a,id,sv,vanq) {
	const m=s.meta
	const praise=[]
	if (m.rec[id]) praise.push('NOUVEAU RECORD')
	const elan=s.v === 'puits' ? metPitElan(s) : 0
	if (elan >= 2) praise.push('ELAN MAX X' + elan)
	if (m.master[id]) praise.push(m.master[id])
	for (let k=0; k < m.newTech[id].length; k++) praise.push('NEUF : ' + TECH_NAMES[m.newTech[id][k]])
	const t10=m.tier10[id] || []
	for (let k=0; k < t10.length; k++) praise.push(TECH_NAMES[t10[k]] + ' X' + MET_TECH_TIERS[1])
	if (m.rankUp[id]) {
		const t='RANG ' + MET_RANKS[m.rank[id]]
		praise.push(t.length <= 20 ? t : MET_RANKS[m.rank[id]])
	}
	for (let k=0; k < MET_GROUPS.length; k++) if (m.groupNew[id] & (1 << k)) praise.push(MET_GROUPS[k])
	if (m.sealNew[id] > 0) praise.push('SCEAUX ' + m.seals[id] + '/' + 3 * MET_ADV_STAGES + ' +' + m.sealNew[id])
	if (vanq > 0) praise.push('TOUS VAINCUS +' + vanq)
	const riv=metRivalUpdate(s,a,id,sv)
	const keep=MET_TELL_MAX - 1 - (riv ? 1 : 0)
	const shown=praise.length > keep ? keep - 1 : praise.length
	for (let k=0; k < shown; k++) metTell(s,id,praise[k])
	if (shown < praise.length) metTell(s,id,'+' + (praise.length - shown) + ' AUTRES AU CARNET')
	const gold=(m.dGold[id] >= 0 ? '+' : '') + m.dGold[id] + ' OR '
	metTell(s,id,gold + (m.evalN[id] > 0 ? 'EVAL ' + m.evalN[id] + '/' + MET_EVAL_GAMES : 'GRADE ' + sv.grade))
	if (riv) metTell(s,id,riv)
	const bane=metBane(s,a,id)
	if (bane) metTell(s,id,bane)
}

// Arcade : fin de manche au lieu de a.roundEnd. Manche décisive : règlement et BILAN, puis a.roundEnd, pour que l'enjeu
// se lise avant la fin du match. Sinon, records, carnet et rivalités s'écrivent aussitôt (Q2-17) : un match coupé
// garde ce qu'il a fait ; l'or attend la fin du match.
function metRoundEnd(s,a,winner) {
	const m=s.meta
	const id=metWinnerId(winner)
	// Records d'une manche (A17) : les fiches de s.pl repartent de zéro à la suivante.
	metRoundBest(s)
	if (!m.settled) metRoundMark(s,a,id)
	const decisive=metDecisive(s,a,id)
	// NOTE 2026-11 : un match réglé que le noyau prolonge (autre règle que la nôtre) ne se règle pas deux fois, ses
	// manches se closent aussitôt : metSettle rendait la main sans a.roundEnd et la manche restait figée.
	if (decisive && !m.settled) metSettle(s,a,id >= 0 ? id : null)
	else {
		if (!m.settled) metRoundSave(s,a)
		a.roundEnd(id >= 0 ? id : null)
	}
}

// Règles jouées pendant le match (idées 14, 15, 17, 24), ligne du BILAN m.ruleLine : '' si l'on n'a joué qu'à
// l'élimination.
const MET_RULE_NAMES={ classique: 'ELIMINATION',feu: 'FEU NOURRI',banniere: 'LA BANNIERE' }

// Fin d'une manche d'Arcade, une fois par manche du noyau (m.marked) : sceau de la cour au vainqueur (à son camp en
// camps), règle jouée au journal. Appelé aussi par metSettle (manche décisive réglée par 40-arcade).
function metRoundMark(s,a,id) {
	const m=s.meta
	if (s.v !== 'arcade' || m.marked === a.round) return
	m.marked=a.round
	for (let j=0; id >= 0 && j < a.players.length; j++) {
		if (j === id || (m.sides && m.sideOf[j] === m.sideOf[id])) m.courtWin[j]|=metCourtBit(s,a)
	}
	metRuleLog(s)
}

function metRuleLog(s) {
	const m=s.meta
	if (!m.ruleN) m.ruleN={}
	// s.rule (20-regles, 80-dessin), sinon s.arc.regle et s.arc.revanche (40-arcade) : les deux disent la même.
	const r=typeof s.rule === 'string' ? s.rule : s.arc && s.arc.revanche ? 'revanche' : s.arc && s.arc.regle
	const key=r === 'revanche' ? 'REVANCHE' : MET_RULE_NAMES[r] || MET_RULE_NAMES.classique
	m.ruleN[key]=(m.ruleN[key] || 0) + 1
	const keys=Object.keys(m.ruleN).filter((k)=>k !== MET_RULE_NAMES.classique)
	m.ruleLine=keys.map((k)=>k + ' X' + m.ruleN[k]).join(' - ')
}

// Sauvegarde de fin de manche (Q2-17), depuis celle du départ : carnet, records, rivalités au classement provisoire,
// sceaux de cour ; or, grade et parties inchangés (le règlement les écrit, depuis la même base).
function metRoundSave(s,a) {
	const m=s.meta
	m.places=metPlaces(s,a)
	for (let id=0; id < a.players.length; id++) {
		// metReadSave rend null pour une place passée à un robot.
		const sv=m.acc[id] ? metReadSave(s,a,id) : null
		if (!sv) continue
		metBookSettle(s,id,sv,true)
		metRivalUpdate(s,a,id,sv)
		sv.cs|=m.courtWin[id]
		sv.tag=m.tag[id]
		a.setSave(a.players[id],metPack(metSaveFit(sv)))
	}
}

const MET_REMATCH_GUARD=30

// Chrono (en secondes) sous lequel le tour du premier joueur est relancé pendant les enjeux.
const MET_TURN_MARGIN=0.25
// Secondes gardées en plus du BILAN avant la fin imposée par la durée du SDK (une image de retard ne doit pas la
// manquer). NOTE 2026-11 : 4 et non 1 : une fin de tour du Plateau (3 s au plus) doit finir avant le règlement.
const MET_TIME_MARGIN=4

// Minuteries des écrans ENJEUX et BILAN, fin de la partie.
function metUpdate(s,a) {
	const m=s.meta
	// NOTE 2026-11 : une partie que la durée du SDK allait couper finissait sans BILAN ni sauvegarde. Elle se règle sur
	// l'état du moment, assez tôt pour que le BILAN tienne, jamais pendant une fin de tour du Plateau (PH_RESOLVE), qui
	// se serait rejouée après lui.
	const busy=s.phase === PH_STAKES || s.phase === PH_RESOLVE
	if (s.phase !== PH_STAKES && s.phase !== PH_BILAN && s.phase !== PH_OVER) metMoments(s,a)
	if (!m.settled && !busy && a.timeLeft < MET_BILAN_SECONDS + MET_TIME_MARGIN) {
		// Le Puits tenu jusqu'au bout de sa durée est une victoire de survie (A15, SPEC §14).
		if (s.v === 'puits') s.adv.won=true
		metSettle(s,a)
	}
	if (s.phase === PH_STAKES) {
		const turn=s.v === 'plateau' && a.turn && a.turn.player && !a.turn.resolving
		// NOTE 2026-11 : un chrono de 4 s tombait pendant les enjeux et passait la main : le premier la garde.
		if (turn && a.turn.timeLeft < MET_TURN_MARGIN) a.keepTurn(0)
		if (m.betSnd && rulSfx(s,a,m.betSnd)) m.betSnd=''
		s.timer-=1
		if (s.timer > 0) return
		s.phase=PH_PLAY
		// Défi de la partie au Plateau (A14) ; sans effet si 30-plateau l'a déjà tiré.
		if (s.v === 'plateau') metPickDare(s,a)
		// NOTE 2026-11 : le chrono du SDK a couru pendant les enjeux ; le premier joueur reprend un tour entier (a.keepTurn
		// relance son chrono, rappelle turnStart, avance a.turn.number).
		if (turn) a.keepTurn(0)
		return
	}
	if (s.phase === PH_BILAN) {
		if (!m.settled) metSettle(s,a)
		// Cagnotte, puis grade. NOTE 2026-12 : joué au pas suivant, grade (1,88 s) couvrait cagnotte (1,54 s).
		if (m.coins) {
			if (rulSfx(s,a,m.coins)) { m.coins=''; m.coinsHold=mCeil(MET_COINS_HOLD * FPS) }
		} else if (m.coinsHold > 0) m.coinsHold-=1
		else if (m.fanfare && rulSfx(s,a,m.fanfare)) m.fanfare=''
		metRematch(s,a)
		metTellFlush(s,a)
		s.timer-=1
		if (s.timer > 0) return
		s.phase=PH_OVER
		m.bilan=rulSteps(MET_BILAN_SECONDS)
		metFinish(s,a)
		return
	}
	// Repli : la manche décisive n'a pas clos le match (règle du noyau changée), la partie finit quand même.
	if (s.phase === PH_OVER && s.v === 'arcade' && m.deferRound) {
		m.bilan-=1
		if (m.bilan <= 0) a.end()
	}
}

function metFinish(s,a) {
	const m=s.meta
	if (metCoop(s)) {
		if (s.adv.won) a.win()
		else a.lose()
	} else if (s.v === 'arcade' && m.deferRound) {
		// NOTE 2026-12 (Q2-8) : la cible vient de l'option « Manches gagnantes », sous rounds.wins du noyau ; manche
		// décisive donnée et match fini au même pas : le noyau la compte avant de classer (closeRound).
		a.roundEnd(m.winner >= 0 ? m.winner : null)
		a.end()
	} else if (m.sides && m.sideWin >= 0 && s.v !== 'arcade') a.winSide(m.sideWin)
	else a.end()
}

// Revanche en un geste (idée 59a) : au BILAN en versus, A la demande, vue de tous ; le chef relance (« Rejouer »).
function metRematch(s,a) {
	const m=s.meta
	// Un A tenu pour poser le dernier pétard ne compte pas : la demande s'ouvre 0,5 s après le début du BILAN.
	if (metCoop(s) || s.timer > rulSteps(MET_BILAN_SECONDS) - MET_REMATCH_GUARD) return
	for (let id=0; id < a.players.length; id++) {
		const p=a.players[id]
		if (m.rematch[id] || !p || p.bot || !a.pressed(p,'a')) continue
		m.rematch[id]=true
		rulSfx(s,a,'blip')
	}
}

// Places de la revanche (59a) : des n crans d'une rotation juste (seatsOf(c) : s.seat du cran c), celui où le moins
// de comptes retrouvent leur place d'avant (`ls`). Un seul a.randInt, comme le tirage remplacé : le hasard ne dépend
// que de l'effectif (W2).
function metRotateCran(s,a,n,seatsOf) {
	const start=a.randInt(0,n - 1)
	const last=Array.from({ length: a.players.length },(x,id)=>{
		const sv=metReadSave(s,a,id)
		return sv ? sv.ls : -1
	})
	let best=start
	let clash=n + 1
	for (let k=0; k < n; k++) {
		const c=(start + k) % n
		const seat=seatsOf(c)
		let hit=0
		for (let id=0; id < last.length; id++) if (last[id] >= 0 && seat[id] === last[id]) hit+=1
		if (hit < clash) { clash=hit; best=c }
	}
	return best
}

// Titres de fin (DESIGN §6, T9) : un par joueur au plus, à qui mène seul un compteur de s.pl[id].stats, dans cet ordre,
// après DEFI RELEVE (A14) ; puis REVENANT, INTOUCHABLE, repli BON PUBLIC. NOTE 2026-12 (Q2-13) : titres tendres, nul ne
// se moque d'un échec (TETE BRULEE, TEMERAIRE, CURIEUX au lieu d'AIMANT A BOMBES, KAMIKAZE, GOURMAND) ; brelan et
// coffre (idées 51, 52) ont le leur.
const MET_TITLES=[['ROI DU COMBO','chain',2],['CHASSEUR','monsters',1],['DEMOLISSEUR','crates',1],
	['BUTEUR','kicked',1],['COLLECTIONNEUR','picks',1],['TETE BRULEE','taken',2],
	['JOUEUR DE BRELAN','brelan',1],['CROCHETEUR','chest',1],['TEMERAIRE','self',1],['CURIEUX','bad',1]]

function metAwards(s,a) {
	const n=mMin(a.players.length,s.pl.length)
	const title=new Array(n).fill('')
	const d=s.dare
	if (d && d.k >= 0 && d.by >= 0 && d.by < n) title[d.by]='DEFI RELEVE'
	// Titre de maître (A17) avant les compteurs : il ne se porte qu'en refaisant la technique (T9).
	for (let id=0; id < n; id++) if (title[id] === '' && s.meta.master[id]) title[id]=s.meta.master[id]
	for (let k=0; k < MET_TITLES.length; k++) {
		const key=MET_TITLES[k][1]
		let best=-1
		let tie=false
		for (let id=0; id < n; id++) {
			const p=s.pl[id]
			const v=p && p.stats ? p.stats[key] || 0 : 0
			if (title[id] !== '' || v < MET_TITLES[k][2]) continue
			if (best < 0 || v > s.pl[best].stats[key]) { best=id; tie=false }
			else if (v === s.pl[best].stats[key]) tie=true
		}
		if (best >= 0 && !tie) title[best]=MET_TITLES[k][0]
	}
	// Un seul REVENANT et un seul INTOUCHABLE : un titre distingue celui qui le porte.
	for (let id=0; id < n; id++) {
		const p=s.pl[id]
		if (title[id] !== '' || !p) continue
		if (p.back && !title.includes('REVENANT')) title[id]='REVENANT'
		else if (p.stats && p.stats.taken === 0 && p.alive && !title.includes('INTOUCHABLE')) title[id]='INTOUCHABLE'
	}
	for (let id=0; id < n; id++) a.award(a.players[id],title[id] !== '' ? title[id] : AWARD_FALLBACK)
}

// File d'annonces (T8, T10, G8) : a.announce n'en garde qu'une ; la file (8 au plus) les espace de ANNOUNCE_GAP pas.
const MET_QUEUE_MAX=8,MET_ANNOUNCE_CHARS=14

// NOTE 2026-12 (lot 1, idée 47) : la plus urgente d'abord. prio : 3 décisif (déduit du texte, les modes n'ont rien à
// changer), 2 par défaut, 1 moment de soirée, 0 décor (CHAINE, FROLE) jeté après MET_DECOR_SECONDS : dit trop tard, il
// ne parle plus de ce qu'on voit. File pleine : la moins urgente cède.
// NOTE 2026-12 (lot 2) : la règle de la manche et la Revanche éclair se disent avant le premier pas, jamais après.
// NOTE 2026-12 (Q1-14) : plus de BALLE DE MATCH, c'est la carte du noyau.
// NOTE 2026-12 (2.11.1) : DERNIER APPEL du Puits et HERSES CEDENT de l'Aventure changent ce qu'on doit faire tout de
// suite ; FURIE ! ne vient plus que de la Galerie des boss.
const MET_PRIO_TOP=['MORT SUBITE','DOUBLE KO','FACE A FACE','FURIE !','BOSS VAINCU','REVANCHE',
	'FEU NOURRI','LA BANNIERE','FEU AMI','DERNIER APPEL','HERSES CEDENT']
const MET_DECOR_SECONDS=2

function metQueue(s,text,color,prio) {
	const t=String(text).slice(0,MET_ANNOUNCE_CHARS)
	// NOTE 2026-11 : une annonce en attente ne s'empile pas deux fois (deux modules disent parfois la même au départ).
	for (let k=0; k < s.ann.length; k++) if (s.ann[k].text === t) return
	const q=MET_PRIO_TOP.includes(t) ? 3 : (prio >= 0 && prio <= 3 ? prio : 2)
	if (s.ann.length >= MET_QUEUE_MAX) {
		let low=0
		for (let k=1; k < s.ann.length; k++) if (s.ann[k].prio <= s.ann[low].prio) low=k
		if (s.ann[low].prio >= q) return
		s.ann.splice(low,1)
	}
	s.ann.push({ text: t,color: color,prio: q,age: 0 })
}

function metFlush(s,a) {
	for (let k=s.ann.length - 1; k >= 0; k--) {
		s.ann[k].age=(s.ann[k].age || 0) + 1
		if (s.ann[k].prio === 0 && s.ann[k].age > MET_DECOR_SECONDS * FPS) s.ann.splice(k,1)
	}
	if (s.annWait > 0) { s.annWait-=1; return }
	// NOTE 2026-11 : retenues aux ENJEUX, où « SOL DE GLACE » recouvrait le tableau (RACCORDS 19), et au BILAN, que
	// barrait « LES IA SALUENT ».
	if (s.ann.length === 0 || s.phase === PH_STAKES || s.phase === PH_BILAN || s.phase === PH_OVER) return
	let best=0
	for (let k=1; k < s.ann.length; k++) if (s.ann[k].prio > s.ann[best].prio) best=k
	const next=s.ann.splice(best,1)[0]
	a.announce(next.text,next.color)
	s.annWait=ANNOUNCE_GAP
}

// Plateau (A7) : un noirci reste en jeu en revenant ; au règlement, chacun sort du SDK dans l'ordre de s.order (sa
// dernière sortie compte) : le noyau départage comme le jeu. NOTE 2026-11 : ici pour couvrir aussi le règlement
// imposé par la durée ; a.eliminate ignore un sorti.
function metOutOrder(s,a) {
	for (let k=0; k < s.order.length; k++) {
		const id=s.order[k]
		const p=s.pl[id]
		if (p && !p.alive && s.order.lastIndexOf(id) === k) a.eliminate(id)
	}
}

// Défi de la manche (A14) : nom annoncé (12 caractères au plus), points du premier à le relever en Arcade.
const MET_DARE_CHARS=12,MET_DARE_SCORE=10
// Jamais tirées : elles dépendent d'une élimination. Pas de technique du temps réel au Plateau.
const MET_DARE_NEVER=['REGICIDE','VENGEANCE']
// NOTE 2026-12 (audit des bonus) : plus de MECHE ECLAIR au Plateau : un pétard posé à mèche nulle y est presque
// impossible avec la pioche plafonnée, et un défi annoncé doit pouvoir se relever.
const MET_DARE_LIVE=['BUTEUR','GLISSADE','PORTAIL','CANON','MECHE ECLAIR']
// Terrain demandé, lu sur la cour bâtie (option ou surprise).
const MET_DARE_FLOOR={ PORTAIL: FLOOR_PASSAGE,BARRES: FLOOR_BAR,CANON: FLOOR_TRAP,GLISSADE: FLOOR_ICE }
// Effectif demandé. NOTE 2026-11 : DOUBLE et RELAIS aussi, à 3 (deux adversaires, ou un tiers) : impossibles à 2.
const MET_DARE_CROWD={ DOUBLE: 3,RELAIS: 3,TRIPLE: 4 }

// État du défi : k (dans TECH_NAMES, -1 sans), by (qui l'a relevé, lu au dessin), prev, at (manche du tirage).
function metDareNew() {
	return { k: -1,by: -1,prev: -1,at: 0 }
}

function metDareFits(s,a,name,n) {
	if (!metDareBelt(s,name) || n < (MET_DARE_CROWD[name] || 0)) return false
	// NOTE 2026-12 (2026-12-14) : personne ne pousse au départ ; BUTEUR veut un bonus POUSSEE, donc des caisses, sauf
	// Poussée pour tous. Sans caisse, le défi ne pourrait pas se relever.
	if (name === 'BUTEUR' && !(rulPushStart(s,a) > 0) && !s.grid.includes(CELL_CRATE)) return false
	const f=MET_DARE_FLOOR[name]
	if (f === undefined) return true
	// Option Glace : toute la cour glisse sans case FLOOR_ICE (terIce).
	return !!(name === 'GLISSADE' && s.terrain && s.terrain.ice) || s.floor.includes(f)
}

// Techniques jouables pour le défi, sauf celle d'avant (jamais deux fois de suite) ; DERNIER MOT au Plateau seulement.
function metDareChoices(s,a,prev) {
	const n=a.players.length
	const out=[]
	for (let k=0; k < TECH_NAMES.length; k++) {
		const name=TECH_NAMES[k]
		if (k === prev || MET_DARE_NEVER.includes(name) || TECH_RETIRED.includes(k)) continue
		if (s.v === 'plateau' ? MET_DARE_LIVE.includes(name) : name === 'DERNIER MOT') continue
		if (metDareFits(s,a,name,n)) out.push(k)
	}
	return out
}

// Tirage du défi par a.rand avant le premier pas : à chaque manche d'Arcade, une fois au Plateau (fin des ENJEUX) ;
// rend l'indice, -1 sans. NOTE 2026-11 : un second appel pour la même manche rend le défi tiré : plateau et méta
// l'appellent tous deux en fin d'ENJEUX.
function metPickDare(s,a) {
	if (s.v !== 'arcade' && s.v !== 'plateau') return -1
	if (!s.dare) s.dare=metDareNew()
	const d=s.dare
	const at=s.v === 'arcade' ? mMax(1,a.round || 1) : 1
	if (d.at === at) return d.k
	const list=metDareChoices(s,a,d.k)
	d.prev=d.k
	d.at=at
	d.by=-1
	d.k=list.length > 0 ? list[mMin(list.length - 1,mFloor(a.rand() * list.length))] : -1
	// NOTE 2026-12 (Q2-2, idée 40) : une notion à la fois : pas de défi à la 1re manche d'Arcade, ni « Défis » coupé.
	// Tiré quand même : a.rand ne dépend pas des sauvegardes (W2). 2.11.3 (J10) : un groupe neuf au Plateau a ses défis si
	// l'écran dit « Défis » ; les lui couper en secret était un reste de Débutants d'office.
	if (a.opt.defis === false || (s.v === 'arcade' && at < 2)) d.k=-1
	if (d.k >= 0) metQueue(s,String(TECH_NAMES[d.k]).slice(0,MET_DARE_CHARS),rulFxColor('band'))
	return d.k
}

// Défi relevé (A14) par la technique k : au premier qui la réussit ; en Arcade, +10 qui ne départagent qu'au score.
// Rend true au défi relevé.
function metDareCheck(s,a,id,k) {
	const d=s.dare
	const p=s.pl[id]
	if (!d || d.k < 0 || d.k !== k || d.by >= 0 || !p || !a.players[id]) return false
	d.by=id
	const arc=s.v === 'arcade'
	if (arc) a.addScore(id,MET_DARE_SCORE)
	const L=terLayout(s,a)
	const x=typeof p.x === 'number' ? p.x : p.c
	const y=typeof p.y === 'number' ? p.y : p.r
	// Une ligne au-dessus du nom de la technique, que rulTechAward pose sur la même case à la même vague.
	a.popup(terCellX(L,x),terCellY(L,y) - L.cell * 1.5,arc ? 'DEFI +' + MET_DARE_SCORE : 'DEFI RELEVE',
		a.players[id].color)
	rulSfx(s,a,'power')
	return true
}

// ===== Carnet de techniques et records personnels (avenant A17) : du statut, jamais lu par les règles (W2) =====

// Carnet : book[id] réussites à vie par technique (null : invité, robot), newTech[id] premières fois, tier10[id]
// passées à 10, master[id] titre de maître, rb[id] records [touchés d'une vague, AU RAS], tells[id].
function metBookInit(s,a) {
	const m=s.meta
	const each=(f)=>Array.from({ length: a.players.length },f)
	m.book=each((v,id)=>{ const sv=metReadSave(s,a,id); return sv ? sv.tech : null })
	m.newTech=each(()=>[])
	m.tier10=each(()=>[])
	m.master=each(()=>'')
	m.rb=each(()=>[0,0])
	m.tells=each(()=>[])
	m.tellWait=0
}

// Mesures de la partie de `id`. En Arcade, celles du match (s.arc.tot), plus la manche en cours si la durée du SDK a
// imposé le règlement avant arcAccumulate ; pas en fin de manche ordinaire (`mid`), déjà versée.
function metGame(s,id,mid) {
	const st=s.pl[id] && s.pl[id].stats ? s.pl[id].stats : null
	const tot=s.v === 'arcade' && s.arc && s.arc.tot ? s.arc.tot[id] : null
	const live=st !== null && !(mid && tot !== null) && (tot === null || !s.meta.deferRound)
	const tech=[]
	for (let k=0; k < TECH_NAMES.length; k++) {
		tech.push((tot && tot.tech[k] || 0) + (live && isArr(st.tech) ? st.tech[k] || 0 : 0))
	}
	return { tech: tech,style: (tot ? tot.style : 0) + (live ? st.style || 0 : 0),
		chain: mMax(tot ? tot.chain : 0,live ? st.chain || 0 : 0) }
}

// Records d'une manche, relevés à chaque fin de manche d'Arcade et au règlement (le maximum ne compte qu'une fois) ;
// touchés d'une vague : stats.wave (rulTechScan, monstres compris en coop).
function metRoundBest(s) {
	const m=s.meta
	if (!m.rb) return
	for (let id=0; id < m.rb.length; id++) {
		const st=s.pl[id] && s.pl[id].stats
		if (!st) continue
		m.rb[id][0]=mMax(m.rb[id][0],st.wave || 0)
		m.rb[id][1]=mMax(m.rb[id][1],(isArr(st.tech) && st.tech[TECH_CLOSE]) || 0)
	}
}

// Carnet d'un compte au règlement. Titre de maître : 3e palier atteint et technique refaite dans la partie, la plus
// réussie l'emporte. Rend true quand un record tombe.
function metBookSettle(s,id,sv,mid) {
	const m=s.meta
	const g=metGame(s,id,mid)
	const fresh=[]
	const tier=[]
	let master=-1
	for (let k=0; k < TECH_NAMES.length; k++) {
		if (g.tech[k] <= 0) continue
		if (sv.tech[k] === 0) fresh.push(k)
		const was=sv.tech[k]
		sv.tech[k]=mMin(MET_TECH_CAP,sv.tech[k] + g.tech[k])
		if (was < MET_TECH_TIERS[1] && sv.tech[k] >= MET_TECH_TIERS[1]) tier.push(k)
		if (sv.tech[k] >= MET_TECH_TIERS[2] && (master < 0 || g.tech[k] > g.tech[master])) master=k
	}
	m.newTech[id]=fresh
	m.tier10[id]=tier
	m.book[id]=sv.tech.slice()
	m.master[id]=master >= 0 ? MET_TECH_TITLES[master] : ''
	const now=[g.chain,g.style,m.rb[id][0],m.rb[id][1]]
	let beat=false
	for (let k=0; k < MET_BEST_N; k++) {
		const v=mMin(MET_BEST_MAX,now[k])
		// Un premier record s'écrit sans RECORD au BILAN : il n'y avait rien à battre.
		if (v > sv.best[k] && sv.best[k] > 0) beat=true
		sv.best[k]=mMax(sv.best[k],v)
	}
	return beat
}

function metTell(s,id,text) {
	const q=s.meta.tells[id]
	if (q && q.length < MET_TELL_MAX) q.push(String(text))
}

function metTellFlush(s,a) {
	const m=s.meta
	if (m.tellWait > 0) { m.tellWait-=1; return }
	let sent=false
	for (let id=0; id < m.tells.length; id++) {
		if (m.tells[id].length === 0 || !a.players[id]) continue
		a.tell(a.players[id],m.tells[id].shift())
		sent=true
	}
	if (sent) m.tellWait=MET_TELL_GAP
}

// ===== Carnet de rivalités (avenant A18) : le bilan contre chaque ami, lu par la méta et le dessin seulement =====

// Sceau d'un compte, tiré par a.rand : la sauvegarde ne dit pas qui est le compte, le sceau en tient lieu (supposé :
// deux sceaux égaux, sur 36^6, sont très improbables).
function metNewTag(a) {
	return metB36(a.rand() * Math.pow(36,MET_TAG_LEN),MET_TAG_LEN)
}

// Deux places à sceaux distincts : un même compte sur deux téléphones n'est pas un rival.
function metRival(m,i,j) {
	return i !== j && m.tag[i] !== '' && m.tag[j] !== '' && m.tag[i] !== m.tag[j]
}

// Rivalités : tag[id] sceau ('' : invité, robot), riv[id][j] [victoires, défaites], nem[id] bête noire présente.
// NOTE 2026-11 : un sceau tiré par place, compte ou non, pour que a.rand ne dépende que de l'effectif (W2).
function metRivals(s,a) {
	const m=s.meta
	const n=a.players.length
	const books=[]
	m.tag=[]
	m.riv=[]
	m.nem=[]
	m.pairs=[]
	m.rivDelta=new Array(n).fill(null)
	for (let id=0; id < n; id++) {
		const fresh=metNewTag(a)
		const sv=metReadSave(s,a,id)
		m.tag.push(sv ? sv.tag || fresh : '')
		books.push(sv ? sv.riv : [])
	}
	for (let id=0; id < n; id++) {
		// Bête noire : l'ami du carnet qui a le plus battu id (5 fois au moins), le plus récent à égalité ; montrée s'il
		// est dans la pièce.
		const book=books[id]
		let worst=-1
		for (let k=0; k < book.length; k++) {
			if (book[k][3] >= MET_NEMESIS_MIN && (worst < 0 || book[k][3] > book[worst][3])) worst=k
		}
		const vs=[]
		let nem=-1
		for (let j=0; j < n; j++) {
			const at=metRival(m,id,j) ? metRivAt(book,m.tag[j]) : -1
			vs.push(at >= 0 ? [book[at][2],book[at][3]] : null)
			if (at >= 0 && at === worst) nem=j
		}
		m.riv.push(vs)
		m.nem.push(nem)
	}
	if (!metCoop(s)) m.pairs=metPairs(s,a)
}

// Paires de la bande RIVALITES, 3 au plus : { a, b, wa, wb, n } (n rencontres, 0 pour 1RE RENCONTRE). Bilan du carnet
// qui en a vu le plus (l'un a pu jouer ailleurs) ; tri par rencontres puis sceaux, déterministe.
function metPairs(s,a) {
	const m=s.meta
	const out=[]
	for (let i=0; i < a.players.length; i++) {
		for (let j=i + 1; j < a.players.length; j++) {
			if (!metRival(m,i,j)) continue
			const x=m.riv[i][j] || [0,0]
			const y=m.riv[j][i] || [0,0]
			const mine=x[0] + x[1] >= y[0] + y[1]
			const wa=mine ? x[0] : y[1]
			const wb=mine ? x[1] : y[0]
			const key=m.tag[i] < m.tag[j] ? m.tag[i] + m.tag[j] : m.tag[j] + m.tag[i]
			out.push({ a: i,b: j,wa: wa,wb: wb,n: wa + wb,key: key })
		}
	}
	out.sort((p,q)=>p.n !== q.n ? q.n - p.n : (p.key < q.key ? -1 : 1))
	return out.slice(0,MET_PAIRS_MAX)
}

// Rivalités au règlement (Plateau, Arcade) : battre X, c'est finir mieux classé ; égalité ignorée. La ligne de X
// remonte sous son dernier pseudo ; rivDelta[id] : l'adversaire le plus proche. Rend « LOU : 3-2 », '' sans rival.
function metRivalUpdate(s,a,id,sv) {
	const m=s.meta
	const places=m.places
	if (metCoop(s) || !isArr(places)) return ''
	let near=-1
	for (let j=0; j < a.players.length; j++) {
		if (!metRival(m,id,j) || places[j] === places[id]) continue
		const won=places[id] < places[j]
		const at=metRivAt(sv.riv,m.tag[j])
		const line=at >= 0 ? sv.riv.splice(at,1)[0] : [m.tag[j],'',0,0]
		line[1]=metName(a,j)
		if (won) line[2]=mMin(MET_TECH_CAP,line[2] + 1)
		else line[3]=mMin(MET_TECH_CAP,line[3] + 1)
		sv.riv.unshift(line)
		const gap=mAbs(places[j] - places[id])
		const was=near >= 0 ? mAbs(places[near] - places[id]) : 0
		if (near < 0 || gap < was || (gap === was && places[j] < places[near])) {
			near=j
			m.rivDelta[id]={ j: j,name: line[1],w: line[2],l: line[3],won: won }
		}
	}
	if (sv.riv.length > MET_RIV_MAX) sv.riv.splice(MET_RIV_MAX,sv.riv.length - MET_RIV_MAX)
	const d=m.rivDelta[id]
	if (!d) return ''
	// 20 caractères au plus (G2) : le pseudo cède la place au score.
	const score=d.w + '-' + d.l
	const who=d.name.slice(0,mMax(1,20 - 3 - score.length)).trim()
	return (who !== '' ? who : 'RIVAL') + ' : ' + score
}

// Garde sous W1 : tant que la sauvegarde dépasse 1 900 caractères en JSON, la plus vieille rivalité part, rien d'autre
// (Q4).
function metSaveFit(sv) {
	for (let k=0; k <= MET_RIV_MAX && sv.riv.length > 0 && JSON.stringify(metPack(sv)).length > MET_SAVE_CHARS; k++) {
		sv.riv.pop()
	}
	return sv
}

// ===== Lot 6 : LIVRAISON au défi (A19), cagnotte au gagnant (A20), terrain agrandi (A21) =====

// Lot 6 : winAll (cagnotte au gagnant ; ni en coop ni sans mise, A20 : l'écran ne promet rien qui ne se joue pas),
// rest (or rendu à la banque), grown (lignes ENJEUX).
function metPrizeInit(s,a) {
	const m=s.meta
	m.winAll=!metCoop(s) && metPotMode(a) === 'gagnant' && m.part.length >= 2
	m.rest=0
	m.grown=metGrown(s,a)
}

// Versement de la place q sur un palier de `count` miseurs : par rangs (metShare), ou tout au premier (A20). Les
// paliers de A6 ne changent pas : l'égalité au départ reste intacte.
function metPart(m,stake,q,count) {
	if (!m.winAll) return metShare(stake,q,count)
	return q === 1 ? stake * count : 0
}

// Égalité en tête, cagnotte au gagnant (A20) : chaque palier partagé entre les premiers à parts égales arrondies vers
// le bas ; ni XP ni V/D, comme toute égalité.
// NOTE 2026-11 : par rangs, une égalité rend les mises, comme avant le lot 6.
function metSplitTie(s,a,places) {
	const m=s.meta
	for (let id=0; id < a.players.length; id++) {
		if (m.acc[id] && m.bet[id] > 0) m.dGold[id]=metNet(m,id,metTierGold(m,id,places,0))
	}
	metPotRest(s,a,places)
}

// Or que les arrondis d'un partage ne versent à personne (A20) : rendu à la banque, aucune pièce n'est créée.
// NOTE 2026-11 : compté sur les versements bruts, avant l'avance de la cour (metNet), une autre caisse.
function metPotRest(s,a,places) {
	const m=s.meta
	m.rest=0
	if (!m.winAll) return
	let paid=0
	for (let id=0; id < a.players.length; id++) if (m.bet[id] > 0) paid+=metTierGold(m,id,places,0)
	m.rest=mMax(0,m.pot - paid)
}

// Lignes d'ENJEUX : l'écran dit tout écart ; hors de 2, 4 et 8, aucune disposition n'est exactement égale.
// NOTE 2026-12 (lot 2, 38a) : la Cour donne la taille, plus de TERRAIN AGRANDI.
function metGrown(s,a) {
	if (metCoop(s) || !(s.cols > 0) || !(s.rows > 0)) return []
	const n=a.players.length
	const say=[]
	if (s.courMiss) say.push(terCourName(s.courMiss) + ' PAS JUSTE A ' + n + ' : CLASSIQUE')
	if (s.meta && s.meta.sides) say.push('EN CAMPS : CAGNOTTE AU CAMP GAGNANT')
	else if (n !== 2 && n !== 4 && n !== 8) say.push(s.v === 'arcade' ? 'PLACES TOURNANTES' : 'PLACES TIREES AU SORT')
	const tapis=isArr(a.opt.sols) && a.opt.sols.includes('tapis')
	if (tapis && !(s.terrain && s.terrain.belts)) say.push('PAS DE PLACE POUR LES TAPIS')
	return say
}

// La LIVRAISON (A19) n'est tirée en défi que sur une cour à tapis (s.belt, 0 sans tapis) : sans eux, impossible.
function metDareBelt(s,name) {
	const b=s.belt
	return name !== 'LIVRAISON' || (!!b && b.some((v)=>v > 0))
}

// ===== Lot 1 : sceaux d'Aventure (idée 26), moments de soirée (43, 44, 58), journal du BILAN (58) =====
// NOTE 2026-12 : statut et annonces seulement ; aucune règle ne lit ce qui suit (W2, statut jamais puissance).

// Sceaux relus : un chiffre de 0 à 7 par niveau (bits fini, TOUS VAINCUS, sans perte de vie, ADV_SEAL_*). NOTE 2026-12
// (2.11.1) : le bit 2 était CHRONO ; un CHRONO déjà gagné compte pour TOUS VAINCUS, aucune sauvegarde n'est réécrite.
function metSealRead(v) {
	let out=''
	for (let k=0; k < MET_ADV_STAGES; k++) {
		const d=typeof v === 'string' ? v.charCodeAt(k) - 48 : 0
		out+=d >= 0 && d <= 7 ? d : 0
	}
	return out
}

function metSealCount(seal) {
	let n=0
	for (let k=0; k < seal.length; k++) n+=metBits(seal.charCodeAt(k) - 48)
	return n
}

// Sceaux de la partie (s.seals) ajoutés à ceux du compte ; rend le nombre de neufs.
function metSealMerge(s,sv) {
	const before=metSealCount(sv.seal)
	let out=''
	for (let k=0; k < MET_ADV_STAGES; k++) {
		const got=isArr(s.seals) ? metInt(s.seals[k],0,0,7) : 0
		out+=(sv.seal.charCodeAt(k) - 48) | got
	}
	sv.seal=out
	return metSealCount(out) - before
}

// Sceaux TOUS VAINCUS neufs de la partie, comptés avant metSealMerge : un ancien CHRONO du compte en tient lieu.
function metVanqNew(s,sv) {
	let n=0
	for (let k=0; k < MET_ADV_STAGES; k++) {
		const got=isArr(s.seals) ? metInt(s.seals[k],0,0,7) : 0
		if (got & ADV_SEAL_FAST & ~(sv.seal.charCodeAt(k) - 48)) n+=1
	}
	return n
}

// Cause d'une vie perdue (idée 44), au téléphone de la victime ; 20 caractères au plus (a.tell).
const MET_CHAIN_SAY=5
const MET_BLAME={ soi: 'TON PROPRE PETARD',pierre: "UNE PIERRE T'A EU",piege: "UN PIEGE T'A EU",
	campe: 'TU AS TROP CAMPE',monstre: "UN MONSTRE T'A EU",boss: "LE BOSS T'A EU",sol: 'LE SOL A CEDE' }

function metName(a,id,max) {
	return id >= 0 && a.players[id] ? metClean(a.players[id].name,max || MET_NAME_CHARS) : ''
}

// Moments posés par 20-regles, dits une fois chacun : cause d'une vie perdue, chaîne finie à la couleur de son auteur,
// FROLE !, VENDETTA, défi d'honneur.
function metMoments(s,a) {
	const m=s.meta
	const coop=metCoop(s)
	const b=s.blameLast
	if (b && b.k !== m.blameK && a.players[b.qui]) {
		m.blameK=b.k
		const by=b.par !== b.qui ? metName(a,b.par) : ''
		// En coop, la dernière vie laisse place au mode d'emploi du revenant (ARC_TELL_GHOST).
		if (!(coop && b.dead)) a.tell(a.players[b.qui],by ? by + " T'A EU" : MET_BLAME[b.cause] || 'TOUCHE')
	}
	const ch=s.chain
	if (ch && !ch.said && ch.n >= MET_CHAIN_SAY && s.wave >= ch.w + 2) {
		ch.said=true
		const by=ch.by >= 0 ? ch.by : (ch.owners && ch.owners.length > 0 ? ch.owners[0] : -1)
		const t='CHAINE X' + ch.n + ' ' + metName(a,by)
		metQueue(s,t.length <= MET_ANNOUNCE_CHARS ? t : 'CHAINE X' + ch.n,by >= 0 && a.players[by] ? a.players[by].color :
			rulFxColor('band'),0)
	}
	const fr=isArr(s.frole) ? s.frole : []
	for (let k=0; k < fr.length; k++) {
		if (fr[k].said || !a.players[fr[k].id]) continue
		fr[k].said=true
		metQueue(s,'FROLE !',a.players[fr[k].id].color,0)
	}
	if (coop) return
	const v=s.vendettaLast
	if (v && v.k !== m.vendK && a.players[v.by]) {
		m.vendK=v.k
		metQueue(s,'VENDETTA',a.players[v.by].color,1)
	}
	const h=s.honor
	if (h && !h.said && a.players[h.x] && a.players[h.y]) {
		h.said=true
		metQueue(s,"DEFI D'HONNEUR",rulFxColor('band'),1)
		a.tell(a.players[h.x],'DEFI CONTRE ' + metName(a,h.y,8))
		a.tell(a.players[h.y],'DEFI CONTRE ' + metName(a,h.x,8))
	}
	if (h && h.said && !h.saidWin && h.win >= 0 && a.players[h.win]) {
		h.saidWin=true
		const t='HONNEUR ' + metName(a,h.win)
		metQueue(s,t.length <= MET_ANNOUNCE_CHARS ? t : 'HONNEUR !',a.players[h.win].color,1)
	}
}

// Journal du BILAN (idée 58) : qui a touché qui le plus (s.touch[par * N + qui], 20-regles).
const MET_JOURNAL_MAX=3

function metTouch(s,a,by,on) {
	const n=a.players.length
	return isArr(s.touch) && s.touch.length === n * n ? metInt(s.touch[by * n + on],0,0,MET_COUNT_MAX) : 0
}

function metJournal(s,a) {
	const out=[]
	for (let by=0; by < a.players.length; by++) {
		for (let on=0; on < a.players.length; on++) {
			const k=by !== on ? metTouch(s,a,by,on) : 0
			if (k > 0) out.push({ by: by,on: on,n: k })
		}
	}
	out.sort((x,y)=>y.n - x.n || x.by - y.by || x.on - y.on)
	return out.slice(0,MET_JOURNAL_MAX)
}

// Bourreau du match de `id` pour son téléphone (« LOU T'A EU X3 ») ; '' sans, ou à égalité (rien d'injuste à dire).
function metBane(s,a,id) {
	if (metCoop(s)) return ''
	let best=-1
	let most=0
	let tie=false
	for (let by=0; by < a.players.length; by++) {
		const k=by !== id ? metTouch(s,a,by,id) : 0
		if (k > most) { best=by; most=k; tie=false }
		else if (k > 0 && k === most) tie=true
	}
	return best < 0 || tie ? '' : metName(a,best,9) + " T'A EU X" + most
}

// ===== Robots des quatre modes (module IA) =====
// Plateau : Monte-Carlo du MATLAB (IA_jouer.m, ../inv-ia.md) sur des tours complets, mêmes poids, mieux fait (coups
// légaux, danger exact, butin espéré), étalé sur 1,5 s dans s.ai ; plan rejoué et revérifié. Temps réel : carte de
// danger en pas, fuite et pose sûres en largeur. bot (aiInput) lit ce qu'aiThink prépare.

// Tirages par niveau (DESIGN §10). Le MATLAB en tirait 50 à 2 000 (IA-001) mais jetait la plupart (IA-079) ; ici
// tout tirage est noté, même si un adversaire simulé finit menacé (IA-075).
const AI_SIMS=[0,40,100,250,600,1200]
// Réflexion en 1,5 s au plus (IA-003). Plafond d'opérations par pas pour I1 (un tirage : 450 opérations, 0,05 ms) :
// sur un plateau chargé, les hauts niveaux s'arrêtent à 1,5 s plutôt que de ralentir l'image.
const AI_THINK_STEPS=90
// Tour repensé (slot.again) : un quart des tirages, 20 au moins, en un tiers des pas.
const AI_RETHINK_MIN_SIMS=20,AI_RETHINK_SIMS_DIV=4,AI_RETHINK_STEPS_DIV=3,AI_PLACE_CHANCE=0.5
const AI_OPS_STEP=[0,2000,3000,4500,6000,7500]
// 250 séquences au plus (tampon du MATLAB, IA-007) ; dès le niveau 2, retenue après 3 visites (IA-098 : une partie
// chanceuse ne bat plus une séquence solide).
const AI_TABLE_MAX=250,AI_MIN_VISITS=3
// Séquence de premier tour bornée (le MATLAB la laissait grandir et plantait, IA-053, IA-081).
const AI_SEQ_MAX=12
// Poids du MATLAB (IA-083 à IA-091).
const AI_W_CRATE=4,AI_W_CRATE_LEFT=6,AI_W_OPENING=10,AI_W_STAT=8,AI_W_FUSE=8,AI_W_LIFE=14
const AI_W_DEATH=20
// Ouverture : trois tours où la caisse vaut plus (IA-084), deux sans double pose (IA-077). NOTE 2026-11 : ensuite, le
// coefficient résiduel au hasard du MATLAB (IA-085, zone floue 2) vaut 0, l'intention probable.
const AI_OPENING_ROUNDS=3,AI_OPENING_BOMB_ROUNDS=2
// Espérance d'une caisse ouverte (tirage C2-073), environ 6,4 : bonus 1 à 3, mèche courte (8) et vie (14) à 39/245
// chacun, malus 6 à 9 (-8) et -1 vie (-14) à 1/49 chacun. Le MATLAB tirait le butin (IA-065), le niveau 1 aussi.
const AI_LOOT_EV=(3 * AI_W_STAT + AI_W_FUSE + AI_W_LIFE) * 39 / 245 - (4 * AI_W_STAT + AI_W_LIFE) / 49
// Dès le niveau 3, la note voit la place : cases sûres atteignables à la fin (aucune pour le MATLAB, IA-082) ; prime
// bornée, pour ne pas étouffer les poids d'origine.
const AI_W_ROOM=1.5,AI_ROOM_MAX=4
// Rejeu : un bouton tous les 10 pas (0,17 s ; le MATLAB attendait 0,1 s, IA-105, mais un pas s'anime en 0,15 s) ;
// action sans effet en 20 pas sautée (boucle ouverte du MATLAB, IA-106 : ici le plan se revérifie).
const AI_PRESS_GAP=10,AI_STUCK_STEPS=20
// Actions d'une séquence : 0 à 3 = DIRS, puis poser, puis finir le tour.
const AI_ACT_BOMB=4,AI_ACT_END=5,AI_NEVER=1e9

// ----- Temps réel -----
// Réaction (DESIGN §10 : 450 ms au niveau 1, 90 ms au 5), erreur volontaire, agressivité.
const AI_REACT_MS=[0,450,340,240,150,90],AI_ERROR=[0,0.25,0.15,0.08,0.03,0]
// NOTE 2026-11 : à 0,95 d'agressivité et 30 cases de chasse, le 5 ne battait le 4 que dans 53,4 % des manches
// d'Arcade ; seuls ses réflexes et son absence d'erreur l'en distinguent (58,0 % sur 60 matchs au banc).
const AI_AGGRESSION=[0,0.2,0.4,0.6,0.8,0.8]
// Marge autour d'une flamme annoncée, en pas ; durée d'une flamme.
const AI_MARGIN_STEPS=10,AI_FLAME=rulSteps(FLAME_SECONDS)
// Distance de marche où un robot vise un adversaire, par niveau (au-delà, il casse des caisses).
const AI_HUNT_CELLS=[0,4,6,9,13,13]
// Tolérance de visée de aiRtSteer : une fraction du pas, au moins AI_STEER_MIN case (sinon il oscille au centre).
const AI_STEER_MIN=0.04,AI_STEER_FRAC=0.6
// Poussée en danger : si la case ne brûle pas avant ce nombre de pas (pousser, puis fuir).
const AI_PUSH_SAFE_STEPS=40,AI_DANGER_PUSH_TOP=4
// Alignement au centre d'une case avant de tourner (le socle aide aux coins à 40 %).
const AI_CENTER_EPS=0.12
// Modes où les robots sont alliés, sans niveau égalisé (aiLevel).
const AI_COOP_VARIANTS=['aventure','puits']

// ----- Robots lisibles (idée 54, noms de Q5) -----
// Rang = niveau, toujours chiffré (« CHEVALIER 3 ») : le titre se lit de loin, le chiffre lève le doute. Roi et Reine
// restent à la couronne de l'Arcade (A9) ; le robot d'appoint du SDK est donc CHEVALIER 3.
const AI_RANKS=['','PAGE','ECUYER','CHEVALIER','COMTE','DUC']
// Tempérament : un style, jamais de la puissance (pétards, portée et vitesse de tout joueur) : agressivité, distance
// de chasse et goût du butin, bornés pour garder l'ordre des niveaux.
const AI_TEMPERS=['HARDI','PRUDENT','MALIN'],AI_TEMPER_AGGRO=[0.1,-0.1,0],AI_TEMPER_HUNT=[2,-2,0]
const AI_TEMPER_LOOT=[0,0,3],AI_AGGRO_MIN=0.1,AI_AGGRO_MAX=0.95,AI_HUNT_MIN=3
// Intention affichée au-dessus du robot, pour que la tablée comprenne le jeu en le regardant. fuir : une flamme à
// venir ; poser : casser, creuser ; prendre : objet ou but (sortie, fusée, bannière, convoi) ; viser : poser ou
// marcher contre un adversaire ou un monstre.
const AI_INTENTS=['','fuir','poser','prendre','viser']
// Votes (idées 27, 28, 30) : un cran de croix tous les 12 pas, validation après 1 s : la tablée voit le robot choisir.
const AI_VOTE_GAP=12,AI_VOTE_WAIT=FPS
// ESCORTE et CORTEGE ROYAL (idée 31) : distance au convoi (cases) où le robot le fait avancer, sous celles du module
// aventure (2,5 et 1,2) : mal centré (AI_CENTER_EPS), il reste à portée.
const AI_CONVOY_NEAR={ escort: 2,cortege: 1 }

// Niveau 1 à 5 d'un robot, 0 pour un humain (PROTOCOL §17.4).
// NOTE 2026-12 (idée 53a) : le noyau ne dit pas quel robot est d'appoint ; un neuf arrive au niveau 3 à côté d'un
// ancien réglé par le chef. En versus avec un humain, tous prennent le niveau du premier robot ; robots seuls (bancs)
// et coop : chacun le sien. NOTE 2026-12 (53b) : un remplaçant à chaud (SDK v1.10) reprend s.pl du partant, s.ai neuve.
function aiLevel(a,id) {
	const p=a.players[id]
	if (!p || !p.bot) return 0
	let src=p
	if (!AI_COOP_VARIANTS.includes(a.variant) && a.players.some((q)=>!q.bot)) {
		for (let k=0; k < a.players.length; k++) if (a.players[k].bot) { src=a.players[k]; break }
	}
	return a.clamp(mRound(src.level || 3),1,BOT_LEVELS)
}

// Fiche d'un robot : le socle crée { plan, i, sims, best, think, wait, prev }, le module ajoute le reste.
function aiSlot(s,a,id) {
	for (let k=s.ai.length; k <= id && k < a.players.length; k++) s.ai.push(gameAiSlot())
	const slot=s.ai[id]
	if (slot.seed === undefined) {
		const seed=1 + mFloor(a.rand() * 2147483645)
		// NOTE 2026-12 (idée 54) : tempérament tiré de la graine du robot, sans décaler le hasard du jeu.
		Object.assign(slot,{ seed: seed,turn: -1,seqs: [],vis: [],sum: [],idle: 0,next: 0,dir: -1,tc: -1,tr: -1,
			bomb: false,push: false,temper: seed % AI_TEMPERS.length,intent: '' })
	}
	return slot
}

// ----- Camps, règle de manche et objets du lot 2 : un seul accesseur par champ d'un autre module -----
// Camp d'une place (SDK v1.10), -1 chacun pour soi.
function aiSideOf(a,id) {
	return typeof a.side === 'function' ? a.side(id) : -1
}

// Coéquipier en camps : jamais visé, sa vie perdue compte comme la sienne (feu ami toujours actif).
function aiMate(a,id,k) {
	const sd=aiSideOf(a,id)
	return k !== id && sd >= 0 && aiSideOf(a,k) === sd
}

// Ni coéquipier en camps, ni allié de la coop.
function aiFoe(s,a,id,k) {
	return k !== id && !rulCoop(s) && !aiMate(a,id,k)
}

// Règle de manche d'Arcade (idée 14, s.arc.regle) : 'classique', 'feu' (Feu nourri) ou 'banniere'.
function aiRule(s) {
	return s.v === 'arcade' && s.arc && REGLES.includes(s.arc.regle) ? s.arc.regle : REGLES[0]
}

// Revanche éclair (idée 24) : manche décisive sur petite cour, où attendre ne sert à rien.
function aiRevenge(s) {
	return s.v === 'arcade' && !!s.arc && !!s.arc.revanche
}

// Bannière de la manche (idée 17, s.banner) : { i, by } (case, porteur ou -1) ou null.
function aiBanner(s) {
	const B=aiRule(s) === 'banniere' ? s.banner : null
	if (!B || !terIn(s,B.c,B.r)) return null
	return { i: terIdx(s,B.c,B.r),by: typeof B.by === 'number' ? B.by : -1 }
}

// Place figée par a.hitstop (SDK v1.10) ; sans a.frozen (aperçus d'une copie figée), rien ne gèle.
function aiFrozen(a,id) {
	return typeof a.frozen === 'function' && a.frozen(id)
}

// Mèche comptée pour le prochain pétard (en pas) : sous une Mèche folle (idée 51, p.wild), la plus courte que la
// règle peut tirer, jamais celle tirée, qu'aucun joueur ne sait.
function aiFuse(p) {
	return p.wild > 0 ? mMin(p.fuse,mRound(RUL_FOLLE_RT[0] * FPS)) : p.fuse
}

// ----- Robots lisibles (idée 54) : lus par le dessin, ne modifient rien -----
// « CHEVALIER 3 » pour un robot, '' pour un humain.
function aiRankName(a,id) {
	const lvl=aiLevel(a,id)
	return lvl > 0 ? AI_RANKS[lvl] + ' ' + lvl : ''
}

// Indice dans AI_TEMPERS, -1 pour un humain ou avant la première réflexion.
function aiTemper(s,id) {
	const slot=s.ai && s.ai[id]
	return slot && typeof slot.temper === 'number' ? slot.temper : -1
}

// Intention du moment, '' sans robot ; a non lu (signature du dessin).
function aiIntent(s,a,id) {
	const slot=s.ai && s.ai[id]
	return slot && AI_INTENTS.indexOf(slot.intent) > 0 ? slot.intent : ''
}

// Agressivité, distance de chasse et goût du butin, bornés, selon le tempérament (MALIN par défaut).
function aiT(slot) {
	return slot.temper >= 0 ? slot.temper : 2
}

function aiAggro(slot,lvl) {
	return mMax(AI_AGGRO_MIN,mMin(AI_AGGRO_MAX,AI_AGGRESSION[lvl] + AI_TEMPER_AGGRO[aiT(slot)]))
}

function aiHunt(slot,lvl) {
	return mMax(AI_HUNT_MIN,AI_HUNT_CELLS[lvl] + AI_TEMPER_HUNT[aiT(slot)])
}

function aiLootReach(slot,lvl) {
	return AI_HUNT_CELLS[lvl] + AI_TEMPER_LOOT[aiT(slot)]
}

// Générateur de la recherche (Park-Miller) dans la fiche : les tirages simulés ne décalent pas le hasard du jeu, la
// partie reste rejouable (A3).
function aiRand(slot) {
	slot.seed=(slot.seed * 48271) % 2147483647
	return slot.seed / 2147483647
}

function aiRandInt(slot,n) {
	return mMin(n - 1,mFloor(aiRand(slot) * n))
}

// ----- Plateau : simulation d'un futur (copie compacte, IA-006) -----
// it[i] = -1 : caisse ouverte en simulation, butin à son espérance (AI_LOOT_EV).
function aiSimCopy(s,a) {
	const P=[]
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id]
		P.push({ c: p.c,r: p.r,al: p.alive && !p.ghost,lv: p.lives,cap: p.cap,st: p.stock,rg: p.range,
			mv: p.moves,ml: p.movesLeft,fu: p.fuse,ev: 0,wf: p.wild > 0 ? RUL_FOLLE_TURNS[0] : 0 })
	}
	const B=[]
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		B.push({ c: b.c,r: b.r,o: b.owner,rg: b.range,f: b.lit >= 0 ? 0 : b.fuse,pc: b.pierce })
	}
	let crates=0
	for (let i=0; i < s.grid.length; i++) if (s.grid[i] === CELL_CRATE) crates++
	return { g: s.grid.slice(),it: s.items.slice(),b: B,P: P,n: s.n,dl: s.deadline,ws: aiWarned(s),wk: 0,
		crates: crates,last: s.lastCrate,broke: 0,ops: 0,fair: rulBalanced(a) }
}

function aiSimBombAt(m,c,r) {
	for (let k=0; k < m.b.length; k++) if (m.b[k].c === c && m.b[k].r === r) return k
	return -1
}

// Case libre pour un pétardier simulé (terFree sur la copie).
function aiSimFree(s,m,c,r) {
	if (!terIn(s,c,r) || m.g[terIdx(s,c,r)] !== CELL_FLOOR || aiSimBombAt(m,c,r) >= 0) return false
	for (let k=0; k < m.P.length; k++) if (m.P[k].al && m.P[k].c === c && m.P[k].r === r) return false
	return true
}

// Souffle exact (rulBlast sur la copie, IA-058, IA-060), ajouté à `out`.
function aiSimBlast(s,m,b,out) {
	out.push(terIdx(s,b.c,b.r))
	aiSimRays(s,m,b,b.c,b.r,(i)=>{ out.push(i) })
	m.ops+=1 + 4 * b.rg
}

// Croix de b soufflant de (bc, br), centre exclu : fn(i) par case prise ; vrai si fn l'a été.
function aiSimRays(s,m,b,bc,br,fn) {
	let any=false
	for (let d=0; d < DIRS.length; d++) {
		for (let k=1; k <= b.rg; k++) {
			const c=bc + DIRS[d][0] * k,r=br + DIRS[d][1] * k
			if (!terIn(s,c,r)) break
			const i=terIdx(s,c,r),cell=m.g[i]
			if (cell === CELL_PILLAR || cell === CELL_STONE) break
			if (fn(i)) any=true
			if (cell === CELL_CRATE && !b.pc) break
		}
	}
	return any
}

// Butin tiré comme rulDrawItem, au générateur de la recherche (niveau 1 seulement).
function aiSimDraw(slot) {
	const first=1 + aiRandInt(slot,DRAW_SIDES)
	if (first <= DRAW_GOOD) return first
	const second=1 + aiRandInt(slot,DRAW_SIDES)
	if (second <= DRAW_BAD_ROWS) return first === DRAW_GOOD + 1 ? IT_BOMB_DOWN + second - 1 : IT_LONG + second - 1
	if (second <= DRAW_REROLL_MAX) return 1 + aiRandInt(slot,DRAW_GOOD)
	return IT_NONE
}

// Ramassage simulé (rulApply au Plateau). NOTE 2026-11 : le MATLAB lisait l'état réel pour les objets 3, 8, 10 et 12
// (IA-033 à IA-035) ; tout se lit ici sur la copie. NOTE 2026-12 : en Équilibrés (m.fair), plafonds et bornes de
// mèche de rulApply, sans quoi une mèche rapide tombait à 0 pour l'IA ; la Pose assistée (RUL_ASSIST_RANGE) ne vaut
// qu'en temps réel. Écart voulu : la Mèche folle prend la première durée de RUL_FOLLE_TURNS (rulApply tourne avec s.n).
function aiSimPick(s,m,q) {
	const i=terIdx(s,q.c,q.r),it=m.it[i]
	if (it === IT_NONE) return
	m.it[i]=IT_NONE
	const fair=m.fair
	if (it < 0) q.ev+=AI_LOOT_EV
	else if (it === IT_BOMB) { if (!fair || q.cap < RUL_CAP_BOMBS) { q.cap+=1; q.st+=1 } }
	else if (it === IT_RANGE) q.rg=fair ? mMin(RUL_CAP_RANGE,q.rg + 1) : q.rg + 1
	else if (it === IT_MOVE) { if (!fair || q.mv < RUL_CAP_MOVES) { q.mv+=1; q.ml+=1 } }
	else if (it === IT_SHORT) q.fu=mMax(fair ? mMin(q.fu,RUL_FUSE_MIN_TURNS) : 0,q.fu - 1)
	else if (it === IT_LIFE) q.lv=fair ? mMin(MAX_LIVES_RT,q.lv + 1) : q.lv + 1
	else if (it === IT_BOMB_DOWN) { if (q.cap > 1) { q.cap-=1; q.st-=1 } }
	else if (it === IT_RANGE_DOWN) q.rg=mMax(1,q.rg - 1)
	else if (it === IT_MOVE_DOWN) { if (q.mv > 1) { q.mv-=1; q.ml=mMax(0,q.ml - 1) } }
	else if (it === IT_LONG) q.fu=fair ? mMin(mMax(q.fu,RUL_FUSE_MAX_TURNS),q.fu + 1) : q.fu + 1
	// NOTE 2026-12 (idée 51) : la Mèche folle remplace « -1 VIE » ; imprévisible, elle pèse comme une mèche lente.
	else if (it === IT_LIFE_DOWN) { q.ev-=AI_W_FUSE; q.wf=RUL_FOLLE_TURNS[0] }
	// En Équilibrés, un seul sort par manche (rulSpendSort) : ses copies d'orbite ne comptent plus. NOTE 2026-12 (idée
	// 51) : en versus, le Décret royal frappe les adversaires (rulDecree) sans avancer les pierres ; compté comme un
	// butin moyen, faute de simuler ses chutes.
	else if (it === IT_DEATH && !(fair && m.sort)) {
		if (!rulCoop(s)) { q.ev+=AI_LOOT_EV; m.sort=true } else if (m.dl > m.n) { m.dl=mMax(m.n,m.dl - DEATH_TURNS); m.sort=true }
	}
}

// Pas simulé de q, glissade et passage compris (IA-039, IA-040), ramassage à chaque case. Les dalles ne lâchent rien
// en simulation (NOTE 2026-11 : le MATLAB testait la dalle réelle, IA-042, à chaque pas ou jamais).
function aiSimStep(s,m,q,d) {
	aiSimLand(s,m,q.c,q.r,d,q)
	m.ops+=2
}

// Fin d'un tour simulé (DESIGN §5) : vagues des pétards à 0, chaînes et barres comprises (IA-055 à IA-068), mèches -1
// (IA-070), pierre à l'échéance (IA-071). `bars` : cases de l'anneau (rulBarCells).
function aiSimEndTurn(s,m,slot,lvl,bars) {
	for (let wave=0; wave < WAVE_GUARD; wave++) {
		const going=[],staying=[]
		for (let k=0; k < m.b.length; k++) (m.b[k].f <= 0 ? going : staying).push(m.b[k])
		if (going.length === 0) break
		m.b=staying
		const cells=[]
		for (let k=0; k < going.length; k++) {
			const b=going[k]
			if (b.o >= 0 && m.P[b.o]) m.P[b.o].st+=1
			cells.length=0
			aiSimBlast(s,m,b,cells)
			if (aiRing(s,cells)) for (let j=0; j < bars.length; j++) cells.push(bars[j])
			// Un pétard compte une fois par case, deux pétards font deux coups (IA-067).
			aiSimMark(m,cells,k)
		}
		aiSimApply(s,m,slot,lvl)
	}
	for (let k=0; k < m.b.length; k++) m.b[k].f=mMax(0,m.b[k].f - 1)
	if (m.n >= m.dl) aiSimStone(s,m)
	aiSimBeltTurn(s,m)
	m.n+=1
}

// Souffle sur une barre : tout l'anneau s'embrase.
function aiRing(s,cells) {
	return cells.some((i)=>s.floor[i] === FLOOR_BAR)
}

// m.hit[i] : pétards distincts touchant la case dans la vague en cours.
function aiSimMark(m,cells,k) {
	if (!m.hit || m.hit.length !== m.g.length) { m.hit=new Array(m.g.length).fill(0); m.stamp=new Array(m.g.length).fill(-1) }
	for (let j=0; j < cells.length; j++) {
		const i=cells[j]
		if (m.stamp[i] === k) continue
		m.stamp[i]=k
		m.hit[i]+=1
	}
}

// Effets d'une vague sur la copie : caisses ouvertes (butin espéré, tiré au niveau 1), objets brûlés, vies, pétards
// touchés partant à la vague suivante (IA-066 à IA-068).
function aiSimApply(s,m,slot,lvl) {
	for (let i=0; i < m.g.length; i++) {
		const h=m.hit[i]
		if (h === 0) continue
		m.hit[i]=0
		m.stamp[i]=-1
		if (m.g[i] === CELL_CRATE) {
			m.g[i]=CELL_FLOOR
			m.it[i]=lvl === 1 ? aiSimDraw(slot) : -1
			m.broke+=1
			m.crates-=1
		} else if (m.it[i] !== IT_NONE) m.it[i]=IT_NONE
		const c=i % s.cols,r=(i - c) / s.cols
		for (let id=0; id < m.P.length; id++) {
			const q=m.P[id]
			if (!q.al || q.far || q.c !== c || q.r !== r) continue
			q.lv-=h
			if (q.lv <= 0) { q.lv=0; q.al=false }
		}
		const bi=aiSimBombAt(m,c,r)
		if (bi >= 0) m.b[bi].f=0
	}
	// Plus de caisse : l'échéance des pierres se rapproche une fois (rulCratesGone).
	if (m.crates === 0 && !m.last) {
		m.last=true
		m.dl=mMin(m.dl,m.n + 1 + STONE_LAST_CRATE)
	}
	m.ops+=m.g.length
}

// Pierre simulée (rulStone sur la copie). NOTE 2026-11 : dans l'ordre du socle, sur les seules cases ombrées à l'écran
// (m.ws) ; au-delà, la simulation n'en sait pas plus qu'un joueur (A1, A2).
function aiSimStone(s,m) {
	for (; m.wk < m.ws.length; m.wk++) {
		const i=m.ws[m.wk].i
		if (m.g[i] === CELL_PILLAR || m.g[i] === CELL_STONE) continue
		m.wk+=1
		const c=i % s.cols,r=(i - c) / s.cols
		for (let id=0; id < m.P.length; id++) {
			const q=m.P[id]
			if (q.al && q.c === c && q.r === r) { q.lv=0; q.al=false }
		}
		const bi=aiSimBombAt(m,c,r)
		if (bi >= 0) m.b.splice(bi,1)
		if (m.g[i] === CELL_CRATE) m.crates-=1
		m.it[i]=IT_NONE
		m.g[i]=CELL_STONE
		return
	}
}

// Case où le pétard b explose dans t fins de tour : le tapis le porte au tour de table (m.bt, puis toutes les
// aiSimAlive fins de tour), comme aiSimBeltTurn. NOTE 2026-11 : lu depuis la case actuelle, le 4 ne battait plus le 3
// au Plateau avec tapis (50 % des parties, 62,5 % ainsi).
function aiSimBeltAt(s,m,b,t) {
	let i=terIdx(s,b.c,b.r)
	if (!m.bo || m.bo.length === 0 || !(m.bt >= 1)) return i
	const moves=t >= m.bt ? 1 + mFloor((t - m.bt) / mMax(1,aiSimAlive(m))) : 0
	for (let k=0; k < moves; k++) {
		const j=rulBeltNext(s,i)
		if (j < 0 || m.g[j] !== CELL_FLOOR || m.bm[j] > 0) break
		i=j
	}
	return i
}

// Carte de danger exacte : out[i] = rang de la fin de tour où une flamme atteint la case (1 : celle en cours), ou
// AI_NEVER. NOTE 2026-11 : le MATLAB ignorait obstacles, chaînes, barres (IA-019, IA-020, IA-062).
function aiSimDanger(s,m,bars,out) {
	for (let i=0; i < out.length; i++) out[i]=AI_NEVER
	const B=m.b
	if (B.length === 0) return out
	// Pétard de chaque case (indice + 1) et mèche effective, sans recherche (carte refaite à chaque tour simulé). Du plus
	// tôt au plus tard ; un pétard touché prend l'instant du souffle.
	if (!m.bm) m.bm=new Array(m.g.length).fill(0)
	const eff=[]
	for (let k=0; k < B.length; k++) { m.bm[terIdx(s,B[k].c,B[k].r)]=k + 1; eff.push(B[k].f) }
	const done=new Array(B.length).fill(false)
	for (let round=0; round < B.length; round++) {
		let k=-1
		for (let j=0; j < B.length; j++) if (!done[j] && (k < 0 || eff[j] < eff[k])) k=j
		done[k]=true
		const t=eff[k],b=B[k],at=aiSimBeltAt(s,m,b,t),bc=at % s.cols
		let ring=aiDangerCell(s,m,out,eff,at,t)
		if (aiSimRays(s,m,b,bc,(at - bc) / s.cols,(i)=>aiDangerCell(s,m,out,eff,i,t))) ring=true
		if (ring) for (let j=0; j < bars.length; j++) aiDangerCell(s,m,out,eff,bars[j],t)
		m.ops+=2 + 2 * b.rg + B.length
	}
	for (let k=0; k < B.length; k++) m.bm[terIdx(s,B[k].c,B[k].r)]=0
	return out
}

// Case touchée à la fin de tour t (rang t + 1), son pétard part au plus tard avec elle ; vrai sur une barre.
function aiDangerCell(s,m,out,eff,i,t) {
	if (out[i] > t + 1) out[i]=t + 1
	const k=m.bm[i] - 1
	if (k >= 0 && eff[k] > t) eff[k]=t
	return s.floor[i] === FLOOR_BAR
}

// Filtre naïf d'origine (IA-019 à IA-021, IA-114), gardé au niveau 1, qui reste battable : case dans la croix
// (obstacles ignorés) d'un pétard de mèche plus courte que le nombre de pétardiers en jeu.
function aiNaiveThreat(m,c,r,alive) {
	for (let k=0; k < m.b.length; k++) {
		const b=m.b[k]
		if (b.f >= alive) continue
		if ((b.c === c && mAbs(b.r - r) <= b.rg) || (b.r === r && mAbs(b.c - c) <= b.rg)) return true
	}
	return false
}

function aiSimAlive(m) {
	let n=0
	for (let k=0; k < m.P.length; k++) if (m.P[k].al) n++
	return n
}

// Arrivée d'un pas depuis (c, r), -1 si la première case est prise ; q (parti de là, aiSimStep) y avance en
// ramassant. NOTE 2026-11 : la fuite comptait une case sur la glace, droit dans une croix.
function aiSimLand(s,m,c,r,d,q) {
	let cc=c,rr=r
	for (let k=0; k < s.cols + s.rows; k++) {
		const nc=cc + DIRS[d][0],nr=rr + DIRS[d][1]
		if (!aiSimFree(s,m,nc,nr)) break
		cc=nc
		rr=nr
		if (q) { q.c=cc; q.r=rr; aiSimPick(s,m,q) }
		if (s.floor[terIdx(s,cc,rr)] === FLOOR_PASSAGE) {
			const o=terPortalExit(s,cc,rr)
			if (!(o >= 0 && aiSimFree(s,m,o % s.cols,(o - (o % s.cols)) / s.cols))) break
			if (q) { q.c=o % s.cols; q.r=(o - q.c) / s.cols; aiSimPick(s,m,q) }
			return o
		}
		if (!terIce(s,cc,rr)) break
	}
	return cc === c && rr === r ? -1 : terIdx(s,cc,rr)
}

// Chemin le plus court (`limit` pas au plus) vers une case sans danger avant le prochain tour de q : directions, vide
// si q y est, null sans issue.
function aiSimFleePath(s,m,q,danger,alive,limit) {
	const start=terIdx(s,q.c,q.r)
	if (danger[start] > alive) return []
	const total=s.cols * s.rows
	// Tampons dans la copie : un tirage fait plusieurs parcours sans rien allouer.
	if (!m.bq) { m.bf=new Array(total); m.bd=new Array(total); m.bh=new Array(total); m.bq=[] }
	const from=m.bf,dirOf=m.bd,depth=m.bh
	for (let i=0; i < total; i++) depth[i]=-1
	const queue=m.bq
	queue.length=0
	queue.push(start)
	depth[start]=0
	for (let head=0; head < queue.length && head < total; head++) {
		const i=queue[head],c=i % s.cols,r=(i - c) / s.cols
		if (depth[i] >= limit) continue
		for (let d=0; d < DIRS.length; d++) {
			const j=aiSimLand(s,m,c,r,d)
			if (j < 0 || depth[j] >= 0) continue
			depth[j]=depth[i] + 1
			from[j]=i
			dirOf[j]=d
			if (danger[j] > alive) {
				const path=[]
				let k=j
				for (let guard=0; guard < total && k !== start; guard++) {
					path.unshift(dirOf[k])
					k=from[k]
				}
				m.ops+=head * 4
				return path
			}
			queue.push(j)
		}
	}
	m.ops+=queue.length * 4
	return null
}

function aiSimDangerHere(s,m,q,bars) {
	if (!m.dg) m.dg=new Array(m.g.length)
	return aiSimDanger(s,m,bars,m.dg)[terIdx(s,q.c,q.r)]
}

// Pose simulée sous q (IA-045, IA-046).
function aiSimPlace(s,m,q,id) {
	if (q.st < 1 || aiSimBombAt(m,q.c,q.r) >= 0 || m.b.length >= MAX_BOMBS) return false
	// Mèche folle (idée 51) : le prochain pétard seul, au plus court tirage de la règle.
	m.b.push({ c: q.c,r: q.r,o: id,rg: q.rg,f: q.wf > 0 ? q.wf : q.fu,pc: s.terrain.pierce })
	q.wf=0
	q.st-=1
	return true
}

// Tour tiré parmi les coups LÉGAUX (NOTE 2026-11 : le MATLAB tirait 6 boutons, IA-013 à IA-015). Finir menacé est
// retiré : jeté au niveau 1 (IA-017, IA-025), danger exact au 2, fuite dès le 3. `seq` : premier tour (IA-028).
function aiSimRandomTurn(s,m,slot,id,lvl,first,seq,bars) {
	const q=m.P[id]
	if (!first) q.ml=q.mv
	const alive=aiSimAlive(m),opts=[]
	for (let k=0; k < AI_SEQ_MAX; k++) {
		opts.length=0
		if (q.ml > 0) for (let d=0; d < DIRS.length; d++) if (aiSimFree(s,m,q.c + DIRS[d][0],q.r + DIRS[d][1])) opts.push(d)
		if (q.st >= 1 && aiSimBombAt(m,q.c,q.r) < 0) opts.push(AI_ACT_BOMB)
		opts.push(AI_ACT_END)
		let act=opts[aiRandInt(slot,opts.length)]
		const tries=lvl === 1 ? 1 : 2
		for (let t=0; t < tries && act === AI_ACT_END && opts.length > 1; t++) {
			const bad=lvl === 1 ? aiNaiveThreat(m,q.c,q.r,alive) : aiSimDangerHere(s,m,q,bars) <= alive
			if (!bad) break
			// NOTE 2026-11 : sans fuite, le 2 tirait au hasard comme le 1 et ne le battait pas (50,5 % sur 200 parties au
			// Plateau) ; avec elle, 64,0 %, et le 3 bat encore le 2 (66,7 %).
			if (lvl >= 2) {
				const path=aiSimFleePath(s,m,q,m.dg,alive,q.ml)
				if (path && path.length > 0) { act=path[0]; break }
			}
			act=opts[aiRandInt(slot,opts.length)]
		}
		if (act === AI_ACT_END && lvl === 1 && first && aiNaiveThreat(m,q.c,q.r,alive)) return false
		if (act === AI_ACT_END) break
		if (act === AI_ACT_BOMB) aiSimPlace(s,m,q,id)
		else { aiSimStep(s,m,q,act); q.ml-=1 }
		if (seq) seq.push(act)
	}
	if (seq) seq.push(AI_ACT_END)
	return true
}

// Tour d'un adversaire simulé, ou suivant du robot. Niveau 1 : au hasard (IA-009). Au-dessus, prudent : fuir si menacé,
// sinon poser contre une caisse ou la cible avec une issue, puis quelques pas hors des croix.
function aiSimPolicyTurn(s,m,slot,id,lvl,bars,target) {
	const q=m.P[id]
	if (lvl === 1) return aiSimRandomTurn(s,m,slot,id,lvl,false,null,bars)
	q.ml=q.mv
	const alive=aiSimAlive(m)
	if (aiSimDangerHere(s,m,q,bars) <= alive) {
		const path=aiSimFleePath(s,m,q,m.dg,alive,q.ml)
		if (path) for (let k=0; k < path.length; k++) { aiSimStep(s,m,q,path[k]); q.ml-=1 }
		return true
	}
	const t=target >= 0 && target !== id ? m.P[target] : null
	let wants=false
	for (let d=0; d < DIRS.length && !wants; d++) {
		const c=q.c + DIRS[d][0],r=q.r + DIRS[d][1]
		if (terIn(s,c,r) && m.g[terIdx(s,c,r)] === CELL_CRATE) wants=true
	}
	if (t && t.al && ((t.c === q.c && mAbs(t.r - q.r) <= q.rg) || (t.r === q.r && mAbs(t.c - q.c) <= q.rg))) wants=true
	if (wants && aiRand(slot) < AI_PLACE_CHANCE && aiSimPlace(s,m,q,id)) {
		aiSimDangerHere(s,m,q,bars)
		const path=aiSimFleePath(s,m,q,m.dg,alive,q.ml)
		if (!path) { m.b.pop(); q.st+=1 }
		else for (let k=0; k < path.length; k++) { aiSimStep(s,m,q,path[k]); q.ml-=1 }
		if (path) return true
	}
	const steps=aiRandInt(slot,q.ml + 1),opts=[]
	for (let k=0; k < steps; k++) {
		opts.length=0
		for (let d=0; d < DIRS.length; d++) {
			const j=aiSimLand(s,m,q.c,q.r,d)
			if (j >= 0 && m.dg[j] > alive) opts.push(d)
		}
		if (opts.length === 0) break
		aiSimStep(s,m,q,opts[aiRandInt(slot,opts.length)])
		q.ml-=1
	}
	return true
}

// Un tirage : premier tour du robot au hasard, puis les suivants jusqu'à mèche + 1 (IA-009, IA-047). Rend la note, ou
// null (séquence jetée) ; dès le niveau 4, les adversaires simulés visent le robot.
function aiSimulate(s,a,slot,id,lvl,bars,seq) {
	const m=aiSimCopy(s,a)
	aiSimBeltInit(s,a,slot,m)
	const me=m.P[id]
	for (let k=0; k < m.P.length; k++) m.P[k].far=k !== id && !aiSimNear(m.P[k],me)
	const horizon=a.clamp(s.pl[id].fuse + 1,1,START_FUSE_TURNS + 4),target=lvl >= 4 ? id : -1
	let j=id
	for (let ts=0; ts < horizon; ts++) {
		if (ts === 0) {
			if (!aiSimRandomTurn(s,m,slot,id,lvl,true,seq,bars)) return null
			// Ouverture (IA-077) : pas deux poses en un tour pendant les deux premiers tours de table.
			let poses=0
			for (let k=0; k < seq.length; k++) if (seq[k] === AI_ACT_BOMB) poses++
			if (poses >= 2 && s.n <= a.players.length * AI_OPENING_BOMB_ROUNDS) return null
		} else if (m.P[j].al && !m.P[j].far) aiSimPolicyTurn(s,m,slot,j,lvl,bars,aiFoe(s,a,id,j) ? target : -1)
		aiSimEndTurn(s,m,slot,lvl,bars)
		if (!me.al) break
		for (let k=1; k <= m.P.length; k++) {
			// NOTE 2026-12 (camps) : ordre du noyau, qui alterne les camps (A1, B1, A2, B2), et non des id (MATLAB, IA-107).
			const nj=plaNextOf(a,j,k)
			if (m.P[nj].al) { j=nj; break }
		}
	}
	slot.ops+=m.ops
	return aiScore(s,a,m,id,lvl,bars)
}

// Adversaire hors d'atteinte (« far ») : ni pas ni coup, que ses ennuis ne passent pas pour l'oeuvre du robot ; ses
// pétards partent. Gain de temps.
function aiSimNear(q,me) {
	return mAbs(q.c - me.c) + mAbs(q.r - me.r) <= q.mv + me.ml + me.rg + 2
}

// ----- Sens du tour et tapis roulants (avenant A19, A22), lus comme un joueur les voit -----
const AI_DELIVER_LEVEL=4

// Sens du tapis en i (indice de DIRS), -1 hors tapis.
function aiBeltD(s,i) {
	const v=s.belt ? s.belt[i] : 0
	return v >= 1 && v <= 4 ? BELT_TO_DIR[v] : -1
}

// Un pas qui remonte un tapis est lent (A19) : le parcours l'exclut, sinon la fuite arriverait en retard.
function aiBeltAgainst(s,j,d) {
	const b=aiBeltD(s,j)
	return b >= 0 && b === (d ^ 1)
}

// Course d'un objet immobile posé en i, i compris, n avances au plus, jusqu'au bout du segment ou à un obstacle ;
// joueurs (mobiles) ignorés, prévision prudente.
function aiBeltPath(s,i,n) {
	const out=[i]
	for (let k=0; k < n && k < s.cols + s.rows; k++) {
		const j=rulBeltNext(s,out[out.length - 1])
		if (j < 0 || s.grid[j] !== CELL_FLOOR || rulBombAt(s,j % s.cols,(j - (j % s.cols)) / s.cols) >= 0) break
		out.push(j)
	}
	return out
}

// Temps réel : souffles, ajoutés à cells, d'un pétard porté par un tapis à chaque case de sa course avant sa mèche (un
// joueur peut l'arrêter en route). Rend la dernière.
function aiBeltBlasts(s,b,fuse,cells) {
	// Battement de rulBeltBeat, avant la mèche dans le même pas : floor(mèche / battement) ratait une avance selon la
	// phase de s.n (870 cas sur 1 800).
	const path=aiBeltPath(s,terIdx(s,b.c,b.r),mFloor((s.n % BELT_BEAT + fuse) / BELT_BEAT))
	for (let k=1; k < path.length; k++) cells.push.apply(cells,aiBlastAt(s,path[k],b.range))
	return path[path.length - 1]
}

// Case de tapis : abri si toute la course qui en part l'est, pour ne pas finir en bout de tapis face au souffle.
function aiBeltRest(s,D,i) {
	if (aiBeltD(s,i) < 0) return true
	const path=aiBeltPath(s,i,s.cols + s.rows)
	for (let k=1; k < path.length; k++) if (D.start[path[k]] !== AI_NEVER) return false
	return true
}

// LIVRAISON (A10), niveaux 4 et 5 : un pétard posé en i prendrait une cible au bout de sa course.
function aiBeltDeliver(s,id,i,targets) {
	const p=s.pl[id]
	if (aiBeltD(s,i) < 0) return false
	const c=i % s.cols,e=aiBeltBlasts(s,{ c: c,r: (i - c) / s.cols,range: p.range },p.fuse,[])
	return e !== i && aiRtCross(s,id,e).some((j)=>targets.indexOf(j) >= 0)
}

// Plateau : cases de tapis du bout de chaque segment vers son début (une file avance d'un bloc), rangées dans la fiche
// une fois par tour (la pose n'y change rien). m.bt : fins de tour avant l'avance (pastilles).
function aiSimBeltInit(s,a,slot,m) {
	if (slot.boT !== a.turn.number) {
		const left=[]
		slot.bo=[]
		for (let i=0; s.belt && i < s.belt.length; i++) {
			if (aiBeltD(s,i) < 0) continue
			let k=0
			for (let j=rulBeltNext(s,i); j >= 0 && k < s.cols + s.rows; j=rulBeltNext(s,j)) k++
			left[i]=k
			slot.bo.push(i)
		}
		slot.bo.sort((x,y)=>left[x] - left[y])
		slot.boT=a.turn.number
	}
	m.bo=slot.bo
	m.bt=typeof s.plaBeltIn === 'number' ? s.plaBeltIn : aiSimAlive(m)
}

// Au tour de table, pétards, pétardiers et butin passent à la case suivante du segment si elle est libre : le robot
// voit où lui et un pétard seront portés, et la LIVRAISON entre dans la note comme tout coup qui prend une vie.
function aiSimBeltTurn(s,m) {
	if (!m.bo || m.bo.length === 0 || --m.bt > 0) return
	m.bt=mMax(1,aiSimAlive(m))
	for (let k=0; k < m.bo.length; k++) {
		const i=m.bo[k],j=rulBeltNext(s,i)
		if (j < 0) continue
		const jc=j % s.cols,jr=(j - jc) / s.cols,ic=i % s.cols,ir=(i - ic) / s.cols
		// Ordre de rulBeltStep : pétard (case libre, sans objet), pétardier si elle l'est encore, butin.
		const bi=aiSimBombAt(m,ic,ir)
		if (bi >= 0 && aiSimFree(s,m,jc,jr) && m.it[j] === IT_NONE) { m.b[bi].c=jc; m.b[bi].r=jr }
		for (let id=0; id < m.P.length; id++) {
			const q=m.P[id]
			if (q.al && q.c === ic && q.r === ir && aiSimFree(s,m,jc,jr)) { q.c=jc; q.r=jr; aiSimPick(s,m,q) }
		}
		if (m.it[i] !== IT_NONE && m.it[j] === IT_NONE && aiSimFree(s,m,jc,jr)) { m.it[j]=m.it[i]; m.it[i]=IT_NONE }
	}
	m.ops+=m.bo.length
}

// Note d'un futur (IA-082 à IA-091), poids du MATLAB, plus le butin espéré et, dès le niveau 3, la place.
function aiScore(s,a,m,id,lvl,bars) {
	const p=s.pl[id],me=m.P[id]
	let note=0
	if (s.crates0 > 0) {
		const coef=s.n <= a.players.length * AI_OPENING_ROUNDS ? AI_W_OPENING : 0
		note+=m.broke * (AI_W_CRATE + (mMax(0,m.crates) / s.crates0) * (AI_W_CRATE_LEFT + coef))
	}
	note+=AI_W_STAT * ((me.cap + me.rg + me.mv) - (p.cap + p.range + p.moves))
	note+=AI_W_FUSE * (p.fuse - me.fu)
	let foes=0
	// NOTE 2026-12 (camps, Q2) : une vie de coéquipier perdue (feu ami) pèse comme la sienne, jamais en gain.
	for (let k=0; k < m.P.length; k++) {
		if (k === id || !s.pl[k].alive || s.pl[k].ghost) continue
		foes+=(aiMate(a,id,k) ? -1 : 1) * (s.pl[k].lives - m.P[k].lv)
	}
	note+=AI_W_LIFE * foes
	note-=AI_W_LIFE * (p.lives - me.lv)
	if (!me.al) return note - AI_W_DEATH
	note+=me.ev
	if (lvl >= 3) {
		const alive=aiSimAlive(m),danger=aiSimDanger(s,m,bars,m.dg || new Array(m.g.length))
		note+=AI_W_ROOM * aiSimRoom(s,m,me,danger,alive)
		// NOTE 2026-11 : le 5 coupe aussi les issues des adversaires (DESIGN §10) ; doubler ses tirages ne donnait rien
		// (le Monte-Carlo sature) et il ne battait pas le 4 (47,7 % sur 199 parties ; 61,3 % ainsi).
		if (lvl >= 5) {
			for (let k=0; k < m.P.length; k++) {
				const f=m.P[k]
				if (aiFoe(s,a,id,k) && f.al && !f.far) note-=AI_W_ROOM * aiSimRoom(s,m,f,danger,alive)
			}
		}
	}
	return note
}

// Cases sûres parmi celle de q et ses voisines libres, AI_ROOM_MAX au plus.
function aiSimRoom(s,m,q,danger,alive) {
	let n=danger[terIdx(s,q.c,q.r)] > alive ? 1 : 0
	for (let d=0; d < DIRS.length; d++) {
		const c=q.c + DIRS[d][0],r=q.r + DIRS[d][1]
		if (aiSimFree(s,m,c,r) && danger[terIdx(s,c,r)] > alive) n++
	}
	return mMin(n,AI_ROOM_MAX)
}

// Table des séquences (IA-078) : même séquence, une visite de plus ; pleine, la nouvelle est perdue (IA-080), les
// connues s'affinent encore.
function aiRecord(slot,seq,note) {
	const key=seq.join(''),k=slot.seqs.indexOf(key)
	if (k >= 0) { slot.vis[k]+=1; slot.sum[k]+=note; return }
	if (slot.seqs.length >= AI_TABLE_MAX) return
	slot.seqs.push(key)
	slot.vis.push(1)
	slot.sum.push(note)
}

// Séquence gagnante, indice ou -1 : meilleure moyenne (IA-096). Niveau 1, fidèle : dernière des ex aequo, sans seuil
// (IA-097, IA-098) ; au-dessus, AI_MIN_VISITS visites (ou le maximum atteint), la plus visitée départage.
function aiChoose(slot,lvl) {
	let most=0
	for (let k=0; k < slot.vis.length; k++) most=mMax(most,slot.vis[k])
	const need=lvl === 1 ? 1 : mMin(AI_MIN_VISITS,most)
	let best=-1,bestMean=-AI_NEVER
	for (let k=0; k < slot.seqs.length; k++) {
		if (slot.vis[k] < need) continue
		const mean=slot.sum[k] / slot.vis[k]
		const better=lvl === 1 ? mean >= bestMean : mean > bestMean || (mean === bestMean && slot.vis[k] > slot.vis[best])
		if (better) { best=k; bestMean=mean }
	}
	return best
}

// Repli sans séquence retenue (IA-100). NOTE 2026-11 : le MATLAB marchait au hasard sur l'état périmé (IA-101) ; ici,
// fuite sur l'état réel si menacé, puis fin du tour.
function aiFallback(s,a,id,bars) {
	const m=aiSimCopy(s,a),q=m.P[id],plan=[]
	if (aiSimDangerHere(s,m,q,bars) <= aiSimAlive(m)) {
		const path=aiSimFleePath(s,m,q,m.dg,aiSimAlive(m),q.ml)
		if (path) for (let k=0; k < path.length && k < AI_SEQ_MAX; k++) plan.push(path[k])
	}
	plan.push(AI_ACT_END)
	return plan
}

// Réflexion du robot dont c'est le tour : quelques tirages par pas, sous un quota (1,5 s en tout) et un plafond
// d'opérations (I1) ; slot.think (0 < think ≤ 1) remplit la barre « IA n ».
function aiPlateauThink(s,a,id,lvl,bars) {
	const slot=aiSlot(s,a,id)
	const budget=slot.again ? mMax(AI_RETHINK_MIN_SIMS,mRound(AI_SIMS[lvl] / AI_RETHINK_SIMS_DIV)) : AI_SIMS[lvl]
	const steps=slot.again ? mRound(AI_THINK_STEPS / AI_RETHINK_STEPS_DIV) : AI_THINK_STEPS
	const quota=mCeil(budget / AI_THINK_STEPS)
	slot.ops=0
	slot.steps=(slot.steps || 0) + 1
	for (let k=0; k < quota && slot.sims < budget && slot.ops < AI_OPS_STEP[lvl]; k++) {
		const seq=[],note=aiSimulate(s,a,slot,id,lvl,bars,seq)
		slot.sims+=1
		if (note !== null && seq.length > 0) aiRecord(slot,seq,note)
	}
	slot.think=a.clamp(mMax(slot.sims / budget,slot.steps / steps),0.01,1)
	if (slot.sims < budget && slot.steps < steps) return
	slot.best=aiChoose(slot,lvl)
	slot.plan=slot.best >= 0 ? slot.seqs[slot.best].split('').map(Number) : aiFallback(s,a,id,bars)
	slot.intent=aiPlanIntent(s,a,id,slot.plan,bars)
	slot.seqs=[]
	slot.vis=[]
	slot.sum=[]
	aiPlanGo(slot)
}

// Plan prêt : rejeu de sa première action, un appui plus tard.
function aiPlanGo(slot) {
	Object.assign(slot,{ i: 0,think: 0,wait: AI_PRESS_GAP,prev: null,idle: 0 })
}

// Intention d'un plan du Plateau (idée 54) : pose près d'un adversaire, viser ; autre pose, poser ; sinon fuir sur une
// case menacée, prendre si le plan passe sur un objet.
function aiPlanIntent(s,a,id,plan,bars) {
	const p=s.pl[id]
	if (plan.includes(AI_ACT_BOMB)) {
		for (let k=0; k < s.pl.length; k++) {
			const q=s.pl[k]
			if (!aiFoe(s,a,id,k) || !q.alive || q.ghost) continue
			if (mAbs(q.c - p.c) + mAbs(q.r - p.r) <= p.range + p.moves) return 'viser'
		}
		return 'poser'
	}
	const m=aiSimCopy(s,a)
	if (aiSimDangerHere(s,m,m.P[id],bars) <= aiSimAlive(m)) return 'fuir'
	let c=p.c,r=p.r
	for (let k=0; k < plan.length && plan[k] < AI_ACT_BOMB; k++) {
		c+=DIRS[plan[k]][0]
		r+=DIRS[plan[k]][1]
		if (terIn(s,c,r) && s.items[terIdx(s,c,r)] !== IT_NONE && !aiBad(s,s.items[terIdx(s,c,r)])) return 'prendre'
	}
	return ''
}

// Rejeu pas à pas : action faite quand l'état réel a bougé, sautée après AI_STUCK_STEPS ; finir menacé devient fuite
// (IA-106).
function aiPlateauTrack(s,a,id,lvl,bars) {
	const slot=aiSlot(s,a,id),p=s.pl[id]
	if (slot.wait > 0) { slot.wait-=1; return }
	if (slot.i >= slot.plan.length) return
	const act=slot.plan[slot.i]
	// Revenant (A7) : il bouge sur le liseré (G.t), son lancer se lit au rechargement ou au pétard ajouté.
	const G=aiPlaGhost(s,id)
	if (slot.prev === null) {
		slot.prev={ c: p.c,r: p.r,ml: p.movesLeft,st: p.stock,t: G ? G.t : 0,cd: G ? G.cd : 0,nb: s.bombs.length }
		slot.idle=0
		if (!G) aiPlateauCheck(s,a,slot,id,lvl,bars)
		return
	}
	const q=slot.prev,moved=G ? G.t !== q.t : p.c !== q.c || p.r !== q.r || p.movesLeft < q.ml
	const thrown=G ? G.cd !== q.cd || s.bombs.length > q.nb : p.stock < q.st
	const done=act === AI_ACT_BOMB ? thrown : act < AI_ACT_BOMB ? moved : false
	if (!done && s.plaMove) return
	slot.idle+=1
	if (done || slot.idle > AI_STUCK_STEPS) {
		slot.i+=1
		slot.prev=null
		slot.wait=AI_PRESS_GAP
	}
}

// Revérification de l'action à venir avant d'appuyer.
function aiPlateauCheck(s,a,slot,id,lvl,bars) {
	const p=s.pl[id],act=slot.plan[slot.i],m=aiSimCopy(s,a),q=m.P[id],alive=aiSimAlive(m)
	const danger=lvl >= 2 ? aiSimDanger(s,m,bars,new Array(m.g.length)) : null
	// Pas impossible, la partie a quitté la simulation : le sauter ferait poser hors du plan pesé (un robot
	// s'enfermait) ; il repense une fois, budget réduit, puis finit le tour. Case menacée traversable : au Plateau, rien
	// n'explose avant la fin du tour.
	if (act < AI_ACT_BOMB) {
		if (terFree(s,p.c + DIRS[act][0],p.r + DIRS[act][1]) && p.movesLeft > 0) return
		if (!slot.again) Object.assign(slot,{ again: true,plan: [],sims: 0,steps: 0,think: 0.01 })
		else slot.plan=slot.plan.slice(0,slot.i).concat([AI_ACT_END])
		slot.prev=null
		return
	}
	if (act === AI_ACT_BOMB && (p.stock < 1 || rulBombAt(s,p.c,p.r) >= 0)) { slot.i+=1; slot.prev=null; return }
	if (act !== AI_ACT_END || !danger || danger[terIdx(s,p.c,p.r)] > alive || p.movesLeft <= 0) return
	m.dg=danger
	const path=aiSimFleePath(s,m,q,danger,alive,q.ml)
	if (path && path.length > 0) slot.plan=slot.plan.slice(0,slot.i).concat(path,[AI_ACT_END])
}

// ----- Temps réel : carte de danger en pas (DESIGN §10) -----
// start[i] : pas avant la flamme sur la case (0 si elle brûle), AI_NEVER sinon ; end[i] : pas où elle s'éteint. Un
// pétard pris dans un souffle part avec le plus tôt.
function aiRtDanger(s,a) {
	const n=s.grid.length,start=new Array(n).fill(AI_NEVER),end=new Array(n).fill(-1)
	for (let k=0; k < s.flames.length; k++) aiShut(start,end,terIdx(s,s.flames[k].c,s.flames[k].r),0,s.flames[k].t)
	const B=s.bombs,cells=[],eff=[],lines=[],bars=rulBarCells(s)
	for (let k=0; k < B.length; k++) {
		// Un pétard qui file souffle où sa course l'aura mené à la fin de sa mèche, portail compris.
		const L=aiRtLine(s,B[k])
		lines.push(L)
		const at=L.reach > 0 ? L.cells[L.reach - 1] : -1,ac=at % s.cols
		const site=at < 0 ? B[k] : { c: ac,r: (at - ac) / s.cols,range: B[k].range,pierce: B[k].pierce }
		const list=rulBlast(s,site).map((e)=>e[0])
		cells.push(aiRing(s,list) ? list.concat(bars) : list)
		if (at < 0 && B[k].lit < 0) aiBeltBlasts(s,B[k],B[k].fuse,cells[k])
		eff.push(B[k].lit >= 0 ? 0 : B[k].fuse)
	}
	for (let pass=0; pass < B.length; pass++) {
		let changed=false
		for (let k=0; k < B.length; k++) {
			for (let j=0; j < B.length; j++) {
				if (j !== k && eff[j] > eff[k] && cells[k].includes(terIdx(s,B[j].c,B[j].r))) { eff[j]=eff[k]; changed=true }
			}
		}
		if (!changed) break
	}
	for (let k=0; k < B.length; k++) {
		for (let j=0; j < cells[k].length; j++) aiShut(start,end,cells[k][j],eff[k],eff[k] + AI_FLAME)
	}
	aiRtLineMark(lines,eff,start,end)
	aiRtDrops(s,start,end)
	if (s.v !== 'aventure') aiRtStones(s,start,end)
	if (rulCoop(s)) aiRtMonsters(s,start,end)
	aiRtRubble(s,start,end)
	// Puits : distance à une case jamais menacée, par le sol puis à travers les caisses (aiCalm).
	const far=start.map((v,i)=>v === AI_NEVER && s.grid[i] !== CELL_PILLAR && s.grid[i] !== CELL_STONE ? i : -1).filter((i)=>i >= 0)
	const by=(crate)=>aiFlood(s,far,(j)=>s.grid[j] === CELL_FLOOR || crate && s.grid[j] === CELL_CRATE)
	return { start: start,end: end,esc: s.v === 'puits' ? [by(false),by(true)] : null,far: far }
}

// La case i brûle au plus tôt dès from, au plus tard jusqu'à to.
function aiShut(start,end,i,from,to) {
	start[i]=mMin(start[i],from)
	end[i]=mMax(end[i],to)
}

// Course d'un pétard qui file (vide immobile) : cases, reach celles atteintes avant sa mèche, per pas par case, frac
// part de case faite.
function aiRtLine(s,b) {
	const v=mAbs(b.vx || 0) + mAbs(b.vy || 0)
	if (!(v > 0)) return { cells: [],reach: 0,per: 0,frac: 0 }
	const cells=aiRtGlide(s,terIdx(s,b.c,b.r),Math.sign(b.vx || 0),Math.sign(b.vy || 0),aiRtLeft(s,b))
	const per=FPS / v
	const frac=typeof b.x === 'number' && typeof b.y === 'number' ? mMin(1,mAbs(b.x - b.c) + mAbs(b.y - b.r)) : 0
	const fuse=b.lit >= 0 ? 0 : b.fuse,reach=mMin(cells.length,mMax(0,mFloor(fuse / per + frac)))
	return { cells: cells,reach: reach,per: per,frac: frac }
}

// Ligne d'un pétard qui file (A11) : chaque case fermée le temps qu'il la traverse ; un robot dessus fuit (plus
// d'amorti au bouton, NOTE 2026-12).
function aiRtLineMark(lines,eff,start,end) {
	for (let k=0; k < lines.length; k++) {
		const L=lines[k]
		for (let j=0; j < L.reach; j++) {
			const t=mMax(0,mRound((j + 1 - L.frac) * L.per))
			aiShut(start,end,L.cells[j],mMin(t,eff[k]),t + mCeil(L.per))
		}
	}
}

// Pétards de dalle (A12, s.drops) : la cible clignote 0,6 s avant la chute, vue de tous, robot compris ; case fermée
// à la chute, souffle après la mèche du marcheur.
function aiRtDrops(s,start,end) {
	const list=s.drops || []
	for (let k=0; k < list.length && k < MAX_BOMBS; k++) {
		const d=list[k]
		if (!d || !(d.i >= 0 && d.i < s.grid.length)) continue
		const t=mMax(0,d.t || 0),boom=t + mMax(0,d.fuse || 0),blast=aiBlastAt(s,d.i,d.range || 1)
		start[d.i]=mMin(start[d.i],t)
		for (let j=0; j < blast.length; j++) aiShut(start,end,blast[j],boom,boom + AI_FLAME)
	}
}

// Mort subite : seules comptent les cases ombrées à l'écran, au délai du socle ; une pierre reste. NOTE 2026-11 : le
// robot lisait 40 cases de la spirale jusqu'à 6 s avant, que personne ne voyait (avenant A1).
function aiRtStones(s,start,end) {
	const warned=aiWarned(s)
	for (let k=0; k < warned.length; k++) aiShut(start,end,warned[k].i,mMax(0,warned[k].t),AI_NEVER)
}

// Cases ombrées des prochaines pierres, [{ i, t }] (t : tours de joueur au Plateau, pas en temps réel), copiées pour
// que la simulation laisse la liste du socle.
function aiWarned(s) {
	return rulStoneWarned(s).map((w)=>{ return { i: w.i,t: w.t } })
}

// Cases d'un monstre (m.x, m.y fractionnaires), jusqu'à quatre pour le boss (advOnBoss). NOTE 2026-11 : vu sur une
// case, il se faisait poser à côté.
function aiMonsterCells(s,m,boss) {
	const out=[]
	if (!m || typeof m.x !== 'number' || typeof m.y !== 'number' || m.hp <= 0) return out
	const cs=boss ? [mFloor(m.x),mCeil(m.x)] : [mRound(m.x)]
	const rs=boss ? [mFloor(m.y),mCeil(m.y)] : [mRound(m.y)]
	for (let u=0; u < cs.length; u++) {
		for (let v=0; v < rs.length; v++) {
			if (!terIn(s,cs[u],rs[v])) continue
			const i=terIdx(s,cs[u],rs[v])
			if (!out.includes(i)) out.push(i)
		}
	}
	return out
}

// Cases de chaque monstre, boss compris.
function aiMonsterList(s) {
	const A=s.adv,out=[]
	if (!A || !A.mons) return out
	for (let k=0; k < A.mons.length && k < MAX_BOMBS; k++) out.push(aiMonsterCells(s,A.mons[k],false))
	if (A.boss) out.push(aiMonsterCells(s,A.boss,true))
	return out
}

// Aventure : un monstre touché coûte une vie ; ses cases et leurs voisines comptent comme une flamme qui dure.
function aiRtMonsters(s,start,end) {
	const list=aiMonsterList(s)
	for (let k=0; k < list.length; k++) {
		for (let j=0; j < list[k].length; j++) {
			const c0=list[k][j] % s.cols,r0=(list[k][j] - c0) / s.cols
			for (let d=-1; d < DIRS.length; d++) {
				const c=c0 + (d < 0 ? 0 : DIRS[d][0]),r=r0 + (d < 0 ? 0 : DIRS[d][1])
				if (terIn(s,c,r)) aiShut(start,end,terIdx(s,c,r),0,FPS)
			}
		}
	}
}

// Case de sol sans pétard, sauf celle de départ (on quitte le pétard qu'on vient de poser).
function aiRtWalkable(s,c,r,from) {
	if (!terIn(s,c,r)) return false
	const i=terIdx(s,c,r)
	return s.grid[i] === CELL_FLOOR && (i === from || rulBombAt(s,c,r) < 0)
}

// Sens en miroir de la place de départ, comme la cour (A4) : à égalité, chaque robot penche du même côté vu de son
// coin (banc à 6 : de 0,85 à 1,14 fois sa part par numéro, places de 0,88 à 1,25).
function aiMirrorDir(s,id,d) {
	const sp=s.spawns ? s.spawns[rulSeatOf(s,id)] : null
	if (!sp) return d
	// NOTE 2026-11 : à 8 sur le carré, une place d'un bord vertical est l'image diagonale d'une d'un bord horizontal :
	// ses sens se transposent (d ^ 2) avant le miroir, sinon elle tentait d'abord l'horizontale, vers le centre, au
	// lieu de longer son mur comme sa jumelle.
	const W=s.cols - 1,H=s.rows - 1
	if (s.spawns.length === 8 && s.cols === s.rows && mMin(sp[0],W - sp[0]) < mMin(sp[1],H - sp[1])) d=d ^ 2
	const flip=d < 2 ? sp[0] * 2 > s.cols - 1 : sp[1] * 2 > s.rows - 1
	return flip ? d ^ 1 : d
}

// Cibles et cases de sol voisines : où un robot de portée 1 guette un monstre.
function aiRtAround(s,list) {
	const out=list.slice()
	for (let k=0; k < list.length; k++) {
		const c=list[k] % s.cols,r=(list[k] - c) / s.cols
		for (let d=0; d < DIRS.length; d++) {
			const c2=c + DIRS[d][0],r2=r + DIRS[d][1]
			if (!terIn(s,c2,r2)) continue
			const i=terIdx(s,c2,r2)
			if (s.grid[i] === CELL_FLOOR && !out.includes(i)) out.push(i)
		}
	}
	return out
}

// Parcours en largeur : { dir, dist, i } de la case la plus proche où goal(i, pas d'arrivée), chaque case traversée
// hors de sa fenêtre de flamme, ou null ; open : herses comptées ouvertes. Au Puits, un robot qui n'a pas décidé de
// plonger (aiDiveOk) ne passe jamais sur un trou ouvert : il finirait l'étage en fuyant (DERNIER APPEL).
function aiRtSearch(s,a,id,D,goal,open) {
	const p=s.pl[id],total=s.cols * s.rows,from=terIdx(s,p.c,p.r),stepT=FPS / mMax(SPEED_MIN,p.speed)
	const first=new Array(total).fill(-2),dist=new Array(total).fill(-1),queue=[from],hold=!aiDiveOk(s,a,id)
	first[from]=-1
	dist[from]=0
	for (let head=0; head < queue.length && head < total; head++) {
		const i=queue[head],T=dist[i] * stepT,pit=hold && head > 0 && aiHoleOpen(s,i)
		if (head > 0 && !pit && goal(i,T)) return { dir: first[i],dist: dist[i],i: i }
		if (pit) continue
		const c=i % s.cols,r=(i - c) / s.cols
		// NOTE 2026-11 : dans l'ordre de DIRS, le coin (0, 0) de l'Arcade gagnait 1,37 fois sa part à 4 ; décalé par l'id,
		// l'id 3 gagnait 1,69 fois la sienne à 6. D'où la place en miroir, fixe sur la manche : tourner avec le pas faisait
		// hésiter le robot (Aventure seul : mort en 23 s).
		for (let dk=0; dk < DIRS.length; dk++) {
			const d=aiMirrorDir(s,id,dk),nc=c + DIRS[d][0],nr=r + DIRS[d][1]
			if (!aiRtWalkable(s,nc,nr,from) && !(open && terIn(s,nc,nr) && open.includes(terIdx(s,nc,nr)))) continue
			const pass=terIdx(s,nc,nr),Tj=(dist[i] + 1) * stepT
			if (aiBeltAgainst(s,pass,d) || !aiRtOpen(D,pass,Tj)) continue
			// NOTE 2026-11 : un passage téléporte dès l'entrée ; ignoré, un robot longeant un portail faisait la navette
			// (banc ia-test, Aventure niveau 3).
			const e=aiRtWarp(s,pass),j=e < 0 ? pass : aiRtOpen(D,e,Tj) ? e : -1
			if (j < 0 || dist[j] >= 0) continue
			dist[j]=dist[i] + 1
			first[j]=first[i] < 0 ? d : first[i]
			queue.push(j)
		}
	}
	return null
}

// Case sans danger ; au Puits, aussi celle que le front prend après h pas, si une case jamais menacée se rejoint
// avant lui. NOTE 2026-12 : toutes dangereuses, les départs murés ne creusaient plus ; toutes sûres, les robots
// s'abritaient dans un cul-de-sac écrasé.
function aiCalm(s,D,i,h) {
	if (D.start[i] === AI_NEVER) return true
	if (!D.esc) return false
	// Creuser demande un abri en biais que le front laisse. NOTE 2026-12 : une case voisine suffisait, et deux robots
	// s'abritaient dans un cul-de-sac collé au front.
	const c=i % s.cols,r=(i - c) / s.cols,dig=AI_FLAME + rulSteps(FUSE_RT)
	const late=(j)=>s.grid[j] === CELL_FLOOR && D.start[j] > h + dig + AI_MARGIN_STEPS
	const room=aiNext(s,i).some((j)=>late(j) && aiNext(s,j).some((k)=>k % s.cols !== c && (k - k % s.cols) / s.cols !== r && late(k)))
	const n=D.esc[0][i] >= 0 ? D.esc[0][i] : room ? D.esc[1][i] : -1
	return n >= 0 && h + (D.esc[0][i] >= 0 ? 0 : dig) + AI_MARGIN_STEPS + n * mRound(FPS / SPEED_START) < D.start[i]
}

// Case i traversable au pas T.
function aiRtOpen(D,i,T) {
	return T + AI_MARGIN_STEPS < D.start[i] || T > D.end[i] + AI_MARGIN_STEPS
}

// Sortie du passage i si y entrer téléporte (sol sans pétard, sans joueur en coop), sinon -1.
function aiRtWarp(s,i) {
	if (s.floor[i] !== FLOOR_PASSAGE) return -1
	const c=i % s.cols,e=terPortalExit(s,c,(i - c) / s.cols)
	if (e < 0) return -1
	const ec=e % s.cols,er=(e - ec) / s.cols
	if (s.grid[e] !== CELL_FLOOR || rulBombAt(s,ec,er) >= 0) return -1
	return rulCoop(s) && !terFree(s,ec,er) ? -1 : e
}

// Cases du souffle (rulBlast, perçant comme la cour) d'un pétard de portée range posé en i.
function aiBlastAt(s,i,range) {
	const c=i % s.cols
	return rulBlast(s,{ c: c,r: (i - c) / s.cols,range: range,pierce: s.terrain.pierce }).map((e)=>e[0])
}

// Souffle d'un pétard du robot posé en i.
function aiRtCross(s,id,i) {
	return aiBlastAt(s,i,s.pl[id].range)
}

// Pose sûre (DESIGN §10) : case d'abri hors de tout danger, atteignable avant que ce pétard parte (avec un souffle à
// venir s'il y est posé), ou -1. Q2-16 : rulPlace le refait pour une Pose assistée ; un robot assisté ne décide donc
// jamais une pose que la règle refuserait.
function aiRtEscape(s,a,id,D) {
	const E=aiRtPosed(s,id,D)
	return aiRtShelter(s,a,id,E,0)
}

// Carte D plus le pétard que id poserait sous lui : { start, end, cells, boom }.
function aiRtPosed(s,id,D) {
	const p=s.pl[id],at=terIdx(s,p.c,p.r),cells=aiRtCross(s,id,at)
	aiBeltBlasts(s,{ c: p.c,r: p.r,range: p.range },aiFuse(p),cells)
	const boom=mMin(aiFuse(p),D.start[at])
	// NOTE 2026-12 : au Puits, les caisses de ce souffle comptent ouvertes pour la fuite ; sinon, muré, il n'osait poser.
	const E={ start: D.start.slice(),end: D.end.slice(),cells: cells,boom: boom,
		esc: D.esc && [aiFlood(s,D.far,(j)=>s.grid[j] === CELL_FLOOR || s.grid[j] === CELL_CRATE && cells.includes(j)),D.esc[1]] }
	for (let k=0; k < cells.length; k++) aiShut(E.start,E.end,cells[k],boom,boom + AI_FLAME)
	return E
}

// Abri de who sur la carte E, atteint lag pas (réflexe d'un allié) avant le souffle ; -1 sans abri. alone : d'abord
// un abri libre (aiTaken).
function aiRtShelter(s,a,who,E,lag,open,alone) {
	const lvl=aiLevel(a,who),ok=(i,T)=>{
		return aiCalm(s,E,i,E.boom + AI_FLAME) && aiBeltRest(s,E,i) && (lvl < 2 || aiBeltD(s,i) < 0) && T + lag + AI_MARGIN_STEPS < E.boom
	}
	const out=alone && aiRtSearch(s,a,who,E,(i,T)=>ok(i,T) && !aiTaken(s,who,i),open) || aiRtSearch(s,a,who,E,ok,open)
	return out ? out.i : -1
}

// Coop : case tenue ou visée par un autre. NOTE 2026-12 (Puits à 4) : à deux dans un cul-de-sac, aucun n'osait poser.
function aiTaken(s,id,i) {
	return rulCoop(s) && s.pl.some((q,k)=>k !== id && advPresent(s,k) && (terIdx(s,q.c,q.r) === i || !!s.ai[k] && s.ai[k].goal === i))
}

// Coop : robot allié pris dans la croix sans issue avant le souffle, réflexe compris. NOTE 2026-12 (coop à 8) : robots
// voisins ignorés (aiRtAllyIn), le Puits à 8 donnait 47 coups amis par partie ; tous comptés, plus de pose (NOTE
// 2026-11 plus bas). Seul l'allié coincé retient le pétard : 27 coups amis, profondeur médiane égale (30 descentes de
// 8 robots de niveau 3, avec le partage de la Relève et la reprise d'une fuite barrée).
function aiRtAllyTrapped(s,a,id,E) {
	const me=s.pl[id],at=terIdx(s,me.c,me.r)
	// Pose d'un allié décidée, pas encore sur la cour (slot.bomb) : aucun ne voit le pétard de l'autre ; à portée l'un
	// de l'autre, le second attend.
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k],o=s.ai[k]
		if (o && o.bomb === true && aiRtAlly(s,a,id,k) && mAbs(q.c - me.c) + mAbs(q.r - me.r) <= mMax(q.range,me.range) + 1) return true
	}
	// Le pétard posé barre sa case : l'allié ne fuit pas au travers.
	const F={ start: E.start.slice(),end: E.end.slice(),boom: E.boom }
	F.start[at]=0
	F.end[at]=AI_NEVER
	for (let k=0; k < s.pl.length; k++) {
		if (!aiRtAlly(s,a,id,k) || !(a.players[k] && a.players[k].bot)) continue
		const q=s.pl[k]
		if (!E.cells.includes(terIdx(s,q.c,q.r))) continue
		const lag=mRound(AI_REACT_MS[aiLevel(a,k)] * FPS / 1000)
		if (aiRtShelter(s,a,k,F,lag) < 0) return true
	}
	return false
}

// Cibles : adversaires vivants, ou monstres et boss en coop. NOTE 2026-11 : sans poids pour la couronne (A9), sinon
// les robots s'acharneraient sur l'humain en tête. NOTE 2026-12 (53a) : humains et robots, même poids (ici et au
// Plateau) : ne jamais lire .bot pour viser. NOTE 2026-12 (Q2) : jamais un coéquipier (poser, pousser, lancer).
function aiRtTargets(s,a,id) {
	const out=[]
	if (rulCoop(s)) {
		const list=aiMonsterList(s)
		for (let k=0; k < list.length; k++) for (let j=0; j < list[k].length; j++) out.push(list[k][j])
		return out
	}
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k]
		if (aiFoe(s,a,id,k) && q && q.alive && !q.ghost) out.push(terIdx(s,q.c,q.r))
	}
	return out
}

// Fusées éteintes, comme l'écran les montre (N9, jamais s.pit.order) : simples, puis jumelle.
function aiRelays(s) {
	const R=s.v === 'puits' && s.pit.goal === 'relays' ? s.pit.relays : [],off=R.filter((f)=>!f.lit && !f.twin)
	return off.length > 0 ? off : R.filter((f)=>!f.lit)
}

// Jumelle (A15, rulRelays) : deux souffles d'une même vague, de deux joueurs ; seul en jeu, la mèche puis un pétard à
// soi à la vague suivante. Le premier pétard qui la couvre sert de mèche (ceux posés dans son souffle partent avec
// lui) ; le robot pose le sien s'il manque à la paire, si l'aller-retour tient, avec un abri. { bomb, goal } ou null.
function aiTwinPlan(s,a,id,D) {
	const R=aiRelays(s),p=s.pl[id]
	if (R.length === 0 || !R[0].twin || p.stock < 1) return null
	const tw=R[0].i,at=(b)=>terIdx(s,b.c,b.r),covers=(b)=>rulBlast(s,b).some((e)=>e[0] === tw)
	let lead=null
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.owner >= 0 && covers(b) && (!lead || D.start[at(b)] < D.start[at(lead)])) lead=b
	}
	if (!lead) return null
	const zone=rulBlast(s,lead).map((e)=>e[0]),by=[]
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b !== lead && b.owner >= 0 && zone.includes(at(b)) && covers(b)) by.push(b.owner)
	}
	const solo=rulAlive(s).length <= 1
	// Paire prête ou sa part posée : un pétard de plus n'est que danger.
	if (solo ? by.length >= 1 : by.includes(id) || by.some((o)=>o !== by[0])) return null
	const spot=(i)=>{
		const c=i % s.cols,r=(i - c) / s.cols
		return zone.includes(i) && rulBombAt(s,c,r) < 0 && aiRtCross(s,id,i).indexOf(tw) >= 0
	}
	if (spot(terIdx(s,p.c,p.r))) {
		const E=aiRtPosed(s,id,D)
		const shelter=aiRtAllyIn(s,a,id,E.cells,true) || aiRtAllyTrapped(s,a,id,E) ? -1 : aiRtShelter(s,a,id,E,0)
		return shelter >= 0 ? { bomb: true,goal: shelter } : null
	}
	const go=aiRtSearch(s,a,id,D,(i,T)=>spot(i) && 2 * T + AI_MARGIN_STEPS < D.start[i])
	return go ? { bomb: false,goal: go.i } : null
}

// Front du Puits (P1, s.pit.rubble : row une colonne si dir est horizontal, t pas avant la chute) : la rangée qui va
// tomber et la suivante, dès la chute précédente. NOTE 2026-12 : marquée pendant son seul clignotement, le robot seul
// s'abritait sur la première rangée et y restait écrasé (8 descentes sur 12 au banc, 2.11.0).
function aiRtRubble(s,start,end) {
	const R=s.v === 'puits' ? s.pit.rubble : null,d=R ? DIRS[R.dir] : null
	if (!d || !(R.t >= 0)) return
	for (let n=0; n < (R.every > 0 ? 2 : 1); n++) {
		const row=R.row + n * (d[0] + d[1])
		for (let k=0; k < mMax(s.cols,s.rows); k++) {
			const c=d[0] ? row : k,r=d[0] ? k : row
			if (terIn(s,c,r)) aiShut(start,end,terIdx(s,c,r),R.t + n * (R.every || 0),AI_NEVER)
		}
	}
}

// Coéquipier sur le terrain : allié de la coop (ni revenant, ni sorti pour revenir) ou du même camp (Q2).
function aiRtAlly(s,a,id,k) {
	const q=s.pl[k]
	if (k === id || !q || !q.alive || q.ghost || q.dove) return false
	if (!rulCoop(s)) return aiMate(a,id,k)
	return !(s.adv.away && s.adv.away[k] > 0)
}

// Coéquipier dans ces cases (le souffle d'un joueur coûte une vie aux siens). humans : seuls les humains comptent, un
// robot voisin fuit seul, sauf coincé (aiRtAllyTrapped). NOTE 2026-11 : compter les robots bloquait tout (ia-test,
// niveau 2 : 500 s sans pétard).
function aiRtAllyIn(s,a,id,cells,humans) {
	for (let k=0; k < s.pl.length; k++) {
		if (!aiRtAlly(s,a,id,k) || (humans && a.players[k] && a.players[k].bot)) continue
		if (cells.includes(terIdx(s,s.pl[k].c,s.pl[k].r))) return true
	}
	return false
}

// Coop : marque sûre la plus proche d'un ami revenant (s.revive), ou -1 ; robot ou humain, même poids (53a). Celle
// d'un autre sauveteur (by) est laissée : un second n'abrège rien.
function aiReviveGoal(s,a,id,D,safe) {
	const R=rulCoop(s) && isArr(s.revive) ? s.revive : [],marks=[]
	for (let k=0; k < R.length; k++) {
		const e=R[k]
		if (e && e.id !== id && !(e.by >= 0 && e.by !== id) && terIn(s,e.c,e.r)) marks.push(terIdx(s,e.c,e.r))
	}
	if (marks.length === 0) return -1
	aiReviveShare(s,a,id,D,marks)
	if (marks.length === 0) return -1
	const here=terIdx(s,s.pl[id].c,s.pl[id].r)
	if (marks.includes(here) && safe(here)) return here
	const go=aiRtSearch(s,a,id,D,(i)=>marks.indexOf(i) >= 0 && safe(i))
	return go ? go.i : -1
}

// Partage des marques entre robots libres (hors danger), au plus proche d'abord : marks garde celle échue à id, ou
// celles qu'aucun robot ne prend. NOTE 2026-12 (coop à 8) : à sept robots, tous couraient à la même marque, et la
// seconde attendait que la première soit levée.
function aiReviveShare(s,a,id,D,marks) {
	const pairs=[]
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k]
		const free=k === id || (aiRtAlly(s,a,id,k) && a.players[k] && a.players[k].bot && D.start[terIdx(s,q.c,q.r)] === AI_NEVER)
		if (!free) continue
		for (let j=0; j < marks.length; j++) {
			const c=marks[j] % s.cols
			pairs.push([mAbs(q.c - c) + mAbs(q.r - (marks[j] - c) / s.cols),k,j])
		}
	}
	pairs.sort((x,y)=>x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
	const usedK=[],usedJ=[]
	let mine=-1
	for (let n=0; n < pairs.length; n++) {
		const e=pairs[n]
		if (usedK.includes(e[1]) || usedJ.includes(e[2])) continue
		usedK.push(e[1]); usedJ.push(e[2])
		if (e[1] === id) mine=e[2]
	}
	const keep=mine >= 0 ? [marks[mine]] : marks.filter((m,j)=>usedJ.indexOf(j) < 0)
	marks.length=0
	for (let j=0; j < keep.length; j++) marks.push(keep[j])
}

// Convoi du Puits à faire avancer (idée 31) : { i, x, y, near }, ou null (pas de contrat, arrivé, perdu).
function aiConvoy(s) {
	const C=s.v === 'puits' && s.pit && (s.pit.goal === 'escort' || s.pit.goal === 'cortege') ? s.pit.convoy : null
	if (!C || C.home || C.lost > 0 || typeof C.x !== 'number' || typeof C.y !== 'number') return null
	const c=mRound(C.x),r=mRound(C.y)
	if (!terIn(s,c,r)) return null
	return { i: terIdx(s,c,r),x: C.x,y: C.y,near: AI_CONVOY_NEAR[s.pit.goal] }
}

// Distance réelle, comme la portée du convoi (pitConvoy). NOTE 2026-12 : comptée de sa case arrondie, un convoi arrêté
// à mi-case (9,48) restait à 2,51 d'un robot qui se croyait à 2 : plus rien ne bougeait (Puits seul).
function aiConvoyGap(s,C,i) {
	const dx=i % s.cols - C.x,dy=mFloor(i / s.cols) - C.y
	return Math.sqrt(dx * dx + dy * dy)
}

// Boss de couleur (idée 32) : seul le pétard de ce joueur (ou de sa paire) brise ses gardes ; le robot désigné attaque
// donc à chaque fois, comme un joueur appelé par sa couleur.
function aiBossMine(s,id) {
	const B=rulCoop(s) && s.adv ? s.adv.boss : null
	return !!B && isArr(B.gc) && B.gc.includes(id)
}

// Distances en cases depuis starts, par les cases où pass(j) ; -1 hors d'atteinte.
function aiFlood(s,starts,pass) {
	const dist=new Array(s.grid.length).fill(-1),queue=starts.slice()
	for (let k=0; k < queue.length; k++) dist[queue[k]]=0
	for (let head=0; head < queue.length; head++) {
		const i=queue[head],c=i % s.cols,r=(i - c) / s.cols
		for (let d=0; d < DIRS.length; d++) {
			const j=terIn(s,c + DIRS[d][0],r + DIRS[d][1]) ? terIdx(s,c + DIRS[d][0],r + DIRS[d][1]) : -1
			if (j >= 0 && dist[j] < 0 && pass(j)) { dist[j]=dist[i] + 1; queue.push(j) }
		}
	}
	return dist
}

// ----- Puits « ça s'effondre, on plonge » (2.11.1) -----
// Marge sur le DERNIER APPEL pour attendre un coéquipier : 0,5 s.
const AI_PIT_MARGIN=30

// Trous de l'étage : s.exit et s.pit.hole2.
function aiHoles(s) {
	return s.v === 'puits' && s.pit ? [s.exit,s.pit.hole2].filter((i)=>i >= 0) : []
}

// Trou ouvert : sol, bouchon sauté (PLONGEE) ou étage ouvert (fusées, convoi, boss).
function aiHoleOpen(s,i) {
	return aiHoles(s).indexOf(i) >= 0 && s.grid[i] === CELL_FLOOR && (s.pit.goal === 'dive' || !!s.adv.exitOpen)
}

// Plonger permis : hors Puits, humain, DERNIER APPEL lancé, ou robot qui l'a décidé (slot.dive).
function aiDiveOk(s,a,id) {
	if (s.v !== 'puits' || !s.pit) return true
	return !(a.players[id] && a.players[id].bot) || s.pit.call > 0 || !!(s.ai[id] && s.ai[id].dive)
}

// Front trop proche : la rangée des trous tombe avant l'appel plus deux rangées.
function aiPitRush(s,open) {
	const R=s.pit.rubble
	if (!R || !(R.every > 0)) return false
	const d=DIRS[R.dir],step=d[0] + d[1]
	const k=Math.min.apply(null,open.map((i)=>{ const c=i % s.cols; return ((d[0] ? c : (i - c) / s.cols) - R.row) * step }))
	return R.t + (k - 2) * R.every < PIT_CALL_SECONDS * FPS
}

// Plongeon (P3) : au trou ouvert le plus proche ; avant l'appel, attendre à côté qui ne tiendrait pas dans ses 4 s
// (l'Élan veut personne en haut), sauf front trop proche ; un présent muré n'est pas attendu. Case, ou -1.
function aiPitDive(s,a,id,D,safe,lvl) {
	const P=s.pit,slot=s.ai[id],here=terIdx(s,s.pl[id].c,s.pl[id].r)
	const open=aiHoles(s).filter((i)=>aiHoleOpen(s,i))
	slot.dive=open.length > 0
	const go=slot.dive ? aiRtSearch(s,a,id,D,(i)=>open.indexOf(i) >= 0) : null
	if (!go) { slot.dive=false; return -1 }
	if (P.call > 0 || lvl < 2 || aiPitRush(s,open)) return go.i
	const far=aiFlood(s,open,(j)=>s.grid[j] === CELL_FLOOR && rulBombAt(s,j % s.cols,mFloor(j / s.cols)) < 0)
	const late=s.pl.some((q,k)=>{
		const n=k !== id && advPresent(s,k) ? far[terIdx(s,q.c,q.r)] : -1
		return n > 0 && n * FPS / mMax(SPEED_MIN,q.speed) > PIT_CALL_SECONDS * FPS - AI_PIT_MARGIN
	})
	if (!late) return go.i
	slot.dive=false
	const near=(i)=>safe(i) && far[i] === 1
	if (near(here)) return here
	const wait=aiRtSearch(s,a,id,D,near)
	return wait ? wait.i : here
}

// Plus court chemin de from à to (trous, fusées), une caisse valant AI_PIT_CRATE cases ; fermés : bar et le front
// d'ici AI_PIT_FRONT pas. { spot, box } (d'où poser, quelle caisse ; -1 sans caisse) ou null. NOTE 2026-12 (banc
// 2.11.1) : en cassant toute caisse à portée, le robot seul mettait 43 s par étage ; compté depuis lui, le chemin
// tournait en rond ; sans caisse sur le chemin, il cassait n'importe laquelle au lieu d'aller à la fusée.
const AI_PIT_CRATE=4,AI_PIT_FRONT=mRound((FUSE_RT + 1) * FPS)
function aiPitWay(s,to,from,bar) {
	const n=s.grid.length,w=new Array(n).fill(1e9),done=[],R=s.pit.rubble,st=R ? DIRS[R.dir][0] + DIRS[R.dir][1] : 0
	const cost=(i)=>s.grid[i] === CELL_CRATE ? AI_PIT_CRATE : 1
	const ok=(j)=>j === from || (s.grid[j] === CELL_FLOOR || s.grid[j] === CELL_CRATE) && j !== bar &&
		(!R || R.t + (terFrontLine(s,R.dir,j) - R.row) * st * R.every > AI_PIT_FRONT)
	to.forEach((i)=>{ w[i]=0 })
	for (let i=to[0],g=0; i >= 0 && g++ < n;) {
		done[i]=1
		for (const j of aiNext(s,i)) if (ok(j)) w[j]=mMin(w[j],w[i] + cost(i))
		i=-1
		for (let j=0; j < n; j++) if (!done[j] && w[j] < 1e9 && (i < 0 || w[j] < w[i])) i=j
	}
	let i=from
	for (let k=0; w[i] > 0 && w[i] < 1e9 && k < n; k++) {
		const j=aiNext(s,i).filter((x)=>w[x] + cost(x) === w[i])[0]
		if (j === undefined) return null
		if (s.grid[j] === CELL_CRATE) return { spot: i,box: j }
		i=j
	}
	return w[i] === 0 ? { spot: -1,box: -1 } : null
}

// ----- Aventure « rien ne s'ouvre seul » (2.11.1, A1 à A3) -----
// Herses en jeu, pas encore cédées au garde-fou de 120 s.
function aiSas(s) {
	return s.v === 'aventure' && isArr(s.herse) && isArr(s.plaque) && !s.adv.ceded && s.exit >= 0
}

// Herses à franchir de chaque case jusqu'au portail (caisses passables, on les creuse), -1 hors d'atteinte ; une herse
// a le rang de son côté éloigné du portail.
function aiSasRank(s) {
	const rank=new Array(s.grid.length).fill(-1)
	let cur=[s.exit]
	rank[s.exit]=0
	for (let L=0; cur.length > 0 && L < s.grid.length; L++) {
		const next=[]
		for (let h=0; h < cur.length; h++) {
			for (const j of aiNext(s,cur[h])) {
				if (rank[j] >= 0) continue
				if (s.herse[j] > 0) { rank[j]=L + 1; next.push(j) } else if (s.grid[j] !== CELL_PILLAR) { rank[j]=L; cur.push(j) }
			}
		}
		cur=next
	}
	return rank
}

// Cases voisines de i dans la cour.
function aiNext(s,i) {
	const c=i % s.cols,r=(i - c) / s.cols
	return DIRS.filter((d)=>terIn(s,c + d[0],r + d[1])).map((d)=>terIdx(s,c + d[0],r + d[1]))
}

// Tous les présents passés, ou pas de herse en jeu (départ groupé, A2).
function aiSasDone(s) {
	const rank=aiSas(s) ? aiSasRank(s) : null
	return !rank || s.pl.every((q,k)=>!advPresent(s,k) || rank[terIdx(s,q.c,q.r)] === 0)
}

// Plaque tenue par un pétard ou un présent autre que but, jamais un monstre (A1).
function aiPlateHeld(s,i,but) {
	const c=i % s.cols,r=(i - c) / s.cols
	return rulBombAt(s,c,r) >= 0 || s.pl.some((q,k)=>k !== but && advPresent(s,k) && q.c === c && q.r === r)
}

// Herses fermées qui vont s'ouvrir (une plaque de leur groupe tenue), comptées ouvertes par le parcours.
function aiSasOpen(s) {
	if (!aiSas(s)) return undefined
	const held=s.plaque.map((g,i)=>g > 0 && aiPlateHeld(s,i) ? g : 0)
	return s.herse.map((g,i)=>g > 0 && held.includes(g) ? i : -1).filter((i)=>i >= 0)
}

// Rôle au sas (boucle du contrat A1) : { goal, bomb } ou { dest } (à rejoindre en creusant), null si la route est libre.
// Un robot passé tient la plaque d'en face tant qu'un présent est derrière ; sans robot passé, le robot le plus proche
// de la plaque la tient pour les autres ; seul derrière, il y pose un pétard. Les autres attendent devant la herse.
function aiSasPlan(s,a,id,D,safe) {
	const rank=aiSasRank(s),here=terIdx(s,s.pl[id].c,s.pl[id].r),L=rank[here]
	const rk=(k)=>rank[terIdx(s,s.pl[k].c,s.pl[k].r)]
	const ids=s.pl.map((q,k)=>k).filter((k)=>advPresent(s,k)),bots=ids.filter((k)=>a.players[k] && a.players[k].bot)
	const gap=(k,i)=>mAbs(s.pl[k].c - i % s.cols) + mAbs(s.pl[k].r - mFloor(i / s.cols))
	const pick=(lv,i)=>bots.filter((k)=>rk(k) === lv).sort((x,y)=>gap(x,i) - gap(y,i) || x - y)[0]
	const go=(list)=>{
		const w=list.includes(here) && safe(here) ? { i: here } : aiRtSearch(s,a,id,D,(i)=>list.indexOf(i) >= 0 && safe(i))
		return w ? { goal: w.i } : { dest: list[0] }
	}
	// Herse du rang h : plaques de son côté (near) et d'en face (far).
	const sas=(h)=>{
		const hi=s.herse.findIndex((g,i)=>g > 0 && rank[i] === h)
		if (hi < 0) return null
		const g=s.herse[hi],pl=s.plaque.map((v,i)=>v === g ? i : -1).filter((i)=>i >= 0)
		const far=pl.filter((i)=>rank[i] === h - 1)
		return { near: pl.filter((i)=>rank[i] === h),far: far,cells: s.herse.map((v,i)=>v === g ? i : -1).filter((i)=>i >= 0),
			behind: ids.filter((k)=>rk(k) >= h),shut: s.grid[hi] === CELL_PILLAR,farHeld: far.some((i)=>aiPlateHeld(s,i,id)) }
	}
	const back=sas(L + 1)
	if (back && back.behind.length > 0 && back.far.length > 0) {
		if (back.far.includes(here)) return { goal: here }
		if (!back.farHeld && pick(L,back.far[0]) === id) return go(back.far)
	}
	const cur=L > 0 ? sas(L) : null
	if (!cur || cur.near.length === 0) return null
	const others=cur.behind.filter((k)=>k !== id),help=bots.some((k)=>rk(k) === L - 1)
	const front=cur.cells.reduce((o,h)=>o.concat(aiNext(s,h).filter((j)=>rank[j] === L && !s.herse[j])),[])
	// NOTE 2026-12 : un seul la tient (le plus petit numéro) ; quatre robots montés sur la même plaque la tenaient tous et
	// la herse cédait au garde-fou. Seul derrière sans aide, la quitter referme la herse avant qu'il l'atteigne : pétard.
	if (cur.near.includes(here) && !cur.farHeld && !s.pl.some((q,k)=>k < id && advPresent(s,k) && cur.near.includes(terIdx(s,q.c,q.r)))) {
		if (others.length > 0) return { goal: here }
		// Devant de la herse muré de caisses : creuser d'abord.
		const run=aiFlood(s,[here],(j)=>s.grid[j] === CELL_FLOOR)
		if (!help) return front.some((j)=>run[j] >= 0) ? aiSasSolo(s,a,id,D,rank,L,cur.cells) || { goal: here } : { dest: cur.cells[0] }
	}
	if (!cur.shut) {
		const w=aiRtSearch(s,a,id,D,(i)=>rank[i] >= 0 && rank[i] < L && safe(i))
		return w ? { goal: w.i } : { dest: cur.cells[0] }
	}
	return go(!help && !cur.near.concat(cur.far).some((i)=>aiPlateHeld(s,i,id)) && pick(L,cur.near[0]) === id ? cur.near : front)
}

// Seul derrière la herse : pétard sur la plaque, case au-delà atteinte avant qu'elle se referme (1 s après le souffle,
// jamais sur lui). { goal, bomb } ou null.
function aiSasSolo(s,a,id,D,rank,L,cells) {
	const p=s.pl[id]
	if (p.stock < 1 || rulBombAt(s,p.c,p.r) >= 0) return null
	const E=aiRtPosed(s,id,D),shut=E.boom + rulSteps(ADV_HERSE_CLOSE)
	const out=aiRtSearch(s,a,id,E,(i,T)=>rank[i] >= 0 && rank[i] < L && E.start[i] === AI_NEVER && T + AI_MARGIN_STEPS < shut,cells)
	return out ? { goal: out.i,bomb: true } : null
}

// Côté du boss d'où arrive le souffle d'un pétard en i (A3, comme advBossBlast) : sens de DIRS, -1 dessous.
function aiBossSide(s,B,i) {
	const dx=i % s.cols - B.x,dy=mFloor(i / s.cols) - B.y
	return dx === 0 && dy === 0 ? -1 : mAbs(dx) >= mAbs(dy) ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3)
}

// Côté du bouclier quand part un pétard de id posé en i dans T pas (A3) : vers le plus proche des autres présents, que
// id doit laisser plus près que son abri at ; seul en jeu, un quart de tour toutes les 2,5 s plus la flèche. Pétard
// permis : jamais côté bouclier, garde levée dans le dos seulement. Vrai hors bouclier (Puits : combo inchangé).
function aiShieldOk(s,id,i,T,at) {
	const B=s.v === 'aventure' && s.adv.boss
	if (!B || !(B.shield >= 0)) return true
	const d2=(x,y)=>(x - B.x) * (x - B.x) + (y - B.y) * (y - B.y)
	let sh=B.shield,t=0,best=1e9
	s.pl.forEach((q,k)=>{ if (k !== id && advPresent(s,k) && d2(q.x,q.y) < best) { best=d2(q.x,q.y); sh=aiBossSide(s,B,terIdx(s,q.c,q.r)) } })
	if (best < 1e9) { if (at >= 0 && d2(at % s.cols,mFloor(at / s.cols)) <= best) return false } else {
		const warn=rulSteps(ADV_SHIELD_WARN)
		if (B.shieldNext >= 0 && T >= B.sw) { sh=B.shieldNext; t=B.sw }
		if (B.shieldNext < 0 || T >= B.sw) for (t+=(B.st || 0) + warn; t <= T; t+=rulSteps(ADV_SHIELD_SOLO) + warn) sh=ADV_CW[sh]
	}
	const sd=aiBossSide(s,B,i)
	return sd !== sh && (!B.guard || sd === (sh ^ 1))
}

// Appât (A3) : le robot présent de plus petit numéro, si un autre robot peut frapper ; au plus près du boss (2 cases,
// sinon 3), sans poser contre lui : le bouclier le suit. Case visée, ou -1.
function aiBossBait(s,a,id,D,safe) {
	const B=s.v === 'aventure' && s.adv.boss
	if (!B || !(B.shield >= 0)) return -1
	const bots=s.pl.map((q,k)=>k).filter((k)=>advPresent(s,k) && a.players[k] && a.players[k].bot)
	if (bots.length < 2 || bots[0] !== id) return -1
	for (let m=2; m <= 3; m++) {
		const ring=(i)=>{ const c=i % s.cols; return safe(i) && mMax(mAbs(c - B.x),mAbs((i - c) / s.cols - B.y)) <= m }
		const go=aiRtSearch(s,a,id,D,ring)
		if (go || ring(terIdx(s,s.pl[id].c,s.pl[id].r))) return go ? go.i : terIdx(s,s.pl[id].c,s.pl[id].r)
	}
	return -1
}

// Plus de case sûre : celle où le danger arrive le plus tard. NOTE 2026-11 : arrêtés net, deux robots finissaient sous
// les dernières pierres, manche nulle cinq fois (banc ia-test, Arcade).
function aiRtLatest(s,a,id,D) {
	const p=s.pl[id],here=terIdx(s,p.c,p.r)
	let best=here,gap=D.start[here]
	// Jamais la case d'un autre : deux robots y tomberaient ensemble.
	const taken=[]
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k]
		if (k !== id && q && q.alive && !q.ghost) taken.push(terIdx(s,q.c,q.r))
	}
	aiRtSearch(s,a,id,D,(i,T)=>{
		if (D.start[i] - T > gap && !taken.includes(i)) { gap=D.start[i] - T; best=i }
		return false
	})
	return best
}

// Décision du temps réel à chaque réflexe : jumelle > fuir > sortie > attaquer avec issue > bonus > se placer contre
// une cible ou une fusée > caisses (DESIGN §10, A15).
function aiRtDecide(s,a,id,lvl) {
	const slot=aiSlot(s,a,id),p=s.pl[id],D=aiRtDanger(s,a),here=terIdx(s,p.c,p.r)
	// NOTE 2026-11 : dès le niveau 2, aucun abri sur un tapis, où l'arrêt est imprévisible (Arcade avec tapis : le 2 ne
	// battait le 1 qu'à 50 %, 62,9 % ainsi) ; le 1 garde l'erreur. Aussi dans aiRtShelter.
	const safe=(i)=>aiCalm(s,D,i,aiFuse(p) + AI_FLAME) && aiBeltRest(s,D,i) && (lvl < 2 || aiBeltD(s,i) < 0)
	Object.assign(slot,{ bomb: false,push: false,pushDir: -1 })
	// Jumelle (A15) : poser dans le souffle du premier pétard, donc avant de le fuir.
	const twin=aiTwinPlan(s,a,id,D)
	if (twin) { slot.bomb=twin.bomb; return aiAim(slot,twin.goal,'prendre') }
	if (!safe(here)) {
		slot.intent='fuir'
		// NOTE 2026-11 : testée après la fuite, la poussée n'arrivait jamais (1 en 17 manches). Le 5 fuit : en poussant, il
		// ne battait plus le 4 (47 % contre 56 %).
		if (lvl >= 3 && lvl <= AI_DANGER_PUSH_TOP && D.start[here] >= AI_PUSH_SAFE_STEPS) {
			const tg=aiRtTargets(s,a,id)
			for (let d=0; d < DIRS.length && !slot.push; d++) if (aiRtPushWorth(s,a,id,d,tg)) { slot.push=true; slot.pushDir=d }
		}
		// NOTE 2026-12 : herse qui s'ouvre comptée ouverte, abri au-delà gardé (pétard sur la plaque) ; sinon il fuyait du
		// côté de la plaque et la herse se refermait.
		const open=aiSasOpen(s),keep=open && slot.goal >= 0 && slot.goal !== here && safe(slot.goal)
		const out=aiRtSearch(s,a,id,D,keep ? (i)=>i === slot.goal : (i)=>safe(i) && !aiTaken(s,id,i),open) ||
			aiRtSearch(s,a,id,D,safe,open)
		slot.goal=out ? out.i : aiRtLatest(s,a,id,D)
		return
	}
	// Relève (idée 33) : rester sans poser sur la marque d'un ami revenant ; après la fuite, jamais une vie risquée pour
	// en rendre une.
	const mark=aiReviveGoal(s,a,id,D,safe)
	if (mark >= 0) return aiAim(slot,mark,'')
	// Rôle au sas (A1) ; dest : plaque ou herse à rejoindre en creusant.
	let dest=-1,W=null,to=null
	if (aiSas(s)) {
		const plan=aiSasPlan(s,a,id,D,safe)
		if (plan && plan.goal >= 0) { slot.bomb=!!plan.bomb; return aiAim(slot,plan.goal,plan.bomb ? 'poser' : 'prendre') }
		if (plan && plan.dest >= 0) dest=plan.dest
	}
	// Départ groupé (A2) : tous passés, sur le portail ou ses 8 voisines. NOTE 2026-11 : sans ce but, des robots seuls
	// tournaient sans fin dans un niveau vidé.
	const ex=s.exit
	if (s.v === 'aventure' && s.adv.exitOpen && ex >= 0 && dest < 0 && aiSasDone(s)) {
		const zone=(i)=>{
			const c=i % s.cols
			return mMax(mAbs(c - ex % s.cols),mAbs((i - c) / s.cols - mFloor(ex / s.cols))) <= 1 && safe(i)
		}
		if (zone(here)) return aiAim(slot,here,'prendre')
		const go=aiRtSearch(s,a,id,D,zone)
		if (go) return aiAim(slot,go.i,'prendre')
		dest=ex
	}
	// Fusées du Puits (A15) : but de l'étage, avant les monstres. NOTE 2026-12 : une simple par robot ; tous sur la même,
	// le front les rattrapait.
	const off=aiRelays(s),bots=off.length > 1 ? s.pl.map((q,k)=>k).filter((k)=>advPresent(s,k) && a.players[k] && a.players[k].bot) : []
	const goals=(off.length > 1 && bots.length > 1 && !off[0].twin ? [off[mMax(0,bots.indexOf(id)) % off.length]] : off).map((R)=>R.i)
	// Puits : plonger ; sinon faire sauter un bouchon (PLONGEE), creuser vers le trou.
	const cross=aiRtCross(s,id,here)
	if (s.v === 'puits' && s.pit) {
		const dive=aiPitDive(s,a,id,D,safe,lvl)
		if (dive >= 0) return aiAim(slot,dive,'prendre')
		const holes=aiHoles(s),plugs=holes.filter((i)=>s.grid[i] === CELL_CRATE)
		if (s.pit.goal === 'dive' && plugs.length > 0 && !plugs.some((i)=>cross.indexOf(i) >= 0)) {
			// Avec une issue hors de la croix à 4 pas : muré contre le trou, il n'osait plus poser et le front l'écrasait.
			const spot=aiRtSearch(s,a,id,D,(i)=>{
				const hit=safe(i) ? aiRtCross(s,id,i) : []
				if (!hit.some((j)=>plugs.indexOf(j) >= 0)) return false
				const run=aiFlood(s,[i],(j)=>s.grid[j] === CELL_FLOOR)
				return run.some((n,j)=>n > 0 && n <= 4 && !hit.includes(j) && safe(j))
			})
			if (spot) return aiAim(slot,spot.i,'prendre')
		}
		// Le trou du côté de son départ : deux couloirs plutôt qu'une file.
		const sp=s.spawns[rulSeatOf(s,id)] || [p.c,p.r]
		const gap=(i)=>mAbs(i % s.cols - sp[0]) + mAbs(mFloor(i / s.cols) - sp[1])
		if (s.pit.goal === 'dive' || s.adv.exitOpen) dest=holes.sort((x,y)=>gap(x) - gap(y) || x - y)[0]
		// Seul, le trou le moins cher des deux.
		to=dest < 0 ? goals : s.pl.length > 1 ? [dest] : holes
		if (to.length) W=aiPitWay(s,to,here,-1)
	}
	// Erreur volontaire : flâner vers une case voisine.
	if (a.rand() < AI_ERROR[lvl]) {
		const d=a.randInt(0,DIRS.length - 1),c=p.c + DIRS[d][0],r=p.r + DIRS[d][1]
		return aiAim(slot,aiRtWalkable(s,c,r,here) && safe(terIdx(s,c,r)) ? terIdx(s,c,r) : here,'')
	}
	// Bannière (idée 17) : son porteur adverse est la seule cible ; libre, elle passe avant le butin.
	const flag=aiBanner(s)
	const thief=flag && flag.by >= 0 && aiFoe(s,a,id,flag.by) && s.pl[flag.by] && s.pl[flag.by].alive
	const targets=thief ? [terIdx(s,s.pl[flag.by].c,s.pl[flag.by].r)] : aiRtTargets(s,a,id)
	// NOTE 2026-11 : à portée 1, la croix d'une case sûre ne touche jamais un monstre ; en coop le robot guette ses cases
	// de passage, sinon il restait planté une fois les caisses cassées.
	const lure=rulCoop(s) && p.range <= 1 ? aiRtAround(s,targets) : targets
	// Boss à bouclier (A3) : l'appât s'en tient près, les autres frappent de côté ou dans le dos.
	const bait=aiBossBait(s,a,id,D,safe)
	if (bait >= 0) return aiAim(slot,bait,'')
	const shield=s.v === 'aventure' && s.adv.boss && s.adv.boss.shield >= 0 ? aiMonsterCells(s,s.adv.boss,true) : []
	const guarded=shield.length > 0 && p.range <= 1 ? aiRtAround(s,shield) : shield
	// Cases touchées depuis i : vrai si l'une est une cible permise (boss à bouclier : du bon côté).
	const hitOk=(cells,i,T)=>{
		let boss=false
		for (let k=0; k < cells.length; k++) {
			if (!lure.includes(cells[k])) continue
			if (!guarded.includes(cells[k])) return 1
			boss=true
		}
		return boss && aiShieldOk(s,id,i,T + aiFuse(p),-1) ? 2 : 0
	}
	let aim=hitOk(cross,here,0),crate=false
	for (let k=0; k < cross.length; k++) {
		if (s.grid[cross[k]] === CELL_CRATE && (!W || cross[k] === W.box) || off.some((R)=>R.i === cross[k])) crate=true
	}
	if (lvl >= AI_DELIVER_LEVEL && aiBeltDeliver(s,id,here,targets)) aim=true
	// Attaquer à chaque fois là où attendre ne rapporte rien : mort subite, chasse du Puits (attendre mène aux pierres) ;
	// NOTE 2026-12 : Feu nourri (idée 15, au score sans élimination), Revanche éclair (24, petite cour).
	const run=s.v === 'arcade' ? s.arc : s.v === 'puits' ? s.pit : null
	const fury=!!run && (run.sudden === true || run.goal === 'boss') ||
		aiRule(s) === 'feu' || aiRevenge(s) || !!thief || aiBossMine(s,id)
	// Convoi (idée 31) : un souffle lui coûte un PV, aucune pose ne le prend.
	const convoy=aiConvoy(s)
	// NOTE 2026-12 (2.11.0) : convoi muré par une caisse atteinte seulement à travers lui : un PV pour ouvrir la route
	// vaut mieux qu'un étage perdu à la mèche (Puits à 1, banc).
	const block=convoy && p.stock >= 1 ? pitConvoyBlock(s,s.pit.convoy) : -1
	const breach=block >= 0 && s.pit.convoy.hp > 1 && cross.includes(block)
	const spare=!convoy || !cross.includes(convoy.i) || breach
	// Bannière en main : le porteur ne pose que pour viser, jamais pour une caisse.
	const holding=!!flag && flag.by === id
	// NOTE 2026-12 (camps) : en versus, un coéquipier robot compte aussi (poses qui en prenaient un : de 2,2 % à 0,5 %,
	// sans moins poser ; Arcade, 2 contre 2, niveau 3). La coop ne compte que les humains.
	if (p.stock >= 1 && spare && rulBombAt(s,p.c,p.r) < 0 && !aiRtAllyIn(s,a,id,cross,rulCoop(s)) &&
		((aim && (fury || a.rand() < aiAggro(slot,lvl))) || (crate && !holding))) {
		const E=aiRtPosed(s,id,D),shelter=aiRtShelter(s,a,id,E,0,null,true)
		if (shelter >= 0 && !(aim === 2 && !aiShieldOk(s,id,here,aiFuse(p),shelter)) && !(rulCoop(s) && aiRtAllyTrapped(s,a,id,E))) { slot.bomb=true; return aiAim(slot,shelter,aim ? 'viser' : 'poser') }
	}
	if (holding) return aiAim(slot,here,'prendre')
	// But hors d'atteinte (fusée, sortie) : creuser d'abord par les caisses qui en rapprochent. NOTE 2026-11 : vers la
	// plus proche, ils perdaient moitié plus de vies (banc ia-a15, 18 descentes).
	if (goals.length > 0) dest=goals[0]
	const far=(i)=>{
		return mAbs(dest % s.cols - i % s.cols) + mAbs(mFloor(dest / s.cols) - mFloor(i / s.cols))
	}
	// NOTE 2026-12 : en coop, jamais la case d'un autre robot ou celle qu'il vise : à deux, chacun retenait son pétard
	// pour l'autre.
	const mine=rulCoop(s) ? s.pl.map((q,k)=>k !== id && advPresent(s,k) && a.players[k] && a.players[k].bot ? [terIdx(s,q.c,q.r),s.ai[k] ? s.ai[k].goal : -1] : []) : []
	const dig=(strict)=>{
		return aiRtSearch(s,a,id,D,(i)=>{
			if (!safe(i) || mine.some((e)=>e.indexOf(i) >= 0)) return false
			const c=i % s.cols,r=(i - c) / s.cols
			for (let d=0; d < DIRS.length; d++) {
				const j=terIn(s,c + DIRS[d][0],r + DIRS[d][1]) ? terIdx(s,c + DIRS[d][0],r + DIRS[d][1]) : -1
				if (j >= 0 && s.grid[j] === CELL_CRATE && (!strict || far(j) < far(here))) return true
			}
			return false
		})
	}
	// NOTE 2026-12 (banc du Puits à 2) : sortie murée, les robots chassaient monstres et objets jusqu'à la pierre ;
	// creuser vers le trou, la plaque ou la herse passe avant.
	// Sans abri pour poser, ou case d'un robot de plus petit numéro : un autre chemin, jamais l'attente sous le front.
	const busy=W && W.box >= 0 && s.pl.some((q,k)=>k < id && advPresent(s,k) && s.ai[k] && (terIdx(s,q.c,q.r) === W.spot || s.ai[k].goal === W.spot))
	if (W && W.box >= 0 && (busy || W.spot === here && p.stock >= 1 && D.start[W.box] === AI_NEVER)) {
		const near=aiBlastAt(s,W.spot,p.range + 1)
		W=aiPitWay(s,to,here,W.box) || !busy && W
		// Sinon s'écarter de sa croix, qu'il pose ; seul sur la case, y rester (sinon il cassait n'importe quelle caisse).
		const go=!W && aiRtSearch(s,a,id,D,(i)=>safe(i) && !aiTaken(s,id,i) && !near.includes(i))
		if (go) return aiAim(slot,go.i,'fuir')
	}
	// Objet à deux pas : il sert tout l'étage et les suivants.
	const item=aiRtSearch(s,a,id,D,(i)=>aiItemWant(s,id,s.items[i]) > 0 && safe(i))
	if (W && item && item.dist <= 2) return aiAim(slot,item.i,'prendre')
	if (W && W.box >= 0) {
		const go=W.spot === here || !safe(W.spot) ? { i: here } : aiRtSearch(s,a,id,D,(i)=>i === W.spot)
		if (go) return aiAim(slot,go.i,'poser')
	}
	if (dest >= 0 && goals.length === 0 && !convoy) {
		const way=dig(true)
		if (way && way.i !== here) return aiAim(slot,way.i,'poser')
	}
	// Convoi : rester à sa portée (il n'avance qu'accompagné), les monstres viennent à lui.
	if (convoy) {
		// Convoi arrêté par une caisse : la faire sauter d'une case dont la croix l'épargne (la pose part au pas suivant).
		if (block >= 0) {
			const opens=(strict)=>{
				return aiRtSearch(s,a,id,D,(i)=>{
					const hit=safe(i) ? aiRtCross(s,id,i) : []
					return hit.includes(block) && (!strict || !hit.includes(convoy.i))
				})
			}
			const dig=opens(true) || (s.pit.convoy.hp > 1 ? opens(false) : null)
			if (dig) return aiAim(slot,dig.i,'poser')
		}
		if (aiConvoyGap(s,convoy,here) <= convoy.near) return aiAim(slot,here,'prendre')
		const go=aiRtSearch(s,a,id,D,(i)=>safe(i) && aiConvoyGap(s,convoy,i) <= convoy.near)
		if (go) return aiAim(slot,go.i,'prendre')
	}
	if (flag && flag.by < 0) {
		const go=flag.i === here ? { i: here } : aiRtSearch(s,a,id,D,(i)=>i === flag.i && safe(i))
		if (go) return aiAim(slot,go.i,'prendre')
	}
	if (lvl >= 3 && aiRtPushWorth(s,a,id,slot.dir,targets)) { slot.push=true; slot.pushDir=slot.dir }
	if (item && (item.dist <= aiLootReach(slot,lvl) || aiItemWant(s,id,s.items[item.i]) > 1)) return aiAim(slot,item.i,'prendre')
	const reach=(list)=>{
		return list.length > 0 ? aiRtSearch(s,a,id,D,(i,T)=>{
			if (!safe(i)) return false
			const cells=aiRtCross(s,id,i)
			if (list === lure ? hitOk(cells,i,T) : cells.some((j)=>list.indexOf(j) >= 0)) return true
			return lvl >= AI_DELIVER_LEVEL && list === targets && aiBeltDeliver(s,id,i,targets)
		}) : null
	}
	const fuse=reach(goals)
	if (fuse) return aiAim(slot,fuse.i,'prendre')
	const hunt=reach(lure)
	if (hunt && (fury || hunt.dist <= aiHunt(slot,lvl))) return aiAim(slot,hunt.i,'viser')
	const box=(dest >= 0 && dig(true)) || dig(false)
	if (box) return aiAim(slot,box.i,'poser')
	aiAim(slot,hunt ? hunt.i : here,hunt ? 'viser' : '')
}

// But et intention du robot ; vrai, pour finir aiRtDecide par un return.
function aiAim(slot,goal,intent) {
	slot.goal=goal
	slot.intent=intent
	return true
}

// NOTE 2026-12 (idée 51) : en versus, le Décret royal frappe un quart des adversaires : une arme, pas un malus
// (ITEM_BAD le garde pour la coop, où il avance les pierres de toute l'équipe).
function aiBad(s,it) {
	return ITEM_BAD[it] && !(it === IT_DEATH && !rulCoop(s))
}

// Envie d'un objet au sol : 0 malus ou rien, 1 bonus, 2 vaut le détour sans borne de distance. NOTE 2026-12 (idée
// 52) : le joyau du centre, symétrique pour toutes les places, allait hors de la distance de chasse à l'humain le plus
// proche. Idée 51 : le troisième objet d'une série (BRELAN, p.brelan) vaut aussi le détour.
function aiItemWant(s,id,it) {
	if (it === IT_NONE || !(it > 0) || aiBad(s,it)) return 0
	if (it === IT_JEWEL) return 2
	const B=s.pl[id] && s.pl[id].brelan,info=RUL_ITEMS[it]
	return B && B.n === 2 && info && info.fam === B.fam ? 2 : 1
}

// Course d'un pétard qui file de i vers (dc, dr), jusqu'au premier obstacle fixe ou à left cases ; la glace ne l'use
// pas, un passage la renvoie au portail opposé (A11) ; joueurs et monstres (mobiles) ignorés. NOTE 2026-11 : sans
// elle, un tir que tout joueur voit venir surprenait le robot.
function aiRtGlide(s,i,dc,dr,left) {
	const out=[]
	let c=i % s.cols,r=(i - c) / s.cols
	let rest=left
	for (let guard=0; guard < s.cols * s.rows && rest > 0; guard++) {
		if (!terIn(s,c + dc,r + dr)) break
		let j=terIdx(s,c + dc,r + dr)
		if (s.grid[j] !== CELL_FLOOR || rulBombAt(s,c + dc,r + dr) >= 0) break
		if (!terIce(s,c + dc,r + dr)) rest-=1
		const e=aiRtWarp(s,j)
		if (e >= 0) j=e
		// Anneau de glace bouclé par deux portails : une case déjà vue l'arrête.
		if (out.includes(j)) break
		out.push(j)
		c=j % s.cols
		r=(j - c) / s.cols
	}
	return out
}

// Course permise à un pétard qui file : b.left en Arcade, sans borne ailleurs.
function aiRtLeft(s,b) {
	return typeof b.left === 'number' && s.v === 'arcade' ? b.left : AI_NEVER
}

// Poussée (en marchant contre lui, NOTE 2026-12) : pétard juste devant, dont la course (passages et glace compris) ou
// le souffle final prend une cible.
function aiRtPushWorth(s,a,id,dir,targets) {
	const p=s.pl[id]
	// NOTE 2026-12 (2026-12-14) : sans POUSSEE, personne ne pousse ; un robot qui l'ignorait marcherait contre le pétard.
	if (!(p.push > 0) || dir < 0 || targets.length === 0) return false
	// Feu ami (Q2) : jamais de poussée dont la course ou le souffle prend un coéquipier.
	const mates=[]
	for (let k=0; k < s.pl.length; k++) if (aiRtAlly(s,a,id,k)) mates.push(terIdx(s,s.pl[k].c,s.pl[k].r))
	const c=p.c + DIRS[dir][0],r=p.r + DIRS[dir][1],bi=rulBombAt(s,c,r)
	if (bi < 0) return false
	// Course jusqu'au premier obstacle, en Arcade comme en coop (arcAutoPush, advLaunch).
	const path=aiRtGlide(s,terIdx(s,c,r),DIRS[dir][0],DIRS[dir][1],s.v === 'arcade' ? ARC_PUSH_CELLS : AI_NEVER)
	if (path.length === 0) return false
	const cells=path.concat(aiBlastAt(s,path[path.length - 1],s.bombs[bi].range))
	const hits=(L)=>cells.some((i)=>L.indexOf(i) >= 0)
	return !hits(mates) && hits(targets)
}

// Suivi du but à chaque pas : au centre de la case visée, la suivante par le même parcours sûr, revérifié à chaque fois.
function aiRtFollow(s,a,id) {
	const slot=aiSlot(s,a,id),p=s.pl[id]
	if (slot.bomb && (rulBombAt(s,p.c,p.r) >= 0 || p.stock < 1)) slot.bomb=false
	if (slot.goal === undefined || slot.goal < 0) { slot.tc=-1; return }
	const centered=mAbs(p.x - p.c) < AI_CENTER_EPS && mAbs(p.y - p.r) < AI_CENTER_EPS
	// Téléporté par un passage : la case visée n'est plus voisine, il repart d'où il est.
	// NOTE 2026-12 : en coop, du point exact : sur la glace à mi-case entre deux chemins égaux, il changeait de route à
	// chaque pas.
	const off=rulCoop(s) ? mAbs(p.x - slot.tc) + mAbs(p.y - slot.tr) > 2 : mAbs(p.c - slot.tc) + mAbs(p.r - slot.tr) > 1
	if (slot.tc >= 0 && off) slot.tc=-1
	if (slot.tc >= 0 && !(p.c === slot.tc && p.r === slot.tr && centered)) return
	// NOTE 2026-11 : arrivé sur la case du but par l'arrondi, il lâchait la croix à 0,35 case du centre, encore dans la
	// rangée de son pétard, et en mourait (Puits seul : 37 descentes sur 40 finies à l'étage 1) ; il se recentre d'abord.
	if (terIdx(s,p.c,p.r) === slot.goal) {
		if (centered) slot.tc=-1
		else { slot.tc=p.c; slot.tr=p.r }
		return
	}
	const out=aiRtSearch(s,a,id,aiRtDanger(s,a),(i)=>i === slot.goal,aiSasOpen(s))
	// NOTE 2026-12 (coop à 8) : un pétard d'allié en travers de sa fuite le plantait jusqu'au réflexe suivant ; en coop,
	// il redécide au pas d'après.
	if (!out) { slot.goal=-1; slot.tc=-1; if (rulCoop(s)) slot.next=mMin(slot.next,a.frame + 1); return }
	slot.dir=out.dir
	slot.tc=p.c + DIRS[out.dir][0]
	slot.tr=p.r + DIRS[out.dir][1]
}

// ----- Revenant (temps réel) : il court sur le liseré, croix projetée sur le bord, et lance par A -----
// Abscisse t sur le liseré comme arcRimPos (sens horaire depuis le haut, un coin au bord qui y commence), recalculée :
// l'Aventure ne tient que x, y. Par bord (haut, droite, bas, gauche) : sens de la course, et vers l'intérieur.
const AI_RIM_TANGENT=[[1,0],[0,1],[-1,0],[0,-1]],AI_RIM_INWARD=[[0,1],[-1,0],[0,-1],[1,0]]
// Aligné à 0,4 case près : les deux modes arrondissent la position du revenant pour la ligne du lancer.
const AI_RIM_ALIGN=0.4
// Arcade : le pétard du revenant file 2 cases puis souffle à 2 ; au-delà, lancer perdu.
const AI_GHOST_REACH_ARC=4,AI_GHOST_BLOCKED=1000
// Choix du lancer revu tous les 8 pas (0,13 s), assez pour suivre des cibles qui marchent.
const AI_GHOST_EVERY=8

function aiRimT(s,x,y) {
	const W1=s.cols + 1,H1=s.rows + 1
	if (y <= -1 && x < s.cols) return x + 1
	if (x >= s.cols && y < s.rows) return W1 + y + 1
	if (y >= s.rows && x > -1) return W1 + H1 + (s.cols - x)
	return 2 * W1 + H1 + (s.rows - y)
}

// Point du liseré du bord side face à (tc, tr).
function aiRimGoal(s,side,tc,tr) {
	return aiRimT(s,side === 1 ? s.cols : side === 3 ? -1 : tc,side === 0 ? -1 : side === 2 ? s.rows : tr)
}

// Lancer du bord side vers (tc, tr) : profondeur de la cible si la ligne est dégagée (sol sans pétard avant elle), -1
// sinon ; cases parcourues ajoutées à cells.
function aiGhostLine(s,side,tc,tr,cells) {
	const inward=AI_RIM_INWARD[side]
	let c=side === 1 ? s.cols - 1 : side === 3 ? 0 : tc
	let r=side === 0 ? 0 : side === 2 ? s.rows - 1 : tr
	for (let k=0; k < s.cols + s.rows; k++) {
		if (!terIn(s,c,r)) return -1
		cells.push(terIdx(s,c,r))
		if (c === tc && r === tr) return k
		if (s.grid[terIdx(s,c,r)] !== CELL_FLOOR || rulBombAt(s,c,r) >= 0) return -1
		c+=inward[0]
		r+=inward[1]
	}
	return -1
}

// Lancer : point du liseré le plus proche d'où une ligne dégagée atteint une cible (coins passés, jamais un
// coéquipier), sinon le plus proche pour y attendre (slot.gGoal, -1 sans cible ; slot.gOpen). NOTE 2026-11 : il
// visait la cible la plus proche sur son seul bord, souvent derrière des piliers.
function aiGhostChoose(s,a,id,slot,t,len) {
	const targets=aiRtTargets(s,a,id)
	let best=AI_NEVER
	slot.gGoal=-1
	slot.gOpen=false
	for (let k=0; k < targets.length && k < MAX_BOMBS; k++) {
		const tc=targets[k] % s.cols,tr=(targets[k] - tc) / s.cols
		for (let side=0; side < AI_RIM_TANGENT.length; side++) {
			const cells=[],depth=aiGhostLine(s,side,tc,tr,cells),g=aiRimGoal(s,side,tc,tr)
			const run=mAbs(g - t),near=mMin(run,len - run) + 0.3 * mMax(0,depth)
			if (near >= best) continue
			// Souffle autour de la cible calculé pour un lancer meilleur que le meilleur seulement.
			const ally=(rulCoop(s) || aiSideOf(a,id) >= 0) && depth >= 0 &&
				(aiRtAllyIn(s,a,id,cells,false) || aiRtAllyIn(s,a,id,aiRtCross(s,id,targets[k]),false))
			const reach=depth >= 0 && !ally && (s.v !== 'arcade' || depth <= AI_GHOST_REACH_ARC)
			const score=near + (reach ? 0 : AI_GHOST_BLOCKED)
			if (score < best) { best=score; slot.gGoal=g; slot.gOpen=reach }
		}
	}
}

function aiGhostThink(s,a,id) {
	const slot=aiSlot(s,a,id),p=s.pl[id],len=2 * (s.cols + 1) + 2 * (s.rows + 1),t=aiRimT(s,p.x,p.y)
	slot.gx=0
	slot.gy=0
	slot.push=false
	// Le choix coûte une marche par cible et par bord : refait tous les AI_GHOST_EVERY pas, la course à chaque pas.
	if (!(a.frame < slot.gNext)) {
		aiGhostChoose(s,a,id,slot,t,len)
		slot.gNext=a.frame + AI_GHOST_EVERY
	}
	const goal=slot.gGoal,open=slot.gOpen === true
	if (!(goal >= 0)) return
	const fwd=(goal - t + len) % len,dir=fwd <= len / 2 ? 1 : -1
	if (mMin(fwd,len - fwd) <= AI_RIM_ALIGN) {
		// Aligné : A en front montant, un pas sur deux ; le mode tient le rechargement.
		if (open) slot.push=(a.frame + id) % 2 === 0
		return
	}
	const W1=s.cols + 1,H1=s.rows + 1,starts=[0,W1,W1 + H1,2 * W1 + H1,len]
	const side=t < W1 ? 0 : t < W1 + H1 ? 1 : t < 2 * W1 + H1 ? 2 : 3
	slot.gx=AI_RIM_TANGENT[side][0] * dir
	slot.gy=AI_RIM_TANGENT[side][1] * dir
	// Près d'un coin, la croix pousse aussi le long du bord suivant (l'arcade la projette sur le bord du moment,
	// l'aventure recolle au plus proche), sinon il resterait collé au coin.
	if ((dir > 0 && starts[side + 1] - t < 1) || (dir < 0 && t - starts[side] < 1)) {
		const next=AI_RIM_TANGENT[dir > 0 ? (side + 1) % 4 : (side + 3) % 4]
		slot.gx+=next[0] * dir
		slot.gy+=next[1] * dir
	}
}

function aiRtStep(s,a,id,lvl) {
	const slot=aiSlot(s,a,id),p=s.pl[id]
	// Coop : touché, il quitte le terrain le temps de revenir (s.adv.away) sans rien préparer, sinon il presserait A au
	// retour pour un but choisi d'où il était tombé.
	// Plongé (Puits, 2.11.1) : il attend l'étage suivant, comme sorti.
	const away=rulCoop(s) && (!!s.adv.away && s.adv.away[id] > 0 || !!(p && p.dove))
	if (!p || away || (!p.alive && !p.ghost)) {
		slot.goal=-1; slot.tc=-1; slot.bomb=false; slot.push=false
		return
	}
	// Gel des acteurs (a.hitstop, SDK v1.10) : figé, il ne décide rien et redécide au premier pas dégelé (la cour a pu
	// bouger). NOTE 2026-12 : 6 pas de gel au plus, sous AI_MARGIN_STEPS : une fuite lancée tient.
	if (aiFrozen(a,id)) { slot.next=a.frame + 1; return }
	if (p.ghost) { aiGhostThink(s,a,id); return }
	if (a.frame >= slot.next) {
		aiRtDecide(s,a,id,lvl)
		slot.next=a.frame + mMax(1,mRound(AI_REACT_MS[lvl] * FPS / 1000))
		slot.tc=-1
	}
	aiRtFollow(s,a,id)
}

// ----- Revenant du Plateau (avenant A7) -----
// s.plaGhost[id] = { t (abscisse d'arcRimPos), cd (tours de recharge), used, by } : la croix avance d'un pas sur le
// bord (4 au plus), A lance, B finit le tour.
const AI_PLA_GHOST_STEPS=4,AI_PLA_GHOST_CELLS=3

function aiPlaGhost(s,id) {
	const G=s.v === 'plateau' && s.plaGhost ? s.plaGhost[id] : null
	return G && s.pl[id] && !s.pl[id].alive ? G : null
}

// Case où tomberait le pétard fantôme lancé du point t : la première libre à 3 cases au plus du liseré, -1 refusé.
function aiPlaGhostLand(s,t) {
	const pos=arcRimPos(s,t),inward=AI_RIM_INWARD[pos[2]]
	let c=mMax(0,mMin(s.cols - 1,mRound(pos[0])))
	let r=mMax(0,mMin(s.rows - 1,mRound(pos[1])))
	for (let k=0; k < AI_PLA_GHOST_CELLS && terIn(s,c,r); k++) {
		if (terFree(s,c,r)) return terIdx(s,c,r)
		c+=inward[0]
		r+=inward[1]
	}
	return -1
}

// Adversaires pris par le souffle (portée 1) du pétard fantôme lancé du point t ; -1 si un coéquipier l'est (feu ami :
// jamais, même au hasard du niveau 1).
function aiPlaGhostHits(s,a,id,t) {
	const land=aiPlaGhostLand(s,t)
	if (land < 0) return 0
	const cells=aiBlastAt(s,land,1)
	let n=0
	for (let k=0; k < s.pl.length; k++) {
		const q=s.pl[k]
		if (k === id || !q || !q.alive || q.ghost || !cells.includes(terIdx(s,q.c,q.r))) continue
		if (aiMate(a,id,k)) return -1
		n+=1
	}
	return n
}

// Plan d'un revenant, comme aiGhostChoose : vers le point du liseré d'où le lancer prend un vivant aligné, lancer s'il
// l'atteint ce tour-ci ; au hasard au niveau 1.
function aiPlateauGhost(s,a,id,lvl) {
	const G=aiPlaGhost(s,id),len=2 * (s.cols + 1) + 2 * (s.rows + 1)
	const t0=typeof G.t === 'number' ? ((mRound(G.t) % len) + len) % len : 0,ready=!(G.cd > 0)
	let goal=t0,fire=false
	if (lvl <= 1) {
		goal=(t0 + a.randInt(-AI_PLA_GHOST_STEPS,AI_PLA_GHOST_STEPS) + len) % len
		fire=ready && aiPlaGhostLand(s,goal) >= 0 && aiPlaGhostHits(s,a,id,goal) >= 0
	} else {
		let best=AI_NEVER
		for (let u=0; u < len; u++) {
			const hits=aiPlaGhostHits(s,a,id,u)
			if (hits <= 0) continue
			const fwd=(u - t0 + len) % len,run=mMin(fwd,len - fwd),now=ready && run <= AI_PLA_GHOST_STEPS
			const score=(now ? 0 : 1000) - 10 * hits + run
			if (score < best) { best=score; goal=u; fire=now }
		}
		// Aucun vivant à portée : vers le bord le plus proche d'un vivant, pour un autre tour.
		let near=best === AI_NEVER ? AI_NEVER : -1
		for (let k=0; k < s.pl.length && near >= 0; k++) {
			const q=s.pl[k]
			if (!aiFoe(s,a,id,k) || !q || !q.alive || q.ghost) continue
			const gaps=[q.r,s.cols - 1 - q.c,s.rows - 1 - q.r,q.c]
			for (let side=0; side < gaps.length; side++) {
				const u=aiRimGoal(s,side,q.c,q.r),fwd=(u - t0 + len) % len
				const score=100 * gaps[side] + mMin(fwd,len - fwd)
				if (score < near) { near=score; goal=u }
			}
		}
	}
	const plan=[],fwd=(goal - t0 + len) % len,dir=fwd <= len / 2 ? 1 : -1
	const n=mMin(AI_PLA_GHOST_STEPS,dir > 0 ? fwd : len - fwd)
	for (let k=0; k < n; k++) {
		const side=arcRimPos(s,(t0 + dir * k + len) % len)[2],v=AI_RIM_TANGENT[side]
		for (let d=0; d < DIRS.length; d++) if (DIRS[d][0] === v[0] * dir && DIRS[d][1] === v[1] * dir) plan.push(d)
	}
	if (fire) plan.push(AI_ACT_BOMB)
	plan.push(AI_ACT_END)
	return plan
}

// Plateau : seul le robot dont c'est le tour réfléchit, puis rejoue son plan ; à chaque tour, fiche remise à zéro. Un
// revenant (A7) fait son plan d'un coup, rejoué comme celui d'un vivant.
function aiPlateauStep(s,a,id,lvl,bars) {
	const slot=aiSlot(s,a,id),t=a.turn,ghost=aiPlaGhost(s,id)
	const mine=t && t.player && t.player.id === id && !t.resolving && s.phase === PH_PLAY && (s.pl[id].alive || !!ghost)
	if (!mine) {
		slot.think=0
		// Plan d'un tour fini oublié : bot est appelé avant update, il appuierait encore au tour suivant.
		if (!(t && t.player && t.player.id === id)) { slot.plan=[]; slot.prev=null; slot.intent='' }
		return
	}
	if (slot.turn !== t.number) {
		Object.assign(slot,{ turn: t.number,plan: [],i: 0,sims: 0,best: -1,seqs: [],vis: [],sum: [],prev: null,
			wait: 0,steps: 0,again: false,think: 0.01 })
	}
	if (slot.plan.length > 0) aiPlateauTrack(s,a,id,lvl,bars)
	else if (!ghost) aiPlateauThink(s,a,id,lvl,bars)
	else {
		slot.plan=aiPlateauGhost(s,a,id,lvl)
		slot.intent=slot.plan.includes(AI_ACT_BOMB) ? 'viser' : ''
		aiPlanGo(slot)
	}
}

// Appelée par update à chaque pas (DESIGN §11.2) : toute la recherche vit ici, dans s.ai.
function aiThink(s,a) {
	// Choix de la cour suivante (Tournée) : un humain choisit.
	if (aiPick(s)) return
	// Vote (idées 27, 28, 30) : chaque robot tire sa carte une fois par vote, au hasard du jeu (jamais le sien), oubliée
	// hors vote. Règle du module aventure : un robot ne vote que si aucun humain n'est connecté.
	const vote=aiVote(s),abstain=!vote || a.players.some((q)=>!q.bot && a.connected(q))
	for (let id=0; id < a.players.length; id++) {
		if (aiLevel(a,id) === 0) continue
		const slot=aiSlot(s,a,id)
		if (abstain) slot.vote=-1
		else if (!(slot.vote >= 0)) slot.vote=a.randInt(0,vote.cards.length - 1)
	}
	if (vote) return
	let bars=null
	for (let id=0; id < a.players.length && id < s.pl.length; id++) {
		const lvl=aiLevel(a,id)
		if (lvl === 0) continue
		if (s.v !== 'plateau') { aiRtStep(s,a,id,lvl); continue }
		if (bars === null) bars=rulBarCells(s)
		aiPlateauStep(s,a,id,lvl,bars)
	}
}

// ----- Tournée des cours (Q3) et votes de l'équipe (idées 27, 28, 30) -----

// Pause du choix en cours ou null.
function aiPick(s) {
	return s.v === 'arcade' && s.arc && s.arc.pick ? s.arc.pick : null
}

// Vote ouvert (s.vote : cards, cur, pick, t, max, won) ou null ; fini dès que won est posé.
function aiVote(s) {
	const V=s.vote
	return V && isArr(V.cards) && V.cards.length > 0 && isArr(V.cur) && !(V.won >= 0) ? V : null
}

// Entrée d'un robot qui vote : la croix mène son curseur à sa carte d'un cran tous les AI_VOTE_GAP pas (relâchée entre
// deux : un cran par geste), puis A un pas sur deux après AI_VOTE_WAIT pas ; vote posé, il ne touche à rien.
function aiVoteInput(V,slot,id) {
	const out={ x: 0,y: 0,a: false,b: false },n=V.cards.length,want=slot ? slot.vote : -1,k=V.cur[id]
	if (!(want >= 0) || !(k >= 0) || (isArr(V.pick) && V.pick[id] === want)) return out
	const t=(V.max || 0) - (V.t || 0)
	if (t < AI_VOTE_GAP) return out
	if (k !== want) {
		if (t % AI_VOTE_GAP === 0) out.x=(want - k + n) % n <= n / 2 ? 1 : -1
		return out
	}
	out.a=t >= AI_VOTE_WAIT && t % 2 === 0
	return out
}

// Appelée par bot (DESIGN §11.2) : lit la fiche d'aiThink, ne modifie rien.
function aiInput(s,p,a) {
	const neutral={ x: 0,y: 0,a: false,b: false },slot=s.ai[p.id],me=s.pl[p.id]
	// Un vote peut s'ouvrir hors manche (début de l'Aventure) : avant le test de phase.
	const vote=aiVote(s)
	if (vote) return aiVoteInput(vote,slot,p.id)
	// Figé (a.hitstop) : manette au neutre, pour qu'un appui décidé avant le gel soit un front neuf après.
	if (!me || s.phase !== PH_PLAY || aiFrozen(a,p.id)) return neutral
	// NOTE 2026-12 (Q3, retouche d) : seul un humain présent reçoit la pause du choix de la cour, les robots attendent.
	if (aiPick(s) || !slot) return neutral
	if (s.v === 'plateau') {
		const t=a.turn
		if (!t || !t.player || t.player.id !== p.id || slot.turn !== t.number) return neutral
		if (!slot.plan || slot.i >= slot.plan.length || slot.wait > 0 || slot.prev === null || me.anim > 0) return neutral
		// Pas en cours ou commandes en attente : un appui pendant une glissade poserait le pétard en chemin, pas là où le
		// plan l'a pesé.
		if (s.plaMove || (s.plaQueue && s.plaQueue.length > 0)) return neutral
		if (slot.idle % 4 >= 2) return neutral
		const act=slot.plan[slot.i],d=act < AI_ACT_BOMB ? DIRS[act] : [0,0]
		return { x: d[0],y: d[1],a: act === AI_ACT_BOMB,b: act === AI_ACT_END }
	}
	// NOTE 2026-12 : en temps réel, B n'a plus d'action (controls 'dpad+a') ; le revenant lance par A.
	if (me.ghost) return { x: slot.gx || 0,y: slot.gy || 0,a: slot.push === true,b: false }
	if (!me.alive) return neutral
	return aiRtSteer(s,me,slot)
}

// Croix vers le centre de la case visée : s'aligner sur l'axe de la case courante, puis avancer ; près du but, la
// lâcher pour ne pas osciller.
function aiRtSteer(s,me,slot) {
	const out={ x: 0,y: 0,a: slot.bomb === true,b: false }
	// Poussée décidée : la croix va contre le pétard tant qu'il y est, immobile, et le pas qui bute le pousse (plus de B,
	// NOTE 2026-12) ; parti, le robot reprend sa route sans le suivre.
	if (slot.push === true && slot.pushDir >= 0) {
		const bi=rulBombAt(s,me.c + DIRS[slot.pushDir][0],me.r + DIRS[slot.pushDir][1])
		if (bi >= 0 && !s.bombs[bi].vx && !s.bombs[bi].vy) { out.x=DIRS[slot.pushDir][0]; out.y=DIRS[slot.pushDir][1]; return out }
	}
	if (slot.tc < 0) return out
	const near=mMax(AI_STEER_MIN,me.speed / FPS * AI_STEER_FRAC),dx=slot.tc - me.x,dy=slot.tr - me.y
	if (mAbs(dx) > near) {
		if (mAbs(me.y - me.r) > AI_CENTER_EPS) out.y=me.r > me.y ? 1 : -1
		else out.x=dx > 0 ? 1 : -1
	} else if (mAbs(dy) > near) {
		if (mAbs(me.x - me.c) > AI_CENTER_EPS) out.x=me.c > me.x ? 1 : -1
		else out.y=dy > 0 ? 1 : -1
	}
	return out
}

// ===== Dessin (DESIGN §1, §9) : tout draw, en rendu plat (SPEC §6.1), qui lit l'état sans l'écrire (A8) =====
// NOTE 2026-11 : coût au validateur : caractère de texte 9 à 30 µs, g.tag 200 µs, rectangle 0,4 µs : formes simples,
// peu de traits, texte pour les seuls chiffres et pseudos utiles.

// Proportions, en fraction de case (pétardier, pétard, objet) : lisibles de 13 px (8 joueurs) à 21 px (Plateau à 2).
const DRW_BODY_RX=0.4,DRW_BODY_RY=0.34,DRW_BOMB_R=0.34,DRW_ITEM_R=0.34,DRW_SHADOW_DX=0.09
const DRW_WHITE='#ffffff',DRW_NIGHT='#151a33',DRW_RIM='#1d2347',DRW_RIM2='#343e78',DRW_SOOT='#3a3d4f'
// Liseré en piste : épaisseur de la bordure claire, longueur d'un tiret en fraction de case.
const DRW_TRACK_EDGE=0.7,DRW_TRACK_DASH=0.45,DRW_SPARK_HZ=9
const DRW_FLOAT=1.6,DRW_BLINK=3.4,DRW_FLAME_T=rulSteps(FLAME_SECONDS)
const DRW_FUSE_REF=rulSteps(FUSE_RT)
// NOTE 2026-12 (décision 7) : contours de 0,4 px (2,3 px à 1080 p) d'une teinte sombre du sujet, et non 4 px presque
// noirs ; ombres opaques : semi-transparentes, elles faisaient une étoile sombre à chaque coin de case.
const DRW_LINE=0.4,DRW_EDGE_MIX=0.6,DRW_DROP='#171c3a'
// Palette dont le dessin tire des teintes (drwMix ne lit que des #rrggbb) : égale à `palette` (90-jeu.js), comme FX_HEX.
const DRW_HEX=Object.assign({},FX_HEX,{ night: '#151a33',pave: '#262d55',shadow: '#0b0e1f',bomb: '#2a1838',
	column: '#4e5a9c',capital: '#7484d6',crate: '#c98a4b',crate2: '#8d6134',fire2: '#fae4a8',iron: '#9aa7b8',
	trap: '#e2584f' })

function drwRgb(hex) {
	const n=parseInt(String(hex).slice(1,7),16)
	if (String(hex).charAt(0) !== '#' || !isFinite(n)) return [255,255,255]
	return [(n >> 16) & 255,(n >> 8) & 255,n & 255]
}

function drwHex(color) {
	return String(color).charAt(0) === '#' ? color : DRW_HEX[color] || DRW_HEX.ink
}

// Contour : la couleur assombrie vers la nuit, lue dans des tables figées au chargement (DRW_EDGE_OF), sauf joueurs.
// NOTE 2026-12 : drwMix prenait 28 % du dessin à 8 (profil du 2026-12-12) ; une mémoire remplie en partie est refusée (A3).
function drwEdge(color) {
	return DRW_EDGE_OF[color] || drwMix(drwHex(color),DRW_HEX.night,DRW_EDGE_MIX)
}

function drwTints(t,toward) {
	const out={}
	for (const k in DRW_HEX) out[k]=drwMix(DRW_HEX[k],toward,t)
	for (const k in THEME_CRATE) for (let j=0; j < 2; j++) out[THEME_CRATE[k][j]]=drwMix(THEME_CRATE[k][j],toward,t)
	return out
}
const DRW_EDGE_OF=drwTints(DRW_EDGE_MIX,'#151a33')
// Reflet clair d'un jeton d'objet (drwItem).
const DRW_HI_OF=drwTints(0.6,'#ffffff')
// Brins clairs de l'osier (drwCrate, marais).
const DRW_MID_OF=drwTints(0.3,'#ffffff')
// Mortier gris chaud des briques, assez sombre pour que la brique reste la teinte du décor.
const DRW_MORTAR='#a99a8c'

function drwMix(c1,c2,t) {
	const p=drwRgb(c1),q=drwRgb(c2)
	let out='#'
	for (let k=0; k < 3; k++) {
		const v=mMax(0,mMin(255,mRound(p[k] + (q[k] - p[k]) * t)))
		out+=(v < 16 ? '0' : '') + v.toString(16)
	}
	return out
}

function drwShade(g,x,y,rx,ry) {
	g.ellipse(x,y,rx,ry,DRW_DROP)
}

// Plaque à l'opacité k, puis retour à l'opaque.
function drwVeil(g,k,x,y,w,h,color,r) {
	g.alpha(k)
	g.rect(x,y,w,h,color,r)
	g.alpha(1)
}

// Arc depuis le haut, sur la fraction frac du cercle.
function drwGauge(g,x,y,r,frac,color,w) {
	g.arc(x,y,r,-Math.PI / 2,-Math.PI / 2 + Math.PI * 2 * frac,color,w)
}

// Centre d'un pétard, monstre ou boss : position glissée (x, y), sinon sa case.
function drwObjX(v,o) {
	return terCellX(v.L,isFinite(o.x) ? o.x : o.c)
}

function drwObjY(v,o) {
	return terCellY(v.L,isFinite(o.y) ? o.y : o.r)
}

// Disque à l'opacité k, puis retour à l'opaque.
function drwDisc(g,k,x,y,r,color) {
	g.alpha(k)
	g.circle(x,y,r,color)
	g.alpha(1)
}

// Couleur du joueur id, ou def s'il n'existe pas.
function drwColor(a,id,def) {
	return a.players[id] ? a.players[id].color : def
}

// Centre à l'écran de la case d'indice i, [x, y].
function drwAt(s,v,i) {
	const c=i % s.cols
	return [terCellX(v.L,c),terCellY(v.L,(i - c) / s.cols)]
}

// Places à dessiner : celles qui ont un joueur et un pétardier.
function drwSeats(s,a) {
	return mMin(a.players.length,s.pl.length)
}

// Pseudo coupé à DRW_NAME_CHARS, sans blancs autour.
function drwNick(pl) {
	return String(pl.name || '').slice(0,DRW_NAME_CHARS).trim()
}

// Q2-11, Y1 et Y2 (SDK v1.10) : tout texte passe par drwText, en taille 0,65 au moins (4,55 px, 26 px en 1080 p ;
// Y1 : 4,4) ; entré dans le cadre de 5 % (16 px de côté, 9 en haut et en bas), il glisse dedans, entier.
// NOTE 2026-12 : faute de place, l'appelant coupe ou passe au pictogramme.
const DRW_TXT_MIN=0.65,DRW_SAFE_X0=16,DRW_SAFE_X1=304,DRW_SAFE_Y0=9,DRW_SAFE_Y1=171
// Options courantes de drwText, partagées (il ne les modifie pas).
const DRW_MIN={ size: DRW_TXT_MIN },DRW_MIN_C={ size: DRW_TXT_MIN,align: 'center' }

// Q1-8 (SPEC §23.2, F14) : a.motion, lu dans draw seul, règle flottement, respiration, chevrons, pulsations et zoom ;
// à 0 tout est immobile. drwOn : clignote à 3 Hz au plus, fixe à 0. Une illustration (85-art) sans a.motion : 1.
function drwMo(a) {
	return a.motion >= 0 ? a.motion : 1
}
function drwOn(a,hz,ph) {
	return !(drwMo(a) > 0) || mFloor(a.t * 2 * mMin(3,hz) + (ph || 0)) % 2 === 0
}

// o : options, ou un nombre seul pour { size } (la forme la plus courante) ; drwTextC centre.
function drwText(g,str,x,y,color,o) {
	const t=String(str)
	if (!t) return
	if (typeof o === 'number') o={ size: o }
	const size=mMax(DRW_TXT_MIN,(o && o.size) || 1),align=(o && o.align) || 'left'
	const w=(t.length * 6 - 1) * size,x0=align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
	let dx=0
	if (x0 < DRW_SAFE_X0) dx=DRW_SAFE_X0 - x0
	else if (x0 + w > DRW_SAFE_X1) dx=DRW_SAFE_X1 - x0 - w
	const yy=mMax(DRW_SAFE_Y0,mMin(DRW_SAFE_Y1 - 7 * size,y))
	g.text(t,x + dx,yy,color,{ size: size,align: align })
}

function drwTextC(g,str,x,y,color,size) {
	drwText(g,str,x,y,color,{ size: size,align: 'center' })
}

// Q2-11 : chiffre sur la cour (mèche, pierres), cerné de sombre pour se lire sur tout sol.
function drwTextRim(g,str,x,y,color,o) {
	const k=mMax(DRW_TXT_MIN,(o && o.size) || 1) * 0.55
	for (let d=0; d < 4; d++) drwText(g,str,x + DIRS[d][0] * k,y + DIRS[d][1] * k,'shadow',o)
	drwText(g,str,x,y,color,o)
}

function drwView(s,a) {
	const L=terLayout(s,a),n=s.cols * s.rows,fl=new Array(n).fill(-1)
	for (let k=0; k < s.flames.length; k++) {
		const f=s.flames[k]
		if (terIn(s,f.c,f.r)) fl[terIdx(s,f.c,f.r)]=k
	}
	// Pierres en train de tomber : drwEffects les dessine en chute, drwBlocks les laisse de côté.
	const fall=[]
	for (let k=0; k < s.fx.length; k++) {
		const f=s.fx[k]
		if (f.k === 'stone' && terIn(s,f.x,f.y)) fall.push(terIdx(s,f.x,f.y))
	}
	const v={ L: L,cell: L.cell,fl: fl,fall: fall,lead: drwLeader(s,a),turn: drwTurnId(s),big: drwBigLeft(s) > 0 }
	v.hud=drwHudLayout(s,a,v)
	return v
}

// NOTE 2026-11 : joueur du tour en phase de jeu seule : aux enjeux le tour du SDK tourne à vide, à la résolution les
// pétards parlent.
function drwTurnId(s) {
	if (s.v !== 'plateau' || s.phase !== PH_PLAY || !(s.plaCur >= 0) || !s.pl[s.plaCur]) return -1
	return s.plaCur
}

// NOTE 2026-11 : en Arcade, la couronne est une cible (A9) : lue dans s.arc.crown, comme la prime comptée.
function drwLeader(s,a) {
	if (s.v === 'arcade') return s.arc && s.arc.crown >= 0 && s.pl[s.arc.crown] ? s.arc.crown : -1
	let best=-1
	let most=0
	let tie=false
	for (let id=0; id < a.players.length; id++) {
		// NOTE 2026-11 : au Plateau, l'ordre de survie fait foi ; un sorti perd la couronne.
		if (s.v === 'plateau' && (!s.pl[id] || !s.pl[id].alive)) continue
		const v=a.score(id)
		if (v > most) { most=v; best=id; tie=false } else if (v === most && v > 0) tie=true
	}
	return tie ? -1 : best
}

function drwAll(s,g,a) {
	g.clear('night')
	if (!s || !s.grid || !(s.cols > 0) || !(s.rows > 0)) { g.rect(0,a.top,a.W,a.H - a.top,'night'); return }
	const v=drwView(s,a)
	drwBackdrop(s,g,a,v)
	// A8 : au coup de grâce, seule la cour se resserre ; panneaux, compteur et tableaux restent hors de la pile.
	const slow=drwSlow(s,a,v)
	if (slow) { g.push(); g.translate(slow.tx,slow.ty); g.scale(slow.z) }
	drwFloor(s,g,a,v)
	drwSas(s,g,a,v,0)
	drwSqueeze(s,g,a,v)
	drwBelts(s,g,a,v)
	drwBlocks(s,g,a,v)
	drwSas(s,g,a,v,1)
	drwItems(s,g,a,v)
	drwDecree(s,g,a,v)
	if (s.pit) drwPitFloor(s,g,a,v)
	drwStoneShadows(s,g,a,v)
	drwDropTargets(s,g,a,v)
	drwPortalWarn(s,g,a,v)
	if (v.turn >= 0) drwReach(s,g,a,v)
	drwCross(s,g,a,v)
	drwFlames(s,g,a,v)
	drwThread(s,g,a,v)
	drwBombs(s,g,a,v)
	if (drwAdv(s)) drwMonsters(s,g,a,v)
	if (s.pit) drwConvoy(s,g,a,v)
	drwRevive(s,g,a,v)
	drwSideMarks(s,g,a,v,0)
	drwPlayers(s,g,a,v)
	drwSideMarks(s,g,a,v,1)
	drwGather(s,g,a,v)
	drwWinFire(s,g,a,v)
	drwBanner(s,g,a,v)
	drwMalus(s,g,a,v)
	drwIntents(s,g,a,v)
	drwSeatFlags(s,g,a,v)
	drwEffects(s,g,a,v)
	drwLot2Fx(s,g,a,v)
	drwCurtain(s,g,a,v)
	drwBlame(s,g,a,v)
	drwReplay(s,g,a,v)
	drwRivals(s,g,a,v)
	// NOTE 2026-11 : pas de pseudos sous les tableaux, ils dépassaient du cadre (B6).
	if (s.phase !== PH_STAKES && s.phase !== PH_BILAN && s.phase !== PH_OVER) drwTags(s,g,a,v)
	drwFuseDigits(s,g,a,v)
	drwStoneShadows(s,g,a,v,true)
	drwWhere(s,g,a,v)
	if (slow) { g.pop(); drwSlowBands(g,a,slow.band) }
	drwDuelNames(s,g,a,v)
	// NOTE 2026-12 (décision 8) : colonnes (drwHud) dans les quatre modes ; la cour ne garde que pseudos, pétards et
	// grands événements.
	drwHud(s,g,a,v)
	drwLastCall(s,g,a,v)
	drwPickFlights(s,g,a,v)
	if (s.v === 'plateau') drwSens(s,g,a,v)
	if (s.v === 'arcade') drwBigCount(s,g,a,v)
	if (s.pit) drwPitCard(s,g,a,v)
	if (s.v === 'arcade' && s.arc && s.arc.pick) drwCourPick(s,g,a,s.arc.pick)
	if (drwAdv(s) && s.adv && s.adv.medals && s.adv.medals.t > 0) drwMedal(g,a,s.adv.medals)
	if (s.v === 'arcade') drwRulePlate(s,g,a)
	if (s.vote) drwVote(s,g,a)
	if (s.phase === PH_STAKES) drwStakes(s,g,a)
	else if (s.phase === PH_BILAN || s.phase === PH_OVER) drwBilan(s,g,a)
}

// A8 : coup de grâce (s.arc.slow, s.plaSlow : { t, c, r }) : zoom jusqu'à SLOW_ZOOM, bandes noires au premier tiers.
// NOTE 2026-11 : centre ramené dans la zone utile, jamais de bord vide.
function drwSlow(s,a,v) {
	const sl=gameSlow(s)
	if (!sl || !(sl.t > 0) || !terIn(s,sl.c,sl.r)) return null
	const full=s.v === 'plateau' ? PLA_SLOW : rulSteps(SLOW_SECONDS)
	const e=1 - Math.pow(1 - mMin(1,3 * a.clamp(1 - sl.t / full,0,1)),2),z=1 + (SLOW_ZOOM - 1) * e * drwMo(a)
	// NOTE 2026-11 (F9) : centré sur la victime, le zoom sortait le vainqueur de l'écran (« BARTH ») : milieu des deux.
	const w=sl.winner >= 0 && s.pl[sl.winner] ? s.pl[sl.winner] : null,vx=terCellX(v.L,sl.c)
	const vy=terCellY(v.L,sl.r),fx=a.clamp(w ? (vx + drwPX(s,v,w)) / 2 : vx,0,a.W)
	const fy=a.clamp(w ? (vy + drwPY(s,v,w)) / 2 : vy,a.top,a.H)
	return { z: z,tx: fx * (1 - z),ty: fy * (1 - z),band: DRW_SLOW_BAND * e }
}

const DRW_SLOW_BAND=10,DRW_BLACK='#000000'

function drwSlowBands(g,a,h) {
	if (!(h >= 0.5)) return
	g.rect(0,a.top,a.W,h,DRW_BLACK)
	g.rect(0,a.H - h,a.W,h,DRW_BLACK)
}

// A8 : FACE A FACE : pseudos en grand, « VS », puis glissement vers leur g.tag. s.arc.duel, s.plaDuel : pas restants
// (nombre ou { t }) ; un simple drapeau ne montre rien.
function drwDuelNames(s,g,a,v) {
	const d=s.v === 'arcade' ? s.arc && s.arc.duel : s.v === 'plateau' ? s.plaDuel : null
	const t=typeof d === 'number' ? d : d ? d.t : 0
	if (!(t > 0) || s.phase !== PH_PLAY) return
	const ids=[]
	for (let id=0; id < drwSeats(s,a); id++) {
		if (s.pl[id] && s.pl[id].alive && !drwIsGhost(s,id)) ids.push(id)
	}
	if (ids.length !== 2) return
	if (drwPX(s,v,s.pl[ids[0]]) > drwPX(s,v,s.pl[ids[1]])) ids.reverse()
	const u=a.clamp(1 - t / rulSteps(DUEL_NAMES_SECONDS),0,1),k=u < 0.75 ? 0 : (u - 0.75) / 0.25
	// NOTE 2026-11 : au dernier tiers, sous l'annonce FACE A FACE du SDK.
	const cy=v.L.y + v.L.h * 0.72 - 6
	if (k < 0.5) drwTextC(g,'VS',v.L.x + v.L.w / 2,cy + 2,'band',1.2)
	for (let n=0; n < 2; n++) {
		const p=s.pl[ids[n]],pl=a.players[ids[n]],name=String(pl.name || '').slice(0,DRW_NAME_CHARS)
		const size=1.6 - 0.6 * k,w=(name.length * 6 - 1) * size,x0=v.L.x + v.L.w * (n === 0 ? 0.25 : 0.75)
		// G2, F9 : pseudo d'un pétardier du bord entier à l'écran, hors du bandeau.
		const x=a.clamp(x0 + (drwPX(s,v,p) - x0) * k,w / 2 + 3,a.W - w / 2 - 3)
		const y=a.clamp(cy + (drwPY(s,v,p) - v.cell * TAG_DY - 2 - cy) * k,a.top + 3,a.H - 7 * size - 3)
		drwVeil(g,0.8,x - w / 2 - 3,y - 2,w + 6,7 * size + 4,'shadow',3)
		drwTextC(g,name,x,y,pl.color,size)
	}
}

// A11 : un pétard filant vers un passage proche allume sa sortie à la couleur du pousseur (E11).
function drwPortalWarn(s,g,a,v) {
	if (!isArr(s.portals) || !s.portals.length || !drwOn(a,3)) return
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (!(b.vx || b.vy) || !(b.kick >= 0) || !a.players[b.kick]) continue
		const c0=mRound(isFinite(b.x) ? b.x : b.c),r0=mRound(isFinite(b.y) ? b.y : b.r)
		for (let d=0; d <= 2; d++) {
			const c=c0 + Math.sign(b.vx || 0) * d,r=r0 + Math.sign(b.vy || 0) * d
			if (!terIn(s,c,r)) break
			const o=terPortalExit(s,c,r)
			if (!(o >= 0)) continue
			const q=drwAt(s,v,o)
			g.ring(q[0],q[1],v.cell * 0.52,a.players[b.kick].color,mMax(1,v.cell * 0.1))
			break
		}
	}
}

// A12 : cible rouge à 3 Hz où tombera le pétard d'une dalle-canon (s.drops : { i, t }).
function drwDropTargets(s,g,a,v) {
	if (!isArr(s.drops) || !s.drops.length || !drwOn(a,3)) return
	const cs=v.cell,w=mMax(1,cs * 0.08)
	for (let k=0; k < s.drops.length; k++) {
		const i=s.drops[k] ? s.drops[k].i : -1
		if (!(i >= 0 && i < s.cols * s.rows)) continue
		const q=drwAt(s,v,i),x=q[0],y=q[1]
		g.ring(x,y,cs * 0.4,'trap',w)
		g.rect(x - cs * 0.3,y - w / 2,cs * 0.6,w,'trap')
		g.rect(x - w / 2,y - cs * 0.3,w,cs * 0.6,'trap')
	}
}

// Prime (A9) lue dans ARC_BOUNTY, que compte arcBounty : une seule vérité. NOTE 2026-12 (décision 8) : écrite au
// panneau du couronné ; sur la cour, la couronne seule le désigne.
const DRW_BOUNTY='PRIME ' + ARC_BOUNTY

// Bas d'un pseudo depuis son y ; crans essayés par drwFreeRow. NOTE 2026-12 (décision 8) : plus d'étiquette REVENANT
// sous le pseudo, doublon du panneau.
const DRW_TAG_LOW=4,DRW_TAG_TRIES=8

// Premier cran libre de 10 px pour un pseudo, en montant d'abord, dans [minY, maxY] ; sinon il reste. Bloc posé :
// { x, y, w, low }, de y - 4 à y + low (sans low, un pseudo). NOTE 2026-11 : l'ancienne boucle repartait du pseudo
// heurté, oscillait entre deux crans pris (Arcade à 8, 2026-11-30) et sortait par le bas l'étiquette d'un revenant (G2).
function drwFreeRow(placed,x,y,w,low,minY,maxY) {
	const free=(yy)=>{
		return placed.every((q)=>{
			const ql=q.low === undefined ? DRW_TAG_LOW : q.low
			return mAbs(q.x - x) >= (q.w + w) / 2 + 4 || yy - 4 >= q.y + ql + 1 || q.y - 4 >= yy + low + 1
		})
	}
	if (free(y)) return y
	for (let n=1; n <= DRW_TAG_TRIES; n++) {
		if (y - 10 * n >= minY && free(y - 10 * n)) return y - 10 * n
		if (y + 10 * n <= maxY && free(y + 10 * n)) return y + 10 * n
	}
	return y
}

// A7 : revenant du Plateau (s.plaGhost[id] : { t, cd, used, by }) ou null ; revenu en jeu, il n'en est plus un.
function drwPlaGhost(s,id) {
	if (s.v !== 'plateau' || !s.plaGhost) return null
	const p=s.pl[id],rec=s.plaGhost[id]
	return p && rec && !p.alive ? rec : null
}

// Revenant, quel que soit le mode : p.ghost (Arcade, Aventure) ou fiche du Plateau.
function drwIsGhost(s,id) {
	const p=s.pl[id]
	return !!p && (p.ghost === true || !!drwPlaGhost(s,id))
}

// Point du liseré d'un revenant du Plateau, [x, y] en cases (comme arcRimPos) ; null sinon.
function drwPlaRim(s,p) {
	const rec=s.v === 'plateau' ? drwPlaGhost(s,s.pl.indexOf(p)) : null
	if (!rec || !isFinite(rec.t)) return null
	return arcRimPos(s,((mRound(rec.t) % arcRimLen(s)) + arcRimLen(s)) % arcRimLen(s))
}

// A7 : id a noirci un revenant pas encore vengé (s.plaGhost[j].by).
function drwMarked(s,id) {
	if (s.v !== 'plateau' || !s.plaGhost) return false
	for (let j=0; j < s.pl.length; j++) if (j !== id && s.plaGhost[j] && s.plaGhost[j].by === id) return true
	return false
}

// A3 : drapeaux des places pendant la carte « MANCHE n ». NOTE 2026-11 : en première manche, que couvrent les enjeux,
// ils restent une seconde au départ.
function drwSeatFlags(s,g,a,v) {
	if (s.v !== 'arcade' || !(s.n === 0 || (a.round <= 1 && s.n < FPS))) return
	const cs=v.cell,fade=s.n === 0 ? 1 : 1 - s.n / FPS
	for (let id=0; id < s.pl.length; id++) {
		const p=s.pl[id],pl=a.players[id]
		if (!p || !pl || !p.alive || !isFinite(p.c) || !isFinite(p.r)) continue
		// NOTE 2026-11 : la carte du noyau assombrit le terrain : place cerclée, drapeau plus grand.
		const cx=terCellX(v.L,p.c),cy=terCellY(v.L,p.r),x=cx + cs * 0.28
		const wave=Math.sin(a.t * 5 + id) * cs * 0.05 * drwMo(a)
		// Rangée du haut : le drapeau pend sous la case, sous le pseudo (A3).
		const fy=p.r === 0 ? cy + cs * 0.05 : cy - cs * 0.95
		g.alpha(fade)
		g.ring(cx,cy,cs * 0.5,pl.color,mMax(1,cs * 0.09))
		g.rect(x,fy,mMax(1,cs * 0.08),cs * 0.9,'ink')
		g.rect(x + cs * 0.08,fy + wave,cs * 0.5,cs * 0.32,pl.color,cs * 0.05)
		g.alpha(1)
	}
}

// ===== Fond et sol =====
// NOTE 2026-12 (décision 7) : décor fixe ; étoiles et feu d'artifice des côtés bougeaient pour rien sous les colonnes.
function drwBackdrop(s,g,a,v) {
	const L=v.L,r=L.rim
	g.rect(L.x - r + 2,L.y - r + 3,L.w + 2 * r,L.h + 2 * r,DRW_DROP,4)
	// Décision du propriétaire (2026-11-29) : le liseré se lit comme la piste des revenants (bordure claire, un tiret
	// par case), non comme des joints de pierre.
	g.rect(L.x - r,L.y - r,L.w + 2 * r,L.h + 2 * r,DRW_RIM2,4)
	g.rect(L.x - r + DRW_TRACK_EDGE,L.y - r + DRW_TRACK_EDGE,L.w + 2 * r - 2 * DRW_TRACK_EDGE,
		L.h + 2 * r - 2 * DRW_TRACK_EDGE,DRW_RIM,4 - DRW_TRACK_EDGE)
	const dash=L.cell * DRW_TRACK_DASH
	for (let c=0; c < s.cols; c++) {
		const x=L.x + (c + 0.5) * L.cell - dash / 2
		g.rect(x,L.y - r / 2 - 0.4,dash,0.8,'capital')
		g.rect(x,L.y + L.h + r / 2 - 0.4,dash,0.8,'capital')
	}
	for (let rr=0; rr < s.rows; rr++) {
		const y=L.y + (rr + 0.5) * L.cell - dash / 2
		g.rect(L.x - r / 2 - 0.4,y,0.8,dash,'capital')
		g.rect(L.x + L.w + r / 2 - 0.4,y,0.8,dash,'capital')
	}
	g.rect(L.x - 1,L.y - 1,L.w + 2,L.h + 2,'shadow')
}

function drwFloor(s,g,a,v) {
	const L=v.L,cs=v.cell
	g.rect(L.x,L.y,L.w,L.h,'pave')
	for (let r=0; r < s.rows; r++) {
		for (let c=0; c < s.cols; c++) {
			const i=terIdx(s,c,r),x=L.x + c * cs,y=L.y + r * cs
			if ((c + r) % 2 === 1) g.rect(x,y,cs,cs,'pave2')
			const fl=s.floor[i]
			if (s.grid[i] === CELL_PILLAR || s.grid[i] === CELL_STONE) continue
			if (terIce(s,c,r)) {
				g.alpha(0.22)
				g.rect(x,y,cs,cs,'ice')
				g.alpha(0.5)
				if ((c * 3 + r) % 4 === 0) g.poly([[x + cs * 0.2,y + cs * 0.75],[x + cs * 0.55,y + cs * 0.2],[x + cs * 0.68,y + cs * 0.2],[x + cs * 0.33,y + cs * 0.75]],DRW_WHITE)
				g.alpha(1)
			}
			if (fl === FLOOR_PASSAGE) drwPortal(g,a,x + cs / 2,y + cs / 2,cs,drwClash(a,'portal') ? 'ice' : 'portal')
			else if (fl === FLOOR_TRAP) {
				g.rect(x + cs * 0.14,y + cs * 0.14,cs * 0.72,cs * 0.72,DRW_TRAP_DARK,cs * 0.12)
				g.circle(x + cs / 2,y + cs / 2,cs * 0.2,'trap')
				g.circle(x + cs / 2,y + cs / 2,cs * 0.09,DRW_TRAP_HOLE)
			} else if (fl === FLOOR_BAR) drwBar(s,g,c,r,x,y,cs)
			else if (fl === FLOOR_EXIT || drwIsHole(s,i)) drwExit(s,g,a,x + cs / 2,y + cs / 2,cs,i)
		}
	}
}

const DRW_TRAP_DARK='#863c42',DRW_TRAP_HOLE='#67333e',DRW_IRON_DARK='#5d6676',DRW_ICE_DARK='#7599b1'
const DRW_STONE_HI='#a7abbe',DRW_STONE_DARK='#5b6079'
// Facette d'ombre d'une pierre tombée (drwStoneBlock), entre stone et DRW_STONE_DARK.
const DRW_STONE_MID='#71768f'

function drwPortal(g,a,x,y,cs,tone) {
	g.circle(x,y,cs * 0.42,tone)
	g.circle(x,y,cs * 0.32,'night')
	g.alpha(0.55)
	g.circle(x,y,cs * (0.17 + 0.05 * drwMo(a) * Math.sin(a.t * 4)),tone)
	g.alpha(1)
	for (let k=0; k < 3; k++) {
		const ang=a.t * 2.5 + k * 2.094
		g.circle(x + Math.cos(ang) * cs * 0.25,y + Math.sin(ang) * cs * 0.25,cs * 0.05,'ink')
	}
}

function drwBar(s,g,c,r,x,y,cs) {
	const w=cs * 0.24,cx=x + cs / 2,cy=y + cs / 2
	if (terIn(s,c + 1,r) && s.floor[terIdx(s,c + 1,r)] === FLOOR_BAR) g.rect(cx,cy - w / 2,cs,w,'iron')
	if (terIn(s,c,r + 1) && s.floor[terIdx(s,c,r + 1)] === FLOOR_BAR) g.rect(cx - w / 2,cy,w,cs,'iron')
	g.rect(cx - w * 0.85,cy - w * 0.85,w * 1.7,w * 1.7,'iron',w * 0.4)
	g.circle(cx,cy,w * 0.38,DRW_IRON_DARK)
}

function drwExit(s,g,a,x,y,cs,i) {
	if (s.pit) { drwHole(s,g,a,x,y,cs,i); return }
	if (s.adv && s.adv.exitOpen) {
		g.glow(true)
		drwPortal(g,a,x,y,cs * 1.12,'band')
		g.glow(false)
		return
	}
	g.rect(x - cs * 0.4,y - cs * 0.4,cs * 0.8,cs * 0.8,'column',cs * 0.14)
	for (let k=0; k < 3; k++) g.rect(x - cs * 0.27 + k * cs * 0.21,y - cs * 0.3,cs * 0.1,cs * 0.6,'night')
}

// B5 : caisse ou passage à la teinte d'un joueur présent repasse au bois, ou à la glace. NOTE 2026-12 (décision 4) :
// par distance de couleur, non par égalité à des néons en dur, depuis que le jeu donne ses couleurs (theme.players).
const DRW_CLASH_DIST=100

function drwClash(a,color) {
	if (!color) return false
	const q=drwRgb(drwHex(color))
	for (let i=0; i < a.players.length; i++) {
		const p=drwRgb(drwHex(a.players[i].color))
		if (Math.hypot(p[0] - q[0],p[1] - q[1],p[2] - q[2]) < DRW_CLASH_DIST) return true
	}
	return false
}

// NOTE 2026-12 (décision 7) : blocs en deux teintes, contour sombre de leur couleur. NOTE 2026-12 (propriétaire,
// 2026-12-14) : chaque bloc montre sa matière, lue d'un coup d'œil sur une télé (drwCrate) : quelques aplats, jamais de
// trait clair et chaud (le feu) ni de croix (le souffle). Dessin seul : la règle ignore la matière. NOTE 2026-12 (2.12.1) :
// toutes les caisses d'un décor se ressemblent (tonneau retiré) : ce qui a l'air différent doit se comporter autrement.
function drwBlocks(s,g,a,v) {
	const L=v.L,cs=v.cell,own=THEME_CRATE[s.theme] || THEME_CRATE.bois
	const crate=s.theme !== 'bois' && drwClash(a,own[0]) ? THEME_CRATE.bois : own
	// Teinte qui heurte un joueur : brun du bois, mais la matière du décor reste.
	const mat=THEME_CRATE[s.theme] ? s.theme : 'bois'
	const d=cs * DRW_SHADOW_DX
	for (let r=0; r < s.rows; r++) {
		for (let c=0; c < s.cols; c++) {
			const cell=s.grid[terIdx(s,c,r)]
			// NOTE 2026-12 (2.11.1) : une herse fermée est un pilier pour les règles, pas pour l'œil (drwSas la dessine).
			if (cell === CELL_FLOOR || s.herse && s.herse[terIdx(s,c,r)] > 0) continue
			const x=L.x + c * cs + drwQuake(s,a,c,r,cs),y=L.y + r * cs
			g.rect(x + d,y + d * 1.4,cs,cs,DRW_DROP,cs * 0.14)
			if (cell === CELL_PILLAR) {
				// Idée 12 : chute en vagues (s.chute) ; glace = '*' d'une cour ou case hors parité.
				const q=s.chute > 0 ? drwFallAt(s,c,r) : 1
				if (q <= 0) continue
				g.alpha(q)
				drwPillar(g,x,y - (1 - q) * (1 - q) * cs * 2.5,cs,s.terrain && s.terrain.ice && !terIsPillarSpot(c,r,s,a))
				g.alpha(1)
			}
			else if (cell === CELL_STONE) { if (!v.fall.includes(terIdx(s,c,r))) drwStoneBlock(g,x,y,cs) }
			else if (drwChestAt(s,terIdx(s,c,r)) >= 0) drwChest(g,x,y,cs,s.chest,drwChestAt(s,terIdx(s,c,r)))
			else drwCrate(g,x,y,cs,crate,mat)
			// NOTE 2026-12 (2.12.1) : le joyau caché (rulArcTick) se voit sur sa caisse.
			if (cell === CELL_CRATE && s.loot && s.loot[terIdx(s,c,r)] === IT_JEWEL) drwTreasure(g,'gem',x + cs / 2,y + cs / 2,cs * 0.22)
			if (s.pit && cell === CELL_CRATE && drwIsHole(s,terIdx(s,c,r))) drwPlug(g,x,y,cs)
		}
	}
}

// Pilier à chapiteau : un liseré clair le dresse ; la glace porte un reflet en biais.
function drwPillar(g,x,y,cs,ice) {
	g.rect(x,y,cs,cs,ice ? DRW_ICE_DARK : 'column',cs * 0.12)
	g.rect(x + cs * 0.08,y + cs * 0.06,cs * 0.84,cs * 0.68,ice ? 'ice' : 'capital',cs * 0.1)
	if (ice) {
		g.poly([[x + cs * 0.22,y + cs * 0.62],[x + cs * 0.56,y + cs * 0.12],[x + cs * 0.7,y + cs * 0.12],
			[x + cs * 0.36,y + cs * 0.62]],DRW_WHITE)
		return
	}
	g.rect(x + cs * 0.16,y + cs * 0.1,cs * 0.68,cs * 0.1,DRW_HI_OF.capital,cs * 0.05)
	g.rect(x + cs * 0.12,y + cs * 0.82,cs * 0.76,cs * 0.06,DRW_EDGE_OF.column)
}

// Contour (edge, coins re), puis corps (fill, coins rf) rentré de DRW_LINE.
function drwRimRect(g,x,y,w,h,edge,re,fill,rf) {
	g.rect(x,y,w,h,edge,re)
	g.rect(x + DRW_LINE,y + DRW_LINE,w - 2 * DRW_LINE,h - 2 * DRW_LINE,fill,rf)
}

// Pierre tombée : facettes claire en haut à gauche, sombre en bas à droite, une fêlure, un éclat.
function drwStoneBlock(g,x,y,cs) {
	drwRimRect(g,x + cs * 0.03,y + cs * 0.03,cs * 0.94,cs * 0.94,DRW_STONE_DARK,cs * 0.16,'stone',cs * 0.14)
	g.poly([[x + cs * 0.12,y + cs * 0.12],[x + cs * 0.88,y + cs * 0.12],[x + cs * 0.66,y + cs * 0.4],
		[x + cs * 0.34,y + cs * 0.46],[x + cs * 0.12,y + cs * 0.7]],DRW_STONE_HI)
	g.poly([[x + cs * 0.88,y + cs * 0.4],[x + cs * 0.88,y + cs * 0.88],[x + cs * 0.3,y + cs * 0.88],
		[x + cs * 0.58,y + cs * 0.66]],DRW_STONE_MID)
	g.path([[x + cs * 0.34,y + cs * 0.46],[x + cs * 0.46,y + cs * 0.6],[x + cs * 0.42,y + cs * 0.76]],
		DRW_STONE_DARK,mMax(0.5,cs * 0.06))
	g.poly([[x + cs * 0.88,y + cs * 0.12],[x + cs * 0.88,y + cs * 0.3],[x + cs * 0.74,y + cs * 0.12]],DRW_STONE_DARK)
}

// Matière d'un jeu de teintes, pour les illustrations qui ne donnent que THEME_CRATE[valeur].
function drwMatOf(crate) {
	for (const k in THEME_CRATE) if (THEME_CRATE[k][0] === crate[0]) return k
	return 'bois'
}

// Caisse du décor `mat` (THEMES) : bois cloué, brique, grès, osier (marais), cristal (améthyste), faïence (lagon).
// hi : face, lo : ombre et joints.
function drwCrate(g,x,y,cs,crate,mat) {
	const m=mat || drwMatOf(crate),hi=crate[0],lo=crate[1],edge=drwEdge(lo)
	const X=x + cs * 0.05,Y=y + cs * 0.05,S=cs * 0.9,w=mMax(0.5,cs * 0.06)
	if (m === 'brique') {
		// Trois rangs en quinconce : deux briques, puis une entre deux demies.
		drwRimRect(g,X,Y,S,S,edge,cs * 0.05,DRW_MORTAR,cs * 0.03)
		const ix=X + cs * 0.08,iy=Y + cs * 0.08,W=S - cs * 0.16,h=(S - cs * 0.11) / 3,gap=cs * 0.05
		for (let r=0; r < 3; r++) {
			const cuts=r === 1 ? [0,0.28,0.72,1] : [0,0.5,1]
			for (let k=0; k < cuts.length - 1; k++) {
				const a0=ix + cuts[k] * W + (k > 0 ? gap / 2 : 0),a1=ix + cuts[k + 1] * W - (k + 2 < cuts.length ? gap / 2 : 0)
				g.rect(a0,iy + r * h,a1 - a0,h - gap,(r + k) % 3 === 2 ? lo : hi,cs * 0.03)
			}
		}
		return
	}
	if (m === 'amethyste') {
		// Taille à table : carré central, biseaux éclairés d'en haut à gauche.
		drwRimRect(g,X,Y,S,S,edge,cs * 0.1,lo,cs * 0.08)
		const o=DRW_LINE,a=X + o,b=Y + o,e=S - 2 * o,t=e * 0.28
		g.poly([[a,b],[a + e,b],[a + e - t,b + t],[a + t,b + t]],DRW_HI_OF[hi] || hi)
		g.poly([[a,b],[a + t,b + t],[a + t,b + e - t],[a,b + e]],hi)
		g.poly([[a,b + e],[a + t,b + e - t],[a + e - t,b + e - t],[a + e,b + e]],edge)
		g.rect(a + t,b + t,e - 2 * t,e - 2 * t,hi)
		g.poly([[a + t * 1.3,b + e - t * 1.6],[a + e - t * 1.6,b + t * 1.3],[a + e - t * 1.2,b + t * 1.3],
			[a + t * 1.3,b + e - t * 1.2]],DRW_HI_OF[hi] || hi)
		return
	}
	drwRimRect(g,X,Y,S,S,edge,cs * 0.12,lo,cs * 0.1)
	if (m === 'sable') {
		// Strates ondulées, arête claire, coin écorné.
		g.rect(X + cs * 0.08,Y + cs * 0.07,S - cs * 0.16,S - cs * 0.15,hi,cs * 0.08)
		g.rect(X + cs * 0.12,Y + cs * 0.1,S - cs * 0.24,cs * 0.08,DRW_HI_OF[hi] || hi,cs * 0.04)
		g.path([[X + cs * 0.1,Y + S * 0.42],[X + S * 0.35,Y + S * 0.36],[X + S * 0.65,Y + S * 0.46],
			[X + S - cs * 0.1,Y + S * 0.4]],lo,w * 1.3)
		g.path([[X + cs * 0.1,Y + S * 0.68],[X + S * 0.4,Y + S * 0.74],[X + S * 0.7,Y + S * 0.66],
			[X + S - cs * 0.1,Y + S * 0.71]],lo,w * 1.3)
		g.poly([[X + S - cs * 0.08,Y + S - cs * 0.3],[X + S - cs * 0.08,Y + S - cs * 0.08],
			[X + S - cs * 0.3,Y + S - cs * 0.08]],lo)
		return
	}
	if (m === 'marais') {
		// Brins en damier, l'ombre passe entre eux.
		const ix=X + cs * 0.09,iy=Y + cs * 0.09,u=(S - cs * 0.18) / 3,gap=cs * 0.05
		for (let r=0; r < 3; r++) for (let c=0; c < 3; c++) {
			if ((r + c) % 2 === 0) g.rect(ix + c * u,iy + r * u + gap,u,u - 2 * gap,hi,cs * 0.04)
			else g.rect(ix + c * u + gap,iy + r * u,u - 2 * gap,u,DRW_MID_OF[hi] || hi,cs * 0.04)
		}
		return
	}
	if (m === 'lagon') {
		// Carreau à bord sombre, deux vagues.
		g.rect(X + cs * 0.1,Y + cs * 0.1,S - cs * 0.2,S - cs * 0.2,hi,cs * 0.06)
		for (let k=0; k < 2; k++) {
			const yy=Y + S * (0.36 + k * 0.3),A=cs * 0.07
			g.path([[X + cs * 0.14,yy],[X + S * 0.3,yy - A],[X + S * 0.5,yy + A * 0.6],[X + S * 0.7,yy - A],
				[X + S - cs * 0.14,yy + A * 0.4]],k ? lo : DRW_HI_OF[hi] || hi,w * 1.4)
		}
		return
	}
	// Bois : trois planches, une écharpe, quatre clous.
	g.rect(X + cs * 0.1,Y + cs * 0.1,S - cs * 0.2,S - cs * 0.2,hi,cs * 0.05)
	g.rect(X + cs * 0.1,Y + S * 0.37,S - cs * 0.2,w,lo)
	g.rect(X + cs * 0.1,Y + S * 0.63,S - cs * 0.2,w,lo)
	g.poly([[X + cs * 0.1,Y + S - cs * 0.24],[X + S - cs * 0.24,Y + cs * 0.1],[X + S - cs * 0.1,Y + cs * 0.1],
		[X + S - cs * 0.1,Y + cs * 0.24],[X + cs * 0.24,Y + S - cs * 0.1],[X + cs * 0.1,Y + S - cs * 0.1]],lo)
	const n=cs * 0.05
	for (let k=0; k < 4; k++) g.circle(k % 2 ? X + S - cs * 0.06 : X + cs * 0.06,k > 1 ? Y + S - cs * 0.06 : Y + cs * 0.06,n,'iron')
}

// A19 : au Plateau, butin qu'un tapis porte vers la case i : [c, r] glissés depuis la case d'avant (s.plaBelt.moves,
// k de 0 à 1), ou null. Joueurs et pétards glissent par leurs x, y.
function drwBeltSlide(s,i) {
	const B=s.v === 'plateau' ? s.plaBelt : null
	if (!B || !isArr(B.moves) || B.k >= 1) return null
	for (let j=0; j < B.moves.length; j++) {
		const m=B.moves[j]
		if (m.k !== 'i' || m.to !== i) continue
		const k=B.k || 0,fc=m.from % s.cols,c=i % s.cols
		return [fc + (c - fc) * k,(m.from - fc) / s.cols + ((i - c) - (m.from - fc)) / s.cols * k]
	}
	return null
}

// ===== Objets (décision 9) : trois signaux, chacun lisible seul =====
// Forme = type (disque clair : bonus ; losange sombre à dents rouges : malus ; hexagone de pierre : sort), couleur =
// famille, pictogramme = caractéristique. Indice : IT_*. NOTE 2026-12 : `id` stable de l'interface 9 (item:<id> des
// illustrations, effet 'pick') ; `fam` famille du son ; `tint` couleur gardée par un malus ; `stat` ligne du panneau.
const DRW_ITEMS=[
	null,
	{ id: 'petard',fam: 'feu',kind: 'bonus',pic: 'bomb',stat: 'bomb' },
	{ id: 'portee',fam: 'feu',kind: 'bonus',pic: 'range',stat: 'range' },
	{ id: 'vitesse',fam: 'elan',kind: 'bonus',pic: 'speed',stat: 'speed' },
	{ id: 'meche-rapide',fam: 'feu',kind: 'bonus',pic: 'fuse',stat: 'fuse' },
	{ id: 'vie',fam: 'coeur',kind: 'bonus',pic: 'heart',stat: 'lives' },
	{ id: 'moins-petard',fam: 'malus',tint: 'feu',kind: 'malus',pic: 'bomb',stat: 'bomb' },
	{ id: 'moins-portee',fam: 'malus',tint: 'feu',kind: 'malus',pic: 'range',stat: 'range' },
	{ id: 'moins-vitesse',fam: 'malus',tint: 'elan',kind: 'malus',pic: 'speed',stat: 'speed' },
	{ id: 'meche-lente',fam: 'malus',tint: 'feu',kind: 'malus',pic: 'fuse',stat: 'fuse' },
	// Idée 51 (lot 2) : Mèche folle et Décret royal prennent les places de −1 VIE et PIERRES PLUS TOT (RUL_ITEMS).
	{ id: 'meche-folle',fam: 'malus',tint: 'feu',kind: 'malus',pic: 'wild',stat: 'fuse' },
	{ id: 'decret',fam: 'sort',kind: 'sort',pic: 'decree',stat: 'stones' },
	{ id: 'poussee',fam: 'elan',kind: 'bonus',pic: 'push',stat: 'push' },
	// Idée 52 : joyau au centre, coffre scellé (un par orbite).
	{ id: 'joyau',fam: 'coeur',kind: 'treasure',pic: 'gem',stat: 'status' },
	{ id: 'coffre',fam: 'sort',kind: 'treasure',pic: 'chest',stat: 'status' },
]
const DRW_FAM_TONE={ feu: 'fire',elan: 'ice',coeur: 'bad',sort: 'stone',malus: 'bad' },DRW_MALUS='#2b1a2e'
// Reflet du pétard (bomb éclairci de 30 %).
const DRW_BOMB_HI='#6a5d74'

// Fiche d'un objet par IT_* ou par identifiant ('portee') ; sinon null.
function drwItemInfo(it) {
	if (typeof it === 'number') return DRW_ITEMS[it] || null
	for (let k=1; k < DRW_ITEMS.length; k++) if (DRW_ITEMS[k].id === it) return DRW_ITEMS[k]
	return null
}

// Couleur de famille ; le malus garde celle de ce qu'il retire.
function drwItemTone(info) {
	return info ? DRW_FAM_TONE[info.tint || info.fam] || 'ink' : 'band'
}

function drwItems(s,g,a,v) {
	const L=v.L,cs=v.cell
	for (let r=0; r < s.rows; r++) {
		for (let c=0; c < s.cols; c++) {
			const i=terIdx(s,c,r),it=s.items[i]
			if (!it || s.grid[i] !== CELL_FLOOR) continue
			const info=drwItemInfo(it)
			// Bonus et trésor flottent, malus et sort restent posés : forme et mouvement disent le type.
			const bob=info && (info.kind === 'bonus' || info.kind === 'treasure') ? Math.sin(a.t * Math.PI * 2 / DRW_FLOAT + i) * cs * 0.05 * drwMo(a) : 0
			const at=drwBeltSlide(s,i)
			// Q2-5 : sorti d'une caisse, l'objet se pose 1 s (s.itemWait[i]) : il descend, pâle.
			const wait=s.itemWait && s.itemWait[i] > 0 ? a.clamp(s.itemWait[i] / RUL_LAND_STEPS,0,1) : 0
			const x=terCellX(L,at ? at[0] : c),y=terCellY(L,at ? at[1] : r) + bob - cs * 0.03 - wait * cs * 0.7
			if (wait > 0) g.alpha(0.55)
			drwItem(g,it,s.chest && s.chest.it,x,y,cs * DRW_ITEM_R,wait > 0 ? 0 : cs)
			if (wait > 0) g.alpha(1)
		}
	}
}

// Jeton d'objet ; cs = 0 sans ombre (illustrations item:<id>). NOTE 2026-12 (2.12.1) : its, contenu du coffre ouvert.
function drwItem(g,it,its,x,y,R,cs) {
	const info=drwItemInfo(it)
	if (cs > 0) drwShade(g,x + R * 0.15,y + R * 1.15,R * 0.85,R * 0.3)
	if (!info) {
		g.circle(x,y,R + DRW_LINE,drwEdge('band'))
		g.circle(x,y,R,'band')
		return
	}
	const col=drwItemTone(info)
	if (info.kind === 'malus') {
		// Le rouge borde, le sombre domine : ce n'est pas un cœur.
		g.poly(drwTeeth(x,y,R * 1.04,R * 0.15),'bad')
		g.poly([[x,y - R * 0.86],[x + R * 0.86,y],[x,y + R * 0.86],[x - R * 0.86,y]],DRW_MALUS)
		drwPicto(g,info.pic,x,y,R * 0.7,col)
		return
	}
	if (info.kind === 'treasure') {
		drwTreasure(g,info.pic,x,y,R,its)
		return
	}
	if (info.kind === 'sort') {
		g.poly(drwHexagon(x,y,R * 1.08),DRW_STONE_DARK)
		g.poly(drwHexagon(x,y,R * 1.08 - DRW_LINE * 1.6),'stone')
		g.poly(drwHexagon(x,y - R * 0.12,R * 0.62),DRW_STONE_HI)
		drwPicto(g,info.pic,x,y,R * 0.8,'night')
		return
	}
	g.circle(x,y,R + DRW_LINE,drwEdge(col))
	g.circle(x,y,R,col)
	g.circle(x - R * 0.48,y - R * 0.48,R * 0.16,DRW_HI_OF[col] || DRW_WHITE)
	drwPicto(g,info.pic,x,y,R * 0.92,'night')
}

// Losange du malus, trois dents de hauteur h par côté.
function drwTeeth(x,y,R,h) {
	const V=[[x,y - R],[x + R,y],[x,y + R],[x - R,y]],pts=[]
	for (let e=0; e < 4; e++) {
		const A=V[e],B=V[(e + 1) % 4],nx=(B[1] - A[1]) / R / Math.SQRT2,ny=-(B[0] - A[0]) / R / Math.SQRT2
		for (let k=0; k < 3; k++) {
			const t0=k / 3,tm=(k + 0.5) / 3
			pts.push([A[0] + (B[0] - A[0]) * t0,A[1] + (B[1] - A[1]) * t0])
			pts.push([A[0] + (B[0] - A[0]) * tm + nx * h,A[1] + (B[1] - A[1]) * tm + ny * h])
		}
	}
	return pts
}

// Hexagone du sort, pointes en haut et en bas.
function drwHexagon(x,y,R) {
	const pts=[]
	for (let k=0; k < 6; k++) pts.push([x + Math.cos(k * Math.PI / 3 - Math.PI / 2) * R,y + Math.sin(k * Math.PI / 3 - Math.PI / 2) * R])
	return pts
}

// Symboles dans un carré de 10 centré sur (5, 5), à l'échelle du rayon R.
const DRW_SYM={
	fuse: [[1.5,0.5],[8.5,0.5],[8.5,1.8],[5.8,5],[8.5,8.2],[8.5,9.5],[1.5,9.5],[1.5,8.2],[4.2,5],[1.5,1.8]],
	chevA: [[0.5,1],[4.5,5],[0.5,9],[2.8,9],[6.8,5],[2.8,1]],
	chevB: [[3.7,1],[7.7,5],[3.7,9],[6,9],[10,5],[6,1]],
}

function drwSym(g,pts,x,y,R,color) {
	g.poly(pts.map((q)=>[x + (q[0] - 5) * R / 5,y + (q[1] - 5) * R / 5]),color)
}

// Pictogramme d'une caractéristique, aussi au panneau et à l'envol. NOTE 2026-12 : la portée, une croix sur disque
// vert, se lisait « soin » donc « vie » (audit des bonus).
function drwPicto(g,pic,x,y,R,c) {
	if (pic === 'bomb') {
		g.circle(x - R * 0.1,y + R * 0.14,R * 0.5,c)
		g.line(x + R * 0.16,y - R * 0.2,x + R * 0.44,y - R * 0.56,c,mMax(0.5,R * 0.18))
		g.circle(x + R * 0.52,y - R * 0.66,R * 0.13,c)
	} else if (pic === 'range') {
		g.rect(x - R * 0.42,y - R * 0.11,R * 0.84,R * 0.22,c)
		for (let k=-1; k <= 1; k+=2) g.poly([[x + k * R * 0.82,y],[x + k * R * 0.36,y - R * 0.4],[x + k * R * 0.36,y + R * 0.4]],c)
	} else if (pic === 'speed') {
		drwSym(g,DRW_SYM.chevA,x - R * 0.04,y,R * 0.78,c)
		drwSym(g,DRW_SYM.chevB,x - R * 0.04,y,R * 0.78,c)
	} else if (pic === 'fuse') {
		drwSym(g,DRW_SYM.fuse,x,y,R * 0.78,c)
	} else if (pic === 'heart') {
		drwHeart(g,x,y + R * 0.05,R * 0.66,c)
	} else if (pic === 'flames') {
		// Portée du panneau : deux petites flammes (demande du propriétaire), cœur crème.
		for (let k=0; k < 2; k++) {
			const q=R * (k ? 0.62 : 0.5),fx=x + (k ? R * 0.38 : -R * 0.42),fy=y + (k ? 0 : R * 0.12)
			g.poly([[fx,fy - q * 1.3],[fx + q * 0.7,fy],[fx + q * 0.55,fy + q * 0.6],[fx,fy + q * 0.9],[fx - q * 0.55,fy + q * 0.6],[fx - q * 0.7,fy]],c)
			g.circle(fx,fy + q * 0.35,q * 0.35,'fire2')
		}
	} else if (pic === 'shield') {
		g.poly([[x - R * 0.6,y - R * 0.62],[x + R * 0.6,y - R * 0.62],[x + R * 0.55,y + R * 0.1],[x,y + R * 0.75],[x - R * 0.55,y + R * 0.1]],c)
		g.rect(x - R * 0.08,y - R * 0.45,R * 0.16,R * 0.9,'night')
	} else if (pic === 'push') {
		g.rect(x - R * 0.66,y - R * 0.1,R * 0.56,R * 0.2,c)
		g.poly([[x - R * 0.16,y - R * 0.34],[x + R * 0.16,y],[x - R * 0.16,y + R * 0.34]],c)
		g.circle(x + R * 0.48,y,R * 0.24,c)
	} else if (pic === 'wild') {
		// Zigzag, que rien ne confond avec le sablier de MECHE LENTE.
		g.path([[x - R * 0.6,y + R * 0.5],[x - R * 0.2,y - R * 0.2],[x + R * 0.05,y + R * 0.3],[x + R * 0.35,y - R * 0.4]],c,
			mMax(0.5,R * 0.18))
		drwStar(g,x + R * 0.5,y - R * 0.55,R * 0.36,0,c)
	} else if (pic === 'decree') {
		// Rouleau scellé : un ordre, pas une pierre.
		g.rect(x - R * 0.5,y - R * 0.45,R,R * 0.9,c,R * 0.1)
		g.circle(x - R * 0.5,y,R * 0.22,c)
		g.circle(x + R * 0.5,y,R * 0.22,c)
		g.circle(x + R * 0.12,y + R * 0.28,R * 0.2,'bad')
	} else if (pic === 'stones') {
		g.rect(x - R * 0.42,y - R * 0.66,R * 0.84,R * 0.56,c,R * 0.12)
		g.poly([[x - R * 0.38,y + R * 0.04],[x + R * 0.38,y + R * 0.04],[x,y + R * 0.66]],c)
	}
}

function drwHeart(g,x,y,k,color) {
	g.circle(x - k * 0.45,y - k * 0.22,k * 0.5,color)
	g.circle(x + k * 0.45,y - k * 0.22,k * 0.5,color)
	g.poly([[x - k * 0.93,y - k * 0.08],[x + k * 0.93,y - k * 0.08],[x,y + k * 0.85]],color)
}

// ===== Flammes (DESIGN §1) : rayons de feu d'artifice, bord orange, cœur crème, étoiles au bout =====
// Bords puis cœurs : les rayons voisins se raccordent sans couture.
const DRW_FLAME_OWN=rulSteps(0.2)

function drwFlames(s,g,a,v) {
	if (s.flames.length === 0) return
	for (let pass=0; pass < 2; pass++) {
		for (let k=0; k < s.flames.length; k++) drwFlame(s,g,a,v,s.flames[k],pass)
	}
}

function drwFlameAt(s,v,c,r) {
	return terIn(s,c,r) && v.fl[terIdx(s,c,r)] >= 0
}

function drwFlame(s,g,a,v,f,pass) {
	const cs=v.cell,u=a.clamp(f.t / DRW_FLAME_T,0,1)
	const grow=u > 0.85 ? 0.75 + (1 - u) * 1.6 : 0.55 + 0.45 * (u / 0.85),wd=cs * (pass === 0 ? 0.8 : 0.42) * grow
	// Q2-11 : 200 ms, le bord prend la couleur du poseur (f.o) : on voit qui a tiré.
	const age=(f.d > 0 ? f.d : DRW_FLAME_T) - f.t
	const own=pass === 0 && f.o >= 0 && a.players[f.o] && age >= 0 && age < DRW_FLAME_OWN ? a.players[f.o].color : ''
	const tone=own || (pass === 0 ? 'fire' : f.co ? 'band' : 'fire2'),x=terCellX(v.L,f.c),y=terCellY(v.L,f.r)
	const near=[drwFlameAt(s,v,f.c + 1,f.r),drwFlameAt(s,v,f.c - 1,f.r),drwFlameAt(s,v,f.c,f.r + 1),
		drwFlameAt(s,v,f.c,f.r - 1)]
	let links=0
	for (let d=0; d < 4; d++) {
		if (!near[d]) continue
		links+=1
		const dx=DIRS[d][0],dy=DIRS[d][1]
		if (dx !== 0) g.rect(dx > 0 ? x : x - cs / 2 - 0.3,y - wd / 2,cs / 2 + 0.3,wd,tone)
		else g.rect(x - wd / 2,dy > 0 ? y : y - cs / 2 - 0.3,wd,cs / 2 + 0.3,tone)
	}
	if (f.kind === 3) g.rect(x - cs * 0.42 * grow,y - cs * 0.42 * grow,cs * 0.84 * grow,cs * 0.84 * grow,tone,cs * 0.2)
	else g.circle(x,y,wd * (f.kind === 0 ? 0.68 : 0.5),tone)
	if (pass === 1 && links <= 1 && f.kind !== 3) {
		let tx=x
		let ty=y
		for (let d=0; d < 4; d++) {
			if (near[d]) { tx=x - DIRS[d][0] * cs * 0.32; ty=y - DIRS[d][1] * cs * 0.32 }
		}
		// A10 : une technique (f.tk) signe son auteur : étoile à sa couleur.
		const by=f.tk && f.o >= 0 && a.players[f.o] ? a.players[f.o].color : 'fire2'
		drwStar(g,tx,ty,cs * 0.26 * grow,a.t * 5 + f.c,by)
	}
}

function drwStar(g,x,y,R,turn,color) {
	const pts=[]
	for (let k=0; k < 8; k++) {
		const ang=turn + k * Math.PI / 4,rr=k % 2 === 0 ? R : R * 0.38
		pts.push([x + Math.cos(ang) * rr,y + Math.sin(ang) * rr])
	}
	g.poly(pts,color)
}

// ===== Pétards royaux (DESIGN §1) =====
// Temps réel : l'anneau se vide sur b.fuse0, pour qu'une mèche courte ou longue se lise pleine à la pose. Bandeau
// rouge : pétard de dalle ; violet : de revenant (b.ghost).
function drwBombs(s,g,a,v) {
	for (let k=0; k < s.bombs.length; k++) drwBomb(s,g,a,v,s.bombs[k],k)
}

// Plateau (A5) : qui fait partir le k-ième pétard en fin de tour (s.plaLast) ; -1 si la liste ne suit plus (résolution).
function drwLastOf(s,k) {
	const L=s.plaLast
	if (s.v !== 'plateau' || !isArr(L) || L.length !== s.bombs.length) return -1
	const id=L[k]
	return id >= 0 && s.pl[id] ? id : -1
}

// NOTE 2026-11 : pastille du poseur, contour à 2 Hz sur ceux qui partent en fin de tour : l'ordre ne se compte plus
// de tête (A5).
function drwBomb(s,g,a,v,b,k) {
	const last=drwLastOf(s,k)
	if (last >= 0 && a.players[last]) {
		const pr=v.cell * 0.12,px=drwObjX(v,b),py=drwObjY(v,b) + v.cell * (0.04 + DRW_BOMB_R) + pr * 0.6
		g.circle(px,py,pr + mMax(0.6,v.cell * 0.03),'shadow')
		g.circle(px,py,pr,a.players[last].color)
	}
	const mine=last >= 0 && last === v.turn && drwOn(a,2),cs=v.cell,turns=s.v === 'plateau'
	const total=mMax(b.fuse0 > 0 ? b.fuse0 : DRW_FUSE_REF,b.fuse,1)
	const frac=turns ? 1 : a.clamp(b.fuse / total,0,1),urgent=turns ? b.fuse <= 1 || b.lit >= 0 : frac < 0.3
	const pace=urgent ? 16 : 5 + 6 * (1 - frac),R=cs * DRW_BOMB_R * (1 + 0.06 * drwMo(a) * Math.sin(a.t * pace))
	const x=drwObjX(v,b),y=drwObjY(v,b) + cs * 0.04
	drwShade(g,x + R * 0.2,y + R * 0.95,R * 0.95,R * 0.34)
	// A11 : traînée à la couleur du pousseur (b.kick) ; sur la glace, longue et blanche : il ira à la butée.
	if (b.vx || b.vy) {
		const sx=Math.sign(b.vx || 0),sy=Math.sign(b.vy || 0)
		const kick=b.kick >= 0 && a.players[b.kick] ? a.players[b.kick].color : 'ink'
		const bc=mRound(isFinite(b.x) ? b.x : b.c),br=mRound(isFinite(b.y) ? b.y : b.r)
		if (terIn(s,bc,br) && terIce(s,bc,br)) {
			g.alpha(0.4)
			g.rect(sx ? x - sx * cs * 0.4 - (sx > 0 ? cs * 1.2 : 0) : x - R * 0.15,sy ? y - sy * cs * 0.4 - (sy > 0 ? cs * 1.2 : 0) : y - R * 0.15,
				sx ? cs * 1.2 : R * 0.3,sy ? cs * 1.2 : R * 0.3,DRW_WHITE)
		}
		g.alpha(0.55)
		g.rect(x - sx * R * 1.9 - R * 0.5,y - sy * R * 1.9 - R * 0.12,R,R * 0.24,kick)
		g.alpha(1)
	}
	g.circle(x,y,R + (mine ? mMax(1.5,R * 0.26) : DRW_LINE),mine ? a.players[last].color : drwEdge('bomb'))
	g.circle(x,y,R,'bomb')
	g.rect(x - R * 0.9,y - R * 0.1,R * 1.8,R * 0.28,b.ghost ? 'portal' : b.owner === NO_OWNER ? 'trap' : 'band',R * 0.13)
	// NOTE 2026-11 (N9, T20) : la portée, figée à la pose, ne se voyait pas en temps réel ; les robots la lisaient
	// (aiRtDanger). NOTE 2026-12 (décision 8) : le pétard ne la montre que si elle diffère de celle du poseur (panneau).
	// Q1-5 : un chiffre de 0,5 passait sous Y1 ; un anneau à une pointe par case (6 au plus, dorées au-delà) se compte de loin.
	const owner=b.owner >= 0 ? s.pl[b.owner] : null
	if (owner && !b.ghost && owner.range !== b.range) {
		const rr=R * (turns ? 1.45 : 1.65)
		g.ring(x,y,rr,'fire',mMax(0.8,cs * 0.05))
		const nb=mMax(0,mMin(6,b.range))
		for (let k=0; k < nb; k++) {
			const ang=Math.PI * (0.5 + (k - (nb - 1) / 2) * 0.3)
			g.circle(x + Math.cos(ang) * rr,y + Math.sin(ang) * rr,mMax(0.9,cs * 0.07),b.range > 6 ? 'fire2' : 'fire')
		}
	}
	g.circle(x - R * 0.4,y - R * 0.42,R * 0.22,DRW_BOMB_HI)
	g.rect(x + R * 0.32,y - R * 1.02,R * 0.36,R * 0.3,'band',R * 0.08)
	const sx=x + R * 0.62 + Math.sin(a.t * 7) * R * 0.08 * drwMo(a),sy=y - R * 1.32
	g.line(x + R * 0.5,y - R * 1.0,sx,sy,'fire2',mMax(0.8,R * 0.12))
	const flick=!drwOn(a,DRW_SPARK_HZ,b.id)
	drwStar(g,sx,sy,R * (flick ? 0.5 : 0.36),a.t * 9,flick ? 'fire2' : 'fire')
	// Au Plateau, le chiffre de mèche vient après les pseudos (drwFuseDigits).
	if (!turns) drwGauge(g,x,y,R * 1.32,frac,urgent ? 'fire' : 'band',mMax(1,cs * 0.08))
	if (b.lit >= 0 && drwOn(a,3)) {
		g.alpha(0.5)
		g.circle(x,y,R,DRW_WHITE)
		g.alpha(1)
	}
}

// ===== Personnages (jury perso-2.12.1 : base C, Fusée de B, Gambette de A ; SPEC K1 : rien d'un héros connu) =====
// Chacun se reconnaît à sa seule ombre, même tous d'une couleur ; la couleur du joueur reste le corps. (x, y) centre de
// la case, u son côté : pieds à + 0,42 u, sommet à - 0,64 u, ± 0,55 u. o = { place (p.shape du cast, 0 à 7), dir
// (2 sans), walk (phase des pas), robot, crown, soot, ghost, seed } ; absent = faux.
// NOTE 2026-12 : dessin en unités de case sous g.scale(u) ; flatSteps découpe les courbes selon l'échelle.
// NOTE 2026-12 (jury) : ni étoile d'étincelle (pétards, Mèchon), ni drap de fantôme (revenant, Spectre), ni cloche à
// frange (fantôme d'arcade connu) : le robot se dit par un badge, plus par des yeux en écran (Boulon en a un à lui).
// En cases depuis le centre : ventre (numéro de place), haut (couronne, badge, suie) ; bascule de la marche, en radians.
// NOTE 2026-12 : ventre de Gambette entre ses pattes, sous l'œil qu'il mordait.
const PERSO_VENTRE=[0.16,0.27,-0.08,0.12,0.26,0.1,0.15,0.2]
const PERSO_HAUT=[-0.42,-0.44,-0.58,-0.56,-0.17,-0.5,-0.54,-0.43]
const PERSO_TILT=[0.06,0.08,0.03,0.06,0,0.08,0.14,0.03]

function drwPerso(g,a,x,y,u,color,o) {
	const f=o.place >= 0 && o.place < 8 ? o.place | 0 : 0,dir=o.dir >= 0 && o.dir < 4 ? o.dir : 2,pas=o.walk || 0
	const c=o.soot ? DRW_SOOT : o.ghost ? drwMix(color,DRW_WHITE,0.45) : color
	const e=drwEdge(c),lt=drwMix(c,DRW_WHITE,0.45),dk=drwMix(c,DRW_NIGHT,0.45),N=DRW_NIGHT,P=Math.PI
	const ol=mMax(0.4 / u,0.035),w=pas ? Math.sin(pas) : 0,sd=dir < 2
	// Revenant : pâle, il flotte sur trois bouffées, sans ombre au sol.
	const up=o.ghost ? u * (0.12 + 0.03 * drwMo(a) * Math.sin(a.t * 3)) : 0
	const B=(p,k)=>{ g.path(p,e,ol * 2,true); g.poly(p,k) }
	const O=(a0,b,rx,ry,k)=>{ g.ellipse(a0,b,rx + ol,ry + ol,e); g.ellipse(a0,b,rx,ry,k) }
	const R=(a0,b,c2,d,k,r)=>{ g.rect(a0 - ol,b - ol,c2 - a0 + 2 * ol,d - b + 2 * ol,e,r + ol); g.rect(a0,b,c2 - a0,d - b,k,r) }
	const A=(a0,b,rx,ry,t0,t1,n,out)=>{
		for (let i=0; i <= n; i++) { const t=t0 + (t1 - t0) * i / n; out.push([a0 + Math.cos(t) * rx,b + Math.sin(t) * ry]) }
		return out
	}
	// Moitié droite d'une forme, du haut vers le bas, et son miroir.
	const M=(h)=>h.concat(h.map((p)=>[-p[0],p[1]]).reverse())
	// Yeux : profil serré vers +x (le miroir fait la gauche), dos sans yeux ; fx = yeux fixes ; gap 0 = un seul œil ;
	// fermés pour la suie et au clignement.
	const shut=o.soot || (a.t + (o.seed || 0) * 0.7) % DRW_BLINK < 0.12
	const E=(a0,b,r,gap,fx)=>{
		if (dir === 3) return
		const s=sd && !fx ? 0.6 : 1
		for (let k=gap ? -1 : 1; k < 2; k+=2) {
			const cx=a0 + k * gap * s + (s < 1 ? gap * 0.6 + r * 0.2 : 0)
			if (shut) { g.rect(cx - r,b - r * 0.15,r * 2,r * 0.3,N); continue }
			g.ellipse(cx,b,r,r * 1.15,DRW_WHITE)
			g.circle(cx + (sd ? r * 0.4 : 0),b + r * 0.2,r * 0.55,N)
		}
	}
	if (o.ghost) for (let k=-1; k < 2; k++) g.circle(x + k * u * 0.22,y + u * 0.36 + Math.sin(a.t * 6 + k) * u * 0.03 * drwMo(a),u * 0.14,c)
	else drwShade(g,x,y + u * 0.42,u * 0.4,u * 0.1)
	g.push()
	g.translate(x,y - up + u * (0.42 - mAbs(w) * 0.06))
	g.scale(dir === 1 ? -u : u,u)
	g.rotate(w * PERSO_TILT[f])
	g.translate(0,-0.42)
	if (f === 0) { // Bobine : bobine vivante, deux flasques larges, un brin de fil qui s'enroule au-dessus.
		g.path([[0.06,-0.38],[0.2,-0.47],[0.13,-0.58],[0.02,-0.54]],e,0.07,false)
		R(-0.25,-0.3,0.25,0.3,lt,0.03)
		for (const v of [-0.2,0.25]) g.line(-0.24,v,0.24,v + 0.03,dk,0.035)
		R(-0.45,-0.42,0.45,-0.28,c,0.06)
		R(-0.45,0.28,0.45,0.42,c,0.06)
		E(0,-0.06,0.1,0.11)
	} else if (f === 1) { // Cèpe : chapeau large et plat, pied ventru qui porte les yeux.
		O(0,0.17,0.27,0.25,lt)
		B(A(0,-0.12,0.54,0.34,P,2 * P,16,A(0,-0.12,0.54,0.1,0,P,8,[])),c)
		g.ellipse(-0.22,-0.3,0.13,0.06,lt)
		E(0,0.05,0.08,0.1)
	} else if (f === 2) { // Boulon : caisse sur une roue à fourche, boulons sur tiges, écrou au crâne, un œil.
		g.rect(-0.04,0,0.08,0.26,e)
		O(0,0.27,0.15,0.14,dk)
		g.line(Math.cos(pas) * 0.11,0.27 + Math.sin(pas) * 0.11,-Math.cos(pas) * 0.11,0.27 - Math.sin(pas) * 0.11,lt,0.035)
		for (let k=-1; k < 2; k+=2) { g.line(k * 0.3,-0.2,k * 0.46,-0.2,e,0.05); R(k * 0.48 - 0.05,-0.28,k * 0.48 + 0.05,-0.12,lt,0.02) }
		B(A(0,-0.5,0.1,0.1,0,2 * P,6,[]),lt)
		R(-0.3,-0.44,0.3,0.06,c,0.08)
		if (dir === 3) for (const v of [-0.3,-0.2,-0.1]) g.line(-0.17,v,0.17,v,dk,0.035)
		else { g.rect(sd ? -0.17 : -0.22,-0.36,0.44,0.22,N,0.06); E(0,-0.25,0.075,0) }
	} else if (f === 3) { // Fusée (de B) : ogive haute et pointue sur deux ailerons, nez sombre, hublot clair.
		for (let k=-1; k < 2; k+=2) B([[k * 0.14,-0.06],[k * 0.4,0.33],[k * 0.38,0.42],[k * 0.11,0.34]],dk)
		B(M([[0,-0.64],[0.1,-0.52],[0.16,-0.36],[0.19,-0.15],[0.19,0.14],[0.17,0.36]]),c)
		g.poly(M([[0,-0.64],[0.1,-0.52],[0.13,-0.44]]),dk)
		g.circle(0,0.12,0.095,lt)
		E(0,-0.17,0.065,0.08)
	} else if (f === 4) { // Crapouille : large et ras du sol, deux bosses à yeux, pattes écartées.
		const q=mAbs(w) * 0.05
		for (let k=-1; k < 2; k+=2) O(k * 0.43,0.35,0.14,0.07,dk)
		for (let k=-1; k < 2; k+=2) O(k * 0.22,q - 0.04,0.15,0.15,c)
		O(0,0.19 + q,0.5,0.23 - q,c)
		g.ellipse(0,0.28,0.3,0.1,lt)
		E(0,q - 0.06,0.085,0.22,true)
		if (dir !== 3) g.line(sd ? -0.05 : -0.2,0.1 + q,sd ? 0.3 : 0.2,0.1 + q,e,0.035)
	} else if (f === 5) { // Piaf : boule à huppe de trois plumes, long bec, pattes fines.
		for (let k=-1; k < 2; k+=2) {
			const l=0.41 - mMax(0,k * w) * 0.08
			g.line(k * 0.09,0.2,k * 0.1,l,e,0.05)
			g.line(k * 0.1,l,k * 0.1 + (sd ? 0.1 : k * 0.06),l,e,0.045)
		}
		if (sd) B([[-0.2,0.02],[-0.52,-0.16],[-0.44,0.03],[-0.5,0.17]],c)
		else for (let k=-1; k < 2; k+=2) B([[k * 0.24,-0.08],[k * 0.44,0.1],[k * 0.22,0.14]],c)
		for (const p of [[-0.06,-0.27,-0.22,-0.56,0.02,-0.33],[-0.01,-0.3,0.05,-0.64,0.11,-0.3],[0.07,-0.28,0.27,-0.52,0.15,-0.25]]) {
			B([[p[0],p[1]],[p[2],p[3]],[p[4],p[5]]],c)
		}
		O(0,-0.02,0.3,0.3,c)
		g.ellipse(0.03,0.12,0.17,0.13,lt)
		if (sd) B([[0.24,-0.15],[0.56,-0.07],[0.24,0]],'band')
		else if (dir === 2) B([[-0.07,-0.05],[0.07,-0.05],[0,0.09]],'band')
		E(0,-0.13,0.075,0.12)
	} else if (f === 6) { // Piquant : cactus aux bras levés (l'un plus haut), fleur au sommet, épines en grand.
		const K=[[-0.44,-0.02,-0.12,0.12],[-0.44,-0.34,-0.3,0.12],[0.12,-0.2,0.44,-0.06],[0.3,-0.48,0.44,-0.06],[-0.18,-0.54,0.18,0.42]]
		for (let p=0; p < 2; p++) {
			for (let i=0; i < 5; i++) {
				const q=K[i],d=p ? 0 : ol
				g.rect(q[0] - d,q[1] - d,q[2] - q[0] + 2 * d,q[3] - q[1] + 2 * d,p ? c : e,(i < 4 ? 0.07 : 0.18) + d)
			}
		}
		for (let k=-1; k < 2; k+=2) g.line(k * 0.1,-0.42,k * 0.1,0.36,dk,0.025)
		if (u >= 14) for (let i=0; i < 6; i++) g.line(i & 1 ? 0.18 : -0.18,i * 0.12 - 0.36,i & 1 ? 0.24 : -0.24,i * 0.12 - 0.38,'ink',0.02)
		g.circle(0.03,-0.56,0.08,'band')
		g.circle(0.03,-0.56,0.035,'fire')
		E(0,-0.3,0.07,0.08)
	} else { // Gambette (de A) : petit corps haut perché sur quatre pattes d'araignée, un seul gros œil.
		for (let j=0; j < 4; j++) {
			const k=j < 2 ? -1 : 1,i=j % 2
			const L=[[k * 0.1,-0.1],[k * (i ? 0.27 : 0.42),i ? -0.2 : -0.3],[k * (i ? 0.24 : 0.46),0.4 - mMax(0,j % 3 ? -w : w) * 0.08]]
			g.path(L,e,0.06 + 2 * ol,false)
			g.path(L,dk,0.06,false)
		}
		O(0,-0.2,0.25,0.25,c)
		g.ellipse(-0.1,-0.34,0.08,0.05,lt)
		E(0,-0.21,0.13,0)
	}
	g.pop()
	const hy=y - up + u * PERSO_HAUT[f]
	// Robot : badge de fer à voyant, sur l'épaule gauche, loin de la couronne et du numéro de place des panneaux.
	if (o.robot) {
		const bx=x - u * 0.34,by=hy + u * 0.16,r=u * 0.14
		g.rect(bx - r - DRW_LINE,by - r - DRW_LINE,2 * (r + DRW_LINE),2 * (r + DRW_LINE),drwEdge('iron'),r * 0.6)
		g.rect(bx - r,by - r,2 * r,2 * r,'iron',r * 0.5)
		g.circle(bx,by,r * 0.45,drwOn(a,1,o.seed) ? 'night' : 'band')
	}
	if (o.crown) drwCrown(g,x,hy,u,o.crown === 'rim')
}

// Q2-3 : rim = contour seul (ni acharnement ni faiseur de roi : la cible ne crie plus toute la manche).
function drwCrown(g,x,y,cs,rim) {
	const w=cs * 0.2,h=cs * 0.2
	const pts=[[x - w,y],[x - w * 1.1,y - h * 0.95],[x - w * 0.45,y - h * 0.5],[x,y - h * 1.1],[x + w * 0.45,y - h * 0.5],
		[x + w * 1.1,y - h * 0.95],[x + w,y]]
	if (rim) { g.path(pts,'band',mMax(0.5,cs * 0.05),true); return }
	g.poly(pts,'band')
	g.circle(x,y - h * 0.28,cs * 0.04,'bad')
}

// Q2-3 : couronne pleine tant que s.arc.crownFull (3 s au départ et aux annonces), puis contour ; pleine hors Arcade,
// où ce n'est pas une cible.
function drwCrownKind(s) {
	if (s.v !== 'arcade') return true
	return s.arc && s.arc.crownFull > 0 ? true : 'rim'
}

// ===== Pétardiers sur le terrain =====
// Revenant sur le liseré (DESIGN §6) : case hors grille ramenée au milieu de la pierre.
function drwAxis(L,u,n,start,len) {
	if (u >= 0 && u <= n - 1) return start + (u + 0.5) * L.cell
	const k=mMin(1,u < 0 ? -u : u - n + 1),inner=u < 0 ? start + 0.5 * L.cell : start + len - 0.5 * L.cell
	const outer=u < 0 ? start - L.rim / 2 : start + len + L.rim / 2
	return inner + (outer - inner) * k
}

function drwPX(s,v,p) {
	const rim=drwPlaRim(s,p),fan=p.ghost && (p.y < 0 || p.y > s.rows - 1) ? drwFan(s,p) * v.cell : 0
	return drwInRim(v.L,drwAxis(v.L,rim ? rim[0] : isFinite(p.x) ? p.x : p.c,s.cols,v.L.x,v.L.w) + fan,v.L.x,v.L.w)
}

// NOTE 2026-11 (B6) : à 8 en Arcade, cinq revenants s'empilaient au même point du liseré : éventail le long du bord
// (dessin seul), décalé de 0, +0,55, -0,55, +1,1… cases selon ceux déjà là.
function drwFan(s,p) {
	let k=0
	for (let j=0; j < s.pl.length && s.pl[j] !== p; j++) {
		const q=s.pl[j]
		if (q && q.ghost && mAbs(q.x - p.x) + mAbs(q.y - p.y) < 0.6) k++
	}
	return k === 0 ? 0 : (k % 2 ? 1 : -1) * mCeil(k / 2) * 0.55
}

function drwPY(s,v,p) {
	const rim=drwPlaRim(s,p),fan=p.ghost && (p.x < 0 || p.x > s.cols - 1) ? drwFan(s,p) * v.cell : 0
	return drwInRim(v.L,drwAxis(v.L,rim ? rim[1] : isFinite(p.y) ? p.y : p.r,s.rows,v.L.y,v.L.h) + fan,v.L.y,v.L.h)
}

// NOTE 2026-12 (décision 8) : aux coins, l'éventail débordait sur les panneaux : bouille au milieu du liseré au plus.
function drwInRim(L,u,start,len) {
	return mMax(start - L.rim / 2,mMin(start + len + L.rim / 2,u))
}

// Vivant ou revenant ; en Aventure, pas pendant les 2 s où un touché attend son retour.
function drwShown(s,id) {
	const p=s.pl[id]
	if (!p || !(p.alive || drwIsGhost(s,id))) return false
	return !p.dove && !(drwAdv(s) && s.adv && s.adv.away && s.adv.away[id] > 0)
}

// Rechargement d'un revenant, de 0 à 1 (A7).
function drwReload(s,a,id) {
	const rec=drwPlaGhost(s,id)
	if (rec) return 1 / (1 + mMax(0,(rec.cd || 0) + (rec.w || 0)))
	let left=0
	let full=1
	if (s.v === 'arcade' && s.arc && s.arc.m && s.arc.m[id]) { left=s.arc.m[id].gcd; full=arcGhostReload(a) * FPS }
	else if (drwAdv(s) && s.adv && s.adv.throwT) { left=s.adv.throwT[id]; full=ADV_THROW_SECONDS * FPS }
	return mMax(0,mMin(1,1 - (left || 0) / full))
}

function drwHalo(g,a,x,y,cs,color) {
	drwDisc(g,0.22,x,y,cs * 0.62,color)
	g.ring(x,y,cs * (0.56 + 0.04 * drwMo(a) * Math.sin(a.t * 6)),color,mMax(1,cs * 0.08))
}

function drwPlayers(s,g,a,v) {
	const cs=v.cell
	// Fin de manche (s.arc.final) : vainqueur sous un halo d'or.
	const win=s.v === 'arcade' && s.arc && s.arc.final ? s.arc.final.winner : -1,ids=[]
	for (let id=0; id < drwSeats(s,a); id++) if (drwShown(s,id)) ids.push(id)
	ids.sort((i,j)=>drwPY(s,v,s.pl[i]) - drwPY(s,v,s.pl[j]) || i - j)
	for (let k=0; k < ids.length; k++) {
		const id=ids[k],p=s.pl[id],pl=a.players[id],x=drwPX(s,v,p),y=drwPY(s,v,p)
		if (id === v.turn || id === win) drwHalo(g,a,x,y + cs * 0.1,cs,id === win ? 'band' : pl.color)
		// Revenant (B8 : le bandeau ne grise pas les éliminés) : petit, pâle ; l'anneau se remplit jusqu'au lancer, puis bat.
		const ghost=drwIsGhost(s,id)
		if (ghost) {
			const frac=drwReload(s,a,id),w=mMax(1,cs * 0.07)
			if (frac >= 1) g.ring(x,y,cs * (0.5 + 0.04 * drwMo(a) * Math.sin(a.t * 8)),pl.color,w)
			else drwGauge(g,x,y,cs * 0.5,frac,'ink',w)
		}
		const moving=(isFinite(p.x) && mAbs(p.x - p.c) > 0.02) || (isFinite(p.y) && mAbs(p.y - p.r) > 0.02) || p.anim > 0
		let alpha=ghost ? 0.62 : 1
		// NOTE 2026-12 (idées 45, 47) : plus de clignotement à 8 Hz ; le bouclier (drwVitals) le dit.
		if (p.inv > 0) alpha=mMin(alpha,0.8)
		if (a.connected && !a.connected(pl)) alpha=mMin(alpha,0.45)
		g.alpha(alpha)
		drwPerso(g,a,x,y,ghost ? cs * 0.8 : cs,pl.color,{ dir: p.dir,walk: moving ? a.t * 15 : 0,
			robot: pl.bot === true,crown: id === v.lead && !ghost ? drwCrownKind(s) : false,ghost: ghost,seed: id * 1.7,
			place: pl.shape })
		if (!ghost) drwSeatNum(g,x,y,cs,id,pl.shape)
		g.alpha(1)
		// Lot 2 : Mèche folle (p.wild) : crépite jusqu'au prochain pétard.
		if (p.wild > 0 && !ghost) drwCrackle(g,a,x + cs * 0.3,y - cs * 0.3,cs * 0.35,id)
		if (!ghost && s.v !== 'plateau') drwVitals(g,p,x,y,cs,pl.color)
		if (!ghost && s.phase === PH_PLAY) drwAids(g,pl,x,y,cs)
	}
}

// Pseudos (B6), et rang et réflexion du robot du tour. NOTE 2026-11 : un pseudo qui en chevauche un autre monte d'un
// cran. NOTE 2026-12 (décision 7) : taille 0,7, dessinés par le jeu (g.tag : une taille, 40 px de lettre à 1080 p,
// 3,6 cases) ; décision 8 : retenus dans la cour et son liseré.
const DRW_TAG_SIZE=0.7

function drwTags(s,g,a,v) {
	const cs=v.cell,L=v.L,placed=[]
	// NOTE 2026-11 (E11) : au Plateau, un pseudo sur un pétard cachait la menace : chaque pétard est un bloc, de son
	// chiffre de mèche à son bas.
	if (s.v === 'plateau') {
		const R=cs * DRW_BOMB_R
		for (let k=0; k < s.bombs.length; k++) {
			const b=s.bombs[k],by=terCellY(L,typeof b.y === 'number' ? b.y : b.r)
			placed.push({ x: terCellX(L,typeof b.x === 'number' ? b.x : b.c),y: by - R - 3.6,w: cs,low: 2 * R + 3.6 })
		}
	}
	// NOTE 2026-12 (2.12.1) : robot du tour d'abord, pseudo et rang en un bloc ; le rang couvrait pseudos et mèches.
	const ids=[]
	for (let id=0; id < drwSeats(s,a); id++) if (id === v.turn) ids.unshift(id); else ids.push(id)
	for (const id of ids) {
		const p=s.pl[id]
		if (!drwShown(s,id)) continue
		const name=drwNick(a.players[id]),w=name.length * 6 * DRW_TAG_SIZE,lo=L.x - L.rim + w / 2 + 1
		const x=a.clamp(drwPX(s,v,p),lo,mMax(lo,L.x + L.w + L.rim - w / 2 - 1)),py=drwPY(s,v,p)
		const under=drwUnderCounter(s,v,x,py),think=id === v.turn && a.players[id].bot
		let y=under ? py + cs * 0.55 + 3 : mMax(a.top + 3,py - (drwIsGhost(s,id) ? 0.8 : 1) * cs * TAG_DY - 1)
		const maxY=a.H - DRW_TAG_LOW - 1,up=think && !under ? 6.5 : 0
		const bw=think ? mMax(w,drwBotRank(a,id).length * 6 * DRW_TXT_MIN + 16) : w,low=think ? (under ? 12 : 10.5) : DRW_TAG_LOW
		y=drwFreeRow(placed,x,mMin(y,maxY) - up,bw,low,a.top + 3,maxY - up) + up
		placed.push({ x: x,y: y - up,w: bw,low: low })
		drwName(g,a.players[id].color,name,x,y)
		g.camp(id,x - w / 2 - 4.5,y,2.4)
		// A14 : étoile du premier qui a relevé le défi, toute la manche.
		if (s.dare && s.dare.by === id) drwStar(g,x + w / 2 + 4,y,2.6,a.t * 2,a.players[id].color)
		// Pseudo sous la bouille : le rang dessous, sinon il couvrait le robot qui joue.
		if (id === v.turn && a.players[id].bot) drwThink(s,g,a,id,x,under ? y + 6 : mMax(a.top + 1,y - 9.5))
	}
}

// Pseudo sur pastille sombre, comme g.tag.
function drwName(g,color,name,x,y) {
	const w=name.length * 6 * DRW_TAG_SIZE - DRW_TAG_SIZE
	// Q2-11 : plaque à 75 % au moins (à 0,6, chevrons et flammes passaient).
	drwVeil(g,0.8,x - w / 2 - 1.8,y - 3.6,w + 3.6,7.2,'night',2.5)
	drwTextC(g,name,x,y - 3.5 * DRW_TAG_SIZE,color,DRW_TAG_SIZE)
}

// Bouille du haut sous le grand compte de l'Arcade (drwBigCount), seul encart au-dessus de la cour.
function drwUnderCounter(s,v,x,py) {
	return v.big && py < v.L.y + v.cell && mAbs(x - (v.L.x + v.L.w / 2)) < 24
}

// Mèche des pétards du Plateau, après les pseudos, rouge au dernier tour. NOTE 2026-12 (décision 7) : au-dessus du
// pétard ; posé dessus, il semblait peint sur le visage.
function drwFuseDigits(s,g,a,v) {
	if (s.v !== 'plateau') return
	const cs=v.cell,size=mMax(0.75,cs * 0.06),R=cs * DRW_BOMB_R
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k],txt=String(mMax(0,b.fuse)),x=drwObjX(v,b)
		const y=drwObjY(v,b) + cs * 0.04 - R * 1.25 - 7 * size,w=txt.length * 6 * size + 2
		g.rect(x - w / 2,y - 1,w,7 * size + 2,'shadow',2)
		drwTextRim(g,txt,x,y,b.fuse <= 1 ? 'bad' : 'ink',{ size: size,align: 'center' })
	}
}

// Rideau de fin au Plateau (s.curtain) : une pierre par pas.
function drwCurtain(s,g,a,v) {
	const cur=s.curtain
	if (!cur || !isArr(cur.cells)) return
	const cs=v.cell,n=a.clamp(cur.t - rulSteps(PLA_CURTAIN_PAUSE),0,cur.cells.length)
	for (let k=0; k < n; k++) {
		const q=drwAt(s,v,cur.cells[k])
		drwStoneBlock(g,q[0] - cs / 2,q[1] - cs / 2,cs)
	}
}

// Prochaines pierres (rulStoneWarned, A1). Plateau : tours avant la chute, « 1 » à 2 Hz ; temps réel : l'ombre grandit
// et fonce sur les 3 intervalles d'avant. NOTE 2026-11 : les robots lisaient ordre et horloge des pierres, invisibles.
const DRW_STONE_EVERY=rulSteps(RT_STONE_SECONDS) + 1
// Idée 25 : en Arcade la spirale accélère (arcStoneEvery) ; l'ombre suit le vrai pas.
function drwStoneEvery(s) {
	return s.v === 'arcade' && typeof arcStoneEvery === 'function' ? arcStoneEvery(s) + 1 : DRW_STONE_EVERY
}
// NOTE 2026-11 : ombre sous les joueurs, chiffre du Plateau après eux, qui le cachaient.
function drwStoneShadows(s,g,a,v,digits) {
	const turns=s.v === 'plateau'
	if (digits && !turns) return
	const cells=rulStoneWarned(s)
	if (cells.length === 0) return
	const cs=v.cell,span=turns ? STONE_WARN : STONE_WARN * drwStoneEvery(s),size=mMax(0.8,cs * 0.075)
	for (let k=0; k < cells.length; k++) {
		// { i, t } : t en tours de joueur au Plateau, en pas sinon.
		const i=cells[k].i,t=cells[k].t
		if (t > span) continue
		const q=turns ? a.clamp(1 - (t - 1) / STONE_WARN,0,1) : a.clamp(1 - t / span,0,1),at=drwAt(s,v,i)
		const x=at[0],y=at[1],dim=turns && t <= 1 && !drwOn(a,2) ? 0.5 : 1
		if (digits) {
			g.alpha(dim)
			// NOTE 2026-11 (F7) : rouge ; l'or (pièces, +1 VIE) disait « bon à prendre ».
			drwTextRim(g,mMax(1,mRound(t)),x + cs * 0.3,y - cs * 0.46,'bad',{ size: size,align: 'center' })
			g.alpha(1)
			continue
		}
		const R=turns ? cs * 0.42 : cs * 0.5 * (0.3 + 0.7 * q)
		g.alpha((0.4 + 0.4 * q) * dim)
		g.circle(x,y,R,'shadow')
		g.alpha(0.6 * dim)
		g.ring(x,y,R,'bad',mMax(1,cs * 0.06))
		g.alpha(1)
	}
}

function drwThink(s,g,a,id,x,y) {
	const ai=s.ai && s.ai[id],raw=ai && isFinite(ai.think) ? ai.think : 0
	const frac=raw > 1 ? (a.t * 0.8) % 1 : a.clamp(raw,0,1)
	// Q5, idée 54 : rang du robot (« CHEVALIER 3 ») plutôt que « IA n », puis la barre de réflexion.
	const rank=drwBotRank(a,id),w=rank.length * 6 * DRW_TXT_MIN
	drwVeil(g,0.8,x - w / 2 - 8,y - 1,w + 16,7,'shadow',2)
	drwText(g,rank,x - w / 2 - 7,y + 0.6,'ink',DRW_MIN)
	g.rect(x + w / 2 - 6,y + 1.8,12,2.6,DRW_RIM2,1)
	if (frac > 0) g.rect(x + w / 2 - 6,y + 1.8,12 * frac,2.6,'band',1)
}

// Cases atteignables du joueur du tour (DESIGN §5). NOTE 2026-11 : lues dans s.plaReach ; la recherche du dessin
// ignorait les passages.
function drwReach(s,g,a,v) {
	const reach=isArr(s.plaReach) ? s.plaReach : [],pl=a.players[v.turn]
	if (reach.length === 0 || !pl) return
	const color=pl.color
	for (let q=0; q < reach.length; q++) {
		const c=reach[q] % s.cols,r=(reach[q] - c) / s.cols
		g.alpha(0.14)
		g.rect(v.L.x + c * v.cell + 1,v.L.y + r * v.cell + 1,v.cell - 2,v.cell - 2,color,v.cell * 0.18)
		g.alpha(0.75)
		g.circle(terCellX(v.L,c),terCellY(v.L,r),v.cell * 0.09,color)
	}
	g.alpha(1)
}

// ===== Effets qui durent (s.fx : suie, étincelles, pierre qui tombe, pétard de dalle) =====
const DRW_SPARK_T=rulSteps(SPARK_SECONDS),DRW_SOOT_T=rulSteps(SOOT_SECONDS)
const DRW_FX_T={ spark: DRW_SPARK_T,soot: DRW_SOOT_T,stone: rulSteps(STONE_FALL_SECONDS),
	drop: rulSteps(DROP_SECONDS),zoom: rulSteps(ZOOM_SECONDS),warp: DRW_SPARK_T,portal: DRW_SPARK_T,
	frost: DRW_SPARK_T,poof: DRW_SOOT_T,salute: DRW_SOOT_T }
const DRW_PUFFS=5

function drwEffects(s,g,a,v) {
	const cs=v.cell
	for (let k=0; k < s.fx.length; k++) {
		const f=s.fx[k]
		// Durée : f.d, sinon celle du genre ; boss abattu (p = -1) : double.
		const total=f.d > 0 ? f.d : f.k === 'poof' && f.p < 0 ? DRW_FX_T.poof * 2 : DRW_FX_T[f.k]
		if (!total || !isFinite(f.x) || !isFinite(f.y)) continue
		const u=a.clamp(1 - f.t / total,0,1),x=terCellX(v.L,f.x),y=terCellY(v.L,f.y)
		if (f.k === 'spark') {
			g.alpha(1 - u)
			g.circle(x,y,cs * (0.3 + 0.5 * u),DRW_WHITE)
			for (let i=0; i < 6; i++) {
				const ang=i * Math.PI / 3 + 0.4
				drwStar(g,x + Math.cos(ang) * cs * (0.3 + 0.6 * u),y + Math.sin(ang) * cs * (0.3 + 0.6 * u),cs * 0.16,u * 4,'fire2')
			}
			g.alpha(1)
		} else if (f.k === 'soot' || f.k === 'salute') drwSoot(s,g,a,f,x,y,u,cs)
		else if (f.k === 'stone') {
			const fall=(1 - u) * (1 - u)
			g.alpha(0.25 + 0.35 * u)
			g.ellipse(x,y + cs * 0.1,cs * (0.2 + 0.3 * u),cs * (0.1 + 0.15 * u),'shadow')
			g.alpha(1)
			drwStoneBlock(g,x - cs / 2,y - cs / 2 - fall * cs * 2.6,cs)
			if (u > 0.85) {
				g.alpha((1 - u) * 5)
				for (let i=0; i < 4; i++) g.circle(x + (i - 1.5) * cs * 0.4,y + cs * 0.4,cs * 0.16,DRW_STONE_HI)
				g.alpha(1)
			}
		} else if (f.k === 'warp' || f.k === 'portal') {
			g.alpha(1 - u)
			g.ring(x,y,cs * (0.2 + 0.5 * u),drwColor(a,f.p,'portal'),mMax(1,cs * 0.09))
			drwStar(g,x,y,cs * 0.35 * (1 - u),u * 6,'ink')
			g.alpha(1)
		} else if (f.k === 'poof' || f.k === 'frost') {
			g.alpha(0.8 * (1 - u))
			for (let i=0; i < DRW_PUFFS; i++) {
				const ang=i * Math.PI * 2 / DRW_PUFFS + 0.5,rad=cs * (0.15 + 0.5 * u)
				g.circle(x + Math.cos(ang) * rad,y + Math.sin(ang) * rad * 0.7,cs * (0.2 + 0.1 * u),f.k === 'frost' ? 'ice' : DRW_SOOT)
			}
			drwStar(g,x,y - cs * 0.3 * u,cs * 0.3,u * 5,f.k === 'frost' ? DRW_WHITE : 'band')
			g.alpha(1)
		} else if (f.k === 'drop') {
			g.alpha(1 - u)
			g.ring(x,y,cs * (0.7 - 0.35 * u),'trap',mMax(1,cs * 0.1))
			g.alpha(1)
		} else if (f.k === 'echo') drwEcho(g,a,f,x,y,u,cs)
	}
}

// Caisse jumelle fermée (A4) : la couleur de l'objet, jamais l'objet, pour une course ouverte.
function drwEcho(g,a,f,x,y,u,cs) {
	const tone=drwItemTone(drwItemInfo(f.p))
	g.alpha(0.9 * (1 - u))
	g.ring(x,y,cs * (0.25 + 0.35 * u),tone,mMax(1,cs * 0.08))
	g.alpha(1)
	const flick=!drwOn(a,DRW_SPARK_HZ)
	drwStar(g,x + cs * 0.22,y - cs * 0.22,cs * (flick ? 0.24 : 0.17) * (1 - 0.5 * u),u * 5,tone)
}

// Suie d'un éliminé (K2, K3) ; 'salute' : suie dorée des robots qui se retirent (DESIGN §4.5).
function drwSoot(s,g,a,f,x,y,u,cs) {
	const pl=a.players[f.p],gold=f.k === 'salute'
	if (pl && u < 0.75) {
		g.alpha(1 - u / 0.75 * 0.6)
		drwPerso(g,a,x,y,cs,pl.color,{ robot: pl.bot === true,soot: !gold,seed: f.p,place: pl.shape })
		g.circle(x,y + cs * PERSO_HAUT[(pl.shape | 0) & 7] * 0.8,cs * 0.1,gold ? 'band' : pl.color)
		g.alpha(1)
	}
	g.alpha(0.7 * (1 - u))
	for (let i=0; i < DRW_PUFFS; i++) {
		const ang=i * Math.PI * 2 / DRW_PUFFS + 0.3,rad=cs * (0.25 + 0.55 * u),px=x + Math.cos(ang) * rad
		const py=y - cs * 0.2 * u + Math.sin(ang) * rad * 0.6
		if (gold) drwStar(g,px,py - cs * 0.3 * u,cs * (0.2 + 0.08 * u),u * 5 + i,'band')
		else g.circle(px,py,cs * (0.22 + 0.12 * u),DRW_SOOT)
	}
	g.alpha(1)
}

// ===== Grand compte de l'Arcade (A1) : les 5 dernières secondes avant la mort subite, cerclées de rouge =====
// NOTE 2026-12 (décision 8) : jauge, pastille des 30 s et plaque du Plateau vont à la carte de droite (drwCards) ;
// ce grand événement reste seul au-dessus de la cour.
function drwBigLeft(s) {
	if (s.v !== 'arcade' || !(s.deadline > 0 && s.deadline < NO_DEADLINE) || s.n >= s.deadline) return 0
	const left=mCeil((s.deadline - s.n) / FPS)
	return left >= 1 && left <= STONE_COUNT_SECONDS ? left : 0
}

function drwBigCount(s,g,a,v) {
	if (!v.big) return
	const L=v.L,txt=String(drwBigLeft(s)),sz=2,w=(txt.length * 6 - 1) * sz + 14,x=L.x + L.w / 2
	const y=L.y - L.rim - 1 - L.band
	g.rect(x - w / 2,y - 1,w,7 * sz + 3,'shadow',3)
	g.frame(x - w / 2,y - 1,w,7 * sz + 3,'bad',1,3)
	drwStoneBlock(g,x - w / 2 + 2,y + 3.5 * (sz - 0.95),6 * 0.95)
	drwTextC(g,txt,x + 4,y + 0.6,'stone',sz)
}

// ===== Colonnes (décision 8) : une carte en haut de chacune, puis un panneau par joueur, dans les quatre modes =====
// Pixels logiques (maquettes de l'audit hud, 2026-12-01) ; panneau compact dès 3 joueurs par côté.
const DRW_COL_W=54,DRW_COL_MIN=30,DRW_CARD_H=24,DRW_PANEL_H=52,DRW_PANEL_H_COMPACT=31,DRW_PANEL_GAP=3
const DRW_NAME_CHARS=8
// Rangée des mutations du Puits sous sa carte de gauche (trois par rangée).
const DRW_MUT_ROW=9

// Colonnes, ou null sans place. slots[id] : { x, y, w, h, left, compact }, au côté et au rang de la pastille du
// bandeau du SDK. NOTE 2026-11 : avec les numéros pairs à gauche, deux joueurs changeaient de côté à 4.
function drwHudLayout(s,a,v) {
	const L=v.L
	// Q2-11 (Y2) : la colonne s'écarte du bord jusqu'à 12 px si la cour le permet, textes à 16 ; sinon à 3, et drwText
	// recadre.
	const room=L.x - L.rim - 6,w=mMin(DRW_COL_W,room)
	if (!(w >= DRW_COL_MIN)) return null
	const xl=3 + mMax(0,mMin(DRW_SAFE_X0 - 7,room - w)),n=drwSeats(s,a),half=mCeil(n / 2)
	let muts=0
	if (s.pit && isArr(s.pit.muts)) for (let j=0; j < s.pit.muts.length; j++) if (s.pit.muts[j] > 0) muts++
	const cardL=DRW_CARD_H + mCeil(muts / 3) * DRW_MUT_ROW,y0=a.top + 2 + cardL + DRW_PANEL_GAP
	const roomH=(a.H - 2 - y0) / mMax(1,half) - DRW_PANEL_GAP
	const h=mMax(20,mMin(half > 2 ? DRW_PANEL_H_COMPACT : DRW_PANEL_H,roomH)),slots=[]
	for (let id=0; id < n; id++) {
		const pos=drwHudPos(a,id),left=pos < half,rank=left ? pos : pos - half
		slots.push({ x: left ? xl : a.W - xl - w,y: y0 + rank * (h + DRW_PANEL_GAP),w: w,h: h,left: left,compact: h < 40 })
	}
	return { w: w,xl: xl,xr: a.W - xl - w,cardL: cardL,slots: slots }
}

// Carte : légende, valeur en gros, jauge (o.bar de 0 à 1) et détail (o.small) facultatifs.
// NOTE 2026-12 (2.12.1) : textes posés hors du cadre de 5 % (Y2), que drwText recadrait hors de la carte.
function drwCard(g,x,y,w,h,cap,big,tone,o) {
	const l=mMax(x + 2,DRW_SAFE_X0),room=mMin(x + w - 2,DRW_SAFE_X1) - l,cx=l + room / 2
	const fit=(s,m)=>a2(mMin(m,room / mMax(1,s.length * 6)))
	const a2=(z)=>mMax(DRW_TXT_MIN,z)
	g.rect(x,y,w,h,'shadow',3)
	// Q2-11 (Y1) : texte [longue, courte] : la première qui tient au plancher, sinon la dernière coupée, jamais plus petite.
	const cp=drwForm(cap,room)
	drwTextC(g,drwFit(cp,room,DRW_TXT_MIN),cx,y + 2,'stone',fit(cp,DRW_TXT_MIN))
	const zoom=o.zoom || 1
	// NOTE 2026-12 : zoom compris dans fit, sinon « 60 TOURS » sortait de l'écran à 8 (G2).
	const bg=drwForm(big,room),bs=fit(bg,1.15 * zoom)
	drwTextC(g,drwFit(bg,room,bs),cx,y + 12 - 3.5 * bs,tone,bs)
	if (o.bar !== undefined) {
		g.rect(x + 5,y + 16.4,w - 10,2,'pave',1)
		if (o.bar > 0) g.rect(x + 5,y + 16.4,(w - 10) * mMin(1,o.bar),2,o.barTone || 'bad',1)
	}
	const sm=o.small ? drwForm(o.small,room) : ''
	if (sm) drwText(g,drwFit(sm,room,DRW_TXT_MIN),cx,y + 18.8,o.smallTone || 'stone',DRW_MIN_C)
}

// Forme courte d'un nom : son premier mot (« CORTEGE ROYAL », « CORTEGE »).
function drwShort(str) {
	const t=String(str)
	return t.indexOf(' ') > 0 ? [t,t.slice(0,t.indexOf(' '))] : t
}

// Première forme ([longue, courte, ...] ou chaîne) qui tient dans room au plancher.
function drwForm(f,room) {
	if (!isArr(f)) return String(f)
	for (let k=0; k < f.length; k++) if (f[k].length * 6 * DRW_TXT_MIN <= room + DRW_TXT_MIN) return f[k]
	return f[f.length - 1]
}

function drwClock(sec) {
	return mFloor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60)
}

function drwHud(s,g,a,v) {
	const H=v.hud
	if (!H) return
	drwCards(s,g,a,v,H)
	for (let id=0; id < H.slots.length; id++) drwPanel(s,g,a,v,id,H.slots[id])
}

// À gauche : but, avancée et défi (A14) à la couleur du premier qui l'a relevé ; à droite : ce qui arrive.
function drwCards(s,g,a,v,H) {
	const w=H.w,y=a.top + 2
	if (s.pit) { drwPitCards(s,g,a,H,y); return }
	if (drwAdv(s)) { drwAdvCards(s,g,a,H,y); return }
	const due=s.deadline > 0 && s.deadline < NO_DEADLINE,alive=s.pl.filter((p)=>p && p.alive && !p.ghost).length
	// NOTE 2026-12 (2.11.0) : forme courte sans « DEFI : », sinon « DEFI : DERNI » dès 5 joueurs (Y1 coupe).
	const dare=s.dare && s.dare.k >= 0 && TECH_NAMES[s.dare.k] ? ['DEFI : ' + TECH_NAMES[s.dare.k],TECH_NAMES[s.dare.k]] : ''
	const dareTone=s.dare && s.dare.by >= 0 ? drwColor(a,s.dare.by,'band') : 'band'
	// MORT SUBITE ramassée (fx 'zoom') : la valeur grossit.
	let zoom=1
	for (let k=0; k < s.fx.length; k++) if (s.fx[k].k === 'zoom') zoom=1 + 0.4 * Math.sin(Math.PI * a.clamp(1 - s.fx[k].t / DRW_FX_T.zoom,0,1))
	const arc=s.v === 'arcade'
	// Q2-8 : match à a.opt.manches (arcWinsGoal) ; rounds.wins n'est que la borne du noyau.
	const wins=arc ? arcWinsGoal(a) : 0,rule=drwRule(s)
	if (arc) {
		// Idée 14 : la règle reste écrite toute la manche.
		const ruled=rule !== 'classique'
		const goal=ruled || wins ? ['PREMIER A ' + wins,wins + ' MANCHES'] : alive + ' EN JEU'
		drwCard(g,H.xl,y,w,H.cardL,'MANCHE ' + (a.round || 1),ruled ? DRW_RULES[rule] : goal,
			!ruled ? 'ink' : rule === 'revanche' ? 'bad' : 'band',
			{ small: dare || (ruled ? goal : alive + ' EN JEU'),smallTone: dare ? dareTone : 'stone' })
	} else drwCard(g,H.xl,y,w,H.cardL,['DERNIER DEBOUT','SURVIVRE'],alive + ' EN JEU','ink',{ small: dare,smallTone: dareTone })
	// Feu nourri (idée 15) : ni pierres ni élimination ; à droite, la fin. NOTE 2026-12 (2.12.1) : la Bannière a sa mort
	// subite (rulDeadline), qu'elle cachait sous « FIN DE LA MANCHE » : sa carte est celle du classique.
	if (arc && rule === 'feu') {
		const full=arcRoundSteps(s),sec=mMax(0,mCeil((full - s.n) / FPS))
		drwCard(g,H.xr,y,w,DRW_CARD_H,['FIN DE LA MANCHE','FIN DANS'],drwClock(sec),sec <= 10 ? 'bad' : 'ink',
			{ bar: a.clamp(s.n / mMax(1,full),0,1),barTone: rule === 'feu' ? 'fire' : 'band' })
		return
	}
	if (!due) return
	if (s.n >= s.deadline) {
		drwCard(g,H.xr,y,w,DRW_CARD_H,'PIERRES','MORT SUBITE','bad',{ zoom: zoom })
		return
	}
	const left=s.deadline - s.n,bar=a.clamp(s.n / s.deadline,0,1)
	if (arc) {
		const sec=mCeil(left / FPS)
		drwCard(g,H.xr,y,w,DRW_CARD_H,['MORT SUBITE DANS','MORT SUBITE'],drwClock(sec),sec <= 10 ? 'bad' : 'ink',{ bar: bar,barTone: 'stone',zoom: zoom })
	} else {
		// NOTE 2026-12 (2.12.1) : s.n compte les tours des vivants ; l'écran dit des tours de table.
		const tt=mCeil(left / mMax(1,alive))
		drwCard(g,H.xr,y,w,DRW_CARD_H,'PIERRES DANS',tt + (tt > 1 ? ' TOURS' : ' TOUR'),tt <= 1 ? 'bad' : 'ink',
			{ bar: bar,barTone: 'stone',zoom: zoom,small: 'DE TABLE' })
	}
}

// Aventure : niveau et reste à faire ; à droite les pièces.
function drwAdvCards(s,g,a,H,y) {
	const A=s.adv || {},boss=A.boss && !A.boss.dead ? A.boss : null,def=boss ? ADV_BOSSES[boss.k] : null
	const mons=isArr(A.mons) ? A.mons.filter((m)=>m && !m.dead).length : 0
	// NOTE 2026-12 (2.11.1, A1, A5) : les monstres n'ouvrent plus rien ; leur nombre reste écrit pour TOUS VAINCUS.
	const shut=drwShut(s)
	const big=boss ? drwShort(def ? def.name : 'BOSS') : shut > 0 ? (shut > 1 ? shut + ' HERSES' : 'HERSE') : ['AU PORTAIL','PORTAIL']
	const o=boss ? { bar: boss.hp / mMax(1,boss.max || (def ? def.hp : 1)),barTone: boss.guard ? 'iron' : 'bad' }
		: { small: mons ? ['MONSTRES ' + mons,'MONST. ' + mons] : ['TOUS VAINCUS','VAINCUS'],smallTone: mons ? 'stone' : 'ice' }
	const lv=(A.stage || 1) + '/' + ADV_LEVELS.length
	drwCard(g,H.xl,y,H.w,H.cardL,['NIVEAU ' + lv,'NIV ' + lv],big,boss ? 'bad' : shut ? 'iron' : 'band',o)
	// NOTE 2026-12 (2.11.1, A4) : rien ne presse, hors FURIE de la Galerie. Le garde-fou des herses (120 s) ne se
	// compte plus à l'écran : un chrono pousserait à courir, contre le contrat (§3.2) ; on ne dit que la cession faite.
	const sm=A.rage ? 'FURIE' : A.ceded ? ['HERSES CEDEES','CEDEES'] : ''
	drwCard(g,H.xr,y,H.w,DRW_CARD_H,'PIECES',String(A.coins || 0),'band',
		{ small: sm,smallTone: A.rage ? 'bad' : 'stone' })
}

// Puits (A15) : étage, contrat, record et mutations ; à droite la mèche. NOTE 2026-12 (L3-35) : record du cran et de
// l'effectif (pitRecord) ; a.best mêlait les crans.
function drwPitCards(s,g,a,H,y) {
	const P=s.pit,A=s.adv || {},rec='REC ' + pitRecord(s,a),Q=P.relays || []
	const boss=A.boss && !A.boss.dead ? ADV_BOSSES[A.boss.k] : null
	const goal=boss ? boss.name : (DRW_GOALS[P.goal] || '') + (P.goal === 'relays' ? ' ' + Q.filter((q)=>q.lit).length + '/' + Q.length : '')
	drwCard(g,H.xl,y,H.w,H.cardL,['ETAGE ' + P.depth,'NIV ' + P.depth],drwShort(goal),boss ? 'bad' : 'fire',{ small: rec,smallTone: 'ink' })
	let n=0
	for (let j=0; j < PIT_MUTS.length; j++) {
		if (!(P.muts && P.muts[j] > 0)) continue
		const ic=DRW_MUT_ICONS[PIT_MUTS[j].key],ix=H.xl + 4 + (n % 3) * mFloor((H.w - 6) / 3)
		const iy=y + DRW_CARD_H - 1 + mFloor(n / 3) * DRW_MUT_ROW
		if (ic) g.poly(ic[1].map((p)=>[ix + p[0] * 7,iy + p[1] * 7]),ic[0])
		if (P.muts[j] > 1) drwText(g,P.muts[j],ix + 8,iy + 1,'ink',0.7)
		n++
	}
	// NOTE 2026-12 (2.11.1, P1, P4) : plus de mèche ; secondes avant que le front atteigne les trous, et l'Élan d'équipe
	// (barre en cinq crans), qui ne vaut que des points.
	const el=mMax(1,mMin(5,P.elan || 1)),st=drwFrontLeft(s),sec=mCeil(mMax(0,st) / FPS)
	const call=P.call > 0
	// NOTE 2026-12 (intégration 2.11.1) : le mot dans la légende et le nombre seul en gros ; « 0:28 » et « APPEL 4 » en gros
	// sortaient de la zone sûre (Y2) sur la carte de droite.
	const big=call ? String(mCeil(P.call / FPS)) : st < 0 ? (boss ? 'TENEZ' : 'PLONGEZ') : sec >= 60 ? drwClock(sec) : String(sec)
	const cap=call ? ['DERNIER APPEL','APPEL'] : ['LE SOL TOMBE','SOL']
	drwCard(g,H.xr,y,H.w,DRW_CARD_H,cap,big,call || st >= 0 && sec <= 10 ? 'bad' : 'ink',
		{ bar: el / 5,barTone: 'band',small: ['ELAN X' + el + ' PIECES ' + (A.coins || 0),'ELAN X' + el,'X' + el],smallTone: el > 1 ? 'band' : 'stone' })
}

// Panneau ; en compact, vies dans l'en-tête et sans ligne d'état. NOTE 2026-12 (décision 8) : hors Plateau, rien ne
// montrait la fiche, quand mèche et portée changent vite.
function drwPanel(s,g,a,v,id,S) {
	const p=s.pl[id],pl=a.players[id]
	if (!p || !pl) return
	const rt=s.v !== 'plateau',ghost=drwIsGhost(s,id),out=!p.alive && !ghost
	const away=drwAdv(s) && s.adv && s.adv.away ? s.adv.away[id] || 0 : 0,c=S.compact
	drwVeil(g,0.85,S.x,S.y,S.w,S.h,'shadow',3)
	g.rect(S.left ? S.x : S.x + S.w - 2,S.y + 3,2,S.h - 6,pl.color,1)
	// Q2 : en camps, filet à la couleur du camp ; P12 : son signe au coin du dehors, comme au bandeau.
	const side=drwSide(a,id)
	if (side >= 0) g.rect(S.x + 3,S.y,S.w - 6,1.6,DRW_SIDE_TONES[side],0.8)
	g.camp(id,S.left ? S.x + 1.5 : S.x + S.w - 1.5,S.y + 1.5,2.8)
	if (id === v.turn) g.frame(S.x - 0.5,S.y - 0.5,S.w + 1,S.h + 1,pl.color,1.2,3.5)
	if (out) g.alpha(0.45)
	// NOTE 2026-12 (2.12.1) : contenu hors du cadre de 5 % (Y2) ; drwText recadrait les textes seuls, sur les icônes.
	const ix=mMax(S.left ? S.x + 4 : S.x + 2,DRW_SAFE_X0),cw=mMin(S.x + S.w - (S.left ? 2 : 4),DRW_SAFE_X1) - ix
	const y=S.y
	// Étroite : sans bouille, la bande dit qui est qui. Q2-11 : numéro de place dans un carré (le rang du tour : disque).
	const narrow=cw < 44
	if (!narrow) {
		drwPerso(g,a,ix + 4,y + 6.5,10,pl.color,{ robot: pl.bot === true,crown: id === v.lead && !ghost,soot: out,
			ghost: ghost,seed: id * 1.7,place: pl.shape })
	}
	const sx=narrow ? ix + 0.5 : ix + 10
	g.rect(sx,y + 2.2,5.4,6.2,pl.color,1)
	drwText(g,id + 1,sx + 2.7,y + 2.6,'night',DRW_MIN_C)
	const nx=sx + 7
	// Pseudo coupé avant le crâne (A7), jamais dessous (Q2-11). NOTE 2026-12 (2.11.0) : en compact, numéro et crâne n'en
	// laissaient qu'une lettre (« 2 M ») : le crâne passe sur la bouille (B6).
	const marked=drwMarked(s,id),onFace=marked && c && !narrow
	const room=cw - (nx - ix) - (c ? 10 : 8) - (marked && !onFace ? (c ? 16 : 8) : 0)
	const ns=a.clamp(room / mMax(1,String(pl.name || '').trim().length * 6),DRW_TXT_MIN,0.85)
	drwText(g,drwFit(pl.name,room,ns),nx,y + 3.4,pl.color,ns)
	// A5 : dans combien de tours il joue (s.plaOrder) ; rien pour le joueur du tour, encadré.
	const order=!rt && isArr(s.plaOrder) ? s.plaOrder[id] : 0
	if (order >= 1 && id !== v.turn && !out) {
		const ox=c ? ix + 8 : ix + cw - 3.5,oy=c ? y + 10.5 : y + 6.5
		g.circle(ox,oy,3.6,order === 1 ? pl.color : DRW_RIM2)
		drwText(g,order,ox,oy - 2.3,order === 1 ? 'night' : 'ink',DRW_MIN_C)
	}
	// A7 : crâne de qui a noirci un revenant, jusqu'à la vengeance.
	if (marked) drwSkull(g,onFace ? ix + 7 : c ? ix + cw - 21 : ix + cw - 11,onFace ? y + 9 : y + 6.5)
	const lives=mMax(0,p.lives),rule=drwRule(s)
	if (c) {
		// Feu nourri, Bannière : sans élimination, étincelles ou port.
		if (!ghost && !out && (rule === 'feu' || rule === 'banniere')) drwRuleTally(s,g,a,id,ix + cw - 9,y + 6.6,rule)
		else if (!ghost && !out) {
			drwHeart(g,ix + cw - 8,y + 6.6,2.6,'bad')
			drwText(g,lives,ix + cw - 4.6,y + 4.4,'ink',DRW_MIN)
		}
	} else if (!ghost) {
		// NOTE 2026-11 : +1 VIE sans plafond au Plateau (C2-026) : au-delà de 5 cœurs, le surplus s'écrit. NOTE 2026-12 :
		// capacités gagnées au bout de la rangée des cœurs (drwPerks), qui cède des cœurs au « +n » plutôt que de déborder.
		const pw=out ? 0 : drwPerkRow(g,drwPerks(p,rt),ix + cw,y + 16)
		let shown=mMin(MAX_LIVES_RT,lives)
		if (shown * 6.5 + 2 > cw - pw) shown=mMax(1,mFloor((cw - pw - 11) / 6.5))
		for (let k=0; k < shown; k++) drwHeart(g,ix + 3 + k * 6.5,y + 16,2.6,'bad')
		if (lives > shown) drwText(g,'+' + (lives - shown),ix + 1 + shown * 6.5,y + 13.9,'bad',DRW_MIN)
	}
	// NOTE 2026-12 (coop à 8, L3-35) : sous 29 px (Puits à 8 et mutations), la 2e rangée compacte débordait : r2 à -1.
	const r1=c ? y + 16.5 : y + 25.5,r2=c ? (S.h >= 29 ? y + 25.5 : -1) : y + 34.5
	if (ghost) drwPanelGhost(s,g,a,id,ix,cw,r1,r2,pl.color)
	else if (c && (out || away > 0)) {
		const n=mCeil(away / FPS),tx=out ? 'SORTI' : drwForm(['RETOUR ' + n + ' S','DANS ' + n,n + ' S'],cw)
		drwText(g,drwFit(tx,cw,DRW_TXT_MIN),ix + cw / 2,r1 - 2.4,out ? 'stone' : 'ice',DRW_MIN_C)
	} else drwPanelStats(s,g,a,v,id,p,ix,cw,r1,r2,rt,c)
	if (!c) {
		const st=drwPanelStatus(s,a,id,p,ghost,out,away,rt)
		if (st) drwText(g,drwFit(drwForm(st[0],cw),cw,DRW_TXT_MIN),ix + cw / 2,y + S.h - 8.5,st[1],DRW_MIN_C)
	}
	g.alpha(1)
}

// Texte coupé à w (Y1 : on coupe, jamais sous DRW_TXT_MIN).
function drwFit(str,w,size) {
	const t=String(str || '').trim(),n=mMax(1,mFloor((w + size) / (6 * mMax(DRW_TXT_MIN,size))))
	return t.length <= n ? t : t.slice(0,n).trim()
}

function drwSparks(s,id) {
	return s.sparks ? s.sparks[id] || 0 : 0
}

// Feu nourri : étincelles de la manche (s.sparks[id]) ; Bannière : secondes de port (s.banner.held[id]).
function drwRuleTally(s,g,a,id,x,y,rule) {
	const n=rule === 'feu' ? drwSparks(s,id) : mFloor(((s.banner && s.banner.held && s.banner.held[id]) || 0) / FPS)
	if (rule === 'feu') drwStar(g,x,y,2.8,a.t * 3,'fire2')
	else drwBannerShape(g,a,x - 1.5,y + 3,7,a.players[id].color,id)
	drwText(g,n,x + 3.6,y - 2.3,'ink',DRW_MIN)
}

// Pétards, portée, mèche, vitesse sur les rangées r1 et r2. Mèche « 1,2 S » ou « 4 T » (Plateau), rouge au minimum ;
// vitesse : cran de 1 à 7, ou pas par tour. Q2-11 : en compact, mèche et vitesse seulement si changées. NOTE 2026-12
// (demande du propriétaire, 2026-12-14) : portée en deux flammes, vitesse en cases vertes allumées ; en compact, les
// capacités gagnées prennent la moitié laissée libre, sinon le bout de la rangée des cases, qui se serrent.
function drwPanelStats(s,g,a,v,id,p,ix,cw,r1,r2,rt,c) {
	// Panneau d'une seule rangée (8 joueurs et mutations du Puits) : la poussée au bout de r1, qui se resserre.
	const one=c && r2 < 0 ? drwPerks(p,rt) : []
	for (let k=3; k > 0 && drwPerkW(one) > cw * 0.3; k--) one.pop()
	const pw=one.length > 0 ? drwPerkRow(g,one,ix + cw,r1) + 1 : 0
	const vs=0.72,bx=ix + (cw - pw) * 0.56,cap=mMax(0,p.cap || 0),stock=a.clamp(p.stock || 0,0,cap)
	const step=mMin(3.8,(bx - ix - 10) / mMax(1,cap))
	drwPicto(g,'bomb',ix + 3,r1,3.4,'ink')
	if (cap > 0 && step >= 2.8) {
		for (let k=0; k < cap; k++) g.circle(ix + 9 + k * step,r1,1.3,k < stock ? 'ink' : DRW_RIM2)
	} else drwText(g,drwFit(stock + '/' + cap,bx - ix - 8,DRW_TXT_MIN),ix + 7.5,r1 - 3.5 * DRW_TXT_MIN,'ink',DRW_MIN)
	drwPicto(g,'flames',bx + 3,r1,3.4,'fire')
	drwText(g,mMax(0,p.range),bx + 7.5,r1 - 3.5 * vs,'ink',vs)
	// Décision 8 : en Équilibrés, la mèche du Plateau s'arrête à RUL_FUSE_MIN_TURNS, pas à 1.
	const low=rt ? p.fuse <= rulSteps(FUSE_MIN_RT) : p.fuse <= (rulBalanced(a) ? RUL_FUSE_MIN_TURNS : 1)
	const fuseStart=rt ? DRW_FUSE_REF : START_FUSE_TURNS,spdStart=rt ? SPEED_START : plaMoves(a)
	const showFuse=r2 >= 0 && (!c || p.fuse !== fuseStart)
	const showSpd=r2 >= 0 && (!c || (rt ? mAbs(p.speed - spdStart) > 0.01 : p.moves !== spdStart))
	if (showFuse) {
		const num=rt ? (mRound(p.fuse / FPS * 10) / 10).toFixed(1).replace('.',',') : String(mMax(0,p.fuse))
		// Sans place, l'unité saute : la virgule dit les secondes. NOTE 2026-12 (2.12.1) : plus de « T » au Plateau, la
		// mèche baisse à chaque tour joué, comme le chiffre de ses pétards.
		const fuse=rt && (num.length + 2) * 6 * DRW_TXT_MIN <= bx - ix - 8.5 ? num + ' S' : num
		const fs=a.clamp((bx - ix - 8.5) / (fuse.length * 6),DRW_TXT_MIN,vs)
		drwPicto(g,'fuse',ix + 3,r2,3.4,'fire')
		drwText(g,drwFit(fuse,bx - ix - 8.5,fs),ix + 7.5,r2 - 3.5 * fs,low ? 'bad' : 'ink',fs)
	}
	const perks=c && r2 >= 0 ? drwPerks(p,rt) : []
	// La poussée d'abord : bouclier et Mèche folle, passagers, se voient aussi sur la bouille.
	for (let k=3; k > 0 && drwPerkW(perks) > (showFuse ? ix + cw - bx - (showSpd ? 12 : 0) : bx - ix); k--) perks.pop()
	let end=ix + cw
	if (perks.length > 0) end-=showFuse ? (drwPerkRow(g,perks,end,r2),drwPerkW(perks) + 1) : (drwPerkRow(g,perks,bx - 1,r2),0)
	if (showSpd) {
		// Depuis SPEED_MIN : depuis SPEED_START, départ et « - VITESSE » restaient à 1. Au Plateau, pas restants du tour.
		const nc=rt ? 7 : RUL_CAP_MOVES,st=(end - bx - 1) / nc
		const lit=rt ? a.clamp(1 + mRound((p.speed - SPEED_MIN) / SPEED_STEP),1,7) : mMax(0,id === v.turn ? p.movesLeft : p.moves)
		for (let k=0; k < nc; k++) g.rect(bx + 1 + k * st,r2 - 2.2,st * 0.7,4.4,k < lit ? 'good' : DRW_RIM2,0.5)
	}
	// Idée 51 : BRELAN en cours (p.brelan : fam, n, done), trois pastilles.
	const B=p.brelan
	if (B && B.n > 0 && !B.done && !c && r2 >= 0) {
		const tone=DRW_FAM_TONE[B.fam] || 'band'
		for (let k=0; k < RUL_BRELAN_RUN; k++) g.circle(bx + 3 + k * 4,r2 + 6,1.2,k < B.n ? tone : DRW_RIM2)
	}
}

// Capacités gagnées, [icône, couleur, cran] : poussée (cran de vitesse du pétard poussé, qui file jusqu'au mur), bouclier
// (temps réel), Mèche folle armée sur le prochain pétard. Rien sans elles.
function drwPerks(p,rt) {
	const L=[]
	if (p.push > 0) L.push(['push','ice',p.push])
	if (rt && p.inv > 0) L.push(['shield','ice',0])
	if (p.wild > 0) L.push(['wild','bad',0])
	return L
}

function drwPerkW(L) {
	return L.reduce((w,q)=>w + 8 + (q[2] ? 4 : 0),0)
}

// Capacités alignées à droite sur right ; rend leur largeur.
function drwPerkRow(g,L,right,y) {
	let x=right
	for (let k=L.length - 1; k >= 0; k--) {
		if (L[k][2]) { x-=4; drwText(g,L[k][2],x,y - 3.5 * DRW_TXT_MIN,'ink',DRW_MIN) }
		drwPicto(g,L[k][0],x - 4,y,3.2,L[k][1])
		x-=8
	}
	return right - x
}

// A7 : jauge du revenant ; l'étoile dit qu'il peut lancer.
function drwPanelGhost(s,g,a,id,ix,cw,r1,r2,color) {
	const size=a.clamp(cw / 48,DRW_TXT_MIN,0.75)
	drwTextC(g,drwFit('REVENANT',cw,size),ix + cw / 2,r1 - 3.5 * size,'portal',size)
	const frac=drwReload(s,a,id)
	if (r2 < 0) return
	g.rect(ix + 2,r2 - 1.2,cw - 8,2.4,'pave',1.2)
	if (frac > 0) g.rect(ix + 2,r2 - 1.2,(cw - 8) * frac,2.4,frac >= 1 ? color : 'portal',1.2)
	if (frac >= 1) drwStar(g,ix + cw - 2.5,r2,2.6,a.t * 6,'fire2')
}

// Ligne d'état : [texte, couleur] ou null, la plus urgente.
function drwPanelStatus(s,a,id,p,ghost,out,away,rt) {
	const pl=a.players[id]
	if (out) return ['SORTI','stone']
	if (p && p.dove) return ['PLONGE','fire']
	if (ghost) return null
	if (away > 0) return ['RETOUR ' + mCeil(away / FPS) + ' S','ice']
	const rule=drwRule(s)
	if (rule === 'feu') return [drwSparks(s,id) + ' ETINCELLES','fire2']
	// NOTE 2026-12 (2.12.1) : le cumul et le but (« 7/20 S ») ; « 7 S » seul ne disait pas qu'on gagne à 20.
	if (rule === 'banniere' && s.banner && s.banner.by === id) {
		const held=mFloor(drwBannerHeld(s,a,id) / FPS) + '/' + mRound(drwBannerNeed(s.banner) / FPS) + ' S'
		return [['BANNIERE ' + held,held],'band']
	}
	if (rt && p.inv > 0) return ['PROTEGE','ice']
	if (s.v === 'arcade' && s.arc && s.arc.crown === id) return [DRW_BOUNTY,'band']
	if (pl.bot) return [drwBotRank(a,id),'stone']
	const grade=s.meta && s.meta.grade ? s.meta.grade[id] : 0
	return ['GRADE ' + (grade || 1),'band']
}

function drwSkull(g,x,y) {
	g.circle(x,y - 0.3,3,DRW_SOOT)
	g.rect(x - 1.8,y + 1.2,3.6,1.8,DRW_SOOT,0.6)
	for (let k=-1; k <= 1; k+=2) g.circle(x + k * 1.1,y - 0.6,0.8,'night')
}

// Point du panneau d'une caractéristique, où vole l'icône ramassée ; null sans colonnes.
function drwStatAt(v,id,stat) {
	const S=v.hud && v.hud.slots[id]
	if (!S) return null
	const ix=S.left ? S.x + 4 : S.x + 2,cw=S.w - 6,r1=S.compact ? S.y + 16.5 : S.y + 25.5
	const r2=S.compact ? S.y + 25.5 : S.y + 34.5
	if (stat === 'lives') return S.compact ? [ix + cw - 8,S.y + 6.6] : [ix + 10,S.y + 16]
	if (stat === 'bomb') return [ix + 3,r1]
	if (stat === 'range') return [ix + cw * 0.56 + 3,r1]
	if (stat === 'fuse') return [ix + 3,r2]
	if (stat === 'speed') return [ix + cw * 0.56 + 3,r2]
	if (stat === 'push') return S.compact ? [ix + cw - 6,r2] : [ix + cw - 6,S.y + 16]
	return [ix + cw / 2,S.y + S.h - 6]
}

// Décision 9 : au ramassage ('pick' : x, y, p, id), l'icône vole à sa ligne du panneau, où un anneau s'ouvre. NOTE
// 2026-12 (2.12.1) : le DECRET vole au quart qu'il vise (s.decree) ; vers la carte des pierres, on lisait « pierres
// plus tôt ». Sans colonnes, elle monte et s'efface.
const DRW_PICK_T=rulSteps(0.8)

function drwPickFlights(s,g,a,v) {
	for (let k=0; k < s.fx.length; k++) {
		const f=s.fx[k]
		if (f.k !== 'pick' || !isFinite(f.x) || !isFinite(f.y)) continue
		const info=drwItemInfo(f.id),u=a.clamp(1 - f.t / (f.d > 0 ? f.d : DRW_PICK_T),0,1),x0=terCellX(v.L,f.x)
		const y0=terCellY(v.L,f.y)
		const D=info && info.stat === 'stones' && s.decree,L=v.L
		const to=D ? [L.x + L.w * (D.q % 2 ? 0.75 : 0.25),L.y + L.h * (D.q > 1 ? 0.75 : 0.25)] : drwStatAt(v,f.p,info ? info.stat : '')
		const R0=v.cell * DRW_ITEM_R
		if (!to) {
			g.alpha(1 - u)
			drwItem(g,f.id,s.chest && s.chest.it,x0,y0 - u * v.cell * 1.5,R0,0)
			g.alpha(1)
			continue
		}
		// Départ doux, arc qui monte : l'œil suit l'icône jusqu'à la colonne.
		const e=u * u * (3 - 2 * u),x=x0 + (to[0] - x0) * e,y=y0 + (to[1] - y0) * e - Math.sin(Math.PI * e) * 14
		if (u < 0.85) drwItem(g,f.id,s.chest && s.chest.it,x,y,R0 + (3.6 - R0) * e,0)
		else {
			const k2=(u - 0.85) / 0.15
			g.alpha(1 - k2)
			g.ring(to[0],to[1],3.5 + k2 * 5,drwItemTone(info),1.2)
			g.alpha(1)
		}
	}
}

// ===== Écrans ENJEUX (6 s avant de jouer) et BILAN (5 s avant la fin), DESIGN §7.2 =====
const DRW_SHEET_TOP=38,DRW_STAKES_DROP=5,DRW_SHEET_LEFT=104,DRW_MEDALS=['band','iron','crate']

function drwSheet(s,g,a,title,tone) {
	drwVeil(g,0.93,4,a.top + 2,a.W - 8,a.H - a.top - 4,'night',6)
	g.frame(4,a.top + 2,a.W - 8,a.H - a.top - 4,tone,1.2,6)
	drwTextC(g,title,a.W / 2,a.top + 5,tone,1.3)
	const full=(s.phase === PH_STAKES ? MET_STAKES_SECONDS : MET_BILAN_SECONDS) * FPS
	const left=a.clamp((s.timer || 0) / full,0,1)
	if (s.phase !== PH_OVER && left > 0) g.rect(10,a.H - 5,(a.W - 20) * left,1.5,tone,0.75)
	const n=a.players.length
	return mMin(20,(a.H - DRW_SHEET_TOP - 7) / mMax(1,n))
}

// Avancée vers le grade suivant ; une XP négative se lit comme zéro.
function drwXpBar(g,m,id,x,y,w) {
	const grade=m.grade ? m.grade[id] || 1 : 1,xp=m.xp ? mMax(0,m.xp[id] || 0) : 0
	const frac=mMax(0,mMin(1,xp / mMax(1,metThreshold(grade))))
	g.rect(x,y,w,1.6,DRW_RIM2,0.8)
	if (frac > 0) g.rect(x,y,w * frac,1.6,'good',0.8)
}

function drwSheetRow(s,g,a,id,y,rh) {
	const pl=a.players[id],m=s.meta || {}
	drwVeil(g,id % 2 === 0 ? 0.35 : 0.18,8,y,a.W - 16,rh - 1,'pave2',2)
	drwPerso(g,a,15,y + rh * 0.5,mMin(12,rh * 0.85),pl.color,{ robot: pl.bot,seed: id,place: pl.shape })
	g.camp(id,20.5,y + 2.6,2.2)
	const sz=mMin(0.8,rh / 11),my=y + rh / 2,mid=my - 3.5 * sz,low=my + 3.6 * sz
	drwText(g,String(pl.name || '').slice(0,DRW_NAME_CHARS),23,mid,pl.color,sz)
	// Palmarès (MT-016, MT-113) ; aux ENJEUX, compte aidé (A6, s.meta.aid) : « AVANCE n ».
	const aid=s.phase === PH_STAKES && isArr(m.aid) ? m.aid[id] || 0 : 0
	if (aid > 0 && rh >= 12) drwText(g,'AVANCE ' + aid,23,low,pl.color,sz * 0.6)
	// Idée 59a : revanche demandée au BILAN (s.meta.rematch) à la place du palmarès.
	else if (s.phase !== PH_STAKES && isArr(m.rematch) && m.rematch[id] && rh >= 12) {
		drwText(g,'REVANCHE ?',23,low + 0.8,'band',DRW_MIN)
	} else if (m.acc && m.acc[id] && m.wins && rh >= 12) {
		drwText(g,(m.wins[id] || 0) + 'V ' + (m.losses[id] || 0) + 'D',23,low,'stone',sz * 0.6)
	}
	// Idée 54 : robot : rang sous le pseudo, tempérament à la place du grade.
	if (pl.bot) {
		if (rh >= 12) drwText(g,drwBotRank(a,id),23,low + 0.8,'stone',DRW_MIN)
		const tp=aiTemper(s,id)
		drwText(g,tp >= 0 ? AI_TEMPERS[tp] : drwBotRank(a,id).split(' ')[1],74,my - 3.5 * DRW_TXT_MIN,'ink',DRW_MIN)
		return
	}
	if (!m.acc || !m.acc[id]) { drwText(g,'INVITE',74,mid,'stone',sz); return }
	drwStar(g,76,my,3,0,'band')
	drwText(g,m.grade ? m.grade[id] : 1,81,mid,'band',sz)
	// Pièce pleine si mise (s.meta.part) ; aux ENJEUX la mise réelle (A6), sinon le solde.
	if (s.phase === PH_STAKES && (s.novice === true || m.lite)) { drwXpBar(g,m,id,73,low + 0.6,26); return }
	const bets=isArr(m.part) && m.part.includes(id)
	const bet=s.phase === PH_STAKES && bets ? drwStakeOf(m,id) : -1
	g.circle(92,my,2.6,bets ? 'band' : 'stone')
	drwText(g,bet >= 0 ? bet : m.gold ? m.gold[id] : 0,96,mid,bet >= 0 ? 'band' : 'ink',sz * 0.85)
	drwXpBar(g,m,id,73,low + 0.6,26)
}

// Mise réelle (A6) : somme des paliers (s.meta.tiers), sinon la mise commune.
function drwStakeOf(m,id) {
	if (!isArr(m.tiers) || m.tiers.length === 0) return m.stake > 0 ? m.stake : 0
	let sum=0
	for (let t=0; t < m.tiers.length; t++) {
		const tier=m.tiers[t]
		if (tier && isArr(tier.ids) && tier.ids.includes(id) && isFinite(tier.amount)) sum+=tier.amount
	}
	return sum
}

function drwSigned(g,val,x,y,size,unit) {
	const v=isFinite(val) ? mRound(val) : 0,txt=(v > 0 ? '+' : '') + v + (unit ? ' ' + unit : '')
	drwTextC(g,txt,x,y,v > 0 ? 'good' : v < 0 ? 'bad' : 'stone',size)
}

function drwStakes(s,g,a) {
	const m=s.meta || {},n=a.players.length,rh0=drwSheet(s,g,a,'ENJEUX','band')
	// NOTE 2026-12 (Y15) : médailles des rangs et GAGNE ou PERD passaient sous le titre centré (« ENJEUX » sur « 1 » et
	// « 2 ») ; la table des ENJEUX descend de DRW_STAKES_DROP, le BILAN garde DRW_SHEET_TOP. Pied de 10 px et non 7 : à 8, la
	// ligne basse du dernier rang, remontée dans le cadre de 5 % du bord, couvrait son pseudo.
	const stakesTop=DRW_SHEET_TOP + DRW_STAKES_DROP
	// Q2-2 : groupe neuf (s.novice) : ni or ni rivalités aux ENJEUX.
	const calm=s.novice === true || !!m.lite
	// Rivalités (A18) : bande sous la table, aux lignes de 16 px au plus.
	const pairs=calm ? [] : drwPairs(m,a)
	// NOTE 2026-11 : place des lignes de drwGrown, qui à 8 couvraient les rivalités ou la dernière ligne.
	const low=(isArr(m.grown) ? m.grown.length : 0) * DRW_GROWN_GAP,rh=mMin(pairs.length > 0 ? 16 : rh0,
		(a.H - stakesTop - 10 - (pairs.length > 0 ? DRW_RIVAL_H : 0) - low) / mMax(1,n))
	// Bête noire (s.meta.nem[id], -1 sans) : bout des lignes.
	const foes=isArr(m.nem) && !calm ? m.nem : []
	let foeCol=0
	for (let id=0; id < n; id++) if (foes[id] >= 0 && foes[id] !== id && a.players[foes[id]]) foeCol=12
	const table=m.table || []
	let ranks=0
	for (let id=0; id < table.length; id++) if (table[id]) ranks=mMax(ranks,table[id].length)
	const cw=ranks > 0 ? mMin(40,(a.W - DRW_SHEET_LEFT - 30 - foeCol) / ranks) : 0
	// Sans deux participants, ni mise ni cagnotte. NOTE 2026-11 : paliers (A6) : « MISE n » si tous misent autant.
	const flat=!(isArr(m.tiers) && m.tiers.length > 1)
	if (m.stake > 0 && flat && !calm) drwText(g,'MISE ' + m.stake,12,a.top + 7,'band',0.8)
	// Colonne r de l'or : r-ième miseur (metTable), à dire si un invité ou un robot joue.
	if (m.stake > 0 && !calm && isArr(m.part) && m.part.length < ranks) drwText(g,'OR PAR RANG DE MISEUR',12,a.top + 15,'stone',0.5)
	if (m.pot > 0 && !calm) drwText(g,'CAGNOTTE ' + m.pot,a.W - 12,a.top + 7,'band',{ size: 0.8,align: 'right' })
	drwWinAll(s,g,a,a.top + 12.6)
	for (let r=0; r < ranks; r++) {
		const cx=DRW_SHEET_LEFT + 18 + (r + 0.5) * cw
		// Camps : gagnant puis perdant, en toutes lettres.
		if (m.sides && ranks <= 2) { drwText(g,r === 0 ? 'GAGNE' : 'PERD',cx,stakesTop - 6.4,r === 0 ? 'good' : 'stone',DRW_MIN_C); continue }
		g.circle(cx,stakesTop - 4,3.6,DRW_MEDALS[r] || 'stone')
		drwTextC(g,r + 1,cx,stakesTop - 6.4,'night',0.7)
	}
	for (let id=0; id < n; id++) {
		const y=stakesTop + id * rh
		drwSheetRow(s,g,a,id,y,rh)
		// Bête noire (A18) cerclée de rouge, jamais nommée pour ne viser personne (T13).
		const f=foes[id]
		if (f >= 0 && f !== id && a.players[f]) {
			const my=y + rh / 2
			drwPerso(g,a,a.W - 15,my,mMin(9,rh * 0.6),a.players[f].color,{ seed: f,place: a.players[f].shape })
			g.ring(a.W - 15,my,mMin(6,rh * 0.42),'bad',1)
		}
		const rows=table[id]
		if (!rows) continue
		const sz=mMin(0.62,rh / 16),my=y + rh * 0.5
		for (let r=0; r < rows.length; r++) {
			const cx=DRW_SHEET_LEFT + 18 + (r + 0.5) * cw,q=rows[r]
			drwSigned(g,q.xp,cx,my - 7.6 * sz,sz,'')
			if (q.gold && !calm) drwSigned(g,q.gold,cx,my + 0.6 * sz,sz,'')
			// NOTE 2026-11 : le MATLAB disait aussi la victoire ou défaite comptée au profil (MT-084).
			if (q.vd) drwTextC(g,q.vd > 0 ? 'V' : 'D',cx + cw * 0.38,my - 3.5 * sz,q.vd > 0 ? 'good' : 'bad',sz)
		}
	}
	drwText(g,calm ? 'XP' : 'XP/OR',DRW_SHEET_LEFT - 4,stakesTop - 6,'stone',0.6)
	if (pairs.length > 0) drwRivalBand(g,a,stakesTop + n * rh + 1,pairs)
	drwGrown(s,g,a)
}

// ===== Rivalités (A18) : statut pur, lu dans s.meta, jamais par les règles ni l'IA (W3) =====
const DRW_RIVAL_H=16

// Paires des ENJEUX, triées par la méta (s.meta.pairs : { a, b, wa, wb, n }).
function drwPairs(m,a) {
	const out=[],list=isArr(m.pairs) ? m.pairs : []
	for (let k=0; k < list.length && out.length < MET_PAIRS_MAX; k++) {
		const q=list[k]
		if (q && q.a !== q.b && a.players[q.a] && a.players[q.b]) out.push(q)
	}
	return out
}

// « ALEXIS 7 - 5 BOB », couronne sur le meneur ; « 1RE RENCONTRE » sans passé commun.
function drwRivalBand(g,a,y0,pairs) {
	drwVeil(g,0.3,8,y0,a.W - 16,DRW_RIVAL_H - 1,'pave2',2)
	drwTextC(g,'RIVALITES',a.W / 2,y0 + 1,'stone',0.55)
	const cw=(a.W - 16) / pairs.length,ty=y0 + DRW_RIVAL_H - 6
	for (let k=0; k < pairs.length; k++) {
		const q=pairs[k],cx=8 + (k + 0.5) * cw,wi=isFinite(q.wa) ? mMax(0,mRound(q.wa)) : 0
		const wj=isFinite(q.wb) ? mMax(0,mRound(q.wb)) : 0,first=wi + wj === 0,gap=first ? 22 : 13
		const pi=a.players[q.a],pj=a.players[q.b]
		drwText(g,String(pi.name || '').slice(0,DRW_NAME_CHARS),cx - gap,ty,pi.color,{ size: 0.55,align: 'right' })
		drwText(g,String(pj.name || '').slice(0,DRW_NAME_CHARS),cx + gap,ty,pj.color,0.55)
		drwTextC(g,first ? '1RE RENCONTRE' : wi + ' - ' + wj,cx,ty,first ? 'stone' : 'ink',first ? 0.5 : 0.55)
		if (!first && wi !== wj) drwCrown(g,wi > wj ? cx - gap - 4 : cx + gap + 4,ty - 0.6,9)
	}
}

function drwBilan(s,g,a) {
	const m=s.meta || {}
	// NOTE 2026-11 (G6) : podium et VICTOIRE ou DEFAITE sont au SDK ; le BILAN dit la progression (et l'égalité,
	// s.meta.draw, hors Aventure).
	const adv=drwAdv(s),title=!adv && m.draw ? 'EGALITE' : 'BILAN'
	const rh=drwSheet(s,g,a,title,!adv && m.draw ? 'stone' : 'band')
	drwBilanFire(s,g,a)
	drwWinAll(s,g,a,a.top + 6)
	// Journal (idée 58) seulement sous une feuille courte.
	if (DRW_SHEET_TOP + a.players.length * rh < a.H - 33) drwJournal(s,g,a)
	for (let id=0; id < a.players.length; id++) {
		const y=DRW_SHEET_TOP + id * rh
		drwSheetRow(s,g,a,id,y,rh)
		const sz=mMin(0.9,rh / 11),my=y + rh / 2,mid=my - 3.5 * sz
		// Record battu (A17) : de l'équipe sous le pseudo au Puits, sinon au bout du carnet. NOTE 2026-11 (G6, DESIGN
		// §7.2) : le V ou D cerclé disait « victoire » à un 3e sur 4 ; le classement reste au SDK.
		const puits=s.v === 'puits',rec=!!(m.rec && m.rec[id])
		if (puits && rec) drwText(g,'NOUVEAU RECORD',52,my + 3.6 * sz,'band',0.5)
		if (!m.acc || !m.acc[id] || a.players[id].bot) continue
		drwSigned(g,m.dGold ? m.dGold[id] : 0,DRW_SHEET_LEFT + 60,mid,sz,'OR')
		drwSigned(g,m.dXp ? m.dXp[id] : 0,DRW_SHEET_LEFT + 110,mid,sz,'XP')
		drwCarnet(s,g,a,id,y + rh - 2.6,rec && !puits)
		// Idée 26 : sceaux du compte, plus les neufs.
		if (adv && isArr(m.seals)) {
			const nw=isArr(m.sealNew) ? m.sealNew[id] || 0 : 0
			g.circle(a.W - 50,my,2.4,'band')
			drwText(g,(m.seals[id] || 0) + '/' + 3 * ADV_LEVELS.length + (nw > 0 ? ' +' + nw : ''),a.W - 10,mid,nw > 0 ? 'band' : 'ink',{ size: 0.55,align: 'right' })
		}
		// Rivalité qui a bougé (A18, s.meta.rivDelta : { j, w, l, won }), verte si battu.
		const rd=isArr(m.rivDelta) ? m.rivDelta[id] : null,rival=!!rd && rd.j !== id && !!a.players[rd.j]
		if (rival) {
			const tone=rd.won ? 'good' : 'bad'
			drwText(g,String(a.players[rd.j].name || '').slice(0,6),DRW_SHEET_LEFT + 175,my - 4.4,tone,0.55)
			drwText(g,(rd.w || 0) + '-' + (rd.l || 0),DRW_SHEET_LEFT + 175,my + 0.2,tone,0.55)
		}
		const dg=m.dGrade ? m.dGrade[id] : 0
		if (dg !== 0) {
			const up=dg > 0,bx=DRW_SHEET_LEFT + 150
			g.poly(up ? [[bx - 4,my + 3],[bx + 4,my + 3],[bx,my - 4]] : [[bx - 4,my - 3],[bx + 4,my - 3],[bx,my + 4]],up ? 'good' : 'bad')
			// NOTE 2026-11 : avec une rivalité, le grade se réduit au nombre ; la flèche dit le sens.
			drwText(g,(rival ? '' : 'GRADE ') + (m.grade ? m.grade[id] : 1),bx + 7,mid,up ? 'good' : 'bad',{ size: mMin(sz,0.75) })
		}
	}
}

// Carnet du BILAN (A17, idée 56, C9) : techniques (pleines si connues, dorées si neuves) ou ligne de 60-meta, puis
// RECORD. NOTE 2026-12 (lot 2) : pastilles à 3,4 px, textes au plancher de Y1 : la ligne tient de 134 à 304.
function drwCarnet(s,g,a,id,cy,rec) {
	const m=s.meta || {},tech=isArr(m.book) && isArr(m.book[id]) ? m.book[id] : []
	const fresh=isArr(m.newTech) && isArr(m.newTech[id]) ? m.newTech[id] : []
	const line=isArr(m.carnet) ? m.carnet[id] || '' : ''
	let tx=DRW_SHEET_LEFT + 30
	if (!line) {
		for (let k=0; k < TECH_NAMES.length; k++) {
			const neuf=fresh.includes(k),x=tx + k * 3.4
			if (neuf || tech[k] > 0) {
				g.circle(x,cy,1.3,neuf ? 'band' : 'ink')
				if (tech[k] >= MET_TECH_TIERS[2]) g.ring(x,cy,1.9,'band',0.4)
			} else if (!TECH_RETIRED.includes(k)) g.ring(x,cy,1,'stone',0.5)
		}
		tx+=3 + TECH_NAMES.length * 3.4
	}
	const ty=cy - 3.5 * DRW_TXT_MIN,end=DRW_SAFE_X1 - (rec ? 6 * 6 * DRW_TXT_MIN + 3 : 0)
	if (fresh.length > 0) {
		const nw='+' + fresh.length + ' TECH.'
		drwText(g,nw,tx,ty,'band',DRW_MIN)
		tx+=(nw.length * 6 + 3) * DRW_TXT_MIN
	}
	if (line) drwText(g,drwFit(line,end - tx,DRW_TXT_MIN),tx,ty,'ink',DRW_MIN)
	if (rec) drwText(g,'RECORD',DRW_SAFE_X1,ty,'band',{ size: DRW_TXT_MIN,align: 'right' })
}

// ===== Aventure (DESIGN §8) : pièces, attaques annoncées, monstres et boss originaux (SPEC K1) =====
// F7 : ce qui fait mal est rouge ou orange ; une silhouette par genre.
const DRW_MON_TONES=['#d9822b','#b8402f','#8a76a6','#c95b2c','#9c5a2a','#ffb627'],DRW_MON_DARK='#2a1410'
// WARN_DROP, FROST, FIRE, SUMMON. NOTE 2026-11 (F7) : en bleu et violet, givre et appel se lisaient glace ou passage.
const DRW_WARN_TONES=['fire','bad','bad','fire'],DRW_MON_R=0.44,DRW_SNOUT='#e88a7a'

function drwMonsters(s,g,a,v) {
	const A=s.adv
	if (!A) return
	const cs=v.cell,drops=isArr(A.drops) ? A.drops : []
	for (let k=0; k < drops.length; k++) {
		const d=drops[k],x=terCellX(v.L,d.c),y=terCellY(v.L,d.r) + Math.sin(a.t * 3 + k) * cs * 0.04 * drwMo(a)
		const spin=mAbs(Math.cos(a.t * 3 + k * 0.7))
		g.ellipse(x,y,cs * 0.24 * mMax(0.2,spin),cs * 0.24,'band')
		g.ellipse(x,y,cs * 0.13 * mMax(0.15,spin),cs * 0.13,DRW_TRAP_HOLE)
	}
	const warn=isArr(A.warn) ? A.warn : []
	for (let k=0; k < warn.length; k++) {
		const w=warn[k]
		// Pierres folles : ombrées avec la spirale.
		if (w.k === WARN_STONE) continue
		const c=w.i % s.cols,r=(w.i - c) / s.cols,u=a.clamp(w.t / rulSteps(ADV_WARN_SECONDS),0,1)
		drwVeil(g,0.3 + 0.35 * drwMo(a) * mAbs(Math.sin(a.t * 9)),v.L.x + c * cs + 1,v.L.y + r * cs + 1,cs - 2,cs - 2,
			DRW_WARN_TONES[w.k] || 'bad',cs * 0.2)
		g.ring(terCellX(v.L,c),terCellY(v.L,r),cs * (0.15 + 0.3 * u),'ink',1)
	}
	const mons=isArr(A.mons) ? A.mons : []
	// dead : monstre abattu encore tenu dans le pas (raccord 15).
	for (let k=0; k < mons.length; k++) if (mons[k] && !mons[k].dead) drwMonster(s,g,a,v,mons[k],k)
	if (A.boss && !A.boss.dead) drwBoss(s,g,a,v,A.boss)
}

function drwMonster(s,g,a,v,m,k) {
	const cs=v.cell,x=drwObjX(v,m),y=drwObjY(v,m),tone=DRW_MON_TONES[m.k] || DRW_MON_TONES[0]
	const d=DIRS[m.d >= 0 && m.d < 4 ? m.d : 2],R=cs * DRW_MON_R
	const yy=y - mAbs(Math.sin(a.t * 8 + k)) * cs * 0.05 * drwMo(a)
	drwShade(g,x + R * 0.12,y + R * 0.95,R * 0.85,R * 0.28)
	g.alpha(m.inv > 0 ? 0.55 : m.k === MON_SPECTRE ? 0.75 : 1)
	let eyes=true
	if (m.k === MON_MECHON) {
		g.rect(x - R * 0.58,yy - R * 0.8,R * 1.16,R * 1.62,DRW_MON_DARK,R * 0.45)
		g.rect(x - R * 0.48,yy - R * 0.7,R * 0.96,R * 1.42,tone,R * 0.38)
		g.rect(x - R * 0.48,yy + R * 0.25,R * 0.96,R * 0.2,'band')
		g.rect(x - R * 0.06,yy - R * 1.12,R * 0.12,R * 0.36,DRW_MON_DARK)
		drwStar(g,x,yy - R * 1.18,R * (0.34 + 0.08 * drwMo(a) * Math.sin(a.t * 20 + k)),a.t * 6,'fire2')
	} else if (m.k === MON_FOUINEUR) {
		for (let e=-1; e <= 1; e+=2) g.circle(x + e * R * 0.55,yy - R * 0.62,R * 0.28,DRW_MON_DARK)
		g.ellipse(x,yy,R * 0.98,R * 0.84,DRW_MON_DARK)
		g.ellipse(x,yy,R * 0.86,R * 0.72,tone)
		g.ellipse(x + d[0] * R * 0.62,yy + R * 0.22 + d[1] * R * 0.3,R * 0.42,R * 0.3,DRW_SNOUT)
		g.circle(x + d[0] * R * 0.95,yy + R * 0.18 + d[1] * R * 0.48,R * 0.14,DRW_MON_DARK)
	} else if (m.k === MON_SPECTRE) {
		for (let i=0; i < 3; i++) {
			g.circle(x - d[0] * R * (0.75 + i * 0.4),yy + R * 0.45 - d[1] * R * (0.5 + i * 0.35),R * (0.36 - i * 0.08),tone)
		}
		for (let i=-1; i <= 1; i++) g.circle(x + i * R * 0.5,yy + R * 0.62 + Math.sin(a.t * 7 + i) * R * 0.08 * drwMo(a),R * 0.3,tone)
		g.circle(x,yy,R * 0.85,tone)
	} else if (m.k === MON_GOBE) {
		g.circle(x,yy,R * 1.02,DRW_MON_DARK)
		g.circle(x,yy,R * 0.9,tone)
		const open=m.meal ? 0.08 : 0.3 + 0.14 * drwMo(a) * Math.sin(a.t * 6 + k)
		g.ellipse(x,yy + R * 0.32,R * 0.68,R * open,DRW_MON_DARK)
		if (!m.meal) {
			g.poly([[x - R * 0.42,yy + R * (0.32 - open * 0.8)],[x - R * 0.24,yy + R * (0.32 - open * 0.8)],[x - R * 0.33,yy + R * 0.42]],DRW_WHITE)
			g.poly([[x + R * 0.24,yy + R * (0.32 - open * 0.8)],[x + R * 0.42,yy + R * (0.32 - open * 0.8)],[x + R * 0.33,yy + R * 0.42]],DRW_WHITE)
		} else {
			g.circle(x + R * 0.5,yy + R * 0.55,R * 0.3,'bomb')
			drwStar(g,x + R * 0.68,yy + R * 0.25,R * 0.26,a.t * 9,drwOn(a,3) ? 'fire' : 'fire2')
		}
	} else if (m.k === MON_CARAPACE) {
		const hiding=m.hide > 0,sx=x + (hiding ? Math.sin(a.t * 40) * R * 0.06 * drwMo(a) : 0)
		if (!hiding) g.circle(x + d[0] * R * 0.85,yy + R * 0.1 + d[1] * R * 0.6,R * 0.36,DRW_SHELL_HEAD)
		g.ellipse(sx,yy,R * 1.02,R * 0.86,DRW_MON_DARK)
		g.ellipse(sx,yy - R * 0.04,R * 0.9,R * 0.72,tone)
		for (let i=-1; i <= 1; i++) g.circle(sx + i * R * 0.46,yy - R * (i === 0 ? 0.22 : 0.05),R * 0.22,DRW_SHELL_HEAD)
		eyes=!hiding
	} else {
		g.alpha(0.4)
		g.rect(x - d[0] * R * 1.5 - R * 0.35,yy - R * 0.3,R * 0.7,R * 0.12,tone)
		g.rect(x - d[0] * R * 1.3 - R * 0.35,yy + R * 0.25,R * 0.7,R * 0.12,tone)
		g.alpha(1)
		const bolt=[[-0.3,-1.05],[0.62,-0.25],[0.1,-0.12],[0.45,1.05],[-0.62,0.05],[-0.08,-0.05]]
		g.poly(bolt.map((q)=>[x + q[0] * R * 1.15,yy + q[1] * R * 1.1]),DRW_MON_DARK)
		g.poly(bolt.map((q)=>[x + q[0] * R * 0.95,yy + q[1] * R * 0.92]),tone)
	}
	g.alpha(1)
	if (eyes) drwMonEyes(g,x,yy - R * (m.k === MON_MECHON ? 0.25 : 0.12),R,d,m.k === MON_SPECTRE ? 'fire' : DRW_WHITE)
	if (advMonHp(s,m.k) > 1) drwHp(g,x,yy - R * 1.4,m.hp,advMonHp(s,m.k),cs)
}

function drwMonEyes(g,x,y,R,d,white) {
	for (let e=-1; e <= 1; e+=2) {
		const ex=x + e * R * 0.3 + d[0] * R * 0.2
		g.circle(ex,y + d[1] * R * 0.1,R * 0.21,white)
		g.circle(ex + d[0] * R * 0.08,y + d[1] * R * 0.16 + R * 0.02,R * 0.1,'night')
	}
}

// Boss : garde = bulle de fer (seul un combo la brise), rage = halo rouge. NOTE 2026-11 : sur ses deux cases, là où le
// souffle le touche.
const DRW_BOSS_R=0.95,DRW_SHELL_HEAD='#d48a4a',DRW_QUEEN_FACE='#e4f6ff',DRW_ARTIST='#4b2a6b'

function drwBoss(s,g,a,v,b) {
	const cs=v.cell,S=cs * DRW_BOSS_R,x=drwObjX(v,b)
	const y=drwObjY(v,b) - mAbs(Math.sin(a.t * 3)) * cs * 0.06 * drwMo(a)
	drwShade(g,x + S * 0.1,y + S * 1.05,S,S * 0.3)
	if (s.adv.rage) drwDisc(g,0.14 + 0.1 * drwMo(a) * Math.sin(a.t * 8),x,y,S * 1.45,'bad')
	if (b.inv > 0) g.alpha(0.6)
	if (b.k === BOSS_TONNEAU) {
		for (let k=-1; k <= 1; k+=2) g.ellipse(x + k * S * 0.45,y + S * 0.95,S * 0.25,S * 0.14,DRW_MON_DARK)
		g.rect(x - S * 0.85,y - S * 0.95,S * 1.7,S * 1.9,'crate2',S * 0.5)
		g.rect(x - S * 0.72,y - S * 0.86,S * 1.44,S * 1.72,'crate',S * 0.42)
		g.rect(x - S * 0.84,y - S * 0.5,S * 1.68,S * 0.14,'iron')
		g.rect(x - S * 0.84,y + S * 0.45,S * 1.68,S * 0.14,'iron')
		g.rect(x - S * 0.06,y - S * 1.25,S * 0.12,S * 0.32,DRW_MON_DARK)
		drwStar(g,x,y - S * 1.3,S * (0.3 + 0.06 * drwMo(a) * Math.sin(a.t * 18)),a.t * 7,'fire2')
	} else if (b.k === BOSS_REINE) {
		g.poly([[x,y - S * 0.5],[x + S,y + S],[x - S,y + S]],DRW_ICE_DARK)
		g.poly([[x,y - S * 0.3],[x + S * 0.62,y + S * 0.95],[x - S * 0.62,y + S * 0.95]],'ice')
		g.circle(x,y - S * 0.42,S * 0.48,DRW_QUEEN_FACE)
		for (let k=-2; k <= 2; k++) {
			const px=x + k * S * 0.2
			g.poly([[px - S * 0.11,y - S * 0.8],[px + S * 0.11,y - S * 0.8],[px,y - S * (1.25 - mAbs(k) * 0.12)]],'ice')
		}
	} else {
		g.circle(x,y + S * 0.1,S * 0.9,DRW_MON_DARK)
		g.circle(x,y + S * 0.1,S * 0.82,DRW_ARTIST)
		for (let k=-1; k <= 1; k+=2) g.poly([[x + k * S * 0.85,y - S * 0.38],[x + k * S * 0.45,y - S * 0.75],[x + k * S * 0.45,y - S * 0.38]],'bad')
		g.poly([[x - S * 0.5,y - S * 0.42],[x + S * 0.5,y - S * 0.42],[x + S * 0.3,y - S * 1.2],[x,y - S * 1.55],[x - S * 0.3,y - S * 1.2]],'fire')
		g.rect(x - S * 0.42,y - S * 0.86,S * 0.84,S * 0.16,'band')
		for (let k=-1; k <= 1; k+=2) {
			g.line(x + k * S * 0.75,y + S * 0.25,x + k * S * 1.15,y - S * 0.35,'iron',mMax(1,S * 0.1))
			drwStar(g,x + k * S * 1.15,y - S * 0.42,S * (0.26 + 0.08 * drwMo(a) * Math.sin(a.t * 20 + k)),a.t * 8,'fire2')
		}
		g.ellipse(x,y + S * 0.32,S * 0.4,S * 0.12,DRW_MON_DARK)
	}
	drwBossEyes(g,a,x,y - (b.k === BOSS_REINE ? S * 0.44 : 0),S,b.k === BOSS_REINE ? 'bad' : DRW_WHITE)
	g.alpha(1)
	// Idée 32 : boss de couleur (b.gc : qui brise la garde) : arcs à leurs couleurs, avec le perso (idée 46) et numéro,
	// jamais la couleur seule.
	const gc=isArr(b.gc) ? b.gc.filter((id)=>!!a.players[id]) : []
	if (b.guard) {
		drwDisc(g,0.16,x,y,S * 1.3,gc.length ? a.players[gc[0]].color : 'iron')
		if (gc.length === 0) g.ring(x,y,S * 1.3,'iron',mMax(1,cs * 0.08))
		for (let k=0; k < gc.length; k++) {
			const from=-Math.PI / 2 + k * Math.PI * 2 / gc.length,col=a.players[gc[k]].color
			g.arc(x,y,S * 1.3,from + 0.08,from + Math.PI * 2 / gc.length - 0.08,col,mMax(1.2,cs * 0.14))
			const mid=from + Math.PI / gc.length,mx=x + Math.cos(mid) * S * 1.3,my=y + Math.sin(mid) * S * 1.3
			g.circle(mx,my,cs * 0.42,'night')
			g.ring(mx,my,cs * 0.42,col,mMax(0.8,cs * 0.07))
			drwPerso(g,a,mx - cs * 0.1,my - cs * 0.04,cs * 0.6,col,{ place: a.players[gc[k]].shape })
			drwText(g,gc[k] + 1,mx + cs * 0.26,my - 3.5 * DRW_TXT_MIN,col,DRW_MIN_C)
		}
	}
	// Combo (b.win, 0,3 s) : un pétard a frappé, il en faut un second tout de suite.
	if (b.win > 0) g.ring(x,y,S * (1.12 + 0.1 * drwMo(a) * Math.sin(a.t * 12)),'band',mMax(1,cs * 0.1))
	drwShield(g,a,b,x,y,S,cs)
	drwBossBar(g,a,b,x,mMax(a.top + 2,y - S * 1.55 - 4),cs)
}

function drwBossEyes(g,a,x,y,S,white) {
	for (let k=-1; k <= 1; k+=2) {
		const ex=x + k * S * 0.32
		g.ellipse(ex,y - S * 0.1,S * 0.2,S * 0.24,white)
		g.circle(ex,y - S * 0.04,S * 0.1,'night')
		g.poly([[ex - S * 0.26,y - S * (k < 0 ? 0.42 : 0.3)],[ex + S * 0.26,y - S * (k < 0 ? 0.3 : 0.42)],[ex + S * 0.26,y - S * (k < 0 ? 0.2 : 0.32)],
			[ex - S * 0.26,y - S * (k < 0 ? 0.32 : 0.2)]],DRW_MON_DARK)
	}
}

function drwBossBar(g,a,b,x,y,cs) {
	const def=ADV_BOSSES[b.k],max=mMax(1,b.max || (def ? def.hp : 1)),w=mMax(30,cs * 2.4)
	g.rect(x - w / 2 - 1,y - 1,w + 2,5,'shadow',2)
	g.rect(x - w / 2,y,w * a.clamp(b.hp / max,0,1),3,b.guard ? 'iron' : 'bad',1.5)
	// NOTE 2026-11 : gardes sur le boss (b.gates), renforcées au Puits dès l'étage 40 (A15).
	const gates=isArr(b.gates) ? b.gates : []
	for (let k=0; k < gates.length; k++) g.rect(x - w / 2 + w * gates[k] / max - 0.5,y - 1.5,1,6,'ink')
}

// ===== Le Puits (A15) : l'Aventure (s.adv) et s.pit =====
function drwAdv(s) {
	return s.v === 'aventure' || s.v === 'puits'
}

// Mutations (P7) : teinte et pictogramme (fractions d'icône), par clé de PIT_MUTS.
const DRW_MUT_ICONS={
	fuse: ['fire',[[0.2,0],[0.8,0],[0.56,0.5],[0.8,1],[0.2,1],[0.44,0.5]]],
	bolt: ['band',[[0.55,0],[0.12,0.58],[0.45,0.58],[0.3,1],[0.88,0.38],[0.56,0.38],[0.74,0]]],
	shell: ['ice',[[0,0.9],[0.12,0.42],[0.5,0.14],[0.88,0.42],[1,0.9]]],
	gobble: ['good',[[0,0.2],[0.2,0.55],[0.4,0.2],[0.6,0.55],[0.8,0.2],[1,0.55],[1,0.95],[0,0.95]]],
	trap: ['trap',[[0.1,0.1],[0.9,0.1],[0.9,0.9],[0.1,0.9]]],
	stray: ['stone',[[0.2,0.3],[0.5,0.06],[0.86,0.3],[0.92,0.74],[0.5,0.96],[0.1,0.7]]],
	belt: ['ink',[[0.1,0],[0.5,0],[0.9,0.5],[0.5,1],[0.1,1],[0.5,0.5]]],
}
// NOTE 2026-12 (2.11.1) : CHASSE retirée, l'EBOULEMENT est le front de tous les étages ; PLONGEE les remplace.
const DRW_GOALS={ dive: 'PLONGEE',relays: 'FUSEES',boss: 'BOSS',escort: 'ESCORTE',cortege: 'CORTEGE ROYAL' }

// Sous les joueurs : caisses minées (LOOT_TRAP) dès le début de l'étage ; rangée (ou colonne) de l'éboulement à 2 Hz
// sa dernière seconde (F14) ; fusées.
function drwPitFloor(s,g,a,v) {
	const P=s.pit,L=v.L,cs=v.cell
	const R=P.rubble && P.rubble.t <= FPS && (!(drwMo(a) > 0) || mFloor(P.rubble.t * 4 / FPS) % 2 === 0) ? P.rubble : null
	const side=R && DIRS[R.dir] && DIRS[R.dir][0] !== 0
	for (let i=0; i < s.grid.length; i++) {
		const c=i % s.cols,r=(i - c) / s.cols
		g.alpha(0.6 + 0.3 * drwMo(a) * Math.sin(a.t * 5))
		if (s.grid[i] === CELL_CRATE && s.loot && s.loot[i] === LOOT_TRAP) g.frame(L.x + c * cs,L.y + r * cs,cs,cs,'bad',2.2,2)
		g.alpha(0.55)
		if (R && (side ? c : r) === R.row && s.grid[i] !== CELL_STONE && s.grid[i] !== CELL_PILLAR) g.rect(L.x + c * cs,L.y + r * cs,cs,cs,'bad',2)
	}
	g.alpha(1)
	const Q=P.relays || []
	for (let k=0; k < Q.length; k++) {
		const q=drwAt(s,v,Q[k].i)
		drwRelay(g,a,Q[k],q[0],q[1],cs * 0.17)
	}
}

// Fusée-relais : éteinte sous un anneau d'or battant, en feu allumée ; double anneau : jumelle (P6). NOTE 2026-11
// (F7, F8) : grise et petite, on ne la repérait pas ; l'or dit « bon à prendre ».
function drwRelay(g,a,q,x,y,u) {
	const tip=q.lit ? 'band' : 'ink'
	if (!q.lit) g.alpha(0.6 + 0.3 * drwMo(a) * Math.sin(a.t * 5))
	g.ring(x,y + u * 2,u * 2.8,'band',u * 0.7)
	g.alpha(1)
	if (q.twin) g.ring(x,y + u * 2,u * 3.8,q.lit ? 'band' : 'ink',u * 0.5)
	if (q.lit) g.circle(x,y + u * 3.2 + Math.sin(a.t * 20) * u * 0.4 * drwMo(a),u * 1.1,'fire2')
	g.poly([[x - u,y],[x - u * 2.2,y + u * 2.6],[x + u * 2.2,y + u * 2.6],[x + u,y]],tip)
	g.rect(x - u,y - u * 2,u * 2,u * 4.2,q.lit ? 'fire' : 'stone',u * 0.5)
	g.poly([[x - u,y - u * 2],[x,y - u * 3.8],[x + u,y - u * 2]],tip)
}

// Carte d'étage (PH_STAGE, s.pit.card) : étage, contrat et, à un palier, la mutation qui entre. NOTE 2026-11 : palier n
// à l'étage n × PIT_TIER, lu dans s.pit.order[n - 1].
function drwPitCard(s,g,a,v) {
	const P=s.pit
	if (!(P.card > 0)) return
	const L=v.L,x=L.x + L.w / 2,o=P.order || []
	const m=P.tier > 0 && P.depth % PIT_TIER === 0 ? PIT_MUTS[o[(P.tier - 1) % o.length]] : null
	g.alpha(a.clamp(P.card / 6,0,0.85))
	g.rect(L.x,L.y,L.w,L.h,'shadow')
	g.alpha(1)
	drwTextC(g,'ETAGE ' + P.depth,x,L.y + L.h * 0.2,'band',3)
	// Contrat écrit ici (pitFloor ne l'annonce plus) : il n'arrive plus après la carte.
	const goal=s.adv.boss ? ADV_BOSSES[s.adv.boss.k].name : DRW_GOALS[P.goal]
	if (goal) drwTextC(g,goal,x,L.y + L.h * 0.5,s.adv.boss ? 'bad' : 'band',mMin(1.6,(L.w - 8) / (goal.length * 6)))
	// fresh : un bit par genre de monstre nouveau (P7).
	const names=ADV_MONS.filter((mo,k)=>P.fresh >> k & 1).map((mo)=>mo.name),neuf='NOUVEAU : ' + names.join(' ')
	if (names.length > 0) drwTextC(g,neuf,x,L.y + L.h * 0.88,'bad',mMin(1.2,(L.w - 8) / (neuf.length * 6)))
	if (m) drwTextC(g,'PALIER ' + P.tier + ' : ' + m.name,x,L.y + L.h * 0.74,'fire',1.2)
}

// ===== Lot 6 : tapis (A19), cagnotte au gagnant (A20), terrain agrandi (A21), sens du tour (A22) =====

const DRW_BELT='#252b4a'
const DRW_CHEVRON=[[-0.07,0.26],[0.13,0],[-0.07,-0.26],[-0.2,-0.26],[0,0],[-0.2,0.26]]
// NOTE 2026-11 : chevrons à la vitesse du transport ; au Plateau, où le tapis avance au tour de table, défilé lent
// qui ne dit que le sens.
const DRW_BELT_HZ=2,DRW_BELT_HZ_PLA=0.5

// A19 : sous caisses, butin et pétards. Au Plateau, pastille en bout de segment : tours avant l'avance (s.plaBeltIn).
function drwBelts(s,g,a,v) {
	const B=s.belt
	if (!isArr(B) || B.length !== s.cols * s.rows) return
	const cs=v.cell,ph=(a.t * drwMo(a) * 2 * (s.v === 'plateau' ? DRW_BELT_HZ_PLA : DRW_BELT_HZ)) % 1
	const left=s.v === 'plateau' && s.plaBeltIn > 0 ? mMin(9,s.plaBeltIn) : 0
	for (let i=0; i < B.length; i++) {
		const k=B[i]
		if (!(k >= 1 && k <= 4)) continue
		const c=i % s.cols,r=(i - c) / s.cols,dx=BELT_DIRS[k][0],dy=BELT_DIRS[k][1],x=terCellX(v.L,c)
		const y=terCellY(v.L,r)
		g.rect(x - cs * 0.42,y - cs * 0.42,cs * 0.84,cs * 0.84,DRW_BELT,cs * 0.12)
		// Deux chevrons par case, effacés au bord où la suivante prend le relais : sans couture.
		for (let j=0; j < 2; j++) {
			const u=(j + ph) / 2 - 0.5
			g.alpha(0.85 * (1 - 4 * u * u))
			g.poly(DRW_CHEVRON.map((q)=>[x + ((u + q[0]) * dx - q[1] * dy) * cs,y + ((u + q[0]) * dy + q[1] * dx) * cs]),DRW_WHITE)
		}
		g.alpha(1)
		if (left > 0 && (!terIn(s,c + dx,r + dy) || B[terIdx(s,c + dx,r + dy)] !== k)) {
			const R=mMax(3,cs * 0.2)
			g.circle(x,y,R,'band')
			drwTextC(g,left,x,y - 0.7 * R,'night',R / 5)
		}
	}
}

// A20 : sous la cagnotte des ENJEUX ; au BILAN, avec l'or des arrondis rendu à la banque.
function drwWinAll(s,g,a,y) {
	const m=s.meta || {}
	// Lot 2 : au BILAN, cagnotte des camps et règles jouées.
	if (s.phase !== PH_STAKES) {
		if (m.campLine) drwText(g,m.campLine,DRW_SAFE_X0,y,'band',DRW_MIN)
		if (m.ruleLine) drwText(g,m.ruleLine,DRW_SAFE_X0,y + 6,'stone',DRW_MIN)
	}
	if (!m.winAll) return
	drwText(g,'LE GAGNANT REMPORTE TOUT',a.W - 12,y,'band',{ size: 0.5,align: 'right' })
	if (s.phase !== PH_STAKES && m.rest > 0) drwText(g,'RESTE A LA BANQUE : ' + m.rest + ' OR',a.W - 12,y + 6,'stone',{ size: 0.5,align: 'right' })
}

const DRW_GROWN_GAP=6.5
// A21, A19 : terrain agrandi, tapis sans place (s.meta.grown), au pied des ENJEUX, détachés d'une table pleine.
function drwGrown(s,g,a) {
	const L=s.meta && s.meta.grown
	if (!isArr(L)) return
	for (let k=0; k < L.length; k++) {
		const y=a.H - 10.5 - (L.length - 1 - k) * DRW_GROWN_GAP,w=(L[k].length * 6 - 1) * 0.5
		g.rect(a.W / 2 - w / 2 - 2,y - 1,w + 4,5.5,'night',2)
		drwTextC(g,L[k],a.W / 2,y,'fire',0.5)
	}
}

// A22 : au premier tour (s.plaSensT), une flèche fait le tour des départs dans l'ordre et finit sur le premier joueur
// (s.plaFirst) ; la carte SENS montre le sens. NOTE 2026-11 : sens lu sur la cour (aire signée des départs, positive en
// sens horaire), pas sur a.turn.dir seul (sauf à deux) : avec des places tirées, la flèche traçait un 8. Les courbes se
// creusent du côté du sens, hors de la cour, et la boucle tourne comme l'icône.
const DRW_SENS_LAP=1.6

function drwSens(s,g,a,v) {
	const first=s.plaFirst >= 0 ? s.plaFirst : s.plaCur
	if (!(s.plaSensT > 0) || s.phase !== PH_PLAY || !(first >= 0)) return
	const turnDir=(s.plaDir || (a.turn && a.turn.dir)) === -1 ? -1 : 1,n=drwSeats(s,a),P=[]
	for (let k=0; k < n; k++) {
		const id=((first + turnDir * k) % n + n) % n,sp=isArr(s.spawns) ? s.spawns[rulSeatOf(s,id)] : null
		if (s.pl[id] && s.pl[id].alive && sp) P.push([terCellX(v.L,sp[0]),terCellY(v.L,sp[1])])
	}
	const m=P.length
	let area=0
	for (let k=0; k < m; k++) area+=P[k][0] * P[(k + 1) % m][1] - P[(k + 1) % m][0] * P[k][1]
	const dir=m >= 3 ? (area >= 0 ? 1 : -1) : turnDir,at=(q)=>{
		const i=mFloor(q) % m,t=q - mFloor(q),A=P[i],B=P[(i + 1) % m]
		const cx=a.clamp((A[0] + B[0]) / 2 + (B[1] - A[1]) * 0.3 * dir,3,a.W - 3)
		const cy=a.clamp((A[1] + B[1]) / 2 - (B[0] - A[0]) * 0.3 * dir,a.top + 3,a.H - 3),u=1 - t
		return [u * u * A[0] + 2 * u * t * cx + t * t * B[0],u * u * A[1] + 2 * u * t * cy + t * t * B[1]]
	}
	g.alpha(a.clamp(s.plaSensT / (0.5 * FPS),0,1))
	if (m >= 2) {
		// La tête arrive sur P[0], le premier joueur, quand la carte s'éteint.
		const laps=s.plaSensT / (FPS * DRW_SENS_LAP),q=(mCeil(laps) + 1 - laps) * m
		for (let k=1; k <= 5; k++) { const p=at(q - k * 0.08); g.circle(p[0],p[1],2.4 - k * 0.3,'band') }
		const hd=at(q),bk=at(q - 0.03),len=mMax(0.01,Math.hypot(hd[0] - bk[0],hd[1] - bk[1]))
		const ux=(hd[0] - bk[0]) / len,uy=(hd[1] - bk[1]) / len
		g.poly([[hd[0] + ux * 6,hd[1] + uy * 6],[hd[0] - uy * 4,hd[1] + ux * 4],[hd[0] + uy * 4,hd[1] - ux * 4]],'band')
	}
	const x=v.L.x + v.L.w / 2
	// NOTE 2026-11 : au milieu, les annonces la couvraient : première hauteur libre de pion et de pseudo (B6, départ du
	// milieu du bas à 3, 5 et 6).
	const hit=(yy)=>s.pl.some((p)=>p.alive && mAbs(drwPX(s,v,p) - x) < 40 + mMax(v.cell / 2,20) &&
		drwPY(s,v,p) + v.cell / 2 > yy - 11 && drwPY(s,v,p) - v.cell * (TAG_DY + 0.5) - 4 < yy + 11)
	const ys=[0.8,0.62,0.38,0.2].map((f)=>v.L.y + v.L.h * f),free=ys.filter((yy)=>!hit(yy))
	const y=free.length > 0 ? free[0] : ys[0]
	g.rect(x - 40,y - 11,80,22,'shadow',5)
	drwText(g,'SENS :',x - 34,y - 4.9,'band',1.4)
	// Boucle ouverte en haut, pointe dans le sens tiré (angles croissants : sens horaire).
	const a0=0.6 - Math.PI / 2,a1=a0 + Math.PI * 2 - 1.2,th=dir === 1 ? a1 : a0,nx=Math.cos(th)
	const ny=Math.sin(th),px=x + 26 + nx * 6.5,py=y + ny * 6.5
	g.arc(x + 26,y,6.5,a0,a1,'band',1.8)
	g.poly([[px - ny * dir * 4,py + nx * dir * 4],[px + nx * 2.9 + ny * dir * 0.7,py + ny * 2.9 - nx * dir * 0.7],
		[px - nx * 2.9 + ny * dir * 0.7,py - ny * 2.9 - nx * dir * 0.7]],'band')
	g.alpha(1)
}

// ===== Lot 1 (2026-12) : ce que la cour montre en plus =====
// Idée 12 : chute des piliers par distance de Manhattan au centre, qui garde toutes les symétries.
function drwFallAt(s,c,r) {
	const cx=(s.cols - 1) / 2,cy=(s.rows - 1) / 2,d=(mAbs(c - cx) + mAbs(r - cy)) / mMax(1,cx + cy)
	const P=1 - s.chute / mMax(1,JEU_CHUTE_STEPS)
	return mMax(0,mMin(1,(P - 0.6 * d) / 0.4))
}

// Idée 45 : vies sous les pieds, bouclier qui se vide (p.inv) ; NOTE 2026-12 : de loin, l'œil suit la bouille.
const DRW_INV_FULL=rulSteps(INVULN_RT)
function drwVitals(g,p,x,y,cs,color) {
	const n=mMin(MAX_LIVES_RT,mMax(0,p.lives || 0)),step=cs * 0.17
	for (let k=0; k < n; k++) {
		const dx=x + (k - (n - 1) / 2) * step
		g.circle(dx,y + cs * 0.5,cs * 0.075,'shadow')
		g.circle(dx,y + cs * 0.5,cs * 0.05,'bad')
	}
	if (p.inv > 0) {
		const f=mMin(1,p.inv / DRW_INV_FULL)
		drwGauge(g,x,y,cs * 0.52,f,'ice',mMax(1,cs * 0.07))
	}
}

// Idée 42 : croix à venir hachurées, comme les lisent les robots (aiRtDanger). NOTE 2026-12 : au-delà de 4, dernière
// moitié de mèche seule, sinon toute la cour se hachure. NOTE 2026-12 (demande du propriétaire, 2026-12-14) : au
// Plateau, la croix se hachure au dernier tour seul, celui à la fin duquel le pétard part (mèche 0 ou allumé).
function drwCross(s,g,a,v) {
	if (!s.bombs.length || s.phase !== PH_PLAY) return
	const cs=v.cell,late=a.players.length > 4 ? 0.5 : 1,heat=[],pla=s.v === 'plateau'
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (b.vx || b.vy || (pla && b.lit < 0 && b.fuse > 0)) continue
		const u=b.lit >= 0 || pla ? 1 : 1 - b.fuse / mMax(1,b.fuse0 || DRW_FUSE_REF)
		if (u < 1 - late) continue
		const cells=rulBlast(s,b)
		for (let j=0; j < cells.length; j++) if (!(heat[cells[j][0]] >= u)) heat[cells[j][0]]=u
	}
	const lw=mMax(0.6,cs * 0.05)
	for (const key in heat) {
		const i=+key,c=i % s.cols,x=v.L.x + c * cs,y=v.L.y + (i - c) / s.cols * cs
		g.alpha(0.16 + 0.3 * heat[key])
		g.line(x + cs * 0.2,y + cs * 0.8,x + cs * 0.8,y + cs * 0.2,'fire',lw)
		g.line(x + cs * 0.2,y + cs * 0.4,x + cs * 0.4,y + cs * 0.2,'fire',lw)
		g.line(x + cs * 0.6,y + cs * 0.8,x + cs * 0.8,y + cs * 0.6,'fire',lw)
	}
	g.alpha(1)
}

// Idée 43 : fil de chaîne à la couleur de l'auteur (s.chainBy) ; au-delà de 4, la chaîne en cours seule.
function drwThread(s,g,a,v) {
	const by=s.chainBy
	if (!by || !s.flames.length) return
	const only=a.players.length > 4 && s.chain && s.chain.by >= 0 ? s.chain.by : -1,cs=v.cell
	for (let k=0; k < s.flames.length; k++) {
		const f=s.flames[k],id=by[terIdx(s,f.c,f.r)]
		if (!(id >= 0) || !a.players[id] || (only >= 0 && id !== only)) continue
		const x=terCellX(v.L,f.c),y=terCellY(v.L,f.r)
		for (let d=0; d < 2; d++) {
			const c2=f.c + (d === 0 ? 1 : 0),r2=f.r + (d === 1 ? 1 : 0)
			if (!terIn(s,c2,r2) || v.fl[terIdx(s,c2,r2)] < 0 || by[terIdx(s,c2,r2)] !== id) continue
			g.line(x,y,terCellX(v.L,c2),terCellY(v.L,r2),a.players[id].color,mMax(1,cs * 0.1))
		}
		g.circle(x,y,cs * 0.08,a.players[id].color)
	}
}

// Idée 33 : marques des revenants (s.adv.mark), relève (s.revive) à la couleur du sauveteur.
function drwRevive(s,g,a,v) {
	if (!drwAdv(s) || !s.adv) return
	const cs=v.cell,M=s.adv.mark
	for (let id=0; M && id < M.length && id < a.players.length; id++) {
		if (!(M[id] >= 0)) continue
		const q=drwAt(s,v,M[id]),x=q[0],y=q[1]
		drwDisc(g,0.5,x,y,cs * 0.36,'shadow')
		g.ring(x,y,cs * 0.36,a.players[id].color,mMax(1,cs * 0.05))
		g.poly([[x,y - cs * 0.16],[x + cs * 0.12,y],[x,y + cs * 0.16],[x - cs * 0.12,y]],a.players[id].color)
	}
	const R=isArr(s.revive) ? s.revive : []
	for (let k=0; k < R.length; k++) {
		const q=R[k]
		if (!q || !(q.k > 0) || !terIn(s,q.c,q.r)) continue
		const who=a.players[q.by >= 0 ? q.by : q.id]
		if (!who) continue
		const x=terCellX(v.L,q.c),y=terCellY(v.L,q.r)
		drwGauge(g,x,y,cs * 0.46,mMin(1,q.k),who.color,mMax(1.2,cs * 0.12))
	}
}

// Idée 25 : liseré rouge quand la cour se resserre (mort subite, campeur) ; battement lent, sans clignoter.
function drwSqueeze(s,g,a,v) {
	if (s.v === 'plateau' || drwAdv(s) || s.phase !== PH_PLAY) return
	// NOTE 2026-12 (2.12.1) : le campeur voit venir sa peine (rulCamp) : anneau dès la moitié du délai, rouge au trois quarts.
	const C=s.arc && !s.ranked && s.arc.camp,need=rulSteps(RUL_CAMP_SECONDS)
	if (C) for (const id of rulAlive(s)) {
		const u=mMin(C[id] || 0,s.n - (s.campAt ? s.campAt[id] : 0)) / need,p=s.pl[id]
		if (u >= 0.5) drwGauge(g,drwPX(s,v,p),drwPY(s,v,p),v.cell * 0.62,mMin(1,u * 2 - 1),u < 0.75 ? 'fire' : 'bad',mMax(1.2,v.cell * 0.1))
	}
	const sudden=s.deadline > 0 && s.deadline < NO_DEADLINE && s.n >= s.deadline
	const camp=s.squeeze && s.n - s.squeeze.n < 2 * FPS
	if (!sudden && !camp) return
	const L=v.L,r=L.rim + 1.2
	g.alpha(0.55 + 0.3 * drwMo(a) * Math.sin(a.t * 3))
	g.frame(L.x - r,L.y - r,L.w + 2 * r,L.h + 2 * r,'bad',2.2,5)
	g.alpha(1)
}

// Idée 44 : au gel de la vie perdue (s.blameLast), victime cerclée, trait depuis l'auteur. NOTE 2026-12 (Q1-12) : la
// cause est la bande du SDK (a.cause), le gel a.hitstop ; le jeu dit où, et voile la cour au seul gel d'écran entier.
function drwBlame(s,g,a,v) {
	const B=s.blameLast
	if (!B || !a.players[B.qui] || s.v === 'plateau') return
	const fz=typeof a.frozen === 'function',all=fz && a.frozen()
	if (!(fz && a.frozen(B.qui))) return
	const cs=v.cell,L=v.L,p=s.pl[B.qui],x=terIn(s,B.c,B.r) ? terCellX(L,B.c) : drwPX(s,v,p)
	const y=terIn(s,B.c,B.r) ? terCellY(L,B.r) : drwPY(s,v,p)
	const by=B.par >= 0 && B.par !== B.qui && a.players[B.par] ? B.par : -1
	if (all) drwVeil(g,0.3,L.x,L.y,L.w,L.h,'night')
	if (by >= 0 && s.pl[by]) g.line(drwPX(s,v,s.pl[by]),drwPY(s,v,s.pl[by]),x,y,a.players[by].color,mMax(1,cs * 0.08))
	g.ring(x,y,cs * 0.62,by >= 0 ? a.players[by].color : 'bad',mMax(1.2,cs * 0.1))
}

// Idée 58 : FROLE ! (s.frole) et mire de vendetta (s.vendetta), aux couleurs de l'autre.
function drwRivals(s,g,a,v) {
	if (s.v === 'plateau' || s.phase !== PH_PLAY) return
	const cs=v.cell,F=isArr(s.frole) ? s.frole : []
	for (let k=0; k < F.length; k++) {
		const q=F[k]
		if (!q || !(q.t > 0) || !s.pl[q.id] || !drwShown(s,q.id)) continue
		const up=(1 - q.t / FPS) * cs * 0.4,fy=mMax(a.top + 2,drwPY(s,v,s.pl[q.id]) - cs * 1.5 - up)
		drwTextC(g,'FROLE !',a.clamp(drwPX(s,v,s.pl[q.id]),14,a.W - 14),fy,drwColor(a,q.by,'ink'),0.6)
	}
	const V=isArr(s.vendetta) ? s.vendetta : []
	for (let k=0; k < V.length; k++) {
		const q=V[k]
		if (!q || !a.players[q.by] || !s.pl[q.on] || !drwShown(s,q.on) || drwIsGhost(s,q.on)) continue
		const x=drwPX(s,v,s.pl[q.on]) + cs * 0.45,y=drwPY(s,v,s.pl[q.on]) - cs * 0.5
		g.ring(x,y,cs * 0.14,a.players[q.by].color,mMax(0.6,cs * 0.04))
		g.circle(x,y,cs * 0.05,a.players[q.by].color)
	}
}

// Plan d'une Cour pour sa vignette et sa tuile (85-art, sans a) : a.maps, sinon COURS, sinon damier de piliers
// (11 × 9, petite 9 × 7, grande 17 × 11).
function drwCourPlan(id,a) {
	const m=a && a.maps && a.maps[id] ? a.maps[id].rows : COURS[id] ? COURS[id].map : null
	if (isArr(m) && m.length > 0) return m
	const wh=id === COUR_SMALL ? [9,7] : id === COUR_BIG ? [17,11] : [11,9],out=[]
	for (let r=0; r < wh[1]; r++) {
		let row=''
		for (let c=0; c < wh[0]; c++) row+=r % 2 && c % 2 ? '#' : '.'
		out.push(row)
	}
	return out
}

// Idée 9, tribunal Q3 (d) : choix de la cour suivante (s.arc.pick), vu de tous : qui choisit, trois plans au plus,
// la cour visée à sa couleur, secondes avant le repli.
function drwCourPick(s,g,a,P) {
	const who=a.players[P.id],n=isArr(P.list) ? P.list.length : 0
	if (!who || n === 0) return
	const u0=3.5,pw=11 * u0,gap=14,W=mMax(n * pw + (n - 1) * gap + 24,150),H=11 * u0 + 40
	const x0=(a.W - W) / 2,y0=a.top + (a.H - a.top - H) / 2
	drwVeil(g,0.92,x0,y0,W,H,'night',5)
	g.frame(x0,y0,W,H,who.color,1.2,5)
	const title=drwNick(who) + ' CHOISIT LA COUR'
	drwTextC(g,title,a.W / 2,y0 + 3,who.color,mMin(0.75,(W - 6) / (title.length * 6)))
	const sx=(a.W - (n * pw + (n - 1) * gap)) / 2
	for (let i=0; i < n; i++) {
		const map=drwCourPlan(P.list[i],a)
		// NOTE 2026-12 (lot 2) : grandes cartes de 13 colonnes : le plan se resserre.
		const u=mMin(u0,pw / map[0].length,11 * u0 / map.length)
		const mx=sx + i * (pw + gap) + (pw - map[0].length * u) / 2,my=y0 + 13 + (11 * u0 - map.length * u) / 2
		const on=i === P.k
		g.alpha(on ? 1 : 0.55)
		for (let r=0; r < map.length; r++) {
			for (let c=0; c < map[r].length; c++) {
				const ch=map[r].charAt(c)
				g.rect(mx + c * u,my + r * u,u - 0.4,u - 0.4,ch === '#' ? 'capital' : ch === '*' ? 'ice' : 'pave',0.5)
			}
		}
		g.alpha(1)
		if (on) g.frame(mx - 2,my - 2,map[0].length * u + 4,map.length * u + 4,who.color,1.2,2)
		// NOTE 2026-12 : 0,65, lu à 3 m ; « SALLE DE BAL », le plus long, tient.
		drwTextC(g,terCourName(P.list[i]),sx + i * (pw + gap) + pw / 2,y0 + 15 + 11 * u0,on ? 'band' : 'stone',0.65)
	}
	drwTextC(g,mCeil((P.t || 0) / FPS),a.W / 2,y0 + H - 11,who.color,0.8)
}

// Idée 26 : sceaux d'un niveau (bits 1 fini, 2 chrono, 4 sans perte).
// NOTE 2026-12 (2.11.1, A5) : le bit 2 (ADV_SEAL_FAST) dit TOUS VAINCUS ; un sceau CHRONO déjà gagné vaut celui-ci.
const DRW_SEALS=[['FINI','good'],['TOUS VAINCUS','ice'],['SANS PERTE','band']]
function drwSealRow(g,x,y,bits,R) {
	for (let k=0; k < 3; k++) {
		const cx=x + (k - 1) * R * 2.8
		if (bits & (1 << k)) {
			g.circle(cx,y,R,DRW_SEALS[k][1])
			// TOUS VAINCUS : une cible, et non l'étoile, pour ne plus se lire comme l'ancien CHRONO.
			if (k === 1) g.ring(cx,y,R * 0.5,'night',R * 0.28)
			else drwStar(g,cx,y,R * 0.55,0,'night')
		} else g.ring(cx,y,R,'stone',mMax(0.6,R * 0.2))
	}
}

function drwMedal(g,a,M) {
	const bits=1 | (M.chrono ? 2 : 0) | (M.sauf ? 4 : 0),y=a.top + 30
	drwVeil(g,0.88,a.W / 2 - 75,y - 9,150,30,'night',4)
	drwTextC(g,'NIVEAU ' + (M.stage || 1) + ' SCELLE',a.W / 2,y - 6,'band',0.7)
	drwSealRow(g,a.W / 2,y + 6,bits,4)
	for (let k=0; k < 3; k++) {
		// Libellés au plancher (0,65) : 50 px d'écart (2.12.1 : à 44, TOUS VAINCUS touchait SANS PERTE).
		drwTextC(g,DRW_SEALS[k][0],a.W / 2 + (k - 1) * 50,y + 13,bits & (1 << k) ? DRW_SEALS[k][1] : 'stone',DRW_TXT_MIN)
	}
}

// Idée 58 : qui a le plus touché qui (s.meta.journal).
function drwJournal(s,g,a) {
	const J=s.meta && isArr(s.meta.journal) ? s.meta.journal : []
	for (let k=0; k < J.length && k < 3; k++) {
		const q=J[k]
		if (!q || !a.players[q.by] || !a.players[q.on]) continue
		const y=a.H - 10.5 - (mMin(3,J.length) - 1 - k) * 6.5,n1=drwNick(a.players[q.by])
		const x=DRW_SAFE_X0 + n1.length * 6 * DRW_TXT_MIN
		drwText(g,n1,DRW_SAFE_X0,y,a.players[q.by].color,DRW_MIN)
		drwText(g,'A TOUCHE',x + 3,y,'stone',DRW_MIN)
		drwText(g,drwNick(a.players[q.on]) + ' ' + q.n + ' FOIS',x + 37,y,a.players[q.on].color,DRW_MIN)
	}
}

// ===== Lot 2 (2026-12) : camps, qui est qui à 8, règles de manche, objets neufs, votes et contrats de la coop =====
// Champs posés par les autres modules (interfaces.md) ; absent, rien ne se dessine : un module en retard ne casse rien.

// Q5, idée 54 : rang du robot nommé par aiRankName, une seule vérité ; Roi et Reine restent à la couronne (A9).
function drwBotRank(a,id) {
	return aiRankName(a,id) || AI_RANKS[3] + ' 3'
}

// Q2 : camps 0 et 1, couleurs du liseré et du fanion du SDK (theme.sides). Le coéquipier garde sa couleur (B6) : le
// camp se lit au liseré, au fanion et au panneau.
const DRW_SIDE_TONES=['ice','trap']

function drwSide(a,id) {
	const k=typeof a.side === 'function' && id >= 0 && id < a.players.length ? a.side(id) : -1
	return k === 0 || k === 1 ? k : -1
}

// Liseré au sol d'un camp (passe 0, sous les bouilles) ; fanion (passe 1).
function drwSideMarks(s,g,a,v,pass) {
	if (drwSide(a,0) < 0) return
	const cs=v.cell
	for (let id=0; id < drwSeats(s,a); id++) {
		const k=drwSide(a,id)
		if (k < 0 || !drwShown(s,id)) continue
		const p=s.pl[id],x=drwPX(s,v,p),y=drwPY(s,v,p)
		// P12 (SDK) : au sol, rond du camp A ou losange du camp B ; au mât, le même signe, plein.
		if (pass === 0) {
			g.camp(id,x,y + cs * 0.12,cs * 0.47,mMax(1,cs * 0.09))
			continue
		}
		const px=x + cs * DRW_BODY_RX * 0.8,py=y - cs * DRW_BODY_RY - cs * 0.42
		g.rect(px - cs * 0.03,py,mMax(0.6,cs * 0.06),cs * 0.34,'ink')
		g.camp(id,px + cs * 0.16,py + cs * 0.1 + Math.sin(a.t * 5 + id) * cs * 0.03 * drwMo(a),cs * 0.15)
	}
}

// P12 : rang au bandeau du SDK ; en camps, le camp A à gauche, le camp B à droite, chacun dans l'ordre de ses places.
function drwHudPos(a,id) {
	const k=drwSide(a,id)
	let r=0
	for (let j=0; j < id; j++) if (drwSide(a,j) === k) r++
	return k < 0 ? id : k * a.players.length / 2 + r
}

// Q2-11 : numéro de place (id + 1) sur le ventre (PERSO_VENTRE du perso f), distinct du rang du tour (disque du panneau).
function drwSeatNum(g,x,y,cs,id,f) {
	drwText(g,id + 1,x,y + cs * PERSO_VENTRE[f >= 0 && f < 8 ? f | 0 : 0] - 3.5 * DRW_TXT_MIN,'night',DRW_MIN_C)
}

// Idée 46 : « où suis-je ? » de la manette (s.where[id]) : anneaux qui se resserrent, flèche.
function drwWhere(s,g,a,v) {
	if (!s.where) return
	const cs=v.cell
	for (let id=0; id < drwSeats(s,a); id++) {
		const t=s.where[id] || 0
		if (!(t > 0) || !drwShown(s,id)) continue
		const x=drwPX(s,v,s.pl[id]),y=drwPY(s,v,s.pl[id]),col=a.players[id].color
		for (let j=0; j < 3; j++) {
			const u=(a.t * 1.6 + j / 3) % 1
			g.alpha(1 - u)
			g.ring(x,y,cs * (0.6 + 2.2 * (1 - u)),col,mMax(1,cs * 0.1))
		}
		g.alpha(1)
		const ty=y - cs * 1.25 - mAbs(Math.sin(a.t * 6)) * cs * 0.2 * drwMo(a)
		g.poly([[x - cs * 0.3,ty - cs * 0.35],[x + cs * 0.3,ty - cs * 0.35],[x,ty]],col)
	}
}

// Idée 51 : crépitement de la Mèche folle, au gré de a.t (jamais a.rand en dessin).
function drwCrackle(g,a,x,y,R,seed) {
	for (let j=0; j < 4; j++) {
		const ph=a.t * 11 + j * 1.7 + seed,on=Math.sin(ph * 2.3) > -0.2
		if (!on) continue
		const ang=ph * 1.9 + j * 1.6,d=R * (0.35 + 0.65 * mAbs(Math.sin(ph)))
		g.circle(x + Math.cos(ang) * d,y + Math.sin(ang) * d,mMax(0.5,R * 0.14),j % 2 ? 'fire2' : 'band')
	}
}

// Idée 14 : noms des règles de manche à l'écran (capitales sans accent, Q5) et leur ligne d'explication.
const DRW_RULES={
	classique: ['DERNIER DEBOUT','SURVIE'],
	feu: ['FEU NOURRI','FEU'],
	banniere: ['LA BANNIERE','BANNIERE'],
	revanche: ['REVANCHE ECLAIR','REVANCHE'],
}

// Règle de la manche d'Arcade (s.arc.regle, s.arc.revanche) ; '' hors Arcade.
function drwRule(s) {
	if (s.v !== 'arcade' || !s.arc) return ''
	if (DRW_RULES[s.rule]) return s.rule
	if (s.arc.revanche) return 'revanche'
	return DRW_RULES[s.arc.regle] ? s.arc.regle : 'classique'
}

// Idée 14 : sous l'annonce, une plaque au tiers bas dit comment on gagne (s.ruleCard).
function drwRulePlate(s,g,a) {
	const k=drwRule(s)
	if (!k || !(s.ruleCard > 0)) return
	const B=s.banner
	// NOTE 2026-12 (2.12.1) : chaque plaque dit aussi ce qui change sans bruit : retour au départ du touché (Feu nourri),
	// cumul de la Bannière, règles de la Revanche, départage aux vies quand le temps finit (arcLeader) et, à la dernière
	// manche permise (arcRoundsCap), le plus de manches.
	const line=k === 'revanche' ? 'UNE VIE, ARME, SANS OBJET' : a.round === arcRoundsCap(a) ? 'ULTIME : LE PLUS DE MANCHES GAGNE'
		: k === 'feu' ? 'TOUCHER = 1 ETINCELLE, TOUCHE = AU DEPART'
		: k === 'banniere' ? 'TIENS LA BANNIERE ' + mRound(drwBannerNeed(B) / FPS) + ' S EN TOUT' : 'LE DERNIER DEBOUT, SINON LE PLUS DE VIES'
	const w=line.length * 6 * 0.85 + 12,y=a.H - 34
	g.alpha(0.85 * a.clamp(s.ruleCard / 12,0,1))
	g.rect((a.W - w) / 2,y,w,11,'night',4)
	g.alpha(a.clamp(s.ruleCard / 12,0,1))
	drwTextC(g,line,a.W / 2,y + 2.2,k === 'revanche' ? 'bad' : 'band',0.85)
	g.alpha(1)
}

// Idée 17 : mât et drapeau d'or fendu (jamais une couronne, Q5), barré de la couleur du porteur ; (x, y) pied, h hauteur.
function drwBannerShape(g,a,x,y,h,tone,seed) {
	const wv=Math.sin(a.t * 4 + seed) * h * 0.04 * drwMo(a)
	const cloth=[[x,y - h * 0.95],[x + h * 0.6,y - h * 0.88 + wv],[x + h * 0.44,y - h * 0.7 + wv],[x + h * 0.6,y - h * 0.52 + wv],
		[x,y - h * 0.45]]
	g.rect(x - h * 0.035,y - h,mMax(0.7,h * 0.07),h,'iron')
	g.poly(cloth.map((q)=>[q[0] + 0.5,q[1] + 0.5]),drwEdge('band'))
	g.poly(cloth,'band')
	if (tone !== 'band') g.rect(x,y - h * 0.76 + wv / 2,h * 0.44,h * 0.1,tone)
	g.circle(x,y - h,mMax(0.8,h * 0.08),'band')
}

// Pas à tenir pour gagner (ARC_BANNER_WIN) ; tenus par une place, ou son camp.
function drwBannerNeed(B) {
	return B && B.need > 0 ? B.need : rulSteps(ARC_BANNER_WIN)
}

function drwBannerHeld(s,a,id) {
	const H=s.banner && s.banner.held
	if (!H) return 0
	const k=drwSide(a,id)
	if (k < 0) return H[id] || 0
	let sum=0
	for (let j=0; j < a.players.length; j++) if (drwSide(a,j) === k) sum+=H[j] || 0
	return sum
}

// Idée 17 : bannière au sol cerclée d'or, ou sur son porteur avec un anneau jusqu'à la victoire.
function drwBanner(s,g,a,v) {
	const B=s.banner
	if (!B || drwRule(s) !== 'banniere') return
	const cs=v.cell,p=B.by >= 0 && s.pl[B.by] && a.players[B.by] ? s.pl[B.by] : null
	if (!p) {
		if (!terIn(s,B.c,B.r)) return
		const x=terCellX(v.L,B.c),y=terCellY(v.L,B.r)
		g.ring(x,y,cs * (0.48 + 0.05 * drwMo(a) * Math.sin(a.t * 4)),'band',mMax(1,cs * 0.08))
		drwBannerShape(g,a,x - cs * 0.12,y + cs * 0.38,cs * 0.95,'band',0)
		return
	}
	const x=drwPX(s,v,p),y=drwPY(s,v,p),col=a.players[B.by].color
	const frac=a.clamp(drwBannerHeld(s,a,B.by) / drwBannerNeed(B),0,1)
	drwGauge(g,x,y,cs * 0.62,frac,'band',mMax(1,cs * 0.1))
	drwBannerShape(g,a,x - cs * 0.45,y - cs * 0.1,cs * 1.35,col,B.by)
}

// Idée 51 : DECRET ROYAL (s.decree : { q, by, f }) : quart visé (0 haut-gauche à 3 bas-droit) hachuré à la couleur
// du lanceur, battant plus vite à l'approche des chutes.
const DRW_DECREE_T=rulSteps(DROP_WARN_SECONDS * RUL_DECREE_WARN)

function drwDecree(s,g,a,v) {
	const D=s.decree,left=D ? DRW_DECREE_T - (a.frame - D.f) : 0
	if (!(left > 0) || !(D.q >= 0 && D.q <= 3)) return
	const L=v.L,hw=mCeil(s.cols / 2) * L.cell,hh=mCeil(s.rows / 2) * L.cell
	const x0=D.q % 2 ? L.x + L.w - hw : L.x,y0=D.q >= 2 ? L.y + L.h - hh : L.y
	const col=D.by >= 0 && a.players[D.by] ? a.players[D.by].color : 'bad',u=a.clamp(1 - left / DRW_DECREE_T,0,1)
	g.alpha(0.16 + 0.14 * drwMo(a) * mAbs(Math.sin(a.t * (3 + 6 * u))))
	g.rect(x0,y0,hw,hh,col)
	g.alpha(0.5)
	const step=L.cell * 1.2
	for (let k=step; k < hw + hh; k+=step) {
		const ax=x0 + mMin(k,hw),ay=y0 + mMax(0,k - hw),bx=x0 + mMax(0,k - hh)
		const by=y0 + mMin(k,hh)
		g.line(ax,ay,bx,by,col,mMax(0.6,L.cell * 0.06))
	}
	g.alpha(1)
	g.frame(x0,y0,hw,hh,col,mMax(1,L.cell * 0.1),2)
}

// Q2-4 : malus à durée (p.mal : [{ id, t0, end }], en s.n) : losange, arc et reste en secondes (tours au Plateau).
function drwMalus(s,g,a,v) {
	const cs=v.cell
	for (let id=0; id < drwSeats(s,a); id++) {
		const p=s.pl[id]
		if (!p || !isArr(p.mal) || p.mal.length === 0 || !p.alive || drwIsGhost(s,id)) continue
		const x=drwPX(s,v,p),y=drwPY(s,v,p) - cs * 0.95
		for (let k=0; k < p.mal.length; k++) {
			const M=p.mal[k],left=M ? M.end - s.n : 0
			if (!(left > 0)) continue
			const mx=x + cs * 0.55 + k * cs * 0.75,R=mMax(2.4,cs * 0.24)
			g.circle(mx,y,R + 1,'shadow')
			drwGauge(g,mx,y,R + 0.4,a.clamp(left / mMax(1,M.end - M.t0),0,1),'bad',mMax(0.8,cs * 0.07))
			drwItem(g,M.id,null,mx,y,R * 0.72,0)
			const num=s.v === 'plateau' ? mCeil(left / mMax(1,s.pl.length)) : mCeil(left / FPS)
			drwTextRim(g,num,mx,y + R + 0.8,'ink',DRW_MIN_C)
		}
	}
}

// Lot 2 : FEU AMI ('ami', p l'auteur), BRELAN, étincelle du Feu nourri ('etincelle') qui vole au panneau du gagnant ;
// pétards à Mèche folle (b.wild) qui crépitent.
function drwLot2Fx(s,g,a,v) {
	const cs=v.cell
	for (let k=0; k < s.fx.length; k++) {
		const f=s.fx[k]
		if ((f.k !== 'ami' && f.k !== 'brelan' && f.k !== 'etincelle') || !isFinite(f.x) || !isFinite(f.y)) continue
		const u=a.clamp(1 - f.t / mMax(1,f.d || f.t),0,1),x=terCellX(v.L,f.x),y=terCellY(v.L,f.y)
		if (f.k === 'etincelle') {
			const to=drwStatAt(v,f.p,'status') || [x,y - cs * 2],e=u * u * (3 - 2 * u)
			drwStar(g,x + (to[0] - x) * e,y + (to[1] - y) * e - Math.sin(Math.PI * e) * 12,2.6 + cs * 0.2 * (1 - e),a.t * 8,'fire2')
			continue
		}
		const txt=f.k === 'ami' ? 'FEU AMI' : 'BRELAN',col=f.p >= 0 ? drwColor(a,f.p,'band') : 'band'
		const ty=y - cs * 0.9 - u * cs * 0.6,w=txt.length * 6 * 0.8 + 6
		g.alpha(mMin(1,(1 - u) * 3) * 0.85)
		g.rect(x - w / 2,ty - 2,w,9.6,'night',3)
		g.alpha(mMin(1,(1 - u) * 3))
		g.frame(x - w / 2,ty - 2,w,9.6,f.k === 'ami' ? 'bad' : col,0.8,3)
		drwTextC(g,txt,x,ty,f.k === 'ami' ? 'bad' : 'band',0.8)
		g.alpha(1)
	}
	for (let k=0; k < s.bombs.length; k++) {
		const b=s.bombs[k]
		if (!b.wild) continue
		drwCrackle(g,a,drwObjX(v,b) + cs * 0.22,drwObjY(v,b) - cs * 0.3,cs * 0.3,k)
	}
}

// Idée 52 : joyau ou coffre, propres au jeu (K1). NOTE 2026-12 (2.12.1) : 'lock', coffre scellé (un bloc à casser) ;
// 'chest', l'objet COFFRE, ouvert, couvercle levé : ils ne se ressemblent plus. its : ses deux bonus (s.chest.it).
function drwTreasure(g,pic,x,y,R,its) {
	if (pic === 'gem') {
		g.poly([[x - R,y - R * 0.3],[x - R * 0.5,y - R * 0.85],[x + R * 0.5,y - R * 0.85],[x + R,y - R * 0.3],[x,y + R]],drwEdge('band'))
		g.poly([[x - R * 0.82,y - R * 0.3],[x - R * 0.42,y - R * 0.72],[x + R * 0.42,y - R * 0.72],[x + R * 0.82,y - R * 0.3],
			[x,y + R * 0.8]],'band')
		g.poly([[x - R * 0.4,y - R * 0.3],[x + R * 0.4,y - R * 0.3],[x,y + R * 0.45]],'bad')
		g.circle(x - R * 0.35,y - R * 0.5,R * 0.14,DRW_WHITE)
		return
	}
	const lock=pic === 'lock',t=lock ? -0.65 : -0.3
	// Illustration item:coffre (sans partie) : deux bonus types, pour qu'il se lise ouvert et plein.
	if (!isArr(its)) its=[IT_BOMB,IT_RANGE]
	if (!lock) {
		g.poly([[x - R,y - R * 0.3],[x + R,y - R * 0.3],[x + R * 0.8,y - R * 1.3],[x - R * 0.8,y - R * 1.3]],drwEdge('crate'))
		g.rect(x - R * 0.84,y - R * 0.5,R * 1.68,R * 0.36,'band',R * 0.1)
	}
	// Ouvert, les bonus dépassent du couvercle ; scellé, ils sont gravés sur la face, devant la caisse.
	const ico=()=>{ for (let j=0; isArr(its) && j < 2; j++) {
		const o=drwItemInfo(its[j]),px=x + (j ? 1 : -1) * R * (lock ? 0.58 : 0.38),py=y + R * (lock ? 0.42 : -0.62)
		g.circle(px,py,R * 0.3,drwItemTone(o))
		drwPicto(g,o.pic,px,py,R * 0.3,'night')
	} }
	if (!lock) ico()
	g.rect(x - R,y + R * t,R * 2,R * (0.8 - t),drwEdge('crate'),R * 0.2)
	g.rect(x - R * 0.88,y + R * (t + 0.1),R * 1.76,R * (0.6 - t),'crate',R * 0.16)
	g.rect(x - R * 0.88,y - R * 0.12,R * 1.76,R * 0.16,'iron')
	if (!lock) return
	g.ring(x,y - R * 0.22,R * 0.2,'band',R * 0.09)
	g.rect(x - R * 0.26,y - R * 0.2,R * 0.52,R * 0.42,'band',R * 0.08)
	ico()
}

// Idée 54 : intention du robot (aiIntent) en bulle, à gauche (fanion et malus à droite) : il explique le jeu en jouant.
function drwIntents(s,g,a,v) {
	if (s.phase !== PH_PLAY) return
	const cs=v.cell
	for (let id=0; id < drwSeats(s,a); id++) {
		const p=s.pl[id]
		if (!a.players[id].bot || !p || !p.alive || drwIsGhost(s,id)) continue
		const k=aiIntent(s,a,id)
		if (!k) continue
		const x=drwPX(s,v,p) - cs * 0.55,y=drwPY(s,v,p) - cs * 0.95,R=mMax(2.6,cs * 0.24)
		drwDisc(g,0.85,x,y,R + 0.8,'shadow')
		if (k === 'poser') drwPicto(g,'bomb',x,y,R * 1.2,'ink')
		else if (k === 'prendre') drwStar(g,x,y,R * 0.75,0,'band')
		else if (k === 'viser') {
			g.ring(x,y,R * 0.6,'bad',mMax(0.5,R * 0.18))
			g.circle(x,y,R * 0.18,'bad')
		} else drwSym(g,DRW_SYM.chevA,x,y,R,'ice')
	}
}

// Idée 31 : convoi du Puits (lampion de l'ESCORTE, palanquin du CORTEGE ROYAL) sous un anneau d'or battant, PV en
// cœurs : on ne le perd pas des yeux dans la mêlée.
function drwConvoy(s,g,a,v) {
	const C=s.pit && s.pit.convoy
	if (!C || C.home || C.lost > 0 || !isFinite(C.x) || !isFinite(C.y)) return
	const cs=v.cell,x=terCellX(v.L,C.x),y=terCellY(v.L,C.y)
	drwDisc(g,0.3,x,y,cs * 0.75,'band')
	g.ring(x,y,cs * (0.62 + 0.06 * drwMo(a) * Math.sin(a.t * 5)),'band',mMax(1,cs * 0.1))
	if (C.inv > 0) g.alpha(0.6)
	drwShade(g,x + cs * 0.05,y + cs * 0.38,cs * 0.4,cs * 0.12)
	if (C.kind === 'cortege') {
		g.rect(x - cs * 0.55,y + cs * 0.08,cs * 1.1,mMax(0.8,cs * 0.08),'crate2')
		g.rect(x - cs * 0.32,y - cs * 0.3,cs * 0.64,cs * 0.5,drwEdge('bad'),cs * 0.06)
		g.rect(x - cs * 0.26,y - cs * 0.25,cs * 0.52,cs * 0.4,'bad',cs * 0.05)
		g.poly([[x - cs * 0.4,y - cs * 0.28],[x,y - cs * 0.55],[x + cs * 0.4,y - cs * 0.28]],'band')
		g.rect(x - cs * 0.08,y - cs * 0.18,cs * 0.16,cs * 0.25,'fire2',cs * 0.03)
	} else {
		g.rect(x - cs * 0.02,y - cs * 0.62,mMax(0.6,cs * 0.05),cs * 0.2,'iron')
		g.ellipse(x,y - cs * 0.12,cs * 0.34,cs * 0.4,drwEdge('fire'))
		g.ellipse(x,y - cs * 0.12,cs * 0.29,cs * 0.35,'fire')
		g.ellipse(x,y - cs * 0.12,cs * 0.14,cs * 0.24,'fire2')
		for (let k=-1; k <= 1; k+=2) g.rect(x - cs * 0.22,y - cs * 0.12 + k * cs * 0.3 - cs * 0.03,cs * 0.44,cs * 0.06,'band')
	}
	g.alpha(1)
	drwHp(g,x,y - cs * 0.85,C.hp || 0,mMin(8,C.max || 0),cs)
}

// Idées 27, 28, 30 : vote à la manette (s.vote) : une carte par choix, pastilles de qui la vise (anneau) ou l'a votée
// (disque), compte à rebours, puis la gagnante seule éclairée.
function drwVoteCard(V,i) {
	const key=V.cards[i]
	if (V.kind === 'faveur') {
		for (let j=0; j < PIT_FAVORS.length; j++) if (PIT_FAVORS[j].key === key) return PIT_FAVORS[j]
	}
	const name=ADV_VOTE_NAMES[key] || String(key).toUpperCase()
	return { key: key,name: name }
}

function drwVoteArt(g,a,key,x,y,R) {
	if (key === 'galerie') { drwCrown(g,x,y + R * 0.6,R * 3.2,false); return }
	if (key === 'reserve') { drwPicto(g,'bomb',x,y,R * 1.6,'ink'); return }
	if (key === 'meche') { drwPicto(g,'fuse',x,y,R * 1.6,'fire'); return }
	if (key === 'calme') { drwPicto(g,'speed',x,y,R * 1.6,'ice'); return }
	if (key === 'butin') { drwTreasure(g,'gem',x,y,R); return }
	const m=String(key).indexOf('monde') === 0 ? a.clamp(Number(String(key).slice(5)) || 1,1,3) : 0
	if (m) {
		// Une tour de château par numéro du monde.
		for (let k=0; k < m; k++) {
			const tx=x + (k - (m - 1) / 2) * R * 0.9
			g.rect(tx - R * 0.3,y - R * 0.6,R * 0.6,R * 1.4,'column',R * 0.08)
			for (let j=-1; j <= 1; j+=2) g.rect(tx + j * R * 0.2 - R * 0.09,y - R * 0.82,R * 0.18,R * 0.26,'column')
		}
		return
	}
	drwStar(g,x,y,R,a.t,'band')
}

function drwVote(s,g,a) {
	const V=s.vote,n=V && isArr(V.cards) ? V.cards.length : 0
	if (n === 0) return
	const cw=62,ch=72,gap=8,W=n * cw + (n - 1) * gap + 16,H=ch + 34,x0=(a.W - W) / 2
	const y0=a.top + (a.H - a.top - H) / 2,done=V.won >= 0
	drwVeil(g,0.94,x0,y0,W,H,'night',6)
	g.frame(x0,y0,W,H,'band',1.2,6)
	drwTextC(g,V.kind === 'faveur' ? 'FAVEUR DU PALIER' : 'OU COMMENCER ?',a.W / 2,y0 + 4,'band',1)
	for (let i=0; i < n; i++) {
		const info=drwVoteCard(V,i),cx=x0 + 8 + i * (cw + gap),cy=y0 + 15,win=done && i === V.won
		g.alpha(done && !win ? 0.35 : 1)
		g.rect(cx,cy,cw,ch,'pave',4)
		if (win) g.frame(cx - 1,cy - 1,cw + 2,ch + 2,'band',1.4,4)
		drwVoteArt(g,a,info.key,cx + cw / 2,cy + 18,9)
		// Nom trop long : deux lignes, coupé à une espace (« GALERIE / DES BOSS »).
		const nm=String(info.name),fits=nm.length * 6 * 0.8 <= cw - 4
		const cut=fits ? -1 : nm.lastIndexOf(' ',mFloor((cw - 4) / (6 * DRW_TXT_MIN)))
		const l1=cut > 0 ? nm.slice(0,cut) : nm
		drwTextC(g,drwFit(l1,cw - 4,fits ? 0.8 : DRW_TXT_MIN),cx + cw / 2,cy + (cut > 0 ? 31 : 34),'ink',fits ? 0.8 : DRW_TXT_MIN)
		if (cut > 0) drwText(g,drwFit(nm.slice(cut + 1),cw - 4,DRW_TXT_MIN),cx + cw / 2,cy + 37,'ink',DRW_MIN_C)
		if (info.gain) drwText(g,String(info.gain).slice(0,14),cx + cw / 2,cy + 43,'good',DRW_MIN_C)
		if (info.cost) drwText(g,String(info.cost).slice(0,14),cx + cw / 2,cy + 50,'bad',DRW_MIN_C)
		g.alpha(1)
		let k=0
		for (let id=0; id < a.players.length; id++) {
			const voted=isArr(V.pick) && V.pick[id] === i,here=isArr(V.cur) && V.cur[id] === i
			if (!voted && !here) continue
			const px=cx + 7 + (k % 6) * 9.5,py=cy + ch - 9 - mFloor(k / 6) * 9
			if (voted) g.circle(px,py,3.6,a.players[id].color)
			else g.ring(px,py,3.2,a.players[id].color,1.1)
			drwText(g,id + 1,px,py - 2.3,voted ? 'night' : a.players[id].color,DRW_MIN_C)
			k++
		}
	}
	if (!done) {
		const left=mMax(0,mCeil((V.t || 0) / FPS))
		drwTextC(g,left,a.W / 2,y0 + H - 11,'band',1)
		g.rect(x0 + 10,y0 + H - 3,(W - 20) * a.clamp((V.t || 0) / mMax(1,V.max || 1),0,1),1.5,'band',0.75)
	}
}

// Idée 52 : coffre scellé (s.chest : { cells, hp, it } ; -1 une fois ouvert). NOTE 2026-12 (2.12.1) : un bloc sur socle
// de fer, cadenas, ses deux bonus sur la face et ses points de vie au-dessus (drwHp), vidés à chaque souffle.
function drwChestAt(s,i) {
	return s.chest && isArr(s.chest.cells) ? s.chest.cells.indexOf(i) : -1
}

function drwChest(g,x,y,cs,C,k) {
	drwRimRect(g,x + cs * 0.05,y + cs * 0.05,cs * 0.9,cs * 0.9,drwEdge('iron'),cs * 0.12,DRW_IRON_DARK,cs * 0.1)
	drwTreasure(g,'lock',x + cs / 2,y + cs * 0.6,cs * 0.38,C.it)
	drwHp(g,x + cs / 2,y + cs * 0.17,C.hp[k],RUL_CHEST_HP,cs)
}

// NOTE 2026-12 (2.12.1, demande du propriétaire) : tout ce qui encaisse plus d'un coup montre ses points de vie
// au-dessus de lui (coffre, Carapace, convoi du Puits) : un cœur par point, éteint à chaque coup.
function drwHp(g,x,y,hp,max,cs) {
	const k=cs * 0.12
	for (let i=0; i < max; i++) {
		const hx=x + (i - (max - 1) / 2) * k * 2.4
		drwHeart(g,hx,y,k * 1.3,'night')
		drwHeart(g,hx,y,k,i < hp ? 'bad' : DRW_RIM2)
	}
}

// ===== Phase 2.11.0 : aides, ralenti, feu de victoire =====
// Q1-15 (SPEC §23.3) : pseudos écrits par le jeu (drwName), sans le repère d'aides du SDK sous g.tag : même repère
// sous la bouille. Un point par cran de Départ renforcé (défaut 0, 90-jeu), un carré pour Pose assistée.
function drwAids(g,pl,x,y,cs) {
	const d=typeof pl.boost === 'number' ? mMax(0,pl.boost) : 0
	const m=isArr(pl.assist) && pl.assist.includes('pose') ? 1 : 0
	if (!d && !m) return
	const st=mMax(2.6,cs * 0.2)
	let ax=x - ((d + m) * st - st) / 2
	const ay=y + cs * 0.52
	for (let k=0; k < d; k++,ax+=st) g.circle(ax,ay,st * 0.36,pl.color)
	if (m) g.rect(ax - st * 0.36,ay - st * 0.36,st * 0.72,st * 0.72,pl.color,st * 0.12)
}

// T21 (v1.11) : au ralenti, a.replaying (lu dans draw seul : E16) : victime (who) cerclée, flèche depuis l'auteur (by)
// à sa couleur ; rien d'autre ne change.
function drwReplay(s,g,a,v) {
	const R=a.replaying
	if (!R || !s.pl[R.who]) return
	const cs=v.cell,x=drwPX(s,v,s.pl[R.who]),y=drwPY(s,v,s.pl[R.who])
	const by=typeof R.by === 'number' && R.by !== R.who && s.pl[R.by] && a.players[R.by] ? R.by : -1
	const col=by >= 0 ? a.players[by].color : 'bad'
	g.ring(x,y,cs * 0.7,col,mMax(1,cs * 0.1))
	if (by < 0) return
	const bx=drwPX(s,v,s.pl[by]),bz=drwPY(s,v,s.pl[by]),d=Math.sqrt((x - bx) * (x - bx) + (y - bz) * (y - bz))
	if (d < cs * 1.4) return
	const ux=(x - bx) / d,uy=(y - bz) / d,h=cs * 0.4,tx=x - ux * (cs * 0.75 + h),ty=y - uy * (cs * 0.75 + h)
	g.line(bx + ux * cs * 0.5,bz + uy * cs * 0.5,tx,ty,col,mMax(1,cs * 0.12))
	g.poly([[tx + ux * h,ty + uy * h],[tx - uy * h * 0.7,ty + ux * h * 0.7],[tx + uy * h * 0.7,ty - ux * h * 0.7]],col)
}

// L3-57 : feu de victoire (metFire : 0 GERBE, 1 COMETE, 2 CASCADE, 3 PIVOINE, 4 SOLEIL). Statut, jamais puissance.
// Formes plates à la couleur de la place, cycle de 1,25 s, sans éclair plein écran (F14) ; figé à a.motion 0.
function drwFire(g,a,kind,x,y,R,color) {
	const ph=drwMo(a) > 0 ? (a.t * 0.8) % 1 : 0.6,e=1 - (1 - ph) * (1 - ph)
	g.alpha(mMax(0.3,1 - ph * 0.7))
	if (kind === 1) {
		const hy=y + R * 0.6 - R * 1.4 * e
		g.line(x - R * 0.2,y + R * 0.7,x,hy,color,mMax(0.8,R * 0.1))
		g.circle(x,hy,R * 0.2,'fire2')
	} else {
		const n=kind === 0 ? 7 : kind === 2 ? 8 : kind === 3 ? 12 : 16
		for (let k=0; k < n; k++) {
			const ang=kind === 0 ? -Math.PI / 2 + (k - 3) * 0.24 : k * Math.PI * 2 / n
			const d=R * e * (kind === 0 ? 0.7 + 0.1 * (k % 3) : 1),px=x + Math.cos(ang) * d
			const py=y + Math.sin(ang) * d + (kind === 0 ? R * 0.5 : kind === 2 ? R * 0.7 * ph * ph : 0)
			const c=k % 2 ? color : 'fire2'
			if (kind === 4) g.line(x + Math.cos(ang) * d * 0.4,y + Math.sin(ang) * d * 0.4,px,py,c,mMax(0.7,R * 0.08))
			else g.circle(px,py,R * (kind === 3 ? 0.12 : 0.09),c)
		}
		if (kind === 4) g.circle(x,y,R * 0.22,'fire2')
	}
	g.alpha(1)
}

// Vainqueur du gel final : du coup de grâce, sinon seul debout pendant un gel d'écran entier ; sinon -1.
function drwFinalWinner(s,a) {
	const sl=gameSlow(s)
	if (sl && sl.t > 0 && sl.winner >= 0 && s.pl[sl.winner]) return sl.winner
	if (s.phase !== PH_PLAY || !(typeof a.frozen === 'function' && a.frozen())) return -1
	let w=-1
	for (let id=0; id < drwSeats(s,a); id++) {
		if (!s.pl[id] || !s.pl[id].alive || drwIsGhost(s,id)) continue
		if (w >= 0) return -1
		w=id
	}
	return w
}

function drwWinFire(s,g,a,v) {
	const id=drwFinalWinner(s,a)
	if (id < 0 || !a.players[id]) return
	const cs=v.cell
	drwFire(g,a,metFire(s,id),drwPX(s,v,s.pl[id]),drwPY(s,v,s.pl[id]) - cs * 1.2,cs * 1.1,a.players[id].color)
}

// Au BILAN, autour du titre : feu des deux premiers de metFireWho (vainqueur, camp ou équipe gagnants ; rien sur égalité).
function drwBilanFire(s,g,a) {
	const who=metFireWho(s,a)
	for (let k=0; k < mMin(2,who.length); k++) {
		drwFire(g,a,metFire(s,who[k]),a.W / 2 + (k ? 1 : -1) * 38,a.top + 11,10,a.players[who[k]].color)
	}
}


// ===== 2.11.1 (AVENTURE-PUITS.md) : sas, départ groupé, bouclier ; front, trous, DERNIER APPEL et Élan du Puits =====
// Champs lus : interfaces.md ; absents, rien ne se dessine.

// Groupe de sas : teinte et motif (rond, losange), jamais la couleur seule (B6) ; ni or ni rouge (butin, danger).
const DRW_SAS=[null,['ice',0],['good',1]]

// Plaque tenue : joueur présent ou pétard dessus, jamais un monstre (A1).
function drwHeld(s,i) {
	const c=i % s.cols,r=(i - c) / s.cols
	return s.bombs.some((b)=>b.c === c && b.r === r) ||
		s.pl.some((p,id)=>p && p.c === c && p.r === r && !p.dove && advPresent(s,id))
}

// Pass 0 sous les pétards : plaques ; pass 1 : herses, barreaux sur sol visible (jamais le bloc d'un pilier). Une
// plaque du groupe suffit ; ouverte et lâchée, la herse clignote : elle va retomber.
function drwSas(s,g,a,v,pass) {
	const T=pass ? s.herse : s.plaque
	if (!isArr(T) || s.v !== 'aventure') return
	const cs=v.cell,held=[0,1,2].map((gr)=>gr && s.plaque.some((q,i)=>q === gr && drwHeld(s,i)))
	for (let i=0; i < T.length; i++) {
		const gr=T[i]
		if (!DRW_SAS[gr]) continue
		const q=drwAt(s,v,i),tone=DRW_SAS[gr][0]
		if (pass) {
			const low=s.grid[i] === CELL_PILLAR || !s.adv.ceded && !held[gr] && !drwOn(a,2.5)
			drwHerse(g,q[0],q[1],cs,gr,low,s.adv.ceded)
			continue
		}
		const on=drwHeld(s,i),R=cs * 0.36,dz=on ? cs * 0.05 : 0
		g.rect(q[0] - R - cs * 0.04,q[1] - R,2 * R + cs * 0.08,2 * R + cs * 0.08,DRW_IRON_DARK,cs * 0.1)
		g.rect(q[0] - R,q[1] - R + dz,2 * R,2 * R - dz,on ? DRW_EDGE_OF[tone] : 'iron',cs * 0.08)
		drwSasMark(g,q[0],q[1] + dz / 2,R * 0.6,gr,tone)
		if (on) g.ring(q[0],q[1] + dz / 2,R * 1.05,tone,mMax(0.8,cs * 0.06))
	}
}

function drwSasMark(g,x,y,R,gr,tone) {
	if (DRW_SAS[gr][1]) g.poly([[x,y - R],[x + R,y],[x,y + R],[x - R,y]],tone)
	else g.circle(x,y,R * 0.85,tone)
}

// Herse : traverse au motif du groupe, quatre barreaux baissés (low) ou remontés sous elle ; cédée, pâle.
function drwHerse(g,x,y,cs,gr,low,ceded) {
	const h=cs * (low ? 0.88 : 0.18),y0=y - cs * 0.46,w=mMax(0.8,cs * 0.09)
	if (ceded) g.alpha(0.5)
	for (let k=0; k < 4; k++) {
		const bx=x - cs * 0.33 + k * cs * 0.22
		g.rect(bx - w / 2 + cs * 0.03,y0 + cs * 0.04,w,h,'shadow')
		g.rect(bx - w / 2,y0,w,h,'iron',w * 0.4)
	}
	g.rect(x - cs * 0.46,y0 - cs * 0.06,cs * 0.92,cs * 0.16,DRW_IRON_DARK,cs * 0.05)
	drwSasMark(g,x,y0 + cs * 0.02,cs * 0.1,gr,DRW_SAS[gr][0])
	g.alpha(1)
}

// A2 : cadre des 3 × 3 cases du portail, anneau rempli en 1,5 s (s.adv.gather), une pastille par présent à sa couleur
// et son perso (B6), pleine quand il est dans le cadre : on voit qui manque.
function drwGather(s,g,a,v) {
	const A=s.adv
	if (s.v !== 'aventure' || !A || !A.exitOpen || !(s.exit >= 0) || A.boss) return
	const cs=v.cell,ec=s.exit % s.cols,er=(s.exit - ec) / s.cols,q=drwAt(s,v,s.exit)
	g.alpha(0.45)
	g.frame(q[0] - cs * 1.5,q[1] - cs * 1.5,cs * 3,cs * 3,'band',mMax(0.8,cs * 0.07),cs * 0.3)
	g.alpha(1)
	if (A.gather > 0) drwGauge(g,q[0],q[1],cs * 0.62,mMin(1,A.gather / rulSteps(ADV_GATHER_SECONDS)),'band',mMax(1,cs * 0.12))
	const ids=[]
	for (let id=0; id < drwSeats(s,a); id++) if (advPresent(s,id)) ids.push(id)
	const R=mMax(2.2,cs * 0.2),y=mMax(v.L.y + R,q[1] - cs * 1.5 - R * 1.4)
	ids.forEach((id,k)=>{
		const x=q[0] + (k - (ids.length - 1) / 2) * R * 2.5,col=a.players[id].color
		const inside=mAbs(s.pl[id].c - ec) <= 1 && mAbs(s.pl[id].r - er) <= 1
		g.circle(x,y,R,'night')
		g.ring(x,y,R,col,mMax(0.6,R * 0.22))
		if (inside) drwPerso(g,a,x,y - R * 0.05,R * 1.5,col,{ place: a.players[id].shape })
	})
}

// A3 : bouclier (b.shield, index de DIRS) en arc épais, point faible battant dans le dos. Puits : champ absent, rien.
// NOTE 2026-12 (2.11.1) : flèche d'annonce retirée au budget de taille (contrat §4) ; l'orientation suffit à le lire.
function drwShield(g,a,b,x,y,S,cs) {
	const d=DIRS[b.shield]
	if (!d) return
	const ang=Math.atan2(d[1],d[0]),w=mMax(1.6,cs * 0.26)
	g.arc(x,y,S * 1.2,ang - 0.95,ang + 0.95,DRW_IRON_DARK,w * 1.5)
	g.arc(x,y,S * 1.2,ang - 0.85,ang + 0.85,'iron',w)
	g.alpha(0.55 + 0.3 * drwMo(a) * Math.sin(a.t * 6))
	g.ring(x - d[0] * S * 1.25,y - d[1] * S * 1.25,cs * 0.22,'bad',mMax(0.8,cs * 0.07))
	g.alpha(1)
}

// Groupes de herses encore fermées (bandeau).
function drwShut(s) {
	const H=isArr(s.herse) ? s.herse : []
	return [1,2].filter((gr)=>H.some((h,i)=>h === gr && s.grid[i] === CELL_PILLAR)).length
}

// P1 : la rangée qui va tomber (s.pit.rubble ; row est une colonne si dir est horizontal) tremble sa dernière seconde.
function drwQuake(s,a,c,r,cs) {
	const R=s.pit && s.pit.rubble
	if (!R || R.t > FPS || !DIRS[R.dir] || (DIRS[R.dir][0] ? c : r) !== R.row) return 0
	return Math.sin(a.t * 47 + c * 1.7 + r * 2.3) * cs * 0.07 * drwMo(a)
}

// P2 : deux trous (s.exit, s.pit.hole2) ; ouvert sans bouchon, à PLONGEE ou une fois fusées, convoi ou boss passés.
function drwIsHole(s,i) {
	return i === s.exit || !!(s.pit && i === s.pit.hole2)
}

// Ouvert : disque sombre cerclé, chevron qui descend ; fermé : grille.
function drwHole(s,g,a,x,y,cs,i) {
	const R=cs * 0.44
	g.circle(x,y + cs * 0.04,R * 1.08,DRW_STONE_DARK)
	g.circle(x,y,R,DRW_BLACK)
	if (s.grid[i] === CELL_CRATE || s.pit.goal !== 'dive' && !(s.adv && s.adv.exitOpen)) {
		for (let k=-1; k <= 1; k++) {
			g.rect(x + k * R * 0.55 - cs * 0.04,y - R * 0.85,cs * 0.08,R * 1.7,'iron')
			g.rect(x - R * 0.85,y + k * R * 0.55 - cs * 0.04,R * 1.7,cs * 0.08,'iron')
		}
		return
	}
	g.ring(x,y,R,'fire',mMax(1,cs * 0.09))
	const u=drwMo(a) * ((a.t * 1.2) % 1)
	g.alpha(1 - u)
	g.path([[x - R * 0.5,y - R * 0.4 + u * R * 0.6],[x,y + u * R * 0.6],[x + R * 0.5,y - R * 0.4 + u * R * 0.6]],'fire',mMax(0.8,cs * 0.07))
	g.alpha(1)
}

// Pas avant que le front atteigne la rangée du trou le plus proche ; -1 sans front ou trous passés.
function drwFrontLeft(s) {
	const R=s.pit.rubble
	if (!R || !DIRS[R.dir]) return -1
	const D=DIRS[R.dir]
	let best=-1
	for (const i of [s.exit,s.pit.hole2]) {
		const line=i >= 0 ? (D[0] ? i % s.cols : mFloor(i / s.cols)) : 0
		const d=i >= 0 ? (line - R.row) * (D[0] + D[1]) : -1,t=R.t + d * (R.every > 0 ? R.every : 2 * FPS)
		// Au boss le front s'arrête à R.stop (P1) : un trou au-delà n'est jamais atteint.
		const far=isFinite(R.stop) && (line - R.stop) * (D[0] + D[1]) > 0
		if (d >= 0 && !far && (best < 0 || t < best)) best=t
	}
	return best
}

// P3 : DERNIER APPEL (s.pit.call, en pas) en grand en haut de la cour, chiffre battant.
function drwLastCall(s,g,a,v) {
	const P=s.pit
	if (!P || !(P.call > 0) || P.card > 0) return
	const x=v.L.x + v.L.w / 2,sec=mCeil(P.call / FPS)
	drwVeil(g,0.7,x - 46,v.L.y + 2,92,30,'night',4)
	drwTextRim(g,'DERNIER APPEL',x,v.L.y + 4,'bad',{ size: 1.1,align: 'center' })
	drwTextRim(g,sec,x,v.L.y + 13,sec <= 1 ? 'bad' : 'ink',{ size: 2.4 * (1 + 0.12 * drwMo(a) * mMax(0,Math.sin(a.t * 6.3))),align: 'center' })
}

// Bouchon de PLONGEE : caisse sur un trou, marquée d'une encoche et d'un œil sombre (le souffle l'ouvre).
function drwPlug(g,x,y,cs) {
	g.poly([[x + cs * 0.3,y + cs * 0.05],[x + cs * 0.7,y + cs * 0.05],[x + cs * 0.5,y + cs * 0.36]],DRW_BLACK)
	g.circle(x + cs * 0.5,y + cs * 0.62,cs * 0.12,DRW_BLACK)
	g.ring(x + cs * 0.5,y + cs * 0.62,cs * 0.12,'fire',mMax(0.6,cs * 0.05))
}

// ===== Illustrations (SDK v1.9, interface 2, décision 3) : art.draw(g, key, a) =====
// Couverture, modes, réglages et valeurs, objets, avatars, astuces : PNG de make-shots (web/assets/games/boom-royal/
// art/). Repère 320 × 180 pour cover, mode: et tip:, 100 × 100 sinon ; les icônes n'effacent pas le fond (PNG transparent).
// NOTE 2026-12 : primitives de 80-dessin.js, pour que l'avant-partie montre ce que la manche montrera. Dessin pur,
// heure figée (ART_T) : make-shots compare deux rendus.
// NOTE 2026-12 (lot 2, Q2-11) : aucun texte hors le logo de la couverture ; l'hôte pose les libellés en vrai texte,
// lisible à toute taille. Chiffres et mots deviennent pastilles, formes ou dessins.

const ART_T=0
// Graine du clignement des persos : à 0, drwPerso fermerait leurs yeux à l'heure figée.
const ART_SEED=1
const ART_MON_TONE='#d9822b'
const ART_MON_DARK='#2a1410'

// Contexte des primitives de la cour (a.t, a.players, a.clamp).
function artCtx(a) {
	return { t: ART_T,players: a.players,clamp: (v,lo,hi)=>mMax(lo,mMin(hi,v)) }
}

// Pavés de cols × rows cases de côté cs depuis (x0, y0) ; piliers aux cases impaires, comme la cour.
function artFloor(g,x0,y0,cols,rows,cs,pillars) {
	for (let r=0; r < rows; r++) {
		for (let c=0; c < cols; c++) g.rect(x0 + c * cs,y0 + r * cs,cs + 0.3,cs + 0.3,(c + r) % 2 ? 'pave2' : 'pave')
	}
	if (!pillars) return
	for (let r=1; r < rows; r+=2) for (let c=1; c < cols; c+=2) drwPillar(g,x0 + c * cs,y0 + r * cs,cs,false)
}

function artCrates(g,x0,y0,cs,cells) {
	for (let k=0; k < cells.length; k++) drwCrate(g,x0 + cells[k][0] * cs,y0 + cells[k][1] * cs,cs,THEME_CRATE.bois)
}

// Scène de cour sur la nuit, cases de côté cs depuis (x0, y0), positions en cases, tailles en fractions de case :
// x0 + c * cs redonne au bit près les nombres des scènes d'avant (make-shots compare les rendus).
function artGrid(g,A,cs,x0,y0) {
	g.clear('night')
	const s={
		cs: cs,
		x: (c)=>x0 + c * cs,
		y: (r)=>y0 + r * cs,
		floor: (cols,rows,pillars)=>{ artFloor(g,x0,y0,cols,rows,cs,pillars) },
		crates: (cells)=>{ artCrates(g,x0,y0,cs,cells) },
		blast: (c,r,cut)=>{ artBlast(g,s.x(c),s.y(r),cs,cut) },
		bomb: (c,r,k)=>{ artBomb(g,s.x(c),s.y(r),cs * k) },
		hero: (id,c,r,k,o)=>{ artHero(g,A,id,s.x(c),s.y(r),cs * k,o) },
		pillar: (c,r)=>{ drwPillar(g,s.x(c),s.y(r),cs,false) },
		stone: (c,r)=>{ drwStoneBlock(g,s.x(c),s.y(r),cs) },
	}
	return s
}

// Disque, plaque et cœur bordés d'ombre (e).
function artDot(g,x,y,R,e,tone) {
	g.circle(x,y,R + e,drwEdge(tone))
	g.circle(x,y,R,tone)
}

function artPad(g,x,y,w,h,tone,r,e) {
	g.rect(x,y,w,h,drwEdge(tone),r)
	g.rect(x + e,y + e,w - 2 * e,h - 2 * e,tone,r - 2)
}

function artHeart(g,x,y,R,e) {
	drwHeart(g,x,y,R + e,drwEdge('bad'))
	drwHeart(g,x,y,R,'bad')
}

// Pétard royal au repos en (x, y), rayon R : celui de drwBomb sans mèche qui court ni anneau de temps.
function artBomb(g,x,y,R) {
	drwShade(g,x + R * 0.2,y + R * 0.95,R * 0.95,R * 0.34)
	artDot(g,x,y,R,mMax(0.6,R * 0.08),'bomb')
	g.rect(x - R * 0.9,y - R * 0.1,R * 1.8,R * 0.28,'band',R * 0.13)
	g.circle(x - R * 0.4,y - R * 0.42,R * 0.22,DRW_BOMB_HI)
	g.rect(x + R * 0.32,y - R * 1.02,R * 0.36,R * 0.3,'band',R * 0.08)
	g.line(x + R * 0.5,y - R * 1.0,x + R * 0.62,y - R * 1.32,'fire2',mMax(0.8,R * 0.12))
	drwStar(g,x + R * 0.62,y - R * 1.32,R * 0.46,0.4,'fire2')
}

// Souffle en croix en (x, y), cut[d] cases par bras : [droite, gauche, bas, haut].
function artBlast(g,x,y,cs,cut) {
	for (let pass=0; pass < 2; pass++) {
		const wd=cs * (pass === 0 ? 0.8 : 0.42)
		const tone=pass === 0 ? 'fire' : 'fire2'
		for (let d=0; d < 4; d++) {
			const len=cut[d] * cs
			if (len <= 0) continue
			const dx=DIRS[d][0]
			const dy=DIRS[d][1]
			if (dx !== 0) g.rect(dx > 0 ? x : x - len,y - wd / 2,len,wd,tone)
			else g.rect(x - wd / 2,dy > 0 ? y : y - len,wd,len,tone)
			if (pass === 1) drwStar(g,x + dx * len,y + dy * len,cs * 0.3,0.3 + d,'fire2')
		}
		g.circle(x,y,wd * 0.68,tone)
	}
}

// Couleur de la place k (themePlayers), encre sans joueur.
function artTint(A,k) {
	const p=A.players[k]
	return p ? p.color : 'ink'
}

// Perso id (0 à 7, PERSO_HAUT) en (x, y), case cs ; o complète les réglages de drwPerso.
function artHero(g,A,id,x,y,cs,o,tint) {
	// NOTE 2026-12 (perso, U3) : tint, la couleur reçue par avatar:<s> (a.color, 64 persos) ; sinon celle de la place.
	const opt=Object.assign({ seed: ART_SEED,place: id },o)
	drwPerso(g,A,x,y,cs,tint || artTint(A,id),opt)
}

// Monstre de l'Aventure, rond et cornu (teinte de DRW_MON_TONES) : sans état, il évite drwMonster, qui lit sa fiche.
function artMonster(g,x,y,R) {
	drwShade(g,x + R * 0.15,y + R * 0.95,R * 0.9,R * 0.3)
	for (let s=-1; s <= 1; s+=2) {
		g.poly([[x + s * R * 0.7,y - R * 0.5],[x + s * R * 0.95,y - R * 1.15],[x + s * R * 0.25,y - R * 0.8]],ART_MON_DARK)
	}
	g.circle(x,y,R + mMax(0.6,R * 0.08),ART_MON_DARK)
	g.circle(x,y,R,ART_MON_TONE)
	for (let k=-1; k <= 1; k+=2) {
		g.circle(x + k * R * 0.36,y - R * 0.18,R * 0.24,DRW_WHITE)
		g.circle(x + k * R * 0.3,y - R * 0.12,R * 0.12,'night')
	}
	g.rect(x - R * 0.4,y + R * 0.32,R * 0.8,R * 0.16,ART_MON_DARK,R * 0.08)
}

// Valeur « sans » : l'icône de l'option, voilée et barrée.
function artSlash(g) {
	g.alpha(1)
	g.line(14,86,86,14,'night',15)
	g.line(14,86,86,14,'bad',9)
}

function artOptOff(g,A,id) {
	g.alpha(0.5)
	artOptIcon(g,A,id)
	artSlash(g)
	return true
}

// Couverture : la cour du palais quand un pétard part, quatre pétardiers autour, le roi couronné ; caisses en miroir.
function artCover(g,A) {
	const s=artGrid(g,A,26,-9,76)
	for (let k=0; k < 9; k++) drwStar(g,18 + k * 37 + (k % 3) * 5,56 + (k % 2) * 8,2.4,0.2 * k,'capital')
	g.text('BOOM ROYAL',162,13,'shadow',{ size: 4,align: 'center' })
	g.text('BOOM ROYAL',160,11,'band',{ size: 4,align: 'center' })
	s.floor(13,4,true)
	s.crates([[0,0],[2,0],[4,1],[5,0],[7,0],[8,1],[10,0],[12,0],[0,2],[12,2],[1,3],[11,3],[3,3],
		[9,3],[6,3]])
	s.blast(6.5,2.5,[2,2,1,2])
	s.bomb(3.5,2.5,0.36)
	s.hero(0,2.5,1.5,1.3,{ dir: 1,crown: true })
	s.hero(1,10.5,1.5,1.3,{ dir: 0 })
	s.hero(2,8.5,3.5,1.3,{ dir: 3 })
	s.hero(3,4.5,3.5,1.3)
}

// Plateau : tour par tour, la mèche au-dessus du pétard, le chemin du joueur dont c'est le tour.
function artModePlateau(g,A) {
	const s=artGrid(g,A,30,55,15)
	s.floor(7,5,true)
	s.crates([[0,0],[2,0],[6,0],[0,4],[4,4],[6,2],[2,2]])
	for (let k=0; k < 3; k++) g.circle(s.x(4.5),s.y(1.5 + k),3.4,'band')
	s.bomb(3.5,2.5,0.34)
	// Trois pastilles pour les trois tours qu'il reste au pétard (Q2-11 : pas de chiffre).
	g.rect(s.x(3.5) - 13,s.y(1.5) - 9,26,11,'shadow',5)
	for (let k=0; k < 3; k++) g.circle(s.x(3.5) - 7 + k * 7,s.y(1.5) - 3.5,2.6,'band')
	s.hero(0,4.5,0.5,1.15)
	s.hero(1,1.5,3.5,1.15,{ dir: 0 })
	g.rect(8,64,38,52,'pave',8)
	drwPicto(g,'fuse',27,90,15,'band')
}

// Arcade : une chaîne qui part, quatre joueurs qui courent, trois médailles de manches (lot 2, Q5 : la couronne
// n'est qu'au meneur, comme sur la tuile « Manches à gagner »).
function artModeArcade(g,A) {
	const s=artGrid(g,A,30,25,25)
	s.floor(9,5,true)
	s.crates([[0,2],[8,2],[4,0],[4,4],[2,4],[6,0]])
	s.blast(2.5,0.5,[2,2,2,0])
	s.bomb(6.5,2.5,0.34)
	s.hero(0,0.5,4.5,1.15,{ dir: 1,walk: 1.2 })
	s.hero(1,8.5,0.5,1.15,{ dir: 0,walk: 0.6 })
	s.hero(2,5.5,3.5,1.15,{ dir: 3 })
	s.hero(3,8.5,4.5,1.15,{ dir: 1,walk: 2 })
	for (let k=0; k < 3; k++) artMedal(g,136 + k * 24,26,8)
}

// Plaque d'un sas (groupe gr, centre x, y) : le dessin de drwSas, enfoncée et cerclée quand on la tient (on).
function artPlaque(g,x,y,cs,gr,on) {
	const R=cs * 0.36,dz=on ? cs * 0.05 : 0,tone=DRW_SAS[gr][0]
	g.rect(x - R - cs * 0.04,y - R,2 * R + cs * 0.08,2 * R + cs * 0.08,DRW_IRON_DARK,cs * 0.1)
	g.rect(x - R,y - R + dz,2 * R,2 * R - dz,on ? DRW_EDGE_OF[tone] : 'iron',cs * 0.08)
	drwSasMark(g,x,y + dz / 2,R * 0.6,gr,tone)
	if (on) g.ring(x,y + dz / 2,R * 1.05,tone,mMax(0.8,cs * 0.06))
}

// NOTE 2026-12 (2.11.1, AVENTURE-PUITS) : les cartes des deux coops montrent ce qui les sépare, sans texte (Q2-11).
// Aventure, « rien ne s'ouvre seul » : l'un tient la plaque, la herse du mur est levée, l'autre passe ; la plaque
// d'en face attend, le portail est derrière.
function artModeAventure(g,A) {
	const s=artGrid(g,A,30,25,15)
	s.floor(9,5,true)
	s.pillar(5,0)
	s.pillar(5,4)
	s.crates([[0,4],[2,2],[8,4]])
	drwHerse(g,s.x(5.5),s.y(2.5),s.cs,1,false,false)
	g.glow(true)
	artPlaque(g,s.x(3.5),s.y(0.5),s.cs,1,true)
	g.glow(false)
	artPlaque(g,s.x(7.5),s.y(4.5),s.cs,1,false)
	g.glow(true)
	drwPortal(g,A,s.x(8.5),s.y(1.5),s.cs * 1.12,'band')
	g.glow(false)
	artMonster(g,s.x(6.5),s.y(0.5),s.cs * 0.42)
	// Bouille un peu haute : la plaque tenue se lit sous ses pieds.
	s.hero(0,3.5,0.15,1)
	s.hero(1,6.6,2.5,1.15,{ dir: 0,walk: 1 })
	s.hero(2,1.5,3.5,1.15,{ dir: 0,walk: 0.5 })
}

// Le Puits, « ça s'effondre, on plonge » : le sol tombe rangée par rangée depuis le haut (la suivante clignote),
// deux trous en miroir : l'un bouché qu'un pétard va ouvrir, l'autre où l'on plonge.
function artModePuits(g,A) {
	const s=artGrid(g,A,26,17,12)
	s.floor(11,6,true)
	s.crates([[0,3],[10,3],[4,4],[6,4]])
	for (let c=0; c < 11; c++) s.stone(c,0)
	g.alpha(0.45)
	for (let c=0; c < 11; c++) s.stone(c,1)
	g.alpha(1)
	const R=s.cs * 0.44,x=s.x(2.5),y=s.y(4.5)
	g.circle(x,y + s.cs * 0.04,R * 1.08,DRW_STONE_DARK)
	g.circle(x,y,R,DRW_BLACK)
	g.ring(x,y,R,'fire',mMax(1,s.cs * 0.09))
	s.crates([[8,4]])
	drwPlug(g,s.x(8),s.y(4),s.cs)
	s.bomb(8.5,3.5,0.3)
	g.alpha(0.7)
	s.hero(0,2.5,4.55,0.6)
	g.alpha(1)
	s.hero(1,3.5,2.5,1.1,{ walk: 1 })
	s.hero(2,7.5,2.5,1.1,{ walk: 0.5 })
	s.hero(3,5.5,2.5,1.1,{ walk: 1.5 })
}

// Astuce 0, LES OBJETS (décision 9) : la forme dit le type, un exemple de chaque.
function artTipObjects(g) {
	g.clear('night')
	const cards=['portee','moins-vitesse','decret']
	for (let k=0; k < cards.length; k++) {
		const x=60 + k * 100
		g.rect(x - 44,24,88,132,'pave',12)
		drwItem(g,cards[k],null,x,90,32,0)
	}
}

// Astuce 1, les revenants : éliminé, on court sur le bord et on lance des pétards.
function artTipGhost(g,A) {
	const s=artGrid(g,A,30,55,30)
	g.rect(s.x(-0.7),s.y(-0.7),s.cs * 8.4,s.cs * 5.4,'stone',10)
	s.floor(7,4,true)
	s.crates([[0,0],[6,0],[2,2],[6,3]])
	g.alpha(0.55)
	for (let k=0; k < 3; k++) g.circle(s.x(1.5 + k * 0.6),s.y(-0.2) + k * k * 6,2.6,'portal')
	g.alpha(1)
	s.bomb(3.2,1.5,0.3)
	s.hero(1,0.9,-0.35,1.1,{ dir: 0,ghost: true })
	s.hero(0,4.5,2.5,1.1,{ dir: 1 })
}

// Astuce 2, la cour se referme : les pierres tombent du bord vers le centre.
function artTipStones(g,A) {
	const s=artGrid(g,A,26,69,12)
	s.floor(7,6,false)
	for (let c=0; c < 7; c++) { s.stone(c,0); s.stone(c,5) }
	for (let r=1; r < 5; r++) { s.stone(0,r); s.stone(6,r) }
	s.stone(1,1)
	s.stone(2,1)
	s.hero(0,3.5,3.5,1.2,{ dir: 0 })
	s.hero(2,4.5,2.5,1.2,{ dir: 1 })
}

// Fond d'icône de réglage : un disque de pavé, pour que l'icône garde sa forme sur toute tuile.
function artDisc(g,tone) {
	artDot(g,50,50,44,3,tone || 'pave')
}

// Sol spécial (valeurs de « Sols », 38b ; item:<sol> à la première rencontre, L3-49) dans un carré S centré en
// (x, y) : les tuiles mêmes de la cour, en grand.
function artSol(g,A,id,x,y,S) {
	const k=S / 100
	const X=(v)=>x + (v - 50) * k
	const Y=(v)=>y + (v - 50) * k
	if (id === 'glace') {
		g.rect(X(8),Y(8),84 * k,84 * k,DRW_ICE_DARK,14 * k)
		g.rect(X(12),Y(12),76 * k,76 * k,'ice',12 * k)
		g.line(X(26),Y(66),X(46),Y(30),DRW_WHITE,6 * k)
		g.line(X(48),Y(74),X(62),Y(48),DRW_WHITE,4 * k)
	} else if (id === 'passages') {
		drwPortal(g,A,x,y,104 * k,'portal')
	} else if (id === 'barres') {
		g.frame(X(16),Y(16),68 * k,68 * k,'iron',13 * k,6 * k)
		for (let q=0; q < 4; q++) g.circle(X(16 + (q % 2) * 68),Y(16 + mFloor(q / 2) * 68),9 * k,DRW_IRON_DARK)
	} else if (id === 'dalles') {
		g.rect(X(10),Y(40),80 * k,52 * k,DRW_TRAP_DARK,10 * k)
		g.rect(X(14),Y(44),72 * k,44 * k,'trap',8 * k)
		g.ellipse(X(50),Y(66),20 * k,10 * k,DRW_TRAP_HOLE)
		artBomb(g,X(50),Y(26),15 * k)
	} else if (id === 'tapis') {
		g.rect(X(6),Y(26),88 * k,48 * k,DRW_BELT,10 * k)
		for (let q=0; q < 3; q++) g.poly(DRW_CHEVRON.map((p)=>[X(26 + q * 24 + p[0] * 60),Y(50 + p[1] * 60)]),'iron')
	} else if (id === 'surprise') {
		// Un paquet ficelé, fermé, au contenu caché (Q2-11 : plus de point d'interrogation écrit).
		g.rect(X(18),Y(36),64 * k,52 * k,drwEdge('portal'),8 * k)
		g.rect(X(21),Y(39),58 * k,46 * k,'portal',6 * k)
		g.rect(X(14),Y(26),72 * k,16 * k,drwEdge('portal'),6 * k)
		g.rect(X(17),Y(29),66 * k,10 * k,'portal',4 * k)
		g.rect(X(45),Y(26),10 * k,62 * k,'band')
		g.ellipse(X(39),Y(22),10 * k,6 * k,'band')
		g.ellipse(X(61),Y(22),10 * k,6 * k,'band')
	}
}

// Quatre sols en damier, de (lo, lo) à (hi, hi), dans l'ordre de lecture.
function artSols(g,A,ids,lo,hi,S) {
	for (let q=0; q < 4; q++) artSol(g,A,ids[q],q % 2 ? hi : lo,q < 2 ? lo : hi,S)
}

// Pas (idée 40) : n empreintes (2 à 4) qui avancent en zigzag, de bas en haut.
function artSteps(g,n) {
	for (let k=0; k < n; k++) {
		const y=84 - k * (68 / (n - 1))
		const x=40 + (k % 2) * 20
		g.ellipse(x,y,8,11,drwEdge('band'))
		g.ellipse(x,y,6.5,9.5,'band')
		g.circle(x,y - 13,3.2,'band')
	}
}

// Médaille de manche gagnée (Q2-8) : disque d'or sur ruban, jamais une couronne (Q5 : elle est au meneur).
function artMedal(g,x,y,R) {
	for (let s=-1; s <= 1; s+=2) {
		g.poly([[x + s * R * 0.6,y - R * 2.1],[x + s * R * 0.1,y - R * 0.6],[x + s * R * 0.9,y - R * 0.8]],'fire')
	}
	artDot(g,x,y,R,1.5,'band')
	drwStar(g,x,y,R * 0.55,0,'fire2')
}

// Étincelle de Feu nourri (idée 15, Q5) : l'étoile du feu, rien à ramasser.
function artSpark(g,x,y,R) {
	drwStar(g,x,y,R,0.15,'fire')
	drwStar(g,x,y,R * 0.55,0.65,'fire2')
}

// Pierre qui tombe (Fin de manche) à la colonne x, jusqu'à y.
function artFallingStone(g,x,y,cs) {
	g.alpha(0.4)
	g.line(x + cs / 2,y - cs * 0.9,x + cs / 2,y - cs * 0.2,'stone',cs * 0.18)
	g.alpha(1)
	drwStoneBlock(g,x,y,cs)
}

// Icône d'une option (opt:<clé>), 100 × 100, que les valeurs « sans » reprennent barrée.
function artOptIcon(g,A,id) {
	if (id === 'caisses') {
		for (const p of [[8,46],[50,46],[29,6]]) drwCrate(g,p[0],p[1],42,THEME_CRATE.bois)
	} else if (id === 'vies') {
		artHeart(g,50,52,40,6)
	} else if (id === 'chrono') {
		artDisc(g)
		drwPicto(g,'fuse',50,50,40,'band')
	} else if (id === 'traverse') {
		drwCrate(g,25,25,50,THEME_CRATE.bois)
		artBlast(g,50,50,26,[1.7,1.7,0,0])
	} else if (id === 'objets') {
		for (const o of [['portee',30,32],['moins-petard',72,36],['decret',50,72]]) drwItem(g,o[0],null,o[1],o[2],20,0)
	} else if (id === 'sols') {
		// Quatre sols : le réglage en coche plusieurs.
		artSols(g,A,['glace','barres','tapis','dalles'],28,72,46)
	} else if (id === 'pas') {
		artDisc(g)
		artSteps(g,3)
	} else if (id === 'manches') {
		for (let k=0; k < 3; k++) artMedal(g,22 + k * 28,62,11)
	} else if (id === 'regle') {
		artDisc(g)
		artBomb(g,30,62,13)
		artSpark(g,70,64,14)
		drwBannerShape(g,A,46,46,34,'fire',0)
	} else if (id === 'depart') {
		artDisc(g)
		artBomb(g,50,56,22)
	} else if (id === 'fin') {
		artFloor(g,14,14,3,3,24,false)
		artFallingStone(g,14,62,24)
		artFallingStone(g,62,38,24)
	} else if (id === 'defis') {
		// Défi d'honneur (A14) : deux pétards face à face, l'étincelle entre.
		artDisc(g)
		artBomb(g,28,58,15)
		artBomb(g,72,58,15)
		artSpark(g,50,36,12)
	} else if (id === 'revenants') {
		artHero(g,A,1,50,50,70,{ ghost: true })
	} else if (id === 'difficulte') {
		artMonster(g,50,56,30)
	} else if (id === 'theme') {
		drwCrate(g,12,12,76,THEME_CRATE.bois)
	}
}

// Icône d'une valeur (opt:<clé>=<valeur>) ; false : l'appelant dessine celle de l'option.
function artOptValue(g,A,id,value) {
	if (value === 'false') return artOptOff(g,A,id)
	if (value === 'true') { artOptIcon(g,A,id); return true }
	if (id === 'theme' && THEME_CRATE[value]) { drwCrate(g,12,12,76,THEME_CRATE[value]); return true }
	if (id === 'sols') { artSol(g,A,value,50,50,100); return true }
	if (id === 'pas') { artDisc(g); artSteps(g,mMax(2,mMin(4,Number(value)))); return true }
	if (id === 'regle') return artRuleValue(g,A,value)
	// Poussée pour tous (2026-12-14) : le pétard file, traînée de points, sous le pictogramme de la poussée.
	if (id === 'depart' && value === 'poussee') {
		artDisc(g)
		g.alpha(0.5)
		for (let k=0; k < 3; k++) artDot(g,22 + k * 11,60,4 - k * 0.6,0,'band')
		g.alpha(1)
		artBomb(g,66,58,15)
		drwPicto(g,'push',50,30,26,'band')
		return true
	}
	if (id === 'depart') {
		artDisc(g)
		for (let k=0; k < 3; k++) artBomb(g,26 + k * 24,46,11)
		drwPicto(g,'range',50,76,30,'band')
		return true
	}
	if (id === 'fin') {
		// Tôt, normale, tard : la pierre tombe plus ou moins loin sur la ligne du temps.
		const at=value === 'tot' ? 0.25 : value === 'tard' ? 0.8 : 0.52
		g.rect(10,66,80,10,'pave2',5)
		g.rect(10,66,80 * at,10,'fire',5)
		artFallingStone(g,10 + 80 * at - 13,34,26)
		return true
	}
	if (id === 'revenants') return artGhostValue(g,A,value)
	if (id === 'difficulte') {
		// Promenade à Enfer : un monstre de plus à chaque cran, les flammes pour Enfer.
		const n=mMax(0,DIFFS.indexOf(value)) + 1
		if (value === 'enfer') artBlast(g,50,60,22,[2,2,1,1.5])
		for (let k=0; k < n; k++) artMonster(g,50 + (k - (n - 1) / 2) * 22,60 - (k % 2) * 16,13)
		return true
	}
	return artOptCount(g,A,id,value)
}

// Valeurs comptées (vies, caisses) et objets : icônes du lot 1.
function artOptCount(g,A,id,value) {
	if (id === 'vies') {
		const n=mMax(1,mMin(5,Number(value)))
		// Un cœur de demi-largeur k occupe 2k : trois au plus par rangée tiennent dans 100 px.
		const k=n === 1 ? 40 : n === 2 ? 22 : 14.5
		for (let i=0; i < n; i++) {
			const row=mFloor(i / 3)
			const per=mMin(3,n - row * 3)
			artHeart(g,50 + (i % 3 - (per - 1) / 2) * k * 2,n <= 3 ? 52 : 34 + row * 36,k,3)
		}
		return true
	}
	if (id === 'caisses') {
		const n=mMax(0,mMin(5,Number(value)))
		artFloor(g,5,5,3,3,30,false)
		artCrates(g,5,5,30,[[1,1],[0,0],[2,2],[2,0],[0,2]].slice(0,n))
		if (n === 0) artSlash(g)
		return true
	}
	if (id === 'objets') {
		// Équilibrés : trois piles égales ; Classiques : le hasard du tirage d'origine.
		const piles=value === 'classiques' ? [1,3,2] : [2,2,2]
		for (let c=0; c < 3; c++) {
			for (let k=0; k < piles[c]; k++) drwItem(g,value === 'classiques' && (c + k) % 2 ? 'moins-portee' : 'portee',null,20 + c * 30,82 - k * 28,13,0)
		}
		return true
	}
	return false
}

// Règle de manche (idée 14) : dernier debout, Feu nourri, La Bannière, ou les trois tirées au sort.
function artRuleValue(g,A,value) {
	artDisc(g)
	if (value === 'feu') {
		artSpark(g,50,46,26)
		for (let k=0; k < 4; k++) g.circle(26 + k * 16,82,4.5,k < 3 ? 'fire' : 'pave2')
	} else if (value === 'banniere') {
		drwBannerShape(g,A,44,84,66,'fire',0)
	} else if (value === REGLE_DRAW) {
		// Les trois règles en éventail : aucune n'est favorite.
		artBomb(g,26,60,12)
		drwBannerShape(g,A,46,70,40,'fire',0)
		artSpark(g,76,58,13)
	} else {
		artBlast(g,50,52,15,[2,2,2,2])
		artHero(g,A,0,50,50,40)
	}
	return true
}

// Revenants (idée 40, Q2-10) : Vifs au double chevron, Lents voilé, Sans barré.
function artGhostValue(g,A,value) {
	if (value === REVENANTS_NONE) return artOptOff(g,A,'revenants')
	artHero(g,A,1,value === 'normal' ? 50 : 40,50,64,{ ghost: true })
	if (value === 'vifs') drwPicto(g,'speed',80,70,24,'band')
	if (value === 'lents') {
		g.alpha(0.45)
		drwPicto(g,'speed',80,70,24,'stone')
		g.alpha(1)
		g.line(66,84,94,56,'bad',5)
	}
	return true
}

// Préréglages (SDK v1.10, L3-37) : ce que changent Classique, Débutants, Chaos, Duel sec.
function artPreset(g,A,id) {
	if (id === 'debutants') {
		artDisc(g,'good')
		for (let k=0; k < 3; k++) artHeart(g,26 + k * 24,34,10,3)
		artHero(g,A,0,50,66,46)
	} else if (id === 'chaos') {
		artSols(g,A,['glace','passages','tapis','surprise'],30,72,50)
	} else if (id === 'duel') {
		artCourPlan(g,A,'joute',50,50,92,72)
		artHero(g,A,0,22,34,30,{ dir: 0 })
		artHero(g,A,1,78,70,30,{ dir: 1 })
	} else {
		artCourPlan(g,A,COUR_CLASSIC,50,50,92,76)
		artBomb(g,50,50,10)
	}
}

// Objets (item:<id>) : le jeton de drwItem s'il le connaît, sinon ceux du lot 2 et les sols de L3-49.
function artItem(g,A,id) {
	if (drwItemInfo(id)) return drwItem(g,id,null,50,50,36,0)
	if (SOL_TERRAIN[id]) return artSol(g,A,id,50,50,92)
	if (id === 'meche-folle') {
		// Mèche folle (idée 51) : malus à dents, pétard à la mèche en zigzag.
		g.poly(drwTeeth(50,50,37.4,5.4),'bad')
		g.poly([[50,19],[81,50],[50,81],[19,50]],DRW_MALUS)
		artBomb(g,46,56,13)
		g.line(54,40,62,32,'fire2',3)
		g.line(62,32,58,26,'fire2',3)
		g.line(58,26,68,18,'fire2',3)
		drwStar(g,68,18,7,0.2,'fire')
	} else if (id === 'banniere') {
		drwBannerShape(g,A,40,90,80,'fire',0)
	} else if (id === 'joyau') {
		// Joyau (idée 52) : une gemme taillée.
		g.poly([[50,14],[82,40],[50,88],[18,40]],drwEdge('portal'))
		g.poly([[50,19],[77,40],[50,82],[23,40]],'portal')
		g.poly([[50,19],[64,40],[50,82],[36,40]],DRW_WHITE)
		g.alpha(0.6)
		g.poly([[36,40],[64,40],[50,82]],'portal')
		g.alpha(1)
	} else if (id === 'coffre') {
		// Coffre scellé (idée 52) : bois cerclé de fer, sceau d'or.
		artPad(g,14,40,72,46,'crate',8,3)
		artPad(g,14,22,72,24,'crate2',10,3)
		g.rect(14,42,72,6,'iron')
		artDot(g,50,56,7,2,'band')
	}
}

// Astuce 3, pousser en avançant (Q2-15 ; NOTE 2026-12, demande du propriétaire : plus de bouton pour pousser ni
// arrêter) : on marche contre le pétard, il file jusqu'au premier obstacle, ici l'autre.
function artTipPush(g,A) {
	const s=artGrid(g,A,30,25,45)
	s.floor(9,3,false)
	for (let c=0; c < 9; c++) { s.pillar(c,0); s.pillar(c,2) }
	// Traits de marche : c'est le pas qui pousse.
	for (let k=0; k < 3; k++) g.rect(s.x(0.7) - 4,s.y(1.5) - 8 + k * 7,9 - k * 2,2.5,'ink',1)
	s.hero(0,1.5,1.5,1.15,{ dir: 0 })
	drwPicto(g,'push',s.x(1.5),s.y(0.5) - 6,16,'band')
	g.alpha(0.5)
	for (let k=0; k < 4; k++) g.circle(s.x(2.5 + k),s.y(1.5),3.2,'band')
	g.alpha(1)
	s.bomb(6.5,1.5,0.34)
	s.hero(1,7.5,1.5,1.15,{ dir: 1 })
}

// Astuce 4, la chaîne : un pétard en fait partir deux, les caisses sautent ensemble.
function artTipChain(g,A) {
	const s=artGrid(g,A,30,25,30)
	s.floor(9,4,true)
	s.crates([[0,0],[8,3],[8,0]])
	s.blast(1.5,2.5,[3,1,1,2])
	s.blast(4.5,2.5,[0,0,1,2])
	s.bomb(7.5,2.5,0.34)
	for (let k=0; k < 2; k++) drwStar(g,s.x(3 + k * 3),s.y(1.6),7,0.3 * k,'fire2')
	s.hero(0,7.5,0.5,1.15)
}

// Astuce 5, le piège : l'autre au fond d'une impasse, un pétard en bouche la sortie.
function artTipTrap(g,A) {
	const s=artGrid(g,A,30,55,30)
	s.floor(7,4,false)
	for (let c=0; c < 7; c++) { s.pillar(c,0); s.pillar(c,3) }
	s.pillar(6,1)
	s.pillar(6,2)
	s.crates([[3,2],[4,2],[5,2]])
	s.hero(1,5.5,1.5,1.15,{ dir: 1 })
	s.bomb(3.5,1.5,0.34)
	g.alpha(0.4)
	g.rect(s.x(3),s.y(1) + s.cs * 0.3,s.cs * 3,s.cs * 0.4,'fire')
	g.alpha(1)
	s.hero(0,0.5,2.5,1.15,{ dir: 1,walk: 1 })
}

// ===== Tuiles des cours (lot 1, idée 6) =====
// NOTE 2026-12 : le plan est tiré du texte même que lit le terrain (COURS) : la tuile ne peut pas mentir. Axes et
// départs colorés disent pourquoi la cour est juste, le badge à quels effectifs. Classique en 11 × 9, sa taille la
// plus jouée ; Petite et Grande (38a) en CLASSIC_SMALL et CLASSIC_BIG_ARCADE. NOTE 2026-12 (lot 2, Q2-11) : badge
// sans chiffres, un groupe de pastilles par effectif juste (2, 4, 8 joueurs).
const ART_PLAN_W=92
const ART_PLAN_H=70

// Effectifs justes : ceux de la carte, de la petite ou de la grande (COUR_CLASSICS), ou du jeu (players.fair).
function artCourFair(id) {
	return COURS[id] ? COURS[id].fair : COUR_CLASSICS[id] || [2,4,8]
}

// Plan d'une cour centré en (cx, cy) dans w × h : pavés, piliers et glace, axes de symétrie, départs.
function artCourPlan(g,A,id,cx,cy,w,h) {
	const m=drwCourPlan(id)
	const rows=m.length
	const cols=m[0].length
	const cs=mMin(w / cols,h / rows)
	const x0=cx - cols * cs / 2
	const y0=cy - rows * cs / 2
	const fair=artCourFair(id)
	g.rect(x0 - 2.5,y0 - 2.5,cols * cs + 5,rows * cs + 5,'stone',4)
	for (let r=0; r < rows; r++) {
		for (let c=0; c < cols; c++) {
			const ch=m[r].charAt(c)
			g.rect(x0 + c * cs,y0 + r * cs,cs + 0.3,cs + 0.3,(c + r) % 2 ? 'pave2' : 'pave')
			if (ch === '#' || ch === '*') drwPillar(g,x0 + c * cs,y0 + r * cs,cs,ch === '*')
		}
	}
	// Axes : les deux miroirs dès 4, les diagonales à 8 ; un duel seul n'a que le demi-tour, un point au centre.
	g.alpha(0.55)
	if (fair.includes(4)) {
		g.line(cx,y0 - 1,cx,y0 + rows * cs + 1,'band',1.4)
		g.line(x0 - 1,cy,x0 + cols * cs + 1,cy,'band',1.4)
	}
	if (fair.includes(8)) {
		g.line(x0,y0,x0 + cols * cs,y0 + rows * cs,'band',1)
		g.line(x0 + cols * cs,y0,x0,y0 + rows * cs,'band',1)
	}
	g.alpha(1)
	if (!fair.includes(4)) g.circle(cx,cy,2.4,'band')
	// Départs du plus grand effectif juste, par place : coins opposés, les deux autres, puis les milieux.
	const big=fair[fair.length - 1]
	const mc=mFloor(cols / 2)
	const mr=mFloor(rows / 2)
	const spots=[[0,0],[cols - 1,rows - 1],[cols - 1,0],[0,rows - 1],[mc,0],[mc,rows - 1],[0,mr],[cols - 1,mr]]
	for (let k=0; k < big && k < spots.length; k++) {
		g.circle(x0 + (spots[k][0] + 0.5) * cs,y0 + (spots[k][1] + 0.5) * cs,cs * 0.36,artTint(A,k))
	}
}

// Badge sous le plan : un groupe de pastilles par effectif juste (2, puis 2 × 2, puis 4 × 2).
function artCourBadge(g,A,fair) {
	const groups=fair.map((n)=>n <= 2 ? [n,1] : [n / 2,2])
	const gap=6
	let w=(groups.length - 1) * 7
	for (let k=0; k < groups.length; k++) w+=groups[k][0] * gap
	g.rect(50 - w / 2 - 6,80,w + 12,18,'shadow',9)
	let x=50 - w / 2
	for (let k=0; k < groups.length; k++) {
		const cols=groups[k][0]
		const rows=groups[k][1]
		for (let q=0; q < cols * rows; q++) {
			g.circle(x + (q % cols + 0.5) * gap,89 + (rows === 1 ? 0 : (mFloor(q / cols) - 0.5) * gap),2.3,artTint(A,q))
		}
		x+=cols * gap + 7
	}
}

// Valeur du réglage « Cour ». Tournée : trois plans en éventail, sans couronne (Q5 : elle est au meneur).
function artCourValue(g,A,value) {
	if (value === COUR_TURN) {
		const fan=['bastions','cloitre',COUR_CLASSIC]
		for (let k=0; k < fan.length; k++) artCourPlan(g,A,fan[k],34 + k * 16,32 + k * 9,56,44)
	} else {
		artCourPlan(g,A,COURS[value] || COUR_CLASSICS[value] ? value : COUR_CLASSIC,50,40,ART_PLAN_W,ART_PLAN_H)
	}
	artCourBadge(g,A,artCourFair(value))
}

// Émotes (SDK v1.12, L3-57) : un pétard qui rit, applaudit, s'étonne ou défie, le même pour tous (la bulle de l'hôte
// a la couleur du joueur). NOTE 2026-12 : sans texte ni signe écrit (Y3) ; liseré clair pour que le corps sombre se
// lise sur toute bulle ; la mèche grandit avec l'émotion.
function artEmoteBody(g,spark) {
	g.circle(46,58,34,'fire2')
	g.circle(46,58,31,'bomb')
	g.circle(27,41,4,DRW_BOMB_HI)
	g.rect(60,22,13,10,'band',3)
	g.line(68,24,76,14,'fire2',3)
	drwStar(g,78,12,spark,0.4,'fire')
	drwStar(g,78,12,spark * 0.5,0,'fire2')
}

function artEmote(g,id) {
	artEmoteBody(g,id === 3 ? 11 : id === 2 ? 10 : 7)
	if (id === 1) {
		// Bravo : des étoiles dans les yeux, grand sourire, confettis.
		for (let k=-1; k <= 1; k+=2) drwStar(g,46 + k * 12,54,9,0,'band')
		g.arc(46,64,12,0.15 * Math.PI,0.85 * Math.PI,DRW_WHITE,4)
		const bits=[[10,22,'good'],[24,10,'portal'],[8,46,'ice'],[88,40,'trap'],[90,64,'band']]
		for (const b of bits) g.rect(b[0] - 3,b[1] - 3,6,6,b[2],1.5)
	} else if (id === 2) {
		// Surprise : yeux ronds, sourcils levés, bouche en rond.
		for (let k=-1; k <= 1; k+=2) {
			g.circle(46 + k * 12,54,8,DRW_WHITE)
			g.circle(46 + k * 12,55,3.5,'night')
			g.arc(46 + k * 12,50,12,1.2 * Math.PI,1.8 * Math.PI,'fire2',3)
		}
		g.ellipse(46,74,6,8,'bad')
		g.ellipse(46,75,3.5,5,'shadow')
		// Traits d'étonnement autour de la tête, hors de la mèche.
		for (const f of [1.08,1.28,1.48,1.92]) {
			const t=f * Math.PI
			g.line(46 + Math.cos(t) * 38,58 + Math.sin(t) * 38,46 + Math.cos(t) * 45,58 + Math.sin(t) * 45,'fire2',3)
		}
	} else if (id === 3) {
		// Défi : sourcils en pointe, regard plissé, sourire en coin, mèche en feu.
		for (let k=-1; k <= 1; k+=2) {
			g.pie(46 + k * 12,54,7,0,Math.PI,DRW_WHITE)
			g.circle(46 + k * 10,57,3,'night')
			g.line(46 + k * 21,41,46 + k * 6,48,'band',4.5)
		}
		g.path([[34,72],[46,74],[58,67]],DRW_WHITE,4)
	} else {
		// Rire (0 ou inconnue) : yeux plissés, bouche grande ouverte, larmes de joie.
		for (let k=-1; k <= 1; k+=2) {
			g.arc(46 + k * 12,56,6,Math.PI,2 * Math.PI,DRW_WHITE,3.5)
			g.ellipse(46 + k * 33,58,3.5,5,'ice')
		}
		g.pie(46,63,14,0,Math.PI,'bad')
		g.rect(33,63,26,4,DRW_WHITE,1.5)
	}
}

const ART_MODES={ arcade: artModeArcade,aventure: artModeAventure,puits: artModePuits }
// Astuce 0 (ou inconnue) : les objets. Q2-15 : 3 à 5, techniques à découvrir, sans texte (l'hôte les fait tourner).
const ART_TIPS={ 1: artTipGhost,2: artTipStones,3: artTipPush,4: artTipChain,5: artTipTrap }

// Aiguillage de art.draw : la clé dit l'image, a le repère et les couleurs des places (themePlayers du noyau).
function artDraw(g,key,a) {
	const A=artCtx(a)
	if (key === 'cover') return artCover(g,A)
	if (a.kind === 'mode') return (ART_MODES[a.id] || artModePlateau)(g,A)
	if (a.kind === 'tip') return (ART_TIPS[a.id] || artTipObjects)(g,A)
	// Avatar : le perso entier, ombre comprise, dans 100 × 100 (cs = 78 : 45 de demi-largeur au plus, de - 50 à + 41).
	if (a.kind === 'avatar') return artHero(g,A,Number(a.id),50,54,78,{},a.color)
	if (a.kind === 'item') return artItem(g,A,a.id)
	if (a.kind === 'preset') return artPreset(g,A,a.id)
	if (a.kind === 'emote') return artEmote(g,Number(a.id))
	if (a.kind !== 'opt') return
	// Idée 6 : « Cour » montre son plan ; sans valeur, le Cloître sans badge.
	if (a.id === 'cour') {
		if (a.value === null || a.value === undefined) return artCourPlan(g,A,'cloitre',50,50,ART_PLAN_W,ART_PLAN_W)
		return artCourValue(g,A,a.value)
	}
	if (a.value === null || !artOptValue(g,A,a.id,a.value)) artOptIcon(g,A,a.id)
}

// ===== Contrat et aiguillage (socle) =====
// init construit tout l'état de DESIGN §11.1 ; les autres crochets mènent aux modules selon s.v (le mode du salon).

function gameVariant(a) {
	return ['arcade','aventure','puits'].indexOf(a.variant) >= 0 ? a.variant : 'plateau'
}

// Fiche de recherche d'un robot (70-ia), une par joueur.
function gameAiSlot() {
	return { plan: [],i: 0,sims: 0,best: -1,think: 0,wait: 0,prev: null }
}

function gameInit(a) {
	const v=gameVariant(a)
	const n=a.players.length
	const coop=v === 'aventure' || v === 'puits'
	const fill=(x)=>new Array(n).fill(x)
	const s={
		v: v,phase: coop ? PH_PLAY : PH_STAKES,timer: 0,
		cols: 0,rows: 0,grid: [],floor: [],items: [],portals: [],exit: -1,spawns: [],
		bombs: [],nextBomb: 0,flames: [],fx: [],pl: [],wave: 0,chain: null,
		n: 0,deadline: 0,lastCrate: false,spiral: 0,crates0: 0,
		terrain: null,surprise: '',theme: THEMES.includes(a.opt.theme) ? a.opt.theme : THEMES[0],
		order: [],ranked: false,rank: [],
		meta: { stake: 0,part: [],pot: 0,gold: fill(0),grade: fill(1),xp: fill(0),dGold: fill(0),
			dXp: fill(0),dGrade: fill(0),settled: false },
		ai: a.players.map(gameAiSlot),
		adv: { stage: 0,mons: [],boss: null,coins: 0,exitOpen: false,won: false },
		ann: [],annWait: 0,
		// Limiteur de sons (rulSfx) : il court sur toute la partie, manches et niveaux compris.
		sfxLog: [],sfxBoom: -2 * SFX_WINDOW_STEPS,
		// Places (A3) : s.seat[id] indexe s.spawns ; s.seatOff, cran de terSeats tourné par l'Arcade ; s.loot, butin de la
		// cour en miroir (A4). NOTE 2026-11 : le salon ne choisit plus la place (B3) ; Aventure et Puits gardent les
		// départs numérotés des cartes, le Plateau tire un cran de terSeats.
		seat: a.players.map((w,id)=>id),seatOff: 0,loot: [],
		// Ralenti du coup de grâce (A8) ; chutes de dalle-canon (A12), série et son des techniques (A10), remis à zéro à
		// chaque manche (rulStartRound).
		slowTick: 0,drops: [],techRun: fill(0),techSnd: -1,
		// Lot 1 : piliers du départ (idée 12, jeuChute).
		chute: coop ? 0 : JEU_CHUTE_STEPS,
		// Lot 2 : sons de place (jeuSound), « où suis-je ? » (jeuWhere) ; s.vote est tenu par 50-aventure.js.
		sndBomb: 0,sndSpiral: 0,where: fill(0),whereB: fill(-1),vote: null,
	}
	// A19 : terBuild peut céder un tapis tiré sans place à un autre terrain ; l'annonce relit donc s.surprise après lui.
	terPickTerrain(s,a)
	terBuild(s,a)
	// Idée 59a : le cran évite de rendre à chacun sa place d'avant (metRotateCran, un seul a.randInt).
	if (v === 'plateau') s.seat=terSeats(s,n,metRotateCran(s,a,n,(c)=>terSeats(s,n,c)))
	rulStartRound(s,a)
	if (s.surprise !== '' && s.terrain[s.surprise]) metQueue(s,SURPRISE_NAMES[s.surprise],rulFxColor('band'))
	// Une fois par partie : la symétrie des caisses et du butin se dit, elle ne se devine pas (A4).
	if (!coop && s.crates0 > 0) metQueue(s,'COUR EN MIROIR',rulFxColor('band'))
	metInit(s,a)
	if (v === 'arcade') arcInit(s,a)
	// Le SDK n'appelle pas stage en survie : le Puits charge son premier étage ici, puis enchaîne seul (A15).
	if (v === 'puits') pitInit(s,a)
	return s
}

// Coup de grâce (A8) : s.arc.slow en Arcade, s.plaSlow au Plateau, { t pas restants, c, r } ; en cours si t > 0.
function gameSlow(s) {
	return s.v === 'arcade' ? s.arc && s.arc.slow : s.v === 'plateau' ? s.plaSlow : null
}

function gameSlowing(s) {
	const sl=gameSlow(s)
	return !!sl && sl.t > 0
}

// ===== Vagues du départ (lot 1, idée 12) =====
// NOTE 2026-12 (Q1-12, 2.11.0) : l'arrêt sur image du jeu (jeuGel, appuis rejoués par une copie de a) a laissé place à
// a.hitstop et a.frozen du SDK (20-regles, rulShock) ; la copie lisait a.replaying dans update (faute E16).

// Vrai tant que les piliers tombent (idée 12) : première manche du Plateau et de l'Arcade, JEU_CHUTE_STEPS pas au plus,
// manche figée. Un appui A ou B d'un joueur la passe, pas d'un robot, qui appuie sans regarder. Au Plateau, le chrono
// a couru pendant les vagues : le premier joueur reprend un tour entier, comme après les ENJEUX.
const JEU_CHUTE_STEPS=FPS
function jeuChute(s,a) {
	if (!(s.chute > 0) || (s.arc && s.arc.pick)) return false
	// NOTE 2026-12 : B n'existe qu'au Plateau ; ailleurs (controls 'dpad+a') le lire est la faute C2 du validateur.
	const hasB=s.v === 'plateau'
	const skip=a.players.some((w)=>w && !w.bot && (a.pressed(w,'a') || (hasB && a.pressed(w,'b'))))
	s.chute=skip ? 0 : s.chute - 1
	if (s.chute <= 0 && hasB && a.turn && a.turn.player && !a.turn.resolving) a.keepTurn(0)
	return true
}

function gameUpdate(s,a) {
	// Écran figé par le SDK (dernière élimination d'une manche) : seules les annonces sortent. Un gel ciblé ne fige que
	// ses joueurs, que les modules laissent sur place (a.frozen(p)).
	if (a.frozen()) { metFlush(s,a); return }
	jeuWhere(s,a)
	gameAdvance(s,a)
	jeuSound(s,a)
}

// Un pas : effets, annonces, phases de la méta (enjeux, bilan : le jeu y fige son action, pas le SDK, §7.2), puis le
// module du mode, robots compris. NOTE 2026-11 (A8) : au coup de grâce, flammes, suie et étincelles n'avancent qu'un
// pas sur SLOW_RATE ; le compteur vit dans l'état, le miroir rejoue donc le même ralenti.
const JEU_UPDATE={ plateau: plaUpdate,arcade: arcUpdate,aventure: advUpdate,puits: pitUpdate }
function gameAdvance(s,a) {
	s.slowTick=gameSlowing(s) ? (s.slowTick || 0) + 1 : 0
	if (s.slowTick % SLOW_RATE === 0) rulTick(s,a)
	metFlush(s,a)
	metUpdate(s,a)
	if (s.phase === PH_STAKES || s.phase === PH_BILAN || s.phase === PH_OVER) return
	if (jeuChute(s,a)) return
	aiThink(s,a)
	JEU_UPDATE[s.v](s,a)
}

// Le SDK appelle stage à chaque niveau d'Aventure, round avant chaque manche d'Arcade (match), les premiers compris.
function gameStage(s,a) { if (s.v === 'aventure') advStage(s,a) }
function gameRound(s,a) { if (s.v === 'arcade') arcRound(s,a) }

// Plateau : l'ordre des arguments du SDK (s, p, a) devient celui des modules (s, a, p).
function gameTurnStart(s,p,a) { if (s.v === 'plateau') plaTurnStart(s,a,p) }
function gameTimeout(s,p,a) { if (s.v === 'plateau') plaTimeout(s,a,p) }

// ===== Sons de place et « où suis-je ? » (lot 2 : idées 60a, 46 ; Q2-12) =====
// NOTE 2026-12 : hors des modes, pour qu'un même geste et un même son vaillent dans les quatre ; tout vit dans s (le
// miroir rejoue les mêmes sons), sous le limiteur rulSfx. Vote à la manette (27, 28, 30) : advVoteTick, 50-aventure.
// Note de chaque place à la pose : huit notes de do majeur sur une octave (H6 : step de 0 à 12), rangées pour que
// deux places voisines ne soient jamais à un demi-ton.
const SND_PLACE_STEPS=[0,4,7,12,2,9,5,11]
// La mèche chante sur ses 0,5 dernières secondes (Q2-12), un cri tous les SND_SING_EVERY pas, de plus en plus aigu.
const SND_SING_STEPS=rulSteps(0.5)
const SND_SING_EVERY=mRound(FPS / 8)

function jeuSound(s,a) {
	let near=null
	s.bombs.forEach((b)=>{
		if (b.id >= s.sndBomb && b.owner >= 0) rulSfx(s,a,'note',SND_PLACE_STEPS[b.owner % SND_PLACE_STEPS.length])
		if (b.fuse > 0 && b.fuse <= SND_SING_STEPS && (!near || b.fuse < near.fuse)) near=b
	})
	s.sndBomb=s.nextBomb
	// Beffroi : la première pierre de la manche (rulStartRound remet s.spiral à 0).
	if (s.sndSpiral === 0 && s.spiral > 0) rulSfx(s,a,'cloche')
	s.sndSpiral=s.spiral
	if (near && s.v !== 'plateau' && s.phase === PH_PLAY && near.fuse % SND_SING_EVERY === 0) rulSfx(s,a,'chante',a.clamp(mRound(12 * (1 - near.fuse / SND_SING_STEPS)),0,12))
}

// Idée 46 : deux appuis sur B en JEU_WHERE_GAP pas font pulser son personnage JEU_WHERE_STEPS pas (s.where, dessiné
// par 80-dessin). L'appui reste au mode (finir son tour) : le repère n'ôte rien au geste. NOTE 2026-12 : B n'existe
// plus qu'au Plateau.
const JEU_WHERE_GAP=rulSteps(0.4)
const JEU_WHERE_STEPS=rulSteps(1.5)

function jeuWhere(s,a) {
	if (s.v !== 'plateau') return
	a.players.forEach((w,id)=>{
		if (s.where[id] > 0) s.where[id]-=1
		if (!w || w.bot || !a.pressed(w,'b')) return
		if (s.whereB[id] >= 0 && a.frame - s.whereB[id] <= JEU_WHERE_GAP) { s.where[id]=JEU_WHERE_STEPS; s.whereB[id]=-1 } else s.whereB[id]=a.frame
	})
}

Arcadian.game({
	title: 'Boom Royal',
	tagline: 'Fais sauter la cour du palais et reste le dernier debout',
	// Décision du propriétaire (2026-11-28) : huit places ; à 3, 5, 6 ou 7, le salon ajoute des robots jusqu'à 4 ou 8.
	players: { min: 2, max: 8, fair: [2, 4, 8] },
	controls: 'dpad+ab',
	duration: 1800,
	genre: ['arene', 'strategie', 'plateau'],
	tags: ['petards', 'grille', 'palais', 'tour-par-tour', 'coop'],
	render: 'flat',
	// Direction artistique propre (DESIGN §9) ; caisse et lattes suivent l'option « Décor » (THEME_CRATE).
	// NOTE 2026-12 (décision 7) : band, fire, fire2 et portal perdent 10 % de leurs 100 % de saturation (band sur
	// night : 11,1:1) ; bad non, désaturé il rejoignait jrouge. À reporter dans FX_HEX (00-tete) et DRW_HEX (80-dessin).
	palette: {
		night: '#151a33', pave: '#262d55', pave2: '#2d3563', column: '#4e5a9c', capital: '#7484d6', shadow: '#0b0e1f',
		crate: '#c98a4b', crate2: '#8d6134', bomb: '#2a1838', band: '#f6cb53', fire: '#f57d39', fire2: '#fae4a8',
		stone: '#8a8fa8', ice: '#a9def5', portal: '#b692f9', iron: '#9aa7b8', trap: '#e2584f', good: '#4fd27a',
		bad: '#ff4d5e', ink: '#f4f1ff',
		// Couleurs des places (theme.players), dans l'ordre des teintes du néon d'Arcadian qu'elles remplacent. NOTE
		// 2026-12 (Q1-1, Q5 étendue) : refaites, jvert et jjaune se confondant en protanopie (ΔE 3,4) ; ΔE2000 de 11 au
		// moins entre deux places, à l'œil normal et sous les trois simulations.
		jvert: '#8cc67c', jrose: '#cf6cac', jciel: '#4cbfe2', jjaune: '#f0db60', jorange: '#ed9534', jviolet: '#9880ec',
		jmenthe: '#66f6c8', jrouge: '#e45365',
	},
	// SDK v1.8 (Q5) : salon, étapes, podium, manette et miroir prennent l'habillage du jeu, rien d'Arcadian. Fredoka et
	// Nunito, rondes comme les bouilles. NOTE 2026-11 : muted vaut stone (5,4:1 sur night), faute de texte discret dans
	// la palette ; sur night, ink fait 15:1 et band 11:1 (Q5 : 4,5 et 3).
	theme: {
		font: { title: 'fredoka', text: 'nunito' },
		colors: { bg: 'night', panel: 'pave', ink: 'ink', muted: 'stone', accent: 'band', accent2: 'fire', good: 'good', bad: 'bad' },
		radius: 14,
		border: 2,
		// SDK v1.9 (décision 4) : pas le néon d'Arcadian (saturé, contraire à la séparation du site et de ses jeux). NOTE
		// 2026-12 (Q1-1) : 4,6:1 au moins sur night, 3,6:1 sur pave (la pastille se pose sur les panneaux) ; drwClash
		// compare par distance en RVB.
		players: ['jvert', 'jrose', 'jciel', 'jjaune', 'jorange', 'jviolet', 'jmenthe', 'jrouge'],
		// SDK v1.10 (camps, Q2) : glace contre feu (DRW_SIDE_TONES, 80-dessin) ; 11,8 et 4,7:1 sur night (Q5 : 3) ; aucune
		// n'est une couleur de place.
		sides: ['ice', 'trap'],
	},
	// NOTE 2026-12 (perso, U1) : couleurs de theme.players, même ordre ; persos (shapes) : les huit de drwPerso
	// (jury du 2026-12-15), dans l'ordre de PERSO_HAUT.
	cast: {
		colors: ['Vert', 'Rose', 'Ciel', 'Jaune', 'Orange', 'Violet', 'Menthe', 'Rouge'],
		shapes: [{ id: 'bobine', label: 'Bobine' }, { id: 'cepe', label: 'Cèpe' }, { id: 'boulon', label: 'Boulon' },
			{ id: 'fusee', label: 'Fusée' }, { id: 'crapouille', label: 'Crapouille' }, { id: 'piaf', label: 'Piaf' },
			{ id: 'piquant', label: 'Piquant' }, { id: 'gambette', label: 'Gambette' }],
	},
	// SDK v1.8 (H7) : sons et musiques en fichiers libres CC0 (décision 10, variante A), servis depuis
	// web/assets/audio/boom-royal/ (CREDITS.md : rôle, origine, fabrication, poids). Les dix noms communs changent de
	// timbre, pas de sens (H3). Objets (interface 9) : feu, elan, coeur, malus, sort ; explosions : boom à boom5
	// (RUL_BOOMS) ; chaine, meche, pose au pétard ; mise, cagnotte aux ENJEUX et au BILAN (metUpdate) ; elimine
	// (rulEliminate), grade (metSettle). NOTE 2026-12 : l'hôte joue clic, page et choix (avant-partie), pas a.sfx.
	// NOTE 2026-12 (lot 2, Q2-12, idée 60a) : boom4 et boom5 (même paquet) pour trois à cinq explosions ; qui est qui à
	// l'oreille : chante (step monte sur les 0,5 dernières secondes de b.fuse), note (pose : SND_PLACE_STEPS de la
	// place), cloche (beffroi : pierres, annonce de règle). 32 sons sur 32 (H7) : tout son futur en remplace un.
	sound: {
		files: {
			blip: 'blip.mp3', coin: 'coin.mp3', jump: 'jump.mp3', shoot: 'shoot.mp3', hit: 'hit.mp3', boom: 'boom.mp3',
			power: 'power.mp3', bounce: 'bounce.mp3', lose: 'lose.mp3', win: 'win.mp3', elimine: 'elimine.mp3',
			grade: 'grade.mp3', feu: 'feu.mp3', elan: 'elan.mp3', coeur: 'coeur.mp3', malus: 'malus.mp3', sort: 'sort.mp3',
			boom2: 'boom2.mp3', boom3: 'boom3.mp3', boom4: 'boom4.mp3', boom5: 'boom5.mp3', chaine: 'chaine.mp3', meche: 'meche.mp3', pose: 'pose.mp3',
			mise: 'mise.mp3', cagnotte: 'cagnotte.mp3', clic: 'clic.mp3', page: 'page.mp3', choix: 'choix.mp3',
		},
		// Recettes (§16) : couches finies avant 2 s, volumes bas, sous le limiteur du noyau. La note, un do, monte selon
		// la place (step) ; la cloche mêle partiels inharmoniques et coup de battant.
		recipes: {
			chante: [['noise', 2500, 7000, 0, 0.05, 0.22], ['tone', 'triangle', 880, 1180, 0, 0.07, 0.12]],
			note: [['tone', 'triangle', 523.25, 523.25, 0, 0.2, 0.26], ['tone', 'sine', 1046.5, 1046.5, 0, 0.12, 0.08]],
			cloche: [['tone', 'sine', 392, 392, 0, 1.7, 0.3], ['tone', 'sine', 941, 941, 0, 1.1, 0.12],
				['tone', 'sine', 1568, 1568, 0, 0.7, 0.07], ['noise', 1800, 4200, 0, 0.03, 0.12]],
		},
		// SDK v1.10 (H2, Q1-10) : au-delà de 4 voix d'un nom ou de 8 sons par seconde, le noyau coupe la plus basse. Le
		// danger, le fracas, la récompense, l'interface : dans une chaîne de huit explosions, on entend encore la mèche qui
		// reste. Les autres noms gardent 3.
		prio: {
			meche: 5, chante: 5, cloche: 5,
			boom: 4, boom2: 4, boom3: 4, boom4: 4, boom5: 4, chaine: 4, hit: 4, elimine: 4,
			power: 2, feu: 2, elan: 2, coeur: 2, sort: 2, coin: 2, mise: 2, cagnotte: 2, grade: 2, win: 2,
			blip: 1, clic: 1, page: 1, choix: 1,
		},
		// menu (v1.9) : choix du mode, réglages et mises ; le salon garde l'accueil.
		music: {
			lobby: 'musique-salon.mp3', menu: 'musique-menu.mp3', play: 'musique-partie.mp3', tense: 'musique-tension.mp3',
			podium: 'musique-podium.mp3',
		},
		// Reprises mesurées sur les MP3 (CREDITS.md), 0,3 s de marge de chaque côté : la boucle reste juste même si le
		// navigateur garde le délai de l'encodeur. Le podium a une vraie fin et se joue en entier.
		loops: { lobby: [0.3, 81.04966], menu: [0.3, 64.3], play: [0.3, 56.60771], tense: [0.3, 108.3] },
		credits: [
			{ file: 'musique-salon.mp3', title: "Medieval: King's Feast", author: 'RandomMind',
				source: 'https://opengameart.org/content/medieval-kings-feast', license: 'CC0-1.0' },
			{ file: 'musique-menu.mp3', title: "Children's March Theme", author: 'Cleyton Kauffman',
				source: 'https://opengameart.org/content/childrens-march-theme', license: 'CC0-1.0' },
			{ file: 'musique-partie.mp3', title: 'Medieval: Minstrel Dance', author: 'RandomMind',
				source: 'https://opengameart.org/content/medieval-minstrel-dance', license: 'CC0-1.0' },
			{ file: 'musique-tension.mp3', title: 'Determined Pursuit (epic orchestra loop)', author: 'Emma_MA',
				source: 'https://opengameart.org/content/determined-pursuit-epic-orchestra-loop', license: 'CC0-1.0' },
			{ file: 'musique-podium.mp3', title: 'Medieval: Victory Theme', author: 'RandomMind',
				source: 'https://opengameart.org/content/medieval-victory-theme', license: 'CC0-1.0' },
			{ file: 'feu.mp3', title: '80 CC0 RPG SFX (spell_fire_06)', author: 'rubberduck',
				source: 'https://opengameart.org/content/80-cc0-rpg-sfx', license: 'CC0-1.0' },
			{ file: 'elan.mp3', title: 'Swishes Sound Pack (swish-3, swish-9)', author: 'artisticdude',
				source: 'https://opengameart.org/content/swishes-sound-pack', license: 'CC0-1.0' },
			{ file: 'coeur.mp3', title: 'Music Jingles (jingles_PIZZI02)', author: 'Kenney',
				source: 'https://kenney.nl/assets/music-jingles', license: 'CC0-1.0' },
			{ file: 'malus.mp3', title: 'Music Jingles (jingles_SAX05)', author: 'Kenney',
				source: 'https://kenney.nl/assets/music-jingles', license: 'CC0-1.0' },
			{ file: 'sort.mp3', title: 'Magic Spell SFX (magical_3)', author: 'JaggedStone',
				source: 'https://opengameart.org/content/magic-spell-sfx', license: 'CC0-1.0' },
			{ file: 'boom.mp3', title: '25 CC0 bang / firework SFX (bang_09)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'boom2.mp3', title: '25 CC0 bang / firework SFX (bang_06)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'boom3.mp3', title: '25 CC0 bang / firework SFX (bang_04)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'boom4.mp3', title: '25 CC0 bang / firework SFX (bang_01)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'boom5.mp3', title: '25 CC0 bang / firework SFX (bang_07)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'chaine.mp3', title: '25 CC0 bang / firework SFX (bang_09, 06, 04, 02)', author: 'rubberduck',
				source: 'https://opengameart.org/content/25-cc0-bang-firework-sfx', license: 'CC0-1.0' },
			{ file: 'meche.mp3', title: 'Simple Fuse Sound (fuse_0, d’après beefirecracker de j1987)', author: 'themightyglider, j1987',
				source: 'https://opengameart.org/content/simple-fuse-sound', license: 'CC0-1.0' },
			// Deux sources mêlées : une seule ligne par fichier (H7), l'adresse de la première, l'autre dans CREDITS.md.
			{ file: 'pose.mp3', title: 'Impact Sounds (impactWood_light_002) + Simple Fuse Sound (fuse_0, themightyglider)',
				author: 'Kenney ; themightyglider', source: 'https://kenney.nl/assets/impact-sounds', license: 'CC0-1.0' },
			{ file: 'mise.mp3', title: 'RPG Audio (handleCoins)', author: 'Kenney', source: 'https://kenney.nl/assets/rpg-audio', license: 'CC0-1.0' },
			{ file: 'cagnotte.mp3', title: '80 CC0 RPG SFX (item_coins_04) + Music Jingles (jingles_PIZZI16, Kenney)', author: 'rubberduck ; Kenney',
				source: 'https://opengameart.org/content/80-cc0-rpg-sfx', license: 'CC0-1.0' },
			{ file: 'clic.mp3', title: 'UI Audio (click1)', author: 'Kenney', source: 'https://kenney.nl/assets/ui-audio', license: 'CC0-1.0' },
			{ file: 'page.mp3', title: 'RPG Audio (bookFlip3)', author: 'Kenney', source: 'https://kenney.nl/assets/rpg-audio', license: 'CC0-1.0' },
			{ file: 'choix.mp3', title: 'Interface Sounds (select_003)', author: 'Kenney',
				source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
			{ file: 'blip.mp3', title: 'Interface Sounds (pluck_001)', author: 'Kenney',
				source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
			{ file: 'coin.mp3', title: 'RPG Audio (handleCoins2)', author: 'Kenney', source: 'https://kenney.nl/assets/rpg-audio', license: 'CC0-1.0' },
			{ file: 'jump.mp3', title: 'Interface Sounds (maximize_004)', author: 'Kenney',
				source: 'https://kenney.nl/assets/interface-sounds', license: 'CC0-1.0' },
			{ file: 'shoot.mp3', title: 'Impact Sounds (impactWood_light_002)', author: 'Kenney',
				source: 'https://kenney.nl/assets/impact-sounds', license: 'CC0-1.0' },
			{ file: 'hit.mp3', title: 'Impact Sounds (impactPunch_medium_000)', author: 'Kenney',
				source: 'https://kenney.nl/assets/impact-sounds', license: 'CC0-1.0' },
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
		],
	},
	save: true,
	// SDK v1.14 (J11, demande du propriétaire, 2026-12-14) : rapidité en cinq crans, de Très lente à Vive, tenue par le
	// noyau (update joué 0, 1 ou 2 fois par pas) ; Arcade, Aventure et Puits, jamais le Plateau (tour par tour).
	pace: { group: 'Règles' },
	// SDK v1.10 (Q1-15, Q2-16, Y7) : aides choisies sur son téléphone, posées par le noyau en début de manche
	// (a.players[i].boost, .assist). Le départ renforcé donne une ressource, jamais la vitesse (rulStart, 20-regles). La
	// pose assistée (rulAssisted) refuse une pose sans abri et l'entrée dans sa propre flamme, contre une portée plafonnée.
	aids: {
		// NOTE 2026-12 (2.11.3) : la vie de plus s'arrête à 5 (MAX_LIVES_RT, cœurs du panneau) ; le cran le dit.
		boost: { label: 'Départ renforcé', def: 0, steps: ['Normal', '+1 vie (5 max)', '+1 pétard/portée', 'Les deux (5 max)'] },
		assist: [{ id: 'pose', label: 'Pose assistée', cost: 'Portée plafonnée à 3' }],
	},
	// NOTE 2026-12 (décision 9) : astuces de chaque mode, la carte LES OBJETS (forme = type, art tip:0) puis les
	// revenants (décision du propriétaire, 2026-11-29 ; art tip:1). Deux au plus (S3) : celles qu'elles remplacent (4
	// tours de mèche, mort subite à 90 s, double dégât) se lisent sur pétard, bandeau (a.clock) et panneau. Ni
	// techniques (tip:3 à 5) ni « où suis-je ? » (deux B) : S3, et C4 (une légende par commande). Lot 1 : en coop, celle
	// des revenants dit la Relève (idée 33) ; le reste se lit à l'écran ou dans la tuile « Cour ». Lot 2 (S6, Q1-24) :
	// verbe en tête, but en 15 mots au plus, astuces en 8 (10 permis) ; celui de l'Arcade suit « Manches à gagner » et
	// la Règle de manche.
	howto: {
		aim: 'Reste le dernier debout quand la cour se referme',
		pad: { dpad: "Avancer d'une case", a: 'Poser un pétard', b: 'Finir mon tour' },
		tips: ['Retiens : disque bonus, losange malus, pierre sort', 'Revenant : élimine un joueur du bord pour revenir'],
	},
	variants: {
		plateau: {
			// Effectif, durée et fiche : ceux de la base (§20). A22 : le noyau tire à chaque manche le premier joueur et le
			// sens (a.turn.dir), comme le sensTour du MATLAB.
			label: 'Plateau', mode: 'turns', turn: { seconds: 7, option: 'chrono', order: 'random' },
			// Q2-8 : partie bornée à 1 200 s (PLA_LIMIT_SECONDS, 30-plateau.js) ; la fiche et la tuile le disent.
			duration: 1200,
			// SDK v1.10 (J7, L3-37) : valeurs absolues sur les clés de 38 ; Classique ne pose que des défauts. Débutants vaut
			// d'office pour un groupe neuf resté sur Classique (terNovice, Q2-1).
			presets: [
				{ id: 'classique', label: 'Classique', hint: 'Les règles de toujours', values: {} },
				{ id: 'debutants', label: 'Débutants', hint: '3 vies, aucun sol, souffle arrêté par les caisses',
					values: { vies: 3, sols: [], traverse: false, objets: 'equilibres' } },
				{ id: 'chaos', label: 'Chaos', hint: 'Tournée des cours, tous les sols, objets au hasard',
					values: { cour: 'tournante', sols: ['glace', 'passages', 'barres', 'dalles', 'tapis', 'surprise'], caisses: 5,
						objets: 'classiques' } },
			],
			// SDK v1.10 (P10, Q2) : 2 contre 2 sur toute cour juste à 4, 4 contre 4 sur une cour juste à 8 ; feu ami actif.
			sides: { sizes: [2, 4] },
			// SDK v1.8 : mise commune réglée par le chef, lue par a.stake(p) dans metWant ; ni mise ni enjeux en coop
			// (metCoop). v1.9 (W4) : shares est la table de metShare (MET_POT_SHARES, 60-meta.js), à tenir égale : l'écran
			// des mises promet ce que le règlement versera.
			bets: { min: 0, max: 100000, step: [1, 10, 100], default: 10,
				shares: [[100], [100, 0], [80, 20, 0], [67, 23, 10, 0], [67, 23, 10, 0, 0], [67, 23, 10, 0, 0, 0],
				[67, 23, 10, 0, 0, 0, 0], [67, 23, 10, 0, 0, 0, 0, 0]] },
		},
		arcade: {
			// NOTE 2026-12 (Q2-8, SDK v1.13 rounds.option) : le noyau lit les manches à gagner dans « Manches à gagner »
			// (wins = son défaut) ; le jeu garde son plafond de manches jouées. Effectif et durée : ceux de la base.
			label: 'Arcade', format: 'match', rounds: { wins: 3, max: 15, option: 'manches' },
			// NOTE 2026-12 (demande du propriétaire) : en temps réel, plus rien sur B ; on pousse un pétard en marchant
			// contre lui (arcAutoPush). De même en Aventure et au Puits ; le Plateau garde B pour finir son tour.
			controls: 'dpad+a',
			// Ceux du Plateau (J7, L3-37, terNovice), plus le Duel sec.
			presets: [
				{ id: 'classique', label: 'Classique', hint: 'Les règles de toujours', values: {} },
				{ id: 'debutants', label: 'Débutants', hint: '3 vies, aucun sol, souffle arrêté par les caisses',
					values: { vies: 3, sols: [], traverse: false, objets: 'equilibres' } },
				{ id: 'chaos', label: 'Chaos', hint: 'Tournée des cours, tous les sols, objets au hasard',
					values: { cour: 'tournante', sols: ['glace', 'passages', 'barres', 'dalles', 'tapis', 'surprise'], caisses: 5,
						objets: 'classiques' } },
				{ id: 'duel', label: 'Duel sec', hint: 'À deux, une vie, sur la Joute', players: [2, 2],
					values: { cour: 'joute', vies: 1, sols: [] } },
			],
			// Comme au Plateau (P10, Q2).
			sides: { sizes: [2, 4] },
			bets: { min: 0, max: 100000, step: [1, 10, 100], default: 10,
				shares: [[100], [100, 0], [80, 20, 0], [67, 23, 10, 0], [67, 23, 10, 0, 0], [67, 23, 10, 0, 0, 0],
				[67, 23, 10, 0, 0, 0, 0], [67, 23, 10, 0, 0, 0, 0, 0]] },
			howto: {
				aim: 'Gagne les manches demandées, selon la règle annoncée',
				pad: { dpad: 'Se déplacer', a: 'Poser un pétard' },
				tips: ['Retiens : disque bonus, losange malus, pierre sort', 'Revenant : élimine un joueur du bord pour revenir'],
			},
		},
		aventure: {
			// NOTE 2026-12 (L3-35) : coop de 1 à 8, sans fair (nulle place rivale) ; de 5 à 8, cartes de 17 × 11 et dosage
			// par effectif (10-terrain, 50-aventure).
			label: 'Aventure', format: 'adventure', goal: 'coop', stages: 12, players: { min: 1, max: 8 }, duration: 3600,
			controls: 'dpad+a',
			// NOTE 2026-11 : l'accroche de base (dernier debout) contredisait sur la fiche le but d'un mode en équipe (E1).
			tagline: 'Traverse le palais en équipe et terrasse ses trois boss',
			// NOTE 2026-12 (2.11.3) : préréglages propres à la coop (images du Plateau, même id) ; sans eux, l'hôte montrait
			// ceux du Plateau : Débutants posait 3 vies, Chaos des sols qui n'existent pas ici.
			presets: [
				{ id: 'classique', label: 'Classique', hint: 'Les règles de toujours', values: {} },
				{ id: 'debutants', label: 'Débutants', hint: '3 vies, monstres lents, boss fragiles',
					values: { vies: 3, difficulte: 'promenade' } },
			],
			// NOTE 2026-12 (2.11.1, AVENTURE-PUITS) : aim est la phrase de la tuile du mode (host-variant__aim) ; elle dit ce
			// qui sépare les deux coops : ici réfléchir et s'entraider (plaques, départ groupé), au Puits descendre vite.
			howto: {
				aim: 'Prends ton temps : tiens la plaque, puis sors en équipe',
				pad: { dpad: 'Se déplacer', a: 'Poser un pétard' },
				tips: ['Retiens : disque bonus, losange malus, pierre sort', 'Reviens : abats un monstre ou fais-toi relever'],
			},
		},
		puits: {
			// Comme l'Aventure (L3-35) : de 5 à 8, étages générés en 17 × 11.
			label: 'Le Puits', format: 'survival', goal: 'coop', players: { min: 1, max: 8 }, duration: 3600,
			controls: 'dpad+a',
			tagline: 'Plonge en équipe au fond d’un puits sans fin',
			// Comme l'Aventure (2.11.3).
			presets: [
				{ id: 'classique', label: 'Classique', hint: 'Les règles de toujours', values: {} },
				{ id: 'debutants', label: 'Débutants', hint: '3 vies, monstres lents, boss fragiles',
					values: { vies: 3, difficulte: 'promenade' } },
			],
			howto: {
				aim: 'Descends vite : plonge dans un trou avant que le sol cède',
				pad: { dpad: 'Se déplacer', a: 'Poser un pétard' },
				// NOTE 2026-12 (2.11.1) : l'image d'une astuce suit son rang (tip:<n>), commun aux quatre modes : la seconde
				// reste celle des revenants, et dit ce qu'un revenant coûte ici (l'Élan, P4).
				tips: ['Retiens : disque bonus, losange malus, pierre sort', "Relève vite les revenants : un seul casse l'Élan"],
			},
		},
	},
	// SDK v1.10 (O6, O7) : cours nommées, aux départs prouvés par le noyau ; légende et noms dans 00-tete.js (COURS en
	// est la copie d'affichage des illustrations, à tenir égale).
	maps: {
		damier: { label: 'Damier', solid: '#*',
			rows: ['...........', '.#...#...#.', '..**...**..', '..*#...#*..', '...........', '.#...#...#.', '...........',
				'..*#...#*..', '..**...**..', '.#...#...#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 10]] }, 4: { sym: 'hv', at: [[0, 0], [10, 10], [10, 0], [0, 10]] },
				8: { sym: 'hvd', at: [[2, 0], [8, 0], [10, 2], [10, 8], [8, 10], [2, 10], [0, 8], [0, 2]] } } },
		galeries: { label: 'Galeries', solid: '#*',
			rows: ['...........', '.#####.#.#.', '...*...*...', '.#.#.###*#.', '...*...*...', '.#*###.#.#.', '...*...*...',
				'.#.#.#####.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] } } },
		quinconce: { label: 'Quinconce', solid: '#*',
			rows: ['...........', '.#.#.#.#.#.', '...........', '..#*#*#*#..', '...........', '..#*#*#*#..', '...........',
				'.#.#.#.#.#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] }, 4: { sym: 'hv', at: [[0, 0], [10, 8], [10, 0], [0, 8]] } } },
		trone: { label: 'Trône', solid: '#*',
			rows: ['...........', '.#.#...#.#.', '...**.**...', '.#..#.#..#.', '.....,.....', '.#..#.#..#.', '...**.**...',
				'.#.#...#.#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] }, 4: { sym: 'hv', at: [[0, 0], [10, 8], [10, 0], [0, 8]] } } },
		cloitre: { label: 'Cloître', solid: '#*',
			rows: ['...........', '.#.#.#.#.#.', '...*...*...', '.#*##.##*#.', '...#*.*#...', '.#.......#.', '...#*.*#...',
				'.#*##.##*#.', '...*...*...', '.#.#.#.#.#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 10]] }, 4: { sym: 'hv', at: [[0, 0], [10, 10], [10, 0], [0, 10]] },
				8: { sym: 'hvd', at: [[2, 0], [8, 0], [10, 2], [10, 8], [8, 10], [2, 10], [0, 8], [0, 2]] } } },
		bastions: { label: 'Bastions', solid: '#*',
			rows: ['...........', '.##.#.#.##.', '.#*.....*#.', '...##*##...', '.#.......#.', '...##*##...', '.#*.....*#.',
				'.##.#.#.##.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] }, 4: { sym: 'hv', at: [[0, 0], [10, 8], [10, 0], [0, 8]] } } },
		bal: { label: 'Bal', solid: '#*',
			rows: ['...........', '.#.#.#.#.#.', '...*.*.*...', '.#*#...#*#.', '...........', '.#*..,..*#.', '...........',
				'.#*#...#*#.', '...*.*.*...', '.#.#.#.#.#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 10]] }, 4: { sym: 'hv', at: [[0, 0], [10, 10], [10, 0], [0, 10]] },
				8: { sym: 'hvd', at: [[2, 0], [8, 0], [10, 2], [10, 8], [8, 10], [2, 10], [0, 8], [0, 2]] } } },
		douves: { label: 'Douves', solid: '#*',
			rows: ['...........', '.#.......#.', '..###*###..', '..#*...*#..', '.....,.....', '..#*...*#..', '..###*###..',
				'.#.......#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] }, 4: { sym: 'hv', at: [[0, 0], [10, 8], [10, 0], [0, 8]] } } },
		haies: { label: 'Haies', solid: '#*',
			rows: ['...........', '.##..#..##.', '..**...**..', '..##...##..', '.....#.....', '..##...##..', '..**...**..',
				'.##..#..##.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 8]] }, 4: { sym: 'hv', at: [[0, 0], [10, 8], [10, 0], [0, 8]] } } },
		rosace: { label: 'Rosace', solid: '#*',
			rows: ['...........', '.#...#...#.', '..#.....#..', '...*#.#*...', '...#*.*#...', '.#.......#.', '...#*.*#...',
				'...*#.#*...', '..#.....#..', '.#...#...#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 10]] }, 4: { sym: 'hv', at: [[0, 0], [10, 10], [10, 0], [0, 10]] },
				8: { sym: 'hvd', at: [[2, 0], [8, 0], [10, 2], [10, 8], [8, 10], [2, 10], [0, 8], [0, 2]] } } },
		joute: { label: 'Joute', solid: '#*',
			rows: ['.........', '.#.#.#.#.', '...#.#...', '.#.*.*.#.', '...#.#...', '.#.#.#.#.', '.........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [8, 6]] } } },
		parterre: { label: 'Parterre', solid: '#*',
			rows: ['...........', '.#.*.#.*.#.', '....#.#....', '.*.......*.', '..#.....#..', '.#...,...#.', '..#.....#..',
				'.*.......*.', '....#.#....', '.#.*.#.*.#.', '...........'],
			starts: { 2: { sym: 'c', at: [[0, 0], [10, 10]] }, 4: { sym: 'hv', at: [[0, 0], [10, 10], [10, 0], [0, 10]] },
				8: { sym: 'hvd', at: [[2, 0], [8, 0], [10, 2], [10, 8], [8, 10], [2, 10], [0, 8], [0, 2]] } } },
		colonnade: { label: 'Colonnade', solid: '#*',
			rows: ['.............', '.#.#.#.#.#.#.', '...*.....*...', '.#.#.#.#.#.#.', '.............', '.#...#,#...#.',
				'.............', '.#.#.#.#.#.#.', '...*.....*...', '.#.#.#.#.#.#.', '.............'],
			starts: { 2: { sym: 'c', at: [[0, 0], [12, 10]] }, 4: { sym: 'hv', at: [[0, 0], [12, 10], [12, 0], [0, 10]] } } },
		granddamier: { label: 'Grand damier', solid: '#*',
			rows: ['.............', '.#...#.#...#.', '..**.....**..', '..*#.....#*..', '.............', '.#...#.#...#.',
				'.............', '..*#.....#*..', '..**.....**..', '.#...#.#...#.', '.............'],
			starts: { 2: { sym: 'c', at: [[0, 0], [12, 10]] }, 4: { sym: 'hv', at: [[0, 0], [12, 10], [12, 0], [0, 10]] } } },
	},
	// NOTE 2026-12 (lot 2) : seize options sur seize (J1) ; toute option future en remplace une. 38a : la Cour absorbe
	// Largeur et Hauteur ; 38b : les six sols en une option `set`, défaut aucun (Q2-1). `fair` de la Cour (J6, forme de
	// C3) : petite et grande ici, chaque carte de `maps` par ses `starts`. Lues par le terrain (terCourPick,
	// terPickTerrain) et les modules que dit interfaces.md ; constantes dans 00-tete.js. NOTE 2026-12 (lot 1) :
	// valeurs de la Cour en un mot, sinon la feuille du téléphone défilait (test-e2e-phone) ; l'image dit la taille
	// (DECISIONS, 38a). Une carte sans libellé prend le label de sa carte (meta, PROTOCOL 20.3).
	options: {
		cour: { label: 'Cour', type: 'choice', choices: ['classique', 'petite', 'grande', 'tournante', 'damier', 'galeries',
			'quinconce', 'trone', 'cloitre', 'bastions', 'bal', 'douves', 'haies', 'rosace', 'joute', 'parterre', 'colonnade',
			'granddamier'], default: 'classique',
			fair: { petite: [2], grande: [2, 4] },
			group: 'La cour', hint: 'Tournée : tirée au sort ; en Arcade, le perdant choisit',
			modes: ['plateau', 'arcade'],
			hints: { classique: 'La cour d’origine, piliers réguliers', petite: 'Cour de 9 sur 7, pour un duel serré',
				grande: 'Cour élargie, pour 2 ou 4 joueurs', tournante: 'Une autre cour à chaque manche',
				damier: 'Piliers épars et grands espaces', galeries: 'Longs murs en couloirs, pour un duel',
				quinconce: 'Piliers en quinconce, rangées ouvertes', trone: 'Centre dégagé, comme une salle du trône',
				cloitre: 'Murs en galerie autour d’un préau', bastions: 'Murs en bastions dans les coins',
				bal: 'Grande salle ouverte au centre', douves: 'Un fort de murs au milieu de la cour',
				haies: 'Courtes haies de murs à contourner', rosace: 'Piliers en rosace autour du centre',
				joute: 'Cour étroite, face à face en duel', parterre: 'Cour carrée en jardin, jusqu’à 8',
				colonnade: 'Large cour bordée de colonnes', granddamier: 'Le damier en plus large' },
			labels: { classique: 'Classique', petite: 'Petite', grande: 'Grande', tournante: 'Tournée' } },
		sols: { label: 'Sols', type: 'set', choices: ['glace', 'passages', 'barres', 'dalles', 'tapis', 'surprise'],
			default: [], group: 'La cour', hint: 'Sols spéciaux ; Surprise en tire un de plus à chaque manche',
			modes: ['plateau', 'arcade'],
			hints: { glace: 'Tout le sol glisse, piliers de glace en plus',
				passages: 'Quatre portails aux bords mènent en face', barres: 'Un anneau de fer : touché, il brûle en entier',
				dalles: 'Une dalle foulée fait tomber un pétard ailleurs',
				tapis: 'Des tapis roulants emportent joueurs et pétards', surprise: 'Un sol de plus, tiré à chaque manche' },
			labels: { glace: 'Glace', passages: 'Passages', barres: 'Barres de fer', dalles: 'Dalles piégées',
				tapis: 'Tapis roulants', surprise: 'Surprise' } },
		caisses: { label: 'Caisses', type: 'range', min: 0, max: 5, default: 5,
			group: 'La cour', hint: 'Combien de caisses à faire sauter, objets dedans', modes: ['plateau', 'arcade'],
			hints: { 0: 'Aucune caisse, aucun objet', 1: 'Une case libre sur cinq',
				2: 'Deux cases libres sur cinq', 3: 'Trois cases sur cinq',
				4: 'Quatre cases sur cinq', 5: 'Partout sauf aux départs' },
			labels: { 0: 'Aucune', 1: 'Très peu', 2: 'Peu', 3: 'Moyennement', 4: 'Beaucoup', 5: 'Partout' } },
		vies: { label: 'Vies', type: 'range', min: 1, max: 5, default: 2,
			group: 'Règles', hint: 'Vies de chaque joueur au départ',
			// NOTE 2026-12 (2.12.1) : « éliminé à la 2e touche » était faux : deux souffles croisés en prennent deux, Feu
			// nourri n'élimine pas, la coop fait des revenants.
			hints: { 1: 'Un seul coup à encaisser', 2: 'Deux coups à encaisser',
				3: 'Trois coups à encaisser', 4: 'Quatre coups à encaisser', 5: 'Cinq coups, manche longue' },
			labels: { 1: '1 vie', 2: '2 vies', 3: '3 vies', 4: '4 vies', 5: '5 vies' } },
		chrono: { label: 'Chrono de son tour', type: 'range', min: 4, max: 16, default: 7,
			group: 'Règles', hint: 'Temps pour jouer son tour ; 4 s passé 12 min', modes: ['plateau'],
			hints: { 4: 'Éclair, au réflexe', 5: 'Très court, viser vite',
				6: 'Court, décider vite', 7: 'Conseillé, vif sans presser',
				8: 'Un peu plus pour viser', 9: 'Le temps de compter',
				10: 'Posé, on prévoit', 11: 'Calme, pour débuter',
				12: 'Long, tout calculer', 13: 'Très long, partie lente',
				14: 'Très long, bien réfléchir', 15: 'Presque sans pression',
				16: 'Le plus long, tranquille' },
			labels: { 4: '4 secondes', 5: '5 secondes', 6: '6 secondes', 7: '7 secondes', 8: '8 secondes', 9: '9 secondes',
				10: '10 secondes', 11: '11 secondes', 12: '12 secondes', 13: '13 secondes', 14: '14 secondes',
				15: '15 secondes', 16: '16 secondes' } },
		// NOTE 2026-12 (2.12.1) : « son tour », quand un joueur joue ; « tour de table », tous ont joué une fois.
		pas: { label: 'Pas à son tour', type: 'range', min: 2, max: 4, default: 3,
			group: 'Règles', hint: 'Cases que chacun parcourt à son tour', modes: ['plateau'],
			hints: { 2: 'Deux cases à son tour : fuites courtes', 3: 'Trois cases à son tour, le rythme d’origine',
				4: 'Quatre cases : fuites longues, poursuites vives' },
			labels: { 2: '2 pas', 3: '3 pas', 4: '4 pas' } },
		manches: { label: 'Manches à gagner', type: 'range', min: 1, max: 5, default: 3,
			group: 'Règles', hint: 'Le premier qui en gagne autant remporte le match', modes: ['arcade'],
			hints: { 1: 'Une manche suffit', 2: 'Deux manches à gagner',
				3: 'Trois manches, conseillé', 4: 'Quatre manches, match long',
				5: 'Cinq manches, le plus long' },
			labels: { 1: '1 manche', 2: '2 manches', 3: '3 manches', 4: '4 manches', 5: '5 manches' } },
		regle: { label: 'Règle de manche', type: 'choice', choices: ['classique', 'feu', 'banniere', 'tirage'],
			default: 'classique', group: 'Règles', hint: 'Dernier debout, au score, ou tenir le centre ; annoncée',
			modes: ['arcade'],
			hints: { classique: 'Le dernier debout gagne la manche', feu: 'Nul n’est éliminé : on marque en touchant',
				banniere: 'Tenir la bannière fait gagner ; porteur ralenti',
				tirage: 'Une des trois règles, tirée à chaque manche' },
			labels: { classique: 'Dernier debout', feu: 'Feu nourri', banniere: 'La Bannière', tirage: 'Tirée au sort' } },
		traverse: { label: 'Souffle perçant', type: 'toggle', default: true,
			// Idée 39 : l'effet caché se dit ; sans perçant, l'échéance des pierres du Plateau est 20 % plus loin (rulDeadline).
			group: 'Règles', hint: 'Passe les caisses ; au Plateau, la cour se ferme plus tôt', modes: ['plateau', 'arcade'],
			hints: { true: 'Le souffle traverse et casse les caisses', false: 'La première caisse arrête le souffle' },
			labels: { true: 'Traverse les caisses', false: 'Arrêté par les caisses' } },
		// Décision 9 : pioche par manche à nombres fixes par joueur, ou tirage exact du MATLAB (20-regles.js).
		objets: { label: 'Objets', type: 'choice', choices: ['equilibres', 'classiques'], default: 'equilibres',
			group: 'Règles', hint: 'Équilibrés : autant pour chacun. Classiques : au hasard',
			hints: { equilibres: 'Chacun trouve autant de chaque objet',
				classiques: 'Objets tirés au hasard, comme à l’origine' },
			labels: { equilibres: 'Équilibrés', classiques: 'Au hasard (d’origine)' } },
		// Idée 40 : un réglage à la fois, chacun prouvé au banc ; défaut = la 2.10.0.
		// NOTE 2026-12 (demande du propriétaire, 2026-12-14) : « Poussée pour tous » entre dans Départ, devenu un `set`
		// (seize options sur seize, J1) ; défaut vide = départ normal, personne ne pousse sans le bonus POUSSEE
		// (rulPushStart). 2.11.3 : la règle vaut partout, coop comprise, et le Plateau pousse aussi (plaKick).
		depart: { label: 'Départ pour tous', type: 'set', choices: ['arme', 'poussee'], default: [],
			group: 'Règles', hint: 'Coche ce que chacun reçoit dès le départ',
			hints: { arme: 'Chacun part avec 3 pétards et une portée de 2', poussee: 'Chacun pousse les pétards dès le départ' },
			labels: { arme: 'Armé', poussee: 'Poussée des pétards' } },
		fin: { label: 'Fin de manche', type: 'choice', choices: ['tot', 'normal', 'tard'], default: 'normal',
			group: 'Règles', hint: 'Quand les pierres commencent à fermer la cour', modes: ['plateau', 'arcade'],
			hints: { tot: 'Les pierres ferment la cour un quart plus tôt',
				normal: 'Les pierres tombent au moment d’origine', tard: 'Les pierres arrivent un quart plus tard' },
			labels: { tot: 'Tôt', normal: 'Normale', tard: 'Tard' } },
		defis: { label: 'Défis de manche', type: 'toggle', default: true,
			group: 'Règles', hint: 'Une figure à réussir par manche, dès la deuxième', modes: ['arcade'],
			hints: { true: 'Une figure annoncée, des points au premier', false: 'Aucune figure imposée par manche' },
			labels: { true: 'Avec', false: 'Sans' } },
		// NOTE 2026-12 (2.11.3) : au Plateau, des tours, jamais des secondes (M15) ; 2.12.1 : de table (G.w baisse à
		// chacun de ses tours). Retour au strict départ (rulPlayer).
		revenants: { label: 'Revenants', type: 'choice', choices: ['vifs', 'normal', 'lents', 'sans'], default: 'normal',
			group: 'Règles', hint: 'Du bord, élimine un joueur : retour à 1 vie, sans bonus', modes: ['plateau', 'arcade'],
			hints: { normal: 'Éliminé, on lance des pétards du bord', vifs: 'Éliminé, on lance du bord plus souvent',
				lents: 'Éliminé, on lance du bord, mais plus lent', sans: 'Éliminé, on regarde la fin de la manche' },
			// NOTE 2026-12 (2.12.1) : « 6 s » et « Lents » (6 s aussi) mêlaient cadence et allure.
			labels: { normal: 'Normaux, 6 s', vifs: 'Vifs, 4 s', lents: 'Lents, 6 s', sans: 'Sans' },
			inTurns: { hint: 'Tours de table à attendre ; retour à 1 vie, sans bonus',
				labels: { vifs: '1 tour de table', normal: '2 tours de table', lents: '3 tours de table', sans: 'Sans' } } },
		difficulte: { label: 'Difficulté', type: 'choice', choices: ['promenade', 'classique', 'corse', 'enfer'],
			default: 'classique', group: 'Règles', hint: 'Monstres, boss et front du Puits',
			modes: ['aventure', 'puits'],
			hints: { promenade: 'Monstres lents, boss à demi-vie, Puits patient',
				classique: 'Monstres un peu lents, boss aux trois quarts', corse: 'Monstres rapides, boss à pleine vie',
				enfer: 'Monstres vifs, boss plus solides, Puits pressé' },
			labels: { promenade: 'Promenade', classique: 'Classique', corse: 'Corsé', enfer: 'Enfer' } },
		theme: { label: 'Décor', type: 'choice', choices: ['bois', 'brique', 'sable', 'marais', 'amethyste', 'lagon'], default: 'bois',
			group: 'Décor', hint: 'Matière et couleur des caisses',
			hints: { bois: 'Caisses de bois clair, le décor d’origine', brique: 'Caisses de brique rouge',
				sable: 'Caisses couleur de sable doré', marais: 'Caisses vert de marais',
				amethyste: 'Caisses violettes d’améthyste', lagon: 'Caisses bleu lagon' },
			labels: { bois: 'Bois', brique: 'Brique', sable: 'Sable', marais: 'Marais', amethyste: 'Améthyste', lagon: 'Lagon' } },
		// NOTE 2026-11 (SDK v1.8) : plus d'option « Mise d'or » (bets, a.stake(p)). NOTE 2026-12 (décision 5) : ni
		// « Cagnotte » : le chef choisit le partage à l'étape des mises (a.pot(), metPotMode) ; gardée, elle s'affichait
		// dans Réglages sans rien changer.
	},
	// SDK v1.9 (décision 3) : illustrations de l'avant-partie, par artDraw (85-art.js) avec les primitives de la cour.
	// Objets : identifiants de l'interface 9 (DRW_ITEMS, RUL_ITEMS) ; avatars : un par perso (cast) ; tip:2,
	// la cour qui se referme, en réserve. NOTE 2026-12 (lot 2) : une clé par option, valeur, préréglage, cour et objet,
	// sauf les valeurs de chrono et de manches (icône et libellé suffisent). Lot 1, idée 6 : une tuile par valeur de
	// « Cour » (artCourValue). NOTE 2026-12 (v1.12, Q6) : emote:0 à 3 entrent, opt:traverse=true et opt:defis=true
	// sortent (hôte et manette retombent sur opt:<clé>, même image) : 128 clés sur 128.
	art: {
		keys: [
			'cover', 'mode:plateau', 'mode:arcade', 'mode:aventure', 'mode:puits', 'tip:0', 'tip:1', 'tip:2', 'tip:3',
			'tip:4', 'tip:5', 'emote:0', 'emote:1', 'emote:2', 'emote:3', 'avatar:0', 'avatar:1', 'avatar:2', 'avatar:3', 'avatar:4', 'avatar:5', 'avatar:6',
			'avatar:7', 'item:petard', 'item:portee', 'item:vitesse', 'item:meche-rapide', 'item:vie', 'item:moins-petard',
			'item:moins-portee', 'item:moins-vitesse', 'item:meche-lente', 'item:decret', 'item:poussee',
			'item:meche-folle', 'item:banniere', 'item:joyau', 'item:coffre', 'item:glace', 'item:passages', 'item:barres',
			'item:dalles', 'item:tapis', 'preset:classique', 'preset:debutants', 'preset:chaos', 'preset:duel', 'opt:cour',
			'opt:cour=classique', 'opt:cour=petite', 'opt:cour=grande', 'opt:cour=tournante', 'opt:cour=damier',
			'opt:cour=galeries', 'opt:cour=quinconce', 'opt:cour=trone', 'opt:cour=cloitre', 'opt:cour=bastions',
			'opt:cour=bal', 'opt:cour=douves', 'opt:cour=haies', 'opt:cour=rosace', 'opt:cour=joute', 'opt:cour=parterre',
			'opt:cour=colonnade', 'opt:cour=granddamier', 'opt:sols', 'opt:sols=glace', 'opt:sols=passages',
			'opt:sols=barres', 'opt:sols=dalles', 'opt:sols=tapis', 'opt:sols=surprise', 'opt:caisses', 'opt:caisses=0',
			'opt:caisses=1', 'opt:caisses=2', 'opt:caisses=3', 'opt:caisses=4', 'opt:caisses=5', 'opt:vies', 'opt:vies=1',
			'opt:vies=2', 'opt:vies=3', 'opt:vies=4', 'opt:vies=5', 'opt:chrono', 'opt:pas', 'opt:pas=2', 'opt:pas=3',
			'opt:pas=4', 'opt:manches', 'opt:regle', 'opt:regle=classique', 'opt:regle=feu', 'opt:regle=banniere',
			'opt:regle=tirage', 'opt:traverse', 'opt:traverse=false', 'opt:objets',
			'opt:objets=equilibres', 'opt:objets=classiques', 'opt:depart', 'opt:depart=arme', 'opt:depart=poussee',
			'opt:fin', 'opt:fin=tot', 'opt:fin=normal', 'opt:fin=tard', 'opt:defis', 'opt:defis=false',
			'opt:revenants', 'opt:revenants=normal', 'opt:revenants=vifs', 'opt:revenants=lents', 'opt:revenants=sans',
			'opt:difficulte', 'opt:difficulte=promenade', 'opt:difficulte=classique', 'opt:difficulte=corse',
			'opt:difficulte=enfer', 'opt:theme', 'opt:theme=bois', 'opt:theme=brique', 'opt:theme=sable',
			'opt:theme=marais', 'opt:theme=amethyste', 'opt:theme=lagon'
		],
		draw: artDraw,
	},
	init: gameInit,
	update: gameUpdate,
	draw: drwAll,
	bot: aiInput,
	stage: gameStage,
	round: gameRound,
	turnStart: gameTurnStart,
	timeout: gameTimeout,
})
