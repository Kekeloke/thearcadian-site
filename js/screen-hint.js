/* Arcadian — détection de la soirée du compte (écran distant, PROTOCOL §23.7.8).
   Rôle : sur toutes les pages du site sauf play.html, c.html, v.html et ecran.html, trouver seul la soirée où le compte
     Google de ce navigateur est assis avec son téléphone, et proposer « Voir l'écran de la soirée » dans un bandeau
     (id screen-hint) ; sur la page du compte, montrer la section « Écran distant » ([data-screen-section]) et, sans
     jeton de joueur, la ligne qui invite à se connecter avec Google ([data-screen-need-google]).
   Contrat : script classique, après /js/config.js et /js/chrome.js (api.js facultatif, seulement pour url()). Rien ne
     part si ARCADIAN.SCREENS n'est pas vrai ou sans jeton de joueur (localStorage arcadian.player, { token, name, exp },
     rangé par la manette ou par login.js). POST /api/screen/seats au chargement puis une fois par minute au plus, onglet
     visible seulement ; une ligne au moins sans `off` : bandeau. Le clic range { pass, h } en sessionStorage
     arcadian.ecran et ouvre /play.html?regard=1 ; plusieurs places : /ecran.html. « Plus tard » tait le bandeau 30 min
     (sessionStorage arcadian.ecran.later). 401 : jeton oublié, sans message.
   Invariants : le jeton de joueur ne part qu'en Authorization: Bearer, jamais dans une adresse, et jamais par
     ArcadianAPI.post, qui joindrait le jeton de session et l'effacerait sur un 401 ; le passe ne vit qu'en
     sessionStorage, le temps d'une navigation ; textes venus du serveur posés en textContent ; aucun code à taper.
   Testé par : scripts/test-porte.js. */
(() => {
  const conf = window.ARCADIAN || {}
  if (conf.SCREENS !== true) return
  const PLAYER_KEY = 'arcadian.player'
  const ENTRY_KEY = 'arcadian.ecran'
  const LATER_KEY = 'arcadian.ecran.later'
  const LATER_MS = 30 * 60 * 1000
  const EVERY_MS = 60 * 1000
  // NOTE 2026-12 : un passe vit 60 s au relais ; au-delà de 40 s, le clic en redemande un avant d'ouvrir la vue.
  const PASS_FRESH_MS = 40 * 1000
  const TIMEOUT_MS = 15000
  const VIEW_URL = '/play.html?regard=1'
  const GATE_URL = '/ecran.html'
  const BAR_ID = 'screen-hint'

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

  function apiUrl(path) {
    const api = window.ArcadianAPI
    if (api && typeof api.url === 'function') return api.url(path)
    return String(conf.API_URL || '').replace(/\/+$/, '') + '/api' + path
  }

  // Rend { status, data, retry } ; status 0 sans réponse (réseau, serveur endormi, délai dépassé).
  async function seats(token) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : 0
    try {
      const res = await fetch(apiUrl('/screen/seats'), {
        method: 'POST', headers: { Accept: 'application/json', Authorization: 'Bearer ' + token }, signal: ctrl ? ctrl.signal : undefined,
      })
      let data = null
      try { data = await res.json() } catch { data = null }
      return { status: res.status, data, retry: Number(res.headers.get('retry-after')) || 0 }
    } catch {
      return { status: 0, data: null, retry: 0 }
    } finally {
      clearTimeout(timer)
    }
  }

  // Seules les lignes bien formées comptent : un passe de 43 caractères base64url, une poignée de 16 hexadécimaux.
  function rowsOf(data) {
    const list = data && Array.isArray(data.seats) ? data.seats : []
    return list.filter((r) => r && !r.off && typeof r.pass === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(r.pass) &&
      typeof r.h === 'string' && /^[0-9a-f]{16}$/.test(r.h)).slice(0, 4)
  }

  function laterUntil() {
    const at = Number(session && session.getItem(LATER_KEY))
    return Number.isFinite(at) ? at : 0
  }

  const el = (tag, attrs, kids) => {
    const node = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'text') node.textContent = v
      else node.setAttribute(k, v)
    }
    for (const kid of kids || []) node.append(kid)
    return node
  }

  // Mêmes classes que le bandeau « Soirée en cours » de chrome.js (base.css) : le site garde une seule allure de bandeau.
  function bar() {
    const existing = document.getElementById(BAR_ID)
    if (existing) return existing
    const go = el('button', { type: 'button', class: 'btn btn--sm btn--primary', 'data-screen-open': '', text: 'Voir l’écran de la soirée' })
    const later = el('button', { type: 'button', class: 'btn btn--sm', 'data-screen-later': '', text: 'Plus tard' })
    const node = el('div', { id: BAR_ID, class: 'soiree', role: 'region', 'aria-label': 'Écran de la soirée', hidden: '' }, [
      el('div', { class: 'container soiree__in' }, [
        el('p', { class: 'soiree__info' }, [
          el('span', { class: 'soiree__live', 'aria-hidden': 'true' }),
          el('span', { class: 'screen-hint__text', 'aria-live': 'polite' }),
        ]),
        el('div', { class: 'soiree__actions' }, [go, later]),
      ]),
    ])
    go.addEventListener('click', () => open(go))
    later.addEventListener('click', () => {
      try { session.setItem(LATER_KEY, String(Date.now() + LATER_MS)) } catch { /* sans stockage : silence le temps de la page seulement */ }
      quietUntil = Date.now() + LATER_MS
      node.hidden = true
    })
    const above = document.getElementById('chrome-soiree') || document.getElementById('chrome-waking') ||
      document.querySelector('[data-chrome="nav"]')
    if (above) above.after(node)
    else document.body.prepend(node)
    return node
  }

  let rows = []
  let fetchedAt = 0
  let quietUntil = laterUntil()
  // 429 : on cesse de demander sans taire le bandeau déjà montré (son passe se redemande au clic).
  let pauseUntil = 0
  let busy = false

  function render() {
    const node = document.getElementById(BAR_ID)
    if (!rows.length || Date.now() < quietUntil) {
      if (node) node.hidden = true
      return
    }
    const shown = bar()
    const game = rows.length === 1 && rows[0].game && typeof rows[0].game.title === 'string' ? rows[0].game.title.trim() : ''
    shown.querySelector('.screen-hint__text').textContent = game
      ? `Ta soirée ${game} est en cours.`
      : 'Une soirée est en cours avec ton compte.'
    shown.hidden = false
  }

  // Page du compte : la section ne se montre que l'écran distant allumé ; la ligne Google, connecté au site sans jeton.
  function account() {
    for (const node of document.querySelectorAll('[data-screen-section]')) node.hidden = false
    const signedIn = Boolean(window.ArcadianAPI && window.ArcadianAPI.session && window.ArcadianAPI.session())
    for (const node of document.querySelectorAll('[data-screen-need-google]')) node.hidden = !(signedIn && !player())
  }

  async function look() {
    const p = player()
    account()
    if (!p || busy || document.visibilityState === 'hidden' || Date.now() < Math.max(quietUntil, pauseUntil)) return
    busy = true
    const answer = await seats(p.token)
    busy = false
    fetchedAt = Date.now()
    if (answer.status === 401) {
      // Jeton périmé, signature changée ou joueur effacé : oublié sans message, la manette ou login.js en rangera un neuf.
      forget()
      rows = []
      account()
    } else if (answer.status === 429) {
      pauseUntil = Date.now() + Math.min(answer.retry || 60, 600) * 1000
    } else if (answer.status >= 200 && answer.status < 300) {
      rows = rowsOf(answer.data)
    }
    // 404 (écran distant éteint ou serveur 2.11), 503 (relais absent, serveur qui se réveille), réseau : on garde l'état
    // d'avant et l'on réessaie à la minute suivante, sans rien dire.
    render()
  }

  async function open(button) {
    if (rows.length > 1) return window.location.assign(GATE_URL)
    button.disabled = true
    if (Date.now() - fetchedAt > PASS_FRESH_MS) {
      const p = player()
      const answer = p ? await seats(p.token) : null
      fetchedAt = Date.now()
      rows = answer && answer.status >= 200 && answer.status < 300 ? rowsOf(answer.data) : []
    }
    button.disabled = false
    const row = rows[0]
    if (rows.length !== 1 || !row) return window.location.assign(GATE_URL)
    try {
      session.setItem(ENTRY_KEY, JSON.stringify({ pass: row.pass, h: row.h }))
    } catch {
      // Sans sessionStorage, la vue n'aurait pas de passe : la porte expliquera.
      return window.location.assign(GATE_URL)
    }
    window.location.assign(VIEW_URL)
  }

  function start() {
    look()
    setInterval(look, EVERY_MS)
    // Un onglet revenu au premier plan regarde tout de suite, s'il n'a rien demandé depuis une minute.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - fetchedAt >= EVERY_MS) look()
    })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
