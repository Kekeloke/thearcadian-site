/* Lien direct manette → écran (PROTOCOL.md §14), sans dépendance.
   Rôle : second chemin des entrées, plus court que le relais : un RTCDataChannel non ordonné et sans retransmission
     par siège. Le relais reste le tronc (salle, phases, écran privé, miroir, saisie) et porte TOUTES les entrées :
     chaque entrée numérotée part sur les deux chemins, l'hôte applique la première copie et jette les autres.
   Contrat : PROTOCOL.md §14.1 (interface), §14.2 (négociation), §14.3 (double envoi, filtre), §14.4 (bornes),
     §14.7 (canal miroir 'mir', de l'hôte vers la manette, copie des bandes du §9.3 que le relais porte aussi).
     globalThis.ArcadianDirect = { supported(), warm(), createFilter(), host({ send, onInput, iceServers }),
     pad({ send, iceServers, onState, onMirror }) }. host() rend aussi seat(pid), mirReady(pid) et mir(pid, text) ;
     pad() rend aussi move(x, y, mask), retry() et sub. La négociation passe par `send`, fourni par l'appelant
     (messages `rtc` du relais).
   Invariants : aucune bascule à décider, le relais n'est jamais coupé ; un échec du lien ne se voit pas ; rien ne
     négocie pendant une manche (pause) ; aucun serveur STUN ni TURN par défaut (iceServers vide, l'appelant passe
     ceux de config.js) ; seules les émissions numérotées comptent pour le jeu, les sous-positions du canal ne font
     que les devancer ; script classique, exécutable sous Node sans WebRTC (testé par scripts/test-direct.js). */
;(function (root) {
  'use strict'

  // NOTE 2026-11 : canal déclaré des deux côtés (negotiated), donc ouvert sans message d'ouverture ; une entrée
  // perdue n'est pas retransmise, la copie du relais la remplace (PROTOCOL §14.3).
  const CHANNEL = { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }
  // Canal miroir (PROTOCOL §14.7) : fiable et ordonné, car une bande perdue ferait un trou que seul un `need`
  // réparerait. Négocié lui aussi : aucune signalisation en plus, et un pair qui ignore l'id 1 ne l'ouvre jamais.
  const CHANNEL_MIR = { negotiated: true, id: 1, ordered: true }
  // NOTE 2026-11 : la manette parle la première. L'hôte n'écrit rien sur 'mir' avant ce bonjour, si bien qu'une
  //   manette d'avant le canal miroir, qui n'a pas d'id 1, ne reçoit jamais de bande directe (§14.7 règle 1).
  const MIR_HELLO = '[1]'
  // Au-delà de 16 Ko en file, l'envoi est refusé et la voie s'éteint jusqu'au prochain instantané du siège : on ne
  // rattrape pas un canal engorgé en manche, le relais porte déjà la même bande (§14.7 règle 2).
  const MIR_BUFFER = 16384
  const MIR_CHARS = 8000
  const N_MAX = 2147483647
  const OPEN_MS = 10000
  const FAILS_MAX = 2
  const ANSWER_BYTES = 900
  const OFFER_SDP = 3000
  const CAND_MAX = 300
  // 12 candidats UDP par côté et par tentative : avec STUN, une adresse publique s'ajoute à chaque interface locale.
  const CANDS_PER_SIDE = 12
  // Grammaire ICE que le relais laisse passer (server/relay.js, RTC_CAND) : un candidat TCP ou relayé partirait pour
  // rien, il est sauté sans compter.
  const CAND_OK = /^candidate:\S+ [12] udp \d+ \S+ \d+ typ (host|srflx|prflx)( |$)/i
  const CAND_RANK = { host: 0, srflx: 1, prflx: 2 }
  const MSG_CHARS = 64
  // 400 par seconde : les sous-positions (200 au plus) s'ajoutent aux émissions numérotées et aux sondes.
  const MSG_PER_SEC = 400
  // Un relais ralenti ne fait pas relâcher un bouton que le canal dit tenu (neutre sans numéro, §14.3 règle 2).
  const HOLD_MS = 600
  // NOTE 2026-11 : appui bref perdu à cause du lien direct. Son paquet se perdait sur le canal, le relâchement y passait
  //   avant la copie du relais, et cette copie était jetée comme retard : le jeu ne voyait jamais l'appui (1 sur 4 000
  //   tirés à 1 % de perte). Les numéros sautés par une entrée appliquée sont donc retenus, GAP_LIST au plus pendant
  //   GAP_MS, et leur copie tardive est rejouée si elle change les boutons (§14.3).
  // NOTE 2026-11 : un seul saut était retenu, et le suivant l'écrasait : deux appuis perdus pendant une même traversée
  //   du relais (36 ms) n'en rendaient qu'un. Chaque numéro sauté a donc sa ligne, GAP_LIST au plus, sans écrasement.
  const GAP_LIST = 16
  const GAP_MS = 1000
  const PROBE_MS = 2000
  // Sans entrée à doubler, la sonde de la manette repart d'elle-même un peu après les 2 s, pour ne pas doubler celle
  // qu'une entrée vient d'emporter.
  const PROBE_IDLE_MS = 250
  // Sous-positions (§14.3 règle 5) : k de 1 à 255 après chaque numéro, 4 ms d'écart, 200 par seconde glissante.
  const SUB_MAX = 255
  const MOVE_GAP_MS = 4
  const MOVE_PER_SEC = 200
  const BUSY_BYTES = 4096
  const RETRY_MS = 30000
  // Mesures d'un siège : avance du canal sur le relais (médiane de 32), chemin ICE relu toutes les 5 s au plus.
  const LEAD_RING = 32
  const ARRIVALS = 64
  const PATH_MS = 5000
  const WAIT_RING = 64

  const clock = () => (root.performance && root.performance.now ? root.performance.now() : Date.now())
  const isN = (n) => Number.isInteger(n) && n >= 1 && n <= N_MAX
  const isAxis = (v) => Number.isInteger(v) && v >= -100 && v <= 100
  const bytes = (v) => {
    const text = JSON.stringify(v)
    return root.TextEncoder ? new root.TextEncoder().encode(text).length : text.length
  }

  function supported() {
    const PC = root.RTCPeerConnection
    return typeof PC === 'function' && !!PC.prototype && typeof PC.prototype.createDataChannel === 'function'
  }

  // Le premier RTCPeerConnection d'un navigateur a figé la page 4 à 6 s en mesure : on paie ce coût au salon,
  // pendant que le QR code s'affiche, jamais en manche (§14.2 pas 0).
  // warmMs : durée de cette première construction, relevée pour l'essai réel (stats() de la manette).
  let warmed = false
  let warmMs = null
  function warm() {
    if (warmed || !supported()) return warmed
    const t0 = clock()
    try { new root.RTCPeerConnection({ iceServers: [] }).close(); warmed = true } catch (err) { /* sans lien direct */ }
    if (warmed) warmMs = tenth(clock() - t0)
    return warmed
  }
  const tenth = (v) => Math.round(v * 10) / 10
  // Rang p (0 à 100) d'une liste de mesures, au dixième de ms ; null sans mesure.
  function pct(list, p) {
    if (!list.length) return null
    const s = list.slice().sort((a, b) => a - b)
    return tenth(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))])
  }
  const isProbeTime = (t) => Number.isInteger(t) && t >= 0

  // Verdict du filtre d'un siège : 0 appliquée, 1 doublon, 2 retard (copie plus ancienne), 3 neutre retenu.
  // Fonction pure sur `st` ({ seen: { n, k }, directAt }) : c'est elle qui empêche l'appui fantôme, d'où le test sous
  // Node. Clé n*256+k (§14.3 règle 1) : la copie du relais vaut k = 0, une sous-position du canal k de 1 à 255.
  function judge(st, n, viaDirect, now, k) {
    if (isN(n)) {
      if (viaDirect) st.directAt = now
      const seen = st.seen
      if (n > seen.n || (n === seen.n && k > seen.k)) { st.seen = { n, k }; return 0 }
      return n === seen.n && k === seen.k ? 1 : 2
    }
    return now - st.directAt < HOLD_MS ? 3 : 0
  }
  const freshState = () => ({ seen: { n: 0, k: 0 }, directAt: -Infinity })
  const subOf = (k) => (Number.isInteger(k) && k >= 1 && k <= SUB_MAX ? k : 0)

  function createFilter() {
    let st = freshState()
    return {
      accept: (n, viaDirect, now, k) => judge(st, n, !!viaDirect, typeof now === 'number' ? now : clock(), subOf(k)) === 0,
      reset: () => { st = freshState() },
    }
  }

  // Lecture stricte d'un message du canal, côté hôte : [n, x, y, mask], sous-position [n, x, y, mask, k], sonde de la
  // manette [0, t] ou écho de la sonde de l'hôte [-1, t] ; null sinon.
  function readChannel(text) {
    let v
    try { v = JSON.parse(text) } catch (err) { return null }
    if (!Array.isArray(v)) return null
    if (v.length === 2) {
      if (!isProbeTime(v[1])) return null
      return v[0] === 0 ? { probe: true } : v[0] === -1 ? { echo: v[1] } : null
    }
    if ((v.length !== 4 && v.length !== 5) || !isN(v[0]) || !isAxis(v[1]) || !isAxis(v[2])) return null
    if (!Number.isInteger(v[3]) || v[3] < 0 || v[3] > 15) return null
    const k = v.length === 5 ? subOf(v[4]) : 0
    if (v.length === 5 && !k) return null
    return { n: v[0], s: [v[1], v[2], v[3]], k }
  }
  // Candidats à envoyer : UDP et conformes à la grammaire du relais, hôte d'abord, puis adresse publique (STUN).
  const candOk = (c) => typeof c === 'string' && c.length <= CAND_MAX && CAND_OK.test(c)
  const candRank = (c) => CAND_RANK[CAND_OK.exec(c)[1].toLowerCase()]
  const sortCands = (list) => list.sort((a, b) => candRank(a) - candRank(b))
  // NOTE 2026-11 : la réponse part sans ses lignes a=candidate ni a=end-of-candidates, mesurée ensuite contre les
  //   900 octets. Les candidats suivent un à un (messages ice) ; avec STUN, ceux déjà nés dans la réponse la poussaient
  //   au-delà de la borne du relais, et la manette renonçait.
  function bare(sdp) {
    if (typeof sdp !== 'string') return sdp
    return sdp.split(/\r?\n/).filter((l) => !/^a=(candidate|end-of-candidates)/.test(l)).join('\r\n')
  }

  // Ferme un canal sans jamais lever : un navigateur peut refuser close() sur un objet déjà détruit.
  function quiet(ch) {
    try { if (ch) { ch.onopen = ch.onclose = ch.onmessage = null; ch.close() } } catch (err) { /* déjà fermé */ }
  }
  // Ferme une connexion et ses deux canaux ('in', puis 'mir' s'il existe), sans jamais lever.
  function shut(pc, ch, mch) {
    quiet(ch)
    quiet(mch)
    try { if (pc) { pc.onicecandidate = pc.onconnectionstatechange = null; pc.close() } } catch (err) { /* déjà fermé */ }
  }
  // Candidat posé avec sdpMid '0' : une seule section média, celle du canal (§14.2 pas 5).
  function addCand(pc, c) {
    pc.addIceCandidate({ candidate: c, sdpMid: '0' }).catch(() => { /* candidat illisible : les autres suffisent */ })
  }
  // Type du chemin d'un rapport getStats : la paire retenue par le transport, sinon la paire réussie et nommée ; le
  // côté qui n'est pas « host » dit si le lien traverse un NAT. Jamais d'adresse lue ni gardée.
  function pathOf(rep) {
    const all = new Map()
    rep.forEach((r) => all.set(r.id, r))
    let pair = null
    for (const r of all.values()) if (r.type === 'transport' && r.selectedCandidatePairId) pair = all.get(r.selectedCandidatePairId) || pair
    if (!pair) for (const r of all.values()) if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.selected || r.nominated)) { pair = r; break }
    if (!pair) return null
    const types = [all.get(pair.localCandidateId), all.get(pair.remoteCandidateId)].map((c) => c && c.candidateType)
    const t = types.find((x) => x && x !== 'host') || types[0]
    return t === 'host' || t === 'srflx' || t === 'prflx' ? t : null
  }

  // Écran hôte : une connexion par siège, créée pour ce pid à son `hello` (§14.2 pas 3). Le filtre d'un siège survit
  // aux tentatives : il ne repart de zéro qu'au `pj` (reset) ou au départ du joueur (drop).
  function host(opts) {
    const send = opts.send
    const onInput = opts.onInput
    const ice = Array.isArray(opts.iceServers) ? opts.iceServers : []
    const seats = new Map()
    // mirSent : bandes parties par 'mir' ; mirRefused : canaux 'mir' fermés pour un message autre que le bonjour.
    const st = { attempts: 0, opened: 0, failed: 0, direct: 0, relay: 0, duplicates: 0, late: 0, replays: 0, rtt: null, mirSent: 0, mirRefused: 0 }
    let paused = false
    let closed = false
    let nextId = 0
    let jumps = 0

    // `last` : dernier état appliqué ; `gap` : numéros sautés en attente de leur copie ; `hold` : entrée sans numéro
    // retenue ; `conn` : connexion de la manette redite par `pj` (`c`, §14.3 règle 3) ; `arr` et `leads` : arrivées
    // d'un même numéro par chaque chemin, pour l'avance du canal (seat()).
    function seatOf(pid) {
      let seat = seats.get(pid)
      if (!seat) {
        seat = { pid, filter: freshState(), pc: null, ch: null, mch: null, mirOk: false, id: 0, last: [0, 0, 0], gap: [], hold: 0, held: null, conn: undefined,
          rtt: null, path: null, pathAt: -Infinity, arr: new Map(), leads: [] }
        seats.set(pid, seat)
      }
      return seat
    }
    // Avance du canal pour un numéro : arrivée par le relais moins arrivée par le canal (négative si le relais gagne).
    function arrive(seat, n, now, viaDirect) {
      const other = seat.arr.get(n)
      if (!other) {
        seat.arr.set(n, { viaDirect, at: now })
        if (seat.arr.size > ARRIVALS) seat.arr.delete(seat.arr.keys().next().value)
        return
      }
      if (other.viaDirect === viaDirect) return
      seat.arr.delete(n)
      seat.leads.push(viaDirect ? other.at - now : now - other.at)
      if (seat.leads.length > LEAD_RING) seat.leads.shift()
    }
    function tally(verdict, viaDirect) {
      if (verdict === 0) st[viaDirect ? 'direct' : 'relay']++
      else if (verdict === 1) st.duplicates++
      else st.late++
      return verdict === 0
    }
    // Juge une entrée de l'un ou l'autre chemin ; vrai : l'appelant l'applique telle quelle.
    // `k` : 0 pour une émission numérotée, 1 à 255 pour une sous-position du canal (§14.3 règle 5).
    function take(seat, n, s, viaDirect, now, k) {
      const before = seat.filter.seen.n
      // Une sous-position ne change jamais un bouton : celle qui le ferait pour le numéro déjà appliqué est jetée.
      if (k && n === before && s[2] !== seat.last[2]) return tally(2, viaDirect)
      const verdict = judge(seat.filter, n, viaDirect, now, k)
      if (verdict === 0) {
        // Le relais a parlé après son neutre retenu : c'est lui qui dit l'état, plus le neutre.
        if (!viaDirect) unhold(seat)
        if (isN(n) && n - before > 1) addGap(seat, before, n, s, now)
        seat.last = s
      } else if (verdict === 2 && !k) replay(seat, n, s, now)
      else if (verdict === 3) hold(seat, s)
      return tally(verdict, viaDirect)
    }
    // Numéros sautés par l'entrée appliquée, chacun avec les boutons d'avant le saut (`ref`) et ceux de l'entrée qui
    // saute (`next`) : un bouton qu'elle a déjà changé, le jeu l'a vu changer. Les lignes d'un saut précédent restent ;
    // un saut de plus de GAP_LIST numéros n'est pas suivi, comme avant.
    function addGap(seat, before, n, s, now) {
      const list = seat.gap.filter((g) => now - g.at <= GAP_MS)
      if (n - before - 1 <= GAP_LIST) {
        // `jump` relie les numéros d'un même saut : deux sauts peuvent tomber dans la même milliseconde.
        const jump = ++jumps
        for (let num = before + 1; num < n && list.length < GAP_LIST; num++) {
          list.push({ num, ref: seat.last[2], next: s[2], refNum: before, nextNum: n, at: now, jump })
        }
      }
      seat.gap = list
    }
    // Copie tardive d'un numéro sauté, rejouée bouton par bouton (§14.3 règle 4) : seuls les boutons qui diffèrent à la
    // fois de l'entrée d'avant le saut et de celle qui a sauté sont des changements que le jeu n'a pas vus. État courant
    // sans eux s'il les tient, avec eux, puis état courant : le verrou des appuis du noyau ne verrouille qu'eux.
    // NOTE 2026-11 : rejouer le masque entier verrouillait aussi un bouton que le joueur venait de lâcher. A et B tenus,
    //   B lâché (paquet perdu sur le canal) puis A : la copie de « A seul » comptait un second appui de A.
    // Une sous-position perdue n'est jamais un trou : seule la copie numérotée (k = 0) d'un numéro sauté est rejouée.
    function replay(seat, n, s, now) {
      const list = seat.gap = seat.gap.filter((g) => now - g.at <= GAP_MS)
      const at = list.findIndex((g) => g.num === n)
      if (at < 0) return
      const gap = list.splice(at, 1)[0]
      // Les autres numéros du même saut comparent désormais à cette copie : elle devient leur état d'avant si elle les
      // précède, leur état d'après si elle les suit, et seulement si elle est plus proche que celui qu'ils ont.
      // NOTE 2026-11 : la copie devenait toujours l'état d'avant. Avec 2 = A, 3 = A+B, 4 = B, 5 = rien, livrés 5 et 4
      //   par le canal, puis 2 et 3 par le relais, la copie de 3 comparait à celle de 2 au lieu de celle de 4, et B était
      //   rejoué deux fois (relecture de la fusion, 2026-11-29).
      for (const g of list) {
        if (g.jump !== gap.jump) continue
        if (n < g.num && n > g.refNum) { g.ref = s[2]; g.refNum = n } else if (n > g.num && n < g.nextNum) { g.next = s[2]; g.nextNum = n }
      }
      const missed = (s[2] ^ gap.ref) & (s[2] ^ gap.next) & 15
      if (!missed) return
      const l = seat.last
      st.replays++
      if (l[2] & missed) onInput(seat.pid, [l[0], l[1], l[2] & ~missed])
      onInput(seat.pid, [l[0], l[1], l[2] | missed])
      onInput(seat.pid, l)
    }
    // NOTE 2026-11 : le neutre que le relais fabrique après 1 500 ms de silence n'est envoyé qu'une fois. Jeté parce
    //   que le canal venait de parler, il ne revenait jamais : une manette dont le WebSocket devenait muet gardait son
    //   appui chez l'hôte 10 à 20 s. Il est donc retenu, puis appliqué dès que le canal s'est tu HOLD_MS (§14.3 règle 2).
    function hold(seat, s) {
      clearTimeout(seat.hold)
      seat.held = s
      const wait = HOLD_MS - (clock() - seat.filter.directAt)
      seat.hold = setTimeout(() => {
        seat.hold = 0
        if (clock() - seat.filter.directAt < HOLD_MS) return hold(seat, s)
        flushHold(seat)
      }, Math.max(1, Math.ceil(wait)))
    }
    function unhold(seat) {
      clearTimeout(seat.hold)
      seat.hold = 0
      seat.held = null
    }
    // Applique tout de suite l'entrée retenue, s'il y en a une.
    function flushHold(seat) {
      const s = seat.held
      unhold(seat)
      if (!s) return
      seat.last = s
      onInput(seat.pid, s)
    }
    // Ferme la tentative ou le canal du siège ; un échec n'est compté que pour une tentative jamais ouverte.
    function end(seat, failure) {
      if (!seat.pc) return
      if (failure && !seat.open) st.failed++
      clearTimeout(seat.timer)
      clearTimeout(seat.probeTimer)
      shut(seat.pc, seat.ch, seat.mch)
      Object.assign(seat, { pc: null, ch: null, mch: null, mirOk: false, id: 0, open: false, rtt: null, path: null })
    }
    function tx(seat, data) {
      try { seat.ch.send(data) } catch (err) { /* canal en train de fermer */ }
    }
    // Ferme 'mir' seul : 'in' et la connexion restent, le siège garde ses entrées directes et reçoit ses bandes par
    // le relais. Sans reprise en manche : 'mir' ne se rouvre qu'avec une nouvelle connexion (§14.7).
    function mirShut(seat) {
      quiet(seat.mch)
      seat.mch = null
      seat.mirOk = false
    }
    // Voie miroir d'un siège prête : 'in' ouvert, bonjour reçu, 'mir' ouvert et sa file sous 16 Ko (§14.7 règle 2).
    function mirReady(pid) {
      const seat = seats.get(pid)
      const mch = seat && seat.mch
      return !!(seat && seat.open && seat.mirOk && mch && mch.readyState === 'open' && mch.bufferedAmount <= MIR_BUFFER)
    }
    // Copie d'une bande vers la manette `pid`, texte d identique à celui remis au relais ; faux : rien n'est parti,
    // l'appelant éteint la voie de ce siège (le relais porte déjà la même bande).
    function mir(pid, text) {
      if (!mirReady(pid) || typeof text !== 'string' || text.length > MIR_CHARS) return false
      try { seats.get(pid).mch.send(text) } catch (err) { return false }
      st.mirSent++
      return true
    }
    // NOTE 2026-11 : la sonde [-1, t] de l'hôte sert aussi de garde de version. Une manette ne part en sous-positions
    //   qu'après l'avoir reçue : un ancien hôte (script gardé 5 min en cache) n'en envoie pas, et il fermerait le canal
    //   au-delà de 120 messages par seconde. Une ancienne manette l'ignore sans rien fermer (§14.3 règle 5).
    function hostProbe(seat) {
      seat.probed = true
      seat.probeAt = clock()
      tx(seat, JSON.stringify([-1, Math.floor(seat.probeAt)]))
    }
    // Chemin ICE retenu, lu au plus une fois par PATH_MS : 'host' (même réseau), 'srflx' ou 'prflx' (par STUN ou NAT).
    function readPath(seat) {
      const pc = seat.pc
      const now = clock()
      if (!pc || typeof pc.getStats !== 'function' || now - seat.pathAt < PATH_MS) return
      seat.pathAt = now
      Promise.resolve().then(() => pc.getStats()).then((rep) => { if (seat.pc === pc) seat.path = pathOf(rep) }).catch(() => { /* chemin inconnu */ })
    }
    function start(seat) {
      end(seat, false)
      nextId = nextId >= N_MAX ? 1 : nextId + 1
      const id = nextId
      let pc = null
      let ch = null
      let mch = null
      try {
        pc = new root.RTCPeerConnection({ iceServers: ice })
        ch = pc.createDataChannel('in', CHANNEL)
        mch = pc.createDataChannel('mir', CHANNEL_MIR)
      } catch (err) { shut(pc, ch, mch); st.failed++; return }
      st.attempts++
      // `out` garde les candidats nés avant l'envoi de l'offre : la manette ne connaît l'id qu'avec l'offre.
      Object.assign(seat, { pc, ch, mch, mirOk: false, id, open: false, ready: false, answered: false, offered: false, queue: [], got: 0, sent: 0, out: [], win: 0, count: 0,
        probed: false, probeAt: 0, probeTimer: 0, rtt: null, path: null, pathAt: -Infinity })
      const mine = () => seat.pc === pc
      // 'mir' n'a pas de délai ni d'échec à lui : sa fermeture éteint la voie miroir du siège, jamais 'in' ni la
      // connexion (l'onclose de 'in' ferme tout, d'où ce gestionnaire à part). Le bonjour seul l'allume ; un message
      // inconnu, ou un second message, vient d'un pair qui ne parle pas le §14.7 : 'mir' est fermé, 'in' reste.
      const ours = () => mine() && seat.mch === mch
      mch.onmessage = (ev) => {
        if (!ours()) return
        if (!seat.mirOk && ev.data === MIR_HELLO) { seat.mirOk = true; return }
        st.mirRefused++
        mirShut(seat)
      }
      mch.onclose = () => { if (ours()) mirShut(seat) }
      const fail = () => { if (mine()) end(seat, true) }
      // Délai compté depuis l'offre pour l'hôte (§14.2 pas 7) ; la création de l'offre ne prend que quelques ms.
      seat.timer = setTimeout(fail, OPEN_MS)
      pc.onicecandidate = (ev) => {
        const c = ev.candidate && ev.candidate.candidate
        if (!mine() || !candOk(c)) return
        if (!seat.offered) { if (seat.out.length < 2 * CANDS_PER_SIDE) seat.out.push(c); return }
        if (seat.sent < CANDS_PER_SIDE) { seat.sent++; send(seat.pid, { k: 'ice', id, c }) }
      }
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') fail() }
      // Sonde de l'hôte toutes les 2 s tant que le canal est ouvert ; la première part à la première sonde de la manette.
      const tick = () => { if (!mine() || !seat.open) return; hostProbe(seat); seat.probeTimer = setTimeout(tick, PROBE_MS) }
      ch.onopen = () => { if (!mine()) return; clearTimeout(seat.timer); seat.open = true; st.opened++; seat.probeTimer = setTimeout(tick, PROBE_MS) }
      ch.onclose = fail
      ch.onmessage = (ev) => { if (mine()) read(seat, ev.data) }
      pc.createOffer().then((offer) => pc.setLocalDescription(offer)).then(() => {
        const sdp = pc.localDescription && pc.localDescription.sdp
        if (!mine()) return
        if (typeof sdp !== 'string' || sdp.length > OFFER_SDP) return fail()
        send(seat.pid, { k: 'offer', id, sdp })
        seat.offered = true
        for (const c of sortCands(seat.out.splice(0))) if (seat.sent < CANDS_PER_SIDE) { seat.sent++; send(seat.pid, { k: 'ice', id, c }) }
      }).catch(fail)
    }
    // Message du canal : borné (64 caractères, 400 par seconde, sinon canal fermé), lu strictement, sinon jeté.
    function read(seat, data) {
      const now = clock()
      if (now - seat.win >= 1000) { seat.win = now; seat.count = 0 }
      if (++seat.count > MSG_PER_SEC || typeof data !== 'string' || data.length > MSG_CHARS) return end(seat, false)
      const msg = readChannel(data)
      if (!msg) return
      if (msg.probe) { tx(seat, data); if (!seat.probed) hostProbe(seat); return }
      if (msg.echo !== undefined) {
        // Seul l'écho de la dernière sonde compte : son heure exacte est gardée, le message n'en porte que l'entier.
        if (seat.probed && msg.echo === Math.floor(seat.probeAt)) seat.rtt = tenth(now - seat.probeAt)
        return
      }
      if (!msg.k) arrive(seat, msg.n, now, true)
      if (take(seat, msg.n, msg.s, true, now, msg.k)) onInput(seat.pid, msg.s)
    }
    function onRelay(msg) {
      if (!msg || msg.t !== 'rtc') return false
      const d = msg.d
      if (closed || !d || typeof d !== 'object' || !Number.isInteger(msg.pid)) return true
      const seat = seats.get(msg.pid)
      if (d.k === 'hello') { if (!paused && supported()) start(seatOf(msg.pid)) } else if (seat && seat.pc && d.id === seat.id) {
        if (d.k === 'answer' && !seat.ready && !seat.answered && typeof d.sdp === 'string' && d.sdp.length <= ANSWER_BYTES) {
          const pc = seat.pc
          seat.answered = true
          pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).then(() => {
            if (seat.pc !== pc) return
            seat.ready = true
            for (const c of seat.queue.splice(0)) addCand(pc, c)
          }).catch(() => { if (seat.pc === pc) end(seat, true) })
        } else if (d.k === 'ice' && typeof d.c === 'string' && d.c.length <= CAND_MAX && ++seat.got <= CANDS_PER_SIDE) {
          if (seat.ready) addCand(seat.pc, d.c)
          else seat.queue.push(d.c)
        }
      }
      return true
    }
    return {
      onRelay,
      input: (pid, s, n) => {
        const seat = seatOf(pid)
        const now = clock()
        if (seat.open && isN(n)) arrive(seat, n, now, false)
        return take(seat, n, s, false, now, 0)
      },
      // Mesures d'un siège pour l'affichage et l'essai réel : null pour un siège inconnu ; lead = médiane de l'avance du
      // canal sur le relais (ms), path = type du chemin ICE, lastDirectAt = dernière entrée numérotée reçue par le canal.
      seat: (pid) => {
        const seat = seats.get(pid)
        if (!seat) return null
        if (seat.open) readPath(seat)
        const at = seat.filter.directAt
        // mir : bonjour reçu et 'mir' ouvert, file pleine ou non (mirReady dit si une bande peut partir maintenant).
        const mir = !!(seat.open && seat.mirOk && seat.mch && seat.mch.readyState === 'open')
        return { open: !!seat.open, rtt: seat.rtt, lead: pct(seat.leads, 50), path: seat.path, lastDirectAt: at === -Infinity ? null : at, mir }
      },
      mirReady,
      mir,
      // `conn` : le `c` du `pj` (§14.3 règle 3). Même connexion de la manette (pj redit à la reprise de l'hôte ou pour
      // un nouveau nom) : rien ne repart de zéro. Sans `conn` (ancien relais), remise à zéro à chaque pj, comme avant.
      reset: (pid, conn) => {
        const known = Number.isInteger(conn)
        const seat = known ? seatOf(pid) : seats.get(pid)
        if (!seat || (known && seat.conn === conn)) return
        seat.conn = known ? conn : undefined
        // Une nouvelle connexion suit : le neutre retenu de l'ancienne s'applique avant ses entrées.
        flushHold(seat)
        Object.assign(seat, { filter: freshState(), gap: [], last: [0, 0, 0], arr: new Map() })
      },
      drop: (pid) => { const seat = seats.get(pid); if (seat) { unhold(seat); end(seat, false); seats.delete(pid) } },
      pause: (on) => { paused = !!on; if (paused) for (const seat of seats.values()) if (!seat.open) end(seat, false) },
      close: () => { closed = paused = true; for (const seat of seats.values()) { unhold(seat); end(seat, false) } seats.clear() },
      stats: () => Object.assign({}, st),
    }
  }

  // Manette : dit hello, répond à l'offre de l'hôte, puis double chaque entrée sur le canal (§14.2, §14.3) ; après la
  // première sonde de l'hôte, move() ajoute des sous-positions sur le canal seul (règle 5). onState({ open, rtt, sub })
  // à l'ouverture, à la fermeture, à chaque écho et quand les sous-positions deviennent permises.
  // stats() : `relay` compte les émissions (toutes partent par le relais), `direct` celles que le canal a prises.
  function pad(opts) {
    const send = opts.send
    const ice = Array.isArray(opts.iceServers) ? opts.iceServers : []
    // Même forme que l'hôte ; `replays` reste à 0 : seul l'hôte rejoue une copie tardive.
    // mirGot : bandes texte de 8 000 caractères au plus reçues par 'mir', même sans onMirror (§14.7, Mesures).
    const st = { attempts: 0, opened: 0, failed: 0, direct: 0, relay: 0, duplicates: 0, late: 0, replays: 0, rtt: null, mirGot: 0 }
    const onMirror = typeof opts.onMirror === 'function' ? opts.onMirror : null
    let pc = null
    let ch = null
    let mch = null
    let id = 0
    let open = false
    let ready = false
    let queue = []
    let got = 0
    let timer = 0
    let waiting = false
    let fails = 0
    let gaveUp = false
    let paused = false
    let closed = false
    let probeAt = -Infinity
    let probeTimer = 0
    // `sub` : une sonde [-1, t] de l'hôte est arrivée sur ce canal, les sous-positions sont permises (§14.3 règle 5).
    // `lastN`, `lastMask`, `k` : dernier numéro passé par input, ses boutons, dernière sous-position partie après lui.
    let sub = false
    let lastN = 0
    let lastMask = 0
    let k = 0
    let moveAt = -Infinity
    const moves = []
    const waits = []
    let retryAt = -Infinity
    let echoAt = null
    const onState = typeof opts.onState === 'function' ? opts.onState : null
    function notify() {
      if (onState) try { onState({ open, rtt: st.rtt, sub }) } catch (err) { /* l'affichage ne casse pas le lien */ }
    }

    // Une tentative qui n'a pas ouvert compte comme échec ; deux de suite et la manette renonce, jusqu'au rechargement
    // ou à retry() après un changement de réseau.
    function end(failure) {
      const was = open
      clearTimeout(timer)
      clearTimeout(probeTimer)
      if (failure && waiting && !open) { st.failed++; if (++fails >= FAILS_MAX) gaveUp = true }
      waiting = open = ready = sub = false
      shut(pc, ch, mch)
      pc = ch = mch = null
      id = 0
      queue = []
      if (was) notify()
    }
    function hello() {
      if (closed || gaveUp || paused || open || waiting || !supported()) return false
      waiting = true
      st.attempts++
      // Délai compté depuis le hello pour la manette (§14.2 pas 7).
      timer = setTimeout(() => end(true), OPEN_MS)
      send({ k: 'hello', v: 1 })
      return true
    }
    function probe(now) {
      if (now - probeAt < PROBE_MS) return
      probeAt = now
      try { ch.send(JSON.stringify([0, Math.floor(now)])) } catch (err) { /* canal en train de fermer */ }
      clearTimeout(probeTimer)
      probeTimer = setTimeout(idle, PROBE_MS + PROBE_IDLE_MS)
    }
    function idle() {
      probeTimer = 0
      if (open && ch) probe(clock())
    }
    // Message de l'hôte : écho de notre sonde [0, t] (rtt), ou sonde [-1, t] de l'hôte, renvoyée telle quelle.
    function hear(data) {
      let v
      try { v = JSON.parse(data) } catch (err) { return }
      if (!Array.isArray(v) || v.length !== 2 || !isProbeTime(v[1])) return
      if (v[0] === -1) {
        try { ch.send(data) } catch (err) { return }
        if (!sub) { sub = true; notify() }
      } else if (v[0] === 0) {
        const now = clock()
        // L'heure exacte de la dernière sonde est gardée ; le message n'en porte que l'entier.
        st.rtt = tenth(now - (v[1] === Math.floor(probeAt) ? probeAt : v[1]))
        echoAt = now
        notify()
      }
    }
    // Attente entre le geste et l'envoi, lue sur l'événement en cours (window.event) : input et move sont appelés dans
    // le gestionnaire du geste. Sans événement (minuterie, répétition), rien n'est mesuré.
    function waited() {
      const ev = root.event
      if (!ev || typeof ev.timeStamp !== 'number') return
      const d = clock() - ev.timeStamp
      if (d >= 0 && d < 1000) { waits.push(d); if (waits.length > WAIT_RING) waits.shift() }
    }
    function answer(offerId, sdp) {
      shut(pc, ch, mch)
      let mine = null
      let chan = null
      let mchan = null
      try {
        mine = new root.RTCPeerConnection({ iceServers: ice })
        chan = mine.createDataChannel('in', CHANNEL)
        mchan = mine.createDataChannel('mir', CHANNEL_MIR)
      } catch (err) { shut(mine, chan, mchan); pc = ch = mch = null; return end(true) }
      pc = mine
      ch = chan
      mch = mchan
      id = offerId
      // 'mir' (§14.7) : le bonjour part une fois à son ouverture, sur cette connexion ; sa fermeture ne touche ni à
      // 'in' ni à la connexion. Une bande n'est lue que si c'est un texte de 8 000 caractères au plus.
      const mirLive = () => pc === mine && mch === mchan
      mchan.onopen = () => {
        if (!mirLive()) return
        try { mchan.send(MIR_HELLO) } catch (err) { /* canal en train de fermer : le relais suffit */ }
      }
      mchan.onmessage = (ev) => {
        if (!mirLive() || typeof ev.data !== 'string' || ev.data.length > MIR_CHARS) return
        st.mirGot++
        if (onMirror) try { onMirror(ev.data) } catch (err) { /* le miroir ne casse pas le lien */ }
      }
      mchan.onclose = () => { if (mirLive()) { quiet(mchan); mch = null } }
      open = ready = false
      queue = []
      got = 0
      let sent = 0
      let answered = false
      const out = []
      const live = () => pc === mine
      const fail = () => { if (live()) end(true) }
      mine.onicecandidate = (ev) => {
        const c = ev.candidate && ev.candidate.candidate
        if (!live() || !candOk(c)) return
        if (!answered) { if (out.length < 2 * CANDS_PER_SIDE) out.push(c); return }
        if (sent < CANDS_PER_SIDE) { sent++; send({ k: 'ice', id: offerId, c }) }
      }
      mine.onconnectionstatechange = () => { if (mine.connectionState === 'failed' || mine.connectionState === 'closed') fail() }
      // Sonde dès l'ouverture, même si l'ancien canal en a envoyé une il y a moins de 2 s : c'est elle qui appelle la
      // première sonde de l'hôte, donc les sous-positions.
      chan.onopen = () => {
        if (!live()) return
        clearTimeout(timer)
        open = true; waiting = false; fails = 0; st.opened++
        probeAt = -Infinity
        probe(clock())
        notify()
      }
      chan.onclose = fail
      chan.onmessage = (ev) => { if (live()) hear(ev.data) }
      mine.setRemoteDescription({ type: 'offer', sdp }).then(() => {
        if (!live()) return
        ready = true
        for (const c of queue.splice(0)) addCand(mine, c)
        return mine.createAnswer().then((a) => mine.setLocalDescription(a)).then(() => {
          if (!live()) return
          const d = { k: 'answer', id: offerId, sdp: bare(mine.localDescription && mine.localDescription.sdp) }
          // Au-delà de 900 octets le relais couperait la manette : on renonce en silence, jusqu'au rechargement.
          if (typeof d.sdp !== 'string' || bytes({ t: 'rtc', d }) > ANSWER_BYTES) { gaveUp = true; return end(false) }
          send(d)
          answered = true
          for (const c of sortCands(out.splice(0))) if (sent < CANDS_PER_SIDE) { sent++; send({ k: 'ice', id: offerId, c }) }
        })
      }).catch(fail)
    }
    function onRelay(msg) {
      if (!msg || msg.t !== 'rtc') return false
      const d = msg.d
      if (closed || !d || typeof d !== 'object' || !isN(d.id)) return true
      if (d.k === 'offer') {
        if (waiting && !paused && !gaveUp && typeof d.sdp === 'string' && d.sdp.length <= OFFER_SDP) answer(d.id, d.sdp)
      } else if (d.k === 'ice' && pc && d.id === id && typeof d.c === 'string' && d.c.length <= CAND_MAX && ++got <= CANDS_PER_SIDE) {
        if (ready) addCand(pc, d.c)
        else queue.push(d.c)
      }
      return true
    }
    // Chaque émission part déjà par le relais ; le canal n'en prend une copie que s'il est ouvert et pas engorgé.
    // Chaque numéro remet k à zéro, même canal fermé : move ne part qu'après le numéro qu'il complète.
    function input(n, s) {
      st.relay++
      if (isN(n) && Array.isArray(s)) { lastN = n; lastMask = s[2] | 0; k = 0 }
      if (!open || !ch || !isN(n) || !Array.isArray(s) || ch.bufferedAmount > BUSY_BYTES) return false
      try { ch.send(JSON.stringify([n, s[0] | 0, s[1] | 0, s[2] | 0])) } catch (err) { return false }
      st.direct++
      waited()
      probe(clock())
      return true
    }
    // Sous-position du joystick sur le canal seul (§14.3 règle 5) : jamais un bouton (mask doit valoir celui du dernier
    // numéro), jamais avant la sonde de l'hôte, 4 ms d'écart, 200 par seconde glissante, 255 au plus par numéro. Faux :
    // rien n'est parti, la prochaine émission numérotée portera la position par les deux chemins.
    function move(x, y, mask) {
      const now = clock()
      const xi = Math.round(x)
      const yi = Math.round(y)
      if (!sub || !open || !ch || !lastN || k >= SUB_MAX || ch.bufferedAmount > BUSY_BYTES) return false
      if (!isAxis(xi) || !isAxis(yi) || (mask | 0) !== lastMask || now - moveAt < MOVE_GAP_MS) return false
      while (moves.length && now - moves[0] >= 1000) moves.shift()
      if (moves.length >= MOVE_PER_SEC) return false
      try { ch.send(JSON.stringify([lastN, xi, yi, lastMask, k + 1])) } catch (err) { return false }
      k++
      moveAt = now
      moves.push(now)
      waited()
      return true
    }
    // Après un changement de réseau (online, connection change), au salon ou au podium : l'abandon est levé, une fois
    // par 30 s au plus ; l'appelant redit hello ensuite.
    function retry() {
      const now = clock()
      if (now - retryAt < RETRY_MS) return false
      retryAt = now
      fails = 0
      gaveUp = false
      return true
    }
    return {
      hello,
      onRelay,
      input,
      move,
      retry,
      pause: (on) => { paused = !!on; if (paused && !open && (pc || waiting)) end(false) },
      close: () => { closed = true; end(false) },
      get isOpen() { return open },
      get sub() { return sub },
      // sendWait50 et sendWait95 : attente entre le geste et l'envoi sur le canal (ms) ; warmMs : durée du préchauffage.
      stats: () => Object.assign({}, st, { sendWait50: pct(waits, 50), sendWait95: pct(waits, 95), warmMs, lastEchoAt: echoAt }),
    }
  }

  root.ArcadianDirect = { supported, warm, createFilter, host, pad }
})(globalThis)
