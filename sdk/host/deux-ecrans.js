/* Un compte, deux écrans : le côté des écrans (2.14.0, D-409, SPEC §63, PROTOCOL §90).
   Rôle : montrer sur l'ordinateur ce que le téléphone du même compte ouvre pour le lire, et le fermer avec lui. Sert à
     l'écran du groupe et à l'écran qui regarde (R de shell.js) ; le dessin est celui d'ArcadianPanels (panels.js).
   Contrat : script classique attaché à globalThis.ArcadianScreens : create(env) ->
     { on(msg, tell), sync(), shut(), pause(d), key(e), fits(), open, destroy() }.
     on(msg, tell) : message `pan` du relais ; tell(on, no) : ouvert par l'écran lui-même (QR code de l'hôte, D-443), la
     réponse lui revient au lieu de partir au relais ; fits() : une place existe à cet instant ; sync() : contenu relu et place revue (réglage changé, pause, reprise, fenêtre) ;
     shut() : tout fermer sans rien dire (étape, phase, jeu, lien coupé : le téléphone ferme de son côté) ;
     pause(d) : panneau de pause d'un écran qui regarde, null l'enlève ; key(e) : vrai si la touche est prise.
   env : { root, far, canvas(), screen(), covered(), send(msg), art(clé), data(k, a, msg), native(k, a, onclose, host) }
     far : écran qui regarde, donc un ordinateur personnel ; covered() : vrai quand une manche se joue à cet instant ;
     data : { title, data } ou null ; native : fenêtre que l'écran a déjà (chances, joueurs), { close(), sync()? }, ou null ;
       host() rend le calque où la poser.
   Invariants : jamais une pause posée par un panneau, jamais un panneau sur le terrain des autres (écran du groupe, en
     manche : en marge ou refusé) ; `no: true` rend l'affichage au téléphone, qui montre alors tout lui-même.
   Testé par : scripts/test-deux-ecrans-pages.js (jsdom) ; à l'œil : recette RC-84. */
(function () {
  'use strict'

  // Sous 300 px, une ligne de légende ne tient pas sans se couper à chaque mot.
  const MARGIN_MIN = 300
  const MARGIN_MAX = 560
  const [W, H] = [1920, 1080]

  function create(env) {
    const win = env.root.ownerDocument.defaultView
    const doc = env.root.ownerDocument
    let cur = null
    let far = null
    const lib = () => globalThis.ArcadianPanels

    // Hors de la toile : l'écran qui regarde (toile inerte) et la marge d'une manche (toile cachée).
    function layer(kind) {
      const el = doc.createElement('div')
      el.className = 'host-pans host-pans--' + kind
      const stage = doc.createElement('div')
      stage.className = 'host-pans__stage'
      el.append(stage)
      env.root.append(el)
      return { el, stage }
    }
    // Même échelle que la toile de l'écran du groupe : un panneau y a la même allure à toute taille de fenêtre.
    function fit(l) {
      const [w, h] = [win.innerWidth, win.innerHeight]
      const k = Math.min(w / W, h / H)
      if (!(k > 0)) return
      l.stage.style.transform = 'translate(' + ((w - W * k) / 2).toFixed(1) + 'px, ' + ((h - H * k) / 2).toFixed(1) + 'px) scale(' + k.toFixed(5) + ')'
    }

    // Bande libre à gauche ou à droite de l'image du jeu, ou null.
    function margin() {
      const box = env.screen()
      const r = box ? box.getBoundingClientRect() : null
      if (!r || !(r.width > 0)) return null
      const right = win.innerWidth - r.right
      const side = right >= r.left ? 'right' : 'left'
      const free = Math.max(right, r.left)
      return free >= MARGIN_MIN ? { side, width: Math.min(MARGIN_MAX, Math.floor(free)) } : null
    }
    const placeNow = () => (env.far || !env.covered() ? 'grand' : margin() ? 'marge' : '')

    const reply = (p, on, no) => p.tell ? p.tell(on, Boolean(no)) : env.send(Object.assign({ t: 'pan', k: p.k, on, n: p.n }, no ? { no: true } : null))

    function dropLayer(p) {
      if (p.layer) p.layer.el.remove()
      p.layer = null
    }
    function shut() {
      const p = cur
      cur = null
      if (!p) return
      if (p.win) p.win.close(true)
      dropLayer(p)
    }
    // Fermé ici, d'un geste : le téléphone ferme aussi. Une fenêtre d'avant rappelle sans qu'on le demande : seule compte
    // celle qui est encore ouverte.
    function closed(p) {
      if (cur !== p) return
      cur = null
      dropLayer(p)
      reply(p, false)
    }

    function hostFor(p, place) {
      dropLayer(p)
      if (place === 'grand' && !env.far) return env.canvas()
      p.layer = layer(place)
      if (place === 'grand') fit(p.layer)
      else {
        const m = margin()
        p.layer.el.dataset.side = m.side
        p.layer.el.style.setProperty('--panel-w', m.width + 'px')
      }
      return p.layer.stage
    }

    function on(msg, tell) {
      const P = lib()
      const m = P ? P.clean(msg) : null
      if (!m) return
      if (!m.on) { if (cur && !cur.tell && cur.k === m.k && cur.n === m.n) shut(); return }
      // NOTE 2026-12-25 (2.14.2) : le QR code de l'hôte (tell) reste : un arrivant le scanne. Remplacé par l'aide d'un autre,
      //   il disparaissait et la partie restait figée derrière rien. Ce qu'on lit reste alors au téléphone.
      if (!tell && cur && cur.tell) return env.send({ t: 'pan', k: m.k, on: false, n: m.n, no: true })
      const old = cur
      shut()
      if (tell && old) reply(old, false, true)
      const p = { k: m.k, a: m.a, n: m.n, msg, tell, win: null, layer: null, place: '', sig: '' }
      const place = placeNow()
      const own = place === 'grand' && env.native ? env.native(p.k, p.a, () => closed(p), () => hostFor(p, place)) : null
      if (own) p.win = own
      else {
        const got = place ? env.data(p.k, p.a, msg) : null
        if (!got) return reply(p, false, true)
        p.sig = JSON.stringify(got)
        const typing = doc.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName)
        p.win = P.open(hostFor(p, place), { k: p.k, title: got.title, data: got.data, artUrl: env.art, place,
          // Sur l'écran d'un joueur, le clavier joue ; en marge, il est à la partie ; une saisie en cours garde le sien.
          focus: !env.far && place === 'grand' && !typing, onclose: () => closed(p) })
      }
      p.place = place
      p.own = Boolean(own)
      cur = p
      if (p.a === 'objets' && p.win.el) {
        const part = p.win.el.querySelector('[data-part="objets"]')
        if (part && typeof part.scrollIntoView === 'function') part.scrollIntoView({ block: 'start' })
      }
      reply(p, true)
    }

    function sync() {
      if (far && far.layer) fit(far.layer)
      const p = cur
      if (!p) return
      if (p.own) {
        if (p.layer) fit(p.layer)
        if (p.win.sync) p.win.sync()
        return
      }
      const place = placeNow()
      // Plus de place pour lui (la partie reprend) : il retourne au téléphone, il ne disparaît pas.
      const got = place ? env.data(p.k, p.a, p.msg) : null
      if (!got) { shut(); return reply(p, false, true) }
      const sig = JSON.stringify(got)
      if (sig !== p.sig) { p.sig = sig; p.win.update(got.data) }
      if (place !== p.place) {
        p.place = place
        const was = p.layer
        p.layer = null
        hostFor(p, place).append(p.win.el)
        if (was) was.el.remove()
        p.win.move(place)
      } else if (p.layer && place === 'grand') fit(p.layer)
      else if (p.layer) p.layer.el.style.setProperty('--panel-w', margin().width + 'px')
    }

    // Écran qui regarde : la pause du groupe, sans bouton ; les droits ne changent pas.
    function pause(d) {
      const P = lib()
      const sig = d ? JSON.stringify(d) : ''
      if (far && far.sig === sig) return
      if (!d || !P) {
        if (far) { far.win.close(true); far.layer.el.remove(); far = null }
        return
      }
      if (far) { far.sig = sig; far.win.update(d); return }
      const l = layer('pause')
      fit(l)
      far = { sig, layer: l, win: P.open(l.stage, { k: 'pause', data: d, artUrl: env.art, place: 'grand', focus: false }) }
    }

    function key(e) {
      if (!cur || e.ctrlKey || e.altKey || e.metaKey) return false
      if (e.code === 'Escape') {
        if (!e.repeat) { const p = cur; if (p.win) p.win.close(); closed(p) }
        return true
      }
      // Sur l'écran commun, personne n'a la souris en main : les flèches font défiler un panneau plus long que la toile.
      const step = { ArrowDown: 0.4, PageDown: 0.9, ArrowUp: -0.4, PageUp: -0.9 }[e.code]
      const body = step && cur.win.el && cur.win.el.contains(doc.activeElement) ? cur.win.el.querySelector('.panel__body') : null
      if (!body) return false
      body.scrollTop += step * body.clientHeight
      return true
    }

    win.addEventListener('resize', sync)
    return { on, sync, shut, pause, key, fits: () => Boolean(placeNow()), get open() { return cur ? cur.k : '' }, get told() { return Boolean(cur && cur.tell) },
      destroy() { win.removeEventListener('resize', sync); shut(); pause(null) } }
  }

  globalThis.ArcadianScreens = { create, MARGIN_MIN }
})()
