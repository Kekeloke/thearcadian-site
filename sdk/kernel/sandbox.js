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
 *   50 (2.13.1, S27 bis) : begin porte sizeSet (le noyau résout la taille d'origine s'il est faux), repris par le
 *   ralenti. { t: 'plan', id, variant, opt, n, quick } de l'hôte hors manche ; réponse { t: 'plan', id, cols, rows,
 *   plan?, starts } tirée d'une partie jetable (create avec preview), ou { t: 'plan', id, err: 'plan' } ; ignorée sans
 *   réponse en manche, au miroir, ou remplacée par une demande plus récente avant d'être servie.
 *   67 (2.13.3, E12) : { t: 'odds', id, variant, opt, n, practice, statsBy } sous les mêmes conditions ; réponse
 *   { t: 'odds', id, list: [{ id, name, art, n, plus, list: [{ item, p }] }] } ou { t: 'odds', id, err: 'odds' }.
 *   48.8 (2.13.3, E25) : { t: 'warm', variant, opt } de l'hôte pendant l'avant-partie, sans réponse : partie jetable
 *   jouée par tranches de fond, pour que la première manche parte d'un code déjà compilé.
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
 *   en avance. Message plan : scripts/test-taille-terrain.js (même faux cadre).
 */
(function (root) {
  'use strict';

  var K = root.ArcadianKernel;
  var host = root.parent;
  var doc = root.document;

  var STEP_MS = 1000 / 60;
  /*
   * 3 pas par image au plus : un accroc se rattrape en quelques images au lieu de figer l'écran. NOTE 2026-12 (2.13.1,
   * B2, perf/entrees.md) : 5 avant ; sur un écran à 120 Hz, jusqu'à 600 pas par seconde, et une image sautait de 5 pas.
   */
  var MAX_CATCH_UP = 3;
  var HUD_EVERY_MS = 250;
  /*
   * Un onglet revenu d'arrière-plan annonce plusieurs secondes d'un coup : on n'en garde que MAX_FRAME_MS. Au-delà, le
   * jeu avancerait seul pendant que les joueurs n'ont pas la main. NOTE 2026-12 (2.13.1, B2) : 250 ms avant ; après une
   * tâche de 300 ms de l'écran, 15 pas étaient rejoués avec la seule dernière entrée (le perso « passait le coin » que
   * le joueur avait voulu prendre). Au-delà de 100 ms, le jeu ralentit pour tous plutôt que de courir : tout le monde
   * regarde le même écran, et le chrono suit les pas.
   */
  var MAX_FRAME_MS = 100;
  /*
   * NOTE 2026-12 (2.13.3, E25, PROTOCOL §48.6) : pas pris au vol. À 120 Hz une image sur deux ne joue aucun pas : le geste
   * arrivé juste avant attendait l'image d'après (8,3 ms), sans raison. Un geste franc (k.setInput rend vrai) fait donc
   * jouer tout de suite un pas qui devait venir EAGER_MS au plus plus tard ; il est emprunté à l'horloge (acc passe sous
   * zéro), le jeu ne va jamais plus vite. Les pas restent les mêmes, dans le même ordre : seul leur instant bouge, ce que
   * ni la bande du miroir ni le ralenti ne voient.
   */
  var EAGER_MS = STEP_MS * 0.6;
  /*
   * NOTE 2026-12 (2.13.3, E25) : l'heure d'une image tremble de 0,1 à 0,3 ms, et un téléviseur bat à 59,94 Hz. Quand le
   * reste de l'accumulateur tombe au bord d'un pas, cette gigue donne une image sans pas puis une image à deux pas : le
   * geste attend une image de plus. Tant que l'heure de l'image reste à SNAP_MS d'une grille au demi-pas (60 et 120 Hz),
   * l'image vaut donc un multiple exact du demi-pas, et la grille se recale de SNAP_PULL de l'écart : le jeu suit un écran
   * à 59,94 Hz (0,1 % plus lent) au lieu de doubler un pas toutes les seize secondes. Au-delà, l'écart entier est rendu à
   * l'accumulateur : 50, 75, 90, 144 et 165 Hz gardent leur compte exact, 60 pas par seconde.
   */
  var SNAP_MS = 1.2;
  var SNAP_PULL = 0.02;
  /*
   * NOTE 2026-12 (2.13.3, E25, PROTOCOL §48.6) : définition adaptative de l'écran (jeu plat seulement). Un écran qui ne
   * tient pas 60 images par seconde pendant deux fenêtres de suite perd un cran de pixels ; le cran n'est gardé que s'il
   * gagne vraiment des images (GAIN), sinon l'écran retrouve sa définition et l'on n'essaie plus pendant LOCK_MS (quatre
   * fois plus à chaque échec) : quand c'est le calcul qui coûte, moins de pixels n'apporte rien. L'état n'en sait rien.
   * Toutes les UP_MS, un cran remonte à l'essai, écran fluide ou non : si les images n'en souffrent pas, il est gardé ;
   * sinon le cran revient en une fenêtre et l'essai suivant attend quatre fois plus (UP_MAX_MS au plus). Sans cette
   * attente croissante, un écran lent changeait de netteté et saccadait 3 s toutes les 25 s ; et une baisse gardée par
   * hasard (charge du poste qui varie) ne remontait plus jamais, faute de tenir 60 images par seconde.
   */
  var DEF = { WINDOW_MS: 1500, FRAMES: 20, SLOW_MS: 19.5, STEADY_MS: 1.5, GAIN: 0.92, LOCK_MS: 60000, UP_MS: 20000, UP_MAX_MS: 600000,
    SHARES: [1, 0.72, 0.5], FLOOR: 960 * 540 };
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
   * NOTE 2026-12 (2.13.3, E25, PROTOCOL 14.7) : dès qu'un canal direct est allumé, l'hôte demande every: 1 et chaque image
   * envoie ses pas tout de suite par ce canal ({ tape, only: 'dc' }), sans attendre le deuxième. Le relais, à 0,15 CPU,
   * garde exactement ses bandes de 2 pas ({ tape, only: 'relay' }). Une bande du canal redit les bandes d'avant, WINDOW en
   * tout : le canal n'est ni ordonné ni retransmis, la bande suivante remplace donc une bande perdue en une image, au
   * lieu d'un aller-retour qui retenait toute la suite. Le noyau du miroir saute les pas déjà joués (feed).
   */
  var TAPE_WINDOW = 3;
  /*
   * NOTE 2026-12 (2.13.3, contradiction de lat-miroir) : un Wi-Fi perd par rafales de 50 à 150 ms, pas un message par-ci
   * par-là. Trois bandes perdues de suite laissaient un trou que seule la copie du relais comblait, groupée par 100 ms
   * (§80.2) : plus d'images figées qu'avec l'ancien canal fiable. Une bande sur TAPE_WIDE_EVERY redit donc TAPE_WIDE bandes :
   * une rafale se répare dans les quatre images qui suivent sa fin, pour 28 % de débit en plus et aucun message.
   */
  var TAPE_WIDE = 8;
  var TAPE_WIDE_EVERY = 4;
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
   * NOTE 2026-12 (2.13.3, E25) : la marge suit le réseau. MIRROR_SLACK_STEPS n'est plus que la marge du départ ; elle descend
   * d'un pas après MIRROR_CALM_MS sans file vide, jusqu'à MIRROR_SLACK_MIN, et remonte d'un coup de ce que la file vide a duré,
   * MIRROR_SLACK_MAX au plus. La file elle-même grandit déjà de la durée de l'attente (les pas manqués se jouent après) : la
   * marge ne fait qu'empêcher le rattrapage de les rendre aussitôt. Une file vide plus de MIRROR_HOLD_MS n'est pas de la gigue
   * mais une pause ou une coupure (TCP attend 200 ms après une perte) : elle ne compte pas.
   * Rattrapage doux : au-delà de MIRROR_TRIM_FAR pas de trop, un pas de plus à chaque image comme avant ; en deçà, une image
   * sur MIRROR_TRIM_EVERY, qu'on ne remarque pas.
   * Valeurs choisies par scripts/test-miroir-retard.js : à 0 au lieu de 1, on gagne encore 4 ms mais une image se fige toutes
   * les 8 s environ ; à 5 au lieu de 3, un relais qui perd des paquets garde 1 pas de retard de plus pour rien.
   */
  var MIRROR_SLACK_MIN = 1;
  var MIRROR_SLACK_MAX = 3;
  var MIRROR_CALM_MS = 4000;
  var MIRROR_HOLD_MS = 100;
  var MIRROR_TRIM_FAR = 3;
  var MIRROR_TRIM_EVERY = 3;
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
   * v1.11 (PROTOCOL 22.1, 22.2) : ralenti du coup décisif, 240 pas montrés au plus, dans un second noyau jeté à la
   * fin. NOTE 2026-12-25 (D-471) : demi-vitesse loin du coup, un peu plus du quart autour de lui, 12 s au plus ; le
   * noyau tient la durée de chaque pas (K.replayMs).
   * NOTE 2026-12 : jamais restore() sur le noyau vivant. Son état, ses bandes et son empreinte appartiennent à la
   *   partie (miroir, résultat, aperçus) ; le ralenti ne fait que lire le clip qu'il rend.
   */
  var REPLAY_SHOW_MAX = 240;
  // Miroir : la demande vient par la manette et peut devancer les dernières bandes ; on attend la fin de la lecture.
  var REPLAY_WAIT_MS = 1500;
  var REPLAY_POLL_MS = 100;

  var def = null;
  var k = null;
  var surface = null;
  var audio = null;
  var running = false;
  var paused = false;
  var raf = 0;
  var last = 0;
  var acc = 0;
  // Un geste franc est arrivé et aucun pas ne l'a encore lu (EAGER_MS).
  var eager = false;
  // Heure de la dernière image sur la grille au demi-pas (snapFrame).
  var grid = 0;
  var hudAt = 0;
  var drawn = 0;
  var hudCoins = '';
  // Vrai quand cette iframe rejoue la manche d'un hôte (begin avec mirror: true) au lieu de la décider.
  var mirror = false;
  // Côté hôte : les bandes sont demandées. Retenu d'une manche à l'autre, appliqué à chaque begin.
  var recording = false;
  var stepsSinceTape = 0;
  // 2.13.3 (E25) : bandes à chaque image pour le canal direct ; half : pas partis par lui que le relais n'a pas encore ;
  // recent : dernières bandes du canal, redites dans la suivante.
  var fine = false;
  var half = null;
  var recent = [];
  var directTapes = 0;
  var needAt = -Infinity;
  // Rattrapage doux : début de la fenêtre en cours, plancher de la file sur celle-ci et sur la précédente.
  var trimAt = 0;
  var trimMin = Infinity;
  var trimPrev = 0;
  // Marge du moment, heure de sa dernière baisse ou file vide, début de l'attente en cours, images du rattrapage doux.
  var slack = MIRROR_SLACK_STEPS;
  var calmAt = 0;
  var dryAt = null;
  var trimTick = 0;
  // Réserve des bandes en avance : { tape, at } triés par from, at = heure d'arrivée de la bande.
  var ahead = [];
  // Numéro du dernier begin : une préparation d'images dépassée par un begin ou un stop plus récent est abandonnée.
  var beginSeq = 0;
  // v1.11 : begin et images de la manche en cours, pour fabriquer le noyau du ralenti à l'identique.
  var lastBegin = null;
  var lastAssets = null;
  // Ralenti en cours : { k, clip, end, shown, acc, last, raf } ; replayWait : attente du miroir.
  var rp = null;
  var replayWait = null;
  // 2.13.3 (E38) : l'hôte tient le son en veille (page cachée, autre page qui joue) ; un geste ne l'en sort pas.
  var kept = false;
  // Vrai du begin jusqu'à la création de la manche : les images et les sons se décodent, la manche est déjà décidée.
  var preparing = false;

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
    preparing = false;
    k = null;
    ahead = [];
  }

  function fail(phase, err) {
    var frame = k ? k.stats.frame : 0;
    stopRound();
    var message = err && err.message ? err.message : String(err);
    post({ t: 'error', phase: phase, message: String(message).slice(0, 300), frame: frame });
  }

  /*
   * 2.13.1 (PROTOCOL §48) : frame, le pas réellement joué (B4 : l'hôte en tire le délai geste-pas sans l'estimer à
   * l'horloge), et inv, les places aux commandes inversées (C13), seulement s'il y en a.
   */
  function sendHud() {
    var h = k.hud();
    var msg = { t: 'hud', timeLeft: h.timeLeft, scores: h.scores, out: h.out };
    if (k.stats && typeof k.stats.frame === 'number') msg.frame = k.stats.frame;
    // 2.13.3 (E25, PROTOCOL §82.2) : images dessinées depuis le chargement ; l'écran en tire ses images par seconde.
    msg.img = drawn;
    if (Array.isArray(h.inv)) msg.inv = h.inv;
    // 2.14.1 (D-434, PROTOCOL §86) : pièces ramassées par place, à chaque changement.
    if (Array.isArray(h.coins) && h.coins.join() !== hudCoins) {
      hudCoins = h.coins.join();
      msg.coins = h.coins;
    }
    post(msg);
  }

  /*
   * Pas fixe avec accumulateur : le jeu avance de 1/60 s quel que soit l'écran
   * (60, 120 ou 144 Hz), ce qui garde la simulation identique à celle du
   * validateur. On ne redessine que si l'état a avancé.
   */
  function playLive() {
    var steps = 0;
    while (steps < MAX_CATCH_UP && (acc >= STEP_MS || (eager && acc >= STEP_MS - EAGER_MS))) {
      acc -= STEP_MS;
      steps++;
      eager = false;
      var more = k.step();
      // NOTE 2026-12 (2.13.3) : la dernière bande part de finishRound, avec son empreinte ; prise ici quand la manche finissait
      // sur un pas pair, elle partait sans, et la fin d'une manche sur deux n'était pas contrôlée chez les spectateurs.
      if (recording && ++stepsSinceTape >= TAPE_EVERY_STEPS && !k.ended) flushTape();
      if (!more) break;
    }
    // Pas seul en fin d'image : le canal direct le reçoit sans attendre le suivant.
    if (fine && stepsSinceTape > 0 && steps > 0 && !k.ended) flushHalf();
    // B3 (2.13.1) : un reste borné ; sans cela un pas plus long que 16,7 ms ferait grossir le retard sans fin, puis
    // le jeu courrait en accéléré dès que la charge baisse.
    if (acc > MAX_FRAME_MS) acc = MAX_FRAME_MS;
    return steps;
  }

  function snapFrame(t, ms) {
    var q = Math.round(ms * 2 / STEP_MS) * STEP_MS / 2;
    var err = t - grid - q;
    if (q > 0 && Math.abs(err) <= SNAP_MS) {
      grid += q + err * SNAP_PULL;
      return q;
    }
    var out = t - grid;
    grid = t;
    return out;
  }

  // Définition adaptative (DEF) : cran, relevé de la fenêtre en cours, essai en cours (was, up), heure et délais des essais.
  var dn = { level: 0, full: 0, box: '', at: 0, n: 0, sum: 0, min: Infinity, slow: 0, was: 0, up: false, tryAt: 0, every: DEF.UP_MS,
    lockAt: -Infinity, lock: DEF.LOCK_MS };
  // Le cran et l'essai en cours survivent : une pause ou une manche neuve ne juge pas un essai, elle le recommence.
  function resetDef(t) {
    dn.at = t; dn.n = 0; dn.sum = 0; dn.min = Infinity; dn.slow = 0; dn.tryAt = t;
  }
  // Pixels au plus du cran en cours ; 0, la borne ordinaire.
  function defPixels() {
    return dn.level === 0 ? 0 : Math.round(dn.full * DEF.SHARES[dn.level]);
  }
  // Rend vrai quand la définition vient de changer : le canvas est vide, l'image se redessine dans la même tâche.
  function setDef(level) {
    var box = root.innerWidth + 'x' + root.innerHeight;
    var moved = dn.level > 0 && box !== dn.box;
    if (dn.level === 0 || moved) {
      // Pleine définition relue à chaque départ du cran 0 et à chaque changement de fenêtre (plein écran).
      surface.cap(0);
      dn.full = surface.canvas.width * surface.canvas.height;
      dn.box = box;
    }
    while (level > 0 && dn.full * DEF.SHARES[level] < DEF.FLOOR) level--;
    if (level === dn.level && !moved) return false;
    dn.level = level;
    surface.cap(defPixels());
    return true;
  }
  function watchDef(t, elapsed) {
    if (!surface || typeof surface.cap !== 'function' || !surface.canvas) return false;
    // Au-delà de MAX_FRAME_MS : onglet caché, tâche de l'hôte. Ce n'est pas le dessin.
    if (elapsed <= 0 || elapsed > MAX_FRAME_MS) return false;
    dn.n++;
    dn.sum += elapsed;
    if (elapsed < dn.min) dn.min = elapsed;
    if (t - dn.at < DEF.WINDOW_MS || dn.n < DEF.FRAMES) return false;
    var mean = dn.sum / dn.n;
    // Un téléviseur à 50 Hz rend 20 ms partout, une image sautée de temps en temps comprise : sa cadence, pas un retard.
    var slow = mean > DEF.SLOW_MS && !(mean < 21 && mean - dn.min <= DEF.STEADY_MS);
    dn.at = t; dn.n = 0; dn.sum = 0; dn.min = Infinity;
    if (dn.level > 0 && root.innerWidth + 'x' + root.innerHeight !== dn.box) {
      dn.was = 0;
      return setDef(dn.level);
    }
    if (dn.was > 0) {
      var was = dn.was;
      dn.was = 0;
      dn.slow = 0;
      dn.tryAt = t;
      if (dn.up && mean > was / DEF.GAIN) {
        dn.every = Math.min(dn.every * 4, DEF.UP_MAX_MS);
        return setDef(dn.level + 1);
      }
      if (dn.up ? !slow : mean <= was * DEF.GAIN) return false;
      // Les pixels n'y étaient pour rien : on ne les retouche plus de sitôt.
      dn.lockAt = t;
      dn.lock *= 4;
      return dn.up ? false : setDef(dn.level - 1);
    }
    dn.slow = slow ? dn.slow + 1 : 0;
    if (dn.slow >= 2 && dn.level < DEF.SHARES.length - 1 && t - dn.lockAt >= dn.lock) {
      dn.slow = 0;
      if (!setDef(dn.level + 1)) { dn.lockAt = t; return false; }
      dn.was = mean;
      dn.up = false;
      return true;
    }
    if (dn.level === 0 || t - dn.tryAt < dn.every) return false;
    dn.was = mean;
    dn.up = true;
    return setDef(dn.level - 1);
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
    slack = MIRROR_SLACK_STEPS;
    calmAt = t;
    dryAt = null;
    trimTick = 0;
  }

  // Fin d'une attente : la marge monte de ce qu'elle a duré, sauf si c'était une pause ou une coupure.
  function endDry() {
    var waited = last - dryAt;
    dryAt = null;
    calmAt = last;
    if (waited < MIRROR_HOLD_MS) slack = Math.min(MIRROR_SLACK_MAX, Math.max(slack + 1, Math.round(waited / STEP_MS)));
  }

  /*
   * rest : ce qui resterait en file après les pas dus de cette image. Deux fenêtres de MIRROR_TRIM_MS qui se suivent
   * font une fenêtre glissante de 500 à 1 000 ms sans garder l'historique image par image. last est l'heure de
   * l'image en cours (tick la pose avant de jouer). Rend le nombre de pas de trop, 0 sans rattrapage.
   */
  function shouldTrim(rest) {
    if (last - trimAt >= MIRROR_TRIM_MS) {
      // Fenêtre sans aucune image (onglet en arrière-plan juste après un départ) : rien d'observé, pas de rattrapage.
      trimPrev = trimMin === Infinity ? 0 : trimMin;
      trimMin = Infinity;
      trimAt = last;
    }
    if (rest < trimMin) trimMin = rest;
    if (dryAt === null && slack > MIRROR_SLACK_MIN && last - calmAt >= MIRROR_CALM_MS) {
      slack--;
      calmAt = last;
    }
    return Math.max(0, Math.min(trimPrev, trimMin) - slack);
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
    if (waiting > 0 && dryAt !== null) endDry();
    // Appelé à chaque image, mode rapide compris : le plancher d'une fenêtre ne doit pas dater d'avant une rafale.
    var over = shouldTrim(Math.max(0, waiting - due));
    var trim = over > MIRROR_TRIM_FAR || (over > 0 && ++trimTick % MIRROR_TRIM_EVERY === 0);
    var budget = waiting > MIRROR_BACKLOG_STEPS ? MIRROR_FAST_STEPS : Math.min(trim ? due + 1 : due, MIRROR_FAST_STEPS);
    var steps = 0;
    while (steps < budget && k.pending() > 0) {
      k.step();
      steps++;
    }
    // File vide : on attend la bande suivante sans accumuler de retard, sinon elle partirait en rafale.
    if (k.pending() === 0) acc = 0;
    if (due > 0 && waiting < due && dryAt === null && !k.ended) dryAt = last;
    // Empreinte différente : need tout de suite. Trou : need seulement quand la réserve a dépassé sa grâce.
    if (k.diverged()) askResync();
    checkAhead();
    return steps;
  }

  // full : la bande porte son empreinte quoi qu'il arrive (2.13.2, R13 : sinon une bande sur quatre, kernel.js).
  function flushTape(full) {
    stepsSinceTape = 0;
    var tape = k.takeTape(full === true);
    if (!fine && half === null) {
      if (tape) post({ t: 'tape', tape: tape });
      return;
    }
    if (tape) postDirect(tape);
    var whole = half !== null ? (tape ? joinTapes([half, tape]) : half) : tape;
    half = null;
    if (whole) post({ t: 'tape', tape: whole, only: 'relay' });
  }

  // Pas de cette image, pour le seul canal direct ; le relais les recevra avec les suivants, en une bande.
  function flushHalf() {
    var tape = k.takeTape(null);
    if (!tape) return;
    postDirect(tape);
    half = half !== null ? joinTapes([half, tape]) : tape;
  }

  function postDirect(tape) {
    // Bandes qui ne se suivent pas (cadence changée en route) : jointes, elles déclareraient des pas sans leurs entrées.
    var prev = recent[recent.length - 1];
    if (prev && prev.from + prev.n !== tape.from) recent = [];
    recent.push(tape);
    if (recent.length > TAPE_WIDE) recent.shift();
    var list = ++directTapes % TAPE_WIDE_EVERY === 0 ? recent : recent.slice(-TAPE_WINDOW);
    post({ t: 'tape', tape: list.length > 1 ? joinTapes(list) : tape, only: 'dc' });
  }

  /*
   * Bandes qui se suivent, réunies en une : la même que le noyau aurait rendue d'un coup (champs dans le même ordre). Seul
   * le premier nombre de chaque ligne, le pas dans la bande, est décalé ; l'empreinte est celle de la dernière.
   */
  function joinTapes(list) {
    var first = list[0];
    var lastOne = list[list.length - 1];
    var out = { v: first.v, from: first.from, n: lastOne.from + lastOne.n - first.from, ev: [] };
    var ans = [];
    var sub = [];
    list.forEach(function (tape) {
      var by = tape.from - first.from;
      var shift = function (row) { return by === 0 ? row : [row[0] + by].concat(row.slice(1)); };
      out.ev = out.ev.concat(tape.ev.map(shift));
      if (tape.ans) ans = ans.concat(tape.ans.map(shift));
      if (tape.sub) sub = sub.concat(tape.sub.map(shift));
    });
    if (lastOne.hash !== undefined) out.hash = lastOne.hash;
    if (ans.length > 0) out.ans = ans;
    if (sub.length > 0) out.sub = sub;
    return out;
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
    // Dernière bande avant 'end' : les spectateurs voient la manche jusqu'à son dernier pas, contrôlé par l'empreinte.
    if (recording) flushTape(true);
    stopLoop();
    // NOTE 2026-12 (2.13.3, E38, PROTOCOL §83.1) : le cadre ne joue que la musique de la manche ; celle du podium est à
    //   l'écran (HOST_PHASES de shell.js), qui la lance à end, ralenti compris. Le cadre la demandait aussi : muette
    //   faute de fichier, sauf dans un jeu qui prend le même fichier pour la manche et le podium, joué alors deux fois.
    silenceMusic();
    post({ t: 'end', result: result });
  }

  /* ---------- Ralenti du coup décisif (v1.11, PROTOCOL 22.1 et 22.2) ---------- */

  // Même définition, mêmes joueurs, mêmes réglages et mêmes robots que la manche : seul l'état de départ change.
  // Sans son (audio null) : quiet coupe déjà les effets du jeu, et la musique est à l'écran depuis end.
  function replayKernel(clip) {
    var msg = lastBegin;
    var rk = K.create({
      def: def, players: msg.players, options: msg.options, seed: msg.seed, surface: surface, audio: null,
      mirror: true, quiet: true, style: msg.style, best: msg.best, assets: lastAssets,
      variant: typeof msg.variant === 'string' ? msg.variant : null, pot: msg.pot, sides: msg.sides,
      practice: msg.practice === true, hooks: null,
      // 2.13.1 (PROTOCOL §50.4) : même taille que la manche, sinon le rejeu ne poserait pas le même terrain.
      sizeSet: msg.sizeSet === true,
      lead: msg.lead,
      // NOTE 2026-12 (2.13.2, §31) : mêmes stats de départ par place que la manche (sinon le ralenti diverge).
      statsBy: msg.statsBy, listed: msg.listed === true,
      // 2.13.2 (PROTOCOL §65) : même mémoire de « Rejouer » que la manche, sinon le ralenti pose une autre cour.
      carry: msg.carry,
      // 2.14.1 (D-442) : même graine de mise en place, sinon le ralenti rejouerait une autre partie.
      plan: msg.plan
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
      post({ t: 'replay', state: 'none' });
      return;
    }
    var x = { k: rk, clip: clip, end: clip.from + clip.n, shown: 0, acc: 0, last: now(), raf: 0 };
    rp = x;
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

  // Pas joués d'après l'horloge, avec accumulateur, comme la manche : même ralenti sur un écran à 60 ou à 144 Hz.
  function replayTick(t) {
    var x = rp;
    if (!x) return;
    x.raf = root.requestAnimationFrame(replayTick);
    x.acc += Math.min(Math.max(t - x.last, 0), MAX_FRAME_MS);
    x.last = t;
    var steps = 0;
    var r = '';
    try {
      while (r === '' && steps < MAX_CATCH_UP) {
        var ms = K.replayMs(x.clip.mark - x.k.stats.frame);
        if (x.acc < ms) break;
        x.acc -= ms;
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
    if (state) post({ t: 'replay', state: state });
  }

  // Arrêt sec (stop, begin, instantané du miroir) : pas d'image, ce qui suit s'en charge.
  function dropReplay() {
    stopReplayWait();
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
    if (paused) {
      grid = t;
      return;
    }
    acc += Math.min(Math.max(mirror ? elapsed : snapFrame(t, elapsed), 0), MAX_FRAME_MS);
    try {
      var steps = mirror ? playMirror() : playLive();
      // Le miroir d'un téléphone règle sa définition lui-même (PROTOCOL 9.3) ; le ralenti tient la surface.
      var redraw = !mirror && !rp && watchDef(t, elapsed);
      // Le ralenti tient la surface : la manche vivante ne la redessine qu'après lui (endReplay).
      if ((steps > 0 || redraw) && !rp) { k.render(); drawn++; }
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
      // v1.16 (2.13) : info { title, news, art } de a.stageInfo, seulement si le jeu l'a donnée (PROTOCOL §33.3).
      stage: function (n, total, info) { post(info ? { t: 'stage', n: n, total: total, info: info } : { t: 'stage', n: n, total: total }); },
      // PROTOCOL 13.2 : champ de saisie d'un joueur ; q = { id, text, max } à l'ouverture, null à la fermeture.
      // La fermeture qui suit une réponse sert d'accusé au téléphone.
      ask: function (pid, q) { post({ t: 'ask', pid: pid, q: q }); },
      // 2.14.2 (TR-14) : la partie est jouée, sa fin arrive (ralenti, rideau) ; l'écran ne peut plus l'arrêter.
      decided: function () { post({ t: 'decided' }); },
      // v1.10 (PROTOCOL 20.8) : remplaçant posé au début d'un pas ; refund dit si la mise du partant lui revient.
      subbed: function (pid, refund, frame) { post({ t: 'subbed', pid: pid, refund: refund === true, frame: frame }); },
      // v1.10 (Q1-12, PROTOCOL §21.2) : cause d'une élimination ; l'hôte la redit au téléphone de l'éliminé ({ k: 'cause' }).
      // 2.13.1 (S40) : img vrai quand le noyau a posé la bande sous le terrain, sur l'image ; sinon l'hôte la pose sous
      // l'image, dans sa bande (jamais par-dessus une case jouable).
      cause: function (pid, text, by, onImage, life) {
        var m = { t: 'cause', pid: pid, text: text, by: by };
        if (onImage === true) m.img = true;
        // 2.14.2 : une vie perdue, sans élimination ; l'hôte ne le dit pas « Éliminé » au téléphone.
        if (life === true) m.life = true;
        post(m);
      }
    };
  }

  function setKept(on) {
    kept = on;
    if (!audio) return;
    if (on && typeof audio.suspend === 'function') audio.suspend();
    else if (!on && typeof audio.resume === 'function') audio.resume();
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
  // every 1 : bandes à chaque image pour le canal direct (2.13.3, E25). Seul un changement de on repart de zéro : une
  // cadence changée en route garde la moitié déjà partie, que la bande suivante du relais doit porter.
  function setRecording(on, every) {
    fine = on && every === 1;
    if (!fine) recent = [];
    if (on === recording) return;
    recording = on;
    stepsSinceTape = 0;
    half = null;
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
    // Une manche neuve ne garde jamais la musique baissée d'une pause d'avant (AU-11).
    if (audio && typeof audio.pauseDuck === 'function') audio.pauseDuck(false);
    // Fixé tout de suite : pendant le décodage, une bande reçue doit déjà être lue dans le bon sens.
    mirror = msg.mirror === true;
    // 2.13.3 (E25) : miroir d'un téléphone, moins de pixels à remplir (mirror.js dit lequel) ; l'hôte garde les siens.
    // Son cran de définition aussi : remis à zéro ici, un écran lent rejouait toute la manche suivante en pleine définition.
    if (surface && typeof surface.cap === 'function') surface.cap(mirror ? msg.pixels : defPixels());
    preparing = true;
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
    preparing = false;
    stepsSinceTape = 0;
    half = null;
    recent = [];
    lastBegin = msg;
    lastAssets = assets;
    hudCoins = '';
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
        // v1.16 (PROTOCOL §40.8, lot S7) : entraînement seul, posé par l'hôte dans begin ; le miroir le reçoit pareil.
        practice: msg.practice === true,
        /*
         * 2.13.1 (PROTOCOL §50.4) : faux ou absent, le noyau pose la taille d'origine de l'effectif ; vrai, il garde les
         * crans choisis par l'hôte. Le miroir le reçoit pareil (mirror.js), pour poser le même terrain que l'écran.
         */
        sizeSet: msg.sizeSet === true,
        // 2.13.3 (F35) : secondes du décompte, que l'écran d'ouverture du jeu compte dans son total ; même valeur au miroir.
        lead: msg.lead,
        /*
         * NOTE 2026-12 (2.13.2, §31) : cette liste blanche oubliait les stats de départ par place (statsBy, places 0 à 7,
         * PROTOCOL §57.1) et le groupe public (listed) : le noyau ne les voyait
         * jamais en vraie partie, d'où les mêmes stats pour tous. Tout champ de begin que lit le noyau passe ici.
         */
        statsBy: msg.statsBy,
        listed: msg.listed === true,
        // NOTE 2026-12-22 (PROTOCOL §65, D-314) : mémoire de la partie finie, posée par l'hôte au seul « Rejouer ».
        carry: msg.carry,
        // NOTE 2026-12 (2.14.1, D-442, PROTOCOL §65) : graine de mise en place de la partie rejouée à l'identique.
        plan: msg.plan,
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
    var begun = { t: 'begun' };
    // 2.13.3 (F35) : l'image 0 porte un écran à lire ; l'hôte tient son décompte à l'écart.
    if (!mirror && typeof k.opening === 'function' && k.opening()) begun.opening = true;
    post(begun);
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
    eager = false;
    grid = last;
    resetDef(last);
    resetTrim(last);
    ahead = [];
    hudAt = last;
    if (!mirror) sendHud();
    raf = root.requestAnimationFrame(tick);
  }

  /* ---------- Aperçu de la taille du terrain (2.13.1, PROTOCOL §50.5, SPEC §40, lot S27 bis) ---------- */

  /*
   * NOTE 2026-12 (S27 bis, conception-taille-deux-axes.md §4.2) : pendant que l'hôte règle la largeur et la hauteur,
   * l'écran montre le vrai terrain. Seul le jeu sait où il pose piliers, caisses et sols : le plan sort de son init,
   * mais dans une partie jetable. La partie vivante du cadre, son canevas, son son, son bandeau et ses bandes ne sont
   * jamais touchés, et la partie jetable n'est jamais dessinée (surface nulle, aucun pas, aucun draw) : ni carte
   * « MANCHE 1 », ni persos sans couleur choisie. L'écran peint le plan par ArcadianKernel.paintPlan, comme le
   * téléphone et la vue distante ; l'image vraie du jeu (draw hors écran) est reportée en 2.13.2.
   * Graine fixe : mêmes réglages, même plan (cache de l'écran ; Z48 compare au validateur une vraie partie de même
   * graine).
   */
  var PLAN_SEED = 4242;
  // PROTOCOL §50.5 : id entier de 1 à 2³¹ − 1 ; B1 : huit places au plus dans une manche.
  var PLAN_ID_MAX = 2147483647;
  var PLAN_SEATS_MAX = 8;
  // Demande en attente : une plus récente la remplace sans réponse, l'écran n'attend que la dernière (§50.5, §3.6).
  var planAsk = null;
  var planTimer = null;
  var planPort = null;

  /*
   * Manche en préparation, en compte à rebours ou en jeu, ralenti, ou miroir : demande ignorée sans réponse (§50.5).
   * Une partie jetable coûte jusqu'à 150 ms (recherche des départs à 7) : elle ferait sauter des pas à la manche.
   */
  function roundBusy() {
    return mirror || preparing || rp !== null || (k !== null && !k.ended);
  }

  /*
   * Servie dans une tâche à part : une rafale de demandes ne coûte qu'une partie jetable, celle de la dernière. quick
   * n'est pas lu : l'écran de la 2.13.1 l'envoie à faux et peint seul la trame d'un geste en cours (§50.7) ; ce qui
   * arrive ici est servi en entier, c'est ce plan qui fait foi.
   */
  function askPlan(m) {
    if (!Number.isInteger(m.id) || m.id < 1 || m.id > PLAN_ID_MAX) return;
    planAsk = m;
    if (planTimer !== null) return;
    /*
     * NOTE 2026-12-22 (2.13.2, captures 28 et 31, V6 et V7) : hors manche, le cadre est sous une vue cachée
     * (visibility: hidden) et d'une autre origine : Chromium peut y caler les minuteries sur la seconde, et le
     * plan arrivait après l'attente de l'écran (1 s alors), jamais peint (ni caisse ni tapis). Un message de canal
     * n'est pas ralenti de la sorte.
     */
    if (planPort === null && typeof root.MessageChannel === 'function') {
      var ch = new root.MessageChannel();
      ch.port1.onmessage = servePlan;
      planPort = ch.port2;
    }
    if (planPort === null) planTimer = root.setTimeout(servePlan, 0);
    else { planTimer = true; planPort.postMessage(0); }
  }

  // Le refus se teste au moment de servir : un begin arrivé entre la demande et la tâche l'emporte.
  function servePlan() {
    planTimer = null;
    var m = planAsk;
    planAsk = null;
    if (m === null || roundBusy()) return;
    var out;
    try {
      out = makePlan(m);
    } catch (e) {
      /*
       * Jamais un message error (PROTOCOL §50.5) : il arrêterait la manche et compterait un plantage du jeu, alors
       * qu'un aperçu raté ne coûte que la trame à l'écran.
       */
      out = null;
    }
    post(out !== null ? out : { t: 'plan', id: m.id, err: 'plan' });
  }

  // Effectif de la partie jetable : celui de l'écran, borné par le mode (l'hôte seul au Terrain compte 1).
  function planSeats(mdef, asked) {
    var pl = mdef.players !== null && typeof mdef.players === 'object' ? mdef.players : {};
    var lo = Number.isInteger(pl.min) && pl.min >= 1 ? pl.min : 1;
    var hi = Number.isInteger(pl.max) && pl.max >= lo ? Math.min(pl.max, PLAN_SEATS_MAX) : PLAN_SEATS_MAX;
    return Math.max(lo, Math.min(hi, Number.isInteger(asked) ? asked : lo));
  }

  /*
   * Plan et départs rendus par k.sizePlan() de la partie jetable : le noyau appelle le crochet pur
   * terrain.size.plan(s, a), contrôle ses lettres (Z48) et relève les départs comme pour O9 (ceux du crochet, de la
   * carte choisie, sinon rimStarts). Une seule source pour l'aperçu et pour le contrôle de la vraie partie. null si le
   * mode n'a pas de terrain.size : l'écran garde la trame.
   */
  function makePlan(m) {
    var variant = typeof m.variant === 'string' ? m.variant : null;
    var n = planSeats(K.resolveVariant(def, variant), m.n);
    // Places neutres (§50.5) : pseudo « Joueur k », aucune couleur, aucun robot, aucun camp ; rien n'en est dessiné.
    var seats = [];
    for (var i = 0; i < n; i++) seats.push({ id: i, name: 'Joueur ' + (i + 1) });
    /*
     * sizeSet vrai : l'écran a déjà résolu la taille d'origine. quiet coupe son, musique et crochets ; preview arrête
     * create à init, sans carte de manche, robots ni a.save.
     */
    var pk = K.create({
      def: def, players: seats, options: m.opt !== null && typeof m.opt === 'object' ? m.opt : {}, seed: PLAN_SEED,
      surface: K.NullSurface(), audio: null, hooks: null, variant: variant, sizeSet: true, preview: true,
      mirror: false, quiet: true, replay: false
    });
    var got = typeof pk.sizePlan === 'function' ? pk.sizePlan() : null;
    if (got === null || typeof got !== 'object') return null;
    var out = { t: 'plan', id: m.id, cols: got.cols, rows: got.rows, starts: got.starts };
    // Sans crochet plan, ou plan refusé par le noyau : taille et départs seuls, plan absent (§50.5).
    if (typeof got.plan === 'string') out.plan = got.plan;
    // SPEC §40.12 (S53) : teinte du décor choisi, contrôlée par le noyau, jamais sans plan.
    if (out.plan !== undefined && got.tint !== null && typeof got.tint === 'object') out.tint = got.tint;
    // 2.14.2 (D-465, TR-07) : ce qui est coché et n'a pas de place à cette taille, contrôlé par le noyau.
    if (Array.isArray(got.miss)) out.miss = got.miss;
    return out;
  }

  /*
   * NOTE 2026-12 (2.13.3, E12, SPEC §52, PROTOCOL §67) : les chances de ce que cache une caisse, demandées par l'écran
   * à chaque réglage changé. Même voie que l'aperçu : des parties jetables, jamais dessinées ni avancées d'un pas. Un
   * seul départ dirait les caisses d'un seul terrain : la réponse est la moyenne de ODDS.SEEDS graines. Une partie par
   * tour de boucle, pour que le salon ne fige pas ; une demande plus récente abandonne celle en cours.
   */
  var oddsJob = null;
  var oddsPort = null;
  function askOdds(m) {
    if (!Number.isInteger(m.id) || m.id < 1 || m.id > PLAN_ID_MAX) return;
    var idle = oddsJob === null;
    oddsJob = { m: m, runs: [] };
    if (idle) nextOdds();
  }
  function nextOdds() {
    if (oddsPort === null && typeof root.MessageChannel === 'function') {
      var ch = new root.MessageChannel();
      ch.port1.onmessage = serveOdds;
      oddsPort = ch.port2;
    }
    if (oddsPort === null) root.setTimeout(serveOdds, 0);
    else oddsPort.postMessage(0);
  }
  function serveOdds() {
    var job = oddsJob;
    if (job === null) return;
    if (roundBusy()) { oddsJob = null; return; }
    var got = null;
    try { got = oddsRun(job.m, PLAN_SEED + job.runs.length * 7919); } catch (e) { got = null; }
    if (got !== null) job.runs.push(got);
    if (got !== null && job.runs.length < K.ODDS.SEEDS) { nextOdds(); return; }
    oddsJob = null;
    // Comme l'aperçu, un calcul raté n'est jamais un message error : l'écran cache le « i », la partie se joue.
    post(got !== null ? { t: 'odds', id: job.m.id, list: K.oddsMean(job.runs) } : { t: 'odds', id: job.m.id, err: 'odds' });
  }
  // Sans preview : le contenu des caisses se décide à la première manche, après init.
  function oddsRun(m, seed) {
    var variant = typeof m.variant === 'string' ? m.variant : null;
    var n = planSeats(K.resolveVariant(def, variant), m.n);
    var seats = [];
    for (var i = 0; i < n; i++) seats.push({ id: i, name: 'Joueur ' + (i + 1) });
    return K.create({
      def: def, players: seats, options: m.opt !== null && typeof m.opt === 'object' ? m.opt : {}, seed: seed,
      surface: K.NullSurface(), audio: null, hooks: null, variant: variant, sizeSet: true, practice: m.practice === true,
      // Comme begin : les stats par place changent ce que donnent les caisses (poussée déjà acquise).
      statsBy: m.statsBy,
      mirror: false, quiet: true, replay: false
    }).odds();
  }

  /* ---------- Préchauffage (2.13.3, PROTOCOL §48.8, E25) ---------- */

  /*
   * NOTE 2026-12 (2.13.3, E25, mesuré) : à la première manche d'une page neuve, le moteur JavaScript lit et compile
   * chaque fonction du jeu au moment où elle sert, au pire moment : 88 ms au premier pas des robots d'Aventure à 8, 43 ms
   * au Carillon, 15 ms à l'entrée de l'Arcade, contre 1 à 4 ms la fois d'après. L'écran hôte demande donc, pendant
   * l'avant-partie, une partie jetable du mode choisi, à huit robots, jouée par tranches en tâche de fond ; la vraie
   * manche part d'un code déjà compilé. Rien n'en sort : ni son, ni message, ni image visible, et la vraie partie n'en
   * change pas d'un octet (le jeu ne garde rien hors de s, règle A3 ; suite test-pas-operations.js).
   * Une manche qui se prépare l'arrête aussitôt. Un raté se tait.
   * NOTE 2026-12 (contradiction, compté en octets de code compilés pendant la manche) : une seule fois par mode ne tient pas.
   * Le moteur jette le code resté sans servir (six ramasse-miettes majeurs, ou 30 s) pendant qu'on règle la partie, et les
   * options changent le code qui sert : chauffé au Puits, le Lampion compilait encore 22,8 Ko en manche, 0,9 après relance.
   * D'où une relance courte (AGAIN pas) quand les options ont changé ou que la dernière date de plus de KEEP_MS.
   */
  var WARM = { SEED: 977, STEPS: 900, AGAIN: 300, KEEP_MS: 25000, SLICE_MS: 4, BUDGET_MS: 3000, DRAW_EVERY: 45, PIXELS: 640 * 360, LEVEL: 5 };
  var warmJob = null;
  var warmed = Object.create(null);
  // Dernière partie jetable menée au bout : mode et options, heure de fin.
  var warmLast = { key: null, at: 0 };

  function askWarm(m) {
    var variant = typeof m.variant === 'string' ? m.variant : null;
    if (roundBusy() || !canWarm()) return;
    var key = JSON.stringify([variant, m.opt]);
    if (warmLast.key === key && now() - warmLast.at < WARM.KEEP_MS) return;
    var idle = warmJob === null;
    if (!idle && warmJob.key === key) return;
    if (!idle) endWarm();
    warmJob = { variant: variant, key: key, m: m, k: null, surface: null, steps: 0, spent: 0,
      most: warmed[variant || ''] === true ? WARM.AGAIN : WARM.STEPS };
    if (idle) nextWarm();
  }
  // Tâche de fond : un geste, un message ou une image passe toujours devant. Un navigateur qui ne sait pas la donner s'en
  // passe : une minuterie disputerait le fil à l'avant-partie.
  function canWarm() {
    return Boolean(root.scheduler) && typeof root.scheduler.postTask === 'function';
  }
  function nextWarm() {
    root.scheduler.postTask(serveWarm, { priority: 'background' });
  }
  function endWarm() {
    var j = warmJob;
    warmJob = null;
    if (j !== null && j.surface && typeof j.surface.destroy === 'function') j.surface.destroy();
  }
  function serveWarm() {
    var j = warmJob;
    if (j === null) return;
    if (roundBusy()) { endWarm(); return; }
    var t0 = now();
    try {
      if (j.k === null) j.k = makeWarm(j);
      else {
        do {
          j.k.step();
          j.steps++;
          if (j.steps % WARM.DRAW_EVERY === 0) { j.k.render(); break; }
        } while (now() - t0 < WARM.SLICE_MS && j.steps < j.most && !j.k.ended);
      }
    } catch (e) {
      j.steps = j.most;
    }
    j.spent += now() - t0;
    if (j.steps >= j.most || j.spent >= WARM.BUDGET_MS || (j.k !== null && j.k.ended)) {
      warmed[j.variant || ''] = true;
      warmLast = { key: j.key, at: now() };
      endWarm();
      return;
    }
    nextWarm();
  }
  // Effectif du mode au complet, robots au plus fort : les chemins de code les plus lourds, que la manche peut prendre.
  function makeWarm(j) {
    var n = planSeats(K.resolveVariant(def, j.variant), PLAN_SEATS_MAX);
    var seats = [];
    for (var i = 0; i < n; i++) seats.push({ id: i, name: 'Joueur ' + (i + 1), color: K.PLAYER_COLORS[i], shape: i });
    // Dessin d'un jeu plat dans un petit canevas détaché, qui n'est jamais montré ; un jeu pixel n'en a pas besoin.
    if (def.render === 'flat' && typeof K.surfaceFor === 'function') {
      j.surface = K.surfaceFor(def, doc.createElement('canvas'), K.W, K.H);
      if (typeof j.surface.cap === 'function') j.surface.cap(WARM.PIXELS);
    }
    var opt = j.m.opt;
    var wk = K.create({
      def: def, players: seats, options: opt !== null && typeof opt === 'object' ? opt : {}, seed: WARM.SEED,
      surface: j.surface || K.NullSurface(), audio: null, hooks: null, variant: j.variant, mirror: false, quiet: true,
      replay: false
    });
    for (var p = 0; p < n; p++) wk.addBot(p, WARM.LEVEL);
    return wk;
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
      else if (m.t === 'tape' && !mirror) setRecording(!!m.on, m.every);
      // Avant le test de k : un stop arrivé pendant le décodage des images annule la manche en préparation.
      else if (m.t === 'stop') stopRound();
      // v1.8 (H7) : fichiers du jeu envoyés d'avance, décodés sans attendre ; musique du salon et du podium.
      else if (m.t === 'sounds') decodeSounds(m.sounds);
      else if (m.t === 'music') setPhase(m.phase);
      // v1.10 (PROTOCOL §21.2) : réglages de l'écran changés en cours de route ; hors manche, seul le mélange compte.
      else if (m.t === 'cfg' && !mirror) applyCfg(m);
      // v1.10 (Q1-9) : geste reçu par la page qui porte le cadre (miroir du téléphone) : le son peut reprendre.
      else if (m.t === 'wake') { if (!kept && audio && typeof audio.resume === 'function') audio.resume(); }
      // 2.13.3 (E38, PROTOCOL §83.1) : une seule page joue. NOTE 2026-12 : l'écran caché ne taisait que ses propres
      //   lecteurs ; la musique de la manche, elle, continuait dans l'onglet oublié (baissée par la pause, jamais coupée).
      else if (m.t === 'hold') setKept(m.on === true);
      // 2.13.1 (PROTOCOL §50, S27 bis) : avant le test de k, l'aperçu se demande hors manche, quand k est souvent null.
      else if (m.t === 'plan') askPlan(m);
      else if (m.t === 'odds') askOdds(m);
      else if (m.t === 'warm') askWarm(m);
      else if (!k) return;
      else if (m.t === 'start') start();
      else if (m.t === 'tape') feedTape(m.tape);
      else if (m.t === 'snap') sendSnap();
      else if (m.t === 'restore') restoreSnap(m.snap);
      // Le miroir ne prend ses entrées que dans les bandes : une entrée directe le ferait diverger.
      else if (m.t === 'input' && !mirror) {
        if (k.setInput(m.pid, m.s) === true) eager = true;
      }
      // PROTOCOL 13.2 : réponse d'un téléphone à la demande id ; comme une entrée, le miroir ne la reçoit que par les
      // bandes. Le noyau l'écarte si elle ne répond pas à la demande ouverte de ce joueur, et la nettoie.
      else if (m.t === 'text' && !mirror) k.setAnswer(m.pid, m.id, m.s);
      else if (m.t === 'conn' && !mirror) k.setConnected(m.pid, !!m.on);
      // v1.10 (PROTOCOL 20.8) : le miroir reçoit le remplacement dans la bande, jamais par l'hôte directement.
      // NOTE 2026-12-25 (D-465) : early, parti pendant le 3-2-1 (sa mise lui revient) ; level 0, personne à sa place.
      else if (m.t === 'sub' && !mirror && typeof k.substitute === 'function') k.substitute(m.pid, m.level, m.early === true);
      // 2.14.2 (D-460) : mise que le compte n'a pas couverte ; le miroir l'apprend par la bande.
      else if (m.t === 'unstake' && !mirror && typeof k.unstake === 'function') k.unstake(m.pid);
      // 2.14.1 (D-439) : une IA joue la place d'un absent, puis la lui rend ; le miroir l'apprend par la bande.
      else if (m.t === 'pilot' && !mirror && typeof k.pilot === 'function') k.pilot(m.pid, m.on ? m.level : 0);
      else if (m.t === 'pause') {
        paused = !!m.on;
        // Le relevé de la définition ne compte pas les images d'une pause.
        resetDef(now());
        // 2.13.1 (AU-11, PROTOCOL §47) : la musique de manche baisse pendant la pause et remonte à la reprise.
        if (audio && typeof audio.pauseDuck === 'function') audio.pauseDuck(paused);
      }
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
    // 2.13.3 (E38) : cadre retiré ou page quittée, le contexte se ferme avec lui sans attendre le ramasse-miettes ; une
    // page gardée par l'historique (persisted) peut revenir : elle ne fait que se taire.
    root.addEventListener('pagehide', function (ev) {
      if (ev && ev.persisted) audio.suspend();
      else if (typeof audio.close === 'function') audio.close();
    });
    root.addEventListener('pageshow', function (ev) {
      if (ev && ev.persisted && !kept) audio.resume();
    });
    // Filet pour ce qui échapperait aux try/catch de la boucle : la manche s'arrête proprement côté hôte.
    root.addEventListener('error', function (ev) {
      if (k) fail('run', ev.error || ev.message);
    });
    post({ t: 'ready', meta: meta });
  }

  if (doc.body) boot();
  else doc.addEventListener('DOMContentLoaded', boot);
})(typeof globalThis !== 'undefined' ? globalThis : this);
