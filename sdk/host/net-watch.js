/*
 * Rôle : ce que l'écran sait de sa propre latence (PROTOCOL §82), pour le relevé ?net=1 et pour les conseils de trois mots.
 * Contrat : globalThis.ArcadianNetWatch = { meter(), delay(parts), tips(io) }.
 *   meter() → { hud(frame, img, t), stop(), read() } : images et pas par seconde, tirés des messages hud du cadre, donc
 *     sans une image d'animation de plus dans la page. read() = { ips, pps, steady, playedMs, slowMs } ou null.
 *   delay({ direct, rtt, padRtt, relayRtt, ips }) → { net, wait, image, total } en ms, ou null sans mesure du réseau.
 *   tips({ say, battery, screen, ua }) → { look(state) } : dit au plus un conseil à la fois, chacun une fois par page.
 * Invariants : rien ne part de cette page, rien n'est gardé, aucune donnée d'un joueur ; un conseil ne paraît que si son
 *   problème a été mesuré, et jamais pendant qu'on joue. Le retard propre du téléviseur ne se mesure pas d'une page :
 *   `total` s'arrête à l'image remise à l'écran, et le relevé le dit.
 * Testé par : scripts/test-latence-releve.js.
 */
;(function (root) {
  'use strict'

  // Fenêtre de lecture : vingt messages hud, soit cinq secondes de manche.
  const KEEP = 20
  // Au-delà de ce trou entre deux hud, la manche était en pause ou la page cachée : la mesure repart.
  const GAP_MS = 1000
  // Sous ce rythme, l'écran perd au moins une image sur quatre ; il faut SLOW_AFTER_MS de manche à ce rythme pour parler.
  const SLOW_IPS = 45
  const SLOW_AFTER_MS = 8000
  const STEP_MS = 1000 / 60
  // Écart admis d'une seconde à l'autre pour un écran réglé à sa cadence. Un ordinateur saccadé, à 50 images de moyenne,
  // passait pour un téléviseur 6 fois sur 300 avec un écart de 3, et 2 fois avec celui-ci (test-latence-releve.js).
  const STEADY_SPREAD = 2

  function meter() {
    let list = []
    let playedMs = 0
    let slowMs = 0
    const rate = (a, b, key) => ((b[key] - a[key]) * 1000) / (b.t - a.t)
    return {
      hud(frame, img, t) {
        if (!Number.isInteger(frame) || !Number.isInteger(img) || !Number.isFinite(t)) return
        const last = list[list.length - 1]
        if (last && (t - last.t > GAP_MS || t <= last.t || img < last.img || frame < last.frame)) list = []
        list.push({ frame, img, t })
        if (list.length > KEEP) list.shift()
        if (list.length < 2) return
        const prev = list[list.length - 2]
        playedMs += t - prev.t
        if (list.length >= 5 && rate(list[list.length - 5], list[list.length - 1], 'img') < SLOW_IPS) slowMs += t - prev.t
      },
      stop() { list = [] },
      // Conseil de lenteur donné : la suite se juge sur ce qui vient, pas sur les minutes d'avant le geste du joueur.
      forgetSlow() { playedMs = 0; slowMs = 0 },
      read() {
        if (list.length < 5) return null
        const first = list[0]
        const last = list[list.length - 1]
        const parts = []
        for (let i = 4; i < list.length; i += 4) parts.push(rate(list[i - 4], list[i], 'img'))
        const ips = rate(first, last, 'img')
        return { ips, pps: rate(first, last, 'frame'), steady: parts.length >= 3 && Math.max(...parts) - Math.min(...parts) < STEADY_SPREAD, playedMs, slowMs }
      },
      get slowMs() { return slowMs },
      get playedMs() { return playedMs },
    }
  }

  /*
   * Du téléphone à l'image : la moitié de l'aller-retour (canal direct, ou téléphone → relais → écran), l'attente du pas
   * suivant (la moitié d'une image en moyenne) et l'image elle-même, dessin et remise à l'écran compris.
   */
  function delay(p) {
    const ok = (v) => Number.isFinite(v) && v >= 0
    const net = p.direct && ok(p.rtt) ? p.rtt / 2 : !p.direct && ok(p.padRtt) && ok(p.relayRtt) ? (p.padRtt + p.relayRtt) / 2 : null
    if (net === null) return null
    const image = ok(p.ips) && p.ips >= 5 ? Math.max(STEP_MS, 1000 / p.ips) : STEP_MS
    return { net, wait: image / 2, image, total: net + image * 1.5 }
  }

  const TV_UA = /SMART-?TV|SmartTV|Tizen|Web0S|webOS\.TV|BRAVIA|AFT[A-Z]|GoogleTV|Android TV|CrKey|HbbTV/i
  // Trois mots, à l'impératif quand il y a un geste à faire. L'ordre est celui du gain attendu.
  const TIPS = {
    hidden: 'Garde cette page devant',
    battery: 'Branche l’ordinateur',
    tv: 'Télé : mode Jeu',
    busy: 'Ferme les autres onglets',
  }

  /*
   * Une page ne sait pas qu'elle est sur un téléviseur ; deux signes le disent assez : son navigateur se nomme, ou l'image
   * bat à 50 par seconde pile, cadence qu'aucun moniteur d'ordinateur ne prend de lui-même. Sans signe, aucun conseil :
   * mieux vaut se taire que d'envoyer chercher un réglage qui n'existe pas.
   */
  function looksTv(ua, m) {
    return TV_UA.test(String(ua || '')) || Boolean(m && m.steady && m.ips > 49 && m.ips < 51)
  }

  function tips(io) {
    const said = new Set()
    let onBattery = false
    // Un conseil par pause entre deux manches : dits à une seconde d'écart, ils s'empileraient dans la bulle.
    let resting = false
    if (io && typeof io.battery === 'function') {
      try {
        Promise.resolve(io.battery()).then((b) => {
          if (!b) return
          const read = () => { onBattery = b.charging === false }
          read()
          if (typeof b.addEventListener === 'function') b.addEventListener('chargingchange', read)
        }, () => { /* navigateur sans batterie : pas de conseil */ })
      } catch (err) { /* même chose */ }
    }
    const pick = (s) => {
      if (s.wasHidden) return 'hidden'
      if (!s.between) return null
      const slow = s.meter && s.meter.slowMs >= SLOW_AFTER_MS && s.meter.slowMs > s.meter.playedMs / 4
      // Un conseil déjà dit laisse la place au suivant : resté vrai, il masquait tous ceux d'après.
      const list = [slow && onBattery && 'battery', looksTv(io.ua, s.rate) && 'tv', slow && !onBattery && 'busy']
      return list.find((key) => key && !said.has(key)) || null
    }
    return {
      // state : { between, wasHidden, meter, rate }. Rend la clé dite, ou null.
      look(state) {
        if (!state.between) resting = false
        const key = pick(state)
        if (!key || said.has(key) || (state.between && resting)) return null
        said.add(key)
        if (state.between) resting = true
        if (key === 'battery' || key === 'busy') state.meter.forgetSlow()
        io.say(TIPS[key], key)
        return key
      },
    }
  }

  root.ArcadianNetWatch = Object.freeze({ meter, delay, tips, looksTv, TIPS: Object.freeze(TIPS) })
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianNetWatch
})(typeof globalThis !== 'undefined' ? globalThis : this)
