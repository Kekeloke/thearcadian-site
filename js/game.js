/* Arcadian — fiche d'un jeu (game.html?g=slug pour un jeu créé, /jeux/<slug>.html pour un jeu officiel).
   Rôle : présenter un jeu (galerie de gameplay, puces, manette, « Bien comprendre le jeu »), le lancer, mener à la page
     « Organiser un événement » (evenement.html, PROTOCOL §64 ; le formulaire d'événement de la fiche est retiré en 2.13.2).
   Contrat : jeu officiel affiché d'abord depuis l'index statique (ArcadianCards.officialCards), puis GET /games/:slug
     (PROTOCOL.md §5) complète sur place compteur, auteur, version et description ; media, genre, mode,
     turnSeconds, phoneScreen selon PROTOCOL.md §8.3, §8.4 et §9.2, genres, tags et mode mixed selon §10.4, lus par
     window.ArcadianCards (/js/game-card.js) ; libellés par window.ArcadianTaxonomy (/js/taxonomy.js). Mots-clés : liens vers /games.html?q=<mot-clé> (la recherche du catalogue). Format, but,
     niveaux, style, musique et record selon PROTOCOL.md §11.3 : puces Format et But, phrase du format (formatNote),
     rangée « Habillage » (lookRow), durée nommée selon le format ; le record, connu de la seule API, se pose sur place
     (cards.syncRecord, formatNote vivant) sans relancer la galerie. Bloc « En bref » : six scènes de
     window.ArcadianFilterArt (/js/filter-art.js), libellés et phrases de taxonomy.js ; carte « Comment jouer » (SPEC.md
     §18) tirée de la section data-howto de la fiche statique (scripts/make-pages.js), « La manette » sans elle.
   Invariants : un jeu sans aperçu garde sa vignette générée ; la séquence ne joue ni hors écran ni en mouvement réduit
     sans clic, et la réponse de l'API ne la relance pas ; aucun texte de l'API n'entre en HTML.
   Testé par : scripts/test-api.js (uiMarket, visite des pages). */
(function () {
  'use strict';

  const cards = window.ArcadianCards;
  const taxonomy = cards.taxonomy;
  /* Picto d'une option (assets/options, taxonomy.optionSrc) ; null si le vocabulaire est d'avant la 2.13.1. */
  function optionIcon(key) {
    const src = typeof taxonomy.optionSrc === 'function' ? taxonomy.optionSrc(key) : '';
    return src ? el('img', { class: 'opt-ico', src: src, alt: '', width: '32', height: '32' }) : null;
  }
  const el = cards.el;
  /* NOTE 2026-11 : deux pages chargent ce script. game.html?g=<slug> pour un jeu créé, et la fiche statique d'un jeu
     officiel, /jeux/<slug>.html (scripts/make-pages.js), dont le <main data-game="slug"> contient déjà une fiche complète
     pour les robots et sans JavaScript. Cette fiche-là reste affichée jusqu'à ce que la fiche riche soit prête. */
  const staticRoot = document.querySelector('main[data-game]');
  const root = document.getElementById('game') || staticRoot;
  const slug = (staticRoot && staticRoot.dataset.game) || new URLSearchParams(location.search).get('g') || '';
  /* NOTE 2026-11 : la fiche riche vidait tout le <main> statique et changeait le titre de la page ; Google lit la page
     après JavaScript et perdait les sections écrites pour lui (« Comment jouer à… ? », fiche, jeux voisins) et le titre
     de make-pages.js. Les sections marquées data-keep sont donc reprises sous le bloc « Le jeu », et le titre reste. */
  /* NOTE 2026-12 (2.13.2, VAGUE-2 §19, PROTOCOL §64) : « Bien comprendre le jeu » (data-comprendre, make-pages.js) porte
     ses propres sections data-keep (modes, persos, objets) : elle est reprise d'un bloc, sous « Le jeu », et ses sections
     restent dedans au lieu d'être tirées une à une. */
  const staticComprendre = staticRoot ? staticRoot.querySelector('[data-comprendre]') : null;
  /* NOTE 2026-12-22 (2.13.2, capture 04) : une section gardée réduite à son titre ne paraît pas (garde générique). */
  const keptSections = staticRoot ? Array.from(staticRoot.querySelectorAll('[data-keep]')).filter(function (section) {
    if (section === staticComprendre || (staticComprendre && staticComprendre.contains(section))) return false;
    return Array.from(section.children).some(function (kid) { return !/^H[1-6]$/.test(kid.tagName); });
  }) : [];
  /* NOTE 2026-12-22 (2.13.2, capture 04) : la fiche riche retirait « Pour lancer la partie » (data-launch) de
     « Comment jouer à … ? », qu'aucun jeu ne remplit d'autres règles (meta.how) : la section restait un titre seul, sur
     Boom Royal comme sur Sumo Néon. Elle garde désormais ses étapes, les mêmes que la fiche statique (howToPlay de
     make-pages.js, qui suit les modes et la foule) ; ce sont les trois étapes courtes de « Le jeu » (howSteps) qui ne
     se dessinent plus quand elle les porte. Le titre en question reste pour les moteurs (NOTE 2026-11 plus haut). */
  const staticLaunch = staticRoot ? staticRoot.querySelector('[data-launch]') : null;
  /* NOTE 2026-12-22 (2.13.2, capture 04) : sans howSteps, « Le jeu » n'avait plus que la description de l'API, vide pour
     tout jeu officiel : un titre seul. La phrase qui définit le jeu (data-definition, make-pages.js) la remplace alors. */
  const staticDefinition = staticRoot && staticRoot.querySelector('[data-definition]')
    ? staticRoot.querySelector('[data-definition]').textContent.trim() : '';
  /* Lue avant que la fiche riche ne remplace le contenu statique : renderGame peut passer deux fois. */
  const staticHowto = readHowto(staticRoot);
  /* NOTE 2026-12 (2.12.1) : un jeu à modes (Boom Royal) a, dans sa fiche statique, un « En bref » qui dit chaque fait
     mode par mode (data-brief-modes) et une section « Les modes » (data-modes : but, rythme, manette, commandes et
     astuces de chaque mode). L'API ne rend ni le but, ni la manette, ni les commandes d'un mode : la fiche riche reprend
     ces deux blocs tels quels au lieu de redire ceux du seul mode par défaut (« Chacun pour soi, tour par tour »). */
  const staticBrief = staticRoot ? staticRoot.querySelector('[data-brief-modes]') : null;
  const staticModes = (staticComprendre && staticComprendre.querySelector('[data-modes]'))
    || keptSections.find(function (section) { return section.hasAttribute('data-modes'); }) || null;
  if (staticModes && keptSections.indexOf(staticModes) >= 0) keptSections.splice(keptSections.indexOf(staticModes), 1);
  [staticBrief, staticModes].forEach(function (node) {
    if (!node) return;
    node.removeAttribute('style');
    const title = node.querySelector('h2');
    if (title) title.className = 'block__title';
  });
  if (staticRoot) {
    staticRoot.id = 'game';
    staticRoot.removeAttribute('style');
  }

  const FULL_NUMBER = new Intl.NumberFormat('fr-FR');

  /* ---------- Manette illustrée (téléphone tenu à l'horizontale) ---------- */
  const BUTTON_COLORS = { a: '#ff2d75', b: '#00f5ff', c: '#39ff14', d: '#ffd700' };

  function padButton(letter, cx, cy, r) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + BUTTON_COLORS[letter] + '"/>' +
      '<text class="pad__letter" x="' + cx + '" y="' + cy + '">' + letter.toUpperCase() + '</text>';
  }

  /* Téléphone tenu à l'horizontale, tel que le joueur le verra. Le balisage ne contient que des constantes
     de ce fichier : `controls` choisit une branche, il n'est jamais recopié dans le SVG. */
  function padSvg(controls) {
    const parts = String(controls || '').split('+');
    const dir = parts[0];
    const buttons = parts[1] || '';
    let inner = '';
    if (dir === 'dpad') {
      inner += '<path class="pad__dir" d="M81 48h28v28h28v28h-28v28H81v-28H53V76h28z"/>' +
        '<path class="pad__arrow" d="M95 54l7 10H88zM95 126l7-10H88zM59 90l10-7v14zM131 90l-10-7v14z"/>';
    } else if (dir === 'stick') {
      inner += '<circle class="pad__dir" cx="95" cy="90" r="44"/><circle class="pad__knob" cx="105" cy="79" r="19"/>';
    } else if (dir === 'lr') {
      inner += '<rect class="pad__dir" x="36" y="62" width="54" height="56" rx="10"/>' +
        '<rect class="pad__dir" x="100" y="62" width="54" height="56" rx="10"/>' +
        '<path class="pad__arrow" d="M52 90l20-14v28zM138 90l-20-14v28z"/>';
    } else if (dir === 'tap') {
      inner += padButton('a', 160, 90, 50);
    } else if (dir === 'abcd') {
      inner += padButton('a', 128, 64, 23) + padButton('b', 192, 64, 23) + padButton('c', 128, 116, 23) + padButton('d', 192, 116, 23);
    } else if (dir === 'ab') {
      /* Même place que sur la vraie manette (SPEC §5, v1.6) : A à gauche, B à droite, assez gros pour le pouce. */
      inner += padButton('a', 108, 90, 44) + padButton('b', 212, 90, 44);
    }
    if (buttons === 'a') inner += padButton('a', 232, 90, 32);
    else if (buttons === 'ab') inner += padButton('b', 206, 106, 24) + padButton('a', 258, 76, 24);
    const holder = document.createElement('div');
    holder.innerHTML = '<svg class="pad" viewBox="0 0 320 180" role="img">' +
      '<rect class="pad__body" x="2" y="14" width="316" height="152" rx="24"/>' +
      '<rect class="pad__screen" x="14" y="24" width="292" height="132" rx="14"/>' + inner + '</svg>';
    const svg = holder.firstChild;
    svg.setAttribute('aria-label', 'Manette : ' + cards.controlsLabel(controls));
    return svg;
  }

  /* ---------- Comment jouer (SPEC.md §18) ---------- */
  /* NOTE 2026-11 : l'API ne rend pas `howto`, le noyau le lit dans le code du jeu. scripts/make-pages.js l'écrit dans la
     fiche statique d'un jeu officiel (section data-howto) ; ce script le relit en texte. Un jeu créé n'a pas de fiche
     statique : sa carte reste « La manette », sans légendes. */
  function readHowto(scope) {
    const box = scope && scope.querySelector('[data-howto]');
    if (!box) return null;
    const text = function (node) { return node ? node.textContent.trim() : ''; };
    return {
      aim: text(box.querySelector('[data-howto-aim]')),
      keys: Array.from(box.querySelectorAll('[data-howto-key]'), function (item) {
        return { key: item.getAttribute('data-howto-key'), label: text(item.querySelector('[data-howto-label]')) };
      }),
      tips: Array.from(box.querySelectorAll('[data-howto-tip]'), text).filter(Boolean),
      /* NOTE 2026-12 (clavier, PROTOCOL §29.7) : la liste « Au clavier » est écrite par make-pages.js depuis le noyau ;
         la fiche riche la reprend telle quelle (nœud du site, aucun texte de l'API), sans recopier une seule touche. */
      keyboard: box.querySelector('[data-howto-keyboard]'),
    };
  }

  /* Pastille de la couleur du bouton dessiné, ou nom de la zone de direction (Croix, Joystick…), puis sa légende. */
  function howtoKey(item) {
    const button = Object.prototype.hasOwnProperty.call(BUTTON_COLORS, item.key);
    return el('li', { class: 'howto-key' }, [
      el('span', { class: 'howto-key__mark howto-key__mark--' + (button ? item.key : 'dir'),
        text: button ? item.key.toUpperCase() : taxonomy.label('pad', item.key) || 'Direction' }),
      el('span', { text: item.label || 'Le jeu te le dira' }),
    ]);
  }

  function padCard(game) {
    const howto = staticHowto;
    const notes = phoneNotes(game);
    /* La première note (« Voici ce qui s'affiche… ») légende le dessin : elle reste juste dessous. */
    const parts = howto ? [
      el('h2', { class: 'block__title', text: 'Comment jouer' }),
      howto.aim && el('p', { class: 'howto-aim' }, [el('strong', { text: 'Le but : ' }), howto.aim]),
      padSvg(game.controls),
      notes.shift(),
      el('ul', { class: 'howto-keys' }, howto.keys.map(howtoKey)),
      howto.tips.length && el('ul', { class: 'howto-tips' }, howto.tips.map(function (tip) {
        return el('li', {}, [el('strong', { text: 'Astuce : ' }), tip]);
      })),
      howto.keyboard && howto.keyboard.cloneNode(true),
    ] : [
      el('h2', { class: 'block__title', text: 'La manette' }),
      padSvg(game.controls),
      keyboardBoard(game),
    ];
    return el('section', { class: 'card' }, parts.concat(notes));
  }

  /* NOTE 2026-12 (2.13.1, AV-18, S22, PROTOCOL §29.7 et §38) : la fiche d'un jeu sans page statique (jeu du Studio)
     n'avait aucune légende du clavier. Elle la tire, comme make-pages.js, du noyau (ArcadianKernel.KEYBOARD et
     keyLegend, seule table) chargé à la demande : le noyau est lourd et seule cette fiche en a besoin. Même balisage que
     la fiche statique (keyboardBlock de make-pages.js), donc même feuille (.howto-board de market.css). */
  // NOTE 2026-12-25 : adresses à empreinte posées par deploy-pages.js, comme stamped de shell.js ; nues en local.
  function stamped(path) {
    const table = document.querySelector('meta[name="arcadian-empreintes"]');
    return (table && table.content.split(' ').find(function (u) { return u.startsWith(path + '?'); })) || path;
  }
  function loadKernel() {
    if (window.ArcadianKernel) return Promise.resolve(window.ArcadianKernel);
    return new Promise(function (resolve) {
      // 2.14.0 : les Skins d'abord, dans l'ordre (async faux) ; la fiche du noyau se passe d'eux s'ils manquent.
      const skins = el('script', { src: stamped('/sdk/kernel/skins.js') });
      const tag = el('script', { src: stamped('/sdk/kernel/kernel.js') });
      skins.async = tag.async = false;
      tag.addEventListener('load', function () { resolve(window.ArcadianKernel || null); });
      tag.addEventListener('error', function () { resolve(null); });
      document.head.append(skins, tag);
    });
  }

  function keyboardBoard(game) {
    const box = el('div', { class: 'howto-board', 'data-howto-keyboard': '', hidden: true });
    loadKernel().then(function (K) {
      const board = K && K.KEYBOARD;
      if (!board || typeof K.keyLegend !== 'function' || !board.CAPS || !board.NAMES || !board.pause) return;
      const rows = K.keyLegend(game.controls, null);
      if (!rows.length) return;
      const own = Object.prototype.hasOwnProperty;
      const cap = function (key) {
        return el('kbd', { class: 'arc-key', 'aria-label': own.call(board.NAMES, key) ? board.NAMES[key] : 'touche ' + key.toUpperCase(),
          text: own.call(board.CAPS, key) ? board.CAPS[key] : key.toUpperCase() });
      };
      const row = function (r) {
        const caps = [el('span', { class: 'howto-board__group' }, r.keys.map(cap))];
        if (r.alt && r.alt.length) caps.push(el('span', { class: 'howto-board__or', text: 'ou' }), el('span', { class: 'howto-board__group' }, r.alt.map(cap)));
        return el('li', { class: 'howto-board__row', 'data-key-zone': r.zone }, [
          el('span', { class: 'howto-board__caps' }, caps), el('span', { class: 'howto-board__text', 'data-key-text': '', text: r.text })]);
      };
      const parts = [el('h3', { class: 'howto-board__title', text: 'Au clavier, sur l’ordinateur qui affiche le jeu' })];
      if (game.phoneScreen === true) {
        parts.push(el('p', { class: 'howto-board__intro', text: 'Ce jeu montre des secrets sur le téléphone : pas de clavier.' }));
      } else {
        const one = board.PER_HOST === 1 ? 'Un seul joueur au clavier par écran.' : 'Jusqu’à ' + board.PER_HOST + ' joueurs au clavier par écran.';
        parts.push(el('p', { class: 'howto-board__intro', text: 'Sans téléphone, la touche Espace ajoute un joueur avant la partie. ' + one }),
          el('ul', { class: 'howto-board__keys' }, rows.map(row)),
          el('ul', { class: 'howto-board__keys' }, [row({ zone: 'pause', keys: board.pause.codes, alt: board.pause.keys, text: 'Pause et aide' })]));
      }
      box.replaceChildren.apply(box, parts);
      box.hidden = false;
    });
    return box;
  }

  /* ---------- En bref : six faits, chacun avec sa scène (web/js/filter-art.js) et une phrase ---------- */
  /* NOTE 2026-11 : mêmes lignes, mêmes mots que briefItems de scripts/make-pages.js (fiche statique), tirés de
     taxonomy.js : la fiche riche remplace la statique sans rien changer à ce qu'elle dit. */
  /* NOTE 2026-11 : l'effectif exact (« 2-6 » : six silhouettes, deux en vif), plus la tranche du catalogue : « 2 à 6
     joueurs » montrait huit bonshommes. Au-delà de huit, ou en équipes, la foule. */
  function playersRange(players) {
    if (players.teams || !(players.max <= 8) || !(players.min >= 1)) return 'foule';
    return players.min === players.max ? String(players.max) : players.min + '-' + players.max;
  }

  /* NOTE 2026-12 (2.13, captures E2) : la fiche dynamique de Boom Royal disait « De 2 à 8 joueurs », « chacun pour soi »,
     « tour par tour » et « 20 min par manche », vrais du seul Plateau. Comme la carte du catalogue (modesOf de
     game-card.js), un jeu à modes dit ce que ses modes ont en commun : l'effectif de tous, le rythme et le but de
     chacun quand ils diffèrent ; format, manette et durée, propres à un mode, se taisent alors. Le but d'un mode n'est
     lu que si l'API le rend (`variants[].goal`) ; sans lui, la ligne « But » se tait plutôt que de dire celui du Plateau. */
  function modesSummary(game) {
    const raw = game && Array.isArray(game.variants) ? game.variants : [];
    const modes = taxonomy.variantsOf(game).length ? raw.filter(function (v) { return v && v.label; }) : [];
    if (!modes.length) return null;
    const words = function (key) {
      return modes.map(function (v) { return v[key]; }).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
    };
    const sized = modes.filter(function (v) { return v.players; });
    const f = cards.facts(game);
    const goals = words('goal');
    return {
      modes: modes,
      rhythms: words('mode'),
      goals: goals,
      goalKnown: modes.every(function (v) { return v.goal; }),
      mixed: words('mode').length > 1 || modes.some(function (v) { return v.format && v.format !== f.format; }),
      players: sized.length ? {
        min: Math.min.apply(null, sized.map(function (v) { return v.players.min; })),
        max: Math.max.apply(null, sized.map(function (v) { return v.players.max; })),
        teams: game.players && game.players.teams,
      } : game.players,
    };
  }

  /* « Plateau : tour par tour, Arcade : temps réel » : chaque mode avec son mot, en clair. */
  function perMode(summary, key, kind) {
    return summary.modes.map(function (v) { return v.label + ' : ' + taxonomy.label(kind, v[key]).toLowerCase(); }).join(', ');
  }

  function briefItems(game) {
    const f = cards.facts(game);
    const summary = modesSummary(game);
    const p = (summary && summary.players) || game.players || {};
    const count = p.min === p.max ? FULL_NUMBER.format(p.min) + (p.min > 1 ? ' joueurs' : ' joueur')
      : 'De ' + FULL_NUMBER.format(p.min) + ' à ' + FULL_NUMBER.format(p.max) + ' joueurs';
    const stages = f.stages ? ', ' + FULL_NUMBER.format(f.stages) + (f.stages > 1 ? ' niveaux' : ' niveau') : '';
    const turn = f.turnSeconds ? ' (' + f.turnSeconds + ' s pour jouer son tour)' : '';
    /* v1.7 (PROTOCOL.md §17.2, §17.3) : manches gagnantes d'un match, modes au choix de l'hôte du groupe. */
    const wins = f.rounds && f.rounds.wins > 1 ? ', premier à ' + f.rounds.wins : '';
    const single = f.format === 'match' && Boolean(f.rounds) && f.rounds.wins === 1;
    const variants = f.variants.length ? ['variants', String(f.variants.length), 'Modes', taxonomy.variantsLabel(game),
      f.variants.map(function (v) { return v.label; }).join(', ') + ' : l’hôte du groupe choisit avant la partie'] : null;
    const mixed = Boolean(summary && summary.mixed);
    let goal = ['goal', f.goal, 'But', taxonomy.label('goal', f.goal), taxonomy.hint('goal', f.goal)];
    if (summary && !summary.goalKnown) goal = null;
    else if (summary && summary.goals.length > 1) goal = ['goal', summary.goals[0], 'But', 'Selon le mode', perMode(summary, 'goal', 'goal')];
    else if (summary && summary.goals.length === 1) goal = ['goal', summary.goals[0], 'But', taxonomy.label('goal', summary.goals[0]), taxonomy.hint('goal', summary.goals[0])];
    const rhythm = summary && summary.rhythms.length > 1
      ? ['mode', summary.rhythms[0], 'Rythme', 'Selon le mode', perMode(summary, 'mode', 'mode')]
      : ['mode', f.mode, 'Rythme', taxonomy.label('mode', f.mode), taxonomy.hint('mode', f.mode) + turn];
    return [
      ['players', playersRange(p), 'Joueurs', count,
        p.teams ? 'Toute la salle, en ' + p.teams + ' équipes' : 'Un téléphone par joueur, rien à installer'],
      goal,
      /* 2.13.2 (chasse ch-site-relais D2) : un match à une seule manche gagnante se dit « Manche », comme make-pages.js. */
      !mixed && ['format', f.format, 'Format', taxonomy.label('format', single ? 'round' : f.format) + stages + wins, taxonomy.hint('format', single ? 'round' : f.format)],
      variants,
      rhythm,
      ['phone', f.phone, 'Téléphone', taxonomy.label('phone', f.phone), taxonomy.hint('phone', f.phone)],
      !mixed && ['family', f.family, 'Manette', cards.controlsLabel(game.controls), 'Dessinée sur ton téléphone, tenu en largeur'],
    ].filter(function (row) { return row && row[1] && row[3]; });
  }

  function briefBlock(game) {
    const art = window.ArcadianFilterArt;
    return el('section', { class: 'card brief', 'aria-labelledby': 'en-bref' }, [
      el('h2', { class: 'block__title', id: 'en-bref', text: 'En bref' }),
      el('ul', { class: 'brief__grid' }, briefItems(game).map(function (row) {
        /* NOTE 2026-11 : la manette est la vraie disposition du jeu ; la scène de la famille (catalogue) montre aussi
           les boutons en option, et « Joystick + 1 bouton » s'y lisait avec deux boutons. */
        const scene = row[0] === 'family' ? padSvg(game.controls) : art && art.scene(row[0], row[1]);
        return el('li', { class: 'brief__item', 'data-q': row[0], 'data-v': row[1] }, [
          scene && el('div', { class: 'brief__art', 'aria-hidden': 'true' }, [scene]),
          el('p', { class: 'brief__kicker', text: row[2] }),
          el('p', { class: 'brief__label', text: row[3] }),
          el('p', { class: 'brief__text', text: row[4] }),
        ]);
      })),
    ]);
  }

  function crumb() {
    return el('a', { class: 'crumb', href: '/games.html', text: '← Tous les jeux' });
  }

  function stat(value, label) {
    return el('li', { class: 'stat' }, [
      el('span', { class: 'stat__value', text: value }),
      el('span', { class: 'stat__label', text: label }),
    ]);
  }


  function step(strong, rest) {
    return el('li', {}, [el('strong', { text: strong }), rest]);
  }

  /* ---------- Galerie : la séquence en grand, les quatre images à la demande ---------- */
  const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 4l13 8-13 8z"/></svg>';
  const CLIP = 'clip';

  function generatedCover(game) {
    const canvas = el('canvas', { class: 'thumb', role: 'img', 'aria-label': 'Illustration du jeu ' + game.title });
    cards.drawThumb(canvas, game, 4);
    return el('div', { class: 'cover' }, [canvas]);
  }

  function playIcon() {
    const holder = document.createElement('div');
    holder.innerHTML = PLAY_ICON;
    return holder.firstChild;
  }

  function shotImage(url, className) {
    return el('img', { class: className, src: url, alt: '', width: 320, height: 180, decoding: 'async', loading: 'lazy' });
  }

  /* `current` vaut CLIP (la séquence) ou l'indice d'une image ; en mouvement réduit, la séquence attend un clic. */
  function gallery(game) {
    const media = cards.facts(game).media;
    if (!media) return generatedCover(game);
    /* NOTE 2026-11 : plus grande image de la fiche, donc son élément de plus grand affichage (LCP) : fetchpriority la
       demande en priorité dès sa création, au lieu d'attendre que la mise en page la déclare visible. */
    const still = el('img', { class: 'gallery__still', alt: 'Image du jeu ' + game.title, width: 320, height: 180, decoding: 'async', fetchpriority: 'high' });
    const clipCanvas = media.clip && el('canvas', { class: 'gallery__clip', role: 'img', 'aria-label': 'Séquence de jeu de ' + game.title });
    const player = clipCanvas && cards.clipPlayer(clipCanvas, media.clip);
    const toggle = player && el('button', { class: 'btn btn--sm gallery__toggle', type: 'button' });
    const stage = el('div', { class: 'cover gallery__stage' }, [still, clipCanvas]);
    /* Rendu plat (PROTOCOL.md §17.1) : aperçus lissés, sans le gros pixel des jeux d'avant. */
    const box = el('div', { class: 'gallery' + (cards.facts(game).render === 'flat' ? ' gallery--flat' : '') }, [stage]);
    let paused = cards.reducedMotion.matches;
    let current = player && !(paused && media.shots.length) ? CLIP : 0;
    let visible = true;
    const picks = [];

    function show() {
      const url = current === CLIP ? media.shots[0] : media.shots[current];
      if (url && still.getAttribute('src') !== url) still.src = url;
      box.classList.toggle('gallery--clip', current === CLIP);
      for (const pick of picks) pick.node.setAttribute('aria-pressed', String(pick.id === current));
      if (!player) return;
      /* Inactif sur une image fixe plutôt que caché : la rangée des vignettes ne change pas de largeur. */
      toggle.disabled = current !== CLIP;
      toggle.textContent = paused ? 'Lecture' : 'Pause';
      if (current === CLIP && !paused && visible) player.play();
      else player.stop();
    }

    function addPick(id, label, kids, extraClass) {
      const node = el('button', { class: 'gallery__pick' + (extraClass || ''), type: 'button', 'aria-label': label }, kids);
      node.addEventListener('click', function () {
        if (id === CLIP) paused = false;
        current = id;
        show();
      });
      picks.push({ id: id, node: node });
    }

    if (player) {
      addPick(CLIP, 'Voir la séquence de jeu', [media.shots[0] && shotImage(media.shots[0], ''), playIcon(), el('span', { text: 'Séquence' })], ' gallery__pick--clip');
      toggle.addEventListener('click', function () {
        paused = !paused;
        show();
      });
      /* Hors écran, la séquence s'arrête ; elle reprend en revenant, sauf si on l'a mise en pause. */
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          visible = entries[0].isIntersecting;
          show();
        }).observe(stage);
      }
    }
    media.shots.forEach(function (url, index) {
      addPick(index, 'Image ' + (index + 1) + ' sur ' + media.shots.length, [shotImage(url, '')]);
    });
    /* NOTE 2026-11 : le bouton Pause vit dans la rangée des vignettes ; posé sur l'image, il cachait le jeu (relecture). */
    const thumbs = picks.length > 1 && el('ul', { class: 'gallery__thumbs' }, picks.map(function (pick) { return el('li', {}, [pick.node]); }));
    if (thumbs || toggle) box.append(el('div', { class: 'gallery__bar' }, [thumbs, toggle]));
    show();
    return box;
  }

  function howSteps(game) {
    const secret = cards.facts(game).phone === 'secret';
    return el('ol', { class: 'how-steps' }, [
      step('Lance la partie', ' sur le grand écran.'),
      step('Chacun scanne le QR code', ' avec son téléphone.'),
      step('Jouez', secret ? ' : le téléphone est ta manette et ton écran secret.'
        : ' : le téléphone est ta manette.'),
    ]);
  }

  /* Ce que le téléphone fait en plus des commandes : prévenir au tour par tour (PROTOCOL.md §8.2), l'écran secret (§9.2). */
  function phoneNotes(game) {
    const gameFacts = cards.facts(game);
    const notes = [];
    if (gameFacts.mode !== 'realtime') {
      notes.push(el('p', { class: 'pad-note', text: 'À ton tour, ton téléphone affiche « À TOI ! ».' }));
    }
    /* Phase tous ensemble du mode mixte (SPEC.md §12, PROTOCOL.md §10.2) : la manette l'annonce ainsi. */
    if (gameFacts.mode === 'mixed') {
      notes.push(el('p', { class: 'pad-note', text: 'Parfois tout le monde joue : « TOUS ENSEMBLE ! ».' }));
    }
    /* Annonces de la manette en aventure et en coopération (PROTOCOL.md §11.2). */
    if (gameFacts.format === 'adventure') {
      notes.push(el('p', { class: 'pad-note', text: 'Il annonce chaque niveau' + (gameFacts.stages ? ' : « NIVEAU 2 / ' + gameFacts.stages + ' ».' : '.') }));
    }
    if (gameFacts.goal === 'coop') {
      notes.push(el('p', { class: 'pad-note', text: 'À la fin, il dit jusqu’où ton équipe est allée.' }));
    }
    if (gameFacts.phone === 'secret') {
      notes.push(el('p', { class: 'pad-note pad-note--secret' }, [cards.secretBadge(game),
        el('span', { text: ' Tes cartes, ton rôle ou un indice, pour toi seul.' })]));
    }
    return notes;
  }

  /* Mots-clés du créateur (PROTOCOL.md §10.1) et étiquette au-delà des puces : des liens vers la recherche du catalogue
     (q=). Rien si le jeu n'en porte pas (ancien serveur, jeu sans mot-clé).
     NOTE 2026-12 : l'étiquette passait par genre=, ignoré depuis le retrait des critères (games.js) : le lien ouvrait
     tout le catalogue. Elle cherche désormais son libellé, que la recherche connaît pour les jeux officiels. */
  function keywordsRow(game) {
    const gameFacts = cards.facts(game);
    const links = gameFacts.genres.slice(cards.GENRE_CHIPS).map(function (id) {
      return el('a', { class: 'keyword keyword--genre', href: '/games.html?q=' + encodeURIComponent(taxonomy.label('genre', id)),
        title: taxonomy.hint('genre', id), text: taxonomy.label('genre', id) });
    }).concat(gameFacts.tags.map(function (tag) {
      // Lien par l'identifiant (celui que cherche le catalogue), texte par le libellé accentué de taxonomy.js.
      const text = taxonomy.tagLabel ? taxonomy.tagLabel(tag) : tag;
      return el('a', { class: 'keyword', href: '/games.html?q=' + encodeURIComponent(tag), title: 'Chercher « ' + text + ' »', text: text });
    }));
    if (!links.length) return null;
    return el('div', { class: 'game-keywords' }, [el('span', { class: 'game-keywords__label', text: 'Mots-clés' })].concat(links));
  }

  /* Ce qu'on vit dans ce jeu, en une phrase (SPEC.md §14). Rien pour la manche chacun pour soi : la fiche d'un jeu de la
     v2.2.1 reste celle d'avant. */
  function formatNote(game) {
    const gameFacts = cards.facts(game);
    const parts = [];
    /* NOTE 2026-12 (2.12.1) : format et but sont ceux du mode par défaut ; « Les modes » dit ceux de chaque mode. */
    if (staticModes) {
      parts.push(taxonomy.variantsLabel(game) + ' de jeu au choix dans le groupe : ' +
        gameFacts.variants.map(function (v) { return v.label; }).join(', ') + '. Chacun a son but, son rythme et sa manette.');
      return el('p', { class: 'game-format', text: parts.join(' ') });
    }
    if (gameFacts.format === 'adventure') {
      parts.push(gameFacts.stages
        ? 'Une aventure en ' + gameFacts.stages + ' niveaux.'
        : 'Une aventure à niveaux.');
    }
    if (gameFacts.format === 'survival') {
      parts.push('Tiens le plus longtemps possible.');
      if (gameFacts.record) parts.push('Record à battre : ' + FULL_NUMBER.format(gameFacts.record) + '.');
    }
    /* Match en manches (PROTOCOL.md §17.3) : le noyau compte les manches, la fiche dit combien il en faut. */
    if (gameFacts.format === 'match') {
      const wins = gameFacts.rounds && gameFacts.rounds.wins;
      parts.push(wins > 1
        ? 'Le premier à ' + wins + ' manches gagnées l’emporte.'
        : wins === 1 ? 'Une seule manche décide.'
        : 'Un match en manches.');
    }
    if (gameFacts.goal === 'coop') parts.push('Tous ensemble contre le jeu.');
    /* Modes d'un même jeu (PROTOCOL.md §17.2) : l'hôte du groupe choisit ; noms écrits par le créateur. */
    if (gameFacts.variants.length) {
      parts.push(taxonomy.variantsLabel(game) + ' de jeu au choix dans le groupe : ' +
        gameFacts.variants.map(function (v) { return v.label; }).join(', ') + '.');
    }
    /* Toujours un nœud, caché s'il est vide : c'est un morceau vivant (liveParts), le record n'arrive qu'avec l'API. */
    return el('p', { class: 'game-format', text: parts.join(' '), hidden: !parts.length });
  }

  /* Habillage choisi par le créateur (SPEC.md §16) : le style toujours (néon par défaut), la musique si le jeu en déclare.
     L'hôte peut changer le style avant la partie : la fiche montre celui du créateur. */
  function lookRow(game) {
    const gameFacts = cards.facts(game);
    const item = function (kind, id, prefix) {
      return el('span', { class: 'look-tag look-tag--' + kind, title: taxonomy.hint(kind, id) },
        [cards.iconNode(kind, id), el('span', { text: prefix + taxonomy.label(kind, id) })]);
    };
    /* NOTE 2026-11 : un jeu en rendu plat (PROTOCOL.md §17.1) a sa propre direction artistique et ne prend aucun des
       dix styles (règle F19) : la fiche dit « Dessin plat » à la place du style. */
    const flat = gameFacts.render === 'flat';
    /* NOTE 2026-12 (2.13, captures E2) : « Habillage : Rendu : Dessin plat » était un mot du chantier ; un jeu plat a son
       propre monde (SPEC §16) et la fiche n'a rien à en dire de plus que ses images. */
    if (flat) return null;
    return el('div', { class: 'game-look' }, [
      el('span', { class: 'game-keywords__label', text: 'Habillage' }),
      flat ? item('render', 'flat', 'Rendu : ') : item('style', gameFacts.style, 'Style : '),
      /* NOTE 2026-11 : l'API rend « aucune » pour un jeu qui ne déclare rien ; « Sans musique » sur chaque fiche d'avant
         ne dirait rien d'utile, la rangée s'en tient au style. */
      gameFacts.music && gameFacts.music !== 'aucune' && item('music', gameFacts.music, 'Musique : '),
    ]);
  }

  /* Durée affichée selon le format : une manche, toute l'aventure, ou le temps au bout duquel une survie s'arrête. */
  const DURATION_LABELS = { round: 'Par manche', adventure: 'Toute l’aventure', survival: 'Au plus', match: 'Tout le match', single: 'Toute la partie' };
  /* 2.13.2 (chasse ch-site-relais D2) : un match à une seule manche gagnante dure « toute la partie », pas « tout le match ». */
  function durationKind(f) { return f.format === 'match' && f.rounds && f.rounds.wins === 1 ? 'single' : f.format; }

  /* Ce que seule l'API connaît (compteur, auteur, version, description) : refait sur place quand elle répond,
     sans toucher à la galerie, dont la séquence continue de jouer. */
  function liveParts(game) {
    const known = game.plays !== undefined && game.plays !== null;
    const plays = Number(game.plays) || 0;
    return {
      tags: el('div', { class: 'game-hero__tags' }, [
        game.official && el('span', { class: 'tag tag--green', text: 'Officiel' }),
        cards.secretBadge(game),
        /* NOTE 2026-12 (2.13, captures E2) : « Version 3 » était le compteur de révisions du serveur, un mot du chantier
           qui ne dit rien au joueur : la fiche ne le montre plus (l'API le rend toujours). */
      ]),
      author: el('p', { class: 'game-hero__author' }, game.author ? ['Créé par ', el('strong', { text: cards.authorName(game) })] : []),
      /* NOTE 2026-11 : joueurs et manette se lisent dans « En bref » ; les tuiles ne gardent que ce qu'il ne dit pas. */
      /* Un jeu à modes : la durée change d'un mode à l'autre (« Les modes » la dit pour chacun). */
      stats: el('ul', { class: 'stats' }, [
        !staticModes && !(modesSummary(game) || {}).mixed && stat(cards.durationLabel(game.duration), DURATION_LABELS[durationKind(cards.facts(game))]),
        stat(known ? FULL_NUMBER.format(plays) : '…', known && plays <= 1 ? 'Partie jouée' : 'Parties jouées'),
      ]),
      desc: el('p', { class: 'game-desc', text: game.description || staticDefinition, hidden: !(game.description || staticDefinition) }),
      format: formatNote(game),
    };
  }

  /* Le jeu affiché et ses morceaux vivants : la réponse de l'API complète la fiche de l'index statique. */
  let shown = null;
  let live = null;

  function completeGame(game) {
    const full = cards.withStatic(game, shown);
    if (!live || cards.look(shown) !== cards.look(full)) return renderGame(full);
    const next = liveParts(full);
    for (const key in next) live[key].replaceWith(next[key]);
    cards.syncRecord(root.querySelector('.game-hero__chips'), full);
    shown = full;
    live = next;
    root.setAttribute('aria-busy', 'false');
  }

  /* Fiche entière. Sans `options` (fiche lue dans l'index statique), la fiche reste « occupée » jusqu'à la réponse de
     l'API, qui complète compteur, auteur et description. */
  function renderGame(game) {
    shown = game;
    live = liveParts(game);
    if (!staticRoot) document.title = game.title + ' | Arcadian';
    /* NOTE 2026-12-22 (2.13.2, capture 04) : replaceChildren écrit « null » en texte pour un enfant nul (staticComprendre
       d'un jeu pixel) ; seuls les enfants présents passent. */
    root.replaceChildren.apply(root, [
      crumb(),
      el('section', { class: 'game-hero' }, [
        gallery(game),
        el('div', {}, [
          live.tags,
          el('h1', { class: 'title-xl game-hero__title', text: game.title }),
          el('p', { class: 'lead', text: game.tagline }),
          /* Les étiquettes (et le record d'une survie) seulement : format, but, rythme, manette, joueurs et durée ont
             leur place dans « En bref » et les tuiles. */
          el('ul', { class: 'chips game-hero__chips' }, cards.factChips(game, { full: true }).filter(function (chip) {
            return chip && /\bchip--(genre|record)\b/.test(chip.className);
          })),
          keywordsRow(game),
          lookRow(game),
          live.author,
          /* NOTE 2026-12 (S7, PROTOCOL §40.9) : la fiche ne lance plus le jeu. « Jouer en groupe » ouvre un
             groupe sur ce jeu (2.14.4 (D-488) : plus de formulaire) ; « S'entraîner seul » ouvre l'entraînement (§40.8). ?g= est
             DEPRECATED 2026-12 pour le site, sauf pour un jeu foule, qui a sa salle à lui (§12.1). Mêmes liens que
             playButtons de scripts/make-pages.js. */
          el('div', { class: 'game-hero__actions' }, game.players && game.players.teams ? [
            el('a', { class: 'btn btn--primary btn--lg', href: '/play.html?g=' + encodeURIComponent(game.slug), rel: 'nofollow', text: 'Lancer la partie' }),
          ] : [
            /* NOTE 2026-12-19 (2.13.1, demande du propriétaire : des visuels parlants partout où l'on choisit) : chaque
               bouton porte le dessin de son entrée, le même que sur la page Groupes. */
            el('a', { class: 'btn btn--primary btn--lg', href: '/play.html?propose=' + encodeURIComponent(game.slug), rel: 'nofollow' }, [
              optionIcon('groupe.creer'), document.createTextNode('Jouer en groupe'),
            ]),
            el('a', { class: 'btn btn--lg', href: '/play.html?seul=' + encodeURIComponent(game.slug), rel: 'nofollow' }, [
              optionIcon('groupe.entrainement'), document.createTextNode('S’entraîner seul'),
            ]),
          ]),
          /* NOTE 2026-12 (2.13.2, VAGUE-2 §19, PROTOCOL §64) : les réglages d'un événement ont leur page ; la fiche n'en
             garde qu'un bouton discret, le même que data-event de la fiche statique (make-pages.js). */
          el('p', { class: 'game-hero__event', 'data-event': '' }, [
            el('a', { class: 'btn btn--ghost btn--sm', href: '/evenement.html?g=' + encodeURIComponent(game.slug), rel: 'nofollow', text: 'Organiser un événement' }),
          ]),
        ]),
      ]),
      live.stats,
      staticBrief || briefBlock(game),
      el('div', { class: staticModes ? 'game-cols game-cols--modes' : 'game-cols' }, [
        el('section', { class: 'card' }, [
          el('h2', { class: 'block__title', text: 'Le jeu' }),
          live.desc,
          live.format,
          staticComprendre || staticLaunch ? null : howSteps(game),
        ]),
        staticComprendre ? null : staticModes || padCard(game),
      ]),
      /* « Bien comprendre le jeu » : déroulé d'une partie, modes, commandes, objets, persos (make-pages.js) ; un jeu sans
         elle (pixel, ou créé hors de sdk/games) garde « Le jeu » et « Comment jouer » à côté. */
      staticComprendre,
      ...keptSections,
      // NOTE 2026-12 (2.13.1, S46) : « Envie d'une variante ? » menait au Studio, retiré du site (DEPRECATED 2026-12) ; la
      //   carte invite désormais à demander à l'équipe un jeu fait pour soi.
      el('section', { class: 'card remix' }, [
        el('div', {}, [
          el('h2', { class: 'block__title', text: 'Un jeu fait pour vous ?' }),
          el('p', { text: 'Anniversaire, séminaire, classe : décris ton idée.' }),
        ]),
        el('a', { class: 'btn', href: '/sur-mesure.html', text: 'Demander un jeu' }),
      ]),
    ].filter(Boolean));
    root.setAttribute('aria-busy', String(!game.options));
  }

  function renderLoading() {
    root.setAttribute('aria-busy', 'true');
    root.replaceChildren(
      crumb(),
      el('div', { class: 'game-hero', 'aria-hidden': 'true' }, [
        el('div', { class: 'cover skeleton' }),
        el('div', {}, [
          el('div', { class: 'skeleton sk-hero-title' }),
          el('div', { class: 'skeleton sk-hero-line' }),
          el('div', { class: 'skeleton sk-hero-line sk-line--short' }),
          el('div', { class: 'skeleton sk-hero-btn' }),
        ]),
      ]),
    );
  }

  function renderState(seed, title, text, actions) {
    root.setAttribute('aria-busy', 'false');
    root.replaceChildren(
      crumb(),
      el('div', { class: 'card state', role: 'alert' }, [
        cards.stateIcon(seed, '#ff2d75'),
        el('h1', { class: 'state__title', text: title }),
        el('p', { class: 'state__text', text: text }),
        el('div', { class: 'state__actions' }, actions),
      ]),
    );
  }

  function catalogLink(primary) {
    return el('a', { class: 'btn' + (primary ? ' btn--primary' : ''), href: '/games.html', text: 'Voir tous les jeux' });
  }

  function load() {
    if (!slug) {
      renderState('introuvable', 'Jeu introuvable', 'Ce lien ne désigne aucun jeu. Choisis-en un dans le catalogue.', [catalogLink(true)]);
      return;
    }
    if (!staticRoot) renderLoading();
    shown = null;
    live = null;
    let answered = false;
    /* Jeu officiel : sa fiche s'affiche tout de suite depuis l'index statique, l'API la complète ensuite. */
    cards.officialCards().then(function (games) {
      const found = games.find(function (game) { return game.slug === slug; });
      if (found && !answered) renderGame(found);
    });
    /* Le premier maillon vit dans la chaîne : une API absente (script non chargé) finit dans le même état d'erreur. */
    Promise.resolve()
      .then(function () { return window.ArcadianAPI.get('/games/' + encodeURIComponent(slug)); })
      .then(function (data) {
        answered = true;
        if (shown) completeGame(data.game);
        else renderGame(data.game);
      })
      .catch(function (error) {
        answered = true;
        /* La fiche de l'index reste lisible : seuls le compteur et l'auteur, que l'API donne, manquent. */
        if (shown && !(error && error.status === 404 && error.fromApi)) {
          console.error(error);
          root.setAttribute('aria-busy', 'false');
          return;
        }
        /* Seul un 404 de notre API dit que le jeu n'existe pas ; celui d'un hébergeur qui démarre ne dit rien du jeu. */
        if (error && error.status === 404 && error.fromApi) {
          renderState('introuvable', 'Jeu introuvable', 'Ce jeu n’existe pas, ou il n’est plus publié.', [catalogLink(true)]);
          return;
        }
        console.error(error);
        const retry = el('button', { class: 'btn btn--primary', type: 'button', text: 'Réessayer' });
        retry.addEventListener('click', load);
        renderState('erreur', 'Fiche indisponible', 'Le jeu n’a pas pu être chargé. Vérifie ta connexion, puis réessaie.', [retry, catalogLink(false)]);
      });
  }

  load();
})();
