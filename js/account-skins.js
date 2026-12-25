/*
   Rôle : « Mes Skins » sur la page du compte (2.14.0, contrat des Skins §8) : le Skin du joueur, repris dans tous les jeux,
     et la vitrine des 24, du plus mignon au plus féroce, chacun dans sa couleur, à débloquer avec l'or gagné.
   Contrat : liste, prix et couleurs viennent d'ArcadianSkins (sdk/kernel/skins.js) seul ; GET /players/me/skins rend
     { gold, owned, skin, color, colors } ; POST /players/me/skins/:id { price } achète et équipe ; PUT /players/me/skin
     { skin, color?, colors? } équipe, avec une couleur la garde pour ce Skin, et colors règle d'autres Skins sans les
     porter. Les appels et le jeton viennent d'account-progress.js, qui appelle start() et hide().
     Expose window.ArcadianMySkins ; émet et écoute `arcadian:gold` (detail { gold, from }) comme la boutique.
   Invariants : jamais d'achat en un seul geste, double-clic compris ; toucher un Skin possédé l'équipe, toucher un Skin
     verrouillé le montre seulement ; une couleur ne vaut que pour le Skin regardé (NOTE 2026-12-25, D-463 : « celle choisie
     doit uniquement changer le Skin sélectionné ») ; sur un verrouillé, elle s'essaie en grand et ne se garde pas ; un enregistrement refusé se dit et la page revient à ce que le serveur a gardé ;
     équiper un Skin n'envoie sa couleur que si elle vient d'être touchée ici ; la page se relit quand on y revient ;
     serveur d'avant (404) ou bibliothèque absente : le bloc reste caché.
   Testé par : scripts/test-skins-compte.js ; à l'écran, recette Claude in Chrome (places, débordements, mouvement).
*/
(() => {
  // Les couleurs se touchent en rafale : seul le choix où le joueur s'arrête part (débit borné du serveur).
  const SAVE_MS = 400
  const GAP_MS = 1600
  // Un double-clic enchaîne en moins de temps : le second appui n'est pas une confirmation.
  const CONFIRM_MS = 450
  // Une confirmation oubliée ne reste pas armée sous le doigt.
  const DISARM_MS = 8000
  const PARTY_MS = 1800
  // Relecture au retour sur la page : pas à chaque aller-retour entre deux onglets.
  const REREAD_MS = 2000
  const TILE_PX = 200
  // L'espace fine d'Intl disparaît presque dans Plus Jakarta Sans (même remède qu'account-progress.js).
  const frNumber = new Intl.NumberFormat('fr-FR')
  const num = (n) => frNumber.format(n).replace(/\u202f/g, '\u00a0')
  const $ = (id) => document.getElementById(id)
  const lib = () => window.ArcadianSkins
  const paintKit = () => window.ArcadianSkinCanvas

  let call = null
  let gold = 0
  let owned = new Set()
  // Ce que le serveur a gardé et ce que le joueur a choisi à l'écran : le Skin porté, et la couleur de chaque Skin réglé.
  let saved = { skin: '', colors: {} }
  let mine = { skin: '', colors: {} }
  let viewed = ''
  // Couleur essayée sur le Skin verrouillé qu'il regarde ; null : la sienne.
  let trial = null
  // Prix rendu par le serveur quand la page en portait un ancien (409 PRICE_CHANGED).
  const prices = new Map()
  let armedAt = 0
  let armTimer = 0
  let buying = false
  let party = 0
  let saveTimer = 0
  let saving = false
  let sentAt = -Infinity
  let readAt = -Infinity
  // Compte les écritures finies : une lecture partie avant l'une d'elles raconte le compte d'avant.
  let writes = 0
  let hover = null
  let stage = null
  let hero = null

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

  const find = (id) => lib().LIST.find((s) => s.id === id)
  const priceOf = (s) => (prices.has(s.id) ? prices.get(s.id) : s.price)
  const has = (id) => owned.has(id)
  const colorOf = (id) => mine.colors[id] ?? find(id).ref
  const shownColor = () => trial ?? colorOf(viewed)
  const inkOf = (c) => (c.b ? 'linear-gradient(' + c.a + ', ' + c.b + ')' : c.a)

  // Cadenas dessiné : le verrou se voit avant le prix.
  const LOCK = '<svg viewBox="0 0 20 20" focusable="false" aria-hidden="true"><path d="M6 9V6.5a4 4 0 0 1 8 0V9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="3.5" y="8.5" width="13" height="9" rx="2.6" fill="currentColor"/></svg>'
  const TICK = '<svg viewBox="0 0 20 20" focusable="false" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  function icon(svg, name) {
    const span = el('span', { class: name, 'aria-hidden': 'true' })
    span.innerHTML = svg
    return span
  }
  const coin = () => icon(window.ArcadianProgress && window.ArcadianProgress.coinSvg ? window.ArcadianProgress.coinSvg() : '', 'ar-coin')

  /* ---------- Grille : 24 tuiles, une rangée de six par étage ---------- */
  const tiles = new Map()

  function buildGrid() {
    if (tiles.size) return
    const rows = lib().TIERS.map((name, n) => {
      const list = el('ul', { class: 'skins__tiles' })
      return { list, node: el('section', { class: 'skins__row', 'data-tier': String(n + 1), 'aria-label': name }, [
        el('h3', { class: 'skins__row-title', text: name }), list]) }
    })
    for (const s of lib().LIST) {
      const canvas = el('canvas', { class: 'skin-tile__pic', width: TILE_PX, height: TILE_PX, 'aria-hidden': 'true' })
      const state = el('span', { class: 'skin-tile__state' })
      const button = el('button', { class: 'skin-tile', type: 'button', 'data-skin': s.id }, [
        canvas, icon(LOCK, 'skin-tile__lock'), el('span', { class: 'skin-tile__name', text: s.label }), state])
      button.addEventListener('click', () => look(s.id))
      // Le Skin visé s'anime : une vitrine immobile ne montre ni la flamme ni la cape.
      const enter = () => { leave(); hover = paintKit().live(canvas, () => ({ skin: s.id, color: colorOf(s.id) })) }
      button.addEventListener('pointerenter', enter)
      button.addEventListener('focus', enter)
      button.addEventListener('pointerleave', leave)
      button.addEventListener('blur', leave)
      tiles.set(s.id, { button, canvas, state })
      rows[s.tier].list.append(el('li', {}, [button]))
    }
    $('skins-grid').replaceChildren(...rows.filter((r) => r.list.children.length).map((r) => r.node))
  }
  function leave() {
    if (!hover) return
    hover.stop()
    hover = null
  }

  function buildColors() {
    const box = $('skins-colors')
    if (box.children.length) return
    box.append(...lib().COLORS.map((c, i) => {
      const button = el('button', { class: 'skin-ink', type: 'button', 'data-color': String(i), 'aria-label': c.label, title: c.label })
      button.style.background = inkOf(c)
      button.addEventListener('click', () => paintWith(i))
      return button
    }))
  }

  function drawTiles() {
    const color = shownColor()
    for (const [id, tile] of tiles) {
      const s = find(id)
      const on = id === mine.skin
      const own = has(id)
      const price = priceOf(s)
      const { button, state } = tile
      button.classList.toggle('is-locked', !own)
      button.classList.toggle('is-worn', on)
      button.classList.toggle('is-near', !own && gold >= price)
      if (id === viewed) button.setAttribute('aria-current', 'true')
      else button.removeAttribute('aria-current')
      state.replaceChildren(...(own ? (on ? [icon(TICK, 'skin-tile__tick'), 'Équipé'] : ['À toi']) : [coin(), num(price)]))
      button.setAttribute('aria-label', s.label + ', ' + (own ? (on ? 'équipé' : 'à toi') : 'verrouillé, ' + num(price) + ' or'))
    }
    for (const b of $('skins-colors').children) b.setAttribute('aria-pressed', String(Number(b.dataset.color) === color))
    $('skins-color-name').textContent = lib().COLORS[color].label
    $('skins-count').textContent = owned.size + ' sur ' + lib().LIST.length
  }
  const paintTile = (id) => paintKit().paint(tiles.get(id).canvas, { skin: id, color: colorOf(id) })
  function paintTiles() {
    for (const id of tiles.keys()) paintTile(id)
  }

  /* ---------- Vitrine : le Skin regardé, en grand ---------- */
  function drawStage() {
    const s = find(viewed)
    const own = has(s.id)
    const price = priceOf(s)
    const missing = own ? 0 : Math.max(0, price - gold)
    const box = $('skins-stage')
    box.dataset.tier = String(s.tier + 1)
    box.classList.toggle('is-locked', !own)
    $('skins-tier').textContent = lib().TIERS[s.tier]
    $('skins-name').textContent = s.label
    $('skins-canvas').setAttribute('aria-label', s.label + ', ' + lib().COLORS[shownColor()].label)
    const buy = $('skins-buy')
    const armed = armedAt > 0
    buy.hidden = own
    buy.disabled = buying || missing > 0
    buy.classList.toggle('is-armed', armed)
    buy.replaceChildren(...(buying ? ['Un instant…'] : missing ? ['Il manque ' + num(missing) + ' or']
      : armed ? ['Confirmer : ' + num(price) + ' or'] : [coin(), 'Acheter ' + num(price)]))
    $('skins-cancel').hidden = !armed || buying
    $('skins-worn').hidden = !(own && s.id === mine.skin)
    const bar = $('skins-bar')
    bar.hidden = !missing
    bar.firstElementChild.style.width = Math.max(2, Math.floor((100 * gold) / Math.max(1, price))) + '%'
    // La boutique est fermée au compte du téléphone (PROTOCOL §61.7) : pas de lien vers rien.
    const shop = $('shop')
    $('skins-get-gold').hidden = !missing || !shop || shop.hidden || window.ArcadianProgress?.signIn?.() === 'compte' || shop.classList.contains('hidden')
  }

  function drawAll() {
    drawTiles()
    drawStage()
    if (stage) stage.redraw()
    if (hero) hero.redraw()
  }

  function note(text, bad) {
    const line = $('skins-note')
    line.textContent = text
    line.classList.toggle('is-bad', Boolean(bad))
  }

  const pose = () => (Date.now() < party ? { pose: 'joie' } : {})
  function openStage() {
    if (!stage) stage = paintKit().live($('skins-canvas'), () => Object.assign({ skin: viewed, color: shownColor() }, pose()))
    if (!hero) {
      const face = $('account-skin')
      if (face) hero = paintKit().live(face, () => ({ skin: mine.skin, color: colorOf(mine.skin) }))
    }
  }

  /* ---------- Gestes ---------- */
  function disarm() {
    window.clearTimeout(armTimer)
    armedAt = 0
  }

  function look(id) {
    if (buying) return
    disarm()
    viewed = id
    trial = null
    if (has(id) && mine.skin !== id) { mine.skin = id; later() }
    note('')
    drawAll()
  }

  function paintWith(color) {
    if (!has(viewed)) {
      trial = color
      note('Couleur à l’essai')
      return drawAll()
    }
    mine = { skin: viewed, colors: { ...mine.colors, [viewed]: color } }
    note('')
    drawAll()
    paintTile(viewed)
    later()
  }

  async function buyPressed() {
    const s = find(viewed)
    if (buying || has(s.id) || gold < priceOf(s)) return
    if (!armedAt) {
      armedAt = Date.now()
      armTimer = window.setTimeout(() => { disarm(); drawStage() }, DISARM_MS)
      note('')
      return drawStage()
    }
    if (Date.now() - armedAt < CONFIRM_MS) return
    disarm()
    buying = true
    drawStage()
    try {
      const data = await call('POST', '/players/me/skins/' + encodeURIComponent(s.id), { price: priceOf(s) })
      buying = false
      writes += 1
      take(data)
      trial = null
      mine.skin = s.id
      // L'achat équipe déjà ; un Skin acheté ailleurs entre-temps (`bought` faux) reste à équiper.
      if (data.skin === s.id) saved.skin = s.id
      if (!same()) later()
      celebrate()
      note(s.label + ' est à toi')
      tellGold()
      refreshSession()
    } catch (err) {
      buying = false
      refused(s, err)
    }
    drawAll()
  }

  function refused(s, err) {
    const data = err.data || {}
    if (Number.isInteger(data.price)) prices.set(s.id, data.price)
    if (Number.isInteger(data.gold)) gold = data.gold
    else if (err.status === 402 && Number.isInteger(data.missing)) gold = Math.max(0, priceOf(s) - data.missing)
    if (err.status === 409) note('Le prix a changé : ' + num(priceOf(s)) + ' or', true)
    // « Il manque… » est déjà sur le bouton.
    else note(err.status === 402 ? '' : err.message, true)
    if (err.status === 402) tellGold()
  }

  function celebrate() {
    party = Date.now() + PARTY_MS
    const box = $('skins-stage')
    box.classList.remove('is-party')
    // Relance l'effet si deux achats se suivent.
    void box.offsetWidth
    box.classList.add('is-party')
    window.setTimeout(() => { if (Date.now() >= party) { box.classList.remove('is-party'); if (stage) stage.redraw() } }, PARTY_MS + 50)
  }

  function tellGold() {
    document.dispatchEvent(new CustomEvent('arcadian:gold', { detail: { gold, from: 'skins' } }))
  }
  // L'en-tête du site montre le Skin gardé par la session (chrome.js) : relue, elle suit.
  function refreshSession() {
    const api = window.ArcadianAPI
    if (api && api.session && api.session()) api.me().catch(() => {})
    else window.dispatchEvent(new Event('arcadian:skin'))
  }

  /* ---------- Enregistrement du Skin porté et des couleurs ---------- */
  const dirty = () => Object.keys(mine.colors).filter((id) => mine.colors[id] !== saved.colors[id])
  const same = () => saved.skin === mine.skin && !dirty().length

  function later() {
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(save, Math.max(SAVE_MS, sentAt + GAP_MS - Date.now()))
  }

  // `last` : la page se ferme, ce qui reste part même si un envoi est en vol.
  async function save(last) {
    window.clearTimeout(saveTimer)
    saveTimer = 0
    if ((saving && last !== true) || same()) return
    saving = true
    sentAt = Date.now()
    // NOTE 2026-12-25 : la couleur d'un Skin non touché ici ne part pas : la page restée ouverte effaçait celle choisie en jeu.
    const skin = mine.skin
    const sent = Object.fromEntries(dirty().map((id) => [id, mine.colors[id]]))
    const { [skin]: color, ...colors } = sent
    let failed = false
    try {
      const kept = await call('PUT', '/players/me/skin', { skin, color, colors: Object.keys(colors).length ? colors : undefined })
      writes += 1
      const now = { ...saved.colors, ...sent }
      if (color === undefined && kept && lib().COLORS[kept.color]) {
        if (mine.colors[skin] === saved.colors[skin]) mine = { skin: mine.skin, colors: { ...mine.colors, [skin]: kept.color } }
        now[skin] = kept.color
      }
      saved = { skin, colors: now }
      drawAll()
      paintTile(skin)
      if (same()) { note('Enregistré'); refreshSession() }
    } catch (err) {
      failed = true
      window.clearTimeout(saveTimer)
      saveTimer = 0
      if (viewed === mine.skin) viewed = saved.skin
      mine = { ...saved }
      drawAll()
      paintTiles()
      note(err.message, true)
    } finally {
      saving = false
      // Choix changé pendant l'envoi : il part à son tour.
      if (!failed && !saveTimer && !same()) later()
    }
  }

  /* ---------- Chargement ---------- */
  function take(data) {
    if (Number.isInteger(data.gold) && data.gold >= 0) gold = data.gold
    // Un Skin que la bibliothèque ne connaît plus ne compte pas ; le gratuit est toujours là.
    if (Array.isArray(data.owned)) owned = new Set([lib().LIST[0].id, ...data.owned.filter((id) => find(id))])
  }

  async function start(tools) {
    if (!paintKit() || !paintKit().ready()) return
    call = tools.call
    let data
    readAt = Date.now()
    const before = writes
    try {
      data = await call('GET', '/players/me/skins')
    } catch (err) {
      // Le site et le serveur sont mis en ligne séparément : un serveur d'avant la 2.14 n'a pas cette route.
      if (err.status === 404) return
      throw err
    }
    if (!data || !Array.isArray(data.owned) || buying || writes !== before) return
    const shown = viewed === mine.skin
    take(data)
    const kept = Object.entries(data.colors || {}).filter(([id, c]) => find(id) && lib().COLORS[c])
    saved = { skin: has(data.skin) ? data.skin : lib().LIST[0].id, colors: Object.fromEntries(kept) }
    // « Réessayer » relit le compte : un choix pas encore parti ne s'efface pas.
    if (!saveTimer && !saving) mine = { ...saved }
    if (!find(viewed) || shown) viewed = mine.skin
    buildColors()
    buildGrid()
    $('skins').hidden = false
    $('account-skins').hidden = false
    openStage()
    drawAll()
    paintTiles()
  }

  // NOTE 2026-12-25 (D-444) : le Skin se choisit aussi avant une partie ; la page restée ouverte disait encore l'ancien.
  function comeBack() {
    if (document.visibilityState === 'hidden' || $('skins').hidden || saveTimer || saving || buying || armedAt || Date.now() - readAt < REREAD_MS) return
    start({ call }).then(refreshSession).catch(() => {})
  }

  function hide() {
    window.clearTimeout(saveTimer)
    saveTimer = 0
    disarm()
    $('skins').hidden = true
    $('account-skins').hidden = true
  }

  // Visage de l'en-tête avant (ou sans) réponse du compte : le Skin gratuit, tout de suite.
  function firstFace() {
    const face = $('account-skin')
    if (face && paintKit() && paintKit().ready()) paintKit().paint(face, { skin: 0 })
  }

  $('skins-buy').addEventListener('click', buyPressed)
  $('skins-cancel').addEventListener('click', () => { disarm(); drawStage(); $('skins-buy').focus() })
  document.addEventListener('arcadian:gold', (e) => {
    const d = (e && e.detail) || {}
    if (d.from === 'skins' || !Number.isInteger(d.gold) || d.gold < 0) return
    gold = d.gold
    if (!$('skins').hidden) { drawTiles(); drawStage() }
  })
  // Page quittée juste après un toucher : le choix part quand même (requête `keepalive` d'account-progress.js).
  window.addEventListener('pagehide', () => { if (saveTimer || saving) save(true) })
  document.addEventListener('visibilitychange', comeBack)
  window.addEventListener('pageshow', (e) => { if (e.persisted) comeBack() })
  firstFace()

  window.ArcadianMySkins = { start, hide }
})()
