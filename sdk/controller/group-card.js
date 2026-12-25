/*
 * Carte d'un groupe de la liste et fenêtre du code, pour la page « Rejoindre » de la manette (2.13.1, S12, PROTOCOL §44,
 * CONTRAT §3.14). Script classique attaché à globalThis, sans dépendance, branché par controller.js ; son dessin suit
 * celui de la page « Groupes » du site (web/js/groupes.js), aux variables du site (S1 : ni pixel ni Press Start 2P).
 *
 * NOTE 2026-12-25 (2.14.4, D-488) : un groupe n'a plus de réglage. La carte ne dit ni son accès, ni ses jeux permis :
 *   son nom, combien ils sont, ce qui s'y passe. L'accès lu sert encore à taire les pseudos ; le code se demande en entrant.
 * NOTE 2026-12 (AV-38) : une carte compacte par groupe, nom et places sur une ligne, jeu et état sur la suivante, puis
 * les deux gestes ; la page Rejoindre défilait de 162 à 914 px avec les cartes de 330 px de la 2.13.0. Aucun bouton
 * n'est posé par-dessus la carte (S15) : ils ont leur rangée dans son flux.
 */
(function () {
  'use strict'

  // Code d'un groupe : quatre lettres de l'alphabet du relais (sans I ni O, qui se confondent avec 1 et 0).
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const CODE_LENGTH = 4
  const NAME_MAX = 24
  const COLOR_RE = /^#[0-9a-fA-F]{6}$/
  // Touches de validation et de retour, copie de ArcadianKernel.KEYBOARD.MENU (S22) quand le noyau n'est pas chargé.
  const MENU = { ok: ['Enter', 'NumpadEnter', 'Space'], back: ['Escape', 'Backspace'] }

  const str = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '')
  const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)

  // Mêmes délais que controller.js (PROTOCOL §71.4).
  const AGAIN_MS = [700, 2500, 7000]

  function el(tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text !== undefined && text !== null) node.textContent = text
    return node
  }

  // Dessin d'une option d'Arcadian (manifeste /assets/options/), décoratif : le mot reste à côté.
  function pic(opts, key, cls) {
    const src = typeof opts.pic === 'function' ? opts.pic(key) : ''
    const img = el('img', cls || 'gcard__ico')
    Object.assign(img, { alt: '', decoding: 'async', width: 28, height: 28 })
    img.dataset.opt = key
    // NOTE 2026-12 (2.13.3, E1, PROTOCOL §71.4) : un dessin en échec se redemande trois fois ; sa place reste vide, sans cadre.
    let n = 0
    img.addEventListener('error', () => {
      img.style.visibility = 'hidden'
      const url = img.getAttribute('src')
      if (n < AGAIN_MS.length) setTimeout(() => { if (img.getAttribute('src') === url) img.setAttribute('src', url) }, AGAIN_MS[n++])
    })
    img.addEventListener('load', () => { img.style.visibility = '' })
    if (src) img.src = src
    else img.style.visibility = 'hidden'
    return img
  }

  function cleanCode(raw) {
    let out = ''
    for (const ch of String(raw || '').toUpperCase()) if (CODE_ALPHABET.includes(ch) && out.length < CODE_LENGTH) out += ch
    return out
  }

  // Ce qui se lit d'une ligne de GET /api/groups ; un relais 2.13.0 n'a ni `id`, ni `name`, ni `access` (groupe public).
  function read(row, words) {
    const r = row && typeof row === 'object' ? row : {}
    const access = r.access === 'code' || r.access === 'private' ? r.access : 'public'
    const members = access === 'public' && Array.isArray(r.members) ? r.members.slice(0, 8).map((m) => {
      const name = Array.isArray(m) ? str(m[0], NAME_MAX) : m && typeof m === 'object' ? str(m.name, NAME_MAX) : ''
      const color = Array.isArray(m) ? m[1] : m && m.color
      return name ? { name, color: COLOR_RE.test(color) ? color : '' } : null
    }).filter(Boolean) : []
    const host = access === 'public' ? str(r.host, NAME_MAX) : ''
    const who = host || (members[0] && members[0].name) || ''
    const name = str(r.name, NAME_MAX) || (who ? (words.groupOf || 'Groupe de ') + who : (words.Group || 'Groupe'))
    const max = int(r.max, 1, 8) || 8
    const count = int(r.count, 0, 8) === null ? members.length : r.count
    const game = r.game && typeof r.game === 'object' ? str(r.game.title, 48) || str(r.game.slug, 48) : str(r.game, 48)
    return {
      name, members, max, count, game,
      // NOTE 2026-12-25 (D-462, PROTOCOL §95) : ce compte y a tenu une place ; il y rentre d'un toucher.
      mine: r.mine === true,
      playing: r.playing === true, paused: r.paused === true, watch: r.watch === true,
      step: typeof r.step === 'string' ? r.step : '',
    }
  }

  // État en mots : partie, pause, choix du jeu ou étape de l'avant-partie (mots donnés par la manette).
  function stateOf(g, opts) {
    if (g.paused) return { key: 'groupe.etape.pause', text: 'En pause' }
    if (g.playing) return { key: 'groupe.etape.partie', text: 'En partie' }
    if (g.step === 'groupe' || !g.step) return { key: 'groupe.etape.choix', text: 'Choix du jeu' }
    const word = typeof opts.stepWord === 'function' ? opts.stepWord(g.step) : ''
    return { key: 'groupe.etape.salon', text: word || 'Avant la partie' }
  }

  /*
   * render(row, { words, onJoin, onWatch, pic?, stepWord? }) -> HTMLElement. `pic(clé)` rend l'adresse d'un dessin du
   * manifeste des options, `stepWord(étape)` le nom court d'une étape (les deux facultatifs, ajoutés au contrat pour
   * que la carte n'ait pas à relire le manifeste ni les tables d'étapes de la manette).
   */
  function render(row, opts) {
    const o = opts || {}
    const words = o.words && typeof o.words === 'object' ? o.words : {}
    const g = read(row, words)
    const card = el('article', 'gcard')
    if (g.mine) card.dataset.mine = 'on'
    const head = el('div', 'gcard__head')
    head.append(el('h3', 'gcard__name', g.name))
    if (g.mine) head.append(el('span', 'gcard__own', 'Ton groupe'))
    const seats = el('span', 'gcard__seats', g.count + ' / ' + g.max)
    seats.setAttribute('aria-label', g.count + (g.count > 1 ? ' joueurs' : ' joueur') + ' sur ' + g.max + ' places')
    head.append(seats)
    card.append(head)
    const st = stateOf(g, o)
    const line = el('p', 'gcard__line')
    line.append(pic(o, st.key))
    if (g.game) line.append(el('span', 'gcard__game', g.game))
    line.append(el('span', 'gcard__state', st.text))
    card.append(line)
    // Qui y est, couleur de chacun, quand le relais publie les pseudos : jamais ceux d'un groupe à code (§44).
    if (g.members.length) {
      const who = el('p', 'gcard__who')
      g.members.forEach((m, i) => {
        const chip = el('span', 'gcard__member', m.name + (i < g.members.length - 1 ? ',' : ''))
        if (m.color) chip.style.color = m.color
        who.append(chip)
      })
      card.append(who)
    }
    const foot = el('div', 'gcard__foot')
    // Complet, on regarde en attendant sa place (D-414, PROTOCOL §92), comme par le QR code : le bouton reste vivant.
    const full = !g.mine && g.count >= g.max
    const join = el('button', 'btn btn--primary gcard__join')
    join.type = 'button'
    join.append(pic(o, full ? 'groupe.complet' : 'groupe.rejoindre', 'gcard__lead'),
      document.createTextNode(full ? 'Attendre une place' : 'Rejoindre'))
    join.addEventListener('click', () => { if (typeof o.onJoin === 'function') o.onJoin() })
    foot.append(join)
    if (g.watch) {
      const look = el('button', 'btn gcard__watch')
      look.type = 'button'
      look.append(pic(o, 'groupe.regarder', 'gcard__lead'), document.createTextNode(words.watch || 'Regarder'))
      look.addEventListener('click', () => { if (typeof o.onWatch === 'function') o.onWatch() })
      foot.append(look)
    }
    card.append(foot)
    return card
  }

  /*
   * askCode(row, { onSubmit(code), onCancel() }) -> { showError(code), busy(on), close() }. Fenêtre du code d'un groupe « Avec
   * code » (ou « Regarder » d'un tel groupe) : quatre lettres, Entrée valide, Échap revient (KEYBOARD.MENU, S22). Un code
   * faux se dit sous le champ, le focus y revient, la fenêtre reste ouverte (BAD_CODE).
   */
  const ERRORS = { BAD_CODE: 'Ce n’est pas le bon code.', SHORT: 'Quatre lettres' }
  function askCode(row, opts) {
    const o = opts || {}
    const kernel = globalThis.ArcadianKernel
    const menu = kernel && kernel.KEYBOARD && kernel.KEYBOARD.MENU ? kernel.KEYBOARD.MENU : MENU
    const g = read(row, (kernel && kernel.WORDS) || {})
    const before = document.activeElement
    const shade = el('div', 'gcode')
    const box = el('form', 'gcode__box')
    box.setAttribute('role', 'dialog')
    box.setAttribute('aria-modal', 'true')
    box.setAttribute('aria-labelledby', 'gcode-title')
    box.noValidate = true
    const title = el('h2', 'gcode__title', g.name)
    title.id = 'gcode-title'
    // NOTE 2026-12 (2.13.3, E6) : « Tape le code que t’a donné l’hôte… » retiré, « Code » au-dessus du champ suffit.
    const label = el('label', 'gcode__label', 'Code')
    label.htmlFor = 'gcode-input'
    const input = el('input', 'gcode__input')
    Object.assign(input, { id: 'gcode-input', type: 'text', autocomplete: 'off', spellcheck: false, maxLength: CODE_LENGTH, inputMode: 'text' })
    input.setAttribute('autocapitalize', 'characters')
    // NOTE 2026-12-25 (D-462) : majuscules à l'affichage seulement ; le champ ne se réécrit que pour retirer un signe refusé.
    //   Réécrit au milieu d'une saisie (clavier Android, mot en cours), il pouvait doubler une lettre : code juste, refusé.
    input.style.textTransform = 'uppercase'
    input.setAttribute('aria-describedby', 'gcode-error')
    const error = el('p', 'gcode__error')
    error.id = 'gcode-error'
    error.setAttribute('role', 'alert')
    error.hidden = true
    const foot = el('div', 'gcode__foot')
    const ok = el('button', 'btn btn--primary gcode__ok', 'Entrer')
    ok.type = 'submit'
    const no = el('button', 'btn gcode__no', 'Annuler')
    no.type = 'button'
    foot.append(no, ok)
    box.append(title, label, input, error, foot)
    shade.append(box)
    document.body.append(shade)
    let open = true
    // Demande partie : la fenêtre le dit et ne reprend rien avant la réponse (close ou showError).
    const busy = (on) => {
      ok.disabled = on
      ok.textContent = on ? 'Connexion…' : 'Entrer'
    }
    const showError = (code) => {
      if (!open) return
      busy(false)
      error.textContent = ERRORS[code] || ERRORS.BAD_CODE
      error.hidden = false
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      if (typeof input.select === 'function') input.select()
    }
    const close = () => {
      if (!open) return
      open = false
      shade.remove()
      if (before && typeof before.focus === 'function' && document.contains(before)) before.focus()
    }
    const cancel = () => {
      close()
      if (typeof o.onCancel === 'function') o.onCancel()
    }
    input.addEventListener('input', (e) => {
      const v = cleanCode(input.value)
      if (!e.isComposing && input.value.toUpperCase() !== v) input.value = v
      error.hidden = true
      input.removeAttribute('aria-invalid')
    })
    box.addEventListener('submit', (e) => {
      e.preventDefault()
      if (ok.disabled) return
      const code = cleanCode(input.value)
      if (code.length !== CODE_LENGTH) return showError('SHORT')
      if (typeof o.onSubmit === 'function') o.onSubmit(code)
    })
    no.addEventListener('click', cancel)
    // Échap (ou Retour arrière dans un champ vide) revient ; un toucher hors de la fenêtre aussi.
    shade.addEventListener('keydown', (e) => {
      if (menu.back.includes(e.code) && (e.code !== 'Backspace' || !input.value)) { e.preventDefault(); cancel() }
    })
    shade.addEventListener('click', (e) => { if (e.target === shade) cancel() })
    input.focus()
    return { showError, busy, close }
  }

  globalThis.ArcadianGroupCard = Object.freeze({ render, askCode })
})()
