// Rôle : jeu officiel « Quiz Fusée ». Une question s'affiche avec quatre réponses aux couleurs des boutons ; une
// bonne réponse rapide fait monter la fusée du joueur, la plus haute mène.
// Contrat : sdk/SPEC.md v1.6, règles A à T, temps réel, manette abcd ; G3 assoupli (question sur deux lignes),
// a.sfx(name, step), a.announce (G8), a.award (E15) ; le pseudo de chacun reste sous sa fusée (B6).
// Invariants : réglages en constantes nommées ; tout ce qui change vit dans `s` ; draw et bot ne modifient jamais
// `s` ; le hasard passe par a.rand() seulement ; la banque de questions est une constante que rien ne modifie.
// Testé par : node sdk/validator/cli.js sdk/games/quiz-fusee.js, puis node scripts/make-shots.js quiz-fusee.

// Boutons du téléphone dans l'ordre de la manette : rose en haut à gauche, cyan, vert, jaune (même grille 2 x 2
// que les cartes de réponse : la place redit le bouton, la couleur n'est pas le seul repère, Q2).
const KEYS = ['a', 'b', 'c', 'd']
const KEY_COLORS = ['pink', 'cyan', 'green', 'yellow']

const THEMES = ['culture', 'sciences', 'sport', 'cinema', 'geographie', 'nature']
const THEME_WORDS = ['CULTURE', 'SCIENCES', 'SPORT', 'CINÉMA', 'GÉOGRAPHIE', 'NATURE']
const QUESTION_COUNT = 12
// Deux questions par thème : douze tirées dans 150, deux manches n'ont presque jamais la même question.
const PER_THEME = 2

// Variante tirée à chaque manche et annoncée au départ (T10). Une variante que rien d'autre ne signale annonce sa
// règle plutôt que son nom : « ORBITE » seul ne disait pas que la série compte double. Météores et Comète redisent
// la leur devant chaque question concernée (« ÉCLAIR », « PREMIER GAGNE »).
const VARIANTS = ['decollage', 'meteores', 'orbite', 'comete']
const VARIANT_WORDS = ['DÉCOLLAGE', 'MÉTÉORES', 'SÉRIES X2', 'COMÈTE']
const FLASH_COUNT = 3
// Questions spéciales entre la 3e et la 11e (indices à partir de 0) : jamais la première ni la double.
const SPECIAL_FROM = 2
const SPECIAL_TO = 10

// Durées en secondes. Les réponses restent cachées pendant la lecture : on ne tape pas au hasard.
const INTRO_SECONDS = 1.5
const READ_SECONDS = 2
const READ_MIN = 1.5
const WINDOW_START = 8
const WINDOW_END = 5.5
// C11 : jamais moins de 4 s pour répondre, même en rythme nerveux.
const WINDOW_MIN = 4
const FLASH_WINDOW = 4
const REVEAL_SECONDS = 2
const PACE_FACTORS = { calme: 1.3, normal: 1, nerveux: 0.75 }
const BEEP_SECONDS = 3

// Barème : la justesse paie toujours la moitié, la vitesse l'autre moitié (leçon de la vitesse pure qui frustre).
const BASE_POINTS = 10
const SPEED_MAX = 10
// La première seconde vaut le maximum : 150 ms de latence ne coûtent rien (C11).
const FULL_SPEED_SECONDS = 1
const STREAK_STEP = 2
const STREAK_CAP = 8
const ORBIT_STEP = 4
const ORBIT_CAP = 16
const FIRST_BONUS = 3
const ALONE_BONUS = 5
const COMET_POINTS = 20
const FLASH_FACTOR = 2
const FINAL_FACTOR = 2
// Rattrapage (E6) : le ou les derniers marquent moitié plus tant qu'ils sont derniers.
const BOOST_FACTOR = 1.5
const SOUND_STEP_MAX = 12

// Seuils des titres de fin (E15).
const FAST_WRONG_SECONDS = 2
const LAST_GASP_SECONDS = 1
const PODIUM_PLACES = 3
const COMEBACK_MIN_PLAYERS = 3

// G8 : 3 s au moins entre deux annonces, comptées en pas.
const ANNOUNCE_GAP_FRAMES = 180
// Garde-fou H2 : la plateforme refuse plus de 8 sons par seconde, on en garde 6 au plus. Les bips (appuis, départ,
// compte à rebours) s'arrêtent à 4 : quand huit joueurs répondent ensemble, le son de la révélation passe encore.
const SFX_WINDOW_FRAMES = 60
const SFX_MAX_PER_WINDOW = 6
const SFX_BLIP_MAX = 4

const INTENSITY_START = 0.35
const INTENSITY_END = 0.85
const INTENSITY_FINAL = 1

// Hauteur des fusées : la plus haute ne touche jamais le plafond, le ciel s'élargit quand le meneur s'envole.
const SCALE_FLOOR = 60
const SCALE_HEADROOM = 1.15
const HEIGHT_EASE = 4

// Retours visuels des appuis (C8).
const FLAME_SECONDS = 0.35
const PUFF_SECONDS = 0.3
const BLINK_HZ = 2
const LAST_SECONDS = 10
const DIM_ALPHA = 0.35
const TRAIL_ALPHA = 0.45
const OFF_ALPHA = 0.3
const BURST_COUNT = 12
const RUMBLE_RIGHT = 120
const RUMBLE_WRONG = 200
const SHAKE_FORCE = 2
const SHAKE_SECONDS = 0.15

// Mise en page sur la zone utile (y >= 14) : en-tête, question, barre de temps, cartes 2 x 2, ciel des fusées.
const HEADER_Y = 16
const EDGE_X = 4
const VENUE_MAX = 16
const BOX_X = 4
const BOX_Y = 25
const BOX_W = 312
const BOX_H = 21
const LINE_1_Y = 28
const LINE_2_Y = 37
// G2 : 48 caractères de 6 px font 288 px, la ligne tient dans le cadre.
const LINE_MAX = 48
const BAR_Y = 48
const BAR_H = 2
const CARD_LEFT = 6
const CARD_STEP_X = 156
const CARD_TOP = 52
const CARD_STEP_Y = 18
const CARD_W = 152
const CARD_H = 16
const CHIP_X = 3
const CHIP_W = 6
const ANSWER_X = 13
const ANSWER_DY = 5
// 22 caractères font 132 px : la réponse tient dans sa carte après la pastille.
const ANSWER_MAX = 22
const HIDDEN_DOTS = '. . .'
const PLANET_X = 160
const PLANET_Y = 97
const PLANET_R = 5
const RING_HALF = 12
const RING_TILT = 2
const PAD_Y = 150
const PAD_HALF = 7
const ROCKET_BASE = 148
// La plus haute fusée et son « +50% » restent sous les cartes.
const CLIMB = 44
const MARK_GAP = 6
const MARK_CHIP = 3
const BOOST_GAP = 7
const TAG_Y = 155
const TAG_ROW_GAP = 8
const TAG_TWO_ROWS_FROM = 5
const TAG_THREE_ROWS_FROM = 8
// Demi-largeur du plus long nom (12 caractères de 6 px) : les étiquettes ne sortent jamais de l'écran (L4).
const TAG_HALF_MAX = 36
const POPUP_LIFT = 8
// Un popup monte de 14 px pendant sa seconde de vie (noyau). NOTE 2026-11 : une seule ligne par fusée, au-dessus
// d'elle tant qu'elle ne monte pas jusqu'aux cartes, sinon sous elle, le long de la traînée. L'ancien plancher fixe
// faisait passer « +81 » et « SÉRIE 10 » sur la fusée du meneur pendant toute la révélation.
const POPUP_RISE_PX = 14
const POPUP_GAP = 2
const CARDS_BOTTOM = CARD_TOP + CARD_STEP_Y + CARD_H
// Série visible (T6) : une traînée jaune s'allonge sous la fusée à chaque bonne réponse d'affilée, dès la deuxième.
const STREAK_TRAIL_FROM = 2
const STREAK_TRAIL_MAX = 6
const STREAK_TRAIL_PX = 2
const STREAK_TRAIL_W = 3

// Robot : il « sait » la réponse deux fois sur trois et réfléchit comme un humain, un peu plus quand il doute.
const BOT_REACT_MIN = 1.2
const BOT_REACT_SPREAD = 3.3
const BOT_HESITATE = 0.8
const BOT_KNOW = 0.65
const BOT_KNOW_FLASH = 0.55
const BOT_MARGIN = 0.4
const HASH_MUL_ROUND = 12.9898
const HASH_MUL_ID = 78.233
const HASH_SALT_KNOW = 0.618
const HASH_SALT_KEY = 0.377
const HASH_SCALE = 43758.5453
// Sel tiré dans init : sans lui, le robot d'un siège répondrait pareil à chaque manche.
const BOT_SALT_RANGE = 1000

// Titres du plus rare au plus courant : chacun va au meilleur joueur qui n'en a pas encore (T9 : mérité, jamais
// tiré au sort). Seize caractères au plus (G1), aucun texte moqueur (T13).
const AWARD_RULES = [
  { title: 'ROI DU COMBO', stat: 'best', min: 4 },
  { title: 'SEUL CONTRE TOUS', stat: 'alone', min: 1 },
  { title: 'REMONTADA', stat: 'comeback', min: 1 },
  { title: 'SANG-FROID', stat: 'finalRight', min: 1 },
  { title: 'EXPRESS', stat: 'firsts', min: 2 },
  { title: 'ENCYCLOPEDIE', stat: 'right', min: 3 },
  { title: 'TETE BRULEE', stat: 'wrongFast', min: 2 },
  { title: 'DERNIER SOUFFLE', stat: 'lastGasp', min: 1 },
  { title: 'PENSEUR', stat: 'slowAvg', min: 2.5 },
]
const AWARD_LOYAL = 'PASSAGER FIDELE'
const AWARD_DEFAULT = 'EN ORBITE'

const ROCKET = [
  '....#....',
  '...###...',
  '...#w#...',
  '..##w##..',
  '..#####..',
  '..#####..',
  '..#####..',
  '.##.#.##.',
  '##..#..##',
  '#.......#',
]
const FLAME = ['.###.', '.###.', '..#..']
const CHECK = ['......#', '.....#.', '#...#..', '.#.#...', '..#....']
const CROSS = ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']
// Étoiles fixes du ciel, en constante : rien à tirer ni à ranger à chaque image (I1).
const STARS = [
  [12, 92], [37, 120], [58, 101], [81, 134], [97, 95], [118, 117], [139, 140], [176, 109], [191, 131], [214, 93],
  [233, 124], [252, 104], [271, 138], [289, 97], [306, 121], [24, 143], [70, 112], [128, 99], [204, 141], [262, 116],
  [298, 144], [45, 96], [151, 128], [226, 110],
]

// Banque : [ligne 1, ligne 2, bonne réponse, fausse, fausse, fausse]. Faits vérifiés, sans marque ni personnage
// protégé ; caractères de G1 seulement (le SDK retire les accents) ; ligne de 48, réponse de 22 caractères au plus.
const CULTURE = [
  ['Qui a peint La Joconde ?', '', 'Léonard de Vinci', 'Michel-Ange', 'Raphaël', 'Botticelli'],
  ['En quelle année a eu lieu', 'la prise de la Bastille ?', '1789', '1792', '1776', '1815'],
  ['Qui a écrit Les Misérables ?', '', 'Victor Hugo', 'Émile Zola', 'Balzac', 'Alexandre Dumas'],
  ['Combien de cordes a un violon ?', '', '4', '5', '6', '3'],
  ['Qui a composé La Flûte enchantée ?', '', 'Mozart', 'Beethoven', 'Bach', 'Vivaldi'],
  ['Quel est le premier homme à avoir', 'marché sur la Lune ?', 'Neil Armstrong', 'Buzz Aldrin', 'Youri Gagarine', 'John Glenn'],
  ['Dans quelle ville se trouve', 'la statue de la Liberté ?', 'New York', 'Washington', 'Boston', 'Chicago'],
  ['Qui a écrit Le Petit Prince ?', '', 'Saint-Exupéry', 'Jules Verne', 'Albert Camus', 'Marcel Pagnol'],
  ['Combien de touches a un piano', 'classique ?', '88', '76', '92', '64'],
  ['Quel roi était surnommé', 'le Roi-Soleil ?', 'Louis XIV', 'Louis XVI', 'Henri IV', 'François Ier'],
  ['Quelle civilisation a construit', 'Machu Picchu ?', 'Les Incas', 'Les Aztèques', 'Les Mayas', 'Les Olmèques'],
  ['En quelle année est tombé', 'le mur de Berlin ?', '1989', '1991', '1985', '1961'],
  ['Qui a sculpté Le Penseur ?', '', 'Auguste Rodin', 'Camille Claudel', 'Michel-Ange', 'Bartholdi'],
  ['Quelle langue parle-t-on', 'au Brésil ?', 'Portugais', 'Espagnol', 'Brésilien', 'Italien'],
  ['Combien de pions a chaque joueur', "au début d'une partie d'échecs ?", '8', '6', '10', '12'],
  ['Qui a écrit Roméo et Juliette ?', '', 'Shakespeare', 'Molière', 'Racine', 'Goethe'],
  ["Quel peintre s'est coupé", "une partie de l'oreille ?", 'Van Gogh', 'Gauguin', 'Monet', 'Cézanne'],
  ['Combien de temps a duré', 'la guerre de Cent Ans ?', '116 ans', '100 ans', '99 ans', '130 ans'],
  ['De quel instrument jouait', 'Jimi Hendrix ?', 'La guitare', 'La batterie', 'Le piano', 'La basse'],
  ['Qui a peint Les Nymphéas ?', '', 'Claude Monet', 'Édouard Manet', 'Renoir', 'Degas'],
  ['Quel empereur a été exilé', "sur l'île de Sainte-Hélène ?", 'Napoléon Ier', 'Napoléon III', 'Charlemagne', 'Jules César'],
  ['Dans la mythologie grecque, qui', 'est le roi des dieux ?', 'Zeus', 'Poséidon', 'Hadès', 'Apollon'],
  ['Combien de notes compte la gamme', 'do ré mi fa sol la si ?', '7', '8', '6', '12'],
  ['Quelle reine a été guillotinée', 'en 1793 ?', 'Marie-Antoinette', 'Catherine de Médicis', "Anne d'Autriche", 'Marie Stuart'],
  ['Qui a écrit Vingt mille lieues', 'sous les mers ?', 'Jules Verne', 'Victor Hugo', 'H. G. Wells', 'Alexandre Dumas'],
]
const SCIENCES = [
  ['Quelle planète est la plus', 'proche du Soleil ?', 'Mercure', 'Vénus', 'Mars', 'La Terre'],
  ['Quel est le symbole chimique', "de l'or ?", 'Au', 'Or', 'Ag', 'Go'],
  ["Combien d'os compte le squelette", "d'un adulte ?", '206', '186', '226', '312'],
  ["À quelle température bout l'eau", 'au niveau de la mer ?', '100 degrés', '90 degrés', '120 degrés', '80 degrés'],
  ['Quelle est la plus grande planète', 'du système solaire ?', 'Jupiter', 'Saturne', 'Neptune', 'Uranus'],
  ['Quel gaz les plantes rejettent-elles', 'pendant la photosynthèse ?', 'Oxygène', 'Azote', 'Gaz carbonique', 'Hélium'],
  ['Combien de chromosomes a', 'une cellule humaine ?', '46', '44', '48', '42'],
  ['Quelle est la formule chimique', "de l'eau ?", 'H2O', 'CO2', 'O2', 'H2O2'],
  ['Qui a énoncé la théorie', 'de la relativité ?', 'Albert Einstein', 'Isaac Newton', 'Galilée', 'Niels Bohr'],
  ['Quel organe pompe le sang', 'dans le corps ?', 'Le coeur', 'Le foie', 'Les poumons', 'Les reins'],
  ['Combien de temps met la lumière', 'du Soleil pour venir à nous ?', 'Environ 8 minutes', 'Environ 8 secondes', 'Environ 1 heure', 'Environ 1 jour'],
  ['Quelle planète est surnommée', 'la planète rouge ?', 'Mars', 'Vénus', 'Jupiter', 'Mercure'],
  ['Quel métal est liquide', 'à température ambiante ?', 'Le mercure', 'Le plomb', "L'étain", 'Le zinc'],
  ['Qui a découvert la pénicilline ?', '', 'Alexander Fleming', 'Louis Pasteur', 'Marie Curie', 'Robert Koch'],
  ['Combien de côtés a un hexagone ?', '', '6', '5', '7', '8'],
  ['Quelle est la vitesse de la lumière', 'dans le vide, environ ?', '300 000 km/s', '30 000 km/s', '3 000 km/s', '3 millions de km/s'],
  ['Quel est le plus petit nombre premier ?', '', '2', '1', '3', '0'],
  ['Quelle scientifique a reçu', 'deux prix Nobel ?', 'Marie Curie', 'Rosalind Franklin', 'Ada Lovelace', 'Irène Joliot-Curie'],
  ['Combien font 7 x 8 ?', '', '56', '54', '64', '48'],
  ["Quelle partie de l'oeil", 'lui donne sa couleur ?', "L'iris", 'La pupille', 'La rétine', 'La cornée'],
  ['Quel savant a formulé la loi', 'de la gravitation universelle ?', 'Isaac Newton', 'Galilée', 'Kepler', 'Copernic'],
  ['Combien de planètes compte', 'le système solaire ?', '8', '9', '7', '10'],
  ['Quel est le satellite naturel', 'de la Terre ?', 'La Lune', 'Phobos', 'Titan', 'Europe'],
  ['Quel est le plus grand organe', 'du corps humain ?', 'La peau', 'Le foie', 'Les intestins', 'Le cerveau'],
  ['Quelle est la racine carrée de 144 ?', '', '12', '14', '11', '16'],
]
const SPORT = [
  ['Combien de joueurs compte une équipe', 'de football sur le terrain ?', '11', '10', '12', '9'],
  ["Tous les combien d'années ont lieu", "les Jeux olympiques d'été ?", 'Tous les 4 ans', 'Tous les 2 ans', 'Tous les 5 ans', 'Tous les 3 ans'],
  ['Combien de points vaut un panier', 'tiré de loin au basket ?', '3', '2', '4', '1'],
  ['Dans quel sport utilise-t-on', 'un volant ?', 'Le badminton', 'Le tennis', 'Le squash', 'Le ping-pong'],
  ['Combien de trous compte un parcours', 'de golf classique ?', '18', '9', '12', '24'],
  ['Quelle distance fait un marathon ?', '', '42,195 km', '40 km', '45 km', '21,1 km'],
  ['Dans quel pays sont nés', 'les Jeux olympiques antiques ?', 'La Grèce', "L'Italie", "L'Égypte", 'La Turquie'],
  ['Combien de joueurs a une équipe', 'de rugby à XV sur le terrain ?', '15', '13', '11', '12'],
  ["Au tennis, comment appelle-t-on", 'un score de 40 partout ?', 'Égalité', 'Avantage', 'Jeu blanc', 'Balle de set'],
  ["Combien d'anneaux compte", 'le drapeau olympique ?', '5', '4', '6', '7'],
  ['Quel sport se joue avec une pierre', "que l'on fait glisser sur la glace ?", 'Le curling', 'Le hockey', 'Le biathlon', 'Le bobsleigh'],
  ['Combien de sets faut-il gagner', 'dans un match au meilleur des 5 ?', '3', '5', '4', '2'],
  ["Quelle est la durée d'un match", 'de football, sans les arrêts ?', '90 minutes', '80 minutes', '100 minutes', '60 minutes'],
  ['Dans quel sport parle-t-on', "d'essai et de mêlée ?", 'Le rugby', 'Le handball', 'Le football', 'Le water-polo'],
  ['Combien de joueurs a une équipe', 'de basket sur le terrain ?', '5', '6', '7', '4'],
  ['En natation, quelle nage est', 'la plus rapide ?', 'Le crawl', 'La brasse', 'Le dos crawlé', 'Le papillon'],
  ['Quel sport pratique-t-on', 'sur un tatami ?', 'Le judo', 'La boxe', 'Le tennis', "L'escrime"],
  ['Combien de quilles faut-il faire', 'tomber au bowling pour un strike ?', '10', '9', '12', '8'],
  ['Au volley-ball, combien de joueurs', 'par équipe sur le terrain ?', '6', '5', '7', '4'],
  ['Dans quel sport utilise-t-on', 'un fleuret ou un sabre ?', "L'escrime", 'Le kendo', 'Le judo', 'Le tir'],
  ["Quelle est la longueur d'un tour", "de piste d'athlétisme ?", '400 m', '200 m', '500 m', '1 000 m'],
  ['Combien de temps dure un round', 'de boxe professionnelle ?', '3 minutes', '4 minutes', '5 minutes', '1 minute'],
  ['Quel sport combine ski de fond', 'et tir à la carabine ?', 'Le biathlon', 'Le triathlon', 'Le pentathlon', 'Le slalom'],
  ['Combien de disciplines compte', 'un triathlon ?', '3', '2', '4', '5'],
  ['Au football, quel joueur peut jouer', 'le ballon à la main dans sa surface ?', 'Le gardien', "L'attaquant", 'Le défenseur', 'Le milieu'],
]
const CINEMA = [
  ['Qui a réalisé Les Dents de la mer ?', '', 'Steven Spielberg', 'George Lucas', 'James Cameron', 'Ridley Scott'],
  ['Quels frères ont inventé', 'le cinématographe ?', 'Les frères Lumière', 'Les frères Pathé', 'Les frères Wright', 'Les frères Grimm'],
  ['Quel prix reçoit le meilleur film', 'au Festival de Cannes ?', "La Palme d'or", "L'Ours d'or", "Le Lion d'or", 'Le César'],
  ["Comment s'appellent les prix", 'du cinéma français ?', 'Les César', 'Les Oscars', 'Les Molières', 'Les Victoires'],
  ['Qui a réalisé Titanic en 1997 ?', '', 'James Cameron', 'Steven Spielberg', 'Peter Jackson', 'Ridley Scott'],
  ['Quel cinéaste a réalisé', 'Les Temps modernes en 1936 ?', 'Charlie Chaplin', 'Buster Keaton', 'Orson Welles', 'Fritz Lang'],
  ['En quelle année est sorti le premier', 'long métrage parlant, Le Chanteur de jazz ?', '1927', '1915', '1933', '1945'],
  ['Qui a réalisé Psychose en 1960 ?', '', 'Alfred Hitchcock', 'Orson Welles', 'Stanley Kubrick', 'Billy Wilder'],
  ['Quel film de Méliès montre', "un obus dans l'oeil de la Lune ?", 'Le Voyage dans la Lune', 'La Conquête du pôle', "L'Arrivée d'un train", 'Le Mépris'],
  ['Quel réalisateur a tourné', "Le Fabuleux Destin d'Amélie Poulain ?", 'Jean-Pierre Jeunet', 'Luc Besson', 'Jacques Audiard', 'François Ozon'],
  ["Combien d'images par seconde compte", 'un film de cinéma classique ?', '24', '30', '12', '60'],
  ["Qui a réalisé 2001 : l'odyssée", "de l'espace ?", 'Stanley Kubrick', 'Steven Spielberg', 'George Lucas', 'Andreï Tarkovski'],
  ['Qui a réalisé Le Voyage de Chihiro ?', '', 'Hayao Miyazaki', 'Isao Takahata', 'Satoshi Kon', 'Mamoru Hosoda'],
  ['Dans quel pays se trouve', 'Bollywood ?', "L'Inde", 'Le Pakistan', 'Le Bangladesh', 'Le Népal'],
  ['Quelle actrice française a joué', 'dans La Môme en 2007 ?', 'Marion Cotillard', 'Audrey Tautou', 'Juliette Binoche', 'Isabelle Adjani'],
  ['Quel réalisateur a tourné', 'Le Grand Bleu en 1988 ?', 'Luc Besson', 'Jean-Jacques Annaud', 'Claude Lelouch', 'Jean-Pierre Jeunet'],
  ['Comment appelle-t-on les films', 'sans dialogue des débuts du cinéma ?', 'Les films muets', 'Les films noirs', 'Les courts métrages', 'Les westerns'],
  ['Dans quelle ville se trouve', 'le quartier de Hollywood ?', 'Los Angeles', 'San Francisco', 'New York', 'Las Vegas'],
  ['Qui a réalisé Intouchables', 'avec Olivier Nakache ?', 'Éric Toledano', 'Dany Boon', 'Michel Hazanavicius', 'Jean Dujardin'],
  ['Quel film muet français a gagné', "l'Oscar du meilleur film en 2012 ?", 'The Artist', 'Intouchables', 'Amour', 'La Haine'],
  ['Quel acteur a joué dans', 'La Grande Vadrouille avec Bourvil ?', 'Louis de Funès', 'Fernandel', 'Jean Gabin', 'Lino Ventura'],
  ['Qui a réalisé La Liste de Schindler ?', '', 'Steven Spielberg', 'Roman Polanski', 'Oliver Stone', 'Martin Scorsese'],
  ['De quelle couleur est le tapis', 'des marches du Festival de Cannes ?', 'Rouge', 'Bleu', 'Doré', 'Blanc'],
  ['Quel réalisateur a tourné', 'Les Quatre Cents Coups en 1959 ?', 'François Truffaut', 'Jean-Luc Godard', 'Claude Chabrol', 'Éric Rohmer'],
  ['Qui a réalisé La Haine en 1995 ?', '', 'Mathieu Kassovitz', 'Jacques Audiard', 'Cédric Klapisch', 'Luc Besson'],
]
const GEOGRAPHY = [
  ["Quelle est la capitale de l'Australie ?", '', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
  ['Quel est le plus long fleuve de France ?', '', 'La Loire', 'La Seine', 'Le Rhône', 'La Garonne'],
  ['Quel est le plus haut sommet du monde ?', '', "L'Everest", 'Le K2', 'Le mont Blanc', "L'Aconcagua"],
  ['Sur quel continent se trouve', "l'Égypte ?", "L'Afrique", "L'Amérique", "L'Europe", "L'Océanie"],
  ['Quel est le plus grand océan', 'de la planète ?', 'Le Pacifique', "L'Atlantique", "L'océan Indien", "L'Arctique"],
  ['Quelle est la capitale du Canada ?', '', 'Ottawa', 'Toronto', 'Montréal', 'Vancouver'],
  ['Quel pays a la plus grande', 'superficie au monde ?', 'La Russie', 'Le Canada', 'La Chine', 'Les États-Unis'],
  ['Quel est le plus grand', 'désert chaud du monde ?', 'Le Sahara', 'Le Gobi', 'Le Kalahari', "L'Atacama"],
  ['Quelle est la capitale du Japon ?', '', 'Tokyo', 'Kyoto', 'Osaka', 'Séoul'],
  ['Dans quel pays se trouve', 'la ville de Marrakech ?', 'Le Maroc', "L'Algérie", 'La Tunisie', "L'Égypte"],
  ['Quel fleuve traverse Paris ?', '', 'La Seine', 'La Loire', 'La Marne', 'Le Rhône'],
  ["Quelle est la capitale de l'Italie ?", '', 'Rome', 'Milan', 'Venise', 'Naples'],
  ['Quel est le plus long fleuve', "d'Amérique du Sud ?", "L'Amazone", "L'Orénoque", 'Le Paraná', 'Le Mississippi'],
  ['Quel est le plus haut sommet', "d'Europe de l'Ouest ?", 'Le mont Blanc', 'Le Cervin', 'Le mont Rose', "L'Etna"],
  ["Quelle mer sépare l'Europe", "de l'Afrique ?", 'La Méditerranée', 'La mer Noire', 'La mer du Nord', 'La mer Rouge'],
  ["Quelle est la capitale de l'Espagne ?", '', 'Madrid', 'Barcelone', 'Séville', 'Valence'],
  ['Dans quel pays se trouve', 'le mont Fuji ?', 'Le Japon', 'La Chine', 'La Corée du Sud', 'Le Népal'],
  ["Quel pays a la forme d'une botte ?", '', "L'Italie", 'La Grèce', 'Le Portugal', 'La Croatie'],
  ['Quelle est la capitale du Brésil ?', '', 'Brasilia', 'Rio de Janeiro', 'São Paulo', 'Salvador'],
  ['Quel est le plus petit pays', 'du monde ?', 'Le Vatican', 'Monaco', 'Saint-Marin', 'Le Liechtenstein'],
  ['Sur quelle île se trouve', "la ville d'Ajaccio ?", 'La Corse', 'La Sardaigne', 'La Sicile', 'Malte'],
  ['Quelle chaîne de montagnes sépare', "la France de l'Espagne ?", 'Les Pyrénées', 'Les Alpes', 'Le Jura', 'Les Vosges'],
  ['Quelle est la capitale', "de l'Allemagne ?", 'Berlin', 'Munich', 'Francfort', 'Bonn'],
  ['Dans quel pays le Nil', 'se jette-t-il dans la mer ?', "L'Égypte", 'Le Soudan', "L'Éthiopie", 'La Libye'],
  ['Quel pays compte le plus', "d'habitants en 2026 ?", "L'Inde", 'La Chine', 'Les États-Unis', "L'Indonésie"],
]
const NATURE = [
  ['Quel est le plus grand animal', 'vivant sur Terre ?', 'La baleine bleue', "L'éléphant", 'Le requin-baleine', 'La girafe'],
  ['Combien de pattes a une araignée ?', '', '8', '6', '10', '12'],
  ["Quel est l'animal terrestre", 'le plus rapide ?', 'Le guépard', 'Le lion', "L'antilope", 'Le lévrier'],
  ['Combien de pattes a un insecte ?', '', '6', '8', '4', '10'],
  ['Quel oiseau est le symbole', 'de la paix ?', 'La colombe', "L'aigle", 'Le cygne', 'Le rouge-gorge'],
  ['De quoi se nourrit surtout', 'le panda géant ?', 'De bambou', "D'eucalyptus", 'De poisson', 'De fruits'],
  ['Quel mammifère sait voler ?', '', 'La chauve-souris', "L'écureuil", 'Le colibri', 'Le manchot'],
  ['Comment appelle-t-on le petit', 'de la vache ?', 'Le veau', 'Le poulain', "L'agneau", 'Le chevreau'],
  ['Quel arbre donne les glands ?', '', 'Le chêne', 'Le hêtre', 'Le pin', 'Le bouleau'],
  ['Quel reptile est célèbre', 'pour changer de couleur ?', 'Le caméléon', "L'iguane", 'La tortue', 'Le crocodile'],
  ['Combien de coeurs a une pieuvre ?', '', '3', '1', '2', '8'],
  ['Quel est le plus grand félin', 'du monde ?', 'Le tigre', 'Le lion', 'Le jaguar', 'Le léopard'],
  ['Où vit le manchot empereur ?', '', 'En Antarctique', 'En Arctique', 'En Islande', 'Au Canada'],
  ["Comment s'appelle la transformation", 'de la chenille en papillon ?', 'La métamorphose', 'La mue', "L'éclosion", 'La pollinisation'],
  ['Quel insecte fabrique le miel', 'que nous mangeons ?', "L'abeille", 'La guêpe', 'Le frelon', 'La fourmi'],
  ['Quel est le plus grand oiseau', 'du monde ?', "L'autruche", "L'émeu", 'Le condor', "L'albatros"],
  ['Combien de bosses a', 'un dromadaire ?', '1', '2', '3', '0'],
  ['Quel animal est le roi', 'de la savane, selon le dicton ?', 'Le lion', "L'éléphant", 'Le tigre', 'Le rhinocéros'],
  ['De quelle couleur est la peau', "de l'ours polaire ?", 'Noire', 'Blanche', 'Rose', 'Grise'],
  ['Combien de temps dure environ', "la gestation d'un éléphant ?", '22 mois', '9 mois', '12 mois', '36 mois'],
  ['Quel animal pond des oeufs', 'tout en étant un mammifère ?', "L'ornithorynque", 'Le castor', 'La loutre', 'Le koala'],
  ['Comment appelle-t-on un animal', 'qui ne mange que des plantes ?', 'Herbivore', 'Carnivore', 'Omnivore', 'Insectivore'],
  ['Quelle fleur est le symbole', 'des Pays-Bas ?', 'La tulipe', 'La rose', 'Le lys', 'Le tournesol'],
  ['Combien de bras a une étoile', 'de mer, le plus souvent ?', '5', '4', '6', '8'],
  ['Quel est le seul oiseau capable', 'de voler en arrière ?', 'Le colibri', "L'hirondelle", 'Le martinet', 'Le moineau'],
]
// Même ordre que THEMES : l'option « Thème » choisit une ligne de ce tableau.
const BANK = [CULTURE, SCIENCES, SPORT, CINEMA, GEOGRAPHY, NATURE]

function paceFactor(a) {
  const factor = PACE_FACTORS[a.opt.pace]
  return typeof factor === 'number' ? factor : 1
}

function playSfx(s, a, name, step) {
  s.sfxFrames = s.sfxFrames.filter(function (f) {
    return a.frame - f < SFX_WINDOW_FRAMES
  })
  if (s.sfxFrames.length >= (name === 'blip' ? SFX_BLIP_MAX : SFX_MAX_PER_WINDOW)) return
  s.sfxFrames.push(a.frame)
  if (step === undefined) a.sfx(name)
  else a.sfx(name, step)
}

// G8 : une annonce trop proche de la précédente se dit en petit, par a.popup, plutôt que d'être refusée.
function announce(s, a, text) {
  if (a.frame - s.announceAt >= ANNOUNCE_GAP_FRAMES) {
    s.announceAt = a.frame
    a.announce(text, 'white')
  } else {
    a.popup(a.W / 2, BOX_Y + BOX_H, text, 'white')
  }
}

function indexList(n) {
  const list = []
  for (let i = 0; i < n; i++) list.push(i)
  return list
}

// Deux questions par thème (ou douze d'un seul thème choisi), dans un ordre mélangé : [thème, indice] chacune.
function drawOrder(a) {
  const theme = THEMES.indexOf(a.opt.theme)
  if (theme >= 0) {
    return a.shuffle(indexList(BANK[theme].length)).slice(0, QUESTION_COUNT).map(function (i) {
      return [theme, i]
    })
  }
  const picks = []
  BANK.forEach(function (list, t) {
    a.shuffle(indexList(list.length)).slice(0, PER_THEME).forEach(function (i) {
      picks.push([t, i])
    })
  })
  return a.shuffle(picks)
}

function makeStats() {
  return { right: 0, streak: 0, best: 0, firsts: 0, alone: 0, wrongFast: 0, slowSum: 0, lastGasp: 0, answered: 0, finalRight: 0, wasLast: false }
}

function initState(a) {
  const variant = a.pick(VARIANTS)
  const slots = a.shuffle(indexList(SPECIAL_TO + 1).slice(SPECIAL_FROM))
  return {
    phase: 'intro',
    phaseT: INTRO_SECONDS,
    windowT: 0,
    elapsed: 0,
    variant: variant,
    flashAt: variant === 'meteores' ? slots.slice(0, FLASH_COUNT) : [],
    cometAt: variant === 'comete' ? slots[0] : -1,
    order: drawOrder(a),
    qi: -1,
    perm: [0, 1, 2, 3],
    goodKey: 0,
    special: 'none',
    picks: a.players.map(function () {
      return { key: -1, t: 0 }
    }),
    stats: a.players.map(function () {
      return makeStats()
    }),
    heights: a.players.map(function () {
      return 0
    }),
    flameT: a.players.map(function () {
      return 0
    }),
    puffT: a.players.map(function () {
      return 0
    }),
    boosted: a.players.map(function () {
      return false
    }),
    announceAt: -ANNOUNCE_GAP_FRAMES,
    lastBeep: -1,
    started: false,
    sfxFrames: [],
    botSalt: a.rand() * BOT_SALT_RANGE,
  }
}

function startRound(s, a) {
  s.started = true
  announce(s, a, VARIANT_WORDS[VARIANTS.indexOf(s.variant)])
  a.players.forEach(function (p) {
    a.tell(p, 'CHOISIS LA COULEUR')
  })
  a.intensity(INTENSITY_START)
}

function isLast(s) {
  return s.qi === QUESTION_COUNT - 1
}

function questionKind(s) {
  if (isLast(s)) return 'final'
  if (s.flashAt.indexOf(s.qi) >= 0) return 'flash'
  return s.qi === s.cometAt ? 'comet' : 'none'
}

function currentQuestion(s) {
  if (s.qi < 0 || s.qi >= s.order.length) return null
  const ref = s.order[s.qi]
  return BANK[ref[0]][ref[1]]
}

function laneWidth(a) {
  return a.W / Math.max(1, a.players.length)
}

function laneX(a, id) {
  return Math.round(laneWidth(a) * (id + 0.5))
}

function rocketTop(s, id) {
  return Math.round(ROCKET_BASE - s.heights[id] * CLIMB - ROCKET.length)
}

// Au-dessus, le popup ne doit pas finir sa montée sur les cartes (la bonne réponse brille) ; sous la fusée, il finit
// juste au-dessous d'elle : il ne cache jamais ni la carte ni la fusée qui marque.
function popupY(s, id) {
  const peak = rocketTop(s, id)
  const above = peak - POPUP_LIFT
  if (above - POPUP_RISE_PX > CARDS_BOTTOM) return above
  return peak + ROCKET.length + POPUP_GAP + POPUP_RISE_PX
}

// Rattrapage (E6) : le ou les derniers, s'ils sont derrière quelqu'un, marquent moitié plus à la question qui vient.
function markBoosted(s, a) {
  const scores = a.players.map(function (p) {
    return a.score(p)
  })
  const low = scores.reduce(function (m, v) {
    return Math.min(m, v)
  }, Infinity)
  const high = scores.reduce(function (m, v) {
    return Math.max(m, v)
  }, 0)
  a.players.forEach(function (p) {
    const boosted = a.opt.boost === true && scores.length > 1 && scores[p.id] === low && low < high
    if (boosted && !s.boosted[p.id]) a.popup(laneX(a, p.id), popupY(s, p.id), '+50%', p.color)
    s.boosted[p.id] = boosted
  })
}

function startQuestion(s, a) {
  s.qi += 1
  s.phase = 'read'
  s.phaseT = Math.max(READ_MIN, READ_SECONDS * paceFactor(a))
  // L'ordre des réponses est remélangé à chaque question : on ne retient jamais « c'était la jaune ».
  s.perm = a.shuffle([0, 1, 2, 3])
  s.goodKey = s.perm.indexOf(0)
  s.special = questionKind(s)
  s.picks.forEach(function (pick) {
    pick.key = -1
    pick.t = 0
  })
  markBoosted(s, a)
  const k = s.qi / (QUESTION_COUNT - 1)
  a.intensity(s.special === 'final' ? INTENSITY_FINAL : a.lerp(INTENSITY_START, INTENSITY_END, k))
  if (s.special === 'final') announce(s, a, 'X2')
  else if (s.special === 'flash') announce(s, a, 'ÉCLAIR')
  else if (s.special === 'comet') announce(s, a, 'PREMIER GAGNE')
  playSfx(s, a, 'jump')
}

// La fenêtre raccourcit au fil des questions (D6), selon le rythme choisi, jamais sous 4 s (C11).
function windowDuration(s, a) {
  if (s.special === 'flash') return FLASH_WINDOW
  const base = a.lerp(WINDOW_START, WINDOW_END, s.qi / (QUESTION_COUNT - 1))
  return Math.max(WINDOW_MIN, base * paceFactor(a))
}

function startAnswer(s, a) {
  s.phase = 'answer'
  s.windowT = windowDuration(s, a)
  s.phaseT = s.windowT
  s.elapsed = 0
  s.lastBeep = -1
  playSfx(s, a, 'blip')
}

// Touches qui viennent d'être enfoncées, en indices de KEYS (C7 : l'appui compte, pas le maintien).
function pressedKeys(a, p) {
  return KEYS.map(function (key, i) {
    return a.pressed(p, key) ? i : -1
  }).filter(function (i) {
    return i >= 0
  })
}

// Chaque appui a son retour tout de suite (C8) : flamme blanche s'il compte, bouffée grise sinon. On voit QUI a
// répondu, jamais QUOI : sinon on copierait le voisin. Un seul appui compte par question.
function stepPlayer(s, a, p) {
  const id = p.id
  s.flameT[id] = Math.max(0, s.flameT[id] - a.dt)
  s.puffT[id] = Math.max(0, s.puffT[id] - a.dt)
  if (!a.connected(p)) return
  const keys = pressedKeys(a, p)
  if (keys.length === 0) return
  const pick = s.picks[id]
  // Deux touches au même pas ne comptent pas (bouffée grise, on rappuie) : un pouce posé entre deux boutons ne
  // fige pas une mauvaise réponse, et qui martèle tout à la fois ne répond jamais (L2).
  if (s.phase !== 'answer' || pick.key >= 0 || keys.length > 1) {
    s.puffT[id] = PUFF_SECONDS
    return
  }
  pick.key = keys[0]
  pick.t = s.elapsed
  s.flameT[id] = FLAME_SECONDS
  playSfx(s, a, 'blip')
}

function allAnswered(s, a) {
  const present = a.players.filter(function (p) {
    return a.connected(p)
  })
  return present.length > 0 && present.every(function (p) {
    return s.picks[p.id].key >= 0
  })
}

// Bip à chacune des 3 dernières secondes de la fenêtre : la fin se sent sans lire la barre.
function beepLastSeconds(s, a) {
  const second = Math.ceil(s.phaseT)
  if (second > 0 && second <= BEEP_SECONDS && second !== s.lastBeep) {
    s.lastBeep = second
    playSfx(s, a, 'blip')
  }
}

function speedBonus(t, windowT) {
  if (t <= FULL_SPEED_SECONDS) return SPEED_MAX
  const span = Math.max(FULL_SPEED_SECONDS, windowT - FULL_SPEED_SECONDS)
  return Math.round(SPEED_MAX * Math.min(1, Math.max(0, 1 - (t - FULL_SPEED_SECONDS) / span)))
}

function streakBonus(s, streak) {
  const orbit = s.variant === 'orbite'
  const step = orbit ? ORBIT_STEP : STREAK_STEP
  return Math.min(orbit ? ORBIT_CAP : STREAK_CAP, step * Math.max(0, streak - 1))
}

function questionFactor(s) {
  if (s.special === 'final') return FINAL_FACTOR
  return s.special === 'flash' ? FLASH_FACTOR : 1
}

// Une erreur ne coûte que la prime de vitesse et la série, jamais de points : le dernier peut gagner au bout.
// Seul en jeu, on est toujours le premier juste : la comète paie aussi la partie solo, mais les primes « premier »
// et « seul » ne se gagnent que contre quelqu'un.
function pointsFor(s, p, first, alone, versus) {
  if (s.special === 'comet') return first ? COMET_POINTS : 0
  let points = BASE_POINTS + speedBonus(s.picks[p.id].t, s.windowT) + streakBonus(s, s.stats[p.id].streak)
  if (first && versus) points += FIRST_BONUS
  if (alone) points += ALONE_BONUS
  points *= questionFactor(s)
  if (s.boosted[p.id]) points *= BOOST_FACTOR
  return Math.round(points)
}

function scoreRight(s, a, p, first, alone) {
  const st = s.stats[p.id]
  const pick = s.picks[p.id]
  const versus = a.players.length > 1
  st.right += 1
  st.streak += 1
  st.best = Math.max(st.best, st.streak)
  st.slowSum += pick.t
  if (pick.t >= s.windowT - LAST_GASP_SECONDS) st.lastGasp += 1
  if (s.special === 'final') st.finalRight = 1
  if (first && versus) st.firsts += 1
  if (alone) st.alone += 1
  const points = pointsFor(s, p, first, alone, versus)
  const x = laneX(a, p.id)
  const y = popupY(s, p.id)
  // Une ligne par fusée (popupY) ; « SEUL ! » y tient, puisque aucune autre fusée n'a de points à montrer. La série
  // se lit sur la traînée jaune (drawRocket) et s'entend au son qui monte.
  if (points > 0) {
    a.addScore(p, points)
    a.popup(x, y, (alone ? 'SEUL ! +' : '+') + points, p.color)
  }
  a.burst(x, rocketTop(s, p.id) + ROCKET.length, p.color, BURST_COUNT)
  a.rumble(p, RUMBLE_RIGHT)
}

function scoreWrong(s, a, p) {
  const st = s.stats[p.id]
  st.streak = 0
  if (s.picks[p.id].t < FAST_WRONG_SECONDS) st.wrongFast += 1
  a.rumble(p, RUMBLE_WRONG)
}

// La bonne carte brille 2 s, chaque fusée montre la couleur choisie ; les points tombent maintenant, pas à l'appui.
function startReveal(s, a) {
  s.phase = 'reveal'
  s.phaseT = REVEAL_SECONDS
  const right = a.players.filter(function (p) {
    return s.picks[p.id].key === s.goodKey
  })
  const minT = right.reduce(function (m, p) {
    return Math.min(m, s.picks[p.id].t)
  }, Infinity)
  const versus = a.players.length > 1
  let topStreak = 0
  a.players.forEach(function (p) {
    const pick = s.picks[p.id]
    if (pick.key < 0) {
      s.stats[p.id].streak = 0
      return
    }
    s.stats[p.id].answered += 1
    if (pick.key !== s.goodKey) {
      scoreWrong(s, a, p)
      return
    }
    scoreRight(s, a, p, pick.t === minT, versus && right.length === 1)
    topStreak = Math.max(topStreak, s.stats[p.id].streak)
  })
  // Un seul son pour tous (H2) : la note monte avec la plus longue série en cours et repart de 0 si tous ratent.
  if (right.length > 0) {
    playSfx(s, a, 'coin', Math.min(SOUND_STEP_MAX, topStreak - 1))
    a.shake(SHAKE_FORCE, SHAKE_SECONDS)
  } else playSfx(s, a, 'bounce')
  markLast(s, a)
  grantAwards(s, a)
}

// REMONTADA : on retient qui a été seul dernier, pour savoir à la fin s'il est remonté sur le podium.
function markLast(s, a) {
  if (a.players.length < COMEBACK_MIN_PLAYERS) return
  const low = a.players.reduce(function (m, p) {
    return Math.min(m, a.score(p))
  }, Infinity)
  const lows = a.players.filter(function (p) {
    return a.score(p) === low
  })
  if (lows.length === 1) s.stats[lows[0].id].wasLast = true
}

function placeOf(a, p) {
  return a.players.filter(function (q) {
    return a.score(q) > a.score(p)
  }).length
}

function awardValue(s, a, p, stat) {
  const st = s.stats[p.id]
  // À trois, tout le monde est sur le podium : il faut au moins avoir quitté la dernière place.
  const podium = Math.min(PODIUM_PLACES, a.players.length - 1)
  if (stat === 'comeback') return st.wasLast && placeOf(a, p) < podium ? 1 : 0
  if (stat === 'slowAvg') return st.right >= 2 ? st.slowSum / st.right : 0
  return st[stat]
}

// Titres recalculés à chaque révélation : si le chrono coupe la manche, chacun a déjà le sien (E15). Chaque titre
// va au meilleur qui n'en a pas encore, à égalité au mieux classé ; les autres ont un titre de repli.
function grantAwards(s, a) {
  const titles = a.players.map(function () {
    return ''
  })
  AWARD_RULES.forEach(function (rule) {
    let bestId = -1
    let bestValue = rule.min
    a.players.forEach(function (p) {
      if (titles[p.id] !== '') return
      const value = awardValue(s, a, p, rule.stat)
      if (value < bestValue) return
      if (bestId < 0 || value > bestValue || a.score(p) > a.score(bestId)) {
        bestId = p.id
        bestValue = value
      }
    })
    if (bestId >= 0) titles[bestId] = rule.title
  })
  a.players.forEach(function (p) {
    if (titles[p.id] === '') titles[p.id] = s.stats[p.id].answered === s.qi + 1 ? AWARD_LOYAL : AWARD_DEFAULT
    a.award(p, titles[p.id])
  })
}

function advancePhase(s, a) {
  if (s.phase === 'done') return
  s.phaseT = Math.max(0, s.phaseT - a.dt)
  if (s.phase === 'answer') {
    s.elapsed += a.dt
    beepLastSeconds(s, a)
    if (s.phaseT === 0 || allAnswered(s, a)) startReveal(s, a)
  } else if (s.phaseT === 0) {
    if (s.phase === 'read') startAnswer(s, a)
    else if (s.phase === 'intro' || !isLast(s)) startQuestion(s, a)
    else {
      s.phase = 'done'
      a.end()
    }
  }
}

// Les fusées montent en douceur vers leur hauteur ; le ciel s'élargit quand le meneur s'envole.
function smoothHeights(s, a) {
  const peak = a.players.reduce(function (m, p) {
    return Math.max(m, a.score(p))
  }, 0)
  const scale = Math.max(SCALE_FLOOR, peak * SCALE_HEADROOM)
  const k = Math.min(1, HEIGHT_EASE * a.dt)
  a.players.forEach(function (p) {
    const target = Math.min(1, a.score(p) / scale)
    s.heights[p.id] += (target - s.heights[p.id]) * k
  })
}

function updateRound(s, a) {
  if (!s.started) startRound(s, a)
  a.players.forEach(function (p) {
    stepPlayer(s, a, p)
  })
  advancePhase(s, a)
  smoothHeights(s, a)
}

function revealing(s) {
  return s.phase === 'reveal' || s.phase === 'done'
}

function drawSky(g) {
  STARS.forEach(function (star) {
    g.rect(star[0], star[1], 1, 1, 'gray')
  })
  g.circle(PLANET_X, PLANET_Y, PLANET_R, 'blue')
  g.line(PLANET_X - RING_HALF, PLANET_Y + RING_TILT, PLANET_X + RING_HALF, PLANET_Y - RING_TILT, 'gray')
}

function headerText(s) {
  if (s.special === 'final') return 'X2'
  if (s.special === 'flash') return 'ÉCLAIR'
  if (s.special === 'comet') return 'PREMIER GAGNE'
  return s.qi >= 0 ? THEME_WORDS[s.order[s.qi][0]] : ''
}

// Le nom du lieu est affiché tel quel : la logique du jeu n'en dépend pas (J4).
function drawHeader(s, g, a) {
  const venue = String(a.opt.venue).slice(0, VENUE_MAX)
  if (venue.length > 0) g.text(venue, EDGE_X, HEADER_Y, 'white')
  g.text(headerText(s), a.W / 2, HEADER_Y, 'white', { align: 'center' })
  if (s.qi >= 0) g.text(s.qi + 1 + '/' + QUESTION_COUNT, a.W - EDGE_X, HEADER_Y, 'white', { align: 'right' })
}

// La question double et les 10 dernières secondes font clignoter le cadre à 2 Hz (D7, F14).
function boxColor(s, a) {
  const urgent = s.special === 'final' || a.timeLeft <= LAST_SECONDS
  if (urgent && Math.floor(a.t * BLINK_HZ * 2) % 2 === 0) return 'white'
  return s.special === 'final' ? 'blue' : 'gray'
}

function drawQuestion(s, g, a) {
  g.rect(BOX_X, BOX_Y, BOX_W, BOX_H, 'panel')
  g.frame(BOX_X, BOX_Y, BOX_W, BOX_H, boxColor(s, a))
  const midY = Math.floor((LINE_1_Y + LINE_2_Y) / 2)
  const q = currentQuestion(s)
  if (q === null) {
    g.text('PRÊTS ?', a.W / 2, midY, 'white', { align: 'center' })
    return
  }
  // G3 assoupli : la question tient sur deux lignes au plus ; une question d'une ligne se centre dans le cadre.
  g.text(q[0].slice(0, LINE_MAX), a.W / 2, q[1] === '' ? midY : LINE_1_Y, 'white', { align: 'center' })
  if (q[1] !== '') g.text(q[1].slice(0, LINE_MAX), a.W / 2, LINE_2_Y, 'white', { align: 'center' })
}

function drawTimeBar(s, g, a) {
  if (s.phase !== 'answer' || s.windowT <= 0) return
  const k = Math.min(1, Math.max(0, s.phaseT / s.windowT))
  const hurry = s.phaseT <= BEEP_SECONDS && Math.floor(a.t * BLINK_HZ * 2) % 2 === 0
  // Les 3 dernières secondes, la barre clignote en rouge avec les bips : le temps qui manque est le seul danger (F7).
  g.rect(BOX_X, BAR_Y, Math.round(BOX_W * k), BAR_H, hurry ? 'red' : 'white')
}

// Cartes à la place des boutons du téléphone ; cachées pendant la lecture, la bonne brille à la révélation.
function drawCards(s, g, a) {
  const q = currentQuestion(s)
  const open = q !== null && (s.phase === 'answer' || revealing(s))
  for (let i = 0; i < KEYS.length; i++) {
    const x = CARD_LEFT + (i % 2) * CARD_STEP_X
    const y = CARD_TOP + Math.floor(i / 2) * CARD_STEP_Y
    const good = revealing(s) && i === s.goodKey
    g.alpha(revealing(s) && !good ? DIM_ALPHA : 1)
    g.rect(x, y, CARD_W, CARD_H, 'panel')
    g.frame(x, y, CARD_W, CARD_H, KEY_COLORS[i])
    g.rect(x + CHIP_X, y + CHIP_X, CHIP_W, CARD_H - 2 * CHIP_X, KEY_COLORS[i])
    const text = open ? q[2 + s.perm[i]].slice(0, ANSWER_MAX) : HIDDEN_DOTS
    g.text(text, x + ANSWER_X, y + ANSWER_DY, open ? 'white' : 'gray')
    g.alpha(1)
    if (good) {
      g.glow(true)
      g.frame(x - 1, y - 1, CARD_W + 2, CARD_H + 2, 'white')
      g.glow(false)
    }
  }
}

// À la révélation : coche ou croix à gauche de la fusée, pastille de la couleur choisie à droite.
function drawMark(s, g, x, peak, key) {
  const right = key === s.goodKey
  const mark = right ? CHECK : CROSS
  g.rect(x + MARK_GAP, peak + MARK_CHIP, MARK_CHIP, MARK_CHIP, KEY_COLORS[key])
  // Croix rouge (F7) : aucune carte n'est rouge, la croix ne se confond pas avec une réponse.
  g.sprite(mark, x - MARK_GAP - mark[0].length, peak + 1, { color: right ? 'white' : 'red' })
}

function drawRocket(s, g, a, p) {
  const id = p.id
  const x = laneX(a, id)
  const peak = rocketTop(s, id)
  const base = peak + ROCKET.length
  const pick = s.picks[id]
  // La traînée relie la fusée à son pas de tir, où le pseudo reste écrit (B6).
  g.alpha(TRAIL_ALPHA)
  if (base < PAD_Y) g.line(x, base, x, PAD_Y, p.color)
  g.alpha(a.connected(p) ? 1 : OFF_ALPHA)
  g.rect(x - PAD_HALF, PAD_Y, 2 * PAD_HALF, 1, 'gray')
  g.sprite(ROCKET, x - Math.floor(ROCKET[0].length / 2), peak, { color: p.color })
  // La série en cours allonge la traînée jaune, jamais sous le pas de tir : le pseudo reste lisible (B6).
  const streak = Math.min(STREAK_TRAIL_MAX, s.stats[id].streak)
  if (streak >= STREAK_TRAIL_FROM && base < PAD_Y) {
    const trail = Math.min(streak * STREAK_TRAIL_PX, PAD_Y - base)
    g.rect(x - Math.floor(STREAK_TRAIL_W / 2), base, STREAK_TRAIL_W, trail, 'yellow')
  }
  const lit =s.flameT[id] > 0 || (s.phase === 'answer' && pick.key >= 0)
  if (lit || s.puffT[id] > 0) g.sprite(FLAME, x - Math.floor(FLAME[0].length / 2), base, { color: lit ? 'white' : 'gray' })
  if (s.boosted[id] && !revealing(s)) g.text('+50%', x, peak - BOOST_GAP, 'white', { align: 'center' })
  if (revealing(s) && pick.key >= 0) drawMark(s, g, x, peak, pick.key)
  g.alpha(1)
}

// Au-delà de 4 puis de 7 joueurs, les noms s'étagent sur 2 puis 3 rangées pour ne pas se chevaucher (B10).
function tagRows(a) {
  const n = a.players.length
  if (n >= TAG_THREE_ROWS_FROM) return 3
  return n >= TAG_TWO_ROWS_FROM ? 2 : 1
}

function drawTags(g, a) {
  const rows = tagRows(a)
  a.players.forEach(function (p) {
    const x = a.clamp(laneX(a, p.id), EDGE_X + TAG_HALF_MAX, a.W - EDGE_X - TAG_HALF_MAX)
    g.alpha(a.connected(p) ? 1 : OFF_ALPHA)
    g.tag(p, x, TAG_Y + (p.id % rows) * TAG_ROW_GAP)
  })
  g.alpha(1)
}

function drawRound(s, g, a) {
  g.clear('bg')
  drawSky(g)
  drawHeader(s, g, a)
  drawQuestion(s, g, a)
  drawTimeBar(s, g, a)
  drawCards(s, g, a)
  a.players.forEach(function (p) {
    drawRocket(s, g, a, p)
  })
  drawTags(g, a)
}

// Pseudo-hasard pur (question, identifiant, sel) : un robot ne modifie pas s et ne décale pas le hasard du jeu.
function botNoise(s, p, salt) {
  const noise = Math.sin(s.qi * HASH_MUL_ROUND + p.id * HASH_MUL_ID + s.botSalt + salt) * HASH_SCALE
  return noise - Math.floor(noise)
}

// Le robot ne lit que ce qu'un joueur voit, plus son savoir simulé (N9) : il appuie une fois, pendant la fenêtre,
// et met plus longtemps quand il ne sait pas.
function botInput(s, p) {
  const input = { a: false, b: false, c: false, d: false }
  if (s.phase !== 'answer' || s.picks[p.id].key >= 0) return input
  const knows = botNoise(s, p, HASH_SALT_KNOW) < (s.special === 'flash' ? BOT_KNOW_FLASH : BOT_KNOW)
  const react = BOT_REACT_MIN + botNoise(s, p, 0) * BOT_REACT_SPREAD + (knows ? 0 : BOT_HESITATE)
  if (s.elapsed < Math.min(react, s.windowT - BOT_MARGIN)) return input
  const shift = 1 + Math.floor(botNoise(s, p, HASH_SALT_KEY) * (KEYS.length - 1))
  input[KEYS[knows ? s.goodKey : (s.goodKey + shift) % KEYS.length]] = true
  return input
}

Arcadian.game({
  title: 'Quiz Fusée',
  tagline: 'Réponds juste et vite pour faire décoller ta fusée',
  players: { min: 1, max: 8 },
  controls: 'abcd',
  // NOTE 2026-11 : la manche finit par a.end() après la 12e question (90 à 130 s) ; 180 s ne sert que de filet,
  // pour qu'une partie en rythme calme où personne ne répond aille quand même au bout (environ 162 s).
  duration: 180,
  genre: ['libre', 'reflexe'],
  tags: ['quiz', 'culture-generale', 'questions', 'fusees', 'rapidite'],
  format: 'round',
  goal: 'versus',
  style: 'cosmos',
  music: 'fete',
  // NOTE 2026-11 : « Choisir » redit le a.tell de startRound (« CHOISIS LA COULEUR ») et chaque légende nomme la
  // couleur de son bouton, comme la pastille de sa carte. À changer ensemble (C5, S6) : littéraux seulement (S2).
  howto: {
    aim: 'Trouve la bonne réponse plus vite que les autres',
    pad: { a: 'Choisir le rose', b: 'Choisir le cyan', c: 'Choisir le vert', d: 'Choisir le jaune' },
    tips: ['Plus tu réponds vite, plus ta fusée monte', 'La dernière question compte double'],
  },
  options: {
    venue: { label: 'Nom du lieu', type: 'text', max: VENUE_MAX, default: 'HANGAR 3' },
    theme: {
      label: 'Thème',
      type: 'choice',
      choices: ['tout', 'culture', 'sciences', 'sport', 'cinema', 'geographie', 'nature'],
      default: 'tout',
    },
    pace: { label: 'Rythme', type: 'choice', choices: ['calme', 'normal', 'nerveux'], default: 'normal' },
    boost: { label: 'Propulseur', type: 'toggle', default: true, labels: { true: 'Avec propulseur', false: 'Sans propulseur' } },
  },
  init: initState,
  update: updateRound,
  draw: drawRound,
  bot: botInput,
})
