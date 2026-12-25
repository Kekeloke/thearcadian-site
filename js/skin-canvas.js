/*
   Rôle : dessine un Skin (sdk/kernel/skins.js, ArcadianSkins) sur un canvas du site, fixe ou animé.
   Contrat : window.ArcadianSkinCanvas = {
     paint(canvas, { skin, color, t, pose, walk, place })   une image ; skin = id ou rang, color = 0 à 9, sinon celle par
       défaut du Skin (LIST[].ref) ;
     live(canvas, lire)   anime le canvas tant qu'il est à l'écran ; lire() rend les options de paint ; rend { stop } ;
     ready()              vrai si la bibliothèque est chargée }.
   NOTE 2026-12 (2.14.0, contrat des Skins §3 et §8) : la bibliothèque dessine par les primitives `g` d'un jeu plat (SPEC
     §6.1). La page du compte ne charge pas le noyau (plus de 900 Ko pour un dessin) : ce `g`-ci en reprend les seules
     formes, mêmes arguments et mêmes contours. Une primitive que la bibliothèque prendrait en plus s'ajoute ici ;
     test-skins-compte.js dessine les 24 Skins et refuse un appel inconnu.
   Invariants : aucune image à charger, donc rien à attendre ni à perdre ; sous prefers-reduced-motion, une image fixe ;
     hors de l'écran ou onglet caché, rien ne se dessine.
*/
(() => {
  const TAU = Math.PI * 2
  // 30 images par seconde suffisent à une respiration et laissent la main au doigt sur un petit téléphone.
  const FRAME_MS = 1000 / 30
  // Boîte d'un Skin, en cases (contrat §4) : pieds à + 0,42 et ombre dessous, sommet à - 0,64, ± 0,55 ; un peu d'air autour.
  const BOX = 1.26
  const CENTER_Y = 0.7
  // Un instant où tout le monde a les yeux ouverts : l'image fixe ne doit pas tomber sur un clignement.
  const STILL_T = 1.1
  const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
  const skins = () => window.ArcadianSkins
  const ready = () => Boolean(skins() && Array.isArray(skins().LIST) && typeof skins().draw === 'function')

  function pen(c) {
    const fill = (color) => { c.fillStyle = color; c.fill() }
    const stroke = (color, width) => {
      c.strokeStyle = color
      c.lineWidth = width === undefined ? 1 : width
      c.lineCap = c.lineJoin = 'round'
      c.stroke()
    }
    const trace = (pts, closed) => {
      c.beginPath()
      pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
      if (closed) c.closePath()
    }
    const box = (x, y, w, h, r) => {
      const k = Math.max(0, Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2))
      c.beginPath()
      if (k > 0) c.roundRect(x, y, w, h, k)
      else c.rect(x, y, w, h)
    }
    return {
      rect(x, y, w, h, color, r) { box(x, y, w, h, r); fill(color) },
      // Contour posé à l'intérieur de la boîte, comme g.frame du noyau.
      frame(x, y, w, h, color, width = 1, r = 0) { box(x + width / 2, y + width / 2, w - width, h - width, r - width / 2); stroke(color, width) },
      circle(x, y, r, color) { if (r > 0) { c.beginPath(); c.arc(x, y, r, 0, TAU); fill(color) } },
      ring(x, y, r, color, width) { if (r > 0) { c.beginPath(); c.arc(x, y, r, 0, TAU); stroke(color, width) } },
      ellipse(x, y, rx, ry, color) { if (rx && ry) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, TAU); fill(color) } },
      line(x1, y1, x2, y2, color, width) { trace([[x1, y1], [x2, y2]]); stroke(color, width) },
      path(points, color, width, closed) { trace(points, closed); stroke(color, width) },
      poly(points, color) { trace(points, true); fill(color) },
      arc(x, y, r, from, to, color, width) { c.beginPath(); c.arc(x, y, Math.abs(r), from, to, to < from); stroke(color, width) },
      pie(x, y, r, from, to, color) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, from, to, to < from); c.closePath(); fill(color) },
      alpha(v) { c.globalAlpha = Math.max(0, Math.min(1, v)) },
      // Le halo d'un jeu n'a pas sa place sur le site, où la lumière reste aux tubes (charte).
      glow() {},
      push() { c.save() },
      pop() { c.restore() },
      translate(x, y) { c.translate(x, y) },
      rotate(angle) { c.rotate(angle) },
      scale(sx, sy) { c.scale(sx, sy === undefined ? sx : sy) },
    }
  }

  function paint(canvas, o) {
    const lib = skins()
    const c = canvas && ready() ? canvas.getContext('2d') : null
    if (!c) return false
    const shape = Number.isInteger(o.skin) ? o.skin : lib.indexOf(o.skin)
    const rank = lib.LIST[shape] ? shape : 0
    const tint = lib.COLORS[o.color] || lib.COLORS[lib.LIST[rank].ref]
    const size = canvas.width
    const u = size / BOX
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalAlpha = 1
    c.clearRect(0, 0, size, canvas.height)
    const a = { t: o.t === undefined ? STILL_T : o.t, motion: reduced.matches ? 0 : 1 }
    const opts = { place: rank, dir: 2, walk: o.walk || 0, seed: 0, colorB: tint.b || null }
    if (o.pose) opts.pose = o.pose
    lib.draw(pen(c), a, size / 2, u * CENTER_Y, u, tint.a, opts)
    return true
  }

  /* ---------- Animation : une seule boucle pour toute la page ---------- */
  const alive = new Set()
  let raf = 0
  let last = 0

  function frame(now) {
    raf = 0
    if (now - last >= FRAME_MS - 2) {
      last = now
      for (const item of alive) if (item.seen) draw(item, now)
    }
    wake()
  }
  function draw(item, now) {
    const t = reduced.matches ? STILL_T : STILL_T + now / 1000
    paint(item.canvas, Object.assign({ t }, item.read(t)))
  }
  function wake() {
    if (raf || reduced.matches || document.hidden) return
    for (const item of alive) if (item.seen) { raf = window.requestAnimationFrame(frame); return }
  }

  const eye = typeof window.IntersectionObserver === 'function' ? new window.IntersectionObserver((entries) => {
    for (const entry of entries) for (const item of alive) if (item.canvas === entry.target) item.seen = entry.isIntersecting
    wake()
  }) : null

  function live(canvas, read) {
    const item = { canvas, read, seen: !eye }
    alive.add(item)
    if (eye) eye.observe(canvas)
    draw(item, 0)
    wake()
    return {
      // Un choix se voit tout de suite, même sans animation.
      redraw() { draw(item, last) },
      stop() { alive.delete(item); if (eye) eye.unobserve(canvas) },
    }
  }

  document.addEventListener('visibilitychange', wake)
  window.ArcadianSkinCanvas = { paint, live, ready }
})()
