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
     secret, write, create, pick (la carte d'un jeu), relay (le relais en ligne, faq.html). 'players' prend aussi
     « min-max » (ou un seul nombre, 8 au plus) : exactement max silhouettes, les min premières en vif, pour dire
     l'effectif d'un jeu ; les tranches (2, 3-4, 5-8, foule) restent celles du catalogue, et elles se lisent de la même
     façon.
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
    d: 'var(--art-d, var(--success, currentColor))',
    /* NOTE 2026-12-21 (2.13.2) : encres des scènes riches (notes/visuels/DIRECTION.md du chantier) : k l'ombre portée,
       w le blanc des yeux et des reflets, n la nuit d'un appareil et des pupilles. Une page peut les reprendre. */
    k: 'var(--art-k)', w: 'var(--art-w)', n: 'var(--art-n)',
  };
  /* Valeurs de ces encres et des tons, posées sur la racine d'une scène qui s'en sert, une seule fois par scène : une
     scène à huit personnages répéterait sinon le même mélange de couleurs à chaque forme. */
  const EXTRA = { k: 'rgb(4 3 20 / .5)', w: '#fff', n: 'var(--device, #0C0B22)' };
  /* NOTE 2026-11 : une valeur « en option » (le quatrième joueur de « 3-4 », les places en plus d'un effectif) est
     tracée à 35 % : présente mais secondaire, elle se lit encore sur le fond des cartes à 64 × 43. */
  const DIM = '0.35';
  /* Lumière d'ambiance (sol, faisceau, halo d'un écran) : à peine là, elle pose la scène sans rien dire. */
  const FAINT = '0.16';

  /* Une couleur s'écrit a, b, c, d, t (currentColor), k, w ou n, suivie au besoin de + (ton clair, la face éclairée),
     - (ton sombre, la face à l'ombre), ~ (atténuée) ou . (ambiance). NOTE 2026-12-21 : les tons se mêlent en CSS
     (color-mix) et non par dégradé, qui demanderait un identifiant : une même scène figure deux fois dans une page. */
  function paint(code, filled) {
    const hue = code.charAt(0);
    let ink = INK[hue] || INK.t;
    const mods = code.slice(1);
    const named = 'abcd'.indexOf(hue) >= 0;
    if (mods.indexOf('+') >= 0) ink = named ? 'var(--art-' + hue + 'l)' : 'color-mix(in srgb, ' + ink + ', #fff 45%)';
    if (mods.indexOf('-') >= 0) ink = named ? 'var(--art-' + hue + 's)' : 'color-mix(in srgb, ' + ink + ', #000 42%)';
    const style = { fill: filled ? ink : 'none', stroke: filled ? 'none' : ink };
    if (mods.indexOf('~') >= 0) style.opacity = DIM;
    else if (mods.indexOf('.') >= 0) style.opacity = FAINT;
    return style;
  }

  /* Petit langage des scènes, une forme par segment séparé par « ; » :
       R x y l h k   pavé plein          S x y l h k [r]  cadre (coins arrondis de r)
       D cx cy r k   disque plein        C cx cy r k      cercle
       E cx cy rx ry k  ellipse          P k d…           tracé    Q k d…  tracé pointillé    F k d…  forme pleine
     Chaque segment devient { tag, attrs, style } : la seule description que lisent scene() et markup().
     NOTE 2026-12-21 (2.13.2) : pour les scènes riches, O cx cy rx ry k  ellipse pleine ; W k l d…  tracé d'épaisseur l ;
       I fichier x y l [h]  image carrée de côté l d'un Skin (web/assets/skins), h : en l'air, sans l'ombre de ses pieds ;
       « @ transformation » à la fin d'un segment (rotate(…), translate(…)) ; « [ » ouvre un groupe (« [~ » atténué tout
       entier, sans que ses formes superposées ne se voient l'une à travers l'autre ; « [. » ambiance), « ] » le ferme.
       Une scène finit toujours par une forme, jamais par « ] » (scripts/test-shots.js lit la fin du SVG). */
  function shape(item) {
    const at = item.indexOf('@');
    const tf = at >= 0 ? item.slice(at + 1).trim() : '';
    const t = (at >= 0 ? item.slice(0, at) : item).trim().split(/\s+/);
    const op = t[0];
    const done = function (s) { if (tf) s.attrs.transform = tf; return s; };
    if (op.charAt(0) === '[') {
      const style = {};
      if (op.charAt(1) === '~') style.opacity = DIM;
      else if (op.charAt(1) === '.') style.opacity = FAINT;
      return done({ tag: 'g', attrs: {}, style: style, open: true });
    }
    if (op === ']') return { close: true };
    if (op === 'R' || op === 'S') {
      const attrs = { x: t[1], y: t[2], width: t[3], height: t[4] };
      if (t[6]) { attrs.rx = t[6]; attrs.ry = t[6]; }
      return done({ tag: 'rect', attrs: attrs, style: paint(t[5], op === 'R') });
    }
    if (op === 'I') return done({ tag: 'image', attrs: { href: '/assets/skins/' + t[1] + '.png', x: t[2], y: t[3], width: t[4], height: t[4] },
      style: t[5] ? { clipPath: 'inset(0 0 15% 0)' } : {} });
    if (op === 'D' || op === 'C') return done({ tag: 'circle', attrs: { cx: t[1], cy: t[2], r: t[3] }, style: paint(t[4], op === 'D') });
    if (op === 'E' || op === 'O') return done({ tag: 'ellipse', attrs: { cx: t[1], cy: t[2], rx: t[3], ry: t[4] }, style: paint(t[5], op === 'O') });
    if (op === 'W') {
      const style = paint(t[1], false);
      style.strokeWidth = t[2];
      return done({ tag: 'path', attrs: { d: t.slice(3).join(' ') }, style: style });
    }
    if (op === 'P' || op === 'Q' || op === 'F') {
      const style = paint(t[1], op === 'F');
      if (op === 'Q') style.strokeDasharray = '2 3';
      return done({ tag: 'path', attrs: { d: t.slice(2).join(' ') }, style: style });
    }
    return null;
  }

  function shapes(spec) {
    return spec.split(';').map(function (item) { return item.trim() ? shape(item) : null; }).filter(Boolean);
  }

  const SVG_ATTRS = { viewBox: '0 0 96 64', 'aria-hidden': 'true', focusable: 'false', class: 'filter-art' };
  /* NOTE 2026-12-21 (2.13.2) : bouts et jointures ronds, comme les personnages du site ; les coins carrés lisaient du
     pixel art (même raison que la silhouette de fig(), S1 de la 2.13.1). */
  const SVG_STYLE = { strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round' };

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
  function rootStyle(pal, list) {
    const st = Object.assign({}, SVG_STYLE, { '--art-a': pal.a, '--art-b': pal.b, '--art-c': pal.c, '--art-d': pal.d });
    const used = list.map(function (s) { return s.style ? (s.style.fill || '') + ' ' + (s.style.stroke || '') : ''; }).join(' ');
    'abcd'.split('').forEach(function (h) {
      if (used.indexOf('--art-' + h + 's)') >= 0) st['--art-' + h + 's'] = 'color-mix(in srgb, var(--art-' + h + '), #000 42%)';
      if (used.indexOf('--art-' + h + 'l)') >= 0) st['--art-' + h + 'l'] = 'color-mix(in srgb, var(--art-' + h + '), #fff 45%)';
    });
    Object.keys(EXTRA).forEach(function (h) { if (used.indexOf('--art-' + h + ')') >= 0) st['--art-' + h] = EXTRA[h]; });
    return st;
  }

  function build(spec, pal) {
    const list = shapes(spec);
    const svg = element('svg', SVG_ATTRS, rootStyle(pal, list));
    const stack = [svg];
    list.forEach(function (s) {
      if (s.close) { if (stack.length > 1) stack.pop(); return; }
      const node = element(s.tag, s.attrs, s.style);
      stack[stack.length - 1].appendChild(node);
      if (s.open) stack.push(node);
    });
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
    const list = shapes(spec);
    return tagOf('svg', Object.assign({ xmlns: NS }, SVG_ATTRS), rootStyle(pal, list)) + '>' +
      list.map(function (s) {
        if (s.close) return '</g>';
        return tagOf(s.tag, s.attrs, s.style) + (s.open ? '>' : '/>');
      }).join('') + '</svg>';
  }

  /* ——— Pièces communes ——— */
  function join() { return Array.prototype.slice.call(arguments).join(';'); }
  /* Silhouette d'un joueur : tête ronde et buste arrondi, dans la même boîte de 4u × 6u qu'avant ; u = 2 petit,
     3 moyen, 4 grand. NOTE 2026-12 (2.13.1, S1, AV-22) : la silhouette en pavés (tête, buste et jambes carrés) lisait
     du pixel art sur le site ; c'est le dessin des places des groupes (groupes.js, seat) qui la remplace. */
  function fig(x, y, u, k) {
    const h = u / 2;
    return join('D ' + (x + 2 * u) + ' ' + (y + u) + ' ' + u + ' ' + k,
      'R ' + x + ' ' + (y + 2 * u + h) + ' ' + 4 * u + ' ' + (3 * u + h) + ' ' + k + ' ' + (u + h));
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

  /* Foule : au-delà de huit, quatre personnages qui acclament devant deux rangs de silhouettes, deux équipes (a à
     gauche, b à droite). NOTE 2026-12-21 (2.13.2, lot L2) : les rangs du fond sont une seule forme par rang et par
     équipe (tête et épaules), atténuée d'un bloc : vingt personnages complets pèseraient plus de 20 Ko dans la page. */
  function crowd() {
    const rank = function (y, r, xs, k) {
      return 'F ' + k + ' ' + xs.map(function (x) {
        const w = r * 1.9;
        const top = y - r * 2.4;
        return 'M' + q(x - w) + ' ' + q(y) + 'Q' + q(x - w) + ' ' + q(top) + ' ' + q(x) + ' ' + q(top) + 'Q' + q(x + w) + ' ' +
          q(top) + ' ' + q(x + w) + ' ' + q(y) + 'ZM' + q(x - r) + ' ' + q(y - r * 3.5) + 'a' + r + ' ' + r + ' 0 1 0 ' +
          2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0';
      }).join('');
    };
    const out = ['O 48 58 46 6 t.', '[~', rank(31, 2.1, [9, 19, 29, 39], 'a'), rank(31, 2.1, [57, 67, 77, 87], 'b'),
      rank(42, 2.5, [6, 17, 28, 39], 'a-'), rank(42, 2.5, [57, 68, 79, 90], 'b-'), ']'];
    /* NOTE 2026-12-21 (revue L2) : quatre au premier rang, deux par équipe, un vide au milieu ; le cinquième, jaune, au
       centre, se lisait comme une troisième équipe, alors que la foule de la FAQ se joue en deux équipes. Le rang du
       fond est resserré d'une unité : sa première silhouette sortait du cadre. */
    [14, 32, 64, 82].forEach(function (x, i) { out.push(buddy(x, 58, 1.2, i, i % 3 ? {} : { pose: 'joie', up: 1.6 })); });
    out.push(star(6, 10, 2.4, 0.8, 4, 'c+'), star(90, 8, 2, 0.7, 4, 'c+'), star(48, 8, 1.6, 0.6, 4, 't~'));
    return out.join(';');
  }

  /* ——— Scènes riches (2.13.2) ———
     NOTE 2026-12-21 (2.13.2) : demande du propriétaire du 2026-12-21, « refaire les visuels trop simplistes » (cinq
     vignettes de la fiche de Boom Royal). Langage écrit dans notes/visuels/DIRECTION.md du chantier : une petite scène
     posée sur un sol, des volumes en trois tons (+ la face éclairée en haut à gauche, - la face à l'ombre), une ombre
     portée, des personnages qui ont une allure. NOTE 2026-12-24 (D-423) : ces personnages sont les Skins, les mêmes
     dans tous les jeux (« aucun n'est un perso d'un jeu », NOTE S47, est DEPRECATED 2026-12). */
  function q(v) { return String(Math.round(v * 10) / 10); }
  function pt(p) { return q(p[0]) + ' ' + q(p[1]); }
  /* Polygone plein, d'après une liste de points [x, y]. */
  function poly(points, k) { return 'F ' + k + ' M' + points.map(pt).join('L') + 'Z'; }
  /* Étoile à n branches (éclat d'un choc, étincelle, pièce) : rayons R et r, tournée de rot degrés. */
  function star(cx, cy, R, r, n, k, rot) {
    const out = [];
    for (let i = 0; i < 2 * n; i++) {
      const a = ((rot || 0) / 180 - 0.5) * Math.PI + i * Math.PI / n;
      out.push([cx + (i % 2 ? r : R) * Math.cos(a), cy + (i % 2 ? r : R) * Math.sin(a)]);
    }
    return poly(out, k);
  }
  /* Pointe de flèche pleine en (x, y), tournée vers ang degrés (0 : vers la droite, 90 : vers le bas). */
  function tip(x, y, ang, size, k) {
    const a = ang * Math.PI / 180;
    const back = function (d) { return [x - size * Math.cos(a + d), y - size * Math.sin(a + d)]; };
    return poly([[x, y], back(0.5), back(-0.5)], k);
  }
  /* Ombre portée d'une chose posée au sol en (cx, y). */
  function shade(cx, y, rx) { return 'O ' + q(cx) + ' ' + q(y) + ' ' + q(rx) + ' ' + q(rx / 3.6) + ' k'; }
  /* Volume en trois tons : la forme au ton sombre, la même un peu plus petite tirée vers la lumière au ton franc, un
     reflet au ton clair ; le ton sombre ne reste visible qu'en bas à droite, comme une ombre propre. */
  function blob(cx, cy, rx, ry, k) {
    return join('O ' + q(cx) + ' ' + q(cy) + ' ' + q(rx) + ' ' + q(ry) + ' ' + k + '-',
      'O ' + q(cx - rx * 0.1) + ' ' + q(cy - ry * 0.1) + ' ' + q(rx * 0.88) + ' ' + q(ry * 0.88) + ' ' + k,
      'O ' + q(cx - rx * 0.4) + ' ' + q(cy - ry * 0.5) + ' ' + q(rx * 0.26) + ' ' + q(ry * 0.17) + ' ' + k + '+');
  }
  /* Personnage d'une scène : un Skin de la bibliothèque, par son image engendrée (scripts/make-skins.js), dans sa couleur
     de référence. NOTE 2026-12-24 (2.14.0, D-423) : le bonhomme rond dessiné ici (tête à oreilles, à antenne ou à pousse)
     n'existait nulle part ailleurs ; tout personnage montré est un Skin. SKINS est la copie de SCENE.joueurs et des ref de
     sdk/kernel/skins.js, qu'une page du site ne charge pas toujours ; scripts/test-skins-ecran.js compare les deux.
     Rôles : a « toi », puis b, c et d dans l'ordre d'arrivée ; les suivants par leur rang (nombre).
     Pieds en (x, y), taille s (1 : 13 de haut) ; o.pose 'joie' ou 'triste', o.up sauté de tant, o.lean penché. */
  const SKINS = ['bobine-0', 'cepe-1', 'piaf-2', 'crapouille-9', 'fusee-6', 'gambette-5', 'tournicot-8', 'pincor-4'];
  function buddy(x, y, s, k, o) {
    o = o || {};
    const up = o.up || 0;
    const file = SKINS[typeof k === 'number' ? k : 'abcd'.indexOf(k)];
    /* Case du dessin dans son image, et hauteur des pieds : une pose y est un peu réduite, ses bras montent. */
    const side = 13.5 * s * (o.pose ? 1.43 : 1.25);
    const top = y - up - side * (o.pose ? 0.846 : 0.896);
    return join(up ? shade(x, y + 0.3 * s, 4.2 * s) : '', 'I ' + file + (o.pose ? '-' + o.pose : '') + ' ' + q(x - side / 2) + ' ' + q(top) + ' ' +
      q(side) + (up ? ' h' : '') + (o.lean ? ' @ rotate(' + q(o.lean * 5) + ' ' + q(x) + ' ' + q(y - up) + ')' : ''));
  }

  /* ——— Scènes, par question puis par identifiant ——— */
  const SCENES = {
    /* « On est combien ? » : les silhouettes se comptent ; une place en option est atténuée. NOTE 2026-12-21 (2.13.2,
       lot L2) : les trois tranches du catalogue se dessinent par count(), comme l'effectif d'un jeu (2 : deux ; 3-4 :
       quatre dont trois en vif ; 5-8 : huit dont cinq en vif), pour qu'une tranche et un effectif se lisent pareil. */
    players: {
      '2': count('2'), '3-4': count('3-4'), '5-8': count('5-8'),
      foule: crowd(),
    },
    /* « Ensemble ou les uns contre les autres ? » : duel face à face, ou l'équipe unie face au jeu. */
    goal: {
      /* NOTE 2026-12-21 (2.13.2) : deux personnages lancés l'un contre l'autre, sourcils froncés, et l'éclat du choc
         entre eux ; traits de vitesse derrière chacun, sol et ombres. */
      versus: join('O 48 56 46 6 t.', 'W a~ 1.6 M5 32H14M4 40H13M6 48H15', 'W b~ 1.6 M82 32H91M83 40H92M81 48H90',
        buddy(31, 55, 1.75, 'b', { lean: 2.4 }),
        buddy(65, 55, 1.75, 'a', { lean: -2.4 }),
        star(48, 40, 12.5, 5.4, 8, 'c', 11), star(48, 40, 7, 3.2, 8, 'c+', 11), 'D 48 40 2.4 w',
        'W c 1.6 M48 20V24M38 23L40 26M58 23L56 26', star(26, 10, 2.4, 0.8, 4, 'c+'), star(71, 8, 1.8, 0.6, 4, 'c+')),
      /* NOTE 2026-12-21 (2.13.2) : l'équipe main dans la main, bras levés, une étincelle où les mains se touchent ; en
         face, le jeu lui-même, un écran à la mine renfrognée, éteint (le sujet reste l'équipe). */
      coop: join('O 46 57 44 6 t.', shade(79, 56.4, 9), 'R 77 37 4 16 n', 'O 79 53 7 2.2 n', 'R 65 13 28 25 n 3',
        'S 65 13 28 25 t~ 3', 'W c- 1.8 M70 20L76 23M88 20L82 23', 'D 74 25.6 2.1 c-', 'D 84 25.6 2.1 c-',
        'W c- 1.5 M71 32.6L74 30L77 32.6L80 30L83 32.6L86 30L88 32.6',
        buddy(14, 55, 1.4, 'a', { pose: 'joie' }),
        buddy(33, 55, 1.4, 'b', { pose: 'joie' }),
        buddy(52, 55, 1.4, 'c', { pose: 'joie' }),
        star(23.5, 36.4, 3.6, 1.4, 5, 'c'), star(42.5, 36.4, 3.6, 1.4, 5, 'c'), 'D 23.5 36.4 0.9 w', 'D 42.5 36.4 0.9 w'),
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
  /* NOTE 2026-12-21 (2.13.2) : la manche est un duel pris dans une grande boucle (la revanche aussitôt) sous un chrono
     presque vide ; l'aventure, un personnage qui saute de marche en marche vers le drapeau du sommet, les marches
     franchies gardant leur étoile ; le match, le vainqueur couronné sous les jetons des manches jouées. */
  SCENES.format = {
    round: join('O 48 51 24 3.4 t.', 'W c- 4.4 M67.3 19.1A30 22 0 1 1 28.7 19.1',
      'W c 2.6 M67.3 19.1A30 22 0 1 1 28.7 19.1 @ translate(-0.4 -0.4)', 'W c+ 1 M18.4 34A30 22 0 0 1 28.7 19.1 @ translate(-0.9 -0.7)',
      tip(33.4, 16.3, -31.5, 7, 'c-'), tip(33, 15.9, -31.5, 6, 'c'),
      'D 48 13 6.4 n', 'C 48 13 6.4 t~', 'R 46.4 4.6 3.2 2.2 t~ 1', 'F b M48 13V8.2A4.8 4.8 0 0 1 52.8 13Z', 'W w 1.1 M48 13L45.6 10.4',
      buddy(37, 50, 1.2, 'a', { pose: 'joie' }),
      buddy(59, 50, 1.2, 'b')),
    adventure: join('O 48 60 44 3 t.', shade(17, 58.6, 9), shade(39, 58.6, 8),
      'R 5 52 24 6 t- 2', 'R 5 51.6 24 2.4 t 1.2', 'R 28 42 22 6 t- 2', 'R 28 41.6 22 2.4 t 1.2',
      'R 51 32 20 6 t- 2', 'R 51 31.6 20 2.4 t 1.2', 'R 72 22 21 6 t- 2', 'R 72 21.6 21 2.4 t+ 1.2',
      star(17, 47, 3, 1.3, 5, 'c~'), star(39, 37, 3, 1.3, 5, 'c~'), 'W t 1.4 M86 22V6', 'O 86 22 2.6 0.9 n',
      poly([[86.6, 6], [93, 9.6], [86.6, 13.2]], 'c-'), poly([[86.6, 6], [92, 9], [86.6, 11.8]], 'c'), 'D 88.2 8.4 0.9 c+',
      shade(61, 58.6, 8), shade(82.5, 58.6, 8), star(81, 5.4, 2, 0.7, 4, 'c+'), buddy(60, 31.6, 1.3, 'a', { pose: 'joie', up: 4 }),
      'Q a M68.6 13Q74 4 79.4 13', tip(80.2, 15.6, 66, 4.4, 'a')),
    survival: join('S 24 10 20 44 b 2', 'R 28 32 12 18 a', 'P a M34 30V20', head(34, 18, 'u', 'a'),
      'Q c M20 14H74', 'P c M78 54V8', 'F c M78 8H92L88 12L92 16H78Z', 'P t~ M14 54H92'),
    /* v1.7 : deux joueurs face à face, trois manches jouées (deux pour a, une pour b) et la couronne du match. */
    match: join('O 48 57 44 6 t.', 'O 31 57 14 3.6 c~', 'Q t~ M36 13H62',
      blob(36, 13, 5.2, 5.2, 'a'), blob(49, 13, 5.2, 5.2, 'b'), blob(62, 13, 5.2, 5.2, 'a'),
      '[~', buddy(70, 56, 1.15, 'b', { pose: 'triste' }), ']',
      buddy(31, 56, 1.5, 'a', { pose: 'joie' }),
      poly([[25, 38.4], [23.4, 30], [27.8, 33.6], [31, 28], [34.2, 33.6], [38.6, 30], [37, 38.4]], 'c'),
      'R 25 35.8 12 2.6 c- 1', 'D 23.4 30 1.2 c+', 'D 31 28 1.2 c+', 'D 38.6 30 1.2 c+'),
  };

  /* v1.7, « Modes » d'un jeu (2 à 4, SPEC §20) : une carte par mode, la première choisie (pleine, levée) et le pointeur
     de l'organisateur dessous, les autres en attente, atténuées. NOTE 2026-11 : la fiche d'un jeu à modes montrait ce
     fait sans dessin à côté de six faits illustrés. */
  /* NOTE 2026-12-21 (2.13.2) : les cartes se tiennent en éventail comme une main ; chacune a son écran et son signe
     (étoile, drapeau, cœur, éclair : aucun mode réel, ces scènes servent tous les jeux à modes) ; la choisie se lève,
     éclairée, et le pointeur la touche. */
  function emblem(i, cx, cy, u, k) {
    if (i === 0) return star(cx, cy, u * 1.6, u * 0.7, 5, k);
    if (i === 1) return join('W ' + k + ' ' + q(u * 0.5) + ' M' + pt([cx - u, cy + u * 1.5]) + 'V' + q(cy - u * 1.5),
      poly([[cx - u, cy - u * 1.5], [cx + u * 1.5, cy - u * 0.8], [cx - u, cy]], k));
    if (i === 2) return 'F ' + k + ' M' + pt([cx, cy + u * 1.3]) + 'C' + pt([cx - u * 2.6, cy - u * 0.2]) + ' ' +
      pt([cx - u, cy - u * 2]) + ' ' + pt([cx, cy - u * 0.6]) + 'C' + pt([cx + u, cy - u * 2]) + ' ' +
      pt([cx + u * 2.6, cy - u * 0.2]) + ' ' + pt([cx, cy + u * 1.3]) + 'Z';
    return poly([[cx + u * 0.4, cy - u * 1.7], [cx - u * 1.2, cy + u * 0.2], [cx - u * 0.1, cy + u * 0.2],
      [cx - u * 0.4, cy + u * 1.7], [cx + u * 1.2, cy - u * 0.3], [cx + u * 0.1, cy - u * 0.3]], k);
  }
  function modeCards(n) {
    const w = n === 2 ? 22 : n === 3 ? 19 : 17;
    const h = Math.round(w * 1.42);
    const gap = n === 2 ? 12 : n === 3 ? 8 : 5;
    const x0 = (96 - (n * w + (n - 1) * gap)) / 2;
    const out = ['O 48 54 46 6 t.'];
    let chosen = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (w + gap);
      const mid = i - (n - 1) / 2;
      const y = 22 + Math.abs(mid) * 2 - (i === 0 ? 7 : 0);
      const k = 'abcd'.charAt(i);
      const card = join(i === 0 ? '[ @ rotate(' + q(mid * 5) + ' ' + q(x + w / 2) + ' ' + q(y + h / 2) + ')'
        : '[~ @ rotate(' + q(mid * 5) + ' ' + q(x + w / 2) + ' ' + q(y + h / 2) + ')',
        i === 0 ? 'R ' + q(x - 3) + ' ' + q(y - 3) + ' ' + q(w + 6) + ' ' + q(h + 6) + ' ' + k + '. 6' : '',
        'R ' + q(x) + ' ' + q(y) + ' ' + w + ' ' + h + ' ' + k + '- 3', 'R ' + q(x + 1) + ' ' + q(y + 0.8) + ' ' + (w - 2.4) + ' ' + (h - 2.6) + ' ' + k + ' 2.4',
        'R ' + q(x + 3) + ' ' + q(y + 3) + ' ' + (w - 6) + ' ' + q(h * 0.5) + ' n 1.6', emblem(i, x + w / 2, y + 3 + h * 0.25, w * 0.15, k + '+'),
        'R ' + q(x + 4) + ' ' + q(y + h - 8) + ' ' + (w - 8) + ' 2.2 ' + k + '+ 1.1', 'R ' + q(x + 4) + ' ' + q(y + h - 4.6) + ' ' + (w - 12) + ' 1.6 ' + k + '- 0.8', ']');
      out.push(shade(x + w / 2, 51, w * (i === 0 ? 0.38 : 0.5)));
      if (i === 0) chosen = card; else out.push(card);
    }
    const px = x0 + w * 0.62;
    const py = 22 + Math.abs((n - 1) / 2) * 2 - 7 + h - 3;
    const arrow = [[0, 0], [0, 12], [3.2, 9.2], [5.6, 14], [7.8, 13], [5.4, 8.4], [9.4, 8.2]].map(function (p) { return [px + p[0], py + p[1]]; });
    out.push(chosen, 'W n 2.4 M' + arrow.map(pt).join('L') + 'Z', poly(arrow, 'w'));
    return out.join(';');
  }
  SCENES.variants = { 2: modeCards(2), 3: modeCards(3), 4: modeCards(4) };

  /* Rythme : temps réel, tous avancent ensemble ; mixte, chacun son tour puis tous ensemble ; tour par tour, la main
     passe de l'un à l'autre. */
  /* NOTE 2026-12-21 (2.13.2) : les trois couloirs d'avant (un pavé par joueur) sont devenus des personnages. Temps réel, les trois courent de front vers
     la même ligne, chacun sur son rang ; mixte, l'un joue sous le projecteur pendant que l'autre attend, puis tous
     sautent ensemble ; tour par tour, voir plus bas. */
  SCENES.mode = {
    /* NOTE 2026-12-21 (revue L1) : la ligne d'arrivée était un pointillé droit, à 30 unités du coureur de devant et à
       25 de celui du fond : on lisait trois coureurs l'un derrière l'autre, et elle disparaissait à 76 px. Elle est
       devenue un damier couché au sol, incliné comme les rangs, à même distance des trois : ils arrivent de front. */
    realtime: join('O 55 59.6 30 3.2 t.', 'O 55 42.6 24 2.4 t.', 'O 57 27.4 19 1.8 t.',
      '[ @ rotate(21 79.5 36)', 'R 77.5 9 4 54 n 1', 'F t ' + Array.from({ length: 27 }, function (_, i) {
        return 'M' + (77.5 + i % 2 * 2) + ' ' + (9 + 2 * i) + 'h2v2h-2Z'; }).join(''), ']',
      'W c~ 1.4 M43 15.6H55M39 19.6H53', buddy(66, 23.4, 0.78, 'c', { lean: 1.2 }),
      'W b~ 1.5 M31 32.6H44M27 37.4H42', buddy(56, 41, 0.95, 'b', { lean: 1.4 }),
      'W a~ 1.6 M17 48H31M13 54H29', buddy(44, 59.4, 1.15, 'a', { lean: 1.6 })),
    /* NOTE 2026-12-21 (2.13.2) : celui dont c'est le tour sous le projecteur, son chrono au-dessus de la tête (le SDK
       tient un chrono par tour, SPEC §12) ; le suivant le regarde, la flèche lui passe la main ; les autres attendent
       les yeux clos, atténués. */
    turns: join(poly([[14, 0], [26, 0], [35, 57], [5, 57]], 'a.'), 'O 20 57 14 3.6 a~', 'O 46 57 9 2.4 t.',
      'O 67 57 8 2.2 t.', 'O 85 57 8 2.2 t.', '[~', buddy(67, 56, 1.1, 'c'),
      buddy(85, 56, 1.1, 'd'), ']', buddy(46, 56, 1.3, 'b'),
      buddy(20, 56, 1.65, 'a', { pose: 'joie' }),
      'D 20 12 5.6 n', 'C 20 12 5.6 a', 'W a+ 2 M20 8.6A3.4 3.4 0 1 1 16.6 12', 'W w 1.2 M20 12V9.4M20 12L22 13.2',
      'Q b M30 25Q40 9 46 25', tip(46.4, 29.4, 78, 4.6, 'b')),
    /* NOTE 2026-11 : trois couleurs de joueurs, comme le temps réel (deux pistes jaunes trahissaient « qui est qui »).
       Depuis la 2.13.2, la règle tient pour les personnages : celui du tour, celui qui attend, puis les trois qui
       sautent ensemble ne portent jamais deux fois la même couleur côte à côte. */
    mixed: join(poly([[12, 6], [22, 6], [29, 57], [5, 57]], 'a.'), 'O 17 57 12 3 a~', 'O 73 56.4 21 3 t.',
      '[~', buddy(34, 56, 0.95, 'b'), ']',
      buddy(17, 56, 1.25, 'a', { pose: 'joie' }),
      'D 17 25 4.6 n', 'C 17 25 4.6 a', 'W a+ 1.6 M17 22.2A2.8 2.8 0 1 1 14.2 25', 'W w 1.1 M17 25V22.6M17 25L19 26.2',
      'W t~ 1.6 M39 21Q47 9 55 16', tip(57, 18, 45, 4.4, 't~'),
      buddy(60, 54, 0.95, 'a', { pose: 'joie', up: 4 }), buddy(73, 54, 0.95, 'b', { pose: 'joie', up: 5.5 }),
      buddy(86, 54, 0.95, 'c', { pose: 'joie', up: 4 }), star(73, 24, 2.4, 0.9, 4, 'c+')),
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
    /* NOTE 2026-12-21 (2.13.2) : le téléphone couché dans la main, croix et deux boutons en relief, envoie ses ondes au
       grand écran allumé où le personnage saute vers une pièce ; seul l'écran du jeu porte une lueur (charte du site). */
    pad: join('O 71 42 20 2.6 k', 'R 68 35 6 5 n', 'O 71 40.6 10 1.8 n', 'W b. 6 M52 7H90V33H52Z', 'R 50 5 42 30 n 3',
      'S 50 5 42 30 t~ 3', 'R 53 8 36 24 b- 1.5', 'R 53 25 36 7 b', 'R 54 25 34 1.4 b+', 'R 75 17 10 2.6 b+ 1.3',
      star(80, 12, 2.6, 1.1, 5, 'c'), buddy(63, 25, 0.8, 'a', { pose: 'joie', up: 3.6 }),
      poly([[57, 8], [63, 8], [54, 20], [53, 20], [53, 13]], 'w.'),
      'W c 1.6 M40.5 31Q43 28 41.5 25', 'W c~ 1.6 M44 34Q48.5 28.5 45.5 22', 'W c. 1.6 M47.5 37Q54 29 49.5 19',
      '[ @ rotate(-10 21 41)', 'O 21 53 15 2.4 k', 'R 4 31 34 20 n 5', 'S 4 31 34 20 t~ 5', 'R 9 35 24 12 t. 2', 'R 5.6 37.6 1.4 6.4 t~ 0.7',
      'R 9.6 39.8 8 2.4 w 1.2', 'R 12.4 37 2.4 8 w 1.2', 'D 27.6 39 2.8 a-', 'D 27.2 38.6 2.3 a', 'D 33 43.4 2.8 b-',
      'D 32.6 43 2.3 b', ']', 'D 26.4 37.6 0.7 w'),
    /* Le téléphone, la carte qu'il montre, et l'œil barré des autres. NOTE 2026-11 : la main qui le tenait se lisait
       comme une pince à cette taille ; retirée. NOTE 2026-12-21 (2.13.2, lot L2) : son joueur le tient contre lui, l'écran
       allumé (seule lueur) montre sa carte ; l'autre joueur, atténué, ne la voit pas : l'œil barré au-dessus de lui. */
    secret: join('O 48 58 44 5 t.', 'W a. 6 M26 16H44V46H26Z', handset(24, 12, 22, 38, 'a-'), 'R 29 19 12 18 w 1.5',
      'F a M35 22L39.4 28L35 34L30.6 28Z', 'F a+ M35 22L37 24.7H33Z', 'R 29 40 12 2 a+ 1',
      buddy(13, 57, 1.3, 'a'),
      '[~', buddy(76, 57, 1.3, 'b'), ']', 'F w M62 22Q72 12.6 82 22Q72 31.4 62 22Z',
      'W c 1.6 M62 22Q72 12.6 82 22Q72 31.4 62 22Z', 'D 72 22 3 n', 'W n 4.4 M63 31L81 13', 'W c 2.2 M63 31L81 13'),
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

  /* ——— Schémas du site : « Comment ça marche ? » ———
     NOTE 2026-12-21 (2.13.2, lot L2) : le langage des scènes riches de la fiche (notes/visuels/DIRECTION.md du
     chantier) : appareils en relief posés sur un sol, une seule lueur par scène, personnages communs (buddy). Les
     pages comment-ca-marche.html, faq.html, a-propos.html et jeux-de-soiree.html en gardent une copie par markup() :
     une scène changée ici s'y recopie par node scripts/make-visuels.js (dans npm run build). */
  /* Grand écran sur son pied, posé au sol : châssis nuit, dalle au ton sombre de k ; glow, la lueur de l'écran allumé,
     quand il est le sujet de la scène. L'intérieur commence à (x + 3, y + 3). */
  function screen(x, y, w, h, k, glow) {
    const m = x + w / 2;
    const foot = y + h + 7;
    const box = q(x) + ' ' + q(y) + ' ' + q(w) + ' ' + q(h);
    return join(shade(m, foot + 0.8, w * 0.3), 'O ' + q(m) + ' ' + q(foot) + ' ' + q(w * 0.15) + ' 1.6 n',
      'R ' + q(m - 2.5) + ' ' + q(y + h - 1) + ' 5 8 n',
      glow ? 'W ' + k + '. 6 M' + q(x + 2) + ' ' + q(y + 2) + 'H' + q(x + w - 2) + 'V' + q(y + h - 2) + 'H' + q(x + 2) + 'Z' : '',
      'R ' + box + ' n 3', 'S ' + box + ' t~ 3', 'R ' + q(x + 3) + ' ' + q(y + 3) + ' ' + q(w - 6) + ' ' + q(h - 6) + ' ' + k + '- 1.5');
  }
  /* Reflet d'une dalle, en haut à gauche, d'où vient la lumière de toutes les scènes. */
  function gleam(x, y, h) { return poly([[x, y], [x + 6, y], [x + 1, y + h], [x, y + h]], 'w.'); }
  /* Téléphone debout, en relief : coque nuit, contour clair, écran k (le ton compris), haut-parleur. */
  function handset(x, y, w, h, k) {
    const box = q(x) + ' ' + q(y) + ' ' + q(w) + ' ' + q(h);
    return join('R ' + box + ' n 3.5', 'S ' + box + ' t~ 3.5', 'R ' + q(x + 2) + ' ' + q(y + 4) + ' ' + q(w - 4) + ' ' + q(h - 8) + ' ' + k + ' 1.5',
      'R ' + q(x + w / 2 - 2.5) + ' ' + q(y + 1.4) + ' 5 1.2 t~ 0.6');
  }
  /* Le téléphone couché en manette, comme phone/pad le dessine : croix blanche, boutons A et B en relief ; 34 × 20 à
     s = 1, coin en (x, y), tourné de rot degrés autour de ce coin. L'ombre au sol reste à la scène. */
  function manette(x, y, s, rot) {
    return join('[ @ translate(' + q(x) + ' ' + q(y) + ') rotate(' + (rot || 0) + ') scale(' + s + ')', 'R 0 0 34 20 n 5',
      'S 0 0 34 20 t~ 5', 'R 5 4 24 12 t. 2', 'R 1.6 6.6 1.4 6.4 t~ 0.7', 'R 5.6 8.8 8 2.4 w 1.2', 'R 8.4 6 2.4 8 w 1.2',
      'D 23.6 8 2.8 a-', 'D 23.2 7.6 2.3 a', 'D 29 12.4 2.8 b-', 'D 28.6 12 2.3 b', 'D 22.4 6.6 0.7 w', ']');
  }
  /* Trois ondes qui partent de (x, y) vers ang degrés, de plus en plus pâles : l'appareil émet. */
  function waves(x, y, ang, k) {
    const a = ang * Math.PI / 180;
    return [4, 8, 12].map(function (r, i) {
      const p = function (d) { return pt([x + r * Math.cos(a + d), y + r * Math.sin(a + d)]); };
      return 'W ' + k + ['', '~', '.'][i] + ' 1.6 M' + p(-0.6) + 'A' + r + ' ' + r + ' 0 0 1 ' + p(0.6);
    }).join(';');
  }
  /* Pointeur blanc cerné de nuit, pointe en (x, y) : on touche. */
  function pointer(x, y) {
    const p = [[0, 0], [0, 12], [3.2, 9.2], [5.6, 14], [7.8, 13], [5.4, 8.4], [9.4, 8.2]].map(function (d) { return [x + d[0], y + d[1]]; });
    return join('W n 2.4 M' + p.map(pt).join('L') + 'Z', poly(p, 'w'));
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
    /* Le joueur vise de son téléphone le QR code affiché par l'écran : viseur dans le téléphone, faisceau jusqu'au code,
       trait de lecture en travers. */
    scan: join('O 50 57 44 5 t.', screen(46, 6, 46, 34, 'b', false), gleam(50, 10, 9), 'R 59 13 20 20 w 1.5',
      '[ @ translate(61 15) scale(0.8)', qr(0, 0, 'n'), ']', poly([[33, 31], [59, 14], [59, 32], [34, 34]], 'c.'),
      'Q c~ M34 31L58 15M35 34L58 31', 'W c 1.4 M57 23H81', handset(22, 30, 12, 21, 'a-'), 'R 25.6 37 5 5 w~ 0.8',
      'W w 1 M24.6 37V35.6H26M30 35.6H31.4V37M31.4 42V43.4H30M26 43.4H24.6V42',
      buddy(13, 56, 1.3, 'a')),
    /* Le téléphone debout se couche et devient une manette : croix et deux boutons. */
    pad: join('O 50 57 44 5 t.', '[~', shade(16, 52, 9), handset(9, 18, 14, 32, 'a-'), ']', 'W c 2 M17 13Q29 2 40 14',
      tip(41.6, 15.8, 48, 4.6, 'c'), 'O 62 50 30 8 a.', shade(62, 53, 24), manette(40, 25, 1.3, -6),
      star(88, 16, 2.4, 0.8, 4, 'c+'), star(34, 26, 1.8, 0.6, 4, 'c+')),
    /* Le jeu se joue sur le grand écran : deux joueurs sur le sol du jeu, un trésor entre eux. */
    tv: join('O 48 58 46 5 t.', screen(10, 3, 76, 42, 'b', true), 'R 13 33 70 9 b 1.5', 'R 13 33 70 1.4 b+', gleam(14, 7, 12),
      buddy(30, 34, 1.15, 'a', { pose: 'joie' }),
      buddy(66, 34, 1.15, 'b', { lean: -0.8 }), 'O 48 33.4 4 1 k',
      poly([[44, 17], [52, 17], [54.5, 20.5], [48, 27.5], [41.5, 20.5]], 'c'), poly([[44, 17], [48, 17], [46, 20.5], [41.5, 20.5]], 'c+'),
      star(56, 13, 1.8, 0.6, 4, 'c+'), star(40, 12, 1.4, 0.5, 4, 'c+')),
    /* Le jeu d'avant s'efface, le suivant arrive, éclairé ; la manette reste reliée (ses ondes), sans nouveau QR code. */
    switch: join('O 50 58 44 5 t.', screen(30, 3, 62, 38, 'b', false), 'R 59 6 30 32 c. 2', '[~', 'R 36 11 18 23 a- 2',
      'R 37 11.6 16 21 a 2', star(45, 19, 4, 1.8, 5, 'a+'), 'R 39 28 12 2 a+ 1', ']', 'W a~ 1.2 M33 15H35M33 22H34M33 29H35',
      'R 63 9 22 27 c- 2', 'R 64 9.6 20 25 c 2', 'R 64 29 20 5.6 c+ 1.5', buddy(74, 29, 0.9, 'a', { pose: 'joie', up: 2.4 }),
      'W w 2 M55.5 22H58', tip(61, 22, 0, 3.6, 'w'), shade(18, 57.4, 14), manette(4, 42, 0.8, -8), waves(27, 37, -55, 'd')),
    /* La carte d'un jeu au catalogue : son aperçu, puis trois lignes, chacune avec son signe (les joueurs, le rythme,
       la manette) suivi de sa ligne de texte ; le pointeur la choisit. */
    pick: join('O 48 61.4 30 2 k', 'R 16 2 64 57 n 4', 'S 16 2 64 57 t~ 4', 'W b. 5 M21 7H75V27H21Z', 'R 20 6 56 22 b- 2',
      'R 20 22 56 6 b 1', 'R 20 22 56 1.2 b+', gleam(21, 7, 8), buddy(36, 22, 0.9, 'a', { pose: 'joie' }),
      buddy(60, 22, 0.9, 'b'), star(48, 13, 2.6, 1.1, 5, 'c+'),
      'D 23 35 2.2 a', 'D 28 35 2.2 b', 'D 33 35 2.2 c', 'R 40 33.6 30 2.8 t~ 1.4',
      'D 28 44 3.6 n', 'C 28 44 3.6 c', 'W c 1.3 M28 44V41.6M28 44L29.8 45', 'R 40 42.6 26 2.8 t~ 1.4',
      'R 22 50.5 12 7 w~ 2', 'R 24 53.4 4 1.2 n 0.6', 'R 25.4 52 1.2 4 n 0.6', 'D 31 54 1.3 a', 'R 40 52.6 22 2.8 t~ 1.4',
      pointer(70, 45)),
    /* NOTE 2026-12-21 (2.13.2, lot L2) : « Essaie ta manette, puis joue » (comment-ca-marche.html, étape 4). Le gros
       bouton coché « Je suis prêt » est parti : personne ne dit plus « prêt », l'hôte lance (2.13.1). Le téléphone tenu
       à l'horizontale, on touche A, et sa légende s'affiche au-dessus du bouton ; l'identifiant reste « ready ». */
    ready: join('O 48 58 42 5 t.', shade(47, 55.6, 27), manette(22, 24, 1.5, 0), 'C 57.4 35.4 5.6 c', 'C 57.4 35.4 8.8 c~',
      poly([[53, 17.5], [61, 17.5], [57, 24]], 'w'), 'R 48 5 28 13 w 3.5', 'D 54.6 11.5 3.4 a-',
      'D 54.2 11.1 2.8 a', 'R 60.6 9.6 11 2.4 n 1.2', 'R 60.6 13.2 7 1.8 t~ 0.9', star(84, 30, 2.2, 0.8, 4, 'c+'),
      star(16, 22, 1.8, 0.6, 4, 'c+')),
    secret: SCENES.phone.secret,
    /* On tape sur le clavier du téléphone, la phrase s'affiche sur le grand écran : même ligne des deux côtés. */
    write: join('O 48 58 44 5 t.', shade(17, 57, 12), handset(5, 8, 24, 47, 'n'), 'R 8 15 18 9 a- 1.5', 'R 10 18.6 9 2 a+ 1',
      'R 20.4 16.8 1.2 5.4 c 0.6', 'R 8.4 30 3.4 3.4 t~ 0.6', 'R 13 30 3.4 3.4 t~ 0.6', 'R 17.6 30 3.4 3.4 t~ 0.6',
      'R 22.2 30 3.4 3.4 t~ 0.6', 'R 10.7 35 3.4 3.4 t~ 0.6', 'R 15.3 35 3.4 3.4 c 0.6', 'R 19.9 35 3.4 3.4 t~ 0.6',
      'R 8.4 40 3.4 3.4 t~ 0.6', 'R 13 40 3.4 3.4 t~ 0.6', 'R 17.6 40 3.4 3.4 t~ 0.6', 'R 22.2 40 3.4 3.4 t~ 0.6',
      'R 11 45 13 3.4 t~ 1', 'Q c M30 19Q40 8 49 16', tip(51, 18.4, 50, 4, 'c'), screen(50, 4, 42, 36, 'b', true),
      gleam(54, 8, 10), buddy(71, 30, 1.2, 'a', { pose: 'joie' }), 'R 56 31.4 30 4.2 n 1.5',
      'R 58 32.7 18 1.6 a+ 0.8'),
    /* Pas besoin du même Wi-Fi (faq.html, data-art how-relay) : la manette envoie ses commandes en ligne, au relais (le
       globe, seule lueur), qui les renvoie au grand écran. NOTE 2026-12-21 (2.13.2, lot L2) : dessinée à part dans
       faq.html jusqu'ici, la scène vient ici pour que la page la recopie comme les autres. */
    relay: join('O 48 58 44 5 t.', shade(17, 56.6, 12), manette(4, 40, 0.76, -6), waves(26, 37, -70, 'c'),
      'Q c M29 25Q31 17 36 15', tip(38.2, 14.2, -20, 3.6, 'c'), 'D 48 18 14 a.', blob(48, 18, 9.4, 9.4, 'a'),
      'W a- 1.1 M38.8 18H57.2M48 8.6V27.4M48 8.6Q41.4 18 48 27.4Q54.6 18 48 8.6M40.6 12.6Q48 15 55.4 12.6M40.6 23.4Q48 21 55.4 23.4',
      'O 48 46 6 1.4 k', 'Q c M60 16Q70 10 76 12', tip(78.2, 13.4, 30, 3.6, 'c'), screen(64, 15, 28, 22, 'b', false),
      'R 67 28 22 6 b 1', buddy(78, 29, 0.85, 'a', { pose: 'joie' })),
    /* On décrit son jeu en quelques mots, il apparaît à l'écran. */
    create: join('S 4 12 36 26 a 4', 'P a M12 38V46L20 38', 'P a~ M10 20H34M10 26H34M10 32H26', 'P c M44 26H52',
      head(54, 26, 'r', 'c'), 'S 58 10 34 32 b 2', 'P b~ M62 36H88', fig(66, 24, 2, 'a'), 'D 82 22 3 c',
      'P c M54 2V10M50 6H58', 'P c M90 46V54M86 50H94'),
  };

  /* Effectif d'un jeu : exactement max silhouettes, les min premières en vif, les places en option atténuées. Jusqu'à
     quatre sur une rangée, au-delà deux rangées ; plus de huit, c'est la foule. */
  /* NOTE 2026-12-21 (2.13.2) : des personnages tous différents (huit Skins, huit couleurs), au-delà de quatre en
     deux gradins, ceux qu'il faut au moins devant ; une place en option est le même personnage atténué d'un bloc. */
  function count(id) {
    const m = /^([1-8])(?:-([1-8]))?$/.exec(String(id));
    if (!m) return null;
    const min = Number(m[1]);
    const max = m[2] ? Number(m[2]) : min;
    if (max < min) return null;
    const front = max <= 4 ? max : Math.ceil(max / 2);
    const back = max - front;
    const out = back ? ['O 48 34.4 34 4 t.', 'O 48 58 46 6 t.'] : ['O 48 53 42 7 t.'];
    const rowOf = function (size, y, s, step, shift, first) {
      const x0 = 48 - (size - 1) * step / 2 + shift;
      for (let i = 0; i < size; i++) {
        const n = first + i;
        const x = x0 + i * step;
        const who = buddy(x, y, s, n);
        out.push(n < min ? who : join('[~', who, ']'));
      }
    };
    const one = [0, 2.3, 2.1, 1.8, 1.55][front];
    if (back) rowOf(back, 34, 1.05, 19, front === back ? 5 : 0, front);
    rowOf(front, back ? 57 : 52, back ? 1.3 : one, back ? 21 : [0, 0, 32, 27, 22][front], 0, 0);
    out.push(star(8, 10, 2.4, 0.8, 4, 't~'), star(88, 14, 1.8, 0.6, 4, 't~'));
    return out.join(';');
  }

  /* Couleurs de chaque scène, ici et nulle part ailleurs : un même dessin garde ses couleurs d'une page à l'autre.
     Sans entrée, cyan, rose, jaune et vert, les couleurs des premiers joueurs. Le sens d'une couleur : rose
     l'affrontement, vert l'entraide, jaune la vitesse, violet le secret. */
  // NOTE 2026-12 (2.13.1) : les teintes pointent sur les variables de la charte du site, plus sur les alias néon
  // DEPRECATED de base.css (scripts/test-da.js les refuse dans une page, où markup() copie ces scènes).
  const HUES = { cyan: 'var(--neon-cyan)', pink: 'var(--accent)', yellow: 'var(--warning)', green: 'var(--success)',
    orange: 'var(--warning)', purple: 'var(--accent)' };
  const BASE = ['cyan', 'pink', 'yellow', 'green'];
  const PALETTES = {
    'goal/versus': 'pink cyan', 'goal/coop': 'green cyan',
    'genre/course': 'yellow cyan pink', 'genre/reflexe': 'cyan yellow', 'genre/bluff': 'purple pink',
    'genre/strategie': 'cyan green', 'genre/memoire': 'purple cyan', 'genre/hasard': 'yellow pink',
    'genre/cooperation': 'green yellow', 'genre/arene': 'pink orange', 'genre/sport': 'green yellow cyan',
    'genre/libre': 'orange pink cyan', 'genre/plateau': 'cyan pink yellow', 'format/adventure': 'green yellow',
    'format/survival': 'orange pink', 'format/match': 'cyan pink yellow',
    'phone/secret': 'purple pink', 'how/secret': 'purple pink',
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
