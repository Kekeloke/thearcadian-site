/*
   Rôle : sur la page du compte, la carte « Ton @ », la section « Envoyer » (or envoyé à un joueur choisi par son @) et la
     section « Historique » (achats, envois, réceptions). 2.13.1, S103 (et S102 pour les achats de l'historique).
   Contrat (notes/boutique, contrat commun du chantier « Or du compte ») : jeton de joueur Google rangé par la connexion
     (localStorage `arcadian.player`, comme account-progress.js) ; GET /players/me (champ `handle`, date `handleAt`),
     GET /handles/check?h=, PUT /players/me/handle, GET /handles/search?q=, POST /gold/send, GET /gold/history,
     GET /players/me/progress (solde), GET /shop/packs (noms des packs, public).
   Événement : `arcadian:gold` sur document, detail { gold } ; émis après un envoi, écouté pour suivre un achat fait par
     la boutique (compte-boutique) sans relire le serveur.
   Invariants : tout texte venu du serveur passe par textContent ; le jeton ne part qu'en en-tête Authorization ; le
     montant et le destinataire envoyés sont ceux que l'écran de confirmation a montrés, avec la même clé d'idempotence
     tant que l'envoi n'a pas abouti, pour qu'un clic répété ou une coupure réseau ne débite jamais deux fois.
   NOTE 2026-12 (2.13.1, S103) : fichier à part d'account.js et d'account-progress.js, que d'autres chantiers modifient ;
     NOTE 2026-12 (2.14.0, D-401, PROTOCOL §88) : pour un compte à mot de passe, le @ est le nom de compte ; envoyer et
     recevoir de l'or restent à Google, la section le dit.
     sans jeton de joueur, ses trois sections restent cachées et « Grades » propose seule la connexion Google.
*/
(() => {
  const api = window.ArcadianAPI
  if (!api) return
  const PLAYER_KEY = 'arcadian.player'
  const LOST_KEY = 'arcadian.player.lost'
  const HANDLE_RE = /^[a-z][a-z0-9_]{2,19}$/
  const CHANGE_DAYS = 30
  const LIST_MAX = 8
  const WAIT_MS = 300
  // NOTE 2026-12 (2.14.0, E52) : la recherche part presque aussitôt ; ce qu'on sait déjà se montre sans attendre, et une
  //   liste complète ne se redemande pas, ce qui tient dans 30 recherches par minute.
  const SEARCH_WAIT_MS = 180
  const SEARCH_SLOW_MS = 4000
  const SEARCH_MIN = 2
  const SEARCH_HINT = 'Tape une partie du @, puis choisis le joueur.'
  // NOTE 2026-12 (2.13.1, S102 et S103, captures/ECARTS.md n° 1) : Intl sépare les milliers par une espace fine insécable
  //   (U+202F), presque nulle dans Plus Jakarta Sans : « 1 200 or » se lisait « 1200 or ». On pose l’espace insécable.
  const frNumber = new Intl.NumberFormat('fr-FR')
  const numberFormat = { format: (n) => frNumber.format(n).replace(/\u202f/g, '\u00a0') }
  const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  const momentFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
  const $ = (id) => document.getElementById(id)
  const fmt = (n) => numberFormat.format(n)

  // Messages par code du contrat : le serveur peut en dire plus, mais la page parle d'une seule voix.
  // NOTE 2026-12 (2.13.1, S103) : codes des 429 et date de HANDLE_TOO_SOON (`until`) alignés sur server/api/gold.js et
  //   handles.js (ECARTS.md, contrat n° 2) ; un 429 reste lu par son statut, quel que soit son code.
  const MESSAGES = {
    HANDLE_FORMAT: 'De 3 à 20 caractères : lettres minuscules sans accent, chiffres et _, en commençant par une lettre.',
    HANDLE_RESERVED: 'Ce @ est réservé.',
    HANDLE_TAKEN: 'Ce @ est déjà pris.',
    HANDLE_TOO_SOON: 'Tu as changé de @ il y a moins de 30 jours.',
    HANDLE_REQUIRED: 'Choisis d’abord ton @ pour envoyer de l’or.',
    HANDLE_UNKNOWN: 'Ce joueur n’a plus ce @. Cherche-le à nouveau.',
    SELF: 'Tu ne peux pas t’envoyer de l’or à toi-même.',
    BAD_AMOUNT: 'Le montant est un nombre entier, 1 au moins.',
    GOLD_LOW: 'Tu n’as pas assez d’or pour cet envoi.',
    GOLD_MAX: 'Ce joueur a déjà presque le maximum d’or : il ne peut pas en recevoir autant.',
    BAD_IDEM: 'L’envoi n’a pas pu partir. Recharge la page puis réessaie.',
    TOO_MANY_GOLD_SENDS: 'Tu as fait 20 envois dans l’heure : attends un peu avant le suivant.',
    TOO_MANY_SEARCHES: 'Trop de recherches d’un coup : patiente quelques secondes.',
    OFFLINE: 'Serveur injoignable. Vérifie ta connexion puis réessaie.',
    OTHER: 'Une erreur est survenue. Réessaie dans un instant.',
  }

  function el(tag, props, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue
      if (key === 'text') node.textContent = value
      else node.setAttribute(key, value === true ? '' : value)
    }
    for (const child of children || []) if (child) node.append(child)
    return node
  }

  function readJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null') } catch { return null }
  }
  function writeKey(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, JSON.stringify(value))
    } catch { /* stockage refusé : rien à garder */ }
  }
  function player() {
    const p = readJson(PLAYER_KEY)
    if (!p || typeof p.token !== 'string' || !p.token) return null
    return Number.isFinite(p.exp) && p.exp < Date.now() ? null : p
  }

  // Même règle qu'account-progress.js : un jeton refusé ne se garde pas (PROTOCOL §36.4).
  function lose(reason, message) {
    window.ArcadianAPI?.holdAccount?.()
    writeKey(PLAYER_KEY, null)
    writeKey(LOST_KEY, { reason: reason || 'unknown', message: message || '', at: Date.now() })
    hideAll()
  }

  // Rend { status, code, data } en cas d'échec : la page choisit son message par code.
  async function call(method, path, body) {
    const p = player()
    if (!p) throw Object.assign(new Error(MESSAGES.OTHER), { status: 401, code: 'NO_PLAYER' })
    let res
    try {
      res = await fetch(api.url(path), {
        method,
        cache: 'no-store',
        headers: Object.assign({ Accept: 'application/json', Authorization: 'Bearer ' + p.token },
          body === undefined ? {} : { 'Content-Type': 'application/json' }),
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw Object.assign(new Error(MESSAGES.OFFLINE), { status: 0, code: 'OFFLINE' })
    }
    let data = null
    try { data = await res.json() } catch { /* réponse sans JSON : hébergeur ou serveur ancien */ }
    if (res.ok) return data
    const code = data && typeof data.error === 'string' ? data.error : 'HTTP_' + res.status
    const message = data && typeof data.message === 'string' ? data.message : MESSAGES.OTHER
    if (res.status === 401) lose(data && data.reason, message)
    throw Object.assign(new Error(message), { status: res.status, code, data })
  }

  function setNote(box, message, kind) {
    if (!box) return
    box.textContent = message || ''
    box.dataset.kind = kind || ''
    box.classList.toggle('notice--ok', kind === 'ok')
    box.classList.toggle('notice--error', kind === 'error')
    box.hidden = !message
  }
  const messageOf = (err) => MESSAGES[err && err.code] || (err && err.message) || MESSAGES.OTHER
  function dateOf(value) {
    const d = value ? new Date(value) : null
    return d && !Number.isNaN(d.getTime()) ? d : null
  }
  // 32 chiffres hexadécimaux : une clé par envoi confirmé, gardée jusqu'à son aboutissement (contrat : même idem, même réponse).
  function newIdem() {
    const bytes = new Uint8Array(16)
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes)
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }

  /* Pièce d'or : copie exacte de `coinSvg()` d'account-progress.js, elle-même copie de `ArcadianKernel.coinSvg()` (S32,
     une seule allure de pièce partout) ; texte constant, posé par innerHTML sans risque. */
  function coin() {
    const span = el('span', { class: 'ar-coin', 'aria-hidden': 'true' })
    span.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" focusable="false" aria-hidden="true">' +
      '<circle cx="50" cy="55" r="41" fill="#8a5a0c"/>' +
      '<circle cx="50" cy="50" r="41" fill="#f2c063"/>' +
      '<circle cx="50" cy="50" r="38.5" fill="none" stroke="#b8862b" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="27" fill="#e2a536" stroke="#fbe3a1" stroke-width="3"/>' +
      '<path d="M50 33l4.9 10 11 1.6-8 7.7 1.9 10.9L50 58l-9.8 5.2 1.9-10.9-8-7.7 11-1.6z" fill="#fbe3a1"/>' +
      '<path d="M24 38a28 28 0 0 1 17-16" fill="none" stroke="#fff6d8" stroke-width="5" stroke-linecap="round" opacity=".85"/>' +
      '</svg>'
    return span
  }

  // ---------- État partagé ----------
  const me = { handle: null, handleAt: null, handleNextAt: undefined, known: false }
  let gold = null

  function setGold(value, announce) {
    if (!Number.isInteger(value) || value < 0) return
    gold = value
    const line = $('or-envoi-solde')
    if (line) line.textContent = fmt(value)
    clampAmount()
    if (announce) document.dispatchEvent(new CustomEvent('arcadian:gold', { detail: { gold: value, from: 'envoi' } }))
  }
  // Un achat fait par la boutique de la même page change le solde : l'envoi suit sans relire le serveur.
  document.addEventListener('arcadian:gold', (e) => {
    const d = e.detail || {}
    if (d.from === 'envoi') return
    setGold(d.gold, false)
    loadHistory()
  })

  const named = () => Boolean(window.ArcadianProgress && window.ArcadianProgress.signIn && window.ArcadianProgress.signIn() === 'compte')

  function hideAll() {
    for (const id of ['or-handle', 'or-envoi', 'or-histo']) { const s = $(id); if (s) s.hidden = true }
  }

  // ---------- Carte « Ton @ » ----------
  // Le serveur dit la date du prochain changement (`handleNextAt`, null s'il est permis) ; à défaut, on la déduit de la
  // date du dernier choix. Ce n'est qu'un affichage : le serveur tranche (429 HANDLE_TOO_SOON).
  const nextChange = () => {
    if (me.handleNextAt !== undefined) return dateOf(me.handleNextAt)
    const at = dateOf(me.handleAt)
    return at ? new Date(at.getTime() + CHANGE_DAYS * 86400000) : null
  }

  // NOTE 2026-12 (2.13.3, E23, PROTOCOL §78.1) : le @ se lit sous le pseudo, en tête de page ; sans @, « Choisir ton @ »
  //   ouvre les réglages repliés, sur le champ. La carte déplacée en tête tant qu'il manquait (S103) est DEPRECATED
  //   2026-12 : elle poussait l'or et les grades sous le premier écran.
  function showHandleUp() {
    const line = $('account-at')
    if (line) {
      line.textContent = me.handle ? '@' + me.handle : ''
      line.hidden = !me.handle
      // Un compte à nom n'a que son @ : le même mot écrit deux fois, l'un sous l'autre, n'apprendrait rien.
      if (me.handle && named() && !api.session()) {
        $('account-name').textContent = me.handle
        line.hidden = true
      }
    }
    for (const id of ['account-at-choose', 'or-envoi-choose']) if ($(id)) $(id).hidden = !me.known || Boolean(me.handle)
  }
  function openHandle() {
    const box = $('reglages')
    if (box) box.open = true
    const input = $('or-handle-input')
    input.focus()
    if (typeof input.scrollIntoView === 'function') input.scrollIntoView({ block: 'center' })
  }

  function renderHandle() {
    const card = $('or-handle')
    if (!card) return
    card.hidden = false
    showHandleUp()
    const show = $('or-handle-show')
    const form = $('or-handle-form')
    if (me.handle) {
      $('or-handle-current').textContent = '@' + me.handle
      const next = nextChange()
      const later = next && next.getTime() > Date.now()
      $('or-handle-change').disabled = Boolean(later)
      $('or-handle-next').textContent = later
        ? 'Prochain changement possible le ' + dayFormat.format(next) + '.'
        : 'Tu peux changer de @ une fois tous les 30 jours ; l’ancien est libre 30 jours après.'
      if (named()) $('or-handle-next').textContent += ' C’est aussi ton nom de compte.'
      show.hidden = false
      form.hidden = true
    } else {
      show.hidden = true
      openForm(false)
    }
    renderSendGate()
  }

  function openForm(changing) {
    const form = $('or-handle-form')
    form.hidden = false
    $('or-handle-show').hidden = true
    $('or-handle-cancel').hidden = !changing
    if (named()) document.querySelector('.or-handle__lead').textContent = 'C’est ton nom de compte : tu te connecteras avec le nouveau.'
    $('or-handle-save').textContent = changing ? 'Changer' : 'Choisir'
    const input = $('or-handle-input')
    input.value = ''
    checkState(null)
    if (changing) input.focus()
  }

  // Vérification en direct : le format se juge tout de suite, le reste (libre, pris, réservé) par le serveur après 300 ms
  // sans frappe ; une réponse arrivée après une frappe plus récente est ignorée (numéro de demande).
  let checkTimer = 0
  let checkSeq = 0
  let checkedFree = ''
  const normalize = (raw) => String(raw || '').toLowerCase().replace(/[@\s]/g, '').slice(0, 20)

  function checkState(kind, text) {
    const box = $('or-handle-state')
    const input = $('or-handle-input')
    box.textContent = text || ''
    box.dataset.kind = kind || ''
    if (kind === 'bad') input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
    $('or-handle-save').disabled = kind !== 'free'
  }

  function onHandleInput() {
    const input = $('or-handle-input')
    const value = normalize(input.value)
    if (input.value !== value) {
      // Minuscules à la frappe sans renvoyer le curseur au bout du champ.
      const caret = Math.min(value.length, input.selectionStart == null ? value.length : input.selectionStart)
      input.value = value
      try { input.setSelectionRange(caret, caret) } catch { /* champ sans sélection */ }
    }
    window.clearTimeout(checkTimer)
    checkSeq++
    checkedFree = ''
    if (!value) return checkState(null)
    if (!/^[a-z]/.test(value) || /[^a-z0-9_]/.test(value)) return checkState('bad', MESSAGES.HANDLE_FORMAT)
    if (value.length < 3) return checkState('wait', 'Encore ' + (3 - value.length) + (3 - value.length > 1 ? ' caractères.' : ' caractère.'))
    if (value === me.handle) return checkState('bad', 'C’est déjà ton @.')
    checkState('wait', 'Vérification…')
    const seq = checkSeq
    checkTimer = window.setTimeout(async () => {
      try {
        const data = await call('GET', '/handles/check?h=' + encodeURIComponent(value))
        if (seq !== checkSeq) return
        if (data && data.ok) { checkedFree = value; return checkState('free', '@' + value + ' est libre.') }
        const reason = data && data.reason
        checkState('bad', reason === 'TAKEN' ? MESSAGES.HANDLE_TAKEN : reason === 'RESERVED' ? MESSAGES.HANDLE_RESERVED : MESSAGES.HANDLE_FORMAT)
      } catch (err) {
        if (seq === checkSeq) checkState('bad', messageOf(err))
      }
    }, WAIT_MS)
  }

  async function onHandleSubmit(e) {
    e.preventDefault()
    const value = normalize($('or-handle-input').value)
    if (!value || value !== checkedFree) return
    const button = $('or-handle-save')
    button.disabled = true
    checkState('wait', 'Enregistrement…')
    try {
      await api.wake().catch(() => {})
      const data = await call('PUT', '/players/me/handle', { handle: value })
      const first = !me.handle
      me.handle = data && typeof data.handle === 'string' ? data.handle : value
      me.handleAt = data && data.handleAt ? data.handleAt : new Date().toISOString()
      me.handleNextAt = data && Object.prototype.hasOwnProperty.call(data, 'handleNextAt') ? data.handleNextAt : undefined
      if (named()) writeKey(PLAYER_KEY, Object.assign(player(), { name: me.handle }))
      renderHandle()
      setNote($('or-handle-done'), first ? 'C’est fait : tu es @' + me.handle + '.' : 'Ton @ est maintenant @' + me.handle + '.', 'ok')
      $('or-handle-change').focus()
    } catch (err) {
      let text = messageOf(err)
      if (err.code === 'HANDLE_TOO_SOON') {
        const next = dateOf(err.data && (err.data.until || err.data.next))
        if (next) text = 'Prochain changement possible le ' + dayFormat.format(next) + '.'
      }
      checkedFree = ''
      checkState('bad', text)
    }
  }

  function bindHandle() {
    const input = $('or-handle-input')
    if (!input) return
    input.addEventListener('input', onHandleInput)
    for (const b of document.querySelectorAll('[data-open-handle]')) b.addEventListener('click', openHandle)
    $('or-handle-form').addEventListener('submit', onHandleSubmit)
    $('or-handle-change').addEventListener('click', () => { setNote($('or-handle-done'), ''); openForm(true) })
    $('or-handle-cancel').addEventListener('click', () => { window.clearTimeout(checkTimer); checkSeq++; renderHandle(); $('or-handle-change').focus() })
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('or-handle-cancel').hidden) $('or-handle-cancel').click()
    })
  }

  // ---------- Section « Envoyer » : choix du joueur (motif combobox et listbox de l'ARIA 1.2) ----------
  let picked = null
  let found = []
  let active = -1
  let searchTimer = 0
  let searchSeq = 0
  // Réponses gardées par suite cherchée : une liste de moins de 8 joueurs est complète ; toute suite qui la contient se
  // filtre alors sans nouvelle demande.
  const cache = new Map()

  // Même lecture que searchOf (server/shop/handles.js) : casse, accents et @ de tête ignorés.
  const searchTerm = (raw) => String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[@\s]/g, '')

  // Le Skin du joueur ; sans image (serveur ancien, fichier absent), la première lettre de son @.
  function skinOf(p) {
    const wrap = el('span', { class: 'or-skin', 'aria-hidden': 'true' })
    const initial = () => wrap.replaceChildren(el('span', { class: 'or-skin__letter', text: (p.handle || '?').charAt(0).toUpperCase() }))
    if (/^[a-z]{1,24}$/.test(p.skin || '') && Number.isInteger(p.color)) {
      const img = el('img', { src: '/assets/skins/' + p.skin + '-' + p.color + '.png', alt: '', width: 40, height: 40 })
      img.addEventListener('error', initial, { once: true })
      wrap.append(img)
    } else initial()
    return wrap
  }

  function handleWithHit(handle, q) {
    const at = q ? handle.indexOf(q) : -1
    const box = el('span', { class: 'or-list__at', text: '@' + (at < 0 ? handle : handle.slice(0, at)) })
    if (at >= 0) box.append(el('mark', { class: 'or-list__hit', text: q }), handle.slice(at + q.length))
    return box
  }

  function listOpen(open) {
    const input = $('or-envoi-input')
    const list = $('or-envoi-list')
    list.hidden = !open
    input.setAttribute('aria-expanded', open ? 'true' : 'false')
    if (!open) { active = -1; input.removeAttribute('aria-activedescendant') }
  }

  function renderList() {
    const list = $('or-envoi-list')
    const q = searchTerm($('or-envoi-input').value)
    list.replaceChildren(...found.map((p, i) => {
      // aria-label : la surbrillance coupe le @ en morceaux, qu'un lecteur d'écran lirait séparément.
      const li = el('li', { class: 'or-list__item', id: 'or-envoi-opt-' + i, role: 'option', 'aria-label': '@' + p.handle, 'aria-selected': i === active ? 'true' : 'false' },
        [skinOf(p), handleWithHit(p.handle, q)])
      // mousedown sans perte du focus : le champ garde la main du clavier et du lecteur d'écran.
      li.addEventListener('mousedown', (e) => e.preventDefault())
      li.addEventListener('click', () => pick(p))
      return li
    }))
    const input = $('or-envoi-input')
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', 'or-envoi-opt-' + active)
      const node = $('or-envoi-opt-' + active)
      if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' })
    } else input.removeAttribute('aria-activedescendant')
    listOpen(found.length > 0)
  }

  const searchHint = (text) => { $('or-envoi-to-hint').textContent = text }

  // `done` faux : premiers noms déjà connus, montrés pendant que le serveur cherche les autres.
  function showFound(q, players, done) {
    const kept = active >= 0 && found[active] ? found[active].handle : null
    const hits = players.filter((p) => p && typeof p.handle === 'string' && p.handle.includes(q))
    const starts = (p) => (p.handle.startsWith(q) ? 0 : 1)
    found = hits.sort((a, b) => starts(a) - starts(b) || a.handle.length - b.handle.length).slice(0, LIST_MAX)
    // Le joueur visé aux flèches reste visé quand la liste se complète.
    active = found.length ? Math.max(0, found.findIndex((p) => p.handle === kept)) : -1
    renderList()
    if (!done) return
    searchHint(!found.length ? 'Aucun joueur trouvé.' : found.length > 1 ? found.length + ' joueurs trouvés.' : '1 joueur trouvé.')
  }

  function knownFor(q) {
    if (cache.has(q)) return cache.get(q)
    for (const [term, players] of cache) if (players.length < LIST_MAX && q.includes(term)) return players
    return null
  }

  function noSearch(text) {
    found = []
    listOpen(false)
    searchHint(text)
  }

  function onSearchInput() {
    const input = $('or-envoi-input')
    // Le @ est déjà dessiné devant le champ ; le reste de la saisie n'est jamais réécrit (accent en cours de frappe).
    if (/[@\s]/.test(input.value)) input.value = input.value.replace(/[@\s]/g, '')
    window.clearTimeout(searchTimer)
    searchSeq++
    setNote($('or-envoi-status'), '')
    const q = searchTerm(input.value)
    if (!q) return noSearch(SEARCH_HINT)
    if (q.length < SEARCH_MIN) return noSearch('Encore un signe.')
    if (/[^a-z0-9_]/.test(q)) return noSearch('Aucun joueur trouvé.')
    const known = knownFor(q)
    if (known) return showFound(q, known, true)
    showFound(q, found, false)
    searchHint('Recherche…')
    searchTimer = window.setTimeout(search, SEARCH_WAIT_MS, q)
  }

  async function search(q) {
    const seq = ++searchSeq
    const slow = window.setTimeout(() => { if (seq === searchSeq) searchHint('Le serveur se réveille…') }, SEARCH_SLOW_MS)
    try {
      const data = await call('GET', '/handles/search?q=' + encodeURIComponent(q))
      const players = Array.isArray(data && data.players) ? data.players : []
      cache.set(q, players)
      if (seq === searchSeq) showFound(q, players, true)
    } catch (err) {
      if (seq === searchSeq) noSearch(err.status === 429 ? MESSAGES.TOO_MANY_SEARCHES : messageOf(err))
    } finally {
      window.clearTimeout(slow)
    }
  }

  function pick(p) {
    picked = p
    window.clearTimeout(searchTimer)
    searchSeq++
    listOpen(false)
    found = []
    $('or-envoi-input').value = ''
    $('or-envoi-combo').hidden = true
    const pill = $('or-envoi-pick')
    pill.querySelector('.or-pick__who').replaceChildren(skinOf(picked), el('span', { class: 'or-pick__at', text: '@' + picked.handle }))
    pill.querySelector('.or-pick__drop').setAttribute('aria-label', 'Retirer @' + picked.handle)
    pill.hidden = false
    $('or-envoi-to-hint').textContent = 'Joueur choisi : @' + picked.handle + '.'
    refreshGo()
    $('or-envoi-amount').focus()
  }
  function unpick(focus) {
    picked = null
    $('or-envoi-pick').hidden = true
    $('or-envoi-combo').hidden = false
    searchHint(SEARCH_HINT)
    refreshGo()
    if (focus) $('or-envoi-input').focus()
  }

  function onSearchKey(e) {
    const open = !$('or-envoi-list').hidden
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!found.length) return
      if (!open) { active = 0; return renderList() }
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length
      renderList()
    } else if (e.key === 'Enter') {
      // Entrée choisit et ne soumet jamais le formulaire : l'envoi passe toujours par la confirmation.
      e.preventDefault()
      if (open && active >= 0) pick(found[active])
      // Liste refermée, attente ou panne : Entrée cherche tout de suite.
      else onSearchInput()
    } else if (e.key === 'Escape') {
      if (open) { e.preventDefault(); listOpen(false) } else if (e.target.value) { e.target.value = ''; onSearchInput() }
    } else if (e.key === 'Tab') listOpen(false)
  }

  // ---------- Montant : saisie et quatre pièces, de 1 au solde ----------
  // NOTE 2026-12 (2.13.3, E42) : le curseur et l'appui long sont DEPRECATED 2026-12 ; un grand montant se tape.
  const steps = () => [...document.querySelectorAll('#or-envoi .or-step__btn')]
  const amountOf = () => {
    const raw = String($('or-envoi-amount').value).trim()
    return /^\d+$/.test(raw) ? Number(raw) : NaN
  }
  const maxAmount = () => (Number.isInteger(gold) ? gold : Infinity)

  function setAmount(n) {
    const v = Math.max(1, Math.min(maxAmount(), Math.round(n) || 1))
    $('or-envoi-amount').value = String(v)
    refreshGo()
  }
  function clampAmount() {
    const input = $('or-envoi-amount')
    if (!input) return
    const max = maxAmount()
    if (Number.isFinite(max)) input.max = String(Math.max(1, max))
    const n = amountOf()
    if (Number.isInteger(n) && n > max && max >= 1) setAmount(max)
    else refreshGo()
  }

  function refreshGo() {
    const input = $('or-envoi-amount')
    if (!input) return
    const n = amountOf()
    const max = maxAmount()
    const empty = Number.isInteger(gold) && gold < 1
    const valid = Number.isInteger(n) && n >= 1 && n <= max
    // NOTE 2026-12 (2.13.1, S103, captures/ECARTS.md n° 2) : account.css rougit tout .input[aria-invalid], même « false » :
    //   un montant juste paraissait faux. On retire l'attribut quand le montant est bon, comme pour le @ plus haut.
    if (valid || empty) input.removeAttribute('aria-invalid')
    else input.setAttribute('aria-invalid', 'true')
    const locked = empty || !me.handle
    input.disabled = locked
    // Champ vidé (n vaut NaN) : +1 et +10 restent vifs et repartent de zéro.
    for (const b of steps()) b.disabled = locked || (Number(b.dataset.d) < 0 ? !(n > 1) : n >= max)
    const hint = $('or-envoi-amount-hint')
    hint.textContent = empty ? 'Tu n’as pas d’or à envoyer pour l’instant.'
      : valid || !String(input.value).trim() ? 'De 1 à ' + (Number.isFinite(max) ? fmt(max) : 'ton solde') + ' or.'
      : n > max ? 'C’est plus que ton solde (' + fmt(max) + ' or).' : MESSAGES.BAD_AMOUNT
    $('or-envoi-go').disabled = !(me.handle && picked && valid)
  }

  // ---------- Confirmation et envoi ----------
  let pending = null
  let sending = false

  function onSendSubmit(e) {
    e.preventDefault()
    const n = amountOf()
    if (!me.handle || !picked || !Number.isInteger(n) || n < 1 || n > maxAmount()) return refreshGo()
    // Même joueur et même montant qu'un envoi resté sans réponse : même clé, le serveur ne débitera qu'une fois.
    if (!pending || pending.to !== picked.handle || pending.amount !== n) pending = { to: picked.handle, amount: n, idem: newIdem() }
    $('or-envoi-confirm-title').textContent = 'Envoyer ' + fmt(n) + ' or à @' + picked.handle + ' ?'
    $('or-envoi-confirm-text').textContent = Number.isInteger(gold)
      ? 'Ton solde : ' + fmt(gold) + ' puis ' + fmt(gold - n) + '.'
      : 'Ton solde baissera de ' + fmt(n) + ' or.'
    setNote($('or-envoi-confirm-error'), '')
    const ok = $('or-envoi-ok')
    ok.disabled = false
    ok.textContent = 'Envoyer'
    const dialog = $('or-envoi-confirm')
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else if (window.confirm($('or-envoi-confirm-title').textContent + '\n\n' + $('or-envoi-confirm-text').textContent)) send()
  }

  async function send() {
    if (sending || !pending) return
    sending = true
    const ok = $('or-envoi-ok')
    ok.disabled = true
    ok.textContent = 'Envoi…'
    setNote($('or-envoi-confirm-error'), '')
    const job = pending
    try {
      await api.wake().catch(() => {})
      const data = await call('POST', '/gold/send', { to: job.to, amount: job.amount, idem: job.idem })
      pending = null
      const dialog = $('or-envoi-confirm')
      if (dialog.open) dialog.close()
      const sent = data && data.transfer && Number.isInteger(data.transfer.amount) ? data.transfer.amount : job.amount
      if (data && Number.isInteger(data.gold)) setGold(data.gold, true)
      unpick(false)
      setAmount(1)
      // NOTE 2026-12 (2.13.1, BILAN-OR.md, revue justesse n° 9) : `again`, la même clé déjà servie (relance après une
      //   panne dont l'envoi était parti) : rien de neuf n'est parti, on le dit.
      const said = data && data.again
        ? 'Cet envoi était déjà parti : ' + fmt(sent) + ' or à @' + job.to + ', rien de plus.'
        : fmt(sent) + ' or envoyés à @' + job.to + '.'
      setNote($('or-envoi-status'), said, 'ok')
      // Revue justesse n° 8 : le dialogue fermé rendrait le focus au bouton « Envoyer », désactivé ; le clavier repart
      //   du champ du destinataire.
      const input = $('or-envoi-input')
      if (input && !input.disabled) input.focus()
      loadHistory()
    } catch (err) {
      // Sans réponse du serveur, l'envoi est peut-être parti : on garde la clé pour que « Réessayer » ne double rien.
      // Un refus (4xx) est définitif pour cette clé ; une panne (réseau, 5xx) garde la clé.
      if (err.status >= 400 && err.status < 500) pending = null
      let text = err.status === 429 ? MESSAGES.TOO_MANY_GOLD_SENDS : messageOf(err)
      if (err.code === 'HANDLE_REQUIRED') { me.handle = null; renderHandle() }
      if (err.code === 'HANDLE_UNKNOWN') { cache.clear(); unpick(false) }
      if (err.code === 'GOLD_LOW') loadGold()
      if (err.status === 401) text = 'Ta connexion a expiré. Reconnecte-toi pour envoyer de l’or.'
      setNote($('or-envoi-confirm-error'), text, 'error')
      ok.disabled = !pending
      ok.textContent = pending ? 'Réessayer' : 'Envoyer'
    } finally {
      sending = false
    }
  }

  function bindSend() {
    if (!$('or-envoi-form')) return
    const input = $('or-envoi-input')
    searchHint(SEARCH_HINT)
    input.addEventListener('input', onSearchInput)
    input.addEventListener('keydown', onSearchKey)
    input.addEventListener('focus', () => { if (found.length && input.value) renderList() })
    $('or-envoi-combo').addEventListener('focusout', (e) => {
      if (!$('or-envoi-combo').contains(e.relatedTarget)) listOpen(false)
    })
    $('or-envoi-pick').querySelector('.or-pick__drop').addEventListener('click', () => unpick(true))
    const amount = $('or-envoi-amount')
    amount.addEventListener('focus', () => amount.select())
    amount.addEventListener('input', refreshGo)
    amount.addEventListener('change', () => { if (String(amount.value).trim()) setAmount(amountOf() || 1) })
    for (const b of steps()) b.addEventListener('click', () => setAmount((amountOf() || 0) + Number(b.dataset.d)))
    $('or-envoi-form').addEventListener('submit', onSendSubmit)
    $('or-envoi-ok').addEventListener('click', send)
    $('or-envoi-cancel').addEventListener('click', () => $('or-envoi-confirm').close())
    // Pendant l'envoi, Échap ne ferme pas : le joueur doit voir la réponse du serveur.
    $('or-envoi-confirm').addEventListener('cancel', (e) => { if (sending) e.preventDefault() })
    $('or-envoi-coin').replaceChildren(coin())
  }

  function renderSendGate() {
    const section = $('or-envoi')
    if (!section) return
    section.hidden = false
    if (named()) {
      $('or-envoi-gate').textContent = 'L’or s’envoie et se reçoit avec un compte Google.'
      $('or-envoi-gate').hidden = false
      for (const node of section.querySelectorAll('.or-envoi__wallet, .or-envoi__choose, .or-envoi__form')) node.hidden = true
      return
    }
    $('or-envoi-gate').hidden = Boolean(me.handle)
    $('or-envoi-form').classList.toggle('is-locked', !me.handle)
    $('or-envoi-input').disabled = !me.handle
    refreshGo()
  }

  // ---------- Section « Historique » ----------
  // Noms des packs : lus de GET /shop/packs (source unique server/shop/packs.js), jamais écrits ici.
  let packNames = null
  function loadPackNames() {
    if (!packNames) {
      packNames = fetch(api.url('/shop/packs'), { headers: { Accept: 'application/json' }, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => new Map((d && Array.isArray(d.packs) ? d.packs : []).map((p) => [p.id, p.name])))
        .catch(() => new Map())
    }
    return packNames
  }

  const UNDONE = { refunded: 'Remboursé', disputed: 'Contesté' }
  const TAX_NOTE = 'TVA non applicable, art. 293 B du CGI'
  /*
   * NOTE 2026-12 (2.14.0, D-396) : justificatif d'un achat payé. Le reçu de Stripe suit les réglages du compte Stripe :
   * c'est ici que le joueur retrouve ce qu'il a payé à TheArcadians et ce qu'il a accepté. D-429 : un pack rendu gratuit par
   * un code le dit, sans TVA : rien n'a été vendu.
   */
  function receiptOf(item) {
    if (item.kind !== 'achat' || item.mode !== 'stripe' || item.test === true || !Number.isInteger(item.price_cents)) return null
    const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: /^[A-Z]{3}$/.test(item.currency) ? item.currency : 'EUR' })
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.terms_version || '')
    const code = typeof item.code === 'string' && item.code ? ' (code ' + item.code + ')' : ''
    return el('span', { class: 'muted or-histo__receipt' }, [
      item.price_cents === 0 ? 'Gratuit' + code : money.format(item.price_cents / 100) + code + ' · TheArcadians · ' + TAX_NOTE,
      day ? ' · ' : null,
      day ? el('a', { href: '/legal.html#vente', text: 'conditions de vente du ' + day[3] + '/' + day[2] + '/' + day[1] }) : null,
    ])
  }

  function historyLine(item, names) {
    const amount = Number.isInteger(item.amount) ? item.amount : 0
    const who = typeof item.handle === 'string' && item.handle ? '@' + item.handle : null
    // NOTE 2026-12 (2.14.0, D-388) : un achat remboursé ou contesté a rendu son or ; sa ligne reste, sans « + », pour que
    //   l'historique n'annonce pas un gain que le solde n'a plus.
    const undone = item.kind === 'achat' ? UNDONE[item.status] || '' : ''
    let label
    if (item.kind === 'achat') {
      const name = names.get(item.pack) || (typeof item.pack === 'string' ? item.pack : '')
      label = 'Achat' + (name ? ' · ' + name : '') + (item.mode === 'essai' || item.test === true ? ' · essai, aucun argent débité' : '') +
        (undone ? ' · ' + undone : '')
    } else if (item.kind === 'remboursement') {
      const name = names.get(item.pack) || (typeof item.pack === 'string' ? item.pack : '')
      label = 'Remboursé' + (name ? ' · ' + name : '')
    } else if (item.kind === 'envoi') label = who ? 'Envoi à ' + who : 'Envoi à un compte effacé'
    else if (item.kind === 'recu') label = who ? 'Reçu de ' + who : 'Reçu d’un compte effacé'
    else if (item.kind === 'skin') label = typeof item.label === 'string' && item.label ? item.label : 'Skin'
    else return null
    const out = item.kind === 'envoi' || item.kind === 'remboursement' || item.kind === 'skin'
    const plain = Boolean(undone)
    const at = dateOf(item.at)
    return el('li', { class: 'or-histo__item or-histo__item--' + (item.kind !== 'skin' && (out || plain) ? 'envoi' : item.kind) }, [
      el('span', { class: 'or-histo__what' }, [
        el('span', { class: 'or-histo__label', text: label }),
        at ? el('time', { class: 'muted or-histo__at', datetime: at.toISOString(), text: momentFormat.format(at) }) : null,
        receiptOf(item),
      ]),
      el('span', { class: 'or-histo__sum', text: (plain ? '' : out ? '−' : '+') + fmt(amount) + ' or' }),
    ])
  }

  let historySeq = 0
  async function loadHistory() {
    const list = $('or-histo-list')
    if (!list || !player()) return
    const seq = ++historySeq
    try {
      const [data, names] = await Promise.all([call('GET', '/gold/history'), loadPackNames()])
      if (seq !== historySeq) return
      const items = Array.isArray(data && data.items) ? data.items : []
      items.sort((a, b) => (dateOf(b.at) || 0) - (dateOf(a.at) || 0))
      list.replaceChildren(...items.slice(0, 50).map((it) => historyLine(it, names)).filter(Boolean))
      $('or-histo-empty').hidden = list.children.length > 0
      setNote($('or-histo-status'), '')
    } catch (err) {
      if (seq === historySeq && err.status === 403) { $('or-histo').hidden = true; return }
      if (seq === historySeq) setNote($('or-histo-status'), messageOf(err), 'error')
    }
    $('or-histo').hidden = !player()
  }

  // ---------- Chargement ----------
  async function loadGold() {
    try {
      const data = await call('GET', '/players/me/progress')
      if (data && Number.isInteger(data.gold)) setGold(data.gold, false)
    } catch { /* le solde reste inconnu : l'envoi borne alors au serveur (GOLD_LOW) */ }
  }

  async function loadMe() {
    try {
      const data = await call('GET', '/players/me')
      const p = (data && data.player) || {}
      me.handle = typeof p.handle === 'string' && p.handle ? p.handle : null
      me.handleAt = p.handleAt || p.handle_at || null
      if (Object.prototype.hasOwnProperty.call(p, 'handleNextAt')) me.handleNextAt = p.handleNextAt
      me.known = true
    } catch (err) {
      if (err.status === 401) return false
      me.known = false
    }
    return true
  }

  async function start() {
    if (!$('or-handle') || !player()) return hideAll()
    bindHandle()
    bindSend()
    loadGold()
    loadHistory()
    if (await loadMe()) renderKnownOrNot()
    const retry = $('or-handle-retry')
    if (retry) {
      retry.addEventListener('click', async () => {
        retry.disabled = true
        $('or-handle-unknown-text').textContent = 'Chargement de ton @…'
        if (await loadMe()) renderKnownOrNot()
        retry.disabled = false
      })
    }
  }

  // NOTE 2026-12 (2.13.2, chasse-site n° 2) : un GET /players/me en échec (serveur qui se réveille, 503) laissait
  //   me.handle à null et montrait « Choisir ton @ » à un joueur qui en a déjà un ; son choix aurait remplacé l'ancien
  //   sans qu'il le sache (handles.js laisse passer un second PUT tant que handle_at est NULL). Tant que le @ n'est pas
  //   connu, ni formulaire ni envoi : un message et « Réessayer ».
  function renderKnownOrNot() {
    const unknown = $('or-handle-unknown')
    if (me.known) {
      if (unknown) unknown.hidden = true
      const gate = $('or-envoi-gate')
      if (gate && gate.dataset.choose) gate.textContent = gate.dataset.choose
      return renderHandle()
    }
    showHandleUp()
    const card = $('or-handle')
    card.hidden = false
    $('or-handle-show').hidden = true
    $('or-handle-form').hidden = true
    if (unknown) {
      unknown.hidden = false
      $('or-handle-unknown-text').textContent = 'Ton @ n’a pas pu se charger.'
    }
    renderSendGate()
    const gate = $('or-envoi-gate')
    if (gate) {
      if (!gate.dataset.choose) gate.dataset.choose = gate.textContent
      gate.textContent = 'Ton @ n’a pas pu se charger : recharge la page avant d’envoyer de l’or.'
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true })
  else start()
})()
