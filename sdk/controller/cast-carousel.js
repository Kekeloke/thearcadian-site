/* Arcadian — choix du perso au téléphone : deux carrousels, puis « Choisi » (PROTOCOL §28.12, avenant « carrousel » du
   2026-12-15, AVENANT-CARROUSEL.md §1 et §7). Composant autonome, sans dépendance : controller.js lui passe les
   persos, les couleurs, qui tient quoi et les images, et reçoit en retour le survol (pick look), le choix (pick
   cast) et le pseudo (name). Il ne parle jamais au relais : la manette garde sendPick, son débit et ses gardes.

   Trois états, aux mêmes places pour que rien ne saute de l'un à l'autre : `shape` (on fait défiler les persos),
   `color` (les huit couleurs sur le perso validé), `done` (« Choisi »), plus `name` (le champ du pseudo, à la
   place du carrousel). Aucun bouton ni pastille de choix à côté du perso : seulement le glisser du doigt et les
   chevrons du carrousel (décision du propriétaire, 2026-12-15). */
;(function () {
  'use strict'

  // Cran au relâcher : 18 % de la largeur de la zone, ou un geste vif (px/ms) ; en deçà, le perso revient.
  const SWIPE_SHARE = 0.18
  const SWIPE_SPEED = 0.35
  // Un doigt immobile à quelques pixels près est un toucher, pas un glisser.
  const TAP_SLOP = 6
  // Survol : 8 envois par seconde au plus, la dernière valeur seulement (avenant §2.2 ; le relais en admet 10).
  const LOOK_GAP_MS = 125
  // Même attente que castBusy de controller.js : une réservation à la fois, 1,5 s au plus.
  const BUSY_MS = 1500
  const REFUSED_MS = 3000
  // Sans data.pre qui confirme en 3 s, le renommage a été avalé par le débit du relais (un par seconde).
  const RENAME_MS = 3000
  const NAME_MAX = 12
  const SLIDE_MS = 180
  const COLORS = 8
  const BAD_NAME = 'Ce pseudo n’est pas accepté. Essaies-en un autre (1 à 12 caractères).'

  function put(parent, tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    if (parent) parent.appendChild(node)
    return node
  }

  function button(parent, cls, text) {
    const b = put(parent, 'button', cls, text)
    b.type = 'button'
    return b
  }

  // Même normalisation que readName du relais, sans la liste des mots refusés (elle vit au serveur) : la manette
  // reconnaît ainsi son pseudo dans data.pre.names et borne ce qu'elle envoie (avenant §7.3).
  function normName(raw) {
    let t = String(raw == null ? '' : raw)
    if (t.normalize) t = t.normalize('NFKC')
    return t.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase()
  }

  const nameLength = (t) => Array.from(t).length
  const wrap = (i, n) => ((i % n) + n) % n
  const isField = (t) => Boolean(t && t.closest && t.closest('input, textarea, select, [contenteditable]'))
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // Un téléphone tenu debout reste en colonne même quand le clavier rétrécit la page (F4) : on lit l'écran, pas la page.
  const phonePortrait = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
    && !matchMedia('(any-pointer: fine)').matches && screen.height > screen.width

  function mount(host, opts) {
    const n = opts.shapes.length
    const shapeName = (s) => opts.shapes[s].name
    const colorName = (c) => opts.colors[c].name
    const pairName = (s, c, sep) => shapeName(s) + sep + colorName(c)
    const takenBy = (s, c) => (opts.taken ? opts.taken(s, c) : null) || null
    const ui = {
      stage: 'shape', s: 0, c: 0, shown: new Map(), mine: null, can: true, place: opts.place || 0,
      name: normName(opts.name), canRename: Boolean(opts.onRename), touched: false,
      pending: null, pendTimer: 0, refused: '', refTimer: 0, live: '',
      before: 'shape', rename: null, renameTimer: 0, nameMsg: '', lay: '', drag: null,
      look: { sent: -1, want: -1, at: 0, timer: 0 }, alive: true,
    }

    // Construit une fois ; ensuite seuls textes, attributs et adresses changent (F1 : le champ du pseudo n'est jamais
    // recréé ni déplacé, et rien au-dessus de lui ne change de taille).
    const root = put(host, 'div', 'cc')
    const head = put(root, 'div', 'cc__head')
    const title = put(head, 'p', 'cc__title')
    const chip = button(head, 'cc__chip')
    const chipText = put(chip, 'span', 'cc__chip-name')
    put(chip, 'span', 'cc__chip-pen', '✎').setAttribute('aria-hidden', 'true')
    const main = put(root, 'div', 'cc__main')
    const stage = put(main, 'div', 'cc__stage')
    stage.setAttribute('role', 'group')
    stage.setAttribute('aria-roledescription', 'carrousel')
    const prev = button(stage, 'cc__prev', '‹')
    const track = put(stage, 'div', 'cc__track')
    const face = put(track, 'div', 'cc__face')
    face.setAttribute('role', 'img')
    const bob = put(face, 'div', 'cc__bob')
    const token = put(bob, 'span', 'cc__token')
    token.setAttribute('aria-hidden', 'true')
    const img = put(bob, 'img', 'cc__img')
    img.alt = ''
    img.draggable = false
    put(face, 'span', 'cc__veil').setAttribute('aria-hidden', 'true')
    const next = button(stage, 'cc__next', '›')
    // Champ du pseudo (§7.2) : à la place du carrousel, avec son libellé visible et une ligne de message réservée.
    const form = put(main, 'div', 'cc__form')
    form.hidden = true
    const fieldId = 'cc-name-' + Math.random().toString(36).slice(2, 8)
    const label = put(form, 'label', 'cc__label', 'Ton pseudo')
    label.htmlFor = fieldId
    const field = put(form, 'input', 'cc__input')
    Object.assign(field, { id: fieldId, type: 'text', maxLength: NAME_MAX, spellcheck: false, autocomplete: 'nickname' })
    field.setAttribute('autocapitalize', 'characters')
    field.setAttribute('enterkeyhint', 'done')
    const msg = put(form, 'p', 'cc__msg')
    const side = put(root, 'div', 'cc__side')
    const nameLine = put(side, 'p', 'cc__name')
    const stateLine = put(side, 'p', 'cc__state')
    const dots = put(side, 'div', 'cc__dots')
    dots.setAttribute('aria-hidden', 'true')
    const act = put(side, 'div', 'cc__act')
    const back = button(act, 'btn cc__back')
    const ok = button(act, 'btn btn--primary cc__ok')
    const live = put(root, 'p', 'cc__live')
    live.setAttribute('role', 'status')
    live.setAttribute('aria-live', 'polite')
    // Les points ne sont jamais cliquables ni colorés (ce ne sont pas des pastilles) : 8 au plus, n ou 8 visibles.
    const dot = []
    for (let i = 0; i < Math.max(n, COLORS); i++) dot.push(put(dots, 'span', 'cc__dot'))

    /* Couleur de présentation d'un perso (avenant §1.3) : celle de sa paire ; sinon celle déjà montrée tant
       qu'elle reste libre (rien ne change de teinte pendant qu'on regarde) ; sinon la couleur libre la moins portée
       par les autres, à égalité le plus petit rang, comme castFill à l'hôte. -1 : perso sans couleur libre. */
    function worn() {
      const count = new Array(COLORS).fill(0)
      for (let s = 0; s < n; s++) for (let c = 0; c < COLORS; c++) if (takenBy(s, c)) count[c]++
      return count
    }

    function present(s, count) {
      if (ui.mine !== null && (ui.mine & 7) === s) return ui.mine >> 3
      const kept = ui.shown.get(s)
      if (kept !== undefined && !takenBy(s, kept)) return kept
      let best = -1
      for (let c = 0; c < COLORS; c++) {
        if (takenBy(s, c)) continue
        if (best < 0 || count[c] < count[best]) best = c
      }
      if (best >= 0) ui.shown.set(s, best)
      return best
    }

    const full = (s) => present(s, worn()) < 0

    // Départ (§1.3) : son perso s'il a une paire, sinon (place − 1) mod n en sautant les pleines, pour que les
    // cartes de l'écran ne commencent pas toutes sur le même perso.
    function startAt() {
      if (ui.mine !== null) {
        ui.s = ui.mine & 7
        return
      }
      const at = wrap((ui.place || 1) - 1, n)
      ui.s = at
      for (let k = 0; k < n; k++) {
        if (!full(wrap(at + k, n))) {
          ui.s = wrap(at + k, n)
          return
        }
      }
    }

    /* Survol (pick look, avenant §2.1) : -1 rien, c × 8 + s au carrousel des persos, 64 + c × 8 + s à celui des
       couleurs. Envoyé au cran, jamais pendant le glissement, jamais deux fois la même valeur ; une rafale de crans ne
       part qu'une fois par 125 ms, avec la dernière valeur. Pendant le renommage, l'écran garde le dernier survol. */
    function lookValue() {
      if (ui.stage === 'shape') {
        const c = present(ui.s, worn())
        return c < 0 ? -1 : c * 8 + ui.s
      }
      if (ui.stage === 'color') return 64 + ui.c * 8 + ui.s
      return -1
    }

    function lookFlush() {
      const L = ui.look
      clearTimeout(L.timer)
      L.timer = 0
      if (L.want === L.sent || !opts.onLook) return
      L.sent = L.want
      L.at = Date.now()
      const v = L.want
      const pair = v < 0 ? -1 : v & 63
      opts.onLook(pair < 0 ? -1 : pair & 7, pair < 0 ? -1 : pair >> 3, v < 0 ? 'none' : v >= 64 ? 'color' : 'shape', v)
    }

    function lookSoon() {
      if (ui.stage === 'name') return
      const L = ui.look
      L.want = lookValue()
      if (L.want === L.sent) {
        clearTimeout(L.timer)
        L.timer = 0
        return
      }
      const wait = LOOK_GAP_MS - (Date.now() - L.at)
      if (wait <= 0) lookFlush()
      else if (!L.timer) L.timer = setTimeout(lookFlush, wait)
    }

    // Images : la manette demande à l'appelant l'adresse de la paire ('' : jeu sans avatars, jeton nommé à la place).
    const preloaded = new Set()
    function preload(s, c) {
      const url = opts.img ? opts.img(s, c) : ''
      if (!url || preloaded.has(url)) return
      preloaded.add(url)
      new Image().src = url
    }

    function paintFace(s, c, how) {
      const hex = c >= 0 ? opts.colors[c].hex : ''
      face.style.setProperty('--cc-col', hex || 'var(--muted)')
      face.dataset.how = how
      token.textContent = Array.from(shapeName(s))[0] || '?'
      const url = opts.img ? opts.img(s, c >= 0 ? c : 0) : ''
      if (!url) {
        img.removeAttribute('src')
        face.dataset.art = ''
        return
      }
      face.dataset.art = 'on'
      if (img.getAttribute('src') !== url) {
        img.onerror = () => { face.dataset.art = '' }
        img.src = url
      }
    }

    // Texte d'état, à une ligne de hauteur réservée ; le texte entier va aussi dans aria-label (ellipse à l'écran).
    function setState(text, tone) {
      stateLine.textContent = text
      stateLine.dataset.tone = tone || ''
      if (text) stateLine.setAttribute('aria-label', text)
      else stateLine.removeAttribute('aria-label')
    }

    function setDots(count, at, crossed) {
      dot.forEach((d, i) => {
        d.hidden = i >= count
        d.dataset.on = i === at ? 'on' : ''
        d.dataset.off = crossed(i) ? 'on' : ''
      })
    }

    function setButton(b, text, on, shown) {
      b.textContent = text
      b.setAttribute('aria-disabled', on ? 'false' : 'true')
      b.hidden = shown === false
    }

    // Couleurs portées par d'autres sur d'autres persos (permis, contrat §2.3) : « aussi porté par TOM ».
    function alsoWorn(s, c) {
      const who = []
      for (let k = 0; k < n; k++) if (k !== s && takenBy(k, c)) who.push(takenBy(k, c))
      return who.length === 0 ? '' : who.length === 1 ? 'par ' + who[0] : 'par ' + who.length + ' joueurs'
    }

    function render() {
      if (!ui.alive) return
      if (ui.stage === 'done' && ui.mine === null && !ui.pending) {
        ui.stage = 'shape'
        startAt()
      }
      root.dataset.stage = ui.stage
      const naming = ui.stage === 'name'
      // F1 : pendant la saisie, rien au-dessus du champ ne change (ni titre, ni puce) ; seul le message dessous vit.
      if (!naming) {
        chipText.textContent = ui.name || 'Pseudo'
        chip.setAttribute('aria-label', 'Changer de pseudo, actuellement ' + (ui.name || 'sans pseudo'))
        chip.style.visibility = ui.canRename ? '' : 'hidden'
        chip.tabIndex = ui.canRename ? 0 : -1
      }
      stage.hidden = naming
      form.hidden = !naming
      live.textContent = ui.live
      if (naming) {
        msg.textContent = ui.nameMsg
        setButton(back, 'Annuler', true)
        setButton(ok, ui.rename ? 'Un instant…' : 'OK', !ui.rename)
        return
      }
      const count = worn()
      const busy = Boolean(ui.pending)
      if (ui.stage === 'shape') {
        const s = ui.s
        const c = present(s, count)
        title.textContent = 'Choisis ton perso'
        stage.setAttribute('aria-label', 'Persos')
        prev.setAttribute('aria-label', 'Perso précédent')
        next.setAttribute('aria-label', 'Perso suivant')
        paintFace(s, c, c < 0 ? 'full' : 'free')
        face.setAttribute('aria-label', shapeName(s) + ', perso ' + (s + 1) + ' sur ' + n
          + (c < 0 ? ', plus de couleur libre' : ', montré en ' + colorName(c)))
        nameLine.textContent = shapeName(s)
        setState(c < 0 ? 'Plus de couleur libre pour ' + shapeName(s) : ui.mine !== null && (ui.mine & 7) === s ? 'Ton perso' : '',
          c < 0 ? 'off' : '')
        setDots(n, s, full)
        setButton(back, 'Garder le mien', true, ui.mine !== null)
        setButton(ok, 'Valider', c >= 0 && ui.can)
        for (let k = 0; k < n; k++) preload(k, present(k, count))
      } else {
        const s = ui.stage === 'done' ? ui.mine & 7 : ui.s
        const c = ui.stage === 'done' ? ui.mine >> 3 : ui.c
        const by = ui.stage === 'done' ? null : takenBy(s, c)
        const v = c * 8 + s
        paintFace(s, c, by ? 'taken' : 'free')
        nameLine.textContent = pairName(s, c, ' · ')
        prev.setAttribute('aria-label', 'Couleur précédente')
        next.setAttribute('aria-label', 'Couleur suivante')
        if (ui.stage === 'done') {
          title.textContent = 'Ton perso'
          stage.setAttribute('aria-label', 'Ton perso')
          face.setAttribute('aria-label', pairName(s, c, ', ') + ', choisi')
          setState('✓ Choisi', 'ok')
          setDots(0, -1, () => false)
          setButton(back, '', false, false)
          setButton(ok, 'Changer', ui.can)
        } else {
          title.textContent = 'Choisis ta couleur'
          stage.setAttribute('aria-label', 'Couleurs de ' + shapeName(s))
          face.setAttribute('aria-label', pairName(s, c, ', ') + ', couleur ' + (c + 1) + ' sur ' + COLORS
            + (by ? ', pris par ' + by : ui.mine === v ? ', ton perso' : ', libre'))
          const also = by ? '' : alsoWorn(s, c)
          setState(busy && ui.pending.v === v ? 'Un instant…' : ui.refused ? ui.refused : by ? 'Pris par ' + by
            : ui.mine === v ? 'Ton perso actuel' : also ? colorName(c) + ' : aussi porté ' + also : '',
          ui.refused && !busy ? 'bad' : by ? 'off' : '')
          setDots(COLORS, c, (k) => Boolean(takenBy(s, k)))
          setButton(back, 'Retour', true)
          setButton(ok, 'Valider', !by && !busy && ui.can)
          for (let k = 0; k < COLORS; k++) preload(s, k)
        }
      }
      root.dataset.busy = busy ? 'on' : ''
    }

    // Glissement de 180 ms dans le sens du défilement (transform et opacity seuls) ; sec si le mouvement est réduit.
    function slideIn(dir) {
      face.style.transition = 'none'
      if (reduced() || !dir) {
        face.style.transform = ''
        face.style.opacity = ''
        return
      }
      face.style.transform = 'translateX(' + (dir * 38) + '%)'
      face.style.opacity = '0'
      void face.offsetWidth
      face.style.transition = 'transform ' + SLIDE_MS + 'ms ease-out, opacity ' + SLIDE_MS + 'ms ease-out'
      face.style.transform = ''
      face.style.opacity = ''
    }

    function step(dir) {
      if (ui.stage === 'shape') ui.s = wrap(ui.s + dir, n)
      else if (ui.stage === 'color' && !ui.pending) {
        ui.c = wrap(ui.c + dir, COLORS)
        ui.refused = ''
      } else return
      ui.touched = true
      render()
      slideIn(dir)
      lookSoon()
    }

    function go(stageName) {
      ui.stage = stageName
      ui.refused = ''
      render()
      slideIn(0)
      lookSoon()
    }

    // Petit saut du perso à l'arrivée dans « Choisi » (animation sur l'image, le glissement garde le transform du cadre).
    function hop() {
      bob.classList.remove('is-hop')
      void bob.offsetWidth
      bob.classList.add('is-hop')
    }

    function validate() {
      if (ok.getAttribute('aria-disabled') === 'true') return
      if (ui.stage === 'shape') {
        const c = present(ui.s, worn())
        if (c < 0) return
        ui.c = c
        go('color')
      } else if (ui.stage === 'color') {
        const v = ui.c * 8 + ui.s
        if (ui.mine === v) {
          go('done')
          hop()
          return
        }
        if (ui.pending || takenBy(ui.s, ui.c) || !opts.onPick || opts.onPick(ui.s, ui.c, v) === false) return
        ui.pending = { v, at: Date.now() }
        ui.refused = ''
        clearTimeout(ui.pendTimer)
        // Sans réponse de l'hôte en 1,5 s, on rend la main (même règle que castBusy) : le joueur peut revalider.
        ui.pendTimer = setTimeout(() => {
          ui.pending = null
          render()
        }, BUSY_MS + 60)
        if (opts.buzz) opts.buzz('pick')
        render()
      } else if (ui.stage === 'done') {
        ui.s = ui.mine & 7
        go('shape')
      } else if (ui.stage === 'name') renameSend()
    }

    // Retour : (b) → (a) sans rien rendre ; (a) avec une paire → « Choisi » ; sinon, à l'appelant (fermer la feuille).
    function goBack() {
      if (ui.stage === 'color' && !ui.pending) go('shape')
      else if (ui.stage === 'shape' && ui.mine !== null) {
        go('done')
        hop()
      } else if (ui.stage === 'name') renameCancel()
      else if (opts.onClose) opts.onClose()
    }

    function refuse(by) {
      clearTimeout(ui.refTimer)
      ui.refused = 'Pris juste avant toi par ' + by
      ui.live = ui.refused + '.'
      ui.refTimer = setTimeout(() => {
        ui.refused = ''
        render()
      }, REFUSED_MS)
      if (opts.buzz) opts.buzz('refuse')
    }

    /* Pseudo (avenant §7) : la puce ouvre le champ ; F2, le focus n'est donné que dans le gestionnaire de ce toucher,
       de façon synchrone (le clavier s'ouvre), jamais à un message du relais, un refus ou une minuterie. */
    function renameOpen() {
      if (!ui.canRename || ui.stage === 'name') return
      ui.before = ui.stage
      ui.stage = 'name'
      ui.nameMsg = ''
      field.value = ui.name
      render()
      field.focus()
      field.select()
    }

    function renameClose(said) {
      clearTimeout(ui.renameTimer)
      ui.rename = null
      ui.nameMsg = ''
      if (document.activeElement === field) field.blur()
      ui.stage = ui.before === 'done' && ui.mine === null ? 'shape' : ui.before
      if (said) ui.live = said
      render()
      lookSoon()
    }

    const renameCancel = () => renameClose('')

    function renameSend() {
      if (ui.rename) return
      const t = normName(field.value)
      if (t === ui.name) {
        renameClose('')
        return
      }
      if (nameLength(t) < 1 || nameLength(t) > NAME_MAX) {
        ui.nameMsg = BAD_NAME
        render()
        return
      }
      if (opts.onRename(t) === false) return
      ui.rename = { name: t, at: Date.now() }
      clearTimeout(ui.renameTimer)
      ui.renameTimer = setTimeout(() => {
        ui.rename = null
        ui.nameMsg = 'Pas de réponse, réessaie.'
        render()
      }, RENAME_MS)
      render()
    }

    // Doublon permis (B6 : le numéro de place distingue) : on prévient pendant la frappe, sans bloquer.
    field.addEventListener('input', () => {
      const t = normName(field.value)
      ui.nameMsg = t && t !== ui.name && opts.nameUsed && opts.nameUsed(t)
        ? 'Un autre joueur s’appelle déjà ' + t + ' : le numéro de place vous distingue.' : ''
      msg.textContent = ui.nameMsg
    })
    field.addEventListener('keydown', (e) => {
      if (e.isComposing) return
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (e.key === 'Enter') renameSend()
        else renameCancel()
      }
    })
    // F3 : appui long (menu Coller, loupe) et double toucher restent au champ, avant les écouteurs du document.
    for (const type of ['contextmenu', 'dblclick', 'touchmove']) field.addEventListener(type, (e) => e.stopPropagation())
    // F5 : le champ actif reste au-dessus du clavier, là où le navigateur ne redimensionne pas la page.
    const reveal = () => {
      if (document.activeElement === field && field.scrollIntoView) field.scrollIntoView({ block: 'center' })
    }
    field.addEventListener('focusin', reveal)
    const vv = window.visualViewport
    if (vv) vv.addEventListener('resize', reveal)

    chip.addEventListener('click', renameOpen)
    prev.addEventListener('click', () => step(-1))
    next.addEventListener('click', () => step(1))
    ok.addEventListener('click', validate)
    back.addEventListener('click', () => {
      if (!back.hidden) goBack()
    })

    /* Glisser (avenant §1.2) : le perso suit le doigt, cran au relâcher au-delà de 18 % de la zone ou d'un geste vif.
       La zone porte touch-action: none et capture le pointeur ; rien d'autre de la page n'annule de geste. */
    track.addEventListener('pointerdown', (e) => {
      if ((ui.stage !== 'shape' && ui.stage !== 'color') || ui.pending || (e.button !== undefined && e.button > 0)) return
      ui.drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp, lx: e.clientX, lt: e.timeStamp, v: 0 }
      // NOTE 2026-12 : un pointeur déjà relâché (événement de synthèse, doigt levé entre-temps) fait lever NotFoundError ;
      //   le glisser marche alors sans capture.
      try { if (track.setPointerCapture) track.setPointerCapture(e.pointerId) } catch (err) { /* voir ci-dessus */ }
      face.style.transition = 'none'
    })
    track.addEventListener('pointermove', (e) => {
      const d = ui.drag
      if (!d || d.id !== e.pointerId) return
      const dt = e.timeStamp - d.lt
      if (dt > 0) d.v = (e.clientX - d.lx) / dt
      d.lx = e.clientX
      d.lt = e.timeStamp
      const dx = e.clientX - d.x
      face.style.transform = 'translateX(' + dx + 'px)'
      face.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / Math.max(1, track.clientWidth)))
    })
    const dragEnd = (e, cancel) => {
      const d = ui.drag
      if (!d || d.id !== e.pointerId) return
      ui.drag = null
      const dx = e.clientX - d.x
      // Vitesse des derniers mouvements seulement : un doigt qui s'arrête avant de lever ne lance pas de cran.
      const fresh = e.timeStamp - d.lt < 80 ? d.v : 0
      const far = Math.abs(dx) > SWIPE_SHARE * track.clientWidth
      const quick = Math.abs(dx) > TAP_SLOP && Math.abs(fresh) > SWIPE_SPEED
      if (!cancel && (far || quick)) {
        step(dx < 0 ? 1 : -1)
        return
      }
      face.style.transition = reduced() ? 'none' : 'transform ' + SLIDE_MS + 'ms ease-out, opacity ' + SLIDE_MS + 'ms ease-out'
      face.style.transform = ''
      face.style.opacity = ''
    }
    track.addEventListener('pointerup', (e) => dragEnd(e, false))
    track.addEventListener('pointercancel', (e) => dragEnd(e, true))

    /* Clavier (avenant §4) : ← → un cran ; A, Espace, Entrée valident (« Changer » une fois choisi) ; Échap et Retour
       arrière reviennent. Jamais dans un champ ni pendant une composition ; une touche déjà prise est laissée. Écoute en
       capture, pour passer avant l'Échap de controller.js qui ferme toute feuille (il doit lire e.defaultPrevented). */
    // Carrousel à l'écran : aucun ancêtre caché (classe ou attribut, display none). NOTE 2026-12 : offsetParent ne sert
    //   pas, il vaut null dans une boîte fixe et dans un DOM sans mise en page (jsdom des suites), où plus rien ne répondait.
    function shown() {
      for (let node = root; node; node = node.parentElement) {
        if (node.hidden || getComputedStyle(node).display === 'none') return false
      }
      return root.isConnected
    }

    function onKey(e) {
      if (!root.isConnected) {
        destroy()
        return
      }
      if (opts.keys === false || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
      if (isField(e.target) || ui.stage === 'name' || !shown()) return
      const k = e.key
      // NOTE 2026-12 (PROTOCOL §29.2, D7) : Q et D parcourent comme ← et →, lus par la lettre imprimée (e.key), jamais par la position de la touche.
      const dir = k === 'ArrowLeft' || k === 'q' || k === 'Q' ? -1 : k === 'ArrowRight' || k === 'd' || k === 'D' ? 1 : 0
      let used = true
      if (dir) {
        if (ui.stage === 'done') used = false
        else step(dir)
      } else if (k === 'Enter' || k === ' ' || k === 'a' || k === 'A') {
        // Entrée sur un bouton de la page (puce, Valider) : le clic du bouton suffit, pas deux actions.
        if (e.target && e.target.closest && e.target.closest('button') && k !== 'a' && k !== 'A') return
        validate()
      } else if (k === 'Escape' || k === 'Backspace') {
        if (ui.stage === 'done' && !opts.onClose) used = false
        else goBack()
      } else used = false
      if (used) e.preventDefault()
    }
    document.addEventListener('keydown', onKey, true)

    /* Disposition (avenant §1.6, F4) : deux colonnes quand la boîte est nettement plus large que haute ; un téléphone
       tenu debout reste en colonne, et la disposition est figée pendant la saisie (le clavier rétrécit la page).
       NOTE 2026-12 : la moitié d'un pliant suit sa boîte, pas l'écran : la moitié basse d'un livre ouvert debout est
       couchée (643 × 306 mesurés dans la démo), et en colonne le perso n'y aurait que 88 px. */
    function layout() {
      if (!ui.alive || ui.stage === 'name' || isField(document.activeElement)) return
      const w = root.clientWidth
      const h = root.clientHeight
      const folded = Boolean(root.closest('[data-fold="bottom"], [data-fold="left"], [data-fold="right"]'))
      const lay = (!folded && phonePortrait()) || !(w > h * 1.25) ? 'col' : 'row'
      if (lay !== ui.lay) root.dataset.lay = ui.lay = lay
      root.dataset.fold = folded ? 'on' : ''
    }
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null
    if (ro) ro.observe(root)
    else window.addEventListener('resize', layout)

    /* État venu de la manette, à chaque data.pre (ou data.cast) : mine (paire 0 à 63 ou null), can (canCast), name
       (pseudo tel que data.pre.names le dit), place (numéro de place, pour le départ), canRename (lobby et over).
       C'est ici que se lisent la confirmation et le refus d'une réservation, et la confirmation d'un renommage. */
    function update(st) {
      if (!ui.alive) return
      st = st || {}
      if (st.can !== undefined) ui.can = Boolean(st.can)
      if (st.canRename !== undefined) ui.canRename = Boolean(st.canRename) && Boolean(opts.onRename)
      if (st.place !== undefined && st.place !== ui.place) {
        ui.place = st.place
        if (!ui.touched && ui.mine === null && ui.stage === 'shape') startAt()
      }
      if (st.mine !== undefined) {
        const was = ui.mine
        ui.mine = Number.isInteger(st.mine) ? st.mine : null
        const p = ui.pending
        if (p && ui.mine === p.v) {
          clearTimeout(ui.pendTimer)
          ui.pending = null
          ui.live = 'Tu es ' + pairName(p.v & 7, p.v >> 3, ', ') + '.'
          if (ui.stage === 'color') {
            go('done')
            hop()
          }
        } else if (p && takenBy(p.v & 7, p.v >> 3)) {
          clearTimeout(ui.pendTimer)
          ui.pending = null
          refuse(takenBy(p.v & 7, p.v >> 3))
        } else if (was === null && ui.mine !== null && ui.stage === 'shape' && !ui.touched) {
          // Paire donnée par le SDK (castFill) ou reprise après une coupure : on montre « Choisi ».
          ui.stage = 'done'
        }
      }
      if (st.name !== undefined) {
        const t = normName(st.name)
        const r = ui.rename
        ui.name = t
        if (r && r.name === t && ui.stage === 'name') {
          if (opts.onRenamed) opts.onRenamed(t)
          renameClose('Ton pseudo : ' + t + '.')
          return
        }
      }
      if (ui.stage === 'name' && !ui.canRename) renameClose('')
      render()
      lookSoon()
    }

    // BAD_NAME du relais : seulement s'il répond à notre renommage (3 s) ; true dit à onRefused de garder le joueur.
    function renameRefused() {
      if (!ui.rename || Date.now() - ui.rename.at > RENAME_MS) return false
      clearTimeout(ui.renameTimer)
      ui.rename = null
      ui.nameMsg = BAD_NAME
      render()
      return true
    }

    // Étape quittée, feuille fermée : survol effacé à l'écran (-1, envoyé tout de suite), écouteurs et minuteries rendus.
    function destroy() {
      if (!ui.alive) return
      ui.alive = false
      document.removeEventListener('keydown', onKey, true)
      if (vv) vv.removeEventListener('resize', reveal)
      if (ro) ro.disconnect()
      else window.removeEventListener('resize', layout)
      for (const t of [ui.pendTimer, ui.refTimer, ui.renameTimer, ui.look.timer]) clearTimeout(t)
      ui.look.want = -1
      if (ui.look.sent !== -1) lookFlush()
      root.remove()
    }

    if (opts.mine !== undefined && Number.isInteger(opts.mine)) ui.mine = opts.mine
    if (opts.can !== undefined) ui.can = Boolean(opts.can)
    if (opts.canRename !== undefined) ui.canRename = Boolean(opts.canRename) && Boolean(opts.onRename)
    startAt()
    if (ui.mine !== null) ui.stage = 'done'
    render()
    layout()
    lookSoon()
    return { update, renameRefused, destroy, el: root, stage: () => ui.stage }
  }

  globalThis.CastCarousel = { mount, normName }
})()
