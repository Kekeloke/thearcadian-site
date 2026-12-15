/* Arcadian — Studio de création (web/studio.html).
   Rôle : moteur du tunnel de création. Il affiche les étapes de web/js/tunnel.js (ArcadianTunnel.steps) sans connaître
     leur contenu : le parcours (les étapes sans `advanced` : la description libre, puis trois questions facultatives),
     puis le récapitulatif, où les options avancées (`advanced`) attendent dans un panneau replié (2026-11-29, demande du
     propriétaire : moins de questions, plus de liberté) ; puis génération suivie en direct, aperçu joué par des robots,
     amélioration, publication.
   Contrat : PROTOCOL.md §11.4 (étape : id, moment, kind, options, when(brief), apply(brief, valeur, texte), et les ajouts
     read, check, allowed, input, max, short ; advanced, big, examples, empty, input.rows depuis le 2026-11-29) : réponses rangées
     par identifiant d'étape, brief construit en appliquant toutes les étapes applicables dans l'ordre du tableau, options
     avancées comprises. Une option peut porter `scene` (2026-11) : un schéma sans texte, de filter-art.js ou tracé ici
     (jauge de temps, marches). Images : ArcadianTunnelImages.mount ; style et musique : ArcadianTunnelLooks.mountStyle
     et mountMusic s'ils sont chargés, sinon cartes simples. Envoie `brief` à POST /studio/generate et lit le flux SSE
     (§5) ; en démonstration, montre la consigne de GET /studio/prompt?brief=<JSON>.
   Invariants : seule l'idée est requise, et la description (ou l'envie) suffit à la fournir ; « Créer maintenant » part
     de toute étape ; une étape jamais vue laisse le brief tel que l'envie l'a réglé ; une option avancée s'ouvre depuis
     le récapitulatif et y ramène ; le parcours reste public jusqu'à la création ; un écran secret demandé mais absent est
     signalé ; aucun texte ne parle de clavier ni de touches (PROTOCOL.md §9.5) ; un lien (?idea=) ne préremplit qu'une
     ligne visible de 300 caractères, dans le champ ouvert à l'écran (2026-11-30).
   Testé par : scripts/test-api.js (parcours créateur refait par l'API), scripts/test-studio.js (walk() recopié pour lire
     le brief que la page enverrait), scripts/test-e2e.js (aperçu preview=1) ; dans Edge, recettes de docs/RECETTES.md :
     RC-10, pas 1 à 5 (description, trois questions, options avancées ouvertes du récapitulatif et « 3 réglées »,
     génération, aperçu branché sur le brouillon, amélioration, publication), RC-8 (?idea=, largeurs à 1366 et 390 px)
     (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé). */
(function () {
  'use strict';

  /* Tarifs de PROTOCOL.md §6. Aucun point d'API ne les expose : ils sont recopiés ici, à ce seul endroit.
     Le serveur reste juge du débit ; ces valeurs ne servent qu'à prévenir avant de lancer. */
  const COSTS = { generate: 10, iterate: 3 };

  /* Icônes dessinées comme les sprites des jeux (SPEC.md §6) : une lettre par pixel, mêmes clés de palette (§7). */
  const INK = { w: '#ffffff', k: '#0a0a12', p: '#ff2d75', c: '#00f5ff', g: '#39ff14', y: '#ffd700', o: '#ff6b35', v: '#9945ff', r: '#ff1744', b: '#2d7dff', s: '#6b6b80' };

  /* NOTE 2026-11 : libellés, descriptions et pictogrammes des modes, genres, manettes et usages du téléphone viennent de
     web/js/taxonomy.js, source unique du site, chargé avant ce fichier ; le Studio n'en garde aucune copie. Sans lui,
     les listes sont vides et boot() affiche « Studio indisponible ». Les `id` partent tels quels dans le brief (§8.3). */
  const TX = window.ArcadianTaxonomy || null;
  const MODES = TX ? TX.modes : [];
  const GENRES = TX ? TX.genres : [];

  const IMPROVE_IDEAS = [
    'Rends les joueurs plus rapides',
    'Ajoute un bonus qui apparaît au centre',
    'Rétrécis le terrain dans les 20 dernières secondes',
    'Ajoute des obstacles qui bougent',
    'Donne plus de points en fin de manche',
  ];
  /* Sans IA, le mode démonstration ne comprend que le rythme et la durée : proposer autre chose mènerait droit à un refus. */
  const DEMO_IMPROVE_IDEAS = [
    'Rends le jeu plus rapide',
    'Rends le jeu plus lent',
    'Des manches plus longues',
    'Des manches plus courtes',
  ];

  /* Étapes émises par le serveur (PROTOCOL.md §5), dans l'ordre où elles s'affichent. */
  const BUILD_STEPS = [
    { id: 'design', label: 'Conception', live: 'Règles, terrain et manette se dessinent' },
    { id: 'code', label: 'Écriture', live: 'Le jeu s’écrit, ligne après ligne' },
    { id: 'validate', label: 'Vérification des règles du SDK', live: 'Des manches entières sont rejouées par des robots' },
    { id: 'repair', label: 'Réparation', live: 'Les règles non respectées sont corrigées', skipped: 'Aucune réparation nécessaire' },
    { id: 'save', label: 'Enregistrement', live: 'Le brouillon rejoint ton compte' },
  ];
  const TIPS = [
    'Le jeu tourne sur l’écran, les téléphones servent de manettes.',
    'Chaque jeu est vérifié contre les règles du SDK avant de t’être montré.',
    'Tu pourras ensuite l’améliorer en une phrase.',
    'Salon, QR code, scores et podium sont fournis par Arcadian.',
  ];
  /* Familles de règles de SPEC.md §11 : la lettre du code de règle désigne la famille. */
  const RULE_FAMILIES = [
    ['A', 'Structure du fichier'], ['B', 'Joueurs'], ['C', 'Manette'], ['D', 'Temps et rythme'],
    ['E', 'Équité et scores'], ['F', 'Image'], ['G', 'Texte'], ['H', 'Son'],
    ['I', 'Performance'], ['J', 'Personnalisation'], ['K', 'Contenu'],
  ];
  /* Famille M (SPEC.md §12) : listée seulement pour un jeu au tour par tour, ou si l'une de ses règles est en défaut. */
  const TURN_RULE_FAMILY = ['M', 'Tour par tour'];
  /* Famille N (SPEC.md §13) : listée seulement pour un jeu à écran privé, ou si l'une de ses règles est en défaut. */
  const PHONE_RULE_FAMILY = ['N', 'Écran privé'];

  /* Libellé d'une disposition de SPEC.md §5, celui du catalogue ; une valeur inconnue s'affiche telle quelle. */
  function controlsLabel(controls) { return (TX && TX.label('layout', controls)) || String(controls); }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const NBSP = '\u00a0';
  const $ = function (id) { return document.getElementById(id); };

  function el(tag, props, kids) {
    const node = document.createElement(tag);
    for (const key in props || {}) {
      const value = props[key];
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids || []) node.append(kid);
    return node;
  }

  function pixels(rows) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + rows[0].length + ' ' + rows.length);
    svg.setAttribute('class', 'px');
    svg.setAttribute('aria-hidden', 'true');
    rows.forEach(function (row, y) {
      let x = 0;
      while (x < row.length) {
        const key = row[x];
        let end = x + 1;
        while (end < row.length && row[end] === key) end++;
        if (key !== '.') {
          const rect = document.createElementNS(SVG_NS, 'rect');
          rect.setAttribute('x', x);
          rect.setAttribute('y', y);
          rect.setAttribute('width', end - x);
          rect.setAttribute('height', 1);
          rect.setAttribute('fill', INK[key]);
          svg.append(rect);
        }
        x = end;
      }
    });
    return svg;
  }

  /* Press Start 2P n'a pas de capitales accentuées (É s'y affiche en petit « é ») : un titre en pixels s'écrit sans
     accents, comme les textes des jeux eux-mêmes (SPEC.md G1). Le vrai texte reste lu par les lecteurs d'écran. */
  /* Sans `text`, le titre garde ses balises (un `.keep` qui empêche « montre-t-il » de se couper au trait d'union) :
     seuls ses nœuds de texte perdent leurs accents. Seuls les blancs du source sont repliés, l'insécable avant « ? » reste. */
  function pixelTitle(node, text) {
    const fold = function (value) { return String(value).replace(/[ \t\r\n]+/g, ' ').trim(); };
    if (text != null) node.textContent = fold(text);
    node.setAttribute('aria-label', fold(node.textContent));
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) walker.currentNode.nodeValue = walker.currentNode.nodeValue.normalize('NFD').replace(/\p{M}/gu, '');
  }

  function show(node, visible) { node.classList.toggle('hidden', !visible); }
  function byId(list, id) { return list.find(function (item) { return item.id === id; }) || null; }
  function plural(n, one, many) { return n + NBSP + (n > 1 ? many : one); }

  /* PROTOCOL.md §10.1 : « mixte » obéit aux règles du tour par tour (M1, M2), phases tous ensemble en plus. */
  function turnBased(mode) { return mode === 'turns' || mode === 'mixed'; }

  const VIEWS = ['loading', 'auth', 'wizard', 'progress', 'result', 'failure'];
  function showView(name) {
    for (const view of VIEWS) show($('view-' + view), view === name);
    scrollTop();
  }
  /* base.css rend le défilement doux ; ici il doit être immédiat, sinon les boutons bougent encore sous le doigt après un changement d'écran. */
  function scrollTop() { window.scrollTo({ top: 0, behavior: 'instant' }); }
  function focusTitle(node) {
    if (node) node.focus({ preventScroll: true });
  }

  function renderCredits() {
    const box = $('result-credits');
    box.textContent = state.credits == null ? '' : plural(state.credits, 'crédit restant', 'crédits restants');
    show(box, state.credits != null);
  }

  /* NOTE 2026-11 : temps par tour et rythme viennent de taxonomy.js (« 8 s par coup », « Tour par tour · 8 s par coup »),
     comme sur les cartes du catalogue : un seul libellé sur tout le site, au récapitulatif, au résultat et au rapport. */
  function modeLabel(modeId, turnSeconds) { return TX ? TX.modeLabel(modeId, turnSeconds) : ''; }

  /* Titre d'un jeu à mélanger, lu dans la liste affichée ; le slug à défaut (liste encore en route). */
  function mixTitle(slug) {
    const game = state.mixGames.find(function (candidate) { return candidate.slug === slug; });
    return game ? game.title : slug;
  }

  function shortOfCredits() {
    return state.credits != null && state.credits < COSTS.generate;
  }
  function fillCreditsAlert(box) {
    box.textContent = '';
    box.append('Il faut ' + plural(COSTS.generate, 'crédit', 'crédits') + ' pour créer un jeu et il t’en reste ' + state.credits + '. ',
      el('a', { href: '/account.html', text: 'Voir mon compte' }));
  }

  /* Mode démonstration : la consigne que l'IA recevrait pour ce brief (GET /studio/prompt?brief=<JSON>, rendu en texte
     ou en { prompt } ou { system, user }). Sans réponse du serveur, le bouton se retire au lieu de promettre. */
  function promptText(data) {
    if (typeof data === 'string') return data;
    if (!data || typeof data !== 'object') return '';
    if (typeof data.prompt === 'string') return data.prompt;
    return [data.system, data.user].filter(function (part) { return typeof part === 'string' && part; }).join('\n\n');
  }
  function showPrompt() {
    const button = $('recap-prompt-btn');
    const box = $('recap-prompt');
    button.disabled = true;
    window.ArcadianAPI.get('/studio/prompt?brief=' + encodeURIComponent(JSON.stringify(buildBrief())))
      .then(function (data) {
        const text = promptText(data);
        if (!text) throw new Error('consigne vide');
        box.textContent = text;
        show(box, true);
        show(button, false);
      })
      .catch(function () {
        state.promptGone = true;
        show(button, false);
      });
  }

  /* ---------- Jeux à mélanger (PROTOCOL.md §10.5) ----------
     Les officiels de l'index statique s'affichent sans attendre l'API, qui peut dormir ; les jeux publiés suivent.
     Cartes du composant partagé, privées de leur lien : un clic coche le jeu, il n'ouvre pas sa fiche. */
  function mixPick(game, index) {
    const node = window.ArcadianCards.card(game, { heading: 'h2', index: index });
    node.removeAttribute('href');
    return el('button', { class: 'mix__pick', type: 'button', 'aria-pressed': 'false', 'data-id': game.slug, 'aria-label': game.title }, [
      node,
      el('span', { class: 'mix__check ui', 'aria-hidden': 'true', text: 'Choisi' }),
    ]);
  }
  /* `picked` : un jeu déjà coché, montré même au-delà de MIX_SHOWN, en tête de liste. */
  function addMixGames(games, picked) {
    const box = $('mix-choices');
    for (const game of games) {
      if (!game || typeof game.slug !== 'string' || !game.slug || (!picked && state.mixGames.length >= MIX_SHOWN)) continue;
      if (state.mixGames.some(function (known) { return known.slug === game.slug; })) continue;
      state.mixGames.push(game);
      const node = mixPick(game, state.mixGames.length);
      if (picked) box.insertBefore(node, box.querySelector('.mix__pick'));
      else box.append(node);
    }
    syncWizard();
  }
  function loadMixGames() {
    if (!window.ArcadianCards) return;
    window.ArcadianCards.officialCards().then(function (games) { addMixGames(games); });
    window.ArcadianAPI.get('/games?sort=popular')
      .then(function (data) { addMixGames((data && data.games) || []); })
      .catch(function () { /* sans API, les jeux officiels suffisent */ });
  }

  /* ---------- Tunnel : réponses, brouillon, brief ---------- */

  const TUNNEL = window.ArcadianTunnel || null;
  const STEPS = TUNNEL && Array.isArray(TUNNEL.steps) ? TUNNEL.steps : [];
  const STORE_KEY = 'arcadian.studio.tunnel';
  /* NOTE 2026-11 : clé du questionnaire d'avant le tunnel ; ses réponses ne correspondent plus à rien, elles sont effacées. */
  const OLD_STORE_KEY = 'arcadian.studio.brief';
  const AUTO_ADVANCE_MS = 260;
  const ANY = '';
  const ANY_LABEL = 'Peu importe';
  const ANY_DESC = 'L’IA choisit pour toi';
  /* Au récapitulatif, une étape sans réponse dit ce qui se passera, plutôt que « Peu importe ». */
  const AI_LABEL = 'L’IA décide';
  /* Écrans du moteur, pas du tunnel. BRIDGE, le palier « Personnalise ton jeu » d'avant les personnalisations de fin :
     DEPRECATED 2026-11, hors du parcours depuis le 2026-11-29 (le panneau des options avancées du récapitulatif le
     remplace) ; sa section reste cachée dans studio.html jusqu'à l'accord de suppression. */
  const BRIDGE = 'perso';
  const RECAP = 'recap';
  /* Groupes du panneau des options avancées, par `moment` de l'étape : ce qui décrit le jeu, puis ce qui l'habille. */
  const ADVANCED_GROUPS = [{ moment: 'debut', label: 'Le jeu' }, { moment: 'fin', label: 'Personnalisation' }];
  const DEFAULT_MODE = 'realtime';
  /* Modules chargés avant ce fichier, facultatifs : sans le premier, l'étape des images n'est pas proposée (un écran
     vide n'aiderait personne) ; sans le second, style et musique restent des cartes simples. */
  const IMAGES = window.ArcadianTunnelImages || null;
  const LOOKS = window.ArcadianTunnelLooks || null;
  /* `style` : DEPRECATED 2026-11, tunnel.js n'a plus cette étape (un jeu neuf est en rendu plat, PROTOCOL.md §17.1). */
  const LOOK_MOUNTS = { style: 'mountStyle', musique: 'mountMusic' };

  const state = {
    /* Identifiant de l'écran affiché : une étape du tunnel ou RECAP. */
    current: '',
    /* Panneau des options avancées déplié : il le reste au retour d'une option, pour en régler une autre. */
    advancedOpen: false,
    /* Réponses par identifiant d'étape : id d'option, liste, texte ; `texts` garde le texte d'une option à saisie libre. */
    answers: {},
    texts: {},
    editing: false,
    credits: null, game: null, report: null, busy: false, advanceTimer: 0, reportTicket: 0,
    /* GET /health répond `ai: 'demo'` : génération par gabarits, et « Améliorer » n'y comprend que le rythme et la durée. */
    demo: false,
    /* Écran secret demandé par la dernière création ; null après la reprise d'un brouillon, dont le brief est oublié. */
    askedSecret: null,
    /* GameCard des jeux proposés au mélange, dans l'ordre d'affichage. */
    mixGames: [],
    /* GET /studio/prompt n'a pas répondu une fois : le bouton « Voir la consigne » ne revient plus. */
    promptGone: false,
  };

  function available(step) {
    if (step.kind === 'images') return !!(IMAGES && typeof IMAGES.mount === 'function');
    return ['choice', 'multi', 'text', 'games'].indexOf(step.kind) >= 0;
  }
  /* Parcourt les étapes dans l'ordre : une étape n'est visible que si son `when` l'accepte sur le brief construit par les
     précédentes. Rend le brief, les étapes visibles et, pour chacune, une copie du brief vu juste avant elle (read,
     check et allowed ne font que lire : une copie de surface suffit, sans recopier les images).
     NOTE 2026-11 : siteWalk de scripts/test-studio.js recopie cette marche pour vérifier le brief envoyé ; à changer avec elle. */
  function walk() {
    const brief = {};
    const visible = [];
    const before = {};
    for (const step of STEPS) {
      if (!available(step) || (step.when && !step.when(brief))) continue;
      before[step.id] = Object.assign({}, brief);
      visible.push(step);
      step.apply(brief, state.answers[step.id], state.texts[step.id]);
    }
    return { brief: brief, visible: visible, before: before };
  }
  /* PROTOCOL.md §11.4 : tout est facultatif sauf `idea` ; un champ vide ne part pas. NOTE 2026-11 (2026-11-30) : null,
     lui, part : c'est le « Peu importe » d'une question (tunnel.js), que le serveur ne rend pas à l'envie (withEnvie). */
  function buildBrief() {
    const brief = walk().brief;
    for (const key of Object.keys(brief)) if (brief[key] === undefined || brief[key] === '') delete brief[key];
    return brief;
  }
  /* Réponse montrée : celle donnée, sinon celle que l'envie a réglée (read), sinon aucune. */
  function shownAnswer(step, before) {
    if (state.answers[step.id] !== undefined) return state.answers[step.id];
    return step.read ? step.read(before) : undefined;
  }
  function stepError(step, before) {
    return step.check ? step.check(before, state.answers[step.id]) || '' : '';
  }
  function validAnswer(step, value) {
    if (step.kind === 'choice' || step.kind === 'text') return typeof value === 'string';
    return Array.isArray(value);
  }

  /* Le brouillon de réponses survit à un rechargement ou à un détour par la page de connexion. */
  function saveDraft() {
    const draft = { current: state.current, answers: state.answers, texts: state.texts };
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(draft)); } catch (e) {
      /* Huit images peuvent dépasser la place du navigateur : le brouillon se garde alors sans elles. */
      const light = Object.assign({}, state.answers);
      for (const step of STEPS) if (step.kind === 'images') delete light[step.id];
      try { sessionStorage.setItem(STORE_KEY, JSON.stringify(Object.assign(draft, { answers: light }))); } catch (e2) { /* stockage indisponible : le parcours marche sans */ }
    }
  }
  function loadDraft() {
    try {
      sessionStorage.removeItem(OLD_STORE_KEY);
      const raw = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return;
      /* Une étape disparue du tunnel depuis l'enregistrement perd sa réponse ; une réponse de mauvaise forme aussi. */
      for (const step of STEPS) {
        const value = raw.answers && raw.answers[step.id];
        if (value !== undefined && validAnswer(step, value)) state.answers[step.id] = value;
        if (raw.texts && typeof raw.texts[step.id] === 'string') state.texts[step.id] = raw.texts[step.id];
      }
      if (typeof raw.current === 'string') state.current = raw.current;
    } catch (e) { /* brouillon illisible : on repart de zéro */ }
  }
  function forgetBrief() {
    try { sessionStorage.removeItem(STORE_KEY); } catch (e) { /* rien à effacer */ }
  }

  function stepById(id) { return STEPS.find(function (step) { return step.id === id; }) || null; }
  /* Une option avancée n'est pas dans la suite des écrans : on l'ouvre du récapitulatif, et elle y ramène. */
  function advanced(id) { const step = stepById(id); return !!(step && step.advanced); }
  /* Suite des écrans : les étapes visibles du parcours (sans `advanced`), puis le récapitulatif. */
  function sequence(view) {
    return view.visible.filter(function (step) { return !step.advanced; }).map(function (step) { return step.id; }).concat([RECAP]);
  }
  /* Écran où l'on peut aller : un de la suite, ou une option avancée qui s'applique au brief du moment. */
  function reachable(view, id) {
    return sequence(view).indexOf(id) >= 0 || view.visible.some(function (step) { return step.id === id && step.advanced; });
  }
  /* Premier écran du parcours : la première étape sans `advanced` (la description). */
  function firstStep() {
    const step = STEPS.find(function (candidate) { return available(candidate) && !candidate.advanced; });
    return step ? step.id : RECAP;
  }
  function setError(step, message) {
    const slot = $('step-' + step.id + '-error');
    if (slot) slot.textContent = message;
  }
  function focusStep() { focusTitle($('step-' + state.current + '-title')); }
  /* Retour au récapitulatif après un réglage : la ligne de l'étape quittée reprend le focus, à sa place à l'écran,
     plutôt que le titre en haut de page (le panneau des options avancées est souvent loin dessous). */
  function focusBack(from) {
    const row = from && document.querySelector('.step[data-step="' + RECAP + '"] [data-open="' + from + '"]');
    if (!row) { focusStep(); return; }
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function goTo(id, back) {
    clearTimeout(state.advanceTimer);
    const view = walk();
    const seq = sequence(view);
    state.current = reachable(view, id) ? id : seq[0];
    for (const panel of document.querySelectorAll('#view-wizard .step')) {
      const on = panel.dataset.step === state.current;
      show(panel, on);
      panel.classList.toggle('step--back', on && !!back);
    }
    if (state.current === RECAP) { state.editing = false; renderRecap(view); }
    if (state.current === BRIDGE) renderBridge(view);
    /* Prévenir dès la première question évite de tout remplir pour buter sur le solde ; au récapitulatif, l'avis de coût le dit. */
    const alert = $('wizard-alert');
    show(alert, shortOfCredits() && state.current !== RECAP);
    if (shortOfCredits()) fillCreditsAlert(alert);
    saveDraft();
    syncWizard(view);
    scrollTop();
  }

  function nextStep() {
    if (state.current === RECAP) { createNow(); return; }
    const view = walk();
    const step = stepById(state.current);
    const error = step ? stepError(step, view.before[step.id] || {}) : '';
    if (step) setError(step, error);
    if (error) return;
    const seq = sequence(view);
    const from = state.current;
    const aside = state.editing || advanced(from);
    goTo(aside ? RECAP : seq[Math.min(seq.indexOf(from) + 1, seq.length - 1)], false);
    if (aside) focusBack(from); else focusStep();
  }
  function prevStep() {
    const seq = sequence(walk());
    const from = state.current;
    const aside = state.editing || advanced(from);
    goTo(aside ? RECAP : seq[Math.max(seq.indexOf(from) - 1, 0)], true);
    if (aside) focusBack(from); else focusStep();
  }

  /* « Créer maintenant » part avec les réponses données, le reste à l'IA ; une réponse en erreur ramène à son écran. */
  function createNow() {
    const view = walk();
    const bad = view.visible.find(function (step) { return stepError(step, view.before[step.id]); });
    if (bad) {
      state.editing = false;
      goTo(bad.id, true);
      setError(bad, stepError(bad, view.before[bad.id]));
      focusStep();
      return;
    }
    if (!shortOfCredits()) startGeneration();
  }

  /* Enregistre une réponse ; un choix unique sans saisie fait avancer tout seul : une question, un clic. */
  function answer(step, value, advance) {
    state.answers[step.id] = value;
    setError(step, '');
    saveDraft();
    syncWizard();
    if (!advance) return;
    const from = state.current;
    clearTimeout(state.advanceTimer);
    state.advanceTimer = setTimeout(function () { if (state.current === from) nextStep(); }, AUTO_ADVANCE_MS);
  }

  function countLabel(seq) {
    if (state.current === RECAP) return 'Récapitulatif';
    if (advanced(state.current)) return 'Option avancée';
    return 'Étape ' + (seq.indexOf(state.current) + 1) + ' sur ' + (seq.length - 1);
  }
  /* Un point par écran du parcours avant le récapitulatif ; une option avancée, réglée après lui, les laisse tous faits. */
  function syncDots(seq) {
    const list = $('wizard-dots');
    const count = seq.length - 1;
    while (list.children.length > count) list.lastChild.remove();
    while (list.children.length < count) list.append(el('li'));
    const index = advanced(state.current) ? count : seq.indexOf(state.current);
    Array.from(list.children).forEach(function (dot, i) {
      dot.dataset.state = i < index ? 'done' : i === index ? 'current' : 'todo';
    });
  }
  /* Rien de répondu ni de prérempli par l'envie : l'étape se saute, « Continuer » se lit « Passer ». */
  function unanswered(step, before) {
    const value = shownAnswer(step, before);
    if (step.kind === 'text') return !String(value || '').trim();
    return value === undefined || value === ANY || (Array.isArray(value) && !value.length);
  }

  function syncWizard(view) {
    view = view || walk();
    const seq = sequence(view);
    const step = stepById(state.current);
    const before = step ? view.before[step.id] || {} : {};
    $('wizard-count').textContent = countLabel(seq);
    syncDots(seq);
    if (step) syncStep(step, before);
    /* Une option avancée, ou une étape rouverte du récapitulatif, y ramène : « Retour » et « Valider ». */
    const aside = state.editing || advanced(state.current);
    $('view-wizard').dataset.moment = state.current === RECAP ? 'recap' : step && step.moment === 'fin' ? 'fin' : 'debut';
    $('wizard-back').disabled = seq.indexOf(state.current) <= 0 && !aside;
    show($('wizard-create'), state.current !== RECAP);
    $('wizard-create').disabled = shortOfCredits();
    const next = $('wizard-next');
    next.disabled = state.current === RECAP && shortOfCredits();
    /* La description ne se saute pas tant qu'aucune idée n'existe : son bouton reste « Continuer » et dit pourquoi. */
    next.textContent = state.current === RECAP ? (state.demo ? 'Créer le gabarit' : 'Créer mon jeu') : aside ? 'Valider'
      : step && unanswered(step, before) && !stepError(step, before) ? 'Passer' : 'Continuer';
  }

  /* Met à jour l'écran d'une étape : choix pressé, options écartées (allowed, règle M2), maximum atteint, compteur. */
  function syncStep(step, before) {
    const panel = document.querySelector('.step[data-step="' + step.id + '"]');
    if (!panel || panel.dataset.look) return;
    const value = shownAnswer(step, before);
    if (step.kind === 'choice') {
      for (const button of panel.querySelectorAll('button[data-id]')) {
        const option = (step.options || []).find(function (o) { return o.id === button.dataset.id; });
        button.setAttribute('aria-pressed', String(value !== undefined && button.dataset.id === value));
        button.disabled = !!(option && step.allowed && !step.allowed(before, option));
      }
      for (const field of panel.querySelectorAll('[data-free]')) show(field, field.dataset.free === value);
    } else if (step.kind === 'multi' || step.kind === 'games') {
      const list = Array.isArray(value) ? value : [];
      const max = step.max || Infinity;
      for (const button of panel.querySelectorAll('button[data-id]')) {
        const id = button.dataset.id;
        const on = id === ANY ? list.length === 0 : list.indexOf(id) >= 0;
        button.setAttribute('aria-pressed', String(on));
        button.disabled = list.length >= max && !on && id !== ANY;
      }
      $('step-' + step.id + '-hint').textContent = list.length >= max ? 'C’est le maximum : retires-en un pour en choisir un autre.' : '';
    } else if (step.kind === 'text') {
      const input = $('step-' + step.id + '-input');
      /* « 1 234 / 4 000 » : les milliers de la description se lisent à la française. */
      $('step-' + step.id + '-count').textContent = input.value.length.toLocaleString('fr-FR') + ' / ' + input.maxLength.toLocaleString('fr-FR');
    }
  }
  /* Coche ou décoche `id` ; ANY vide la liste. Rend la nouvelle liste, sans dépasser `max`. */
  function toggled(list, id, max) {
    const current = Array.isArray(list) ? list : [];
    if (id === ANY) return [];
    if (current.indexOf(id) >= 0) return current.filter(function (item) { return item !== id; });
    return current.length < (max || Infinity) ? current.concat(id) : current;
  }

  /* ---------- Écrans des étapes, construits depuis tunnel.js ---------- */

  function enterNext(event) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); nextStep(); }
  }
  function anyButton(desc) {
    return el('button', { class: 'choice choice--any', type: 'button', 'aria-pressed': 'false', 'data-id': ANY }, [
      el('span', { class: 'choice__label', text: ANY_LABEL }),
      el('span', { class: 'choice__desc', text: desc || ANY_DESC }),
    ]);
  }
  /* ---------- Schémas des options (`scene`, tunnel.js) ---------- */
  /* NOTE 2026-11 : `scene` est [question, identifiant] d'une scène de web/js/filter-art.js, les mêmes dessins que les boutons
     du catalogue, ou un schéma tracé ici : ['gauge', valeur, maximum, graduation] et ['stairs', n]. Aucun texte, que des
     constantes : rien ici ne vient de l'API. web/studio.html ne charge pas filter-art.js (hors de la zone de ce chantier) :
     tant que sa balise manque, ce script l'appelle une fois et remplit les cases à son arrivée ; avec la balise, il ne
     fait rien. Un schéma impossible à dessiner disparaît : la carte garde son libellé. */
  const ART_SRC = '/js/filter-art.js';
  const SCENE_INK = { a: 'var(--art-a, currentColor)', b: 'var(--art-b, currentColor)', c: 'var(--art-c, currentColor)', t: 'currentColor' };
  const scenesWaiting = [];
  let artAsked = false;

  function svgPart(tag, attrs, ink, filled, dim) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    node.style.fill = filled ? SCENE_INK[ink] : 'none';
    node.style.stroke = filled ? 'none' : SCENE_INK[ink];
    if (dim) node.style.opacity = '0.35';
    return node;
  }
  /* Même cadre que les scènes de filter-art.js : 96 × 64, trait de 2 en bout carré. */
  function sceneSvg(kids) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 96 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'filter-art');
    svg.style.strokeWidth = '2';
    svg.style.strokeLinecap = 'square';
    kids.forEach(function (kid) { svg.append(kid); });
    return svg;
  }
  /* Chronomètre, puis une règle dont la partie pleine est la durée ; une graduation tous les `step`. */
  function gaugeScene(value, max, step) {
    const span = 80;
    const kids = [svgPart('circle', { cx: 48, cy: 22, r: 11 }, 't'), svgPart('rect', { x: 45, y: 6, width: 6, height: 4 }, 't', true),
      svgPart('path', { d: 'M48 22V14M48 22H55' }, 'c'), svgPart('rect', { x: 6, y: 40, width: 84, height: 12 }, 't', false, true),
      svgPart('rect', { x: 8, y: 42, width: Math.max(2, Math.round(span * value / max)), height: 8 }, 'a', true)];
    for (let t = 0; step > 0 && t <= max; t += step) kids.push(svgPart('path', { d: 'M' + (8 + Math.round(span * t / max)) + ' 56V60' }, 't', false, true));
    return sceneSvg(kids);
  }
  /* Autant de marches que de niveaux, un drapeau sur la dernière. */
  function stairsScene(n) {
    const w = Math.floor(84 / n);
    const x0 = 6 + Math.floor((84 - w * n) / 2);
    const dh = Math.round(30 / Math.max(1, n - 1));
    const top = 52 - (n - 1) * dh;
    const pole = x0 + n * w - 4;
    const kids = [];
    for (let i = 0; i < n; i++) kids.push(svgPart('rect', { x: x0 + i * w, y: 58 - 6 - i * dh, width: w - 1, height: 6 + i * dh }, i === n - 1 ? 'c' : 'a', true));
    kids.push(svgPart('path', { d: 'M' + pole + ' ' + top + 'V' + (top - 12) }, 'c'),
      svgPart('path', { d: 'M' + pole + ' ' + (top - 12) + 'H' + (pole - 9) + 'L' + (pole - 6) + ' ' + (top - 9) + 'L' + (pole - 9) + ' ' + (top - 6) + 'H' + pole + 'Z' }, 'c', true));
    return sceneSvg(kids);
  }
  const LOCAL_SCENES = { gauge: gaugeScene, stairs: stairsScene };

  /* Dessine la case ; faux si rien n'est prévu pour ce schéma. Sans filter-art.js, la case attend son chargement. */
  function paintScene(box, spec) {
    const local = LOCAL_SCENES[spec[0]];
    const art = window.ArcadianFilterArt;
    if (!local && !art) { scenesWaiting.push([box, spec]); loadArt(); return true; }
    const node = local ? local.apply(null, spec.slice(1)) : art.scene(spec[0], spec[1]);
    if (node) box.append(node);
    // Cadre et fond à la couleur du dessin, lue dans filter-art.js (studio.css n'en recopie plus aucune).
    if (node && !local && typeof art.palette === 'function') box.style.setProperty('--art-a', art.palette(spec[0], spec[1]).a);
    return !!node;
  }
  function loadArt() {
    if (artAsked) return;
    artAsked = true;
    const script = document.createElement('script');
    script.src = ART_SRC;
    const settle = function () {
      scenesWaiting.splice(0).forEach(function (w) { if (!window.ArcadianFilterArt || !paintScene(w[0], w[1])) w[0].remove(); });
    };
    script.addEventListener('load', settle);
    script.addEventListener('error', settle);
    document.head.append(script);
  }
  function sceneArt(option) {
    const box = el('span', { class: 'choice__scene', 'aria-hidden': 'true', 'data-scene': option.scene.join('/') });
    return paintScene(box, option.scene) ? box : null;
  }

  /* Illustration d'une option : schéma (`scene`), pictogramme en pixels (`art`, clés de INK) ou nuancier d'un style
     (`swatch`). Les couleurs du nuancier viennent des constantes du noyau, jamais de l'API. */
  function optionArt(option) {
    if (Array.isArray(option.scene) && option.scene.length) return sceneArt(option);
    if (Array.isArray(option.art) && option.art.length) return el('span', { class: 'choice__art', 'aria-hidden': 'true' }, [pixels(option.art)]);
    if (!option.swatch) return null;
    const box = el('span', { class: 'choice__swatch', 'aria-hidden': 'true' });
    box.style.background = option.swatch.bg || '';
    for (const color of [option.swatch.panel, option.swatch.ink].concat(option.swatch.players || [])) {
      if (!color) continue;
      const dot = el('span');
      dot.style.background = color;
      box.append(dot);
    }
    return box;
  }
  function optionButton(option) {
    const art = optionArt(option);
    const drawn = !!art && art.classList.contains('choice__scene');
    return el('button', { class: 'choice' + (drawn ? ' choice--scene' : ''), type: 'button', 'aria-pressed': 'false', 'data-id': option.id }, (art ? [art] : []).concat([
      el('span', { class: 'choice__label', text: option.label }),
      option.desc ? el('span', { class: 'choice__desc', text: option.desc }) : '',
      option.note ? el('span', { class: 'choice__note ui', text: option.note }) : '',
    ]));
  }
  /* Champ d'une option à saisie libre (« Autre chose ») : visible quand l'option est choisie. */
  function freeField(step, option) {
    const id = 'step-' + step.id + '-free-' + option.id;
    const input = el('input', { class: 'input', id: id, type: 'text', maxlength: option.input.maxLength || 200, placeholder: option.input.placeholder || '', autocomplete: 'off' });
    input.addEventListener('input', function () { state.texts[step.id] = input.value; setError(step, ''); saveDraft(); });
    input.addEventListener('keydown', enterNext);
    return el('div', { class: 'field step__extra hidden', 'data-free': option.id }, [el('label', { for: id, text: option.desc || option.label }), input]);
  }

  /* L'envie (`big`) se présente en grandes cartes illustrées. NOTE 2026-11 : elle n'est plus la première étape mais une
     option avancée (2026-11-29) : comme toute question, elle a son « Peu importe », qui la retire. */
  function mountChoice(step, body) {
    const options = step.options || [];
    /* Deux choix se partagent la largeur (choices--duo) ; trois tiennent en rangée ; cinq aussi (la durée) ; sinon quatre colonnes. */
    const grid = el('div', { class: 'choices ' + (step.big ? 'choices--envie' : options.length === 2 ? 'choices--trio choices--duo' : options.length <= 3 ? 'choices--trio' : options.length === 5 ? 'choices--4 choices--5' : 'choices--4'),
      role: 'group', 'aria-labelledby': 'step-' + step.id + '-title' }, [anyButton()].concat(options.map(optionButton)));
    body.append(grid);
    for (const option of options) if (option.input) body.append(freeField(step, option));
    grid.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-id]');
      if (!button || button.disabled) return;
      const option = options.find(function (o) { return o.id === button.dataset.id; });
      answer(step, button.dataset.id, !(option && option.input));
      if (option && option.input) $('step-' + step.id + '-free-' + option.id).focus();
    });
  }
  /* Boutons à cocher (étiquettes, jeux à mélanger) : aria-pressed dit s'il est coché ; plein, le groupe grise le reste. */
  function mountToggles(step, grid, anyDesc) {
    grid.prepend(anyButton(anyDesc));
    grid.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-id]');
      if (button && !button.disabled) answer(step, toggled(state.answers[step.id], button.dataset.id, step.max), false);
    });
  }
  function mountText(step, body) {
    const spec = step.input || {};
    const id = 'step-' + step.id + '-input';
    const rows = spec.multiline ? spec.rows || 3 : null;
    /* L'aide de l'étape (pour la description : quoi y dire, et la règle K1) s'entend avec le champ, pas seulement en
       parcourant la page (relecture du 2026-11-30). */
    const described = (step.help ? 'step-' + step.id + '-help ' : '') + 'step-' + step.id + '-count step-' + step.id + '-error';
    /* Plus de trois lignes : un grand champ d'écriture (la description), qu'on peut encore agrandir. */
    const input = el(spec.multiline ? 'textarea' : 'input', { class: spec.multiline ? 'textarea' + (rows > 3 ? ' step__long' : '') : 'input', id: id,
      type: spec.multiline ? null : 'text', rows: rows, maxlength: spec.maxLength || 200, placeholder: spec.placeholder || '', autocomplete: 'off',
      'aria-describedby': described });
    input.value = state.answers[step.id] || '';
    input.addEventListener('input', function () { answer(step, input.value, false); });
    if (!spec.multiline) input.addEventListener('keydown', enterNext);
    /* Les puces passent avant le champ : sous un grand champ, sur un téléphone, la barre collée en bas les couvrirait,
       et un toucher tomberait sur « Créer maintenant ». */
    if (Array.isArray(step.examples) && step.examples.length) body.append(examplesBox(step, input));
    body.append(el('div', { class: 'field' }, [el('label', { for: id, text: step.short || step.title }), input,
      el('span', { class: 'field__hint' }, [el('span', { id: 'step-' + step.id + '-count' })])]));
  }
  /* Puces d'inspiration d'une étape texte (`examples`), facultatives : chacune ajoute son texte en fin de champ, après
     une ligne vide, sans rien effacer de ce qui est écrit. Son nom ne dit pas ce qu'elle fait : une note cachée à l'œil,
     qui voit le paragraphe arriver, le dit au lecteur d'écran sur chaque puce (relecture du 2026-11-30). */
  function examplesBox(step, input) {
    const titleId = 'step-' + step.id + '-examples';
    const noteId = titleId + '-note';
    const chips = el('div', { class: 'chips', role: 'group', 'aria-labelledby': titleId }, step.examples.map(function (example, i) {
      return el('button', { class: 'chip', type: 'button', 'data-example': String(i), 'aria-describedby': noteId, text: example.label });
    }));
    chips.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-example]');
      const example = button && step.examples[Number(button.dataset.example)];
      if (!example) return;
      const kept = input.value.replace(/\s+$/, '');
      input.value = ((kept ? kept + '\n\n' : '') + example.text).slice(0, input.maxLength > 0 ? input.maxLength : undefined);
      answer(step, input.value, false);
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
    return el('div', { class: 'step__examples' }, [el('p', { class: 'step__sub ui', id: titleId, text: 'Pour t’inspirer · facultatif' }), chips,
      el('p', { id: noteId, hidden: true, text: 'Ajoute son texte en nouveau paragraphe, à la fin du champ « ' + (step.short || step.title) + ' », sans rien effacer.' })]);
  }
  function mountStep(step, body) {
    const look = LOOK_MOUNTS[step.id];
    const onPick = function (value) { answer(step, value, false); };
    if (look && LOOKS && typeof LOOKS[look] === 'function') {
      body.closest('.step').dataset.look = look;
      LOOKS[look](body, { value: state.answers[step.id] || ANY, onChange: function (id) { onPick(typeof id === 'string' ? id : ANY); } });
    } else if (step.kind === 'choice') mountChoice(step, body);
    else if (step.kind === 'text') mountText(step, body);
    else if (step.kind === 'images') IMAGES.mount(body, { max: step.max, value: state.answers[step.id] || [], onChange: function (list) { onPick(Array.isArray(list) ? list : []); } });
    else if (step.kind === 'multi') {
      const grid = el('div', { class: 'choices choices--4', role: 'group', 'aria-labelledby': 'step-' + step.id + '-title' }, (step.options || []).map(optionButton));
      body.append(grid);
      /* `none` : sous-titre du bouton « Peu importe » propre à l'étape (« Un seul mode »), sinon celui des étiquettes. */
      mountToggles(step, grid, step.none || 'Aucune imposée');
    } else if (step.kind === 'games') {
      const grid = el('div', { class: 'mix', id: 'mix-choices', role: 'group', 'aria-labelledby': 'step-' + step.id + '-title' });
      body.append(grid);
      mountToggles(step, grid, 'Une idée toute neuve');
    }
  }

  /* Construit une fois, après la lecture du brouillon, l'écran de chaque étape du tunnel, avant le palier. */
  let mounted = false;
  function mountAll() {
    if (mounted) return;
    mounted = true;
    const bridge = document.querySelector('.step[data-step="' + BRIDGE + '"]');
    for (const step of STEPS) {
      if (!available(step)) continue;
      const title = el('h1', { class: 'title-lg step__title', id: 'step-' + step.id + '-title', tabindex: '-1', text: step.title });
      const body = el('div', { class: 'step__body' });
      const panel = el('section', { class: 'step hidden' + (step.moment === 'fin' ? ' step--fin' : ''), 'data-step': step.id, 'aria-labelledby': title.id }, [
        title, el('p', { class: 'lead', id: 'step-' + step.id + '-help', text: step.help || '' }), body,
        el('p', { class: 'field__hint step__hint', id: 'step-' + step.id + '-hint', role: 'status' }),
        el('p', { class: 'field__error step__error', id: 'step-' + step.id + '-error', role: 'alert' }),
      ]);
      bridge.before(panel);
      pixelTitle(title);
      mountStep(step, body);
      for (const input of panel.querySelectorAll('[data-free] input')) input.value = state.texts[step.id] || '';
    }
    for (const title of document.querySelectorAll('#view-wizard .step > .step__title:not([aria-label])')) pixelTitle(title);
  }

  /* Palier : le jeu peut naître tout de suite ; chaque personnalisation de fin est nommée et ouvre son écran.
     DEPRECATED 2026-11 : BRIDGE n'est plus dans la suite des écrans (renderAdvanced le remplace) ; gardé jusqu'à l'accord
     de suppression, avec sa section de studio.html. */
  function renderBridge(view) {
    const list = $('bridge-list');
    list.textContent = '';
    for (const step of view.visible) {
      if (step.moment !== 'fin') continue;
      const button = el('button', { class: 'chip', type: 'button', text: step.short || step.title });
      button.addEventListener('click', function () { goTo(step.id, false); focusStep(); });
      list.append(button);
    }
  }

  /* Texte long ramené à une ligne de récapitulatif : la description entière se lit au-dessus, dans la citation. */
  const ROW_TEXT_MAX = 160;
  function excerpt(text) {
    const flat = String(text || '').replace(/\s+/g, ' ').trim();
    return flat.length > ROW_TEXT_MAX ? flat.slice(0, ROW_TEXT_MAX).replace(/\s+\S*$/, '') + '…' : flat;
  }
  /* Réponse d'une étape en clair, pour le récapitulatif ; '' quand l'IA choisira. */
  function answerText(step, before) {
    const value = shownAnswer(step, before);
    const labelOf = function (id) { const o = (step.options || []).find(function (x) { return x.id === id; }); return o ? o.label : ''; };
    if (step.kind === 'text') return excerpt(value);
    if (step.kind === 'images') return Array.isArray(value) && value.length ? plural(value.length, 'image', 'images') : '';
    if (step.kind === 'games') return (value || []).map(mixTitle).join(', ');
    if (step.kind === 'multi') return (value || []).map(labelOf).filter(Boolean).join(', ');
    const free = String(state.texts[step.id] || '').trim();
    const option = (step.options || []).find(function (o) { return o.id === value; });
    return option ? option.label + (option.input && free ? ' : ' + free : '') : '';
  }
  /* Les images partent en base64 : le brief affiché n'en montre que la taille. */
  function briefJson(brief) {
    return JSON.stringify(brief, function (key, value) { return key === 'png' && typeof value === 'string' ? '(' + value.length + ' caractères)' : value; }, 2);
  }

  /* Réponse donnée par le créateur lui-même (pas seulement préremplie par l'envie) : comptée sur le panneau replié. */
  function answered(step) {
    const value = state.answers[step.id];
    return Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim() !== '';
  }
  /* Ligne du récapitulatif ou du panneau des options avancées : un clic ouvre l'étape, qui ramène ici (focusBack). */
  function recapRow(step, before) {
    const text = answerText(step, before);
    const button = el('button', { class: 'recap__row' + (step.advanced ? ' recap__row--fin' : ''), type: 'button', 'data-open': step.id }, [
      el('span', { class: 'recap__k', text: step.short || step.title }),
      el('span', { class: 'recap__v' + (text ? '' : ' recap__empty'), text: text || step.empty || AI_LABEL }),
      el('span', { class: 'recap__edit', text: text ? 'Modifier' : 'Choisir' }),
    ]);
    button.addEventListener('click', function () { state.editing = true; goTo(step.id, true); focusStep(); });
    return el('li', null, [button]);
  }
  /* Panneau replié des options avancées : toutes celles qui s'appliquent au brief du moment, par groupe, et le compte de
     celles qu'on a réglées, lisible sans le déplier. */
  function renderAdvanced(view) {
    const box = $('advanced-body');
    box.textContent = '';
    let set = 0;
    for (const group of ADVANCED_GROUPS) {
      const steps = view.visible.filter(function (step) { return step.advanced && (step.moment === 'fin') === (group.moment === 'fin'); });
      if (!steps.length) continue;
      const titleId = 'advanced-' + group.moment;
      const list = el('ul', { class: 'recap advanced__list', 'aria-labelledby': titleId });
      for (const step of steps) {
        if (answered(step)) set++;
        list.append(recapRow(step, view.before[step.id] || {}));
      }
      box.append(el('h3', { class: 'advanced__group ui', id: titleId, text: group.label }), list);
    }
    $('advanced-count').textContent = set ? plural(set, 'réglée', 'réglées') : 'Facultatif';
    $('advanced').open = state.advancedOpen;
  }

  function renderRecap(view) {
    const brief = buildBrief();
    const idea = $('recap-idea');
    idea.textContent = brief.vision || brief.idea || '';
    idea.classList.remove('recap__idea--full');
    // Le bouton n'apparaît que si la coupure à huit lignes cache vraiment du texte, mesuré une fois l'étape affichée.
    const more = $('recap-more');
    if (more) {
      more.classList.add('hidden');
      more.setAttribute('aria-expanded', 'false');
      more.onclick = function () {
        idea.classList.add('recap__idea--full');
        more.setAttribute('aria-expanded', 'true');
        more.classList.add('hidden');
      };
      const measure = function () { more.classList.toggle('hidden', idea.scrollHeight <= idea.clientHeight + 1); };
      if (window.requestAnimationFrame) window.requestAnimationFrame(measure); else setTimeout(measure, 0);
    }
    const list = $('recap-list');
    list.textContent = '';
    for (const step of view.visible) if (!step.advanced) list.append(recapRow(step, view.before[step.id] || {}));
    renderAdvanced(view);
    const notice = $('recap-notice');
    const enough = !shortOfCredits();
    notice.classList.toggle('notice--error', !enough);
    notice.textContent = '';
    if (enough) {
      notice.append('La création coûte ' + plural(COSTS.generate, 'crédit', 'crédits') + ', débités seulement si le jeu passe la vérification.'
        + (state.credits == null ? '' : ' Il t’en reste ' + state.credits + '.'));
    } else {
      fillCreditsAlert(notice);
    }
    show(notice, true);
    $('recap-json').textContent = briefJson(brief);
    show($('recap-demo'), state.demo);
    /* NOTE 2026-12 : en démonstration, aucune IA ne lit la description : le Studio assemble un gabarit (PROTOCOL §10.5). */
    $('recap-lead').textContent = state.demo
      ? 'Sans IA branchée, le Studio assemble un gabarit jouable à partir de tes réponses, dans les règles du SDK. Un clic sur une ligne permet de la modifier.'
      : 'L’IA part de ta description et de tes réponses, et décide du reste dans les règles du SDK. Un clic sur une ligne permet de la modifier.';
    /* Une consigne déjà affichée décrivait peut-être un autre brief : on la retire, le bouton revient s'il a marché. */
    show($('recap-prompt'), false);
    /* GET /studio/prompt demande un compte : un visiteur voit l'encadré, sans bouton qui disparaîtrait au premier clic. */
    show($('recap-prompt-btn'), !state.promptGone && !!window.ArcadianAPI.session());
    $('recap-prompt-btn').disabled = false;
  }

  /* ---------- Jeux à mélanger, démarrage du tunnel ---------- */

  const MIX_SHOWN = 12;
  /* « Créer un jeu similaire » (web/js/game.js) ouvre /studio.html?remix=<slug> : ce jeu est coché d'avance à l'étape des
     jeux à mélanger. Format recopié de server/api/games.js (SLUG_RE, SLUG_MAX), juge final. */
  const SLUG_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const SLUG_MAX = 48;
  function gamesStep() { return STEPS.find(function (step) { return step.kind === 'games'; }) || null; }
  function remixFrom(value) {
    const step = gamesStep();
    const slug = String(value || '').trim();
    if (!step || !slug || slug.length > SLUG_MAX || !SLUG_FORMAT.test(slug)) return;
    const list = Array.isArray(state.answers[step.id]) ? state.answers[step.id] : [];
    if (list.indexOf(slug) < 0) state.answers[step.id] = [slug].concat(list).slice(0, step.max || 3);
  }
  /* Un jeu coché qui n'est ni officiel ni parmi les plus joués : sa carte est demandée à part, après l'index statique.
     NOTE 2026-11 : le serveur refuse un brief dont un jeu à mélanger n'existe pas (server/studio/prompt.js) ; un 404 le
     retire donc des réponses, une API endormie (503) le laisse, nommé par son slug au récapitulatif. */
  function loadPickedGames() {
    const step = gamesStep();
    if (!step || !$('mix-choices') || !window.ArcadianCards) return;
    window.ArcadianCards.officialCards().then(function () {
      for (const slug of state.answers[step.id] || []) {
        if (state.mixGames.some(function (game) { return game.slug === slug; })) continue;
        window.ArcadianAPI.get('/games/' + encodeURIComponent(slug))
          .then(function (data) { addMixGames([data && data.game ? data.game : data], true); })
          .catch(function (error) {
            if (!error || error.status !== 404) return;
            state.answers[step.id] = (state.answers[step.id] || []).filter(function (known) { return known !== slug; });
            saveDraft();
            syncWizard();
          });
      }
    });
  }

  function startGeneration() {
    /* Visiteur sans compte : ses réponses attendent dans sessionStorage pendant le détour par la connexion. */
    if (!window.ArcadianAPI.session()) {
      saveDraft();
      window.ArcadianAPI.requireAuth();
      return;
    }
    const brief = buildBrief();
    /* Écran secret ni demandé ni refusé : aucun avis d'écran secret manquant ne doit suivre. */
    state.askedSecret = typeof brief.secretScreen === 'boolean' ? brief.secretScreen : null;
    runJob({ kind: 'generate', path: '/studio/generate', body: { brief: brief } });
  }

  let mixLoaded = false;
  function openWizard(id) {
    mountAll();
    if (!mixLoaded && $('mix-choices')) { mixLoaded = true; loadMixGames(); }
    state.editing = false;
    for (const step of STEPS) {
      const input = $('step-' + step.id + '-input');
      if (input) input.value = state.answers[step.id] || '';
    }
    showView('wizard');
    goTo(id, false);
  }
  /* « Modifier ma demande » après un échec : retour au récapitulatif, ou au début s'il n'y a pas encore d'idée. */
  function editRequest() { openWizard(buildBrief().idea ? RECAP : firstStep()); }

  /* L'étape qui reçoit ?idea= est celle dont la réponse devient `idea`, reconnue à l'essai, sans lire son identifiant :
     celle du parcours d'abord (la description, depuis le 2026-11-29), une option avancée à défaut. */
  function ideaStep() {
    const givesIdea = function (step) {
      if (step.kind !== 'text') return false;
      const probe = {};
      step.apply(probe, 'idée de sonde');
      return probe.idea === 'idée de sonde';
    };
    return STEPS.find(function (step) { return !step.advanced && givesIdea(step); }) || STEPS.find(givesIdea) || null;
  }
  /* ?idea=<texte> (accueil, fiche d'un jeu) ouvre un nouveau parcours avec cette idée ; ?remix=<slug> coche un jeu.
     NOTE 2026-11 (relecture du 2026-11-30) : un lien n'est pas le créateur. Il mettait jusqu'à 4 000 caractères dans la
     description, invisibles compris ; il n'y met plus qu'une ligne visible (linkIdeaOf de tunnel.js : IDEA_MAX, soit
     300 caractères, la borne du formulaire de l'accueil), dans le champ ouvert à l'écran, à relire et à changer. */
  function startWizard(params) {
    loadDraft();
    const step = ideaStep();
    const idea = TUNNEL && typeof TUNNEL.linkIdeaOf === 'function' ? TUNNEL.linkIdeaOf(params.get('idea')) : '';
    if (idea && step && state.answers[step.id] !== idea) {
      state.answers = {};
      state.texts = {};
      state.answers[step.id] = idea;
      state.current = step.id;
    }
    if (params.has('idea')) forgetLinkIdea(params);
    remixFrom(params.get('remix'));
    saveDraft();
    openWizard(state.current || firstStep());
    loadPickedGames();
  }
  /* L'adresse oublie l'idée une fois reprise : sinon un rechargement, ou le retour de la page de connexion (qui revient
     à l'adresse d'avant), remettrait l'idée du lien à la place de ce que le créateur en a fait. */
  function forgetLinkIdea(params) {
    const rest = new URLSearchParams(params);
    rest.delete('idea');
    const query = rest.toString();
    try {
      window.history.replaceState(window.history.state, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
    } catch (e) { /* adresse inchangée : comme avant, un rechargement reprendrait l'idée du lien */ }
  }

  function setupWizard() {
    $('wizard-create').addEventListener('click', createNow);
    $('wizard-next').addEventListener('click', nextStep);
    $('wizard-back').addEventListener('click', prevStep);
    $('recap-prompt-btn').addEventListener('click', showPrompt);
    /* DEPRECATED 2026-11 : bouton du palier, que plus aucun parcours n'affiche. */
    $('bridge-recap').addEventListener('click', function () { goTo(RECAP, false); focusStep(); });
    const panel = $('advanced');
    panel.addEventListener('toggle', function () { state.advancedOpen = panel.open; });
  }
  function durationLabel(seconds) {
    return seconds < 60 ? seconds + ' s' : Math.floor(seconds / 60) + ' min' + (seconds % 60 ? ' ' + (seconds % 60) : '');
  }

  /* ---------- Progression en direct ---------- */

  const build = { status: {}, detail: {}, hidden: {}, current: '', startedAt: 0, clock: 0, raf: 0, frame: 0, sceneStart: 0 };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function renderBuildSteps() {
    const list = $('progress-steps');
    list.textContent = '';
    for (const step of BUILD_STEPS) {
      if (build.hidden[step.id]) continue;
      const status = build.status[step.id] || 'todo';
      list.append(el('li', { class: 'steps__item', 'data-state': status, 'aria-current': status === 'active' ? 'step' : null }, [
        el('span', { class: 'steps__mark' }),
        el('span', null, [
          el('span', { class: 'steps__label', text: step.label }),
          el('span', { class: 'steps__detail', text: build.detail[step.id] || '' }),
        ]),
      ]));
    }
  }

  function markStep(id, attempt, detail) {
    const step = byId(BUILD_STEPS, id);
    if (!step) return;
    for (const other of BUILD_STEPS) if (build.status[other.id] === 'active') build.status[other.id] = 'done';
    /* Enregistrer sans être passé par la réparation : le jeu était bon du premier coup. */
    if (id === 'save' && !build.status.repair) markSkipped();
    build.status[id] = 'active';
    build.hidden[id] = false;
    /* Le serveur annonce parfois deux fois la même étape, la seconde avec son détail : la scène ne repart pas de zéro pour autant. */
    if (build.current !== id) build.sceneStart = build.frame;
    build.current = id;
    const text = typeof detail === 'string' && detail.trim() ? detail.trim() : step.live;
    build.detail[id] = attempt > 1 ? 'Tentative ' + attempt + ' : ' + text : text;
    renderBuildSteps();
    $('progress-live').textContent = step.label + '. ' + build.detail[id];
    if (reducedMotion.matches) drawScene();
  }

  function markSkipped() {
    const repair = byId(BUILD_STEPS, 'repair');
    build.status.repair = 'skipped';
    build.detail.repair = repair.skipped;
  }

  function tick() {
    const seconds = Math.floor((Date.now() - build.startedAt) / 1000);
    $('progress-timer').textContent = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    $('progress-tip').textContent = TIPS[Math.floor(seconds / 7) % TIPS.length];
  }

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = '';
  }

  function openProgress(kind) {
    build.status = {};
    build.detail = {};
    /* Une amélioration repart du jeu existant, sans repasser par la conception : la ligne n'apparaît que si le serveur l'annonce. */
    build.hidden = kind === 'iterate' ? { design: true } : {};
    build.current = '';
    build.frame = 0;
    build.sceneStart = 0;
    build.startedAt = Date.now();
    $('progress-eyebrow').textContent = kind === 'iterate' ? 'Amélioration en cours' : 'Création en cours';
    $('progress-title').textContent = kind === 'iterate' ? 'Ton jeu se transforme' : 'Ton jeu prend vie';
    $('progress-live').textContent = '';
    renderBuildSteps();
    tick();
    build.clock = setInterval(tick, 1000);
    window.addEventListener('beforeunload', warnBeforeLeaving);
    showView('progress');
    focusTitle($('progress-title'));
    cancelAnimationFrame(build.raf);
    if (reducedMotion.matches) drawScene();
    else build.raf = requestAnimationFrame(animate);
  }

  function closeProgress() {
    clearInterval(build.clock);
    cancelAnimationFrame(build.raf);
    window.removeEventListener('beforeunload', warnBeforeLeaving);
  }

  function animate() {
    build.frame++;
    drawScene();
    build.raf = requestAnimationFrame(animate);
  }

  /* Petit théâtre en 320 × 180, la surface logique des jeux : chaque étape du serveur a sa scène. */
  const SCREEN_W = 320;
  const SCREEN_H = 180;
  /* Pas de jaune parmi les robots : il est réservé aux objets à ramasser, comme dans les jeux (SPEC.md F7). */
  const ACTORS = [INK.g, INK.p, INK.c, INK.o];
  const CODE_INKS = [INK.p, INK.w, INK.c, INK.w, INK.g, INK.s];

  function noise(n) { return (Math.imul(n + 1, 2654435761) >>> 0) % 997; }
  function bounce(t, span) { const m = t % (2 * span); return m < span ? m : 2 * span - m; }

  function drawGrid(ctx) {
    ctx.fillStyle = 'rgba(0, 245, 255, 0.09)';
    for (let x = 0; x < SCREEN_W; x += 16) ctx.fillRect(x, 0, 1, SCREEN_H);
    for (let y = 4; y < SCREEN_H; y += 16) ctx.fillRect(0, y, SCREEN_W, 1);
  }

  /* Un contour posé d'un coup ferait décor ; tracé sur `length` pixels à la fois, il se lit comme un plan en train d'être dessiné. */
  function traceFrame(ctx, x, y, w, h, length, color) {
    ctx.fillStyle = color;
    const top = Math.min(length, w);
    ctx.fillRect(x, y, top, 2);
    const right = Math.min(Math.max(length - w, 0), h);
    ctx.fillRect(x + w - 2, y, 2, right);
    const bottom = Math.min(Math.max(length - w - h, 0), w);
    ctx.fillRect(x + w - bottom, y + h - 2, bottom, 2);
    const left = Math.min(Math.max(length - 2 * w - h, 0), h);
    ctx.fillRect(x, y + h - left, 2, left);
  }

  function sceneDesign(ctx, f) {
    drawGrid(ctx);
    const loop = f % 300;
    traceFrame(ctx, 48, 34, 224, 116, loop * 6, INK.c);
    const spawns = [[80, 62], [240, 122], [240, 62], [80, 122]];
    const shown = Math.floor((loop - 120) / 24);
    spawns.forEach(function (spot, i) {
      if (i > shown) return;
      ctx.fillStyle = ACTORS[i];
      ctx.fillRect(spot[0] - 5, spot[1] - 5, 10, 10);
    });
    if (shown >= 4) {
      ctx.fillStyle = INK.y;
      ctx.fillRect(156, 88, 8, 8);
    }
  }

  function drawCodeLine(ctx, index, y, typed, tint) {
    let x = 24 + (noise(index) % 3) * 12;
    let left = typed;
    let cursor = x;
    for (let part = 0; part < 4 && left > 0; part++) {
      const size = 3 + noise(index * 7 + part) % 7;
      const drawn = Math.min(size, left);
      ctx.fillStyle = tint || CODE_INKS[noise(index * 13 + part) % CODE_INKS.length];
      ctx.fillRect(x, y, drawn * 4 - 1, 5);
      cursor = x + drawn * 4;
      x += size * 4 + 3;
      left -= size;
    }
    return cursor;
  }
  function codeLineLength(index) {
    let total = 0;
    for (let part = 0; part < 4; part++) total += 3 + noise(index * 7 + part) % 7;
    return total;
  }

  function sceneCode(ctx, f) {
    const rows = 13;
    let typed = Math.floor(f * 0.7);
    let line = 0;
    while (line < 400 && typed >= codeLineLength(line)) { typed -= codeLineLength(line); line++; }
    const first = Math.max(0, line - rows + 1);
    for (let i = first; i <= line; i++) {
      const y = 18 + (i - first) * 11;
      const end = drawCodeLine(ctx, i, y, i === line ? typed : 99);
      if (i === line && f % 40 < 24) {
        ctx.fillStyle = INK.w;
        ctx.fillRect(end + 1, y - 1, 4, 7);
      }
    }
  }

  function sceneValidate(ctx, f) {
    ctx.fillStyle = '#0f0f1a';
    ctx.fillRect(0, 0, SCREEN_W, 14);
    ACTORS.forEach(function (color, i) {
      ctx.fillStyle = color;
      ctx.fillRect(8 + i * 44, 4, 6, 6);
      ctx.fillRect(18 + i * 44, 6, 4 + (Math.floor(f / (50 + i * 17)) % 6) * 3, 2);
    });
    ctx.fillStyle = INK.w;
    ctx.fillRect(SCREEN_W - 8 - bounce(Math.floor(f / 3), 60), 6, bounce(Math.floor(f / 3), 60), 2);
    traceFrame(ctx, 16, 24, 288, 140, 9999, INK.s);
    for (let i = 0; i < 3; i++) {
      if ((f + i * 50) % 150 > 110) continue;
      ctx.fillStyle = INK.y;
      ctx.fillRect(40 + noise(Math.floor((f + i * 50) / 150) * 3 + i) % 240, 40 + noise(Math.floor((f + i * 50) / 150) * 5 + i) % 110, 5, 5);
    }
    ACTORS.forEach(function (color, i) {
      ctx.fillStyle = color;
      ctx.fillRect(22 + bounce(f * (1.3 + i * 0.4) + i * 70, 268), 30 + bounce(f * (0.9 + i * 0.3) + i * 40, 120), 9, 9);
    });
  }

  function sceneRepair(ctx, f) {
    const rows = 13;
    const sick = 2 + noise(Math.floor(f / 110)) % 9;
    const phase = f % 110;
    for (let i = 0; i < rows; i++) {
      const y = 18 + i * 11;
      if (i !== sick) { drawCodeLine(ctx, i + 40, y, 99); continue; }
      const fixed = phase > 70;
      if (fixed || phase % 16 < 10) drawCodeLine(ctx, i + 40, y, 99, fixed ? INK.g : INK.r);
      ctx.fillStyle = fixed ? INK.g : INK.r;
      ctx.fillRect(10, y, 5, 5);
      if (phase > 60 && phase < 84) {
        ctx.fillStyle = INK.y;
        for (let s = 0; s < 5; s++) ctx.fillRect(40 + noise(s + phase) % 150, y - 6 + noise(s * 3 + phase) % 16, 2, 2);
      }
    }
  }

  function sceneSave(ctx, f) {
    drawGrid(ctx);
    const x = 116;
    const y = 36;
    ctx.fillStyle = INK.s;
    ctx.fillRect(x, y, 88, 96);
    ctx.fillStyle = '#0f0f1a';
    ctx.fillRect(x + 4, y + 4, 80, 88);
    ctx.fillStyle = INK.p;
    ctx.fillRect(x + 12, y + 12, 64, 36);
    ctx.fillStyle = INK.w;
    ctx.fillRect(x + 20, y + 22, 48, 4);
    ctx.fillRect(x + 20, y + 32, 30, 4);
    ctx.fillStyle = INK.s;
    for (let i = 0; i < 6; i++) ctx.fillRect(x + 14 + i * 11, y + 62, 6, 22);
    const fill = Math.min(120, (f % 150) * 1.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(100, 148, 120, 6);
    ctx.fillStyle = INK.g;
    ctx.fillRect(100, 148, Math.floor(fill / 6) * 6, 6);
  }

  const SCENES = { design: sceneDesign, code: sceneCode, validate: sceneValidate, repair: sceneRepair, save: sceneSave };

  function drawScene() {
    const ctx = $('progress-canvas').getContext('2d');
    ctx.fillStyle = INK.k;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    const scene = SCENES[build.current];
    /* Sans animation, on fige chaque scène sur une image représentative plutôt que sur son tout début. */
    if (scene) scene(ctx, reducedMotion.matches ? 200 : build.frame - build.sceneStart);
    else if (build.frame % 60 < 36) {
      ctx.fillStyle = INK.c;
      ctx.fillRect(24, 18, 6, 9);
    }
  }

  /* ---------- Rapport de validation ---------- */

  function issueItem(issue, kind) {
    const detail = issue && issue.detail != null
      ? String(typeof issue.detail === 'string' ? issue.detail : JSON.stringify(issue.detail)).slice(0, 220)
      : '';
    return el('li', { class: 'report__issue', 'data-kind': kind }, [
      issue && issue.rule ? el('span', { class: 'report__rule', text: String(issue.rule) }) : '',
      String((issue && issue.message) || 'Règle non respectée'),
      detail ? el('span', { class: 'report__detail', text: detail }) : '',
    ]);
  }

  function familyOf(issue) {
    const rule = String((issue && issue.rule) || '');
    return /^[A-N]\d/.test(rule) ? rule[0] : '';
  }

  function playersLabel(players) {
    if (!players) return '';
    if (players.teams) return 'Foule, ' + players.teams + ' équipes';
    return players.min === players.max ? plural(players.min, 'joueur', 'joueurs') : players.min + ' à ' + plural(players.max, 'joueur', 'joueurs');
  }

  function runsTable(runs) {
    const endings = { time: 'Au chrono', end: 'Fin de manche' };
    const table = el('table', { class: 'report__runs' }, [
      el('thead', null, [el('tr', null, ['Joueurs', 'Manche', 'Fin', 'Calcul'].map(function (h) { return el('th', { scope: 'col', text: h }); }))]),
    ]);
    const body = el('tbody');
    for (const run of runs) {
      body.append(el('tr', null, [
        el('td', { text: String(run.players) }),
        el('td', { text: Number.isFinite(run.frames) ? Math.round(run.frames / 60) + ' s' : '' }),
        el('td', { text: endings[run.endedBy] || String(run.endedBy || '') }),
        el('td', { text: Number.isFinite(run.ms) ? Math.round(run.ms) + ' ms' : '' }),
      ]));
    }
    table.append(body);
    return table;
  }

  function sheetList(meta) {
    const rows = [];
    const genre = byId(GENRES, meta.genre);
    if (genre) rows.push(['Genre', genre.label]);
    if (meta.controls) rows.push(['Manette', controlsLabel(meta.controls)]);
    /* PROTOCOL.md §9.2 : `phoneScreen` dit si le jeu dessine un écran privé ; absent d'un validateur plus ancien. */
    if (typeof meta.phoneScreen === 'boolean') rows.push(['Téléphone', TX ? TX.label('phone', meta.phoneScreen ? 'secret' : 'pad') : '']);
    if (meta.players) rows.push(['Joueurs', playersLabel(meta.players)]);
    if (Number.isFinite(meta.duration)) rows.push(['Manche', durationLabel(meta.duration)]);
    const options = meta.options && typeof meta.options === 'object' ? Object.keys(meta.options) : [];
    if (options.length) {
      rows.push(['Réglages', options.map(function (key) { return (meta.options[key] && meta.options[key].label) || key; }).join(', ')]);
    }
    if (typeof meta.hasBot === 'boolean') rows.push(['Robots', meta.hasBot ? 'Disponibles' : 'Non prévus']);
    const list = el('dl', { class: 'report__sheet' });
    for (const row of rows) list.append(el('dt', { text: row[0] }), el('dd', { text: row[1] }));
    return rows.length ? list : null;
  }

  function renderReport(box, report) {
    box.textContent = '';
    show(box, !!report);
    if (!report) return;
    const errors = Array.isArray(report.errors) ? report.errors : [];
    const warnings = Array.isArray(report.warnings) ? report.warnings : [];
    const runs = Array.isArray(report.runs) ? report.runs : [];
    const ok = report.ok === true;
    const titleId = box.id + '-title';
    box.setAttribute('aria-labelledby', titleId);
    box.append(el('h2', { class: 'card__title ui', id: titleId, text: 'Rapport de validation' }));
    box.append(el('p', { class: 'report__verdict', 'data-ok': String(ok), text: ok ? 'Conforme au SDK' : errors.length ? plural(errors.length, 'règle non respectée', 'règles non respectées') : 'Jeu non conforme' }));

    const facts = [];
    if (runs.length) {
      const counts = runs.map(function (run) { return run.players; }).filter(Number.isFinite);
      const lo = Math.min.apply(null, counts);
      const hi = Math.max.apply(null, counts);
      facts.push(plural(runs.length, 'manche rejouée', 'manches rejouées') + ' par des robots'
        + (counts.length ? (lo === hi ? ' à ' + plural(lo, 'joueur', 'joueurs') : ', de ' + lo + ' à ' + plural(hi, 'joueur', 'joueurs')) : '') + '.');
    }
    if (warnings.length) facts.push(plural(warnings.length, 'avertissement', 'avertissements') + ' sans gravité.');
    if (facts.length) box.append(el('p', { class: 'report__summary', text: facts.join(' ') }));

    /* Le mode vient de la fiche du validateur (PROTOCOL.md §8.1) ; sans lui, c'est le défaut du noyau. */
    const meta = report.meta && typeof report.meta === 'object' ? report.meta : null;
    const mode = meta && byId(MODES, meta.mode) ? meta.mode : DEFAULT_MODE;
    if (meta) box.append(el('p', { class: 'report__mode', text: 'Façon de jouer : ' + modeLabel(mode, meta.turnSeconds) }));
    const issueIn = function (family) {
      return errors.concat(warnings).some(function (issue) { return familyOf(issue) === family[0]; });
    };
    let checked = mode === 'turns' || issueIn(TURN_RULE_FAMILY) ? RULE_FAMILIES.concat([TURN_RULE_FAMILY]) : RULE_FAMILIES;
    if ((meta && meta.phoneScreen === true) || issueIn(PHONE_RULE_FAMILY)) checked = checked.concat([PHONE_RULE_FAMILY]);

    const families = el('ul', { class: 'report__families', 'aria-label': 'Familles de règles vérifiées' });
    for (const family of checked) {
      const bad = errors.filter(function (issue) { return familyOf(issue) === family[0]; }).length;
      const soft = warnings.filter(function (issue) { return familyOf(issue) === family[0]; }).length;
      const note = bad ? ' : ' + plural(bad, 'erreur', 'erreurs') : soft ? ' : ' + plural(soft, 'avertissement', 'avertissements') : '';
      families.append(el('li', { class: 'report__family', 'data-state': bad ? 'error' : soft ? 'warn' : 'ok', text: family[1] + note }));
    }
    box.append(families);

    if (errors.length) {
      box.append(el('h3', { class: 'report__h', text: 'À corriger' }), el('ul', { class: 'report__issues' }, errors.map(function (issue) { return issueItem(issue, 'error'); })));
    }
    if (warnings.length) {
      box.append(el('h3', { class: 'report__h', text: 'Avertissements' }), el('ul', { class: 'report__issues' }, warnings.map(function (issue) { return issueItem(issue, 'warning'); })));
    }
    const sheet = report.meta && typeof report.meta === 'object' ? sheetList(report.meta) : null;
    if (sheet) box.append(el('details', { class: 'report__more' }, [el('summary', { text: 'Fiche du jeu' }), sheet]));
    if (runs.length) box.append(el('details', { class: 'report__more' }, [el('summary', { text: 'Détail des manches rejouées' }), runsTable(runs)]));
  }

  /* ---------- Génération et amélioration ---------- */

  /* Un code machine (« NO_CREDITS ») n'est pas un message : on lui préfère une phrase. */
  function readable(message, fallback) {
    const text = typeof message === 'string' ? message.trim() : '';
    return /\s/.test(text) ? text : fallback;
  }

  /* « Aucun crédit n'a été débité » figure aussi dans les échecs de validation : seuls un 402 ou « crédits insuffisants » désignent un solde trop bas. */
  function isCreditError(error, message) {
    return (error && error.status === 402) || /cr[ée]dits?\s+insuffisants?/i.test(String(message || ''));
  }

  function refreshCredits() {
    window.ArcadianAPI.me().then(function (user) {
      if (!user || !Number.isFinite(user.credits)) return;
      state.credits = user.credits;
      renderCredits();
      syncImprove();
    }).catch(function () { /* le solde affiché reste le dernier connu */ });
  }

  function runJob(job) {
    if (state.busy) return;
    state.busy = true;
    /* Un rapport encore en route décrirait l'ancienne version du jeu. */
    state.reportTicket++;
    $('preview').textContent = '';
    stopClip();
    openProgress(job.kind);
    let settled = false;
    const settle = function (action) {
      if (settled) return;
      settled = true;
      state.busy = false;
      closeProgress();
      action();
    };
    const onEvent = function (event, data) {
      const payload = data && typeof data === 'object' ? data : {};
      if (event === 'step') markStep(payload.step, payload.attempt, payload.detail);
      else if (event === 'done' && payload.game) settle(function () { jobDone(job, payload); });
      else if (event === 'fail') settle(function () { jobFailed(job, payload.message, payload.report, null); });
    };
    /* Une écriture n'est jamais relancée (api.js) : le serveur, peut-être rendormi pendant le parcours, doit d'abord répondre. */
    Promise.resolve()
      .then(function () { return window.ArcadianAPI.wake(); })
      .then(function () { return window.ArcadianAPI.sse(job.path, job.body, onEvent); })
      .then(function () {
        settle(function () { jobFailed(job, 'La connexion s’est interrompue avant la fin. Réessaie dans un instant.', null, null); });
      })
      .catch(function (error) {
        settle(function () { jobFailed(job, error && error.message, error && error.data && error.data.report, error); });
      });
  }


  function jobDone(job, data) {
    state.game = data.game;
    state.report = data.report || null;
    if (Number.isFinite(data.creditsLeft)) state.credits = data.creditsLeft;
    if (job.kind === 'generate') forgetBrief();
    else $('improve-text').value = '';
    /* L'adresse pointe désormais sur le brouillon : un rechargement le reprend au lieu de relancer une création. */
    window.history.replaceState(null, '', '/studio.html?game=' + encodeURIComponent(data.game.id));
    openResult(job.kind === 'iterate' ? 'Nouvelle version prête' : 'Brouillon prêt');
    refreshCredits();
  }

  function jobFailed(job, message, report, error) {
    if (error && error.status === 401) {
      /* Session expirée : api.js l'a effacée, requireAuth renvoie vers la connexion et le brief attend dans sessionStorage. */
      if (!window.ArcadianAPI.requireAuth()) return;
    }
    const credits = isCreditError(error, message);
    const text = readable(message, 'La création a échoué. Réessaie dans un instant.');
    /* Le serveur précise souvent lui-même que rien n'a été débité : inutile de le redire. */
    const untouched = /d[ée]bit/i.test(text) ? '' : 'Aucun crédit n’a été débité. ';
    refreshCredits();
    if (job.kind === 'iterate') {
      openResult(null);
      $('improve-error').textContent = credits
        ? readable(message, 'Il faut ' + plural(COSTS.iterate, 'crédit', 'crédits') + ' pour une amélioration.')
        : text + ' ' + untouched + 'Ta version précédente est intacte.';
      show($('improve-error'), true);
      renderReport($('improve-report'), report || null);
      show($('improve-report-wrap'), !!report);
      $('improve-text').focus();
      return;
    }
    openFailure({
      title: credits ? 'Solde insuffisant' : 'Ce jeu n’a pas abouti',
      message: credits ? readable(message, 'Il faut ' + plural(COSTS.generate, 'crédit', 'crédits') + ' pour créer un jeu.') : text,
      note: credits ? '' : untouched + 'Tu peux relancer la même demande ou la modifier.',
      report: report || null,
      retry: credits ? null : function () { runJob(job); },
      edit: true,
      account: credits,
    });
  }

  let failureRetry = null;
  function openFailure(options) {
    $('failure-title').textContent = options.title;
    $('failure-message').textContent = options.message;
    $('failure-note').textContent = options.note || '';
    show($('failure-note'), !!options.note);
    failureRetry = options.retry || null;
    show($('failure-retry'), !!failureRetry);
    $('failure-edit').textContent = options.editLabel || 'Modifier ma demande';
    show($('failure-edit'), !!options.edit);
    show($('failure-account'), !!options.account);
    renderReport($('failure-report'), options.report || null);
    showView('failure');
    focusTitle($('failure-title'));
  }

  /* ---------- Résultat : aperçu, amélioration, publication ---------- */

  function mountPreview() {
    const game = state.game;
    const box = $('preview');
    box.textContent = '';
    /* Un cadre neuf à chaque fois : c'est le seul moyen sûr de recharger la dernière version du brouillon. */
    box.append(el('iframe', {
      src: '/play.html?draft=' + encodeURIComponent(game.id) + '&preview=1',
      title: 'Aperçu jouable de ' + (game.title || 'ton jeu'),
      allow: 'autoplay; fullscreen',
    }));
  }

  /* Mode et genre du jeu rendu : d'abord la fiche du serveur (GameCard, PROTOCOL.md §8.3), sinon celle du validateur
     (report.meta, §8.1). NOTE 2026-11 : un serveur qui ne connaît pas encore ces champs n'en renvoie aucun ; le mode
     retombe alors sur celui du noyau par défaut, « en même temps », et le genre n'est pas affiché. */
  function gameFacts(game, report) {
    const meta = report && report.meta && typeof report.meta === 'object' ? report.meta : {};
    const mode = byId(MODES, game.mode) ? game.mode : byId(MODES, meta.mode) ? meta.mode : DEFAULT_MODE;
    const seconds = Number.isFinite(game.turnSeconds) ? game.turnSeconds : meta.turnSeconds;
    const fromGame = genresFrom(game);
    /* Écran privé (PROTOCOL.md §9.2) : GameCard.phoneScreen, sinon report.meta.phoneScreen ; null tant qu'aucun ne le dit. */
    const secret = typeof game.phoneScreen === 'boolean' ? game.phoneScreen : typeof meta.phoneScreen === 'boolean' ? meta.phoneScreen : null;
    return {
      mode: mode, turnSeconds: turnBased(mode) && Number.isFinite(seconds) ? seconds : null,
      genres: fromGame.length ? fromGame : genresFrom(meta), secret: secret,
    };
  }
  /* Étiquettes connues d'une fiche (§10.4 : `genres`, sinon l'ancien `genre`), dans leur ordre. */
  function genresFrom(source) {
    const list = Array.isArray(source.genres) && source.genres.length ? source.genres : [source.genre];
    return list.filter(function (id) { return byId(GENRES, id); });
  }

  /* Puces du résultat, faites par web/js/game-card.js comme sur la carte et la fiche ; le jeu leur est passé complété
     de ce que seul le rapport savait (mode, étiquettes, écran secret). Le statut ouvre la ligne. */
  function resultChips(game, facts) {
    const published = game.status === 'published';
    const known = Object.assign({}, game, { mode: facts.mode, turnSeconds: facts.turnSeconds, genres: facts.genres, phoneScreen: facts.secret === true });
    if (facts.genres.length) known.genre = facts.genres[0];
    const cards = window.ArcadianCards;
    const status = el('li', { class: 'chip ' + (published ? 'chip--published' : 'chip--draft'), text: published ? 'Publié' : 'Brouillon' });
    const secret = cards.secretBadge(known, null);
    return [status].concat(cards.factChips(known), secret ? [el('li', { class: 'result__secret' }, [secret])] : [])
      .filter(Boolean);
  }

  /* Un écran secret demandé mais absent du jeu rendu (mode démonstration, serveur qui ne connaît pas encore le champ,
     IA qui ne l'a pas écrit) : on le dit, avec le moyen de l'obtenir, plutôt que de laisser croire qu'il existe. */
  function syncSecretNotice(facts) {
    const box = $('secret-missing');
    /* Sans fiche qui le dise, seul le mode démonstration permet d'affirmer qu'il n'y a pas d'écran secret. */
    const missing = state.askedSecret === true && (facts.secret === false || (facts.secret === null && state.demo));
    show(box, missing);
    if (!missing) return;
    /* En démonstration, « Améliorer » ne comprend que le rythme et la durée : inutile de lui suggérer d'en ajouter un. */
    box.textContent = state.demo
      ? 'Tu as demandé un écran secret, mais le mode démonstration n’en a pas dessiné pour ce jeu : il reste à manette seule.'
      : 'Tu as demandé un écran secret, mais cette version n’en a pas. Demande-le avec « Améliorer », par exemple : « Montre à chacun sa carte sur son téléphone ».';
  }

  /* Rappelée sans argument quand le rapport arrive après coup : il peut seul connaître le mode d'un jeu. */
  function renderResultHead(eyebrow) {
    const game = state.game;
    const facts = gameFacts(game, state.report);
    /* À côté de l'aperçu, le mode seul : le temps par coup figure dans les puces, et la pastille tient ainsi sur la
       ligne des boutons. */
    $('preview-mode').textContent = modeLabel(facts.mode, null);
    show($('preview-mode'), true);
    if (eyebrow) $('result-eyebrow').textContent = eyebrow;
    pixelTitle($('result-title'), game.title || 'Jeu sans titre');
    $('result-tagline').textContent = game.tagline || '';
    const box = $('result-tags');
    box.textContent = '';
    box.append.apply(box, resultChips(game, facts));
    syncSecretNotice(facts);
    renderMedia(game);
  }

  /* PROTOCOL.md §9.5 : l'aperçu montre des robots ; sur un ordinateur, on le rejoint avec un téléphone par le code
     « Manette » ; sur un téléphone (écran tactile étroit, §9.4), l'aperçu y ouvre directement un siège. */
  const PHONE_DEVICE = '(pointer: coarse) and (max-width: 720px)';
  function previewNote() {
    const onPhone = window.matchMedia(PHONE_DEVICE).matches;
    return 'Des robots jouent la manche en boucle. ' + (onPhone
      ? 'Sur ce téléphone, l’aperçu te donne une place : tes commandes s’affichent par-dessus le jeu.'
      : 'Pour prendre une place, scanne avec ton téléphone le code « Manette » affiché dans l’aperçu.');
  }

  /* ---------- Vraies images du jeu (PROTOCOL.md §8.4) ---------- */

  /* Les aperçus naissent à la publication : un brouillon n'en a pas encore, et la section reste cachée. Adresses lues et
     contrôlées par game-card.js, le composant du catalogue : le Studio montre exactement ce que le catalogue montrera. */
  const media = { player: null, playing: false };
  function renderMedia(game) {
    const cards = window.ArcadianCards;
    const found = cards && typeof cards.facts === 'function' ? cards.facts(game).media : null;
    stopClip();
    const list = $('media-shots');
    list.textContent = '';
    show($('result-media'), !!found);
    if (!found) return;
    found.shots.forEach(function (url, i) {
      list.append(el('li', { class: 'media__shot' }, [el('img', {
        src: url, alt: 'Image ' + (i + 1) + ' sur ' + found.shots.length + ' d’une manche', width: 320, height: 180, loading: 'lazy', decoding: 'async',
      })]));
    });
    const wrap = $('media-clip-wrap');
    const canPlay = !!found.clip && typeof cards.clipPlayer === 'function';
    show(wrap, canPlay);
    if (!canPlay) return;
    /* Première image en affiche, sous le canvas : le cadre n'est jamais noir, même séquence arrêtée. */
    const poster = wrap.querySelector('.media__poster') || wrap.insertBefore(el('img', { class: 'media__poster', alt: '' }), wrap.firstChild);
    if (found.shots[0]) poster.src = found.shots[0];
    show(poster, !!found.shots[0]);
    media.player = cards.clipPlayer($('media-clip'), found.clip);
    /* La séquence part d'elle-même, sauf si le visiteur a demandé moins d'animation : le bouton reste alors le seul moyen. */
    toggleClip(!reducedMotion.matches);
  }
  function toggleClip(on) {
    if (!media.player) return;
    media.playing = on;
    if (on) media.player.play();
    else media.player.stop();
    $('media-play').setAttribute('aria-pressed', String(on));
    $('media-play').textContent = on ? 'Mettre en pause' : 'Lire la séquence';
  }
  /* Aussi appelée en quittant le résultat : une séquence cachée tournerait pour rien. */
  function stopClip() {
    if (media.player) media.player.stop();
    media.player = null;
    media.playing = false;
  }

  function syncImprove() {
    const short = state.credits != null && state.credits < COSTS.iterate;
    $('improve-send').disabled = short;
    $('improve-cost').textContent = short
      ? 'Il faut ' + plural(COSTS.iterate, 'crédit', 'crédits') + ' pour une amélioration.'
      : plural(COSTS.iterate, 'crédit', 'crédits') + ' par amélioration réussie.';
  }

  function renderPublish() {
    const game = state.game;
    const published = game.status === 'published' && !!game.slug;
    show($('publish-draft'), !published);
    show($('publish-done'), published);
    if (!published) return;
    const site = String((window.ARCADIAN && window.ARCADIAN.SITE_URL) || window.location.origin).replace(/\/+$/, '');
    const page = window.ArcadianCards.gameUrl(game);
    $('publish-page').href = page;
    $('publish-play').href = '/play.html?g=' + encodeURIComponent(game.slug);
    $('share-url').value = site + page;
    show($('share-native'), typeof navigator.share === 'function');
  }

  function openResult(eyebrow) {
    renderResultHead(eyebrow);
    $('preview-open').href = '/play.html?draft=' + encodeURIComponent(state.game.id);
    show($('improve-error'), false);
    show($('improve-report-wrap'), false);
    show($('publish-error'), false);
    $('share-status').textContent = '';
    $('preview-note').textContent = previewNote();
    mountPreview();
    renderCredits();
    syncImprove();
    renderPublish();
    renderReport($('report'), state.report);
    showView('result');
    focusTitle($('result-title'));
  }

  function sendImprovement() {
    const instruction = $('improve-text').value.trim();
    if (instruction.length < 4) {
      $('improve-error').textContent = 'Dis en quelques mots ce qu’il faut changer.';
      show($('improve-error'), true);
      $('improve-text').focus();
      return;
    }
    runJob({ kind: 'iterate', path: '/studio/iterate', body: { gameId: state.game.id, instruction: instruction } });
  }

  function publish() {
    const api = window.ArcadianAPI;
    const button = $('publish-btn');
    button.disabled = true;
    button.textContent = 'Publication…';
    show($('publish-error'), false);
    api.wake()
      .then(function () { return api.post('/games/id/' + encodeURIComponent(state.game.id) + '/publish'); })
      .then(function (data) {
        state.game = Object.assign({}, state.game, data && data.game, { status: 'published' });
        renderResultHead('Jeu publié');
        renderPublish();
        $('publish-page').focus();
      })
      .catch(function (error) {
        if (error && error.status === 401 && !api.requireAuth()) return;
        const report = error && error.data && error.data.report;
        if (report) {
          state.report = report;
          renderReport($('report'), report);
        }
        $('publish-error').textContent = report
          ? 'Le jeu ne passe pas la validation. Corrige-le avec «\u00a0Améliorer\u00a0», puis publie à nouveau.'
          : readable(error && error.message, 'La publication a échoué. Réessaie dans un instant.');
        show($('publish-error'), true);
      })
      .then(function () {
        button.disabled = false;
        button.textContent = 'Publier le jeu';
      });
  }

  function copyShare() {
    const input = $('share-url');
    const report = function (ok) { $('share-status').textContent = ok ? 'Lien copié.' : 'Sélectionne le lien pour le copier.'; };
    input.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(input.value).then(function () { report(true); }, function () { report(document.execCommand('copy')); });
    } else {
      report(document.execCommand('copy'));
    }
  }

  function renderImproveIdeas(ideas) {
    const box = $('improve-examples');
    box.textContent = '';
    for (const text of ideas) box.append(el('button', { class: 'chip', type: 'button', text: text }));
  }

  function setupResult() {
    renderImproveIdeas(IMPROVE_IDEAS);
    $('improve-examples').addEventListener('click', function (event) {
      const chip = event.target.closest('.chip');
      if (!chip) return;
      const input = $('improve-text');
      const before = input.value.trim();
      input.value = (before ? before.replace(/[.\s]+$/, '') + '. ' : '') + chip.textContent;
      input.focus();
    });
    $('preview-restart').addEventListener('click', mountPreview);
    $('media-play').addEventListener('click', function () { toggleClip(!media.playing); });
    $('improve-send').addEventListener('click', sendImprovement);
    $('publish-btn').addEventListener('click', publish);
    $('share-copy').addEventListener('click', copyShare);
    $('share-native').addEventListener('click', function () {
      navigator.share({ title: state.game.title, text: state.game.tagline, url: $('share-url').value }).catch(function () { /* partage annulé */ });
    });
    $('failure-retry').addEventListener('click', function () { if (failureRetry) failureRetry(); });
    $('failure-edit').addEventListener('click', editRequest);
  }

  /* ---------- Reprise d'un brouillon et démarrage ---------- */

  /* Le rapport d'un brouillon n'a pas de route de lecture (PROTOCOL.md §5) : son code est revalidé à la reprise. */
  function loadReport(id) {
    const api = window.ArcadianAPI;
    const ticket = ++state.reportTicket;
    api.get('/games/id/' + encodeURIComponent(id) + '/code')
      .then(function (code) { return api.post('/studio/validate', { code: String(code) }); })
      .then(function (data) {
        if (ticket !== state.reportTicket || !data || !data.report) return;
        state.report = data.report;
        renderReport($('report'), state.report);
        renderResultHead();
      })
      .catch(function () { /* sans rapport, l'aperçu et les actions restent utilisables */ });
  }

  function resumeDraft(id) {
    return window.ArcadianAPI.get('/me/games').then(function (data) {
      const games = (data && data.games) || [];
      const game = games.find(function (candidate) { return String(candidate.id) === String(id); });
      if (!game) {
        openFailure({ title: 'Jeu introuvable', message: 'Ce jeu n’existe plus ou n’appartient pas à ce compte.', edit: true, editLabel: 'Créer un jeu' });
        return;
      }
      state.game = game;
      state.report = null;
      openResult(game.status === 'published' ? 'Jeu publié' : 'Brouillon repris');
      loadReport(game.id);
    });
  }


  function unavailable(message) {
    openFailure({ title: 'Studio indisponible', message: message, retry: function () { window.location.reload(); } });
  }

  function boot() {
    const api = window.ArcadianAPI;
    setupWizard();
    setupResult();
    /* Sans le vocabulaire commun (taxonomy.js) ni les étapes (tunnel.js), rien à proposer : mieux vaut le dire qu'un parcours vide. */
    if (!api || !TX || !STEPS.length) {
      unavailable('Le Studio n’a pas pu se charger. Recharge la page.');
      return;
    }
    const params = new URLSearchParams(window.location.search);
    /* NOTE 2026-11 : le parcours est public. Un visiteur, ou un robot d'indexation, voit les questions sans compte ;
       la connexion n'est demandée qu'au moment de créer (startGeneration) ou pour rouvrir un brouillon. Avant, toute
       visite sans session partait vers /login.html, page non indexée : le Studio n'existait pas pour un moteur. */
    const visitor = !api.session();
    if (visitor && params.get('game') && !api.requireAuth()) return;

    api.get('/health').then(function (health) {
      const demo = !!health && health.ai === 'demo';
      state.demo = demo;
      show($('demo-banner'), demo);
      /* La réponse peut arriver après l'ouverture du résultat : son avis sur l'écran secret en dépend. */
      if (state.game) renderResultHead();
      if (demo) renderImproveIdeas(DEMO_IMPROVE_IDEAS);
    }).catch(function () { /* sans réponse, pas de bandeau : la création signalera elle-même un serveur absent */ });

    if (visitor) {
      renderCredits();
      startWizard(params);
      return;
    }

    api.me().then(function (user) {
      if (!user) {
        /* Jeton expiré : requireAuth redirige ; s'il ne le fait pas, on propose la connexion à la main. */
        if (!api.requireAuth()) return;
        $('auth-link').href = '/login.html?next=' + encodeURIComponent(window.location.pathname + window.location.search);
        showView('auth');
        return;
      }
      state.credits = Number.isFinite(user.credits) ? user.credits : null;
      renderCredits();
      const gameId = params.get('game');
      if (gameId) return resumeDraft(gameId);
      startWizard(params);
    }).catch(function (error) {
      unavailable(readable(error && error.message, 'Le serveur ne répond pas. Réessaie dans un instant.'));
    });
  }

  boot();
})();
