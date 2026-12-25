/* Lien à copier sous un QR code (PROTOCOL §58).
   Rôle : sous chaque QR code d'Arcadian, montrer l'adresse exacte qu'il encode et offrir « Copier le lien », plus
     « Partager » là où le navigateur sait partager (téléphone). Celui qui reçoit le lien par message rejoint comme s'il
     avait scanné : c'est la même adresse, au caractère près.
   Contrat : script classique, sans dépendance, attaché à globalThis.ArcadianJoinLink :
     mount(container, url, opts) -> poignée { el, update(url), destroy() } ; un second mount sur le même conteneur met à
       jour la poignée existante au lieu d'en poser une deuxième (l'écran hôte redessine souvent) ;
     update(container, url) -> poignée ou null ; bare(url) -> adresse sans protocole ni « www. » ;
     abbreviate(url, max) -> abrégé au milieu ; COPIED_MS. Texte affiché : abbreviate(bare(url), max).
     opts : label (nom accessible du bloc), title et text (feuille de partage), max (longueur au-delà de laquelle
     l'adresse s'abrège au milieu, 80 par défaut), href (lien ouvert au clic de l'adresse, sinon l'adresse n'est pas un
     lien), buttonClass (classes ajoutées aux boutons, p. ex. « btn » sur le site), tone ('clair' sur un fond blanc).
   Invariants : aucun innerHTML, tout texte par textContent ; ce qui est copié ou partagé est toujours l'adresse entière,
     jamais le texte abrégé ; l'adresse tient sur une ligne, à côté du bouton et de sa hauteur, jamais coupée au milieu
     d'un mot ; si elle ne tient pas, elle finit par une ellipse (lien-qr.css), l'adresse entière en infobulle et lue
     par les lecteurs d'écran ; « Lien copié » 2 s, annoncé par une zone aria-live.
   NOTE 2026-12 (2.13.2, demande du 2026-12-21, vague 2 §29) : « assez moche » sur l'écran hôte, l'adresse coupée en
     « boo / m-royal » et répétée en plus gros dessous ; le protocole ne sert à rien à lire et prend la place.
   Testé par : scripts/test-lien-qr.js (jsdom). */
(function () {
  'use strict'

  const COPIED_MS = 2000
  const DEFAULT_MAX = 80
  const LABEL_COPY = 'Copier le lien'
  const LABEL_COPIED = 'Lien copié'
  const LABEL_MANUAL = 'Copie-le à la main'
  const LABEL_SHARE = 'Partager'
  const handles = new WeakMap()

  // « http:// » et « www. » ne disent rien à qui lit l'adresse ; le presse-papiers, lui, garde l'adresse entière.
  function bare(url) {
    return String(url == null ? '' : url).replace(/^https?:\/\//i, '').replace(/^www\./i, '')
  }

  // Le milieu d'une adresse est ce qu'on lit le moins ; le début (le site) et la fin (le code de la salle) restent.
  function abbreviate(url, max) {
    const text = String(url == null ? '' : url)
    const limit = Math.max(12, Number(max) || DEFAULT_MAX)
    if (text.length <= limit) return text
    const keep = limit - 1
    const head = Math.ceil(keep / 2)
    return text.slice(0, head) + '…' + text.slice(text.length - (keep - head))
  }

  function node(doc, tag, cls, text) {
    const n = doc.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }

  // Repli d'un navigateur sans presse-papiers asynchrone (page en http, vieux navigateur, permission refusée) : un champ
  // en lecture seule hors de l'écran, sélectionné, puis la commande de copie d'avant.
  function legacyCopy(doc, text) {
    const field = doc.createElement('textarea')
    field.value = text
    field.setAttribute('readonly', '')
    field.setAttribute('aria-hidden', 'true')
    field.style.position = 'fixed'
    field.style.top = '-1000px'
    field.style.left = '-1000px'
    field.style.opacity = '0'
    doc.body.appendChild(field)
    let ok = false
    try {
      field.select()
      field.setSelectionRange(0, text.length)
      ok = typeof doc.execCommand === 'function' && doc.execCommand('copy') === true
    } catch { ok = false }
    field.remove()
    return ok ? Promise.resolve() : Promise.reject(new Error('copie refusée'))
  }

  function copyText(doc, text) {
    const nav = doc.defaultView && doc.defaultView.navigator
    const clip = nav && nav.clipboard
    if (clip && typeof clip.writeText === 'function') {
      let pending
      try { pending = clip.writeText(text) } catch { pending = Promise.reject(new Error('presse-papiers refusé')) }
      return Promise.resolve(pending).catch(() => legacyCopy(doc, text))
    }
    return legacyCopy(doc, text)
  }

  function build(container, url, opts) {
    const doc = container.ownerDocument || document
    const win = doc.defaultView || globalThis
    const o = opts || {}
    const extra = typeof o.buttonClass === 'string' && o.buttonClass.trim() ? ' ' + o.buttonClass.trim() : ''
    const root = node(doc, 'div', 'arcadian-lien' + (o.tone === 'clair' ? ' arcadian-lien--clair' : ''))
    root.setAttribute('role', 'group')
    root.setAttribute('aria-label', typeof o.label === 'string' && o.label ? o.label : 'Lien pour rejoindre')
    const address = node(doc, 'p', 'arcadian-lien__url')
    const shown = node(doc, typeof o.href === 'string' && o.href ? 'a' : 'span', 'arcadian-lien__text')
    if (shown.tagName === 'A') { shown.href = o.href; shown.rel = 'nofollow' }
    // Marque l'ellipse voulue (adresse entière en infobulle) : le détecteur de textes rognés (RC-12) la laisse passer.
    shown.dataset.ellipsis = 'infobulle'
    address.appendChild(shown)
    // Le texte vu peut finir en ellipse : un lecteur d'écran reçoit l'adresse entière (nom du lien, ou texte caché à
    // l'œil à côté d'un texte vu caché à l'oreille), jamais l'abrégé.
    let spoken = null
    if (shown.tagName !== 'A') {
      shown.setAttribute('aria-hidden', 'true')
      spoken = node(doc, 'span', 'arcadian-lien__sr')
      address.appendChild(spoken)
    }
    const actions = node(doc, 'div', 'arcadian-lien__actions')
    const copy = node(doc, 'button', 'arcadian-lien__btn arcadian-lien__copy' + extra, LABEL_COPY)
    copy.type = 'button'
    actions.appendChild(copy)
    const nav = win.navigator
    // Partager n'existe que sur les navigateurs qui ouvrent la feuille du système (surtout les téléphones) ; ailleurs le
    // bouton serait une promesse vide.
    let share = null
    if (nav && typeof nav.share === 'function') {
      share = node(doc, 'button', 'arcadian-lien__btn arcadian-lien__share' + extra, LABEL_SHARE)
      share.type = 'button'
      actions.appendChild(share)
    }
    // Champ visible seulement quand toute copie a échoué : l'adresse entière, sélectionnée, prête pour Ctrl+C.
    const manual = node(doc, 'input', 'arcadian-lien__field')
    manual.type = 'text'
    manual.readOnly = true
    manual.hidden = true
    manual.setAttribute('aria-label', 'Adresse à copier')
    const status = node(doc, 'span', 'arcadian-lien__status')
    status.setAttribute('role', 'status')
    status.setAttribute('aria-live', 'polite')
    root.append(address, actions, manual, status)

    const state = { url: '', timer: 0 }
    const reset = () => {
      if (state.timer) win.clearTimeout(state.timer)
      state.timer = 0
      copy.textContent = LABEL_COPY
      delete copy.dataset.done
      status.textContent = ''
    }
    const update = (next) => {
      const full = String(next == null ? '' : next)
      if (full === state.url) return handle
      state.url = full
      reset()
      shown.textContent = abbreviate(bare(full), o.max)
      shown.title = full
      if (spoken) spoken.textContent = full
      else shown.setAttribute('aria-label', full)
      root.dataset.url = full
      manual.value = full
      manual.hidden = true
      return handle
    }

    copy.addEventListener('click', () => {
      const full = state.url
      copyText(doc, full).then(() => {
        if (full !== state.url) return
        reset()
        copy.textContent = LABEL_COPIED
        copy.dataset.done = 'true'
        status.textContent = LABEL_COPIED
        manual.hidden = true
        state.timer = win.setTimeout(reset, COPIED_MS)
      }, () => {
        if (full !== state.url) return
        copy.textContent = LABEL_MANUAL
        manual.hidden = false
        try { manual.focus(); manual.select() } catch { /* champ hors de la page */ }
      })
    })
    if (share) {
      share.addEventListener('click', () => {
        const data = { url: state.url }
        if (typeof o.title === 'string' && o.title) data.title = o.title
        if (typeof o.text === 'string' && o.text) data.text = o.text
        let pending
        try { pending = nav.share(data) } catch (err) { pending = Promise.reject(err) }
        // Fermer la feuille de partage n'est pas une erreur ; un refus (permission, page sans geste) se rabat sur la copie.
        Promise.resolve(pending).catch((err) => { if (!err || err.name !== 'AbortError') copy.click() })
      })
    }
    // Un conteneur qui se referme au clic (grand QR agrandi de l'écran hôte) ou qui lit Entrée et Espace comme un geste
    // de l'avant-partie ne doit pas voir passer l'appui sur nos boutons.
    root.addEventListener('click', (e) => { if (e.target !== root && e.target.closest && e.target.closest('button, a, input')) e.stopPropagation() })
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') e.stopPropagation()
    })

    const handle = {
      el: root,
      update,
      destroy() {
        reset()
        root.remove()
        handles.delete(container)
      },
    }
    update(url)
    container.appendChild(root)
    return handle
  }

  function mount(container, url, opts) {
    if (!container || typeof container.appendChild !== 'function') return null
    const known = handles.get(container)
    if (known && known.el.parentNode === container) return known.update(url)
    const handle = build(container, url, opts)
    handles.set(container, handle)
    return handle
  }

  function update(container, url) {
    const known = container ? handles.get(container) : null
    return known && known.el.parentNode === container ? known.update(url) : null
  }

  globalThis.ArcadianJoinLink = Object.freeze({ mount, update, bare, abbreviate, COPIED_MS })
})()
