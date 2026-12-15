/* Arcadian — page compte (account.html). N'expose rien sur window.
   Rôle : en tête, le profil du joueur (pseudo et photo, ceux que les autres voient dans le salon d'une partie) ;
     ensuite, les jeux du créateur en cartes du composant partagé (web/js/game-card.js), son solde avec le prix d'une
     création et d'une retouche, l'historique de ses crédits, et les actions du propriétaire : jouer, modifier dans le
     Studio, publier, retirer du catalogue, supprimer ; en bas, « Supprimer mon compte » (effacement RGPD).
   Contrat : PROTOCOL.md §5 : GET /me, GET /me/games (GameCard & { status }), POST /games/id/:id/publish
     ({ game } ou 422 { report }), POST /games/id/:id/unpublish, DELETE /games/id/:id ; GET /me/credits (extension du
     serveur, server/api/me.js). PROTOCOL.md §10.6 : PUT /me { name } (2 à 16 caractères), PUT /me/avatar { image }
     (adresse data: d'une image WebP ou JPEG de 128 × 128, 40 000 caractères au plus), DELETE /me/avatar, avatarUrl de
     GET /me (chemin de l'API ou adresse complète, null sans photo). Effacement (2026-11) : DELETE /me
     { confirm: 'SUPPRIMER' } → { ok: true }, 400 CONFIRM_REQUIRED sans le mot. État vide : séquences de trois jeux officiels
     (media.clip, PROTOCOL.md §8.4), lues dans l'index statique (ArcadianCards.officialCards) ou, à défaut, dans GET /games.
   Invariants : aucun texte de l'API n'entre en HTML (textContent seulement) ; un bouton reste désactivé pendant son
     appel ; retirer et supprimer demandent confirmation ; aucune séquence ne joue hors écran ni en mouvement réduit ;
     mode, genre, manette et écran secret sont affichés par la carte partagée, jamais redéfinis ici ; une photo ne part
     jamais en taille d'origine : recadrée au centre et réduite à 128 × 128 dans un canvas avant l'envoi.
   Testé par : scripts/test-api.js (retrait, suppression du jeu et effacement du compte par l'API) ; dans Edge, recettes
     de docs/RECETTES.md : RC-10, pas 8 (cartes .owned, « Retirer » et « Supprimer », titre piégé montré en texte) et
     RC-8 (débordement à 1366 et 390 px) ; vérifié à la main le 2026-11-28 en connexion de développement (création en mode
     démo, publication, retrait, mouvement réduit, focus au clavier ; pseudo, photo envoyée puis enlevée ; compte supprimé,
     session effacée, ancien jeton refusé en 401) avec captures à 1440 et 390 px. (NOTE 2026-12 : décision Q8, plus aucun navigateur automatisé)
   Dépend de config.js, api.js, taxonomy.js et game-card.js. */
(() => {
  const api = window.ArcadianAPI
  const cards = window.ArcadianCards

  // La fiche d'un jeu envoie ici les visiteurs non connectés avec ?next= : login.html est seul juge de cette destination.
  const next = new URLSearchParams(window.location.search).get('next')
  if (next) {
    window.location.replace('/login.html?next=' + encodeURIComponent(next))
    return
  }
  const session = api.requireAuth()
  if (!session) return

  // NOTE 2026-11 : l'API n'expose pas ces prix. Ils recopient server/config.js (credits.generate, credits.iterate) et
  // PROTOCOL.md §6, comme web/js/studio.js : un changement de tarif se reporte ici dans la même passe.
  const COSTS = { generate: 10, iterate: 3 }
  const LEDGER_MAX_ROWS = 20
  const REPORT_MAX_ERRORS = 6
  // Trois jeux officiels en mouvement suffisent à montrer ce que le Studio produit, sans alourdir la page.
  const SHOWCASE_COUNT = 3
  // Motifs écrits par le serveur au grand livre (server/auth.js, server/studio/pipeline.js).
  const LEDGER_REASONS = {
    welcome: 'Crédits de bienvenue',
    'studio.generate': 'Création d’un jeu',
    'studio.iterate': 'Retouche d’un jeu',
    'studio.generate.refund': 'Création échouée, crédits rendus',
    'studio.iterate.refund': 'Retouche échouée, crédits rendus',
  }
  const dayFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })
  const momentFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

  const $ = (id) => document.getElementById(id)
  const statusEl = $('account-status')
  const gamesRoot = $('games-root')
  const dialog = $('confirm')

  // Les enfants absents (null, false) sont ignorés : on peut écrire `condition && el(...)` dans une liste.
  function el(tag, props, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue
      if (key === 'text') node.textContent = value
      else node.setAttribute(key, value)
    }
    for (const child of children || []) if (child) node.append(child)
    return node
  }

  function formatDate(value, format) {
    const date = new Date(value)
    return value && !Number.isNaN(date.getTime()) ? format.format(date) : ''
  }

  // `many` sert aux pluriels irréguliers (jeu, jeux).
  const plural = (n, one, many) => n + ' ' + (n > 1 ? many || one + 's' : one)
  const quoted = (game) => '« ' + (game.title || 'Sans titre') + ' »'
  const gamePath = (game) => '/games/id/' + encodeURIComponent(game.id)
  const studioUrl = (game) => '/studio.html?game=' + encodeURIComponent(game.id)
  const isPublished = (game) => game.status === 'published'

  // Un 401 a déjà effacé la session (api.js) : il ne reste qu'à renvoyer vers la connexion.
  function sessionLost(err) {
    if (err.status !== 401) return false
    api.requireAuth()
    return true
  }

  function setStatus(message, kind) {
    statusEl.textContent = message
    statusEl.className = 'notice account__status' + (kind ? ' notice--' + kind : '')
    statusEl.scrollIntoView({ block: 'nearest' })
  }

  // Ce que le solde permet, en nombre de créations ou de retouches, pour que le chiffre parle de lui-même.
  function reachText(credits) {
    if (credits >= COSTS.generate) return 'De quoi créer ' + plural(Math.floor(credits / COSTS.generate), 'jeu', 'jeux')
    if (credits >= COSTS.iterate) return 'De quoi faire ' + plural(Math.floor(credits / COSTS.iterate), 'retouche')
    return 'Plus assez de crédits pour créer ou retoucher un jeu'
  }

  function renderUser(user) {
    if (!user) return
    $('account-name').textContent = user.name || 'Mon compte'
    $('account-email').textContent = user.email || ''
    renderProfile(user)
    if (!Number.isFinite(user.credits)) return
    $('balance-value').textContent = String(user.credits)
    $('balance-reach').textContent = reachText(user.credits)
  }

  function confirmAction(title, text, okLabel) {
    // Les navigateurs sans <dialog> gardent une confirmation, moins jolie mais tout aussi sûre.
    if (typeof dialog.showModal !== 'function') return Promise.resolve(window.confirm(title + '\n\n' + text))
    $('confirm-title').textContent = title
    $('confirm-text').textContent = text
    $('confirm-ok').textContent = okLabel
    // Échap ferme sans toucher à returnValue : sans remise à zéro, la réponse de la fois précédente resterait.
    dialog.returnValue = ''
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true })
      dialog.showModal()
    })
  }

  async function act(button, busyLabel, task) {
    const label = button.textContent
    button.disabled = true
    button.textContent = busyLabel
    try {
      // Les écritures ne sont pas relancées par api.js : le serveur, rendormi depuis l'affichage de la page, doit d'abord répondre.
      await api.wake()
      await task()
    } catch (err) {
      if (!sessionLost(err)) setStatus(err.message, 'error')
    } finally {
      button.disabled = false
      button.textContent = label
    }
  }

  function showReport(box, game, report) {
    const errors = Array.isArray(report.errors) ? report.errors : []
    const items = errors.slice(0, REPORT_MAX_ERRORS).map((e) => el('li', { text: (e.rule ? e.rule + ' : ' : '') + (e.message || '') }))
    if (errors.length > REPORT_MAX_ERRORS) items.push(el('li', { text: 'Et ' + plural(errors.length - REPORT_MAX_ERRORS, 'autre') + '.' }))
    box.className = 'owned__report notice notice--error'
    box.replaceChildren(
      el('strong', { text: quoted(game) + ' ne peut pas encore être publié.' }),
      el('ul', {}, items),
      el('a', { href: studioUrl(game), text: 'Corriger dans le Studio' }),
    )
  }

  async function publish(game, reportBox) {
    // NOTE 2026-11 : avant de publier, le serveur rejoue le jeu en entier puis fabrique ses aperçus, ce qui prend plus
    // d'une minute sur un petit serveur : sans ce message, le bouton « Vérification… » semblerait figé.
    setStatus('Vérification de ' + quoted(game) + ' : le jeu est rejoué en entier avant d’entrer au catalogue, cela peut prendre quelques minutes.')
    try {
      await api.post(gamePath(game) + '/publish')
    } catch (err) {
      if (err.status !== 422 || !err.data || !err.data.report) throw err
      showReport(reportBox, game, err.data.report)
      // Le message d'attente ne doit pas survivre au refus : il renvoie vers le rapport, collé sous la carte.
      setStatus(quoted(game) + ' n’est pas publié : le détail de la vérification est sous sa carte.', 'error')
      return
    }
    await loadGames()
    setStatus(quoted(game) + ' est publié : il apparaît dans le catalogue.', 'ok')
  }

  async function unpublish(game, button) {
    const sure = await confirmAction('Retirer ce jeu du catalogue ?', quoted(game) + ' quittera le catalogue et redeviendra un brouillon. Tu pourras le republier quand tu veux.', 'Retirer')
    if (!sure) return
    await act(button, 'Un instant…', async () => {
      await api.post(gamePath(game) + '/unpublish')
      await loadGames()
      setStatus(quoted(game) + ' est retiré du catalogue : c’est de nouveau un brouillon.', 'ok')
    })
  }

  async function remove(game, button) {
    const sure = await confirmAction('Supprimer ce jeu ?', quoted(game) + ' sera supprimé pour de bon, avec toutes ses versions. Cette action est irréversible.', 'Supprimer')
    if (!sure) return
    await act(button, 'Un instant…', async () => {
      await api.del(gamePath(game))
      await loadGames()
      setStatus(quoted(game) + ' est supprimé.', 'ok')
    })
  }

  function actionButton(label, className, ariaLabel, run) {
    const button = el('button', { type: 'button', class: 'btn btn--sm' + (className ? ' ' + className : ''), 'aria-label': ariaLabel, text: label })
    button.addEventListener('click', () => run(button))
    return button
  }

  // Un brouillon se joue par son identifiant : il n'a pas encore d'adresse publique (PROTOCOL.md §7).
  function actionsFor(game, report) {
    const playHref = isPublished(game) ? '/play.html?g=' + encodeURIComponent(game.slug) : '/play.html?draft=' + encodeURIComponent(game.id)
    return [
      el('a', { class: 'btn btn--sm btn--primary', href: playHref, 'aria-label': 'Jouer à ' + quoted(game), text: 'Jouer' }),
      el('a', { class: 'btn btn--sm', href: studioUrl(game), 'aria-label': 'Modifier ' + quoted(game) + ' dans le Studio', text: 'Modifier' }),
      isPublished(game)
        ? actionButton('Retirer', '', 'Retirer ' + quoted(game) + ' du catalogue', (button) => unpublish(game, button))
        : actionButton('Publier', 'btn--green', 'Publier ' + quoted(game), (button) => act(button, 'Vérification…', () => publish(game, report))),
      actionButton('Supprimer', 'btn--danger', 'Supprimer ' + quoted(game), (button) => remove(game, button)),
    ]
  }

  // La carte du catalogue (mode, genre, manette et pastille « Écran secret » comprises), plus ce qui ne regarde que
  // le propriétaire : état, date de la dernière retouche, actions.
  function ownedCard(game, index) {
    const card = cards.card(game, { index: index, heading: 'h4' })
    // Un brouillon n'a pas de fiche publique : sa carte mène au Studio, où il s'achève.
    if (!isPublished(game)) card.href = studioUrl(game)
    const thumb = card.querySelector('.game-card__thumb')
    if (thumb) thumb.append(el('span', { class: 'tag owned__state ' + (isPublished(game) ? 'tag--green' : 'tag--pink'), text: isPublished(game) ? 'Publié' : 'Brouillon' }))
    // L'auteur, c'est toi : la date de la dernière retouche t'en dit plus.
    const author = card.querySelector('.game-card__author')
    const updated = formatDate(game.updatedAt, dayFormat)
    if (author && updated) author.textContent = 'Modifié le ' + updated
    // Un brouillon n'a pas de parties à compter : on dit plutôt où il en est.
    const plays = card.querySelector('.game-card__plays')
    if (plays && !isPublished(game)) plays.textContent = 'Hors catalogue'
    const report = el('div', { class: 'owned__report hidden' })
    return el('article', { class: 'owned' }, [card, el('div', { class: 'owned__actions' }, actionsFor(game, report)), report])
  }

  function gameGroup(title, games, offset) {
    return el('div', { class: 'owned-group' }, [
      el('h3', { class: 'block__title owned-group__title' }, [title + ' ', el('span', { class: 'block__count', text: '(' + games.length + ')' })]),
      el('div', { class: 'owned-grid' }, games.map((game, i) => ownedCard(game, offset + i))),
    ])
  }

  /* ---------- État vide : trois séquences de jeux officiels ---------- */
  // Séquences de l'état vide en cours ({ watcher, player }) : arrêtées à chaque nouveau rendu de la liste.
  const showcase = []

  function stopShowcase() {
    for (const item of showcase.splice(0)) {
      if (item.watcher) item.watcher.disconnect()
      item.player.stop()
    }
  }

  // Elles jouent seules, mais seulement à l'écran et jamais en mouvement réduit.
  function playWhenSeen(node, player) {
    const update = (seen) => (seen && !cards.reducedMotion.matches ? player.play() : player.stop())
    const watcher = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => update(entries[entries.length - 1].isIntersecting))
      : null
    if (watcher) watcher.observe(node)
    else update(true)
    showcase.push({ watcher: watcher, player: player })
  }

  function reelItem(game) {
    const media = cards.facts(game).media
    const canvas = el('canvas', { class: 'reel__clip', 'aria-hidden': 'true' })
    const still = media.shots[0] && el('img', { class: 'reel__still', src: media.shots[0], alt: '', width: 320, height: 180, decoding: 'async' })
    const link = el('a', { class: 'reel__link', href: cards.gameUrl(game) }, [
      el('span', { class: 'reel__screen' }, [still, canvas]),
      el('span', { class: 'reel__title', text: game.title }),
    ])
    const item = el('li', { class: 'reel__item' }, [link])
    playWhenSeen(item, cards.clipPlayer(canvas, media.clip))
    return item
  }

  // L'index statique des jeux officiels (game-card.js) répond même quand le serveur dort ; le catalogue sert de secours.
  async function officialGames() {
    const fromIndex = typeof cards.officialCards === 'function' ? await cards.officialCards() : []
    if (fromIndex.length) return fromIndex
    const data = await api.get('/games?sort=popular')
    return data && Array.isArray(data.games) ? data.games : []
  }

  async function fillReel(reel) {
    let games = []
    try {
      games = await officialGames()
    } catch {
      // Sans catalogue, l'état vide garde son texte et son bouton : rien de plus à signaler.
    }
    // La liste a pu être redessinée pendant l'appel : une bande détachée ne doit plus rien lancer.
    if (!reel.isConnected) return
    const picks = games.filter((g) => g.official && (cards.facts(g).media || {}).clip).slice(0, SHOWCASE_COUNT)
    if (picks.length) reel.replaceChildren(...picks.map(reelItem))
    else reel.remove()
  }

  function emptyState() {
    const reel = el('ul', { class: 'reel', 'aria-label': 'Des jeux officiels en action' })
    // L'appel part tout de suite ; la bande est déjà dans la page quand il répond.
    fillReel(reel)
    return el('div', { class: 'card empty' }, [
      el('span', { class: 'eyebrow', text: 'Ton premier jeu' }),
      // Press Start 2P n'a pas de capitales accentuées : ce titre en pixels s'en passe.
      el('h3', { class: 'empty__title', text: 'Imagine un jeu, le Studio le fabrique' }),
      el('p', { class: 'empty__lead', text: 'Il se joue sur un grand écran et chaque téléphone devient une manette, sans rien installer. Voilà à quoi ressemblent les jeux officiels :' }),
      reel,
      el('a', { class: 'btn btn--primary', href: '/studio.html', text: 'Créer mon premier jeu' }),
      el('p', { class: 'empty__price', text: 'Une création coûte ' + plural(COSTS.generate, 'crédit') + ', rendus si le jeu ne passe pas la vérification.' }),
    ])
  }

  function renderGames(games) {
    stopShowcase()
    cards.release(gamesRoot)
    $('games-count').textContent = games.length ? '(' + games.length + ')' : ''
    $('games-new').classList.toggle('hidden', !games.length)
    if (!games.length) {
      gamesRoot.replaceChildren(emptyState())
      return
    }
    const drafts = games.filter((g) => !isPublished(g))
    const published = games.filter(isPublished)
    gamesRoot.replaceChildren(...[
      drafts.length && gameGroup('Brouillons', drafts, 0),
      published.length && gameGroup('Publiés', published, drafts.length),
    ].filter(Boolean))
  }

  async function loadGames() {
    gamesRoot.setAttribute('aria-busy', 'true')
    try {
      const data = await api.get('/me/games')
      renderGames(data && Array.isArray(data.games) ? data.games : [])
    } catch (err) {
      if (sessionLost(err)) return
      const retry = el('button', { type: 'button', class: 'btn btn--sm', text: 'Réessayer' })
      retry.addEventListener('click', loadGames)
      gamesRoot.replaceChildren(el('div', { class: 'card empty' }, [el('p', { class: 'notice notice--error', text: err.message }), retry]))
    } finally {
      gamesRoot.setAttribute('aria-busy', 'false')
    }
  }

  // GET /me/credits est une extension du serveur : sans elle, la carte d'historique reste cachée.
  async function loadLedger() {
    let entries
    try {
      const data = await api.get('/me/credits')
      entries = data && Array.isArray(data.ledger) ? data.ledger : []
    } catch {
      return
    }
    if (!entries.length) return
    const stamp = (e) => new Date(e.createdAt || e.created_at || 0).getTime() || 0
    const rows = entries.slice().sort((a, b) => stamp(b) - stamp(a)).slice(0, LEDGER_MAX_ROWS).map((e) => {
      const delta = Number(e.delta) || 0
      return el('li', { class: 'ledger__row' }, [
        el('span', { class: 'ledger__reason', text: LEDGER_REASONS[e.reason] || e.reason || 'Mouvement' }),
        el('span', { class: 'ledger__date', text: formatDate(e.createdAt || e.created_at, momentFormat) }),
        el('span', { class: 'ledger__delta ' + (delta < 0 ? 'ledger__delta--minus' : 'ledger__delta--plus'), text: (delta < 0 ? '−' : '+') + Math.abs(delta) }),
      ])
    })
    $('ledger-list').replaceChildren(...rows)
    $('ledger-card').classList.remove('hidden')
  }

  /* ---------- Mon profil : pseudo et photo (PROTOCOL.md §10.6) ---------- */
  const NAME_MIN = 2
  const NAME_MAX = 16
  const AVATAR_SIZE = 128
  // Plafond du serveur : 40 Ko. Mesuré ici sur le texte base64 envoyé, plus lourd que l'image : la marge est gratuite.
  const AVATAR_MAX_CHARS = 40 * 1000
  // Du plus fin au plus léger : une vignette de 128 px tient presque toujours au premier essai.
  const AVATAR_QUALITIES = [0.9, 0.75, 0.6, 0.45]
  const profileBox = document.querySelector('.profile')
  const nameInput = $('profile-name')
  const PROFILE_BUTTONS = ['profile-pick', 'profile-shoot', 'profile-remove', 'profile-save']
  let profileUser = null

  function setProfileStatus(message, kind) {
    const box = $('profile-status')
    box.textContent = message
    box.className = 'notice' + (kind ? ' notice--' + kind : '')
  }

  function profileBusy(busy) {
    profileBox.classList.toggle('is-busy', busy)
    for (const id of PROFILE_BUTTONS) $(id).disabled = busy
  }

  // GET /me rend un chemin de l'API ou une adresse complète : api.url() complète le premier.
  const avatarSrc = (url) => (/^https?:\/\//.test(url) ? url : api.url(url))

  // Press Start 2P n'a pas de capitales accentuées : seule une lettre sans accent passe en majuscule.
  function initialOf(name) {
    const first = Array.from(String(name || '').trim())[0] || '?'
    return /[a-z]/.test(first) ? first.toUpperCase() : first
  }

  // `src` : l'image à montrer dans le cadre, ou null pour l'initiale du pseudo.
  function showPhoto(src) {
    const img = $('profile-img')
    if (src) img.src = src
    else img.removeAttribute('src')
    img.classList.toggle('hidden', !src)
    $('profile-initial').textContent = initialOf(profileUser && profileUser.name)
    $('profile-initial').classList.toggle('hidden', Boolean(src))
    $('profile-remove').classList.toggle('hidden', !src)
  }

  function renderProfile(user) {
    profileUser = user
    // Un pseudo en cours de saisie n'est pas écrasé par un rafraîchissement de la session.
    if (document.activeElement !== nameInput) nameInput.value = user.name || ''
    // Pendant un envoi, le cadre garde l'aperçu de la photo qui part. Ensuite, avatarUrl porte la date de la photo
    // (server/db/schema.sql) : une photo changée a une nouvelle adresse, le cache d'une heure ne la masque pas.
    if (profileBox.classList.contains('is-busy')) return
    showPhoto(user.avatarUrl ? avatarSrc(user.avatarUrl) : null)
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error('Impossible de lire cette image. Essaie une photo au format JPEG ou PNG.'))
      }
      img.src = url
    })
  }

  // Recadrage carré au centre, puis réduction à 128 × 128 : seule cette vignette quitte l'appareil.
  function squareCanvas(img) {
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const ctx = canvas.getContext('2d')
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    // Fond des cartes sous une image transparente : en JPEG, la transparence deviendrait du noir.
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card-2').trim()
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
    return canvas
  }

  // WebP d'abord ; un navigateur qui ne sait pas l'écrire rend du PNG, remplacé alors par du JPEG, plus léger.
  // Rend une adresse data: (le type de l'image y est écrit), ou null si rien ne passe sous le plafond.
  function encodePhoto(canvas) {
    for (const quality of AVATAR_QUALITIES) {
      let data = canvas.toDataURL('image/webp', quality)
      if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality)
      if (data.length <= AVATAR_MAX_CHARS) return data
    }
    return null
  }

  function profileError(err) {
    if (sessionLost(err)) return
    // Le site et le serveur sont mis en ligne séparément : un serveur plus ancien n'a pas encore ces routes.
    const missing = err.status === 404 || err.status === 405
    setProfileStatus(missing ? 'Le profil ne peut pas encore être enregistré : le serveur n’est pas à jour. Réessaie plus tard.' : err.message, 'error')
  }

  // Écriture commune au pseudo et à la photo : boutons figés pendant l'appel, session relue ensuite pour que l'en-tête
  // et le titre de la page suivent.
  async function saveProfile(pending, task, done) {
    profileBusy(true)
    setProfileStatus(pending)
    try {
      await api.wake()
      await task()
      setProfileStatus(done, 'ok')
      api.me().catch(() => {})
      return true
    } catch (err) {
      profileError(err)
      return false
    } finally {
      profileBusy(false)
    }
  }

  async function uploadPhoto(file) {
    if (!file) return
    // Certains systèmes ne donnent aucun type (photo HEIC d'un iPhone) : le décodage tranchera.
    if (file.type && !file.type.startsWith('image/')) {
      setProfileStatus('Ce fichier n’est pas une image : choisis une photo (JPEG, PNG ou WebP).', 'error')
      return
    }
    let image
    try {
      image = encodePhoto(squareCanvas(await loadImage(file)))
    } catch (err) {
      setProfileStatus(err.message, 'error')
      return
    }
    if (!image) {
      setProfileStatus('Cette photo reste trop lourde, même réduite : essaie une autre image.', 'error')
      return
    }
    const before = $('profile-img').getAttribute('src')
    showPhoto(image)
    const saved = await saveProfile('Envoi de ta photo…', () => api.put('/me/avatar', { image }), 'Photo enregistrée : c’est elle que les autres verront dans le salon.')
    if (!saved) showPhoto(before)
  }

  function removePhoto() {
    return saveProfile('Un instant…', async () => {
      await api.del('/me/avatar')
      showPhoto(null)
    }, 'Photo enlevée.')
  }

  function saveName(event) {
    event.preventDefault()
    const name = nameInput.value.trim()
    if (name.length < NAME_MIN || name.length > NAME_MAX) {
      nameInput.setAttribute('aria-invalid', 'true')
      nameInput.focus()
      setProfileStatus('Ton pseudo doit faire de ' + NAME_MIN + ' à ' + NAME_MAX + ' caractères.', 'error')
      return
    }
    nameInput.value = name
    saveProfile('Enregistrement de ton pseudo…', () => api.put('/me', { name }), 'Pseudo enregistré : c’est lui que les autres verront dans le salon.')
  }

  function wireProfile() {
    $('profile-form').addEventListener('submit', saveName)
    nameInput.addEventListener('input', () => nameInput.removeAttribute('aria-invalid'))
    // Une photo perdue par le serveur (mise en veille sans base durable) laisse place à l'initiale.
    $('profile-img').addEventListener('error', () => showPhoto(null))
    $('profile-remove').addEventListener('click', removePhoto)
    for (const [buttonId, inputId] of [['profile-pick', 'profile-file'], ['profile-shoot', 'profile-camera']]) {
      const input = $(inputId)
      $(buttonId).addEventListener('click', () => input.click())
      input.addEventListener('change', () => {
        const file = input.files && input.files[0]
        // Remise à zéro : choisir deux fois de suite la même photo doit relancer l'envoi.
        input.value = ''
        uploadPhoto(file)
      })
    }
    // La prise de vue directe ne sert que sur un écran tactile : ailleurs, `capture` ouvre un simple choix de fichier.
    $('profile-shoot').classList.toggle('hidden', !window.matchMedia('(pointer: coarse)').matches)
  }

  /* ---------- Supprimer mon compte : effacement RGPD, DELETE /me { confirm } ---------- */
  // Mot exigé dans le corps par le serveur (400 CONFIRM_REQUIRED sinon) : le taper prouve que la suppression est voulue.
  const ERASE_WORD = 'SUPPRIMER'
  const eraseInput = $('erase-confirm')
  const eraseButton = $('erase-submit')
  const eraseReady = () => eraseInput.value.trim() === ERASE_WORD

  function setEraseStatus(message, kind) {
    const box = $('erase-status')
    box.textContent = message
    box.className = 'notice' + (kind ? ' notice--' + kind : '')
  }

  // NOTE 2026-11 : api.del(path) n'envoie aucun corps, or DELETE /me l'exige. L'appel garde l'adresse du client
  // (api.url, lue dans config.js) et son jeton, et rend une erreur de même forme que les siennes ({ status, message,
  // data }). Le jour où api.del acceptera un corps, il remplacera cette fonction.
  async function sendErase() {
    const s = api.session()
    let res
    try {
      res = await fetch(api.url('/me'), {
        method: 'DELETE',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s ? s.token : '') },
        body: JSON.stringify({ confirm: ERASE_WORD }),
      })
    } catch {
      throw Object.assign(new Error('Serveur injoignable. Vérifie ta connexion puis réessaie.'), { status: 0 })
    }
    if (res.ok) return
    let data = null
    try { data = await res.json() } catch { /* réponse sans corps JSON : celle d'un hébergeur, ou d'un serveur plus ancien */ }
    // Compte effacé entre la vérification du jeton et l'effacement (autre onglet) : le but est atteint.
    if (res.status === 404 && data && data.error === 'UNKNOWN_USER') return
    // Comme api.js : un jeton refusé ne doit pas laisser croire à l'en-tête que l'on est encore connecté.
    const now = api.session()
    if (res.status === 401 && s && now && now.token === s.token) api.setSession(null)
    const message = data && typeof data.message === 'string' && data.message
    throw Object.assign(new Error(message || 'La suppression a échoué. Réessaie dans un instant.'), { status: res.status, data })
  }

  function eraseErrorText(err) {
    // Le site et le serveur sont mis en ligne séparément : un serveur plus ancien n'a pas encore cette route.
    const unknownRoute = (err.status === 404 && (!err.data || err.data.error === 'NOT_FOUND')) || err.status === 405
    if (unknownRoute) return 'La suppression n’est pas encore possible : le serveur n’est pas à jour. Réessaie plus tard.'
    if (err.data && err.data.error === 'CONFIRM_REQUIRED') return 'Tape SUPPRIMER, en majuscules, pour confirmer.'
    return err.message
  }

  async function eraseAccount(event) {
    event.preventDefault()
    if (!eraseReady()) return
    const label = eraseButton.textContent
    eraseButton.disabled = true
    eraseInput.disabled = true
    eraseButton.textContent = 'Suppression…'
    setEraseStatus('Suppression de ton compte…')
    try {
      // Les écritures ne sont pas relancées : le serveur, rendormi depuis l'affichage de la page, doit d'abord répondre.
      await api.wake()
      await sendErase()
    } catch (err) {
      eraseInput.disabled = false
      eraseButton.textContent = label
      eraseButton.disabled = !eraseReady()
      if (!sessionLost(err)) setEraseStatus(eraseErrorText(err), 'error')
      return
    }
    // Le compte n'existe plus : sa session part avec lui, et la page n'a plus rien à montrer.
    api.logout('/')
  }

  function wireErase() {
    $('erase-form').addEventListener('submit', eraseAccount)
    eraseInput.addEventListener('input', () => { eraseButton.disabled = !eraseReady() })
  }

  $('account-logout').addEventListener('click', () => api.logout())
  $('cost-generate').textContent = plural(COSTS.generate, 'crédit')
  $('cost-iterate').textContent = plural(COSTS.iterate, 'crédit')
  wireProfile()
  wireErase()

  renderUser(session.user)
  // api.me() rafraîchit la session, ce qui met aussi à jour le solde affiché dans l'en-tête.
  window.addEventListener('arcadian:session', (event) => renderUser(event.detail && event.detail.user))
  api.me().then((user) => { if (!user) api.requireAuth() }, () => {})
  loadGames()
  loadLedger()
})()
