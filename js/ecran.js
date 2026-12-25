/* Arcadian — porte de l'écran distant (web/ecran.html, PROTOCOL §23.7.8, textes d'ED §2.3).
   Rôle : connecter cet écran au compte de la manette, Google ou nom de compte (jeton de joueur, aucun compte Arcadian créé), chercher les
     places où ce compte est assis (POST /api/screen/seats au chargement, puis toutes les 10 s, onglet visible seulement,
     30 min au plus), et ouvrir la vue /play.html?regard=1 avec le passe de la place choisie.
   Contrat : après /js/config.js, /js/api.js et /js/chrome.js. Jeton de joueur sous localStorage arcadian.player
     ({ token, name, exp }, la forme de la manette) ; passe et poignée ({ pass, h }) sous sessionStorage arcadian.ecran,
     lus puis effacés par la vue. `?retour=<code>` (liste fermée RETURNS) dit en mots pourquoi la vue est revenue ici.
   Invariants : le jeton ne part qu'en Authorization: Bearer, jamais dans une adresse, et jamais par ArcadianAPI.post,
     qui joindrait la session du site et l'effacerait sur un 401 ; aucun code de salle ni pid n'existe dans cette page ;
     tout texte venu du serveur est posé en textContent ; la liste n'est redessinée que si une place change, pour ne pas
     voler le focus toutes les 10 s.
   Testé par : scripts/test-porte.js. */
(() => {
  const conf = window.ARCADIAN || {}
  const api = window.ArcadianAPI
  const PLAYER_KEY = 'arcadian.player'
  const ENTRY_KEY = 'arcadian.ecran'
  const PLAYER_DAYS = 180
  const EVERY_MS = 10 * 1000
  const SEARCH_MAX_MS = 30 * 60 * 1000
  // Un passe vit 60 s au relais : au-delà de 40 s, l'ouverture en redemande un.
  const PASS_FRESH_MS = 40 * 1000
  const TIMEOUT_MS = 15000
  const VIEW_URL = '/play.html?regard=1'
  const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client'
  // Étapes de `seats.step` (§23.7.2), dans les mots de l'écran de l'hôte ; `camps` se dit « Équipes » (§23.7.10, 6).
  // NOTE 2026-12 (2.13) : `persos` ajouté (C8 de la note 03) ; table égale à STEP_LABELS de screen-hint.js.
  // NOTE 2026-12 (S7, PROTOCOL §40.9) : `groupe` (groupe sans jeu choisi) se dit « Choix du jeu ».
  // NOTE 2026-12 (2.13.1, S9, PROTOCOL §43) : `terrain` ajouté, `reglages` se dit « Règles », Mises avant Persos ;
  //   `prereglage` gardée pour un écran 2.13.0, DEPRECATED 2026-12.
  // NOTE 2026-12 (2.13.1, S38 bis, S33, S41, PROTOCOL §54) : même table neuve que screen-hint.js (catégories, Persos puis
  //   Paris, `pret` gardée pour un écran d'avant).
  // NOTE 2026-12-25 (D-458) : `objectif` n'est plus jouée ; gardée pour un écran d'avant, DEPRECATED 2026-12.
  const STEPS = { groupe: 'Choix du jeu', accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', objectif: 'Objectif', rythme: 'Rythme', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles', mort: 'Règles', depart: 'Stats', persos: 'Skins', mises: 'Paris', pret: 'Lancement', manche: 'Manche', podium: 'Podium' }
  const UNAVAILABLE = 'L’écran distant n’est pas disponible pour le moment. Réessaie dans un instant.'
  // NOTE 2026-12 (S7, contrat S7-11) : « session » devient « groupe ». Le refus de l'hôte ne vaut plus que pour une
  //   session d'avant (sans options de groupe) : dans un groupe, l'écran distant d'un membre est toujours permis (S7-8).
  const HOST_REFUSES = 'L’hôte n’autorise pas les écrans distants pour ce groupe.'
  // NOTE 2026-12 : pourquoi la vue est revenue ici (refus du relais, ou `bye` d'ED §2.4). Liste fermée : un lien piégé
  //   ne peut faire dire à la page que l'un de ces textes.
  const RETURNS = {
    NO_SCREEN: 'Cette place n’a pas pu s’ouvrir : la partie a changé ou l’ouverture a expiré. Choisis-la de nouveau ci-dessous.',
    SCREEN_OFF: HOST_REFUSES,
    SCREENS_OFF: UNAVAILABLE,
    RELAY_DOWN: 'Le serveur des parties ne répond pas pour le moment. Réessaie dans un instant.',
    FULL: 'Trop d’écrans suivent déjà ce groupe.',
    BUSY: 'Le serveur des parties est plein pour le moment. Réessaie dans un instant.',
    seat_left: 'Ta place dans le groupe est libérée. Cet écran se ferme.',
    kicked: 'L’hôte t’a retiré du groupe.',
    ended: 'Le groupe est fermé.',
    // NOTE 2026-12 (S7, PROTOCOL §40.3, §40.5 et §40.7) : raisons neuves du groupe.
    burned: 'Ce groupe est fermé : plus personne n’était dedans.',
    left: 'Tu as quitté le groupe. Cet écran se ferme.',
    WATCH_OFF: 'Ce groupe n’accepte pas de visionneurs.',
    host_left: 'L’écran de l’hôte s’est fermé.',
    replaced: 'Cet affichage a été repris par un autre écran.',
    closed: 'Écran fermé depuis ta manette.',
    closed_by_host: 'L’hôte a fermé les écrans distants.',
    signed_out: 'Ta manette s’est déconnectée de ton compte.',
    erased: 'Tes données de joueur ont été effacées.',
  }

  const $ = (id) => document.getElementById(id)
  const show = (node, on) => node.classList.toggle('hidden', !on)
  // La raison d'un retour de la vue (?retour=) reste affichée tant qu'aucun autre message ne la remplace.
  let returnNote = ''
  function say(message) {
    const text = message || returnNote
    $('porte-status').textContent = text
    show($('porte-status'), Boolean(text))
  }

  const store = (kind) => { try { return window[kind] } catch { return null } }
  const local = store('localStorage')
  const session = store('sessionStorage')

  function player() {
    try {
      const p = JSON.parse(local && local.getItem(PLAYER_KEY))
      if (p && typeof p.token === 'string' && p.token && Number(p.exp) > Date.now()) return p
    } catch { /* valeur illisible : comme absente */ }
    return null
  }
  const forget = () => { try { local.removeItem(PLAYER_KEY) } catch { /* rien à oublier */ } }

  // Fin de validité lue dans le jeton ; illisible, les 180 jours du serveur (même règle que la manette).
  function expOf(token) {
    try {
      const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const exp = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).exp
      if (Number.isFinite(exp)) return exp * 1000
    } catch { /* jeton opaque */ }
    return Date.now() + PLAYER_DAYS * 86400000
  }

  const apiUrl = (path) => (api && typeof api.url === 'function' ? api.url(path)
    : String(conf.API_URL || '').replace(/\/+$/, '') + '/api' + path)

  // Rend { status, data, retry } ; status 0 sans réponse (réseau coupé, serveur endormi, délai dépassé).
  async function call(path, body, token) {
    const headers = { Accept: 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : 0
    try {
      const res = await fetch(apiUrl(path), { method: 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined })
      let data = null
      try { data = await res.json() } catch { data = null }
      return { status: res.status, data, retry: Number(res.headers.get('retry-after')) || 0 }
    } catch {
      return { status: 0, data: null, retry: 0 }
    } finally {
      clearTimeout(timer)
    }
  }

  /* ---------- Connexion du joueur ---------- */

  const googleId = typeof conf.GOOGLE_CLIENT_ID === 'string' ? conf.GOOGLE_CLIENT_ID : ''
  // En local, config.js ne donne aucun identifiant Google : le seul jeton possible vient de /players/dev, comme sur la
  // manette ; le serveur le refuse hors du mode de développement.
  const devAllowed = !googleId && conf.API_URL === window.location.origin
  let gis = null
  let gisLoading = false

  function signinError(message) {
    $('porte-signin-error').textContent = message || ''
    show($('porte-signin-error'), Boolean(message))
  }

  // Google ou développement : le serveur rend { token, player: { id, name } } ; aucun compte Arcadian n'est créé.
  async function signIn(path, body) {
    signinError('')
    say('Connexion au serveur…')
    if (api && typeof api.wake === 'function') await api.wake().catch(() => null)
    const { status, data } = await call(path, body)
    say('')
    const token = data && typeof data.token === 'string' ? data.token : ''
    if (status < 200 || status > 299 || !token) {
      const message = data && typeof data.message === 'string' ? data.message : ''
      return signinError(message || 'La connexion n’a pas abouti. Réessaie dans un instant.')
    }
    const name = data.player && typeof data.player.name === 'string' ? data.player.name : ''
    try {
      local.setItem(PLAYER_KEY, JSON.stringify({ token, name, exp: expOf(token) }))
    } catch {
      return signinError('Ce navigateur refuse de garder la connexion : autorise le stockage du site, puis réessaie.')
    }
    signedIn()
  }

  // Le script de Google ne se charge qu'ici et seulement avec un identifiant ; la politique de la page (web/.htaccess,
  // celle de login.html) n'autorise que lui.
  function loadGoogle() {
    if (gis || gisLoading || !googleId) return
    gisLoading = true
    const unavailable = () => signinError('La connexion avec Google ne répond pas pour le moment. Réessaie plus tard.')
    const script = document.createElement('script')
    script.src = GOOGLE_SCRIPT
    script.async = true
    script.onerror = unavailable
    script.onload = () => {
      gis = window.google && window.google.accounts && window.google.accounts.id
      if (!gis) return unavailable()
      // auto_select : le compte déjà choisi sur cet appareil revient souvent sans un clic (ED §2.1, n° 4).
      gis.initialize({ client_id: googleId, callback: (r) => signIn('/players/google', { credential: r && r.credential }),
        auto_select: true, ux_mode: 'popup', context: 'signin' })
      drawGoogle()
    }
    document.head.appendChild(script)
  }

  // 2.14.0 (D-401, PROTOCOL §88) : ou le nom de compte de la manette, par le formulaire commun.
  let named = null
  function drawNamed() {
    const lib = window.ArcadianSignIn
    if (named || !lib || !$('porte-compte')) return
    named = lib.mount($('porte-compte'), { lead: '', note: '', primary: true, done: () => signedIn() })
  }

  function drawGoogle() {
    if (!gis) return loadGoogle()
    const box = $('porte-google')
    box.replaceChildren()
    const width = Math.max(200, Math.min(400, Math.floor(box.getBoundingClientRect().width) || 320))
    gis.renderButton(box, { type: 'standard', theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'rectangular', width, locale: 'fr' })
    gis.prompt()
  }

  function showSignin(message) {
    stopSearch()
    show($('porte-account'), false)
    show($('porte-places'), false)
    show($('porte-none'), false)
    show($('porte-stopped'), false)
    show($('porte-signin'), true)
    show($('porte-dev'), devAllowed)
    signinError(message || '')
    drawNamed()
    if (googleId) drawGoogle()
    else if (!devAllowed && !named) signinError('La connexion avec Google n’est pas disponible sur cette adresse.')
  }

  function signedIn() {
    const p = player()
    if (!p) return showSignin()
    show($('porte-signin'), false)
    $('porte-who').textContent = p.name ? `Connecté en tant que ${p.name}.` : 'Connecté.'
    show($('porte-account'), true)
    search()
  }

  // Changer de compte ou partir : le jeton est oublié et Google ne reprend plus le compte tout seul sur cet appareil.
  function leave(message) {
    forget()
    if (gis && typeof gis.disableAutoSelect === 'function') gis.disableAutoSelect()
    returnNote = ''
    say(message || '')
    showSignin()
  }

  /* ---------- Recherche des places ---------- */

  let places = new Map()
  let shape = ''
  let fetchedAt = 0
  let searchFrom = 0
  let timer = 0
  let busy = false
  let focused = ''

  // Seules les lignes bien formées comptent ; une place refusée par l'hôte n'a pas de passe.
  function rowsOf(data) {
    const list = data && Array.isArray(data.seats) ? data.seats : []
    return list.filter((r) => r && typeof r.h === 'string' && /^[0-9a-f]{16}$/.test(r.h) &&
      (r.off === true || (typeof r.pass === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(r.pass)))).slice(0, 4)
  }

  const el = (tag, cls, text) => {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text !== undefined) node.textContent = text
    return node
  }

  // NOTE 2026-12-19 (2.13.1, demande du propriétaire : des visuels parlants) : la place montre la couverture du jeu en
  //   cours (game-card.js, gameThumbs) et son étape en picto (/assets/options/groupe/etape-*.svg) ; sans ces scripts,
  //   la carte reste en mots comme avant.
  const TX = window.ArcadianTaxonomy
  const CARDS = window.ArcadianCards
  const stepPic = (step) => step === 'groupe' ? 'groupe.etape.choix' : step === 'manche' ? 'groupe.etape.partie' : 'groupe.etape.salon'
  function card(row) {
    const box = el('article', 'porte__place' + (row.off ? ' porte__place--off' : ''))
    const title = row.game && typeof row.game.title === 'string' ? row.game.title.trim() : ''
    const slug = row.game && typeof row.game.slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.game.slug) ? row.game.slug : ''
    if (title && slug && CARDS && typeof CARDS.gameThumbs === 'function') {
      const thumbs = CARDS.gameThumbs([{ slug, title }], { max: 1, className: 'porte__cover' })
      thumbs.setAttribute('aria-hidden', 'true')
      box.append(thumbs)
    }
    box.append(title ? el('h2', 'porte__game', title) : el('p', 'porte__line', 'Ton groupe choisit un jeu.'))
    if (typeof row.name === 'string' && row.name.trim()) box.append(el('p', 'porte__line', `Tu joues sous le nom ${row.name.trim()}`))
    if (STEPS[row.step]) {
      const badge = el('span', 'porte__step', STEPS[row.step])
      const src = TX && typeof TX.optionSrc === 'function' ? TX.optionSrc(stepPic(row.step)) : ''
      if (src) {
        const img = document.createElement('img')
        img.src = src
        img.alt = ''
        img.width = 24
        img.height = 24
        badge.prepend(img)
      }
      box.append(badge)
    }
    if (row.off) {
      box.append(el('p', 'porte__line muted', HOST_REFUSES))
      return box
    }
    // Deux écrans suivent déjà la place : le relais remplacera le plus ancien (§23.7.9).
    if (Number(row.screens) >= 2) box.append(el('p', 'porte__line muted', 'Deux écrans suivent déjà ta place : celui-ci remplacera le plus ancien.'))
    // NOTE 2026-12 (S7, contrat §1.5) : on n'y rejoint rien, on y est déjà : l'ordinateur regarde le groupe du membre.
    const button = el('button', 'btn btn--primary porte__open', 'Regarder ici')
    button.type = 'button'
    button.dataset.h = row.h
    button.addEventListener('click', () => open(row.h, button))
    box.append(button)
    return box
  }

  function render(rows) {
    places = new Map(rows.map((r) => [r.h, r]))
    const next = JSON.stringify(rows.map((r) => [r.h, r.game && r.game.slug, r.game && r.game.title, r.name, r.step, r.off === true, Number(r.screens) >= 2]))
    show($('porte-none'), rows.length === 0)
    show($('porte-places'), rows.length > 0)
    if (next === shape) return
    shape = next
    const had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.h : ''
    $('porte-places').replaceChildren(...rows.map(card))
    const buttons = [...$('porte-places').querySelectorAll('.porte__open')]
    const again = had && buttons.find((b) => b.dataset.h === had)
    if (again) again.focus()
    // Une seule place : focus sur son bouton, une fois par place, pour qu'Entrée suffise (ED §2.1, n° 6).
    else if (buttons.length === 1 && rows.length === 1 && focused !== buttons[0].dataset.h) {
      focused = buttons[0].dataset.h
      buttons[0].focus()
    }
  }

  // Une recherche ; rend le délai avant la suivante.
  async function lookOnce() {
    const p = player()
    if (!p) { showSignin(); return 0 }
    busy = true
    const answer = await call('/screen/seats', undefined, p.token)
    busy = false
    fetchedAt = Date.now()
    const code = answer.data && typeof answer.data.error === 'string' ? answer.data.error : ''
    if (answer.status >= 200 && answer.status < 300) {
      say('')
      render(rowsOf(answer.data))
      return EVERY_MS
    }
    if (answer.status === 401) {
      // Les passes du compte oublié ne doivent plus ouvrir la vue (open() relit `places` juste après cette recherche).
      places = new Map()
      api?.holdAccount?.()
      leave()
      signinError('Ta connexion a expiré : reconnecte-toi avec le compte de ta manette.')
      return 0
    }
    render([])
    show($('porte-none'), false)
    if (answer.status === 429) {
      say('Trop de recherches à la fois : nouvel essai dans un instant.')
      return Math.max(EVERY_MS, Math.min(answer.retry || 60, 600) * 1000)
    }
    if (code === 'RELAY_DOWN') say(RETURNS.RELAY_DOWN)
    else if (answer.status === 0) say('Serveur injoignable. Vérifie ta connexion : nouvel essai dans quelques secondes.')
    else say(UNAVAILABLE)
    return EVERY_MS
  }

  async function tick() {
    clearTimeout(timer)
    timer = 0
    if (Date.now() - searchFrom > SEARCH_MAX_MS) return stopSearch(true)
    let wait = EVERY_MS
    if (document.visibilityState !== 'hidden' && !busy) wait = await lookOnce()
    // Un second tick lancé pendant l'attente (« Chercher encore », nouvelle connexion) a pu poser sa minuterie : une
    // seule chaîne de recherches doit survivre, sinon le débit double à chaque relance.
    if (wait && searchFrom) {
      clearTimeout(timer)
      timer = setTimeout(tick, wait)
    }
  }

  function search() {
    searchFrom = Date.now()
    show($('porte-stopped'), false)
    tick()
  }

  function stopSearch(timedOut) {
    clearTimeout(timer)
    timer = 0
    searchFrom = 0
    if (timedOut) {
      show($('porte-stopped'), true)
      $('porte-again').focus()
    }
  }

  async function open(h, button) {
    button.disabled = true
    if (Date.now() - fetchedAt > PASS_FRESH_MS) await lookOnce()
    button.disabled = false
    const row = places.get(h) || (places.size === 1 ? [...places.values()][0] : null)
    if (!row || row.off || !row.pass) return
    try {
      session.setItem(ENTRY_KEY, JSON.stringify({ pass: row.pass, h: row.h }))
    } catch {
      return say('Ce navigateur refuse le stockage de l’onglet : autorise-le pour ce site, puis réessaie.')
    }
    window.location.assign(VIEW_URL)
  }

  /* ---------- Départ ---------- */

  $('porte-switch').addEventListener('click', () => leave())
  $('porte-signout').addEventListener('click', () => leave('Cet appareil n’est plus connecté à ton compte.'))
  $('porte-again').addEventListener('click', () => search())
  $('porte-dev').addEventListener('submit', (event) => {
    event.preventDefault()
    const name = $('porte-dev-name').value.trim()
    if (!name) return signinError('Indique un prénom.')
    signIn('/players/dev', { name })
  })
  // Onglet revenu au premier plan : on regarde tout de suite si la dernière recherche date.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && searchFrom && !busy && Date.now() - fetchedAt >= EVERY_MS) tick()
  })

  const params = new URLSearchParams(window.location.search)
  const back = params.get('retour')
  if (back !== null) {
    // L'adresse oublie la raison : un rechargement ne la redit pas.
    params.delete('retour')
    const rest = params.toString()
    try { window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash) } catch { /* adresse gardée */ }
  }
  if (conf.SCREENS !== true) {
    say(UNAVAILABLE)
    return
  }
  if (back && Object.prototype.hasOwnProperty.call(RETURNS, back)) returnNote = RETURNS[back]
  say()
  signedIn()
})()
