/* Arcadian — page « Demander un jeu sur mesure » (web/sur-mesure.html). N'expose rien sur window.
   Rôle : NOTE 2026-12 (2.13.1, S46, décision du propriétaire du 2026-12-20) : les joueurs ne créent plus de jeux sur le
     site ; ils demandent à l'équipe The Arcadian un jeu fait pour eux. Ce script vérifie le formulaire comme le serveur,
     l'envoie, dit « Demande reçue », et garde dans ce navigateur de quoi retirer la demande.
   Contrat : POST /api/requests { who, whoOther?, idea, email, consent: true, website, t } → 201 { ok, id, key } ;
     400 { error: 'INVALID_REQUEST', field, message } ; 413 ; 429 { message } ; 503 { error: 'REQUESTS_FULL', message } ;
     POST /api/requests/:id/erase { key } → 200 { ok: true } (server/api/requests.js, posé par s46-serveur). L'adresse de
     l'API vient de window.ARCADIAN (web/js/config.js) par ArcadianAPI.url, jamais écrite ici.
   Invariants : l'e-mail ne quitte la page que dans le corps du POST : jamais dans une adresse, jamais en stockage local ou
     de session ; aucun jeton de compte n'accompagne une demande (elle est anonyme, on n'envoie pas Authorization) ; les
     règles de validation sont celles du serveur, qui reste seul juge ; un texte du serveur n'entre que par textContent ;
     le bouton reste désactivé pendant l'envoi : un POST n'est jamais rejoué tout seul.
   Testé par : scripts/test-sur-mesure.js (page dans jsdom, identifiants de sur-mesure.html) ; à l'écran, Edge à 1280 et
     390 px (compte rendu notes/pose/s46-site.md du chantier 2.13.1). */
(() => {
  'use strict'
  const api = window.ArcadianAPI
  const $ = (id) => document.getElementById(id)
  const form = $('sm-form')
  if (!form) return

  const shownAt = Date.now()
  const WHO = ['joueur', 'amis', 'organisation', 'ecole', 'autre']
  const IDEA_MIN = 20
  const IDEA_MAX = 2000
  const LINKS_MAX = 3
  const WHO_OTHER_MAX = 60
  const EMAIL_MAX = 254
  // Au-delà de ce délai sans réponse, Render (offre gratuite) est sans doute en train de se réveiller : on le dit.
  const SLOW_MS = 3000
  // Demandes gardées pour « Retirer » : 10 au plus, purgées après un an (durée de conservation du serveur).
  const MINE_KEY = 'arcadian.requests'
  const MINE_MAX = 10
  const MINE_DAYS = 365
  // Brouillon de la session : qui et l'envie, jamais l'e-mail (une donnée personnelle ne dort pas dans le navigateur).
  const DRAFT_KEY = 'arcadian.surmesure.brouillon'

  const MESSAGES = {
    who: 'Choisis qui fait la demande.',
    ideaShort: 'Décris ton envie en 20 caractères au moins.',
    ideaLong: '2 000 caractères au plus.',
    ideaLinks: 'Trois liens au plus dans ta description.',
    email: 'Donne une adresse e-mail valide pour qu’on puisse te répondre.',
    consent: 'Coche la case pour accepter qu’on t’écrive au sujet de ta demande.',
    whoOther: 'Précise en 60 caractères au plus.',
  }
  // Ordre de la page : le premier champ fautif reçoit le focus.
  const FIELDS = [
    { name: 'who', input: () => form.querySelector('input[name="who"]:checked') || form.querySelector('input[name="who"]'), error: 'sm-who-error', box: 'sm-who' },
    { name: 'whoOther', input: () => $('sm-who-other'), error: 'sm-who-other-error' },
    { name: 'idea', input: () => $('sm-idea'), error: 'sm-idea-error' },
    { name: 'email', input: () => $('sm-email'), error: 'sm-email-error' },
    { name: 'consent', input: () => $('sm-consent'), error: 'sm-consent-error' },
  ]

  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  // NOTE 2026-12 (2.13.2, chasse-site n° 7) : longueurs en caractères (points de code), comme chars() du serveur ;
  //   .length comptait un émoji pour deux, et le compteur contredisait le refus du serveur.
  const len = (s) => Array.from(String(s)).length
  // NOTE 2026-12 (2.13.2, chasse-site n° 3) : même borne que HUMAN_MS du serveur (server/api/requests.js), qui prend un
  //   envoi plus rapide pour un robot et le jette en silence ; la page attend donc toujours ce délai avant de poster.
  const HUMAN_MS = 3000

  // Même nettoyage que le serveur : forme NFC, fins de ligne Unix, ni caractère de contrôle ni marque de sens d'écriture
  // (U+202A-202E, U+2066-2069), qui pourraient retourner l'affichage d'un texte relu par l'équipe.
  function cleanIdea(text) {
    return String(text || '').normalize('NFC').replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, '').trim()
  }
  const countLinks = (text) => (text.match(/\bhttps?:\/\/|\bwww\./gi) || []).length
  const cleanEmail = (text) => String(text || '').trim()
  function validEmail(email) {
    if (!email || email.length > EMAIL_MAX || /[\s<>",;]/.test(email)) return false
    // Même forme qu'EMAIL_RE du serveur : un domaine final non latin (adresse IDN, .рф) est admis.
    return /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)*\.[^@\s.]{2,}$/.test(email)
  }
  const chosenWho = () => { const r = form.querySelector('input[name="who"]:checked'); return r ? r.value : '' }

  // Valeurs prêtes à envoyer et erreurs par champ (clé du champ → message), dans l'ordre de la page.
  function collect() {
    const who = chosenWho()
    const idea = cleanIdea($('sm-idea').value)
    const email = cleanEmail($('sm-email').value)
    const whoOther = who === 'autre' ? $('sm-who-other').value.trim() : ''
    const errors = {}
    if (!WHO.includes(who)) errors.who = MESSAGES.who
    if (len(whoOther) > WHO_OTHER_MAX) errors.whoOther = MESSAGES.whoOther
    if (len(idea) < IDEA_MIN) errors.idea = MESSAGES.ideaShort
    else if (len(idea) > IDEA_MAX) errors.idea = MESSAGES.ideaLong
    else if (countLinks(idea) > LINKS_MAX) errors.idea = MESSAGES.ideaLinks
    if (!validEmail(email)) errors.email = MESSAGES.email
    if (!$('sm-consent').checked) errors.consent = MESSAGES.consent
    const body = { who, idea, email, consent: true, website: $('sm-website').value, t: Date.now() - shownAt }
    if (whoOther) body.whoOther = whoOther
    return { body, errors }
  }

  /* ---------- Erreurs : par champ (aria-invalid, message relié) et résumé focalisable en tête ---------- */
  function showErrors(errors) {
    const bad = []
    for (const f of FIELDS) {
      const message = errors[f.name] || ''
      const node = $(f.error)
      if (node) { node.textContent = message; node.hidden = !message }
      if (f.name === 'who') $('sm-who').classList.toggle('sm-who--erreur', Boolean(message))
      else if (f.input()) f.input().setAttribute('aria-invalid', String(Boolean(message)))
      if (message) bad.push(f)
    }
    const summary = $('sm-errors')
    if (!bad.length) { summary.hidden = true; summary.replaceChildren(); return null }
    const items = bad.map((f) => {
      const li = document.createElement('li')
      li.textContent = errors[f.name]
      return li
    })
    const title = document.createElement('p')
    title.textContent = bad.length > 1 ? 'Il reste ' + bad.length + ' points à corriger :' : 'Il reste un point à corriger :'
    const list = document.createElement('ul')
    list.append(...items)
    summary.replaceChildren(title, list)
    summary.hidden = false
    return bad[0]
  }

  // Message général (serveur, réseau), sans champ désigné.
  function showGeneral(message) {
    const summary = $('sm-errors')
    const p = document.createElement('p')
    p.textContent = message
    summary.replaceChildren(p)
    summary.hidden = false
    summary.focus()
  }

  /* ---------- Stockage local : de quoi retirer ses demandes, sans aucune donnée personnelle ---------- */
  function readMine() {
    try {
      const list = JSON.parse(localStorage.getItem(MINE_KEY) || '[]')
      const limit = Date.now() - MINE_DAYS * 86400000
      return Array.isArray(list) ? list.filter((r) => r && typeof r.id === 'string' && typeof r.key === 'string' && r.at > limit).slice(0, MINE_MAX) : []
    } catch { return [] }
  }
  function writeMine(list) {
    try { localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, MINE_MAX))) } catch { /* stockage refusé : la demande est partie quand même */ }
  }
  function saveDraft() {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ who: chosenWho(), whoOther: $('sm-who-other').value, idea: $('sm-idea').value })) } catch { /* navigation privée stricte */ }
  }
  function restoreDraft() {
    let draft = null
    try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null') } catch { draft = null }
    if (!draft || typeof draft !== 'object') return
    const radio = WHO.includes(draft.who) ? form.querySelector('input[name="who"][value="' + draft.who + '"]') : null
    if (radio) radio.checked = true
    // NOTE 2026-12 (2.13.2, revue de chasse-site n° 7) : « Précise » se coupe en caractères, comme l'envie ; son maxlength
    //   (120 unités UTF-16) laisse passer 60 émojis, la borne de 60 caractères restant tenue par collect().
    if (typeof draft.whoOther === 'string') $('sm-who-other').value = Array.from(draft.whoOther).slice(0, WHO_OTHER_MAX).join('')
    if (typeof draft.idea === 'string') $('sm-idea').value = Array.from(draft.idea).slice(0, IDEA_MAX).join('')
  }
  const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* rien à effacer */ } }

  /* ---------- Envoi : fetch direct, sans le jeton d'un compte connecté ---------- */
  async function send(path, body) {
    let res
    try {
      res = await fetch(api.url(path), { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    } catch {
      throw Object.assign(new Error('Serveur injoignable. Vérifie ta connexion puis réessaie.'), { status: 0 })
    }
    let data = null
    try { data = await res.json() } catch { data = null }
    if (res.ok) return data || {}
    const err = new Error((data && typeof data.message === 'string' && data.message) || '')
    err.status = res.status
    err.data = data
    throw err
  }

  // Texte d'une erreur d'envoi, toujours en français et sans jargon.
  function errorText(err) {
    const code = err.data && err.data.error
    if (err.status === 0) return 'Serveur injoignable. Vérifie ta connexion puis réessaie.'
    // Site et serveur partent séparément : un serveur plus ancien n'a pas encore cette route.
    if (err.status === 404 || err.status === 405) return 'Les demandes ne sont pas encore ouvertes : le serveur n’est pas à jour. Réessaie plus tard.'
    if (err.status === 413) return 'Ta demande est trop longue : raccourcis ton texte.'
    if (err.status === 429) return err.message || 'Trop de demandes envoyées depuis ta connexion : réessaie plus tard.'
    if (code === 'REQUESTS_FULL') return err.message || 'Les demandes sont momentanément fermées : réessaie demain.'
    if (err.status >= 500) return 'Le serveur a rencontré une erreur. Réessaie dans un instant.'
    return err.message || 'La demande n’a pas pu partir. Réessaie dans un instant.'
  }

  /* ---------- Envoyer la demande ---------- */
  const submit = $('sm-submit')
  const status = $('sm-status')
  let sending = false

  async function onSubmit(event) {
    event.preventDefault()
    if (sending) return
    const { body, errors } = collect()
    const first = showErrors(errors)
    if (first) {
      const target = first.input()
      if (target) target.focus()
      else $('sm-errors').focus()
      return
    }
    sending = true
    submit.disabled = true
    const label = submit.textContent
    submit.textContent = 'Envoi…'
    status.textContent = ''
    const slow = setTimeout(() => { status.textContent = 'Le serveur se réveille, encore un instant…' }, SLOW_MS)
    try {
      // Les écritures ne se rejouent pas : on attend d'abord que le serveur endormi réponde à une lecture.
      await api.wake().catch(() => {})
      const rest = shownAt + HUMAN_MS - Date.now()
      if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest + 50))
      body.t = Date.now() - shownAt
      const data = await send('/requests', body)
      if (data && typeof data.id === 'string' && typeof data.key === 'string') {
        writeMine([{ id: data.id, key: data.key, at: Date.now() }, ...readMine().filter((r) => r.id !== data.id)])
      }
      clearDraft()
      done(data)
    } catch (err) {
      const field = err.data && err.data.field
      if (err.status === 400 && field && FIELDS.some((f) => f.name === field)) {
        const target = showErrors({ [field]: err.message || 'Ce champ n’est pas valide.' })
        if (target && target.input()) target.input().focus()
      } else {
        showGeneral(errorText(err))
      }
    } finally {
      clearTimeout(slow)
      status.textContent = ''
      submit.textContent = label
      submit.disabled = false
      sending = false
    }
  }

  // Réussite : le formulaire laisse la place au message, qui prend le focus pour être lu tout de suite.
  let lastRequest = null
  function done(data) {
    lastRequest = data && data.id ? { id: data.id, key: data.key } : null
    form.reset()
    updateCount()
    toggleOther()
    form.hidden = true
    $('sm-done-erase').hidden = !lastRequest
    $('sm-done-status').textContent = ''
    $('sm-done').hidden = false
    $('sm-done-title').focus()
    renderMine()
  }

  /* ---------- Retirer une demande (clé gardée dans ce navigateur) ---------- */
  async function erase(entry, button, statusNode) {
    button.disabled = true
    try {
      await api.wake().catch(() => {})
      await send('/requests/' + encodeURIComponent(entry.id) + '/erase', { key: entry.key })
      writeMine(readMine().filter((r) => r.id !== entry.id))
      if (lastRequest && lastRequest.id === entry.id) { lastRequest = null; $('sm-done-erase').hidden = true }
      // NOTE 2026-12 (2.13.2, chasse-site n° 6) : renderMine() refait la liste et emportait la note de la ligne (et la
      //   section, vide, se cachait) ; la confirmation va dans #sm-mine-status, hors de la liste, qui garde la section.
      renderMine()
      const out = statusNode.isConnected ? statusNode : $('sm-mine-status')
      out.textContent = 'Demande retirée : l’équipe ne la verra pas.'
      if (out === $('sm-mine-status')) $('sm-mine').hidden = false
    } catch (err) {
      statusNode.textContent = errorText(err)
      button.disabled = false
    }
  }

  const dayFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })
  function renderMine() {
    const list = readMine()
    const box = $('sm-mine')
    box.hidden = !list.length && !$('sm-mine-status').textContent
    $('sm-mine-list').replaceChildren(...list.map((entry) => {
      const li = document.createElement('li')
      li.className = 'sm-mine__item'
      const when = document.createElement('span')
      when.textContent = 'Envoyée le ' + dayFormat.format(new Date(entry.at))
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'btn btn--sm sm-retirer'
      button.textContent = 'Retirer'
      button.setAttribute('aria-label', 'Retirer la demande envoyée le ' + dayFormat.format(new Date(entry.at)))
      const note = document.createElement('span')
      note.className = 'sm-mine__statut'
      note.setAttribute('role', 'status')
      button.addEventListener('click', () => erase(entry, button, $('sm-done').hidden ? note : $('sm-done-status')))
      li.append(when, button, note)
      return li
    }))
  }

  /* ---------- Saisie : compteur, champ « Autre », brouillon ---------- */
  function updateCount() {
    const n = len($('sm-idea').value)
    $('sm-idea-count').textContent = fmt(n) + ' / ' + fmt(IDEA_MAX)
  }
  function toggleOther() {
    const other = chosenWho() === 'autre'
    $('sm-who-other-field').hidden = !other
  }

  restoreDraft()
  updateCount()
  toggleOther()
  renderMine()
  form.addEventListener('submit', onSubmit)
  form.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'who') { toggleOther(); $('sm-who').classList.remove('sm-who--erreur'); $('sm-who-error').hidden = true }
    saveDraft()
  })
  $('sm-idea').addEventListener('input', () => { updateCount(); saveDraft() })
  $('sm-who-other').addEventListener('input', saveDraft)
  $('sm-done-erase').addEventListener('click', () => { if (lastRequest) erase(lastRequest, $('sm-done-erase'), $('sm-done-status')) })
})()
