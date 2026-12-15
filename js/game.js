/* Arcadian — fiche d'un jeu (game.html?g=slug pour un jeu créé, /jeux/<slug>.html pour un jeu officiel).
   Rôle : présenter un jeu (galerie de gameplay, puces, manette), le lancer, le personnaliser pour un événement.
   Contrat : jeu officiel affiché d'abord depuis l'index statique (ArcadianCards.officialCards), puis GET /games/:slug
     (PROTOCOL.md §5) complète sur place compteur, auteur, version, description et réglages ; media, genre, mode,
     turnSeconds, phoneScreen selon PROTOCOL.md §8.3, §8.4 et §9.2, genres, tags et mode mixed selon §10.4, lus par
     window.ArcadianCards (/js/game-card.js) ; libellés par window.ArcadianTaxonomy (/js/taxonomy.js) ; POST /events
     pour le lien de partie. Mots-clés : liens vers /games.html?q=<mot-clé> (la recherche du catalogue). Format, but,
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
  const keptSections = staticRoot ? Array.from(staticRoot.querySelectorAll('[data-keep]')) : [];
  /* « Pour lancer la partie » (data-launch) redit les étapes de « Le jeu » (howSteps) : la fiche riche n'en garde qu'une. */
  keptSections.forEach(function (section) {
    section.querySelectorAll('[data-launch]').forEach(function (node) { node.remove(); });
  });
  /* Lue avant que la fiche riche ne remplace le contenu statique : renderGame peut passer deux fois. */
  const staticHowto = readHowto(staticRoot);
  /* NOTE 2026-12 (2.12.1) : un jeu à modes (Boom Royal) a, dans sa fiche statique, un « En bref » qui dit chaque fait
     mode par mode (data-brief-modes) et une section « Les modes » (data-modes : but, rythme, manette, commandes et
     astuces de chaque mode). L'API ne rend ni le but, ni la manette, ni les commandes d'un mode : la fiche riche reprend
     ces deux blocs tels quels au lieu de redire ceux du seul mode par défaut (« Chacun pour soi, tour par tour »). */
  const staticBrief = staticRoot ? staticRoot.querySelector('[data-brief-modes]') : null;
  const staticModes = keptSections.find(function (section) { return section.hasAttribute('data-modes'); }) || null;
  if (staticModes) keptSections.splice(keptSections.indexOf(staticModes), 1);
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

  /* Palette de SPEC.md §7 : une option `color` vaut l'un de ces noms. */
  const PALETTE = {
    white: ['#ffffff', 'Blanc'], gray: ['#6b6b80', 'Gris'], pink: ['#ff2d75', 'Rose'], cyan: ['#00f5ff', 'Cyan'],
    green: ['#39ff14', 'Vert'], yellow: ['#ffd700', 'Jaune'], orange: ['#ff6b35', 'Orange'], purple: ['#9945ff', 'Violet'],
    red: ['#ff1744', 'Rouge'], blue: ['#2d7dff', 'Bleu'], bg: ['#0a0a12', 'Fond'], panel: ['#0f0f1a', 'Panneau'], black: ['#000000', 'Noir'],
  };
  /* Invisibles sur le fond du jeu : proposées seulement si le créateur en a fait la valeur par défaut. */
  const DARK_COLORS = ['bg', 'panel', 'black'];
  const EVENT_TITLE_MAX = 60;
  const COPIED_FEEDBACK_MS = 2000;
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
    ];
    return el('section', { class: 'card' }, parts.concat(notes));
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

  function briefItems(game) {
    const f = cards.facts(game);
    const p = game.players || {};
    const count = p.min === p.max ? FULL_NUMBER.format(p.min) + (p.min > 1 ? ' joueurs' : ' joueur')
      : 'De ' + FULL_NUMBER.format(p.min) + ' à ' + FULL_NUMBER.format(p.max) + ' joueurs';
    const stages = f.stages ? ', ' + FULL_NUMBER.format(f.stages) + (f.stages > 1 ? ' niveaux' : ' niveau') : '';
    const turn = f.turnSeconds ? ' (' + f.turnSeconds + ' s pour jouer son tour)' : '';
    /* v1.7 (PROTOCOL.md §17.2, §17.3) : manches gagnantes d'un match, modes au choix dans le salon. */
    const wins = f.rounds && f.rounds.wins > 1 ? ', premier à ' + f.rounds.wins : '';
    const variants = f.variants.length ? ['variants', String(f.variants.length), 'Modes', taxonomy.variantsLabel(game),
      f.variants.map(function (v) { return v.label; }).join(', ') + ' : l’organisateur choisit dans le salon'] : null;
    return [
      ['players', playersRange(p), 'Joueurs', count,
        p.teams ? 'Toute la salle, en ' + p.teams + ' équipes' : 'Un téléphone par joueur, rien à installer'],
      ['goal', f.goal, 'But', taxonomy.label('goal', f.goal), taxonomy.hint('goal', f.goal)],
      ['format', f.format, 'Format', taxonomy.label('format', f.format) + stages + wins, taxonomy.hint('format', f.format)],
      variants,
      ['mode', f.mode, 'Rythme', taxonomy.label('mode', f.mode), taxonomy.hint('mode', f.mode) + turn],
      ['phone', f.phone, 'Téléphone', taxonomy.label('phone', f.phone), taxonomy.hint('phone', f.phone)],
      ['family', f.family, 'Manette', cards.controlsLabel(game.controls), 'Dessinée sur ton téléphone, tenu en largeur'],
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

  function field(id, label, control, hint, wide) {
    return el('div', { class: 'field' + (wide ? ' field--wide' : '') }, [
      el('label', { for: id, id: id + '-label', text: label }),
      control,
      hint && el('span', { class: 'field__hint', text: hint }),
    ]);
  }

  /* Un constructeur par type de SPEC.md §9. Chacun rend { node, read } ; read() donne la valeur au format attendu par le jeu. */
  const OPTION_BUILDERS = {
    range: function (id, def) {
      const input = el('input', { id: id, type: 'range', min: def.min, max: def.max, step: 1, value: def.default });
      const output = el('output', { for: id, text: String(def.default) });
      input.addEventListener('input', function () { output.textContent = input.value; });
      return {
        node: field(id, def.label, el('div', { class: 'opt-range' }, [input, output]), 'De ' + def.min + ' à ' + def.max),
        read: function () { return Number(input.value); },
      };
    },
    text: function (id, def) {
      const input = el('input', { id: id, class: 'input', type: 'text', maxlength: def.max, value: def.default, autocomplete: 'off' });
      return {
        node: field(id, def.label, input, def.max ? def.max + ' caractères au plus, affichés dans le jeu' : 'Affiché dans le jeu'),
        read: function () { return input.value; },
      };
    },
    color: function (id, def) {
      const group = el('div', { class: 'opt-colors', role: 'radiogroup', 'aria-labelledby': id + '-label' });
      for (const name in PALETTE) {
        if (DARK_COLORS.includes(name) && name !== def.default) continue;
        const swatch = el('span');
        swatch.style.setProperty('--swatch', PALETTE[name][0]);
        group.append(el('span', { class: 'opt-color', title: PALETTE[name][1] }, [
          el('input', { type: 'radio', name: id, value: name, 'aria-label': PALETTE[name][1], checked: name === def.default }),
          swatch,
        ]));
      }
      return {
        node: field(id, def.label, group),
        read: function () {
          const picked = group.querySelector('input:checked');
          return picked ? picked.value : def.default;
        },
      };
    },
    toggle: function (id, def) {
      const input = el('input', { id: id, type: 'checkbox', checked: def.default === true });
      const status = el('span', { class: 'opt-toggle__state' });
      const sync = function () { status.textContent = input.checked ? 'Activé' : 'Désactivé'; };
      input.addEventListener('change', sync);
      sync();
      return {
        node: field(id, def.label, el('span', { class: 'opt-toggle' }, [input, el('span', { class: 'opt-toggle__track' }), status])),
        read: function () { return input.checked; },
      };
    },
    choice: function (id, def) {
      const choices = Array.isArray(def.choices) ? def.choices : [];
      const select = el('select', { id: id, class: 'select' }, choices.map(function (choice, index) {
        return el('option', { value: index, text: String(choice), selected: choice === def.default });
      }));
      return {
        node: field(id, def.label, select),
        /* On relit le tableau d'origine : la valeur garde son type exact, que le serveur compare tel quel. */
        read: function () { return select.selectedIndex < 0 ? def.default : choices[select.selectedIndex]; },
      };
    },
  };

  /* Le presse-papiers moderne n'existe pas hors contexte sécurisé (http sur une IP locale) et peut refuser
     l'écriture selon les permissions : l'ancienne commande prend alors le relais. */
  function copyLink(input) {
    const legacy = function () {
      input.select();
      return document.execCommand('copy') ? Promise.resolve() : Promise.reject(new Error('copie refusée'));
    };
    return navigator.clipboard ? navigator.clipboard.writeText(input.value).catch(legacy) : legacy();
  }

  function loginUrl() {
    return '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
  }

  /* Le QR code vient du générateur du SDK (/sdk/host/qr.js), celui du salon : pas de second encodeur ici.
     C'est un confort : s'il manque ou échoue, le lien seul reste affiché, jamais l'inverse. */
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
    const size = rows.length;
    const canvas = el('canvas', { width: size, height: size, role: 'img', 'aria-label': 'QR code du lien de la partie' });
    const c = canvas.getContext('2d');
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, size, size);
    c.fillStyle = '#000000';
    rows.forEach(function (row, y) {
      for (let x = 0; x < row.length; x++) if (row[x]) c.fillRect(x, y, 1, 1);
    });
    return el('div', { class: 'share__qr' }, [canvas]);
  }

  function shareBlock(event) {
    const url = String(window.ARCADIAN.SITE_URL).replace(/\/+$/, '') + '/play.html?e=' + encodeURIComponent(event.code);
    const input = el('input', { class: 'input', type: 'text', readonly: true, value: url, 'aria-label': 'Lien de la partie' });
    const copy = el('button', { class: 'btn btn--green', type: 'button', text: 'Copier le lien' });
    input.addEventListener('focus', function () { input.select(); });
    copy.addEventListener('click', function () {
      copyLink(input).then(function () {
        copy.textContent = 'Lien copié';
        setTimeout(function () { copy.textContent = 'Copier le lien'; }, COPIED_FEEDBACK_MS);
      }, function () {
        input.select();
        copy.textContent = 'Copie-le à la main';
      });
    });
    return el('div', { class: 'share' }, [
      el('div', {}, [
        el('h3', { class: 'share__title', text: 'Ta partie est prête' }),
        el('p', { class: 'share__text', text: 'Ouvre ce lien sur l’écran de ta soirée, ou scanne le QR code pour l’envoyer : il lance « ' + event.title + ' » avec tes réglages.' }),
        el('div', { class: 'share__row' }, [input, copy]),
        el('div', { class: 'share__actions' }, [
          el('a', { class: 'btn btn--primary', href: url, text: 'Ouvrir la partie' }),
          el('span', { class: 'share__code' }, ['Code ', el('strong', { text: event.code })]),
        ]),
      ]),
      qrBox(url),
    ]);
  }

  function customBlock(game) {
    const api = window.ArcadianAPI;
    const defs = game.options || {};
    const readers = {};
    const submitLabel = 'Créer mon lien de partie';
    const title = el('input', {
      id: 'event-title', class: 'input', type: 'text', required: true, maxlength: EVENT_TITLE_MAX,
      /* Un nom fait uniquement d'espaces passerait `required` puis serait refusé par le serveur. */
      pattern: '.*\\S.*', title: 'Donne un nom à ton événement', placeholder: 'Soirée jeux du vendredi', autocomplete: 'off',
    });
    const grid = el('div', { class: 'custom__grid' }, [
      field('event-title', 'Nom de l’événement', title, 'Affiché à tes invités quand la partie s’ouvre', true),
    ]);
    for (const key in defs) {
      const build = OPTION_BUILDERS[defs[key] && defs[key].type];
      if (!build) continue;
      const built = build('opt-' + key, defs[key]);
      readers[key] = built.read;
      grid.append(built.node);
    }
    const submit = el('button', { class: 'btn btn--primary', type: 'submit', text: submitLabel });
    const hint = el('p', { class: 'custom__hint' }, api.session()
      ? ['Le lien s’ouvre sur n’importe quel écran, autant de fois que tu veux.']
      : ['Connexion requise pour créer un événement. ', el('a', { href: loginUrl(), text: 'Se connecter' })]);
    const feedback = el('div', { 'aria-live': 'polite' });
    const form = el('form', {}, [grid, el('div', { class: 'custom__submit' }, [submit, hint]), feedback]);

    function loginNotice() {
      return el('p', { class: 'notice notice--error' }, [
        'Connecte-toi pour créer ton événement : tes réglages seront à refaire au retour. ',
        el('a', { href: loginUrl(), text: 'Se connecter' }),
      ]);
    }

    form.addEventListener('submit', function (submitEvent) {
      submitEvent.preventDefault();
      /* Sans session, l'appel finirait en 401 : autant le dire tout de suite, sans aller-retour réseau. */
      if (!api.session()) {
        feedback.replaceChildren(loginNotice());
        return;
      }
      const options = {};
      for (const key in readers) options[key] = readers[key]();
      submit.disabled = true;
      submit.textContent = 'Création…';
      feedback.replaceChildren();
      /* Une écriture n'est jamais relancée (api.js) : la page attend d'abord que le serveur, peut-être rendormi depuis l'affichage, réponde. */
      api.wake()
        .then(function () { return api.post('/events', { slug: game.slug, options: options, title: title.value.trim() }); })
        .then(function (data) {
          const share = shareBlock(data.event);
          feedback.replaceChildren(share);
          /* Sans `behavior` : le défilement suit le CSS du site, donc reste instantané si l'utilisateur a réduit les animations. */
          share.scrollIntoView({ block: 'nearest' });
        }, function (error) {
          /* Session expirée entre l'affichage et l'envoi : même invitation que sans session. */
          feedback.replaceChildren(error.status === 401 ? loginNotice() : el('p', { class: 'notice notice--error', text: error.message }));
        })
        .finally(function () {
          submit.disabled = false;
          submit.textContent = submitLabel;
        });
    });

    return el('section', { class: 'card custom' }, [
      el('h2', { class: 'block__title neon-pink', text: 'Personnaliser pour ton événement' }),
      el('p', { class: 'custom__lead', text: Object.keys(readers).length
        ? 'Bar, anniversaire, soirée d’équipe : règle le jeu à ta façon, donne un nom à l’événement et récupère un lien à ouvrir le jour J.'
        : 'Bar, anniversaire, soirée d’équipe : donne un nom à l’événement et récupère un lien à ouvrir le jour J.' }),
      form,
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
      step('Lance la partie', ' sur un grand écran : télé, ordinateur ou vidéoprojecteur.'),
      step('Chacun scanne le QR code', ' avec son téléphone. Rien à installer.'),
      step('Jouez', secret ? ' : chaque téléphone devient une manette et montre à son joueur ce que lui seul doit voir.'
        : ' : chaque téléphone devient une manette.'),
    ]);
  }

  /* Ce que le téléphone fait en plus des commandes : prévenir au tour par tour (PROTOCOL.md §8.2), l'écran secret (§9.2). */
  function phoneNotes(game) {
    const gameFacts = cards.facts(game);
    const notes = [el('p', { class: 'pad-note', text: 'Voici ce qui s’affiche sur le téléphone de chaque joueur.' })];
    if (gameFacts.mode !== 'realtime') {
      notes.push(el('p', { class: 'pad-note', text: 'Chacun son tour : ton téléphone vibre et affiche « À TOI ! » quand c’est à toi de jouer.' }));
    }
    /* Phase tous ensemble du mode mixte (SPEC.md §12, PROTOCOL.md §10.2) : la manette l'annonce ainsi. */
    if (gameFacts.mode === 'mixed') {
      notes.push(el('p', { class: 'pad-note', text: 'Par moments, tout le monde joue en même temps : ton téléphone affiche « TOUS ENSEMBLE ! ».' }));
    }
    /* Annonces de la manette en aventure et en coopération (PROTOCOL.md §11.2). */
    if (gameFacts.format === 'adventure') {
      notes.push(el('p', { class: 'pad-note', text: 'Entre deux niveaux, ton téléphone affiche celui qui commence' +
        (gameFacts.stages ? ' : « NIVEAU 2 / ' + gameFacts.stages + ' ».' : '.') }));
    }
    if (gameFacts.goal === 'coop') {
      notes.push(el('p', { class: 'pad-note', text: 'À la fin, ton téléphone annonce « VICTOIRE » ou « DÉFAITE » : pour toute l’équipe.' }));
    }
    if (gameFacts.phone === 'secret') {
      notes.push(el('p', { class: 'pad-note pad-note--secret' }, [cards.secretBadge(game),
        el('span', { text: ' Ton téléphone te montre aussi ce que toi seul dois voir : tes cartes, ton rôle ou un indice.' })]));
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
      parts.push(taxonomy.variantsLabel(game) + ' de jeu au choix dans le salon : ' +
        gameFacts.variants.map(function (v) { return v.label; }).join(', ') + '. Chacun a son but, son rythme et sa manette.');
      return el('p', { class: 'game-format', text: parts.join(' ') });
    }
    if (gameFacts.format === 'adventure') {
      parts.push(gameFacts.stages
        ? 'Une aventure en ' + gameFacts.stages + ' niveaux à enchaîner : arrive au bout pour finir le jeu.'
        : 'Une aventure à niveaux : arrive au bout pour finir le jeu.');
    }
    if (gameFacts.format === 'survival') {
      parts.push('Tiens le plus longtemps possible : la partie s’arrête quand plus personne n’est en jeu.');
      if (gameFacts.record) parts.push('Record à battre : ' + FULL_NUMBER.format(gameFacts.record) + '.');
    }
    /* Match en manches (PROTOCOL.md §17.3) : le noyau compte les manches, la fiche dit combien il en faut. */
    if (gameFacts.format === 'match') {
      const wins = gameFacts.rounds && gameFacts.rounds.wins;
      parts.push(wins > 1
        ? 'Un match en manches : le premier à ' + wins + ' manches gagnées l’emporte.'
        : 'Un match en manches : le noyau compte les manches gagnées de chacun.');
    }
    if (gameFacts.goal === 'coop') parts.push('Toi et tes amis contre le jeu : vous gagnez ou vous perdez ensemble.');
    /* Modes d'un même jeu (PROTOCOL.md §17.2) : l'organisateur choisit au salon ; noms écrits par le créateur. */
    if (gameFacts.variants.length) {
      parts.push(taxonomy.variantsLabel(game) + ' de jeu au choix dans le salon : ' +
        gameFacts.variants.map(function (v) { return v.label; }).join(', ') + '.');
    }
    /* Toujours un nœud, caché s'il est vide : c'est un morceau vivant (liveParts), le record n'arrive qu'avec l'API. */
    return el('p', { class: 'game-format', text: parts.join(' '), hidden: !parts.length });
  }

  /* Habillage choisi par le créateur (SPEC.md §16) : le style toujours (néon par défaut), la musique si le jeu en déclare.
     L'organisateur peut changer le style au salon : la fiche montre celui du créateur. */
  function lookRow(game) {
    const gameFacts = cards.facts(game);
    const item = function (kind, id, prefix) {
      return el('span', { class: 'look-tag look-tag--' + kind, title: taxonomy.hint(kind, id) },
        [cards.iconNode(kind, id), el('span', { text: prefix + taxonomy.label(kind, id) })]);
    };
    /* NOTE 2026-11 : un jeu en rendu plat (PROTOCOL.md §17.1) a sa propre direction artistique et ne prend aucun des
       dix styles (règle F19) : la fiche dit « Dessin plat » à la place du style. */
    const flat = gameFacts.render === 'flat';
    return el('div', { class: 'game-look' }, [
      el('span', { class: 'game-keywords__label', text: 'Habillage' }),
      flat ? item('render', 'flat', 'Rendu : ') : item('style', gameFacts.style, 'Style : '),
      /* NOTE 2026-11 : l'API rend « aucune » pour un jeu qui ne déclare rien ; « Sans musique » sur chaque fiche d'avant
         ne dirait rien d'utile, la rangée s'en tient au style. */
      gameFacts.music && gameFacts.music !== 'aucune' && item('music', gameFacts.music, 'Musique : '),
    ]);
  }

  /* Durée affichée selon le format : une manche, toute l'aventure, ou le temps au bout duquel une survie s'arrête. */
  const DURATION_LABELS = { round: 'Par manche', adventure: 'Toute l’aventure', survival: 'Au plus', match: 'Tout le match' };

  /* Réglages et lien d'événement passent par le serveur : en attendant sa réponse, leur place est gardée. */
  function customWaiting() {
    return el('section', { class: 'card custom' }, [
      el('h2', { class: 'block__title neon-pink', text: 'Personnaliser pour ton événement' }),
      el('p', { class: 'custom__lead', text: 'Les réglages du jeu arrivent dès que le serveur répond.' }),
      el('div', { class: 'skeleton sk-hero-line', 'aria-hidden': 'true' }),
      el('div', { class: 'skeleton sk-hero-btn', 'aria-hidden': 'true' }),
    ]);
  }

  function customUnavailable() {
    const retry = el('button', { class: 'btn btn--primary', type: 'button', text: 'Réessayer' });
    retry.addEventListener('click', load);
    const next = el('section', { class: 'card custom', role: 'status' }, [
      el('h2', { class: 'block__title neon-pink', text: 'Personnaliser pour ton événement' }),
      el('p', { class: 'custom__lead', text: 'Le serveur n’a pas répondu : réglages et lien d’événement attendent son retour.' }),
      retry,
    ]);
    live.custom.replaceWith(next);
    live.custom = next;
    root.setAttribute('aria-busy', 'false');
  }

  /* Ce que seule l'API connaît (compteur, auteur, version, description, réglages) : refait sur place quand elle répond,
     sans toucher à la galerie, dont la séquence continue de jouer. */
  function liveParts(game) {
    const known = game.plays !== undefined && game.plays !== null;
    const plays = Number(game.plays) || 0;
    return {
      tags: el('div', { class: 'game-hero__tags' }, [
        game.official && el('span', { class: 'tag tag--green', text: 'Officiel' }),
        cards.secretBadge(game),
        game.version && el('span', { class: 'tag', text: 'Version ' + game.version }),
      ]),
      author: el('p', { class: 'game-hero__author' }, game.author ? ['Créé par ', el('strong', { text: cards.authorName(game) })] : []),
      /* NOTE 2026-11 : joueurs et manette se lisent dans « En bref » ; les tuiles ne gardent que ce qu'il ne dit pas. */
      /* Un jeu à modes : la durée change d'un mode à l'autre (« Les modes » la dit pour chacun). */
      stats: el('ul', { class: 'stats' }, [
        !staticModes && stat(cards.durationLabel(game.duration), DURATION_LABELS[cards.facts(game).format]),
        stat(known ? FULL_NUMBER.format(plays) : '…', known && plays <= 1 ? 'Partie jouée' : 'Parties jouées'),
      ]),
      desc: el('p', { class: 'game-desc', text: game.description || '', hidden: !game.description }),
      format: formatNote(game),
      custom: game.options ? customBlock(game) : customWaiting(),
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

  /* Fiche entière. Sans `options` (fiche lue dans l'index statique), les réglages attendent la réponse de l'API. */
  function renderGame(game) {
    shown = game;
    live = liveParts(game);
    if (!staticRoot) document.title = game.title + ' | Arcadian';
    root.replaceChildren(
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
          el('div', { class: 'game-hero__actions' }, [
            el('a', { class: 'btn btn--primary btn--lg', href: '/play.html?g=' + encodeURIComponent(game.slug), text: 'Lancer la partie' }),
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
          howSteps(game),
        ]),
        staticModes || padCard(game),
      ]),
      ...keptSections,
      live.custom,
      // NOTE 2026-11 : aucune IA n'écrit encore de jeu ; le Studio en démonstration assemble des gabarits.
      el('section', { class: 'card remix' }, [
        el('div', {}, [
          el('h2', { class: 'block__title', text: 'Envie d’une variante ?' }),
          el('p', { text: 'Pars de ce jeu : le Studio, en démonstration, assemble une variante à partir de gabarits.' }),
        ]),
        el('a', { class: 'btn', href: '/studio.html?remix=' + encodeURIComponent(game.slug), text: 'Essayer le Studio (démo)' }),
      ]),
    );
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
        /* La fiche de l'index reste lisible ; seuls les réglages, qui demandent le serveur, proposent de réessayer. */
        if (shown && !(error && error.status === 404 && error.fromApi)) {
          console.error(error);
          return customUnavailable();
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
