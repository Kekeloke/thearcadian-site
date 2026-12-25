/*
 * Émission du miroir, côté écran hôte : fait voir la manche en cours aux téléphones spectateurs.
 * Rôle : tient la liste des spectateurs (messages view du relais, liste vidée à chaque room, que le relais fait suivre
 *   des view on de la salle), demande au bac à sable de l'hôte ses bandes et
 *   ses instantanés, et les envoie au relais : une synchronisation découpée en morceaux, puis les bandes (une tous
 *   les 2 à 6 pas, au choix du bac à sable). Avec io.direct, chaque bande part aussi, avant sa copie du relais, par
 *   le canal 'mir' du lien direct de chaque siège allumé (§14.7).
 * Contrat : PROTOCOL.md §9.3, paragraphe « Émission », §11.2 (la synchronisation porte aussi style et images),
 *   §14.6 (deux files, pompe suspendue quand le WebSocket est encombré) et §14.7 (bandes par le canal direct).
 *   globalThis.ArcadianMirrorFeed = { create({ post, send, getSync, getBuffered?, direct? }) } → { onRelay(msg),
 *   onSandbox(msg), roundStarted(), roundStopped(), stats() } ; aussi require() sous Node. getSync() rend
 *   { code, cfg } ; style et assets se lisent dans cfg (comme dans begin) ou à côté de cfg. getBuffered() rend les
 *   octets en attente d'envoi sur le WebSocket (link.buffered). direct = { ready(pid) → bool, send(pid, d) → bool } :
 *   le canal du siège est-il prêt, et d (le champ d d'un message mir) y est-il parti. stats() rend { directSent,
 *   directRefused, live } : bandes remises au canal, refus, sièges allumés. Texte de synchronisation : { code, cfg,
 *   style?, assets?, snap }.
 * Canal direct : seulement vers un pid de spectators, allumé par un instantané qui sert ce pid (la bande suivante part
 *   du point de cet instantané, donc sans trou), éteint au premier refus, à view off, à chaque début et fin de manche
 *   et quand une bande ne tient pas dans un message. Il ne porte que des bandes, jamais l'arrêt ni les morceaux. Le
 *   relais porte toujours tout, canal ou non (autant de send()) : le téléphone garde la première copie arrivée.
 * Invariants : sans spectateur, rien n'est enregistré ni envoyé. Chaque message remis à send pèse 7 000 octets au
 *   plus une fois sérialisé (octets UTF-8, échappements JSON compris). Au plus SEND_PER_SECOND messages par seconde
 *   après une rafale de SEND_BURST, et aucun tant que getBuffered() dépasse BUFFER_LIMIT. Ce qui va à tous les
 *   spectateurs (bandes, arrêt) part dans son ordre et avant les morceaux de synchronisation, qui gardent le leur.
 *   La partie fixe d'une synchronisation (code, cfg, style, images) n'est découpée qu'une fois par manche. Les
 *   bandes et les instantanés appartiennent au noyau : ce fichier les transporte sans jamais les lire.
 *   NOTE 2026-12 (v1.11, PROTOCOL 22.2) : le ralenti n'ajoute rien au fil. Chaque téléphone le rejoue depuis l'anneau
 *   de son propre noyau ; onSandbox laisse { t: 'replay' } à l'écran (false), et rien n'en part vers les spectateurs.
 * Testé par : scripts/test-e2e-mirror.js (vrais navigateurs : écran hôte, relais local, téléphones spectateurs, coupure
 *   puis resynchronisation, arrivée en cours de manche, partie sans grand écran, jeu à monde, à style et à images,
 *   bandes par le canal direct) et scripts/test-mirror.js (sous Node, avec un faux canal direct).
 */
(function (root) {
  'use strict';

  // PROTOCOL 9.3 : 7 000 octets par message sérialisé, sous les 8 192 que le relais accepte d'un hôte.
  var MAX_MESSAGE_BYTES = 7000;
  // L'enveloppe d'un morceau se mesure avec des numéros à 4 chiffres : 9 999 morceaux font 70 Mo, jamais atteints.
  var PART_NUMBER_PLACEHOLDER = 9999;
  // NOTE 2026-11 : le relais ignore les messages d'un hôte au-delà de 240 par seconde, tout compris, et le coupe
  // au-delà de 1 200. Huit images de 200 Ko (PROTOCOL §11.3) font environ 310 morceaux par synchronisation : le
  // miroir se cadence à la moitié du plafond, et une synchronisation sans image (quelques morceaux) part d'un coup.
  var SEND_BURST = 30;
  var SEND_PER_SECOND = 120;
  // NOTE 2026-11 : 25 ms et non plus 100 : pendant une synchronisation cadencée, une bande attend au plus un tour de
  // pompe avant de passer devant les morceaux ; à 100 ms, le miroir (qui joue 60 pas par seconde) calait.
  var PUMP_EVERY_MS = 25;
  // Une dizaine de synchronisations avec images : au-delà, ce qui arrive est jeté et le spectateur redemandera.
  var MAX_QUEUED = 4000;
  // NOTE 2026-11 (PROTOCOL §14.6) : hôte bridé à 2 Mbit/s montants, une synchronisation à 8 images laissait 1 290 Ko
  // dans le WebSocket, et phases, écrans privés et tell arrivaient aux téléphones 4 à 6,7 s plus tard. Au-delà de
  // 64 Ko en attente, le miroir attend que la file s'écoule : le reste de l'hôte ne passe plus derrière lui.
  var BUFFER_LIMIT = 65536;

  var encoder = new TextEncoder();
  var escapedCostCache = Object.create(null);
  // Caractères qui coûtent plus d'un octet une fois échappés deux fois : guillemet, barre oblique inverse, caractères
  // de contrôle et tout ce qui sort de l'ASCII. Le reste, dont le base64 des images, coûte un octet tout juste.
  var COSTLY = /["\\\u0000-\u001f\u0080-￿]/g;

  function byteLength(text) {
    return encoder.encode(text).length;
  }

  /*
   * Partie fixe du texte de synchronisation, la même pour toute la manche : tout sauf l'instantané, écrit en dernier
   * pour qu'elle ne soit découpée qu'une fois. Les images ne voyagent qu'une fois : elles quittent la copie de cfg
   * pour le champ assets du texte. Le texte complet vaut fixedText(sync) + JSON de l'instantané + '}'.
   */
  function fixedText(sync) {
    var cfg = Object.assign({}, sync.cfg);
    var style = sync.style !== undefined ? sync.style : cfg.style;
    var assets = sync.assets !== undefined ? sync.assets : cfg.assets;
    delete cfg.style;
    delete cfg.assets;
    var payload = { code: sync.code, cfg: cfg };
    if (style != null) payload.style = style;
    if (assets != null) payload.assets = assets;
    return JSON.stringify(payload).slice(0, -1) + ',"snap":';
  }

  // L'instantané vient du bac à sable : s'il ne s'écrit pas en JSON, rien ne part et le spectateur redemandera.
  function snapJson(snap) {
    try {
      var text = JSON.stringify(snap);
      return typeof text === 'string' ? text : null;
    } catch (err) {
      return null;
    }
  }

  function mirMessage(payload, pid) {
    var msg = { t: 'mir', d: JSON.stringify(payload) };
    if (pid != null) msg.pid = pid;
    return msg;
  }

  function serializedBytes(msg) {
    return byteLength(JSON.stringify(msg));
  }

  /*
   * Octets qu'occupe un caractère du texte de synchronisation dans le message final : il est échappé deux fois,
   * dans d puis dans le message du relais (un guillemet y devient quatre caractères). Mesuré caractère par
   * caractère : une moitié de paire de substitution coupée entre deux morceaux est comptée échappée, ce qui
   * surestime sans jamais sous-estimer.
   */
  function escapedCost(ch) {
    var cost = escapedCostCache[ch];
    if (cost === undefined) {
      var once = JSON.stringify(ch).slice(1, -1);
      var twice = JSON.stringify(once).slice(1, -1);
      cost = byteLength(twice);
      escapedCostCache[ch] = cost;
    }
    return cost;
  }

  // Octets d'un message { t: 'mir', d: { k: 'sync', id, i, n, part: '' }, pid? } : ce qui reste est pour part.
  function envelopeBytes(id, pid) {
    return serializedBytes(mirMessage({
      k: 'sync', id: id, i: PART_NUMBER_PLACEHOLDER, n: PART_NUMBER_PLACEHOLDER, part: ''
    }, pid));
  }

  // Budget d'un morceau commun à toutes les synchronisations d'une manche, quel que soit le siège visé : l'enveloppe
  // est mesurée avec l'id et le siège les plus longs, ce qui ne coûte que quelques octets par morceau.
  var SHARED_BUDGET = MAX_MESSAGE_BYTES - envelopeBytes(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);

  /*
   * Découpe text à la suite d'un morceau entamé : cut.head est le texte déjà pris dans ce morceau, cut.used ce qu'il
   * pèse. Les morceaux pleins s'ajoutent à cut.parts, ce qui reste entamé revient dans cut.head. Une plage de
   * caractères à un octet avance d'un bloc : le base64 des images n'a plus de coût par caractère.
   */
  function cutText(cut, text, budget) {
    var start = 0;
    var pos = 0;
    while (pos < text.length) {
      COSTLY.lastIndex = pos;
      var hit = COSTLY.exec(text);
      var plainEnd = hit ? hit.index : text.length;
      while (pos < plainEnd) {
        if (cut.used >= budget) {
          cut.parts.push(cut.head + text.slice(start, pos));
          cut.head = '';
          start = pos;
          cut.used = 0;
        }
        var take = Math.min(budget - cut.used, plainEnd - pos);
        pos += take;
        cut.used += take;
      }
      if (!hit) break;
      var cost = escapedCost(text[pos]);
      if (cut.used + cost > budget) {
        cut.parts.push(cut.head + text.slice(start, pos));
        cut.head = '';
        start = pos;
        cut.used = 0;
      }
      cut.used += cost;
      pos += 1;
    }
    cut.head += text.slice(start);
    return cut;
  }

  // Même texte que mirMessage({ k: 'sync', id, i, n, part }, pid), avec part déjà écrit en JSON (partJson) : les
  // morceaux de la partie fixe ne sont échappés qu'une fois par manche. id, i et n sont des entiers.
  function partMessage(id, i, n, partJson, pid) {
    var msg = { t: 'mir', d: '{"k":"sync","id":' + id + ',"i":' + i + ',"n":' + n + ',"part":' + partJson + '}' };
    if (pid != null) msg.pid = pid;
    return msg;
  }

  /*
   * Un émetteur par écran hôte. Une synchronisation demandée attend l'instantané du bac à sable, qui sert d'un
   * coup tous ceux qui l'attendent : à tous les spectateurs en début de manche, siège par siège sinon.
   */
  function create(io) {
    var post = io.post;
    var send = io.send;
    var getSync = io.getSync;
    var getBuffered = typeof io.getBuffered === 'function' ? io.getBuffered : null;
    // Un canal sans ready ou sans send (appelant d'avant le §14.7) vaut pas de canal : tout passe par le relais.
    var direct = io.direct && typeof io.direct.ready === 'function' && typeof io.direct.send === 'function' ?
      io.direct : null;
    var spectators = new Set();
    /*
     * NOTE 2026-12 (v1.10, Q1-20) : spectateurs sans siège (« Regarder la partie »), comptés par le relais ({ t: 'watch',
     * n }). Ils n'ont pas de pid, donc pas de need : chaque arrivée demande un instantané pour tous, et les bandes
     * partent dès que quelqu'un regarde, siège ou non.
     */
    var watchers = 0;
    function anyone() { return spectators.size > 0 || watchers > 0; }
    // Sièges dont le canal reçoit les bandes, toujours pris dans spectators (voir l'en-tête).
    var live = new Set();
    var directSent = 0;
    var directRefused = 0;
    var recordingAsked = false;
    // 2.13.3 (E25) : cadence demandée au bac à sable, une bande par image tant qu'un canal direct est allumé.
    var fineAsked = false;
    var syncForAll = false;
    var syncForPids = new Set();
    // Un id qui ne revient pas après un rechargement de l'écran hôte : un téléphone ne mélange pas deux synchronisations.
    var nextSyncId = Date.now();
    /*
     * NOTE 2026-11 (PROTOCOL §14.6) : deux files. Avec une seule, les bandes de tous les spectateurs attendaient
     * derrière une synchronisation qui ne visait qu'un siège (2,4 s mesurées avec 8 images). Ce qui va à tous
     * (bandes, arrêt) passe donc d'abord ; les morceaux suivent, dans leur ordre. Une bande prise après un
     * instantané peut ainsi devancer ses morceaux : mirror.js garde les bandes reçues avant la synchronisation.
     */
    var common = [];
    var syncs = [];
    var tokens = SEND_BURST;
    var filledAt = Date.now();
    var timer = null;
    // Partie fixe de la manche déjà découpée (voir sendSync) ; oubliée à chaque début et fin de manche.
    var fixed = null;

    function refill() {
      var now = Date.now();
      tokens = Math.min(SEND_BURST, tokens + (now - filledAt) * SEND_PER_SECOND / 1000);
      filledAt = now;
    }

    function queued() {
      return common.length + syncs.length;
    }

    // Sans lecture du WebSocket (ancien client du relais), la pompe ne regarde que sa cadence, comme avant.
    function choked() {
      return getBuffered !== null && Number(getBuffered()) > BUFFER_LIMIT;
    }

    function pump() {
      timer = null;
      refill();
      while (queued() > 0 && tokens >= 1 && !choked()) {
        tokens -= 1;
        send((common.length > 0 ? common : syncs).shift().msg);
      }
      if (queued() > 0) timer = setTimeout(pump, PUMP_EVERY_MS);
    }

    function kick() {
      if (timer === null) pump();
    }

    // pid : siège visé, null pour tous les spectateurs.
    function enqueue(list, msg, pid) {
      if (queued() >= MAX_QUEUED) return false;
      list.push({ msg: msg, pid: pid == null ? null : pid });
      return true;
    }

    // Une synchronisation plus récente pour les mêmes spectateurs rend caducs les morceaux encore en file.
    function dropQueuedSyncs(pid) {
      syncs = syncs.filter(function (item) {
        return pid != null && item.pid !== pid;
      });
    }

    function updateRecording() {
      var wanted = anyone();
      if (wanted === recordingAsked) return;
      recordingAsked = wanted;
      fineAsked = false;
      post('tape', { on: wanted });
    }

    /*
     * NOTE 2026-12 (2.13.3, E25, §14.7) : bandes à chaque image seulement tant qu'un siège les reçoit par son canal ; le
     * relais, lui, garde sa cadence de 2 pas quoi qu'il arrive (un message par image et par spectateur doublerait sa charge).
     */
    function updateCadence() {
      var wanted = recordingAsked && live.size > 0;
      if (wanted === fineAsked) return;
      fineAsked = wanted;
      post('tape', wanted ? { on: true, every: 1 } : { on: recordingAsked });
    }

    // Au salon, il n'y a rien à montrer : roundStarted synchronisera tout le monde à la manche suivante.
    function requestSync(pid) {
      if (!getSync()) return;
      if (pid == null) syncForAll = true;
      else syncForPids.add(pid);
      post('snap', {});
    }

    // L'arrêt, qui va à tous les spectateurs par le relais seul ; les bandes, elles, passent par onTape.
    function sendIfFits(payload) {
      var msg = mirMessage(payload, null);
      if (serializedBytes(msg) > MAX_MESSAGE_BYTES) return false;
      var queuedOk = enqueue(common, msg, null);
      kick();
      return queuedOk;
    }

    /*
     * Morceaux pleins de la partie fixe, déjà écrits en JSON, et morceau entamé qui la termine. Une manche garde son
     * code et son cfg (l'hôte en fait un nouveau à chaque manche) : on ne refait que l'instantané. Mesuré avant ce
     * changement : 76 ms par synchronisation à 8 images, à chaque spectateur arrivé et à chaque need.
     */
    function fixedCut(sync) {
      if (fixed && fixed.code === sync.code && fixed.cfg === sync.cfg && fixed.style === sync.style &&
        fixed.assets === sync.assets) return fixed;
      var cut = cutText({ parts: [], head: '', used: 0 }, fixedText(sync), SHARED_BUDGET);
      fixed = {
        code: sync.code, cfg: sync.cfg, style: sync.style, assets: sync.assets,
        parts: cut.parts.map(function (part) { return JSON.stringify(part); }), head: cut.head, used: cut.used
      };
      return fixed;
    }

    // Rend vrai quand tous les morceaux sont en file : le siège est alors servi par cet instantané.
    function sendSync(sync, snap, pid) {
      var tail = snapJson(snap);
      if (tail === null) return false;
      tail += '}';
      var id = nextSyncId++;
      var budget = MAX_MESSAGE_BYTES - envelopeBytes(id, pid);
      var done = [];
      var cut;
      if (budget >= SHARED_BUDGET) {
        var base = fixedCut(sync);
        done = base.parts;
        cut = cutText({ parts: [], head: base.head, used: base.used }, tail, SHARED_BUDGET);
      } else {
        // Siège dont l'identifiant dépasse la mesure commune : découpe entière à sa taille, rien n'est gardé.
        cut = cutText({ parts: [], head: '', used: 0 }, fixedText(sync) + tail, budget);
      }
      cut.parts.push(cut.head);
      var n = done.length + cut.parts.length;
      // Au-delà, les numéros ne tiennent plus dans l'enveloppe mesurée : le spectateur redemandera.
      if (n > PART_NUMBER_PLACEHOLDER) return false;
      dropQueuedSyncs(pid);
      var whole = true;
      for (var i = 0; i < n; i++) {
        var partJson = i < done.length ? done[i] : JSON.stringify(cut.parts[i - done.length]);
        if (!enqueue(syncs, partMessage(id, i, n, partJson, pid), pid)) {
          whole = false;
          break;
        }
      }
      kick();
      return whole;
    }

    // Une exception du canal compte comme un refus : le relais, lui, part quoi qu'il arrive.
    function directReady(pid) {
      try {
        return direct.ready(pid) === true;
      } catch (err) {
        return false;
      }
    }

    function directSend(pid, d) {
      try {
        return direct.send(pid, d) === true;
      } catch (err) {
        return false;
      }
    }

    /*
     * NOTE 2026-11 (§14.7) : le canal d'un siège ne s'allume qu'ici. Le bac à sable vide sa bande en cours quand il
     * prend un instantané : la bande qui suit part de son point, et c'est la première que le canal porte. Allumé à un
     * autre moment, il livrerait une bande en avance sur la synchronisation, donc un trou et un need.
     * served : la synchronisation de ce siège est entière en file ; sinon il redemandera et s'allumera à ce moment-là.
     */
    function light(pid, served) {
      if (direct !== null && served && directReady(pid)) live.add(pid);
      else live.delete(pid);
    }

    function onSnap(snap) {
      var sync = getSync();
      var forAll = syncForAll;
      var pids = Array.from(syncForPids);
      syncForAll = false;
      syncForPids.clear();
      if (!sync || !anyone()) return;
      if (forAll) {
        var served = sendSync(sync, snap, null);
        spectators.forEach(function (pid) { light(pid, served); });
      } else {
        pids.forEach(function (pid) {
          if (spectators.has(pid)) light(pid, sendSync(sync, snap, pid));
        });
      }
      updateCadence();
    }

    /*
     * Une bande trop lourde pour un message est sautée : les spectateurs y voient un trou et redemandent (need). Le
     * canal s'éteint alors partout, son flux n'étant plus contigu depuis l'instantané qui l'a allumé. Sinon la bande
     * part d'abord par le canal, tout de suite, puis entre dans la file du relais exactement comme sans canal.
     * only (2.13.3, E25) : 'dc', bande d'une image pour le seul canal ; 'relay', bande de 2 pas dont le canal a déjà les
     * pas ; sans lui, les deux voies.
     */
    function onTape(tape, only) {
      if (!anyone()) return;
      if (only !== 'relay') toDirect(tape);
      if (only !== 'dc') toRelay(tape);
      updateCadence();
    }

    function toRelay(tape) {
      var msg = mirMessage({ k: 'tape', tape: tape }, null);
      if (serializedBytes(msg) > MAX_MESSAGE_BYTES) {
        live.clear();
        return;
      }
      enqueue(common, msg, null);
      kick();
    }

    function toDirect(tape) {
      if (live.size === 0) return;
      var msg = mirMessage({ k: 'tape', tape: tape }, null);
      if (serializedBytes(msg) > MAX_MESSAGE_BYTES) {
        live.clear();
        return;
      }
      live.forEach(function (pid) {
        if (!spectators.has(pid)) live.delete(pid);
        else if (directSend(pid, msg.d)) directSent++;
        else {
          // Pas de reprise en manche : le siège reste sur le relais jusqu'à son prochain instantané.
          directRefused++;
          live.delete(pid);
        }
      });
    }

    function onView(pid, on) {
      if (on) spectators.add(pid);
      else {
        spectators.delete(pid);
        live.delete(pid);
        syncForPids.delete(pid);
        syncs = syncs.filter(function (item) { return item.pid !== pid; });
        updateCadence();
      }
      // Les bandes d'abord, l'instantané ensuite : la première bande part exactement de l'instantané.
      updateRecording();
      if (on) requestSync(pid);
    }

    return {
      onRelay: function (msg) {
        if (!msg) return false;
        // NOTE 2026-11 (§14.4) : à chaque connexion de l'écran, le relais envoie room puis redit un view on par siège
        // qui regarde, jamais le view off d'un siège parti pendant une coupure (jeté faute d'écran). La liste repart
        // donc des seuls view on qui suivent : un pid gardé à tort, redonné à un téléphone neuf, lui faisait recevoir
        // chaque bande par son canal 'mir' sans qu'il regarde. room appartient aussi à l'écran : on rend false.
        if (msg.t === 'room') {
          Array.from(spectators).forEach(function (pid) { onView(pid, false); });
          // Le relais redit { t: 'watch', n } après room quand des spectateurs sans siège attendent.
          watchers = 0;
          updateRecording();
          return false;
        }
        if (msg.t === 'watch') {
          // NOTE 2026-12-25 (§9.3) : plus d'instantané pour tous à chaque arrivée : il remettait l'image des autres en
          //   attente, et l'arrivant le perdait, sa page du miroir n'étant pas chargée. Il le demande lui-même (view).
          watchers = Number.isInteger(msg.n) && msg.n > 0 ? Math.min(msg.n, 64) : 0;
          updateRecording();
          return true;
        }
        if (msg.t === 'view') onView(msg.pid, !!msg.on);
        else if (msg.t === 'need') {
          if (spectators.has(msg.pid)) requestSync(msg.pid);
        } else return false;
        return true;
      },
      onSandbox: function (msg) {
        if (!msg) return false;
        if (msg.t === 'tape') onTape(msg.tape, msg.only);
        else if (msg.t === 'snap') onSnap(msg.snap);
        else return false;
        return true;
      },
      // NOTE 2026-11 : à appeler après avoir posté begin au bac à sable, sinon l'instantané serait celui de l'ancienne manche.
      // §14.7 : les bandes de la nouvelle manche ne passent par le canal qu'après l'instantané qui la synchronise.
      roundStarted: function () {
        fixed = null;
        live.clear();
        if (!anyone()) return;
        // L'iframe a pu être recréée pour cette manche (autre jeu) : on lui redemande les bandes avant l'instantané.
        recordingAsked = true;
        fineAsked = false;
        post('tape', { on: true });
        requestSync(null);
      },
      roundStopped: function () {
        syncForAll = false;
        syncForPids.clear();
        // Ce qui reste en file appartient à la manche finie : stop suit la dernière bande déjà partie.
        common = [];
        syncs = [];
        fixed = null;
        // L'arrêt ne passe que par le relais ; une bande de la manche finie ne prendra plus le canal.
        live.clear();
        updateCadence();
        if (anyone()) sendIfFits({ k: 'stop' });
      },
      // live : nombre de sièges allumés (relevé ?net=1, tests).
      stats: function () {
        return { directSent: directSent, directRefused: directRefused, live: live.size };
      }
    };
  }

  root.ArcadianMirrorFeed = Object.freeze({ create: create, MAX_MESSAGE_BYTES: MAX_MESSAGE_BYTES });
  if (typeof module === 'object' && module && module.exports) module.exports = root.ArcadianMirrorFeed;
})(typeof globalThis !== 'undefined' ? globalThis : this);
