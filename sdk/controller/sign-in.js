/*
 * Connexion d'un joueur : Google, ou nom de compte et mot de passe (2.14.0, D-401, PROTOCOL §88). Une seule fabrique du
 * formulaire, pour le téléphone (controller.js) et pour l'ordinateur ; sign-in.css le dessine, aux variables de la page.
 * Script classique attaché à globalThis, sans dépendance.
 *
 * INTERFACE, globalThis.ArcadianSignIn :
 *   mount(box, opts) → { node, update(state), close(), open() } : pose le formulaire à la fin de box, replié.
 *     opts.submit({ mode, login, password }) → Promise<{ ok, status, error, reason }> ; mode 'login' ou 'signup'. Absent : send()
 *       puis keep(), ce qui suffit à une page qui n'a rien d'autre à faire du compte.
 *     opts.done(res)      appelé après une réussite, formulaire refermé et mot de passe vidé
 *     opts.google(box)    → Promise<boolean> : dessine le bouton de Google dans box, une seule fois ; absent : pas de bouton
 *     opts.dev()          connexion de développement (serveur local) ; absent : pas de bouton
 *     opts.out()          « Changer de compte » ; absent : pas de bouton
 *     opts.lead, opts.note   phrases du dessus et du dessous, '' pour n'en montrer aucune ; note absente : ce que garde ce téléphone
 *     opts.primary        true : « Se connecter » est le bouton principal de la page (l'ordinateur ; au téléphone, « Jouer »)
 *     opts.toggled(open)  appelé quand les deux champs se déplient ou se replient
 *   update({ account, busy, msg, dev }) : account { name } connecté, null sinon ; msg, une phrase de la page sous les boutons ;
 *     dev false cache la connexion de développement. Un champ absent garde sa valeur.
 *   send(mode, { login, password }) → Promise<{ ok, status, error, reason, token, player }> : POST /players/login ou
 *     /players/signup ; status 0 : serveur injoignable. Rien du compte du téléphone ne part (D-422, PROTOCOL §61.10).
 *   keep(res, login) → boolean : range le jeton sous arcadian.player { token, name, exp }, la clé de la manette et du site.
 *   message(status, error, reason) → { field: 'login' | 'password' | '', text } : l'erreur en clair, et le champ où la dire.
 *
 * Invariants : le mot de passe ne part que dans le corps de la requête ; jamais gardé, ni dans un message, ni au journal.
 * Testé par : scripts/test-connexion-pages.js.
 */
(function (root) {
  'use strict'

  const KEY = 'arcadian.player'
  const CALL_MS = 20000
  const DAYS_180 = 180 * 86400000
  // Bornes du serveur (server/shop/handles.js, server/auth.js) : la page n'évite que l'aller et retour, il reste seul juge.
  const LOGIN_MAX = 20
  const PASSWORD_MIN = 10
  const PASSWORD_MAX = 200

  const BAD_NAME = 'Nom : 3 à 20 lettres sans accent, chiffres ou _, en commençant par une lettre.'
  const TOO_SHORT = 'Mot de passe : ' + PASSWORD_MIN + ' caractères au moins.'
  const ERRORS = {
    LOGIN_TAKEN: ['login', 'Ce nom est déjà pris. C’est le tien ? Connecte-toi.'],
    BAD_LOGIN_NAME: ['login', BAD_NAME],
    BAD_PASSWORD: ['password', TOO_SHORT],
    WEAK_PASSWORD: ['password', TOO_SHORT],
    BAD_LOGIN: ['password', 'Nom de compte ou mot de passe incorrect.'],
    TOO_MANY_ACCOUNTS: ['', 'Trop de nouveaux comptes sur ce réseau. Réessaie plus tard.'],
  }

  function message(status, error, reason) {
    if (error === 'BAD_LOGIN_NAME' && reason === 'RESERVED') return { field: 'login', text: 'Ce nom est réservé. Choisis-en un autre.' }
    const known = Object.prototype.hasOwnProperty.call(ERRORS, error) ? ERRORS[error] : null
    if (known) return { field: known[0], text: known[1] }
    if (!status) return { field: '', text: 'Le serveur ne répond pas. Réessaie.' }
    if (status === 429) return { field: '', text: 'Trop d’essais. Réessaie dans quelques minutes.' }
    if (status === 404) return { field: '', text: 'Connexion indisponible sur ce serveur.' }
    if (status === 503) return { field: '', text: 'Serveur occupé. Réessaie dans un instant.' }
    return { field: '', text: 'Connexion ratée. Réessaie.' }
  }

  function apiUrl(path) {
    const api = root.ArcadianAPI
    if (api && typeof api.url === 'function') return api.url(path)
    return String((root.ARCADIAN && root.ARCADIAN.API_URL) || '').replace(/\/+$/, '') + '/api' + path
  }

  // Jamais par api.js : il porte la session du site, pas celle du joueur, et l'efface sur un 401.
  async function send(mode, fields) {
    const body = { login: fields.login, password: fields.password }
    const ctrl = typeof root.AbortController === 'function' ? new root.AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), CALL_MS) : 0
    const init = { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    if (ctrl) init.signal = ctrl.signal
    try {
      const res = await root.fetch(apiUrl(mode === 'signup' ? '/players/signup' : '/players/login'), init)
      let data = null
      try { data = await res.json() } catch (err) { data = null }
      const d = data && typeof data === 'object' ? data : {}
      const token = typeof d.token === 'string' ? d.token : ''
      return { ok: res.status >= 200 && res.status < 300 && token !== '', status: res.status, error: typeof d.error === 'string' ? d.error : '',
        reason: typeof d.reason === 'string' ? d.reason : '', token, player: d.player || null }
    } catch (err) {
      return { ok: false, status: 0, error: '', token: '', player: null }
    } finally { clearTimeout(timer) }
  }

  function keep(res, login) {
    if (!res || !res.ok) return false
    let exp = Date.now() + DAYS_180
    try {
      const part = res.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const n = JSON.parse(root.atob(part + '='.repeat((4 - (part.length % 4)) % 4))).exp
      if (Number.isFinite(n)) exp = n * 1000
    } catch (err) { /* jeton opaque : la durée du serveur */ }
    const name = res.player && typeof res.player.name === 'string' && res.player.name ? res.player.name : String(login || '')
    try {
      root.localStorage.setItem(KEY, JSON.stringify({ token: res.token, name, exp }))
      return true
    } catch (err) { return false }
  }

  function make(parent, tag, cls, text) {
    const n = parent.ownerDocument.createElement(tag)
    n.className = cls
    if (text) n.textContent = text
    parent.appendChild(n)
    return n
  }
  const show = (n, on) => { if (n && n.hidden !== !on) n.hidden = !on }

  /* Ce que vaut « sans compte » sur ce téléphone, dit là où l'on choisit de se connecter ou non. NOTE 2026-12-25 : la page
     promettait de tout garder même quand le navigateur refuse d'écrire, et l'avertissement ne se montrait plus nulle part.
     Safari efface ce qu'un site a rangé après sept jours d'usage sans y revenir (PROTOCOL §61.12). */
  function keptNote() {
    try {
      root.localStorage.setItem('arcadian.essai', '1')
      root.localStorage.removeItem('arcadian.essai')
    } catch (err) { return 'Ce navigateur ne garde rien : connecte-toi pour garder ton or.' }
    const nav = root.navigator || {}
    if (/iPhone|iPad|iPod/.test(nav.userAgent || '') || (/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1)) {
      return 'Sans compte, un iPhone peut oublier ta progression après une semaine. Connecte-toi pour la garder.'
    }
    return 'Sans compte, ce téléphone garde ta progression, sauf en navigation privée.'
  }

  let serial = 0

  function mount(box, opts) {
    const o = opts || {}
    const id = 'sign-' + ++serial
    const s = { open: false, mode: 'login', sending: false, account: null, busy: false, msg: '', told: '', dev: true, drawn: false }

    const node = make(box, 'section', 'ar-sign')
    node.setAttribute('aria-label', 'Connexion')
    const lead = make(node, 'p', 'ar-sign__lead', o.lead === undefined ? 'Garde ta progression partout' : o.lead)
    const google = make(node, 'div', 'ar-sign__google')
    const dev = make(node, 'button', 'btn ar-sign__dev', 'Connexion de développement')
    const fold = make(node, 'button', 'btn ar-sign__open', 'Nom de compte et mot de passe')
    fold.setAttribute('aria-expanded', 'false')
    fold.setAttribute('aria-controls', id + '-form')

    // Un vrai <form> : la touche « Aller » du clavier l'envoie, et le gestionnaire de mots de passe le reconnaît.
    const form = make(node, 'form', 'ar-sign__form')
    Object.assign(form, { id: id + '-form', noValidate: true, hidden: true })
    const field = (key, label, props) => {
      const l = make(form, 'label', 'ar-sign__label', label)
      l.htmlFor = id + '-' + key
      const line = make(form, 'div', 'ar-sign__line')
      const input = make(line, 'input', 'input ar-sign__input')
      Object.assign(input, { id: id + '-' + key, spellcheck: false }, props)
      input.setAttribute('autocapitalize', 'none')
      input.setAttribute('autocorrect', 'off')
      input.setAttribute('aria-describedby', id + '-' + key + '-err')
      const err = make(form, 'p', 'ar-sign__err')
      Object.assign(err, { id: id + '-' + key + '-err', hidden: true })
      err.setAttribute('role', 'alert')
      input.addEventListener('input', () => fault(key, ''))
      return { input, err, line }
    }
    const login = field('login', 'Nom de compte', { type: 'text', name: 'username', autocomplete: 'username', maxLength: LOGIN_MAX + 1, enterKeyHint: 'next' })
    const password = field('password', 'Mot de passe', { type: 'password', name: 'password', autocomplete: 'current-password', maxLength: PASSWORD_MAX, enterKeyHint: 'go' })
    // Sans e-mail, un mot de passe mal tapé à la création est un compte perdu : il peut se relire avant d'envoyer.
    const see = make(password.line, 'button', 'ar-sign__see', 'Voir')
    see.setAttribute('aria-pressed', 'false')
    const once = make(form, 'p', 'ar-sign__once', 'Retiens-les bien : un mot de passe perdu ne se retrouve pas.')
    const acts = make(form, 'div', 'ar-sign__acts')
    const go = make(acts, 'button', 'btn ar-sign__go' + (o.primary ? ' btn--primary' : ''), 'Se connecter')
    const other = make(acts, 'button', 'btn ar-sign__other', 'Créer un compte')
    go.type = 'submit'

    const on = make(node, 'p', 'ar-sign__on')
    const swap = make(node, 'button', 'btn ar-sign__swap', 'Changer de compte')
    const msg = make(node, 'p', 'ar-sign__msg')
    msg.setAttribute('role', 'status')
    const note = make(node, 'p', 'ar-sign__note', o.note === undefined ? keptNote() : o.note)
    for (const b of [dev, fold, see, other, swap]) b.type = 'button'

    function fault(key, text) {
      const f = key === 'login' ? login : password
      if (f.err.textContent !== text) f.err.textContent = text
      show(f.err, Boolean(text))
      if (text) f.input.setAttribute('aria-invalid', 'true')
      else f.input.removeAttribute('aria-invalid')
    }
    function peek(yes) {
      password.input.type = yes ? 'text' : 'password'
      see.textContent = yes ? 'Cacher' : 'Voir'
      see.setAttribute('aria-pressed', String(yes))
    }

    function draw() {
      const out = !s.account
      const busy = s.busy || s.sending
      node.dataset.open = out && s.open ? '1' : '0'
      node.dataset.mode = s.mode
      show(lead, out && !s.open && Boolean(lead.textContent))
      show(google, out && !s.open && typeof o.google === 'function')
      show(dev, out && !s.open && typeof o.dev === 'function' && s.dev)
      show(fold, out)
      fold.setAttribute('aria-expanded', String(out && s.open))
      show(form, out && s.open)
      const signup = s.mode === 'signup'
      go.textContent = signup ? 'Créer un compte' : 'Se connecter'
      other.textContent = signup ? 'Se connecter' : 'Créer un compte'
      password.input.autocomplete = signup ? 'new-password' : 'current-password'
      show(once, signup)
      for (const b of [dev, go, other]) b.disabled = busy
      on.textContent = s.account ? 'Connecté : ' + (s.account.name || 'Joueur') : ''
      show(on, !out)
      show(swap, !out && typeof o.out === 'function')
      // Sa propre erreur d'abord, puis ce que dit la page (told), puis l'attente.
      const said = s.msg || s.told || (s.sending ? 'Connexion…' : '')
      if (msg.textContent !== said) msg.textContent = said
      show(msg, Boolean(said))
      show(note, out && !s.open && !said && Boolean(note.textContent))
      // Dessiné une fois : redessiné à chaque mise à jour, le bouton de Google sauterait sous le doigt.
      if (out && !s.open && !s.drawn && typeof o.google === 'function') {
        s.drawn = true
        Promise.resolve(o.google(google)).catch(() => false).then((ok) => {
          if (ok) return
          show(google, false)
          o.google = null
          s.msg = 'Google ne répond pas.'
          draw()
        })
      }
    }

    function toggle(yes) {
      if (s.open === yes) return
      s.open = yes
      if (!yes) {
        password.input.value = ''
        peek(false)
        s.mode = 'login'
        fault('login', '')
        fault('password', '')
      }
      s.msg = ''
      draw()
      if (typeof o.toggled === 'function') o.toggled(yes)
    }

    async function submit(e) {
      e.preventDefault()
      if (s.busy || s.sending || s.account) return
      // Le @ s'écrit souvent devant : c'est le même nom.
      const name = login.input.value.trim().replace(/^@/, '').toLowerCase()
      const pass = password.input.value
      const signup = s.mode === 'signup'
      fault('login', name ? '' : 'Écris ton nom de compte.')
      fault('password', !pass ? 'Écris ton mot de passe.' : signup && Array.from(pass).length < PASSWORD_MIN ? TOO_SHORT : '')
      const wrong = !login.err.hidden ? login : !password.err.hidden ? password : null
      if (wrong) return wrong.input.focus()
      s.sending = true
      s.msg = ''
      draw()
      let res = null
      try {
        res = typeof o.submit === 'function' ? await o.submit({ mode: s.mode, login: name, password: pass })
          : await send(s.mode, { login: name, password: pass })
      } catch (err) { res = null }
      s.sending = false
      if (res && res.ok) {
        if (typeof o.submit !== 'function') keep(res, name)
        toggle(false)
        login.input.value = ''
        draw()
        if (typeof o.done === 'function') o.done(res)
        return
      }
      const said = message(res ? res.status : 0, res ? res.error : '', res ? res.reason : '')
      s.msg = said.field ? '' : said.text
      if (said.field) {
        fault(said.field, said.text)
        ;(said.field === 'login' ? login : password).input.focus()
      }
      draw()
    }

    function update(next) {
      const n = next || {}
      if (n.account !== undefined) s.account = n.account
      if (n.busy !== undefined) s.busy = Boolean(n.busy)
      if (n.msg !== undefined) s.told = String(n.msg || '')
      if (s.account) s.msg = ''
      if (n.dev !== undefined) s.dev = Boolean(n.dev)
      if (s.account && s.open) toggle(false)
      draw()
    }

    form.addEventListener('submit', submit)
    login.input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || password.input.value) return
      e.preventDefault()
      password.input.focus()
    })
    fold.addEventListener('click', () => {
      toggle(!s.open)
      // Dans le geste même : un téléphone n'ouvre son clavier qu'à cette condition.
      if (s.open) login.input.focus()
    })
    other.addEventListener('click', () => {
      s.mode = s.mode === 'signup' ? 'login' : 'signup'
      s.msg = ''
      fault('password', '')
      fault('login', '')
      draw()
    })
    see.addEventListener('click', () => peek(password.input.type === 'password'))
    dev.addEventListener('click', () => { if (typeof o.dev === 'function') o.dev() })
    swap.addEventListener('click', () => { if (typeof o.out === 'function') o.out() })

    draw()
    return { node, update, open: () => toggle(true), close: () => toggle(false) }
  }

  root.ArcadianSignIn = { mount, send, keep, message }
})(globalThis)
