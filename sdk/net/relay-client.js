// Rôle : client WebSocket du relais, partagé par l'écran hôte et la manette : reconnexion, file d'attente pendant une
//   coupure, reprise de la salle ou de la place, mesure de latence, lecture de la file d'envoi (`link.buffered`).
// Contrat : sdk/PROTOCOL.md §4, §9.3 (`view`, `mir`, `need`, drapeaux `mirror` et `solo` de `host`), §10.6 (`avatar`
//   de `join`, rejoué avec la place) et §12.5 (soirée : `party`, `direct`, `game` ; saisie `text`, lien direct `rtc`) ;
//   §15.3 (prêt de la manette : `ready`), §17.5 (sauvegarde du joueur : `save`, redite à la place rendue pour le même
//   jeu) ; §18 (choix de l'avant-partie : `pick`, ponctuel et périssable ; `save(d, o)`, compte opaque redit avec la
//   sauvegarde) ; §23.4 (`ready(on, rev)`) et §23.7 (écran distant : `who`, `scr` de la manette, rôle `screen` rejoué
//   à chaque ouverture, drapeau `screens` de l'hôte). Tout message reçu arrive tel quel à `onMessage`, ceux du miroir
//   compris.
// Invariants : ce que l'appelant déclare par les méthodes nommées (salle et ses drapeaux, jeu de la soirée, place, phase,
//   verrou, spectateur) est rejoué seul après une coupure ; un gestionnaire qui lève ne casse jamais la reconnexion.
// Testé par : scripts/test-relay.js (reprise de salle, drapeaux de l'hôte et spectateur rejoués après une coupure,
//   soirée ouverte puis reprise avec son jeu, `text` et `rtc` ; `pick` gardé en file sans fusion, puis jeté s'il est vieux) ;
//   scripts/test-microcoupure.js (reprise rapide après une coupure courte, §45.3).
// Script classique sans import : il n'attache qu'un objet à globalThis.
;(function (root) {
  'use strict'

  // Le relais ferme avec ce code quand la reconnexion n'a plus de sens (salle fermée, exclusion, place reprise ailleurs).
  const CLOSE_FINAL = 4001
  const RETRY_MIN_MS = 500
  const RETRY_MAX_MS = 8000
  // NOTE 2026-11 : reprise mesurée à 265 / 626 / 762 ms (min / médiane / max, 12 essais, en local) dont 250 à 750 ms
  //   d'attente pure avant le premier essai. Une connexion restée ouverte plus de STEADY_MS qui tombe est donc reprise
  //   tout de suite (gigue de FAST_RETRY_MS) ; dès le second essai le délai croissant avec gigue reprend.
  const STEADY_MS = 5000
  const FAST_RETRY_MS = 100
  // NOTE 2026-12 (2.13.1, S21, PROTOCOL §45.3) : après la chute d'une connexion qui tenait, le délai croissant poussait
  //   le 3e ou 4e essai à 2 à 6 s : une coupure de 3 s en coûtait 7 à 8,4 (test-microcoupure.js, --coupure=fermeture),
  //   pile autour de la fin de manche. Pendant SHORT_CUT_MS après la chute, on retente à cadence fixe avec gigue (350 à
  //   1 050 ms) ; au-delà, le délai croissant reprend et protège un relais qui redémarre. Un seul essai en vol à la fois
  //   (le suivant n'est planifié qu'à l'échec du précédent) : un relais figé ne reçoit rien de plus.
  const SHORT_CUT_MS = 10000
  const SHORT_RETRY_MS = 700
  const REPEAT_MS = 250
  const CONNECT_MS = 10000
  // NOTE 2026-12 (2.14.1, D-439) : au retour au premier plan ou du réseau, une tentative plus vieille que cela est sans
  //   doute partie sur le réseau d'avant ; attendre CONNECT_MS laissait le téléphone « déconnecté » dix secondes.
  const STALE_TRY_MS = 1000
  // NOTE 2026-11 : une connexion mobile peut mourir sans jamais le dire. Avec un battement de 5 s et un silence de
  //   15 s, elle n'était repérée qu'après 14,0 s (10 à 20 s selon la phase), pendant lesquelles send() acceptait
  //   128 entrées sans alerte. Un écho toutes les 2 s et deux échos sans réponse : 4 à 6 s attendus (calculé, non
  //   remesuré).
  // NOTE 2026-12 (2.13.1, correctif B de reseau-synthese.md, PROTOCOL §46) : à 0,15 CPU, une pause de 4 s du relais
  //   coupait d'un coup écran et manettes, et leur retour en masse rechargeait le relais. Quatre échos manqués : 8 s
  //   (deux échos, 4 à 6 s, avant la 2.13.1). Une vraie coupure se voit donc jusqu'à 4 s plus tard ; la file jette les
  //   messages périssables de plus de STALE_MS, rien de vieux n'est rejoué. La sonde du réveil (probe, WAKE_PROBE_MIN_MS
  //   à WAKE_PROBE_MAX_MS) garde la détection rapide après une veille ou un retour du réseau.
  const BEAT_MS = 2000
  const MISSED_BEATS = 4
  // Plafond : le silence toléré ne dépasse jamais les 15 s d'avant, même si une veille a faussé la latence mesurée.
  const SILENCE_MAX_MS = 15000
  // Patience laissée au relais, en multiples de la latence mesurée par les échos (voir patience).
  const PATIENCE_RTT = 6
  const QUEUE_MAX = 64
  const STALE_MS = 5000
  // Messages dont seule la dernière version compte : la file n'en garde qu'un.
  // NOTE 2026-11 (PROTOCOL §15.3) : `rdy` aussi ; jamais rejoué à la reprise, `joined.ready` dit l'état tenu par le relais.
  // `sav` (§17.5) aussi, pour un envoi brut par `link.send` ; `link.save` ne met rien en file (voir track).
  // NOTE 2026-12 (v1.14, §23.7.3) : `who` aussi, seul le dernier compte dit compte ; la manette le redit à chaque `joined`.
  // NOTE 2026-12 (clavier, §29.4) : `key` aussi, et périssable : seule la dernière entrée du clavier d'un écran distant
  //   compte, et une touche vieille de 5 s ne pilote plus personne (l'écran la redit toutes les 250 ms tant qu'elle est tenue).
  const LATEST_ONLY = { host: 1, join: 1, name: 1, phase: 1, lock: 1, in: 1, view: 1, need: 1, game: 1, rdy: 1, sav: 1, who: 1, key: 1, skn: 1 }
  // Messages sans valeur après quelques secondes de coupure : une bande du miroir trop vieille se rattrape par `need`.
  // NOTE 2026-11 (§12.5) : `txt` et `rtc` aussi. La manette redit sa réponse toutes les 2 s tant que la demande reste
  //   ouverte, et une négociation du lien direct a son propre délai de 10 s : une copie vieille de 5 s ne sert plus.
  // NOTE 2026-11 (§18) : `pick` aussi, et jamais dans LATEST_ONLY : deux « +10 » de suite sont deux variations de la mise,
  //   la file les garde tous deux, dans l'ordre. Un choix vieux de 5 s ne vaut plus : l'étape a pu changer entre-temps.
  // v1.14 : `scr` (« Fermer les écrans distants ») aussi : le relais en borne le débit, un geste vieux ne vaut plus.
  const PERISHABLE = { to: 1, in: 1, mir: 1, need: 1, txt: 1, rtc: 1, pick: 1, scr: 1, key: 1 }
  // Phases où le relais accepte `game` (§12.2 règle 1) : un `game` refusé en pleine manche (LATE) y est redit.
  const BETWEEN = { lobby: 1, over: 1 }
  // §18 (v1.8) : compte opaque d'une sauvegarde, même forme qu'au relais (OWNER_RE de server/relay.js).
  const OWNER_RE = /^[0-9a-f]{16}$/
  // `t` en tête : le relais reconnaît une sauvegarde de plus de 1 024 octets au début exact de son texte.
  // 2.13.3 (§77.3) : `w`, laissez-passer du compte, lu par le relais seul, qui écrit alors la fin de manche lui-même.
  const PASS_RE = /^[0-9a-f]{32}\.[0-9a-z]{1,10}\.[A-Za-z0-9_-]{22}$/
  // SAV_BYTES : borne du relais pour tout le message (SAVE_BYTES de server/relay.js), qui ferme la connexion au-delà ; une
  //   sauvegarde presque pleine de signes accentués part alors sans laissez-passer, et le téléphone écrit lui-même.
  const SAV_BYTES = 2600
  const bytesOf = (m) => { const text = JSON.stringify(m); return root.TextEncoder ? new root.TextEncoder().encode(text).length : text.length }
  function savMsg(s, fresh) {
    const bare = s.o ? { t: 'sav', d: s.d, o: s.o } : { t: 'sav', d: s.d }
    if (!s.o || !s.w) return bare
    const full = { ...bare, w: s.w, ...(fresh ? { f: 1 } : {}) }
    return bytesOf(full) > SAV_BYTES ? bare : full
  }

  // Preuve de présence du compte (§23.7.2), 120 signes au plus ; null pour tout le reste.
  const proofOf = (k) => (typeof k === 'string' && k && k.length <= 120 ? k : null)

  const clock = () => (root.performance && root.performance.now ? root.performance.now() : Date.now())
  // NOTE 2026-11 : l'horloge de performance peut s'arrêter pendant la veille d'un téléphone. Le silence se mesure donc
  // à l'heure réelle : une manette qui se rallume voit tout de suite que sa connexion est morte, au lieu d'attendre.
  const wallClock = () => Date.now()
  // NOTE 2026-11 : au réveil, une connexion morte n'était refaite qu'après 4 000 ms, alors qu'un écho revient en 40 ms
  //   (47 ms au p95, mesuré vers la production). Délai laissé au relais pour répondre avant de refaire la connexion :
  //   6 fois la latence mesurée, au moins 1 s, au plus les 4 s d'avant.
  const WAKE_PROBE_MIN_MS = 1000
  const WAKE_PROBE_MAX_MS = 4000
  const isNeutral = (s) => s[0] === 0 && s[1] === 0 && s[2] === 0
  const sameInput = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
  // Identité d'un jeu (§15.2 : slug, titre, commandes), celle à laquelle le relais rattache une sauvegarde (§17.5).
  const gameKey = (g) => (g && typeof g === 'object' ? [g.slug, g.title, g.controls].join('\n') : null)

  function socketUrl(url) {
    if (/^wss?:/i.test(url)) return url
    if (/^https?:/i.test(url)) return url.replace(/^http/i, 'ws')
    const here = root.location
    return (here.protocol === 'https:' ? 'wss://' : 'ws://') + here.host + (url.charAt(0) === '/' ? '' : '/') + url
  }

  // Même forme que sur le fil : x, y entiers de -100 à 100, masque de boutons a=1 b=2 c=4 d=8.
  function cleanInput(s) {
    if (!Array.isArray(s)) return [0, 0, 0]
    const axis = (v) => Math.max(-100, Math.min(100, Math.round(Number(v)) || 0))
    return [axis(s[0]), axis(s[1]), (Number(s[2]) | 0) & 15]
  }

  function connect(url, handlers) {
    const h = handlers || {}
    const target = socketUrl(url)
    const link = {}
    let ws = null
    let isOpen = false
    let stopped = false
    let attempt = 0
    let retryTimer = 0
    let beatTimer = 0
    let repeatTimer = 0
    let lastHeard = 0
    let lastHeardWall = 0
    let echoes = 0 // échos envoyés depuis le dernier signe de vie du relais
    // Heure réelle de l'ouverture en cours : une connexion qui tenait depuis plus de STEADY_MS est reprise sans attendre.
    let openedAt = 0
    let triedAt = 0
    // Heure réelle de la chute d'une connexion qui tenait (§45.3) ; 0 hors coupure courte, remis à 0 à l'ouverture.
    let droppedAt = 0
    let pingSeq = 0
    let rtt = null
    let queue = []
    const pings = new Map()
    // Ce que l'appelant a déclaré par l'API haut niveau : rejoué tel quel après une coupure, sans qu'il ait à s'en occuper.
    // v1.14 (§23.7.4) : `screen`, la fonction de l'écran distant qui rend { rk } ou { pass } à chaque ouverture.
    const session = { host: null, room: null, game: null, phase: null, lock: null, join: null, input: [0, 0, 0], view: false, screen: null }
    // Le `game` déjà redit après un refus LATE : un seul nouvel essai par déclaration et par ouverture.
    let lateRetried = null
    // Manette (§17.5) : jeu de la salle d'après le relais (`joined`, `game`), et dernière sauvegarde envoyée avec le jeu
    // auquel elle appartient.
    let roomGame = null
    let saved = null
    // NOTE 2026-12 (avenant carrousel, §7.3) : place rendue sur la connexion en cours (`joined` reçu). Un `err` qui arrive
    //   ensuite ne peut répondre qu'à un renommage : il ne doit pas faire oublier la place (sinon plus de reprise).
    let seated = false

    // Le même message à l'ouverture et à chaque reprise : un hôte rouvert garde ses drapeaux du miroir (PROTOCOL §9.3),
    // de la soirée et du lien direct (§12.2, §14.1). Une soirée renaît avec le dernier jeu choisi par `game`.
    function hostMsg() {
      const msg = { t: 'host', game: session.game ? session.game.game : session.host.game }
      if (session.host.party) msg.party = true
      if (session.room) msg.resume = session.room
      if (session.host.mirror) msg.mirror = true
      if (session.host.solo) msg.solo = true
      if (session.host.direct) msg.direct = true
      // v1.14 (§23.7.5) : l'hôte sait bâtir la scène et refuser les écrans distants ; redit à chaque reprise.
      if (session.host.screens) msg.screens = true
      return msg
    }

    // Une erreur dans un gestionnaire ne doit jamais casser la boucle de reconnexion.
    function call(name, arg) {
      if (typeof h[name] !== 'function') return
      try { h[name](arg) } catch (err) { setTimeout(() => { throw err }, 0) }
    }

    function raw(msg) {
      if (!isOpen || !ws) return false
      try {
        ws.send(JSON.stringify(msg))
        return true
      } catch (err) {
        return false
      }
    }

    function enqueue(msg) {
      if (LATEST_ONLY[msg.t]) queue = queue.filter((q) => q.msg.t !== msg.t)
      queue.push({ msg, at: Date.now() })
      if (queue.length > QUEUE_MAX) queue.shift()
    }

    function deliver(msg) {
      if (raw(msg)) return true
      if (!stopped) enqueue(msg)
      return false
    }

    function flush() {
      const now = Date.now()
      const pending = queue
      queue = []
      for (const q of pending) {
        if (PERISHABLE[q.msg.t] && now - q.at > STALE_MS) continue
        if (!raw(q.msg)) queue.push(q)
      }
    }

    // À chaque ouverture, y compris après une coupure : l'hôte rouvre sa salle sous le même code et la manette
    // reprend sa place avec son jeton. L'état déclaré par l'API haut niveau n'a donc pas besoin de file d'attente.
    function replaySession() {
      lateRetried = null
      seated = false
      if (session.host) {
        raw(hostMsg())
        // §12.3 : le jeu et son banc juste après `host`, avant la phase : une salle qui renaît reprend la manche en cours
        // avec les mêmes joueurs.
        if (session.game) raw(session.game)
        if (session.phase) raw(session.phase)
        if (session.lock) raw(session.lock)
      }
      if (session.join) raw(joinMsg(session.join))
      // v1.14 (§23.7.4) : premier message de la connexion d'un écran distant, sinon le relais la ferme (1008).
      const entry = screenMsg()
      if (entry) raw(entry)
    }

    // Message d'entrée de l'écran distant : { rk } d'abord (reprise), sinon { pass } ; null sans l'un ni l'autre.
    // NOTE 2026-12 (2.14.0, D-409) : `pan` dit au relais que cette page sait afficher ce que le téléphone ouvre.
    function screenMsg() {
      if (!session.screen) return null
      let entry = null
      try { entry = session.screen() } catch (err) { entry = null }
      if (entry && typeof entry.rk === 'string' && entry.rk) return { t: 'screen', rk: entry.rk, pan: true }
      if (entry && typeof entry.pass === 'string' && entry.pass) return { t: 'screen', pass: entry.pass, pan: true }
      return null
    }

    // `avatar` (PROTOCOL.md §10.6, identifiant du compte) n'est écrit que s'il a été donné : le relais ignore le reste.
    function joinMsg(place) {
      const msg = { t: 'join', code: place.code, name: place.name, token: place.token }
      if (place.avatar) msg.avatar = place.avatar
      // 2.13.3 (E46, PROTOCOL §84) : preuve du compte ; le relais rend alors sa place à qui en a déjà une.
      if (place.k) msg.k = place.k
      return msg
    }

    function armRepeat() {
      clearInterval(repeatTimer)
      repeatTimer = 0
      if (isOpen && !isNeutral(session.input)) repeatTimer = setInterval(() => raw({ t: 'in', s: session.input }), REPEAT_MS)
    }

    // Retient ce que le relais confirme pour pouvoir le rejouer : code et secret de salle, jeton de la manette.
    function track(msg) {
      if (msg.t === 'room' && session.host) session.room = { code: msg.code, secret: msg.secret }
      else if (msg.t === 'joined') {
        seated = true
        if (session.join) session.join.token = msg.token
        // Une place rendue après une coupure, ou rouverte après un redémarrage du relais, ignore que l'on regardait.
        if (session.view) raw({ t: 'view', on: true })
        // NOTE 2026-11 (§17.5) : `sav` n'est ni mis en file ni rejoué à l'ouverture, mais redit ici, une fois la place
        //   rendue : avant `joined`, un relais redémarré l'ignorerait (manette en attente de son hôte). Un relais
        //   redémarré a perdu la sauvegarde du siège ; une courte coupure l'a gardée et la redite est sans effet. Jamais
        //   pour un autre jeu : le relais la donnerait à l'hôte comme celle du jeu nouveau.
        roomGame = gameKey(msg.game)
        if (saved && saved.key === roomGame) raw(savMsg(saved))
        else saved = null
      } else if (msg.t === 'game') {
        // Soirée (§12.2) : un autre jeu fait oublier la sauvegarde, comme au relais.
        roomGame = gameKey(msg.game)
        if (saved && saved.key !== roomGame) saved = null
      } else if (msg.t === 'm' && msg.m && msg.m.k === 'save' && saved) {
        // La sauvegarde que l'hôte rend en fin de manche devient la dernière connue : la redire après une coupure ne doit
        // pas rendre l'ancienne au relais, sinon la revanche repartirait d'elle.
        // Le compte reste le même : seule la sauvegarde change.
        saved = { key: roomGame, d: msg.m.d, o: saved.o, w: saved.w, n: msg.m.n }
      } else if (msg.t === 'm' && msg.m && msg.m.k === 'kept' && msg.m.ok && saved && saved.d && saved.n === msg.m.n) {
        // 2.13.3 (§77.4) : solde réellement écrit (achat ou envoi d'or entre-temps compris) : c'est lui qui se redit.
        saved = { ...saved, d: { ...saved.d, gold: msg.m.gold } }
      } else if (msg.t === 'err' && msg.code === 'LATE') {
        // NOTE 2026-11 : hôte coupé en pleine manche et revenu au podium, salle vivante : le relais était encore en
        //   `playing` quand le `game` rejoué est arrivé, et la phase `over` l'a suivi. Une fois redit, il passe.
        const g = session.game
        if (g && g !== lateRetried && session.phase && BETWEEN[session.phase.phase]) { lateRetried = g; raw(g) }
      } else if (msg.t === 'err' && (msg.of === 'name' || msg.of === 'cast' || (seated && session.join))) {
        // Refus d'un renommage (`of: 'name'` ; un relais 2.12.0 ne le pose pas, d'où `seated`) : la place reste, avec
        //   le dernier nom confirmé. De même pour un Skin refusé (`of: 'cast'`, §87). Rien à faire ici, la manette le lit dans onMessage.
      } else if (msg.t === 'err') {
        if (session.join) session.join = null
        if (session.host && !session.room) session.host = null
        // Écran distant refusé (passe ou rk inconnu, refus de l'hôte, salle pleine) : rien à rejouer.
        if (session.screen) session.screen = null
      } else if (msg.t === 'bye') {
        session.join = null
        session.screen = null
        saved = null
        roomGame = null
        session.input = [0, 0, 0]
        armRepeat()
      }
    }

    function incoming(data) {
      let msg
      try { msg = JSON.parse(data) } catch (err) { return }
      if (!msg || typeof msg !== 'object') return
      lastHeard = clock()
      lastHeardWall = wallClock()
      echoes = 0
      if (msg.t === 'pong') {
        const sent = pings.get(msg.n)
        if (sent === undefined) return
        pings.delete(msg.n)
        const sample = clock() - sent
        rtt = rtt === null ? sample : rtt * 0.7 + sample * 0.3
        call('onLatency', Math.round(rtt))
        return
      }
      track(msg)
      call('onMessage', msg)
    }

    // Temps laissé au relais pour donner signe de vie : PATIENCE_RTT fois la latence mesurée par les échos (un réseau
    // mobile lent ne doit pas être coupé à tort), jamais moins que `floor`, jamais plus que `ceiling`. Sans mesure
    // encore, `floor`.
    function patience(floor, ceiling) {
      return Math.min(ceiling, Math.max(floor, PATIENCE_RTT * (rtt || 0)))
    }

    // Le navigateur ne voit pas les ping WebSocket du relais : on mesure la latence avec un écho applicatif. MISSED_BEATS
    // échos sans réponse, soit MISSED_BEATS battements de silence à l'heure réelle : la connexion est morte.
    // NOTE 2026-12-25 (D-465, SIT 82) : un onglet caché plus de 5 min ne bat plus qu'une fois par minute. Le silence qu'il
    // voit est le sien : il coupait lui-même un lien sain à chaque battement. Il faut donc deux échos restés sans
    // réponse ; au rythme normal ils sont déjà quatre au bout du délai, et rien ne change.
    function beat() {
      if (!isOpen) return
      const silent = wallClock() - lastHeardWall > patience(MISSED_BEATS * BEAT_MS, SILENCE_MAX_MS)
      if (silent && echoes >= 2) return lost(ws, 4000, 'silence')
      echoes++
      pings.set(++pingSeq, clock())
      raw({ t: 'ping', n: pingSeq })
    }

    function lost(sock, code, reason) {
      if (!sock || ws !== sock) return
      sock.onopen = sock.onmessage = sock.onclose = sock.onerror = null
      try { sock.close() } catch (err) { /* déjà fermée */ }
      const wasOpen = isOpen
      // Une connexion qui tenait depuis un moment tombe en général par accident (micro-coupure, changement de réseau).
      const steady = wasOpen && wallClock() - openedAt > STEADY_MS
      ws = null
      isOpen = false
      clearInterval(beatTimer)
      clearInterval(repeatTimer)
      pings.clear()
      const final = stopped || code === CLOSE_FINAL
      if (final) retire()
      if (wasOpen || final) call('onClose', { code, reason, final })
      if (!final) schedule(steady)
    }

    // Délai croissant avec gigue : après la chute du relais, des milliers de téléphones ne doivent pas revenir en même temps.
    // Seul le premier essai d'une connexion qui tenait (`steady`) part presque sans attendre. Il compte comme un essai :
    // le suivant retombe déjà sur le délai croissant, et un relais qui redémarre n'est pas submergé d'un coup.
    // NOTE 2026-12 (2.13.1, S21, §45.3) : sauf pendant SHORT_CUT_MS après la chute d'une connexion qui tenait, où l'on
    //   retente à cadence fixe ; une connexion tombée avant STEADY_MS n'y a pas droit (relais qui accepte puis rejette :
    //   pas de boucle rapide sans fin).
    function schedule(steady) {
      if (steady) droppedAt = wallClock()
      if (steady && attempt === 0) {
        attempt++
        retryTimer = setTimeout(open, Math.random() * FAST_RETRY_MS)
        return
      }
      if (droppedAt && wallClock() - droppedAt < SHORT_CUT_MS) {
        attempt++
        retryTimer = setTimeout(open, SHORT_RETRY_MS * (0.5 + Math.random()))
        return
      }
      const base = Math.min(RETRY_MAX_MS, RETRY_MIN_MS * Math.pow(2, attempt++))
      retryTimer = setTimeout(open, base * (0.5 + Math.random()))
    }

    function open() {
      if (stopped || ws) return
      let sock
      try { sock = new root.WebSocket(target) } catch (err) { return schedule() }
      ws = sock
      triedAt = wallClock()
      // Un réseau mobile qui avale la connexion sans répondre ne doit pas bloquer la reprise.
      const giveUp = setTimeout(() => { if (!isOpen) lost(sock, 4002, 'timeout') }, CONNECT_MS)
      sock.onopen = () => {
        clearTimeout(giveUp)
        if (ws !== sock) return
        isOpen = true
        lastHeard = clock()
        lastHeardWall = openedAt = wallClock()
        echoes = 0
        attempt = 0
        droppedAt = 0
        replaySession()
        if (!isNeutral(session.input)) raw({ t: 'in', s: session.input })
        call('onOpen')
        flush()
        beat()
        beatTimer = setInterval(beat, BEAT_MS)
        armRepeat()
      }
      sock.onmessage = (ev) => { if (ws === sock) incoming(ev.data) }
      sock.onclose = (ev) => lost(sock, ev.code, ev.reason)
      // L'événement close suit toujours une erreur : c'est lui qui déclenche la reconnexion.
      sock.onerror = () => {}
    }

    // Après une veille courte, la connexion peut être morte sans que le navigateur le sache : on envoie un écho et,
    // si rien ne revient à temps, on la refait. Une connexion vivante répond en quelques dizaines de millisecondes.
    function probe() {
      const sock = ws
      const heard = lastHeardWall
      beat()
      const wait = patience(WAKE_PROBE_MIN_MS, WAKE_PROBE_MAX_MS)
      setTimeout(() => { if (ws === sock && isOpen && lastHeardWall === heard) lost(sock, 4000, 'silence') }, wait)
    }

    // Retour sur l'onglet ou du réseau : inutile d'attendre la fin du délai, ou de croire une connexion morte encore vivante.
    function wake() {
      if (stopped || (root.document && root.document.hidden)) return
      if (isOpen) return probe()
      if (ws) {
        if (wallClock() - triedAt < STALE_TRY_MS) return
        const old = ws
        old.onopen = old.onmessage = old.onclose = old.onerror = null
        ws = null
        try { old.close() } catch (err) { /* jamais ouverte */ }
      }
      clearTimeout(retryTimer)
      attempt = 0
      open()
    }

    function retire() {
      stopped = true
      clearTimeout(retryTimer)
      if (root.document) root.document.removeEventListener('visibilitychange', wake)
      if (root.removeEventListener) { root.removeEventListener('online', wake); root.removeEventListener('pageshow', wake) }
    }

    // send garde la main sur le message brut : mis en file pendant une coupure puis livré à la reconnexion, mais jamais
    // mémorisé pour la reprise (l'appelant le refait dans onOpen). Les méthodes nommées ci-dessous, elles, sont rejouées.
    link.send = (msg) => deliver(msg)

    // Hôte
    // `flags` : { mirror, solo } de PROTOCOL §9.3 (l'hôte sait émettre le miroir ; il n'y a pas de grand écran),
    // { party, direct } du §12.2 et du §14.1 (soirée, lien direct). Dans une soirée, `game` peut être nul.
    link.host = (game, resume, flags) => {
      // Accepte aussi le message tel quel : host({ game, resume, party, mirror, solo, direct }), `game: null` compris.
      if (game && typeof game === 'object' && Object.prototype.hasOwnProperty.call(game, 'game')) {
        resume = resume || game.resume
        flags = flags || game
        game = game.game
      }
      const wish = flags || {}
      session.host = { game: game == null ? null : game, party: wish.party === true, mirror: wish.mirror === true,
        solo: wish.solo === true, direct: wish.direct === true, screens: wish.screens === true }
      session.room = resume && resume.code && resume.secret ? { code: resume.code, secret: resume.secret } : null
      // Une salle neuve n'a pas encore de jeu choisi par `game` : celui d'une salle précédente ne doit pas y être rejoué.
      if (!session.room) session.game = null
      return raw(hostMsg())
    }
    // Soirée (§12.2) : choix ou changement de jeu, `game: null` pour revenir au choix ; `bench` : les pid qui attendent.
    // Retenu et rejoué juste après `host` à chaque reprise (voir replaySession) ; refusé LATE, redit (voir track).
    link.game = (game, bench) => {
      const msg = { t: 'game', game: game == null ? null : game }
      if (Array.isArray(bench)) msg.bench = bench.slice()
      session.game = msg
      return raw(msg)
    }
    link.phase = (phase, data) => {
      const msg = { t: 'phase', phase }
      if (data !== undefined) msg.data = data
      session.phase = msg
      return raw(msg)
    }
    link.lock = (on) => {
      session.lock = { t: 'lock', on: Boolean(on) }
      return raw(session.lock)
    }
    // Messages ponctuels : mis en file pendant une coupure, abandonnés s'ils deviennent trop vieux.
    link.to = (pid, m) => deliver({ t: 'to', pid, m })
    link.kick = (pid) => deliver({ t: 'kick', pid })

    // Manette
    link.join = (code, name, token, avatar, k) => {
      // Accepte aussi le message tel quel : join({ code, name, token, avatar, k }).
      if (code && typeof code === 'object') {
        k = code.k
        name = code.name
        token = code.token
        avatar = code.avatar
        code = code.code
      }
      session.join = { code, name, token: token || undefined, avatar: typeof avatar === 'string' && avatar ? avatar : undefined, k: proofOf(k) || undefined }
      return raw(joinMsg(session.join))
    }
    // NOTE 2026-12 (avenant carrousel, §7.3) : `name` envoie seulement. Avant, le nom voulu remplaçait aussitôt celui
    //   de la place : refusé par le relais, il était redit au `join` de la reconnexion, refusé encore, et le joueur
    //   sortait. La manette appelle `keepName` quand l'hôte le confirme (`data.pre.names`) ; seul ce nom est rejoué.
    link.name = (name) => raw({ t: 'name', name })
    link.keepName = (name) => {
      if (!session.join || typeof name !== 'string' || !name) return false
      session.join.name = name
      return true
    }
    // Envoyée à chaque changement, répétée toutes les 250 ms tant qu'elle n'est pas neutre : un paquet perdu ne bloque pas un bouton.
    link.input = (s, y, mask) => {
      const next = cleanInput(Array.isArray(s) ? s : [s, y, mask])
      if (sameInput(next, session.input)) return false
      session.input = next
      armRepeat()
      return raw({ t: 'in', s: next })
    }

    // Spectateur de l'écran commun (PROTOCOL §9.3) : retenu et redit au relais à chaque place rendue (voir track).
    link.view = (on) => {
      session.view = Boolean(on)
      return raw({ t: 'view', on: session.view })
    }
    // Le relais n'en laisse passer qu'une par seconde ; une demande perdue pendant une coupure, le miroir la refait.
    link.need = () => raw({ t: 'need' })
    // « Je suis prêt » (§15.3) : seul le dernier état part après une coupure ; la manette le redit faute d'accusé.
    // v1.14 (§23.4) : `rev`, révision des règles vue par la manette ; le relais ignore un « prêt » pressé sur d'autres.
    link.ready = (on, rev) => deliver(Number.isInteger(rev) && rev >= 0 ? { t: 'rdy', on: on === true, rev } : { t: 'rdy', on: on === true })
    // v1.14 (§23.7.3) : preuve de présence du compte (`k`, 120 caractères au plus), ou null pour le faire oublier.
    // 2.13.3 (E46, §84) : `scr` à false : compte connu, écrans distants refusés ; `null` ne veut plus dire que « déconnecté ».
    link.who = (k, scr) => {
      const proof = proofOf(k)
      // La preuve redite à la reprise suit le compte : déconnecté, il ne doit pas revenir tout seul.
      if (session.join) session.join.k = proof || undefined
      return deliver(proof && scr === false ? { t: 'who', k: proof, scr: false } : { t: 'who', k: proof })
    }
    // « Fermer les écrans distants » de la place ; le compte reste dit.
    link.scr = (close) => (close === true ? deliver({ t: 'scr', close: true }) : false)
    // Sauvegarde de départ du joueur connecté (§17.5), pour le jeu de la salle : envoyée si la connexion est ouverte,
    // sinon redite au `joined` qui rendra la place (voir track), jamais mise en file.
    // NOTE 2026-11 (§18) : `o`, compte opaque rendu par GET /api/saves/<slug> avec la sauvegarde, part avec elle et se
    //   redit avec elle ; l'hôte s'en sert pour « un compte, une mise ». Mal formé, il est laissé de côté : le relais
    //   ignorerait toute la sauvegarde.
    // 2.13.3 (§77.3) : `w`, laissez-passer rendu avec elle ; absent d'un serveur d'avant, le relais n'écrit alors rien.
    link.save = (d, o, w) => {
      if (!d || typeof d !== 'object' || Array.isArray(d)) return false
      saved = { key: roomGame, d, o: typeof o === 'string' && OWNER_RE.test(o) ? o : null, w: typeof w === 'string' && PASS_RE.test(w) ? w : null }
      // `f` : lue à l'instant au serveur ; jamais dans la redite du `joined`, qui peut dater d'avant la coupure (§77.4).
      return raw(savMsg(saved, true))
    }
    // Le joueur se déconnecte (§17.5) : `sav` à `null`, retenu comme une sauvegarde, pour qu'une déconnexion faite
    // pendant une coupure atteigne quand même le relais et l'hôte à la place rendue.
    link.dropSave = () => {
      saved = { key: roomGame, d: null, o: null }
      return raw(savMsg(saved))
    }

    // Réglages de l'hôte (2.13.3, §70) : `m` { slug, d, o, more?, un? } ou { slug, ack } ; jamais mis en file ni redits
    // après une coupure : la manette les redit au `joined`, l'écran redemande faute d'accusé.
    link.cfg = (m) => raw(Object.assign({ t: 'cfg' }, m, { t: 'cfg' }))

    // Miroir côté hôte : `d` est déjà sérialisé par l'émission ; sans `pid`, le relais l'envoie à tous les spectateurs.
    link.mir = (d, pid) => deliver(pid == null ? { t: 'mir', d } : { t: 'mir', d, pid })

    // Saisie de la manette (§13.2) : ponctuelle et périssable ; c'est la manette qui la redit tant que rien ne la ferme.
    link.text = (id, s) => deliver({ t: 'txt', id, s })
    // Lien direct (§14.2) : la manette écrit rtc(d), l'hôte rtc(pid, d). Ponctuel et périssable, jamais rejoué : une
    // négociation interrompue par une coupure recommence par un nouveau `hello`.
    link.rtc = (pid, d) => deliver(d === undefined && pid !== null && typeof pid === 'object' ? { t: 'rtc', d: pid } : { t: 'rtc', pid, d })
    // Choix de l'avant-partie (§18) : `k` parmi go (`v` : l'étape vue), back, variant, opt, bet, follow ; le relais
    // juge la forme, l'hôte le reste. Ponctuel et périssable, jamais rejoué : après une coupure, la manette relit
    // l'étape dans `data.pre`.
    // `opt` est copié : un tableau que l'appelant modifierait ensuite ne doit pas changer un choix encore en file.
    link.pick = (k, v) => deliver({ t: 'pick', k, v: Array.isArray(v) ? v.slice() : v })

    // Skin acheté (2.14.0, §87) : le relais relit la base, le message ne prouve rien. De la manette pour sa place, ou de
    // l'écran pour celle de l'ordinateur.
    link.skins = () => deliver({ t: 'skn' })
    // Skin du compte à montrer dès l'arrivée (2.14.0, D-404, §87.9) : laissez-passer rendu par GET /players/me/skins, null à
    // la déconnexion. Jamais mis en file ni rejoué ici : la page le redit à chaque place rendue.
    link.face = (k) => raw({ t: 'fac', k: typeof k === 'string' && k ? k : null })

    // v1.14 (§23.7.4) : écran distant. `getEntry()` rend { rk } s'il existe, sinon { pass } ; appelée à chaque ouverture,
    //   y compris après une coupure (le `rk` de `screening` y sert). Le passe n'est jamais mis en file : il se périme en 60 s.
    link.screen = (getEntry) => {
      session.screen = typeof getEntry === 'function' ? getEntry : null
      const entry = screenMsg()
      return entry ? raw(entry) : false
    }

    // v1.15 (§29.4) : clavier d'un écran distant, même forme et mêmes bornes que `in` ; `n` recopié tel quel par le relais.
    //   Jamais mis en file : après une coupure, l'écran se réannonce d'abord (`screen`), puis sa vue redit l'entrée tenue.
    link.key = (s, n) => raw(Number.isInteger(n) ? { t: 'key', s: cleanInput(s), n } : { t: 'key', s: cleanInput(s) })

    link.close = () => {
      if (stopped) return
      retire()
      if (ws) lost(ws, 1000, 'closed')
    }
    Object.defineProperty(link, 'latency', { get: () => (rtt === null ? null : Math.round(rtt)) })
    Object.defineProperty(link, 'isOpen', { get: () => isOpen })
    // NOTE 2026-11 : octets en attente d'envoi sur le WebSocket, 0 hors connexion. Un hôte à liaison montante lente
    //   (mesuré à 2 Mbit/s, synchronisation du miroir avec 8 images : 1 290 Ko en file) retarde derrière elle tout ce
    //   qu'il envoie, phases et pings compris, de 4,0 s (p50) à 6,7 s (max) : l'émetteur du miroir lit cette valeur.
    Object.defineProperty(link, 'buffered', { get: () => (isOpen && ws ? Number(ws.bufferedAmount) || 0 : 0) })

    if (root.document) root.document.addEventListener('visibilitychange', wake)
    if (root.addEventListener) { root.addEventListener('online', wake); root.addEventListener('pageshow', wake) }
    open()
    return link
  }

  root.ArcadianRelay = { connect }
})(globalThis)
