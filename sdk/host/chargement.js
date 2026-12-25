/* Arcadian — la barre de chargement avance sans à-coups (2.13.3, E40, PROTOCOL §60.2).
 *
 * Rôle : ArcadianLoadGlide.create({ fill, text }) → { set({ real, next, label, stop }) }, chargé par play.html et v.html.
 * Contrat : real, part vraiment faite (0 à 100) ; next, part où finirait l'étape en cours. La barre rejoint real en une
 *   demi-seconde, puis glisse de plus en plus lentement vers next sans l'atteindre : elle ne s'arrête plus à 65 % pour
 *   sauter d'un coup. label(n) rend le texte pour le pourcentage montré ; stop fige la barre où elle est (échec).
 * Invariants : jamais en arrière ; jamais 100 avant la fin ; la part vraie reste dans aria-valuenow, posé par l'appelant.
 *
 * NOTE 2026-12-23 : demande du propriétaire, « même si ce sera un peu fake ». « La largeur ne bouge que sur un fait »
 *   (2.13.2) est DEPRECATED 2026-12 pour l'image seulement. Le mouvement est une animation de transform : le navigateur la
 *   poursuit pendant que la page lit et compile le jeu, là où une minuterie se figerait avec elle.
 */
(function () {
  'use strict'
  const REACH_MS = 500
  const DRIFT_MS = 14000
  const TICK_MS = 120

  function create({ fill, text }) {
    let real = 0
    let next = 0
    let from = 0
    let at = 0
    let label = null
    let stopped = false
    let anim = null
    let timer = 0
    const now = () => performance.now()
    // Part montrée à l'instant : rejoint real, puis dérive vers next (même courbe que l'animation, en ligne brisée).
    function curve(t) {
      if (stopped) return from
      if (t < REACH_MS) return from + (Math.max(from, real) - from) * (t / REACH_MS)
      const base = Math.max(from, real)
      const goal = Math.max(base, Math.min(99, base + (next - base) * 0.92))
      return base + (goal - base) * (1 - Math.exp(-3 * (t - REACH_MS) / DRIFT_MS))
    }
    const shown = () => (real >= 100 && !stopped ? 100 : curve(now() - at))
    const pose = (p) => 'translateX(' + (Math.round(p * 100) / 100 - 100) + '%)'

    function write() {
      if (label) {
        const words = label(Math.floor(shown()))
        if (text.textContent !== words) text.textContent = words
      }
    }

    function move() {
      if (anim) { anim.cancel(); anim = null }
      const end = REACH_MS + DRIFT_MS
      if (stopped || typeof fill.animate !== 'function') return void (fill.style.transform = pose(stopped ? from : Math.max(from, real)))
      const marks = [0, REACH_MS]
      for (let i = 1; i <= 8; i++) marks.push(REACH_MS + DRIFT_MS * i / 8)
      fill.style.transform = pose(curve(end))
      anim = fill.animate(marks.map((t) => ({ transform: pose(curve(t)), offset: t / end })), { duration: end, easing: 'linear' })
    }

    function set(o) {
      const was = at ? shown() : 0
      label = o.label
      const same = o.real === real && o.next === next && Boolean(o.stop) === stopped && at
      if (!same) {
        // Un chargement neuf (real retombé) repart de sa vraie part ; sinon la barre ne recule jamais.
        from = o.fresh ? o.real : was
        real = o.real
        next = o.next
        stopped = Boolean(o.stop)
        at = now()
        move()
      }
      clearInterval(timer)
      timer = o.live ? setInterval(write, TICK_MS) : 0
      write()
    }
    return { set, shown }
  }

  globalThis.ArcadianLoadGlide = { create }
})()
