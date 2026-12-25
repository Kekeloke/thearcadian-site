/*
 * « On se connaît ? » au téléphone (2.14.2, D-467, PROTOCOL §97). Deux rôles dans le même module : le téléphone qui a tout
 * oublié et demande son compte ; le téléphone de l'hôte, qui répond Oui ou Non. retrouver.css le dessine, aux variables de
 * la page, donc aux couleurs du jeu choisi. Script classique attaché à globalThis, sans dépendance.
 *
 * INTERFACE, globalThis.ArcadianRetrouver :
 *   mount(root, env) → { sync(), on(msg), entry(box), drop() }
 *     sync()     à tout ce qui bouge (place rendue, groupe, phase, feuille fermée) ; regroupé, jamais coûteux
 *     on(msg)    messages `find` et `found` du relais
 *     entry(box) pose le bouton « Retrouver mon compte » dans la feuille « Compte », rend sa mise à jour
 *     drop()     groupe quitté : tout se ferme
 *   env : call(method, path, body) → { status, data } au nom du compte du moment ; who() → { id, room, mates } quand ce
 *     téléphone, sans compte connecté, tient une place branchée d'un groupe et que le relais sait son compte, sinon null ;
 *     mates : les autres présents, `pid`, et `pid*` une fois leur compte connu du relais ;
 *     live() manche en cours ; free() rien d'autre d'ouvert ; lead() hôte du groupe ; send(msg) → boolean ; toast(texte) ;
 *     face(skin, couleur) → adresse d'image ; closeSheet() ; adopt(pseudo, accordé) → 'moved' (le compte de ce téléphone a changé,
 *     tout est relu), 'same' (toujours le même) ou '' (serveur muet).
 *
 * Invariants : jamais rien en manche ; la question ne retient pas la partie ; une clé de carte ne sert qu'une fois, la
 *   liste se relit avant tout nouvel essai ; une demande en cours survit à une coupure et à une page rechargée.
 * Testé par : scripts/test-retrouver-ecrans.js.
 */
(function (root) {
  'use strict'

  const PATH = '/players/me/found'
  const KEY = 'arcadian.found'
  // Le relais range le compte juste après `fac` : il répond NOT_IN_GROUP tant que ce n'est pas fait.
  const EARLY_MS = 1000
  const EARLY_TRIES = 8
  const SLOW_MS = 10000
  // Réponse perdue dans une coupure : au bout du délai du relais et d'une marge, le téléphone demande au serveur.
  const LATE_MS = 3000
  const DONE_MS = 4500
  // Une demande qui surgit sous le doigt de l'hôte ne se répond pas toute seule.
  const GUARD_MS = 350

  const WHY = {
    no: 'Refusé', late: 'Personne n’a répondu', gone: 'Pas de réponse', here: 'Ce compte joue déjà',
    full: 'Trop d’or pour réunir ces comptes', failed: 'Raté',
  }
  const number = (n) => Number(n).toLocaleString('fr-FR')
  const purse = (c) => number(c.gold) + ' or'

  function el(tag, cls, text) {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }
  function put(box, tag, cls, text) {
    const n = el(tag, cls, text)
    if (tag === 'button') n.type = 'button'
    box.append(n)
    return n
  }
  // Ce qui vient du réseau : jamais affiché sans forme connue.
  function cardOf(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !Number.isInteger(raw.gold) || raw.gold < 0) return null
    return { key: typeof raw.key === 'string' ? raw.key : '', name: raw.name.slice(0, 24), gold: raw.gold,
      skin: typeof raw.skin === 'string' ? raw.skin : '', color: Number.isInteger(raw.color) ? raw.color : null,
      grade: Number.isInteger(raw.grade) && raw.grade > 0 ? raw.grade : 1 }
  }

  function mount(pad, env) {
    const page = el('section', 'pad-found')
    page.setAttribute('role', 'dialog')
    page.setAttribute('aria-label', 'On se connaît ?')
    page.hidden = true
    const judge = el('div', 'pad-find')
    judge.setAttribute('role', 'alertdialog')
    judge.hidden = true
    pad.append(page, judge)

    // auto : place et compte dont la liste a déjà été lue ; mates : présents déjà cherchés sous ce compte ; over : la question s'est
    // ouverte dans ce groupe, elle n'y revient plus d'elle-même ; hid : il n'attend pas la réponse ; lost : essais muets.
    const S = { view: '', manual: false, cards: [], ask: false, left: 3, note: '', auto: '', mates: [], tries: 0, busy: false, timer: 0, close: 0, later: 0, lost: 0, hid: false, over: false, why: '', last: null }
    // Demande en cours : { id, room, until, card, ok } ; ok : accordée, reste à prendre le jeton du compte.
    let ask = null
    let early = null
    let adopting = false
    try { ask = JSON.parse(sessionStorage.getItem(KEY) || 'null') } catch (e) { /* page sans stockage */ }
    if (ask && (typeof ask.room !== 'string' || !Number.isFinite(ask.until))) ask = null
    function hold(next) {
      ask = next
      try { if (ask) sessionStorage.setItem(KEY, JSON.stringify(ask)); else sessionStorage.removeItem(KEY) } catch (e) { /* le temps de la page */ }
    }

    // ---- Dessin ----

    function skin(box, card, cls) {
      const url = env.face(card.skin, card.color)
      const img = put(box, 'img', cls)
      img.alt = ''
      img.hidden = !url
      if (url) img.src = url
    }
    function show(view) {
      clearTimeout(S.close)
      S.view = view
      draw()
    }
    function draw() {
      const on = Boolean(S.view) && !S.hid && !env.live()
      page.hidden = !on
      if (!on) { page.replaceChildren(); page.dataset.view = ''; return }
      page.dataset.view = S.view
      page.replaceChildren()
      ;({ read: drawRead, cards: drawCards, wait: drawWait, ok: drawOk, no: drawNo })[S.view]()
    }
    const head = (text, hint) => {
      const box = put(page, 'div', 'pad-found__head')
      put(box, 'h2', 'pad-found__title', text)
      if (hint) put(box, 'p', 'pad-found__hint', hint)
    }
    const act = (box, text, go, main) => {
      const b = put(box, 'button', 'btn pad-found__do' + (main ? ' btn--primary' : ''), text)
      b.addEventListener('click', go)
      return b
    }
    const acts = () => put(page, 'div', 'pad-found__acts')
    function shut() {
      S.manual = false
      show('')
    }
    function drawRead() {
      head('On cherche…')
      act(acts(), 'Fermer', shut)
    }
    function drawCards() {
      if (!S.cards.length) {
        head(S.left > 0 ? 'Personne à retrouver ici' : 'Le groupe a dit non trois fois', S.left > 0 ? 'Entre dans un groupe où quelqu’un a déjà joué avec toi' : '')
        act(acts(), 'Fermer', shut, true)
        return
      }
      head('On se connaît ?', S.note || 'Touche ton nom, ton or revient')
      const grid = put(page, 'div', 'pad-found__cards')
      grid.dataset.n = String(S.cards.length)
      for (const card of S.cards) {
        const b = put(grid, 'button', 'pad-found__card')
        b.setAttribute('aria-label', card.name + ', ' + purse(card) + ', grade ' + card.grade)
        skin(b, card, 'pad-found__face')
        put(b, 'span', 'pad-found__name', card.name)
        const words = put(b, 'span', 'pad-found__facts')
        put(words, 'span', 'pad-found__gold', purse(card))
        put(words, 'span', '', 'Grade ' + card.grade)
        b.addEventListener('click', () => pick(card))
      }
      act(acts(), S.manual ? 'Fermer' : 'Je suis nouveau', S.manual ? shut : fresh)
    }
    function hero(card) {
      const box = put(page, 'div', 'pad-found__hero')
      skin(box, card, 'pad-found__big')
      put(box, 'strong', 'pad-found__who', card.name)
      put(box, 'span', 'pad-found__facts', purse(card) + ' · Grade ' + card.grade)
    }
    function drawWait() {
      head(env.lead() ? 'On demande à l’ordinateur' : 'On demande à l’hôte', 'Réponse dans la minute')
      if (ask && ask.card) hero(ask.card)
      act(acts(), 'Continuer sans attendre', () => { S.hid = true; draw() })
    }
    function drawOk() {
      head('C’est bon, te revoilà')
      if (S.last) hero(S.last)
      act(acts(), 'Continuer', shut, true)
    }
    function drawNo() {
      const left = S.left > 0
      head(WHY[S.why] || WHY.failed, S.why === 'no' ? (left ? (S.left === 1 ? 'Encore 1 essai' : 'Encore ' + S.left + ' essais') : 'Plus d’essai dans ce groupe') : '')
      const box = acts()
      act(box, 'Continuer', shut, !left)
      if (left) act(box, 'Réessayer', () => open(S.manual), true)
    }

    // ---- Le téléphone qui demande ----

    const keyOf = (me) => me.room + '|' + me.id
    // NOTE 2026-12-25 (D-467) : le nombre de présents ne suffisait pas. Un ami arrivé, cherché avant que le relais sache son
    //   compte, n'était plus jamais cherché ; un ami venu à la place d'un autre non plus.
    const seen = (me) => (S.auto === keyOf(me) ? [...new Set([...S.mates, ...me.mates])] : me.mates)
    // Vrai quand la réponse vaut quelque chose ; sinon la lecture se refait seule, et dit rien.
    async function read() {
      const me = env.who()
      if (!me) return false
      S.busy = true
      const { status, data } = await env.call('GET', PATH)
      S.busy = false
      if (status === 200 && data && Array.isArray(data.cards)) {
        Object.assign(S, { mates: seen(me), auto: keyOf(me), tries: 0, cards: data.cards.map(cardOf).filter((c) => c && c.key), ask: data.ask === true,
          left: Number.isInteger(data.left) ? data.left : 3 })
        return true
      }
      clearTimeout(S.timer)
      const soon = status === 409
      // 403, 404 : ce compte, ou un serveur d'avant, n'a rien à retrouver ; redemander n'y change rien.
      if (![409, 429, 0].includes(status) && !(status >= 500)) S.auto = keyOf(me)
      else if (S.tries++ < EARLY_TRIES) S.timer = setTimeout(sync, soon ? EARLY_MS : SLOW_MS)
      else S.auto = keyOf(me)
      return false
    }
    async function open(manual) {
      Object.assign(S, { manual: manual === true, over: true })
      S.hid = false
      S.note = ''
      if (ask) return show('wait')
      show('read')
      for (let i = 0; i < 4; i++) {
        if (await read()) break
        if (!env.who()) break
        await new Promise((r) => setTimeout(r, EARLY_MS))
      }
      clearTimeout(S.timer)
      if (S.view === 'read') show('cards')
    }
    async function pick(card) {
      const me = env.who()
      if (ask || !me || !card.key) return
      hold({ id: '', room: me.room, until: Date.now() + 60000, card: { ...card, key: '' } })
      S.cards = []
      S.hid = false
      show('wait')
      const { status, data } = await env.call('POST', PATH, { key: card.key })
      if (!ask) return
      if (status === 202 && data && typeof data.id === 'string') {
        hold({ ...ask, id: data.id, until: Date.now() + (Number(data.ms) || 60000) })
        arm()
        const said = early
        early = null
        // L'hôte peut répondre avant que cette réponse n'arrive.
        if (said && said.id === data.id) on(said)
        return
      }
      const why = data && data.error
      // Demande déjà en route (page rechargée) : sa réponse viendra par le relais.
      if (why === 'ALREADY_ASKED') return arm()
      hold(null)
      if (why === 'FIND_CLOSED') { S.left = 0; return fail('no') }
      if (!why) return fail('failed')
      S.note = typeof data.message === 'string' ? data.message.slice(0, 120) : ''
      const note = S.note
      await open(S.manual)
      S.note = S.cards.length ? note : ''
      draw()
    }
    async function fresh() {
      shut()
      await env.call('POST', PATH + '/new', {})
    }
    function fail(why) {
      hold(null)
      clearTimeout(S.later)
      S.why = why
      // Rien ne se rouvre par-dessus ce qu'il fait depuis : il a choisi de ne pas attendre, ou il joue.
      if (S.hid || env.live()) { S.hid = false; show(''); env.toast(why === 'no' ? 'Compte : refusé' : 'Compte pas retrouvé. Réessaie dans « Compte ».'); return }
      show('no')
    }
    const left = () => (ask ? ask.until + LATE_MS - Date.now() : 0)
    function arm() {
      clearTimeout(S.later)
      S.later = setTimeout(() => check(true), Math.max(0, left()))
    }
    // La réponse a pu se perdre dans une coupure : l'identifiant de ce téléphone dit au serveur quel compte il ouvre.
    async function check(end) {
      if (!ask || adopting) return
      const got = await adopt()
      if (!ask || got === 'moved') return
      if (got === '' || ask.ok) return again()
      if (end || left() <= 0) fail('late')
      else arm()
    }
    // Accord donné : le jeton, l'or, le grade, le Skin et les réglages du compte prennent la place, sans recharger.
    async function adopt() {
      adopting = true
      const card = ask && ask.card
      let got = ''
      try { got = await env.adopt(card ? card.name : '', Boolean(ask && ask.ok)) } finally { adopting = false }
      if (got === 'moved' || (got === 'same' && ask && ask.ok)) {
        const me = env.who()
        if (me) Object.assign(S, { mates: seen(me), auto: keyOf(me) })
        S.last = card || null
        S.lost = 0
        hold(null)
        clearTimeout(S.later)
        S.hid = false
        show('ok')
        S.close = setTimeout(() => { if (S.view === 'ok') shut() }, DONE_MS)
        return 'moved'
      }
      return got
    }
    // Serveur muet : redemandé de plus en plus lentement ; l'ancien jeton ouvre déjà le compte retrouvé, rien ne presse.
    function again() {
      clearTimeout(S.later)
      S.later = setTimeout(() => check(true), Math.min(120000, LATE_MS * 2 ** S.lost++))
    }
    // Jamais au milieu d'une manche : une mise engagée se règle d'abord, sous le compte qui l'a posée.
    function accepted() {
      if (!env.live()) check(true)
    }

    // ---- L'hôte qui répond ----

    const finds = new Map()
    let findTimer = 0
    let shown = ''
    function judgeDraw() {
      clearTimeout(findTimer)
      const now = Date.now()
      for (const [id, f] of finds) if (f.until <= now) finds.delete(id)
      const next = env.lead() && !env.live() ? [...finds.values()][0] : null
      if (finds.size) findTimer = setTimeout(judgeDraw, Math.max(50, Math.min(...[...finds.values()].map((f) => f.until)) - now))
      const id = next ? next.id : ''
      if (id === shown) return
      shown = id
      judge.hidden = !next
      judge.replaceChildren()
      if (!next) return
      const { card } = next
      const at = now
      skin(judge, card, 'pad-find__face')
      const words = put(judge, 'p', 'pad-find__words')
      put(words, 'strong', '', card.name)
      words.append(' reprend son compte (' + purse(card) + ') ?')
      judge.setAttribute('aria-label', words.textContent)
      const box = put(judge, 'div', 'pad-find__acts')
      for (const [text, ok] of [['Non', false], ['Oui', true]]) {
        const b = put(box, 'button', 'btn pad-find__do' + (ok ? ' btn--primary' : ''), text)
        b.addEventListener('click', () => {
          // Lien coupé : la question reste, la réponse serait perdue.
          if (Date.now() - at < GUARD_MS || !env.send({ t: 'find', id: next.id, ok })) return
          finds.delete(next.id)
          judgeDraw()
        })
      }
    }

    function on(msg) {
      if (msg.t === 'find' && typeof msg.id === 'string') {
        const card = msg.off === true ? null : cardOf(msg)
        if (card) finds.set(msg.id, { id: msg.id, card, until: Date.now() + (Number(msg.ms) || 60000) })
        else finds.delete(msg.id)
        judgeDraw()
        return
      }
      if (msg.t !== 'found' || typeof msg.id !== 'string') return
      if (ask && !ask.id && !msg.ok) { early = msg; return }
      // Accordé à une page rechargée qui n'a rien gardé : le serveur dira si le compte a changé.
      if (msg.ok === true) {
        hold({ ...(ask || { room: '', until: Date.now(), card: null }), id: msg.id, ok: true })
        accepted()
        return
      }
      if (!ask || ask.id !== msg.id) return
      if (Number.isInteger(msg.left)) S.left = msg.left
      fail(Object.prototype.hasOwnProperty.call(WHY, msg.why) ? msg.why : 'failed')
    }

    // ---- Suivi de la place ----

    let syncing = 0
    function sync() {
      if (env.live() && S.view && S.view !== 'wait') {
        // Une manche partie avant sa réponse : la question revient après, sur une liste relue (les clés auront vieilli).
        if (S.view === 'cards' && !S.manual) Object.assign(S, { over: false, auto: '' })
        S.view = ''
      }
      if (syncing) return
      syncing = setTimeout(() => { syncing = 0; follow() }, 60)
    }
    let wasOn = false
    function follow() {
      judgeDraw()
      draw()
      const me = env.who()
      // Place perdue puis rendue : la réponse a pu passer entre-temps.
      if (!me) { wasOn = false; return }
      const back = !wasOn
      wasOn = true
      if (env.live()) return
      if (ask) {
        if (ask.ok) return accepted()
        if (!S.view && !S.hid) show('wait')
        return back ? check(false) : arm()
      }
      if (S.busy || S.view) return
      const grown = S.auto === keyOf(me) && !S.over && !S.cards.length && me.mates.some((m) => !S.mates.includes(m))
      if (S.auto !== keyOf(me) || grown) {
        read().then((good) => { if (good) sync() })
        return
      }
      if (S.ask && !S.over && S.cards.length && env.free()) { S.over = true; S.note = ''; show('cards') }
    }

    return {
      sync, on,
      entry(box) {
        const b = put(box, 'button', 'btn pad-found__entry', 'Retrouver mon compte')
        b.addEventListener('click', () => { env.closeSheet(); open(true) })
        const update = () => { b.hidden = !env.who() || env.live() }
        update()
        return update
      },
      drop() {
        for (const t of [S.timer, S.later, S.close, findTimer]) clearTimeout(t)
        finds.clear()
        shown = ''
        judge.hidden = true
        wasOn = false
        Object.assign(S, { auto: '', cards: [], ask: false, left: 3, tries: 0, lost: 0, hid: false, over: false, manual: false })
        hold(null)
        show('')
      },
    }
  }

  root.ArcadianRetrouver = { mount }
})(globalThis)
