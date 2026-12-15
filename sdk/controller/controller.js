/* Arcadian — manette téléphone (PROTOCOL.md §4, §8.2 et §9, SPEC.md §5, §12 et §13).
   Rôle : script classique qui attache globalThis.ArcadianController = { mount(root) }. Le téléphone n'exécute aucun code
   de jeu : il rejoint une salle du relais, affiche la disposition demandée (ArcadianPad, sdk/controller/pad.js) et envoie
   des entrées [x, y, mask].
   Contrat : tour par tour, la phase « playing » porte data.turn = { pid, name, color, seconds } ; le joueur du tour voit
   « À TOI ! » et son chrono, les autres « TOUR DE <NOM> » ; turn.pid nul = coup en résolution, « COUP JOUÉ » pour tous
   (§9.1). Hors de son tour, commandes grisées dont rien ne part. data.turn = { all: true, seconds } : phase tous
   ensemble, « TOUS ENSEMBLE ! », commandes actives pour tous, chrono, vibration courte (§10.2). Écran privé :
   { k: 'screen', pic } redessiné par ArcadianKernel.paintPhone (§9.2). Miroir : iframe /v.html, messages arcv, view
   et need vers le relais (§9.3). Profil (§10.6) : avec une session du site (ArcadianAPI.session()), pseudo proposé
   d'office, join porte avatar (identifiant du compte) et la photo s'affiche dans le bandeau. Formats (§11.2) : la phase
   « playing » porte data.stage = { n, total } en aventure, « NIVEAU n / total » quand le niveau change ; la phase
   « over » porte data.outcome ('win' ou 'lose', coopération) et data.record (vrai, record battu en survie) :
   « VICTOIRE » ou « DÉFAITE » à la place du rang, puis la part du joueur ; « NOUVEAU RECORD ».
   v1.5 (PROTOCOL §4, §12 à §14, SPEC §17) : chaque entrée porte son numéro n, cadence de 16 ms pour le joystick et
   100 envois/s au plus, appuis jamais différés, neutre redit 60 ms après un relâchement. Soirée : joined.game nul ou
   { t: 'game', game: null } = « L’hôte choisit le jeu » ; { t: 'game', game, wait } change de jeu sans quitter la
   salle (commandes refaites si la disposition change) ; wait = banc, rien n'est émis, texte selon la phase (§12.4).
   Saisie : { k: 'ask', id, text, max } ouvre un champ natif (clavier du téléphone), réponse { t: 'txt', id, s }.
   Lien direct : avec joined.direct, ArcadianDirect.pad double chaque entrée sur un canal WebRTC (§14.3) ; après une
   sonde de l'hôte, les positions du joystick partent aussi seules sur le canal (règle 5), le relais gardant les numéros
   et les cadences de la v1.5. Pastille cerclée (data-direct : on, trying, off), ligne « Lien direct » ou « Par
   Internet » sur l'attente ; retry() au retour du réseau (online, connection change), au retour au premier plan
   (visibilitychange, pageshow) et toutes les 31 s, page visible, au salon et au podium seulement ; avec ?net=1, gel du
   premier RTCPeerConnection et attente d'envoi. 2026-12 (§14.2 bis) : canal ouvert, ces signaux demandent à l'écran
   de réparer la connexion (hint, en toutes phases) ; canal fermé pendant une manche, ils attendent la première phase
   hors manche (netMoved) ; canal tombé hors manche, hello à +1 s, +3 s et +10 s ; sans WebRTC, hello à v 0 ; ligne
   selon le chemin (kind) et la cause du dernier échec (why) ; &net=1 complet (chemin, réparations, causes, LNA).
   v1.6 (PROTOCOL §15.5) : avec game.info, écran brief entre deux manches (fiche, essai de la vraie disposition dont
   rien ne part, fiche abrégée d'un jeu déjà vu) et « Je suis prêt » ({ t: 'rdy', on }, accusé du relais) si
   joined.ready existe ; décompte « 3, 2, 1 » ; légendes des commandes au début de la manche seulement ; « Ensuite »
   sur l'écran de fin ; rappels de l'arrivée ; rappel des légendes et essai au banc. Sans game.info, écrans d'avant.
   v1.6 (PROTOCOL §16.4) : { k: 'score', award? } met « TON TITRE : … » sous le rang de l'écran de fin, repassé par
   cleanText du noyau ; sans award, l'écran de fin d'avant.
   v1.6 (PROTOCOL §12.6, soirée durable) : { t: 'hc', on } et joined.hc disent si l'écran de l'hôte est là ; absent,
   surcouche « L'écran revient… », commandes grisées, place et jeton gardés (le relais attend 15 min). bye 'kicked' :
   « Tu as été retiré », jeton oublié, « Rejoindre à nouveau » entre comme un nouveau venu. bye 'ended' (« Terminer la
   soirée ») et 'host_left' : salle fermée, jeton et code oubliés. Sans hc, comportement d'avant.
   v1.7 (PROTOCOL §17) : fiche avec le mode choisi (info.variant.label), les manches d'un match (info.rounds), une
   durée jusqu'à une heure et 20 niveaux ; écran privé d'un jeu plat (info.render 'flat') sur surfaceFor du noyau.
   Jeu qui déclare info.save : bloc « Ta progression dans ce jeu » (Google Identity Services, connexion de
   développement en local, invité), jeton du joueur sous arcadian.player, à part de la session du site ; à chaque
   joined et à chaque game d'un autre jeu, GET /api/saves/<slug> puis { t: 'sav', d } au relais ; { k: 'save', d } :
   PUT, un nouvel essai au plus, les PUT l'un après l'autre et jamais un essai qu'une sauvegarde plus récente du même jeu
   a dépassé, puis « Progression enregistrée » sur l'écran de fin. Sans info.save, rien ne change.
   Suite v1.7 : « Effacer mes sauvegardes » (confirmation, DELETE /api/players/me avec { confirm: 'SUPPRIMER' }, puis
   jeton oublié et link.dropSave) ; data.turn.dir annoncé au début d'une manche (bulle) et gardé en flèche dans le
   bandeau, data.turn.held fige le chrono (barres de pause) ; panneau de saisie : « Ne tape jamais de mot de passe ici. ».
   v1.8 (PROTOCOL §18) : data.pre des phases lobby et over (readPre) : panneau de l'avant-partie sous le titre de la
   fiche (un jeu sans fiche n'y montre que son titre), « Étape n sur m », couronne du chef sur le bandeau et dans le
   panneau. Le chef choisit le mode, les réglages, la mise commune (−100 à +100) et la cagnotte, puis « Suivant » ou
   « Retour » ; au podium, « Rejouer » et « Retour au salon ». Les autres lisent les mêmes valeurs. Aux mises, chacun voit
   son or, son grade, son XP « xp / seuil », ses victoires et défaites et ses gains possibles par rang, puis « Je suis »
   ou « Je passe ». Envoi par link.pick (message brut sur un ancien relay-client.js), 4 au plus par 1,15 s ; la valeur
   touchée se montre aussitôt, puis celle que redit l'hôte. Sans data.pre, rien ne change.
   v1.8, habillage et manette (PROTOCOL §18.5, §18.7) : game.info.theme d'un jeu plat, revérifié par readTheme (Q5), pose
   data-themed et les variables --t-* sur la racine dès que le jeu est choisi (polices de ArcadianKernel.FONTS posées
   par FontFace, titre du jeu à la place du logo, barre du navigateur au fond du jeu) et sur la racine du miroir
   (v.html) ; sans thème, rien ne change. Joystick ou boutons pour une disposition à direction : bouton du bandeau et
   de l'essai, choix retenu par sorte de jeu (croix, joystick, gauche/droite ; store dirs), la commande du jeu par
   défaut, et passé à pad.js (opts.dirStyle). Pliant déplié : window.viewport.segments, sinon forme de l'écran en
   plein écran (recherche-pliants.md) ; data-fold sur la racine ('bottom', 'right'), aucune moitié tant que la saisie
   est ouverte, verrou d'orientation où le pli est horizontal, bouton « Une moitié » ou « Plein écran » du bandeau
   (icône sur une moitié), choix retenu (store fold). Sauvegarde : { t: 'sav', d, o }, o le compte opaque que rend
   GET /api/saves/<slug> (owner), pour « un compte, une mise » chez l'hôte. « Suivant » et « Retour » portent l'étape
   vue (pick go, back).
   v1.9 (finition de Boom Royal, décisions 2, 3, 5 et 9 du contrat) : une étape de l'avant-partie = un écran. La fiche ne
   garde que ce que l'étape demande (leanBrief, data-lean sur la racine) ; « Suivant » et « Retour » en bas ; tout ce qui
   défile repart en haut à chaque étape, écran ou feuille (resetScroll). Mode : une carte par mode (art mode:<id>, rythme
   et effectif lus dans l'index). Réglages : les seuls réglages du mode choisi (modes), en tuiles par groupe (group),
   valeurs en mots (labels), aide (hint), data-changed hors du défaut (default) ; un oui/non bascule sur sa tuile, le reste
   ouvre la feuille de valeurs (.pad-sheet). Mises : partage de la cagnotte choisi là seulement (l'option cagnotte n'est
   plus une tuile), parts par rang tirées de bet.shares, « Je mise » ou « Je passe », carte « Pour la gloire » pour qui
   ne peut pas miser. Couleurs : theme.players remplace le néon de PLAYER_COLORS au même rang (--me, seatColor), et le nom
   de couleur néon disparaît. Index des jeux officiels (/assets/games/index.json, loadIndex) : page Rejoindre aux couleurs
   du jeu du QR (g=<slug>, gardé dans l'adresse), thème de secours si le relais l'a retiré, illustrations `art`. Podium
   d'un jeu habillé : avatar, or et écart, grade, sans « points ». Message du jeu : icône de l'objet qu'il nomme (item:),
   plus long et vibré la première fois dans ce jeu (premier ramassage).
   2.12.1 (audit COMPAT-TELEPHONES, clavier qui ne s'ouvrait pas sur un Pixel) : couverture et titre du jeu réservés dès
   le premier rendu (pad-join__art devient une boîte, pad-join__cover son image fondue), aucun focus() sans geste sur un
   écran tactile (champ désigné : is-call), appui long et double toucher permis dans les champs, champ gardé au-dessus du
   clavier (visualViewport), bandeau d'un navigateur intégré (pad-join__inapp), sortie de mount() si garde.js a refusé
   le navigateur (globalThis.ArcadianTooOld).
   Classes nouvelles pour controller.css : pad-join__art, pad-join__game ; pad-card__art ; pad-pre__welcome,
   pad-pre__modes (data-count), pad-pre__mode (is-on, disabled), pad-pre__mode-art, pad-pre__mode-name, pad-pre__mode-facts ;
   pad-pre__group, pad-pre__tiles, pad-pre__tile (data-key, data-type, data-changed, aria-disabled), pad-pre__tile-art,
   pad-pre__tile-value, pad-pre__tile-label, pad-pre__tile-switch (data-on), pad-pre__hint ; pad-pre__potline,
   pad-pre__glory, pad-pre__glory-title, pad-pre__glory-text, pad-pre__changed ; pad-sheet (data-type), pad-sheet__shade,
   pad-sheet__box, pad-sheet__head, pad-sheet__art, pad-sheet__title, pad-sheet__hint, pad-sheet__body, pad-sheet__choices
   (data-count), pad-sheet__choice (is-on), pad-sheet__choice-art, pad-sheet__choice-label, pad-sheet__stepper,
   pad-sheet__step, pad-sheet__number, pad-sheet__input, pad-sheet__ok, pad-sheet__close ; pad-over__me, pad-over__avatar,
   pad-over__gold, pad-over__delta (data-sign), pad-over__grade ; pad-tell__art, pad-tell__text, pad-tell.is-first. Choix
   allumé : is-on (avec btn--primary, rose de base.css, à remplacer dans un jeu habillé). Racine : data-lean (accueil,
   mode, reglages, mises, pret, podium ou vide), data-pre-view, data-sheet.
   Invariants : on ne se fie pas à l'hôte (textes, couleurs et images bornés) ; sans data.turn, sans image privée et sans
   joined.mirror, le téléphone reste une simple manette ; sans data.stage, data.outcome ni data.record, l'écran est celui
   de la manche chacun pour soi ; sans session, rien ne change ; le bandeau montre toujours le
   pseudo du joueur à sa couleur (SPEC B6). Vrais téléphones (docs/ESSAI-REEL.md) : sans vibreur (iPhone), une secousse
   allume un cadre (classe is-shake) ; sans stockage, la place se garde en mémoire de page ; plein écran, verrou de veille
   et paysage forcé sont des bonus, leur absence ou leur refus ne bloque jamais la manette.
   v1.10 (PROTOCOL §21.5, lot LQ-1) : numéro de place (data.pre.seats), cause de l'élimination ({ k: 'cause' }), bouton
   « ? » et son panneau (but, légende, astuces, sensibilité, taille du texte), départ automatique (data.pre.auto), réveil
   du serveur en étapes, « Réessayer » ; voir les constantes SENS_KEY à WAKE_TICK_MS. Classes nouvelles : pad-top__help,
   pad-top__num, pad-wait__num, pad-cause (__title, __text, __by), pad-auto, pad-help (__box, __title, __aim, __keys,
   __tips, __row, __label, __step, __value, __size, __close), pad-over__retry ; racine : data-cause, data-auto,
   data-help, data-text et --pad-zoom ; notice : data-wait.
   2.12.1, clavier (PROTOCOL §29.7) : le « ? » dit « Ce que tu peux faire », une ligne par commande (libellé du jeu,
   sinon « Se déplacer », « Bouton A ») ; avec un écran distant ouvert (scr > 0), l'aide et la fiche ajoutent « Au
   clavier de ton écran distant », pastilles tirées de ArcadianKernel.keyLegend (rien sans elle) ; siège clavier de
   l'hôte (data.pre.keys, camps 'k') dans la vue « Joueurs ». Classes : pad-do, pad-kb, arc-key, pad-card__keys.
   2.12.1, persos (avenant « carrousel », PROTOCOL §28.12) : étape Persos et feuille « Mon perso » par CastCarousel
   (cast-carousel.js et .css, chargés par c.html) : le perso puis sa couleur, survol { t: 'pick', k: 'look' } hors de
   la file des choix, au salon et au podium ; puce du pseudo et renommage { t: 'name' } confirmé par data.pre.names
   (store, link.keepName), refusé sans quitter la salle (onRefused lit `of`).
   Testé par : scripts/test-styles-manette.js (feuille de style, sans navigateur), scripts/test-e2e.js,
   scripts/test-e2e-phone.js (tour, tous ensemble, profil, écran privé, aventure
   coopérative), scripts/test-e2e-mirror.js (miroir),
   scripts/test-monkey.js (avant-partie malmenée), pages dans jsdom ; à l'écran, en portrait 360 × 640 et en paysage
   844 × 390 : recette RC-3 de docs/RECETTES.md, dans Edge (NOTE 2026-12 : plus de captures puppeteer, décision Q8). */
(() => {
  'use strict'

  // Tables du contrat : alphabet des codes de salle (PROTOCOL §4), bits des boutons (PROTOCOL §4), couleurs joueur (SPEC §7).
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const CODE_LENGTH = 4
  const NAME_MAX = 12
  // Temps laissé à GET /me pour dire si le compte a une photo, avant de rejoindre sans elle.
  const PROFILE_WAIT_MS = 2000
  const KEY_BITS = { a: 1, b: 2, c: 4, d: 8 }
  const COLOR_NAMES = {
    '#39ff14': 'VERT', '#ff2d75': 'ROSE', '#00f5ff': 'CYAN', '#ffd700': 'JAUNE',
    '#ff6b35': 'ORANGE', '#9945ff': 'VIOLET', '#00ff88': 'MENTHE', '#ff1744': 'ROUGE',
  }

  const REPEAT_MS = 250 // PROTOCOL §4 : répétition tant que l'entrée n'est pas neutre
  // NOTE 2026-11 (PROTOCOL §4, v1.5) : le relais accepte 120 messages/s d'une manette. Les positions du joystick sont
  // espacées d'une image (16 ms, contre 33 avant : 8,5 ms gagnées en moyenne) et s'arrêtent à 80 par seconde, pour que
  // boutons et relâchements, qui ne sont jamais différés, aient toujours leur place sous les 100 envois de la manette ;
  // view, need, txt et rtc tiennent dans les 20 qui restent avant le plafond du relais.
  const MOVE_GAP_MS = 16
  const MOVES_PER_SECOND = 80
  const MAX_SENDS_PER_SECOND = 100
  // Changement franc d'un axe du joystick : il part tout de suite, comme un bouton (PROTOCOL §4).
  const SHARP_STEP = 25
  // Un neutre perdu laissait le personnage courir jusqu'au balai du relais (1,5 s) : il est redit une fois.
  const NEUTRAL_AGAIN_MS = 60
  // Au-delà, l'attente d'un mouvement passe par un minuteur ; en deçà, par l'image suivante (requestAnimationFrame),
  // que Chrome ne suspend pas après un toucher comme il suspend les minuteurs.
  const FRAME_MS = 17
  // Lien direct (§14.2 pas 7) : une tentative de la manette abandonne 10 s après son hello ; une seconde de marge.
  const DIRECT_TRY_MS = 11000
  // NOTE 2026-11 (décision du propriétaire, 2026-11-29) : une manette « Par Internet » retente seule, au salon et au
  // podium, page visible, toutes les 31 s : juste au-dessus des 30 s de retry() (RETRY_MS de direct-link.js), qui
  // accepte donc chaque tour. Safari n'a pas navigator.connection et ne lance pas online au passage de la 5G au
  // Wi-Fi : avant, deux échecs en 5G laissaient un iPhone « Par Internet » jusqu'au rechargement de la page. Une
  // tentative par 31 s et par manette tient dans les limites du relais (§14.4 : un hello par 5 s et par siège, 20 rtc
  // par siège, par sens et par 5 s).
  const DIRECT_RETRY_MS = 31000
  // NOTE 2026-12 (§14.2 pas 7) : un canal ouvert qui tombe hors manche fait redire hello à +1 s, +3 s puis +10 s, comme
  // des signaux, sans attendre la minuterie de 31 s ; un relais coupé, une tentative en cours ou une manche les sautent.
  const DIRECT_REOPEN_MS = [1000, 3000, 10000]
  // 2026-12 (§14.6) : ligne de la manette selon le chemin du canal ouvert (kind) et la cause du dernier échec (why).
  const PATH_TEXT = { local: 'même Wi-Fi', box: 'par la box', internet: 'par Internet' }
  const WHY_TEXT = {
    nortc: 'Lien direct impossible sur ce navigateur (mode Isolement ?)',
    app: 'Ouvre la manette dans Safari, ou autorise “Réseau local” pour cette app (Réglages)',
    // NOTE 2026-12 (constat D2) : côté manette, nocand veut dire que l'écran n'a envoyé aucun candidat ; un téléphone qui
    //   n'en propose aucun reçoit quand même ceux de l'écran et finit en timeout.
    nocand: 'L’écran n’a proposé aucun chemin (réglage ou extension de son navigateur qui limite WebRTC ?)',
    samenat: 'Même box que l’écran, mais le réseau local bloque le lien (Wi-Fi invité ?)',
    // NOTE 2026-12 (constat D5) : othernet ne dit pas quel bout sort ailleurs ; un VPN du PC de l'écran le donne aussi.
    othernet: 'Pas le même réseau que l’écran : 4G, autre Wi-Fi, ou VPN (téléphone ou PC) ?',
    size: 'Lien direct impossible avec ce téléphone',
  }
  // Sans grand écran, les joueurs peuvent être loin : les causes qui renvoient au Wi-Fi de l'écran n'y ont pas de sens.
  const SCREEN_WHY = ['samenat', 'othernet']
  // §14.1 : deux adresses STUN au plus, comme l'hôte ; jamais de TURN, qui ferait un relais de plus.
  const ICE_URLS_MAX = 2
  // Saisie (PROTOCOL §13.2, SPEC §17) : bornes de ArcadianKernel.ASK, recopiées pour ne pas dépendre du noyau chargé.
  const ASK = { MIN: 4, MAX: 40, TEXT: 20, ID_MAX: 9999 }
  const ASK_RESEND_MS = 2000
  const ASK_RESENDS = 3
  const ASK_BUZZ_MS = 40
  // Soirée (PROTOCOL §12.1) : un titre de jeu tient en 48 caractères.
  const TITLE_MAX = 48
  // SPEC §8. N'importe quelle page peut ouvrir une salle et écrire aux manettes : on ne se fie pas à l'hôte.
  const RUMBLE_MAX_MS = 400
  // Sans vibreur, un éclair plus bref que ça ne se voit pas.
  const SHAKE_MIN_MS = 160
  const TELL_MAX = 20
  // NOTE 2026-12 (Q1-18, REFERENTIEL 62) : un message du jeu reste 4 s au moins, le temps de baisser les yeux et de lire
  // (2,6 s avant).
  const TELL_MS = 4000
  /* v1.10 (PROTOCOL §21.5, lot LQ-1) : qualité de salon côté manette.
     Q1-3 : numéro de place pid + 1 au bandeau et à l'attente (B6). Q1-12 : détail de la cause d'une élimination
     ({ k: 'cause', text, by, color }), gardé jusqu'à la manche suivante. Q1-18 : bouton « ? » (but et légende, rien
     ne part), sensibilité du joystick (arcadian.sens, 50 à 150 %), taille du texte (arcadian.texte, 100 à 200 %),
     compte à rebours des prêts (data.pre.auto), réveil du serveur en étapes nommées, « Réessayer » sous un échec de
     sauvegarde. Clés hors du préfixe arcadian.pad. : ce sont celles du contrat, partagées avec la page Rejoindre. */
  const SENS_KEY = 'arcadian.sens'
  const TEXT_KEY = 'arcadian.texte'
  const SENS = { MIN: 50, MAX: 150, STEP: 10, DEF: 100 }
  const TEXT_SIZES = [100, 125, 150, 175, 200]
  const CAUSE_TEXT_MAX = 24
  const CAUSE_BUZZ_MS = 80
  const CAUSE_FULL_MS = 4000
  // data.pre.auto : secondes avant le départ automatique (AUTO_START_S de shell.js vaut 3), bornées comme le décompte.
  const AUTO_MAX = 9
  // Numéro de place : 8 places au plus dans une manche (SPEC §5).
  const SEATS_MAX = 8
  // Réveil du serveur (REFERENTIEL 95) : une étape nommée dès la première seconde, le temps écoulé redit chaque seconde.
  const WAKE_STEPS = ['Connexion au serveur', 'Le serveur se réveille, jusqu’à une minute', 'Entrée dans la salle']
  const WAKE_TICK_MS = 1000
  /* v1.10 (PROTOCOL §21.4, §21.5, lot LQ-1) : la manche vue du téléphone.
     Q1-15 : fiche d'aides (data.pre.aids), choix gardé sur ce téléphone par jeu, `pick aid` et, pour le chef,
     `pick aidauto`. Q1-16 : onglet caché plus de AWAY_AFTER_MS en playing, `away` ; revenu, `away` à faux.
     Q1-17 : pause du chef (`pick pause`, une par seconde au relais), surcouche « Pause » et « Comment jouer » sur
     chaque téléphone ({ k: 'pause' } de l'hôte). Q1-20 : salle pleine, « Regarder la partie » (join watch).
     Q1-21 : aller-retour lissé toutes les RTT_EVERY_MS hors playing. Q1-22 : délai geste-pas tiré des accusés
     `ack` du canal direct, montré dans &net=1. Q1-23 : texte de la progression selon `durable` de /api/health. */
  const AWAY_AFTER_MS = 3000
  // Premier relevé un peu après joined (la latence du relais n'est pas encore mesurée à l'arrivée), puis à 5 s ; le
  // relais n'en garde qu'un par 4 s et par siège (RTT_WINDOW_MS).
  const RTT_FIRST_MS = 1500
  const RTT_EVERY_MS = 5000
  const RTT_MAX = 9999
  const PAUSE_GAP_MS = 1000
  // Entrées numérotées gardées pour retrouver l'heure de départ d'un accusé ; mesures gardées pour la médiane.
  const ACK_KEEP = 64
  const ACK_SAMPLES = 60
  // Bornes de la fiche d'aides : celles du relais (boost 0 à 5, mask 0 à 3) et de ArcadianKernel.AIDS (SPEC Y7).
  const AIDS = { STEPS_MIN: 4, STEPS_MAX: 6, ASSIST_MAX: 2, LABEL: 24, STEP: 16, COST: 40 }
  const DURABLE_OFF = 'Gardée jusqu’au prochain redémarrage du serveur'
  // Tour par tour (SPEC §12) : un tour dure 30 s au plus ; le chiffre du chrono se redessine plusieurs fois par seconde.
  const TURN_SECONDS_MAX = 30
  const TURN_BUZZ_MS = 120
  const TURN_CLOCK_MS = 200
  // Phase tous ensemble (PROTOCOL §10.2) : un simple signal, plus bref que celui du tour, car tout le monde le reçoit.
  const TOGETHER_BUZZ_MS = 60
  // Aventure (SPEC §14, PROTOCOL §11.2) : l'annonce reste un peu plus que la carte de 1,5 s du grand écran, le temps de
  // baisser les yeux sur le téléphone. NOTE 2026-11 : 20 niveaux au plus depuis la v1.7 (PROTOCOL §17.6), 12 avant.
  const STAGE_MS = 2500
  const STAGES_MAX = 20
  // Fin de partie en coopération (SPEC §14) : l'hôte dit 'win' ou 'lose', la manette seule choisit les mots.
  const OUTCOMES = { win: 'VICTOIRE', lose: 'DÉFAITE' }
  // Siège au banc de la manche qui vient, lu au salon ou sur le podium (§12.4).
  const BENCH_NEXT = 'Tu regardes la prochaine manche, tu joues la suivante.'
  // Entre deux jeux (PROTOCOL §15.5) : rappels de l'arrivée, mots de la fiche, délais du prêt et des légendes.
  const ARRIVAL_TIPS = ['Garde les yeux sur le grand écran', 'Ton téléphone change de manette à chaque jeu', 'Tourne-le quand il te le demande']
  const ARRIVAL_TIP_MS = 5000
  const BRIEF_TEXT = {
    secret: 'Ton téléphone te montrera des secrets : garde-le pour toi',
    typing: 'Tu écriras quelques mots sur ton téléphone',
    auto: 'Le jeu te dira à quoi servent les boutons',
    // NOTE 2026-12 (audit 2.11.3, 37) : le joueur voit « l'écran », jamais « l'hôte ».
    next: 'Ensuite, on choisit sur l’écran : revanche, autre jeu ou salon.',
    // NOTE 2026-12 (audit manette 10, puis audit 2.11.3, 13) : avec une avant-partie, le chef choisit ; son téléphone
    //   n'offre que revanche ou salon (un autre jeu se choisit sur l'écran), et il ne lit pas « le chef » à son sujet.
    nextChef: 'Ensuite, le chef de partie choisit : revanche ou salon.',
    nextMe: 'À toi de choisir : revanche ou salon (un autre jeu se choisit sur l’écran).',
  }
  // Légendes des schémas de la fiche (web/js/filter-art.js) : deux ou trois mots, lus sous une scène de 76 px.
  const SCENE_CAPTIONS = {
    goal: { versus: 'Chacun pour soi', coop: 'Tous ensemble' },
    format: { round: 'Manche courte', adventure: 'Aventure', survival: 'Survie', match: 'Match' },
    mode: { realtime: 'Temps réel', turns: 'Tour par tour', mixed: 'Mixte' },
  }
  const DIR_NAMES = { dpad: 'Croix', stick: 'Joystick', lr: 'Flèches' }
  // v1.9 : rythme d'un mode sur sa carte (étape Mode de la manette).
  // NOTE 2026-12 (2.12.1) : demande du propriétaire, « qu'on comprenne qu'on parle de tour complet de tous les joueurs,
  //   fais la différence à chaque fois ». Sur la manette, « tour » seul n'est jamais ambigu : « ton tour », « tour de
  //   <pseudo> » pour un joueur, « tour de table » quand chacun a joué une fois ; « Tours » au pluriel ne se dit plus.
  const MODE_WORDS = { realtime: 'Temps réel', turns: 'Tour par tour', mixed: 'Chacun son tour et temps réel' }
  // Repli si le noyau chargé est trop ancien pour les donner (MODES et FORMATS de kernel.js).
  const INFO_MODES = ['realtime', 'turns', 'mixed']
  const INFO_FORMATS = ['round', 'adventure', 'survival', 'match']
  const TAGLINE_MAX = 80
  // v1.7 (PROTOCOL §17.2, §17.3, §17.6) : bornes de la fiche relâchées comme au relais (durée jusqu'à une heure,
  // 20 niveaux), manches d'un match, mode choisi à l'écran (`variant`, même forme que V1 du noyau).
  const INFO_SECS_MAX = 3600
  const INFO_STAGES_MAX = 20
  const VARIANT_ID = /^[a-z][a-z0-9]{1,11}$/
  const VARIANT_LABEL = [2, 16]
  // Sans accusé du relais en 3 s, le bouton revient et « prêt » repart une fois (§15.5).
  const READY_ACK_MS = 3000
  // Décision du propriétaire (2026-11-14) : les légendes de la manche s'effacent 5 s après le passage en playing.
  const LEGEND_MS = 5000
  // Jeu à écran secret : « Cache ton écran » au décompte, avant la première image privée.
  const HIDE_MS = 2000
  const BRIEF_BUZZ_MS = 40
  const HEX_COLOR = /^#[0-9a-f]{6}$/i
  // Profil (PROTOCOL §10.6) : l'identifiant d'un compte est un uuid, et le relais refuse tout autre format.
  const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const RETRY_MS = 3000
  // Salle disparue alors que la manette en garde le jeton (relais redémarré, §12.6) : essais espacés jusqu'à 15 s,
  // pendant la grâce de l'hôte d'une soirée (PARTY_GRACE_MS du relais) au plus.
  const LOST_ROOM_MS = 15 * 60000
  const LOST_RETRY_MAX_MS = 15000
  const SLOW_LINK_MS = 6000
  const WAKE_LIMIT_MS = 90000
  // Verrou de veille redemandé au toucher : pas plus souvent que ça, l'économie d'énergie le refuse à chaque fois.
  const SCREEN_LOCK_RETRY_MS = 3000
  // Miroir (PROTOCOL §9.3) : page du site qui rejoue la manche ; le relais n'accepte qu'un « need » par seconde.
  const MIRROR_PAGE = '/v.html'
  const NEED_GAP_MS = 1000
  const MIRROR_STATES = ['wait', 'live', 'late']
  const NEUTRAL = '0,0,0'
  const STORE_PREFIX = 'arcadian.pad.'
  // v1.8 (PROTOCOL §18.5) : rôles de couleur d'un thème et bornes de Q5, recopiés pour un noyau qui ne les publierait pas.
  const THEME_COLORS = ['bg', 'panel', 'ink', 'muted', 'accent', 'accent2', 'good', 'bad']
  const THEME_LIMITS = { RADIUS: [0, 28], BORDER: [0, 6], DEFAULT_RADIUS: 12, DEFAULT_BORDER: 2, INK: 4.5, ACCENT: 3 }
  const THEME_VARS = THEME_COLORS.concat(['font-title', 'font-text', 'radius', 'border']).map((k) => '--t-' + k)
  // Police d'un thème : famille et fichier woff2 du site (font-src 'self'), mêmes formes qu'à l'écran (shell.js).
  const FONT_FAMILY = /^[A-Za-z0-9 -]{1,40}$/
  const FONT_FILE = /^\/assets\/fonts\/[a-z0-9-]{1,48}\.woff2$/
  // Le titre du jeu prend la place du logo dans un bandeau de 40 px : au-delà, il est coupé.
  const LOGO_MAX = 22
  /* v1.8 (PROTOCOL §18.7) : pliant déplié (recherche-pliants.md, verif-pliants.md). Sans deux segments annoncés, forme
     de l'écran entier en px CSS, S petit côté, L grand côté. Carré (Fold5 à Fold7, Fold8 Ultra) : L/S ≤ 1,25, pli
     parallèle au grand côté ; passeport (Fold8, 4:3) : L/S ≤ 1,40, pli parallèle au petit côté. Téléphones (S < 560),
     écrans extérieurs et tablettes 16:10 (L/S ≥ 1,55) restent entiers.
     NOTE 2026-11 : S jusqu'à 960 et non 900 pour le carré, la vérification ayant trouvé S = 902 au Fold8 Ultra à
     DPR 2,5. Reste une heuristique : le bouton « Plein écran » du bandeau la corrige, et ce choix est retenu. */
  const FOLD_SHAPES = { square: { ratio: 1.25, min: 560, max: 960 }, passport: { ratio: 1.4, min: 560, max: 820 } }
  const FOLD_PICKS = ['half', 'full']

  const ERRORS = {
    NO_ROOM: 'Salle introuvable. Vérifie le code affiché sur l’écran.',
    FULL: 'La salle est pleine. Tu entres dès qu’une place se libère ; en attendant, tu peux regarder la partie.',
    LOCKED: 'Une manche est en cours. Tu entres dès qu’elle se termine.',
    BAD_NAME: 'Ce prénom n’est pas accepté. Essaies-en un autre (1 à 12 caractères).',
  }
  // NOTE 2026-11 (PROTOCOL §12.6, soirée durable) : trois fins, trois écrans. `kicked` : l'hôte a retiré ce joueur de toute
  // la soirée, la salle existe encore et le bouton y revient comme un nouveau venu (again). `ended` : « Terminer la
  // soirée ». `host_left` : l'écran n'est pas revenu dans le délai du relais (15 min en soirée). Dans les deux derniers
  // cas la salle n'existe plus : on oublie le code (forget). Dans les trois, le jeton de la place est déjà oublié.
  const BYES = {
    kicked: { title: 'Tu as été retiré', text: 'L’hôte t’a retiré de la soirée. Si c’est une erreur, tu peux rejoindre à nouveau.', again: true },
    ended: { title: 'Soirée terminée', text: 'L’hôte a mis fin à la soirée. Merci d’avoir joué !', forget: true, calm: true },
    host_left: { title: 'Partie terminée', text: 'L’écran de l’hôte n’est pas revenu : la salle est fermée.', forget: true },
  }
  const BYE_OTHER = { title: 'Partie terminée', text: 'La salle a été fermée.', forget: true }

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }

  // Montre ou cache : l'attribut pour les règles [hidden] de controller.css, la classe pour celle de base.css (!important).
  function showIf(node, on) {
    node.hidden = !on
    node.classList.toggle('hidden', !on)
  }

  // Image d'illustration (v1.9) : adresse de l'index ou rien ; une image introuvable se cache au lieu d'un cadre vide.
  function setArt(img, url) {
    if (!url) {
      img.removeAttribute('src')
      showIf(img, false)
      return
    }
    if (img.getAttribute('src') === url) return
    showIf(img, false)
    img.onload = () => showIf(img, true)
    img.onerror = () => showIf(img, false)
    img.src = url
  }

  // NOTE 2026-12 (2.12.1, F1) : image posée dans une boîte déjà à sa taille : elle se fond (opacité) au lieu de passer de
  //   cachée à montrée, ce qui changerait la mise en page sous le doigt. Introuvable, la boîte reste vide.
  function fadeArt(img, url) {
    if (!url) {
      img.removeAttribute('src')
      img.classList.remove('is-in')
      return
    }
    if (img.getAttribute('src') === url) return
    img.classList.remove('is-in')
    img.onload = () => img.classList.add('is-in')
    img.onerror = () => img.classList.remove('is-in')
    img.src = url
  }

  /* NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F2) : un focus() sans geste allume le champ (bord, halo, curseur) sans
     ouvrir de clavier, sous Android comme sous iOS ; l'ami croit le clavier en panne. Sur un écran seulement tactile, le
     champ attendu est désigné (is-call) et c'est son toucher qui ouvre le clavier. Calculé à l'appel : une tablette
     peut gagner un clavier ou une souris en cours de route. */
  function touchOnly() {
    if (typeof matchMedia !== 'function') return false
    return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches
  }

  // Navigateur intégré d'une appli (C4 du rapport) : son réglage peut empêcher tout clavier, la page n'y peut rien.
  const IN_APP_UA = /FBAN|FBAV|Instagram|Snapchat|musical_ly|LinkedInApp/

  function cleanCode(raw) {
    let out = ''
    for (const ch of String(raw || '').toUpperCase()) {
      if (CODE_ALPHABET.includes(ch) && out.length < CODE_LENGTH) out += ch
    }
    return out
  }

  function cleanName(raw) {
    return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
  }

  // Titre de fin (PROTOCOL §16.4, SPEC a.award) : 16 caractères, comme AWARD.CHARS du noyau, recopié ici pour ne pas
  // dépendre du noyau chargé. N'importe quelle page peut écrire aux manettes : le titre repasse par cleanText du noyau ;
  // sans lui, pas de titre plutôt qu'un texte qu'on n'a pas pu filtrer.
  const AWARD_MAX = 16
  function cleanAward(raw) {
    const kernel = globalThis.ArcadianKernel
    if (typeof raw !== 'string' || !kernel || typeof kernel.cleanText !== 'function') return null
    const text = String(kernel.cleanText(raw.slice(0, AWARD_MAX * 4))).trim().slice(0, AWARD_MAX).trim()
    return text || null
  }

  /* Fiche du jeu (PROTOCOL §15.2) : n'importe quelle page peut ouvrir une salle, donc tout est repassé par le filtre
     du noyau (cleanHowto, howtoText) et borné comme au relais. Sans noyau qui les connaisse, pas de fiche : la manette
     garde les écrans d'avant. */
  function readInfo(raw, controls) {
    const kernel = globalThis.ArcadianKernel
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    if (!kernel || typeof kernel.cleanHowto !== 'function' || typeof kernel.howtoText !== 'function') return null
    try {
      const tagline = String(kernel.howtoText(raw.tagline, TAGLINE_MAX))
      // NOTE 2026-11 : le relais retire une accroche de moins de 10 caractères (« Tir & fuite » filtrée) ; le but par
      // défaut, déjà calculé par lui sur cette accroche, arrive alors seul et resterait vide ici : il sert de repli.
      const howto = kernel.cleanHowto(raw, controls, tagline || (typeof raw.aim === 'string' ? raw.aim : ''))
      const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : 0)
      const modes = Array.isArray(kernel.MODES) ? kernel.MODES : INFO_MODES
      const formats = Array.isArray(kernel.FORMATS) ? kernel.FORMATS : INFO_FORMATS
      const p = Array.isArray(raw.players) ? raw.players : []
      const players = int(p[0], 1, 8) && int(p[1], 1, 8) && p[0] <= p[1] ? [p[0], p[1]] : null
      const format = formats.includes(raw.format) ? raw.format : ''
      // Match (§17.3) : [manches à gagner, manches au plus], comme `rounds` du noyau ; mal formé, le fait est omis.
      const r = Array.isArray(raw.rounds) ? raw.rounds : []
      const rounds = format === 'match' && int(r[0], 1, 9) && int(r[1], r[0], 15) ? [r[0], r[1]] : null
      const v = raw.variant && typeof raw.variant === 'object' ? raw.variant : null
      const label = v && typeof v.label === 'string' ? String(kernel.howtoText(v.label, VARIANT_LABEL[1])) : ''
      const variant = v && VARIANT_ID.test(String(v.id)) && Array.from(label).length >= VARIANT_LABEL[0] ? { id: String(v.id), label } : null
      return {
        tagline, aim: howto.aim, pad: howto.pad, tips: howto.tips, auto: howto.auto === true,
        // v1.15 (S7, PROTOCOL §27.2) : barème [texte, valeur], déjà borné par cleanHowto ; absent sans ligne valide.
        points: Array.isArray(howto.points) ? howto.points : [],
        secs: int(raw.secs, 30, INFO_SECS_MAX), players,
        mode: modes.includes(raw.mode) ? raw.mode : '', turn: int(raw.turn, 3, 30),
        format, stages: int(raw.stages, 2, INFO_STAGES_MAX), rounds, variant,
        coop: raw.coop === true, secret: raw.secret === true, typing: raw.typing === true,
        // Sauvegarde du joueur (§17.5) ; rendu plat (§17.1), qui choisit la surface de l'écran privé.
        save: raw.save === true, flat: raw.render === 'flat',
        // v1.8 (§18.5) : habillage propre d'un jeu plat, null pour tout autre (habillage d'Arcadian).
        theme: readTheme(raw.theme, raw.render === 'flat'),
      }
    } catch (err) {
      return null
    }
  }

  /* v1.8 (PROTOCOL §18.5, Q5) : habillage d'un jeu plat, venu de la fiche, donc de n'importe quelle page qui ouvre une
     salle. Tout est revérifié avec les tables du noyau chargé (THEME, FONTS, contrastOf), comme le fait l'écran
     (cleanTheme de shell.js) : huit couleurs #rrggbb, contrastes de ink et accent sur bg. Une police inconnue vaut null
     (la feuille prend son repli, jamais la police pixel) ; un thème faux ou absent laisse l'habillage d'Arcadian. */
  function readTheme(raw, flat) {
    if (!flat || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const kernel = globalThis.ArcadianKernel || {}
    const lim = Object.assign({}, THEME_LIMITS, kernel.THEME || {})
    const src = raw.colors && typeof raw.colors === 'object' ? raw.colors : {}
    const colors = {}
    for (const key of THEME_COLORS) {
      if (typeof src[key] !== 'string' || !HEX_COLOR.test(src[key])) return null
      colors[key] = src[key].toLowerCase()
    }
    const ratio = typeof kernel.contrastOf === 'function' ? kernel.contrastOf : null
    if (ratio && (ratio(colors.ink, colors.bg) < lim.INK || ratio(colors.accent, colors.bg) < lim.ACCENT)) return null
    const fonts = kernel.FONTS && typeof kernel.FONTS === 'object' ? kernel.FONTS : {}
    const f = raw.font && typeof raw.font === 'object' ? raw.font : {}
    const font = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(fonts, id) ? id : null)
    const num = (v, range, def) => (Number.isInteger(v) ? Math.min(range[1], Math.max(range[0], v)) : def)
    return { font: { title: font(f.title), text: font(f.text) }, colors,
      radius: num(raw.radius, lim.RADIUS, lim.DEFAULT_RADIUS), border: num(raw.border, lim.BORDER, lim.DEFAULT_BORDER),
      players: readThemePlayers(raw.players, colors.bg, ratio), sides: readThemeSides(raw.sides, colors.bg, ratio) }
  }

  // v1.10 (theme.sides, Q5) : les deux couleurs des camps, en #rrggbb dans l'index ; distinctes, contraste de 3 au moins
  // sur le fond, sinon null (les deux premières couleurs des places servent alors, campColor).
  function readThemeSides(raw, bg, ratio) {
    if (!Array.isArray(raw) || raw.length !== 2 || !raw.every((c) => typeof c === 'string' && HEX_COLOR.test(c))) return null
    const list = raw.map((c) => c.toLowerCase())
    if (list[0] === list[1] || (ratio && list.some((c) => ratio(c, bg) < PLAYER_CONTRAST))) return null
    return list
  }

  /* v1.9 (theme.players) : huit couleurs de joueurs propres au jeu, à la place de PLAYER_COLORS, dans le même ordre.
     Revérifiées comme le noyau les contrôle (8 distinctes, contraste de 3 au moins sur le fond) ; fausses, le thème
     reste et seules les couleurs d'Arcadian reviennent (null). */
  const THEME_PLAYERS = 8
  const PLAYER_CONTRAST = 3
  function readThemePlayers(raw, bg, ratio) {
    if (!Array.isArray(raw) || raw.length !== THEME_PLAYERS) return null
    if (!raw.every((c) => typeof c === 'string' && HEX_COLOR.test(c))) return null
    const list = raw.map((c) => c.toLowerCase())
    if (new Set(list).size !== THEME_PLAYERS) return null
    if (ratio && list.some((c) => ratio(c, bg) < PLAYER_CONTRAST)) return null
    return list
  }

  /* v1.9 : fiche d'un jeu officiel lue dans /assets/games/index.json (fait par make-shots, servi par le site, comme le
     lit l'écran) : thème de la page Rejoindre quand l'adresse du QR porte g=<slug>, thème de secours quand le relais
     n'a pas redit celui de la fiche, illustrations `art` (couverture, modes, réglages, objets, avatars, astuces).
     Une seule lecture par page ; absente ou fausse, la manette garde ses écrans sans image. */
  const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/
  const ART_KEY = /^(cover|mode:[a-z][a-z0-9]{1,11}|opt:[a-z][a-zA-Z0-9]{0,15}(=[^\s"'<>\\]{1,24})?|item:[a-z0-9][a-z0-9-]{0,23}|avatar:[0-7]|tip:\d{1,2}|emote:[0-3])$/
  const ART_PATH = /^(?!.*\.\.)[a-z0-9][a-z0-9_./-]{0,119}\.png$/i
  const ART_KEYS_MAX = 160
  const INDEX_URL = '/assets/games/index.json'
  let indexLoad = null

  function loadIndex() {
    if (!indexLoad) {
      indexLoad = (typeof fetch === 'function' ? fetch(INDEX_URL, { credentials: 'same-origin' }) : Promise.reject(new Error('fetch')))
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
    }
    return indexLoad
  }

  // Entrée d'un jeu de l'index, relue : thème (Q5 comme readTheme), modes, adresses des illustrations sous /assets/games/.
  function readOfficial(index, slug) {
    if (!index || typeof index !== 'object' || !SLUG.test(slug) || !own(index, slug)) return null
    const entry = index[slug]
    const card = entry && typeof entry.card === 'object' && entry.card ? entry.card : {}
    const flat = card.render === 'flat'
    const art = {}
    const raw = entry && typeof entry.art === 'object' && entry.art ? entry.art : card.art && typeof card.art === 'object' ? card.art : {}
    for (const key of Object.keys(raw).slice(0, ART_KEYS_MAX)) {
      const path = raw[key]
      if (!ART_KEY.test(key) || typeof path !== 'string' || !ART_PATH.test(path)) continue
      // Chemin relatif au dossier du jeu (« art/cover.png ») ; « boom-royal/art/… » se lit depuis /assets/games/.
      art[key] = '/assets/games/' + (path.startsWith(slug + '/') ? '' : slug + '/') + path
    }
    const variants = {}
    for (const v of Array.isArray(card.variants) ? card.variants.slice(0, PRE_VARIANTS_MAX) : []) {
      if (!v || !VARIANT_ID.test(String(v.id))) continue
      const p = v.players && typeof v.players === 'object' ? v.players : {}
      variants[v.id] = { mode: INFO_MODES.includes(v.mode) ? v.mode : '', format: INFO_FORMATS.includes(v.format) ? v.format : '',
        min: preInt(p.min, 1, 8) ? p.min : 0, max: preInt(p.max, 1, 8) ? p.max : 0 }
    }
    // v1.14 (§23.6) : hints: { clé: { valeur: texte } } de l'entrée (make-shots.js), pour expliquer les autres valeurs.
    const hints = {}
    const rawHints = entry && typeof entry.hints === 'object' && entry.hints && !Array.isArray(entry.hints) ? entry.hints : {}
    for (const key of Object.keys(rawHints).slice(0, PRE_OPTS_MAX)) {
      const table = rawHints[key]
      if (!PRE_KEY.test(key) || !table || typeof table !== 'object' || Array.isArray(table)) continue
      hints[key] = {}
      for (const v of Object.keys(table).slice(0, PRE_CHOICES_MAX + 2)) {
        const text = v.length <= PRE_TEXT_MAX ? preText(table[v], PRE_HINT_MAX) : ''
        if (text) hints[key][v] = text
      }
    }
    // v1.15, perso (§28.4) : castArt dit que les images avatar-<s>-<c>.png des persos existent pour ce jeu.
    return { slug, title: preText(card.title, TITLE_MAX), theme: readTheme(card.theme, flat), art, variants, hints,
      castArt: Boolean(entry && entry.castArt === true) }
  }

  // Polices déjà posées, par document (la manette, le miroir qui a le sien) : une soirée repasse par le même jeu.
  const fontsAdded = new WeakMap()

  /* Pile CSS d'une police du thème ('"Fredoka", sans-serif'), dont les fichiers sont posés par FontFace dans le document
     de win : le latin tout de suite, le latin étendu par le navigateur s'il en affiche un caractère (plages de
     ArcadianKernel.FONTS). Police inconnue : '' (la feuille garde son repli). Sans FontFace, la pile vaut quand même. */
  function fontStack(id, win) {
    const fonts = (globalThis.ArcadianKernel || {}).FONTS
    const f = typeof id === 'string' && fonts && Object.prototype.hasOwnProperty.call(fonts, id) ? fonts[id] : null
    if (!f || typeof f.family !== 'string' || !FONT_FAMILY.test(f.family)) return ''
    const doc = win.document
    const added = fontsAdded.get(doc) || new Set()
    fontsAdded.set(doc, added)
    if (!added.has(id) && typeof win.FontFace === 'function' && doc.fonts && typeof doc.fonts.add === 'function') {
      added.add(id)
      const files = Array.isArray(f.files) ? f.files : []
      files.forEach((file, i) => {
        if (!file || typeof file.src !== 'string' || !FONT_FILE.test(file.src)) return
        try {
          const desc = { weight: typeof f.weight === 'string' ? f.weight : 'normal', display: 'swap' }
          if (typeof file.range === 'string') desc.unicodeRange = file.range
          // Le constructeur de la fenêtre du document : une police d'une autre fenêtre n'entre pas dans ses polices.
          const face = new win.FontFace(f.family, 'url("' + file.src + '") format("woff2")', desc)
          doc.fonts.add(face)
          if (i === 0) face.load().catch(() => { /* fichier absent : la pile retombe sur son repli */ })
        } catch (err) { /* descripteur refusé par ce navigateur : repli de la pile */ }
      })
    }
    const fallback = ['serif', 'sans-serif', 'monospace'].includes(f.fallback) ? f.fallback : 'sans-serif'
    return '"' + f.family + '", ' + fallback
  }

  // data-themed et variables --t-* (controller.css, v.html) sur node, dans la fenêtre win ; null retire tout.
  function paintTheme(node, theme, win) {
    const css = node.style
    if (!theme) {
      node.removeAttribute('data-themed')
      for (const p of THEME_VARS) css.removeProperty(p)
      return
    }
    for (const k of THEME_COLORS) css.setProperty('--t-' + k, theme.colors[k])
    for (const [k, id] of [['font-title', theme.font.title], ['font-text', theme.font.text]]) {
      const stack = fontStack(id, win)
      if (stack) css.setProperty('--t-' + k, stack)
      else css.removeProperty('--t-' + k)
    }
    css.setProperty('--t-radius', theme.radius + 'px')
    css.setProperty('--t-border', theme.border + 'px')
    node.setAttribute('data-themed', '')
  }

  // v1.8 (§18.7) : styles de direction que connaît le pad.js chargé ; un ancien fichier gardé en cache n'en a aucun.
  const padStyles = () => {
    const pads = globalThis.ArcadianPad
    return pads && Array.isArray(pads.DIR_STYLES) ? pads.DIR_STYLES : []
  }
  // L'autre commande qu'un joueur peut choisir, par sorte de direction ; la commande du jeu reste le défaut. Les boutons
  // d'un jeu à croix ou à gauche/droite sont ses propres flèches (pad.js) : on n'y choisit que le joystick.
  const DIR_OTHER = { dpad: 'stick', stick: 'keys', lr: 'stick' }
  // NOTE 2026-11 : un seul choix pour tous les jeux faisait d'un toucher de la bascule un joystick ou des boutons
  //   partout, et la croix d'origine d'un jeu à croix ne revenait plus. Choix retenus par sorte de jeu : l'autre
  //   commande, ou '' (celle du jeu).
  function readDirPicks(raw) {
    const picks = { dpad: '', stick: '', lr: '' }
    const kept = raw && typeof raw === 'object' ? raw : {}
    for (const kind of Object.keys(picks)) {
      if (kept[kind] === DIR_OTHER[kind] && padStyles().includes(kept[kind])) picks[kind] = kept[kind]
    }
    return picks
  }

  /* Avant-partie (PROTOCOL §18, SDK v1.8) : data.pre des phases lobby et over, redit par l'hôte à chaque arrivée et à
     chaque changement. N'importe quelle page peut ouvrir une salle : tout est revérifié et borné ici, comme la fiche ;
     une forme inconnue rend null et la manette garde ses écrans d'avant. */
  // v1.10 (PROTOCOL §20.7) : l'étape `camps` vient entre le mode et les réglages ; un hôte v1.9 ne la dit jamais.
  // NOTE 2026-12 (perso) : l'étape `persos` (PROTOCOL §28.11) vient entre les réglages et les mises ; un hôte 2.12.0 ne
  //   la dit jamais. Copie de PRE_STEPS de shell.js, à tenir égale (scripts/test-lot3.js compare).
  const PRE_STEPS = ['accueil', 'mode', 'camps', 'reglages', 'persos', 'mises', 'pret']
  // Mêmes noms d'étape que le bandeau de l'écran (STEP_LABELS de shell.js, PROTOCOL §23.1). NOTE 2026-12 (v1.14,
  //   backlog n° 49 et §23.3) : « Mode » comme l'écran, et « Équipes » : le mot « Camp » quitte toute l'interface ; l'étape
  //   garde son identifiant `camps`.
  const PRE_STEP_NAMES = { accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', reglages: 'Réglages', persos: 'Persos', mises: 'Mises', pret: 'Prêts ?' }
  // 2.11.3 (audit 8 et 10) : « Suivant : Équipes » et « ‹ Mode » disent où mènent les boutons du chef, qui font avancer
  // ou reculer toute la salle ; des mots courts, pour tenir sur la rangée du bas à 390 px.
  const PRE_STEP_SHORT = { accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', reglages: 'Réglages', persos: 'Persos', mises: 'Mises', pret: 'Prêts' }
  // v1.14 (§23.1, §23.3) : forme de chaque équipe, toujours avec sa couleur (B6) : rond pour l'équipe 1, losange pour
  //   l'équipe 2. Copie de TEAM_MARKS de shell.js, à tenir égale (scripts/test-lot3.js compare).
  const TEAM_MARKS = ['●', '◆']
  /* v1.14 (§23.6) : explications du SDK pour ses propres éléments (pastille « ? », appui long). Copie de SDK_TIPS de
     shell.js, mêmes clés et mêmes textes (scripts/test-lot3.js compare) ; {…} est remplacé par la manette. */
  const SDK_TIPS = {
    'step:accueil': 'Accueil : chacun rejoint la partie avec son téléphone.',
    'step:mode': 'Mode : la façon de jouer, choisie par le chef de partie.',
    'step:camps': 'Équipes : chacun pour soi, ou deux équipes ; chacun choisit la sienne, sauf si le chef les verrouille.',
    'step:reglages': 'Réglages : les règles de cette partie. Un point marque ce qui diffère du réglage d\'origine.',
    'step:mises': 'Mises : le chef propose une mise commune ; chacun suit ou passe.',
    'step:pret': 'Prêts ? : le récapitulatif ; le chef lance la partie.',
    'step:done': 'Étape faite : touche pour y revenir.',
    chef: 'Chef de partie : le premier arrivé encore présent ; il règle la partie depuis son téléphone.',
    preset: 'Préréglage : pose plusieurs réglages d\'un coup ; « Perso » dès qu\'un réglage s\'en écarte.',
    lock: 'Équipes verrouillées : seul le chef compose les équipes.',
    bet: 'Mise commune : plafonnée à l\'or du joueur le plus pauvre qui suit.',
    'pot:rangs': 'Par rangs : la cagnotte se partage entre les premiers, selon la table du jeu.',
    'pot:gagnant': 'Au gagnant : le premier prend toute la cagnotte.',
    'pot:camps': 'L\'équipe gagnante se partage la cagnotte, à parts égales entre ses miseurs.',
    gold: 'Or : gagné dans ce jeu, il ne sert qu\'à ce jeu ; gardé avec ton compte Google.',
    grade: 'Grade : monte avec l\'expérience gagnée dans ce jeu, partie après partie.',
    wl: 'Victoires et défaites dans ce jeu, avec ce compte Google.',
    guest: 'Invité : sans compte Google, rien n\'est gardé d\'une soirée à l\'autre.',
    bot: 'Robot de niveau {n} : de 1, doux, à 5, redoutable.',
    fill: 'Robot d\'appoint : il complète une équipe ou un effectif juste.',
    'lat:good': 'Bon lien : {ms} ms aller-retour{via}.',
    'lat:fair': 'Lien moyen : {ms} ms aller-retour{via}.',
    'lat:poor': 'Lien lent : {ms} ms aller-retour{via} ; rapproche-toi du Wi-Fi.',
    away: 'A quitté la page : téléphone en veille ou sur une autre application.',
    screen: 'Écran distant : ce joueur suit la partie sur un autre écran.',
    // NOTE 2026-12 (perso) : clé `persos` du §28.11, en dernier pour que la fusion avec lot-2.12.1 ne bute pas au milieu.
    persos: 'Chacun fait défiler les persos sur son téléphone, valide, puis choisit sa couleur. Jamais deux fois le même perso de la même couleur.',
  }
  // Clé d'option, la même partout (règle J1 du noyau, relais, hôte) : `botLevel` en est une.
  const PRE_KEY = /^[a-z][a-zA-Z0-9]{0,15}$/
  const PRE_PID = /^\d{1,3}$/
  // Formes de `pick` (§18) : seize options au plus, texte de 24 caractères au plus. L'hôte borne un libellé d'option à
  // 40 caractères et une liste de choix à 32 (preOptDefs de shell.js).
  // v1.14 (PROTOCOL 25) : seize options du jeu, plus la rapidité que le SDK ajoute à un jeu qui déclare pace.
  const PRE_OPTS_MAX = 17
  const PRE_TEXT_MAX = 24
  const PRE_LABEL_MAX = 40
  const PRE_CHOICES_MAX = 32
  const PRE_VARIANTS_MAX = 8
  const PRE_NUM_MAX = 1e9
  // NOTE 2026-11 (contre-relecture 9, n° 2) : bet.count fixe la longueur de la boucle de preGains ; borné à 1e9, un hôte
  //   hostile gelait puis faisait planter l'onglet. Pas plus de miseurs que de places : players.max vaut 8 au plus hors
  //   foule (règle A4 du noyau), et une foule ne mise jamais (W4). Recopié du noyau, qui ne l'exporte pas.
  const PRE_BETTORS_MAX = 8
  // v1.10 : `set` en dernier (PROTOCOL §20.2). Une manette 2.9.x n'a pas ce type : elle ignore la tuile, l'écran la règle.
  const PRE_OPT_TYPES = ['range', 'toggle', 'choice', 'color', 'text', 'set']
  // Recopié d'OPTION_SET du noyau (le téléphone ne charge pas toujours kernel.js) : 2 à 8 cases, masque de 0 à 255.
  const SET_CHOICES = [2, 8]
  const SET_ID = /^[a-z][a-z0-9]{0,15}$/
  // v1.10 (J6, §20.4) : table `fair` d'une option et valeurs grisées, bornées comme l'hôte les borne.
  const FAIR_KEYS_MAX = 32
  const FAIR_LIST_MAX = 8
  // v1.10 (J7, §20.5) : préréglages d'un mode, id à la forme d'un mode, libellé de 2 à 16 caractères, aide de 60.
  const PRESETS_COUNT = [2, 4]
  const PRESET_LABEL = [2, 16]
  // v1.10 (P10, §20.7) : tailles de camp permises, et 2 × 4 places au plus dans une partie en camps.
  const SIDE_SIZES = [2, 3, 4]
  const CAMP_SEATS_MAX = 8
  // NOTE 2026-12 (clavier, PROTOCOL §29.3) : 'k', le joueur au clavier de l'hôte ; sans lui, un ordre qui le contient
  //   rendait null et l'étape Camps disparaissait de tous les téléphones.
  const CAMP_SEAT_ID = /^(l|k|b\d{1,3})$/
  // v1.14 (§23.3, §23.4, §23.5) : raisons `no` et `why` (80 caractères), révision des règles, 16 pseudos au plus.
  const CAMP_WHY_MAX = 80
  const REV_MAX = 2147483647
  const NAMES_MAX = 16
  const BOT_LEVELS = [1, 5]
  const CROWD_MAX = 2000
  // « Les règles ont changé » reste 6 s ; appui long de 500 ms sur une tuile ou une carte = son explication (§23.6).
  const RULES_MS = 6000
  const HOLD_MS = 500
  // v1.10 : en camps, la cagnotte va au camp gagnant (X3) ; ce partage ne se choisit pas, il n'a pas de bouton.
  const POT_CAMPS = 'camps'
  // Décision 3 du contrat : la mise commune bouge par −100, −10, −1, +1, +10, +100 (`pick` bet, de −100 à 100).
  const PRE_BET_STEPS = [-100, -10, -1, 1, 10, 100]
  const POT_NAMES = { rangs: 'par rangs', gagnant: 'au gagnant' }
  // DEPRECATED 2026-12 : copie de MET_POT_SHARES de Boom Royal, d'avant bets.shares (v1.9). Elle ne sert plus qu'à un
  //   hôte v1.8 dont data.pre.bet n'a pas de shares ; à retirer quand plus aucun écran v1.8 ne tournera.
  const POT_SHARES = [[100], [100, 0], [80, 20, 0], [67, 23, 10, 0]]
  // v1.9 (bets.shares) : table des parts de la cagnotte, une ligne par nombre de miseurs, des pour-cent de 0 à 100.
  const SHARES_ROWS_MAX = 8
  // v1.9 : champs facultatifs d'un réglage (group 16, hint 60 caractères), comme l'hôte les borne.
  const PRE_GROUP_MAX = 16
  const PRE_HINT_MAX = 60
  // Libellé d'une valeur (labels) : la longueur d'un libellé de choix.
  const PRE_VALUE_LABEL_MAX = 24
  // Réglage remplacé par le partage choisi aux Mises (décision 5 du contrat) : jamais en tuile quand le jeu mise.
  const POT_OPTION = 'cagnotte'
  // Le relais refuse sans réponse plus de 4 `pick` par seconde et par siège (fenêtre fixe) : 4 au plus par 1,15 s ici,
  // la marge couvrant la gigue du réseau ; au-delà de 12 en attente, le geste est ignoré.
  const PICK_BURST = 4
  const PICK_WINDOW_MS = 1150
  const PICK_QUEUE_MAX = 12
  // Un choix touché s'affiche aussitôt ; l'hôte a 1,5 s pour le confirmer en redisant la phase, sinon sa valeur revient.
  const PICK_WANT_MS = 1500
  // v1.10 : petite vibration de « Mélanger », et case d'un `set` refusée qui tremble (hors des bornes min et max).
  const MIX_BUZZ_MS = 30
  const SET_REFUSE_MS = 360

  /* v1.11 à v1.13 (PROTOCOL §22). Étape `bilan` : le ralenti du coup décisif, en phase over, avant le podium (§22.2).
     Émotes (§22.3) : quatre, une toutes les 3 s, comme la garde de l'hôte ; images de l'écran (`sdk/host/emotes.svg`,
     vues #e0 à #e3) quand le jeu n'a pas d'art `emote:<v>`. Rotation et « Passer mon tour » (§22.4), sélection visible
     du chef (`aim`, §22.6), compteur anonyme des plantages (§22.8). */
  const BILAN = 'bilan'
  const ROT_KINDS = ['arrivee', 'perdant', 'gagnant']
  const EMOTE_NAMES = ['Rire', 'Bravo', 'Surprise', 'Défi']
  const EMOTE_SVG = '/sdk/host/emotes.svg#e'
  const EMOTE_GAP_MS = 3000
  const AIM_GAP_MS = 100
  const AIM_MAX = 63
  const REPLAY_LABEL_MAX = 16
  // Choix que chacun fait pour lui-même : ils survivent à un changement de chef (dropChefPicks).
  // NOTE 2026-12 (perso) : `cast`, le perso qu'on prend pour soi (§28.6), en fait partie.
  const PERSONAL_PICKS = ['follow', 'emote', 'skip', 'cast']
  // Plafond de la partie dit au banc : au-delà d'un jour, la valeur est fausse et la ligne dit « Manche en cours ».
  const LEFT_MAX = 86400
  const CRASH_PATH = '/events/crash'
  const SITE_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/

  // `data.pre.replay` : { by, who, label } en pid de l'écran (by peut être null). name et color, facultatifs, disent
  // l'auteur quand l'hôte les donne ; sinon la manette n'a que la couleur de ce téléphone (renderBilan).
  function readReplay(raw) {
    if (!raw || typeof raw !== 'object') return null
    const pid = (v) => (preInt(v, 0, 999) ? v : null)
    const color = typeof raw.color === 'string' && HEX_COLOR.test(raw.color) ? raw.color.toLowerCase() : ''
    return { by: pid(raw.by), who: pid(raw.who), label: preText(raw.label, REPLAY_LABEL_MAX), name: preText(raw.name, NAME_MAX), color }
  }

  /* Tuiles que le chef peut viser (§22.6), dans l'ordre de l'écran : l'indice envoyé est la place dans cette liste.
     NOTE 2026-12 : copie de aimTargets de shell.js, à tenir égale ; seules l'ordre et la longueur comptent pour l'hôte,
     les clés ne servent qu'à retrouver la tuile touchée (data-aim). */
  function aimTargets(pre, podium) {
    if (podium && pre.step !== BILAN) return ['rejouer', 'salon']
    switch (pre.step) {
      case 'accueil': return ['suivant']
      // NOTE 2026-12 (intégrateur) : fitPre de l'écran peut retirer variants ou optDefs d'une phase trop lourde ; une
      // liste absente vaut une liste vide, comme dans la copie de shell.js, au lieu de lever dans le gestionnaire.
      case 'mode': return (pre.variants || []).map((v) => 'mode:' + v.id)
      // v1.14 (§23.1) : « Chacun pour soi », « Équipes », puis en équipes le verrou et les places dans l'ordre de l'hôte.
      //   Un hôte 2.11 ne dit pas `teams` : sa liste d'avant (tailles) reste la bonne.
      case 'camps':
        if (pre.camps && pre.camps.teams !== undefined) {
          return ['camps:0', 'camps:1'].concat(pre.camps.teams ? ['lock'].concat(pre.camps.order.map((id) => 'seat:' + id)) : [])
        }
        return ['camps:0'].concat(pre.camps ? pre.camps.sizes.map((t) => 'camps:' + t) : [])
      case 'reglages': return (pre.preset ? ['preset'] : []).concat((pre.optDefs || []).map((d) => 'opt:' + d.key))
      // NOTE 2026-12 (perso, §28.11) : aucune cible, le chef ne choisit le perso de personne.
      case 'persos': return []
      case 'mises': return PRE_BET_STEPS.map((d) => 'bet:' + d).concat(['pot:rangs', 'pot:gagnant'])
      case 'pret': return ['demarrer']
      case BILAN: return ['passer']
      default: return []
    }
  }

  // Famille du navigateur, tirée sur place : la chaîne entière ne quitte jamais le téléphone (§22.8).
  function navFamily(ua) {
    if (/SamsungBrowser/i.test(ua)) return 'samsung'
    if (/Edg(e|A|iOS)?\//i.test(ua)) return 'edge'
    if (/Firefox|FxiOS/i.test(ua)) return 'firefox'
    if (/Chrome|CriOS|Chromium/i.test(ua)) return 'chrome'
    if (/Safari/i.test(ua)) return 'safari'
    return 'autre'
  }

  /* Plantages suivis (Q4-5, §22.8) : un envoi par sorte et par chargement de page, sans identifiant ni texte d'erreur.
     Un échec d'envoi est oublié : compter ne doit jamais gêner la manette. */
  function watchCrashes() {
    const sent = {}
    const report = (kind) => {
      if (sent[kind]) return
      sent[kind] = true
      try {
        const conf = globalThis.ARCADIAN || {}
        const v = String(conf.VERSION || (globalThis.ArcadianConfig || {}).VERSION || '')
        if (!SITE_VERSION.test(v) || typeof fetch !== 'function') return
        const api = globalThis.ArcadianAPI
        const url = api && typeof api.url === 'function' ? api.url(CRASH_PATH)
          : String(conf.API_URL || '').replace(/\/+$/, '') + '/api' + CRASH_PATH
        const body = JSON.stringify({ side: 'manette', nav: navFamily(String(navigator.userAgent || '')), v, kind })
        // NOTE 2026-12 (intégrateur) : corps en texte brut, sans en-tête, comme l'écran : un JSON déclaré déclenche la
        // pré-vérification CORS, que d'anciens navigateurs refusent avec keepalive ; le serveur lit les deux (§22.8).
        fetch(url, { method: 'POST', keepalive: true, credentials: 'omit', body })
          .catch(() => {})
      } catch (err) { /* rien : le compteur est un confort */ }
    }
    window.addEventListener('error', () => report('page'))
    window.addEventListener('unhandledrejection', () => report('promesse'))
  }

  // Libellé venu de l'hôte : filtre de la fiche du noyau ; sans noyau, caractères de contrôle et invisibles retirés.
  function preText(raw, max) {
    if (typeof raw !== 'string') return ''
    const kernel = globalThis.ArcadianKernel
    const s = raw.slice(0, max * 4)
    if (kernel && typeof kernel.howtoText === 'function') return String(kernel.howtoText(s, max))
    return s.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').trim().slice(0, max)
  }

  const preInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)

  // Définition d'une option, bornée comme `pick` opt l'acceptera ; une couleur sans liste se lit seulement.
  function readOptDef(raw) {
    if (!raw || typeof raw !== 'object' || !PRE_KEY.test(String(raw.key)) || !PRE_OPT_TYPES.includes(raw.type)) return null
    const def = { key: String(raw.key), type: raw.type, label: preText(raw.label, PRE_LABEL_MAX) || String(raw.key) }
    if (def.type === 'range') {
      if (!preInt(raw.min, -PRE_NUM_MAX, PRE_NUM_MAX) || !preInt(raw.max, raw.min, PRE_NUM_MAX)) return null
      Object.assign(def, { min: raw.min, max: raw.max })
    } else if (def.type === 'set') {
      // v1.10 (§20.2) : cases à la forme du noyau, sans doublon ; une seule fausse et l'option entière est ignorée.
      const list = Array.isArray(raw.choices) ? raw.choices : []
      if (list.length < SET_CHOICES[0] || list.length > SET_CHOICES[1]) return null
      if (!list.every((c) => typeof c === 'string' && SET_ID.test(c)) || new Set(list).size !== list.length) return null
      const n = list.length
      const min = raw.min === undefined ? 0 : raw.min
      const max = raw.max === undefined ? n : raw.max
      if (!preInt(min, 0, n) || !preInt(max, min, n)) return null
      Object.assign(def, { min, max, choices: list.map((c) => ({ v: c, label: c })) })
    } else if (def.type === 'text') {
      def.max = preInt(raw.max, 1, PRE_TEXT_MAX) ? raw.max : PRE_TEXT_MAX
    } else if (def.type !== 'toggle') {
      const list = Array.isArray(raw.choices) ? raw.choices.slice(0, PRE_CHOICES_MAX) : []
      def.choices = list.filter((c) => typeof c === 'string' && c.length >= 1 && c.length <= PRE_TEXT_MAX)
        .map((c) => ({ v: c, label: preText(c, PRE_TEXT_MAX) })).filter((c) => c.label)
      if (def.type === 'choice' && !def.choices.length) return null
    }
    // v1.9 : groupe de la tuile, aide d'une ligne, modes où le réglage compte (absent : tous), libellé de chaque valeur.
    def.group = preText(raw.group, PRE_GROUP_MAX)
    def.hint = preText(raw.hint, PRE_HINT_MAX)
    // v1.14 (§23.6) : explication de la valeur choisie (hints du jeu), absente sans texte ; la table entière ne voyage pas.
    def.vh = preText(raw.vh, PRE_HINT_MAX)
    def.modes = Array.isArray(raw.modes)
      ? raw.modes.slice(0, PRE_VARIANTS_MAX).filter((id) => typeof id === 'string' && VARIANT_ID.test(id)) : null
    if (def.modes && !def.modes.length) def.modes = null
    def.labels = {}
    if (raw.labels && typeof raw.labels === 'object' && !Array.isArray(raw.labels)) {
      for (const k of Object.keys(raw.labels).slice(0, PRE_CHOICES_MAX + 2)) {
        const text = k.length <= PRE_TEXT_MAX ? preText(raw.labels[k], PRE_VALUE_LABEL_MAX) : ''
        if (text) def.labels[k] = text
      }
    }
    // Valeur par défaut, si l'hôte la dit : la tuile d'un réglage changé se distingue (data-changed). Celle d'un `set`
    // se compare en masque, qu'elle vienne en masque ou en liste de cases.
    const dflt = def.type === 'set' && Array.isArray(raw.default) ? maskOf(def, raw.default) : raw.default
    if (own(raw, 'default') && preValue(def, dflt) !== undefined) def.def = dflt
    // v1.10 (J6, §20.4) : effectifs justes de chaque valeur, et valeurs grisées faute d'effectif juste.
    if (def.type === 'choice' || def.type === 'range') {
      def.fair = readFair(raw.fair)
      def.off = Array.isArray(raw.off) ? new Set(raw.off.slice(0, FAIR_KEYS_MAX)
        .filter((v) => (typeof v === 'string' && v.length <= PRE_TEXT_MAX) || Number.isInteger(v)).map(String)) : new Set()
    }
    return def
  }

  // Table `fair` d'une option : { valeur: [n, …] }, 32 clés au plus, listes de 1 à 8 effectifs croissants de 1 à 8 ;
  // une liste fausse est écartée seule, le reste de la table sert.
  function readFair(raw) {
    const out = {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
    for (const k of Object.keys(raw).slice(0, FAIR_KEYS_MAX)) {
      const list = raw[k]
      if (k.length > PRE_TEXT_MAX || !Array.isArray(list) || !list.length || list.length > FAIR_LIST_MAX) continue
      if (list.every((n, i) => preInt(n, 1, FAIR_LIST_MAX) && (i === 0 || n > list[i - 1]))) out[k] = list.slice()
    }
    return out
  }

  // Nombre de cases d'un masque (8 bits au plus).
  function bitCount(mask) {
    let n = 0
    for (let m = mask; m; m >>= 1) n += m & 1
    return n
  }

  // Liste de cases → masque (bit i pour choices[i]) ; une case inconnue ou redite rend undefined.
  function maskOf(def, list) {
    let mask = 0
    for (const c of list) {
      const i = def.choices.findIndex((x) => x.v === c)
      if (i < 0 || mask & (1 << i)) return undefined
      mask |= 1 << i
    }
    return mask
  }

  // bets.shares (v1.9) : ligne n = parts des rangs pour n miseurs ; une ligne fausse rend toute la table nulle.
  function readShares(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > SHARES_ROWS_MAX) return null
    const rows = []
    for (const row of raw) {
      if (!Array.isArray(row) || !row.length || row.length > SHARES_ROWS_MAX || !row.every((v) => preInt(v, 0, 100))) return null
      if (row.reduce((a, b) => a + b, 0) > 100) return null
      rows.push(row.slice())
    }
    return rows
  }

  // Valeur d'une option, gardée seulement si elle va avec sa définition.
  function preValue(def, v) {
    if (def.type === 'range') return preInt(v, def.min, def.max) ? v : undefined
    if (def.type === 'toggle') return typeof v === 'boolean' ? v : undefined
    if (def.type === 'text') return typeof v === 'string' && v.length <= def.max ? v : undefined
    // v1.10 : masque entier dont les bits restent dans les cases et dont le compte tient entre min et max.
    if (def.type === 'set') {
      return preInt(v, 0, (1 << def.choices.length) - 1) && bitCount(v) >= def.min && bitCount(v) <= def.max ? v : undefined
    }
    // Couleur sans liste : un nom de palette qu'on ne peut que lire.
    if (def.type === 'color' && !def.choices.length) return typeof v === 'string' && v.length <= PRE_TEXT_MAX ? v : undefined
    return def.choices.some((c) => c.v === v) ? v : undefined
  }

  // Profil d'un joueur dans ce jeu, tenu par l'hôte d'après sa sauvegarde Google (décision 4) ; grade nombre ou nom.
  function readPreProfile(p) {
    if (!p || typeof p !== 'object' || !preInt(p.gold, 0, PRE_NUM_MAX)) return null
    const n = (v) => (preInt(v, 0, PRE_NUM_MAX) ? v : 0)
    const grade = preInt(p.grade, 0, PRE_NUM_MAX) ? p.grade : preText(p.grade, 16)
    // L'hôte laisse l'XP descendre sous zéro (profileOf de shell.js) : elle se lit telle quelle.
    const xp = preInt(p.xp, -PRE_NUM_MAX, PRE_NUM_MAX) ? p.xp : 0
    return { gold: p.gold, grade, xp, next: preInt(p.next, 1, PRE_NUM_MAX) ? p.next : 0, wins: n(p.wins), losses: n(p.losses) }
  }

  // v1.10 (J7, §20.5) : { cur: id | null, list: [{ id, label, hint, off }] } ; cur à null veut dire « Perso ». Une
  // liste hors de 2 à 4 préréglages valides rend null : la rangée ne paraît pas.
  function readPreset(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.list)) return null
    const list = []
    for (const p of raw.list.slice(0, PRESETS_COUNT[1])) {
      const id = p && typeof p === 'object' ? String(p.id) : ''
      const label = VARIANT_ID.test(id) ? preText(p.label, PRESET_LABEL[1]) : ''
      if (Array.from(label).length < PRESET_LABEL[0] || list.some((q) => q.id === id || q.label === label)) continue
      list.push({ id, label, hint: preText(p.hint, PRE_HINT_MAX), off: p.off === true })
    }
    if (list.length < PRESETS_COUNT[0]) return null
    return { cur: list.some((q) => q.id === raw.cur) ? raw.cur : null, list }
  }

  // v1.10 (P10, §20.7) : { sizes, t, off, order, side, names, colors } ; names et colors sont lus s'ils existent
  // (interfaces.md), sinon la pastille dit « Toi » ou « Joueur n ». Une forme fausse rend null : pas d'étape Camps.
  function readCamps(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sizes)) return null
    const sizes = raw.sizes.slice(0, SIDE_SIZES.length)
    if (!sizes.length || !sizes.every((t, i) => SIDE_SIZES.includes(t) && (i === 0 || t > sizes[i - 1]))) return null
    const t = sizes.includes(raw.t) ? raw.t : 0
    const off = Array.isArray(raw.off) ? sizes.filter((s) => raw.off.includes(s)) : []
    const order = []
    // Une entrée par place, robots d'appoint exclus : pid du relais, ou 'l' (siège local) et 'b<n>' (robot ajouté à la
    // main) de l'hôte (interfaces.md). Aucune n'est écartée : swap a × 8 + b vise les rangs de l'ordre de l'hôte.
    for (const pid of Array.isArray(raw.order) ? raw.order.slice(0, CAMP_SEATS_MAX) : []) {
      if (!(preInt(pid, 0, 999) || (typeof pid === 'string' && CAMP_SEAT_ID.test(pid))) || order.includes(pid)) return null
      order.push(pid)
    }
    const side = {}
    const names = {}
    const colors = {}
    const read = (obj) => (obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {})
    for (const pid of order) {
      const k = String(pid)
      if (own(read(raw.side), k) && (raw.side[k] === 0 || raw.side[k] === 1)) side[k] = raw.side[k]
      const name = own(read(raw.names), k) ? preText(raw.names[k], NAME_MAX) : ''
      if (name) names[k] = name
      const hex = own(read(raw.colors), k) ? raw.colors[k] : ''
      if (typeof hex === 'string' && HEX_COLOR.test(hex)) colors[k] = hex.toLowerCase()
    }
    const camps = { sizes, t, off, order, side, names, colors }
    // v1.14 (§23.3) : chacun pour soi ou équipes, verrou du chef, plafond d'une équipe, et les raisons écrites par l'hôte
    //   (textes de 80 caractères, montrés tels quels). `teams` absent = hôte 2.11 : l'écran des tailles reste.
    if (typeof raw.teams === 'boolean') {
      Object.assign(camps, { teams: raw.teams, locked: raw.locked === true, max: preInt(raw.max, 0, 4) ? raw.max : 0,
        no: preText(raw.no, CAMP_WHY_MAX) || null, why: preText(raw.why, CAMP_WHY_MAX) || null })
    }
    return camps
  }

  /* v1.15, perso (PROTOCOL §28.5, §28.12) : data.pre.cast, et data.cast des phases de manche. Une paire s'écrit c × 8 + s
     (0 à 63) : c rang de la couleur dans theme.players, s rang du perso. Une forme fausse, ou deux entrées sur la
     même paire, rendent null : la manette garde alors ses écrans d'avant (couleur de joined), jamais un choix de perso faux. */
  const CAST_COLORS = 8
  const CAST_SHAPES = [2, 8]
  const CAST_PAIR_MAX = 63
  // Toute entrée du salon qui a une paire : 8 places de la manche qui vient, le banc, le siège local et ses robots.
  const CAST_PICKS_MAX = 17
  const CAST_NAME_MAX = 12
  const CAST_SHAPE_MAX = 16
  function readCast(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const { colors, names, shapes } = raw
    if (!Array.isArray(colors) || colors.length !== CAST_COLORS || !colors.every((c) => typeof c === 'string' && HEX_COLOR.test(c))) return null
    if (!Array.isArray(names) || names.length !== CAST_COLORS) return null
    if (!Array.isArray(shapes) || shapes.length < CAST_SHAPES[0] || shapes.length > CAST_SHAPES[1]) return null
    const cast = { open: raw.open === true, colors: colors.map((c) => c.toLowerCase()), names: names.map((t) => preText(t, CAST_NAME_MAX)),
      shapes: shapes.map((t) => preText(t, CAST_SHAPE_MAX)), pick: {}, auto: [] }
    if (cast.names.some((t) => !t) || cast.shapes.some((t) => !t)) return null
    const pick = raw.pick === undefined ? {} : raw.pick
    if (!pick || typeof pick !== 'object' || Array.isArray(pick) || Object.keys(pick).length > CAST_PICKS_MAX) return null
    const taken = new Set()
    for (const k of Object.keys(pick)) {
      const v = pick[k]
      if (!(PRE_PID.test(k) || CAMP_SEAT_ID.test(k)) || !preInt(v, 0, CAST_PAIR_MAX) || (v & 7) >= cast.shapes.length || taken.has(v)) return null
      taken.add(v)
      cast.pick[k] = v
    }
    for (const k of Array.isArray(raw.auto) ? raw.auto.slice(0, CAST_PICKS_MAX) : []) {
      const key = typeof k === 'string' || Number.isInteger(k) ? String(k) : ''
      if (own(cast.pick, key) && !cast.auto.includes(key)) cast.auto.push(key)
    }
    return cast
  }

  function readPre(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !(PRE_STEPS.includes(raw.step) || raw.step === BILAN)) return null
    try {
      const pre = {
        step: raw.step, chef: preInt(raw.chef, 0, 999) ? raw.chef : null, variant: null, variants: [],
        optDefs: [], options: {}, bet: null, follow: {}, profiles: {},
        // v1.10 : null quand l'hôte ne les dit pas (hôte v1.9, mode sans préréglages ni camps).
        preset: readPreset(raw.preset), camps: readCamps(raw.camps),
        // v1.11 à v1.13 (§22.2, §22.4) : auteur du ralenti, réglage de la rotation (absent : pas de banc à tourner),
        // vœux « Passer mon tour » en cours.
        replay: raw.step === BILAN ? readReplay(raw.replay) : null, rot: ROT_KINDS.includes(raw.rot) ? raw.rot : null, skip: {},
        // v1.10 (Q1-18) : secondes avant le départ automatique, tout le monde étant prêt (0 : aucun départ annoncé).
        auto: preInt(raw.auto, 1, AUTO_MAX) ? raw.auto : 0,
        // v1.10 (Q1-3) : numéro de place de chaque téléphone (pid du relais → 1 à 8), celui de l'écran ; null : hôte ancien.
        seats: readSeats(raw.seats),
        // v1.10 (Q1-15) : fiche d'aides d'un jeu qui déclare `aids` ; null sinon (la fiche ne paraît pas).
        aids: readAids(raw.aids),
        // 2.11.3 (audit de l'avant-partie, 15, 21, 22) : « Seul cet écran pilote » (solo), pseudo du chef (chefName) et
        // téléphones prêts de la manche qui vient (ready). Absents chez un hôte plus ancien : la manette s'en passe.
        solo: raw.solo === true, chefName: preText(raw.chefName, NAME_MAX), ready: [],
      }
      for (const pid of Array.isArray(raw.ready) ? raw.ready.slice(0, SEATS_MAX) : []) {
        if (preInt(pid, 0, 999) && !pre.ready.includes(pid)) pre.ready.push(pid)
      }
      readPre114(raw, pre)
      // v1.15, perso (§28.5) : null sans `cast` (jeu sans persos, hôte 2.12.0) ; l'étape Persos ne se montre pas sans lui.
      pre.cast = readCast(raw.cast)
      if (pre.step === 'persos' && !pre.cast) return null
      const skip = raw.skip && typeof raw.skip === 'object' ? raw.skip : {}
      for (const pid of Object.keys(skip)) if (PRE_PID.test(pid) && skip[pid] === true) pre.skip[pid] = true
      // L'étape Camps sans sa description ne se montre pas : la manette garde l'écran d'attente de l'étape.
      if (pre.step === 'camps' && !pre.camps) return null
      for (const v of Array.isArray(raw.variants) ? raw.variants.slice(0, PRE_VARIANTS_MAX) : []) {
        const id = v && typeof v === 'object' ? String(v.id) : ''
        const label = VARIANT_ID.test(id) ? preText(v.label, VARIANT_LABEL[1]) : ''
        if (Array.from(label).length >= VARIANT_LABEL[0] && !pre.variants.some((w) => w.id === id)) pre.variants.push({ id, label })
      }
      if (pre.variants.some((w) => w.id === raw.variant)) pre.variant = raw.variant
      const values = raw.options && typeof raw.options === 'object' ? raw.options : {}
      for (const d of Array.isArray(raw.optDefs) ? raw.optDefs.slice(0, PRE_OPTS_MAX) : []) {
        const def = readOptDef(d)
        if (!def || pre.optDefs.some((o) => o.key === def.key)) continue
        pre.optDefs.push(def)
        const v = own(values, def.key) ? preValue(def, values[def.key]) : undefined
        if (v !== undefined) pre.options[def.key] = v
      }
      // count : miseurs comptés par l'hôte (« Je suis » ou sans réponse, assez d'or, hors banc, un compte une fois).
      const b = raw.bet
      // v1.10 : cagnotte au camp gagnant dans une partie en camps, jamais choisie par le chef (§20.7). NOTE 2026-12
      // (relecture du lot SDK v1.10) : une manette 2.9.x ignore une mise dont le pot lui est inconnu, n'offre plus « Je
      // passe » et se fait débiter ; l'hôte peut donc garder un pot qu'elle connaît et dire les camps par bet.camps.
      // Les deux formes sont lues, pour ne pas dépendre de l'ordre de mise à jour de l'hôte et de la manette.
      const pot = b && (b.camps === true || b.pot === POT_CAMPS ? POT_CAMPS : own(POT_NAMES, b.pot) ? b.pot : '')
      if (b && typeof b === 'object' && preInt(b.max, 0, PRE_NUM_MAX) && preInt(b.amount, 0, PRE_NUM_MAX) && pot
        && preInt(b.count, 0, PRE_BETTORS_MAX)) {
        pre.bet = { amount: b.amount, max: b.max, pot, count: b.count, shares: readShares(b.shares) }
      }
      const follow = raw.follow && typeof raw.follow === 'object' ? raw.follow : {}
      for (const pid of Object.keys(follow)) if (PRE_PID.test(pid) && typeof follow[pid] === 'boolean') pre.follow[pid] = follow[pid]
      const profiles = raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {}
      for (const pid of Object.keys(profiles)) {
        const prof = PRE_PID.test(pid) ? readPreProfile(profiles[pid]) : null
        if (prof) pre.profiles[pid] = prof
      }
      return pre
    } catch (err) {
      return null
    }
  }

  /* v1.14 (§23.2 à §23.5) : révision des règles, étape la plus avancée, Partie rapide, qui est prêt ou parti, et la vue
     « Joueurs » (pseudos, robots, progression gardée, coupe de fitPre, siège local). Tout est facultatif : un hôte 2.11 ne
     dit rien de tout cela et la manette garde ses écrans d'avant (rev null, names vide). */
  function readPre114(raw, pre) {
    pre.rev = preInt(raw.rev, 0, REV_MAX) ? raw.rev : null
    pre.far = PRE_STEPS.includes(raw.far) ? raw.far : null
    const q = raw.quick
    const qLabel = q && typeof q === 'object' && VARIANT_ID.test(String(q.variant)) ? preText(q.label, VARIANT_LABEL[1]) : ''
    pre.quick = qLabel ? { variant: String(q.variant), label: qLabel } : null
    pre.readyN = preInt(raw.readyN, 0, CROWD_MAX) ? raw.readyN : null
    pre.away = []
    for (const pid of Array.isArray(raw.away) ? raw.away.slice(0, SEATS_MAX) : []) {
      if (preInt(pid, 0, 999) && !pre.away.includes(pid)) pre.away.push(pid)
    }
    pre.names = {}
    const names = raw.names && typeof raw.names === 'object' && !Array.isArray(raw.names) ? raw.names : {}
    for (const pid of Object.keys(names).slice(0, NAMES_MAX)) {
      const name = PRE_PID.test(pid) ? preText(names[pid], NAME_MAX) : ''
      if (name) pre.names[pid] = name
    }
    pre.bots = []
    for (const b of Array.isArray(raw.bots) ? raw.bots.slice(0, SEATS_MAX) : []) {
      if (Array.isArray(b) && preInt(b[0], 1, SEATS_MAX) && preInt(b[1], BOT_LEVELS[0], BOT_LEVELS[1])) pre.bots.push({ n: b[0], level: b[1], fill: b[2] === 1 })
    }
    pre.save = raw.save === true
    pre.cut = raw.cut === 1
    pre.local = preInt(raw.local, 1, SEATS_MAX) ? raw.local : null
    pre.keys = readKeysSeat(raw.keys)
  }

  // NOTE 2026-12 (clavier, PROTOCOL §29.3) : siège clavier de l'hôte, `keys` = n (place) ou [n, pseudo], absent sans lui.
  //   Les deux formes sont lues : le pseudo n'est pas dans `names`, dont les clés sont des pids du relais.
  function readKeysSeat(raw) {
    const n = Array.isArray(raw) ? raw[0] : raw
    if (!preInt(n, 1, SEATS_MAX)) return null
    return { n, name: Array.isArray(raw) ? preText(raw[1], NAME_MAX) : '' }
  }

  // v1.10 (Q1-3) : data.pre.seats, { "<pid>": n }. Le pid du relais n'est pas la place : seul l'hôte la connaît.
  function readSeats(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const seats = {}
    for (const pid of Object.keys(raw)) if (PRE_PID.test(pid) && preInt(raw[pid], 1, SEATS_MAX)) seats[pid] = raw[pid]
    return seats
  }

  // v1.10 (Q1-15, PROTOCOL §21.5) : data.pre.aids = { def: { label, steps, def, assist: [{ id, label, cost }] },
  // pick: { "<pid>": [boost, mask] }, auto }. Sans crans valides, pas de rangée de crans ; sans crans ni aide, null.
  function readAids(raw) {
    const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.def : null
    if (!d || typeof d !== 'object') return null
    const steps = Array.isArray(d.steps) ? d.steps.map((s) => preText(s, AIDS.STEP)) : []
    const boostOk = steps.length >= AIDS.STEPS_MIN && steps.length <= AIDS.STEPS_MAX && steps.every(Boolean)
      && preInt(d.def, 0, steps.length - 1)
    const boost = boostOk ? { label: preText(d.label, AIDS.LABEL) || 'Départ', steps, def: d.def } : null
    const assist = []
    for (const a of Array.isArray(d.assist) ? d.assist.slice(0, AIDS.ASSIST_MAX) : []) {
      const label = a && typeof a === 'object' ? preText(a.label, AIDS.LABEL) : ''
      if (label) assist.push({ label, cost: preText(a.cost, AIDS.COST) })
    }
    if (!boost && !assist.length) return null
    const pick = {}
    const picks = raw.pick && typeof raw.pick === 'object' ? raw.pick : {}
    for (const pid of Object.keys(picks)) {
      const v = picks[pid]
      if (PRE_PID.test(pid) && Array.isArray(v) && v.length === 2 && preInt(v[0], 0, 5) && preInt(v[1], 0, 3)) pick[pid] = [v[0], v[1]]
    }
    return { boost, assist, pick, auto: raw.auto === true }
  }

  // Miseurs autres que ce téléphone : ceux que compte l'hôte (bet.count), moins ce téléphone s'il y est compté.
  // NOTE 2026-11 : profiles comprend le banc, qui ne mise pas ; les compter d'après lui faussait la cagnotte et les gains.
  const preOthers = (bet, counted) => Math.max(0, bet.count - (counted ? 1 : 0))

  // Parts (%) de chaque rang pour `count` miseurs : la ligne de bets.shares (la dernière au-delà), sinon l'ancienne copie.
  function shareRow(shares, count) {
    const table = shares || POT_SHARES
    return table[Math.min(count, table.length) - 1] || []
  }

  // Gain net de chaque rang pour `count` miseurs à `amount` chacun : sa part de la cagnotte, moins sa mise.
  function preGains(amount, count, pot, shares) {
    const out = []
    const table = shareRow(shares, count)
    for (let q = 1; q <= count; q++) {
      let gross = q === 1 ? amount * count : 0
      if (pot !== 'gagnant') {
        const raw = amount * (q <= table.length ? table[q - 1] : 0) / 100
        gross = (q === 1 ? Math.ceil(raw) : Math.floor(raw)) * count
      }
      out.push(gross - amount)
    }
    return out
  }

  // « 1er 60 · 2e 15 · 3e rien » : ce que reçoit chaque rang de `count` miseurs à `amount` (même arrondi que preGains).
  function potText(amount, count, pot, shares) {
    if (pot === 'gagnant') return 'tout au 1er'
    const table = shareRow(shares, count)
    const parts = []
    for (let q = 1; q <= count; q++) {
      const raw = amount * (q <= table.length ? table[q - 1] : 0) / 100
      const got = (q === 1 ? Math.ceil(raw) : Math.floor(raw)) * count
      parts.push((q === 1 ? '1er' : q + 'e') + ' ' + (got > 0 ? goldText(got) : 'rien'))
      if (!got) break
    }
    return parts.join(' · ')
  }

  const goldText = (n) => Number(n).toLocaleString('fr-FR')
  // « 0 victoire », « 1 victoire », « 12 victoires » : le pluriel français commence à 2.
  const countWord = (n, word) => goldText(n) + ' ' + word + (Math.abs(Number(n)) >= 2 ? 's' : '')
  const signedText = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + goldText(Math.abs(v))

  // « 1er +140 · 2e −40 · dès le 3e −100 » : les derniers rangs, souvent égaux, sont regroupés.
  function gainsText(gains) {
    let last = gains.length
    while (last > 1 && gains[last - 2] === gains[last - 1]) last--
    const parts = []
    for (let q = 1; q <= last; q++) {
      const from = q === last && last < gains.length ? 'dès le ' : ''
      // Espace insécable : un rang ne se sépare jamais de son gain en fin de ligne.
      parts.push(from + (q === 1 ? '1er' : q + 'e') + ' ' + signedText(gains[q - 1]))
    }
    return parts.join(' · ')
  }

  // Durée d'une manche ou d'un match, jusqu'à une heure (§17.6) : « 45 s », « 1 min 30 », « 20 min », « 1 h ».
  function durationText(secs) {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    if (h) return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '')
    return m ? m + ' min' + (s ? ' ' + String(s).padStart(2, '0') : '') : s + ' s'
  }

  // Ligne de faits de la fiche, chacun omis s'il manque : « 2 à 8 joueurs · 1 min 30 · Tour par tour : 8 s pour jouer ton tour ».
  function factsOf(info, words) {
    const facts = []
    const [min, max] = info.players || []
    if (min) facts.push(min === max ? max + (max > 1 ? ' joueurs' : ' joueur') : min + ' à ' + max + ' joueurs')
    if (info.secs) facts.push(durationText(info.secs))
    // Aucune scène ne dit le nombre de manches d'un match : la ligne le dit toujours (§17.3).
    if (info.rounds) {
      const [wins, most] = info.rounds
      facts.push('Premier à ' + wins + (wins > 1 ? ' manches' : ' manche') + (most > wins ? ', ' + most + ' au plus' : ''))
    }
    // Rythme, format et but se lisent dans les scènes (scenesOf) ; sans filter-art.js, ou dans un jeu habillé dont les
    // scènes pixel d'Arcadian sont cachées (words, v1.9), la ligne les redit.
    if (words || !globalThis.ArcadianFilterArt) {
      if (info.mode === 'turns') facts.push(info.turn ? 'Tour par tour : ' + info.turn + ' s pour jouer ton tour' : 'Tour par tour')
      else if (info.mode === 'mixed') facts.push('Chacun son tour' + (info.turn ? ' (' + info.turn + ' s pour jouer ton tour)' : '') + ', et des moments tous ensemble')
      if (info.format === 'adventure') facts.push(info.stages ? 'Aventure en ' + info.stages + ' niveaux' : 'Aventure à niveaux')
      else if (info.format === 'survival') facts.push('Survie : bats le record')
      if (info.coop) facts.push('Tous ensemble contre le jeu')
    }
    return facts.join(' · ')
  }

  // Une scène de web/js/filter-art.js (SVG bâti sans innerHTML) et sa légende, ou null : sans le fichier, ou pour une
  // valeur qu'il ne dessine pas, la fiche reste en texte.
  function sceneOf(question, id, caption) {
    const art = globalThis.ArcadianFilterArt
    let svg = null
    try { svg = art && typeof art.scene === 'function' ? art.scene(question, id) : null } catch (err) { svg = null }
    if (!svg) return null
    const figure = el('figure', 'pad-scene')
    figure.dataset.art = question + ':' + id
    figure.append(svg, el('figcaption', '', caption))
    return figure
  }

  // La fiche en images, au-dessus du but : ensemble ou les uns contre les autres, format, rythme, chacun avec son
  // détail (niveaux, secondes par tour). NOTE 2026-11 : la ligne de faits (factsOf) redisait ces scènes ; elle ne garde
  // que l'effectif et la durée, qu'aucune scène ne montre. Une scène dont la fiche ne dit rien est omise.
  function scenesOf(info) {
    const goal = info.coop ? 'coop' : 'versus'
    const format = info.format === 'adventure' && info.stages ? 'Aventure, ' + info.stages + ' niveaux' : SCENE_CAPTIONS.format[info.format]
    // NOTE 2026-12 (2.12.1, M17) : « 8 s » seul se lisait comme la durée d'un tour de table ; « 8 s chacun » dit le
    //   temps d'un joueur pour jouer son tour.
    const mode = info.mode !== 'realtime' && info.turn ? SCENE_CAPTIONS.mode[info.mode] + ', ' + info.turn + ' s chacun' : SCENE_CAPTIONS.mode[info.mode]
    return [
      sceneOf('goal', goal, SCENE_CAPTIONS.goal[goal]),
      info.format && sceneOf('format', info.format, format),
      info.mode && sceneOf('mode', info.mode, mode),
    ].filter(Boolean)
  }

  // Rappel des légendes au banc : « A : Charger · Joystick : Se déplacer » (boutons d'abord, puis la direction, nommée
  // d'après le style choisi par le joueur, v1.8).
  function legendLine(controls, pad, style) {
    const layout = globalThis.ArcadianPad.LAYOUTS[controls]
    const parts = []
    const dirName = style === 'keys' ? 'Boutons' : style === 'stick' ? 'Joystick' : DIR_NAMES[layout.dir]
    for (const key of layout.keys) if (pad[key]) parts.push(key.toUpperCase() + ' : ' + pad[key])
    if (layout.dir && pad[layout.dir]) parts.push(dirName + ' : ' + pad[layout.dir])
    return parts.join(' · ')
  }

  /* NOTE 2026-12 (clavier, PROTOCOL §29.7, demande du propriétaire : « écris clair ce qu'on peut utiliser et faire ») :
     une ligne par commande, dans l'ordre de HOWTO.KEYS (direction, puis boutons). Sans libellé du jeu, le défaut est
     celui du clavier (keyLegend) : « Se déplacer », « Bouton A », pour qu'une action se nomme pareil partout. */
  function padRows(controls, pad, style) {
    const layout = globalThis.ArcadianPad.LAYOUTS[controls]
    if (!layout) return []
    const said = (key) => (pad && typeof pad[key] === 'string' && pad[key]) || ''
    const rows = []
    if (layout.dir) {
      const what = style === 'keys' ? 'Flèches' : style === 'stick' ? 'Joystick' : DIR_NAMES[layout.dir]
      rows.push({ what, text: said(layout.dir) || 'Se déplacer' })
    }
    for (const key of layout.keys) rows.push({ what: key.toUpperCase(), text: said(key) || 'Bouton ' + key.toUpperCase() })
    return rows
  }

  function padList(rows) {
    const list = el('ul', 'pad-do')
    for (const r of rows) {
      const li = list.appendChild(el('li', 'pad-do__row'))
      li.append(el('span', 'pad-do__what', r.what), el('span', 'pad-do__text', r.text))
    }
    return list
  }

  // Lignes du clavier : seule source, keyLegend du noyau (§29.1). Un noyau qui ne l'a pas encore : aucune ligne, plutôt
  // qu'une copie de la table des touches qui finirait par mentir.
  function keyRows(controls, pad) {
    const kernel = globalThis.ArcadianKernel
    if (!kernel || typeof kernel.keyLegend !== 'function') return []
    try {
      const rows = kernel.keyLegend(controls, pad || {})
      return Array.isArray(rows) ? rows.filter((r) => r && Array.isArray(r.keys) && r.keys.length) : []
    } catch (err) {
      return []
    }
  }

  // Une touche : pastille <kbd class="arc-key"> au texte de KEYBOARD.CAPS ou à la lettre en capitale, nommée par NAMES.
  function keyCap(key) {
    const board = (globalThis.ArcadianKernel || {}).KEYBOARD || {}
    const k = String(key)
    const caps = board.CAPS && typeof board.CAPS[k] === 'string' ? board.CAPS[k] : k.toUpperCase()
    const node = el('kbd', 'arc-key', caps)
    node.setAttribute('aria-label', board.NAMES && typeof board.NAMES[k] === 'string' ? board.NAMES[k] : 'touche ' + caps)
    return node
  }

  // « ← ↑ → ↓ ou Z Q S D : Se déplacer » ; « ou » en mots entre deux groupes, le libellé en clair à la suite. Les
  // pastilles passent à la ligne d'elles-mêmes (flex-wrap) : rien ne se pose sur un autre texte, même à 360 px.
  function keyList(rows) {
    const list = el('ul', 'pad-kb')
    for (const r of rows) {
      const li = list.appendChild(el('li', 'pad-kb__row'))
      const caps = li.appendChild(el('span', 'pad-kb__caps'))
      const groups = [r.keys].concat(Array.isArray(r.alt) && r.alt.length ? [r.alt] : [])
      groups.forEach((group, i) => {
        if (i) caps.append(el('span', 'pad-kb__or', 'ou'))
        for (const key of group) caps.append(keyCap(key))
      })
      li.append(el('span', 'pad-kb__text', typeof r.text === 'string' && r.text ? r.text : ''))
    }
    return list
  }

  /* Profil (PROTOCOL §10.6) : la session du site, rangée par /js/api.js sur la même origine que la manette.
     Sans session (ou sans api.js), la manette reste anonyme, exactement comme avant. */
  function readProfile() {
    const api = globalThis.ArcadianAPI
    const session = api && typeof api.session === 'function' ? api.session() : null
    const user = session && session.user
    if (!user || !ACCOUNT_ID.test(String(user.id))) return null
    return { id: String(user.id), name: cleanName(user.name), photo: photoUrl(user.avatarUrl) }
  }

  // avatarUrl nul ou absent : pas de photo, donc aucune requête (une image introuvable salit la console).
  function photoUrl(raw) {
    if (typeof raw !== 'string' || !raw) return ''
    return /^https?:\/\//i.test(raw) ? raw : globalThis.ArcadianAPI.url(raw)
  }

  // Navigation privée ou stockage plein : la manette doit marcher sans mémoire, donc on avale l'erreur.
  // NOTE 2026-11 : stockage refusé (cookies bloqués, navigation privée stricte), la mémoire de la page prend le relais.
  // Sans elle, le jeton de la place se perdait : à la première coupure, le joueur revenait en inconnu (ou restait
  // dehors jusqu'à la fin de la manche).
  const memory = {}
  const store = {
    get(key) {
      try {
        const kept = localStorage.getItem(STORE_PREFIX + key)
        if (kept != null) return JSON.parse(kept)
      } catch (err) { /* voir ci-dessus */ }
      return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null
    },
    set(key, value) {
      if (value == null) delete memory[key]
      else memory[key] = value
      try {
        if (value == null) localStorage.removeItem(STORE_PREFIX + key)
        else localStorage.setItem(STORE_PREFIX + key, JSON.stringify(value))
      } catch (err) { /* voir ci-dessus */ }
    },
  }

  // v1.10 (Q1-18) : réglages de ce téléphone sous les clés du contrat (arcadian.sens, arcadian.texte), à part du préfixe
  // arcadian.pad. ; stockage refusé, la valeur par défaut et un réglage qui ne vaut que pour la page.
  function readSetting(key, ok, def) {
    try {
      const v = Number(localStorage.getItem(key))
      return ok(v) ? v : def
    } catch (err) {
      return def
    }
  }
  function writeSetting(key, v) {
    try { localStorage.setItem(key, String(v)) } catch (err) { /* voir readSetting */ }
  }

  // Un navigateur refuse de vibrer tant que la page n'a reçu aucun appui, et l'écrit dans la console : on s'abstient.
  // Rend false quand rien n'a vibré (sur iPhone, aucun navigateur ne vibre) : l'appelant montre alors autre chose.
  function buzz(ms) {
    const tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive
    if (!tapped || typeof navigator.vibrate !== 'function') return false
    try { return navigator.vibrate(ms) !== false } catch (err) { return false }
  }

  // Serveurs ICE de la manette, lus dans web/js/config.js (ICE_SERVERS) : adresses STUN seulement (§14.1, §14.4). Vide,
  // le lien direct ne s'ouvre qu'au même endroit, et aucune adresse publique ne part.
  // NOTE 2026-11 : le motif s'écrit stun[:] pour qu'aucune adresse STUN n'apparaisse hors de config.js (contrôle par grep).
  function iceList() {
    const conf = globalThis.ARCADIAN || {}
    const urls = []
    for (const server of Array.isArray(conf.ICE_SERVERS) ? conf.ICE_SERVERS : []) {
      for (const url of [].concat(server && server.urls)) {
        if (urls.length < ICE_URLS_MAX && typeof url === 'string' && /^stun[:]\S+$/i.test(url)) urls.push(url)
      }
    }
    return urls.map((url) => ({ urls: url }))
  }

  // 2026-12 (§14.6) : navigateur d'une app (Chrome, Edge ou Firefox d'iPhone, Google, Facebook, Instagram, Line) ou vue
  // web iOS sans Safari. Sur iPhone, une app ne joint le réseau local qu'avec son autorisation « Réseau local » : un
  // échec du lien y vient le plus souvent de là. Rend le repère trouvé (montré par &net=1), ou '' pour un navigateur.
  function appBrowser() {
    const ua = String((globalThis.navigator && navigator.userAgent) || '')
    const app = /CriOS|EdgiOS|FxiOS|GSA\/|FBAN|FBAV|Instagram|Line\//.exec(ua)
    if (app) return app[0].replace('/', '')
    return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua) ? 'vue web iOS' : ''
  }

  /* Émetteur d'entrées : un envoi à chaque changement, borné en débit, puis une répétition toutes les 250 ms
     tant que l'entrée n'est pas neutre (le relais et l'hôte s'en servent pour détecter une manette muette).
     PROTOCOL §4 et §14.3 (v1.5) : chaque émission, répétition comprise, porte son numéro n (1 au chargement de la page,
     puis +1), grâce auquel l'hôte garde la première des deux copies quand le lien direct double le relais.
     send(s, n) reçoit [x, y, mask] et ce numéro.
     fast(x, y, mask), facultatif : sous-position du lien direct (§14.3 règle 5), appelée dans le gestionnaire pour un
     mouvement non urgent ; elle ne touche ni sent, ni sentKey, ni seq, et rend true si la position est partie. */
  function createSender(send, fast) {
    const input = { x: 0, y: 0, mask: 0 }
    const sent = { x: 0, y: 0, mask: 0 }
    let live = false
    let sentKey = NEUTRAL
    let lastSendAt = -Infinity
    let seq = 0
    let flushTimer = 0
    let flushFrame = 0
    let flushUrgent = false
    let repeatTimer = 0
    let againTimer = 0
    // Dernière sous-position partie sur le canal depuis la dernière émission numérotée (null : aucune).
    let subKey = null
    const recent = [] // horodatages des envois de la dernière seconde

    const keyOf = () => input.x + ',' + input.y + ',' + input.mask
    // Une émission numérotée est due si l'entrée diffère de la dernière numérotée (règle de la v1.5), ou si l'hôte
    // tient une sous-position qui n'est plus l'entrée : pouce revenu sur la position numérotée, ou sous-position
    // refusée par l'écart de 4 ms. Canal fermé ou ancien hôte : subKey reste null, seule la règle de la v1.5 joue.
    const stale = () => keyOf() !== sentKey || (subKey !== null && keyOf() !== subKey)
    const used = (now) => {
      while (recent.length && now - recent[0] >= 1000) recent.shift()
      return recent.length
    }

    function cancelFlush() {
      clearTimeout(flushTimer)
      if (flushFrame) cancelAnimationFrame(flushFrame)
      flushTimer = 0
      flushFrame = 0
      flushUrgent = false
    }

    function transmit() {
      lastSendAt = Date.now()
      recent.push(lastSendAt)
      // Le nouveau numéro porte l'entrée entière : l'hôte n'a plus de sous-position à corriger.
      subKey = null
      send([input.x, input.y, input.mask], ++seq)
    }

    function emit() {
      cancelFlush()
      clearTimeout(repeatTimer)
      clearTimeout(againTimer)
      repeatTimer = 0
      againTimer = 0
      if (!live) return
      const released = sentKey !== NEUTRAL
      sentKey = keyOf()
      Object.assign(sent, input)
      transmit()
      if (sentKey !== NEUTRAL) repeatTimer = setTimeout(emit, REPEAT_MS)
      else if (released) againTimer = setTimeout(sayNeutralAgain, NEUTRAL_AGAIN_MS)
    }

    // Le neutre redit une fois (nouveau numéro) ; il part même après stop, tant que le relais est joint.
    function sayNeutralAgain() {
      againTimer = 0
      if (sentKey === NEUTRAL && keyOf() === NEUTRAL) transmit()
    }

    // NOTE 2026-11 : un appui (urgent) part dans le gestionnaire d'événement, jamais par minuteur. Chrome suspend
    // les minuteurs ~100 ms après chaque touchstart : mesuré, un bouton différé de 10 ms partait 110 ms plus tard.
    // Seuls les mouvements du joystick sont espacés ; leur dernière position part à l'image suivante. Un urgent
    // n'attend que si 100 envois sont déjà partis dans la seconde, ce qu'aucun pouce n'atteint (80 au plus pour le joystick).
    function plan(urgent, framed) {
      const now = Date.now()
      const count = used(now)
      const limit = urgent ? MAX_SENDS_PER_SECOND : MOVES_PER_SECOND
      // À l'image suivante, 4 ms de battement : une image de 60 Hz tombe parfois un rien avant les 16 ms.
      let wait = urgent ? 0 : lastSendAt + MOVE_GAP_MS - (framed ? 4 : 0) - now
      if (count >= limit) wait = Math.max(wait, recent[count - limit] + 1000 - now)
      if (wait <= 0) return emit()
      if (urgent) flushUrgent = true
      if (flushTimer || flushFrame) return
      if (wait < FRAME_MS && typeof requestAnimationFrame === 'function') flushFrame = requestAnimationFrame(flush)
      else flushTimer = setTimeout(flush, wait)
    }

    function flush() {
      const urgent = flushUrgent
      flushTimer = 0
      flushFrame = 0
      flushUrgent = false
      if (live && stale()) plan(urgent, true)
    }

    // Coupure réseau : on se tait sans rien relâcher, le pouce est peut-être toujours posé.
    function pause() {
      cancelFlush()
      clearTimeout(repeatTimer)
      clearTimeout(againTimer)
      repeatTimer = 0
      againTimer = 0
      live = false
      subKey = null
    }

    return {
      // Un bouton, un relâchement ou un changement franc du joystick (sens inversé, sortie de la zone morte, saut de
      // plus de 25 sur un axe, comparés à ce qui est parti) part tout de suite ; les autres positions analogiques sont espacées.
      set(x, y, mask, analog) {
        const urgent = !analog || mask !== sent.mask || Math.sign(x) !== Math.sign(sent.x) || Math.sign(y) !== Math.sign(sent.y) ||
          Math.abs(x - sent.x) > SHARP_STEP || Math.abs(y - sent.y) > SHARP_STEP
        input.x = x
        input.y = y
        input.mask = mask
        // NOTE 2026-11 (§14.3 règle 5) : une position non urgente part aussi tout de suite sur le canal, dans le
        // gestionnaire, sans minuteur ni requestAnimationFrame : c'est le gain du joystick. L'émission numérotée qui suit
        // garde la cadence de la v1.5 (16 ms, 80 par seconde) et part toujours par les deux chemins.
        if (live && !urgent && fast && fast(x, y, mask) === true) subKey = keyOf()
        if (live && stale()) plan(urgent, false)
      },
      // Le canal vient de (re)devenir utilisable : on redit l'état réel, neutre compris.
      // NOTE 2026-11 : au retour d'une coupure, ni le relais ni l'hôte ne remettent ce joueur au neutre, et le noyau
      // reprend la dernière entrée reçue. Un pouce levé pendant la coupure laissait le personnage courir sans fin :
      // le neutre part donc lui aussi (une émission de plus à chaque reprise, sans répétition).
      resume() {
        live = true
        sentKey = NEUTRAL
        subKey = null
        Object.assign(sent, { x: 0, y: 0, mask: 0 })
        plan(true, false)
      },
      pause,
      // Fin de manche ou onglet caché : on relâche tout, et on le dit (puis le redit) tant que le canal est ouvert.
      stop(linkUp) {
        input.x = 0; input.y = 0; input.mask = 0
        if (live && linkUp && sentKey !== NEUTRAL) emit()
        cancelFlush()
        clearTimeout(repeatTimer)
        repeatTimer = 0
        live = false
        sentKey = NEUTRAL
        subKey = null
        Object.assign(sent, input)
      },
    }
  }

  // Commandes tactiles (sdk/controller/pad.js) branchées sur l'émetteur : l'état { x, y, a, b, c, d } devient [x, y, mask].
  // Désactivées, elles relâchent tout une fois puis ignorent les doigts : c'est ainsi que rien ne part hors de son tour.
  // labels : légendes de la fiche (§15.5), visibles au début de la manche seulement (data-legend, controller.css).
  // v1.8 (§18.7) : dirStyle, joystick ou boutons choisis par le joueur ; seul le joystick d'un jeu stick reste analogique
  // (pad.analog), une croix pilotée au joystick n'envoyant que des valeurs franches.
  // sens (v1.10, Q1-18) : facteur de 0,5 à 1,5 de la course du joystick, réglé par le joueur (arcadian.sens).
  function createDeck(host, controls, sender, labels, dirStyle, sens) {
    const pads = globalThis.ArcadianPad
    const layout = pads.LAYOUTS[controls]
    const analog = typeof pads.analog === 'function' ? pads.analog(controls, dirStyle) : layout.dir === 'stick'
    const opts = {}
    if (labels) opts.labels = labels
    if (dirStyle) opts.dirStyle = dirStyle
    if (sens) opts.sens = sens
    const pad = pads.mount(host, controls, (input) => {
      let mask = 0
      for (const name in KEY_BITS) if (input[name]) mask |= KEY_BITS[name]
      sender.set(input.x, input.y, mask, analog)
    }, opts)
    // Croix ou joystick d'un côté, boutons de l'autre : il faut les deux pouces, donc le téléphone couché.
    // Un ancien pad.js n'a pas setSens : le réglage vaudra aux commandes suivantes.
    const setSens = typeof pad.setSens === 'function' ? pad.setSens : () => {}
    return { wide: Boolean(layout.dir && layout.keys), setEnabled: pad.setEnabled, destroy: pad.destroy, setSens }
  }

  /* Écran privé (PROTOCOL §9.2) : l'image est un texte opaque que seul le noyau sait redessiner (paintPhone).
     Le panneau n'existe que tant que l'image n'est pas vide ; une image que le noyau refuse le cache aussi,
     plutôt que de laisser une image fausse ou de casser la manette. */
  function createPhoneScreen(box, canvas) {
    const kernel = globalThis.ArcadianKernel
    const usable = Boolean(kernel && kernel.PHONE && typeof kernel.paintPhone === 'function' && kernel.CanvasSurface)
    let surface = null
    let last = ''
    // Rendu plat (§17.1) : jeu qui déclare render: 'flat' (info.flat). Sa surface vient de surfaceFor du noyau ;
    // un noyau d'avant la v1.7 n'en a pas et garde la surface pixel, où l'image d'un jeu plat est refusée.
    let flat = false
    let made = ''
    let observer = null

    /* NOTE 2026-11 (§17.1, reprise 42) : une surface écoute resize sur la page. Remplacée sans destroy(), elle garderait
       son écouteur et redimensionnerait encore le canvas que la suivante reprend (soirée : jeu pixel puis jeu plat).
       Noyau sans destroy() : on retire l'écouteur qu'elle expose (fit) ; une surface qui n'a ni l'un ni l'autre est lâchée. */
    function dropSurface(old) {
      if (!old) return
      old.onfit = null
      try {
        if (typeof old.destroy === 'function') old.destroy()
        else if (typeof old.fit === 'function') globalThis.removeEventListener('resize', old.fit)
      } catch (err) { /* surface déjà démontée */ }
    }

    function makeSurface() {
      const want = flat ? 'flat' : 'pixel'
      if (surface && made === want) return
      made = want
      dropSurface(surface)
      surface = null
      const { W, H } = kernel.PHONE
      // Un jeu pixel garde exactement la surface d'avant, sans passer par surfaceFor.
      if (!flat) surface = kernel.CanvasSurface(canvas, W, H)
      else if (typeof kernel.surfaceFor === 'function') surface = kernel.surfaceFor({ render: 'flat' }, canvas, W, H)
      else surface = typeof kernel.FlatCanvasSurface === 'function' ? kernel.FlatCanvasSurface(canvas, W, H) : kernel.CanvasSurface(canvas, W, H)
      // NOTE 2026-11 (§17.1) : une surface plate refait la mémoire de son canvas à chaque redimensionnement (fenêtre ou
      //   cadre), ce qui l'efface, puis rappelle onfit : l'image gardée se redessine, sans attendre que le jeu en change.
      const mine = surface
      mine.onfit = () => {
        if (surface !== mine || !last) return
        try { kernel.paintPhone(mine, last) } catch (err) { /* image refusée : la suivante la remplace */ }
      }
      // La surface se cale sur son cadre, qui change de taille sans que la fenêtre bouge (miroir ouvert, panneau qui apparaît).
      if (!observer && typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(() => { if (surface && typeof surface.fit === 'function') surface.fit() })
        observer.observe(box)
      }
    }

    function draw(pic) {
      try { makeSurface() } catch (err) { return false }
      // paintPhone rend false pour une image illisible ; une exception (noyau en cours de mise à jour) vaut un refus.
      try {
        return kernel.paintPhone(surface, pic) === true
      } catch (err) {
        return false
      }
    }

    return {
      show(pic) {
        const text = typeof pic === 'string' ? pic : ''
        const ok = usable && text !== '' && text.length <= kernel.PHONE.MAX_CHARS && (text === last || draw(text))
        last = ok ? text : ''
        box.classList.toggle('is-on', ok)
      },
      clear() {
        last = ''
        box.classList.remove('is-on')
      },
      // Jeu qui change de rendu : la surface se refait à la prochaine image, qui se redessine en entier.
      setFlat(on) {
        if (flat === Boolean(on)) return
        flat = Boolean(on)
        last = ''
      },
    }
  }

  /* Sauvegarde du joueur (PROTOCOL §17.5) : le joueur se reconnaît par son compte Google, à part du compte Arcadian des
     créateurs et de ses crédits. NOTE 2026-11 : ces appels ne passent pas par ArcadianAPI.get, qui joint le jeton de
     session du site et l'efface sur un 401 ; le jeton du joueur n'est jamais pris pour une session, ni l'inverse.
     Gardé sous arcadian.player : { token, name, exp }, exp en millisecondes (comparé à Date.now()). */
  const PLAYER_KEY = 'arcadian.player'
  const PLAYER_DAYS = 180
  const PLAYER_NAME_MAX = 24
  const SAVE_BYTES = 2048
  const SAVE_RETRY_MS = 2000
  const API_TIMEOUT_MS = 15000
  const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client'

  // Ce que la manette envoie au relais (`sav`) : un objet simple de 2 048 octets au plus, sinon {}.
  function saveToSend(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    let text = ''
    try { text = JSON.stringify(data) } catch (err) { return {} }
    const bytes = typeof TextEncoder === 'function' ? new TextEncoder().encode(text).length : text.length * 3
    return bytes <= SAVE_BYTES ? data : {}
  }

  function createPlayer() {
    let memo = null
    let gisPromise = null
    let onCredential = null

    function apiUrl(path) {
      const api = globalThis.ArcadianAPI
      if (api && typeof api.url === 'function') return api.url(path)
      const conf = globalThis.ARCADIAN || {}
      return String(conf.API_URL || '').replace(/\/+$/, '') + '/api' + path
    }

    // Fin de validité lue dans le jeton lui-même ; illisible, les 180 jours du serveur.
    function expOf(token) {
      try {
        const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
        const exp = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).exp
        if (Number.isFinite(exp)) return exp * 1000
      } catch (err) { /* jeton opaque */ }
      return Date.now() + PLAYER_DAYS * 86400000
    }

    // Stockage refusé (navigation privée stricte) : le jeton vit le temps de la page, comme la place (store).
    function read() {
      let raw = memo
      try {
        const kept = localStorage.getItem(PLAYER_KEY)
        if (kept != null) raw = kept
      } catch (err) { /* voir ci-dessus */ }
      try {
        const p = raw ? JSON.parse(raw) : null
        if (p && typeof p.token === 'string' && p.token && Number(p.exp) > Date.now()) {
          return { token: p.token, name: String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, PLAYER_NAME_MAX), exp: Number(p.exp) }
        }
      } catch (err) { /* valeur illisible : comme absente */ }
      return null
    }

    function write(value) {
      memo = value ? JSON.stringify(value) : null
      try {
        if (memo) localStorage.setItem(PLAYER_KEY, memo)
        else localStorage.removeItem(PLAYER_KEY)
      } catch (err) { /* voir read */ }
    }

    // Rend { status, data } ; status 0 sans réponse (réseau coupé, délai dépassé).
    async function call(method, path, body, token) {
      const headers = { Accept: 'application/json' }
      if (token) headers.Authorization = 'Bearer ' + token
      const init = { method, headers }
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json'
        init.body = JSON.stringify(body)
      }
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null
      const timer = ctrl ? setTimeout(() => ctrl.abort(), API_TIMEOUT_MS) : 0
      if (ctrl) init.signal = ctrl.signal
      try {
        const res = await fetch(apiUrl(path), init)
        let data = null
        try { data = await res.json() } catch (err) { data = null }
        return { status: res.status, data }
      } catch (err) {
        return { status: 0, data: null }
      } finally {
        clearTimeout(timer)
      }
    }

    // Google ou développement : le serveur rend { token, player: { id, name } }.
    async function signIn(path, body) {
      const { status, data } = await call('POST', path, body)
      const token = data && typeof data.token === 'string' ? data.token : ''
      if (status < 200 || status > 299 || !token) return { ok: false, status }
      const name = data.player && typeof data.player.name === 'string' ? data.player.name : ''
      write({ token, name, exp: expOf(token) })
      return { ok: true, status }
    }

    // Identifiant public lu dans web/js/config.js, comme la page de connexion (login.js) ; vide en local, où Google
    // refuse ces origines : pas de bouton Google, aucune requête chez lui.
    function googleId() {
      const conf = globalThis.ARCADIAN || {}
      return typeof conf.GOOGLE_CLIENT_ID === 'string' ? conf.GOOGLE_CLIENT_ID : ''
    }

    // Le script de Google ne se charge qu'au premier jeu qui garde une progression, pour un joueur pas connecté ;
    // sa politique CSP (web/.htaccess, bloc c.html) n'autorise que lui. Rend true quand le bouton peut se dessiner.
    function loadGoogle(callback) {
      onCredential = callback
      if (!googleId()) return Promise.resolve(false)
      if (!gisPromise) {
        gisPromise = new Promise((resolve) => {
          const script = document.createElement('script')
          script.src = GOOGLE_SCRIPT
          script.async = true
          script.onerror = () => resolve(false)
          script.onload = () => {
            const gis = globalThis.google && globalThis.google.accounts && globalThis.google.accounts.id
            if (!gis) return resolve(false)
            try {
              gis.initialize({
                client_id: googleId(), ux_mode: 'popup', context: 'signin',
                callback: (response) => { if (onCredential) onCredential(response && response.credential) },
              })
              resolve(true)
            } catch (err) {
              resolve(false)
            }
          }
          document.head.appendChild(script)
        })
      }
      return gisPromise
    }

    // Google borne la largeur du bouton entre 200 et 400 pixels et ne la recalcule pas ensuite.
    function renderGoogle(box) {
      const gis = globalThis.google && globalThis.google.accounts && globalThis.google.accounts.id
      if (!gis) return false
      const width = Math.max(200, Math.min(400, Math.floor(box.getBoundingClientRect().width) || 260))
      try {
        gis.renderButton(box, {
          type: 'standard', theme: 'filled_black', size: 'large', text: 'continue_with',
          shape: 'pill', logo_alignment: 'left', width, locale: 'fr',
        })
        return true
      } catch (err) {
        return false
      }
    }

    return {
      current: read,
      forget: () => write(null),
      signInGoogle: (credential) => signIn('/players/google', { credential }),
      signInDev: (name) => signIn('/players/dev', { name }),
      getSave: (slug, token) => call('GET', '/saves/' + encodeURIComponent(slug), undefined, token),
      putSave: (slug, data, token) => call('PUT', '/saves/' + encodeURIComponent(slug), { data }, token),
      // Effacement RGPD (v1.7) : le joueur et toutes ses sauvegardes, dans tous les jeux ; le mot fixe évite un effacement
      // par une requête forgée ou rejouée sans corps.
      erase: (token) => call('DELETE', '/players/me', { confirm: 'SUPPRIMER' }, token),
      // v1.14 (§23.7.2) : preuve de présence de 10 min, remise au relais sur la connexion du siège (who).
      presence: (token) => call('POST', '/screen/presence', {}, token),
      googleId, loadGoogle, renderGoogle,
    }
  }

  /* Miroir (PROTOCOL §9.3) : /v.html rejoue la manche dans une iframe ; la manette ne fait que passer les messages
     et ne lit jamais d (texte JSON dont le format appartient au noyau et à mirror.js). */
  function createMirror(box, relaySend) {
    let frame = null
    let ready = false
    let muted = true
    let lastNeedAt = 0
    // v1.8 (§18.5) : habillage du jeu choisi, posé sur la racine de v.html (même origine) à chaque chargement du cadre.
    let look = null
    // v1.11 (§22.12, 1) : étape bilan en cours ; redite à v.html dès qu'il est prêt, s'il s'ouvre pendant le ralenti.
    let replaying = false

    const post = (msg) => frame.contentWindow.postMessage(Object.assign({ arcv: 1 }, msg), location.origin)
    const dress = () => {
      try {
        const win = frame && frame.contentWindow
        if (win && win.document && win.document.documentElement) paintTheme(win.document.documentElement, look, win)
      } catch (err) { /* cadre déjà fermé ou d'une autre origine : il garde l'habillage d'Arcadian */ }
    }

    // Seule la page v.html ouverte ici a la parole : même origine, et la fenêtre de l'iframe courante.
    window.addEventListener('message', (e) => {
      const msg = e.data
      if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return
      if (!msg || typeof msg !== 'object' || msg.arcv !== 1) return
      if (msg.t === 'ready') {
        ready = true
        post({ t: 'mute', on: muted })
        if (replaying) post({ t: 'replay', on: true })
        relaySend({ t: 'view', on: true })
      } else if (msg.t === 'need' && Date.now() - lastNeedAt >= NEED_GAP_MS) {
        lastNeedAt = Date.now()
        relaySend({ t: 'need' })
      } else if (msg.t === 'state' && MIRROR_STATES.includes(msg.state)) {
        box.dataset.state = msg.state
      }
    })

    /*
     * v1.10 (Q1-9, PROTOCOL §21.2) : un navigateur ne laisse sonner un contexte audio qu'après un geste. Le geste a lieu
     * sur la manette, pas dans le cadre du miroir : chaque toucher (une fois par seconde au plus) lui dit de reprendre
     * son son, s'il n'est pas muet.
     */
    let wokeAt = 0
    document.addEventListener('pointerdown', () => {
      if (!frame || !ready || muted || Date.now() - wokeAt < 1000) return
      wokeAt = Date.now()
      post({ t: 'wake' })
    }, { passive: true, capture: true })

    return {
      isOpen: () => Boolean(frame),
      open(mute) {
        muted = mute
        if (frame) {
          if (ready) post({ t: 'mute', on: muted })
          return
        }
        frame = document.createElement('iframe')
        frame.className = 'pad-mirror__frame'
        frame.title = 'Le jeu, en miroir de l’écran commun'
        frame.src = MIRROR_PAGE
        frame.addEventListener('load', dress)
        box.dataset.state = 'wait'
        box.append(frame)
      },
      theme(th) {
        look = th
        if (frame) dress()
      },
      close() {
        if (!frame) return
        if (ready) relaySend({ t: 'view', on: false })
        frame.remove()
        frame = null
        ready = false
        delete box.dataset.state
      },
      replay(on) {
        if (on === replaying) return
        replaying = on
        if (frame && ready) post({ t: 'replay', on })
      },
      // Après une reconnexion, le relais a oublié que ce siège regarde : on le lui redit, l'hôte renvoie l'état.
      rejoin() { if (ready) relaySend({ t: 'view', on: true }) },
      // NOTE 2026-11 (§14.7) : une copie reçue par le canal 'mir' du lien direct porte via: 'dc'. v.html n'en lit que
      // les bandes : gardées en file en idle, jetées en failed et après un stop jusqu'à la bande suivante du relais
      // (dcGate) ; celle du relais part sans via, comme avant.
      feed(d, via) {
        if (!ready || typeof d !== 'string') return
        if (via === 'dc') post({ t: 'mir', d, via: 'dc' })
        else post({ t: 'mir', d })
      },
    }
  }

  /* Saisie (PROTOCOL §13.2, SPEC §17) : le jeu demande quelques mots ; un vrai champ du téléphone, son clavier, le
     compte des caractères et « Envoyer ». La réponse part au relais, jamais par le lien direct (elle doit traverser
     son filtre). Sans fermeture reçue, elle repart toutes les 2 s, trois fois au plus, puis le champ se rouvre.
     hooks : send(id, s), onOpen(), onClose(). */
  function createAsk(box, hooks) {
    const prompt = el('p', 'pad-ask__text')
    const field = el('input', 'input pad-ask__field')
    // Le clavier ne s'ouvre qu'au toucher du champ : un navigateur refuse de l'ouvrir sans geste, d'où la consigne.
    Object.assign(field, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'send', placeholder: 'TOUCHE ICI POUR ÉCRIRE' })
    field.setAttribute('autocapitalize', 'characters')
    field.setAttribute('autocorrect', 'off')
    field.setAttribute('aria-label', 'Ta réponse')
    const count = el('p', 'pad-ask__count')
    const go = el('button', 'btn btn--primary pad-ask__go', 'Envoyer')
    go.type = 'button'
    // NOTE 2026-11 (audit de sécurité, B10) : la question vient du jeu, donc de son auteur ; une phrase fixe de la
    // plateforme, hors de son texte, désamorce un jeu qui demanderait un mot de passe sous couvert de partie.
    const warn = el('p', 'pad-ask__warn', 'Ne tape jamais de mot de passe ici.')
    box.append(prompt, field, count, go, warn)
    box.setAttribute('role', 'dialog')
    let ask = null // { id, text, max } de la demande affichée
    let answer = ''
    let sending = false
    let tries = 0
    let resendTimer = 0
    let draft = null // { id, text, max, value } : demande refermée par une coupure, rouverte si l'hôte la redit

    // NOTE 2026-11 : le relais passe la réponse au filtre G1 du noyau et jette en silence ce qui en sort vide (emoji,
    // cyrillique, grec…) : le téléphone affichait « Envoyé », renvoyait trois fois pour rien, puis rouvrait le champ.
    // Même filtre ici, avant l'envoi ; sans noyau chargé, le relais reste seul juge.
    function cleaned() {
      const kernel = globalThis.ArcadianKernel
      const raw = field.value
      const s = kernel && typeof kernel.cleanText === 'function' ? String(kernel.cleanText(raw)) : raw
      return s.replace(/\s+/g, ' ').trim()
    }

    function render() {
      const s = cleaned()
      count.textContent = !s && field.value.trim() ? 'LETTRES ET CHIFFRES SEULEMENT' : field.value.length + ' / ' + ask.max
      field.readOnly = sending
      go.textContent = sending ? 'Envoyé' : 'Envoyer'
      go.disabled = sending || !s
      box.dataset.state = sending ? 'sent' : 'typing'
    }

    function resendLater() {
      clearTimeout(resendTimer)
      resendTimer = setTimeout(() => {
        if (!ask || !sending) return
        if (tries < ASK_RESENDS) {
          tries++
          hooks.send(ask.id, answer)
          resendLater()
        } else {
          sending = false
          render()
        }
      }, ASK_RESEND_MS)
    }

    function submit() {
      const s = cleaned()
      if (!ask || sending || !s) return
      answer = s
      sending = true
      tries = 0
      // Le clavier se replie : la réponse est partie, le joueur relève les yeux vers l'écran.
      field.blur()
      hooks.send(ask.id, answer)
      resendLater()
      render()
    }

    function reset() {
      clearTimeout(resendTimer)
      ask = null
      sending = false
      field.blur()
      field.value = ''
      box.classList.remove('is-on')
    }

    field.addEventListener('input', () => { if (ask) render() })
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit() } })
    go.addEventListener('click', submit)

    return {
      isOpen: () => Boolean(ask),
      // La même demande redite par l'hôte (retour d'une manette, PROTOCOL §13.2) ne touche ni au texte ni à l'envoi en cours.
      open(next) {
        if (ask && ask.id === next.id && ask.text === next.text && ask.max === next.max) return
        const was = Boolean(ask)
        const kept = draft && draft.id === next.id && draft.text === next.text && draft.max === next.max ? draft.value : ''
        draft = null
        reset()
        ask = next
        prompt.textContent = next.text
        prompt.hidden = !next.text
        field.maxLength = next.max
        field.value = kept
        box.classList.add('is-on')
        render()
        if (!was) hooks.onOpen()
      },
      // id nul : sortie de la manche, toute demande se retire, brouillon compris.
      // NOTE 2026-11 : la fermeture du même id efface aussi le brouillon. L'id repart de 1 à chaque manche : revenu
      // en manche 2, le joueur retrouvait dans la nouvelle demande 1 le texte tapé pour celle de la manche 1.
      close(id) {
        if (id == null || (draft && draft.id === id)) draft = null
        if (!ask || (id != null && id !== ask.id)) return
        reset()
        hooks.onClose()
      },
      // NOTE 2026-11 : retour après une coupure. La demande a pu se fermer pendant qu'on était absent (réponse
      // appliquée, téléphone verrouillé aussitôt) et l'hôte ne redit que celle encore ouverte : le panneau restait
      // ouvert, commandes cachées, jusqu'à la fin de la manche. Il se ferme donc ; ce qui était tapé revient si
      // l'hôte redit la même demande juste après.
      suspend() {
        if (!ask) return
        const kept = { id: ask.id, text: ask.text, max: ask.max, value: field.value }
        reset()
        draft = kept
        hooks.onClose()
      },
    }
  }

  // Icône au trait, à la couleur du texte : tracés fixes de ce fichier, jamais d'innerHTML.
  function icon(name, paths) {
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    svg.setAttribute('data-icon', name)
    for (const d of paths) {
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', d)
      svg.append(path)
    }
    return svg
  }

  // Couronne du chef de partie (§18, décision 2 du contrat) : pleine, à la couleur du texte qui l'entoure ; la classe
  // hidden de base.css la cache tant que setPre ne la montre pas, même sans règle de controller.css.
  function crown(className) {
    const svg = icon('crown', ['M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z', 'M5 20h14v2H5z'])
    svg.setAttribute('class', className + ' hidden')
    for (const [k, v] of [['width', '18'], ['height', '18'], ['fill', 'currentColor']]) svg.setAttribute(k, v)
    return svg
  }

  // Fanion d'un camp (v1.10, SPEC §14 et B6) : peint à la couleur du camp par controller.css (currentColor).
  function flag(className) {
    const svg = icon('flag', ['M5 3h2v19H5z', 'M7 4h12l-3 4.5 3 4.5H7z'])
    svg.setAttribute('class', className)
    for (const [k, v] of [['width', '18'], ['height', '18'], ['fill', 'currentColor']]) svg.setAttribute(k, v)
    return svg
  }

  function buildView(root) {
    const view = { root }
    const add = (parent, tag, className, text) => parent.appendChild(el(tag, className, text))

    const top = add(root, 'header', 'pad-top')
    // v1.8 (§18.5) : dans un jeu qui a son habillage, le titre du jeu à la place du nom d'Arcadian (applyTheme).
    view.logo = add(top, 'span', 'pad-top__logo', 'ARCADIAN')
    // Miroir (§9.3) : proposé seulement si l'hôte sait l'émettre ; en haut de l'écran, loin des pouces.
    // NOTE 2026-11 : demande du propriétaire, « ça sert à rien d'avoir un écran dupliqué sur téléphone, ou en tout
    // cas il faut qu'il soit masqué par défaut ». Le long libellé du bandeau devient une petite icône (œil pour
    // ouvrir, écran barré pour fermer) ; le libellé reste pour les lecteurs d'écran (aria-label, renderScreens).
    view.mirrorGo = add(top, 'button', 'pad-top__view')
    view.mirrorGo.type = 'button'
    view.mirrorGo.hidden = true
    view.mirrorGo.append(
      icon('show', ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z']),
      icon('hide', ['M3 5h18v12H3z', 'M9 21h6', 'M2 3l20 18']),
    )
    // v1.8 (§18.7) : outils du joueur, à droite du bandeau, loin des pouces. Joystick ou boutons, pour un jeu à direction
    // (icône de ce qu'on obtient en touchant, comme le miroir) ; sur un pliant déplié, « Une moitié » ou « Plein écran ».
    // NOTE 2026-11 : controller.css n'est pas de ce lot. Le groupe tient en trois propriétés posées ici ; la bascule prend
    // l'allure du bouton du miroir (.pad-top__view, sans sa marge automatique ni sa couleur de miroir ouvert), le pliant
    // celle d'un lien (.pad-link-btn). Classes pad-top__tools, __style et __fold, pour la feuille quand elle les prendra.
    view.tools = add(top, 'span', 'pad-top__tools')
    Object.assign(view.tools.style, { display: 'none', alignItems: 'center', marginLeft: 'auto' })
    view.styleGo = add(view.tools, 'button', 'pad-top__view pad-top__style')
    Object.assign(view.styleGo.style, { margin: '-6px 0', color: 'var(--muted)' })
    view.foldGo = add(view.tools, 'button', 'pad-link-btn pad-top__fold')
    view.foldGo.style.pointerEvents = 'auto'
    // Sur une moitié de pliant, le libellé cède la place à cette icône (controller.css) pour que le pseudo tienne.
    view.foldGo.append(icon('full', ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5']))
    view.foldText = add(view.foldGo, 'span', 'pad-top__fold-text')
    for (const b of [view.styleGo, view.foldGo]) Object.assign(b, { type: 'button', hidden: true })
    // v1.10 (Q1-18) : « ? » rouvre le but, la légende et les réglages de la manette ; rien ne part vers l'hôte.
    view.helpGo = add(top, 'button', 'pad-top__view pad-top__help', '?')
    Object.assign(view.helpGo, { type: 'button', hidden: true })
    view.helpGo.setAttribute('aria-label', 'Aide et réglages de la manette')
    // v1.14 (§23.5, backlog n° 12) : « Joueurs » (deux silhouettes), hors manche : grade, or, victoires et défaites.
    view.playersGo = add(top, 'button', 'pad-top__view pad-top__players')
    Object.assign(view.playersGo, { type: 'button', hidden: true, title: 'Joueurs' })
    view.playersGo.setAttribute('aria-label', 'Joueurs')
    view.playersGo.append(icon('players', ['M9 11a3 3 0 1 0 0-6a3 3 0 1 0 0 6z', 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6',
      'M16 11a2.5 2.5 0 1 0 0-5', 'M17 14c2.4.4 4 2.6 4 5.5']))
    // NOTE 2026-12 (perso, §28.12) : « Mon perso » (son perso sur une pastille à sa couleur), hors de l'étape Persos,
    //   quand on peut encore choisir : après l'étape, au podium, au banc. Visibilité posée par renderCastGo.
    view.castGo = add(top, 'button', 'pad-top__view pad-top__perso')
    Object.assign(view.castGo, { type: 'button', hidden: true, title: 'Mon perso' })
    view.castGo.setAttribute('aria-label', 'Mon perso')
    view.castGo.append(icon('perso', ['M12 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7z', 'M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7']))
    // v1.10 (Q1-17) : pause de la manche, au seul chef, en haut à côté du « ? », loin des pouces qui jouent.
    view.pauseGo = add(top, 'button', 'pad-top__view pad-top__pause')
    Object.assign(view.pauseGo, { type: 'button', hidden: true })
    view.pauseGo.setAttribute('aria-label', 'Mettre la partie en pause')
    view.pauseGo.append(icon('pause', ['M9 5v14', 'M15 5v14']))
    // Qui est qui (SPEC B6) : le pseudo à la couleur du joueur, précédé de sa photo s'il est connecté (§10.6).
    const who = add(top, 'span', 'pad-top__who')
    // Chef de partie (§18) : une couronne devant la photo et le pseudo, posée par setPre.
    view.whoCrown = who.appendChild(crown('pad-top__crown'))
    view.whoFace = add(who, 'img', 'pad-top__face')
    Object.assign(view.whoFace, { alt: '', hidden: true, decoding: 'async' })
    // v1.10 (Q1-3, B6) : numéro de place pid + 1, le même qu'au bandeau, au salon et au podium de l'écran.
    view.whoNum = add(who, 'span', 'pad-top__num')
    view.whoNum.hidden = true
    view.whoName = add(who, 'span', 'pad-top__name')
    // v1.10 : fanion de son camp après le pseudo, qui garde sa couleur (B6) ; le liseré est posé par controller.css.
    view.whoFlag = who.appendChild(flag('pad-top__flag hidden'))
    // v1.14 (§23.1, §23.3) : forme de son équipe (● ou ◆) à sa couleur, gardée pendant toute la partie (paintSeat).
    view.whoMark = add(who, 'span', 'pad-top__mark')
    view.whoMark.hidden = true
    // Pastille du lien : rouge clignotante si le relais est coupé, cerclée quand le lien direct est ouvert (§14).
    view.dot = add(who, 'span', 'pad-top__dot')

    /* v1.12 et v1.13 (§22.3, §22.4) : émotes et « Passer mon tour », hors manche seulement (data-social, renderSocial).
       Une bande à part sous le bandeau, en paysage une colonne à droite : aucune étape n'a à se refaire pour lui laisser
       sa place. Pas de .pad-key ici : les commandes de la manche restent les premières du document. */
    view.social = add(root, 'div', 'pad-social')
    view.social.setAttribute('role', 'group')
    view.social.setAttribute('aria-label', 'Réactions')
    // NOTE 2026-12 (audit 2.11.3, 9) : jamais « Passer mon tour », lu à côté de « Je passe » aux Mises.
    // NOTE 2026-12 (2.12.1, SPEC M17, PROTOCOL §26.2) : « Laisser ma place » ne disait pas pour combien de temps, et
    //   « tour » désigne le moment où un joueur joue : le bouton dit « Passer la prochaine manche » (les Mises disent
    //   désormais « Je ne mise pas »). Deux libellés : le long en portrait, le court dans la colonne de 72 px du paysage,
    //   où « prochaine » se serait coupé au milieu du mot ; controller.css montre l'un ou l'autre.
    view.skip = add(view.social, 'button', 'pad-social__skip')
    view.skipLong = add(view.skip, 'span', 'pad-social__skip-long')
    view.skipShort = add(view.skip, 'span', 'pad-social__skip-short')
    view.skip.type = 'button'
    view.skip.hidden = true
    view.emotes = EMOTE_NAMES.map((name, i) => {
      const b = add(view.social, 'button', 'pad-social__emote')
      b.type = 'button'
      b.dataset.emote = String(i)
      b.setAttribute('aria-label', name)
      b.title = name
      // Image du jeu (art emote:<v>) par-dessus le pictogramme de l'écran, qui reste si elle manque.
      const sdkImg = add(b, 'img', 'pad-social__icon')
      Object.assign(sdkImg, { alt: '', decoding: 'async', src: EMOTE_SVG + i })
      const art = add(b, 'img', 'pad-social__art hidden')
      Object.assign(art, { alt: '', hidden: true, decoding: 'async' })
      return { b, art }
    })

    const join = add(root, 'section', 'pad-screen pad-join')
    view.join = join
    // v1.9 : adresse du QR avec g=<slug> d'un jeu officiel : sa couverture et son titre au-dessus du formulaire.
    // NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F1) : la couverture arrivait 1 à 3 s après l'ouverture et poussait le
    //   prénom de 188 px sous le doigt (clavier jamais ouvert sur un Pixel). Sa boîte, de taille figée, est posée dès le
    //   premier rendu (reserveJoin) ; seule l'image s'y fond à son arrivée, sans rien déplacer.
    view.joinArt = add(join, 'div', 'pad-join__art hidden')
    view.joinArt.hidden = true
    view.joinCover = add(view.joinArt, 'img', 'pad-join__cover')
    Object.assign(view.joinCover, { alt: '', decoding: 'async' })
    view.joinGame = add(join, 'p', 'pad-join__game hidden')
    view.joinGame.hidden = true
    add(join, 'h1', 'pad-title', 'Rejoindre la partie')
    add(join, 'label', 'pad-label', 'Code de la salle').htmlFor = 'pad-code'
    const code = add(join, 'div', 'pad-code')
    view.cells = []
    for (let i = 0; i < CODE_LENGTH; i++) view.cells.push(add(code, 'span', 'pad-code__cell'))
    view.code = add(code, 'input', 'pad-code__input')
    Object.assign(view.code, { id: 'pad-code', type: 'text', inputMode: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next' })
    view.code.setAttribute('autocapitalize', 'characters')
    view.code.setAttribute('autocorrect', 'off')
    add(join, 'label', 'pad-label', 'Ton prénom').htmlFor = 'pad-name'
    view.name = add(join, 'input', 'input pad-name')
    Object.assign(view.name, { id: 'pad-name', type: 'text', maxLength: NAME_MAX, autocomplete: 'nickname', spellcheck: false, enterKeyHint: 'go', placeholder: 'PRÉNOM' })
    view.name.setAttribute('autocapitalize', 'characters')
    view.name.setAttribute('autocorrect', 'off')
    view.notice = add(join, 'p', 'notice notice--error hidden')
    view.notice.setAttribute('role', 'alert')
    view.go = add(join, 'button', 'btn btn--primary pad-go', 'Rejoindre')
    view.go.type = 'button'
    // NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F6) : sous le bouton, jamais au-dessus des champs : rien ne bouge.
    view.inApp = add(join, 'p', 'pad-join__inapp hidden', 'Si le clavier ne s’ouvre pas, ouvre cette page dans Chrome ou Safari (menu ⋮, puis « Ouvrir dans le navigateur »).')
    view.inApp.hidden = true

    const wait = add(root, 'section', 'pad-screen pad-wait')
    view.waitLabel = add(wait, 'p', 'pad-wait__label')
    view.waitColor = add(wait, 'p', 'pad-wait__color')
    view.waitName = add(wait, 'p', 'pad-wait__name')
    view.waitNum = add(wait, 'p', 'pad-wait__num')
    view.waitNum.hidden = true
    // Soirée (§12.4) : la même attente dit aussi « l'hôte choisit le jeu » et, au banc, un texte selon la phase (renderWait).
    view.waitInfo = add(wait, 'p', 'pad-wait__info')
    view.waitGame = add(wait, 'p', 'pad-wait__game')
    // Rappels de l'arrivée (§15.5), qui tournent tant que l'hôte choisit le jeu.
    view.waitTip = add(wait, 'p', 'pad-wait__tip')
    // Lien direct (§14) : état du chemin des entrées et conseil Wi-Fi, lus hors manche seulement (renderDirect).
    view.waitNet = add(wait, 'p', 'pad-wait__net')
    view.waitNet.hidden = true

    const play = add(root, 'section', 'pad-screen pad-play')
    // Bandeau du tour par tour : au-dessus des commandes, jamais par-dessus, il ne cache rien au pouce.
    view.tour = add(play, 'div', 'pad-tour')
    view.tour.setAttribute('role', 'status')
    view.tourLabel = add(view.tour, 'span', 'pad-tour__label')
    view.tourName = add(view.tour, 'span', 'pad-tour__name')
    view.tourClock = add(view.tour, 'span', 'pad-tour__clock')
    // v1.7 : sens du tour d'une manche en ordre tiré (setTourDir), flèche lisible d'un coup d'œil.
    view.tourDir = add(view.tour, 'span', 'pad-tour__dir')
    view.tourDir.setAttribute('role', 'img')
    // Écran privé (§9.2) et miroir (§9.3) : au-dessus des commandes en portrait, entre elles en paysage.
    view.screens = add(play, 'div', 'pad-view')
    view.phone = add(view.screens, 'div', 'pad-phone')
    view.phone.setAttribute('role', 'img')
    view.phone.setAttribute('aria-label', 'Ton écran privé')
    view.phoneCanvas = add(view.phone, 'canvas', 'pad-phone__canvas')
    view.mirror = add(view.screens, 'div', 'pad-mirror')
    view.deck = add(play, 'div', 'pad-deck')
    // Saisie (§13.2) : par-dessus les commandes, qui restent désactivées tant qu'elle est ouverte.
    view.ask = add(play, 'div', 'pad-ask')
    // Siège en attente pendant une manche (§12.4, §12.5) : à la place des commandes, et le miroir reste visible au-dessus.
    view.bench = add(play, 'div', 'pad-bench')
    add(view.bench, 'p', 'pad-bench__info', 'Tu joues la prochaine manche')
    view.benchGame = add(view.bench, 'p', 'pad-bench__game')
    // v1.13 (§22.4) : temps qui reste au plafond de la manche, décompté par la manette (renderLeft).
    view.benchLeft = add(view.bench, 'p', 'pad-bench__left')
    view.benchLeft.setAttribute('role', 'timer')
    // Rappel des légendes et essai local pendant que les autres jouent (§15.5) : seulement avec la fiche du jeu.
    view.benchKeys = add(view.bench, 'p', 'pad-bench__keys')
    view.benchTry = add(view.bench, 'button', 'btn pad-bench__try', 'Essayer la manette')
    view.benchTry.type = 'button'

    // Fiche, essai et prêt (§15.5), après la manche dans la page : les commandes de la manche restent les premières
    // .pad-key du document. data-brief sur .pad : 'card' (fiche), 'short' (fiche abrégée) ou 'try' (essai).
    const brief = add(root, 'section', 'pad-screen pad-brief')
    view.briefBox = brief
    const card = add(brief, 'div', 'pad-card')
    view.cardTitle = add(card, 'h1', 'pad-card__title')
    // v1.9 : illustration de l'étape (couverture à l'accueil, image du mode choisi aux Prêts), tirée de `art`.
    view.cardArt = add(card, 'img', 'pad-card__art hidden')
    Object.assign(view.cardArt, { alt: '', hidden: true, decoding: 'async' })
    // Avant-partie (§18) : sous le titre, pour défiler avec la fiche sur un petit écran. Étape, couronne et phrase de
    // qui choisit, puis le corps de l'étape (renderPre). « Suivant » et « Retour » du chef sont des enfants directs de
    // la fiche, pour en prendre la largeur et la hauteur de bouton (.pad-card .btn) sans règle nouvelle.
    view.pre = add(card, 'div', 'pad-pre hidden')
    view.pre.setAttribute('role', 'group')
    view.pre.setAttribute('aria-label', 'Avant la partie')
    view.preStep = add(view.pre, 'p', 'pad-pre__step')
    // v1.14 (§23.2, backlog n° 7 et 42) : une pastille par étape ; chez le chef, une étape passée (jusqu'à la plus avancée
    //   déjà atteinte) ramène toute la salle (pick jump) ; chez tous, la pastille de l'étape en cours l'explique (§23.6).
    view.preCrumbs = add(view.pre, 'div', 'pad-pre__crumbs')
    view.preCrumbs.setAttribute('role', 'group')
    view.preCrumbs.hidden = true
    const preHead = add(view.pre, 'p', 'pad-pre__head')
    view.preCrown = preHead.appendChild(crown('pad-pre__crown'))
    view.preLead = add(preHead, 'span', 'pad-pre__lead')
    // 2.11.3 (audit 19) : accueil d'un joueur arrivé après l'étape Accueil, le temps de l'étape où il arrive.
    view.preHello = add(view.pre, 'p', 'pad-pre__hello hidden')
    // v1.14 (§23.4) : « LÉA a changé les règles : vérifie, puis « Je suis prêt ». », 6 s (noteRules).
    view.preRules = add(view.pre, 'p', 'pad-pre__rules hidden')
    view.preRules.setAttribute('role', 'status')
    view.preBody = add(view.pre, 'div', 'pad-pre__body')
    // v1.14 (§23.3, n° 23) : pourquoi « Suivant » ou « Lancer la partie » est grisé, sous le corps, près du pouce.
    view.preWhy = add(view.pre, 'p', 'pad-pre__hint pad-pre__why')
    view.preWhy.hidden = true
    // Mode choisi à l'écran (§17.2) : « Mode : Duel » ; vide pour un jeu sans modes.
    view.cardVariant = add(card, 'p', 'pad-card__variant')
    view.cardTagline = add(card, 'p', 'pad-card__tagline')
    view.cardScenes = add(card, 'div', 'pad-card__scenes')
    view.cardScenes.setAttribute('aria-hidden', 'true')
    view.cardAim = add(card, 'p', 'pad-card__aim')
    add(view.cardAim, 'span', 'pad-card__lead', 'Le but : ')
    view.cardAimText = add(view.cardAim, 'span', '')
    view.cardFacts = add(card, 'p', 'pad-card__facts')
    view.cardChips = add(card, 'ul', 'pad-card__chips')
    view.cardTips = add(card, 'ul', 'pad-card__tips')
    // NOTE 2026-12 (clavier, §29.7) : touches de l'écran distant ouvert, sur la fiche entière seulement (renderBrief).
    view.cardKeys = add(card, 'div', 'pad-card__keys')
    view.cardKeys.hidden = true
    // Sauvegarde du joueur (§17.5) : seulement pour un jeu qui déclare save, et sur la fiche entière (renderSave).
    view.save = add(card, 'div', 'pad-save')
    view.save.hidden = true
    add(view.save, 'p', 'pad-save__title', 'Ta progression dans ce jeu')
    // Connecté : le prénom donné par Google, puis de quoi se déconnecter.
    view.saveOn = add(view.save, 'div', 'pad-save__on')
    view.saveName = add(view.saveOn, 'p', 'pad-save__name')
    view.saveHow = add(view.saveOn, 'p', 'pad-save__how')
    // NOTE 2026-12 (audit 2.11.3, 23) : pendant l'avant-partie, « Se déconnecter » et « Effacer mes sauvegardes » se
    //   replient derrière « Gérer mon compte » (foldSave) : un geste destructif n'est plus sur le chemin de « Suivant ».
    view.saveMore = add(view.saveOn, 'button', 'pad-link-btn pad-save__more', 'Gérer mon compte')
    view.saveMore.type = 'button'
    view.saveOut = add(view.saveOn, 'button', 'pad-link-btn', 'Se déconnecter')
    // Effacement (RGPD) : un lien discret, puis une confirmation qui dit que c'est définitif et pour tous les jeux.
    view.saveErase = add(view.saveOn, 'button', 'pad-link-btn pad-save__erase', 'Effacer mes sauvegardes')
    view.saveConfirm = add(view.saveOn, 'div', 'pad-save__confirm')
    add(view.saveConfirm, 'p', 'pad-save__how', 'Effacer ta progression dans tous les jeux ? C’est définitif.')
    view.saveEraseYes = add(view.saveConfirm, 'button', 'btn pad-save__yes', 'Tout effacer')
    view.saveEraseNo = add(view.saveConfirm, 'button', 'pad-link-btn', 'Annuler')
    for (const b of [view.saveErase, view.saveEraseYes, view.saveEraseNo]) b.type = 'button'
    // Pas connecté : le bouton que Google dessine lui-même, la connexion de développement en local, l'invité.
    view.saveOff = add(view.save, 'div', 'pad-save__off')
    view.saveLead = add(view.saveOff, 'p', 'pad-save__lead')
    view.saveGoogle = add(view.saveOff, 'div', 'pad-save__google')
    view.saveDev = add(view.saveOff, 'button', 'btn pad-save__dev', 'Connexion de développement')
    view.saveGuest = add(view.saveOff, 'button', 'pad-link-btn', 'Jouer en invité')
    // Invité : une ligne, et de quoi revenir sur ce choix.
    view.saveGuested = add(view.save, 'div', 'pad-save__guested')
    add(view.saveGuested, 'p', 'pad-save__how', 'Tu joues en invité : ta progression n’est pas gardée.')
    view.saveBack = add(view.saveGuested, 'button', 'pad-link-btn', 'Garder ma progression')
    view.saveMsg = add(view.save, 'p', 'pad-save__msg')
    view.saveMsg.setAttribute('role', 'status')
    for (const b of [view.saveOut, view.saveDev, view.saveGuest, view.saveBack]) b.type = 'button'
    view.cardAgain = add(card, 'p', 'pad-card__again', 'Prêt pour la suite ?')
    view.cardBench = add(card, 'p', 'pad-card__bench', BENCH_NEXT)
    view.cardReady = add(card, 'button', 'btn btn--primary pad-ready', 'Je suis prêt')
    view.cardTry = add(card, 'button', 'btn btn--primary pad-card__try', 'Essayer la manette')
    view.cardNot = add(card, 'button', 'pad-link-btn pad-not', 'Je ne suis plus prêt')
    for (const b of [view.cardReady, view.cardTry, view.cardNot]) b.type = 'button'
    // v1.9 (décision 2) : « Suivant » et « Retour » du chef en bas de la fiche, sous tout le reste, comme sur les maquettes
    // (pouce en bas de l'écran) ; toujours enfants directs de la fiche.
    view.preGo = add(card, 'button', 'btn btn--primary pad-pre__go hidden', 'Suivant')
    view.preBack = add(card, 'button', 'pad-link-btn pad-pre__back hidden', 'Retour')
    for (const b of [view.preGo, view.preBack]) b.type = 'button'
    // NOTE 2026-11 : dès qu'un jeu est choisi, la manette montre cette fiche et plus l'attente : sans cette seconde
    //   ligne, l'état du lien, le conseil Wi-Fi et le relevé &net=1 de l'essai réel ne se lisaient nulle part.
    view.briefNet = add(card, 'p', 'pad-wait__net')
    view.briefNet.hidden = true
    const trial = add(brief, 'div', 'pad-try')
    const bar = add(trial, 'div', 'pad-try__bar')
    view.tryText = add(bar, 'p', 'pad-try__text')
    view.tryReady = add(bar, 'button', 'btn btn--primary pad-ready', 'Je suis prêt')
    view.tryNot = add(bar, 'button', 'pad-link-btn pad-not', 'Je ne suis plus prêt')
    // NOTE 2026-12 (audit manette 17, puis audit 2.11.3, 8 et 34) : « Fermer l'essai », en contour : un « Retour » de plus
    //   se confondait avec celui du chef, qui ramène toute la salle à l'étape d'avant.
    view.tryBack = add(bar, 'button', 'btn pad-try__back', 'Fermer l’essai')
    // v1.8 (§18.7) : la même bascule que dans le bandeau, là où l'on essaie la manette (renderTools).
    view.tryStyle = add(bar, 'button', 'pad-link-btn pad-try__style')
    view.tryStyle.hidden = true
    for (const b of [view.tryReady, view.tryNot, view.tryBack, view.tryStyle]) b.type = 'button'
    // Jeu à écran privé : la place qu'il prendra pendant la manche, vide pendant l'essai.
    add(trial, 'div', 'pad-try__secret', 'Ici, ton écran secret')
    view.tryDeck = add(trial, 'div', 'pad-deck pad-try__deck')
    // v1.9 (décision 5) : feuille de valeurs du chef, posée en bas de l'écran par-dessus l'étape Réglages, pour un réglage
    // à choix ou à nombre ; un oui/non se bascule sur sa tuile, sans feuille. Fond qui la ferme au toucher.
    view.sheet = add(root, 'div', 'pad-sheet hidden')
    view.sheet.hidden = true
    view.sheetShade = add(view.sheet, 'div', 'pad-sheet__shade')
    const sheetBox = add(view.sheet, 'div', 'pad-sheet__box')
    sheetBox.setAttribute('role', 'dialog')
    sheetBox.setAttribute('aria-modal', 'true')
    view.sheetHead = add(sheetBox, 'div', 'pad-sheet__head')
    view.sheetArt = add(view.sheetHead, 'img', 'pad-sheet__art hidden')
    Object.assign(view.sheetArt, { alt: '', hidden: true, decoding: 'async' })
    view.sheetTitle = add(view.sheetHead, 'p', 'pad-sheet__title')
    view.sheetHint = add(sheetBox, 'p', 'pad-sheet__hint')
    view.sheetBody = add(sheetBox, 'div', 'pad-sheet__body')
    view.sheetClose = add(sheetBox, 'button', 'btn pad-sheet__close', 'Fermer')
    view.sheetClose.type = 'button'
    sheetBox.setAttribute('aria-label', 'Réglage')

    // Décompte : « 3, 2, 1 » depuis phase.data.seconds, « Prêt ? » sans chiffre (aperçu, ancien hôte).
    view.count = add(root, 'p', 'pad-count', 'Prêt ?')

    // Annonce du niveau (§11.2) : surcouche qui ne prend jamais le toucher, comme les messages du jeu.
    view.stage = add(root, 'div', 'pad-stage')
    view.stage.setAttribute('role', 'status')

    const over = add(root, 'section', 'pad-screen pad-over')
    // Coopération et survie (§11.2) : cachés tant que l'hôte ne les annonce pas, l'écran de fin reste alors le même.
    view.overOutcome = add(over, 'p', 'pad-over__outcome hidden')
    view.overRecord = add(over, 'p', 'pad-over__record hidden', 'NOUVEAU RECORD')
    view.overLabel = add(over, 'p', 'pad-over__label')
    view.overRank = add(over, 'p', 'pad-over__rank')
    // Titre de fin (§16.4) : caché tant que l'hôte n'en envoie pas, l'écran de fin reste alors celui d'avant.
    view.overAward = add(over, 'p', 'pad-over__award hidden')
    view.overScore = add(over, 'p', 'pad-over__score')
    // v1.9, jeu habillé à progression : avatar de la place, or et écart de la partie, grade (au lieu des « points »).
    view.overMe = add(over, 'div', 'pad-over__me hidden')
    view.overAvatar = add(view.overMe, 'img', 'pad-over__avatar hidden')
    Object.assign(view.overAvatar, { alt: '', hidden: true, decoding: 'async' })
    view.overGold = add(view.overMe, 'p', 'pad-over__gold')
    view.overDelta = add(view.overGold, 'span', 'pad-over__delta')
    view.overGrade = add(view.overMe, 'p', 'pad-over__grade')
    // Sauvegarde du joueur (§17.5) : « Progression enregistrée » après le PUT ; cachée sans { k: 'save' }.
    view.overSave = add(over, 'p', 'pad-over__save hidden')
    view.overSave.setAttribute('role', 'status')
    // v1.10 (Q1-18, REFERENTIEL 97) : le joueur relance lui-même l'enregistrement qui a échoué.
    view.overRetry = add(over, 'button', 'btn pad-over__retry hidden', 'Réessayer')
    view.overRetry.type = 'button'
    // Qui vient de jouer et passe au banc garde son résultat, avec la suite écrite dessous (§12.4).
    view.overNext = add(over, 'p', 'pad-over__info pad-over__next hidden', BENCH_NEXT)
    // Ligne « Ensuite » (§15.5) : à sa place la consigne d'avant quand l'hôte n'envoie pas de fiche.
    view.overThen = add(over, 'p', 'pad-over__info', 'Regarde l’écran pour la suite.')
    // Avant-partie (§18) : au podium, « Suivant » du chef vaut « Rejouer » et « Retour » le retour au salon (onPick de
    // shell.js), comme les boutons de l'écran ; montrés par renderPre au seul chef.
    view.overChef = add(over, 'div', 'pad-over__chef hidden')
    view.overReplay = add(view.overChef, 'button', 'btn btn--primary pad-over__replay', 'Rejouer')
    view.overChef.append(' ')
    view.overLobby = add(view.overChef, 'button', 'pad-link-btn pad-over__lobby', 'Retour au salon')
    for (const b of [view.overReplay, view.overLobby]) b.type = 'button'
    // v1.13 (§22.6) : tuiles que le chef vise au podium, dans l'ordre de aimTargets.
    view.overReplay.dataset.aim = 'rejouer'
    view.overLobby.dataset.aim = 'salon'

    const fail = add(root, 'section', 'pad-screen pad-fail')
    view.failTitle = add(fail, 'h1', 'pad-fail__title')
    view.failText = add(fail, 'p', 'pad-fail__text')
    view.failGo = add(fail, 'button', 'btn btn--primary', 'Rejoindre une partie')
    view.failGo.type = 'button'

    view.tell = add(root, 'div', 'pad-tell')
    view.tell.setAttribute('role', 'status')
    // v1.9 : icône de l'objet que nomme le message du jeu (art item:<id>), à gauche du texte.
    view.tellArt = add(view.tell, 'img', 'pad-tell__art hidden')
    view.tellArt.alt = ''
    view.tellText = add(view.tell, 'span', 'pad-tell__text')
    // Sur iPhone, aucune page ne peut forcer le paysage : la pastille dit aussi quoi faire si l'écran refuse de pivoter.
    const turnText = add(add(root, 'div', 'pad-turn'), 'span', 'pad-turn__text', 'Tourne ton téléphone')
    add(turnText, 'small', 'pad-turn__hint', 'Il ne pivote pas ? Retire le verrou de rotation.')
    // Soirée durable (PROTOCOL §12.6) : l'écran de l'hôte est parti un moment, la place est gardée et il revient seul.
    const away = add(root, 'div', 'pad-away')
    away.setAttribute('role', 'status')
    add(away, 'p', 'pad-away__title', 'L’écran revient…')
    add(away, 'p', 'pad-away__text', 'Ta place est gardée, tu n’as rien à refaire.')
    const dots = add(away, 'div', 'pad-away__dots')
    for (let i = 0; i < 3; i++) add(dots, 'span', 'pad-away__dot')
    // Au bout de 20 s (animation CSS, sans minuteur) : un écran ouvert dans un autre navigateur n'est pas la même soirée.
    add(away, 'p', 'pad-away__hint', 'Ça dure ? Scanne à nouveau le QR code de l’écran.')
    add(root, 'div', 'pad-link', 'Connexion perdue. Reconnexion…')
    buildQuality(root, view, add)
    return view
  }

  // v1.10 (PROTOCOL §21.5) : surcouches de la qualité de salon, posées à la racine et jamais sur les commandes.
  function buildQuality(root, view, add) {
    // Q1-12 : comment ce joueur a été éliminé, jusqu'au décompte de la manche suivante. Ne prend jamais le toucher.
    view.cause = add(root, 'div', 'pad-cause')
    view.cause.setAttribute('role', 'status')
    view.causeTitle = add(view.cause, 'p', 'pad-cause__title', 'Éliminé')
    view.causeText = add(view.cause, 'p', 'pad-cause__text')
    view.causeBy = add(view.cause, 'p', 'pad-cause__by')
    // NOTE 2026-12 (débordements de la manette, 1) : posée par-dessus la manche, la cause cachait le bandeau du tour et
    //   le haut de la croix dès la première vie perdue. Elle entre dans le flux, avec la ligne de l'équipe (v1.14,
    //   §23.3 : « Équipe 2 ◆ · avec toi : LÉA, TOM »), dans une tête qui prend la place du bandeau du tour dans la grille
    //   couchée (controller.css, .pad-play__head).
    view.playHead = el('div', 'pad-play__head')
    view.tour.before(view.playHead)
    view.teamLine = el('p', 'pad-team')
    view.teamLine.hidden = true
    view.playHead.append(view.cause, view.teamLine, view.tour)
    // Q1-18 : départ automatique annoncé quand tout le monde est prêt (data.pre.auto). NOTE 2026-12 (audit manette 8) :
    //   dans le panneau de l'étape, sous « qui choisit » ; posé par-dessus l'écran, il cachait le haut des Prêts.
    view.auto = view.pre.insertBefore(el('p', 'pad-auto'), view.preBody)
    view.auto.setAttribute('role', 'status')
    // Q1-18 : panneau du bouton « ? ». Il couvre les commandes, donc aucun doigt ne les touche tant qu'il est ouvert.
    view.help = add(root, 'div', 'pad-help')
    view.help.setAttribute('role', 'dialog')
    view.help.setAttribute('aria-modal', 'true')
    view.help.setAttribute('aria-label', 'Aide')
    const box = add(view.help, 'div', 'pad-help__box')
    view.helpTitle = add(box, 'p', 'pad-help__title')
    view.helpAim = add(box, 'p', 'pad-help__aim')
    // NOTE 2026-12 (clavier, §29.7) : bloc et non plus ligne : « Ce que tu peux faire », puis le clavier (renderHelpKeys).
    view.helpKeys = add(box, 'div', 'pad-help__keys')
    view.helpTips = add(box, 'ul', 'pad-help__tips')
    // NOTE 2026-12 (2.12.1, audit de clarté 6 et 22) : le barème (howto.points, « Caisse cassée : +1 ») et la légende des
    //   objets, tirée des illustrations item:<id> de l'index, comme la pause de l'écran : on ne sait pas ce que fait un
    //   bonus qu'on ne reconnaît pas. Rien de neuf à déclarer pour un jeu qui dessine déjà ses objets.
    view.helpPointsTitle = add(box, 'p', 'pad-help__label pad-help__rules-title', 'Points')
    view.helpPoints = add(box, 'ul', 'pad-help__tips pad-help__points')
    view.helpItemsTitle = add(box, 'p', 'pad-help__label pad-help__rules-title', 'Objets')
    view.helpItems = add(box, 'ul', 'pad-help__items')
    view.helpItems.setAttribute('aria-label', 'Objets du jeu')
    // NOTE 2026-12 (2.12.1, audit de clarté 84) : un message du jeu (astuce, bonus, malus) ne passe qu'une fois et
    //   s'efface ; ceux déjà reçus avec ce jeu se relisent ici, le plus récent en tête.
    view.helpTellsTitle = add(box, 'p', 'pad-help__label pad-help__rules-title', 'Messages déjà reçus')
    view.helpTells = add(box, 'ul', 'pad-help__tips pad-help__tells')
    // NOTE 2026-12 (2.12.1, audit de clarté 36, 84 et 15) : ce que le chef a réglé, rouvrable en pleine manche (« Poussée
    //   pour tous : Oui » et ce que ça change), au lieu d'une règle dite une fois à l'avant-partie (renderHelpRules).
    view.helpRulesTitle = add(box, 'p', 'pad-help__label pad-help__rules-title', 'Règles de cette partie')
    view.helpRules = add(box, 'ul', 'pad-help__tips pad-help__rules')
    view.helpSens = add(box, 'div', 'pad-help__row')
    add(view.helpSens, 'span', 'pad-help__label', 'Sensibilité du joystick')
    view.sensLess = add(view.helpSens, 'button', 'btn pad-help__step', '−')
    view.sensValue = add(view.helpSens, 'span', 'pad-help__value')
    view.sensMore = add(view.helpSens, 'button', 'btn pad-help__step', '+')
    view.sensLess.setAttribute('aria-label', 'Moins sensible')
    view.sensMore.setAttribute('aria-label', 'Plus sensible')
    const sizes = add(box, 'div', 'pad-help__row')
    add(sizes, 'span', 'pad-help__label', 'Taille du texte')
    view.textSizes = TEXT_SIZES.map((n) => {
      const b = add(sizes, 'button', 'btn pad-help__size', n + ' %')
      b.dataset.size = String(n)
      return b
    })
    // v1.14 (§23.7.3, textes exacts d'ED §2.2) : « Voir la partie sur un autre écran », seulement si la configuration
    //   (ARCADIAN.SCREENS) et le relais (joined.feat) le permettent ; renderRemote montre ce qui convient.
    view.remoteGo = add(box, 'button', 'btn pad-help__remote-go', 'Voir la partie sur un autre écran')
    view.remoteGo.hidden = true
    view.remote = add(box, 'div', 'pad-remote')
    view.remote.hidden = true
    view.remoteText = add(view.remote, 'p', 'pad-remote__text')
    view.remoteGoogle = add(view.remote, 'div', 'pad-remote__google')
    view.remoteActs = add(view.remote, 'div', 'pad-remote__acts')
    view.remoteShare = add(view.remoteActs, 'button', 'btn pad-remote__share', 'Partager le lien')
    view.remoteHide = add(view.remoteActs, 'button', 'pad-link-btn pad-remote__hide', 'Fermer')
    view.remoteAllow = add(view.remote, 'button', 'pad-remote__allow')
    view.remoteAllow.setAttribute('role', 'switch')
    add(view.remoteAllow, 'span', 'pad-remote__allow-text', 'Mes autres écrans peuvent suivre la partie')
    view.remoteCount = add(view.remote, 'p', 'pad-remote__count')
    view.remoteCount.setAttribute('role', 'status')
    view.remoteClose = add(view.remote, 'button', 'btn pad-remote__close', 'Fermer les écrans distants')
    view.remoteOff = add(view.remote, 'p', 'pad-remote__off', 'L’hôte n’autorise pas les écrans distants pour cette soirée.')
    view.helpClose = add(box, 'button', 'btn btn--primary pad-help__close', 'Fermer')
    for (const b of [view.sensLess, view.sensMore, view.helpClose, view.remoteGo, view.remoteShare, view.remoteHide,
      view.remoteAllow, view.remoteClose].concat(view.textSizes)) b.type = 'button'
    buildPartie(root, view, add)
  }

  // v1.10 (lot LQ-1, manette-partie) : pause (Q1-17), fiche d'aides (Q1-15), « Regarder » (Q1-20), progression
  // sans base durable (Q1-23). Tout est construit caché ; controller.css montre selon data-pause, data-watch.
  function buildPartie(root, view, add) {
    // Pause : sous le « ? » (z-index), pour qu'on puisse encore régler la manette pendant la pause.
    view.pause = add(root, 'div', 'pad-pause')
    view.pause.setAttribute('role', 'dialog')
    view.pause.setAttribute('aria-label', 'Pause')
    const box = add(view.pause, 'div', 'pad-pause__box')
    view.pauseTitle = add(box, 'p', 'pad-pause__title', 'Pause')
    view.pauseWho = add(box, 'p', 'pad-pause__who')
    view.pauseHow = add(box, 'p', 'pad-pause__how', 'Comment jouer')
    view.pauseAim = add(box, 'p', 'pad-pause__aim')
    view.pauseKeys = add(box, 'p', 'pad-pause__keys')
    view.pauseTips = add(box, 'ul', 'pad-pause__tips')
    view.pauseResume = add(box, 'button', 'btn btn--primary pad-pause__resume', 'Reprendre')
    view.pauseResume.type = 'button'
    view.pauseNote = add(box, 'p', 'pad-pause__note', 'Le chef reprend depuis son téléphone')
    // Fiche d'aides, sous l'étape de l'avant-partie : chacun la règle pour lui, à toute étape et au podium.
    view.aids = add(view.pre, 'div', 'pad-aids')
    view.aids.hidden = true
    view.aids.setAttribute('role', 'group')
    view.aids.setAttribute('aria-label', 'Tes aides')
    add(view.aids, 'p', 'pad-aids__title', 'Tes aides')
    view.aidsBoost = add(view.aids, 'div', 'pad-aids__boost')
    view.aidsLabel = add(view.aidsBoost, 'p', 'pad-aids__label')
    const row = add(view.aidsBoost, 'div', 'pad-aids__row')
    view.aidsLess = add(row, 'button', 'btn pad-aids__step', '−')
    view.aidsValue = add(row, 'span', 'pad-aids__value')
    view.aidsMore = add(row, 'button', 'btn pad-aids__step', '+')
    view.aidsLess.setAttribute('aria-label', 'Cran précédent')
    view.aidsMore.setAttribute('aria-label', 'Cran suivant')
    view.aidsAssist = add(view.aids, 'div', 'pad-aids__assist')
    view.aidsAuto = add(view.aids, 'p', 'pad-aids__auto')
    view.aidsAutoGo = add(view.aids, 'button', 'btn pad-aids__autogo', 'Équilibrage auto')
    for (const b of [view.aidsLess, view.aidsMore, view.aidsAutoGo]) b.type = 'button'
    // Salle pleine : regarder la partie sans siège, puis retenter une place.
    view.watchGo = el('button', 'btn pad-watch__go', 'Regarder la partie')
    Object.assign(view.watchGo, { type: 'button', hidden: true })
    view.notice.after(view.watchGo)
    view.benchInfo = view.bench.querySelector('.pad-bench__info')
    view.watchSeat = add(view.bench, 'button', 'btn pad-watch__seat', 'Prendre une place')
    view.watchSeat.type = 'button'
    // Progression sans base de données : la promesse s'arrête au prochain redémarrage du serveur.
    view.saveKeep = add(view.save, 'p', 'pad-save__keep', DURABLE_OFF + '.')
    view.saveKeep.hidden = true
  }

  function mount(root) {
    // NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F6) : garde.js, lu avant ce fichier, a déjà écrit dans la page que le
    //   navigateur est trop ancien ; monter la manette par-dessus casserait ce message.
    if (globalThis.ArcadianTooOld) return
    // NOTE 2026-11 (PROTOCOL §9.3) : le choix du miroir n'est plus retenu. On efface, une fois par ouverture de la page,
    // celui que l'ancienne manette gardait ; à retirer quand plus aucun téléphone ne l'aura (mise en ligne + 1 mois).
    store.set('mirror', null)
    // v1.13 (§22.8) : avant tout le reste, pour compter aussi une erreur de la mise en place.
    watchCrashes()
    const view = buildView(root)
    const code = cleanCode(new URLSearchParams(location.search).get('r'))
    const kept = store.get('seat')
    // Un joueur connecté se voit proposer son pseudo ; celui qui revient dans sa salle garde le prénom qu'il y avait pris.
    const profile = readProfile()
    const rejoining = Boolean(kept && kept.code === code)
    const state = {
      code,
      name: cleanName(profile && profile.name && !rejoining ? profile.name : store.get('name')),
      // Compte du site (§10.6) : son identifiant part dans join, sa photo s'affiche dans le bandeau.
      profile,
      link: null, linkUp: false, wanted: false, joined: false,
      team: null, color: '', phase: 'lobby', result: null, deck: null, controls: null,
      // Ce téléphone a-t-il joué la dernière manche (assis hors banc pendant countdown ou playing) ?
      played: false,
      // pid attribué par le relais (« joined ») ; tour = tour en cours d'un jeu au tour par tour, sinon null.
      pid: null, tour: null,
      // Annoncés par « joined » (§9.3) : l'hôte sait émettre le miroir ; la salle n'a pas de grand écran.
      mirrorOk: false, noScreen: false,
      // Aventure : dernier niveau annoncé de la partie en cours (0 : aucun). Fin de partie : issue en coopération
      // ('win', 'lose' ou null) et record battu en survie.
      stage: 0, outcome: null, record: false,
      // 2.11.3 (audit 19) : jeu (briefKey) et étape de l'avant-partie où ce téléphone est arrivé.
      preFirstFor: '', preFirst: '',
      // Audit 2.11.3, 23 : gestion du compte dépliée par « Gérer mon compte ».
      saveOpen: false,
      // Soirée (§12) : jeu choisi par l'hôte ({ title, controls } ou null : il choisit encore), siège en attente (banc),
      // et changement de jeu reçu pendant une manche, appliqué au changement de phase suivant (undefined : aucun).
      game: null, bench: false, pendingGame: undefined,
      // Lien direct (§14) : module ArcadianDirect de la manette, créé quand joined.direct le propose ; durée du premier
      // RTCPeerConnection (warmMs, null avant), tentative en cours, coupure du relais à rattraper (signal 3, netSignal).
      direct: null, warmMs: null, directTrying: false, directCut: false,
      // 2026-12 (§14.2 pas 7) : place tenue au relais (seated, posé au joined, retiré à sa coupure : un hello parti entre
      // l'ouverture du WebSocket et le joined serait jeté et compterait un échec ; rien à voir avec seated(), le siège
      // qui joue la manche) ; signal reçu canal fermé pendant une manche, rejoué à la première phase hors manche
      // (netMoved) ; navigateur sans WebRTC (noRtc) et son hello à v 0, dû une fois par joined (nortcDue).
      seated: false, netMoved: false, noRtc: false, nortcDue: false,
      // Entre deux jeux (§15.5) : prêt tenu (et en attente d'accusé), relais qui garde le prêt (joined.ready),
      // salle et identité du dernier jeu dont la fiche a été ouverte, puis du dernier jeu joué (gardées au
      // rechargement, voir briefKey), étape de la fiche, essai ouvert depuis le banc pendant une manche,
      // commandes de l'essai (rien ne part) et leurs légendes.
      ready: false, readyWait: false, readyOk: false, brief: '',
      seen: String(store.get('seen') || ''), playedId: String(store.get('played') || ''),
      benchTry: false, trial: null, labelsKey: '',
      // Soirée durable (§12.6) : écran de l'hôte parti (surcouche « L'écran revient… »), et bouton de l'écran d'échec
      // qui rejoint la même salle (retiré par l'hôte) au lieu de rouvrir le formulaire.
      away: false, failAgain: false,
      // Salle disparue malgré un jeton gardé (relais redémarré, voir onRefused) : depuis quand, et combien d'essais.
      lostSince: 0, lostTries: 0,
      // Sauvegarde du joueur (§17.5) : enregistrement de fin de manche ('', 'saving', 'ok', 'fail'), message de la
      // fiche, choix « Jouer en invité » (gardé), connexion de développement absente du serveur ('off'), envoi en cours.
      saveState: '', saveMsg: '', guest: store.get('guest') === true, devLogin: '', signing: false,
      // Avant-partie (§18) : data.pre de la dernière phase lobby ou over, relue par readPre (null : écrans d'avant).
      pre: null,
      // v1.8 (§18.7) : direction choisie par le joueur pour chaque sorte de jeu (readDirPicks), retenue sur ce téléphone,
      // et celle des commandes montées ('stick', 'keys' ; '' : celle du jeu) ; pliant : choix du joueur ('half', 'full' ;
      // '' : la détection) et orientation à verrouiller quand la manette tient sur une moitié ('' : le paysage d'avant).
      dirPicks: readDirPicks(store.get('dirs')), deckStyle: '',
      foldPick: FOLD_PICKS.includes(store.get('fold')) ? store.get('fold') : '', foldLock: '',
      // Habillage du jeu choisi (§18.5) : clé du thème posé ('' : celui d'Arcadian).
      themeKey: '',
    }
    // Choix touchés que l'hôte n'a pas encore redits (§18) : { v, at } par clé (variant, follow, bet, nav, opt:<clé>).
    const want = {}
    // v1.10 (§21.5) : réglages de ce téléphone (clés du contrat, hors du préfixe arcadian.pad.), cause gardée de la
    // dernière élimination, minuteurs du départ automatique et du réveil, dernière sauvegarde pour « Réessayer ».
    const quality = {
      sens: readSetting(SENS_KEY, (v) => Number.isInteger(v) && v >= SENS.MIN && v <= SENS.MAX, SENS.DEF),
      text: readSetting(TEXT_KEY, (v) => TEXT_SIZES.includes(v), TEXT_SIZES[0]),
      num: 0, cause: null, autoEnds: 0, autoTimer: 0, wakeTimer: 0, wakeSince: 0, lastSave: null,
      // Q1-17 : pause reçue de l'hôte ({ on, by, wait, count } ou null), dernier envoi du chef, chef connu (pid ou null) :
      // data.pre n'existe pas en manche, le chef y est celui de la dernière avant-partie.
      pause: null, pauseAt: 0, chef: null,
      // Q1-16 : minuteur de l'onglet caché, `away` vrai parti. Q1-21 : minuteur du relevé, aller-retour direct lissé.
      awayTimer: 0, awaySent: false, rttTimer: 0, rttDirect: null,
      // Q1-22 : départ de chaque entrée numérotée (performance.now), délais geste-pas mesurés (ms).
      sentAt: new Map(), acks: [],
      // Q1-23 : `durable` de /api/health (null : inconnu, la manette garde ses mots d'avant), demandé une fois.
      durable: null, durableAsked: false,
      // Q1-15 : dernier choix d'aides redit à l'hôte (salle, jeu, pid, valeur), pour ne pas le redire à chaque phase.
      aidSent: '',
      // Q1-20 : '' (joueur), 'ask' (join watch parti) ou 'on' (spectateur sans siège).
      watching: '',
    }
    applyText()
    // v1.9 : jeu de l'adresse du QR (g=<slug>, jeu officiel), gardé dans l'adresse après la connexion, et index des jeux
    // officiels (null tant qu'il n'est pas lu), dont chaque fiche n'est relue qu'une fois (officialOf).
    const joinSlug = (() => {
      const g = new URLSearchParams(location.search).get('g')
      return g && SLUG.test(g) ? g : ''
    })()
    let index = null
    const officials = new Map()
    function officialOf(slug) {
      if (!index || !slug) return null
      if (!officials.has(slug)) officials.set(slug, readOfficial(index, slug))
      return officials.get(slug)
    }
    // Lu à l'ouverture d'une adresse g=<slug>, ou au premier jeu choisi ; ensuite, tout ce qui en dépend se redessine.
    function wantIndex() {
      if (index) return
      loadIndex().then((data) => {
        if (!data || index) return
        index = data
        officials.clear()
        refreshLook()
        renderJoin()
        if (root.dataset.screen === 'brief' && state.game) renderBrief()
        else drawPre()
        if (root.dataset.screen === 'over') renderOver()
      })
    }

    // Page Rejoindre habillée par le jeu du QR (décision 2) : couverture, titre ; le thème lui-même vient d'applyTheme.
    function renderJoin() {
      const off = joinSlug ? officialOf(joinSlug) : null
      fadeArt(view.joinCover, off && own(off.art, 'cover') ? off.art.cover : '')
      // Index lu sans ce jeu : la boîte garde sa place, sans cadre (une place vide ne bouge rien, un retrait si).
      if (index) view.joinArt.toggleAttribute('data-empty', !(off && own(off.art, 'cover')))
      view.joinGame.textContent = off ? off.title : ''
      showIf(view.joinGame, Boolean(joinSlug))
      keepFieldInView('nearest')
    }

    // F1 : boîtes de la couverture et du titre réservées dès le premier rendu, quand l'adresse porte g=<slug>.
    function reserveJoin() {
      if (!joinSlug) return
      view.join.dataset.game = 'on'
      showIf(view.joinArt, true)
      showIf(view.joinGame, true)
      sizeJoinArt()
    }

    // Taille de la couverture figée en px (en vh, elle rapetissait à l'ouverture du clavier, qui rétrécit la page sous
    // Chrome Android) ; refaite à la rotation, ou quand la fenêtre change sans champ actif (le clavier exige un champ).
    function sizeJoinArt() {
      if (!joinSlug) return
      const w = window.innerWidth || 0
      const h = window.innerHeight || 0
      if (!w || !h) return
      const tall = Math.round(Math.min(120, Math.max(64, h * 0.16)))
      const wide = Math.round(Math.min(w * 0.4, h * 0.6 * 16 / 9))
      view.joinArt.style.setProperty('--join-art-h', tall + 'px')
      view.joinArt.style.setProperty('--join-art-w', wide + 'px')
    }

    function joinField() {
      const el = document.activeElement
      return el && (el === view.name || el === view.code) ? el : null
    }

    // F1 et F5 : le champ actif reste visible, au-dessus du clavier. 'nearest' ne bouge rien d'un champ déjà en vue.
    function keepFieldInView(block) {
      const el = root.dataset.screen === 'join' ? joinField() : null
      if (!el || typeof el.scrollIntoView !== 'function') return
      const vv = window.visualViewport
      const r = el.getBoundingClientRect()
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight
      const top = vv ? vv.offsetTop : 0
      if (block === 'nearest' || r.bottom > bottom - 8 || r.top < top) el.scrollIntoView({ block: block || 'center' })
    }

    // F2 : met le focus seulement dans un geste (ou avec un pointeur fin) ; sinon désigne le champ et dit quoi faire.
    // Activation passagère du navigateur (5 s après un toucher sous Chrome) ; à défaut, dernier toucher ou touche notés.
    let gestureAt = -Infinity
    for (const type of ['pointerup', 'keydown']) document.addEventListener(type, () => { gestureAt = Date.now() }, { capture: true, passive: true })
    function recentGesture() {
      const ua = navigator.userActivation
      if (ua && typeof ua.isActive === 'boolean') return ua.isActive
      return Date.now() - gestureAt < 5000
    }

    // Le champ du code est transparent, posé sur ses quatre cases : c'est la rangée de cases qu'on désigne.
    const codeBox = view.code.parentElement
    function uncall() {
      view.name.classList.remove('is-call')
      codeBox.classList.remove('is-call')
      view.name.placeholder = 'PRÉNOM'
    }
    function callField(input, gesture) {
      uncall()
      if (gesture || !touchOnly()) { input.focus(); return }
      ;(input === view.code ? codeBox : input).classList.add('is-call')
      // Court : « Ton prénom » est déjà écrit au-dessus, et la phrase entière débordait d'un champ de 262 px (mesuré).
      if (input === view.name) view.name.placeholder = 'Touche ici pour écrire'
    }

    // Thème à poser (§18.5, v1.9) : avant de rejoindre, celui du jeu du QR ; ensuite, celui de la fiche du jeu choisi.
    // NOTE 2026-12 : le relais redit info.theme seulement s'il a la forme exacte de la v1.8 ; avec theme.players, il le
    //   retire en entier. Pour un jeu officiel plat, celui de l'index le remplace, ou lui prête ses couleurs de joueurs.
    function gameTheme() {
      if (!state.joined) return joinSlug && officialOf(joinSlug) ? officialOf(joinSlug).theme : null
      const game = state.game
      if (!game || !game.info) return null
      const off = officialOf(game.slug)
      const theme = game.info.theme
      if (!theme) return game.info.flat && off ? off.theme : null
      // v1.10 : theme.sides ne passe pas le relais non plus (§20.7) ; l'index le prête de même.
      const lend = {}
      if (!theme.players && off && off.theme && off.theme.players) lend.players = off.theme.players
      if (!theme.sides && off && off.theme && off.theme.sides) lend.sides = off.theme.sides
      return Object.keys(lend).length ? Object.assign({}, theme, lend) : theme
    }

    // Couleur d'une place à l'écran (v1.9) : celle du thème du jeu (theme.players, même rang que PLAYER_COLORS), sinon
    // la couleur néon que donne le relais.
    function seatColor(hex) {
      const players = state.theme && state.theme.players
      const i = Object.keys(COLOR_NAMES).indexOf(hex)
      // v1.10 (Q1-1, Q1-2) : table des places envoyée par l'écran (couleurs sûres d'un jeu plat sans theme.players, ou
      // « Couleurs contrastées ») ; elle passe avant theme.players, comme à l'écran.
      const table = state.phaseData && Array.isArray(state.phaseData.colors) && state.phaseData.colors.length === 8 ? state.phaseData.colors : null
      if (table && i >= 0 && HEX_COLOR.test(String(table[i]))) return String(table[i])
      return players && i >= 0 ? players[i] : hex
    }

    // Couleur d'un camp (v1.10, SPEC §16) : theme.sides, sinon la couleur des places 0 et 1 (theme.players ou néon).
    function campColor(side) {
      const sides = state.theme && state.theme.sides
      return sides ? sides[side] : seatColor(Object.keys(COLOR_NAMES)[side])
    }
    let readyTimer = 0
    let legendTimer = 0
    // Au tour par tour, les 5 s des légendes attendent la première main du joueur dans la manche (runLegends).
    let legendWait = false
    let countTimer = 0
    let tipTimer = 0
    let tipIndex = 0
    // Relais coupé : silence sur les deux chemins (§14.3), la manette reprend après « joined ».
    const sender = createSender((s, n) => {
      if (!state.link || !state.linkUp) return
      // Q1-22 : l'accusé `ack` ne revient que par le canal ; sans canal ouvert, rien à mesurer.
      if (state.direct && state.direct.isOpen) noteSent(n)
      // Le canal d'abord, c'est le chemin court ; le relais reste le tronc et reçoit toujours sa copie, au même numéro.
      if (state.direct) state.direct.input(n, s)
      state.link.send({ t: 'in', s, n })
    }, (x, y, mask) => {
      // Sous-position (§14.3 règle 5) : canal seul, et jamais quand le relais est coupé. move la refuse sans sonde de
      // l'hôte (ancien écran), canal fermé ou engorgé, à moins de 4 ms de la précédente ou au-delà de 200 par seconde ;
      // un ancien direct-link.js gardé en cache n'a pas move. Dans tous ces cas, le relais seul fait comme en v1.5.
      const d = state.direct
      return Boolean(state.link && state.linkUp && d && typeof d.move === 'function' && d.move(x, y, mask) === true)
    })
    // Relevé du lien direct sur le téléphone, pour l'essai réel (docs/ESSAI-REEL.md) : c.html?r=CODE&net=1.
    const netWatch = new URLSearchParams(location.search).get('net') === '1'
    // NOTE 2026-12 (débordements, 13) : le relevé &net=1 se lit en entier ; ailleurs la ligne du lien tient en deux lignes.
    if (netWatch) root.dataset.netWatch = ''
    let directTimer = 0
    // Relance périodique du lien direct (DIRECT_RETRY_MS) : une par module, posée et arrêtée avec lui (setDirect).
    let directRetryTimer = 0
    // 2026-12 : relances après la chute d'un canal ouvert (DIRECT_REOPEN_MS), canal ouvert au dernier état reçu du
    // module, et état de Local Network Access lu pour &net=1 (null : inconnu de ce navigateur, ou pas encore lu).
    let reopenTimers = []
    let directWasOpen = false
    let lnaState = null
    // NOTE 2026-11 : les scripts restent 5 min en cache (web/.htaccess) : une manette neuve peut tomber sur un ancien
    // relay-client.js, sans text() ni rtc(). Le message brut est alors écrit tel quel, le relais le lit pareil.
    const relayWrite = (method, msg, ...args) => {
      if (!state.link || !state.linkUp) return
      if (typeof state.link[method] === 'function') state.link[method](...args)
      else state.link.send(msg)
    }

    /* Avant-partie (§18) : choix vers l'hôte par link.pick (hors LATEST_ONLY, périssable), ou le message brut si
       relay-client.js, gardé en cache, ne l'a pas encore. Ils partent dans l'ordre des gestes, 4 au plus par 1,15 s ;
       un même réglage redit avant son départ ne garde que sa dernière valeur, alors que les variations de mise
       partent une à une (l'hôte les borne dans l'ordre). Relais coupé : la file est perdue, l'hôte redira la phase. */
    const picks = []
    const pickTimes = []
    let pickTimer = 0
    // v1.14 (§23.2) : `jump` déplace toute la salle comme `go` et `back` : même attente, même garde contre un double appui.
    const wantKey = (p) => (p.k === 'opt' ? 'opt:' + p.v[0] : p.k === 'go' || p.k === 'back' || p.k === 'jump' ? 'nav' : p.k)

    function sendPick(k, v) {
      if (!state.joined || !state.linkUp) return false
      // Deux variations de même sens encore en file se fondent tant qu'elles tiennent dans ±100 : l'hôte borne la mise à
      // chaque variation, et deux pas de même sens bornés l'un après l'autre donnent la même mise que leur somme.
      const last = picks[picks.length - 1]
      if (k === 'bet' && last && last.k === 'bet' && Math.sign(last.v) === Math.sign(v) && Math.abs(last.v + v) <= 100) {
        last.v += v
        return true
      }
      if (picks.length >= PICK_QUEUE_MAX) return false
      // v1.10 : deux échanges de suite comptent tous les deux (comme les pas de mise) ; ils ne se remplacent pas.
      if (k !== 'bet' && k !== 'swap' && k !== 'move') {
        const i = picks.findIndex((p) => wantKey(p) === wantKey({ k, v }))
        if (i >= 0) picks.splice(i, 1)
      }
      picks.push({ k, v })
      flushPicks()
      return true
    }

    function flushPicks() {
      clearTimeout(pickTimer)
      pickTimer = 0
      while (picks.length) {
        if (!state.joined || !state.linkUp) return dropPicks()
        const now = Date.now()
        while (pickTimes.length && now - pickTimes[0] >= PICK_WINDOW_MS) pickTimes.shift()
        if (pickTimes.length >= PICK_BURST) {
          pickTimer = setTimeout(flushPicks, PICK_WINDOW_MS - (now - pickTimes[0]) + 5)
          return
        }
        const p = picks.shift()
        pickTimes.push(now)
        // L'attente de confirmation part du départ réel, pas du geste : une file qui se vide ne fait pas clignoter.
        if (want[wantKey(p)]) want[wantKey(p)].at = now
        relayWrite('pick', { t: 'pick', k: p.k, v: p.v }, p.k, p.v)
      }
    }

    function dropPicks() {
      clearTimeout(pickTimer)
      pickTimer = 0
      picks.length = 0
    }

    // Le chef a changé (§18, décision 2) : ses choix encore en file et ses valeurs touchées ne valent plus rien chez
    // l'hôte. « Je suis » ou « Je passe » reste : chacun le dit pour lui-même.
    function dropChefPicks() {
      for (let i = picks.length - 1; i >= 0; i--) if (!PERSONAL_PICKS.includes(picks[i].k)) picks.splice(i, 1)
      for (const k of Object.keys(want)) if (!PERSONAL_PICKS.includes(k)) delete want[k]
    }

    // Valeur à montrer : celle qu'on vient de toucher tant que l'hôte ne l'a ni redite ni laissée passer 1,5 s.
    function wanted(key, hostValue) {
      const w = want[key]
      if (!w) return hostValue
      const queued = picks.some((p) => wantKey(p) === key)
      if (w.v === hostValue || (!queued && Date.now() - w.at > PICK_WANT_MS)) {
        delete want[key]
        return hostValue
      }
      return w.v
    }

    function choose(k, v, shown) {
      if (!sendPick(k, v)) return
      want[wantKey({ k, v })] = { v: shown, at: Date.now() }
      drawPre()
      // Sans réponse de l'hôte, la valeur touchée s'efface d'elle-même.
      setTimeout(drawPre, PICK_WANT_MS + 60)
    }

    /* Émotes et « Passer mon tour » (§22.3, §22.4) : hors manche, siège reconnu, avant-partie connue (data.pre). Un
       relais ou un hôte trop anciens les ignorent sans réponse : la bande ne promet rien de plus qu'un geste. */
    let emoteUntil = 0
    let emoteTimer = 0
    function renderSocial() {
      const pre = state.pre
      const screen = root.dataset.screen
      const on = Boolean(pre && state.joined && state.pid !== null && (state.phase === 'lobby' || state.phase === 'over')
        && (screen === 'brief' || screen === 'over') && !(screen === 'brief' && state.brief === 'try'))
      root.dataset.social = on ? 'on' : 'off'
      if (!on) return
      const cool = Date.now() < emoteUntil
      view.emotes.forEach(({ b, art }, i) => {
        b.disabled = cool
        setArt(art, artUrl('emote:' + i))
      })
      // Un vœu déjà posé reste visible même si l'hôte range ce siège au banc : « Je reviens » doit rester à portée.
      const mine = String(state.pid)
      const asked = pre.skip[mine] === true
      const can = Boolean(pre.rot) && pre.step !== BILAN && (!state.bench || asked)
      const skipping = can && wanted('skip', asked) === true
      view.skip.hidden = !can
      view.skipLong.textContent = skipping ? 'Jouer la prochaine manche' : 'Passer la prochaine manche'
      view.skipShort.textContent = skipping ? 'Je joue' : 'Passer une manche'
      view.skip.setAttribute('aria-label', view.skipLong.textContent)
      view.skip.classList.toggle('is-on', skipping)
      view.skip.setAttribute('aria-pressed', skipping ? 'true' : 'false')
    }

    function sendEmote(v) {
      if (inPlay() || Date.now() < emoteUntil || !(state.phase === 'lobby' || state.phase === 'over')) return
      if (!sendPick('emote', v)) return
      emoteUntil = Date.now() + EMOTE_GAP_MS
      shake(BRIEF_BUZZ_MS)
      clearTimeout(emoteTimer)
      emoteTimer = setTimeout(renderSocial, EMOTE_GAP_MS + 20)
      renderSocial()
    }

    function toggleSkip() {
      const pre = state.pre
      if (!pre || !pre.rot || inPlay()) return
      const next = !(wanted('skip', pre.skip[String(state.pid)] === true) === true)
      if (!sendPick('skip', next)) return
      want.skip = { v: next, at: Date.now() }
      renderSocial()
      setTimeout(renderSocial, PICK_WANT_MS + 60)
    }

    /* Sélection visible du chef (§22.6) : l'indice de la tuile touchée ou au focus, -1 sans cible ; une toutes les
       100 ms au plus, la dernière gardée pour la fin de la fenêtre, jamais deux fois la même. Hors de la file des choix :
       le relais lui tient un débit à part, et un cadre en retard ne vaut rien. Jamais par le lien direct. */
    let aimSent = null
    let aimWant = -1
    let aimAt = 0
    let aimTimer = 0
    function aimReset() {
      clearTimeout(aimTimer)
      aimTimer = 0
      aimSent = null
      aimWant = -1
    }

    function aimIndex(node) {
      const pre = state.pre
      const key = node && node.closest ? (node.closest('[data-aim]') || {}).dataset : null
      if (!pre || !key || !key.aim) return -1
      const i = aimTargets(pre, state.phase === 'over').indexOf(key.aim)
      return i >= 0 && i <= AIM_MAX ? i : -1
    }

    function aim(i) {
      if (!isChef() || !(state.phase === 'lobby' || state.phase === 'over')) return
      aimWant = i
      if (aimTimer) return
      const wait = AIM_GAP_MS - (Date.now() - aimAt)
      if (wait > 0) aimTimer = setTimeout(flushAim, wait)
      else flushAim()
    }

    function flushAim() {
      aimTimer = 0
      if (aimWant === aimSent || !isChef() || !state.joined || !state.linkUp) return
      if (!(state.phase === 'lobby' || state.phase === 'over')) return
      aimSent = aimWant
      aimAt = Date.now()
      relayWrite('pick', { t: 'pick', k: 'aim', v: aimSent }, 'aim', aimSent)
    }

    /* Banc pendant la manche (§22.4) : secondes qui restent au plafond de la partie, reçues dans la phase playing ou
       dans joined (relais 2.15.0) ; la manette les décompte seule. null : « Manche en cours ». */
    let left = null
    let leftTimer = 0
    let leftSrc = null
    function setLeft(v) {
      left = Number.isInteger(v) && v >= 0 && v <= LEFT_MAX ? { secs: v, at: Date.now() } : null
      renderLeft()
    }

    function renderLeft() {
      clearTimeout(leftTimer)
      leftTimer = 0
      if (!(inPlay() && state.bench)) return
      if (!left) {
        view.benchLeft.textContent = 'Manche en cours'
        return
      }
      const gone = Date.now() - left.at
      const s = Math.max(0, left.secs - Math.floor(gone / 1000))
      view.benchLeft.textContent = 'Prochaine manche dans ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' au plus'
      if (s > 0) leftTimer = setTimeout(renderLeft, 1000 - (gone % 1000) + 5)
    }
    const askPanel = createAsk(view.ask, {
      send: (id, s) => relayWrite('text', { t: 'txt', id, s }, id, s),
      // Commandes désactivées, tout relâché ; le paysage forcé gênerait le clavier.
      onOpen() {
        root.dataset.ask = 'on'
        if (state.deck) state.deck.setEnabled(false)
        sender.stop(state.linkUp)
        setLandscape(false)
        // NOTE 2026-11 : le clavier rétrécit la fenêtre, et une moitié de pliant recalculée sur elle laissait « Envoyer »
        //   hors champ. La saisie prend toute la fenêtre jusqu'à sa fermeture (applyFold).
        applyFold()
        shake(ASK_BUZZ_MS)
      },
      onClose() {
        delete root.dataset.ask
        // La moitié revient avant le verrou d'orientation, qui prend celui du pliant (state.foldLock).
        applyFold()
        if (root.dataset.screen === 'play' && inPlay() && state.deck) setLandscape(state.deck.wide)
        armInput()
      },
    })
    const phoneScreen = createPhoneScreen(view.phone, view.phoneCanvas)
    const player = createPlayer()
    const mirror = createMirror(view.mirror, (msg) => { if (state.link && state.linkUp) state.link.send(msg) })
    let retryTimer = 0
    let slowTimer = 0
    let tellTimer = 0
    let stageTimer = 0
    let shakeTimer = 0
    let tourTimer = 0
    let wakeLock = null
    let landscapeLocked = false
    let linkId = 0

    const inPlay = () => state.phase === 'countdown' || state.phase === 'playing'

    // data-mirror et data-private disent à la feuille de style quels écrans se placent avec les commandes ;
    // data-offer garde le bandeau (et son bouton miroir) en paysage, où il est sinon caché pendant la manche.
    function renderScreens() {
      const open = mirror.isOpen()
      root.dataset.offer = state.mirrorOk ? '1' : '0'
      view.mirrorGo.hidden = !state.mirrorOk
      // Le libellé dit l'action ; data-mirror choisit l'icône (controller.css).
      view.mirrorGo.setAttribute('aria-label', open ? 'Masquer le jeu' : 'Voir le jeu sur mon téléphone')
      root.dataset.mirror = open ? 'on' : 'off'
      root.dataset.private = view.phone.classList.contains('is-on') ? 'on' : 'off'
    }

    // Son du miroir coupé tant qu'un grand écran existe : il joue déjà le son de la partie (PROTOCOL §9.3).
    function setMirror(on) {
      if (on && state.mirrorOk) mirror.open(!state.noScreen)
      else mirror.close()
      renderScreens()
    }

    // NOTE 2026-11 (PROTOCOL §9.3), demande du propriétaire : « ça sert à rien d'avoir un écran dupliqué sur
    // téléphone, ou en tout cas il faut qu'il soit masqué par défaut ». Avec un grand écran, le miroir est fermé à
    // chaque arrivée dans une salle et à chaque nouveau jeu (setGame) ; le choix n'est plus retenu par appareil. Une
    // reconnexion n'est pas une arrivée : un miroir encore ouvert le reste (leave() le ferme avant toute autre salle).
    // Sans grand écran, c'est le seul écran du jeu : il s'ouvre d'office à chaque arrivée, comme avant.
    function applyMirrorOffer(msg) {
      const wasOpen = mirror.isOpen()
      state.mirrorOk = msg.mirror === true
      state.noScreen = msg.noScreen === true
      setMirror(state.noScreen || wasOpen)
      if (wasOpen) mirror.rejoin()
    }

    // wake : appel du réveil (wakeDraw) ; tout autre message arrête ses étapes, sinon il serait recouvert chaque seconde.
    function setNotice(text, wake) {
      if (!wake) wakeStop()
      view.notice.textContent = text
      view.notice.classList.toggle('hidden', !text)
    }

    function setBusy(label) {
      view.go.disabled = Boolean(label)
      view.go.textContent = label || 'Rejoindre'
    }

    function renderCode() {
      view.cells.forEach((cell, i) => {
        cell.textContent = state.code[i] || ''
        cell.classList.toggle('is-next', i === state.code.length)
      })
    }

    // L'écran s'éteint au bout de trente secondes sans toucher : fatal quand on regarde la télé entre deux actions.
    // NOTE 2026-11 : le verrou se perd à chaque écran éteint ou changement d'application, et certains navigateurs ne le
    // rendent que sur un geste : il est donc aussi redemandé au toucher (voir pointerup plus bas). Un téléphone sans
    // verrou (anciens modèles, iOS avant 16.4) ou un navigateur qui lève ne casse rien : l'écran s'éteindra, voilà tout.
    let wakeAskedAt = -Infinity
    function keepAwake() {
      if (wakeLock || !navigator.wakeLock || document.hidden) return
      if (Date.now() - wakeAskedAt < SCREEN_LOCK_RETRY_MS) return
      wakeAskedAt = Date.now()
      try {
        navigator.wakeLock.request('screen').then((lock) => {
          wakeLock = lock
          lock.addEventListener('release', () => { wakeLock = null })
        }, () => { /* refusé (économie d'énergie) : la manette reste utilisable */ })
      } catch (err) { /* idem */ }
    }

    // Plein écran : demandé sur le geste « Rejoindre », seul moment où le navigateur l'autorise.
    // Un ancien navigateur ou celui d'une messagerie peut lever, ou ne rendre aucune promesse : on joue dans l'onglet.
    function goImmersive() {
      const page = document.documentElement
      if (page.requestFullscreen && !document.fullscreenElement) {
        try {
          const asked = page.requestFullscreen({ navigationUI: 'hide' })
          if (asked && typeof asked.catch === 'function') asked.catch(() => { /* refusé : on joue dans l'onglet */ })
        } catch (err) { /* idem */ }
      }
      keepAwake()
    }

    // Le verrou d'orientation n'existe qu'en plein écran sur Android ; ailleurs la pastille « Tourne ton téléphone » invite à le faire.
    // v1.8 (§18.7) : manette sur une moitié de pliant, l'orientation où le pli est horizontal (foldLock, applyFold) : la
    // moitié du bas a alors la forme d'un téléphone couché, debout pour un pliant passeport, couché pour un carré.
    function setLandscape(on) {
      const orientation = screen.orientation
      if (on && orientation && orientation.lock) {
        orientation.lock(state.foldLock || 'landscape').then(() => { landscapeLocked = true }, () => {})
      } else if (!on && landscapeLocked) {
        landscapeLocked = false
        orientation.unlock()
      }
    }

    /* ---------- v1.8 : habillage du jeu, joystick ou boutons, pliant (PROTOCOL §18.5, §18.7) ---------- */

    // Habillage du jeu choisi (§18.5) : dès que le jeu est choisi, plus rien d'Arcadian ; l'hôte qui choisit encore, le
    // départ de la salle ou un jeu sans thème (les jeux pixel d'avant) rendent la racine telle qu'avant la v1.8.
    const pageTitle = document.title
    const barMeta = document.querySelector('meta[name="theme-color"]')
    const barColor = barMeta ? barMeta.getAttribute('content') : ''
    function applyTheme() {
      const theme = gameTheme()
      const off = !state.joined && joinSlug ? officialOf(joinSlug) : null
      const title = !theme ? '' : state.joined ? state.game.title : off ? off.title : ''
      const key = theme ? JSON.stringify([theme, title]) : ''
      if (key === state.themeKey) return
      state.themeKey = key
      state.theme = theme
      paintTheme(root, theme, window)
      paintSeat()
      const chars = Array.from(title)
      view.logo.textContent = !theme ? 'ARCADIAN' : chars.length > LOGO_MAX ? chars.slice(0, LOGO_MAX - 1).join('').trim() + '…' : title
      document.title = theme ? 'Manette | ' + title : pageTitle
      // Barre du navigateur (Android) au fond du jeu plutôt qu'au noir bleuté d'Arcadian.
      if (barMeta) barMeta.setAttribute('content', theme ? theme.colors.bg : barColor)
      mirror.theme(theme)
    }

    // Choix du joueur pour la sorte de direction d'une disposition ('' : la commande du jeu, ou aucune direction).
    function dirPick(controls) {
      const shape = controls ? globalThis.ArcadianPad.LAYOUTS[controls] : null
      return shape && shape.dir ? state.dirPicks[shape.dir] : ''
    }

    // Direction que donne un toucher de la bascule : l'autre que celle montrée (celle du jeu tant que rien n'est choisi) ;
    // 'keys' rend à un jeu à croix ou à gauche/droite ses flèches d'origine.
    function nextDirStyle() {
      const shape = state.controls ? globalThis.ArcadianPad.LAYOUTS[state.controls] : null
      const now = dirPick(state.controls) || (shape && shape.dir === 'stick' ? 'stick' : 'keys')
      return now === 'stick' ? 'keys' : 'stick'
    }

    // Commandes de la manche et de l'essai (§15.5) : disposition du jeu, légendes de sa fiche, direction du joueur.
    function mountDecks(labels) {
      if (state.deck) state.deck.destroy()
      if (state.trial) state.trial.destroy()
      state.deckStyle = dirPick(state.controls)
      state.deck = createDeck(view.deck, state.controls, sender, labels, state.deckStyle, quality.sens / 100)
      root.dataset.wide = state.deck.wide ? '1' : '0'
      // Essai (§15.5) : la même disposition et les mêmes légendes, dont rien ne part (aucun lien avec l'émetteur).
      const opts = { labels }
      if (state.deckStyle) opts.dirStyle = state.deckStyle
      state.trial = labels ? globalThis.ArcadianPad.mount(view.tryDeck, state.controls, () => {}, opts) : null
      if (state.trial) state.trial.setEnabled(false)
    }

    // Bascule (§18.7), retenue pour la sorte de jeu montrée : l'autre commande, ou rien quand le joueur revient à celle
    // du jeu. Les commandes se refont aussitôt : les anciennes relâchent tout (le neutre part), les nouvelles ne
    // s'allument que si le joueur peut jouer (armInput) ou essaie (applyBriefStep).
    function setDirStyle(style) {
      const shape = state.controls ? globalThis.ArcadianPad.LAYOUTS[state.controls] : null
      if (!shape || !shape.dir) return
      state.dirPicks[shape.dir] = style === DIR_OTHER[shape.dir] && padStyles().includes(style) ? style : ''
      store.set('dirs', state.dirPicks)
      if (state.game && state.deckStyle !== dirPick(state.controls)) {
        mountDecks(state.game.info ? state.game.info.pad : null)
        state.deck.setEnabled(false)
        armInput()
        applyBriefStep()
        renderWait()
      }
      renderTools()
    }

    // Outils du bandeau et de l'essai : la bascule pour une disposition à direction (avec un pad.js qui connaît les
    // styles), le groupe caché s'il est vide ; rien avant d'avoir une place (écrans Rejoindre et d'échec).
    function renderTools() {
      const shape = state.joined && state.game && state.controls ? globalThis.ArcadianPad.LAYOUTS[state.controls] : null
      const canStyle = Boolean(shape && shape.dir && padStyles().length)
      const next = canStyle ? nextDirStyle() : ''
      view.styleGo.hidden = view.tryStyle.hidden = !canStyle
      if (canStyle && view.styleGo.dataset.next !== next) {
        view.styleGo.dataset.next = next
        view.styleGo.replaceChildren(next === 'keys'
          ? icon('keys', ['M10 3h4v4h-4z', 'M3 10h4v4H3z', 'M17 10h4v4h-4z', 'M10 17h4v4h-4z'])
          : icon('stick', ['M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M12 11v5', 'M4 20c0-2.2 3.6-4 8-4s8 1.8 8 4z']))
      }
      const label = next === 'keys' ? 'Passer aux boutons' : 'Passer au joystick'
      view.styleGo.setAttribute('aria-label', label)
      view.tryStyle.textContent = label
      view.tools.style.display = view.styleGo.hidden && view.foldGo.hidden ? 'none' : 'flex'
    }

    /* Pliant déplié (§18.7, recherche-pliants.md) : la manette tient sur une moitié, loin du pli. Deux segments annoncés
       (livre entrouvert, window.viewport.segments, Chrome 138) donnent l'axe du pli ; à plat, un pliant n'en annonce
       qu'un, comme une tablette, d'où la forme de l'écran entier (FOLD_SHAPES), sur Android et au doigt seulement.
       Rend null, ou { side, lock, sure } : side, la moitié ('bottom' sous un pli horizontal, 'right' à côté d'un pli
       vertical) ; lock, l'orientation où le pli est horizontal ; sure, la moitié vaut d'office. NOTE 2026-11 : d'après
       la forme, seulement en plein écran, car hors de lui la barre du navigateur décale le milieu de la page du pli. */
    function foldOf() {
      const segs = window.viewport && window.viewport.segments
      // L'écran entier et non la fenêtre : le clavier qui s'ouvre rétrécit la fenêtre sans tourner l'écran.
      const portrait = screen.height > screen.width
      if (segs && segs.length === 2) {
        const stacked = Math.abs(segs[0].left - segs[1].left) < 1
        return { side: stacked ? 'bottom' : 'right', lock: stacked === portrait ? 'portrait' : 'landscape', sure: true }
      }
      const android = /Android/i.test(navigator.userAgent || '')
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
      const S = Math.min(screen.width, screen.height)
      const L = Math.max(screen.width, screen.height)
      const fits = (f) => L / S <= f.ratio && S >= f.min && S <= f.max
      const kind = Object.keys(FOLD_SHAPES).find((k) => fits(FOLD_SHAPES[k]))
      if (!android || !coarse || !kind) return null
      // Carré : pli parallèle au grand côté, horizontal écran couché ; passeport : au petit côté, horizontal écran debout.
      const across = kind === 'square' ? !portrait : portrait
      return { side: across ? 'bottom' : 'right', lock: kind === 'square' ? 'landscape' : 'portrait', sure: Boolean(document.fullscreenElement) }
    }

    // Moitié ou écran entier : le choix du joueur s'il en a fait un, sinon la détection ; rien sans place dans une salle
    // (le clavier du formulaire Rejoindre couvrirait la moitié du bas), ni pendant une saisie (§13.2) : le clavier
    // rétrécit la fenêtre, et le panneau a besoin de toute sa hauteur. data-fold sur la racine (controller.css).
    function applyFold() {
      const fold = state.joined && !askPanel.isOpen() ? foldOf() : null
      const half = Boolean(fold && (state.foldPick ? state.foldPick === 'half' : fold.sure))
      const side = half ? fold.side : ''
      if ((root.dataset.fold || '') !== side) {
        if (side) root.dataset.fold = side
        else delete root.dataset.fold
      }
      view.foldGo.hidden = !fold
      const label = half ? 'Plein écran' : 'Une moitié'
      view.foldText.textContent = label
      view.foldGo.setAttribute('aria-label', label)
      // Un verrou déjà posé (manche ou essai d'une manette couchée) suit la nouvelle forme.
      const lock = half ? fold.lock : ''
      if (lock !== state.foldLock) {
        state.foldLock = lock
        if (landscapeLocked) setLandscape(true)
      }
      renderTools()
    }

    // À chaque phase et au départ de la salle : habillage, outils et pliant suivent le jeu choisi et la place.
    function refreshLook() {
      applyTheme()
      applyFold()
    }

    // Au tour par tour, qui attend son tour ou regarde un coup se résoudre n'envoie rien : commandes grisées (§8.2, §9.1).
    // Pendant une phase tous ensemble (§10.2), personne n'attend.
    const waitingTurn = () => Boolean(state.tour && !state.tour.mine && !state.tour.all)

    // Les commandes se rallument même réseau coupé : ce qu'on touche pendant la coupure part au retour (resume).
    // Soirée (§12.4) : un siège en attente, ou sans jeu choisi, n'émet rien ; une saisie ouverte (§13.2) non plus.
    const seated = () => Boolean(state.game && state.deck && !state.bench)

    function armInput() {
      if (!state.joined || state.away || !inPlay() || document.hidden || waitingTurn() || !seated() || askPanel.isOpen()) return
      // Q1-17 : partie en pause ou reprise en décompte, rien ne part avant le « 0 » de l'hôte.
      if (pauseShown()) return
      state.deck.setEnabled(true)
      if (state.linkUp) sender.resume()
    }

    // Soirée durable (§12.6) : l'hôte est parti (changement de jeu, page rechargée), le relais garde la place. Rien à
    // refaire : on grise tout et on attend. Seuls `hc` (on: true) et `joined.hc` lèvent la surcouche : c'est le relais qui
    // sait si l'écran est là, la manette ne le devine pas.
    function setAway(on) {
      if (state.away === on) return
      state.away = on
      root.dataset.away = on ? 'on' : 'off'
      if (on) {
        haltInput()
        askPanel.close(null)
      } else {
        armInput()
      }
    }

    // NOTE 2026-11 : au salon et sur le podium, le banc reçu est celui de la manche qui vient (l'hôte l'envoie dès over) ;
    // « Tu joues la prochaine manche » s'y lisait chez ceux qui allaient justement la regarder. Pendant une manche,
    // le banc est celui de la manche en cours : ce texte-là y reste juste (écran pad-bench).
    function renderWait() {
      const game = state.game
      view.waitInfo.textContent = !game ? 'Le jeu se choisit sur l’écran'
        : !state.bench ? 'Regarde l’écran : la partie va bientôt commencer.'
          : inPlay() ? 'Tu joues la prochaine manche' : BENCH_NEXT
      view.waitGame.textContent = game ? game.title : ''
      view.benchGame.textContent = view.waitGame.textContent
      root.dataset.seat = !game ? 'choosing' : state.bench ? 'bench' : 'in'
      // Rappels de l'arrivée (§15.5) : ils tournent tant que l'hôte choisit, rien n'est émis.
      if (!game && !tipTimer) {
        tipTimer = setInterval(() => { tipIndex++; view.waitTip.textContent = ARRIVAL_TIPS[tipIndex % ARRIVAL_TIPS.length] }, ARRIVAL_TIP_MS)
      } else if (game && tipTimer) {
        clearInterval(tipTimer)
        tipTimer = 0
      }
      view.waitTip.textContent = game ? '' : ARRIVAL_TIPS[tipIndex % ARRIVAL_TIPS.length]
      // Au banc pendant une manche : rappel des légendes et essai local, seulement avec la fiche du jeu.
      const info = game && game.info
      view.benchKeys.textContent = info ? legendLine(game.controls, info.pad, state.deckStyle) : ''
      view.benchKeys.hidden = !view.benchKeys.textContent
      view.benchTry.hidden = !info
    }

    /* Fiche, essai et prêt (§15.5). « Je suis prêt » n'existe que si le relais garde le prêt (joined.ready) et hors
       banc ; le relais ne l'accepte qu'au salon et sur le podium. */
    const canReady = () => state.readyOk && !state.bench && !inPlay()

    // Règle 3 du §15.3 : remis à faux sans message (décompte, jeu qui change, passage au banc, départ).
    function dropReady() {
      clearTimeout(readyTimer)
      readyTimer = 0
      state.ready = false
      state.readyWait = false
      // v1.14 (§23.4) : un prêt remis à faux sans message (décompte, banc, autre jeu) n'a plus de règles à défendre ;
      //   sans cela, le premier réglage d'après la manche disait à tort « … a changé les règles ».
      state.readyRev = null
      root.dataset.ready = 'off'
    }

    function fillList(list, items) {
      list.textContent = ''
      for (const item of items) if (item) list.append(el('li', '', item))
      list.hidden = !list.childElementCount
    }

    // Avant-partie d'un jeu sans fiche (jeu d'avant la v1.6) : son titre et le panneau seuls, sans essai ni prêt.
    function renderBareBrief() {
      if (!state.game || !state.pre) return
      state.brief = 'card'
      Object.assign(root.dataset, { brief: 'card', ready: 'off', secret: 'off' })
      view.cardTitle.textContent = state.game.title
      for (const node of [view.cardVariant, view.cardTagline, view.cardFacts]) node.textContent = ''
      fillList(view.cardChips, [])
      fillList(view.cardTips, [])
      view.cardKeys.hidden = true
      for (const node of [view.cardScenes, view.cardAim, view.save, view.cardAgain, view.cardReady, view.cardTry, view.cardNot]) node.hidden = true
      view.cardBench.hidden = !state.bench
      setArt(view.cardArt, '')
      root.dataset.lean = state.phase === 'over' ? 'podium' : state.pre.step
    }

    function renderBrief() {
      const game = state.game
      const info = game && game.info
      drawPre()
      if (!info) return renderBareBrief()
      const ready = canReady()
      // La fiche abrégée n'a de sens qu'avec « Je suis prêt » : au banc ou sans prêt, la fiche entière revient.
      if (state.brief === 'short' && !ready) state.brief = 'card'
      const step = state.brief || 'card'
      root.dataset.brief = step
      root.dataset.ready = ready && state.ready ? 'on' : 'off'
      root.dataset.secret = info.secret ? 'on' : 'off'
      view.cardTitle.textContent = game.title
      // Le panneau de l'avant-partie dit déjà le mode choisi : la ligne de la fiche se tait pour ne pas le redire.
      view.cardVariant.textContent = info.variant && !(state.pre && state.pre.variants.length) ? 'Mode : ' + info.variant.label : ''
      // Cachés par la fiche réduite d'un jeu sans fiche (renderBareBrief), rendus ici.
      view.cardAim.hidden = view.cardTry.hidden = false
      view.cardTagline.textContent = info.tagline
      view.cardAimText.textContent = info.aim
      // L'hôte redit la phase souvent : les scènes ne se redessinent que si la fiche a changé.
      const scenesKey = JSON.stringify([info.coop, info.format, info.stages, info.mode, info.turn])
      if (view.cardScenes.dataset.key !== scenesKey) {
        view.cardScenes.dataset.key = scenesKey
        view.cardScenes.replaceChildren(...scenesOf(info))
      }
      view.cardScenes.hidden = !view.cardScenes.childElementCount
      view.cardFacts.textContent = factsOf(info)
      fillList(view.cardChips, [info.secret && BRIEF_TEXT.secret, info.typing && BRIEF_TEXT.typing])
      fillList(view.cardTips, info.tips.concat(info.auto ? [BRIEF_TEXT.auto] : []))
      view.cardBench.hidden = !state.bench
      view.cardAgain.hidden = view.cardReady.hidden = step !== 'short' || !ready
      view.cardTry.textContent = step === 'short' ? 'Revoir la manette' : 'Essayer la manette'
      // Audit 2.11.3, 1 : aux Prêts, le chef compte comme prêt chez l'écran ; l'essai ne lui offre pas « Je suis prêt ».
      const chefPret = Boolean(state.pre) && state.phase === 'lobby' && state.pre.step === 'pret' && isChef()
      view.tryReady.hidden = !ready || chefPret
      for (const button of [view.cardReady, view.tryReady]) {
        button.textContent = state.ready ? 'Prêt !' : 'Je suis prêt'
        button.setAttribute('aria-pressed', state.ready ? 'true' : 'false')
      }
      view.cardNot.hidden = view.cardReady.hidden || !state.ready
      view.tryNot.hidden = !ready || !state.ready || chefPret
      view.tryText.textContent = tryLine()
      renderSave()
      leanBrief(info, step, ready)
      renderCardKeys(info)
    }

    /* v1.9 (décision 2) : pendant l'avant-partie, une étape = un écran. Chaque étape ne garde de la fiche que ce qu'il
       lui faut : l'accueil la couverture, l'accroche, le but, la progression Google et l'essai ; le mode, les réglages
       et les mises leur seul panneau (la progression aux mises, pour miser son or) ; les prêts l'image du mode, le but,
       les faits, « Je suis prêt » et l'essai. data-lean dit l'étape à controller.css. Un jeu habillé ne montre jamais
       les scènes pixel d'Arcadian (filter-art.js) : la ligne des faits les dit en mots. */
    function leanBrief(info, step, ready) {
      const themed = Boolean(state.theme)
      const where = state.pre && (state.phase === 'lobby' || state.phase === 'over')
        ? (state.phase === 'over' ? (state.pre.step === BILAN ? BILAN : 'podium') : state.pre.step) : ''
      const lean = Boolean(where) && step !== 'try'
      root.dataset.lean = lean ? where : ''
      foldSave()
      if (themed) {
        view.cardScenes.hidden = true
        view.cardFacts.textContent = factsOf(info, true)
      }
      const variant = state.pre && state.pre.variant
      const art = !lean || where === 'accueil' ? artUrl('cover')
        : where === 'pret' ? (variant && artUrl('mode:' + variant)) || artUrl('cover') : ''
      setArt(view.cardArt, art)
      // Ce que renderBrief ne remontre pas lui-même, caché par une étape précédente.
      view.cardVariant.hidden = view.cardTagline.hidden = view.cardFacts.hidden = false
      if (!lean) return
      const at = (...wheres) => wheres.includes(where)
      view.cardVariant.hidden = true
      view.cardTagline.hidden = !at('accueil')
      view.cardScenes.hidden = true
      view.cardAim.hidden = !at('accueil', 'pret')
      view.cardFacts.hidden = !at('pret')
      if (!at('pret')) view.cardChips.hidden = true
      view.cardTips.hidden = true
      if (!at('accueil', 'mises')) view.save.hidden = true
      view.cardTry.hidden = !at('accueil', 'pret') || state.bench
      // Aux prêts, « Je suis prêt » sur la fiche elle-même, sans passer par la fiche abrégée.
      view.cardAgain.hidden = true
      // NOTE 2026-12 (audit 2.11.3, 1 et 2, plainte du propriétaire) : le chef n'a plus « Je suis prêt » aux Prêts.
      //   Plus gros que « Lancer la partie » et de la même couleur, il prenait le pouce ; l'écran compte le chef comme
      //   prêt (allReady de shell.js), le départ seul marche donc encore. Son seul bouton plein est « Lancer la partie ».
      view.cardReady.hidden = !(at('pret') && ready && !isChef())
      view.cardNot.hidden = view.cardReady.hidden || !state.ready
    }

    // L'essai prend la vraie disposition, couchée comme pendant la manche (deck.wide) ; ailleurs, elle ne répond plus.
    function applyBriefStep() {
      const trying = root.dataset.screen === 'brief' && state.brief === 'try'
      if (state.trial) state.trial.setEnabled(trying)
      setLandscape(Boolean(trying && state.deck && state.deck.wide))
      renderSocial()
    }

    function goBrief(step) {
      const moved = state.brief !== step
      state.brief = step
      if (moved) resetScroll()
      renderBrief()
      applyBriefStep()
    }

    // Marque d'un jeu dans une salle : une autre soirée, même des jours après, redonne la fiche entière.
    const briefKey = () => state.code + '\n' + state.game.id

    // Fin d'une manche jouée : la fiche abrégée pourra revenir pour ce jeu, dans cette salle, même après rechargement.
    function markPlayed() {
      state.playedId = briefKey()
      store.set('played', state.playedId)
    }

    // Une fiche déjà ouverte garde son étape quand l'hôte redit la phase ; un jeu jamais vu vibre et apparaît en fondu.
    // NOTE 2026-11 : la fiche abrégée ne vient qu'à une manette prête (joined.ready après rechargement) ou qui a déjà
    // joué ce jeu dans cette salle. Avant, la fiche déjà ouverte suffisait : rechargée pendant la première
    // explication, la manette perdait but, faits et astuces et pouvait se dire prête sans les avoir lus.
    function openBrief() {
      const id = briefKey()
      if (!state.brief) {
        const fresh = state.seen !== id
        state.brief = !fresh && canReady() && (state.ready || state.playedId === id) ? 'short' : 'card'
        if (fresh) {
          state.seen = id
          store.set('seen', id)
          shake(BRIEF_BUZZ_MS)
          view.briefBox.classList.remove('is-new')
          void view.briefBox.offsetWidth
          view.briefBox.classList.add('is-new')
        }
      }
      renderBrief()
      show('brief')
      applyBriefStep()
    }

    // NOTE 2026-11 : la manette écrit le message brut si relay-client.js, gardé 5 min en cache, n'a pas encore ready().
    // v1.14 (§23.4) : `rev`, révision des règles que ce téléphone a vues ; le relais ignore un « prêt » d'avant.
    function sendReady(on, again) {
      const rev = state.pre && state.pre.rev !== null ? state.pre.rev : undefined
      relayWrite('ready', rev === undefined ? { t: 'rdy', on } : { t: 'rdy', on, rev }, on, rev)
      clearTimeout(readyTimer)
      readyTimer = setTimeout(() => {
        readyTimer = 0
        if (!state.readyWait) return
        // Sans accusé en 3 s, le bouton revient et le message repart une fois.
        state.ready = false
        // v1.14 (§23.4) : les règles ont changé depuis l'appui : redire « prêt » avec la révision neuve le vaudrait sans
        //   que le joueur les ait vues ; on se tait, la phrase des règles changées le lui demande.
        const stale = on && state.readyRev !== (state.pre ? state.pre.rev : null)
        if (!again && !stale) sendReady(on, true)
        else state.readyWait = false
        renderBrief()
      }, READY_ACK_MS)
    }

    function setReady(on) {
      if (!canReady()) return
      state.ready = on
      state.readyWait = true
      state.readyRev = on && state.pre ? state.pre.rev : null
      sendReady(on, false)
      // Audit 2.11.3, 2 : le chef reste sur sa fiche, où est « Lancer la partie ».
      if (on && !isChef()) state.brief = 'try'
      renderBrief()
      applyBriefStep()
    }

    // Accusé du relais : la valeur qu'il tient, même inchangée (§15.3).
    function onReadyAck(msg) {
      if (!state.joined || typeof msg.on !== 'boolean') return
      clearTimeout(readyTimer)
      readyTimer = 0
      state.readyWait = false
      state.ready = msg.on
      renderBrief()
    }

    /* Avant-partie (§18) : le panneau vit dans la fiche, sous le titre (renderBrief l'appelle). Le chef choisit, les
       autres lisent les mêmes valeurs, l'hôte décide de tout. Le corps ne se reconstruit que si sa forme change (étape,
       chef, banc, modes, options, mise, profil) : l'hôte redit la phase à chaque arrivée et à chaque choix d'un autre
       joueur, et un bouton remplacé pendant l'appui perdrait le toucher. */
    let preUi = { key: '', update: null }
    // Feuille de valeurs ouverte (v1.9) : { key, update } du réglage qu'elle montre, null fermée.
    let sheetUi = null
    const isChef = () => Boolean(state.pre && state.pid !== null && state.pre.chef === state.pid)
    const myProfile = () => (state.pre && state.pid !== null ? state.pre.profiles[String(state.pid)] || null : null)
    const put = (parent, tag, className, text) => parent.appendChild(el(tag, className, text))
    const plural = (n, word) => goldText(n) + ' ' + word + (n > 1 ? 's' : '')

    const aimed = (b, key) => { b.dataset.aim = key; return b }

    // Bouton de choix : base.css suffit à le dessiner ; l'espace qui suit laisse les boutons d'une rangée respirer.
    function preButton(parent, label, onTap) {
      const b = put(parent, 'button', 'btn btn--sm pad-pre__choice', label)
      b.type = 'button'
      b.addEventListener('click', onTap)
      parent.append(' ')
      return b
    }

    // NOTE 2026-12 (audit 2.11.3, 4) : un choix allumé prend cadre et coche (is-on, controller.css), jamais l'aplat de
    //   btn--primary : aux Mises du chef, « Par rangs », « Je mise » et « Suivant » faisaient trois aplats identiques.
    //   Seule l'action qui fait avancer (Suivant, Lancer la partie, Rejouer) reste pleine sur un écran.
    function setOn(button, on) {
      button.classList.toggle('is-on', on)
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
    }

    // Défilement jamais reporté d'une étape ou d'un écran à l'autre (décision 2) : tout ce qui défile repart en haut.
    function resetScroll() {
      for (const node of [document.scrollingElement, root, view.briefBox, view.briefBox.firstElementChild, view.preBody, view.sheetBody]) {
        if (node && node.scrollTop) node.scrollTop = 0
      }
    }

    // Illustrations du jeu choisi (v1.9, `art` de l'index) : adresse d'une clé, '' sans image.
    const artUrl = (key) => {
      const off = state.game ? officialOf(state.game.slug) : null
      return off && own(off.art, key) ? off.art[key] : ''
    }

    // Étapes de cette partie : sans modes, sans options ou sans mise, l'hôte saute l'étape, le compte aussi.
    function preSteps(pre) {
      return PRE_STEPS.filter((s) => s === pre.step || s === 'accueil' || s === 'pret' || (s === 'mode' && pre.variants.length > 0)
        || (s === 'camps' && pre.camps !== null) || (s === 'persos' && pre.cast !== null)
        || (s === 'reglages' && (pre.optDefs.length > 0 || pre.preset !== null)) || (s === 'mises' && pre.bet !== null))
    }

    // « Suivant » et « Retour » attendent que l'hôte change d'étape ou de phase (1,5 s au plus) : un double appui ne
    // saute rien, et la phase suivante (setPre) oublie l'attente.
    function navBusy() {
      const w = want.nav
      const busy = Boolean(state.pre && w && w.v === state.pre.step
        && (picks.some((p) => wantKey(p) === 'nav') || Date.now() - w.at <= PICK_WANT_MS))
      if (w && !busy) delete want.nav
      return busy
    }

    // Un défaut de l'avant-partie ne doit jamais arrêter applyPhase : le panneau se cache, la phase suit son cours, et
    // l'erreur ressort à part, dans la console, où les suites la relèvent.
    function drawPre() {
      try {
        renderPre()
        renderSocial()
      } catch (err) {
        for (const node of [view.pre, view.preGo, view.preBack, view.overChef]) node.classList.add('hidden')
        setTimeout(() => { throw err })
      }
    }

    function renderPre() {
      const pre = state.pre
      const chef = isChef()
      // Au podium (phase over), les deux boutons du chef deviennent « Rejouer » et « Retour au salon ». v1.11 : l'étape
      // bilan (le ralenti) vient avant lui, dans la même phase, avec le seul « Passer » du chef.
      const podium = state.phase === 'over'
      const bilan = Boolean(pre && podium && pre.step === BILAN)
      const busy = navBusy()
      view.overChef.classList.toggle('hidden', !(pre && chef && podium && !bilan))
      view.overReplay.disabled = view.overLobby.disabled = busy
      const on = Boolean(pre && state.game)
      view.pre.classList.toggle('hidden', !on)
      if (!on) {
        view.preGo.classList.add('hidden')
        view.preBack.classList.add('hidden')
        view.playersGo.hidden = true
        view.preCrumbs.hidden = true
        delete root.dataset.crumbs
        // Avant-partie quittée (manche) : le carrousel de l'étape efface son survol ; l'étape se refera au retour.
        if (castDrop('step')) preUi.key = ''
        // v1.15, perso : la feuille « Mon perso » reste ouverte au banc, en pleine manche (castAfter la tient).
        if (!sheetUi || sheetUi.kind !== 'cast') closeSheet()
        delete root.dataset.preView
        return
      }
      const steps = preSteps(pre)
      // Audit 2.11.3, 19 : après l'étape Mode, la ligne d'étape rappelle le mode choisi, comme l'écran (ui.stepMode).
      const chosen = ['camps', 'reglages', 'persos', 'mises'].includes(pre.step) && pre.variants.length > 1
        ? pre.variants.find((v) => v.id === pre.variant) : null
      view.preStep.textContent = 'Étape ' + (steps.indexOf(pre.step) + 1) + ' sur ' + steps.length + ' · ' + PRE_STEP_NAMES[pre.step]
        + (chosen ? ' · ' + chosen.label : '')
      view.preStep.classList.toggle('hidden', podium)
      renderCrumbs(pre, chef, podium, steps, chosen)
      view.playersGo.hidden = false
      view.preCrown.classList.toggle('hidden', !chef)
      view.preLead.textContent = preLeadText(pre, chef, podium)
      renderHello(pre, chef, podium, steps)
      // Le mode compte dans la forme des Réglages (seules les tuiles du mode, v1.9) ; l'index lu, les images arrivent.
      const where = bilan ? BILAN : podium ? 'podium' : pre.step
      // NOTE 2026-12 (carrousel) : fitPre de l'hôte retire ou remet les `vh` des réglages selon la taille de data.pre,
      //   que les paires choisies font varier ; l'étape Persos, qui ne les montre pas, ne s'en refait plus (le carrousel
      //   repartait de zéro, couleur de présentation et confirmation perdues).
      const key = JSON.stringify([where, chef, state.bench, pre.variants, where === 'persos' ? '' : pre.optDefs, pre.bet !== null, Boolean(myProfile()),
        where === 'reglages' ? pre.variant : '', Boolean(index),
        // v1.10 : la rangée des préréglages et les pastilles des camps changent la forme ; le choix allumé, non.
        where === 'reglages' && pre.preset ? pre.preset.list.map((q) => q.id) : '',
        where === 'camps' ? [pre.camps.sizes, pre.camps.order, pre.camps.names] : '',
        // v1.15, perso : les persos du jeu font le carrousel ; les paires prises, non (il se met à jour).
        where === 'persos' && pre.cast ? pre.cast.shapes : '',
        where === 'mises' && pre.bet ? pre.bet.pot === POT_CAMPS : ''])
      if (preUi.key !== key) {
        castDrop('step')
        view.preBody.replaceChildren()
        delete view.preBody.dataset.crowd
        // v1.14 : la vue « Joueurs » reste ouverte à toute étape ; une feuille de valeurs ou une explication se ferme.
        if (!sheetUi || (sheetUi.kind !== 'players' && sheetUi.kind !== 'cast')) closeSheet()
        // v1.14 (§23.3) : un hôte qui dit `teams` a l'étape « Équipes » ; un hôte 2.11 garde ses tailles (buildCamps).
        const camps = pre.camps && pre.camps.teams !== undefined ? buildTeams : buildCamps
        const build = { accueil: buildAccueil, mode: buildMode, camps, reglages: buildReglages, persos: buildPersos, mises: buildMises, pret: buildPret, bilan: buildBilan }
        preUi = { key, where: preUi.where, update: (podium && !bilan ? buildPodium : build[pre.step])(view.preBody, chef, pre) }
        root.dataset.preView = where
      }
      // Une autre étape (ou le podium) : on la voit depuis son haut, jamais au défilement de la précédente.
      if (preUi.where !== where) {
        preUi.where = where
        if (sheetUi && sheetUi.kind === 'tip') closeSheet()
        resetScroll()
        // §22.6 : l'hôte efface le cadre à chaque étape ; la même tuile visée sur la nouvelle peut repartir.
        aimReset()
      }
      preUi.update(pre)
      if (sheetUi && !sheetUi.kind && (!chef || where !== 'reglages')) closeSheet()
      if (sheetUi) sheetUi.update(pre)
      view.preGo.classList.toggle('hidden', !chef)
      view.preBack.classList.toggle('hidden', !chef || bilan || (!podium && pre.step === 'accueil'))
      // NOTE 2026-12 (audit 2.11.3, 8 à 10) : « Suivant » nomme l'étape qui vient, « Retour » celle d'avant (‹ Mode) :
      //   l'un et l'autre déplacent toute la salle, pas seulement ce téléphone ; « Passer le ralenti » n'est plus un
      //   troisième « passer » à côté de « Je ne mise pas » et de « Laisser ma place ».
      const at = steps.indexOf(pre.step)
      const next = at >= 0 && at + 1 < steps.length ? steps[at + 1] : ''
      const prev = at > 0 ? steps[at - 1] : ''
      // v1.14 (§23.4, n° 5 et 14) : le chef lance quand tous sont prêts, ou « quand même » en sachant combien ne le sont pas.
      const missing = !podium && pre.step === 'pret' && pre.rev !== null ? readyState(pre).missing : 0
      view.preGo.textContent = bilan ? 'Passer le ralenti' : podium ? 'Rejouer'
        : pre.step === 'pret' ? (missing ? 'Lancer quand même (' + missing + (missing > 1 ? ' pas prêts)' : ' pas prêt)') : 'Lancer la partie')
          : next ? 'Suivant : ' + PRE_STEP_SHORT[next] : 'Suivant'
      view.preBack.textContent = podium ? 'Retour au salon' : prev ? '‹ ' + PRE_STEP_SHORT[prev] : 'Retour'
      // Le nom lu commence par le texte visible (WCAG 2.5.3), pour qui commande à la voix.
      view.preBack.setAttribute('aria-label', podium ? 'Retour au salon, pour tout le monde'
        : view.preBack.textContent.replace(/^‹ /, '') + ' : ramène tout le monde à l’étape ' + (PRE_STEP_NAMES[prev] || 'précédente'))
      root.dataset.go = !podium && !bilan && pre.step === 'pret' ? 'start' : ''
      view.preGo.disabled = view.preBack.disabled = busy
      // v1.14 (§23.3, n° 23) : équipes impossibles (camps.why) : « Suivant » et « Lancer la partie » grisés, la raison est
      //   écrite sous les équipes et, aux Prêts, sous le bouton (preWhy).
      const why = !podium && pre.camps && pre.camps.teams !== undefined && ['camps', 'reglages', 'persos', 'mises', 'pret'].includes(pre.step) ? pre.camps.why : null
      if (why && chef) view.preGo.disabled = true
      view.preWhy.textContent = why && chef && pre.step !== 'camps' ? why : ''
      showIf(view.preWhy, Boolean(view.preWhy.textContent))
      tagAim(pre, where)
    }

    /* 2.11.3 (audit 15, 16, 21) : la tête du panneau dit à qui c'est d'agir. Le chef est nommé (data.pre.chefName) ; aux
       Mises et aux Prêts, le joueur lit que c'est à lui ; « Seul cet écran pilote » (solo) n'attend aucun chef. */
    function preLeadText(pre, chef, podium) {
      if (chef) return 'Tu es le chef de partie'
      if (pre.solo) return 'L’écran règle la partie'
      if (pre.chef === null) return 'En attente d’un chef de partie'
      if (!podium && !state.bench) {
        const prof = myProfile()
        if (pre.step === 'mises' && pre.bet && pre.bet.amount > 0 && prof && prof.gold >= pre.bet.amount) return 'À toi : mise ou non'
        if (pre.step === 'pret' && canReady()) return state.ready ? 'Tu es prêt : le chef lance la partie' : 'À toi : dis que tu es prêt'
        // v1.15, perso : à l'étape Persos, chacun choisit pour lui-même ; le chef n'y choisit rien pour les autres.
        if (pre.step === 'persos' && pre.cast) return castMine() === null ? 'À toi : choisis ton perso' : 'Tu peux encore changer de perso'
      }
      return pre.chefName ? pre.chefName + ', chef de partie, choisit' : 'Le chef de partie choisit'
    }

    // Arrivé après l'accueil (audit 19) : « Bienvenue » et l'étape en cours, jusqu'à l'étape suivante.
    function renderHello(pre, chef, podium, steps) {
      const key = briefKey()
      if (state.preFirstFor !== key) {
        state.preFirstFor = key
        state.preFirst = pre.step
      }
      const late = !chef && !podium && !pre.solo && pre.step !== 'accueil' && state.preFirst === pre.step
      view.preHello.textContent = late ? 'Bienvenue' + (state.name ? ', ' + state.name : '') + ' ! La partie se règle : étape '
        + (steps.indexOf(pre.step) + 1) + ' sur ' + steps.length + '.' : ''
      view.preHello.classList.toggle('hidden', !late)
    }

    /* v1.11 (§22.2) : écran « Ralenti » pendant que l'écran rejoue le coup décisif. L'auteur à sa couleur quand l'hôte
       la donne, ou quand c'est ce téléphone ; le chef seul peut passer (« Passer » = pick go 'bilan'). */
    function buildBilan(body, chef) {
      // NOTE 2026-12 (audit manette 19) : capitales par la feuille, pas dans le texte : un jeu habillé garde sa casse.
      const title = put(body, 'p', 'pad-pre__replay', 'Ralenti')
      title.setAttribute('aria-live', 'polite')
      const who = put(body, 'p', 'pad-pre__replay-who')
      const label = put(body, 'p', 'pad-pre__replay-label')
      put(body, 'p', 'pad-pre__text', chef ? 'Regarde l’écran, ou passe au podium.' : 'Regarde l’écran : le coup décisif, au ralenti.')
      return (p) => {
        const r = p.replay
        const mine = Boolean(r && r.by !== null && r.by === state.pid)
        const camp = r && r.by !== null && p.camps ? String(r.by) : ''
        const name = !r ? '' : mine ? 'Ton coup !' : r.name || (camp && p.camps.names[camp]) || ''
        const color = !r ? '' : r.color || (mine ? seatColor(state.color) : (camp && p.camps.colors[camp]) || '')
        who.textContent = name || 'Le coup décisif'
        if (color) who.style.color = color
        else who.style.removeProperty('color')
        label.textContent = r ? r.label : ''
        showIf(label, Boolean(label.textContent))
      }
    }

    // Marque les tuiles de l'étape d'une clé de aimTargets ; les autres boutons n'en ont pas (§22.6).
    function tagAim(pre, where) {
      const nav = { accueil: 'suivant', pret: 'demarrer', bilan: 'passer', podium: 'rejouer' }
      if (nav[where]) view.preGo.dataset.aim = nav[where]
      else delete view.preGo.dataset.aim
      if (where === 'podium') view.preBack.dataset.aim = 'salon'
      else delete view.preBack.dataset.aim
      if (where === 'mode') for (const c of view.preBody.querySelectorAll('.pad-pre__mode[data-mode]')) c.dataset.aim = 'mode:' + c.dataset.mode
      // v1.14 : l'étape « Équipes » pose elle-même ses clés (buildTeams).
      if (where === 'camps' && pre.camps && pre.camps.teams === undefined) {
        const sizes = [0].concat(pre.camps.sizes)
        view.preBody.querySelectorAll('.pad-pre__sizes > button').forEach((b, i) => { if (i < sizes.length) b.dataset.aim = 'camps:' + sizes[i] })
      }
      if (where === 'reglages') {
        for (const t of view.preBody.querySelectorAll('.pad-pre__tile[data-key]')) t.dataset.aim = t.dataset.key === 'preset' ? 'preset' : 'opt:' + t.dataset.key
      }
    }

    // NOTE 2026-12 (audit 2.11.3, 12) : la phrase de l'écran (shell.js, renderOver) : un jeu qui mise repasse par la mise.
    // NOTE 2026-12 (FIN-DE-SOIREE.md, controller 1) : le chef apprend que l'écran peut aussi changer de jeu ou finir.
    function buildPodium(body, chef, pre) {
      put(body, 'p', 'pad-pre__text', !chef ? 'Le chef de partie choisit la suite.'
        : (pre.bet ? 'Rejouer garde le mode et repasse par la mise' : 'Rejouer garde le mode et les réglages')
          + ', ou ramène tout le monde au salon. L’écran peut aussi changer de jeu ou terminer la soirée.')
      return () => {}
    }

    // Accueil : le chef sait ce qu'il choisira ; les autres sont accueillis par leur prénom et peuvent essayer la manette.
    // NOTE 2026-12 (audit 2.11.3, 14 et 22) : le chef lit ce que ce jeu lui fera choisir (Sumo Néon n'a ni mode ni mise)
    //   et combien de téléphones sont arrivés (data.pre.seats), sans lever les yeux vers l'écran.
    function buildAccueil(body, chef, pre) {
      if (!chef && state.name) put(body, 'p', 'pad-pre__welcome', 'Bienvenue, ' + state.name + ' !')
      const WHAT = { mode: 'le mode', camps: 'les équipes', reglages: 'les réglages', mises: 'la mise' }
      const what = preSteps(pre).map((st) => WHAT[st]).filter(Boolean)
      const list = what.length > 1 ? what.slice(0, -1).join(', ') + ' et ' + what[what.length - 1] : what[0] || ''
      put(body, 'p', 'pad-pre__text', !chef ? 'On attend les autres joueurs : le chef de partie lance la suite.'
        : list ? 'Tu choisis ' + list + ' ; les autres voient tout.' : 'Tu lances la partie ; les autres voient tout.')
      const count = chef ? put(body, 'p', 'pad-pre__value pad-pre__count') : null
      if (chef) put(body, 'p', 'pad-pre__text', 'Quand tout le monde est là, appuie sur « Suivant ».')
      // v1.14 (§23.2, backlog n° 15) : « Partie rapide » quand l'écran garde un mode et ses réglages pour ce jeu (quick) :
      //   jusqu'aux Mises ou aux Prêts d'un saut, ou jusqu'aux Équipes, que l'écran ne garde jamais.
      const quick = chef ? put(body, 'button', 'btn pad-pre__quick hidden') : null
      if (quick) {
        quick.type = 'button'
        quick.addEventListener('click', () => {
          const p = state.pre
          if (!p || !p.quick || !isChef() || p.step !== 'accueil' || navBusy()) return
          // NOTE 2026-12 (relecture) : bet est dit dès que le jeu a des mises, même quand personne n'a d'or et que l'écran
          //   saute l'étape ; un plafond nul (or du plus pauvre des miseurs) mène donc tout droit aux Prêts.
          // NOTE 2026-12 (perso, §28.9) : une entrée sans perso arrête la Partie rapide à l'étape Persos.
          choose('jump', ['accueil', p.camps ? 'camps' : castMissing(p) ? 'persos' : p.bet && p.bet.max > 0 ? 'mises' : 'pret'], 'accueil')
        })
      }
      return (p) => {
        if (quick) {
          quick.textContent = p.quick ? 'Partie rapide : ' + p.quick.label + ', réglages d’avant' : ''
          showIf(quick, Boolean(p.quick))
          quick.disabled = navBusy()
        }
        if (!count) return
        const n = p.seats ? Object.keys(p.seats).length : 0
        count.textContent = n > 1 ? n + ' joueurs arrivés' : n === 1 ? 'Un seul joueur arrivé : toi' : ''
        showIf(count, n > 0)
      }
    }

    // « Tour par tour · 2 à 8 joueurs » : rythme et effectif d'un mode, lus dans l'index (jeu officiel) ; '' sinon.
    function modeFacts(id) {
      const off = state.game ? officialOf(state.game.slug) : null
      const v = off ? off.variants[id] : null
      if (!v) return ''
      const who = v.min && v.max ? (v.min === v.max ? v.min + (v.min > 1 ? ' joueurs' : ' joueur') : v.min + ' à ' + v.max + ' joueurs') : ''
      return [MODE_WORDS[v.mode] || '', who].filter(Boolean).join(' · ')
    }

    // Mode (décision 3) : une carte illustrée par mode (art mode:<id>), avec rythme et effectif ; le chef la touche, les
    // autres voient les mêmes cartes, celle du chef allumée, sans pouvoir les toucher.
    function buildMode(body, chef, pre) {
      put(body, 'p', 'pad-pre__text', chef ? 'Choisis le mode de la partie.' : 'Le chef de partie choisit le mode.')
      const grid = put(body, 'div', 'pad-pre__modes')
      grid.dataset.count = String(pre.variants.length)
      const cards = pre.variants.map((v) => {
        const card = put(grid, 'button', 'pad-pre__mode')
        card.type = 'button'
        card.dataset.mode = v.id
        const img = put(card, 'img', 'pad-pre__mode-art hidden')
        img.alt = ''
        setArt(img, artUrl('mode:' + v.id))
        put(card, 'span', 'pad-pre__mode-name', v.label)
        const facts = modeFacts(v.id)
        if (facts) put(card, 'span', 'pad-pre__mode-facts', facts)
        // v1.14 (§23.6, backlog n° 32 et 40) : « ? » et appui long expliquent le mode ; chez les autres, toute la carte,
        //   lue et non plus morte (aria-disabled au lieu de disabled, qui avalait le toucher).
        const explain = () => openTip(v.label, [facts, SDK_TIPS['step:mode']], artUrl('mode:' + v.id))
        tipMark(card, explain)
        if (chef) {
          card.addEventListener('click', () => {
            if (state.pre && wanted('variant', state.pre.variant) !== v.id) choose('variant', v.id, v.id)
          })
        } else {
          card.setAttribute('aria-disabled', 'true')
          card.addEventListener('click', explain)
        }
        return card
      })
      const line = put(body, 'p', 'pad-pre__value')
      return (p) => {
        const current = chef ? wanted('variant', p.variant) : p.variant
        p.variants.forEach((v, i) => setOn(cards[i], v.id === current))
        const v = p.variants.find((x) => x.id === current)
        line.textContent = v ? 'Mode : ' + v.label : 'Mode pas encore choisi'
      }
    }

    /* Camps (v1.10, §20.7) : le chef choisit « Chacun pour soi » ou une taille, puis « Mélanger » ou échange deux joueurs
       par deux appuis sur deux pastilles de camps différents. Les autres voient les mêmes camps sans pouvoir y toucher.
       Une taille grisée (camps.off) n'a pas d'effectif juste pour les joueurs présents. Chaque camp dit les robots
       d'appoint que le salon lui ajoutera ; la ligne du bas dit à ce téléphone son camp, à sa couleur. */
    function buildCamps(body, chef, pre) {
      const camps = pre.camps
      // NOTE 2026-12 (audit 2.11.3, 17) : chez les autres, la tête du panneau dit déjà qui forme les camps.
      if (chef) put(body, 'p', 'pad-pre__text', 'Chacun pour soi, ou en deux équipes ?')
      const sizeRow = put(body, 'div', 'pad-pre__sizes')
      const sizes = [0].concat(camps.sizes)
      sizeRow.dataset.count = String(sizes.length)
      const sizeBtns = sizes.map((t) => {
        const b = preButton(sizeRow, t ? t + ' contre ' + t : 'Chacun pour soi', () => pickSides(t))
        b.dataset.size = String(t)
        if (!chef) b.disabled = true
        return b
      })
      const box = put(body, 'div', 'pad-pre__camps')
      const cols = [0, 1].map((s) => {
        const col = put(box, 'div', 'pad-pre__camp')
        col.dataset.side = String(s)
        col.style.setProperty('--side', campColor(s))
        const head = put(col, 'p', 'pad-pre__camp-head')
        head.append(flag('pad-pre__flag'), el('span', 'pad-pre__camp-name', 'Équipe ' + (s + 1)))
        return { col, list: put(col, 'div', 'pad-pre__camp-list'), fill: put(col, 'p', 'pad-pre__camp-fill') }
      })
      // Une pastille par place de la manche qui vient, dans l'ordre de l'hôte ; update la range dans son camp.
      let picked = null
      const seats = camps.order.map((pid, rank) => {
        const k = String(pid)
        const name = camps.names[k] || (pid === state.pid ? 'Toi' : /^b/.test(k) ? 'Robot' : 'Joueur ' + (rank + 1))
        const b = el('button', 'pad-pre__seat', name)
        b.type = 'button'
        // Couleur de la place à l'écran, en néon d'Arcadian : un jeu à theme.players la traduit (seatColor).
        if (camps.colors[k]) b.style.setProperty('--seat', seatColor(camps.colors[k]))
        if (pid === state.pid) b.dataset.me = ''
        if (!chef) b.disabled = true
        else b.addEventListener('click', () => tapSeat(pid))
        return { pid, rank, b }
      })
      const tools = chef ? put(body, 'div', 'pad-pre__camp-tools') : null
      const mix = tools ? preButton(tools, 'Mélanger', () => mixCamps()) : null
      const line = put(body, 'p', 'pad-pre__camp-me')
      // Audit 2.11.3, 24 : une taille grisée dit pourquoi (l'écran nomme la raison exacte, la manette ne la reçoit pas).
      const offLine = chef ? put(body, 'p', 'pad-pre__hint pad-pre__off') : null
      const help = chef ? put(body, 'p', 'pad-pre__hint') : null

      // Premier appui : la pastille se marque ; second sur l'autre camp : échange (a × 8 + b) ; même camp : elle change.
      function tapSeat(pid) {
        const c = state.pre && state.pre.camps
        if (!c || !isChef() || !(c.t > 0)) return
        const side = (p) => c.side[String(p)]
        if (picked === null || picked === pid || side(picked) === side(pid) || side(pid) === undefined) {
          picked = picked === pid ? null : pid
        } else {
          const a = c.order.indexOf(picked)
          const b = c.order.indexOf(pid)
          if (a >= 0 && b >= 0) sendPick('swap', a * 8 + b)
          picked = null
        }
        update(state.pre)
      }

      function update(p) {
        const c = p.camps
        if (!c) return
        const t = chef ? wanted('sides', c.t) : c.t
        sizes.forEach((s, i) => {
          setOn(sizeBtns[i], s === t)
          if (chef) sizeBtns[i].disabled = c.off.includes(s)
        })
        showIf(box, t > 0)
        if (!(t > 0)) picked = null
        for (const seat of seats) {
          const s = c.side[String(seat.pid)]
          if (s === 0 || s === 1) cols[s].list.append(seat.b)
          else seat.b.remove()
          seat.b.classList.toggle('is-picked', seat.pid === picked)
        }
        cols.forEach((col, s) => {
          const missing = t > 0 ? Math.max(0, t - Object.values(c.side).filter((v) => v === s).length) : 0
          col.fill.textContent = missing ? '+ ' + missing + (missing > 1 ? ' robots' : ' robot') : ''
          showIf(col.fill, missing > 0)
        })
        if (mix) showIf(tools, t > 0)
        if (offLine) {
          offLine.textContent = c.off.some((x) => x > 0) ? 'Une taille grisée ne donne pas des équipes justes avec les joueurs présents.' : ''
          showIf(offLine, Boolean(offLine.textContent))
        }
        const mine = state.pid !== null ? c.side[String(state.pid)] : undefined
        line.textContent = !(t > 0) ? 'Chacun pour soi : pas d’équipes.'
          : mine === 0 || mine === 1 ? 'Tu joues dans l’Équipe ' + (mine + 1) + '.' : 'Tu regardes cette partie.'
        line.style.setProperty('--side', mine === 0 || mine === 1 ? campColor(mine) : '')
        if (help) {
          help.textContent = t > 0 ? (picked === null ? 'Touche deux joueurs d’équipes différentes pour les échanger.'
            : 'Touche un joueur de l’autre équipe.') : ''
          showIf(help, Boolean(help.textContent))
        }
      }
      return update
    }

    // Taille de camp choisie par le chef (0 : chacun pour soi) ; une taille grisée ne part pas.
    function pickSides(t) {
      const c = state.pre && state.pre.camps
      if (!c || !isChef() || c.off.includes(t) || wanted('sides', c.t) === t) return
      choose('sides', t, t)
    }

    // Nouveau tirage des camps : l'hôte redit la phase avec les camps tirés à nouveau.
    function mixCamps() {
      const c = state.pre && state.pre.camps
      if (c && isChef() && wanted('sides', c.t) > 0 && sendPick('mix', true)) shake(MIX_BUZZ_MS)
    }

    // Valeur en mots (décision 5) : libellé donné par le jeu (labels), sinon Oui/Non, le nombre, le libellé du choix.
    function optText(def, v) {
      if (v === undefined) return 'non réglé'
      if (def.type === 'set') return setText(def, v)
      if (def.labels && own(def.labels, String(v))) return def.labels[String(v)]
      if (def.type === 'toggle') return v ? 'Oui' : 'Non'
      if (def.type === 'range') return goldText(v)
      const c = def.choices ? def.choices.find((x) => x.v === v) : null
      return c ? c.label : preText(String(v), PRE_TEXT_MAX) || 'non réglé'
    }

    // v1.10 (§20.2) : libellé d'une case d'un `set` (labels du jeu, sinon son identifiant avec sa majuscule, comme
    // caseWord de l'écran : « Glace » des deux côtés).
    // NOTE 2026-12 (2.12.1) : demande du propriétaire (capture de « Départ » qui disait « Tous ») : le résumé d'un `set`
    //   nomme chaque case cochée, jointes par « + », « Aucune » si rien ; jamais « Tous » ni « 3 sur 6 », qui obligeaient
    //   à deviner lesquelles. Le mot « Aucune » vaut pour une liste de cases, quel que soit le nom de l'option.
    const caseText = (def, c) => (def.labels && own(def.labels, c.v) ? def.labels[c.v]
      : c.label.charAt(0).toUpperCase() + c.label.slice(1))
    function setText(def, mask) {
      const on = def.choices.filter((c, i) => mask & (1 << i))
      return on.length ? on.map((c) => caseText(def, c)).join(' + ') : 'Aucune'
    }
    // Un `set` de trois cases au plus se règle sur place, une case par choix (buildCases) ; au-delà, une tuile résume et
    // ouvre la liste des cases dans la feuille.
    const SET_INLINE_MAX = 3

    /* NOTE 2026-12 (2.12.1) : demande du propriétaire, « l'option poussée devrait être juste une case à cocher ». Case à
       cocher du téléphone, pour un oui/non et pour chaque case d'un `set` : un carré coché (✓) ou vide, lisible sans la
       couleur (WCAG 1.4.1), libellé toujours écrit, icône du jeu en plus s'il en dessine une, jamais seule ; role
       checkbox et aria-checked pour un lecteur d'écran. `main` (pad-pre__tile-value) porte le mot qui se lit d'abord,
       `sub` (pad-pre__tile-label) la ligne grise dessous. */
    function checkTile(grid, kind) {
      const tile = put(grid, 'button', 'pad-pre__tile pad-pre__check')
      tile.classList.add('pad-pre__check--' + kind)
      tile.type = 'button'
      tile.setAttribute('role', 'checkbox')
      const top = put(tile, 'span', 'pad-pre__check-top')
      const box = put(top, 'span', 'pad-pre__check-box')
      box.setAttribute('aria-hidden', 'true')
      const img = put(top, 'img', 'pad-pre__tile-art hidden')
      img.alt = ''
      const main = put(tile, 'span', 'pad-pre__tile-value')
      const sub = put(tile, 'span', 'pad-pre__tile-label')
      const mark = (on) => {
        tile.setAttribute('aria-checked', on ? 'true' : 'false')
        tile.dataset.on = on ? 'on' : 'off'
        box.textContent = on ? '✓' : ''
      }
      return { tile, img, main, sub, mark }
    }

    // La même case, en ligne de la feuille : carré, icône s'il y en a, libellé, et dessous ce que fait la case.
    function checkRow(list, label, said, art) {
      const node = put(list, 'button', 'pad-sheet__check')
      node.type = 'button'
      node.setAttribute('role', 'checkbox')
      const box = put(node, 'span', 'pad-pre__check-box')
      box.setAttribute('aria-hidden', 'true')
      const img = put(node, 'img', 'pad-sheet__check-art hidden')
      img.alt = ''
      setArt(img, art || '')
      const words = put(node, 'span', 'pad-sheet__check-words')
      put(words, 'span', 'pad-sheet__check-label', label)
      if (said) put(words, 'span', 'pad-sheet__check-hint', said)
      const mark = (on) => {
        node.setAttribute('aria-checked', on ? 'true' : 'false')
        node.dataset.on = on ? 'on' : 'off'
        box.textContent = on ? '✓' : ''
      }
      return { node, mark }
    }

    // Bornes d'un `set` dites en mots : « Choisis 1 case. », « Choisis de 1 à 3 cases. », '' sans borne utile.
    function setBounds(def) {
      if (def.min === 0 && def.max === def.choices.length) return ''
      const n = (k) => k + (k > 1 ? ' cases' : ' case')
      return 'Choisis ' + (def.min === def.max ? n(def.min) : def.min > 0 ? 'de ' + def.min + ' à ' + n(def.max) : n(def.max) + ' au plus') + '.'
    }

    // Appui sur une case d'un `set` : le masque entier part ; hors bornes, la case tremble et rien ne part.
    function flipCase(def, i, node, say) {
      const v = wanted('opt:' + def.key, state.pre ? state.pre.options[def.key] : undefined)
      const next = (Number.isInteger(v) ? v : 0) ^ (1 << i)
      if (bitCount(next) < def.min || bitCount(next) > def.max) {
        node.classList.remove('is-refused')
        void node.offsetWidth
        node.classList.add('is-refused')
        setTimeout(() => node.classList.remove('is-refused'), SET_REFUSE_MS)
        shake(MIX_BUZZ_MS)
        if (say) say(setBounds(def))
        return
      }
      choose('opt', [def.key, next], next)
    }

    // Les cases d'un petit `set`, une par choix, dans la grille des réglages ; le nom de l'option sous chacune.
    function buildCases(grid, def, chef, sayLock, tiles) {
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      def.choices.forEach((c, i) => {
        const cell = checkTile(grid, 'case')
        Object.assign(cell.tile.dataset, { key: def.key, type: 'case', case: c.v })
        cell.main.textContent = caseText(def, c)
        cell.sub.textContent = def.label
        setArt(cell.img, artUrl('opt:' + def.key + '=' + c.v))
        if (!chef) cell.tile.setAttribute('aria-disabled', 'true')
        const explain = () => tipOption(def, value())
        tipMark(cell.tile, explain)
        cell.tile.addEventListener('click', () => {
          const said = hintFor(def, c.v)
          sayLock(said ? caseText(def, c) + ' : ' + said : def.hint || def.label)
          if (!chef || !state.pre || !isChef()) return explain()
          flipCase(def, i, cell.tile, sayLock)
        })
        tiles.push(() => {
          const v = value()
          const on = Number.isInteger(v) && Boolean(v & (1 << i))
          cell.mark(on)
          cell.tile.setAttribute('aria-label', def.label + ' : ' + caseText(def, c))
          const d = def.def
          if (Number.isInteger(d) && Number.isInteger(v) && Boolean(d & (1 << i)) !== on) cell.tile.dataset.changed = ''
          else delete cell.tile.dataset.changed
        })
      })
    }

    // Icône d'un réglage : celle de sa valeur (opt:<clé>=<valeur>) d'abord, sinon celle du réglage (opt:<clé>). Un `set`
    // n'a pas d'image de valeur (un masque n'est pas une case) : seulement la sienne.
    const optArt = (def, v) => (v !== undefined && def.type !== 'set' && artUrl('opt:' + def.key + '=' + String(v)))
      || artUrl('opt:' + def.key)

    // v1.10 (J6, §20.4) : « 2 · 4 · 8 joueurs » sous une valeur qui a ses effectifs justes ; « À 2 seulement » (« À 2 ou
    // 4 seulement ») pour une valeur grisée. '' sans table pour cette valeur.
    function fairText(def, v) {
      const list = def.fair && own(def.fair, String(v)) ? def.fair[String(v)] : null
      if (def.off && def.off.has(String(v))) {
        if (!list) return 'Indisponible'
        return 'À ' + (list.length > 1 ? list.slice(0, -1).join(', ') + ' ou ' + list[list.length - 1] : list[0]) + ' seulement'
      }
      return list ? list.join(' · ') + (list.length === 1 && list[0] === 1 ? ' joueur' : ' joueurs') : ''
    }
    const isOff = (def, v) => Boolean(def.off && def.off.has(String(v)))

    // Réglages montrés : ceux du mode choisi (modes, v1.9), jamais le partage de la cagnotte d'un jeu qui mise, qui se
    // choisit aux Mises (décision 5) ; un groupe après l'autre, dans l'ordre où le jeu les déclare.
    function shownDefs(pre) {
      const defs = pre.optDefs.filter((d) => (!d.modes || !pre.variant || d.modes.includes(pre.variant))
        && !(pre.bet && d.key === POT_OPTION))
      const groups = []
      for (const d of defs) if (!groups.includes(d.group)) groups.push(d.group)
      return groups.map((name) => ({ name, defs: defs.filter((d) => d.group === name) }))
    }

    /* Réglages (décisions 2 et 5) : des tuiles illustrées rangées par groupe, valeur en mots, libellé dessous, aide en bas.
       Le chef touche : un oui/non bascule sur place, un choix, un nombre ou un texte ouvre la feuille de valeurs. Les
       autres voient les mêmes tuiles sans pouvoir les changer ; toucher l'une d'elles en montre l'aide. data-changed :
       valeur différente du défaut que dit l'hôte. */
    function buildReglages(body, chef, pre) {
      put(body, 'p', 'pad-pre__text', chef ? 'Touche un réglage pour le changer.' : 'Le chef de partie règle la partie.')
      const tiles = []
      const hint = el('p', 'pad-pre__hint')
      // Audit 2.11.3, 18 : chez les autres, l'aide dit aussi qu'ils ne peuvent pas changer le réglage.
      const locked = chef ? '' : ' Seul le chef de partie le change.'
      const withLock = (t) => (locked ? (/[.!?…]$/.test(t) ? t : t + '.') + locked : t)
      const showHint = (def) => { hint.textContent = withLock(def.hint || def.label) }
      // v1.10 (J7, §20.5) : rangée « Préréglage » en tête, une tuile qui dit le préréglage tenu, ou « Perso » ; le chef
      // l'ouvre sur la feuille des préréglages (openPresets), les autres en lisent l'aide.
      if (pre.preset) {
        const grid = put(body, 'div', 'pad-pre__tiles pad-pre__presets')
        const tile = put(grid, 'button', 'pad-pre__tile pad-pre__preset')
        tile.type = 'button'
        Object.assign(tile.dataset, { key: 'preset', type: 'preset' })
        const img = put(tile, 'img', 'pad-pre__tile-art hidden')
        img.alt = ''
        const val = put(tile, 'span', 'pad-pre__tile-value')
        put(tile, 'span', 'pad-pre__tile-label', 'Préréglage')
        if (!chef) tile.setAttribute('aria-disabled', 'true')
        const current = () => {
          const p = state.pre && state.pre.preset
          const id = p ? wanted('opt:preset', p.cur) : null
          return p ? p.list.find((q) => q.id === id) || null : null
        }
        tipMark(tile, () => { const q = current(); openTip('Préréglage', [SDK_TIPS.preset, q ? q.label + (q.hint ? ' : ' + q.hint : '') : 'Perso']) })
        tile.addEventListener('click', () => {
          const q = current()
          hint.textContent = withLock(q ? q.hint || q.label : 'Réglages faits à la main.')
          if (chef && state.pre && state.pre.preset && isChef()) openPresets()
        })
        tiles.push(() => {
          const q = current()
          val.textContent = q ? q.label : 'Perso'
          setArt(img, q ? artUrl('preset:' + q.id) : '')
          tile.setAttribute('aria-label', 'Préréglage : ' + val.textContent)
          if (q) delete tile.dataset.changed
          else tile.dataset.changed = ''
        })
      }
      // NOTE 2026-12 (relevé des styles du lot SDK v1.10, 844 × 390) : couchée, la tuile « Préréglage » prend deux
      // places de huit ; de 15 à 16 réglages, un troisième rang faisait défiler l'étape. data-crowd passe à neuf colonnes.
      const shown = shownDefs(pre)
      if (pre.preset && shown.reduce((n, g) => n + g.defs.length, 0) > 14) body.dataset.crowd = ''
      for (const group of shown) {
        if (group.name) put(body, 'p', 'pad-pre__group', group.name)
        const grid = put(body, 'div', 'pad-pre__tiles')
        for (const def of group.defs) {
          if (def.type === 'set' && def.choices.length <= SET_INLINE_MAX) {
            buildCases(grid, def, chef, (t) => { hint.textContent = withLock(t) }, tiles)
            continue
          }
          const key = 'opt:' + def.key
          const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
          // NOTE 2026-12 (2.12.1) : un oui/non est une case à cocher (checkTile) : coche, nom de l'option, valeur en mots ;
          //   plus d'interrupteur sans mot. Les autres réglages gardent leur tuile, valeur dessus, nom dessous.
          const check = def.type === 'toggle' ? checkTile(grid, 'opt') : null
          const tile = check ? check.tile : put(grid, 'button', 'pad-pre__tile')
          tile.type = 'button'
          Object.assign(tile.dataset, { key: def.key, type: def.type })
          const img = check ? check.img : put(tile, 'img', 'pad-pre__tile-art hidden')
          img.alt = ''
          const val = check ? check.main : put(tile, 'span', 'pad-pre__tile-value')
          if (check) check.sub.textContent = def.label
          else put(tile, 'span', 'pad-pre__tile-label', def.label)
          const fixed = def.type === 'color' && !def.choices.length
          if (!chef || fixed) tile.setAttribute('aria-disabled', 'true')
          // v1.14 (§23.6) : « ? » et appui long : le réglage, sa valeur et ce qu'elle change (hints, vh).
          const explain = () => tipOption(def, value())
          tipMark(tile, explain)
          tile.addEventListener('click', () => {
            showHint(def)
            if (!chef || fixed || !state.pre || !isChef()) return explain()
            if (def.type === 'toggle') {
              const v = value()
              choose('opt', [def.key, v !== true], v !== true)
            } else {
              openSheet(def)
            }
          })
          tiles.push(() => {
            const v = value()
            val.textContent = optText(def, v)
            setArt(img, optArt(def, v))
            if (check) check.mark(v === true)
            tile.setAttribute('aria-label', def.label + ' : ' + optText(def, v))
            if (def.def !== undefined && v !== undefined && v !== def.def) tile.dataset.changed = ''
            else delete tile.dataset.changed
          })
        }
      }
      if (!tiles.length) put(body, 'p', 'pad-pre__value', 'Rien à régler dans ce mode.')
      body.append(hint)
      const marked = chef && pre.optDefs.some((d) => d.def !== undefined)
      hint.textContent = marked ? 'Un réglage marqué n’est plus celui par défaut.' : ''
      showIf(hint, Boolean(hint.textContent) || tiles.length > 0)
      return () => tiles.forEach((update) => update())
    }

    // Petite plage (12 valeurs au plus) : une case par valeur ; au-delà, −10, −1, la valeur, +1, +10.
    const SHEET_RANGE_LIST = 12

    /* Feuille de valeurs du chef (décision 5) : une case illustrée par valeur, la valeur tenue allumée. Toucher une case
       règle et referme ; un nombre en grande plage se règle pas à pas, feuille ouverte. Elle suit la valeur que redit
       l'hôte (sheetUi.update) et se ferme à tout changement d'étape, de chef ou de forme des réglages (renderPre). */
    function openSheet(def) {
      closeSheet()
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      const set = (v, close) => {
        if (state.pre && isChef() && v !== value()) choose('opt', [def.key, v], v)
        if (close) closeSheet()
      }
      const body = view.sheetBody
      body.replaceChildren()
      view.sheetTitle.textContent = def.label
      view.sheetHint.textContent = def.hint
      showIf(view.sheetHint, Boolean(def.hint))
      setArt(view.sheetArt, artUrl('opt:' + def.key))
      view.sheet.dataset.type = def.type
      const updates = []
      const span = def.type === 'range' ? def.max - def.min : 0
      if (def.type === 'text') {
        const input = put(body, 'input', 'input pad-sheet__input')
        Object.assign(input, { type: 'text', maxLength: def.max, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' })
        // La page entière refuse la sélection (controller.css) ; sur iPhone, un champ ainsi bloqué ne prend plus le texte.
        input.style.webkitUserSelect = input.style.userSelect = 'text'
        const v = value()
        input.value = typeof v === 'string' ? v : ''
        const ok = put(body, 'button', 'btn btn--primary pad-sheet__ok', 'Valider')
        ok.type = 'button'
        ok.addEventListener('click', () => set(input.value.slice(0, def.max), true))
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') set(input.value.slice(0, def.max), true) })
      } else if (def.type === 'range' && span >= SHEET_RANGE_LIST) {
        const row = put(body, 'div', 'pad-sheet__stepper')
        const steps = span >= 20 ? [-10, -1, 1, 10] : [-1, 1]
        const shown = el('span', 'pad-sheet__number')
        const bs = steps.map((d) => {
          if (d === 1) row.append(shown)
          const b = put(row, 'button', 'btn pad-sheet__step', (d < 0 ? '−' : '+') + Math.abs(d))
          b.type = 'button'
          b.addEventListener('click', () => {
            const v = value()
            let next = Math.max(def.min, Math.min(def.max, (Number.isInteger(v) ? v : def.min) + d))
            // v1.10 (J6) : une valeur grisée se saute, comme les flèches de l'écran ; l'hôte en ignorerait le pick.
            while (isOff(live(), next) && next + Math.sign(d) >= def.min && next + Math.sign(d) <= def.max) next += Math.sign(d)
            if (!isOff(live(), next)) set(next, false)
          })
          return b
        })
        // v1.10 : une grande plage ne montre pas chaque valeur ; la ligne des effectifs dit ceux de la valeur tenue.
        const fair = put(body, 'p', 'pad-sheet__fair')
        updates.push(() => {
          const v = value()
          shown.textContent = optText(def, v)
          steps.forEach((d, i) => { bs[i].disabled = Number.isInteger(v) && (d < 0 ? v <= def.min : v >= def.max) })
          fair.textContent = v === undefined ? '' : fairText(live(), v)
          showIf(fair, Boolean(fair.textContent))
        })
      } else if (def.type === 'set') {
        // v1.10 (§20.2) : chaque appui envoie le masque entier, feuille ouverte ; hors bornes (min, max), rien ne part,
        // la case tremble (flipCase). NOTE 2026-12 (2.12.1) : une liste de cases à cocher, une par ligne, libellé écrit et
        // ce que fait la case (hints), icône du jeu en plus ; plus de grille d'icônes dont le mot pouvait manquer.
        const list = put(body, 'div', 'pad-sheet__checks')
        list.setAttribute('role', 'group')
        list.setAttribute('aria-label', def.label)
        const bounds = put(body, 'p', 'pad-sheet__bounds')
        bounds.textContent = setBounds(def) || 'Coche ou décoche chaque case.'
        const rows = def.choices.map((c, i) => {
          const row = checkRow(list, caseText(def, c), hintFor(def, c.v), artUrl('opt:' + def.key + '=' + c.v))
          row.node.classList.add('pad-sheet__case')
          row.node.addEventListener('click', () => {
            if (state.pre && isChef()) flipCase(def, i, row.node, (t) => { bounds.textContent = t })
          })
          return row
        })
        updates.push(() => {
          const v = value()
          def.choices.forEach((c, i) => rows[i].mark(Number.isInteger(v) && Boolean(v & (1 << i))))
        })
        const ok = put(body, 'button', 'btn btn--primary pad-sheet__ok', 'Valider')
        ok.type = 'button'
        ok.addEventListener('click', () => closeSheet())
      } else {
        const values = def.type === 'toggle' ? [true, false]
          : def.type === 'range' ? Array.from({ length: span + 1 }, (_, i) => def.min + i) : def.choices.map((c) => c.v)
        const grid = put(body, 'div', 'pad-sheet__choices')
        grid.dataset.count = String(values.length)
        // v1.10 (J6) : effectifs justes de chaque valeur, ou « À 2 seulement » si elle est grisée ; la table et les
        // valeurs grisées se relisent dans la dernière data.pre (live), l'hôte les change à chaque arrivée.
        const fairs = []
        const bs = values.map((v) => {
          const b = put(grid, 'button', 'pad-sheet__choice')
          b.type = 'button'
          const img = put(b, 'img', 'pad-sheet__choice-art hidden')
          img.alt = ''
          setArt(img, artUrl('opt:' + def.key + '=' + String(v)))
          put(b, 'span', 'pad-sheet__choice-label', optText(def, v))
          // v1.14 (§23.6, backlog n° 8) : ce que change chaque valeur, quand le jeu l'écrit (hints de l'index, vh).
          const said = hintFor(def, v)
          if (said) put(b, 'span', 'pad-sheet__choice-hint', said)
          fairs.push(put(b, 'span', 'pad-sheet__choice-fair'))
          b.addEventListener('click', () => { if (!isOff(live(), v)) set(v, true) })
          return b
        })
        updates.push(() => {
          const v = value()
          const d = live()
          values.forEach((x, i) => {
            setOn(bs[i], x === v)
            // La valeur tenue reste allumée même grisée : l'hôte la ramène lui-même au défaut (§20.4).
            bs[i].disabled = isOff(d, x) && x !== v
            if (isOff(d, x)) bs[i].dataset.off = ''
            else delete bs[i].dataset.off
            fairs[i].textContent = fairText(d, x)
            showIf(fairs[i], Boolean(fairs[i].textContent))
          })
        })
      }
      sheetUi = { key: def.key, update: () => updates.forEach((u) => u()) }
      sheetUi.update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      body.scrollTop = 0
    }

    /* v1.10 (J7, §20.5) : feuille des préréglages du chef, une case illustrée (preset:<id>) par préréglage, son aide
       dessous ; un préréglage grisé (hors effectif, robots d'appoint comptés) ne part pas. Toucher pose ses valeurs
       chez l'hôte (pick opt ['preset', id]) et referme. */
    function openPresets() {
      closeSheet()
      const p0 = state.pre && state.pre.preset
      if (!p0) return
      const body = view.sheetBody
      body.replaceChildren()
      view.sheetTitle.textContent = 'Préréglage'
      view.sheetHint.textContent = 'Un choix pose tous les réglages à la fois ; tu peux ensuite les retoucher.'
      showIf(view.sheetHint, true)
      setArt(view.sheetArt, '')
      view.sheet.dataset.type = 'preset'
      const grid = put(body, 'div', 'pad-sheet__choices pad-sheet__presets')
      grid.dataset.count = String(p0.list.length)
      const items = p0.list.map((q) => {
        const b = put(grid, 'button', 'pad-sheet__choice')
        b.type = 'button'
        const img = put(b, 'img', 'pad-sheet__choice-art hidden')
        img.alt = ''
        setArt(img, artUrl('preset:' + q.id))
        put(b, 'span', 'pad-sheet__choice-label', q.label)
        const hint = put(b, 'span', 'pad-sheet__choice-fair', q.hint)
        showIf(hint, Boolean(q.hint))
        b.addEventListener('click', () => {
          const p = state.pre && state.pre.preset
          const now = p ? p.list.find((x) => x.id === q.id) : null
          if (!now || now.off || !isChef()) return
          if (wanted('opt:preset', p.cur) !== q.id) choose('opt', ['preset', q.id], q.id)
          closeSheet()
        })
        return { id: q.id, b }
      })
      sheetUi = {
        key: 'preset',
        update: () => {
          const p = state.pre && state.pre.preset
          if (!p) return closeSheet()
          const cur = wanted('opt:preset', p.cur)
          for (const { id, b } of items) {
            const now = p.list.find((x) => x.id === id)
            setOn(b, id === cur)
            b.disabled = !now || (now.off && id !== cur)
            if (now && now.off) b.dataset.off = ''
            else delete b.dataset.off
          }
        },
      }
      sheetUi.update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      body.scrollTop = 0
    }

    function closeSheet() {
      if (!sheetUi && view.sheet.hidden) return
      if (sheetUi && sheetUi.kind === 'cast') castDrop('sheet')
      sheetUi = null
      showIf(view.sheet, false)
      delete root.dataset.sheet
      view.sheetBody.replaceChildren()
    }

    /* Mises (décisions 3 et 5) : en haut la mise commune et ce que reçoit chaque rang (bets.shares), puis, pour le chef,
       les pas de la mise et le partage de la cagnotte, qui ne se choisit qu'ici ; en bas son or, son grade, son XP, ses
       victoires et défaites, puis « Je mise » ou « Je passe ». Qui ne peut pas miser (sans compte, sans or, au banc) lit
       une carte « Pour la gloire » à la place de boutons grisés. */
    function buildMises(body, chef) {
      // NOTE 2026-12 (audit 2.11.3, 5) : le chef règle la mise pour tous et répond pour lui sur le même écran ; deux
      //   intertitres séparent les deux, pour qu'il voie que « Je mise » ne concerne que lui.
      const forAll = chef ? put(body, 'p', 'pad-pre__group', 'Pour tous') : null
      const betLine = put(body, 'p', 'pad-pre__bet')
      const potLine = put(body, 'p', 'pad-pre__potline')
      const rows = chef ? [put(body, 'div', 'pad-pre__steps'), put(body, 'div', 'pad-pre__steps')] : []
      // v1.13 (§22.6) : data-aim range les pas de mise et les deux cagnottes dans l'ordre de aimTargets.
      const steps = rows.length ? PRE_BET_STEPS.map((d) => aimed(preButton(rows[d < 0 ? 0 : 1], signedText(d), () => bump(d)), 'bet:' + d)) : []
      const capLine = chef ? put(body, 'p', 'pad-pre__cap') : null
      const potRow = chef ? put(body, 'div', 'pad-pre__pot') : null
      const potIds = Object.keys(POT_NAMES)
      const POT_BUTTONS = { rangs: 'Par rangs', gagnant: 'Au gagnant' }
      const pots = potRow ? potIds.map((pot) => aimed(preButton(potRow, POT_BUTTONS[pot], () => setPot(pot)), 'pot:' + pot)) : []
      const forMe = chef ? put(body, 'p', 'pad-pre__group', 'Pour toi') : null
      const me = put(body, 'div', 'pad-pre__me')
      const goldLine = put(me, 'p', 'pad-pre__gold')
      const gradeLine = put(me, 'p', 'pad-pre__grade')
      const recordLine = put(me, 'p', 'pad-pre__record')
      const gainsLine = put(body, 'p', 'pad-pre__gains')
      const row = put(body, 'div', 'pad-pre__follow')
      const yes = preButton(row, 'Je mise', () => setFollow(true))
      // Audit 2.11.3, 9 : « Je ne mise pas », jamais un « passer » de plus à côté de « Laisser ma place ».
      const no = preButton(row, 'Je ne mise pas', () => setFollow(false))
      const glory = put(body, 'div', 'pad-pre__glory')
      put(glory, 'p', 'pad-pre__glory-title', 'Pour la gloire')
      const gloryText = put(glory, 'p', 'pad-pre__glory-text')
      const status = put(body, 'p', 'pad-pre__status')
      status.setAttribute('role', 'status')
      return (p) => {
        const bet = p.bet
        const pot = bet ? wanted('opt:pot', bet.pot) : ''
        pots.forEach((b, i) => setOn(b, potIds[i] === pot))
        const prof = myProfile()
        const pid = String(state.pid)
        showIf(me, Boolean(prof))
        if (forAll) showIf(forAll, Boolean(p.bet))
        if (prof) {
          goldLine.textContent = 'Ton or : ' + goldText(prof.gold)
          const grade = typeof prof.grade === 'number' ? 'Grade ' + goldText(prof.grade) : prof.grade
          gradeLine.textContent = [grade, 'XP ' + goldText(prof.xp) + (prof.next ? ' / ' + goldText(prof.next) : '')].filter(Boolean).join(' · ')
          recordLine.textContent = plural(prof.wins, 'victoire') + ' · ' + plural(prof.losses, 'défaite')
        }
        for (const node of rows.concat([capLine, potRow, potLine, gainsLine, row, glory, status])) if (node) showIf(node, Boolean(bet))
        // v1.10 (§20.7) : en camps, le partage ne se choisit pas, ses boutons disparaissent.
        if (potRow && bet && bet.pot === POT_CAMPS) showIf(potRow, false)
        if (!bet) {
          betLine.textContent = 'Pas de mise dans ce mode.'
          return
        }
        const amount = wanted('bet', bet.amount)
        betLine.textContent = 'Mise commune : ' + goldText(amount) + ' or'
        steps.forEach((b, i) => { b.disabled = PRE_BET_STEPS[i] < 0 ? amount <= 0 : amount >= bet.max })
        if (capLine) capLine.textContent = 'Plafond : ' + goldText(bet.max) + ' or, l’or du plus pauvre des miseurs'
        // Réponse de ce téléphone : celle qu'il vient de toucher, sinon celle que tient l'hôte (absente : pas de réponse).
        const mine = wanted('follow', p.follow[pid])
        const able = Boolean(prof) && !state.bench && prof.gold >= amount
        // L'hôte compte ce téléphone s'il suit ou n'a pas répondu, avec assez d'or pour la mise qu'il tient, hors banc.
        const others = preOthers(bet, Boolean(prof) && !state.bench && prof.gold >= bet.amount && p.follow[pid] !== false)
        const inPot = able && mine !== false
        const count = others + (inPot ? 1 : 0)
        const asIf = others + (able ? 1 : 0)
        if (pot === POT_CAMPS) {
          // X3 : la cagnotte va au camp gagnant, en parts égales entre ses miseurs (arrondies au-dessous) ; à égalité
          // des camps, ou si le camp gagnant n'a pas de miseur, chacun reprend sa mise.
          const mates = campBettors(p, amount) + (able ? 1 : 0)
          const share = mates > 0 ? Math.floor(amount * asIf / mates) : 0
          potLine.textContent = 'L’équipe gagnante se partage la cagnotte'
            + (amount > 0 && count >= 2 ? ' : ' + goldText(amount * count) + ' or.' : '.')
          gainsLine.textContent = amount === 0 ? 'Mise à 0 : rien en jeu.'
            : !able ? ''
              : (inPot ? 'Ta part' : 'Si tu mises, ta part') + ' si ton équipe gagne : ' + goldText(share) + ' or ('
                + signedText(share - amount) + ').'
        } else {
          potLine.textContent = amount === 0 || count < 2 ? 'Cagnotte ' + POT_NAMES[pot]
            : 'Cagnotte ' + goldText(amount * count) + ' or, ' + POT_NAMES[pot] + ' : ' + potText(amount, count, pot, bet.shares)
          gainsLine.textContent = amount === 0 ? 'Mise à 0 : rien en jeu.'
            : !able ? ''
              : asIf < 2 ? 'Seul à miser, ta mise te reviendrait.'
                : (inPot ? 'Tes gains possibles' : 'Si tu mises') + ' : ' + gainsText(preGains(amount, asIf, pot, bet.shares))
        }
        showIf(gainsLine, Boolean(gainsLine.textContent))
        const canAnswer = able && amount > 0
        showIf(row, canAnswer)
        // Audit 2.11.3, 6 : sans réponse, l'hôte compte ce joueur comme miseur ; « Je mise » le montre allumé.
        setOn(yes, mine === true || (mine === undefined && canAnswer))
        if (forMe) showIf(forMe, Boolean(prof) || canAnswer)
        setOn(no, mine === false)
        gloryText.textContent = canAnswer ? ''
          : state.bench ? 'Tu regardes la prochaine manche : pas de mise pour toi.'
            : amount === 0 ? 'Rien en jeu : on joue pour la gloire.'
              : !prof ? (player.current() ? 'Sans or sur cette place, tu joues hors cagnotte.'
                : saving() ? 'Connecte-toi avec Google, plus bas, pour miser ton or.' : 'Sans compte Google, tu joues hors cagnotte.')
                : 'Pas assez d’or pour suivre : tu joues hors cagnotte.'
        showIf(glory, Boolean(gloryText.textContent))
        status.textContent = !canAnswer ? ''
          : mine === true ? 'Tu mises ' + goldText(amount) + ' or.'
            : mine === false ? 'Tu ne mises pas : tu joues hors cagnotte.'
              : 'Tu mises ' + goldText(amount) + ' or si tu ne réponds pas. Touche « Je ne mise pas » pour garder ton or.'
        showIf(status, Boolean(status.textContent))
      }
    }

    // v1.10 : miseurs de son camp autres que ce téléphone, d'après ce que dit l'hôte (camp, réponse, or) : même compte
    // que bettors() de shell.js, place par place ; 0 hors camps.
    function campBettors(p, amount) {
      const c = p.camps
      const me = state.pid !== null ? String(state.pid) : ''
      const side = c && me ? c.side[me] : undefined
      if (side !== 0 && side !== 1) return 0
      return Object.keys(c.side).filter((k) => k !== me && c.side[k] === side && p.follow[k] !== false
        && p.profiles[k] && p.profiles[k].gold >= amount).length
    }

    // Variation de la mise commune (chef) : la valeur montrée suit aussitôt, bornée comme l'hôte la bornera.
    function bump(d) {
      const bet = state.pre && state.pre.bet
      if (!bet || !isChef()) return
      const from = wanted('bet', bet.amount)
      const to = Math.max(0, Math.min(bet.max, from + d))
      if (to !== from) choose('bet', d, to)
    }

    function setFollow(on) {
      const pre = state.pre
      if (!pre || !pre.bet || state.bench) return
      if (wanted('follow', pre.follow[String(state.pid)]) !== on) choose('follow', on, on)
    }

    function setPot(pot) {
      const bet = state.pre && state.pre.bet
      if (bet && isChef() && own(POT_NAMES, pot) && wanted('opt:pot', bet.pot) !== pot) choose('opt', ['pot', pot], pot)
    }

    // Dernière étape : l'écran montre la fiche, les prêts et « Lancer la partie » ; le « Je suis prêt » de la fiche
    // (§15.5) sert ici, quand le relais le garde. NOTE 2026-12 (audit 2.11.3, 22) : le chef lit combien sont prêts
    // (data.pre.ready, lui compté prêt comme le fait l'écran), au-dessus de son bouton, sans lever les yeux.
    function buildPret(body, chef) {
      const text = put(body, 'p', 'pad-pre__text')
      // v1.14 (§23.4, backlog n° 14) : « 3 prêts sur 4 · on attend LÉA » sur chaque téléphone, plus seulement chez le chef,
      //   et qui a quitté la page ; la phrase des règles changées vit dans la tête du panneau (renderRules).
      const readyLine = put(body, 'p', 'pad-pre__value pad-pre__count')
      readyLine.setAttribute('aria-live', 'polite')
      const awayLine = put(body, 'p', 'pad-pre__hint pad-pre__away')
      const modeLine = put(body, 'p', 'pad-pre__value')
      // v1.9 : les réglages que le chef a changés (défaut dit par l'hôte), trois au plus, sous le mode.
      const changedLine = put(body, 'p', 'pad-pre__changed')
      const betLine = put(body, 'p', 'pad-pre__value')
      return (p) => {
        // Audit 2.11.3, 20 : au banc, on regarde et on joue ensuite ; rien ne « va commencer » pour soi. NOTE 2026-12
        //   (2.12.1) : le banc dure une manche, pas la partie (« cette partie… la suivante » faisait croire à une partie
        //   entière à regarder) : même phrase que BENCH_NEXT.
        text.textContent = chef ? 'Tout est réglé : lance la partie quand tout le monde est prêt.'
          : canReady() ? 'Tout est réglé : essaie la manette, puis dis que tu es prêt.'
            : state.bench ? BENCH_NEXT
              : 'Tout est réglé : regarde l’écran, la partie va commencer.'
        const r = readyState(p)
        readyLine.textContent = r.text
        showIf(readyLine, Boolean(r.text))
        awayLine.textContent = r.away
        showIf(awayLine, Boolean(r.away))
        const v = p.variants.find((x) => x.id === p.variant)
        modeLine.textContent = v ? 'Mode : ' + v.label : ''
        const changed = shownDefs(p).flatMap((g) => g.defs)
          .filter((d) => d.def !== undefined && own(p.options, d.key) && p.options[d.key] !== d.def)
        changedLine.textContent = changed.slice(0, 3).map((d) => d.label + ' : ' + optText(d, p.options[d.key])).join(' · ')
        showIf(changedLine, Boolean(changedLine.textContent))
        const prof = myProfile()
        const bet = p.bet && p.bet.amount > 0 ? p.bet : null
        const stake = Boolean(bet && prof && !state.bench && prof.gold >= bet.amount && p.follow[String(state.pid)] !== false)
        // Audit 2.11.3, 27 : seul miseur, la mise revient à son auteur ; ne pas dire « Tu mises » comme si elle partait.
        betLine.textContent = !bet ? '' : !stake ? 'Tu joues hors cagnotte.'
          : bet.count < 2 ? 'Seul à miser : ta mise te sera rendue.' : 'Tu mises ' + goldText(bet.amount) + ' or.'
        for (const line of [modeLine, betLine]) line.classList.toggle('hidden', !line.textContent)
      }
    }

    /* v1.14 (§23.4, backlog n° 14) : qui est prêt, sur chaque téléphone. Le chef compte prêt (n° 5) ; en foule, le seul
       nombre (readyN). Les pseudos viennent de data.pre.names (§23.5), sinon des équipes, sinon du numéro de place. */
    function nameOfPid(p, pid) {
      const k = String(pid)
      return p.names[k] || (p.camps && p.camps.names[k]) || (p.seats && p.seats[k] ? 'Joueur ' + p.seats[k] : 'un joueur')
    }
    const andList = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' et ' + list[list.length - 1] : list[0] || '')

    function readyState(p) {
      if (p.readyN !== null && !p.seats) return { text: p.readyN + (p.readyN > 1 ? ' prêts' : ' prêt'), away: '', missing: 0 }
      const seated = p.seats ? Object.keys(p.seats).map(Number) : []
      if (seated.length < 2) return { text: '', away: '', missing: 0 }
      const waiting = seated.filter((pid) => pid !== p.chef && !p.ready.includes(pid))
      const done = seated.length - waiting.length
      let text = done + (done > 1 ? ' prêts' : ' prêt') + ' sur ' + seated.length
      // « on attend toi » ne se dit pas : seul, « on t'attend » ; avec d'autres, « toi » en dernier.
      const others = waiting.filter((pid) => pid !== state.pid).map((pid) => nameOfPid(p, pid))
      const me = others.length < waiting.length
      if (waiting.length > 3) text += ' · on attend ' + waiting.length + ' joueurs'
      else if (me && !others.length) text += ' · on t’attend'
      else if (waiting.length) text += ' · on attend ' + andList(me ? others.concat('toi') : others)
      const away = p.away.filter((pid) => pid !== state.pid && seated.includes(pid)).map((pid) => nameOfPid(p, pid))
      return { text, away: away.length ? andList(away) + (away.length > 1 ? ' ont quitté la page' : ' a quitté la page') : '', missing: waiting.length }
    }

    /* v1.14 (§23.4) : « Je suis prêt » pressé sur une révision des règles ; quand l'hôte en annonce une autre, le relais a
       déjà remis ce téléphone « pas prêt » (rdy off) : la manette dit pourquoi, 6 s, avec le nom du chef. */
    function noteRules(pre) {
      if (pre.rev === null || state.readyRev === null || state.readyRev === undefined || pre.rev === state.readyRev) return
      state.readyRev = null
      if (isChef()) return
      const who = pre.chef !== null && !pre.solo ? pre.chefName || nameOfPid(pre, pre.chef) : ''
      view.preRules.textContent = who ? who + ' a changé les règles : vérifie, puis « Je suis prêt ».'
        : 'Les règles ont changé : vérifie, puis « Je suis prêt ».'
      showIf(view.preRules, true)
      clearTimeout(state.rulesTimer)
      state.rulesTimer = setTimeout(() => showIf(view.preRules, false), RULES_MS)
      shake(BRIEF_BUZZ_MS)
    }

    /* v1.14 (§23.6) : explication dans la feuille (pad-sheet), ouverte par la pastille « ? » ou un appui long de 500 ms.
       Rien ne part vers l'hôte ; elle se ferme au changement d'étape (renderPre). */
    function openTip(title, lines, art) {
      closeSheet()
      view.sheetBody.replaceChildren()
      view.sheetTitle.textContent = title
      showIf(view.sheetHint, false)
      setArt(view.sheetArt, art || '')
      view.sheet.dataset.type = 'tip'
      for (const line of lines) if (line) put(view.sheetBody, 'p', 'pad-sheet__tip', line)
      sheetUi = { kind: 'tip', update: () => {} }
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      try { view.sheetClose.focus({ preventScroll: true }) } catch (err) { /* navigateur ancien */ }
    }

    // Texte d'une valeur : hints de l'index (jeu officiel, toutes les valeurs), sinon vh de l'hôte (la valeur tenue).
    function hintFor(def, v) {
      const off = state.game ? officialOf(state.game.slug) : null
      const table = off && off.hints ? off.hints[def.key] : null
      if (table && own(table, String(v))) return table[String(v)]
      return state.pre && v === state.pre.options[def.key] ? def.vh || '' : ''
    }

    function tipOption(def, v) {
      // NOTE 2026-12 (2.12.1) : un `set` montre chacune de ses cases, cochée (✓) ou vide, avec son libellé et ce qu'elle
      //   fait, en lecture seule : « Valeur choisie : Tous » ne disait pas lesquelles ; un oui/non dit « Case cochée ».
      if (def.type === 'set') {
        openTip(def.label, [def.hint, 'Cases cochées : ' + optText(def, v)], artUrl('opt:' + def.key))
        const list = put(view.sheetBody, 'div', 'pad-sheet__checks')
        def.choices.forEach((c, i) => {
          const row = checkRow(list, caseText(def, c), hintFor(def, c.v), artUrl('opt:' + def.key + '=' + c.v))
          row.node.setAttribute('aria-disabled', 'true')
          row.node.tabIndex = -1
          row.mark(Number.isInteger(v) && Boolean(v & (1 << i)))
        })
        return
      }
      const said = def.type === 'toggle' && v !== undefined ? (v ? 'Case cochée : ' : 'Case vide : ') + optText(def, v)
        : 'Valeur choisie : ' + optText(def, v)
      openTip(def.label, [def.hint, said, v === undefined ? '' : hintFor(def, v)],
        v === undefined ? '' : artUrl('opt:' + def.key + '=' + String(v)) || artUrl('opt:' + def.key))
    }

    // NOTE 2026-12 (perso) : l'explication de l'étape Persos a la clé `persos` du §28.11, pas `step:persos`.
    const tipStep = (st, done) => openTip(PRE_STEP_NAMES[st], [SDK_TIPS['step:' + st] || SDK_TIPS[st], done ? SDK_TIPS['step:done'] : ''])

    /* Pastille « ? » d'une tuile ou d'une carte (un span : un bouton ne se pose pas dans un bouton) ; l'appui long fait
       de même. Le geste qui ouvre l'explication ne fait rien d'autre : pas de choix, pas de feuille de valeurs. */
    function tipMark(node, open) {
      const mark = put(node, 'span', 'pad-pre__tipmark', '?')
      mark.setAttribute('aria-hidden', 'true')
      let timer = 0
      let held = false
      const stop = () => { clearTimeout(timer); timer = 0 }
      node.addEventListener('pointerdown', () => {
        held = false
        stop()
        timer = setTimeout(() => { held = true; open() }, HOLD_MS)
      })
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(type, stop)
      node.addEventListener('contextmenu', (e) => e.preventDefault())
      node.addEventListener('click', (e) => {
        const onMark = Boolean(e.target && e.target.closest && e.target.closest('.pad-pre__tipmark'))
        if (!held && !onMark) return
        e.stopImmediatePropagation()
        e.preventDefault()
        if (!held) open()
        held = false
      }, true)
      return mark
    }

    /* v1.14 (§23.2, backlog n° 7, 42, 50) : rangée d'étapes. Chez le chef, avec un hôte qui dit `rev` (v1.14), une étape
       passée, ou à venir jusqu'à la plus avancée déjà atteinte (far), ramène toute la salle (jump) ; toute autre pastille,
       et toutes chez les autres joueurs, explique son étape (§23.6). Refaite seulement si sa forme change : l'hôte redit
       souvent la phase, et un bouton remplacé pendant l'appui perdrait le toucher. */
    function renderCrumbs(pre, chef, podium, steps, chosen) {
      const row = view.preCrumbs
      const on = !podium && steps.length > 1 && steps.includes(pre.step)
      row.hidden = !on
      if (on) root.dataset.crumbs = 'on'
      else delete root.dataset.crumbs
      if (!on) return
      const at = steps.indexOf(pre.step)
      const far = Math.max(at, pre.far ? steps.indexOf(pre.far) : at)
      const jump = chef && pre.rev !== null && state.phase === 'lobby'
      row.setAttribute('aria-label', 'Étape ' + (at + 1) + ' sur ' + steps.length + ' · ' + PRE_STEP_NAMES[pre.step])
      const key = JSON.stringify([steps, pre.step, far, jump, chosen ? chosen.label : ''])
      if (row.dataset.key !== key) {
        row.dataset.key = key
        row.replaceChildren(...steps.map((st, i) => {
          const go = jump && i !== at && i <= far
          const b = el('button', 'pad-pre__crumb')
          b.type = 'button'
          b.dataset.state = i === at ? 'now' : i < at ? 'done' : i <= far ? 'far' : 'next'
          if (go) b.dataset.go = ''
          put(b, 'span', 'pad-pre__crumb-n', String(i + 1))
          if (i === at) {
            // NOTE 2026-12 (2.12.1, Y15) : « Équipes · Arcade » sur une ligne était coupé jusqu'en 412 px ; le mode
            //   choisi passe sous le nom de l'étape, en plus petit.
            const words = put(b, 'span', 'pad-pre__crumb-words')
            put(words, 'span', 'pad-pre__crumb-name', PRE_STEP_SHORT[st])
            if (chosen) put(words, 'span', 'pad-pre__crumb-mode', chosen.label)
            b.setAttribute('aria-current', 'step')
          }
          const label = go ? (i < at ? 'Revenir à l’étape ' : 'Aller à l’étape ') + PRE_STEP_NAMES[st] : PRE_STEP_NAMES[st] + ' : à quoi sert cette étape'
          b.setAttribute('aria-label', label)
          b.title = label
          b.addEventListener('click', () => {
            const p = state.pre
            if (go && p && isChef() && p.step === pre.step && !navBusy()) choose('jump', [p.step, st], p.step)
            else tipStep(st, i < at)
          })
          return b
        }))
      }
      const busy = navBusy()
      for (const b of row.children) if (b.dataset.go !== undefined) b.disabled = busy
    }

    /* v1.14 (§23.5, backlog n° 12 et 28) : vue « Joueurs », une colonne : place et pseudo (« (toi) »), grade, or,
       victoires et défaites ; robot et son niveau ; invité ; au banc. Suit chaque nouvelle data.pre tant qu'elle est
       ouverte, à toute étape ; rien ne part vers l'hôte. */
    function openPlayers() {
      closeSheet()
      view.sheetTitle.textContent = 'Joueurs'
      setArt(view.sheetArt, '')
      view.sheet.dataset.type = 'players'
      const update = () => {
        const p = state.pre
        if (!p) return closeSheet()
        const body = view.sheetBody
        body.replaceChildren()
        // Un hôte 2.11 ne dit ni save ni rev : rien à affirmer sur la progression du jeu.
        view.sheetHint.textContent = p.rev !== null && !p.save ? 'Ce jeu ne garde pas de progression.' : ''
        showIf(view.sheetHint, Boolean(view.sheetHint.textContent))
        const rows = Object.keys(p.seats || {}).map((pid) => ({ pid: Number(pid), n: p.seats[pid] }))
          .concat(p.bots.map((b) => ({ bot: b, n: b.n })), p.local ? [{ local: true, n: p.local }] : [],
            p.keys ? [{ keys: p.keys, n: p.keys.n }] : [])
          .sort((a, b) => a.n - b.n)
        const list = put(body, 'ul', 'pad-players')
        let guests = false
        for (const r of rows) {
          const li = put(list, 'li', 'pad-players__row')
          put(li, 'span', 'pad-players__num', String(r.n))
          const who = put(li, 'p', 'pad-players__who')
          // NOTE 2026-12 (clavier, §29.3) : le joueur au clavier de l'hôte, à son pseudo, joue en invité, sans or.
          const name = r.bot ? 'Robot' : r.local ? 'Sur cet écran' : r.keys ? r.keys.name || 'Joueur au clavier' : nameOfPid(p, r.pid)
          put(who, 'span', 'pad-players__name', name + (r.pid === state.pid ? ' (toi)' : ''))
          // NOTE 2026-12 (perso, §28.11) : le perso de chacun se lit aussi ici, en mots ; un robot n'a que son numéro de
          //   place, pas sa clé de l'hôte : sa paire se voit à l'écran.
          // NOTE 2026-12 (fusion 2.12.1) : le siège clavier de l'hôte se range sous la clé 'k' (campId), pas sous un pid.
          const castKeyOf = r.bot ? '' : r.local ? 'l' : r.keys ? 'k' : String(r.pid)
          if (state.cast && castKeyOf) {
            const v = own(state.cast.pick, castKeyOf) ? state.cast.pick[castKeyOf] : null
            put(who, 'span', 'pad-players__facts', v === null ? 'Pas encore de perso' : 'Perso : ' + castName(v, ' · '))
          }
          const prof = r.bot || r.local || r.keys ? null : p.profiles[String(r.pid)]
          if (!r.bot && !r.local && !r.keys && !prof && p.save && !p.cut) guests = true
          const facts = r.bot ? 'Robot · niveau ' + r.bot.level + (r.bot.fill ? ' · d’appoint' : '')
            : prof ? [typeof prof.grade === 'number' ? 'Grade ' + prof.grade : prof.grade, goldText(prof.gold) + ' or',
              // NOTE 2026-12 (2.12.1) : en mots, comme la vue Joueurs de l'écran ; « 12 V · 7 D » ne se lisait pas.
              countWord(prof.wins, 'victoire') + ' · ' + countWord(prof.losses, 'défaite')].filter(Boolean).join(' · ')
              : r.local ? '' : r.keys ? 'Au clavier' + (p.save ? ' · Pas de progression gardée' : '') : p.cut ? '—' : p.save ? 'Invité · Pas de progression gardée' : ''
          if (facts) put(who, 'span', 'pad-players__facts', facts)
          if (p.away.includes(r.pid)) put(who, 'span', 'pad-players__away', 'A quitté la page')
        }
        const bench = Object.keys(p.names).filter((pid) => !p.seats || !own(p.seats, pid)).map((pid) => p.names[pid])
        if (bench.length) put(body, 'p', 'pad-sheet__tip', 'Au banc : ' + andList(bench))
        if (guests) put(body, 'p', 'pad-sheet__tip', SDK_TIPS.guest)
        if (p.bots.some((b) => b.fill)) put(body, 'p', 'pad-sheet__tip', SDK_TIPS.fill)
      }
      sheetUi = { kind: 'players', update }
      update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      view.sheetBody.scrollTop = 0
    }

    /* v1.14 (§23.3, backlog n° 16, 17, 23) : étape « Équipes ». Le chef choisit « Chacun pour soi » ou « Équipes » ; en
       équipes, deux colonnes : chacun touche celle qu'il veut rejoindre (team), sauf verrou ; le chef verrouille (lock) et
       passe un joueur dans l'autre équipe en touchant sa pastille (move). Une colonne pleine est grisée avec sa raison ;
       `no` et `why` de l'hôte s'écrivent tels quels. Chez les autres, les deux choix du chef sont des pastilles lues. */
    function buildTeams(body, chef, pre) {
      const pick = put(body, 'div', 'pad-pre__sizes pad-pre__teams-pick')
      pick.dataset.count = '2'
      const solo = preButton(pick, 'Chacun pour soi', () => pickTeams(false))
      const both = preButton(pick, 'Équipes', () => pickTeams(true))
      solo.dataset.aim = 'camps:0'
      both.dataset.aim = 'camps:1'
      // Chez les autres, les deux choix du chef se lisent ; les toucher explique l'étape au lieu de ne rien faire (n° 32).
      if (!chef) for (const b of [solo, both]) { b.setAttribute('aria-disabled', 'true'); b.addEventListener('click', () => tipStep('camps')) }
      const noLine = put(body, 'p', 'pad-pre__hint pad-pre__off')
      const lock = chef ? put(body, 'button', 'pad-pre__lock') : null
      if (lock) {
        lock.type = 'button'
        lock.setAttribute('role', 'switch')
        lock.dataset.aim = 'lock'
        put(lock, 'span', 'pad-pre__lock-text')
        lock.addEventListener('click', () => {
          const c = state.pre && state.pre.camps
          if (!c || !isChef() || !c.teams) return
          const on = wanted('lock', c.locked)
          choose('lock', !on, !on)
        })
      }
      const box = put(body, 'div', 'pad-pre__camps pad-pre__teams')
      const cols = [0, 1].map((s) => {
        const col = put(box, 'div', 'pad-pre__camp')
        col.dataset.side = String(s)
        col.style.setProperty('--side', campColor(s))
        const head = put(col, 'button', 'pad-pre__camp-head pad-pre__team-go')
        head.type = 'button'
        put(head, 'span', 'pad-pre__team-mark', TEAM_MARKS[s])
        put(head, 'span', 'pad-pre__camp-name', 'Équipe ' + (s + 1))
        const list = put(col, 'div', 'pad-pre__camp-list')
        const fill = put(col, 'p', 'pad-pre__camp-fill')
        const full = put(col, 'p', 'pad-pre__team-full')
        // Toute la colonne se touche (la tête est le bouton qu'un clavier atteint) ; la pastille du chef fait autre chose.
        col.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('[data-move]'))) joinTeam(s) })
        return { col, head, list, fill, full }
      })
      const seats = pre.camps.order.map((pid) => {
        const k = String(pid)
        const me = pid === state.pid
        const name = pre.camps.names[k] || (me ? state.name || 'Toi' : /^b/.test(k) ? 'Robot' : 'Joueur')
        const b = el(chef ? 'button' : 'span', 'pad-pre__seat', name + (me ? ' (toi)' : ''))
        if (pre.camps.colors[k]) b.style.setProperty('--seat', seatColor(pre.camps.colors[k]))
        if (me) b.dataset.me = ''
        b.dataset.aim = 'seat:' + k
        if (chef) {
          b.type = 'button'
          b.dataset.move = ''
          b.setAttribute('aria-label', name + ' : passer dans l’autre équipe')
          b.addEventListener('click', () => movePid(pid))
        }
        return { pid, b }
      })
      const mine = put(body, 'p', 'pad-pre__camp-me')
      const why = put(body, 'p', 'pad-pre__hint pad-pre__why')
      why.setAttribute('role', 'status')

      return (p) => {
        const c = p.camps
        if (!c || c.teams === undefined) return
        const on = chef ? wanted('teams', c.teams) : c.teams
        const locked = chef ? wanted('lock', c.locked) : c.locked
        setOn(solo, !on)
        setOn(both, on)
        if (chef) both.setAttribute('aria-disabled', c.no && !on ? 'true' : 'false')
        noLine.textContent = c.no || ''
        showIf(noLine, Boolean(c.no))
        showIf(box, on)
        if (lock) {
          showIf(lock, on)
          lock.setAttribute('aria-checked', locked ? 'true' : 'false')
          lock.firstChild.textContent = locked ? 'Équipes verrouillées' : 'Chacun choisit son équipe'
        }
        const myKey = state.pid === null ? '' : String(state.pid)
        const mySide = myKey && own(c.side, myKey) ? wanted('team', c.side[myKey]) : undefined
        const count = [0, 0]
        for (const seat of seats) {
          const k = String(seat.pid)
          const s = seat.pid === state.pid ? mySide : c.side[k]
          if (s === 0 || s === 1) { cols[s].list.append(seat.b); count[s]++ } else seat.b.remove()
        }
        cols.forEach((col, s) => {
          const isFull = c.max > 0 && count[s] >= c.max
          const free = mySide !== undefined && mySide !== s && (!locked || chef) && !isFull
          col.col.dataset.full = isFull ? 'on' : ''
          col.head.setAttribute('aria-disabled', free ? 'false' : 'true')
          col.head.setAttribute('aria-label', 'Équipe ' + (s + 1) + ' ' + TEAM_MARKS[s] + (free ? ' : la rejoindre' : ''))
          col.full.textContent = isFull && mySide !== s ? 'L’Équipe ' + (s + 1) + ' est complète (' + c.max + ' au plus).' : ''
          showIf(col.full, Boolean(col.full.textContent))
          const missing = on && c.t > 0 ? Math.max(0, c.t - count[s]) : 0
          col.fill.textContent = missing ? '+ ' + missing + (missing > 1 ? ' robots' : ' robot') : ''
          showIf(col.fill, missing > 0)
        })
        mine.textContent = !on ? 'Chacun pour soi : pas d’équipes.'
          : mySide === undefined ? 'Tu regardes cette partie.'
            : locked && !chef ? (p.chefName || 'Le chef de partie') + ' compose les équipes.'
              : 'Tu es dans l’Équipe ' + (mySide + 1) + ' ' + TEAM_MARKS[mySide] + (chef ? '. Touche un joueur pour le changer d’équipe.' : '. Touche l’autre équipe pour la rejoindre.')
        mine.style.setProperty('--side', mySide === 0 || mySide === 1 ? campColor(mySide) : '')
        why.textContent = c.why || ''
        showIf(why, Boolean(c.why))
      }
    }

    function pickTeams(on) {
      const c = state.pre && state.pre.camps
      if (!c || !isChef() || (on && c.no) || wanted('teams', c.teams) === on) return
      choose('teams', on, on)
    }

    // Rejoindre une équipe (team) : chacun pour lui-même ; l'hôte rejuge le verrou, le plafond et la place.
    function joinTeam(s) {
      const c = state.pre && state.pre.camps
      const k = state.pid === null ? '' : String(state.pid)
      if (!c || !c.teams || !k || !own(c.side, k) || (c.locked && !isChef())) return
      const now = wanted('team', c.side[k])
      const count = Object.values(c.side).filter((v) => v === s).length
      if (now === s || (c.max > 0 && count >= c.max)) return
      choose('team', s, s)
    }

    // Chef : la place de rang `rank` dans l'ordre de l'hôte passe dans l'autre équipe (move), verrouillé ou non.
    function movePid(pid) {
      const c = state.pre && state.pre.camps
      const rank = c ? c.order.indexOf(pid) : -1
      if (!c || !isChef() || !c.teams || rank < 0) return
      if (sendPick('move', rank)) shake(MIX_BUZZ_MS)
    }

    /* v1.15, perso (PROTOCOL §28.9, §28.12) : le perso de ce téléphone. state.cast vient de data.pre.cast (salon, podium)
       ou de data.cast (manche) ; null hors d'un jeu à `cast`, où rien ne change. Sa paire donne la couleur : le néon de
       rang c, que seatColor, roundColor et paintSeat traduisent comme avant (theme.players, « Couleurs contrastées ») ;
       sans paire, la teinte neutre du thème, et l'attente dit le numéro de place (SPEC B6 amendé). */
    // NOTE 2026-12 (avenant « carrousel », PROTOCOL §28.12) : la grille « couleur d'abord » est remplacée par deux
    //   carrousels successifs (cast-carousel.js), le perso puis sa couleur, sans bouton ni pastille à côté du perso.
    //   La manette lui passe les persos, les couleurs, qui tient quoi et les images ; elle garde l'envoi au relais.
    // Sans data.pre qui confirme en 3 s, un renommage a été avalé (débit du relais) : un BAD_NAME sans `of` (relais
    // 2.12.0) arrivé dans ce délai lui répond, et le joueur reste dans la salle (onRefused).
    const CAST_RENAME_MS = 3000
    // cc : le carrousel monté (un seul à la fois), ccIn : 'step' (étape Persos) ou 'sheet' (feuille « Mon perso ») ;
    // renameAt : envoi du dernier renommage ; seenFor et lateFor : jeu dont on a vu le premier cast, et s'il était déjà
    // ouvert (arrivée tardive).
    const castUi = { cc: null, ccIn: '', renameAt: 0, seenFor: '', lateFor: '' }
    const castKey = () => (state.pid === null ? '' : String(state.pid))
    const castMine = () => (state.cast && own(state.cast.pick, castKey()) ? state.cast.pick[castKey()] : null)
    const castName = (v, sep) => state.cast.shapes[v & 7] + sep + state.cast.names[v >> 3]
    const castAtStep = () => Boolean(state.pre && state.phase === 'lobby' && state.pre.step === 'persos')

    // Choisir se peut à l'étape Persos et après (open), au podium, et au banc pendant une manche (§28.7) ; jamais en foule
    // ni pour qui joue la manche en cours : son perso ne change pas en pleine manche.
    function canCast() {
      const c = state.cast
      if (!c || !c.open || !state.joined || state.pid === null || state.team != null) return false
      return state.phase === 'lobby' || state.phase === 'over' || (inPlay() && state.bench)
    }

    function castHolder(c, v) {
      for (const k of Object.keys(c.pick)) if (c.pick[k] === v) return k
      return null
    }

    // Qui tient une paire : pseudo de data.pre.names (ou les derniers connus, en manche), « Sur cet écran », « Robot » ;
    // un pseudo coupé par fitPre devient « Joueur n » d'après seats (§28.5).
    function castWho(k) {
      if (k === 'l') return 'Sur cet écran'
      if (/^b/.test(k)) return 'Robot'
      const names = (state.pre && state.pre.names) || quality.names || {}
      if (names[k]) return names[k]
      const seats = state.pre && state.pre.seats
      return seats && own(seats, k) ? 'Joueur ' + seats[k] : 'un joueur'
    }

    // Image de la paire (§28.4) : formée du slug relu de l'index et de deux entiers bornés par readCast, jamais d'un texte
    // reçu ; '' sans castArt (jeu de créateur, index d'avant) : le carrousel montre alors le jeton nommé à la couleur.
    function castArtUrl(v) {
      const off = state.game ? officialOf(state.game.slug) : null
      return off && off.castArt ? '/assets/games/' + off.slug + '/art/avatar-' + (v & 7) + '-' + (v >> 3) + '.png' : ''
    }

    // La confirmation et le refus d'un choix se lisent dans le carrousel (update), d'après la paire et qui tient quoi.
    function setCast(phase, data, pre) {
      state.cast = pre ? pre.cast : phase === 'countdown' || phase === 'playing' ? readCast(data && data.cast) : null
      const c = state.cast
      const mine = castMine()
      // Premier cast vu pour ce jeu : déjà ouvert, c'est une arrivée après l'étape, au podium ou au banc (castAfter).
      // Par slug et non par state.game.id, qui change avec le mode : un retour au mode n'est pas une arrivée.
      const game = state.game ? state.game.slug : ''
      if (c && castUi.seenFor !== game) {
        castUi.seenFor = game
        castUi.lateFor = c.open ? game : ''
      }
      state.color = c ? (mine === null ? '' : Object.keys(COLOR_NAMES)[mine >> 3]) : state.joinColor || state.color
    }

    // Après l'avant-partie : feuille tenue à jour, fermée quand on ne peut plus choisir ou que l'étape montre le
    // carrousel ; ouverte seule, une fois, pour une arrivée tardive sans perso ; pastille du bandeau.
    function castAfter() {
      const game = state.game ? state.game.slug : ''
      if (sheetUi && sheetUi.kind === 'cast') {
        if (!canCast() || castAtStep()) closeSheet()
        else sheetUi.update()
      } else if (castUi.lateFor && castUi.lateFor === game && castMine() === null && canCast() && !castAtStep()) {
        castUi.lateFor = ''
        openCast()
      }
      renderCastGo()
    }

    function renderCastGo() {
      const on = canCast() && !castAtStep()
      view.castGo.hidden = !on
      if (!on) return
      const v = castMine()
      view.castGo.setAttribute('aria-label', v === null ? 'Mon perso : pas encore choisi' : 'Mon perso : ' + castName(v, ', '))
      view.castGo.dataset.mine = v === null ? '' : 'on'
    }

    // Pseudo tel que l'hôte le redit (data.pre.names) : c'est lui qui confirme un renommage ; sinon celui de l'arrivée.
    const castMyName = () => (state.pre && state.pre.names[castKey()]) || state.name
    // Numéro de place pour la position de départ du carrousel ; au banc, sans place, pid + 1 (avenant §1.3).
    const castPlace = () => {
      const seats = state.pre && state.pre.seats
      return seats && own(seats, castKey()) ? seats[castKey()] : (state.pid || 0) + 1
    }
    // Renommage (avenant §7.1) : au salon et au podium seulement ; jamais en manche, même au banc (le noyau fige les
    // pseudos au begin), ni en foule.
    const canRename = () => Boolean(state.joined && state.pre && state.team == null && (state.phase === 'lobby' || state.phase === 'over'))

    // Survol (pick look, §28.6 bis) : hors de la file des choix, qu'il ne doit jamais retarder ; le carrousel le borne
    // à 8 par seconde, le relais a son propre débit et le refuse en manche, d'où l'arrêt ici hors du salon et du podium.
    function castLook(s, c, phase, v) {
      if (state.phase !== 'lobby' && state.phase !== 'over') return
      relayWrite('pick', { t: 'pick', k: 'look', v }, 'look', v)
    }

    // Toujours vrai une fois permis : coupé, rien ne part (link.name ne met rien en file), et le carrousel dit au bout de
    // 3 s « Pas de réponse, réessaie. » (SERVEUR.md).
    function castRename(name) {
      if (!canRename()) return false
      castUi.renameAt = Date.now()
      relayWrite('name', { t: 'name', name }, name)
      return true
    }

    // Confirmé par data.pre.names : nom gardé pour la prochaine soirée et rejoué à la reconnexion (keepName, absent
    // d'un relay-client.js d'avant : sendJoin lit alors state.name).
    function castRenamed(name) {
      castUi.renameAt = 0
      state.name = name
      store.set('name', name)
      if (state.link && typeof state.link.keepName === 'function') state.link.keepName(name)
      view.whoName.textContent = name
      if (state.team == null) view.waitName.textContent = name
    }

    // Un seul carrousel à la fois : quitté (autre étape, feuille fermée, manche), il efface son survol à l'écran (-1).
    function castDrop(where) {
      const cc = castUi.cc
      if (!cc || (where && castUi.ccIn !== where)) return false
      castUi.cc = null
      castUi.ccIn = ''
      cc.destroy()
      return true
    }

    /* Carrousel « Ton perso » (§28.12), à l'étape Persos (where 'step') et dans la feuille « Mon perso » ('sheet').
       Rend la mise à jour, appelée à chaque data.pre ou data.cast : la paire, qui tient quoi, le pseudo confirmé. */
    function castPicker(parent, where) {
      castDrop()
      const c = state.cast
      const Carousel = globalThis.CastCarousel
      if (!c || !Carousel) {
        put(parent, 'p', 'pad-pre__hint', 'Recharge la page pour choisir ton perso.')
        return () => {}
      }
      const shapes = c.shapes.join('\n')
      const cc = Carousel.mount(parent, {
        shapes: c.shapes.map((name) => ({ name })),
        colors: c.colors.map((hex, i) => ({ name: c.names[i], hex })),
        name: castMyName(), place: castPlace(), mine: castMine(), can: canCast(), canRename: canRename(),
        taken: (s, k) => {
          const by = state.cast ? castHolder(state.cast, k * 8 + s) : null
          return by !== null && by !== castKey() ? castWho(by) : null
        },
        img: (s, k) => castArtUrl(k * 8 + s),
        onLook: castLook,
        onPick: (s, k, v) => canCast() && sendPick('cast', v),
        onRename: castRename,
        onRenamed: castRenamed,
        // Doublon permis (D2) : le carrousel prévient seulement.
        nameUsed: (t) => {
          const names = (state.pre && state.pre.names) || {}
          return Object.keys(names).some((k) => k !== castKey() && Carousel.normName(names[k]) === t)
        },
        buzz: (kind) => shake(kind === 'refuse' ? BRIEF_BUZZ_MS : MIX_BUZZ_MS),
        onClose: where === 'sheet' ? closeSheet : undefined,
      })
      castUi.cc = cc
      castUi.ccIn = where
      return () => {
        if (castUi.cc !== cc || !state.cast) return
        // Un autre jeu dans la feuille ouverte (soirée) : autres persos, le carrousel repart de zéro.
        if (state.cast.shapes.join('\n') !== shapes) {
          if (where === 'sheet') openCast()
          return
        }
        cc.update({ mine: castMine(), can: canCast(), name: castMyName(), place: castPlace(), canRename: canRename() })
      }
    }

    // Feuille « Mon perso » : le même carrousel, hors de l'étape (pastille du bandeau, arrivée tardive, podium, banc).
    function openCast() {
      closeSheet()
      if (!state.cast) return
      view.sheetBody.replaceChildren()
      view.sheetTitle.textContent = 'Mon perso'
      view.sheetHint.textContent = 'Jamais deux fois le même perso de la même couleur.'
      showIf(view.sheetHint, true)
      setArt(view.sheetArt, '')
      view.sheet.dataset.type = 'cast'
      const picker = castPicker(view.sheetBody, 'sheet')
      sheetUi = { kind: 'cast', update: () => (state.cast && canCast() ? picker() : closeSheet()) }
      sheetUi.update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      view.sheetBody.scrollTop = 0
    }

    /* Étape Persos : chacun choisit pour lui-même, le chef aussi, puis « Suivant » ; aucune cible pour le chef (§28.11).
       Dessous, combien de téléphones ont choisi : qui n'a pas choisi en reçoit un au lancement (§28.8). */
    function buildPersos(body) {
      const picker = castPicker(body, 'step')
      const wait = put(body, 'p', 'pad-pre__hint pad-cast__wait')
      return (p) => {
        picker()
        const c = p.cast
        const seated = Object.keys(p.seats || {})
        const done = c ? seated.filter((pid) => own(c.pick, pid)).length : 0
        wait.textContent = seated.length > 1 ? (done === seated.length ? 'Tous ont choisi.' : done + ' sur ' + seated.length
          + ' ont choisi · sans choix, le jeu en donne un au lancement.') : 'Sans choix, le jeu t’en donne un au lancement.'
      }
    }

    // Partie rapide (§28.9) : une entrée de la manche qui vient sans perso (téléphone, siège local, robot) l'arrête à
    // l'étape Persos. Les robots n'ont pas de pid : on compare leur nombre à celui des paires de clé b<n>.
    function castMissing(p) {
      const c = p.cast
      if (!c) return false
      if (Object.keys(p.seats || {}).some((pid) => !own(c.pick, pid)) || (p.local && !own(c.pick, 'l'))) return true
      return Object.keys(c.pick).filter((k) => /^b/.test(k)).length < p.bots.length
    }

    /* v1.14 (§23.3, backlog n° 16) : pendant la manche, la ligne de l'équipe sous le bandeau : forme et couleur de son
       équipe, et ses coéquipiers d'après data.sides de la phase playing et les derniers pseudos connus (pre.names). */
    function renderTeamLine(phase, data) {
      const side = state.side === 0 || state.side === 1 ? state.side : null
      if (phase === 'playing') {
        const sides = data && data.sides && typeof data.sides === 'object' && !Array.isArray(data.sides) ? data.sides : {}
        state.mates = side === null ? [] : Object.keys(sides).slice(0, CAMP_SEATS_MAX)
          .filter((k) => sides[k] === side && k !== String(state.pid))
          .map((k) => (quality.names || {})[k] || (/^b/.test(k) ? 'un robot' : '')).filter(Boolean)
      }
      if (side === null) {
        view.teamLine.hidden = true
        return
      }
      const mates = state.mates || []
      view.teamLine.textContent = 'Équipe ' + (side + 1) + ' ' + TEAM_MARKS[side] + (mates.length ? ' · avec toi : ' + andList(mates) : '')
      view.teamLine.style.setProperty('--side', campColor(side))
      view.teamLine.hidden = false
    }

    // Nouvelle data.pre (null hors lobby et over) : couronne du bandeau, data-pre et data-chef pour la feuille de style.
    // Une étape qui attend ce téléphone (le chef à chaque étape, tout le monde aux mises) sort la fiche de l'essai et
    // vibre ; pas à la première phase reçue, où la fiche d'un jeu neuf vibre déjà (openBrief).
    function setPre(pre) {
      const was = state.pre
      state.pre = pre
      const chef = isChef()
      view.whoCrown.classList.toggle('hidden', !chef)
      root.dataset.chef = !pre || pre.chef === null ? 'none' : chef ? 'me' : 'other'
      if (!pre) {
        delete root.dataset.pre
        dropPicks()
        for (const k of Object.keys(want)) delete want[k]
      } else {
        root.dataset.pre = pre.step
        // v1.14 (§23.4, §23.3) : règles changées depuis « Je suis prêt » ; pseudos gardés pour la ligne d'équipe en manche.
        noteRules(pre)
        if (Object.keys(pre.names).length) quality.names = pre.names
        // v1.9 : or tenu au salon, pour dire au podium ce que la partie a rapporté ou coûté (renderOverMe).
        const prof = state.phase === 'lobby' && state.pid !== null ? pre.profiles[String(state.pid)] : null
        if (prof) state.goldBefore = prof.gold
        if (was && state.pid !== null && was.chef === state.pid && !chef) dropChefPicks()
        const moved = Boolean(was) && was.step !== pre.step
        const promoted = chef && Boolean(was) && was.chef !== pre.chef
        // v1.15, perso : l'étape Persos attend chaque téléphone, comme les mises.
        const mine = chef || pre.step === 'mises' || pre.step === 'persos'
        if ((moved || promoted || !was) && mine && state.brief === 'try' && !state.benchTry) state.brief = 'card'
        if ((moved || promoted) && mine) shake(BRIEF_BUZZ_MS)
      }
      // v1.11 (§22.12, 1) : le miroir ouvert rejoue le coup décisif depuis son propre anneau, le temps de l'étape bilan.
      mirror.replay(Boolean(pre && state.phase === 'over' && pre.step === BILAN))
      if (!pre || !isChef()) aimReset()
      // Les boutons du podium vivent sur l'écran de fin, que renderBrief ne redessine pas.
      drawPre()
    }

    /* Sauvegarde du joueur (§17.5) : connexion sur la fiche, sauvegarde du serveur vers le relais à chaque jeu qui en
       déclare une, nouvelle sauvegarde de l'hôte vers le serveur à la fin de la manche. Sans route au serveur (ancien
       serveur) ou sans réponse, la partie se joue sans sauvegarde : rien ne bloque la manette. */
    const saving = () => Boolean(state.game && state.game.info && state.game.info.save && state.game.slug)
    let pullSeq = 0
    // Identité du jeu (state.game.id) de la dernière lecture de la sauvegarde, en cours ou finie ; vidée à chaque joined
    // et par une lecture sans réponse ou en erreur du serveur, à retenter (contre-relecture 9, n° 4).
    let pulledFor = ''
    let pushSeq = 0
    // PUT de sauvegarde l'un après l'autre (pushChain), et numéro du dernier reçu pour chaque jeu (pushLatest) : voir pushSave.
    let pushChain = Promise.resolve()
    const pushLatest = new Map()
    let googleAsked = false

    function renderSave() {
      view.save.hidden = !saving()
      if (view.save.hidden) return
      // Q1-23 : sans base de données (durable faux), ne rien promettre au-delà du prochain redémarrage du serveur.
      askDurable()
      view.saveKeep.hidden = quality.durable !== false || state.guest
      const me = player.current()
      const google = Boolean(player.googleId())
      view.saveOn.hidden = !me
      if (!me) state.eraseAsk = false
      view.saveOff.hidden = Boolean(me) || state.guest
      view.saveGuested.hidden = Boolean(me) || !state.guest
      view.saveName.textContent = me ? me.name || 'Joueur connecté' : ''
      // En local, config.js ne donne aucun identifiant Google : le seul jeton possible vient de /players/dev.
      view.saveHow.textContent = google ? 'Connecté avec Google' : 'Connecté pour le développement'
      view.saveLead.textContent = google ? 'Garder ma progression avec Google' : 'Garder ma progression'
      view.saveGoogle.hidden = !google
      view.saveDev.hidden = google || state.devLogin === 'off'
      view.saveDev.disabled = state.signing
      view.saveErase.hidden = Boolean(state.eraseAsk)
      view.saveConfirm.hidden = !state.eraseAsk
      view.saveEraseYes.disabled = Boolean(state.erasing)
      view.saveMsg.textContent = state.saveMsg
      view.saveMsg.hidden = !state.saveMsg
      foldSave()
      if (!me && !state.guest && google && !googleAsked) {
        googleAsked = true
        player.loadGoogle((credential) => signIn(() => player.signInGoogle(credential))).then((ok) => {
          if (ok && player.renderGoogle(view.saveGoogle)) return
          state.saveMsg = 'La connexion avec Google ne répond pas pour le moment. Tu peux jouer en invité.'
          renderSave()
        })
      }
    }

    // Avant-partie (data-lean posé) : gestion du compte repliée tant que le joueur ne l'a pas ouverte.
    function foldSave() {
      const fold = Boolean(root.dataset.lean) && !state.saveOpen
      view.saveMore.hidden = !fold
      view.saveOut.hidden = fold
      if (fold) view.saveErase.hidden = view.saveConfirm.hidden = true
    }

    async function signIn(attempt) {
      if (state.signing) return
      state.signing = true
      state.saveMsg = 'Connexion…'
      renderSave()
      const res = await attempt()
      state.signing = false
      state.saveMsg = res.ok ? '' : 'La connexion n’a pas abouti. Réessaie dans un instant.'
      // Route absente : serveur en production, ou d'avant la v1.7 ; le bouton de développement disparaît.
      if (res.status === 404) {
        state.devLogin = 'off'
        state.saveMsg = 'Connexion indisponible sur ce serveur. Tu peux jouer en invité.'
      }
      if (res.ok) {
        setGuest(false)
        pullSave()
        // v1.14 (§23.7.3) : un compte neuf sur ce téléphone, ses autres écrans peuvent le retrouver.
        sayWho(true)
      }
      renderSave()
      renderRemote()
    }

    function setGuest(on) {
      state.guest = on
      store.set('guest', on ? true : null)
      state.saveMsg = ''
      renderSave()
    }

    // §17.5 : tant que le relais garde la sauvegarde du siège, l'hôte compte ce téléphone comme connecté ; sav à null
    // la lui fait oublier. link.save retient la dernière et la redit à la place rendue après une coupure.
    // v1.8 (§18) : o, compte opaque du joueur (owner de GET /api/saves), part avec elle ; l'hôte n'y lit que l'égalité
    // de deux places, pour « un compte, une mise ». NOTE 2026-11 : comparer les sauvegardes ne suffisait plus dès la
    // deuxième manche, l'hôte réécrivant celle de chaque place en fin de manche.
    function sendSave(d, o) {
      const link = state.link
      if (!link) return
      const kept = d === null ? link.dropSave : link.save
      if (typeof kept === 'function') kept(d, o)
      else if (state.linkUp) link.send(o ? { t: 'sav', d, o } : { t: 'sav', d })
    }

    // Jeton refusé (expiré, clé du serveur changée) : oublié, la fiche repropose la connexion. NOTE 2026-11 :
    //   UNKNOWN_PLAYER, le jeton est bon mais la base du serveur a été remise à zéro (PGlite effacé à la mise en veille) :
    //   le joueur n'a rien fait expirer, il lui suffit de se reconnecter.
    function dropPlayer(data) {
      player.forget()
      state.saveMsg = data && data.error === 'UNKNOWN_PLAYER' ? 'Reconnecte-toi pour garder ta progression.'
        : 'Ta connexion a expiré : reconnecte-toi pour garder ta progression.'
      if (saving()) sendSave(null)
      renderSave()
    }

    /* v1.14 (§23.7.3, ED §2.2) : écran distant. Sans ARCADIAN.SCREENS, ou face à un relais qui ne le connaît pas
       (joined.feat sans 'scr'), rien ne s'affiche et `who` ne part pas. La preuve de présence (10 min) se garde jusqu'à
       1 min avant sa fin ; une preuve refusée (relais redémarré, clé changée) se redemande une seule fois. */
    const REMOTE_KEY = 'arcadian.screens'
    const PROOF_MAX = 120
    const PROOF_MARGIN_MS = 60000
    const remote = { feat: false, off: false, n: 0, proof: null, fetching: false, retried: false, said: false, shown: false, google: false }
    const screensOn = () => Boolean((globalThis.ARCADIAN || {}).SCREENS) && remote.feat && Boolean(state.joined)
    function remoteAllowed() {
      try { return localStorage.getItem(REMOTE_KEY) !== 'off' } catch (err) { return true }
    }
    function setRemoteAllowed(on) {
      try { localStorage.setItem(REMOTE_KEY, on ? 'on' : 'off') } catch (err) { /* navigation privée : le temps de la page */ }
    }
    // Adresse de la porte, tirée de la configuration : jamais le code de la salle.
    const remoteUrl = () => String((globalThis.ARCADIAN || {}).SITE_URL || '').replace(/\/+$/, '') + '/ecran'

    async function sayWho(fresh) {
      if (!screensOn() || !state.joined) return
      const me = player.current()
      if (!me || !remoteAllowed()) return forgetWho()
      let proof = remote.proof
      if (fresh || !proof || proof.exp - Date.now() < PROOF_MARGIN_MS) {
        if (remote.fetching) return
        remote.fetching = true
        const { status, data } = await player.presence(me.token)
        remote.fetching = false
        if (status === 401) return dropPlayer(data)
        if (status !== 200 || !data || typeof data.k !== 'string' || !data.k || data.k.length > PROOF_MAX || !Number.isFinite(data.exp)) return
        proof = remote.proof = { k: data.k, exp: data.exp }
      }
      if (!screensOn() || !state.joined || !remoteAllowed()) return
      remote.said = true
      relayWrite('who', { t: 'who', k: proof.k }, proof.k)
    }

    // Compte oublié par le relais (who null) : écrans de la place fermés ; seulement si on le lui avait dit.
    function forgetWho() {
      remote.proof = null
      if (!remote.said || !screensOn()) return
      remote.said = false
      relayWrite('who', { t: 'who', k: null }, null)
    }

    function onWho(msg) {
      if (msg.ok === true) remote.retried = false
      else if (msg.ok === false && !remote.retried) {
        remote.retried = true
        sayWho(true)
      }
    }

    function onScr(msg) {
      if (msg.off === true) remote.off = true
      else if (preInt(msg.n, 0, 64)) {
        remote.n = msg.n
        remote.off = false
      }
      renderRemote()
      // NOTE 2026-12 (clavier, §29.7) : un écran distant qui s'ouvre ou se ferme ajoute ou retire les touches du clavier.
      if (root.dataset.help === 'on') renderHelpKeys()
      if (root.dataset.screen === 'brief' && state.game && state.game.info) renderCardKeys(state.game.info)
    }

    function renderRemote() {
      const on = screensOn()
      showIf(view.remoteGo, on)
      const open = on && remote.shown
      showIf(view.remote, open)
      if (!open) return
      const me = player.current()
      const google = Boolean(player.googleId())
      const where = remoteUrl().replace(/^https?:\/\//, '')
      view.remoteText.textContent = !me ? 'Connecte-toi avec Google sur ce téléphone, puis ouvre ' + where
        + ' sur ton ordinateur ou ta télé avec le même compte : la partie s’y affiche comme sur l’écran de l’hôte. Aucun compte Arcadian n’est créé.'
        : 'Sur ton ordinateur ou ta télé, ouvre ' + where + ' et connecte-toi avec le même compte Google (' + (me.name || 'ton compte') + ').'
      showIf(view.remoteGoogle, !me && google)
      if (!me && google && !remote.google) {
        remote.google = true
        player.loadGoogle((credential) => signIn(() => player.signInGoogle(credential))).then((ok) => { if (ok) player.renderGoogle(view.remoteGoogle) })
      }
      const allowed = remoteAllowed()
      view.remoteAllow.setAttribute('aria-checked', allowed ? 'true' : 'false')
      showIf(view.remoteAllow, Boolean(me))
      view.remoteCount.textContent = remote.n === 1 ? '1 écran distant ouvert' : remote.n > 1 ? remote.n + ' écrans distants ouverts' : ''
      showIf(view.remoteCount, Boolean(me) && !remote.off && remote.n > 0)
      showIf(view.remoteClose, Boolean(me) && !remote.off && remote.n > 0)
      showIf(view.remoteOff, remote.off)
    }

    // Effacement (RGPD, v1.7) : DELETE /players/me efface le joueur et ses sauvegardes de tous les jeux ; ensuite le
    // jeton local est oublié et le relais lâche la sauvegarde du siège (link.dropSave), comme « Se déconnecter ».
    async function eraseSaves() {
      const me = player.current()
      if (!me || state.erasing) return
      // v1.14 (§23.7.3, §23.7.9) : le relais oublie le compte du siège avant l'effacement ; ses écrans se ferment.
      forgetWho()
      state.erasing = true
      state.saveMsg = 'Effacement…'
      renderSave()
      const { status, data } = await player.erase(me.token)
      state.erasing = false
      state.eraseAsk = false
      // UNKNOWN_PLAYER : la base du serveur ne le connaît déjà plus, il n'y a rien à effacer.
      const gone = (status >= 200 && status < 300) || (status === 401 && data && data.error === 'UNKNOWN_PLAYER')
      if (gone) {
        player.forget()
        if (saving()) sendSave(null)
        state.saveMsg = 'Tes sauvegardes sont effacées.'
      } else if (status === 401) {
        player.forget()
        if (saving()) sendSave(null)
        state.saveMsg = 'Ta connexion a expiré : reconnecte-toi pour effacer tes sauvegardes.'
      } else {
        state.saveMsg = status === 404 ? 'L’effacement n’est pas encore possible sur ce serveur.'
          : 'L’effacement n’a pas abouti. Réessaie dans un instant.'
      }
      renderSave()
    }

    async function pullSave() {
      const seq = ++pullSeq
      const me = player.current()
      if (!saving() || !me) return
      const slug = state.game.slug
      pulledFor = state.game.id
      const { status, data } = await player.getSave(slug, me.token)
      if (seq !== pullSeq || !saving() || state.game.slug !== slug) return
      // NOTE 2026-11 : seuls le silence (serveur endormi, réseau) et une erreur du serveur se retentent. Un refus (404
      //   d'un jeu non publié, 409, 429) vaut pour ce jeu : redemandé à chaque game, il refaisait la rafale de requêtes
      //   qu'un chef provoque en alternant deux modes.
      if (status === 0 || status >= 500) pulledFor = ''
      if (status === 401) return dropPlayer(data)
      if (status !== 200) return
      // Écrit tel quel : le relais l'accepte au salon, sur le podium et au décompte ; coupé, le prochain joined redemande.
      // owner : 16 chiffres hexadécimaux, sinon rien (serveur d'avant la v1.8, qui ne le rend pas).
      const owner = data && typeof data.owner === 'string' && /^[0-9a-f]{16}$/.test(data.owner) ? data.owner : undefined
      sendSave(saveToSend(data && data.data), owner)
    }

    const SAVE_TEXT = { saving: 'Enregistrement de ta progression…', ok: 'Progression enregistrée', fail: 'Ta progression n’a pas pu être enregistrée.' }
    function renderSaveLine() {
      // Q1-23 : « Progression enregistrée » serait une promesse fausse sur un serveur sans base.
      view.overSave.textContent = state.saveState === 'ok' && quality.durable === false
        ? 'Progression ' + DURABLE_OFF.charAt(0).toLowerCase() + DURABLE_OFF.slice(1) : SAVE_TEXT[state.saveState] || ''
      view.overSave.dataset.state = state.saveState
      view.overSave.classList.toggle('hidden', !state.saveState)
      view.overRetry.classList.toggle('hidden', state.saveState !== 'fail' || !quality.lastSave)
    }

    // NOTE 2026-11 (lot final) : le second essai d'un PUT, parti 2 s après l'échec du premier, pouvait passer après celui
    // d'une sauvegarde plus récente (fin de manche suivie du débit de la revanche, renvoi d'une sauvegarde due) et la
    // recouvrir au serveur par l'ancienne. Les PUT partent donc l'un après l'autre, et chaque essai vérifie juste avant
    // de partir qu'aucune sauvegarde plus récente du même jeu n'est arrivée ; sinon il est abandonné, elle seule compte
    // (chaque sauvegarde est entière). Un autre jeu garde ses essais : sa sauvegarde n'est pas celle-ci.
    async function pushSave(d) {
      const me = player.current()
      if (!saving() || !me || !d || typeof d !== 'object' || Array.isArray(d)) return
      const seq = ++pushSeq
      const slug = state.game.slug
      quality.lastSave = { slug, d }
      pushLatest.set(slug, seq)
      const done = (s) => { if (seq === pushSeq) { state.saveState = s; renderSaveLine() } }
      done('saving')
      const before = pushChain
      let release = null
      pushChain = new Promise((resolve) => { release = resolve })
      try {
        await before
        for (let tries = 0; tries < 2; tries++) {
          if (tries) await new Promise((resolve) => setTimeout(resolve, SAVE_RETRY_MS))
          if (pushLatest.get(slug) !== seq) return
          const { status, data } = await player.putSave(slug, d, me.token)
          if (status >= 200 && status < 300) return done('ok')
          if (status === 401) { dropPlayer(data); break }
        }
        done('fail')
      } finally {
        release()
      }
    }

    // Lien direct (§14.1) : la manette propose, aux seules phases lobby et over, tant qu'aucun canal n'est ouvert.
    // Le hello passe par le relais : sans place tenue (placeHeld), il serait jeté et la tentative compterait un échec.
    function helloDirect() {
      const d = state.direct
      if (!d || d.isOpen || inPlay() || !placeHeld()) return renderDirect()
      // NOTE 2026-11 : le premier RTCPeerConnection peut figer la page plusieurs secondes (4 à 6 s mesurées sans tête).
      // Construit ici, avant le hello, ce gel ne mange pas les 10 s de la tentative et n'arrive jamais en pleine manche.
      if (state.warmMs === null) {
        const t0 = performance.now()
        globalThis.ArcadianDirect.warm()
        state.warmMs = Math.round(performance.now() - t0)
      }
      if (d.hello()) {
        state.directTrying = true
        // Une tentative restée sans canal se termine au bout de 10 s : la pastille ne reste pas « en cours ».
        clearTimeout(directTimer)
        directTimer = setTimeout(() => { state.directTrying = false; renderDirect() }, DIRECT_TRY_MS)
      }
      renderDirect()
    }

    // 2026-12 (§14.2 pas 7) : place tenue au relais. joined seul ne suffit pas : il reste vrai pendant une coupure.
    function placeHeld() {
      return state.seated && state.joined && state.linkUp
    }

    // §14.2 pas 7 : relance d'un canal fermé, hors manche, place tenue. kind 'signal' : jamais bridé, série d'échecs
    // remise à zéro ; 'timer' : une fois par 30 s. Un direct-link.js de la 2.8.0 gardé en cache ignore kind et why.
    function retryDirect(kind, why) {
      const d = state.direct
      if (d && !d.isOpen && !inPlay() && placeHeld() && typeof d.retry === 'function') d.retry(kind, why)
      helloDirect()
    }

    // Relance de la minuterie (directRetryTimer) : Wi-Fi rejoint sans quitter la page ni aucun événement (Centre de
    // contrôle, connexion automatique). Page cachée, rien : le retour au premier plan s'en charge (netSignal).
    function autoRetryDirect() {
      if (placeHeld() && document.visibilityState === 'visible') retryDirect('timer')
    }

    // NOTE 2026-12 (§14.2 pas 7, §14.2 bis D2) : signal du réseau ou du relais ; why vaut 1 réseau changé, 2 retour au
    // premier plan ou pageshow, 3 relais revenu. Canal ouvert, l'écran est prié de réparer la connexion (hint), en
    // toutes phases : avant, ce canal n'était jamais renégocié, et un téléphone passé de la 4G au Wi-Fi de l'écran
    // restait « par Internet » jusqu'au rechargement. Canal fermé : relance aussitôt hors manche ; pendant une manche,
    // aucune connexion neuve, le signal est noté (netMoved) pour la première phase hors manche. Relais coupé : rien,
    // son retour (directCut) redit le signal 3.
    function netSignal(why) {
      const d = state.direct
      if (!d || !placeHeld()) return
      // Hors manche, ce signal remplace celui qu'une manche avait noté.
      if (!inPlay()) state.netMoved = false
      // Un direct-link.js de la 2.8.0 n'a pas hint : canal ouvert, rien, comme avant. hint faux : le canal vient de tomber.
      if (d.isOpen && (typeof d.hint !== 'function' || d.hint(why) || d.isOpen)) return
      if (inPlay()) state.netMoved = true
      else retryDirect('signal', why)
    }

    // Chute d'un canal ouvert (onState) : hors manche, hello redit à +1 s, +3 s et +10 s (DIRECT_REOPEN_MS) ; pendant
    // une manche, rien avant la première phase hors manche (netMoved). Une tentative en cours saute son tour : le
    // module redit lui-même hello après un échec.
    function channelLost() {
      stopReopen()
      if (inPlay()) {
        state.netMoved = true
        return
      }
      reopenTimers = DIRECT_REOPEN_MS.map((ms) => setTimeout(() => {
        const d = state.direct
        if (d && !d.isOpen && !state.directTrying) netSignal(1)
      }, ms))
    }

    function stopReopen() {
      for (const t of reopenTimers) clearTimeout(t)
      reopenTimers = []
    }

    // Cause montrée : celle du module, remplacée par app après un échec dans un navigateur d'app (nortc excepté), qui
    // n'a le réseau local qu'avec son autorisation ; sans WebRTC, nortc, posé ici puisqu'il n'y a pas de module.
    // NOTE 2026-12 (constat D3) : le conseil nomme Safari et le « Réseau local » d'iOS, et GSA/, FBAV, Instagram et Line/
    //   se trouvent aussi dans les navigateurs d'app d'Android ; othernet (adresses publiques différentes) et size ne se
    //   règlent ni par Safari ni par l'autorisation. « Pas Android » plutôt que /iPhone/ : l'iPad s'annonce « Macintosh ».
    // NOTE 2026-12 (constat D-app-1) : nocand, côté manette, dit que l'écran n'a envoyé aucun candidat ; le conseil
    //   Safari ou « Réseau local » y était faux et cachait le texte écrit pour ce cas. Sans grand écran, les joueurs
    //   peuvent être loin : la cause d'origine passe le filtre SCREEN_WHY, et aucun app n'est tiré de samenat ou timeout.
    function directWhy(st) {
      if (state.noRtc) return 'nortc'
      const why = typeof st.why === 'string' ? st.why : null
      const ua = String((globalThis.navigator && navigator.userAgent) || '')
      if (!why || state.noScreen || ['nortc', 'nocand', 'othernet', 'size'].includes(why)) return why
      return appBrowser() && !/Android/.test(ua) ? 'app' : why
    }

    // Pastille cerclée (on), pointillée (trying) ou sans cercle (off, aussi pour un navigateur sans WebRTC) ; lignes de
    // l'attente et de la fiche, lues hors manche seulement.
    // NOTE 2026-12 : « même Wi-Fi » suit le chemin lu par le module (kind), et non plus l'absence de serveur STUN : avec
    // STUN, la manette ne disait jamais si son canal passait par le Wi-Fi, la box ou Internet.
    function renderDirect() {
      const d = state.direct
      const mode = d ? (d.isOpen ? 'on' : state.directTrying ? 'trying' : 'off') : state.noRtc ? 'off' : ''
      if (mode) root.dataset.direct = view.dot.dataset.direct = mode
      else { delete root.dataset.direct; delete view.dot.dataset.direct }
      const st = d ? d.stats() : {}
      const why = mode === 'off' ? directWhy(st) : null
      let text = ''
      if (mode === 'on') {
        text = ['Lien direct', PATH_TEXT[st.kind] || '', Number.isFinite(st.rtt) ? Math.max(1, Math.round(st.rtt)) + ' ms' : '']
          .filter(Boolean).join(' · ')
      } else if (mode === 'trying') {
        text = 'Lien direct…'
      } else if (why && WHY_TEXT[why] && !(state.noScreen && SCREEN_WHY.includes(why))) {
        text = WHY_TEXT[why]
      } else if (mode === 'off') {
        // timeout, cause inconnue ou module de la 2.8.0 : textes d'avant.
        // Sans grand écran, les joueurs peuvent être loin : aucun Wi-Fi à rejoindre. La 4G ne se lit que sur Android.
        const cellular = navigator.connection && navigator.connection.type === 'cellular'
        text = state.noScreen ? 'Par Internet'
          : cellular ? 'Par Internet (4G/5G) : rejoins le Wi-Fi de l’écran'
            : 'Par Internet : rejoins le Wi-Fi de l’écran (pas le réseau invité)'
      }
      if (netWatch && mode) {
        const ms = (v) => (Math.round(v * 10) / 10).toLocaleString('fr-FR') + ' ms'
        if (state.warmMs !== null) text += ' · gel ' + ms(state.warmMs)
        if (Number.isFinite(st.sendWait50) && Number.isFinite(st.sendWait95)) {
          text += ' · envoi ' + ms(st.sendWait50) + ' (95 % : ' + ms(st.sendWait95) + ')'
        }
        // §14.7 : bandes du miroir reçues par le canal 'mir', pour l'essai d'une partie sans grand écran ; relu à chaque
        // affichage de la ligne, donc hors manche. Un lien d'avant ce canal n'a pas de mirGot : rien n'est ajouté.
        if (Number.isFinite(st.mirGot)) text += ' · ' + st.mirGot + (st.mirGot > 1 ? ' bandes' : ' bande') + ' du miroir'
        // Q1-22 : délai du geste au pas appliqué par l'hôte, mesuré pendant la manche, lu ici hors manche.
        const lag = ackStats()
        if (lag) text += ' · geste-pas ' + ms(lag.p50) + ' (95 % : ' + ms(lag.p95) + ', ' + lag.n + ' mesures)'
        text += netDetail(st)
      }
      // La ligne de l'attente reste la première du document : c'est elle que lisent les suites.
      for (const line of [view.waitNet, view.briefNet]) {
        line.textContent = text
        line.dataset.mode = mode
        line.hidden = !text || inPlay()
      }
    }

    // 2026-12 (§14.6) : suite du relevé &net=1 pour l'essai réel (docs/ESSAI-REEL.md, partie C) : chemin, génération
    // ICE, réparations, tentatives, cause, candidats par type, rejets, état LNA et navigateur repéré. Des types et des
    // compteurs seulement, jamais une adresse. Un champ qu'un direct-link.js de la 2.8.0 n'a pas n'est pas écrit.
    function netDetail(st) {
      const num = Number.isFinite
      let text = ''
      if (st.kind !== undefined) {
        text += ' · chemin ' + (st.kind || 'inconnu') + (st.kind && st.local && st.remote ? ' (' + st.local + '↔' + st.remote + ')' : '')
      }
      if (num(st.gen)) text += ' · génération ' + st.gen
      if (num(st.repairs)) text += ' · réparations ' + st.repairs + (num(st.hints) ? ', demandes ' + st.hints : '')
      if (num(st.attempts)) text += ' · tentatives ' + st.attempts + ', échecs ' + (num(st.failed) ? st.failed : 0)
      const why = directWhy(st)
      // La cause mesurée par le module reste lisible derrière app (constat D3) : « cause app (timeout) ».
      if (why) text += ' · cause ' + why + (why === 'app' && typeof st.why === 'string' ? ' (' + st.why + ')' : '')
      const c = st.cands
      const side = (s) => [s.host + ' hôte', s.mdns + ' .local', s.srflx + ' srflx', s.prflx + ' prflx'].join(', ')
      if (c && c.local && c.remote) text += ' · candidats ici ' + side(c.local) + ' ; en face ' + side(c.remote)
      // Rejets de addIceCandidate : un nombre, ou par précaution un objet compté par nom d'erreur comme chez l'hôte.
      const rej = st.candRejected && typeof st.candRejected === 'object'
        ? Object.values(st.candRejected).reduce((a, b) => a + (num(b) ? b : 0), 0) : st.candRejected
      if (num(rej)) text += ' · rejets ' + rej
      const app = appBrowser()
      return text + ' · LNA ' + (lnaState || 'inconnu') + ' · navigateur ' + (app ? 'd’app (' + app + ')' : 'ordinaire')
    }

    // &net=1 : état de Local Network Access, même lecture que l'écran (§14.6), utile sur Chrome Android. Lu seulement,
    // jamais demandé : la page ne provoque pas l'invite. Nom inconnu ou API absente : état inconnu (null).
    async function readLna() {
      let found = null
      for (const name of ['local-network-access', 'local-network']) {
        try {
          found = (await navigator.permissions.query({ name })).state
          break
        } catch (err) { /* nom que ce navigateur ne connaît pas, ou permissions absent */ }
      }
      lnaState = typeof found === 'string' ? found : null
      renderDirect()
    }

    function haltInput() {
      if (state.deck) state.deck.setEnabled(false)
      sender.stop(state.linkUp)
    }

    function show(screen) {
      if (screen !== 'play') {
        haltInput()
        setLandscape(false)
      }
      // L'essai (§15.5) ne répond que sur son écran : ailleurs, ses commandes relâchent tout et ignorent les doigts.
      if (screen !== 'brief' && state.trial) state.trial.setEnabled(false)
      // v1.9 (décision 2) : un autre écran s'ouvre par son haut ; la feuille de valeurs ne vit que sur la fiche.
      const moved = root.dataset.screen !== screen
      if (screen !== 'brief') closeSheet()
      root.dataset.screen = screen
      if (moved) resetScroll()
      renderSocial()
    }

    function stopLegends() {
      clearTimeout(legendTimer)
      legendTimer = 0
      legendWait = false
    }

    function fadeLegends() {
      stopLegends()
      legendTimer = setTimeout(() => { legendTimer = 0; delete root.dataset.legend }, LEGEND_MS)
    }

    // Légendes de la manche (décision du propriétaire, 2026-11-14) : au décompte, puis 5 s après le passage en playing.
    // NOTE 2026-11 : au tour par tour ou en mixte, qui attend son tour au passage en playing a les commandes grisées ;
    // ses 5 s partent à sa première main (setTour), sinon les légendes s'effaçaient avant son premier coup. Le premier
    // playing arrive souvent avant le premier tour (l'hôte ne l'a pas encore reçu du jeu) : le rythme de la fiche décide.
    function runLegends(phase, before, joining) {
      if (phase === before && !joining) return
      stopLegends()
      root.dataset.legend = 'on'
      if (phase !== 'playing') return
      const info = state.game && state.game.info
      const turns = Boolean(info && (info.mode === 'turns' || info.mode === 'mixed'))
      if (waitingTurn() || (turns && !state.tour)) legendWait = true
      else fadeLegends()
    }

    // « 3, 2, 1 » décompté ici depuis phase.data.seconds (COUNTDOWN_FROM de l'hôte) ; 0 ou absent : « Prêt ? ».
    function runCount(phase, data, fresh) {
      if (phase === 'countdown' && !fresh) return
      clearInterval(countTimer)
      countTimer = 0
      const seconds = phase === 'countdown' && data ? Number(data.seconds) : 0
      const digits = Number.isInteger(seconds) && seconds >= 1 && seconds <= 9
      root.dataset.count = digits ? 'n' : 'ask'
      if (!digits) {
        view.count.textContent = 'Prêt ?'
        return
      }
      const endsAt = Date.now() + seconds * 1000
      const draw = () => { view.count.textContent = String(Math.max(1, Math.ceil((endsAt - Date.now()) / 1000))) }
      draw()
      countTimer = setInterval(draw, TURN_CLOCK_MS)
    }

    // opts.again : l'hôte a retiré ce joueur, le bouton rejoint la même salle comme un nouveau venu (§12.6, règle 5).
    // opts.forget : la salle n'existe plus, son code est effacé (le prénom reste proposé) pour viser une autre soirée
    // (§12.6, règles 1 et 6). opts.calm : fin normale, pas une panne.
    function showFail(title, text, opts) {
      const again = Boolean(opts && opts.again)
      state.failAgain = again
      view.failTitle.textContent = title
      view.failText.textContent = text
      view.failGo.disabled = false
      view.failGo.textContent = again ? 'Rejoindre à nouveau' : opts && opts.forget ? 'Rejoindre une soirée' : 'Rejoindre une partie'
      // Une soirée finie normalement n'est pas une panne : le titre n'est pas rouge (controller.css).
      root.dataset.fail = opts && opts.calm ? 'calm' : ''
      if (opts && opts.forget) {
        state.code = ''
        view.code.value = ''
        renderCode()
        // Recharger la page ne doit pas viser une salle disparue.
        try { history.replaceState(null, '', location.pathname) } catch (err) { /* page sans historique */ }
      }
      show('fail')
    }

    // Secousse du jeu (SPEC §8) ou main qui arrive : sans vibreur (iPhone), le cadre de l'écran s'allume à la couleur
    // du joueur le temps de la secousse, assez longtemps pour se voir du coin de l'œil.
    function shake(ms) {
      if (buzz(ms) || !(ms > 0)) return
      root.classList.add('is-shake')
      clearTimeout(shakeTimer)
      shakeTimer = setTimeout(() => root.classList.remove('is-shake'), Math.max(SHAKE_MIN_MS, ms))
    }

    /* Message du jeu (a.tell, SPEC §11). v1.9 (décision 9) : le jeu le dit au premier ramassage d'un objet. Le relais
       ne passe que le texte (20 caractères, G1 : capitales sans accent) : l'objet se reconnaît à son nom, celui de son
       identifiant item:<id> de l'index (« meche-rapide » pour « MECHE RAPIDE »), dont l'icône s'affiche à côté. Un
       message jamais reçu dans ce jeu reste plus longtemps et vibre : c'est une découverte. */
    const TELL_FIRST_MS = 4200
    const HELP_ITEMS_MAX = 24
    const HELP_TELLS_MAX = 12
    const TELL_FIRST_BUZZ_MS = 50
    // NOTE 2026-12 (2.12.1, PROTOCOL §27.3) : un jeu v1.15 nomme l'image (`a.tell(p, texte, { art })`, relayée en
    //   `art`) : elle s'affiche telle quelle si l'index la connaît, sans deviner par les mots ; une clé inconnue ne
    //   montre rien. Sans `art`, la recherche par les mots (tellItem) reste, DEPRECATED 2026-12 pour un jeu v1.15.
    function onTell(raw, artKey) {
      if (typeof raw !== 'string' || !raw) return
      const text = raw.slice(0, TELL_MAX)
      const seen = state.tellsSeen || (state.tellsSeen = new Set())
      const first = !seen.has(text)
      seen.add(text)
      const off = state.game ? officialOf(state.game.slug) : null
      const named = typeof artKey === 'string' && artKey.length <= 48 && ART_KEY.test(artKey)
      const key = !off ? '' : named ? (own(off.art, artKey) ? artKey : '') : tellItem(text, Object.keys(off.art))
      showTell(text, first ? TELL_FIRST_MS : 0, { first, art: key ? off.art[key] : '' })
      if (first) shake(TELL_FIRST_BUZZ_MS)
    }

    /* NOTE 2026-12 (2.12.1, audit de clarté 32) : l'objet se cherchait comme un bout de texte : « UN PETARD DE MOINS »
       et « PORTEE REDUITE » montraient l'icône du bonus (item:petard, item:portee), « GOBE-PETARD » celle du pétard.
       Le nom se cherche désormais en mots entiers (le tiret colle les mots), le plus long d'abord ; un message qui dit
       une perte (MOINS, REDUIT, -1) prend l'objet moins-<id> s'il existe, et sinon aucune icône plutôt qu'un bonus. */
    const TELL_LOSS = /(^|\s)(MOINS|REDUITE?S?|-\s?\d*)(\s|$)/
    function tellItem(text, keys) {
      const said = ' ' + text.toUpperCase().replace(/[^A-Z0-9-]+/g, ' ').trim() + ' '
      const named = (k) => said.includes(' ' + k.slice(5).replace(/-/g, ' ').toUpperCase() + ' ')
        || said.includes(' ' + k.slice(5).toUpperCase() + ' ')
      const items = keys.filter((k) => k.startsWith('item:')).sort((x, y) => y.length - x.length)
      const loss = TELL_LOSS.test(' ' + text.toUpperCase() + ' ')
      for (const k of items) {
        if (!named(k)) continue
        if (!loss || k.startsWith('item:moins-')) return k
        const minus = 'item:moins-' + k.slice(5)
        return items.includes(minus) ? minus : ''
      }
      return ''
    }

    function showTell(text, ms, opts) {
      if (text == null || text === '') return
      view.tellText.textContent = String(text).slice(0, TELL_MAX)
      setArt(view.tellArt, opts && opts.art ? opts.art : '')
      view.tell.classList.toggle('is-first', Boolean(opts && opts.first))
      view.tell.classList.add('is-on')
      clearTimeout(tellTimer)
      tellTimer = setTimeout(() => view.tell.classList.remove('is-on'), ms || TELL_MS)
    }

    // En foule, l'hôte n'écrit à aucune manette en particulier : le rang de l'équipe se lit, par sa couleur,
    // dans le classement diffusé avec la phase « over ».
    function teamResult(data) {
      const ranking = data && Array.isArray(data.ranking) ? data.ranking : []
      // v1.9 : le classement d'un jeu à couleurs de joueurs porte la couleur du thème, celle de l'écran.
      const mine = [state.color, seatColor(state.color)]
      const i = ranking.findIndex((row) => row && mine.includes(String(row.color).toLowerCase()))
      if (i < 0) return null
      // NOTE 2026-12 (2.12.1, PROTOCOL §27, a.setPlace) : place donnée par le jeu (ex aequo 1, 1, 3), sinon le rang.
      const place = Number(ranking[i].place)
      return { rank: Number.isInteger(place) && place >= 1 && place <= 8 ? place : i + 1, score: Number(ranking[i].score) }
    }

    // data.stage vient de l'hôte (§11.2) : bornée, et annoncée seulement quand le niveau change, car l'hôte la redonne
    // à chaque annonce de phase (pause, reprise, tour, manette revenue).
    function readStage(data) {
      const stage = data && data.stage
      if (!stage || typeof stage !== 'object') return null
      const n = Number(stage.n)
      const total = Number(stage.total)
      const ok = Number.isInteger(total) && total >= 2 && total <= STAGES_MAX && Number.isInteger(n) && n >= 1 && n <= total
      return ok ? { n, total } : null
    }

    function showStage(stage) {
      if (!stage || stage.n === state.stage) return
      state.stage = stage.n
      view.stage.textContent = 'NIVEAU ' + stage.n + ' / ' + stage.total
      view.stage.classList.add('is-on')
      clearTimeout(stageTimer)
      stageTimer = setTimeout(() => view.stage.classList.remove('is-on'), STAGE_MS)
    }

    // Hors partie, le compteur repart de zéro : la partie suivante annonce de nouveau son premier niveau.
    function hideStage() {
      state.stage = 0
      clearTimeout(stageTimer)
      view.stage.classList.remove('is-on')
    }

    // Fin de partie (SPEC §14) : issue d'une partie coopérative, record battu en survie. Sans ces champs, rien ne change.
    function readEnd(data) {
      const outcome = data && (data.outcome === 'win' || data.outcome === 'lose') ? data.outcome : null
      return { outcome, record: Boolean(data && data.record === true) }
    }

    /* v1.9, podium d'un jeu habillé (décision 2) : pas de « points », qui n'y existent pas. Avec une progression lue
       dans data.pre (or et grade du compte Google pour ce jeu) : l'avatar de la place (art avatar:<n>), l'or et ce que
       la partie a rapporté ou coûté depuis le salon, le grade et l'XP. Sans progression, le score reste, sans unité. */
    function renderOverMe(score) {
      const prof = state.theme ? myProfile() : null
      showIf(view.overMe, Boolean(prof))
      if (state.theme && score !== null) {
        view.overScore.textContent = prof ? '' : 'Score : ' + goldText(score)
        view.overScore.classList.toggle('hidden', Boolean(prof))
      }
      if (!prof) return
      const i = Object.keys(COLOR_NAMES).indexOf(state.color)
      // v1.15, perso (§28.12) : l'image de son perso, dans sa couleur, pas l'avatar du rang de couleur.
      const mine = castMine()
      setArt(view.overAvatar, state.cast ? (mine === null ? '' : castArtUrl(mine)) : i >= 0 ? artUrl('avatar:' + i) : '')
      const delta = Number.isInteger(state.goldBefore) ? prof.gold - state.goldBefore : 0
      view.overGold.replaceChildren('Ton or : ' + goldText(prof.gold))
      if (delta) {
        view.overDelta.textContent = signedText(delta)
        view.overDelta.dataset.sign = delta > 0 ? 'up' : 'down'
        view.overGold.append(' ', view.overDelta)
      }
      const grade = typeof prof.grade === 'number' ? 'Grade ' + goldText(prof.grade) : prof.grade
      view.overGrade.textContent = [grade, 'XP ' + goldText(prof.xp) + (prof.next ? ' / ' + goldText(prof.next) : '')].filter(Boolean).join(' · ')
    }

    // En coopération, on gagne ou on perd ensemble : pas de rang, l'issue d'abord, puis la part de chacun.
    function renderOver() {
      const result = state.result
      const coop = state.outcome != null
      const ranked = !coop && Boolean(result && result.rank >= 1)
      const scored = Boolean(result && Number.isFinite(result.score))
      view.overOutcome.textContent = coop ? OUTCOMES[state.outcome] : ''
      view.overOutcome.dataset.outcome = state.outcome || ''
      view.overOutcome.classList.toggle('hidden', !coop)
      view.overRecord.classList.toggle('hidden', !state.record)
      let label = ranked ? (state.team != null ? 'Ton équipe termine' : 'Tu termines') : 'Manche terminée'
      if (coop) label = scored ? (state.team != null ? 'Part de ton équipe' : 'Ta part') : ''
      view.overLabel.textContent = label
      view.overLabel.classList.toggle('hidden', !label)
      view.overRank.textContent = ''
      if (ranked) {
        view.overRank.append(String(result.rank), el('small', '', result.rank === 1 ? 'er' : 'e'))
      }
      view.overRank.classList.toggle('hidden', !ranked)
      // §16.4 : le titre se montre aussi en coopération et sans rang, car tout le monde en reçoit un.
      const award = result && typeof result.award === 'string' ? result.award : ''
      view.overAward.textContent = ''
      // NOTE 2026-12 (audit manette 19) : casse ordinaire, la feuille met les capitales hors d'un jeu habillé.
      if (award) view.overAward.append(el('small', '', 'Ton titre :'), ' ', award)
      view.overAward.classList.toggle('hidden', !award)
      // NOTE 2026-12 (audit manette 18) : pluriel dès deux points, négatifs compris (« −3 points »), vrai signe moins.
      view.overScore.textContent = scored ? String(result.score).replace('-', '−') + (Math.abs(result.score) >= 2 ? ' points' : ' point') : ''
      view.overScore.classList.toggle('hidden', !scored)
      renderOverMe(scored ? result.score : null)
      renderSaveLine()
      view.overNext.classList.toggle('hidden', !state.bench)
      // Ligne « Ensuite » (§15.5) pour qui reste assis, quand l'hôte envoie la fiche (soirée neuve).
      const then = state.game && state.game.info && !state.bench
      view.overThen.textContent = !then ? 'Regarde l’écran pour la suite.'
        : isChef() ? BRIEF_TEXT.nextMe : state.pre && state.pre.chef !== null ? BRIEF_TEXT.nextChef : BRIEF_TEXT.next
    }

    // data.turn vient de l'hôte, qu'on ne connaît pas : nom et couleur sont bornés avant d'entrer dans la page.
    // turn.pid nul : un coup se résout (PROTOCOL §9.1), personne n'a la main, l'état est le même pour tous.
    // turn.all : phase tous ensemble (§10.2), chacun a la main, chacun voit le même chrono.
    function readTour(data) {
      const turn = data && data.turn
      if (!turn || typeof turn !== 'object') return null
      const seconds = Number(turn.seconds)
      const left = Number.isFinite(seconds) ? Math.max(0, Math.min(TURN_SECONDS_MAX, seconds)) : 0
      // v1.7 : dir (1 ou -1) au premier tour d'une manche en ordre tiré, held pendant un chrono figé (a.holdTurn).
      const dir = turn.dir === 1 || turn.dir === -1 ? turn.dir : 0
      const held = turn.held === true
      if (turn.all === true) return { mine: false, all: true, played: false, name: '', color: '', seconds: left, dir, held }
      if (turn.pid == null) return { mine: false, all: false, played: true, name: '', color: '', seconds: 0, dir, held: false }
      return {
        mine: state.team == null && Number.isInteger(turn.pid) && turn.pid === state.pid,
        all: false,
        played: false,
        name: cleanName(turn.name).toUpperCase() || 'JOUEUR',
        color: HEX_COLOR.test(String(turn.color)) ? String(turn.color) : '#ffffff',
        seconds: left,
        dir,
        held,
      }
    }

    // NOTE 2026-11 (v1.7, turn.order 'random') : l'hôte ne dit le sens qu'au premier tour de chaque manche ; la manette
    // l'annonce alors (bulle de 3 s, 20 caractères au plus comme toute bulle) et le garde en flèche dans le bandeau jusqu'à
    // la fin de la manche. → : sens normal, l'ordre des places (gauche à droite dans le bandeau de l'écran) ; ← : inverse.
    const DIR_ARROWS = { 1: '→', '-1': '←' }
    const DIR_TELL_MS = 3000
    function setTourDir(tour) {
      if (!tour) state.tourDir = 0
      else if (tour.dir) {
        state.tourDir = tour.dir
        showTell(tour.dir === 1 ? 'SENS NORMAL →' : 'SENS INVERSE ←', DIR_TELL_MS)
      }
      view.tourDir.textContent = DIR_ARROWS[state.tourDir] || ''
      if (state.tourDir) view.tourDir.setAttribute('aria-label', state.tourDir === 1 ? 'Sens du tour de table : normal, dans l’ordre des places' : 'Sens du tour de table : inverse')
      else view.tourDir.removeAttribute('aria-label')
    }

    // Ce que le joueur vit : 'all' (tous ensemble), 'me' (à lui), 'played' (coup en résolution) ou 'wait'.
    const tourKind = (tour) => (!tour ? '' : tour.played ? 'played' : tour.all ? 'all' : tour.mine ? 'me' : 'wait')

    // Compte à rebours local : l'hôte redonne le temps restant à chaque annonce (début de tour, pause, reprise, retour).
    function runClock(seconds, frozen) {
      const endsAt = Date.now() + seconds * 1000
      const draw = () => { view.tourClock.textContent = String(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))) }
      draw()
      if (!frozen) tourTimer = setInterval(draw, TURN_CLOCK_MS)
    }

    const TOUR_LABELS = { all: 'TOUS ENSEMBLE !', me: 'À TOI !', played: 'COUP JOUÉ', wait: 'TOUR DE' }

    function setTour(tour, paused) {
      const before = tourKind(state.tour)
      const kind = tourKind(tour)
      state.tour = tour
      clearInterval(tourTimer)
      tourTimer = 0
      setTourDir(tour)
      // a.holdTurn (v1.7) : chrono figé au temps restant, signe de pause ; l'annonce suivante le relance (runClock).
      if (tour && tour.held) root.dataset.held = 'on'
      else delete root.dataset.held
      if (!tour) {
        delete root.dataset.tour
        return
      }
      root.dataset.tour = kind
      // Tous ensemble, chacun joue pour soi : le bandeau prend la couleur du joueur, comme à son tour.
      if (kind === 'all') root.style.setProperty('--turn', 'var(--me)')
      else if (kind !== 'played') root.style.setProperty('--turn', tour.color)
      view.tourLabel.textContent = TOUR_LABELS[kind]
      view.tourName.textContent = kind === 'wait' ? tour.name : ''
      view.tourClock.textContent = ''
      if (kind !== 'me' && kind !== 'all') return
      // Première main de la manche : les légendes restées allumées commencent leurs 5 s (runLegends).
      if (legendWait) fadeLegends()
      runClock(tour.seconds, paused || tour.held)
      // NOTE 2026-12 (2.12.1, M17) : le chiffre seul pouvait se lire comme un compte de tours ; il dit des secondes.
      view.tourClock.setAttribute('aria-label', kind === 'me' ? 'Secondes pour jouer ton tour' : 'Secondes pour jouer')
      // Le téléphone vibre quand la main arrive, pas à chaque rappel de l'hôte pendant ce même tour ou cette même phase.
      if (kind !== before) shake(kind === 'all' ? TOGETHER_BUZZ_MS : TURN_BUZZ_MS)
    }

    // PROTOCOL §11.2 : pendant la manche, la manette porte la couleur que le style du jeu donne au joueur à l'écran
    // (data.colors : les huit couleurs du style, dans l'ordre de celles du salon) ; hors manche, celle du salon.
    function roundColor(data) {
      const colors = data && data.colors
      const i = Object.keys(COLOR_NAMES).indexOf(state.color)
      // v1.9 : un jeu qui a ses couleurs de joueurs (theme.players) n'a pas de style qui les change ; v1.10 (Q1-2) : seule
      // « Couleurs contrastées » de l'écran lui envoie data.colors, qui passe alors avant theme.players.
      if (state.theme && state.theme.players && !(Array.isArray(colors) && colors.length === 8)) return seatColor(state.color)
      const hex = Array.isArray(colors) && i >= 0 ? String(colors[i]) : ''
      return HEX_COLOR.test(hex) ? hex : state.color
    }

    // Couleur du joueur (--me : bandeau, boutons, attente) et nom de couleur de l'attente. Le nom (« VERT », « ROSE »)
    // est celui du néon d'Arcadian : dans un jeu qui a ses couleurs de joueurs, il mentirait, la place dit « PRÊT ».
    function paintSeat() {
      // NOTE 2026-12 (perso, §28.12) : dans un jeu à cast, sans perso, aucune couleur : la teinte neutre du thème, et
      //   l'attente dit le numéro de place ; avec un perso, le nom de sa couleur tel que l'écran le montre.
      const neutral = Boolean(state.cast) && !state.color
      if (!state.color && !neutral) return
      const playing = inPlay() && seated()
      root.style.setProperty('--me', neutral ? (state.theme ? state.theme.colors.muted : 'var(--muted)')
        : playing ? roundColor(state.phaseData) : seatColor(state.color))
      const named = state.cast ? (neutral ? (quality.num ? 'N° ' + quality.num : '') : state.cast.names[castMine() >> 3])
        : state.theme && state.theme.players ? '' : COLOR_NAMES[state.color]
      view.waitColor.textContent = named || (state.team != null ? 'N° ' + (Number(state.team) + 1) : 'PRÊT')
      // v1.10 (SPEC B6, §20.7) : fanion et liseré du camp de la manche ; le pseudo garde la couleur de la place.
      const side = state.side === 0 || state.side === 1 ? state.side : null
      // NOTE 2026-12 (v1.14, §23.1) : la forme de l'équipe (● ou ◆) remplace le fanion : jamais la couleur seule (B6).
      showIf(view.whoFlag, false)
      view.whoMark.textContent = side === null ? '' : TEAM_MARKS[side]
      showIf(view.whoMark, side !== null)
      if (side === null) {
        delete root.dataset.side
        root.style.removeProperty('--side')
      } else {
        root.dataset.side = String(side)
        root.style.setProperty('--side', campColor(side))
        view.whoFlag.setAttribute('aria-label', 'Équipe ' + (side + 1))
        view.whoMark.setAttribute('aria-label', 'Équipe ' + (side + 1))
      }
    }

    // v1.10 (§20.7) : camp de ce téléphone, lu dans data.sides de la phase playing ; gardé au podium (interfaces.md),
    // oublié au salon. Un hôte v1.9 ou une partie sans camps ne dit rien : pas de fanion.
    function readSide(phase, data) {
      if (phase === 'lobby') return null
      if (phase !== 'playing') return state.side === undefined ? null : state.side
      const sides = data && data.sides && typeof data.sides === 'object' ? data.sides : null
      const v = sides && state.pid !== null && own(sides, String(state.pid)) ? sides[String(state.pid)] : null
      return v === 0 || v === 1 ? v : null
    }

    // joining : phase lue dans « joined » (arrivée ou retour), où le lien direct se propose aussi.
    /* v1.10 (PROTOCOL §21.5) : qualité de salon de la manette. Rien de ce bloc ne part vers l'hôte. */

    // Q1-3 (B6) : numéro de place, le même que l'écran pose au bandeau, au salon et au podium. En foule (équipe), la
    // place n'a pas de numéro : la couleur de l'équipe suffit.
    // NOTE 2026-12 : le numéro vient de data.pre.seats (salon et podium) et reste affiché pendant la manche, où data.pre
    //   n'existe pas ; jamais pid + 1, qui diffère de la place dès qu'un joueur part ou passe au banc.
    function renderNum() {
      const seats = state.pre && state.pre.seats
      if (seats) quality.num = state.team == null && state.pid !== null && own(seats, String(state.pid)) ? seats[String(state.pid)] : 0
      const n = quality.num ? String(quality.num) : ''
      view.whoNum.textContent = n
      view.whoNum.hidden = !n
      // NOTE 2026-12 (débordements, 2) : la pastille du lien se pose dans le coin du numéro, pour laisser sa place au
      //   pseudo ; sans numéro (foule, hôte ancien), elle reprend la sienne au bout du groupe.
      if (n) view.whoNum.append(view.dot)
      else view.whoNum.parentNode.append(view.dot)
      view.whoNum.setAttribute('aria-label', n ? 'Place ' + n : '')
      view.waitNum.textContent = n ? 'Place n° ' + n : ''
      view.waitNum.hidden = !n
    }

    // Q1-12 : { k: 'cause', text, by, color } de l'hôte (a.cause du jeu). Texte déjà nettoyé par le noyau (G1) ; on ne
    // se fie pas à l'hôte pour autant : caractères de contrôle retirés, longueur bornée, couleur au format #rrggbb.
    function onCause(m) {
      const text = typeof m.text === 'string' ? m.text.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, CAUSE_TEXT_MAX) : ''
      if (!text) return
      // by : pseudo de l'auteur (le relais le passe au filtre G1) ou pid du relais ; absent, le terrain ou le jeu.
      const by = typeof m.by === 'string' ? cleanName(m.by) || null : Number.isInteger(m.by) && m.by >= 0 && m.by < 99 ? m.by : null
      const color = typeof m.color === 'string' && HEX_COLOR.test(m.color) ? m.color.toLowerCase() : ''
      quality.cause = { text, by, color }
      renderCause()
      shake(CAUSE_BUZZ_MS)
    }

    function renderCause() {
      const c = quality.cause
      if (!c) {
        delete root.dataset.cause
        return
      }
      // NOTE 2026-12 (débordements, 1) : pleine 4 s, puis réduite à sa seule ligne, pour rendre la place aux commandes.
      root.dataset.cause = 'on'
      clearTimeout(quality.causeTimer)
      quality.causeTimer = setTimeout(() => { if (quality.cause === c) root.dataset.cause = 'small' }, CAUSE_FULL_MS)
      view.causeText.textContent = c.text
      // Un pid qui n'est pas celui de ce téléphone ne dit rien de lisible : la couleur de l'auteur parle seule.
      const byText = typeof c.by === 'string' ? (c.by === state.name ? 'Par toi-même' : 'Par ' + c.by) : c.by === state.pid ? 'Par toi-même' : ''
      view.causeBy.textContent = byText
      view.causeBy.hidden = !byText
      // Couleur de l'auteur traduite par le thème du jeu, comme les places du salon (seatColor).
      if (c.color) view.cause.style.setProperty('--by', seatColor(c.color))
      else view.cause.style.removeProperty('--by')
    }

    // NOTE 2026-12 (audit 2.11.3, 3) : le décompte se lit aussi sur l'écran d'essai, où sont tous les joueurs prêts ;
    //   il ne vivait que dans la fiche, cachée pendant l'essai, et la manche partait sans prévenir.
    function autoText() {
      const secs = root.dataset.auto === 'on' ? Math.ceil((quality.autoEnds - Date.now()) / 1000) : 0
      return secs >= 1 ? 'Départ dans ' + secs + ' s' : ''
    }

    // Départ annulé (« Attendre » sur l'écran) ou fini : l'essai ne garde pas un « Départ dans 2 s » figé.
    function autoTextEnd() {
      view.tryText.textContent = tryLine()
    }

    // Ligne de l'essai. Le chef aux Prêts (compté prêt par l'écran, sans « Je suis prêt ») voit aussi le décompte : il
    // peut être dans l'essai quand l'autre téléphone se dit prêt, et la manche partirait sans qu'il le lise.
    function tryLine() {
      const counted = (canReady() && state.ready) || (Boolean(state.pre) && state.phase === 'lobby' && state.pre.step === 'pret' && isChef())
      return (counted && autoText()) || (canReady() && state.ready ? 'Prêt ! Regarde l’écran' : 'Essaie : rien ne part vers le jeu')
    }

    // Q1-18 : départ automatique de l'étape Prêts (data.pre.auto), décompté ici entre deux redites de l'hôte.
    function renderAuto() {
      clearInterval(quality.autoTimer)
      quality.autoTimer = 0
      const left = state.pre && state.pre.step === 'pret' ? state.pre.auto : 0
      if (!left) {
        delete root.dataset.auto
        autoTextEnd()
        return
      }
      quality.autoEnds = Date.now() + left * 1000
      const draw = () => {
        const secs = Math.ceil((quality.autoEnds - Date.now()) / 1000)
        if (secs >= 1) {
          view.auto.textContent = 'Tout le monde est prêt : départ dans ' + secs + ' s'
          view.tryText.textContent = tryLine()
          return
        }
        clearInterval(quality.autoTimer)
        quality.autoTimer = 0
        delete root.dataset.auto
        autoTextEnd()
      }
      root.dataset.auto = 'on'
      draw()
      quality.autoTimer = setInterval(draw, TURN_CLOCK_MS)
    }

    // Q1-18 (REFERENTIEL 95) : réveil du serveur, une étape nommée et le temps écoulé dès la première seconde ; le point
    // animé de la notice (data-wait) se fige sous mouvement réduit, le compteur de secondes reste.
    function wakeStart() {
      quality.wakeSince = Date.now()
      clearInterval(quality.wakeTimer)
      quality.wakeTimer = setInterval(wakeDraw, WAKE_TICK_MS)
      wakeDraw()
    }
    function wakeDraw() {
      if (!state.wanted || state.joined) return wakeStop()
      const ms = Date.now() - quality.wakeSince
      const step = state.linkUp ? 2 : ms >= SLOW_LINK_MS ? 1 : 0
      setNotice('Étape ' + (step + 1) + ' sur ' + WAKE_STEPS.length + ' : ' + WAKE_STEPS[step] + ' · ' + Math.floor(ms / 1000) + ' s', true)
      view.notice.dataset.wait = 'on'
    }
    function wakeStop() {
      clearInterval(quality.wakeTimer)
      quality.wakeTimer = 0
      delete view.notice.dataset.wait
    }

    // Q1-18 : taille du texte de 100 à 200 % (controller.css agrandit les textes par --pad-zoom, pas les commandes).
    function applyText() {
      if (quality.text === TEXT_SIZES[0]) delete root.dataset.text
      else root.dataset.text = String(quality.text)
      root.style.setProperty('--pad-zoom', String(quality.text / 100))
    }

    function renderSettings() {
      view.sensValue.textContent = quality.sens + ' %'
      view.sensLess.disabled = quality.sens <= SENS.MIN
      view.sensMore.disabled = quality.sens >= SENS.MAX
      for (const b of view.textSizes) {
        const on = Number(b.dataset.size) === quality.text
        b.classList.toggle('is-on', on)
        b.setAttribute('aria-pressed', String(on))
      }
    }

    // Q1-18 (REFERENTIEL 62) : but, légende et astuces se rouvrent à tout moment ; sans jeu choisi, les réglages seuls.
    function openHelp() {
      const game = state.game
      const info = game && game.info
      view.helpTitle.textContent = game && game.title ? game.title : 'Ta manette'
      view.helpAim.textContent = info && info.aim ? 'Le but : ' + info.aim : ''
      const pad = info && info.pad && typeof info.pad === 'object' ? info.pad : null
      renderHelpKeys()
      view.helpAim.hidden = !view.helpAim.textContent
      // NOTE 2026-12 (audit manette 16) : la sensibilité ne règle que le joystick (pad.js) ; une croix ou des boutons
      //   n'en ont pas. Sans jeu choisi, elle reste : le réglage vaudra pour le prochain joystick.
      const pads = globalThis.ArcadianPad
      const shape = pads && pads.LAYOUTS && game ? pads.LAYOUTS[state.controls] : null
      const stick = Boolean(shape && shape.dir) && (state.deckStyle === 'stick' || (shape.dir === 'stick' && state.deckStyle !== 'keys'))
      view.helpSens.hidden = Boolean(shape) && !stick
      fillList(view.helpTips, info && Array.isArray(info.tips) ? info.tips : [])
      // « texte : +valeur », un moins pour une perte (PROTOCOL §27.2).
      const points = info && Array.isArray(info.points) ? info.points : []
      fillList(view.helpPoints, points.map(([t, v]) => t + ' : ' + (v > 0 ? '+' : '') + v))
      view.helpPointsTitle.hidden = view.helpPoints.hidden = !points.length
      renderHelpItems()
      fillList(view.helpTells, Array.from(state.tellsSeen || []).slice(-HELP_TELLS_MAX).reverse())
      view.helpTellsTitle.hidden = view.helpTells.hidden
      renderHelpRules()
      renderSettings()
      renderRemote()
      root.dataset.help = 'on'
      try { view.helpClose.focus({ preventScroll: true }) } catch (err) { /* navigateur ancien */ }
    }

    // Légende des objets : icône et nom tel que le jeu l'écrit (MECHE RAPIDE pour item:meche-rapide), comme la pause de
    // l'écran (renderPauseHow de shell.js) ; les vingt objets de Boom Royal tiennent en deux colonnes.
    function renderHelpItems() {
      const off = state.game ? officialOf(state.game.slug) : null
      const keys = off ? Object.keys(off.art).filter((k) => k.startsWith('item:')).slice(0, HELP_ITEMS_MAX) : []
      view.helpItems.textContent = ''
      for (const k of keys) {
        const li = put(view.helpItems, 'li', 'pad-help__item')
        const img = put(li, 'img', 'pad-help__item-art')
        img.alt = ''
        img.src = off.art[k]
        put(li, 'span', 'pad-help__item-name', k.slice(5).replace(/-/g, ' ').toUpperCase())
      }
      view.helpItemsTitle.hidden = view.helpItems.hidden = !keys.length
    }

    // Une ligne par réglage du mode joué : « Poussée pour tous : Oui. Marche contre un pétard : il file. » Valeur en mots
    // (optText, cases cochées jointes par « + »), puis ce qu'elle change (hintFor), sinon l'aide du réglage.
    function renderHelpRules() {
      const pre = state.pre
      const lines = []
      if (pre && Array.isArray(pre.optDefs)) {
        for (const group of shownDefs(pre)) {
          for (const def of group.defs) {
            const v = pre.options[def.key]
            if (v === undefined) continue
            // Un `set` dit ce que fait chaque case cochée ; son aide (« Coche ce que… ») s'adresse au chef, pas ici.
            const said = def.type === 'set'
              ? def.choices.filter((c, i) => Number.isInteger(v) && v & (1 << i) && hintFor(def, c.v))
                .map((c) => caseText(def, c) + ' : ' + hintFor(def, c.v)).join(' ; ')
              : hintFor(def, v) || def.hint || ''
            lines.push(def.label + ' : ' + optText(def, v) + (said ? '. ' + said : ''))
          }
        }
      }
      fillList(view.helpRules, lines)
      view.helpRulesTitle.hidden = !lines.length
    }

    function closeHelp() {
      delete root.dataset.help
    }

    /* NOTE 2026-12 (clavier, PROTOCOL §29.7) : ce que le joueur peut faire, et avec quoi. Sans jeu choisi, rien (les
       réglages seuls). Une fiche sans libellé (jeu d'avant sans howto) garde ses lignes : les défauts du SDK. Avec un
       écran distant ouvert pour cette place, la section du clavier suit, et le titre du téléphone se précise. */
    function renderHelpKeys() {
      const game = state.game
      const box = view.helpKeys
      box.replaceChildren()
      const info = game && game.info
      const pad = info && info.pad && typeof info.pad === 'object' ? info.pad : null
      const rows = game ? padRows(game.controls, pad, state.deckStyle) : []
      const keys = game && keyboardOpen() ? keyRows(game.controls, pad) : []
      if (rows.length) {
        box.append(el('p', 'pad-help__sub', keys.length ? 'Sur ton téléphone' : 'Ce que tu peux faire'), padList(rows))
      }
      if (keys.length) box.append(keyboardPart(keys))
      box.hidden = !box.childElementCount
    }

    function keyboardPart(keys) {
      const part = document.createDocumentFragment()
      part.append(el('p', 'pad-help__sub', 'Au clavier de ton écran distant'), keyList(keys),
        el('p', 'pad-kb__note', 'Le téléphone et le clavier marchent ensemble : joue avec l’un ou l’autre.'))
      return part
    }

    // Écran distant ouvert pour cette place (scr > 0, §23.7.3) : c'est là que le clavier pilote le joueur (§29.4).
    // NOTE 2026-12 (clavier) : `remote` est déclaré plus bas dans mount ; appelé avant, il n'existe pas encore.
    function keyboardOpen() {
      try { return screensOn() && remote.n > 0 && !remote.off } catch (err) { return false }
    }

    // Fiche entière seulement : les étapes de l'avant-partie (data-lean) tiennent sur un écran, sans place pour elle.
    function renderCardKeys(info) {
      const game = state.game
      const keys = game && info && keyboardOpen() && !root.dataset.lean ? keyRows(game.controls, info.pad) : []
      view.cardKeys.replaceChildren()
      if (keys.length) view.cardKeys.append(keyboardPart(keys))
      view.cardKeys.hidden = !keys.length
    }

    function setSens(delta) {
      quality.sens = Math.max(SENS.MIN, Math.min(SENS.MAX, quality.sens + delta))
      writeSetting(SENS_KEY, quality.sens)
      if (state.deck) state.deck.setSens(quality.sens / 100)
      renderSettings()
    }

    function wireQuality() {
      view.helpGo.hidden = false
      view.helpGo.addEventListener('click', openHelp)
      view.helpClose.addEventListener('click', closeHelp)
      // Toucher le fond ferme le panneau ; un toucher dans la boîte ne fait rien.
      view.help.addEventListener('click', (e) => { if (e.target === view.help) closeHelp() })
      view.sensLess.addEventListener('click', () => setSens(-SENS.STEP))
      view.sensMore.addEventListener('click', () => setSens(SENS.STEP))
      for (const b of view.textSizes) {
        b.addEventListener('click', () => {
          quality.text = Number(b.dataset.size)
          writeSetting(TEXT_KEY, quality.text)
          applyText()
          renderSettings()
        })
      }
      view.overRetry.addEventListener('click', () => {
        const last = quality.lastSave
        if (last && state.game && state.game.slug === last.slug) pushSave(last.d)
      })
    }

    /* v1.10 (lot LQ-1, manette-partie) : pause du chef, absence, relevé du lien, accusés, progression, aides, spectateur.
       Tout reste hors du jeu : rien de ceci ne touche l'état d'une manche, l'hôte seul décide de ce qu'il en fait. */

    // Chef de la manche : celui de l'avant-partie en cours, sinon celui de la dernière (data.pre n'existe pas en manche).
    function chefNow() { return state.pre ? state.pre.chef : quality.chef }
    function pauseShown() { return Boolean(quality.pause && (quality.pause.on || quality.pause.count > 0)) }
    const chefPid = (v) => (Number.isInteger(v) && v >= 0 && v < 999 ? v : null)

    // NOTE 2026-12 (tests-parcours, n°1) : un chef réélu en pleine manche (l'ancien coupé plus de 5 s) n'était jamais dit
    //   aux manettes. Si la phase de manche porte data.chef, elle fait foi, avant la pause et avant la dernière
    //   avant-partie ; undefined quand l'hôte ne le dit pas (hôte d'avant ce champ).
    function playChef() {
      const d = state.phaseData
      return inPlay() && d && typeof d === 'object' && Object.prototype.hasOwnProperty.call(d, 'chef')
        ? chefPid(d.chef) : undefined
    }

    // NOTE 2026-12 (tests-parcours, n°3) : le chef connu est gardé avec le jeton de la place, pour qu'un chef qui
    //   recharge sa page en pleine manche retrouve son bouton Pause sans attendre le podium.
    function keepChef(pid) {
      quality.chef = pid
      const seat = store.get('seat')
      if (seat && seat.code === state.code && seat.chef !== pid) store.set('seat', { ...seat, chef: pid })
    }

    // Appelé par applyPhase après setPre : chef retenu, pause oubliée hors manche, absence relue, fiche d'aides.
    function partiePhase() {
      const said = playChef()
      if (state.pre) keepChef(state.pre.chef)
      else if (said !== undefined) keepChef(said)
      if (!inPlay() && quality.pause) setPause(null)
      renderPauseGo()
      watchAway()
      renderAids()
    }

    // Q1-17 : { k: 'pause', on, by, wait, count } de l'hôte, rebornée ici (n'importe quelle page peut ouvrir une salle).
    function onPause(m) {
      if (typeof m.on !== 'boolean' || !state.joined) return
      const count = Number.isInteger(m.count) && m.count >= 0 && m.count <= 3 ? m.count : 0
      setPause(inPlay() ? { on: m.on, by: chefPid(m.by), wait: chefPid(m.wait), count } : null)
    }

    // NOTE 2026-12 : la surcouche reste tant que on est vrai ou qu'un décompte de reprise court (count 3, 2, 1) ; le
    //   « 0 » ou on à faux sans décompte la retire, et les commandes reviennent au même instant que sur l'écran.
    function setPause(p) {
      const was = pauseShown()
      quality.pause = p
      const on = pauseShown()
      if (on) {
        root.dataset.pause = p.count > 0 ? 'count' : 'on'
        // Une pause posée par un pid le désigne comme chef, même si la dernière avant-partie disait autre chose ; sauf
        // si la phase dit le chef : réélu pendant la pause, c'est lui qui reprend, pas l'auteur parti.
        if (p.by !== null && playChef() === undefined) keepChef(p.by)
        renderPause()
        if (!was) {
          haltInput()
          shake(TURN_BUZZ_MS)
        }
      } else {
        delete root.dataset.pause
        if (was) armInput()
      }
      renderPauseGo()
    }

    function howTo() {
      const game = state.game
      const info = game && game.info
      const pad = info && info.pad && typeof info.pad === 'object' ? info.pad : null
      return {
        aim: info && info.aim ? 'Le but : ' + info.aim : '',
        keys: game && pad ? legendLine(game.controls, pad, state.deckStyle) : '',
        tips: info && Array.isArray(info.tips) ? info.tips : [],
      }
    }

    function renderPause() {
      const p = quality.pause
      const counting = p.count > 0
      const mine = state.pid !== null && chefNow() === state.pid
      view.pauseTitle.textContent = counting ? 'Reprise dans ' + p.count : 'Pause'
      view.pauseWho.textContent = counting ? 'Prépare-toi !'
        : p.wait !== null ? 'En attente d’un joueur déconnecté'
          : p.by === null ? 'Pause automatique'
            : p.by === state.pid ? 'Tu as mis la partie en pause' : 'Le chef de partie a mis la partie en pause'
      const how = howTo()
      view.pauseAim.textContent = how.aim
      view.pauseKeys.textContent = how.keys
      fillList(view.pauseTips, how.tips)
      view.pauseAim.hidden = !how.aim
      view.pauseKeys.hidden = !how.keys
      view.pauseTips.hidden = !how.tips.length
      view.pauseHow.hidden = !(how.aim || how.keys || how.tips.length)
      // NOTE 2026-12 (tests-parcours, n°2) : l'hôte accepte la reprise du chef pour toute pause (pickPause), celle de
      //   l'écran et l'attente de la coop comprises, et l'écran l'annonce : le bouton ne se cache plus quand by est null.
      view.pauseResume.hidden = counting || !mine
      view.pauseNote.textContent = p.wait !== null ? 'La partie reprend à son retour, ou quand le chef la relance'
        : 'Le chef reprend depuis son téléphone'
      view.pauseNote.hidden = counting || !view.pauseResume.hidden
    }

    function renderPauseGo() {
      view.pauseGo.hidden = !(state.joined && inPlay() && state.pid !== null && chefNow() === state.pid && !pauseShown())
    }

    // Une par seconde, comme le relais (PAUSE_WINDOW_MS) : un double toucher ne poserait pas puis lèverait la pause.
    function sendPause(on) {
      const now = Date.now()
      if (!state.joined || !inPlay() || now - quality.pauseAt < PAUSE_GAP_MS) return
      quality.pauseAt = now
      relayWrite('pick', { t: 'pick', k: 'pause', v: on }, 'pause', on)
    }

    const rawSend = (msg) => { if (state.link && state.linkUp) state.link.send(msg) }

    // Q1-16 : onglet caché plus de AWAY_AFTER_MS pendant que ce siège joue : l'hôte neutralise la place (§21.5) au lieu
    // d'attendre une coupure du relais qui peut ne jamais venir (onglet gelé, WebSocket encore ouvert). Revenu : faux.
    function watchAway() {
      const hiddenInPlay = document.hidden && state.joined && state.phase === 'playing' && state.team == null && seated()
      if (!hiddenInPlay) {
        clearTimeout(quality.awayTimer)
        quality.awayTimer = 0
      }
      if (!document.hidden && quality.awaySent) {
        quality.awaySent = false
        rawSend({ t: 'away', on: false })
      }
      if (hiddenInPlay && !quality.awaySent && !quality.awayTimer) {
        quality.awayTimer = setTimeout(() => {
          quality.awayTimer = 0
          if (!document.hidden || !state.joined || state.phase !== 'playing') return
          quality.awaySent = true
          rawSend({ t: 'away', on: true })
        }, AWAY_AFTER_MS)
      }
    }

    // Q1-21 : un relevé peu après joined, puis toutes les 5 s ; sauté en playing (le relais le jetterait).
    function startRtt() {
      clearTimeout(quality.rttTimer)
      const tick = () => {
        sendRtt()
        quality.rttTimer = setTimeout(tick, RTT_EVERY_MS)
      }
      quality.rttTimer = setTimeout(tick, RTT_FIRST_MS)
    }

    // Le chemin des entrées : le canal direct s'il est ouvert et a un écho récent, sinon le relais (écho ping lissé
    // par relay-client.js). L'aller-retour du canal est lissé ici de la même façon (70 % de l'ancien).
    function sendRtt() {
      if (!state.joined || !state.linkUp || state.phase === 'playing' || state.team != null) return
      const d = state.direct
      const st = d && d.isOpen ? d.stats() : null
      const r = st && Number.isFinite(st.rtt) ? st.rtt : null
      quality.rttDirect = r === null ? null : quality.rttDirect === null ? r : quality.rttDirect * 0.7 + r * 0.3
      const ms = r !== null ? quality.rttDirect : state.link.latency
      if (!Number.isFinite(ms)) return
      rawSend({ t: 'rtt', ms: Math.max(0, Math.min(RTT_MAX, Math.round(ms))), via: r !== null ? 'direct' : 'relay' })
    }

    // Q1-22 : départ de chaque entrée numérotée, les ACK_KEEP dernières (ordre d'insertion = ordre des numéros).
    function noteSent(n) {
      quality.sentAt.set(n, performance.now())
      if (quality.sentAt.size > ACK_KEEP) quality.sentAt.delete(quality.sentAt.keys().next().value)
    }

    // Délai geste-pas = retour de l'accusé moins la moitié de l'aller-retour du canal (§21.5). NOTE 2026-12 : l'hôte
    //   n'accuse que 4 fois par seconde la dernière entrée appliquée ; une entrée accusée en retard compte ce retard, le
    //   relevé est donc un majorant, lu comme tel dans docs/ESSAI-REEL.md.
    function onAck(n, step) {
      if (!Number.isInteger(n) || !Number.isInteger(step)) return
      const at = quality.sentAt.get(n)
      for (const k of Array.from(quality.sentAt.keys())) if (k <= n) quality.sentAt.delete(k)
      const st = state.direct ? state.direct.stats() : null
      if (at === undefined || !st || !Number.isFinite(st.rtt)) return
      quality.acks.push(Math.max(0, performance.now() - at - st.rtt / 2))
      if (quality.acks.length > ACK_SAMPLES) quality.acks.shift()
    }

    function ackStats() {
      const a = quality.acks.slice().sort((x, y) => x - y)
      if (!a.length) return null
      const at = (f) => a[Math.min(a.length - 1, Math.floor(f * a.length))]
      return { p50: at(0.5), p95: at(0.95), n: a.length }
    }

    // Q1-23 : GET /api/health une fois, à la première fiche d'un jeu qui sauvegarde. Sans réponse, mots d'avant.
    function askDurable() {
      const api = globalThis.ArcadianAPI
      if (quality.durableAsked || !api || typeof api.wake !== 'function') return
      quality.durableAsked = true
      api.wake().then((h) => {
        quality.durable = h && typeof h.durable === 'boolean' ? h.durable : null
        renderSave()
        renderSaveLine()
      }, () => { quality.durableAsked = false })
    }

    // Q1-15 : choix gardé sur ce téléphone (arcadian.pad.aids), par jeu : slug d'un jeu officiel, sinon son identité.
    const aidGame = () => (state.game ? String(state.game.slug || state.game.id || '') : '')
    const aidMax = (aids) => [aids.boost ? aids.boost.steps.length - 1 : 0, (1 << aids.assist.length) - 1]
    function validAid(aids, v) {
      const max = aidMax(aids)
      return Array.isArray(v) && v.length === 2 && v.every((x, i) => Number.isInteger(x) && x >= 0 && x <= max[i])
    }
    function storedAid(aids) {
      const all = store.get('aids')
      const v = all && typeof all === 'object' && !Array.isArray(all) ? all[aidGame()] : null
      return validAid(aids, v) ? v.slice() : null
    }
    function keepAid(v) {
      const all = store.get('aids')
      const next = all && typeof all === 'object' && !Array.isArray(all) ? Object.assign({}, all) : {}
      next[aidGame()] = v
      // Vingt jeux retenus au plus : les plus anciens partent les premiers.
      const keys = Object.keys(next)
      while (keys.length > 20) delete next[keys.shift()]
      store.set('aids', next)
    }

    // Valeur montrée : celle de ce téléphone, sinon celle que l'hôte tient, sinon le défaut. Sous « Équilibrage auto »,
    // le cran est celui que l'hôte a ajusté après la manche ; les aides restent au choix du joueur.
    function aidValue(aids) {
      const host = state.pid !== null ? aids.pick[String(state.pid)] : null
      const hostOk = validAid(aids, host)
      const v = storedAid(aids) || (hostOk ? host.slice() : [aids.boost ? aids.boost.def : 0, 0])
      if (aids.auto && hostOk) v[0] = host[0]
      return v
    }

    function setAid(v) {
      keepAid(v)
      quality.aidSent = [state.code, aidGame(), state.pid, String(v)].join('|')
      sendPick('aid', v.slice())
      renderAids()
    }

    function stepBoost(d) {
      const aids = state.pre && state.pre.aids
      if (!aids || !aids.boost || aids.auto) return
      const v = aidValue(aids)
      v[0] = Math.max(0, Math.min(aids.boost.steps.length - 1, v[0] + d))
      setAid(v)
    }

    function toggleAssist(i) {
      const aids = state.pre && state.pre.aids
      if (!aids || i >= aids.assist.length) return
      const v = aidValue(aids)
      v[1] ^= 1 << i
      setAid(v)
    }

    function renderAids() {
      const aids = state.pre && state.game && state.team == null ? state.pre.aids : null
      // NOTE 2026-12 (audit manette 2) : environ 250 px ; à chaque étape, couché, il écrasait Mode et Réglages. Il reste
      //   à l'accueil, aux Prêts et au podium (« Rejouer » repart sans repasser par les Prêts).
      const step = state.pre && (state.phase === 'over' ? (state.pre.step === BILAN ? BILAN : 'podium') : state.pre.step)
      view.aids.hidden = !aids || !['accueil', 'pret', 'podium'].includes(step)
      if (!aids) return
      const v = aidValue(aids)
      const b = aids.boost
      view.aidsBoost.hidden = !b
      if (b) {
        view.aidsLabel.textContent = b.label
        view.aidsValue.textContent = b.steps[v[0]]
        view.aidsLess.disabled = aids.auto || v[0] <= 0
        view.aidsMore.disabled = aids.auto || v[0] >= b.steps.length - 1
      }
      const key = JSON.stringify(aids.assist)
      if (view.aidsAssist.dataset.key !== key) {
        view.aidsAssist.dataset.key = key
        view.aidsAssist.replaceChildren(...aids.assist.map((a, i) => {
          const btn = el('button', 'btn pad-aids__toggle')
          btn.type = 'button'
          btn.append(el('span', 'pad-aids__name', a.label))
          if (a.cost) btn.append(el('span', 'pad-aids__cost', 'En échange : ' + a.cost))
          btn.addEventListener('click', () => toggleAssist(i))
          return btn
        }))
      }
      Array.from(view.aidsAssist.children).forEach((btn, i) => {
        const on = Boolean(v[1] & (1 << i))
        btn.classList.toggle('is-on', on)
        btn.setAttribute('aria-pressed', String(on))
      })
      view.aidsAuto.textContent = aids.auto ? 'Équilibrage auto : après chaque manche, le gagnant perd un cran et les autres en gagnent un.' : ''
      view.aidsAuto.hidden = !aids.auto
      view.aidsAutoGo.hidden = !isChef()
      view.aidsAutoGo.classList.toggle('is-on', aids.auto)
      view.aidsAutoGo.setAttribute('aria-pressed', String(aids.auto))
      // Le choix gardé que l'hôte n'a pas encore (page rechargée, nouvel hôte) : redit une fois par salle, jeu et valeur.
      const host = state.pid !== null ? aids.pick[String(state.pid)] : null
      const sent = [state.code, aidGame(), state.pid, String(v)].join('|')
      const same = Array.isArray(host) && host[0] === v[0] && host[1] === v[1]
      if (storedAid(aids) && !same && quality.aidSent !== sent) {
        quality.aidSent = sent
        sendPick('aid', v)
      }
    }

    // Q1-20 : salle pleine (FULL) : regarder sans siège. Le relais n'écoute plus rien d'une connexion spectatrice ; elle
    // ne reçoit que les phases et les bandes du miroir sans pid.
    function startWatch() {
      if (!state.wanted || state.joined) return
      clearTimeout(retryTimer)
      quality.watching = 'ask'
      view.watchGo.hidden = true
      setNotice('')
      setBusy('Connexion…')
      if (state.linkUp) sendJoin()
      else openLink()
    }

    function onWatching(msg) {
      if (!quality.watching || state.joined) return
      quality.watching = 'on'
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      setBusy('')
      setNotice('')
      const g = msg.game && typeof msg.game === 'object' ? msg.game : null
      // Écran du banc (§12.4) : le miroir au-dessus, la consigne et « Prendre une place » dessous.
      view.benchInfo.textContent = 'Tu regardes la partie'
      view.benchGame.textContent = g ? preText(g.title, TITLE_MAX) : ''
      view.benchKeys.hidden = true
      view.benchTry.hidden = true
      root.dataset.watch = 'on'
      root.dataset.seat = 'bench'
      // Son coupé : le grand écran joue déjà celui de la partie.
      state.mirrorOk = true
      state.noScreen = false
      setMirror(true)
      show('play')
    }

    function stopWatch() {
      if (!quality.watching) return
      const was = quality.watching === 'on'
      quality.watching = ''
      delete root.dataset.watch
      view.benchInfo.textContent = 'Tu joues la prochaine manche'
      if (was) {
        mirror.close()
        state.mirrorOk = false
        renderScreens()
      }
    }

    // Une connexion neuve demande un siège ; salle encore pleine, l'attente et « Regarder » reviennent.
    function takeSeat() {
      leave()
      show('join')
      requestJoin(true)
    }

    function stopPartie() {
      clearTimeout(quality.rttTimer)
      clearTimeout(quality.awayTimer)
      Object.assign(quality, { rttTimer: 0, awayTimer: 0, awaySent: false, chef: null, rttDirect: null })
      setPause(null)
      stopWatch()
      view.watchGo.hidden = true
    }

    function wirePartie() {
      view.pauseGo.addEventListener('click', () => sendPause(true))
      view.pauseResume.addEventListener('click', () => sendPause(false))
      view.aidsLess.addEventListener('click', () => stepBoost(-1))
      view.aidsMore.addEventListener('click', () => stepBoost(1))
      view.aidsAutoGo.addEventListener('click', () => {
        const aids = state.pre && state.pre.aids
        if (aids && isChef()) sendPick('aidauto', !aids.auto)
      })
      view.watchGo.addEventListener('click', startWatch)
      view.watchSeat.addEventListener('click', takeSeat)
    }

    function applyPhase(phase, data, joining) {
      const before = state.phase
      state.phase = phase
      // Gardées pour redessiner la même phase quand le jeu ou le banc change (onGame).
      state.phaseData = data
      root.dataset.phase = phase
      state.side = readSide(phase, data)
      renderTeamLine(phase, data)
      // Avant-partie (§18) : portée par lobby et over seulement ; ailleurs, oubliée avec ses choix en attente.
      // L'étape bilan (le ralenti, §22.2) n'existe qu'en phase over.
      const pre = phase === 'lobby' || phase === 'over' ? readPre(data && data.pre) : null
      // v1.15, perso (§28.10, §28.12) : le perso et sa couleur avant l'avant-partie, qui dessine la grille avec eux.
      setCast(phase, data, pre && !(phase === 'lobby' && pre.step === BILAN) ? pre : null)
      setPre(pre && !(phase === 'lobby' && pre.step === BILAN) ? pre : null)
      castAfter()
      renderAuto()
      renderNum()
      partiePhase()
      // §22.4 : au banc, le plafond de la manche ; une autre phase l'oublie. La même phase redessinée (onGame) garde le
      // décompte en cours : son data.left est celui de sa réception.
      if (data !== leftSrc) {
        leftSrc = data
        setLeft(phase === 'playing' && data ? data.left : null)
      } else renderLeft()
      // Changement de jeu reçu en pleine manche (cas anormal, §12.4) : il prend effet au changement de phase.
      if (phase !== before && state.pendingGame !== undefined) {
        const next = state.pendingGame
        state.pendingGame = undefined
        if (!setGame(next.game, next.wait)) return
      }
      // v1.8 (§18.5, §18.7) : habillage du jeu, bascule et pliant, avant de montrer l'écran de la phase.
      refreshLook()
      // Un siège en attente ne joue pas la manche : ni commandes, ni tour, ni écran privé, ni saisie.
      const playing = inPlay() && seated()
      // §15.5 : le prêt est consommé au décompte ; qui joue la manche retrouvera la fiche (abrégée) à son début.
      if (phase === 'countdown') {
        dropReady()
        // Nouvelle manche : la ligne « Progression enregistrée » de la précédente disparaît, la cause aussi (Q1-12).
        state.saveState = ''
        quality.cause = null
        renderCause()
      }
      if (playing) state.brief = ''
      if (playing || !inPlay()) state.benchTry = false
      if (!playing) {
        stopLegends()
        delete root.dataset.legend
      }
      if (!inPlay()) runCount(phase, data, true)
      // NOTE 2026-11 : l'écran de fin revient à qui a joué la manche, pas à qui est assis pour la suivante. Le banc
      // change dès over : celui qui passait au banc perdait son rang, celui qui sortait du banc lisait « Manche terminée ».
      // Un score reçu prouve aussi la manche jouée (page rechargée sur le podium).
      if (inPlay()) state.played = playing
      else if (phase === 'lobby') state.played = false
      if (phase === 'over' && state.played && state.game) markPlayed()
      paintSeat()
      if (phase !== 'over') Object.assign(state, { result: null, outcome: null, record: false })
      else {
        Object.assign(state, readEnd(data))
        if (state.team != null && !state.result) state.result = teamResult(data)
      }
      setTour(playing && phase === 'playing' ? readTour(data) : null, Boolean(data && data.paused))
      if (!playing || phase !== 'playing') askPanel.close(null)
      // Hors manche, l'écran privé n'a plus de sens : la manche suivante enverra le sien.
      if (!playing) {
        phoneScreen.clear()
        renderScreens()
      }
      // Lien direct (§14.1) : aucune connexion neuve pendant une manche ; un canal déjà ouvert le reste, et peut y être
      // réparé (§14.2 bis). pause(inPlay()) lève aussi la pause posée à la coupure du relais (onClose).
      if (state.direct) {
        state.direct.pause(inPlay())
        // Une tentative en cours s'arrête avec la manche : la pastille ne la montre plus.
        if (inPlay() && !state.direct.isOpen) state.directTrying = false
        // NOTE 2026-12 : premier joined qui suit une coupure du relais, dont le retour se fait peut-être sur un autre
        // réseau : signal 3 en toutes phases (canal ouvert, réparation, même en manche). Un signal noté canal fermé
        // pendant une manche (netMoved) est rejoué à la première phase hors manche. Canal fermé, netSignal dit hello.
        if (state.directCut) {
          state.directCut = false
          netSignal(3)
        } else if (state.netMoved && !inPlay()) {
          netSignal(3)
        } else if (joining || phase !== before) helloDirect()
      } else if (state.nortcDue && !inPlay() && placeHeld()) {
        // §14.2 pas 1 (2026-12) : sans WebRTC, l'écran apprend nortc par un hello à v 0, une fois par joined et hors
        // manche, où le relais jette tout hello ; un écran de la 2.8.0 y répond par une offre que personne ne lit.
        state.nortcDue = false
        const d = { k: 'hello', v: 0 }
        relayWrite('rtc', { t: 'rtc', d }, d)
      }
      if (playing) {
        if (state.trial) state.trial.setEnabled(false)
        root.dataset.screen = 'play'
        setLandscape(state.deck.wide && !askPanel.isOpen())
        // Le tour vient de passer à un autre : tout est relâché (et dit une fois), puis plus rien ne part.
        if (waitingTurn()) haltInput()
        else armInput()
        showStage(readStage(data))
        runLegends(phase, before, joining)
        runCount(phase, data, phase !== before || joining)
        // Jeu à écran secret (§15.5) : on le cache avant la première image privée.
        const info = state.game.info
        if (info && info.secret && phase === 'countdown' && phase !== before) {
          showTell('Cache ton écran', HIDE_MS)
          shake(TURN_BUZZ_MS)
        }
      } else if (phase === 'over' && state.game && state.played && !(state.pre && state.pre.step === BILAN)) {
        // Pendant le ralenti (étape bilan), qui a joué voit l'écran « Ralenti » de la fiche ; le podium vient après.
        hideStage()
        renderOver()
        show('over')
      } else if (inPlay() && state.bench && !state.benchTry) {
        // Écran de la manche sans commandes : la consigne d'attente, et le miroir si le joueur veut regarder.
        hideStage()
        renderWait()
        haltInput()
        setLandscape(false)
        if (state.trial) state.trial.setEnabled(false)
        root.dataset.screen = 'play'
      } else if (state.game && (state.game.info || state.pre)) {
        // Fiche du jeu (§15.5) : seulement si toute la chaîne est neuve (game.info) ; sinon l'attente d'avant. L'avant-partie
        // (§18) vit aussi dans la fiche, qui défile : un jeu sans fiche y montre son titre et le panneau seuls (renderBrief).
        hideStage()
        renderWait()
        openBrief()
      } else {
        hideStage()
        renderWait()
        show('wait')
      }
    }

    // Jeu de la salle (§12.4) : null tant que l'hôte choisit ; les commandes ne se refont que si la disposition change.
    // Rend false pour une disposition inconnue : cette page est trop ancienne pour le jeu.
    function setGame(raw, wait) {
      const pads = globalThis.ArcadianPad
      const before = state.game ? state.game.id : ''
      if (raw != null) {
        const controls = typeof raw === 'object' ? raw.controls : undefined
        if (!pads || !Object.prototype.hasOwnProperty.call(pads.LAYOUTS, controls)) {
          leave()
          showFail('Manette à mettre à jour', 'Ce jeu demande une manette que cette page ne connaît pas encore. Recharge la page.')
          return false
        }
        const slug = typeof raw.slug === 'string' ? raw.slug.slice(0, 64) : ''
        const title = String(raw.title || '').slice(0, TITLE_MAX)
        const info = readInfo(raw.info, controls)
        // Identité d'un jeu (§15.2) : slug, titre et disposition ; la fiche n'en fait pas partie.
        state.game = { slug, title, controls, info, id: [slug, title, controls].join('\n') }
        // v1.9 : thème de secours et illustrations d'un jeu officiel, dans l'index du site.
        if (slug) wantIndex()
        const labels = info ? info.pad : null
        const labelsKey = labels ? JSON.stringify(labels) : ''
        // v1.8 (§18.7) : la direction choisie par le joueur fait partie de ce qui refait les commandes (mountDecks).
        if (state.controls !== controls || state.labelsKey !== labelsKey || state.deckStyle !== dirPick(controls)) {
          state.controls = controls
          state.labelsKey = labelsKey
          mountDecks(labels)
        }
      } else {
        state.game = null
      }
      const changed = (state.game ? state.game.id : '') !== before
      const bench = state.game !== null && wait === true
      phoneScreen.setFlat(Boolean(state.game && state.game.info && state.game.info.flat))
      if (changed) Object.assign(state, { saveState: '', goldBefore: undefined, tellsSeen: new Set() })
      // §17.5 : la sauvegarde du serveur repart au relais quand il l'a oubliée, au changement d'identité du jeu (sameGame
      // de relay.js : slug, titre et disposition, comme state.game.id ; un changement de mode peut changer la
      // disposition). NOTE 2026-11 (contre-relecture 9, n° 4) : plus à chaque `game` du même jeu : un chef qui alternait
      // deux modes faisait refaire un GET /api/saves à chaque manette, jusqu'à 32 par seconde. Une lecture sans réponse
      // (serveur endormi) ou en erreur du serveur est retentée au `game` suivant ; chaque joined en refait une (onJoined).
      if (saving() && (changed || pulledFor !== state.game.id)) pullSave()
      // Règle 3 du §15.3, appliquée ici sans attendre de message : jeu qui change, ou passage au banc.
      if (changed || (bench && !state.bench)) dropReady()
      if (changed) {
        state.brief = ''
        state.benchTry = false
        // Un autre jeu : son écran de fin ne revient plus, la nouvelle fiche prend sa place (§15.5).
        if (state.game) state.played = false
        // Nouveau jeu avec un grand écran : le miroir se referme (§9.3, voir applyMirrorOffer).
        if (!state.noScreen && mirror.isOpen()) setMirror(false)
      }
      state.bench = bench
      renderWait()
      return true
    }

    // Changement de jeu ou de banc : place, pseudo, couleur, jeton et miroir restent. Reçu en pleine manche, il attend.
    function onGame(msg) {
      if (!state.joined) return
      if (inPlay()) {
        state.pendingGame = { game: msg.game, wait: msg.wait }
        return
      }
      if (setGame(msg.game, msg.wait)) applyPhase(state.phase, state.phaseData)
    }

    // Le lien direct n'existe que si l'écran l'a allumé pour la salle (joined.direct) et si ce navigateur sait le faire.
    function setDirect(on) {
      const lib = globalThis.ArcadianDirect
      // 2026-12 (§14.2 pas 1) : navigateur sans WebRTC dans une salle au lien allumé : pas de module, mais un hello à
      // v 0 dû à chaque joined (envoyé par applyPhase), pour que l'écran dise nortc, et la cause sur la ligne.
      state.noRtc = Boolean(on && lib && !lib.supported())
      state.nortcDue = state.noRtc
      if (on && netWatch) readLna()
      if (on && !state.direct && lib && lib.supported()) {
        const mod = lib.pad({
          send: (d) => relayWrite('rtc', { t: 'rtc', d }, d),
          iceServers: iceList(),
          // Appelé à l'ouverture, à la fermeture, à chaque écho de sonde et (2026-12) quand le chemin ou la cause
          // changent : la tentative en cours est terminée. Lu au microtâche suivant, quand le module a fini de noter
          // son propre état. Un module déjà remplacé n'a plus la parole : ses relances viseraient le suivant.
          onState: (s) => {
            if (state.direct !== mod) return
            const open = Boolean(s && s.open)
            // why remis à null au départ d'une tentative, canal jamais ouvert : la tentative continue.
            if (open || directWasOpen || !s || s.why !== null) {
              state.directTrying = false
              clearTimeout(directTimer)
            }
            if (open) stopReopen()
            else if (directWasOpen) channelLost()
            directWasOpen = open
            Promise.resolve().then(renderDirect)
          },
          // §14.7 : copie directe d'une bande ; le relais porte toujours l'autre et v.html garde la première arrivée.
          // Miroir fermé, elle est jetée ici : seul view, passé par le relais, rallume la voie côté hôte.
          onMirror: (d) => { if (mirror.isOpen()) mirror.feed(d, 'dc') },
          // v1.10 (Q1-22) : accusé { t: 'ack', n, step } de l'hôte sur 'in' ; un direct-link.js qui ne le connaît pas
          // ne l'appelle jamais, et le relevé &net=1 n'a alors pas de délai geste-pas.
          onAck: (n, step) => { if (state.direct === mod) onAck(n, step) },
        })
        state.direct = mod
        // Créée avec le module, la minuterie ne double pas à chaque joined : un joined qui redit direct garde le module.
        directRetryTimer = setInterval(autoRetryDirect, DIRECT_RETRY_MS)
      } else if (!on && state.direct) {
        state.direct.close()
        state.direct = null
        state.directTrying = false
        clearTimeout(directTimer)
        clearInterval(directRetryTimer)
        directRetryTimer = 0
      }
      if (!state.direct) {
        // close() a pu annoncer la chute du canal : ni relance ni signal noté ne survivent au module.
        stopReopen()
        directWasOpen = false
        state.netMoved = false
      }
      renderDirect()
    }

    function onJoined(msg) {
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      state.pendingGame = undefined
      // Une autre salle, ou un relais redémarré, n'a peut-être pas la sauvegarde de ce siège : setGame la relit.
      pulledFor = ''
      if (!setGame(msg.game, msg.wait)) return
      // §15.3 : joined.ready présent = ce relais garde le prêt ; une page rechargée retrouve le sien.
      dropReady()
      state.readyOk = typeof msg.ready === 'boolean'
      state.ready = msg.ready === true
      // v1.14 (§23.4) : un prêt rendu par le relais vaut pour les règles qu'on voyait encore.
      if (state.ready && state.pre) state.readyRev = state.pre.rev
      state.joined = true
      // 2026-12 (§14.2 pas 7) : place tenue, le hello du lien direct peut partir (helloDirect, placeHeld).
      state.seated = true
      state.lostSince = 0
      state.lostTries = 0
      state.team = msg.team == null ? null : msg.team
      state.pid = Number.isInteger(msg.pid) ? msg.pid : null
      // v1.10 : un siège n'est jamais spectateur ; relevé du lien dès l'arrivée (Q1-21), aides redites (Q1-15).
      quality.watching = ''
      delete root.dataset.watch
      view.watchGo.hidden = true
      quality.aidSent = ''
      startRtt()
      // Chef gardé avec la place de cette salle (keepChef) : relu au retour, la manche ne redit pas le chef.
      const was = store.get('seat')
      const keptChef = was && was.code === state.code ? chefPid(was.chef) : null
      if (quality.chef === null && keptChef !== null) quality.chef = keptChef
      store.set('seat', quality.chef === null ? { code: state.code, token: msg.token }
        : { code: state.code, token: msg.token, chef: quality.chef })
      // Recharger la page doit retrouver la même salle, même si le code a été tapé à la main.
      // v1.9 : g=<slug> reste, pour qu'un rechargement rouvre la page Rejoindre aux couleurs du jeu.
      history.replaceState(null, '', '?r=' + state.code + (joinSlug ? '&g=' + joinSlug : '') + (netWatch ? '&net=1' : ''))
      setBusy('')
      setNotice('')

      const color = String(msg.color)
      state.color = color.toLowerCase()
      // v1.15, perso (§28.9) : couleur du relais (néon du pid), gardée à part : un jeu à cast la remplace par celle du perso.
      state.joinColor = state.color
      const inTeam = state.team != null
      root.dataset.link = 'up'
      view.whoName.textContent = state.name
      renderNum()
      view.waitLabel.textContent = inTeam ? 'Ton équipe' : 'Tu es'
      paintSeat()
      view.waitName.textContent = inTeam ? state.name + ' · Équipe ' + (Number(state.team) + 1) : state.name

      // Soirée durable (§12.6) : joined.hc vaut false tant que l'écran de l'hôte est absent (une manette qui se reconnecte
      // pendant ce temps garde la surcouche) ; absent d'un relais plus ancien ou hors soirée, il ne change rien.
      setAway(msg.hc === false)
      applyMirrorOffer(msg)
      setDirect(msg.direct === true)
      // Le relais peut donner la phase seule ou le dernier message de phase entier.
      const phase = msg.phase && typeof msg.phase === 'object' ? msg.phase : { phase: msg.phase }
      applyPhase(typeof phase.phase === 'string' ? phase.phase : 'lobby', phase.data, true)
      // §22.4 : le relais 2.15.0 recalcule le plafond à la jonction ; celui de la phase gardée par le relais est trop
      // vieux pour être décompté, et un relais plus ancien ne dit rien : « Manche en cours ».
      setLeft(own(msg, 'left') ? msg.left : null)
      // v1.14 (§23.7.3) : un relais qui connaît l'écran distant le dit (feat) ; la manette lui redit alors son compte à
      //   chaque place rendue (un relais redémarré l'a oublié), et lit les écrans déjà ouverts sur sa place.
      remote.feat = Array.isArray(msg.feat) && msg.feat.includes('scr')
      remote.n = preInt(msg.scr, 0, 64) ? msg.scr : 0
      remote.said = false
      remote.retried = false
      sayWho(false)
      renderRemote()
      // Une saisie ouverte avant la coupure se referme ; l'hôte rouvre aussitôt (pj) celle qui l'est encore (§13.2).
      askPanel.suspend()
    }

    function onRefused(code, of) {
      // NOTE 2026-12 (avenant carrousel §7.3) : refus d'un renommage (`of: 'name'` ; un relais 2.12.0 ne le pose pas, d'où
      //   le renommage envoyé depuis moins de 3 s) : le joueur reste dans la salle, le message va sous le champ, sans
      //   focus (CH2). Avant, tout BAD_NAME renvoyait à « Rejoindre ».
      if (of === 'name' || (code === 'BAD_NAME' && state.joined && Date.now() - castUi.renameAt < CAST_RENAME_MS)) {
        if (castUi.cc) castUi.cc.renameRefused()
        return
      }
      const text = ERRORS[code] || 'La salle a refusé la connexion.'
      // Q1-20 : 16 spectateurs déjà là (FULL d'un join watch) : on revient à l'attente d'une place, sans « Regarder ».
      const watchFull = code === 'FULL' && quality.watching !== ''
      if (quality.watching) stopWatch()
      if (code === 'FULL' || code === 'LOCKED') {
        // Une place ou la fin de manche peut arriver d'une seconde à l'autre : on retente sans redemander le geste.
        state.joined = false
        show('join')
        setNotice(watchFull ? 'Trop de monde regarde déjà. Tu entres dès qu’une place se libère.' : text)
        // Q1-20 : au-delà de game.max, regarder plutôt qu'attendre sans rien voir.
        view.watchGo.hidden = code !== 'FULL' || watchFull
        setBusy('En attente…')
        clearTimeout(retryTimer)
        retryTimer = setTimeout(sendJoin, RETRY_MS)
        return
      }
      // NOTE 2026-11 (§12.6) : relais redémarré pendant que l'hôte navigue : la manette, garée 10 s, recevait NO_ROOM et
      //   effaçait son jeton, et l'hôte revenu sous le même code retrouvait sa soirée sans aucun joueur. Avec un jeton de
      //   cette salle, la manette le garde et retente pendant la grâce de l'hôte (LOST_ROOM_MS), de plus en plus
      //   lentement : chaque essai entame le crédit de l'adresse, partagée par tout le Wi-Fi (PROTOCOL §4).
      const seat = store.get('seat')
      if (code === 'NO_ROOM' && seat && seat.code === state.code && seat.token) {
        if (!state.lostSince) state.lostSince = Date.now()
        if (Date.now() - state.lostSince < LOST_ROOM_MS) {
          state.joined = false
          state.lostTries += 1
          show('join')
          setNotice('L’écran de la soirée revient. Ta place est gardée : la manette se reconnecte seule.')
          setBusy('En attente…')
          clearTimeout(retryTimer)
          retryTimer = setTimeout(sendJoin, Math.min(LOST_RETRY_MAX_MS, RETRY_MS * 2 ** Math.min(state.lostTries - 1, 3)))
          return
        }
      }
      state.lostSince = 0
      state.lostTries = 0
      if (code === 'NO_ROOM') store.set('seat', null)
      leave()
      show('join')
      setNotice(text)
      // F2 : réponse du relais, hors de tout geste ; un geste récent (le toucher de « Rejoindre ») permet le focus.
      callField(code === 'BAD_NAME' ? view.name : view.code, recentGesture())
    }

    // Saisie (§13.2) : avec max, une ouverture ; sans, la fermeture de la demande id. Bornes du relais revérifiées :
    // n'importe quelle page peut ouvrir une salle. Seul un siège qui joue la manche en cours ouvre le panneau.
    function onAsk(m) {
      const id = m.id
      if (!Number.isInteger(id) || id < 1 || id > ASK.ID_MAX) return
      if (m.max === undefined) return askPanel.close(id)
      if (!Number.isInteger(m.max) || m.max < ASK.MIN || m.max > ASK.MAX) return
      if (!state.joined || state.phase !== 'playing' || !seated()) return
      askPanel.open({ id, text: typeof m.text === 'string' ? m.text.slice(0, ASK.TEXT) : '', max: m.max })
    }

    function onMessage(msg) {
      if (!msg || typeof msg !== 'object') return
      if (msg.t === 'joined') onJoined(msg)
      else if (msg.t === 'err') onRefused(msg.code, msg.of)
      else if (msg.t === 'watching') onWatching(msg)
      else if (msg.t === 'phase') { if (state.joined) applyPhase(msg.phase, msg.data) }
      else if (msg.t === 'game') onGame(msg)
      else if (msg.t === 'rdy') onReadyAck(msg)
      // v1.14 (§23.7.3) : réponse à `who`, et écrans distants ouverts sur la place (ou refusés par l'hôte).
      else if (msg.t === 'who') onWho(msg)
      else if (msg.t === 'scr') onScr(msg)
      // Soirée durable (§12.6) : l'écran de l'hôte part (on: false) ou revient (on: true) ; la place reste gardée.
      else if (msg.t === 'hc') { if (state.joined && typeof msg.on === 'boolean') setAway(!msg.on) }
      // Lien direct (§14.2) : la négociation appartient au module, qui ignore ce qui ne le concerne pas.
      else if (msg.t === 'rtc') { if (state.direct) state.direct.onRelay(msg) }
      // Miroir : le texte d passe tel quel à v.html, qui seule sait le lire (§9.3).
      else if (msg.t === 'mir') mirror.feed(msg.d)
      else if (msg.t === 'm' && msg.m) {
        if (msg.m.k === 'tell') onTell(msg.m.text, msg.m.art)
        else if (msg.m.k === 'cause') onCause(msg.m)
        else if (msg.m.k === 'pause') onPause(msg.m)
        else if (msg.m.k === 'ask') onAsk(msg.m)
        // Un siège en attente n'a pas d'écran privé (§12.4) : une image qui lui arriverait reste cachée.
        else if (msg.m.k === 'screen') {
          if (state.bench) phoneScreen.clear()
          else phoneScreen.show(msg.m.pic)
          renderScreens()
        }
        // §17.5 : nouvelle sauvegarde de la fin de manche, vers le serveur (joueur connecté seulement).
        else if (msg.m.k === 'save') pushSave(msg.m.d)
        else if (msg.m.k === 'rumble') shake(Math.max(0, Math.min(RUMBLE_MAX_MS, Number(msg.m.ms) || 0)))
        else if (msg.m.k === 'score') {
          // Seul qui a joué la manche reçoit son score : l'écran de fin s'affiche alors, même déjà passé au banc.
          state.result = { score: msg.m.score, rank: msg.m.rank, award: cleanAward(msg.m.award) }
          state.played = true
          if (state.phase === 'over') applyPhase('over', state.phaseData)
        }
      } else if (msg.t === 'bye') {
        const bye = Object.prototype.hasOwnProperty.call(BYES, msg.reason) ? BYES[msg.reason] : BYE_OTHER
        // Le code et le prénom servent à « Rejoindre à nouveau » : seul `forget` (salle disparue) efface le code.
        store.set('seat', null)
        leave()
        showFail(bye.title, bye.text, bye)
      }
    }

    function sendJoin() {
      if (!state.wanted || !state.linkUp) return
      // La photo du compte se confirme par GET /me (state.profileFresh) : on attend cette réponse une seule fois, et
      // jamais plus de 2 secondes, pour ne pas retenir un joueur dont le serveur tarde.
      if (state.profileFresh) {
        const fresh = state.profileFresh
        state.profileFresh = null
        Promise.race([fresh, new Promise((resolve) => setTimeout(resolve, PROFILE_WAIT_MS))]).then(sendJoin)
        return
      }
      const seat = store.get('seat')
      const msg = { t: 'join', code: state.code, name: state.name }
      // Q1-20 : spectateur (aussi au retour d'une coupure) : ni jeton ni photo, le relais ne donne aucun siège.
      if (quality.watching) {
        msg.watch = true
        state.link.send(msg)
        return
      }
      // Le jeton rend sa place (numéro, couleur, score) au joueur qui revient après une coupure ou un rechargement.
      if (seat && seat.code === state.code && seat.token) msg.token = seat.token
      // L'hôte en tire la photo du joueur pour le salon et le podium (§10.6).
      // Seulement si le compte a une photo : sans elle, l'hôte demanderait une image introuvable (404 dans sa console).
      if (state.profile && state.profile.photo) msg.avatar = state.profile.id
      state.link.send(msg)
    }

    function openLink() {
      if (state.link) return
      if (!globalThis.ArcadianRelay) {
        setBusy('')
        setNotice('Le module réseau n’a pas pu être chargé. Recharge la page.')
        return
      }
      // NOTE 2026-11 : le relais vit sur une instance qui s'endort sans visite et met près d'une minute à repartir ; le client
      // retente seul. La manette fait donc patienter, puis renonce au bout de WAKE_LIMIT_MS pour rendre la main au joueur.
      // Un relais joint mais qui refuse (salle pleine, manche en cours) a sa propre attente : elle n'est pas comptée ici.
      const since = Date.now()
      const waitForRelay = () => {
        if (!state.wanted || state.joined || state.linkUp) return
        const left = WAKE_LIMIT_MS - (Date.now() - since)
        if (left > 0) {
          // v1.10 (Q1-18) : les étapes nommées du réveil sont redites chaque seconde par wakeDraw.
          slowTimer = setTimeout(waitForRelay, left)
          return
        }
        leave()
        setNotice('Le serveur ne répond pas. Vérifie ta connexion, puis réessaie.')
      }
      slowTimer = setTimeout(waitForRelay, SLOW_LINK_MS)
      if (state.wanted && !state.joined) wakeStart()
      // Un lien refermé peut encore livrer un événement en retard : seul le lien courant a la parole.
      const id = ++linkId
      state.link = globalThis.ArcadianRelay.connect(globalThis.ARCADIAN.RELAY_URL + '/relay', {
        onOpen() {
          if (id !== linkId) return
          state.linkUp = true
          sendJoin()
        },
        onMessage(msg) {
          if (id === linkId) onMessage(msg)
        },
        onClose() {
          if (id !== linkId) return
          state.linkUp = false
          // 2026-12 (§14.2 pas 7) : plus de place tenue jusqu'au joined suivant. Une tentative du lien direct s'arrête
          // sans échec compté (pause), un canal ouvert le reste ; pause(inPlay()) au joined suivant (applyPhase).
          state.seated = false
          if (state.direct) {
            state.direct.pause(true)
            if (!state.direct.isOpen) state.directTrying = false
            renderDirect()
          }
          sender.pause()
          if (state.joined) root.dataset.link = 'down'
          // Le retour (joined) se fait peut-être sur un autre réseau : signal 3 du lien direct (§14.2 pas 7, applyPhase).
          if (state.joined) state.directCut = true
        },
      })
    }

    // Quitte la salle pour de bon : plus de reconnexion automatique, plus d'entrées.
    function leave() {
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      state.wanted = false
      state.joined = false
      state.pendingGame = undefined
      state.away = false
      root.dataset.away = 'off'
      // v1.10 : ni pause, ni relevé, ni absence, ni spectateur ne suivent hors de la salle.
      stopPartie()
      haltInput()
      dropReady()
      state.readyOk = false
      if (state.trial) state.trial.setEnabled(false)
      setLandscape(false)
      clearInterval(tipTimer)
      tipTimer = 0
      stopLegends()
      clearInterval(countTimer)
      countTimer = 0
      setTour(null)
      // Avant-partie (§18) : couronne, étape et choix en attente ne suivent pas dans une autre salle.
      setPre(null)
      // v1.8 : hors salle, l'habillage d'Arcadian revient, la manette reprend tout l'écran et les outils se cachent.
      refreshLook()
      askPanel.close(null)
      setDirect(false)
      mirror.close()
      phoneScreen.clear()
      state.mirrorOk = false
      renderScreens()
      linkId++
      if (state.link) state.link.close()
      state.link = null
      state.linkUp = false
      root.dataset.link = 'up'
      setBusy('')
    }

    // Corriger le code ou le prénom pendant une attente (salle pleine, serveur muet) annule la tentative en cours.
    function cancelPending() {
      if (!state.wanted || state.joined) return
      leave()
      setNotice('')
    }

    // gesture : vrai quand l'appel vient d'un toucher ou d'une touche (bouton, Entrée, écran Échec) ; la reprise du
    // montage (place gardée) n'en a pas (F2).
    function requestJoin(gesture) {
      state.code = cleanCode(view.code.value)
      state.name = cleanName(view.name.value)
      if (state.code.length < CODE_LENGTH) {
        setNotice('Entre les 4 lettres du code affiché sur l’écran.')
        callField(view.code, gesture === true)
        return
      }
      if (!state.name) {
        setNotice('Entre ton prénom pour que les autres te reconnaissent.')
        callField(view.name, gesture === true)
        return
      }
      store.set('name', state.name)
      setNotice('')
      setBusy('Connexion…')
      state.wanted = true
      goImmersive()
      if (state.linkUp) sendJoin()
      else openLink()
    }

    view.code.addEventListener('input', () => {
      cancelPending()
      state.code = cleanCode(view.code.value)
      // NOTE 2026-11 : réécrire le champ au milieu d'une saisie (clavier Android, mot en cours) peut doubler une lettre ;
      // on n'y touche que pour retirer un caractère refusé ou passer en majuscules.
      if (view.code.value !== state.code) view.code.value = state.code
      renderCode()
      if (state.code.length === CODE_LENGTH && !cleanName(view.name.value)) view.name.focus()
    })
    view.name.addEventListener('input', cancelPending)
    view.code.addEventListener('keydown', (e) => { if (e.key === 'Enter') view.name.focus() })
    view.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') requestJoin(true) })
    view.go.addEventListener('click', () => requestJoin(true))
    view.mirrorGo.addEventListener('click', () => setMirror(!mirror.isOpen()))
    view.failGo.addEventListener('click', () => {
      setNotice('')
      // Retiré par l'hôte (§12.6, règle 5) : la salle existe toujours, ce joueur y revient comme un nouveau venu (jeton oublié).
      if (state.failAgain && state.code.length === CODE_LENGTH && state.name) {
        view.failGo.disabled = true
        view.failGo.textContent = 'Connexion…'
        view.code.value = state.code
        view.name.value = state.name
        requestJoin(true)
        return
      }
      show('join')
      view.code.focus()
    })
    // Fiche, essai et prêt (§15.5) : rien de ce qui suit ne part vers le jeu, seul « prêt » va au relais.
    view.cardTry.addEventListener('click', () => goBrief('try'))
    view.tryBack.addEventListener('click', () => {
      if (!state.benchTry) return goBrief('card')
      state.benchTry = false
      state.brief = ''
      applyPhase(state.phase, state.phaseData)
    })
    for (const button of [view.cardReady, view.tryReady]) button.addEventListener('click', () => { if (!state.ready) setReady(true) })
    for (const button of [view.cardNot, view.tryNot]) button.addEventListener('click', () => setReady(false))
    // Au banc pendant une manche : essai local, la manche continue sans ce téléphone.
    view.benchTry.addEventListener('click', () => {
      if (!state.game || !state.game.info || !state.bench) return
      state.benchTry = true
      state.brief = 'try'
      openBrief()
    })
    // Avant-partie (§18) : « Suivant » et « Retour » du chef ; l'hôte seul juge s'il est bien le chef, puis redit la phase.
    // NOTE 2026-11 (§18) : « Suivant » porte l'étape vue, que l'hôte ignore si elle n'est plus la sienne. Pressé en même
    //   temps que sur l'écran, ou redit sur un lien lent, il faisait avancer de deux étapes, jusqu'à lancer la manche.
    //   « Retour » porte aussi l'étape vue, que le relais admet depuis la contre-relecture 10 (il n'admettait que true) :
    //   pressé deux fois, il reculait de deux étapes.
    view.preGo.addEventListener('click', () => { if (state.pre && isChef()) choose('go', state.pre.step, state.pre.step) })
    // v1.14 (§23.5) : « Joueurs » ouvre la vue, la retouche la ferme.
    view.playersGo.addEventListener('click', () => (sheetUi && sheetUi.kind === 'players' ? closeSheet() : openPlayers()))
    // v1.15, perso (§28.12) : « Mon perso » ouvre la grille, la retouche la ferme.
    view.castGo.addEventListener('click', () => (sheetUi && sheetUi.kind === 'cast' ? closeSheet() : openCast()))
    // v1.14 (§23.7.3) : écran distant, dans le panneau « ? ».
    view.remoteGo.addEventListener('click', () => { remote.shown = !remote.shown; renderRemote() })
    view.remoteHide.addEventListener('click', () => { remote.shown = false; renderRemote() })
    view.remoteAllow.addEventListener('click', () => {
      const on = !remoteAllowed()
      setRemoteAllowed(on)
      if (on) sayWho(false)
      else forgetWho()
      renderRemote()
    })
    view.remoteClose.addEventListener('click', () => {
      if (!screensOn() || !remote.n) return
      relayWrite('scr', { t: 'scr', close: true }, true)
      view.remoteClose.disabled = true
      setTimeout(() => { view.remoteClose.disabled = false }, 1000)
    })
    view.remoteShare.addEventListener('click', () => {
      const url = remoteUrl()
      if (navigator.share) navigator.share({ url }).catch(() => {})
      else if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {})
    })
    view.preBack.addEventListener('click', () => { if (state.pre && isChef()) choose('back', state.pre.step, state.pre.step) })
    view.overReplay.addEventListener('click', () => { if (state.pre && isChef()) choose('go', state.pre.step, state.pre.step) })
    view.overLobby.addEventListener('click', () => { if (state.pre && isChef()) choose('back', state.pre.step, state.pre.step) })
    // v1.12 et v1.13 (§22.3, §22.4) : émotes et « Passer mon tour ».
    view.emotes.forEach(({ b }, i) => b.addEventListener('click', () => sendEmote(i)))
    view.skip.addEventListener('click', toggleSkip)
    // §22.6 : le doigt du chef posé sur une tuile, ou le focus d'un clavier ; relâché, la tuile au focus reste visée.
    root.addEventListener('pointerdown', (e) => aim(aimIndex(e.target)), true)
    for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, () => aim(aimIndex(document.activeElement)), true)
    root.addEventListener('focusin', (e) => aim(aimIndex(e.target)))
    root.addEventListener('focusout', (e) => aim(aimIndex(e.relatedTarget)))
    // v1.9 : la feuille de valeurs se ferme par son bouton, par le fond, ou par la touche Échap d'un clavier.
    for (const node of [view.sheetClose, view.sheetShade]) node.addEventListener('click', closeSheet)
    // NOTE 2026-12 (carrousel des persos) : une touche déjà prise par le carrousel (Échap y revient d'un cran) est laissée.
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetUi && !e.defaultPrevented) closeSheet() })
    // Sauvegarde du joueur (§17.5) : le bouton de Google appelle lui-même signIn (renderSave) ; rien ne part au jeu.
    view.saveDev.addEventListener('click', () => signIn(() => player.signInDev(state.name || 'Joueur')))
    view.saveGuest.addEventListener('click', () => setGuest(true))
    view.saveBack.addEventListener('click', () => setGuest(false))
    view.saveMore.addEventListener('click', () => {
      state.saveOpen = true
      renderSave()
    })
    view.saveOut.addEventListener('click', () => {
      // v1.14 (§23.7.3) : « Se déconnecter » fait aussi oublier le compte au relais (who null).
      forgetWho()
      player.forget()
      state.saveMsg = ''
      // §17.5 : le relais oublie la sauvegarde du siège, l'hôte compte ce joueur comme invité dès la manche suivante.
      if (saving()) sendSave(null)
      renderSave()
    })
    wireQuality()
    wirePartie()
    view.saveErase.addEventListener('click', () => { state.eraseAsk = true; state.saveMsg = ''; renderSave() })
    view.saveEraseNo.addEventListener('click', () => { state.eraseAsk = false; renderSave() })
    view.saveEraseYes.addEventListener('click', () => eraseSaves())
    // v1.8 (§18.7) : joystick ou boutons, depuis le bandeau ou l'essai ; rien ne part vers le jeu.
    for (const b of [view.styleGo, view.tryStyle]) b.addEventListener('click', () => setDirStyle(nextDirStyle()))
    // Pliant : « Une moitié » ou « Plein écran », retenu sur ce téléphone, l'emporte sur la détection.
    view.foldGo.addEventListener('click', () => {
      state.foldPick = root.dataset.fold ? 'full' : 'half'
      store.set('fold', state.foldPick)
      applyFold()
    })
    // L'axe du pli change au dépliage, à la rotation, avec la posture (livre ou à plat, Device Posture, Chrome 132) et à
    // l'entrée ou la sortie du plein écran ; window.viewport.segments suit la taille de la fenêtre.
    for (const type of ['resize', 'orientationchange']) window.addEventListener(type, applyFold)
    document.addEventListener('fullscreenchange', applyFold)
    const posture = navigator.devicePosture
    if (posture && typeof posture.addEventListener === 'function') posture.addEventListener('change', applyFold)

    // Appui long, pincement et double-tap : chacun ouvre un menu ou un zoom qui vole la manche au joueur.
    // NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F3) : sauf dans un champ de texte, où l'appui long (poignée, « Coller »,
    //   remplissage automatique) et le double toucher (sélection d'un mot) doivent marcher. Le joystick et les boutons
    //   ne sont jamais des champs : la manche reste protégée.
    const inField = (e) => e.target instanceof Element && Boolean(e.target.closest('input, textarea, [contenteditable]'))
    document.addEventListener('contextmenu', (e) => { if (!inField(e)) e.preventDefault() })
    document.addEventListener('gesturestart', (e) => e.preventDefault())
    document.addEventListener('dblclick', (e) => { if (!inField(e)) e.preventDefault() })
    // F2 : le champ touché n'est plus désigné ; F5 : il reste au-dessus du clavier (iOS, Samsung Internet 20 et moins,
    // vieilles WebView, qui ignorent interactive-widget et recouvrent la page au lieu de la rétrécir).
    view.join.addEventListener('focusin', () => { uncall(); setTimeout(() => keepFieldInView('center'), 300) })
    const vv = window.visualViewport
    if (vv && typeof vv.addEventListener === 'function') vv.addEventListener('resize', () => keepFieldInView('center'))
    // F1 : la couverture garde sa taille quand le clavier rétrécit la page ; elle suit une rotation.
    window.addEventListener('orientationchange', () => setTimeout(sizeJoinArt, 300))
    window.addEventListener('resize', () => { if (!joinField()) sizeJoinArt() })
    // Le panneau de saisie (§13.2) défile, lui : clavier ouvert sur un téléphone couché, « Envoyer » peut passer dessous.
    // La fiche du jeu aussi (§15.5) : sur un petit écran couché, ses astuces passent sous le bas de l'écran.
    // NOTE 2026-12 (audit manette 3 et 4) : les boîtes de l'aide et de la pause défilent aussi, et, texte agrandi
    //   (data-text), l'attente, le podium, le banc et l'échec, qui n'ont aucune commande de jeu sous le doigt.
    const scrollable = () => '.pad-ask, .pad-card, .pad-sheet__body, .pad-help__box, .pad-pause__box'
      + (root.dataset.text ? ', .pad-wait, .pad-over, .pad-bench, .pad-fail' : '')
    document.addEventListener('touchmove', (e) => {
      if (root.dataset.screen !== 'join' && !(e.target instanceof Element && e.target.closest(scrollable()))) e.preventDefault()
    }, { passive: false })
    // Un onglet caché ne reçoit plus les relâchements : sans ça, un bouton resterait enfoncé côté jeu.
    document.addEventListener('visibilitychange', () => {
      // Q1-16 : caché plus de 3 s en manche, l'hôte l'apprend (away) ; revenu, il l'apprend aussi.
      watchAway()
      if (document.hidden) {
        haltInput()
        if (state.trial) state.trial.setEnabled(false)
      } else {
        if (state.wanted) keepAwake()
        armInput()
        if (root.dataset.screen === 'brief') applyBriefStep()
        // Le réseau a pu changer pendant l'absence (Wi-Fi rejoint par Réglages, sur iPhone) : signal 2, réparation du
        // canal ouvert ou relance du canal fermé (netSignal) ; l'état LNA du relevé &net=1 est relu.
        netSignal(2)
        if (netWatch) readLna()
      }
    })
    // §14.2 pas 7 : réseau retrouvé ou changé (de la 4G au Wi-Fi de l'écran) : signal 1, canal ouvert ou non, en toutes
    // phases (netSignal). Relais coupé, c'est le joined du retour qui s'en charge (directCut, applyPhase).
    window.addEventListener('online', () => netSignal(1))
    if (navigator.connection && typeof navigator.connection.addEventListener === 'function') {
      navigator.connection.addEventListener('change', () => netSignal(1))
    }
    // Page reprise du cache de l'historique (retour arrière, onglet rouvert) : visibilitychange n'y est pas garanti.
    window.addEventListener('pageshow', () => { if (document.visibilityState === 'visible') netSignal(2) })
    // Un toucher vaut geste : le verrou de veille, perdu (écran éteint, autre application) ou refusé hors geste, y revient.
    document.addEventListener('pointerup', () => { if (state.wanted) keepAwake() }, { passive: true })

    // La photo n'apparaît qu'une fois chargée : introuvable ou refusée, le bandeau garde le seul pseudo.
    function showFace(url) {
      if (view.whoFace.getAttribute('src') === (url || null)) return
      view.whoFace.hidden = true
      if (url) view.whoFace.src = url
      else view.whoFace.removeAttribute('src')
    }
    view.whoFace.addEventListener('load', () => { view.whoFace.hidden = false })
    view.whoFace.addEventListener('error', () => { view.whoFace.hidden = true })
    // La session garde l'utilisateur du jour de la connexion : GET /me dit si une photo a été posée ou retirée depuis.
    if (profile) {
      showFace(profile.photo)
      const api = globalThis.ArcadianAPI
      // NOTE 2026-11 : sendJoin attend cette réponse (2 s au plus) pour savoir si le compte a une photo aujourd'hui.
      if (typeof api.me === 'function') {
        state.profileFresh = api.me().then((user) => {
          if (!user) return
          profile.photo = photoUrl(user.avatarUrl)
          showFace(profile.photo)
        }, () => {})
      }
    }

    root.dataset.screen = 'join'
    root.dataset.link = 'up'
    // v1.9 : adresse du QR d'un jeu officiel (g=<slug>) : la page Rejoindre prend ses couleurs dès l'index lu.
    reserveJoin()
    showIf(view.inApp, IN_APP_UA.test(navigator.userAgent || ''))
    if (joinSlug) wantIndex()
    renderScreens()
    view.code.value = state.code
    view.name.value = state.name
    renderCode()
    const seat = store.get('seat')
    if (state.name && state.code.length === CODE_LENGTH && seat && seat.code === state.code) requestJoin(false)
    else if (state.code.length < CODE_LENGTH) callField(view.code, false)
    else if (!state.name) callField(view.name, false)
  }

  globalThis.ArcadianController = { mount }
})()
