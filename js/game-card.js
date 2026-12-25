/* Arcadian — carte de jeu partagée : window.ArcadianCards.
   Rôle : fabriquer la carte d'un jeu, la même au catalogue (games.js) et sur la page d'accueil (landing.js),
     et fournir à la fiche (game.js) le vocabulaire, les pictogrammes, la vignette générée et le lecteur de séquence.
   Contrat : entrée = un GameCard (PROTOCOL.md §5, §8.3, §9.2), venu de l'API ou de l'index statique des jeux officiels
     (web/assets/games/index.json, champ card) ; sortie = des nœuds DOM ; refresh(node, game) complète sur place une
     carte déjà affichée. Libellés et pictogrammes : window.ArcadianTaxonomy (web/js/taxonomy.js, chargé avant).
     Aperçus selon PROTOCOL.md §8.4 : media.shots (4 images fixes) défilent en fondu, media.clip (planche cols × rows,
     frames, fps) se joue au survol. phoneScreen vrai : pastille « Écran secret » sur la vignette. Étiquettes et mode
     selon PROTOCOL.md §10.4 : deux étiquettes au plus en puces, mode mixed affiché « Mixte » avec sa durée de tour.
     Formats et buts selon PROTOCOL.md §11.3 : puces Format (« Aventure · 4 niveaux ») et But en tête (sur une carte,
     seulement hors manche et hors chacun pour soi ; toujours avec factChips(game, { full: true })), puce « Record »
     pour un jeu de survie qui en a un, posée sur place par syncRecord ; facts() rend aussi format, goal, stages, style,
     music et record. Jeux mis en avant (NEW_UNTIL) : pastille « Nouveau » sur la carte ; isNew(game) et
     newFirst(games), qui les fait passer devant, servent au catalogue et à l'accueil.
   Invariants : un champ absent (genres, tags, genre, mode, turnSeconds, media, phoneScreen, plays, format, goal, stages,
     style, music, record) vaut « inconnu » ou la valeur d'avant la v1.4 (manche, chacun pour soi), jamais une
     erreur ; aucun texte de l'API n'entre en HTML (textContent seulement) ; rien ne bouge hors écran ni avec
     prefers-reduced-motion ; une planche n'est téléchargée qu'à la première lecture.
   Testé par : scripts/test-api.js (catalogue et fiche) et scripts/test-wake.js (catalogue pendant le réveil). */
(function () {
  'use strict';

  /* NOTE 2026-11 : libellés et pictogrammes viennent de web/js/taxonomy.js (chargé avant), seule source du site.
     Les tables ci-dessous n'en sont que des vues { id: libellé }, gardées parce que d'autres pages les lisent. */
  const taxonomy = window.ArcadianTaxonomy || missingTaxonomy();
  /* Page qui n'a pas chargé taxonomy.js : les cartes s'affichent sans libellés plutôt que de casser toute la page. */
  function missingTaxonomy() {
    console.warn('web/js/taxonomy.js doit être chargé avant game-card.js : cartes sans libellés.');
    const none = function () { return ''; };
    return {
      modes: [], genres: [], pads: [], layouts: [], players: [], phones: [], label: none, hint: none, icon: none,
      padOf: function () { return null; }, fitsPlayers: function () { return false; }, phoneOf: function () { return 'pad'; },
      genresOf: function () { return []; }, tagsOf: function () { return []; }, hasGenre: function () { return false; },
      labels: function () { return []; }, turnLabel: none, modeLabel: none,
      formats: [], goals: [], styles: [], musics: [], envies: [], DEFAULTS: { format: 'round', goal: 'versus', style: 'neon' },
      formatOf: function () { return 'round'; }, goalOf: function () { return 'versus'; },
      styleOf: function () { return 'neon'; }, musicOf: none, stagesOf: function () { return null; },
      formatLabel: none, recordOf: function () { return null; }, recordLabel: none,
      renders: [], roundsOf: function () { return null; }, variantsOf: function () { return []; }, variantsLabel: none,
      renderOf: function () { return 'pixel'; },
    };
  }
  function labelsOf(list) {
    const labels = {};
    for (const entry of list) labels[entry.id] = entry.label;
    return Object.freeze(labels);
  }
  const MODE_LABELS = labelsOf(taxonomy.modes);
  const GENRE_LABELS = labelsOf(taxonomy.genres);
  /* Familles de manettes : le premier mot de `controls` (SPEC.md §5), sans les boutons ajoutés. */
  const FAMILY_LABELS = labelsOf(taxonomy.pads);
  /* Les onze dispositions de SPEC.md §5 (v1.6 : ab) ; la clé est la valeur exacte de `controls`, celle qu'attend GET /games?controls=. */
  const CONTROL_LABELS = labelsOf(taxonomy.layouts);

  /* Défilement des images fixes : la durée d'une image est reprise par market.css (animation shot-cycle). */
  const SHOT_COUNT = 4;
  const SHOT_SECONDS = 3;
  /* Décalage d'une carte à la suivante : premier avec la durée d'une image, pour que deux voisines ne changent jamais ensemble. */
  const CARD_OFFSET_SECONDS = 1.3;
  /* Au doigt, il n'y a pas de « fin de survol » : la séquence fait deux tours puis s'arrête. */
  const TOUCH_LOOPS = 2;
  /* Les images se chargent un peu avant d'entrer à l'écran, pour être prêtes quand on les voit. */
  const SIGHT_MARGIN = '200px 0px';

  /* Teintes néon de SPEC.md §7, rangées dans l'ordre du cercle chromatique : deux voisines se ressemblent,
     ce qui permet de tirer une seconde couleur toujours bien distincte de la première. */
  const NEON = ['#ff6b35', '#ffd700', '#39ff14', '#00f5ff', '#2d7dff', '#9945ff', '#ff2d75'];
  const BG = '#0a0a12';
  const THUMB_W = 320;
  const THUMB_H = 180;

  function el(tag, props, kids) {
    const node = document.createElement(tag);
    for (const key in props || {}) {
      const value = props[key];
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids || []) if (kid) node.append(kid);
    return node;
  }

  /* FNV-1a puis mulberry32 : la même fiche donne toujours la même vignette, sur tous les navigateurs. */
  function hash32(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
  function seededRandom(seed) {
    let t = seed >>> 0;
    return function () {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sceneGrid(c, rand, main, second) {
    const cx = 160, cy = 90, r = 60;
    c.fillStyle = second;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = BG;
    for (let i = 0; i < 6; i++) c.fillRect(cx - r, cy + 4 + i * 9, r * 2, 2 + i);
    c.fillRect(0, 126, THUMB_W, 54);
    c.strokeStyle = main;
    c.lineWidth = 1;
    c.globalAlpha = 0.75;
    c.beginPath();
    for (let i = 0; i <= 6; i++) {
      const y = 126 + Math.pow(i / 6, 1.8) * 54;
      c.moveTo(0, y);
      c.lineTo(THUMB_W, y);
    }
    for (let i = -9; i <= 9; i++) {
      c.moveTo(160 + i * 16, 126);
      c.lineTo(160 + i * 62, 180);
    }
    c.stroke();
  }

  function sceneStars(c, rand, main, second) {
    for (let i = 0; i < 80; i++) {
      const size = rand() < 0.15 ? 2 : 1;
      c.globalAlpha = 0.3 + rand() * 0.7;
      c.fillStyle = rand() < 0.2 ? second : '#ffffff';
      c.fillRect(Math.floor(rand() * THUMB_W), Math.floor(rand() * THUMB_H), size, size);
    }
    const px = rand() < 0.5 ? 54 : 266;
    const py = 44 + rand() * 24;
    c.globalAlpha = 1;
    c.fillStyle = second;
    c.beginPath();
    c.arc(px, py, 20, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = main;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(px, py, 36, 8, -0.35, 0, Math.PI * 2);
    c.stroke();
  }

  function sceneMaze(c, rand, main, second) {
    const tile = 20;
    c.lineWidth = 1;
    for (let y = 0; y < THUMB_H; y += tile) {
      for (let x = 0; x < THUMB_W; x += tile) {
        const roll = rand();
        if (roll < 0.3) {
          c.globalAlpha = 0.55;
          c.strokeStyle = second;
          c.strokeRect(x + 2.5, y + 2.5, tile - 5, tile - 5);
        } else if (roll < 0.4) {
          c.globalAlpha = 0.28;
          c.fillStyle = main;
          c.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        } else if (roll < 0.47) {
          c.globalAlpha = 0.9;
          c.fillStyle = '#ffd700';
          c.fillRect(x + 8, y + 8, 4, 4);
        }
      }
    }
  }

  function sceneWaves(c, rand, main, second) {
    c.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      const base = 26 + k * 27;
      const amp = 5 + rand() * 11;
      const freq = 0.02 + rand() * 0.03;
      const phase = rand() * Math.PI * 2;
      c.strokeStyle = k % 2 ? second : main;
      c.globalAlpha = 0.35 + rand() * 0.4;
      c.beginPath();
      /* Pas de 8 px : la courbe reste anguleuse, dans l'esprit pixel. */
      for (let x = 0; x <= THUMB_W; x += 8) {
        const y = Math.round(base + Math.sin(x * freq + phase) * amp);
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
  }

  function sceneTunnel(c, rand, main, second) {
    const grow = 38 + rand() * 12;
    c.lineWidth = 2;
    for (let i = 1; i < 8; i++) {
      const w = i * grow;
      const h = w * 0.56;
      c.strokeStyle = i % 2 ? second : main;
      c.globalAlpha = 0.2 + i * 0.09;
      c.strokeRect(160 - w / 2, 96 - h / 2, w, h);
    }
    c.globalAlpha = 0.3;
    c.strokeStyle = main;
    c.lineWidth = 1;
    c.beginPath();
    for (const [x, y] of [[0, 0], [THUMB_W, 0], [0, THUMB_H], [THUMB_W, THUMB_H]]) {
      c.moveTo(x, y);
      c.lineTo(160, 96);
    }
    c.stroke();
  }

  function sceneSkyline(c, rand, main, second) {
    const step = 20;
    for (let x = 0; x < THUMB_W; x += step) {
      const height = 28 + Math.floor(rand() * 72);
      const top = THUMB_H - height;
      c.globalAlpha = 0.7;
      c.fillStyle = second;
      c.fillRect(x + 1, top, step - 2, height);
      c.globalAlpha = 1;
      c.fillStyle = BG;
      c.fillRect(x + 2, top + 1, step - 4, height);
      c.fillStyle = main;
      for (let y = top + 5; y < THUMB_H - 5; y += 8) {
        if (rand() < 0.4) c.fillRect(x + 5, y, 3, 3);
        if (rand() < 0.4) c.fillRect(x + 12, y, 3, 3);
      }
    }
  }

  const SCENES = [sceneGrid, sceneStars, sceneMaze, sceneWaves, sceneTunnel, sceneSkyline];

  /* Mascotte symétrique tirée de la graine, façon envahisseur d'arcade : c'est elle qui rend chaque jeu reconnaissable. */
  function drawMascot(c, rand, color, x0, y0, cell, blur) {
    const size = 7;
    const rows = [];
    for (let y = 0; y < size; y++) {
      const half = [];
      for (let x = 0; x < 4; x++) half.push(rand() < 0.55);
      rows.push(half);
    }
    /* Lignes 2 et 3 pleines : silhouette toujours lisible, et de la place pour les yeux. */
    for (const y of [2, 3]) for (let x = 1; x < 4; x++) rows[y][x] = true;
    const cells = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) if (rows[y][x < 4 ? x : size - 1 - x]) cells.push([x0 + x * cell, y0 + y * cell]);
    }
    const edge = Math.max(1, Math.round(cell / 4));
    c.globalAlpha = 1;
    c.fillStyle = BG;
    for (const [x, y] of cells) c.fillRect(x - edge, y - edge, cell + 2 * edge, cell + 2 * edge);
    c.shadowColor = color;
    c.shadowBlur = blur;
    c.fillStyle = color;
    for (const [x, y] of cells) c.fillRect(x, y, cell, cell);
    c.shadowBlur = 0;
    c.fillStyle = BG;
    const eye = cell / 2;
    c.fillRect(x0 + 2 * cell + eye / 2, y0 + 2 * cell + eye / 2, eye, eye);
    c.fillRect(x0 + 4 * cell + eye / 2, y0 + 2 * cell + eye / 2, eye, eye);
  }

  /* `scale` = pixels réels par pixel logique : 2 suffit pour une carte, la couverture d'une fiche en demande 4. */
  function drawThumb(canvas, game, scale) {
    const rand = seededRandom(hash32((game.slug || '') + '|' + (game.title || '')));
    canvas.width = THUMB_W * scale;
    canvas.height = THUMB_H * scale;
    const c = canvas.getContext('2d');
    c.scale(scale, scale);
    const pick = Math.floor(rand() * NEON.length);
    const main = NEON[pick];
    const second = NEON[(pick + 2 + Math.floor(rand() * 3)) % NEON.length];
    c.fillStyle = BG;
    c.fillRect(0, 0, THUMB_W, THUMB_H);
    const halo = c.createRadialGradient(160, 20, 10, 160, 20, 200);
    halo.addColorStop(0, main);
    halo.addColorStop(1, 'rgba(10, 10, 18, 0)');
    c.globalAlpha = 0.22;
    c.fillStyle = halo;
    c.fillRect(0, 0, THUMB_W, THUMB_H);
    c.globalAlpha = 1;
    c.save();
    SCENES[Math.floor(rand() * SCENES.length)](c, rand, main, second);
    c.restore();
    drawMascot(c, rand, main, 118, 56, 12, 8 * scale);
    const shade = c.createRadialGradient(160, 90, 70, 160, 90, 200);
    shade.addColorStop(0, 'rgba(10, 10, 18, 0)');
    shade.addColorStop(1, 'rgba(10, 10, 18, 0.8)');
    c.fillStyle = shade;
    c.fillRect(0, 0, THUMB_W, THUMB_H);
  }

  /* Visage des états vide et erreur (« Aucun jeu trouvé », « Jeu introuvable »).
     NOTE 2026-12 (2.13.1, S1, AV-22) : l'envahisseur dessiné en pavés, au cyan de l'ancienne charte, faisait du pixel
     art sur le site ; c'est depuis la 2.14.0 l'un des Skins mignons d'Arcadian (sdk/kernel/skins.js, paire id-couleur),
     tiré de la graine pour qu'un même état montre toujours le même. `color` est gardé pour les appels d'avant, sans effet. */
  const FACES = ['bobine-0', 'crapouille-9', 'cepe-1', 'piaf-2', 'gambette-5', 'nimbus-7'];
  function stateIcon(seedText) {
    const face = FACES[hash32(String(seedText || '')) % FACES.length];
    return el('img', { class: 'state__icon', src: '/assets/skins/' + face + '.png', width: 84, height: 84,
      alt: '', 'aria-hidden': 'true', decoding: 'async' });
  }

  function controlsLabel(controls) {
    return CONTROL_LABELS[controls] || String(controls || 'Manette');
  }

  function playersLabel(players) {
    if (!players) return '';
    if (players.teams) return 'Mode foule, ' + players.teams + ' équipes';
    if (players.min === players.max) return players.min + (players.min > 1 ? ' joueurs' : ' joueur');
    return players.min + ' à ' + players.max + ' joueurs';
  }

  // Effectif d'un jeu à modes : du plus petit minimum au plus grand maximum, comme sa fiche (playersAll, make-pages.js).
  function playersAll(game) {
    const modes = modesOf(game);
    if (!modes.length) return game.players;
    return {
      min: Math.min.apply(null, modes.map(function (v) { return v.players.min; })),
      max: Math.max.apply(null, modes.map(function (v) { return v.players.max; })),
    };
  }

  function durationLabel(seconds) {
    const total = Math.round(Number(seconds) || 0);
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    if (!minutes) return rest + ' s';
    return minutes + ' min' + (rest ? ' ' + String(rest).padStart(2, '0') : '');
  }

  const COMPACT = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });
  /* Compteur inconnu (carte lue dans l'index statique, avant la réponse de l'API) : rien plutôt qu'un faux « Nouveau ». */
  /* NOTE 2026-11 : un jeu officiel n'est jamais « Nouveau » (relecture du site) : à zéro partie, il ne dit rien. */
  function playsLabel(plays, official) {
    if (plays === undefined || plays === null) return '';
    const n = Number(plays) || 0;
    if (n === 0) return official ? '' : 'Nouveau';
    return COMPACT.format(n) + (n > 1 ? ' parties' : ' partie');
  }

  function authorName(game) {
    return (game.author && game.author.name) || 'Anonyme';
  }

  /* Sans author (carte de l'index statique), rien : seule l'API sait qui signe le jeu. */
  function authorText(game) {
    return game.author ? 'par ' + authorName(game) : '';
  }

  /* ---------- Pictogrammes ----------
     Le SVG vient de taxonomy.js, composé de ses seules constantes : une valeur de l'API n'y choisit qu'une entrée. */
  function iconNode(kind, id) {
    const markup = taxonomy.icon(kind, id);
    if (!markup) return null;
    const holder = document.createElement('div');
    holder.innerHTML = markup;
    return holder.firstChild;
  }
  function genreIcon(genre) { return iconNode('genre', genre); }
  function familyIcon(family) { return iconNode('pad', family); }
  function modeIcon(mode) { return iconNode('mode', mode); }
  function phoneIcon(phone) { return iconNode('phone', phone); }
  function playersIcon(range) { return iconNode('players', range); }

  /* Pastille « Écran secret » (SPEC.md §13) : sur la vignette d'une carte et dans les étiquettes de la fiche. */
  function secretBadge(game, extraClass) {
    if (taxonomy.phoneOf(game) !== 'secret') return null;
    return el('span', { class: 'tag tag--secret' + (extraClass ? ' ' + extraClass : ''), title: taxonomy.hint('phone', 'secret') },
      [phoneIcon('secret'), el('span', { text: taxonomy.label('phone', 'secret') })]);
  }

  /* ---------- Lecture d'un GameCard ----------
     NOTE 2026-11 : genre, mode, turnSeconds et media arrivent avec PROTOCOL.md §8.3 ; un serveur plus ancien ne les
     envoie pas. Les pages lisent le jeu à travers facts() : un champ absent devient « inconnu » (temps réel, sans
     genre, sans aperçu) et le jeu reste affiché comme avant.
     NOTE 2026-11 : PROTOCOL.md §10.4 ajoute genres (1 à 3 étiquettes), tags et le mode mixed. `genres` est déduit de
     `genre` quand il manque (taxonomy.genresOf) ; `genre` reste la première étiquette, pour les pages qui le lisent. */
  function facts(game) {
    const mode = taxonomy.label('mode', game.mode) ? game.mode : 'realtime';
    const seconds = Number(game.turnSeconds);
    const family = String(game.controls || '').split('+')[0];
    const genres = taxonomy.genresOf(game);
    return {
      mode: mode,
      /* `mixed` a des tours chronométrés, comme `turns` (PROTOCOL.md §10.1). */
      turnSeconds: mode !== 'realtime' && seconds > 0 ? seconds : null,
      genres: genres,
      genre: genres[0] || null,
      tags: taxonomy.tagsOf(game),
      family: taxonomy.label('pad', family) ? family : null,
      /* « secret » seulement si l'API le dit (GameCard.phoneScreen) : un serveur plus ancien n'en parle pas. */
      phone: taxonomy.phoneOf(game),
      media: mediaOf(game.media),
      /* NOTE 2026-11 : PROTOCOL.md §11.3 ajoute format, goal, stages, style, music et record. Sans eux (ancien serveur,
         jeu de la v2.2.1), le jeu se lit comme avant : manche courte, chacun pour soi, style néon, sans record. */
      format: taxonomy.formatOf(game),
      goal: taxonomy.goalOf(game),
      stages: taxonomy.stagesOf(game),
      style: taxonomy.styleOf(game),
      music: taxonomy.musicOf(game),
      record: taxonomy.recordOf(game),
      /* NOTE 2026-11 : PROTOCOL.md §17 ajoute les modes d'un même jeu (variants), les manches d'un match (rounds) et le
         rendu plat. Absents (jeu d'avant la v1.7, ancien serveur) : un seul mode, aucune manche, rendu pixel. */
      variants: taxonomy.variantsOf(game),
      rounds: taxonomy.roundsOf(game),
      render: taxonomy.renderOf(game),
    };
  }

  /* Libellé unique du rythme et du temps par tour : taxonomy.modeLabel, le même au Studio. */
  function modeLabel(gameFacts) {
    return taxonomy.modeLabel(gameFacts.mode, gameFacts.turnSeconds) || MODE_LABELS.realtime || '';
  }

  /* Seules les adresses http(s) ou relatives passent. Une route relative de l'API (/api/…) vit sur le serveur,
     pas sur le site : elle est rattachée à API_URL (web/js/config.js), comme le fait api.js pour ses appels. */
  function mediaUrl(url) {
    if (typeof url !== 'string' || !/^(https?:\/\/|\/)/.test(url)) return null;
    if (url.startsWith('/api/')) return String((window.ARCADIAN && window.ARCADIAN.API_URL) || '').replace(/\/+$/, '') + url;
    return url;
  }

  const CLIP_NUMBERS = ['frames', 'fps', 'cols', 'rows', 'w', 'h'];

  function clipOf(clip) {
    if (!clip || !mediaUrl(clip.url)) return null;
    const read = { url: mediaUrl(clip.url) };
    for (const key of CLIP_NUMBERS) {
      read[key] = Number(clip[key]);
      if (!(read[key] > 0)) return null;
    }
    /* Une planche trop petite pour ses images serait lue de travers : on préfère ne pas la jouer. */
    return read.frames <= read.cols * read.rows ? read : null;
  }

  function mediaOf(media) {
    if (!media || typeof media !== 'object') return null;
    const shots = (Array.isArray(media.shots) ? media.shots : []).map(mediaUrl).filter(Boolean).slice(0, SHOT_COUNT);
    const clip = clipOf(media.clip);
    return shots.length || clip ? { shots: shots, clip: clip } : null;
  }

  /* ---------- Séquence animée : une planche d'images lue dans un canvas ---------- */
  const reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  /* Une planche par adresse, partagée par les cartes et la fiche : un second survol ne la retélécharge pas. */
  const sheets = new Map();

  function loadSheet(url) {
    if (!sheets.has(url)) {
      sheets.set(url, new Promise(function (resolve, reject) {
        const image = new Image();
        image.decoding = 'async';
        image.onload = function () { resolve(image); };
        image.onerror = function () {
          sheets.delete(url);
          reject(new Error('Séquence introuvable : ' + url));
        };
        image.src = url;
      }));
    }
    return sheets.get(url);
  }

  /* L'image n de la planche est rangée ligne par ligne, de gauche à droite : colonne n % cols, ligne n / cols. */
  function clipPlayer(canvas, clip) {
    canvas.width = clip.w;
    canvas.height = clip.h;
    const context = canvas.getContext('2d');
    let wanted = false;
    let frameId = 0;
    let startedAt = 0;
    let shown = -1;
    let sheet = null;

    function paint(now) {
      const index = Math.floor(((now - startedAt) / 1000) * clip.fps) % clip.frames;
      if (index !== shown) {
        shown = index;
        context.clearRect(0, 0, clip.w, clip.h);
        context.drawImage(sheet, (index % clip.cols) * clip.w, Math.floor(index / clip.cols) * clip.h,
          clip.w, clip.h, 0, 0, clip.w, clip.h);
      }
      frameId = requestAnimationFrame(paint);
    }

    function play() {
      wanted = true;
      return loadSheet(clip.url).then(function (image) {
        if (!wanted || frameId) return;
        sheet = image;
        startedAt = performance.now();
        shown = -1;
        frameId = requestAnimationFrame(paint);
        canvas.classList.add('is-playing');
      }, function (error) { console.warn(error.message); });
    }

    function stop() {
      wanted = false;
      cancelAnimationFrame(frameId);
      frameId = 0;
      canvas.classList.remove('is-playing');
    }

    return { play: play, stop: stop, loopMs: (clip.frames / clip.fps) * 1000 };
  }

  /* ---------- Aperçu d'une carte : images en fondu, séquence au survol ---------- */
  const controllers = new WeakMap();
  /* Une seule surveillance pour toutes les cartes : elle charge les images à l'approche et met tout en pause hors écran. */
  const watcher = 'IntersectionObserver' in window
    ? new IntersectionObserver(function (entries) {
      for (const entry of entries) {
        const controller = controllers.get(entry.target);
        if (controller) controller.sight(entry.isIntersecting);
      }
    }, { rootMargin: SIGHT_MARGIN })
    : null;

  function shotsLayer(shots, index) {
    /* Le fondu suppose les quatre images du contrat ; avec moins, la première reste fixe. */
    const layer = el('div', { class: 'shots is-paused' + (shots.length === SHOT_COUNT ? '' : ' shots--still') });
    const offset = (index * CARD_OFFSET_SECONDS) % (SHOT_COUNT * SHOT_SECONDS);
    layer.style.setProperty('--offset', (-offset).toFixed(2) + 's');
    shots.forEach(function (url, i) {
      const image = el('img', { class: 'shot', alt: '', width: THUMB_W, height: THUMB_H, decoding: 'async', loading: 'lazy' });
      image.style.setProperty('--i', String(i));
      /* NOTE 2026-12 (2.13, captures E2) : la première image partait tout de suite pour chaque carte, même repliée sous
         « Petits jeux » (display: none) : 45 images et autant de planches au chargement du catalogue, pour un seul jeu
         montré. Toutes attendent désormais que la carte approche de l'écran (sight) ; sans surveillance possible, la
         première part tout de suite, comme avant. */
      if (i === 0 && !watcher) image.src = url;
      else image.dataset.src = url;
      layer.append(image);
    });
    return layer;
  }

  /* Survol à la souris, focus au clavier ou doigt posé : la séquence se joue, jamais hors écran ni en mouvement réduit. */
  function wireMedia(card, layer, clipCanvas, media) {
    /* NOTE 2026-12 (2.13, captures E2) : le lecteur, qui fixe la taille du canevas (640 × 360 en rendu plat), ne se
       construit qu'au premier survol : 46 canevas pleine taille pour une page qui en montre un pesaient sur un téléphone
       modeste. `hasClip` garde le test du doigt posé sans le construire. */
    const hasClip = Boolean(media.clip && clipCanvas);
    let player = null;
    const playerOf = function () {
      if (!player && hasClip) player = clipPlayer(clipCanvas, media.clip);
      return player;
    };
    let visible = !watcher;
    /* Survolée, sous le focus ou touchée : la carte veut sa séquence, qui attend d'être à l'écran pour jouer. */
    let engaged = false;
    let touchTimer = 0;

    function start() {
      engaged = true;
      if (hasClip && visible && !reducedMotion.matches) playerOf().play();
    }
    function stop() {
      engaged = false;
      clearTimeout(touchTimer);
      if (player) player.stop();
    }
    function sight(isVisible) {
      visible = isVisible;
      if (layer && isVisible) {
        for (const image of layer.querySelectorAll('img[data-src]')) {
          image.src = image.dataset.src;
          image.removeAttribute('data-src');
        }
      }
      if (layer) layer.classList.toggle('is-paused', !isVisible);
      if (isVisible && engaged) start();
      else if (!isVisible && player) player.stop();
    }

    card.addEventListener('pointerenter', function (event) { if (event.pointerType !== 'touch') start(); });
    card.addEventListener('pointerleave', function (event) { if (event.pointerType !== 'touch') stop(); });
    card.addEventListener('focus', start);
    card.addEventListener('blur', stop);
    card.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'touch' || !hasClip) return;
      start();
      clearTimeout(touchTimer);
      touchTimer = setTimeout(stop, playerOf().loopMs * TOUCH_LOOPS);
    });
    controllers.set(card, { sight: sight });
    if (watcher) watcher.observe(card);
    else sight(true);
  }

  /* À appeler avant de vider un conteneur de cartes : plus de surveillance ni de séquence pour des cartes retirées. */
  function release(root) {
    for (const node of root.querySelectorAll('.game-card')) {
      const controller = controllers.get(node);
      if (!controller) continue;
      controller.sight(false);
      if (watcher) watcher.unobserve(node);
      controllers.delete(node);
    }
  }

  /* ---------- Carte ---------- */
  function chip(text, modifier, icon, title) {
    return el('li', { class: 'chip chip--' + modifier, title: title }, [icon, el('span', { text: text })]);
  }

  /* NOTE 2026-11 : deux étiquettes au plus en puces, pour que la carte reste lisible ; la troisième, s'il y en a une,
     se lit sur la fiche (game.js, keywordsRow), avec les mots-clés. Exporté en GENRE_CHIPS. */
  const CARD_GENRE_CHIPS = 2;

  function genreChips(gameFacts) {
    return gameFacts.genres.slice(0, CARD_GENRE_CHIPS).map(function (id) {
      return chip(GENRE_LABELS[id], 'genre', genreIcon(id), taxonomy.hint('genre', id));
    });
  }

  const RECORD_HINT = 'Meilleur score connu : à toi de le battre';
  function recordChip(gameFacts) {
    const text = taxonomy.recordLabel(gameFacts.record);
    return text ? chip(text, 'record', null, RECORD_HINT) : null;
  }

  /* Format (avec ses niveaux), record d'un jeu de survie, puis but (PROTOCOL.md §11.3) : ce qu'on vit avant le reste.
     NOTE 2026-11 : sur une carte, la manche et le chacun pour soi, valeurs de tous les jeux d'avant, ne prennent pas de
     puce : la carte d'un jeu de la v2.2.1 reste celle d'avant, et le catalogue les filtre quand même (rangées Format,
     But). La fiche (full) les montre toujours. */
  function formatChips(gameFacts, game, full) {
    const showFormat = full || gameFacts.format !== taxonomy.DEFAULTS.format;
    const showGoal = full || gameFacts.goal !== taxonomy.DEFAULTS.goal;
    return [
      showFormat && chip(taxonomy.formatLabel(game), 'format-' + gameFacts.format, iconNode('format', gameFacts.format),
        taxonomy.hint('format', gameFacts.format)),
      recordChip(gameFacts),
      showGoal && chip(taxonomy.label('goal', gameFacts.goal), 'goal-' + gameFacts.goal, iconNode('goal', gameFacts.goal),
        taxonomy.hint('goal', gameFacts.goal)),
    ];
  }

  /* NOTE 2026-11 : le record n'est connu que de l'API (l'index statique n'en a pas). Il se pose sur place, juste après la
     puce Format, sans recréer la carte ni la fiche : leur séquence d'images continue de jouer. */
  function syncRecord(list, game) {
    if (!list) return;
    const old = list.querySelector('.chip--record');
    const next = recordChip(facts(game));
    if (old && next) old.replaceWith(next);
    else if (old) old.remove();
    else if (next) {
      const format = list.querySelector('[class*="chip--format-"]');
      if (format) format.after(next);
      else list.prepend(next);
    }
  }

  /* Les mêmes puces sur la carte et sur la fiche : format, but, mode, étiquettes, manette, joueurs, durée.
     options.full (fiche) : format et but toujours, même la manche chacun pour soi. */
  /* « 3 modes » (PROTOCOL.md §17.2), leurs noms au survol ; rien pour un jeu à un seul mode. Les noms viennent du
     créateur : ils n'entrent que dans l'attribut title et par textContent. */
  function variantsChip(gameFacts, game) {
    if (!gameFacts.variants.length) return null;
    const names = gameFacts.variants.map(function (v) { return v.label; }).join(', ');
    return chip(taxonomy.variantsLabel(game), 'variants', null, 'Modes de jeu : ' + names);
  }

  /* NOTE 2026-12 (2.12.1) : la carte de Boom Royal disait « Tour par tour · 7 s par coup », « 2 à 8 joueurs », « Croix +
     2 boutons » et « 20 min » : le seul Plateau, faux pour ses trois autres modes (audit de clarté, constat 21). Les
     modes d'un GameCard (PROTOCOL §17.2 : id, label, mode, format, players) disent les rythmes et l'effectif de tous ;
     manette et durée, que l'API ne donne pas par mode, ne sont montrées que si les modes ont même rythme et même format. */
  function modesOf(game) {
    const raw = game && Array.isArray(game.variants) ? game.variants : [];
    return taxonomy.variantsOf(game).length ? raw.filter(function (v) { return v && v.players; }) : [];
  }

  function factChips(game, options) {
    const gameFacts = facts(game);
    const modes = modesOf(game);
    const rhythms = modes.map(function (v) { return v.mode; }).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
    const mixedModes = rhythms.length > 1 || modes.some(function (v) { return v.format && v.format !== gameFacts.format; });
    const players = playersAll(game);
    const rhythm = rhythms.length > 1
      ? chip(rhythms.map(function (id, i) { const label = taxonomy.label('mode', id); return i ? label.toLowerCase() : label; }).join(' ou '),
        gameFacts.mode, modeIcon(gameFacts.mode), modes.map(function (v) { return v.label + ' : ' + taxonomy.label('mode', v.mode); }).join(', '))
      : chip(modeLabel(gameFacts), gameFacts.mode, modeIcon(gameFacts.mode), taxonomy.hint('mode', gameFacts.mode));
    /* Format et but du mode par défaut : tus quand les modes en changent (seul le record d'une survie reste). */
    return (mixedModes ? [recordChip(gameFacts)] : formatChips(gameFacts, game, Boolean(options && options.full))).concat([
      variantsChip(gameFacts, game),
      rhythm,
    ], genreChips(gameFacts), [
      !mixedModes && chip(controlsLabel(game.controls), 'pad', familyIcon(gameFacts.family)),
      players && chip(playersLabel(players), 'players'),
      !mixedModes && game.duration && chip(durationLabel(game.duration), 'time'),
    ]);
  }

  /* Sans aperçu, la vignette générée d'avant ; sans image fixe mais avec une séquence, la vignette et la séquence au survol. */
  function thumbLayers(game, media, index) {
    const layers = [];
    if (media && media.shots.length) layers.push(shotsLayer(media.shots, index));
    else {
      const canvas = el('canvas', { class: 'thumb', 'aria-hidden': 'true' });
      drawThumb(canvas, game, 2);
      layers.push(canvas);
    }
    if (media && media.clip) layers.push(el('canvas', { class: 'game-card__clip', 'aria-hidden': 'true' }));
    return layers;
  }

  /* Adresse de la fiche d'un jeu : le seul endroit qui la fabrique.
     NOTE 2026-11 : un jeu officiel a une fiche statique générée (web/jeux/<slug>.html, scripts/make-pages.js), lisible
     sans JavaScript et par les robots ; un jeu créé, connu de l'API seule, passe par game.html?g=. */
  function gameUrl(game) {
    const slug = encodeURIComponent(game.slug);
    return game.official ? '/jeux/' + slug + '.html' : '/game.html?g=' + slug;
  }

  /* NOTE 2026-11 : jeux mis en avant, choix éditorial du propriétaire (2026-11-29) : pastille « Nouveau », et en tête du
     catalogue et de l'accueil. Chaque jeu porte la date (comprise) après laquelle il reprend sa place. Aucune donnée du
     projet ne dit qu'un jeu est nouveau (les jeux officiels sont réinscrits à chaque démarrage du serveur) : cette liste
     est la seule source. */
  const NEW_UNTIL = Object.freeze({ 'boom-royal': '2026-12-31' });
  function isNew(game) {
    const until = game && NEW_UNTIL[game.slug];
    return Boolean(until) && Date.now() <= Date.parse(until + 'T23:59:59Z');
  }
  /* Les jeux mis en avant d'abord, puis les gros jeux (rendu plat), puis le reste, chaque groupe dans l'ordre reçu.
     NOTE 2026-12 : la tête de l'accueil ne dépendait que de NEW_UNTIL ; après le 2026-12-31, Boom Royal serait retombé
     parmi les petits jeux. Seule la pastille « Nouveau » expire ; un gros jeu reste devant (vitrine, 2026-11-29). */
  function newFirst(games) {
    const big = function (game) { return !isNew(game) && facts(game).render === 'flat'; };
    return games.filter(isNew).concat(games.filter(big), games.filter(function (game) { return !isNew(game) && !big(game); }));
  }

  /* options.index décale le fondu d'une carte à l'autre ; options.heading donne le niveau du titre dans la page. */
  function card(game, options) {
    const settings = options || {};
    const gameFacts = facts(game);
    const media = gameFacts.media;
    /* Rendu plat (PROTOCOL.md §17.1) : aperçus lissés en 640 × 360, que le gros pixel des jeux d'avant crénèlerait. */
    const thumbClass = 'game-card__thumb' + (gameFacts.render === 'flat' ? ' game-card__thumb--flat' : '');
    const thumb = el('div', { class: thumbClass }, thumbLayers(game, media, settings.index || 0).concat([
      game.official && el('span', { class: 'tag tag--green game-card__badge', text: 'Officiel' }),
      secretBadge(game, 'game-card__secret'),
    ]));
    const fresh = isNew(game);
    const node = el('a', { class: 'card card--hover game-card' + (fresh ? ' game-card--new' : ''), href: gameUrl(game) }, [
      thumb,
      el('div', { class: 'game-card__body' }, [
        fresh && el('span', { class: 'tag tag--pink game-card__new', text: 'Nouveau' }),
        el(settings.heading || 'h2', { class: 'game-card__title', text: game.title }),
        el('p', { class: 'game-card__tagline', text: game.tagline }),
        el('ul', { class: 'chips game-card__chips' }, factChips(game)),
        el('div', { class: 'game-card__foot' }, [
          el('span', { class: 'game-card__author', text: authorText(game) }),
          el('span', { class: 'game-card__plays', text: playsLabel(game.plays, game.official) }),
        ]),
      ]),
    ]);
    if (media) wireMedia(node, thumb.querySelector('.shots'), thumb.querySelector('.game-card__clip'), media);
    return node;
  }

  /* ---------- Index statique des jeux officiels ----------
     web/assets/games/index.json, écrit par scripts/make-shots.js : { <slug>: { shots, clip, card } }. Le site le sert
     lui-même : catalogue et fiche montrent les jeux officiels sans attendre le serveur, qui met jusqu'à 45 s à se réveiller.
     Les adresses des images suivent PROTOCOL.md §8.4, comme celles que l'API construit (server/api/media.js). */
  const OFFICIAL_INDEX_URL = '/assets/games/index.json';
  const OFFICIAL_ASSETS = '/assets/games/';
  let officialIndex = null;

  function officialMediaOf(slug, entry) {
    if (entry.shots !== SHOT_COUNT || !entry.clip) return null;
    const base = OFFICIAL_ASSETS + encodeURIComponent(slug) + '/';
    const shots = [];
    for (let n = 1; n <= SHOT_COUNT; n++) shots.push(base + 'shot-' + n + '.png');
    return { shots: shots, clip: Object.assign({}, entry.clip, { url: base + 'clip.png' }) };
  }

  /* GameCard des jeux officiels, dans l'ordre de l'index, sans plays ni author (seule l'API les connaît) ;
     [] si le fichier manque ou ne se lit pas : la page attend alors l'API, comme avant. Une seule lecture par page. */
  function officialCards() {
    if (!officialIndex) {
      officialIndex = fetch(OFFICIAL_INDEX_URL, { cache: 'no-cache' })
        .then(function (response) { return response.ok ? response.json() : {}; })
        .then(function (index) {
          return Object.keys(index || {}).filter(function (slug) { return index[slug] && index[slug].card; })
            .map(function (slug) {
              return Object.assign({}, index[slug].card, { slug: slug, official: true, media: officialMediaOf(slug, index[slug]) });
            });
        })
        .catch(function (error) {
          console.warn('Index des jeux officiels illisible : ' + error.message);
          return [];
        });
    }
    return officialIndex;
  }

  /* ---------- Vignettes de jeux ----------
     Les jeux joués par un groupe (compte) et le jeu en cours (écran distant), en images, jamais en une ligne de titres. La
     couverture d'un jeu plat (art.cover de l'index) passe avant son premier aperçu ; un jeu inconnu de l'index garde le
     visuel « sans couverture » (taxonomy.optionSrc). La lecture de l'index est la même que celle d'officialCards.
     NOTE 2026-12 (2.14.4 (D-488)) : une liste vide ne dit plus « Tout le catalogue » : un groupe n'a plus de jeux à lui. */
  let rawIndex = null;
  function gameIndex() {
    if (!rawIndex) {
      rawIndex = fetch(OFFICIAL_INDEX_URL, { cache: 'no-cache' })
        .then(function (response) { return response.ok ? response.json() : {}; })
        .catch(function () { return {}; });
    }
    return rawIndex;
  }
  function coverUrl(index, slug) {
    const entry = index && Object.prototype.hasOwnProperty.call(index, slug) ? index[slug] : null;
    if (!entry) return '';
    if (entry.art && typeof entry.art.cover === 'string' && /^[a-z0-9-]+\/art\/[a-z0-9-]+\.png$/.test(entry.art.cover)) {
      return OFFICIAL_ASSETS + entry.art.cover;
    }
    return entry.shots ? OFFICIAL_ASSETS + encodeURIComponent(slug) + '/shot-1.png' : '';
  }
  /* list : [{ slug, title }]. options.max : vignettes montrées avant « +N ».
     Rend un <ul> qui se remplit seul quand l'index arrive ; chaque vignette porte le titre en texte de remplacement. */
  function gameThumbs(list, options) {
    const settings = options || {};
    const max = settings.max || 4;
    const tax = taxonomy;
    const row = el('ul', { class: 'game-thumbs' + (settings.className ? ' ' + settings.className : '') });
    const games = Array.isArray(list) ? list.filter(function (g) { return g && typeof g.slug === 'string'; }) : [];
    row.setAttribute('aria-label', games.map(function (g) { return g.title || g.slug; }).join(', '));
    const shown = games.slice(0, games.length > max ? max - 1 : max);
    const blank = typeof tax.optionSrc === 'function' ? tax.optionSrc('jeux.sans-couverture') : '';
    const imgs = shown.map(function (g) {
      const img = el('img', { src: blank, alt: g.title || g.slug, title: g.title || g.slug, loading: 'lazy', width: '96', height: '54' });
      row.append(el('li', { class: 'game-thumbs__item' }, [img]));
      return { img: img, slug: g.slug };
    });
    if (games.length > shown.length) {
      const more = games.length - shown.length;
      row.append(el('li', { class: 'game-thumbs__more', title: games.slice(shown.length).map(function (g) { return g.title || g.slug; }).join(', '), text: '+' + more }));
    }
    gameIndex().then(function (index) {
      imgs.forEach(function (item) {
        const src = coverUrl(index, item.slug);
        if (src) { item.img.src = src; item.img.parentNode.classList.add('has-cover'); }
      });
    });
    return row;
  }

  /* Les champs qu'un serveur plus ancien n'envoie pas encore (phoneScreen…) gardent la valeur de l'index statique. */
  function withStatic(game, known) {
    if (!known) return game;
    const merged = Object.assign({}, game);
    for (const key in known) if (merged[key] === undefined) merged[key] = known[key];
    return merged;
  }

  /* Carte d'abord construite depuis l'index statique, puis complétée par l'API (compteur de parties, auteur, record) :
     seuls les textes et la puce Record changent, sur place, pour que la carte ne clignote pas et que ses images ne se
     rechargent pas. */
  function refresh(node, game) {
    const texts = {
      '.game-card__title': game.title,
      '.game-card__tagline': game.tagline,
      '.game-card__author': authorText(game),
      '.game-card__plays': playsLabel(game.plays, game.official),
    };
    for (const selector in texts) {
      const target = node.querySelector(selector);
      if (target && target.textContent !== texts[selector]) target.textContent = texts[selector];
    }
    syncRecord(node.querySelector('.game-card__chips'), game);
  }

  /* Ce qui se voit d'une carte hors textes et record : deux jeux de même allure gardent le même nœud (refresh suffit). */
  function look(game) {
    const f = facts(game);
    return [game.slug, game.title, game.controls, JSON.stringify(game.players || null), game.duration, Boolean(game.official),
      f.mode, f.turnSeconds, f.genres.join(','), f.tags.join(','), f.phone, Boolean(f.media), Boolean(f.media && f.media.clip),
      f.format, f.goal, f.stages, f.style, f.music, JSON.stringify(f.rounds), JSON.stringify(f.variants), f.render].join('|');
  }

  window.ArcadianCards = {
    MODE_LABELS, GENRE_LABELS, FAMILY_LABELS, CONTROL_LABELS, taxonomy, GENRE_CHIPS: CARD_GENRE_CHIPS,
    el, facts, modeLabel, genreIcon, familyIcon, modeIcon, phoneIcon, playersIcon, iconNode, secretBadge, factChips, formatChips,
    syncRecord,
    controlsLabel, playersAll, playersLabel, durationLabel, playsLabel, authorName, authorText, drawThumb, stateIcon, clipPlayer,
    reducedMotion, card, gameUrl, refresh, look, release, officialCards, withStatic, isNew, newFirst,
    gameIndex, coverUrl, gameThumbs,
  };
})();
