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
 * Testé par : scripts/test-sdk.js, scripts/test-turns.js, scripts/test-phone.js, scripts/test-mirror.js,
 * scripts/test-formats.js, scripts/test-world.js, scripts/test-style.js, scripts/test-saisie.js et le
 * validateur (sdk/validator/).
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

  var OPTION_TYPES = ['range', 'text', 'color', 'toggle', 'choice'];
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
  var VARIANT_FIELDS = ['label', 'mode', 'turn', 'format', 'goal', 'stages', 'rounds', 'duration', 'players', 'controls',
    'howto', 'world', 'camera', 'music', 'tagline', 'bets'];
  var ROUNDS = Object.freeze({ WINS: Object.freeze([1, 9]), MAX: 15, CARD: 90 });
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
  // Q5 : huit rôles, tous écrits, chacun un nom de la palette du jeu ; contrastes WCAG de ink et accent sur bg.
  var THEME = Object.freeze({
    KEYS: Object.freeze(['font', 'colors', 'radius', 'border']),
    COLORS: Object.freeze(['bg', 'panel', 'ink', 'muted', 'accent', 'accent2', 'good', 'bad']),
    RADIUS: Object.freeze([0, 28]), BORDER: Object.freeze([0, 6]), DEFAULT_RADIUS: 12, DEFAULT_BORDER: 2,
    INK: 4.5, ACCENT: 3
  });
  /*
   * H7 : son propre d'un jeu. Les fichiers (MP3) sont servis par le site sous web/assets/audio/<slug>/, lus par
   * l'écran et passés au bac à sable en ArrayBuffer (begin.sounds). NOTE 2026-11 : les poids (en octets, ko de
   * 1 000) sont contrôlés par le validateur et la fabrication ; le noyau ne voit jamais les fichiers. Une recette
   * est une liste de couches ['tone', onde, f0, f1, début, durée, volume] ou ['noise', f0, f1, début, durée, volume],
   * celles des dix sons communs.
   */
  var SOUND = Object.freeze({
    KEYS: Object.freeze(['files', 'music', 'recipes', 'credits']),
    NAME: /^[a-z][a-z0-9]{0,15}$/, FILE: /^[a-z0-9][a-z0-9-]{0,47}\.mp3$/, NAMES: 32,
    PHASES: Object.freeze(['lobby', 'play', 'tense', 'podium']),
    LICENSES: Object.freeze(['CC0-1.0', 'CC-BY-4.0', 'OFL', 'MIT']),
    LAYERS: 8, WAVES: Object.freeze(['sine', 'square', 'sawtooth', 'triangle']),
    FREQ: Object.freeze([20, 12000]), SPAN: 2, MIN_DUR: 0.01, CREDIT: 120, SOURCE: 300,
    SFX_BYTES: 400000, MUSIC_BYTES: 3000000, GAME_BYTES: 12000000
  });
  // Mises d'or (SPEC 22) : bornes d'un bets, pas proposés au chef de partie, partage de la cagnotte.
  var BETS = Object.freeze({
    KEYS: Object.freeze(['min', 'max', 'step', 'default']), MIN: 0, MAX: 100000,
    STEP: Object.freeze([1, 10, 100]), DEFAULT: 10, POTS: Object.freeze(['rangs', 'gagnant'])
  });
  /*
   * v1.6 (PROTOCOL 16.1) : annonce des grands moments et titre de fin. Durées en pas : 72 pas à l'écran, dont 6 de
   * surgissement en taille 2 et 24 de fondu ; une annonce moins de 180 pas après la précédente est consignée (G8).
   */
  var ANNOUNCE = Object.freeze({ CHARS: 14, FRAMES: 72, POP: 6, FADE: 24, GAP: 180, SIZE: 3 });
  var AWARD = Object.freeze({ CHARS: 16 });
  // a.sfx(name, step) : une octave au plus au-dessus de la note de base (H6).
  var SFX_STEP_MAX = 12;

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
    } else {
      var ok = Array.isArray(o.choices) && o.choices.length > 0 &&
        o.choices.every(function (c) { return typeof c === 'string' && c.length > 0; });
      if (!ok) throw bad('demande une liste choices de chaînes non vides');
      if (o.choices.indexOf(o.default) < 0) throw bad('a un défaut absent de choices');
    }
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
    if (def.variants === undefined) { checkBase(def, false); return; }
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
        checkBase(resolveVariant(def, id), shared);
      } catch (e) {
        if (!(e instanceof DefError)) throw e;
        throw DefError(e.rule, 'mode ' + id + ' : ' + e.message.replace(/^\[[^\]]*\] /, ''));
      }
    });
  }

  /*
   * shared : false sans modes ; sinon { stage, round, turn }, vrai quand un mode au moins est en aventure, en match,
   * au tour par tour ou mixte. Les fonctions sont communes à tous les modes (stage, round, turnStart, timeout) : leur
   * présence hors de leur cadre n'est pas une faute si un autre mode s'en sert ; celle des champs en est toujours une.
   */
  function checkBase(def, shared) {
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
        checkOption(key, def.options[key]);
      });
    }
    checkGenre(def);
    checkMode(def, shared);
    checkWorld(def);
    checkHabillage(def);
    checkV17(def);
    checkV18(def);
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
    [['ink', THEME.INK], ['accent', THEME.ACCENT]].forEach(function (c) {
      var r = contrastOf(hex[c[0]], hex.bg);
      if (r < c[1]) {
        var fr = function (x) { return String(x).replace('.', ','); };
        throw DefError('Q5', 'theme : contraste de ' + c[0] + ' sur bg de ' + fr(Math.floor(r * 100) / 100) + ', ' + fr(c[1]) + ' au moins');
      }
    });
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
    return {
      font: { title: th.font.title, text: th.font.text }, colors: themeColors(def),
      radius: th.radius === undefined ? THEME.DEFAULT_RADIUS : th.radius,
      border: th.border === undefined ? THEME.DEFAULT_BORDER : th.border
    };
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
    var credits = snd.credits === undefined ? [] : snd.credits;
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
  }

  // Mises complétées par les défauts (bets déjà contrôlé, ou sur le point de l'être) ; copie, jamais l'objet du jeu.
  function betsOf(b) {
    var min = b.min === undefined ? BETS.MIN : b.min;
    var max = b.max === undefined ? BETS.MAX : b.max;
    var dflt = b.default === undefined ? (isInt(min) && isInt(max) ? clamp(BETS.DEFAULT, min, max) : BETS.DEFAULT) : b.default;
    return { min: min, max: max, step: Array.isArray(b.step) ? b.step.slice() : BETS.STEP.slice(), default: dflt };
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
      throw DefError('M2', 'duration doit laisser deux tours à chaque joueur : au moins ' + needed + ' secondes');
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
    DEFAULT_DIR: 'Se déplacer'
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
    } catch (e) {
      // Accesseur ou Proxy qui lève : ce qui est déjà lu reste, le reste garde son défaut.
    }
    return out;
  }
  /* ===== Fiche « Comment jouer » : fin du bloc ===== */

  /*
   * v1.7 (PROTOCOL 17.2) : meta(def, id) décrit le mode id résolu (le mode par défaut sans id) et ajoute variant
   * (id, ou null sans modes) et variants, la ligne de faits de chaque mode pour le salon et le catalogue.
   */
  function meta(def, id) {
    checkDef(def);
    var vid = variantIdOf(def, id);
    var out = describe(vid === null ? def : resolveVariant(def, vid));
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
      rounds: formatOf(def) === 'match' ? { wins: def.rounds.wins, max: def.rounds.max } : null, save: def.save === true,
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
    return {
      files: copy(snd.files), music: copy(snd.music), recipes: recipes,
      credits: (Array.isArray(snd.credits) ? snd.credits : []).map(function (c) {
        return { file: c.file, title: c.title, author: c.author, source: c.source, license: c.license };
      })
    };
  }

  // Une valeur d'organisateur invalide retombe sur le défaut : le jeu ne voit jamais que des valeurs autorisées.
  function resolveOptions(def, given) {
    var defs = copyOptions(def.options);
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
  function FlatPen(sink) {
    var m = [1, 0, 0, 1, 0, 0];
    var stack = [];
    var pen = { ox: 0, oy: 0 };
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

  /*
   * Ce que create() place devant la surface d'un jeu plat. Il garde l'interface des surfaces pixel (begin, offset,
   * rect, frame, circle, ring, line, poly, text, image) dont se servent bandeau, effets, cartes et classement, et la
   * rend en formes lissées par la plume ui, toujours sans transformation ; la plume pen, elle, sert au g plat et
   * porte la pile du jeu. Le tremblement d'offset est gardé dans shake. Une surface sans fill (la NullSurface du
   * validateur) reçoit chaque forme par un seul poly de ses chemins : son empreinte suffit à A8.
   * NOTE 2026-11 : circle, ring et line reprennent la géométrie des surfaces pixel (centre du pixel, rayon r + 0,5)
   * pour que les dessins du noyau gardent leurs places et leurs tailles en rendu plat.
   */
  function FlatAdapter(raw) {
    var sink = typeof raw.fill === 'function' ? raw : {
      detail: 1,
      fill: function (paths, css) { if (typeof raw.poly === 'function') raw.poly(paths, css); }
    };
    var counting = raw.nothing === true && typeof raw.fill !== 'function';
    var ui = counting ? NullPen(raw) : FlatPen(sink);
    var a = { flat: true, serial: 0, pen: counting ? NullPen(raw) : FlatPen(sink), ui: ui, shake: [0, 0] };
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
      var name = who.name.slice(0, TAG_CHARS).trim();
      var w = textWidth(name, 1);
      var cam = h.cam();
      var dims = h.size();
      var x0 = clamp(x - w / 2 - cam[0], 3, dims[0] - w - 3) + cam[0];
      var y0 = clamp(y - 3 - cam[1], 2, dims[1] - CHAR_H - 2) + cam[1];
      var t = sync();
      var a0 = h.alphaNow();
      t.alpha(a0 * TAG_BACK_ALPHA);
      put('R', [x0 - 2.5, y0 - 1.5, w + 5, CHAR_H + 3, 3.5], h.palette.bg);
      t.alpha(a0);
      putText(name, x0, y0, who.css, 1);
    };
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
    var noiseBuf = null;
    var muted = false;
    var VOLUME = 0.5;
    // Bloc Habillage : le séquenceur ne naît qu'au premier thème ; un jeu sans musique ne crée aucun nœud de plus.
    var box = null;
    var level = 0.5;

    function ensure() {
      if (ctx || !AC) return ctx;
      try { ctx = new AC(); } catch (e) { AC = null; return null; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuf.getChannelData(0);
      var rnd = mulberry32(7);
      for (var i = 0; i < len; i++) data[i] = rnd() * 2 - 1;
      return ctx;
    }
    function wake() {
      if (!ensure() || ctx.state !== 'suspended') return;
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    if (root.addEventListener) {
      ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
        root.addEventListener(ev, wake, { passive: true });
      });
    }

    function envelope(at, dur, vol) {
      var t = ctx.currentTime + at;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.connect(master);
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
      g.connect(master);
      src.start();
    }
    function wantedFile() {
      if (phaseNow === null) return null;
      if (phaseNow === 'tense' || (phaseNow === 'play' && tense)) return phaseFile.tense || phaseFile.play || null;
      return phaseFile[phaseNow] || null;
    }
    function dropTrack() {
      if (!track) return;
      var t = ctx.currentTime;
      var g = track.gain.gain;
      try {
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0, t + FADE);
        track.src.stop(t + FADE + 0.05);
      } catch (e) {
        // Piste déjà arrêtée : rien à fondre.
      }
      track = null;
    }
    // Pose la piste que veut la phase ; un fichier pas encore décodé la laisse muette jusqu'à son arrivée (decode).
    function refreshTrack() {
      var file = wantedFile();
      if (track && track.file === file) return;
      if (track) dropTrack();
      if (file === null || !buffers[file] || !ensure()) return;
      var t = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = buffers[file];
      src.loop = true;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(FILE_MUSIC_GAIN, t + FADE);
      src.connect(g);
      g.connect(master);
      src.start(t);
      track = { src: src, gain: g, file: file };
    }
    // Recopie défensive : le noyau a déjà contrôlé sound (H7), mais ce son peut servir hors d'une manche.
    function setSound(spec) {
      recipes = Object.create(null);
      fileOf = Object.create(null);
      phaseFile = Object.create(null);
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
      if (track) refreshTrack();
    }

    return {
      play: function (name, step) {
        if (muted || typeof name !== 'string') return;
        // v1.8 : fichier décodé, puis recette du jeu, puis son commun ; un fichier pas encore décodé laisse place au
        // son commun du même nom, ou au silence pour un nom propre au jeu.
        var buf = fileOf[name] !== undefined ? buffers[fileOf[name]] : undefined;
        var own = recipes[name];
        var common = Object.prototype.hasOwnProperty.call(SOUNDS, name);
        if (!buf && !own && !common) return;
        if (!ensure()) return;
        wake();
        // Un son programmé sur un contexte suspendu partirait en rafale au réveil : on le laisse tomber.
        if (ctx.state !== 'running') return;
        // Sans step, ou hors de 0 à SFX_STEP_MAX, le son garde sa note de base, comme avant la v1.6.
        var s = isInt(step) && step >= 0 && step <= SFX_STEP_MAX ? step : 0;
        pitch = Math.pow(2, s / 12);
        try {
          if (buf) playBuffer(buf);
          else if (own) layers(own);
          else SOUNDS[name]();
        } finally { pitch = 1; }
      },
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
        if (!box) box = MusicBox(ctx, master, noiseBuf);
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
        if (tense !== was && phaseNow === 'play') refreshTrack();
      },
      // v1.8 (H7) : recettes, sons en fichier et musique par phase du jeu ; sans argument valable, plus rien de propre.
      sound: setSound,
      /*
       * Musique en fichier de la phase p ('lobby', 'play', 'tense', 'podium'), null pour se taire ; le thème
       * synthétisé s'arrête. Une phase sans fichier déclaré se tait.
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
      hasFile: function (file) { return typeof file === 'string' && !!buffers[file]; }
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
    var surface = flatRender ? FlatAdapter(cfg.surface || NullSurface()) : cfg.surface || NullSurface();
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
    var audio = cfg.audio || null;
    var hooks = cfg.hooks || {};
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
    var players = given.map(function (p, i) {
      p = isObj(p) ? p : {};
      var ext = p.id === undefined || p.id === null ? i : p.id;
      extIds.push(ext);
      extIndex[String(ext)] = i;
      var name = cleanText(p.name).text.trim().slice(0, MAX_NAME);
      if (name.length === 0) name = crowd ? 'EQUIPE ' + (i + 1) : 'J' + (i + 1);
      var color = playerColor(look, p.color, i);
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
      return Object.freeze(out);
    });
    Object.freeze(players);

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
    var shakeForce = 0;
    var shakeLeft = 0;
    var particles = [];
    var popups = [];
    /*
     * v1.6 (PROTOCOL 16.1) : l'annonce en cours est un effet, comme les popups ; le titre de fin ne décide de rien
     * (le jeu ne le relit pas). Ni l'un ni l'autre n'entre dans snapshot() ou hash() : le miroir rejoue l'annonce
     * par les mêmes appels de update, et seul l'hôte rend un résultat.
     */
    var announceNow = null;
    var announceLast = -Infinity;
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
    var turnRandom = turnMode && def.turn.order === 'random';
    var turnDir = turnRandom && turnDraw() < 0.5 ? -1 : 1;
    var turnPid = turnFirst;                     // indice du joueur du tour ; -1 si personne ne peut jouer
    var turnLast = turnMode ? (turnFirst - turnDir + n) % n : -1; // la rotation repart du joueur qui suit celui-ci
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
    // Premier joueur qui peut jouer en partant de from, dans le sens du tour (ids croissants, décroissants si turnDir
    // vaut -1) ; -1 si personne. En sens croissant, le calcul rend exactement les indices d'avant.
    function nextPlayable(from) {
      for (var d = 0; d < n; d++) {
        var i = ((from + d * turnDir) % n + n) % n;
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
      if (turnNumber === 0 || turnPid < 0) beginTurn(nextPlayable(turnLast + turnDir));
    }
    // Fin d'un coup : le même joueur rejoue ('keep', s'il peut encore jouer) ou le suivant prend la main.
    function passTurn(action) {
      var again = action === 'keep' && canPlay(turnPid);
      beginTurn(again ? turnPid : nextPlayable(turnPid + turnDir));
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
        return i >= 0 && b !== null && inTurn(i) && cur[i][b] && !prev[i][b];
      },
      released: function (p, name) {
        var i = pidOf(p, 'a.released');
        var b = buttonOf(name, 'a.released');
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
    a.sfx = function (name, step) {
      if (SFX.indexOf(name) < 0 && ownSfx.indexOf(name) < 0) { fault('H1', 'son inconnu : ' + String(name).slice(0, 12)); return; }
      // v1.6 : step monte la note (série réussie) ; mal formé, le son part quand même à sa note de base (H6).
      var semis = 0;
      if (step !== undefined) {
        if (isInt(step) && step >= 0 && step <= SFX_STEP_MAX) semis = step;
        else fault('H6', 'a.sfx : step entier de 0 à 12 attendu, son joué à sa note de base');
      }
      while (sfxFrames.length > 0 && sfxFrames[0] <= frame - FPS) sfxFrames.shift();
      if (sfxFrames.length >= LIMITS.sfxPerSecond) { fault('H2', 'plus de 8 sons par seconde, son ignoré'); return; }
      sfxFrames.push(frame);
      stats.sfxCount++;
      if (audio) audio.play(name, semis);
    };
    a.shake = function (force, seconds) {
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
      var i = pidOf(p, 'a.rumble');
      if (i < 0 || !isNum(ms) || ms <= 0 || bots[i] || frame < rumbleNext[i]) return;
      var d = Math.min(Math.round(ms), LIMITS.rumbleMs);
      // Le relais coupe à 60 messages par seconde : pas de nouvelle vibration avant la fin de la précédente.
      rumbleNext[i] = frame + Math.ceil(d * FPS / 1000) + 6;
      if (typeof hooks.rumble === 'function') hooks.rumble(extIds[i], d);
    };
    a.tell = function (p, text) {
      var i = pidOf(p, 'a.tell');
      if (i < 0) return;
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.tell : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > LIMITS.tellChars) {
        fault('G2', 'a.tell : message de plus de 20 caractères, coupé');
        str = str.slice(0, LIMITS.tellChars).trim();
      }
      if (str.length === 0 || bots[i]) return;
      // Un jeu qui répète le même message à chaque pas ne doit pas inonder le téléphone.
      if (str === tellLast[i] && tellPending[i] === null && frame < tellNext[i] + TELL_REPEAT) return;
      tellPending[i] = str;
    };
    /*
     * v1.6 (PROTOCOL 16.1) : grand message des grands moments, dessiné par le noyau sur l'écran commun. Le dernier
     * remplace celui en cours ; trop rapproché du précédent, il s'affiche quand même et G8 le consigne : une annonce
     * à chaque instant n'annonce plus rien.
     */
    a.announce = function (text, color) {
      if (drawOpen) { fault('A8', 'a.announce appelé pendant draw, ignoré : le dessin ne fait que lire'); return; }
      var t = cleanText(text);
      if (t.bad > 0) fault('G1', 'a.announce : caractère hors de la liste autorisée');
      var str = t.text.trim();
      if (str.length > ANNOUNCE.CHARS) {
        fault('G1', 'a.announce : message de plus de 14 caractères, coupé');
        str = str.slice(0, ANNOUNCE.CHARS).trim();
      }
      if (str.length === 0) return;
      if (frame - announceLast < ANNOUNCE.GAP) fault('G8', 'a.announce : moins de 3 secondes après la précédente');
      announceLast = frame;
      // age -1 : stepEffects du même pas l'amène à 0, et la première image montre l'annonce à son début.
      announceNow = { text: str, css: colorOf(color === undefined ? 'white' : color, 'white'), age: -1 };
      stats.announces++;
    };
    // v1.6 : titre de fin de manche (podium, manette) ; le dernier appel pour un joueur compte, vide ou null le retire.
    a.award = function (p, text) {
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

    // Lecture seule : le temps appartient au noyau, le jeu ne peut pas le réécrire.
    Object.defineProperty(a, 'frame', { enumerable: true, get: function () { return frame; } });
    Object.defineProperty(a, 't', { enumerable: true, get: function () { return frame * DT; } });
    Object.defineProperty(a, 'timeLeft', {
      enumerable: true,
      get: function () { return Math.max(0, duration - frame * DT); }
    });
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
      if (!adventure) return clamp(frame / totalFrames, 0, 1);
      return clamp((frame - stageFrom) / (totalFrames / stageTotal), 0, 1);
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
      res.record = survival && recordScore() > best;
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
      if (survival && recordScore() > best) note = (note ? note + '  ' : '') + 'NOUVEAU RECORD';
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
    var roundRule = Object.freeze(matchMode ? { wins: def.rounds.wins, max: def.rounds.max } : { wins: 1, max: 1 });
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
    // Début d'une manche : le jeu la prépare, puis la carte « MANCHE n » le fige.
    function enterRound() {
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
      if (winner >= 0) roundWon[winner]++;
      roundWinner = winner;
      roundKind = winner >= 0 ? 'win' : 'draw';
      roundCard = ROUNDS.CARD;
      stats.roundEnds++;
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
      for (var i = 0; i < n; i++) { out[i] = false; outOrder[i] = 0; }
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
      turnLast = (first - turnDir + n) % n;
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
      var label = roundKind === 'start' ? 'MANCHE ' + roundN : win ? 'MANCHE POUR ' + players[roundWinner].name : 'MANCHE NULLE';
      var size = textWidth(label, 2) <= W - 8 ? 2 : 1;
      var y = Math.round((H + TOP) / 2) - 7;
      drawText(label, Math.round((W - textWidth(label, size)) / 2), y, win ? players[roundWinner].color : PALETTE.yellow, size);
      // Sous la carte de départ : la règle du match, pour que tout le monde sache ce qu'il faut gagner.
      if (roundKind !== 'start') return;
      var rule = roundRule.wins + (roundRule.wins > 1 ? ' MANCHES GAGNANTES' : ' MANCHE GAGNANTE');
      drawText(rule, Math.round((W - textWidth(rule, 1)) / 2), y + 22, PALETTE.white, 1);
    }
    // ===== Manches : suite du bloc plus bas (carte, bandeau, classement, instantané) =====

    /* ===== Mode et sauvegarde du joueur (v1.7, PROTOCOL 17.2, 17.5) : début du bloc =====
     * a.variant : id du mode joué, ou null pour un jeu sans modes. a.save rend la sauvegarde de départ, la même chez
     * l'hôte et sur le miroir (snapshot() la porte) ; a.setSave pose la nouvelle, qui reste hors de l'état et sort
     * par k.result().saves. NOTE 2026-11 : appeler a.setSave pour un invité ou un robot rend false sans écart W1 :
     * le jeu n'a pas à trier ses joueurs, et sa simulation (tout le monde invité) ne doit pas en être tachée.
     */
    a.variant = variantId;
    stats.saves = 0;
    a.save = function (p) {
      var i = pidOf(p, 'a.save');
      return i < 0 || startSaves[i] === null ? null : copyJson(startSaves[i]);
    };
    // v1.8 (SPEC 22) : mise suivie par p (0 s'il a passé, sans compte, ou sans bets) et partage de la cagnotte.
    a.stake = function (p) {
      var i = pidOf(p, 'a.stake');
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
    var musicTheme = cfg.mirror === true || typeof def.music !== 'string' ? 'aucune' : def.music;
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
    var filePlay = cfg.mirror !== true && isObj(def.sound) && isObj(def.sound.music) &&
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
      var left = totalFrames - frame;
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
      if (isNum(v)) musicWanted = clamp(v, 0, 1);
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
      placeCamera(glide(camX, aimAxis(camX, (box.x0 + box.x1) / 2, W / 2, CAMERA_DEAD_X)),
        glide(camY, aimAxis(camY, (box.y0 + box.y1) / 2, TOP + VIEW_H / 2, CAMERA_DEAD_Y)));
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
    var mapApi = {
      load: function (rows, opts) { return worldWritable('a.map.load') && loadMap(rows, opts); },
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
    function stepWorld() {
      if (!worldUsed) return;
      moveCamera();
      checkFraming();
      for (var i = 0; i < n; i++) tracked[i] = null;
    }
    // Instantané du monde (PROTOCOL 9.3 et 11.1) : les nombres passent par JSON sans perte, le miroir repart pile au même point.
    function worldFields() {
      var m = map === null ? null : { rows: map.rows.slice(), tile: map.tile, solid: map.solid, hazard: map.hazard, platform: map.platform };
      return {
        w: worldW, h: worldH, x: camX, y: camY, placed: camPlaced, vx: scrollVX, vy: scrollVY,
        tracked: JSON.parse(JSON.stringify(tracked)), map: m
      };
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
      var m = wf.map;
      if (isObj(m) && mapRowsOk(m.rows) && MAP_TILES.indexOf(m.tile) >= 0) {
        buildMap(m.rows, m.tile, charsOf(m.solid, ''), charsOf(m.hazard, ''), charsOf(m.platform, ''));
      } else {
        map = null;
      }
      refreshView();
    }
    // ===== Monde : fin du bloc (appels ailleurs : checkDef, meta, step, render, g.text, g.tag, drawEffects, g, instantané) =====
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
        tellPending[i] = null;
        tellLast[i] = txt;
        tellNext[i] = frame + TELL_GAP;
        if (typeof hooks.tell === 'function') hooks.tell(extIds[i], txt);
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
    };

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
          return i < 0 ? null : { name: players[i].name, css: out[i] ? PALETTE.gray : players[i].color, conn: conn[i] };
        }
      });
    }

    /*
     * Écran privé du téléphone (SPEC 13, PROTOCOL 9.2). ETAT V1.2 : rien ici ne décide de la suite de
     * la manche (phone ne fait que dessiner) ; phoneLast, phoneRound et phoneStats restent donc hors de
     * l'instantané du miroir, qui n'appelle jamais phone.
     */
    var phoneOn = typeof def.phone === 'function' && cfg.mirror !== true;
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
      // v1.7 : finir une manche et écrire une sauvegarde changent la partie ; a.save et a.roundWins, lectures, restent permises.
      'roundEnd', 'setSave'];

    // a vu depuis phone : lectures à jour par accesseurs, écritures remplacées par un refus compté.
    function phoneView() {
      var view = { PW: PHONE.W, PH: PHONE.H };
      Object.keys(a).forEach(function (key) {
        if (PHONE_REFUSED.indexOf(key) >= 0) view[key] = function () { phoneStats.refused++; };
        else Object.defineProperty(view, key, { enumerable: true, get: function () { return a[key]; } });
      });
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
      keep = 0;
      for (var j = 0; j < popups.length; j++) {
        var u = popups[j];
        u.life--;
        if (u.life <= 0) continue;
        u.y -= POPUP_RISE * DT;
        popups[keep++] = u;
      }
      popups.length = keep;
      if (shakeLeft > 0) shakeLeft--;
      if (announceNow !== null && ++announceNow.age >= ANNOUNCE.FRAMES) announceNow = null;
    }

    /*
     * v1.6 (PROTOCOL 16.1) : l'annonce en coordonnées d'écran, sur une bande sombre au milieu de l'image ; taille 2
     * pendant le surgissement, puis 3, et fondu sur les FADE derniers pas. Le classement de fin la remplace.
     */
    function drawAnnounce() {
      if (announceNow === null || ended) return;
      var age = Math.max(0, announceNow.age);
      var size = age < ANNOUNCE.POP ? 2 : ANNOUNCE.SIZE;
      var fade = age <= ANNOUNCE.FRAMES - ANNOUNCE.FADE ? 1 : (ANNOUNCE.FRAMES - age) / ANNOUNCE.FADE;
      if (fade <= 0) return;
      var w = textWidth(announceNow.text, size);
      surface.alpha(0.6 * fade);
      surface.rect(0, 76, W, 28, PALETTE.black);
      surface.alpha(fade);
      // Centré sur la bande (y de 76 à 104) : en taille 3, le haut du texte tombe en y = 80.
      drawText(announceNow.text, Math.round((W - w) / 2), Math.round(90 - CHAR_H * size / 2), announceNow.css, size);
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
        var x0 = clamp(Math.round(u.x - w / 2) - drawOffX, 0, Math.max(0, W - w)) + drawOffX;
        var y0 = clamp(Math.round(u.y) - drawOffY, TOP, H - CHAR_H) + drawOffY;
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
      // Bloc Habillage : l'allure du bandeau suit le style (en néon, panel et HUD_LINE d'origine), ou le theme (v1.8).
      surface.rect(0, 0, W, TOP, HUD_BG);
      surface.rect(0, TOP - 1, W, 1, HUD_RULE);
      var secs = Math.ceil(Math.max(0, duration - frame * DT));
      var label = Math.floor(secs / 60) + ':' + (secs % 60 < 10 ? '0' : '') + (secs % 60);
      // D7 côté SDK : 2 Hz, sous le plafond de 3 Hz de F14.
      var urgent = !ended && secs <= 10 && frame % 30 < 15;
      // Bloc Formats : en survie, le record partage le centre du bandeau avec le chrono.
      if (survival) drawBestChrono(label, urgent);
      else drawText(label, Math.round((W - textWidth(label, 1)) / 2), 3, urgent ? PALETTE.red : HUD_INK, 1);

      var half = Math.ceil(n / 2);
      var side = (W - HUD_CHRONO) / 2;
      var slot = side / half;
      for (var i = 0; i < n; i++) {
        var onLeft = i < half;
        var idx = onLeft ? i : i - half;
        if (n > HUD_INLINE_MAX) drawStackedChip(i, onLeft, idx, slot, side);
        else drawInlineChip(i, onLeft, idx, slot, side);
      }
      if (turnMode) drawTurnBar();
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
      if (style === 'hand') (surface.chip ? surface.chip(x0, 0, w, TOP - 1, css, false) : surface.rect(x0, 0, w, TOP - 1, css));
      var name = players[i].name.slice(0, Math.min(HUD_TINY_NAME, Math.floor((w + 1) / TINY_W))).trim();
      var score = scoreLabel(scores[i]);
      paintTiny(surface, name, x0 + Math.floor((w - tinyWidth(name)) / 2), 1, ink);
      // Bloc Manches : couronnes à droite du score, l'ensemble centré ; hors match, rien ne bouge.
      var crowns = matchMode ? Math.min(roundWon[i], Math.max(0, Math.floor((w - 2 - tinyWidth(score)) / CROWN_STEP))) : 0;
      var sx = x0 + Math.floor((w - tinyWidth(score) - crowns * CROWN_STEP) / 2);
      paintTiny(surface, score, sx, 7, ink);
      if (crowns > 0) drawCrowns(sx + tinyWidth(score) + 1, 8, x0 + w - 1, crowns, ink);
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
        if (w > 0) surface.rect(0, TOP - TURN_BAR_H, w, TURN_BAR_H, HUD_INK);
        return;
      }
      if (turnPid < 0) return;
      w = Math.round(W * turnLeft / turnFrames());
      if (w > 0) surface.rect(0, TOP - TURN_BAR_H, w, TURN_BAR_H, players[turnPid].color);
    }

    // Score décroissant ; à égalité le dernier éliminé devant, et un joueur jamais éliminé devant tous.
    // Bloc Manches : en match, les manches gagnées passent avant le score (PROTOCOL 17.3).
    function ranking() {
      var order = players.map(function (p) { return p.id; });
      order.sort(function (x, y) {
        if (matchMode && roundWon[x] !== roundWon[y]) return roundWon[y] - roundWon[x];
        if (scores[x] !== scores[y]) return scores[y] - scores[x];
        var ox = out[x] ? outOrder[x] : Infinity;
        var oy = out[y] ? outOrder[y] : Infinity;
        if (ox !== oy) return oy > ox ? 1 : -1;
        return x - y;
      });
      // v1.6 : award, titre de fin du joueur (chaîne) ou null, relu par l'hôte avant le podium (PROTOCOL 16.4).
      return order.map(function (i) {
        return { id: extIds[i], name: players[i].name, color: players[i].color, score: scores[i], out: out[i], award: awards[i] };
      });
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
      reason = why;
      formatFinish(why);
      // H5 : le son de fin de manche appartient au SDK ; une défaite commune (bloc Formats) a le sien.
      if (audio) audio.play(outcome === 'lose' ? 'lose' : 'win');
      // Bloc Habillage : la musique s'arrête avec la partie.
      if (audio) musicStop();
    }

    function step() {
      if (ended) return false;
      // Miroir (PROTOCOL 9.3) : un pas ne se joue que s'il est dans la file ; l'hôte l'enregistre au besoin.
      if (mirrorMode && !mirrorTakeStep()) return false;
      // Bloc Habillage : thème lancé au premier pas, intensité et accélération finale (effet, hors de l'état).
      musicTick();
      if (recOn) recordStep();
      // Bloc Saisie : les réponses reçues depuis le pas précédent deviennent lisibles, avec les entrées.
      applyAnswers();
      // Bloc Manches : pendant une carte de manche, les tours aussi sont figés.
      if (turnMode && !matchFrozen()) openTurnIfNeeded();
      latchInputs();
      // Bloc Formats : pendant la carte « NIVEAU n / total », le jeu est figé.
      if (!stageFrozen()) def.update(state, a);
      // Bloc Monde : la caméra suit ce que update vient d'annoncer ; figée avec le jeu.
      if (!stageFrozen()) stepWorld();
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
      else if (frame >= totalFrames) finish('time');
      // Après le contrôle de fin : une manche terminée n'ouvre plus de tour et n'appelle plus timeout.
      if (turnMode && !ended && !matchFrozen()) closeTurnIfDone();
      // Bloc Saisie : après le changement de tour, pour qu'une demande posée par turnStart parte dès ce pas ;
      // en fin de manche, tout champ encore ouvert se ferme.
      flushAsks();
      // Écran privé après le changement de tour : l'image montre déjà le joueur qui a la main.
      if (ended) clearPhones();
      else updatePhones();
      if (mirrorMode) mirrorEndStep();
      return !ended;
    }

    function render() {
      surface.begin();
      if (shakeLeft > 0) {
        // Décalage tiré du numéro de pas et non du hasard : deux rendus du même pas donnent la même image (A8).
        var h = Math.imul(frame + 1, 2654435761) >>> 0;
        var amp = shakeForce * 0.6;
        surface.offset(((h & 255) / 127.5 - 1) * amp, (((h >>> 8) & 255) / 127.5 - 1) * amp);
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
      drawAnnounce();
      drawHud();
      if (ended) drawRanking();
      surface.end();
      stats.primitives = prims;
      stats.glows = glowCount;
      stats.maxPrimitives = Math.max(stats.maxPrimitives, prims);
      stats.maxGlows = Math.max(stats.maxGlows, glowCount);
      if (typeof surface.hash === 'number') stats.imageHash = surface.hash;
    }

    var k = {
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
      result: function () {
        var res = formatResult({ reason: reason, ranking: ranking() });
        // Bloc Manches (PROTOCOL 17.3) : manches gagnées par pid de l'hôte, seulement en match.
        if (matchMode) {
          res.rounds = {};
          for (var i = 0; i < n; i++) res.rounds[extIds[i]] = roundWon[i];
        }
        // Bloc Sauvegarde (PROTOCOL 17.5) : nouvelles sauvegardes, seulement pour un jeu qui déclare save.
        return savesOut(res);
      },
      // v1.6 : titres de fin indexés par p.id (chaîne ou null), lus par le validateur (E15).
      awards: function () { return awards.slice(); },
      hud: function () {
        var h = { timeLeft: Math.max(0, duration - frame * DT), scores: scores.slice(), out: out.slice(), turn: turnInfo() };
        // Bloc Manches : en match seulement, numéro de la manche, règle { wins, max } et manches gagnées par p.id.
        if (matchMode) {
          h.round = roundN;
          h.rounds = { wins: roundRule.wins, max: roundRule.max };
          h.roundWins = roundWon.slice();
        }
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
      return core;
    }
    function hash() {
      return fnv1a(JSON.stringify(coreFields(state)));
    }
    function snapshot() {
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
      // Un instantané peut tomber au milieu d'une bande : son pas suivant s'écrit en entier.
      recForceAll = true;
      return snap;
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
      recForceAll = true;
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
      recForceAll = true;
    }
    function takeTape() {
      if (!recOn || frame === recFrom) return null;
      var tape = { v: MIRROR_VERSION, from: recFrom, n: frame - recFrom, ev: recEvents, hash: hash() };
      // Bloc Saisie : champ ans seulement quand la bande porte une réponse ; celle d'un jeu sans saisie garde sa forme.
      if (recAnswers.length > 0) tape.ans = recAnswers;
      recFrom = frame;
      recEvents = [];
      recAnswers = [];
      return tape;
    }

    function isTape(t) {
      return isObj(t) && t.v === MIRROR_VERSION && isInt(t.from) && isInt(t.n) && t.n > 0 &&
        Array.isArray(t.ev) && isInt(t.hash) && (t.ans === undefined || Array.isArray(t.ans));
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
      return true;
    }
    // Miroir, à la fin de chaque pas : une bande jouée jusqu'au bout doit retomber sur l'empreinte de l'hôte.
    function mirrorEndStep() {
      var tape = mirQueue[0];
      if (!tape || frame < tape.from + tape.n) return;
      mirQueue.shift();
      if (hash() !== tape.hash) mirDiverged = true;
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
    SOUND: Object.freeze({
      KEYS: SOUND.KEYS, NAME: SOUND.NAME.source, FILE: SOUND.FILE.source, NAMES: SOUND.NAMES, PHASES: SOUND.PHASES,
      LICENSES: SOUND.LICENSES, LAYERS: SOUND.LAYERS, WAVES: SOUND.WAVES, FREQ: SOUND.FREQ, SPAN: SOUND.SPAN,
      MIN_DUR: SOUND.MIN_DUR, CREDIT: SOUND.CREDIT, SOURCE: SOUND.SOURCE,
      SFX_BYTES: SOUND.SFX_BYTES, MUSIC_BYTES: SOUND.MUSIC_BYTES, GAME_BYTES: SOUND.GAME_BYTES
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
    cleanText: function (value) { return cleanText(value).text; }
  };

  // Les outils Node (validateur, serveur) peuvent aussi faire require() ; dans le navigateur et sous vm, module n'existe pas.
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianKernel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
