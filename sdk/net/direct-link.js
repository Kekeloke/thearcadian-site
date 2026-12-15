/* Lien direct manette → écran (PROTOCOL.md §14), sans dépendance.
   Rôle : second chemin des entrées, plus court que le relais : un RTCDataChannel non ordonné et sans retransmission
     par siège. Le relais reste le tronc (salle, phases, écran privé, miroir, saisie) et porte TOUTES les entrées :
     chaque entrée numérotée part sur les deux chemins, l'hôte applique la première copie et jette les autres.
   Contrat : PROTOCOL.md §14.1 (interface), §14.2 (négociation), §14.3 (double envoi, filtre), §14.4 (bornes),
     §14.7 (canal miroir 'mir', de l'hôte vers la manette, copie des bandes du §9.3 que le relais porte aussi).
     globalThis.ArcadianDirect = { supported(), warm(), createFilter(), routeOf(report),
     host({ send, onInput(pid, s, n), iceServers, repair }), pad({ send, iceServers, onState, onMirror, onAck }) }. host() rend aussi
     seat(pid), mirReady(pid), mir(pid, text) et ack(pid, { t: 'ack', n, step }) (v1.10) ; pad() rend aussi move(x, y, mask), retry(kind, why), hint(why) et
     sub. La négociation passe par `send`, fourni par l'appelant (messages `rtc` du relais).
   Réparation (2026-12, §14.2 bis) : l'écran relance ICE sur la connexion existante (createOffer({ iceRestart })),
     sans fermer 'in' ni 'mir' ; la manette pose cette offre sur la même connexion. Aucune connexion neuve en manche.
   Invariants : aucune bascule à décider, le relais n'est jamais coupé ; un échec du lien ne se voit pas ; aucune
     connexion neuve pendant une manche (pause) ; aucun serveur STUN ni TURN par défaut (iceServers vide, l'appelant
     passe ceux de config.js) ; aucune adresse IP gardée, envoyée ni affichée (routeOf les lit et les oublie) ; seules
     les émissions numérotées comptent pour le jeu, les sous-positions du canal ne font que les devancer ; script
     classique, exécutable sous Node sans WebRTC (testé par scripts/test-direct.js). */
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
  const ANSWER_BYTES = 900
  const OFFER_SDP = 3000
  const CAND_MAX = 300
  // NOTE 2026-12 : 16 candidats UDP par côté et par génération ICE (12 en 2.8.0) : avec STUN et IPv6, une adresse
  //   publique s'ajoute à chaque interface locale, et le 13e était souvent le seul utile. 18 messages par sens au plus
  //   (offre ou réponse, 16 candidats, hello), sous les 20 du relais ; un pair d'avant n'en lit toujours que 12.
  const CANDS_PER_SIDE = 16
  // Réparation (§14.2 bis) : `v` du hello d'une manette qui sait être réparée, et demande [-3, why] sur 'in'.
  const PAD_V = 2
  const HINT = -3
  const HINT_MS = 5000
  // `why` 5 de [-3, why] (D7) : la manette voit sa paire passer par une adresse publique. Un code à part, et non 1 :
  // l'écran ne doit ni le traiter en manche ni remettre sa série à zéro, comme il le fait pour un vrai signal (D2).
  // NOTE 2026-12 (constat W-1 bis) : vu de l'écran, le téléphone en 4G arrive souvent en prflx, dont libwebrtc ne
  //   donne jamais l'adresse ; le chemin y reste inconnu et D1 se tait. La manette, elle, lit le srflx de l'écran.
  const HINT_PATH = 5
  // Réponse attendue 10 s, puis rollback ; deux offres de réparation d'un siège jamais à moins de 10 s, donc jamais
  // dans la même fenêtre du budget du relais (20 rtc par 5 s et par sens).
  // NOTE 2026-12 (constats W4 et C2) : l'offre initiale n'entre pas dans cet écart. Un D2 reçu moins de 5 s après une
  //   connexion neuve répare aussitôt et partage la fenêtre de l'offre initiale : au-delà de 8 candidats côté manette
  //   (9 côté écran), le relais coupe les derniers de la réparation, que les candidats prflx compensent le plus souvent.
  //   Brider ce D2 de 10 s ferait manquer la bascule en moins de 2 s (T1) : l'écart est accepté et écrit au §14.2 bis.
  const REPAIR_MS = 10000
  const REPAIR_GAP_MS = 10000
  // Essais D1 ou D5 sans gain : écart avant le suivant ; après le 3e, un essai lent toutes les REPAIR_SLOW_MS.
  // NOTE 2026-12 (constat B1) : « plus rien après le 3e » laissait par Internet, jusqu'à la veille, un iPhone resté
  //   1 min 30 en 4G au salon puis passé au Wi-Fi sans aucun signal (pas de `change` sur iOS, WebSocket vivant).
  const REPAIR_BACKOFF = [20000, 40000]
  const REPAIR_TRIES = 3
  const REPAIR_SLOW_MS = 300000
  // Réponse de réparation dont la pose (setRemoteDescription) est en cours quand REPAIR_MS tombe : délai de grâce
  // avant un rollback forcé (constat W-2).
  const ANSWER_WAIT_MS = 2000
  const HINT_RESET_MS = 60000
  const DISC_MS = 3000
  const ECHO_KILL_MS = 15000
  // Deux hello d'une manette jamais à moins de 5,2 s : le relais en jette un par 5 s et par siège.
  const HELLO_GAP_MS = 5200
  // Manette : hello redit seul 2 s après le 1er échec de suite, 8 s après le 2e ; ensuite la minuterie de controller.js.
  const FAIL_BACKOFF = [2000, 8000]
  // Borne du dernier getStats qui donne la cause d'un échec : la fermeture n'attend pas plus.
  const CAUSE_MS = 500
  // Relevés du chemin après une réponse de réparation (R6).
  const GAIN_AT = [2000, 5000]
  // Candidats nés dans les 150 ms qui suivent l'offre ou la réponse : triés avec ceux nés avant (§14.2 pas 5).
  const SORT_MS = 150
  // Grammaire ICE que le relais laisse passer (server/relay.js, RTC_CAND) : un candidat TCP ou relayé partirait pour
  // rien, il est sauté sans compter.
  const CAND_OK = /^candidate:\S+ [12] udp \d+ \S+ \d+ typ (host|srflx|prflx)( |$)/i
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
  // Sans écho de sa sonde depuis 6 s : rtt à null des deux côtés (jamais un aller-retour périmé), D3 côté écran,
  // hint(4) côté manette.
  const ECHO_DEAD_MS = 3 * PROBE_MS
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
  // manette [0, t], écho de la sonde de l'hôte [-1, t] ou (2026-12) demande de réparation [-3, why] ; null sinon.
  // NOTE 2026-12 : un écran de la 2.8.0 rend null pour [-3, why], donc le jette sans fermer le canal (§14.3).
  function readChannel(text) {
    let v
    try { v = JSON.parse(text) } catch (err) { return null }
    if (!Array.isArray(v)) return null
    if (v.length === 2) {
      if (!isProbeTime(v[1])) return null
      if (v[0] === HINT) return v[1] <= 9 ? { hint: v[1] } : null
      return v[0] === 0 ? { probe: true } : v[0] === -1 ? { echo: v[1] } : null
    }
    if ((v.length !== 4 && v.length !== 5) || !isN(v[0]) || !isAxis(v[1]) || !isAxis(v[2])) return null
    if (!Number.isInteger(v[3]) || v[3] < 0 || v[3] > 15) return null
    const k = v.length === 5 ? subOf(v[4]) : 0
    if (v.length === 5 && !k) return null
    return { n: v[0], s: [v[1], v[2], v[3]], k }
  }
  // Candidats à envoyer : UDP et conformes à la grammaire du relais.
  const candOk = (c) => typeof c === 'string' && c.length <= CAND_MAX && CAND_OK.test(c)
  // NOTE 2026-12 : tri par type ET par famille (§14.2 pas 5) : hôte IPv4 ou .local, srflx IPv4, hôte IPv6, srflx IPv6,
  //   prflx. Avant, les adresses IPv6 d'un téléphone passaient devant son srflx IPv4 et la borne de 12 le coupait.
  //   L'adresse n'est lue que pour sa famille (un « : » dit IPv6), jamais gardée.
  function candRank(c) {
    const f = c.split(' ')
    const type = String(f[7]).toLowerCase()
    if (type === 'prflx') return 4
    const v6 = String(f[4]).indexOf(':') >= 0
    return (type === 'srflx' ? 1 : 0) + (v6 ? 2 : 0)
  }
  // Même adresse, même port et même type : un doublon (deux fondations pour un même chemin), retiré.
  const candKey = (c) => c.split(' ').slice(4, 8).join(' ').toLowerCase()
  function sortCands(list) {
    const seen = new Set()
    return list.filter((c) => { const key = candKey(c); if (seen.has(key)) return false; seen.add(key); return true })
      .sort((a, b) => candRank(a) - candRank(b))
  }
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
    try { if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.oniceconnectionstatechange = null; pc.close() } } catch (err) { /* déjà fermé */ }
  }
  // Candidat posé avec sdpMid '0' : une seule section média, celle du canal (§14.2 pas 5).
  // NOTE 2026-12 : un rejet était avalé sans trace (cause 26) ; il est compté par nom d'erreur (`candRejected`).
  function addCand(pc, c, onReject) {
    const fail = (err) => { if (onReject) onReject(String((err && err.name) || 'Error').slice(0, 40)) }
    try {
      Promise.resolve(pc.addIceCandidate({ candidate: c, sdpMid: '0' })).catch(fail)
    } catch (err) { fail(err) }
  }
  // Empreinte DTLS d'une description : la ligne a=fingerprint, qui dit si une offre vient de la même connexion (R3).
  function printOf(sdp) {
    const m = typeof sdp === 'string' ? /^a=fingerprint:\s*(.+?)\s*$/im.exec(sdp) : null
    return m ? m[1].toLowerCase() : null
  }
  // Adresse privée (RFC 1918, IPv6 fc00::/7 et fe80::/10) ; 100.64/10, le CGNAT des opérateurs, ne l'est pas.
  function isPrivate(addr) {
    const a = String(addr || '').toLowerCase()
    if (a.indexOf(':') >= 0) return /^f[cd][0-9a-f]{0,2}:/.test(a) || /^fe[89ab][0-9a-f]?:/.test(a)
    const p = a.split('.').map(Number)
    if (p.length !== 4 || p.some((x) => !Number.isInteger(x))) return false
    return p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168)
  }
  const TYPES = ['host', 'srflx', 'prflx']
  const typeOf = (c) => (c && TYPES.indexOf(c.candidateType) >= 0 ? c.candidateType : null)
  const addrOf = (c) => (c && (c.address || c.ip)) || ''
  // Lecture d'un rapport getStats : paire retenue, candidats par type, et deux booléens tirés des adresses srflx
  // (même adresse publique des deux côtés ; srflx des deux côtés). Les adresses ne sortent pas de cette fonction.
  function scan(rep) {
    const all = new Map()
    if (rep && typeof rep.forEach === 'function') rep.forEach((r) => { if (r && r.id !== undefined) all.set(r.id, r) })
    let pair = null
    for (const r of all.values()) if (r.type === 'transport' && r.selectedCandidatePairId) pair = all.get(r.selectedCandidatePairId) || pair
    if (!pair) for (const r of all.values()) if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.selected || r.nominated)) { pair = r; break }
    const cands = { local: { host: 0, mdns: 0, srflx: 0, prflx: 0 }, remote: { host: 0, mdns: 0, srflx: 0, prflx: 0 } }
    const pub = { local: new Set(), remote: new Set() }
    let failed = 0
    let succeeded = 0
    let betterHost = false
    for (const r of all.values()) {
      if (r.type === 'local-candidate' || r.type === 'remote-candidate') {
        const side = r.type === 'local-candidate' ? 'local' : 'remote'
        const t = typeOf(r)
        const addr = addrOf(r)
        if (t === 'host') cands[side][!addr || /\.local$/i.test(addr) ? 'mdns' : 'host']++
        else if (t) cands[side][t]++
        if (t === 'srflx' && addr) pub[side].add(String(addr).toLowerCase())
      } else if (r.type === 'candidate-pair') {
        if (r.state === 'failed') failed++
        if (r.state === 'succeeded') {
          succeeded++
          const both = typeOf(all.get(r.localCandidateId)) === 'host' && typeOf(all.get(r.remoteCandidateId)) === 'host'
          if (both && r !== pair) betterHost = true
        }
      }
    }
    let same = false
    for (const a of pub.local) if (pub.remote.has(a)) same = true
    const lc = pair ? all.get(pair.localCandidateId) : null
    const rc = pair ? all.get(pair.remoteCandidateId) : null
    return { pair, lc, rc, cands, failed, succeeded, betterHost, same, both: pub.local.size > 0 && pub.remote.size > 0 }
  }
  // Chemin réel du lien (§14.2 bis, Chemin) : { kind, local, remote, rtt, betterHost, failed, cands }. Fonction pure.
  // NOTE 2026-12 : remplace pathOf, qui ne disait que le type du côté non « host » : un prflx privé (même Wi-Fi) et un
  //   srflx par Internet s'y confondaient. Décision du propriétaire (2026-12-01) : l'adresse d'un candidat est lue le
  //   temps d'en tirer deux booléens (privée ; même adresse publique des deux côtés), puis oubliée.
  function routeOf(rep) {
    const s = scan(rep)
    const local = typeOf(s.lc)
    const remote = typeOf(s.rc)
    let kind = null
    // NOTE 2026-12 (constat W-1) : libwebrtc (Chrome, Edge, Safari) n'expose jamais l'adresse d'un prflx distant, ni
    //   celle d'un prflx local caché par mDNS. Une paire host↔prflx du même Wi-Fi (nom .local non résolu) passait pour
    //   « internet » et D1 relançait pour rien. Un prflx sans adresse lisible rend le chemin inconnu (kind null) : libellé
    //   neutre, ni D1 ni D5 ; D2, D3 et D4 restent, et D7 : la manette, qui lit le srflx de l'écran, demande alors la
    //   réparation. Un prflx privé lisible (autre moteur) compte encore pour local.
    const blind = (c) => typeOf(c) === 'prflx' && (!addrOf(c) || /\.local$/i.test(String(addrOf(c))))
    if (s.pair && !blind(s.lc) && !blind(s.rc)) {
      const priv = (c) => typeOf(c) === 'prflx' && isPrivate(addrOf(c))
      // Adresse publique d'un candidat de la paire (srflx, ou prflx non privé), lue pour la comparer, jamais gardée.
      const pubOf = (c) => {
        const t = typeOf(c)
        const a = String(addrOf(c)).toLowerCase()
        return a && !/\.local$/.test(a) && (t === 'srflx' || (t === 'prflx' && !isPrivate(a))) ? a : ''
      }
      // NOTE 2026-12 (constat D1) : 'box' se juge sur la paire retenue seule. `same` porte sur tous les srflx du rapport,
      //   et une paire 4G encore retenue passait pour « par la box » dès qu'un srflx Wi-Fi d'une génération ratée y
      //   figurait (réparation comptée avec gain). `same` ne sert plus qu'à causeOf, quand aucune paire n'a réussi.
      if ((local === 'host' && remote === 'host') || priv(s.lc) || priv(s.rc)) kind = 'local'
      else {
        const a = pubOf(s.lc)
        kind = a && a === pubOf(s.rc) ? 'box' : 'internet'
      }
    }
    const r = s.pair && s.pair.currentRoundTripTime
    const rtt = typeof r === 'number' && isFinite(r) ? tenth(r * 1000) : null
    return { kind, local: s.pair ? local : null, remote: s.pair ? remote : null, rtt, betterHost: s.betterHost, failed: s.failed, cands: s.cands }
  }
  // Cause d'une tentative restée sans canal, d'après son dernier rapport (§14.2 bis, Causes) ; `got` : candidats
  // reçus de l'autre côté pendant la tentative. 'nortc', 'size' et 'answer' sont posés ailleurs, avant celle-ci.
  function causeOf(rep, got) {
    if (!got) return 'nocand'
    const s = scan(rep)
    if (s.succeeded) return 'timeout'
    if (s.same) return 'samenat'
    return s.both ? 'othernet' : 'timeout'
  }

  // Écran hôte : une connexion par siège, créée pour ce pid à son `hello` (§14.2 pas 3). Le filtre d'un siège survit
  // aux tentatives : il ne repart de zéro qu'au `pj` (reset) ou au départ du joueur (drop).
  function host(opts) {
    const send = opts.send
    const onInput = opts.onInput
    const ice = Array.isArray(opts.iceServers) ? opts.iceServers : []
    // repair (2026-12) : faux, l'écran ne répare jamais (interrupteur DIRECT_REPAIR de config.js, §14.1).
    const repairOn = opts.repair !== false
    const seats = new Map()
    // mirSent : bandes parties par 'mir' ; mirRefused : canaux 'mir' fermés pour un message autre que le bonjour.
    // repairs, repaired, rollbacks, hints, candRejected (2026-12) : offres de réparation parties, réparations avec gain,
    // réponses jamais venues, demandes [-3, why] lues, rejets de addIceCandidate par nom d'erreur.
    const st = { attempts: 0, opened: 0, failed: 0, direct: 0, relay: 0, duplicates: 0, late: 0, replays: 0, rtt: null, mirSent: 0, mirRefused: 0,
      repairs: 0, repaired: 0, rollbacks: 0, hints: 0, candRejected: {} }
    let paused = false
    let closed = false
    let nextId = 0
    let jumps = 0

    // `last` : dernier état appliqué ; `gap` : numéros sautés en attente de leur copie ; `hold` : entrée sans numéro
    // retenue ; `conn` : connexion de la manette redite par `pj` (`c`, §14.3 règle 3) ; `arr` et `leads` : arrivées
    // d'un même numéro par chaque chemin, pour l'avance du canal (seat()).
    // Champs qui survivent aux connexions (2026-12) : `v`, `why`, `helloAt`, `attempts`, `failed`, `repairs`,
    // `repaired`, `relayBlocks`, `candRejected` ; série D1 et D5 (`tries`, `nextAt`, `resetAt`), dernière offre de
    // réparation (`offerAt`), déclencheur D2 ou D4 bridé en attente (`pend`), dernier passage par le relais (`relayAt`).
    function seatOf(pid) {
      let seat = seats.get(pid)
      if (!seat) {
        seat = { pid, filter: freshState(), pc: null, ch: null, mch: null, mirOk: false, id: 0, last: [0, 0, 0], gap: [], hold: 0, held: null, conn: undefined,
          rtt: null, path: null, pathAt: -Infinity, arr: new Map(), leads: [],
          kind: null, local: null, remote: null, gen: 0, repairing: false, stuck: false, everOpen: false, echoAt: null,
          v: null, why: null, helloAt: null, attempts: 0, failed: 0, repairs: 0, repaired: 0, relayBlocks: 0, candRejected: 0,
          tries: 0, nextAt: -Infinity, resetAt: -Infinity, offerAt: -Infinity, pend: null, pendTimer: 0, relayAt: -Infinity,
          cands: null, notLocal: 0, better: 0, discTimer: 0, repTimer: 0, gainTimers: [], d4Timer: 0 }
        seats.set(pid, seat)
      }
      return seat
    }
    // Rejet d'un candidat distant, compté au siège et par nom d'erreur pour stats() (cause 26).
    function rejected(seat, name) {
      seat.candRejected++
      st.candRejected[name] = (st.candRejected[name] || 0) + 1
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
      if (failure && !seat.open) { st.failed++; seat.failed++ }
      clearTimeout(seat.timer)
      clearTimeout(seat.probeTimer)
      clearTimeout(seat.discTimer)
      clearTimeout(seat.repTimer)
      for (const t of seat.gainTimers) clearTimeout(t)
      shut(seat.pc, seat.ch, seat.mch)
      Object.assign(seat, { pc: null, ch: null, mch: null, mirOk: false, id: 0, open: false, rtt: null, path: null,
        kind: null, local: null, remote: null, gen: 0, repairing: false, stuck: false, everOpen: false, echoAt: null,
        cands: null, notLocal: 0, better: 0, discTimer: 0, repTimer: 0, gainTimers: [] })
    }
    // Échec d'une tentative : jamais ouverte, sa cause est tirée d'un dernier getStats borné à CAUSE_MS (§14.2 bis,
    // Causes), puis elle est fermée et comptée ; déjà ouverte, elle est fermée sans échec, comme en 2.8.0.
    // NOTE 2026-12 : aucune cause n'était gardée, et l'alerte du salon disait la même chose pour tous les blocages.
    function failAttempt(seat, pc) {
      if (seat.pc !== pc || seat.closing === pc) return
      if (seat.open || seat.everOpen) return end(seat, true)
      if (seat.offered && !seat.answered) { seat.why = 'answer'; return end(seat, true) }
      seat.closing = pc
      let done = false
      const finish = (rep) => {
        if (done) return
        done = true
        if (seat.closing === pc) seat.closing = null
        if (seat.pc !== pc) return
        seat.why = causeOf(rep, seat.got)
        // NOTE 2026-12 (constat D6) : les candidats par type du rapport lu à l'échec restent sur le siège, comme why,
        //   jusqu'à la prochaine ouverture : end() les effaçait, et ?net=1 ne montrait rien pour expliquer un échec.
        const cands = rep ? routeOf(rep).cands : null
        end(seat, true)
        seat.cands = cands
      }
      const t = setTimeout(() => finish(null), CAUSE_MS)
      if (typeof pc.getStats !== 'function') { clearTimeout(t); return finish(null) }
      Promise.resolve().then(() => pc.getStats()).then((rep) => { clearTimeout(t); finish(rep) }, () => { clearTimeout(t); finish(null) })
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
    // NOTE 2026-12 : relu par le module lui-même (sonde de l'hôte, toutes les 2 s), et non plus seulement quand shell.js
    //   appelle seat() : D1 et D5 en dépendent. `force` (relevés de R6) passe outre PATH_MS ; `then` reçoit la route.
    function readPath(seat, force, then) {
      const pc = seat.pc
      const now = clock()
      if (!pc || typeof pc.getStats !== 'function' || (!force && now - seat.pathAt < PATH_MS)) return
      if (!force) seat.pathAt = now
      Promise.resolve().then(() => pc.getStats()).then((rep) => {
        if (seat.pc !== pc) return
        const r = routeOf(rep)
        // `path` garde le sens de la 2.8.0 pour un shell.js d'avant : 'host', sinon le type du côté qui ne l'est pas.
        const t = [r.local, r.remote].find((x) => x && x !== 'host') || r.local
        Object.assign(seat, { kind: r.kind, local: r.local, remote: r.remote, path: t || null, cands: r.cands })
        if (then) return then(r)
        if (!seat.open || seat.repairing) return
        // D1 et D5 : deux relevés de suite (§14.2 bis), jamais pour un chemin déjà local.
        seat.notLocal = r.kind && r.kind !== 'local' ? seat.notLocal + 1 : 0
        seat.better = r.betterHost && r.kind !== 'local' ? seat.better + 1 : 0
        if (seat.notLocal >= 2) tryRepair(seat, 'd1')
        else if (seat.better >= 2) tryRepair(seat, 'd5')
      }).catch(() => { /* chemin inconnu */ })
    }
    // Contrôles communs d'une réparation (§14.2 bis, Règles communes) ; vrai : repair() peut partir maintenant.
    // D2 et D4 bridés par REPAIR_GAP_MS sont gardés et rejoués une fois à l'échéance ; D1, D3 et D5 seront relus.
    function tryRepair(seat, cause) {
      const now = clock()
      const pc = seat.pc
      if (!repairOn || closed || !pc || !seat.everOpen || seat.stuck || seat.closing === pc) return false
      if (!(seat.v >= PAD_V)) return false
      if (pc.connectionState === 'closed' || pc.signalingState === 'closed') return false
      const series = cause === 'd1' || cause === 'd5'
      // D7 suit la série tenue par la manette : jamais en pause, comme D1, mais sans la série de l'écran.
      if (paused && (series || cause === 'd7' || seat.relayBlocks >= 2)) return false
      if (series && (seat.kind === 'local' || now < seat.nextAt)) return false
      // NOTE 2026-12 (constat W3) : une réparation en vol a toujours son offre à moins de REPAIR_GAP_MS ; un D2 ou un D4
      //   qui y tombait était perdu (un changement de réseau donne un hint et une reconnexion du WebSocket presque
      //   ensemble, et l'offre du premier se perd souvent dans la bascule). Il est gardé comme un déclencheur bridé, et
      //   jamais rejoué sur une autre connexion que la sienne.
      if (seat.repairing || now - seat.offerAt < REPAIR_GAP_MS) {
        if (cause === 'd2' || cause === 'd4') {
          seat.pend = cause
          clearTimeout(seat.pendTimer)
          seat.pendTimer = setTimeout(() => { const c = seat.pend; seat.pend = null; seat.pendTimer = 0; if (c && seat.pc === pc) tryRepair(seat, c) },
            Math.max(1, Math.ceil(seat.offerAt + REPAIR_GAP_MS - now)))
        }
        return false
      }
      repair(seat, cause)
      return true
    }
    // R1 et R2 (§14.2 bis) : nouvelle génération ICE sur la MÊME connexion ; 'in', 'mir', le filtre et le miroir restent.
    function repair(seat, cause) {
      const pc = seat.pc
      nextId = nextId >= N_MAX ? 1 : nextId + 1
      const id = nextId
      newGen(seat, id)
      clearTimeout(seat.pendTimer)
      clearTimeout(seat.repTimer)
      for (const t of seat.gainTimers) clearTimeout(t)
      Object.assign(seat, { repairing: true, repCause: cause, before: seat.kind, gen: seat.gen + 1, offerAt: clock(), answerAt: null,
        pend: null, pendTimer: 0, notLocal: 0, better: 0, gainTimers: [] })
      seat.repairs++
      st.repairs++
      seat.repTimer = setTimeout(() => rollback(seat, pc, id), REPAIR_MS)
      Promise.resolve().then(() => pc.createOffer({ iceRestart: true })).then((o) => pc.setLocalDescription(o)).then(() => {
        if (seat.pc !== pc || seat.id !== id) return
        const sdp = pc.localDescription && pc.localDescription.sdp
        if (typeof sdp !== 'string' || sdp.length > OFFER_SDP) return rollback(seat, pc, id)
        offer(seat, id, sdp)
      }).catch(() => rollback(seat, pc, id))
    }
    // R5 : aucune réponse en REPAIR_MS (ou offre impossible) : rollback, sans fermeture ni échec compté. Un rollback qui
    // lève rend la connexion `stuck` : plus aucune réparation sur elle (une connexion neuve, hors manche, l'efface).
    // NOTE 2026-12 (constat W-2) : une réponse reçue juste avant REPAIR_MS a sa pose encore en cours ; un rollback mis en
    //   file derrière elle levait (état déjà 'stable') et rendait `stuck` une connexion bien réparée. Réponse en cours de
    //   pose : sa fin tranche, et un rollback forcé ne part qu'après ANSWER_WAIT_MS si elle ne finit jamais.
    function rollback(seat, pc, id, force) {
      if (seat.pc !== pc || seat.id !== id || !seat.repairing) return
      clearTimeout(seat.repTimer)
      if (seat.answered && !force) {
        seat.repTimer = setTimeout(() => rollback(seat, pc, id, true), ANSWER_WAIT_MS)
        return
      }
      Object.assign(seat, { repTimer: 0, repairing: false, id: 0 })
      st.rollbacks++
      if (paused) seat.relayBlocks++
      noGain(seat)
      const after = () => { if (seat.pc === pc) settle(seat, pc) }
      if (pc.signalingState && pc.signalingState !== 'have-local-offer') return after()
      Promise.resolve().then(() => pc.setLocalDescription({ type: 'rollback' }))
        .catch(() => { if (seat.pc === pc && pc.signalingState !== 'stable') seat.stuck = true }).then(after)
    }
    // Fin d'une réparation : une connexion passée à `failed` ou `closed` pendant REPAIR_MS n'est jugée qu'ici (R5).
    function settle(seat, pc) {
      const dead = (s) => s === 'failed' || s === 'closed'
      if (dead(pc.connectionState) || dead(pc.iceConnectionState)) end(seat, true)
    }
    // Essai D1 ou D5 resté sans gain : écart croissant avant le suivant, puis REPAIR_SLOW_MS après REPAIR_TRIES.
    function noGain(seat) {
      if (seat.repCause !== 'd1' && seat.repCause !== 'd5') return
      seat.tries = Math.min(REPAIR_TRIES, seat.tries + 1)
      seat.nextAt = clock() + (seat.tries >= REPAIR_TRIES ? REPAIR_SLOW_MS : REPAIR_BACKOFF[seat.tries - 1])
    }
    // R6 : chemin relu 2 s puis 5 s après la réponse. Gain : `kind` de meilleur rang qu'avant, ou, pour D3 et D4, un écho
    // de la sonde revenu après la réponse. Un gain remet la série D1 et D5 à zéro.
    const RANK = { local: 3, box: 2, internet: 1 }
    function watchGain(seat, pc, gen) {
      const judgeAt = (last) => {
        if (seat.pc !== pc || seat.gen !== gen) return
        const look = () => {
          if (seat.pc !== pc || seat.gen !== gen || seat.gained) return
          const better = (RANK[seat.kind] || 0) > (RANK[seat.before] || 0)
          const echo = (seat.repCause === 'd3' || seat.repCause === 'd4') && seat.echoAt !== null && seat.echoAt > seat.answerAt
          if (better || echo) {
            seat.gained = true
            seat.repaired++
            st.repaired++
            seat.tries = 0
            seat.nextAt = -Infinity
          } else if (last) noGain(seat)
        }
        if (typeof pc.getStats === 'function') readPath(seat, true, look)
        else look()
      }
      seat.gained = false
      seat.gainTimers = GAIN_AT.map((ms, i) => setTimeout(() => judgeAt(i === GAIN_AT.length - 1), ms))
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
      seat.attempts++
      Object.assign(seat, { pc, ch, mch, mirOk: false, open: false, win: 0, count: 0, probed: false, probeAt: 0, probeTimer: 0, rtt: null, path: null,
        pathAt: -Infinity, gen: 1, stuck: false, repairing: false, everOpen: false, echoAt: null, openAt: null, tries: 0, nextAt: -Infinity })
      newGen(seat, id)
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
      const fail = () => { if (mine()) failAttempt(seat, pc) }
      // NOTE 2026-12 : pendant une réparation, une connexion `failed` n'est jugée qu'à la fin de REPAIR_MS (R5) : la
      //   nouvelle génération peut encore la sauver. Un canal 'in' fermé, lui, l'est pour de bon.
      const failState = () => { if (mine() && !seat.repairing) failAttempt(seat, pc) }
      // Délai compté depuis l'offre pour l'hôte (§14.2 pas 7) ; la création de l'offre ne prend que quelques ms.
      seat.timer = setTimeout(fail, OPEN_MS)
      // L'id d'un candidat est celui de la génération en cours, lu à l'envoi (jamais figé à la création, 2026-12).
      pc.onicecandidate = (ev) => {
        const c = ev.candidate && ev.candidate.candidate
        if (!mine() || !candOk(c) || !seat.id) return
        if (!seat.offered || clock() < seat.sortUntil) { if (seat.out.length < 2 * CANDS_PER_SIDE) seat.out.push(c); return }
        sendCand(seat, c)
      }
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') failState() }
      // D3 : `disconnected` depuis DISC_MS ; `connected` ou `completed` l'annule (§14.2 bis).
      pc.oniceconnectionstatechange = () => {
        if (!mine()) return
        const s = pc.iceConnectionState
        if (s === 'disconnected') {
          if (!seat.discTimer) seat.discTimer = setTimeout(() => { seat.discTimer = 0; if (mine() && pc.iceConnectionState === 'disconnected') tryRepair(seat, 'd3') }, DISC_MS)
        } else {
          clearTimeout(seat.discTimer)
          seat.discTimer = 0
          if (s === 'failed' || s === 'closed') failState()
        }
      }
      // Sonde de l'hôte toutes les 2 s tant que le canal est ouvert ; la première part à la première sonde de la manette.
      // Le même tour relit le chemin (PATH_MS) et garde l'écho : sans écho depuis ECHO_DEAD_MS, `rtt` passe à null, et
      // D3 répare si le relais, lui, entend encore ce siège.
      const tick = () => {
        if (!mine() || !seat.open) return
        const now = clock()
        if (now - (seat.echoAt !== null ? seat.echoAt : seat.openAt) > ECHO_DEAD_MS) {
          seat.rtt = null
          if (now - seat.relayAt < ECHO_DEAD_MS) tryRepair(seat, 'd3')
        }
        hostProbe(seat)
        readPath(seat)
        seat.probeTimer = setTimeout(tick, PROBE_MS)
      }
      ch.onopen = () => {
        if (!mine()) return
        clearTimeout(seat.timer)
        // Les candidats gardés d'un échec (constat D6) s'effacent avec why : le premier relevé du canal les remplace.
        Object.assign(seat, { open: true, everOpen: true, why: null, cands: null, openAt: clock() })
        st.opened++
        seat.probeTimer = setTimeout(tick, PROBE_MS)
      }
      ch.onclose = fail
      ch.onmessage = (ev) => { if (mine()) read(seat, ev.data) }
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => {
        const sdp = pc.localDescription && pc.localDescription.sdp
        if (!mine()) return
        if (typeof sdp !== 'string' || sdp.length > OFFER_SDP) return fail()
        offer(seat, id, sdp)
      }).catch(fail)
    }
    // État d'une génération ICE (2026-12) : il vit dans le siège et repart de zéro à chaque offre, réparation comprise.
    // `out` garde les candidats nés avant l'envoi de l'offre (la manette ne connaît l'id qu'avec elle) et pendant les
    // SORT_MS qui suivent, pour les trier ; `keys` retire les doublons.
    function newGen(seat, id) {
      clearTimeout(seat.sortTimer)
      Object.assign(seat, { id, ready: false, answered: false, offered: false, queue: [], got: 0, sent: 0, out: [], keys: new Set(), sortTimer: 0, sortUntil: 0 })
    }
    function sendCand(seat, c) {
      const key = candKey(c)
      if (seat.sent >= CANDS_PER_SIDE || seat.keys.has(key)) return
      seat.keys.add(key)
      seat.sent++
      send(seat.pid, { k: 'ice', id: seat.id, c })
    }
    function flushCands(seat) {
      seat.sortTimer = 0
      for (const c of sortCands(seat.out.splice(0))) sendCand(seat, c)
    }
    function offer(seat, id, sdp) {
      send(seat.pid, { k: 'offer', id, sdp })
      seat.offered = true
      flushCands(seat)
      seat.sortUntil = clock() + SORT_MS
      seat.sortTimer = setTimeout(() => { if (seat.id === id) flushCands(seat) }, SORT_MS)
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
        if (seat.probed && msg.echo === Math.floor(seat.probeAt)) { seat.rtt = tenth(now - seat.probeAt); seat.echoAt = now }
        return
      }
      if (msg.hint !== undefined) {
        st.hints++
        // D7 : n'agit que sur un chemin que l'écran ne sait pas lire (kind null) ; lu « internet » ou « box », D1 s'en
        // charge déjà, et lu « local », l'écran en croit sa propre paire.
        if (msg.hint === HINT_PATH) { if (seat.kind === null) tryRepair(seat, 'd7'); return }
        // D2 : la manette a vu son réseau changer (ou revient au premier plan, ou n'entend plus nos échos).
        if (now - seat.resetAt >= HINT_RESET_MS) { seat.resetAt = now; seat.tries = 0 }
        tryRepair(seat, 'd2')
        return
      }
      if (!msg.k) arrive(seat, msg.n, now, true)
      // v1.10 (Q1-22) : le numéro part avec l'entrée, pour l'accusé que l'écran renvoie par ce même canal (ack).
      if (take(seat, msg.n, msg.s, true, now, msg.k)) onInput(seat.pid, msg.s, msg.n)
    }
    // `hello` (§14.2 pas 3) : `v` lu ; à `v` 0, aucune connexion (`nortc`) ; sinon connexion neuve, comme en 2.8.0.
    // NOTE 2026-12 (constats W2, C1 et C2) : la réparation D6 d'une connexion encore vivante est retirée. Une manette v2
    //   ferme la sienne avant tout hello : l'offre D6 trouvait une connexion neuve et finissait en R3 bis (deux
    //   négociations dans la même fenêtre du relais), et un hello reçu pendant une réparation attendait son rollback.
    function hello(seat, d) {
      seat.helloAt = clock()
      seat.v = Number.isInteger(d.v) ? d.v : 1
      if (seat.v === 0) { seat.why = 'nortc'; return }
      // NOTE 2026-12 (constat D7) : un hello à v ≥ 1 prouve WebRTC ; le nortc d'une page d'avant, rechargée sur le même
      //   pid, ne vaut plus (l'alerte disait « ne permet pas le lien direct » pendant la tentative).
      if (seat.why === 'nortc') seat.why = null
      if (paused || !supported()) return
      start(seat)
    }
    // Réponse à notre offre. Réparation : R3 bis si l'empreinte a changé (la manette a répondu depuis une connexion
    // neuve) ; sinon la réponse est posée sur la même connexion et le gain se juge ensuite (R6).
    function answer(seat, sdp) {
      const pc = seat.pc
      const id = seat.id
      const fix = seat.repairing
      if (fix) {
        const theirs = printOf(pc.remoteDescription && pc.remoteDescription.sdp)
        const fresh = printOf(sdp)
        if (theirs && fresh && theirs !== fresh) {
          end(seat, false)
          if (!paused) start(seat)
          return
        }
      }
      seat.answered = true
      let set
      try { set = Promise.resolve(pc.setRemoteDescription({ type: 'answer', sdp })) } catch (err) { set = Promise.reject(err) }
      set.then(() => {
        if (seat.pc !== pc || seat.id !== id) return
        seat.ready = true
        for (const c of seat.queue.splice(0)) addCand(pc, c, (name) => rejected(seat, name))
        if (!fix || !seat.repairing) return
        clearTimeout(seat.repTimer)
        Object.assign(seat, { repTimer: 0, repairing: false, answerAt: clock() })
        // NOTE 2026-12 (constat W1) : une réponse reçue en pause prouve que le relais passe les rtc en manche (celui de la
        //   2.8.0 les jette tous) ; les silences d'avant ne venaient pas de lui (WebSocket du téléphone coupé, page figée).
        if (paused) seat.relayBlocks = 0
        watchGain(seat, pc, seat.gen)
        // Une connexion déjà `failed` avant la réparation n'est jugée qu'à la fin de REPAIR_MS (R5) : la nouvelle
        // génération a jusque-là pour la rétablir.
        seat.repTimer = setTimeout(() => { seat.repTimer = 0; if (seat.pc === pc && !seat.repairing) settle(seat, pc) },
          Math.max(1, Math.ceil(seat.offerAt + REPAIR_MS - clock())))
      }).catch(() => {
        if (seat.pc !== pc) return
        if (fix) rollback(seat, pc, id, true)
        else end(seat, true)
      })
    }
    function onRelay(msg) {
      if (!msg || msg.t !== 'rtc') return false
      const d = msg.d
      if (closed || !d || typeof d !== 'object' || !Number.isInteger(msg.pid)) return true
      const seat = seats.get(msg.pid)
      if (seat) seat.relayAt = clock()
      if (d.k === 'hello') hello(seatOf(msg.pid), d)
      else if (seat && seat.pc && seat.id && d.id === seat.id) {
        if (d.k === 'answer' && !seat.ready && !seat.answered && typeof d.sdp === 'string' && d.sdp.length <= ANSWER_BYTES) answer(seat, d.sdp)
        else if (d.k === 'ice' && typeof d.c === 'string' && d.c.length <= CAND_MAX && ++seat.got <= CANDS_PER_SIDE) {
          if (seat.ready) addCand(seat.pc, d.c, (name) => rejected(seat, name))
          else seat.queue.push(d.c)
        }
      }
      return true
    }
    return {
      onRelay,
      /*
       * v1.10 (Q1-22, PROTOCOL §21.5) : accusé { t: 'ack', n, step } d'une entrée appliquée, par le canal 'in' du siège
       * seulement (jamais par le relais). Une manette d'avant le jette (hear n'y lit que des tableaux de 2).
       */
      ack: (pid, m) => {
        const seat = seats.get(pid)
        if (!seat || !seat.open || !seat.ch || !m || !isN(m.n) || !Number.isInteger(m.step) || m.step < 0) return false
        tx(seat, JSON.stringify({ t: 'ack', n: m.n, step: m.step }))
        return true
      },
      input: (pid, s, n) => {
        const seat = seatOf(pid)
        const now = clock()
        seat.relayAt = now
        if (seat.open && isN(n)) arrive(seat, n, now, false)
        return take(seat, n, s, false, now, 0)
      },
      // Mesures d'un siège pour l'affichage et l'essai réel : null pour un siège inconnu ; lead = médiane de l'avance du
      // canal sur le relais (ms), path = type du chemin ICE, lastDirectAt = dernière entrée numérotée reçue par le canal.
      // Champs du 2026-12 (§14.1) : chemin réel, réparations, cause, candidats ; aucune adresse.
      seat: (pid) => {
        const seat = seats.get(pid)
        if (!seat) return null
        if (seat.open) readPath(seat)
        const now = clock()
        const at = seat.filter.directAt
        // mir : bonjour reçu et 'mir' ouvert, file pleine ou non (mirReady dit si une bande peut partir maintenant).
        const mir = !!(seat.open && seat.mirOk && seat.mch && seat.mch.readyState === 'open')
        const echoAge = seat.echoAt !== null ? Math.round(now - seat.echoAt) : null
        // NOTE 2026-12 : la dernière valeur restait affichée après la mort du chemin (« Direct · 12 ms » périmé).
        const rtt = seat.open && echoAge !== null && echoAge <= ECHO_DEAD_MS ? seat.rtt : null
        const cands = seat.cands ? JSON.parse(JSON.stringify(seat.cands)) : null
        return { open: !!seat.open, rtt, lead: pct(seat.leads, 50), path: seat.path, lastDirectAt: at === -Infinity ? null : at, mir,
          kind: seat.kind, local: seat.local, remote: seat.remote, gen: seat.gen, repairs: seat.repairs, repaired: seat.repaired,
          repairing: !!seat.repairing, stuck: !!seat.stuck, relayBlocks: seat.relayBlocks, v: seat.v, why: seat.why,
          attempts: seat.attempts, failed: seat.failed, cands, candRejected: seat.candRejected, echoAge, helloAt: seat.helloAt }
      },
      mirReady,
      mir,
      // `conn` : le `c` du `pj` (§14.3 règle 3). Même connexion de la manette (pj redit à la reprise de l'hôte ou pour
      // un nouveau nom) : rien ne repart de zéro. Sans `conn` (ancien relais), remise à zéro à chaque pj, comme avant.
      reset: (pid, conn) => {
        const known = Number.isInteger(conn)
        const seat = known ? seatOf(pid) : seats.get(pid)
        if (!seat || (known && seat.conn === conn)) return
        const prev = seat.conn
        seat.conn = known ? conn : undefined
        // NOTE 2026-12 (constat D-stale-3) : un WebSocket reconnecté dit que le téléphone a pu changer de réseau (suivre le
        //   conseil, rejoindre le Wi-Fi) : la cause du dernier échec ne vaut plus. Pas à chaque hello : la manette redit
        //   hello d'elle-même après chaque échec, et l'alerte du salon perdait sa cause la plupart du temps.
        if (known && Number.isInteger(prev) && !seat.open && seat.why !== 'nortc') seat.why = null
        // Une nouvelle connexion suit : le neutre retenu de l'ancienne s'applique avant ses entrées.
        flushHold(seat)
        Object.assign(seat, { filter: freshState(), gap: [], last: [0, 0, 0], arr: new Map() })
        // D4 (2026-12) : le WebSocket du téléphone s'est reconnecté, souvent sur un autre réseau ; réparation 1 s après,
        // et la série D1 et D5 repart de zéro. Une page rechargée répond depuis une connexion neuve : R3 bis.
        if (known && Number.isInteger(prev) && seat.pc && seat.everOpen) {
          clearTimeout(seat.d4Timer)
          seat.d4Timer = setTimeout(() => { seat.d4Timer = 0; seat.tries = 0; tryRepair(seat, 'd4') }, 1000)
        }
      },
      drop: (pid) => { const seat = seats.get(pid); if (seat) { forget(seat); seats.delete(pid) } },
      // pause(true) : les sièges sans canal ouvert sont fermés, comme avant ; une réparation en vol continue (§14.2 bis).
      // pause(false) remet `relayBlocks` à 0 : au podium, D1 reprend la main.
      // NOTE 2026-12 (constat P1) : la sortie de pause rend aussi un essai D1 ou D5 immédiat, série gardée (`tries`
      //   inchangé). Un téléphone passé au Wi-Fi en pleine manche sans rien signaler restait sinon par Internet jusqu'à
      //   l'essai lent suivant, souvent au-delà de la manche d'après ; la manette fait de même pour D7 (cadence égale).
      pause: (on) => {
        const leaving = paused && !on
        paused = !!on
        for (const seat of seats.values()) {
          if (paused && !seat.open) end(seat, false)
          if (!paused) seat.relayBlocks = 0
          if (leaving && seat.kind !== 'local') seat.nextAt = -Infinity
        }
      },
      close: () => { closed = paused = true; for (const seat of seats.values()) forget(seat); seats.clear() },
      stats: () => Object.assign({}, st, { candRejected: Object.assign({}, st.candRejected) }),
    }
    // Siège qui part : plus rien d'armé pour lui.
    function forget(seat) {
      unhold(seat)
      clearTimeout(seat.pendTimer)
      clearTimeout(seat.d4Timer)
      seat.pend = null
      end(seat, false)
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
    // repairs, hints, candRejected (2026-12) : réparations répondues, demandes [-3, why] parties, rejets de
    // addIceCandidate par nom d'erreur.
    const st = { attempts: 0, opened: 0, failed: 0, direct: 0, relay: 0, duplicates: 0, late: 0, replays: 0, rtt: null, mirGot: 0,
      repairs: 0, hints: 0, candRejected: {} }
    const onMirror = typeof opts.onMirror === 'function' ? opts.onMirror : null
    const onAck = typeof opts.onAck === 'function' ? opts.onAck : null
    let pc = null
    let ch = null
    let mch = null
    let open = false
    // État de la génération ICE en cours (2026-12) : il vit dans le module, et non plus dans la fermeture de answer(),
    // pour qu'une réparation reparte de zéro sur la même connexion. `out` garde les candidats nés avant la réponse et
    // pendant les SORT_MS qui suivent ; `keys` retire les doublons.
    let id = 0
    let ready = false
    let queue = []
    let got = 0
    let sent = 0
    let out = []
    let keys = new Set()
    let answered = false
    let sortUntil = 0
    let sortTimer = 0
    let gen = 0
    let timer = 0
    let waiting = false
    let fails = 0
    // NOTE 2026-12 : `gaveUp` (abandon après deux échecs) a disparu au profit de FAIL_BACKOFF ; seul `tooBig` (réponse
    //   de plus de 900 octets) reste un abandon jusqu'au rechargement, que retry() ne lève jamais (la même réponse
    //   dépasserait encore).
    let tooBig = false
    let paused = false
    let closed = false
    // `helloAt` : dernier hello parti ; `helloTimer` : hello différé (HELLO_GAP_MS ou FAIL_BACKOFF) ; `pending` : signal
    // reçu pendant une tentative, rejoué à sa fin (son `why`).
    let helloAt = -Infinity
    let helloTimer = 0
    let backoff = false
    let pending = null
    // Chemin de sa propre connexion (routeOf), cause du dernier échec, demandes de réparation.
    let kind = null
    let local = null
    let remote = null
    let cands = null
    let why = null
    let pathAt = -Infinity
    let hintAt = -Infinity
    // Demande tombée dans les HINT_MS d'une autre : la dernière (`hintLate`) part seule à l'échéance (`hintTimer`).
    let hintLate = null
    let hintTimer = 0
    // Série D7 (askPath) : relevés de suite par une adresse publique, essais partis, heure du prochain permis.
    let aways = 0
    let askTries = 0
    let askNext = -Infinity
    let deaf = false
    let openAt = 0
    let guardTimer = 0
    // Tour de garde précédent (`guardAt`) et début du silence compté (`quietFrom`) : une page gelée repart de son retour.
    let guardAt = 0
    let quietFrom = 0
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
    // `dead` : vrai dans le seul appel qui annonce un lien mort (garde de l'écho, ECHO_KILL_MS).
    function notify(dead) {
      const s = { open, rtt: st.rtt, sub, kind: open ? kind : null, why }
      if (dead) s.dead = true
      if (onState) try { onState(s) } catch (err) { /* l'affichage ne casse pas le lien */ }
    }

    // Ferme la tentative ou le canal. Une tentative qui n'a pas ouvert compte comme échec (`failure`) ; toute fermeture
    // remet l'aller-retour et l'heure du dernier écho à null (NOTE 2026-12 : l'ancien restait affiché à la réouverture).
    function end(failure, dead) {
      const was = open
      clearTimeout(timer)
      clearTimeout(probeTimer)
      clearTimeout(guardTimer)
      clearTimeout(sortTimer)
      clearTimeout(hintTimer)
      if (failure && waiting && !open) { st.failed++; fails++ }
      waiting = open = ready = sub = false
      shut(pc, ch, mch)
      pc = ch = mch = null
      timer = probeTimer = guardTimer = sortTimer = hintTimer = 0
      hintLate = null
      newGen(0)
      gen = 0
      st.rtt = echoAt = null
      kind = local = remote = cands = null
      deaf = false
      if (was) notify(dead)
    }
    // Échec d'une tentative (fermée sans s'être ouverte) : cause tirée d'un dernier getStats borné à CAUSE_MS, un échec
    // de plus, puis hello redit seul après FAIL_BACKOFF, ou aussitôt si un signal attendait (§14.2 pas 7).
    let failing = null
    function failAttempt() {
      if (!waiting || open || failing) return
      const mine = pc
      if (!mine) return finish(null, 'timeout')
      failing = mine
      let done = false
      const fin = (rep) => {
        if (done) return
        done = true
        if (failing === mine) failing = null
        if (pc === mine && waiting && !open) finish(rep, null)
      }
      const t = setTimeout(() => fin(null), CAUSE_MS)
      if (typeof mine.getStats !== 'function') { clearTimeout(t); return fin(null) }
      Promise.resolve().then(() => mine.getStats()).then((rep) => { clearTimeout(t); fin(rep) }, () => { clearTimeout(t); fin(null) })
    }
    function finish(rep, cause) {
      why = cause || causeOf(rep, got)
      // Candidats par type du rapport lu à l'échec, gardés comme why jusqu'à la prochaine ouverture (constat D6).
      const failedCands = rep ? routeOf(rep).cands : null
      end(true)
      cands = failedCands
      notify()
      if (paused || closed) return
      if (pending !== null) { pending = null; return void hello() }
      if (fails <= FAIL_BACKOFF.length) later(FAIL_BACKOFF[fails - 1], true)
    }
    // hello différé : à l'échéance, il part si rien ne l'empêche alors (pause, canal ouvert, tentative en cours…).
    function later(ms, isBackoff) {
      clearTimeout(helloTimer)
      backoff = !!isBackoff
      helloTimer = setTimeout(() => { helloTimer = 0; backoff = false; hello() }, Math.max(1, Math.ceil(ms)))
    }
    // v: 2 annonce une manette qui sait être réparée (§14.2 pas 1). La manette ferme toujours sa connexion avant.
    function hello() {
      if (closed || tooBig || paused || open || waiting || !supported()) return false
      const now = clock()
      if (now - helloAt < HELLO_GAP_MS) { if (!helloTimer) later(helloAt + HELLO_GAP_MS - now, false); return false }
      clearTimeout(helloTimer)
      helloTimer = 0
      backoff = false
      if (pc) end(false)
      waiting = true
      helloAt = now
      st.attempts++
      // Délai compté depuis le hello pour la manette (§14.2 pas 7).
      timer = setTimeout(failAttempt, OPEN_MS)
      send({ k: 'hello', v: PAD_V })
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
      // v1.10 (Q1-22) : accusé de l'écran ; seul objet admis sur 'in', entiers seulement.
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (v.t === 'ack' && Number.isInteger(v.n) && v.n >= 0 && Number.isInteger(v.step) && v.step >= 0 && onAck) onAck(v.n, v.step)
        return
      }
      if (!Array.isArray(v) || v.length !== 2 || !isProbeTime(v[1])) return
      if (v[0] === -1) {
        try { ch.send(data) } catch (err) { return }
        if (!sub) { sub = true; notify() }
      } else if (v[0] === 0) {
        const now = clock()
        // L'heure exacte de la dernière sonde est gardée ; le message n'en porte que l'entier.
        st.rtt = tenth(now - (v[1] === Math.floor(probeAt) ? probeAt : v[1]))
        echoAt = now
        deaf = false
        notify()
      }
    }
    // Garde de l'écho (2026-12), toutes les PROBE_MS tant que le canal est ouvert : sans écho depuis ECHO_DEAD_MS,
    // `rtt` passe à null et la manette demande une réparation (hint(4), une fois par silence) ; depuis ECHO_KILL_MS et
    // hors pause, le lien est mort : fermé sans échec compté, puis onState({ open: false, dead: true }). Le même tour
    // relit le chemin de sa propre connexion, hors pause.
    function guard() {
      guardTimer = 0
      if (!open) return
      const now = clock()
      // NOTE 2026-12 (constat C8) : un tour de garde en retard de plus de 2 × PROBE_MS veut dire que la page a été gelée
      //   (iPhone dans Réglages pour rejoindre le Wi-Fi) ; le silence repart de son retour, sinon la garde fermait le
      //   canal, au premier tour après le retour, avant que D2 ou D3 ne le répare.
      if (now - guardAt > 2 * PROBE_MS) quietFrom = now
      guardAt = now
      const age = now - Math.max(echoAt !== null ? echoAt : openAt, quietFrom)
      if (age > ECHO_DEAD_MS) {
        if (st.rtt !== null) { st.rtt = null; notify() }
        if (!deaf) { deaf = true; hint(4) }
        if (age > ECHO_KILL_MS && !paused) return end(false, true)
      }
      if (!paused) readOwnPath(now)
      guardTimer = setTimeout(guard, PROBE_MS)
    }
    function readOwnPath(now) {
      const mine = pc
      if (!mine || typeof mine.getStats !== 'function' || now - pathAt < PATH_MS) return
      pathAt = now
      Promise.resolve().then(() => mine.getStats()).then((rep) => {
        if (pc !== mine || !open) return
        const r = routeOf(rep)
        const changed = r.kind !== kind
        kind = r.kind
        local = r.local
        remote = r.remote
        cands = r.cands
        if (changed) notify()
        askPath(r)
      }).catch(() => { /* chemin inconnu */ })
    }
    // D7 (§14.2 bis) : deux relevés de suite par une adresse publique (« internet » ou « box », ou chemin inconnu dont
    // un côté de la paire est srflx : les paquets traversent un NAT), hors pause : demande [-3, 5]. Même cadence que
    // D1 (REPAIR_TRIES essais espacés par REPAIR_BACKOFF, puis un par REPAIR_SLOW_MS) ; un relevé « local » remet la
    // série à zéro, comme une connexion neuve. La fin d'une manche rend un essai immédiat sans effacer la série (le
    // téléphone a pu changer de réseau pendant la manche sans rien signaler : la bascule se fait alors dès le podium,
    // et un téléphone resté en 4G ne coûte qu'une offre par manche). Jamais sur un chemin local, ni inconnu sans
    // srflx dans la paire (même Wi-Fi au mDNS raté : prflx des deux côtés).
    function askPath(r) {
      if (r.kind === 'local') { askTries = 0; askNext = -Infinity }
      const viaPublic = r.kind === 'internet' || r.kind === 'box' || (r.kind === null && (r.remote === 'srflx' || r.local === 'srflx'))
      aways = viaPublic ? aways + 1 : 0
      const now = clock()
      if (aways < 2 || paused || closed || now < askNext) return
      // Une demande partie ou gardée dans les HINT_MS (signal du téléphone, D2) répare déjà : D7 attend le relevé suivant
      // sans compter d'essai, et ne remplace jamais une demande gardée, que l'écran traite aussi en manche.
      if (now - hintAt < HINT_MS || hintLate !== null) return
      if (!hint(HINT_PATH)) return
      aways = 0
      askTries = Math.min(REPAIR_TRIES, askTries + 1)
      askNext = now + (askTries >= REPAIR_TRIES ? REPAIR_SLOW_MS : REPAIR_BACKOFF[askTries - 1])
    }
    function askReset() { aways = askTries = 0; askNext = -Infinity }
    // Génération ICE neuve (`newId` 0 : plus aucune) : tout repart de zéro sauf la connexion et ses canaux.
    function newGen(newId) {
      clearTimeout(sortTimer)
      id = newId
      ready = answered = false
      queue = []
      out = []
      keys = new Set()
      got = sent = sortTimer = sortUntil = 0
    }
    function sendCand(c) {
      const key = candKey(c)
      if (sent >= CANDS_PER_SIDE || keys.has(key)) return
      keys.add(key)
      sent++
      send({ k: 'ice', id, c })
    }
    function flushCands() {
      sortTimer = 0
      for (const c of sortCands(out.splice(0))) sendCand(c)
    }
    // Réponse partie, puis les candidats nés avant elle et dans les SORT_MS qui suivent, triés (§14.2 pas 5).
    function sendAnswer(text) {
      const mine = id
      send({ k: 'answer', id, sdp: text })
      answered = true
      flushCands()
      sortUntil = clock() + SORT_MS
      sortTimer = setTimeout(() => { if (id === mine) flushCands() }, SORT_MS)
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
      } catch (err) { shut(mine, chan, mchan); pc = ch = mch = null; return failAttempt() }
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
      newGen(offerId)
      gen = 1
      const live = () => pc === mine
      const fail = () => { if (!live()) return; if (open) end(false); else failAttempt() }
      // L'id d'un candidat est celui de la génération en cours, lu à l'envoi (2026-12) : une réparation le change.
      mine.onicecandidate = (ev) => {
        const c = ev.candidate && ev.candidate.candidate
        if (!live() || !candOk(c) || !id) return
        if (!answered || clock() < sortUntil) { if (out.length < 2 * CANDS_PER_SIDE) out.push(c); return }
        sendCand(c)
      }
      mine.onconnectionstatechange = () => { if (mine.connectionState === 'failed' || mine.connectionState === 'closed') fail() }
      // Sonde dès l'ouverture, même si l'ancien canal en a envoyé une il y a moins de 2 s : c'est elle qui appelle la
      // première sonde de l'hôte, donc les sous-positions. Un signal reçu pendant la tentative devient une demande.
      chan.onopen = () => {
        if (!live()) return
        clearTimeout(timer)
        open = true; waiting = false; fails = 0; st.opened++
        why = cands = null
        openAt = clock()
        guardAt = quietFrom = openAt
        echoAt = null
        deaf = false
        askReset()
        probeAt = -Infinity
        probe(clock())
        guardTimer = setTimeout(guard, PROBE_MS)
        notify()
        if (pending !== null) { const w = pending; pending = null; hint(w) }
      }
      chan.onclose = fail
      chan.onmessage = (ev) => { if (live()) hear(ev.data) }
      mine.setRemoteDescription({ type: 'offer', sdp }).then(() => {
        if (!live()) return
        ready = true
        for (const c of queue.splice(0)) addCand(mine, c, rejectedPad)
        return mine.createAnswer().then((a) => {
          if (!live()) return
          // Au-delà de 900 octets le relais couperait la manette : on renonce en silence, jusqu'au rechargement.
          if (oversize(a && a.sdp)) return giveUp()
          return Promise.resolve(mine.setLocalDescription(a)).then(() => {
            if (!live()) return
            const text = bare((mine.localDescription && mine.localDescription.sdp) || (a && a.sdp))
            if (oversize(text)) return giveUp()
            sendAnswer(text)
          })
        })
      }).catch(fail)
    }
    const oversize = (sdp) => typeof sdp !== 'string' || bytes({ t: 'rtc', d: { k: 'answer', id, sdp: bare(sdp) } }) > ANSWER_BYTES
    function giveUp() {
      tooBig = true
      why = 'size'
      end(false)
      notify()
    }
    function rejectedPad(name) { st.candRejected[name] = (st.candRejected[name] || 0) + 1 }
    // R3 (§14.2 bis) : offre de réparation reconnue (connexion `stable`, même empreinte DTLS que la description distante
    // en place) : posée sur la MÊME connexion, même en pause. La taille de la réponse est jugée avant de la poser : au-delà
    // de 900 octets, rollback, aucune réponse, canal intact, `tooBig`.
    function isRepair(sdp) {
      if (!pc || tooBig || !pc.remoteDescription) return false
      if (pc.signalingState !== undefined && pc.signalingState !== 'stable') return false
      const print = printOf(sdp)
      return !!print && print === printOf(pc.remoteDescription.sdp)
    }
    function reanswer(offerId, sdp) {
      const mine = pc
      newGen(offerId)
      const live = () => pc === mine && id === offerId
      Promise.resolve().then(() => mine.setRemoteDescription({ type: 'offer', sdp })).then(() => {
        if (!live()) return
        ready = true
        for (const c of queue.splice(0)) addCand(mine, c, rejectedPad)
        return mine.createAnswer().then((a) => {
          if (!live()) return
          if (oversize(a && a.sdp)) {
            tooBig = true
            why = 'size'
            return Promise.resolve().then(() => mine.setRemoteDescription({ type: 'rollback' })).catch(() => { /* l'écran fera le sien */ })
              .then(() => { if (live()) newGen(0); notify() })
          }
          return Promise.resolve(mine.setLocalDescription(a)).then(() => {
            if (!live()) return
            sendAnswer(bare((mine.localDescription && mine.localDescription.sdp) || a.sdp))
            gen++
            st.repairs++
          })
        })
      }).catch(() => { /* réparation manquée : l'écran fera son rollback (R5), le canal reste */ })
    }
    function onRelay(msg) {
      if (!msg || msg.t !== 'rtc') return false
      const d = msg.d
      if (closed || !d || typeof d !== 'object' || !isN(d.id)) return true
      if (d.k === 'offer') {
        if (typeof d.sdp !== 'string' || d.sdp.length > OFFER_SDP) return true
        // Réparation reconnue (R3) : même connexion, même en pause. Sinon la règle d'avant : offre prise seulement en
        // `waiting`, hors pause, sur une connexion neuve.
        if (isRepair(d.sdp)) reanswer(d.id, d.sdp)
        else if (waiting && !paused && !tooBig) answer(d.id, d.sdp)
      } else if (d.k === 'ice' && pc && id && d.id === id && typeof d.c === 'string' && d.c.length <= CAND_MAX && ++got <= CANDS_PER_SIDE) {
        if (ready) addCand(pc, d.c, rejectedPad)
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
    const whyOk = (w) => (Number.isInteger(w) && w >= 1 && w <= 9 ? w : 1)
    // Relance (§14.2 pas 7), l'appelant redit hello ensuite si elle rend vrai. 'signal' (réseau changé, premier plan,
    // pageshow, relais revenu) n'est jamais bridé : la série d'échecs repart de zéro et le hello différé de FAIL_BACKOFF
    // est annulé ; pendant une tentative, il est gardé et rejoué à sa fin. 'timer', ou rien (controller.js de la 2.8.0),
    // reste borné à une fois par RETRY_MS. Aucun des deux ne lève `tooBig`.
    // NOTE 2026-12 : un signal tombé dans les 30 s d'un autre, ou pendant une tentative, était perdu (cause 18).
    function retry(kind, w) {
      if (kind === 'signal') {
        fails = 0
        if (backoff) { clearTimeout(helloTimer); helloTimer = 0; backoff = false }
        if (waiting) { pending = whyOk(w); return false }
        return !(closed || tooBig || paused || open || !supported())
      }
      // Faux quand hello() refuserait de toute façon (§14.1 : vrai seulement si un hello peut suivre aussitôt) ; la
      // fenêtre de RETRY_MS n'est alors pas consommée, et la série d'échecs d'une tentative en cours reste intacte.
      if (closed || tooBig || paused || open || waiting || !supported()) return false
      const now = clock()
      if (now - retryAt < RETRY_MS) return false
      retryAt = now
      fails = 0
      return true
    }
    // Demande de réparation [-3, why] sur 'in' (§14.3), une par HINT_MS au plus ; une demande dans la fenêtre est gardée
    // (la dernière) et part seule à l'échéance, si le canal vit encore. Canal fermé : faux, l'appelant fait
    // retry('signal', why) puis hello(). Permise en pause : c'est l'écran qui décide de réparer en manche.
    // NOTE 2026-12 (constat C7) : la demande dans la fenêtre était absorbée. Le Wi-Fi rejoint juste après le retour au
    //   premier plan (Android : visibilitychange puis 'change' 3 s plus tard) était perdu, et en manche rien d'autre ne
    //   réparait tant que la 4G vivait.
    function hint(w) {
      if (closed || !open || !ch) return false
      const now = clock()
      if (now - hintAt < HINT_MS) {
        hintLate = whyOk(w)
        if (!hintTimer) {
          hintTimer = setTimeout(() => {
            hintTimer = 0
            const late = hintLate
            hintLate = null
            if (late !== null) hint(late)
          }, Math.max(1, Math.ceil(hintAt + HINT_MS - now)))
        }
        return true
      }
      try { ch.send(JSON.stringify([HINT, whyOk(w)])) } catch (err) { return false }
      hintAt = now
      st.hints++
      return true
    }
    return {
      hello,
      onRelay,
      input,
      move,
      retry,
      hint,
      // Fin de pause (podium, relais revenu) : un essai D7 immédiat, une fois par sortie de pause et non par appel.
      // NOTE 2026-12 (constats P2 et R1) : la série n'est plus remise à zéro, elle reprend où elle en était (`askTries`
      //   inchangé), comme D1 côté écran. La remettre à zéro coûtait REPAIR_TRIES offres à chaque podium pour un
      //   téléphone resté en 4G toute la soirée.
      pause: (on) => { if (paused && !on) { aways = 0; askNext = -Infinity } paused = !!on; if (paused && !open && (pc || waiting)) end(false) },
      close: () => { closed = true; clearTimeout(helloTimer); helloTimer = 0; pending = null; end(false) },
      get isOpen() { return open },
      get sub() { return sub },
      // sendWait50 et sendWait95 : attente entre le geste et l'envoi sur le canal (ms) ; warmMs : durée du préchauffage.
      // kind, local, remote, gen, why, cands (2026-12) : chemin de sa propre connexion, génération ICE, cause ; aucune adresse.
      stats: () => Object.assign({}, st, { sendWait50: pct(waits, 50), sendWait95: pct(waits, 95), warmMs, lastEchoAt: echoAt,
        kind: open ? kind : null, local: open ? local : null, remote: open ? remote : null, gen, why,
        cands: cands ? JSON.parse(JSON.stringify(cands)) : null, candRejected: Object.assign({}, st.candRejected) }),
    }
  }

  root.ArcadianDirect = { supported, warm, createFilter, routeOf, host, pad }
})(globalThis)
