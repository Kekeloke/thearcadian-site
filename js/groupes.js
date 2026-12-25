/* Arcadian — page « Groupes » (web/groupes.html ; PROTOCOL §40.6 et §40.9, contrat du lot S7 §1.1).
   Rôle : deux entrées, Créer et Rejoindre, puis l'entraînement seul. « Créer un groupe » mène à /play.html?nouvelle=
     (l'écran ouvre aussitôt un groupe neuf) ; « Rejoindre un groupe » est la liste des groupes ouverts
     (GET /api/groups toutes les 10 s, onglet visible seulement ; « Actualiser » toutes les 5 s au plus), en lignes façon
     liste de serveurs, recherche par nom, « Rejoindre » et « Regarder », et dessous, en petit, « J'ai un code » ;
     « S'entraîner seul » liste les jeux officiels jouables seul contre des robots (/play.html?seul=<slug>, §40.8).
   Contrat : après /js/config.js, /js/api.js, /js/chrome.js, /js/taxonomy.js, /js/game-card.js, /sdk/host/qr.js et
     /js/groupe-ruban.js (ruban du groupe ouvert, nourri par l'événement « arcadian:groups » à chaque lecture).
   Invariants : tout texte venu du serveur (pseudos, titres) est posé en textContent ; un code n'entre dans une
     adresse que s'il est fait de quatre lettres de l'alphabet du relais ; la liste n'est redessinée que si elle change,
     pour ne pas voler le focus toutes les 10 s.
   NOTE 2026-12 (2.13.1, S12, PROTOCOL §44) : le code d'un groupe n'entre jamais dans la page (ni texte, ni attribut, ni
     adresse) : la ligne est tenue par son `id`, « Rejoindre » montre le QR de la fenêtre du code de la manette
     (c.html?groupe=<id>), « Regarder » demande le code. « Actualiser », « et N autres » (coupe à 100 du relais), ligne
     « Fermé » 10 s quand un groupe disparaît.
   NOTE 2026-12 (2.14.4 (D-488), demande du propriétaire) : un groupe n'a plus de paramètres, tous sont pareils ; la liste
     n'a donc plus ni filtres, ni « Détails », ni étiquette d'accès. Seule trace : un groupe ouvert par une page d'avant
     (`access: 'public'`) publie son code et son hôte ; on y entre et on le regarde sans rien taper.
   NOTE 2026-12 (2.13.2, vague 2 points 4 à 6, demandes du propriétaire du 2026-12-21) : carte « S'entraîner seul »
     retirée (la liste des jeux reste plus bas), « Créer » toujours neuf, liste de serveurs ; le reste du §44 tient.
   Testé par : scripts/test-groupe.js (liste), scripts/test-groupe-acces.js (page en jsdom) et les recettes RC-25, RC-36. */
(() => {
  const conf = window.ARCADIAN || {}
  const api = window.ArcadianAPI
  const cards = window.ArcadianCards
  const tax = window.ArcadianTaxonomy
  const My = window.ArcadianMyGroups
  const WORDS = (tax && tax.WORDS) || { group: 'groupe', groups: 'groupes' }
  const EVERY_MS = 10 * 1000
  // Alphabet des codes du relais (server/relay.js, ALPHABET) : ni I ni O, qu'on confond avec 1 et 0.
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const CODE_RE = /^[A-HJ-NP-Z]{4}$/
  const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
  // Étapes de `step` (§40.6, égales à `seats.step` du §23.7.2, plus `groupe`), dans les mots de l'écran du groupe.
  // NOTE 2026-12 (2.13.1, S9, PROTOCOL §43) : même table que STEP_LABELS de screen-hint.js (Terrain, Règles, Mises puis
  //   Persos) ; `prereglage` gardée pour un écran 2.13.0, DEPRECATED 2026-12.
  // NOTE 2026-12 (2.13.1, S38 bis, S33, S41, PROTOCOL §54) : même table neuve que screen-hint.js (catégories, Persos puis
  //   Paris, `pret` gardée pour un écran d'avant).
  const STEP_LABELS = { groupe: 'Choix du jeu', accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', rythme: 'Rythme', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles', mort: 'Règles', depart: 'Stats', persos: 'Skins', mises: 'Paris', pret: 'Lancement', manche: 'Manche', podium: 'Podium' }
  const cap = (word) => word.charAt(0).toUpperCase() + word.slice(1)

  const $ = (id) => document.getElementById(id)
  function el(tag, attrs, children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue
      if (key === 'text') node.textContent = value
      else if (key === 'class') node.className = value
      else node.setAttribute(key, value === true ? '' : value)
    }
    for (const child of children || []) if (child) node.append(child)
    return node
  }
  function say(text) {
    const node = $('groupes-status')
    node.textContent = text || ''
    node.classList.toggle('hidden', !text)
  }

  /* ---------- Lecture de la liste ---------- */

  const str = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
  const int = (value, lo, hi) => (Number.isInteger(value) && value >= lo && value <= hi ? value : null)
  // Identifiant public d'un groupe de la liste (`id`, le `lid` du relais, PROTOCOL §44) : 16 signes base64url, sans lien
  // avec le code. Bornes larges pour qu'un relais plus récent puisse l'allonger.
  const ID_RE = /^[A-Za-z0-9_-]{8,32}$/

  // Seules les lignes bien formées comptent : un relais plus récent peut ajouter des champs, jamais forcer un texte dans
  // la page.
  // NOTE 2026-12 (2.14.4 (D-488)) : l'accès ne se montre plus, mais il décide encore si le code peut entrer dans la page :
  //   un groupe public d'une page d'avant donne le sien, tout autre se rejoint avec le code que donne l'hôte.
  function cleanGroup(g) {
    if (!g || typeof g !== 'object') return null
    // NOTE 2026-12-25 (2.14.2, D-462, PROTOCOL §95) : `mine`, un groupe où ce compte a tenu une place ; le seul cas où un
    //   groupe privé paraît, et le téléphone du même compte y rentre sans code.
    const mine = g.mine === true
    const open = g.access === undefined || g.access === 'public'
    if (!open && g.access !== 'code' && !(g.access === 'private' && mine)) return null
    const code = open && typeof g.code === 'string' && CODE_RE.test(g.code) ? g.code : ''
    if (open && !code) return null
    const id = typeof g.id === 'string' && ID_RE.test(g.id) ? g.id : code
    if (!id) return null
    const max = int(g.max, 1, 8)
    const count = int(g.count, 0, 8)
    if (max === null || count === null) return null
    const host = open ? str(g.host, 24) : ''
    const game = gameOf(g.game)
    // Nom du groupe (§44) : donné par l'hôte ou tiré par le relais ; un relais d'avant n'en a pas, d'où « Groupe de … ».
    const name = str(g.name, 24) || (host ? cap(WORDS.group) + ' de ' + host : cap(WORDS.group) + ' ' + (code || 'sans nom'))
    return {
      id, mine, code, name, host, count, max, game, playing: g.playing === true, paused: g.paused === true,
      watch: g.watch === true,
      step: Object.prototype.hasOwnProperty.call(STEP_LABELS, g.step) ? g.step : null,
    }
  }

  // Un jeu de la liste : { slug, title }, titre venu du catalogue côté serveur (A.md n° 144) ; un slug seul se garde.
  function gameOf(value) {
    if (typeof value === 'string') return SLUG_RE.test(value) ? { slug: value, title: '' } : null
    if (!value || typeof value !== 'object') return null
    const slug = SLUG_RE.test(value.slug) ? value.slug : ''
    const title = str(value.title, 48)
    return slug || title ? { slug, title } : null
  }

  // Ce qui se voit d'un groupe : la carte n'est refaite que si l'un de ces éléments change.
  const shapeOf = (list) => JSON.stringify(list.map((g) => [g.id, g.mine, g.name, g.host,
    g.count, g.max, g.game && g.game.title, g.playing, g.paused, g.watch, g.step, Boolean(g.gone)]))

  // Recherche par nom, sans tenir compte des accents ni de la casse (« fée » trouve « Fée Minuit »).
  const fold = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

  /* ---------- Dessins d'une ligne ---------- */

  const art = (key) => (tax && typeof tax.optionSrc === 'function' ? tax.optionSrc(key) : '')
  const icon = (key, cls) => el('img', { class: cls || 'opt-ico', src: art(key), alt: '', width: '28', height: '28' })

  // Étape du groupe en un picto : choix du jeu, partie, pause, ou avant-partie (accueil, mode, terrain, règles…).
  function stepKey(g) {
    if (g.paused) return 'groupe.etape.pause'
    if (g.playing || g.step === 'manche') return 'groupe.etape.partie'
    if (g.step === 'groupe' || !g.step) return 'groupe.etape.choix'
    return 'groupe.etape.salon'
  }
  function stateLine(g) {
    if (g.paused) return 'En pause'
    if (g.playing) return 'Partie en cours'
    return g.step ? STEP_LABELS[g.step] : STEP_LABELS.groupe
  }

  // Places : une silhouette par place, en pointillé si elle est libre ; le compte en mots à côté.
  const SVG_NS = 'http://www.w3.org/2000/svg'
  function seat(taken) {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 22 26')
    svg.setAttribute('aria-hidden', 'true')
    for (const [tag, attrs] of [['circle', { cx: 11, cy: 7, r: 5 }], ['path', { d: 'M2 25c0-7 4-11 9-11s9 4 9 11z' }]]) {
      const shape = document.createElementNS(SVG_NS, tag)
      for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v)
      shape.setAttribute('fill', taken ? 'currentColor' : 'none')
      shape.setAttribute('stroke', 'currentColor')
      shape.setAttribute('stroke-width', '2')
      if (!taken) shape.setAttribute('stroke-dasharray', '3 2')
      svg.append(shape)
    }
    return el('li', { class: taken ? 'seat--taken' : 'seat--free' }, [svg])
  }
  function seatsLine(g) {
    const seats = []
    for (let i = 0; i < g.max; i++) seats.push(seat(i < g.count))
    return el('div', { class: 'seats-line' }, [
      el('ul', { class: 'seats', 'aria-hidden': 'true' }, seats),
      el('span', { text: g.count + ' / ' + g.max + (g.max > 1 ? ' places' : ' place') }),
    ])
  }

  /* ---------- Une ligne par groupe, façon liste de serveurs (2.13.2, vague 2 point 6) ---------- */

  // Ce qui se passe dans le groupe, en une ligne : partie (avec le jeu), pause, choix du jeu, avant-partie.
  function nowLine(g) {
    if (g.gone) return 'Fermé'
    if (g.paused) return 'En pause'
    if (g.playing) return g.game && g.game.title ? 'En jeu : ' + g.game.title : 'Partie en cours'
    if (g.step && g.step !== 'groupe' && g.game && g.game.title) return g.game.title + ' · ' + STEP_LABELS[g.step]
    return stateLine(g)
  }

  function groupRow(g) {
    // NOTE 2026-12-25 (D-414, PROTOCOL §92) : complet, on y regarde en attendant sa place, comme par le QR code ; le bouton
    //   grisé « Complet » privait la liste de cette file.
    const full = !g.mine && g.count >= g.max
    // 2.14.0 (D-408) : une partie en cours ne ferme jamais la porte ; openJoin dit qu'on jouera à la suivante.
    const join = el('button', { type: 'button', class: 'btn btn--primary btn--sm', 'data-join': g.id, disabled: Boolean(g.gone) }, [
      icon(full ? 'groupe.complet' : 'groupe.rejoindre'),
      document.createTextNode(full ? 'Attendre une place' : 'Rejoindre'),
    ])
    join.addEventListener('click', () => openJoin(g))
    // NOTE 2026-12 (2.13.2, VAGUE-2 §30) : `gone` vaut 0 pour une ligne vivante, et el() posait alors disabled="0" :
    //   « Regarder » restait grisé sur toute la page, même pour un groupe public. Un booléen, comme pour « Rejoindre ».
    const watch = g.watch ? el('button', { type: 'button', class: 'btn btn--sm', 'data-watch': g.id, disabled: Boolean(g.gone) }, [
      icon('groupe.regarder'), document.createTextNode('Regarder'),
    ]) : null
    if (watch) watch.addEventListener('click', () => watchGroup(g))
    return el('li', { class: 'srv-row' + (g.gone ? ' srv-row--gone' : ''), 'data-group': g.id }, [
      el('div', { class: 'srv-row__line' }, [
        el('div', { class: 'srv-row__id' }, [
          el('h3', { class: 'srv-row__name', text: g.name }),
          g.mine || g.host ? el('p', { class: 'srv-row__sub' }, [
            g.mine ? el('strong', { text: 'Ton ' + WORDS.group }) : null,
            g.host ? el('span', { style: 'display:inline-flex;align-items:center;gap:4px' }, [icon('groupe.hote'), document.createTextNode(g.host)]) : null,
          ]) : null,
        ]),
        seatsLine(g),
        el('p', { class: 'srv-row__state' }, [icon(g.gone ? 'groupe.vide' : stepKey(g), ''), document.createTextNode(nowLine(g))]),
        el('div', { class: 'srv-row__acts' }, [join, watch]),
      ]),
    ])
  }

  /* ---------- Liste : chaque ligne garde sa place, un groupe parti reste 10 s « Fermé » ---------- */

  const GONE_MS = 10 * 1000
  const known = new Map()   // id → ligne lue (avec `gone`, l'heure où elle a quitté la liste)
  let total = 0
  let shape = ''

  // Une nouvelle ligne s'ajoute à la fin, une ligne connue garde sa place : la liste ne saute pas sous le doigt toutes
  // les 10 s (conception-serveurs-critique.md §3.2). L'ordre d'arrivée du serveur (place libre d'abord) vaut au départ.
  function merge(list) {
    const now = Date.now()
    const seen = new Set()
    for (const g of list) { seen.add(g.id); known.set(g.id, Object.assign(g, { gone: 0 })) }
    for (const [id, g] of known) {
      if (seen.has(id)) continue
      if (!g.gone) g.gone = now
      else if (now - g.gone >= GONE_MS) known.delete(id)
    }
  }

  function shown() {
    const q = fold(($('groupes-search') || {}).value)
    // Les siens en tête (tri stable : les autres gardent leur place).
    return [...known.values()].filter((g) => !q || fold(g.name).includes(q)).sort((a, b) => Number(b.mine) - Number(a.mine))
  }

  function render() {
    const box = $('groupes-list')
    box.setAttribute('aria-busy', 'false')
    const list = shown()
    const more = $('groupes-more')
    const others = Math.max(0, total - [...known.values()].filter((g) => !g.gone).length)
    if (more) {
      more.textContent = others ? 'et ' + others + ' autre' + (others > 1 ? 's ' + WORDS.groups + ' ouverts' : ' ' + WORDS.group + ' ouvert') + ', que la liste ne montre pas' : ''
      more.classList.toggle('hidden', !others)
    }
    const next = shapeOf(list) + '|' + (known.size ? 1 : 0) + '|' + fold(($('groupes-search') || {}).value)
    if (next === shape) return
    shape = next
    const act = document.activeElement
    const had = act && act.closest ? act.closest('[data-group]') : null
    const hadId = had ? had.getAttribute('data-group') : ''
    const hadKind = act && act.hasAttribute && act.hasAttribute('data-watch') ? 'data-watch' : 'data-join'
    if (!list.length) {
      const none = !known.size ? 'Aucun ' + WORDS.group + ' ouvert. Crée le tien !'
        : 'Aucun ' + WORDS.group + ' ne porte ce nom.'
      box.replaceChildren(el('li', { class: 'srv-empty' }, [icon('groupe.vide', 'opt-art'), el('p', { class: 'muted', style: 'margin:0', text: none })]))
      return
    }
    box.replaceChildren(...list.map(groupRow))
    // Le bouton qui avait le focus le garde quand sa ligne est refaite.
    const again = hadId && [...box.querySelectorAll('[' + hadKind + ']')].find((b) => b.getAttribute(hadKind) === hadId)
    if (again && !again.disabled) again.focus()
  }

  /* ---------- Lecture toutes les 10 s, onglet visible ---------- */

  let timer = 0
  let busy = false
  let fetchedAt = 0
  let codeOpened = false

  function failText(err) {
    const status = err && Number(err.status)
    const code = err && err.data && typeof err.data.error === 'string' ? err.data.error : ''
    // Route absente : serveur d'avant la 2.13 (§40.10) ; la page le dit au lieu d'une liste vide trompeuse.
    // NOTE 2026-12-22 (chasse ch-site-relais D6) : le champ du code est replié SOUS la liste depuis la 2.13.2 : « ci-dessus »
    //   DEPRECATED 2026-12 ; la page l'ouvre elle-même, une seule fois : la lecture revient toutes les 10 s, et un panneau
    //   que le visiteur a refermé ne se rouvre pas sous ses doigts.
    if (status === 404) {
      if (!codeOpened && $('code-box')) { $('code-box').open = true; codeOpened = true }
      return 'La liste des ' + WORDS.groups + ' n’est pas encore disponible. Ouvre « J’ai un code » ci-dessous.'
    }
    if (status === 429) return 'Trop de demandes à la fois : nouvel essai dans un instant.'
    if (code === 'RELAY_DOWN' || status === 503) return 'Le serveur des parties ne répond pas pour le moment. Nouvel essai dans quelques secondes.'
    if (!status) return 'Serveur injoignable. Vérifie ta connexion : nouvel essai dans quelques secondes.'
    return 'La liste des ' + WORDS.groups + ' n’a pas pu se charger. Nouvel essai dans quelques secondes.'
  }

  async function lookOnce() {
    if (!api || typeof api.get !== 'function') return say('La liste des ' + WORDS.groups + ' n’est pas disponible sur cette page.')
    busy = true
    try {
      const data = await (My ? My.read() : api.get('/groups'))
      // Coupe du relais à 100 lignes (GROUPS_LIST_MAX, §44) ; `total` compte aussi les autres (« et N autres »).
      const list = (data && Array.isArray(data.groups) ? data.groups : []).map(cleanGroup).filter(Boolean).slice(0, 100)
      total = data && Number.isInteger(data.total) && data.total >= list.length ? data.total : list.length
      say('')
      merge(list)
      render()
      // Le ruban « Ton groupe est ouvert » (groupe-ruban.js) se fie à cette lecture : pas de requête de plus.
      tellRibbon(true, data && Array.isArray(data.groups) ? data.groups : [])
    } catch (err) {
      tellRibbon(false, null)
      say(failText(err))
      if (!shape) $('groupes-list').setAttribute('aria-busy', 'false')
    } finally {
      busy = false
      fetchedAt = Date.now()
    }
  }

  function tellRibbon(ok, rows) {
    try { window.dispatchEvent(new CustomEvent('arcadian:groups', { detail: { ok, rows } })) } catch { /* ruban absent */ }
  }

  // « Actualiser » : une lecture toutes les 5 s au plus (30 lectures par minute et par adresse, pour tout le foyer :
  //   manettes et autres onglets comptent aussi, PROTOCOL §40.6) ; le bouton se grise le temps qu'il faut.
  const MANUAL_MS = 5 * 1000
  let manualTimer = 0
  function refreshButton() {
    const btn = $('groupes-refresh')
    if (!btn) return
    const wait = MANUAL_MS - (Date.now() - fetchedAt)
    btn.disabled = busy || wait > 0
    clearTimeout(manualTimer)
    if (wait > 0) manualTimer = setTimeout(refreshButton, wait)
  }

  async function tick() {
    clearTimeout(timer)
    timer = 0
    if (document.visibilityState !== 'hidden' && !busy) await lookOnce()
    refreshButton()
    clearTimeout(timer)
    timer = setTimeout(tick, EVERY_MS)
  }

  /* ---------- Rejoindre, regarder ---------- */

  const siteUrl = () => String(conf.SITE_URL || window.location.origin).replace(/\/+$/, '')
  const joinPath = (code) => '/c.html?r=' + code
  // Groupe à code (§44) : la manette y entre si son compte y a déjà tenu une place (§95), sinon elle ouvre la fenêtre du
  // code de cette carte ; l'adresse ne porte que l'identifiant public.
  const cardPath = (id) => '/c.html?groupe=' + encodeURIComponent(id)
  // Visionneur libre (§40.5, point 3) : la vue regard de l'écran entre par le code, sans place ni clavier ; `via` dit de
  // quelle carte de la liste on vient (§44, un code faux y vaut BAD_CODE).
  const watchUrl = (code, id) => '/play.html?regard=1&voir=' + code + (id && id !== code ? '&via=' + encodeURIComponent(id) : '')

  // On rejoint un groupe avec son téléphone, qui devient la manette : sur un téléphone, on y va tout droit ; sur un
  // ordinateur, la page montre le QR à scanner (contrat S7 §1.1). Un ordinateur n'est jamais membre.
  function onPhone() {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
    // Le petit côté : tenu couché, un téléphone dépasse 820 px de large et passait pour un ordinateur.
    return coarse && Math.min(window.innerWidth, window.innerHeight) <= 820
  }

  // Le QR vient du générateur du SDK (/sdk/host/qr.js), celui de l'écran du groupe ; s'il manque, le lien suffit.
  function qrCanvas(url) {
    const gen = window.ArcadianQR
    if (!gen || typeof gen.matrix !== 'function') return null
    let rows
    try { rows = gen.matrix(url) } catch { return null }
    const margin = 4
    const size = rows.length + margin * 2
    const canvas = el('canvas', { width: size, height: size, role: 'img', 'aria-label': 'QR code pour rejoindre le ' + WORDS.group,
      style: 'width:220px;height:220px;image-rendering:pixelated;border-radius:8px' })
    const c = canvas.getContext && canvas.getContext('2d')
    if (!c) return null
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, size, size)
    c.fillStyle = '#000000'
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) c.fillRect(x + margin, y + margin, 1, 1) })
    return canvas
  }

  // `g` : une ligne de la liste, ou { code } pour un code tapé. Un groupe à code ne montre jamais de code ici : le QR
  // ouvre sur le téléphone la fenêtre où l'on tape celui que donne l'hôte.
  function openJoin(g) {
    const withCodeShown = Boolean(g.code)
    const path = withCodeShown ? joinPath(g.code) : cardPath(g.id)
    // Son groupe se rouvre d'un toucher, public compris : l'adresse à code s'arrêtait sur « Jouer » (contrat §6).
    if (onPhone()) return window.location.assign(g.mine ? cardPath(g.id) : path)
    const url = siteUrl() + path
    $('join-code').textContent = withCodeShown ? g.code : ''
    $('join-code').classList.toggle('hidden', !withCodeShown)
    // NOTE 2026-12 (2.13.2, demande du 2026-12-21, VAGUE-2 §30) : un groupe public ne demande jamais de code ; le QR et
    //   le lien le portent déjà (c.html?r=CODE), et le code montré ici n'est qu'un repère pour reconnaître le groupe.
    //   « Ou ouvre l'adresse ci-dessous et tape le code » DEPRECATED 2026-12.
    $('join-code').setAttribute('aria-label', 'Code du ' + WORDS.group + ', pour le reconnaître sur son écran')
    $('join-help').textContent = (g.playing ? 'Partie en cours : tu joueras à la prochaine. ' : '') + (withCodeShown
      ? 'Tu entres sans code à taper.'
      : g.mine ? 'Connecté au même compte, ton téléphone entre sans code. Un ami devra le taper.'
      : 'Ton téléphone te demandera le code : l’hôte l’a sous son QR code.')
    const qr = qrCanvas(url)
    $('join-qr').replaceChildren(...(qr ? [qr] : []))
    showJoinLink(url, path)
    const watch = $('join-watch')
    // NOTE 2026-12-22 (chasse ch-site-relais D3) : depuis §30 un groupe public porte son code dans sa ligne ; « Regarder »
    //   suit donc le seul `g.watch` (le relais refuse WATCH_OFF), et un code tapé passe `watch: true` (le relais tranche).
    watch.classList.toggle('hidden', !g.watch)
    watch.onclick = (event) => { event.preventDefault(); watchGroup(g) }
    $('groupes-join').classList.remove('hidden')
    $('join-title').focus()
  }

  // NOTE 2026-12 (2.13.2, vague 2 point 8, PROTOCOL §58) : sous le QR, l'adresse exacte qu'il encode et « Copier le
  // lien » (composant du SDK), pour l'envoyer par message ; qui l'ouvre arrive comme s'il avait scanné. Le clic sur
  // l'adresse garde le chemin relatif d'avant (path), qui reste sur ce site même quand SITE_URL vise la production.
  // Sans le composant (script absent), l'adresse reste un lien lisible.
  function showJoinLink(url, path) {
    const box = $('join-share')
    const link = window.ArcadianJoinLink
    if (link && typeof link.mount === 'function') {
      link.mount(box, url, { label: 'Lien pour rejoindre le ' + WORDS.group, title: 'Arcadian', href: path, buttonClass: 'btn' })
      return
    }
    box.replaceChildren(el('a', { href: path, rel: 'nofollow', text: url }))
  }

  function closeJoin() {
    $('groupes-join').classList.add('hidden')
    $('join-qr').replaceChildren()
    $('join-share').replaceChildren()
  }

  // Regarder : un groupe public (ou un code tapé) s'ouvre tout de suite ; un groupe à code demande d'abord son code.
  function watchGroup(g) {
    if (g.code) return window.location.assign(watchUrl(g.code, g.id))
    // NOTE 2026-12-25 (§95) : le sien s'ouvre comme au téléphone, le compte faisant la preuve ; un groupe privé ne montre
    //   d'ailleurs son code nulle part ici.
    if (g.mine) return window.location.assign('/play.html?regard=1&via=' + encodeURIComponent(g.id))
    askCode(g)
  }

  /* ---------- Fenêtre du code (groupe à code : regarder ici) ---------- */

  let asking = null
  function askCode(g) {
    asking = g
    const box = $('groupes-ask')
    $('ask-name').textContent = g.name
    $('ask-input').value = ''
    $('ask-error').classList.add('hidden')
    box.classList.remove('hidden')
    $('ask-input').focus()
  }
  function closeAsk() {
    asking = null
    $('groupes-ask').classList.add('hidden')
  }

  /* ---------- Code tapé ---------- */

  // Quatre lettres de l'alphabet du relais, I et O refusés pendant la frappe, collage admis.
  function cleanCode(input) {
    let out = ''
    for (const ch of input.value.toUpperCase()) if (CODE_ALPHABET.includes(ch) && out.length < 4) out += ch
    if (input.value !== out) input.value = out
    return out
  }

  function withCode(act) {
    const code = cleanCode($('code-input'))
    const error = $('code-error')
    if (!CODE_RE.test(code)) {
      error.textContent = 'Quatre lettres, sous le QR code de l’hôte.'
      error.classList.remove('hidden')
      $('code-input').focus()
      return
    }
    error.classList.add('hidden')
    act(code)
  }

  /* ---------- S'entraîner seul ---------- */

  // Jeux officiels de l'index statique (aucune attente du serveur), sans les jeux foule, qui se jouent en équipes de
  // salle et n'ont pas de sens seul (§12.1). Chaque carte mène à l'entraînement (§40.8), jamais à une salle ouverte à tous.
  async function practiceList() {
    const box = $('seul-list')
    if (!box || !cards || typeof cards.officialCards !== 'function') return
    const all = await cards.officialCards()
    const games = (typeof cards.newFirst === 'function' ? cards.newFirst(all) : all)
      .filter((game) => game && SLUG_RE.test(game.slug) && !(game.players && game.players.teams))
    box.setAttribute('aria-busy', 'false')
    if (!games.length) {
      box.replaceChildren(el('p', { class: 'muted', style: 'grid-column:1/-1' }, [
        document.createTextNode('La liste des jeux ne s’est pas chargée. '),
        el('a', { href: '/games.html', text: 'Voir le catalogue' }),
        document.createTextNode(' et lance l’entraînement depuis la fiche d’un jeu.'),
      ]))
      return
    }
    box.replaceChildren(...games.map((game, index) => {
      const node = cards.card(game, { index, heading: 'h3' })
      node.setAttribute('href', '/play.html?seul=' + encodeURIComponent(game.slug))
      // Au clic : le compte a pu s'ouvrir dans un autre onglet depuis l'affichage de la liste.
      node.addEventListener('click', () => node.setAttribute('href', withAccount('/play.html?seul=' + encodeURIComponent(game.slug))))
      node.setAttribute('rel', 'nofollow')
      node.setAttribute('aria-label', 'S’entraîner seul à ' + game.title)
      return node
    }))
  }

  /* ---------- Créer un groupe : toujours un groupe neuf (2.13.2, vague 2 point 5) ---------- */

  // NOTE 2026-12 (2.13.2, demande du propriétaire du 2026-12-21) : « Créer un groupe » menait à /play.html, qui reprend
  //   le groupe gardé par cet ordinateur (startGroup de sdk/host/shell.js), même quitté ou brûlé entre-temps. Le lien
  //   porte désormais ?nouvelle= avec le ticket du bandeau (sessionStorage « arcadian.fin », même règle que chrome.js) :
  //   l'écran ouvre aussitôt un groupe neuf, puis ferme l'ancien (openRelay, afterEnd). Sans
  //   sessionStorage, ?nouvelle=1 seul : l'écran pose d'abord sa question sur l'ancien.
  const TICKET_KEY = 'arcadian.fin'

  // NOTE 2026-12-23 (2.13.3, E46, PROTOCOL §84) : un groupe et l'entraînement demandent un ordinateur et un compte
  //   (2.14.0, D-401, PROTOCOL §88 : Google, ou un nom de compte et un mot de passe, au choix sur la page de connexion).
  //   La page le dit avant le clic, et mène droit à la connexion, qui revient à l'écran demandé. L'écran pose la même
  //   question de son côté : sans ce script, rien n'est ouvert à tort.
  const hostAccount = () => {
    const ha = window.ArcadianHostAccount
    return ha && ha.on() ? ha : null
  }
  const withAccount = (path) => {
    const ha = hostAccount()
    return !ha || !ha.computer() || ha.current() ? path : '/login.html?google=1&next=' + encodeURIComponent(path)
  }
  function createTicket() {
    try {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16))
      const t = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      window.sessionStorage.setItem(TICKET_KEY, t)
      return t
    } catch { return '' }
  }
  function wireCreate() {
    const link = $('create-link')
    if (!link) return
    link.addEventListener('click', () => {
      const t = createTicket()
      link.setAttribute('href', withAccount('/play.html?nouvelle=' + (t || '1')))
    })
    const ha = hostAccount()
    if (ha && !ha.computer()) {
      link.textContent = 'Sur un ordinateur'
      link.removeAttribute('href')
      link.setAttribute('aria-disabled', 'true')
      link.style.opacity = '0.6'
    }
    // Un groupe encore ouvert sur cet ordinateur (ruban du haut) : le créer en ferme un, on le dit avant le clic.
    const note = $('create-note')
    const tell = (d) => {
      if (!note) return
      const on = Boolean(d && d.open)
      note.textContent = on ? 'Créer fermera ' + (d.name ? '« ' + d.name + ' »' : 'ton ' + WORDS.group + ' ouvert') + ' pour tous.' : ''
      note.classList.toggle('hidden', !on)
    }
    window.addEventListener('arcadian:ribbon', (e) => tell(e.detail))
    const rib = window.ArcadianGroupRibbon
    if (rib && typeof rib.state === 'function') tell(rib.state())
  }

  /* ---------- Deux vues : les cartes, ou la liste seule ---------- */

  // NOTE 2026-12 (2.13.2, vague 2 point 6, demande du propriétaire du 2026-12-21) : « Rejoindre un groupe » est une vue
  //   à part, plus une section plus bas. L'adresse #rejoindre la tient (lien de la carte, liens de l'accueil), si bien que
  //   le Retour du navigateur ramène aux cartes par « hashchange » ; le bouton « Retour » recule dans l'historique quand
  //   on est venu des cartes, sinon il y pose les cartes (lien direct, ?code=).
  const JOIN_HASH = '#rejoindre'
  let cameFromCards = false
  function setView(view, focus) {
    const main = $('groupes-main')
    if (!main || main.getAttribute('data-vue') === view) return
    const was = main.getAttribute('data-vue')
    main.setAttribute('data-vue', view)
    if (!focus) return
    if (view === 'rejoindre') {
      cameFromCards = was === 'cartes'
      window.scrollTo(0, 0)
      $('rejoindre-title').focus({ preventScroll: true })
    } else {
      closeJoin()
      closeAsk()
      if (window.location.hash !== '#seul') window.scrollTo(0, 0)
      const link = $('rejoindre-link')
      if (link && window.location.hash !== '#seul') link.focus({ preventScroll: true })
    }
  }
  const viewOfHash = () => (window.location.hash === JOIN_HASH ? 'rejoindre' : 'cartes')
  function leaveJoin() {
    if (cameFromCards && window.history.length > 1) return window.history.back()
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setView('cartes', true)
  }
  function wireViews() {
    const back = $('rejoindre-back')
    if (back) { back.hidden = false; back.addEventListener('click', leaveJoin) }
    window.addEventListener('hashchange', () => setView(viewOfHash(), true))
    // Un code reçu (?code=) ouvre sa fenêtre, qui vit dans la liste : on y va d'office.
    const view = viewOfHash()
    setView(view, view === 'rejoindre')
  }
  function showJoin() {
    if (viewOfHash() !== 'rejoindre') window.history.replaceState(null, '', window.location.pathname + window.location.search + JOIN_HASH)
    setView('rejoindre', true)
  }

  /* ---------- Départ ---------- */

  function start() {
    $('code-form').addEventListener('submit', (event) => {
      event.preventDefault()
      withCode((code) => openJoin({ code, id: code, watch: true }))
    })
    $('code-watch').addEventListener('click', () => withCode((code) => window.location.assign(watchUrl(code))))
    $('code-input').addEventListener('input', () => cleanCode($('code-input')))
    $('join-close').addEventListener('click', closeJoin)
    $('ask-input').addEventListener('input', () => cleanCode($('ask-input')))
    $('ask-form').addEventListener('submit', (event) => {
      event.preventDefault()
      const code = cleanCode($('ask-input'))
      if (!CODE_RE.test(code) || !asking) {
        $('ask-error').textContent = 'Le code a quatre lettres. Demande-le à l’hôte du ' + WORDS.group + ' : il est sous le QR de son écran.'
        $('ask-error').classList.remove('hidden')
        $('ask-input').focus()
        return
      }
      window.location.assign(watchUrl(code, asking.id))
    })
    $('ask-close').addEventListener('click', closeAsk)
    const search = $('groupes-search')
    if (search) search.addEventListener('input', render)
    const refresh = $('groupes-refresh')
    if (refresh) refresh.addEventListener('click', () => { if (!busy && Date.now() - fetchedAt >= MANUAL_MS) tick() })
    wireCreate()
    // Échap ferme la fenêtre ouverte, d'abord celle du code (KEYBOARD.MENU du noyau : Échap revient).
    // Sans fenêtre ouverte, Échap quitte la liste comme « Retour », sauf dans un champ (Échap y efface la saisie).
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return
      if (!$('groupes-ask').classList.contains('hidden')) closeAsk()
      else if (!$('groupes-join').classList.contains('hidden')) closeJoin()
      else if (viewOfHash() === 'rejoindre' && !event.defaultPrevented) {
        const t = event.target
        if (!(t && t.closest && t.closest('input, textarea, select, #groupe-ruban'))) leaveJoin()
      }
    })
    // Onglet revenu au premier plan : la liste est relue tout de suite si la dernière lecture date.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !busy && Date.now() - fetchedAt >= EVERY_MS) tick()
    })
    // Lien direct vers un code (« /groupes.html?code=KPRT », envoyé par un ami) : le panneau s'ouvre tout seul.
    const asked = new URLSearchParams(window.location.search).get('code')
    wireViews()
    if (asked && CODE_RE.test(asked.toUpperCase())) {
      showJoin()
      if ($('code-box')) $('code-box').open = true
      $('code-input').value = asked.toUpperCase()
      openJoin({ code: asked.toUpperCase(), id: asked.toUpperCase(), watch: true })
    }
    tick()
    practiceList().catch(() => null)
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
