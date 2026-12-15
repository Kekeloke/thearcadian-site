/* Arcadian — page d'accueil (web/index.html).
   Rôle : champ d'idée vers le Studio, démo du hero (vrais extraits de jeux, manette du téléphone accordée au jeu),
     mur d'images derrière la démo, section « Deux rythmes », étagère de jeux et icônes pixel des usages.
   Contrat : lit web/assets/games/index.json ({ <slug>: { shots, clip, card } }, PROTOCOL.md §8.4 ; `card` = GameCard
     du jeu officiel) ; la carte vient de window.ArcadianCards (game-card.js), les libellés et pictogrammes de
     window.ArcadianTaxonomy (taxonomy.js) ; l'API (GET /games?sort=popular) ne fait que mettre l'étagère à jour.
   Invariants : rien ne bouge avec prefers-reduced-motion (la démo attend un clic) ; aucune séquence n'est téléchargée
     avant d'être à l'écran ; aucun texte venu d'un fichier ou de l'API n'entre en HTML (textContent seulement) ;
     la page reste lisible si index.json ou l'API manquent.
   Testé par : aucune suite ; recette RC-8 de docs/RECETTES.md (largeur de / à 1366 et 390 px), dans Edge
     (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé). */
(function () {
  'use strict';

  const ASSETS = '/assets/games/';
  const INDEX_URL = ASSETS + 'index.json';
  const SHELF_SIZE = 6;
  /* Les images se chargent un peu avant d'entrer à l'écran, pour être prêtes quand on les voit. */
  const SIGHT_MARGIN = '200px 0px';
  const reducedMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = window.ArcadianTaxonomy;
  const cards = window.ArcadianCards;

  function byId(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function image(url, cls) {
    const img = el('img', cls);
    img.alt = '';
    img.width = 320;
    img.height = 180;
    img.decoding = 'async';
    img.loading = 'lazy';
    img.src = url;
    return img;
  }

  /* Une planche par adresse, partagée par la démo et les extraits : un second passage ne la retélécharge pas. */
  const sheets = new Map();
  function loadSheet(url) {
    if (!sheets.has(url)) {
      sheets.set(url, new Promise(function (resolve, reject) {
        const img = new Image();
        img.decoding = 'async';
        img.onload = function () { resolve(img); };
        img.onerror = function () { sheets.delete(url); reject(new Error('Séquence introuvable : ' + url)); };
        img.src = url;
      }));
    }
    return sheets.get(url);
  }

  /* ---------- Jeux officiels : web/assets/games/index.json ----------
     NOTE 2026-11 : `card` (le GameCard du jeu) est écrit par scripts/make-shots.js. Sans lui, le jeu sert encore à la démo
     (ses images existent) mais pas à l'étagère, qui a besoin d'un titre. */
  function assetMedia(slug, entry) {
    const base = ASSETS + encodeURIComponent(slug) + '/';
    const shots = [];
    for (let i = 1; i <= (Number(entry.shots) || 0); i++) shots.push(base + 'shot-' + i + '.png');
    const clip = entry.clip ? Object.assign({}, entry.clip, { url: base + 'clip.png' }) : null;
    return shots.length || clip ? { shots: shots, clip: clip } : null;
  }
  function gamesFromIndex(index) {
    return Object.keys(index || {}).map(function (slug) {
      const entry = index[slug] || {};
      const game = Object.assign({ official: true }, entry.card || {}, { slug: slug });
      if (!game.media) game.media = assetMedia(slug, entry);
      return game;
    });
  }
  const officialGames = fetch(INDEX_URL)
    .then(function (response) { if (!response.ok) throw new Error('index.json : ' + response.status); return response.json(); })
    .then(gamesFromIndex)
    .catch(function (error) { console.warn(error.message); return []; });

  /* Lecture d'un jeu à travers game-card.js : champ absent = « inconnu », jamais une erreur. */
  function mediaOf(game) { return cards ? cards.facts(game).media : null; }
  function modeOf(game) { return cards ? cards.facts(game).mode : 'realtime'; }
  function isFlat(game) { return Boolean(cards) && cards.facts(game).render === 'flat'; }
  function layoutOf(game) { return T && T.padOf(game.controls) ? game.controls : null; }

  /* ---------- Champ « Décris ton jeu » ---------- */
  function wireIdea() {
    const form = byId('idea-form');
    const input = byId('idea-input');
    if (!form || !input) return;
    form.addEventListener('submit', function (e) {
      input.value = input.value.trim();
      if (!input.value) { e.preventDefault(); input.reportValidity(); }
    });
    // Entrée envoie, comme dans un champ de discussion ; Maj+Entrée garde le saut de ligne.
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
    });
    for (const chip of document.querySelectorAll('#idea-chips .ideas__chip')) {
      chip.addEventListener('click', function () { input.value = chip.textContent; input.focus(); });
    }
  }

  /* ---------- Icônes pixel des cas d'usage ----------
     Les couleurs viennent de base.css pour que les icônes suivent la charte sans la recopier. */
  const ICONS = {
    bar: ['............', '..wwwwww....', '.wwwwwwww...', '.yyyyyyyy.ww', '.yyyyyyyyw.w', '.yyyyyyyy..w', '.yyyyyyyy..w', '.yyyyyyyyw.w', '.yyyyyyyy.ww', '.yyyyyyyy...', '.yyyyyyyy...', '..yyyyyy....'],
    cake: ['.....o......', '.....y......', '.....w......', '..pppppppp..', '.pppppppppp.', '.wwpwwpwwpw.', '.pppppppppp.', '.cccccccccc.', '.cccccccccc.', '.cccccccccc.', 'wwwwwwwwwwww', '............'],
    cup: ['............', '.yyyyyyyyyy.', 'y.yyyyyyyy.y', 'y.yyyyyyyy.y', 'y.yyyyyyyy.y', '.yyyyyyyyyy.', '...yyyyyy...', '....yyyy....', '.....yy.....', '.....yy.....', '...yyyyyy...', '..yyyyyyyy..'],
    crowd: ['............', '.gg..pp..cc.', '.gg..pp..cc.', 'ggggppppcccc', 'ggggppppcccc', '............', '.pp..cc..gg.', '.pp..cc..gg.', 'ppppccccgggg', 'ppppccccgggg', '............', '............'],
  };
  function drawUseIcons() {
    const css = getComputedStyle(document.documentElement);
    const token = function (name) { return css.getPropertyValue(name).trim() || '#ffffff'; };
    const keys = { p: token('--pink'), c: token('--cyan'), g: token('--green'), y: token('--yellow'), o: token('--orange'), w: token('--text') };
    for (const canvas of document.querySelectorAll('canvas[data-sprite]')) {
      const rows = ICONS[canvas.getAttribute('data-sprite')];
      if (!rows) continue;
      const ctx = canvas.getContext('2d');
      rows.forEach(function (row, y) {
        for (let x = 0; x < row.length; x++) if (keys[row[x]]) { ctx.fillStyle = keys[row[x]]; ctx.fillRect(x, y, 1, 1); }
      });
    }
  }

  /* ---------- Manette du téléphone de la démo ----------
     Gestes simulés, les mêmes à chaque passage : la démo montre la forme de la manette du jeu affiché, pas les vraies
     entrées de l'extrait (une séquence ne les contient pas). */
  const GESTURE_S = 0.42;
  const KNOB_REACH = 55;
  const DIRS = ['up', 'right', 'down', 'left'];
  const BUTTONS = ['a', 'b', 'c', 'd'];
  const DEFAULT_LAYOUT = 'stick+a';

  /* Hasard fixe tiré d'un entier : le geste n vaut toujours la même chose. */
  function noise(n) {
    let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  function gesture(family, t) {
    const step = Math.floor(t / GESTURE_S);
    const phase = t / GESTURE_S - step;
    const roll = noise(step);
    const g = { d: '', b: '', kx: 0, ky: 0 };
    if (family === 'stick') {
      g.kx = Math.cos(t * 1.9) * 0.8;
      g.ky = Math.sin(t * 2.7) * 0.6;
      if (step % 4 === 3 && phase < 0.5) g.b = 'a';
    } else if (family === 'dpad') {
      if (phase < 0.8) g.d = DIRS[Math.floor(roll * DIRS.length)];
      if (step % 5 === 4 && phase < 0.5) g.b = 'a';
    } else if (family === 'lr') {
      if (phase < 0.85) g.d = roll < 0.5 ? 'left' : 'right';
      if (step % 4 === 2 && phase < 0.5) g.b = 'a';
    } else if (family === 'tap') {
      if ((t * 5) % 1 < 0.45) g.b = 'a';
    } else if (family === 'abcd') {
      if (step % 2 === 0 && phase < 0.6) g.b = BUTTONS[Math.floor(roll * BUTTONS.length)];
    } else if (family === 'ab') {
      if (step % 2 === 0 && phase < 0.6) g.b = roll < 0.5 ? 'a' : 'b';
    }
    return g;
  }

  function phonePad() {
    const pad = byId('phone-pad');
    const msg = byId('phone-msg');
    const knob = byId('phone-knob');
    if (!pad) return { set: function () {}, pose: function () {} };
    let family = pad.dataset.pad;
    let shown = '';
    function pose(t) {
      const g = gesture(family, t);
      const key = g.d + '|' + g.b + '|' + Math.round(g.kx * 20) + ',' + Math.round(g.ky * 20);
      if (key === shown) return;
      shown = key;
      for (const node of pad.querySelectorAll('[data-d]')) node.classList.toggle('is-down', node.dataset.d === g.d);
      for (const node of pad.querySelectorAll('[data-b]')) node.classList.toggle('is-down', g.b === node.dataset.b);
      if (knob) knob.style.transform = 'translate(' + Math.round(g.kx * KNOB_REACH) + '%,' + Math.round(g.ky * KNOB_REACH) + '%)';
    }
    function set(layout) {
      const chosen = layout || DEFAULT_LAYOUT;
      family = T ? T.padOf(chosen) : 'stick';
      pad.dataset.pad = family;
      /* NOTE 2026-11 (v1.6) : la manette ab n'a pas encore de bloc à elle dans landing.css ; sans data-btns, la démo
         montrait un téléphone vide. Ses deux boutons sont alors ceux de la rangée A et B. */
      pad.dataset.btns = family === 'ab' ? 'ab' : (chosen.split('+')[1] || '');
      if (msg) msg.textContent = T ? T.label('pad', family) : '';
      shown = '';
      pose(0);
    }
    return { set: set, pose: pose };
  }

  /* ---------- Démo du hero : de vrais extraits, enchaînés ----------
     Chaque jeu passe HERO_LOOPS fois sa séquence (PROTOCOL.md §8.4 : 24 images à 15 par seconde), puis le suivant.
     Deux jeux voisins n'ont jamais la même famille de manettes : le téléphone change de forme sous les yeux. */
  const HERO_LOOPS = 2;
  /* shot-2 (40 % de la manche) : la partie est lancée et le plateau est plein. */
  const HERO_STILL = 1;
  const FRAME_CAP_S = 0.1;

  function familyOf(game) {
    const layout = layoutOf(game);
    return layout ? T.padOf(layout) : '';
  }
  function heroOrder(games) {
    const rest = games.slice();
    const out = [];
    while (rest.length) {
      const last = out.length ? familyOf(out[out.length - 1]) : null;
      const next = rest.findIndex(function (game) { return familyOf(game) !== last; });
      out.push(rest.splice(next < 0 ? 0 : next, 1)[0]);
    }
    return out;
  }

  function heroDemo(games) {
    const canvas = byId('demo-canvas');
    const still = byId('demo-still');
    const tag = byId('demo-game');
    const toggle = byId('demo-toggle');
    const list = heroList(games);
    if (!canvas || !still || !tag || !list.length) { if (toggle) toggle.hidden = true; return; }
    const ctx = canvas.getContext('2d');
    const pad = phonePad();
    let current = 0, clip = null, sheet = null, loading = null, elapsed = 0, shown = -1, frameId = 0, last = 0;
    let paused = reducedMotion, onScreen = true;

    function show(index) {
      current = index % list.length;
      const game = list[current];
      const media = mediaOf(game);
      clip = media.clip;
      sheet = null;
      elapsed = 0;
      shown = -1;
      if (media.shots.length) { still.src = media.shots[Math.min(HERO_STILL, media.shots.length - 1)]; still.hidden = false; }
      tag.textContent = game.title || '';
      tag.hidden = !game.title;
      // NOTE 2026-12 : un jeu en rendu plat se montre lissé, comme sur sa carte (market.css), jamais en gros pixels.
      still.parentNode.classList.toggle('is-flat', isFlat(game));
      pad.set(layoutOf(game));
      canvas.classList.add('is-swapping');
    }
    /* La planche ne se charge que pendant la lecture ; celle du jeu suivant juste après, pour un enchaînement sans trou. */
    function ensureSheet() {
      const wanted = clip;
      if (sheet || loading === wanted) return;
      loading = wanted;
      loadSheet(wanted.url).then(function (img) {
        if (clip !== wanted) return;
        sheet = img;
        canvas.width = wanted.w;
        canvas.height = wanted.h;
        shown = -1;
        paint();
        canvas.classList.remove('is-swapping');
        loadSheet(mediaOf(list[(current + 1) % list.length]).clip.url).catch(function () {});
      }, function (error) { console.warn(error.message); });
    }
    function paint() {
      const index = Math.floor(elapsed * clip.fps) % clip.frames;
      if (!sheet || index === shown) return;
      shown = index;
      ctx.drawImage(sheet, (index % clip.cols) * clip.w, Math.floor(index / clip.cols) * clip.h, clip.w, clip.h, 0, 0, clip.w, clip.h);
    }
    function tick(now) {
      frameId = requestAnimationFrame(tick);
      elapsed += Math.min(FRAME_CAP_S, (now - last) / 1000);
      last = now;
      if (elapsed >= (clip.frames / clip.fps) * HERO_LOOPS) { show(current + 1); ensureSheet(); return; }
      paint();
      pad.pose(elapsed);
    }
    /* Ne tourne qu'à l'écran, onglet visible et sans pause demandée ; en mouvement réduit, elle attend un clic. */
    function refresh() {
      const want = !paused && onScreen && !document.hidden;
      if (want && !frameId) { last = performance.now(); ensureSheet(); frameId = requestAnimationFrame(tick); }
      if (!want && frameId) { cancelAnimationFrame(frameId); frameId = 0; }
      if (toggle) toggle.textContent = paused ? 'Lancer la démo' : 'Mettre en pause';
    }

    show(0);
    if (toggle) toggle.addEventListener('click', function () { paused = !paused; refresh(); });
    document.addEventListener('visibilitychange', refresh);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { onScreen = entries[entries.length - 1].isIntersecting; refresh(); }, { threshold: 0.05 })
        .observe(canvas);
    }
    refresh();
  }

  /* ---------- Mur d'images derrière la démo ----------
     Grand écran seulement : sur téléphone il ne se verrait pas et coûterait des téléchargements. Les tuiles reprennent
     le fondu des cartes (.shots de market.css : 4 images de 3 s), décalé d'une tuile à l'autre. */
  const WALL_QUERY = '(min-width: 980px)';
  const WALL_TILES = 12;
  const WALL_CYCLE_S = 12;
  const WALL_OFFSET_S = 1.7;
  /* Pas premier avec le nombre de jeux officiels : deux tuiles voisines ne montrent presque jamais le même jeu. */
  const WALL_STRIDE = 5;

  function shotsTile(shots, index) {
    const layer = el('div', 'shots' + (shots.length === 4 ? '' : ' shots--still'));
    layer.style.setProperty('--offset', (-((index * WALL_OFFSET_S) % WALL_CYCLE_S)).toFixed(2) + 's');
    shots.forEach(function (url, i) {
      const img = image(url, 'shot');
      img.style.setProperty('--i', String(i));
      layer.append(img);
    });
    const tile = el('div', 'wall__tile');
    tile.append(layer);
    return tile;
  }
  function fillWall(games) {
    const wall = byId('hero-wall');
    const withShots = games.filter(function (game) { const media = mediaOf(game); return media && media.shots.length; });
    if (!wall || !withShots.length || !window.matchMedia) return;
    const query = window.matchMedia(WALL_QUERY);
    function build() {
      if (!query.matches || wall.childElementCount) return;
      for (let i = 0; i < WALL_TILES; i++) wall.append(shotsTile(mediaOf(withShots[(i * WALL_STRIDE) % withShots.length]).shots, i));
    }
    build();
    if (query.addEventListener) query.addEventListener('change', build);
  }

  /* ---------- « Ton téléphone fait trois choses » : le vrai jeu dans le téléphone en miroir ----------
     Le téléphone dessiné dans index.html porte un joystick et un bouton A : le jeu affiché doit se jouer ainsi. */
  const MIRROR_LAYOUT = 'stick+a';
  function fillMirror(games) {
    for (const slot of document.querySelectorAll('[data-shot]')) {
      const n = Number(slot.dataset.shot) - 1;
      const fits = games.filter(function (game) { const media = mediaOf(game); return media && media.shots.length > n; });
      const same = fits.filter(function (game) { return layoutOf(game) === MIRROR_LAYOUT; });
      const game = same[same.length - 1] || fits[0];
      if (game) slot.replaceChildren(image(mediaOf(game).shots[n], ''));
    }
  }

  /* ---------- « Deux rythmes » : un vrai extrait par mode, et les jeux du catalogue dans ce mode ---------- */
  const PACE_LISTED = 4;
  function paceChips(list, mode) {
    if (!list || !T) return;
    const chip = el('li', 'chip chip--' + mode);
    chip.innerHTML = T.icon('mode', mode); // constantes de taxonomy.js, jamais une donnée
    chip.append(el('span', '', T.label('mode', mode)));
    list.replaceChildren(chip);
  }
  function gameLink(game) {
    const link = el('a', '', game.title);
    link.href = cards.gameUrl(game);
    return link;
  }
  /* `listed` : les jeux qui ont un titre à citer ; `count` : tous les jeux du mode, même sans fiche dans index.json. */
  function paceGames(box, listed, count) {
    if (!box) return;
    if (!listed.length) {
      if (count) { box.replaceChildren(); return; }
      // NOTE 2026-11 : aucune IA n'écrit encore de jeu ; le Studio en démonstration assemble des gabarits.
      const studio = el('a', '', 'le Studio (démonstration)');
      studio.href = '/studio.html';
      box.replaceChildren('Pas encore de jeu officiel à ce rythme : ', studio, ' peut assembler un jeu à ce rythme.');
      return;
    }
    box.replaceChildren('Dans le catalogue : ');
    listed.slice(0, PACE_LISTED).forEach(function (game, i) { if (i) box.append(', '); box.append(gameLink(game)); });
    const more = count - Math.min(PACE_LISTED, listed.length);
    box.append(more > 0 ? ' et ' + (more > 1 ? more + ' autres.' : 'un autre.') : '.');
  }
  /* La planche n'est téléchargée qu'à la première lecture, quand l'extrait entre à l'écran (clipPlayer de game-card.js). */
  function paceScreen(screen, game) {
    const media = mediaOf(game);
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const still = media.shots.length ? image(media.shots[Math.min(HERO_STILL, media.shots.length - 1)], '') : null;
    screen.replaceChildren.apply(screen, [still, canvas, game.title && el('span', 'pace__tag', game.title)].filter(Boolean));
    screen.classList.toggle('is-flat', isFlat(game));
    if (reducedMotion || !('IntersectionObserver' in window)) return;
    const player = cards.clipPlayer(canvas, media.clip);
    new IntersectionObserver(function (entries) {
      if (entries[entries.length - 1].isIntersecting) player.play(); else player.stop();
    }, { threshold: 0.25 }).observe(screen);
  }
  function hasClip(game) {
    const media = mediaOf(game);
    return Boolean(media && media.clip);
  }
  /* Ordre de la démo du hero. Le temps réel l'ouvre : en 1,6 s d'extrait, un tour de jeu au tour par tour bouge à peine. */
  function heroList(games) {
    const realtimeFirst = games.filter(hasClip).sort(function (a, b) { return (modeOf(a) === 'turns') - (modeOf(b) === 'turns'); });
    return heroOrder(realtimeFirst);
  }
  /* Les deux premiers jeux de la démo sont à l'écran en même temps que cette section : elle en montre d'autres. */
  const HERO_SHOWN_FIRST = 2;
  function fillRhythm(games) {
    const opening = heroList(games).slice(0, HERO_SHOWN_FIRST);
    for (const panel of document.querySelectorAll('.pace[data-mode]')) {
      const mode = panel.dataset.mode;
      const inMode = games.filter(function (game) { return modeOf(game) === mode; });
      paceChips(panel.querySelector('[data-pace-chip]'), mode);
      paceGames(panel.querySelector('[data-pace-games]'), inMode.filter(function (game) { return game.title; }), inMode.length);
      const withClip = inMode.filter(hasClip);
      const pick = withClip.find(function (game) { return opening.indexOf(game) < 0; }) || withClip[0];
      if (pick && cards) paceScreen(panel.querySelector('[data-pace-screen]'), pick);
    }
  }

  /* ---------- Étagère : les jeux officiels tout de suite, l'API ensuite ----------
     NOTE 2026-11 : les cartes officielles viennent d'index.json, sans attendre l'API. Pendant le réveil du serveur, api.js
     relance la lecture jusqu'à 90 s et chrome.js affiche son bandeau : l'étagère reste pleine pendant ce temps, et le repli
     « catalogue injoignable » n'apparaît que si rien n'a pu s'afficher. */
  const grid = byId('games-grid');
  const gridStatus = byId('games-status');

  /* Un lecteur d'écran n'a pas à relire six fiches : il annonce seulement l'issue du chargement. */
  function settle(message) {
    grid.setAttribute('aria-busy', 'false');
    if (gridStatus) gridStatus.textContent = message;
  }
  function shelfShow(games) {
    // Les jeux mis en avant (game-card.js, NEW_UNTIL) ouvrent l'étagère, quel que soit le tri reçu.
    const list = cards.newFirst(games.filter(function (game) { return game && game.slug && game.title; })).slice(0, SHELF_SIZE);
    if (!list.length) return false;
    cards.release(grid);
    grid.replaceChildren.apply(grid, list.map(function (game, index) { return cards.card(game, { index: index, heading: 'h3' }); }));
    settle(list.length > 1 ? list.length + ' jeux affichés.' : 'Un jeu affiché.');
    return true;
  }
  function shelfNotice(title, text, retry) {
    const box = el('div', 'shelf__empty');
    box.append(el('h3', '', title), el('p', '', text));
    const actions = el('div', 'shelf__actions');
    const create = el('a', 'btn btn--primary', 'Créer mon jeu');
    create.href = '/studio.html';
    actions.append(create);
    if (retry) {
      const again = el('button', 'btn', 'Réessayer');
      again.type = 'button';
      again.addEventListener('click', retry);
      actions.append(again);
    }
    box.append(actions);
    grid.replaceChildren(box);
    settle(title + '.');
  }
  /* Les deux rythmes alternent sur l'étagère, avant comme après la réponse de l'API : on voit d'emblée qu'il y a les deux.
     Le tri de l'API (les plus joués d'abord) est gardé à l'intérieur de chaque rythme. */
  function alternateModes(games) {
    const realtime = games.filter(function (game) { return modeOf(game) !== 'turns'; });
    const turns = games.filter(function (game) { return modeOf(game) === 'turns'; });
    const out = [];
    for (let i = 0; i < Math.max(realtime.length, turns.length); i++) out.push(realtime[i], turns[i]);
    return out.filter(Boolean);
  }
  function loadShelf(official) {
    if (!grid || !cards) return;
    const hasOfficial = shelfShow(alternateModes(official));
    const api = window.ArcadianAPI;
    const offline = function () {
      if (!hasOfficial) shelfNotice('Le catalogue ne répond pas', 'Impossible de charger les jeux pour le moment. Réessaie dans un instant, ou crée le tien sans attendre.', function () { loadShelf(official); });
    };
    if (!api) { offline(); return; }
    api.get('/games?sort=popular').then(function (data) {
      const games = data && Array.isArray(data.games) ? data.games : [];
      if (!shelfShow(alternateModes(games)) && !hasOfficial) shelfNotice('Aucun jeu publié pour l’instant', 'Le catalogue attend son premier jeu. Il peut être le tien.', null);
    }).catch(offline);
  }

  /* ---------- Démarrage ---------- */
  /* Une section en panne ne doit pas emporter les autres. */
  function safely(step, games) {
    try { step(games); } catch (error) { console.error(error); }
  }
  wireIdea();
  drawUseIcons();
  officialGames.then(function (games) {
    [heroDemo, fillWall, fillMirror, fillRhythm, loadShelf].forEach(function (step) { safely(step, games); });
  });
})();
