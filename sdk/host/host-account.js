// Rôle : le compte de l'ordinateur qui tient un groupe (2.13.3, demande E46 : « pour être hôte il faut être connecté sur
//   PC », « un compte = un joueur » ; SPEC §60, PROTOCOL §84) : jeton du joueur, preuve pour le relais, lecture de sa
//   sauvegarde, réglages de l'hôte gardés avec ce compte. L'écran (shell.js) décide de tout le reste.
// Contrat : ArcadianHostAccount { on(), computer(), current(), tag(token), loginUrl(how?), create({ later, cancel }) } ; create
//   rend { ready(), proof(), save(slug), mascot(), skins(), wear(v), prefs(ctx), forget(token) }. proof : { ok, k, status } ;
//   save : { status, data, owner, pass } ; skins (2.14.0, §87) : { ok, status, own, v, colors, face }, own en rangs, colors
//   par rang (D-463 : couleur que le compte a donnée à chaque Skin, absente pour qui n'en a pas) ;
//   wear(v) (2.14.1, D-444) : la paire choisie devient celle du compte, renvoyée tant que le serveur se tait.
// Invariants : le jeton ne part qu'en Authorization, jamais dans une adresse, un journal ni un message du relais. Aucune
//   sauvegarde ne s'écrit d'ici : la banque du relais écrit seule (§77), une seconde voie pourrait compter deux fois.
// Testé par : scripts/test-un-compte.js.
// Script classique sans import : il n'attache qu'un objet à globalThis.
;(function (root) {
  'use strict'

  // Posé par la page de connexion (web/js/login.js), la même clé que la manette et la page du compte.
  const KEY = 'arcadian.player'
  const NAME_MAX = 24
  const CALL_MS = 15000
  // Une preuve sur le point de finir arriverait périmée au relais : elle se redemande avant.
  const PROOF_LEFT_MS = 30000
  const OWNER_RE = /^[0-9a-f]{16}$/
  // Mêmes délais que la manette (keepSend) : un Skin qui attend le serveur ne retient jamais la partie.
  const WEAR_AGAIN_MS = 3000
  const WEAR_SLOW_MS = 60000
  const WEAR_TRIES = 20

  function claim(token, key) {
    try {
      const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      return JSON.parse(root.atob(part + '='.repeat((4 - (part.length % 4)) % 4)))[key]
    } catch (err) { return undefined }
  }
  // Même étiquette que la manette (PROTOCOL §70.5) : opaque, et la même après une remise à zéro du serveur.
  function tag(token) {
    const a = claim(token, 'a')
    return typeof a === 'string' && /^[0-9a-f]{32}$/.test(a) ? 'c:' + a : 'u:' + String(claim(token, 'sub') || '')
  }

  function current() {
    try {
      const p = JSON.parse(root.localStorage.getItem(KEY) || 'null')
      if (!p || typeof p.token !== 'string' || !p.token || !(Number(p.exp) > Date.now())) return null
      return { token: p.token, name: String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX), exp: Number(p.exp), tag: tag(p.token) }
    } catch (err) { return null }
  }
  // Refusé par le serveur : oublié ici, sauf si un autre onglet vient d'en ranger un neuf.
  function forget(token) {
    try {
      const p = JSON.parse(root.localStorage.getItem(KEY) || 'null')
      if (p && p.token === token) root.localStorage.removeItem(KEY)
    } catch (err) { /* stockage refusé : rien n'y était */ }
  }
  // §72.2 : jeton prolongé rendu par une lecture, un mois avant la fin de l'ancien ; jamais celui d'un autre joueur.
  function renew(old, token) {
    if (typeof token !== 'string' || !token || token === old || claim(token, 'sub') !== claim(old, 'sub')) return
    try {
      const p = JSON.parse(root.localStorage.getItem(KEY) || 'null')
      const exp = Number(claim(token, 'exp')) * 1000
      if (p && p.token === old && exp > Date.now()) root.localStorage.setItem(KEY, JSON.stringify({ token, name: p.name, exp }))
    } catch (err) { /* l'ancien jeton vaut encore un mois */ }
  }

  // Retour en arrière : HOST_ACCOUNT: false dans web/js/config.js rend l'écran d'avant (joueur au clavier en invité).
  const on = () => Boolean(root.ARCADIAN && root.ARCADIAN.HOST_ACCOUNT === true)

  // Ordinateur : une souris ou un pavé tactile quelque part, et le survol. Un portable tactile passe, une tablette non.
  function computer() {
    if (typeof root.matchMedia !== 'function') return !/android|iphone|ipad|mobile/i.test(String((root.navigator && root.navigator.userAgent) || ''))
    const has = (q) => { try { return root.matchMedia(q).matches === true } catch (err) { return false } }
    return has('(any-pointer: fine)') && (has('(any-hover: hover)') || has('(hover: hover)'))
  }

  // La page de l'écran n'admet pas le script de Google (CSP) : on se connecte sur la page du site, qui ramène ici, à
  // l'adresse exacte (?propose=, ?seul=, options). google=1 : la page ne saute pas la connexion d'un joueur pour qui n'a
  // qu'une session par e-mail. NOTE 2026-12 (2.14.0, D-401, PROTOCOL §88) : 'compte' ouvre d'office « Nom de compte et mot
  // de passe » ; un seul formulaire, celui de la page de connexion, pour que le mot de passe ne se tape jamais ici.
  const loginUrl = (how) => '/login.html?google=1&next=' + encodeURIComponent(root.location.pathname + root.location.search) + (how === 'compte' ? '#compte' : '')

  function apiUrl(path) {
    const api = root.ArcadianAPI
    if (api && typeof api.url === 'function') return api.url(path)
    return String((root.ARCADIAN && root.ARCADIAN.API_URL) || '').replace(/\/+$/, '') + '/api' + path
  }

  // Jamais api.js : il porte la session du site, pas le joueur. status 0 : réseau coupé, délai dépassé.
  async function call(method, path, body, token) {
    const headers = { Accept: 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    const init = { method, headers }
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body) }
    const ctrl = typeof root.AbortController === 'function' ? new root.AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), CALL_MS) : 0
    if (ctrl) init.signal = ctrl.signal
    try {
      const res = await root.fetch(apiUrl(path), init)
      let data = null
      try { data = await res.json() } catch (err) { data = null }
      return { status: res.status, data }
    } catch (err) {
      return { status: 0, data: null }
    } finally { clearTimeout(timer) }
  }

  function create(ctx) {
    let held = null
    let asking = null

    // Preuve de présence (§23.7), valable dix minutes : gardée le temps qu'elle dure, une seule demande à la fois.
    async function ask(me) {
      const { status, data } = await call('POST', '/screen/presence', {}, me.token)
      const k = data && typeof data.k === 'string' ? data.k : ''
      if (status !== 200 || !k) return { ok: false, k: '', status }
      held = { k, token: me.token, exp: Number(data.exp) || 0 }
      return { ok: true, k, status }
    }
    // La preuve déjà là et encore bonne, sans attendre ; '' sinon.
    function ready() {
      const me = current()
      return me && held && held.token === me.token && held.exp - Date.now() > PROOF_LEFT_MS ? held.k : ''
    }
    function proof() {
      const me = current()
      if (!me) return Promise.resolve({ ok: false, k: '', status: 401 })
      const k = ready()
      if (k) return Promise.resolve({ ok: true, k, status: 200 })
      if (!asking) asking = ask(me).finally(() => { asking = null })
      return asking
    }

    async function save(slug) {
      const me = current()
      if (!me) return { status: 401, data: null }
      const { status, data } = await call('GET', '/saves/' + encodeURIComponent(slug), undefined, me.token)
      if (status !== 200 || !data) return { status, data: null }
      renew(me.token, data.token)
      const d = data.data && typeof data.data === 'object' && !Array.isArray(data.data) ? data.data : {}
      return { status, data: d, owner: typeof data.owner === 'string' && OWNER_RE.test(data.owner) ? data.owner : undefined,
        pass: typeof data.pass === 'string' ? data.pass : undefined }
    }

    /*
     * 2.14.0 (E52, PROTOCOL §87) : Skins du compte. own : rangs possédés, l'ordre de la bibliothèque ; v : paire équipée,
     * ou le Skin seul dans sa couleur de référence quand le compte n'en a pas choisi (D-463). Nul : ni Skin payé ni
     * couleur, rien n'a été choisi, et la carte ne doit pas dire « Choisi » (même règle que la manette).
     */
    function skinsOf(status, data) {
      const L = root.ArcadianSkins
      const d = data && typeof data === 'object' ? data : {}
      const own = L && Array.isArray(d.owned) ? d.owned.map((id) => L.indexOf(id)).filter((s) => s >= 0) : null
      const s = L ? L.indexOf(d.skin) : -1
      const none = s === 0 && !Number.isInteger(d.color)
      const isColor = (c) => Number.isInteger(c) && c >= 0 && c < L.COLORS.length
      const colors = {}
      if (L) for (const [id, c] of Object.entries(d.colors || {})) if (L.indexOf(id) >= 0 && isColor(c)) colors[L.indexOf(id)] = c
      if (s >= 0 && isColor(d.color)) colors[s] = d.color
      return { ok: status === 200 && own !== null, status, own, colors, v: s >= 0 && !none ? L.pair(colors[s] ?? L.LIST[s].ref, s) : null,
        // D-404 (§87.9) : laissez-passer remis au relais, qui montre alors ce Skin sur la place de l'ordinateur.
        face: typeof d.face === 'string' ? d.face : '' }
    }
    async function skins() {
      const me = current()
      if (!me) return skinsOf(401, null)
      const { status, data } = await call('GET', '/players/me/skins', undefined, me.token)
      const got = skinsOf(status, data)
      // Son dernier choix n'a pas encore atteint le serveur : la base rend celui d'avant.
      if (got.ok && wish && wish.tag === me.tag) {
        got.v = wish.v
        got.colors[root.ArcadianSkins.shapeOf(wish.v)] = root.ArcadianSkins.colorOf(wish.v)
      }
      return got
    }
    // Dernier choix pas encore reçu par le serveur ; un plus récent le remplace, un autre compte l'annule.
    let wish = null
    let wearing = false
    function wear(v) {
      const me = current()
      if (!me) return
      if (wish) ctx.cancel(wish.timer)
      wish = { v, tag: me.tag, tries: 0, timer: 0 }
      wearSend()
    }
    async function wearSend() {
      const L = root.ArcadianSkins
      const w = wish
      const me = current()
      if (!w || wearing || !L) return
      if (!me || me.tag !== w.tag) { wish = null; return }
      wearing = true
      const { status } = await call('PUT', '/players/me/skin', { skin: L.LIST[L.shapeOf(w.v)].id, color: L.colorOf(w.v) }, me.token)
      wearing = false
      if (wish !== w) { wearSend(); return }
      // 400, 403, 404 : la réponse ne changera pas.
      if (status === 200 || [400, 403, 404].includes(status) || ++w.tries >= WEAR_TRIES) { wish = null; return }
      w.timer = ctx.later(wearSend, Math.min(WEAR_SLOW_MS, WEAR_AGAIN_MS * 2 ** (w.tries - 1)))
    }
    // DEPRECATED 2026-12 (2.14.0) : paire d'un jeu à cast d'avant, dont le serveur ne garde plus que la couleur (couleur × 8).
    async function mascot() {
      const me = current()
      if (!me) return { ok: false, v: null }
      const { status, data } = await call('GET', '/players/me', undefined, me.token)
      const v = status === 200 && data && data.player ? data.player.mascot : null
      return { ok: status === 200, v: Number.isInteger(v) && v >= 0 && v < 64 ? v : null }
    }

    /*
     * Réglages de l'hôte (PROTOCOL §70) : la moitié « téléphone » de host-prefs.js tourne dans la page de l'écran, face à
     * sa moitié « écran », sans passer par le relais. Ainsi l'ordinateur retrouve ses options sans téléphone, avec le même
     * compte et les mêmes règles. ctx : slug(), lead(), send(m) vers la moitié écran.
     */
    function prefs(c) {
      if (!root.ArcadianPrefs || typeof root.ArcadianPrefs.phone !== 'function') return null
      return root.ArcadianPrefs.phone({
        slug: c.slug, lead: c.lead, send: c.send, later: ctx.later, cancel: ctx.cancel, call,
        tag: () => { const me = current(); return me ? me.tag : 'tel' },
        token: async () => { const me = current(); return me ? me.token : null },
        // Se reconnecter est au joueur : sa copie reste sur cet ordinateur en attendant.
        refused: async () => null,
      })
    }

    return { ready, proof, save, mascot, skins, wear, prefs, forget: (token) => { held = null; forget(token) } }
  }

  root.ArcadianHostAccount = { on, computer, current, tag, loginUrl, create }
})(globalThis)
