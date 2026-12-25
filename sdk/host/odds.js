/* Chances de ce qui sort d'un contenant tiré au hasard (SPEC §52, J20 ; PROTOCOL §67).
   Rôle : le petit « i » posé sur la tuile d'une option, et la fenêtre qu'il ouvre : chaque objet en grand, son nom et sa
     chance, caisse par caisse, selon les réglages choisis à cet instant. Le même composant sert à l'écran et au
     téléphone : les deux montrent donc les mêmes chiffres, dans le même ordre.
   Contrat : script classique, sans dépendance, attaché à globalThis.ArcadianOdds :
     clean(raw) -> [{ id, name, art, n, plus, list: [{ item, p }] }] ou null (réponse du bac à sable, bornée ici) ;
     pack(list) / unpack(raw) : forme courte de data.pre.odds, chances en millièmes ;
     pct(p) -> « 17 % », « 2,3 % », « < 0,1 % » ;
     rows(list, items) -> [{ id, name, art, n, plus, rows: [{ art, name, kind, p, text }] }], triées ;
     place(scope, clé, onopen) -> pose le bouton « i » dans le nom de la tuile de l'option clé (data-key), sinon au coin
       de sa pièce, et retire l'ancien ; clé vide : aucun « i » ; vrai si un « i » est posé ;
     gold(raw) -> [{ id, name, p, art, group }] ou null : l'or trouvé en jouant (SPEC §61, champ gold du jeu), borné ici ;
     open(host, opts) -> { el, update(list), close() } ; opts : { list, items, gold, coin(), artUrl(clé), title, onclose }.
       gold : bloc « Or » en tête, rangé par group (« Caisses », « Monstres »), que les réglages ne changent jamais ; coin() rend la pièce dessinée de la page.
   items : la légende déclarée du mode (howto.items : { art: 'item:<id>', kind, name }), d'où viennent noms et images.
   Invariants : aucun innerHTML ; aucune phrase à l'écran (un mot de titre, un nom et un nombre par objet) ; un objet sans
     ligne dans la légende garde son identifiant plutôt que de disparaître : la somme montrée reste juste.
   Testé par : scripts/test-chances.js (jsdom). */
(function () {
  'use strict'

  const MAX = { SOURCES: 4, ITEMS: 24, PER: 8, ID: /^[a-z][a-z0-9-]{0,23}$/, ITEM: /^[a-z0-9][a-z0-9-]{0,40}$/, NAME: 16 }
  // Même ordre que la légende du SDK (HOWTO.ITEM_KINDS), « rien » à la fin.
  const KINDS = ['bonus', 'malus', 'sort', 'tresor', 'sol', '', 'rien']
  const TITLE = 'Chances'
  const NOTHING = 'Rien'
  // 2.14.0 (E51) : les objets suivent les options, l'or non ; c'est tout ce qu'il faut en dire.
  const GOLD = 'Or'
  const SAME = 'Toujours les mêmes'

  const isNum = (x) => typeof x === 'number' && Number.isFinite(x)
  function cleanList(raw, n) {
    const out = []
    const seen = new Set()
    for (const y of Array.isArray(raw) ? raw.slice(0, MAX.ITEMS) : []) {
      if (!y || typeof y.item !== 'string' || (y.item && !MAX.ITEM.test(y.item)) || seen.has(y.item)) return null
      if (!isNum(y.p) || y.p < 0 || y.p > n + 0.01) return null
      seen.add(y.item)
      if (y.p > 0) out.push({ item: y.item, p: y.p })
    }
    return out.length ? out : null
  }
  function clean(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > MAX.SOURCES) return null
    const out = []
    for (const x of raw) {
      if (!x || typeof x.id !== 'string' || !MAX.ID.test(x.id) || typeof x.name !== 'string' || !x.name) return null
      const n = Number.isInteger(x.n) && x.n >= 1 && x.n <= MAX.PER ? x.n : 1
      const list = cleanList(x.list, n)
      if (!list) return null
      out.push({ id: x.id, name: x.name.slice(0, MAX.NAME), art: typeof x.art === 'string' ? x.art.slice(0, 60) : '', n, plus: x.plus === true, list })
    }
    return out
  }

  function gold(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 12) return null
    const ok = raw.every((x) => x && typeof x.id === 'string' && MAX.ID.test(x.id) && typeof x.name === 'string' && x.name && isNum(x.p) && x.p > 0 && x.p <= 1)
    return ok ? raw.map((x) => ({ id: x.id, name: x.name.slice(0, MAX.NAME), p: x.p, art: typeof x.art === 'string' ? x.art.slice(0, 60) : '',
      group: typeof x.group === 'string' ? x.group.slice(0, MAX.NAME) : '' })) : null
  }

  // Forme courte : le message de la phase est borné (PRE_BYTES), et les identifiants suffisent au téléphone, qui a la légende.
  const pack = (list) => (list || []).map((x) => [x.id, x.name, x.n, x.plus ? 1 : 0, x.art,
    x.list.map((y) => y.item + ':' + Math.max(1, Math.round(y.p * 1000))).join(',')])
  function unpack(raw) {
    if (!Array.isArray(raw)) return null
    return clean(raw.slice(0, MAX.SOURCES).map((x) => (Array.isArray(x) && typeof x[5] === 'string' && x[5].length < 1500
      ? { id: x[0], name: x[1], n: x[2], plus: x[3] === 1, art: x[4],
        list: x[5].split(',').map((s) => { const at = s.lastIndexOf(':'); return { item: s.slice(0, at), p: Number(s.slice(at + 1)) / 1000 } }) }
      : null)))
  }

  // Entier dès 10 %, un chiffre après la virgule dessous : « 0 % » dirait « jamais » d'un objet rare.
  // NOTE 2026-12-25 (D-466) : au millième d'abord, comme pack, et la demie vers le bas : 21,48 % se lisait « 21 % » à
  //   l'écran et « 22 % » au téléphone, qui n'en reçoit que 215 millièmes.
  function pct(p) {
    const m = Math.round(1000 * p)
    const t = p > 0 && m === 0 ? '< 0,1' : m >= 100 || m === 0 ? String(Math.ceil(m / 10 - 0.5)) : String(m / 10).replace('.', ',')
    return t + '\u00a0%'
  }

  function rows(list, items) {
    const legend = new Map()
    for (const x of Array.isArray(items) ? items : []) if (x && typeof x.art === 'string') legend.set(x.art, x)
    return (list || []).map((src) => ({ id: src.id, name: src.name, art: src.art, n: src.n, plus: src.plus,
      rows: src.list.filter((y) => y.item || !src.plus).map((y) => {
        const line = y.item ? legend.get('item:' + y.item) : null
        return { item: y.item, art: y.item ? 'item:' + y.item : '', name: y.item ? (line && line.name) || y.item : NOTHING,
          kind: y.item ? (line && line.kind) || '' : 'rien', p: y.p, text: pct(y.p) }
      // Au millième, comme pack : sinon deux chances presque égales changeaient d'ordre entre l'écran et le téléphone.
      }).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || Math.round(b.p * 1000) - Math.round(a.p * 1000) || (a.name < b.name ? -1 : 1)) }))
  }

  function node(doc, tag, cls, text) {
    const n = doc.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }

  function mark(doc, label, onopen) {
    const b = node(doc, 'button', 'odds-i')
    b.type = 'button'
    b.dataset.act = 'odds'
    b.setAttribute('aria-haspopup', 'dialog')
    b.setAttribute('aria-label', label || TITLE)
    // Le « i » est dessiné, jamais lu : sa police suit le thème du jeu et rendrait le signe ambigu (l, 1).
    b.append(node(doc, 'span', 'odds-i__dot'), node(doc, 'span', 'odds-i__bar'))
    // La tuile dessous passe à la valeur suivante au toucher : le « i » ne doit rien régler.
    const own = (e) => e.stopPropagation()
    b.addEventListener('pointerdown', own)
    b.addEventListener('pointerup', own)
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onopen(b) })
    return b
  }

  // Dans le nom de la tuile (« Objets », puis le « i ») : à côté du mot, il ne recouvre ni l'image, ni la valeur, ni les
  // flèches, quelle que soit la disposition de la tuile. Sans nom écrit (bande de vignettes), au coin de la pièce.
  const NAMES = '.host-card__label, .host-option__label, .host-options__row-title, .pad-piece__label, .pad-row__label'
  function place(scope, key, onopen) {
    let piece = key ? scope.querySelector('[data-key="' + key + '"]') : null
    if (piece && piece.tagName === 'BUTTON') piece = piece.parentElement
    // Déjà posé : gardé tel quel, un « i » refait sous le doigt perdrait son toucher.
    let kept = false
    for (const old of scope.querySelectorAll('.odds-i')) if (!kept && piece && piece.contains(old)) kept = true; else { old.parentElement.classList.remove('odds-name'); old.remove() }
    if (kept || !piece) return kept
    const b = mark(scope.ownerDocument, TITLE, onopen)
    const name = piece.querySelector(NAMES)
    // Un seul « i » par intitulé : celui de l'explication (labelTip, manette) s'efface devant les chances.
    if (name) name.classList.add('odds-name')
    else { b.classList.add('odds-i--corner'); piece.dataset.odds = '' }
    ;(name || piece).append(b)
    return true
  }

  function tile(doc, r, top, artUrl) {
    const li = node(doc, 'li', 'odds-item')
    li.dataset.kind = r.kind
    li.dataset.item = r.item || 'rien'
    const pic = node(doc, 'span', 'odds-item__art')
    pic.setAttribute('aria-hidden', 'true')
    const src = r.art ? artUrl(r.art) : null
    if (src) { const img = node(doc, 'img', 'odds-item__img'); img.alt = ''; img.decoding = 'async'; img.src = src; pic.append(img) }
    const bar = node(doc, 'span', 'odds-item__bar')
    bar.setAttribute('aria-hidden', 'true')
    bar.style.setProperty('--p', String(Math.max(0.02, Math.min(1, r.p / top))))
    const pct = node(doc, 'span', 'odds-item__pct', r.text)
    // « < 0,1 % » : trop large à côté de l'image à la taille des autres.
    if (r.text.length > 6) pct.classList.add('is-long')
    li.append(pic, node(doc, 'span', 'odds-item__name', r.name), pct, bar)
    return li
  }

  // Une source d'or : son image (cœurs de la caisse, monstre), son nom, sa chance.
  function goldBlock(doc, list, opts, artUrl) {
    const sec = node(doc, 'section', 'odds-gold')
    const head = node(doc, 'h3', 'odds-gold__name')
    const coin = typeof opts.coin === 'function' ? opts.coin() : null
    if (coin) head.append(coin)
    head.append(node(doc, 'span', '', GOLD), node(doc, 'span', 'odds-gold__same', SAME))
    sec.append(head)
    for (const name of new Set(list.map((x) => x.group))) {
      const part = list.filter((x) => x.group === name)
      const box = node(doc, 'div', 'odds-gold__group')
      box.style.setProperty('--n', String(part.length))
      if (name) box.append(node(doc, 'h4', 'odds-gold__title', name))
      box.append(goldList(doc, part, artUrl))
      sec.append(box)
    }
    return sec
  }
  function goldList(doc, list, artUrl) {
    const ul = node(doc, 'ul', 'odds-gold__list')
    ul.append(...list.map((x) => {
      const li = node(doc, 'li', 'odds-or')
      li.dataset.id = x.id
      const url = x.art ? artUrl(x.art) : null
      if (url) { const img = node(doc, 'img', 'odds-or__art'); img.alt = ''; img.decoding = 'async'; img.src = url; li.append(img) }
      li.append(node(doc, 'span', 'odds-or__name', x.name), node(doc, 'span', 'odds-or__pct', pct(x.p)))
      return li
    }))
    return ul
  }

  function fill(doc, body, list, opts) {
    const artUrl = typeof opts.artUrl === 'function' ? opts.artUrl : () => null
    const found = gold(opts.gold)
    body.replaceChildren(...(found ? [goldBlock(doc, found, opts, artUrl)] : []), ...rows(list, opts.items).map((src) => {
      const sec = node(doc, 'section', 'odds-set')
      sec.dataset.id = src.id
      sec.style.setProperty('--n', String(src.rows.length))
      const head = node(doc, 'h3', 'odds-set__name', src.name)
      const url = src.art ? artUrl(src.art) : null
      if (url) { const img = node(doc, 'img', 'odds-set__art'); img.alt = ''; img.src = url; head.prepend(img) }
      if (src.n > 1) head.append(node(doc, 'span', 'odds-set__n', src.n + ' objets'))
      const ul = node(doc, 'ul', 'odds-set__list')
      const top = Math.max(...src.rows.map((r) => r.p), 1e-9)
      ul.append(...src.rows.map((r) => tile(doc, r, top, artUrl)))
      sec.append(head, ul)
      return sec
    }))
  }

  function open(host, opts) {
    const doc = host.ownerDocument
    const back = doc.activeElement
    const el = node(doc, 'div', 'odds')
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('aria-label', opts.title || TITLE)
    // Un toucher dans la fenêtre y garde le clavier : perdu, Échap ouvrirait le Menu et ← → réglerait le terrain dessous.
    el.tabIndex = -1
    const box = node(doc, 'div', 'odds__box')
    const head = node(doc, 'div', 'odds__head')
    const body = node(doc, 'div', 'odds__body')
    const shut = node(doc, 'button', 'btn btn--primary odds__close', 'Fermer')
    shut.type = 'button'
    head.append(node(doc, 'h2', 'odds__title', opts.title || TITLE), shut)
    box.append(head, body)
    el.append(box)
    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      el.remove()
      if (opts.onclose) opts.onclose()
      // La tuile est refaite à chaque réglage : le « i » d'avant n'est peut-être plus là.
      const to = back && back.isConnected ? back : host.querySelector('.odds-i')
      if (to && typeof to.focus === 'function') to.focus({ preventScroll: true })
    }
    shut.addEventListener('click', close)
    el.addEventListener('click', (e) => { if (e.target === el) close() })
    el.addEventListener('keydown', (e) => {
      // Fenêtre ouverte, aucune touche ne règle le terrain dessous (flèches de la taille) ni n'ouvre le Menu (Échap).
      e.stopPropagation()
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); close() }
      else if (e.key === 'Tab') { e.preventDefault(); shut.focus({ preventScroll: true }) }
    })
    fill(doc, body, opts.list, opts)
    host.append(el)
    shut.focus({ preventScroll: true })
    // Calcul en cours (liste vide) : les nombres d'avant restent, pâlis, plutôt qu'une fenêtre qui se vide à chaque réglage.
    const update = (list) => {
      if (closed) return
      // Avec de l'or, une liste vide dit « aucune caisse ici » : seul null attend un calcul.
      const wait = !list || (!list.length && !gold(opts.gold))
      el.classList.toggle('odds--wait', wait)
      if (!wait) fill(doc, body, list, opts)
    }
    return { el, close, update }
  }

  globalThis.ArcadianOdds = { TITLE, clean, gold, pack, unpack, pct, rows, place, open }
})()
