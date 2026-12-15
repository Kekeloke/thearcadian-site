/* Arcadian — scènes illustrées : boutons du catalogue (games.html, panneau « Trouve ton jeu ») et schémas du site.
   Rôle : dessiner pour chaque valeur d'un critère une petite scène qui l'explique d'un coup d'œil (silhouettes comptées,
     duel ou équipe, file d'attente ou couloirs parallèles, téléphone caché dans la main…), sans aucun texte ; sous la
     question 'how', les gestes d'une partie (scanner, jouer sur le grand écran, changer de jeu, créer le sien…).
   Contrat : globalThis.ArcadianFilterArt (window dans la page) :
     scene(question, id) rend un <svg> neuf (viewBox 0 0 96 64, aria-hidden), ou null si rien n'est prévu ;
     markup(question, id) rend la même scène en texte SVG (mêmes formes, mêmes styles, xmlns en plus), ou null, sans
       toucher au DOM : scripts/make-pages.js le lit dans un contexte vm, une page peut l'écrire telle quelle ;
     ids(question) liste les identifiants dessinés, [] pour une question inconnue.
     question : 'players', 'goal', 'genre', 'format', 'mode', 'phone', 'family' (ou 'pad'), avec les identifiants de
     web/js/taxonomy.js (players, goals, genres, formats, modes, phones, pads) ; 'how' : scan, pad, tv, switch, ready,
     secret, write, create, pick (la carte d'un jeu). 'players' prend aussi « min-max » (ou un seul nombre, 8 au plus) : exactement max
     silhouettes, les min premières en vif, pour dire l'effectif d'un jeu ; les tranches (2, 3-4, 5-8, foule) restent
     celles du catalogue, et elles se lisent de la même façon.
     palette(question, id) rend { a, b, c, d } : les couleurs de la scène, en variables de base.css.
     Couleurs : chaque <svg> porte sa palette (--art-a, --art-b, --art-c, --art-d) dans son style ; une page n'en
     recopie aucune, elle peut lire palette() pour accorder un cadre. currentColor (t) reste celui de la page.
     Trait de 2 partout, coordonnées sur une grille de 2.
   Invariants : scene() construit par createElementNS, jamais par innerHTML ; markup() n'écrit que les constantes de ce
     fichier, échappées ; les deux partent de la même liste de formes ; un appel rend toujours un nouvel élément (une
     même scène peut figurer deux fois dans la page). */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const INK = {
    a: 'var(--art-a, currentColor)', b: 'var(--art-b, currentColor)', c: 'var(--art-c, currentColor)', t: 'currentColor',
    /* Quatrième couleur, pour la seule manette à quatre boutons : la page peint souvent currentColor comme --art-a. */
    d: 'var(--art-d, var(--green, currentColor))',
  };
  /* NOTE 2026-11 : une valeur « en option » (le quatrième joueur de « 3-4 », les places en plus d'un effectif) est
     tracée à 35 % : présente mais secondaire, elle se lit encore sur le fond des cartes à 64 × 43. */
  const DIM = '0.35';

  /* Une couleur s'écrit a, b, c ou t (currentColor), suivie de ~ pour la version atténuée. */
  function paint(code, filled) {
    const ink = INK[code.charAt(0)] || INK.t;
    const style = { fill: filled ? ink : 'none', stroke: filled ? 'none' : ink };
    if (code.charAt(1) === '~') style.opacity = DIM;
    return style;
  }

  /* Petit langage des scènes, une forme par segment séparé par « ; » :
       R x y l h k   pavé plein          S x y l h k [r]  cadre (coins arrondis de r)
       D cx cy r k   disque plein        C cx cy r k      cercle
       E cx cy rx ry k  ellipse          P k d…           tracé    Q k d…  tracé pointillé    F k d…  forme pleine
     Chaque segment devient { tag, attrs, style } : la seule description que lisent scene() et markup(). */
  function shape(item) {
    const t = item.trim().split(/\s+/);
    const op = t[0];
    if (op === 'R' || op === 'S') {
      const attrs = { x: t[1], y: t[2], width: t[3], height: t[4] };
      if (t[6]) { attrs.rx = t[6]; attrs.ry = t[6]; }
      return { tag: 'rect', attrs: attrs, style: paint(t[5], op === 'R') };
    }
    if (op === 'D' || op === 'C') return { tag: 'circle', attrs: { cx: t[1], cy: t[2], r: t[3] }, style: paint(t[4], op === 'D') };
    if (op === 'E') return { tag: 'ellipse', attrs: { cx: t[1], cy: t[2], rx: t[3], ry: t[4] }, style: paint(t[5], false) };
    if (op === 'P' || op === 'Q' || op === 'F') {
      const style = paint(t[1], op === 'F');
      if (op === 'Q') style.strokeDasharray = '2 3';
      return { tag: 'path', attrs: { d: t.slice(2).join(' ') }, style: style };
    }
    return null;
  }

  function shapes(spec) {
    return spec.split(';').map(function (item) { return item.trim() ? shape(item) : null; }).filter(Boolean);
  }

  const SVG_ATTRS = { viewBox: '0 0 96 64', 'aria-hidden': 'true', focusable: 'false', class: 'filter-art' };
  const SVG_STYLE = { strokeWidth: '2', strokeLinecap: 'square', strokeLinejoin: 'miter' };

  function element(tag, attrs, style) {
    const n = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (key) { n.setAttribute(key, attrs[key]); });
    Object.keys(style).forEach(function (key) {
      if (key.indexOf('--') === 0) n.style.setProperty(key, style[key]);
      else n.style[key] = style[key];
    });
    return n;
  }

  /* Style de la racine : trait commun, puis la palette de la scène. */
  function rootStyle(pal) {
    return Object.assign({}, SVG_STYLE, { '--art-a': pal.a, '--art-b': pal.b, '--art-c': pal.c, '--art-d': pal.d });
  }

  function build(spec, pal) {
    const svg = element('svg', SVG_ATTRS, rootStyle(pal));
    shapes(spec).forEach(function (s) { svg.appendChild(element(s.tag, s.attrs, s.style)); });
    return svg;
  }

  /* Texte : les mêmes éléments que build(), propriétés de style en tirets (strokeWidth devient stroke-width). Tout
     vient des constantes de ce fichier ; l'échappement garde la chaîne sûre si une forme venait à contenir un guillemet. */
  function escape(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function tagOf(tag, attrs, style) {
    const css = Object.keys(style).map(function (key) {
      return key.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }) + ':' + style[key];
    }).join(';');
    return '<' + tag + Object.keys(attrs).map(function (key) { return ' ' + key + '="' + escape(attrs[key]) + '"'; }).join('') +
      (css ? ' style="' + escape(css) + '"' : '');
  }

  function serialize(spec, pal) {
    return tagOf('svg', Object.assign({ xmlns: NS }, SVG_ATTRS), rootStyle(pal)) + '>' +
      shapes(spec).map(function (s) { return tagOf(s.tag, s.attrs, s.style) + '/>'; }).join('') + '</svg>';
  }

  /* ——— Pièces communes ——— */
  function join() { return Array.prototype.slice.call(arguments).join(';'); }
  /* Silhouette en pavés, façon borne d'arcade : tête, buste et deux jambes ; u = taille d'un pavé (2 petit, 3 moyen,
     4 grand) : 4u × 6u. Sans les jambes, la relecture des planches lisait des blocs, pas des joueurs. */
  function fig(x, y, u, k) {
    const h = u / 2;
    return join('R ' + (x + u) + ' ' + y + ' ' + 2 * u + ' ' + 2 * u + ' ' + k,
      'R ' + x + ' ' + (y + 2 * u + h) + ' ' + 4 * u + ' ' + 2 * u + ' ' + k,
      'R ' + (x + h) + ' ' + (y + 4 * u + h) + ' ' + u + ' ' + (u + h) + ' ' + k,
      'R ' + (x + 2 * u + h) + ' ' + (y + 4 * u + h) + ' ' + u + ' ' + (u + h) + ' ' + k);
  }
  /* Petite voiture de course vue de profil : caisse, cabine, deux roues. */
  function car(x, y, k) {
    return join('R ' + x + ' ' + (y + 3) + ' 16 5 ' + k, 'R ' + (x + 4) + ' ' + y + ' 7 3 ' + k,
      'D ' + (x + 4) + ' ' + (y + 9) + ' 2 ' + k, 'D ' + (x + 12) + ' ' + (y + 9) + ' 2 ' + k);
  }
  /* Pointe de flèche en (x, y), tournée vers r, l, u ou d. */
  function head(x, y, dir, k) {
    const d = { r: [-4, -4, -4, 4], l: [4, -4, 4, 4], u: [-4, 4, 4, 4], d: [-4, -4, 4, -4] }[dir];
    return 'P ' + k + ' M' + (x + d[0]) + ' ' + (y + d[1]) + 'L' + x + ' ' + y + 'L' + (x + d[2]) + ' ' + (y + d[3]);
  }
  /* Téléphone couché (manette) : cadre arrondi et petite encoche à gauche. */
  function phoneLand(x, y, w, h, k) {
    return join('S ' + x + ' ' + y + ' ' + w + ' ' + h + ' ' + k + ' 6', 'R ' + (x + 4) + ' ' + (y + h / 2 - 4) + ' 2 8 ' + k);
  }
  /* Téléphone debout (écran) : cadre arrondi, écran intérieur atténué. */
  function phoneUp(x, y, w, h, k) {
    return join('S ' + x + ' ' + y + ' ' + w + ' ' + h + ' ' + k + ' 4', 'R ' + (x + w / 2 - 3) + ' ' + (y + 3) + ' 6 2 ' + k);
  }

  /* Foule : trois rangs serrés, deux équipes (gauche a, droite b), le rang du fond atténué. */
  function crowd() {
    const out = [];
    [[6, 6, 9, '~'], [12, 20, 8, ''], [6, 34, 9, '']].forEach(function (row) {
      for (let i = 0; i < row[2]; i++) {
        const x = row[0] + i * 10;
        out.push(fig(x, row[1], 2, (x < 46 ? 'a' : 'b') + row[3]));
      }
    });
    return out.join(';');
  }

  /* ——— Scènes, par question puis par identifiant ——— */
  const SCENES = {
    /* « On est combien ? » : les silhouettes se comptent ; une place en option est atténuée. */
    players: {
      '2': join(fig(26, 18, 4, 'a'), fig(54, 18, 4, 'b'), 'P t~ M14 48H82'),
      '3-4': join(fig(16, 22, 3, 'a'), fig(34, 22, 3, 'b'), fig(52, 22, 3, 'c'), fig(70, 22, 3, 't~'), 'P t~ M10 46H86'),
      '5-8': join(fig(22, 10, 2, 'a'), fig(36, 10, 2, 'b'), fig(50, 10, 2, 'c'), fig(64, 10, 2, 'a'),
        fig(28, 30, 2, 'b'), fig(42, 30, 2, 'c~'), fig(56, 30, 2, 'a~'), fig(70, 30, 2, 'b~'), 'P t~ M10 48H86'),
      foule: join(crowd(), 'P t~ M4 50H92'),
    },
    /* « Ensemble ou les uns contre les autres ? » : duel face à face, ou l'équipe unie face au jeu. */
    goal: {
      versus: join(fig(10, 20, 4, 'a'), fig(70, 20, 4, 'b'),
        'P a M30 32H38', head(38, 32, 'r', 'a'), 'P b M66 32H58', head(58, 32, 'l', 'b'),
        'D 48 32 3 c', 'P c M48 20V25M48 39V44M44 28L41 25M52 28L55 25M44 36L41 39M52 36L55 39', 'P t~ M6 50H90'),
      coop: join(fig(4, 23, 3, 'a'), fig(18, 23, 3, 'b'), fig(32, 23, 3, 'a'), 'P t~ M4 46H44',
        'P t M48 32H56', head(56, 32, 'r', 't'),
        'S 62 12 28 32 c 4', 'R 68 20 5 5 c', 'R 79 20 5 5 c', 'P c M68 36L71 32L74 36L77 32L80 36L83 32L86 36',
        'P c~ M62 50H90'),
    },
    /* « Quelle ambiance ? » : une scène par étiquette de genre. */
    genre: {
      course: join('P t~ M6 20H74M6 44H74', 'Q t~ M6 32H74',
        car(44, 21, 'a'), 'P a~ M26 25H38M32 29H40', car(28, 33, 'b'), 'P b~ M10 37H22M16 41H24',
        'P t M80 12V52', 'S 82 12 12 12 c', 'R 82 12 4 4 c', 'R 90 12 4 4 c', 'R 86 16 4 4 c', 'R 82 20 4 4 c',
        'R 90 20 4 4 c'),
      reflexe: join('F c M54 4L40 22H48L42 36L58 16H50L56 4Z',
        'P c~ M22 30L28 34M74 30L68 34M16 42H24M72 42H80',
        'E 48 52 22 6 b', 'S 32 40 32 10 a 5', 'R 36 42 24 4 a'),
      bluff: join('S 8 12 34 40 a 8', 'P a M14 24H22M28 24H36', 'R 18 26 4 4 a', 'R 32 26 4 4 a', 'P a M18 42H28L34 38',
        'S 54 22 18 26 b 2', 'P b~ M58 28L68 38M58 36L64 42M62 26L68 32', 'S 60 16 18 26 b~ 2',
        'P c M78 14V10H90V20H84V26', 'R 83 31 3 3 c'),
      strategie: join('S 6 14 48 36 b', 'P b~ M18 14V50M30 14V50M42 14V50M6 26H54M6 38H54',
        'R 9 41 6 6 a', 'Q c M12 38V32H36V22', head(36, 20, 'u', 'c'), 'P c M45 17L51 23M51 17L45 23',
        fig(70, 26, 3, 'a'), 'C 66 18 2 t', 'C 74 10 3 t'),
    },
  };

  /* Mémoire : six cartes retournées et une paire trouvée, même symbole. */
  function memory() {
    const out = [];
    [14, 32, 50, 68].forEach(function (x) {
      [8, 34].forEach(function (y) {
        const found = (x === 32 && y === 8) || (x === 68 && y === 34);
        out.push(found
          ? join('S ' + x + ' ' + y + ' 14 20 a 2', 'F c M' + (x + 7) + ' ' + (y + 4) + 'L' + (x + 12) + ' ' + (y + 10) +
            'L' + (x + 7) + ' ' + (y + 16) + 'L' + (x + 2) + ' ' + (y + 10) + 'Z')
          : join('S ' + x + ' ' + y + ' 14 20 b~ 2', 'R ' + (x + 5) + ' ' + (y + 8) + ' 4 4 b~'));
      });
    });
    return out.join(';');
  }

  Object.assign(SCENES.genre, {
    memoire: memory(),
    hasard: join('S 16 16 26 26 a 3', 'R 20 20 4 4 a', 'R 34 20 4 4 a', 'R 27 27 4 4 a', 'R 20 34 4 4 a', 'R 34 34 4 4 a',
      'S 54 26 26 26 b 3', 'R 58 30 4 4 b', 'R 65 37 4 4 b', 'R 72 44 4 4 b',
      'P c~ M8 12Q16 4 26 8M48 18Q58 10 68 18', 'P c M86 10V16M83 13H89'),
    /* Deux joueurs qui se tapent dans la main : on gagne ensemble. */
    cooperation: join(fig(22, 26, 3, 'a'), 'P a M34 35L44 21', fig(62, 26, 3, 'b'), 'P b M62 35L52 21',
      'D 48 17 3 c', 'P c M48 4V8M38 8L41 11M58 8L55 11M36 18H40M56 18H60', 'P t~ M10 48H86'),
    arene: join('E 48 34 42 26 b', 'Q b~ M26 34A22 13 0 1 0 70 34A22 13 0 1 0 26 34',
      fig(14, 28, 2, 'a'), fig(74, 28, 2, 'b'), fig(44, 12, 2, 'c'), fig(44, 42, 2, 't'), 'P c M44 30L52 38M52 30L44 38'),
    sport: join('P b M66 50V16H90V50', 'P b~ M66 26H90M66 36H90M74 16V50M82 16V50',
      'D 22 42 6 a', 'P a~ M6 38H12M8 44H12', 'Q c M30 34Q46 6 62 24', head(62, 24, 'd', 'c'), 'P t~ M6 50H92'),
    libre: join('S 12 26 30 26 b', 'P b M12 26L6 16', 'Q c~ M36 30L48 26',
      'F c M64 6L68 18L80 22L68 26L64 38L60 26L48 22L60 18Z', 'P a M84 40V46M81 43H87', 'P a M80 6V10M78 8H82'),
    /* v1.7 : un damier, deux pions, le coup prévu en pointillé, et le joueur à qui c'est le tour. NOTE 2026-11 : le
       damier la distingue de « Stratégie » (grille vide et plan de bataille), que la première planche rappelait trop. */
    plateau: join('S 12 8 48 48 b 2', 'R 24 8 12 12 b~', 'R 48 8 12 12 b~', 'R 12 20 12 12 b~', 'R 36 20 12 12 b~',
      'R 24 32 12 12 b~', 'R 48 32 12 12 b~', 'R 12 44 12 12 b~', 'R 36 44 12 12 b~',
      'D 18 47 2 a', 'F a M14 54L16 49H20L22 54Z', 'D 54 11 2 b', 'F b M50 18L52 13H56L58 18Z',
      'Q c M18 42V26H38', head(40, 26, 'r', 'c'), fig(70, 20, 3, 'a'), 'P t~ M66 44H90'),
  });

  /* « Comment se déroule une partie ? », format : manche courte et revanche, niveaux à gravir, jauge qui monte vers le
     record. NOTE 2026-11 : la survie mêlait jauge, flèche, chrono et étoile ; une seule idée se lit à 130 × 85. */
  SCENES.format = {
    round: join('P a M20 32H62', 'D 20 32 3 a', 'P c M66 32V12', 'F c M66 12H80L76 16L80 20H66Z',
      'P b M72 38V48H20V40', head(20, 38, 'u', 'b')),
    adventure: join('P b M6 52H30V40H54V28H78V16H90', 'R 14 46 4 4 c~', 'R 38 34 4 4 c~', fig(60, 16, 2, 'a'),
      'P c M84 16V4', 'F c M84 4H92L89 7L92 10H84Z', 'Q a~ M64 12L78 6'),
    survival: join('S 24 10 20 44 b 2', 'R 28 32 12 18 a', 'P a M34 30V20', head(34, 18, 'u', 'a'),
      'Q c M20 14H74', 'P c M78 54V8', 'F c M78 8H92L88 12L92 16H78Z', 'P t~ M14 54H92'),
    /* v1.7 : deux joueurs face à face, trois manches jouées (deux pour a, une pour b) et la couronne du match. */
    match: join(fig(8, 22, 3, 'a'), fig(30, 22, 3, 'b'), 'P t~ M4 46H48',
      'F c M60 24L62 10L67 16L72 8L77 16L82 10L84 24Z', 'D 60 36 4 a', 'D 72 36 4 b', 'D 84 36 4 a', 'P t~ M54 46H90'),
  };

  /* v1.7, « Modes » d'un jeu (2 à 4, SPEC §20) : une carte par mode, la première choisie (pleine, levée) et le pointeur
     de l'organisateur dessous, les autres en attente, atténuées. NOTE 2026-11 : la fiche d'un jeu à modes montrait ce
     fait sans dessin à côté de six faits illustrés. */
  function modeCards(n) {
    const w = n === 2 ? 24 : n === 3 ? 20 : 16;
    const gap = n === 2 ? 10 : n === 3 ? 8 : 6;
    const x0 = (96 - (n * w + (n - 1) * gap)) / 2;
    const out = [];
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (w + gap);
      out.push(i === 0 ? 'R ' + x + ' 6 ' + w + ' 30 a' : 'S ' + x + ' 10 ' + w + ' 30 ' + 'bct'.charAt((i - 1) % 3) + '~ 2');
    }
    const cx = x0 + w / 2;
    out.push('F a M' + cx + ' 42L' + (cx - 5) + ' 50H' + (cx + 5) + 'Z', 'P t~ M10 56H86');
    return out.join(';');
  }
  SCENES.variants = { 2: modeCards(2), 3: modeCards(3), 4: modeCards(4) };

  /* Rythme : trois couloirs, un par joueur. Temps réel, tous avancent ensemble ; mixte, chacun son tour puis tous
     ensemble ; tour par tour, la file d'attente où la main passe de l'un à l'autre. */
  const LANES = join('R 6 12 6 6 a', 'R 6 28 6 6 b', 'R 6 44 6 6 c');
  SCENES.mode = {
    realtime: join(LANES, 'R 18 13 60 4 a', 'R 18 29 60 4 b', 'R 18 45 60 4 c', head(84, 15, 'r', 'a'),
      head(84, 31, 'r', 'b'), head(84, 47, 'r', 'c'), 'Q t~ M90 6V58'),
    turns: join(fig(8, 30, 3, 'a'), fig(30, 30, 3, 'b~'), fig(52, 30, 3, 'c~'), fig(74, 30, 3, 't~'),
      'P c M16 24Q26 6 36 22', head(36, 24, 'd', 'c'), 'Q c~ M58 24Q68 10 78 22', 'P t~ M4 52H92'),
    /* NOTE 2026-11 : trois couleurs de joueurs, comme le temps réel (deux pistes jaunes trahissaient « qui est qui ») :
       à gauche un segment par piste, l'un après l'autre (les tours), après le pointillé trois flèches parallèles. */
    mixed: join(LANES, 'P t~ M16 15H62M16 31H62M16 47H62', 'R 16 13 14 4 a', 'R 32 29 14 4 b', 'R 48 45 14 4 c',
      'Q t~ M66 6V58', 'R 70 13 12 4 a', 'R 70 29 12 4 b', 'R 70 45 12 4 c', head(88, 15, 'r', 'a'),
      head(88, 31, 'r', 'b'), head(88, 47, 'r', 'c')),
  };

  /* « Que fait le téléphone ? » */
  /* NOTE 2026-11 : la croix pleine se confondait avec le joystick à la taille d'un bouton ; contour et quatre flèches. */
  const CROSS = join('P a M25 19H35V27H43V37H35V45H25V37H17V27H25Z', 'F a M30 22L33.5 26H26.5Z', 'F a M30 42L26.5 38H33.5Z',
    'F a M20 32L24 28.5V35.5Z', 'F a M40 32L36 35.5V28.5Z');
  const TYPING = join('S 30 4 36 56 t 4', 'R 45 7 6 2 t', 'S 36 12 24 14 a 2', 'P a~ M40 19H50', 'P c M54 16V22',
    'R 36 34 4 4 b', 'R 42 34 4 4 b', 'R 48 34 4 4 b', 'R 54 34 4 4 b', 'R 39 40 4 4 b', 'R 45 40 4 4 b',
    'R 51 40 4 4 b', 'R 40 48 16 4 b', 'P c M72 20H84', head(86, 20, 'r', 'c'));
  SCENES.phone = {
    /* NOTE 2026-11 : « Manette seule » montre le téléphone qui pilote le grand écran ; dessiné comme une manette seule,
       il se confondait avec la famille « Croix » de la question suivante. */
    pad: join(phoneLand(4, 24, 34, 20, 't'), 'D 20 34 3 a', 'D 29 34 3 a', 'P c M40 28H46', head(48, 28, 'r', 'c'),
      'S 50 8 42 30 b 2', fig(67, 13, 2, 'a'), 'P b~ M56 30H86', 'P b M64 44H78M71 38V44'),
    /* Le téléphone, la carte qu'il montre, et l'œil barré des autres. NOTE 2026-11 : la main qui le tenait se lisait
       comme une pince à cette taille ; retirée. */
    secret: join(phoneUp(18, 8, 28, 48, 't'), 'S 24 18 16 24 a 2', 'F a M32 23L37 30L32 37L27 30Z',
      'P c M56 32Q68 20 80 32Q68 44 56 32Z', 'D 68 32 3 c', 'P c M58 44L78 20'),
    text: TYPING,
  };
  /* NOTE 2026-11 : « on écrit » (saisie, PROTOCOL.md §13) n'a pas encore d'identifiant dans taxonomy.phones ; les noms
     plausibles mènent tous à la même scène, pour que le catalogue n'ait pas à attendre ce fichier. */
  ['write', 'ask', 'ecrit', 'saisie', 'clavier', 'keyboard', 'input'].forEach(function (id) { SCENES.phone[id] = TYPING; });

  /* « Quelle manette ? » : la manette elle-même, ses seules commandes requises. NOTE 2026-11 : les boutons en option,
     tracés ternes, faisaient du bruit sur des cartes de 60 × 40 ; le libellé dit qu'un bouton peut s'ajouter. Le cadre
     est tracé plein : filters.css le peint d'un gris clair, les commandes gardent la couleur vive de leur famille. */
  const FRAME = phoneLand(8, 12, 80, 40, 't');
  SCENES.family = {
    dpad: join(FRAME, CROSS),
    stick: join(FRAME, 'C 30 32 11 a', 'D 33 29 5 a'),
    lr: join(FRAME, 'F a M16 32L28 22V42Z', 'F a M80 32L68 22V42Z'),
    tap: join(FRAME, 'D 48 32 9 a', 'C 48 32 14 c', 'C 48 32 18 c~'),
    abcd: join(FRAME, 'D 48 21 5 a', 'D 60 32 5 b', 'D 48 43 5 c', 'D 36 32 5 d'),
    /* v1.6 : deux gros boutons, A à gauche et B à droite comme sur la manette, plus gros que ceux de abcd. */
    ab: join(FRAME, 'D 34 32 9 a', 'D 62 32 9 b'),
  };
  /* games.js nomme cette rangée « pad » (paramètre pad= de l'adresse). */
  SCENES.pad = SCENES.family;

  /* ——— Schémas du site : « Comment ça marche ? » ——— */
  /* Grand écran : cadre, pied centré. */
  function tv(x, y, w, h, k) {
    const m = x + w / 2;
    return join('S ' + x + ' ' + y + ' ' + w + ' ' + h + ' ' + k + ' 2',
      'P ' + k + ' M' + m + ' ' + (y + h) + 'V' + (y + h + 6) + 'M' + (m - 8) + ' ' + (y + h + 6) + 'H' + (m + 8));
  }
  /* QR code de 20 × 20 : trois repères d'angle et quelques modules, assez pour qu'on le reconnaisse. */
  function qr(x, y, k) {
    const out = [];
    [[0, 0], [14, 0], [0, 14]].forEach(function (f) {
      out.push('S ' + (x + f[0]) + ' ' + (y + f[1]) + ' 6 6 ' + k, 'R ' + (x + f[0] + 2) + ' ' + (y + f[1] + 2) + ' 2 2 ' + k);
    });
    [[8, 0, 2, 2], [10, 4, 2, 2], [8, 8, 4, 2], [14, 8, 2, 2], [18, 10, 2, 2], [10, 12, 2, 2], [14, 14, 2, 2],
      [18, 14, 2, 2], [10, 16, 2, 4], [14, 18, 4, 2]].forEach(function (p) {
      out.push('R ' + (x + p[0]) + ' ' + (y + p[1]) + ' ' + p[2] + ' ' + p[3] + ' ' + k);
    });
    return out.join(';');
  }
  SCENES.how = {
    /* Le téléphone vise le QR code affiché par la télé : viseur dans l'écran, faisceau jusqu'au code. */
    scan: join(tv(42, 4, 48, 40, 'b'), qr(56, 14, 't'), phoneUp(6, 12, 24, 40, 't'),
      'P a M10 28V24H14M22 24H26V28M26 36V40H22M14 40H10V36', 'R 15 29 6 6 a~', 'Q c M34 26L54 14M34 38L54 34'),
    /* Le téléphone debout se couche et devient une manette : croix et deux boutons. */
    pad: join(phoneUp(6, 12, 20, 40, 't~'), 'P c M32 32H40', head(42, 32, 'r', 'c'), phoneLand(48, 18, 44, 28, 't'),
      'F a M62 26H66V30H70V34H66V38H62V34H58V30H62Z', 'D 80 36 3 b', 'D 86 28 3 b'),
    /* Le jeu se joue sur le grand écran : deux joueurs sur le sol, un trésor entre eux. */
    tv: join(tv(8, 4, 80, 44, 'b'), 'P t~ M14 42H82', fig(22, 24, 3, 'a'), fig(62, 24, 3, 'c'), 'F t M48 10L52 14L48 18L44 14Z'),
    /* Le jeu d'avant s'efface, le suivant arrive ; la manette reste reliée, sans nouveau QR code. */
    switch: join(tv(30, 4, 60, 40, 't'), 'S 34 12 20 24 a~ 2', fig(40, 18, 2, 'a~'), 'S 66 12 20 24 b 2', car(68, 18, 'b'),
      'P c M56 24H62', head(64, 24, 'r', 'c'), phoneLand(4, 40, 22, 16, 't'), 'D 15 48 2 a', 'D 20 48 2 a', 'P c M26 48H34V44'),
    /* La carte d'un jeu au catalogue : son aperçu, puis trois lignes, chacune avec son signe (les joueurs, le rythme,
       la manette) suivi de sa ligne de texte. */
    pick: join('S 14 2 68 60 t 4', 'S 20 7 56 20 b 2', fig(34, 10, 2, 'a'), fig(54, 10, 2, 'c'), 'P b~ M22 23H74',
      fig(21, 31, 1, 'a'), fig(27, 31, 1, 'b'), fig(33, 31, 1, 'c'), 'P t~ M42 34H74',
      'P c M21 44H32', 'P c M29 41L32 44L29 47', 'P t~ M42 44H70',
      'S 21 50 14 8 t 2', 'R 24 53 2 2 a', 'R 30 53 2 2 b', 'P t~ M42 54H66'),
    /* « Je suis prêt » : un seul gros bouton coché sur le téléphone. */
    ready: join(phoneUp(30, 4, 36, 56, 't'), 'C 48 32 12 b', 'P b M42 32L46 36L54 28',
      'P c~ M20 32H24M72 32H76M20 22L24 25M76 22L72 25M20 42L24 39M76 42L72 39'),
    secret: SCENES.phone.secret,
    /* On tape sur le clavier du téléphone, la phrase s'affiche sur le grand écran : même ligne des deux côtés. */
    write: join(phoneUp(4, 6, 32, 52, 't'), 'S 8 14 24 12 a 2', 'P a~ M12 20H20', 'P c M24 17V23',
      'R 8 32 4 4 b', 'R 14 32 4 4 b', 'R 20 32 4 4 b', 'R 26 32 4 4 b', 'R 11 38 4 4 b', 'R 17 38 4 4 b', 'R 23 38 4 4 b',
      'R 12 46 16 4 b', 'P c M40 30H48', head(50, 30, 'r', 'c'), tv(56, 8, 36, 30, 't'), 'S 62 14 24 12 a 2',
      'P a M66 26V30L70 26', 'P a~ M66 20H82'),
    /* On décrit son jeu en quelques mots, il apparaît à l'écran. */
    create: join('S 4 12 36 26 a 4', 'P a M12 38V46L20 38', 'P a~ M10 20H34M10 26H34M10 32H26', 'P c M44 26H52',
      head(54, 26, 'r', 'c'), 'S 58 10 34 32 b 2', 'P b~ M62 36H88', fig(66, 24, 2, 'a'), 'D 82 22 3 c',
      'P c M54 2V10M50 6H58', 'P c M90 46V54M86 50H94'),
  };

  /* Effectif d'un jeu : exactement max silhouettes, les min premières en vif, les places en option atténuées. Jusqu'à
     quatre sur une rangée, au-delà deux rangées ; plus de huit, c'est la foule. */
  function count(id) {
    const m = /^([1-8])(?:-([1-8]))?$/.exec(String(id));
    if (!m) return null;
    const min = Number(m[1]);
    const max = m[2] ? Number(m[2]) : min;
    if (max < min) return null;
    const rows = max <= 4 ? [max] : [Math.ceil(max / 2), Math.floor(max / 2)];
    const u = max <= 4 ? 3 : 2;
    const out = [];
    let n = 0;
    rows.forEach(function (size, r) {
      const step = 4 * u + 6;
      const x0 = (96 - (size * step - 6)) / 2;
      const y = max <= 4 ? 22 : 10 + r * 20;
      for (let i = 0; i < size; i++, n++) out.push(fig(x0 + i * step, y, u, 'abc'.charAt(n % 3) + (n < min ? '' : '~')));
    });
    out.push('P t~ M10 ' + (max <= 4 ? 46 : 48) + 'H86');
    return out.join(';');
  }

  /* Couleurs de chaque scène, ici et nulle part ailleurs : un même dessin garde ses couleurs d'une page à l'autre.
     Sans entrée, cyan, rose, jaune et vert, les couleurs des premiers joueurs. Le sens d'une couleur : rose
     l'affrontement, vert l'entraide, jaune la vitesse, violet le secret. */
  const HUES = { cyan: 'var(--cyan)', pink: 'var(--pink)', yellow: 'var(--yellow)', green: 'var(--green)',
    orange: 'var(--orange)', purple: 'var(--purple)' };
  const BASE = ['cyan', 'pink', 'yellow', 'green'];
  const PALETTES = {
    'goal/versus': 'pink cyan', 'goal/coop': 'green cyan',
    'genre/course': 'yellow cyan pink', 'genre/reflexe': 'cyan yellow', 'genre/bluff': 'purple pink',
    'genre/strategie': 'cyan green', 'genre/memoire': 'purple cyan', 'genre/hasard': 'yellow pink',
    'genre/cooperation': 'green yellow', 'genre/arene': 'pink orange', 'genre/sport': 'green yellow cyan',
    'genre/libre': 'orange pink cyan', 'genre/plateau': 'cyan pink yellow', 'format/adventure': 'green yellow',
    'format/survival': 'orange pink', 'format/match': 'cyan pink yellow',
    'mode/turns': 'yellow cyan', 'phone/secret': 'purple pink', 'how/secret': 'purple pink',
    'family/dpad': 'yellow pink', 'family/stick': 'cyan pink', 'family/lr': 'orange yellow', 'family/tap': 'pink yellow pink',
  };
  Object.keys(SCENES.phone).forEach(function (id) { if (SCENES.phone[id] === TYPING) PALETTES['phone/' + id] = 'green yellow pink'; });

  function palette(question, id) {
    const key = (question === 'pad' ? 'family' : String(question)) + '/' + String(id);
    const own = Object.prototype.hasOwnProperty.call(PALETTES, key) ? PALETTES[key].split(' ') : [];
    return { a: HUES[own[0] || BASE[0]], b: HUES[own[1] || BASE[1]], c: HUES[own[2] || BASE[2]], d: HUES[own[3] || BASE[3]] };
  }

  function specOf(question, id) {
    const own = Object.prototype.hasOwnProperty;
    const table = own.call(SCENES, question) ? SCENES[question] : null;
    const key = String(id);
    if (table && own.call(table, key)) return table[key];
    return question === 'players' ? count(key) : null;
  }

  function scene(question, id) {
    const spec = specOf(question, id);
    return spec === null ? null : build(spec, palette(question, id));
  }

  function markup(question, id) {
    const spec = specOf(question, id);
    return spec === null ? null : serialize(spec, palette(question, id));
  }

  function ids(question) {
    return Object.prototype.hasOwnProperty.call(SCENES, question) ? Object.keys(SCENES[question]) : [];
  }

  root.ArcadianFilterArt = Object.freeze({ scene: scene, markup: markup, ids: ids, palette: palette });
})(typeof globalThis !== 'undefined' ? globalThis : this);
