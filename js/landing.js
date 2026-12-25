/* Arcadian — page d'accueil (web/index.html).
   Rôle : NOTE 2026-12 (2.13, lanes/DA-site/DA-FUSION.md §0 ter, maquette da-site/da-9.html) : mouvement et données de
     l'accueil. Entrées des blocs au premier passage, saut des Skins, manette qui s'allume ; carrousel des Skins du
     téléphone ; vraie séquence d'un grand jeu sur la télé ; vignettes du catalogue relues dans index.json, qui jouent
     leur séquence au survol ; fenêtres dont l'image fixe se mesure ici ; profondeur du héros là où le navigateur ne sait
     pas la piloter en CSS. NOTE 2026-12 (2.13.1, S46) : le champ d'idée vers le Studio est retiré avec le Studio
     (DEPRECATED 2026-12) ; l'encart « Sur mesure » n'est qu'un lien vers /sur-mesure.html, sans script.
   Contrat : lit web/assets/games/index.json ({ <slug>: { shots, clip, card, art } }, PROTOCOL.md §8.4 et §19) ; lecteur
     de séquences, libellé des joueurs et jeux mis en avant : window.ArcadianCards (game-card.js), jamais recopiés ici.
   Invariants : rien ne bouge avec prefers-reduced-motion (la séquence attend « Lire l'extrait ») ; aucune séquence n'est
     téléchargée avant d'être à l'écran ; un texte venu d'un fichier n'entre que par textContent ; la page reste lisible
     et complète sans script, sans index.json ou sans IntersectionObserver ; transform et opacity seulement.
   Testé par : aucune suite ; recette RC-8 de docs/RECETTES.md (largeurs de 320 à 1920 px), dans Edge. */
(function () {
  'use strict';

  /* Posée d'abord : les blocs à faire entrer ne se cachent que si ce script tourne (landing.css, .lp-js .lp-entre). */
  document.documentElement.classList.add('lp-js');

  const ASSETS = '/assets/games/';
  const reduced = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = window.ArcadianCards;
  const CAROUSEL_MS = 1600;
  const PROGRAM_MS = 9000;

  function byId(id) { return document.getElementById(id); }

  /* ---------- Ce qui ne joue qu'à l'écran : une seule surveillance pour toute la page ---------- */
  const followed = new Map();
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { const fn = followed.get(entry.target); if (fn) fn(entry.isIntersecting, entry.intersectionRatio); });
  }, { threshold: [0, 0.2, 0.6] }) : null;
  /* Sans IntersectionObserver (très vieux navigateur), tout est tenu pour visible : rien ne reste caché. */
  function follow(node, fn) {
    if (!node) return;
    if (!watcher) { fn(true, 1); return; }
    followed.set(node, fn);
    watcher.observe(node);
  }
  function forget(node) {
    if (!watcher) return;
    watcher.unobserve(node);
    followed.delete(node);
  }
  /* Une fois au-delà de la part visible demandée : la classe .vu, puis plus de surveillance. */
  function once(node, ratio, fn) {
    if (!node) return;
    if (reduced) { fn(); return; }
    follow(node, function (seen, r) { if (seen && r >= ratio) { forget(node); fn(); } });
  }

  function wireEntries() {
    document.querySelectorAll('.lp-entre').forEach(function (node) {
      once(node, 0.2, function () { node.classList.add('vu'); });
    });
    const band = byId('mascottes');
    once(band, 0.2, function () { band.querySelectorAll('.lp-mascotte').forEach(function (li) { li.classList.add('vu'); }); });
    const pad = byId('manette');
    once(pad, 0.6, function () { pad.classList.add('vu'); });
  }

  /* ---------- Pause commune de la télé et du carrousel (WCAG 2.2.2) ---------- */
  let paused = reduced;
  const listeners = [];
  function onPauseChange(fn) { listeners.push(fn); }
  function wireToggle() {
    const button = byId('demo-toggle');
    if (!button) return;
    function label() { button.textContent = paused ? (reduced ? 'Lire l’extrait' : 'Reprendre') : 'Mettre en pause'; }
    label();
    button.hidden = false;
    button.addEventListener('click', function () {
      paused = !paused;
      label();
      listeners.forEach(function (fn) { fn(); });
    });
  }

  /* ---------- Carrousel des Skins du téléphone ----------
     Les Skins et leurs noms viennent de la bande de la page (#mascottes), seule liste écrite : le
     téléphone en montre un toutes les 1,6 s, seulement à l'écran et hors pause. */
  function wireCarousel() {
    const box = byId('carrousel');
    const name = byId('carrousel-nom');
    const dots = byId('carrousel-points');
    const band = byId('mascottes');
    if (!box || !name || !dots || !band) return;
    const cast = Array.prototype.map.call(band.querySelectorAll('.lp-mascotte'), function (li) {
      const img = li.querySelector('img');
      return { src: img ? img.getAttribute('src') : '', name: li.textContent.trim() };
    }).filter(function (perso) { return perso.src && perso.name; });
    if (cast.length < 2) return;
    const first = box.querySelector('img');
    const images = cast.map(function (perso, i) {
      const img = i === 0 && first ? first : new Image(200, 200);
      if (img !== first) { img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.src = perso.src; box.appendChild(img); }
      return img;
    });
    const marks = cast.map(function () { const dot = document.createElement('i'); dots.appendChild(dot); return dot; });
    let current = 0;
    let timer = 0;
    let seen = false;
    function show(i) {
      images[current].classList.remove('vu');
      marks[current].classList.remove('vu');
      current = i % cast.length;
      images[current].classList.add('vu');
      marks[current].classList.add('vu');
      name.textContent = cast[current].name;
    }
    function settle() {
      const run = seen && !paused && !document.hidden;
      if (run && !timer) timer = setInterval(function () { show(current + 1); }, CAROUSEL_MS);
      if (!run && timer) { clearInterval(timer); timer = 0; }
    }
    show(0);
    follow(box, function (visible) { seen = visible; settle(); });
    onPauseChange(settle);
    document.addEventListener('visibilitychange', settle);
  }

  /* ---------- Index des jeux officiels (make-shots.js) ---------- */
  const indexReady = fetch(ASSETS + 'index.json', { cache: 'no-cache' })
    .then(function (response) { if (!response.ok) throw new Error('index.json : ' + response.status); return response.json(); })
    .catch(function (error) { console.warn(error.message); return null; });

  function clipOf(index, slug) {
    const clip = index && index[slug] && index[slug].clip;
    return clip ? Object.assign({}, clip, { url: ASSETS + encodeURIComponent(slug) + '/clip.png' }) : null;
  }
  function isFlat(index, slug) {
    const card = index && index[slug] && index[slug].card;
    return Boolean(card) && Boolean(cards) && cards.facts(card).render === 'flat';
  }

  /* ---------- La télé du héros : la vraie séquence d'un grand jeu ----------
     Grands jeux seulement, par la règle du catalogue (rendu plat, DA-FUSION.md §0 bis), jamais une liste écrite à la
     main. Un seul aujourd'hui : il reste seul, sans bascule ; le suivant s'ajoutera sans retoucher la page. */
  function wireDemo(index) {
    const screen = byId('demo-screen');
    const canvas = byId('demo-canvas');
    const still = byId('demo-still');
    const tag = byId('demo-game');
    if (!screen || !canvas || !index || !cards || !cards.clipPlayer) return;
    const program = Object.keys(index).filter(function (slug) { return isFlat(index, slug) && clipOf(index, slug); });
    if (!program.length) return;
    let player = null;
    let rank = 0;
    let seen = false;
    let swap = 0;
    function load(i) {
      const slug = program[i];
      const card = index[slug].card || {};
      if (player) player.stop();
      player = cards.clipPlayer(canvas, clipOf(index, slug));
      /* L'image fixe d'attente suit le jeu ; celle de la page (et son texte de remplacement détaillé) reste au premier. */
      const shot = ASSETS + encodeURIComponent(slug) + '/shot-1.png';
      if (still && Number(index[slug].shots) > 0 && still.getAttribute('src') !== shot) {
        still.src = shot;
        still.alt = card.title ? 'Une vraie partie de ' + card.title : '';
      }
      if (tag && card.title) tag.textContent = card.title + ', vraie partie';
      settle();
    }
    function settle() {
      if (!player) return;
      const run = seen && !paused && !document.hidden;
      if (run) player.play(); else player.stop();
      if (run && !swap && program.length > 1) swap = setInterval(function () { rank = (rank + 1) % program.length; load(rank); }, PROGRAM_MS);
      if (!run && swap) { clearInterval(swap); swap = 0; }
    }
    follow(screen, function (visible) { seen = visible; settle(); });
    onPauseChange(settle);
    document.addEventListener('visibilitychange', settle);
    load(0);
  }

  /* ---------- Vignettes du catalogue ----------
     Titre, joueurs et accroche relus dans index.json (le texte de la page ne sert que sans script) ; pastille
     « Nouveau » par ArcadianCards.isNew ; nombre de jeux du bouton ; séquence jouée au survol ou au focus. */
  function wireShelf(index) {
    if (!index) return;
    const all = byId('jeux-tous');
    const count = Object.keys(index).length;
    if (all && count > 1) all.textContent = 'Voir les ' + count + ' jeux';
    document.querySelectorAll('.lp-jeu[data-jeu]').forEach(function (link) {
      const slug = link.getAttribute('data-jeu');
      const card = index[slug] && index[slug].card;
      if (card) {
        const title = link.querySelector('.lp-jeu-nom b');
        const players = link.querySelector('.lp-jeu-nom small');
        const tagline = link.querySelector('.lp-jeu-accroche');
        if (title && card.title) title.textContent = card.title;
        if (players && cards && card.players) players.textContent = cards.playersLabel(cards.playersAll(card));
        if (tagline && card.tagline) tagline.textContent = card.tagline;
        const badge = link.querySelector('.lp-marque');
        if (badge && cards && cards.isNew) badge.hidden = !cards.isNew(Object.assign({ slug: slug }, card));
      }
      // NOTE 2026-12 (2.13.1, S1, AV-22) : plus de pixel art sur le site. Un petit jeu pixel ne montre ni sa capture ni
      //   son extrait : sa vignette est la scène de son premier genre (filter-art.js, dessin plat du site), ou le visuel
      //   neutre écrit dans la page si la scène manque. Son pixel ne se voit qu'une fois le jeu choisi.
      if (!isFlat(index, slug)) {
        const art = window.ArcadianFilterArt;
        const genre = card && Array.isArray(card.genres) && card.genres[0] || card && card.genre;
        const scene = art && genre ? art.scene('genre', genre) : null;
        const box = link.querySelector('.lp-vignette');
        if (scene && box) { scene.setAttribute('class', 'filter-art lp-scene'); box.replaceChildren(scene); }
        return;
      }
      const clip = clipOf(index, slug);
      if (!clip || reduced || !cards || !cards.clipPlayer) return;
      let canvas = null;
      let player = null;
      function play() {
        if (!player) {
          canvas = document.createElement('canvas');
          canvas.setAttribute('aria-hidden', 'true');
          link.querySelector('.lp-vignette').appendChild(canvas);
          player = cards.clipPlayer(canvas, clip);
        }
        player.play();
      }
      function stop() { if (player) player.stop(); }
      link.addEventListener('mouseenter', play);
      link.addEventListener('focus', play);
      link.addEventListener('mouseleave', stop);
      link.addEventListener('blur', stop);
    });
  }

  /* ---------- Fenêtres : l'image fixe prend la place exacte de la vue ----------
     Seulement avec une souris, sur un écran large et si l'on veut du mouvement ; sinon l'image reste posée dans son
     cadre (rien à faire). NOTE 2026-12 : pas de background-attachment: fixed, qu'iOS ignore (landing.css). */
  function wireWindows() {
    const windows = document.querySelectorAll('.lp-fen');
    if (!windows.length || !window.matchMedia) return;
    const allowed = window.matchMedia('(hover: hover) and (min-width: 761px) and (prefers-reduced-motion: no-preference)');
    function measure() {
      windows.forEach(function (frame) {
        if (!allowed.matches) { frame.removeAttribute('data-fixe'); return; }
        const view = frame.querySelector('.lp-fen-vue');
        if (!view) return;
        const box = view.getBoundingClientRect();
        frame.style.setProperty('--fen-x', box.left + 'px');
        frame.style.setProperty('--fen-w', box.width + 'px');
        frame.style.setProperty('--fen-h', box.height + 'px');
        frame.setAttribute('data-fixe', '');
      });
    }
    let pending = 0;
    function later() { if (!pending) pending = requestAnimationFrame(function () { pending = 0; measure(); }); }
    window.addEventListener('resize', later);
    // La police et la barre de défilement arrivent parfois après ce script : une mesure de plus au chargement complet.
    window.addEventListener('load', later);
    if (allowed.addEventListener) allowed.addEventListener('change', measure);
    measure();
  }

  /* ---------- Profondeur du héros, repli ----------
     Là où animation-timeline manque (Firefox, Safari anciens), chaque calque .lp-prof glisse de --prof-y sur les 100
     premiers vh, en transform seul. Les fenêtres n'en ont pas besoin : leur image fixe se découvre sans script. */
  function wireDepth() {
    if (reduced) return;
    if (window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()')) return;
    const layers = Array.prototype.map.call(document.querySelectorAll('.lp-prof'), function (node) {
      return { node: node, y: parseFloat(getComputedStyle(node).getPropertyValue('--prof-y')) || 0 };
    });
    if (!layers.length) return;
    let pending = 0;
    function paint() {
      pending = 0;
      const k = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
      layers.forEach(function (layer) { layer.node.style.transform = 'translate3d(0,' + (k * layer.y).toFixed(1) + 'px,0)'; });
    }
    window.addEventListener('scroll', function () { if (!pending) pending = requestAnimationFrame(paint); }, { passive: true });
    paint();
  }

  wireEntries();
  wireToggle();
  wireCarousel();
  wireWindows();
  wireDepth();
  indexReady.then(function (index) {
    wireDemo(index);
    wireShelf(index);
  });
})();
