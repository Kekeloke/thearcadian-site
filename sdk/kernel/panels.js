/* Un compte, deux écrans (2.14.0, D-409, SPEC §63, PROTOCOL §90).
   Rôle : ce qu'un joueur ouvre au téléphone pour le LIRE se montre sur son ordinateur quand le même compte y est ouvert.
     Seule liste des panneaux, seule forme du message `pan`, seul dessin (sauf les chances : ArcadianOdds), et l'état que
     tient le téléphone. Lu par le relais (require), l'écran (shell.js), la manette (controller.js) et le validateur.
   Contrat : script classique sans dépendance, attaché à globalThis.ArcadianPanels ; module.exports sous Node.
     LIST, ARG, WORDS, N_MAX, GAME (bornes de howto.panels) ;
     clean(msg) -> { k, a, on, n } ou null : la forme du message, la même au relais et dans les pages ;
     argOf(clé, valeur) -> 'opt:<clé>=<valeur>', sans la valeur si elle ne tient pas dans un paramètre, '' si rien ne tient ;
     cleanPanels(raw) -> [{ id, title, rows: [{ art, name, says }] }] ou null : déclaration d'un jeu, texte fixe ;
     panelsOf(entrée de l'index, mode) -> même forme, [] sans panneau ;
     open(host, { k, title, data, artUrl, place, focus, onclose }) -> { el, update(data), move(place), close(quiet) } ;
     away(host, { title, onclose }) -> { el, update(), close(quiet) } : la carte courte du téléphone ; note(doc) : sa ligne seule ;
     infoOf(a, pre, entry, tip) -> { title, lines, art } ou null ; art : une CLÉ d'image, que `artUrl` change en adresse ;
       tip(clé) -> texte du SDK pour 'step:<id>', sans lui un « i » d'étape rend null et le téléphone l'affiche ;
     readBilan(raw) -> « Ton bilan » borné, mêmes champs que readRecap de la manette ;
     pad({ send(msg), wait, onpc() }) -> l'état du téléphone (voir plus bas).
   Invariants : aucun innerHTML ; jamais un écran privé, une saisie, un compte ni un achat dans la liste (N12, R10) ; tout
     texte reçu est du texte, borné ici ; un panneau n'a aucune commande hormis « Fermer ».
   Testé par : scripts/test-deux-ecrans.js. */
(function (root) {
  'use strict'

  const LIST = Object.freeze(['chances', 'aide', 'info', 'joueurs', 'bilan', 'jeu', 'qr'])
  const N_MAX = 2147483647
  const ARG_MAX = 48
  const ID = /^[a-z][a-z0-9-]{0,23}$/
  // Clé d'option et de mode : la forme d'OPTION_KEY du noyau ; étape : un mot de PAGES.STEPS.
  const INFO = /^(?:opt:[a-z][a-zA-Z0-9]{0,15}(?:=[\w.:-]{1,26})?|mode:[a-z][\w-]{0,23}|step:[a-z]{2,16})$/
  const ARG = /^(?:|objets|[a-z][a-z0-9-]{0,23}|opt:[a-z][a-zA-Z0-9]{0,15}(?:=[\w.:-]{1,26})?|mode:[a-z][\w-]{0,23}|step:[a-z]{2,16})$/
  const ARGS = { chances: /^$/, aide: /^(?:objets)?$/, info: INFO, joueurs: /^$/, bilan: /^$/, jeu: ID, qr: /^$/ }
  const WORDS = Object.freeze({
    away: 'Affiché sur ton ordinateur', close: 'Fermer',
    titles: Object.freeze({ chances: 'Chances', aide: 'Règles', info: 'À savoir', joueurs: 'Joueurs', bilan: 'Ton bilan', jeu: 'Le jeu', qr: 'Rejoindre', pause: 'Pause' }),
  })
  // howto.panels : mêmes bornes que les lignes de howto.items (HOWTO du noyau), comparées par le test.
  const GAME = Object.freeze({ PANELS: 3, ROWS: 12, TITLE: Object.freeze([2, 24]), NAME: Object.freeze([2, 24]), SAYS: Object.freeze([4, 64]) })
  const ART = /^[a-z][a-zA-Z0-9]*(?::[\w.=:-]{1,60})?$/
  const HEX = /^#[0-9a-f]{6}$/i

  const own = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k)
  const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
  const text = (v, max) => (typeof v === 'string' || typeof v === 'number'
    ? Array.from(String(v).slice(0, max * 4).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim() : '')
  const lines = (v, count, max) => (Array.isArray(v) ? v.slice(0, count).map((t) => text(t, max)).filter(Boolean) : [])
  const nb = (n) => Number(n).toLocaleString('fr-FR')
  const signed = (n) => (n < 0 ? '−' : '+') + nb(Math.abs(n))

  /* ---------- Message ---------- */

  const goodArg = (k, a) => typeof a === 'string' && a.length <= ARG_MAX && ARGS[k].test(a)
  function clean(msg) {
    if (!isObj(msg) || typeof msg.k !== 'string' || !own(ARGS, msg.k)) return null
    const a = msg.a === undefined || msg.a === null ? '' : msg.a
    // Une réponse ou une fermeture n'a pas besoin du paramètre ; une ouverture d'un « i » sans le sien ne dirait rien.
    if (typeof msg.on !== 'boolean' || !Number.isInteger(msg.n) || msg.n < 1 || msg.n > N_MAX) return null
    if (a === '' && !msg.on ? false : !goodArg(msg.k, a)) return null
    return { k: msg.k, a, on: msg.on, n: msg.n }
  }
  function argOf(key, value) {
    const bare = 'opt:' + key
    const full = value === undefined || value === null ? bare : bare + '=' + String(value)
    return INFO.test(full) ? full : INFO.test(bare) ? bare : ''
  }

  /* ---------- Panneaux d'un jeu (howto.panels) ---------- */

  const longEnough = (t, min) => Array.from(t).length >= min
  function cleanPanels(raw) {
    if (!Array.isArray(raw)) return null
    const out = []
    for (const p of raw) {
      if (out.length >= GAME.PANELS) break
      if (!isObj(p) || typeof p.id !== 'string' || !ID.test(p.id) || out.some((q) => q.id === p.id)) continue
      const title = text(p.title, GAME.TITLE[1])
      if (!longEnough(title, GAME.TITLE[0])) continue
      const rows = []
      for (const r of Array.isArray(p.rows) ? p.rows : []) {
        if (rows.length >= GAME.ROWS) break
        const row = isObj(r) ? { art: typeof r.art === 'string' && ART.test(r.art) ? r.art : '', name: text(r.name, GAME.NAME[1]), says: text(r.says, GAME.SAYS[1]) } : null
        if (row && longEnough(row.name, GAME.NAME[0]) && longEnough(row.says, GAME.SAYS[0])) rows.push(row)
      }
      if (rows.length) out.push({ id: p.id, title, rows })
    }
    return out.length ? out : null
  }
  // Clé `panels` de l'index : la liste, ou { base, <mode> } comme la légende des objets.
  function panelsOf(entry, variant) {
    const raw = isObj(entry) ? entry.panels : null
    const list = Array.isArray(raw) ? raw : isObj(raw) ? (own(raw, variant) ? raw[variant] : own(raw, 'base') ? raw.base : null) : null
    return cleanPanels(list) || []
  }

  /* ---------- « i » d'un réglage, d'un mode, d'une étape ---------- */

  const PACE = { realtime: 'Temps réel', turns: 'Tour par tour', mixed: 'Chacun son tour et temps réel' }
  const choiceId = (c) => String(isObj(c) ? c.v : c)
  const nice = (s) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/-/g, ' ')
  // Valeur tenue d'un choix multiple (masque, « 4,1,0 », liste) en [case, cran], comme levelsOf de la manette.
  function litOf(def, v) {
    const ids = (Array.isArray(def.choices) ? def.choices : []).slice(0, 8).map(choiceId)
    if (Number.isInteger(v)) return ids.map((c, i) => [c, v & (1 << i) ? 1 : 0]).filter((x) => x[1])
    if (typeof v === 'string' && /^\d(,\d)*$/.test(v)) return v.split(',').map((n, i) => [ids[i], Number(n)]).filter((x) => x[0] && x[1])
    const list = Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []
    return list.slice(0, 8).map((s) => {
      const [c, step] = String(s).split(':')
      return [c, step && def.steps && Array.isArray(def.steps[c]) ? def.steps[c].indexOf(step) + 1 : 1]
    }).filter((x) => ids.includes(x[0]) && x[1])
  }
  function valueText(def, v) {
    const said = isObj(def.labels) && own(def.labels, String(v)) ? text(def.labels[String(v)], 32) : ''
    if (said) return said
    if (def.type === 'toggle') return v === true || v === 'true' ? 'Oui' : 'Non'
    if (def.type === 'range') return Number.isFinite(Number(v)) ? nb(v) : ''
    const c = (Array.isArray(def.choices) ? def.choices : []).find((x) => choiceId(x) === String(v))
    return text(isObj(c) && c.label ? c.label : String(v), 32)
  }
  function infoOf(a, pre, entry, tip) {
    if (!goodArg('info', a) || !isObj(pre)) return null
    const cut = a.indexOf(':')
    const [kind, rest] = [a.slice(0, cut), a.slice(cut + 1)]
    const art = (...keys) => keys.find((k) => isObj(entry) && isObj(entry.art) && own(entry.art, k)) || ''
    if (kind === 'step') {
      const page = Array.isArray(pre.plan) ? pre.plan.find((x) => isObj(x) && x.step === rest) : null
      const said = typeof tip === 'function' ? text(tip('step:' + rest), 200) : ''
      return said ? { title: text(page && page.label, 32), lines: [said], art: '' } : null
    }
    if (kind === 'mode') {
      const v = Array.isArray(pre.variants) ? pre.variants.find((x) => isObj(x) && x.id === rest) : null
      if (!v) return null
      const said = [text(v.tagline, 120)].filter(Boolean)
      const card = isObj(entry) && isObj(entry.card) && Array.isArray(entry.card.variants) ? entry.card.variants.find((x) => isObj(x) && x.id === rest) : null
      const p = card && isObj(card.players) ? card.players : null
      const who = p && Number.isInteger(p.min) && Number.isInteger(p.max) ? (p.min === p.max ? p.min + (p.min > 1 ? ' joueurs' : ' joueur') : p.min + ' à ' + p.max + ' joueurs') : ''
      // NOTE 2026-12-25 : le rythme et l'épreuve tenue, comme au téléphone, qui s'efface devant l'ordinateur : « 2 à 8
      //   joueurs » seul rendait Plateau et Arcade identiques.
      said.push([card && own(PACE, card.mode) ? PACE[card.mode] : '', who, card && card.goal === 'coop' ? 'Tous ensemble contre le jeu' : ''].filter(Boolean).join(' · '))
      const trial = isObj(pre.objectifs) && isObj(pre.objectifs[rest]) ? pre.objectifs[rest] : null
      const now = trial && Array.isArray(trial.list) ? trial.list.find((x) => isObj(x) && x.id === trial.cur) : null
      if (now) said.push([text(now.tile, 32) || nice(String(now.id)), text(now.short, 60)].filter(Boolean).join(' : '))
      const kept = said.filter(Boolean)
      return kept.length ? { title: text(v.label, 32), lines: kept, art: art('mode:' + rest, 'cover') } : null
    }
    const at = rest.indexOf('=')
    const key = at < 0 ? rest : rest.slice(0, at)
    const def = Array.isArray(pre.optDefs) ? pre.optDefs.find((d) => isObj(d) && d.key === key) : null
    if (!def) return null
    const held = isObj(pre.options) ? pre.options[key] : undefined
    const table = isObj(entry) && isObj(entry.hints) && isObj(entry.hints[key]) ? entry.hints[key] : null
    const effect = (v) => (table && own(table, String(v)) ? text(table[String(v)], 200) : String(v) === String(held) ? text(def.vh, 200) : '')
    const title = text(def.label, 32) || key
    if (def.type === 'set') {
      const lit = litOf(def, held)
      const label = (c) => (isObj(def.labels) && own(def.labels, c) ? text(def.labels[c], 32) : nice(c))
      const step = (c, k) => {
        const id = isObj(def.steps) && Array.isArray(def.steps[c]) && def.steps[c].length > 1 ? def.steps[c][k - 1] : ''
        return id ? ' : ' + (isObj(def.labels) && own(def.labels, c + ':' + id) ? text(def.labels[c + ':' + id], 32) : nice(String(id))) : ''
      }
      const said = [text(def.hint, 200), 'Allumé : ' + (lit.map(([c, k]) => label(c) + step(c, k)).join(' + ') || (isObj(def.labels) && text(def.labels[''], 32)) || 'Aucune')]
        .concat(lit.map(([c]) => (effect(c) ? label(c) + ' : ' + effect(c) : '')))
      return { title, lines: said.filter(Boolean), art: art('opt:' + key) }
    }
    const v = at < 0 ? held : rest.slice(at + 1)
    const name = v === undefined ? '' : valueText(def, v)
    // Une carte qu'on fait défiler sans la choisir a aussi son « i » : sa valeur n'est pas dite choisie.
    const said = name && String(v) === String(held) ? 'Valeur choisie : ' + name : name
    return { title, lines: [text(def.hint, 200), said, v === undefined ? '' : effect(v)].filter(Boolean),
      art: art('opt:' + key + '=' + v, 'opt:' + key) }
  }

  /* ---------- « Ton bilan » : mêmes champs et mêmes bornes que readRecap de la manette ---------- */

  const WHY = { rendue: 'mise rendue', butin: 'pièces', partie: 'gain de la partie' }
  function readBilan(b) {
    if (!isObj(b)) return null
    const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)
    const titles = (Array.isArray(b.t) ? b.t : []).slice(0, 4).map((t) => (Array.isArray(t) ? [text(t[0], 16), text(t[1], 48)] : null)).filter((t) => t && t[0])
    const out = { titles, notes: lines(b.n, 2, 24), guest: b.guest === true }
    out.gold = int(b.g, -999999, 999999)
    out.pot = int(b.p, 0, 999999) || 0
    out.stake = int(b.s, 0, 999999) || 0
    out.from = typeof b.f === 'string' ? b.f : ''
    out.xp = int(b.x, -99999, 99999)
    // 2.14.0 (D-417, PROTOCOL §93.4) : issue de mon équipe et raison du chiffre, écrites par le noyau.
    out.team = b.tm === 1 || b.tm === -1 ? b.tm : 0
    out.why = text(b.w, 40)
    out.coins = int(b.c, 0, 9999) || int(b.coins, 0, 9999) || 0
    out.grade = Array.isArray(b.gr) && b.gr.length === 2 && b.gr.every((g) => int(g, 1, 9999) !== null) ? b.gr.slice() : null
    out.bar = Array.isArray(b.b) && b.b.length === 4 && b.b.every((n) => int(n, -1e9, 1e9) !== null) ? b.b.slice() : null
    return out
  }

  /* ---------- Dessin ---------- */

  function node(doc, tag, cls, said) {
    const n = doc.createElement(tag)
    if (cls) n.className = cls
    if (said !== undefined && said !== null) n.textContent = said
    return n
  }
  function pic(doc, url, cls) {
    if (!url) return null
    const img = node(doc, 'img', cls)
    img.alt = ''
    img.decoding = 'async'
    // Une image qui manque ne laisse pas de cadre cassé : le nom suffit.
    img.onerror = () => { img.remove() }
    img.src = url
    return img
  }
  const section = (doc, title, ...kids) => {
    const s = node(doc, 'section', 'panel__set')
    if (title) s.append(node(doc, 'h3', 'panel__label', title))
    s.append(...kids.filter(Boolean))
    return s
  }
  const listOf = (doc, items, cls) => {
    const ul = node(doc, 'ul', 'panel__list' + (cls ? ' ' + cls : ''))
    for (const t of items) ul.append(node(doc, 'li', '', t))
    return ul
  }
  const pairs = (doc, rows, cls) => {
    const dl = node(doc, 'dl', 'panel__pairs' + (cls ? ' ' + cls : ''))
    for (const [a, b] of rows) {
      const row = node(doc, 'div', 'panel__pair')
      row.append(node(doc, 'dt', '', a), node(doc, 'dd', '', b))
      dl.append(row)
    }
    return dl
  }
  // Ligne image, nom, effet : légende des objets et panneaux d'un jeu.
  function rowsOf(doc, rows, artUrl) {
    const ul = node(doc, 'ul', 'panel__items')
    for (const r of rows) {
      const li = node(doc, 'li', 'panel__item')
      if (typeof r.kind === 'string' && /^[a-z]{2,12}$/.test(r.kind)) li.dataset.kind = r.kind
      const img = pic(doc, typeof r.art === 'string' && r.art ? artUrl(r.art) : '', 'panel__item-art')
      const words = node(doc, 'span', 'panel__item-text')
      words.append(node(doc, 'strong', '', text(r.name, 32)), node(doc, 'span', '', text(r.says, 120)))
      li.append(...[img, words].filter(Boolean))
      ul.append(li)
    }
    return ul
  }
  // Même ordre et mêmes mots que l'aide de la manette et la pause de l'écran. NOTE 2026-12-25 (D-466, mot du propriétaire) :
  // la sorte « sort » se lit « Spéciaux » partout ; « Sorts » DEPRECATED 2026-12, la clé reste.
  const KINDS = [['bonus', 'Bonus'], ['malus', 'Malus, à éviter'], ['sort', 'Spéciaux'], ['tresor', 'Trésors'], ['sol', 'Sols'], ['', 'Objets']]
  const kindOf = (x) => (KINDS.some(([k]) => k === x.kind) ? x.kind : '')
  const DRAW = {
    aide(doc, d, artUrl) {
      const keys = (Array.isArray(d.keys) ? d.keys : []).slice(0, 12).filter(Array.isArray).map(([k, t]) => [text(k, 40), text(t, 60)]).filter(([k, t]) => k || t)
      const points = (Array.isArray(d.points) ? d.points : []).slice(0, 12).filter(Array.isArray)
        .map(([t, v]) => [text(t, 60), typeof v === 'number' ? (v > 0 ? '+' : '') + v : text(v, 12)]).filter(([t]) => t)
      const items = (Array.isArray(d.items) ? d.items : []).slice(0, 32).filter(isObj)
      const [tips, rules] = [lines(d.tips, 6, 160), lines(d.rules, 32, 400)]
      const aim = text(d.aim, 160)
      const legend = items.length ? section(doc, '', ...KINDS.map(([k, t]) => {
        const rows = items.filter((x) => kindOf(x) === k)
        return rows.length ? section(doc, t, rowsOf(doc, rows, artUrl)) : null
      })) : null
      if (legend) legend.dataset.part = 'objets'
      return [aim ? section(doc, 'Le but', node(doc, 'p', 'panel__line', aim)) : null,
        keys.length ? section(doc, 'Commandes', pairs(doc, keys)) : null,
        tips.length ? section(doc, 'Astuces', listOf(doc, tips)) : null,
        points.length ? section(doc, 'Points', pairs(doc, points, 'panel__pairs--num')) : null,
        legend, rules.length ? section(doc, 'Règles', listOf(doc, rules)) : null]
    },
    info(doc, d, artUrl) {
      const img = pic(doc, typeof d.art === 'string' && d.art ? artUrl(d.art) : '', 'panel__art')
      return [img, ...lines(d.lines, 12, 240).map((t) => node(doc, 'p', 'panel__line', t))]
    },
    joueurs(doc, d) {
      const ul = node(doc, 'ul', 'panel__players')
      for (const r of (Array.isArray(d.rows) ? d.rows : []).slice(0, 16)) {
        if (!isObj(r)) continue
        const li = node(doc, 'li', 'panel__player')
        if (r.bench === true) li.dataset.bench = ''
        if (typeof r.color === 'string' && HEX.test(r.color)) li.style.setProperty('--who', r.color)
        // D-474 (SPEC B6) : la couleur et le pseudo disent qui est qui, plus de numéro de place devant.
        li.append(node(doc, 'strong', 'panel__who', text(r.name, 24) || 'Joueur'))
        if (r.host === true) li.append(node(doc, 'span', 'panel__tag', 'Hôte'))
        if (r.bench === true) li.append(node(doc, 'span', 'panel__tag', 'Au banc'))
        const facts = lines(r.facts, 8, 48)
        if (facts.length) li.append(node(doc, 'span', 'panel__facts', facts.join(' · ')))
        ul.append(li)
      }
      return [ul]
    },
    bilan(doc, d) {
      const out = (Array.isArray(d.titles) ? d.titles : []).map(([t, s]) => {
        const p = node(doc, 'p', 'panel__title-won')
        p.append(node(doc, 'strong', '', t))
        if (s) p.append(node(doc, 'span', '', s))
        return p
      })
      const rows = []
      if (d.guest) out.push(node(doc, 'p', 'panel__line', 'Invité : rien n’est gardé'))
      if (d.gold !== null && d.gold !== undefined) {
        const why = d.pot ? 'dont cagnotte +' + nb(d.pot) : WHY[d.from] || (d.stake && d.gold < 0 ? 'mise perdue' : '')
        rows.push(['Or', signed(d.gold) + (why ? ' (' + why + ')' : '')])
      }
      if (d.coins > 0) rows.push(['Pièces', '+' + nb(d.coins)])
      if (d.team) out.push(node(doc, 'p', 'panel__line', 'Ton équipe a ' + (d.team > 0 ? 'gagné' : 'perdu')))
      if (d.xp !== null && d.xp !== undefined) rows.push(['XP', signed(d.xp)])
      if (d.grade) rows.push(['Grade', d.grade[0] === d.grade[1] ? String(d.grade[1]) : d.grade[0] + ' → ' + d.grade[1]])
      if (rows.length) out.push(pairs(doc, rows, 'panel__pairs--num'))
      if (d.bar) {
        const bar = node(doc, 'span', 'panel__bar')
        bar.style.setProperty('--p', String(Math.max(0, Math.min(1, d.bar[2] / Math.max(1, d.bar[3])))))
        out.push(bar)
        // Mêmes mots qu'au téléphone (gradeBar) : une barre sans phrase ne disait pas ce qui manque.
        if (d.grade && d.bar[3] > d.bar[2]) out.push(node(doc, 'p', 'panel__line', 'Encore ' + nb(d.bar[3] - d.bar[2]) + ' XP pour le grade ' + nb(d.grade[1] + 1)))
      }
      if (d.why) out.push(node(doc, 'p', 'panel__line', d.why))
      if (Array.isArray(d.notes) && d.notes.length) out.push(listOf(doc, d.notes))
      return out
    },
    pause(doc, d) {
      const who = text(d.by, 24)
      const wait = text(d.wait, 24)
      if (Number.isInteger(d.count) && d.count > 0 && d.count <= 3) return [node(doc, 'p', 'panel__count', String(d.count))]
      return [node(doc, 'p', 'panel__line', wait ? 'On attend ' + wait : who ? 'Par ' + who : 'Par l’écran du groupe')]
    },
    // NOTE 2026-12 (2.14.1, D-443) : le QR code ouvert au téléphone. Le générateur rend un texte SVG, lu par DOMParser ;
    //   s'il manque, le code seul suffit pour entrer.
    qr(doc, d) {
      const box = node(doc, 'div', 'panel__qr')
      box.setAttribute('role', 'img')
      box.setAttribute('aria-label', 'QR code pour rejoindre le groupe')
      box.dataset.url = typeof d.url === 'string' ? d.url : ''
      try {
        const svg = new doc.defaultView.DOMParser().parseFromString(root.ArcadianQR.toSVG(box.dataset.url, { margin: 4 }), 'image/svg+xml').documentElement
        box.append(doc.importNode(svg, true))
      } catch { box.hidden = true }
      return [box, node(doc, 'p', 'panel__code', text(d.code, 8))]
    },
    jeu: (doc, d, artUrl) => [rowsOf(doc, (Array.isArray(d.rows) ? d.rows : []).slice(0, GAME.ROWS).filter(isObj), artUrl)],
  }

  let seq = 0
  const panelsK = (k) => (own(DRAW, k) ? k : 'info')
  function open(host, opts) {
    const doc = host.ownerDocument
    const k = panelsK(opts.k)
    const artUrl = (key) => (typeof opts.artUrl === 'function' && opts.artUrl(key)) || ''
    const back = doc.activeElement
    const el = node(doc, 'div', 'panel')
    el.dataset.k = k
    el.tabIndex = -1
    el.setAttribute('role', 'dialog')
    const title = node(doc, 'h2', 'panel__title')
    title.id = 'panel-' + ++seq
    el.setAttribute('aria-labelledby', title.id)
    const box = node(doc, 'div', 'panel__box')
    const head = node(doc, 'div', 'panel__head')
    const body = node(doc, 'div', 'panel__body')
    head.append(title)
    // La pause n'a rien à fermer : elle s'en va avec la reprise, que seuls les droits d'avant décident.
    let shut = null
    if (k !== 'pause') {
      shut = node(doc, 'button', 'btn btn--primary panel__close', WORDS.close)
      shut.type = 'button'
      head.append(shut)
    }
    box.append(head, body)
    el.append(box)
    let closed = false
    const close = (quiet) => {
      if (closed) return
      closed = true
      const held = el.contains(doc.activeElement)
      el.remove()
      if (held && back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true })
      if (quiet !== true && typeof opts.onclose === 'function') opts.onclose()
    }
    const update = (data) => {
      if (closed || !isObj(data)) return
      title.textContent = text(opts.title || data.title, 48) || WORDS.titles[k]
      body.replaceChildren(...DRAW[k](doc, data, artUrl).filter(Boolean))
    }
    const move = (place) => {
      el.dataset.place = place === 'marge' ? 'marge' : 'grand'
      // En marge, la partie continue à côté : ce n'est pas une fenêtre qui retient l'attention.
      if (place === 'marge') el.removeAttribute('aria-modal'); else el.setAttribute('aria-modal', String(opts.focus !== false))
    }
    if (shut) {
      shut.addEventListener('click', () => close())
      el.addEventListener('click', (e) => { if (e.target === el) close() })
    }
    el.addEventListener('keydown', (e) => {
      if (!shut) return
      // Comme la fenêtre des chances : une touche tapée ici ne règle rien dessous et n'ouvre pas le Menu.
      e.stopPropagation()
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); close() } else if (e.key === 'Tab') { e.preventDefault(); shut.focus({ preventScroll: true }) }
    })
    move(opts.place)
    update(isObj(opts.data) ? opts.data : {})
    host.append(el)
    if (opts.focus !== false && shut) shut.focus({ preventScroll: true })
    return { el, update, move, close }
  }

  // Un écran d'ordinateur dessiné et la phrase : la ligne se lit sans la lire.
  function note(doc) {
    const p = node(doc, 'p', 'panel-away__said')
    const pcArt = node(doc, 'span', 'panel-away__pc')
    pcArt.setAttribute('aria-hidden', 'true')
    p.setAttribute('role', 'status')
    p.append(pcArt, node(doc, 'span', '', WORDS.away))
    return p
  }
  function away(host, opts) {
    const doc = host.ownerDocument
    const el = node(doc, 'div', 'panel-away')
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', text(opts.title, 48) || WORDS.away)
    const shut = node(doc, 'button', 'btn btn--primary panel-away__close', WORDS.close)
    shut.type = 'button'
    if (opts.title) el.append(node(doc, 'strong', 'panel-away__title', text(opts.title, 48)))
    el.append(note(doc), shut)
    let closed = false
    const close = (quiet) => {
      if (closed) return
      closed = true
      el.remove()
      if (quiet !== true && typeof opts.onclose === 'function') opts.onclose()
    }
    shut.addEventListener('click', () => close())
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } })
    host.append(el)
    shut.focus({ preventScroll: true })
    return { el, update() {}, close }
  }

  /* ---------- Côté téléphone ----------
     Un seul panneau à la fois. L'appelant garde ses fenêtres et ses feuilles ; ici, seulement QUI affiche : l'ordinateur
     (`here` faux) ou le téléphone. `hooks.show(brief)` : brief vrai, la forme courte ; faux, la forme entière.
     `hooks.shut()` : fermé sur l'ordinateur, le téléphone ferme aussi (sans rien renvoyer).
     L'appelant dessine lui-même sa première forme d'après la réponse de open() : vrai, la courte.
     Sans « affiché » d'aucun ordinateur en `wait` ms, ou si tous refusent, le téléphone montre tout : il ne reste jamais
     muet, même face à un écran d'une autre version. */
  function pad(opts) {
    const wait = Number.isFinite(opts.wait) ? opts.wait : 700
    let pc = 0
    let cur = null
    // L'heure d'ouverture de la page : après un rechargement, les numéros continuent de monter.
    let n = Math.floor(Date.now() / 1000) % 1000000000
    const tell = (on) => opts.send({ t: 'pan', k: cur.k, a: cur.a, on, n: cur.n })
    const put = (brief) => {
      if (cur.brief === brief) return
      cur.brief = brief
      cur.hooks.show(brief)
    }
    function ask() {
      clearTimeout(cur.timer)
      cur.n = ++n
      cur.shown = false
      cur.nos = 0
      const mine = cur
      cur.timer = setTimeout(() => { if (cur === mine && !cur.shown) put(false) }, wait)
      tell(true)
    }
    function drop() {
      const was = cur
      if (was) clearTimeout(was.timer)
      cur = null
      return was
    }
    const api = {
      get pc() { return pc },
      // Le panneau k est-il à l'ordinateur ?
      on: (k) => Boolean(cur) && cur.k === k && cur.brief,
      // `hooks.late` : la forme entière reste au téléphone jusqu'au « affiché » (le bilan paraît tout seul, sans geste).
      open(k, a, hooks) {
        const was = drop()
        // Remplacé par un autre : ce qui en restait au téléphone redevient lisible.
        if (was && was.k !== k && was.brief) was.hooks.show(false)
        if (!pc || !clean({ k, a, on: true, n: 1 })) return false
        cur = { k, a, hooks, brief: hooks.late !== true, timer: 0 }
        ask()
        return cur.brief
      },
      close(k) {
        if (!cur || (k && cur.k !== k)) return
        tell(false)
        drop()
      },
      // Étape, phase ou jeu qui change : l'ordinateur ferme de son côté ; ce que le téléphone affiche lui-même y reste.
      stop() {
        if (!cur) return
        tell(false)
        const was = drop()
        if (was.brief) was.hooks.shut()
      },
      // Même changement, panneau que le joueur tient toujours ouvert (QR code) : redemandé, sous un numéro neuf.
      again() { if (cur) ask() },
      set(count) {
        const had = pc
        pc = Number.isInteger(count) && count > 0 && count <= 3 ? count : 0
        // D-443 : le bouton « QR code » d'un joueur ne se montre qu'avec un ordinateur à lui.
        if (pc !== had && typeof opts.onpc === 'function') opts.onpc()
        if (!cur) return
        if (!pc) put(false)
        else if (pc > had) ask()
        else if (!cur.shown && cur.nos >= pc) put(false)
      },
      hear(msg) {
        if (msg.pc !== undefined) return api.set(msg.pc)
        if (!cur || msg.k !== cur.k || msg.n !== cur.n || typeof msg.on !== 'boolean') return
        if (msg.on) {
          cur.shown = true
          clearTimeout(cur.timer)
          put(true)
        } else if (msg.no === true) {
          if (++cur.nos < pc) return
          clearTimeout(cur.timer)
          cur.shown = false
          put(false)
        } else drop().hooks.shut()
      },
    }
    return api
  }

  const api = Object.freeze({ LIST, ARG, WORDS, N_MAX, GAME, clean, argOf, cleanPanels, panelsOf, open, away, note, infoOf, readBilan, pad })
  root.ArcadianPanels = api
  if (typeof module === 'object' && module && module.exports) module.exports = api
})(typeof globalThis === 'undefined' ? this : globalThis)
