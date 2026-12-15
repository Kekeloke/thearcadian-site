/*
 * Noyau Arcadian : script classique, sans import, pour tourner tel quel dans une
 * balise script, dans l'iframe bac à sable et dans un contexte vm de Node.
 * Le même code fait foi côté validateur et côté écran hôte : un jeu validé se
 * comporte donc à l'identique en production.
 * Contrat : SPEC.md (ce que voit le jeu : étiquettes et rythmes au §2, qui est qui en B6, tour par tour
 * et phase tous ensemble au §12, écran privé au §13) et PROTOCOL.md §2, §8.1, §9.1 (coup en résolution),
 * §9.2 (écran privé : PHONE, paintPhone, hooks.screen), §9.3 (miroir) et §10.1 à §10.3 (étiquettes,
 * mots-clés, mode mixed, a.together, bandeau pour tout effectif, g.tag).
 * Invariants : même graine et mêmes entrées = mêmes états et mêmes images ; un jeu en temps réel ne
 * voit du tour par tour que a.together, sans effet et compté ; mixed = turns plus les phases tous
 * ensemble, dont l'état entre dans snapshot() et hash() ; phone ne fait que dessiner (a en lecture
 * seule) et un jeu sans phone ne voit aucune différence ; l'image privée n'est lue que par paintPhone.
 * Formats et buts (SPEC §14, PROTOCOL 11.1, blocs « Formats ») : un jeu sans format ni goal reste une
 * manche chacun pour soi, au même instantané et à la même empreinte qu'en v1.3 ; niveau, carte, issue et
 * record entrent dans snapshot() et hash() ; a.nextStage, a.win, a.lose déplacés sont comptés, sans effet.
 * Habillage (SPEC §16, PROTOCOL 11.1, blocs « Habillage ») : STYLES, MUSIC, g.image, a.intensity ; le style
 * néon rend les pixels de la v2.2.1, un jeu sans music reste muet ; style, musique et texture sont des effets,
 * hors de snapshot() et hash().
 * Monde (SPEC §15, PROTOCOL 11.1, blocs « Monde ») : une seule caméra, tenue par le noyau, qui cadre le
 * groupe ou défile ; le dessin du jeu est décalé, jamais le bandeau ; caméra et carte entrent dans
 * snapshot() et hash() seulement pour un jeu qui a un monde ; k.stats.untracked et k.stats.offView (O2).
 * Saisie (SPEC §17, PROTOCOL 13.1, blocs « Saisie ») : ASK, a.ask, a.answer, k.setAnswer, k.asks, hooks.ask ;
 * une réponse est une entrée, appliquée au début du pas suivant et portée par la bande du miroir ; l'état de
 * saisie entre dans snapshot() et hash() seulement quand une demande a été ouverte ; un robot répond sans
 * tirage ; k.stats.asks, answers, askBad (R1) et askRefused (R2).
 * Fiche (SPEC §18, PROTOCOL 15, bloc « Fiche ») : HOWTO, cleanHowto, howtoText, meta().howto toujours écrite
 * (auto: true pour un jeu qui n'en déclare pas) ; jamais d'exception, jamais dans snapshot() ni hash().
 * Ce qui fait rejouer (SPEC §19, PROTOCOL 16.1) : manette ab, a.sfx(name, step) (H6), a.announce (G1, G8) et
 * a.award (G1, E15), sprites 32 × 32, monde de 8 000 de haut et carte de 1 000 lignes (90 000 tuiles au plus) ;
 * annonce hors de snapshot() et hash(), titres dans snapshot() seulement ; k.awards(), ranking[i].award, k.stats.announces et awards.
 * v1.7 (PROTOCOL 17.2 à 17.6, blocs « Manches » et « Mode et sauvegarde ») : variants (resolveVariant, variantsOf,
 * meta(def, id), a.variant), format match (a.round, a.rounds, a.roundWins, a.roundEnd, cartes, revie, couronnes du
 * bandeau, result().rounds), robots à niveaux (players[i].bot et .level, k.addBot(pid, level)), sauvegarde (SAVE,
 * a.save, a.setSave, W1, result().saves) et bornes relâchées. Un jeu sans ces champs garde instantané, empreinte,
 * image et résultat d'avant : les champs neufs n'y entrent que s'il les déclare. Reprises : meta().turnOption (41),
 * destroy() des deux surfaces canvas (42), a.limitTurn (SDK-3, champ turn.limit seulement pendant un tour raccourci),
 * turn.order et a.turn.dir (champ turn.dir seulement en 'random'), a.holdTurn (turn.held et turn.holdUsed seulement
 * pendant un tour qui a eu un gel), troisième argument de hooks.turn ({ dir }, { held }), seize options (J1).
 * v1.8 (PROTOCOL 18) : theme (Q5 ; bandeau d'un jeu plat thémé à ses couleurs), sound (H7 ; meta().sound rend aussi
 * les couches des recettes), bets (W4, jamais en foule), a.stake et a.pot, forme des clés d'option (J1, OPTION_KEY).
 * v1.9 (finition de Boom Royal) : theme.players (Q5, couleurs des places), art et renderArt (Q6), group, hint, modes
 * et labels d'une option (J1), bets.shares (W4), phase de musique menu et sound.loops (H7), a.clock (G5) ; bandeau
 * et annonce d'un jeu plat thémé redessinés. Un jeu sans ces champs garde meta, instantané, empreinte et image.
 * v1.10 son (Q1-9, Q1-10, PROTOCOL §21.2) : quatre bus, compresseur « Télé », mono, setMix, suspend, resume, state,
 * latency ; voix bornées par nom et par priorité (sound.prio, H2), variation hors de l'état ; file des annonces d'un
 * jeu plat ; play ↔ tense sur un temps, en fondu croisé. Rien de tout cela n'entre dans snapshot() ni hash().
 * v1.11 (PROTOCOL 22.1, E16) : a.highlight et a.replaying, anneau privé du ralenti (replay: true), k.replayClip(),
 * k.replayLoad(clip) d'un noyau quiet, k.replayDiverged(), REPLAY ; rien dans snapshot() ni hash(). v1.12 : clés
 * d'art emote:<0 à 3> et EMOTES. Testé aussi par scripts/test-replay.js.
 * v1.13 (PROTOCOL 22.7, Y13) : a.sfx(name, { step, seat }) transposé de SFX_SEAT[place], hors état ; audio.play
 * admet −5 à +24 demi-tons. Testé aussi par scripts/test-son-place.js. rounds.option (PROTOCOL 22.13) : les
 * manches à gagner d'un match lues dans une option range (roundsOptionOf, roundRule). Testé par test-v17.js, 6 bis.
 * v1.14 (PROTOCOL 25, J11) : rapidité du jeu, pace et l'option standard rapidite (PACE, paceOn, optionsOf, paceArt) ;
 * horloge de jeu de create (gameAt, paceEdge) : update joué 0, 1 ou 2 fois par pas ; rien de neuf sans pace ni au défaut.
 * v1.14 (PROTOCOL 23.6, 23.7) : hints d'une option (J8, checkOptionHints), recopié dans meta ; music: true dans la
 * configuration d'un miroir qui sert d'écran (lot K1), sa musique de manche jouée comme chez l'hôte, hors état.
 * v1.15 (PROTOCOL 26, 2.12.1) : J12, une case à cocher se lit par son mot (checkOptionWords) ; message de M2 en tours
 * de table.
 * v1.15, suite (PROTOCOL 27) : g.vitals (points de vie au-dessus d'une chose, F23), howto.points (barème, cleanHowto),
 * a.tell(p, texte, { art }) (image du message, hooks.tell à trois arguments), a.setPlace (place d'arrivée, ranking).
 * v1.15, perso (PROTOCOL 28.1, 28.2, U1, U2) : cast (CAST, checkCast, meta().cast), a.players[i].shape (castShapes, hors
 * état), renderArt(def, key, surface, { color }) pour avatar:, SAFE_PLAYER_NAMES ; rien de neuf sans cast. Testé par
 * scripts/test-persos.js.
 * Testé par : scripts/test-sdk.js, scripts/test-turns.js, scripts/test-phone.js, scripts/test-mirror.js,
 * scripts/test-formats.js, scripts/test-world.js, scripts/test-style.js, scripts/test-saisie.js,
 * scripts/test-lq1-son.js et le validateur (sdk/validator/).
 */
(function (root) {
  'use strict';

  /*
   * Copies locales des globales : dans un contexte vm de Node, chaque lecture
   * d'une globale traverse un intercepteur coûteux. Le noyau tourne 5 400 pas
   * par manche simulée chez le validateur, la différence se compte en secondes.
   */
  var Math = root.Math;
  var Object = root.Object;
  var Array = root.Array;
  var String = root.String;
  var Error = root.Error;
  var isFinite = root.isFinite;
  var parseInt = root.parseInt;
  var Infinity = 1 / 0;

  var VERSION = '1.0.0';
  var W = 320;
  var H = 180;
  var TOP = 14;
  // Hauteur du bandeau d'un jeu pixel, lue par create() qui masque TOP (v1.10, Q1-4).
  var ArcadianTop = TOP;
  var DT = 1 / 60;
  var FPS = 60;

  var PALETTE = {
    bg: '#0a0a12', panel: '#0f0f1a', white: '#ffffff', gray: '#6b6b80', black: '#000000',
    pink: '#ff2d75', cyan: '#00f5ff', green: '#39ff14', yellow: '#ffd700', orange: '#ff6b35',
    purple: '#9945ff', red: '#ff1744', blue: '#2d7dff'
  };
  var PLAYER_COLORS = ['#39ff14', '#ff2d75', '#00f5ff', '#ffd700', '#ff6b35', '#9945ff', '#00ff88', '#ff1744'];
  var SFX = ['blip', 'coin', 'jump', 'shoot', 'hit', 'boom', 'power', 'bounce', 'lose', 'win'];
  var BUTTONS = ['a', 'b', 'c', 'd'];
  var SPRITE_KEYS = {
    w: 'white', k: 'black', p: 'pink', c: 'cyan', g: 'green', y: 'yellow',
    o: 'orange', v: 'purple', r: 'red', b: 'blue', s: 'gray'
  };

  // axes : 'dpad' (valeurs -1, 0, 1), 'stick' (analogique), 'lr' (x seul), 'none'.
  var CONTROLS = {
    'dpad': { axes: 'dpad', buttons: [] },
    'dpad+a': { axes: 'dpad', buttons: ['a'] },
    'dpad+ab': { axes: 'dpad', buttons: ['a', 'b'] },
    'stick': { axes: 'stick', buttons: [] },
    'stick+a': { axes: 'stick', buttons: ['a'] },
    'stick+ab': { axes: 'stick', buttons: ['a', 'b'] },
    'lr': { axes: 'lr', buttons: [] },
    'lr+a': { axes: 'lr', buttons: ['a'] },
    'tap': { axes: 'none', buttons: ['a'] },
    'abcd': { axes: 'none', buttons: ['a', 'b', 'c', 'd'] },
    // v1.6 (PROTOCOL 16.3) : deux gros boutons, pour les jeux à deux gestes ; en dernier, les dix d'avant gardent leur ordre.
    'ab': { axes: 'none', buttons: ['a', 'b'] }
  };

  // SPEC 2 : vocabulaire du catalogue ; une étiquette décrit un jeu sans le cadrer, 'libre' pour ce qui ne ressemble à rien.
  // NOTE 2026-11 (v1.7, PROTOCOL 17.6) : 'plateau' s'ajoute en dernier, les dix d'avant gardent leur ordre (copies de
  // lint.js, prompt.js et taxonomy.js comparées dans cet ordre).
  var GENRES = ['arene', 'course', 'reflexe', 'sport', 'strategie', 'memoire', 'hasard', 'bluff', 'cooperation', 'libre', 'plateau'];
  // SPEC 12 : trois rythmes ; 'mixed' alterne des tours et des phases tous ensemble.
  var MODES = ['realtime', 'turns', 'mixed'];
  var MAX_GENRES = 3;
  var MAX_TAGS = 5;
  // SPEC 2 : mot-clé de 2 à 16 caractères, minuscules sans accent, chiffres et tiret.
  var TAG_FORMAT = /^[a-z0-9-]{2,16}$/;
  var TURN_MIN_SECONDS = 3;
  var TURN_MAX_SECONDS = 30;
  // M2 : chaque joueur doit pouvoir jouer au moins deux tours à l'effectif maximum.
  var TURN_MIN_ROUNDS = 2;
  // Flux de hasard propre au tirage du premier joueur : le hasard du jeu (a.rand) n'en est pas décalé.
  var TURN_SEED_SALT = 0x85EBCA6B;
  // NOTE 2026-11 (v1.7, turn.order) : 'seat', l'ordre des places (rotation croissante, comportement d'avant), ou
  // 'random', où le sens de rotation se tire aussi à chaque manche, par un second tirage du flux du premier joueur.
  var TURN_ORDERS = ['seat', 'random'];
  // v1.7 (a.holdTurn) : gel cumulé du chrono par tour, en secondes ; au-delà, le chrono repart seul.
  var TURN_HOLD_MAX = 8;

  // NOTE 2026-12 (v1.10) : 'set' s'ajoute en dernier, l'ordre d'avant reste (copie de lint.js).
  var OPTION_TYPES = ['range', 'text', 'color', 'toggle', 'choice', 'set'];
  /*
   * v1.10 (SPEC §9, PROTOCOL 20.2) : option set, plusieurs cases d'une même tuile. Hors du jeu, sa valeur voyage en
   * masque entier (bit i pour choices[i]) : huit cases tiennent dans 0 à 255, que le relais admet déjà pour pick opt.
   */
  var OPTION_SET = Object.freeze({ CHOICES: Object.freeze([2, 8]), ID: /^[a-z][a-z0-9]{0,15}$/, MASK_MAX: 255 });
  /*
   * v1.10 (SPEC §15, O6 et O7, PROTOCOL 20.3) : cartes nommées aux départs prouvés égaux. Les plafonds de taille sont
   * ceux de MAP (O1). SQUARE : symétries qui échangent lignes et colonnes, sans sens sur une carte non carrée.
   */
  var MAPS = Object.freeze({
    MAX: 16, SIDE_MIN: 3, N: Object.freeze([2, 8]), SYMS: 'hvcrda', SQUARE: 'rda', SOLID: '#', SOLID_MAX: 8, LABEL: 24
  });
  /*
   * v1.10 (SPEC §9, J7, PROTOCOL 20.5) : préréglages, combinaisons nommées des options. KEY est réservée : l'hôte et la
   * manette envoient pick opt ['preset', id] par le même chemin que les options, une option de ce nom s'y confondrait.
   */
  var PRESETS = Object.freeze({ COUNT: Object.freeze([2, 4]), LABEL: Object.freeze([2, 16]), HINT: 60, KEY: 'preset' });
  /*
   * v1.14 (SPEC §3, §9, J11, PROTOCOL 25) : rapidité du jeu. Un jeu en temps réel qui déclare pace reçoit l'option KEY,
   * cinq crans (NOTE 2026-12 : « pace » est déjà une option de six jeux d'avant, d'où une autre clé, réservée aux seuls
   * jeux qui déclarent pace) ; au cran c, update joue RATES[c - 1] = [num, den] pas de jeu par pas du noyau (0, 1 ou 2 à chaque pas).
   * NOTE 2026-12 : fractions à petit dénominateur, le motif se répète en 2 à 5 images ; 0,9 (motif de 10 images) se voit
   * en hoquet. Clé réservée, hors du compte de J1 ; ses icônes (ART_KEYS) sont dessinées par le SDK, hors du compte de Q6.
   */
  var PACE = Object.freeze({
    KEY: 'rapidite', DEFAULT: 4, RATES: Object.freeze([[1, 2], [2, 3], [4, 5], [1, 1], [5, 4]].map(Object.freeze)),
    LABEL: 'Rapidité du jeu', HINT: 'Plus lente pour bien suivre, plus vive pour corser', GROUP: 16,
    WORDS: Object.freeze(['Très lente', 'Lente', 'Posée', 'Normale', 'Vive']),
    ART_KEYS: Object.freeze(['', '=1', '=2', '=3', '=4', '=5'].map(function (v) { return 'opt:rapidite' + v; }))
  });
  /*
   * v1.10 (SPEC §14, P10, PROTOCOL 20.7) : parties en deux camps égaux. SIZES : tailles t permises (t contre t, joué à
   * 2t) ; COUNT : nombre de tailles qu'un jeu déclare. Ni mode ni option : le chef de partie choisit à l'étape Camps.
   */
  var SIDES = Object.freeze({ SIZES: Object.freeze([2, 3, 4]), COUNT: Object.freeze([1, 3]) });
  /*
   * J1 (v1.8, PROTOCOL 18) : forme d'une clé d'option, la même au relais (pick), chez l'hôte, sur la manette et au lint.
   * NOTE 2026-11 : sans elle, le noyau acceptait botLevel (tempo-neon) que le relais, plus strict, refusait : l'option
   * n'apparaissait jamais chez le chef de partie. Les majuscules après la première lettre restent permises (botLevel).
   */
  var OPTION_KEY = /^[a-z][a-zA-Z0-9]{0,15}$/;
  var DEF_REQUIRED = ['title', 'tagline', 'players', 'controls', 'duration', 'init', 'update', 'draw'];

  // Plafonds de SPEC, regroupés ici pour que le validateur et l'hôte lisent les mêmes.
  var LIMITS = {
    primitives: 3000, glows: 20, sfxPerSecond: 8, arrayLength: 500, burst: 40,
    // v1.7 (PROTOCOL 17.6) : seize options (six avant la v1.7, douze à ses débuts).
    rumbleMs: 400, tellChars: 20, minEndSeconds: 5, spriteSize: 32, options: 16,
    particles: 400, popups: 40, errors: 200, stateNodes: 20000
  };
  /*
   * v1.7 (PROTOCOL 17.2 à 17.5) : modes d'un même jeu, format match, robots à niveaux, sauvegarde du joueur.
   * VARIANT_FIELDS : ce qu'un mode peut remplacer ; les fonctions restent communes et lisent a.variant.
   * ROUNDS : bornes de def.rounds et durée des cartes de manche, en pas (comme la carte de niveau).
   */
  var VARIANT = Object.freeze({ MIN: 2, MAX: 4, ID: /^[a-z][a-z0-9]{1,11}$/, LABEL: Object.freeze([2, 16]) });
  // NOTE 2026-11 (v1.8) : bets s'ajoute en dernier, un mode peut avoir ses propres mises ; theme et sound restent ceux
  // de la base (un mode ne change ni l'habillage ni les fichiers que l'écran a déjà lus).
  // NOTE 2026-12 (v1.10) : presets puis sides s'ajoutent en dernier (un mode a ses préréglages et ses camps) ; maps
  // reste à la base. v1.14 : pace, qu'un mode peut refuser (false) ou prendre pour lui seul.
  var VARIANT_FIELDS = ['label', 'mode', 'turn', 'format', 'goal', 'stages', 'rounds', 'duration', 'players', 'controls',
    'howto', 'world', 'camera', 'music', 'tagline', 'bets', 'presets', 'sides', 'pace'];
  var ROUNDS = Object.freeze({ WINS: Object.freeze([1, 9]), MAX: 15, CARD: 90 });
  /*
   * v1.11 (PROTOCOL 22.1, E16) : bornes du ralenti du coup décisif, en pas de 1/60 s. EVERY copies espacées, RING au
   * plus, entrées des INPUTS derniers pas ; la fenêtre montre BEFORE pas avant le coup et AFTER après, SHOW au plus ;
   * MAX_SNAP caractères JSON par copie ; MIN_STEPS de partie au moins ; LABEL caractères de a.highlight.
   */
  var REPLAY = Object.freeze({
    EVERY: 60, RING: 5, INPUTS: 300, BEFORE: 180, AFTER: 60, SHOW: 240, MAX_SNAP: 200000, MIN_STEPS: 300, LABEL: 16
  });
  // Fins qui méritent un ralenti : a.end (éliminations comprises), le chrono, le match joué ; jamais un départ.
  var REPLAY_ENDS = ['end', 'time', 'match'];
  var BOT_LEVEL = Object.freeze({ MIN: 1, MAX: 5, DEFAULT: 3 });
  var SAVE = Object.freeze({ CHARS: 2000 });
  // F21 : palette propre d'un jeu plat.
  var OWN_PALETTE = Object.freeze({ MAX: 32, NAME: /^[a-z][a-z0-9]{0,11}$/ });
  /*
   * v1.8 (SPEC 16 et 22, PROTOCOL 18) : habillage propre d'un jeu plat (theme, Q5), son du jeu (sound, H7), mises (bets).
   * FONTS : polices servies par le site (web/assets/fonts/, licences dans LICENCES.txt), posées en @font-face par
   * l'hôte, la manette et le miroir, jamais dans le bac à sable dont la CSP n'admet aucune police (frame.js).
   * NOTE 2026-11 : plages de web/css/base.css (celles de Google Fonts) ; le latin étendu ne se télécharge que si
   * la page en affiche un caractère.
   */
  var RANGE_LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, ' +
    'U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
  var RANGE_LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, ' +
    'U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
  function fontEntry(family, weight, slug) {
    return Object.freeze({ family: family, weight: weight, fallback: 'sans-serif', files: Object.freeze([
      Object.freeze({ src: '/assets/fonts/' + slug + '-latin.woff2', range: RANGE_LATIN }),
      Object.freeze({ src: '/assets/fonts/' + slug + '-latin-ext.woff2', range: RANGE_LATIN_EXT })
    ]) });
  }
  var FONTS = Object.freeze({
    fredoka: fontEntry('Fredoka', '300 700', 'fredoka'),
    nunito: fontEntry('Nunito', '200 1000', 'nunito')
  });
  /*
   * Q5 : huit rôles, tous écrits, chacun un nom de la palette du jeu ; contrastes WCAG de ink et accent sur bg.
   * v1.9 : players (facultatif), huit noms de la palette, couleurs des places 0 à 7 à la place de PLAYER_COLORS :
   * toutes distinctes, chacune à PLAYER_CONTRAST au moins sur bg (une pastille pleine porte son pseudo en bg).
   * NOTE 2026-12 : 'players' s'ajoute en dernier, les quatre clés d'avant gardent leur ordre (copie de lint.js).
   * v1.10 : 'sides' en dernier, deux noms de la palette, couleurs des camps 0 et 1 (liseré, fanion, score du camp).
   */
  var THEME = Object.freeze({
    KEYS: Object.freeze(['font', 'colors', 'radius', 'border', 'players', 'sides']),
    COLORS: Object.freeze(['bg', 'panel', 'ink', 'muted', 'accent', 'accent2', 'good', 'bad']),
    RADIUS: Object.freeze([0, 28]), BORDER: Object.freeze([0, 6]), DEFAULT_RADIUS: 12, DEFAULT_BORDER: 2,
    INK: 4.5, ACCENT: 3, PLAYERS: 8, PLAYER_CONTRAST: 3,
    // v1.10 (Q5 étendue, Q1-1) : muted lu comme du texte, good et bad comme des repères ; écart ΔE2000 entre deux places.
    MUTED: 4.5, STATUS: 3, PLAYER_DE: 10
  });
  /*
   * v1.10 (Q1-1, SPEC §23.1) : couleurs de places d'un jeu plat sans theme.players, et de l'option « Couleurs
   * contrastées ». Sept teintes d'Okabe et Ito (https://jfly.uni-koeln.de/color/) et un blanc cassé à la place de leur
   * noir, illisible sur un fond sombre. NOTE 2026-12 : l'ordre sépare d'abord la luminosité (jaune puis bleu) ; écart
   * ΔE2000 relevé sous les trois simulations de CVD : 47 à deux places, 20 à quatre, 10,9 à huit (seuil PLAYER_DE).
   * Le blanc cassé (240) évite les canaux à 255, que les télés rendent délavés.
   */
  var SAFE_PLAYER_COLORS = Object.freeze(['#f0e442', '#0072b2', '#d55e00', '#56b4e9', '#cc79a7', '#009e73', '#f0f0f0', '#e69f00']);
  /*
   * v1.15, perso (SPEC §24, U1 à U4, PROTOCOL §28) : chacun choisit son perso et sa couleur (une de theme.players)
   * (une de cast.shapes) ; jamais deux joueurs au même perso. Une paire s'écrit c × 8 + s dans les messages (PAIRS).
   * NOTE 2026-12 (perso) : SAFE_PLAYER_NAMES nomme les couleurs sûres que l'hôte montre sous « Couleurs contrastées » ;
   * sans elle, le nom déclaré (« Vert ») aurait désigné du jaune. Même ordre que SAFE_PLAYER_COLORS.
   */
  var CAST = Object.freeze({ COLORS: 8, SHAPES: Object.freeze([2, 8]), ID: '^[a-z][a-z0-9-]{0,15}$', LABEL: 16, COLOR_LABEL: 12, PAIRS: 64 });
  var CAST_ID = new RegExp(CAST.ID);
  var SAFE_PLAYER_NAMES = Object.freeze(['Jaune', 'Bleu', 'Vermillon', 'Ciel', 'Mauve', 'Vert', 'Blanc', 'Orange']);
  /*
   * v1.10 (Q5, Q1-1) : matrices de Machado, Oliveira et Fernandes (2009), sévérité 1,0, appliquées en sRGB linéaire.
   * Coefficients recopiés de la table de l'article ; le ΔE2000 suit Sharma, Wu et Dalal (2005), vérifié sur leurs
   * paires d'essai (2,0425 pour la première). lint.js reprend ces fonctions par ArcadianKernel.CVD.
   */
  var CVD_MATRICES = Object.freeze({
    prot: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deut: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    trit: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  });
  var CVD = Object.freeze({
    deut: CVD_MATRICES.deut, prot: CVD_MATRICES.prot, trit: CVD_MATRICES.trit, KINDS: Object.freeze(['deut', 'prot', 'trit']),
    simulate: cvdSimulate, linear: cvdLinear, lab: cvdLab, deltaE2000: deltaE2000Of, closest: cvdClosest
  });
  // v1.10 (Y1, Y2, SPEC §23.4) : zone sûre de 5 % (16 × 9 px logiques) et plancher de hauteur d'un texte.
  var SAFE_ZONE = Object.freeze({ X: 16, Y: 9 });
  var TEXT_MIN = 4.4;
  var TEXT_MIN_HUD = 5;
  /*
   * v1.10 (Q1-4) : hauteur du bandeau d'un jeu plat. Son contenu (14 px logiques, comme le bandeau d'avant) descend
   * dans la zone sûre, son fond va jusqu'au bord : 9 + 14. NOTE 2026-12 : a.top d'un jeu plat vaut donc 23, celui d'un
   * jeu pixel reste 14 (aperçus à l'octet).
   */
  var HUD_FLAT_TOP = SAFE_ZONE.Y + 14;
  // v1.10 (Q1-7) : lissage de la cible de la caméra (secondes) et marge de cadrage autour du groupe (px logiques).
  var CAM_EASE = Object.freeze({ SECONDS: 0.6, MARGIN_X: 16, MARGIN_Y: 9 });
  // v1.10 (Q1-8) : secousse par traumatisme (Eiserloh, GDC 2016) : amplitude trauma² × AMP, décroissance par seconde.
  var SHAKE = Object.freeze({ AMP: 4, DECAY: 0.5, KNOT: 4 });
  // v1.10 (Q1-14) : carte « BALLE DE MATCH », en pas ; elle vit dans la carte de manche (ROUNDS.CARD vaut aussi 90).
  var MATCH_POINT_FRAMES = 90;
  /*
   * H7 : son propre d'un jeu. Les fichiers (MP3) sont servis par le site sous web/assets/audio/<slug>/, lus par
   * l'écran et passés au bac à sable en ArrayBuffer (begin.sounds). NOTE 2026-11 : les poids (en octets, ko de
   * 1 000) sont contrôlés par le validateur et la fabrication ; le noyau ne voit jamais les fichiers. Une recette
   * est une liste de couches ['tone', onde, f0, f1, début, durée, volume] ou ['noise', f0, f1, début, durée, volume],
   * celles des dix sons communs.
   */
  /*
   * v1.9 : phase 'menu' (choix du mode et réglages de l'avant-partie ; sans fichier, celui du salon continue) et loops,
   * { phase: [début, fin] } en secondes : point de reprise de la boucle d'une musique, pour qu'elle reparte sans creux
   * ni phrase coupée. LOOP : borne de fin, et durée minimale d'une boucle (une reprise plus courte bégaierait).
   * NOTE 2026-12 : 'menu' et 'loops' s'ajoutent en dernier, l'ordre d'avant reste (copies de lint.js).
   */
  var SOUND = Object.freeze({
    // v1.10 (H2, Q1-10) : prio en dernier, table à part (nom → priorité) pour ne pas changer files ni recipes.
    KEYS: Object.freeze(['files', 'music', 'recipes', 'credits', 'loops', 'prio']),
    NAME: /^[a-z][a-z0-9]{0,15}$/, FILE: /^[a-z0-9][a-z0-9-]{0,47}\.mp3$/, NAMES: 32,
    PHASES: Object.freeze(['lobby', 'play', 'tense', 'podium', 'menu']),
    LICENSES: Object.freeze(['CC0-1.0', 'CC-BY-4.0', 'OFL', 'MIT']),
    LAYERS: 8, WAVES: Object.freeze(['sine', 'square', 'sawtooth', 'triangle']),
    FREQ: Object.freeze([20, 12000]), SPAN: 2, MIN_DUR: 0.01, CREDIT: 120, SOURCE: 300,
    SFX_BYTES: 400000, MUSIC_BYTES: 3000000, GAME_BYTES: 12000000,
    LOOP: Object.freeze({ END: 600, MIN: 2 })
  });
  /*
   * Mises d'or (SPEC 22) : bornes d'un bets, pas proposés au chef de partie, partage de la cagnotte.
   * v1.9 : shares (facultatif), parts de la cagnotte en pour cent selon le nombre de miseurs : ligne k pour k + 1
   * miseurs, k + 1 entiers décroissants de somme 100 ([[100], [80, 20], [67, 23, 10]]) ; SHARES lignes au plus.
   */
  var BETS = Object.freeze({
    KEYS: Object.freeze(['min', 'max', 'step', 'default', 'shares']), MIN: 0, MAX: 100000,
    STEP: Object.freeze([1, 10, 100]), DEFAULT: 10, POTS: Object.freeze(['rangs', 'gagnant']), SHARES: 8
  });
  /*
   * v1.9 : illustrations d'un jeu (art: { keys, draw(g, key, a) }), rendues en PNG par la fabrication des aperçus et
   * montrées par l'hôte et la manette (couverture, une image par mode, icônes des réglages et de leurs valeurs,
   * objets, avatars, astuces). Repère 320 × 180 pour cover, mode: et tip:, 100 × 100 pour opt:, item: et avatar:.
   * Une clé devient un nom de fichier (: en -, = en _) : minuscules, chiffres et tiret seulement, sauf la clé d'option.
   * v1.10 (Q6, PROTOCOL 20.5) : preset:<id>, illustration d'un préréglage, repère 100 × 100 comme une icône de réglage.
   * v1.12 (Q6, PROTOCOL 22.3) : emote:<0 à 3>, les quatre émotes dessinées par le jeu (EMOTES), repère 100 × 100 ; ajoutée
   * en dernier dans l'expression, que lint.js recopie à l'octet.
   */
  var EMOTES = 4;
  var ART = Object.freeze({
    MAX: 128,
    KEY: /^(cover|mode:[a-z][a-z0-9]{1,11}|opt:[a-z][a-zA-Z0-9]{0,15}(=[a-z0-9-]{1,24})?|item:[a-z][a-z0-9-]{0,23}|avatar:[0-7]|tip:[0-9]|preset:[a-z][a-z0-9]{1,11}|emote:[0-3])$/,
    WIDE: Object.freeze([320, 180]), SQUARE: Object.freeze([100, 100])
  });
  /*
   * v1.9 (J1) : champs de présentation d'une option, pour les tuiles de réglages : group (rubrique), hint (phrase d'aide),
   * modes (ids des modes où elle compte ; ailleurs, l'hôte la cache), labels ({ valeur: libellé }, la valeur en mots).
   * Textes lus en DOM, comme la fiche : caractères de HOWTO.CHARS.
   */
  var OPTION_META = Object.freeze({ GROUP: 16, HINT: 60, LABEL: 24 });
  /*
   * v1.6 (PROTOCOL 16.1) : annonce des grands moments et titre de fin. Durées en pas : 72 pas à l'écran, dont 6 de
   * surgissement en taille 2 et 24 de fondu ; une annonce moins de 180 pas après la précédente est consignée (G8).
   */
  var ANNOUNCE = Object.freeze({ CHARS: 14, FRAMES: 72, POP: 6, FADE: 24, GAP: 180, SIZE: 3 });
  /*
   * v1.10 (SPEC §16, PROTOCOL 20.9) : la musique baisse d'elle-même sous une annonce, sinon les musiques en fichier,
   * à gain constant, la couvrent. Secondes sur l'horloge audio : descente, palier ajouté aux 72 pas de l'annonce, remontée.
   */
  var DUCK = Object.freeze({ LEVEL: 0.35, DOWN: 0.08, HOLD: 0.3, UP: 0.4 });
  /*
   * v1.10 (Q1-10, SPEC §23.1, PROTOCOL §21.1) : file des annonces (MAX à l'écran ou en attente, texte identique refusé
   * avant REPEAT_MS, bande à WIDTH de la largeur en rendu plat) et voix d'un même son (PER_NAME au plus, REARM_MS entre
   * deux départs, variation de ±PITCH en hauteur et ±GAIN_DB en volume). PRIO : priorité d'un son, 3 par défaut (H2).
   * NOTE 2026-12 : hiérarchie inspirée de « Play by Sound » (GDC) : la mèche passe avant le tic-tac.
   */
  var ANNOUNCE_QUEUE = Object.freeze({ MAX: 2, REPEAT_MS: 35000, WIDTH: 0.8 });
  var VOICES = Object.freeze({ PER_NAME: 4, REARM_MS: 40, PITCH: 0.03, GAIN_DB: 1 });
  var PRIO = Object.freeze({ MIN: 1, MAX: 5, DEFAULT: 3 });
  // Voix simultanées toutes confondues : la borne de H2 (8 par seconde), au-delà la plus basse priorité part.
  var VOICE_TOTAL = 8;
  /*
   * v1.10 (Q1-9) : quatre bus de l'écran, un volume chacun ; préréglage « Télé » (compresseur doux, pour des haut-parleurs
   * de téléviseur) par défaut, « Home cinéma » sans compression. Passage play → tense sur une grille de TENSE_GRID s
   * quand la piste n'a pas de boucle déclarée, en fondu croisé de TENSE_FADE s.
   */
  var BUSES = Object.freeze(['music', 'sfx', 'voice', 'ui']);
  var COMP = Object.freeze({ TV: Object.freeze({ threshold: -18, ratio: 3, attack: 0.005 }) });
  var MIX_PRESETS = Object.freeze(['tv', 'cinema']);
  var TENSE_GRID = 2;
  var TENSE_FADE = 0.5;
  var AWARD = Object.freeze({ CHARS: 16 });
  /*
   * v1.10 (Q1-12, SPEC §23.2, PROTOCOL §21.1) : arrêt sur image (MAX pas par appel, PER_SEC pas figés par fenêtre de
   * WINDOW pas) et cause d'une élimination (bande de FRAMES pas sur la télé, MAX caractères ; SHOWN bandes à la fois).
   * NOTE 2026-12 : bornes posées faute d'en avoir dans le plan (PROTOCOL §21.9, point 6), à recaler à l'essai.
   */
  var HITSTOP = Object.freeze({ MAX: 6, PER_SEC: 12, WINDOW: 60 });
  var CAUSE = Object.freeze({ FRAMES: 72, MAX: 24, SHOWN: 3 });
  /*
   * v1.10 (Q1-13) : tirage à distribution pseudo-aléatoire. PRD_C[c - 1] est la constante C d'une chance p = c / 100
   * (c de 1 à 80) : au n-ième essai depuis le dernier succès, la chance vaut min(1, C × n). Calculée hors ligne par
   * bissection sur l'espérance du nombre d'essais (fréquence obtenue à 5e-7 près de p), six chiffres significatifs.
   */
  var PRD_C = Object.freeze([0.000156042, 0.000620088, 0.00138618, 0.00244856, 0.00380166, 0.00544011, 0.00735871,
    0.00955242, 0.0120164, 0.0147458, 0.0177363, 0.0209832, 0.0244824, 0.0282297, 0.0322209, 0.0364523, 0.0409199,
    0.0456201, 0.0505493, 0.055704, 0.0610808, 0.0666764, 0.0724875, 0.0785111, 0.0847441, 0.0911835, 0.0978264, 0.10467,
    0.111712, 0.118949, 0.126379, 0.134001, 0.141805, 0.14981, 0.157983, 0.166329, 0.174909, 0.183625, 0.192486, 0.201547,
    0.21092, 0.220365, 0.229899, 0.23954, 0.249307, 0.259872, 0.270453, 0.281008, 0.291552, 0.302103, 0.312677, 0.323291,
    0.33412, 0.34737, 0.360398, 0.373217, 0.38584, 0.398278, 0.410545, 0.42265, 0.434604, 0.446419, 0.458104, 0.46967,
    0.481125, 0.492481, 0.507463, 0.529412, 0.550725, 0.571429, 0.591549, 0.611111, 0.630137, 0.648649, 0.666667,
    0.684211, 0.701299, 0.717949, 0.734177, 0.75]);
  // Sacs de a.bag (KEYS sacs, ITEMS éléments chacun) et clés de a.prd ; chance p de a.prd entre P[0] et P[1].
  var BAG = Object.freeze({ KEYS: 16, ITEMS: 64 });
  var PRD_KEYS = 16;
  var PRD_P = Object.freeze([0.01, 0.8]);
  /*
   * v1.10 (Q1-15, Y7) : aides choisies par chaque joueur. LABEL, STEP et COST en caractères, comme lint.js ; DURATIONS :
   * durée médiane déclarée d'un mode, en secondes (B17, lue par bench.js).
   */
  var AIDS = Object.freeze({
    STEPS_MIN: 4, STEPS_MAX: 6, ASSIST_MAX: 2, LABEL: Object.freeze([2, 24]), STEP: Object.freeze([2, 16]),
    COST: Object.freeze([2, 40])
  });
  var MEDIAN_SECONDS = Object.freeze([30, 3600]);
  // a.sfx(name, step) : une octave au plus au-dessus de la note de base (H6).
  var SFX_STEP_MAX = 12;
  /*
   * v1.13 (Q4-4, SPEC §8, Y13, PROTOCOL 22.7) : intervalle de chaque place, en demi-tons de la gamme pentatonique
   * majeure, ajouté au step de a.sfx(name, { step, seat }). Pentatonique parce que deux places qui sonnent ensemble ne
   * jurent jamais ; les quatre premières places restent près de la note de base, où les sons communs sont dessinés.
   * L'écran reprend la même table pour le son d'une émote (§22.3) : une seule source, exportée.
   */
  var SFX_SEAT = Object.freeze([0, 2, 4, 7, 9, -3, -5, 12]);
  // Bornes de audio.play(name, semis) : la place la plus grave sans step, la plus aiguë au step le plus haut.
  var SFX_SEMIS_MIN = -5;
  var SFX_SEMIS_MAX = SFX_STEP_MAX + 12;

  function DefError(rule, message) {
    var e = new Error('[' + rule + '] ' + message);
    e.rule = rule;
    // setPrototypeOf plutôt que class : le fichier doit rester évaluable partout sans transpilation.
    Object.setPrototypeOf(e, DefError.prototype);
    return e;
  }
  DefError.prototype = Object.create(Error.prototype);
  DefError.prototype.constructor = DefError;
  // NOTE 2026-11 : le nom vit sur le prototype, posé au chargement. Le validateur gèle les objets
  // intrinsèques avant de charger le jeu ; écrire e.name sur chaque erreur lèverait alors un
  // TypeError (Error.prototype.name n'est plus modifiable) à la place de l'erreur attendue.
  DefError.prototype.name = 'DefError';

  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }
  function isNum(v) {
    return typeof v === 'number' && isFinite(v);
  }
  function isInt(v) {
    return isNum(v) && Math.floor(v) === v;
  }
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // mulberry32 : petit, rapide, et surtout identique dans tous les moteurs JavaScript.
  function mulberry32(seed) {
    var st = seed >>> 0;
    return function () {
      st = (st + 0x6D2B79F5) >>> 0;
      var t = st;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Les graines arrivent parfois en chaîne (code de salle, slug) : on les ramène à un entier 32 bits.
  function seedToInt(seed) {
    if (isNum(seed)) return seed >>> 0;
    var str = String(seed === undefined || seed === null ? 'arcadian' : seed);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Ce que la décomposition NFD de cleanText ne ramène pas à une lettre de G1 : lettres barrées ou liées,
  // ponctuation typographique. Les lettres accentuées n'y figurent plus, NFD les traite toutes.
  var ACCENTS = {
    'Æ': 'AE', 'Œ': 'OE', 'Ø': 'O', 'Ł': 'L', 'Đ': 'D', 'Ð': 'D', 'Þ': 'TH', 'ẞ': 'SS',
    '’': "'", '‘': "'", '`': "'", '–': '-', '—': '-', '…': '...'
  };
  // G1, plus le signe = : l'exemple de la règle C5 (« A = SAUTER ») l'emploie, il doit donc passer.
  var TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,!?:+-/'%=";
  // Codes ASCII que cleanText rend tels quels : 1 déjà permis, 2 permis une fois en majuscules (raccourci du g plat).
  var PLAIN_CHARS = [];
  for (var pc = 0; pc < 128; pc++) {
    var pch = String.fromCharCode(pc);
    PLAIN_CHARS.push(ACCENTS[pch] !== undefined ? 0 : TEXT_CHARS.indexOf(pch) >= 0 ? 1 :
      TEXT_CHARS.indexOf(pch.toUpperCase()) >= 0 ? 2 : 0);
  }

  /*
   * Met en majuscules, retire les accents, et remplace tout caractère hors G1 par
   * une espace. Retourne aussi le nombre de remplacements pour que l'appelant
   * puisse consigner l'écart.
   * NOTE 2026-11 : tout caractère hors ASCII est décomposé (NFD) et perd ses diacritiques, comme le fait l'hôte
   * pour a.tell (shell.js). Avant, seules les lettres précomposées de Latin-1 étaient connues : un accent arrivé
   * décomposé (« E » puis l'accent, selon le clavier du téléphone) coupait le mot d'une espace, et « Ł » ou
   * « Ś » disparaissaient. Le relais filtre la saisie par cette même fonction. Un caractère que NFD éclate en
   * plusieurs (syllabe coréenne) reste un seul caractère refusé.
   */
  function cleanText(value) {
    var src = String(value === undefined || value === null ? '' : value).toUpperCase();
    var out = '';
    var bad = 0;
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (src.charCodeAt(i) > 127) {
        var base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (base === '') continue;
        if (base.length === 1) ch = base;
      }
      if (ACCENTS[ch] !== undefined) ch = ACCENTS[ch];
      for (var j = 0; j < ch.length; j++) {
        var c = ch.charAt(j);
        if (TEXT_CHARS.indexOf(c) >= 0) out += c;
        else { out += ' '; bad++; }
      }
    }
    return { text: out, bad: bad };
  }

  /*
   * Police 5x7 : une lettre = 7 caractères, un par ligne, en base 32 (5 bits,
   * le bit de poids fort est le pixel de gauche). Ce codage tient la police
   * entière dans le source du noyau, donc aucune image à charger dans le bac à sable.
   */
  var FONT_SRC = {
    A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg',
    G: 'ehgnhhe', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv',
    M: 'hrllhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih',
    S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllrh', X: 'hha4ahh',
    Y: 'hha4444', Z: 'v1248gv',
    '0': 'ehjlphe', '1': '4c4444e', '2': 'eh1248v', '3': 'u11e11u', '4': '26aiv22',
    '5': 'vgu11he', '6': '68guhhe', '7': 'v124888', '8': 'ehhehhe', '9': 'ehhf12c',
    ' ': '0000000', '.': '00000cc', ',': '0000c48', '!': '4444404', '?': 'eh12404',
    ':': '0cc0cc0', '+': '044v440', '-': '000v000', '/': '11248gg', "'": '4480000',
    '%': 'pp248jj', '=': '00v0v00'
  };
  var FONT = {};
  Object.keys(FONT_SRC).forEach(function (ch) {
    var rows = [];
    for (var i = 0; i < 7; i++) rows.push(parseInt(FONT_SRC[ch].charAt(i), 32));
    FONT[ch] = rows;
  });
  var CHAR_W = 6;
  var CHAR_H = 7;

  // Largeur visible : le dernier caractère ne compte pas son espacement.
  function textWidth(str, size) {
    return str.length === 0 ? 0 : (str.length * CHAR_W - 1) * size;
  }

  /*
   * Trame un texte déjà nettoyé et placé, par segments horizontaux plutôt que pixel par pixel :
   * trois fois moins d'appels au canvas. Hors de create() parce que paintPhone s'en sert aussi
   * pour redessiner une image privée sur le téléphone, sans manche autour.
   */
  function paintText(surface, str, x, y, css, size) {
    for (var i = 0; i < str.length; i++) {
      var rows = FONT[str.charAt(i)];
      var gx = x + i * CHAR_W * size;
      if (!rows || gx > W || gx + 5 * size < 0) continue;
      for (var r = 0; r < CHAR_H; r++) {
        var bits = rows[r];
        var c = 0;
        while (c < 5) {
          if (!(bits & (16 >> c))) { c++; continue; }
          var run = 1;
          while (c + run < 5 && (bits & (16 >> (c + run)))) run++;
          surface.rect(gx + c * size, y + r * size, run * size, size, css);
          c += run;
        }
      }
    }
  }

  /*
   * Petite police 3 × 5 du bandeau (PROTOCOL 10.3) : au-delà de 4 joueurs, le pseudo passe au-dessus du
   * score et 8 lettres doivent tenir dans 35 pixels. Une lettre = 5 chiffres octaux, un par ligne (bit de
   * poids fort à gauche), sur le jeu de caractères de TEXT_CHARS. Elle n'est jamais offerte au jeu.
   */
  var TINY_SRC = {
    A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755',
    I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644',
    Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255',
    Y: '55222', Z: '71247',
    '0': '75557', '1': '26227', '2': '61247', '3': '61216', '4': '55711', '5': '74616', '6': '34757',
    '7': '71222', '8': '75757', '9': '75716',
    ' ': '00000', '.': '00002', ',': '00024', '!': '22202', '?': '61202', ':': '02020', '+': '02720',
    '-': '00700', '/': '11244', "'": '22000', '%': '51245', '=': '07070'
  };
  var TINY = {};
  Object.keys(TINY_SRC).forEach(function (ch) {
    var rows = [];
    for (var i = 0; i < 5; i++) rows.push(parseInt(TINY_SRC[ch].charAt(i), 8));
    TINY[ch] = rows;
  });
  var TINY_W = 4;
  var TINY_H = 5;

  function tinyWidth(str) {
    return str.length === 0 ? 0 : str.length * TINY_W - 1;
  }

  // Même tramage par segments que paintText, sur trois colonnes.
  function paintTiny(surface, str, x, y, css) {
    // Bloc Rendu plat : l'adaptateur d'un jeu plat écrit la police vectorielle resserrée dans les mêmes cases.
    if (typeof surface.tiny === 'function') { surface.tiny(str, x, y, css); return; }
    for (var i = 0; i < str.length; i++) {
      var rows = TINY[str.charAt(i)];
      if (!rows) continue;
      for (var r = 0; r < TINY_H; r++) {
        var c = 0;
        while (c < 3) {
          if (!(rows[r] & (4 >> c))) { c++; continue; }
          var run = 1;
          while (c + run < 3 && (rows[r] & (4 >> (c + run)))) run++;
          surface.rect(x + i * TINY_W + c, y + r, run, 1, css);
          c += run;
        }
      }
    }
  }

  function checkOption(key, o) {
    if (!isObj(o)) throw DefError('J1', "l'option « " + key + ' » doit être un objet');
    if (typeof o.label !== 'string' || o.label.trim().length === 0) {
      throw DefError('J1', "l'option « " + key + ' » doit avoir un libellé (label)');
    }
    if (OPTION_TYPES.indexOf(o.type) < 0) {
      throw DefError('J1', "l'option « " + key + ' » a un type inconnu : ' + String(o.type));
    }
    var bad = function (why) {
      return DefError('J1', "l'option « " + key + ' » (' + o.type + ') ' + why);
    };
    if (o.type === 'range') {
      if (!isInt(o.min) || !isInt(o.max) || o.min > o.max) throw bad('demande min et max entiers, min ≤ max');
      if (!isInt(o.default) || o.default < o.min || o.default > o.max) throw bad('a un défaut hors de [min, max]');
    } else if (o.type === 'text') {
      if (o.max !== undefined && (!isInt(o.max) || o.max < 1 || o.max > 40)) throw bad('demande max entier de 1 à 40');
      if (typeof o.default !== 'string' || o.default.length > textMax(o)) throw bad('a un défaut absent ou trop long');
    } else if (o.type === 'color') {
      if (!isPaletteName(o.default)) throw bad('a un défaut qui n\'est pas un nom de palette');
    } else if (o.type === 'toggle') {
      if (typeof o.default !== 'boolean') throw bad('demande un défaut true ou false');
    } else if (o.type === 'set') {
      checkSetOption(o, bad);
    } else {
      var ok = Array.isArray(o.choices) && o.choices.length > 0 &&
        o.choices.every(function (c) { return typeof c === 'string' && c.length > 0; });
      if (!ok) throw bad('demande une liste choices de chaînes non vides');
      if (o.choices.indexOf(o.default) < 0) throw bad('a un défaut absent de choices');
    }
    checkOptionMeta(o, bad);
    checkOptionHints(key, o);
    checkOptionWords(key, o);
  }

  /*
   * v1.15 (J12, PROTOCOL 26.1) : l'écran et le téléphone montrent un toggle en une case à cocher et un set en cases à
   * cocher, chacune suivie de son mot. NOTE 2026-12 (2.12.1) : demande du propriétaire, « l'option où on a la poussée
   * ou pas devrait être juste une case à cocher » ; une case sans libellé montrerait son id brut (« poussee »), et un
   * toggle qui ne nomme qu'une valeur dirait un mot du jeu d'un côté, « Oui » ou « Non » de l'autre.
   */
  function checkOptionWords(key, o) {
    var bad = function (why) {
      return DefError('J12', "l'option « " + key + ' » (' + o.type + ') ' + why);
    };
    var has = function (v) { return isObj(o.labels) && Object.prototype.hasOwnProperty.call(o.labels, v); };
    if (o.type === 'set') {
      var miss = o.choices.filter(function (c) { return !has(c); });
      if (miss.length > 0) {
        throw bad('demande labels pour chaque case, un mot de 1 à ' + OPTION_META.LABEL + ' caractères : il manque ' + miss[0].slice(0, 16));
      }
    }
    if (o.type === 'toggle' && o.labels !== undefined && has('true') !== has('false')) {
      throw bad('nomme ses deux valeurs dans labels, true et false, ou aucune (la case dit alors Oui ou Non)');
    }
  }

  /*
   * v1.14 (J8, PROTOCOL 23.6) : hints, { valeur: texte } qui dit ce que change chaque valeur (infobulle de l'écran,
   * « ? » du téléphone). Mêmes valeurs que labels et mêmes caractères que hint ; deux mots au moins, pour qu'un texte
   * explique au lieu de redire le libellé. Une valeur sans texte reste permise : l'explication n'a alors que hint.
   */
  function checkOptionHints(key, o) {
    if (o.hints === undefined) return;
    var bad = function (why) {
      return DefError('J8', "l'option « " + key + ' » (' + o.type + ') ' + why);
    };
    if (!isObj(o.hints) || ['choice', 'toggle', 'range', 'set'].indexOf(o.type) < 0) {
      throw bad('ne prend hints ({ valeur: texte }) que pour un choix, un interrupteur, une plage ou des cases');
    }
    Object.keys(o.hints).forEach(function (v) {
      if (!optionValueOk(o, v)) throw bad('a dans hints une valeur inconnue : ' + v.slice(0, 16));
      var t = o.hints[v];
      if (!plainLabel(t, OPTION_META.HINT)) {
        throw bad('a dans hints un texte de 1 à ' + OPTION_META.HINT + ' caractères lisibles pour ' + v.slice(0, 16));
      }
      if (t.split(/\s+/).length < 2) throw bad('a dans hints un texte de deux mots au moins pour ' + v.slice(0, 16));
    });
  }

  /*
   * v1.10 (J1, suite) : cases d'un set. Bornes résolues : min vaut 0 et max le nombre de cases sans déclaration ; le
   * défaut doit tenir entre elles, sinon le jeu partirait d'une sélection que le salon ne sait pas reproduire.
   */
  function checkSetOption(o, bad) {
    var ch = o.choices;
    var ok = Array.isArray(ch) && ch.length >= OPTION_SET.CHOICES[0] && ch.length <= OPTION_SET.CHOICES[1] &&
      ch.every(function (c, i) { return typeof c === 'string' && OPTION_SET.ID.test(c) && ch.indexOf(c) === i; });
    if (!ok) throw bad('demande choices, de 2 à 8 identifiants sans doublon (une minuscule, puis 15 minuscules ou chiffres au plus)');
    var d = o.default;
    if (!Array.isArray(d) || !d.every(function (c, i) { return ch.indexOf(c) >= 0 && d.indexOf(c) === i; })) {
      throw bad('demande un défaut en liste sans doublon de cases de choices');
    }
    if (o.min !== undefined && !isInt(o.min)) throw bad('demande min entier');
    if (o.max !== undefined && !isInt(o.max)) throw bad('demande max entier');
    var b = setBounds(o);
    if (!(b[0] >= 0 && b[0] <= d.length && d.length <= b[1] && b[1] <= ch.length)) {
      throw bad('demande 0 ≤ min ≤ cases du défaut ≤ max ≤ nombre de cases');
    }
  }
  function setBounds(o) {
    return [o.min === undefined ? 0 : o.min, o.max === undefined ? o.choices.length : o.max];
  }
  // Liste de cases rangée dans l'ordre de choices, ou null si une case est inconnue, en double ou hors des bornes.
  function setListOf(o, list) {
    if (!Array.isArray(list) || list.length > o.choices.length) return null;
    var seen = [];
    for (var i = 0; i < list.length; i++) {
      if (o.choices.indexOf(list[i]) < 0 || seen.indexOf(list[i]) >= 0) return null;
      seen.push(list[i]);
    }
    var b = setBounds(o);
    if (seen.length < b[0] || seen.length > b[1]) return null;
    return o.choices.filter(function (c) { return seen.indexOf(c) >= 0; });
  }
  // PROTOCOL 20.2 : masque entier (bit i pour choices[i]) vers liste, null hors bornes ; liste vers masque, -1 si refusée.
  function setList(o, mask) {
    if (!isObj(o) || o.type !== 'set' || !Array.isArray(o.choices)) return null;
    var n = o.choices.length;
    if (!isInt(mask) || mask < 0 || mask >= (1 << n)) return null;
    return setListOf(o, o.choices.filter(function (c, i) { return (mask >> i) & 1; }));
  }
  function setMask(o, list) {
    if (!isObj(o) || o.type !== 'set' || !Array.isArray(o.choices)) return -1;
    var l = setListOf(o, list);
    if (l === null) return -1;
    return l.reduce(function (m, c) { return m | (1 << o.choices.indexOf(c)); }, 0);
  }

  // Texte de présentation lisible : chaîne de 1 à max caractères, tous dans HOWTO.CHARS, sans espace en bord.
  function plainLabel(v, max) {
    return typeof v === 'string' && v.length >= 1 && v.length <= max && v.trim() === v &&
      Array.from(v).every(function (ch) { return HOWTO_CHARS.indexOf(ch) >= 0; });
  }

  // Valeur d'une option écrite en texte (clé de labels, ou d'une clé d'art opt:<clé>=<valeur>) ; true si elle existe.
  function optionValueOk(o, text) {
    if (o.type === 'choice') return o.choices.indexOf(text) >= 0;
    if (o.type === 'toggle') return text === 'true' || text === 'false';
    if (o.type === 'range') return /^(0|-?[1-9][0-9]{0,8})$/.test(text) && Number(text) >= o.min && Number(text) <= o.max;
    // v1.10 : la « valeur » nommée d'un set est une case (labels, art opt:<clé>=<case>).
    if (o.type === 'set') return o.choices.indexOf(text) >= 0;
    return false;
  }

  /*
   * v1.9 (J1) : group, hint et labels, la forme seulement ; modes se contrôle dans checkDef, seul à voir variants.
   * NOTE 2026-12 : labels n'existe que pour une valeur dénombrable (choix, interrupteur, plage) : un texte ou une
   * couleur n'a pas de valeur à nommer.
   */
  function checkOptionMeta(o, bad) {
    if (o.group !== undefined && !plainLabel(o.group, OPTION_META.GROUP)) {
      throw bad('a un group de 1 à ' + OPTION_META.GROUP + ' caractères lisibles');
    }
    if (o.hint !== undefined && !plainLabel(o.hint, OPTION_META.HINT)) {
      throw bad('a un hint de 1 à ' + OPTION_META.HINT + ' caractères lisibles');
    }
    if (o.modes !== undefined && (!Array.isArray(o.modes) || o.modes.length < 1 ||
      !o.modes.every(function (m, i) { return typeof m === 'string' && o.modes.indexOf(m) === i; }))) {
      throw bad('demande modes, une liste sans doublon d\'ids de mode');
    }
    // 2.11.3 (SPEC M15) : inTurns { hint?, labels? }, les mêmes mots comptés en tours, que l'hôte et la manette
    // montrent dans un mode `turns` ou `mixed` ; mêmes formes que hint et labels.
    if (o.inTurns !== undefined) {
      if (!isObj(o.inTurns) || Object.keys(o.inTurns).length < 1) throw bad('demande inTurns, un objet { hint?, labels? }');
      ownKeys(o.inTurns, ['hint', 'labels'], 'J1', 'inTurns');
      checkOptionMeta({ type: o.type, choices: o.choices, min: o.min, max: o.max, hint: o.inTurns.hint, labels: o.inTurns.labels }, bad);
    }
    if (o.labels === undefined) return;
    if (!isObj(o.labels) || ['choice', 'toggle', 'range', 'set'].indexOf(o.type) < 0) {
      throw bad('ne prend labels ({ valeur: libellé }) que pour un choix, un interrupteur, une plage ou des cases');
    }
    Object.keys(o.labels).forEach(function (v) {
      if (!optionValueOk(o, v)) throw bad('a dans labels une valeur inconnue : ' + v.slice(0, 16));
      if (!plainLabel(o.labels[v], OPTION_META.LABEL)) {
        throw bad('a dans labels un libellé de 1 à ' + OPTION_META.LABEL + ' caractères lisibles pour ' + v.slice(0, 16));
      }
    });
  }

  // 24 caractères : la largeur qui tient encore en taille 2 sur 320 pixels.
  function textMax(o) {
    return o.max === undefined ? 24 : o.max;
  }

  /*
   * v1.7 (PROTOCOL 17.2) : avec des modes, la forme d'abord (V1), puis chaque mode résolu par les contrôles
   * habituels (V2), le message préfixé par « mode <id> : ». La base seule n'est pas contrôlée : un champ
   * qu'apportent tous les modes (duration, controls) peut y manquer.
   */
  function checkDef(def) {
    if (!isObj(def)) throw DefError('A4', 'Arcadian.game attend un objet de définition');
    // v1.10 (O6, O7) : avant les modes, que J6 lit (starts des cartes) ; maps n'est que dans la base.
    checkMaps(def);
    // v1.10 (Q5) : seul checkDef voit tous les modes ; les couleurs de theme.sides se contrôlent avec le reste du thème.
    if (isObj(def.theme) && def.theme.sides !== undefined && !declaresSides(def)) {
      throw DefError('Q5', "theme.sides colore les camps : il ne sert qu'à un jeu dont la base ou un mode déclare sides");
    }
    if (def.variants === undefined) {
      checkBase(def, false, null);
      checkOptionModes(def);
      checkArt(def);
      checkCast(def);
      checkQuality(def);
      return;
    }
    checkVariants(def);
    /*
     * Reprise 7 (décision du 2026-11-28) : les modes peuvent changer de format et de rythme. stage, round, turnStart
     * et timeout restent permis dans un mode qui ne s'en sert pas, à condition qu'un autre mode au moins s'en serve ;
     * sinon ils sont refusés comme dans un jeu sans modes.
     */
    var ids = Object.keys(def.variants);
    var shared = { stage: false, round: false, turn: false };
    ids.forEach(function (id) {
      var r = resolveVariant(def, id);
      if (formatOf(r) === 'adventure') shared.stage = true;
      if (formatOf(r) === 'match') shared.round = true;
      if (modeOf(r) !== 'realtime') shared.turn = true;
    });
    ids.forEach(function (id) {
      try {
        // v1.14 (J11) : un mode qui déclare lui-même pace doit être en temps réel ; celui de la base s'ignore ailleurs.
        var own = def.variants[id].pace;
        if (own !== undefined && own !== false && modeOf(resolveVariant(def, id)) !== 'realtime') {
          throw DefError('J11', 'pace : la rapidité ne règle qu\'un mode en temps réel');
        }
        checkBase(resolveVariant(def, id), shared, id);
      } catch (e) {
        if (!(e instanceof DefError)) throw e;
        throw DefError(e.rule, 'mode ' + id + ' : ' + e.message.replace(/^\[[^\]]*\] /, ''));
      }
    });
    // v1.9 : après les modes, une fois les options de chacun contrôlées ; seuls ces contrôles voient variants.
    checkOptionModes(def);
    checkArt(def);
    checkCast(def);
    checkQuality(def);
  }

  /*
   * shared : false sans modes ; sinon { stage, round, turn }, vrai quand un mode au moins est en aventure, en match,
   * au tour par tour ou mixte. Les fonctions sont communes à tous les modes (stage, round, turnStart, timeout) : leur
   * présence hors de leur cadre n'est pas une faute si un autre mode s'en sert ; celle des champs en est toujours une.
   */
  // vid (v1.10) : id du mode résolu, null sans modes ; J6 et J7 y lisent les options que le mode montre.
  function checkBase(def, shared, vid) {
    if (!isObj(def)) throw DefError('A4', 'Arcadian.game attend un objet de définition');
    DEF_REQUIRED.forEach(function (key) {
      if (def[key] === undefined || def[key] === null) throw DefError('A4', 'champ obligatoire manquant : ' + key);
    });
    ['init', 'update', 'draw'].forEach(function (key) {
      if (typeof def[key] !== 'function') throw DefError('A4', key + ' doit être une fonction');
    });
    if (def.bot !== undefined && typeof def.bot !== 'function') throw DefError('A4', 'bot doit être une fonction');
    if (def.phone !== undefined && typeof def.phone !== 'function') throw DefError('N1', 'phone doit être une fonction');
    if (typeof def.title !== 'string' || def.title.trim().length < 3 || def.title.trim().length > 24) {
      throw DefError('K4', 'title doit faire de 3 à 24 caractères');
    }
    if (typeof def.tagline !== 'string' || def.tagline.trim().length < 10 || def.tagline.trim().length > 80) {
      throw DefError('K4', 'tagline doit faire de 10 à 80 caractères');
    }
    if (typeof def.controls !== 'string' || !Object.prototype.hasOwnProperty.call(CONTROLS, def.controls)) {
      throw DefError('C1', 'controls inconnu : ' + String(def.controls) + ' (attendu : ' + Object.keys(CONTROLS).join(', ') + ')');
    }
    // Formats (agent noyau-formats) : le format d'abord, car les bornes de duration en dépendent (P1).
    checkFormat(def, shared);
    var roundSecs = FORMAT_SECONDS.round;
    if (formatOf(def) === 'round' && (!isNum(def.duration) || def.duration < roundSecs[0] || def.duration > roundSecs[1])) {
      throw DefError('D1', 'duration doit être compris entre ' + roundSecs[0] + ' et ' + roundSecs[1] + ' secondes');
    }
    var pl = def.players;
    if (!isObj(pl) || !isInt(pl.min) || !isInt(pl.max) || pl.min < 1 || pl.max < pl.min) {
      throw DefError('A4', 'players doit être { min, max } entiers avec 1 ≤ min ≤ max');
    }
    if (pl.teams === undefined) {
      if (pl.max > 8) throw DefError('A4', 'players.max ne dépasse pas 8 hors mode foule');
    } else {
      if ([2, 3, 4].indexOf(pl.teams) < 0) throw DefError('A4', 'players.teams vaut 2, 3 ou 4');
      if (pl.max > 2000) throw DefError('A4', 'players.max ne dépasse pas 2000 en mode foule');
    }
    if (pl.fair !== undefined) checkFair(pl, def);
    if (def.options !== undefined && def.options !== null) {
      if (!isObj(def.options)) throw DefError('J1', 'options doit être un objet');
      var keys = Object.keys(def.options);
      if (keys.length > LIMITS.options) throw DefError('J1', 'seize options au plus (' + keys.length + ' déclarées)');
      keys.forEach(function (key) {
        if (!OPTION_KEY.test(key)) {
          throw DefError('J1', "clé d'option hors format : " + key.slice(0, 16) + ' (une minuscule, puis lettres ou chiffres, 16 au plus)');
        }
        if (key === PRESETS.KEY) throw DefError('J7', "la clé d'option « preset » est réservée aux préréglages");
        checkOption(key, def.options[key]);
      });
    }
    checkOptionFair(def, vid);
    checkPresets(def, vid);
    checkSides(def);
    checkPace(def, shared);
    checkGenre(def);
    checkMode(def, shared);
    checkWorld(def);
    checkHabillage(def);
    checkV17(def);
    checkV18(def);
  }

  /*
   * P10 (v1.10, SPEC §14, PROTOCOL 20.7) : sides: { sizes } dans la base ou un mode, contrôlé sur chaque mode résolu.
   * Deux camps égaux sur le même terrain : pas en coopération (tout le monde est déjà ensemble), ni en aventure ou en
   * survie (pas de vainqueur à désigner), ni en foule. L'effectif 2t d'une taille relève de A4, comme players.fair :
   * un camp de t joueurs doit pouvoir se former, et à un effectif où les départs sont égaux.
   */
  function checkSides(def) {
    var sd = def.sides;
    if (sd === undefined) return;
    if (!isObj(sd)) throw DefError('P10', 'sides s\'écrit { sizes: [2, 4] }');
    ownKeys(sd, ['sizes'], 'P10', 'sides');
    var l = sd.sizes;
    var ok = Array.isArray(l) && l.length >= SIDES.COUNT[0] && l.length <= SIDES.COUNT[1] && l.every(function (t, i) {
      return SIDES.SIZES.indexOf(t) >= 0 && (i === 0 || t > l[i - 1]);
    });
    if (!ok) {
      throw DefError('P10', 'sides.sizes : de ' + SIDES.COUNT[0] + ' à ' + SIDES.COUNT[1] + ' tailles distinctes et croissantes, prises dans ' +
        SIDES.SIZES.join(', '));
    }
    if (goalOf(def) !== 'versus') throw DefError('P10', "sides : les camps se jouent en goal: 'versus', jamais tous ensemble contre le jeu");
    if (formatOf(def) !== 'round' && formatOf(def) !== 'match') throw DefError('P10', 'sides : au format round ou match seulement');
    var pl = def.players;
    if (pl.teams !== undefined) throw DefError('P10', "sides n'existe pas en mode foule (players.teams)");
    l.forEach(function (t) {
      if (2 * t < pl.min || 2 * t > pl.max) {
        throw DefError('A4', 'sides : ' + t + ' contre ' + t + ' se joue à ' + (2 * t) + ', hors de players.min et players.max');
      }
      if (pl.fair !== undefined && pl.fair.indexOf(2 * t) < 0) {
        throw DefError('A4', 'sides : ' + t + ' contre ' + t + ' se joue à ' + (2 * t) + ', absent de players.fair');
      }
    });
  }

  /*
   * J11 (v1.14, SPEC §9, PROTOCOL 25) : pace vaut true, false ou { group } (rubrique de la tuile). Le cran ne règle qu'un
   * jeu en temps réel : au tour par tour ou en mixte, le chrono du tour compterait autre chose que des secondes. shared
   * (jeu à modes) : un pace de la base ne vaut que pour ses modes en temps réel, les autres l'ignorent.
   */
  function checkPace(def, shared) {
    var pc = def.pace;
    if (pc === undefined || pc === false) return;
    if (isObj(pc)) {
      ownKeys(pc, ['group'], 'J11', 'pace');
      var gr = pc.group;
      var ok = gr === undefined || (typeof gr === 'string' && gr.length >= 1 && gr.length <= PACE.GROUP &&
        Array.from(gr).every(function (ch) { return HOWTO_CHARS.indexOf(ch) >= 0; }));
      if (!ok) throw DefError('J11', 'pace.group : rubrique de 1 à ' + PACE.GROUP + ' caractères lisibles');
    } else if (pc !== true) {
      throw DefError('J11', "pace vaut true, false ou { group: 'Règles' }");
    }
    if (modeOf(def) !== 'realtime' && !shared) throw DefError('J11', 'pace : la rapidité ne règle qu\'un jeu en temps réel');
    if (isObj(def.options) && Object.prototype.hasOwnProperty.call(def.options, PACE.KEY)) {
      throw DefError('J11', "la clé d'option « " + PACE.KEY + ' » est réservée à la rapidité d\'un jeu qui déclare pace');
    }
  }
  // v1.14 : vrai si la définition jouée (sans modes, ou mode résolu) prend la rapidité.
  function paceOn(def) {
    return isObj(def) && (def.pace === true || isObj(def.pace)) && modeOf(def) === 'realtime';
  }
  // Modes qui la prennent, null si aucun ; [] pour un jeu sans modes qui la prend.
  function paceModes(def) {
    if (!isObj(def.variants)) return paceOn(def) ? [] : null;
    var ids = Object.keys(def.variants).filter(function (id) { return paceOn(resolveVariant(def, id)); });
    return ids.length > 0 ? ids : null;
  }
  // L'option standard, dans la forme d'une option déclarée ; modes seulement pour un jeu à modes.
  function paceOption(def, modes) {
    var o = { label: PACE.LABEL, type: 'range', min: 1, max: PACE.WORDS.length, default: PACE.DEFAULT, hint: PACE.HINT, labels: {} };
    PACE.WORDS.forEach(function (w, i) { o.labels[i + 1] = w; });
    var gr = isObj(def.pace) ? def.pace.group : undefined;
    if (gr !== undefined) o.group = gr;
    if (modes !== null && modes.length > 0) o.modes = modes.slice();
    return o;
  }
  // Options de la définition jouée, plus la rapidité quand elle la prend ; def.options tel quel sinon (a.opt d'avant).
  function optionsOf(def) {
    if (!paceOn(def)) return def.options;
    var out = {};
    if (isObj(def.options)) Object.keys(def.options).forEach(function (key) { out[key] = def.options[key]; });
    out[PACE.KEY] = paceOption(def, null);
    return out;
  }

  // Vrai si la base ou un mode déclare sides : theme.sides (Q5) ne sert qu'à un tel jeu.
  function declaresSides(def) {
    if (def.sides !== undefined) return true;
    if (!isObj(def.variants)) return false;
    return Object.keys(def.variants).some(function (id) { return isObj(def.variants[id]) && def.variants[id].sides !== undefined; });
  }

  // V1 (PROTOCOL 17.2) : 2 à 4 modes, clés courtes, libellé lisible, seulement des champs qu'un mode peut remplacer.
  function checkVariants(def) {
    var v = def.variants;
    if (!isObj(v)) throw DefError('V1', 'variants doit être un objet de modes');
    var ids = Object.keys(v);
    if (ids.length < VARIANT.MIN || ids.length > VARIANT.MAX) {
      throw DefError('V1', 'variants : de 2 à 4 modes (' + ids.length + ' déclarés)');
    }
    ids.forEach(function (id) {
      if (!VARIANT.ID.test(id)) throw DefError('V1', 'variants : clé hors format : ' + id.slice(0, 16) + ' (a-z puis a-z ou 0-9, 2 à 12)');
      var m = v[id];
      if (!isObj(m)) throw DefError('V1', 'variants.' + id + ' doit être un objet');
      var label = m.label;
      var ok = typeof label === 'string' && label.length >= VARIANT.LABEL[0] && label.length <= VARIANT.LABEL[1] &&
        Array.from(label).every(function (ch) { return HOWTO_CHARS.indexOf(ch) >= 0; });
      if (!ok) throw DefError('V1', 'variants.' + id + '.label : 2 à 16 caractères lisibles (lettres, chiffres, ponctuation simple)');
      Object.keys(m).forEach(function (key) {
        if (VARIANT_FIELDS.indexOf(key) < 0) {
          throw DefError('V1', 'variants.' + id + ' : champ ' + key.slice(0, 16) + " non permis dans un mode (les fonctions restent communes, lire a.variant)");
        }
      });
    });
  }

  // Le premier mode écrit est le mode par défaut ; un id inconnu (ou absent) le prend.
  function variantIdOf(def, id) {
    if (!isObj(def) || !isObj(def.variants)) return null;
    var ids = Object.keys(def.variants);
    if (ids.length === 0) return null;
    return typeof id === 'string' && ids.indexOf(id) >= 0 ? id : ids[0];
  }

  /*
   * NOTE 2026-11 (PROTOCOL 17.9, décision « Robots qui complètent ») : fair liste les effectifs où les départs sont
   * strictement égaux ; le salon complète les autres par des robots, d'où l'exigence d'un bot et l'exclusion de la foule.
   */
  var FAIR_MAX = 8;
  function checkFair(pl, def) {
    var f = pl.fair;
    if (pl.teams !== undefined) throw DefError('A4', 'players.fair n\'existe pas en mode foule (players.teams)');
    if (typeof def.bot !== 'function') throw DefError('A4', 'players.fair demande une fonction bot : le salon complète par des robots');
    if (!Array.isArray(f) || f.length < 1 || f.length > FAIR_MAX) throw DefError('A4', 'players.fair : tableau de 1 à ' + FAIR_MAX + ' effectifs');
    for (var i = 0; i < f.length; i++) {
      if (!isInt(f[i]) || f[i] < pl.min || f[i] > pl.max) {
        throw DefError('A4', 'players.fair : des entiers entre players.min et players.max (' + pl.min + ' à ' + pl.max + ')');
      }
      if (i > 0 && f[i] <= f[i - 1]) throw DefError('A4', 'players.fair : effectifs strictement croissants, sans doublon');
    }
  }

  /* ===== Cartes nommées, O6 et O7 (SPEC §15, PROTOCOL 20.3) : début du bloc =====
   * Une symétrie de la grille s'écrit [a, b, e, f, g, k] : la case (c, r) va en (a c + b r + e, f c + g r + k). La
   * composée de deux symétries garde cette forme : le groupe se ferme par simple composition, sans table par carte.
   */
  var MAP_ID = [1, 0, 0, 0, 1, 0];
  var MAP_SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function mapSym(letter, w, h) {
    if (letter === 'h') return [-1, 0, w - 1, 0, 1, 0];
    if (letter === 'v') return [1, 0, 0, 0, -1, h - 1];
    if (letter === 'c') return [-1, 0, w - 1, 0, -1, h - 1];
    if (letter === 'r') return [0, -1, h - 1, 1, 0, 0];
    if (letter === 'd') return [0, 1, 0, 1, 0, 0];
    return [0, -1, w - 1, -1, 0, h - 1];
  }
  // m après n.
  function mapCompose(m, n) {
    return [m[0] * n[0] + m[1] * n[3], m[0] * n[1] + m[1] * n[4], m[0] * n[2] + m[1] * n[5] + m[2],
      m[3] * n[0] + m[4] * n[3], m[3] * n[1] + m[4] * n[4], m[3] * n[2] + m[4] * n[5] + m[5]];
  }
  function mapApply(m, c, r) { return [m[0] * c + m[1] * r + m[2], m[3] * c + m[4] * r + m[5]]; }
  // Clôture des symétries nommées par composition, identité comprise : 8 éléments au plus sur une grille.
  function mapGroup(letters, w, h) {
    var gens = letters.split('').map(function (l) { return mapSym(l, w, h); });
    var group = [MAP_ID];
    var seen = [MAP_ID.join()];
    for (var i = 0; i < group.length; i++) {
      for (var j = 0; j < gens.length; j++) {
        var m = mapCompose(gens[j], group[i]);
        if (seen.indexOf(m.join()) < 0) { seen.push(m.join()); group.push(m); }
      }
    }
    return group;
  }
  // Vrai si chaque case garde son caractère sous m (une case envoyée hors de la grille rend faux).
  function mapKeeps(rows, m) {
    var h = rows.length;
    var w = rows[0].length;
    for (var r = 0; r < h; r++) {
      for (var c = 0; c < w; c++) {
        var p = mapApply(m, c, r);
        if (p[0] < 0 || p[1] < 0 || p[0] >= w || p[1] >= h || rows[p[1]].charAt(p[0]) !== rows[r].charAt(c)) return false;
      }
    }
    return true;
  }
  // Lettres de hvc (et rda sur une carte carrée) qui laissent ces lignes inchangées.
  function mapStableLetters(rows) {
    var w = rows[0].length;
    var letters = w === rows.length ? MAPS.SYMS : MAPS.SYMS.replace(/[rda]/g, '');
    return letters.split('').filter(function (l) { return mapKeeps(rows, mapSym(l, w, rows.length)); }).join('');
  }
  // Images de (c, r) par le groupe, sans doublon, triées par ligne puis colonne (SPEC §15, a.map.orbit).
  function mapOrbitOf(group, c, r) {
    var seen = {};
    var out = [];
    group.forEach(function (m) {
      var p = mapApply(m, c, r);
      if (seen[p.join()]) return;
      seen[p.join()] = true;
      out.push(p);
    });
    return out.sort(function (x, y) { return x[1] - y[1] || x[0] - y[0]; });
  }
  // Vrai si toutes les cases libres se tiennent par leurs côtés (parcours en largeur depuis la première).
  function mapLinked(w, h, free) {
    var total = 0;
    var start = -1;
    for (var i = 0; i < w * h; i++) {
      if (free(i % w, Math.floor(i / w))) { total++; if (start < 0) start = i; }
    }
    if (total === 0) return true;
    var seen = new Uint8Array(w * h);
    var queue = [start];
    seen[start] = 1;
    for (var q = 0; q < queue.length; q++) {
      var c = queue[q] % w;
      var r = Math.floor(queue[q] / w);
      for (var d = 0; d < 4; d++) {
        var nc = c + MAP_SIDES[d][0];
        var nr = r + MAP_SIDES[d][1];
        if (!free(nc, nr) || seen[nr * w + nc]) continue;
        seen[nr * w + nc] = 1;
        queue.push(nr * w + nc);
      }
    }
    return queue.length === total;
  }
  function mapFree(rows, solid) {
    var h = rows.length;
    var w = rows[0].length;
    return function (c, r) { return c >= 0 && r >= 0 && c < w && r < h && solid.indexOf(rows[r].charAt(c)) < 0; };
  }

  /*
   * O6 puis O7, une fois à la prise de la définition (checkDef, avant les modes : J6 lit les starts). NOTE 2026-12 :
   * O7 n'existe qu'ici ; le lint n'a que la forme (O6) et tient la preuve du noyau, que le pilote charge.
   */
  function checkMaps(def) {
    var maps = def.maps;
    if (maps === undefined) return;
    if (!isObj(maps)) throw DefError('O6', 'maps doit être un objet { id: carte }');
    var ids = Object.keys(maps);
    if (ids.length < 1 || ids.length > MAPS.MAX) {
      throw DefError('O6', 'maps : de 1 à ' + MAPS.MAX + ' cartes (' + ids.length + ' déclarées)');
    }
    ids.forEach(function (id) {
      if (!OPTION_KEY.test(id)) {
        throw DefError('O6', 'maps : clé hors format : ' + id.slice(0, 16) + ' (une minuscule, puis lettres ou chiffres, 16 au plus)');
      }
      checkMapShape(id, maps[id]);
    });
    ids.forEach(function (id) { proveMap(id, maps[id]); });
  }
  function checkMapShape(id, m) {
    var where = 'carte « ' + id + ' »';
    var bad = function (why) { return DefError('O6', where + ' : ' + why); };
    if (!isObj(m)) throw bad('doit être un objet { label, rows, solid, starts }');
    ownKeys(m, ['label', 'rows', 'solid', 'starts'], 'O6', where);
    if (!plainLabel(m.label, MAPS.LABEL)) throw bad('label de 1 à ' + MAPS.LABEL + ' caractères lisibles');
    var rows = m.rows;
    var ok = Array.isArray(rows) && rows.length >= MAPS.SIDE_MIN && rows.length <= MAP_MAX_ROWS &&
      typeof rows[0] === 'string' && rows[0].length >= MAPS.SIDE_MIN && rows[0].length <= MAP_MAX_COLS &&
      rows.length * rows[0].length <= MAP_MAX_TILES &&
      rows.every(function (r) { return typeof r === 'string' && r.length === rows[0].length && /^[!-~]+$/.test(r); });
    if (!ok) {
      throw bad('rows : 3 lignes et 3 colonnes au moins, de même longueur, 1 000 colonnes, 1 000 lignes et 90 000 cases au plus, caractères de ! à ~');
    }
    var s = m.solid;
    if (s !== undefined && (typeof s !== 'string' || s.length < 1 || s.length > MAPS.SOLID_MAX || !/^[!-~]+$/.test(s) ||
      s.split('').some(function (ch, i) { return s.indexOf(ch) !== i; }))) {
      throw bad('solid : de 1 à ' + MAPS.SOLID_MAX + ' caractères distincts de ! à ~');
    }
    var w = rows[0].length;
    var h = rows.length;
    var st = m.starts;
    var ns = isObj(st) ? Object.keys(st) : [];
    if (ns.length < 1 || ns.length > MAPS.N[1] - MAPS.N[0] + 1) throw bad('starts : un objet de 1 à 7 effectifs { n: { sym, at } }');
    ns.forEach(function (key) {
      var n = Number(key);
      if (!/^[0-9]$/.test(key) || n < MAPS.N[0] || n > MAPS.N[1]) throw bad('starts : effectif ' + key.slice(0, 8) + ' hors de 2 à 8');
      var e = st[key];
      if (!isObj(e)) throw bad('starts.' + key + ' doit être { sym, at }');
      ownKeys(e, ['sym', 'at'], 'O6', where + ', starts.' + key);
      var sym = e.sym;
      if (typeof sym !== 'string' || sym.length < 1 || sym.length > MAPS.SYMS.length ||
        sym.split('').some(function (l, i) { return MAPS.SYMS.indexOf(l) < 0 || sym.indexOf(l) !== i; })) {
        throw bad('starts.' + key + '.sym : de 1 à 6 lettres distinctes de ' + MAPS.SYMS);
      }
      if (w !== h && sym.split('').some(function (l) { return MAPS.SQUARE.indexOf(l) >= 0; })) {
        throw bad('starts.' + key + '.sym : r, d et a seulement sur une carte carrée (' + w + ' × ' + h + ')');
      }
      var at = e.at;
      var okAt = Array.isArray(at) && at.length === n && at.every(function (p) {
        return Array.isArray(p) && p.length === 2 && isInt(p[0]) && isInt(p[1]) && p[0] >= 0 && p[0] < w && p[1] >= 0 && p[1] < h;
      });
      if (!okAt) throw bad('starts.' + key + '.at : ' + n + ' paires [colonne, ligne] entières dans la carte');
    });
  }
  // O7 : (1) invariance, (2) départs libres, distincts, une orbite exacte, (3) un seul tenant, (4) deux voisines libres.
  function proveMap(id, m) {
    var rows = m.rows;
    var w = rows[0].length;
    var h = rows.length;
    var free = mapFree(rows, m.solid === undefined ? MAPS.SOLID : m.solid);
    var linked = mapLinked(w, h, free);
    Object.keys(m.starts).forEach(function (key) {
      var e = m.starts[key];
      var bad = function (why) { return DefError('O7', 'carte « ' + id + ' », ' + key + ' joueurs : ' + why); };
      e.sym.split('').forEach(function (l) {
        if (!mapKeeps(rows, mapSym(l, w, h))) throw bad('la carte change sous la symétrie ' + l);
      });
      var seen = {};
      e.at.forEach(function (p, i) {
        if (!free(p[0], p[1])) throw bad('le départ ' + (i + 1) + ' [' + p.join(', ') + '] est une case pleine');
        if (seen[p.join()]) throw bad('le départ ' + (i + 1) + ' [' + p.join(', ') + '] est en double');
        seen[p.join()] = true;
      });
      var orbit = mapOrbitOf(mapGroup(e.sym, w, h), e.at[0][0], e.at[0][1]);
      if (orbit.length !== e.at.length || !orbit.every(function (p) { return seen[p.join()]; })) {
        throw bad('les départs ne forment pas exactement une orbite de « ' + e.sym + ' » (celle du premier compte ' + orbit.length + ' cases)');
      }
      if (!linked) throw bad('les cases libres ne se tiennent pas toutes par leurs côtés');
      e.at.forEach(function (p, i) {
        var near = MAP_SIDES.filter(function (d) { return free(p[0] + d[0], p[1] + d[1]); }).length;
        if (near < 2) throw bad('le départ ' + (i + 1) + ' [' + p.join(', ') + '] a moins de deux voisines libres');
      });
    });
  }
  /* ===== Cartes nommées : fin du bloc ===== */

  // v1.9 : une option sans modes compte partout ; vid vaut null hors d'un mode résolu (jeu sans modes).
  function optionShown(o, vid) {
    return vid === null || vid === undefined || !Array.isArray(o.modes) || o.modes.indexOf(vid) >= 0;
  }
  function fairKeyOf(def) {
    if (!isObj(def.options)) return null;
    var keys = Object.keys(def.options).filter(function (k) { return isObj(def.options[k]) && def.options[k].fair !== undefined; });
    return keys.length === 0 ? null : keys[0];
  }

  /*
   * J6 (SPEC §9, PROTOCOL 20.4, forme de C3) : base ou mode résolu vid. La forme de la table se contrôle partout ;
   * bot, players.fair, foule et bornes des effectifs, seulement dans un mode où l'option compte. NOTE 2026-12 : une
   * valeur qui nomme une carte prend d'office ses starts, une entrée écrite pour elle serait une seconde vérité.
   */
  function checkOptionFair(def, vid) {
    if (!isObj(def.options)) return;
    /*
     * NOTE 2026-12 (relecture du lot SDK) : un choice qui nomme une carte sans fair laisserait le salon proposer, par
     * players.fair, un effectif que la carte ne prouve pas (8 sur une carte aux départs pour 2 et 4) : refusé.
     */
    if (isObj(def.maps)) {
      Object.keys(def.options).forEach(function (k) {
        var c = def.options[k];
        if (!isObj(c) || c.type !== 'choice' || c.fair !== undefined || !Array.isArray(c.choices)) return;
        var named = c.choices.filter(function (v) { return Object.prototype.hasOwnProperty.call(def.maps, v); });
        if (named.length === 0) return;
        throw DefError('J6', "l'option « " + k + ' » nomme la carte « ' + String(named[0]).slice(0, 24) +
          " » de maps : elle porte fair ('maps' au moins), pour que le salon suive les effectifs de ses départs");
      });
    }
    var keys = Object.keys(def.options).filter(function (k) { return def.options[k].fair !== undefined; });
    if (keys.length === 0) return;
    if (keys.length > 1) throw DefError('J6', 'une seule option porte fair (' + keys.join(', ').slice(0, 60) + ')');
    var key = keys[0];
    var o = def.options[key];
    var bad = function (why) { return DefError('J6', "l'option « " + key + ' » : fair ' + why); };
    if (o.type !== 'choice' && o.type !== 'range') throw bad("n'existe que sur un choice ou un range");
    if (o.fair !== 'maps' && !isObj(o.fair)) throw bad("s'écrit { valeur: [n, …] } ou 'maps'");
    var maps = isObj(def.maps) ? def.maps : {};
    var isMap = function (v) { return o.type === 'choice' && Object.prototype.hasOwnProperty.call(maps, v); };
    if (isMap(o.default)) throw bad('demande une valeur par défaut qui ne nomme pas une carte de maps');
    var table = o.fair === 'maps' ? {} : o.fair;
    var counts = optionShown(o, vid);
    var pl = def.players;
    var lo = counts ? pl.min : 1;
    var hi = counts ? pl.max : FAIR_MAX;
    Object.keys(table).forEach(function (v) {
      var name = '« ' + v.slice(0, 24) + ' »';
      if (!optionValueOk(o, v)) throw bad('nomme une valeur que l\'option ne prend pas : ' + name);
      if (v === String(o.default)) throw bad('ne donne pas d\'entrée à la valeur par défaut ' + name);
      if (isMap(v)) throw bad('ne donne pas d\'entrée à ' + name + ' : une carte prend d\'office les effectifs de ses starts');
      var l = table[v];
      var ok = Array.isArray(l) && l.length >= 1 && l.length <= FAIR_MAX && l.every(function (n, i) {
        return isInt(n) && n >= lo && n <= hi && (i === 0 || n > l[i - 1]);
      });
      if (!ok) throw bad(name + ' : de 1 à ' + FAIR_MAX + ' effectifs entiers strictement croissants, de ' + lo + ' à ' + hi);
    });
    if (!counts) return;
    if (typeof def.bot !== 'function') throw bad('demande une fonction bot : le salon complète par des robots');
    if (pl.teams !== undefined) throw bad("n'existe pas en mode foule (players.teams)");
    if (pl.fair === undefined) throw bad('demande players.fair dans chaque mode où l\'option compte');
  }

  /*
   * Table résolue { valeur: [n, …] } de l'option à fair, cartes comprises, dans l'ordre des valeurs ; null sans elle.
   * Les starts d'une carte sont bornés aux players du mode : un mode à 2 seulement ne propose pas d'appoint à 8.
   */
  function fairTable(def) {
    var key = fairKeyOf(def);
    if (key === null) return null;
    var o = def.options[key];
    var maps = isObj(def.maps) ? def.maps : {};
    var table = o.fair === 'maps' ? {} : o.fair;
    var pl = def.players;
    var values = o.type === 'choice' ? o.choices : Object.keys(table).sort(function (x, y) { return Number(x) - Number(y); });
    var out = {};
    values.forEach(function (v) {
      var l = null;
      if (o.type === 'choice' && Object.prototype.hasOwnProperty.call(maps, v)) {
        l = Object.keys(maps[v].starts).map(Number).sort(function (x, y) { return x - y; })
          .filter(function (n) { return n >= pl.min && n <= pl.max; });
      } else if (Object.prototype.hasOwnProperty.call(table, v)) {
        l = table[v].slice();
      }
      if (l !== null && l.length > 0) out[v] = l;
    });
    return out;
  }

  /*
   * J7 (SPEC §9, PROTOCOL 20.5) : base ou mode résolu vid. NOTE 2026-12 : le premier préréglage ne pose que des
   * défauts ; l'hôte dit « Perso » dès qu'une option s'écarte du préréglage choisi, sans ambiguïté au départ.
   */
  var PRESET_ID = /^[a-z][a-z0-9]{1,11}$/;
  function presetValueOk(o, v) {
    if (o.type === 'range') return isInt(v) && v >= o.min && v <= o.max;
    if (o.type === 'text') return typeof v === 'string' && v.length <= textMax(o);
    if (o.type === 'color') return isPaletteName(v);
    if (o.type === 'toggle') return typeof v === 'boolean';
    if (o.type === 'choice') return o.choices.indexOf(v) >= 0;
    return setListOf(o, v) !== null;
  }
  function presetIsDefault(o, v) {
    if (o.type !== 'set') return v === o.default;
    return setListOf(o, v).join() === o.choices.filter(function (c) { return o.default.indexOf(c) >= 0; }).join();
  }
  function checkPresets(def, vid) {
    var ps = def.presets;
    if (ps === undefined) return;
    var bad = function (why) { return DefError('J7', 'presets : ' + why); };
    if (!Array.isArray(ps) || ps.length < PRESETS.COUNT[0] || ps.length > PRESETS.COUNT[1]) {
      throw bad('une liste de ' + PRESETS.COUNT[0] + ' à ' + PRESETS.COUNT[1] + ' préréglages');
    }
    var opts = isObj(def.options) ? def.options : {};
    var pl = def.players;
    var ids = [];
    var labels = [];
    ps.forEach(function (p, i) {
      var where = 'préréglage ' + (i + 1);
      if (!isObj(p)) throw bad(where + ' doit être un objet { id, label, hint, players, values }');
      ownKeys(p, ['id', 'label', 'hint', 'players', 'values'], 'J7', 'presets, ' + where);
      if (typeof p.id !== 'string' || !PRESET_ID.test(p.id)) {
        throw bad(where + ' : id hors format (une minuscule, puis 1 à 11 minuscules ou chiffres)');
      }
      if (ids.indexOf(p.id) >= 0) throw bad('id en double : ' + p.id);
      where = 'préréglage « ' + p.id + ' »';
      if (!plainLabel(p.label, PRESETS.LABEL[1]) || p.label.length < PRESETS.LABEL[0]) {
        throw bad(where + ' : label de ' + PRESETS.LABEL[0] + ' à ' + PRESETS.LABEL[1] + ' caractères lisibles');
      }
      if (labels.indexOf(p.label) >= 0) throw bad(where + ' : label en double');
      ids.push(p.id);
      labels.push(p.label);
      if (p.hint !== undefined && !plainLabel(p.hint, PRESETS.HINT)) throw bad(where + ' : hint de 1 à ' + PRESETS.HINT + ' caractères lisibles');
      var r = p.players;
      if (r !== undefined && (!Array.isArray(r) || r.length !== 2 || !isInt(r[0]) || !isInt(r[1]) ||
        r[0] < pl.min || r[0] > r[1] || r[1] > pl.max)) {
        throw bad(where + ' : players [min, max] entiers, de ' + pl.min + ' à ' + pl.max);
      }
      if (!isObj(p.values)) throw bad(where + ' : values { option: valeur } ({} pour les défauts)');
      // NOTE 2026-12 (SPEC §9, J7) : values vide pour le premier seulement ; ailleurs, un préréglage vide doublerait le
      //   premier et la tuile ne saurait lequel montrer (même règle que lint.js).
      if (i > 0 && Object.keys(p.values).length === 0) throw bad(where + ' : values vide, permis pour le premier préréglage seulement');
      Object.keys(p.values).forEach(function (k) {
        var o = Object.prototype.hasOwnProperty.call(opts, k) ? opts[k] : null;
        if (o === null || !optionShown(o, vid)) throw bad(where + ' : values nomme une option que le mode ne montre pas : ' + k.slice(0, 16));
        if (!presetValueOk(o, p.values[k])) throw bad(where + ' : valeur que l\'option « ' + k + ' » ne prend pas');
        if (i === 0 && !presetIsDefault(o, p.values[k])) {
          throw bad(where + ' : le premier préréglage ne pose que des valeurs par défaut (« ' + k + ' »)');
        }
      });
    });
  }
  // meta : copies { id, label, hint?, players?, values }, les valeurs d'un set en listes dans l'ordre de choices.
  function presetsOf(def) {
    var opts = isObj(def.options) ? def.options : {};
    return def.presets.map(function (p) {
      var c = { id: p.id, label: p.label };
      if (p.hint !== undefined) c.hint = p.hint;
      if (p.players !== undefined) c.players = p.players.slice();
      c.values = {};
      Object.keys(p.values).forEach(function (k) {
        c.values[k] = opts[k].type === 'set' ? setListOf(opts[k], p.values[k]) : p.values[k];
      });
      return c;
    });
  }

  // Copie superficielle de def où les champs du mode remplacent ceux de la base (howto en entier), sans variants.
  function resolveVariant(def, id) {
    var out = {};
    if (!isObj(def)) return out;
    Object.keys(def).forEach(function (key) { if (key !== 'variants') out[key] = def[key]; });
    var vid = variantIdOf(def, id);
    if (vid === null) return out;
    var m = def.variants[vid];
    if (isObj(m)) Object.keys(m).forEach(function (key) { if (key !== 'label') out[key] = m[key]; });
    return out;
  }

  function variantsOf(def) {
    if (!isObj(def) || !isObj(def.variants)) return [];
    return Object.keys(def.variants).map(function (id) {
      var m = def.variants[id];
      return { id: id, label: isObj(m) && typeof m.label === 'string' ? m.label : id };
    });
  }

  /*
   * v1.7 : champs que le noyau accepte sans en tirer de règle de jeu. render (F17) ne vaut que 'flat' (PROTOCOL 17.1,
   * le rendu lui-même vit ailleurs) ; palette (F21), noms courts vers des #rrggbb littéraux ; save (17.5), un booléen.
   */
  function checkV17(def) {
    if (def.render !== undefined && def.render !== 'flat') {
      throw DefError('F17', "render ne vaut que 'flat' (reçu : " + String(def.render).slice(0, 12) + ')');
    }
    var pal = def.palette;
    if (pal !== undefined) {
      if (!isObj(pal) || Array.isArray(pal)) throw DefError('F21', 'palette doit être un objet { nom: "#rrggbb" }');
      // Reprise 10 : un jeu pixel garde la palette du SDK et ses styles ; ses propres couleurs sont celles du rendu plat.
      if (def.render !== 'flat') throw DefError('F21', "palette n'existe qu'en rendu plat (render: 'flat')");
      var names = Object.keys(pal);
      if (names.length > OWN_PALETTE.MAX) throw DefError('F21', 'palette : 32 noms au plus (' + names.length + ' déclarés)');
      names.forEach(function (name) {
        if (!OWN_PALETTE.NAME.test(name)) throw DefError('F21', 'palette : nom hors format : ' + name.slice(0, 16) + ' (a-z puis a-z ou 0-9, 12 au plus)');
        if (typeof pal[name] !== 'string' || !HEX_COLOR.test(pal[name])) {
          throw DefError('F21', 'palette.' + name + ' doit être une couleur #rrggbb');
        }
      });
    }
    if (def.save !== undefined && typeof def.save !== 'boolean') throw DefError('W1', 'save vaut true ou false');
  }

  /*
   * v1.8 : champs d'habillage, de son et de mises. Aucun n'entre dans snapshot() ni hash() : thème et son sont des
   * effets, et la mise de chacun est une donnée de départ que l'hôte et le miroir reçoivent à l'identique (begin).
   */
  function checkV18(def) {
    if (def.theme !== undefined) checkTheme(def);
    if (def.sound !== undefined) checkSound(def.sound);
    if (def.bets !== undefined) checkBets(def);
  }

  /*
   * v1.10 (Y7, B17 ; SPEC §23.3, PROTOCOL §21.2) : aids et durations, dans la base seulement (V1 refuse l'un et l'autre
   * dans un mode, absents de VARIANT_FIELDS) ; durations nomme les modes, d'où un contrôle qui voit encore variants.
   * Mêmes bornes et mêmes messages que lint.js, pour qu'un jeu refusé ici le soit aussi au lint, et inversement.
   */
  function textLen(v) {
    return typeof v === 'string' ? Array.from(v.normalize('NFC')).length : -1;
  }
  function textIn(v, bounds) {
    var len = textLen(v);
    return len >= bounds[0] && len <= bounds[1];
  }
  function checkQuality(def) {
    if (def.aids !== undefined) checkAids(def.aids);
    var d = def.durations;
    if (d === undefined) return;
    if (!isObj(d)) throw DefError('B17', 'durations doit être un objet { base, <id de mode> : secondes }');
    var ids = isObj(def.variants) ? Object.keys(def.variants) : [];
    Object.keys(d).forEach(function (key) {
      if (key !== 'base' && ids.indexOf(key) < 0) {
        throw DefError('B17', 'durations : clé « ' + key.slice(0, 16) + " » inconnue ; base, ou l'id d'un mode");
      }
      if (!isInt(d[key]) || d[key] < MEDIAN_SECONDS[0] || d[key] > MEDIAN_SECONDS[1]) {
        throw DefError('B17', 'durations.' + key + ' est un entier de ' + MEDIAN_SECONDS[0] + ' à ' + MEDIAN_SECONDS[1] + ' secondes');
      }
    });
  }
  function checkAids(ad) {
    if (!isObj(ad)) throw DefError('Y7', 'aids doit être un objet { boost, assist }');
    ownKeys(ad, ['boost', 'assist'], 'Y7', 'aids');
    if (ad.boost === undefined && ad.assist === undefined) {
      throw DefError('Y7', 'aids porte boost, assist, ou les deux : aids: { boost: { label, def, steps }, assist: [{ id, label, cost }] }');
    }
    var b = ad.boost;
    if (b !== undefined) {
      if (!isObj(b)) throw DefError('Y7', 'aids.boost doit être un objet { label, def, steps }');
      ownKeys(b, ['label', 'def', 'steps'], 'Y7', 'aids.boost');
      if (!textIn(b.label, AIDS.LABEL)) throw DefError('Y7', 'aids.boost.label : de 2 à 24 caractères');
      if (!Array.isArray(b.steps) || b.steps.length < AIDS.STEPS_MIN || b.steps.length > AIDS.STEPS_MAX ||
        !b.steps.every(function (s) { return textIn(s, AIDS.STEP); })) {
        throw DefError('Y7', 'aids.boost.steps est un tableau de 4 à 6 noms de cran, de 2 à 16 caractères chacun');
      }
      if (!isInt(b.def) || b.def < 0 || b.def >= b.steps.length) {
        throw DefError('Y7', "aids.boost.def est l'indice du cran par défaut, un entier de 0 au nombre de crans moins un");
      }
    }
    var list = ad.assist;
    if (list === undefined) return;
    if (!Array.isArray(list) || list.length > AIDS.ASSIST_MAX) {
      throw DefError('Y7', 'aids.assist est un tableau de 0 à 2 aides : [{ id, label, cost }]');
    }
    var seen = {};
    list.forEach(function (x) {
      if (!isObj(x)) throw DefError('Y7', 'aids.assist ne contient que des objets { id, label, cost }');
      ownKeys(x, ['id', 'label', 'cost'], 'Y7', 'aids.assist');
      if (typeof x.id !== 'string' || !OPTION_KEY.test(x.id) || seen[x.id] === true) {
        throw DefError('Y7', "aids.assist : id au format d'une clé d'option (J1), propre à chaque aide");
      }
      seen[x.id] = true;
      if (!textIn(x.label, AIDS.LABEL)) throw DefError('Y7', 'aids.assist.label : de 2 à 24 caractères');
      if (!textIn(x.cost, AIDS.COST)) throw DefError('Y7', "aids.assist.cost (la contrepartie de l'aide) : de 2 à 40 caractères");
    });
  }
  // Fiche des aides (PROTOCOL §21.5) : { boost: { label, steps, def } | null, assist: [{ id, label, cost }] }, comme lint.js.
  function aidsOf(ad) {
    var b = isObj(ad.boost) ? { label: ad.boost.label, steps: ad.boost.steps.slice(), def: ad.boost.def } : null;
    var list = Array.isArray(ad.assist) ? ad.assist.map(function (x) { return { id: x.id, label: x.label, cost: x.cost }; }) : [];
    return { boost: b, assist: list };
  }

  // v1.9 (J1) : modes d'une option, des ids de def.variants ; sans modes déclarés, le champ n'a pas de sens.
  function checkOptionModes(def) {
    if (!isObj(def.options)) return;
    var ids = isObj(def.variants) ? Object.keys(def.variants) : [];
    Object.keys(def.options).forEach(function (key) {
      var m = def.options[key].modes;
      if (m === undefined) return;
      m.forEach(function (id) {
        if (ids.indexOf(id) < 0) {
          throw DefError('J1', "l'option « " + key + ' » nomme dans modes un mode absent de variants : ' + String(id).slice(0, 16));
        }
      });
    });
  }

  /*
   * v1.9 (Q6) : art: { keys, draw(g, key, a) }. Clés de ART.KEY, sans doublon, qui nomment ce qui existe : un mode de
   * variants, une option et l'une de ses valeurs, une astuce de 0 à 9, un avatar de 0 à 7 ; item:<id> reste libre (les
   * objets sont l'affaire du jeu). Le dessin ne se contrôle qu'au rendu (renderArt), jamais pendant une manche.
   */
  function checkArt(def) {
    var art = def.art;
    if (art === undefined) return;
    // Le g de renderArt est celui d'un jeu plat ; un jeu pixel garde ses aperçus et l'habillage d'Arcadian.
    if (def.render !== 'flat') throw DefError('Q6', "art n'existe qu'en rendu plat (render: 'flat')");
    if (!isObj(art)) throw DefError('Q6', 'art doit être un objet { keys, draw }');
    ownKeys(art, ['keys', 'draw'], 'Q6', 'art');
    if (typeof art.draw !== 'function') throw DefError('Q6', 'art.draw doit être une fonction draw(g, key, a)');
    var keys = art.keys;
    if (!Array.isArray(keys) || keys.length < 1 || keys.length > ART.MAX) {
      throw DefError('Q6', 'art.keys : liste de 1 à ' + ART.MAX + ' clés');
    }
    var ids = isObj(def.variants) ? Object.keys(def.variants) : [];
    var opts = isObj(def.options) ? def.options : {};
    // v1.10 (Q6) : ids des préréglages de la base et de chaque mode, déjà contrôlés par J7.
    var presets = [];
    [def].concat(ids.map(function (id) { return def.variants[id]; })).forEach(function (src) {
      if (Array.isArray(src.presets)) src.presets.forEach(function (p) { if (isObj(p) && presets.indexOf(p.id) < 0) presets.push(p.id); });
    });
    keys.forEach(function (key, i) {
      if (typeof key !== 'string' || !ART.KEY.test(key)) {
        throw DefError('Q6', 'art.keys : clé hors format : ' + String(key).slice(0, 32) + ' (cover, mode:<id>, opt:<clé>, opt:<clé>=<valeur>, item:<id>, avatar:<0 à 7>, tip:<0 à 9>, preset:<id>, emote:<0 à 3>)');
      }
      if (keys.indexOf(key) !== i) throw DefError('Q6', 'art.keys : clé en double : ' + key);
      var kind = key.split(':')[0];
      var rest = key.slice(kind.length + 1);
      if (kind === 'mode' && ids.indexOf(rest) < 0) throw DefError('Q6', 'art.keys : ' + key + ' nomme un mode absent de variants');
      if (kind === 'preset' && presets.indexOf(rest) < 0) {
        throw DefError('Q6', 'art.keys : ' + key + ' nomme un préréglage absent de presets (base et modes)');
      }
      if (kind !== 'opt') return;
      var cut = rest.indexOf('=');
      var name = cut < 0 ? rest : rest.slice(0, cut);
      if (!Object.prototype.hasOwnProperty.call(opts, name)) throw DefError('Q6', 'art.keys : ' + key + ' nomme une option absente de options');
      if (cut >= 0 && !optionValueOk(opts[name], rest.slice(cut + 1))) {
        throw DefError('Q6', 'art.keys : ' + key + ' nomme une valeur que l\'option ne prend pas');
      }
    });
  }

  /*
   * v1.15, perso (U1, U2 ; PROTOCOL §28.1) : cast: { colors: [8 noms], shapes: [{ id, label }] }, base seule (un mode
   * le refuse par V1, cast n'étant pas dans VARIANT_FIELDS), jeu plat à theme.players dont les couleurs sont celles des
   * persos. NOTE 2026-12 (perso) : les noms des couleurs sont obligatoires, le lecteur d'écran, les carrousels et
   * les cartes ne montrent jamais la couleur seule. lint.js (CAST_RULE) tient les mêmes bornes, comparées par scripts/test-persos.js.
   */
  function checkCast(def) {
    var c = def.cast;
    if (c === undefined) return;
    var bad = function (why) { return DefError('U1', 'cast : ' + why); };
    if (themePlayers(def) === null) throw bad("seulement dans un jeu plat (render: 'flat') qui déclare theme.players, dont les couleurs sont celles des persos");
    if (!isObj(c)) throw bad("s'écrit { colors: [8 noms], shapes: [{ id, label }] }");
    ownKeys(c, ['colors', 'shapes'], 'U1', 'cast');
    var colors = c.colors;
    if (!Array.isArray(colors) || colors.length !== CAST.COLORS) throw bad('colors : les ' + CAST.COLORS + ' noms des couleurs de theme.players, dans le même ordre');
    var seen = [];
    colors.forEach(function (v, i) {
      if (!plainLabel(v, CAST.COLOR_LABEL)) throw bad('colors[' + i + '] : nom lisible de 1 à ' + CAST.COLOR_LABEL + ' caractères (« Vert »)');
      if (seen.indexOf(v.toLowerCase()) >= 0) throw bad('colors : « ' + v + ' » nommé deux fois');
      seen.push(v.toLowerCase());
    });
    var shapes = c.shapes;
    if (!Array.isArray(shapes) || shapes.length < CAST.SHAPES[0] || shapes.length > CAST.SHAPES[1]) {
      throw bad('shapes : de ' + CAST.SHAPES[0] + ' à ' + CAST.SHAPES[1] + ' persos { id, label }');
    }
    var ids = [];
    var labels = [];
    shapes.forEach(function (s, i) {
      if (!isObj(s)) throw bad('shapes[' + i + '] s\'écrit { id, label }');
      ownKeys(s, ['id', 'label'], 'U1', 'cast.shapes[' + i + ']');
      if (typeof s.id !== 'string' || !CAST_ID.test(s.id)) throw bad('shapes[' + i + '].id hors format (une minuscule, puis minuscules, chiffres ou tirets, 16 au plus)');
      if (ids.indexOf(s.id) >= 0) throw bad('shapes : id « ' + s.id + ' » en double');
      if (!plainLabel(s.label, CAST.LABEL)) throw bad('shapes[' + i + '].label : nom lisible de 1 à ' + CAST.LABEL + ' caractères');
      if (labels.indexOf(s.label) >= 0) throw bad('shapes : libellé « ' + s.label + ' » en double');
      ids.push(s.id);
      labels.push(s.label);
    });
    // U2 : une illustration par perso, avatar:0 à avatar:<n − 1>, et aucune au-delà (elle ne serait jamais montrée).
    if (!isObj(def.art) || !Array.isArray(def.art.keys)) return;
    for (var k = 0; k < 8; k++) {
      var has = def.art.keys.indexOf('avatar:' + k) >= 0;
      if (k < shapes.length && !has) throw DefError('U2', 'art.keys : avatar:' + k + ' manque, une illustration par perso de cast.shapes');
      if (k >= shapes.length && has) throw DefError('U2', 'art.keys : avatar:' + k + ' ne nomme aucun perso (cast.shapes en compte ' + shapes.length + ')');
    }
  }

  // v1.15 (PROTOCOL §28.1) : cast tel que le rend meta(), copié pour que l'hôte ne touche jamais la définition.
  function castOf(c) {
    return { colors: c.colors.slice(), shapes: c.shapes.map(function (s) { return { id: s.id, label: s.label }; }) };
  }

  /*
   * v1.15 (PROTOCOL §28.2) : perso de chaque joueur d'un jeu à cast, une fois au départ. c est le rang de la couleur
   * résolue dans theme.players (i % 8 hors de la table, pour l'unicité seulement : le noyau ne change jamais une couleur).
   * La shape donnée est gardée si la paire est libre, sinon i % n, sinon le premier perso libre de cette couleur.
   * NOTE 2026-12 (perso) : sans shape donnée, les places reçoivent 0, 1, 2… ; les aperçus, le banc et le validateur
   * gardent ainsi l'image d'avant la v1.15. Aucune faute : l'unicité est l'affaire de l'hôte, pas du jeu.
   */
  function castShapes(n, table, colors, given) {
    var taken = Object.create(null);
    return colors.map(function (css, i) {
      var c = table.indexOf(css);
      if (c < 0) c = i % 8;
      var p = given[i];
      var s = isObj(p) && isInt(p.shape) && p.shape >= 0 && p.shape < n && !taken[c * 8 + p.shape] ? p.shape : -1;
      if (s < 0 && !taken[c * 8 + i % n]) s = i % n;
      for (var k = 0; s < 0 && k < n; k++) if (!taken[c * 8 + k]) s = k;
      if (s < 0) s = i % n;
      taken[c * 8 + s] = true;
      return s;
    });
  }

  // Luminance relative et rapport de contraste du WCAG 2 (sRGB), sur deux #rrggbb.
  function luminance(hex) {
    var n = parseInt(hex.slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastOf(a, b) {
    var la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  // v1.10 (Q5, CVD) : #rrggbb en sRGB linéaire, puis vu sous une simulation (kind absent : vision normale), bornée à [0, 1].
  function cvdLinear(hex, kind) {
    var n = parseInt(String(hex).slice(1), 16);
    var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    var m = kind ? CVD_MATRICES[kind] : null;
    if (!m) return c;
    return m.map(function (r) { return clamp(r[0] * c[0] + r[1] * c[1] + r[2] * c[2], 0, 1); });
  }
  // #rrggbb tel que le voit kind, réencodé en sRGB et arrondi (pour montrer, jamais pour juger : Q5 juge sans arrondi).
  function cvdSimulate(hex, kind) {
    return '#' + cvdLinear(hex, kind).map(function (v) {
      var e = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      var b = Math.round(clamp(e, 0, 1) * 255);
      return (b < 16 ? '0' : '') + b.toString(16);
    }).join('');
  }
  // ΔE2000 de deux #rrggbb (vision normale) ou de deux Lab : la forme qu'attendent lint.js et l'hôte.
  function deltaE2000Of(p, q) {
    var lab = function (v) { return typeof v === 'string' ? cvdLab(cvdLinear(v, null)) : v; };
    return deltaE2000(lab(p), lab(q));
  }
  // sRGB linéaire vers CIELAB (blanc D65).
  function cvdLab(c) {
    var X = (0.4124564 * c[0] + 0.3575761 * c[1] + 0.1804375 * c[2]) / 0.95047;
    var Y = 0.2126729 * c[0] + 0.7151522 * c[1] + 0.0721750 * c[2];
    var Z = (0.0193339 * c[0] + 0.1191920 * c[1] + 0.9503041 * c[2]) / 1.08883;
    var f = function (t) { return t > 216 / 24389 ? Math.pow(t, 1 / 3) : (24389 / 27 * t + 16) / 116; };
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  // CIEDE2000 entre deux couleurs Lab (Sharma, Wu et Dalal, 2005).
  function deltaE2000(p, q) {
    var R = Math.PI / 180;
    var p7 = function (v) { return Math.pow(v, 7); };
    var Cm = (Math.sqrt(p[1] * p[1] + p[2] * p[2]) + Math.sqrt(q[1] * q[1] + q[2] * q[2])) / 2;
    var G = 0.5 * (1 - Math.sqrt(p7(Cm) / (p7(Cm) + p7(25))));
    var a1 = p[1] * (1 + G), a2 = q[1] * (1 + G);
    var C1 = Math.sqrt(a1 * a1 + p[2] * p[2]), C2 = Math.sqrt(a2 * a2 + q[2] * q[2]);
    var hue = function (x, y) { if (x === 0 && y === 0) return 0; var h = Math.atan2(y, x) / R; return h < 0 ? h + 360 : h; };
    var h1 = hue(a1, p[2]), h2 = hue(a2, q[2]);
    var dh = 0;
    if (C1 * C2 !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
    var dL = q[0] - p[0], dC = C2 - C1, dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 * R);
    var Lm = (p[0] + q[0]) / 2, Cp = (C1 + C2) / 2, hm = h1 + h2;
    if (C1 * C2 !== 0) { if (Math.abs(h1 - h2) > 180) hm += h1 + h2 < 360 ? 360 : -360; hm /= 2; }
    var T = 1 - 0.17 * Math.cos((hm - 30) * R) + 0.24 * Math.cos(2 * hm * R) + 0.32 * Math.cos((3 * hm + 6) * R) -
      0.20 * Math.cos((4 * hm - 63) * R);
    var dT = 30 * Math.exp(-Math.pow((hm - 275) / 25, 2));
    var RC = 2 * Math.sqrt(p7(Cp) / (p7(Cp) + p7(25)));
    var SL = 1 + 0.015 * Math.pow(Lm - 50, 2) / Math.sqrt(20 + Math.pow(Lm - 50, 2));
    var SC = 1 + 0.045 * Cp, SH = 1 + 0.015 * Cp * T, RT = -Math.sin(2 * dT * R) * RC;
    return Math.sqrt(Math.pow(dL / SL, 2) + Math.pow(dC / SC, 2) + Math.pow(dH / SH, 2) + RT * (dC / SC) * (dH / SH));
  }
  /*
   * Paire la plus proche d'une liste de #rrggbb, en vision normale et sous les trois simulations : { d, kind, i, j }
   * (kind null en vision normale), ou null pour moins de deux couleurs. Q5 et lint.js jugent sur d.
   */
  function cvdClosest(list) {
    var best = null;
    [null, 'deut', 'prot', 'trit'].forEach(function (kind) {
      var labs = list.map(function (hex) { return cvdLab(cvdLinear(hex, kind)); });
      for (var i = 0; i < labs.length; i++) {
        for (var j = i + 1; j < labs.length; j++) {
          var de = deltaE2000(labs[i], labs[j]);
          if (best === null || de < best.d) best = { d: de, kind: kind, i: i, j: j };
        }
      }
    });
    return best;
  }
  function ownKeys(o, allowed, rule, what) {
    Object.keys(o).forEach(function (key) {
      if (allowed.indexOf(key) < 0) throw DefError(rule, what + ' : champ inconnu : ' + key.slice(0, 16) + ' (attendu : ' + allowed.join(', ') + ')');
    });
  }

  /*
   * Q5 (SPEC 16) : jeu plat seulement, comme palette ; polices de FONTS, huit couleurs nommées dans la palette du jeu,
   * rayon et bordure entiers. NOTE 2026-11 : le contraste se mesure ici, une fois, pour que le salon, la manette et
   * le podium d'un jeu thémé restent lisibles sans que chacun le revérifie.
   */
  function checkTheme(def) {
    var th = def.theme;
    if (def.render !== 'flat') throw DefError('Q5', "theme n'existe qu'en rendu plat (render: 'flat')");
    if (!isObj(th)) throw DefError('Q5', 'theme doit être un objet { font, colors, radius, border }');
    ownKeys(th, THEME.KEYS, 'Q5', 'theme');
    var f = th.font;
    if (!isObj(f)) throw DefError('Q5', 'theme.font doit être un objet { title, text }');
    ownKeys(f, ['title', 'text'], 'Q5', 'theme.font');
    ['title', 'text'].forEach(function (key) {
      if (typeof f[key] !== 'string' || !Object.prototype.hasOwnProperty.call(FONTS, f[key])) {
        throw DefError('Q5', 'theme.font.' + key + ' : police inconnue : ' + String(f[key]).slice(0, 16) + ' (attendu : ' + Object.keys(FONTS).join(', ') + ')');
      }
    });
    var pal = isObj(def.palette) ? def.palette : {};
    var cols = th.colors;
    if (!isObj(cols)) throw DefError('Q5', 'theme.colors doit être un objet { ' + THEME.COLORS.join(', ') + ' }');
    ownKeys(cols, THEME.COLORS, 'Q5', 'theme.colors');
    THEME.COLORS.forEach(function (key) {
      var name = cols[key];
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(pal, name)) {
        throw DefError('Q5', 'theme.colors.' + key + ' : un nom de la palette du jeu (reçu : ' + String(name).slice(0, 16) + ')');
      }
    });
    [['radius', THEME.RADIUS], ['border', THEME.BORDER]].forEach(function (b) {
      var v = th[b[0]];
      if (v !== undefined && (!isInt(v) || v < b[1][0] || v > b[1][1])) {
        throw DefError('Q5', 'theme.' + b[0] + ' : entier de ' + b[1][0] + ' à ' + b[1][1]);
      }
    });
    var hex = themeColors(def);
    // v1.10 (Q5 étendue, Q1-1) : muted porte du texte discret, good et bad des repères ; mêmes mesures sur bg.
    [['ink', THEME.INK], ['accent', THEME.ACCENT], ['muted', THEME.MUTED], ['good', THEME.STATUS], ['bad', THEME.STATUS]].forEach(function (c) {
      var r = contrastOf(hex[c[0]], hex.bg);
      if (r < c[1]) {
        var fr = function (x) { return String(x).replace('.', ','); };
        throw DefError('Q5', 'theme : contraste de ' + c[0] + ' sur bg de ' + fr(Math.floor(r * 100) / 100) + ', ' + fr(c[1]) + ' au moins');
      }
    });
    if (th.players !== undefined) {
      checkThemePlayers(th.players, pal, hex.bg);
      checkPlayersApart(th.players.map(function (name) { return pal[name].toLowerCase(); }), hex.panel);
    }
    if (th.sides !== undefined) checkThemeSides(th.sides, pal, hex.bg);
  }

  // v1.10 (Q5) : theme.sides, deux noms de la palette, deux couleurs distinctes, contrastées sur bg comme une place.
  function checkThemeSides(list, pal, bg) {
    if (!Array.isArray(list) || list.length !== 2) throw DefError('Q5', 'theme.sides : une liste de 2 noms de la palette du jeu');
    var seen = [];
    list.forEach(function (name, i) {
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(pal, name)) {
        throw DefError('Q5', 'theme.sides[' + i + '] : un nom de la palette du jeu (reçu : ' + String(name).slice(0, 16) + ')');
      }
      var hex = pal[name].toLowerCase();
      if (seen.indexOf(hex) >= 0) throw DefError('Q5', 'theme.sides : deux couleurs différentes, une par camp');
      seen.push(hex);
      var r = contrastOf(hex, bg);
      if (r < THEME.PLAYER_CONTRAST) {
        throw DefError('Q5', 'theme.sides[' + i + '] : contraste de ' + name + ' sur bg de ' +
          String(Math.floor(r * 100) / 100).replace('.', ',') + ', ' + THEME.PLAYER_CONTRAST + ' au moins');
      }
    });
  }

  /*
   * v1.9 (Q5) : theme.players, huit noms de la palette, huit couleurs distinctes (#rrggbb comparés sans la casse),
   * chacune à THEME.PLAYER_CONTRAST au moins sur bg : le pseudo d'une pastille pleine s'y écrit en bg.
   */
  function checkThemePlayers(list, pal, bg) {
    if (!Array.isArray(list) || list.length !== THEME.PLAYERS) {
      throw DefError('Q5', 'theme.players : une liste de ' + THEME.PLAYERS + ' noms de la palette du jeu');
    }
    var seen = [];
    list.forEach(function (name, i) {
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(pal, name)) {
        throw DefError('Q5', 'theme.players[' + i + '] : un nom de la palette du jeu (reçu : ' + String(name).slice(0, 16) + ')');
      }
      var hex = pal[name].toLowerCase();
      if (seen.indexOf(hex) >= 0) throw DefError('Q5', 'theme.players[' + i + '] : ' + name + ' reprend la couleur d\'une autre place');
      seen.push(hex);
      var r = contrastOf(hex, bg);
      if (r < THEME.PLAYER_CONTRAST) {
        throw DefError('Q5', 'theme.players[' + i + '] : contraste de ' + name + ' sur bg de ' +
          String(Math.floor(r * 100) / 100).replace('.', ',') + ', ' + THEME.PLAYER_CONTRAST + ' au moins');
      }
    });
  }

  /*
   * v1.10 (Q5 étendue, Q1-1) : chaque place à PLAYER_CONTRAST au moins sur panel aussi (fond des pastilles creuses et
   * des cartes de l'écran), et deux places à PLAYER_DE au moins en ΔE2000, en vision normale et sous deutéranopie,
   * protanopie et tritanopie (CVD). NOTE 2026-12 : la grâce de Boom Royal (Q5_DE_GRACE) est retirée, ses couleurs
   * refaites au lot 2 (Q1-1) passent le contrôle comme celles de tout jeu.
   */
  function checkPlayersApart(hexes, panel) {
    hexes.forEach(function (hex, i) {
      var r = contrastOf(hex, panel);
      if (r < THEME.PLAYER_CONTRAST) {
        throw DefError('Q5', 'theme.players[' + i + '] : contraste sur panel de ' + String(Math.floor(r * 100) / 100).replace('.', ',') +
          ', ' + THEME.PLAYER_CONTRAST + ' au moins');
      }
    });
    var near = cvdClosest(hexes);
    if (near === null || near.d >= THEME.PLAYER_DE) return;
    var seen = { deut: 'en deutéranopie', prot: 'en protanopie', trit: 'en tritanopie' };
    throw DefError('Q5', 'theme.players[' + near.i + '] et [' + near.j + '] trop proches ' + (near.kind ? seen[near.kind] : 'en vision normale') +
      ' : écart ΔE2000 de ' + near.d.toFixed(1).replace('.', ',') + ', ' + THEME.PLAYER_DE + ' au moins');
  }

  // v1.9 : couleurs des places d'un jeu plat qui déclare theme.players, en #rrggbb minuscules ; null sinon.
  function themePlayers(def) {
    if (def.render !== 'flat' || !isObj(def.theme) || !Array.isArray(def.theme.players)) return null;
    return def.theme.players.map(function (name) { return def.palette[name].toLowerCase(); });
  }

  // Les huit couleurs du thème en #rrggbb minuscules, lues dans la palette du jeu (theme déjà contrôlé).
  function themeColors(def) {
    var out = {};
    THEME.COLORS.forEach(function (key) { out[key] = def.palette[def.theme.colors[key]].toLowerCase(); });
    return out;
  }

  // Thème tel que le rendent describe et meta() : identifiants de police, #rrggbb, rayon et bordure écrits.
  function themeOf(def) {
    var th = def.theme;
    var out = {
      font: { title: th.font.title, text: th.font.text }, colors: themeColors(def),
      radius: th.radius === undefined ? THEME.DEFAULT_RADIUS : th.radius,
      border: th.border === undefined ? THEME.DEFAULT_BORDER : th.border
    };
    // v1.9 : écrit seulement s'il est déclaré, pour que le meta d'un thème d'avant ne change pas d'un octet.
    var seats = themePlayers(def);
    if (seats !== null) out.players = seats;
    // v1.10 : même règle pour les couleurs des camps.
    if (Array.isArray(th.sides)) out.sides = th.sides.map(function (name) { return def.palette[name].toLowerCase(); });
    return out;
  }

  // Une couche de recette jouable par tone() ou noise() : fréquences positives (rampe exponentielle), tenue sous SPAN.
  function soundLayerOk(l) {
    if (!Array.isArray(l)) return false;
    var tone = l[0] === 'tone';
    if (!tone && l[0] !== 'noise') return false;
    if (l.length !== (tone ? 7 : 6) || (tone && SOUND.WAVES.indexOf(l[1]) < 0)) return false;
    var o = tone ? 2 : 1;
    var nums = l.slice(o);
    if (!nums.every(isNum)) return false;
    var f0 = nums[0], f1 = nums[1], at = nums[2], dur = nums[3], vol = nums[4];
    return f0 >= SOUND.FREQ[0] && f0 <= SOUND.FREQ[1] && f1 >= SOUND.FREQ[0] && f1 <= SOUND.FREQ[1] &&
      at >= 0 && dur >= SOUND.MIN_DUR && at + dur <= SOUND.SPAN && vol >= 0 && vol <= 1;
  }

  // Un objet { nom: valeur } dont chaque clé passe re et chaque valeur test ; rend la liste des clés.
  function soundMap(o, what, re, test, wanted) {
    if (!isObj(o)) throw DefError('H7', 'sound.' + what + ' doit être un objet');
    var keys = Object.keys(o);
    keys.forEach(function (key) {
      if (!re.test(key)) throw DefError('H7', 'sound.' + what + ' : nom hors format : ' + key.slice(0, 16));
      if (!test(o[key])) throw DefError('H7', 'sound.' + what + '.' + key + ' : ' + wanted);
    });
    return keys;
  }

  /*
   * H7 (SPEC 16) : files et recipes nomment des sons de a.sfx (un nom commun redéclaré change de timbre), music
   * associe une phase à un fichier, et chaque fichier employé a sa ligne de crédits sous une licence admise.
   */
  function checkSound(snd) {
    if (!isObj(snd)) throw DefError('H7', 'sound doit être un objet { files, music, recipes, credits }');
    ownKeys(snd, SOUND.KEYS, 'H7', 'sound');
    var isFile = function (v) { return typeof v === 'string' && SOUND.FILE.test(v); };
    var fileMsg = 'un fichier .mp3 (minuscules, chiffres, tiret ; 52 caractères au plus)';
    var files = snd.files === undefined ? [] : soundMap(snd.files, 'files', SOUND.NAME, isFile, fileMsg);
    var recipes = snd.recipes === undefined ? [] : soundMap(snd.recipes, 'recipes', SOUND.NAME, function (v) {
      return Array.isArray(v) && v.length >= 1 && v.length <= SOUND.LAYERS && v.every(soundLayerOk);
    }, '1 à ' + SOUND.LAYERS + " couches ['tone', onde, f0, f1, début, durée, volume] ou ['noise', f0, f1, début, durée, volume]");
    if (files.length + recipes.length > SOUND.NAMES) throw DefError('H7', 'sound : ' + SOUND.NAMES + ' sons au plus');
    files.forEach(function (name) {
      if (recipes.indexOf(name) >= 0) throw DefError('H7', 'sound : ' + name + ' est à la fois un fichier et une recette');
    });
    var used = files.map(function (name) { return snd.files[name]; });
    if (snd.music !== undefined) {
      soundMap(snd.music, 'music', /^[a-z]+$/, isFile, fileMsg).forEach(function (phase) {
        if (SOUND.PHASES.indexOf(phase) < 0) throw DefError('H7', 'sound.music : phase inconnue : ' + phase.slice(0, 12) + ' (attendu : ' + SOUND.PHASES.join(', ') + ')');
        used.push(snd.music[phase]);
      });
    }
    if (snd.loops !== undefined) checkLoops(snd);
    if (snd.prio !== undefined) checkPrio(snd.prio, files.concat(recipes));
    var credits =snd.credits === undefined ? [] : snd.credits;
    if (!Array.isArray(credits)) throw DefError('H7', 'sound.credits doit être un tableau');
    var credited = [];
    credits.forEach(function (c, i) {
      var at = 'sound.credits[' + i + ']';
      if (!isObj(c)) throw DefError('H7', at + ' doit être un objet { file, title, author, source, license }');
      ownKeys(c, ['file', 'title', 'author', 'source', 'license'], 'H7', at);
      if (!isFile(c.file) || used.indexOf(c.file) < 0) throw DefError('H7', at + '.file : un fichier nommé dans sound.files ou sound.music');
      ['title', 'author'].forEach(function (key) {
        if (typeof c[key] !== 'string' || c[key].trim().length < 1 || c[key].length > SOUND.CREDIT) {
          throw DefError('H7', at + '.' + key + ' : texte de 1 à ' + SOUND.CREDIT + ' caractères');
        }
      });
      if (typeof c.source !== 'string' || !/^https:\/\/\S+$/.test(c.source) || c.source.length > SOUND.SOURCE) {
        throw DefError('H7', at + '.source : adresse https:// de ' + SOUND.SOURCE + ' caractères au plus');
      }
      if (SOUND.LICENSES.indexOf(c.license) < 0) throw DefError('H7', at + '.license : ' + SOUND.LICENSES.join(', '));
      credited.push(c.file);
    });
    used.forEach(function (file) {
      if (credited.indexOf(file) < 0) throw DefError('H7', 'sound : ' + file + ' sans ligne dans sound.credits');
    });
  }

  /*
   * v1.9 (H7) : sound.loops, { phase: [début, fin] } pour une phase de sound.music ; nombres de secondes, début ≥ 0,
   * fin ≤ LOOP.END, boucle de LOOP.MIN secondes au moins. La fin n'est pas comparée à la durée du fichier, que le noyau
   * ne voit pas : le lecteur s'en tient alors à la fin du fichier (comportement de AudioBufferSourceNode).
   */
  function checkLoops(snd) {
    var music = isObj(snd.music) ? snd.music : {};
    soundMap(snd.loops, 'loops', /^[a-z]+$/, function (v) {
      return Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] >= 0 &&
        v[1] <= SOUND.LOOP.END && v[1] - v[0] >= SOUND.LOOP.MIN;
    }, '[début, fin] en secondes, 0 ≤ début, fin ≤ ' + SOUND.LOOP.END + ', ' + SOUND.LOOP.MIN + ' s de boucle au moins')
      .forEach(function (phase) {
        if (typeof music[phase] !== 'string') throw DefError('H7', 'sound.loops.' + phase.slice(0, 12) + ' : une phase de sound.music');
      });
  }

  /*
   * v1.10 (H2, Q1-10) : sound.prio, { nom: entier de 1 à 5 } pour un son du jeu (files, recipes) ou un des dix sons
   * communs ; mêmes refus que lint.js (checkPrio), sous la règle H2.
   */
  function checkPrio(prio, own) {
    if (!isObj(prio)) throw DefError('H2', 'sound.prio doit être un objet { nom: priorité de 1 à 5 }');
    Object.keys(prio).forEach(function (name) {
      if (own.indexOf(name) < 0 && SFX.indexOf(name) < 0) {
        throw DefError('H2', 'sound.prio : « ' + name.slice(0, 16) + ' » ne nomme aucun son du jeu (files, recipes) ni du SDK');
      }
      var v = prio[name];
      if (!isInt(v) || v < PRIO.MIN || v > PRIO.MAX) throw DefError('H2', 'sound.prio.' + name + ' : entier de 1 à 5 (3 par défaut)');
    });
  }

  // v1.9 (W4) : bets.shares, ligne k de k + 1 parts entières décroissantes, de somme 100.
  function sharesOk(sh) {
    return Array.isArray(sh) && sh.length >= 1 && sh.length <= BETS.SHARES && sh.every(function (row, k) {
      if (!Array.isArray(row) || row.length !== k + 1) return false;
      var sum = 0;
      for (var i = 0; i < row.length; i++) {
        if (!isInt(row[i]) || row[i] < 0 || row[i] > 100 || (i > 0 && row[i] > row[i - 1])) return false;
        sum += row[i];
      }
      return sum === 100;
    });
  }

  // Mises (SPEC 22) : la mise se prend sur l'or gardé par le jeu, d'où save: true ; bornes entières et ordonnées.
  function checkBets(def) {
    var b = def.bets;
    if (!isObj(b)) throw DefError('W4', 'bets doit être un objet { min, max, step, default }');
    ownKeys(b, BETS.KEYS, 'W4', 'bets');
    // NOTE 2026-11 (v1.8) : en foule, chaque place est une équipe, sans compte ni or à miser ; l'étape des mises s'y
    // montrait sans qu'aucune mise ne s'applique. Un mode foule hérite aussi des bets de la base : refusé de même.
    if (def.players.teams !== undefined) {
      throw DefError('W4', "bets n'existe pas en mode foule (players.teams) : chaque place y est une équipe, pas un joueur");
    }
    if (def.save !== true) throw DefError('W4', "bets demande save: true : l'or misé est celui que le jeu garde");
    var r = betsOf(b);
    if (!isInt(r.min) || !isInt(r.max) || r.min < BETS.MIN || r.max > BETS.MAX || r.max < r.min) {
      throw DefError('W4', 'bets : min et max entiers, ' + BETS.MIN + ' ≤ min ≤ max ≤ ' + BETS.MAX);
    }
    var okStep = Array.isArray(r.step) && r.step.length >= 1 && r.step.length <= 3 && r.step.every(function (s, i) {
      return isInt(s) && s >= 1 && s <= BETS.MAX && (i === 0 || s > r.step[i - 1]);
    });
    if (!okStep) throw DefError('W4', 'bets.step : 1 à 3 entiers positifs croissants');
    if (!isInt(r.default) || r.default < r.min || r.default > r.max) throw DefError('W4', 'bets.default : entier entre min et max');
    if (b.shares !== undefined && !sharesOk(b.shares)) {
      throw DefError('W4', 'bets.shares : 1 à ' + BETS.SHARES + ' lignes ; la ligne k porte k + 1 parts entières décroissantes de somme 100 ([[100], [80, 20], ...])');
    }
  }

  // Mises complétées par les défauts (bets déjà contrôlé, ou sur le point de l'être) ; copie, jamais l'objet du jeu.
  function betsOf(b) {
    var min = b.min === undefined ? BETS.MIN : b.min;
    var max = b.max === undefined ? BETS.MAX : b.max;
    var dflt = b.default === undefined ? (isInt(min) && isInt(max) ? clamp(BETS.DEFAULT, min, max) : BETS.DEFAULT) : b.default;
    var out = { min: min, max: max, step: Array.isArray(b.step) ? b.step.slice() : BETS.STEP.slice(), default: dflt };
    // v1.9 : shares écrit seulement s'il est déclaré (meta des mises d'avant inchangé), recopié ligne à ligne.
    if (Array.isArray(b.shares)) out.shares = b.shares.map(function (row) { return Array.isArray(row) ? row.slice() : row; });
    return out;
  }

  // PROTOCOL 17.4 : niveau d'un robot, de 1 à 5 ; absent ou mal formé, le niveau moyen.
  function levelOf(v) {
    return isNum(v) ? clamp(Math.round(v), BOT_LEVEL.MIN, BOT_LEVEL.MAX) : BOT_LEVEL.DEFAULT;
  }
  // Texte JSON d'un objet simple (ni tableau, ni Date, ni Map, ni cycle), ou null. toString plutôt que le prototype :
  // une sauvegarde peut venir d'un autre contexte (postMessage, vm du validateur).
  function plainJson(v) {
    if (!isObj(v) || Object.prototype.toString.call(v) !== '[object Object]') return null;
    try {
      var str = JSON.stringify(v);
      return typeof str === 'string' ? str : null;
    } catch (e) {
      return null;
    }
  }
  /*
   * PROTOCOL 17.5 : sauvegarde de départ reçue de l'hôte. Copie d'un objet simple de 2 000 caractères au plus ;
   * {} pour un joueur connecté dont l'objet ne passe pas (il pourra réécrire) ; null pour un invité.
   */
  function saveOf(v) {
    if (v === null || v === undefined) return null;
    var str = plainJson(v);
    return str !== null && str.length <= SAVE.CHARS ? JSON.parse(str) : {};
  }

  // Une étiquette seule s'écrit en chaîne : les jeux de la v1.2 (genre: 'arene') restent valides tels quels.
  function genresOf(def) {
    return Array.isArray(def.genre) ? def.genre : [def.genre];
  }

  // A4 (SPEC 2) : une à trois étiquettes du vocabulaire, sans doublon, puis les mots-clés libres.
  function checkGenre(def) {
    var list = genresOf(def);
    if (list.length < 1 || list.length > MAX_GENRES) {
      throw DefError('A4', 'genre : une à trois étiquettes (' + list.length + ' données)');
    }
    list.forEach(function (label, idx) {
      if (GENRES.indexOf(label) < 0) {
        throw DefError('A4', 'genre absent ou inconnu : ' + String(label) + ' (attendu : ' + GENRES.join(', ') + ')');
      }
      if (list.indexOf(label) !== idx) throw DefError('A4', 'genre : étiquette en double : ' + label);
    });
    checkTags(def.tags);
  }

  // tags est facultatif ; présent, c'est un tableau de cinq mots-clés au plus, chacun au format de TAG_FORMAT.
  function checkTags(tags) {
    if (tags === undefined) return;
    if (!Array.isArray(tags)) throw DefError('A4', 'tags doit être un tableau de mots-clés');
    if (tags.length > MAX_TAGS) throw DefError('A4', 'tags : cinq mots-clés au plus (' + tags.length + ' donnés)');
    tags.forEach(function (tag) {
      if (typeof tag !== 'string' || !TAG_FORMAT.test(tag)) {
        throw DefError('A4', 'mot-clé hors format : ' + String(tag).slice(0, 20) + ' (2 à 16 caractères a-z, 0-9 ou tiret)');
      }
    });
  }

  // v1.7 : l'option range qui règle le chrono du tour (turn.option), ou null sans elle ou hors des bornes 3 à 30.
  function turnOptionOf(def) {
    var key = isObj(def.turn) ? def.turn.option : undefined;
    if (typeof key !== 'string' || !isObj(def.options) || !Object.prototype.hasOwnProperty.call(def.options, key)) return null;
    var o = def.options[key];
    if (!isObj(o) || o.type !== 'range' || !isInt(o.min) || !isInt(o.max)) return null;
    return o.min >= TURN_MIN_SECONDS && o.max <= TURN_MAX_SECONDS ? o : null;
  }

  // Mode absent = temps réel : les jeux écrits avant le tour par tour restent valides tels quels.
  function modeOf(def) {
    return def.mode === undefined ? 'realtime' : def.mode;
  }

  /*
   * M1 et M2 (SPEC 12) : un jeu au tour par tour déclare son chrono, un jeu en temps réel n'en a aucun.
   * PROTOCOL 10.1 : 'mixed' suit exactement les règles de 'turns' ; seul a.together l'en distingue.
   */
  function checkMode(def, shared) {
    var mode = modeOf(def);
    if (MODES.indexOf(mode) < 0) {
      throw DefError('M1', 'mode inconnu : ' + String(mode) + " (attendu : 'realtime', 'turns' ou 'mixed')");
    }
    if (def.togetherEnd !== undefined && typeof def.togetherEnd !== 'function') {
      throw DefError('A4', 'togetherEnd doit être une fonction');
    }
    if (mode === 'realtime') {
      // v1.7 : dans un mode résolu, turnStart et timeout servent aux autres modes du jeu.
      (shared && shared.turn ? ['turn'] : ['turn', 'turnStart', 'timeout']).forEach(function (key) {
        if (def[key] !== undefined) throw DefError('M1', key + " n'existe qu'en mode 'turns' ou 'mixed'");
      });
      return;
    }
    var secs = isObj(def.turn) ? def.turn.seconds : undefined;
    if (!isInt(secs) || secs < TURN_MIN_SECONDS || secs > TURN_MAX_SECONDS) {
      throw DefError('M1', 'en mode ' + mode + ', turn.seconds est un entier de 3 à 30');
    }
    // v1.7 (PROTOCOL 17.6) : turn.option nomme une option range qui règle le chrono ; M2 se compte avec son maximum.
    var tick = turnOptionOf(def);
    if (def.turn.option !== undefined) {
      if (tick === null) throw DefError('M1', 'turn.option nomme une option range déclarée, de min ≥ 3 et max ≤ 30');
      secs = tick.max;
    }
    if (def.turn.order !== undefined && TURN_ORDERS.indexOf(def.turn.order) < 0) {
      throw DefError('M2', "turn.order vaut 'seat' (ordre des places, par défaut) ou 'random' (sens du tour tiré à chaque manche)");
    }
    // PROTOCOL 9.1 : une équipe de cent téléphones ne joue pas « son » coup, le tour par tour n'a pas de mode foule.
    if (def.players.teams !== undefined) throw DefError('M1', 'le mode foule (players.teams) n\'existe pas en mode ' + mode);
    ['turnStart', 'timeout'].forEach(function (key) {
      if (def[key] !== undefined && typeof def[key] !== 'function') throw DefError('A4', key + ' doit être une fonction');
    });
    var needed = TURN_MIN_ROUNDS * def.players.max * secs;
    if (def.duration < needed) {
      throw DefError('M2', 'duration doit laisser deux tours de table à l\'effectif maximum (chaque joueur joue deux fois) : au moins ' + needed + ' secondes');
    }
  }

  /* ===== Formats, tables et contrôle P1 (SPEC 14, PROTOCOL 11.1 ; agent noyau-formats) : début du bloc =====
   * Ce qu'on vit dans une partie : manche courte, aventure à niveaux ou survie, chacun pour soi ou tous
   * ensemble. Un jeu qui ne déclare ni format ni goal reste une manche chacun pour soi, avec les mêmes
   * contrôles et les mêmes messages qu'avant (D1 garde la durée d'une manche). Le reste vit dans create
   * (bloc « Formats » plus bas).
   */
  // v1.7 (PROTOCOL 17.3) : 'match', des manches jusqu'à la victoire, s'ajoute en dernier.
  var FORMATS = ['round', 'adventure', 'survival', 'match'];
  var GOALS = ['versus', 'coop'];
  // P1 : bornes de duration par format, en secondes ; en aventure, elles valent pour toute l'aventure, en match
  // pour tout le match. NOTE 2026-11 (v1.7, PROTOCOL 17.6) : relâchées, les jeux d'avant restent dans les anciennes.
  var FORMAT_SECONDS = { round: [30, 1800], adventure: [60, 3600], survival: [60, 3600], match: [120, 3600] };
  var STAGES_MIN = 2;
  var STAGES_MAX = 20;
  // SPEC 14 : la carte « NIVEAU n / total » fige le jeu 1,5 seconde.
  var STAGE_CARD_FRAMES = 90;

  function formatOf(def) {
    return def.format === undefined ? 'round' : def.format;
  }
  function goalOf(def) {
    return def.goal === undefined ? 'versus' : def.goal;
  }

  // P1 : format et but connus ; stages et stage n'existent qu'en aventure ; duration dans les bornes du format.
  function checkFormat(def, shared) {
    var format = formatOf(def);
    if (FORMATS.indexOf(format) < 0) {
      throw DefError('P1', 'format inconnu : ' + String(format).slice(0, 12) + " (attendu : 'round', 'adventure', 'survival' ou 'match')");
    }
    checkMatch(def, format === 'match', shared);
    var goal = goalOf(def);
    if (GOALS.indexOf(goal) < 0) {
      throw DefError('P1', 'goal inconnu : ' + String(goal).slice(0, 12) + " (attendu : 'versus' ou 'coop')");
    }
    if (format === 'adventure') {
      if (!isInt(def.stages) || def.stages < STAGES_MIN || def.stages > STAGES_MAX) {
        throw DefError('P1', 'en aventure, stages est un entier de 2 à ' + STAGES_MAX);
      }
      if (typeof def.stage !== 'function') throw DefError('P1', 'en aventure, stage(s, a) est une fonction');
    } else {
      (shared && shared.stage ? ['stages'] : ['stages', 'stage']).forEach(function (key) {
        if (def[key] !== undefined) throw DefError('P1', key + " n'existe qu'en format 'adventure'");
      });
    }
    if (format === 'round') return;
    var span = FORMAT_SECONDS[format];
    if (!isNum(def.duration) || def.duration < span[0] || def.duration > span[1]) {
      throw DefError('P1', 'en format ' + format + ', duration est compris entre ' + span[0] + ' et ' + span[1] + ' secondes');
    }
  }
  /*
   * v1.13 (PROTOCOL 22.13) : l'option range qui dit les manches à gagner (rounds.option), ou null sans elle ou hors
   * bornes. NOTE 2026-12 : Boom Royal réglait ses manches gagnantes par une option et déclarait rounds.wins à 5 pour
   * que le noyau ne close pas le match avant lui ; la carte de départ, BALLE DE MATCH, la fiche et le remboursement
   * d'un remplaçant lisaient alors 5. Le défaut de l'option vaut rounds.wins, comme turn.seconds pour turn.option.
   */
  function roundsOptionOf(def) {
    var r = def.rounds;
    var key = isObj(r) ? r.option : undefined;
    if (typeof key !== 'string' || !isObj(def.options) || !Object.prototype.hasOwnProperty.call(def.options, key)) return null;
    var o = def.options[key];
    if (!isObj(o) || o.type !== 'range' || !isInt(o.min) || !isInt(o.max) || !isInt(o.default)) return null;
    return o.min >= ROUNDS.WINS[0] && o.max <= Math.min(ROUNDS.WINS[1], r.max) && o.default === r.wins ? o : null;
  }
  // { wins, max } du meta, avec option seulement quand le jeu la déclare : le meta des autres jeux reste à l'octet.
  function roundsMeta(def) {
    var out = { wins: def.rounds.wins, max: def.rounds.max };
    if (roundsOptionOf(def) !== null) out.option = def.rounds.option;
    return out;
  }
  // P8 (PROTOCOL 17.3) : rounds { wins, max } et round(s, a) obligatoires en match, absents ailleurs.
  function checkMatch(def, match, shared) {
    if (!match) {
      (shared && shared.round ? ['rounds'] : ['rounds', 'round']).forEach(function (key) {
        if (def[key] !== undefined) throw DefError('P8', key + " n'existe qu'en format 'match'");
      });
      return;
    }
    var r = def.rounds;
    var ok = isObj(r) && isInt(r.wins) && isInt(r.max) && r.wins >= ROUNDS.WINS[0] && r.wins <= ROUNDS.WINS[1] &&
      r.max >= r.wins && r.max <= ROUNDS.MAX;
    if (!ok) throw DefError('P8', 'en match, rounds est { wins, max } entiers : wins de 1 à 9, max de wins à 15');
    if (r.option !== undefined && roundsOptionOf(def) === null) {
      throw DefError('P8', 'rounds.option nomme une option range déclarée, de min ≥ 1 et max ≤ 9 et ≤ rounds.max, dont le défaut vaut rounds.wins');
    }
    if (typeof def.round !== 'function') throw DefError('P8', 'en match, round(s, a) est une fonction');
    // Reprise 10 : une manche se gagne par un joueur ; tous ensemble contre le jeu, il n'y a personne à couronner.
    if (goalOf(def) === 'coop') throw DefError('P8', "un match se joue chacun pour soi (goal: 'coop' refusé en format 'match')");
  }
  // ===== Formats, tables et contrôle P1 : fin du bloc =====

  var pending = null;
  var gameCalls = 0;

  var Arcadian = {
    game: function (def) {
      gameCalls++;
      // Remis à null avant le contrôle : une définition refusée ne doit pas laisser l'ancienne en place.
      pending = null;
      checkDef(def);
      pending = def;
    }
  };

  /* ===== Monde, tables et contrôle O1 (SPEC 15, PROTOCOL 11.1 ; agent noyau-monde) : début du bloc =====
   * Un jeu sans world ni carte ne voit aucune différence : caméra immobile en (0, 0), rien de neuf
   * dans l'instantané ni dans l'empreinte. Le reste du monde vit dans create (bloc « Monde » plus bas).
   */
  var CAMERAS = ['group', 'scroll'];
  // NOTE 2026-11 (v1.6, PROTOCOL 16.1) : maxH passe de 720 à 8 000 et la carte de 90 à 1 000 lignes, pour les jeux
  // qui montent. MAP_MAX_TILES garde le plafond d'avant (1 000 × 90 tuiles) : la synchronisation du miroir ne grossit pas.
  var WORLD_BOUNDS = { minW: 320, maxW: 8000, minH: 180, maxH: 8000 };
  var MAP_MAX_COLS = 1000;
  var MAP_MAX_ROWS = 1000;
  var MAP_MAX_TILES = 90000;
  var MAP_TILES = [8, 16];

  function checkWorld(def) {
    var w = def.world;
    if (w !== undefined) {
      var ok = isObj(w) && isInt(w.w) && isInt(w.h) && w.w >= WORLD_BOUNDS.minW && w.w <= WORLD_BOUNDS.maxW &&
        w.h >= WORLD_BOUNDS.minH && w.h <= WORLD_BOUNDS.maxH;
      if (!ok) throw DefError('O1', 'world doit être { w, h } entiers, w de 320 à 8000 et h de 180 à 8000');
    }
    if (def.camera !== undefined && CAMERAS.indexOf(def.camera) < 0) {
      throw DefError('O1', 'camera vaut group ou scroll (reçu : ' + String(def.camera).slice(0, 12) + ')');
    }
  }
  function worldOf(def) {
    return isObj(def.world) ? { w: def.world.w, h: def.world.h } : null;
  }
  function cameraOf(def) {
    return def.camera === undefined ? 'group' : def.camera;
  }
  // ===== Monde, tables et contrôle O1 : fin du bloc =====

  // Consomme la définition : un second fichier évalué dans le même contexte ne peut pas hériter de la précédente.
  function takeDefinition() {
    var def = pending;
    var n = gameCalls;
    pending = null;
    gameCalls = 0;
    if (n === 0) throw DefError('A1', 'le fichier ne contient aucun appel à Arcadian.game({...})');
    if (n > 1) throw DefError('A1', 'un seul appel à Arcadian.game est permis (' + n + ' trouvés)');
    if (!def) throw DefError('A1', 'la définition passée à Arcadian.game a été refusée');
    return def;
  }

  function copyOptions(options) {
    var out = {};
    if (!isObj(options)) return out;
    Object.keys(options).forEach(function (key) {
      var o = options[key];
      var c = { label: o.label.trim(), type: o.type, default: o.default };
      if (o.type === 'range') { c.min = o.min; c.max = o.max; }
      if (o.type === 'text') c.max = textMax(o);
      if (o.type === 'choice') c.choices = o.choices.slice();
      // v1.10 (PROTOCOL 20.2) : bornes résolues, défaut en liste dans l'ordre de choices (celui que lit a.opt).
      if (o.type === 'set') {
        var sb = setBounds(o);
        c.choices = o.choices.slice();
        c.min = sb[0];
        c.max = sb[1];
        c.default = o.choices.filter(function (x) { return o.default.indexOf(x) >= 0; });
      }
      // v1.9 (J1) : présentation de la tuile, recopiée seulement si elle est déclarée (meta d'avant inchangé).
      if (o.group !== undefined) c.group = o.group;
      if (o.hint !== undefined) c.hint = o.hint;
      if (Array.isArray(o.modes)) c.modes = o.modes.slice();
      if (isObj(o.labels)) {
        c.labels = {};
        Object.keys(o.labels).forEach(function (v) { c.labels[v] = o.labels[v]; });
      }
      // 2.11.3 (SPEC M15) : mots au tour par tour, recopiés seulement s'ils sont déclarés (meta d'avant inchangé).
      if (isObj(o.inTurns)) c.inTurns = JSON.parse(JSON.stringify(o.inTurns));
      // v1.14 (J8) : recopié tel quel comme labels ; jamais dans begin, snapshot() ni hash() (PROTOCOL 23.6).
      if (isObj(o.hints)) {
        c.hints = {};
        Object.keys(o.hints).forEach(function (v) { c.hints[v] = o.hints[v]; });
      }
      out[key] = c;
    });
    return out;
  }

  /* ===== Fiche « Comment jouer » (SPEC §18, PROTOCOL 15) : début du bloc =====
   * howto: { aim, pad, tips? } se lit entre deux manches, sur le téléphone et sur le grand écran. Ce texte
   * s'écrit en DOM (textContent), pas dans la police 5 × 7 : il garde ses accents (G7, G1 ne s'y applique
   * pas), mais seuls les caractères de HOWTO.CHARS passent. Le noyau ne refuse jamais un jeu pour sa fiche
   * (S1 à S5 sont l'affaire du lint) : cleanHowto ne lève pas et un champ hors règle prend son défaut.
   * La fiche reste hors de snapshot() et hash() : la manche n'en dépend pas, les empreintes non plus.
   */
  var HOWTO_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ' +
    'àâäçéèêëîïôöùûüÿæœÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸÆŒ0123456789' + " .,;:!?'’-+=/%()«»…";
  // C4 et C5 : une légende par zone de direction, puis une par bouton, dans l'ordre de la disposition
  // (celui de ArcadianPad.LAYOUTS : dir, puis les lettres de keys).
  var HOWTO_KEYS = {};
  Object.keys(CONTROLS).forEach(function (id) {
    var c = CONTROLS[id];
    HOWTO_KEYS[id] = Object.freeze((c.axes === 'none' ? [] : [c.axes]).concat(c.buttons));
  });
  var HOWTO = Object.freeze({
    AIM: Object.freeze([10, 60]), LABEL: Object.freeze([2, 20]), LABEL_WORDS: 3,
    TIP: Object.freeze([10, 60]), TIPS: 2, KEYS: Object.freeze(HOWTO_KEYS), CHARS: HOWTO_CHARS,
    DEFAULT_DIR: 'Se déplacer',
    // v1.15 (S7, PROTOCOL 27.2) : barème, de 1 à POINTS lignes [texte, valeur].
    POINTS: 8, POINT: Object.freeze([2, 28]), POINT_VALUE: Object.freeze([-999, 9999])
  });
  // Au-delà, le texte serait coupé de toute façon : inutile de nettoyer des mégaoctets pour en garder 60.
  var HOWTO_RAW_MAX = 400;
  // Astuces examinées au plus : les suivantes ne seraient jamais gardées.
  var HOWTO_TIPS_SCAN = 8;

  // Forme NFC, tout caractère hors HOWTO.CHARS devient une espace (saut de ligne et émoji compris),
  // espaces réduites, bords rognés. Une valeur qui n'est pas une chaîne rend ''.
  function howtoClean(value) {
    if (typeof value !== 'string') return '';
    var out = '';
    Array.from(value.slice(0, HOWTO_RAW_MAX).normalize('NFC')).forEach(function (ch) {
      out += HOWTO_CHARS.indexOf(ch) >= 0 ? ch : ' ';
    });
    return out.replace(/ {2,}/g, ' ').trim();
  }

  // Coupe à max caractères, au dernier mot entier s'il en reste au moins la moitié, et le dit par « … ».
  // Après howtoClean, chaque caractère tient en une unité UTF-16 : length compte bien les caractères.
  function howtoCut(text, max) {
    if (text.length <= max) return text;
    var head = text.slice(0, max - 1);
    var space = head.lastIndexOf(' ');
    if (space >= max / 2) head = head.slice(0, space);
    return head.replace(/[ ,;:\-]+$/, '') + '…';
  }

  // Une ligne de fiche nettoyée et bornée ; l'hôte et le relais y passent aussi l'accroche (80 caractères).
  function howtoText(value, max) {
    var text = howtoClean(value);
    return isInt(max) && max >= 2 ? howtoCut(text, max) : text;
  }

  /*
   * Fiche bornée { aim, pad, tips, auto } à partir de ce que déclare le jeu, ou de ce que redit l'hôte :
   * meta(), shell.js, le relais et la manette passent tous par ici. Défauts : aim = accroche coupée,
   * zone de direction « Se déplacer », bouton sans légende (la lettre seule), pas d'astuce.
   * NOTE 2026-11 : auto vaut true quand raw n'est pas un objet, ou quand il porte déjà auto: true. Sans
   * ce second cas, la fiche par défaut perdrait sa mention « Le jeu te dira à quoi servent les boutons »
   * en repassant ici chez l'hôte, puis au relais, puis à la manette ; ainsi cleanHowto(cleanHowto(x)) = cleanHowto(x).
   */
  function cleanHowto(raw, controls, tagline) {
    var keys = typeof controls === 'string' && Object.prototype.hasOwnProperty.call(HOWTO_KEYS, controls) ? HOWTO_KEYS[controls] : [];
    var out = { aim: howtoText(tagline, HOWTO.AIM[1]), pad: {}, tips: [], auto: true };
    keys.forEach(function (key) { out.pad[key] = BUTTONS.indexOf(key) >= 0 ? '' : HOWTO.DEFAULT_DIR; });
    try {
      if (!isObj(raw)) return out;
      out.auto = raw.auto === true;
      var aim = howtoText(raw.aim, HOWTO.AIM[1]);
      if (aim.length >= HOWTO.AIM[0]) out.aim = aim;
      var pad = raw.pad;
      if (isObj(pad)) {
        keys.forEach(function (key) {
          var words = howtoClean(pad[key]).split(' ').slice(0, HOWTO.LABEL_WORDS).join(' ');
          var label = howtoCut(words, HOWTO.LABEL[1]);
          if (label.length >= HOWTO.LABEL[0]) out.pad[key] = label;
        });
      }
      var tips = raw.tips;
      if (Array.isArray(tips)) {
        for (var i = 0; i < tips.length && i < HOWTO_TIPS_SCAN && out.tips.length < HOWTO.TIPS; i++) {
          var tip = howtoText(tips[i], HOWTO.TIP[1]);
          if (tip.length >= HOWTO.TIP[0]) out.tips.push(tip);
        }
      }
      /*
       * v1.15 (S7, PROTOCOL 27.2) : barème, seulement s'il en reste une ligne valide ; sans lui, la fiche reste à l'octet.
       * NOTE 2026-12 (2.12.1) : en Arcade de Boom Royal, le score départageait la cagnotte sans qu'on sache ce qui
       * rapportait des points (CLARTE.md, constats 6 et 73).
       */
      var pts = raw.points;
      if (Array.isArray(pts)) {
        var ptSeen = Object.create(null);
        var ptList = [];
        for (var pi = 0; pi < pts.length && pi < HOWTO.POINTS * 2 && ptList.length < HOWTO.POINTS; pi++) {
          var row = pts[pi];
          if (!Array.isArray(row) || row.length !== 2 || !isInt(row[1])) continue;
          if (row[1] < HOWTO.POINT_VALUE[0] || row[1] > HOWTO.POINT_VALUE[1]) continue;
          var ptText = howtoText(row[0], HOWTO.POINT[1]);
          if (ptText.length < HOWTO.POINT[0] || ptSeen[ptText]) continue;
          ptSeen[ptText] = true;
          ptList.push([ptText, row[1]]);
        }
        if (ptList.length > 0) out.points = ptList;
      }
    } catch (e) {
      // Accesseur ou Proxy qui lève : ce qui est déjà lu reste, le reste garde son défaut.
    }
    return out;
  }
  /* ===== Fiche « Comment jouer » : fin du bloc ===== */

  /* ===== Clavier (v1.15, PROTOCOL §29.1) : début du bloc =====
   * NOTE 2026-12 (clavier) : le clavier est une seconde manette, offerte seulement là où le jeu est déjà affiché sur un
   * ordinateur ; le téléphone reste la première. Cette table est la seule : l'hôte, la vue regard, la manette (aide « ? »)
   * et scripts/make-pages.js la lisent ici, aucune copie ailleurs. Une touche sans lettre se reconnaît par event.code, une
   * lettre par event.key en minuscule (la lettre imprimée) : la légende « A » est vraie sur un AZERTY comme sur un QWERTY.
   * WASD n'est pas lu : la touche marquée A est le bouton A (demande du propriétaire), un QWERTY joue aux flèches.
   * Jamais Maj (cinq appuis ouvrent les touches rémanentes de Windows), ni Tab, F1 à F12, Ctrl, Alt ou Méta : les gardes
   * sont celles de l'appelant (§29.2), ces touches n'entrent pas dans la table. Rien de ce bloc n'entre dans l'état, ni
   * dans snapshot() ou hash() : le jeu reçoit la même entrée [x, y, masque] que d'une manette.
   */
  function keyRow(codes, keys) { return Object.freeze({ codes: Object.freeze(codes), keys: Object.freeze(keys) }); }
  var KEYBOARD = Object.freeze({
    up: keyRow(['ArrowUp'], ['z']), down: keyRow(['ArrowDown'], ['s']),
    left: keyRow(['ArrowLeft'], ['q']), right: keyRow(['ArrowRight'], ['d']),
    a: keyRow(['Space'], ['a']), b: keyRow(['Enter', 'NumpadEnter'], ['b']),
    // abcd seulement : cette disposition n'a pas de direction, D y est donc le bouton D et jamais la droite.
    c: keyRow([], ['c']), d: keyRow([], ['d']),
    // Écran hôte seulement (§29.7) : l'écran distant garde Échap pour sortir du plein écran.
    pause: keyRow(['Escape'], ['p']),
    CAPS: Object.freeze({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Espace', Enter: 'Entrée', Escape: 'Échap' }),
    NAMES: Object.freeze({
      ArrowUp: 'flèche haut', ArrowDown: 'flèche bas', ArrowLeft: 'flèche gauche', ArrowRight: 'flèche droite',
      Space: 'barre d’espace', Enter: 'touche Entrée', Escape: 'touche Échap'
    }),
    REPEAT_MS: 250, HINT_MS: 8000, PER_HOST: 1
  });
  // Ordre de recherche d'une touche : directions, boutons, pause. Une lettre portée par deux zones (D : droite et bouton D)
  // va à celle que la disposition a.
  var KEY_ORDER = ['up', 'down', 'left', 'right', 'a', 'b', 'c', 'd', 'pause'];
  var KEY_DIRS = { dpad: ['up', 'down', 'left', 'right'], stick: ['up', 'down', 'left', 'right'], lr: ['left', 'right'], none: [] };
  // Mêmes clés que HOWTO.KEYS (contrôle : test-sdk.js) ; tirée de CONTROLS pour qu'une disposition neuve y entre seule.
  var KEYBOARD_ZONES_RAW = {};
  Object.keys(CONTROLS).forEach(function (id) {
    KEYBOARD_ZONES_RAW[id] = Object.freeze(KEY_DIRS[CONTROLS[id].axes].concat(CONTROLS[id].buttons));
  });
  var KEYBOARD_ZONES = Object.freeze(KEYBOARD_ZONES_RAW);
  // Touches dessinées par la légende, dans l'ordre lu « ← ↑ → ↓ ou Z Q S D » ; le premier groupe, puis l'autre.
  var KEY_LEGEND_DIR = {
    dpad: [['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'], ['z', 'q', 's', 'd']],
    stick: [['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'], ['z', 'q', 's', 'd']],
    lr: [['ArrowLeft', 'ArrowRight'], ['q', 'd']]
  };
  var KEY_LEGEND_BTN = { a: [['a'], ['Space']], b: [['b'], ['Enter']], c: [['c'], null], d: [['d'], null] };
  var KEY_MASK = { a: 1, b: 2, c: 4, d: 8 };
  var KEY_AXIS = 100;

  function keyZones(controls) {
    return typeof controls === 'string' && Object.prototype.hasOwnProperty.call(KEYBOARD_ZONES, controls) ? KEYBOARD_ZONES[controls] : null;
  }

  /*
   * Zone d'une touche pour une disposition, ou null (touche hors table, zone que la disposition n'a pas, disposition
   * inconnue). La pause vaut pour toute disposition connue : c'est l'écran qui décide s'il la lit. Les gardes du §29.2
   * (Ctrl, Alt, Méta, saisie, composition, répétition) sont à l'appelant, qui voit l'événement entier.
   */
  function keyZone(controls, code, key) {
    var zones = keyZones(controls);
    if (zones === null) return null;
    var letter = typeof key === 'string' && key.length === 1 ? key.toLowerCase() : '';
    var byCode = typeof code === 'string' && code !== '';
    for (var i = 0; i < KEY_ORDER.length; i++) {
      var zone = KEY_ORDER[i];
      if (zone !== 'pause' && zones.indexOf(zone) < 0) continue;
      var row = KEYBOARD[zone];
      if ((byCode && row.codes.indexOf(code) >= 0) || (letter !== '' && row.keys.indexOf(letter) >= 0)) return zone;
    }
    return null;
  }

  /*
   * Entrée [x, y, masque] des zones tenues, held étant la liste des zones dans l'ordre des appuis (une zone peut y être
   * deux fois : flèche gauche et Q tenues ensemble). Pour deux directions opposées, la dernière appuyée gagne et la
   * relâcher rend l'autre ; deux voisines donnent la diagonale. x et y valent -100, 0 ou 100 : des directions franches,
   * jamais plus fines qu'un joystick, et readInput les ramène à la disposition comme celles d'une manette (lr sans y).
   * Une zone que la disposition n'a pas, ou la pause, ne compte pas.
   */
  function keyInput(controls, held) {
    var zones = keyZones(controls);
    if (zones === null || !Array.isArray(held)) return [0, 0, 0];
    var last = {};
    for (var i = 0; i < held.length && i < 64; i++) {
      var z = held[i];
      if (typeof z === 'string' && z !== 'pause' && zones.indexOf(z) >= 0) last[z] = i;
    }
    var at = function (z) { return Object.prototype.hasOwnProperty.call(last, z) ? last[z] : -1; };
    var axis = function (neg, pos) {
      var n = at(neg), p = at(pos);
      return n < 0 && p < 0 ? 0 : n > p ? -KEY_AXIS : KEY_AXIS;
    };
    var mask = 0;
    BUTTONS.forEach(function (b) { if (at(b) >= 0) mask |= KEY_MASK[b]; });
    return [axis('left', 'right'), axis('up', 'down'), mask];
  }

  /*
   * Légende du clavier pour une disposition : une ligne par clé de HOWTO.KEYS[controls], dans cet ordre, rien d'autre (la
   * pause est ajoutée par l'écran qui la lit). keys et alt sont deux groupes de touches séparés par « ou » à l'écran, une
   * touche étant un code (dessiné par KEYBOARD.CAPS, lu par KEYBOARD.NAMES) ou une lettre (dessinée en capitale, lue
   * « touche A »). text vient de howto.pad nettoyé par cleanHowto : le même libellé qu'au téléphone. pad est howto.pad,
   * ou la fiche entière (meta().howto) ; sans libellé, « Se déplacer » ou « Bouton A » à « Bouton D », jamais la lettre
   * seule : un joueur au clavier ne voit pas de bouton marqué A sous ses doigts.
   */
  function keyLegend(controls, pad) {
    if (keyZones(controls) === null) return [];
    var src = isObj(pad) && isObj(pad.pad) ? pad.pad : pad;
    var clean = cleanHowto({ pad: isObj(src) ? src : {} }, controls, '').pad;
    return HOWTO_KEYS[controls].map(function (zone) {
      var btn = BUTTONS.indexOf(zone) >= 0;
      var group = btn ? KEY_LEGEND_BTN[zone] : KEY_LEGEND_DIR[zone];
      var text = clean[zone] || (btn ? 'Bouton ' + zone.toUpperCase() : HOWTO.DEFAULT_DIR);
      return { zone: zone, keys: group[0].slice(), alt: group[1] === null ? null : group[1].slice(), text: text };
    });
  }

  /*
   * Fusion des entrées d'une place venues de plusieurs appareils (PROTOCOL §29.5) : sources est une liste de
   * { s: [x, y, masque], t }, t étant l'heure du dernier changement de direction de cette source. Masque : le OU des
   * sources (un bouton tenu des deux côtés reste un seul appui, un relâché d'un côté ne relâche pas l'autre). Direction :
   * en bloc, celle de la source non neutre au t le plus grand (à t égal, la dernière de la liste) ; toutes neutres, [0, 0].
   * Rien ne s'additionne : deux appareils ne vont ni plus vite ni plus souvent qu'une manette.
   */
  function keyMerge(sources) {
    var out = [0, 0, 0];
    var best = -Infinity;
    if (!Array.isArray(sources)) return out;
    for (var i = 0; i < sources.length && i < 8; i++) {
      var src = sources[i];
      var s = isObj(src) && Array.isArray(src.s) ? src.s : null;
      if (s === null) continue;
      var x = isNum(s[0]) ? clamp(Math.round(s[0]), -KEY_AXIS, KEY_AXIS) : 0;
      var y = isNum(s[1]) ? clamp(Math.round(s[1]), -KEY_AXIS, KEY_AXIS) : 0;
      out[2] |= (s[2] | 0) & 15;
      var t = isNum(src.t) ? src.t : 0;
      if ((x !== 0 || y !== 0) && t >= best) { best = t; out[0] = x; out[1] = y; }
    }
    return out;
  }
  /* ===== Clavier : fin du bloc ===== */

  /*
   * v1.7 (PROTOCOL 17.2) : meta(def, id) décrit le mode id résolu (le mode par défaut sans id) et ajoute variant
   * (id, ou null sans modes) et variants, la ligne de faits de chaque mode pour le salon et le catalogue.
   */
  function meta(def, id) {
    checkDef(def);
    var vid = variantIdOf(def, id);
    var out = describe(vid === null ? def : resolveVariant(def, vid));
    /*
     * v1.14 (J11, PROTOCOL 25) : la rapidité se publie comme une option déclarée, quel que soit le mode décrit, avec les
     * modes qui la prennent ; l'hôte et la manette la montrent sans la connaître. Un jeu qui dessine ses illustrations
     * reçoit aussi les clés de ses icônes, que renderArt dessine pour lui. Rien de tout cela sans pace.
     */
    var paced = paceModes(def);
    if (paced !== null) {
      out.options[PACE.KEY] = copyOptions({ x: paceOption(def, vid === null ? null : paced) }).x;
      if (Array.isArray(out.art)) out.art = out.art.concat(PACE.ART_KEYS);
    }
    out.variant = vid;
    out.variants = vid === null ? [] : Object.keys(def.variants).map(function (v) {
      var m = describe(resolveVariant(def, v));
      var line = {
        id: v, label: def.variants[v].label, mode: m.mode, turnSeconds: m.turnSeconds, turnOption: m.turnOption,
        format: m.format, goal: m.goal,
        stages: m.stages, rounds: m.rounds, players: m.players, duration: m.duration, controls: m.controls, howto: m.howto
      };
      // v1.8 : un mode peut avoir ses propres mises (bets dans VARIANT_FIELDS) ; absent sans mises, comme dans describe.
      if (m.bets !== undefined) line.bets = m.bets;
      // v1.10 (PROTOCOL 20.5) : préréglages du mode, absents s'il n'en déclare pas. NOTE 2026-12 (2.11.3) : null quand
      // le mode n'en a pas mais que le meta décrit ceux du mode par défaut ; l'hôte en faisait hériter le mode (Boom
      // Royal : le Puits montrait les préréglages du Plateau).
      if (m.presets !== undefined) line.presets = m.presets;
      else if (out.presets !== undefined) line.presets = null;
      // v1.10 (PROTOCOL 20.7) : tailles de camps du mode, absentes s'il n'en déclare pas.
      if (m.sides !== undefined) line.sides = m.sides;
      return line;
    });
    return out;
  }

  // Description d'une définition déjà contrôlée (sans modes, ou mode résolu).
  function describe(def) {
    var players = { min: def.players.min, max: def.players.max };
    if (def.players.teams !== undefined) players.teams = def.players.teams;
    // PROTOCOL 17.9 : écrit seulement s'il est déclaré, pour que le meta des jeux d'avant ne change pas d'un octet.
    if (def.players.fair !== undefined) players.fair = def.players.fair.slice();
    var mode = modeOf(def);
    var genres = genresOf(def).slice();
    var out = {
      title: def.title.trim(), tagline: def.tagline.trim(), players: players,
      controls: def.controls, duration: def.duration,
      options: copyOptions(def.options), hasBot: typeof def.bot === 'function',
      // PROTOCOL 10.1 : genre garde la première étiquette pour les lecteurs de la v1.2.
      genre: genres[0], genres: genres, tags: Array.isArray(def.tags) ? def.tags.slice() : [],
      mode: mode, turnSeconds: mode === 'realtime' ? null : def.turn.seconds,
      // Reprise 41 (PROTOCOL 17.6) : l'option range qui règle le chrono (turn.option), null sans elle ; l'hôte y lit
      // la vraie durée d'un tour, la valeur choisie au salon, que turnSeconds ne dit pas.
      turnOption: mode !== 'realtime' && turnOptionOf(def) !== null ? def.turn.option : null,
      phoneScreen: typeof def.phone === 'function',
      // PROTOCOL 11.1, bloc Formats : stages vaut null hors aventure.
      format: formatOf(def), goal: goalOf(def), stages: formatOf(def) === 'adventure' ? def.stages : null,
      // v1.7 (PROTOCOL 17.3, 17.5) : rounds vaut null hors match ; save dit si le jeu garde la progression du joueur.
      // v1.13 : plus rounds.option quand une option règle les manches à gagner (roundsMeta).
      rounds: formatOf(def) === 'match' ? roundsMeta(def) : null, save: def.save === true,
      // v1.7 (PROTOCOL 17.1) : valeur par défaut écrite, comme le style ; l'hôte n'a plus à la deviner dans le source.
      render: def.render === 'flat' ? 'flat' : 'pixel',
      // PROTOCOL 11.1, bloc Monde : null sans monde déclaré (une carte peut encore l'agrandir en cours de partie).
      world: worldOf(def), camera: cameraOf(def),
      // PROTOCOL 11.1, bloc Habillage : valeurs par défaut écrites, pour que le catalogue n'ait rien à deviner.
      style: def.style === undefined ? DEFAULT_STYLE : def.style, music: def.music === undefined ? 'aucune' : def.music,
      images: Array.isArray(def.images) ? def.images.slice() : [],
      // PROTOCOL 15, bloc Fiche : toujours écrite ; celle d'un jeu qui n'en déclare pas porte auto: true.
      howto: cleanHowto(def.howto, def.controls, def.tagline.trim())
    };
    // NOTE 2026-11 (v1.8) : écrits seulement s'ils sont déclarés, comme players.fair : le meta des jeux d'avant ne
    // change pas d'un octet. theme en #rrggbb (l'hôte et la manette n'ont pas la palette) ; sound en entier : l'écran
    // y lit les fichiers à charger, les phases de musique, les crédits, et les recettes qu'il joue lui-même au salon.
    if (def.theme !== undefined) out.theme = themeOf(def);
    if (def.sound !== undefined) out.sound = soundOf(def.sound);
    if (def.bets !== undefined) out.bets = betsOf(def.bets);
    // v1.9 : clés des illustrations, dans l'ordre déclaré ; les images sont dans index.json (make-shots), pas ici.
    if (isObj(def.art) && Array.isArray(def.art.keys)) out.art = def.art.keys.slice();
    // v1.15 (PROTOCOL §28.1) : écrit seulement s'il est déclaré, le meta des jeux d'avant ne bouge pas d'un octet.
    if (def.cast !== undefined) out.cast = castOf(def.cast);
    /*
     * v1.10 (PROTOCOL 20.3 à 20.5) : écrits seulement s'ils sont déclarés, le meta des jeux d'avant ne bouge pas. La
     * table fair ne règle que le salon : ni l'instantané ni l'empreinte ne la voient. Une valeur qui nomme une carte
     * prend son label quand l'option ne lui en donne pas, pour que la tuile dise « Damier » et non « damier ».
     */
    var fair = fairTable(def);
    if (fair !== null) out.options[fairKeyOf(def)].fair = fair;
    if (isObj(def.maps)) {
      Object.keys(out.options).forEach(function (key) {
        var c = out.options[key];
        if (c.type !== 'choice') return;
        c.choices.forEach(function (v) {
          if (!Object.prototype.hasOwnProperty.call(def.maps, v) || (c.labels && c.labels[v] !== undefined)) return;
          if (!c.labels) c.labels = {};
          c.labels[v] = def.maps[v].label;
        });
      });
    }
    if (def.presets !== undefined) out.presets = presetsOf(def);
    if (def.sides !== undefined) out.sides = { sizes: def.sides.sizes.slice() };
    // v1.10 (Y7, B17) : fiche des aides et durées médianes déclarées, absentes sinon : le meta des 44 jeux reste à l'octet.
    if (def.aids !== undefined) out.aids = aidsOf(def.aids);
    if (def.durations !== undefined) out.durations = JSON.parse(JSON.stringify(def.durations));
    return out;
  }

  /*
   * Son tel que le rend describe : fichiers par nom, fichier par phase, recettes { nom: couches }, crédits recopiés.
   * NOTE 2026-11 (v1.8) : recipes ne rendait que les noms ; l'écran, qui ne voit que meta, ne pouvait rien jouer d'un
   * jeu sans fichier (Boom Royal) : arrivée, compte à rebours et départ restaient muets. Les couches sont rendues dans
   * la forme qu'attend WebAudio().sound, recopiées : l'écran peut les passer telles quelles à son propre son.
   */
  function soundOf(snd) {
    var copy = function (o) {
      var r = {};
      if (isObj(o)) Object.keys(o).forEach(function (key) { r[key] = o[key]; });
      return r;
    };
    var recipes = {};
    if (isObj(snd.recipes)) {
      Object.keys(snd.recipes).forEach(function (name) {
        recipes[name] = snd.recipes[name].map(function (l) { return l.slice(); });
      });
    }
    var out = {
      files: copy(snd.files), music: copy(snd.music), recipes: recipes,
      credits: (Array.isArray(snd.credits) ? snd.credits : []).map(function (c) {
        return { file: c.file, title: c.title, author: c.author, source: c.source, license: c.license };
      })
    };
    // v1.9 : points de reprise par phase, écrits seulement s'ils sont déclarés (meta d'un son d'avant inchangé).
    if (isObj(snd.loops)) {
      out.loops = {};
      Object.keys(snd.loops).forEach(function (ph) { out.loops[ph] = snd.loops[ph].slice(); });
    }
    // v1.10 (H2) : priorités, de même écrites seulement si le jeu les déclare.
    if (isObj(snd.prio)) out.prio = copy(snd.prio);
    return out;
  }

  // Une valeur d'organisateur invalide retombe sur le défaut : le jeu ne voit jamais que des valeurs autorisées.
  function resolveOptions(def, given) {
    // v1.14 : la rapidité entre dans a.opt pour le mode qui la prend ; sans pace, a.opt garde ses octets d'avant.
    var defs = copyOptions(optionsOf(def));
    var src = isObj(given) ? given : {};
    var out = {};
    Object.keys(defs).forEach(function (key) {
      var o = defs[key];
      var v = src[key];
      var val = o.default;
      if (o.type === 'range' && isNum(v)) val = clamp(Math.round(v), o.min, o.max);
      else if (o.type === 'text' && typeof v === 'string') val = v.slice(0, o.max);
      else if (o.type === 'color' && isPaletteName(v)) val = v;
      else if (o.type === 'toggle' && typeof v === 'boolean') val = v;
      else if (o.type === 'choice' && o.choices.indexOf(v) >= 0) val = v;
      else if (o.type === 'set') {
        // v1.10 : masque du fil, ou liste (validateur, préréglages) ; hors bornes, le défaut. Gelée : a.opt l'est aussi.
        var l = isInt(v) ? setList(o, v) : Array.isArray(v) ? setListOf(o, v) : null;
        val = Object.freeze(l === null ? o.default : l);
      }
      out[key] = val;
    });
    return Object.freeze(out);
  }

  function neutralInput() {
    return { x: 0, y: 0, a: false, b: false, c: false, d: false, share: { a: 0, b: 0, c: 0, d: 0 } };
  }

  /*
   * Ramène une entrée brute à ce que la disposition autorise (C2) : axes absents
   * à 0, boutons absents à false. Accepte aussi le format du relais [x, y, masque]
   * en centièmes, pour que l'hôte puisse relayer le message tel quel.
   */
  function readInput(ctl, raw, crowd) {
    var out = neutralInput();
    if (Array.isArray(raw)) {
      var m = raw[2] | 0;
      raw = { x: raw[0] / 100, y: raw[1] / 100, a: !!(m & 1), b: !!(m & 2), c: !!(m & 4), d: !!(m & 8) };
    }
    if (!isObj(raw)) return out;
    var x = isNum(raw.x) ? clamp(raw.x, -1, 1) : 0;
    var y = isNum(raw.y) ? clamp(raw.y, -1, 1) : 0;
    if (ctl.axes === 'lr') y = 0;
    if (ctl.axes === 'stick' || (crowd && ctl.axes !== 'none')) {
      // Un coin de joystick donnerait 1,41 : la diagonale ne doit pas aller plus vite.
      var n = Math.sqrt(x * x + y * y);
      if (n > 1) { x /= n; y /= n; }
      out.x = x;
      out.y = y;
    } else if (ctl.axes !== 'none') {
      out.x = x > 0.5 ? 1 : x < -0.5 ? -1 : 0;
      out.y = y > 0.5 ? 1 : y < -0.5 ? -1 : 0;
    }
    ctl.buttons.forEach(function (b) {
      var v = raw[b];
      // En mode foule le relais envoie la part de l'équipe qui appuie (0 à 1), pas un booléen.
      var share = isNum(v) ? clamp(v, 0, 1) : v === true ? 1 : 0;
      out.share[b] = share;
      out[b] = share > 0.5;
    });
    return out;
  }

  /*
   * Surface nulle : aucun pixel, mais elle compte les tracés et en tire une
   * empreinte. Deux images identiques ont la même empreinte, ce qui permet au
   * validateur de vérifier A8 sans navigateur.
   */
  function NullSurface() {
    // nothing : marque lue par FlatAdapter, qui met alors devant elle une plume comptable au lieu d'aplatir.
    var s = { count: 0, hash: 0, nothing: true };
    function mix(n) {
      s.hash = Math.imul(s.hash ^ (n | 0), 16777619) >>> 0;
    }
    function mixArg(v) {
      if (typeof v === 'number') mix(Math.round(v * 16));
      else if (typeof v === 'string') { for (var i = 0; i < v.length; i++) mix(v.charCodeAt(i)); }
      else if (Array.isArray(v)) v.forEach(mixArg);
      else mix(v ? 1 : 0);
    }
    ['rect', 'frame', 'circle', 'ring', 'line', 'poly', 'clear', 'alpha', 'glow', 'offset'].forEach(function (name, code) {
      s[name] = function () {
        if (code < 7) s.count++;
        mix(code + 1);
        for (var i = 0; i < arguments.length; i++) mixArg(arguments[i]);
      };
    });
    s.begin = function () { s.count = 0; s.hash = 2166136261; };
    s.end = function () {};
    return s;
  }

  /*
   * Surface canvas : 320x180 pixels réels, agrandis par CSS. Toutes les formes
   * sont tramées à la main en rectangles d'un pixel, parce que arc() et fill()
   * du canvas lissent les bords et que le lissage agrandi 4 ou 6 fois donne
   * une image baveuse au lieu du pixel net attendu.
   * Taille facultative : l'écran privé du téléphone (SPEC 13) se peint sur CanvasSurface(canvas, PHONE.W, PHONE.H).
   */
  function CanvasSurface(canvas, width, height) {
    var ctx = canvas.getContext('2d', { alpha: false });
    var SW = isInt(width) && width > 0 ? width : W;
    var SH = isInt(height) && height > 0 ? height : H;
    canvas.width = SW;
    canvas.height = SH;
    canvas.style.imageRendering = 'pixelated';
    canvas.style.display = 'block';
    var glowOn = false;
    // En pixels logiques : agrandi 4 à 6 fois à l'écran, un halo plus large noierait les formes voisines.
    var GLOW_BLUR = 5;

    function fit() {
      var box = canvas.parentElement;
      var aw = box ? box.clientWidth : root.innerWidth;
      var ah = box ? box.clientHeight : root.innerHeight;
      if (!aw || !ah) return;
      var k = Math.min(aw / SW, ah / SH);
      /*
       * Facteur entier compté en pixels physiques : un facteur 3,7 donnerait des
       * pixels de largeurs inégales, et sous Windows à 125 ou 150 % un facteur
       * entier en pixels CSS ne tombe pas non plus sur la grille de l'écran.
       */
      var dpr = root.devicePixelRatio || 1;
      var whole = Math.floor(k * dpr);
      if (whole >= 1) k = whole / dpr;
      var w = SW * k;
      var h = SH * k;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      canvas.style.marginLeft = Math.max(0, Math.floor((aw - w) / 2 * dpr) / dpr) + 'px';
      canvas.style.marginTop = Math.max(0, Math.floor((ah - h) / 2 * dpr) / dpr) + 'px';
    }
    if (root.addEventListener) root.addEventListener('resize', fit);
    fit();

    function paint(css) {
      ctx.fillStyle = css;
      if (glowOn) {
        ctx.shadowColor = css;
        ctx.strokeStyle = css;
      }
    }
    function put(x, y, w) {
      ctx.fillRect(x, y, w, 1);
    }
    /*
     * NOTE 2026-11 : le tramage passe par fillRect, segment par segment, et non
     * par un chemin de rect() suivi d'un seul fill(). Mesuré dans Edge/Chromium :
     * fill() sur des rectangles d'un pixel perd des rangées entières (le haut d'un
     * anneau de rayon 2 disparaît). Le halo, lui, vient d'une seule forme native
     * dessinée dessous : floue de toute façon, et une ombre par segment coûterait
     * des centaines de flous par image.
     */
    function spans(css, native, build) {
      paint(css);
      if (glowOn) {
        native();
        ctx.shadowBlur = 0;
      }
      build(put);
      if (glowOn) ctx.shadowBlur = GLOW_BLUR;
    }

    var s = {
      canvas: canvas,
      fit: fit,
      // Reprise 42 : même contrat que FlatCanvasSurface.destroy, pour qu'un appelant de surfaceFor n'ait rien à trier.
      destroy: function () {
        if (root.removeEventListener) root.removeEventListener('resize', fit);
      },
      begin: function () {
        glowOn = false;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
      },
      end: function () {},
      offset: function (dx, dy) {
        ctx.setTransform(1, 0, 0, 1, Math.round(dx), Math.round(dy));
      },
      alpha: function (v) { ctx.globalAlpha = v; },
      glow: function (on) {
        glowOn = !!on;
        ctx.shadowBlur = glowOn ? GLOW_BLUR : 0;
      },
      // Ignore le tremblement et l'opacité : sinon les bords découverts garderaient l'image précédente.
      clear: function (css) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, SW, SH);
        ctx.restore();
      },
      rect: function (x, y, w, h, css) {
        paint(css);
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      },
      frame: function (x, y, w, h, css) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        if (w < 1 || h < 1) return;
        spans(css, function () { ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }, function () {
          ctx.fillRect(x, y, w, 1);
          if (h > 1) ctx.fillRect(x, y + h - 1, w, 1);
          if (h > 2) {
            ctx.fillRect(x, y + 1, 1, h - 2);
            if (w > 1) ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
          }
        });
      },
      circle: function (x, y, r, css) {
        x = Math.round(x); y = Math.round(y); r = Math.round(r);
        if (r < 0) return;
        spans(css, function () {
          ctx.beginPath();
          ctx.arc(x + 0.5, y + 0.5, r + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }, function (to) { rasterDisc(x, y, r, to); });
      },
      ring: function (x, y, r, css) {
        x = Math.round(x); y = Math.round(y); r = Math.round(r);
        if (r < 0) return;
        spans(css, function () {
          ctx.beginPath();
          ctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2);
          ctx.stroke();
        }, function (to) { rasterRing(x, y, r, to); });
      },
      line: function (x1, y1, x2, y2, css) {
        x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2);
        spans(css, function () {
          ctx.beginPath();
          ctx.moveTo(x1 + 0.5, y1 + 0.5);
          ctx.lineTo(x2 + 0.5, y2 + 0.5);
          ctx.stroke();
        }, function (to) { rasterLine(x1, y1, x2, y2, to); });
      },
      poly: function (points, css) {
        spans(css, function () {
          ctx.beginPath();
          ctx.moveTo(points[0][0], points[0][1]);
          for (var i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
          ctx.closePath();
          ctx.fill();
        }, function (to) { rasterPoly(points, to); });
      },
      /*
       * Bloc Habillage (PROTOCOL 11.1) : asset.data est l'image que le bac à sable a décodée (ImageBitmap ou
       * canvas). Pixel net, sans halo ; une source illisible ne dessine rien plutôt que d'arrêter l'image.
       */
      image: function (asset, x, y, w, h, flipX) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        if (w < 1 || h < 1) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowBlur = 0;
        try {
          if (flipX) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(asset.data, 0, 0, w, h); }
          else ctx.drawImage(asset.data, x, y, w, h);
        } catch (e) { /* image non décodée : rien à peindre */ }
        ctx.restore();
      }
    };
    return s;
  }

  // Marge hors écran encore tramée : couvre le décalage maximal du tremblement.
  var RASTER_PAD = 16;
  var RASTER_MAX_R = 400;

  function rasterDisc(cx, cy, r, put) {
    r = Math.min(r, RASTER_MAX_R);
    // (r + 0,5)² arrondit le disque : avec r² seul, les petits rayons sortent en losange.
    var rr = (r + 0.5) * (r + 0.5);
    for (var dy = -r; dy <= r; dy++) {
      var y = cy + dy;
      if (y < -RASTER_PAD || y > H + RASTER_PAD) continue;
      var half = Math.floor(Math.sqrt(rr - dy * dy));
      put(cx - half, y, half * 2 + 1);
    }
  }

  function rasterRing(cx, cy, r, put) {
    r = Math.min(r, RASTER_MAX_R);
    var x = r;
    var y = 0;
    var err = 1 - r;
    while (x >= y) {
      // Les huit symétries se recouvrent sur les axes et les diagonales : un pixel posé deux fois serait deux fois plus opaque sous g.alpha.
      put(cx + x, cy + y, 1);
      if (x !== 0) put(cx - x, cy + y, 1);
      if (y !== 0) {
        put(cx + x, cy - y, 1);
        if (x !== 0) put(cx - x, cy - y, 1);
      }
      if (x !== y) {
        put(cx + y, cy + x, 1);
        if (y !== 0) put(cx - y, cy + x, 1);
        if (x !== 0) {
          put(cx + y, cy - x, 1);
          if (y !== 0) put(cx - y, cy - x, 1);
        }
      }
      y++;
      if (err < 0) err += 2 * y + 1;
      else { x--; err += 2 * (y - x) + 1; }
    }
  }

  function rasterLine(x1, y1, x2, y2, put) {
    var dx = Math.abs(x2 - x1);
    var dy = Math.abs(y2 - y1);
    var sx = x1 < x2 ? 1 : -1;
    var sy = y1 < y2 ? 1 : -1;
    var err = dx - dy;
    // 1024 pas : plus que la diagonale de l'écran, et une coordonnée aberrante ne fige pas l'image.
    for (var i = 0; i < 1024; i++) {
      put(x1, y1, 1);
      if (x1 === x2 && y1 === y2) break;
      var e2 = err * 2;
      if (e2 > -dy) { err -= dy; x1 += sx; }
      if (e2 < dx) { err += dx; y1 += sy; }
    }
  }

  function rasterPoly(points, put) {
    var n = points.length;
    if (n < 3) return;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < n; i++) {
      minY = Math.min(minY, points[i][1]);
      maxY = Math.max(maxY, points[i][1]);
    }
    var y0 = Math.max(-RASTER_PAD, Math.floor(minY));
    var y1 = Math.min(H + RASTER_PAD, Math.ceil(maxY));
    for (var y = y0; y < y1; y++) {
      // Échantillonnage au centre du pixel : règle pair-impair classique, sans double compte aux sommets.
      var yc = y + 0.5;
      var xs = [];
      for (var j = 0; j < n; j++) {
        var a = points[j];
        var b = points[(j + 1) % n];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) {
          xs.push(a[0] + (yc - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
      xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.round(xs[k]);
        var xb = Math.round(xs[k + 1]);
        if (xb > xa) put(xa, y, xb - xa);
      }
    }
  }

  /* ===== Bloc Rendu plat (v1.7, PROTOCOL §17.1) : début du bloc =====
   * Un jeu qui déclare render: 'flat' dessine des formes lissées à la résolution réelle de l'écran : le noyau
   * aplatit chaque primitive en polygones (transformations, caméra et tremblement compris), puis la surface les
   * remplit par surface.fill(paths, css). Rien de ce bloc ne sert à un jeu pixel, dont le rendu reste à l'octet.
   *
   * Police vectorielle FLAT_FONT : chaque caractère de TEXT_CHARS est une liste de traits sur une grille de 4 × 6,
   * tracés en trait rond d'épaisseur 1,15 × size. Codage : un mot par trait, deux chiffres hexadécimaux par point
   * en demi-unités (x de 0 à 8, y de 0 à 12, 13 pour la queue de la virgule) ; « ~ » marque le point de contrôle
   * d'une courbe du second degré vers le point suivant ; un trait d'un seul point est un point rond.
   * NOTE 2026-11 : arcs tendus plutôt qu'angles (style géométrique arrondi, lisible de loin), A, V, W et M gardent
   * leurs pointes, que les bouts ronds adoucissent. Les traits tiennent dans la boîte de la police pixel (grille
   * décalée d'une demi-unité, 7 × size de haut, 6 × size d'avance) : textWidth et G2 ne changent pas.
   */
  var FLAT_FONT_SRC = {
    A: '0c408c 2868', B: '0c0040~7073~764656~8689~8c5c0c 0646', C: '82~8040~000408~0c4c~8c8a',
    D: '0030~808587~8c3c0c00', E: '80000c8c 0666', F: '80000c 0666', G: '82~8040~000408~0c4c~8c888646',
    H: '000c 808c 0686', I: '2060 404c 2c6c', J: '2080 6068~6c3c~0c09', K: '000c 8016 358c', L: '000c8c',
    M: '0c0047808c', N: '0c008c80', O: '04~0040~808488~8c4c~0c0804', P: '0c0050~8083~865606',
    Q: '04~0040~808488~8c4c~0c0804 598c', R: '0c0050~8083~865606 468c', S: '82~8040~0003~0646~8689~8c4c~0c0a',
    T: '0080 404c', U: '0008~0c4c~8c8880', V: '004c80', W: '002c456c80', X: '008c 800c', Y: '004680 464c',
    Z: '00800c8c',
    '0': '05~0040~808587~8c4c~0c0705 2963', '1': '22404c 1c7c', '2': '03~0040~8083~86480c8c',
    '3': '02~0040~8083~8646~8689~8c4c~0c0a', '4': '6c600888', '5': '80100545~8589~8c4c~0c0a',
    '6': '70~000609~0c4c~8c89~8646~0609', '7': '00803c', '8': '46~1613~1040~7073~7646 46~0609~0c4c~8c89~8646',
    '9': '1c~8c8683~8040~0003~0646~8683',
    ' ': '', '.': '4c', ',': '4b2d', '!': '4048 4c', '?': '03~0040~8083~864748 4c', ':': '43 4a',
    '+': '1676 4349', '-': '1676', '/': '1c70', "'": '4043',
    '%': '0c80 11 7b', '=': '1474 1878'
  };
  // Pas par courbe : à la taille 8, un quart d'arc de deux unités fait 16 pixels, soit moins de 3 pixels par pas.
  var FLAT_CURVE_STEPS = 6;
  var FLAT_STROKE = 1.15;

  // Un trait devient un tableau plat [x0, y0, x1, y1, …] en unités de la grille, courbes déjà découpées.
  function flatGlyph(src) {
    return Object.freeze(src.split(' ').filter(Boolean).map(function (word) {
      var pts = [];
      var ctrl = null;
      for (var i = 0; i < word.length; i += 2) {
        var isCtrl = word.charAt(i) === '~';
        if (isCtrl) i++;
        var x = parseInt(word.charAt(i), 16) / 2;
        var y = parseInt(word.charAt(i + 1), 16) / 2;
        if (isCtrl) { ctrl = [x, y]; continue; }
        if (ctrl !== null && pts.length >= 2) {
          var x0 = pts[pts.length - 2];
          var y0 = pts[pts.length - 1];
          for (var k = 1; k < FLAT_CURVE_STEPS; k++) {
            var t = k / FLAT_CURVE_STEPS;
            var u = 1 - t;
            pts.push(u * u * x0 + 2 * u * t * ctrl[0] + t * t * x, u * u * y0 + 2 * u * t * ctrl[1] + t * t * y);
          }
        }
        ctrl = null;
        pts.push(x, y);
      }
      return Object.freeze(pts);
    }));
  }
  var FLAT_FONT = {};
  Object.keys(FLAT_FONT_SRC).forEach(function (ch) { FLAT_FONT[ch] = flatGlyph(FLAT_FONT_SRC[ch]); });
  Object.freeze(FLAT_FONT);

  var FLAT_DEPTH = 16;
  // Pas d'une courbe de rayon r (pixels logiques) vue à l'échelle k, sur une surface de detail pixels réels par pixel logique.
  function flatSteps(r, k, detail) {
    return clamp(Math.ceil(Math.abs(r) * k * detail * 0.9), 8, 64);
  }
  /*
   * Orientation : à l'écran (y vers le bas), tout polygone plein tourne dans le sens des aiguilles d'une montre
   * (angles croissants, aire de Gauss positive) et tout trou dans l'autre sens. Les morceaux d'une même forme qui se
   * recouvrent s'additionnent donc sous la règle nonzero au lieu de s'annuler, et rien n'y est peint deux fois.
   */
  function flatArcPts(out, cx, cy, rx, ry, a0, a1, n) {
    for (var i = 0; i <= n; i++) {
      var t = a0 + (a1 - a0) * i / n;
      out.push(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
    }
    return out;
  }
  function flatDisc(cx, cy, r, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var t = Math.PI * 2 * i / n;
      out.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
    }
    return out;
  }
  function flatReverse(p) {
    var out = [];
    for (var i = p.length - 2; i >= 0; i -= 2) out.push(p[i], p[i + 1]);
    return out;
  }
  // Rectangle à coins arrondis de rayon r (0 : rectangle simple) ; n pas pour un cercle entier, un quart par coin.
  function flatRoundRect(x, y, w, h, r, n) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(Math.max(0, r), w / 2, h / 2);
    if (!(r > 0)) return [x, y, x + w, y, x + w, y + h, x, y + h];
    var q = Math.max(2, Math.ceil(n / 4));
    var out = [];
    var H = Math.PI / 2;
    flatArcPts(out, x + w - r, y + r, r, r, -H, 0, q);
    flatArcPts(out, x + w - r, y + h - r, r, r, 0, H, q);
    flatArcPts(out, x + r, y + h - r, r, r, H, 2 * H, q);
    flatArcPts(out, x + r, y + r, r, r, 2 * H, 3 * H, q);
    return out;
  }
  /*
   * Trait épais à bouts ronds : un quadrilatère par segment, plus un disque à chaque sommet (jointures et bouts).
   * pts est un tableau plat ; un seul point, ou des points confondus, donnent un point rond.
   */
  function flatStroke(out, pts, hw, closed, n) {
    var count = pts.length >> 1;
    if (count === 0 || !(hw > 0)) return out;
    var last = closed && count > 2 ? count : count - 1;
    for (var i = 0; i < last; i++) {
      var j = (i + 1) % count;
      var x1 = pts[2 * i], y1 = pts[2 * i + 1], x2 = pts[2 * j], y2 = pts[2 * j + 1];
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (!(len > 1e-9)) continue;
      var nx = -dy / len * hw, ny = dx / len * hw;
      out.push([x1 - nx, y1 - ny, x2 - nx, y2 - ny, x2 + nx, y2 + ny, x1 + nx, y1 + ny]);
    }
    for (var k = 0; k < count; k++) out.push(flatDisc(pts[2 * k], pts[2 * k + 1], hw, n));
    return out;
  }

  /*
   * Tracés natifs d'un canvas 2D (FlatCanvasSurface), en coordonnées locales sous la matrice que la surface a posée :
   * mêmes formes que les polygones de FlatPen (mêmes coins, mêmes bouts ronds, mêmes cas dégénérés), courbes exactes.
   * Une forme reste un seul fill ou un seul stroke : une superposition ne double toujours pas l'opacité.
   * NOTE 2026-11 (reprise 23) : 3 000 primitives aplaties coûtaient 424 ms dans Chromium (et 339 ms de vidage).
   */
  var FLAT_TAU = Math.PI * 2;
  /*
   * Traits d'une chaîne ajoutés au tracé c (contexte 2D ou Path2D), pour un seul stroke à bouts ronds ; un trait d'un
   * seul point devient un segment infime, que les bouts ronds font point rond.
   */
  function flatTextPath(c, str, x, y, size) {
    for (var i = 0; i < str.length; i++) {
      var glyph = FLAT_FONT[str.charAt(i)];
      if (!glyph) continue;
      var gx = x + (i * CHAR_W + 0.5) * size;
      var gy = y + 0.5 * size;
      for (var s = 0; s < glyph.length; s++) {
        var src = glyph[s];
        c.moveTo(gx + src[0] * size, gy + src[1] * size);
        if (src.length === 2) c.lineTo(gx + src[0] * size + 1e-3 * size, gy + src[1] * size);
        for (var j = 2; j < src.length; j += 2) c.lineTo(gx + src[j] * size, gy + src[j + 1] * size);
      }
    }
  }
  /*
   * Formes natives sur une surface qui trace elle-même (s : FlatCanvasSurface, c : son contexte, matrice et couleur
   * déjà posées par s.native2d). NOTE 2026-11 (reprise 23) : chaque forme prend le tracé que Skia sait remplir vite
   * sur la carte graphique (rectangle, roundRect, cercle plein ou tracé, polygone convexe) ; un chemin quelconque,
   * deux contours en evenodd ou un trait à jointures rondes y coûtaient jusqu'à 30 fois plus.
   */
  function flatNativeRound(c, x, y, w, h, r) {
    if (!(r > 0)) { c.rect(x, y, w, h); return; }
    if (typeof c.roundRect === 'function') { c.roundRect(x, y, w, h, r); return; }
    var q = Math.PI / 2;
    c.moveTo(x + w - r, y);
    c.arc(x + w - r, y + r, r, -q, 0);
    c.arc(x + w - r, y + h - r, r, 0, q);
    c.arc(x + r, y + h - r, r, q, 2 * q);
    c.arc(x + r, y + r, r, 2 * q, 3 * q);
    c.closePath();
  }
  function flatNativeRect(s, c, x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(Math.max(0, r), w / 2, h / 2);
    if (!(r > 0)) { s.rectNow(x, y, w, h); return; }
    c.beginPath();
    flatNativeRound(c, x, y, w, h, r);
    s.fillNow();
  }
  // Cadre posé dedans : trait de largeur t sur le contour décalé de t / 2 (angles vifs, ou rayon r - t / 2 >= 0).
  function flatNativeFrame(s, c, x, y, w, h, width, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    var t = Math.min(width, w / 2, h / 2);
    r = Math.min(Math.max(0, r), w / 2, h / 2);
    if (!(w - 2 * t > 0 && h - 2 * t > 0)) { flatNativeRect(s, c, x, y, w, h, r); return; }
    if (!(t > 0)) return;
    c.beginPath();
    if (!(r > 0) && s.opaque()) {
      // Opaque, à angles vifs : quatre bandes qui ne se recouvrent pas, que la carte graphique remplit comme des rectangles.
      s.rectNow(x, y, w, t);
      s.rectNow(x, y + h - t, w, t);
      s.rectNow(x, y + t, t, h - 2 * t);
      s.rectNow(x + w - t, y + t, t, h - 2 * t);
      return;
    }
    if (!(r > 0)) { c.rect(x + t / 2, y + t / 2, w - t, h - t); s.strokeNow(t, null, 'miter'); return; }
    if (r >= t / 2) { flatNativeRound(c, x + t / 2, y + t / 2, w - t, h - t, r - t / 2); s.strokeNow(t, null, null); return; }
    flatNativeRound(c, x, y, w, h, r);
    flatNativeRound(c, x + t, y + t, w - 2 * t, h - 2 * t, 0);
    s.fillNow('evenodd');
  }
  function flatNativeDisc(s, c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, FLAT_TAU);
    s.fillNow();
  }
  // Anneau : cercle tracé de largeur ro - ri ; plein quand le trou disparaît.
  function flatNativeRing(s, c, x, y, ro, ri) {
    if (!(ri > 0)) { flatNativeDisc(s, c, x, y, ro); return; }
    c.beginPath();
    c.arc(x, y, (ro + ri) / 2, 0, FLAT_TAU);
    s.strokeNow(ro - ri, null, null);
  }
  /*
   * Ligne brisée [x0, y0, …] en trait rond de largeur width ; tous points confondus : un point rond, comme flatStroke.
   */
  function flatNativeStroke(s, c, pts, width, closed) {
    var count = pts.length >> 1;
    if (count === 0 || !(width > 0)) return;
    var len = 0;
    for (var i = 1; i < count && len <= 1e-9; i++) len = Math.abs(pts[2 * i] - pts[0]) + Math.abs(pts[2 * i + 1] - pts[1]);
    if (!(len > 1e-9)) { flatNativeDisc(s, c, pts[0], pts[1], width / 2); return; }
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (var j = 1; j < count; j++) c.lineTo(pts[2 * j], pts[2 * j + 1]);
    if (closed && count > 2) c.closePath();
    s.strokeNow(width, null, null);
  }
  // Arc de cercle en trait rond ; un rayon négatif se lit comme flatArcPts (points à l'opposé du centre).
  function flatNativeArc(s, c, x, y, r, from, to, width) {
    if (!(width > 0)) return;
    if (r === 0 || from === to) { flatNativeDisc(s, c, x + Math.cos(from) * r, y + Math.sin(from) * r, width / 2); return; }
    var shift = r < 0 ? Math.PI : 0;
    c.beginPath();
    c.arc(x, y, Math.abs(r), from + shift, to + shift, to < from);
    s.strokeNow(width, null, null);
  }

  /*
   * Plume plate : pile de transformations (FLAT_DEPTH niveaux) et découpage de chaque forme en polygones, en pixels
   * logiques déjà transformés. sink : { fill(paths, css), image(asset, m, w, h), detail } ; pen.ox et pen.oy
   * (caméra, tremblement) s'ajoutent en dernier. Couleurs déjà résolues, nombres déjà vérifiés : la plume ne juge
   * rien, le g plat et paintPhone le font avant elle. Une forme donne un seul fill, d'où aucun doublement d'opacité.
   */
  function FlatPen(sink, who) {
    var m = [1, 0, 0, 1, 0, 0];
    var stack = [];
    // v1.10 (Y1, Y2) : who dit à la surface qui écrit, 'game' (g du jeu) ou 'sdk' (bandeau, cartes, popups, g.tag).
    var pen = { ox: 0, oy: 0, who: who === 'sdk' ? 'sdk' : 'game' };
    /*
     * v1.10 (Y1, Y2, PROTOCOL §21.3) : une surface qui relève les textes (flat-surface.js du validateur) reçoit la boîte
     * de chacun en px logiques d'écran (coins passés par la matrice et le décalage) et sa hauteur à l'écran.
     */
    function noteText(str, x, y, size) {
      var w = textWidth(str, size);
      var hh = CHAR_H * size;
      var xs = [], ys = [];
      [[x, y], [x + w, y], [x, y + hh], [x + w, y + hh]].forEach(function (c) {
        xs.push(m[0] * c[0] + m[2] * c[1] + m[4] + pen.ox);
        ys.push(m[1] * c[0] + m[3] * c[1] + m[5] + pen.oy);
      });
      sink.textBox(str, Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys),
        hh * Math.sqrt(m[2] * m[2] + m[3] * m[3]), pen.who);
    }
    // Surface qui trace elle-même (FlatCanvasSurface) : les formes y partent en natif sous la matrice de la plume.
    var nat = typeof sink.native2d === 'function';
    function ctx2d(css) { return sink.native2d(css, m[0], m[1], m[2], m[3], m[4] + pen.ox, m[5] + pen.oy); }
    function steps(r) {
      var det = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
      return flatSteps(r, det, isNum(sink.detail) && sink.detail > 0 ? sink.detail : 4);
    }
    function emit(paths, css) {
      var out = [];
      for (var i = 0; i < paths.length; i++) {
        var p = paths[i];
        if (p.length < 6) continue;
        for (var j = 0; j < p.length; j += 2) {
          var x = p[j];
          var y = p[j + 1];
          p[j] = m[0] * x + m[2] * y + m[4] + pen.ox;
          p[j + 1] = m[1] * x + m[3] * y + m[5] + pen.oy;
        }
        out.push(p);
      }
      if (out.length > 0) sink.fill(out, css);
    }
    pen.reset = function () { m = [1, 0, 0, 1, 0, 0]; stack = []; };
    pen.depth = function () { return stack.length; };
    pen.push = function () {
      if (stack.length >= FLAT_DEPTH) return false;
      stack.push(m.slice());
      return true;
    };
    pen.pop = function () {
      if (stack.length === 0) return false;
      m = stack.pop();
      return true;
    };
    pen.translate = function (x, y) { m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; };
    pen.rotate = function (t) {
      var c = Math.cos(t);
      var s = Math.sin(t);
      var a = m[0];
      var b = m[1];
      m[0] = a * c + m[2] * s; m[1] = b * c + m[3] * s;
      m[2] = m[2] * c - a * s; m[3] = m[3] * c - b * s;
    };
    pen.scale = function (sx, sy) { m[0] *= sx; m[1] *= sx; m[2] *= sy; m[3] *= sy; };
    pen.rect = function (x, y, w, h, css, r) {
      if (nat) flatNativeRect(sink, ctx2d(css), x, y, w, h, r);
      else emit([flatRoundRect(x, y, w, h, r, steps(r))], css);
    };
    // Contour posé à l'intérieur de la boîte, comme g.frame en pixels ; trop épais, il devient un rectangle plein.
    pen.frame = function (x, y, w, h, css, width, r) {
      if (nat) { flatNativeFrame(sink, ctx2d(css), x, y, w, h, width, r); return; }
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      var t = Math.min(width, w / 2, h / 2);
      var paths = [flatRoundRect(x, y, w, h, r, steps(r))];
      if (w - 2 * t > 0 && h - 2 * t > 0) {
        paths.push(flatReverse(flatRoundRect(x + t, y + t, w - 2 * t, h - 2 * t, Math.max(0, r - t), steps(r))));
      }
      emit(paths, css);
    };
    pen.circle = function (x, y, r, css) {
      if (!(r > 0)) return;
      if (nat) flatNativeDisc(sink, ctx2d(css), x, y, r);
      else emit([flatDisc(x, y, r, steps(r))], css);
    };
    // Anneau centré sur le rayon r, d'épaisseur width.
    pen.ring = function (x, y, r, css, width) {
      var ro = r + width / 2;
      var ri = r - width / 2;
      if (!(ro > 0)) return;
      if (nat) { flatNativeRing(sink, ctx2d(css), x, y, ro, ri); return; }
      var n = steps(ro);
      emit(ri > 0 ? [flatDisc(x, y, ro, n), flatReverse(flatDisc(x, y, ri, n))] : [flatDisc(x, y, ro, n)], css);
    };
    pen.ellipse = function (x, y, rx, ry, css) {
      rx = Math.abs(rx); ry = Math.abs(ry);
      if (!(rx > 0 && ry > 0)) return;
      if (nat) {
        // Cercle unité sous la matrice étirée : la carte graphique le remplit comme un ovale, pas comme un chemin.
        var c = sink.native2d(css, m[0] * rx, m[1] * rx, m[2] * ry, m[3] * ry,
          m[0] * x + m[2] * y + m[4] + pen.ox, m[1] * x + m[3] * y + m[5] + pen.oy);
        flatNativeDisc(sink, c, 0, 0, 1);
        return;
      }
      var n = steps(Math.max(rx, ry));
      emit([flatArcPts([], x, y, rx, ry, 0, Math.PI * 2 * (n - 1) / n, n - 1)], css);
    };
    pen.line = function (x1, y1, x2, y2, css, width) {
      if (!nat) { emit(flatStroke([], [x1, y1, x2, y2], width / 2, false, steps(width / 2)), css); return; }
      if (!(width > 0)) return;
      var c = ctx2d(css);
      if (x1 === x2 && y1 === y2) { flatNativeDisc(sink, c, x1, y1, width / 2); return; }
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      sink.strokeNow(width, null, null);
    };
    // pts : tableau plat [x0, y0, x1, y1, …].
    pen.path = function (pts, css, width, closed) {
      if (nat) flatNativeStroke(sink, ctx2d(css), pts, width, closed);
      else emit(flatStroke([], pts, width / 2, closed, steps(width / 2)), css);
    };
    pen.poly = function (pts, css) {
      if (!nat) { emit([pts.slice()], css); return; }
      if (pts.length < 6) return;
      var c = ctx2d(css);
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.closePath();
      sink.fillNow();
    };
    pen.arc = function (x, y, r, from, to, css, width) {
      if (Math.abs(to - from) >= Math.PI * 2) { pen.ring(x, y, r, css, width); return; }
      if (nat) { flatNativeArc(sink, ctx2d(css), x, y, r, from, to, width); return; }
      var n = Math.max(2, Math.ceil(steps(r) * Math.abs(to - from) / (Math.PI * 2)));
      emit(flatStroke([], flatArcPts([], x, y, r, r, from, to, n), width / 2, false, steps(width / 2)), css);
    };
    pen.pie = function (x, y, r, from, to, css) {
      if (Math.abs(to - from) >= Math.PI * 2) { pen.circle(x, y, r, css); return; }
      if (to < from) { var t = to; to = from; from = t; }
      if (!(r > 0) || to === from) return;
      if (nat) {
        var c = ctx2d(css);
        c.beginPath();
        c.moveTo(x, y);
        c.arc(x, y, r, from, to, false);
        c.closePath();
        sink.fillNow();
        return;
      }
      var n = Math.max(2, Math.ceil(steps(r) * (to - from) / (Math.PI * 2)));
      emit([flatArcPts([x, y], x, y, r, r, from, to, n)], css);
    };
    // Texte déjà nettoyé et placé (coin haut gauche de la boîte) : tous les traits de la chaîne en un seul fill.
    pen.text = function (str, x, y, css, size) {
      if (typeof sink.textBox === 'function' && str.length > 0) noteText(str, x, y, size);
      var hw = FLAT_STROKE * size / 2;
      if (nat) {
        // Texte en taille 1 sous la matrice de la plume posée en (x, y) et mise à l'échelle size : atlas de glyphes
        // de la surface, sinon tracé de la chaîne (gardé en Path2D) en un seul trait.
        var ta = m[0] * size, tb = m[1] * size, tc = m[2] * size, td = m[3] * size;
        var te = m[0] * x + m[2] * y + m[4] + pen.ox, tf = m[1] * x + m[3] * y + m[5] + pen.oy;
        if (sink.glyphs(str, css, ta, tb, tc, td, te, tf)) return;
        var tp = sink.textPath(str);
        var c = sink.native2d(css, ta, tb, tc, td, te, tf);
        if (!tp) {
          c.beginPath();
          flatTextPath(c, str, 0, 0, 1);
        }
        sink.strokeNow(FLAT_STROKE, tp, null);
        return;
      }
      var n = steps(hw);
      var out = [];
      for (var i = 0; i < str.length; i++) {
        var glyph = FLAT_FONT[str.charAt(i)];
        if (!glyph) continue;
        var gx = x + (i * CHAR_W + 0.5) * size;
        var gy = y + 0.5 * size;
        for (var s = 0; s < glyph.length; s++) {
          var src = glyph[s];
          var pts = new Array(src.length);
          for (var j = 0; j < src.length; j += 2) {
            pts[j] = gx + src[j] * size;
            pts[j + 1] = gy + src[j + 1] * size;
          }
          flatStroke(out, pts, hw, false, n);
        }
      }
      emit(out, css);
    };
    // L'image couvre le rectangle (0, 0, w, h) de l'espace que la matrice transmise envoie en pixels logiques.
    pen.image = function (asset, x, y, w, h, flipX) {
      if (typeof sink.image !== 'function') return;
      var e = flipX ? x + w : x;
      var sx = flipX ? -1 : 1;
      sink.image(asset, [m[0] * sx, m[1] * sx, m[2], m[3],
        m[0] * e + m[2] * y + m[4] + pen.ox, m[1] * e + m[3] * y + m[5] + pen.oy], w, h);
    };
    return pen;
  }

  /*
   * Plume comptable, devant la NullSurface de la simulation : mêmes appels que FlatPen, aucun polygone. Elle ne tient
   * que la profondeur de la pile (F20) et mêle chaque appel, nombres au seizième, à l'empreinte de la surface.
   * NOTE 2026-11 (reprise 23) : aplatir pour une surface qui ne peint rien coûtait 110 ms pour 3 000 primitives ;
   * l'empreinte change de calcul mais reste une fonction des seuls appels du dessin, ce que lisent A8 et les tests.
   */
  function NullPen(raw) {
    var P = 16777619;
    var depth = 0;
    var lastX = 0;
    var lastY = 0;
    var lastCss = '';
    var pen = { ox: 0, oy: 0 };
    function mix(n) { raw.hash = Math.imul(raw.hash ^ n, P) >>> 0; }
    /*
     * Une forme : son code, sa couleur (à son changement seulement), puis une somme pondérée de ses nombres, au
     * seizième. Caméra et tremblement se mêlent aussi à leur changement : ils déplacent tout ce qui suit. Une seule
     * écriture de l'empreinte par forme : le hachage nombre par nombre coûtait autant que tout le reste du dessin.
     */
    function shape(code, css, sum) {
      var hs = raw.hash;
      if (pen.ox !== lastX || pen.oy !== lastY) {
        lastX = pen.ox;
        lastY = pen.oy;
        hs = Math.imul(Math.imul(hs ^ 97, P) ^ ((lastX * 16) | 0), P);
        hs = Math.imul(hs ^ ((lastY * 16) | 0), P);
      }
      if (css !== lastCss) {
        lastCss = css;
        for (var i = 0; i < css.length; i++) hs = Math.imul(hs ^ css.charCodeAt(i), P);
      }
      raw.hash = Math.imul(Math.imul(hs ^ code, P) ^ ((sum * 16) | 0), P) >>> 0;
      raw.count++;
    }
    function series(pts) {
      var sum = pts.length;
      for (var i = 0; i < pts.length; i++) sum += pts[i] * (i % 7 + 2);
      return sum;
    }
    pen.reset = function () { depth = 0; lastX = 0; lastY = 0; lastCss = ''; };
    pen.depth = function () { return depth; };
    pen.push = function () {
      if (depth >= FLAT_DEPTH) return false;
      depth++;
      mix(81);
      return true;
    };
    pen.pop = function () {
      if (depth === 0) return false;
      depth--;
      mix(82);
      return true;
    };
    pen.translate = function (x, y) { mix(83 ^ ((x * 16) | 0)); mix((y * 16) | 0); };
    pen.rotate = function (t) { mix(84 ^ ((t * 1024) | 0)); };
    pen.scale = function (sx, sy) { mix(85 ^ ((sx * 256) | 0)); mix((sy * 256) | 0); };
    pen.rect = function (x, y, w, h, css, r) { shape(61, css, x + y * 3 + w * 5 + h * 7 + r * 11); };
    pen.frame = function (x, y, w, h, css, width, r) { shape(62, css, x + y * 3 + w * 5 + h * 7 + width * 11 + r * 13); };
    pen.circle = function (x, y, r, css) { shape(63, css, x + y * 3 + r * 5); };
    pen.ring = function (x, y, r, css, width) { shape(64, css, x + y * 3 + r * 5 + width * 7); };
    pen.ellipse = function (x, y, rx, ry, css) { shape(65, css, x + y * 3 + rx * 5 + ry * 7); };
    pen.line = function (x1, y1, x2, y2, css, width) { shape(66, css, x1 + y1 * 3 + x2 * 5 + y2 * 7 + width * 11); };
    pen.path = function (pts, css, width, closed) { shape(closed ? 68 : 67, css, series(pts) + width * 13); };
    pen.poly = function (pts, css) { shape(69, css, series(pts)); };
    pen.arc = function (x, y, r, from, to, css, width) {
      shape(70, css, x + y * 3 + r * 5 + from * 64 + to * 128 + width * 11);
    };
    pen.pie = function (x, y, r, from, to, css) { shape(71, css, x + y * 3 + r * 5 + from * 64 + to * 128); };
    pen.text = function (str, x, y, css, size) {
      var sum = x + y * 3 + size * 5;
      for (var i = 0; i < str.length; i++) sum += str.charCodeAt(i) * (i + 7);
      shape(72, css, sum);
    };
    pen.image = function (asset, x, y, w, h, flipX) { shape(flipX ? 74 : 73, '', x + y * 3 + w * 5 + h * 7); };
    return pen;
  }

  /*
   * Surface canvas d'un jeu plat (navigateur) : clear, fill, image, alpha, glow, detail, plus begin et end.
   * Mémoire du canvas = taille CSS × devicePixelRatio, recalculée au redimensionnement ; échelle fractionnaire qui
   * remplit la boîte en gardant les proportions de la surface logique (16:9 en 320 × 180 comme en 160 × 90).
   * NOTE 2026-11 : tout est lissé, à l'inverse de CanvasSurface : plus de facteur entier ni de pixel net.
   */
  var FLAT_GLOW_BLUR = 5;
  function FlatCanvasSurface(canvas, width, height) {
    var ctx = canvas.getContext('2d', { alpha: false });
    var SW = isInt(width) && width > 0 ? width : W;
    var SH = isInt(height) && height > 0 ? height : H;
    var glowOn = false;
    var s = { canvas: canvas, detail: 4, onfit: null };
    canvas.style.imageRendering = 'auto';
    canvas.style.display = 'block';
    // Matrice posée (mode) : 0 celle de base (pixels logiques, kx × ky), 1 celle d'une forme native (na à nf, avant
    // mise à l'échelle), 2 l'identité (pixels réels, atlas de glyphes).
    var kx = 1;
    var ky = 1;
    var mode = 0;
    var na = 1, nb = 0, nc = 0, nd = 1, ne = 0, nf = 0;
    // Couleurs posées en fillStyle et strokeStyle : les relire coûte, on ne les change qu'à leur changement.
    var lastFill = null;
    var lastStroke = null;
    // Couleur de la forme native en cours (s.native2d), et opacité posée par s.alpha.
    var cur = '#ffffff';
    var opacity = 1;
    function reset() {
      kx = canvas.width / SW;
      ky = canvas.height / SH;
      ctx.setTransform(kx, 0, 0, ky, 0, 0);
      mode = 0;
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.imageSmoothingEnabled = true;
      // Bouts et jointures ronds : un stroke natif couvre alors exactement l'union des segments et des disques de flatStroke.
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      lastFill = null;
      lastStroke = null;
      opacity = 1;
      glowOn = false;
    }
    function base() {
      if (mode === 0) return;
      ctx.setTransform(kx, 0, 0, ky, 0, 0);
      mode = 0;
    }
    function paint(css, stroke) {
      if (stroke) {
        if (css !== lastStroke) { ctx.strokeStyle = css; lastStroke = css; }
      } else if (css !== lastFill) {
        ctx.fillStyle = css;
        lastFill = css;
      }
      if (glowOn) ctx.shadowColor = css;
    }
    function fit() {
      var box = canvas.parentElement;
      var aw = box ? box.clientWidth : root.innerWidth;
      var ah = box ? box.clientHeight : root.innerHeight;
      var dpr = root.devicePixelRatio || 1;
      var k = aw && ah ? Math.min(aw / SW, ah / SH) : 4 / dpr;
      var pw = Math.max(1, Math.round(SW * k * dpr));
      var ph = Math.max(1, Math.round(SH * k * dpr));
      // Changer la taille efface le canvas : seulement quand elle change vraiment.
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      s.detail = pw / SW;
      canvas.style.width = pw / dpr + 'px';
      canvas.style.height = ph / dpr + 'px';
      canvas.style.marginLeft = aw ? Math.max(0, Math.floor((aw - pw / dpr) / 2 * dpr) / dpr) + 'px' : '0px';
      canvas.style.marginTop = ah ? Math.max(0, Math.floor((ah - ph / dpr) / 2 * dpr) / dpr) + 'px' : '0px';
      reset();
      if (typeof s.onfit === 'function') s.onfit();
    }
    if (root.addEventListener) root.addEventListener('resize', fit);
    fit();
    s.fit = fit;
    /*
     * Reprise 42 : une surface remplacée (nouvelle manche, écran privé repeint, siège local) retire son écouteur ;
     * sans cela chaque remplacement en laisse un de plus, qui redimensionne un canvas sorti de la page. Rejouable.
     */
    s.destroy = function () {
      if (root.removeEventListener) root.removeEventListener('resize', fit);
      s.onfit = null;
    };
    s.begin = reset;
    s.end = function () {};
    s.alpha = function (v) {
      opacity = isNum(v) ? clamp(v, 0, 1) : 1;
      ctx.globalAlpha = opacity;
    };
    // Halo compté en pixels réels : shadowBlur ignore la transformation du contexte.
    s.glow = function (on) {
      glowOn = !!on;
      ctx.shadowBlur = glowOn ? FLAT_GLOW_BLUR * s.detail : 0;
    };
    s.clear = function (css) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    };
    s.fill = function (paths, css) {
      base();
      ctx.beginPath();
      for (var i = 0; i < paths.length; i++) {
        var p = paths[i];
        ctx.moveTo(p[0], p[1]);
        for (var j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]);
        ctx.closePath();
      }
      paint(css, false);
      ctx.fill('nonzero');
    };
    /*
     * Étiquettes : une chaîne, pour une couleur et une échelle (pixels réels par unité de texte, sans rotation), est
     * tracée une fois par la police vectorielle dans une image figée, puis recopiée d'un seul drawImage à la place
     * entière la plus proche. NOTE 2026-11 (reprise 23) : 3 000 textes en traits ronds ne passaient pas une image par
     * seconde sur la carte graphique, et un drawImage par caractère coûtait 120 ms de JS. Trop grand, tourné ou
     * retourné : tracé vectoriel (textPath).
     */
    var LABEL_PAD = 0.675;
    var LABEL_MAX_SCALE = 24;
    // Toutes les étiquettes dans un seul grand canvas (rangées de hauteur voisine) : la carte graphique les recopie
    // depuis une même texture. Plein, il repart vide.
    var ATLAS_SIZE = 2048;
    var atlas = null;
    var actx = null;
    var shelves = [];
    var atlasTop = 0;
    var labels = Object.create(null);
    function makeCanvas(w, h) {
      if (typeof root.OffscreenCanvas === 'function') return new root.OffscreenCanvas(w, h);
      if (!root.document || typeof root.document.createElement !== 'function') return null;
      var cv = root.document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return cv;
    }
    function place(w, h) {
      for (var i = 0; i < shelves.length; i++) {
        var sh = shelves[i];
        if (sh.h >= h && sh.h <= h + 4 && sh.x + w <= ATLAS_SIZE) {
          sh.x += w + 1;
          return sh.x - w - 1 + sh.y * ATLAS_SIZE;
        }
      }
      if (atlasTop + h > ATLAS_SIZE) return -1;
      shelves.push({ y: atlasTop, h: h, x: w + 1 });
      atlasTop += h + 1;
      return (atlasTop - h - 1) * ATLAS_SIZE;
    }
    function labelFor(str, css, qa, qd) {
      var key = css + ':' + qa + ':' + qd + ':' + str;
      var hit = labels[key];
      if (hit !== undefined) return hit;
      var sa = qa / 16;
      var sd = qd / 16;
      var w = Math.ceil((CHAR_W * str.length + 2 * LABEL_PAD) * sa) + 2;
      var h = Math.ceil((CHAR_H + 2 * LABEL_PAD) * sd) + 2;
      if (atlas === null) {
        atlas = makeCanvas(ATLAS_SIZE, ATLAS_SIZE);
        actx = atlas ? atlas.getContext('2d') : null;
      }
      if (actx === null || w > ATLAS_SIZE) return null;
      var at = place(w, h);
      if (at < 0) {
        actx.setTransform(1, 0, 0, 1, 0, 0);
        actx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
        shelves = [];
        atlasTop = 0;
        labels = Object.create(null);
        at = place(w, h);
      }
      var lab = { x: at % ATLAS_SIZE, y: Math.floor(at / ATLAS_SIZE), w: w, h: h, ox: LABEL_PAD * sa + 1, oy: LABEL_PAD * sd + 1 };
      actx.setTransform(sa, 0, 0, sd, lab.x + lab.ox, lab.y + lab.oy);
      actx.lineCap = 'round';
      actx.lineJoin = 'round';
      actx.lineWidth = FLAT_STROKE;
      actx.strokeStyle = css;
      actx.beginPath();
      flatTextPath(actx, str, 0, 0, 1);
      actx.stroke();
      labels[key] = lab;
      return lab;
    }
    s.glyphs = function (str, css, a, b, c, d, e, f) {
      var da = kx * a;
      var dd = ky * d;
      if (str.length > 64 || Math.abs(b) > 1e-9 || Math.abs(c) > 1e-9 || !(da > 0 && dd > 0) ||
        da > LABEL_MAX_SCALE || dd > LABEL_MAX_SCALE) return false;
      var lab = labelFor(str, css, Math.max(1, Math.round(da * 16)), Math.max(1, Math.round(dd * 16)));
      if (lab === null) return false;
      if (mode !== 2) { ctx.setTransform(1, 0, 0, 1, 0, 0); mode = 2; }
      if (glowOn) ctx.shadowColor = css;
      ctx.drawImage(atlas, lab.x, lab.y, lab.w, lab.h, Math.round(kx * e - lab.ox), Math.round(ky * f - lab.oy), lab.w, lab.h);
      return true;
    };
    // Tracé d'une chaîne déjà nettoyée, en taille 1 : un texte qui revient à chaque image (score, pseudo) se trace une fois.
    var P2D = typeof root.Path2D === 'function' ? root.Path2D : null;
    var textPaths = Object.create(null);
    var textCount = 0;
    s.textPath = function (str) {
      if (P2D === null) return null;
      var hit = textPaths[str];
      if (hit !== undefined) return hit;
      if (textCount++ >= 256) { textPaths = Object.create(null); textCount = 0; }
      var p = new P2D();
      flatTextPath(p, str, 0, 0, 1);
      textPaths[str] = p;
      return p;
    };
    // Forme native (FlatPen) : matrice logique a à f, composée ici avec la mise à l'échelle ; rend le contexte prêt.
    s.native2d = function (css, a, b, c, d, e, f) {
      if (mode !== 1 || a !== na || b !== nb || c !== nc || d !== nd || e !== ne || f !== nf) {
        ctx.setTransform(kx * a, ky * b, kx * c, ky * d, kx * e, ky * f);
        mode = 1;
        na = a; nb = b; nc = c; nd = d; ne = e; nf = f;
      }
      cur = css;
      return ctx;
    };
    // Fin d'une forme native : remplissage (règle nonzero, ou evenodd), trait (largeur, Path2D facultatif, jointure
    // 'miter' pour un cadre à angles vifs), rectangle plein.
    s.fillNow = function (rule) {
      paint(cur, false);
      if (rule === 'evenodd') ctx.fill('evenodd');
      else ctx.fill();
    };
    s.strokeNow = function (width, path, join) {
      paint(cur, true);
      ctx.lineWidth = width;
      if (join) ctx.lineJoin = join;
      if (path) ctx.stroke(path);
      else ctx.stroke();
      if (join) ctx.lineJoin = 'round';
    };
    s.rectNow = function (x, y, w, h) {
      paint(cur, false);
      ctx.fillRect(x, y, w, h);
    };
    // Couleur pleine, opacité entière, sans halo : des morceaux qui se recouvrent ne se distinguent pas d'un seul fill.
    s.opaque = function () {
      return opacity >= 1 && !glowOn && cur.length === 7 && cur.charCodeAt(0) === 35;
    };
    s.image = function (asset, m, w, h) {
      base();
      ctx.save();
      ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      ctx.imageSmoothingEnabled = true;
      ctx.shadowBlur = 0;
      try { ctx.drawImage(asset.data, 0, 0, w, h); } catch (e) { /* image non décodée : rien à peindre */ }
      ctx.restore();
    };
    return s;
  }

  // La bonne surface pour un jeu : plate s'il déclare render: 'flat', pixel sinon (chemin d'avant, inchangé).
  function surfaceFor(def, canvas, w, h) {
    return def && def.render === 'flat' ? FlatCanvasSurface(canvas, w, h) : CanvasSurface(canvas, w, h);
  }

  // v1.9 : repère d'une clé d'art, [largeur, hauteur] ; 320 × 180 pour cover, mode: et tip:, 100 × 100 sinon.
  function artSize(key) {
    var kind = String(key).split(':')[0];
    return kind === 'cover' || kind === 'mode' || kind === 'tip' ? ART.WIDE : ART.SQUARE;
  }

  /*
   * v1.9 (Q6) : dessine l'illustration key du jeu def sur une surface plate (celle des aperçus, ou une FlatCanvasSurface).
   * Le g est celui d'un jeu plat, sans manche autour : aucune caméra, aucun écran privé, plafond de primitives de F2.
   * a est figé et ne dit que ce dont un dessin a besoin : clé, genre, id, valeur, repère, couleurs du thème et des huit
   * places, modes. Rend { key, w, h, prims, errors, ok } ; une erreur du dessin est rendue (règle Q6), jamais levée.
   * NOTE 2026-12 : la définition est contrôlée comme par meta() (DefError sur un jeu ou une clé refusés) ; le dessin
   * doit être pur et déterministe, deux rendus d'une même clé donnent la même image (contrôle de make-shots).
   */
  function renderArt(def, key, raw, opts) {
    checkDef(def);
    // v1.14 : les icônes de la rapidité sont celles du SDK, aux couleurs du thème du jeu (paceArt).
    var paceKey = isObj(def.art) && PACE.ART_KEYS.indexOf(key) >= 0 && paceModes(def) !== null;
    if (!paceKey && (!isObj(def.art) || def.art.keys.indexOf(key) < 0)) throw DefError('Q6', 'renderArt : clé absente de art.keys : ' + String(key).slice(0, 32));
    var size = artSize(key);
    var adapter = FlatAdapter(raw || NullSurface());
    var errors = [];
    var seen = Object.create(null);
    var prims = 0;
    var open = false;
    var alphaNow = 1;
    var glowOn = false;
    function fault(rule, message) {
      var k = rule + '|' + message;
      if (seen[k] || errors.length >= 20) return;
      seen[k] = true;
      errors.push({ rule: rule, message: message });
    }
    // v1.10 (Q1-1) : un jeu plat sans theme.players a les couleurs sûres, dans ses illustrations comme en manche.
    var seats = themePlayers(def) || SAFE_PLAYER_COLORS.slice();
    var base = Object.freeze({
      alpha: function (v) {
        if (!open) return;
        if (!isNum(v)) { fault('F16', 'g.alpha reçoit une valeur non finie'); return; }
        alphaNow = clamp(v, 0, 1);
        adapter.alpha(alphaNow);
      },
      glow: function (on) {
        if (!open) return;
        glowOn = !!on;
        adapter.glow(glowOn);
      },
      fixed: function () {},
      tiles: function () {}
    });
    var size2 = [size[0], size[1]];
    var cam = [0, 0];
    var g = FlatG({
      base: base, palette: PALETTE, colors: def.palette, assets: null, images: def.images,
      open: function () { return open; },
      phone: function () { return false; },
      admit: function (fn, nums) {
        if (!open) return false;
        for (var i = 0; i < nums.length; i++) {
          if (!isNum(nums[i])) { fault('F16', fn + ' reçoit une coordonnée non finie'); return false; }
        }
        if (++prims > LIMITS.primitives) { fault('F2', 'plus de 3 000 primitives dans une illustration, surplus ignoré'); return false; }
        return true;
      },
      fault: fault,
      to: function () { return adapter; },
      cam: function () { return cam; },
      size: function () { return size2; },
      clear: function (css) { adapter.clear(css); },
      overflow: function () {},
      alphaNow: function () { return alphaNow; },
      glowNow: function () { return glowOn; },
      who: function (p, fn) {
        var id = isObj(p) ? p.id : p;
        if (!isInt(id) || id < 0 || id >= seats.length) { fault('B12', fn + ' reçoit une place hors de 0 à 7'); return null; }
        return { name: 'J' + (id + 1), css: seats[id], conn: true, seat: id };
      }
    });
    var kind = key.split(':')[0];
    var rest = kind === key ? null : key.slice(kind.length + 1);
    var cut = kind === 'opt' && rest !== null ? rest.indexOf('=') : -1;
    var a = ({
      key: key, kind: kind, id: cut >= 0 ? rest.slice(0, cut) : rest, value: cut >= 0 ? rest.slice(cut + 1) : null,
      w: size[0], h: size[1],
      theme: def.theme !== undefined && def.render === 'flat' ? Object.freeze(themeColors(def)) : null,
      players: Object.freeze(seats.map(function (css, i) { return Object.freeze({ id: i, name: 'J' + (i + 1), color: css }); })),
      variants: Object.freeze(variantsOf(def).map(function (v) { return Object.freeze(v); }))
    });
    /*
     * v1.15 (U3, PROTOCOL §28.2) : l'avatar d'un perso d'un jeu à cast se dessine à la couleur demandée (opts.color,
     * rang de 0 à 7 dans theme.players) ; par défaut k % 8, soit a.players[k].color : avatar-<k>.png reste celle de la v1.9.
     */
    if (kind === 'avatar' && isObj(def.cast)) {
      var ci = isObj(opts) && isInt(opts.color) && opts.color >= 0 && opts.color < 8 ? opts.color : Number(rest) % 8;
      a.shape = Number(rest);
      a.colorIndex = ci;
      a.color = seats[ci];
    }
    Object.freeze(a);
    adapter.begin();
    open = true;
    try {
      if (paceKey) paceArt(g, a, def);
      else def.art.draw(g, key, a);
    } catch (e) {
      fault('Q6', 'art.draw lève sur ' + key + ' : ' + String(e && e.message ? e.message : e).slice(0, 120));
    } finally {
      open = false;
      adapter.alpha(1);
      adapter.glow(false);
      adapter.end();
    }
    var bad = errors.some(function (e) { return e.rule === 'Q6'; });
    return { key: key, w: size[0], h: size[1], prims: Math.min(prims, LIMITS.primitives), errors: errors, ok: !bad };
  }

  /*
   * v1.14 (PROTOCOL 25) : icônes de la rapidité dans le repère 100 × 100, aux couleurs nommées du thème (sinon celles
   * d'Arcadian). Sans valeur, deux chevrons ; à la valeur v, cinq barres montantes dont les v premières sont pleines :
   * le cran se lit sans lettre (Y3), de loin, et la tuile reste celle du jeu.
   */
  function paceArt(g, a, def) {
    var tc = isObj(def.theme) && isObj(def.theme.colors) ? def.theme.colors : { panel: 'panel', ink: 'white', muted: 'gray', accent: 'cyan' };
    g.circle(50, 50, 46, tc.panel);
    if (a.value === null) {
      [28, 50].forEach(function (x) { g.path([[x, 30], [x + 18, 50], [x, 70]], tc.accent, 9, false); });
      return;
    }
    var v = Number(a.value);
    for (var i = 0; i < PACE.WORDS.length; i++) {
      var h = 14 + i * 11;
      g.rect(19 + i * 13, 76 - h, 10, h, i < v ? tc.accent : tc.muted, 3);
    }
  }

  /*
   * Ce que create() place devant la surface d'un jeu plat. Il garde l'interface des surfaces pixel (begin, offset,
   * rect, frame, circle, ring, line, poly, text, image) dont se servent bandeau, effets, cartes et classement, et la
   * rend en formes lissées par la plume ui, toujours sans transformation ; la plume pen, elle, sert au g plat et
   * porte la pile du jeu. Le tremblement d'offset est gardé dans shake. Une surface sans fill (la NullSurface du
   * validateur) reçoit chaque forme par un seul poly de ses chemins : son empreinte suffit à A8.
   * NOTE 2026-11 : circle, ring et line reprennent la géométrie des surfaces pixel (centre du pixel, rayon r + 0,5)
   * pour que les dessins du noyau gardent leurs places et leurs tailles en rendu plat.
   */
  /*
   * v1.10 (Q1-2) : « Couleurs contrastées ». tint.map ({ '#rrggbb': '#rrggbb' } ou null) repeint, au moment du tracé,
   * chaque forme dont la couleur est celle d'une place. NOTE 2026-12 : le changement se fait à l'image et jamais dans
   * a.players : l'état, l'empreinte et le miroir (qui garde l'option éteinte) restent les mêmes, et l'écran peut
   * basculer en pleine manche. Les surfaces du noyau tracent par fermetures, sans this : Object.create suffit.
   */
  function tintSink(sink, tint) {
    var s = Object.create(sink);
    var own = Object.prototype.hasOwnProperty;
    function tc(css) {
      var m = tint.map;
      if (m === null || typeof css !== 'string') return css;
      var key = css.toLowerCase();
      return own.call(m, key) ? m[key] : css;
    }
    s.fill = function (paths, css) { return sink.fill(paths, tc(css)); };
    if (typeof sink.native2d === 'function') s.native2d = function (css, a, b, c, d, e, f) { return sink.native2d(tc(css), a, b, c, d, e, f); };
    if (typeof sink.glyphs === 'function') s.glyphs = function (str, css, a, b, c, d, e, f) { return sink.glyphs(str, tc(css), a, b, c, d, e, f); };
    return s;
  }

  function FlatAdapter(raw, tint) {
    var sink = typeof raw.fill === 'function' ? raw : {
      detail: 1,
      fill: function (paths, css) { if (typeof raw.poly === 'function') raw.poly(paths, css); }
    };
    if (tint) sink = tintSink(sink, tint);
    var counting = raw.nothing === true && typeof raw.fill !== 'function';
    var ui = counting ? NullPen(raw) : FlatPen(sink, 'sdk');
    var a = { flat: true, serial: 0, pen: counting ? NullPen(raw) : FlatPen(sink, 'game'), ui: ui, shake: [0, 0] };
    Object.defineProperty(a, 'hash', { get: function () { return raw.hash; } });
    Object.defineProperty(a, 'detail', { get: function () { return isNum(sink.detail) ? sink.detail : 4; } });
    function call(name, v) { if (typeof raw[name] === 'function') raw[name](v); }
    a.begin = function () {
      a.serial++;
      a.pen.reset();
      // La plume du noyau aussi : la plume comptable garde d'une forme à l'autre la dernière couleur et le décalage.
      ui.reset();
      a.offset(0, 0);
      call('begin');
    };
    a.end = function () { call('end'); };
    a.offset = function (dx, dy) {
      a.shake = [dx, dy];
      ui.ox = dx;
      ui.oy = dy;
    };
    a.alpha = function (v) { call('alpha', v); };
    a.glow = function (on) { call('glow', on); };
    a.clear = function (css) { call('clear', css); };
    a.rect = function (x, y, w, h, css) { ui.rect(x, y, w, h, css, 0); };
    a.frame = function (x, y, w, h, css) { ui.frame(x, y, w, h, css, 1, 0); };
    a.circle = function (x, y, r, css) { ui.circle(x + 0.5, y + 0.5, r + 0.5, css); };
    a.ring = function (x, y, r, css) { ui.ring(x + 0.5, y + 0.5, r, css, 1); };
    a.line = function (x1, y1, x2, y2, css) { ui.line(x1 + 0.5, y1 + 0.5, x2 + 0.5, y2 + 0.5, css, 1); };
    a.poly = function (points, css) {
      var flatPts = [];
      for (var i = 0; i < points.length; i++) flatPts.push(points[i][0], points[i][1]);
      ui.poly(flatPts, css);
    };
    a.text = function (str, x, y, css, size) { ui.text(str, x, y, css, size); };
    a.image = function (asset, x, y, w, h, flipX) { ui.image(asset, x, y, w, h, flipX); };
    // Petite police du bandeau : la police vectorielle resserrée dans les cases 3 × 5 (avance TINY_W, 5 de haut).
    a.tiny = function (str, x, y, css) {
      ui.push();
      ui.translate(x, y);
      ui.scale(TINY_W / CHAR_W, 5 / CHAR_H);
      ui.text(str, 0, 0, css, 1);
      ui.pop();
    };
    // Pastille du bandeau : pleine ou en contour, coins arrondis.
    a.chip = function (x, y, w, h, css, hollow) {
      var r = Math.min(4, h / 2);
      if (hollow) ui.frame(x, y, w, h, css, 1, r);
      else ui.rect(x, y, w, h, css, r);
    };
    return a;
  }

  /*
   * Écran privé d'un jeu plat (PROTOCOL 17.1). Lettres ajoutées à OP : R (rect arrondi), F (cadre épais), O (anneau
   * épais), E (ellipse), L (trait épais), P (tracé), A (arc), S (secteur), T (texte de taille réelle), u et U (push et
   * pop), m (translate), q (rotate), z (scale). Nombres gardés au centième : l'image doit tenir dans MAX_CHARS.
   * paintFlatPhone la rejoue par la même plume que le g plat, chaque valeur revérifiée comme dans paintOp.
   */
  function flatNum(v) {
    return Math.round(v * 100) / 100;
  }
  var FLAT_OP_NUMS = { r: 4, R: 5, f: 4, F: 6, c: 3, o: 3, O: 4, E: 4, l: 4, L: 5, A: 6, S: 5, m: 2, q: 1, z: 2 };
  var FLAT_WIDTH_MAX = 64;
  var FLAT_RADIUS_MAX = 500;
  function flatPathOp(pen, op) {
    var pts = op[1];
    var css = cssOf(op[4]);
    if (!Array.isArray(pts) || pts.length < 2 || pts.length > 2 * POLY_MAX_POINTS || pts.length % 2 || css === null) return;
    var clean = coords(pts, 0, pts.length);
    if (clean === null || !isNum(op[2])) return;
    pen.path(clean, css, clamp(op[2], 0, FLAT_WIDTH_MAX), op[3] === 1);
  }
  function flatPolyOp(pen, op) {
    var pts = op[1];
    var css = cssOf(op[2]);
    if (!Array.isArray(pts) || pts.length < 3 || pts.length > POLY_MAX_POINTS || css === null) return;
    var clean = [];
    for (var i = 0; i < pts.length; i++) {
      var xy = Array.isArray(pts[i]) ? coords(pts[i], 0, 2) : null;
      if (xy === null) return;
      clean.push(xy[0], xy[1]);
    }
    pen.poly(clean, css);
  }
  function flatTextOp(pen, op) {
    var xy = coords(op, 1, 2);
    var size = op[0] === 'T' ? (isNum(op[3]) ? clamp(op[3], 0.5, 8) : 1) : op[3] === 2 || op[3] === 3 ? op[3] : 1;
    var css = cssOf(op[5]);
    if (xy === null || typeof op[4] !== 'string' || css === null) return;
    pen.text(cleanText(op[4]).text.slice(0, 64), xy[0], xy[1], css, size);
  }
  function flatOp(raw, pen, op) {
    if (!Array.isArray(op) || typeof op[0] !== 'string') return;
    var c = op[0];
    if (c === 'u') pen.push();
    else if (c === 'U') pen.pop();
    else if (c === OP.clear) { if (cssOf(op[1]) !== null) raw.clear(op[1]); }
    else if (c === OP.alpha) raw.alpha(isNum(op[1]) ? clamp(op[1], 0, 1) : 1);
    else if (c === OP.glow) raw.glow(op[1] === 1);
    else if (c === OP.poly) flatPolyOp(pen, op);
    else if (c === 'P') flatPathOp(pen, op);
    else if (c === OP.text || c === 'T') flatTextOp(pen, op);
    else if (Object.prototype.hasOwnProperty.call(FLAT_OP_NUMS, c)) {
      var count = FLAT_OP_NUMS[c];
      var v = coords(op, 1, count);
      if (v === null) return;
      if (c === 'm') { pen.translate(v[0], v[1]); return; }
      if (c === 'q') { pen.rotate(v[0]); return; }
      if (c === 'z') { pen.scale(clamp(v[0], -FLAT_WIDTH_MAX, FLAT_WIDTH_MAX), clamp(v[1], -FLAT_WIDTH_MAX, FLAT_WIDTH_MAX)); return; }
      var css = cssOf(op[1 + count]);
      if (css !== null) flatRun(pen, c, v, css);
    }
  }
  // Formes à nombres seuls, communes au g plat et à paintFlatPhone : mêmes bornes d'épaisseur et de rayon des deux côtés.
  function flatRun(pen, c, v, css) {
    var count = FLAT_OP_NUMS[c];
    var r = clamp(v[count - 1], 0, FLAT_RADIUS_MAX);
    var wd = clamp(v[count - 1], 0, FLAT_WIDTH_MAX);
    if (c === 'r') pen.rect(v[0], v[1], v[2], v[3], css, 0);
    else if (c === 'R') pen.rect(v[0], v[1], v[2], v[3], css, r);
    else if (c === 'f') pen.frame(v[0], v[1], v[2], v[3], css, 1, 0);
    else if (c === 'F') pen.frame(v[0], v[1], v[2], v[3], css, clamp(v[4], 0, FLAT_WIDTH_MAX), r);
    else if (c === 'c') pen.circle(v[0], v[1], v[2], css);
    else if (c === 'o') pen.ring(v[0], v[1], v[2], css, 1);
    else if (c === 'O') pen.ring(v[0], v[1], v[2], css, wd);
    else if (c === 'E') pen.ellipse(v[0], v[1], v[2], v[3], css);
    else if (c === 'l') pen.line(v[0], v[1], v[2], v[3], css, 1);
    else if (c === 'L') pen.line(v[0], v[1], v[2], v[3], css, wd);
    else if (c === 'A') pen.arc(v[0], v[1], v[2], v[3], v[4], css, wd);
    else if (c === 'S') pen.pie(v[0], v[1], v[2], v[3], v[4], css);
  }
  // Rejoue une image privée plate ; la pile de transformations naît vide à chaque image.
  function paintFlatPhone(raw, ops) {
    var pen = FlatPen(raw);
    if (typeof raw.begin === 'function') raw.begin();
    for (var i = 0; i < ops.length; i++) flatOp(raw, pen, ops[i]);
    raw.alpha(1);
    raw.glow(false);
    if (typeof raw.end === 'function') raw.end();
    return true;
  }

  /*
   * g d'un jeu plat (SPEC §6.1), fabriqué par create(), qui lui prête par h : open(), phone(), admit(fn, nums),
   * fault(code, msg), to() (l'adaptateur, ou l'enregistreur pendant phone), cam() (décalage de la caméra), size()
   * (largeur et hauteur de l'image), clear(css), overflow(), alphaNow(), who(p, fn) ({ name, css, conn } ou null),
   * image(name) ({ img, w, h } ou null), palette, colors (def.palette) et base (le g pixel : alpha, glow, fixed et
   * tiles servent tels quels). Une primitive passe une fois par admit (F2), un texte aussi. Pendant phone, chaque
   * appel s'enregistre en une opération (transformations comprises, comptées dans PHONE.MAX_OPS).
   */
  function FlatG(h) {
    var own = isObj(h.colors) ? h.colors : null;
    var cache = Object.create(null);
    var cached = 0;
    var serial = -1;
    var target = null;
    // Pendant phone, la pile ne vit que sur le téléphone : on n'en tient ici que la profondeur.
    var depth = 0;
    // Une transformation a servi dans l'image : G2 ne recadre plus un texte dont il ne connaît plus la place.
    var moved = false;
    // alpha et glow gardés par chaque push, deux valeurs par niveau.
    var saved = [];
    var g = {};
    function css(c) {
      var hit = typeof c === 'string' ? cache[c] : undefined;
      if (hit !== undefined) return hit;
      var v = null;
      if (typeof c === 'string') {
        if (own && Object.prototype.hasOwnProperty.call(own, c) && HEX_COLOR.test(own[c])) v = own[c].toLowerCase();
        else if (isPaletteName(c)) v = h.palette[c];
        else if (HEX_COLOR.test(c)) v = c.toLowerCase();
      }
      if (v === null) {
        h.fault('F5', 'couleur inconnue : ' + String(c).slice(0, 16));
        return h.palette.white;
      }
      if (cached++ > 512) { cache = Object.create(null); cached = 0; }
      cache[c] = v;
      return v;
    }
    // Nouvelle image (begin de l'adaptateur ou de l'enregistreur) : pile vide, plus rien de déplacé.
    function sync() {
      var t = h.to();
      if (t !== target || t.serial !== serial) {
        target = t;
        serial = t.serial;
        depth = 0;
        moved = false;
        saved.length = 0;
      }
      return t;
    }
    function pen() {
      var t = sync();
      var cam = h.cam();
      t.pen.ox = t.shake[0] - cam[0];
      t.pen.oy = t.shake[1] - cam[1];
      return t.pen;
    }
    function rec(c, v, col) { sync().op([c].concat(v.map(flatNum), col)); }
    function put(c, v, col) {
      if (h.phone()) rec(c, v, col);
      else flatRun(pen(), c, v, col);
    }
    /*
     * admit sans tableau : les n premiers nombres sont vérifiés ici, dans l'ordre d'admit (dessin ouvert, puis F16),
     * puis admit compte la primitive. NOTE 2026-11 (reprise 23) : un tableau par appel coûtait plus que le dessin.
     */
    var NONE = [];
    function admitN(fn, n, v0, v1, v2, v3, v4, v5) {
      if (!h.open()) return false;
      if (!(isNum(v0) && isNum(v1) && (n < 3 || isNum(v2)) && (n < 4 || isNum(v3)) && (n < 5 || isNum(v4)) &&
        (n < 6 || isNum(v5)))) {
        h.fault('F16', fn + ' reçoit une coordonnée non finie');
        return false;
      }
      return h.admit(fn, NONE);
    }
    function colorArg(color) { return css(color === undefined ? 'white' : color); }
    // Transformation op (u, U, m, q, z) de n nombres (0 à 2) : la plume hors de l'écran privé, l'enregistreur pendant phone.
    function xf(fn, op, n, v0, v1) {
      if (!h.open()) return;
      if ((n > 0 && !isNum(v0)) || (n > 1 && !isNum(v1))) { h.fault('F16', fn + ' reçoit une valeur non finie'); return; }
      if (!h.phone()) {
        var p = pen();
        var done = true;
        if (op === 'u') done = p.push();
        else if (op === 'U') done = p.pop();
        else {
          moved = true;
          if (op === 'm') p.translate(v0, v1);
          else if (op === 'q') p.rotate(v0);
          else p.scale(v0, v1);
        }
        if (done === false) h.fault('F20', fn + ' : pile de ' + FLAT_DEPTH + ' niveaux au plus, pop après push');
        else if (op === 'u') keep();
        else if (op === 'U') restore();
        return;
      }
      var nums = n === 0 ? [] : n === 1 ? [v0] : [v0, v1];
      sync();
      if ((op === 'u' && depth >= FLAT_DEPTH) || (op === 'U' && depth === 0)) {
        h.fault('F20', fn + ' : pile de ' + FLAT_DEPTH + ' niveaux au plus, pop après push');
        return;
      }
      if (!h.admit(fn, nums)) return;
      if (op === 'u') depth++;
      else if (op === 'U') depth--;
      else moved = true;
      target.op([op].concat(nums.map(flatNum)));
      if (op === 'u') keep();
      else if (op === 'U') restore();
    }
    /*
     * Reprise 9 : comme save et restore du canvas, push garde aussi alpha et glow, pop les rend (par g.alpha et g.glow,
     * donc un halo coupé par F15 le reste et l'écran privé enregistre le retour).
     */
    function keep() { saved.push(h.alphaNow(), h.glowNow()); }
    function restore() {
      var glow = saved.pop();
      var alpha = saved.pop();
      if (alpha !== h.alphaNow()) h.base.alpha(alpha);
      if (glow !== h.glowNow()) h.base.glow(glow);
    }
    g.push = function () { xf('g.push', 'u', 0, 0, 0); };
    g.pop = function () { xf('g.pop', 'U', 0, 0, 0); };
    g.translate = function (x, y) { xf('g.translate', 'm', 2, x, y); };
    g.rotate = function (t) { xf('g.rotate', 'q', 1, t, 0); };
    g.scale = function (sx, sy) { xf('g.scale', 'z', 2, sx, sy === undefined ? sx : sy); };
    g.clear = function (color) {
      if (!h.open()) return;
      sync();
      h.clear(css(color === undefined ? 'bg' : color));
    };
    // Mêmes bornes que flatRun (rayon d'un rect et d'un cadre, épaisseurs), sans tableau hors de l'écran privé.
    g.rect = function (x, y, w, hh, color, r) {
      var round = r !== undefined && r !== 0;
      if (!admitN('g.rect', round ? 5 : 4, x, y, w, hh, r, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec(round ? 'R' : 'r', round ? [x, y, w, hh, r] : [x, y, w, hh], col);
      else pen().rect(x, y, w, hh, col, round ? clamp(r, 0, FLAT_RADIUS_MAX) : 0);
    };
    g.frame = function (x, y, w, hh, color, width, r) {
      var wd = width === undefined ? 1 : width;
      var rr = r === undefined ? 0 : r;
      var thin = wd === 1 && rr === 0;
      if (!admitN('g.frame', thin ? 4 : 6, x, y, w, hh, wd, rr)) return;
      var col = colorArg(color);
      if (h.phone()) rec(thin ? 'f' : 'F', thin ? [x, y, w, hh] : [x, y, w, hh, wd, rr], col);
      else pen().frame(x, y, w, hh, col, clamp(wd, 0, FLAT_WIDTH_MAX), clamp(rr, 0, FLAT_RADIUS_MAX));
    };
    g.circle = function (x, y, r, color) {
      if (!admitN('g.circle', 3, x, y, r, 0, 0, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec('c', [x, y, r], col);
      else pen().circle(x, y, r, col);
    };
    g.ring = function (x, y, r, color, width) {
      var thin = width === undefined || width === 1;
      if (!admitN('g.ring', thin ? 3 : 4, x, y, r, width, 0, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec(thin ? 'o' : 'O', thin ? [x, y, r] : [x, y, r, width], col);
      else pen().ring(x, y, r, col, thin ? 1 : clamp(width, 0, FLAT_WIDTH_MAX));
    };
    g.ellipse = function (x, y, rx, ry, color) {
      if (!admitN('g.ellipse', 4, x, y, rx, ry, 0, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec('E', [x, y, rx, ry], col);
      else pen().ellipse(x, y, rx, ry, col);
    };
    g.line = function (x1, y1, x2, y2, color, width) {
      var thin = width === undefined || width === 1;
      if (!admitN('g.line', thin ? 4 : 5, x1, y1, x2, y2, width, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec(thin ? 'l' : 'L', thin ? [x1, y1, x2, y2] : [x1, y1, x2, y2, width], col);
      else pen().line(x1, y1, x2, y2, col, thin ? 1 : clamp(width, 0, FLAT_WIDTH_MAX));
    };
    g.arc = function (x, y, r, from, to, color, width) {
      var wd = width === undefined ? 1 : width;
      if (!admitN('g.arc', 6, x, y, r, from, to, wd)) return;
      var col = colorArg(color);
      if (h.phone()) rec('A', [x, y, r, from, to, wd], col);
      else pen().arc(x, y, r, from, to, col, clamp(wd, 0, FLAT_WIDTH_MAX));
    };
    g.pie = function (x, y, r, from, to, color) {
      if (!admitN('g.pie', 5, x, y, r, from, to, 0)) return;
      var col = colorArg(color);
      if (h.phone()) rec('S', [x, y, r, from, to], col);
      else pen().pie(x, y, r, from, to, col);
    };
    // Points [x, y] finis, de min à 64 : rend un tableau plat, ou null après la faute F16.
    // Tableau plat réutilisé : plumes et enregistreur le lisent aussitôt ou en font une copie, aucun ne le garde.
    var scratch = [];
    function points(fn, pts, min) {
      var ok = Array.isArray(pts) && pts.length >= min && pts.length <= POLY_MAX_POINTS;
      var out = scratch;
      out.length = 0;
      for (var i = 0; ok && i < pts.length; i++) {
        var pt = pts[i];
        ok = Array.isArray(pt) && isNum(pt[0]) && isNum(pt[1]);
        if (ok) out.push(pt[0], pt[1]);
      }
      if (ok) return out;
      if (h.open()) h.fault('F16', fn + ' attend de ' + min + ' à ' + POLY_MAX_POINTS + ' points [x, y] finis');
      return null;
    }
    g.poly = function (pts, color) {
      var flat = points('g.poly', pts, 3);
      if (flat === null || !h.admit('g.poly', [])) return;
      var col = css(color === undefined ? 'white' : color);
      if (!h.phone()) { pen().poly(flat, col); return; }
      var pairs = [];
      for (var i = 0; i < flat.length; i += 2) pairs.push([flatNum(flat[i]), flatNum(flat[i + 1])]);
      sync().op([OP.poly, pairs, col]);
    };
    g.path = function (pts, color, width, closed) {
      var flat = points('g.path', pts, 2);
      var wd = width === undefined ? 1 : width;
      if (flat === null || !h.admit('g.path', [wd])) return;
      var col = css(color === undefined ? 'white' : color);
      var shut = closed === true;
      if (h.phone()) sync().op(['P', flat.map(flatNum), flatNum(wd), shut ? 1 : 0, col]);
      else pen().path(flat, col, clamp(wd, 0, FLAT_WIDTH_MAX), shut);
    };
    function putText(txt, x0, y0, col, size) {
      if (h.phone()) {
        var code = size === 1 || size === 2 || size === 3 ? OP.text : 'T';
        sync().op([code, flatNum(x0), flatNum(y0), flatNum(size), txt, col]);
      } else {
        pen().text(txt, x0, y0, col, size);
      }
    }
    // Cas courant de cleanText (tout caractère ASCII déjà permis, en majuscules ou non) lu sans rien allouer ; le
    // résultat, partagé, est lu aussitôt. Le reste passe par cleanText, seul juge.
    var plainHit = { text: '', bad: 0 };
    function cleanOf(str) {
      if (typeof str !== 'string') return cleanText(str);
      var up = false;
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        var kind = c < 128 ? PLAIN_CHARS[c] : 0;
        if (kind === 0) return cleanText(str);
        if (kind === 2) up = true;
      }
      plainHit.text = up ? str.toUpperCase() : str;
      return plainHit;
    }
    g.text = function (str, x, y, color, opts) {
      if (!admitN('g.text', 2, x, y, 0, 0, 0, 0)) return;
      sync();
      var t = cleanOf(str);
      if (t.bad > 0) h.fault('G1', 'g.text : caractère hors de la liste autorisée');
      var txt = t.text.slice(0, 64);
      var size = opts && isNum(opts.size) ? clamp(opts.size, 0.5, 8) : 1;
      var align = opts && (opts.align === 'center' || opts.align === 'right') ? opts.align : 'left';
      var w = textWidth(txt, size);
      var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      var y0 = y;
      // G2 se juge à l'écran (caméra retirée) ; sous une transformation, la place réelle n'est plus connue ici.
      var cam = h.cam();
      var dims = h.size();
      var sx = x0 - cam[0];
      var sy = y0 - cam[1];
      if (!moved && (sx < 0 || sx + w > dims[0] || sy < 0 || sy + CHAR_H * size > dims[1])) {
        h.overflow();
        h.fault('G2', 'g.text : texte hors écran, recadré');
        x0 = clamp(sx, 0, Math.max(0, dims[0] - w)) + cam[0];
        y0 = clamp(sy, 0, Math.max(0, dims[1] - CHAR_H * size)) + cam[1];
      }
      putText(txt, x0, y0, css(color === undefined ? 'white' : color), size);
    };
    // Avatar standard en version plate : tête aux coins arrondis, deux yeux ronds aux places des yeux pixel.
    g.avatar = function (p, x, y, size) {
      if (!h.admit('g.avatar', [x, y])) return;
      var who = h.who(p, 'g.avatar');
      if (who === null) return;
      var sz = isNum(size) ? clamp(size, 6, 64) : 10;
      var x0 = x - sz / 2;
      var y0 = y - sz / 2;
      var t = sync();
      var a0 = h.alphaNow();
      if (!who.conn) t.alpha(a0 * 0.4);
      put('R', [x0, y0, sz, sz, sz * 0.3], who.css);
      put('c', [x0 + sz * 0.32, y0 + sz * 0.42, Math.max(0.8, sz * 0.1)], h.palette.black);
      put('c', [x0 + sz * 0.68, y0 + sz * 0.42, Math.max(0.8, sz * 0.1)], h.palette.black);
      if (!who.conn) t.alpha(a0);
    };
    // SPEC B6 : pseudo sur une pastille sombre translucide aux bouts arrondis, recadré dans l'image visible.
    g.tag = function (p, x, y) {
      if (!h.admit('g.tag', [x, y])) return;
      var who = h.who(p, 'g.tag');
      if (who === null) return;
      // v1.10 (Q1-3, B6) : le numéro de place précède le pseudo, qui garde ses 8 lettres au plus.
      var name = (who.seat + 1) + ' ' + who.name.slice(0, TAG_CHARS).trim();
      var w = textWidth(name, 1);
      var cam = h.cam();
      var dims = h.size();
      // v1.10 (Q1-4, Y2) : à l'écran de la manche, recadré dans la zone sûre ; une illustration garde ses 3 et 2 px.
      var screen = dims[0] === W && dims[1] === H;
      var mx = screen ? SAFE_ZONE.X : 3;
      var my = screen ? SAFE_ZONE.Y : 2;
      var x0 = clamp(x - w / 2 - cam[0], mx, dims[0] - w - mx) + cam[0];
      var y0 = clamp(y - 3 - cam[1], my, dims[1] - CHAR_H - my) + cam[1];
      var t = sync();
      var a0 = h.alphaNow();
      t.alpha(a0 * TAG_BACK_ALPHA);
      put('R', [x0 - 2.5, y0 - 1.5, w + 5, CHAR_H + 3, 3.5], h.palette.bg);
      t.alpha(a0);
      // v1.10 (Y2) : le pseudo d'un g.tag est écrit par le SDK, la surface qui relève les textes doit le savoir.
      if (t.pen) t.pen.who = 'sdk';
      try { putText(name, x0, y0, who.css, 1); } finally { if (t.pen) t.pen.who = 'game'; }
      // P12 (v1.10) : en camps, le signe du camp devant la pastille, pour que l'équipe se lise avec le pseudo.
      if (who.side === 0 || who.side === 1) campSign(who, x0 - 6, y0 + CHAR_H / 2, 2.4, 0);
      // v1.10 (Q1-15, Y7) : repère des aides sous le pseudo, |d| points (pleins au-dessus du cran par défaut, creux
      // au-dessous) puis une marque carrée par aide choisie ; rien au cran par défaut sans aide.
      var aid = who.aid;
      if (!aid) return;
      var count = Math.abs(aid.d) + aid.marks;
      var ax = x0 + w / 2 - (count * 3.5 - 1) / 2 + 1;
      var ay = y0 + CHAR_H + 2.5;
      for (var di = 0; di < Math.abs(aid.d); di++, ax += 3.5) put(aid.d > 0 ? 'c' : 'o', [ax, ay, 1.2], who.css);
      for (var mi = 0; mi < aid.marks; mi++, ax += 3.5) put('R', [ax - 1.2, ay - 1.2, 2.4, 2.4, 0.4], who.css);
    };
    /*
     * P12 (v1.10, B6) : signe du camp de p, à la couleur du camp ET à sa forme (camp A rond, camp B losange), cerné de
     * bg pour se lire sur tout sol ; width donné, contour seul (repère au sol sous un personnage). Rien chacun pour soi :
     * le jeu l'appelle sans tester a.side. NOTE 2026-12 : demande du propriétaire, « on ne voit plus qui est avec qui ».
     */
    g.camp = function (p, x, y, r, width) {
      if (!h.admit('g.camp', [x, y])) return;
      var who = h.who(p, 'g.camp');
      if (who === null || (who.side !== 0 && who.side !== 1)) return;
      campSign(who, x, y, isNum(r) ? clamp(r, 1, 32) : 3, isNum(width) ? clamp(width, 0.5, 8) : 0);
    };
    function campSign(who, x, y, r, wd) {
      if (h.camp) h.camp(who.seat);
      var bg = h.palette.bg;
      var e = Math.max(0.6, r * 0.2);
      if (who.side === 0) {
        if (wd) { g.ring(x, y, r, bg, wd + 2 * e); g.ring(x, y, r, who.sideCss, wd); } else { g.circle(x, y, r + e, bg); g.circle(x, y, r, who.sideCss); }
        return;
      }
      // Losange un peu plus haut que le disque : à surface voisine, les deux formes pèsent autant à l'œil.
      var q = r * 1.25;
      var pts = function (d) { return [[x, y - d], [x + d, y], [x, y + d], [x - d, y]]; };
      if (wd) { g.path(pts(q), bg, wd + 2 * e, true); g.path(pts(q), who.sideCss, wd, true); } else { g.poly(pts(q + e * 1.4), bg); g.poly(pts(q), who.sideCss); }
    }
    /*
     * v1.15 (F23, PROTOCOL 27.1) : points de vie d'une chose, juste au-dessus d'elle. NOTE 2026-12 (2.12.1) : demande du
     * propriétaire, « si elles ont plus de vie, on devrait voir des cœurs juste au-dessus » ; le coffre de Boom Royal
     * encaissait deux souffles sans le dire. Plein = forme pleine, vide = contour seul : la différence se lit par la forme
     * (Q1-1), pas seulement par la couleur. Une seule primitive (F2), comme g.tag ; écrit par put, il vaut à l'écran,
     * sur le téléphone, dans les illustrations et dans la surface du validateur.
     */
    g.vitals = function (x, y, n, max, opts) {
      if (!h.open()) return;
      if (!isNum(n) || !isNum(max)) { h.fault('F16', 'g.vitals attend n et max finis'); return; }
      if (!h.admit('g.vitals', [x, y])) return;
      var top = clamp(Math.round(max), 1, VITALS.MAX);
      var full = clamp(Math.round(n), 0, top);
      var o = isObj(opts) ? opts : {};
      var r = isNum(o.size) ? clamp(o.size, VITALS.SIZE[0], VITALS.SIZE[1]) : VITALS.SIZE_DEFAULT;
      var col = css(o.color === undefined ? 'red' : o.color);
      var dot = o.shape === 'dot';
      var wd = Math.max(0.5, r * 0.3);
      var pad = r * 0.6;
      var t = sync();
      var a0 = h.alphaNow();
      if (top > VITALS.PIPS) {
        var bw = r * 10;
        var bh = r * 1.4;
        t.alpha(a0 * TAG_BACK_ALPHA);
        put('R', [x - bw / 2 - pad, y - bh / 2 - pad, bw + 2 * pad, bh + 2 * pad, bh / 2 + pad], h.palette.bg);
        t.alpha(a0);
        put('F', [x - bw / 2, y - bh / 2, bw, bh, wd, bh / 2], col);
        if (full > 0) put('R', [x - bw / 2, y - bh / 2, bw * full / top, bh, bh / 2], col);
        return;
      }
      var gap = r * 0.5;
      var w = top * 2 * r + (top - 1) * gap;
      t.alpha(a0 * TAG_BACK_ALPHA);
      put('R', [x - w / 2 - pad, y - r - pad, w + 2 * pad, 2 * r + 2 * pad, r + pad], h.palette.bg);
      t.alpha(a0);
      for (var k = 0; k < top; k++) {
        var cx = x - w / 2 + r + k * (2 * r + gap);
        if (dot) {
          if (k < full) put('c', [cx, y, r * 0.85], col);
          else put('O', [cx, y, r * 0.85 - wd / 2, wd], col);
        } else heart(cx, y, k < full ? r : r - wd / 2, col, k < full ? 0 : wd);
      }
    };
    // Cœur de rayon r : plein (wd = 0) ou en contour d'épaisseur wd ; poly et tracé comme g.poly et g.path, sans admit.
    function heart(cx, cy, r, col, wd) {
      var flat = [];
      for (var i = 0; i < HEART_UNIT.length; i++) flat.push(cx + HEART_UNIT[i][0] * r, cy + HEART_UNIT[i][1] * r);
      if (h.phone()) {
        if (wd > 0) { sync().op(['P', flat.map(flatNum), flatNum(wd), 1, col]); return; }
        var pairs = [];
        for (var j = 0; j < flat.length; j += 2) pairs.push([flatNum(flat[j]), flatNum(flat[j + 1])]);
        sync().op([OP.poly, pairs, col]);
        return;
      }
      if (wd > 0) pen().path(flat, col, clamp(wd, 0, FLAT_WIDTH_MAX), true);
      else pen().poly(flat, col);
    }
    // Q3 : sans son image, un cadre arrondi barré dit où elle aurait été ; l'écran privé n'a jamais d'image.
    function placeholder(x, y, w, hh) {
      put('R', [x, y, w, hh, 2], h.palette.panel);
      put('F', [x, y, w, hh, 1, 2], h.palette.gray);
      put('l', [x + 2, y + 2, x + w - 2, y + hh - 2], h.palette.gray);
      put('l', [x + w - 2, y + 2, x + 2, y + hh - 2], h.palette.gray);
    }
    g.image = function (name, x, y, opts) {
      var o = isObj(opts) ? opts : {};
      var known = Array.isArray(h.images) && h.images.indexOf(name) >= 0;
      if (!known && h.open()) h.fault('Q1', 'g.image reçoit un nom absent de images : ' + String(name).slice(0, 16));
      var img = known && isObj(h.assets) && Object.prototype.hasOwnProperty.call(h.assets, name) &&
        isObj(h.assets[name]) ? h.assets[name] : null;
      var w = isNum(o.w) ? o.w : img && isNum(img.w) ? img.w : 16;
      var hh = isNum(o.h) ? o.h : img && isNum(img.h) ? img.h : 16;
      if (!h.admit('g.image', [x, y, w, hh])) return;
      if (img && img.data && !h.phone() && w > 0 && hh > 0) pen().image(img, x, y, w, hh, o.flipX === true);
      else placeholder(x, y, w, hh);
    };
    g.sprite = function () { if (h.open()) h.fault('F19', 'g.sprite ne dessine rien en rendu plat'); };
    g.alpha = h.base.alpha;
    g.glow = h.base.glow;
    g.fixed = h.base.fixed;
    g.tiles = h.base.tiles;
    return Object.freeze(g);
  }

  /*
   * Sons synthétisés : aucun fichier audio, donc rien à télécharger depuis un bac
   * à sable sans réseau. Le contexte audio naît suspendu tant que la page n'a
   * pas reçu de geste ; on le réveille au premier contact.
   */
  function WebAudio() {
    var AC = root.AudioContext || root.webkitAudioContext;
    var ctx = null;
    var master = null;
    /*
     * v1.10 (PROTOCOL 20.9) : toute la musique (pistes en fichier, thème de la MusicBox) passe par musicBus avant
     * master ; les bruitages vont droit à master. duckDown et duckHold : fins de la descente et du palier en cours, sur
     * l'horloge du contexte (-Infinity : aucune atténuation).
     */
    var musicBus = null;
    var duckDown = -Infinity;
    var duckHold = -Infinity;
    var noiseBuf = null;
    var muted = false;
    var VOLUME = 0.5;
    // Bloc Habillage : le séquenceur ne naît qu'au premier thème ; un jeu sans musique ne crée aucun nœud de plus.
    var box = null;
    var level = 0.5;
    /*
     * v1.10 (Q1-9, PROTOCOL §21.2) : source → voix → bus (music | sfx | voice | ui) → mixIn → compresseur (« Télé »)
     * → master → destination, ou mono (un gain à un canal, qui replie la stéréo) avant la destination. musicBus reste le
     * gain de l'atténuation sous les annonces (ordre 9), avant le volume du bus musique. mix : réglage de l'écran, gardé
     * avant même la naissance du contexte et appliqué par ensure().
     */
    var bus = Object.create(null);
    var mixIn = null;
    var comp = null;
    var mono = null;
    var mix = { vol: { music: 1, sfx: 1, voice: 1, ui: 1 }, mono: false, preset: 'tv' };

    function wire() {
      if (!ctx) return;
      try {
        mixIn.disconnect();
        if (comp) comp.disconnect();
        master.disconnect();
        if (mono) mono.disconnect();
      } catch (e) {
        // Nœud pas encore relié : rien à défaire.
      }
      if (mix.preset === 'tv' && comp) {
        mixIn.connect(comp);
        comp.connect(master);
      } else mixIn.connect(master);
      if (mix.mono && mono) {
        master.connect(mono);
        mono.connect(ctx.destination);
      } else master.connect(ctx.destination);
      BUSES.forEach(function (b) { if (bus[b]) bus[b].gain.value = mix.vol[b]; });
    }
    // Un champ absent ou mal formé garde sa valeur : l'écran peut n'envoyer que ce qui change.
    function setMix(m) {
      if (!isObj(m)) return;
      if (isObj(m.vol)) {
        BUSES.forEach(function (b) { if (isNum(m.vol[b])) mix.vol[b] = clamp(m.vol[b], 0, 1); });
      }
      if (typeof m.mono === 'boolean') mix.mono = m.mono;
      if (MIX_PRESETS.indexOf(m.preset) >= 0) mix.preset = m.preset;
      wire();
    }

    function ensure() {
      if (ctx || !AC) return ctx;
      // v1.10 (Q1-9) : latence courte demandée ; un navigateur qui refuse l'option garde son contexte d'avant.
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) {
        try { ctx = new AC(); } catch (e2) { AC = null; return null; }
      }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      mixIn = ctx.createGain();
      mixIn.gain.value = 1;
      // Sans compresseur utilisable, « Télé » joue comme « Home cinéma » : le son passe, sans compression.
      try {
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = COMP.TV.threshold;
        comp.ratio.value = COMP.TV.ratio;
        comp.attack.value = COMP.TV.attack;
      } catch (e) {
        comp = null;
      }
      mono = ctx.createGain();
      try {
        mono.channelCount = 1;
        mono.channelCountMode = 'explicit';
        mono.channelInterpretation = 'speakers';
      } catch (e) {
        mono = null;
      }
      BUSES.forEach(function (b) {
        bus[b] = ctx.createGain();
        bus[b].connect(mixIn);
      });
      musicBus = ctx.createGain();
      musicBus.gain.value = 1;
      musicBus.connect(bus.music);
      wire();
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuf.getChannelData(0);
      var rnd = mulberry32(7);
      for (var i = 0; i < len; i++) data[i] = rnd() * 2 - 1;
      return ctx;
    }
    /*
     * Deux raisons de taire le contexte, qui se cumulent. NOTE 2026-12 (fusion de la 2.11.0) : les deux lots ont chacun
     * ajouté un suspend ; on garde les deux sens, car un onglet caché et un salon vide ne se réveillent pas pareil.
     * held (v1.10, Q1-9) : onglet caché, suspend() sans argument ; ni un son ni un geste ne relancent avant resume().
     * idle (v1.13, Q4-2) : plus aucun téléphone, suspend(true) ; suspend(false) ou un geste sur l'écran le réveille.
     * Un son du jeu ne lève ni l'un ni l'autre.
     */
    var held = false;
    var idle = false;
    function wake(ev) {
      if (ev) idle = false;
      if (held || idle || !ensure() || ctx.state !== 'suspended') return;
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    if (root.addEventListener) {
      ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
        root.addEventListener(ev, wake, { passive: true });
      });
    }

    /*
     * v1.10 (Q1-10) : voix en cours, { name, prio, start, end, gain, srcs } ; voice est celle que play() construit :
     * ses sources s'y inscrivent et passent par son gain, que l'on peut couper d'un coup. lastStart : dernier départ par
     * nom, sur l'horloge du contexte (réarmement).
     */
    var voices = [];
    var voice = null;
    var lastStart = Object.create(null);
    var prioOf = Object.create(null);
    function voiceSrc(src, end) {
      if (!voice) return;
      voice.srcs.push(src);
      if (end > voice.end) voice.end = end;
    }
    function cut(v) {
      var i = voices.indexOf(v);
      if (i >= 0) voices.splice(i, 1);
      var t = ctx.currentTime;
      try {
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setValueAtTime(v.gain.gain.value, t);
        v.gain.gain.linearRampToValueAtTime(0, t + 0.01);
        v.srcs.forEach(function (s) { s.stop(t + 0.02); });
      } catch (e) {
        // Source déjà finie : rien à couper.
      }
    }
    // La plus basse priorité, la plus ancienne à priorité égale, parmi les voix admises par keep(v).
    function weakest(keep) {
      var best = null;
      voices.forEach(function (v) {
        if (keep(v) && (best === null || v.prio < best.prio || (v.prio === best.prio && v.start < best.start))) best = v;
      });
      return best;
    }

    function envelope(at, dur, vol) {
      var t = ctx.currentTime + at;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.connect(voice ? voice.gain : master);
      return g;
    }
    // v1.6 (PROTOCOL 16.1) : a.sfx(name, step) monte chaque fréquence du son de step demi-tons, le temps d'un play.
    var pitch = 1;
    function tone(type, f0, f1, at, dur, vol) {
      f0 *= pitch;
      f1 *= pitch;
      var t = ctx.currentTime + at;
      var osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      osc.connect(envelope(at, dur, vol));
      osc.start(t);
      osc.stop(t + dur + 0.02);
      voiceSrc(osc, t + dur + 0.02);
    }
    function noise(f0, f1, at, dur, vol) {
      f0 *= pitch;
      f1 *= pitch;
      var t = ctx.currentTime + at;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(f0, t);
      lp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      src.connect(lp);
      lp.connect(envelope(at, dur, vol));
      src.start(t);
      src.stop(t + dur + 0.02);
      voiceSrc(src, t + dur + 0.02);
    }
    function notes(type, freqs, step, last, vol) {
      freqs.forEach(function (f, i) {
        tone(type, f, f, i * step, i === freqs.length - 1 ? last : step, vol);
      });
    }

    var SOUNDS = {
      blip: function () { tone('square', 880, 880, 0, 0.05, 0.2); },
      coin: function () { notes('square', [988, 1319], 0.07, 0.2, 0.2); },
      jump: function () { tone('square', 220, 660, 0, 0.16, 0.2); },
      shoot: function () { tone('sawtooth', 900, 180, 0, 0.12, 0.2); },
      hit: function () { noise(2400, 400, 0, 0.1, 0.4); tone('square', 160, 60, 0, 0.1, 0.25); },
      boom: function () { noise(900, 80, 0, 0.45, 0.7); tone('sine', 110, 35, 0, 0.4, 0.6); },
      power: function () { notes('square', [523, 659, 784, 1047], 0.06, 0.14, 0.2); },
      bounce: function () { tone('triangle', 300, 520, 0, 0.08, 0.35); },
      lose: function () { notes('sawtooth', [392, 330, 262, 196], 0.12, 0.3, 0.2); },
      win: function () { notes('square', [523, 659, 784, 1047], 0.1, 0.35, 0.2); }
    };

    /*
     * v1.8 (H7) : son propre du jeu. recipes et fileOf passent devant SOUNDS (un nom commun redéclaré change de
     * timbre, pas de sens) ; buffers garde les fichiers décodés d'une manche à l'autre, l'iframe vivant autant que le
     * jeu choisi. Une seule piste de musique en fichier à la fois, en boucle, fondue à chaque changement de phase.
     * NOTE 2026-11 : un MP3 sort bien plus fort qu'une couche synthétisée ; ses gains restent donc sous ceux des sons.
     */
    var recipes = Object.create(null);
    var fileOf = Object.create(null);
    var phaseFile = Object.create(null);
    // v1.9 : [début, fin] de la boucle de chaque fichier de musique qui en déclare une (sound.loops).
    var loopOf = Object.create(null);
    var buffers = Object.create(null);
    var decoding = Object.create(null);
    var track = null;
    var phaseNow = null;
    var tense = false;
    var FILE_SFX_GAIN = 0.6;
    var FILE_MUSIC_GAIN = 0.35;
    var FADE = 0.4;

    function layers(list) {
      list.forEach(function (l) {
        if (l[0] === 'tone') tone(l[1], l[2], l[3], l[4], l[5], l[6]);
        else noise(l[1], l[2], l[3], l[4], l[5]);
      });
    }
    // Le step de a.sfx monte aussi un fichier : lu plus vite, donc plus aigu et plus court.
    function playBuffer(buf) {
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = pitch;
      var g = ctx.createGain();
      g.gain.value = FILE_SFX_GAIN;
      src.connect(g);
      g.connect(voice ? voice.gain : master);
      src.start();
      voiceSrc(src, ctx.currentTime + buf.duration / pitch);
    }
    function wantedFile() {
      if (phaseNow === null) return null;
      if (phaseNow === 'tense' || (phaseNow === 'play' && tense)) return phaseFile.tense || phaseFile.play || null;
      // v1.9 : sans musique de menu, celle du salon continue pendant le choix du mode et les réglages.
      if (phaseNow === 'menu') return phaseFile.menu || phaseFile.lobby || null;
      return phaseFile[phaseNow] || null;
    }
    // v1.10 (Q1-10) : pistes qui s'effacent dans un fondu croisé play ↔ tense à venir ou en cours, { track, until }.
    var leaving = [];
    function fadeOut(tr) {
      var t = ctx.currentTime;
      var g = tr.gain.gain;
      try {
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0, t + FADE);
        // Un second stop() remplace le premier (Web Audio) : la piste en partance s'arrête à la fin de ce fondu-ci.
        tr.src.stop(t + FADE + 0.05);
      } catch (e) {
        // Piste déjà arrêtée : rien à fondre.
      }
    }
    function dropTrack() {
      leaving.forEach(function (l) { if (l.until > ctx.currentTime) fadeOut(l.track); });
      leaving = [];
      if (!track) return;
      fadeOut(track);
      track = null;
    }
    /*
     * v1.10 (Q1-10) : instant du prochain passage de la piste tr : reprise de sa boucle déclarée (sound.loops), sinon
     * prochain multiple de TENSE_GRID s depuis son départ. ref : pas avant cet instant (une piste qui n'a pas encore
     * commencé compte depuis son départ).
     */
    function nextCut(tr, ref) {
      var from = Math.max(ref, tr.t0) + 0.05;
      if (tr.loop) {
        var len = tr.loop[1] - tr.loop[0];
        var first = tr.t0 + (tr.loop[1] - tr.from);
        return from <= first ? first : first + Math.ceil((from - first) / len) * len;
      }
      return tr.t0 + Math.ceil((from - tr.t0) / TENSE_GRID) * TENSE_GRID;
    }
    // Pose la piste file à l'instant at, en montant à FILE_MUSIC_GAIN en fade secondes.
    function startTrack(file, at, fade) {
      var src = ctx.createBufferSource();
      src.buffer = buffers[file];
      /*
       * v1.9 (sound.loops) : la boucle reprend à son début mesuré, pas au début du fichier, et la lecture part de là :
       * le silence d'amorce du MP3 et l'éventuelle introduction ne s'entendent jamais. NOTE 2026-12 : une fin au-delà
       * de la durée du fichier, ou une boucle qui n'y tient plus, laisse la boucle du fichier entier (aucune reprise).
       * NOTE 2026-12 : la musique du podium est un final, joué une fois puis silence ; elle ne boucle que si le jeu
       * lui déclare une reprise (sound.loops). Avant, le thème de victoire repartait de zéro au bout de sa durée.
       */
      var loop = loopOf[file];
      src.loop = phaseNow !== 'podium' || loop !== undefined;
      var dur = buffers[file].duration;
      var from = 0;
      var kept = null;
      if (loop && isNum(dur) && loop[1] <= dur + 0.05 && loop[0] < Math.min(loop[1], dur)) {
        src.loopStart = loop[0];
        src.loopEnd = Math.min(loop[1], dur);
        from = loop[0];
        kept = [src.loopStart, src.loopEnd];
      }
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(FILE_MUSIC_GAIN, at + fade);
      src.connect(g);
      g.connect(musicBus);
      src.start(at, from);
      return { src: src, gain: g, file: file, t0: at, from: from, loop: kept };
    }
    /*
     * v1.10 (Q1-10, SPEC §23.1) : play ↔ tense ne coupe plus la phrase : la nouvelle piste part au prochain passage de
     * l'ancienne (nextCut), en fondu croisé de TENSE_FADE s. Un retour avant ce passage repart du même calcul, depuis
     * la piste qui entre : la musique change toujours sur un temps.
     */
    function switchTense() {
      var file = wantedFile();
      if (!track || !ctx || file === null || !buffers[file] || track.file === file) { refreshTrack(); return; }
      var now = ctx.currentTime;
      var at = nextCut(track, now);
      // Une piste qui s'efface déjà garde son propre fondu, calé sur le départ de celle qui la remplace.
      leaving = leaving.filter(function (l) { return l.until > now; });
      var g = track.gain.gain;
      try {
        g.cancelScheduledValues(at);
        g.setValueAtTime(FILE_MUSIC_GAIN, at);
        g.linearRampToValueAtTime(0, at + TENSE_FADE);
        track.src.stop(at + TENSE_FADE + 0.05);
      } catch (e) {
        // Piste déjà arrêtée : la suivante entre seule.
      }
      leaving.push({ track: track, until: at + TENSE_FADE });
      track = startTrack(file, at, TENSE_FADE);
    }
    // Pose la piste que veut la phase ; un fichier pas encore décodé la laisse muette jusqu'à son arrivée (decode).
    function refreshTrack() {
      var file = wantedFile();
      if (track && track.file === file) return;
      if (track) dropTrack();
      if (file === null || !buffers[file] || !ensure()) return;
      track = startTrack(file, ctx.currentTime, FADE);
    }
    /*
     * v1.10 (SPEC §16, PROTOCOL 20.9) : musique à DUCK.LEVEL en DUCK.DOWN, tenue hold secondes plus DUCK.HOLD, puis
     * retour à 1 en DUCK.UP. Pendant la descente ou le palier, seule la remontée prévue est retirée et le palier
     * repoussé : la musique ne descend jamais plus bas. Pendant la remontée, elle redescend depuis là où elle en est.
     * Sans contexte déjà ouvert (validateur, miroir muet, aperçus), rien : une annonce n'en crée pas un.
     */
    function duck(hold) {
      if (!ctx || !musicBus) return;
      var t = ctx.currentTime;
      var g = musicBus.gain;
      var keep = isNum(hold) && hold > 0 ? hold : 0;
      try {
        if (t < duckHold) {
          g.cancelScheduledValues(Math.max(t, duckDown + 0.001));
        } else {
          var v = t < duckHold + DUCK.UP ? DUCK.LEVEL + (1 - DUCK.LEVEL) * (t - duckHold) / DUCK.UP : 1;
          g.cancelScheduledValues(t);
          g.setValueAtTime(v, t);
          duckDown = t + DUCK.DOWN;
          g.linearRampToValueAtTime(DUCK.LEVEL, duckDown);
        }
        duckHold = Math.max(t + keep + DUCK.HOLD, duckDown);
        g.setValueAtTime(DUCK.LEVEL, duckHold);
        g.linearRampToValueAtTime(1, duckHold + DUCK.UP);
      } catch (e) {
        // Horloge ou nœud refusé (contexte fermé) : la musique reste à son niveau, rien de plus.
      }
    }
    // Recopie défensive : le noyau a déjà contrôlé sound (H7), mais ce son peut servir hors d'une manche.
    function setSound(spec) {
      recipes = Object.create(null);
      fileOf = Object.create(null);
      phaseFile = Object.create(null);
      loopOf = Object.create(null);
      if (!isObj(spec)) return;
      var rec = isObj(spec.recipes) ? spec.recipes : {};
      Object.keys(rec).forEach(function (name) {
        var list = rec[name];
        if (!SOUND.NAME.test(name) || !Array.isArray(list) || list.length > SOUND.LAYERS || !list.every(soundLayerOk)) return;
        recipes[name] = list.map(function (l) { return l.slice(); });
      });
      var files = isObj(spec.files) ? spec.files : {};
      Object.keys(files).forEach(function (name) {
        if (SOUND.NAME.test(name) && typeof files[name] === 'string' && SOUND.FILE.test(files[name])) fileOf[name] = files[name];
      });
      var music = isObj(spec.music) ? spec.music : {};
      SOUND.PHASES.forEach(function (ph) {
        if (typeof music[ph] === 'string' && SOUND.FILE.test(music[ph])) phaseFile[ph] = music[ph];
      });
      // v1.9 : reprise tenue par fichier (deux phases qui partagent un fichier partagent sa boucle, la première gagne).
      var loops = isObj(spec.loops) ? spec.loops : {};
      SOUND.PHASES.forEach(function (ph) {
        var l = loops[ph];
        if (phaseFile[ph] === undefined || loopOf[phaseFile[ph]] !== undefined || !Array.isArray(l) || l.length !== 2) return;
        if (isNum(l[0]) && isNum(l[1]) && l[0] >= 0 && l[1] <= SOUND.LOOP.END && l[1] - l[0] >= SOUND.LOOP.MIN) loopOf[phaseFile[ph]] = [l[0], l[1]];
      });
      // v1.10 (H2) : priorités par nom, entiers de 1 à 5 ; le reste est ignoré (3 par défaut).
      prioOf = Object.create(null);
      var prio = isObj(spec.prio) ? spec.prio : {};
      Object.keys(prio).forEach(function (name) {
        if (SOUND.NAME.test(name) && isInt(prio[name]) && prio[name] >= PRIO.MIN && prio[name] <= PRIO.MAX) prioOf[name] = prio[name];
      });
      if (track) refreshTrack();
    }

    /*
     * v1.10 (Q1-9, Q1-10) : opts, facultatif, est un nom de bus ('ui' pour l'interface de l'écran) ou un objet
     * { bus, prio, rate, gain, force } ; rate et gain sont la variation tirée par le noyau (1 sans variation). Bornes
     * de H2 sur l'horloge du contexte : réarmement de VOICES.REARM_MS par nom (le nouveau départ tombe), VOICES.PER_NAME
     * voix par nom (la plus ancienne part), VOICE_TOTAL en tout (la plus basse priorité part, et le nouveau son tombe
     * s'il est lui-même le plus bas). force : le noyau a déjà compté 8 sons dans la seconde ; le son ne passe qu'en
     * coupant une voix de priorité plus basse. Rend vrai si le son part.
     */
    function play(name, step, opts) {
      if (muted || typeof name !== 'string') return false;
      // v1.8 : fichier décodé, puis recette du jeu, puis son commun ; un fichier pas encore décodé laisse place au
      // son commun du même nom, ou au silence pour un nom propre au jeu.
      var buf = fileOf[name] !== undefined ? buffers[fileOf[name]] : undefined;
      var own = recipes[name];
      var common = Object.prototype.hasOwnProperty.call(SOUNDS, name);
      if (!buf && !own && !common) return false;
      if (!ensure()) return false;
      wake();
      // Un son programmé sur un contexte suspendu partirait en rafale au réveil : on le laisse tomber.
      if (ctx.state !== 'running') return false;
      var o = typeof opts === 'string' ? { bus: opts } : isObj(opts) ? opts : {};
      var to = BUSES.indexOf(o.bus) >= 0 ? o.bus : 'sfx';
      var prio = isInt(o.prio) && o.prio >= PRIO.MIN && o.prio <= PRIO.MAX ? o.prio :
        prioOf[name] !== undefined ? prioOf[name] : PRIO.DEFAULT;
      var t = ctx.currentTime;
      voices = voices.filter(function (v) { return v.end > t; });
      if (lastStart[name] !== undefined && t - lastStart[name] < VOICES.REARM_MS / 1000) return false;
      if (o.force === true) {
        var low = weakest(function (v) { return v.prio < prio; });
        if (!low) return false;
        cut(low);
      }
      var same = voices.filter(function (v) { return v.name === name; });
      if (same.length >= VOICES.PER_NAME) cut(same[0]);
      if (voices.length >= VOICE_TOTAL) {
        var weak = weakest(function () { return true; });
        if (weak.prio > prio) return false;
        cut(weak);
      }
      /*
       * Sans step, ou hors des bornes, le son garde sa note de base, comme avant la v1.6. NOTE 2026-12 (v1.13) : un
       * son de place descend jusqu'à −5 demi-tons (fichier lu plus lentement) et monte jusqu'à +24.
       */
      var s = isInt(step) && step >= SFX_SEMIS_MIN && step <= SFX_SEMIS_MAX ? step : 0;
      var rate = isNum(o.rate) ? clamp(o.rate, 1 - VOICES.PITCH, 1 + VOICES.PITCH) : 1;
      var lim = Math.pow(10, VOICES.GAIN_DB / 20);
      var g = ctx.createGain();
      g.gain.value = isNum(o.gain) ? clamp(o.gain, 1 / lim, lim) : 1;
      g.connect(bus[to]);
      voice = { name: name, prio: prio, start: t, end: t, gain: g, srcs: [] };
      pitch = Math.pow(2, s / 12) * rate;
      try {
        if (buf) playBuffer(buf);
        else if (own) layers(own);
        else SOUNDS[name]();
      } finally { pitch = 1; }
      voices.push(voice);
      voice = null;
      lastStart[name] = t;
      return true;
    }

    return {
      play: play,
      setMuted: function (on) {
        muted = !!on;
        if (master) master.gain.value = muted ? 0 : VOLUME;
        if (box) box.pause(muted);
      },
      // Bloc Habillage (SPEC 16) : 'aucune' ou un nom inconnu arrête la musique ; v1.8 : la musique en fichier aussi.
      music: function (name) {
        if (phaseNow !== null || track) {
          phaseNow = null;
          tense = false;
          dropTrack();
        }
        if (!box && (MUSIC.indexOf(name) < 0 || name === 'aucune' || !ensure())) return;
        if (!box) box = MusicBox(ctx, musicBus, noiseBuf);
        box.level(level);
        box.pause(muted);
        box.theme(name);
      },
      intensity: function (v) {
        level = isNum(v) ? clamp(v, 0, 1) : 0.5;
        if (box) box.level(level);
        // v1.8 : sound.music.tense dès 0,8, retour à play sous 0,6, pour ne pas basculer sans cesse autour du seuil.
        var was = tense;
        if (level >= 0.8) tense = true;
        else if (level < 0.6) tense = false;
        if (tense !== was && phaseNow === 'play') switchTense();
      },
      // v1.8 (H7) : recettes, sons en fichier et musique par phase du jeu ; sans argument valable, plus rien de propre.
      sound: setSound,
      /*
       * Musique en fichier de la phase p ('lobby', 'play', 'tense', 'podium', et 'menu' en v1.9), null pour se taire ;
       * le thème synthétisé s'arrête. Une phase sans fichier déclaré se tait, sauf 'menu' qui garde celui du salon.
       */
      phase: function (p) {
        var next = SOUND.PHASES.indexOf(p) >= 0 ? p : null;
        if (next !== phaseNow) tense = false;
        phaseNow = next;
        if (box) box.theme(null);
        refreshTrack();
      },
      /*
       * Décode un fichier du jeu (ArrayBuffer complet) et le garde sous son nom ; rend une promesse de vrai ou faux.
       * NOTE 2026-11 : decodeAudioData se lit aussi par rappels, seule forme qu'ont les vieux Safari.
       */
      decode: function (file, data) {
        if (typeof file !== 'string' || !SOUND.FILE.test(file)) return Promise.resolve(false);
        if (buffers[file]) return Promise.resolve(true);
        if (decoding[file]) return decoding[file];
        if (!data || typeof data.byteLength !== 'number' || data.byteLength < 1 || !ensure()) return Promise.resolve(false);
        decoding[file] = new Promise(function (resolve) {
          var done = false;
          function ok(buf) {
            if (done) return;
            done = true;
            delete decoding[file];
            if (buf) {
              buffers[file] = buf;
              refreshTrack();
            }
            resolve(!!buf);
          }
          function ko() {
            if (done) return;
            done = true;
            delete decoding[file];
            resolve(false);
          }
          try {
            var p = ctx.decodeAudioData(data, ok, ko);
            if (p && typeof p.then === 'function') p.then(ok, ko);
          } catch (e) {
            ko();
          }
        });
        return decoding[file];
      },
      hasFile: function (file) { return typeof file === 'string' && !!buffers[file]; },
      // v1.10 : appelé par le noyau à chaque a.announce accepté, hold = durée de l'annonce en secondes.
      duck: duck,
      /*
       * v1.10 (Q1-9, PROTOCOL §21.5) : réglage du son de l'écran, { vol: { music, sfx, voice, ui } de 0 à 1, mono,
       * preset: 'tv' | 'cinema' } ; onglet caché (suspend) et retour (resume) ; état du contexte pour la pastille
       * « Touchez pour activer le son » (null sans contexte) ; latences du contexte, en secondes, pour ?net=1.
       */
      setMix: setMix,
      mix: function () {
        return { vol: { music: mix.vol.music, sfx: mix.vol.sfx, voice: mix.vol.voice, ui: mix.vol.ui }, mono: mix.mono, preset: mix.preset };
      },
      /*
       * suspend() : onglet caché (v1.10), levé par resume() seul. suspend(true) : le dernier téléphone est parti
       * (v1.13, Q4-2, PROTOCOL 22.5), pour ne plus tenir la carte son d'un écran oublié ; suspend(false) ou un geste
       * le lève. resume() ne lève pas idle : un onglet qui revient sans téléphone reste muet.
       */
      suspend: function (on) {
        if (on === false) {
          idle = false;
          if (ctx) wake();
          return;
        }
        if (on === true) idle = true;
        else held = true;
        if (!ctx || ctx.state !== 'running' || typeof ctx.suspend !== 'function') return;
        var p = ctx.suspend();
        if (p && p.catch) p.catch(function () {});
      },
      resume: function () {
        held = false;
        wake();
      },
      state: function () { return ctx ? ctx.state : null; },
      latency: function () {
        return {
          base: ctx && isNum(ctx.baseLatency) ? ctx.baseLatency : null,
          output: ctx && isNum(ctx.outputLatency) ? ctx.outputLatency : null
        };
      },
      // v1.10 (Q1-10) : voix en cours, pour les tests et ?net=1 (copie : nom, priorité, départ).
      voices: function () {
        var t = ctx ? ctx.currentTime : 0;
        return voices.filter(function (v) { return v.end > t; }).map(function (v) { return { name: v.name, prio: v.prio, start: v.start }; });
      }
    };
  }

  var HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
  var MAX_SCORE = 999999;
  var MAX_NAME = 12;
  // G4 : aucun texte affiché moins d'une seconde, les popups comprises.
  var POPUP_FRAMES = 60;
  var POPUP_RISE = 14;
  var PARTICLE_GRAVITY = 60;
  // Quatre messages par seconde et par téléphone au plus ; le même texte n'est pas renvoyé avant 2 secondes.
  var TELL_GAP = 15;
  var TELL_REPEAT = 105;
  var HUD_CHRONO = 34;
  // v1.10 (Q1-4) : hauteur du contenu du bandeau, 14 en rendu pixel comme en rendu plat (où il est posé dans la zone sûre).
  var HUD_H = 14;
  var HUD_LINE = '#1e1e30';
  var TURN_BAR_H = 2;
  // PROTOCOL 10.3 : au-delà de 4 joueurs, pseudo empilé sur le score ; 8 lettres tiennent à 8 joueurs.
  var HUD_INLINE_MAX = 4;
  var HUD_SHORT_NAME = 5;
  var HUD_TINY_NAME = 8;
  // SPEC B6 : g.tag montre 8 lettres au plus, sur un fond sombre translucide qui le garde lisible sur tout terrain.
  // NOTE 2026-11 : opacité par surface.alpha et non couleur rgba, que ni l'image privée ni les aperçus ne savent lire.
  var TAG_CHARS = 8;
  var TAG_BACK_ALPHA = 0.6;
  /*
   * v1.15 (F23, PROTOCOL 27.1) : g.vitals. Au-delà de PIPS points, une jauge : 9 cœurs et plus ne se comptent plus d'un
   * coup d'œil et sortiraient de la case d'une grille. SIZE : rayon d'un cœur, en pixels logiques.
   */
  var VITALS = Object.freeze({ PIPS: 8, MAX: 999, SIZE: Object.freeze([1.5, 12]), SIZE_DEFAULT: 3 });
  // Cœur de rayon 1 centré sur (0, 0) : courbe classique (16 sin³ t, 13 cos t - 5 cos 2t - 2 cos 3t - cos 4t), 20 points.
  var HEART_UNIT = (function () {
    var pts = [];
    for (var i = 0; i < 20; i++) {
      var t = i / 20 * 2 * Math.PI;
      var hx = 16 * Math.pow(Math.sin(t), 3);
      var hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push([hx / 16, (hy - 2.5) / 16]);
    }
    return pts;
  })();

  /*
   * Saisie sur le téléphone (SPEC 17, PROTOCOL 13.1). Bornes d'une demande : longueur permise de la réponse
   * (MIN à MAX), longueur de la consigne (TEXT), demandes par joueur et par manche (PER_ROUND, règle R2), délai
   * de réponse d'un robot en pas (BOT_STEPS, 1,5 s) et ses phrases par défaut. BOT_LINES compte 8 phrases G1,
   * dont deux de 4 caractères au plus : il en existe toujours une qui tient dans le max d'une demande.
   * Le relais lit MAX ici pour couper ce qu'un téléphone envoie, comme PHONE.MAX_CHARS.
   */
  var ASK = Object.freeze({
    MIN: 4, MAX: 40, TEXT: 20, PER_ROUND: 10, BOT_STEPS: 90,
    BOT_LINES: Object.freeze(['BIP', 'JE PASSE', 'ROBOT 1, HUMAINS 0', 'AUCUNE IDEE !', '42', "C'EST PAS FAUX",
      'ERREUR 404 : BLAGUE ABSENTE', 'MES CIRCUITS ONT RI'])
  });
  // R1 : un jeu qui ne donne aucune consigne lisible n'affiche pas pour autant un champ muet sur le téléphone.
  var ASK_DEFAULT_TEXT = 'TA REPONSE ?';
  // Une réponse brute est coupée avant nettoyage : le relais n'en laisse passer que 120 caractères, le reste est du bruit.
  var ASK_RAW_MAX = 160;

  /*
   * Réponse telle que le jeu la lira : caractères de G1, espaces réduites à une seule, bords rognés, coupée à max.
   * Rend '' pour ce qui n'est pas une chaîne ou ne contient rien de lisible. Le même nettoyage vaut pour un
   * téléphone, un robot et le validateur : une réponse ne dépend jamais de qui l'a écrite.
   */
  function tidyAnswer(value, max) {
    if (typeof value !== 'string') return '';
    var src = cleanText(value.slice(0, ASK_RAW_MAX)).text;
    var out = '';
    var gap = false;
    for (var i = 0; i < src.length; i++) {
      var c = src.charAt(i);
      if (c === ' ') { gap = out.length > 0; continue; }
      if (gap) { out += ' '; gap = false; }
      out += c;
    }
    // La coupe peut tomber juste après une espace : les bords sont rognés une seconde fois.
    return out.slice(0, max).trim();
  }

  /*
   * Écran privé du téléphone (SPEC 13, PROTOCOL 9.2). Une image privée est une chaîne JSON compacte :
   * la liste des opérations de surface enregistrées pendant phone(), textes gardés entiers. Le format
   * n'est connu que d'ici : PhoneRecorder l'écrit, paintPhone le relit ; personne d'autre ne le lit.
   */
  var PHONE = Object.freeze({ W: 160, H: 90, EVERY: 6, MAX_OPS: 150, MAX_CHARS: 6000 });
  // Une lettre par opération : l'image doit tenir dans un message du relais.
  var OP = Object.freeze({
    clear: 'k', rect: 'r', frame: 'f', circle: 'c', ring: 'o', line: 'l', poly: 'p', alpha: 'a', glow: 'h', text: 't'
  });

  /*
   * Surface d'enregistrement : même interface que les surfaces du noyau, mais elle note les opérations
   * au lieu de tramer. Les coordonnées sont arrondies comme le font CanvasSurface et pixel-surface.js,
   * sauf celles des polygones, tramés tels quels par les deux surfaces.
   */
  // Bloc Rendu plat : PhoneRecorder(true) garde les nombres (au centième) et reçoit par op() les opérations du g plat.
  function PhoneRecorder(flat) {
    var ops = [];
    function rounded(op, nums) {
      for (var i = 0; i < nums.length; i++) op.push(flat ? flatNum(nums[i]) : Math.round(nums[i]));
      return op;
    }
    return {
      flat: !!flat,
      serial: 0,
      op: function (o) { ops.push(o); },
      begin: function () { ops = []; this.serial++; },
      end: function () {},
      // Pas de tremblement sur l'écran privé : le décalage ne s'enregistre pas.
      offset: function () {},
      alpha: function (v) { ops.push([OP.alpha, v]); },
      glow: function (on) { ops.push([OP.glow, on ? 1 : 0]); },
      clear: function (css) { ops.push([OP.clear, css]); },
      rect: function (x, y, w, h, css) { ops.push(rounded([OP.rect], [x, y, w, h]).concat(css)); },
      frame: function (x, y, w, h, css) { ops.push(rounded([OP.frame], [x, y, w, h]).concat(css)); },
      circle: function (x, y, r, css) { ops.push(rounded([OP.circle], [x, y, r]).concat(css)); },
      ring: function (x, y, r, css) { ops.push(rounded([OP.ring], [x, y, r]).concat(css)); },
      line: function (x1, y1, x2, y2, css) { ops.push(rounded([OP.line], [x1, y1, x2, y2]).concat(css)); },
      poly: function (points, css) {
        ops.push([OP.poly, points.map(function (pt) { return [pt[0], pt[1]]; }), css]);
      },
      text: function (str, x, y, css, size) { ops.push([OP.text, x, y, size, str, css]); },
      count: function () { return ops.length; },
      /*
       * Image de ce qui a été enregistré, coupée par la fin si elle dépasse MAX_CHARS (N2).
       * Rien d'enregistré donne '' : le téléphone retire son panneau, comme en fin de manche.
       */
      image: function () {
        var pieces = ops.map(function (op) { return JSON.stringify(op); });
        var total = 2 + pieces.reduce(function (sum, p) { return sum + p.length + 1; }, 0) - (pieces.length > 0 ? 1 : 0);
        var cut = false;
        while (total > PHONE.MAX_CHARS && pieces.length > 0) {
          total -= pieces.pop().length + (pieces.length > 0 ? 1 : 0);
          cut = true;
        }
        return { pic: pieces.length === 0 ? '' : '[' + pieces.join(',') + ']', cut: cut };
      }
    };
  }

  /*
   * L'image arrive du réseau sur le téléphone : chaque valeur est revérifiée avant de toucher la surface.
   * Les coordonnées sont bornées à PHONE_COORD_MAX : une ligne de dix milliards de pixels figerait le
   * tramage, alors qu'aucun dessin utile de 160 x 90 ne s'en approche.
   */
  var PHONE_COORD_MAX = 1000;
  var POLY_MAX_POINTS = 64;
  // Nombre de coordonnées des opérations de forme simples, suivies de leur couleur.
  var OP_NUMBERS = { r: 4, f: 4, c: 3, o: 3, l: 4 };
  function coord(v) {
    return isNum(v) ? clamp(v, -PHONE_COORD_MAX, PHONE_COORD_MAX) : null;
  }
  function coords(op, from, count) {
    var out = [];
    for (var i = from; i < from + count; i++) {
      var v = coord(op[i]);
      if (v === null) return null;
      out.push(v);
    }
    return out;
  }
  function cssOf(v) {
    return typeof v === 'string' && HEX_COLOR.test(v) ? v : null;
  }
  function paintPolyOp(surface, op) {
    var pts = op[1];
    var css = cssOf(op[2]);
    if (!Array.isArray(pts) || pts.length < 3 || pts.length > POLY_MAX_POINTS || css === null) return;
    var clean = [];
    for (var i = 0; i < pts.length; i++) {
      var xy = Array.isArray(pts[i]) ? coords(pts[i], 0, 2) : null;
      if (xy === null) return;
      clean.push(xy);
    }
    surface.poly(clean, css);
  }
  function paintTextOp(surface, op) {
    var xy = coords(op, 1, 2);
    var size = op[3] === 2 || op[3] === 3 ? op[3] : 1;
    var css = cssOf(op[5]);
    if (xy === null || typeof op[4] !== 'string' || css === null) return;
    paintText(surface, cleanText(op[4]).text.slice(0, 64), Math.round(xy[0]), Math.round(xy[1]), css, size);
  }
  // Une opération mal formée est sautée : le reste de l'image reste lisible.
  function paintOp(surface, op) {
    if (!Array.isArray(op)) return;
    var code = op[0];
    var nums = typeof code === 'string' && Object.prototype.hasOwnProperty.call(OP_NUMBERS, code) ? OP_NUMBERS[code] : 0;
    if (nums > 0) {
      var v = coords(op, 1, nums);
      var css = cssOf(op[1 + nums]);
      if (v === null || css === null) return;
      if (code === OP.rect) surface.rect(v[0], v[1], v[2], v[3], css);
      else if (code === OP.frame) surface.frame(v[0], v[1], v[2], v[3], css);
      else if (code === OP.circle) surface.circle(v[0], v[1], v[2], css);
      else if (code === OP.ring) surface.ring(v[0], v[1], v[2], css);
      else surface.line(v[0], v[1], v[2], v[3], css);
    } else if (code === OP.clear) {
      if (cssOf(op[1]) !== null) surface.clear(op[1]);
    } else if (code === OP.alpha) {
      surface.alpha(isNum(op[1]) ? clamp(op[1], 0, 1) : 1);
    } else if (code === OP.glow) {
      surface.glow(op[1] === 1);
    } else if (code === OP.poly) {
      paintPolyOp(surface, op);
    } else if (code === OP.text) {
      paintTextOp(surface, op);
    }
  }

  /*
   * Redessine une image privée sur n'importe quelle surface du noyau (sur le téléphone :
   * CanvasSurface(canvas, PHONE.W, PHONE.H)). Rend false, sans rien dessiner, pour une image
   * vide ou illisible : le téléphone retire alors son panneau.
   * Bloc Rendu plat : une surface qui sait fill (FlatCanvasSurface, rendue par surfaceFor) rejoue par le g plat.
   */
  function paintPhone(surface, image) {
    if (typeof image !== 'string' || image.length === 0 || image.length > PHONE.MAX_CHARS) return false;
    var ops;
    try { ops = JSON.parse(image); } catch (e) { return false; }
    if (!Array.isArray(ops)) return false;
    if (typeof surface.fill === 'function') return paintFlatPhone(surface, ops);
    surface.begin();
    for (var i = 0; i < ops.length; i++) paintOp(surface, ops[i]);
    surface.alpha(1);
    surface.glow(false);
    surface.end();
    return true;
  }

  /* ===== Habillage, styles et contrôle Q1 (SPEC 16, PROTOCOL 11.1 ; agent noyau-habillage) : début du bloc =====
   * Un style donne une valeur à chaque nom de palette, huit couleurs de joueurs, l'allure du bandeau, le halo et
   * une texture de fond peinte sous le jeu après g.clear('bg'). Le jeu écrit toujours 'pink' ou 'cyan'.
   * Styles clairs (pastel, papier) : 'white' reste l'encre la plus contrastée et 'black' le ton du fond, pour
   * qu'un texte 'white' sur 'bg' et un texte 'black' dans un cadre 'white' restent lisibles partout.
   */
  var PALETTE_KEYS = ['bg', 'panel', 'white', 'gray', 'black', 'pink', 'cyan', 'green', 'yellow', 'orange', 'purple', 'red', 'blue'];
  var MUSIC = ['fete', 'arcade', 'aventure', 'tension', 'mystere', 'course', 'zen', 'epique', 'plage', 'nuit', 'aucune'];
  var IMAGE_NAME = /^[a-z0-9-]{2,16}$/;
  var MAX_IMAGES = 8;
  var DEFAULT_STYLE = 'neon';

  // hex : les treize valeurs dans l'ordre de PALETTE_KEYS ; texture : [genre, couleur, opacité] ou null.
  function look(label, music, hex, players, glow, hudBg, hudLine, texture) {
    var palette = {};
    hex.split(' ').forEach(function (v, i) { palette[PALETTE_KEYS[i]] = v; });
    return Object.freeze({
      label: label, palette: Object.freeze(palette), players: Object.freeze(players.split(' ')), music: music,
      effects: Object.freeze({
        glow: glow, hud: Object.freeze({ bg: hudBg, line: hudLine }),
        texture: texture ? Object.freeze({ kind: texture[0], color: texture[1], alpha: texture[2] }) : null
      })
    });
  }

  // NOTE 2026-11 : neon reprend PALETTE et PLAYER_COLORS tels quels : un jeu sans style rend les mêmes pixels qu'en 2.2.1.
  // NOTE 2026-11 : dans chaque style, la couleur de rang i reste de la famille de PLAYER_COLORS[i] (vert, rose, cyan,
  // jaune, orange, violet, puis rouge au rang 7) : le salon et le téléphone annoncent « VERT » à celui que le jeu dessine
  // en vert (B6). Seul le rang 6 change de teinte (bleu, plus distinct que la menthe) ; scripts/test-style.js le contrôle.
  var STYLES = Object.freeze({
    neon: look('Néon', 'arcade', PALETTE_KEYS.map(function (k) { return PALETTE[k]; }).join(' '),
      PLAYER_COLORS.join(' '), true, PALETTE.panel, '#1e1e30', null),
    console: look('Console 8 bits', 'arcade',
      '#1d2b53 #0e1733 #fff1e8 #83769c #000000 #ff77a8 #29d8ff #00e436 #ffec27 #ffa300 #b77bff #ff004d #4f7bff',
      '#00e436 #ff77a8 #29d8ff #ffec27 #ffa300 #c9a2ff #ffccaa #ff004d', false, '#000000', '#ff004d',
      ['scanlines', '#000000', 0.22]),
    pastel: look('Pastel', 'fete',
      '#fdf0f6 #f2dce9 #3b2550 #a48fb4 #fffafd #e5578c #2aa3b8 #3fa55b #cf8f00 #ee7a3e #9a6ad6 #e0384f #4a7fe0',
      '#24874a #e0457f #1a7a99 #a87400 #c44d12 #8a5bd0 #3f63d8 #b8283c', false, '#f2dce9', '#e5578c',
      ['grain', '#e5578c', 0.18]),
    craie: look('Craie', 'mystere',
      '#24352d #1a2721 #f2f0e6 #8a9a8f #111a15 #f4a6c0 #9fe3e8 #b5e8a0 #f7e48c #f6b98a #c9b2ec #f08b8b #9fbcf2',
      '#9be37a #f78fb3 #7fd8e6 #f5dc6a #f5a462 #b89cf0 #6f94ff #ef6f6f', false, '#1a2721', '#6b5440',
      ['grain', '#f2f0e6', 0.16]),
    synthwave: look('Synthwave', 'nuit',
      '#1a0b2e #2a1248 #fdf3ff #7a5f9a #0a0414 #ff3cac #2de2e6 #3cff9e #ffd319 #ff8a3d #b967ff #ff2a6d #4d7cff',
      '#3cff9e #ff3cac #2de2e6 #ffd319 #ff8a3d #b967ff #7aa2ff #ff2a6d', true, '#2a1248', '#ff3cac',
      ['grid', '#ff3cac', 0.22]),
    glace: look('Glace', 'mystere',
      '#0b1e2d #12304a #f0fbff #6f8fa6 #050d14 #ff8fc8 #7df9ff #7dffc4 #fff3a0 #ffb37a #b8a6ff #ff6b81 #4fa8ff',
      '#7dffc4 #ff8fc8 #7df9ff #fff3a0 #ffb37a #b8a6ff #4fa8ff #ff6b81', true, '#12304a', '#7df9ff',
      ['stars', '#f0fbff', 0.35]),
    jungle: look('Jungle', 'aventure',
      '#0f2416 #173a22 #f4ffe8 #6e8f6a #07120a #ff6fa5 #4fe0d0 #8be04e #ffd23f #ff8c2e #c07cff #ff4d3d #4aa3ff',
      '#8be04e #ff6fa5 #4fe0d0 #ffd23f #ff8c2e #c07cff #4aa3ff #ff4d3d', false, '#173a22', '#8be04e',
      ['grain', '#8be04e', 0.2]),
    cosmos: look('Cosmos', 'epique',
      '#07061a #12103a #f5f3ff #6c6a9c #000000 #ff5ec4 #5ef0ff #5effa0 #ffe45e #ff9a5e #a77bff #ff4f6a #5e8bff',
      '#5effa0 #ff5ec4 #5ef0ff #ffe45e #ff9a5e #a77bff #5e8bff #ff4f6a', true, '#12103a', '#a77bff',
      ['stars', '#f5f3ff', 0.6]),
    desert: look('Désert', 'aventure',
      '#33190f #4a2615 #fff4e0 #9c7f63 #140b06 #ff7aa2 #4fd6c8 #a8d65a #ffcc4d #ff8a3d #c38bff #e8453c #5aa0e8',
      '#a8d65a #ff7aa2 #4fd6c8 #ffcc4d #ff8a3d #c38bff #5aa0e8 #ff5a4a', false, '#4a2615', '#ffcc4d',
      ['grain', '#ffcc4d', 0.18]),
    papier: look('Papier', 'zen',
      '#f4ecd8 #e6dcc3 #2b2620 #9a8f7a #fffdf6 #d6336c #1c8ea0 #3a8f3a #c08a00 #d9601f #7048b8 #c42b2b #2f5fc4',
      '#2e7a2e #d6336c #16748a #8f6200 #b84f14 #7048b8 #2f5fc4 #c42b2b', false, '#e6dcc3', '#2b2620',
      ['grain', '#2b2620', 0.14])
  });

  // Q1 : style et musique dans leurs listes, 8 noms d'images au plus, au bon format, sans doublon.
  function checkHabillage(def) {
    if (def.style !== undefined && !Object.prototype.hasOwnProperty.call(STYLES, def.style)) {
      throw DefError('Q1', 'style inconnu : ' + String(def.style).slice(0, 20) + ' (attendu : ' + Object.keys(STYLES).join(', ') + ')');
    }
    if (def.music !== undefined && MUSIC.indexOf(def.music) < 0) {
      throw DefError('Q1', 'music inconnue : ' + String(def.music).slice(0, 20) + ' (attendu : ' + MUSIC.join(', ') + ')');
    }
    if (def.images === undefined) return;
    if (!Array.isArray(def.images) || def.images.length > MAX_IMAGES) throw DefError('Q1', 'images : un tableau de 8 noms au plus');
    def.images.forEach(function (name, i) {
      if (typeof name !== 'string' || !IMAGE_NAME.test(name)) throw DefError('Q1', "nom d'image hors format : " + String(name).slice(0, 20));
      if (def.images.indexOf(name) !== i) throw DefError('Q1', "nom d'image en double : " + name);
    });
  }

  // PROTOCOL 11.1 : le choix de l'organisateur (cfg.style) l'emporte ; une valeur inconnue retombe sur celle du jeu.
  function styleOf(cfg, def) {
    var own = Object.prototype.hasOwnProperty;
    // NOTE 2026-11 (v1.8) : un jeu plat a sa palette et son theme ; le style choisi au salon y changeait encore le
    // bandeau et les couleurs des joueurs. Il est désormais sans effet : le néon de base, comme sans style.
    if (def.render === 'flat') return STYLES[DEFAULT_STYLE];
    if (typeof cfg.style === 'string' && own.call(STYLES, cfg.style)) return STYLES[cfg.style];
    return STYLES[typeof def.style === 'string' && own.call(STYLES, def.style) ? def.style : DEFAULT_STYLE];
  }

  // Une couleur d'hôte de la v2.2.1 (celles du néon) se traduit dans le style : qui est qui reste juste sans l'hôte.
  function playerColor(style, given, i) {
    if (typeof given !== 'string' || !HEX_COLOR.test(given)) return style.players[i % 8];
    var j = PLAYER_COLORS.indexOf(given.toLowerCase());
    return j >= 0 ? style.players[j] : given.toLowerCase();
  }

  /*
   * Images importées en pixel art (SPEC 16, PROTOCOL 11.1). NOTE 2026-11 : le navigateur les ramène à PALETTE
   * (web/js/tunnel-images.js), donc aux couleurs du néon ; dans un autre style, elles restaient néon au milieu d'un
   * jeu recoloré. Au dessin, chaque couleur de PALETTE prend la valeur du même nom dans le style. Table en entiers
   * 0xrrggbb ; null quand le style ne change aucune couleur (néon) : l'image se peint alors telle quelle.
   */
  function imageSwap(style) {
    var swap = null;
    Object.keys(PALETTE).forEach(function (name) {
      var to = style.palette[name];
      if (typeof to !== 'string' || !HEX_COLOR.test(to) || to.toLowerCase() === PALETTE[name]) return;
      if (swap === null) swap = Object.create(null);
      swap[parseInt(PALETTE[name].slice(1), 16)] = parseInt(to.slice(1), 16);
    });
    return swap;
  }

  // Recolore en place les pixels visibles dont la couleur est dans la table ; hors palette ou transparent : intact.
  function swapPixels(px, swap) {
    for (var i = 0; i + 3 < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      var to = swap[(px[i] << 16) | (px[i + 1] << 8) | px[i + 2]];
      if (to === undefined) continue;
      px[i] = to >> 16;
      px[i + 1] = (to >> 8) & 255;
      px[i + 2] = to & 255;
    }
  }

  /*
   * Copie recolorée d'une image décodée, au format que sait peindre la surface : { w, h, rgba } pour la surface
   * logicielle (Node), un canvas à part dans le navigateur. La source n'est jamais modifiée. null quand la copie est
   * impossible (ni tableau ni document, canvas illisible) : l'image garde ses couleurs plutôt que de disparaître.
   */
  function swappedImage(img, swap) {
    var data = img.data;
    try {
      if (data.rgba && isInt(data.rgba.length)) {
        var rgba = new Uint8Array(data.rgba);
        swapPixels(rgba, swap);
        return { mode: img.mode, w: img.w, h: img.h, data: { w: data.w, h: data.h, rgba: rgba } };
      }
      var w = data.naturalWidth || data.width;
      var h = data.naturalHeight || data.height;
      var doc = root.document;
      if (!doc || typeof doc.createElement !== 'function' || !isInt(w) || !isInt(h) || w < 1 || h < 1) return null;
      var canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(data, 0, 0, w, h);
      var pic = ctx.getImageData(0, 0, w, h);
      swapPixels(pic.data, swap);
      ctx.putImageData(pic, 0, 0);
      return { mode: img.mode, w: img.w, h: img.h, data: canvas };
    } catch (e) {
      return null;
    }
  }

  /*
   * Musique (SPEC 16) : un séquenceur à trois voix (basse, mélodie, batterie) joue des motifs écrits en données.
   * Motifs en degrés de la gamme (0 à 9 puis a à f, au-delà de la gamme on monte d'une octave ; « . » silence) ;
   * batterie : k grosse caisse, s caisse claire, h charleston. Chaque motif boucle sur sa propre longueur.
   */
  var MAJOR = [0, 2, 4, 5, 7, 9, 11];
  var MINOR = [0, 2, 3, 5, 7, 8, 10];
  var PENTA = [0, 2, 4, 7, 9];
  var THEMES = Object.freeze({
    fete: { bpm: 124, root: 60, scale: MAJOR, lead: 'square', bass: 'square',
      b: '0.7.0.7.3.a.3.a.4.b.4.b.0.7.0.7.', m: '7.9.b.9.a.9.a.c.b.9.8.b.e...7...', d: 'k.h.s.h.k.h.s.hh' },
    arcade: { bpm: 140, root: 62, scale: MAJOR, lead: 'square', bass: 'triangle',
      b: '0.0.7.0.5.5.c.5.3.3.a.3.4.4.b.4.', m: '7b9b7b9bc9e9c9e9a7c7a7c7b8d8b8db', d: 'k.hhs.hhk.hhs.hs' },
    aventure: { bpm: 112, root: 55, scale: [0, 2, 4, 5, 7, 9, 10], lead: 'triangle', bass: 'square',
      b: '0...0.4.6...6.3.3...3.0.4...4...', m: '7...9.b.d...b.a.a...9.7.b...9...', d: 'k...s..kk...s...' },
    tension: { bpm: 132, root: 57, scale: [0, 2, 3, 5, 7, 8, 11], lead: 'sawtooth', bass: 'square',
      b: '0.0.0.0.0.0.0.0.5.5.5.5.4.4.4.4.', m: '7...8...7...6...7...9...a...b...', d: 'k..kk..kk..kk.s.' },
    mystere: { bpm: 92, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], lead: 'triangle', bass: 'triangle',
      b: '0.......0.......3.......2.......', m: '7...a..9....7...b...a..98.......', d: 'k.......h...h...' },
    course: { bpm: 156, root: 64, scale: MINOR, lead: 'sawtooth', bass: 'square',
      b: '07070707070707075c5c5c5c6d6d6d6d', m: '7.7.9.a.b...a.9.c...b.a.d...b...', d: 'k.h.s.h.k.hks.hh' },
    zen: { bpm: 76, root: 60, scale: PENTA, lead: 'sine', bass: 'triangle',
      b: '0.......3.......4.......2.......', m: '5...7.8.7.......9...8.7.6.......', d: '........h.......' },
    epique: { bpm: 100, root: 50, scale: MINOR, lead: 'sawtooth', bass: 'square',
      b: '0.0.0...5.5.5...2.2.2...6.6.4...', m: '7.....9.a...c...b...9...d...b...', d: 'k.kks...k.kks.ss' },
    plage: { bpm: 108, root: 65, scale: PENTA, lead: 'triangle', bass: 'triangle',
      b: '0..0..3.0..0..3.4..4..3.0..0..4.', m: '7.8.9.8.7...5...9.a.9.8.7.......', d: 'k..hs.h.k..hs.hh' },
    nuit: { bpm: 96, root: 57, scale: [0, 3, 5, 7, 10], lead: 'triangle', bass: 'sawtooth',
      b: '0.0.0.0.4.4.4.4.2.2.2.2.3.3.3.3.', m: '5...7...8.7.6...7...6.5.6.......', d: 'k...s...k.k.s...' }
  });
  // La musique passe sous les bruitages ; 150 ms d'avance programmée suffisent à un minuteur de 25 ms.
  var MUSIC_GAIN = 0.3;
  var MUSIC_AHEAD = 0.15;
  var MUSIC_TICK_MS = 25;

  function MusicBox(ctx, out, noiseBuf) {
    var bus = ctx.createGain();
    bus.gain.value = MUSIC_GAIN;
    bus.connect(out);
    var theme = null, step = 0, nextAt = 0, level = 0.5, paused = false, timer = null;

    function pitch(ch, base) {
      var d = parseInt(ch, 16);
      var len = theme.scale.length;
      return 440 * Math.pow(2, (base + theme.scale[d % len] + 12 * Math.floor(d / len) - 69) / 12);
    }
    // Attaque de 5 ms puis extinction exponentielle : une note qui naît ou meurt à zéro ne claque pas.
    function envelope(at, dur, vol) {
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(vol, at + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      env.connect(bus);
      return env;
    }
    function voice(type, f0, f1, at, dur, vol) {
      var osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, at);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, at + dur);
      osc.connect(envelope(at, dur, vol));
      osc.start(at);
      osc.stop(at + dur + 0.02);
    }
    function drum(kind, at) {
      if (kind === 'k') { voice('sine', 140, 45, at, 0.14, 0.5); return; }
      var src = ctx.createBufferSource();
      var f = ctx.createBiquadFilter();
      src.buffer = noiseBuf;
      f.type = kind === 's' ? 'bandpass' : 'highpass';
      f.frequency.value = kind === 's' ? 1800 : 7000;
      src.connect(f);
      f.connect(envelope(at, kind === 's' ? 0.12 : 0.03, kind === 's' ? 0.25 : 0.1));
      src.start(at);
      src.stop(at + 0.15);
    }
    // L'intensité ajoute des couches : caisse claire dès 0,2, charleston dès 0,4, mélodie doublée à l'octave dès 0,8.
    function playStep(at, dur) {
      var b = theme.b[step % theme.b.length], m = theme.m[step % theme.m.length], d = theme.d[step % theme.d.length];
      if (b !== '.') voice(theme.bass, pitch(b, theme.root - 24), pitch(b, theme.root - 24), at, dur * 1.8, 0.16);
      if (m !== '.') voice(theme.lead, pitch(m, theme.root), pitch(m, theme.root), at, dur * 1.6, 0.07);
      if (m !== '.' && level >= 0.8) voice(theme.lead, pitch(m, theme.root + 12), pitch(m, theme.root + 12), at, dur, 0.03);
      if (d === 'k' || (d === 's' && level >= 0.2) || (d === 'h' && level >= 0.4)) drum(d, at);
    }
    function tick() {
      if (!theme || paused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      // Après une pause ou un onglet ralenti, on repart d'ici au lieu de rattraper les notes manquées en rafale.
      if (nextAt < now) nextAt = now + 0.02;
      var dur = 60 / (theme.bpm * (0.88 + 0.3 * level)) / 4;
      while (nextAt < now + MUSIC_AHEAD) { playStep(nextAt, dur); nextAt += dur; step = (step + 1) % 64; }
    }
    return {
      theme: function (name) {
        var th = Object.prototype.hasOwnProperty.call(THEMES, name) ? THEMES[name] : null;
        if (th === theme) return;
        theme = th; step = 0; nextAt = 0;
        if (theme && timer === null && root.setInterval) timer = root.setInterval(tick, MUSIC_TICK_MS);
        if (!theme && timer !== null) { root.clearInterval(timer); timer = null; }
      },
      level: function (v) { level = clamp(v, 0, 1); },
      pause: function (on) { paused = !!on; }
    };
  }
  /* ===== Habillage : fin du bloc ===== */

  function isPaletteName(v) {
    return typeof v === 'string' && Object.prototype.hasOwnProperty.call(PALETTE, v);
  }

  function create(cfg) {
    cfg = cfg || {};
    var def = cfg.def;
    checkDef(def);
    // v1.7 (PROTOCOL 17.2) : la manche joue le mode demandé (un id inconnu prend le mode par défaut). Un jeu sans
    // modes garde son objet de définition tel quel : this, dans ses fonctions, reste le même qu'avant.
    var variantId = variantIdOf(def, cfg.variant);
    if (variantId !== null) def = resolveVariant(def, variantId);
    /*
     * Bloc Habillage (PROTOCOL 11.1) : NOTE 2026-11 : PALETTE est masquée ici par la palette du style. Tout le
     * dessin de la manche (jeu, bandeau, avatars, écran privé) lit donc le style sans autre changement ; en néon,
     * la palette est celle d'origine et chaque pixel reste celui de la 2.2.1.
     */
    var look = styleOf(cfg, def);
    var PALETTE = look.palette;
    var ctl = CONTROLS[def.controls];
    var crowd = def.players.teams !== undefined;
    // Bloc Rendu plat (PROTOCOL 17.1) : la surface plate reçue passe derrière un adaptateur aux appels des surfaces pixel.
    var flatRender = def.render === 'flat';
    // v1.10 (Q1-2) : table de « Couleurs contrastées », remplie plus bas une fois les couleurs des places connues.
    var tint = { map: null };
    var surface = flatRender ? FlatAdapter(cfg.surface || NullSurface(), tint) : cfg.surface || NullSurface();
    /*
     * v1.10 (Q1-4) : NOTE 2026-12 : TOP est masqué ici comme PALETTE. Le bandeau d'un jeu plat pose son contenu dans la
     * zone sûre (HUD_FLAT_TOP) ; a.top, la caméra et les cartes le suivent. Un jeu pixel garde 14 et chaque pixel.
     */
    var TOP = flatRender ? HUD_FLAT_TOP : ArcadianTop;
    /*
     * v1.10 (Q1-5, Q1-8, Q1-19) : réglages de l'écran, hors de l'état ; le miroir et le validateur gardent les valeurs
     * par défaut (motion 1, contrast faux, textScale 1). Changés en manche par k.config.
     */
    var motionNow = 1;
    var contrastOn = false;
    var textScale = 1;
    /*
     * v1.8 (Q5, séparation stricte) : le bandeau d'un jeu plat thémé ne garde rien d'Arcadian : fond panel, filet muted,
     * chrono et barre commune en ink (ink sur bg est contrôlé par Q5, et panel est le fond des cartes de l'écran).
     * NOTE 2026-11 : les pastilles gardent la couleur de chaque joueur (B6) et leur encre sombre, la seule lisible sur
     * ces couleurs vives. Sans theme, les valeurs du style : chaque pixel du bandeau reste celui d'avant.
     */
    var hudTheme = flatRender && def.theme !== undefined ? themeColors(def) : null;
    var HUD_BG = hudTheme ? hudTheme.panel : look.effects.hud.bg;
    var HUD_RULE = hudTheme ? hudTheme.muted : look.effects.hud.line;
    var HUD_INK = hudTheme ? hudTheme.ink : PALETTE.white;
    /*
     * v1.9 : couleurs des places tirées de theme.players à la place de celles du style (PLAYER_COLORS en néon) ; une
     * couleur d'hôte de la v2.2.1 (rang j de PLAYER_COLORS) prend le rang j du jeu, comme dans un style. Sans
     * theme.players, look tel quel : chaque couleur reste celle d'avant. v1.10 (Q1-1) : sauf en rendu plat, où les
     * places prennent SAFE_PLAYER_COLORS (le néon mettait vert et rouge côte à côte, et deux verts).
     */
    var seatLook = themePlayers(def) !== null ? { players: themePlayers(def) } : flatRender ? { players: SAFE_PLAYER_COLORS } : look;
    // v1.10 (SPEC §14, §16) : couleurs des camps, theme.sides, sinon les deux premières places ; jamais le néon d'Arcadian
    // pour un jeu thémé, puisque ses places ont déjà ses couleurs.
    var sideColors = flatRender && isObj(def.theme) && Array.isArray(def.theme.sides) ?
      def.theme.sides.map(function (name) { return def.palette[name].toLowerCase(); }) :
      [playerColor(seatLook, null, 0), playerColor(seatLook, null, 1)];
    var audio = cfg.audio || null;
    var hooks = cfg.hooks || {};
    /*
     * v1.11 (PROTOCOL 22.1) : noyau de ralenti. NOTE 2026-12 : il rejoue un passé déjà joué ; rien n'en sort (ni son,
     * ni musique, ni crochet), sinon le ralenti referait vibrer les téléphones et redonnerait des titres.
     */
    var quietMode = cfg.quiet === true;
    if (quietMode) { audio = null; hooks = {}; }
    var given = Array.isArray(cfg.players) ? cfg.players : [];
    if (given.length < 1) throw DefError('B1', 'une manche demande au moins un joueur');
    if (given.length > (crowd ? 4 : 8)) {
      throw DefError('B1', crowd ? 'quatre équipes au plus' : 'huit joueurs au plus');
    }

    var n = given.length;
    var duration = def.duration;
    var totalFrames = Math.round(duration * FPS);
    var seed = seedToInt(cfg.seed);
    var rng = mulberry32(seed);
    // Flux séparé pour les effets : une gerbe de particules ne doit pas décaler le hasard du jeu.
    var fxRng = mulberry32(seed ^ 0x9E3779B9);
    /*
     * v1.10 (Q1-10) : variation des voix tirée d'un flux à part, et non de fxRng comme l'écrit PROTOCOL §21.2 : fxRng
     * mène les gerbes, et un tirage de plus quand l'écran a du son décalerait ses gerbes de celles du miroir muet.
     * Tiré à chaque a.sfx accepté, son ou pas : aucun écart entre un noyau avec audio et un noyau sans.
     */
    var voiceRng = mulberry32(seed ^ 0x5F3759DF);

    var frame = 0;
    var ended = false;
    var reason = null;
    var endAsked = false;
    var outCounter = 0;
    var state = null;

    // together : phases tous ensemble ouvertes ; togetherRefused : appels de a.together hors du mode mixed (M13).
    var stats = {
      frame: 0, primitives: 0, glows: 0, sfxCount: 0, maxArray: 0, textOverflow: 0, errors: [],
      maxPrimitives: 0, maxGlows: 0, imageHash: 0, together: 0, togetherRefused: 0,
      // v1.6 (PROTOCOL 16.1) : annonces et titres acceptés, lus par le validateur (G8, E15).
      announces: 0, awards: 0
    };
    var faultIndex = {};

    // Un même écart répété 5 000 fois ne produit qu'une ligne, avec un compteur.
    function fault(rule, message) {
      var key = rule + '|' + message;
      var e = faultIndex[key];
      if (e) { e.count++; return; }
      if (stats.errors.length >= LIMITS.errors) return;
      e = { rule: rule, message: message, frame: frame, count: 1 };
      faultIndex[key] = e;
      stats.errors.push(e);
    }

    /*
     * Le jeu ne voit que des identifiants 0..n-1 (SPEC 4). L'hôte, lui, parle en
     * pid de relais, qui peuvent avoir des trous après un départ : extIds fait
     * le lien dans les deux sens.
     */
    var extIds = [];
    var extIndex = Object.create(null);
    // v1.7 : niveau de chaque robot, robots annoncés dans cfg.players, sauvegardes de départ et nouvelles (a.setSave).
    var botLevels = [];
    var givenBots = [];
    var startSaves = [];
    var stakes = [];
    // v1.8 (SPEC 22) : partage de la cagnotte réglé par le chef de partie ; 'rangs' par défaut ou mal formé.
    var potMode = cfg.pot === 'gagnant' ? 'gagnant' : 'rangs';
    var newSaves = [];
    // v1.10 (PROTOCOL 20.7) : camp de chaque place (0 ou 1), rempli plus bas si la partie se joue en camps.
    var sideOf = [];
    var sidesT = 0;
    // P12 : masque des places dont le signe de camp a été dessiné (g.camp, g.tag) ; reste à 0 chacun pour soi.
    stats.campMarks = 0;
    /*
     * v1.10 (Q1-15, SPEC §23.3, PROTOCOL §21.2) : aides de chaque place, cfg.aids = [[cran, masque], ...] dans l'ordre
     * de cfg.players. aidPick[i] = [cran, masque] : cran -1 sans boost ; un cran hors des bornes ou un robot prend le
     * cran par défaut, un masque mal formé 0. Données de départ (begin), reçues à l'identique par le miroir ; dans
     * l'instantané et l'empreinte seulement pour un jeu qui déclare aids.
     */
    var aidsDef = isObj(def.aids) ? def.aids : null;
    var aidSteps = aidsDef !== null && isObj(aidsDef.boost) ? aidsDef.boost.steps.length : 0;
    var aidList = aidsDef !== null && Array.isArray(aidsDef.assist) ? aidsDef.assist : [];
    var aidPick = [];
    function aidOf(raw, bot) {
      var dflt = aidSteps > 0 ? aidsDef.boost.def : -1;
      if (bot || !Array.isArray(raw)) return [dflt, 0];
      var b = aidSteps > 0 && isInt(raw[0]) && raw[0] >= 0 && raw[0] < aidSteps ? raw[0] : dflt;
      var m = isInt(raw[1]) && raw[1] >= 0 && raw[1] < 4 ? raw[1] & ((1 << aidList.length) - 1) : 0;
      return [b, m];
    }
    function aidIds(i) {
      var ids = [];
      for (var k = 0; k < aidList.length; k++) if (aidPick[i][1] & (1 << k)) ids.push(aidList[k].id);
      return Object.freeze(ids);
    }
    // v1.15 (PROTOCOL §28.2) : persos d'un jeu à cast hors foule ; null sinon, et aucun joueur n'a de shape.
    var castN = !crowd && isObj(def.cast) && Array.isArray(def.cast.shapes) ? def.cast.shapes.length : 0;
    var shapeOf = castN > 0 ? castShapes(castN, themePlayers(def), given.map(function (p, i) {
      return playerColor(seatLook, isObj(p) ? p.color : undefined, i);
    }), given) : null;
    var players = given.map(function (p, i) {
      p = isObj(p) ? p : {};
      var ext = p.id === undefined || p.id === null ? i : p.id;
      extIds.push(ext);
      extIndex[String(ext)] = i;
      var name = cleanText(p.name).text.trim().slice(0, MAX_NAME);
      if (name.length === 0) name = crowd ? 'EQUIPE ' + (i + 1) : 'J' + (i + 1);
      var color = playerColor(seatLook, p.color, i);
      var out = { id: i, name: name, color: color };
      if (crowd) out.size = isNum(p.size) && p.size >= 0 ? Math.floor(p.size) : 0;
      /*
       * v1.7 (PROTOCOL 17.4) : bot et level sont des accesseurs non énumérables qui suivent k.addBot. NOTE 2026-11 :
       * un jeu d'avant qui recopie ses joueurs dans s ({ ...p }, JSON) n'en voit rien, son empreinte ne change pas.
       */
      Object.defineProperty(out, 'bot', { get: function () { return bots[i]; } });
      Object.defineProperty(out, 'level', { get: function () { return bots[i] ? botLevels[i] : 0; } });
      givenBots.push(p.bot === true);
      botLevels.push(levelOf(p.level));
      // PROTOCOL 17.5 : sauvegarde de départ, seulement pour un jeu qui déclare save ; robot et invité : null.
      startSaves.push(def.save === true && p.bot !== true ? saveOf(p.save) : null);
      newSaves.push(null);
      /*
       * v1.8 (SPEC 22) : mise suivie dans l'avant-partie, donnée de départ comme la sauvegarde ; 0 sans bets, pour un
       * robot, un invité (sans sauvegarde) ou une valeur mal formée, bornée à bets.max. NOTE 2026-11 : accesseur non
       * énumérable comme bot et level, et hors de snapshot() et hash() : le miroir la reçoit dans le même begin.
       */
      stakes.push(def.bets !== undefined && startSaves[i] !== null && isInt(p.stake) && p.stake > 0 ?
        Math.min(p.stake, betsOf(def.bets).max) : 0);
      Object.defineProperty(out, 'stake', { get: function () { return stakes[i]; } });
      // v1.10 : non énumérable comme bot, -1 chacun pour soi ; la copie d'un joueur par un jeu d'avant n'en voit rien.
      Object.defineProperty(out, 'side', { get: function () { return sidesT > 0 ? sideOf[i] : -1; } });
      // v1.15 : non énumérable comme side, hors de snapshot() et hash() ; absent d'un jeu sans cast et de sa copie.
      if (shapeOf !== null) Object.defineProperty(out, 'shape', { get: function () { return shapeOf[i]; } });
      // v1.10 (Q1-15) : boost (indice du cran, null sans boost) et assist (ids choisis), seulement si le jeu déclare aids.
      aidPick.push(aidOf(Array.isArray(cfg.aids) ? cfg.aids[i] : null, p.bot === true));
      if (aidsDef !== null) {
        Object.defineProperty(out, 'boost', { get: function () { return aidPick[i][0] < 0 ? null : aidPick[i][0]; } });
        Object.defineProperty(out, 'assist', { get: function () { return aidIds(i); } });
      }
      return Object.freeze(out);
    });
    Object.freeze(players);
    /*
     * v1.10 (Q1-2, Q1-5, Q1-8, PROTOCOL §21.2) : réglages de l'écran lus dans cfg au début, puis par k.config en manche.
     * motion de 0 à 1 ; contrast booléen ; textScale 1, 1,5 ou 2 (une autre valeur vaut 1). Jamais dans l'état.
     * « Couleurs contrastées » : rendu plat seulement ; un jeu pixel garde PLAYER_COLORS à l'image, l'hôte change
     * seul ses pastilles.
     */
    function applyConfig(o) {
      if (!isObj(o)) return;
      if (isNum(o.motion)) motionNow = clamp(o.motion, 0, 1);
      // v1.10 (Q1-9) : mélange de l'écran (mix de begin et de { t: 'cfg' }), remis au lecteur ; hors état, jamais au miroir.
      if (isObj(o.mix) && audio && typeof audio.setMix === 'function') audio.setMix(o.mix);
      if (o.textScale !== undefined) textScale = o.textScale === 1.5 || o.textScale === 2 ? o.textScale : 1;
      if (o.contrast !== undefined) {
        contrastOn = o.contrast === true;
        var map = null;
        if (contrastOn && flatRender) {
          map = {};
          for (var ci = 0; ci < players.length; ci++) {
            var from = players[ci].color.toLowerCase();
            // NOTE 2026-12 : rang de la couleur du salon, comme playerColor et comme l'hôte (shown, data.colors) ; par la
            // place, l'écran et les téléphones ne montraient plus la même couleur dès qu'un joueur était parti du salon.
            var sj = isObj(given[ci]) && typeof given[ci].color === 'string' ? PLAYER_COLORS.indexOf(given[ci].color.toLowerCase()) : -1;
            // NOTE 2026-12 (perso) : l'hôte d'un jeu à theme.players envoie la couleur du jeu (COLORS()[c]), pas le néon :
            // son rang dans theme.players est celui que montre l'hôte ; par la place, deux persos de même couleur divergeaient.
            if (sj < 0 && themePlayers(def) !== null) sj = themePlayers(def).indexOf(from);
            var to = SAFE_PLAYER_COLORS[(sj >= 0 ? sj : ci) % 8];
            if (from !== to && !Object.prototype.hasOwnProperty.call(map, from)) map[from] = to;
          }
        }
        tint.map = map;
      }
    }
    applyConfig(cfg);
    /*
     * v1.10 (SPEC §14, P10) : camps admis seulement si le mode déclare la taille t, s'il y a 2t joueurs et t dans chaque
     * camp ; sinon chacun pour soi et un écart P10, pour que l'hôte ne lance jamais une partie aux camps boiteux.
     * Le camp est une donnée de départ (begin), reçue à l'identique par le miroir.
     */
    (function () {
      var t = cfg.sides;
      if (t === undefined || t === null || t === 0) return;
      var sizes = isObj(def.sides) && Array.isArray(def.sides.sizes) ? def.sides.sizes : [];
      var counts = [0, 0];
      var list = given.map(function (p) { return isObj(p) && (p.side === 0 || p.side === 1) ? p.side : -1; });
      list.forEach(function (sd) { if (sd >= 0) counts[sd]++; });
      if (crowd || sizes.indexOf(t) < 0 || n !== 2 * t || counts[0] !== t || counts[1] !== t) {
        fault('P10', 'camps refusés (' + String(t).slice(0, 4) + ' contre ' + String(t).slice(0, 4) + ', ' + n +
          ' joueurs) : la partie se joue chacun pour soi');
        return;
      }
      sidesT = t;
      list.forEach(function (sd) { sideOf.push(sd); });
      // SPEC §22 (X3) : en camps, la cagnotte va au camp gagnant ; le chef ne choisit pas le partage.
      potMode = 'camps';
    })();

    function indexOfExt(pid) {
      var i = extIndex[String(pid)];
      return i === undefined ? -1 : i;
    }

    var latest = [];
    var cur = [];
    var prev = [];
    var latch = [];
    var scores = [];
    var out = [];
    var outOrder = [];
    var conn = [];
    var bots = [];
    var tellLast = [];
    var tellPending = [];
    var tellNext = [];
    // v1.15 : image du message en attente et du dernier envoyé (clé de art.keys ou null).
    var tellArt = [];
    var tellLastArt = [];
    // v1.15 (a.setPlace) : place d'arrivée de chaque joueur, 0 sans place ; placed dès la première place donnée.
    var places = [];
    var placed = false;
    var rumbleNext = [];
    for (var pi = 0; pi < n; pi++) {
      latest.push(neutralInput());
      cur.push(neutralInput());
      prev.push(neutralInput());
      latch.push({ a: false, b: false, c: false, d: false });
      scores.push(0);
      out.push(false);
      outOrder.push(0);
      conn.push(true);
      bots.push(false);
      tellLast.push(null);
      tellPending.push(null);
      tellNext.push(0);
      tellArt.push(null);
      tellLastArt.push(null);
      places.push(0);
      rumbleNext.push(0);
      // v1.7 (PROTOCOL 17.4) : un robot annoncé dans cfg.players l'est dès init, comme après k.addBot.
      if (givenBots[pi]) { bots[pi] = true; }
    }

    // B12 : un identifiant hors de a.players ne plante pas le jeu, il est neutralisé et consigné.
    function pidOf(p, fn) {
      var id = isObj(p) ? p.id : p;
      if (isInt(id) && id >= 0 && id < n) return id;
      fault('B12', fn + ' reçoit un joueur hors de a.players');
      return -1;
    }

    // Sans prototype : une « couleur » nommée constructor ne doit pas ressortir du cache comme une fonction.
    var colorCache = Object.create(null);
    var colorCached = 0;
    // Reprise 24 : les noms de def.palette (jeu plat, F21) valent aussi pour a.announce, a.popup, a.burst et le g pixel,
    // lus d'abord, comme dans le g plat.
    var ownColors = isObj(def.palette) ? def.palette : null;
    function colorOf(c, fallback) {
      var hit = typeof c === 'string' ? colorCache[c] : undefined;
      if (hit !== undefined) return hit;
      var css = ownColors !== null && typeof c === 'string' && Object.prototype.hasOwnProperty.call(ownColors, c) &&
        HEX_COLOR.test(ownColors[c]) ? ownColors[c].toLowerCase() :
        isPaletteName(c) ? PALETTE[c] : typeof c === 'string' && HEX_COLOR.test(c) ? c.toLowerCase() : null;
      if (css === null) {
        fault('F5', 'couleur inconnue : ' + String(c).slice(0, 16));
        return PALETTE[fallback];
      }
      // Un jeu qui calcule ses #rrggbb à chaque image ne doit pas faire grossir le cache sans fin.
      if (colorCached++ > 512) { colorCache = Object.create(null); colorCached = 0; }
      colorCache[c] = css;
      return css;
    }

    function buttonOf(name, fn) {
      if (ctl.buttons.indexOf(name) >= 0) return name;
      fault('C2', fn + ' lit un bouton absent de la disposition ' + def.controls + ' : ' + String(name).slice(0, 8));
      return null;
    }

    function writeScore(i, value) {
      if (!isNum(value)) { fault('E5', 'score non numérique'); return; }
      if (!isInt(value)) { fault('E5', 'score non entier, arrondi'); value = Math.round(value); }
      if (value < 0) { fault('E5', 'score négatif, ramené à 0'); value = 0; }
      scores[i] = Math.min(value, MAX_SCORE);
    }

    var sfxFrames = [];
    // v1.10 (H2) : priorité de chaque son de sfxFrames, et table sound.prio du jeu (déjà contrôlée par checkPrio).
    var sfxPrios = [];
    var sfxPrio = isObj(def.sound) && isObj(def.sound.prio) ? def.sound.prio : {};
    var shakeForce = 0;
    var shakeLeft = 0;
    // v1.10 (Q1-8) : traumatisme de 0 à 1 d'un jeu plat, hors de l'état comme shakeLeft ; s'éteint de SHAKE.DECAY par seconde.
    var trauma = 0;
    /*
     * Bruit lissé de la secousse, de -1 à 1 : valeurs tirées aux nœuds (tous les SHAKE.KNOT pas) d'un hachage du pas et
     * de la graine, raccordées en douceur. NOTE 2026-12 : un hachage et non fxRng, pour que deux rendus du même pas
     * donnent la même image (A8), comme l'ancienne secousse.
     */
    function shakeKnot(k, axis) {
      var v = Math.imul((k + 1) ^ (axis ? 0x5bd1e995 : 0x27d4eb2d), 2654435761) ^ seed;
      v = Math.imul(v ^ (v >>> 15), 2246822519) >>> 0;
      return (v & 65535) / 32767.5 - 1;
    }
    function shakeNoise(f, axis) {
      var k = Math.floor(f / SHAKE.KNOT);
      var t = (f - k * SHAKE.KNOT) / SHAKE.KNOT;
      var u = t * t * (3 - 2 * t);
      return shakeKnot(k, axis) * (1 - u) + shakeKnot(k + 1, axis) * u;
    }
    var particles = [];
    var popups = [];
    /*
     * v1.6 (PROTOCOL 16.1) : l'annonce en cours est un effet, comme les popups ; le titre de fin ne décide de rien
     * (le jeu ne le relit pas). Ni l'un ni l'autre n'entre dans snapshot() ou hash() : le miroir rejoue l'annonce
     * par les mêmes appels de update, et seul l'hôte rend un résultat.
     */
    var announceNow = null;
    var announceLast = -Infinity;
    /*
     * v1.10 (Q1-10, SPEC §23.1) : en rendu plat, une annonce qui arrive pendant une autre attend sa fin
     * (ANNOUNCE_QUEUE.MAX en tout, la dernière arrivée remplace celle qui attend), et un texte déjà montré moins de
     * REPEAT_MS avant est refusé. announceSeen : texte → pas de sa dernière acceptation. NOTE 2026-12 : les jeux pixel
     * gardent l'ancienne règle (la dernière remplace celle en cours), pour que leur image reste à l'octet.
     */
    var announceQueue = [];
    var announceSeen = Object.create(null);
    var ANNOUNCE_REPEAT = Math.round(ANNOUNCE_QUEUE.REPEAT_MS / 1000 * FPS);
    var awards = given.map(function () { return null; });

    /*
     * Tour par tour (SPEC 12, PROTOCOL 8.1). L'état du tour vit ici, hors de s :
     * le jeu ne peut ni le corrompre ni l'oublier dans son état. En temps réel
     * turnMode est faux et aucune de ces fonctions ne change quoi que ce soit.
     */
    // PROTOCOL 10.1 : 'mixed' a tout le tour par tour de 'turns', plus les phases tous ensemble.
    var turnMode = modeOf(def) !== 'realtime';
    var mixedMode = modeOf(def) === 'mixed';
    // v1.7 (PROTOCOL 17.6) : turn.option règle le chrono par une option range que checkDef a bornée de 3 à 30.
    var turnTick = turnMode ? turnOptionOf(def) : null;
    var turnSeconds = !turnMode ? null : turnTick !== null ? resolveOptions(def, cfg.options)[def.turn.option] : def.turn.seconds;
    // Tiré avant init : a.turn.player est déjà connu quand le jeu prépare son état et sur l'image 0.
    var turnDraw = turnMode ? mulberry32(seed ^ TURN_SEED_SALT) : null;
    var turnFirst = turnMode ? Math.floor(turnDraw() * n) : -1;
    /*
     * v1.7 (turn.order) : en ordre 'random', le sens de rotation vient d'un second tirage du même flux, après celui du
     * premier joueur, qui reste donc celui d'avant. turnDir vaut 1 (ids croissants) ou -1 (décroissants), toujours 1 en
     * 'seat' ; il n'entre dans l'instantané et l'empreinte qu'en 'random' (turnFields), pour que celles des jeux d'avant
     * ne changent pas d'un octet.
     */
    /*
     * v1.10 (SPEC §12, PROTOCOL 20.7) : en camps, le sens se tire toujours, quel que soit turn.order, et la rotation
     * suit turnSeq, A1, B1, A2, B2… (places de chaque camp dans l'ordre croissant) ; turnPos[place] est son rang dans
     * la suite. null sans camps : la rotation reste celle des places, au calcul près.
     */
    var turnRandom = turnMode && (def.turn.order === 'random' || sidesT > 0);
    var turnDir = turnRandom && turnDraw() < 0.5 ? -1 : 1;
    var turnSeq = null;
    var turnPos = null;
    if (turnMode && sidesT > 0) {
      var campA = [];
      var campB = [];
      for (var si = 0; si < n; si++) (sideOf[si] === 0 ? campA : campB).push(si);
      turnSeq = [];
      turnPos = [];
      for (var sj = 0; sj < sidesT; sj++) turnSeq.push(campA[sj], campB[sj]);
      turnSeq.forEach(function (seat, pos) { turnPos[seat] = pos; });
    }
    // Place au rang pos de la rotation (pos ramené entre 0 et n - 1), et rang d'une place ; sans camps, l'identité.
    function seatAt(pos) {
      pos = (pos % n + n) % n;
      return turnSeq ? turnSeq[pos] : pos;
    }
    function posOf(i) {
      return turnSeq && i >= 0 ? turnPos[i] : i;
    }
    var turnPid = turnFirst;                     // indice du joueur du tour ; -1 si personne ne peut jouer
    var turnLast = turnMode ? seatAt(posOf(turnFirst) - turnDir) : -1; // la rotation repart du joueur qui suit celui-ci
    var turnNumber = 0;                          // 0 tant que le premier tour n'a pas commencé
    var turnLeft = turnMode ? turnSeconds * FPS : 0; // pas restants dans le tour en cours
    var turnAction = null;                       // 'end' ou 'keep' : demande du jeu pendant ce pas
    /*
     * SDK-3 (v1.7) : turnLimit, durée en pas du tour en cours quand a.limitTurn l'a raccourci (0 = tour à pleine
     * durée). Elle se lit dans a.turn.seconds : dans l'empreinte, mais seulement quand elle sert (turnFields).
     * turnStarting : vrai pendant turnStart, dont l'annonce du tour part après, avec la durée raccourcie.
     * turnCeil : plus grande valeur admise par a.limitTurn, la durée déclarée du tour (maximum de turn.option).
     */
    var turnLimit = 0;
    var turnStarting = false;
    /*
     * v1.7 (a.holdTurn) : turnHeld, chrono du tour figé par le jeu (une animation qui ne doit pas manger la réflexion) ;
     * turnHoldUsed, pas de gel déjà comptés dans ce tour, bornés à TURN_HOLD_MAX secondes. Un tour neuf repart dégelé.
     * Dans l'instantané seulement quand ils servent (turnFields) : held pendant un gel, holdUsed tant que le tour en a eu
     * un, pour que la borne cumulée reste la même au miroir.
     */
    var turnHeld = false;
    var turnHoldUsed = 0;
    var turnCeil = !turnMode ? 0 : turnTick !== null ? turnTick.max : def.turn.seconds;
    /*
     * ETAT V1.2 (PROTOCOL 9.1), à mettre dans l'instantané du miroir :
     * turnWait, pas restants de la résolution du coup (0 = aucune) ; turnWaitAction, 'end' ou 'keep'
     * à appliquer quand elle finit. turnActionWait n'existe que pendant un pas (attente demandée avec
     * turnAction) et vaut 0 entre deux pas.
     */
    var turnWait = 0;
    var turnWaitAction = null;
    var turnActionWait = 0;
    // SPEC 12 : l'animation d'un coup dure 3 secondes au plus (M8). NOTE 2026-11 (v1.7, PROTOCOL 17.6) : 1,5 avant ;
    // aucun jeu d'avant ne demande plus de 1,5 seconde, leurs manches ne changent donc pas.
    var TURN_MAX_WAIT = 3;
    /*
     * ETAT V1.3 (PROTOCOL 10.2), dans l'instantané du miroir : togetherLeft, pas restants de la phase
     * tous ensemble (0 = aucune) ; togetherSeconds, sa durée annoncée ; togetherAsk, durée demandée par
     * a.together pendant ce pas (0 = aucune), appliquée à la fin du pas comme endTurn. Pendant la phase,
     * turnPid garde le joueur dont le tour est suspendu : la main passe à son suivant quand elle finit.
     */
    var togetherLeft = 0;
    var togetherSeconds = 0;
    var togetherAsk = 0;
    var TOGETHER_MIN_SECONDS = 3;
    var TOGETHER_MAX_SECONDS = 30;

    // Pendant la résolution d'un coup, plus personne n'a la main ; pendant une phase tous ensemble, tout le monde l'a.
    function inTurn(i) {
      return !turnMode || togetherLeft > 0 || (i === turnPid && turnWait === 0);
    }
    function waitFrames(wait) {
      return Math.round(clamp(isNum(wait) ? wait : 0, 0, TURN_MAX_WAIT) * FPS);
    }
    function canPlay(i) {
      return !out[i] && conn[i];
    }
    // Premier joueur qui peut jouer en partant du rang from, dans le sens du tour (ids croissants, décroissants si
    // turnDir vaut -1) ; -1 si personne. Sans camps, le rang est la place : le calcul rend exactement les indices d'avant.
    function nextPlayable(from) {
      for (var d = 0; d < n; d++) {
        var i = seatAt(from + d * turnDir);
        if (canPlay(i)) return i;
      }
      return -1;
    }
    function beginTurn(i) {
      turnPid = i;
      turnAction = null;
      turnActionWait = 0;
      turnWait = 0;
      turnWaitAction = null;
      turnHeld = false;
      turnHoldUsed = 0;
      if (i < 0) return;
      turnLast = i;
      turnNumber++;
      turnLeft = turnSeconds * FPS;
      turnLimit = 0;
      turnStarting = true;
      try {
        if (typeof def.turnStart === 'function') def.turnStart(state, players[i], a);
      } finally {
        turnStarting = false;
      }
      announceTurn(extIds[i], turnFrames() / FPS);
    }
    /*
     * Annonce d'un tour à l'hôte et au téléphone (PROTOCOL 8.2). v1.7 : troisième argument info, seulement quand il sert :
     * dir à chaque annonce du premier tour d'une manche en ordre 'random', held: true pendant un gel (a.holdTurn) ; sans
     * eux, l'appel garde ses deux arguments d'avant.
     */
    function announceTurn(pid, seconds) {
      if (typeof hooks.turn !== 'function') return;
      var info = null;
      if (turnRandom && turnNumber === 1) info = { dir: turnDir };
      if (turnHeld) (info || (info = {})).held = true;
      if (info) hooks.turn(pid, seconds, info);
      else hooks.turn(pid, seconds);
    }
    // Durée en pas du tour en cours : pleine, ou raccourcie par a.limitTurn (barre du bandeau, a.turn.seconds).
    function turnFrames() {
      return turnLimit > 0 ? turnLimit : turnSeconds * FPS;
    }
    // Avant update : premier tour, ou reprise quand quelqu'un peut de nouveau jouer.
    function openTurnIfNeeded() {
      if (togetherLeft > 0) return;
      if (turnNumber === 0 || turnPid < 0) beginTurn(nextPlayable(posOf(turnLast) + turnDir));
    }
    // Fin d'un coup : le même joueur rejoue ('keep', s'il peut encore jouer) ou le suivant prend la main.
    function passTurn(action) {
      var again = action === 'keep' && canPlay(turnPid);
      beginTurn(again ? turnPid : nextPlayable(posOf(turnPid) + turnDir));
    }
    // Demande du pas : tout de suite sans attente, sinon résolution (un nouvel appel remplace l'attente en cours).
    // Le coup est joué : un gel du chrono n'a plus d'objet (la résolution le fige déjà, le tour suivant repart dégelé).
    function applyTurnAction(action, wait) {
      turnHeld = false;
      turnHoldUsed = 0;
      if (wait === 0) { passTurn(action); return; }
      // PROTOCOL 9.1 : prévenu une seule fois, à l'entrée en résolution, même si l'attente est remplacée.
      if (turnWait === 0 && typeof hooks.turn === 'function') hooks.turn(null, 0);
      turnWait = wait;
      turnWaitAction = action;
    }
    /*
     * Phase tous ensemble (SPEC 12, PROTOCOL 10.2). Une demande l'emporte sur le coup du même pas et sur
     * une résolution en cours : le tour suspendu ne reprend pas, la main ira à son suivant. Pendant la
     * phase, endTurn ou keepTurn la termine (tout le monde a choisi) et son attente devient la résolution.
     */
    function stepTogether() {
      var action = turnAction;
      var wait = turnActionWait;
      turnAction = null;
      turnActionWait = 0;
      if (togetherLeft === 0) { openTogether(); return; }
      if (action === null && --togetherLeft > 0) return;
      closeTogether(action === null ? 0 : wait);
    }
    function openTogether() {
      togetherSeconds = togetherAsk;
      togetherLeft = togetherAsk * FPS;
      togetherAsk = 0;
      turnWait = 0;
      turnWaitAction = null;
      // Le tour suspendu ne reprendra pas (la main ira à son suivant) : son gel tombe avec lui.
      turnHeld = false;
      turnHoldUsed = 0;
      stats.together++;
      if (typeof hooks.turn === 'function') hooks.turn('all', togetherSeconds);
    }
    function closeTogether(wait) {
      togetherLeft = 0;
      togetherSeconds = 0;
      if (typeof def.togetherEnd === 'function') def.togetherEnd(state, a);
      // Personne ne pouvait jouer : openTurnIfNeeded ouvrira le tour au pas suivant, après turnLast.
      if (turnPid >= 0) applyTurnAction('end', wait);
    }
    // Après update : phase tous ensemble, sinon endTurn ou keepTurn, la résolution, ou le chrono du tour.
    function closeTurnIfDone() {
      if (togetherAsk > 0 || togetherLeft > 0) { stepTogether(); return; }
      if (turnPid < 0) return;
      var action = turnAction;
      var wait = turnActionWait;
      turnAction = null;
      turnActionWait = 0;
      if (action !== null) { applyTurnAction(action, wait); return; }
      if (turnWait > 0) {
        // Chrono du tour figé pendant la résolution ; ni timeout ni robot.
        turnWait--;
        if (turnWait === 0) passTurn(turnWaitAction);
        return;
      }
      if (turnHeld) {
        // a.holdTurn : chrono figé, ni timeout ni décompte ; le gel se compte et repart seul au bout de TURN_HOLD_MAX.
        if (++turnHoldUsed >= TURN_HOLD_MAX * FPS) {
          turnHeld = false;
          announceTurn(extIds[turnPid], turnLeft / FPS);
        }
        return;
      }
      turnLeft--;
      if (turnLeft > 0) return;
      if (typeof def.timeout === 'function') def.timeout(state, players[turnPid], a);
      // SPEC 12 : chrono tombé, le tour passe au suivant quoi que timeout ait demandé ; l'attente de son coup est gardée.
      wait = turnAction !== null ? turnActionWait : 0;
      turnAction = null;
      turnActionWait = 0;
      applyTurnAction('end', wait);
    }
    // Pendant une phase tous ensemble, son chrono remplace celui du tour (PROTOCOL 10.2).
    function turnTimeLeft() {
      if (togetherLeft > 0) return togetherLeft * DT;
      return turnPid < 0 ? 0 : turnLeft * DT;
    }
    function turnInfo() {
      if (!turnMode) return null;
      if (togetherLeft > 0) {
        return { pid: 'all', together: true, timeLeft: turnTimeLeft(), seconds: togetherSeconds, number: turnNumber, resolving: false };
      }
      return {
        pid: turnPid < 0 ? null : extIds[turnPid], number: turnNumber,
        timeLeft: turnTimeLeft(), seconds: turnFrames() / FPS, resolving: turnWait > 0, together: false
      };
    }
    // Vue en lecture seule pour le jeu (a.turn) : des accesseurs, pour que la valeur suive le noyau.
    function turnView() {
      var view = {};
      var fields = {
        player: function () { return togetherLeft > 0 || turnPid < 0 ? null : players[turnPid]; },
        timeLeft: turnTimeLeft,
        number: function () { return turnNumber; },
        seconds: function () { return togetherLeft > 0 ? togetherSeconds : turnFrames() / FPS; },
        resolving: function () { return turnWait > 0; },
        together: function () { return togetherLeft > 0; },
        // v1.7 (turn.order) : sens de la rotation de la manche, 1 croissant ou -1 décroissant ; toujours 1 en 'seat'.
        dir: function () { return turnDir; }
      };
      Object.keys(fields).forEach(function (key) {
        Object.defineProperty(view, key, { enumerable: true, get: fields[key] });
      });
      return Object.freeze(view);
    }

    var a = {
      W: W, H: H, top: TOP, dt: DT, players: players,
      opt: resolveOptions(def, cfg.options),

      // SPEC 12 : au tour par tour, la manette de celui qui attend reste neutre (inTurn est toujours vrai en temps réel).
      input: function (p) {
        var i = pidOf(p, 'a.input');
        var s = i < 0 || !inTurn(i) ? neutralInput() : cur[i];
        return { x: s.x, y: s.y, a: s.a, b: s.b, c: s.c, d: s.d };
      },
      pressed: function (p, name) {
        var i = pidOf(p, 'a.pressed');
        var b = buttonOf(name, 'a.pressed');
        // v1.14 : à un autre cran que le défaut, update lit les appuis gardés depuis son dernier pas de jeu.
        if (paceRate !== null && updateOpen) return i >= 0 && b !== null && paceEdgeOf(i, b, 0);
        return i >= 0 && b !== null && inTurn(i) && cur[i][b] && !prev[i][b];
      },
      released: function (p, name) {
        var i = pidOf(p, 'a.released');
        var b = buttonOf(name, 'a.released');
        if (paceRate !== null && updateOpen) return i >= 0 && b !== null && paceEdgeOf(i, b, 1);
        return i >= 0 && b !== null && inTurn(i) && !cur[i][b] && prev[i][b];
      },
      share: function (p, name) {
        var i = pidOf(p, 'a.share');
        var b = buttonOf(name, 'a.share');
        return i >= 0 && b !== null && inTurn(i) ? cur[i].share[b] : 0;
      },
      connected: function (p) {
        var i = pidOf(p, 'a.connected');
        return i >= 0 && conn[i];
      },

      rand: function () { return rng(); },
      randInt: function (lo, hi) {
        lo = isNum(lo) ? Math.ceil(lo) : 0;
        hi = isNum(hi) ? Math.floor(hi) : lo;
        if (hi < lo) { var t = lo; lo = hi; hi = t; }
        return lo + Math.floor(rng() * (hi - lo + 1));
      },
      pick: function (arr) {
        if (!Array.isArray(arr) || arr.length === 0) return null;
        return arr[Math.floor(rng() * arr.length)];
      },
      shuffle: function (arr) {
        var copy = Array.isArray(arr) ? arr.slice() : [];
        for (var i = copy.length - 1; i > 0; i--) {
          var j = Math.floor(rng() * (i + 1));
          var t = copy[i]; copy[i] = copy[j]; copy[j] = t;
        }
        return copy;
      },

      clamp: function (v, lo, hi) { return clamp(v, lo, hi); },
      lerp: function (a0, b0, k) { return a0 + (b0 - a0) * k; },
      dist: function (x1, y1, x2, y2) {
        var dx = x2 - x1;
        var dy = y2 - y1;
        return Math.sqrt(dx * dx + dy * dy);
      },
      angle: function (x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
      hit: function (r1, r2) {
        if (!r1 || !r2) return false;
        return r1.x < r2.x + r2.w && r1.x + r1.w > r2.x && r1.y < r2.y + r2.h && r1.y + r1.h > r2.y;
      },
      hitCircle: function (c1, c2) {
        if (!c1 || !c2) return false;
        var dx = c1.x - c2.x;
        var dy = c1.y - c2.y;
        var r = c1.r + c2.r;
        return dx * dx + dy * dy < r * r;
      },

      addScore: function (p, v) {
        var i = pidOf(p, 'a.addScore');
        if (i >= 0) writeScore(i, isNum(v) ? scores[i] + v : v);
      },
      setScore: function (p, v) {
        var i = pidOf(p, 'a.setScore');
        if (i >= 0) writeScore(i, v);
      },
      score: function (p) {
        var i = pidOf(p, 'a.score');
        return i < 0 ? 0 : scores[i];
      },
      eliminate: function (p) {
        var i = pidOf(p, 'a.eliminate');
        if (i < 0 || out[i]) return;
        out[i] = true;
        outOrder[i] = ++outCounter;
      },
      isOut: function (p) {
        var i = pidOf(p, 'a.isOut');
        return i >= 0 && out[i];
      },
      alive: function () {
        return players.filter(function (p) { return !out[p.id]; });
      },
      end: function () {
        // Bloc Formats, P3 : en coopération on gagne ou on perd ensemble (a.win, a.lose), a.end est compté.
        if (coop) { stats.coopEnd++; return; }
        // D3 : une fin demandée trop tôt est retenue jusqu'à la cinquième seconde au lieu d'être perdue.
        if (frame < LIMITS.minEndSeconds * FPS) fault('D3', 'a.end() appelé avant 5 secondes, fin différée');
        endAsked = true;
      }
    };

    // v1.8 (H1, H7) : les noms de sound.files et sound.recipes s'ajoutent aux dix sons communs.
    var ownSfx = isObj(def.sound) ? Object.keys(isObj(def.sound.files) ? def.sound.files : {})
      .concat(Object.keys(isObj(def.sound.recipes) ? def.sound.recipes : {})) : [];
    /*
     * v1.13 (Y13, PROTOCOL 22.7) : demi-tons d'un a.sfx(name, { step, seat }). seat est un joueur de a.players ou son
     * id ; la place, c'est cet id. Rien n'est écrit dans l'état : le son reste hors de snapshot() et hash(). Objet à
     * une autre clé, ou seat hors de a.players : Y13 et son sans transposition, step compris, pour que la faute
     * s'entende autant qu'elle se lit. Un step mal formé garde H6 et seulement lui : la place sonne quand même.
     * NOTE 2026-12 : en mode foule les places dépassent 8 ; la table reprend alors depuis le début (id modulo 8).
     */
    function seatSemis(x) {
      var keys = Object.keys(x);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] !== 'step' && keys[i] !== 'seat') {
          fault('Y13', 'a.sfx : seuls step et seat dans l\'objet, son joué sans transposition');
          return 0;
        }
      }
      var seat = isObj(x.seat) ? x.seat.id : x.seat;
      if (!isInt(seat) || seat < 0 || seat >= players.length) {
        fault('Y13', 'a.sfx : seat doit nommer un joueur de a.players, son joué sans transposition');
        return 0;
      }
      var base = 0;
      if (x.step !== undefined) {
        if (isInt(x.step) && x.step >= 0 && x.step <= SFX_STEP_MAX) base = x.step;
        else fault('H6', 'a.sfx : step entier de 0 à 12 attendu, son joué à sa note de base');
      }
      return base + SFX_SEAT[seat % SFX_SEAT.length];
    }
    a.sfx = function (name, step) {
      if (quietMode) return;
      if (SFX.indexOf(name) < 0 && ownSfx.indexOf(name) < 0) { fault('H1', 'son inconnu : ' + String(name).slice(0, 12)); return; }
      // v1.6 : step monte la note (série réussie) ; mal formé, le son part quand même à sa note de base (H6).
      var semis = 0;
      if (isObj(step)) semis = seatSemis(step);
      else if (step !== undefined) {
        if (isInt(step) && step >= 0 && step <= SFX_STEP_MAX) semis = step;
        else fault('H6', 'a.sfx : step entier de 0 à 12 attendu, son joué à sa note de base');
      }
      // v1.14 : la seconde de H2 et l'écart de G8 se comptent sur l'horloge de jeu (gameFrame vaut frame sans cran) :
      // le jeu les tient en pas de update, il ne peut pas savoir combien d'images du noyau les séparent.
      while (sfxFrames.length > 0 && sfxFrames[0] <= gameFrame() - FPS) { sfxFrames.shift(); sfxPrios.shift(); }
      /*
       * v1.10 (H2, Q1-10) : ±3 % de hauteur et ±1 dB, sauf avec step (une série garde sa note). Priorité de
       * sound.prio, 3 par défaut. Au-delà de 8 sons dans la seconde, H2 est consignée comme avant ; le son ne passe
       * plus que s'il est plus prioritaire qu'un des huit, dont le lecteur coupe alors la voix la plus basse.
       */
      var vary = step === undefined ? { rate: 1 + (voiceRng() * 2 - 1) * VOICES.PITCH, db: (voiceRng() * 2 - 1) * VOICES.GAIN_DB } : null;
      var prio = sfxPrio[name] !== undefined ? sfxPrio[name] : PRIO.DEFAULT;
      var opts = { bus: 'sfx', prio: prio, rate: vary ? vary.rate : 1, gain: vary ? Math.pow(10, vary.db / 20) : 1 };
      if (sfxFrames.length >= LIMITS.sfxPerSecond) {
        fault('H2', 'plus de 8 sons par seconde, son ignoré');
        if (audio && prio > Math.min.apply(null, sfxPrios)) { opts.force = true; audio.play(name, semis, opts); }
        return;
      }
      sfxFrames.push(gameFrame());
      sfxPrios.push(prio);
      stats.sfxCount++;
      if (audio) audio.play(name, semis, opts);
    };
    /*
     * v1.10 (Q1-8, SPEC §23.2) : en rendu plat, a.shake(trauma), trauma de 0 à 1 ajouté et plafonné à 1. L'ancienne
     * forme a.shake(force, seconds) est DEPRECATED 2026-12 : convertie en trauma = force / 10, la durée tient à la
     * décroissance. Un jeu pixel garde l'ancienne secousse, à l'octet.
     */
    a.shake = function (force, seconds) {
      if (flatRender) {
        if (!isNum(force) || (seconds !== undefined && (!isNum(seconds) || seconds <= 0))) return;
        var add = seconds === undefined ? clamp(force, 0, 1) : clamp(force / 10, 0, 1);
        trauma = Math.min(1, trauma + add);
        return;
      }
      if (!isNum(force) || !isNum(seconds) || seconds <= 0) return;
      var f = clamp(force, 1, 10);
      // Une secousse faible n'écrase pas une forte encore en cours.
      if (shakeLeft > 0 && f < shakeForce) return;
      shakeForce = f;
      shakeLeft = Math.round(clamp(seconds, 0, 2) * FPS);
    };
    a.burst = function (x, y, color, count) {
      if (!isNum(x) || !isNum(y)) { fault('F16', 'a.burst reçoit une coordonnée non finie'); return; }
      var css = colorOf(color, 'white');
      var c = isNum(count) ? clamp(Math.floor(count), 1, LIMITS.burst) : 12;
      // v1.10 (Q1-8) : a.motion règle le nombre de particules (aucune à 0) ; à 1, chaque gerbe reste celle d'avant.
      if (motionNow < 1) c = Math.round(c * motionNow);
      for (var i = 0; i < c; i++) {
        var ang = fxRng() * Math.PI * 2;
        var speed = 20 + fxRng() * 60;
        var life = 18 + Math.floor(fxRng() * 24);
        particles.push({ x: x, y: y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, life: life, max: life, css: css });
      }
      if (particles.length > LIMITS.particles) particles.splice(0, particles.length - LIMITS.particles);
    };
    a.popup = function (x, y, text, color) {
      if (!isNum(x) || !isNum(y)) { fault('F16', 'a.popup reçoit une coordonnée non finie'); return; }
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.popup : caractère hors de la liste autorisée');
      var str = t.text.trim().slice(0, 16);
      if (str.length === 0) return;
      popups.push({ x: x, y: y, text: str, css: colorOf(color === undefined ? 'white' : color, 'white'), life: POPUP_FRAMES });
      if (popups.length > LIMITS.popups) popups.shift();
    };
    a.rumble = function (p, ms) {
      if (quietMode) return;
      var i = pidOf(p, 'a.rumble');
      if (i < 0 || !isNum(ms) || ms <= 0 || bots[i] || frame < rumbleNext[i]) return;
      var d = Math.min(Math.round(ms), LIMITS.rumbleMs);
      // Le relais coupe à 60 messages par seconde : pas de nouvelle vibration avant la fin de la précédente.
      rumbleNext[i] = frame + Math.ceil(d * FPS / 1000) + 6;
      if (typeof hooks.rumble === 'function') hooks.rumble(extIds[i], d);
    };
    a.tell = function (p, text, opts) {
      if (quietMode) return;
      var i = pidOf(p, 'a.tell');
      if (i < 0) return;
      var art = tellArtOf(opts);
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.tell : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > LIMITS.tellChars) {
        fault('G2', 'a.tell : message de plus de 20 caractères, coupé');
        str = str.slice(0, LIMITS.tellChars).trim();
      }
      if (str.length === 0 || bots[i]) return;
      // Un jeu qui répète le même message à chaque pas ne doit pas inonder le téléphone.
      if (str === tellLast[i] && art === tellLastArt[i] && tellPending[i] === null && frame < tellNext[i] + TELL_REPEAT) return;
      tellPending[i] = str;
      tellArt[i] = art;
    };
    /*
     * v1.15 (PROTOCOL 27.3) : clé d'illustration d'un a.tell, ou null ; une clé hors de art.keys est une faute Q6.
     * NOTE 2026-12 (2.12.1) : la manette devinait l'image par les mots du message, et « PORTEE REDUITE » montrait
     * l'image du bonus de portée (CLARTE.md, constat 32).
     */
    function tellArtOf(opts) {
      if (opts === undefined || opts === null) return null;
      var key = isObj(opts) ? opts.art : undefined;
      if (key === undefined) return null;
      var keys = isObj(def.art) && Array.isArray(def.art.keys) ? def.art.keys : [];
      if (typeof key === 'string' && keys.indexOf(key) >= 0) return key;
      fault('Q6', 'a.tell : art absent de art.keys, message envoyé sans image : ' + String(key).slice(0, 32));
      return null;
    }
    /*
     * v1.6 (PROTOCOL 16.1) : grand message des grands moments, dessiné par le noyau sur l'écran commun. Le dernier
     * remplace celui en cours ; trop rapproché du précédent, il s'affiche quand même et G8 le consigne : une annonce
     * à chaque instant n'annonce plus rien.
     */
    a.announce = function (text, color) {
      if (quietMode) return;
      if (drawOpen) { fault('A8', 'a.announce appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.announce : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > ANNOUNCE.CHARS) {
        fault('G1', 'a.announce : message de plus de 14 caractères, coupé');
        str = str.slice(0, ANNOUNCE.CHARS).trim();
      }
      if (str.length === 0) return;
      if (gameFrame() - announceLast < ANNOUNCE.GAP) fault('G8', 'a.announce : moins de 3 secondes après la précédente');
      announceLast = gameFrame();
      // age -1 : stepEffects du même pas l'amène à 0, et la première image montre l'annonce à son début.
      var item = { text: str, css: colorOf(color === undefined ? 'white' : color, 'white'), age: -1 };
      if (flatRender) {
        if (announceSeen[str] !== undefined && frame - announceSeen[str] < ANNOUNCE_REPEAT) return;
        Object.keys(announceSeen).forEach(function (key) { if (frame - announceSeen[key] >= ANNOUNCE_REPEAT) delete announceSeen[key]; });
        announceSeen[str] = frame;
        stats.announces++;
        if (announceNow !== null) {
          if (announceQueue.length < ANNOUNCE_QUEUE.MAX - 1) announceQueue.push(item);
          else announceQueue[announceQueue.length - 1] = item;
          return;
        }
        announceNow = item;
        if (audio && typeof audio.duck === 'function') audio.duck(ANNOUNCE.FRAMES / FPS);
        return;
      }
      announceNow = item;
      stats.announces++;
      // v1.10 (PROTOCOL 20.9) : la musique baisse sous l'annonce ; un effet, hors de l'état et de l'empreinte.
      if (audio && typeof audio.duck === 'function') audio.duck(ANNOUNCE.FRAMES / FPS);
    };
    // v1.6 : titre de fin de manche (podium, manette) ; le dernier appel pour un joueur compte, vide ou null le retire.
    a.award = function (p, text) {
      if (quietMode) return;
      if (drawOpen) { fault('A8', 'a.award appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      var i = pidOf(p, 'a.award');
      if (i < 0) return;
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.award : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > AWARD.CHARS) {
        fault('G1', 'a.award : titre de plus de 16 caractères, coupé');
        str = str.slice(0, AWARD.CHARS).trim();
      }
      awards[i] = str.length > 0 ? str : null;
      stats.awards++;
    };

    /* ===== Qualité de jeu (v1.10, Q1-12, Q1-13, SPEC §23.2, PROTOCOL §21.2 ; agent noyau-jeu) : début du bloc =====
     * Cause d'une élimination (hors de l'état, comme a.popup : le miroir la rejoue en rejouant la manche), arrêt sur image
     * et tirages (dans l'instantané et l'empreinte dès le premier appel seulement : les autres jeux gardent leur empreinte).
     */
    var causes = given.map(function () { return null; });   // { text, by, step } par place
    var causeBands = [];                                      // [{ pid, by, age }] montrées sur la télé (rendu plat)
    a.cause = function (p, text, by) {
      if (drawOpen) { fault('A8', 'a.cause appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      var i = pidOf(p, 'a.cause');
      if (i < 0) return;
      var j = by === undefined || by === null ? -1 : pidOf(by, 'a.cause');
      if (j < 0 && by !== undefined && by !== null) return;
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.cause : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > CAUSE.MAX) {
        fault('G1', 'a.cause : cause de plus de ' + CAUSE.MAX + ' caractères, coupée');
        str = str.slice(0, CAUSE.MAX).trim();
      }
      if (str.length === 0) { fault('Y5', 'a.cause : cause vide, ignorée'); return; }
      // Soi-même n'est pas un auteur : la bande dit alors le seul pseudo de l'éliminé, comme pour le terrain.
      if (j === i) j = -1;
      causes[i] = { text: str, by: j < 0 ? null : j, step: frame };
      for (var q = causeBands.length - 1; q >= 0; q--) if (causeBands[q].pid === i) causeBands.splice(q, 1);
      causeBands.push({ pid: i, by: j, age: 0 });
      if (causeBands.length > CAUSE.SHOWN) causeBands.shift();
      if (typeof hooks.cause === 'function') hooks.cause(extIds[i], str, j < 0 ? null : extIds[j]);
    };
    /*
     * Gel : freeze = null tant que a.hitstop n'a pas servi ; sinon { all, seats, log, lag } : pas de gel restants de tout
     * l'écran et de chaque place, gels accordés [pas, nombre] des WINDOW derniers pas, et pas figés de tout l'écran
     * depuis le début (la secousse les saute). NOTE 2026-12 : un gel posé pendant update vaut dès l'appel, puis pour
     * les `pas` pas suivants : le décompte a lieu au début de chaque pas (freezeTick), d'où le + 1.
     */
    var freeze = null;
    function frozenAll() { return freeze !== null && freeze.all > 0; }
    function freezeTick() {
      if (freeze === null) return;
      if (freeze.all > 0) freeze.all--;
      for (var i = 0; i < n; i++) if (freeze.seats[i] > 0) freeze.seats[i]--;
    }
    a.hitstop = function (steps, targets) {
      if (drawOpen) { fault('A8', 'a.hitstop appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (!isInt(steps) || steps < 1 || steps > HITSTOP.MAX) {
        fault('F13', 'a.hitstop(pas, cibles) : pas entier de 1 à ' + HITSTOP.MAX + ', ignoré');
        return;
      }
      var list = null;
      if (targets !== undefined && targets !== null) {
        if (!Array.isArray(targets)) { fault('F13', 'a.hitstop : cibles est un tableau de joueurs, ignoré'); return; }
        list = [];
        targets.forEach(function (tg) { var ti = pidOf(tg, 'a.hitstop'); if (ti >= 0 && list.indexOf(ti) < 0) list.push(ti); });
        if (list.length === 0) return;
      }
      if (freeze === null) freeze = { all: 0, seats: given.map(function () { return 0; }), log: [], lag: 0 };
      freeze.log = freeze.log.filter(function (e) { return e[0] > frame - HITSTOP.WINDOW; });
      var used = 0;
      freeze.log.forEach(function (e) { used += e[1]; });
      var grant = Math.min(steps, HITSTOP.PER_SEC - used);
      if (grant < steps) fault('F13', 'a.hitstop : plus de ' + HITSTOP.PER_SEC + ' pas figés par seconde, excédent ignoré');
      if (grant <= 0) return;
      freeze.log.push([frame, grant]);
      // Deux gels qui se chevauchent : union des cibles, le plus long reste.
      if (list === null) freeze.all = Math.max(freeze.all, grant + 1);
      else list.forEach(function (ti) { freeze.seats[ti] = Math.max(freeze.seats[ti], grant + 1); });
    };
    // a.frozen(p) : la place p (ou tout l'écran) est figée ; a.frozen() : tout l'écran seulement.
    a.frozen = function (p) {
      if (freeze === null) return false;
      if (p === undefined) return freeze.all > 0;
      var i = pidOf(p, 'a.frozen');
      return i >= 0 && (freeze.all > 0 || freeze.seats[i] > 0);
    };
    /*
     * Tirages (Q1-13) : draws = null avant le premier appel ; sinon { bags: { clé: { src, left } }, prd: { clé: n } }.
     * src garde les items d'origine (un changement vide le sac), left ce qui reste à tirer, dans l'ordre ; n le rang de
     * l'essai suivant depuis le dernier succès. Tout tire par a.rand : le miroir rejoue les mêmes résultats.
     */
    var draws = null;
    function drawsReady() {
      if (draws === null) draws = { bags: {}, prd: {} };
      return draws;
    }
    function drawItem(v) {
      return typeof v === 'string' || typeof v === 'boolean' || isNum(v);
    }
    a.bag = function (key, items) {
      if (drawOpen) { fault('A8', 'a.bag appelé pendant draw, ignoré : le dessin ne fait que lire'); return null; }
      if (typeof key !== 'string' || !OPTION_KEY.test(key)) {
        fault('Y9', "a.bag(clé, items) : clé au format d'une clé d'option (J1), tirage ignoré");
        return null;
      }
      if (!Array.isArray(items) || items.length < 1 || items.length > BAG.ITEMS || !items.every(drawItem)) {
        fault('Y9', 'a.bag(clé, items) : items de 1 à ' + BAG.ITEMS + ' nombres, chaînes ou booléens, tirage ignoré');
        return null;
      }
      var bags = drawsReady().bags;
      var src = JSON.stringify(items);
      var bag = Object.prototype.hasOwnProperty.call(bags, key) ? bags[key] : null;
      if (bag === null) {
        if (Object.keys(bags).length >= BAG.KEYS) { fault('Y9', 'a.bag : ' + BAG.KEYS + ' sacs au plus, tirage ignoré'); return null; }
        bag = bags[key] = { src: JSON.parse(src), left: [] };
      } else if (JSON.stringify(bag.src) !== src) {
        bag.src = JSON.parse(src);
        bag.left = [];
      }
      if (bag.left.length === 0) bag.left = a.shuffle(bag.src);
      return bag.left.shift();
    };
    a.prd = function (key, p) {
      if (drawOpen) { fault('A8', 'a.prd appelé pendant draw, ignoré : le dessin ne fait que lire'); return false; }
      if (typeof key !== 'string' || !OPTION_KEY.test(key)) {
        fault('Y9', "a.prd(clé, p) : clé au format d'une clé d'option (J1), tirage ignoré");
        return false;
      }
      if (!isNum(p) || p < PRD_P[0] || p > PRD_P[1]) {
        fault('Y9', 'a.prd(clé, p) : p de ' + PRD_P[0] + ' à ' + PRD_P[1] + ', tirage ignoré');
        return false;
      }
      var prd = drawsReady().prd;
      if (!Object.prototype.hasOwnProperty.call(prd, key)) {
        if (Object.keys(prd).length >= PRD_KEYS) { fault('Y9', 'a.prd : ' + PRD_KEYS + ' clés au plus, tirage ignoré'); return false; }
        prd[key] = 1;
      }
      var c = PRD_C[clamp(Math.round(p * 100), 1, PRD_C.length) - 1];
      var hit = rng() < Math.min(1, c * prd[key]);
      prd[key] = hit ? 1 : prd[key] + 1;
      return hit;
    };
    // ===== Qualité de jeu : fin du bloc =====

    /* ===== Rapidité (v1.14, SPEC §3, J11, PROTOCOL 25) : début du bloc =====
     * NOTE 2026-12 : le cran règle une horloge de jeu, jamais les règles. update joue la même suite de pas de 1/60 s
     * qu'au cran normal, étalée dans le temps réel : 0, 1 ou 2 pas de jeu par pas du noyau. Les pas de jeu joués avant
     * le pas F du noyau valent floor(F × num / den), tirés de frame seul : rien de neuf dans l'état, et le miroir, le
     * rejeu et le ralenti retrouvent le même motif. a.frame, a.t, a.timeLeft, a.ramp et duration suivent l'horloge de
     * jeu ; cartes, annonces, gels, effets, musique et bandeau restent en temps réel. paceRate vaut null au cran par
     * défaut et pour tout jeu sans pace : chaque ligne y garde son chemin d'avant, à l'octet.
     */
    var paceRate = null;
    if (paceOn(def)) {
      var paceStep = PACE.RATES[a.opt[PACE.KEY] - 1];
      if (paceStep[0] !== paceStep[1]) paceRate = paceStep;
    }
    var paceSub = 0;      // rang du pas de jeu dans le pas du noyau, pendant update
    /*
     * Appuis et relâchés qu'update n'a pas encore vus, [appuis, relâchés] en masques de BUTTONS par place, null sans
     * rien en attente. Un pas sans pas de jeu ne doit pas perdre un appui, un pas qui en joue deux ne doit pas le
     * compter deux fois (deux pétards pour un appui). Dans l'instantané seulement quand il n'est pas null.
     */
    var paceEdge = null;
    function gameAt(f) { return paceRate === null ? f : Math.floor(f * paceRate[0] / paceRate[1]); }
    // NOTE 2026-12 (relecture) : un cran plus lent que « Normale » rend la survie plus facile, son record ne compte pas.
    function paceSlowed() { return paceRate !== null && paceRate[0] < paceRate[1]; }
    function gameFrame() { return paceRate === null ? frame : gameAt(frame) + paceSub; }
    // Secondes réelles avant la fin de duration, pour le bandeau ; le calcul d'avant au cran par défaut.
    function hudLeft() {
      if (paceRate === null) return Math.max(0, duration - frame * DT);
      return Math.max(0, (totalFrames - gameAt(frame)) * paceRate[1] / paceRate[0]) * DT;
    }
    function paceLatch() {
      for (var i = 0; i < n; i++) {
        for (var b = 0; b < 4; b++) {
          var on = cur[i][BUTTONS[b]];
          if (on === prev[i][BUTTONS[b]]) continue;
          if (paceEdge === null) paceEdge = given.map(function () { return [0, 0]; });
          paceEdge[i][on ? 0 : 1] |= 1 << b;
        }
      }
    }
    // Pendant update seulement, au premier pas de jeu du pas du noyau ; ailleurs, a.pressed lit cur et prev.
    function paceEdgeOf(i, name, k) {
      return paceSub === 0 && paceEdge !== null && (paceEdge[i][k] & (1 << BUTTONS.indexOf(name))) !== 0;
    }
    // Lecture seule : le temps appartient au noyau, le jeu ne peut pas le réécrire.
    Object.defineProperty(a, 'frame', { enumerable: true, get: function () { return gameFrame(); } });
    Object.defineProperty(a, 't', { enumerable: true, get: function () { return gameFrame() * DT; } });
    Object.defineProperty(a, 'timeLeft', {
      enumerable: true,
      // NOTE 2026-12 (relecture) : gameFrame, comme a.frame et a.t, pour que le second pas de jeu d'une image le voie.
      get: function () { return Math.max(0, duration - gameFrame() * DT); }
    });
    /* ===== Rapidité : fin du bloc ===== */
    // Seulement en mode 'turns' (SPEC 12) : un jeu en temps réel garde exactement le même objet a.
    if (turnMode) {
      a.turn = turnView();
      a.isTurn = function (p) {
        var i = pidOf(p, 'a.isTurn');
        return i >= 0 && (togetherLeft > 0 || i === turnPid);
      };
      // Le dernier appel du pas l'emporte ; la décision s'applique à la fin du pas (closeTurnIfDone).
      // wait (secondes, 0 à 1,5) : durée de l'animation du coup, pendant laquelle personne n'a la main (SPEC 12).
      // Pendant une phase tous ensemble, l'un ou l'autre la termine (stepTogether).
      a.endTurn = function (wait) {
        if (turnPid < 0 && togetherLeft === 0) return;
        turnAction = 'end';
        turnActionWait = waitFrames(wait);
      };
      a.keepTurn = function (wait) {
        if (turnPid < 0 && togetherLeft === 0) return;
        turnAction = 'keep';
        turnActionWait = waitFrames(wait);
      };
    }
    /*
     * PROTOCOL 10.2 : a.together existe dans tous les modes pour qu'un appel déplacé ne fasse pas planter
     * le jeu ; hors du mode mixed il est sans effet et compté (le validateur en fait M13). Un appel pendant
     * une phase déjà ouverte est ignoré : un jeu qui le rappelle à chaque pas ne la prolonge pas.
     */
    a.together = function (seconds) {
      if (!mixedMode) { stats.togetherRefused++; return; }
      if (ended || togetherLeft > 0) return;
      var secs = isNum(seconds) ? seconds : TOGETHER_MIN_SECONDS;
      togetherAsk = Math.round(clamp(secs, TOGETHER_MIN_SECONDS, TOGETHER_MAX_SECONDS));
    };
    /*
     * SDK-3 (v1.7) : a.limitTurn(seconds) ramène le chrono du tour en cours à min(restant, seconds), seconds entier de
     * 3 à la durée déclarée du tour (turnCeil). Dans turnStart ou pendant le tour ; sans effet sans joueur au tour,
     * pendant une résolution, une phase tous ensemble ou après endTurn et keepTurn du même pas, puisque le tour suivant
     * repart à sa pleine durée. Le tour raccourci se montre comme un tour normal de cette durée : barre du bandeau
     * repartie pleine, a.turn.seconds, nouvelle annonce hooks.turn pour l'hôte et le téléphone. Comme a.together, elle
     * existe dans tous les modes : hors de turns et mixed, sans effet et l'écart M1.
     */
    a.limitTurn = function (seconds) {
      if (drawOpen) { fault('A8', 'a.limitTurn appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (!turnMode) { fault('M1', 'a.limitTurn hors des modes turns et mixed, ignoré'); return; }
      if (!isInt(seconds) || seconds < TURN_MIN_SECONDS || seconds > turnCeil) {
        fault('M1', 'a.limitTurn(seconds) : un entier de ' + TURN_MIN_SECONDS + ' à ' + turnCeil + ' secondes, ignoré');
        return;
      }
      if (ended || turnPid < 0 || togetherLeft > 0 || turnWait > 0 || turnAction !== null) return;
      if (seconds * FPS >= turnLeft) return;
      turnLeft = seconds * FPS;
      turnLimit = turnLeft;
      if (!turnStarting) announceTurn(extIds[turnPid], seconds);
    };
    /*
     * v1.7 (SPEC 12) : a.holdTurn(on) fige le chrono du tour en cours tant que on vaut true, pour que le temps ne
     * décompte que la réflexion et pas une animation du jeu. TURN_HOLD_MAX secondes de gel cumulé au plus par tour,
     * puis le chrono repart seul ; un tour neuf, une résolution ou une phase tous ensemble le rendent dégelé. Chaque gel
     * et chaque dégel redisent le tour avec le temps restant (held: true au gel), pour que la barre de l'hôte et celle du
     * téléphone se figent puis repartent ; dans turnStart, l'annonce du tour qui suit le porte. Rappeler la même valeur
     * ne change rien, si bien qu'un jeu peut l'appeler à chaque pas ; figer quand la borne du tour est épuisée est sans
     * effet. Comme a.limitTurn, elle existe dans tous les modes : hors de turns et mixed, avec autre chose qu'un booléen
     * ou pour figer pendant une résolution (déjà figée), sans effet et l'écart M1.
     */
    a.holdTurn = function (on) {
      if (drawOpen) { fault('A8', 'a.holdTurn appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (!turnMode) { fault('M1', 'a.holdTurn hors des modes turns et mixed, ignoré'); return; }
      if (on !== true && on !== false) { fault('M1', 'a.holdTurn(on) : on vaut true ou false, ignoré'); return; }
      if (on && turnWait > 0) {
        fault('M1', 'a.holdTurn(true) pendant la résolution d\'un coup, ignoré : le chrono y est déjà figé');
        return;
      }
      if (on === turnHeld || ended || turnPid < 0 || togetherLeft > 0) return;
      if (on && (turnAction !== null || turnHoldUsed >= TURN_HOLD_MAX * FPS)) return;
      turnHeld = on;
      if (!turnStarting) announceTurn(extIds[turnPid], turnLeft / FPS);
    };

    /* ===== Formats (SPEC 14, PROTOCOL 11.1 ; agent noyau-formats) : début du bloc =====
     * Aventure (niveaux et carte « NIVEAU n / total »), survie (fin quand plus personne n'est en jeu,
     * record), coopération (victoire ou défaite communes) et a.ramp. Ce qui décide de la suite (niveau,
     * gel de la carte, départ du niveau, issue, record) entre dans snapshot() et hash() par formatFields,
     * seulement pour un jeu qui déclare un format ou un but : l'empreinte des jeux de la v1.3 ne change pas.
     * Comme a.together, les fonctions existent partout ; un appel déplacé est sans effet et compté.
     */
    var format = formatOf(def);
    var adventure = format === 'adventure';
    var survival = format === 'survival';
    var coop = goalOf(def) === 'coop';
    var formatsOn = format !== 'round' || coop;
    var stageTotal = adventure ? def.stages : 1;
    var stageN = 1;
    var stageCard = 0;      // pas restants de la carte du niveau : le jeu est figé tant qu'il en reste
    var stageFrom = 0;      // premier pas joué du niveau en cours, origine de a.ramp en aventure
    var stageAsk = false;   // a.nextStage() appelé pendant ce pas, appliqué à la fin du pas
    var stageShown = 0;     // dernier niveau annoncé par hooks.stage
    var outcome = null;     // 'win' ou 'lose' en coopération, dès que l'issue est décidée
    // PROTOCOL 11.1 : le record ne vaut qu'en survie ; ailleurs a.best reste à 0.
    // NOTE 2026-11 (SDK-2, v1.7) : cfg.best est le record du mode joué, que l'hôte tient par mode ; survival se lit
    // dans la définition résolue, donc seul un mode en survie a un record, même si la base ne l'est pas.
    var best = survival && isNum(cfg.best) && cfg.best > 0 ? cfg.best : 0;
    // coopEnd : a.end() en coopération (P3) ; formatRefused : a.nextStage, a.win ou a.lose hors de leur cadre.
    stats.coopEnd = 0;
    stats.formatRefused = 0;

    Object.defineProperty(a, 'stage', { enumerable: true, get: function () { return stageN; } });
    Object.defineProperty(a, 'stages', { enumerable: true, get: function () { return stageTotal; } });
    Object.defineProperty(a, 'best', { enumerable: true, get: function () { return best; } });
    // Pendant la carte, le jeu est figé : un appel tardif ne fait pas sauter un niveau.
    a.nextStage = function () {
      if (!adventure) { stats.formatRefused++; return; }
      if (!ended && stageCard === 0) stageAsk = true;
    };
    a.win = function () { decide('win'); };
    a.lose = function () { decide('lose'); };
    a.ramp = function (from, to) {
      if (!isNum(from) || !isNum(to)) return isNum(from) ? from : 0;
      return from + (to - from) * rampProgress();
    };

    // La première issue l'emporte ; comme a.end, une fin demandée avant 5 secondes est différée (D3).
    function decide(result) {
      if (!coop) { stats.formatRefused++; return; }
      if (ended || outcome !== null) return;
      if (frame < LIMITS.minEndSeconds * FPS) fault('D3', 'a.' + result + '() appelé avant 5 secondes, fin différée');
      outcome = result;
      endAsked = true;
    }
    // En aventure, un niveau « dure » sa part de duration : la rampe y monte, puis reste au sommet.
    function rampProgress() {
      // v1.14 : sur l'horloge de jeu, la rampe monte au rythme de la partie (gameAt(f) vaut f au cran par défaut).
      if (!adventure) return clamp(gameFrame() / totalFrames, 0, 1);
      return clamp((gameFrame() - gameAt(stageFrom)) / (totalFrames / stageTotal), 0, 1);
    }
    // Début d'un niveau : le jeu le prépare, puis la carte le fige 1,5 s ; a.ramp repart après la carte.
    function enterStage() {
      stageCard = STAGE_CARD_FRAMES;
      stageFrom = frame + STAGE_CARD_FRAMES;
      def.stage(state, a);
      stageAsk = false;
    }
    // step() n'appelle pas update tant que la carte du niveau est à l'écran (v1.7 : ou une carte de manche, bloc Manches).
    function stageFrozen() {
      return stageCard > 0 || roundCard > 0;
    }
    function announceStage() {
      if (!adventure || stageShown === stageN) return;
      stageShown = stageN;
      if (typeof hooks.stage === 'function') hooks.stage(stageN, stageTotal);
    }
    // Fin du pas : niveau suivant ou fin de l'aventure, fin de la survie quand plus personne n'est en jeu.
    function formatStep() {
      announceStage();
      if (stageCard > 0) stageCard--;
      if (stageAsk) nextStageNow();
      if (survival && !endAsked && everyoneOut()) {
        endAsked = true;
        if (coop && outcome === null) outcome = 'lose';
      }
    }
    // Au dernier niveau, a.nextStage() termine l'aventure : en coopération, c'est la victoire.
    function nextStageNow() {
      stageAsk = false;
      if (stageN < stageTotal) {
        stageN++;
        enterStage();
        announceStage();
        return;
      }
      endAsked = true;
      if (coop && outcome === null) outcome = 'win';
    }
    function everyoneOut() {
      for (var i = 0; i < n; i++) if (!out[i]) return false;
      return true;
    }
    // Au bout du temps, l'issue commune : défaite en manche et en aventure, victoire en survie (SPEC 14).
    function formatFinish(why) {
      if (coop && outcome === null) outcome = survival && why === 'time' ? 'win' : 'lose';
    }
    // Score qui compte pour le record : celui de l'équipe en coopération, le meilleur score sinon.
    function recordScore() {
      var team = 0;
      var top = 0;
      for (var i = 0; i < n; i++) {
        team += scores[i];
        top = Math.max(top, scores[i]);
      }
      return coop ? team : top;
    }
    // PROTOCOL 11.1 : issue et score d'équipe (null hors coopération), record (seulement en survie).
    function formatResult(res) {
      res.outcome = coop ? outcome : null;
      res.teamScore = coop ? recordScore() : null;
      // v1.14 (PROTOCOL 25.3) : une survie jouée sous « Normale » ne bat pas le record ; l'hôte ne l'envoie pas non plus.
      res.record = survival && !paceSlowed() && recordScore() > best;
      return res;
    }
    // Instantané (bloc Miroir) : champ formats, absent pour un jeu qui ne déclare ni format ni but.
    function formatFields() {
      return { stage: stageN, card: stageCard, from: stageFrom, outcome: outcome, best: best };
    }
    function restoreFormats(f) {
      if (!formatsOn || !isObj(f)) return;
      stageN = isInt(f.stage) ? clamp(f.stage, 1, stageTotal) : 1;
      stageCard = isInt(f.card) && f.card > 0 ? f.card : 0;
      stageFrom = isInt(f.from) ? f.from : 0;
      outcome = f.outcome === 'win' || f.outcome === 'lose' ? f.outcome : null;
      best = isNum(f.best) && f.best > 0 ? f.best : 0;
      stageAsk = false;
      // Le niveau en cours sera annoncé de nouveau : un hôte qui reprend une partie le relaie aux manettes.
      stageShown = 0;
    }
    function drawStageCard() {
      if (!adventure || stageCard <= 0 || ended) return;
      surface.alpha(0.85);
      surface.rect(0, TOP, W, H - TOP, PALETTE.bg);
      surface.alpha(1);
      var label = 'NIVEAU ' + stageN + ' / ' + stageTotal;
      drawText(label, Math.round((W - textWidth(label, 2)) / 2), Math.round((H + TOP) / 2) - 7, PALETTE.yellow, 2);
    }
    // Survie : chrono et record se partagent le centre du bandeau, en petite police (SPEC 14).
    function drawBestChrono(label, urgent) {
      paintTiny(surface, label, Math.round((W - tinyWidth(label)) / 2), 1, urgent ? PALETTE.red : HUD_INK);
      var rec = 'REC ' + scoreLabel(Math.max(best, recordScore()));
      paintTiny(surface, rec, Math.round((W - tinyWidth(rec)) / 2), 7, PALETTE.yellow);
    }
    // Fin de partie : VICTOIRE ou DEFAITE en coopération (la police n'a pas d'accents), CLASSEMENT sinon.
    function drawEndTitle(top) {
      var win = outcome === 'win';
      var title = coop ? (win ? 'VICTOIRE' : 'DEFAITE') : 'CLASSEMENT';
      var color = coop ? (win ? PALETTE.green : PALETTE.red) : PALETTE.cyan;
      drawText(title, Math.round((W - textWidth(title, 2)) / 2), top, color, 2);
    }
    // Sous le classement : score de l'équipe en coopération, NOUVEAU RECORD en survie.
    function drawEndNote(y) {
      var note = coop ? 'EQUIPE : ' + recordScore() : '';
      if (survival && !paceSlowed() && recordScore() > best) note = (note ? note + '  ' : '') + 'NOUVEAU RECORD';
      if (note) drawText(note, Math.round((W - textWidth(note, 1)) / 2), y, PALETTE.yellow, 1);
    }
    // ===== Formats : fin du bloc =====

    /* ===== Manches (v1.7, PROTOCOL 17.3) : début du bloc =====
     * Format match : le noyau compte les manches, montre « MANCHE n », « MANCHE POUR X » ou « MANCHE NULLE » (90 pas,
     * jeu figé, tours compris), rend tout le monde à la partie entre deux manches et finit le match (reason 'match').
     * Compteurs et carte entrent dans snapshot() et hash() par matchFields, seulement en match : l'empreinte des autres
     * jeux ne change pas. Comme a.nextStage, les fonctions existent partout ; un appel déplacé est compté, sans effet.
     */
    var matchMode = format === 'match';
    // v1.13 (rounds.option) : les manches à gagner sont la valeur choisie au salon ; tout ce qui suit lit roundRule
    // (fin du match, cartes, BALLE DE MATCH, result().rounds, remboursement d'un remplaçant).
    var roundTick = matchMode ? roundsOptionOf(def) : null;
    var roundWins = !matchMode ? 1 : roundTick !== null ? resolveOptions(def, cfg.options)[def.rounds.option] : def.rounds.wins;
    var roundRule = Object.freeze(matchMode ? { wins: roundWins, max: def.rounds.max } : { wins: 1, max: 1 });
    var roundN = 1;
    var roundWon = given.map(function () { return 0; });
    var roundCard = 0;      // pas restants de la carte en cours : le jeu est figé tant qu'il en reste
    var roundKind = null;   // carte en cours : 'start' (MANCHE n), 'win' (MANCHE POUR X) ou 'draw' (MANCHE NULLE)
    var roundWinner = -1;   // indice du vainqueur de la manche qui vient de finir, -1 pour une manche nulle
    var roundAsk = null;    // a.roundEnd pendant ce pas : { winner }, appliqué à la fin du pas
    var matchOver = false;  // match joué : step() le finit dans le même pas
    stats.roundEnds = 0;

    Object.defineProperty(a, 'round', { enumerable: true, get: function () { return roundN; } });
    Object.defineProperty(a, 'rounds', { enumerable: true, get: function () { return roundRule; } });
    a.roundWins = function (p) {
      var i = pidOf(p, 'a.roundWins');
      return i < 0 ? 0 : roundWon[i];
    };
    // Vainqueur de la manche (joueur ou id), null pour une manche nulle ; le premier appel du pas compte.
    a.roundEnd = function (p) {
      if (!matchMode) { stats.formatRefused++; return; }
      if (drawOpen) { fault('A8', 'a.roundEnd appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (ended || roundCard > 0 || roundAsk !== null) return;
      var draw = p === null || p === undefined;
      var i = draw ? -1 : pidOf(p, 'a.roundEnd');
      if (!draw && i < 0) return;
      roundAsk = { winner: i };
    };
    /* ===== Camps (v1.10, SPEC §14, P10, PROTOCOL 20.7) : début du bloc =====
     * a.side(p) : 0 ou 1, -1 chacun pour soi. a.winSide(side) : en match, la manche au camp ; en manche, la partie, qui
     * finit comme par a.end() (D3 compris). sideForced garde ce camp vainqueur : il entre dans l'instantané.
     * NOTE 2026-12 : en camps, une manche gagnée compte pour chaque membre du camp (closeRound) : a.roundWins, la fin
     * du match et les couronnes du bandeau se lisent alors par camp sans autre état.
     */
    var sideForced = -1;
    a.side = function (p) {
      var i = pidOf(p, 'a.side');
      return i < 0 || sidesT === 0 ? -1 : sideOf[i];
    };
    a.winSide = function (side) {
      if (drawOpen) { fault('A8', 'a.winSide appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (sidesT === 0 || (side !== 0 && side !== 1)) {
        fault('P10', 'a.winSide : 0 ou 1, et seulement dans une partie en camps');
        return;
      }
      if (matchMode) { a.roundEnd(players[sideOf.indexOf(side)]); return; }
      if (ended || sideForced >= 0) return;
      sideForced = side;
      a.end();
    };
    /*
     * v1.15 (PROTOCOL 27.4) : place d'arrivée, à part du score. NOTE 2026-12 (2.12.1) : le Plateau de Boom Royal codait
     * la place dans le score pour que le podium trie juste, et le bandeau montrait « 3059 » (CLARTE.md, constat 7).
     */
    a.setPlace = function (p, rank) {
      if (drawOpen) { fault('A8', 'a.setPlace appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      var i = pidOf(p, 'a.setPlace');
      if (i < 0) return;
      if (!isInt(rank) || rank < 0 || rank > Math.max(8, n)) { fault('E5', 'a.setPlace : place entière de 0 à 8, ignorée'); return; }
      if (rank > 0) placed = true;
      places[i] = rank;
    };
    // Score d'un camp : la somme de ceux de ses membres.
    function sideScores() {
      var sc = [0, 0];
      for (var i = 0; i < n; i++) sc[sideOf[i]] += scores[i];
      return sc;
    }
    /*
     * Camp vainqueur, ou null à égalité parfaite : a.winSide d'abord, puis les manches gagnées (match), le score du
     * camp, enfin le dernier camp à garder un joueur en jeu (un camp jamais éliminé devant tous).
     */
    function sideWinner() {
      if (sideForced >= 0) return sideForced;
      var sc = sideScores();
      var won = [0, 0];
      var last = [0, 0];
      for (var i = 0; i < n; i++) {
        var s = sideOf[i];
        if (matchMode) won[s] = Math.max(won[s], roundWon[i]);
        last[s] = Math.max(last[s], out[i] ? outOrder[i] : Infinity);
      }
      if (won[0] !== won[1]) return won[0] > won[1] ? 0 : 1;
      if (sc[0] !== sc[1]) return sc[0] > sc[1] ? 0 : 1;
      if (last[0] !== last[1]) return last[0] > last[1] ? 0 : 1;
      return null;
    }
    // ===== Camps : suite du bloc plus bas (classement, bandeau, instantané) =====

    // Début d'une manche : le jeu la prépare, puis la carte « MANCHE n » le fige.
    function enterRound() {
      // v1.11 : début de la manche en cours, pour la longueur minimale du ralenti en match (PROTOCOL 22.1).
      roundFrom = frame;
      roundKind = 'start';
      roundCard = ROUNDS.CARD;
      def.round(state, a);
    }
    function matchFrozen() {
      return roundCard > 0;
    }
    // Fin du pas : manche demandée, carte qui s'écoule, puis manche suivante ou fin du match.
    function matchStep() {
      if (!matchMode || ended) return;
      if (roundAsk !== null) { closeRound(roundAsk.winner); return; }
      if (roundCard === 0 || --roundCard > 0) return;
      if (roundKind === 'start') { roundKind = null; return; }
      roundKind = null;
      if (matchDone()) matchOver = true;
      else nextRound();
    }
    function closeRound(winner) {
      roundAsk = null;
      if (winner >= 0 && sidesT > 0) {
        for (var j = 0; j < n; j++) if (sideOf[j] === sideOf[winner]) roundWon[j]++;
      } else if (winner >= 0) roundWon[winner]++;
      roundWinner = winner;
      roundKind = winner >= 0 ? 'win' : 'draw';
      roundCard = ROUNDS.CARD;
      stats.roundEnds++;
      // v1.10 (Q1-10) : la manche est finie, l'annonce en attente ne passera pas sur la carte.
      announceQueue.length = 0;
      // Personne n'a la main pendant la carte : le téléphone du joueur du tour le sait.
      if (turnMode && typeof hooks.turn === 'function') hooks.turn(null, 0);
    }
    function matchDone() {
      if (roundN >= roundRule.max) return true;
      for (var i = 0; i < n; i++) if (roundWon[i] >= roundRule.wins) return true;
      return false;
    }
    // Revie : out vidé et ordre d'élimination remis à zéro (le classement lit celui de la dernière manche).
    function nextRound() {
      roundN++;
      // v1.10 (Q1-10) : nouvelle manche du match, file vidée et refus des redites remis à zéro (BALLE DE MATCH redite).
      announceQueue.length = 0;
      announceSeen = Object.create(null);
      for (var i = 0; i < n; i++) { out[i] = false; outOrder[i] = 0; places[i] = 0; }
      outCounter = 0;
      if (turnMode) restartTurns();
      enterRound();
    }
    // Au tour par tour, nouveau premier joueur tiré d'un flux propre à la manche : a.rand n'en est pas décalé.
    // v1.7 (turn.order) : en 'random', le sens se tire aussi, second tirage du même flux, après le premier joueur.
    function restartTurns() {
      var draw = mulberry32(((seed ^ TURN_SEED_SALT) + Math.imul(roundN, 0x9E3779B9)) >>> 0);
      var first = Math.floor(draw() * n);
      turnDir = turnRandom && draw() < 0.5 ? -1 : 1;
      turnPid = first;
      turnLast = seatAt(posOf(first) - turnDir);
      turnNumber = 0;
      turnLeft = turnSeconds * FPS;
      turnLimit = 0;
      turnHeld = false;
      turnHoldUsed = 0;
      turnAction = null; turnActionWait = 0; turnWait = 0; turnWaitAction = null;
      togetherLeft = 0; togetherSeconds = 0; togetherAsk = 0;
    }
    // Instantané (bloc Miroir) : champ match, absent hors du format match.
    function matchFields() {
      return { round: roundN, won: roundWon.slice(), card: roundCard, kind: roundKind, winner: roundWinner };
    }
    function restoreMatch(f) {
      if (!matchMode || !isObj(f)) return;
      roundN = isInt(f.round) ? clamp(f.round, 1, roundRule.max) : 1;
      for (var i = 0; i < n; i++) {
        var w = Array.isArray(f.won) ? f.won[i] : 0;
        roundWon[i] = isInt(w) && w >= 0 ? Math.min(w, roundRule.max) : 0;
      }
      roundCard = isInt(f.card) && f.card > 0 ? Math.min(f.card, ROUNDS.CARD) : 0;
      roundKind = f.kind === 'start' || f.kind === 'win' || f.kind === 'draw' ? f.kind : null;
      roundWinner = isInt(f.winner) && f.winner >= 0 && f.winner < n ? f.winner : -1;
      if (roundKind === 'win' && roundWinner < 0) roundKind = 'draw';
      if (roundCard === 0) roundKind = null;
      roundAsk = null;
      matchOver = false;
    }
    // Carte de manche, à l'écran comme la carte de niveau ; le vainqueur à sa couleur.
    function drawRoundCard() {
      if (!matchMode || roundCard <= 0 || roundKind === null || ended) return;
      surface.alpha(0.85);
      surface.rect(0, TOP, W, H - TOP, PALETTE.bg);
      surface.alpha(1);
      var win = roundKind === 'win';
      // v1.10 : en camps, la manche va au camp, nommé A ou B comme dans la rotation du tour, à sa couleur.
      var camp = win && sidesT > 0 ? sideOf[roundWinner] : -1;
      var label = roundKind === 'start' ? 'MANCHE ' + roundN : camp >= 0 ? 'MANCHE POUR CAMP ' + 'AB'[camp] :
        win ? 'MANCHE POUR ' + players[roundWinner].name : 'MANCHE NULLE';
      var size = textWidth(label, 2) <= W - 8 ? 2 : 1;
      var y = Math.round((H + TOP) / 2) - 7;
      var tint = camp >= 0 ? sideColors[camp] : win ? players[roundWinner].color : PALETTE.yellow;
      drawText(label, Math.round((W - textWidth(label, size)) / 2), y, tint, size);
      // Sous la carte de départ : la règle du match, pour que tout le monde sache ce qu'il faut gagner.
      if (roundKind !== 'start') return;
      var rule = roundRule.wins + (roundRule.wins > 1 ? ' MANCHES GAGNANTES' : ' MANCHE GAGNANTE');
      /*
       * v1.10 (Q1-14, SPEC §23.1) : quand une place ou un camp est à une manche du but, la carte de départ le dit à la
       * place de la règle, à sa couleur (jaune s'ils sont plusieurs), pendant MATCH_POINT_FRAMES pas au plus.
       */
      var near = matchPointOf();
      if (near !== null && ROUNDS.CARD - roundCard < MATCH_POINT_FRAMES) {
        rule = 'BALLE DE MATCH';
        drawText(rule, Math.round((W - textWidth(rule, 1)) / 2), y + 22, near, 1);
        return;
      }
      drawText(rule, Math.round((W - textWidth(rule, 1)) / 2), y + 22, PALETTE.white, 1);
    }
    // v1.10 (Q1-14) : couleur de qui est à une manche du but (camp ou place), PALETTE.yellow à plusieurs, null sinon.
    function matchPointOf() {
      if (roundRule.wins < 2 || roundN < 2) return null;
      var who = [];
      for (var i = 0; i < n; i++) {
        if (roundWon[i] !== roundRule.wins - 1) continue;
        var css = sidesT > 0 ? sideColors[sideOf[i]] : players[i].color;
        if (who.indexOf(css) < 0) who.push(css);
      }
      return who.length === 0 ? null : who.length === 1 ? who[0] : PALETTE.yellow;
    }
    // ===== Manches : suite du bloc plus bas (carte, bandeau, classement, instantané) =====

    /* ===== Mode et sauvegarde du joueur (v1.7, PROTOCOL 17.2, 17.5) : début du bloc =====
     * a.variant : id du mode joué, ou null pour un jeu sans modes. a.save rend la sauvegarde de départ, la même chez
     * l'hôte et sur le miroir (snapshot() la porte) ; a.setSave pose la nouvelle, qui reste hors de l'état et sort
     * par k.result().saves. NOTE 2026-11 : appeler a.setSave pour un invité ou un robot rend false sans écart W1 :
     * le jeu n'a pas à trier ses joueurs, et sa simulation (tout le monde invité) ne doit pas en être tachée.
     */
    a.variant = variantId;
    /*
     * v1.10 (Q1-8, SPEC §23.2) : a.motion, réglage « Secousses et flashs » de l'écran, de 0 à 1, en lecture seule et
     * non énumérable (un jeu qui recopie a n'en voit rien). Le jeu le lit dans draw, jamais pour décider : le validateur
     * compare l'empreinte d'une manche jouée à 0 et à 1.
     */
    Object.defineProperty(a, 'motion', { get: function () { return motionNow; } });
    stats.saves = 0;
    a.save = function (p) {
      var i = pidOf(p, 'a.save');
      return i < 0 || startSaves[i] === null ? null : copyJson(startSaves[i]);
    };
    // v1.8 (SPEC 22) : mise suivie par p (0 s'il a passé, sans compte, ou sans bets) et partage de la cagnotte.
    a.stake = function (p) {
      var i = pidOf(p, 'a.stake');
      /*
       * NOTE 2026-12 : le noyau de ralenti lit ses propres mises, pas celles de la fin de partie. Il reçoit les mêmes
       * joueurs et le même pot que la manche, et restoreSubs puis mirrorSubs y rejouent chaque mise rendue à son pas :
       * a.stake y rend donc ce qu'il rendait en partie à ce pas (relecture 1 du lot 3, défaut 1).
       */
      return i < 0 ? 0 : stakes[i];
    };
    a.pot = function () { return potMode; };
    a.setSave = function (p, data) {
      if (drawOpen) { fault('A8', 'a.setSave appelé pendant draw, ignoré : le dessin ne fait que lire'); return false; }
      var i = pidOf(p, 'a.setSave');
      if (i < 0) return false;
      if (def.save !== true) { fault('W1', "a.setSave dans un jeu qui ne déclare pas save: true"); return false; }
      if (startSaves[i] === null) return false;
      var str = plainJson(data);
      if (str === null) { fault('W1', 'a.setSave : la sauvegarde doit être un objet simple'); return false; }
      if (str.length > SAVE.CHARS) { fault('W1', 'a.setSave : sauvegarde de plus de 2 000 caractères, ignorée'); return false; }
      /*
       * NOTE 2026-12 : le ralenti ne réécrit jamais une sauvegarde, mais il rend la réponse de la partie (false pour un
       * robot, une place sans sauvegarde, une sauvegarde trop grosse) : un jeu qui la garde dans s se rejoue pareil.
       */
      if (quietMode) return true;
      newSaves[i] = JSON.parse(str);
      stats.saves++;
      return true;
    };
    // k.result().saves : nouvelles sauvegardes par pid de l'hôte ; absent pour un jeu sans save.
    function savesOut(res) {
      if (def.save !== true) return res;
      var byPid = {};
      for (var i = 0; i < n; i++) if (newSaves[i] !== null) byPid[extIds[i]] = copyJson(newSaves[i]);
      res.saves = byPid;
      return res;
    }
    // ===== Mode et sauvegarde : fin du bloc (appels ailleurs : PHONE_REFUSED, k.result, instantané) =====

    /* ===== Habillage, musique de la manche (SPEC 16, PROTOCOL 11.1 ; agent noyau-habillage) : début du bloc =====
     * Le noyau choisit le thème et l'intensité, le son du navigateur les joue ; le validateur n'a pas de son
     * (audio null) et le miroir n'en joue pas. Rien ici n'entre dans l'état ni dans hash().
     * Placé avant le bloc Monde, qui gèle a : a.intensity doit exister avant.
     */
    /*
     * NOTE 2026-12 (v1.14, PROTOCOL 23.7, lot K1) : un miroir qui sert d'écran (écran distant, « Voir l'écran ») reçoit
     * music: true dans begin et joue alors la musique de la manche comme l'hôte (play, tense, boucles, atténuation) ;
     * le miroir d'un téléphone reste muet de musique. Un réglage de sortie : ni état, ni instantané, ni hash().
     */
    var musicMuted = cfg.mirror === true && cfg.music !== true;
    var musicTheme = musicMuted || typeof def.music !== 'string' ? 'aucune' : def.music;
    var musicOn = false;
    var musicWanted = 0.5;
    var musicSent = -1;
    // Dans les 10 dernières secondes, l'intensité monte seule vers 1 ; recalculée deux fois par seconde, par pas de 0,05.
    var RUSH_FRAMES = 10 * FPS;
    var MUSIC_EVERY = 30;

    /*
     * v1.8 (H7) : le son du navigateur apprend les recettes et les fichiers du jeu (sans effet pour un jeu sans sound).
     * NOTE 2026-11 : une musique de manche en fichier (sound.music.play) passe devant le thème synthétisé ; le son du
     * navigateur bascule seul sur sound.music.tense quand l'intensité monte (dernières secondes comprises).
     */
    if (audio && typeof audio.sound === 'function') audio.sound(def.sound);
    var filePlay = !musicMuted && isObj(def.sound) && isObj(def.sound.music) &&
      typeof def.sound.music.play === 'string';
    function musicTick() {
      if (!audio) return;
      if (filePlay) {
        if (typeof audio.phase !== 'function') return;
        if (!musicOn) { musicOn = true; audio.phase('play'); }
      } else {
        if (musicTheme === 'aucune' || typeof audio.music !== 'function') return;
        if (!musicOn) { musicOn = true; audio.music(musicTheme); }
      }
      if (frame % MUSIC_EVERY !== 0) return;
      var left = paceRate === null ? totalFrames - frame : hudLeft() * FPS;
      var rush = left < RUSH_FRAMES ? 1 - Math.max(0, left) / RUSH_FRAMES : 0;
      var v = Math.round((musicWanted + (1 - musicWanted) * rush) * 20) / 20;
      if (v !== musicSent && typeof audio.intensity === 'function') { musicSent = v; audio.intensity(v); }
    }
    function musicStop() {
      if (musicOn && typeof audio.music === 'function') audio.music('aucune');
      musicOn = false;
    }
    // SPEC 16 : a.intensity(v), de 0 à 1, règle tempo et énergie ; une valeur non numérique est ignorée.
    a.intensity = function (v) {
      if (quietMode) return;
      if (isNum(v)) musicWanted = clamp(v, 0, 1);
    };
    /*
     * v1.9 (SPEC 16, G5) : a.clock(secondes | null), appelé par update à chaque pas, met dans le bandeau le compte à
     * rebours de la mécanique (mort subite, mèche de l'étage) à la place du plafond de la partie, qui ne dit rien en
     * pleine manche. Remis à null au début de chaque pas : un jeu qui cesse de l'appeler retrouve le plafond. C'est un
     * effet, hors de snapshot() et hash() ; le miroir le retrouve en rejouant update.
     */
    var clockNow = null;
    var CLOCK_MAX = 5999;
    a.clock = function (v) {
      if (quietMode) return;
      if (drawOpen) { fault('A8', 'a.clock appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (v === null) { clockNow = null; return; }
      if (!isNum(v)) { fault('G5', 'a.clock attend un nombre de secondes ou null'); return; }
      // v1.14 : le jeu compte en secondes de jeu, le bandeau en secondes réelles.
      clockNow = clamp(paceRate === null ? v : v * paceRate[1] / paceRate[0], 0, CLOCK_MAX);
    };
    // ===== Habillage, musique : fin du bloc =====

    /* ===== Saisie (SPEC 17, PROTOCOL 13.1) : début du bloc =====
     * NOTE 2026-11 : un jeu demande quelques mots à un joueur (a.ask), le téléphone ouvre son clavier, la réponse
     * revient comme une entrée (k.setAnswer) et le jeu la lit (a.answer). ETAT V1.5 : demande courante, réponse,
     * nombre de demandes et pas d'ouverture décident de la suite ; askFields() les porte dans snapshot() et hash(),
     * seulement quand askUsed est vrai (une demande a été ouverte), pour qu'un jeu sans saisie garde son empreinte.
     * Une réponse reçue attend dans askPending jusqu'au début du pas suivant : comme latest, elle arrive au gré du
     * réseau, voyage dans la bande au pas où elle s'applique et reste hors de l'empreinte.
     * Placé avant le bloc Monde, qui gèle a.
     */
    var askReq = [];       // demande courante { id, text, max, open } ou null ; open passe à false dès la réponse
    var askAnswer = [];    // réponse lisible par a.answer, ou null
    var askCount = [];     // demandes ouvertes dans la manche (R2) ; donne aussi l'id de la suivante
    var askAt = [];        // pas où la demande courante a été ouverte : départ du délai de réponse d'un robot
    var askPending = [];   // réponse reçue, appliquée au début du pas suivant
    var askSent = [];      // id de la demande que le téléphone affiche (0 = aucune) ; message, donc hors de l'état
    var askUsed = false;
    for (var ai = 0; ai < n; ai++) {
      askReq.push(null);
      askAnswer.push(null);
      askCount.push(0);
      askAt.push(0);
      askPending.push(null);
      askSent.push(0);
    }
    // asks : demandes ouvertes ; answers : réponses appliquées ; askBad : écarts à R1 ; askRefused : demandes au-delà de R2.
    stats.asks = 0;
    stats.answers = 0;
    stats.askBad = 0;
    stats.askRefused = 0;

    a.ask = function (p, q) {
      var i = pidOf(p, 'a.ask');
      if (i < 0) return;
      // Jamais depuis phone (N3) ni depuis draw (A8) : une demande posée là dépendrait du rythme d'affichage,
      // qui n'est pas le même sur l'hôte et sur un miroir.
      if (phoneOpen) { phoneStats.refused++; return; }
      if (drawOpen) { fault('A8', 'a.ask appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      if (q === null || q === undefined) {
        // La fermeture part vers le téléphone en fin de pas (flushAsks), si le champ y était encore affiché.
        askReq[i] = null;
        askAnswer[i] = null;
        askPending[i] = null;
        return;
      }
      // R1 : pas de saisie en mode foule, un champ pour cent téléphones n'aurait pas de sens.
      if (crowd) { stats.askBad++; return; }
      var o = isObj(q) ? q : {};
      var bad = !isObj(q);
      var t = cleanText(typeof o.text === 'string' ? o.text : '');
      if (t.bad > 0) fault('G1', 'a.ask : caractère hors de la liste autorisée');
      var text = t.text.trim();
      if (text.length === 0 || text.length > ASK.TEXT) bad = true;
      text = text.length === 0 ? ASK_DEFAULT_TEXT : text.slice(0, ASK.TEXT).trim();
      var max = o.max;
      if (!isInt(max) || max < ASK.MIN || max > ASK.MAX) {
        bad = true;
        max = isNum(max) ? clamp(Math.round(max), ASK.MIN, ASK.MAX) : ASK.MAX;
      }
      // Valeur ramenée dans les bornes et écart compté : le validateur en fait R1, la partie continue.
      if (bad) stats.askBad++;
      var held = askReq[i];
      // Demande identique, ouverte ou déjà répondue : le jeu peut la redire à chaque pas sans rien changer.
      if (held !== null && held.text === text && held.max === max) return;
      if (askCount[i] >= ASK.PER_ROUND) { stats.askRefused++; return; }
      askCount[i]++;
      askReq[i] = { id: askCount[i], text: text, max: max, open: true };
      askAnswer[i] = null;
      askPending[i] = null;
      askAt[i] = frame;
      askUsed = true;
      stats.asks++;
    };
    // Lecture seule, permise dans draw et dans phone : null tant que le joueur n'a pas répondu à sa demande courante.
    a.answer = function (p) {
      var i = pidOf(p, 'a.answer');
      return i < 0 ? null : askAnswer[i];
    };
    // ===== Saisie : suite du bloc plus bas (réponses, robots, crochets, instantané), après Object.freeze(a) =====

    /* ===== Monde (SPEC 15, PROTOCOL 11.1 ; agent noyau-monde) : début du bloc =====
     * Une seule caméra, celle du grand écran, tenue par le noyau : elle cadre le groupe (group) ou
     * avance seule (scroll). Le jeu parle en coordonnées du monde ; l'écran montre le monde décalé de
     * (camX, camY) arrondis, si bien que le haut du cadre visible (a.view.y) tombe juste sous le
     * bandeau. Un monde de 180 de haut ne défile donc pas verticalement : c'est l'écran d'avant, élargi.
     * ETAT V1.4 : taille du monde, caméra, défilement, points suivis et carte décident de la suite
     * (a.keep, a.map.move) ; worldFields() les porte dans snapshot() et hash(), seulement quand
     * worldUsed est vrai (monde déclaré, carte chargée ou a.resize), pour qu'un jeu sans monde garde
     * exactement la même empreinte. Un jeu sans monde a une caméra immobile en (0, 0).
     */
    var VIEW_H = H - TOP;
    var CAMERA_EASE = 0.12;       // part de l'écart rattrapée à chaque pas : la caméra glisse sans à-coup
    var CAMERA_MAX_STEP = 8;      // pixels par pas au plus (480 par seconde)
    var CAMERA_DEAD_X = 24;       // le centre du groupe peut s'écarter d'autant sans faire bouger l'image
    var CAMERA_DEAD_Y = 16;
    var SCROLL_MAX = 480;         // a.scroll : pixels par seconde au plus, sur chaque axe
    var worldUsed = isObj(def.world);
    var worldW = worldUsed ? def.world.w : W;
    var worldH = worldUsed ? def.world.h : H;
    var worldBox = Object.freeze({ w: worldW, h: worldH });
    var cameraKind = cameraOf(def);
    var camX = 0;
    var camY = 0;
    var camPlaced = false;        // faux jusqu'au premier pas suivi d'un niveau : la caméra saute alors sur le groupe
    var scrollVX = 0;
    var scrollVY = 0;
    var tracked = [];             // [x, y] reçu par a.track pendant ce pas, ou null
    for (var ti = 0; ti < n; ti++) tracked.push(null);
    var map = null;               // { rows, tile, solid, hazard, platform } : voir loadMap
    var viewBox = null;
    var baseSurface = surface;
    var worldSurface = null;
    var drawOffX = 0;             // décalage du dessin du jeu ; 0 hors monde et sous g.fixed(true)
    var drawOffY = 0;
    stats.untracked = 0;          // O2 : pas où un joueur en jeu n'a pas été suivi
    stats.offView = 0;            // O2 : pas où le point suivi d'un joueur en jeu sort du cadre visible

    function bigWorld() {
      return worldW > W || worldH > H;
    }
    function refreshView() {
      viewBox = Object.freeze({ x: Math.round(camX), y: Math.round(camY) + TOP, w: W, h: VIEW_H });
    }
    function placeCamera(x, y) {
      camX = clamp(x, 0, worldW - W);
      camY = clamp(y, 0, worldH - H);
      refreshView();
    }
    refreshView();

    // Boîte des points suivis pendant ce pas pour les joueurs en jeu, ou null si personne ne l'a été.
    function groupBox() {
      var box = null;
      for (var i = 0; i < n; i++) {
        var t = tracked[i];
        if (t === null || out[i]) continue;
        if (box === null) box = { x0: t[0], x1: t[0], y0: t[1], y1: t[1] };
        box.x0 = Math.min(box.x0, t[0]);
        box.x1 = Math.max(box.x1, t[0]);
        box.y0 = Math.min(box.y0, t[1]);
        box.y1 = Math.max(box.y1, t[1]);
      }
      return box;
    }
    // Zone morte : tant que le centre du groupe reste à moins de dead pixels du centre de l'image, rien ne bouge.
    function aimAxis(cam, center, mid, dead) {
      var gap = center - (cam + mid);
      if (Math.abs(gap) <= dead) return cam;
      return cam + gap - (gap > 0 ? dead : -dead);
    }
    function glide(from, to) {
      return from + clamp((to - from) * CAMERA_EASE, -CAMERA_MAX_STEP, CAMERA_MAX_STEP);
    }
    /*
     * Le cadre visé contient le groupe dès qu'il tient dans l'image, et le cadre actuel aussi quand le jeu
     * appelle a.keep : glisser de l'un vers l'autre ne fait donc jamais sortir personne (O2).
     */
    function moveCamera() {
      var box = groupBox();
      if (!camPlaced) {
        if (box !== null) placeCamera((box.x0 + box.x1) / 2 - W / 2, (box.y0 + box.y1) / 2 - TOP - VIEW_H / 2);
        camPlaced = box !== null || cameraKind === 'scroll';
        return;
      }
      if (cameraKind === 'scroll') {
        placeCamera(camX + scrollVX * DT, camY + scrollVY * DT);
        return;
      }
      if (box === null) return;
      if (flatRender) { moveSoftCamera(box); return; }
      placeCamera(glide(camX, aimAxis(camX, (box.x0 + box.x1) / 2, W / 2, CAMERA_DEAD_X)),
        glide(camY, aimAxis(camY, (box.y0 + box.y1) / 2, TOP + VIEW_H / 2, CAMERA_DEAD_Y)));
    }
    /*
     * v1.10 (Q1-7, SPEC §15 et §23.1) : caméra douce d'un jeu plat. Quand l'ensemble des joueurs suivis change (une
     * élimination, un retour), le centre visé glisse de l'ancien au nouveau sur CAM_EASE.SECONDS au lieu de sauter ;
     * puis la boîte du groupe, élargie de CAM_EASE.MARGIN_X × MARGIN_Y, reste dans l'image quand elle y tient (aucun
     * joueur au bord, dans la zone sûre). NOTE 2026-12 : ces trois valeurs font bouger la caméra, donc a.keep : elles
     * vont dans worldFields (instantané, empreinte) d'un jeu plat ; un jeu pixel garde son instantané à l'octet.
     */
    var softMask = -1;            // joueurs suivis au pas d'avant (bit i), -1 avant le premier
    var softAim = null;           // centre visé au pas d'avant, [x, y]
    var softFrom = null;          // centre visé quand le groupe a changé
    var softLeft = 0;             // pas de glissement restants
    function moveSoftCamera(box) {
      var total = Math.round(CAM_EASE.SECONDS * FPS);
      var mask = 0;
      for (var i = 0; i < n; i++) if (tracked[i] !== null && !out[i]) mask |= 1 << i;
      var cx = (box.x0 + box.x1) / 2;
      var cy = (box.y0 + box.y1) / 2;
      if (softMask >= 0 && mask !== softMask && softAim !== null) { softFrom = softAim; softLeft = total; }
      softMask = mask;
      if (softLeft > 0 && softFrom !== null) {
        var t = 1 - softLeft / total;
        var u = t * t * (3 - 2 * t);
        cx = softFrom[0] + (cx - softFrom[0]) * u;
        cy = softFrom[1] + (cy - softFrom[1]) * u;
        softLeft--;
      }
      softAim = [cx, cy];
      var tx = aimAxis(camX, cx, W / 2, CAMERA_DEAD_X);
      var ty = aimAxis(camY, cy, TOP + VIEW_H / 2, CAMERA_DEAD_Y);
      var mx = CAM_EASE.MARGIN_X;
      var my = CAM_EASE.MARGIN_Y;
      if (box.x1 - box.x0 + 2 * mx <= W) tx = clamp(tx, box.x1 + mx - W, box.x0 - mx);
      if (box.y1 - box.y0 + 2 * my <= VIEW_H) ty = clamp(ty, box.y1 + my - TOP - VIEW_H, box.y0 - my - TOP);
      placeCamera(glide(camX, tx), glide(camY, ty));
    }
    // Écritures du monde : jamais depuis phone (lecture seule, SPEC 13) ni depuis draw, qui ne décide de rien.
    function worldWritable(fn) {
      if (phoneOpen) { phoneStats.refused++; return false; }
      if (drawOpen) { fault('O2', fn + ' appelé pendant draw, ignoré'); return false; }
      return true;
    }
    function setWorldSize(w, h) {
      worldUsed = true;
      worldW = w;
      worldH = h;
      worldBox = Object.freeze({ w: w, h: h });
      camPlaced = false;
      placeCamera(camX, camY);
    }

    a.track = function (p, x, y) {
      var i = pidOf(p, 'a.track');
      if (i < 0 || !worldWritable('a.track')) return;
      if (!isNum(x) || !isNum(y)) { fault('F16', 'a.track reçoit une coordonnée non finie'); return; }
      tracked[i] = [x, y];
    };
    // Vrai s'il a fallu retenir body : celui qui est en tête attend, celui qui traîne est poussé par le bord.
    a.keep = function (p, body) {
      if (p !== undefined && p !== null) pidOf(p, 'a.keep');
      if (!worldWritable('a.keep')) return false;
      if (!isObj(body) || !isNum(body.x) || !isNum(body.y) || !isNum(body.w) || !isNum(body.h)) {
        fault('F16', 'a.keep attend { x, y, w, h } finis');
        return false;
      }
      var x = clamp(body.x, viewBox.x, viewBox.x + W - body.w);
      var y = clamp(body.y, viewBox.y, viewBox.y + VIEW_H - body.h);
      if (x === body.x && y === body.y) return false;
      body.x = x;
      body.y = y;
      return true;
    };
    a.scroll = function (vx, vy) {
      if (!worldWritable('a.scroll')) return;
      scrollVX = isNum(vx) ? clamp(vx, -SCROLL_MAX, SCROLL_MAX) : 0;
      scrollVY = isNum(vy) ? clamp(vy, -SCROLL_MAX, SCROLL_MAX) : 0;
    };
    a.resize = function (w, h) {
      if (!worldWritable('a.resize')) return;
      var b = WORLD_BOUNDS;
      if (!isInt(w) || !isInt(h) || w < b.minW || w > b.maxW || h < b.minH || h > b.maxH) {
        fault('O1', 'a.resize attend w de 320 à 8000 et h de 180 à 8000, entiers');
        return;
      }
      setWorldSize(w, h);
    };
    Object.defineProperty(a, 'view', { enumerable: true, get: function () { return viewBox; } });
    Object.defineProperty(a, 'world', { enumerable: true, get: function () { return worldBox; } });

    /*
     * Carte de tuiles : les lignes sont copiées (le jeu ne la change que par a.map.set) et chaque
     * caractère reçoit une sorte. Un caractère cité deux fois est plein avant d'être un danger, danger
     * avant d'être une plateforme. Hors de la carte, tout est vide : une chute dans un trou sort du monde.
     */
    var TILE_EMPTY = 0;
    var TILE_SOLID = 1;
    var TILE_PLATFORM = 2;
    var TILE_HAZARD = 3;
    var MAP_DEFAULTS = { tile: 8, solid: '#', hazard: '^', platform: '-' };
    var MAP_CHARS_MAX = 16;
    var mapKinds = null;
    // v1.10 (a.map.orbit) : version des lignes chargées, pour ne rechercher leurs symétries qu'après un changement.
    var mapVersion = 0;
    var loadedOrbit = { version: -1, group: null };
    var namedOrbit = {};

    function charsOf(v, fallback) {
      return typeof v === 'string' ? v.slice(0, MAP_CHARS_MAX) : fallback;
    }
    function buildMap(rows, tile, solid, hazard, platform) {
      var kinds = Object.create(null);
      [[platform, TILE_PLATFORM], [hazard, TILE_HAZARD], [solid, TILE_SOLID]].forEach(function (pair) {
        for (var i = 0; i < pair[0].length; i++) kinds[pair[0].charAt(i)] = pair[1];
      });
      mapKinds = kinds;
      map = { rows: rows.slice(), tile: tile, solid: solid, hazard: hazard, platform: platform };
      mapVersion++;
    }
    function mapRowsOk(rows) {
      if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAP_MAX_ROWS) return false;
      var cols = typeof rows[0] === 'string' ? rows[0].length : 0;
      if (cols < 1 || cols > MAP_MAX_COLS || cols * rows.length > MAP_MAX_TILES) return false;
      return rows.every(function (r) { return typeof r === 'string' && r.length === cols; });
    }
    // La taille du monde suit la carte, sans descendre sous l'écran.
    function loadMap(rows, opts) {
      var o = isObj(opts) ? opts : {};
      var tile = o.tile === undefined ? MAP_DEFAULTS.tile : o.tile;
      if (!mapRowsOk(rows) || MAP_TILES.indexOf(tile) < 0) {
        fault('O1', 'a.map.load : lignes de même longueur, 1 000 colonnes, 1 000 lignes et 90 000 tuiles au plus, tile 8 ou 16');
        return false;
      }
      buildMap(rows, tile, charsOf(o.solid, MAP_DEFAULTS.solid), charsOf(o.hazard, MAP_DEFAULTS.hazard),
        charsOf(o.platform, MAP_DEFAULTS.platform));
      setWorldSize(Math.max(W, rows[0].length * tile), Math.max(H, rows.length * tile));
      return true;
    }
    function cellAt(col, row) {
      if (map === null || row < 0 || row >= map.rows.length || col < 0 || col >= map.rows[0].length) return '';
      return map.rows[row].charAt(col);
    }
    function kindAt(col, row) {
      var ch = cellAt(col, row);
      return ch === '' ? TILE_EMPTY : mapKinds[ch] || TILE_EMPTY;
    }
    // Bords exacts exclus : un corps posé au ras d'une tuile ne la touche pas (sinon il ne pourrait plus marcher).
    var SWEEP_EPS = 1e-6;
    function spanFirst(lo, t) { return Math.floor(lo / t + SWEEP_EPS); }
    function spanLast(lo, size, t) { return Math.ceil((lo + size) / t - SWEEP_EPS) - 1; }
    function columnBlocks(c, r0, r1) {
      for (var r = r0; r <= r1; r++) if (kindAt(c, r) === TILE_SOLID) return true;
      return false;
    }
    // Une plateforme ne retient que ce qui tombe dessus par le haut.
    function rowBlocks(r, c0, c1, falling) {
      for (var c = c0; c <= c1; c++) {
        var kind = kindAt(c, r);
        if (kind === TILE_SOLID || (falling && kind === TILE_PLATFORM)) return true;
      }
      return false;
    }
    /*
     * Balayage par axe, tuile par tuile entre le départ et l'arrivée : un corps lancé à n'importe quelle
     * vitesse s'arrête contre la première tuile qui le retient, sans jamais la sauter.
     */
    function sweepX(body, dx) {
      var t = map.tile;
      var r0 = spanFirst(body.y, t);
      var r1 = spanLast(body.y, body.h, t);
      var c;
      if (dx > 0) {
        var lastCol = spanLast(body.x + dx, body.w, t);
        for (c = Math.ceil((body.x + body.w) / t - SWEEP_EPS); c <= lastCol; c++) {
          if (columnBlocks(c, r0, r1)) { body.x = c * t - body.w; return true; }
        }
      } else {
        var firstCol = spanFirst(body.x + dx, t);
        for (c = spanFirst(body.x, t) - 1; c >= firstCol; c--) {
          if (columnBlocks(c, r0, r1)) { body.x = (c + 1) * t; return true; }
        }
      }
      body.x += dx;
      return false;
    }
    function sweepY(body, dy) {
      var t = map.tile;
      var c0 = spanFirst(body.x, t);
      var c1 = spanLast(body.x, body.w, t);
      var r;
      if (dy > 0) {
        var lastRow = spanLast(body.y + dy, body.h, t);
        for (r = Math.ceil((body.y + body.h) / t - SWEEP_EPS); r <= lastRow; r++) {
          if (rowBlocks(r, c0, c1, true)) { body.y = r * t - body.h; return true; }
        }
      } else {
        var firstRow = spanFirst(body.y + dy, t);
        for (r = spanFirst(body.y, t) - 1; r >= firstRow; r--) {
          if (rowBlocks(r, c0, c1, false)) { body.y = (r + 1) * t; return true; }
        }
      }
      body.y += dy;
      return false;
    }
    function onGround(body) {
      var t = map.tile;
      var bottom = (body.y + body.h) / t;
      var r = Math.round(bottom);
      return Math.abs(bottom - r) <= SWEEP_EPS && rowBlocks(r, spanFirst(body.x, t), spanLast(body.x, body.w, t), true);
    }
    // Danger touché n'importe où sur le trajet : la zone balayée par chaque axe, pas seulement l'arrivée.
    function touchesHazard(x0, y0, x1, y1) {
      var t = map.tile;
      var c1 = spanLast(x0, x1 - x0, t);
      var r1 = spanLast(y0, y1 - y0, t);
      for (var r = spanFirst(y0, t); r <= r1; r++) {
        for (var c = spanFirst(x0, t); c <= c1; c++) if (kindAt(c, r) === TILE_HAZARD) return true;
      }
      return false;
    }
    function moveBody(body, dx, dy) {
      var res = { hitX: false, hitY: false, ground: false, hazard: false };
      if (!worldWritable('a.map.move')) return res;
      if (!isObj(body) || !isNum(body.x) || !isNum(body.y) || !isNum(body.w) || !isNum(body.h) || body.w <= 0 || body.h <= 0) {
        fault('F16', 'a.map.move attend { x, y, w, h } finis, de taille positive');
        return res;
      }
      if (!isNum(dx) || !isNum(dy)) { fault('F16', 'a.map.move reçoit un déplacement non fini'); return res; }
      if (map === null) { body.x += dx; body.y += dy; return res; }
      var x0 = body.x;
      var y0 = body.y;
      if (dx !== 0) res.hitX = sweepX(body, dx);
      if (dy !== 0) res.hitY = sweepY(body, dy);
      res.ground = onGround(body);
      res.hazard = touchesHazard(Math.min(x0, body.x), y0, Math.max(x0, body.x) + body.w, y0 + body.h) ||
        touchesHazard(body.x, Math.min(y0, body.y), body.x + body.w, Math.max(y0, body.y) + body.h);
      return res;
    }
    /*
     * v1.10 (SPEC §15, PROTOCOL 20.3) : a.maps, copie profonde gelée faite une fois, la même sur l'hôte et sur le
     * miroir ; hors de snapshot(), de hash() et de meta() : les cartes sont dans le code, pas dans l'état.
     */
    var gameMaps = (function () {
      var out = {};
      if (!isObj(def.maps)) return Object.freeze(out);
      Object.keys(def.maps).forEach(function (id) {
        var m = def.maps[id];
        var starts = {};
        Object.keys(m.starts).forEach(function (n) {
          var at = m.starts[n].at.map(function (p) { return Object.freeze([p[0], p[1]]); });
          starts[n] = Object.freeze({ sym: m.starts[n].sym, at: Object.freeze(at) });
        });
        out[id] = Object.freeze({
          label: m.label, rows: Object.freeze(m.rows.slice()), solid: m.solid === undefined ? MAPS.SOLID : m.solid,
          starts: Object.freeze(starts)
        });
      });
      return Object.freeze(out);
    })();
    /*
     * a.map.orbit(col, row, id) : pure, permise partout (update, draw, phone, bot). Avec id, le groupe de starts[n]
     * pour l'effectif de la partie, sinon celui des symétries qui laissent la carte inchangée ; sans id, la carte
     * chargée telle qu'elle est maintenant (a.map.set compris). Groupes gardés : chercher les symétries d'une grande
     * carte à chaque appel coûterait 90 000 cases par lettre.
     */
    function mapOrbit(col, row, id) {
      if (!isInt(col) || !isInt(row)) return [];
      var rows;
      var group;
      if (id !== undefined && id !== null) {
        if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(gameMaps, id)) {
          fault('O6', 'a.map.orbit : carte inconnue de maps');
          return [];
        }
        rows = gameMaps[id].rows;
        var key = id + '|' + players.length;
        if (!Object.prototype.hasOwnProperty.call(namedOrbit, key)) {
          var st = gameMaps[id].starts[players.length];
          namedOrbit[key] = mapGroup(st ? st.sym : mapStableLetters(rows), rows[0].length, rows.length);
        }
        group = namedOrbit[key];
      } else {
        if (map === null) return [];
        rows = map.rows;
        if (loadedOrbit.version !== mapVersion) {
          loadedOrbit = { version: mapVersion, group: mapGroup(mapStableLetters(rows), rows[0].length, rows.length) };
        }
        group = loadedOrbit.group;
      }
      if (col < 0 || row < 0 || col >= rows[0].length || row >= rows.length) return [];
      return mapOrbitOf(group, col, row);
    }
    var mapApi = {
      /*
       * v1.10 (PROTOCOL 20.3) : arg peut être une carte de a.maps ; ses rows servent comme des lignes, son solid si
       * opts n'en donne pas. Rien de plus n'est retenu que pour des lignes : l'instantané ne change pas.
       */
      load: function (arg, opts) {
        if (!worldWritable('a.map.load')) return false;
        if (!isObj(arg) || !Array.isArray(arg.rows)) return loadMap(arg, opts);
        var o = {};
        if (isObj(opts)) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
        if (o.solid === undefined && typeof arg.solid === 'string') o.solid = arg.solid;
        return loadMap(arg.rows, o);
      },
      orbit: mapOrbit,
      at: function (x, y) {
        if (map === null || !isNum(x) || !isNum(y)) return '';
        return cellAt(Math.floor(x / map.tile), Math.floor(y / map.tile));
      },
      set: function (col, row, ch) {
        if (!worldWritable('a.map.set') || map === null) return;
        if (!isNum(col) || !isNum(row)) { fault('F16', 'a.map.set reçoit une case non finie'); return; }
        // Hors de la carte ou caractère invalide : sans effet, comme une tuile qu'on ne peut pas casser.
        if (!isInt(col) || !isInt(row) || typeof ch !== 'string' || ch.length !== 1 || cellAt(col, row) === '') return;
        var line = map.rows[row];
        map.rows[row] = line.slice(0, col) + ch + line.slice(col + 1);
        mapVersion++;
      },
      // Centres des tuiles de ce caractère, ligne par ligne : départs, pièces, ennemis.
      find: function (ch) {
        var found = [];
        if (map === null || typeof ch !== 'string' || ch.length !== 1) return found;
        var half = map.tile / 2;
        for (var r = 0; r < map.rows.length; r++) {
          var line = map.rows[r];
          for (var c = line.indexOf(ch); c >= 0; c = line.indexOf(ch, c + 1)) {
            found.push({ x: c * map.tile + half, y: r * map.tile + half });
          }
        }
        return found;
      },
      move: moveBody
    };
    Object.defineProperty(mapApi, 'cols', { enumerable: true, get: function () { return map === null ? 0 : map.rows[0].length; } });
    Object.defineProperty(mapApi, 'rows', { enumerable: true, get: function () { return map === null ? 0 : map.rows.length; } });
    Object.defineProperty(mapApi, 'tile', { enumerable: true, get: function () { return map === null ? MAP_DEFAULTS.tile : map.tile; } });
    a.map = Object.freeze(mapApi);
    a.maps = gameMaps;

    /*
     * Le dessin du jeu passe par une surface qui décale chaque tracé de la caméra : les surfaces gardent
     * leurs coupes en coordonnées d'écran, et le tremblement passe toujours par offset. Bandeau, tour et
     * classement se dessinent sur la surface d'origine, jamais décalés.
     */
    function shiftSurface(base) {
      var s = Object.create(base);
      s.rect = function (x, y, w, h, css) { base.rect(x - drawOffX, y - drawOffY, w, h, css); };
      s.frame = function (x, y, w, h, css) { base.frame(x - drawOffX, y - drawOffY, w, h, css); };
      s.circle = function (x, y, r, css) { base.circle(x - drawOffX, y - drawOffY, r, css); };
      s.ring = function (x, y, r, css) { base.ring(x - drawOffX, y - drawOffY, r, css); };
      s.line = function (x1, y1, x2, y2, css) { base.line(x1 - drawOffX, y1 - drawOffY, x2 - drawOffX, y2 - drawOffY, css); };
      s.poly = function (points, css) {
        base.poly(points.map(function (pt) { return [pt[0] - drawOffX, pt[1] - drawOffY]; }), css);
      };
      if (typeof base.text === 'function') {
        s.text = function (str, x, y, css, size) { base.text(str, x - drawOffX, y - drawOffY, css, size); };
      }
      if (typeof base.image === 'function') {
        s.image = function (asset, x, y, w, h, flipX) { base.image(asset, x - drawOffX, y - drawOffY, w, h, flipX); };
      }
      return s;
    }
    // on : coordonnées du monde (seulement si le jeu en a un) ; off : coordonnées d'écran.
    function worldDraw(on) {
      var shift = on && worldUsed;
      if (shift && worldSurface === null) worldSurface = shiftSurface(baseSurface);
      surface = shift ? worldSurface : baseSurface;
      drawOffX = shift ? viewBox.x : 0;
      drawOffY = shift ? viewBox.y - TOP : 0;
    }
    function fixedDraw(on) {
      if (drawOpen && !phoneOpen) worldDraw(!on);
    }
    // O3 : seules les tuiles du cadre visible sont proposées au jeu, jamais les 90 000 d'une grande carte.
    function drawTiles(fn) {
      if (!drawOpen || phoneOpen || map === null || typeof fn !== 'function') return;
      var t = map.tile;
      var r1 = Math.min(map.rows.length - 1, Math.floor((viewBox.y + VIEW_H - 1) / t));
      var c1 = Math.min(map.rows[0].length - 1, Math.floor((viewBox.x + W - 1) / t));
      for (var r = Math.max(0, Math.floor(viewBox.y / t)); r <= r1; r++) {
        for (var c = Math.max(0, Math.floor(viewBox.x / t)); c <= c1; c++) fn(map.rows[r].charAt(c), c * t, r * t, t);
      }
    }

    // O2 : un pas compte une fois, quel que soit le nombre de joueurs en faute.
    function checkFraming() {
      if (!bigWorld()) return;
      var missing = false;
      var outside = false;
      for (var i = 0; i < n; i++) {
        var t = tracked[i];
        if (out[i]) continue;
        if (t === null) missing = true;
        else if (t[0] < viewBox.x || t[0] > viewBox.x + W || t[1] < viewBox.y || t[1] > viewBox.y + VIEW_H) outside = true;
      }
      if (missing) stats.untracked++;
      if (outside) stats.offView++;
    }
    // Après chaque update : la caméra suit ce que le jeu vient d'annoncer, puis O2 se vérifie sur le cadre obtenu.
    // hold (v1.10, Q1-12) : gel de tout l'écran, la caméra ne bouge pas ; les suivis du pas se vident quand même.
    function stepWorld(hold) {
      if (!worldUsed) return;
      if (!hold) {
        moveCamera();
        checkFraming();
      }
      for (var i = 0; i < n; i++) tracked[i] = null;
    }
    // Instantané du monde (PROTOCOL 9.3 et 11.1) : les nombres passent par JSON sans perte, le miroir repart pile au même point.
    function worldFields() {
      var m = map === null ? null : { rows: map.rows.slice(), tile: map.tile, solid: map.solid, hazard: map.hazard, platform: map.platform };
      var fields = {
        w: worldW, h: worldH, x: camX, y: camY, placed: camPlaced, vx: scrollVX, vy: scrollVY,
        tracked: JSON.parse(JSON.stringify(tracked)), map: m
      };
      // v1.10 (Q1-7) : glissement de la caméra douce, en rendu plat seulement.
      if (flatRender) fields.soft = [softMask, softAim, softFrom, softLeft];
      return fields;
    }
    function restoreWorld(wf) {
      if (!isObj(wf) || !isInt(wf.w) || !isInt(wf.h)) return;
      worldUsed = true;
      worldW = wf.w;
      worldH = wf.h;
      worldBox = Object.freeze({ w: worldW, h: worldH });
      camX = isNum(wf.x) ? wf.x : 0;
      camY = isNum(wf.y) ? wf.y : 0;
      camPlaced = wf.placed === true;
      scrollVX = isNum(wf.vx) ? wf.vx : 0;
      scrollVY = isNum(wf.vy) ? wf.vy : 0;
      for (var i = 0; i < n; i++) {
        var t = Array.isArray(wf.tracked) ? wf.tracked[i] : null;
        tracked[i] = Array.isArray(t) && isNum(t[0]) && isNum(t[1]) ? [t[0], t[1]] : null;
      }
      var sf = Array.isArray(wf.soft) ? wf.soft : [];
      var xy = function (v) { return Array.isArray(v) && isNum(v[0]) && isNum(v[1]) ? [v[0], v[1]] : null; };
      softMask = isInt(sf[0]) ? sf[0] : -1;
      softAim = xy(sf[1]);
      softFrom = xy(sf[2]);
      softLeft = isInt(sf[3]) && sf[3] > 0 ? sf[3] : 0;
      var m = wf.map;
      if (isObj(m) && mapRowsOk(m.rows) && MAP_TILES.indexOf(m.tile) >= 0) {
        buildMap(m.rows, m.tile, charsOf(m.solid, ''), charsOf(m.hazard, ''), charsOf(m.platform, ''));
      } else {
        map = null;
      }
      refreshView();
    }
    // ===== Monde : fin du bloc (appels ailleurs : checkDef, meta, step, render, g.text, g.tag, drawEffects, g, instantané) =====

    /* ===== Ralenti du coup décisif (v1.11, SPEC §8, E16, PROTOCOL 22.1) : début du bloc =====
     * NOTE 2026-12 : le jeu désigne le coup (a.highlight, dans update) ; seul un noyau créé avec replay: true le
     * retient. Rien ici n'entre dans snapshot() ni dans hash() : le ralenti se rejoue dans un second noyau (quiet), le
     * noyau vivant ne fait que garder ses copies et ses entrées. Placé avant le gel de a.
     */
    var replayOn = cfg.replay === true && !quietMode;
    var replayDead = false;   // copie trop grosse : plus de ralenti pour cette partie
    var updateOpen = false;   // vrai pendant def.update : seule place de a.highlight
    var roundFrom = 0;        // pas d'entrée dans la manche en cours (match), posé par enterRound
    var hl = null;            // { step, who, by, label, hash } : dernier a.highlight retenu
    var replayInfo = null;    // noyau quiet : { who, by, label, mark, hash } du clip chargé
    if (replayOn) { stats.replayDiverged = 0; stats.replayTooBig = false; stats.replayRing = 0; }
    function hlId(p) {
      var id = isObj(p) ? p.id : p;
      return isInt(id) && id >= 0 && id < n ? id : -1;
    }
    a.highlight = function (o) {
      if (!updateOpen) { fault('E16', 'a.highlight appelé hors de update, ignoré'); return; }
      var who = isObj(o) ? hlId(o.who) : -1;
      var by = isObj(o) && o.by !== undefined && o.by !== null ? hlId(o.by) : null;
      var t = isObj(o) && typeof o.label === 'string' ? cleanText(o.label) : null;
      var label = t === null ? '' : t.text.trim();
      if (who < 0 || by === -1 || label.length === 0) {
        fault('E16', 'a.highlight attend { who, by, label } : joueurs de a.players et label de 1 à 16 caractères, ignoré');
        return;
      }
      if (t.bad > 0) fault('G1', 'a.highlight : caractère hors de la liste autorisée');
      if (label.length > REPLAY.LABEL) {
        fault('E16', 'a.highlight : label de plus de 16 caractères, coupé');
        label = label.slice(0, REPLAY.LABEL).trim();
      }
      if (!replayOn || replayDead) return;
      // Le dernier appel compte ; son empreinte se prend à la fin du pas (step), après update.
      hl = { step: frame, who: who, by: by, label: label, hash: null };
    };
    /*
     * { who, by, label, at } dans draw d'un noyau de ralenti, at = 0 sur l'image du pas marqué ; null partout ailleurs.
     * NOTE 2026-12 (fusion de la 2.11.0) : non énumérable, comme a.motion. Boom Royal copie a dans update
     * (Object.assign, appuis gardés d'un gel) : une copie lisait l'accesseur et levait E16 sans que le jeu lise le ralenti.
     */
    Object.defineProperty(a, 'replaying', { get: function () {
      if (updateOpen) { fault('E16', 'a.replaying lu dans update : il ne se lit que dans draw'); return null; }
      if (replayInfo === null || !drawOpen || phoneOpen) return null;
      return { who: replayInfo.who, by: replayInfo.by, label: replayInfo.label, at: replayInfo.mark + 1 - frame };
    } });
    // ===== Ralenti : suite du bloc plus bas (anneau, clip, chargement), après le bloc Miroir =====
    Object.freeze(a);

    /* ===== Saisie (SPEC 17, PROTOCOL 13.1) : suite du bloc =====
     * Chemin d'une réponse : k.setAnswer (téléphone, par l'hôte), def.bot ou la phrase par défaut (robot), ou la
     * bande (miroir) la posent dans askPending ; applyAnswers la rend lisible au début du pas suivant ; flushAsks
     * dit aux téléphones, en fin de pas, quels champs s'ouvrent et se ferment. La fermeture sert d'accusé.
     */
    // Hôte seulement : la réponse d'un téléphone. Rend false sans rien changer si elle ne répond à aucune demande ouverte.
    function setAnswer(pid, id, text) {
      var i = indexOfExt(pid);
      // Miroir : les réponses n'arrivent que par les bandes. Un robot répond tout seul.
      if (mirrorMode || ended || i < 0 || bots[i]) return false;
      var q = askReq[i];
      // L'id écarte la réponse à une demande déjà fermée ou remplacée, encore en route sur le réseau.
      if (q === null || !q.open || q.id !== id) return false;
      var str = tidyAnswer(text, q.max);
      if (str.length === 0) return false;
      askPending[i] = str;
      return true;
    }
    // Robot : le texte rendu par def.bot devient sa réponse, appliquée au pas suivant comme celle d'un téléphone.
    function botAnswer(i, raw) {
      var q = askReq[i];
      if (q === null || !q.open || askPending[i] !== null || !isObj(raw) || typeof raw.text !== 'string') return;
      var str = tidyAnswer(raw.text, q.max);
      if (str.length > 0) askPending[i] = str;
    }
    // Phrase par défaut d'un robot : la première qui tient dans max, à partir d'un rang qui varie d'un robot et d'une
    // demande à l'autre. Aucun tirage : le hasard du jeu ne dépend pas de la présence d'un robot.
    function botLine(i, q) {
      var lines = ASK.BOT_LINES;
      for (var d = 0; d < lines.length; d++) {
        var line = lines[(i + q.id + d) % lines.length];
        if (line.length <= q.max) return line;
      }
      return lines[0];
    }
    // Début du pas, avec les entrées : chaque réponse en attente devient lisible et ferme sa demande.
    function applyAnswers() {
      if (!askUsed) return;
      for (var i = 0; i < n; i++) {
        var q = askReq[i];
        if (q === null || !q.open) { askPending[i] = null; continue; }
        // Un robot dont def.bot n'a rien écrit répond tout seul, BOT_STEPS pas après la demande (SPEC 17).
        if (askPending[i] === null && bots[i] && frame - askAt[i] >= ASK.BOT_STEPS) askPending[i] = botLine(i, q);
        if (askPending[i] === null) continue;
        askAnswer[i] = askPending[i];
        askPending[i] = null;
        q.open = false;
        stats.answers++;
      }
    }
    // Fin du pas : un message par champ qui s'ouvre, se ferme ou change. Un robot n'a pas de téléphone.
    function flushAsks() {
      if (!askUsed) return;
      for (var i = 0; i < n; i++) {
        var q = askReq[i];
        // Fin de manche : plus aucun champ ne reste ouvert ; une réponse déjà donnée reste lisible sous le classement.
        if (ended && q !== null && q.open) { q.open = false; askPending[i] = null; }
        var want = q !== null && q.open && !bots[i] ? q.id : 0;
        if (want === askSent[i]) continue;
        askSent[i] = want;
        if (typeof hooks.ask === 'function') hooks.ask(extIds[i], want === 0 ? null : { id: q.id, text: q.text, max: q.max });
      }
    }
    // Demandes ouvertes par pid de l'hôte : de quoi les renvoyer après une reconnexion, comme screens().
    function openAsks() {
      var byPid = {};
      for (var i = 0; i < n; i++) {
        var q = askReq[i];
        if (q !== null && q.open && !bots[i]) byPid[extIds[i]] = { id: q.id, text: q.text, max: q.max };
      }
      return byPid;
    }
    // Instantané (bloc Miroir) : champ ask, absent tant qu'aucune demande n'a été ouverte dans la manche.
    function askFields() {
      var req = [];
      for (var i = 0; i < n; i++) {
        var q = askReq[i];
        req.push(q === null ? null : { id: q.id, text: q.text, max: q.max, open: q.open });
      }
      return { req: req, answer: askAnswer.slice(), count: askCount.slice(), at: askAt.slice() };
    }
    function askList(f, key) {
      return isObj(f) && Array.isArray(f[key]) ? f[key] : [];
    }
    // pending : réponses reçues mais pas encore appliquées, portées par l'instantané et non par l'empreinte.
    function restoreAsks(f, pending) {
      askUsed = isObj(f);
      for (var i = 0; i < n; i++) {
        var q = askList(f, 'req')[i];
        var ok = isObj(q) && isInt(q.id) && q.id > 0 && typeof q.text === 'string' && isInt(q.max);
        askReq[i] = ok ? { id: q.id, text: q.text, max: clamp(q.max, ASK.MIN, ASK.MAX), open: q.open === true } : null;
        var ans = askList(f, 'answer')[i];
        askAnswer[i] = ok && typeof ans === 'string' ? ans : null;
        var count = askList(f, 'count')[i];
        askCount[i] = isInt(count) && count > 0 ? count : 0;
        var at = askList(f, 'at')[i];
        askAt[i] = isInt(at) ? at : 0;
        var wait = Array.isArray(pending) ? pending[i] : null;
        askPending[i] = ok && askReq[i].open && typeof wait === 'string' && wait.length > 0 ? wait.slice(0, ASK.MAX) : null;
        // Le noyau ne sait plus ce que le téléphone affiche : une demande encore ouverte sera annoncée de nouveau.
        askSent[i] = 0;
      }
    }
    // Hôte, au début d'un pas enregistré : les réponses que ce pas va appliquer partent dans la bande. Celles des
    // robots n'y vont pas, le miroir les recalcule à l'identique.
    function tapeAnswers(j, list) {
      if (!askUsed) return;
      for (var i = 0; i < n; i++) {
        if (askPending[i] !== null && !bots[i]) list.push([j, i, askPending[i]]);
      }
    }
    // Miroir, au début d'un pas : réponse écrite par l'hôte pour ce pas, posée comme k.setAnswer l'a fait chez lui.
    function feedAnswer(ev) {
      var i = ev[1];
      if (!isInt(i) || i < 0 || i >= n || typeof ev[2] !== 'string' || ev[2].length === 0) return;
      askPending[i] = ev[2].slice(0, ASK.MAX);
    }
    // ===== Saisie : fin du bloc (appels ailleurs : PHONE_REFUSED, botInput, step, k, instantané et bandes du bloc Miroir) =====

    function flushTells() {
      for (var i = 0; i < n; i++) {
        // Un robot n'a pas de téléphone : son message en attente (posé avant addBot) est abandonné.
        if (bots[i]) tellPending[i] = null;
        if (tellPending[i] === null || frame < tellNext[i]) continue;
        var txt = tellPending[i];
        var art = tellArt[i];
        tellPending[i] = null;
        tellArt[i] = null;
        tellLast[i] = txt;
        tellLastArt[i] = art;
        tellNext[i] = frame + TELL_GAP;
        // v1.15 : trois arguments seulement avec une image ; sinon l'appel d'avant, à l'identique.
        if (typeof hooks.tell === 'function') {
          if (art === null) hooks.tell(extIds[i], txt);
          else hooks.tell(extIds[i], txt, art);
        }
      }
    }

    var drawOpen = false;
    var cleared = false;
    var prims = 0;
    var glowCount = 0;
    var glowOn = false;
    var glowCut = false;
    var alphaNow = 1;
    /*
     * Pendant phone() (SPEC 13), le même g dessine sur l'enregistreur de l'écran privé : phoneOpen
     * est vrai, drawW et drawH valent 160 x 90 pour recadrer les textes (N2), et le plafond de
     * primitives est PHONE.MAX_OPS, dont le dépassement tronque l'image (phoneCut) sans faute F2.
     */
    var phoneOpen = false;
    var phoneCut = false;
    var drawW = W;
    var drawH = H;

    // Filtre commun à toutes les primitives du jeu : F16, F1, F2 et F15 se décident ici.
    function admit(fn, nums) {
      if (!drawOpen) return false;
      for (var i = 0; i < nums.length; i++) {
        if (!isNum(nums[i])) { fault('F16', fn + ' reçoit une coordonnée non finie'); return false; }
      }
      if (!cleared) {
        if (phoneOpen) fault('N1', 'phone ne commence pas par g.clear');
        else fault('F1', 'draw ne commence pas par g.clear');
        surface.clear(PALETTE.bg);
        cleared = true;
      }
      prims++;
      if (phoneOpen && prims > PHONE.MAX_OPS) { phoneCut = true; return false; }
      if (prims > LIMITS.primitives) { fault('F2', 'plus de 3 000 primitives par image, surplus ignoré'); return false; }
      if (glowOn) {
        glowCount++;
        if (glowCount > LIMITS.glows) {
          fault('F15', 'plus de 20 primitives lumineuses par image, halo coupé');
          glowOn = false;
          glowCut = true;
          surface.glow(false);
        }
      }
      return true;
    }

    // La surface d'enregistrement de l'écran privé garde le texte entier : une seule opération au lieu de cent rectangles.
    function drawText(str, x, y, css, size) {
      if (typeof surface.text === 'function') surface.text(str, x, y, css, size);
      // Bloc Monde : paintText écarte les lettres hors de l'écran ; il reçoit donc des coordonnées d'écran.
      else if (worldSurface !== null && surface === worldSurface) paintText(baseSurface, str, x - drawOffX, y - drawOffY, css, size);
      else paintText(surface, str, x, y, css, size);
    }

    var g = {
      clear: function (color) {
        if (!drawOpen) return;
        surface.clear(colorOf(color === undefined ? 'bg' : color, 'bg'));
        cleared = true;
        // Bloc Habillage : texture du style sur le fond ; aucune en néon.
        if (color === undefined || color === 'bg') paintBackdrop();
      },
      rect: function (x, y, w, h, color) {
        if (admit('g.rect', [x, y, w, h])) surface.rect(x, y, w, h, colorOf(color, 'white'));
      },
      frame: function (x, y, w, h, color) {
        if (admit('g.frame', [x, y, w, h])) surface.frame(x, y, w, h, colorOf(color, 'white'));
      },
      circle: function (x, y, r, color) {
        if (admit('g.circle', [x, y, r])) surface.circle(x, y, r, colorOf(color, 'white'));
      },
      ring: function (x, y, r, color) {
        if (admit('g.ring', [x, y, r])) surface.ring(x, y, r, colorOf(color, 'white'));
      },
      line: function (x1, y1, x2, y2, color) {
        if (admit('g.line', [x1, y1, x2, y2])) surface.line(x1, y1, x2, y2, colorOf(color, 'white'));
      },
      poly: function (points, color) {
        var ok = Array.isArray(points) && points.length >= 3 && points.length <= 64 &&
          points.every(function (pt) { return Array.isArray(pt) && isNum(pt[0]) && isNum(pt[1]); });
        if (!ok) {
          if (drawOpen) fault('F16', 'g.poly attend de 3 à 64 points [x, y] finis');
          return;
        }
        if (admit('g.poly', [])) surface.poly(points, colorOf(color, 'white'));
      },
      alpha: function (v) {
        if (!drawOpen) return;
        alphaNow = isNum(v) ? clamp(v, 0, 1) : 1;
        surface.alpha(alphaNow);
      },
      glow: function (on) {
        if (!drawOpen || glowCut) return;
        glowOn = !!on;
        // Bloc Habillage : un style mat (console, craie, papier...) garde F15 compté mais ne peint pas de halo.
        surface.glow(glowOn && look.effects.glow);
      }
    };

    g.text = function (str, x, y, color, opts) {
      if (!admit('g.text', [x, y])) return;
      var t = cleanText(str);
      if (t.bad > 0) fault('G1', 'g.text : caractère hors de la liste autorisée');
      var txt = t.text.slice(0, 64);
      var size = opts && (opts.size === 2 || opts.size === 3) ? opts.size : 1;
      var align = opts && (opts.align === 'center' || opts.align === 'right') ? opts.align : 'left';
      var w = textWidth(txt, size);
      // Bloc Monde : le recadrage se juge à l'écran (décalage de la caméra retiré), le tracé repasse au monde.
      var x0 = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x) - drawOffX;
      var y0 = Math.round(y) - drawOffY;
      if (x0 < 0 || x0 + w > drawW || y0 < 0 || y0 + CHAR_H * size > drawH) {
        stats.textOverflow++;
        fault('G2', 'g.text : texte hors écran, recadré');
        x0 = clamp(x0, 0, Math.max(0, drawW - w));
        y0 = clamp(y0, 0, drawH - CHAR_H * size);
      }
      drawText(txt, x0 + drawOffX, y0 + drawOffY, colorOf(color === undefined ? 'white' : color, 'white'), size);
    };

    g.sprite = function (rows, x, y, opts) {
      if (!admit('g.sprite', [x, y])) return;
      if (!Array.isArray(rows) || rows.length === 0 || typeof rows[0] !== 'string') {
        fault('F3', 'g.sprite attend un tableau de chaînes');
        return;
      }
      var len = rows[0].length;
      var max = LIMITS.spriteSize;
      if (rows.length > max || len > max) fault('F3', 'sprite de plus de ' + max + ' x ' + max + ', coupé');
      var h = Math.min(rows.length, max);
      var w = Math.min(len, max);
      var scale = opts && isNum(opts.scale) ? clamp(Math.round(opts.scale), 1, 8) : 1;
      var flip = !!(opts && opts.flipX);
      var tint = opts && opts.color !== undefined ? colorOf(opts.color, 'white') : PALETTE.white;
      var x0 = Math.round(x);
      var y0 = Math.round(y);
      for (var r = 0; r < h; r++) {
        var row = rows[r];
        if (typeof row !== 'string' || row.length !== len) {
          fault('F3', 'lignes de sprite de longueurs inégales');
          continue;
        }
        var c = 0;
        while (c < w) {
          var ch = row.charAt(flip ? len - 1 - c : c);
          var css = ch === '#' ? tint : SPRITE_KEYS[ch] !== undefined ? PALETTE[SPRITE_KEYS[ch]] : null;
          if (css === null) {
            if (ch !== '.') fault('F3', 'caractère de sprite hors palette : ' + ch);
            c++;
            continue;
          }
          var run = 1;
          while (c + run < w && row.charAt(flip ? len - 1 - c - run : c + run) === ch) run++;
          surface.rect(x0 + c * scale, y0 + r * scale, run * scale, scale, css);
          c += run;
        }
      }
    };

    g.avatar = function (p, x, y, size) {
      if (!admit('g.avatar', [x, y])) return;
      var i = pidOf(p, 'g.avatar');
      if (i < 0) return;
      var sz = isNum(size) ? clamp(Math.round(size), 6, 64) : 10;
      // B8 : un joueur éliminé se reconnaît partout de la même façon, en gris.
      var css = out[i] ? PALETTE.gray : players[i].color;
      var x0 = Math.round(x - sz / 2);
      var y0 = Math.round(y - sz / 2);
      // floor et non round : à 8 pixels, des yeux de 2 se touchent et forment une visière.
      var eye = Math.max(1, Math.floor(sz / 5));
      var inset = Math.round(sz * 0.22);
      if (!conn[i]) surface.alpha(alphaNow * 0.4);
      // Trois bandes qui ne se recouvrent pas : sous g.alpha (clignotement d'invulnérabilité), un recouvrement se verrait.
      surface.rect(x0 + 1, y0, sz - 2, 1, css);
      surface.rect(x0, y0 + 1, sz, sz - 2, css);
      surface.rect(x0 + 1, y0 + sz - 1, sz - 2, 1, css);
      surface.rect(x0 + inset, y0 + Math.round(sz * 0.3), eye, eye, PALETTE.black);
      surface.rect(x0 + sz - inset - eye, y0 + Math.round(sz * 0.3), eye, eye, PALETTE.black);
      if (!conn[i]) surface.alpha(alphaNow);
    };
    // P12 (v1.10) : signe du camp en rendu pixel, plein, rond ou losange en rangées de pixels ; width n'y change rien.
    g.camp = function (p, x, y, r) {
      if (!admit('g.camp', [x, y])) return;
      var i = pidOf(p, 'g.camp');
      if (i < 0 || sidesT === 0) return;
      stats.campMarks |= 1 << i;
      var rr = isNum(r) ? clamp(Math.round(r), 1, 32) : 3;
      for (var d = -rr; d <= rr; d++) {
        var half = sideOf[i] === 0 ? Math.floor(Math.sqrt(rr * rr - d * d)) : rr - Math.abs(d);
        surface.rect(Math.round(x) - half, Math.round(y) + d, 2 * half + 1, 1, sideColors[sideOf[i]]);
      }
    };

    g.tag = function (p, x, y) {
      if (!admit('g.tag', [x, y])) return;
      var i = pidOf(p, 'g.tag');
      if (i < 0) return;
      var name = players[i].name.slice(0, TAG_CHARS).trim();
      var w = textWidth(name, 1);
      // Recadrage silencieux : un personnage collé au bord garde son nom lisible, ce n'est pas une faute du jeu.
      // Bloc Monde : recadré dans l'image visible, puis rendu au monde (la surface décale de la caméra).
      var x0 = clamp(Math.round(x - w / 2) - drawOffX, 1, drawW - w - 1) + drawOffX;
      var y0 = clamp(Math.round(y - 3) - drawOffY, 1, drawH - CHAR_H - 1) + drawOffY;
      // SPEC B6 : affiché toute la manche, le pseudo garde un fond sombre translucide qui laisse voir le terrain.
      surface.alpha(alphaNow * TAG_BACK_ALPHA);
      surface.rect(x0 - 1, y0 - 1, w + 2, CHAR_H + 2, PALETTE.bg);
      surface.alpha(alphaNow);
      drawText(name, x0, y0, out[i] ? PALETTE.gray : players[i].color, 1);
      // P12 (v1.10) : en camps, le signe du camp devant le pseudo, comme en rendu plat (SPEC §14 : g.tag le porte).
      if (sidesT > 0) g.camp(i, x0 - 4, y0 + Math.floor(CHAR_H / 2), 1);
      // v1.10 (Q1-15, Y7) : repère des aides, comme en rendu plat ; aucun jeu pixel d'avant ne déclare aids.
      var aid = aidMark(i);
      if (aid === null) return;
      var css = out[i] ? PALETTE.gray : players[i].color;
      var ax = x0 + Math.round(w / 2) - Math.round(((Math.abs(aid.d) + aid.marks) * 4 - 1) / 2);
      var ay = y0 + CHAR_H + 2;
      for (var di = 0; di < Math.abs(aid.d); di++, ax += 4) {
        if (aid.d > 0) surface.rect(ax, ay, 3, 3, css);
        else surface.frame(ax, ay, 3, 3, css);
      }
      for (var mi = 0; mi < aid.marks; mi++, ax += 4) surface.rect(ax + 1, ay, 1, 3, css);
    };
    // Repère des aides d'une place : { d: cran - défaut, marks: aides choisies }, null au défaut ou sans aids.
    function aidMark(i) {
      if (aidsDef === null) return null;
      var d = aidSteps > 0 ? aidPick[i][0] - aidsDef.boost.def : 0;
      var m = (aidPick[i][1] & 1) + ((aidPick[i][1] >> 1) & 1);
      return d === 0 && m === 0 ? null : { d: d, marks: m };
    }

    /* ===== Habillage, images et texture (SPEC 16, PROTOCOL 11.1 ; agent noyau-habillage) : début du bloc =====
     * cfg.assets = { nom: { mode, w, h, data } } ; data est ce que sait peindre la surface (image décodée dans le
     * navigateur, { w, h, rgba } pour la surface logicielle). Sans image ou sans surface.image : cadre de remplacement.
     */
    var assets = isObj(cfg.assets) ? cfg.assets : {};
    var declaredImages = Array.isArray(def.images) ? def.images : [];
    var IMAGE_SIDE = 16;
    var TEXTURE_DOTS = 40;
    var textureDots = null;
    // NOTE 2026-11 : copie aux couleurs du style faite au premier dessin de chaque image en pixel art, puis gardée
    // pour la manche, dont le style ne change pas. Un effet, comme la texture : ni snapshot() ni hash() ne la voient.
    var artSwap = imageSwap(look);
    var styledCopies = Object.create(null);

    // Mode original et style néon : l'image telle qu'importée ; une copie impossible retombe aussi sur elle.
    function styledImage(name, img) {
      if (img.mode !== 'pixel' || artSwap === null) return img;
      var hit = styledCopies[name];
      if (!hit || hit.from !== img) hit = styledCopies[name] = { from: img, to: swappedImage(img, artSwap) || img };
      return hit.to;
    }

    g.image = function (name, x, y, opts) {
      var o = isObj(opts) ? opts : {};
      var known = declaredImages.indexOf(name) >= 0;
      if (!known && drawOpen) fault('Q1', "g.image reçoit un nom absent de images : " + String(name).slice(0, 16));
      var img = known && Object.prototype.hasOwnProperty.call(assets, name) && isObj(assets[name]) ? assets[name] : null;
      var w = isNum(o.w) ? o.w : img && isNum(img.w) ? img.w : IMAGE_SIDE;
      var h = isNum(o.h) ? o.h : img && isNum(img.h) ? img.h : IMAGE_SIDE;
      if (!admit('g.image', [x, y, w, h])) return;
      if (img && img.data && typeof surface.image === 'function') {
        surface.image(styledImage(name, img), x, y, w, h, o.flipX === true);
      } else {
        imagePlaceholder(x, y, w, h);
      }
    };

    // Q3 : le jeu se joue aussi sans ses images ; une croix dans un cadre dit où l'image aurait été.
    function imagePlaceholder(x, y, w, h) {
      surface.rect(x, y, w, h, PALETTE.panel);
      surface.frame(x, y, w, h, PALETTE.gray);
      surface.line(x + 1, y + 1, x + w - 2, y + h - 2, PALETTE.gray);
      surface.line(x + w - 2, y + 1, x + 1, y + h - 2, PALETTE.gray);
    }

    /*
     * Texture du style, peinte juste après g.clear('bg'), sous tout le reste : hors du compte F2 et à positions
     * fixes, donc même image à chaque pas. NOTE 2026-11 : peinte en coordonnées d'écran, sur la surface de base
     * quand le bloc Monde en garde une, pour ne pas défiler avec le monde.
     */
    function paintBackdrop() {
      var t = look.effects.texture;
      if (!t || phoneOpen) return;
      var to = typeof baseSurface === 'object' && baseSurface ? baseSurface : surface;
      to.alpha(alphaNow * t.alpha);
      if (t.kind === 'scanlines') {
        for (var sy = TOP + 1; sy < H; sy += 2) to.rect(0, sy, W, 1, t.color);
      } else if (t.kind === 'grid') {
        paintGrid(to, t.color);
      } else {
        paintDots(to, t);
      }
      to.alpha(alphaNow);
    }
    // Synthwave : horizon aux deux tiers, lignes qui se resserrent vers lui et rayons vers le point de fuite.
    function paintGrid(to, css) {
      var horizon = 118;
      for (var k = 0; k < 7; k++) to.rect(0, horizon + 2 * k * k, W, 1, css);
      for (var i = -8; i <= 8; i++) to.line(W / 2 + i * 10, horizon, W / 2 + i * 48, H, css);
    }
    function paintDots(to, t) {
      if (!textureDots) {
        var r = mulberry32(0x5eed);
        textureDots = [];
        for (var i = 0; i < TEXTURE_DOTS; i++) {
          textureDots.push([Math.floor(r() * W), TOP + 2 + Math.floor(r() * (H - TOP - 4)), r() < 0.3]);
        }
      }
      textureDots.forEach(function (d) {
        if (t.kind === 'stars' && d[2]) {
          to.rect(d[0] - 1, d[1], 3, 1, t.color);
          to.rect(d[0], d[1] - 1, 1, 3, t.color);
        } else {
          to.rect(d[0], d[1], t.kind === 'grain' && d[2] ? 2 : 1, 1, t.color);
        }
      });
    }
    // ===== Habillage, images et texture : fin du bloc =====
    // Bloc Monde (SPEC 15) : g.fixed passe en coordonnées d'écran et en revient ; g.tiles ne parcourt que le cadre visible.
    g.fixed = fixedDraw;
    g.tiles = drawTiles;
    Object.freeze(g);
    // Bloc Rendu plat (PROTOCOL 17.1) : le g plat garde admit, les fautes, la caméra et g.fixed de la manche.
    var flatCam = [0, 0];
    var flatSize = [0, 0];
    if (flatRender) {
      g = FlatG({
        base: g, palette: PALETTE, colors: def.palette, assets: assets, images: declaredImages,
        open: function () { return drawOpen; },
        phone: function () { return phoneOpen; },
        admit: admit,
        fault: fault,
        to: function () { return phoneOpen ? surface : baseSurface; },
        // Tableaux réutilisés (lus aussitôt par le g plat, jamais gardés) : aucune allocation par primitive.
        cam: function () {
          flatCam[0] = phoneOpen ? 0 : drawOffX;
          flatCam[1] = phoneOpen ? 0 : drawOffY;
          return flatCam;
        },
        size: function () {
          flatSize[0] = drawW;
          flatSize[1] = drawH;
          return flatSize;
        },
        clear: function (css) { surface.clear(css); cleared = true; },
        overflow: function () { stats.textOverflow++; },
        alphaNow: function () { return alphaNow; },
        glowNow: function () { return glowOn; },
        who: function (p, fn) {
          var i = pidOf(p, fn);
          return i < 0 ? null : { name: players[i].name, css: out[i] ? PALETTE.gray : players[i].color, conn: conn[i], seat: i,
            aid: aidMark(i), side: sidesT > 0 ? sideOf[i] : -1, sideCss: sidesT > 0 ? sideColors[sideOf[i]] : null };
        },
        // P12 (v1.10) : place dont le signe de camp a été dessiné (g.camp, g.tag), relevé par le validateur.
        camp: function (i) { stats.campMarks |= 1 << i; }
      });
    }

    /*
     * Écran privé du téléphone (SPEC 13, PROTOCOL 9.2). ETAT V1.2 : rien ici ne décide de la suite de
     * la manche (phone ne fait que dessiner) ; phoneLast, phoneRound et phoneStats restent donc hors de
     * l'instantané du miroir, qui n'appelle jamais phone.
     */
    var phoneOn = typeof def.phone === 'function' && cfg.mirror !== true && !quietMode;
    var phoneRecorder = PhoneRecorder(flatRender);
    var phoneLast = [];              // dernière image envoyée à chaque joueur ; '' = pas de panneau
    for (var qi = 0; qi < n; qi++) phoneLast.push('');
    var phoneRound = 0;              // nombre de passes d'images depuis le début de la manche
    // NOTE 2026-11 : N1 se vérifie en rappelant phone une passe sur dix : à chaque passe, le validateur paierait double.
    var PHONE_CHECK_EVERY = 10;
    var phoneStats = { calls: 0, errors: 0, refused: 0, truncated: 0, maxOps: 0, unstable: 0, firstError: null };
    // Fonctions de a qui changent la partie ou consomment le hasard : sans effet dans phone, et comptées (N3).
    var PHONE_REFUSED = ['rand', 'randInt', 'pick', 'shuffle', 'addScore', 'setScore', 'eliminate', 'end',
      'sfx', 'shake', 'burst', 'popup', 'rumble', 'tell', 'endTurn', 'keepTurn', 'together', 'limitTurn',
      // v1.7 : figer le chrono du tour change la partie.
      'holdTurn',
      // Bloc Formats : niveau suivant et issue de la partie.
      'nextStage', 'win', 'lose',
      // Bloc Saisie : ouvrir ou fermer un champ change la partie ; a.answer, lecture seule, reste permise.
      'ask',
      // v1.6 : l'annonce et le titre appartiennent à l'écran commun et au résultat, jamais à l'image privée.
      'announce', 'award',
      // v1.15 : la place d'arrivée est un résultat de la partie.
      'setPlace',
      // v1.7 : finir une manche et écrire une sauvegarde changent la partie ; a.save et a.roundWins, lectures, restent permises.
      'roundEnd', 'setSave',
      // v1.10 (Q1-12, Q1-13) : cause, gel et tirages changent la partie ou consomment le hasard ; a.frozen reste permise.
      'cause', 'hitstop', 'bag', 'prd'];

    // a vu depuis phone : lectures à jour par accesseurs, écritures remplacées par un refus compté.
    function phoneView() {
      var view = { PW: PHONE.W, PH: PHONE.H };
      Object.keys(a).forEach(function (key) {
        if (PHONE_REFUSED.indexOf(key) >= 0) view[key] = function () { phoneStats.refused++; };
        else Object.defineProperty(view, key, { enumerable: true, get: function () { return a[key]; } });
      });
      // a.replaying n'est pas énumérable : phone le lit quand même, toujours nul (pas d'image privée au ralenti).
      Object.defineProperty(view, 'replaying', { enumerable: true, get: function () { return a.replaying; } });
      return Object.freeze(view);
    }
    var phoneA = phoneOn ? phoneView() : null;

    // Ouvre g sur l'enregistreur le temps d'un appel de phone, puis rend g à l'écran commun.
    function shootPhone(i) {
      var mainSurface = surface;
      surface = phoneRecorder;
      surface.begin();
      cleared = false; prims = 0; glowCount = 0; glowOn = false; glowCut = false; alphaNow = 1;
      phoneCut = false; phoneOpen = true; drawW = PHONE.W; drawH = PHONE.H; drawOpen = true;
      var failed = false;
      phoneStats.calls++;
      try {
        def.phone(state, g, players[i], phoneA);
      } catch (e) {
        failed = true;
        phoneStats.errors++;
        if (phoneStats.firstError === null) phoneStats.firstError = String((e && e.message) || e).slice(0, 200);
      } finally {
        drawOpen = false; phoneOpen = false; drawW = W; drawH = H;
        surface = mainSurface;
      }
      // Une exception ne produit pas d'image : le téléphone garde la précédente.
      if (failed) return null;
      phoneStats.maxOps = Math.max(phoneStats.maxOps, prims);
      var shot = phoneRecorder.image();
      if (shot.cut || phoneCut) phoneStats.truncated++;
      return shot.pic;
    }
    function checkedShot(i) {
      var first = shootPhone(i);
      if (first === null) return null;
      var second = shootPhone(i);
      if (second !== null && second !== first) phoneStats.unstable++;
      return first;
    }
    function sendScreen(i, pic) {
      if (pic === phoneLast[i]) return;
      phoneLast[i] = pic;
      if (typeof hooks.screen === 'function') hooks.screen(extIds[i], pic);
    }
    // Tous les EVERY pas, une image par joueur humain présent ; un robot n'a pas d'écran (SPEC 13).
    function updatePhones() {
      if (!phoneOn || frame % PHONE.EVERY !== 0) return;
      var check = phoneRound % PHONE_CHECK_EVERY === 0;
      phoneRound++;
      for (var i = 0; i < n; i++) {
        if (bots[i] || !conn[i]) continue;
        var pic = check ? checkedShot(i) : shootPhone(i);
        if (pic !== null) sendScreen(i, pic);
      }
    }
    // Fin de manche : chaque panneau encore affiché disparaît (PROTOCOL 9.2).
    function clearPhones() {
      if (!phoneOn) return;
      for (var i = 0; i < n; i++) sendScreen(i, '');
    }
    // Dernière image non vide de chaque joueur, par pid de l'hôte : de quoi la renvoyer après une reconnexion.
    function screens() {
      var byPid = {};
      for (var i = 0; i < n; i++) if (phoneLast[i] !== '') byPid[extIds[i]] = phoneLast[i];
      return byPid;
    }

    function stepEffects() {
      var keep = 0;
      // v1.10 (Q1-12) : bandes de cause, hors de l'état comme les popups.
      for (var ci = 0; ci < causeBands.length; ci++) if (++causeBands[ci].age < CAUSE.FRAMES) causeBands[keep++] = causeBands[ci];
      causeBands.length = keep;
      keep = 0;
      /*
       * v1.10 (Q1-12) : pendant un gel de tout l'écran, gerbes et secousse s'arrêtent ; lag compte ces pas, que la
       * secousse retranche du numéro de pas pour tenir son décalage (sans gel, lag vaut 0 et rien ne change).
       */
      if (frozenAll()) {
        freeze.lag++;
        stepPopups();
        stepAnnounce();
        return;
      }
      for (var i = 0; i < particles.length; i++) {
        var q = particles[i];
        q.life--;
        if (q.life <= 0) continue;
        q.vy += PARTICLE_GRAVITY * DT;
        q.x += q.vx * DT;
        q.y += q.vy * DT;
        particles[keep++] = q;
      }
      particles.length = keep;
      stepPopups();
      if (shakeLeft > 0) shakeLeft--;
      if (trauma > 0) trauma = Math.max(0, trauma - SHAKE.DECAY * DT);
      stepAnnounce();
    }
    function stepPopups() {
      var keep = 0;
      for (var j = 0; j < popups.length; j++) {
        var u = popups[j];
        u.life--;
        if (u.life <= 0) continue;
        u.y -= POPUP_RISE * DT;
        popups[keep++] = u;
      }
      popups.length = keep;
    }
    function stepAnnounce() {
      if (announceNow !== null && ++announceNow.age >= ANNOUNCE.FRAMES) announceNow = null;
      // v1.10 (Q1-10) : l'annonce en attente entre à la fin de la précédente, et la musique baisse à ce moment-là.
      if (announceNow === null && announceQueue.length > 0 && !ended) {
        announceNow = announceQueue.shift();
        announceNow.age = 0;
        if (audio && typeof audio.duck === 'function') audio.duck(ANNOUNCE.FRAMES / FPS);
      }
    }

    /*
     * v1.6 (PROTOCOL 16.1) : l'annonce en coordonnées d'écran, sur une bande sombre au milieu de l'image ; taille 2
     * pendant le surgissement, puis 3, et fondu sur les FADE derniers pas. Le classement de fin la remplace.
     */
    function drawAnnounce() {
      if (announceNow === null || ended) return;
      var age = Math.max(0, announceNow.age);
      var fade = age <= ANNOUNCE.FRAMES - ANNOUNCE.FADE ? 1 : (ANNOUNCE.FRAMES - age) / ANNOUNCE.FADE;
      if (fade <= 0) return;
      if (hudTheme) { drawThemedAnnounce(age, fade); return; }
      var size = age < ANNOUNCE.POP ? 2 : ANNOUNCE.SIZE;
      var w = textWidth(announceNow.text, size);
      surface.alpha(0.6 * fade);
      // v1.10 (Q1-10) : en rendu plat, bande à ANNOUNCE_QUEUE.WIDTH de la largeur, centrée ; en pixel, pleine largeur.
      if (flatRender) surface.rect(W * (1 - ANNOUNCE_QUEUE.WIDTH) / 2, 76, W * ANNOUNCE_QUEUE.WIDTH, 28, PALETTE.black);
      else surface.rect(0, 76, W, 28, PALETTE.black);
      surface.alpha(fade);
      // Centré sur la bande (y de 76 à 104) : en taille 3, le haut du texte tombe en y = 80.
      drawText(announceNow.text, Math.round((W - w) / 2), Math.round(90 - CHAR_H * size / 2), announceNow.css, size);
      surface.alpha(1);
    }
    /*
     * v1.9 (décision 7 du chantier de finition) : dans un jeu plat thémé, l'annonce cachait le terrain ; elle passe en
     * taille 2 (1,5 au surgissement) sur une bande de 20 pixels au fond du thème, au lieu de 3 sur 28 en noir.
     */
    var ANNOUNCE_THEMED = Object.freeze({ POP: 1.5, SIZE: 2, BAND: 20 });
    function drawThemedAnnounce(age, fade) {
      var size = age < ANNOUNCE.POP ? ANNOUNCE_THEMED.POP : ANNOUNCE_THEMED.SIZE;
      var w = textWidth(announceNow.text, size);
      surface.alpha(0.7 * fade);
      surface.rect(W * (1 - ANNOUNCE_QUEUE.WIDTH) / 2, 90 - ANNOUNCE_THEMED.BAND / 2, W * ANNOUNCE_QUEUE.WIDTH, ANNOUNCE_THEMED.BAND, hudTheme.bg);
      surface.alpha(fade);
      drawText(announceNow.text, (W - w) / 2, 90 - CHAR_H * size / 2, announceNow.css, size);
      surface.alpha(1);
    }

    /*
     * v1.10 (Q1-12, SPEC §23.2) : bandes de cause en rendu plat, « LEA > SAM » à la couleur de l'auteur, ou « SAM » seul
     * au fond du bandeau, posées au bas de la zone sûre et empilées vers le haut (la plus récente en bas), fondu sur
     * les 12 derniers pas. Jeux pixel : rien à l'image, l'hôte et la manette disent la cause.
     */
    var CAUSE_FADE = 12;
    function drawCauses() {
      if (!flatRender || ended || causeBands.length === 0) return;
      var size = textScale;
      var bandH = Math.round(CHAR_H * size + 4);
      var y = H - SAFE_ZONE.Y - bandH;
      var ink = hudTheme ? hudTheme.bg : PALETTE.bg;
      for (var q = causeBands.length - 1; q >= 0; q--) {
        var cb = causeBands[q];
        var victim = players[cb.pid].name.slice(0, HUD_SHORT_NAME + 3).trim();
        var str = cb.by < 0 ? victim : players[cb.by].name.slice(0, HUD_SHORT_NAME + 3).trim() + ' > ' + victim;
        var w = Math.min(W - 2 * SAFE_ZONE.X, textWidth(str, size) + 8);
        var x = Math.round((W - w) / 2);
        var fade = Math.min(1, (CAUSE.FRAMES - cb.age) / CAUSE_FADE);
        surface.alpha(0.9 * fade);
        surface.rect(x, y, w, bandH, cb.by < 0 ? HUD_BG : players[cb.by].color);
        surface.alpha(fade);
        drawText(str, x + 4, y + 2, cb.by < 0 ? HUD_INK : ink, size);
        y -= bandH + 2;
      }
      surface.alpha(1);
    }

    function drawEffects() {
      for (var i = 0; i < particles.length; i++) {
        var q = particles[i];
        var size = q.life * 2 > q.max ? 2 : 1;
        // Bloc Rendu plat : point rond à la place exacte, dans la même boîte que le carré pixel.
        if (flatRender) surface.circle(q.x + size / 2 - 0.5, q.y + size / 2 - 0.5, size / 2 - 0.5, q.css);
        else surface.rect(Math.round(q.x), Math.round(q.y), size, size, q.css);
      }
      for (var j = 0; j < popups.length; j++) {
        var u = popups[j];
        var w = textWidth(u.text, 1);
        // Bloc Monde : a.popup reçoit des coordonnées du monde, recadrées dans l'image visible.
        // v1.10 (Q1-4, Y2) : en rendu plat, dans la zone sûre (16 px des côtés, 9 du bas) ; en pixel, comme avant.
        var px = flatRender ? SAFE_ZONE.X : 0;
        var py = flatRender ? SAFE_ZONE.Y : 0;
        // L'ombre décalée d'un pixel compte aussi : en rendu plat, elle reste dans la zone sûre avec le texte.
        var sh = flatRender ? 1 : 0;
        var x0 = clamp(Math.round(u.x - w / 2) - drawOffX, px, Math.max(px, W - px - w - sh)) + drawOffX;
        var y0 = clamp(Math.round(u.y) - drawOffY, TOP, H - py - CHAR_H - sh) + drawOffY;
        surface.alpha(Math.min(1, u.life / 20));
        drawText(u.text, x0 + 1, y0 + 1, PALETTE.black, 1);
        drawText(u.text, x0, y0, u.css, 1);
      }
      surface.alpha(1);
    }

    function scoreLabel(v) {
      return v > 9999 ? Math.floor(v / 1000) + 'K' : String(v);
    }

    /*
     * Bandeau : chrono au centre, une pastille par joueur répartie de part et
     * d'autre. À 8 joueurs il reste 35 pixels par pastille, assez pour quatre
     * chiffres ; en dessous de 5 joueurs la place libre sert à afficher le nom.
     */
    function drawHud() {
      if (flatRender) { drawFlatHud(); return; }
      // Bloc Habillage : l'allure du bandeau suit le style (en néon, panel et HUD_LINE d'origine), ou le theme (v1.8).
      surface.rect(0, 0, W, TOP, HUD_BG);
      surface.rect(0, TOP - 1, W, 1, HUD_RULE);
      drawHudBody();
    }
    /*
     * v1.10 (Q1-4, Q1-5, Q1-19) : bandeau d'un jeu plat. Le fond et le filet vont d'un bord à l'autre ; le contenu,
     * dessiné comme sur un bandeau de 320 × 14, est posé dans la zone sûre (16 px des côtés, 9 du haut) par la plume
     * du noyau, resserré en largeur et étiré en hauteur par textScale. NOTE 2026-12 : à 1,5 et 2, le bandeau descend
     * sur le terrain plutôt que de changer a.top en pleine partie : le miroir et l'état n'en savent rien.
     */
    function drawFlatHud() {
      var bottom = Math.max(TOP, SAFE_ZONE.Y + HUD_H * textScale);
      surface.rect(0, 0, W, bottom, HUD_BG);
      surface.rect(0, bottom - 1, W, 1, HUD_RULE);
      var ui = surface.ui;
      ui.push();
      ui.translate(SAFE_ZONE.X, SAFE_ZONE.Y);
      ui.scale((W - 2 * SAFE_ZONE.X) / W, textScale);
      try { drawHudBody(); } finally { ui.pop(); }
    }
    function drawHudBody() {
      if (hudTheme) { drawThemedHud(); return; }
      // v1.9 : a.clock, s'il a été donné à ce pas, remplace le plafond de la partie (null : chaque pixel d'avant).
      var secs = Math.ceil(Math.max(0, clockNow !== null ? clockNow : hudLeft()));
      var label = Math.floor(secs / 60) + ':' + (secs % 60 < 10 ? '0' : '') + (secs % 60);
      // D7 côté SDK : 2 Hz, sous le plafond de 3 Hz de F14 ; v1.10 (Q1-8) : fixe, sans clignoter, dès que a.motion
      // descend sous 1 (NOTE 2026-12 : un clignotement ne se règle pas à moitié, et le réglage vaut pour lui aussi).
      var urgent = !ended && secs <= 10 && (motionNow < 1 || frame % 30 < 15);
      // Bloc Formats : en survie, le record partage le centre du bandeau avec le chrono.
      if (survival) drawBestChrono(label, urgent);
      else if (sidesT > 0) drawSidesChrono(label, urgent ? PALETTE.red : HUD_INK);
      else drawText(label, Math.round((W - textWidth(label, 1)) / 2), 3, urgent ? PALETTE.red : HUD_INK, 1);

      var half = Math.ceil(n / 2);
      var side = (W - HUD_CHRONO) / 2;
      var slot = side / half;
      for (var i = 0; i < n; i++) {
        var pos = hudPos(i);
        var onLeft = pos < half;
        var idx = onLeft ? pos : pos - half;
        if (n > HUD_INLINE_MAX) drawStackedChip(i, onLeft, idx, slot, side);
        else drawInlineChip(i, onLeft, idx, slot, side);
      }
      drawSideRules(slot, side);
      if (turnMode) drawTurnBar();
    }

    /*
     * v1.10 (SPEC §14, B6) : en camps, chacun garde sa couleur et son pseudo ; le camp se lit à un liseré de sa couleur
     * sur le filet du bas, sous la place de chaque joueur, et le centre montre le chrono au-dessus du score des deux
     * camps, A à gauche, B à droite (en petite police, comme le record d'une survie). Rien sans camps.
     */
    function drawSidesChrono(label, tone) {
      paintTiny(surface, label, Math.round((W - tinyWidth(label)) / 2), 1, tone);
      var sc = sideScores();
      var a0 = scoreLabel(sc[0]);
      var b0 = scoreLabel(sc[1]);
      var x = Math.round((W - (tinyWidth(a0) + tinyWidth(b0) + 3 + 2 * TINY_W)) / 2);
      drawSideSign(0, x - 4, 9, 2);
      paintTiny(surface, a0, x, 7, sideColors[0]);
      x += tinyWidth(a0) + TINY_W;
      paintTiny(surface, '-', x, 7, HUD_INK);
      paintTiny(surface, b0, x + 3 + TINY_W, 7, sideColors[1]);
      drawSideSign(1, x + 3 + TINY_W + tinyWidth(b0) + 3, 9, 2);
    }
    /*
     * P12 (v1.10, B6) : place au bandeau. En camps, le camp A occupe la moitié gauche, le camp B la droite, chacun
     * dans l'ordre de ses places (n vaut 2t : une moitié par camp) ; sinon la place elle-même. NOTE 2026-12 : demande
     * du propriétaire (« on ne voit plus qui est avec qui ») ; un jeu range ses panneaux de la même façon (SPEC §14).
     */
    function hudPos(i) {
      if (sidesT === 0) return i;
      var k = 0;
      for (var j = 0; j < i; j++) if (sideOf[j] === sideOf[i]) k++;
      return sideOf[i] === 0 ? k : sidesT + k;
    }
    // P12 : signe d'un camp, rond pour A, losange pour B, à sa couleur, comme g.camp sous les joueurs.
    function drawSideSign(k, cx, cy, r) {
      var css = sideColors[k];
      if (k === 0) { surface.circle(cx, cy, r, css); return; }
      // Centre du pixel (cx, cy), comme le disque de la surface plate.
      var m = cx + 0.5;
      var c = cy + 0.5;
      if (surface.flat) { surface.poly([[m, c - r - 1], [m + r + 1, c], [m, c + r + 1], [m - r - 1, c]], css); return; }
      for (var d = -r; d <= r; d++) surface.rect(cx - r + Math.abs(d), cy + d, 2 * (r - Math.abs(d)) + 1, 1, css);
    }
    function drawSideRules(slot, side) {
      if (sidesT === 0) return;
      var half = Math.ceil(n / 2);
      for (var i = 0; i < n; i++) {
        var pos = hudPos(i);
        var onLeft = pos < half;
        var idx = onLeft ? pos : pos - half;
        var x0 = onLeft ? Math.round(idx * slot) + 2 : Math.round(W - side + idx * slot) + 1;
        var x1 = onLeft ? Math.round((idx + 1) * slot) - 1 : Math.round(W - side + (idx + 1) * slot) - 2;
        if (x1 > x0) surface.rect(x0, HUD_H - 1, x1 - x0, 1, sideColors[sideOf[i]]);
      }
    }

    /*
     * Pastille pleine pour qui a la main : tout le monde en temps réel et pendant une phase tous
     * ensemble, le seul joueur du tour sinon. Ceux qui attendent son tour passent en contour, à leur
     * couleur ; un éliminé passe en gris (B8).
     */
    function chipStyle(i) {
      if (out[i]) return 'out';
      return !turnMode || togetherLeft > 0 || i === turnPid ? 'hand' : 'wait';
    }
    function chipX(onLeft, idx, slot, side, w) {
      return onLeft ? Math.round(idx * slot) + 2 : Math.round(W - side + (idx + 1) * slot) - 2 - w;
    }
    // Jusqu'à 4 joueurs : pseudo et score sur une ligne, en police 5 × 7.
    function drawInlineChip(i, onLeft, idx, slot, side) {
      var txt = players[i].name.slice(0, slot >= 110 ? MAX_NAME : HUD_SHORT_NAME).trim() + ' ' + scoreLabel(scores[i]);
      // Bloc Manches : une couronne par manche gagnée après le score ; hors match, la pastille ne change pas d'un pixel.
      var crowns = matchMode ? roundWon[i] : 0;
      if (flatRender) {
        var tail = ' ' + scoreLabel(scores[i]);
        txt = cutToFit(seatMark(i), txt.slice(0, txt.length - tail.length), Math.floor(slot) - 9 - crowns * CROWN_STEP - textWidth(tail, 1), 1) + tail;
      }
      var w = Math.min(Math.floor(slot) - 3, textWidth(txt, 1) + 6 + crowns * CROWN_STEP);
      var x0 = chipX(onLeft, idx, slot, side, w);
      var style = chipStyle(i);
      var css = style === 'out' ? PALETTE.gray : players[i].color;
      // Bloc Rendu plat : pastille aux coins arrondis, même boîte ; une surface pixel n'a pas de chip.
      if (surface.chip) surface.chip(x0, 1, w, 11, css, style !== 'hand');
      else if (style === 'hand') surface.rect(x0, 1, w, 11, css);
      else surface.frame(x0, 1, w, 11, css);
      drawText(txt, x0 + 3, 3, style === 'hand' ? PALETTE.bg : css, 1);
      if (crowns > 0) drawCrowns(x0 + 4 + textWidth(txt, 1), 5, x0 + w - 2, crowns, style === 'hand' ? PALETTE.bg : css);
    }
    /*
     * Bloc Manches : couronnes de 3 × 3 pixels, une tous les CROWN_STEP pixels à partir de x, sans dépasser right ;
     * à l'encre du texte de la pastille, lisible sur toutes les couleurs de joueur.
     */
    var CROWN_STEP = 4;
    /*
     * v1.10 (Q1-3, B6) : numéro de place (pid + 1) devant le pseudo, en rendu plat seulement : en rendu pixel, l'hôte le
     * pose hors de la surface du jeu, pour que les aperçus restent à l'octet.
     */
    function seatMark(i) {
      return flatRender ? (i + 1) + ' ' : '';
    }
    // v1.10 (Q1-5, Y1) : pseudo coupé lettre à lettre jusqu'à tenir dans room à la taille size ; le numéro reste.
    function cutToFit(mark, name, room, size) {
      var s = name;
      while (s.length > 1 && textWidth(mark + s, size) > room) s = s.slice(0, -1);
      return mark + s.trim();
    }
    function drawCrowns(x, y, right, count, css) {
      var fit = Math.min(count, Math.floor((right - x + 1) / CROWN_STEP));
      for (var c = 0; c < fit; c++) {
        var cx = x + c * CROWN_STEP;
        // Rendu plat (reprise 27) : une couronne à trois pointes en un seul polygone, à la place des trois pavés.
        if (surface.flat) {
          surface.poly([[cx, y + 3], [cx, y], [cx + 0.9, y + 1.2], [cx + 1.5, y], [cx + 2.1, y + 1.2], [cx + 3, y], [cx + 3, y + 3]], css);
          continue;
        }
        surface.rect(cx, y, 1, 1, css);
        surface.rect(cx + 2, y, 1, 1, css);
        surface.rect(cx, y + 1, 3, 2, css);
      }
    }
    /*
     * Au-delà de 4 joueurs : pseudo au-dessus du score, en police 3 × 5, sur toute la hauteur du bandeau.
     * NOTE 2026-11 : pas de contour ici, il mangerait les deux lignes de texte ; qui attend se lit à sa
     * pastille vide, le joueur du tour à sa pastille pleine.
     */
    function drawStackedChip(i, onLeft, idx, slot, side) {
      var w = Math.floor(slot) - 2;
      var x0 = chipX(onLeft, idx, slot, side, w);
      var style = chipStyle(i);
      var css = style === 'out' ? PALETTE.gray : players[i].color;
      var ink = style === 'hand' ? PALETTE.bg : css;
      if (style === 'hand') (surface.chip ? surface.chip(x0, 0, w, HUD_H - 1, css, false) : surface.rect(x0, 0, w, HUD_H - 1, css));
      var mark = seatMark(i);
      var name = mark + players[i].name.slice(0, Math.min(HUD_TINY_NAME, Math.floor((w + 1) / TINY_W)) - mark.length).trim();
      var score = scoreLabel(scores[i]);
      paintTiny(surface, name, x0 + Math.floor((w - tinyWidth(name)) / 2), 1, ink);
      // Bloc Manches : couronnes à droite du score, l'ensemble centré ; hors match, rien ne bouge.
      var crowns = matchMode ? Math.min(roundWon[i], Math.max(0, Math.floor((w - 2 - tinyWidth(score)) / CROWN_STEP))) : 0;
      var sx = x0 + Math.floor((w - tinyWidth(score) - crowns * CROWN_STEP) / 2);
      paintTiny(surface, score, sx, 7, ink);
      if (crowns > 0) drawCrowns(sx + tinyWidth(score) + 1, 8, x0 + w - 1, crowns, ink);
    }

    /*
     * v1.9 : bandeau d'un jeu plat thémé (décision 6 du chantier de finition). Trop long pour sa place, le pseudo
     * rapetisse, jusqu'à TEXT_MIN_HUD (v1.10, Q1-5), puis il est coupé ; le numéro de place le précède (Q1-3) ; le score vit hors de la pastille, à l'encre du thème ; le chrono montre
     * a.clock quand le jeu en donne un ; la barre du tour n'est plus qu'un filet. Mêmes places qu'avant (moitié gauche
     * pour les premiers joueurs) : les panneaux d'un jeu peuvent se ranger sur l'ordre du bandeau.
     * NOTE 2026-12 : seul un jeu plat qui déclare theme passe ici ; tout autre bandeau garde chacun de ses pixels.
     */
    // v1.10 (Q1-5, Y1) : plancher de TEXT_MIN_HUD px logiques ; en dessous, le pseudo est coupé (cutToFit), plus rapetissé.
    var HUD_NAME_MIN = TEXT_MIN_HUD / CHAR_H;
    function drawThemedHud() {
      var t = clockNow !== null ? clockNow : hudLeft();
      var secs = Math.ceil(t);
      var label = Math.floor(secs / 60) + ':' + (secs % 60 < 10 ? '0' : '') + (secs % 60);
      var urgent = !ended && secs <= 10 && (motionNow < 1 || frame % 30 < 15);
      var tone = urgent ? hudTheme.bad : HUD_INK;
      if (survival) {
        paintTiny(surface, label, Math.round((W - tinyWidth(label)) / 2), 1, tone);
        var rec = 'REC ' + scoreLabel(Math.max(best, recordScore()));
        paintTiny(surface, rec, Math.round((W - tinyWidth(rec)) / 2), 7, hudTheme.accent);
      } else if (sidesT > 0) {
        drawSidesChrono(label, tone);
      } else {
        drawText(label, (W - textWidth(label, 1)) / 2, 3.5, tone, 1);
      }
      var half = Math.ceil(n / 2);
      var side = (W - HUD_CHRONO) / 2;
      var slot = side / half;
      for (var i = 0; i < n; i++) {
        var pos = hudPos(i);
        var onLeft = pos < half;
        var idx = onLeft ? pos : pos - half;
        if (n > HUD_INLINE_MAX) drawThemedStacked(i, onLeft, idx, slot, side);
        else drawThemedInline(i, onLeft, idx, slot, side);
      }
      drawSideRules(slot, side);
      if (turnMode) drawThemedTurnBar();
    }
    // Couleur de la pastille et encre du pseudo : pleine à la couleur du joueur (pseudo en bg, Q5 en garantit le
    // contraste), en contour pour qui attend, en muted pour un éliminé.
    function themedChip(i) {
      var style = chipStyle(i);
      var css = style === 'out' ? hudTheme.muted : players[i].color;
      return { hollow: style !== 'hand', css: css, ink: style === 'hand' ? hudTheme.bg : css };
    }
    // Taille du pseudo pour qu'il tienne entier dans room pixels, sans dépasser max.
    function nameSize(name, room, max) {
      var w = textWidth(name, 1);
      return w <= 0 ? max : clamp(room / w, HUD_NAME_MIN, max);
    }
    // Jusqu'à 4 joueurs : [pastille du pseudo] puis score et couronnes, l'ensemble calé au bord de la place.
    function drawThemedInline(i, onLeft, idx, slot, side) {
      var c = themedChip(i);
      var score = scoreLabel(scores[i]);
      var crowns = matchMode ? roundWon[i] : 0;
      var right = textWidth(score, 1) + (crowns > 0 ? 2 + crowns * CROWN_STEP : 0);
      var room = Math.floor(slot) - 3 - right - 3;
      var size = nameSize(seatMark(i) + players[i].name, room - 6, 1);
      var name = cutToFit(seatMark(i), players[i].name, room - 6, size);
      var chipW = Math.min(room, textWidth(name, size) + 6);
      var x0 = chipX(onLeft, idx, slot, side, chipW + 3 + right);
      surface.chip(x0, 1, chipW, 11, c.css, c.hollow);
      drawText(name, x0 + (chipW - textWidth(name, size)) / 2, 6.5 - CHAR_H * size / 2, c.ink, size);
      var sx = x0 + chipW + 3;
      drawText(score, sx, 3.5, out[i] ? hudTheme.muted : HUD_INK, 1);
      if (crowns > 0) drawCrowns(sx + textWidth(score, 1) + 2, 5, sx + right, crowns, HUD_INK);
    }
    // De 5 à 8 joueurs : pastille du pseudo en haut, score et couronnes dessous, centrés dans la place.
    function drawThemedStacked(i, onLeft, idx, slot, side) {
      var c = themedChip(i);
      var w = Math.floor(slot) - 2;
      var x0 = chipX(onLeft, idx, slot, side, w);
      // v1.10 (Q1-5) : pseudo et score à TEXT_MIN_HUD (5 px) chacun ; le pseudo est coupé plutôt que rapetissé.
      var size = HUD_NAME_MIN;
      var name = cutToFit(seatMark(i), players[i].name, w - 4, size);
      surface.chip(x0, 0, w, 7, c.css, c.hollow);
      drawText(name, x0 + (w - textWidth(name, size)) / 2, 3.5 - CHAR_H * size / 2, c.ink, size);
      var score = scoreLabel(scores[i]);
      var ss = HUD_NAME_MIN;
      var crowns = matchMode ? Math.min(roundWon[i], Math.max(0, Math.floor((w - 2 - textWidth(score, ss)) / CROWN_STEP))) : 0;
      var sx = x0 + (w - textWidth(score, ss) - crowns * CROWN_STEP) / 2;
      drawText(score, sx, 7.75, out[i] ? hudTheme.muted : HUD_INK, ss);
      if (crowns > 0) drawCrowns(sx + textWidth(score, ss) + 1, 9, x0 + w, crowns, HUD_INK);
    }
    // Filet du tour sur la ligne du bas du bandeau : il raccourcit comme la barre d'avant, sans en avoir le poids.
    function drawThemedTurnBar() {
      if (ended) return;
      var w;
      if (togetherLeft > 0) {
        w = W * togetherLeft / (togetherSeconds * FPS);
        if (w > 0) surface.rect(0, HUD_H - 1, w, 1, HUD_INK);
        return;
      }
      if (turnPid < 0) return;
      w = W * turnLeft / turnFrames();
      if (w > 0) surface.rect(0, HUD_H - 1, w, 1, players[turnPid].color);
    }

    /*
     * Chrono du tour (PROTOCOL 8.1) : barre à la couleur du joueur du tour, qui
     * raccourcit de droite à gauche ; blanche pendant une phase tous ensemble, dont
     * elle montre le chrono (PROTOCOL 10.2). NOTE 2026-11 : posée sur les deux dernières
     * lignes du bandeau et non en y ≥ 14, pour ne jamais recouvrir le terrain du jeu.
     */
    function drawTurnBar() {
      if (ended) return;
      var w;
      if (togetherLeft > 0) {
        w = Math.round(W * togetherLeft / (togetherSeconds * FPS));
        if (w > 0) surface.rect(0, HUD_H - TURN_BAR_H, w, TURN_BAR_H, HUD_INK);
        return;
      }
      if (turnPid < 0) return;
      w = Math.round(W * turnLeft / turnFrames());
      if (w > 0) surface.rect(0, HUD_H - TURN_BAR_H, w, TURN_BAR_H, players[turnPid].color);
    }

    // Score décroissant ; à égalité le dernier éliminé devant, et un joueur jamais éliminé devant tous.
    // Bloc Manches : en match, les manches gagnées passent avant le score (PROTOCOL 17.3).
    function ranking() {
      var order = players.map(function (p) { return p.id; });
      order.sort(function (x, y) {
        if (matchMode && roundWon[x] !== roundWon[y]) return roundWon[y] - roundWon[x];
        // v1.15 (a.setPlace) : place croissante, sans place après les placés.
        if (placed) {
          var px = places[x] || Infinity;
          var py = places[y] || Infinity;
          if (px !== py) return px < py ? -1 : 1;
        }
        if (scores[x] !== scores[y]) return scores[y] - scores[x];
        var ox = out[x] ? outOrder[x] : Infinity;
        var oy = out[y] ? outOrder[y] : Infinity;
        if (ox !== oy) return oy > ox ? 1 : -1;
        return x - y;
      });
      /*
       * v1.10 (SPEC §14) : en camps, le camp vainqueur d'abord, tous ses membres au rang 1, l'autre camp au rang 2 (les
       * deux au rang 1 à égalité parfaite) ; dans un camp, l'ordre de chacun ci-dessus. side et rank n'existent qu'en
       * camps : le classement des autres parties ne change pas d'un octet.
       */
      var win = sidesT > 0 ? sideWinner() : null;
      if (sidesT > 0 && win !== null) {
        order = order.filter(function (i) { return sideOf[i] === win; }).concat(order.filter(function (i) { return sideOf[i] !== win; }));
      }
      // v1.6 : award, titre de fin du joueur (chaîne) ou null, relu par l'hôte avant le podium (PROTOCOL 16.4).
      return order.map(function (i) {
        var e = { id: extIds[i], name: players[i].name, color: players[i].color, score: scores[i], out: out[i], award: awards[i] };
        // v1.15 : place donnée par a.setPlace (0 sans place), seulement si le jeu en donne ; le podium y lit les ex aequo.
        if (placed) e.place = places[i];
        if (sidesT > 0) {
          e.side = sideOf[i];
          e.rank = win === null || sideOf[i] === win ? 1 : 2;
        }
        return e;
      });
    }
    // v1.10 (PROTOCOL 20.7) : bilan des camps pour result() ; wins, manches gagnées par camp (0 hors match).
    function sidesOut() {
      var won = [0, 0];
      if (matchMode) for (var i = 0; i < n; i++) won[sideOf[i]] = Math.max(won[sideOf[i]], roundWon[i]);
      return { t: sidesT, winner: sideWinner(), scores: sideScores(), wins: won };
    }

    function drawRanking() {
      var list = ranking();
      var rowH = 14;
      var top = Math.round(TOP + (H - TOP - (22 + n * rowH)) / 2);
      surface.alpha(0.8);
      surface.rect(0, TOP, W, H - TOP, PALETTE.bg);
      surface.alpha(1);
      // Bloc Formats : VICTOIRE ou DEFAITE en coopération, puis la part de chacun.
      drawEndTitle(top);
      for (var r = 0; r < list.length; r++) {
        var e = list[r];
        var y = top + 22 + r * rowH;
        var sc = String(e.score);
        drawText((r + 1) + '.', 70, y, PALETTE.white, 1);
        // Bloc Rendu plat : la pastille de couleur devient ronde, à la même place.
        if (surface.chip) surface.chip(86, y, 7, 7, e.color, false);
        else surface.rect(86, y, 7, 7, e.color);
        drawText(e.name, 98, y, e.color, 1);
        drawText(sc, 250 - textWidth(sc, 1), y, PALETTE.white, 1);
      }
      drawEndNote(top + 22 + n * rowH + 4);
    }

    var scanned = 0;

    // I2, I3 et A7 à chaque pas : un NaN repéré tout de suite se corrige, dix pas plus tard il a contaminé tout l'état.
    function walk(node, depth) {
      if (depth > 32) { fault('A7', "l'état est trop profond ou cyclique"); return; }
      var isArr = Array.isArray(node);
      if (isArr) {
        if (node.length > stats.maxArray) stats.maxArray = node.length;
        if (node.length > LIMITS.arrayLength) fault('I3', 'un tableau de s dépasse 500 éléments');
      }
      var keys = isArr ? null : Object.keys(node);
      var len = isArr ? node.length : keys.length;
      for (var i = 0; i < len; i++) {
        if (++scanned > LIMITS.stateNodes) return;
        var key = isArr ? i : keys[i];
        var v = node[key];
        var t = typeof v;
        if (t === 'number') {
          if (!isFinite(v)) {
            fault('I2', 'valeur NaN ou infinie dans s, remise à 0');
            if (!Object.isFrozen(node)) node[key] = 0;
          }
        } else if (t === 'object') {
          if (v === null) continue;
          if (Array.isArray(v) || Object.prototype.toString.call(v) === '[object Object]') walk(v, depth + 1);
          else fault('A7', "l'état contient un objet qui n'est pas un objet simple");
        } else if (t !== 'string' && t !== 'boolean') {
          fault('A7', "l'état contient une valeur non sérialisable (" + t + ')');
        }
      }
    }
    function scanState() {
      scanned = 0;
      walk(state, 0);
    }

    function latchInputs() {
      for (var i = 0; i < n; i++) {
        var c = cur[i];
        var p = prev[i];
        for (var b = 0; b < 4; b++) p[BUTTONS[b]] = c[BUTTONS[b]];
        var src = bots[i] ? botInput(i) : conn[i] ? latest[i] : neutralInput();
        c.x = src.x;
        c.y = src.y;
        for (var j = 0; j < 4; j++) {
          var name = BUTTONS[j];
          // Un appui plus court qu'un pas (pression et relâchement dans le même paquet réseau) compte quand même une fois.
          var tapped = latch[i][name] && conn[i] && !bots[i];
          c[name] = src[name] || tapped;
          c.share[name] = tapped && src.share[name] === 0 ? 1 : src.share[name];
          latch[i][name] = false;
        }
      }
    }

    // SPEC 12 : au tour par tour, un robot n'est consulté que pendant son propre tour.
    function botInput(i) {
      if (typeof def.bot !== 'function' || !inTurn(i)) return neutralInput();
      var raw = def.bot(state, players[i], a);
      // Bloc Saisie : un robot dont le champ est ouvert peut répondre par { text } ; readInput ignore ce champ.
      botAnswer(i, raw);
      return readInput(ctl, raw, false);
    }

    function finish(why) {
      ended = true;
      // v1.10 (Q1-10) : la file des annonces se vide en fin de manche.
      announceQueue.length = 0;
      reason = why;
      formatFinish(why);
      // H5 : le son de fin de manche appartient au SDK ; une défaite commune (bloc Formats) a le sien.
      // v1.10 (Q1-9) : sur le bus des annonces, le résultat de la manche n'est pas un bruitage.
      if (audio) audio.play(outcome === 'lose' ? 'lose' : 'win', 0, { bus: 'voice', prio: PRIO.MAX });
      // Bloc Habillage : la musique s'arrête avec la partie.
      if (audio) musicStop();
    }

    function step() {
      if (ended) return false;
      // v1.11 : copie de l'anneau du ralenti avant tout le pas, là où snapshot() la prendrait (seulement si le pas se joue).
      if (replayOn && !replayDead && frame % REPLAY.EVERY === 0 && (!mirrorMode || (mirQueue.length > 0 && frame < mirNext))) {
        ringCapture();
      }
      // Miroir (PROTOCOL 9.3) : un pas ne se joue que s'il est dans la file ; l'hôte l'enregistre au besoin.
      if (mirrorMode && !mirrorTakeStep()) return false;
      // v1.10 (PROTOCOL 20.8) : remplaçants demandés depuis le pas précédent, avant l'enregistrement de ce pas.
      if (!mirrorMode) takeSubs();
      // Bloc Habillage : thème lancé au premier pas, intensité et accélération finale (effet, hors de l'état).
      musicTick();
      if (recOn) recordStep();
      if (replayOn && !replayDead) ringInputs();
      // Bloc Saisie : les réponses reçues depuis le pas précédent deviennent lisibles, avec les entrées.
      applyAnswers();
      // Bloc Manches : pendant une carte de manche, les tours aussi sont figés.
      if (turnMode && !matchFrozen()) openTurnIfNeeded();
      latchInputs();
      if (paceRate !== null) paceLatch();
      // v1.10 (Q1-12) : décompte du gel au début du pas, avant update qui lit a.frozen.
      freezeTick();
      // Bloc Formats : pendant la carte « NIVEAU n / total », le jeu est figé.
      if (!stageFrozen()) {
        // v1.14 : 1 au cran par défaut ; sinon 0, 1 ou 2 pas de jeu selon le motif du cran (bloc Rapidité).
        var runs = paceRate === null ? 1 : gameAt(frame + 1) - gameAt(frame);
        // v1.9 : le compte à rebours ne vaut que pour le pas où update l'a donné ; une carte figée garde le dernier.
        // v1.14 : un pas sans pas de jeu le garde aussi, sinon le bandeau sauterait au plafond une image sur deux.
        if (runs > 0) clockNow = null;
        try {
          for (paceSub = 0; paceSub < runs; paceSub++) {
            updateOpen = true;
            try { def.update(state, a); } finally { updateOpen = false; }
            paceEdge = null;
          }
        } finally { paceSub = 0; }
      } else if (paceRate !== null) {
        // Comme au cran par défaut, un appui pendant une carte ne se rejoue pas après elle.
        paceEdge = null;
      }
      // Bloc Monde : la caméra suit ce que update vient d'annoncer ; figée avec le jeu, et pendant un gel de tout l'écran.
      if (!stageFrozen()) stepWorld(frozenAll());
      frame++;
      stats.frame = frame;
      formatStep();
      // Bloc Manches : manche finie par a.roundEnd, cartes, revie et manche suivante.
      matchStep();
      stepEffects();
      scanState();
      flushTells();
      if (matchOver) finish('match');
      else if (endAsked && frame >= LIMITS.minEndSeconds * FPS) finish('end');
      else if (gameAt(frame) >= totalFrames) finish('time');
      // Après le contrôle de fin : une manche terminée n'ouvre plus de tour et n'appelle plus timeout.
      if (turnMode && !ended && !matchFrozen()) closeTurnIfDone();
      // Bloc Saisie : après le changement de tour, pour qu'une demande posée par turnStart parte dès ce pas ;
      // en fin de manche, tout champ encore ouvert se ferme.
      flushAsks();
      // Écran privé après le changement de tour : l'image montre déjà le joueur qui a la main.
      if (ended) clearPhones();
      else updatePhones();
      if (hl !== null || replayInfo !== null) replayEndStep();
      if (mirrorMode) mirrorEndStep();
      return !ended;
    }

    // v1.10 (Q1-12) : pas de la secousse, qui ne compte pas les pas d'un gel de tout l'écran (frame sans gel).
    function shakeFrame() { return freeze === null ? frame : frame - freeze.lag; }
    function render() {
      surface.begin();
      if (shakeLeft > 0 && motionNow > 0) {
        // Décalage tiré du numéro de pas et non du hasard : deux rendus du même pas donnent la même image (A8).
        var h = Math.imul(shakeFrame() + 1, 2654435761) >>> 0;
        // v1.10 (Q1-8) : a.motion à 1 garde l'amplitude d'avant ; à 0, plus de secousse.
        var amp = shakeForce * 0.6 * motionNow;
        surface.offset(((h & 255) / 127.5 - 1) * amp, (((h >>> 8) & 255) / 127.5 - 1) * amp);
      }
      if (trauma > 0 && motionNow > 0) {
        var tamp = trauma * trauma * SHAKE.AMP * motionNow;
        surface.offset(shakeNoise(shakeFrame(), 0) * tamp, shakeNoise(shakeFrame(), 1) * tamp);
      }
      cleared = false;
      prims = 0;
      glowCount = 0;
      glowOn = false;
      glowCut = false;
      alphaNow = 1;
      drawOpen = true;
      // Bloc Monde : le jeu et ses effets se dessinent en coordonnées du monde ; cartes, bandeau et classement à l'écran.
      worldDraw(true);
      try { def.draw(state, g, a); } finally { drawOpen = false; worldDraw(true); }
      if (!cleared) {
        fault('F1', 'draw ne commence pas par g.clear');
        surface.clear(PALETTE.bg);
      }
      if (prims === 0) fault('F1', 'draw ne dessine aucune forme');
      surface.alpha(1);
      surface.glow(false);
      drawEffects();
      worldDraw(false);
      surface.offset(0, 0);
      drawStageCard();
      // Bloc Manches : carte « MANCHE n » ou du résultat de la manche, sous l'annonce et le bandeau.
      drawRoundCard();
      drawCauses();
      drawAnnounce();
      drawHud();
      // v1.11 : le ralenti qui atteint la fin de la partie ne montre pas le classement, le podium vient après.
      if (ended && !quietMode) drawRanking();
      surface.end();
      stats.primitives = prims;
      stats.glows = glowCount;
      stats.maxPrimitives = Math.max(stats.maxPrimitives, prims);
      stats.maxGlows = Math.max(stats.maxGlows, glowCount);
      if (typeof surface.hash === 'number') stats.imageHash = surface.hash;
    }

    /* ===== Remplaçant à chaud (v1.10, SPEC §22, PROTOCOL 20.8) : début du bloc =====
     * NOTE 2026-12 : l'hôte demande (k.substitute), le noyau applique au début du pas suivant et décide seul du
     * remboursement, pour que l'hôte, le miroir et le jeu lisent la même chose au même pas. Le miroir le reçoit dans la
     * bande (tape.sub) ; l'instantané ne porte subs qu'après un remplacement, ce qui laisse les autres à l'octet.
     */
    var subAsk = [];    // hôte : [place, niveau] demandés depuis le pas précédent
    var subsDone = [];  // [pas, place, niveau, 1 si mise rendue] : instantané
    var recSubs = [];   // hôte : [pas dans la bande, place, niveau, rendu] de la bande en cours
    // Avant la mi-partie seulement : partir après ne doit jamais sauver une mise déjà perdue (X4).
    function subRefund(i) {
      /*
       * NOTE 2026-12 (relecture du lot SDK) : hors match, un éliminé a son rang fixé, sauf en camps tant qu'un équipier
       * reste en jeu ; partir ne doit pas le lui faire effacer. En match, l'élimination ne vaut que pour la manche.
       */
      if (!matchMode && out[i]) {
        if (sidesT === 0) return false;
        var campOut = true;
        for (var j = 0; j < n; j++) if (sideOf[j] === sideOf[i] && !out[j]) campOut = false;
        if (campOut) return false;
      }
      // À rounds.wins 1, personne n'a gagné de manche avant la dernière : la moitié se compte alors en temps.
      if (matchMode && roundRule.wins > 1) {
        var half = Math.ceil(roundRule.wins / 2);
        for (var k = 0; k < n; k++) if (roundWon[k] >= half) return false;
        return true;
      }
      return gameAt(frame) < totalFrames / 2;
    }
    function applySub(i, level, refund) {
      bots[i] = true;
      conn[i] = true;
      botLevels[i] = levelOf(level);
      // Le remplaçant ne lit ni n'écrit la sauvegarde du partant, et une mise rendue sort de la cagnotte du jeu.
      startSaves[i] = null;
      newSaves[i] = null;
      if (refund) stakes[i] = 0;
      subsDone.push([frame, i, botLevels[i], refund ? 1 : 0]);
    }
    function takeSubs() {
      while (subAsk.length > 0) {
        var q = subAsk.shift();
        if (bots[q[0]]) continue;
        var refund = subRefund(q[0]);
        applySub(q[0], q[1], refund);
        if (recOn) recSubs.push([frame - recFrom, q[0], botLevels[q[0]], refund ? 1 : 0]);
        if (typeof hooks.subbed === 'function') hooks.subbed(extIds[q[0]], refund, frame);
      }
    }
    // Miroir : remplacements que l'hôte a appliqués à ce pas de la bande.
    function mirrorSubs(tape, j) {
      var list = Array.isArray(tape.sub) ? tape.sub : [];
      for (var s = 0; s < list.length; s++) {
        var e = list[s];
        if (!Array.isArray(e) || e[0] !== j || !isInt(e[1]) || e[1] < 0 || e[1] >= n || bots[e[1]]) continue;
        applySub(e[1], e[2], e[3] === 1);
      }
    }
    function restoreSubs(list) {
      subsDone = [];
      if (!Array.isArray(list)) return;
      list.forEach(function (e) {
        if (!Array.isArray(e) || !isInt(e[1]) || e[1] < 0 || e[1] >= n) return;
        if (e[3] === 1) stakes[e[1]] = 0;
        subsDone.push([isInt(e[0]) ? e[0] : 0, e[1], levelOf(e[2]), e[3] === 1 ? 1 : 0]);
      });
    }
    /* ===== Remplaçant à chaud : fin du bloc ===== */

    var k = {
      // PROTOCOL 20.8 : sans fonction bot, en foule ou au miroir, rien ne change (la place reste inerte, B7).
      substitute: function (pid, level) {
        var i = indexOfExt(pid);
        if (i < 0 || mirrorMode || ended || crowd || typeof def.bot !== 'function' || bots[i]) return false;
        for (var q = 0; q < subAsk.length; q++) if (subAsk[q][0] === i) return true;
        subAsk.push([i, level === undefined ? BOT_LEVEL.DEFAULT : level]);
        return true;
      },
      setInput: function (pid, raw) {
        var i = indexOfExt(pid);
        // Miroir : les entrées n'arrivent que par les bandes de l'hôte.
        if (i < 0 || mirrorMode) return;
        var next = readInput(ctl, raw, crowd);
        for (var b = 0; b < 4; b++) {
          if (next[BUTTONS[b]] && !latest[i][BUTTONS[b]]) latch[i][BUTTONS[b]] = true;
        }
        latest[i] = next;
      },
      setConnected: function (pid, on) {
        var i = indexOfExt(pid);
        // Miroir : la présence aussi vient des bandes, sinon un départ compterait deux fois.
        if (i >= 0 && !mirrorMode) conn[i] = !!on;
      },
      // v1.7 (PROTOCOL 17.4) : level de 1 à 5 ; sans lui, celui de cfg.players, sinon 3. Un robot n'a pas de sauvegarde.
      addBot: function (pid, level) {
        var i = indexOfExt(pid);
        if (i < 0) return;
        bots[i] = true;
        conn[i] = true;
        if (level !== undefined) botLevels[i] = levelOf(level);
        startSaves[i] = null;
        newSaves[i] = null;
      },
      step: step,
      render: render,
      /*
       * v1.10 (PROTOCOL §21.2) : { t: 'cfg', motion, contrast, textScale } de l'hôte, en pleine manche ; appliqué au
       * rendu suivant, hors de l'état. Le son (audio) a son propre chemin.
       */
      config: function (o) { applyConfig(o); },
      /*
       * v1.10 (Q1-7, B17) : cadrage pour le banc caméra (bench.js) : position, échelle (1 : le noyau ne zoome pas),
       * côté d'une case de a.map à l'écran (null sans carte) et pas de glissement de la caméra douce restants.
       */
      camera: function () {
        return { x: camX, y: camY, scale: 1, tile: map === null ? null : map.tile, easing: softLeft };
      },
      result: function () {
        var res = formatResult({ reason: reason, ranking: ranking() });
        // Bloc Manches (PROTOCOL 17.3) : manches gagnées par pid de l'hôte, seulement en match.
        if (matchMode) {
          res.rounds = {};
          for (var i = 0; i < n; i++) res.rounds[extIds[i]] = roundWon[i];
        }
        if (sidesT > 0) res.sides = sidesOut();
        // Bloc Sauvegarde (PROTOCOL 17.5) : nouvelles sauvegardes, seulement pour un jeu qui déclare save.
        return savesOut(res);
      },
      // v1.6 : titres de fin indexés par p.id (chaîne ou null), lus par le validateur (E15).
      awards: function () { return awards.slice(); },
      // v1.10 (Q1-12, Y5) : cause de chaque élimination indexée par p.id, null ou copie { text, by, step }, lue par driver.js.
      causes: function () {
        return causes.map(function (c) { return c === null ? null : { text: c.text, by: c.by, step: c.step }; });
      },
      hud: function () {
        var h = { timeLeft: Math.max(0, duration - frame * DT), scores: scores.slice(), out: out.slice(), turn: turnInfo() };
        // Bloc Manches : en match seulement, numéro de la manche, règle { wins, max } et manches gagnées par p.id.
        if (matchMode) {
          h.round = roundN;
          h.rounds = { wins: roundRule.wins, max: roundRule.max };
          h.roundWins = roundWon.slice();
        }
        // v1.10 : en camps seulement, taille, camp de chaque p.id et score des deux camps (bandeau de l'hôte).
        if (sidesT > 0) h.sides = { t: sidesT, side: sideOf.slice(), scores: sideScores() };
        return h;
      },
      // { pid, number, timeLeft, seconds, resolving } avec le pid de l'hôte (comme hooks.turn), ou null en temps réel.
      turn: turnInfo,
      // Écran privé (PROTOCOL 9.2) : dernière image par pid, et compteurs lus par le validateur (N1 à N3).
      screens: screens,
      // Saisie (PROTOCOL 13.1) : réponse d'un téléphone, appliquée au début du pas suivant ; demandes ouvertes par pid.
      setAnswer: setAnswer,
      asks: openAsks,
      phoneStats: function () {
        var copy = {};
        Object.keys(phoneStats).forEach(function (key) { copy[key] = phoneStats[key]; });
        return copy;
      },
      stats: stats,
      players: players,
      seed: seed
    };
    Object.defineProperty(k, 'ended', { enumerable: true, get: function () { return ended; } });
    Object.defineProperty(k, 'state', { enumerable: true, get: function () { return state; } });

    /* ===== Miroir (PROTOCOL 9.3) : début du bloc =====
     * Un téléphone rejoue la manche à partir de l'instantané et des bandes de l'hôte.
     * L'instantané recense tout ce qui décide de la suite (état du jeu, hasard, scores,
     * éliminés et leur ordre, présence, entrées courantes et précédentes, chronos, phase,
     * tour et résolution, robots, demandes de saisie et réponses). Hors instantané : effets (particules, popups,
     * tremblement, sons), messages vers les téléphones, stats ; ils se rejouent sur place.
     * Le format de l'instantané et de la bande n'appartient qu'à ce bloc.
     */
    // NOTE 2026-11 : version 2 depuis la saisie (PROTOCOL 13.1). Une bande peut porter des réponses (champ ans) et
    // l'instantané l'état de saisie (ask, askPending) : un miroir resté sur l'ancien noyau les ignorerait et
    // divergerait sans le savoir ; il refuse désormais la bande et redemande, jusqu'à ce que son cache se renouvelle.
    var MIRROR_VERSION = 2;
    // Pas d'incrément de mulberry32 : après c tirages depuis l'état b, l'état vaut b + c × ce pas.
    var MULBERRY_STEP = 0x6D2B79F5;
    var mirrorMode = cfg.mirror === true;
    // PROTOCOL 9.3 : le miroir n'appelle aucun crochet (ni tell, ni vibration, ni tour, ni écran).
    if (mirrorMode) hooks = {};

    // NOTE 2026-11 : a.rand lit la variable rng à chaque appel ; l'envelopper compte les tirages
    // sans changer la suite, ce qui rend l'état du générateur lisible pour l'instantané.
    var rngBase = seed;
    var rngCalls = 0;
    var rngSource = rng;
    rng = function () { rngCalls++; return rngSource(); };
    function rngState() {
      return (rngBase + Math.imul(rngCalls, MULBERRY_STEP)) >>> 0;
    }
    function reseedRng(st) {
      rngBase = st >>> 0;
      rngCalls = 0;
      rngSource = mulberry32(rngBase);
    }

    var recOn = false;        // hôte : enregistrement des bandes actif
    var recFrom = 0;          // image du premier pas de la bande en cours
    var recEvents = [];       // [pas dans la bande, joueur, ...entrée] (voir inputEntry)
    var recAnswers = [];      // bloc Saisie : [pas dans la bande, joueur, réponse] appliquée à ce pas (voir tapeAnswers)
    var recLast = [];         // dernière entrée écrite par joueur : on n'écrit que les changements
    var recForceAll = false;  // prochain pas écrit en entier (début d'enregistrement, instantané pris)
    var mirQueue = [];        // miroir : bandes reçues, pas encore jouées jusqu'au bout
    var mirNext = 0;          // miroir : image qui suit le dernier pas reçu
    var mirDiverged = false;

    function copyJson(v) {
      return JSON.parse(JSON.stringify(v));
    }
    function fnv1a(str) {
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }
    // Tour par tour, résolution du coup et phase tous ensemble comprises (commentaires ETAT V1.2 et V1.3 plus haut).
    function turnFields() {
      var t = {
        pid: turnPid, last: turnLast, number: turnNumber, left: turnLeft, action: turnAction,
        wait: turnWait, waitAction: turnWaitAction, actionWait: turnActionWait
      };
      // SDK-3 : seulement pendant un tour raccourci, pour que l'empreinte des jeux sans a.limitTurn ne change pas.
      if (turnLimit > 0) t.limit = turnLimit;
      // v1.7 : le sens seulement en ordre 'random', le gel seulement quand il sert ; l'empreinte des jeux d'avant ne
      // change pas. holdUsed reste jusqu'à la fin d'un tour qui a eu un gel : la borne cumulée suit ainsi le miroir.
      if (turnRandom) t.dir = turnDir;
      if (turnHeld) t.held = true;
      if (turnHoldUsed > 0) t.holdUsed = turnHoldUsed;
      // NOTE 2026-11 : seulement en mode mixed, pour que l'empreinte des jeux de la v1.2 ne change pas
      // (un miroir resté sur l'ancien noyau en cache ne diverge pas de l'hôte pendant la mise en ligne).
      if (mixedMode) {
        t.together = togetherLeft;
        t.togetherSeconds = togetherSeconds;
        t.togetherAsk = togetherAsk;
      }
      return t;
    }
    /*
     * Cœur de l'instantané, et seul contenu de l'empreinte. Les entrées pas encore lues
     * (latest, latch) et la présence (conn) changent entre deux pas, au gré du réseau :
     * les bandes les portent, l'empreinte ne les compte donc pas.
     */
    function coreFields(gameState) {
      var core = {
        v: MIRROR_VERSION, n: n, frame: frame, ended: ended, reason: reason, endAsked: endAsked,
        outCounter: outCounter, rng: rngState(), state: gameState,
        scores: scores.slice(), out: out.slice(), outOrder: outOrder.slice(), bots: bots.slice(),
        cur: copyJson(cur), prev: copyJson(prev), turn: turnFields()
      };
      // Bloc Formats : seulement pour un jeu qui déclare un format ou un but (empreinte de la v1.3 inchangée).
      if (formatsOn) core.formats = formatFields();
      // Bloc Monde : seulement pour un jeu qui a un monde ou une carte (empreinte de la v1.3 inchangée).
      if (worldUsed) core.world = worldFields();
      // Bloc Saisie : seulement pour une manche où une demande a été ouverte (empreinte des autres jeux inchangée).
      if (askUsed) core.ask = askFields();
      // v1.7, blocs Manches et Mode : seulement en match, seulement pour un jeu à modes (empreinte des autres inchangée).
      if (matchMode) core.match = matchFields();
      if (variantId !== null) core.variant = variantId;
      // v1.10 : seulement en camps (empreinte des autres parties inchangée) ; win, le camp donné par a.winSide.
      if (sidesT > 0) core.sides = { t: sidesT, side: sideOf.slice(), win: sideForced };
      // v1.15 : seulement après une première place donnée (empreinte des autres jeux inchangée).
      if (placed) core.places = places.slice();
      /*
       * v1.10 (Q1-12, Q1-13, Q1-15) : gel et tirages dès le premier appel, aides pour un jeu qui déclare aids ; absents
       * sinon, l'empreinte des autres jeux ne change pas.
       */
      if (freeze !== null) core.freeze = copyJson(freeze);
      // v1.14 : appuis en attente d'un pas de jeu, à un cran autre que le défaut seulement (bloc Rapidité).
      if (paceEdge !== null) core.pace = copyJson(paceEdge);
      if (draws !== null) core.draws = copyJson(draws);
      if (aidsDef !== null) core.aids = copyJson(aidPick);
      return core;
    }
    function hash() {
      return fnv1a(JSON.stringify(coreFields(state)));
    }
    // v1.11 : ce que rend snapshot(), sans toucher à la bande ; l'anneau du ralenti en prend ses copies (PROTOCOL 22.1).
    function capture() {
      var snap = coreFields(copyJson(state));
      snap.latest = copyJson(latest);
      snap.latch = copyJson(latch);
      snap.conn = conn.slice();
      // Bloc Saisie : réponses reçues, pas encore appliquées ; comme latest, hors de l'empreinte.
      if (askUsed) snap.askPending = askPending.slice();
      /*
       * v1.7 : niveaux des robots (seulement s'il y en a un autre que 3, le défaut d'un instantané qui n'en dit rien) et
       * sauvegardes de départ (jeu à save), que le miroir lit par a.save. Constants pendant la manche : hors de l'empreinte.
       */
      var leveled = false;
      for (var li = 0; li < n; li++) if (bots[li] && botLevels[li] !== BOT_LEVEL.DEFAULT) leveled = true;
      if (leveled) snap.levels = botLevels.slice();
      if (def.save === true) snap.saves = copyJson(startSaves);
      // Comme les titres : les nouvelles sauvegardes ne décident de rien mais font partie du résultat d'un noyau restauré.
      if (newSaves.some(function (v) { return v !== null; })) snap.newSaves = copyJson(newSaves);
      // NOTE 2026-11 (v1.6) : les titres de a.award n'entrent pas dans l'empreinte (ils ne décident pas de la suite),
      // mais ils font partie du résultat : un jeu qui ne redit un titre que s'il change (foot-ressort) le perdait sur
      // un noyau restauré en cours de manche (test-mirror, « restauration en cours de manche »). Écrits seulement
      // s'il y en a un : l'instantané des jeux sans titre ne change pas.
      if (awards.some(function (t) { return t !== null; })) snap.awards = awards.slice();
      // v1.10 (PROTOCOL 20.8) : seulement après un remplacement ; hors de l'empreinte, qui couvre déjà bots.
      if (subsDone.length > 0) snap.subs = copyJson(subsDone);
      return snap;
    }
    function snapshot() {
      var snap = capture();
      // Un instantané peut tomber au milieu d'une bande : son pas suivant s'écrit en entier.
      recForceAll = true;
      return snap;
    }
    function restoreQuality(snap) {
      // v1.14 : appuis en attente, rien sans cran (un instantané d'un autre cran ne doit pas en inventer).
      var pe = snap.pace;
      paceEdge = paceRate === null || !isArrayOfN(pe) ? null : pe.map(function (e) {
        return [Array.isArray(e) && isInt(e[0]) ? e[0] & 15 : 0, Array.isArray(e) && isInt(e[1]) ? e[1] & 15 : 0];
      });
      var fz = snap.freeze;
      var count = function (v, max) { return isInt(v) ? clamp(v, 0, max) : 0; };
      freeze = !isObj(fz) ? null : {
        all: count(fz.all, HITSTOP.MAX + 1),
        seats: given.map(function (x, i) { return count(isArrayOfN(fz.seats) ? fz.seats[i] : 0, HITSTOP.MAX + 1); }),
        log: (Array.isArray(fz.log) ? fz.log : []).filter(function (e) {
          return Array.isArray(e) && isInt(e[0]) && isInt(e[1]) && e[1] > 0 && e[1] <= HITSTOP.MAX;
        }).slice(-HITSTOP.PER_SEC).map(function (e) { return [e[0], e[1]]; }),
        lag: isInt(fz.lag) && fz.lag >= 0 ? fz.lag : 0
      };
      draws = null;
      var dw = snap.draws;
      if (isObj(dw)) {
        draws = { bags: {}, prd: {} };
        Object.keys(isObj(dw.bags) ? dw.bags : {}).slice(0, BAG.KEYS).forEach(function (key) {
          var b = dw.bags[key];
          if (!OPTION_KEY.test(key) || !isObj(b) || !Array.isArray(b.src) || !Array.isArray(b.left)) return;
          var src = b.src.filter(drawItem).slice(0, BAG.ITEMS);
          if (src.length > 0) draws.bags[key] = { src: src, left: b.left.filter(drawItem).slice(0, BAG.ITEMS) };
        });
        Object.keys(isObj(dw.prd) ? dw.prd : {}).slice(0, PRD_KEYS).forEach(function (key) {
          if (OPTION_KEY.test(key) && isInt(dw.prd[key]) && dw.prd[key] >= 1) draws.prd[key] = dw.prd[key];
        });
      }
      for (var i = 0; i < n; i++) aidPick[i] = aidsDef !== null && isArrayOfN(snap.aids) ? aidOf(snap.aids[i], false) : aidPick[i];
    }
    function isArrayOfN(v) {
      return Array.isArray(v) && v.length === n;
    }
    function isSnapshot(snap) {
      if (!isObj(snap) || snap.v !== MIRROR_VERSION || snap.n !== n || !isInt(snap.frame)) return false;
      if (!isObj(snap.state) || !isObj(snap.turn) || !isInt(snap.rng)) return false;
      var lists = [snap.scores, snap.out, snap.outOrder, snap.bots, snap.conn, snap.latest, snap.latch, snap.cur, snap.prev];
      return lists.every(isArrayOfN);
    }
    function restore(snap) {
      if (!isSnapshot(snap)) return false;
      frame = snap.frame;
      stats.frame = frame;
      ended = snap.ended === true;
      reason = snap.reason === undefined ? null : snap.reason;
      endAsked = snap.endAsked === true;
      outCounter = snap.outCounter;
      reseedRng(snap.rng);
      state = copyJson(snap.state);
      placed = isArrayOfN(snap.places);
      for (var pl = 0; pl < n; pl++) places[pl] = placed && isInt(snap.places[pl]) ? clamp(snap.places[pl], 0, Math.max(8, n)) : 0;
      for (var i = 0; i < n; i++) {
        scores[i] = snap.scores[i];
        out[i] = snap.out[i];
        outOrder[i] = snap.outOrder[i];
        bots[i] = snap.bots[i];
        conn[i] = snap.conn[i];
        latest[i] = copyJson(snap.latest[i]);
        latch[i] = copyJson(snap.latch[i]);
        cur[i] = copyJson(snap.cur[i]);
        prev[i] = copyJson(snap.prev[i]);
        // L'instantané du miroir arrive par le réseau : un titre se revérifie comme à l'entrée de a.award.
        var given = isArrayOfN(snap.awards) && typeof snap.awards[i] === 'string'
          ? cleanText(snap.awards[i]).text.trim().slice(0, AWARD.CHARS).trim() : '';
        awards[i] = given.length > 0 ? given : null;
      }
      turnPid = snap.turn.pid;
      turnLast = snap.turn.last;
      turnNumber = snap.turn.number;
      turnLeft = snap.turn.left;
      turnLimit = isInt(snap.turn.limit) && snap.turn.limit > 0 ? snap.turn.limit : 0;
      turnDir = turnRandom && snap.turn.dir === -1 ? -1 : 1;
      turnHeld = snap.turn.held === true;
      turnHoldUsed = isInt(snap.turn.holdUsed) ? clamp(snap.turn.holdUsed, 0, TURN_HOLD_MAX * FPS) : 0;
      turnAction = snap.turn.action;
      turnWait = snap.turn.wait;
      turnWaitAction = snap.turn.waitAction;
      turnActionWait = snap.turn.actionWait;
      togetherLeft = mixedMode && isInt(snap.turn.together) ? snap.turn.together : 0;
      togetherSeconds = mixedMode && isInt(snap.turn.togetherSeconds) ? snap.turn.togetherSeconds : 0;
      togetherAsk = mixedMode && isInt(snap.turn.togetherAsk) ? snap.turn.togetherAsk : 0;
      restoreFormats(snap.formats);
      restoreWorld(snap.world);
      restoreAsks(snap.ask, snap.askPending);
      // v1.7 : manches, niveaux des robots (3 sans indication), sauvegardes de départ revérifiées comme à l'entrée.
      restoreMatch(snap.match);
      // v1.10 : mises rendues aux partants remplacés (les robots eux-mêmes sont dans bots et levels).
      restoreSubs(snap.subs);
      // v1.10 : les camps viennent de begin, comme au miroir ; seul le vainqueur donné par a.winSide se reprend.
      sideForced = sidesT > 0 && isObj(snap.sides) && (snap.sides.win === 0 || snap.sides.win === 1) ? snap.sides.win : -1;
      // v1.10 (Q1-12, Q1-13, Q1-15) : revérifiés comme à l'entrée, l'instantané du miroir arrive par le réseau.
      restoreQuality(snap);
      for (var ri = 0; ri < n; ri++) {
        botLevels[ri] = isArrayOfN(snap.levels) ? levelOf(snap.levels[ri]) : BOT_LEVEL.DEFAULT;
        startSaves[ri] = def.save === true && !bots[ri] && isArrayOfN(snap.saves) ? saveOf(snap.saves[ri]) : null;
        var kept = startSaves[ri] !== null && isArrayOfN(snap.newSaves) ? plainJson(snap.newSaves[ri]) : null;
        newSaves[ri] = kept !== null && kept.length <= SAVE.CHARS ? JSON.parse(kept) : null;
      }
      // Repartir de cet instantané : la file du miroir et la bande de l'hôte recommencent ici.
      mirQueue = [];
      mirNext = frame;
      mirDiverged = false;
      recFrom = frame;
      recEvents = [];
      recAnswers = [];
      recSubs = [];
      recForceAll = true;
      // v1.11 : copies et entrées d'avant le saut ne valent plus pour le ralenti ; le coup retenu et son clip restent.
      ring = [];
      inRing = [];
      /*
       * NOTE 2026-12 : début de manche inconnu après un saut (relecture 1 du lot 3, défaut 3). Il n'entre pas dans
       * l'instantané, qui doit rester à l'octet pour les 45 jeux : on le pose au pas repris, jamais plus tôt que le vrai
       * début. Un miroir repris en pleine manche refuse donc le ralenti dès que l'hôte le refuse ; il le refusait déjà
       * le plus souvent, l'anneau vidé ci-dessus laissant un trou avant ce pas.
       */
      roundFrom = frame;
      return true;
    }

    // Entrée d'un joueur telle que le pas suivant la lira : [x, y, part de a, b, c, d, appuis brefs, présent].
    function inputEntry(i) {
      var s = latest[i].share;
      var l = latch[i];
      var taps = (l.a ? 1 : 0) | (l.b ? 2 : 0) | (l.c ? 4 : 0) | (l.d ? 8 : 0);
      return [latest[i].x, latest[i].y, s.a, s.b, s.c, s.d, taps, conn[i] ? 1 : 0];
    }
    function sameEntry(e1, e2) {
      if (!e2) return false;
      for (var j = 0; j < e1.length; j++) if (e1[j] !== e2[j]) return false;
      return true;
    }
    // Hôte, au début de chaque pas enregistré. Les appuis brefs repartent de zéro après chaque pas :
    // un appui bref non nul s'écrit donc toujours.
    function recordStep() {
      var j = frame - recFrom;
      for (var i = 0; i < n; i++) {
        var e = inputEntry(i);
        if (recForceAll || e[6] !== 0 || !sameEntry(e, recLast[i])) recEvents.push([j, i].concat(e));
        recLast[i] = e;
      }
      recForceAll = false;
      // Bloc Saisie : les réponses que ce pas applique ; toujours écrites, une réponse ne se déduit pas du pas d'avant.
      tapeAnswers(j, recAnswers);
    }
    function record(on) {
      var wanted = on === true && !mirrorMode;
      // Déjà actif (nouveau spectateur, début de manche redit) : la bande en cours continue,
      // sinon ses pas seraient perdus et les spectateurs déjà là verraient un trou.
      if (wanted && recOn) return;
      recOn = wanted;
      recFrom = frame;
      recEvents = [];
      recAnswers = [];
      recSubs = [];
      recForceAll = true;
    }
    function takeTape() {
      if (!recOn || frame === recFrom) return null;
      var tape = { v: MIRROR_VERSION, from: recFrom, n: frame - recFrom, ev: recEvents, hash: hash() };
      // Bloc Saisie : champ ans seulement quand la bande porte une réponse ; celle d'un jeu sans saisie garde sa forme.
      if (recAnswers.length > 0) tape.ans = recAnswers;
      // v1.10 (PROTOCOL 20.8) : champ sub seulement quand la bande porte un remplacement.
      if (recSubs.length > 0) tape.sub = recSubs;
      recFrom = frame;
      recEvents = [];
      recAnswers = [];
      recSubs = [];
      return tape;
    }

    function isTape(t) {
      return isObj(t) && t.v === MIRROR_VERSION && isInt(t.from) && isInt(t.n) && t.n > 0 &&
        Array.isArray(t.ev) && isInt(t.hash) && (t.ans === undefined || Array.isArray(t.ans)) &&
        (t.sub === undefined || Array.isArray(t.sub));
    }
    // Accepte une bande qui couvre l'image attendue (y compris à cheval sur un instantané) ; trou = false.
    function feed(tape) {
      if (!mirrorMode || !isTape(tape)) return false;
      if (tape.from + tape.n <= mirNext) return true;
      if (tape.from > mirNext) return false;
      mirQueue.push(tape);
      mirNext = tape.from + tape.n;
      return true;
    }
    function num(v) {
      return isNum(v) ? v : 0;
    }
    // Pose l'entrée écrite par l'hôte telle quelle : la repasser par readInput pourrait l'arrondir.
    function applyEntry(ev) {
      var i = ev[1];
      if (!isInt(i) || i < 0 || i >= n) return;
      var sh = { a: num(ev[4]), b: num(ev[5]), c: num(ev[6]), d: num(ev[7]) };
      latest[i] = { x: num(ev[2]), y: num(ev[3]), a: sh.a > 0.5, b: sh.b > 0.5, c: sh.c > 0.5, d: sh.d > 0.5, share: sh };
      latch[i] = { a: (ev[8] & 1) !== 0, b: (ev[8] & 2) !== 0, c: (ev[8] & 4) !== 0, d: (ev[8] & 8) !== 0 };
      conn[i] = ev[9] === 1;
    }
    // Miroir, au début de chaque pas : prend le pas suivant de la file et pose ses entrées ; false si la file est vide.
    function mirrorTakeStep() {
      if (mirQueue.length === 0 || frame >= mirNext) return false;
      var tape = mirQueue[0];
      var j = frame - tape.from;
      for (var e = 0; e < tape.ev.length; e++) {
        if (Array.isArray(tape.ev[e]) && tape.ev[e][0] === j) applyEntry(tape.ev[e]);
      }
      // Bloc Saisie : réponses que l'hôte a appliquées à ce pas ; applyAnswers les rend lisibles juste après, comme chez lui.
      var ans = Array.isArray(tape.ans) ? tape.ans : [];
      for (var q = 0; q < ans.length; q++) {
        if (Array.isArray(ans[q]) && ans[q][0] === j) feedAnswer(ans[q]);
      }
      mirrorSubs(tape, j);
      return true;
    }
    // Miroir, à la fin de chaque pas : une bande jouée jusqu'au bout doit retomber sur l'empreinte de l'hôte.
    function mirrorEndStep() {
      var tape = mirQueue[0];
      if (!tape || frame < tape.from + tape.n) return;
      mirQueue.shift();
      // v1.11 : la bande d'un clip n'a pas d'empreinte de fin ; le ralenti se contrôle au pas marqué (replayEndStep).
      if (replayInfo === null && hash() !== tape.hash) mirDiverged = true;
    }

    k.snapshot = snapshot;
    k.restore = restore;
    k.hash = hash;
    k.record = record;
    k.takeTape = takeTape;
    k.feed = feed;
    k.pending = function () { return ended ? 0 : Math.max(0, mirNext - frame); };
    k.diverged = function () { return mirDiverged; };
    k.mirror = mirrorMode;
    // ===== Miroir : fin du bloc =====

    /* ===== Ralenti (v1.11, PROTOCOL 22.1) : suite du bloc =====
     * Anneau privé du noyau vivant : une copie de capture() tous les EVERY pas (RING au plus, en texte JSON) et les
     * entrées appliquées des INPUTS derniers pas, robots exclus (le rejeu les recalcule). Le clip se taille à la
     * demande dans cet anneau : un coup joué plus de quatre secondes avant la fin n'y tient plus, et n'a pas de ralenti.
     */
    var ring = [];     // [{ f, text }] du plus ancien au plus récent
    var inRing = [];   // inRing[f % INPUTS] = { f, e: [[place, ...entrée]], a: [[place, réponse]] }
    function ringCapture() {
      var text = JSON.stringify(capture());
      if (text.length > REPLAY.MAX_SNAP) {
        // Une partie trop lourde pour le ralenti n'en a pas : pas de copie tronquée, pas de mémoire gardée.
        replayDead = true;
        ring = [];
        inRing = [];
        hl = null;
        stats.replayTooBig = true;
        stats.replayRing = 0;
        return;
      }
      ring.push({ f: frame, text: text });
      if (ring.length > REPLAY.RING) ring.shift();
      var size = JSON.stringify(inRing).length;
      for (var r = 0; r < ring.length; r++) size += ring[r].text.length;
      stats.replayRing = size;
    }
    // Au point de la bande (recordStep) : ce que ce pas lit, présence et réponses comprises.
    function ringInputs() {
      var e = [];
      var an = [];
      for (var i = 0; i < n; i++) {
        if (bots[i]) continue;
        e.push([i].concat(inputEntry(i)));
        if (askUsed && askPending[i] !== null) an.push([i, askPending[i]]);
      }
      inRing[frame % REPLAY.INPUTS] = { f: frame, e: e, a: an };
    }
    // Fin du pas : empreinte du coup (noyau vivant, une fois) ; contrôle au pas marqué (noyau de ralenti).
    function replayEndStep() {
      if (replayInfo !== null) {
        if (frame === replayInfo.mark + 1 && hash() !== replayInfo.hash) mirDiverged = true;
        return;
      }
      if (hl.hash === null && frame === hl.step + 1) hl.hash = hash();
      // NOTE 2026-12 (2.11.0) : un jeu qui garde un bilan après le coup décisif (Boom Royal : coup de grâce puis 5 s
      // de BILAN) finit au-delà de l'anneau ; le clip est donc figé AFTER pas après le coup, en texte (copie neuve).
      if (hl.hash !== null && hl.pin === undefined && frame === hl.step + REPLAY.AFTER) hl.pin = JSON.stringify(cutClip(frame));
    }
    function cutClip(endF) {
      var mark = hl.step;
      var pick = null;
      for (var r = ring.length - 1; r >= 0 && pick === null; r--) if (ring[r].f <= mark - REPLAY.BEFORE) pick = ring[r];
      // Faute de copie assez ancienne, la plus vieille, pourvu qu'elle montre au moins une seconde avant le coup.
      if (pick === null && ring.length > 0 && ring[0].f <= mark - REPLAY.EVERY) pick = ring[0];
      if (pick === null) return null;
      var from = pick.f;
      var end = Math.min(mark + REPLAY.AFTER, endF);
      if (end <= mark) return null;
      var ev = [];
      var ans = [];
      var last = [];
      for (var f = from; f < end; f++) {
        var slot = inRing[f % REPLAY.INPUTS];
        // Un trou (restauration, coup trop ancien) : pas de ralenti plutôt qu'un ralenti faux.
        if (!slot || slot.f !== f) return null;
        var j = f - from;
        for (var q = 0; q < slot.e.length; q++) {
          var i = slot.e[q][0];
          var e = slot.e[q].slice(1);
          // Même règle que la bande : premier pas en entier, puis les changements et tout appui bref.
          if (j === 0 || e[6] !== 0 || !sameEntry(e, last[i])) ev.push([j, i].concat(e));
          last[i] = e;
        }
        for (var w = 0; w < slot.a.length; w++) ans.push([j, slot.a[w][0], slot.a[w][1]]);
      }
      var sub = [];
      subsDone.forEach(function (x) { if (x[0] >= from && x[0] < end) sub.push([x[0] - from, x[1], x[2], x[3]]); });
      var rest = {
        v: 1, from: from, show: Math.max(from, mark - REPLAY.BEFORE), n: end - from, ev: ev, mark: mark, hash: hl.hash,
        who: extIds[hl.who], by: hl.by === null ? null : extIds[hl.by], label: hl.label
      };
      if (ans.length > 0) rest.ans = ans;
      if (sub.length > 0) rest.sub = sub;
      rest.snap = JSON.parse(pick.text);
      return rest;
    }
    // Noyau vivant, partie finie : un objet neuf à chaque appel, ou null si la partie n'a pas droit au ralenti.
    function replayClip() {
      if (!replayOn || replayDead || hl === null || hl.hash === null || !ended) return null;
      if (turnMode && !mixedMode) return null;
      if (format !== 'round' && format !== 'match') return null;
      if (REPLAY_ENDS.indexOf(reason) < 0) return null;
      if (frame - (matchMode ? roundFrom : 0) < REPLAY.MIN_STEPS) return null;
      var c = cutClip(frame);
      return c !== null ? c : (hl.pin ? JSON.parse(hl.pin) : null);
    }
    // Noyau quiet et miroir : pose la copie et la bande du clip ; k.step() le rejoue ensuite.
    function replayLoad(clip) {
      if (!quietMode || !mirrorMode || !isObj(clip) || clip.v !== 1 || !isInt(clip.from) || !isInt(clip.n) ||
        clip.n <= 0 || !isInt(clip.mark) || !isInt(clip.hash) || !Array.isArray(clip.ev)) return false;
      if (!restore(clip.snap) || frame !== clip.from) return false;
      var who = indexOfExt(clip.who);
      var by = clip.by === null || clip.by === undefined ? null : indexOfExt(clip.by);
      if (who < 0 || by === -1) return false;
      var label = typeof clip.label === 'string' ? cleanText(clip.label).text.trim().slice(0, REPLAY.LABEL) : '';
      replayInfo = { who: who, by: by, label: label, mark: clip.mark, hash: clip.hash };
      var tape = { v: MIRROR_VERSION, from: clip.from, n: clip.n, ev: clip.ev, hash: clip.hash };
      if (Array.isArray(clip.ans)) tape.ans = clip.ans;
      if (Array.isArray(clip.sub)) tape.sub = clip.sub;
      return feed(tape);
    }
    k.replayClip = replayClip;
    k.replayLoad = replayLoad;
    // Le bac à sable le dit au noyau vivant quand le ralenti a divergé : compté, à garder à 0 (scripts/test-replay.js).
    k.replayDiverged = function () { if (replayOn) stats.replayDiverged++; };
    k.quiet = quietMode;
    // ===== Ralenti : fin du bloc =====

    state = def.init(a);
    if (!isObj(state)) throw DefError('A7', 'init doit retourner un objet simple');
    // Bloc Formats : le premier niveau se prépare dès la création, sa carte ouvre la partie.
    if (adventure) enterStage();
    // Bloc Manches : de même pour la première manche d'un match, et sa carte « MANCHE 1 ».
    if (matchMode) enterRound();
    scanState();
    return k;
  }

  /*
   * Dans l'iframe bac à sable, le source du jeu s'exécute avant sandbox.js :
   * sans cette écoute posée dès le noyau, une erreur de syntaxe du jeu serait
   * perdue et l'hôte ne recevrait qu'un « aucun appel à Arcadian.game ».
   */
  var loadErrors = [];
  if (root.addEventListener && root.parent && root.parent !== root) {
    root.addEventListener('error', function (ev) {
      if (loadErrors.length < 5) loadErrors.push(String((ev && ev.message) || 'erreur de chargement'));
    });
  }

  root.Arcadian = Arcadian;
  root.ArcadianKernel = {
    VERSION: VERSION,
    loadErrors: loadErrors,
    W: W, H: H, TOP: TOP, FPS: FPS,
    CONTROLS: CONTROLS, PALETTE: PALETTE, PLAYER_COLORS: PLAYER_COLORS, SFX: SFX, LIMITS: LIMITS,
    // v1.10 (PROTOCOL §21.1, lot LQ-1) : couleurs sûres, simulation de CVD, zone sûre, planchers de texte, hauteur du
    // bandeau plat, caméra douce, secousse, carte de balle de match ; lus par lint.js, l'hôte et les suites.
    SAFE_PLAYER_COLORS: SAFE_PLAYER_COLORS, CVD: CVD, SAFE_ZONE: SAFE_ZONE, TEXT_MIN: TEXT_MIN, TEXT_MIN_HUD: TEXT_MIN_HUD,
    HUD_FLAT_TOP: HUD_FLAT_TOP, CAM_EASE: CAM_EASE, SHAKE: SHAKE, MATCH_POINT_FRAMES: MATCH_POINT_FRAMES,
    GENRES: GENRES, MODES: MODES, PHONE: PHONE,
    // v1.7 : valeurs de turn.order et borne du gel de a.holdTurn (secondes), recopiées par lint.js.
    TURN_ORDERS: TURN_ORDERS, TURN_HOLD_MAX: TURN_HOLD_MAX,
    // Bloc Saisie (PROTOCOL 13.1) : bornes d'une demande ; le relais y lit MAX, le validateur toutes les bornes.
    ASK: ASK,
    // Bloc Formats (PROTOCOL 11.1).
    FORMATS: FORMATS, GOALS: GOALS,
    // Bloc Monde (PROTOCOL 11.1).
    CAMERAS: CAMERAS, WORLD: WORLD_BOUNDS,
    MAP: { maxCols: MAP_MAX_COLS, maxRows: MAP_MAX_ROWS, maxTiles: MAP_MAX_TILES, tiles: MAP_TILES },
    // v1.6 (PROTOCOL 16.1) : annonce, titre de fin et note d'un son, recopiés par lint.js (contrôle test-sdk.js).
    ANNOUNCE: ANNOUNCE, AWARD: AWARD, SFX_STEP_MAX: SFX_STEP_MAX,
    // Bloc Habillage (PROTOCOL 11.1) : STYLES[id] = { label, palette, players, effects, music }.
    STYLES: STYLES, MUSIC: MUSIC, IMAGES: { max: MAX_IMAGES, name: IMAGE_NAME.source },
    // Bloc Fiche (SPEC §18, PROTOCOL 15) : bornes de howto, cleanHowto(raw, controls, tagline) pour l'hôte, le
    // relais et la manette, howtoText(value, max) pour une ligne seule (l'accroche, 80 caractères).
    HOWTO: HOWTO, cleanHowto: cleanHowto, howtoText: howtoText,
    // v1.15 (PROTOCOL 27.1) : bornes de g.vitals.
    VITALS: VITALS,
    // v1.7 (PROTOCOL 17.2 à 17.6) : modes, manches, robots à niveaux, sauvegarde ; bornes de duration par format.
    VARIANT: { MIN: VARIANT.MIN, MAX: VARIANT.MAX, ID: VARIANT.ID.source, LABEL: VARIANT.LABEL, FIELDS: VARIANT_FIELDS.slice() },
    ROUNDS: ROUNDS, BOT_LEVEL: BOT_LEVEL, SAVE: SAVE, STAGES: { min: STAGES_MIN, max: STAGES_MAX },
    DURATIONS: FORMAT_SECONDS, PALETTE_OWN: { max: OWN_PALETTE.MAX, name: OWN_PALETTE.NAME.source },
    resolveVariant: resolveVariant, variantsOf: variantsOf,
    /*
     * v1.8 (SPEC 16 et 22, PROTOCOL 18) : polices du thème (FONTS[id] = { family, weight, fallback, files: [{ src,
     * range }] }, pour les @font-face de l'hôte, de la manette et du miroir), bornes de theme (Q5), de sound (H7, poids
     * en octets, lus par le validateur et la fabrication) et de bets ; contrastOf(a, b), rapport WCAG de deux #rrggbb.
     */
    FONTS: FONTS, THEME: THEME, BETS: BETS, contrastOf: contrastOf,
    // J1 : forme d'une clé d'option (source de l'expression), pour le lint, l'hôte et la manette.
    OPTION_KEY: OPTION_KEY.source,
    /*
     * v1.9 : bornes des champs de présentation d'une option (J1), illustrations (Q6 : clé en source d'expression,
     * repères, artSize(key) et renderArt(def, key, surface) pour la fabrication des aperçus).
     */
    OPTION_META: OPTION_META,
    ART: Object.freeze({ MAX: ART.MAX, KEY: ART.KEY.source, WIDE: ART.WIDE, SQUARE: ART.SQUARE }),
    // v1.14 (PROTOCOL 25) : la rapidité, sa clé d'option, ses crans et ses icônes, pour le validateur et le banc.
    PACE: PACE,
    artSize: artSize, renderArt: renderArt,
    /*
     * v1.10 (PROTOCOL 20.2 à 20.5) : tables recopiées par lint.js (expressions en source), masque d'un set dans les
     * deux sens pour l'hôte, la manette et le pilote, table fair résolue (cartes comprises) d'une définition contrôlée.
     */
    OPTION_TYPES: OPTION_TYPES.slice(),
    OPTION_SET: Object.freeze({ CHOICES: OPTION_SET.CHOICES, ID: OPTION_SET.ID.source, MASK_MAX: OPTION_SET.MASK_MAX }),
    MAPS: MAPS, PRESETS: PRESETS,
    // v1.10 (PROTOCOL 20.7, 20.9) : tailles de camps (P10, recopiées par lint.js) et paliers de la musique sous les annonces.
    SIDES: SIDES, DUCK: DUCK,
    // v1.10 (PROTOCOL §21.1, Q1-9, Q1-10) : file des annonces, voix d'un son, priorités (H2), bus et compresseur « Télé ».
    ANNOUNCE_QUEUE: ANNOUNCE_QUEUE, VOICES: VOICES, PRIO: PRIO, BUSES: BUSES, COMP: COMP,
    // v1.10 (PROTOCOL §21.1, Q1-12, Q1-13, Q1-15) : gel, cause, tirages, aides et durées médianes (B17).
    HITSTOP: HITSTOP, CAUSE: CAUSE, PRD_C: PRD_C, BAG: BAG, PRD_KEYS: PRD_KEYS, PRD_P: PRD_P, AIDS: AIDS,
    MEDIAN_SECONDS: MEDIAN_SECONDS,
    setMask: setMask, setList: setList, fairTable: fairTable,
    SOUND: Object.freeze({
      KEYS: SOUND.KEYS, NAME: SOUND.NAME.source, FILE: SOUND.FILE.source, NAMES: SOUND.NAMES, PHASES: SOUND.PHASES,
      LICENSES: SOUND.LICENSES, LAYERS: SOUND.LAYERS, WAVES: SOUND.WAVES, FREQ: SOUND.FREQ, SPAN: SOUND.SPAN,
      MIN_DUR: SOUND.MIN_DUR, CREDIT: SOUND.CREDIT, SOURCE: SOUND.SOURCE,
      SFX_BYTES: SOUND.SFX_BYTES, MUSIC_BYTES: SOUND.MUSIC_BYTES, GAME_BYTES: SOUND.GAME_BYTES, LOOP: SOUND.LOOP
    }),
    paintPhone: paintPhone,
    DefError: DefError,
    takeDefinition: takeDefinition,
    meta: meta,
    create: create,
    CanvasSurface: CanvasSurface,
    NullSurface: NullSurface,
    // Bloc Rendu plat (PROTOCOL 17.1) : FlatPen et FLAT servent aux tests et aux surfaces logicielles plates.
    FlatCanvasSurface: FlatCanvasSurface,
    surfaceFor: surfaceFor,
    FLAT_FONT: FLAT_FONT,
    FlatPen: FlatPen,
    FLAT: Object.freeze({ DEPTH: FLAT_DEPTH, STROKE: FLAT_STROKE, DETAIL: 4, GLOW_BLUR: FLAT_GLOW_BLUR, steps: flatSteps }),
    WebAudio: WebAudio,
    cleanText: function (value) { return cleanText(value).text; },
    // v1.11 et v1.12 (PROTOCOL 22.1, 22.3) : bornes du ralenti et nombre d'émotes, recopiés par lint.js ; ajoutés en dernier.
    REPLAY: REPLAY, EMOTES: EMOTES,
    // v1.13 (PROTOCOL 22.7) : intervalle de chaque place, lu par l'écran pour le son d'une émote.
    SFX_SEAT: SFX_SEAT,
    // v1.15, perso (PROTOCOL §28.1, §28.2) : bornes de cast (recopiées par lint.js), noms des couleurs sûres ; en dernier.
    SAFE_PLAYER_NAMES: SAFE_PLAYER_NAMES, CAST: CAST,
    // v1.15 (PROTOCOL §29.1, §29.5) : table des touches, seule source, et fusion des entrées d'une place ; ajoutés en dernier.
    KEYBOARD: KEYBOARD, KEYBOARD_ZONES: KEYBOARD_ZONES, keyZone: keyZone, keyInput: keyInput, keyLegend: keyLegend,
    keyMerge: keyMerge
  };

  // Les outils Node (validateur, serveur) peuvent aussi faire require() ; dans le navigateur et sous vm, module n'existe pas.
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianKernel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
