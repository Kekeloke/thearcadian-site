/* Arcadian — page compte (account.html). N'expose rien sur window.
   Rôle : le pseudo en tête ; le reste de la page (or, grades, parties, groupes) vient d'account-progress.js.
     NOTE 2026-12 (2.13.3, E23, PROTOCOL §78.1) : profil, déconnexion et suppression du compte (effacement RGPD, derrière un
     lien) vivent repliés dans « Réglages du compte », en bas ; profil en tête de page DEPRECATED 2026-12. NOTE 2026-12 (2.13.1, S46, décision du propriétaire du 2026-12-20) : les joueurs ne créent plus de
     jeux sur le site ; « Mes crédits », leur historique et « Mes jeux » (publier, retirer, supprimer, modifier dans le
     Studio) sont retirés de la page. Le serveur garde ces routes (GET /me/credits, /me/games, DEPRECATED 2026-12).
   Contrat : PROTOCOL.md §10.6 : GET /me, PUT /me { name } (2 à 16 caractères).
     NOTE 2026-12 (2.14.0, contrat des Skins §7) : la photo du profil est retirée (PUT et DELETE /me/avatar rendent 410) ;
     le visage du joueur est son Skin (account-skins.js). Effacement (2026-11) : DELETE /me { confirm: 'SUPPRIMER' } → { ok: true },
     400 CONFIRM_REQUIRED sans le mot.
   Invariants : aucun texte de l'API n'entre en HTML (textContent seulement) ; un bouton reste désactivé pendant son
     appel.
   Testé par : scripts/test-api.js (effacement du compte par l'API) et scripts/test-compte-page.js (page dans jsdom) ;
     dans Edge, recette RC-8 de docs/RECETTES.md (débordement à 1366 et 390 px).
   Dépend de config.js, api.js et account-progress.js. */
(() => {
  const api = window.ArcadianAPI

  // La fiche d'un jeu envoie ici les visiteurs non connectés avec ?next= : login.html est seul juge de cette destination.
  const next = new URLSearchParams(window.location.search).get('next')
  if (next) {
    window.location.replace('/login.html?next=' + encodeURIComponent(next))
    return
  }
  // NOTE 2026-12-22 (B1, captures 60 à 63, PROTOCOL §61.7, C-106) : requireAuth() renvoyait à la connexion avant tout, et
  //   le compte du téléphone sans session Arcadian ne voyait jamais sa progression. Sans session, ce compte-là ouvre la
  //   page à sa seule progression (account-progress.js, chargé avant) : ni profil, ni déconnexion, ni suppression du
  //   compte Arcadian, qui demandent une session ; boutique, @ et envoi restent au joueur Google. Sinon, la connexion.
  const progress = window.ArcadianProgress
  if (!api.session() && progress && progress.phoneOnly && progress.phoneOnly()) {
    for (const sel of ['#account-logout', '#erase-open', '#account-email', '.profile', '.erase']) {
      const node = document.querySelector(sel)
      if (node) node.classList.add('hidden')
    }
    return
  }
  // 2.14.0 (D-401, PROTOCOL §88) : joueur connecté par son nom de compte, sans session du site (elle demande un e-mail) :
  //   même page, avec sa déconnexion ; profil et suppression d'un compte par e-mail n'ont pas d'objet pour lui.
  if (!api.session() && progress && progress.signIn && progress.signIn() === 'compte') {
    for (const sel of ['#erase-open', '#account-email', '.profile', '.erase']) {
      const node = document.querySelector(sel)
      if (node) node.classList.add('hidden')
    }
    document.getElementById('account-logout').addEventListener('click', () => api.logout())
    return
  }
  // Compte du téléphone dont le stockage local a été vidé : s'il se retrouve, la page repart sur sa progression.
  if (!api.session() && progress && progress.recover && !progress.signIn()) {
    progress.recover().then((found) => (found ? window.location.reload() : api.requireAuth()))
    return
  }
  const session = api.requireAuth()
  if (!session) return

  const $ = (id) => document.getElementById(id)

  // Un 401 a déjà effacé la session (api.js) : il ne reste qu'à renvoyer vers la connexion.
  function sessionLost(err) {
    if (err.status !== 401) return false
    api.requireAuth()
    return true
  }

  function renderUser(user) {
    if (!user) return
    $('account-name').textContent = user.name || 'Mon compte'
    $('account-email').textContent = user.email || ''
    renderProfile(user)
  }

  /* ---------- Mon profil : pseudo (PROTOCOL.md §10.6) ---------- */
  const NAME_MIN = 2
  const NAME_MAX = 16
  const nameInput = $('profile-name')

  function setProfileStatus(message, kind) {
    const box = $('profile-status')
    box.textContent = message
    box.className = 'notice' + (kind ? ' notice--' + kind : '')
  }

  function profileBusy(busy) { $('profile-save').disabled = busy }

  function renderProfile(user) {
    // Un pseudo en cours de saisie n'est pas écrasé par un rafraîchissement de la session.
    if (document.activeElement !== nameInput) nameInput.value = user.name || ''
  }

  function profileError(err) {
    if (sessionLost(err)) return
    // Le site et le serveur sont mis en ligne séparément : un serveur plus ancien n'a pas encore ces routes.
    const missing = err.status === 404 || err.status === 405
    setProfileStatus(missing ? 'Le profil ne peut pas encore être enregistré : le serveur n’est pas à jour. Réessaie plus tard.' : err.message, 'error')
  }

  // Bouton figé pendant l'appel, session relue ensuite pour que l'en-tête et le titre de la page suivent.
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
    saveProfile('Enregistrement de ton pseudo…', () => api.put('/me', { name }), 'Pseudo enregistré : c’est lui que les autres verront dans le groupe.')
  }

  function wireProfile() {
    $('profile-form').addEventListener('submit', saveName)
    nameInput.addEventListener('input', () => nameInput.removeAttribute('aria-invalid'))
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
    // Le compte est déjà effacé : un échec de la progression se dit à part, sans laisser croire que rien n'a été fait.
    try {
      await eraseProgressToo()
    } catch {
      api.setSession(null)
      setEraseStatus('Ton compte est supprimé, mais pas la progression de cet appareil. Recharge la page pour l’effacer.', 'error')
      return
    }
    // Le compte n'existe plus : sa session part avec lui, et la page n'a plus rien à montrer.
    api.logout('/')
  }

  // NOTE 2026-12 (2.13, PROTOCOL §36.5) : le serveur efface déjà le joueur lié au compte ; un joueur connecté sur cet
  //   appareil sans lien (Google avant la 2.13) ne se retrouve que par son jeton, d'où ce second appel, case cochée.
  async function eraseProgressToo() {
    const progress = window.ArcadianProgress
    const box = $('erase-also')
    if (!progress || !box || !box.checked) return
    await progress.eraseAll()
  }

  function wireErase() {
    const progress = window.ArcadianProgress
    if ($('erase-also-row') && progress && (progress.hasPlayer() || progress.phoneOnly())) $('erase-also-row').hidden = false
    $('erase-open').addEventListener('click', () => {
      const box = $('erase')
      box.hidden = !box.hidden
      $('erase-open').setAttribute('aria-expanded', String(!box.hidden))
      if (!box.hidden) eraseInput.focus()
    })
    $('erase-form').addEventListener('submit', eraseAccount)
    eraseInput.addEventListener('input', () => { eraseButton.disabled = !eraseReady() })
  }

  $('account-logout').addEventListener('click', () => api.logout())
  wireProfile()
  wireErase()

  renderUser(session.user)
  // api.me() rafraîchit la session, ce qui met aussi à jour le pseudo et le Skin de l'en-tête.
  window.addEventListener('arcadian:session', (event) => renderUser(event.detail && event.detail.user))
  api.me().then((user) => { if (!user) api.requireAuth() }, () => {})
})()
