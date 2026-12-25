/* Arcadian — partie en cours du compte, en haut de toutes les pages du site (PROTOCOL §23.7.8 et §23.7.11).
   Rôle : trouver seul la partie où le compte Google de ce navigateur tient une place avec son téléphone, et le dire en
     haut de la page (bandeau id screen-hint) : « Partie en cours : {jeu}, {étape} » et « Rejoindre », qui ouvre l'écran
     distant où l'on joue aussi au clavier ; dire aussi qu'une connexion Google a expiré (état lost) ou qu'un compte
     connecté par e-mail n'a pas de joueur Google (état google). Sur la page du compte, montrer la section « Écran
     distant » ([data-screen-section]) et la ligne [data-screen-need-google].
   Contrat : script classique, après /js/config.js et /js/chrome.js (api.js facultatif). Rien ne part si
     ARCADIAN.SCREENS n'est pas vrai. POST /api/screen/seats au chargement, au retour sur l'onglet (plus de 3 s après la
     dernière réponse), puis toutes les 10 s, onglet visible seulement ; réponse partagée entre onglets en localStorage
     arcadian.seats.last, sans passe ni jeton. Clic : { pass, h } en sessionStorage arcadian.ecran puis
     /play.html?regard=1 ; plusieurs places : /ecran.html. « Plus tard » : 30 min pour ce qu'on voit (sessionStorage
     arcadian.ecran.later), 7 jours pour l'état google (localStorage arcadian.ecran.later.google). Jeton expiré ou 401 :
     drapeau localStorage arcadian.player.lost { reason, at, name }, dit dans le bandeau.
   Invariants : le jeton de joueur ne part qu'en Authorization: Bearer, jamais dans une adresse ni dans un partage, et
     jamais par ArcadianAPI.post, qui joindrait le jeton de session et l'effacerait sur un 401 ; le passe ne quitte pas
     l'onglet (mémoire, puis sessionStorage le temps d'une navigation) ; textes posés en textContent ; aucun code à taper.
   NOTE 2026-12 (2.13.2) : quand la place du compte est dans le groupe que cet ordinateur tient (ArcadianGroupLife.holdsSeat
     de chrome.js), ou que la connexion Google est perdue alors qu'un groupe vivant s'annonce, ce bandeau se tait : le
     bandeau du groupe (ruban de groupe-ruban.js, ou #chrome-soiree) porte « Regarder ici » ou « Se reconnecter », reçus par
     window.ArcadianScreenHint et l'événement « arcadian:screen-hint ». Ce bandeau ne colle plus sous l'en-tête.
   Testé par : scripts/test-partie-en-cours.js, scripts/test-porte.js, scripts/test-groupe-acces.js (bandeau confié). */
(() => {
  const conf = window.ARCADIAN || {}
  if (conf.SCREENS !== true) return
  const PLAYER_KEY = 'arcadian.player'
  const LOST_KEY = 'arcadian.player.lost'
  const SHARE_KEY = 'arcadian.seats.last'
  const ENTRY_KEY = 'arcadian.ecran'
  const LATER_KEY = 'arcadian.ecran.later'
  const LATER_GOOGLE_KEY = 'arcadian.ecran.later.google'
  const LATER_MS = 30 * 60 * 1000
  const LATER_GOOGLE_MS = 7 * 24 * 3600 * 1000
  // NOTE 2026-12 (2.13) : 10 s au lieu de 60 (décision D-05) ; quatre onglets qui se partagent la réponse restent sous
  //   le plafond de 20 demandes par minute et par joueur du serveur (§23.7.9).
  const EVERY_MS = 10 * 1000
  const BACK_MS = 3 * 1000
  const SHARE_FRESH_MS = 8 * 1000
  // Un passe vit 60 s au relais ; au-delà de 40 s, ou venu d'un autre onglet (sans passe), le clic en redemande un.
  const PASS_FRESH_MS = 40 * 1000
  const TIMEOUT_MS = 15000
  const VIEW_URL = '/play.html?regard=1'
  const GATE_URL = '/ecran.html'
  const LOGIN_PATH = '/login.html'
  const BAR_ID = 'screen-hint'
  const GROUP = (window.ArcadianTaxonomy && window.ArcadianTaxonomy.WORDS && window.ArcadianTaxonomy.WORDS.group) || 'groupe'
  // Étapes de `seats.step` (§23.7.2), dans les mots de l'écran de l'hôte ; recopiées telles quelles dans ecran.js (STEPS),
  //   comparées par scripts/test-partie-en-cours.js.
  // NOTE 2026-12 (S7, PROTOCOL §40.9) : `groupe`, le groupe sans jeu choisi, se dit « Choix du jeu ».
  // NOTE 2026-12 (2.13.1, S9, PROTOCOL §43) : `terrain` ajouté, `reglages` se dit « Règles », Mises avant Persos (le perso
  //   en dernier) ; `prereglage` reste lisible pour un écran 2.13.0 (DEPRECATED 2026-12 : plus montrée par l'hôte).
  // NOTE 2026-12 (2.13.1, S38 bis, S33, S41, PROTOCOL §54) : étapes par catégories dans l'ordre figé (Objectif, Rythme,
  //   Terrain, Règles, Mort, Bonus de départ), Persos puis Paris ; « Mises » devient « Paris » (pari ouvert par un joueur,
  //   mise commune DEPRECATED 2026-12) ; `pret` n'est plus jouée (personne n'attend « prêt »), lisible pour un écran d'avant.
  // NOTE 2026-12 (2.13.2) : `mort` et `depart` se disent « Règles » et « Stats », comme PAGES.STEP_LABELS du noyau
  //   (S87, S99 ; « Mort » et « Bonus de départ » DEPRECATED 2026-12) ; test-partie-en-cours.js les compare.
  const STEP_LABELS = { groupe: 'Choix du jeu', accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', objectif: 'Objectif', rythme: 'Rythme', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles', mort: 'Règles', depart: 'Stats', persos: 'Skins', mises: 'Paris', pret: 'Lancement', manche: 'Manche', podium: 'Podium' }
  // Liste fermée (§23.7.11, n° 6) : un drapeau écrit par une autre page ne fait dire au bandeau que l'un de ces textes.
  const LOST_TEXTS = {
    expired: 'Ta connexion a expiré sur cet ordinateur.',
    unknown: 'Le serveur a oublié ta connexion sur cet ordinateur.',
    other: 'Ta connexion n’est plus reconnue sur cet ordinateur.',
  }

  const store = (kind) => { try { return window[kind] } catch { return null } }
  const local = store('localStorage')
  const session = store('sessionStorage')
  const readJson = (where, key) => { try { return JSON.parse(where && where.getItem(key)) } catch { return null } }
  const writeJson = (where, key, value) => { try { where.setItem(key, JSON.stringify(value)) } catch { /* stockage refusé */ } }
  const drop = (where, key) => { try { where.removeItem(key) } catch { /* rien à oublier */ } }

  // Jeton de joueur valable, ou null. Un jeton périmé n'est plus oublié en silence : il devient le drapeau « perdu ».
  function player() {
    const p = readJson(local, PLAYER_KEY)
    if (!p || typeof p.token !== 'string' || !p.token) return null
    if (Number(p.exp) > Date.now()) {
      if (local && local.getItem(LOST_KEY) !== null) drop(local, LOST_KEY)
      return p
    }
    markLost('expired', p.name)
    return null
  }

  function markLost(reason, name) {
    const why = ['expired', 'invalid', 'unknown', 'missing'].includes(reason) ? reason : 'invalid'
    const flag = { reason: why, at: Date.now() }
    if (typeof name === 'string' && name.trim()) flag.name = name.trim().slice(0, 24)
    writeJson(local, LOST_KEY, flag)
    window.ArcadianAPI?.holdAccount?.()
    drop(local, PLAYER_KEY)
    drop(local, SHARE_KEY)
  }

  function lost() {
    const flag = readJson(local, LOST_KEY)
    return flag && typeof flag === 'object' && typeof flag.reason === 'string' ? flag : null
  }

  function apiUrl(path) {
    const api = window.ArcadianAPI
    if (api && typeof api.url === 'function') return api.url(path)
    return String(conf.API_URL || '').replace(/\/+$/, '') + '/api' + path
  }

  const signedIn = () => Boolean(window.ArcadianAPI && typeof window.ArcadianAPI.session === 'function' && window.ArcadianAPI.session())
  const onLoginPage = () => window.location.pathname === LOGIN_PATH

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

  // Seules les lignes bien formées comptent : une poignée de 16 hexadécimaux, un passe de base64url quand l'hôte permet
  // les écrans. Une ligne partagée par un autre onglet n'a jamais de passe (withPass faux) et passe par le même filtre.
  function cleanRow(r, withPass) {
    if (!r || typeof r !== 'object' || typeof r.h !== 'string' || !/^[0-9a-f]{16}$/.test(r.h)) return null
    const off = r.off === true
    const pass = withPass && !off && typeof r.pass === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(r.pass) ? r.pass : ''
    if (withPass && !off && !pass) return null
    const g = r.game && typeof r.game === 'object' ? r.game : null
    const title = g && typeof g.title === 'string' ? g.title.trim().slice(0, 48) : ''
    const slug = g && typeof g.slug === 'string' && /^[a-z0-9-]{2,40}$/.test(g.slug) ? g.slug : ''
    return {
      h: r.h, pass, off,
      game: title ? { slug, title } : null,
      name: typeof r.name === 'string' ? r.name.trim().slice(0, 12) : '',
      step: Object.prototype.hasOwnProperty.call(STEP_LABELS, r.step) ? r.step : null,
    }
  }

  function rowsOf(data) {
    const list = data && Array.isArray(data.seats) ? data.seats : []
    return list.map((r) => cleanRow(r, true)).filter(Boolean).slice(0, 4)
  }

  function share(list) {
    writeJson(local, SHARE_KEY, { at: Date.now(), rows: list.map(({ h, game, name, step, off }) => ({ h, game, name, step, off })) })
  }

  function shared() {
    const s = readJson(local, SHARE_KEY)
    const at = s && Number(s.at)
    if (!Number.isFinite(at) || !Array.isArray(s.rows)) return null
    return { at, rows: s.rows.map((r) => cleanRow(r, false)).filter(Boolean).slice(0, 4) }
  }

  // « Plus tard » tait ce qu'on voyait (une place, un ensemble de places, l'état lost) ; autre chose le refait paraître.
  function silenced(key) {
    if (key === 'google') {
      const g = readJson(local, LATER_GOOGLE_KEY)
      return Boolean(g && Number(g.until) > Date.now())
    }
    const l = readJson(session, LATER_KEY)
    return Boolean(l && Number(l.until) > Date.now() && l.key === key)
  }

  function silence(key) {
    if (key === 'google') writeJson(local, LATER_GOOGLE_KEY, { until: Date.now() + LATER_GOOGLE_MS })
    else writeJson(session, LATER_KEY, { until: Date.now() + LATER_MS, key })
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

  // Les règles propres au bandeau voyagent avec le script, comme celles du menu de chrome.js : base.css garde l'allure
  // commune (.soiree).
  // NOTE 2026-12 (2.13.1, AV-14) : l'invitation « Tu es connecté par e-mail » et la connexion perdue ne collent plus :
  // collées, elles prenaient le quart de l'écran à 390 × 844 et 40 % au pliant 717 × 512 sur chaque page. Elles restent
  // dans le flux, sous l'en-tête, et perdent leur seconde ligne sous 960 px.
  // NOTE 2026-12 (2.13.2) : une partie en cours ne colle plus non plus. Collé sous la barre de navigation, le bandeau de
  //   deux lignes recouvrait en défilant le titre et le texte de la page (vu dans Edge à 1445 px, /groupes.html, règle
  //   Y15) ; dans le flux, il ne recouvre rien. Sans règle à lui, un bouton caché (.btn, display: inline-flex de
  //   base.css) restait visible : « Se reconnecter » paraissait à côté de « Regarder ici ».
  const STYLE = `
#screen-hint .btn[hidden] { display: none; }
#screen-hint .screen-hint__text { font-weight: 700; }
#screen-hint .screen-hint__sub { flex-basis: 100%; color: var(--muted); font-size: 13px; }
#screen-hint[data-state='off'] { box-shadow: inset 3px 0 0 var(--muted); }
#screen-hint[data-state='off'] .soiree__live { background: var(--muted); box-shadow: none; animation: none; }
#screen-hint[data-state='lost'] .soiree__live, #screen-hint[data-state='google'] .soiree__live { background: var(--warning); box-shadow: none; animation: none; }
@media (max-width: 959px) { #screen-hint[data-state='lost'] .screen-hint__sub, #screen-hint[data-state='google'] .screen-hint__sub { display: none; } }
`

  let rows = []
  // Heure de la réponse qui a donné les passes de cet onglet (0 : lignes venues d'un autre onglet, sans passe).
  let passAt = 0
  // Heure de la dernière réponse connue, de cet onglet ou d'un autre.
  let seenAt = 0
  // 429 : on cesse de demander sans taire le bandeau déjà montré (son passe se redemande au clic).
  let pauseUntil = 0
  let busy = false

  // Ce que ce bandeau confie au bandeau du groupe (chrome.js, screenParts), ou null : place du compte dans le groupe que
  // cet ordinateur tient, ou connexion perdue pendant qu'un groupe vivant s'annonce. Sans chrome.js, rien n'est confié.
  let merged = null
  let mergedKey = 'null'
  function mergedOf(s) {
    const life = window.ArcadianGroupLife
    if (!s || !life || typeof life.holdsSeat !== 'function') return null
    if (s.kind === 'lost') {
      return life.state().live === true ? { kind: 'lost', note: LOST_TEXTS[s.flag.reason] || LOST_TEXTS.other, watch: false, relogin: nextHref() } : null
    }
    if ((s.kind !== 'one' && s.kind !== 'off') || !life.holdsSeat({ name: s.row.name, game: s.row.game ? s.row.game.title : '' })) return null
    if (s.kind === 'off') return { kind: 'off', note: 'L’hôte n’autorise pas les autres écrans.', watch: false, relogin: '' }
    return { kind: 'one', note: s.row.name ? `Ta place : ${s.row.name}` : '', watch: true, relogin: '' }
  }

  function publish(m) {
    const key = JSON.stringify(m)
    if (key === mergedKey) return
    mergedKey = key
    merged = m
    window.dispatchEvent(new CustomEvent('arcadian:screen-hint', { detail: m }))
  }

  // Ce que dit le bandeau, ou null. key sert à « Plus tard » : une autre place, ou un autre état, le refait paraître.
  function stateOf() {
    if (player()) {
      if (!rows.length) return null
      if (rows.length > 1) return { kind: 'many', key: 'seats:' + rows.map((r) => r.h).sort().join(',') }
      return { kind: rows[0].off ? 'off' : 'one', key: 'seat:' + rows[0].h, row: rows[0] }
    }
    if (onLoginPage()) return null
    const flag = lost()
    if (flag) return { kind: 'lost', key: 'lost', flag }
    if (signedIn()) return { kind: 'google', key: 'google' }
    return null
  }

  // NOTE 2026-12 (PROTOCOL §36.6) : ?google=1 obligatoire. Les états « google » et « lost » s'affichent à un compte
  //   encore connecté au site, que login.js renvoie aussitôt vers ?next= sans ce drapeau : le bouton rechargeait la page.
  function nextHref() {
    const here = window.location.pathname + window.location.search
    return LOGIN_PATH + '?google=1' + (here === '/' ? '' : '&next=' + encodeURIComponent(here))
  }

  function bar() {
    const existing = document.getElementById(BAR_ID)
    if (existing) return existing
    if (!document.getElementById('screen-hint-style')) document.head.append(el('style', { id: 'screen-hint-style', text: STYLE }))
    const go = el('button', { type: 'button', class: 'btn btn--sm btn--primary', 'data-screen-open': '' })
    const relogin = el('a', { class: 'btn btn--sm btn--primary', 'data-screen-relogin': '', href: LOGIN_PATH })
    const later = el('button', { type: 'button', class: 'btn btn--sm', 'data-screen-later': '', text: 'Plus tard' })
    const node = el('div', { id: BAR_ID, class: 'soiree screen-hint', role: 'region', 'aria-label': 'Ton ' + GROUP, hidden: '' }, [
      el('div', { class: 'container soiree__in' }, [
        el('p', { class: 'soiree__info', 'aria-live': 'polite' }, [
          el('span', { class: 'soiree__live', 'aria-hidden': 'true' }),
          el('span', { class: 'screen-hint__text' }),
          el('span', { class: 'screen-hint__sub' }),
        ]),
        el('div', { class: 'soiree__actions' }, [go, relogin, later]),
      ]),
    ])
    go.addEventListener('click', () => open(go))
    later.addEventListener('click', () => {
      const s = stateOf()
      if (s) silence(s.key)
      node.hidden = true
    })
    const above = document.getElementById('chrome-soiree') || document.getElementById('chrome-waking') ||
      document.querySelector('[data-chrome="nav"]')
    if (above) above.after(node)
    else document.body.prepend(node)
    return node
  }

  // NOTE 2026-12 (S7, contrat §1.5) : le compte est membre d'un groupe ; l'ordinateur y est un visionneur rattaché à sa
  //   place (« Regarder ici ») : « Partie en cours » devient « Ton groupe ».
  function placeLine(row) {
    const step = row.step && row.step !== 'groupe' ? STEP_LABELS[row.step] : ''
    if (!row.game) return `Ton ${GROUP} choisit un jeu`
    return step ? `Ton ${GROUP} joue à ${row.game.title} · ${step}` : `Ton ${GROUP} joue à ${row.game.title}`
  }

  function render() {
    const node = document.getElementById(BAR_ID)
    const s = stateOf()
    const m = mergedOf(s)
    publish(m)
    if (!s || m || silenced(s.key)) {
      if (node) node.hidden = true
      return
    }
    const shown = bar()
    const p = readJson(local, PLAYER_KEY)
    const who = p && typeof p.name === 'string' && p.name.trim() ? ` Compte : ${p.name.trim().slice(0, 24)}.` : ''
    let text = ''
    let sub = ''
    if (s.kind === 'one') {
      text = placeLine(s.row)
      sub = (s.row.name ? `Ta place : ${s.row.name}. ` : '') + 'Regarde la partie sur cet ordinateur et joue aussi au clavier ; ton téléphone reste ta manette.' + who
    } else if (s.kind === 'off') {
      text = placeLine(s.row)
      sub = 'L’hôte n’autorise pas les autres écrans pour ce ' + GROUP + '.' + who
    } else if (s.kind === 'many') {
      text = `${rows.length} places avec ton compte`
      sub = 'Choisis celle à regarder ici.' + who
    } else if (s.kind === 'lost') {
      text = LOST_TEXTS[s.flag.reason] || LOST_TEXTS.other
      sub = 'Reconnecte-toi pour retrouver tes parties en cours.'
    } else {
      text = 'Tu es connecté par e-mail.'
      sub = 'Pour retrouver ici tes parties en cours, connecte-toi aussi ici.'
    }
    shown.dataset.state = s.kind
    shown.querySelector('.screen-hint__text').textContent = text
    shown.querySelector('.screen-hint__sub').textContent = sub
    const go = shown.querySelector('[data-screen-open]')
    go.hidden = !(s.kind === 'one' || s.kind === 'many')
    go.textContent = s.kind === 'many' ? 'Choisir' : 'Regarder ici'
    const relogin = shown.querySelector('[data-screen-relogin]')
    relogin.hidden = !(s.kind === 'lost' || s.kind === 'google')
    relogin.textContent = s.kind === 'google' ? 'Relier Google' : 'Se reconnecter'
    relogin.setAttribute('href', nextHref())
    shown.hidden = false
  }

  // Page du compte : la section ne se montre que l'écran distant allumé ; la ligne Google, connecté au site sans jeton.
  function account() {
    for (const node of document.querySelectorAll('[data-screen-section]')) node.hidden = false
    for (const node of document.querySelectorAll('[data-screen-need-google]')) node.hidden = !(signedIn() && !player())
  }

  // fresh : âge au-delà duquel une réponse (de cet onglet ou d'un autre) se redemande ; 8 s au rythme des 10 s, 3 s au
  // retour sur l'onglet.
  async function look(fresh) {
    account()
    const p = player()
    if (!p) {
      rows = []
      return render()
    }
    if (busy || document.visibilityState === 'hidden' || Date.now() < pauseUntil) return render()
    const other = shared()
    if (other && other.at > seenAt) {
      seenAt = other.at
      rows = other.rows
      passAt = 0
    }
    if (Date.now() - seenAt < fresh) return render()
    busy = true
    const answer = await seats(p.token)
    busy = false
    if (answer.status === 401) {
      // NOTE 2026-12 (2.13) : plus d'oubli silencieux (C3 de la note 03) : le bandeau dit de se reconnecter.
      markLost(answer.data && answer.data.reason, p.name)
      rows = []
      account()
    } else if (answer.status === 429) {
      pauseUntil = Date.now() + Math.min(answer.retry || 60, 600) * 1000
    } else if (answer.status >= 200 && answer.status < 300) {
      rows = rowsOf(answer.data)
      seenAt = passAt = Date.now()
      share(rows)
    }
    // 404 (écran distant éteint côté serveur), 503 (relais absent, serveur qui se réveille), réseau : on garde l'état
    // d'avant et l'on réessaie au tour suivant, sans rien dire.
    render()
  }

  async function open(button) {
    if (rows.length > 1) return window.location.assign(GATE_URL)
    if (!rows.length || !rows[0].pass || Date.now() - passAt > PASS_FRESH_MS) {
      button.disabled = true
      const p = player()
      const answer = p ? await seats(p.token) : null
      button.disabled = false
      if (answer && answer.status >= 200 && answer.status < 300) {
        rows = rowsOf(answer.data)
        seenAt = passAt = Date.now()
        share(rows)
      } else rows = []
    }
    const row = rows[0]
    if (rows.length !== 1 || !row || !row.pass) return window.location.assign(GATE_URL)
    try {
      session.setItem(ENTRY_KEY, JSON.stringify({ pass: row.pass, h: row.h }))
    } catch {
      // Sans sessionStorage, la vue n'aurait pas de passe : la porte expliquera.
      return window.location.assign(GATE_URL)
    }
    window.location.assign(VIEW_URL)
  }

  window.ArcadianScreenHint = Object.freeze({
    merged: () => merged,
    open: (button) => open(button),
  })

  function start() {
    // Le groupe gardé naît, change de jeu ou meurt : le bandeau se tait ou reparaît sans attendre la recherche suivante.
    if (window.ArcadianGroupLife && typeof window.ArcadianGroupLife.subscribe === 'function') window.ArcadianGroupLife.subscribe(() => render())
    look(SHARE_FRESH_MS)
    setInterval(() => look(SHARE_FRESH_MS), EVERY_MS)
    // Onglet revenu au premier plan, ou fenêtre reprise : on regarde tout de suite si la réponse a plus de 3 s.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(BACK_MS) })
    window.addEventListener('focus', () => look(BACK_MS))
    // Un autre onglet a eu une réponse, une connexion ou une déconnexion : le bandeau suit sans redemander.
    window.addEventListener('storage', (e) => {
      if (e.key === SHARE_KEY || e.key === PLAYER_KEY || e.key === LOST_KEY || e.key === null) look(SHARE_FRESH_MS)
      else if (e.key === 'arcadian.session') render()
    })
    window.addEventListener('arcadian:session', () => { account(); render() })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
