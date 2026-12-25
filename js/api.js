/* Arcadian — client de l'API REST (PROTOCOL.md §5). Script classique, à charger après /js/config.js.

   window.ArcadianAPI
     url(path)                  adresse complète ; '/games' et '/api/games' désignent la même route
     get(path) post(path, body) put(path, body) del(path)
                                -> Promise du corps décodé (objet JSON, ou texte pour /games/:slug/code)
     sse(path, body, onEvent)   POST en flux SSE ; onEvent(event, data) à chaque événement ('step', 'done', 'fail')
                                -> Promise du dernier événement { event, data }, ou null si le flux était vide
     session()                  -> { token, user } | null
     setSession(s)              enregistre la session ; null l'efface
     logout(to = '/')           efface la session puis ouvre `to` ; logout(null) reste sur la page
     requireAuth()              -> session, ou null après redirection vers /login.html?next=...
     me()                       -> Promise de l'utilisateur à jour { id, name, email, credits }, ou null si non connecté ;
                                   credits : DEPRECATED 2026-12 (S46), rendu par le serveur, plus affiché par le site
     wake()                     -> Promise du corps de GET /api/health, quand le serveur répond ; à appeler avant une écriture

   Toute erreur est une Error { status, message, fromApi, data? } : status 0 = serveur injoignable,
   message en français prêt à afficher, fromApi = la réponse porte le corps JSON { error, message } de notre API
   (un 404 de la plateforme d'hébergement n'en a pas), data = corps de la réponse (le `report` d'un 422, par exemple).
   Chaque changement de session émet l'événement window 'arcadian:session' (detail = session ou null).

   Réveil du serveur : une lecture (GET) qui échoue (réseau, délai, 502, 503, 504) est relancée pendant 90 s au plus.
   Événements window, detail = { elapsed } en millisecondes : 'arcadian:waking' au début de l'attente,
   'arcadian:waking-tick' chaque seconde, puis 'arcadian:awake' à la première vraie réponse, ou
   'arcadian:unreachable' si plus aucune lecture n'attend et que la dernière a renoncé. */
(() => {
  const STORAGE_KEY = 'arcadian.session'
  const SESSION_EVENT = 'arcadian:session'

  const FALLBACK_MESSAGES = {
    0: 'Serveur injoignable. Vérifie ta connexion puis réessaie.',
    400: 'Requête invalide.',
    401: 'Connecte-toi pour continuer.',
    // DEPRECATED 2026-12 (S46) : 402 ne venait que du Studio (crédits), retiré du site ; gardé pour un serveur d'avant.
    402: 'Crédits insuffisants.',
    403: 'Cette action ne t’est pas permise.',
    404: 'Introuvable.',
    409: 'Cette action entre en conflit avec l’état actuel.',
    413: 'Contenu trop volumineux.',
    422: 'Le jeu ne passe pas la validation.',
    429: 'Trop de demandes à la fois. Réessaie dans un instant.',
  }

  // NOTE 2026-11 : l'instance gratuite qui porte l'API s'endort sans visite et met environ 45 s à repartir ; pendant ce
  // temps, la plateforme répond 502, 503, 504 ou garde la connexion ouverte sans rien dire. Les lectures patientent ici,
  // pour toutes les pages à la fois. Les écritures non : rejouer un POST pourrait l'appliquer deux fois, d'où wake().
  const WAKE_BUDGET_MS = 90000
  const RETRY_DELAYS_MS = [1000, 2000, 3000, 5000]
  const ATTEMPT_TIMEOUT_MS = 15000
  // Sur cette plateforme, une lecture qui tarde sans échouer est déjà un serveur en train de démarrer.
  const SLOW_MS = 3000
  const TICK_MS = 1000
  const RETRY_STATUSES = [502, 503, 504]

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }))

  // Les lectures en attente du réveil : le bandeau reste tant qu'il en reste une et qu'aucune réponse n'est arrivée.
  const waiting = new Set()
  let wakingSince = 0
  let tickTimer = 0

  const wakingDetail = () => ({ elapsed: Date.now() - wakingSince })

  function markWaiting(token, startedAt) {
    waiting.add(token)
    if (wakingSince) return
    wakingSince = startedAt
    emit('arcadian:waking', wakingDetail())
    tickTimer = setInterval(() => emit('arcadian:waking-tick', wakingDetail()), TICK_MS)
  }

  function endWaking(name) {
    clearInterval(tickTimer)
    const detail = wakingDetail()
    wakingSince = 0
    emit(name, detail)
  }

  // Une seule vraie réponse prouve que le serveur est debout : les autres lectures en attente aboutiront d'elles-mêmes.
  function answered(token) {
    waiting.delete(token)
    if (wakingSince) endWaking('arcadian:awake')
  }

  function gaveUp(token) {
    waiting.delete(token)
    if (wakingSince && !waiting.size) endWaking('arcadian:unreachable')
  }

  async function fetchWithin(target, init, ms) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), ms)
    try {
      return await fetch(target, Object.assign({}, init, { signal: controller.signal }))
    } finally {
      clearTimeout(timer)
    }
  }

  // Rend la première réponse qui ne vient pas d'un serveur endormi ; au bout du budget, la dernière réponse
  // reçue (un 503, par exemple) ou une exception si aucune n'est arrivée.
  async function patientFetch(target, init) {
    const token = {}
    const startedAt = Date.now()
    const slow = setTimeout(() => markWaiting(token, startedAt), SLOW_MS)
    try {
      for (let tries = 0; ; tries++) {
        const left = WAKE_BUDGET_MS - (Date.now() - startedAt)
        let res = null
        try { res = await fetchWithin(target, init, Math.max(1000, Math.min(ATTEMPT_TIMEOUT_MS, left))) } catch { res = null }
        if (res && !RETRY_STATUSES.includes(res.status)) {
          answered(token)
          return res
        }
        const pause = RETRY_DELAYS_MS[Math.min(tries, RETRY_DELAYS_MS.length - 1)]
        if (Date.now() - startedAt + pause >= WAKE_BUDGET_MS) {
          gaveUp(token)
          if (res) return res
          throw new Error('serveur injoignable')
        }
        markWaiting(token, startedAt)
        await sleep(pause)
      }
    } finally {
      clearTimeout(slow)
    }
  }

  // La navigation privée ou un réglage strict peuvent interdire localStorage : la session vit alors le temps de la page.
  let persistent = true
  let memory = null
  const storage = {
    read() {
      if (persistent) {
        try { return window.localStorage.getItem(STORAGE_KEY) } catch { persistent = false }
      }
      return memory
    },
    write(value) {
      memory = value
      if (!persistent) return
      try {
        if (value === null) window.localStorage.removeItem(STORAGE_KEY)
        else window.localStorage.setItem(STORAGE_KEY, value)
      } catch {
        persistent = false
      }
    },
  }

  function url(path) {
    const base = String((window.ARCADIAN && window.ARCADIAN.API_URL) || '').replace(/\/+$/, '')
    const p = String(path).startsWith('/') ? String(path) : '/' + path
    // Les deux écritures circulent dans le code des pages ; les accepter évite un /api/api silencieux.
    return base + (p === '/api' || p.startsWith('/api/') || p.startsWith('/api?') ? p : '/api' + p)
  }

  function session() {
    const raw = storage.read()
    if (!raw) return null
    try {
      const s = JSON.parse(raw)
      return s && typeof s.token === 'string' && s.token ? { token: s.token, user: s.user || null } : null
    } catch {
      return null
    }
  }

  function setSession(s) {
    const valid = s && typeof s.token === 'string' && s.token
    storage.write(valid ? JSON.stringify({ token: s.token, user: s.user || null }) : null)
    window.dispatchEvent(new CustomEvent(SESSION_EVENT, { detail: session() }))
  }

  function apiError(status, data) {
    const fromBody = data && typeof data === 'object'
      ? (typeof data.message === 'string' && data.message) ||
        (typeof data.error === 'string' && data.error) ||
        (data.error && typeof data.error.message === 'string' && data.error.message)
      : ''
    const fallback = FALLBACK_MESSAGES[status] || (status >= 500 ? 'Le serveur a rencontré une erreur. Réessaie dans un instant.' : 'La demande a échoué.')
    const err = new Error(fromBody || fallback)
    err.name = 'ApiError'
    err.status = status
    err.fromApi = Boolean(data && typeof data === 'object' && (data.error || typeof data.message === 'string'))
    if (data && typeof data === 'object') err.data = data
    return err
  }

  async function decode(res) {
    if (res.status === 204) return null
    const type = res.headers.get('content-type') || ''
    if (type.includes('json')) {
      try { return await res.json() } catch { return null }
    }
    return res.text()
  }

  async function send(method, path, body, accept) {
    const headers = { Accept: accept }
    const s = session()
    if (s) headers.Authorization = 'Bearer ' + s.token
    const init = { method, headers }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    let res
    try {
      res = method === 'GET' ? await patientFetch(url(path), init) : await fetch(url(path), init)
    } catch {
      throw apiError(0)
    }
    if (method !== 'GET' && !RETRY_STATUSES.includes(res.status)) answered(null)
    if (res.ok) return res
    // Un 401 malgré un jeton signifie qu'il a expiré : le garder ferait croire à l'en-tête que l'on est connecté.
    const now = session()
    if (res.status === 401 && s && now && now.token === s.token) setSession(null)
    throw apiError(res.status, await decode(res))
  }

  const request = async (method, path, body) => decode(await send(method, path, body, 'application/json'))
  const get = (path) => request('GET', path)
  const post = (path, body) => request('POST', path, body === undefined ? {} : body)
  const put = (path, body) => request('PUT', path, body === undefined ? {} : body)
  const del = (path) => request('DELETE', path)

  // EventSource ne sait ni poster un corps ni envoyer l'en-tête Authorization : le flux est lu à la main.
  function sseParser(emit) {
    let buffer = ''
    let event = 'message'
    let lines = []
    const flush = () => {
      if (lines.length) {
        const raw = lines.join('\n')
        let data = raw
        try { data = JSON.parse(raw) } catch { /* donnée en texte brut */ }
        emit(event, data)
      }
      event = 'message'
      lines = []
    }
    const feed = (line) => {
      if (line === '') return flush()
      if (line[0] === ':') return
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'event') event = value
      else if (field === 'data') lines.push(value)
    }
    return (text, last) => {
      buffer += text
      // Un \r en fin de morceau peut être la première moitié d'un \r\n coupé par le réseau.
      const held = !last && buffer.endsWith('\r') ? '\r' : ''
      const parts = buffer.slice(0, buffer.length - held.length).split(/\r\n|\n|\r/)
      buffer = parts.pop() + held
      parts.forEach(feed)
      if (last) {
        if (buffer) feed(buffer)
        buffer = ''
        // Un serveur qui ferme sans ligne vide finale ne doit pas faire perdre l'événement `done`.
        flush()
      }
    }
  }

  async function sse(path, body, onEvent) {
    const res = await send('POST', path, body === undefined ? {} : body, 'text/event-stream')
    let lastEvent = null
    const push = sseParser((event, data) => {
      lastEvent = { event, data }
      if (typeof onEvent === 'function') onEvent(event, data)
    })
    if (!res.body) {
      push(await res.text(), true)
      return lastEvent
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    try {
      for (;;) {
        let chunk
        // Seule une coupure du flux devient une erreur d'API ; une exception du rappel de la page remonte telle quelle.
        try { chunk = await reader.read() } catch { throw apiError(0) }
        if (chunk.done) break
        push(decoder.decode(chunk.value, { stream: true }), false)
      }
      push(decoder.decode(), true)
    } finally {
      reader.cancel().catch(() => {})
    }
    return lastEvent
  }

  // NOTE 2026-12-23 (2.13.3, E17, PROTOCOL §70.5) : à appeler avant d'oublier un jeton de joueur refusé par le serveur. La
  //   manette sait alors à quel compte appartiennent les réglages d'hôte de ce téléphone : ils l'attendent, pour lui seul.
  const LEFT_KEY = 'arcadian.reglages.parti'
  function holdAccount() {
    try {
      const part = JSON.parse(window.localStorage.getItem('arcadian.player')).token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const { a } = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)))
      if (/^[0-9a-f]{32}$/.test(a)) window.localStorage.setItem(LEFT_KEY, 'c:' + a)
    } catch { /* pas de compte, ou jeton d'avant sans étiquette : rien à attendre */ }
  }

  function logout(to = '/') {
    setSession(null)
    // v1.14 (PROTOCOL §23.7.8) : se déconnecter du site oublie aussi le jeton de joueur rangé par la connexion Google
    //   (login.js) ; sur ce même appareil, la manette reproposera Google. Une session échue (401) ne passe pas par ici.
    try { window.localStorage.removeItem('arcadian.player') } catch { /* stockage refusé : rien à oublier */ }
    // NOTE 2026-12 (2.13, PROTOCOL §23.7.11) : ni drapeau « connexion perdue » ni places partagées entre onglets après
    //   une déconnexion voulue : un autre utilisateur de l'ordinateur ne doit rien en voir.
    for (const key of ['arcadian.player.lost', 'arcadian.seats.last', LEFT_KEY]) {
      try { window.localStorage.removeItem(key) } catch { /* stockage refusé : rien à oublier */ }
    }
    // Branchée telle quelle sur un clic, la fonction reçoit l'événement à la place de la destination.
    if (to !== null) window.location.assign(typeof to === 'string' ? to : '/')
  }

  function requireAuth() {
    const s = session()
    if (s) return s
    const here = window.location.pathname + window.location.search + window.location.hash
    // replace : la page protégée ne doit pas rester dans l'historique, sinon « Précédent » y renvoie en boucle.
    window.location.replace('/login.html?next=' + encodeURIComponent(here))
    return null
  }

  // L'en-tête et la page demandent souvent le profil au même instant : une seule requête sert les deux.
  let pendingMe = null
  function me() {
    if (!pendingMe) pendingMe = fetchMe().finally(() => { pendingMe = null })
    return pendingMe
  }

  async function fetchMe() {
    const s = session()
    if (!s) return null
    let data
    try {
      data = await get('/me')
    } catch (err) {
      if (err.status === 401) return null
      throw err
    }
    const user = data && data.user ? data.user : null
    const current = session()
    // La session a pu changer pendant l'appel (déconnexion dans un autre onglet) : ne pas la ressusciter.
    if (user && current && current.token === s.token) setSession({ token: s.token, user })
    return user
  }

  // Plusieurs écritures lancées ensemble n'ont besoin que d'une preuve de vie : elles partagent la même attente.
  let pendingWake = null
  function wake() {
    if (!pendingWake) pendingWake = get('/health').finally(() => { pendingWake = null })
    return pendingWake
  }

  window.ArcadianAPI = { url, get, post, put, del, sse, session, setSession, holdAccount, logout, requireAuth, me, wake }
})()
