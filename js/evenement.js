/* Arcadian — « Organiser un événement » (evenement.html?g=<slug>, PROTOCOL §64).
   Rôle : régler un jeu pour un événement (bar, anniversaire, soirée d'équipe) et rendre le lien de partie à ouvrir le
     jour J. Sorti de la fiche du jeu en 2.13.2 (VAGUE-2 §19, demande du propriétaire du 2026-12-21).
   Contrat : GET /games/:slug (PROTOCOL §5 : options du jeu, telles que le noyau les décrit dans meta), index des aperçus
     (ArcadianCards.gameIndex : images `art`, terrain.size de chaque mode `terrain`), noyau du SDK (ArcadianKernel, chargé
     par evenement.html : lecture des options et aperçu de la taille), POST /events { slug, title, options, byMode } avec
     la session (PROTOCOL §64.5 : seuls les réglages touchés, mode par mode) ; un set à crans part en liste
     (« case:cran »), un set sans crans en masque (PROTOCOL §20.2, §64). Pièces : SPEC §28.6, PROTOCOL §32.9 (cartes,
     tuiles qui bouclent, curseurs à flèches qui bouclent ; aucune case à cocher, aucune coche).
   Invariants : seules les options du mode choisi se montrent (`modes`, `byMode`, `when`), et seules leurs valeurs que
     `whenValues` ne cache pas (shownValues, §62.2) ; les valeurs de départ sont celles du jeu dans le mode (jamais écrites
     ici) ; aucun texte de l'API n'entre en HTML.
   Testé par : scripts/test-evenement.js (jsdom), scripts/test-pages.js (page et liens), recette RC-58. */
(function () {
  'use strict';

  const cards = window.ArcadianCards;
  const taxonomy = cards.taxonomy;
  const el = cards.el;
  const root = document.getElementById('evenement');
  const slug = new URLSearchParams(location.search).get('g') || '';
  /* NOTE 2026-12 : borne de server/api/events.js (TITLE_MAX, 40). L'ancien formulaire de la fiche en laissait taper 60,
     que le serveur refusait au-delà de 40 ; le client ne peut pas la lire, elle est donc redite ici. */
  const TITLE_MAX = 40;
  const ASSETS = '/assets/games/';
  /* Au-delà, les points de position d'un curseur ne se lisent plus : « 7 / 20 » les remplace. */
  const DOTS_MAX = 12;
  /* Pièce de repli d'une option sans image du jeu (web/assets/options, SPEC §28.4), d'après son type seul : le choix plus
     fin du noyau (optionRepli, par les mots de l'option) demanderait de charger ses 800 Ko pour une icône. */
  const REPLI = { set: 'cases', choice: 'choix', range: 'nombre', color: 'couleur', text: 'texte' };
  const own = Object.prototype.hasOwnProperty;

  let game = null;
  let art = {};
  let terrains = {};
  let vid = null;
  /* NOTE 2026-12 (2.13.2, PROTOCOL §64.5) : chaque mode garde ses propres réglages (values) et la liste de ceux que
     l'organisateur a touchés (touched) ; seuls ces derniers partent, mode par mode (byMode). Avant, une seule valeur par
     réglage valait pour tous les modes et partait même non touchée : l'écran figé la gardait dans tout mode, à la place
     du défaut du mode (notes/fiche-jeu/REVUE.md). */
  const byVid = new Map();
  let values = {};
  let touched = new Set();
  function enterMode(id) {
    vid = id;
    const key = id === null ? '' : id;
    if (!byVid.has(key)) byVid.set(key, { values: {}, touched: new Set() });
    values = byVid.get(key).values;
    touched = byVid.get(key).touched;
  }

  /* ---------- Lecture des options : celle du noyau (ArcadianKernel, chargé par evenement.html) ---------- */
  /* NOTE 2026-12 (2.13.2, reste 9 de la vague 3, PROTOCOL §62.2) : la page lit les options par les exports du noyau
     (optionFor, whenShown, shownValues, playedValue, rangeValues, rangeSnap), comme l'hôte et la manette. Ses copies d'avant
     (optionFor, whenHolds, crans d'une plage, whenValues) avaient déjà divergé deux fois (oubli n° 1 de l'inventaire
     §16-30, R2) ; le noyau pèse 800 Ko, mais cette page privée et rare ne se juge pas à son poids, et l'écran de la
     partie le charge de toute façon. */
  const K = window.ArcadianKernel;
  function optionFor(o, mode) {
    return K.optionFor(o, typeof mode === 'string' ? mode : null);
  }

  function shown(o) {
    return !Array.isArray(o.modes) || vid === null || o.modes.indexOf(vid) >= 0;
  }

  function whenOk(key) {
    return K.whenShown(game.options, values, key, vid);
  }

  /* Au tour par tour, une option peut se dire en tours (inTurns, SPEC M15) : mêmes valeurs, autres mots. */
  function wordsOf(o) {
    const line = (game.variants || []).find(function (v) { return v && v.id === vid; });
    const turns = (line ? line.mode : game.mode) === 'turns' && o.inTurns && typeof o.inTurns === 'object';
    return {
      labels: Object.assign({}, o.labels || {}, turns && o.inTurns.labels ? o.inTurns.labels : {}),
      hint: turns && o.inTurns.hint ? o.inTurns.hint : o.hint || '',
    };
  }

  function word(o, value) {
    const labels = wordsOf(o).labels;
    const w = labels[String(value)];
    return typeof w === 'string' && w.trim() ? w : o.type === 'toggle' ? (value ? 'Oui' : 'Non') : String(value);
  }

  /* ---------- Images : celle de la valeur, puis de la case, puis de l'option, puis le repli commun ---------- */
  function artSrc(key) {
    const rel = own.call(art, key) ? art[key] : '';
    return typeof rel === 'string' && /^[a-z0-9-]+\/art\/[a-z0-9_.-]+\.png$/.test(rel) && rel.indexOf('..') < 0 ? ASSETS + rel : '';
  }

  function imageOf(key, o, value) {
    const v = String(value);
    const src = artSrc('opt:' + key + '=' + v) || artSrc('opt:' + key + '=' + v.split(':')[0]) || artSrc('opt:' + key);
    if (src) return src;
    const repli = o.type === 'toggle' ? (value ? 'oui' : 'non') : REPLI[o.type] || 'nombre';
    return typeof taxonomy.optionSrc === 'function' ? taxonomy.optionSrc('avant.repli.' + repli) : '';
  }

  function picture(src, className) {
    return src ? el('img', { class: className, src: src, alt: '', width: '100', height: '100', loading: 'lazy', decoding: 'async' }) : null;
  }

  // NOTE 2026-12 (2.13.2, SPEC §49.1) : une plage à step ne propose que ses crans (Chrono 4, 8 … 28 s), rangeValues du noyau.
  // NOTE 2026-12 (2.13.2, R2, PROTOCOL §62.2) : une valeur que whenValues cache (aucune dans Boom Royal
  //   depuis la 2.13.3, E9) ne s'offre pas ici non plus : shownValues du noyau, le jugement de l'hôte et de a.opt.
  function choicesOf(key, o) {
    return o.type === 'range' ? K.rangeValues(o) : K.shownValues(game.options, values, key, vid);
  }
  /* Valeur montrée : celle que le jeu recevra (playedValue : la tenue si elle s'offre, sinon le défaut du mode s'il
     s'offre, sinon la première montrée, §62.1). */
  function shownAt(list, key, o) {
    const i = list.indexOf(o.type === 'range' ? values[key] : K.playedValue(game.options, values, key, vid));
    return i >= 0 ? i : Math.max(0, list.indexOf(o.default));
  }

  function dots(list, index) {
    if (list.length > DOTS_MAX) return el('span', { class: 'evt-dots evt-dots--count', text: (index + 1) + ' / ' + list.length });
    return el('span', { class: 'evt-dots', 'aria-hidden': 'true' }, list.map(function (_, i) {
      return el('span', { class: 'evt-dot' + (i === index ? ' is-on' : '') });
    }));
  }

  /* Le focus revient sur la pièce touchée (sel, dans le bloc de l'option) : la grille est redessinée à chaque geste. */
  function pick(key, value, sel) {
    values[key] = value;
    touched.add(key);
    // §64.5 : largeur et hauteur forment une seule taille ; un geste sur l'une fixe les deux, relevées au minimum de la
    //   disposition par le noyau (terrainSize), comme le geste de l'hôte (applySize).
    const z = sizeOf();
    if (z && (key === z.sz.w || key === z.sz.h || key === z.t.layout)) {
      if (key !== z.t.layout) { touched.add(z.sz.w); touched.add(z.sz.h); }
      if (touched.has(z.sz.w)) { values[z.sz.w] = z.crans[0]; values[z.sz.h] = z.crans[1]; }
    }
    renderOptions();
    const box = root.querySelector('[data-opt="' + key + '"]');
    const again = box && (box.querySelector(sel || '[data-piece]') || box.querySelector('[data-piece]'));
    if (again) again.focus();
  }

  /* ---------- Pièces (SPEC §28.6) : tout boucle, aucune flèche grisée ---------- */
  /* 2 ou 3 valeurs : une tuile qui montre la valeur courante ; toucher passe à la suivante. */
  function cyclePiece(key, o) {
    const list = choicesOf(key, o);
    const i = shownAt(list, key, o);
    const tile = el('button', { class: 'evt-tile evt-tile--cycle is-on', type: 'button', 'data-piece': key,
      'aria-label': o.label + ' : ' + word(o, list[i]) + ', toucher pour changer' }, [
      picture(imageOf(key, o, list[i]), 'evt-tile__img'), el('span', { class: 'evt-tile__name', text: word(o, list[i]) }), dots(list, i)]);
    tile.addEventListener('click', function () { pick(key, list[(i + 1) % list.length]); });
    return tile;
  }

  /* 4 valeurs ou plus : ‹ valeur en grand (image, nom, ligne courte) › ; toucher la valeur passe à la suivante. */
  function sliderPiece(key, o) {
    const list = choicesOf(key, o);
    const i = shownAt(list, key, o);
    const at = function (step) { return list[(i + step + list.length) % list.length]; };
    const hints = o.hints && typeof o.hints === 'object' ? o.hints : {};
    const hint = typeof hints[String(list[i])] === 'string' ? hints[String(list[i])] : '';
    const prev = el('button', { class: 'evt-slider__arrow', type: 'button', 'data-arrow': 'prev', 'aria-label': o.label + ' : valeur précédente', text: '‹' });
    const next = el('button', { class: 'evt-slider__arrow', type: 'button', 'data-arrow': 'next', 'aria-label': o.label + ' : valeur suivante', text: '›' });
    const face = el('button', { class: 'evt-slider__value', type: 'button', role: 'slider', 'data-piece': key,
      'aria-label': o.label, 'aria-valuemin': '1', 'aria-valuemax': String(list.length), 'aria-valuenow': String(i + 1),
      'aria-valuetext': word(o, list[i]), title: hint || null }, [
      picture(imageOf(key, o, list[i]), 'evt-slider__img'),
      el('span', { class: 'evt-slider__name', text: word(o, list[i]) }),
    ]);
    prev.addEventListener('click', function () { pick(key, at(-1), '[data-arrow="prev"]'); });
    next.addEventListener('click', function () { pick(key, at(1), '[data-arrow="next"]'); });
    face.addEventListener('click', function () { pick(key, at(1)); });
    face.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); pick(key, at(-1)); }
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); pick(key, at(1)); }
    });
    return el('div', { class: 'evt-slider' }, [el('div', { class: 'evt-slider__row' }, [prev, face, next]), dots(list, i)]);
  }

  /* NOTE 2026-12 (2.13.3, E15, SPEC §29.6, Z63, PROTOCOL §66.6) : la salle de départ se choisit d'un clic, sur la grille de
     numéros de l'écran et du téléphone ; vingt touchers de › pour la salle 20 disaient « à peu près ici ». numberGrid du
     noyau dit seul quelles plages y ont droit. */
  function numbersPiece(key, o, nums) {
    const v = nums.indexOf(values[key]) >= 0 ? values[key] : o.default;
    const marks = K.stageMarks(o, values, game.options, vid);
    return el('div', { class: 'evt-nums', role: 'radiogroup', 'aria-label': o.label }, nums.map(function (n) {
      const mark = marks[n];
      const cell = el('button', { class: 'evt-nums__cell' + (n === v ? ' is-on' : ''), type: 'button', role: 'radio', 'data-box': String(n),
        'data-piece': n === v ? key : null, 'aria-checked': n === v ? 'true' : 'false',
        'aria-label': o.label + ' ' + n + (mark ? ', ' + K.STAGE_MARKS.SAYS[mark] : '') }, [el('span', { text: String(n) })]);
      if (mark) {
        const pic = el('span', { class: 'evt-nums__mark', 'aria-hidden': 'true' });
        pic.innerHTML = K.stageMarkSvg(mark);
        cell.append(pic);
      }
      cell.addEventListener('click', function () { pick(key, n, '[data-box="' + n + '"]'); });
      return cell;
    }));
  }

  const cases = function (n) { return n + (n > 1 ? ' cases' : ' case'); };

  /* Choix multiple : une tuile par case, allumée ou éteinte ; une case à crans passe d'un cran au suivant, puis s'éteint.
     NOTE 2026-12 (2.13.2, PROTOCOL §64.2, notes/fiche-jeu/REVUE.md) : une tuile que les bornes du set retiennent (la
     dernière case allumée au minimum, une case éteinte au maximum) porte la marque is-limit et sa raison au lecteur
     d'écran, et une ligne sous les tuiles dit « Minimum atteint : 1 case au moins » ou « Maximum atteint : … au plus »,
     au lieu d'ignorer le geste sans un mot. La tuile reste touchable, sans effet (aucune pièce grisée, §28.6). */
  function setPieces(key, o) {
    const list = Array.isArray(values[key]) ? values[key] : [];
    const steps = o.steps && typeof o.steps === 'object' ? o.steps : {};
    const lo = Number.isInteger(o.min) ? o.min : 0;
    const hi = Number.isInteger(o.max) ? o.max : o.choices.length;
    const visible = K.shownValues(game.options, values, key, vid);
    const notes = {};
    const tiles = visible.map(function (box, n) {
      const cur = list.find(function (x) { return String(x).split(':')[0] === box; });
      const crans = Array.isArray(steps[box]) ? steps[box] : null;
      const cran = cur && crans ? (String(cur).split(':')[1] || crans[0]) : null;
      const shownValue = crans ? box + ':' + (cran || crans[0]) : box;
      const name = crans ? word(o, shownValue) : word(o, box);
      const rest = list.filter(function (x) { return String(x).split(':')[0] !== box; });
      let nextItem = null;
      if (!cur) nextItem = crans ? box + ':' + crans[0] : box;
      else if (crans && crans.indexOf(cran) < crans.length - 1) nextItem = box + ':' + crans[crans.indexOf(cran) + 1];
      const out = nextItem ? rest.concat([nextItem]) : rest;
      const limit = out.length < lo ? 'min' : out.length > hi ? 'max' : '';
      const note = limit === 'min' ? 'Minimum atteint : ' + cases(lo) + ' au moins' : limit === 'max' ? 'Maximum atteint : ' + cases(hi) + ' au plus' : '';
      const tile = el('button', { class: 'evt-tile' + (cur ? ' is-on' : '') + (limit ? ' is-limit' : ''), type: 'button', 'aria-pressed': cur ? 'true' : 'false',
        'data-piece': n === 0 ? key : null, 'data-box': box, 'data-limit': limit || null,
        'aria-description': note || null }, [
        picture(imageOf(key, o, shownValue), 'evt-tile__img'),
        el('span', { class: 'evt-tile__name', text: name }),
        crans && el('span', { class: 'evt-tile__box', text: word(o, box) }),
        crans && dots(crans, cur ? crans.indexOf(cran) : -1),
      ]);
      if (note) notes[limit] = note;
      tile.addEventListener('click', function () {
        if (limit) return;
        pick(key, o.choices.filter(function (c) { return out.some(function (x) { return String(x).split(':')[0] === c; }); })
          .map(function (c) { return out.find(function (x) { return String(x).split(':')[0] === c; }); }), '[data-box="' + box + '"]');
      });
      return tile;
    });
    const said = [notes.min, notes.max].filter(Boolean).join(' · ');
    return el('div', { class: 'evt-set' }, [el('div', { class: 'evt-tiles', role: 'group', 'aria-label': o.label }, tiles),
      said && el('p', { class: 'evt-opt__limit', 'data-limit-note': '', text: said })]);
  }

  /* Palette de SPEC.md §7 (venue de l'ancien formulaire de game.js) : une option `color` vaut l'un de ces noms. Les
     teintes invisibles sur le fond du jeu ne sont proposées que si le jeu en a fait sa valeur par défaut. */
  const PALETTE = {
    white: ['#ffffff', 'Blanc'], gray: ['#6b6b80', 'Gris'], pink: ['#ff2d75', 'Rose'], cyan: ['#00f5ff', 'Cyan'],
    green: ['#39ff14', 'Vert'], yellow: ['#ffd700', 'Jaune'], orange: ['#ff6b35', 'Orange'], purple: ['#9945ff', 'Violet'],
    red: ['#ff1744', 'Rouge'], blue: ['#2d7dff', 'Bleu'], bg: ['#0a0a12', 'Fond'], panel: ['#0f0f1a', 'Panneau'], black: ['#000000', 'Noir'],
  };
  const DARK_COLORS = ['bg', 'panel', 'black'];

  /* Couleur : une pastille par teinte, la choisie allumée ; texte : un champ, la seule saisie libre. */
  function colorPiece(key, o) {
    const names = Object.keys(PALETTE).filter(function (name) { return DARK_COLORS.indexOf(name) < 0 || name === o.default; });
    return el('div', { class: 'evt-tiles evt-tiles--colors', role: 'group', 'aria-label': o.label }, names.map(function (name, n) {
      const tile = el('button', { class: 'evt-swatch' + (values[key] === name ? ' is-on' : ''), type: 'button', 'data-box': name,
        'data-piece': n === 0 ? key : null, 'aria-pressed': values[key] === name ? 'true' : 'false', 'aria-label': PALETTE[name][1], title: PALETTE[name][1] });
      tile.style.setProperty('--swatch', PALETTE[name][0]);
      tile.addEventListener('click', function () { pick(key, name, '[data-box="' + name + '"]'); });
      return tile;
    }));
  }

  function textPiece(key, o) {
    const input = el('input', { class: 'input', type: 'text', maxlength: o.max || null, value: values[key], autocomplete: 'off',
      'aria-label': o.label, 'data-piece': key });
    input.addEventListener('change', function () { values[key] = input.value; touched.add(key); });
    return input;
  }

  function pieceOf(key, o) {
    if (o.type === 'set') return setPieces(key, o);
    if (o.type === 'color') return colorPiece(key, o);
    if (o.type === 'text') return textPiece(key, o);
    const nums = K.numberGrid(o);
    if (nums) return numbersPiece(key, o, nums);
    return choicesOf(key, o).length >= 4 ? sliderPiece(key, o) : cyclePiece(key, o);
  }

  /* ---------- Taille du terrain (SPEC §40, PROTOCOL §50 et §64.5) : aperçu vivant, comme l'étape Terrain de l'écran ---------- */
  /* NOTE 2026-12 (2.13.2, notes/fiche-jeu/REVUE.md) : « Largeur » et « Hauteur » n'étaient que deux curseurs à l'image de
     repli. Elles se règlent maintenant sur l'aperçu du terrain, peint par le noyau comme à l'écran (terrainSize pour la
     taille et le minimum de la disposition, rimStarts pour les départs, paintPlan pour la trame, le fantôme jusqu'au
     maximum et les piliers), d'après le terrain.size du mode que make-shots range dans l'index (terrain). Le site n'a pas
     le plan du jeu (crochet plan, dans le bac à sable) : seules la trame et les départs se voient, comme à l'écran avant
     la réponse du cadre. Sans geste, la taille suit l'effectif du jour (taille d'origine, auto), comme pour un groupe. */
  const SIZE_PX = { MAX: 22, MIN: 6, HEIGHT: 300 };
  function sizeMeta() {
    return { options: game.options, mode: game.mode, variant: null, terrain: own.call(terrains, 'base') ? terrains.base : null,
      variants: (game.variants || []).map(function (v) { return { id: v.id, mode: v.mode, terrain: own.call(terrains, v.id) ? terrains[v.id] : null }; }) };
  }
  // Effectif de l'aperçu sans joueurs : le plus grand du mode, 8 au plus (comme planSeatsN de l'écran).
  function sizeSeats() {
    const line = (game.variants || []).find(function (v) { return v && v.id === vid; });
    const p = line && line.players ? line.players : game.players || {};
    return Math.max(1, Math.min(Number.isInteger(p.max) ? p.max : 8, 8));
  }
  function sizeOf() {
    const t = own.call(terrains, vid === null ? 'base' : vid) ? terrains[vid === null ? 'base' : vid] : null;
    if (!t || !t.size || typeof K.terrainSize !== 'function') return null;
    const sz = t.size;
    const set = touched.has(sz.w) || touched.has(sz.h);
    const lay = t.layout && typeof values[t.layout] === 'string' ? values[t.layout] : null;
    const opts = {};
    opts[sz.w] = values[sz.w];
    opts[sz.h] = values[sz.h];
    let z = null;
    try { z = K.terrainSize(sizeMeta(), vid, lay, sizeSeats(), set, set ? opts : null); } catch (error) { z = null; }
    return z ? Object.assign({}, z, { t: t, sz: sz, set: set, n: sizeSeats() }) : null;
  }

  function paintSize(canvas, z) {
    const box = canvas.parentNode;
    const mc = Math.max(z.max[0], z.cols);
    const mr = Math.max(z.max[1], z.rows);
    // Largeur utile du cadre : sans ses 12 px de marge intérieure de chaque côté (evenement.css, .evt-size__box).
    const W = box && box.clientWidth > 24 ? box.clientWidth - 24 : mc * SIZE_PX.MAX;
    const px = Math.max(SIZE_PX.MIN, Math.min(SIZE_PX.MAX, Math.floor(Math.min(W / mc, SIZE_PX.HEIGHT / mr))));
    canvas.dataset.px = String(px);
    canvas.style.width = mc * px + 'px';
    canvas.style.height = mr * px + 'px';
    const k = 2;
    canvas.width = mc * px * k;
    canvas.height = mr * px * k;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || typeof K.paintPlan !== 'function') return;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, mc * px, mr * px);
    // 2.13.3 (E3) : trame de la disposition choisie, rien pour une plaine ou un terrain dessiné (terrainSize du noyau).
    const pillars = z.pillars === 'odd' ? 'odd' : null;
    const line = (game.variants || []).find(function (v) { return v && v.id === vid; });
    let starts = [];
    try {
      starts = K.rimStarts(z.cols, z.rows, z.n, { pillars: pillars, quick: false, live: (line ? line.mode : game.mode) !== 'turns' })
        .map(function (p) { return [p[0], p[1]]; });
    } catch (error) { starts = []; }
    K.paintPlan(ctx, { cols: z.cols, rows: z.rows, starts: starts, max: [mc, mr], min: z.min, ghost: true, pillars: pillars,
      theme: game.theme || undefined, font: getComputedStyle(document.body).fontFamily || 'sans-serif' }, px);
  }

  /* Une pièce pour les deux options : l'aperçu (toucher une case donne la taille qui s'y arrête), puis les deux curseurs
     de l'axe ; tout geste fixe la taille du mode (sizeSet), dont la marque « Taille d'origine » rappelle l'effet. */
  function sizeNode(z) {
    const ow = optionFor(game.options[z.sz.w], vid);
    const oh = optionFor(game.options[z.sz.h], vid);
    // Sans geste, les curseurs montrent la taille d'origine que l'aperçu peint (non touchée : elle ne part pas).
    values[z.sz.w] = z.crans[0];
    values[z.sz.h] = z.crans[1];
    const canvas = el('canvas', { class: 'evt-size__plan', role: 'img', 'data-cols': String(z.cols), 'data-rows': String(z.rows),
      'aria-label': 'Aperçu du terrain : ' + z.cols + ' cases de large sur ' + z.rows + ' de haut' });
    canvas.addEventListener('click', function (event) {
      const px = Number(canvas.dataset.px) || 0;
      const r = canvas.getBoundingClientRect();
      if (!px) return;
      const col = Math.floor((event.clientX - r.left) / px);
      const row = Math.floor((event.clientY - r.top) / px);
      const cran = function (cells, o) { return Math.min(Math.max(Math.round((cells - z.sz.base) / z.sz.step), o.min), o.max); };
      values[z.sz.h] = cran(row + 1, oh);
      pick(z.sz.w, cran(col + 1, ow), '[data-piece]');
    });
    const auto = Array.isArray(z.sz.auto) ? z.sz.auto.map(function (a, i) { return a[1] + ' × ' + a[2] + ' jusqu’à ' + a[0] + (i ? '' : ' joueurs'); }).join(', ') : '';
    const said = z.set ? z.cols + ' × ' + z.rows + ' cases'
      : 'Selon le nombre de joueurs' + (auto ? ' : ' + auto : '');
    return el('div', { class: 'evt-opt evt-opt--wide evt-size', 'data-size': z.set ? 'set' : 'auto' }, [
      el('p', { class: 'evt-opt__name', text: 'Taille du terrain' }),
      el('div', { class: 'evt-size__box' }, [canvas]),
      el('p', { class: 'evt-opt__hint', 'data-size-note': '', text: said }),
      el('div', { class: 'evt-size__axes' }, [
        el('div', { class: 'evt-opt', 'data-opt': z.sz.w }, [el('p', { class: 'evt-opt__name', text: ow.label }), sliderPiece(z.sz.w, ow)]),
        el('div', { class: 'evt-opt', 'data-opt': z.sz.h }, [el('p', { class: 'evt-opt__name', text: oh.label }), sliderPiece(z.sz.h, oh)]),
      ]),
    ]);
  }

  function optionNode(key, o) {
    // NOTE 2026-12 (2.13.3, E6, Y34) : l'aide d'une option ne se lit qu'au survol ; la pièce dit le reste.
    const hint = wordsOf(o).hint;
    return el('div', { class: 'evt-opt' + (o.type === 'set' || o.type === 'color' || K.numberGrid(o) ? ' evt-opt--wide' : ''), 'data-opt': key }, [
      el('p', { class: 'evt-opt__name', title: hint || null, text: o.label }), pieceOf(key, o)]);
  }

  /* ---------- Catégories : le `group` que déclare le jeu, dans l'ordre de ses options, repliées sauf la première ---------- */
  const open = new Set();
  let optionsBox = null;

  function renderOptions() {
    if (!optionsBox) return;
    const groups = [];
    const z = sizeOf();
    for (const key of Object.keys(game.options || {})) {
      const o = optionFor(game.options[key], vid);
      if (!o || !shown(o) || !whenOk(key)) continue;
      // §64.5 : largeur et hauteur d'un terrain à deux axes se montrent ensemble, à la place de la largeur.
      if (z && key === z.sz.h) continue;
      const name = typeof o.group === 'string' && o.group.trim() ? o.group : 'Réglages';
      let g = groups.find(function (x) { return x.name === name; });
      if (!g) groups.push(g = { name: name, nodes: [] });
      g.nodes.push(z && key === z.sz.w ? sizeNode(z) : optionNode(key, o));
    }
    if (!open.size && groups.length) open.add(groups[0].name);
    optionsBox.replaceChildren.apply(optionsBox, groups.length ? groups.map(function (g) {
      const box = el('details', { class: 'evt-cat', open: open.has(g.name) }, [
        el('summary', { class: 'evt-cat__head' }, [el('span', { class: 'evt-cat__name', text: g.name }),
          el('span', { class: 'evt-cat__count', text: g.nodes.length + (g.nodes.length > 1 ? ' réglages' : ' réglage') })]),
        el('div', { class: 'evt-cat__grid' }, g.nodes)]);
      box.addEventListener('toggle', function () { if (box.open) { open.add(g.name); drawSize(); } else open.delete(g.name); });
      return box;
    }) : [el('p', { class: 'muted', text: 'Rien à régler : un nom suffit.' })]);
    drawSize();
    root.querySelectorAll('.evt-mode[data-mode] [data-changed]').forEach(function (node) {
      node.textContent = changedLine(node.parentNode.getAttribute('data-mode'));
    });
  }

  // Peint l'aperçu une fois posé dans la page (sa largeur se mesure alors) ; une catégorie repliée le peint à l'ouverture.
  function drawSize() {
    const canvas = optionsBox && optionsBox.querySelector('.evt-size__plan');
    const z = canvas ? sizeOf() : null;
    if (z) paintSize(canvas, z);
  }
  /* NOTE 2026-12 (revue c2-evenement-site) : la taille de case se mesure au cadre ; sans nouvelle peinture, une fenêtre
     rétrécie gardait la hauteur en px pendant que max-width tassait la largeur (aperçu écrasé, case touchée décalée). */
  window.addEventListener('resize', function () { drawSize(); });

  /* Valeurs d'un mode : le choix fait dans ce mode, sinon le défaut du mode (optionFor), jamais celui d'un autre mode
     (§64.5 : chaque mode a les siennes). Une plage se pose sur son cran (rangeSnap), un set garde ses seules cases. */
  function settle() {
    for (const key of Object.keys(game.options || {})) {
      const o = optionFor(game.options[key], vid);
      const v = touched.has(key) && own.call(values, key) ? values[key] : o.default;
      if (o.type === 'range') values[key] = K.rangeSnap(o, Number.isInteger(v) ? v : o.default);
      else if (o.type === 'choice') values[key] = o.choices.indexOf(v) >= 0 ? v : o.default;
      else if (o.type === 'set') values[key] = (Array.isArray(v) ? v : o.default).filter(function (x) { return o.choices.indexOf(String(x).split(':')[0]) >= 0; });
      else values[key] = v;
    }
  }

  /* « 2 réglages changés » sur la carte d'un mode (largeur et hauteur comptent pour une taille).
     NOTE 2026-12-22 (2.13.2, capture 84) : on comptait les options touchées ; une tuile qui avait fait le tour (Glace
     Peu, Moyen, …, éteinte, Très peu) et revenait au défaut du mode comptait encore. Seule compte une valeur jouée
     (playedValue) qui diffère du défaut du mode ; un set se compare sans l'ordre de ses cases, une case à crans écrite
     sans cran valant son premier cran (setItem du noyau). La taille fait exception : touchée, elle est figée et ne suit
     plus l'effectif (§64.5), même aux crans du défaut, donc elle compte. */
  function sameValue(o, a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      const norm = function (list) {
        return list.map(function (s) {
          s = String(s);
          const st = o.steps && Array.isArray(o.steps[s]) ? o.steps[s] : null;
          return s.indexOf(':') < 0 && st && st.length ? s + ':' + st[0] : s;
        }).sort();
      };
      const x = norm(a);
      const y = norm(b);
      return x.length === y.length && x.every(function (s, i) { return s === y[i]; });
    }
    return a === b;
  }
  function changedLine(id) {
    const st = byVid.get(id === null ? '' : id);
    const t = own.call(terrains, id) ? terrains[id] : null;
    const sz = t && t.size ? t.size : null;
    let n = 0;
    let size = false;
    if (st) st.touched.forEach(function (key) {
      if (!own.call(game.options, key)) return;
      if (sz && (key === sz.w || key === sz.h)) { size = true; return; }
      const o = optionFor(game.options[key], id);
      if (!sameValue(o, K.playedValue(game.options, st.values, key, id), o.default)) n += 1;
    });
    if (size) n += 1;
    return n ? n + (n > 1 ? ' réglages changés' : ' réglage changé') : 'Réglages du jeu';
  }

  function modeCards() {
    const lines = taxonomy.variantsOf(game);
    if (!lines.length) return null;
    const box = el('div', { class: 'evt-modes', role: 'group', 'aria-label': 'Mode à régler' });
    const draw = function () {
      box.replaceChildren.apply(box, lines.map(function (v) {
        const on = v.id === vid;
        const card = el('button', { class: 'evt-mode' + (on ? ' is-on' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', 'data-mode': v.id }, [
          artSrc('mode:' + v.id) ? el('img', { class: 'evt-mode__img', src: artSrc('mode:' + v.id), alt: '', width: '320', height: '180', loading: 'lazy' }) : null,
          el('span', { class: 'evt-mode__name', text: v.label }),
          // NOTE 2026-12-22 (2.13.2, S68) : la phrase que le mode déclare, comme sur l'écran et le téléphone.
          v.tagline ? el('span', { class: 'evt-mode__tag', text: v.tagline }) : null,
          el('span', { class: 'evt-mode__facts', text: [taxonomy.label('mode', v.mode), taxonomy.label('goal', v.goal)].filter(Boolean).join(' · ') }),
          el('span', { class: 'evt-mode__changed', 'data-changed': '', text: changedLine(v.id) }),
        ]);
        card.addEventListener('click', function () {
          enterMode(v.id);
          settle();
          draw();
          renderOptions();
          const again = box.querySelector('[data-mode="' + v.id + '"]');
          if (again) again.focus();
        });
        return card;
      }));
    };
    draw();
    return box;
  }

  /* ---------- Lien de la partie : QR du SDK (/sdk/host/qr.js) et lien à copier (/sdk/host/lien-qr.js, PROTOCOL §58) ---------- */
  function qrBox(url) {
    const generator = window.ArcadianQR;
    if (!generator || typeof generator.matrix !== 'function') return null;
    let rows;
    try {
      rows = generator.matrix(url);
    } catch (error) {
      console.error(error);
      return null;
    }
    const canvas = el('canvas', { width: rows.length, height: rows.length, role: 'img', 'aria-label': 'QR code du lien de la partie' });
    const c = canvas.getContext && canvas.getContext('2d');
    if (c) {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, rows.length, rows.length);
      c.fillStyle = '#000000';
      rows.forEach(function (row, y) { for (let x = 0; x < row.length; x++) if (row[x]) c.fillRect(x, y, 1, 1); });
    }
    return el('div', { class: 'share__qr' }, [canvas]);
  }

  function linkBox(url) {
    const box = el('div', { class: 'share__link' });
    const link = window.ArcadianJoinLink;
    if (link && typeof link.mount === 'function') link.mount(box, url, { label: 'Lien de la partie', title: 'Arcadian', buttonClass: 'btn' });
    else box.append(el('p', { class: 'share__url', text: url }));
    return box;
  }

  function shareBlock(event) {
    const url = String(window.ARCADIAN.SITE_URL).replace(/\/+$/, '') + '/play.html?e=' + encodeURIComponent(event.code);
    return el('div', { class: 'share', 'data-share': '' }, [
      el('div', {}, [
        el('h3', { class: 'share__title', text: 'Ta partie est prête' }),
        el('p', { class: 'share__text', text: '« ' + event.title + ' » : ouvre ce lien sur l’écran, le jour J.' }),
        el('div', { class: 'share__actions' }, [
          el('a', { class: 'btn btn--primary', href: url, text: 'Ouvrir la partie' }),
          el('span', { class: 'share__code' }, ['Code ', el('strong', { text: event.code })]),
        ]),
      ]),
      el('div', { class: 'share__side' }, [qrBox(url), linkBox(url)]),
    ]);
  }

  /* ---------- Envoi (PROTOCOL §64.5) : les seuls réglages touchés, mode par mode ---------- */
  /* Un set sans crans part en masque sur les choices du mode (vue optionFor, celle que l'écran juge), à crans en liste. */
  function wire(o, v) {
    if (o.type !== 'set' || (o.steps && Object.keys(o.steps).length) || !Array.isArray(v)) return v;
    return o.choices.reduce(function (mask, c, i) { return v.indexOf(c) >= 0 ? mask | (1 << i) : mask; }, 0);
  }

  /* Jeu à modes : { options: {}, byMode: { <mode>: { clé: valeur } } }, un mode sans geste absent (l'écran prend alors
     tous ses défauts) ; jeu sans modes : { options: { clé: valeur } }, le serveur complète par les défauts. Chaque valeur
     part telle que le jeu la recevra (playedValue : une valeur que whenValues cache devient la valeur jouée). */
  function chosenOptions() {
    const pack = function (id) {
      const st = byVid.get(id === null ? '' : id);
      const out = {};
      if (st) st.touched.forEach(function (key) {
        if (!own.call(game.options, key)) return;
        out[key] = wire(optionFor(game.options[key], id), K.playedValue(game.options, st.values, key, id));
      });
      return out;
    };
    const lines = taxonomy.variantsOf(game);
    if (!lines.length) return { options: pack(null) };
    const byMode = {};
    lines.forEach(function (v) {
      const p = pack(v.id);
      if (Object.keys(p).length) byMode[v.id] = p;
    });
    return { options: {}, byMode: byMode };
  }

  function loginUrl() {
    return '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
  }

  function loginNotice() {
    return el('p', { class: 'notice notice--error' }, ['Connecte-toi pour créer ton événement : tes réglages seront à refaire au retour. ',
      el('a', { href: loginUrl(), text: 'Se connecter' })]);
  }

  function step(n, title, kids) {
    return el('section', { class: 'card evt-step', 'aria-labelledby': 'evt-step-' + n }, [
      el('h2', { class: 'evt-step__title', id: 'evt-step-' + n }, [el('span', { class: 'evt-step__n', text: String(n) }), title])].concat(kids));
  }

  /* ---------- Page ---------- */
  function renderPage() {
    const api = window.ArcadianAPI;
    const lines = taxonomy.variantsOf(game);
    enterMode(lines.length ? lines[0].id : null);
    settle();
    const submitLabel = 'Créer le lien';
    const title = el('input', { id: 'event-title', class: 'input', type: 'text', required: true, maxlength: TITLE_MAX,
      /* Un nom fait uniquement d'espaces passerait `required` puis serait refusé par le serveur. */
      pattern: '.*\\S.*', title: 'Donne un nom à ton événement', placeholder: 'Soirée jeux du vendredi', autocomplete: 'off' });
    optionsBox = el('div', { class: 'evt-cats', 'data-options': '' });
    const submit = el('button', { class: 'btn btn--primary btn--lg', type: 'submit', text: submitLabel });
    const hint = el('p', { class: 'evt-submit__hint' }, api.session()
      ? ['Il s’ouvre partout, autant de fois que tu veux.']
      : ['Connexion requise. ', el('a', { href: loginUrl(), text: 'Se connecter' })]);
    const feedback = el('div', { class: 'evt-feedback', 'aria-live': 'polite' });
    const modes = modeCards();
    const form = el('form', { class: 'evt-form', novalidate: null }, [
      step(1, 'Nom', [el('label', { class: 'evt-label', for: 'event-title', text: 'Vu par tes invités' }), title]),
      modes && step(2, 'Mode', [el('p', { class: 'muted', text: 'Chaque mode garde ses réglages ; on le choisit le jour J.' }), modes]),
      step(modes ? 3 : 2, 'Réglages', [optionsBox]),
      el('div', { class: 'evt-submit' }, [submit, hint]),
      feedback,
    ]);
    form.addEventListener('submit', function (submitEvent) {
      submitEvent.preventDefault();
      /* Sans session, l'appel finirait en 401 : autant le dire tout de suite, sans aller-retour réseau. */
      if (!api.session()) return feedback.replaceChildren(loginNotice());
      if (!title.value.trim()) {
        feedback.replaceChildren(el('p', { class: 'notice notice--error', text: 'Donne un nom à ton événement.' }));
        return title.focus();
      }
      const body = Object.assign({ slug: game.slug, title: title.value.trim() }, chosenOptions());
      submit.disabled = true;
      submit.textContent = 'Création…';
      feedback.replaceChildren();
      /* Une écriture n'est jamais relancée (api.js) : la page attend d'abord que le serveur, peut-être rendormi, réponde. */
      api.wake()
        .then(function () { return api.post('/events', body); })
        .then(function (data) {
          const share = shareBlock(data.event);
          feedback.replaceChildren(share);
          share.scrollIntoView({ block: 'nearest' });
        }, function (error) {
          feedback.replaceChildren(error.status === 401 ? loginNotice() : el('p', { class: 'notice notice--error', text: error.message }));
        })
        .finally(function () {
          submit.disabled = false;
          submit.textContent = submitLabel;
        });
    });
    root.replaceChildren(
      el('a', { class: 'crumb', href: cards.gameUrl(game), text: '← ' + game.title }),
      el('header', { class: 'evt-hero' }, [
        artSrc('cover') ? el('img', { class: 'evt-hero__img', src: artSrc('cover'), alt: '', width: '320', height: '180' }) : null,
        el('div', {}, [
          el('p', { class: 'eyebrow', text: game.title }),
          el('h1', { class: 'title-xl', text: 'Organiser un événement' }),
          el('p', { class: 'lead', text: 'Règle le jeu, garde le lien, ouvre-le le jour J.' }),
        ]),
      ]),
      form);
    renderOptions();
    root.setAttribute('aria-busy', 'false');
  }

  function renderState(title, text, actions) {
    root.setAttribute('aria-busy', 'false');
    root.replaceChildren(el('div', { class: 'card state', role: 'alert' }, [
      el('h1', { class: 'state__title', text: title }), el('p', { class: 'state__text', text: text }),
      el('div', { class: 'state__actions' }, actions)]));
  }

  function load() {
    const catalog = el('a', { class: 'btn', href: '/games.html', text: 'Voir tous les jeux' });
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      return renderState('Quel jeu pour ton événement ?', 'Ouvre la fiche d’un jeu, puis « Organiser un événement ».', [catalog]);
    }
    // Le noyau (/sdk/kernel/kernel.js) lit les options : sans lui, aucune valeur ne serait juste.
    if (!K || typeof K.shownValues !== 'function' || typeof K.optionFor !== 'function') {
      return renderState('Réglages indisponibles', 'Le moteur des jeux ne s’est pas chargé : recharge la page.', [catalog]);
    }
    root.setAttribute('aria-busy', 'true');
    root.replaceChildren(el('p', { class: 'muted', text: 'Chargement des réglages du jeu…' }));
    Promise.all([cards.gameIndex(), Promise.resolve().then(function () { return window.ArcadianAPI.get('/games/' + encodeURIComponent(slug)); })])
      .then(function (both) {
        const entry = both[0] && own.call(both[0], slug) ? both[0][slug] : null;
        art = entry && entry.art && typeof entry.art === 'object' ? entry.art : {};
        // §64.5 : terrain.size de chaque mode, rangé par make-shots ; absent, la taille garde ses deux curseurs.
        terrains = entry && entry.terrain && typeof entry.terrain === 'object' && !Array.isArray(entry.terrain) ? entry.terrain : {};
        game = cards.withStatic(both[1].game, entry && entry.card ? Object.assign({}, entry.card, { slug: slug, official: true }) : null);
        game.options = both[1].game.options || {};
        renderPage();
      })
      .catch(function (error) {
        if (error && error.status === 404 && error.fromApi) return renderState('Jeu introuvable', 'Ce jeu n’existe pas, ou il n’est plus publié.', [catalog]);
        console.error(error);
        const retry = el('button', { class: 'btn btn--primary', type: 'button', text: 'Réessayer' });
        retry.addEventListener('click', load);
        renderState('Réglages indisponibles', 'Le serveur n’a pas répondu : les réglages et le lien de la partie attendent son retour.', [retry, catalog]);
      });
  }

  load();
})();
