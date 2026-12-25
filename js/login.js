/* Arcadian — page de connexion (login.html).
   Rôle : connecter un joueur (Google, ou nom de compte et mot de passe) ou un compte par e-mail, puis le renvoyer vers
     ?next= ; afficher à côté une vitrine de vraies parties.
     NOTE 2026-12 (2.14.0, D-401, PROTOCOL §88) : le nom de compte passe par la fabrique commune /sdk/controller/sign-in.js,
     dans tous les modes ; #compte l'ouvre d'office (porte de l'écran, page du compte).
   Contrat : dépend de config.js et api.js ; la vitrine (second bloc) dépend en plus de game-card.js. Le formulaire suit
     authMode de GET /api/health : password (onglets Connexion et Créer un compte, avec le bouton Google au-dessus quand
     window.ARCADIAN.GOOGLE_CLIENT_ID est défini), dev (sans mot de passe, depuis l'ordinateur du serveur), supabase
     (bientôt disponible).
   Invariants : ?next= ne mène jamais hors du site ; le mot de passe part tel quel ; la vitrine n'attend pas le serveur
     et ne touche à aucun formulaire.
   Testé par : scripts/test-api.js (parcours de connexion et visite des pages) et scripts/test-auth.js (routes). */
(() => {
  const api = window.ArcadianAPI
  const DEFAULT_DESTINATION = '/account.html'
  // Au-delà, le serveur dort peut-être (hébergement à froid) : mieux vaut afficher l'hypothèse que faire attendre.
  const HEALTH_PATIENCE_MS = 1200
  const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  // Même minimum que server/auth.js : l'erreur s'affiche avant l'envoi, le serveur reste seul juge.
  const PASSWORD_MIN = 10

  const $ = (id) => document.getElementById(id)
  const wait = $('login-wait')
  const panels = { password: $('login-password'), dev: $('login-form'), supabase: $('login-soon') }
  const tabs = [$('tab-signin'), $('tab-signup')]

  function destination() {
    const next = new URLSearchParams(window.location.search).get('next')
    if (!next) return DEFAULT_DESTINATION
    // Résoudre l'adresse avant de la suivre : un lien piégé (//site, javascript:) ne doit pas sortir du site après connexion.
    try {
      const target = new URL(next, window.location.origin)
      if (target.origin === window.location.origin && target.pathname !== window.location.pathname) {
        return target.pathname + target.search + target.hash
      }
    } catch { /* adresse illisible : destination par défaut */ }
    return DEFAULT_DESTINATION
  }

  // NOTE 2026-12 (2.13, PROTOCOL §36.6) : ?google=1 vient des liens « Se connecter avec Google » de la page du compte et
  //   du bandeau de partie en cours, ouverts par un compte déjà connecté (par e-mail, ou jeton de joueur perdu) ; sans
  //   cette exception la page renvoyait aussitôt vers ?next= et le lien ne menait nulle part.
  const relinkGoogle = new URLSearchParams(window.location.search).get('google') === '1'
  const claimsOf = (token) => {
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))) || {}
    } catch { return {} }
  }
  // Joueur déjà connecté par son nom de compte : il n'a pas de session du site. Une page qui en exige une (un événement) le
  // renverrait ici sans fin : il ne repart d'office que vers celles qui lui suffisent.
  const PLAYER_PAGES = ['/', '/account.html', '/play.html', '/groupes.html', '/ecran.html']
  function namedPlayer() {
    try {
      const p = JSON.parse(window.localStorage.getItem('arcadian.player') || 'null')
      return Boolean(p && Number(p.exp) > Date.now() && claimsOf(p.token).k === 'compte')
    } catch { return false }
  }
  if (!relinkGoogle && (api.session() || (namedPlayer() && PLAYER_PAGES.includes(destination().split(/[?#]/)[0])))) {
    window.location.replace(destination())
    return
  }

  function show(mode) {
    wait.classList.add('hidden')
    for (const [name, panel] of Object.entries(panels)) panel.classList.toggle('hidden', name !== mode)
    // Le bouton se dessine à la largeur de son conteneur : il faut que le panneau soit déjà visible.
    if (mode === 'password' && googleClientId && !googleStarted) setupGoogle()
  }

  // Les trois formulaires suivent le même parcours : contrôle local, envoi, session enregistrée, redirection.
  function bind(form, { busy, check, send }) {
    const errorBox = form.querySelector('[role="alert"]')
    const submit = form.querySelector('button[type="submit"]')
    const label = submit.textContent
    const inputs = [...form.querySelectorAll('input')]
    const fields = Object.fromEntries(inputs.map((input) => [input.name, input]))
    const showError = (message, field) => {
      errorBox.textContent = message
      errorBox.classList.remove('hidden')
      for (const input of inputs) input.toggleAttribute('aria-invalid', input === field)
      if (field) field.focus()
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const problem = check(fields)
      if (problem) return showError(problem[0], problem[1])
      errorBox.classList.add('hidden')
      for (const input of inputs) input.removeAttribute('aria-invalid')
      submit.disabled = true
      // Les écritures ne sont pas relancées par api.js : on attend d'abord que le serveur, peut-être endormi, réponde.
      submit.textContent = 'Connexion au serveur…'
      try {
        await api.wake()
        submit.textContent = busy
        const data = await send(fields)
        if (!data || !data.token) throw new Error('Réponse inattendue du serveur. Réessaie dans un instant.')
        forgetPlayer()
        api.setSession({ token: data.token, user: data.user })
        window.location.replace(destination())
      } catch (err) {
        submit.disabled = false
        submit.textContent = label
        showError(err.message, null)
      }
    })
  }

  const emailOf = (field) => field.value.trim().toLowerCase()
  const badEmail = (field) => (EMAIL_SHAPE.test(emailOf(field)) ? null : ['Indique une adresse e-mail valide.', field])
  const missing = (field, message) => (field.value.trim() ? null : [message, field])

  bind(panels.dev, {
    busy: 'Connexion…',
    check: (f) => missing(f.name, 'Indique ton prénom.') || badEmail(f.email),
    send: (f) => api.post('/auth/dev-login', { email: emailOf(f.email), name: f.name.value.trim() }),
  })
  // Le mot de passe part tel quel, sans retirer d'espaces : il doit être exactement celui que la personne a choisi.
  bind($('signin-form'), {
    busy: 'Connexion…',
    check: (f) => badEmail(f.email) || (f.password.value ? null : ['Indique ton mot de passe.', f.password]),
    send: (f) => api.post('/auth/login', { email: emailOf(f.email), password: f.password.value }),
  })
  bind($('signup-form'), {
    busy: 'Création du compte…',
    check: (f) => missing(f.name, 'Indique ton prénom ou ton pseudo.') || badEmail(f.email) ||
      ([...f.password.value].length >= PASSWORD_MIN ? null : [`Choisis un mot de passe d’au moins ${PASSWORD_MIN} caractères.`, f.password]),
    send: (f) => api.post('/auth/register', { email: emailOf(f.email), name: f.name.value.trim(), password: f.password.value }),
  })

  function selectTab(tab, focus) {
    for (const t of tabs) {
      const on = t === tab
      t.setAttribute('aria-selected', String(on))
      t.tabIndex = on ? 0 : -1
      $(t.getAttribute('aria-controls')).classList.toggle('hidden', !on)
    }
    // L'adresse déjà tapée suit d'un onglet à l'autre : changer d'onglet ne doit pas obliger à la ressaisir.
    const [from, to] = tab === tabs[0] ? ['signup-email', 'signin-email'] : ['signin-email', 'signup-email']
    if (!$(to).value) $(to).value = $(from).value
    if (focus) tab.focus()
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab, false))
    // Flèches gauche et droite d'un onglet à l'autre, comme le prévoit le motif ARIA des onglets.
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      selectTab(tabs[(i + 1) % tabs.length], true)
    })
  })

  // Google Identity Services ne se charge qu'avec un identifiant client : en local, aucune requête ne part chez Google.
  // Son script vient de Google et nulle part ailleurs ; la politique CSP de login.html l'autorise, lui seul.
  const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client'
  const googleClientId = window.ARCADIAN.GOOGLE_CLIENT_ID || ''
  let googleStarted = false

  // v1.14 (PROTOCOL §23.7.8) : la même connexion Google rend aussi le jeton de joueur, rangé sous la clé et dans la
  //   forme de la manette ({ token, name, exp }, exp en millisecondes), pour que le site trouve seul le groupe où ce
  //   compte est assis (js/screen-hint.js). Un serveur 2.11 ne le rend pas : rien n'est rangé, la connexion reste bonne.
  const PLAYER_KEY = 'arcadian.player'
  const PLAYER_DAYS = 180
  // NOTE 2026-12-25 : l'autre sens de mountPlayer : le joueur d'avant s'efface à l'arrivée d'un autre compte, sinon la page du
  //   compte montrait le nom de l'un, l'or, le @ et la boutique de l'autre.
  function forgetPlayer() {
    try { window.localStorage.removeItem(PLAYER_KEY) } catch { /* stockage refusé : rien de rangé */ }
  }

  function keepPlayer(player) {
    const token = player && typeof player.token === 'string' ? player.token : ''
    if (!token) return
    let exp = Date.now() + PLAYER_DAYS * 86400000
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      const claimed = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).exp
      if (Number.isFinite(claimed)) exp = claimed * 1000
    } catch { /* jeton opaque : les 180 jours du serveur */ }
    const name = player.player && typeof player.player.name === 'string' ? player.player.name : ''
    try { window.localStorage.setItem(PLAYER_KEY, JSON.stringify({ token, name, exp })) } catch { /* stockage refusé : sans écran distant */ }
  }

  /* NOTE 2026-12-24 (2.14.0, D-422, PROTOCOL §61.10) : le compte du téléphone (arcadian.device) est un autre compte. Il
     n'est ni envoyé, ni réuni, ni effacé ici : il dort, et reprend à la déconnexion avec son or, ses grades, ses Skins et
     ses réglages. Jeton joint à la connexion et phrases de réunion : DEPRECATED 2026-12. */

  // Un seul joueur à la fois sur cet ordinateur : la session du site de quelqu'un d'autre s'efface à l'arrivée d'un nom de
  // compte, sinon la page du compte montrerait le pseudo de l'un et l'or de l'autre.
  function mountPlayer() {
    const lib = window.ArcadianSignIn
    const box = $('login-player')
    if (!lib || !box) return
    const sign = lib.mount(box, {
      lead: '', note: '', primary: true,
      submit: async ({ mode, login, password }) => {
        await api.wake().catch(() => {})
        const res = await lib.send(mode, { login, password })
        // Sans stockage, la connexion ne survivrait pas à cette page : l'échec se dit plutôt qu'un retour en boucle.
        return res.ok && !lib.keep(res, login) ? { ok: false, status: 507, error: '' } : res
      },
      done: () => {
        api.setSession(null)
        sign.update({ busy: true, msg: 'Connexion…' })
        window.location.replace(destination())
      },
    })
    if (window.location.hash === '#compte') {
      sign.open()
      const first = box.querySelector('input')
      if (first) first.focus()
    }
  }
  mountPlayer()

  function setupGoogle() {
    googleStarted = true
    const button = $('google-button')
    const status = $('google-status')
    const errorBox = $('google-error')
    const say = (box, message) => {
      box.textContent = message || ''
      box.classList.toggle('hidden', !message)
    }
    const unavailable = () => say(errorBox, 'La connexion avec Google ne répond pas pour le moment. Réessaie plus tard, ou prends un nom de compte.')
    $('google-signin').classList.remove('hidden')

    // Google rend un jeton d'identité signé ; seul le serveur le vérifie et en tire l'e-mail et le prénom.
    async function onCredential(response) {
      say(errorBox, '')
      // Comme pour les formulaires : un POST n'est pas relancé, on attend d'abord que le serveur réponde.
      say(status, 'Connexion au serveur…')
      try {
        await api.wake()
        say(status, 'Connexion avec Google…')
        const data = await api.post('/auth/google', { credential: response && response.credential, player: true })
        if (!data || !data.token) throw new Error('Réponse inattendue du serveur. Réessaie dans un instant.')
        forgetPlayer()
        keepPlayer(data.player)
        api.setSession({ token: data.token, user: data.user })
        window.location.replace(destination())
      } catch (err) {
        say(status, '')
        say(errorBox, err.message)
      }
    }

    const script = document.createElement('script')
    script.src = GOOGLE_SCRIPT
    script.async = true
    script.onerror = unavailable
    script.onload = () => {
      const gis = window.google && window.google.accounts && window.google.accounts.id
      if (!gis) return unavailable()
      gis.initialize({ client_id: googleClientId, callback: onCredential, ux_mode: 'popup', context: 'signin' })
      // Google borne la largeur du bouton entre 200 et 400 pixels et ne la recalcule pas ensuite.
      const width = Math.max(200, Math.min(400, Math.floor(button.getBoundingClientRect().width)))
      gis.renderButton(button, {
        type: 'standard', theme: 'filled_black', size: 'large', text: 'continue_with',
        shape: 'rectangular', logo_alignment: 'left', width, locale: 'fr',
      })
    }
    document.head.appendChild(script)
  }

  // Sans réponse du serveur : dev pour un site servi en local (config.js y aligne l'API sur la page), password sinon.
  const assumed = window.ARCADIAN.API_URL === window.location.origin ? 'dev' : 'password'
  const patience = window.setTimeout(() => show(assumed), HEALTH_PATIENCE_MS)
  api.get('/health')
    .then((health) => (health && Object.keys(panels).includes(health.authMode) ? health.authMode : assumed), () => assumed)
    .then((mode) => {
      window.clearTimeout(patience)
      show(mode)
    })
})()

/* Vitrine : trois séquences de vraies parties à côté du formulaire, pour rappeler ce qu'on vient chercher.
   Aucune logique de connexion ici. Images et planches de /assets/games/, décrites par index.json (PROTOCOL.md §8.4),
   lues par ArcadianCards.clipPlayer (game-card.js, qui demande taxonomy.js avant lui). Titres : champ card de l'index
   s'il existe, sinon GET /games quand le serveur répond. */
// Le point-virgule de tête sépare ce bloc du précédent : sans lui, `})()` suivi de `(() => …)` serait un seul appel.
;(() => {
  const INDEX_URL = '/assets/games/index.json'
  const ASSET_ROOT = '/assets/games/'
  const SLUG_SHAPE = /^[a-z0-9-]+$/
  const SHOW_COUNT = 3
  // Images fixes prises à 15, 40, 65 et 90 % de la manche : la deuxième tombe là où la séquence a été filmée.
  const POSTER_SHOT = 2
  // Tube qui éclaire chaque cadre (--tint, lu par account.css) : les deux lumières du site, en alternance.
  const TINTS = ['var(--neon-cyan)', 'var(--accent)', 'var(--neon-cyan)']
  const CLIP_NUMBERS = ['frames', 'fps', 'cols', 'rows', 'w', 'h']
  // NOTE 2026-12 : la mise en page de la vitrine vit dans account.css (plus de feuille injectée par ce script).
  const section = document.getElementById('login-show')
  const grid = document.getElementById('login-screens')
  const cards = window.ArcadianCards
  // Déjà connecté, la page part ailleurs (bloc précédent) : inutile de télécharger des images.
  if (!section || !grid || !cards || window.ArcadianAPI.session()) return

  function clipOf(slug, entry) {
    const clip = { url: ASSET_ROOT + slug + '/clip.png' }
    for (const key of CLIP_NUMBERS) {
      clip[key] = Number(entry && entry.clip && entry.clip[key])
      if (!(clip[key] > 0)) return null
    }
    // Une planche trop petite pour ses images serait lue de travers : même garde que game-card.js.
    return clip.frames <= clip.cols * clip.rows ? clip : null
  }

  // Tirage sans remise : la vitrine change d'une visite à l'autre.
  function pick(slugs) {
    const pool = slugs.slice()
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    // NOTE 2026-12 (2.13) : jeux plats devant (vitrine : gros jeux en grand), tirage gardé pour le reste.
    const flat = pool.filter((slug) => flatSlugs.has(slug))
    return flat.concat(pool.filter((slug) => !flatSlugs.has(slug))).slice(0, SHOW_COUNT)
  }
  const flatSlugs = new Set()

  // L'image fixe sert d'affiche pendant le chargement de la planche, et reste seule en mouvement réduit.
  function screen(slug, clip, index) {
    const poster = cards.el('img', { src: ASSET_ROOT + slug + '/shot-' + POSTER_SHOT + '.png', alt: '', width: clip.w, height: clip.h, decoding: 'async' })
    const frame = cards.el('div', { class: 'auth__frame' }, [poster])
    const caption = cards.el('figcaption', { class: 'auth__caption' })
    const figure = cards.el('figure', { class: 'auth__screen' }, [frame, caption])
    figure.style.setProperty('--tint', TINTS[index % TINTS.length])
    let player = null
    if (!cards.reducedMotion.matches) {
      const canvas = cards.el('canvas', { 'aria-hidden': 'true' })
      frame.append(canvas)
      player = cards.clipPlayer(canvas, clip)
    }
    return { slug, figure, caption, player }
  }

  // Une séquence ne tourne que visible : sur téléphone, la vitrine est sous le formulaire.
  function watch(screens) {
    const players = new Map(screens.filter((s) => s.player).map((s) => [s.figure, s.player]))
    if (!('IntersectionObserver' in window)) return players.forEach((player) => player.play())
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) players.get(entry.target).play()
        else players.get(entry.target).stop()
      }
    })
    players.forEach((player, figure) => observer.observe(figure))
  }

  function name(screens) {
    window.ArcadianAPI.get('/games?sort=popular').then((data) => {
      const titles = new Map(((data && data.games) || []).map((game) => [game.slug, game.title]))
      for (const s of screens) if (titles.has(s.slug)) s.caption.textContent = titles.get(s.slug)
    }, () => { /* serveur injoignable : les écrans restent sans titre */ })
  }

  // NOTE 2026-12 (2.13.2, chasse-site n° 1) : la ligne qui injectait STYLE (constante retirée avec la feuille,
  //   règles dans account.css) levait une ReferenceError et tuait la vitrine avant le fetch ; test-compte-page le garde.
  fetch(INDEX_URL, { cache: 'no-cache' })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error('index.json ' + response.status))))
    .then((index) => {
      const slugs = Object.keys(index || {}).filter((slug) => SLUG_SHAPE.test(slug) && clipOf(slug, index[slug]))
      for (const slug of slugs) if (index[slug].art) flatSlugs.add(slug)
      const screens = pick(slugs).map((slug, i) => screen(slug, clipOf(slug, index[slug]), i))
      if (!screens.length) return
      grid.replaceChildren(...screens.map((s) => s.figure))
      section.classList.remove('hidden')
      watch(screens)
      const card = (slug) => (index[slug] && index[slug].card) || {}
      for (const s of screens) s.caption.textContent = typeof card(s.slug).title === 'string' ? card(s.slug).title : ''
      if (screens.some((s) => !s.caption.textContent)) name(screens)
    })
    .catch((error) => console.warn('Vitrine indisponible :', error.message))
})()
