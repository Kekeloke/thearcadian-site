// Rôle : réglages de l'hôte gardés avec son compte, jeu par jeu (SPEC §54, W23 ; PROTOCOL §70 ; 2.13.3, demande E17 :
//   « à chaque fois que cet hôte est de nouveau hôte […] que les options qu'il a sélectionnées soient exactement les
//   mêmes »). Partagé par l'écran (host : quand poser, quand dire) et la manette (phone : copie du téléphone, serveur).
// Contrat : ArcadianPrefs { clean, text, host(ctx), phone(ctx) }. Fiche d'un jeu, écarts aux défauts seulement :
//   { v: 1, m?: mode, by: { <mode, ou '-' sans modes>: { o?: { option: valeur }, s?: [largeur, hauteur], me?: { stat:
//   valeur }, eq?: 1 } }, ia?: niveau, rot?, st?: style, stk? } ; CHARS caractères au plus, comme au relais et au
//   serveur (server/api/settings.js).
// Invariants : l'écran est seul à lire le sens d'une valeur (bornes du jeu, valeur disparue) ; ici, la forme seulement.
//   Rien n'est à écrire dans un jeu.
// Testé par : scripts/test-memoire-hote.js.
// Script classique sans import : il n'attache qu'un objet à globalThis.
;(function (root) {
  'use strict'

  const CHARS = 6000
  const MODES_MAX = 12
  const KEYS_MAX = 80
  const LIST_MAX = 32
  const WORD_MAX = 40
  const KEY_RE = /^[a-z][a-zA-Z0-9]{0,15}$/
  const MODE_RE = /^(-|[a-z][a-z0-9]{1,11})$/
  const ID_RE = /^[a-z0-9-]{1,24}$/
  const WORDS = ['rot', 'st', 'stk']
  const TELL_MS = 400
  const ASK_MS = 1200
  const ACK_MS = 4000
  const ACK_TRIES = 4

  const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  function value(v) {
    if (typeof v === 'boolean') return v
    if (typeof v === 'number') return Number.isSafeInteger(v) ? v : undefined
    if (typeof v === 'string') return v.length <= WORD_MAX ? v : undefined
    if (Array.isArray(v) && v.length <= LIST_MAX && v.every((x) => typeof x === 'string' && x.length <= WORD_MAX)) return v.slice()
    return undefined
  }
  // Clés dans l'ordre alphabétique : deux fiches égales donnent le même texte.
  function values(o) {
    const out = {}
    if (!plain(o)) return out
    for (const k of Object.keys(o).sort().slice(0, KEYS_MAX)) {
      const v = KEY_RE.test(k) ? value(o[k]) : undefined
      if (v !== undefined) out[k] = v
    }
    return out
  }
  function clean(d) {
    if (!plain(d)) return null
    const out = { v: 1, by: {} }
    if (typeof d.m === 'string' && d.m !== '-' && MODE_RE.test(d.m)) out.m = d.m
    for (const mode of plain(d.by) ? Object.keys(d.by).sort().slice(0, MODES_MAX) : []) {
      const e = d.by[mode]
      if (!MODE_RE.test(mode) || !plain(e)) continue
      const row = {}
      const o = values(e.o)
      const me = values(e.me)
      if (Object.keys(o).length) row.o = o
      if (Array.isArray(e.s) && e.s.length === 2 && e.s.every((x) => Number.isInteger(x) && x >= 0 && x <= 99)) row.s = e.s.slice()
      if (Object.keys(me).length) row.me = me
      if (e.eq === 1) row.eq = 1
      if (Object.keys(row).length) out.by[mode] = row
    }
    if (Number.isInteger(d.ia) && d.ia >= 1 && d.ia <= 9) out.ia = d.ia
    for (const k of WORDS) if (typeof d[k] === 'string' && ID_RE.test(d[k])) out[k] = d[k]
    return fit(out)
  }
  // Fiche trop lourde (jeu à très nombreux réglages) : les plus gros des autres modes partent d'abord, jamais le choisi.
  function fit(d) {
    while (JSON.stringify(d).length > CHARS) {
      const rest = Object.keys(d.by).filter((k) => k !== d.m).sort((a, b) => JSON.stringify(d.by[b]).length - JSON.stringify(d.by[a]).length)
      const drop = rest[0] || Object.keys(d.by)[0]
      if (!drop) break
      delete d.by[drop]
    }
    return d
  }
  const EMPTY = { v: 1, by: {} }
  // Feuilles d'une fiche, une par réglage : c'est à ce grain que l'on compare et que l'on superpose.
  function leaves(d) {
    const out = new Map()
    if (!d) return out
    for (const k of ['m', 'ia'].concat(WORDS)) if (d[k] !== undefined) out.set(k, d[k])
    for (const [mode, e] of Object.entries(d.by || {})) {
      for (const [k, v] of Object.entries(e.o || {})) out.set('o|' + mode + '|' + k, v)
      for (const k of ['s', 'me', 'eq']) if (e[k] !== undefined) out.set(k + '|' + mode, e[k])
    }
    return out
  }
  function grow(map) {
    const d = { v: 1, by: {} }
    for (const [path, v] of map) {
      const [k, mode, key] = path.split('|')
      if (mode === undefined) { d[k] = v; continue }
      const e = d.by[mode] || (d.by[mode] = {})
      if (k === 'o') (e.o || (e.o = {}))[key] = v
      else e[k] = v
    }
    return clean(d)
  }
  const text = (d) => { const c = clean(d) || clean(EMPTY); return JSON.stringify([...leaves(c)].sort((a, b) => (a[0] < b[0] ? -1 : 1))) }
  function moved(a, b) {
    const x = leaves(a)
    const y = leaves(b)
    return [...new Set([...x.keys(), ...y.keys()])].filter((k) => JSON.stringify(x.get(k)) !== JSON.stringify(y.get(k)))
  }
  // `base`, sauf les réglages de `paths`, pris dans `now` (absents de `now` : revenus au défaut).
  function lay(base, now, paths) {
    const out = leaves(clean(base) || EMPTY)
    const from = leaves(now)
    for (const p of paths) { if (from.has(p)) out.set(p, from.get(p)); else out.delete(p) }
    return grow(out)
  }

  /* ---------- Écran hôte : quand poser les réglages d'un hôte, quand les lui rendre (PROTOCOL §70.4) ---------- */

  /*
   * ctx : slug() jeu dont les réglages se gardent ('' : événement, brouillon, aperçu), lead() pid de l'hôte ou null,
   * calm() réglages modifiables maintenant (salon, jeu prêt), late() étape au-delà du choix du mode, doc() fiche en
   * place, put(d, swap) pose une fiche, say(pid) mot d'un changement d'hôte, send(pid, m), get(clé), set(clé, valeur),
   * later(fn, ms), cancel(id). Sans téléphone hôte, rien ne part : la mémoire de l'écran suffit, comme avant.
   */
  function host(ctx) {
    let cur = null
    let box = null
    // Numéro d'accusé tiré au sort : l'accusé d'avant un rechargement de l'écran ne solde pas un envoi neuf.
    let seq = 1 + Math.floor(Math.random() * 1000000)
    const owedKey = (slug) => 'du.' + slug
    const live = () => Boolean(cur && cur.who !== null && cur.who === ctx.lead())

    // Jeu ouvert (ses options viennent d'être lues dans la mémoire de l'écran). Le même jeu dans un cadre refait garde
    // son état ; un autre part d'un état neuf, après l'envoi de ce que le précédent n'avait pas encore dit.
    function open() {
      const slug = ctx.slug()
      if (!slug || !cur || cur.slug !== slug) {
        if (cur && cur.due) { ctx.cancel(cur.due); tell() }
        cur = slug ? { slug, doc: ctx.doc(), touch: new Set(), loan: new Set(), who: null, o: null, wait: 0, due: 0, tries: 0, seen: '', told: null } : null
      } else cur.doc = ctx.doc()
      poke()
      ctx.later(ask, ASK_MS)
    }
    // Écran rechargé, ou fiche perdue en route : l'écran demande la sienne au téléphone de l'hôte, une fois par ouverture.
    function ask() {
      const pid = ctx.lead()
      if (cur && cur.who === null && !box && pid !== null) ctx.send(pid, { k: 'cfg', slug: cur.slug, n: ++seq, d: null })
    }

    // NOTE 2026-12-23 : un hôte qui n'a jamais rien réglé joue avec ce qui est en place (D-340), réglé par un autre ou resté
    //   sur un ordinateur partagé. Son compte n'en reçoit que ce qu'il change lui-même, jamais les réglages prêtés (`loan`).
    const sheet = () => (cur.loan.size ? lay(cur.doc, null, cur.loan) : cur.doc)

    // Après tout réglage changé à la main (écran ou téléphone) : ce qui a bougé se note seul, par comparaison.
    function note() {
      if (!cur || cur.slug !== ctx.slug()) return
      const now = ctx.doc()
      const paths = moved(cur.doc, now)
      cur.doc = now
      if (!paths.length) return
      for (const p of paths) { cur.touch.add(p); cur.loan.delete(p) }
      if (!live()) return
      // Gardé aussitôt ici, au cas où l'écran se ferme ou le téléphone est coupé avant l'accusé.
      ctx.set(owedKey(cur.slug), { o: cur.o, d: sheet(), at: Date.now() })
      ctx.cancel(cur.due)
      cur.due = ctx.later(tell, TELL_MS)
    }

    function tell() {
      if (!cur) return
      cur.due = 0
      if (!live()) return
      cur.tries = 0
      cur.wait = ++seq
      push(cur, cur.wait)
    }
    function push(at, n) {
      if (at !== cur || at.wait !== n || !live()) return
      at.told = sheet()
      ctx.send(at.who, { k: 'cfg', slug: at.slug, n, d: at.told, o: at.o })
      // Téléphone en veille : quelques redites, puis son retour (cfg redit au `joined`) fait repartir la fiche.
      if (++at.tries < ACK_TRIES) ctx.later(() => push(at, n), ACK_MS)
    }

    function on(msg) {
      if (!msg || typeof msg !== 'object') return
      if (msg.ack !== undefined) {
        if (!cur || msg.slug !== cur.slug || msg.ack !== cur.wait) return
        cur.wait = 0
        cur.seen = text(cur.told)
        if (!cur.due) { cur.touch.clear(); ctx.set(owedKey(cur.slug), null) }
        return
      }
      box = { pid: msg.pid, slug: msg.slug, d: clean(msg.d), o: String(msg.o || ''), at: Number(msg.at) || 0, more: msg.more === true, un: msg.un === true }
      poke()
    }

    // Une fiche attend ici que le jeu soit prêt, que l'hôte soit élu et que les réglages puissent bouger (jamais en
    // manche ni au podium : « Rejouer » garde les options).
    function poke() {
      if (!box || !cur || box.slug !== cur.slug || box.pid !== ctx.lead() || !ctx.calm()) return
      const m = box
      box = null
      const again = cur.who !== null && cur.o === m.o
      const swap = cur.who !== null && !again
      cur.who = m.pid
      cur.o = m.o
      // NOTE 2026-12-23 : cet écran a pu rester ouvert pendant que son hôte jouait ailleurs. Tous ses gestes accusés, une
      //   copie du téléphone qui n'est plus celle d'alors (`seen`) a donc été réglée depuis : c'est elle qui vaut ; l'écran
      //   lui rendait ses vieux réglages, et les écrivait à son compte.
      const since = again && Boolean(m.d) && !cur.wait && !cur.due && !cur.touch.size && text(m.d) !== cur.seen
      if (again && !m.more && !since) {
        // Même hôte, revenu d'une coupure : l'écran fait foi, il redit ce qui manque au téléphone. Sa copie n'a pas bougé
        //   et rien n'est dû : rien à redire (un hôte arrivé tard y perdait son mode, resté celui de la partie en cours).
        const got = text(m.d)
        if (cur.wait || cur.due || cur.touch.size || (got !== cur.seen && got !== text(sheet()))) { if (!m.un || cur.touch.size) tell() }
        return
      }
      cur.seen = text(m.d)
      if (swap) cur.touch.clear()
      const owed = again ? null : ctx.get(owedKey(cur.slug))
      const mine = Boolean(owed && owed.o === m.o && Number(owed.at) > m.at && clean(owed.d))
      const base = mine ? clean(owed.d) : m.d
      // Rien à poser : serveur muet et téléphone vide, ou nouvel hôte qui n'a jamais rien réglé (on garde ce qui est là).
      if (!base && (m.un || swap)) {
        cur.doc = ctx.doc() || cur.doc
        cur.loan = new Set([...leaves(cur.doc).keys()].filter((p) => !cur.touch.has(p)))
        if (cur.touch.size) tell()
        return
      }
      cur.loan.clear()
      const late = ctx.late()
      const keep = new Set(cur.touch)
      if (late && !swap) keep.add('m')
      const want = lay(base, cur.doc, keep)
      if (text(want) !== text(cur.doc)) {
        ctx.put(want, swap)
        cur.doc = ctx.doc()
        if (swap || (late && base)) ctx.say(m.pid)
      }
      if (mine || cur.touch.size) tell()
    }

    return { open, note, on, poke, holds: () => Boolean(box) }
  }

  /* ---------- Téléphone de l'hôte : sa copie, celle du serveur, la plus récente gagne (PROTOCOL §70.5) ---------- */

  const STORE = 'arcadian.reglages'
  // Compte Google que le serveur a déconnecté (base remise à zéro, jeton fini) : ses réglages restent les siens.
  const LEFT = 'arcadian.reglages.parti'
  const PHONE = 'tel'
  const GAMES_MAX = 24
  const TAGS_MAX = 4
  const PUT_MS = 800
  const RETRY_MS = [5000, 20000, 60000]

  /*
   * ctx : slug() jeu de la salle, lead() ce téléphone est-il l'hôte, tag() compte en cours (`tel` sans Google, sinon une
   * étiquette opaque et stable : un serveur remis à zéro change l'identifiant du joueur, pas elle), token(create) → jeton, null sans compte, undefined si le
   * serveur ne répond pas (create : compte du téléphone créé au besoin), refused(token) → jeton neuf ou null, call(méthode, chemin, corps, jeton) → { status, data },
   * send(m) vers l'écran, later, cancel.
   * NOTE 2026-12 : la copie du téléphone suffit à tout retrouver tant que le serveur n'a pas de base durable ; elle
   *   remonte d'elle-même dans une base effacée (son heure est plus récente que rien).
   */
  function phone(ctx) {
    let memo = null
    let stamp = ''
    let turn = 0
    const heard = new Set()
    const due = new Map()
    let chain = Promise.resolve()

    function draw() {
      const c = root.crypto
      const b = new Uint8Array(8)
      if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
      else for (let i = 0; i < 8; i++) b[i] = Math.floor(Math.random() * 256)
      return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
    }
    function all() {
      let v = memo
      try { const raw = root.localStorage.getItem(STORE); if (raw) v = JSON.parse(raw) } catch (err) { /* stockage refusé : copie de la page */ }
      memo = plain(v) ? v : {}
      // NOTE 2026-12-23 : l'ancienne étiquette `g:<prénom>` (2.13.3 en chantier) ne dit pas lequel de deux homonymes a réglé
      //   quoi : ces copies s'oublient, plutôt que d'aller au mauvais compte.
      const old = Object.keys(memo).filter((t) => t.startsWith('g:'))
      for (const t of old) delete memo[t]
      if (old.length) put(memo)
      return memo
    }
    function put(v) {
      memo = v
      try {
        if (Object.keys(v).length) root.localStorage.setItem(STORE, JSON.stringify(v))
        else root.localStorage.removeItem(STORE)
      } catch (err) { /* gardé le temps de la page */ }
    }
    let leftMemo = ''
    function left() {
      try { return root.localStorage.getItem(LEFT) || '' } catch (err) { return leftMemo }
    }
    function setLeft(tag) {
      leftMemo = tag
      try { if (tag) root.localStorage.setItem(LEFT, tag); else root.localStorage.removeItem(LEFT) } catch (err) { /* le temps de la page */ }
    }
    // Compte dont les réglages se lisent et s'écrivent ici. Déconnecté par le serveur, un compte Google garde les siens
    // jusqu'à son retour, une déconnexion voulue ou un autre compte ; `away` : rien n'en part alors au compte du téléphone,
    // qui est un autre compte (D-422).
    const away = () => ctx.tag() === PHONE && left() !== ''
    function who() {
      const tag = ctx.tag()
      if (tag === PHONE) return left() || tag
      if (left()) setLeft('')
      return tag
    }
    function keep(v) {
      const age = (r) => Math.max(0, ...Object.values((r && r.g) || {}).map((x) => Number(x.at) || 0))
      for (const r of Object.values(v)) {
        const slugs = Object.keys(r.g).sort((a, b) => r.g[b].at - r.g[a].at)
        for (const s of slugs.slice(GAMES_MAX)) delete r.g[s]
      }
      for (const t of Object.keys(v).sort((a, b) => age(v[b]) - age(v[a])).slice(TAGS_MAX)) delete v[t]
      put(v)
    }
    function rowOf(v, tag) {
      const r = v[tag]
      if (!plain(r) || !plain(r.g) || typeof r.o !== 'string') v[tag] = { o: draw(), g: {} }
      return v[tag]
    }
    function get(tag, slug) {
      const r = all()[tag]
      const x = r && r.g && r.g[slug]
      const d = x ? clean(x.d) : null
      return d ? { d, at: Number(x.at) || 1, part: x.part === true } : null
    }
    function set(tag, slug, rec) {
      const v = all()
      const x = { d: rec.d, at: rec.at }
      if (rec.part) x.part = true
      rowOf(v, tag).g[slug] = x
      keep(v)
    }
    const owner = (tag) => { const v = all(); const had = Boolean(v[tag]); const o = rowOf(v, tag).o; if (!had) keep(v); return o }

    const pathOf = (slug) => '/players/me/settings/' + encodeURIComponent(slug)
    // `tag` : le compte pour qui l'on demande. Changé pendant l'attente du jeton, rien ne part sous le jeton d'un autre.
    async function ask(tag, method, slug, body, create) {
      if (away()) return null
      let token = await ctx.token(create)
      if (token === undefined) return { status: 0, data: null }
      if (!token || who() !== tag) return null
      let res = await ctx.call(method, pathOf(slug), body, token)
      if (res.status === 401) {
        token = await ctx.refused(token)
        if (!token || who() !== tag) return { status: 401, data: null }
        res = await ctx.call(method, pathOf(slug), body, token)
      }
      return res
    }
    // null : pas de compte, donc rien au serveur ; { ok: false } : serveur muet.
    async function read(tag, slug) {
      const res = await ask(tag, 'GET', slug, undefined, false)
      if (!res) return null
      if (res.status === 404) return { ok: true, d: null, at: 0 }
      if (res.status !== 200 || !res.data) return { ok: false }
      return { ok: true, d: clean(res.data.data), at: Number(res.data.at) || 0 }
    }
    // Copie commencée pendant que le serveur ne répondait pas : ses réglages gagnent, les autres viennent du serveur.
    const blend = (theirs, mine) => lay(theirs, mine, leaves(mine).keys())
    const here = (tag, slug) => ctx.slug() === slug && who() === tag && ctx.lead()

    function tell(tag, slug, rec, flags) {
      if (!here(tag, slug)) return
      ctx.send(Object.assign({ slug, d: rec ? rec.d : null, o: owner(tag) }, rec ? { at: rec.at } : {}, flags))
    }
    // La réponse du serveur face à la copie du téléphone ; rend la fiche à montrer si elle change.
    function weigh(tag, slug, got) {
      const mine = get(tag, slug)
      heard.add(tag + '|' + slug)
      if (got.d && mine && mine.part) {
        const rec = { d: blend(got.d, mine.d), at: Math.max(mine.at, got.at + 1) }
        set(tag, slug, rec)
        plan(slug)
        return rec
      }
      if (got.d && (!mine || got.at > mine.at)) {
        const rec = { d: got.d, at: got.at }
        set(tag, slug, rec)
        return rec
      }
      if (mine && mine.part) set(tag, slug, { d: mine.d, at: mine.at })
      if (mine && mine.at > got.at) plan(slug)
      return null
    }

    // À chaque arrivée dans la salle, jeu choisi, rôle d'hôte reçu ou compte changé. La copie du téléphone part aussitôt,
    // sans attendre le serveur ; une version plus récente de celui-ci la suit.
    async function sync(force) {
      const slug = ctx.slug()
      if (!slug || !ctx.lead()) { stamp = ''; return }
      const tag = who()
      const now = tag + '|' + slug + (away() ? '|parti' : '')
      if (!force && stamp === now) return
      stamp = now
      const my = ++turn
      const own = get(tag, slug)
      if (own) tell(tag, slug, own)
      const got = await read(tag, slug)
      if (got && got.ok) {
        const rec = weigh(tag, slug, got)
        if (my !== turn) return
        if (rec) return tell(tag, slug, rec, { more: true })
      } else if (!got) heard.add(tag + '|' + slug)
      if (my !== turn || own) return
      // Rien pour ce compte : on le dit, même si un autre compte de ce téléphone a réglé ce jeu.
      const mine = get(tag, slug)
      tell(tag, slug, mine, !mine && got && !got.ok ? { un: true } : {})
    }

    // Réglages rendus par l'écran après un geste : copie du téléphone d'abord, accusé, puis le serveur, gestes groupés.
    function onHost(m) {
      const slug = m && typeof m.slug === 'string' ? m.slug : ''
      const d = clean(m && m.d)
      if (slug && m.d === null && slug === ctx.slug()) return void sync(true)
      if (!slug || !d) return
      const tag = who()
      // Fiche partie de l'écran pour le compte d'avant, arrivée après le changement de compte : elle n'est pas à celui-ci.
      if (typeof m.o === 'string' && m.o !== owner(tag)) return
      const was = get(tag, slug)
      // Une redite de l'écran (accusé perdu) ne rajeunit pas la copie.
      if (!was || text(was.d) !== text(d)) {
        const part = was ? was.part : !heard.has(tag + '|' + slug)
        set(tag, slug, { d, at: Math.max(Date.now(), (was ? was.at : 0) + 1), part })
        plan(slug)
      }
      ctx.send({ slug, ack: m.n })
    }

    function plan(slug, tries, ms) {
      const old = due.get(slug)
      if (old) ctx.cancel(old.id)
      const job = { tries: tries || 0 }
      job.id = ctx.later(() => { due.delete(slug); run(slug, job.tries) }, ms || PUT_MS)
      due.set(slug, job)
    }
    // Un enregistrement à la fois : deux gestes rapprochés n'arrivent jamais dans le désordre.
    const run = (slug, tries) => { chain = chain.then(() => save(slug, tries)).catch(() => {}) }
    async function save(slug, tries) {
      const tag = who()
      const again = () => { if (!due.has(slug) && tries < RETRY_MS.length) plan(slug, tries + 1, RETRY_MS[tries]) }
      let rec = get(tag, slug)
      if (!rec) return
      if (rec.part) {
        const got = await read(tag, slug)
        if (got && !got.ok) return again()
        const more = got ? weigh(tag, slug, got) : null
        if (more) tell(tag, slug, more, { more: true })
        rec = get(tag, slug)
      }
      const res = await ask(tag, 'PUT', slug, { data: rec.d, at: rec.at }, true)
      // 404 : jeu non publié ou serveur d'avant ; 400, 401 : rien à refaire. Dans tous les cas la copie du téléphone reste.
      if (!res) return
      if (res.status === 0 || res.status === 429 || res.status >= 500) return again()
      const r = res.data
      // Horloge de ce téléphone en avance : sa copie prend l'heure du serveur, sinon elle passerait pour plus récente
      //   qu'un réglage fait ensuite sur un autre appareil.
      if (res.status === 200 && r && r.old !== true && Number(r.at) > 0 && Number(r.at) < rec.at) {
        const now = get(tag, slug)
        if (now && now.at === rec.at) set(tag, slug, { d: now.d, at: Number(r.at), part: now.part })
      }
      if (res.status === 200 && r && r.old === true && clean(r.data)) {
        const now = get(tag, slug)
        const srv = { d: clean(r.data), at: Number(r.at) || rec.at }
        if (now && now.at > srv.at) return
        set(tag, slug, srv)
        tell(tag, slug, srv, { more: true })
      }
    }
    // Page cachée ou quittée : ce qui attendait part tout de suite.
    function flush() {
      for (const [slug, job] of [...due]) { ctx.cancel(job.id); due.delete(slug); run(slug, job.tries) }
    }

    // DEPRECATED 2026-12 (2.14.0, D-422) : copies du téléphone versées au compte qui se connecte. Deux comptes, chacun ses
    // réglages : la manette ne l'appelle plus ; gardé jusqu'à l'accord du propriétaire pour le retirer.
    function adopt(from, to) {
      const v = all()
      const a = v[from]
      if (from === to || !a || !a.g) return
      const b = rowOf(v, to)
      for (const [slug, x] of Object.entries(a.g)) if (!b.g[slug] || Number(b.g[slug].at) < Number(x.at)) b.g[slug] = x
      delete v[from]
      keep(v)
    }
    // « Effacer mes sauvegardes », appelé avant l'oubli du jeton : les copies de ce compte, pas celles d'un autre.
    function forget() {
      const v = all()
      for (const t of [who(), ctx.tag()]) delete v[t]
      put(v)
      setLeft('')
      stamp = ''
      for (const job of due.values()) ctx.cancel(job.id)
      due.clear()
    }
    // Compte Google déconnecté par le serveur ; `leave` : déconnexion voulue, le téléphone n'est plus à personne.
    const hold = (tag) => { if (/^c:/.test(tag)) setLeft(tag) }
    const leave = () => setLeft('')

    return { sync, onHost, flush, adopt, forget, hold, leave, settled: () => chain, get }
  }

  root.ArcadianPrefs = Object.freeze({ CHARS, clean, text, moved, lay, host, phone })
})(globalThis)
