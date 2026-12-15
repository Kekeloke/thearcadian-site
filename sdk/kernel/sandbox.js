/*
 * Amorce du bac à sable : dernier script du srcdoc de l'iframe, après le noyau
 * et le source du jeu. Elle fait tourner la manche et ne parle à l'hôte que par
 * postMessage (PROTOCOL 3) : l'iframe n'a ni réseau ni accès à la page.
 * Rôle : deux modes. Hôte : décide la manche, rend compte (hud, end, tell, rumble, turn, screen) et, sur demande,
 *   enregistre des bandes et des instantanés. Miroir (begin avec mirror: true) : rejoue la manche d'un hôte à partir
 *   de ses instantanés et de ses bandes, sans rien décider ni rapporter.
 * Contrat : messages de PROTOCOL 3, plus { t: 'turn', pid, seconds, dir?, held? } à chaque début de tour (PROTOCOL 8.2, 17),
 *   { t: 'screen', pid, pic } (9.2) ; tape, snap, restore et need (9.3, paragraphe « Bac à sable ») ; 11.2 : begin
 *   porte style, best et assets (PNG en base64, décodés ici avant begun), { t: 'stage', n, total } à chaque niveau.
 *   13.2 (saisie) : { t: 'ask', pid, q } vers l'hôte à l'ouverture et à la fermeture d'un champ, et
 *   { t: 'text', pid, id, s } de l'hôte vers k.setAnswer, ignoré en miroir comme input.
 *   La musique du noyau se tait à la fin, à l'arrêt, sur erreur et à chaque begin.
 *   17 (v1.7) : surface donnée par K.surfaceFor (rendu plat ou pixel), begin porte variant (mode du salon) et des
 *   players { id, name, color, bot, level, save? } ; meta (variants) et result (saves, rounds) passent tels que le
 *   noyau les rend : l'hôte les revérifie.
 *   18 (v1.8) : begin porte sounds (nom de fichier → ArrayBuffer, fichiers de sound.files et sound.music lus par
 *   l'hôte), décodés ici une fois pour toute la vie de l'iframe, et pot ('rangs' ou 'gagnant') ; players[i].stake
 *   va au noyau. Hors manche : { t: 'sounds', sounds } pour envoyer les fichiers d'avance (salon) et
 *   { t: 'music', phase } avec 'lobby', 'podium' ou null (v1.9 : 'menu' aussi) ; à la fin d'une manche, la musique
 *   du podium part seule. v1.9 : sound.loops passe au noyau avec sound (points de reprise des boucles).
 *   Le fond du document prend theme.colors.bg d'un jeu plat thémé (Q5), K.PALETTE.bg sinon.
 *   22.2 (v1.11, ralenti) : begin porte replay: true (anneau du noyau vivant) ; { t: 'replay', on } de l'hôte ou du
 *   miroir, réponses { t: 'replay', state: 'none'|'start'|'end'|'diverged' }, start avec who, by, label, n.
 *   28.2 (v1.15, perso) : players[i].shape, perso choisi au salon, va au noyau tel quel avec la couleur ; rien à
 *   décoder ici, le noyau la borne et refait l'unicité de la paire (castShapes).
 * Invariants : pas fixe de 1/60 s, pour que la manche soit celle que le validateur a simulée. Chez l'hôte, une
 *   bande tous les 2 pas (§14.6) et toujours une bande avant 'end' et avant un instantané (l'instantané tombe au bord d'une
 *   bande). Le miroir ne joue que des pas reçus (k.pending() > 0), jamais d'entrée directe, et n'envoie que
 *   begun, error et need (une fois par seconde au plus). Seul son rythme varie (rattrapage doux, mode rapide au-delà
 *   de 30 pas) : il joue les mêmes pas, dans le même ordre, sans en sauter aucun. Une bande arrivée en avance attend
 *   dans une réserve (64 bandes, grâce de 1,5 s) et ne coûte un need que si le trou devant elle ne se comble pas.
 *   Le ralenti tourne dans un second noyau (mirror, quiet) et n'appelle ni restore() ni snapshot() du noyau vivant ; rien
 *   de neuf sur le fil du miroir ; seule trace dans la partie, k.replayDiverged() sur un écart d'empreinte.
 * Testé par : scripts/test-e2e.js et scripts/test-e2e-phone.js (mode hôte, navigateur), scripts/test-e2e-mirror.js
 *   (mode miroir de bout en bout) ; le noyau qu'elle pilote, par scripts/test-turns.js et scripts/test-mirror.js, qui
 *   fait aussi tourner cette amorce dans un faux cadre pour mesurer le rattrapage du miroir et sa réserve des bandes
 *   en avance.
 */
(function (root) {
  'use strict';

  var K = root.ArcadianKernel;
  var host = root.parent;
  var doc = root.document;

  var STEP_MS = 1000 / 60;
  // 5 pas par image au plus : un accroc se rattrape en quelques images au lieu de figer l'écran.
  var MAX_CATCH_UP = 5;
  var HUD_EVERY_MS = 250;
  /*
   * Un onglet revenu d'arrière-plan annonce plusieurs secondes d'un coup : on
   * n'en garde que 250 ms, soit 15 pas rattrapés en 3 images. Au-delà, le jeu
   * avancerait seul pendant que les joueurs n'ont pas la main.
   */
  var MAX_FRAME_MS = 250;
  /*
   * PROTOCOL 9.3 et 14.6 : une bande tous les 2 pas (trente par seconde) tant qu'un spectateur regarde.
   * NOTE 2026-11 (§14.6) : 6 jusqu'à la v1.7. Le premier pas d'une bande attendait les 5 suivants chez l'hôte, puis le
   *   miroir rejoue la bande au rythme du jeu : chaque pas s'affichait donc 5 pas (83 ms) après son calcul, réseau en
   *   plus. À 2, ce retard tombe à 1 pas (17 ms). Prix accepté : trois fois plus de messages mir (≈ 30 par seconde et
   *   par hôte), qui tiennent dans la cadence de mirror-feed.js (120 par seconde, bandes devant les morceaux) et sous
   *   le plafond du relais pour un hôte (240 par seconde avec écrans privés et tell), et une empreinte de l'état
   *   calculée trois fois plus souvent, chez l'hôte comme chez chaque spectateur.
   */
  var TAPE_EVERY_STEPS = 2;
  /*
   * Miroir : la file se joue à 60 pas par seconde ; quand plus de 30 pas attendent
   * (réseau en retard, onglet revenu), on monte à 4 pas par image pour rejoindre l'hôte.
   */
  var MIRROR_BACKLOG_STEPS = 30;
  var MIRROR_FAST_STEPS = 4;
  /*
   * Rattrapage doux (PROTOCOL 9.3) : le miroir vise une file de 2 pas en plus du besoin. Tant que la file, une fois
   * joués les pas dus, n'est pas descendue à 2 pas ou moins ni sur la fenêtre de 500 ms précédente ni sur celle en
   * cours, il joue un pas de plus par image.
   * NOTE 2026-11 : sans lui, un surplus inférieur au seuil de 30 pas (synchronisation en cours de manche, spectateur
   *   arrivé, à-coup du relais) restait jusqu'à la fin de la manche : jusqu'à 500 ms de retard, plus que tout le gain
   *   du canal direct. On lit le plancher de la file et non la file du moment : une bande arrive tous les 2 pas et le
   *   relais n'est pas régulier, seul un plancher tenu sur toute une fenêtre est un vrai surplus. La fenêtre en cours
   *   compte aussi : sinon le rattrapage durerait une fenêtre de trop, viderait la file et le miroir calerait.
   */
  var MIRROR_SLACK_STEPS = 2;
  var MIRROR_TRIM_MS = 500;
  /*
   * Réserve des bandes en avance (PROTOCOL 9.3, 14.7) : une bande qui arrive avant celle qu'attend le noyau est gardée
   * ici, AHEAD_MAX bandes au plus, et redonnée au noyau après chaque bande acceptée. Le noyau ne joue toujours que dans
   * l'ordre (mirNext) : la réserve change le moment où il reçoit une bande, jamais ce qu'il joue. Le need ne part que
   * si la plus ancienne bande gardée attend depuis plus de AHEAD_GRACE_MS : le trou ne se comblera plus, seul un
   * instantané de l'hôte répare.
   * NOTE 2026-11 : le canal direct et le relais portent les mêmes bandes sans être ordonnés entre eux ; une bande du
   *   canal devance souvent de quelques centaines de millisecondes celle du relais qui la précède (spectateur arrivé en
   *   cours de manche, début de manche). Sans réserve, ce trou d'un instant demandait aussitôt une synchronisation
   *   complète. 64 bandes de 2 pas couvrent plus de 2 s, au-delà de la grâce : la réserve ne déborde que sur une
   *   rafale, et la grâce redemande alors de toute façon.
   */
  var AHEAD_MAX = 64;
  var AHEAD_GRACE_MS = 1500;
  // Une demande de resynchronisation par seconde au plus : l'hôte y répond par un instantané complet, lourd.
  var NEED_EVERY_MS = 1000;
  // PROTOCOL 11.3 : 8 images au plus, 200 Ko de PNG chacune, soit 273 068 caractères en base64.
  var ASSETS_MAX = 8;
  var ASSET_B64_MAX = 273068;
  // Bien en deçà des 6 s que l'hôte accorde à begin : une image lente ne fait jamais échouer la manche.
  var DECODE_TIMEOUT_MS = 2500;
  // SPEC 16 : thème qui fait taire la musique du noyau.
  var NO_MUSIC = 'aucune';
  // v1.8 (Q5) : fond d'un theme tel que le rend meta() (#rrggbb en minuscules).
  var THEME_BG = /^#[0-9a-f]{6}$/;
  /*
   * v1.11 (PROTOCOL 22.1, 22.2) : ralenti du coup décisif. Un pas toutes les 1/30 s (demi-vitesse), 240 pas montrés
   * au plus (8 s), dans un second noyau jeté à la fin.
   * NOTE 2026-12 : jamais restore() sur le noyau vivant. Son état, ses bandes et son empreinte appartiennent à la
   *   partie (miroir, résultat, aperçus) ; le ralenti ne fait que lire le clip qu'il rend.
   */
  var REPLAY_STEP_MS = 1000 / 30;
  var REPLAY_SHOW_MAX = 240;
  // Miroir : la demande vient par la manette et peut devancer les dernières bandes ; on attend la fin de la lecture.
  var REPLAY_WAIT_MS = 1500;
  var REPLAY_POLL_MS = 100;
  /*
   * Hôte : quand la partie a un clip, la musique du podium attend la demande de ralenti, qui suit end de près ; sans
   * demande dans ce délai (hôte d'avant la v1.11, étape bilan sautée), elle part comme avant.
   * NOTE 2026-12 : partie à end puis coupée par la demande, elle faisait entendre une note du podium avant le ralenti.
   */
  var REPLAY_ASK_MS = 1000;

  var def = null;
  var k = null;
  var surface = null;
  var audio = null;
  var running = false;
  var paused = false;
  var raf = 0;
  var last = 0;
  var acc = 0;
  var hudAt = 0;
  // Vrai quand cette iframe rejoue la manche d'un hôte (begin avec mirror: true) au lieu de la décider.
  var mirror = false;
  // Côté hôte : les bandes sont demandées. Retenu d'une manche à l'autre, appliqué à chaque begin.
  var recording = false;
  var stepsSinceTape = 0;
  var needAt = -Infinity;
  // Rattrapage doux : début de la fenêtre en cours, plancher de la file sur celle-ci et sur la précédente.
  var trimAt = 0;
  var trimMin = Infinity;
  var trimPrev = 0;
  // Réserve des bandes en avance : { tape, at } triés par from, at = heure d'arrivée de la bande.
  var ahead = [];
  // Numéro du dernier begin : une préparation d'images dépassée par un begin ou un stop plus récent est abandonnée.
  var beginSeq = 0;
  // v1.11 : begin et images de la manche en cours, pour fabriquer le noyau du ralenti à l'identique.
  var lastBegin = null;
  var lastAssets = null;
  // Ralenti en cours : { k, clip, end, shown, acc, last, raf, music } ; replayWait : attente du miroir.
  var rp = null;
  var replayWait = null;
  var podiumTimer = null;

  function post(msg) {
    msg.arc = 1;
    // Origine opaque (sandbox sans allow-same-origin) : impossible de cibler celle de l'hôte, et rien ici n'est secret.
    host.postMessage(msg, '*');
  }

  function now() {
    return root.performance.now();
  }

  function stopLoop() {
    running = false;
    if (raf) root.cancelAnimationFrame(raf);
    raf = 0;
  }

  // Arrêt demandé par l'hôte ou sur erreur : plus de boucle, plus de musique, plus de manche en préparation.
  function stopRound() {
    // Le ralenti meurt avec la manche, sans réponse : l'hôte qui arrête n'attend plus rien d'elle.
    dropReplay();
    stopLoop();
    silenceMusic();
    beginSeq++;
    k = null;
    ahead = [];
  }

  function fail(phase, err) {
    var frame = k ? k.stats.frame : 0;
    stopRound();
    var message = err && err.message ? err.message : String(err);
    post({ t: 'error', phase: phase, message: String(message).slice(0, 300), frame: frame });
  }

  function sendHud() {
    var h = k.hud();
    post({ t: 'hud', timeLeft: h.timeLeft, scores: h.scores, out: h.out });
  }

  /*
   * Pas fixe avec accumulateur : le jeu avance de 1/60 s quel que soit l'écran
   * (60, 120 ou 144 Hz), ce qui garde la simulation identique à celle du
   * validateur. On ne redessine que si l'état a avancé.
   */
  function playLive() {
    var steps = 0;
    while (acc >= STEP_MS && steps < MAX_CATCH_UP) {
      acc -= STEP_MS;
      steps++;
      var more = k.step();
      if (recording && ++stepsSinceTape >= TAPE_EVERY_STEPS) flushTape();
      if (!more) break;
    }
    return steps;
  }

  /*
   * Rattrapage doux, nouvelle file (départ, instantané restauré) : l'historique de l'ancienne ne dit rien de la
   * nouvelle. Plancher précédent à 0 : pas de pas en plus avant une fenêtre entière observée, le mode rapide suffit
   * à une vraie rafale.
   */
  function resetTrim(t) {
    trimAt = t;
    trimMin = Infinity;
    trimPrev = 0;
  }

  /*
   * rest : ce qui resterait en file après les pas dus de cette image. Deux fenêtres de MIRROR_TRIM_MS qui se suivent
   * font une fenêtre glissante de 500 à 1 000 ms sans garder l'historique image par image. last est l'heure de
   * l'image en cours (tick la pose avant de jouer).
   */
  function shouldTrim(rest) {
    if (last - trimAt >= MIRROR_TRIM_MS) {
      // Fenêtre sans aucune image (onglet en arrière-plan juste après un départ) : rien d'observé, pas de rattrapage.
      trimPrev = trimMin === Infinity ? 0 : trimMin;
      trimMin = Infinity;
      trimAt = last;
    }
    if (rest < trimMin) trimMin = rest;
    return Math.min(trimPrev, trimMin) > MIRROR_SLACK_STEPS;
  }

  /*
   * Miroir : les pas viennent des bandes de l'hôte, l'horloge n'en règle que le rythme.
   * On teste k.pending() avant chaque pas plutôt que le retour de k.step() : la file
   * vide arrête la lecture sans jamais jouer un pas qui n'a pas été reçu.
   */
  function playMirror() {
    var due = Math.floor(acc / STEP_MS);
    acc -= due * STEP_MS;
    var waiting = k.pending();
    // Appelé à chaque image, mode rapide compris : le plancher d'une fenêtre ne doit pas dater d'avant une rafale.
    var trim = shouldTrim(Math.max(0, waiting - due));
    var budget = waiting > MIRROR_BACKLOG_STEPS ? MIRROR_FAST_STEPS : Math.min(trim ? due + 1 : due, MIRROR_FAST_STEPS);
    var steps = 0;
    while (steps < budget && k.pending() > 0) {
      k.step();
      steps++;
    }
    // File vide : on attend la bande suivante sans accumuler de retard, sinon elle partirait en rafale.
    if (k.pending() === 0) acc = 0;
    // Empreinte différente : need tout de suite. Trou : need seulement quand la réserve a dépassé sa grâce.
    if (k.diverged()) askResync();
    checkAhead();
    return steps;
  }

  function flushTape() {
    stepsSinceTape = 0;
    var tape = k.takeTape();
    if (tape) post({ t: 'tape', tape: tape });
  }

  // Trou dans les bandes, instantané refusé ou empreinte différente : seul un nouvel instantané de l'hôte répare.
  function askResync() {
    var t = now();
    if (t - needAt < NEED_EVERY_MS) return;
    needAt = t;
    post({ t: 'need' });
  }

  function finishRound() {
    var result = k.result();
    sendHud();
    // Dernière bande avant 'end' : les spectateurs voient la manche jusqu'à son dernier pas.
    if (recording) flushTape();
    stopLoop();
    var hold = false;
    try {
      hold = lastBegin.replay === true && k.replayClip() !== null;
    } catch (e) {
      hold = false;
    }
    if (hold) podiumTimer = root.setTimeout(startPodium, REPLAY_ASK_MS);
    else startPodium();
    post({ t: 'end', result: result });
  }

  // v1.8 (H7) : la musique du podium (sound.music.podium) prend la suite ; sans elle, le silence comme avant.
  function startPodium() {
    cancelPodium();
    if (typeof audio.phase === 'function') audio.phase('podium');
    else silenceMusic();
  }

  function cancelPodium() {
    if (podiumTimer !== null) root.clearTimeout(podiumTimer);
    podiumTimer = null;
  }

  /* ---------- Ralenti du coup décisif (v1.11, PROTOCOL 22.1 et 22.2) ---------- */

  // Même définition, mêmes joueurs, mêmes réglages et mêmes robots que la manche : seul l'état de départ change.
  // Sans son (audio null) : quiet coupe déjà les effets du jeu, et rien ne doit toucher la musique du podium.
  function replayKernel(clip) {
    var msg = lastBegin;
    var rk = K.create({
      def: def, players: msg.players, options: msg.options, seed: msg.seed, surface: surface, audio: null,
      mirror: true, quiet: true, style: msg.style, best: msg.best, assets: lastAssets,
      variant: typeof msg.variant === 'string' ? msg.variant : null, pot: msg.pot, sides: msg.sides, hooks: null
    });
    (Array.isArray(msg.bots) ? msg.bots : []).forEach(function (pid) { rk.addBot(pid, botLevel(msg.players, pid)); });
    // Copie, auteur du coup pour a.replaying et entrées en une bande : le format du clip
    // n'appartient qu'au noyau. Le noyau du ralenti compare lui-même son empreinte au pas marqué (rk.diverged()).
    return rk.replayLoad(clip) ? rk : null;
  }

  // Un pas du ralenti ; rend 'diverged', 'done' (dernier pas à montrer) ou '' pour continuer.
  function replayStep(x) {
    var more = x.k.step();
    if (x.k.diverged()) return 'diverged';
    // Pas joué sans fin de file : la file est vide ou le jeu s'est fini dans le rejeu, rien ne viendra plus.
    if (!more || x.k.stats.frame >= x.end) return 'done';
    return '';
  }

  function startReplay() {
    stopReplayWait();
    if (rp || !k || !lastBegin) return;
    if (!k.ended) {
      // Hôte : le ralenti ne se demande qu'après end. Miroir : les dernières bandes peuvent être encore en route.
      if (mirror) waitReplay(now() + REPLAY_WAIT_MS);
      else post({ t: 'replay', state: 'none' });
      return;
    }
    var clip = null;
    var rk = null;
    try {
      clip = k.replayClip();
      if (clip) rk = replayKernel(clip);
    } catch (e) {
      rk = null;
    }
    if (!rk) {
      if (podiumTimer !== null) startPodium();
      post({ t: 'replay', state: 'none' });
      return;
    }
    var x = { k: rk, clip: clip, end: clip.from + clip.n, shown: 0, acc: 0, last: now(), raf: 0, music: false };
    rp = x;
    // PROTOCOL 22.2 : la musique du podium attend la fin du ralenti (endReplay la lance).
    if (!mirror && audio && typeof audio.phase === 'function') {
      if (podiumTimer !== null) cancelPodium();
      else audio.phase(null);
      x.music = true;
    }
    try {
      // Les pas d'avant show se jouent sans dessin : seules les 8 dernières secondes autour du coup se montrent.
      while (rk.stats.frame < clip.show) {
        var r = replayStep(x);
        if (r === 'diverged') return endReplay('diverged');
        // Clip fini avant d'avoir rien à montrer : comme sans clip, l'hôte passe au podium.
        if (r === 'done') return endReplay('none');
      }
      rk.render();
    } catch (e) {
      return endReplay('diverged');
    }
    post({ t: 'replay', state: 'start', who: clip.who, by: clip.by, label: clip.label,
      n: Math.min(REPLAY_SHOW_MAX, Math.max(0, x.end - rk.stats.frame)) });
    x.raf = root.requestAnimationFrame(replayTick);
  }

  // Pas fixe de 1/30 s avec accumulateur, comme la manche à 1/60 s : même ralenti sur un écran à 60 ou à 144 Hz.
  function replayTick(t) {
    var x = rp;
    if (!x) return;
    x.raf = root.requestAnimationFrame(replayTick);
    x.acc += Math.min(Math.max(t - x.last, 0), MAX_FRAME_MS);
    x.last = t;
    var steps = 0;
    var r = '';
    try {
      while (r === '' && x.acc >= REPLAY_STEP_MS && steps < MAX_CATCH_UP) {
        x.acc -= REPLAY_STEP_MS;
        steps++;
        x.shown++;
        r = replayStep(x);
        if (r === '' && x.shown >= REPLAY_SHOW_MAX) r = 'done';
      }
      if (r === 'diverged') return endReplay('diverged');
      if (steps > 0) x.k.render();
    } catch (e) {
      // Le jeu plante dans le rejeu alors qu'il a tenu dans la partie : le rejeu n'est plus la partie.
      return endReplay('diverged');
    }
    if (r === 'done') endReplay('end');
  }

  /*
   * Fin du ralenti : le second noyau est jeté, la dernière image de la partie revient, la musique du podium reprend
   * si l'hôte n'en a pas décidé autrement entre-temps. state null : arrêt demandé par l'hôte, sans réponse.
   * Un écart d'empreinte se compte dans le noyau vivant (k.stats.replayDiverged), seule trace qui survit au rejeu.
   */
  function endReplay(state) {
    var x = rp;
    if (!x) return;
    rp = null;
    if (x.raf) root.cancelAnimationFrame(x.raf);
    if (state === 'diverged') k.replayDiverged();
    k.render();
    if (x.music) startPodium();
    if (state) post({ t: 'replay', state: state });
  }

  // Arrêt sec (stop, begin, instantané du miroir) : ni image ni musique, ce qui suit s'en charge.
  function dropReplay() {
    stopReplayWait();
    cancelPodium();
    if (!rp) return;
    if (rp.raf) root.cancelAnimationFrame(rp.raf);
    rp = null;
  }

  // Miroir : on regarde tous les REPLAY_POLL_MS si la lecture des bandes a atteint la fin, jusqu'à until.
  function waitReplay(until) {
    replayWait = root.setTimeout(function () {
      replayWait = null;
      if (!k) return;
      if (k.ended) startReplay();
      else if (now() < until) waitReplay(until);
      else post({ t: 'replay', state: 'none' });
    }, REPLAY_POLL_MS);
  }

  function stopReplayWait() {
    if (replayWait !== null) root.clearTimeout(replayWait);
    replayWait = null;
  }

  function onReplay(on) {
    if (on) startReplay();
    else {
      stopReplayWait();
      endReplay(null);
    }
  }

  function tick(t) {
    if (!running || !k) return;
    raf = root.requestAnimationFrame(tick);
    var elapsed = t - last;
    last = t;
    if (paused) return;
    acc += Math.min(Math.max(elapsed, 0), MAX_FRAME_MS);
    try {
      var steps = mirror ? playMirror() : playLive();
      // Le ralenti tient la surface : la manche vivante ne la redessine qu'après lui (endReplay).
      if (steps > 0 && !rp) k.render();
    } catch (e) {
      fail('run', e);
      return;
    }
    // Le miroir ne rend compte de rien : seul l'hôte annonce le bandeau et la fin de manche.
    if (mirror) return;
    if (k.ended) {
      finishRound();
      return;
    }
    if (t - hudAt >= HUD_EVERY_MS) {
      hudAt = t;
      sendHud();
    }
  }

  // Le miroir n'a aucun crochet : il ne parle ni aux manettes ni au bandeau, l'hôte s'en charge (PROTOCOL 9.3).
  function hostHooks() {
    return {
      // v1.15 (PROTOCOL 27.3) : art, clé d'illustration déjà contrôlée par le noyau, seulement quand le jeu en donne une.
      tell: function (pid, text, art) {
        if (typeof art === 'string') post({ t: 'tell', pid: pid, text: text, art: art });
        else post({ t: 'tell', pid: pid, text: text });
      },
      rumble: function (pid, ms) { post({ t: 'rumble', pid: pid, ms: ms }); },
      // PROTOCOL 8.2 : à chaque début de tour ; l'hôte le relaie aux manettes par un message phase.
      // NOTE 2026-11 (v1.7, turn.order et a.holdTurn) : info porte dir au premier tour d'une manche en ordre tiré,
      // held: true pendant un chrono figé ; un champ absent ou mal formé ne part pas, l'hôte revérifie de toute façon.
      turn: function (pid, seconds, info) {
        var m = { t: 'turn', pid: pid, seconds: seconds };
        if (info && (info.dir === 1 || info.dir === -1)) m.dir = info.dir;
        if (info && info.held === true) m.held = true;
        post(m);
      },
      // PROTOCOL 9.2 : image privée d'un joueur, seulement quand elle change ; '' en fin de manche.
      screen: function (pid, pic) { post({ t: 'screen', pid: pid, pic: pic }); },
      // PROTOCOL 11.2 : début de chaque niveau d'une aventure ; l'hôte le relaie aux manettes dans la phase.
      stage: function (n, total) { post({ t: 'stage', n: n, total: total }); },
      // PROTOCOL 13.2 : champ de saisie d'un joueur ; q = { id, text, max } à l'ouverture, null à la fermeture.
      // La fermeture qui suit une réponse sert d'accusé au téléphone.
      ask: function (pid, q) { post({ t: 'ask', pid: pid, q: q }); },
      // v1.10 (PROTOCOL 20.8) : remplaçant posé au début d'un pas ; refund dit si la mise du partant lui revient.
      subbed: function (pid, refund, frame) { post({ t: 'subbed', pid: pid, refund: refund === true, frame: frame }); },
      // v1.10 (Q1-12, PROTOCOL §21.2) : cause d'une élimination ; l'hôte la redit au téléphone de l'éliminé ({ k: 'cause' }).
      cause: function (pid, text, by) { post({ t: 'cause', pid: pid, text: text, by: by }); }
    };
  }

  /*
   * NOTE 2026-11 : la musique (PROTOCOL 11.1) joue dans le son du noyau, qui survit à la manche. Fin, arrêt,
   * erreur ou nouveau begin la font taire ici, quel que soit l'état où le noyau l'a laissée.
   */
  function silenceMusic() {
    // audio n'existe qu'après boot ; le son du noyau ne joue rien avant qu'un thème soit demandé.
    if (audio) audio.music(NO_MUSIC);
  }

  // Côté hôte : le flag survit à la manche, pour qu'une manche suivante soit enregistrée dès son premier pas.
  function setRecording(on) {
    recording = on;
    stepsSinceTape = 0;
    if (k) k.record(on);
  }

  /*
   * Côté hôte, l'instantané tombe au bord d'une bande : on envoie d'abord la bande en
   * cours, ainsi la suivante part exactement de l'image de l'instantané.
   */
  function sendSnap() {
    if (mirror) return;
    if (recording) flushTape();
    post({ t: 'snap', snap: k.snapshot() });
  }

  // Miroir : charge l'instantané de l'hôte et montre tout de suite l'image où il en est.
  function restoreSnap(snap) {
    if (!mirror) return;
    // Un instantané neuf vaut une partie reprise : le ralenti d'avant n'a plus d'objet.
    dropReplay();
    acc = 0;
    resetTrim(now());
    // La file repart de l'instantané : les bandes gardées en avance se rapportaient à l'ancienne.
    ahead = [];
    if (!k.restore(snap)) {
      askResync();
      return;
    }
    k.render();
  }

  /*
   * Bande acceptée : la réserve repasse derrière elle. Bande en avance : gardée sans need, checkAhead redemandera si
   * elle attend encore au-delà de la grâce. Bande dont from ou n n'est pas un entier : aucune attente ne la rendra
   * jouable et elle ne se range pas dans la réserve ; need tout de suite, comme avant la réserve.
   */
  function feedTape(tape) {
    if (k.feed(tape)) {
      replayAhead();
      return;
    }
    if (!tape || typeof tape !== 'object' || !Number.isInteger(tape.from) || !Number.isInteger(tape.n) || tape.n < 1) {
      askResync();
      return;
    }
    keepAhead(tape);
    checkAhead();
  }

  // Une seule place par couple (from, n), à son heure de première arrivée : la même bande reçue deux fois est sans effet.
  function keepAhead(tape) {
    for (var i = 0; i < ahead.length; i++) {
      if (ahead[i].tape.from === tape.from && ahead[i].tape.n === tape.n) return;
    }
    ahead.push({ tape: tape, at: now() });
    ahead.sort(function (x, y) { return x.tape.from - y.tape.from; });
    // Pleine : on lâche la bande la plus lointaine, celle dont le noyau aura besoin en dernier.
    if (ahead.length > AHEAD_MAX) ahead.pop();
  }

  /*
   * Redonne au noyau les bandes de la réserve, dans l'ordre des from, tant qu'une d'elles passe. k.feed rend vrai aussi
   * pour une bande déjà dépassée (doublon, instantané plus récent) : elle quitte la réserve sans rien changer.
   */
  function replayAhead() {
    var passed = ahead.length > 0;
    while (passed) {
      passed = false;
      for (var i = 0; i < ahead.length; i++) {
        if (!k.feed(ahead[i].tape)) continue;
        ahead.splice(i, 1);
        i--;
        passed = true;
      }
    }
  }

  // Vérifié à chaque image et à chaque bande gardée ; ne joue rien, ne fait que demander un instantané.
  function checkAhead() {
    var oldest = Infinity;
    for (var i = 0; i < ahead.length; i++) oldest = Math.min(oldest, ahead[i].at);
    if (now() - oldest > AHEAD_GRACE_MS) askResync();
  }

  // Une image qui ne se décode pas, ou trop lentement, est laissée de côté : le noyau dessine un cadre à sa place.
  function decodeImage(png) {
    return new Promise(function (resolve) {
      var img = new root.Image();
      var timer = root.setTimeout(function () { resolve(null); }, DECODE_TIMEOUT_MS);
      img.onload = function () { root.clearTimeout(timer); resolve(img); };
      img.onerror = function () { root.clearTimeout(timer); resolve(null); };
      // La CSP du cadre n'autorise que les images data: (frame.js) : le PNG ne quitte jamais l'iframe.
      img.src = 'data:image/png;base64,' + png;
    });
  }

  // PROTOCOL 11.2 : assets = nom → { mode, w, h, png } ; le noyau reçoit nom → { mode, w, h, data } (image décodée).
  function decodeAssets(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return Promise.resolve(out);
    var names = Object.keys(raw).slice(0, ASSETS_MAX);
    return Promise.all(names.map(function (name) {
      var a = raw[name];
      if (!a || typeof a.png !== 'string' || a.png.length > ASSET_B64_MAX) return null;
      return decodeImage(a.png).then(function (img) {
        // Taille lue dans l'image elle-même : celle annoncée par le message peut mentir.
        if (img) out[name] = { mode: a.mode, w: img.naturalWidth, h: img.naturalHeight, data: img };
      });
    })).then(function () { return out; });
  }

  // v1.8 (H7) : fichiers que le jeu déclare, avec leur plafond (bruitage ou musique, SPEC 16).
  function soundFiles() {
    var out = {};
    var snd = def && def.sound;
    if (!snd || typeof snd !== 'object') return out;
    var files = snd.files && typeof snd.files === 'object' ? snd.files : {};
    Object.keys(files).forEach(function (name) { if (typeof files[name] === 'string') out[files[name]] = K.SOUND.SFX_BYTES; });
    var music = snd.music && typeof snd.music === 'object' ? snd.music : {};
    Object.keys(music).forEach(function (ph) { if (typeof music[ph] === 'string') out[music[ph]] = K.SOUND.MUSIC_BYTES; });
    return out;
  }

  /*
   * Fichiers du jeu reçus de l'hôte (nom → ArrayBuffer), décodés une fois pour toute la vie de l'iframe : seuls ceux
   * que le jeu déclare, sous leurs plafonds et sous celui du jeu. NOTE 2026-11 : on n'attend jamais plus de
   * DECODE_TIMEOUT_MS ; un fichier lent se pose en cours de manche (le son commun ou le silence en attendant).
   */
  function decodeSounds(raw) {
    if (!raw || typeof raw !== 'object' || !audio || typeof audio.decode !== 'function') return Promise.resolve();
    var caps = soundFiles();
    var total = 0;
    var jobs = [];
    Object.keys(caps).forEach(function (file) {
      var data = raw[file];
      if (!data || typeof data.byteLength !== 'number' || audio.hasFile(file)) return;
      if (data.byteLength > caps[file] || total + data.byteLength > K.SOUND.GAME_BYTES) return;
      total += data.byteLength;
      jobs.push(audio.decode(file, data));
    });
    if (jobs.length === 0) return Promise.resolve();
    return new Promise(function (resolve) {
      var timer = root.setTimeout(resolve, DECODE_TIMEOUT_MS);
      Promise.all(jobs).then(function () {
        root.clearTimeout(timer);
        resolve();
      });
    });
  }

  /*
   * v1.8 : l'hôte règle la musique hors manche ('lobby', 'podium' ou null) ; pendant une manche, le noyau la tient.
   * v1.9 : 'menu' pour le choix du mode et les réglages (sans fichier, le son du noyau garde celui du salon).
   */
  var HOST_PHASES = ['lobby', 'menu', 'podium'];
  function setPhase(p) {
    if (mirror || running || !audio || typeof audio.phase !== 'function') return;
    // v1.11 : l'hôte a repris la main sur la musique (pendant le ralenti, ou avant sa demande) ; rien ne relance le podium.
    if (rp) rp.music = false;
    cancelPodium();
    audio.phase(HOST_PHASES.indexOf(p) >= 0 ? p : null);
  }

  /*
   * Les images et les sons se décodent avant la manche, de façon asynchrone : un begin plus récent ou un stop
   * arrivé pendant ce temps rend la préparation caduque (beginSeq). Sans image ni son à décoder, la manche se crée
   * dans la même tâche que le begin, avant tout autre message.
   */
  function begin(msg) {
    dropReplay();
    stopLoop();
    silenceMusic();
    k = null;
    ahead = [];
    paused = false;
    // Fixé tout de suite : pendant le décodage, une bande reçue doit déjà être lue dans le bon sens.
    mirror = msg.mirror === true;
    var seq = ++beginSeq;
    Promise.all([decodeAssets(msg.assets), decodeSounds(msg.sounds)]).then(function (ready) {
      if (seq === beginSeq) createRound(msg, ready[0]);
    });
  }

  // PROTOCOL 17.4 : niveau de 1 à 5, 3 par défaut, que l'hôte l'ait écrit ou non (hôte d'avant la v1.7).
  function botLevel(players, pid) {
    var list = Array.isArray(players) ? players : [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p && p.id === pid) return Number.isInteger(p.level) && p.level >= 1 && p.level <= 5 ? p.level : 3;
    }
    return 3;
  }

  function createRound(msg, assets) {
    stepsSinceTape = 0;
    lastBegin = msg;
    lastAssets = assets;
    try {
      k = K.create({
        def: def,
        players: msg.players,
        options: msg.options,
        seed: msg.seed,
        surface: surface,
        audio: audio,
        mirror: mirror,
        // v1.11 (PROTOCOL 17.6 bis) : anneau privé du ralenti, demandé par l'hôte et le miroir dans begin ; ailleurs
        // (ancien hôte, aperçu), le noyau reste celui d'avant, octet pour octet.
        replay: msg.replay === true,
        // PROTOCOL 11.1 : style choisi par l'organisateur, record connu (survie), images décodées.
        style: msg.style,
        best: msg.best,
        assets: assets,
        // PROTOCOL 17.2 : mode choisi au salon ; le noyau résout la définition et prend le mode par défaut s'il l'ignore.
        variant: typeof msg.variant === 'string' ? msg.variant : null,
        // PROTOCOL 18 : partage de la cagnotte réglé au salon ; les mises viennent dans players[i].stake.
        pot: msg.pot,
        // v1.10 (PROTOCOL 20.7) : taille des camps ; le camp de chacun vient dans players[i].side.
        sides: msg.sides,
        // v1.10 (Q1-15) : aides de chaque place, dans S.round.cfg donc reçues à l'identique par le miroir.
        aids: msg.aids,
        // v1.10 (PROTOCOL §21.2) : réglages de l'écran, hors état ; le miroir ne les reçoit pas et garde les défauts.
        motion: mirror ? undefined : msg.motion,
        contrast: mirror ? undefined : msg.contrast,
        textScale: mirror ? undefined : msg.textScale,
        mix: mirror ? undefined : msg.mix,
        hooks: mirror ? null : hostHooks()
      });
      // Les robots tournent aussi dans le miroir : même code, même hasard, même niveau (17.4), donc mêmes coups que
      // chez l'hôte. Le niveau se lit dans players, que l'hôte et le miroir reçoivent à l'identique.
      (Array.isArray(msg.bots) ? msg.bots : []).forEach(function (pid) { k.addBot(pid, botLevel(msg.players, pid)); });
      audio.setMuted(!!msg.muted);
      if (recording && !mirror) k.record(true);
      // Image 0, figée : l'hôte affiche le terrain sous son compte à rebours.
      k.render();
    } catch (e) {
      fail('run', e);
      return;
    }
    post({ t: 'begun' });
  }

  function applyCfg(m) {
    var o = { motion: m.motion, contrast: m.contrast, textScale: m.textScale, mix: m.mix };
    if (k && typeof k.config === 'function') k.config(o);
    else if (audio && m.mix && typeof audio.setMix === 'function') audio.setMix(m.mix);
  }

  function start() {
    if (!k || running || k.ended) return;
    running = true;
    last = now();
    acc = 0;
    resetTrim(last);
    ahead = [];
    hudAt = last;
    if (!mirror) sendHud();
    raf = root.requestAnimationFrame(tick);
  }

  function onMessage(ev) {
    // Seul l'hôte pilote la manche : un autre cadre ne doit pas pouvoir injecter des entrées.
    if (ev.source !== host) return;
    var m = ev.data;
    if (!m || m.arc !== 1 || typeof m.t !== 'string') return;
    try {
      if (m.t === 'begin') begin(m);
      else if (m.t === 'mute') audio.setMuted(!!m.on);
      // Même type, deux sens : chez l'hôte { t: 'tape', on } règle l'enregistrement, au miroir { t: 'tape', tape } nourrit la file.
      else if (m.t === 'tape' && !mirror) setRecording(!!m.on);
      // Avant le test de k : un stop arrivé pendant le décodage des images annule la manche en préparation.
      else if (m.t === 'stop') stopRound();
      // v1.8 (H7) : fichiers du jeu envoyés d'avance, décodés sans attendre ; musique du salon et du podium.
      else if (m.t === 'sounds') decodeSounds(m.sounds);
      else if (m.t === 'music') setPhase(m.phase);
      // v1.10 (PROTOCOL §21.2) : réglages de l'écran changés en cours de route ; hors manche, seul le mélange compte.
      else if (m.t === 'cfg' && !mirror) applyCfg(m);
      // v1.10 (Q1-9) : geste reçu par la page qui porte le cadre (miroir du téléphone) : le son peut reprendre.
      else if (m.t === 'wake') { if (audio && typeof audio.resume === 'function') audio.resume(); }
      else if (!k) return;
      else if (m.t === 'start') start();
      else if (m.t === 'tape') feedTape(m.tape);
      else if (m.t === 'snap') sendSnap();
      else if (m.t === 'restore') restoreSnap(m.snap);
      // Le miroir ne prend ses entrées que dans les bandes : une entrée directe le ferait diverger.
      else if (m.t === 'input' && !mirror) k.setInput(m.pid, m.s);
      // PROTOCOL 13.2 : réponse d'un téléphone à la demande id ; comme une entrée, le miroir ne la reçoit que par les
      // bandes. Le noyau l'écarte si elle ne répond pas à la demande ouverte de ce joueur, et la nettoie.
      else if (m.t === 'text' && !mirror) k.setAnswer(m.pid, m.id, m.s);
      else if (m.t === 'conn' && !mirror) k.setConnected(m.pid, !!m.on);
      // v1.10 (PROTOCOL 20.8) : le miroir reçoit le remplacement dans la bande, jamais par l'hôte directement.
      else if (m.t === 'sub' && !mirror && typeof k.substitute === 'function') k.substitute(m.pid, m.level);
      else if (m.t === 'pause') paused = !!m.on;
      // v1.11 (PROTOCOL 22.2) : ralenti demandé à l'étape bilan, ou arrêté ; le miroir le joue depuis son propre anneau.
      else if (m.t === 'replay') onReplay(m.on === true);
    } catch (e) {
      fail('run', e);
    }
  }

  // Feuille du document : son fond paraît dans les bandes autour du canevas (écran hors 16:9, miroir du téléphone).
  function pageStyle(bg) {
    return 'html,body{margin:0;width:100%;height:100%;overflow:hidden;background:' + bg + '}';
  }

  function boot() {
    var style = doc.createElement('style');
    style.textContent = pageStyle(K.PALETTE.bg);
    doc.head.appendChild(style);
    var canvas = doc.createElement('canvas');
    doc.body.appendChild(canvas);
    try {
      def = K.takeDefinition();
      // NOTE 2026-11 (PROTOCOL 17.1, 17.6, reprise 41) : le meta du noyau dit render et turnOption, pour la base et pour
      //   chaque mode ; il part tel quel, l'iframe ne l'enrichit plus (le noyau et cette amorce viennent du même SDK).
      var meta = K.meta(def);
      // NOTE 2026-11 (v1.8, Q5) : un jeu plat thémé ne garde rien d'Arcadian, pas même ces bandes, qui restaient en
      //   #0a0a12 : elles prennent le bg du thème. meta.theme n'existe que pour un jeu plat qui le déclare ; sans lui,
      //   la feuille reste celle d'avant. Couleur revérifiée avant d'entrer dans le CSS.
      var bg = meta.theme && meta.theme.colors ? meta.theme.colors.bg : null;
      if (typeof bg === 'string' && THEME_BG.test(bg)) style.textContent = pageStyle(bg);
      // PROTOCOL 17.1 : le noyau choisit la surface (plate pour render: 'flat', pixel sinon). Un noyau d'avant la v1.7
      // n'a que CanvasSurface : c'est celle de tous les jeux d'avant.
      surface = typeof K.surfaceFor === 'function' ? K.surfaceFor(def, canvas, K.W, K.H) : K.CanvasSurface(canvas);
      audio = K.WebAudio();
      // v1.8 (H7) : recettes, fichiers et phases du jeu connus dès le salon (sound est un champ de la base, jamais d'un mode).
      if (typeof audio.sound === 'function') audio.sound(def.sound);
    } catch (e) {
      // PROTOCOL 17.1 : la surface vit autant que l'iframe et n'est jamais remplacée ; seul un chargement manqué après
      // sa naissance la rend inutile, et destroy() lui retire son écouteur resize (absent d'un noyau d'avant : rien).
      if (surface && typeof surface.destroy === 'function') {
        try { surface.destroy(); } catch (x) { /* déjà démontée */ }
      }
      surface = null;
      // Le message d'origine (erreur de syntaxe, DefError) est plus utile que le « aucun appel » qui en découle.
      var cause = K.loadErrors[0] || (e && e.message) || String(e);
      post({ t: 'error', phase: 'load', message: String(cause).slice(0, 300), frame: 0 });
      return;
    }
    root.addEventListener('message', onMessage);
    // Filet pour ce qui échapperait aux try/catch de la boucle : la manche s'arrête proprement côté hôte.
    root.addEventListener('error', function (ev) {
      if (k) fail('run', ev.error || ev.message);
    });
    post({ t: 'ready', meta: meta });
  }

  if (doc.body) boot();
  else doc.addEventListener('DOMContentLoaded', boot);
})(typeof globalThis !== 'undefined' ? globalThis : this);
