/* Arcadian — choix du Skin au téléphone : deux carrousels, puis « Choisi » (PROTOCOL §28.12, avenant « carrousel » du
   2026-12-15, AVENANT-CARROUSEL.md §1 et §7). Composant autonome, sans dépendance : controller.js lui passe les
   persos, les couleurs, qui tient quoi et les images, et reçoit en retour le survol (pick look), le choix (pick
   cast) et le pseudo (name). Il ne parle jamais au relais : la manette garde sendPick, son débit et ses gardes.

   Trois états, aux mêmes places pour que rien ne saute de l'un à l'autre : `shape` (on fait défiler les persos),
   `color` (les huit couleurs sur le perso validé), `done` (« Choisi »), plus `name` (le champ du pseudo, à la
   place du carrousel). Aucun bouton ni pastille de choix à côté du perso : seulement le glisser du doigt et les
   chevrons du carrousel (décision du propriétaire, 2026-12-15).

   NOTE 2026-12 (2.14.0, E52 et E53, PROTOCOL §87) : jeu à Skins (opts.skins). Chacun ne voit que les Skins de son compte
   (opts.owned), puis ses couleurs ; avec un seul Skin, il arrive droit aux couleurs. Rien ne se vend ici : l'achat est
   sur la page du compte (« chaque personne ne peut choisir qu'entre les Skins qu'elle a débloqués »). Sans opts.skins,
   rien ne change : c × 8 + s. */
;(function () {
  'use strict'

  // Cran au relâcher : 18 % de la largeur de la zone, ou un geste vif (px/ms) ; en deçà, le perso revient.
  const SWIPE_SHARE = 0.18
  const SWIPE_SPEED = 0.35
  // Deux colonnes (image, puis mots et boutons) à partir de cette largeur de boîte, en px.
  const ROW_MIN = 440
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
  // Mêmes délais que controller.js (PROTOCOL §71.4).
  const AGAIN_MS = [700, 2500, 7000]
  const BAD_NAME = 'Pseudo refusé : essaie-en un autre.'
  const MORE = 'D’autres Skins se débloquent sur ton compte.'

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
  // NOTE 2026-12-22 (2.13.2, D-320) : la forme vient du noyau (pseudoText), seule source avec le relais : un pseudo
  //   sans signe visible y devient vide et reçoit ici le même refus qu'un vide, sans attendre BAD_NAME.
  function normName(raw) {
    return globalThis.ArcadianKernel.pseudoText(raw).toUpperCase()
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
    const COLORS = opts.colors.length
    // Codage d'une paire : c × pas + s ; survol des couleurs : nombre de paires + paire (§28.6 bis, §87).
    const STRIDE = opts.stride || 8
    const PAIRS = opts.pairs || 64
    const pairOf = (c, s) => c * STRIDE + s
    const shapeOf = (v) => v % STRIDE
    const colorOf = (v) => Math.floor(v / STRIDE)
    const owned = (s) => !opts.skins || !opts.owned || opts.owned(s)
    // NOTE 2026-12 (2.14.0) : « mascotte », « perso » DEPRECATED dans tout texte visible, jeu à Skins ou non.
    const kind = 'Skin'
    // Rangs du carrousel, relus à chaque cran : un Skin acheté sur la page du compte y paraît sans recharger.
    const order = () => opts.shapes.map((_, i) => i).filter(owned)
    // Un seul Skin : un carrousel d'une entrée ne servirait à rien, on choisit seulement sa couleur.
    const alone = () => Boolean(opts.skins) && order().length === 1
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
      // Arrivé aux couleurs de lui-même (un seul Skin), sans un geste : le compte lu après coup rouvre le carrousel.
      straight: false,
    }

    // Construit une fois ; ensuite seuls textes, attributs et adresses changent (F1 : le champ du pseudo n'est jamais
    // recréé ni déplacé, et rien au-dessus de lui ne change de taille).
    const root = put(host, 'div', 'cc')
    const head = put(root, 'div', 'cc__head')
    // NOTE 2026-12 (2.13.3, E10) : ni « Choisis ton perso », ni « Bobine · Vert », ni « Choisi » : le propriétaire ne veut
    //   que le nom, le dessin dit le reste. Titres et couleur restent dans les aria-label. DEPRECATED 2026-12 : cc__title.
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
    const label = put(form, 'label', 'cc__label', 'Pseudo')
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
    const more = put(act, 'p', 'cc__more', MORE)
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
       par les autres, à égalité le plus petit rang, comme castFill à l'hôte. -1 : perso sans couleur libre.
       NOTE 2026-12-25 (D-463, PROTOCOL §87) : jeu à Skins (opts.tint) : chaque Skin dans sa couleur à lui, tant que
       personne ne la tient, sinon dans la première libre. En choisir une ne reteinte jamais les autres. */
    function worn() {
      const count = new Array(COLORS).fill(0)
      for (let s = 0; s < n; s++) for (let c = 0; c < COLORS; c++) if (takenBy(s, c)) count[c]++
      return count
    }

    function present(s, count) {
      if (ui.mine !== null && shapeOf(ui.mine) === s) return colorOf(ui.mine)
      if (opts.tint) return [opts.tint(s), ...opts.colors.keys()].find((c) => !takenBy(s, c)) ?? -1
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
        ui.s = shapeOf(ui.mine)
        return
      }
      // Jeu à Skins : le premier des siens, celui de son compte s'il est dit.
      if (opts.skins) {
        const wish = opts.prefer ? opts.prefer() : -1
        const mine = order()
        ui.s = [wish].concat(mine).find((s) => mine.includes(s) && !full(s)) ?? 0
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

    // Premier écran du choix : le carrousel des Skins, ou les couleurs du seul qu'il a.
    function begin() {
      startAt()
      ui.straight = alone()
      ui.stage = ui.straight ? 'color' : 'shape'
      if (ui.straight) ui.c = Math.max(0, present(ui.s, worn()))
    }

    // Skins du compte lus ou changés pendant qu'on regarde : rien ne reste sur un Skin qui n'est pas à lui.
    function follow() {
      if (!opts.skins || ui.pending) return
      if (ui.stage === 'shape' ? alone() || !owned(ui.s) : ui.stage === 'color' && (!owned(ui.s) || (ui.straight && !alone()))) begin()
      // Avant tout geste : la couleur du compte lue après coup, ou la première libre si un autre a pris celle proposée.
      else if (ui.straight) ui.c = Math.max(0, present(ui.s, worn()))
    }

    /* Survol (pick look, avenant §2.1) : -1 rien, la paire au carrousel des persos, PAIRS + la paire à celui des
       couleurs. Envoyé au cran, jamais pendant le glissement, jamais deux fois la même valeur ; une rafale de crans ne
       part qu'une fois par 125 ms, avec la dernière valeur. Pendant le renommage, l'écran garde le dernier survol. */
    function lookValue() {
      if (ui.stage === 'shape') {
        const c = present(ui.s, worn())
        return c < 0 ? -1 : pairOf(c, ui.s)
      }
      if (ui.stage === 'color') return PAIRS + pairOf(ui.c, ui.s)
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
      const pair = v < 0 ? -1 : v % PAIRS
      opts.onLook(pair < 0 ? -1 : shapeOf(pair), pair < 0 ? -1 : colorOf(pair), v < 0 ? 'none' : v >= PAIRS ? 'color' : 'shape', v)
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
      // NOTE 2026-12 (2.13.3, E1, PROTOCOL §71.4) : une image en échec repeinte à la même adresse cachait son jeton, et le
      //   perso n'était plus qu'un cadre vide. Le jeton reste tant qu'elle manque ; elle se redemande trois fois.
      if (img.getAttribute('src') === url) { face.dataset.art = img.dataset.lost ? '' : 'on'; return }
      let n = 0
      delete img.dataset.lost
      face.dataset.art = 'on'
      img.onload = () => { delete img.dataset.lost; if (img.getAttribute('src') === url) face.dataset.art = 'on' }
      img.onerror = () => {
        img.dataset.lost = '1'
        face.dataset.art = ''
        if (n < AGAIN_MS.length) setTimeout(() => { if (img.getAttribute('src') === url) img.setAttribute('src', url) }, AGAIN_MS[n++])
      }
      img.src = url
    }

    // Texte d'état, à une ligne de hauteur réservée ; le texte entier va aussi dans aria-label (ellipse à l'écran).
    function setState(text, tone, said) {
      stateLine.textContent = text
      stateLine.dataset.tone = tone || ''
      if (text) stateLine.setAttribute('aria-label', said || text)
      else stateLine.removeAttribute('aria-label')
    }

    function setDots(count, at, crossed) {
      dots.dataset.many = count > 12 ? 'on' : ''
      dot.forEach((d, i) => {
        d.hidden = i >= count
        d.dataset.on = i === at ? 'on' : ''
        d.dataset.off = i < count && crossed(i) ? 'on' : ''
      })
    }

    function setButton(b, text, on, shown) {
      b.textContent = text
      b.setAttribute('aria-disabled', on ? 'false' : 'true')
      b.hidden = shown === false
    }

    function render() {
      if (!ui.alive) return
      if (ui.stage === 'done' && ui.mine === null && !ui.pending) {
        begin()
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
      more.hidden = !(ui.stage === 'color' && alone() && ui.mine === null)
      if (ui.stage === 'shape') {
        const s = ui.s
        const c = present(s, count)
        const list = order()
        const at = list.indexOf(s)
        stage.setAttribute('aria-label', 'Choisis ton ' + kind)
        prev.setAttribute('aria-label', kind + ' précédent')
        next.setAttribute('aria-label', kind + ' suivant')
        paintFace(s, c, c < 0 ? 'full' : 'free')
        face.setAttribute('aria-label', shapeName(s) + ', ' + kind + ' ' + (at + 1) + ' sur ' + list.length
          + (c < 0 ? ', plus de couleur libre' : ', montré en ' + colorName(c)))
        nameLine.textContent = shapeName(s)
        setDots(list.length, at, (i) => present(list[i], count) < 0)
        setState(c < 0 ? 'Complet' : ui.mine !== null && shapeOf(ui.mine) === s ? '✓' : '',
          c < 0 ? 'off' : 'ok', c < 0 ? 'Plus de couleur libre pour ' + shapeName(s) : 'Ton ' + kind)
        setButton(back, 'Garder', true, ui.mine !== null)
        setButton(ok, 'Valider', c >= 0 && ui.can)
        // Toutes les images d'un coup pèseraient sur un forfait : les voisines seulement, trois de chaque côté.
        for (let k = -3; k <= 3; k++) { const x = list[wrap(at + k, list.length)]; preload(x, Math.max(0, present(x, count))) }
      } else {
        const s = ui.stage === 'done' ? shapeOf(ui.mine) : ui.s
        const c = ui.stage === 'done' ? colorOf(ui.mine) : ui.c
        const by = ui.stage === 'done' ? null : takenBy(s, c)
        const v = pairOf(c, s)
        paintFace(s, c, by ? 'taken' : 'free')
        nameLine.textContent = shapeName(s)
        prev.setAttribute('aria-label', 'Couleur précédente')
        next.setAttribute('aria-label', 'Couleur suivante')
        if (ui.stage === 'done') {
          stage.setAttribute('aria-label', 'Ton ' + kind)
          face.setAttribute('aria-label', pairName(s, c, ', ') + ', choisi')
          setState('✓', 'ok', 'Choisi')
          setDots(0, -1, () => false)
          // NOTE 2026-12 (2.14.1, D-444) : le choix s'écrit de lui-même au compte ; « Garder partout » est DEPRECATED 2026-12.
          setButton(back, '', false, false)
          setButton(ok, 'Changer', ui.can)
        } else {
          stage.setAttribute('aria-label', 'Choisis la couleur de ' + shapeName(s))
          face.setAttribute('aria-label', pairName(s, c, ', ') + ', couleur ' + (c + 1) + ' sur ' + COLORS
            + (by ? ', prise par ' + by : ui.mine === v ? ', ton ' + kind : ', libre'))
          setState(busy && ui.pending.v === v ? 'Un instant…' : ui.refused ? ui.refused : by ? 'Prise par ' + by
            : ui.mine === v ? '✓' : '',
          ui.refused && !busy ? 'bad' : by ? 'off' : ui.mine === v ? 'ok' : '', !busy && !ui.refused && !by && ui.mine === v ? 'Ton ' + kind : '')
          setDots(COLORS, c, (k) => Boolean(takenBy(s, k)))
          setButton(back, alone() ? 'Garder' : 'Retour', true, !alone() || ui.mine !== null)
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
      if (ui.stage === 'shape') {
        const list = order()
        ui.s = list[wrap(list.indexOf(ui.s) + dir, list.length)]
      } else if (ui.stage === 'color' && !ui.pending) {
        ui.c = wrap(ui.c + dir, COLORS)
        ui.refused = ''
      } else return
      ui.touched = true
      ui.straight = false
      render()
      slideIn(dir)
      lookSoon()
    }

    function go(stageName) {
      ui.stage = stageName
      ui.straight = false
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
        const v = pairOf(ui.c, ui.s)
        ui.straight = false
        if (ui.mine === v) {
          // La paire donnée d'office, validée à la main : c'est un choix, que le compte garde (D-444).
          if (opts.onSame) opts.onSame(v)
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
        ui.s = shapeOf(ui.mine)
        ui.c = colorOf(ui.mine)
        go(alone() ? 'color' : 'shape')
      } else if (ui.stage === 'name') renameSend()
    }

    // Retour : (b) → (a) sans rien rendre ; (a), ou (b) avec un seul Skin, avec une paire → « Choisi » ; sinon, à l'appelant
    // (fermer la feuille).
    function goBack() {
      const first = ui.stage === 'shape' || (ui.stage === 'color' && !ui.pending && alone())
      if (ui.stage === 'color' && !ui.pending && !alone()) go('shape')
      else if (first && ui.mine !== null) {
        go('done')
        hop()
      } else if (ui.stage === 'name') renameCancel()
      else if (opts.onClose) opts.onClose()
    }

    function refuse(by) {
      clearTimeout(ui.refTimer)
      ui.refused = 'Prise par ' + by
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
      if (t === ui.name || isTwin(ui.name, t)) {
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

    // Doublon permis (B6 : l'écran nomme le second « LUDO 2 ») : on prévient pendant la frappe, sans bloquer.
    field.addEventListener('input', () => {
      const t = normName(field.value)
      ui.nameMsg = t && t !== ui.name && !isTwin(ui.name, t) && opts.nameUsed && opts.nameUsed(t)
        ? 'Déjà un ' + t + ' ici.' : ''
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
    back.addEventListener('click', () => { if (!back.hidden) goBack() })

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
      // NOTE 2026-12 (2.13, PROTOCOL §38.1) : lettre par keyLetter du noyau, repli par la position sur un clavier non latin.
      const K = globalThis.ArcadianKernel
      const letter = K && typeof K.keyLetter === 'function' ? K.keyLetter(e.code, k) : String(k).toLowerCase()
      const dir = k === 'ArrowLeft' || letter === 'q' ? -1 : k === 'ArrowRight' || letter === 'd' ? 1 : 0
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
    // NOTE 2026-12-25 (D-478) : sous 440 px de large, jamais deux colonnes : une page raccourcie par la barre du navigateur
    //   (328 × 192) y donnait 68 px à « Valider ».
    function layout() {
      if (!ui.alive || ui.stage === 'name' || isField(document.activeElement)) return
      const w = root.clientWidth
      const h = root.clientHeight
      const folded = Boolean(root.closest('[data-fold="bottom"], [data-fold="left"], [data-fold="right"]'))
      const lay = (!folded && phonePortrait()) || w < ROW_MIN || !(w > h * 1.25) ? 'col' : 'row'
      if (lay !== ui.lay) root.dataset.lay = ui.lay = lay
      root.dataset.fold = folded ? 'on' : ''
    }
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null
    if (ro) ro.observe(root)
    else window.addEventListener('resize', layout)

    /* État venu de la manette, à chaque data.pre (ou data.cast) : mine (paire ou null), can (canCast), name
       (pseudo tel que data.pre.names le dit), place (numéro de place, pour le départ), canRename (lobby et over).
       C'est ici que se lisent la confirmation et le refus d'une réservation, et la confirmation d'un renommage. */
    function update(st) {
      if (!ui.alive) return
      st = st || {}
      if (st.can !== undefined) ui.can = Boolean(st.can)
      if (st.canRename !== undefined) ui.canRename = Boolean(st.canRename) && Boolean(opts.onRename)
      if (st.place !== undefined && st.place !== ui.place) {
        ui.place = st.place
        if (!ui.touched && ui.mine === null && (ui.stage === 'shape' || ui.straight)) begin()
      }
      if (st.mine !== undefined) {
        const was = ui.mine
        ui.mine = Number.isInteger(st.mine) ? st.mine : null
        const p = ui.pending
        if (p && ui.mine === p.v) {
          clearTimeout(ui.pendTimer)
          ui.pending = null
          ui.live = 'Tu es ' + pairName(shapeOf(p.v), colorOf(p.v), ', ') + '.'
          if (ui.stage === 'color') {
            go('done')
            hop()
          }
        } else if (p && takenBy(shapeOf(p.v), colorOf(p.v))) {
          clearTimeout(ui.pendTimer)
          ui.pending = null
          refuse(takenBy(shapeOf(p.v), colorOf(p.v)))
        } else if (was === null && ui.mine !== null && (ui.stage === 'shape' || ui.straight) && !ui.touched) {
          // Paire donnée par le SDK (castFill) ou reprise après une coupure : on montre « Choisi ».
          ui.stage = 'done'
          ui.straight = false
        }
      }
      follow()
      if (st.name !== undefined) {
        const t = normName(st.name)
        const r = ui.rename
        ui.name = t
        if (r && (r.name === t || isTwin(t, r.name)) && ui.stage === 'name') {
          if (opts.onRenamed) opts.onRenamed(r.name)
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

    // Choix refusé par le relais (SKIN_LOCKED) : la réservation est rendue, et le mot remplace l'attente.
    function pickRefused(note) {
      if (!ui.alive || !ui.pending) return
      clearTimeout(ui.pendTimer)
      ui.pending = null
      clearTimeout(ui.refTimer)
      ui.refused = note
      ui.live = note + '.'
      ui.refTimer = setTimeout(() => { ui.refused = ''; render() }, REFUSED_MS)
      if (opts.buzz) opts.buzz('refuse')
      render()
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
    if (ui.mine !== null) ui.stage = 'done'
    else begin()
    render()
    layout()
    lookSoon()
    // busy : le joueur est en train de choisir ; son Skin par défaut ne vient plus par-dessus (§28.21).
    const busy = () => ui.touched || Boolean(ui.pending) || (ui.stage === 'color' && !ui.straight) || ui.stage === 'name'
    return { update, renameRefused, pickRefused, busy, destroy, el: root, stage: () => ui.stage }
  }

  // NOTE 2026-12-25 (D-474) : « LUDO 2 », le nom que l'écran donne au second LUDO (tellTwins de shell.js : base coupée à
  //   six signes, puis le rang). Un pseudo déjà porté se confirme donc sous ce nom-là, jamais tel qu'il est parti.
  function isTwin(said, raw) {
    const m = /^(.*) [2-9]$/.exec(String(said))
    return Boolean(m) && said !== raw && m[1] === Array.from(String(raw)).slice(0, 6).join('').trim()
  }
  globalThis.CastCarousel = { mount, normName, isTwin }
})()
