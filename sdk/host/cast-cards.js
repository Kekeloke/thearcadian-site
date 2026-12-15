/* Arcadian — étape Persos de l'écran hôte : une carte par joueur, comme la sélection d'un jeu de course (PROTOCOL §28.11,
   avenant « carrousel » du 2026-12-15, AVENANT-CARROUSEL.md §3, §4 et §7.5). Composant autonome, sans dépendance :
   shell.js lui passe à chaque changement les entrées du salon, les survols (pick look), les paires et le thème, et reçoit
   les gestes des sièges de cet écran (survol, choix, pseudo). Il ne réserve jamais rien lui-même : castTake reste le seul
   arbitre, pour le siège local et le siège clavier comme pour un téléphone.

   NOTE 2026-12 (accélération, essai de fusion) : ni la grille du chantier perso ni le chantier clavier ne laissaient
   choisir le joueur au clavier de cet écran (renderCast ne rendait cliquable que le siège local, aimTargets rend [] à
   cette étape). Ici, tout siège marqué `here` choisit dans sa propre carte, à la souris ou au toucher, et un seul,
   marqué `keys`, reçoit aussi les touches du document. */
;(function () {
  'use strict'

  const COLORS = 8
  const SLIDE_MS = 180
  // Même attente qu'au téléphone (castBusy) : une réservation à la fois, 1,5 s au plus ; un refus se lit 3 s.
  const BUSY_MS = 1500
  const NOTE_MS = 3000
  const NAME_MAX = 12
  const NEUTRAL = '#8a8a99'

  function put(parent, tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    if (parent) parent.appendChild(node)
    return node
  }

  function button(parent, cls, text, label) {
    const b = put(parent, 'button', cls, text)
    b.type = 'button'
    if (label) b.setAttribute('aria-label', label)
    return b
  }

  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
  const wrap = (i, n) => ((i % n) + n) % n
  // Map (S.cast, S.castLook) ou objet simple (data.pre.cast.pick), au choix de l'hôte.
  const read = (box, key) => (!box ? undefined : typeof box.get === 'function' ? box.get(key)
    : Object.prototype.hasOwnProperty.call(box, key) ? box[key] : undefined)
  const isField = (t) => Boolean(t && t.closest && t.closest('input, textarea, select, [contenteditable]'))
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  // Même normalisation que readName du relais et keysName de l'hôte, sans la liste des mots refusés : le pseudo d'un
  // siège de cet écran est tapé devant tout le monde (avenant §7.5, point ouvert 7).
  function normName(raw) {
    let t = String(raw == null ? '' : raw)
    if (t.normalize) t = t.normalize('NFKC')
    return t.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase()
  }

  // Jeton de repli (jeu de créateur sans images, image introuvable) ; l'hôte passe le sien (token de shell.js).
  function defaultToken(hex, label) {
    const NS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('viewBox', '0 0 40 40')
    svg.setAttribute('aria-hidden', 'true')
    const disc = document.createElementNS(NS, 'circle')
    disc.setAttribute('cx', '20')
    disc.setAttribute('cy', '20')
    disc.setAttribute('r', '17')
    disc.setAttribute('fill', hex)
    const t = document.createElementNS(NS, 'text')
    t.setAttribute('x', '20')
    t.setAttribute('y', '21')
    t.setAttribute('text-anchor', 'middle')
    t.setAttribute('dominant-baseline', 'central')
    t.setAttribute('font-size', '19')
    t.setAttribute('font-weight', '700')
    t.setAttribute('fill', '#ffffff')
    t.textContent = label ? Array.from(String(label))[0].toUpperCase() : '?'
    svg.append(disc, t)
    return svg
  }

  /*
   * Lecture des paires et des survols, commune aux cartes et aux sièges de cet écran. players : entrées dans l'ordre des
   * places ; cast : { colors, names, shapes, pick, auto } où pick et auto sont indexés par la clé d'entrée (entry.key),
   * pas par l'identifiant de data.pre.cast.
   */
  function world(players, castLook, cast) {
    const n = cast && Array.isArray(cast.shapes) ? Math.min(Math.max(cast.shapes.length, 0), 8) : 0
    const pairOf = (key) => { const v = read(cast && cast.pick, key); return n && isInt(v, 0, 63) && (v & 7) < n ? v : -1 }
    const lookOf = (key) => { const v = read(castLook, key); return n && isInt(v, 0, 127) && (v & 7) < n ? v : -1 }
    const owners = new Map()
    for (const p of players) { const v = pairOf(p.key); if (v >= 0 && !owners.has(v)) owners.set(v, p) }
    const auto = new Set(cast && Array.isArray(cast.auto) ? cast.auto : [])
    const colors = cast && Array.isArray(cast.colors) && cast.colors.length === COLORS ? cast.colors : []
    const names = cast && Array.isArray(cast.names) && cast.names.length === COLORS ? cast.names : []
    const shapes = n ? cast.shapes.slice(0, n).map(String) : []
    return {
      n, pairOf, lookOf, owners, auto, colors, names, shapes,
      // Qui tient v, s'il n'est pas key : la paire est alors prise pour key.
      holder: (v, key) => { const p = owners.get(v); return p && p.key !== key ? p : null },
      label: (v, sep) => (v < 0 ? '' : shapes[v & 7] + (sep || ' · ') + (names[v >> 3] || '')),
      // Porté par d'autres sur un autre perso : permis (§28.5), dit sans bloquer.
      wearers: (c, key) => players.filter((p) => p.key !== key && pairOf(p.key) >= 0 && pairOf(p.key) >> 3 === c),
    }
  }

  /*
   * Sièges de cet écran : la machine du téléphone (avenant §1.3 à §1.5). stage vaut shape, color, done ou name ; s et c,
   * le perso montré ; shown, couleur de présentation gardée par perso ; wait, paire demandée à l'hôte et pas encore
   * vue dans cast.pick ; pair, dernière paire vue ; look, dernier survol rendu à l'hôte ; back, état d'avant le pseudo.
   */
  const RANKS = [0, 1, 2, 3, 4, 5, 6, 7]

  // Couleur de présentation (avenant §1.3) : celle de sa paire sur son perso ; sinon celle déjà montrée tant qu'elle
  // reste libre, pour que rien ne saute sous les yeux ; sinon la moins portée par les autres, à égalité le plus petit rang.
  function presentColor(W, st, key, s) {
    const mine = W.pairOf(key)
    if (mine >= 0 && (mine & 7) === s) return { c: mine >> 3, full: false }
    const kept = st.shown.get(s)
    if (kept !== undefined && !W.holder(kept * 8 + s, key)) return { c: kept, full: false }
    const uses = (c) => W.wearers(c, key).length
    for (const c of RANKS.slice().sort((a, b) => uses(a) - uses(b) || a - b)) {
      if (!W.holder(c * 8 + s, key)) { st.shown.set(s, c); return { c, full: false } }
    }
    return { c: kept !== undefined ? kept : 0, full: true }
  }

  const shapeFull = (W, key, s) => RANKS.every((c) => W.holder(c * 8 + s, key))

  // Départ (avenant §1.3) : son perso s'il a une paire ; sinon celle de sa place, pleines sautées, pour que deux
  // cartes voisines ne commencent pas sur le même perso.
  function newSeat(W, p) {
    const st = { stage: 'shape', s: 0, c: 0, shown: new Map(), wait: -1, waitUntil: 0, note: '', noteUntil: 0,
      look: null, back: 'shape', pair: -1 }
    const mine = W.pairOf(p.key)
    if (mine >= 0) { Object.assign(st, { stage: 'done', s: mine & 7, c: mine >> 3, pair: mine }); return st }
    let s = wrap((p.seat || 1) - 1, W.n)
    for (let i = 0; i < W.n && shapeFull(W, p.key, s); i++) s = wrap(s + 1, W.n)
    st.s = s
    st.c = presentColor(W, st, p.key, s).c
    return st
  }

  // Même codage que pick look (avenant §2.1) : 0 à 63 au carrousel des persos, 64 de plus à celui des couleurs.
  function seatLook(st) {
    const stage = st.stage === 'name' ? st.back : st.stage
    return stage === 'shape' ? st.c * 8 + st.s : stage === 'color' ? 64 + st.c * 8 + st.s : -1
  }

  function note(st, text, now) { st.note = text; st.noteUntil = now + NOTE_MS }

  // Ce que l'hôte a décidé depuis le dernier rendu : paire accordée, refusée, donnée au lancement ou perdue.
  function settle(W, st, p, now) {
    const mine = W.pairOf(p.key)
    const live = st.stage === 'name' ? 'back' : 'stage'
    if (st.wait >= 0) {
      const v = st.wait
      if (mine === v) { st.wait = -1; st[live] = 'done' }
      else if (W.holder(v, p.key)) { st.wait = -1; note(st, 'Pris juste avant toi par ' + (W.holder(v, p.key).name || 'un joueur'), now) }
      else if (now >= st.waitUntil) { st.wait = -1; note(st, 'Pas de réponse, réessaie.', now) }
    } else if (mine !== st.pair) {
      if (mine >= 0 && st.pair < 0) st[live] = 'done'
      else if (mine < 0 && st[live] === 'done') st[live] = 'shape'
    }
    st.pair = mine
    if (st[live] === 'done' && mine >= 0) { st.s = mine & 7; st.c = mine >> 3 }
  }

  // Gestes d'un siège de cet écran ; rendent vrai s'ils ont fait quelque chose. take : (v) → castTake de l'hôte.
  function seatStep(W, st, key, d) {
    if (st.stage === 'shape') { st.s = wrap(st.s + d, W.n); st.c = presentColor(W, st, key, st.s).c; return true }
    if (st.stage === 'color') { st.c = wrap(st.c + d, COLORS); st.shown.set(st.s, st.c); return true }
    return false
  }

  function seatOk(W, st, key, now, take) {
    const mine = W.pairOf(key)
    if (st.stage === 'shape') {
      if (shapeFull(W, key, st.s)) return false
      st.c = presentColor(W, st, key, st.s).c
      st.stage = 'color'
      return true
    }
    if (st.stage === 'color') {
      const v = st.c * 8 + st.s
      if (st.wait >= 0 || W.holder(v, key)) return false
      if (mine === v) { st.stage = 'done'; return true }
      st.wait = v
      st.waitUntil = now + BUSY_MS
      take(v)
      return true
    }
    if (st.stage === 'done' && mine >= 0) { Object.assign(st, { stage: 'shape', s: mine & 7, c: mine >> 3 }); return true }
    return false
  }

  // Échap ou Retour arrière : couleurs → persos ; persos avec une paire → « Garder le mien ».
  function seatBack(W, st, key) {
    const mine = W.pairOf(key)
    if (st.stage === 'color') { st.stage = 'shape'; return true }
    if (st.stage === 'shape' && mine >= 0) { Object.assign(st, { stage: 'done', s: mine & 7, c: mine >> 3 }); return true }
    return false
  }

  /*
   * Ce qu'une carte montre (avenant §3.2), par ordre de priorité : le survol de l'entrée (ou l'état de son siège sur cet
   * écran), sinon sa paire, sinon le jeton neutre. state : shape, color, change, done, bot, absent ou wait. Pur : sert
   * aussi aux suites et, plus tard, à la vue de l'écran distant (§2.4).
   */
  function describe(W, p, st, muted, now) {
    const mine = W.pairOf(p.key)
    const look = st ? seatLook(st) : W.lookOf(p.key)
    const d = { key: p.key, state: 'wait', phase: '', v: -1, hex: muted, frame: 'none', title: '', stateText: '',
      sub: '', taken: null, full: false, here: Boolean(st), stage: st ? st.stage : '' }
    if (look >= 0) {
      const v = look & 63
      d.phase = look >= 64 ? 'color' : 'shape'
      d.v = v
      d.hex = W.colors[v >> 3] || muted
      d.taken = W.holder(v, p.key)
      d.state = mine >= 0 ? 'change' : d.phase
      d.title = d.phase === 'shape' ? W.shapes[v & 7] : W.label(v)
      d.stateText = mine >= 0 ? 'change de perso' : d.phase === 'shape' ? 'choisit son perso' : 'choisit sa couleur'
      if (d.phase === 'color') d.frame = 'thin'
      d.sub = d.taken ? 'déjà pris par ' + (d.taken.name || 'un joueur') : mine >= 0 ? 'garde ' + W.label(mine) : ''
    } else if (mine >= 0) {
      Object.assign(d, { state: 'done', v: mine, hex: W.colors[mine >> 3] || muted, frame: 'thick', title: W.label(mine),
        stateText: 'Choisi', sub: W.auto.has(p.key) && p.kind !== 'bot' ? 'donné par le jeu' : '' })
    } else if (p.kind === 'bot') {
      Object.assign(d, { state: 'bot', stateText: 'Robot : son perso au lancement' })
    } else if (p.on === false) {
      Object.assign(d, { state: 'absent', stateText: 'Pas encore là' })
    } else {
      d.stateText = 'choisit son perso'
    }
    if (st) {
      const s = st.s
      const stage = st.stage === 'name' ? st.back : st.stage
      if (stage === 'shape') d.full = shapeFull(W, p.key, s)
      const others = stage === 'color' ? W.wearers(st.c, p.key) : []
      d.sub = st.note && now < st.noteUntil ? st.note
        : st.wait >= 0 ? 'Un instant…'
          : stage === 'shape' ? (d.full ? 'Plus de couleur libre pour ' + W.shapes[s] : mine >= 0 ? 'garde ' + W.label(mine) : 'Perso ' + (s + 1) + ' sur ' + W.n)
            : stage === 'color' ? (d.taken ? 'Pris par ' + (d.taken.name || 'un joueur')
              : others.length ? W.names[st.c] + ' : aussi porté par ' + (others.length === 1 ? others[0].name || 'un joueur' : others.length + ' joueurs')
                : 'Couleur ' + (st.c + 1) + ' sur ' + COLORS)
              : ''
    }
    const seat = p.seat ? 'Joueur ' + p.seat + ', ' : ''
    d.label = seat + (p.name || 'un joueur') + ' : ' + d.stateText + (look >= 0 ? ', regarde ' + W.label(d.v, ' ') : d.title ? ', ' + W.label(d.v, ' ') : '')
    return d
  }

  // Disposition de la toile (avenant §3.3) : jusqu'à 4 cartes sur une rangée, de 5 à 8 sur deux, 4 en haut et le reste
  // centré en bas. Grille de 8 demi-colonnes : une carte en prend deux, la première du bas commence à 5 − k.
  function layout(count) {
    const rows = count > 4 ? 2 : 1
    const half = 2 * Math.min(Math.max(count, 1), 4)
    const lowFirst = rows === 2 ? 4 : -1
    const lowStart = rows === 2 ? 5 - (count - 4) : 0
    return { rows, half, lowFirst, lowStart }
  }

  /*
   * mount(el, opts) : pose le composant dans el (ui.castBox de shell.js), qui doit avoir une hauteur définie (case du
   * milieu de la toile). opts : src(v) → adresse de l'image de la paire v ou null ; token(hex, label, bot) → nœud de
   * repli ; onLook(key, v), onTake(key, v), onRename(key, name) pour les sièges de cet écran ; active() → vrai quand
   * l'étape Persos est à l'écran ; keyboard: 'document' pour écouter le document soi-même (sinon l'hôte appelle
   * handleKey depuis son propre écouteur) ; raf(fn) pour regrouper les rendus (requestAnimationFrame par défaut).
   */
  function mount(el, opts) {
    if (!el || typeof el.appendChild !== 'function') throw new TypeError('CastCards.mount attend un élément du DOM')
    const o = opts || {}
    const src = typeof o.src === 'function' ? o.src : () => null
    const token = typeof o.token === 'function' ? o.token : defaultToken
    const later = typeof o.raf === 'function' ? o.raf
      : (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16))
    const active = typeof o.active === 'function' ? o.active : () => el.isConnected && !el.closest('.hidden')
    el.classList.add('host-cast--cards')
    const deck = put(el, 'div', 'host-cast__deck')
    const legend = put(deck, 'div', 'host-cast__legend')
    const grid = put(deck, 'div', 'host-cast__cards')
    const bench = put(deck, 'div', 'host-cast__bench')
    const live = put(deck, 'p', 'host-cast__live')
    live.setAttribute('aria-live', 'polite')
    // players, look, cast, theme : derniers arguments d'update ; seats : machine de chaque siège de cet écran ; cards :
    // nœuds par clé d'entrée, créés une fois puis mis à jour (focus et animations gardés) ; pairs : paires du dernier
    // rendu, pour n'annoncer que les validations ; sigs : ce qui ne se refait que s'il change.
    const C = { players: [], look: null, cast: null, theme: null, seats: new Map(), cards: new Map(), pairs: null,
      queued: false, wake: 0, sigs: { legend: '', bench: '', preload: '' }, W: null, muted: NEUTRAL, dead: false }

    function schedule() {
      if (C.queued || C.dead) return
      C.queued = true
      later(() => { if (C.queued) render() })
    }

    function update(players, castLook, cast, theme) {
      C.players = Array.isArray(players) ? players.filter((p) => p && p.key != null) : []
      C.look = castLook || null
      C.cast = cast || null
      C.theme = theme || null
      schedule()
    }

    function emit(key, st) {
      const v = seatLook(st)
      if (v === st.look) return
      st.look = v
      if (typeof o.onLook === 'function') o.onLook(key, v)
    }

    function render() {
      C.queued = false
      if (C.dead) return
      const ps = C.players
      const W = world(ps, C.look, C.cast)
      const th = C.theme && C.theme.colors
      C.W = W
      C.muted = (th && th.muted) || NEUTRAL
      const now = Date.now()
      for (const k of [...C.seats.keys()]) if (!ps.some((p) => p.here && p.key === k)) C.seats.delete(k)
      for (const p of ps) {
        if (!p.here || !W.n) continue
        let st = C.seats.get(p.key)
        if (!st) C.seats.set(p.key, (st = newSeat(W, p)))
        else settle(W, st, p, now)
        emit(p.key, st)
      }
      preload(W)
      renderLegend(ps)
      const playing = ps.filter((p) => !p.bench).slice(0, 8)
      const lay = layout(playing.length)
      deck.dataset.count = String(playing.length)
      deck.dataset.rows = String(lay.rows)
      grid.style.setProperty('--half', String(lay.half))
      const keep = new Set(playing.map((p) => p.key))
      for (const [k, card] of C.cards) if (!keep.has(k)) { card.root.remove(); C.cards.delete(k) }
      playing.forEach((p, i) => {
        const card = cardFor(p)
        if (grid.children[i] !== card.root) grid.insertBefore(card.root, grid.children[i] || null)
        card.root.style.gridColumn = i === lay.lowFirst ? lay.lowStart + ' / span 2' : ''
        paint(card, describe(W, p, C.seats.get(p.key) || null, C.muted, now), p, W)
      })
      renderBench(ps.filter((p) => p.bench), W)
      announce(ps, W)
      wakeLater(now)
    }

    // Un refus ou une attente se lit 3 s, puis la ligne revient d'elle-même.
    function wakeLater(now) {
      let at = Infinity
      for (const st of C.seats.values()) {
        if (st.wait >= 0) at = Math.min(at, st.waitUntil)
        if (st.note && st.noteUntil > now) at = Math.min(at, st.noteUntil)
      }
      clearTimeout(C.wake)
      if (at < Infinity) C.wake = setTimeout(schedule, Math.max(16, at - now + 5))
    }

    function cardFor(p) {
      const had = C.cards.get(p.key)
      if (had && had.here === Boolean(p.here)) return had
      if (had) had.root.remove()
      const card = build(p)
      C.cards.set(p.key, card)
      return card
    }

    // Une carte : tête (place, pseudo, robot ou siège), perso en grand, nom, étape, ligne d'état ; pour un siège de cet
    // écran, les chevrons du carrousel aux bords du perso et la rangée d'action, comme au téléphone (avenant §3.4).
    function build(p) {
      const here = Boolean(p.here)
      const k = { key: p.key, here, failed: new Set(), tokSig: '', v: -1, phase: '', state: '', painted: false }
      k.root = put(null, 'article', 'host-cast__card')
      k.root.setAttribute('role', 'group')
      k.root.dataset.key = String(p.key)
      if (here) k.root.dataset.here = ''
      const head = put(k.root, 'div', 'host-cast__head')
      k.badge = put(head, 'span', 'host-seatnum host-cast__seat')
      if (here && typeof o.onRename === 'function') {
        k.chip = button(head, 'host-cast__chip')
        k.pname = put(k.chip, 'span', 'host-cast__pname')
        put(k.chip, 'span', 'host-cast__pen', '✎').setAttribute('aria-hidden', 'true')
        k.chip.addEventListener('click', () => openName(p.key))
      } else k.pname = put(head, 'span', 'host-cast__pname')
      k.tag = put(head, 'span', 'host-cast__tag')
      k.face = put(k.root, 'div', 'host-cast__face')
      k.bob = put(k.face, 'div', 'host-cast__bob')
      k.img = put(k.bob, 'img', 'host-cast__img')
      Object.assign(k.img, { alt: '', width: 200, height: 200, decoding: 'async', hidden: true })
      k.img.setAttribute('referrerpolicy', 'no-referrer')
      k.img.addEventListener('error', () => { k.failed.add(k.img.getAttribute('src')); k.tokSig = ''; schedule() })
      k.tok = put(k.bob, 'span', 'host-cast__tok')
      put(k.face, 'span', 'host-cast__veil').setAttribute('aria-hidden', 'true')
      if (here) {
        k.prev = button(k.face, 'host-cast__prev', '‹')
        k.next = button(k.face, 'host-cast__next', '›')
        k.prev.addEventListener('click', () => act(p.key, 'step', -1))
        k.next.addEventListener('click', () => act(p.key, 'step', 1))
      } else {
        for (const side of ['l', 'r']) put(k.face, 'span', 'host-cast__chev host-cast__chev--' + side, side === 'l' ? '‹' : '›').setAttribute('aria-hidden', 'true')
      }
      const info = put(k.root, 'div', 'host-cast__info')
      k.title = put(info, 'p', 'host-cast__name')
      k.dots = put(info, 'span', 'host-cast__dots')
      k.dots.setAttribute('aria-hidden', 'true')
      for (let i = 0; i < COLORS; i++) put(k.dots, 'i')
      k.stateEl = put(info, 'p', 'host-cast__state')
      put(k.stateEl, 'span', 'host-cast__check', '✓').setAttribute('aria-hidden', 'true')
      k.stateText = put(k.stateEl, 'span', 'host-cast__step')
      k.sub = put(info, 'p', 'host-cast__sub')
      if (here) {
        k.acts = put(k.root, 'div', 'host-cast__acts')
        k.back = button(k.acts, 'host-cast__btn host-cast__btn--back')
        k.ok = button(k.acts, 'host-cast__btn host-cast__btn--ok', 'Valider')
        k.change = button(k.acts, 'host-cast__btn host-cast__btn--ok', 'Changer')
        k.back.addEventListener('click', () => act(p.key, 'back'))
        k.ok.addEventListener('click', () => act(p.key, 'ok'))
        k.change.addEventListener('click', () => act(p.key, 'ok'))
      }
      return k
    }

    const setText = (node, text) => { if (node.textContent !== text) node.textContent = text }
    const show = (node, on) => { if (node) node.hidden = !on }

    function paintFace(k, d, W) {
      const url = d.v >= 0 ? src(d.v) : null
      if (url && !k.failed.has(url)) {
        if (k.img.getAttribute('src') !== url) k.img.setAttribute('src', url)
        k.img.hidden = false
        k.tok.hidden = true
        return
      }
      k.img.hidden = true
      k.tok.hidden = false
      const label = d.v >= 0 ? W.shapes[d.v & 7] : '?'
      const sig = d.hex + '|' + label
      if (sig === k.tokSig) return
      k.tokSig = sig
      k.tok.replaceChildren(token(d.hex, label, false))
    }

    // Glissement de 180 ms dans le sens du défilement (s → s + 1 vers la gauche), petit saut en devenant « Choisi » ;
    // transform et opacity seuls, rien sous prefers-reduced-motion.
    function motion(k, d, W) {
      const was = k.v
      const phase = k.phase
      k.v = d.v
      k.phase = d.phase
      const jump = k.painted && k.state !== 'done' && d.state === 'done'
      k.state = d.state
      if (!k.painted || reduced() || typeof k.bob.animate !== 'function') return
      if (jump) { k.bob.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-18px)' }, { transform: 'translateY(0)' }], { duration: 320, easing: 'ease-out' }); return }
      if (was < 0 || d.v < 0 || was === d.v || phase !== d.phase || !d.phase) return
      const n = d.phase === 'shape' ? W.n : COLORS
      const delta = d.phase === 'shape' ? wrap((d.v & 7) - (was & 7), n) : wrap((d.v >> 3) - (was >> 3), n)
      const dir = delta === 1 ? 1 : delta === n - 1 ? -1 : 0
      k.bob.animate([{ transform: 'translateX(' + dir * 48 + 'px)', opacity: 0.25 }, { transform: 'translateX(0)', opacity: 1 }],
        { duration: SLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    }

    const TAGS = { bot: 'Robot', local: 'Sur cet écran', keys: 'Au clavier' }

    function paint(k, d, p, W) {
      const r = k.root
      r.dataset.state = d.state
      r.dataset.phase = d.phase
      r.dataset.frame = d.frame
      if (k.here) r.dataset.stage = d.stage
      r.style.setProperty('--cast', d.frame === 'none' ? C.muted : d.hex)
      r.setAttribute('aria-label', d.label)
      setText(k.badge, p.seat ? String(p.seat) : '')
      show(k.badge, Boolean(p.seat))
      const name = String(p.name || '')
      setText(k.pname, name)
      k.pname.title = name
      if (k.chip) k.chip.setAttribute('aria-label', 'Changer de pseudo, actuellement ' + name)
      const tag = (TAGS[p.kind] || '') + (p.kind === 'bot' && p.level ? ' · niveau ' + p.level : '')
      setText(k.tag, tag === name ? '' : tag)
      show(k.tag, Boolean(tag) && tag !== name)
      k.face.toggleAttribute('data-taken', Boolean(d.taken))
      k.face.toggleAttribute('data-full', d.full)
      paintFace(k, d, W)
      motion(k, d, W)
      k.painted = true
      setText(k.title, d.title)
      k.title.title = d.title
      Array.prototype.forEach.call(k.dots.children, (dot, i) => dot.classList.toggle('is-on', d.phase === 'color' && i === d.v >> 3))
      setText(k.stateText, d.stateText)
      setText(k.sub, d.sub)
      k.sub.title = d.sub
      if (!k.here) return
      const st = C.seats.get(p.key)
      const stage = st ? st.stage : 'done'
      const mine = W.pairOf(p.key)
      const picking = stage === 'shape' || stage === 'color'
      show(k.prev, picking)
      show(k.next, picking)
      k.prev.setAttribute('aria-label', stage === 'color' ? 'Couleur précédente' : 'Perso précédent')
      k.next.setAttribute('aria-label', stage === 'color' ? 'Couleur suivante' : 'Perso suivant')
      show(k.acts, stage !== 'name')
      show(k.back, stage === 'color' || (stage === 'shape' && mine >= 0))
      setText(k.back, stage === 'color' ? 'Retour' : 'Garder le mien')
      show(k.ok, picking)
      const blocked = stage === 'shape' ? d.full : stage === 'color' ? Boolean(d.taken) || (st && st.wait >= 0) : false
      k.ok.setAttribute('aria-disabled', blocked ? 'true' : 'false')
      show(k.change, stage === 'done')
      k.face.toggleAttribute('data-hidden', stage === 'name')
      if (k.form) show(k.form, stage === 'name')
    }

    // Geste d'un siège de cet écran (bouton, toucher ou touche) ; le rendu suit tout de suite, sans attendre l'image.
    function act(key, what, d) {
      const st = C.seats.get(key)
      const W = C.W
      if (!st || !W || !W.n || st.stage === 'name') return false
      const now = Date.now()
      const take = (v) => { if (typeof o.onTake === 'function') o.onTake(key, v) }
      const done = what === 'step' ? seatStep(W, st, key, d) : what === 'ok' ? seatOk(W, st, key, now, take) : seatBack(W, st, key)
      if (done) render()
      return done
    }

    // Légende (avenant §3.1) : ce qu'on fait sur son téléphone, puis, s'il y a lieu, sur cet écran et au clavier.
    function renderLegend(ps) {
      const keysSeat = keyboardSeat(ps)
      const pointer = ps.filter((p) => p.here && p !== keysSeat)
      const sig = JSON.stringify([keysSeat && keysSeat.name, pointer.map((p) => p.name)])
      if (sig === C.sigs.legend) return
      C.sigs.legend = sig
      legend.replaceChildren()
      const line = (parts) => {
        const row = put(legend, 'p', 'host-cast__legend-line')
        for (const part of parts) {
          if (part[0] === 'k') { const key = put(row, 'kbd', 'arc-key', part[1]); if (part[2]) key.setAttribute('aria-label', part[2]) }
          else if (part[0] === 'c') row.append(keyCap(part[1]))
          else row.append(part[1])
        }
      }
      // NOTE 2026-12 (accélération) : une ligne courte par façon de choisir (moins de 1 100 px de toile à 26 px), pour
      // qu'elle tienne aussi dans la case réduite quand le QR est rouvert à gauche.
      line([['t', 'Téléphone : glisse ou touche '], ['k', '‹'], ['t', ' '], ['k', '›'], ['t', ', Valider le perso, puis la couleur.']])
      if (keysSeat) {
        line([['t', 'Clavier (' + (keysSeat.name || 'cet écran') + ') : '], ['c', 'ArrowLeft'], ['t', ' '], ['c', 'ArrowRight'],
          ['t', ' défiler · '], ['c', 'a'], ['t', ', '], ['c', 'Space'], ['t', ' ou '], ['c', 'Enter'], ['t', ' valider · '], ['c', 'Escape'], ['t', ' revenir']])
      }
      if (pointer.length) line([['t', 'Sur cet écran (' + pointer.map((p) => p.name).join(', ') + ') : touche '], ['k', '‹'], ['t', ' '], ['k', '›'], ['t', ' dans ta carte, puis Valider.']])
    }

    // NOTE 2026-12 (fusion 2.12.1, test-sdk « KEYBOARD reste la seule table ») : pastille d'une touche, texte et nom lu tirés
    //   de KEYBOARD.CAPS et KEYBOARD.NAMES du noyau, comme keyCap de shell.js ; une lettre se dessine en capitale. Sans noyau
    //   (page de démonstration), le code brut, jamais une copie des noms.
    function keyCap(code) {
      const K = globalThis.ArcadianKernel && globalThis.ArcadianKernel.KEYBOARD
      const caps = (K && K.CAPS) || {}
      const names = (K && K.NAMES) || {}
      const text = caps[code] || String(code).toUpperCase()
      const node = document.createElement('kbd')
      node.className = 'arc-key'
      node.textContent = text
      node.setAttribute('aria-label', names[code] || (String(code).length === 1 ? 'touche ' + text : text))
      return node
    }

    // Le siège qui reçoit les touches du document : celui que l'hôte marque keys (un seul), sinon le siège clavier. Le
    // siège local d'un écran tactile n'en a pas : la légende ne lui promet pas de touches qu'il n'a pas.
    const keyboardSeat = (ps) => ps.find((p) => p.here && p.keys) || ps.find((p) => p.here && p.kind === 'keys') || null

    // Bande « Au banc » d'une ligne (avenant §3.1) : visage, pseudo, « choisit » ou le perso ; au-delà de la largeur, « + 3 ».
    function renderBench(list, W) {
      const rows = list.map((p) => [p.key, p.name, W.pairOf(p.key), W.lookOf(p.key) >= 0 || (C.seats.has(p.key) && seatLook(C.seats.get(p.key)) >= 0)])
      const sig = JSON.stringify([rows, W.colors, W.names, W.shapes])
      if (sig === C.sigs.bench) return
      C.sigs.bench = sig
      bench.replaceChildren()
      show(bench, list.length > 0)
      if (!list.length) return
      put(bench, 'span', 'host-cast__bench-title', 'Au banc')
      const items = list.map((p, i) => {
        const v = rows[i][2]
        const item = put(bench, 'span', 'host-cast__bench-item')
        const url = v >= 0 ? src(v) : null
        if (url) { const img = put(item, 'img', 'host-cast__bench-face'); Object.assign(img, { alt: '', width: 36, height: 36, src: url }) }
        else put(item, 'span', 'host-cast__bench-face').append(token(v >= 0 ? W.colors[v >> 3] : C.muted, v >= 0 ? W.shapes[v & 7] : '?', p.kind === 'bot'))
        put(item, 'span', 'host-cast__bench-name', String(p.name || ''))
        put(item, 'span', 'host-cast__bench-step', rows[i][3] ? 'choisit' : v >= 0 ? W.label(v) : 'attend')
        return item
      })
      const more = put(bench, 'span', 'host-cast__bench-more')
      more.hidden = true
      // Mesure après la pose : sans mise en page (jsdom), scrollWidth vaut 0 et tout reste visible.
      let hidden = 0
      while (bench.scrollWidth > bench.clientWidth + 1 && hidden < items.length) {
        items[items.length - 1 - hidden].hidden = true
        hidden++
        more.hidden = false
        more.textContent = '+ ' + hidden
      }
    }

    // Zone aria-live : seulement les validations (« LÉA a choisi Galet, Vert. »), jamais un cran ni une paire donnée.
    function announce(ps, W) {
      const said = []
      const pairs = new Map()
      for (const p of ps) {
        const v = W.pairOf(p.key)
        pairs.set(p.key, v)
        if (C.pairs && v >= 0 && C.pairs.get(p.key) !== v && !W.auto.has(p.key)) said.push((p.name || 'Un joueur') + ' a choisi ' + W.label(v, ', ') + '.')
      }
      C.pairs = pairs
      if (said.length) live.textContent = said.join(' ')
    }

    // Les 8 × n images du jeu chargées dès l'étape, pour qu'aucun cran n'attende le réseau (279 Ko pour Boom Royal).
    function preload(W) {
      const sig = W.shapes.join('|') + '|' + (W.n ? src(0) : '')
      if (!W.n || sig === C.sigs.preload || typeof Image !== 'function') return
      C.sigs.preload = sig
      for (let c = 0; c < COLORS; c++) for (let s = 0; s < W.n; s++) { const url = src(c * 8 + s); if (url) new Image().src = url }
    }

    /*
     * Clavier (avenant §4, décision D1) : ← → (ou Q et D) un cran ; A, Espace ou Entrée valident (« Changer » une fois choisi) ; Échap
     * ou Retour arrière reviennent. Rien dans un champ, pendant une composition, avec Ctrl, Alt ou Méta, ni quand une
     * autre commande a déjà pris la touche, ni quand le focus est hors de la page et de ces cartes (QR, « Rejoindre »).
     * Un bouton qui a le focus garde Entrée et Espace pour lui. Rend vrai si la touche est prise.
     */
    function handleKey(e) {
      if (!e || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || isField(e.target)) return false
      if (C.dead || !active()) return false
      const seat = keyboardSeat(C.players)
      const st = seat && C.seats.get(seat.key)
      if (!st || st.stage === 'name') return false
      const a = document.activeElement
      if (a && a !== document.body && a !== document.documentElement && !deck.contains(a)) return false
      const key = e.key
      const onButton = a && a.tagName === 'BUTTON' && deck.contains(a)
      // NOTE 2026-12 (PROTOCOL §28.11, D7) : Q et D parcourent comme ← et →, lus par la lettre imprimée (e.key), jamais par la position de la touche.
      const dir = key === 'ArrowLeft' || key === 'q' || key === 'Q' ? -1 : key === 'ArrowRight' || key === 'd' || key === 'D' ? 1 : 0
      let did = false
      if (dir) did = act(seat.key, 'step', dir) || st.stage !== 'done'
      else if (key === 'Enter' || key === ' ' || key === 'Spacebar' || key === 'a' || key === 'A') {
        if (onButton && key !== 'a' && key !== 'A') return false
        did = e.repeat ? true : act(seat.key, 'ok') || true
      // NOTE 2026-12 (fusion 2.12.1, D1) : Retour arrière sans effet ici (perso sans paire) reste à l'hôte, qui recule
      //   l'avant-partie comme Échap ; CARDS.md §3.6 le promettait, le code le prenait toujours.
      } else if (key === 'Escape' || key === 'Backspace') did = act(seat.key, 'back')
      if (did) e.preventDefault()
      return did
    }

    /*
     * Pseudo d'un siège de cet écran (avenant §7.5, décision D2 : doublons permis, la place distingue). Correctifs F1 à
     * F5 de COMPAT-TELEPHONES.md : le champ est créé une fois et jamais déplacé ; focus() seulement dans le clic de la
     * puce ; appui long et double toucher gardés au champ ; amené au centre au-dessus d'un clavier visuel.
     */
    function nameForm(k) {
      if (k.form) return k.form
      const form = put(null, 'div', 'host-cast__rename')
      form.hidden = true
      const id = 'cc-name-' + String(k.key).replace(/[^a-z0-9_-]/gi, '_')
      const label = put(form, 'label', 'host-cast__rename-label', 'Ton pseudo')
      label.htmlFor = id
      const input = put(form, 'input', 'host-cast__rename-input')
      Object.assign(input, { id, type: 'text', maxLength: NAME_MAX, spellcheck: false, autocomplete: 'nickname' })
      input.setAttribute('autocapitalize', 'characters')
      input.setAttribute('enterkeyhint', 'done')
      const msg = put(form, 'p', 'host-cast__rename-msg')
      msg.setAttribute('aria-live', 'polite')
      const row = put(form, 'div', 'host-cast__acts')
      const cancel = button(row, 'host-cast__btn host-cast__btn--back', 'Annuler')
      const ok = button(row, 'host-cast__btn host-cast__btn--ok', 'OK')
      const stop = (e) => e.stopPropagation()
      for (const type of ['contextmenu', 'dblclick', 'touchmove']) input.addEventListener(type, stop)
      input.addEventListener('keydown', (e) => {
        stop(e)
        if (e.isComposing) return
        if (e.key === 'Enter') { e.preventDefault(); submitName(k) }
        else if (e.key === 'Escape') { e.preventDefault(); closeName(k, true) }
      })
      const center = () => { if (document.activeElement === input && input.scrollIntoView) input.scrollIntoView({ block: 'center' }) }
      input.addEventListener('focusin', center)
      if (typeof window !== 'undefined' && window.visualViewport) {
        k.onViewport = center
        window.visualViewport.addEventListener('resize', center)
      }
      cancel.addEventListener('click', () => closeName(k, true))
      ok.addEventListener('click', () => submitName(k))
      k.root.insertBefore(form, k.face.nextSibling)
      k.form = form
      k.input = input
      k.msg = msg
      return form
    }

    function openName(key) {
      const k = C.cards.get(key)
      const st = C.seats.get(key)
      const p = C.players.find((x) => x.key === key)
      if (!k || !st || !p || st.stage === 'name') return
      nameForm(k)
      st.back = st.stage
      st.stage = 'name'
      k.input.value = String(p.name || '')
      k.msg.textContent = ''
      render()
      // Dans le geste (clic de la puce, ou Entrée sur elle) : seul cas où le focus est donné par script (F2).
      k.input.focus({ preventScroll: true })
      k.input.select()
    }

    function closeName(k, gesture) {
      const st = C.seats.get(k.key)
      if (!st || st.stage !== 'name') return
      st.stage = st.back
      render()
      if (gesture && k.chip) k.chip.focus({ preventScroll: true })
    }

    function submitName(k) {
      const p = C.players.find((x) => x.key === k.key)
      const st = C.seats.get(k.key)
      if (!p || !st) return
      const name = normName(k.input.value)
      const len = Array.from(name).length
      if (!len || len > NAME_MAX) { k.msg.textContent = 'Écris un pseudo de 1 à 12 caractères.'; return }
      if (name === normName(p.name)) return closeName(k, true)
      const said = typeof o.onRename === 'function' ? o.onRename(k.key, name) : false
      if (said === false || typeof said === 'string') { k.msg.textContent = typeof said === 'string' ? said : 'Ce pseudo n’est pas accepté.'; return }
      const twin = C.players.find((x) => x.key !== k.key && normName(x.name) === name)
      if (twin) note(st, 'Un autre joueur s’appelle déjà ' + name + ' : le numéro de place vous distingue.', Date.now())
      closeName(k, true)
    }

    let onDoc = null
    if (o.keyboard === 'document') { onDoc = (e) => { handleKey(e) }; document.addEventListener('keydown', onDoc) }

    function destroy() {
      C.dead = true
      clearTimeout(C.wake)
      if (onDoc) document.removeEventListener('keydown', onDoc)
      for (const k of C.cards.values()) if (k.onViewport && window.visualViewport) window.visualViewport.removeEventListener('resize', k.onViewport)
      deck.remove()
      el.classList.remove('host-cast--cards')
    }

    return {
      update,
      // Rendu tout de suite (suites, et l'hôte avant une mesure) ; sinon au plus un par image.
      flush: render,
      handleKey,
      destroy,
      // État d'un siège de cet écran, pour les suites : { stage, s, c, wait } ou null.
      seat: (key) => { const st = C.seats.get(key); return st ? { stage: st.stage, s: st.s, c: st.c, wait: st.wait } : null },
      root: deck,
    }
  }

  globalThis.CastCards = { mount, describe: (players, castLook, cast, muted) => {
    const W = world(players || [], castLook, cast)
    return (players || []).map((p) => describe(W, p, null, muted || NEUTRAL, Date.now()))
  }, normName }
})()
