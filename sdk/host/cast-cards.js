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

  // NOTE 2026-12 (2.14.0, E52, PROTOCOL §87) : une paire vaut couleur × pas + rang du Skin. Le pas et le nombre de couleurs
  //   viennent de l'hôte (cast.stride, cast.colors) : 32 et 10 pour les Skins communs, 8 et 8 pour un jeu à cast d'avant.
  const STRIDE_OLD = 8
  const SLIDE_MS = 180
  // Même attente qu'au téléphone (castBusy) : une réservation à la fois, 1,5 s au plus ; un refus se lit 3 s.
  const BUSY_MS = 1500
  const NOTE_MS = 3000
  const NAME_MAX = 12
  const NEUTRAL = '#8a8a99'
  // Mêmes délais que shell.js (PROTOCOL §71.4).
  const AGAIN_MS = [700, 2500, 7000]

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
  /*
   * NOTE 2026-12 (2.13.1, S22, PROTOCOL §29.1 et §38) : KEYBOARD.MENU du noyau, seule table des touches de l'avant-partie
   * (ok : Entrée et Espace ; back : Échap et Retour arrière). Sans noyau (page de démonstration), ces mêmes codes.
   */
  const MENU_DEFAULT = { ok: ['Enter', 'NumpadEnter', 'Space'], back: ['Escape', 'Backspace'] }
  function menuCodes(kind) {
    const K = globalThis.ArcadianKernel && globalThis.ArcadianKernel.KEYBOARD
    const list = K && K.MENU && Array.isArray(K.MENU[kind]) ? K.MENU[kind] : null
    return list && list.length ? list : MENU_DEFAULT[kind]
  }
  // Une touche du menu par son code ; un événement sans code (télécommande, page de démonstration) par sa touche.
  const menuKey = (e, kind) => menuCodes(kind).includes(e.code) ||
    (!e.code && (kind === 'ok' ? e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' : e.key === 'Escape' || e.key === 'Backspace'))

  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  // Même normalisation que readName du relais et keysName de l'hôte, sans la liste des mots refusés : le pseudo d'un
  // siège de cet écran est tapé devant tout le monde (avenant §7.5, point ouvert 7).
  // NOTE 2026-12-22 (2.13.2, D-320) : forme du noyau (pseudoText) : bidi retirés, pseudo invisible rendu vide.
  function normName(raw) {
    return globalThis.ArcadianKernel.pseudoText(raw).toUpperCase()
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
    t.textContent = label ? Array.from(String(label))[0].toUpperCase() : ''
    svg.append(disc, t)
    return svg
  }

  /*
   * Lecture des paires et des survols, commune aux cartes et aux sièges de cet écran. players : entrées dans l'ordre des
   * places ; cast : { colors, names, shapes, pick, auto } où pick et auto sont indexés par la clé d'entrée (entry.key),
   * pas par l'identifiant de data.pre.cast.
   * 2.14.0 (E52, E53), Skins communs seulement : stride (pas de la paire) ; owns(key, s), vrai si ce Skin est à cette entrée ;
   * tint(key, s), couleur propre à ce Skin pour cette entrée (D-463).
   * Une carte ne montre jamais un Skin qui n'est pas à son joueur ; l'achat est sur la page du compte.
   */
  function world(players, castLook, cast) {
    const stride = cast && isInt(cast.stride, 8, 64) ? cast.stride : STRIDE_OLD
    const colors = cast && Array.isArray(cast.colors) ? cast.colors : []
    const k = colors.length
    const n = k && cast && Array.isArray(cast.shapes) ? Math.min(cast.shapes.length, stride) : 0
    // pairs : décalage du carrousel des couleurs dans un regard (64 d'avant, 320 pour les Skins).
    const pairs = k * stride
    const cOf = (v) => Math.floor((v % pairs) / stride)
    const sOf = (v) => v % stride
    const pairOf = (key) => { const v = read(cast && cast.pick, key); return n && isInt(v, 0, pairs - 1) && sOf(v) < n ? v : -1 }
    const owns = (key, s) => !cast || typeof cast.owns !== 'function' || cast.owns(key, s)
    const lookOf = (key) => { const v = read(castLook, key); return n && isInt(v, 0, 2 * pairs - 1) && sOf(v) < n && owns(key, sOf(v)) ? v : -1 }
    const owners = new Map()
    for (const p of players) { const v = pairOf(p.key); if (v >= 0 && !owners.has(v)) owners.set(v, p) }
    const auto = new Set(cast && Array.isArray(cast.auto) ? cast.auto : [])
    const names = cast && Array.isArray(cast.names) && cast.names.length === k ? cast.names : []
    const shapes = n ? cast.shapes.slice(0, n).map(String) : []
    const ranks = Array.from({ length: n }, (_, i) => i)
    return {
      n, k, stride, pairs, cOf, sOf, pair: (c, s) => c * stride + s, pairOf, lookOf, owners, auto, colors, names, shapes,
      ranks: Array.from({ length: k }, (_, i) => i), owns, tint: cast && typeof cast.tint === 'function' ? cast.tint : null,
      // Carrousel d'une entrée : ses Skins seulement ; alone, un seul : il ne reste que sa couleur à choisir.
      order: (key) => ranks.filter((s) => owns(key, s)),
      alone: (key) => typeof (cast && cast.owns) === 'function' && ranks.filter((s) => owns(key, s)).length === 1,
      // Qui tient v, s'il n'est pas key : la paire est alors prise pour key.
      // NOTE 2026-12 (2.13.2, demande du propriétaire du 2026-12-21) : un robot tient sa paire dès son arrivée mais la
      //   cède à un humain (castTake de shell.js, au salon hors manche, seul moment où ces cartes servent) : elle n'est
      //   donc pas « prise » pour un humain, ni barrée ni refusée, et la carte n'en dit rien (Y34).
      holder: (v, key) => { const p = owners.get(v); return p && p.key !== key && p.kind !== 'bot' ? p : null },
      label: (v, sep) => (v < 0 ? '' : shapes[sOf(v)] + (sep || ' · ') + (names[cOf(v)] || '')),
      // Porté par d'autres sur un autre perso : permis (§28.5), dit sans bloquer.
      wearers: (c, key) => players.filter((p) => p.key !== key && pairOf(p.key) >= 0 && cOf(pairOf(p.key)) === c),
    }
  }

  /*
   * Sièges de cet écran : la machine du téléphone (avenant §1.3 à §1.5). stage vaut shape, color, done ou name ; s et c,
   * le perso montré ; shown, couleur de présentation gardée par perso ; wait, paire demandée à l'hôte et pas encore
   * vue dans cast.pick ; pair, dernière paire vue ; look, dernier survol rendu à l'hôte ; back, état d'avant le pseudo.
   */
  // Couleur de présentation (avenant §1.3) : celle de sa paire sur son perso ; sinon celle déjà montrée tant qu'elle
  // reste libre, pour que rien ne saute sous les yeux ; sinon la moins portée par les autres, à égalité le plus petit rang.
  // NOTE 2026-12-25 (D-463, PROTOCOL §87) : Skins communs (W.tint) : chacun dans sa couleur à lui tant que personne ne la
  //   tient, sinon dans la première libre ; en choisir une ne reteinte jamais les autres.
  function presentColor(W, st, key, s) {
    const mine = W.pairOf(key)
    if (mine >= 0 && W.sOf(mine) === s) return { c: W.cOf(mine), full: false }
    if (W.tint) {
      const own = W.tint(key, s)
      const c = [own, ...W.ranks].find((x) => !W.holder(W.pair(x, s), key))
      return c === undefined ? { c: own, full: true } : { c, full: false }
    }
    const kept = st.shown.get(s)
    if (kept !== undefined && !W.holder(W.pair(kept, s), key)) return { c: kept, full: false }
    const uses = (c) => W.wearers(c, key).length
    for (const c of W.ranks.slice().sort((a, b) => uses(a) - uses(b) || a - b)) {
      if (!W.holder(W.pair(c, s), key)) { st.shown.set(s, c); return { c, full: false } }
    }
    return { c: kept !== undefined ? kept : 0, full: true }
  }

  const shapeFull = (W, key, s) => W.ranks.every((c) => W.holder(W.pair(c, s), key))

  // Départ (avenant §1.3) : son perso s'il a une paire ; sinon celle de sa place, pleines sautées, pour que deux
  // cartes voisines ne commencent pas sur le même perso. straight : un seul Skin (E53), arrivé droit aux couleurs sans un
  // geste ; ses Skins lus après coup rouvrent le carrousel.
  function newSeat(W, p) {
    const st = { stage: 'shape', s: 0, c: 0, shown: new Map(), wait: -1, waitUntil: 0, note: '', noteUntil: 0,
      look: null, back: 'shape', pair: -1, straight: false }
    const mine = W.pairOf(p.key)
    if (mine >= 0) { Object.assign(st, { stage: 'done', s: W.sOf(mine), c: W.cOf(mine), pair: mine }); return st }
    const list = W.order(p.key)
    // Skins communs : le premier des siens ; jeu à cast d'avant : celui de la place.
    let i = W.n > 0 && list.length === W.n ? wrap((p.seat || 1) - 1, W.n) : 0
    for (let k = 0; k < list.length && shapeFull(W, p.key, list[i]); k++) i = wrap(i + 1, list.length)
    st.s = list[i]
    st.c = presentColor(W, st, p.key, st.s).c
    if (W.alone(p.key)) Object.assign(st, { stage: 'color', back: 'color', straight: true })
    return st
  }

  // Même codage que pick look (avenant §2.1) : la paire au carrousel des Skins, W.pairs de plus à celui des couleurs.
  function seatLook(W, st) {
    const stage = st.stage === 'name' ? st.back : st.stage
    return stage === 'shape' ? W.pair(st.c, st.s) : stage === 'color' ? W.pairs + W.pair(st.c, st.s) : -1
  }

  function note(st, text, now) { st.note = text; st.noteUntil = now + NOTE_MS }

  // Ce que l'hôte a décidé depuis le dernier rendu : paire accordée, refusée, donnée au lancement ou perdue.
  function settle(W, st, p, now) {
    const mine = W.pairOf(p.key)
    const live = st.stage === 'name' ? 'back' : 'stage'
    if (st.wait >= 0) {
      const v = st.wait
      if (mine === v) { st.wait = -1; st[live] = 'done' }
      else if (W.holder(v, p.key)) { st.wait = -1; note(st, 'Pris par ' + (W.holder(v, p.key).name || 'un joueur'), now) }
      else if (now >= st.waitUntil) { st.wait = -1; note(st, 'Réessaie', now) }
    } else if (mine !== st.pair) {
      if (mine >= 0 && st.pair < 0) st[live] = 'done'
      else if (mine < 0 && st[live] === 'done') st[live] = 'shape'
    }
    // Skins du compte lus ou changés entre-temps : rien ne reste sur un Skin qui n'est pas à lui.
    const alone = W.alone(p.key)
    const stale = !W.owns(p.key, st.s) || (st.stage === 'shape' && alone) || (st.straight && !alone)
    if (stale && mine < 0 && st.wait < 0 && st.stage !== 'name') {
      Object.assign(st, newSeat(W, p), { look: st.look, note: st.note, noteUntil: st.noteUntil })
    } else if (st.wait < 0 && (W.tint ? st.straight || st.stage === 'shape' : st.straight && W.holder(W.pair(st.c, st.s), p.key))) {
      // Couleurs du compte lues après coup, ou couleur proposée prise par un autre avant tout geste.
      st.c = presentColor(W, st, p.key, st.s).c
    }
    st.pair = mine
    if (st[live] === 'done' && mine >= 0) { st.s = W.sOf(mine); st.c = W.cOf(mine) }
  }

  // Gestes d'un siège de cet écran ; rendent vrai s'ils ont fait quelque chose. take : (v) → castTake de l'hôte.
  function seatStep(W, st, key, d) {
    st.straight = false
    if (st.stage === 'shape') {
      const list = W.order(key)
      st.s = list[wrap(list.indexOf(st.s) + d, list.length)]
      st.c = presentColor(W, st, key, st.s).c
      return true
    }
    if (st.stage === 'color') { st.c = wrap(st.c + d, W.k); st.shown.set(st.s, st.c); return true }
    return false
  }

  function seatOk(W, st, key, now, take) {
    const mine = W.pairOf(key)
    st.straight = false
    if (st.stage === 'shape') {
      if (shapeFull(W, key, st.s)) return false
      st.c = presentColor(W, st, key, st.s).c
      st.stage = 'color'
      return true
    }
    if (st.stage === 'color') {
      const v = W.pair(st.c, st.s)
      if (st.wait >= 0 || W.holder(v, key)) return false
      if (mine === v) { st.stage = 'done'; return true }
      st.wait = v
      st.waitUntil = now + BUSY_MS
      take(v)
      return true
    }
    if (st.stage === 'done' && mine >= 0) { Object.assign(st, { stage: W.alone(key) ? 'color' : 'shape', s: W.sOf(mine), c: W.cOf(mine) }); return true }
    return false
  }

  // Échap ou Retour arrière : couleurs → persos ; persos avec une paire → « Garder le mien ».
  function seatBack(W, st, key) {
    const mine = W.pairOf(key)
    const alone = W.alone(key)
    if (st.stage === 'color' && !alone) { st.stage = 'shape'; return true }
    if ((st.stage === 'shape' || (st.stage === 'color' && st.wait < 0)) && mine >= 0) { Object.assign(st, { stage: 'done', s: W.sOf(mine), c: W.cOf(mine) }); return true }
    return false
  }

  /*
   * Ce qu'une carte montre (avenant §3.2), par ordre de priorité : le survol de l'entrée (ou l'état de son siège sur cet
   * écran), sinon sa paire, sinon le jeton neutre. state : shape, color, change, done, bot, absent ou wait. Pur : sert
   * aussi aux suites et, plus tard, à la vue de l'écran distant (§2.4).
   * NOTE 2026-12 (2.13.3, E10, SPEC §53, Y34) : la carte n'écrit que le nom du perso. title : ce nom seul, sans la
   *   couleur, que le dessin et le cadre montrent ; stateText (« choisit son perso », « Choisi ») ne sert plus qu'au
   *   nom lu par un lecteur d'écran ; sub ne reste que pour ce qui empêche de valider (« Pris par LÉA »). « Bobine ·
   *   Vert », l'étape en toutes lettres, « garde … », « Perso 3 sur 8 » et « donné par le jeu » : DEPRECATED 2026-12.
   */
  // NOTE 2026-12-25 (2.14.2) : la place de l'ordinateur a sa carte ici ET un téléphone. Le regard gardé par l'hôte est le
  //   dernier, d'où qu'il vienne (emit écrit le sien au même endroit) : ce qu'il fait défiler au téléphone se voit en grand.
  function shownLook(W, key, st) {
    const last = W.lookOf(key)
    return st && last < 0 ? seatLook(W, st) : last
  }

  function describe(W, p, st, muted, now) {
    const mine = W.pairOf(p.key)
    const look = shownLook(W, p.key, st)
    const d = { key: p.key, state: 'wait', phase: '', v: -1, hex: muted, frame: 'none', title: '', stateText: '',
      sub: '', taken: null, full: false, here: Boolean(st), stage: st ? st.stage : '' }
    if (look >= 0) {
      const v = look % W.pairs
      d.phase = look >= W.pairs ? 'color' : 'shape'
      d.v = v
      d.hex = W.colors[W.cOf(v)] || muted
      d.taken = W.holder(v, p.key)
      d.state = mine >= 0 ? 'change' : d.phase
      d.title = W.shapes[W.sOf(v)]
      d.stateText = mine >= 0 ? 'change de Skin' : d.phase === 'shape' ? 'choisit son Skin' : 'choisit sa couleur'
      if (d.phase === 'color') d.frame = 'thin'
      d.sub = d.taken ? 'Pris par ' + (d.taken.name || 'un joueur') : ''
    } else if (mine >= 0) {
      Object.assign(d, { state: 'done', v: mine, hex: W.colors[W.cOf(mine)] || muted, frame: 'thick', title: W.shapes[W.sOf(mine)], stateText: 'Choisi' })
    } else if (p.kind === 'bot') {
      // NOTE 2026-12 (2.13.2, demande du propriétaire du 2026-12-21) : un robot a son perso dès son arrivée (castBots de
      //   shell.js) et sa carte passe par « Choisi » plus haut ; cette ligne ne reste que pour un écran d'avant ou un jeu
      //   sans paire libre. « IA : son perso au lancement » comme état ordinaire d'un robot est DEPRECATED 2026-12.
      Object.assign(d, { state: 'bot', stateText: 'IA : son Skin au lancement' })
    } else if (p.on === false) {
      Object.assign(d, { state: 'absent', stateText: 'pas encore là', sub: 'Absent' })
    } else {
      d.stateText = 'choisit son Skin'
    }
    if (st) {
      const s = st.s
      const stage = st.stage === 'name' ? st.back : st.stage
      if (stage === 'shape') d.full = shapeFull(W, p.key, s)
      d.sub = st.note && now < st.noteUntil ? st.note
        : st.wait >= 0 ? 'Un instant'
          : stage === 'shape' && d.full ? 'Complet'
            : stage === 'color' && d.taken ? 'Pris par ' + (d.taken.name || 'un joueur')
              : ''
    }
    d.label = (p.name || 'un joueur') + ' : ' + d.stateText + (look >= 0 ? ', regarde ' + W.label(d.v, ' ') : d.title ? ', ' + W.label(d.v, ' ') : '')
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
    // D-404 (§87.9) : { url, known } de qui n'a encore rien regardé, le Skin de son compte ; sans elle, le « ? » d'avant.
    const base = typeof o.base === 'function' ? o.base : () => null
    const token = typeof o.token === 'function' ? o.token : defaultToken
    const later = typeof o.raf === 'function' ? o.raf
      : (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16))
    const active = typeof o.active === 'function' ? o.active : () => el.isConnected && !el.closest('.hidden')
    el.classList.add('host-cast--cards')
    const deck = put(el, 'div', 'host-cast__deck')
    const grid = put(deck, 'div', 'host-cast__cards')
    const bench = put(deck, 'div', 'host-cast__bench')
    const live = put(deck, 'p', 'host-cast__live')
    live.setAttribute('aria-live', 'polite')
    // players, look, cast, theme : derniers arguments d'update ; seats : machine de chaque siège de cet écran ; cards :
    // nœuds par clé d'entrée, créés une fois puis mis à jour (focus et animations gardés) ; pairs : paires du dernier
    // rendu, pour n'annoncer que les validations ; sigs : ce qui ne se refait que s'il change.
    const C = { players: [], look: null, cast: null, theme: null, seats: new Map(), cards: new Map(), pairs: null,
      queued: false, wake: 0, sigs: { bench: '', game: '' }, loaded: new Set(), W: null, muted: NEUTRAL, dead: false }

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
      const v = seatLook(C.W, st)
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
      // Un autre jeu, d'autres images : les voisines se redemandent.
      const game = W.stride + '|' + (W.n ? src(0) : '')
      if (game !== C.sigs.game) { C.sigs.game = game; C.loaded.clear() }
      preload(W)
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

    // Une carte : tête (pseudo, IA ou siège ; plus de numéro de place, D-474), perso en grand, coche dessinée une fois choisi, nom du perso ; ce qui
    // empêche de valider se lit sur le bas du perso, sans pousser le nom ; pour un siège de cet écran, les chevrons du carrousel aux bords du perso et la rangée d'action, comme au téléphone (avenant §3.4).
    function build(p) {
      const here = Boolean(p.here)
      const k = { key: p.key, here, failed: new Set(), again: new Map(), tokSig: '', v: -1, phase: '', state: '', painted: false }
      k.root = put(null, 'article', 'host-cast__card')
      k.root.setAttribute('role', 'group')
      k.root.dataset.key = String(p.key)
      if (here) k.root.dataset.here = ''
      const head = put(k.root, 'div', 'host-cast__head')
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
      // NOTE 2026-12 (2.13.3, E1, PROTOCOL §71.4) : le jeton paraît aussitôt, et l'image se redemande trois fois ; un trou
      //   de réseau d'une seconde ne prive plus la carte de son perso jusqu'à la fin de la partie.
      k.img.addEventListener('error', () => {
        const url = k.img.getAttribute('src')
        const n = k.again.get(url) || 0
        k.failed.add(url)
        k.tokSig = ''
        schedule()
        if (n >= AGAIN_MS.length) return
        k.again.set(url, n + 1)
        setTimeout(() => {
          k.failed.delete(url)
          if (k.img.getAttribute('src') === url) k.img.removeAttribute('src')
          schedule()
        }, AGAIN_MS[n])
      })
      k.tok = put(k.bob, 'span', 'host-cast__tok')
      put(k.face, 'span', 'host-cast__veil').setAttribute('aria-hidden', 'true')
      put(k.face, 'span', 'host-cast__check', '✓').setAttribute('aria-hidden', 'true')
      k.sub = put(k.face, 'p', 'host-cast__sub')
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
      if (here) {
        k.more = put(info, 'p', 'host-cast__more', 'D’autres Skins se débloquent sur ton compte.')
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
      const worn = d.v >= 0 ? null : base(k.key)
      const url = d.v >= 0 ? src(d.v) : worn ? worn.url : null
      k.img.classList.toggle('is-neutral', Boolean(worn) && !worn.known)
      if (url && !k.failed.has(url)) {
        if (k.img.getAttribute('src') !== url) k.img.setAttribute('src', url)
        k.img.hidden = false
        k.tok.hidden = true
        return
      }
      k.img.hidden = true
      k.tok.hidden = false
      // NOTE 2026-12 (2.14.0, D-404) : jamais une lettre ni un « ? » pour un joueur. Fichier introuvable : un jeton nu, comme
      //   portrait de shell.js ; l'initiale du personnage reste au seul jeu à cast d'avant (base null), sans image livrée.
      const label = d.v >= 0 && !base(k.key) ? W.shapes[W.sOf(d.v)] : null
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
      const list = d.phase === 'shape' ? W.order(k.key) : W.ranks
      const at = (v) => list.indexOf(d.phase === 'shape' ? W.sOf(v) : W.cOf(v))
      const n = list.length
      const delta = wrap(at(d.v) - at(was), n)
      const dir = delta === 1 ? 1 : delta === n - 1 ? -1 : 0
      k.bob.animate([{ transform: 'translateX(' + dir * 48 + 'px)', opacity: 0.25 }, { transform: 'translateX(0)', opacity: 1 }],
        { duration: SLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    }

    // NOTE 2026-12 (2.13.3, E10) : un mot pour dire d'où l'on joue ; le niveau d'une IA se lit dans la liste des joueurs.
    const TAGS = { bot: 'IA', local: 'Écran', keys: 'Clavier' }

    function paint(k, d, p, W) {
      const r = k.root
      r.dataset.state = d.state
      r.dataset.phase = d.phase
      r.dataset.frame = d.frame
      if (k.here) r.dataset.stage = d.stage
      r.style.setProperty('--cast', d.frame === 'none' ? C.muted : d.hex)
      r.setAttribute('aria-label', d.label)
      const name = String(p.name || '')
      setText(k.pname, name)
      k.pname.title = name
      if (k.chip) k.chip.setAttribute('aria-label', 'Changer de pseudo, actuellement ' + name)
      const tag = TAGS[p.kind] || ''
      setText(k.tag, tag === name ? '' : tag)
      show(k.tag, Boolean(tag) && tag !== name)
      k.face.toggleAttribute('data-taken', Boolean(d.taken))
      k.face.toggleAttribute('data-full', d.full)
      paintFace(k, d, W)
      motion(k, d, W)
      k.painted = true
      setText(k.title, d.title)
      k.title.title = d.title
      // 2.13.2 (capture 36) : la feuille règle la taille du nom d'après sa longueur, sans mesurer (cast-cards.css).
      k.title.style.setProperty('--name-len', String(Math.max(1, [...String(d.title || '')].length)))
      while (k.dots.children.length > W.k) k.dots.lastChild.remove()
      while (k.dots.children.length < W.k) put(k.dots, 'i')
      Array.prototype.forEach.call(k.dots.children, (dot, i) => dot.classList.toggle('is-on', d.phase === 'color' && i === W.cOf(d.v)))
      setText(k.sub, d.sub)
      show(k.sub, Boolean(d.sub))
      if (!k.here) return
      const st = C.seats.get(p.key)
      const stage = st ? st.stage : 'done'
      const mine = W.pairOf(p.key)
      const picking = stage === 'shape' || stage === 'color'
      show(k.prev, picking)
      show(k.next, picking)
      k.prev.setAttribute('aria-label', stage === 'color' ? 'Couleur précédente' : 'Skin précédent')
      k.next.setAttribute('aria-label', stage === 'color' ? 'Couleur suivante' : 'Skin suivant')
      show(k.acts, stage !== 'name')
      const alone = W.alone(p.key)
      show(k.back, (stage === 'color' && !alone) || (picking && mine >= 0))
      setText(k.back, stage === 'color' && !alone ? 'Retour' : 'Garder')
      show(k.more, stage === 'color' && alone && mine < 0)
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
      const same = what === 'ok' && st.stage === 'color' && W.pairOf(key) === W.pair(st.c, st.s)
      const done = what === 'step' ? seatStep(W, st, key, d) : what === 'ok' ? seatOk(W, st, key, now, take) : seatBack(W, st, key)
      // La paire déjà portée, validée de nouveau : un choix de la main, que le compte garde (D-444, PROTOCOL §87.3).
      if (same && done) take(W.pairOf(key))
      if (done) render()
      return done
    }

    // NOTE 2026-12 (2.13.3, E10, Y34) : la légende (« Téléphone : glisse ou touche … ») est partie, DEPRECATED 2026-12 : on
    //   sait qu'on choisit son perso. Le téléphone montre son carrousel, la carte d'un siège de cet écran a ses boutons, et
    //   la barre des touches de l'écran donne les flèches et Entrée.
    // Le siège qui reçoit les touches du document : celui que l'hôte marque keys (un seul), sinon le siège clavier. Le
    // siège local d'un écran tactile n'en a pas.
    const keyboardSeat = (ps) => ps.find((p) => p.here && p.keys) || ps.find((p) => p.here && p.kind === 'keys') || null

    // Bande « Au banc » d'une ligne (avenant §3.1) : visage et pseudo ; au-delà de la largeur, « + 3 ».
    function renderBench(list, W) {
      // D-404 : au banc aussi, qui n'a rien choisi se montre par le Skin de son compte (un « ? » gris jusque-là).
      const rows = list.map((p) => { const v = W.pairOf(p.key); return [p.key, p.name, v, v < 0 ? base(p.key) : null] })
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
        const worn = rows[i][3]
        const url = v >= 0 ? src(v) : worn && worn.url
        const coin = () => { const c = put(null, 'span', 'host-cast__bench-face'); c.append(token(v >= 0 ? W.colors[W.cOf(v)] : C.muted, v >= 0 && !base(p.key) ? W.shapes[W.sOf(v)] : null, p.kind === 'bot')); return c }
        if (url) {
          const img = put(item, 'img', 'host-cast__bench-face' + (worn && !worn.known ? ' is-neutral' : ''))
          img.addEventListener('error', () => img.replaceWith(coin()), { once: true })
          Object.assign(img, { alt: '', width: 36, height: 36, src: url })
        } else item.append(coin())
        put(item, 'span', 'host-cast__bench-name', String(p.name || ''))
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

    /*
     * Images voisines de ce que chaque carte montre, dans les deux sens, pour qu'aucun cran n'attende le réseau.
     * NOTE 2026-12 (2.14.0, E52) : « toutes les images du jeu dès l'étape » est DEPRECATED 2026-12 : 240 images de Skins
     *   feraient 2,5 Mo d'un coup sur le Wi-Fi que se partagent les téléphones.
     */
    function preload(W) {
      if (!W.n || !W.k || typeof Image !== 'function') return
      for (const p of C.players) {
        const st = C.seats.get(p.key)
        const look = shownLook(W, p.key, st)
        if (look < 0) continue
        const s = W.sOf(look)
        const c = W.cOf(look)
        const list = W.order(p.key)
        const i = list.indexOf(s)
        const near = [-1, 1].map((d) => (look >= W.pairs ? W.pair(wrap(c + d, W.k), s) : W.pair(c, list[wrap(i + d, list.length)])))
        for (const v of near) {
          const url = C.loaded.has(v) ? null : src(v)
          C.loaded.add(v)
          if (url) new Image().src = url
        }
      }
    }

    /*
     * Clavier (avenant §4, décision D1) : ← → un cran ; Espace ou Entrée valident (« Changer » une fois choisi) ; Échap
     * ou Retour arrière reviennent. NOTE 2026-12 (2.13.1, S22) : Q et D ne défilent plus (Z Q S D DEPRECATED 2026-12 : on
     * se déplace aux flèches seules) et la lettre A ne valide plus (A ou Q sont le bouton B en jeu). Rien dans un champ, pendant une composition, avec Ctrl, Alt ou Méta, ni quand une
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
      const dir = key === 'ArrowLeft' || e.code === 'ArrowLeft' ? -1 : key === 'ArrowRight' || e.code === 'ArrowRight' ? 1 : 0
      let did = false
      if (dir) did = act(seat.key, 'step', dir) || st.stage !== 'done'
      else if (menuKey(e, 'ok')) {
        if (onButton) return false
        did = e.repeat ? true : act(seat.key, 'ok') || true
      // NOTE 2026-12 (fusion 2.12.1, D1) : Retour arrière sans effet ici (perso sans paire) reste à l'hôte, qui recule
      //   l'avant-partie comme Échap ; CARDS.md §3.6 le promettait, le code le prenait toujours.
      } else if (menuKey(e, 'back')) did = act(seat.key, 'back')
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
      if (twin) note(st, 'Un autre joueur s’appelle déjà ' + name + ' : un numéro suit le pseudo du second.', Date.now())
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
