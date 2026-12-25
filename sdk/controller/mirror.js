/* Arcadian — miroir de l'écran commun sur un téléphone, côté réception.
   Rôle : chargé par web/v.html, que la manette ouvre dans une iframe. Réassemble la synchronisation envoyée en
   morceaux par l'écran hôte, rejoue la manche dans un bac à sable fabriqué comme celui de l'hôte (même
   ArcadianFrame.srcdoc, mêmes sources du noyau et du bac à sable, source du jeu reçu dans la synchronisation),
   lui passe les bandes et redemande une synchronisation quand la lecture a un trou ou diverge.
   Contrat : PROTOCOL.md §9.3 (Réception ; Bac à sable pour begin/restore/start/tape ; Émission pour sync, tape, stop), §3,
     §11.2 (sync porte style et assets, repris dans begin avec cfg.best ; la caméra d'un jeu à monde vient de l'instantané),
     §14.7 (canal 'mir' du lien direct : une copie de chaque bande, en plus de celle du relais).
     manette → v.html  { arcv: 1, t: 'mir', d }  (d : chaîne JSON reçue du relais, telle quelle),
                       { arcv: 1, t: 'mir', d, via: 'dc' }  (même d, reçu par le canal 'mir' : seules ses bandes sont lues),
                       { arcv: 1, t: 'mute', on }, { arcv: 1, t: 'wake' } (v1.10 : toucher de la manette, le son reprend),
                       { arcv: 1, t: 'hold', on }  (2.13.3, §83.1 : la page se tait, ou reprend le son ; passé au cadre),
                       { arcv: 1, t: 'replay', on }  (v1.11, §22.2 : étape bilan de la phase over, ou sa fin)
     v.html → manette  { arcv: 1, t: 'ready' }, { arcv: 1, t: 'need' }, { arcv: 1, t: 'state', state: 'wait'|'live'|'late' }
     v.html → bac à sable  begin (mirror: true, replay: true, pot?, sounds?), sounds, restore, start, tape, mute, replay,
       stop ; en retour ready (meta), begun, need, error, replay (lu nulle part : le miroir n'a rien à en dire).
       Pour pot et sounds : §18 (cfg.pot repris dans begin, mises dans players),
       §18.6 (son d'un jeu officiel : le miroir qui joue à voix haute, sans grand écran, lit lui-même sous
       /assets/audio/<cfg.audio>/ les bruitages, sound.files, que déclare le meta du cadre ; jamais les musiques, que
       le noyau ne joue pas en miroir).
   Invariants : seule la fenêtre parente de même origine pilote le miroir ; bandes et instantanés restent opaques
     (le noyau seul les lit ; d'une bande, v.html ne lit que les entiers from et n, pour trier la file et n'en garder
     qu'une copie quand les deux voies l'apportent) et toute cadence de bande est acceptée (une tous les 1 à 6 pas, la
     bande dit ce qu'elle couvre) ; une bande reçue pendant une synchronisation, ou avant son premier morceau, attend
     en file et n'est jamais perdue (PROTOCOL §14.6 : les bandes passent devant les morceaux), qu'elle vienne du relais
     ou du canal ; une bande du canal est jetée après trop de plantages dans la manche (failed) et entre un stop et la
     bande du relais qui le suit, et ne redemande jamais rien ; une demande need par seconde au plus vers la manette.
     §22.2 (v1.11) : le ralenti se rejoue depuis l'anneau du noyau du cadre, tenu pendant la lecture des bandes ;
     aucun message neuf ne passe sur le fil, ni par le relais ni par le canal.
   Testé par : scripts/test-e2e-mirror.js ; le ralenti du cadre, par scripts/test-mirror.js (Node, faux cadre).

   globalThis.ArcadianMirror
     mount(el) → { destroy() }   monté d'office sur #mirror : web/v.html n'a aucun script en ligne. */
(() => {
  'use strict'

  // 2.14.0 : les Skins puis le noyau, collés en un seul source (PROTOCOL §87) ; frame.js n'en connaît toujours que trois.
  const SOURCES = { kernel: ['/sdk/kernel/skins.js', '/sdk/kernel/kernel.js'], sandbox: ['/sdk/kernel/sandbox.js'] }
  const LOAD_RETRY_MS = 4000
  // Le relais transmet des `d` de 8 000 caractères au plus (PROTOCOL §9.3) : au-delà, le message n'est pas de lui.
  const MAX_MESSAGE_CHARS = 8000
  // Un texte de synchronisation porte le source du jeu, la configuration, l'instantané et les images (PROTOCOL
  // §11.2) : huit images de 200 Ko en font environ 310 morceaux. Borne large mais finie.
  const MAX_SYNC_PARTS = 1200
  // NOTE 2026-11 : 1 800 et non plus 600, l'hôte pouvant émettre une bande tous les 2 pas (PROTOCOL §14.6) : une
  // minute de jeu à cette cadence. Au-delà, les plus anciennes sont jetées et la synchronisation attendue a un trou.
  const MAX_QUEUED_TAPES = 1800
  // NOTE 2026-11 : délai compté depuis le dernier morceau reçu, pas depuis le premier : l'hôte cadence l'envoi
  // (120 messages par seconde), une synchronisation avec images s'étale donc sur plusieurs secondes.
  const SYNC_TIMEOUT_MS = 10000
  const FRAME_TIMEOUT_MS = 12000
  const NEED_EVERY_MS = 1000
  // Un jeu qui plante dans le miroir n'est pas relancé sans fin : au-delà, l'écran de la partie reste la seule vue.
  const MAX_CRASHES_PER_ROUND = 3
  /*
   * NOTE 2026-12 (2.13.3, E25, §9.3) : sur un téléphone, le miroir se dessine sur 1 280 × 720 points au plus (noyau, s.cap),
   * au lieu de 1 920 × 1 080 ; le navigateur l'agrandit, à 250 points par pouce ou plus. Le téléphone rejoue la partie, la
   * dessine et tient la manette à la fois : moins de points à remplir, c'est une image plus tôt. Un ordinateur (écran
   * distant) garde la définition de l'hôte. Téléphone : un doigt pour pointeur, petit côté sous 600 points CSS.
   */
  const PHONE_PIXELS = 1280 * 720
  function mirrorPixels() {
    try {
      const small = Math.min(window.screen.width, window.screen.height) < 600
      return small && window.matchMedia('(pointer: coarse)').matches ? PHONE_PIXELS : 0
    } catch { return 0 }
  }

  const TEXTS = {
    loading: 'Chargement du miroir…',
    wait: 'En attente de la manche',
    late: 'Synchro…',
    failed: 'Le miroir n’a pas pu être chargé. Nouvel essai dans un instant.',
    crashed: 'Le miroir s’est arrêté. Le jeu continue sur l’écran de la partie.',
    left: 'Miroir arrêté par sécurité : ce jeu a voulu ouvrir une autre page.',
  }

  /*
   * 2.13.2 (VAGUE-2 §23, PROTOCOL §60.2) : barre de chargement à vraies étapes, sans illustrations. Cette page n'exécute
   * pas le noyau : étapes, libellés et poids recopiés d'ArcadianKernel.LOAD, et barOf de loadBar ; les deux copies sont
   * comparées à l'original par scripts/test-chargement.js (partie A). Un réglage se fait dans kernel.js, puis ici.
   */
  const LOAD_STEPS = [{ id: 'code', label: 'Code du jeu', weight: 60, parts: { kernel: 41, sandbox: 3, game: 56 } }, { id: 'cadre', label: 'Démarrage du jeu', weight: 25 }, { id: 'sons', label: 'Sons', weight: 10 }]
  const LOAD_WORDS = { READY: 'Prêt à jouer', FAILED: 'échec', HIDE_MS: 1000 }
  function barOf(parts, fail) {
    const p = parts && typeof parts === 'object' ? parts : {}
    const part = (v) => {
      if (!Array.isArray(v) || v.length < 2 || !(Number(v[1]) > 0) || !Number.isFinite(Number(v[1]))) return null
      const total = Number(v[1])
      const done = Math.max(0, Math.min(total, Number(v[0]) || 0))
      return { done, total, f: done / total }
    }
    let sum = 0, got = 0, first = null, cadre = null
    for (const st of LOAD_STEPS) {
      const pr = part(p[st.id])
      if (!pr) continue
      sum += st.weight
      got += st.weight * pr.f
      if (st.id === 'cadre') cadre = pr
      if (pr.f < 1 && !first) first = { step: st, part: pr }
    }
    const done = first === null
    const pct = done ? 100 : Math.max(0, Math.min(99, Math.floor(100 * got / sum)))
    const ready = done || Boolean(cadre && cadre.f >= 1)
    const bad = fail && typeof fail === 'object' ? LOAD_STEPS.find((s) => s.id === fail.step) || null : null
    const text = bad ? bad.label + ' : ' + (typeof fail.why === 'string' && fail.why ? fail.why : LOAD_WORDS.FAILED)
      : done ? LOAD_WORDS.READY
        : ready ? LOAD_WORDS.READY + ' · ' + first.step.label.toLowerCase() + ' ' + Math.floor(first.part.done) + ' sur ' + Math.floor(first.part.total)
          : first.step.label + ' · ' + pct + '\u00a0%'
    return { pct, step: bad ? bad.id : first ? first.step.id : null, label: bad ? bad.label : first ? first.step.label : LOAD_WORDS.READY,
      text, done: done && !bad, ready: ready && !bad, failed: Boolean(bad) }
  }

  const isPartIndex = (i, n) => Number.isInteger(i) && i >= 0 && i <= n
  // NOTE 2026-11 (§14.7) : une bande peut arriver deux fois, par le relais et par le canal 'mir', avec le même d au
  // caractère près. Le couple (from, n) suffit à la reconnaître ; une bande qui ne le porte pas reste sans clé et le
  // noyau la jugera seul.
  const fromOf = (tape) => (tape && typeof tape === 'object' && Number.isInteger(tape.from) ? tape.from : null)
  const tapeKey = (tape) => (fromOf(tape) !== null && Number.isInteger(tape.n) ? tape.from + '/' + tape.n : '')
  // Tri stable par from, une bande sans from entier à la fin. Le canal devance le relais : sans ce tri, une copie du
  // relais arrivée après les bandes directes suivantes laisserait un trou au rejeu, et chaque arrivée de spectateur
  // finirait par une demande need.
  function byFrom(a, b) {
    const x = fromOf(a)
    const y = fromOf(b)
    if (x === y) return 0
    if (x === null) return 1
    if (y === null) return -1
    return x - y
  }
  const validSync = (x) => Boolean(x && typeof x === 'object' && typeof x.code === 'string' && x.code.trim()
    && x.cfg && typeof x.cfg === 'object' && Array.isArray(x.cfg.players) && x.snap !== undefined && x.snap !== null)
  // Images du texte de synchronisation (cfg.assets accepté aussi) : le bac à sable les vérifie et les décode.
  const assetsOf = (sync) => {
    const assets = sync.assets !== undefined ? sync.assets : sync.cfg.assets
    return assets && typeof assets === 'object' && !Array.isArray(assets) ? assets : {}
  }

  /*
   * v1.8 (PROTOCOL §18.6) : son propre d'un jeu officiel. NOTE 2026-11 (relecture-14, n°5) : le miroir ne passait aucun
   * fichier à son cadre ; sans grand écran, où il joue à voix haute, le noyau y jouait alors les sons communs d'Arcadian
   * pour les noms que le jeu donne en fichier. Il les lit donc lui-même, comme l'écran hôte (loadSound et frameSounds de
   * shell.js), mais les bruitages seulement (sound.files). NOTE 2026-11 (contre-relecture 10) : le noyau ne joue
   * aucune musique en miroir (cfg.mirror, kernel.js) ; lire celles de la manche coûtait à chaque téléphone 3,5 Mo
   * téléchargés puis décodés pour Boom Royal, pour rien.
   * Le dossier vient de cfg.audio, que l'hôte n'écrit que pour un jeu officiel qui déclare sound.
   */
  const AUDIO_ROOT = '/assets/audio/'
  // Même forme qu'au serveur (SLUG_RE de server/api/games.js) et qu'à l'hôte (AUDIO_SLUG) : le slug entre dans une adresse.
  const AUDIO_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
  const AUDIO_SLUG_CHARS = 64
  // NOTE 2026-11 : bornes de H7 recopiées d'ArcadianKernel.SOUND (kernel.js), que cette page n'exécute pas (elle n'en
  // lit que le texte). Le bac à sable les réapplique avec son propre noyau (decodeSounds) : une copie périmée ici ne lui
  // ferait jamais accepter plus, seulement lire un fichier de moins ou de trop.
  const SOUND_FILE = /^[a-z0-9][a-z0-9-]{0,47}\.mp3$/
  // NOTE 2026-12 (2.13.1, S25, AU-14, SPEC H7 amendée) : 48 noms de sons au plus (32 avant, DEPRECATED 2026-12). Seule
  //   source : ArcadianKernel.SOUND.NAMES, lu si le noyau est chargé sur la page ; sinon cette copie, tenue égale par
  //   scripts/test-sdk.js. À 32, la manette sans grand écran ne lisait pas les derniers fichiers d'un jeu de 33 à 48 sons.
  const SOUND_NAMES = kernelSoundNames(48)
  function kernelSoundNames(copy) {
    const k = globalThis.ArcadianKernel
    const n = k && k.SOUND && k.SOUND.NAMES
    return Number.isInteger(n) && n >= 1 && n <= 256 ? n : copy
  }
  const SFX_BYTES = 400000
  const MUSIC_BYTES = 3000000
  const GAME_BYTES = 12000000
  // begin attend les bruitages ce temps au plus (le cadre attend ensuite leur décodage, 2,5 s au plus) ; les retardataires
  // et les bruitages au plafond d'une musique suivent par { t: 'sounds' }. Les bandes reçues entre-temps attendent en file.
  const SOUND_WAIT_MS = 2500

  const isPlain = (o) => Boolean(o && typeof o === 'object' && !Array.isArray(o))
  // Dossier des sons dans cfg (comme dans begin) ou à côté de cfg, comme style et assets.
  const audioOf = (sync) => {
    const slug = sync.audio !== undefined ? sync.audio : sync.cfg.audio
    return typeof slug === 'string' && slug.length <= AUDIO_SLUG_CHARS && AUDIO_SLUG.test(slug) ? slug : null
  }

  // Bruitages que le cadre joue (sound.files), avec leur plafond ; jamais une musique seule (sound.music), que le noyau
  // ne joue pas en miroir. Un bruitage qui sert aussi de musique prend le plafond d'une musique. Le meta vient du cadre,
  // donc d'un code tiers : chaque nom de fichier entre dans une adresse et doit avoir la forme stricte de H7.
  function soundPlan(sound) {
    const caps = new Map()
    if (!isPlain(sound)) return caps
    const music = isPlain(sound.music) ? sound.music : {}
    // Plafond d'une musique dès que le fichier sert à une phase, salon et podium compris, comme au cadre (soundFiles).
    const tunes = new Set(Object.values(music))
    const files = isPlain(sound.files) ? Object.values(sound.files).slice(0, SOUND_NAMES) : []
    for (const file of files) if (typeof file === 'string' && SOUND_FILE.test(file)) caps.set(file, tunes.has(file) ? MUSIC_BYTES : SFX_BYTES)
    return caps
  }

  // Comme fetchSound de shell.js : un fichier absent, trop lourd ou en erreur est sauté (son commun ou silence).
  async function fetchSound(slug, file, cap) {
    try {
      const res = await fetch(new URL(AUDIO_ROOT + slug + '/' + file, window.location.href))
      if (!res.ok || Number(res.headers.get('content-length')) > cap) return null
      const buf = await res.arrayBuffer()
      return buf.byteLength > 0 && buf.byteLength <= cap ? buf : null
    } catch { return null }
  }

  function parseJson(text) {
    try { return JSON.parse(text) } catch { return null }
  }

  // NOTE 2026-11 : « morceaux i sur n » ne dit pas si i part de 0 ou de 1. Les morceaux sont rangés par leur numéro
  // et réunis dans l'ordre croissant une fois les n arrivés : les deux numérotations donnent le même texte.
  function joinParts(parts) {
    return [...parts.keys()].sort((x, y) => x - y).map((i) => parts.get(i)).join('')
  }

  function el(tag, attrs) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(attrs || {})) {
      if (key === 'text') node.textContent = value
      else node.setAttribute(key, value)
    }
    return node
  }

  // NOTE 2026-12-25 : adresses à empreinte posées par deploy-pages.js, comme stamped de shell.js ; nues en local.
  const stamped = (path) => {
    const table = document.querySelector('meta[name="arcadian-empreintes"]')
    return (table && table.content.split(' ').find((u) => u.startsWith(path + '?'))) || path
  }
  async function fetchText(path) {
    const res = await fetch(new URL(stamped(path), window.location.href), { cache: 'no-cache' })
    if (!res.ok) throw new Error('fichier introuvable : ' + path)
    return res.text()
  }

  function mount(root) {
    // phase : idle (hors manche), syncing (morceaux, cadre ou begin en cours), playing (les bandes vont au cadre),
    // failed (trop de plantages dans cette manche : on attend la suivante). asked : une demande est partie depuis le
    // dernier départ de la lecture ; les bandes qui suivent sont gardées pour la synchronisation qui y répondra.
    // kept : clés (from, n) des bandes en file, vidées avec elle. dcGate : un stop est passé et aucune bande du relais
    // ne l'a encore suivi ; une bande du canal arrivée entre-temps peut venir de la manche finie et elle est jetée.
    const S = {
      sources: null, frame: null, frameCode: '', frameReady: false,
      phase: 'idle', sync: null, pending: null, tapes: [], kept: new Set(), asked: false, dcGate: false,
      muted: true, held: false, state: '', needAt: 0, crashes: 0,
      timers: { sync: 0, frame: 0, load: 0 }, destroyed: false,
      // §18.6 : slug, dossier des sons de la dernière synchronisation (cfg.audio) ; sound, celui du meta du cadre ;
      // audio, fichiers lus pour ce slug { slug, files, tried, total, sfx, sfxDone } ; beginSeq, begin en attente.
      slug: null, sound: null, audio: null, beginSeq: 0,
    }
    const ui = {
      panel: el('p', { class: 'mirror-panel', text: TEXTS.loading }),
      badge: el('p', { class: 'mirror-badge', text: TEXTS.late, 'aria-hidden': 'true' }),
    }
    // 2.13.2 (PROTOCOL §60.2) : barre de chargement sous « Chargement du miroir… » ; cachée par l'état live ou late
    //   (v.html, chargement.css) comme le panneau, et hors chargement (attente de la manche, où rien ne charge).
    ui.barFill = el('span', { class: 'host-loadbar__fill' })
    ui.barText = el('span', { class: 'host-loadbar__text' })
    ui.bar = el('div', { class: 'host-loadbar mirror-loadbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' })
    const track = el('span', { class: 'host-loadbar__track' })
    track.append(ui.barFill)
    ui.bar.append(track, ui.barText)
    root.append(ui.panel, ui.bar, ui.badge)

    // on : un chargement est en cours (sources à l'ouverture, puis chaque synchronisation). Les parts ne font que croître.
    function barReset(on) {
      S.bar = { kernel: S.sources ? 1 : 0, sandbox: S.sources ? 1 : 0, game: 0, cadre: [0, 1], sons: [0, 1], fail: null, on, max: 0 }
      renderBar()
    }
    function barSet(fn) {
      if (!S.bar || S.bar.fail) return
      fn(S.bar)
      renderBar()
    }
    function renderBar() {
      const B = S.bar
      if (!B) return
      const w = LOAD_STEPS[0].parts
      const bar = barOf({ code: [w.kernel * B.kernel + w.sandbox * B.sandbox + w.game * B.game, w.kernel + w.sandbox + w.game], cadre: B.cadre, sons: B.sons }, B.fail)
      const pct = bar.failed ? B.max : (B.max = Math.max(B.max, bar.pct))
      ui.bar.hidden = !B.on || bar.done
      ui.bar.setAttribute('aria-valuenow', String(pct))
      ui.bar.setAttribute('aria-valuetext', bar.text)
      ui.bar.dataset.step = bar.step || 'fin'
      ui.bar.classList.toggle('is-failed', bar.failed)
      ui.bar.classList.toggle('is-ready', bar.ready)
      // 2.13.3 (E40) : même glissement que l'écran hôte (sdk/host/chargement.js).
      const G = globalThis.ArcadianLoadGlide
      if (!G) {
        ui.barFill.style.transform = 'translateX(' + (pct - 100) + '%)'
        ui.barText.textContent = bar.text
        return
      }
      if (!ui.glide) ui.glide = G.create({ fill: ui.barFill, text: ui.barText })
      const done = (id, part) => (bar.step === id ? [1, 1] : part)
      const next = barOf({ code: [1, 1], cadre: done('cadre', B.cadre), sons: done('sons', B.sons) }, null).pct
      ui.glide.set({ real: pct, next: Math.max(pct, next), stop: bar.failed, fresh: ui.glideOf !== B, live: B.on && !bar.done && !bar.failed,
        label: (n) => (bar.ready || bar.failed ? bar.text : bar.text.replace(/\d+(?=\u00a0%)/, String(Math.max(n, pct)))) })
      ui.glideOf = B
    }
    barReset(true)

    function arm(name, fn, ms) {
      clearTimeout(S.timers[name])
      S.timers[name] = setTimeout(fn, ms)
    }

    function disarm(name) {
      clearTimeout(S.timers[name])
      S.timers[name] = 0
    }

    // La manette est de même origine : on ne lui écrit qu'à elle, jamais à '*'.
    function toPhone(t, data) {
      if (window.parent !== window) window.parent.postMessage(Object.assign({ arcv: 1, t }, data || {}), window.location.origin)
    }

    // Le bac à sable a une origine opaque : seule sa fenêtre l'authentifie, et la cible ne peut être que '*'.
    function toFrame(t, data) {
      if (S.frame && S.frame.contentWindow) S.frame.contentWindow.postMessage(Object.assign({ arc: 1, t }, data || {}), '*')
    }

    function setState(state) {
      if (S.state === state) return
      S.state = state
      root.dataset.state = state
      toPhone('state', { state })
    }

    function setPanel(text) {
      ui.panel.textContent = text
    }

    function requestSync() {
      const now = Date.now()
      if (now - S.needAt < NEED_EVERY_MS) return
      S.needAt = now
      S.asked = true
      toPhone('need')
      if (S.state === 'live') setState('late')
    }

    // Une bande gardée pour la prochaine restauration ; le noyau ignorera celles que l'instantané a déjà passées.
    // Une seule copie par couple (from, n) : le premier arrivé l'emporte, et MAX_QUEUED_TAPES ne compte pas les doublons.
    function keepTape(tape) {
      const key = tapeKey(tape)
      if (key) {
        if (S.kept.has(key)) return
        S.kept.add(key)
      }
      S.tapes.push(tape)
      if (S.tapes.length > MAX_QUEUED_TAPES) S.kept.delete(tapeKey(S.tapes.shift()))
    }

    // Vide la file et ses clés ensemble, pour qu'une clé ne survive jamais à sa bande ; rend ce que la file contenait.
    function takeTapes() {
      const queued = S.tapes
      S.tapes = []
      S.kept.clear()
      return queued
    }

    /* ---------- Sources et bac à sable ---------- */

    async function loadSources() {
      try {
        if (!globalThis.ArcadianFrame || typeof globalThis.ArcadianFrame.srcdoc !== 'function') throw new Error('frame.js absent')
        // 2.13.2 (PROTOCOL §60.1) : noyau et amorce comptent à leur arrivée ; un nouvel essai repart d'une barre neuve.
        if (S.bar && S.bar.fail) barReset(true)
        const one = (key) => Promise.all(SOURCES[key].map(fetchText)).then((texts) => { barSet((b) => { b[key] = 1 }); return texts.join('\n;\n') })
        const [kernel, sandbox] = await Promise.all([one('kernel'), one('sandbox')])
        if (S.destroyed) return
        S.sources = { kernel, sandbox }
        // Rien d'autre ne charge avant la synchronisation d'une manche : la barre part jusque-là.
        if (!S.pending && !S.sync) barSet((b) => { b.on = false })
      } catch {
        if (S.destroyed) return
        barSet((b) => { b.fail = { step: 'code' } })
        setPanel(TEXTS.failed)
        arm('load', loadSources, LOAD_RETRY_MS)
        return
      }
      setPanel(TEXTS.wait)
      // La manette attend ce signal pour se déclarer spectatrice au relais : avant, rien ne pourrait s'afficher.
      toPhone('ready')
      // NOTE 2026-11 : view vaut demande, l'hôte y répond par une synchronisation. Une bande arrivée avant son premier
      // morceau (les bandes passent devant, PROTOCOL §14.6) ne redemande donc pas tout de suite : sinon une seconde
      // synchronisation complète partirait derrière la première.
      S.needAt = Date.now()
      setState('wait')
      if (S.pending) prepareFrame()
    }

    function teardownFrame() {
      disarm('frame')
      if (S.frame) S.frame.remove()
      S.frame = null
      S.frameCode = ''
      S.frameReady = false
      // Le sound du meta est celui du jeu de ce cadre ; les fichiers lus (S.audio) restent pour le cadre suivant.
      S.sound = null
    }

    // NOTE 2026-11 (audit de sécurité, B6) : comme sur l'écran hôte (shell.js), le srcdoc ne se charge qu'une fois ; un
    // second load veut dire que le jeu s'est redirigé vers une autre page, qui parlerait au nom du cadre. Cadre détruit,
    // miroir arrêté jusqu'à la fin de la manche (onStop) : sans nouvelle synchronisation, le jeu ne recommence pas.
    function onFrameLoad(frame) {
      if (frame !== S.frame) return
      S.frameLoads++
      if (S.frameLoads < 2) return
      teardownFrame()
      S.pending = null
      takeTapes()
      S.phase = 'failed'
      // 2.13.2 (chasse ch-fin-chargement D4) : arrêté par sécurité, plus rien ne charge ; comme onCrash, la barre part.
      if (S.bar) { S.bar.on = false; renderBar() }
      setPanel(TEXTS.left)
      setState('wait')
    }

    // Un même jeu garde son cadre d'une synchronisation à l'autre : begin y recrée la manche à neuf.
    function prepareFrame() {
      const sync = S.pending
      if (S.frame && S.frameCode === sync.code) {
        // §18.6 : le cadre gardé connaît déjà son meta, la lecture des sons peut partir ; un cadre neuf la lance à son
        // ready. Pas avant ce test : le meta d'un autre jeu ferait lire ses fichiers dans le dossier de celui-ci.
        if (S.frameReady) { barSet((b) => { b.cadre = [1, 1] }); loadSound(); sendBegin() }
        return
      }
      teardownFrame()
      // NOTE 2026-11 : allow="autoplay" comme sur l'écran hôte : le son du miroir, quand la manette l'active,
      // ne reçoit jamais de geste dans ce cadre.
      const frame = el('iframe', { class: 'mirror-frame', sandbox: 'allow-scripts', allow: 'autoplay', title: 'Jeu en miroir', tabindex: '-1', 'aria-hidden': 'true' })
      // §48.7 (2.13.3, E25) : v.html ne charge pas config.js ; l'interrupteur des calques se lit chez la manette, même origine.
      let cfg = null
      try { cfg = window.parent.ARCADIAN } catch { /* page ouverte ailleurs : calques allumés */ }
      frame.srcdoc = globalThis.ArcadianFrame.srcdoc(S.sources.kernel, sync.code, S.sources.sandbox, { layers: !(cfg && cfg.CALQUES === false) })
      S.frame = frame
      S.frameCode = sync.code
      S.frameLoads = 0
      frame.addEventListener('load', () => onFrameLoad(frame))
      root.prepend(frame)
      arm('frame', () => onCrash(), FRAME_TIMEOUT_MS)
    }

    // Style, record et images de l'hôte (PROTOCOL §11.2) : même palette, même a.best, mêmes images que sur le grand
    // écran. La caméra n'a rien à recevoir ici : sa position est dans l'instantané et se rejoue avec les bandes.
    // §17.2 : le mode choisi au salon voyage dans cfg, comme les options ; sans lui, le noyau du miroir résoudrait le
    // mode par défaut et divergerait dès le premier pas. Niveaux des robots et sauvegardes de départ sont dans players.
    // §18 : cfg.pot, partage réglé au salon, comme dans le begin de l'hôte ; sans lui, a.pot() vaudrait le défaut du
    // noyau et un jeu qui le relit en cours de manche divergerait. Les mises sont dans players (stake).
    // §18.6 : fichiers du jeu déjà lus, tous à chaque begin comme chez l'hôte : le cadre saute ceux qu'il a décodés et
    // attend ceux qu'il décode encore.
    function postBegin() {
      const sync = S.pending
      const cfg = sync.cfg
      const msg = {
        // §22.2 : anneau du ralenti, tenu par le noyau du cadre pendant la lecture des bandes.
        mirror: true, replay: true, players: cfg.players, options: cfg.options, seed: cfg.seed, bots: cfg.bots || [], muted: S.muted,
        variant: typeof cfg.variant === 'string' ? cfg.variant : null,
        style: sync.style !== undefined ? sync.style : cfg.style,
        best: cfg.best,
        assets: assetsOf(sync),
      }
      const pixels = mirrorPixels()
      if (pixels > 0) msg.pixels = pixels
      if (typeof cfg.pot === 'string') msg.pot = cfg.pot
      // v1.10 (PROTOCOL 20.7) : taille des camps, comme dans le begin de l'hôte ; sans elle, le miroir jouerait chacun
      // pour soi et divergerait (empreinte, classement, carte de manche).
      if (Number.isInteger(cfg.sides) && cfg.sides > 0) msg.sides = cfg.sides
      // v1.10 (Q1-15, PROTOCOL §21.2) : aides de chaque place, dans l'état du noyau ; sans elles, même divergence.
      if (Array.isArray(cfg.aids)) msg.aids = cfg.aids
      // NOTE 2026-12 (2.13.2, §31) : ce que le noyau de l'écran lit aussi dans cfg, sinon le miroir recalcule une autre
      //   partie : stats de départ par place (statsBy, 0 à 7), groupe public, entraînement, taille choisie (§50.4).
      if (cfg.statsBy && typeof cfg.statsBy === 'object') msg.statsBy = cfg.statsBy
      if (cfg.listed === true) msg.listed = true
      if (cfg.practice === true) msg.practice = true
      if (cfg.sizeSet === true) msg.sizeSet = true
      // 2.13.3 (F35) : décompte déjà compté dans l'écran d'ouverture ; sans lui, le miroir y resterait 3 s de plus et divergerait.
      if (Number.isFinite(cfg.lead) && cfg.lead > 0) msg.lead = cfg.lead
      // NOTE 2026-12-22 (PROTOCOL §65) : mémoire de « Rejouer » (a.carried), sans elle le miroir tirerait une autre cour.
      if (cfg.carry !== undefined && cfg.carry !== null) msg.carry = cfg.carry
      // NOTE 2026-12 (2.14.1, D-442) : graine de mise en place d'une partie rejouée, sans elle le miroir poserait un autre terrain.
      if (Number.isInteger(cfg.plan)) msg.plan = cfg.plan
      const sounds = frameSounds()
      if (sounds) msg.sounds = sounds
      toFrame('begin', msg)
      arm('frame', () => onCrash(), FRAME_TIMEOUT_MS)
    }

    // Les bruitages d'un jeu officiel encore en route retiennent begin, SOUND_WAIT_MS au plus : sans eux, les premiers
    // a.sfx de la manche joueraient les sons communs d'Arcadian. Une synchronisation plus récente, un arrêt ou un cadre
    // jeté pendant l'attente rendent ce begin caduc (beginSeq).
    function sendBegin() {
      const seq = ++S.beginSeq
      const a = S.audio
      if (!a || a.sfxDone || a.slug !== S.slug || S.muted) return postBegin()
      let done = false
      const go = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        if (seq === S.beginSeq && S.pending && !S.sync && S.frameReady && !S.destroyed) postBegin()
      }
      const timer = setTimeout(go, SOUND_WAIT_MS)
      a.sfx.then(go)
    }

    // Une synchronisation plus récente en cours de réception (S.sync) rendrait celle-ci caduque : on l'attend,
    // pour que ses bandes restent en file au lieu d'aller à une manche qui sera recréée.
    function onFrameMessage(m) {
      if (m.t === 'ready') {
        if (S.frameReady) return
        S.frameReady = true
        if (S.held) toFrame('hold', { on: true })
        disarm('frame')
        // 2.13.2 (PROTOCOL §60.1) : seul fait de l'étape « Démarrage du jeu », le ready du cadre.
        barSet((b) => { b.cadre = [1, 1] })
        // §18.6 : le meta du noyau du cadre dit les fichiers du jeu ; les lire avant begin, qui les attend un peu.
        S.sound = isPlain(m.meta) && isPlain(m.meta.sound) ? m.meta.sound : null
        loadSound()
        if (S.pending && !S.sync) sendBegin()
      } else if (m.t === 'begun') {
        disarm('frame')
        if (S.pending && !S.sync) startPlaying()
      } else if (m.t === 'need') {
        // NOTE 2026-11 (§9.3) : en syncing, une synchronisation est déjà en route et chaque need la remplacerait chez
        // l'hôte (nouvel id, morceaux encore en file jetés). Le cadre redemande chaque seconde tant que sa réserve garde
        // des bandes en avance (sandbox.js) : relayé, un trou que le relais ne comble pas empêchait d'aboutir toute
        // synchronisation de plus d'une seconde. Le need d'un instantané refusé arrive après startPlaying, en playing.
        if (S.phase !== 'syncing') requestSync()
      } else if (m.t === 'error') {
        onCrash()
      }
    }

    // L'instantané d'abord, puis les bandes arrivées entre-temps : le noyau ignore celles qui sont déjà passées.
    // NOTE 2026-11 (§9.3) : file rejouée dans l'ordre des from, pas dans l'ordre d'arrivée. Le relais porte toutes les
    // bandes, l'union des deux voies est donc contiguë depuis l'instantané, une fois arrivées les copies du relais encore
    // en route : un trou d'un instant au départ de la lecture, la réserve du bac à sable le comble sans need (sandbox.js).
    function startPlaying() {
      disarm('frame')
      toFrame('restore', { snap: S.pending.snap })
      toFrame('start')
      S.pending = null
      S.phase = 'playing'
      const queued = takeTapes().sort(byFrom)
      S.asked = false
      for (const tape of queued) toFrame('tape', { tape })
      setState('live')
    }

    // Le cadre est jeté : la synchronisation suivante en refait un neuf, sauf si le jeu plante encore et encore.
    function onCrash() {
      teardownFrame()
      S.crashes++
      S.pending = null
      takeTapes()
      if (S.crashes >= MAX_CRASHES_PER_ROUND) {
        S.phase = 'failed'
        // 2.13.2 (relecture du §60) : plus rien ne charge, le panneau dit l'arrêt ; une barre figée y mentirait.
        if (S.bar) { S.bar.on = false; renderBar() }
        setPanel(TEXTS.crashed)
        setState('wait')
        return
      }
      S.phase = 'idle'
      S.needAt = 0
      requestSync()
      if (S.state === 'live') setState('late')
    }

    /* ---------- Son du jeu (PROTOCOL §18.6) ---------- */

    // Lus seulement quand le miroir joue à voix haute (sans grand écran) : muet, il n'en ferait rien. Petits bruitages
    // d'abord, attendus par begin, ensuite ceux qui servent aussi de musique (plafond d'une musique). Les fichiers
    // restent ici pour un cadre refait et pour les manches suivantes du même jeu ; un autre slug les remplace.
    function loadSound() {
      const slug = S.slug
      const plan = soundPlan(S.sound)
      // 2.13.2 (PROTOCOL §60.1) : l'étape « Sons » compte les fichiers lus ici ; muet ou rien à lire, elle sort du calcul.
      if (S.muted || !slug || plan.size === 0 || S.destroyed) return barSet((b) => { b.sons = [0, 0] })
      if (!S.audio || S.audio.slug !== slug) S.audio = { slug, files: new Map(), tried: new Set(), total: 0, sfx: null, sfxDone: true }
      const a = S.audio
      const todo = [...plan].filter(([file]) => !a.tried.has(file))
      if (todo.length === 0) return barSet((b) => { b.sons = [0, 0] })
      for (const [file] of todo) a.tried.add(file)
      barSet((b) => { b.sons = [0, todo.length] })
      const bar = S.bar
      const count = (buf) => { if (S.bar === bar) barSet((b) => { b.sons = [b.sons[0] + 1, b.sons[1]] }); return buf }
      // Plafond du jeu dans l'ordre de lecture, comme à l'hôte. Ce qui arrive va au cadre s'il est prêt (il le décode
      // d'avance), sinon au prochain begin.
      const stage = async (list) => {
        const got = await Promise.all(list.map(([file, cap]) => fetchSound(slug, file, cap).then(count)))
        if (S.destroyed || S.audio !== a) return
        const fresh = {}
        list.forEach(([file], i) => {
          const buf = got[i]
          if (!buf || a.total + buf.byteLength > GAME_BYTES) return
          a.total += buf.byteLength
          a.files.set(file, buf)
          fresh[file] = buf
        })
        if (S.frameReady && Object.keys(fresh).length) toFrame('sounds', { sounds: fresh })
      }
      // Réglé dans tous les cas : un begin suivant n'attend jamais une lecture qui aurait échoué.
      const settle = () => { a.sfxDone = true }
      a.sfxDone = false
      a.sfx = stage(todo.filter(([, cap]) => cap === SFX_BYTES)).then(settle, settle)
      a.sfx.then(() => (S.audio === a ? stage(todo.filter(([, cap]) => cap !== SFX_BYTES)) : null))
        .catch(() => { /* gros bruitage sauté : le son commun du même nom le remplace, ou le silence */ })
    }

    // Fichiers lus pour le jeu du cadre ; celui-ci ne décode que ceux que son jeu déclare (sandbox.js, decodeSounds).
    function frameSounds() {
      const a = S.audio
      if (!a || a.slug !== S.slug || a.files.size === 0) return null
      const plan = soundPlan(S.sound)
      const out = {}
      for (const [file, buf] of a.files) if (plan.has(file)) out[file] = buf
      return Object.keys(out).length ? out : null
    }

    /* ---------- Messages du miroir (relayés par la manette) ---------- */

    function onSyncPart(m) {
      if (S.phase === 'failed') return
      if (!Number.isInteger(m.n) || m.n < 1 || m.n > MAX_SYNC_PARTS || !isPartIndex(m.i, m.n) || typeof m.part !== 'string') return
      if (!S.sync || S.sync.id !== m.id || S.sync.n !== m.n) {
        // NOTE 2026-11 : les bandes en file sont gardées. L'hôte fait passer ses bandes devant les morceaux (PROTOCOL
        // §14.6) : certaines, prises après cet instantané, ont pu arriver avant ce premier morceau. Le noyau ignore
        // celles que l'instantané a déjà passées ; celles d'une manche précédente ont été jetées par stop.
        S.sync = { id: m.id, n: m.n, parts: new Map() }
        S.phase = 'syncing'
        if (S.state === 'live') setState('late')
        // 2.13.2 (PROTOCOL §60.2) : une synchronisation est un chargement (code reçu par morceaux, cadre, sons).
        barReset(true)
      }
      arm('sync', onSyncTimeout, SYNC_TIMEOUT_MS)
      S.sync.parts.set(m.i, m.part)
      barSet((b) => { b.game = S.sync.parts.size / S.sync.n })
      if (S.sync.parts.size < S.sync.n) return
      const sync = parseJson(joinParts(S.sync.parts))
      S.sync = null
      disarm('sync')
      if (!validSync(sync)) { S.phase = 'idle'; requestSync(); return }
      S.pending = sync
      // §18.6 : un autre jeu, ou un jeu sans dossier de sons, ne reçoit pas les fichiers gardés.
      S.slug = audioOf(sync)
      if (S.audio && S.audio.slug !== S.slug) S.audio = null
      if (S.sources) prepareFrame()
    }

    function onSyncTimeout() {
      S.sync = null
      S.phase = 'idle'
      S.needAt = 0
      requestSync()
    }

    function onTape(tape) {
      if (tape === undefined || tape === null || S.phase === 'failed') return
      if (S.phase === 'playing') {
        // Une demande est partie : la synchronisation qui y répondra partira d'un instantané plus récent que le cadre.
        if (S.asked) keepTape(tape)
        return toFrame('tape', { tape })
      }
      keepTape(tape)
      // Une bande sans synchronisation en cours : une manche tourne et ce téléphone n'en a pas l'état.
      if (S.phase === 'idle') requestSync()
    }

    function onStop() {
      toFrame('stop')
      disarm('sync')
      S.phase = 'idle'
      S.sync = null
      S.pending = null
      takeTapes()
      S.asked = false
      S.crashes = 0
      // Le canal n'est pas ordonné avec le relais : une bande de la manche finie peut encore en venir après ce stop.
      S.dcGate = true
      // La manche suivante commence par une synchronisation pour tous : ses premières bandes ne redemandent rien.
      S.needAt = Date.now()
      if (S.sources) setPanel(TEXTS.wait)
      // 2.13.2 (PROTOCOL §60.2) : attente de la manche suivante, rien ne charge.
      if (S.bar) { S.bar.on = false; renderBar() }
      setState('wait')
    }

    // NOTE 2026-11 (§14.7) : copie d'une bande reçue par le canal 'mir'. Le relais apporte toujours l'original, d'où
    // des règles plus strictes : seules les bandes sont lues, et jamais elles ne redemandent rien ; seul le relais
    // décide d'un need. En idle, la copie est gardée en file : chez un spectateur arrivé en cours de manche, le
    // canal apporte les premières bandes d'après l'instantané avant le premier morceau, et leurs copies du relais
    // peuvent n'arriver qu'après le dernier, donc après le départ de la lecture. Jetées, ces copies laissaient au
    // rejeu un trou que le noyau refuse, et chaque arrivée finissait par un need (5 fois sur 5 à l'essai).
    // En failed, le miroir attend la manche suivante. Après un stop, dcGate écarte les restes de la manche finie.
    function onDirectTape(m) {
      if (m.k !== 'tape' || m.tape === undefined || m.tape === null || S.dcGate || S.phase === 'failed') return
      if (S.phase === 'idle') keepTape(m.tape)
      else onTape(m.tape)
    }

    function onMirror(d, via) {
      if (typeof d !== 'string' || d.length > MAX_MESSAGE_CHARS) return
      const m = parseJson(d)
      if (!m || typeof m !== 'object') return
      if (via === 'dc') return onDirectTape(m)
      if (m.k === 'sync') onSyncPart(m)
      else if (m.k === 'tape') {
        // Le relais garde l'ordre de l'hôte : une bande reçue de lui après un stop est déjà de la manche suivante.
        S.dcGate = false
        onTape(m.tape)
      } else if (m.k === 'stop') onStop()
    }

    // §22.2 : passé tel quel au cadre qui joue ; sans manche lue (synchronisation en cours, plantages, salon), le cadre
    // n'a pas d'anneau et n'a rien à montrer.
    function onReplay(on) {
      if (S.phase === 'playing' && S.frameReady) toFrame('replay', { on })
    }

    function setMuted(on) {
      S.muted = Boolean(on)
      if (S.frameReady) toFrame('mute', { on: S.muted })
      // Le miroir se met à jouer à voix haute (plus de grand écran) : les fichiers du jeu se lisent maintenant.
      if (!S.muted) loadSound()
    }

    function onWindowMessage(e) {
      const m = e.data
      if (!m || typeof m !== 'object') return
      if (S.frame && e.source === S.frame.contentWindow) {
        if (m.arc === 1 && typeof m.t === 'string') onFrameMessage(m)
        return
      }
      // Seule la manette qui a ouvert cette page la pilote : même origine et fenêtre parente.
      if (e.source !== window.parent || e.origin !== window.location.origin || m.arcv !== 1) return
      if (m.t === 'mir') onMirror(m.d, m.via)
      else if (m.t === 'mute') setMuted(m.on)
      else if (m.t === 'replay') onReplay(m.on === true)
      // v1.10 (Q1-9) : toucher de la manette ; le bac à sable reprend son contexte audio (audio.resume du noyau).
      else if (m.t === 'wake' && S.frameReady && !S.muted) toFrame('wake')
      // 2.13.3 (E38, PROTOCOL §83.1) : écran distant caché, ou à côté d'une autre page qui joue ; retenu pour le cadre
      // qui n'est pas encore prêt et pour celui d'une manche suivante.
      else if (m.t === 'hold') {
        S.held = m.on === true
        if (S.frameReady) toFrame('hold', { on: S.held })
      }
    }

    function destroy() {
      S.destroyed = true
      window.removeEventListener('message', onWindowMessage)
      for (const name of Object.keys(S.timers)) disarm(name)
      teardownFrame()
      ui.panel.remove()
      ui.bar.remove()
      ui.badge.remove()
    }

    window.addEventListener('message', onWindowMessage)
    loadSources()
    return { destroy }
  }

  // barOf exposé pour scripts/test-chargement.js, qui le compare à ArcadianKernel.loadBar.
  globalThis.ArcadianMirror = { mount, loadBar: barOf }

  const page = document.getElementById('mirror')
  if (page) mount(page)
})()
