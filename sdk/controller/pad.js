/* Arcadian — commandes tactiles communes (PROTOCOL.md §9.4, SPEC.md §5).
   Rôle : dessine l'une des onze dispositions de manette dans un conteneur et signale l'état des commandes à chaque changement.
     v1.6 (PROTOCOL §16.3) : ab, deux gros boutons côte à côte (data-row sur la zone des boutons), A à gauche, B à droite.
   Contrat : script classique, attache globalThis.ArcadianPad = { LAYOUTS, DIR_STYLES, mount(container, layout, onInput,
     opts), analog(layout, dirStyle) }.
     mount rend { destroy(), setEnabled(on), setSens(f) } ; onInput reçoit { x, y, a, b, c, d } : x et y entiers de -100 à 100
     (l'échelle du relais, PROTOCOL §4), a à d booléens. LAYOUTS[layout] = { dir, keys } dit ce que montre chaque disposition.
     v1.6 (PROTOCOL §15.5) : opts.labels (clés de HOWTO.KEYS[layout]) ajoute un .pad-legend par zone, sous la croix, le
     joystick ou entre les flèches, et dans chaque bouton sous la lettre ; il prend is-on quand sa commande est tenue.
     opts.preview : disposition inerte (data-preview sur le conteneur), sans écouteur, onInput jamais appelé.
     v1.8 (PROTOCOL §18.7) : opts.dirStyle, choix du joueur pour la zone de direction : 'stick' (joystick flottant)
     ou 'keys' (boutons) ; absent, la zone du jeu. Les boutons d'un jeu à croix sont sa croix d'origine, diagonales
     comprises, ceux d'un jeu lr ses deux flèches ; ceux d'un jeu stick, quatre boutons G, D, H, B en losange, la
     diagonale quand le doigt est entre deux voisins, le pouce glissant de l'un à l'autre. Les valeurs restent celles
     du protocole : une croix ou lr pilotée au joystick n'envoie que -100, 0 ou 100. data-dir-style sur le conteneur ;
     analog(layout, dirStyle) dit si l'entrée est analogique (joystick d'un jeu stick).
     v1.10 (PROTOCOL §21.5, Q1-18) : opts.sens, facteur de 0,5 à 1,5 réglé par le joueur (arcadian.sens), et setSens(f)
     dans ce que rend mount ; plus sensible, il faut moins de course pour aller au bout. Le rayon de course du joystick est
     divisé par f (borné à SENS_REACH), pris au prochain appui. À 1, tout reste comme avant.
   Invariants : onInput n'est appelé que si l'état change ; désactivées, les commandes relâchent tout (un seul appel neutre),
     se grisent et ignorent les doigts jusqu'à réactivation. Ni réseau ni minuteur ici : le débit, c'est l'affaire de l'appelant.
     Styles : classes pad-* de sdk/controller/controller.css, couleur du joueur lue dans la variable CSS --me.
   Utilisé par : sdk/controller/controller.js (manette) et l'écran hôte (siège local, PROTOCOL §9.4).
   Testé par : scripts/test-e2e.js et scripts/test-e2e-phone.js (manette dans jsdom) ; à l'écran : recette RC-3 de
   docs/RECETTES.md, dans Edge (NOTE 2026-12 : plus de captures puppeteer, décision Q8). */
(() => {
  'use strict'

  // SPEC §5 : la direction (croix, joystick, gauche/droite ou rien) et les boutons de chaque disposition.
  const LAYOUTS = Object.freeze({
    'dpad': Object.freeze({ dir: 'dpad', keys: '' }),
    'dpad+a': Object.freeze({ dir: 'dpad', keys: 'a' }),
    'dpad+ab': Object.freeze({ dir: 'dpad', keys: 'ab' }),
    'stick': Object.freeze({ dir: 'stick', keys: '' }),
    'stick+a': Object.freeze({ dir: 'stick', keys: 'a' }),
    'stick+ab': Object.freeze({ dir: 'stick', keys: 'ab' }),
    'lr': Object.freeze({ dir: 'lr', keys: '' }),
    'lr+a': Object.freeze({ dir: 'lr', keys: 'a' }),
    'tap': Object.freeze({ dir: null, keys: 'a' }),
    'abcd': Object.freeze({ dir: null, keys: 'abcd' }),
    // v1.6 (PROTOCOL §16.3) : deux gros boutons côte à côte, un pouce par bouton ; en dernier, comme CONTROLS du noyau.
    'ab': Object.freeze({ dir: null, keys: 'ab' }),
  })
  const KEY_NAMES = ['a', 'b', 'c', 'd']
  // v1.8 (PROTOCOL §18) : les deux styles de direction qu'un joueur peut choisir (opts.dirStyle).
  const DIR_STYLES = Object.freeze(['stick', 'keys'])
  const AXIS_MAX = 100
  const PRESS_BUZZ_MS = 12
  // Le jeu applique sa propre zone morte (SPEC C10) ; celle-ci ne sert qu'à garantir un neutre franc au repos.
  const STICK_DEAD = 0.15
  const STICK_RADIUS = { share: 0.3, min: 44, max: 84 }
  // v1.10 (REFERENTIEL 85) : ±50 % au moins ; en deçà de 30 px, un tremblement du pouce ferait tout le trajet.
  const SENS = { MIN: 0.5, MAX: 1.5 }
  const SENS_REACH = { min: 30, max: 140 }
  const readSens = (v) => (typeof v === 'number' && v >= SENS.MIN && v <= SENS.MAX ? v : 1)
  // Une légende tient en 20 caractères (HOWTO.LABEL du noyau) : au-delà, une page qui ne passe pas par cleanHowto.
  const LABEL_MAX = 20
  const DPAD_DEAD = 0.16
  // Secteurs de la croix : 60° pour une direction franche, 30° pour une diagonale, sinon les diagonales partent toutes seules.
  const DPAD_CARDINAL_DEG = 30
  const END_EVENTS = ['pointerup', 'pointercancel', 'lostpointercapture']
  // NOTE 2026-11 : pointermove n'est livré qu'une fois par image, juste avant le dessin (8 ms d'attente en moyenne,
  // 16,7 au pire à 60 Hz) ; pointerrawupdate (Chrome, Android, contexte sécurisé) arrive dès que l'écran tactile parle.
  // Les deux sont écoutés : l'état ne part que s'il change, et seul pointermove écrit des styles, car le second peut
  // tomber 120 à 240 fois par seconde. Safari et Firefox n'ont que pointermove : rien ne change pour eux.
  const RAW = typeof window !== 'undefined' && 'onpointerrawupdate' in window
  const MOVE_EVENTS = RAW ? ['pointerrawupdate', 'pointermove'] : ['pointermove']

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }

  // Un navigateur refuse de vibrer tant que la page n'a reçu aucun appui, et l'écrit dans la console : on s'abstient.
  function buzz(ms) {
    const tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive
    if (tapped && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
  }

  function arrow(to) {
    const node = el('i', 'pad-arrow')
    node.dataset.to = to
    return node
  }

  function dirZone(kind) {
    const zone = el('div', 'pad-zone pad-zone--dir')
    zone.dataset.dir = kind
    return zone
  }

  // NOTE 2026-11 (PROTOCOL §15.5) : légende de la fiche du jeu (howto.pad), toujours écrite par textContent, car elle
  // vient d'un jeu. Sans légende pour cette commande (ou sans opts.labels), rien n'est ajouté : la lettre seule, comme avant.
  function legend(pad, name, parent) {
    const text = pad.labels && typeof pad.labels[name] === 'string' ? pad.labels[name].slice(0, LABEL_MAX) : ''
    if (!text) return null
    const node = el('span', 'pad-legend', text)
    parent.append(node)
    parent.classList.add('has-legend')
    return node
  }
  const light = (node, on) => { if (node) node.classList.toggle('is-on', Boolean(on)) }

  /* Chaque zone capture ses propres pointeurs : un pouce sur la croix n'est jamais confondu avec l'autre sur un bouton,
     et un doigt qui déborde de sa zone continue de la commander. « pad » est l'objet commun que fabrique mount. */

  // Suit tous les pointeurs d'une zone de direction : le dernier posé commande, et rend la main au précédent s'il est resté.
  // NOTE 2026-11 : le cadre de la cible (croix ou zone) est mesuré au posé du doigt, plus à chaque mouvement : relire
  // getBoundingClientRect force une mise en page qui retarde l'événement suivant (relâchement, autre pouce).
  function trackPointers(zone, target, pad, onChange) {
    // Aperçu (opts.preview) : aucun écouteur, la disposition n'est qu'un dessin.
    if (pad.preview) return
    const points = new Map()
    let rect = null
    const top = () => {
      let last = null
      for (const point of points.values()) last = point
      return last
    }
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      if (!pad.enabled) return
      zone.setPointerCapture(e.pointerId)
      rect = target.getBoundingClientRect()
      points.delete(e.pointerId)
      points.set(e.pointerId, { x: e.clientX, y: e.clientY })
      onChange(top(), rect)
    })
    const move = (e) => {
      const point = points.get(e.pointerId)
      if (!point) return
      point.x = e.clientX
      point.y = e.clientY
      if (point === top()) onChange(point, rect)
    }
    for (const type of MOVE_EVENTS) zone.addEventListener(type, move)
    const end = (e) => { if (points.delete(e.pointerId)) onChange(top(), rect) }
    for (const type of END_EVENTS) zone.addEventListener(type, end)
    pad.releasers.push(() => { points.clear(); onChange(null, rect) })
  }

  function keyButton(name, pad) {
    const key = el('button', 'pad-key', name.toUpperCase())
    key.type = 'button'
    key.dataset.key = name
    key.setAttribute('aria-label', 'Bouton ' + name.toUpperCase())
    const caption = legend(pad, name, key)
    if (caption) key.setAttribute('aria-label', 'Bouton ' + name.toUpperCase() + ' : ' + caption.textContent)
    if (pad.preview) return key
    const held = new Set()
    const sync = () => {
      const on = held.size > 0
      if (on === key.classList.contains('is-on')) return
      key.classList.toggle('is-on', on)
      light(caption, on)
      pad.key(name, on)
      if (on) buzz(PRESS_BUZZ_MS)
    }
    key.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      if (!pad.enabled) return
      key.setPointerCapture(e.pointerId)
      held.add(e.pointerId)
      sync()
    })
    const end = (e) => { if (held.delete(e.pointerId)) sync() }
    for (const type of END_EVENTS) key.addEventListener(type, end)
    pad.releasers.push(() => { held.clear(); sync() })
    return key
  }

  // alone : les boutons sont seuls sur la manette (tap, ab, abcd), sans croix ni joystick à côté.
  function keysZone(keys, pad, alone) {
    const zone = el('div', 'pad-zone pad-zone--keys')
    zone.dataset.count = String(keys.length)
    // NOTE 2026-11 (PROTOCOL §16.3) : seuls, deux boutons se posent côte à côte, A rose à gauche, B cyan à droite, un
    // pouce sur chacun.
    // NOTE 2026-12 (demande du propriétaire, corrigée le soir même) : à côté d'une direction, B, l'action secondaire
    // (finir son tour, pousser), reste en haut mais devient un petit bouton ; A, le bouton principal (poser un pétard),
    // reste en bas, là où repose le pouce, et prend quatre cinquièmes de la hauteur (controller.css, data-stack). La 2.10.0 avait
    // mis A en haut : le propriétaire veut le gros bouton en bas.
    const side = alone && keys === 'ab'
    if (side) zone.dataset.row = '1'
    else if (keys === 'ab') zone.dataset.stack = 'main'
    const order = keys === 'ab' && !side ? 'ba' : keys
    for (const name of order) zone.append(keyButton(name, pad))
    return zone
  }

  // Direction de la croix pour un point posé, en secteurs : { x, y } parmi -1, 0 et 1.
  function crossDirection(rect, point) {
    if (!point || !rect) return { x: 0, y: 0 }
    const dx = point.x - (rect.left + rect.width / 2)
    const dy = point.y - (rect.top + rect.height / 2)
    if (Math.hypot(dx, dy) < rect.width / 2 * DPAD_DEAD) return { x: 0, y: 0 }
    return sector(dx, dy)
  }

  // Secteurs de la croix pour un écart au centre, partagés avec le joystick d'un jeu à croix (opts.dirStyle 'stick').
  function sector(dx, dy) {
    const deg = Math.atan2(dy, dx) * 180 / Math.PI
    const reach = 90 - DPAD_CARDINAL_DEG
    const x = Math.abs(deg) < reach ? 1 : Math.abs(deg) > 180 - reach ? -1 : 0
    const y = deg > DPAD_CARDINAL_DEG && deg < 180 - DPAD_CARDINAL_DEG ? 1
      : deg < -DPAD_CARDINAL_DEG && deg > DPAD_CARDINAL_DEG - 180 ? -1 : 0
    return { x, y }
  }

  const DIR_ZONES = {
    dpad(pad) {
      const zone = dirZone('dpad')
      const cross = el('div', 'pad-cross')
      const arms = {}
      for (const name of ['up', 'down', 'left', 'right']) {
        arms[name] = el('div', 'pad-cross__arm')
        arms[name].dataset.arm = name
        arms[name].append(arrow(name))
        cross.append(arms[name])
      }
      cross.append(el('div', 'pad-cross__hub'))
      zone.append(cross)
      const caption = legend(pad, 'dpad', zone)

      let shown = '0,0'
      trackPointers(zone, cross, pad, (point, rect) => {
        const { x, y } = crossDirection(rect, point)
        if (x + ',' + y === shown) return
        shown = x + ',' + y
        arms.left.classList.toggle('is-on', x < 0)
        arms.right.classList.toggle('is-on', x > 0)
        arms.up.classList.toggle('is-on', y < 0)
        arms.down.classList.toggle('is-on', y > 0)
        light(caption, x || y)
        pad.dir(x * AXIS_MAX, y * AXIS_MAX)
        if (x || y) buzz(PRESS_BUZZ_MS)
      })
      return zone
    },

    lr(pad) {
      const zone = dirZone('lr')
      const sides = el('div', 'pad-lr')
      const left = el('div', 'pad-lr__side')
      const right = el('div', 'pad-lr__side')
      left.append(arrow('left'))
      right.append(arrow('right'))
      sides.append(left, right)
      zone.append(sides)
      const caption = legend(pad, 'lr', zone)

      let shown = 0
      trackPointers(zone, zone, pad, (point, rect) => {
        let x = 0
        if (point && rect) x = point.x < rect.left + rect.width / 2 ? -1 : 1
        if (x === shown) return
        shown = x
        left.classList.toggle('is-on', x < 0)
        right.classList.toggle('is-on', x > 0)
        light(caption, x)
        pad.dir(x * AXIS_MAX, 0)
        if (x) buzz(PRESS_BUZZ_MS)
      })
      return zone
    },

    // kind : la direction du jeu ('stick', ou 'dpad' et 'lr' pilotées au joystick par opts.dirStyle) ; la légende et
    // les valeurs envoyées suivent le jeu, pas le dessin.
    stick(pad, kind) {
      const zone = dirZone('stick')
      const base = el('div', 'pad-stick')
      const knob = el('div', 'pad-stick__knob')
      base.append(knob)
      zone.append(base, el('p', 'pad-zone__cap', 'Joystick'))
      const game = kind || 'stick'
      const caption = legend(pad, game, zone)
      if (pad.preview) return zone

      // Un seul pouce pilote le joystick ; la base naît sous lui, puis le suit s'il sort du rayon
      // pour qu'un demi-tour reste immédiat.
      let grip = null
      const placeBase = () => {
        base.style.left = grip.ox - grip.left + 'px'
        base.style.top = grip.oy - grip.top + 'px'
      }
      const drop = () => {
        grip = null
        base.classList.remove('is-on')
        base.style.left = ''
        base.style.top = ''
        knob.style.transform = ''
        light(caption, false)
        pad.dir(0, 0)
      }
      zone.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        if (grip || !pad.enabled) return
        zone.setPointerCapture(e.pointerId)
        const rect = zone.getBoundingClientRect()
        const base0 = Math.max(STICK_RADIUS.min, Math.min(STICK_RADIUS.max, Math.min(rect.width, rect.height) * STICK_RADIUS.share))
        const radius = pad.sens === 1 ? base0 : Math.max(SENS_REACH.min, Math.min(SENS_REACH.max, base0 / pad.sens))
        grip = { id: e.pointerId, ox: e.clientX, oy: e.clientY, radius, left: rect.left, top: rect.top }
        base.style.setProperty('--r', radius + 'px')
        placeBase()
        base.classList.add('is-on')
        light(caption, true)
        buzz(PRESS_BUZZ_MS)
      })
      // Calcul et envoi à chaque événement ; dessin (base et bouton) seulement sur pointermove, une fois par image.
      const steer = (e) => {
        if (!grip || e.pointerId !== grip.id) return
        let dx = e.clientX - grip.ox
        let dy = e.clientY - grip.oy
        const dist = Math.hypot(dx, dy)
        if (dist > grip.radius) {
          const excess = (dist - grip.radius) / dist
          grip.ox += dx * excess
          grip.oy += dy * excess
          dx = e.clientX - grip.ox
          dy = e.clientY - grip.oy
          grip.moved = true
        }
        if (e.type === 'pointermove') {
          // La base a pu suivre le pouce pendant un pointerrawupdate, qui ne dessine pas : elle se replace ici.
          if (grip.moved) placeBase()
          grip.moved = false
          knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'
        }
        const norm = Math.min(1, dist / grip.radius)
        // NOTE 2026-11 (v1.8) : un jeu à croix ou à gauche/droite attend -1, 0 ou 1 (SPEC §5) ; son joystick envoie donc
        // les secteurs de la croix, ou le seul signe de x, et jamais une position intermédiaire.
        if (game === 'dpad') {
          const to = norm < STICK_DEAD ? { x: 0, y: 0 } : sector(dx, dy)
          pad.dir(to.x * AXIS_MAX, to.y * AXIS_MAX)
          return
        }
        if (game === 'lr') {
          pad.dir(Math.abs(dx) < grip.radius * STICK_DEAD ? 0 : Math.sign(dx) * AXIS_MAX, 0)
          return
        }
        // Au-delà de la zone morte, la course est ré-étalée de 0 à 1 pour ne pas démarrer par un saut.
        const gain = norm < STICK_DEAD ? 0 : (norm - STICK_DEAD) / (1 - STICK_DEAD) / norm
        pad.dir(Math.round(dx / grip.radius * gain * AXIS_MAX), Math.round(dy / grip.radius * gain * AXIS_MAX))
      }
      for (const type of MOVE_EVENTS) zone.addEventListener(type, steer)
      const end = (e) => { if (grip && e.pointerId === grip.id) drop() }
      for (const type of END_EVENTS) zone.addEventListener(type, end)
      pad.releasers.push(() => { if (grip) drop() })
      return zone
    },
  }

  /* v1.8 (PROTOCOL §18.7) : opts.dirStyle 'keys' d'un jeu stick, quatre boutons séparés en losange. Toute la zone
     répond : un doigt sur un bouton donne sa direction ; ailleurs compte l'angle du doigt autour du centre du losange,
     en secteurs de la croix, si bien qu'un doigt entre deux boutons voisins donne leur diagonale (les deux s'allument ;
     le noyau la ramène sur le cercle du joystick) et qu'on glisse de l'un à l'autre sans lever le pouce.
     NOTE 2026-11 : le centre du losange ne compte que pour un doigt qui s'y pose ; un doigt déjà sorti du centre qui le
     traverse garde sa direction, sinon elle tomberait au neutre à chaque passage. */
  // NOTE 2026-12 (audit manette 6 et 12) : plus de lettre sous la flèche ; celle du bas, « B », se confondait avec le
  //   bouton B, et les lettres passaient sous les 14 px. La flèche dit le sens, l'aria-label le nomme.
  const DIR_KEYS = { up: [0, -1, 'Haut'], left: [-1, 0, 'Gauche'], right: [1, 0, 'Droite'], down: [0, 1, 'Bas'] }
  const inside = (r, p) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom
  function keysDir(pad) {
    const zone = dirZone('keys')
    const buttons = {}
    for (const name of Object.keys(DIR_KEYS)) {
      const node = el('div', 'pad-dkey')
      node.dataset.to = name
      node.setAttribute('aria-label', DIR_KEYS[name][2])
      node.append(arrow(name))
      buttons[name] = node
      zone.append(node)
    }
    const caption = legend(pad, 'stick', zone)
    let shown = '0,0'
    let frame = null
    let measured = null
    trackPointers(zone, zone, pad, (point, rect) => {
      // Boutons, centre et demi-écarts du losange se mesurent au posé du doigt (nouveau cadre), jamais à chaque
      // mouvement (cf. trackPointers) ; les demi-écarts ramènent un losange étiré par la zone à un losange régulier.
      if (rect && rect !== measured) {
        measured = rect
        const c = {}
        for (const name of Object.keys(buttons)) {
          const r = buttons[name].getBoundingClientRect()
          c[name] = { r, x: r.left + r.width / 2, y: r.top + r.height / 2 }
        }
        frame = {
          c, x: (c.left.x + c.right.x) / 2, y: (c.up.y + c.down.y) / 2,
          w: Math.max(1, (c.right.x - c.left.x) / 2), h: Math.max(1, (c.down.y - c.up.y) / 2),
          dead: Math.min(c.up.r.width, c.up.r.height) * 0.3,
        }
      }
      let to = { x: 0, y: 0 }
      if (point && frame) {
        const on = Object.keys(DIR_KEYS).find((name) => inside(frame.c[name].r, point))
        const dx = point.x - frame.x
        const dy = point.y - frame.y
        if (on) to = { x: DIR_KEYS[on][0], y: DIR_KEYS[on][1] }
        else if (Math.hypot(dx, dy) >= frame.dead) to = sector(dx / frame.w, dy / frame.h)
        else if (point.out) return
        // Marque posée sur le point que suit trackPointers : ce doigt a quitté le centre.
        if (to.x || to.y) point.out = true
      }
      const key = to.x + ',' + to.y
      if (key === shown) return
      shown = key
      buttons.left.classList.toggle('is-on', to.x < 0)
      buttons.right.classList.toggle('is-on', to.x > 0)
      buttons.up.classList.toggle('is-on', to.y < 0)
      buttons.down.classList.toggle('is-on', to.y > 0)
      light(caption, to.x || to.y)
      pad.dir(to.x * AXIS_MAX, to.y * AXIS_MAX)
      if (to.x || to.y) buzz(PRESS_BUZZ_MS)
    })
    return zone
  }

  const inputKey = (input) => [input.x, input.y].concat(KEY_NAMES.map((name) => (input[name] ? 1 : 0))).join(',')

  // NOTE 2026-11 : mount ajoute la classe pad-deck au conteneur (grille des zones, data-split pour croix + boutons)
  // et ne la retire pas : la manette la pose déjà elle-même. destroy vide le conteneur.
  // opts (PROTOCOL §15.5) : labels, légendes { dpad|stick|lr, a…d } ; preview, disposition inerte (écran hôte) ;
  // v1.8 : dirStyle, 'stick' ou 'keys' (la légende de la direction garde la clé du jeu : dpad, stick ou lr).
  function mount(container, layout, onInput, opts) {
    const shape = LAYOUTS[layout]
    if (!shape) throw new Error('ArcadianPad : disposition inconnue « ' + layout + ' »')
    const options = opts && typeof opts === 'object' ? opts : {}
    const preview = options.preview === true
    const input = { x: 0, y: 0, a: false, b: false, c: false, d: false }
    let reported = inputKey(input)
    const report = () => {
      const key = inputKey(input)
      if (key === reported) return
      reported = key
      if (!preview && typeof onInput === 'function') onInput(Object.assign({}, input))
    }
    const pad = {
      enabled: !preview,
      preview,
      labels: options.labels && typeof options.labels === 'object' ? options.labels : null,
      releasers: [],
      sens: readSens(options.sens),
      dir(x, y) { input.x = x; input.y = y; report() },
      key(name, on) { input[name] = on; report() },
    }
    const release = () => { for (const fn of pad.releasers) fn() }

    container.textContent = ''
    container.classList.add('pad-deck')
    container.classList.remove('is-off')
    container.dataset.layout = layout
    container.dataset.split = shape.dir && shape.keys ? '1' : '0'
    if (preview) container.dataset.preview = '1'
    else delete container.dataset.preview
    // v1.8 (§18.7) : le style choisi par le joueur ne vaut que pour une disposition qui a une direction ; inconnu, il est
    // ignoré. NOTE 2026-11 : les boutons d'une croix ou de lr sont la zone du jeu elle-même ; des boutons à part, qui
    // n'allumaient qu'une direction à la fois, faisaient perdre ses diagonales à la croix d'origine.
    const style = shape.dir && DIR_STYLES.includes(options.dirStyle) ? options.dirStyle : ''
    if (style) container.dataset.dirStyle = style
    else delete container.dataset.dirStyle
    if (style === 'keys' && shape.dir === 'stick') container.append(keysDir(pad))
    else if (shape.dir) container.append(DIR_ZONES[style === 'stick' ? 'stick' : shape.dir](pad, shape.dir))
    if (shape.keys) container.append(keysZone(shape.keys, pad, !shape.dir))

    return {
      setSens(f) { pad.sens = readSens(f) },
      setEnabled(on) {
        const enabled = Boolean(on)
        if (preview || enabled === pad.enabled) return
        if (!enabled) release()
        pad.enabled = enabled
        container.classList.toggle('is-off', !enabled)
      },
      destroy() {
        release()
        pad.enabled = false
        container.textContent = ''
        container.classList.remove('is-off')
        delete container.dataset.layout
        delete container.dataset.split
        delete container.dataset.preview
        delete container.dataset.dirStyle
      },
    }
  }

  // Entrée analogique (cadence du joystick, PROTOCOL §4) : seulement le joystick d'un jeu stick ; ses boutons G, D, H, B
  // et le joystick d'un jeu à croix n'envoient que des valeurs franches.
  function analog(layout, dirStyle) {
    const shape = LAYOUTS[layout]
    return Boolean(shape && shape.dir === 'stick' && dirStyle !== 'keys')
  }

  globalThis.ArcadianPad = Object.freeze({ LAYOUTS, DIR_STYLES, mount, analog })
})()
