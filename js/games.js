/* Arcadian — catalogue (games.html) : recherche, tri, panneau « Trouve ton jeu » et grille des cartes.
   Rôle : afficher les jeux publiés et laisser choisir, par questions simples à grands boutons illustrés (QUESTIONS), le
     nombre de joueurs, le but, l'ambiance (genre), le format, le rythme (mode), l'usage du téléphone et la manette. Format
     et but (PROTOCOL.md §11.3) se lisent par cards.facts : absents, manche et chacun pour soi. Dessins des boutons :
     window.ArcadianFilterArt.scene(question, id) (filter-art.js) ; s'il manque ou rend null, le pictogramme de taxonomy.js.
   Contrat : les jeux officiels s'affichent d'abord depuis l'index statique (ArcadianCards.officialCards, un seul fetch
     de web/assets/games/index.json), puis un appel GET /games?sort=&q= (PROTOCOL.md §5) par recherche ou par tri fait
     foi et se fusionne sans tout redessiner. Les choix filtrent ensuite dans le navigateur, sur mode (mixed compris),
     genres, controls, players et phoneScreen (PROTOCOL.md §8.3, §9.2, §10.4), sans nouvel appel ; l'ambiance retient
     une étiquette à n'importe quel rang et la recherche locale couvre les mots-clés, comme GET /games ; chaque bouton
     dit combien de jeux il donnerait avec les autres choix, et s'atténue à zéro (is-empty). Libellés : window.ArcadianTaxonomy ; cartes :
     window.ArcadianCards (chargés avant). L'adresse garde l'état : q, sort, format, goal, mode, genre, pad, players, phone.
   Invariants : une réponse lente n'écrase jamais une recherche plus récente ; une carte déjà affichée n'est ni recréée ni
     déplacée par une réponse tardive (REORDER_WINDOW_MS) ; un choix est un vrai bouton (aria-pressed), un seul par
     critère, et un second appui le retire ; sans aucun choix, tous les jeux s'affichent.
   Testé par : scripts/test-api.js (uiMarket) et scripts/test-wake.js (catalogScenario). */
(function () {
  'use strict';

  const cards = window.ArcadianCards;
  const taxonomy = window.ArcadianTaxonomy;
  const el = cards.el;
  const SKELETON_COUNT = 6;
  const SEARCH_DELAY_MS = 250;
  /* Une réponse de l'API arrivée dans ce délai après les cartes de l'index peut encore les remettre dans son ordre ;
     plus tard (serveur qui se réveillait), on regarde déjà : les cartes restent en place, les nouvelles vont à la fin. */
  const REORDER_WINDOW_MS = 1500;
  /* Valeur de la puce « Tous » d'une rangée : pas de filtre. */
  const ALL = '';
  /* NOTE 2026-11 : phrases propres au panneau, que taxonomy.js n'a pas (ses manettes n'ont qu'un libellé, ses usages du
     téléphone ne connaissent pas la saisie). Sans phrase, un bouton de manette laissait un grand vide sous son libellé. */
  const PAD_HINTS = {
    dpad: 'Haut, bas, gauche, droite',
    stick: 'Le pouce glisse partout',
    lr: 'Deux flèches, rien de plus',
    tap: 'Un gros bouton à frapper',
    abcd: 'Quatre boutons pour choisir',
    ab: 'Deux gros boutons côte à côte',
  };
  function withHint(entry) {
    return Object.assign({}, entry, { hint: PAD_HINTS[entry.id] || '' });
  }
  const WRITE_TAG = 'ecriture';
  const WRITE = { id: 'text', label: 'On écrit', hint: 'Tu tapes tes réponses sur ton téléphone' };
  /* Espace insécable devant « : ; ! ? » : une phrase ne commence jamais par la ponctuation de la ligne d'avant. */
  function frenchSpaces(text) {
    return String(text || '').replace(/ ([:;!?»])/g, ' $1');
  }

  /* Une rangée de puces : `values` liste les entrées de taxonomy.js ; `matches` dit si un jeu répond à la valeur choisie. */
  const FACETS = [
    /* NOTE 2026-11 : format et but d'abord (PROTOCOL.md §11.3) : ce qu'on vit compte avant la manette. Un jeu qui ne
       les déclare pas (ancien serveur, v2.2.1) se range sous « Manche » et « Chacun pour soi » (taxonomy.DEFAULTS). */
    { key: 'format', label: 'Format', values: taxonomy.formats, icon: function (id) { return cards.iconNode('format', id); },
      matches: function (entry, value) { return entry.facts.format === value; } },
    { key: 'goal', label: 'But', values: taxonomy.goals, icon: function (id) { return cards.iconNode('goal', id); },
      matches: function (entry, value) { return entry.facts.goal === value; } },
    { key: 'mode', label: 'Mode', values: taxonomy.modes, icon: cards.modeIcon,
      matches: function (entry, value) { return entry.facts.mode === value; } },
    /* Une étiquette à n'importe quel rang (PROTOCOL.md §10.4), comme GET /games?genre= : jamais une case unique. */
    /* NOTE 2026-11 : « Coopération » n'est plus proposée ici : elle doublait « Ensemble » de la question du but, avec
       presque la même phrase. Un ancien lien genre=cooperation devient goal=coop (readState). */
    { key: 'genre', label: 'Genre', values: taxonomy.genres.filter(function (entry) { return entry.id !== 'cooperation'; }),
      icon: cards.genreIcon, matches: function (entry, value) { return entry.facts.genres.indexOf(value) >= 0; } },
    { key: 'pad', label: 'Manette', art: 'family', values: taxonomy.pads.map(withHint), icon: cards.familyIcon,
      matches: function (entry, value) { return entry.facts.family === value; } },
    { key: 'players', label: 'Joueurs', values: taxonomy.players, icon: function (id) { return cards.iconNode('players', id); },
      matches: function (entry, value) { return taxonomy.fitsPlayers(entry.game.players, value); } },
    /* « On écrit » se lit au mot-clé ecriture : un jeu de saisie n'est pas « Manette seule », même sans écran secret. */
    { key: 'phone', label: 'Téléphone', values: taxonomy.phones.concat(WRITE), icon: cards.phoneIcon,
      matches: function (entry, value) {
        const writes = taxonomy.tagsOf(entry.game).indexOf(WRITE_TAG) >= 0;
        if (value === WRITE.id) return writes;
        return entry.facts.phone === value && !(value === 'pad' && writes);
      } },
  ];

  /* Le panneau « Trouve ton jeu » : une question par bloc, dans l'ordre où l'on se la pose avant un groupe. Chaque bloc
     regroupe un ou deux critères de FACETS (`facets`, avec un intertitre `parts` quand il y en a deux) ; `more` replie
     le bloc derrière « Plus de critères », à toutes les largeurs : tout ouvert, le panneau repoussait le premier jeu à
     plus de deux écrans. Seule la présentation vit ici : le filtrage reste celui de FACETS. */
  const QUESTIONS = [
    { id: 'players', title: 'On est combien ?', facets: ['players'] },
    { id: 'goal', title: 'Ensemble ou chacun pour soi ?', facets: ['goal'] },
    { id: 'genre', title: 'Quelle ambiance ?', facets: ['genre'] },
    { id: 'deroule', title: 'Comment se déroule une partie ?', facets: ['format', 'mode'],
      parts: { format: 'Sa forme', mode: 'Son rythme' }, more: true },
    { id: 'phone', title: 'Que fait le téléphone ?', facets: ['phone'], more: true },
    { id: 'pad', title: 'Quelle manette ?', facets: ['pad'], more: true },
  ];

  /* Recherche dans l'index statique, avant la réponse du serveur : sans accents ni casse, chaque mot doit apparaître. */
  function plain(text) {
    return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  /* Titre, accroche, libellés des étiquettes et mots-clés : ce que GET /games?q= parcourt aussi (PROTOCOL.md §10.4). */
  function matchesQuery(game, q) {
    const words = [game.title, game.tagline].concat(taxonomy.labels('genre', taxonomy.genresOf(game)), taxonomy.tagsOf(game));
    const haystack = plain(words.join(' '));
    return plain(q).split(/\s+/).filter(Boolean).every(function (word) { return haystack.includes(word); });
  }

  /* NOTE 2026-11 : en production, chercher « neon » vidait la grille : la recherche de l'API distinguait « neon » de
     « Néon » et sa réponse remplaçait les jeux officiels trouvés dans l'index. La réponse de l'API reste la référence,
     mais un jeu officiel qui répond à la recherche (sans accents ni casse) y est ajouté s'il manque, après les siens. */
  function withOfficialMatches(games, official, q) {
    if (!q) return games;
    const seen = new Set(games.map(function (game) { return game.slug; }));
    return games.concat(official.filter(function (game) { return !seen.has(game.slug) && matchesQuery(game, q); }));
  }

  function facetByKey(key) {
    return FACETS.find(function (facet) { return facet.key === key; });
  }

  /* DEPRECATED 2026-11 : critères et tri retirés du catalogue (décision du propriétaire, 2026-11-29 : à terme 5 à 10 gros
     jeux, plus besoin de les trier). Le panneau reste construit, caché dans games.html, jusqu'à l'accord de suppression ;
     l'adresse n'en dit plus rien, pour qu'un ancien lien filtré ne cache pas de jeux sans pastille visible. Seule la
     recherche (q) reste. */
  const CRITERIA_RETIRED = true;

  function readState() {
    const params = new URLSearchParams(location.search);
    const state = { q: (params.get('q') || '').trim(), sort: !CRITERIA_RETIRED && params.get('sort') === 'new' ? 'new' : 'popular' };
    if (params.get('genre') === 'cooperation' && !params.has('goal')) {
      params.delete('genre');
      params.set('goal', 'coop');
    }
    for (const facet of FACETS) {
      const value = params.get(facet.key);
      state[facet.key] = !CRITERIA_RETIRED && facet.values.some(function (entry) { return entry.id === value; }) ? value : ALL;
    }
    return state;
  }

  /* L'adresse reflète recherche, tri et puces : un catalogue filtré se partage par simple copie du lien. */
  function writeState(state) {
    const query = new URLSearchParams();
    if (state.q) query.set('q', state.q);
    if (state.sort !== 'popular') query.set('sort', state.sort);
    for (const facet of FACETS) if (state[facet.key]) query.set(facet.key, state[facet.key]);
    const text = query.toString();
    history.replaceState(null, '', location.pathname + (text ? '?' + text : ''));
  }

  /* Un jeu passe si chaque rangée l'accepte ; `skip` ignore une rangée, pour compter ce que donnerait chacune de ses puces. */
  function passes(entry, state, skip) {
    return FACETS.every(function (facet) {
      return facet === skip || state[facet.key] === ALL || facet.matches(entry, state[facet.key]);
    });
  }

  function gamesLabel(n) {
    return n + (n > 1 ? ' jeux' : ' jeu');
  }

  /* ---------- Morceaux d'interface ---------- */
  /* Dessin d'un bouton : la scène de filter-art.js, sinon le pictogramme de taxonomy.js (script absent, en erreur, ou
     rien de prévu pour cette valeur). Les deux sont des SVG constants : aucun texte venu de l'API n'y entre. */
  function artOf(facet, value) {
    const art = window.ArcadianFilterArt;
    let scene = null;
    try {
      scene = art && typeof art.scene === 'function' ? art.scene(facet.art || facet.key, value) : null;
    } catch (error) {
      console.error(error);
    }
    if (scene && scene.nodeType === 1) return el('span', { class: 'fopt__art', 'aria-hidden': 'true' }, [scene]);
    return el('span', { class: 'fopt__art fopt__art--icon', 'aria-hidden': 'true' }, [facet.icon ? facet.icon(value) : null]);
  }

  function optionButton(facet, entry) {
    const button = el('button', { class: 'fopt', type: 'button', 'aria-pressed': 'false', 'data-facet': facet.key, 'data-value': entry.id }, [
      artOf(facet, entry.id),
      el('span', { class: 'fopt__label', text: entry.label }),
      entry.hint ? el('span', { class: 'fopt__hint', text: frenchSpaces(entry.hint) }) : null,
      el('span', { class: 'fopt__count', 'aria-hidden': 'true' }),
    ]);
    // Contour, halo et coche à la couleur du dessin : la palette vit dans filter-art.js, filters.css n'en recopie rien.
    const art = window.ArcadianFilterArt;
    if (art && typeof art.palette === 'function') button.style.setProperty('--art-a', art.palette(facet.art || facet.key, entry.id).a);
    return button;
  }

  /* Une question : son titre numéroté, puis un groupe de boutons par critère (intertitre quand elle en a deux). */
  function questionBlock(question, index) {
    const titleId = 'fq-' + question.id;
    const groups = question.facets.map(function (key) {
      const facet = facetByKey(key);
      const part = question.parts && question.parts[key];
      const partId = titleId + '-' + key;
      const opts = el('div', { class: 'fq__opts', 'data-facet': key }, facet.values.map(function (entry) { return optionButton(facet, entry); }));
      /* Par le CSSOM, que la politique CSP laisse passer : une colonne par bouton, filters.css plafonne au besoin. */
      opts.style.setProperty('--n', String(facet.values.length));
      return el('div', { class: 'fq__group', role: 'group', 'aria-labelledby': part ? titleId + ' ' + partId : titleId }, [
        part ? el('p', { class: 'fq__part', id: partId, text: part }) : null,
        opts,
      ]);
    });
    return el('section', { class: 'fq', 'data-q': question.id, 'aria-labelledby': titleId }, [
      el('h3', { class: 'fq__title', id: titleId }, [
        el('span', { class: 'fq__num', 'aria-hidden': 'true', text: String(index + 1) }),
        el('span', { class: 'fq__text', text: frenchSpaces(question.title) }),
      ]),
      el('div', { class: 'fq__groups' }, groups),
    ]);
  }

  /* Le panneau entier. Les questions `more` vivent dans un bloc que le bouton « Plus de critères » ouvre et referme. */
  function buildPanel(box) {
    const blocks = QUESTIONS.map(questionBlock);
    const more = el('div', { class: 'finder__more', id: 'finder-more' }, blocks.filter(function (block, i) { return QUESTIONS[i].more; }));
    const toggle = el('button', { class: 'finder__toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'finder-more' }, [
      el('span', { class: 'finder__toggle-text', text: 'Plus de critères' }),
      el('span', { class: 'finder__toggle-count', 'aria-hidden': 'true' }),
    ]);
    box.replaceChildren(...blocks.filter(function (block, i) { return !QUESTIONS[i].more; }), toggle, more);
    return toggle;
  }

  /* Libellé d'un choix dans le résumé : le nombre de joueurs se dit en toutes lettres (« Trois ou quatre joueurs »). */
  function choiceText(facet, value) {
    const entry = facet.values.find(function (item) { return item.id === value; });
    if (!entry) return '';
    return facet.key === 'players' && entry.hint ? entry.hint : entry.label;
  }

  /* Au téléphone, les boutons d'une question peuvent défiler (filters.css) : is-start et is-end disent quel bord n'a plus
     rien à montrer, la feuille de style n'estompe que les autres. Marge d'un bouton à demi caché par le fondu : EDGE_PX. */
  const EDGE_PX = 40;
  /* NOTE 2026-11 : toutes les rangées se lisent ensemble, puis s'écrivent ensemble. Lire une rangée après avoir écrit la
     précédente (classe, scrollLeft) obligeait le navigateur à recalculer le style à chaque rangée, au départ comme à chaque
     redimensionnement. Mesuré à 390 px au chargement du catalogue : 26 recalculs de style et 14 mises en page avant, 19 et 12
     après (compteurs de Performance.getMetrics, médiane de six chargements). */
  function edgesOf(row) {
    return { start: row.scrollLeft <= 1, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 1 };
  }
  function markEdges(row) {
    const edges = edgesOf(row);
    row.classList.toggle('is-start', edges.start);
    row.classList.toggle('is-end', edges.end);
  }
  function markAllEdges(list) {
    const edges = list.map(edgesOf);
    list.forEach(function (row, i) {
      row.classList.toggle('is-start', edges[i].start);
      row.classList.toggle('is-end', edges[i].end);
    });
  }

  /* Défilement qui amène le bouton choisi à l'écran dans sa rangée (0 s'il y est déjà), sans faire défiler la page
     (scrollIntoView le ferait). Ne fait que lire : c'est revealPressed qui écrit. */
  function revealShift(chip) {
    const row = chip.parentNode;
    if (row.scrollWidth <= row.clientWidth) return 0;
    const box = row.getBoundingClientRect();
    const rect = chip.getBoundingClientRect();
    if (rect.left < box.left + EDGE_PX) return rect.left - box.left - EDGE_PX;
    if (rect.right > box.right - EDGE_PX) return rect.right - box.right + EDGE_PX;
    return 0;
  }

  function skeletonCard() {
    return el('div', { class: 'card game-card game-card--skeleton', 'aria-hidden': 'true' }, [
      el('div', { class: 'game-card__thumb skeleton' }),
      el('div', { class: 'game-card__body' }, [
        el('div', { class: 'skeleton sk-line sk-line--title' }),
        el('div', { class: 'skeleton sk-line' }),
        el('div', { class: 'skeleton sk-line sk-line--short' }),
      ]),
    ]);
  }

  function stateCard(seed, color, title, text, actions, role) {
    return el('div', { class: 'card state', role: role }, [
      cards.stateIcon(seed, color),
      el('h2', { class: 'state__title', text: title }),
      el('p', { class: 'state__text', text: text }),
      el('div', { class: 'state__actions' }, actions),
    ]);
  }

  function button(text, primary, onClick) {
    const node = el('button', { class: 'btn' + (primary ? ' btn--primary' : ''), type: 'button', text: text });
    node.addEventListener('click', onClick);
    return node;
  }

  // NOTE 2026-12 (2.13.1, S46) : les joueurs ne créent plus de jeux sur le site (Studio DEPRECATED 2026-12) ; un catalogue
  //   vide ou une recherche sans résultat invite à demander le jeu à l'équipe.
  function requestLink() {
    return el('a', { class: 'btn btn--primary', href: '/sur-mesure.html', text: 'Demander un jeu' });
  }

  /* ---------- Catalogue ---------- */
  function bootCatalog(grid) {
    const search = document.getElementById('q');
    const count = document.getElementById('count');
    const see = document.getElementById('see');
    const results = document.getElementById('results');
    const facetsBox = document.getElementById('facets');
    const sortButtons = Array.from(document.querySelectorAll('[data-sort]'));
    const state = readState();
    /* Le dernier catalogue reçu : { game, facts, node } par jeu, dans l'ordre du tri du serveur. */
    let entries = [];
    /* Instant où les cartes de l'index statique se sont affichées ; 0 quand la liste vient de l'API. */
    let shownAt = 0;
    /* Numéro de la dernière requête : une réponse lente ne doit pas écraser une recherche plus récente. */
    let ticket = 0;
    let timer = 0;

    const active = document.getElementById('active');
    /* « Tout effacer » ferme la liste des choix, en pastille rose : le même geste que pour retirer un choix. Un seul
       nœud, remis en place à chaque résumé : il garde le focus quand une réponse de l'API recompte les jeux. */
    const clear = el('button', { class: 'fpill fpill--clear', type: 'button', id: 'clear' }, [
      el('span', { class: 'fpill__text', text: 'Tout effacer' }),
      el('span', { class: 'fpill__x', 'aria-hidden': 'true', text: '×' }),
    ]);
    const clearItem = el('li', null, [clear]);
    const toggle = buildPanel(facetsBox);
    /* NOTE 2026-11 : panneau replié par défaut (demande du propriétaire, 2026-11-29) ; son titre le déroule. Les rangées
       ne se mesurent qu'affichées : au dépli, les choix venus de l'adresse reviennent dans le champ, bords recalculés. */
    const finder = document.getElementById('finder');
    const fold = document.getElementById('finder-fold');
    const foldCount = document.getElementById('finder-count');
    fold.addEventListener('click', function () {
      const open = !finder.classList.contains('is-unfolded');
      finder.classList.toggle('is-unfolded', open);
      fold.setAttribute('aria-expanded', String(open));
      if (open) revealPressed();
    });

    /* Petits jeux (2026-11-29) : les jeux d'avant, en rendu pixel (DEPRECATED, PROTOCOL §17.1), rangés après les gros jeux
       sous un bouton qui les déroule. Une recherche les montre d'office : un jeu trouvé ne reste jamais caché.
       NOTE 2026-12 : la recherche ouvre le pli une fois, à chaque nouvelle recherche, sans plus le forcer : pendant une
       recherche, le bouton le referme comme ailleurs (il ne répondait plus). Effacer la recherche le replie. */
    let smallOpen = false;
    let smallQuery = '';
    let shownCount = 0;
    let smallShownCount = 0;
    const smallCount = el('span', { class: 'catalog-more__count' });
    const smallToggle = el('button', { class: 'catalog-more', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'catalog' }, [
      el('span', { class: 'catalog-more__title', text: 'Petits jeux' }), smallCount,
      el('span', { class: 'catalog-more__hint', text: 'Les jeux courts d’avant, en pixel art' }),
    ]);
    smallToggle.addEventListener('click', function () { smallOpen = !smallOpen; syncSmall(); });
    function syncSmall() {
      if (state.q !== smallQuery) { smallQuery = state.q; smallOpen = Boolean(state.q); }
      grid.classList.toggle('is-small-open', smallOpen);
      smallToggle.setAttribute('aria-expanded', String(smallOpen));
      updateCount();
    }
    /* NOTE 2026-12 : le compteur annonçait « 45 jeux » avec 44 petits jeux repliés ; il ne compte plus que les cartes
       visibles, et dit combien attendent sous le pli. */
    function updateCount() {
      if (!entries.length) { count.textContent = ''; return; }
      const folded = smallOpen ? 0 : smallShownCount;
      const total = shownCount < entries.length ? ' sur ' + entries.length : '';
      const tail = folded > 1 ? ' (et ' + folded + ' petits jeux repliés)' : folded === 1 ? ' (et 1 petit jeu replié)' : '';
      count.textContent = gamesLabel(shownCount - folded) + total + tail;
    }
    /* Le bouton se place juste avant le premier petit jeu de la liste affichée. */
    function placeSmall() {
      const first = entries.find(function (entry) { return entry.small; });
      if (first) grid.insertBefore(smallToggle, first.node);
      else smallToggle.remove();
    }
    /* Gros jeux d'abord (rendu plat), mis en avant en tête de chaque groupe ; ordre du serveur pour le reste. */
    function bigFirst(games) {
      const list = cards.newFirst(games);
      const big = function (game) { return cards.facts(game).render === 'flat'; };
      return list.filter(big).concat(list.filter(function (game) { return !big(game); }));
    }
    const chips = Array.from(facetsBox.querySelectorAll('.fopt'));
    const noMatch = stateCard('filtres', '#ffd700', 'Aucun jeu pour ces choix',
      'Retire un choix, ou efface tout pour revoir le catalogue entier.', [button('Tout effacer', true, clearAll)]);
    /* Signature des pastilles affichées : on ne les refait que si les choix changent, pour ne pas perdre le focus quand
       une réponse de l'API recompte les jeux. */
    let summaryKey = null;

    function syncInputs() {
      search.value = state.q;
      for (const node of sortButtons) node.setAttribute('aria-pressed', String(node.dataset.sort === state.sort));
    }

    /* Chaque bouton affiche ce que donnerait son choix, les autres critères restant tels quels. Avant l'arrivée des
       jeux, rien n'est compté : un bouton n'est pas atténué faute de liste. */
    function updateChips() {
      const known = entries.length > 0;
      for (const chip of chips) {
        const facet = facetByKey(chip.dataset.facet);
        const value = chip.dataset.value;
        const n = entries.filter(function (entry) { return passes(entry, state, facet) && facet.matches(entry, value); }).length;
        const counted = n ? gamesLabel(n) : 'Aucun jeu';
        const hint = chip.querySelector('.fopt__hint');
        chip.setAttribute('aria-pressed', String(state[facet.key] === value));
        chip.classList.toggle('is-empty', known && n === 0);
        chip.querySelector('.fopt__count').textContent = known ? counted : '';
        chip.setAttribute('aria-label', chip.querySelector('.fopt__label').textContent + (hint ? ', ' + hint.textContent : '') +
          (known ? ' : ' + counted.toLowerCase() : ''));
      }
      updateSummary();
    }

    /* Résumé des choix en pastilles, chacune retire le sien, « Tout effacer » en dernier ; « Plus de critères » compte les choix
       faits dans les questions repliées. */
    function updateSummary() {
      const chosen = [];
      for (const question of QUESTIONS) {
        for (const key of question.facets) if (state[key] !== ALL) chosen.push({ facet: facetByKey(key), more: question.more });
      }
      const any = chosen.length > 0 || Boolean(state.q);
      const key = chosen.map(function (item) { return item.facet.key + '=' + state[item.facet.key]; }).join('&') + (state.q ? '&q' : '');
      if (key === summaryKey) return;
      summaryKey = key;
      active.replaceChildren(...chosen.map(function (item) {
        const text = choiceText(item.facet, state[item.facet.key]);
        return el('li', null, [el('button', { class: 'fpill', type: 'button', 'data-facet': item.facet.key,
          'aria-label': 'Retirer le choix « ' + item.facet.label + ' : ' + text + ' »' }, [
          item.facet.icon ? item.facet.icon(state[item.facet.key]) : null,
          el('span', { class: 'fpill__text', text: text }),
          el('span', { class: 'fpill__x', 'aria-hidden': 'true', text: '×' }),
        ])]);
      }), ...(any ? [clearItem] : []));
      active.hidden = !any;
      foldCount.textContent = chosen.length ? String(chosen.length) : '';
      fold.setAttribute('aria-label', 'Trouve ton jeu' +
        (chosen.length ? ', ' + chosen.length + (chosen.length > 1 ? ' choix faits' : ' choix fait') : ''));
      const folded = chosen.filter(function (item) { return item.more; }).length;
      toggle.querySelector('.finder__toggle-count').textContent = folded ? String(folded) : '';
    }

    function applyFilters() {
      let shown = 0;
      let smallShown = 0;
      for (const entry of entries) {
        entry.node.hidden = !passes(entry, state, null);
        if (!entry.node.hidden) shown++;
        if (!entry.node.hidden && entry.small) smallShown++;
      }
      smallCount.textContent = String(smallShown);
      smallToggle.hidden = smallShown === 0;
      shownCount = shown;
      smallShownCount = smallShown;
      syncSmall();
      noMatch.hidden = shown > 0 || !entries.length;
      see.textContent = !entries.length ? 'Voir les jeux'
        : shown > 1 ? 'Voir les ' + shown + ' jeux' : shown === 1 ? 'Voir le jeu' : 'Aucun jeu pour ces choix';
      see.classList.toggle('is-empty', entries.length > 0 && shown === 0);
      updateChips();
      writeState(state);
    }

    function entryOf(game, index) {
      const facts = cards.facts(game);
      const node = cards.card(game, { index: index });
      const small = facts.render !== 'flat';
      node.classList.toggle('game-card--small', small);
      return { game: game, facts: facts, node: node, small: small };
    }
    function nodeOf(entry) { return entry.node; }

    function emptyCard() {
      return state.q
        ? stateCard('vide', '#00f5ff', 'Aucun jeu trouvé', 'Aucun jeu ne correspond à ta recherche. Essaie d’autres mots, ou demande ce jeu à l’équipe.',
          [button('Tout afficher', false, clearAll), requestLink()])
        : stateCard('vide', '#00f5ff', 'Le catalogue est vide', 'Aucun jeu n’est encore publié.', [requestLink()]);
    }

    /* Liste neuve : les cartes de l'index statique (partial, l'API reste attendue) ou la réponse de l'API. */
    function render(games, partial) {
      cards.release(grid);
      entries = bigFirst(games).map(entryOf);
      grid.replaceChildren(...entries.map(nodeOf), entries.length ? noMatch : emptyCard());
      placeSmall();
      grid.setAttribute('aria-busy', String(Boolean(partial)));
      shownAt = partial ? performance.now() : 0;
      applyFilters();
    }

    /* La réponse de l'API fait foi : les cartes déjà là sont complétées sur place (refresh), une carte dont l'allure
       change est remplacée là où elle est, les jeux créés s'ajoutent, ce que le serveur ne publie pas s'en va. Les jeux
       mis en avant (cards.newFirst) passent devant, dans l'ordre du serveur pour le reste. */
    function merge(games) {
      if (!shownAt || !games.length) return render(games);
      const known = new Map(entries.map(function (entry) { return [entry.game.slug, entry]; }));
      const next = bigFirst(games).map(function (game, index) {
        const old = known.get(game.slug);
        const full = cards.withStatic(game, old && old.game);
        if (old && cards.look(old.game) === cards.look(full)) {
          known.delete(game.slug);
          cards.refresh(old.node, full);
          return { game: full, facts: cards.facts(full), node: old.node, small: old.small };
        }
        const fresh = entryOf(full, index);
        if (old) old.node.replaceWith(fresh.node);
        return fresh;
      });
      const gone = document.createElement('div');
      for (const old of known.values()) gone.append(old.node);
      cards.release(gone);
      if (performance.now() - shownAt < REORDER_WINDOW_MS) grid.replaceChildren(...next.map(nodeOf), noMatch);
      else for (const entry of next) if (entry.node.parentNode !== grid) grid.insertBefore(entry.node, noMatch);
      entries = next;
      placeSmall();
      shownAt = 0;
      grid.setAttribute('aria-busy', 'false');
      applyFilters();
    }

    /* Les jeux officiels sont là mais pas la réponse du serveur : on garde les cartes et on propose de réessayer. */
    function partialFailure() {
      grid.setAttribute('aria-busy', 'false');
      grid.append(stateCard('erreur', '#ff2d75', 'Jeux de la communauté indisponibles',
        'Les jeux officiels sont là, mais le serveur n’a pas répondu. Réessaie dans un instant.', [button('Réessayer', true, load)], 'status'));
    }

    function load() {
      const mine = ++ticket;
      let answered = false;
      writeState(state);
      cards.release(grid);
      entries = [];
      shownAt = 0;
      grid.replaceChildren(...Array.from({ length: SKELETON_COUNT }, skeletonCard));
      grid.setAttribute('aria-busy', 'true');
      count.textContent = 'Chargement…';
      cards.officialCards().then(function (games) {
        const local = games.filter(function (game) { return matchesQuery(game, state.q); });
        if (mine === ticket && !answered && local.length) render(local, true);
      });
      const query = new URLSearchParams({ sort: state.sort });
      if (state.q) query.set('q', state.q);
      /* Le premier maillon vit dans la chaîne : une API absente (script non chargé) finit dans le même état d'erreur. */
      Promise.resolve()
        .then(function () { return window.ArcadianAPI.get('/games?' + query.toString()); })
        .then(function (data) {
          return cards.officialCards().then(function (official) {
            return withOfficialMatches((data && data.games) || [], official, state.q);
          });
        })
        .then(function (games) {
          answered = true;
          if (mine === ticket) merge(games);
        })
        .catch(function (error) {
          answered = true;
          console.error(error);
          if (mine !== ticket) return;
          if (shownAt) return partialFailure();
          grid.replaceChildren(stateCard('erreur', '#ff2d75', 'Catalogue indisponible',
            'Les jeux n’ont pas pu être chargés. Vérifie ta connexion, puis réessaie.', [button('Réessayer', true, load)], 'alert'));
          grid.setAttribute('aria-busy', 'false');
          count.textContent = '';
        });
    }

    /* Efface puces et recherche ; seul un changement de recherche demande un nouvel appel au serveur. */
    function clearAll() {
      for (const facet of FACETS) state[facet.key] = ALL;
      const hadQuery = Boolean(state.q);
      state.q = '';
      syncInputs();
      if (hadQuery) load();
      else applyFilters();
    }

    facetsBox.addEventListener('click', function (event) {
      const chip = event.target.closest('.fopt');
      if (!chip) return;
      const key = chip.dataset.facet;
      state[key] = state[key] === chip.dataset.value ? ALL : chip.dataset.value;
      applyFilters();
      revealPressed();
    });
    /* Seulement au départ (choix venu de l'adresse) et après un choix : une réponse tardive de l'API ne ramène pas
       une rangée que l'on fait défiler du doigt. */
    function revealPressed() {
      const pressed = chips.filter(function (chip) { return chip.getAttribute('aria-pressed') === 'true'; });
      const shifts = pressed.map(revealShift);
      pressed.forEach(function (chip, i) { if (shifts[i]) chip.parentNode.scrollLeft += shifts[i]; });
      markAllEdges(rows);
    }
    const rows = Array.from(facetsBox.querySelectorAll('.fq__opts'));
    for (const row of rows) row.addEventListener('scroll', function () { markEdges(row); }, { passive: true });
    window.addEventListener('resize', function () { markAllEdges(rows); });
    clear.addEventListener('click', clearAll);

    /* « Plus de critères » : ouvert d'emblée si l'adresse porte déjà un choix d'une question repliée. */
    function setOpen(open) {
      facetsBox.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('.finder__toggle-text').textContent = open ? 'Moins de critères' : 'Plus de critères';
      markAllEdges(rows);
    }
    toggle.addEventListener('click', function () { setOpen(!facetsBox.classList.contains('is-open')); });
    setOpen(QUESTIONS.some(function (question) {
      return question.more && question.facets.some(function (key) { return state[key] !== ALL; });
    }));

    /* Une pastille retirée : le focus passe à la suivante, sinon à « Tout effacer » ou à la recherche, jamais perdu. */
    active.addEventListener('click', function (event) {
      const pill = event.target.closest('.fpill');
      if (!pill || pill === clear) return;
      const index = Array.from(active.querySelectorAll('.fpill')).indexOf(pill);
      state[pill.dataset.facet] = ALL;
      applyFilters();
      const rest = active.querySelectorAll('.fpill:not(.fpill--clear)');
      (rest[Math.min(index, rest.length - 1)] || (clear.isConnected ? clear : search)).focus();
    });
    /* Défilement doux jusqu'au compteur (instantané si l'on a réduit les animations), puis le focus y passe : au clavier,
       la tabulation suivante entre dans les jeux. */
    see.addEventListener('click', function (event) {
      event.preventDefault();
      results.scrollIntoView({ behavior: cards.reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
      results.focus({ preventScroll: true });
    });
    search.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        const value = search.value.trim();
        if (value === state.q) return;
        state.q = value;
        load();
      }, SEARCH_DELAY_MS);
    });
    for (const node of sortButtons) {
      node.addEventListener('click', function () {
        if (state.sort === node.dataset.sort) return;
        state.sort = node.dataset.sort;
        syncInputs();
        load();
      });
    }

    syncInputs();
    applyFilters();
    revealPressed();
    load();
  }

  const catalog = document.getElementById('catalog');
  if (catalog) bootCatalog(catalog);
})();
