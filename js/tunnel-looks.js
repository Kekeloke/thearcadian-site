/* Arcadian — choix du style et de la musique dans le tunnel du Studio (web/studio.html).
   Rôle : dix vignettes de style (le même petit jeu peint dans chaque univers) et la liste des thèmes musicaux avec
     un extrait à écouter ; web/js/studio.js monte l'un ou l'autre à l'étape `style` ou `musique` de tunnel.js.
   Contrat : globalThis.ArcadianTunnelLooks = { mountStyle(container, { value, onChange(id) }) -> { destroy() },
     mountMusic(container, { value, onChange(id), style? }) -> { destroy() } } (PROTOCOL.md §11.6). En plus : stop()
     coupe l'extrait en cours, playing() rend le thème qui joue ('' sinon). Styles : ArcadianKernel.STYLES (palette,
     players, effects, music = thème conseillé) ; thèmes : ArcadianKernel.MUSIC, joués par ArcadianKernel.WebAudio()
     (bloc Habillage de sdk/kernel/kernel.js) ; libellés, esprits et pictogrammes : ArcadianTaxonomy.
   Invariants : un seul extrait à la fois sur la page, coupé au bout de EXTRACT_MS, à destroy(), au retrait du bloc
     ou quand l'onglet passe en arrière-plan ; aucun son sans geste (bouton « Écouter ») ; tous les textes sont
     constants, posés par textContent (innerHTML réservé aux SVG de taxonomy.js) ; sans noyau, la liste vient de
     taxonomy.js et l'écoute disparaît.
   DEPRECATED 2026-11 : mountStyle. Depuis la décision du propriétaire du 2026-11-28, un jeu neuf est en rendu plat, avec
     sa propre direction artistique (PROTOCOL.md §17.1, règle F19) : tunnel.js n'a plus d'étape `style` et studio.js ne
     le monte plus. Gardé tant que les dix styles servent aux jeux d'avant, jusqu'à l'accord du propriétaire pour le
     retirer ; mountMusic reste en service (étape `musique`), sans style vu avant lui.
   Testé par : vérifié à la main le 2026-11-13 (page isolée, puis web/studio.html, 1440 et 390 px) ; aujourd'hui,
     recettes RC-10 (Studio) et RC-8 (largeur de /studio.html) de docs/RECETTES.md, dans Edge (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé). */
(function (root) {
  'use strict';

  const K = root.ArcadianKernel || null;
  const TX = root.ArcadianTaxonomy || null;
  // Assez pour entendre la boucle de mélodie (32 pas) des thèmes lents, assez court pour ne pas gêner.
  const EXTRACT_MS = 8000;
  const WATCH_MS = 400;
  const SHOT_W = 160;
  const SHOT_H = 90;

  /* « Pour quelle soirée » : colonne de docs/CREATION.md §3, que taxonomy.js ne porte pas encore (NOTE 2026-11 :
     le jour où il la porte sous `soiree`, c'est elle qui l'emporte, voir forWhom). */
  const SOIREE = {
    neon: 'Soirée entre amis, bar, borne d’arcade retrouvée', console: 'Nostalgie, aventure à niveaux',
    pastel: 'Anniversaire, goûter d’enfants, famille', craie: 'Quiz, jeux de mots, repas de famille',
    synthwave: 'Course de nuit, soirée tardive', glace: 'Jeux calmes, mémoire, glisse',
    jungle: 'Expédition, coopération, aventure', cosmos: 'Tir, boss, survie aux vagues',
    desert: 'Duel, chasse au trésor, western', papier: 'Conte, bricolage, public familial',
  };

  function kernelStyles() { return K && K.STYLES && typeof K.STYLES === 'object' ? K.STYLES : null; }
  function txEntry(list, id) { return (TX && Array.isArray(TX[list]) ? TX[list] : []).find(function (e) { return e.id === id; }) || null; }
  function styleIds() {
    const ks = kernelStyles();
    if (ks) return Object.keys(ks);
    return TX && Array.isArray(TX.styles) ? TX.styles.map(function (s) { return s.id; }) : [];
  }
  function musicIds() {
    if (K && Array.isArray(K.MUSIC)) return K.MUSIC.slice();
    return TX && Array.isArray(TX.musics) ? TX.musics.map(function (m) { return m.id; }) : [];
  }
  function styleLabel(id) {
    const ks = kernelStyles();
    return (TX && TX.label && TX.label('style', id)) || (ks && ks[id] && ks[id].label) || id;
  }
  function forWhom(id) { const e = txEntry('styles', id); return (e && e.soiree) || SOIREE[id] || (e && e.hint) || ''; }
  // Le thème du noyau fait foi (taxonomy.js le recopie) ; un jeu sans style est en néon (TX.DEFAULTS).
  function adviceFor(styleId) {
    const ks = kernelStyles();
    const id = styleId || (TX && TX.DEFAULTS && TX.DEFAULTS.style) || 'neon';
    const own = ks && ks[id] && ks[id].music;
    const e = txEntry('styles', id);
    return { style: id, music: own || (e && e.music) || '' };
  }
  function musicLabel(id) { return (TX && TX.label && TX.label('music', id)) || id; }
  function musicHint(id) { return (TX && TX.hint && TX.hint('music', id)) || ''; }
  function el(tag, cls, text) {
    const node = root.document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  /* ---------- Extraits : un seul lecteur pour toute la page ---------- */

  const player = { audio: null, id: '', timer: 0, watch: 0, anchor: null, onEnd: null };
  function canListen() { return !!(K && typeof K.WebAudio === 'function' && (root.AudioContext || root.webkitAudioContext)); }
  // Né au montage de la liste : ses écouteurs de geste réveillent le contexte audio dès le premier appui sur « Écouter ».
  function audio() {
    if (!player.audio && canListen()) { try { player.audio = K.WebAudio(); } catch (e) { player.audio = null; } }
    return player.audio;
  }
  function stop() {
    root.clearTimeout(player.timer); root.clearInterval(player.watch);
    if (player.audio && player.id && typeof player.audio.music === 'function') player.audio.music('aucune');
    const done = player.onEnd;
    player.id = ''; player.timer = 0; player.watch = 0; player.anchor = null; player.onEnd = null;
    if (done) done();
  }
  /* anchor : le bloc qui a lancé l'extrait. NOTE 2026-11 : studio.js monte toutes les étapes d'un coup et masque
     celles qu'on quitte (classe hidden) sans appeler destroy() : un bloc retiré ou masqué coupe donc l'extrait. */
  function gone(node) { return !node.isConnected || node.getClientRects().length === 0; }
  function listen(id, anchor, onEnd) {
    stop();
    const a = audio();
    if (!a || typeof a.music !== 'function') return false;
    if (typeof a.intensity === 'function') a.intensity(0.6);
    a.music(id);
    player.id = id; player.anchor = anchor; player.onEnd = onEnd;
    player.timer = root.setTimeout(stop, EXTRACT_MS);
    player.watch = root.setInterval(function () { if (player.anchor && gone(player.anchor)) stop(); }, WATCH_MS);
    return true;
  }
  if (root.document) root.document.addEventListener('visibilitychange', function () { if (root.document.hidden) stop(); });
  if (root.addEventListener) root.addEventListener('pagehide', stop);

  /* ---------- Vignettes de style ---------- */

  /* Dernier style vu par mountStyle : la liste des musiques met en avant son thème conseillé. Les deux étapes sont
     montées ensemble, la liste se met donc à jour à chaque choix de style (styleWatchers). */
  let lastStyle = '';
  const styleWatchers = new Set();
  function setLastStyle(id) { lastStyle = id; styleWatchers.forEach(function (fn) { fn(id); }); }
  const WALLS = [[4, 16, 152, 4], [4, 82, 152, 4], [4, 16, 4, 70], [152, 16, 4, 70],
    [40, 36, 16, 8], [104, 36, 16, 8], [72, 56, 16, 8], [36, 64, 8, 8], [116, 62, 8, 8]];
  const HEROES = [[20, 26], [128, 46], [58, 70]];

  // Repli quand /assets/styles/<id>.png manque : le même petit terrain (murs, trois joueurs, bandeau) aux couleurs du style.
  function paintShot(canvas, s) {
    const g = canvas.getContext && canvas.getContext('2d');
    if (!g) return;
    const pal = s.palette || {}, fx = s.effects || {}, hud = fx.hud || {}, pl = s.players || [];
    g.fillStyle = pal.bg || '#000'; g.fillRect(0, 0, SHOT_W, SHOT_H);
    if (fx.texture) {
      // Graine fixe : la vignette est la même à chaque passage.
      let seed = 7;
      g.globalAlpha = fx.texture.alpha; g.fillStyle = fx.texture.color;
      for (let i = 0; i < 120; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        g.fillRect(seed % SHOT_W, 13 + (seed >> 9) % (SHOT_H - 13), 1, 1);
      }
      g.globalAlpha = 1;
    }
    g.fillStyle = pal.gray || '#777';
    WALLS.forEach(function (r) { g.fillRect(r[0], r[1], r[2], r[3]); });
    g.fillStyle = pal.yellow || '#fd0'; g.fillRect(84, 40, 5, 5);
    pl.slice(0, 3).forEach(function (c, i) {
      const x = HEROES[i][0], y = HEROES[i][1];
      if (fx.glow) { g.shadowColor = c; g.shadowBlur = 6; }
      g.fillStyle = c; g.fillRect(x, y, 8, 8);
      g.shadowBlur = 0;
      g.fillStyle = pal.black || '#000'; g.fillRect(x + 5, y + 2, 2, 2);
    });
    g.fillStyle = hud.bg || pal.panel || '#000'; g.fillRect(0, 0, SHOT_W, 12);
    g.fillStyle = hud.line || pal.gray || '#777'; g.fillRect(0, 12, SHOT_W, 1);
    pl.slice(0, 3).forEach(function (c, i) {
      g.fillStyle = c; g.fillRect(6 + i * 52, 4, 4, 4);
      g.fillStyle = pal.white || '#fff'; g.fillRect(13 + i * 52, 5, 22, 2);
    });
  }

  function shotOf(id, s) {
    const box = el('span', 'tl-shot');
    const img = el('img');
    img.alt = ''; img.width = 320; img.height = 180; img.decoding = 'async';
    img.addEventListener('error', function () {
      if (!s) { img.remove(); return; }
      const c = el('canvas');
      c.width = SHOT_W; c.height = SHOT_H; c.setAttribute('aria-hidden', 'true');
      paintShot(c, s);
      img.replaceWith(c);
    }, { once: true });
    img.src = '/assets/styles/' + encodeURIComponent(id) + '.png';
    box.appendChild(img);
    return box;
  }

  function styleButton(id, s) {
    const b = el('button', 'tl-style');
    b.type = 'button'; b.dataset.id = id;
    b.appendChild(shotOf(id, s));
    const text = el('span', 'tl-style-text');
    text.appendChild(el('span', 'tl-style-name', styleLabel(id)));
    const who = forWhom(id);
    if (who) text.appendChild(el('span', 'tl-style-for', who));
    b.appendChild(text);
    // L'état choisi est dit par aria-pressed ; la pastille ne sert qu'à l'œil.
    const badge = el('span', 'tl-badge', 'Choisi');
    badge.setAttribute('aria-hidden', 'true');
    b.appendChild(badge);
    return b;
  }

  function mountStyle(container, opts) {
    const o = opts || {};
    let value = typeof o.value === 'string' ? o.value : '';
    if (value) setLastStyle(value);
    const ks = kernelStyles();
    const grid = el('div', 'tl-styles');
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Styles de design');
    const buttons = styleIds().map(function (id) { const b = styleButton(id, ks && ks[id]); grid.appendChild(b); return b; });
    function paint() {
      buttons.forEach(function (b) {
        const on = b.dataset.id === value;
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function onClick(ev) {
      const b = ev.target && ev.target.closest ? ev.target.closest('.tl-style') : null;
      if (!b || !grid.contains(b)) return;
      value = b.dataset.id;
      setLastStyle(value);
      paint();
      if (typeof o.onChange === 'function') o.onChange(value);
    }
    grid.addEventListener('click', onClick);
    paint();
    container.appendChild(grid);
    return { destroy: function () { grid.removeEventListener('click', onClick); grid.remove(); } };
  }

  /* ---------- Thèmes musicaux ---------- */

  function listenButton(id) {
    const l = el('button', 'tl-listen');
    l.type = 'button'; l.dataset.listen = id;
    const bars = el('span', 'tl-bars');
    bars.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) bars.appendChild(el('span'));
    l.appendChild(bars);
    l.appendChild(el('span', 'tl-listen-text', 'Écouter'));
    return l;
  }

  function musicRow(id, audible) {
    const li = el('li', 'tl-music');
    li.dataset.id = id;
    const pick = el('button', 'tl-pick');
    pick.type = 'button'; pick.dataset.id = id;
    const svg = TX && TX.icon ? TX.icon('music', id) : '';
    if (svg) { const ico = el('span', 'tl-ico'); ico.setAttribute('aria-hidden', 'true'); ico.innerHTML = svg; pick.appendChild(ico); }
    const text = el('span', 'tl-pick-text');
    text.appendChild(el('span', 'tl-pick-name', musicLabel(id)));
    const hint = musicHint(id);
    if (hint) text.appendChild(el('span', 'tl-pick-hint', hint));
    pick.appendChild(text);
    li.appendChild(pick);
    if (audible && id !== 'aucune') li.appendChild(listenButton(id));
    return li;
  }

  // Le thème conseillé passe en tête avec sa pastille, les autres gardent l'ordre du noyau (« aucune » en dernier).
  function paintAdvice(list, rows, advice) {
    rows.forEach(function (li) {
      const on = li.dataset.id === advice.music;
      const old = li.querySelector('.tl-advice');
      if (old) old.remove();
      li.classList.toggle('is-advised', on);
      if (on) li.querySelector('.tl-pick-text').appendChild(el('span', 'tl-advice', 'Conseillé avec ' + styleLabel(advice.style)));
    });
    rows.filter(function (li) { return li.dataset.id === advice.music; })
      .concat(rows.filter(function (li) { return li.dataset.id !== advice.music; }))
      .forEach(function (li) { list.appendChild(li); });
  }

  function mountMusic(container, opts) {
    const o = opts || {};
    let value = typeof o.value === 'string' ? o.value : '';
    const fixed = typeof o.style === 'string' && o.style ? o.style : '';
    const audible = canListen();
    if (audible) audio();
    const list = el('ul', 'tl-musics');
    list.setAttribute('aria-label', 'Thèmes musicaux');
    const rows = musicIds().map(function (id) { return musicRow(id, audible); });
    const onStyle = function () { if (!fixed) paintAdvice(list, rows, adviceFor(lastStyle)); };
    styleWatchers.add(onStyle);
    paintAdvice(list, rows, adviceFor(fixed || lastStyle));
    function paintPick() {
      rows.forEach(function (li) {
        const on = li.dataset.id === value;
        li.classList.toggle('is-on', on);
        li.querySelector('.tl-pick').setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    function paintPlay() {
      rows.forEach(function (li) {
        const l = li.querySelector('.tl-listen');
        if (!l) return;
        const on = player.anchor === list && player.id === li.dataset.id;
        li.classList.toggle('is-playing', on);
        l.setAttribute('aria-pressed', on ? 'true' : 'false');
        l.setAttribute('aria-label', (on ? 'Arrêter ' : 'Écouter ') + musicLabel(li.dataset.id));
        l.querySelector('.tl-listen-text').textContent = on ? 'Arrêter' : 'Écouter';
      });
    }
    function onClick(ev) {
      const t = ev.target && ev.target.closest ? ev.target : null;
      const l = t && t.closest('.tl-listen');
      if (l && list.contains(l)) {
        if (player.id === l.dataset.listen && player.anchor === list) stop();
        else if (listen(l.dataset.listen, list, paintPlay)) paintPlay();
        return;
      }
      const p = t && t.closest('.tl-pick');
      if (!p || !list.contains(p)) return;
      value = p.dataset.id;
      paintPick();
      if (typeof o.onChange === 'function') o.onChange(value);
    }
    list.addEventListener('click', onClick);
    paintPick(); paintPlay();
    container.appendChild(list);
    return { destroy: function () {
      if (player.anchor === list) stop();
      styleWatchers.delete(onStyle);
      list.removeEventListener('click', onClick);
      list.remove();
    } };
  }

  root.ArcadianTunnelLooks = Object.freeze({
    mountStyle: mountStyle, mountMusic: mountMusic, stop: stop,
    playing: function () { return player.id; },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
