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
   d'office (plus de photo depuis la 2.14.0, §87 : son Skin au bandeau). Formats (§11.2) : la phase
   « playing » porte data.stage = { n, total } en aventure, « NIVEAU n / total » quand le niveau change ; la phase
   « over » porte data.end (2.14.2, §94 : places, vainqueurs, cagnotte, étape atteinte), dont ArcadianKernel.endWords fait
   les phrases, les mêmes qu'à l'écran, et data.record (vrai, record battu en survie) : « NOUVEAU RECORD ».
   v1.5 (PROTOCOL §4, §12 à §14, SPEC §17) : chaque entrée porte son numéro n, cadence de 16 ms pour le joystick et
   100 envois/s au plus, appuis jamais différés, neutre redit 60 ms après un relâchement. Groupe : joined.game nul ou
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
   v1.6 (PROTOCOL §12.6, groupe durable) : { t: 'hc', on } et joined.hc disent si l'écran de l'hôte est là ; absent,
   surcouche « L'écran revient… », commandes grisées, place et jeton gardés (le relais attend 15 min). bye 'kicked' :
   « Tu as été retiré », jeton oublié, « Rejoindre à nouveau » entre comme un nouveau venu. bye 'ended' (« Fermer le
   groupe ») et 'host_left' : salle fermée, jeton et code oubliés. Sans hc, comportement d'avant.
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
   panneau. Le chef choisit le mode, les réglages, la mise commune (−1 / +1, V9), puis « Suivant » ou « Retour » ;
   au podium, « Rejouer » et « Retour au groupe ». Les autres lisent les mêmes valeurs. Aux mises, chacun voit
   son or, son grade, son XP « xp / seuil », ses victoires et défaites et ses gains possibles par rang, puis « Je suis »
   ou « Je passe ». Envoi par link.pick (message brut sur un ancien relay-client.js), 4 au plus par 1,15 s ; la valeur
   touchée se montre aussitôt, puis celle que redit l'hôte. Sans data.pre, rien ne change.
   v1.8, habillage et manette (PROTOCOL §18.5, §18.7) : game.info.theme d'un jeu plat, revérifié par readTheme (Q5), pose
   data-themed et les variables --t-* sur la racine dès que le jeu est choisi (polices de ArcadianKernel.FONTS posées
   par FontFace, titre du jeu à la place du logo, barre du navigateur au fond du jeu) et sur la racine du miroir
   (v.html) ; sans thème, rien ne change. Joystick ou boutons pour une disposition à direction : bouton du bandeau et
   de l'essai, choix retenu par sorte de jeu (croix, joystick, gauche/droite ; store dirs), le joystick par défaut
   (2.13.1, S29 ; « la commande du jeu par défaut » DEPRECATED 2026-12), et passé à pad.js (opts.dirStyle). Pliant déplié : window.viewport.segments, sinon forme de l'écran entier,
   dans l'onglet comme en plein écran (2.14.4, D-483 ; recherche-pliants.md) ; data-fold sur la racine ('bottom', 'right'), aucune moitié tant que la saisie
   est ouverte, verrou d'orientation où le pli est horizontal, bouton « Une moitié » ou « Plein écran » du bandeau
   (icône sur une moitié), choix retenu (store fold). Sauvegarde : { t: 'sav', d, o }, o le compte opaque que rend
   GET /api/saves/<slug> (owner), pour « un compte, une mise » chez l'hôte. « Suivant » et « Retour » portent l'étape
   vue (pick go, back).
   v1.9 (finition de Boom Royal, décisions 2, 3, 5 et 9 du contrat) : une étape de l'avant-partie = un écran. La fiche ne
   garde que ce que l'étape demande (leanBrief, data-lean sur la racine) ; « Suivant » et « Retour » en bas ; tout ce qui
   défile repart en haut à chaque étape, écran ou feuille (resetScroll). Mode : une carte par mode (art mode:<id>, rythme
   et effectif lus dans l'index). Réglages : les seuls réglages du mode choisi (modes), en tuiles par groupe (group),
   valeurs en mots (labels), aide (hint), data-changed hors du défaut (default) ; un oui/non bascule sur sa tuile, le reste
   ouvre la feuille de valeurs (.pad-sheet). Mises : la cagnotte va entière au miseur le mieux placé (D-460), « Je
   suis » ou « Je me couche ». Couleurs : theme.players remplace le néon de PLAYER_COLORS au même rang (--me, seatColor), et le nom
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
   pad-pre__modes (data-count), pad-pre__mode-slot (is-on, data-mode ; 2.13.1), pad-pre__mode (is-on, disabled), pad-pre__mode-art, pad-pre__mode-name, pad-pre__mode-facts ;
   pad-pre__group, pad-pre__tiles, pad-pre__tile (data-key, data-type, data-changed, aria-disabled), pad-pre__tile-art,
   pad-pre__tile-value, pad-pre__tile-label, pad-pre__tile-switch (data-on), pad-pre__hint ;
   pad-pre__changed ; pad-sheet (data-type), pad-sheet__shade,
   pad-sheet__box, pad-sheet__head, pad-sheet__art, pad-sheet__title, pad-sheet__hint, pad-sheet__body, pad-sheet__choices
   (data-count), pad-sheet__choice (is-on), pad-sheet__choice-art, pad-sheet__choice-label, pad-sheet__stepper,
   pad-sheet__step, pad-sheet__number, pad-sheet__input, pad-sheet__ok, pad-sheet__close ; pad-over__me, pad-over__avatar,
   pad-over__gold, pad-over__delta (data-sign), pad-over__grade ; pad-tell__art, pad-tell__text, pad-tell.is-first. Choix
   allumé : is-on (avec btn--primary, rose de base.css, à remplacer dans un jeu habillé). Racine : data-lean (accueil,
   mode, reglages, mises, pret, podium ou vide), data-pre-view, data-sheet.
   Invariants : on ne se fie pas à l'hôte (textes, couleurs et images bornés) ; sans data.turn, sans image privée et sans
   joined.mirror, le téléphone reste une simple manette ; sans data.stage, l'écran est celui d'une partie sans niveaux, et sans
   data.end la fin se dit « Fin de la partie » ; sans groupe, rien ne change ; le bandeau montre toujours le
   pseudo du joueur à sa couleur (SPEC B6). Vrais téléphones (docs/ESSAI-REEL.md) : sans vibreur (iPhone), une secousse
   allume un cadre (classe is-shake) ; sans stockage, la place se garde en mémoire de page ; plein écran, verrou de veille
   et paysage forcé sont des bonus, leur absence ou leur refus ne bloque jamais la manette.
   v1.10 (PROTOCOL §21.5, lot LQ-1) : cause de l'élimination ({ k: 'cause' }), bouton
   « ? » et son panneau (but, légende, astuces, sensibilité, taille du texte), départ automatique (data.pre.auto), réveil
   du serveur en étapes, « Réessayer » ; voir les constantes SENS_KEY à WAKE_TICK_MS. Classes nouvelles : pad-top__help,
   pad-cause (__title, __text, __by), pad-auto, pad-help (__box, __title, __aim, __keys,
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
   v1.16, groupe (lot S7, PROTOCOL §40 et §41, CONTRAT du lot) : sans code, liste des groupes ouverts (GET /api/groups,
   toutes les 10 s, « Rejoindre » et « Regarder ») ; `grp` (joined.grp, puis message) : couronne de l'hôte, vue du
   groupe sans jeu (membres, « absent », combien ils sont), grille des jeux du seul hôte (GET /api/games, pick game) ou
   « {HÔTE} choisit le jeu » ; vue « Joueurs » du groupe à toute phase : « Céder le rôle d'hôte » (lead, confirmé),
   « Quitter le groupe » (leave, confirmé) ; « Changer de jeu » au podium (pick grid) ; refus FULL, LOCKED (avec
   `watch`) et WATCH_OFF en mots ; bye left et burned, « Voir les groupes » ; entraînement seul (bandeau). Or commun :
   goldBase de chaque PUT /api/saves (createPlayer). Classes : pad-groups (__title, __note, __list, __card, __head,
   __crown, __name, __members, __member, __facts, __actions, __join, __watch), pad-grp (__title, __opts, __members,
   __member, __crown, __num, __name, __role, __away, __load, __grid, __grid-title, __grid-note, __games, __game, __pick,
   __art, __img, __game-title, __game-facts, __retry, __leave, __give, __out, __confirm, __ask, __confirm-row, __yes,
   __no), pad-gtoast, pad-practice, pad-over__grid, pad-bet__common ; racine : data-grp ('group' ou 'practice').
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
  // 2.13.3 (E46, PROTOCOL §84) : attente de la preuve du compte avant `join` ; sans elle, on entre en joueur de plus et
  //   le relais réunit les deux places à `who`. Une preuve manquée ne se redemande pas à chaque essai.
  const PROOF_WAIT_MS = 1500
  const KEY_WAIT_MS = 20000
  const PROOF_AGAIN_MS = 30000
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
  // 2.13.3 (E25, §79.4) : en manche, trois essais au plus, chacun après la fin du précédent (DIRECT_TRY_MS).
  const DIRECT_REVIVE_MS = [500, 12500, 30000]
  // 2026-12 (§14.6) : ligne de la manette selon le chemin du canal ouvert (kind) et la cause du dernier échec (why).
  const PATH_TEXT = { local: 'même Wi-Fi', box: 'par la box', internet: 'par Internet' }
  const WHY_TEXT = {
    nortc: 'Lien direct impossible ici',
    app: 'Ouvre la manette dans Safari',
    // NOTE 2026-12 (constat D2) : côté manette, nocand veut dire que l'écran n'a envoyé aucun candidat ; un téléphone qui
    //   n'en propose aucun reçoit quand même ceux de l'écran et finit en timeout.
    nocand: 'Le navigateur de l’écran bloque le lien direct',
    // NOTE 2026-12 (2.14.0, D-403) : le jeu marche ainsi, et le geste se fait le plus souvent sur l'ordinateur, dont la vue
    //   « Joueurs » le dit : « Wi-Fi invité ? Le lien direct est bloqué » accusait le téléphone à tort.
    samenat: 'Par Internet',
    // NOTE 2026-12 (constat D5) : othernet ne dit pas quel bout sort ailleurs ; un VPN du PC de l'écran le donne aussi.
    othernet: 'Autre réseau que l’écran (4G, VPN ?)',
    size: 'Lien direct impossible ici',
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
  // Groupe (PROTOCOL §12.1) : un titre de jeu tient en 48 caractères.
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
     Q1-12 : détail de la cause d'une élimination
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
  const WAKE_STEPS = ['Connexion', 'Réveil du serveur, une minute au plus', 'Entrée']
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
  // NOTE 2026-12-24 (2.14.1, D-440) : écart entre deux gestes envoyés (relais 600, écran 500) ; un geste fait plus tôt
  //   attend son tour au lieu de se perdre. Sans réponse de l'écran sous WISH_ASK_MS, il est redit, WISH_TRIES fois en
  //   tout ; relais coupé, il est gardé WISH_KEEP_MS, puis oublié : une vieille pause ne doit pas tomber plus tard.
  const PAUSE_GAP_MS = 700
  const WISH_ASK_MS = 1200
  const WISH_TRIES = 3
  const WISH_KEEP_MS = 5000
  // NOTE 2026-12 (2.13.1, S21, PROTOCOL §45.4) : ECHO_DEAD_MS est celui de direct-link.js (3 × PROBE_MS), qui ne
  //   l'exporte pas ; CANAL_ALONE_MS, la grâce d'un siège en manche après la coupure du relais.
  const ECHO_DEAD_MS = 6000
  const CANAL_ALONE_MS = 20000
  // Réseau F (PROTOCOL §46.4, §80.5) : copie au relais d'une simple position, une par RELAY_MOVE_MS au plus quand le
  //   canal est confirmé par un accusé de moins de ACK_FRESH_MS (l'hôte accuse 4 fois par seconde en manche) ; accusé de
  //   moins de ACK_SURE_MS, une par RELAY_SURE_MS : trois par INPUT_TTL_MS du relais, qui ne lâche donc jamais un pouce
  //   posé. Un seul accusé en retard ramène à 100 ms, deux à tout.
  const RELAY_MOVE_MS = 100
  const RELAY_SURE_MS = 450
  const ACK_FRESH_MS = 500
  const ACK_SURE_MS = 350
  // Cosinus de 30 degrés : au-delà, le pouce a tourné.
  const TURN_COS = 0.866
  // S21 (PROTOCOL §45.5) : « Revanche » touchée pendant une reprise du relais, gardée PICK_HOLD_MS au plus.
  const PICK_HOLD_MS = 8000
  // Entrées numérotées gardées pour retrouver l'heure de départ d'un accusé ; mesures gardées pour la médiane.
  const ACK_KEEP = 64
  const ACK_SAMPLES = 60
  // Bornes de la fiche d'aides : celles du relais (boost 0 à 5, mask 0 à 3) et de ArcadianKernel.AIDS (SPEC Y7).
  const AIDS = { STEPS_MIN: 4, STEPS_MAX: 6, ASSIST_MAX: 2, LABEL: 24, STEP: 16, COST: 40 }
  // NOTE 2026-12 (2.13.1, AV-21) : dit au joueur ce qu'il risque, sans jargon ni rouge (« Gardée jusqu'au prochain
  //   redémarrage du serveur », DEPRECATED 2026-12, se lisait comme une panne).
  // NOTE 2026-12 (2.13.2) : phrase du propriétaire, qui ne comprenait pas l'ancienne (« perdue si le serveur redémarre »).
  const DURABLE_OFF = 'Pour l’instant, l’or et les grades repartent à zéro quand le serveur redémarre'
  // Tour par tour (SPEC §12) : un tour dure 30 s au plus ; le chiffre du chrono se redessine plusieurs fois par seconde.
  const TURN_SECONDS_MAX = 30
  const TURN_BUZZ_MS = 120
  const TURN_CLOCK_MS = 200
  // Phase tous ensemble (PROTOCOL §10.2) : un simple signal, plus bref que celui du tour, car tout le monde le reçoit.
  const TOGETHER_BUZZ_MS = 60
  // NOTE 2026-12 (2.13.1, S18, PROTOCOL §48.4) : bornes du message `inv`, celles du noyau (ArcadianKernel.INVERT, lues
  //   aussi par le relais : 1 à 30 s, 1 à 10 tours), repli sur ces valeurs sans noyau. En secondes, la bande s'éteint
  //   seule INV_GRACE_MS après le reste annoncé si l'hôte ne redit rien : le message est jetable, un `n = 0` perdu ne
  //   doit pas laisser « Commandes inversées » allumé toute la manche.
  const INV_MAX = (() => {
    const inv = (globalThis.ArcadianKernel || {}).INVERT
    const top = (span, def) => (Array.isArray(span) && Number.isInteger(span[1]) ? span[1] : def)
    return { s: top(inv && inv.SECONDS, 30), tour: top(inv && inv.TURNS, 10) }
  })()
  const INV_GRACE_MS = 1500
  // Aventure (SPEC §14, PROTOCOL §11.2) : l'annonce reste un peu plus que la carte de 1,5 s du grand écran, le temps de
  // baisser les yeux sur le téléphone. NOTE 2026-11 : 20 niveaux au plus depuis la v1.7 (PROTOCOL §17.6), 12 avant.
  // NOTE 2026-12 (2.13, A.md n° 184) : 25 depuis la v1.16 (SPEC §29), lu dans le noyau (STAGES.max), comme au relais ;
  //   à 20, la manette jetait le niveau d'une aventure de 21 à 25 niveaux. Repli 25 sans noyau chargé.
  const STAGE_MS = 2500
  const STAGES_MAX = (() => {
    const k = globalThis.ArcadianKernel
    const max = k && k.STAGES && k.STAGES.max
    return Number.isInteger(max) && max >= 2 && max <= 99 ? max : 25
  })()
  // Siège au banc de la manche qui vient, lu au salon ou sur le podium (§12.4).
  // NOTE 2026-12 (2.13, SPEC §28.5) : durée de « Bienvenue, Léa ! » pour qui arrive en cours d'avant-partie.
  const HELLO_MS = 3000
  // 2.14.0 (D-408) : au banc pendant une partie, celui qui vient d'arriver compris.
  const BENCH_ROUND = 'Tu joueras à la prochaine partie'
  // NOTE 2026-12-25 (D-473) : une partie est une manche (D-210) : le banc ne dit plus que « partie », un seul mot.
  const BENCH_NEXT = 'Tu joueras à la partie d’après.'
  // Entre deux jeux (PROTOCOL §15.5) : mots de la fiche, délais du prêt et des légendes.
  // NOTE 2026-12 (2.13.3, E6) : les trois rappels de l'arrivée (« Garde les yeux sur le grand écran »…) sont retirés
  //   (DEPRECATED 2026-12) : personne ne les lisait, et l'écran d'attente tenait six phrases.
  const BRIEF_TEXT = {
    secret: 'Écran secret : garde-le pour toi',
    typing: 'Tu écriras sur ton téléphone',
    auto: 'Le jeu te dira à quoi servent les boutons',
    // NOTE 2026-12 (audit 2.11.3, 37) : le joueur voit « l'écran », jamais « l'hôte ».
    // NOTE 2026-12 (2.13.1, AV-20) : « groupe », jamais « salon », dans ces trois phrases.
    // NOTE 2026-12 (2.13.3, E6) : une ligne ; l'hôte n'en a aucune, ses trois boutons sont juste dessous et le disent.
    next: 'La suite se choisit sur l’écran.',
    // NOTE 2026-12 (audit manette 10, puis audit 2.11.3, 13) : avec une avant-partie, le chef choisit ; son téléphone
    //   n'offre que revanche ou salon (un autre jeu se choisit sur l'écran), et il ne lit pas « le chef » à son sujet.
    // NOTE 2026-12 (S7-1, A.md n° 124) : « chef » DEPRECATED 2026-12 dans tout texte montré ; la clé `chef` garde son nom.
    // NOTE 2026-12 (2.13.2, VAGUE-2 §22, chasse rf-manette-miroir D2) : trois choix au podium depuis « Modifier les
    //   options » ; la phrase disait encore les deux d'avant à côté des trois boutons.
    nextChef: 'L’hôte choisit la suite.',
    nextMe: '',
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
  // 20 niveaux, 25 depuis la v1.16), manches d'un match, mode choisi à l'écran (`variant`, même forme que V1 du noyau).
  const INFO_SECS_MAX = 3600
  const INFO_STAGES_MAX = STAGES_MAX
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
  // pendant la grâce de l'hôte d'un groupe (PARTY_GRACE_MS du relais) au plus.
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

  // NOTE 2026-12 (2.13.1, AV-21, S12, PROTOCOL §44) : « Groupe introuvable » (« Salle » était le mot du relais) ; BAD_CODE,
  //   code faux tapé pour un groupe de la liste (`via`), se dit en une phrase, sans dire s'il existe ailleurs.
  // NOTE 2026-12 (2.13.3, E6, SPEC §53, Y34) : « le moins de texte possible, mais gros et compréhensible ». Une erreur dit
  //   ce qui se passe, puis ce qu'on fait, en une ligne chacune ; ce que le bouton d'à côté dit déjà ne s'écrit plus.
  const ERRORS = {
    NO_ROOM: 'Groupe introuvable. Vérifie le code.',
    BAD_CODE: 'Ce n’est pas le bon code.',
    FULL: 'Complet. Tu entres dès qu’une place se libère.',
    LOCKED: 'Partie en cours. Tu entres à la fin.',
    BAD_NAME: 'Pseudo refusé. Essaies-en un autre.',
  }
  // NOTE 2026-11 (PROTOCOL §12.6, groupe durable) : trois fins, trois écrans. `kicked` : l'hôte a retiré ce joueur de toute
  // le groupe, la salle existe encore et le bouton y revient comme un nouveau venu (again). `ended` : « Fermer le
  // groupe ». `host_left` : l'écran n'est pas revenu dans le délai du relais (15 min en groupe). Dans les deux derniers
  // cas la salle n'existe plus : on oublie le code (forget). Dans les trois, le jeton de la place est déjà oublié.
  const BYES = {
    kicked: { title: 'Tu as été retiré', text: 'Par l’hôte du groupe.', again: true },
    ended: { title: 'Groupe fermé', text: 'Merci d’avoir joué !', forget: true, calm: true },
    host_left: { title: 'Groupe fermé', text: 'L’écran de l’hôte est parti.', forget: true },
  }
  const BYE_OTHER = { title: 'Groupe fermé', text: '', forget: true }

  /* NOTE 2026-12 (S7, PROTOCOL §40) : le groupe d'abord, le jeu ensuite. Une salle ouverte avec `group` envoie `grp`
     (hôte, membres, options figées, visionneurs) ; sans `grp` (hôte ou relais d'avant), la manette garde ses écrans et
     ses mots d'avant, à l'octet. Mots visibles : « groupe », masculin ; « session » et « chef » DEPRECATED 2026-12
     dans un groupe. */
  // S7-11 : libellés du groupe écrits à un seul endroit du SDK (ArcadianKernel.WORDS) ; la manette met l'apostrophe
  //   typographique de ses autres textes. Repli : la même phrase, pour un noyau d'avant la 2.13 gardé en cache.
  function word(key, fallback) {
    const w = globalThis.ArcadianKernel && globalThis.ArcadianKernel.WORDS
    return w && typeof w[key] === 'string' ? w[key].replace(/'/g, '’') : fallback
  }
  // Refus d'un groupe (§40.5) : `FULL` et `LOCKED` portent `watch: true` quand on peut regarder à la place.
  const GROUP_ERRORS = {
    FULL: 'Complet. Tu entres dès qu’une place se libère.',
    LOCKED: 'Partie en cours. Tu joueras à la prochaine.',
    WATCH_OFF: 'Ce groupe ne se regarde pas.',
    // 2.13.3 (E46) : entraînement seul, dont la seule place est celle de l'ordinateur (`mine` de FULL). NOTE 2026-12-24
    //   (2.14.0, D-401) : « ce n'est pas forcément le cas » : on ne demande plus son compte à qui scanne. « Connecte-toi
    //   avec le même compte que l'ordinateur » DEPRECATED 2026-12 ; qui s'y connecte prend sa place, sans qu'on le dise.
    MINE: 'Entraînement seul : une place, déjà prise.',
  }
  // Fins propres au groupe (§40.3, §40.7) ; `list` : le bouton mène à la liste des groupes ouverts.
  const GROUP_BYES = {
    left: { title: 'Tu as quitté le groupe', text: '', forget: true, calm: true, list: true },
    // 2.13.3 (E46) : le téléphone de l'hôte s'en va, sa place reste à l'ordinateur ; le code sert donc encore.
    left_pc: { title: 'Téléphone retiré', text: 'Tu continues sur l’ordinateur.', again: true, calm: true },
    burned: { title: word('closed', 'Ce groupe est fermé.'), text: 'Il n’y avait plus personne.', forget: true, calm: true, list: true },
    ended: { title: 'Groupe fermé', text: 'Merci d’avoir joué !', forget: true, calm: true, list: true },
    kicked: { title: 'Tu as été retiré', text: 'Par l’hôte du groupe.', again: true },
    // NOTE 2026-12 (2.13.2, chasse manette C5) : `bye kicked` avec `closed: true` : le dernier membre retiré, le groupe
    //   brûle (§40.7 règle 2) ; son code ne sert plus, la liste des groupes à la place de « Rejoindre à nouveau ».
    kicked_closed: { title: word('closed', 'Ce groupe est fermé.'), text: 'Tu as été retiré, il n’y avait plus personne.', forget: true, list: true },
    // NOTE 2026-12 (2.13.2, vague 2 point 7) : membre resté coupé plus de 2 minutes (MEMBER_GRACE_MS du relais) : sa
    //   place a été libérée ; « Rejoindre à nouveau » le fait entrer comme un nouveau venu, s'il reste une place.
    lost: { title: 'Tu es sorti du groupe', text: 'Connexion coupée plus de 2 minutes.', again: true },
    host_left: { title: 'Groupe fermé', text: 'L’écran du groupe est parti.', forget: true, list: true },
  }
  // Liste des groupes ouverts (§40.6) : relue toutes les 10 s, page visible, écran « Rejoindre » ouvert sans code.
  const GROUPS_POLL_MS = 10000
  const GROUPS_SHOWN_MAX = 50
  // Grille de l'hôte (§40.4) : même borne que l'écran (GRID_MAX de shell.js) ; sans `game` du relais après ce délai,
  // le choix se rouvre (écran absent, chargement raté).
  const GROUP_GRID_MAX = 48
  const GROUP_PICK_MS = 15000
  // `lead` : un par seconde au relais (LEAD_WINDOW_MS) ; toast d'un changement d'hôte.
  const LEAD_GAP_MS = 1000
  const GROUP_TOAST_MS = 3500
  // NOTE 2026-12 (2.13.2, vague 2 point 7) : temps restant d'un membre coupé, redessiné chaque seconde tant qu'il y en a
  //   un ; les départs d'un `grp.out` se disent ensemble, un toast un peu plus long qu'un changement d'hôte.
  const GROUP_AWAY_TICK_MS = 1000
  // Borne de la 5e case d'un membre de `grp` (le relais dit 2 min) : un relais bogué ne fait pas compter des heures.
  const GROUP_GRACE_CAP_MS = 10 * 60000
  const GROUP_OUT_TOAST_MS = 5000
  // Membre coupé revenu sur un groupe disparu (NO_ROOM) : relais redémarré (l'écran fait renaître la salle en quelques
  // secondes) ou groupe brûlé ; au-delà de ce délai, la manette dit « Ce groupe est fermé. » au lieu de retenter 15 min.
  const GROUP_LOST_MS = 60000
  // Étapes en mots : STEP_LABELS du PROTOCOL §23.7.11, plus `groupe` (§40.9) ; `manche` se dit « Partie en cours ».
  // NOTE 2026-12 (2.13.1, S9) : `terrain` neuf, `reglages` dit « Règles » comme STEP_LABELS de web/js/groupes.js.
  const GROUP_STEP_WORDS = {
    groupe: 'Choix du jeu', accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles',
    // NOTE 2026-12 (2.13.2, chasse rf-manette-miroir D5) : « Mort », « Départ », « Prêts » remplacés par les mots de la
    //   carte d'un groupe du site (web/js/groupes.js), la même carte : jamais « prêt » (principes 2.13.1).
    rythme: 'Rythme', mort: 'Règles', depart: 'Stats',
    mises: 'Paris', persos: 'Skins', pret: 'Lancement', manche: 'Partie en cours', podium: 'Podium',
  }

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
  // NOTE 2026-12 (2.13.3, E1, SPEC Q8, PROTOCOL §71.4) : sur un téléphone, un trou de réseau d'une seconde privait la page de
  //   ses dessins jusqu'au rechargement. Un manifeste ou une image en échec se redemande trois fois, puis les mots suffisent.
  const AGAIN_MS = [700, 2500, 7000]
  function imageAgain(img, url, giveUp) {
    const n = img.dataset.againUrl === url ? Number(img.dataset.again) || 0 : 0
    if (n >= AGAIN_MS.length) return giveUp()
    img.dataset.againUrl = url
    img.dataset.again = String(n + 1)
    // L'image a pu changer de dessin entre-temps : seule l'adresse en échec se redemande.
    setTimeout(() => { if (img.getAttribute('src') === url) img.setAttribute('src', url) }, AGAIN_MS[n])
  }
  // Fichier JSON du site ; rend null quand il ne vient pas, et forget dit à l'appelant de ne pas garder cet échec.
  function fetchAgain(url, opts, forget, n) {
    const at = n || 0
    return (typeof fetch === 'function' ? fetch(url, opts) : Promise.reject(new Error('fetch')))
      .then((res) => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
      .catch(() => {
        if (at >= AGAIN_MS.length || typeof fetch !== 'function') { forget(); return null }
        return new Promise((resolve) => setTimeout(resolve, AGAIN_MS[at])).then(() => fetchAgain(url, opts, forget, at + 1))
      })
  }

  function setArt(img, url) {
    if (!url) {
      img.removeAttribute('src')
      showIf(img, false)
      return
    }
    if (img.getAttribute('src') === url) return
    showIf(img, false)
    img.onload = () => showIf(img, true)
    img.onerror = () => { showIf(img, false); imageAgain(img, url, () => { /* cachée : le mot suffit */ }) }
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
    img.onerror = () => { img.classList.remove('is-in'); imageAgain(img, url, () => { /* la boîte reste vide */ }) }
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

  // NOTE 2026-12 (2.13.2, chasse manette C6) : coupé en points de code, comme le compte le relais (readName) ; la coupe
  //   en unités UTF-16 laissait une demi-paire d'émoji, envoyée au relais et gardée dans arcadian.pad.name.
  // NOTE 2026-12-22 (2.13.2, D-320) : forme du noyau (pseudoText, celle de readName) : un prénom sans signe visible
  //   rend '' et suit le chemin d'un champ vide (rien d'envoyé, appel au champ) ; casse gardée pour le champ.
  // NOTE 2026-12-22 (pseudo-invisible-revue) : la coupe à 12 repasse au test du visible (douze U+200B puis « AB »).
  function cleanName(raw) {
    const t = Array.from(globalThis.ArcadianKernel.pseudoText(raw)).slice(0, NAME_MAX).join('').trim()
    return globalThis.ArcadianKernel.pseudoText(t) ? t : ''
  }

  // Titre de fin (PROTOCOL §16.4, SPEC a.award) : 16 caractères, comme AWARD.CHARS du noyau, recopié ici pour ne pas
  // dépendre du noyau chargé. N'importe quelle page peut écrire aux manettes : le titre repasse par le filtre du noyau ;
  // sans lui, pas de titre plutôt qu'un texte qu'on n'a pas pu filtrer.
  // NOTE 2026-12 (2.13, G1, P13 16:21) : cleanWords d'abord, qui garde les accents du français (« DÉMOLISSEUR ») ;
  // cleanText en repli devant un noyau d'avant, qui les retire.
  // NOTE 2026-12 (2.13, A.md n° 208) : une note de « Ton bilan » tient en 24 signes (RECAP_NOTE_CHARS, copie de
  //   BILAN.NOTE_CHARS du noyau et de shell.js) ; le même filtre la recoupait à 16. Toujours appeler par une flèche :
  //   .map(cleanAward) passerait l'indice en max.
  const AWARD_MAX = 16
  const RECAP_NOTE_CHARS = 24
  function cleanAward(raw, max = AWARD_MAX) {
    const kernel = globalThis.ArcadianKernel
    const clean = kernel && (typeof kernel.cleanWords === 'function' ? kernel.cleanWords
      : typeof kernel.cleanText === 'function' ? kernel.cleanText : null)
    if (typeof raw !== 'string' || !clean) return null
    const text = String(clean(raw.slice(0, max * 4))).trim().slice(0, max).trim()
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
      players: readThemePlayers(raw.players, colors.bg, ratio), sides: readThemeSides(raw.sides, colors.bg, ratio),
      picto: readThemePicto(raw.picto, kernel) }
  }

  // 2.13.2 (SPEC §48, PROTOCOL §35.8) : couleur de chaque sens, revérifiée (sens du noyau, #rrggbb) ; null sinon, et les
  // pictos gardent les couleurs du SDK, comme une manette d'avant.
  function readThemePicto(raw, kernel) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const names = kernel.PICTO && Array.isArray(kernel.PICTO.NAMES) ? kernel.PICTO.NAMES : []
    const out = {}
    for (const key of Object.keys(raw)) if (names.includes(key) && typeof raw[key] === 'string' && HEX_COLOR.test(raw[key])) out[key] = raw[key].toLowerCase()
    return Object.keys(out).length ? out : null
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
  // NOTE 2026-12 (2.13) : `preset:<id>`, comme la copie de shell.js : sans elle, l'image d'un préréglage de l'index
  //   était jetée à la lecture et la carte restait sans image.
  // NOTE 2026-12 (2.13, A.md n° 35) : `preset:<mode>.<id>` aussi, lue avant `preset:<id>` (presetArt) : deux modes
  //   qui ont un préréglage de même id ne partagent plus la même image.
  // NOTE 2026-12 (2.13.2) : une clé admise par le noyau (ART.KEY) l'est aussi ici ; la copie d'avant ignorait mon: (et,
  //   côté manette, terrain:, joie:, triste:), dont les images étaient jetées sans bruit.
  const ART_KEY_OWN = /^(cover|mode:[a-z][a-z0-9]{1,11}|opt:[a-z][a-zA-Z0-9]{0,15}(=[^\s"'<>\\]{1,24})?|item:[a-z0-9][a-z0-9-]{0,23}|avatar:[0-7]|tip:\d{1,2}|preset:([a-z][a-z0-9]{1,11}\.)?[a-z][a-z0-9]{1,11}|emote:[0-3])$/
  const ART_KEY_SDK = globalThis.ArcadianKernel && globalThis.ArcadianKernel.ART && globalThis.ArcadianKernel.ART.KEY
    ? new RegExp(globalThis.ArcadianKernel.ART.KEY) : null
  const ART_KEY = { test: (k) => ART_KEY_OWN.test(k) || Boolean(ART_KEY_SDK && ART_KEY_SDK.test(k)) }
  const ART_PATH = /^(?!.*\.\.)[a-z0-9][a-z0-9_./-]{0,119}\.png$/i
  // NOTE 2026-12 (2.13) : suit ART.MAX du noyau (256, S1) ; à 160, les images d'un jeu au-delà de la 160e clé de
  //   l'index (préréglages illustrés de G7) étaient jetées sans bruit (revue X6, S1 n° 10).
  // NOTE 2026-12 (2.13.2) : lue dans le noyau (384 depuis la 2.13.1), plus recopiée : la copie restée à 256 jetait
  //   les dernières images de Boom Royal (stats du départ).
  const ART_KEYS_MAX = (globalThis.ArcadianKernel && globalThis.ArcadianKernel.ART && globalThis.ArcadianKernel.ART.MAX) || 384
  const INDEX_URL = '/assets/games/index.json'
  let indexLoad = null

  // NOTE 2026-12 (2.13, A.md n° 112) : no-cache revalide l'index auprès du site (GitHub Pages le garde 10 min) ; sans
  //   lui, un téléphone ouvert juste après un envoi lisait la fiche, les couleurs et les images du jeu d'avant.
  function loadIndex() {
    if (!indexLoad) indexLoad = fetchAgain(INDEX_URL, { credentials: 'same-origin', cache: 'no-cache' }, () => { indexLoad = null })
    return indexLoad
  }

  // NOTE 2026-12-19 (2.13.1, demande du propriétaire : « à chaque fois qu'on choisit des options, partout où que ce
  //   soit, il faut des visuels pertinents et parlants en un clin d'œil ») : visuels des options d'Arcadian, lus dans
  //   leur manifeste (web/assets/options/index.json, seule source des chemins : clé « groupe.option[.valeur] »). Tant
  //   qu'il n'est pas lu, ou pour une clé absente, l'image reste cachée et le mot suffit ; rien ne se décale (taille fixe).
  const OPTIONS_URL = '/assets/options/index.json'
  const OPTION_KEY = /^[a-z0-9-]+(\.[a-z0-9-]+){1,3}$/
  const OPTION_PATH = /^\/assets\/options\/[a-z0-9-]+\/[a-z0-9-]+\.svg$/
  let optionsLoad = null
  function loadOptions() {
    if (!optionsLoad) {
      optionsLoad = fetchAgain(OPTIONS_URL, { credentials: 'same-origin' }, () => { optionsLoad = null })
        .then((raw) => {
          const map = {}
          if (raw && typeof raw === 'object') {
            for (const [k, v] of Object.entries(raw)) if (OPTION_KEY.test(k) && typeof v === 'string' && OPTION_PATH.test(v)) map[k] = v
          }
          return map
        })
        .catch(() => ({}))
    }
    return optionsLoad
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
    // v1.16 (SPEC §31, PROTOCOL §35.5) : légende des objets par mode ({ base, <id> } de make-shots), rebornée par
    // cleanHowto du noyau comme toute fiche ; sans noyau ni légende, l'aide garde l'ancienne liste.
    const items = {}
    const rawItems = entry && entry.items && typeof entry.items === 'object' && !Array.isArray(entry.items) ? entry.items : {}
    const K = globalThis.ArcadianKernel
    for (const key of Object.keys(rawItems).slice(0, PRE_VARIANTS_MAX + 1)) {
      if (key !== 'base' && !VARIANT_ID.test(key)) continue
      const list = K && typeof K.cleanHowto === 'function' ? K.cleanHowto({ items: rawItems[key] }, '', '').items : null
      if (Array.isArray(list)) items[key] = list
    }
    // v1.15, perso (§28.4) : castArt dit que les images avatar-<s>-<c>.png des persos existent pour ce jeu.
    return { slug, title: preText(card.title, TITLE_MAX), theme: readTheme(card.theme, flat), art, variants, hints,
      items, gold: globalThis.ArcadianOdds ? globalThis.ArcadianOdds.gold(entry && entry.gold) : null,
      // 2.14.0 (D-409, SPEC §63) : panneaux de lecture du jeu, rebornés par ArcadianPanels.panelsOf à chaque lecture.
      panels: entry && entry.panels,
      castArt: Boolean(entry && entry.castArt === true) }
  }

  // Polices déjà posées, par document (la manette, le miroir qui a le sien) : un groupe repasse par le même jeu.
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

  // NOTE 2026-12-19 (2.13.1, « je croyais que tu avais enlevé le pixel art partout ») : trois habillages, plus deux.
  //   Arcadian (base.css, chargé par c.html) tant qu'aucun jeu n'est choisi, ou pour un jeu plat sans theme ; le jeu
  //   (data-themed, paintTheme) pour un jeu plat qui déclare theme ; Rétro (retro.css à la place de base.css, data-retro)
  //   pour un petit jeu pixel une fois choisi, et seulement lui. Les deux feuilles portent les mêmes noms de variables :
  //   on échange l'une pour l'autre (media), jamais les deux à la fois, si bien qu'un jeu pixel garde l'allure d'avant.
  //   retro.css est ajouté dès l'ouverture en media « not all » : le navigateur le télécharge sans l'appliquer, et le
  //   passage au jeu pixel ne fait pas clignoter la page.
  const RETRO_CSS = '/css/retro.css'
  // NOTE 2026-12-25 : adresse à empreinte posée par deploy-pages.js, comme stamped de shell.js ; nue en local.
  const stamped = (path, doc) => {
    const table = doc.querySelector('meta[name="arcadian-empreintes"]')
    return (table && table.content.split(' ').find((u) => u.startsWith(path + '?'))) || path
  }
  // Marque du bandeau : le logo du site, même fichier que l'en-tête (chrome.js) et l'écran hôte.
  const BRAND_LOGO = '/assets/brand/logo.svg'
  function paintRetro(node, on, doc) {
    const base = doc.querySelector('link[data-look="arcadian"]')
    let retro = doc.querySelector('link[data-look="retro"]')
    if (!retro && base && base.parentNode) {
      retro = doc.createElement('link')
      Object.assign(retro, { rel: 'stylesheet', href: stamped(RETRO_CSS, doc), media: 'not all' })
      retro.setAttribute('data-look', 'retro')
      base.parentNode.insertBefore(retro, base.nextSibling)
    }
    if (retro) retro.media = on ? 'all' : 'not all'
    if (base) base.media = on ? 'not all' : 'all'
    node.toggleAttribute('data-retro', on)
    if (doc.body) doc.body.toggleAttribute('data-retro', on)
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
  // NOTE 2026-12 (2.13.1, S29, PROTOCOL §18.7) : « quoi qu'il arrive le joystick doit être natif, et on peut le
  //   remplacer par des touches si on veut ». Le joystick est la commande par défaut de TOUT jeu qui a une direction
  //   (croix, joystick, gauche/droite) ; l'autre commande est partout les boutons : les flèches d'origine d'un jeu à croix
  //   ou à gauche/droite, le losange G, D, H, B d'un jeu à joystick. DEPRECATED 2026-12 : « la croix d'un jeu à croix par
  //   défaut » et { dpad: 'stick', stick: 'keys', lr: 'stick' } (le joystick n'y était qu'un choix). Un choix « stick »
  //   gardé d'avant pour un jeu à croix redevient '' : c'est désormais le défaut.
  // NOTE 2026-12 (2.13.3, E49, demande du propriétaire) : trois commandes au choix, joystick mobile (le défaut, ''),
  //   joystick fixe au centre, boutons ; la bascule les parcourt dans l'ordre de DIR_STYLES (pad.js). Un nom et un dessin
  //   par commande : la bascule montre celle qu'on obtient en la touchant.
  const DIR_LOOKS = {
    stick: { say: 'Joystick mobile', pic: 'manette.style.joystick', icon: ['M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8z', 'M12 11v5', 'M4 20c0-2.2 3.6-4 8-4s8 1.8 8 4z'] },
    fixe: { say: 'Joystick fixe', pic: 'manette.style.fixe', icon: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z'] },
    keys: { say: 'Boutons', pic: 'manette.style.boutons', icon: ['M10 3h4v4h-4z', 'M3 10h4v4H3z', 'M17 10h4v4h-4z', 'M10 17h4v4h-4z'] },
  }
  const dirKept = (style) => (style !== 'stick' && Object.hasOwn(DIR_LOOKS, style) && padStyles().includes(style) ? style : '')
  // NOTE 2026-11 : un seul choix pour tous les jeux faisait d'un toucher de la bascule un joystick ou des boutons
  //   partout. Choix retenus par sorte de jeu : 'fixe', 'keys', ou '' (le joystick mobile).
  function readDirPicks(raw) {
    const picks = { dpad: '', stick: '', lr: '' }
    const kept = raw && typeof raw === 'object' ? raw : {}
    for (const kind of Object.keys(picks)) {
      picks[kind] = dirKept(kept[kind])
    }
    return picks
  }

  /* Avant-partie (PROTOCOL §18, SDK v1.8) : data.pre des phases lobby et over, redit par l'hôte à chaque arrivée et à
     chaque changement. N'importe quelle page peut ouvrir une salle : tout est revérifié et borné ici, comme la fiche ;
     une forme inconnue rend null et la manette garde ses écrans d'avant. */
  // v1.10 (PROTOCOL §20.7) : l'étape `camps` vient entre le mode et les réglages ; un hôte v1.9 ne la dit jamais.
  // NOTE 2026-12 (perso) : l'étape `persos` (PROTOCOL §28.11) vient entre les réglages et les mises ; un hôte 2.12.0 ne
  //   la dit jamais. Copie de PRE_STEPS de shell.js, à tenir égale (scripts/test-lot3.js compare).
  // NOTE 2026-12 (2.13) : `prereglage` (PROTOCOL §32.1) entre les équipes et les réglages ; un hôte 2.12 ne la dit jamais.
  // NOTE 2026-12 (2.13.1, S9, S14, PROTOCOL §43) : `terrain` entre les équipes et les règles, puis les Mises AVANT les
  //   Persos (le perso en dernier, Z43). `prereglage` reste dans la table pour un écran 2.13.0 gardé en cache, mais aucun
  //   écran 2.13.1 ne la dit plus (stepWanted('prereglage') toujours faux : préréglages DEPRECATED 2026-12).
  // NOTE 2026-12 (2.13.1, S38, S38 bis, PROTOCOL §54, s31-interfaces §8.1) : la table des treize étapes, celle de
  //   PAGES.STEPS du noyau (recopiée pour un noyau d'avant gardé en cache) : les pages Rythme, Mort et Départ
  //   entrent, Persos passe AVANT Mises (« Mises avant Persos » DEPRECATED 2026-12) ; prereglage et pret restent pour un
  //   écran gardé en cache, jamais jouées (S14, S41).
  // NOTE 2026-12 (S90, S97) : Persos avant Stats (depart), comme PAGES.STEPS du noyau ; « Départ avant Persos » DEPRECATED.
  // NOTE 2026-12-25 (D-458) : `objectif` ne tient plus ici que son rang, pour rester égale à la table du noyau et du relais
  //   que lisent les manettes d'avant ; DEPRECATED 2026-12, jamais jouée, refusée par readPre.
  const PRE_STEPS = ['accueil', 'mode', 'camps', 'objectif', 'rythme', 'terrain', 'prereglage', 'reglages', 'mort', 'persos', 'depart', 'mises', 'pret']
  // Étapes faites des pages d'options du jeu (champ page d'une option, data.pre.plan) : rangées en lignes de tuiles.
  const PAGE_STEPS = ['rythme', 'terrain', 'reglages', 'mort', 'depart']
  const PLAN_LABEL_MAX = 40
  // Mêmes noms d'étape que le bandeau de l'écran (STEP_LABELS de shell.js, PROTOCOL §23.1). NOTE 2026-12 (v1.14,
  //   backlog n° 49 et §23.3) : « Mode » comme l'écran, et « Équipes » : le mot « Camp » quitte toute l'interface ; l'étape
  //   garde son identifiant `camps`. NOTE 2026-12 (2.13.1, S9) : `reglages` se dit « Règles » (« Réglages » DEPRECATED
  //   2026-12), dans l'ordre de STEP_LABELS de shell.js, que test-lot3 compare en JSON.
  // NOTE 2026-12 (2.13.1, S38) : les pages ont leur nom par défaut (PAGES.LABELS du noyau) ; le libellé du plan de
  //   l'écran (« Bombes et mort ») le remplace quand il vient (stepName). S41 : « Prêts ? »
  //   n'est plus jamais joué (DEPRECATED 2026-12) ; son nom suit celui de l'écran, « Lancer » (parité S39, test-lot3).
  // NOTE 2026-12 (S87, S99) : un mot par étape, « Règles » pour mort et « Stats » pour depart (PAGES.STEP_LABELS).
  const PRE_STEP_NAMES = { accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', objectif: 'Objectif', rythme: 'Rythme', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles', mort: 'Règles', depart: 'Stats', persos: 'Skins', mises: 'Paris', pret: 'Lancer' }
  // NOTE 2026-12 (BILAN-POSE point 3) : le noyau tient la seule table (PAGES.STEPS, PAGES.STEP_LABELS) ; les littéraux
  //   ci-dessus ne servent que de repli pour un noyau d'avant gardé en cache, et restent égaux à lui (test-lot3).
  ;(function kernelSteps() {
    const P = (globalThis.ArcadianKernel || {}).PAGES
    if (P && Array.isArray(P.STEPS) && P.STEPS.length) PRE_STEPS.splice(0, PRE_STEPS.length, ...P.STEPS)
    if (P && P.STEP_LABELS && typeof P.STEP_LABELS === 'object') Object.assign(PRE_STEP_NAMES, P.STEP_LABELS)
  })()
  // 2.11.3 (audit 8 et 10) : « Suivant : Équipes » et « ‹ Mode » disent où mènent les boutons du chef, qui font avancer
  // ou reculer toute la salle ; des mots courts, pour tenir sur la rangée du bas à 390 px.
  // NOTE 2026-12 (2.13.1, S33) : l'étape Mises se dit « Paris » (pari ouvert par n'importe qui) ; son id reste mises.
  const PRE_STEP_SHORT = { accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', rythme: 'Rythme', terrain: 'Terrain', prereglage: 'Préréglage', reglages: 'Règles', mort: 'Règles', depart: 'Stats', mises: 'Paris', persos: 'Skins', pret: 'Lancer' }
  // v1.14 (§23.1, §23.3) : forme de chaque équipe, toujours avec sa couleur (B6) : rond pour l'équipe 1, losange pour
  //   l'équipe 2. Copie de TEAM_MARKS de shell.js, à tenir égale (scripts/test-lot3.js compare).
  const TEAM_MARKS = ['●', '◆']
  /* v1.14 (§23.6) : explications du SDK pour ses propres éléments (pastille « ? », appui long). Copie de SDK_TIPS de
     shell.js, mêmes clés et mêmes textes (scripts/test-lot3.js compare) ; {…} est remplacé par la manette. */
  const SDK_TIPS = {
    // NOTE 2026-12 (2.13, A.md n° 124) : copie à l'identique de SDK_TIPS de shell.js (textes du lot S7 : « hôte »,
    //   or commun), que test-lot3 compare ; une retouche se fait dans les deux fichiers dans la même passe.
    'step:accueil': 'Accueil : chacun rejoint la partie avec son téléphone.',
    'step:mode': 'Mode : la façon de jouer, choisie par l’hôte.',
    'step:camps': 'Équipes : chacun pour soi, ou deux équipes ; chacun choisit la sienne.',
    'step:prereglage': 'Préréglage : une partie toute prête, à jouer telle quelle ou à ajuster.',
    // NOTE 2026-12 (2.13.1, S9) : textes de terrain et de reglages, copies égales de SDK_TIPS de shell.js.
    'step:terrain': 'Terrain : son plan et ce qu’on y trouve, choisis par l’hôte.',
    'step:reglages': "Règles : comment se joue la partie. Un point marque ce qui diffère du réglage d'origine.",
    'step:mises': "Paris : propose, suis, monte ou passe. La cagnotte va au parieur le mieux placé, ou à l'équipe gagnante.",
    'step:pret': 'Prêts ? : le récapitulatif ; l’hôte lance la partie.',
    'step:done': 'Étape faite : touche pour y revenir.',
    chef: 'Hôte : il règle la partie depuis son téléphone et peut céder ce rôle depuis la vue « Joueurs ».',
    // NOTE 2026-12 (2.13, Z19) : « Perso » ne nomme plus des réglages (c'est l'étape des personnages).
    preset: "Préréglage : pose plusieurs réglages d'un coup ; « modifié » dès qu'un réglage s'en écarte.",
    mesure: 'Sur mesure : tes derniers réglages faits à la main, à ajuster ensuite.',
    // NOTE 2026-12 (2.13.1, S33) : le pari ouvert à tous, comme SDK_TIPS.bet de l'écran ; la mise commune est DEPRECATED.
    bet: 'Pari : un joueur ouvre une somme, les autres suivent ou se couchent.',
    'pot:gagnant': 'La cagnotte va au miseur le mieux placé, entière. Ex aequo : ils se la partagent.',
    'pot:camps': "L'équipe gagnante se partage la cagnotte, à parts égales entre ses miseurs.",
    // NOTE 2026-12 (or commun, §41) : copie égale de SDK_TIPS.gold de la manette (§23.1) ; l'or vaut pour tous les jeux.
    // NOTE 2026-12 (2.13.2, PROTOCOL §61.7) : copies égales de SDK_TIPS de l'écran ; « gardé avec ton compte Google »,
    //   « avec ce compte Google » et « Invité : sans compte Google, rien n'est gardé… » DEPRECATED 2026-12.
    gold: 'Or : un seul solde pour tous les jeux. Il se trouve en jouant et sert aux Skins et aux paris.',
    grade: 'Grade : battre plus haut que toi rapporte beaucoup, perdre contre plus bas coûte beaucoup ; l’inverse, un peu.',
    wl: 'Victoires et défaites dans ce jeu, avec ce compte.',
    guest: 'Invité : ce téléphone ne garde ni or ni grade (stockage refusé ou serveur injoignable).',
    bot: 'IA de niveau {n} : de 1, débutant, à 5, expert.',
    'lat:good': 'Bon lien : {ms} ms aller-retour{via}.',
    'lat:fair': 'Lien moyen : {ms} ms aller-retour{via}.',
    'lat:poor': 'Lien lent : {ms} ms aller-retour{via} ; rapproche-toi du Wi-Fi.',
    away: 'A quitté la page : téléphone en veille ou sur une autre application.',
    screen: 'Écran distant : ce joueur suit la partie sur un autre écran.',
    // NOTE 2026-12 (perso) : clé `persos` du §28.11, en dernier pour que la fusion avec lot-2.12.1 ne bute pas au milieu.
    persos: 'Chacun choisit son Skin sur son téléphone, puis sa couleur. Jamais deux fois le même Skin de la même couleur. D’autres Skins se débloquent sur ton compte, une fois pour tous les jeux.',
    // NOTE 2026-12 (S90, S92) : étapes Règles et Stats (copie de shell.js).
    'step:mort': 'Règles : la partie à gauche, la mort à droite.',
    'step:depart': 'Stats : les stats de départ, pour tous ou pour certains.',
  }
  // NOTE 2026-12 (BILAN-POSE point 3) : la table du noyau, s'il en donne une, prime, comme à l'écran.
  if (globalThis.ArcadianKernel && globalThis.ArcadianKernel.SDK_TIPS && typeof globalThis.ArcadianKernel.SDK_TIPS === 'object') Object.assign(SDK_TIPS, globalThis.ArcadianKernel.SDK_TIPS)
  // Clé d'option, la même partout (règle J1 du noyau, relais, hôte) : `botLevel` en est une.
  const PRE_KEY = /^[a-z][a-zA-Z0-9]{0,15}$/
  const PRE_PID = /^\d{1,3}$/
  // Formes de `pick` (§18) : seize options au plus, texte de 24 caractères au plus. L'hôte borne un libellé d'option à
  // 40 caractères et une liste de choix à 32 (preOptDefs de shell.js).
  // v1.14 (PROTOCOL 25) : seize options du jeu, plus la rapidité que le SDK ajoute à un jeu qui déclare pace.
  const PRE_OPTS_MAX = 17
  const PRE_TEXT_MAX = 24
  const PRE_LABEL_MAX = 40
  // But d'un mode (howto.aim) : la borne HOWTO.AIM du noyau.
  const AIM_TEXT_MAX = 60
  const PRE_CHOICES_MAX = 32
  const PRE_VARIANTS_MAX = 8
  const PRE_NUM_MAX = 1e9
  // NOTE 2026-11 (contre-relecture 9, n° 2) : bet.count fixe le nombre de lignes de rankLines ; borné à 1e9, un hôte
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
  // NOTE 2026-12 (2.13, J7) : jusqu'à 10 préréglages par mode, en cartes (SPEC §28.2).
  const PRESETS_COUNT = [2, 10]  // copie de PRESETS.COUNT du noyau (4 avant)
  // PROTOCOL §32.2 : trois pastilles de 20 caractères au plus par carte, raison d'une carte grisée de 40.
  const PRESET_CHIPS = 3
  const PRESET_CHIP_MAX = 20
  const PRESET_WHY_MAX = 40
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
  // NOTE 2026-12 (2.13, D-08) : −1 et +1, comme BET_STEPS de l'écran (lot S3a) ; la liste de visée (aimTargets) doit
  // rester égale à la sienne. Le relais admet toujours `pick bet` de −100 à 100 pour les manettes d'avant.
  const PRE_BET_STEPS = [-1, 1]
  // v1.16 (SPEC §27.3, V13) : grades de 1 à max, max de 2 à 10 ; copie de la borne du noyau, que la manette relit ici.
  const GRADES_MAX_RANGE = [2, 10]
  // v1.16 (PROTOCOL §31.6) : jetons qui montent vers la cagnotte quand quelqu'un mise, retirés après le vol.
  const BET_TOKENS = 3
  const BET_FLY_MS = 550
  const BET_TOKEN_LIFE_MS = 700
  const BET_LIT_MS = 200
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
  // NOTE 2026-12 (2.13.1, S39) : libellés de ROT_RULES de shell.js, pour les tuiles de la règle du banc au téléphone.
  const ROT_WORDS = { arrivee: 'Ordre d’arrivée', perdant: 'Le perdant sort', gagnant: 'Le gagnant sort' }
  const EMOTE_NAMES = ['Rire', 'Bravo', 'Surprise', 'Défi']
  const EMOTE_SVG = '/sdk/host/emotes.svg#e'
  const EMOTE_GAP_MS = 3000
  const AIM_GAP_MS = 100
  const AIM_MAX = 63
  const REPLAY_LABEL_MAX = 16
  // Choix que chacun fait pour lui-même : ils survivent à un changement de chef (dropChefPicks).
  // NOTE 2026-12 (perso) : `cast`, le perso qu'on prend pour soi (§28.6), en fait partie.
  // NOTE 2026-12 (2.13.1, S33, PROTOCOL §52) : `betOpen`, le pari qu'un joueur ouvre pour lui-même, aussi.
  const PERSONAL_PICKS = ['follow', 'emote', 'skip', 'cast', 'betOpen']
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
    // NOTE 2026-12 (2.13.2, VAGUE-2 §22, PROTOCOL §59.2) : « Modifier les options » en dernier, pour que les rangs de
    //   rejouer et salon restent ceux d'un écran d'avant ; ['rejouer', 'salon'] seul : DEPRECATED 2026-12.
    if (podium && pre.step !== BILAN) return ['rejouer', 'salon', 'options']
    switch (pre.step) {
      case 'accueil': return ['suivant']
      // NOTE 2026-12 (intégrateur) : fitPre de l'écran peut retirer variants ou optDefs d'une phase trop lourde ; une
      // liste absente vaut une liste vide, comme dans la copie de shell.js, au lieu de lever dans le gestionnaire.
      case 'mode': return (pre.variants || []).map((v) => 'mode:' + v.id)
      // v1.14 (§23.1) : « Chacun pour soi », « Équipes », puis en équipes les places dans l'ordre de l'hôte.
      //   Un hôte 2.11 ne dit pas `teams` : sa liste d'avant (tailles) reste la bonne.
      case 'camps':
        if (pre.camps && pre.camps.teams !== undefined) {
          return ['camps:0', 'camps:1'].concat(pre.camps.teams ? pre.camps.order.map((id) => 'seat:' + id) : [])
        }
        return ['camps:0'].concat(pre.camps ? pre.camps.sizes.map((t) => 'camps:' + t) : [])
      // NOTE 2026-12 (2.13, §32.4) : les cartes du préréglage, puis « Sur mesure » ; aux Réglages, plus de tuile
      //   « Préréglage », sauf face à un hôte 2.12 qui envoie encore sa liste à cette étape.
      case 'prereglage': return (pre.preset && pre.preset.list ? pre.preset.list.map((q) => 'preset:' + q.id) : []).concat(['mesure'])
      // NOTE 2026-12 (2.13.1, S38) : les étapes de pages visent comme les Règles, une cible par option (case d'un set).
      case 'rythme': case 'mort': case 'depart':
      case 'terrain':
      // NOTE 2026-12 (2.13.1, S9, S16, PROTOCOL §43) : copie exacte de aimTargets de shell.js. Au Terrain, une cible par
      //   valeur de la disposition (lay:<valeur>), puis les éléments ; partout, une cible par case d'un set
      //   (opt:<clé>=<case>). La tuile « Préréglage » des Règles a disparu (DEPRECATED 2026-12). Les cases se lisent en
      //   chaîne (data.pre brute de l'écran) ou en { v } (forme lue par readOptDef).
      case 'reglages': return (pre.optDefs || []).flatMap((d) => {
        const v = (c) => (c && typeof c === 'object' ? c.v : c)
        if (pre.step === 'terrain' && pre.terrain && d.key === pre.terrain.layout) {
          const vals = d.type === 'range' ? rangeVals(d) : (d.choices || []).map(v)
          return vals.map((x) => 'lay:' + x)
        }
        return d.type === 'set' ? (d.choices || []).map((c) => 'opt:' + d.key + '=' + v(c)) : ['opt:' + d.key]
      })
      // NOTE 2026-12 (perso, §28.11) : aucune cible, le chef ne choisit le perso de personne.
      case 'persos': return []
      case 'mises': return PRE_BET_STEPS.map((d) => 'bet:' + d)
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
  // NOTE 2026-12 (2.13.2, demande du 2026-12-21, SPEC §49.1) : crans d'une plage, de step en step (1 sans step, la
  //   plage d'avant) ; copie de rangeValues du noyau, que la manette ne charge pas forcément.
  const rangeStepOf = (d) => (d && Number.isInteger(d.step) && d.step > 1 ? d.step : 1)
  // NOTE 2026-12 (2.13.2, oubli n° 1 de l'inventaire §16-30) : c.html charge le noyau avant la manette ; s'il est là, sa
  //   fonction fait foi (une seule pour tout le SDK), la copie ne sert qu'à une manette sans noyau (test-turns la compare).
  const kernelRange = (name) => { const K = globalThis.ArcadianKernel; return K && typeof K[name] === 'function' ? K[name] : null }
  const rangeVals = (d) => (kernelRange('rangeValues') ? kernelRange('rangeValues')(d)
    : Array.from({ length: Math.max(0, Math.floor((d.max - d.min) / rangeStepOf(d)) + 1) }, (_, i) => d.min + i * rangeStepOf(d)))
  // Valeur reçue hors du pas (un 7 du Chrono d'avant) : au cran le plus proche, à égalité vers le haut, comme le noyau.
  const rangeNear = (d, v) => (kernelRange('rangeSnap') ? kernelRange('rangeSnap')(d, v)
    : Math.min(d.max, d.min + rangeStepOf(d) * Math.floor((v - d.min) / rangeStepOf(d) + 0.5)))

  // Définition d'une option, bornée comme `pick` opt l'acceptera ; une couleur sans liste se lit seulement.
  function readOptDef(raw) {
    if (!raw || typeof raw !== 'object' || !PRE_KEY.test(String(raw.key)) || !PRE_OPT_TYPES.includes(raw.type)) return null
    const def = { key: String(raw.key), type: raw.type, label: preText(raw.label, PRE_LABEL_MAX) || String(raw.key) }
    if (def.type === 'range') {
      if (!preInt(raw.min, -PRE_NUM_MAX, PRE_NUM_MAX) || !preInt(raw.max, raw.min, PRE_NUM_MAX)) return null
      Object.assign(def, { min: raw.min, max: raw.max })
      // 2.13.2 (SPEC §49.1) : un pas qui ne tombe pas juste sur max se lit comme une plage d'avant (pas de 1).
      if (preInt(raw.step, 2, PRE_NUM_MAX) && (raw.max - raw.min) % raw.step === 0) def.step = raw.step
      // 2.13.3 (E15, PROTOCOL §66.2) : niveau de départ, et ses repères tirés par l'écran ({ boss: [18], camp: [7, 13] }).
      if (raw.stage === 1) def.stage = true
      def.marks = readMarks(raw.marks)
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
      // NOTE 2026-12 (2.13.1, S58, S66, S70 ; s31-interfaces §8.19) : une case peut avoir de 2 à 8 crans (steps du
      //   noyau) ; la case passe d'un cran au suivant, puis s'éteint. Un cran mal formé fait d'elle une case simple.
      def.steps = readSteps(raw.steps, list)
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
    // NOTE 2026-12 (2.13.1, S38, PROTOCOL §54) : page de l'option (id du catalogue PAGES), '' chez un écran d'avant.
    def.page = PAGE_STEPS.includes(raw.page) ? raw.page : ''
    def.hint = preText(raw.hint, PRE_HINT_MAX)
    // v1.14 (§23.6) : explication de la valeur choisie (hints du jeu), absente sans texte ; la table entière ne voyage pas.
    def.vh = preText(raw.vh, PRE_HINT_MAX)
    def.modes = Array.isArray(raw.modes)
      ? raw.modes.slice(0, PRE_VARIANTS_MAX).filter((id) => typeof id === 'string' && VARIANT_ID.test(id)) : null
    if (def.modes && !def.modes.length) def.modes = null
    // NOTE 2026-12 (2.13.1, S65 bis) : statistique de départ (STATS du noyau) : sépare « Rythme de la partie » et « Au
    //   départ, pour chacun » sur la page Départ. S74 : condition d'affichage when { option: [valeurs] }.
    def.stat = typeof raw.stat === 'string' && /^[a-z][a-z0-9]{1,15}$/.test(raw.stat) ? raw.stat : ''
    // 2.13.3 (Z68) : picto d'une statistique propre au jeu, un sens commun ou une clé d'art.
    def.sp = typeof raw.sp === 'string' && /^[a-z][a-zA-Z0-9:=-]{1,40}$/.test(raw.sp) ? raw.sp : ''
    def.when = readWhen(raw.when)
    // 2.13.2 (R2, PROTOCOL §62.2) : une condition par valeur, null chez un écran d'avant (il ne l'envoie pas).
    def.whenValues = readWhenValues(raw.whenValues)
    def.labels = {}
    if (raw.labels && typeof raw.labels === 'object' && !Array.isArray(raw.labels)) {
      // Un set à crans nomme aussi chaque cran (« passages:autour ») : la table est plus longue.
      for (const k of Object.keys(raw.labels).slice(0, def.steps ? PRE_CHOICES_MAX * 2 : PRE_CHOICES_MAX + 2)) {
        const text = k.length <= PRE_TEXT_MAX ? preText(raw.labels[k], PRE_VALUE_LABEL_MAX) : ''
        if (text) def.labels[k] = text
      }
    }
    // Valeur par défaut, si l'hôte la dit : la tuile d'un réglage changé se distingue (data-changed). Celle d'un `set`
    // se compare en masque, qu'elle vienne en masque ou en liste de cases.
    const dflt = def.type === 'set' && def.steps ? stepValue(def, raw.default)
      : def.type === 'set' && Array.isArray(raw.default) ? maskOf(def, raw.default) : raw.default
    // NOTE 2026-12 (2.13.2, revue de l'oubli n° 1) : le défaut d'une plage est ramené au cran comme la valeur reçue
    //   (preValue) ; gardé brut, un défaut hors du pas (7) face à la valeur ramenée (8) marquait la tuile « changée ».
    if (own(raw, 'default') && preValue(def, dflt) !== undefined) def.def = def.type === 'range' ? preValue(def, dflt) : dflt
    // v1.10 (J6, §20.4) : effectifs justes de chaque valeur, et valeurs grisées faute d'effectif juste.
    if (def.type === 'choice' || def.type === 'range') {
      def.fair = readFair(raw.fair)
      def.off = Array.isArray(raw.off) ? new Set(raw.off.slice(0, FAIR_KEYS_MAX)
        .filter((v) => (typeof v === 'string' && v.length <= PRE_TEXT_MAX) || Number.isInteger(v)).map(String)) : new Set()
      // TR-07 (D-465) : why { valeur: raison }, une valeur sans effet à cet effectif (« À partir de 4 joueurs »).
      def.why = raw.why && typeof raw.why === 'object' && !Array.isArray(raw.why)
        ? Object.fromEntries(Object.entries(raw.why).slice(0, FAIR_KEYS_MAX).map(([v, t]) => [v, preText(t, PRESET_WHY_MAX)]).filter(([, t]) => t)) : {}
    }
    return def
  }

  // Repères d'une grille de niveaux, { valeur: nom } ; un nom que ce noyau ne sait pas dessiner est ignoré.
  function readMarks(raw) {
    const out = {}
    const lim = (globalThis.ArcadianKernel || {}).STAGE_MARKS
    if (!lim || !raw || typeof raw !== 'object' || Array.isArray(raw)) return out
    for (const name of lim.NAMES.slice().reverse()) {
      if (Array.isArray(raw[name])) for (const v of raw[name].slice(0, lim.AT)) if (Number.isInteger(v)) out[v] = name
    }
    return out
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

  /* NOTE 2026-12 (2.13.1, S58, S66, S70 ; s31-interfaces §8.19) : set à crans. Le noyau écrit sa valeur en liste de
     « case » ou « case:cran » ; l'écran peut la redire en liste, en chaîne « a:x,b » ou en masque (premier cran). La
     manette la tient en une chaîne de crans par case, « 4,1,0 » (0 éteinte, n le n-ième cran) : une chaîne se compare
     par valeur, ce dont wanted() a besoin pour lâcher la valeur touchée dès que l'écran la redit. */
  const STEP_ID = /^[a-z][a-z0-9-]{0,15}$/
  const STEPS_MAX = 8
  function readSteps(raw, list) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const out = {}
    for (const c of list) {
      const l = raw[c]
      if (l === undefined) continue
      if (!Array.isArray(l) || l.length < 2 || l.length > STEPS_MAX || !l.every((x) => typeof x === 'string' && STEP_ID.test(x))
        || new Set(l).size !== l.length) continue
      out[c] = l.slice()
    }
    return Object.keys(out).length ? out : null
  }
  // Nombre de crans d'une case : 1 pour une case simple.
  const stepCount = (def, c) => (def.steps && def.steps[c] ? def.steps[c].length : 1)
  // Valeur reçue (liste, chaîne, masque) → « 4,1,0 », ou undefined si elle ne va pas avec la définition.
  function stepValue(def, v) {
    const lv = def.choices.map(() => 0)
    const put1 = (item) => {
      const s = String(item)
      const cut = s.indexOf(':')
      const c = cut < 0 ? s : s.slice(0, cut)
      const i = def.choices.findIndex((x) => x.v === c)
      if (i < 0 || lv[i]) return false
      const k = cut < 0 ? 1 : (def.steps && def.steps[c] ? def.steps[c].indexOf(s.slice(cut + 1)) + 1 : 0)
      if (k < 1) return false
      lv[i] = k
      return true
    }
    if (Number.isInteger(v)) {
      if (!preInt(v, 0, (1 << def.choices.length) - 1)) return undefined
      def.choices.forEach((_, i) => { if (v & (1 << i)) lv[i] = 1 })
    } else if (typeof v === 'string' && /^\d(,\d)*$/.test(v)) {
      const n = v.split(',').map(Number)
      if (n.length !== lv.length || n.some((k, i) => k > stepCount(def, def.choices[i].v))) return undefined
      n.forEach((k, i) => { lv[i] = k })
    } else {
      const list = Array.isArray(v) ? v : typeof v === 'string' ? (v ? v.split(',') : []) : null
      if (!list || list.length > def.choices.length || !list.every(put1)) return undefined
    }
    const on = lv.filter(Boolean).length
    return on >= def.min && on <= def.max ? lv.join(',') : undefined
  }
  // Crans d'une valeur tenue (chaîne « 4,1,0 », ou masque d'un set simple) : un entier par case.
  function levelsOf(def, v) {
    if (typeof v === 'string' && /^\d(,\d)*$/.test(v)) return v.split(',').map(Number)
    return def.choices.map((_, i) => (Number.isInteger(v) && v & (1 << i) ? 1 : 0))
  }
  // S74 : when { option: [valeurs] } ; quatre options au plus, valeurs en chaînes (un oui/non s'écrit 'true' ou 'false').
  function readWhen(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const out = {}
    for (const k of Object.keys(raw).slice(0, 4)) {
      const l = Array.isArray(raw[k]) ? raw[k] : [raw[k]]
      if (!PRE_KEY.test(k)) continue
      const vals = l.slice(0, PRE_CHOICES_MAX).filter((x) => ['string', 'number', 'boolean'].includes(typeof x)).map(String)
      if (vals.length) out[k] = vals
    }
    return Object.keys(out).length ? out : null
  }
  // 2.13.2 (R2, PROTOCOL §62.2) : whenValues { valeur: when }, quatre valeurs au plus, chacune lue comme readWhen.
  function readWhenValues(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const out = {}
    for (const v of Object.keys(raw).slice(0, 4)) {
      const w = v.length <= PRE_TEXT_MAX ? readWhen(raw[v]) : null
      if (w) out[v] = w
    }
    return Object.keys(out).length ? out : null
  }

  // Valeur d'une option, gardée seulement si elle va avec sa définition.
  function preValue(def, v) {
    if (def.type === 'range') return preInt(v, def.min, def.max) ? rangeNear(def, v) : undefined
    if (def.type === 'toggle') return typeof v === 'boolean' ? v : undefined
    if (def.type === 'text') return typeof v === 'string' && v.length <= def.max ? v : undefined
    // v1.10 : masque entier dont les bits restent dans les cases et dont le compte tient entre min et max.
    if (def.type === 'set' && def.steps) return stepValue(def, v)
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
  // liste hors de 2 à 10 préréglages valides (PRESETS_COUNT, D-17) rend null : la rangée ne paraît pas.
  // NOTE 2026-12 (2.13, PROTOCOL §32.2) : deux formes. À l'étape `prereglage`, { cur, base, list } avec pastilles, image
  //   et raison d'une carte grisée ; aux autres étapes, { cur, base, label, changed } sans liste (ligne de base).
  function readPreset(raw) {
    if (!raw || typeof raw !== 'object') return null
    const okId = (v) => typeof v === 'string' && VARIANT_ID.test(v)
    if (!Array.isArray(raw.list)) {
      const label = preText(raw.label, PRESET_LABEL[1] + 10)
      if (!label) return null
      return { cur: okId(raw.cur) ? raw.cur : null, base: okId(raw.base) ? raw.base : null, label,
        changed: preInt(raw.changed, 0, PRE_OPTS_MAX) ? raw.changed : 0, play: raw.play === true }
    }
    const list = []
    for (const p of raw.list.slice(0, PRESETS_COUNT[1])) {
      const id = p && typeof p === 'object' ? String(p.id) : ''
      const label = VARIANT_ID.test(id) ? preText(p.label, PRESET_LABEL[1]) : ''
      if (Array.from(label).length < PRESET_LABEL[0] || list.some((q) => q.id === id || q.label === label)) continue
      const chips = Array.isArray(p.chips) ? p.chips.slice(0, PRESET_CHIPS).map((c) => preText(c, PRESET_CHIP_MAX)).filter(Boolean) : []
      const art = typeof p.art === 'string' && ART_KEY.test(p.art) ? p.art : ''
      list.push({ id, label, hint: preText(p.hint, PRE_HINT_MAX), off: p.off === true, chips, art,
        why: p.off === true ? preText(p.why, PRESET_WHY_MAX) : '' })
    }
    if (list.length < PRESETS_COUNT[0]) return null
    const base = list.some((q) => q.id === raw.base) ? raw.base : null
    return { cur: list.some((q) => q.id === raw.cur) ? raw.cur : null, base, list }
  }

  // v1.10 (P10, §20.7) : { sizes, t, off, order, side, names, colors } ; names et colors sont lus s'ils existent
  // (interfaces.md), sinon la pastille dit « Toi » ou « Joueur n ». Une forme fausse rend null : pas d'étape Camps.
  function readCamps(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sizes)) return null
    const sizes = raw.sizes.slice(0, SIDE_SIZES.length)
    if (!sizes.length || !sizes.every((t, i) => SIDE_SIZES.includes(t) && (i === 0 || t > sizes[i - 1]))) return null
    // 2.14.0 (D-419) : effectif de la plus grande équipe, 7 au plus (1 contre 7).
    const t = preInt(raw.t, 0, CAMP_SEATS_MAX - 1) ? raw.t : 0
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
    const faces = {}
    const read = (obj) => (obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {})
    for (const pid of order) {
      const k = String(pid)
      if (own(read(raw.side), k) && (raw.side[k] === 0 || raw.side[k] === 1)) side[k] = raw.side[k]
      const name = own(read(raw.names), k) ? preText(raw.names[k], NAME_MAX) : ''
      if (name) names[k] = name
      const hex = own(read(raw.colors), k) ? raw.colors[k] : ''
      if (typeof hex === 'string' && HEX_COLOR.test(hex)) colors[k] = hex.toLowerCase()
      // 2.14.1 (D-438, §93.1) : le Skin que l'écran montre à cette place ; absent d'un écran d'avant.
      const face = own(read(raw.faces), k) ? facePair(raw.faces[k]) : null
      if (face !== null) faces[k] = face
    }
    const camps = { sizes, t, off, order, side, names, colors, faces }
    // v1.14 (§23.3) : chacun pour soi ou équipes, plafond d'une équipe, et les raisons écrites par l'hôte
    //   (textes de 80 caractères, montrés tels quels). `teams` absent = hôte 2.11 : l'écran des tailles reste.
    if (typeof raw.teams === 'boolean') {
      Object.assign(camps, { teams: raw.teams, max: preInt(raw.max, 0, CAMP_SEATS_MAX - 1) ? raw.max : 0,
        no: preText(raw.no, CAMP_WHY_MAX) || null, why: preText(raw.why, CAMP_WHY_MAX) || null, gap: preText(raw.gap, CAMP_WHY_MAX) || null })
    }
    return camps
  }

  /* v1.15, perso (PROTOCOL §28.5, §28.12) : data.pre.cast, et data.cast des phases de manche. Une paire s'écrit c × 8 + s
     (0 à 63) : c rang de la couleur dans theme.players, s rang du perso. Une forme fausse, ou deux entrées sur la
     même paire, rendent null : la manette garde alors ses écrans d'avant (couleur de joined), jamais un choix de perso faux.
     NOTE 2026-12 (2.14.0, E52, PROTOCOL §87) : jeu à Skins : couleur × 32 + rang (0 à 319), 10 couleurs et des Skins dont
     les noms et les images viennent d'ArcadianSkins, seule source ; l'écran ne redit que qui tient quoi. Le pas
     vit dans le cast relu (stride) : castS et castC sont les seuls à découper une paire. */
  const CAST_COLORS = 8
  const CAST_SHAPES = [2, 8]
  const CAST_STRIDE = 8
  const castS = (c, v) => v % c.stride
  const castC = (c, v) => Math.floor(v / c.stride)
  // La bibliothèque, ou null : page gardée en cache d'avant la 2.14, où l'étape ne se montre pas plutôt que de mentir.
  function skinLib() {
    const L = globalThis.ArcadianSkins
    return L && Array.isArray(L.LIST) && L.LIST.length > 1 && Array.isArray(L.COLORS) && L.COLORS.length > 1 && L.STRIDE > 0 ? L : null
  }
  // Image d'un Skin à une couleur (web/assets/skins) ; pose : 'joie', 'triste' ou rien.
  function skinUrl(s, c, pose) {
    const L = skinLib()
    return L && L.LIST[s] && L.COLORS[c] ? '/assets/skins/' + L.LIST[s].id + '-' + c + (pose ? '-' + pose : '') + '.png' : ''
  }
  // D-404 (§87.9) : une paire venue du réseau, ou null si elle ne nomme aucun Skin connu de cette page.
  function facePair(v) {
    const L = skinLib()
    return L && Number.isInteger(v) && v >= 0 && L.LIST[v % L.STRIDE] && L.COLORS[Math.floor(v / L.STRIDE)] ? v : null
  }
  const faceUrl = (v, pose) => { const L = skinLib(); return L && v !== null ? skinUrl(v % L.STRIDE, Math.floor(v / L.STRIDE), pose) : '' }
  // Toute entrée du salon qui a une paire : 8 places de la manche qui vient, le banc, le siège local et ses robots.
  const CAST_PICKS_MAX = 17
  const CAST_NAME_MAX = 12
  const CAST_SHAPE_MAX = 16
  function readCast(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const skins = raw.skins === true
    const L = skins ? skinLib() : null
    if (skins && !L) return null
    const table = L && raw.safe === true && Array.isArray(L.SAFE) && L.SAFE.length === L.COLORS.length ? L.SAFE : null
    const lib = L && {
      colors: L.COLORS.map((x, i) => String(table ? table[i] : x.a)),
      names: L.COLORS.map((x, i) => (table && Array.isArray(L.SAFE_NAMES) && L.SAFE_NAMES[i]) || x.label),
      shapes: L.LIST.map((x) => x.label),
    }
    // Ce que l'écran redit passe devant (table des couleurs du moment) s'il a la taille de la bibliothèque.
    const { colors, names, shapes } = lib ? {
      colors: Array.isArray(raw.colors) && raw.colors.length === lib.colors.length ? raw.colors : lib.colors,
      names: Array.isArray(raw.names) && raw.names.length === lib.names.length ? raw.names : lib.names, shapes: lib.shapes,
    } : raw
    const nColors = lib ? lib.colors.length : CAST_COLORS
    const stride = L ? L.STRIDE : CAST_STRIDE
    if (!Array.isArray(colors) || colors.length !== nColors || !colors.every((c) => typeof c === 'string' && HEX_COLOR.test(c))) return null
    if (!Array.isArray(names) || names.length !== nColors) return null
    if (!Array.isArray(shapes) || shapes.length < CAST_SHAPES[0] || (!lib && shapes.length > CAST_SHAPES[1])) return null
    const cast = { skins, stride, pairs: nColors * stride, open: raw.open === true, colors: colors.map((c) => c.toLowerCase()), names: names.map((t) => preText(t, CAST_NAME_MAX)),
      shapes: shapes.map((t) => preText(t, CAST_SHAPE_MAX)), pick: {}, auto: [] }
    if (cast.names.some((t) => !t) || cast.shapes.some((t) => !t)) return null
    const pick = raw.pick === undefined ? {} : raw.pick
    if (!pick || typeof pick !== 'object' || Array.isArray(pick) || Object.keys(pick).length > CAST_PICKS_MAX) return null
    const taken = new Set()
    for (const k of Object.keys(pick)) {
      const v = pick[k]
      if (!(PRE_PID.test(k) || CAMP_SEAT_ID.test(k)) || !preInt(v, 0, cast.pairs - 1) || castS(cast, v) >= cast.shapes.length || taken.has(v)) return null
      taken.add(v)
      cast.pick[k] = v
    }
    for (const k of Array.isArray(raw.auto) ? raw.auto.slice(0, CAST_PICKS_MAX) : []) {
      const key = typeof k === 'string' || Number.isInteger(k) ? String(k) : ''
      if (own(cast.pick, key) && !cast.auto.includes(key)) cast.auto.push(key)
    }
    return cast
  }

  /* NOTE 2026-12 (2.13.1, S9, PROTOCOL §43) : data.pre.terrain = { layout, parts } du mode choisi (terrainOf du noyau),
     redit par l'écran à toute étape d'un jeu qui déclare `terrain`. `layout` nomme l'option de la disposition (et son
     dessin `terrain:<layout>`), `parts` les options des éléments, six au plus. Une forme fausse rend null : la manette
     n'a pas d'étape Terrain et montre toutes les options aux Règles, comme pour un jeu sans terrain. */
  // NOTE 2026-12 (2.13.3) : huit, et une disposition à tiret, comme le noyau (TERRAIN) ; « ile-haute » ou une septième pièce
  //   faisaient perdre au téléphone l'étape Terrain, ou la pièce, sans un mot.
  const TERRAIN_PARTS_MAX = 8
  const TERRAIN_LAYOUT = /^[a-z][a-zA-Z0-9-]{0,23}$/
  function readTerrain(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !TERRAIN_LAYOUT.test(String(raw.layout))) return null
    const parts = []
    for (const k of Array.isArray(raw.parts) ? raw.parts.slice(0, TERRAIN_PARTS_MAX) : []) {
      if (typeof k === 'string' && PRE_KEY.test(k) && k !== raw.layout && !parts.includes(k)) parts.push(k)
    }
    const size = readSize(raw.size, raw.layout)
    return { layout: String(raw.layout), parts: size ? parts.filter((k) => k !== size.w && k !== size.h) : parts, size, room: size ? null : readRoom(raw.room) }
  }

  /* NOTE 2026-12-22 (2.13.2, s98-telephone, S98, PROTOCOL §50.12) : data.pre.terrain.room, la salle de départ d'un
     terrain sans taille (Aventure), que l'écran tient de son bac à sable : { cols, rows, plan, legend, starts, tint? },
     ou {} tant qu'elle est en route. Absente : pas d'aperçu (écran d'avant, jeu sans plan). Relue comme readSize :
     lettres de la légende (16 au plus, SIZE.LEGEND du noyau), 375 cases au plus, départs dans le cadre ; une forme
     fausse vaut « en route » (la page garde la dernière salle peinte, estompée), jamais un plan cru à moitié. */
  const ROOM_LEGEND_MAX = ((globalThis.ArcadianKernel || {}).SIZE || {}).LEGEND || 16
  const ROOM_FORMS = ((globalThis.ArcadianKernel || {}).SIZE || {}).FORMS || ['sol', 'bloc', 'rond', 'poutre']
  function readRoom(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const wait = { plan: '' }
    const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi
    if (!int(raw.cols, 3, 64) || !int(raw.rows, 3, 64) || raw.cols * raw.rows > SIZE_CELLS) return wait
    if (!raw.legend || typeof raw.legend !== 'object' || Array.isArray(raw.legend)) return wait
    const legend = {}
    for (const k of Object.keys(raw.legend).slice(0, ROOM_LEGEND_MAX)) {
      const e = raw.legend[k]
      if (k.length === 1 && Array.isArray(e) && typeof e[0] === 'string' && e[0].length <= 16 && SIZE_HEX.test(String(e[1]))) {
        legend[k] = ROOM_FORMS.includes(e[2]) ? [e[0], e[1], e[2]] : [e[0], e[1]]
      }
    }
    const { cols, rows } = raw
    if (typeof raw.plan !== 'string' || raw.plan.length !== cols * rows || ![...raw.plan].every((ch) => Object.hasOwn(legend, ch))) return wait
    const starts = []
    for (const q of Array.isArray(raw.starts) ? raw.starts.slice(0, 8) : []) {
      if (Array.isArray(q) && int(q[0], 0, cols - 1) && int(q[1], 0, rows - 1)) starts.push([q[0], q[1]])
    }
    let tint = null
    if (raw.tint && typeof raw.tint === 'object' && !Array.isArray(raw.tint)) {
      tint = Object.fromEntries(Object.entries(raw.tint).filter(([k, c]) => Object.hasOwn(legend, k) && SIZE_HEX.test(String(c))).slice(0, ROOM_LEGEND_MAX))
      if (!Object.keys(tint).length) tint = null
    }
    return { cols, rows, plan: raw.plan, legend, starts, tint }
  }

  /* NOTE 2026-12 (2.13.1, S27 bis, PROTOCOL §50.6) : data.pre.terrain.size, la taille à deux axes du mode choisi. Lue
     et bornée ici comme le reste : une forme fausse rend null et la manette montre largeur et hauteur en tuiles à
     flèches (compatibilité du §50.9). Un plan qui n'a pas cols × rows lettres, ou sans légende lisible, est oublié :
     la page peint alors la trame de la bonne taille (jamais un plan dans un cadre qui n'est pas le sien). Plafond
     d'aire : SIZE.CELLS du noyau (375 cases, Z48), recopié pour un noyau d'avant gardé en cache. */
  const SIZE_CRAN_MAX = 99
  const SIZE_CELLS = ((globalThis.ArcadianKernel || {}).SIZE || {}).CELLS || 375
  const SIZE_LEGEND_MAX = 12
  const SIZE_HEX = /^#[0-9a-fA-F]{6}$/
  function readSize(raw, layout) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi
    const pair = (v) => Array.isArray(v) && v.length === 2 && int(v[0], 1, SIZE_CRAN_MAX) && int(v[1], 1, SIZE_CRAN_MAX)
    const w = String(raw.w)
    const h = String(raw.h)
    if (!PRE_KEY.test(w) || !PRE_KEY.test(h) || w === h || w === layout || h === layout) return null
    if (!int(raw.base, 1, SIZE_CRAN_MAX) || !int(raw.step, 1, SIZE_CRAN_MAX) || !pair(raw.min) || !pair(raw.max)) return null
    if (raw.min[0] > raw.max[0] || raw.min[1] > raw.max[1] || raw.max[0] * raw.max[1] > SIZE_CELLS) return null
    if (!int(raw.cols, 1, raw.max[0]) || !int(raw.rows, 1, raw.max[1])) return null
    const cols = raw.cols
    const rows = raw.rows
    const starts = []
    for (const q of Array.isArray(raw.starts) ? raw.starts.slice(0, 8) : []) {
      if (Array.isArray(q) && int(q[0], 0, cols - 1) && int(q[1], 0, rows - 1)) starts.push([q[0], q[1]])
    }
    let legend = null
    if (raw.legend && typeof raw.legend === 'object' && !Array.isArray(raw.legend)) {
      const keys = Object.keys(raw.legend).slice(0, SIZE_LEGEND_MAX)
      legend = {}
      for (const k of keys) {
        const e = raw.legend[k]
        if (k.length === 1 && Array.isArray(e) && typeof e[0] === 'string' && e[0].length <= 16 && SIZE_HEX.test(String(e[1]))) legend[k] = ROOM_FORMS.includes(e[2]) ? [e[0], e[1], e[2]] : [e[0], e[1]]
      }
      if (!Object.keys(legend).length) legend = null
    }
    const plan = legend && typeof raw.plan === 'string' && raw.plan.length === cols * rows ? raw.plan : ''
    // NOTE 2026-12-22 (2.13.2, S53, SPEC §40.12, PROTOCOL §50.13) : teinte du décor choisi, des lettres de la légende
    //   seulement ; paintPlan garde la légende sans elle.
    let tint = null
    if (plan && raw.tint && typeof raw.tint === 'object' && !Array.isArray(raw.tint)) {
      tint = Object.fromEntries(Object.entries(raw.tint).filter(([k, c]) => Object.hasOwn(legend, k) && SIZE_HEX.test(String(c))).slice(0, SIZE_LEGEND_MAX))
      if (!Object.keys(tint).length) tint = null
    }
    return {
      w, h, base: raw.base, step: raw.step, pillars: raw.pillars === 'odd' ? 'odd' : '', cols, rows,
      auto: pair(raw.auto) ? [raw.auto[0], raw.auto[1]] : [cols, rows], set: raw.set === true,
      min: [raw.min[0], raw.min[1]], max: [raw.max[0], raw.max[1]], square: cols === rows, starts, plan, legend: plan ? legend : null, tint,
      miss: preText(raw.miss, 120),
    }
  }
  const sizeOf = (t) => (t && t.size ? t.size : null)
  // Forme du Terrain qui refait la page : la taille en cours, ses départs et son plan n'en font pas partie (la page se
  // repeint seule), sinon le doigt qui glisse sur un axe perdrait sa page à chaque data.pre.
  // 2.13.2 (s98-telephone) : la salle (t.room) n'en fait pas partie non plus, seule sa présence (la section de l'aperçu).
  const terrainShape = (t) => (t ? [t.layout, t.parts, t.size ? [t.size.w, t.size.h, t.size.base, t.size.step, t.size.pillars] : null, Boolean(t.room)] : null)

  function readPre(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !(PRE_STEPS.includes(raw.step) || raw.step === BILAN) || raw.step === 'objectif') return null
    try {
      const pre = {
        step: raw.step, chef: preInt(raw.chef, 0, 999) ? raw.chef : null, variant: null, variants: [],
        optDefs: [], options: {}, bet: null, follow: {}, profiles: {},
        // v1.10 : null quand l'hôte ne les dit pas (hôte v1.9, mode sans préréglages ni camps).
        // NOTE 2026-12 (2.13.1, S9) : `terrain` null sans étape Terrain (jeu sans terrain, écran 2.13.0).
        preset: readPreset(raw.preset), camps: readCamps(raw.camps), terrain: readTerrain(raw.terrain),
        // v1.11 à v1.13 (§22.2, §22.4) : auteur du ralenti, réglage de la rotation (absent : pas de banc à tourner),
        // vœux « Passer mon tour » en cours.
        replay: raw.step === BILAN ? readReplay(raw.replay) : null, rot: readRot(raw.rot), skip: {},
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
        if (Array.from(label).length >= VARIANT_LABEL[0] && !pre.variants.some((w) => w.id === id)) {
          // NOTE 2026-12-22 (2.13.2, S68) : la phrase de la carte du mode, bornée comme une accroche (K4) ; '' sans elle.
          const tag = preText(v.tagline, TAGLINE_MAX)
          pre.variants.push(tag ? { id, label, tagline: tag } : { id, label })
        }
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
      // Réglages montrés que le message ne décrit pas (optsAll de l'écran) : l'aide « ? » le dit au lieu de s'arrêter net.
      pre.more = preInt(raw.optsAll, 0, 99) && pre.optDefs.length ? Math.max(0, raw.optsAll - pre.optDefs.length) : 0
      // count : miseurs comptés par l'hôte (« Je suis » ou sans réponse, assez d'or, hors banc, un compte une fois).
      const b = raw.bet
      // NOTE 2026-12-25 (D-460) : la cagnotte ne se partage plus par rangs, bet.shares ne se lit plus ; seules les équipes
      //   (camps) la partagent, entre leurs miseurs.
      if (b && typeof b === 'object' && preInt(b.max, 0, PRE_NUM_MAX) && preInt(b.amount, 0, PRE_NUM_MAX)
        && preInt(b.count, 0, PRE_BETTORS_MAX)) {
        pre.bet = { amount: b.amount, max: b.max, camps: b.camps === true || b.pot === 'camps', count: b.count }
      }
      const follow = raw.follow && typeof raw.follow === 'object' ? raw.follow : {}
      for (const pid of Object.keys(follow)) if (PRE_PID.test(pid) && typeof follow[pid] === 'boolean') pre.follow[pid] = follow[pid]
      const profiles = raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {}
      for (const pid of Object.keys(profiles)) {
        const prof = PRE_PID.test(pid) ? readPreProfile(profiles[pid]) : null
        if (prof) pre.profiles[pid] = prof
      }
      // NOTE 2026-12-21 (2.13.2, PROTOCOL §61.9) : grade et XP de connexion des invités, { pid: [grade, xp] } ; absent
      //   d'un hôte d'avant, un invité se montre au grade 1.
      const gx = raw.gx && typeof raw.gx === 'object' ? raw.gx : {}
      for (const pid of Object.keys(gx)) {
        const v = gx[pid]
        if (PRE_PID.test(pid) && !pre.profiles[pid] && Array.isArray(v) && preInt(v[0], 1, PRE_NUM_MAX) && preInt(v[1], 0, PRE_NUM_MAX)) {
          if (!pre.gx) pre.gx = {}
          pre.gx[pid] = [v[0], v[1]]
        }
      }
      readPre116(raw, pre)
      readStatsPre(raw, pre)
      // v1.16 (PROTOCOL §30.4) : votants de la revanche (pid du relais) et BILAN encore à l'écran, phase over.
      pre.rematch = (Array.isArray(raw.rematch) ? raw.rematch.slice(0, SEATS_MAX) : []).map(String).filter((p) => PRE_PID.test(p))
      pre.recap = raw.recap === true
      // NOTE 2026-12-22 (chasse4 rf-petits-jeux D2, PROTOCOL §59.3) : faux seulement quand le jeu n'a rien à régler ;
      //   absent d'un hôte d'avant (bouton gardé).
      if (raw.remode === false) pre.remode = false
      // NOTE 2026-12 (2.13, A.md n° 216) : grille des jeux ouverte à l'écran (« Changer de jeu » au podium), redite par
      //   l'hôte tant qu'elle reste ouverte ; absent d'un hôte d'avant.
      pre.grid = raw.grid === true
      readPre131(raw, pre)
      // NOTE 2026-12 (2.13.1, S33) : épreuves lues ici et non dans readPre131, qui ne lit que le contrat de S33, S38 et
      //   S39 : le banc de la chaîne écran → manette (test-boom-effets-groupe-avant-partie) charge readPre131 avec ses seules
      //   dépendances, et un appel de plus l'y ferait tomber, pari compris.
      pre.trials = readTrials(raw.objectifs)
      // 2.13.3 (E12, PROTOCOL §67) : chances d'une caisse ; list null tant que l'écran les calcule.
      const odds = raw.odds
      pre.odds = globalThis.ArcadianOdds && odds && typeof odds === 'object' && typeof odds.key === 'string' && PRE_KEY.test(odds.key)
        ? { key: odds.key, list: Array.isArray(odds.list) && !odds.list.length ? [] : globalThis.ArcadianOdds.unpack(odds.list), or: odds.or !== 0 } : null
      return pre
    } catch (err) {
      return null
    }
  }

  // NOTE 2026-12 (2.13.1, S39) : règle du banc en chaîne (v1.13) ou en { on, list } (s39-parite §3) : l'id tenu seul
  //   compte, les libellés sont ceux de ROT_WORDS (copie de ROT_RULES de shell.js).
  function readRot(raw) {
    const id = raw && typeof raw === 'object' ? raw.on : raw
    return ROT_KINDS.includes(id) ? id : null
  }

  /* NOTE 2026-12 (2.13.1, S33, S38, S39 ; PROTOCOL §52, §54, §40.12) : ce que l'écran dit de neuf dans data.pre. Tout
     est facultatif : un écran 2.13.0 n'en dit rien et la manette garde ses écrans d'avant (plan null, pari d'avant). */
  function readPre131(raw, pre) {
    pre.plan = readPlan(raw.plan)
    // Pari ouvert à tous (S33, §52) : la forme neuve se reconnaît à ses listes follow et fold.
    const b = raw.bet
    pre.pari = null
    if (b && typeof b === 'object' && !Array.isArray(b) && Array.isArray(b.follow) && Array.isArray(b.fold) && preInt(b.max, 0, PRE_NUM_MAX)) {
      const ids = (v) => v.slice(0, SEATS_MAX).map(String).filter((p) => PRE_PID.test(p))
      pre.pari = {
        by: b.by === null || b.by === undefined ? null : PRE_PID.test(String(b.by)) ? String(b.by) : null,
        name: preText(b.name, NAME_MAX), amount: preInt(b.amount, 0, PRE_NUM_MAX) ? b.amount : 0, open: b.open === true,
        follow: ids(b.follow), fold: ids(b.fold), pot: preInt(b.pot, 0, PRE_NUM_MAX) ? b.pot : 0,
        // 2.13.3 (E30) : hausses déjà faites (null : écran d'avant, qui n'en admet pas), plafond d'une hausse, somme d'avant.
        turns: preInt(b.turns, 0, PRE_NUM_MAX) ? b.turns : null, top: preInt(b.top, 0, b.max) ? b.top : b.max, back: preInt(b.back, 0, PRE_NUM_MAX) ? b.back : 0,
        min: preInt(b.min, 0, b.max) ? b.min : 0, max: b.max, camps: b.camps === true,
      }
      // La forme d'avant (mise commune du chef, DEPRECATED 2026-12) ne se lit plus quand la neuve est là.
      pre.bet = null
    }
    // Parité de l'hôte (S39, s39-parite §3) : son, QR, robots, défauts, mélange, boîte d'erreur.
    pre.mute = raw.mute === true
    pre.qr = raw.qr === true
    pre.canBot = raw.canBot === true
    // NOTE 2026-12 (2.13.3, E2, E7, PROTOCOL §68) : free, places libres que montre l'écran ; lack, pourquoi la partie ne peut
    //   pas partir, dans les mots de l'écran (80 signes). `fill` (IA d'appoint) : DEPRECATED 2026-12, plus lu.
    pre.free = preInt(raw.free, 1, SEATS_MAX) ? raw.free : 0
    pre.lack = preText(raw.lack, 80)
    // 2.14.0 (D-411, PROTOCOL §68.1) : dernière étape où une IA s'ajoute ; absente d'un écran d'avant, ou au podium.
    pre.addAt = PRE_STEPS.includes(raw.addAt) ? raw.addAt : ''
    pre.def = raw.def === true
    // 2.13.3 (E17) : dit par l'écran, un réglage s'écarte de son défaut ; un écran d'avant se tait à l'étape Mode.
    pre.odd = raw.def === false
    pre.undo = raw.undo === true
    pre.fail = raw.fail === 'load' || raw.fail === 'crash' ? raw.fail : ''
  }

  /* NOTE 2026-12-25 (D-458) : plus d'objectif au choix, chaque mode a son but. Reste l'épreuve (champ `trial` d'un mode,
     le Donjon) : une option réglée sur la carte du mode, parce qu'elle dit à quoi on joue. L'écran l'envoie à l'étape Mode
     sous son ancien nom, que lisent les manettes d'avant : objectifs: { mode: { key, cur, list } }, list d'ids ou de
     { id, tile, short }. */
  const TRIAL_LIST_MAX = 8
  function readTrialList(raw) {
    if (!Array.isArray(raw)) return null
    const out = []
    for (const x of raw.slice(0, TRIAL_LIST_MAX)) {
      const id = typeof x === 'string' ? x : x && typeof x === 'object' ? String(x.id || x.v || '') : ''
      if (!id || id.length > PRE_TEXT_MAX || out.some((o) => o.id === id)) continue
      const o = { id, tile: '', short: '', art: '' }
      if (x && typeof x === 'object') {
        o.tile = preText(x.tile || x.label, PRE_LABEL_MAX)
        o.short = preText(x.short, PRE_TEXT_MAX + 1)
        o.art = typeof x.art === 'string' && /^[a-z]+:[A-Za-z0-9_.=:-]{1,60}$/.test(x.art) ? x.art : ''
      }
      out.push(o)
    }
    return out.length ? out : null
  }
  function readTrials(raw) {
    const out = {}
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    for (const vid of Object.keys(src).slice(0, PRE_VARIANTS_MAX)) {
      const e = src[vid]
      if (!VARIANT_ID.test(vid) || !e || typeof e !== 'object') continue
      const list = readTrialList(e.list)
      if (!list || typeof e.key !== 'string' || !PRE_KEY.test(e.key) || !list.some((o) => o.id === e.cur)) continue
      out[vid] = { key: e.key, cur: e.cur, list }
    }
    return out
  }

  // Plan des étapes de pages (§54) : [{ step, pages, label }], six entrées au plus, dans l'ordre du catalogue ; une
  // entrée fausse jette le plan entier (une étape de trop ou dans le désordre égarerait la barre des étapes).
  function readPlan(raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > PAGE_STEPS.length) return null
    const out = []
    for (const e of raw) {
      if (!e || typeof e !== 'object' || !PAGE_STEPS.includes(e.step) || !Array.isArray(e.pages)) return null
      const pages = e.pages.slice(0, 2).filter((p) => PAGE_STEPS.includes(p))
      if (!pages.length || pages[0] !== e.step) return null
      if (out.length && PAGE_STEPS.indexOf(e.step) <= PAGE_STEPS.indexOf(out[out.length - 1].pages.slice(-1)[0])) return null
      out.push({ step: e.step, pages, label: preText(e.label, PLAN_LABEL_MAX) || PRE_STEP_NAMES[e.step] })
    }
    return out
  }

  /* v1.16 (PROTOCOL §31.3, §31.6, SPEC §27) : mise du chef avant plafond (want), minimum (min), miseur qui fixe le plafond
     (low), table des enjeux par place (stakes : or net g, XP x) et échelle des grades (grades). Tout est facultatif : un
     hôte 2.12 n'en dit rien et la manette garde l'affichage de la v1.15. Un stakes mal formé est jeté en entier, jamais
     la phase : une ligne à moitié lue montrerait des gains faux. */
  function readPre116(raw, pre) {
    const b = raw.bet && typeof raw.bet === 'object' ? raw.bet : null
    if (pre.bet && b) {
      pre.bet.min = preInt(b.min, 0, pre.bet.max) ? b.min : 0
      pre.bet.low = preInt(b.low, 0, 999) ? b.low : null
      pre.bet.want = preInt(b.want, 0, PRE_NUM_MAX) ? b.want : pre.bet.amount
    }
    pre.stakes = readStakes(raw.stakes)
    const gr = raw.grades && typeof raw.grades === 'object' ? raw.grades : null
    pre.grades = gr && preInt(gr.max, GRADES_MAX_RANGE[0], GRADES_MAX_RANGE[1]) ? { max: gr.max } : null
    // NOTE 2026-12 (2.13.1, AV-30) : grades.only, table d'XP seule (personne ne mise) : l'écran joue alors l'étape Mises.
    if (pre.grades && gr.only === true) pre.grades.only = true
  }

  /* NOTE 2026-12 (S90, S104) : stats de départ par place. data.pre.stats = { byPlace :
     { "<place>": { clé: valeur } }, pub, sel } : byPlace se lit vide dans un groupe public (le noyau et le relais le
     forcent aussi, S104), sel est la sélection de l'hôte quand l'écran la redit (parité de l'écran et du téléphone). */
  const STAT_VALUE = /^[A-Za-z0-9_-]{1,24}$/
  function readStatsPre(raw, pre) {
    const s = raw.stats && typeof raw.stats === 'object' && !Array.isArray(raw.stats) ? raw.stats : null
    const pub = Boolean(s && (s.pub === true || s.public === true))
    const byPlace = {}
    const src = s && !pub && s.byPlace && typeof s.byPlace === 'object' && !Array.isArray(s.byPlace) ? s.byPlace : {}
    const rowOf = (row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return null
      const out = {}
      for (const k of Object.keys(row).slice(0, 16)) {
        const v = row[k]
        if (STAT_VALUE.test(k) && ((typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && STAT_VALUE.test(v)) || typeof v === 'boolean')) out[k] = v
      }
      return out
    }
    for (const n of Object.keys(src).slice(0, SEATS_MAX)) {
      const out = /^[1-8]$/.test(n) ? rowOf(src[n]) : null
      if (out) byPlace[n] = out
    }
    const sel = s && Array.isArray(s.sel) ? s.sel.filter((n) => preInt(n, 1, SEATS_MAX)).slice(0, SEATS_MAX) : null
    // NOTE 2026-12-25 : `common`, ce que joue une place sans ligne à elle. Sans lui, la carte de chacun montrait la
    //   valeur donnée à un seul joueur (pre.options porte à cette étape celle du premier perso allumé).
    pre.stats = { byPlace, pub, sel, common: rowOf(s && s.common) || {} }
  }

  function readStakes(raw) {
    if (!raw || typeof raw !== 'object' || !preInt(raw.n, 1, PRE_BETTORS_MAX)) return null
    const rows = {}
    const src = raw.rows && typeof raw.rows === 'object' && !Array.isArray(raw.rows) ? raw.rows : {}
    const list = (v, n) => {
      if (v === undefined) return null
      if (!Array.isArray(v) || v.length > n || !v.every((x) => preInt(x, -PRE_NUM_MAX, PRE_NUM_MAX))) throw new Error('stakes')
      return v.slice()
    }
    try {
      for (const pid of Object.keys(src).slice(0, SEATS_MAX)) {
        const r = src[pid]
        if (!PRE_PID.test(pid) || !r || typeof r !== 'object') continue
        rows[pid] = { g: list(r.g, raw.n), x: list(r.x, raw.n) }
      }
    } catch (err) {
      return null
    }
    return { n: raw.n, rows }
  }

  /* v1.14 (§23.2 à §23.5) : révision des règles, étape la plus avancée, qui est prêt ou parti, et la vue
     « Joueurs » (pseudos, robots, progression gardée, coupe de fitPre, siège local). Tout est facultatif : un hôte 2.11 ne
     dit rien de tout cela et la manette garde ses écrans d'avant (rev null, names vide). */
  function readPre114(raw, pre) {
    pre.rev = preInt(raw.rev, 0, REV_MAX) ? raw.rev : null
    pre.far = PRE_STEPS.includes(raw.far) ? raw.far : null
    // NOTE 2026-12 (2.13.1, AV-30) : étapes que l'écran joue, dans l'ordre de PRE_STEPS (facultatif : sans elles, preSteps
    //   les déduit). Une liste fausse ou dans le désordre est ignorée entière.
    const steps = Array.isArray(raw.steps) ? raw.steps.slice(0, PRE_STEPS.length) : null
    pre.steps = steps && steps.length && steps.every((s, i) => PRE_STEPS.includes(s) && (i === 0 || PRE_STEPS.indexOf(s) > PRE_STEPS.indexOf(steps[i - 1])))
      ? steps : null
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
      if (Array.isArray(b) && preInt(b[0], 1, SEATS_MAX) && preInt(b[1], BOT_LEVELS[0], BOT_LEVELS[1])) pre.bots.push({ n: b[0], level: b[1], name: preText(b[3], NAME_MAX), face: facePair(b[4]) })
    }
    // 2.13.3 (§68.1) : prénoms des IA au banc, dans l'ordre de l'écran (pick drop ['b', rang]).
    pre.botsOut = (Array.isArray(raw.botsOut) ? raw.botsOut.slice(0, SEATS_MAX) : []).map((n) => preText(n, NAME_MAX) || 'IA')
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

  const goldText = (n) => Number(n).toLocaleString('fr-FR')
  const signedText = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + goldText(Math.abs(v))

  // Durée d'une manche ou d'un match, jusqu'à une heure (§17.6) : « 45 s », « 1 min 30 », « 20 min », « 1 h ».
  function durationText(secs) {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    if (h) return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '')
    return m ? m + ' min' + (s ? ' ' + String(s).padStart(2, '0') : '') : s + ' s'
  }

  // NOTE 2026-12-23 (2.13.2, capture 54, S43, D-210, PROTOCOL §17.3) : un match à une seule manche gagnante (l'Arcade de
  //   Boom Royal) est une partie d'une manche, rejouée si elle finit nulle : ni « Premier à 1 manche » ni scène « Match ».
  //   Même règle que singleRound de shell.js.
  const singleRound = (info) => info.format === 'match' && Array.isArray(info.rounds) && info.rounds[0] === 1

  // Ligne de faits de la fiche, chacun omis s'il manque : « 2 à 8 joueurs · 1 min 30 · Tour par tour : 8 s pour jouer ton tour ».
  // NOTE 2026-12 (2.13.3, E15, SPEC §29.6) : level, le mot du niveau dans ce mode (« Aventure en 18 salles »), ou rien.
  const stagesText = (n, level) => {
    const f = (globalThis.ArcadianKernel || {}).stagesText
    return typeof f === 'function' ? f(n, level) : n + ' niveaux'
  }
  function factsOf(info, words, level) {
    const facts = []
    const [min, max] = info.players || []
    if (min) facts.push(min === max ? max + (max > 1 ? ' joueurs' : ' joueur') : min + ' à ' + max + ' joueurs')
    if (info.secs) facts.push(durationText(info.secs))
    // Aucune scène ne dit le nombre de manches d'un match : la ligne le dit toujours (§17.3).
    if (info.rounds && !singleRound(info)) {
      const [wins, most] = info.rounds
      facts.push('Premier à ' + wins + (wins > 1 ? ' manches' : ' manche') + (most > wins ? ', ' + most + ' au plus' : ''))
    }
    // Rythme, format et but se lisent dans les scènes (scenesOf) ; sans filter-art.js, ou dans un jeu habillé dont les
    // scènes pixel d'Arcadian sont cachées (words, v1.9), la ligne les redit.
    if (words || !globalThis.ArcadianFilterArt) {
      if (info.mode === 'turns') facts.push(info.turn ? 'Tour par tour : ' + info.turn + ' s pour jouer ton tour' : 'Tour par tour')
      else if (info.mode === 'mixed') facts.push('Chacun son tour' + (info.turn ? ' (' + info.turn + ' s pour jouer ton tour)' : '') + ', et des moments tous ensemble')
      if (info.format === 'adventure') facts.push(info.stages ? 'Aventure en ' + stagesText(info.stages, level) : 'Aventure à niveaux')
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
    const shown = singleRound(info) ? 'round' : info.format
    const format = shown === 'adventure' && info.stages ? 'Aventure, ' + info.stages + ' niveaux' : SCENE_CAPTIONS.format[shown]
    // NOTE 2026-12 (2.12.1, M17) : « 8 s » seul se lisait comme la durée d'un tour de table ; « 8 s chacun » dit le
    //   temps d'un joueur pour jouer son tour.
    const mode = info.mode !== 'realtime' && info.turn ? SCENE_CAPTIONS.mode[info.mode] + ', ' + info.turn + ' s chacun' : SCENE_CAPTIONS.mode[info.mode]
    return [
      sceneOf('goal', goal, SCENE_CAPTIONS.goal[goal]),
      shown && sceneOf('format', shown, format),
      info.mode && sceneOf('mode', info.mode, mode),
    ].filter(Boolean)
  }

  // Rappel des légendes au banc : « A : Charger · Joystick : Se déplacer » (boutons d'abord, puis la direction, nommée
  // d'après le style choisi par le joueur, v1.8).
  function legendLine(controls, pad, style) {
    const layout = globalThis.ArcadianPad.LAYOUTS[controls]
    const parts = []
    const dirName = style === 'keys' ? 'Boutons' : style ? 'Joystick' : DIR_NAMES[layout.dir]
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
      const what = style === 'keys' ? 'Flèches' : style ? 'Joystick' : DIR_NAMES[layout.dir]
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

  // « ← ↑ → ↓ : Se déplacer », « Espace ou Entrée : Bouton A » ; « ou » en mots entre deux groupes, le libellé en clair
  // à la suite. Les pastilles passent à la ligne d'elles-mêmes (flex-wrap) : rien ne se pose sur un autre texte, même à
  // 360 px. NOTE 2026-12 (2.13.1, S22, PROTOCOL §38) : les quatre flèches forment une seule touche à lire ensemble ;
  // pour un bouton, chaque touche du groupe est une autre façon de l'appuyer, d'où « ou » entre elles (« A ou Q »).
  // « ou Z Q S D » est DEPRECATED 2026-12 : la table du noyau (KEY_LEGEND_DIR) ne l'a plus.
  const KEY_BUTTON_ZONES = ['a', 'b', 'c', 'd']
  function keyList(rows) {
    const list = el('ul', 'pad-kb')
    for (const r of rows) {
      const li = list.appendChild(el('li', 'pad-kb__row'))
      const caps = li.appendChild(el('span', 'pad-kb__caps'))
      const groups = [r.keys].concat(Array.isArray(r.alt) && r.alt.length ? [r.alt] : [])
      const each = KEY_BUTTON_ZONES.includes(r.zone)
      groups.forEach((group, i) => {
        if (i) caps.append(el('span', 'pad-kb__or', 'ou'))
        group.forEach((key, j) => {
          if (j && each) caps.append(el('span', 'pad-kb__or', 'ou'))
          caps.append(keyCap(key))
        })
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
    return { id: String(user.id), name: cleanName(user.name) }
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
  // rhythm (v1.16, A.md n° 15) : 'turns' au tour par tour, pour B seul en bas à droite (pad.js data-stack).
  function createDeck(host, controls, sender, labels, dirStyle, sens, rhythm) {
    const pads = globalThis.ArcadianPad
    const layout = pads.LAYOUTS[controls]
    const analog = typeof pads.analog === 'function' ? pads.analog(controls, dirStyle) : layout.dir === 'stick'
    const opts = {}
    if (labels) opts.labels = labels
    if (dirStyle) opts.dirStyle = dirStyle
    if (sens) opts.sens = sens
    if (rhythm) opts.rhythm = rhythm
    const pad = pads.mount(host, controls, (input) => {
      let mask = 0
      for (const name in KEY_BITS) if (input[name]) mask |= KEY_BITS[name]
      sender.set(input.x, input.y, mask, analog)
    }, opts)
    // Croix ou joystick d'un côté, boutons de l'autre : il faut les deux pouces, donc le téléphone couché.
    // Un ancien pad.js n'a pas setSens : le réglage vaudra aux commandes suivantes.
    const setSens = typeof pad.setSens === 'function' ? pad.setSens : () => {}
    // Un ancien pad.js n'a pas setRhythm : B garde sa place du temps réel.
    const setRhythm = typeof pad.setRhythm === 'function' ? pad.setRhythm : () => {}
    return { wide: Boolean(layout.dir && layout.keys), setEnabled: pad.setEnabled, destroy: pad.destroy, setSens, setRhythm }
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
       son écouteur et redimensionnerait encore le canvas que la suivante reprend (groupe : jeu pixel puis jeu plat).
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
    let memoOnly = false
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
    // NOTE 2026-12-25 : et seulement alors ; lu quand même, il gardait connecté qui s'était déconnecté dans un autre onglet.
    function read() {
      let raw = null
      try { raw = localStorage.getItem(PLAYER_KEY) } catch (err) { /* voir ci-dessus */ }
      if (raw === null && memoOnly) raw = memo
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
      memoOnly = true
      try {
        if (memo) localStorage.setItem(PLAYER_KEY, memo)
        else localStorage.removeItem(PLAYER_KEY)
        memoOnly = false
      } catch (err) { /* voir read */ }
    }

    // Rend { status, data } ; status 0 sans réponse (réseau coupé, délai dépassé).
    async function call(method, path, body, token) {
      const headers = { Accept: 'application/json' }
      if (token) headers.Authorization = 'Bearer ' + token
      // Compte du téléphone neuf (blankToken) : il a servi dès qu'il écrit ou qu'un jeu lit sa sauvegarde (le relais écrit
      // ensuite pour lui) ; lire ses Skins ne lui donne rien.
      if (token && token === blankToken && (method !== 'GET' || path.startsWith('/saves/'))) blankToken = ''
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

    // 2.13.3 (demande E4, PROTOCOL §72.4) : un navigateur à court de place (ou Safari, après sept jours sans visite) efface
    //   le stockage d'un site, et avec lui le compte du téléphone. Demandé une fois, au premier compte, sans rien afficher ;
    //   pas à Firefox, qui poserait une question au joueur.
    let persistAsked = false
    function keepStorage() {
      if (persistAsked) return
      persistAsked = true
      try {
        if (!/firefox/i.test(navigator.userAgent) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {})
      } catch (err) { /* sans cette API, rien de plus à faire */ }
    }

    // Google, nom de compte et mot de passe, ou développement : le serveur rend { token, player: { id, name } }.
    async function signIn(path, body) {
      const { status, data } = await call('POST', path, body)
      const token = data && typeof data.token === 'string' ? data.token : ''
      if (status < 200 || status > 299 || !token) return { ok: false, status, error: data && data.error, reason: data && data.reason }
      const name = data.player && typeof data.player.name === 'string' ? data.player.name : ''
      write({ token, name, exp: expOf(token) })
      keepStorage()
      return { ok: true, status, data }
    }

    /* NOTE 2026-12 (2.13.2, demande du 2026-12-21, VAGUE-2 §25, PROTOCOL §61.6) : compte du téléphone. Un identifiant de
       128 bits tiré ici (crypto.getRandomValues ; aucun navigateur ne donne d'identifiant matériel, et ce serait une donnée
       personnelle), gardé sous arcadian.device avec le jeton que le serveur rend contre lui (POST /players/device). À part
       de arcadian.player : la page du compte, la boutique, l'envoi d'or et le @ ne lisent que lui (Google seul). Le jeton
       Google passe toujours devant (current).
       NOTE 2026-12 (2.14.0, D-401, PROTOCOL §88) : créé dès l'arrivée par le QR code (knowPhone), pour savoir tout de suite
       quel téléphone c'est ; « rien ne se crée au chargement, seulement au premier jeu qui garde la progression » DEPRECATED
       2026-12. La file POST /players/device a sa borne au serveur, et une ligne sans visite s'efface au bout d'un an. */
    const DEVICE_KEY = 'arcadian.device'
    const DEVICE_ID = /^[0-9a-f]{32}$/
    // §61.4 : renouvelé quand il reste moins de 30 jours au jeton.
    const DEVICE_RENEW_MS = 30 * 86400000
    let devicePromise = null
    /* NOTE 2026-12-24 (2.14.1, D-436, PROTOCOL §61.6) : l'identifiant vit aussi dans un cookie et dans IndexedDB
       (sdk/net/device-id.js) : un seul endroit restant rend le compte, et chaque visite répare les autres. Sans ce module
       (page d'avant en cache), localStorage seul, comme avant. */
    const keeper = globalThis.ArcadianDeviceId || null
    let findMisses = 0
    // Jeton d'un compte du téléphone né dans cette page et qui n'a encore servi à rien : une connexion n'attend pas la fin
    // de la manche pour lui, et ne dit rien de ce qu'il garde.
    let blankToken = ''

    function readDevice() {
      let raw = null
      try { raw = localStorage.getItem(DEVICE_KEY) } catch (err) { return null }
      try {
        const d = raw ? JSON.parse(raw) : null
        if (d && typeof d.id === 'string' && DEVICE_ID.test(d.id)) {
          const ok = typeof d.token === 'string' && d.token !== '' && Number(d.exp) > Date.now()
          return { id: d.id, token: ok ? d.token : '', exp: ok ? Number(d.exp) : 0 }
        }
      } catch (err) { /* valeur illisible : comme absente */ }
      const kept = keeper ? keeper.cookie() : ''
      return kept ? { id: kept, token: '', exp: 0 } : null
    }

    // false quand le navigateur refuse d'écrire : pas de compte, invité (un compte qui mourrait avec la page ne laisserait
    // qu'une ligne orpheline au serveur).
    function writeDevice(value) {
      try {
        if (value) localStorage.setItem(DEVICE_KEY, JSON.stringify(value))
        else localStorage.removeItem(DEVICE_KEY)
      } catch (err) { return false }
      if (keeper) value ? keeper.keep(value.id) : keeper.forget()
      return true
    }
    if (keeper && readDevice()) keeper.keep(readDevice().id)
    // Safari et Chrome accordent plus volontiers la garde du stockage après un geste : redemandée au premier.
    document.addEventListener('pointerup', () => {
      if (!readDevice()) return
      persistAsked = false
      keepStorage()
    }, { once: true, capture: true, passive: true })

    function drawDeviceId() {
      const c = globalThis.crypto
      if (!c || typeof c.getRandomValues !== 'function') return ''
      return Array.from(c.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
    }

    function claimOf(token, key) {
      try {
        const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
        const v = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)))[key]
        return typeof v === 'string' ? v : ''
      } catch (err) { return '' }
    }
    const subOf = (token) => claimOf(token, 'sub')
    // 2.13.3 (E17, PROTOCOL §70.5) : étiquette du compte Google sur ce téléphone, `a` du jeton, la même après une remise à
    //   zéro du serveur. Un jeton d'avant n'en a pas : l'identifiant du joueur, propre à lui seul aussi.
    function tagOf(token) {
      const a = claimOf(token, 'a')
      return /^[0-9a-f]{32}$/.test(a) ? 'c:' + a : 'u:' + subOf(token)
    }
    // Jeton Google fini depuis la dernière visite : le joueur n'a pas quitté son compte.
    function lapsed() {
      try {
        const p = JSON.parse(localStorage.getItem(PLAYER_KEY) || 'null')
        return p && typeof p.token === 'string' && Number(p.exp) <= Date.now() ? p.token : ''
      } catch (err) { return '' }
    }

    // stale : jeton que le serveur vient de refuser (401), à remplacer même s'il n'a pas expiré. Rend { ok, why } ; why
    // 'storage' (stockage refusé), 'off' (DEVICE_ACCOUNTS=off, 404 : invité sans message), 'fail' (refus, silence).
    async function exchangeDevice(stale) {
      let d = readDevice()
      if (d && stale && d.token === stale) {
        d = { id: d.id, token: '', exp: 0 }
        writeDevice(d)
      }
      if (d && d.token && d.exp - Date.now() > DEVICE_RENEW_MS) return { ok: true }
      if (!d && keeper) {
        const id = await keeper.find()
        // Pas de réponse n'est pas « aucun compte » : un identifiant neuf cacherait l'ancien pour toujours. Un second
        // silence, lui, vaut un navigateur où cette base ne marche pas.
        if (id === null && ++findMisses < 2) return { ok: false, why: 'fail' }
        if (id) d = { id, token: '', exp: 0 }
      }
      for (let tries = 0; tries < 2; tries++) {
        if (!d) {
          const id = drawDeviceId()
          if (!id || !writeDevice({ id, token: '', exp: 0 })) return { ok: false, why: 'storage' }
          d = readDevice()
          if (!d || d.id !== id) return { ok: false, why: 'storage' }
        }
        const { status, data } = await call('POST', '/players/device', { device: d.id })
        const token = data && typeof data.token === 'string' ? data.token : ''
        if (status === 200 && token) {
          carryBase(stale || d.token, token)
          if (!writeDevice({ id: d.id, token, exp: expOf(token) })) return { ok: false, why: 'storage' }
          blankToken = data.created === true ? token : ''
          keepStorage()
          return { ok: true, created: data.created === true }
        }
        // DEVICE_MERGED : cet identifiant a rejoint un compte avant la 2.14.0 (D-422) ; oublié, on en tire un neuf (§61.3).
        if (status === 409) {
          writeDevice(null)
          d = null
          continue
        }
        // Renouvellement manqué (serveur endormi, débit) : l'ancien jeton vaut encore, on joue avec.
        if (d.token) return { ok: true }
        return { ok: false, why: status === 404 ? 'off' : 'fail', status }
      }
      return { ok: false, why: 'fail' }
    }

    /* NOTE 2026-12-25 (2.14.2, D-467, PROTOCOL §97.3) : le compte de ce téléphone a pu être réuni à celui qu'on lui a rendu :
       le même identifiant ouvre alors un autre compte. Le jeton d'avant n'est lâché qu'une fois le neuf reçu ; ce que le
       téléphone doit encore part au compte retrouvé. La base d'or, propre à un compte, se reprend à la lecture qui suit. */
    async function reopenDevice() {
      const d = readDevice()
      if (!d) return { ok: false }
      const { status, data } = await call('POST', '/players/device', { device: d.id })
      const token = data && typeof data.token === 'string' ? data.token : ''
      if (status !== 200 || !token) return { ok: false }
      const [was, now] = [subOf(d.token), subOf(token)]
      if (was && was === now) return { ok: true, moved: false }
      writeOutbox(readOutbox().map((e) => (e.s === was ? Object.assign({}, e, { s: now }) : e)))
      if (!writeDevice({ id: d.id, token, exp: expOf(token) })) return { ok: false }
      blankToken = ''
      return { ok: true, moved: Boolean(was), was, now }
    }

    // Une seule demande à la fois : deux jeux choisis vite, ou une lecture et un PUT refusés ensemble, n'en font qu'une.
    // asleep (D-422) : quelqu'un est connecté, et le compte du téléphone, qui dort, a encore une écriture à envoyer.
    function ensureDevice(stale, asleep) {
      if (read() && !asleep) return Promise.resolve({ ok: true })
      if (!devicePromise) devicePromise = exchangeDevice(stale).finally(() => { devicePromise = null })
      return devicePromise
    }

    function current() {
      const g = read()
      // 2.14.0 (§88) : `k` du jeton, pour l'affichage seulement ; le serveur relit la ligne du joueur.
      if (g) return Object.assign(g, { kind: claimOf(g.token, 'k') === 'compte' ? 'compte' : 'google' })
      const d = readDevice()
      return d && d.token ? { token: d.token, name: '', exp: d.exp, kind: 'device' } : null
    }

    /* NOTE 2026-12-24 (2.14.0, D-422, PROTOCOL §61.10) : « le telephone sera vu comme un compte connecte [...] Et si il se
       deconnecte on le re traite comme un autre compte qui est celui du telephone ». Deux comptes, jamais réunis : la
       connexion n'envoie plus rien du téléphone, arcadian.device reste intact dessous et reprend à la déconnexion. Le
       jeton envoyé avec la connexion et la réunion (`device`, merge) sont DEPRECATED 2026-12. */
    const isBlank = () => Boolean(blankToken) && (readDevice() || {}).token === blankToken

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

    /* NOTE 2026-12 (S7, PROTOCOL §41.3, or commun) : le serveur pose le solde du compte dans `gold` de chaque sauvegarde
       et n'applique, à l'écriture, que l'écart à `goldBase`. La base est l'or que CE jeu a reçu de la manette (lecture),
       puis celui qu'il a écrit (`data.gold` du dernier PUT réussi, jamais le solde rendu : un gain venu d'un autre jeu
       entre-temps serait compté deux fois ou effacé). Gardée par jeton et par jeu : le jeu n'a lu que l'or qu'on lui a
       donné ; oubliée à la déconnexion. Une base inconnue part sans goldBase (le serveur ignore alors l'or, 2.13.1). */
    /* NOTE 2026-12 (2.13.1, S102 et S103, PROTOCOL §56.8, BILAN-OR.md) : le serveur ignore désormais l'or d'un PUT sans
       goldBase (un PUT forgé y fabriquait de l'or) ; la base survit donc à un rechargement de la page, en sessionStorage
       (onglet seul, jamais le jeton : sa fin seule, pour reconnaître le joueur). */
    const BASE_KEY = 'arcadian.goldBase'
    const tokTag = (token) => String(token || '').slice(-16)
    let goldTok = ''
    const goldBase = new Map()
    try {
      const kept = JSON.parse(sessionStorage.getItem(BASE_KEY) || 'null')
      if (kept && typeof kept.t === 'string' && kept.b && typeof kept.b === 'object') {
        goldTok = kept.t
        for (const [k, v] of Object.entries(kept.b)) if (Number.isInteger(v) && v >= 0) goldBase.set(k, v)
      }
    } catch (e) { /* stockage absent ou illisible : base en mémoire seulement */ }
    const saveBases = () => {
      try { sessionStorage.setItem(BASE_KEY, JSON.stringify({ t: goldTok, b: Object.fromEntries(goldBase) })) } catch (e) { /* plein ou refusé */ }
    }
    const baseOf = (token, slug) => (tokTag(token) === goldTok && goldBase.has(slug) ? goldBase.get(slug) : null)
    const keepBase = (token, slug, gold) => {
      if (!Number.isInteger(gold) || gold < 0) return
      if (tokTag(token) !== goldTok) {
        // NOTE 2026-12-25 (2.14.2, D-467) : une lecture partie sous le jeton d'avant, arrivée après celle du compte retrouvé,
        //   reprenait la base à son nom : le premier PUT partait sans goldBase et son or était perdu.
        if ((current() || {}).token !== token) return
        goldTok = tokTag(token)
        goldBase.clear()
      }
      goldBase.set(slug, gold)
      saveBases()
    }
    // NOTE 2026-12 (2.13.2, PROTOCOL §61.4) : un jeton du téléphone renouvelé désigne le même compte (même sujet) : la base
    //   d'or le suit. Sans cela, le premier PUT après un renouvellement partirait sans goldBase et son or serait ignoré.
    function carryBase(old, token) {
      if (!old || tokTag(old) !== goldTok || !subOf(old) || subOf(old) !== subOf(token)) return
      goldTok = tokTag(token)
      saveBases()
    }
    async function getSave(slug, token) {
      const res = await call('GET', '/saves/' + encodeURIComponent(slug), undefined, token)
      const d = res.data
      if (res.status === 200 && d) keepBase(token, slug, Number.isInteger(d.gold) ? d.gold : d.data && d.data.gold)
      if (res.status === 200 && d && typeof d.token === 'string') renewToken(token, d.token)
      return res
    }

    // 2.13.3 (demande E4, PROTOCOL §72.2) : le serveur rend un jeton neuf un mois avant la fin de l'ancien, Google comme
    //   téléphone : qui revient jouer ne se reconnecte jamais. Avant, Google tombait au bout de 180 jours, même joué la veille.
    function renewToken(old, token) {
      if (!token || token === old || subOf(token) !== subOf(old)) return
      const g = read()
      const d = readDevice()
      carryBase(old, token)
      if (g && g.token === old) write({ token, name: g.name, exp: expOf(token) })
      else if (d && d.token === old) writeDevice({ id: d.id, token, exp: expOf(token) })
    }

    /* NOTE 2026-12 (2.13.3, demande E21, SPEC §47.8, PROTOCOL §77.4) : écritures que ce téléphone doit peut-être encore au
       serveur, gardées dès leur arrivée. Avant, deux essais manqués ou une page fermée au podium perdaient la partie. Le
       relais les écrit presque toujours lui-même (kept) ; sinon elles partent d'ici, même des jours plus tard : la clé (n)
       interdit de compter deux fois. Rangées par compte (sujet du jeton) : jamais au crédit d'un autre. */
    const OUTBOX_KEY = 'arcadian.outbox'
    const OUTBOX_MAX = 12
    // Moins que la vie d'une clé au serveur (RECEIPT_DAYS de server/api/bank.js, 60 jours).
    const OUTBOX_MS = 45 * 86400000
    let outMemo = []
    let flushing = null
    function readOutbox() {
      try {
        const raw = localStorage.getItem(OUTBOX_KEY)
        outMemo = raw ? JSON.parse(raw) : []
      } catch (err) { /* stockage refusé ou illisible : la file vit le temps de la page */ }
      if (!Array.isArray(outMemo)) outMemo = []
      return outMemo.filter((e) => e && typeof e.s === 'string' && typeof e.g === 'string' && e.m && typeof e.m.n === 'string'
        && Date.now() - e.at < OUTBOX_MS)
    }
    function writeOutbox(list) {
      outMemo = list.slice(-OUTBOX_MAX)
      try {
        if (outMemo.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(outMemo))
        else localStorage.removeItem(OUTBOX_KEY)
      } catch (err) { /* voir readOutbox */ }
    }
    const isEnd = (m) => !m.st && !m.bk
    // s : compte qui joue cette place (playsAs), pas toujours celui qui vient de se connecter.
    function holdMove(slug, m, s) {
      const list = readOutbox().filter((e) => e.m.n !== m.n)
      // Une fin de manche plus récente fait des précédentes des retardataires (l) : elles n'ajoutent plus que leurs écarts.
      if (isEnd(m)) for (const e of list) if (e.s === s && e.g === slug && isEnd(e.m)) e.m.l = true
      writeOutbox(list.concat({ s, g: slug, at: Date.now(), m: { data: m.d, n: m.n, b: m.b, r: m.r, st: m.st, bk: m.bk } }))
    }
    // Écrite (par le relais ou par ce téléphone) ou refusée pour de bon ; gold : solde réel, base du prochain PUT d'avant.
    function settleMove(n, gold) {
      const list = readOutbox()
      const e = list.find((x) => x.m.n === n)
      if (!e) return
      writeOutbox(list.filter((x) => x !== e))
      // La base d'or n'est tenue que pour un compte : celle du compte qui dort effacerait celle du compte connecté.
      const token = Number.isInteger(gold) ? tokenOf(e.s) : ''
      if (token && token === (current() || {}).token) keepBase(token, e.g, gold)
    }
    const holdsMove = (n) => readOutbox().some((e) => e.m.n === n)
    const dropOutbox = (token) => writeOutbox(readOutbox().filter((e) => e.s !== subOf(token)))
    function tokenOf(sub) {
      for (const p of [read(), readDevice()]) if (p && p.token && subOf(p.token) === sub) return p.token
      return ''
    }
    async function runOutbox() {
      let last = { status: 200, data: null, token: '' }
      // Jetons relevés au départ : « Se déconnecter » oublie le sien aussitôt après, et ce qui lui est dû doit partir (D-422).
      for (const [e, mine] of readOutbox().map((x) => [x, tokenOf(x.s)])) {
        let token = mine
        if (!token) continue
        const put = () => call('PUT', '/saves/' + encodeURIComponent(e.g), e.m, token)
        let { status, data } = await put()
        // Compte du téléphone endormi sous un compte connecté : personne d'autre ne renouvellerait son jeton refusé.
        if (status === 401 && !(data && data.error === 'UNKNOWN_PLAYER') && read() && token === (readDevice() || {}).token) {
          await ensureDevice(token, true)
          const next = tokenOf(e.s)
          if (next && next !== token) { token = next; ({ status, data } = await put()) }
        }
        const done = status >= 200 && status < 300
        const gone = status === 401 && data && data.error === 'UNKNOWN_PLAYER'
        // 400, 404, 409, 413, 422 : ce serveur ne la prendra jamais. 401, 429, 5xx, silence : elle attend, les autres aussi.
        if (done || gone || [400, 404, 409, 413, 422].includes(status)) settleMove(e.m.n, done && data ? data.gold : undefined)
        // Refus du compte qui dort (D-422) : il ne retient pas les écritures du compte connecté, et ne le déconnecte pas.
        if (status === 401 && token !== (current() || {}).token) continue
        last = { status, data, token }
        if (gone || (!done && holdsMove(e.m.n))) return last
      }
      return last
    }
    // Un seul passage à la fois : deux ne feraient que redire les mêmes clés.
    function flushOutbox() {
      if (!flushing) flushing = runOutbox().finally(() => { flushing = null })
      return flushing
    }

    async function putSave(slug, data, token) {
      const base = baseOf(token, slug)
      const body = Number.isInteger(base) && data && Number.isInteger(data.gold) ? { data, goldBase: base } : { data }
      const res = await call('PUT', '/saves/' + encodeURIComponent(slug), body, token)
      if (res.status >= 200 && res.status < 300 && data) keepBase(token, slug, data.gold)
      return res
    }

    const forgetBases = () => { goldTok = ''; goldBase.clear(); try { sessionStorage.removeItem(BASE_KEY) } catch (e) { /* rien à oublier */ } }
    return {
      // §61.6 : le compte connecté d'abord, sinon celui du téléphone ; kind 'google' (développement compris), 'compte'
      //   (nom et mot de passe, §88) ou 'device'.
      current,
      // Le compte connecté, Google ou nom et mot de passe, jamais celui du téléphone : place de l'ordinateur (§84) et
      //   écran distant (§61.5).
      google: read,
      tagOf, lapsed,
      forget: () => { write(null); forgetBases() },
      // §61.8 : identifiant et jeton du téléphone oubliés ; un neuf ne se tire qu'au prochain jeu qui garde la progression.
      forgetDevice: () => { writeDevice(null); forgetBases() },
      hasDevice: () => Boolean(readDevice()),
      // Le compte du téléphone a déjà servi : il joue peut-être la manche en cours, et garde quelque chose.
      phoneUsed: () => Boolean(readDevice()) && !isBlank(),
      // Identifiant du compte d'un jeton, et jeton encore gardé ici pour un compte ('' sinon).
      idOf: subOf, tokenOf,
      ensureDevice: () => ensureDevice(),
      renewDevice: (stale) => ensureDevice(stale),
      reopenDevice,
      signInGoogle: (credential) => signIn('/players/google', { credential }),
      signInDev: (name) => signIn('/players/dev', { name }),
      // 2.14.0 (§88) : mode 'login' ou 'signup' ; le mot de passe ne vit que le temps de la requête.
      signInCompte: (mode, login, password) => signIn(mode === 'signup' ? '/players/signup' : '/players/login', { login, password }),
      getSave,
      putSave,
      // 2.13.3 (PROTOCOL §70.5) : routes des réglages de l'hôte, mêmes adresse et délai que les autres.
      call,
      // 2.13.3 (PROTOCOL §77.4) : file des écritures dues, chacune à son compte.
      holdMove, settleMove, holdsMove, dropOutbox, flushOutbox,
      owes: () => readOutbox().some((e) => tokenOf(e.s)),
      // v1.16 (S7, §40.6, §40.4) : liste des groupes ouverts et catalogue de la grille de l'hôte, sans jeton exigé.
      // NOTE 2026-12-25 (D-462, §95) : lue au nom du compte de ce téléphone, elle dit lesquels sont les siens (`mine`).
      listGroups: () => call('GET', '/groups', undefined, (current() || {}).token),
      listGames: () => call('GET', '/games'),
      putSession: (body, token) => call('PUT', '/players/me/sessions', body, token),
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
    // NOTE 2026-12 (2.13.3, E25, PROTOCOL §80.2) : une seconde de bandes sans trou par le canal direct, et le relais peut
    //   grouper sa copie (`dc`) ; au premier silence de DC_GAP_MS, il la redonne sans attendre, avec ce qu'il gardait.
    const DC_GAP_MS = 120
    const DC_RUN = 30
    const dc = { on: false, run: 0, at: 0, timer: 0 }
    function sawDirect() {
      const now = performance.now()
      dc.run = now - dc.at < DC_GAP_MS ? dc.run + 1 : 1
      dc.at = now
      if (dc.on || dc.run < DC_RUN) return
      dc.on = true
      relaySend({ t: 'view', on: true, dc: true })
      dc.timer = setInterval(() => {
        if (performance.now() - dc.at <= DC_GAP_MS) return
        doubtDirect()
        relaySend({ t: 'view', on: true })
      }, DC_GAP_MS / 2)
    }
    function doubtDirect() {
      clearInterval(dc.timer)
      Object.assign(dc, { on: false, run: 0 })
    }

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
        doubtDirect()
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
      rejoin() {
        doubtDirect()
        if (ready) relaySend({ t: 'view', on: true })
      },
      // NOTE 2026-11 (§14.7) : une copie reçue par le canal 'mir' du lien direct porte via: 'dc'. v.html n'en lit que
      // les bandes : gardées en file en idle, jetées en failed et après un stop jusqu'à la bande suivante du relais
      // (dcGate) ; celle du relais part sans via, comme avant.
      feed(d, via) {
        if (!ready || typeof d !== 'string') return
        if (via === 'dc') {
          post({ t: 'mir', d, via: 'dc' })
          sawDirect()
        } else post({ t: 'mir', d })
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
    // NOTE 2026-12 (2.13.3, E24) : la marque d'Arcadian est son logo dessiné et rien d'autre ; le mot écrit à côté du
    //   monogramme en faisait une seconde. Dans un jeu thémé, le titre du jeu prend sa place (applyTheme).
    view.logo = add(top, 'span', 'pad-top__logo')
    view.brand = add(view.logo, 'img', 'pad-top__brand')
    Object.assign(view.brand, { src: BRAND_LOGO, alt: 'Arcadian', decoding: 'async', width: 125, height: 20 })
    view.logoText = add(view.logo, 'span', 'pad-top__logo-text')
    // Miroir (§9.3) : proposé seulement si l'hôte sait l'émettre ; en haut de l'écran, loin des pouces.
    // NOTE 2026-11 : demande du propriétaire, « ça sert à rien d'avoir un écran dupliqué sur téléphone, ou en tout
    // cas il faut qu'il soit masqué par défaut ». Le long libellé du bandeau devient une petite icône (œil pour
    // ouvrir, écran barré pour fermer) ; le libellé reste pour les lecteurs d'écran (aria-label, renderScreens).
    view.mirrorGo = add(top, 'button', 'pad-top__view pad-top__mirror')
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
    // NOTE 2026-12 (2.14.0, D-407, PROTOCOL §91) : « un bouton sur téléphone à gauche de celui pour switch de joystick pour
    //   l'hôte pour afficher le QR code ». À l'hôte seul : lui seul fait entrer, et un bouton de plus chez les autres
    //   aurait pris la place de leur pseudo (B6).
    view.inviteGo = add(view.tools, 'button', 'pad-top__view pad-top__qr')
    Object.assign(view.inviteGo, { type: 'button', hidden: true, title: 'QR code' })
    view.inviteGo.setAttribute('aria-label', 'Inviter : afficher le QR code')
    view.inviteGo.append(icon('qr', ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2v2h-2z', 'M20 14v2', 'M18 18h2v2h-2z', 'M14 20h1']))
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
    Object.assign(view.castGo, { type: 'button', hidden: true, title: 'Mon Skin' })
    view.castGo.setAttribute('aria-label', 'Mon Skin')
    view.castGo.append(icon('perso', ['M12 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7z', 'M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7']))
    // v1.10 (Q1-17) : pause de la manche, au seul chef, en haut à côté du « ? », loin des pouces qui jouent.
    view.pauseGo = add(top, 'button', 'pad-top__view pad-top__pause')
    Object.assign(view.pauseGo, { type: 'button', hidden: true })
    view.pauseGo.setAttribute('aria-label', 'Mettre la partie en pause')
    view.pauseGo.append(icon('pause', ['M9 5v14', 'M15 5v14']))
    // Qui est qui (SPEC B6) : le pseudo à la couleur du joueur, précédé de son Skin (2.14.0, E52 : plus de photo, §87).
    const who = add(top, 'span', 'pad-top__who')
    // Chef de partie (§18) : une couronne devant le Skin et le pseudo, posée par setPre.
    view.whoCrown = who.appendChild(crown('pad-top__crown'))
    view.whoFace = add(who, 'img', 'pad-top__face')
    Object.assign(view.whoFace, { alt: '', hidden: true, decoding: 'async' })
    view.whoName = add(who, 'span', 'pad-top__name')
    // v1.10 : fanion de son camp après le pseudo, qui garde sa couleur (B6) ; le liseré est posé par controller.css.
    view.whoFlag = who.appendChild(flag('pad-top__flag hidden'))
    // v1.14 (§23.1, §23.3) : forme de son équipe (● ou ◆) à sa couleur, gardée pendant toute la partie (paintSeat).
    view.whoMark = add(who, 'span', 'pad-top__mark')
    view.whoMark.hidden = true
    // Pastille du lien : rouge clignotante si le relais est coupé, cerclée quand le lien direct est ouvert (§14).
    view.dot = add(who, 'span', 'pad-top__dot')
    // NOTE 2026-12 (2.13.3, E19, SPEC §55, PROTOCOL §73) : la croix, dernière du bandeau, au même coin qu'à l'écran hôte et
    //   sur toute page de la manette ; elle ouvre la feuille « Quitter » (openExit), seul chemin de toute sortie.
    view.exitGo = add(top, 'button', 'pad-top__view pad-top__exit')
    Object.assign(view.exitGo, { type: 'button', title: 'Quitter' })
    view.exitGo.setAttribute('aria-label', 'Quitter')
    view.exitGo.append(icon('exit', ['M6 6l12 12', 'M18 6L6 18']))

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
    // NOTE 2026-12 (2.13, capture C2 : « quatre pastilles sans légende, on ne sait pas ce que c'est ») : un mot les nomme.
    add(view.social, 'span', 'pad-social__label', 'Réagir').setAttribute('aria-hidden', 'true')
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

    // v1.16 (S7, §40.8) : entraînement seul, dit à toute étape sous le bandeau ; caché hors d'un entraînement.
    view.practice = add(root, 'p', 'pad-practice hidden', word('practiceBanner', 'Entraînement seul : rien ne change à ton compte.'))
    view.practice.hidden = true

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
    // NOTE 2026-12 (S7, D-23 bis) : on rejoint un groupe, puis l'hôte y choisit le jeu ; « la partie » et « la salle »
    //   disaient l'inverse.
    // NOTE 2026-12 (2.13.3, E6) : un titre = un mot. « Rejoindre un groupe » répétait le bouton « Rejoindre » du bas.
    // NOTE 2026-12 (2.14.0, D-401) : code venu du QR, le titre le dit (« Groupe ABCD ») et les cases se replient
    //   (data-scan) : la connexion tient alors sous « Jouer » sans défiler, à 360 × 640. Un refus les rouvre (openCode).
    view.joinTitle = add(join, 'h1', 'pad-title', word('Group', 'Groupe'))
    // NOTE 2026-12 (2.13.2, demande du 2026-12-21, VAGUE-2 §30) : « dans les groupes publics, il n'y a pas besoin de
    //   taper de code ». Le prénom d'abord, puis la liste des groupes ouverts (un groupe public s'y rejoint d'un geste),
    //   et le code seulement ensuite, pour un groupe avec code ou privé. L'ordre d'avant (code, prénom, liste sous le
    //   formulaire) faisait croire qu'il fallait toujours taper le code : DEPRECATED 2026-12.
    const nameLabel = add(join, 'label', 'pad-label pad-label--name', 'Pseudo')
    nameLabel.htmlFor = 'pad-name'
    // D-404 : téléphone reconnu, son Skin au-dessus du pseudo dès cette page ; hors du flux, rien ne bouge à son arrivée.
    view.joinFace = add(nameLabel, 'img', 'pad-join__face')
    Object.assign(view.joinFace, { alt: '', hidden: true, decoding: 'async', width: 44, height: 44 })
    view.name = add(join, 'input', 'input pad-name')
    Object.assign(view.name, { id: 'pad-name', type: 'text', maxLength: NAME_MAX, autocomplete: 'nickname', spellcheck: false, enterKeyHint: 'go', placeholder: '' })
    view.name.setAttribute('autocapitalize', 'characters')
    view.name.setAttribute('autocorrect', 'off')
    // v1.16 (S7, §40.6, §40.9) : sans code dans l'adresse, la liste des groupes ouverts (renderGroups) ; chaque carte a
    //   « Rejoindre » (groupe public : son code publié part seul, rien à taper) et « Regarder » (spectateur, §21.4).
    view.groups = add(join, 'section', 'pad-groups hidden')
    view.groups.hidden = true
    view.groups.setAttribute('aria-label', 'Groupes ouverts')
    add(view.groups, 'h2', 'pad-groups__title', 'Groupes ouverts')
    view.groupsNote = add(view.groups, 'p', 'pad-groups__note')
    view.groupsList = add(view.groups, 'ul', 'pad-groups__list')
    // NOTE 2026-12 (2.13.3, E6) : la phrase « Un groupe public se rejoint d'un geste, sans code… » est retirée
    //   (DEPRECATED 2026-12) : chaque carte a son bouton « Rejoindre », et le cadenas dit celles qui demandent un code.
    add(join, 'label', 'pad-label pad-label--code', 'Code').htmlFor = 'pad-code'
    const code = add(join, 'div', 'pad-code')
    view.cells = []
    for (let i = 0; i < CODE_LENGTH; i++) view.cells.push(add(code, 'span', 'pad-code__cell'))
    view.code = add(code, 'input', 'pad-code__input')
    Object.assign(view.code, { id: 'pad-code', type: 'text', inputMode: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next' })
    view.code.setAttribute('autocapitalize', 'characters')
    view.code.setAttribute('autocorrect', 'off')
    view.notice = add(join, 'p', 'notice notice--error hidden')
    view.notice.setAttribute('role', 'alert')
    view.go = add(join, 'button', 'btn btn--primary pad-go', 'Jouer')
    view.go.type = 'button'
    // NOTE 2026-12 (2.12.1, COMPAT-TELEPHONES F6) : sous le bouton, jamais au-dessus des champs : rien ne bouge.
    view.inApp = add(join, 'p', 'pad-join__inapp hidden', 'Clavier bloqué ? Menu ⋮, puis « Ouvrir dans le navigateur ».')
    view.inApp.hidden = true
    // NOTE 2026-12-24 (2.14.0, D-401, PROTOCOL §88) : « que l'option de se connecter par google apparaisse, sans parler
    //   d'hôte ou pas ». Une connexion pour tous, sous « Jouer » qui ne l'attend jamais ; le relais reconnaît seul le compte
    //   de l'ordinateur. Le bouton « C'est moi l'hôte » et sa feuille sont retirés (DEPRECATED 2026-12).
    view.sign = add(join, 'div', 'pad-join__sign')

    const wait = add(root, 'section', 'pad-screen pad-wait')
    view.waitLabel = add(wait, 'p', 'pad-wait__label')
    view.waitColor = add(wait, 'p', 'pad-wait__color')
    view.waitName = add(wait, 'p', 'pad-wait__name')
    // Groupe (§12.4) : la même attente dit aussi « l'hôte choisit le jeu » et, au banc, un texte selon la phase (renderWait).
    view.waitInfo = add(wait, 'p', 'pad-wait__info')
    view.waitGame = add(wait, 'p', 'pad-wait__game')
    // Lien direct (§14) : état du chemin des entrées et conseil Wi-Fi, lus hors manche seulement (renderDirect).
    view.waitNet = add(wait, 'p', 'pad-wait__net')
    view.waitNet.hidden = true
    // v1.16 (S7, §40.4, §40.9) : le groupe sans jeu. Membres (couronne de l'hôte, « absent »), grille des
    //   jeux pour le seul hôte, « Quitter le groupe » pour tous ; rempli par renderGroup, caché hors d'un groupe.
    view.grp = add(wait, 'div', 'pad-grp hidden')
    view.grp.hidden = true
    view.grpTitle = add(view.grp, 'h2', 'pad-grp__title')
    // NOTE 2026-12 (2.13.1, AV-10) : chez l'hôte, le choix du jeu vient juste sous le titre ; il fallait défiler de
    //   3 546 px, sous les membres, pour l'atteindre.
    view.grpLoad = add(view.grp, 'p', 'pad-grp__load')
    view.grpLoad.setAttribute('role', 'status')
    view.grpGrid = add(view.grp, 'div', 'pad-grp__grid hidden')
    view.grpGrid.hidden = true
    // NOTE 2026-12 (2.13.3, E6) : « Choisis le jeu du groupe » redisait la phrase de l'attente, juste au-dessus.
    view.grpGrid.setAttribute('role', 'group')
    view.grpGrid.setAttribute('aria-label', 'Jeux')
    view.grpGridNote = add(view.grpGrid, 'p', 'pad-grp__grid-note')
    view.grpGames = add(view.grpGrid, 'ul', 'pad-grp__games')
    view.grpCount = add(view.grp, 'p', 'pad-grp__count')
    view.grpMembers = add(view.grp, 'ul', 'pad-grp__members')
    view.grpMembers.setAttribute('aria-label', 'Membres du groupe')
    view.grpLeave = add(view.grp, 'button', 'pad-link-btn pad-grp__leave', word('leave', 'Quitter le groupe'))
    view.grpLeave.type = 'button'

    const play = add(root, 'section', 'pad-screen pad-play')
    // Bandeau du tour par tour : au-dessus des commandes, jamais par-dessus, il ne cache rien au pouce.
    view.tour = add(play, 'div', 'pad-tour')
    view.tour.setAttribute('role', 'status')
    view.tourLabel = add(view.tour, 'span', 'pad-tour__label')
    view.tourName = add(view.tour, 'span', 'pad-tour__name')
    // v1.16 (PROTOCOL §35.7 point 2, A.md n° 38) : le chrono du tour porte le picto commun « clock » du noyau.
    pictoIcon(view.tour, 'clock', 'pad-tour__icon', true)
    view.tourClock = add(view.tour, 'span', 'pad-tour__clock')
    // v1.7 : sens du tour d'une manche en ordre tiré (setTourDir), flèche lisible d'un coup d'œil.
    view.tourDir = add(view.tour, 'span', 'pad-tour__dir')
    view.tourDir.setAttribute('role', 'img')
    /* NOTE 2026-12 (2.13.1, S18, PROTOCOL §48.4, SPEC §38) : commandes inversées par un adversaire. Bande sous le bandeau du tour,
       sans hauteur et sans prise au toucher (2.14.2, controller.css) : elle ne déplace jamais le joystick ; rouge malus, comme à l'écran.
       Les flèches de la croix se dessinent retournées (data-inv, controller.css) ; l'envoi ne change pas, c'est le noyau
       qui inverse. */
    view.inv = add(play, 'div', 'pad-inv')
    view.inv.setAttribute('role', 'status')
    view.invText = add(view.inv, 'span', 'pad-inv__text')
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
    add(view.bench, 'p', 'pad-bench__info', BENCH_ROUND)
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
    // 2.13.3 (E2, §68) : ce qui manque pour lancer, et les places libres à toucher (renderLack).
    view.preLack = add(view.pre, 'div', 'pad-lack')
    view.preLack.hidden = true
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
    /* NOTE 2026-12-24 (2.14.0, D-401, PROTOCOL §88.5 bis) : à l'Accueil du groupe, une seule ligne, l'or et le grade à
       gauche, « Se connecter » à droite, qui ouvre la feuille « Compte ». Google, les deux boutons et l'effacement y
       tenaient en 200 à 300 px et ne laissaient rien à la liste des joueurs (0 px à 320 × 568 et couché). */
    view.saveGo = add(view.save, 'button', 'btn pad-save__go')
    view.saveGo.type = 'button'
    view.saveGo.hidden = true
    view.saveGoWho = add(view.saveGo, 'span', 'pad-save__go-who')
    view.saveGoWho.setAttribute('aria-live', 'polite')
    view.saveGoDo = add(view.saveGo, 'span', 'pad-save__go-do')
    view.saveTitle = add(view.save, 'p', 'pad-save__title', 'Ta progression')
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
    add(view.saveConfirm, 'p', 'pad-save__how', 'Tout effacer, dans tous les jeux ? C’est définitif.')
    view.saveEraseYes = add(view.saveConfirm, 'button', 'btn pad-save__yes', 'Tout effacer')
    view.saveEraseNo = add(view.saveConfirm, 'button', 'pad-link-btn', 'Annuler')
    for (const b of [view.saveErase, view.saveEraseYes, view.saveEraseNo]) b.type = 'button'
    // Pas connecté, ou compte du téléphone : le bouton que Google dessine lui-même (pour un compte du téléphone, la
    // connexion à un compte, §61.10), la connexion de développement en local.
    view.saveOff = add(view.save, 'div', 'pad-save__off')
    view.saveLead = add(view.saveOff, 'p', 'pad-save__lead')
    view.saveGoogle = add(view.saveOff, 'div', 'pad-save__google')
    view.saveDev = add(view.saveOff, 'button', 'btn pad-save__dev', 'Connexion de développement')
    view.saveCompte = add(view.saveOff, 'button', 'btn pad-save__compte', 'Nom de compte et mot de passe')
    view.saveCompte.type = 'button'
    // NOTE 2026-12 (2.13.2, PROTOCOL §61.6) : « Jouer en invité » et « Garder ma progression » DEPRECATED 2026-12 :
    //   toujours cachés (renderSave), le compte du téléphone se crée seul ; à retirer avec l'accord du propriétaire.
    view.saveGuest = add(view.saveOff, 'button', 'pad-link-btn', 'Jouer en invité')
    // Invité (§61.1 : stockage refusé, serveur injoignable, création refusée ou coupée) : une ligne.
    view.saveGuested = add(view.save, 'div', 'pad-save__guested')
    add(view.saveGuested, 'p', 'pad-save__how', 'Invité : rien n’est gardé')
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
    // NOTE 2026-12 (2.13.3, E6, Y34) : « i » de la feuille de valeurs : elle s'ouvre sur les seuls dessins et noms, ce que
    //   change chaque valeur se lit en le touchant (data-tips, controller.css). Caché quand il n'y a rien à expliquer.
    view.sheetTip = add(view.sheetHead, 'button', 'pad-sheet__i hidden', 'i')
    Object.assign(view.sheetTip, { type: 'button', hidden: true })
    view.sheetTip.setAttribute('aria-label', 'Explications')
    view.sheetTip.addEventListener('click', () => {
      const on = view.sheet.dataset.tips !== 'on'
      view.sheet.dataset.tips = on ? 'on' : 'off'
      view.sheetTip.setAttribute('aria-expanded', on ? 'true' : 'false')
    })
    // Croix de la feuille « Inviter » (D-407), en haut comme toute croix ; ailleurs, « Fermer » reste au pied (CSS).
    view.sheetX = add(view.sheetHead, 'button', 'pad-sheet__x')
    view.sheetX.type = 'button'
    view.sheetX.setAttribute('aria-label', 'Fermer')
    view.sheetX.append(icon('close', ['M6 6l12 12', 'M18 6L6 18']))
    view.sheetHint = add(sheetBox, 'p', 'pad-sheet__hint')
    view.sheetBody = add(sheetBox, 'div', 'pad-sheet__body')
    view.sheetClose = add(sheetBox, 'button', 'btn pad-sheet__close', 'Fermer')
    view.sheetClose.type = 'button'
    sheetBox.setAttribute('aria-label', 'Réglage')

    // Décompte : « 3, 2, 1 » depuis phase.data.seconds, « Prêt ? » sans chiffre (aperçu, ancien hôte).
    view.count = add(root, 'p', 'pad-count', 'Prêt ?')
    // NOTE 2026-12-25 (D-458) : sous le décompte, le but du mode joué, la phrase `howto.aim` de sa fiche (partout la même).
    view.countAim = add(root, 'p', 'pad-count__aim')
    // 2.13.3 (E35) : l'hôte abrège le décompte et l'écran d'ouverture qui l'accompagne.
    view.countSkip = add(root, 'button', 'btn btn--primary pad-count__skip', 'Passer')
    Object.assign(view.countSkip, { type: 'button', hidden: true })

    // Annonce du niveau (§11.2) : surcouche qui ne prend jamais le toucher, comme les messages du jeu.
    view.stage = add(root, 'div', 'pad-stage')
    view.stage.setAttribute('role', 'status')
    // v1.16 (a.stageInfo, A.md n° 36) : image et nom du niveau au-dessus de « NIVEAU n / total », nouveauté dessous.
    view.stageArt = add(view.stage, 'img', 'pad-stage__art hidden')
    view.stageArt.alt = ''
    view.stageTitle = add(view.stage, 'strong', 'pad-stage__title hidden')
    view.stageN = add(view.stage, 'span', 'pad-stage__n')
    view.stageNews = add(view.stage, 'span', 'pad-stage__news hidden')

    const over = view.over = add(root, 'section', 'pad-screen pad-over')
    // NOTE 2026-12-25 (D-473, SPEC §67.4) : qui a gagné, en premier, pour qui n'a pas gagné ; le titre de l'écran se lisait en
    //   18 px gris sous sa propre place, et sans son Skin on ne savait pas de qui il parlait.
    view.overWin = add(over, 'div', 'pad-over__win hidden')
    view.overWinFaces = add(view.overWin, 'span', 'pad-over__faces')
    view.overWinFaces.setAttribute('aria-hidden', 'true')
    view.overLabel = add(view.overWin, 'p', 'pad-over__label')
    // NOTE 2026-12 (2.13.1, S31, V19, s31-interfaces §5) : « Ton bilan » commence par TON perso en grand, animé selon ton
    //   sort : il fête (saut, couronne) au premier rang, se réjouit dans la première moitié, est déçu ensuite, triste au
    //   dernier ; image figée sous mouvement réduit (controller.css). Caché sans résultat ni perso connu.
    view.overHero = add(over, 'div', 'pad-hero hidden')
    view.overHeroGlow = add(view.overHero, 'span', 'pad-hero__glow')
    view.overHeroCrown = add(view.overHero, 'span', 'pad-hero__crown')
    view.overHeroCrown.setAttribute('aria-hidden', 'true')
    view.overHeroCrown.innerHTML = '<svg viewBox="0 0 100 60" aria-hidden="true" focusable="false"><path d="M6 56L2 10L28 30L50 2L72 30L98 10L94 56Z" fill="#ffd54a" stroke="#c4840c" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="38" r="7" fill="#e9a616"/></svg>'
    view.overHeroArt = add(view.overHero, 'img', 'pad-hero__art hidden')
    Object.assign(view.overHeroArt, { alt: '', hidden: true, decoding: 'async' })
    view.overHeroPawn = add(view.overHero, 'span', 'pad-hero__pawn')
    view.overHeroPawn.setAttribute('aria-hidden', 'true')
    // D-461 : ma phrase de fin, ma place, puis la cagnotte (renderOver).
    view.overOutcome = add(over, 'p', 'pad-over__outcome hidden')
    view.overRecord = add(over, 'p', 'pad-over__record hidden', 'NOUVEAU RECORD')
    view.overRank = add(over, 'p', 'pad-over__rank')
    view.overPot = add(over, 'p', 'pad-over__pot hidden')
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
    // NOTE 2026-12 (2.13.1, S32) : la pièce devant l'or, la barre vers le grade suivant à la place de « XP 40 / 100 ».
    view.overCoin = coinIcon(view.overMe, 'pad-over__coin')
    view.overGold.before(view.overCoin)
    view.overGradeBar = gradeBar(view.overMe, 'pad-over__gradebar')
    // Sauvegarde du joueur (§17.5) : « Progression enregistrée » après le PUT ; cachée sans { k: 'save' }.
    view.overSave = add(over, 'p', 'pad-over__save hidden')
    view.overSave.setAttribute('role', 'status')
    // v1.10 (Q1-18, REFERENTIEL 97) : le joueur relance lui-même l'enregistrement qui a échoué.
    view.overRetry = add(over, 'button', 'btn pad-over__retry hidden', 'Réessayer')
    view.overRetry.type = 'button'
    // Qui vient de jouer et passe au banc garde son résultat, avec la suite écrite dessous (§12.4).
    view.overNext = add(over, 'p', 'pad-over__info pad-over__next hidden', BENCH_NEXT)
    // Ligne « Ensuite » (§15.5) : à sa place la consigne d'avant quand l'hôte n'envoie pas de fiche.
    view.overThen = add(over, 'p', 'pad-over__info', 'Regarde l’écran')
    // Avant-partie (§18) : au podium, « Suivant » du chef vaut « Rejouer » et « Retour » le retour au salon (onPick de
    // shell.js), comme les boutons de l'écran ; montrés par renderPre au seul chef.
    // NOTE 2026-12 (2.13.1, S36, s31-interfaces §6) : deux boutons, ni plus. « Retour au groupe » est l'action par défaut
    //   (bouton plein, en premier) ; « Rejouer avec les mêmes options » à côté, en un geste, jamais lancé tout seul.
    //   « Rejouer » plein en tête : DEPRECATED 2026-12 (il enchaînait les parties). « Deux boutons, ni plus » : DEPRECATED
    //   2026-12 (2.13.2, VAGUE-2 §22) : un troisième, « Modifier les options » (overRemode, plus bas), les suit.
    view.overChef = add(over, 'div', 'pad-over__chef hidden')
    view.overLobby = add(view.overChef, 'button', 'btn btn--primary pad-over__lobby', 'Retour au groupe')
    view.overChef.append(' ')
    view.overReplay = add(view.overChef, 'button', 'btn pad-over__replay', 'Rejouer avec les mêmes options')
    // v1.16 (S7, §40.4) : « Changer de jeu » de l'hôte d'un groupe aux jeux au choix (pick grid) ; caché sinon.
    view.overGrid = add(view.overChef, 'button', 'pad-link-btn pad-over__grid hidden', 'Changer de jeu')
    for (const b of [view.overReplay, view.overLobby, view.overGrid]) b.type = 'button'
    // v1.13 (§22.6) : tuiles que le chef vise au podium, dans l'ordre de aimTargets.
    view.overReplay.dataset.aim = 'rejouer'
    view.overLobby.dataset.aim = 'salon'
    // v1.16 (§30.3, §30.4) : « Ton bilan » sous le titre, « Revanche ! » pour chacun, « Changer de mode » pour le chef ;
    // hors de aimTargets, que l'hôte et la manette tiennent égaux.
    view.overRecap = add(over, 'div', 'pad-recap hidden')
    view.overScore.before(view.overRecap)
    view.overRematch = add(over, 'button', 'btn pad-recap__rematch hidden', 'Revanche !')
    view.overChef.before(view.overRematch)
    // NOTE 2026-12 (2.13.2, demande du 2026-12-21, VAGUE-2 §22, SPEC §50, PROTOCOL §59.3) : troisième choix de l'hôte,
    //   « Modifier les options » (pick remode) : retour à l'étape Mode du même jeu, options et persos gardés. Bouton plein
    //   à part entière, dans la visée (aimTargets, clé options en dernier) ; le lien caché « Changer de mode » d'avant
    //   (pad-link-btn) : DEPRECATED 2026-12.
    view.overLack = el('div', 'pad-lack')
    view.overLack.hidden = true
    view.overChef.before(view.overLack)
    view.overRemode = add(view.overChef, 'button', 'btn pad-over__remode hidden', 'Modifier les options')
    view.overRemode.dataset.aim = 'options'
    for (const b of [view.overRematch, view.overRemode]) b.type = 'button'

    const fail = add(root, 'section', 'pad-screen pad-fail')
    view.failTitle = add(fail, 'h1', 'pad-fail__title')
    view.failText = add(fail, 'p', 'pad-fail__text')
    view.failGo = add(fail, 'button', 'btn btn--primary', 'Rejoindre un groupe')
    view.failGo.type = 'button'

    // v1.16 (S7, §40.3 règle 1) : « Tu es l'hôte du groupe », « LÉA est maintenant l'hôte du groupe. » : une phrase en
    //   casse normale, en haut, qui ne cache aucune commande (pad-tell, en capitales pixel, est celle du jeu).
    view.grpToast = add(root, 'p', 'pad-gtoast')
    view.grpToast.setAttribute('role', 'status')
    view.tell = add(root, 'div', 'pad-tell')
    view.tell.setAttribute('role', 'status')
    // v1.9 : icône de l'objet que nomme le message du jeu (art item:<id>), à gauche du texte.
    view.tellArt = add(view.tell, 'img', 'pad-tell__art hidden')
    view.tellArt.alt = ''
    view.tellText = add(view.tell, 'span', 'pad-tell__text')
    // Sur iPhone, aucune page ne peut forcer le paysage : la pastille dit aussi quoi faire si l'écran refuse de pivoter.
    const turnText = add(add(root, 'div', 'pad-turn'), 'span', 'pad-turn__text', 'Tourne ton téléphone')
    add(turnText, 'small', 'pad-turn__hint', 'Bloqué ? Retire le verrou de rotation.')
    // Groupe durable (PROTOCOL §12.6) : l'écran de l'hôte est parti un moment, la place est gardée et il revient seul.
    const away = add(root, 'div', 'pad-away')
    away.setAttribute('role', 'status')
    add(away, 'p', 'pad-away__title', 'L’écran revient…')
    add(away, 'p', 'pad-away__text', 'Ta place est gardée.')
    const dots = add(away, 'div', 'pad-away__dots')
    for (let i = 0; i < 3; i++) add(dots, 'span', 'pad-away__dot')
    // Au bout de 20 s (animation CSS, sans minuteur) : un écran ouvert dans un autre navigateur n'est pas le même groupe.
    add(away, 'p', 'pad-away__hint', 'Ça dure ? Rescanne le QR code.')
    add(root, 'div', 'pad-link', 'Connexion perdue. Reconnexion…')
    buildQuality(root, view, add)
    return view
  }

  // v1.10 (PROTOCOL §21.5) : surcouches de la qualité de salon, posées à la racine et jamais sur les commandes.
  /* v1.16 (2.13, PROTOCOL §35.7 point 2, A.md n° 38) : picto commun du noyau en SVG (ArcadianKernel.pictoSvg), même
     tracé que g.picto en jeu, pour que la pièce d'or et le chrono se lisent pareil sur le téléphone. Sans noyau, ou d'un
     noyau d'avant la 2.13, rien n'est posé et l'ancien dessin reste. ink : picto d'une couleur, qui prend alors celle du
     texte autour (currentColor), lisible sur tout habillage. La chaîne vient du noyau et ne porte que des nombres. */
  // 2.13.2 (SPEC §48) : picto, table theme.picto du jeu (readThemePicto) ; la couleur de ce sens y prime sur celle du SDK.
  function pictoIcon(parent, name, className, ink, picto) {
    const kernel = globalThis.ArcadianKernel
    const tint = picto && picto[name]
    let svg = kernel && typeof kernel.pictoSvg === 'function' ? kernel.pictoSvg(name, tint || undefined) : ''
    if (typeof svg !== 'string' || !svg.startsWith('<svg')) return null
    if (ink) svg = svg.replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="currentColor"')
    const span = document.createElement('span')
    span.className = 'pad-picto ' + className
    span.setAttribute('aria-hidden', 'true')
    span.innerHTML = svg
    parent.append(span)
    return span
  }

  /* NOTE 2026-12 (2.13.1, S32, V20, s31-interfaces §4) : devant tout solde ou gain d'or, la pièce dessinée du noyau
     (coinSvg, seule source, couleurs fixes de l'or) dans <span class="ar-coin">, même balisage que l'écran ; un noyau
     d'avant sans coinSvg laisse un disque doré en CSS (jamais un emoji). bumpCoin pose is-bump une fois quand le solde
     change (pulsation de controller.css, rien sous mouvement réduit). */
  function coinIcon(parent, extra) {
    const kernel = globalThis.ArcadianKernel
    const svg = kernel && typeof kernel.coinSvg === 'function' ? kernel.coinSvg() : ''
    const span = document.createElement('span')
    span.className = 'ar-coin' + (extra ? ' ' + extra : '')
    span.setAttribute('aria-hidden', 'true')
    if (typeof svg === 'string' && svg.startsWith('<svg')) span.innerHTML = svg
    else span.dataset.flat = ''
    parent.append(span)
    return span
  }
  function bumpCoin(coin) {
    coin.classList.remove('is-bump')
    void coin.offsetWidth
    coin.classList.add('is-bump')
    setTimeout(() => coin.classList.remove('is-bump'), 450)
  }
  // Une ligne « pièce + 120 or » : le nombre vit dans un span qu'on récrit, la pièce pulse s'il change.
  function goldLine(parent, cls) {
    const line = document.createElement('span')
    line.className = 'ar-gold' + (cls ? ' ' + cls : '')
    const coin = coinIcon(line)
    const n = document.createElement('span')
    n.className = 'ar-gold__n'
    line.append(n)
    parent.append(line)
    let last = null
    return {
      line,
      set(v, text) {
        n.textContent = text || Number(v).toLocaleString('fr-FR') + ' or'
        if (last !== null && v !== last) bumpCoin(coin)
        last = v
      },
    }
  }

  /* NOTE 2026-12 (2.13.1, S32, V20) : barre vers le grade suivant, partout où un grade se montre. GRADES.bar du noyau
     ({ grade, xp, need, pct, top, text }) ; sans lui (noyau d'avant), le seuil dit par l'écran (profil.next). */
  function gradeInfo(grade, xp, next, max) {
    const kernel = globalThis.ArcadianKernel
    const G = kernel && kernel.GRADES
    if (G && typeof G.bar === 'function' && Number.isInteger(grade) && grade >= 1) {
      try {
        const b = G.bar(grade, Math.max(0, xp || 0), max || undefined)
        if (b && Number.isFinite(b.pct)) return b
      } catch (err) { /* repli plus bas */ }
    }
    const top = Boolean(max && grade >= max)
    const need = next > 0 ? next : 0
    const pct = top ? 100 : need ? Math.max(0, Math.min(100, Math.floor(100 * Math.max(0, xp) / need))) : 0
    return { grade, xp, need, pct, top, text: top ? 'Grade maximal' : need ? 'Encore ' + Math.max(0, need - xp) + ' XP pour le grade ' + (grade + 1) : '' }
  }
  function gradeBar(parent, cls) {
    const box = document.createElement('div')
    box.className = 'ar-grade' + (cls ? ' ' + cls : '')
    box.setAttribute('role', 'progressbar')
    box.setAttribute('aria-valuemin', '0')
    box.setAttribute('aria-valuemax', '100')
    const name = document.createElement('span')
    name.className = 'ar-grade__name'
    const track = document.createElement('span')
    track.className = 'ar-grade__track'
    const fill = document.createElement('span')
    fill.className = 'ar-grade__fill'
    track.append(fill)
    const text = document.createElement('span')
    text.className = 'ar-grade__text'
    box.append(name, track, text)
    parent.append(box)
    return {
      box,
      set(grade, xp, next, max) {
        const ok = Number.isInteger(grade) && grade >= 1
        box.hidden = !ok
        if (!ok) return
        const b = gradeInfo(grade, xp, next, max)
        name.textContent = 'Grade ' + b.grade
        fill.style.width = b.pct + '%'
        text.textContent = b.text
        box.dataset.top = b.top ? 'true' : 'false'
        box.setAttribute('aria-valuenow', String(b.pct))
        box.setAttribute('aria-valuetext', 'Grade ' + b.grade + (b.text ? ', ' + b.text : ''))
      },
    }
  }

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
    view.helpPanels = add(box, 'div', 'pad-help__panels')
    view.helpPanels.hidden = true
    // NOTE 2026-12 (2.12.1, audit de clarté 84) : un message du jeu (astuce, bonus, malus) ne passe qu'une fois et
    //   s'efface ; ceux déjà reçus avec ce jeu se relisent ici, le plus récent en tête.
    view.helpTellsTitle = add(box, 'p', 'pad-help__label pad-help__rules-title pad-help__tells-title', 'Messages')
    view.helpTells = add(box, 'ul', 'pad-help__tips pad-help__tells')
    // NOTE 2026-12 (2.12.1, audit de clarté 36, 84 et 15) : ce que le chef a réglé, rouvrable en pleine manche (« Poussée
    //   pour tous : Oui » et ce que ça change), au lieu d'une règle dite une fois à l'avant-partie (renderHelpRules).
    view.helpRulesTitle = add(box, 'p', 'pad-help__label pad-help__rules-title', 'Règles')
    view.helpRules = add(box, 'ul', 'pad-help__tips pad-help__rules')
    view.helpSens = add(box, 'div', 'pad-help__row')
    add(view.helpSens, 'span', 'pad-help__label', 'Sensibilité')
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
    // NOTE 2026-12 (2.13.3, E19) : une fois le plein écran quitté par la croix, rien ne permettait d'y revenir sans
    //   ressortir du groupe ; absent une fois en plein écran, et où le navigateur ne sait pas faire (renderFull).
    view.helpFull = add(box, 'button', 'btn pad-help__full', 'Plein écran')
    Object.assign(view.helpFull, { type: 'button', hidden: true })
    // 2.14.0 (D-401, §88) : se connecter, ou voir avec quel compte on joue, à tout moment.
    view.accountGo = add(box, 'button', 'btn pad-help__account', 'Se connecter')
    view.accountGo.type = 'button'
    // v1.14 (§23.7.3, textes exacts d'ED §2.2) : « Voir la partie sur un autre écran », seulement si la configuration
    //   (ARCADIAN.SCREENS) et le relais (joined.feat) le permettent ; renderRemote montre ce qui convient.
    view.remoteGo = add(box, 'button', 'btn pad-help__remote-go', 'Voir sur un autre écran')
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
    add(view.remoteAllow, 'span', 'pad-remote__allow-text', 'Autoriser mes autres écrans')
    view.remoteCount = add(view.remote, 'p', 'pad-remote__count')
    view.remoteCount.setAttribute('role', 'status')
    view.remoteClose = add(view.remote, 'button', 'btn pad-remote__close', 'Fermer les écrans distants')
    view.remoteOff = add(view.remote, 'p', 'pad-remote__off', 'L’hôte n’autorise pas les écrans distants')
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
    // NOTE 2026-12 (2.13, SPEC §28.5) : « Comment jouer » s'ouvre d'un bouton ; la pause ne montre qu'elle et Reprendre.
    view.pauseHow = add(box, 'button', 'btn btn--ghost pad-pause__how', 'Comment jouer')
    view.pauseHow.type = 'button'
    view.pauseHow.setAttribute('aria-expanded', 'false')
    view.pauseAim = add(box, 'p', 'pad-pause__aim')
    view.pauseKeys = add(box, 'p', 'pad-pause__keys')
    view.pauseTips = add(box, 'ul', 'pad-pause__tips')
    view.pauseResume = add(box, 'button', 'btn btn--primary pad-pause__resume', 'Reprendre')
    view.pauseResume.type = 'button'
    view.pauseNote = add(box, 'p', 'pad-pause__note', 'L’hôte reprend depuis son téléphone')
    // NOTE 2026-12 (2.13.1, S39, s39-parite §1.3 et §4) : l'hôte en pause recommence la manche ou revient au groupe depuis
    //   son téléphone (pick round), chaque geste confirmé, une seule question à la fois. « Finir la manche » : retiré le
    //   2026-12-24 (2.14.1, D-440), le bac à sable n'a aucun cas « finish » et la touche ne faisait rien.
    view.pauseHost = add(box, 'div', 'pad-pause__host')
    view.pauseHost.hidden = true
    view.pauseRestart = add(view.pauseHost, 'button', 'btn pad-pause__act', 'Recommencer la manche')
    view.pauseQuit = add(view.pauseHost, 'button', 'btn pad-pause__act', 'Retour au groupe')
    view.pauseAsk = add(box, 'div', 'pad-pause__ask')
    view.pauseAsk.hidden = true
    view.pauseAskText = add(view.pauseAsk, 'p', 'pad-pause__asktext')
    const askRow = add(view.pauseAsk, 'div', 'pad-pause__askrow')
    view.pauseYes = add(askRow, 'button', 'btn btn--primary pad-pause__yes', 'Oui')
    view.pauseNo = add(askRow, 'button', 'btn pad-pause__no', 'Annuler')
    for (const b of [view.pauseRestart, view.pauseQuit, view.pauseYes, view.pauseNo]) b.type = 'button'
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
      link: null, linkUp: false, wanted: false, joined: false,
      // NOTE 2026-12 (2.13.1, S12, §44) : id de la carte de la liste dont on a tapé le code ('' : code tapé ou scanné).
      via: '',
      team: null, color: '', phase: 'lobby', result: null, deck: null, controls: null,
      // Ce téléphone a-t-il joué la dernière manche (assis hors banc pendant countdown ou playing) ?
      played: false,
      // pid attribué par le relais (« joined ») ; tour = tour en cours d'un jeu au tour par tour, sinon null.
      pid: null, tour: null,
      // Annoncés par « joined » (§9.3) : l'hôte sait émettre le miroir ; la salle n'a pas de grand écran.
      mirrorOk: false, noScreen: false,
      // Aventure : dernier niveau annoncé de la partie en cours (0 : aucun). Fin de partie : data.end revérifié (readEnd) et
      // record battu, en survie ou en coopération.
      stage: 0, stageWord: '', end: null, record: false,
      // 2.11.3 (audit 19) : jeu (briefKey) et étape de l'avant-partie où ce téléphone est arrivé.
      preFirstFor: '', preFirst: '',
      // Audit 2.11.3, 23 : gestion du compte dépliée par « Gérer mon compte ».
      saveOpen: false,
      // Groupe (§12) : jeu choisi par l'hôte ({ title, controls } ou null : il choisit encore), siège en attente (banc),
      // et changement de jeu reçu pendant une manche, appliqué au changement de phase suivant (undefined : aucun).
      game: null, bench: false, pendingGame: undefined,
      // Lien direct (§14) : module ArcadianDirect de la manette, créé quand joined.direct le propose ; durée du premier
      // RTCPeerConnection (warmMs, null avant), tentative en cours, coupure du relais à rattraper (signal 3, netSignal).
      direct: null, warmMs: null, directTrying: false, directCut: false,
      // 2.13.1 (S21, §45.4) : heure Date.now() de la coupure du relais en cours (0 : relais joint).
      linkDownAt: 0,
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
      // Groupe durable (§12.6) : écran de l'hôte parti (surcouche « L'écran revient… »), et bouton de l'écran d'échec
      // qui rejoint la même salle (retiré par l'hôte) au lieu de rouvrir le formulaire.
      away: false, failAgain: false,
      // 2.13.3 (E46, §84) : ce téléphone tient, avec l'ordinateur, la place de l'hôte.
      pc: false,
      // Salle disparue malgré un jeton gardé (relais redémarré, voir onRefused) : depuis quand, et combien d'essais.
      lostSince: 0, lostTries: 0,
      // Sauvegarde du joueur (§17.5) : enregistrement de fin de manche ('', 'saving', 'ok', 'fail'), message de la
      // fiche, choix « Jouer en invité » (gardé), connexion de développement absente du serveur ('off'), envoi en cours.
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.6) : « Jouer en invité » (store guest) DEPRECATED 2026-12, une ancienne valeur
      //   true est ignorée : le compte du téléphone se crée seul. deviceWhy : pourquoi ce téléphone joue en invité
      //   ('storage', 'off', 'fail'), vide sinon.
      saveState: '', saveMsg: '', guest: false, deviceWhy: '', devLogin: '', signing: false,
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
      cause: null, autoEnds: 0, autoTimer: 0, wakeTimer: 0, wakeSince: 0, lastSave: null,
      // Q1-17 : pause reçue de l'hôte ({ on, by, wait, count } ou null), dernier envoi du chef, chef connu (pid ou null) :
      // data.pre n'existe pas en manche, le chef y est celui de la dernière avant-partie.
      pause: null, pauseAt: 0, chef: null,
      // Q1-16 : minuteur de l'onglet caché, `away` vrai parti. Q1-21 : minuteur du relevé, aller-retour direct lissé.
      awayTimer: 0, awaySent: false, rttTimer: 0, rttDirect: null,
      // Q1-22 : départ de chaque entrée numérotée (performance.now), délais geste-pas mesurés (ms).
      sentAt: new Map(), acks: [],
      // 2.13.1 (S21, réseau F) : heure performance.now() du dernier accusé `ack` reçu par le canal (0 : aucun).
      ackAt: 0,
      // Q1-23 : `durable` de /api/health (null : inconnu, la manette garde ses mots d'avant), demandé une fois.
      durable: null, durableAsked: false,
      // Q1-15 : dernier choix d'aides redit à l'hôte (salle, jeu, pid, valeur), pour ne pas le redire à chaque phase.
      aidSent: '',
      // Q1-20 : '' (joueur), 'ask' (join watch parti) ou 'on' (spectateur sans siège).
      watching: '',
      // Ce que lit un spectateur : jeu et phase de la salle.
      game: null, phase: '',
      // §92 : il regarde parce que le groupe est complet, et entre dès qu'une place se libère.
      next: false,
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
        if (!data && !index) window.addEventListener('online', wantIndex, { once: true })
        if (!data || index) return
        index = data
        officials.clear()
        refreshLook()
        renderJoin()
        if (root.dataset.screen === 'brief' && state.game) renderBrief()
        else drawPre()
        if (root.dataset.screen === 'over') renderOver()
        // Grille des jeux de l'hôte (fillGames) : redessinée dès que l'index donne leurs couvertures.
        if (group.now) renderGroup()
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
      view.name.placeholder = ''   // 2.13.3 (E6) : « Pseudo » est écrit juste au-dessus, il ne se redit pas dedans.
    }
    function callField(input, gesture) {
      uncall()
      if (gesture || !touchOnly()) { input.focus(); return }
      ;(input === view.code ? codeBox : input).classList.add('is-call')
      // Court : « Pseudo » est déjà écrit au-dessus, et la phrase entière débordait d'un champ de 262 px (mesuré).
      if (input === view.name) view.name.placeholder = 'Touche ici'
    }

    // Thème à poser (§18.5, v1.9) : avant de rejoindre, celui du jeu du QR ; ensuite, celui de la fiche du jeu choisi.
    // NOTE 2026-12 : le relais redit info.theme seulement s'il a la forme exacte de la v1.8 ; avec theme.players, il le
    //   retire en entier. Pour un jeu officiel plat, celui de l'index le remplace, ou lui prête ses couleurs de joueurs.
    function gameTheme() {
      if (!state.joined) return joinSlug && officialOf(joinSlug) ? officialOf(joinSlug).theme : null
      const game = state.game
      if (!game || !game.info || root.dataset.grid === '1') return null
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
      // Jeu à Skins (§87) : ses deux premières couleurs, comme à l'écran ; aucun néon ne les nomme.
      if (!sides && state.cast && state.cast.skins) return state.cast.colors[side]
      return sides ? sides[side] : seatColor(Object.keys(COLOR_NAMES)[side])
    }
    let readyTimer = 0
    let legendTimer = 0
    // Au tour par tour, les 5 s des légendes attendent la première main du joueur dans la manche (runLegends).
    let legendWait = false
    let countTimer = 0
    // Relais coupé : silence sur les deux chemins (§14.3), la manette reprend après « joined ». NOTE 2026-12 (2.13.1,
    //   S21, PROTOCOL §45.4) : sauf canal direct ouvert et hôte entendu depuis peu (canalAlone) ; l'entrée continue alors
    //   par le canal seul, au même numéro. Avant, le perso restait figé de la coupure au joined, lien direct marchant.
    const sender = createSender((s, n) => {
      if (!state.link) return
      const alone = !state.linkUp
      if (alone && !canalAlone()) return
      // Q1-22 : l'accusé `ack` ne revient que par le canal ; sans canal ouvert, rien à mesurer.
      if (state.direct && state.direct.isOpen) noteSent(n)
      // Le canal d'abord, c'est le chemin court ; le relais reste le tronc et reçoit sa copie, au même numéro.
      if (state.direct) state.direct.input(n, s)
      if (!alone && relayCopy(s)) state.link.send({ t: 'in', s, n })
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
    /* NOTE 2026-12 (2.13.1, perf/manette.md §6 n° 6) : avec &net=1 seulement, la manette compte ses images de plus de
       50 ms (long-animation-frame) pendant la manche, pour savoir ce que vivent les vrais téléphones du groupe ; le
       relevé se lit hors manche sur la ligne du lien. Remis à zéro à chaque manche (applyPhase). Un navigateur sans ce
       type d'entrée (Safari, Firefox) ne relève rien. */
    const slow = { n: 0, max: 0 }
    if (netWatch && typeof PerformanceObserver === 'function') {
      try {
        new PerformanceObserver((list) => {
          if (state.phase !== 'playing') return
          for (const e of list.getEntries()) { slow.n += 1; slow.max = Math.max(slow.max, e.duration) }
        }).observe({ type: 'long-animation-frame', buffered: false })
      } catch (err) { /* type inconnu de ce navigateur : pas de relevé */ }
    }
    // 2.13.3 (E25, PROTOCOL §82.2) : images par seconde de ce téléphone pendant la manche, avec &net=1 seulement.
    const pace = { from: 0, n: 0, ips: 0 }
    if (netWatch && typeof requestAnimationFrame === 'function') {
      const count = (t) => {
        requestAnimationFrame(count)
        if (state.phase !== 'playing' || document.visibilityState !== 'visible') { pace.from = 0; return }
        if (!pace.from) { pace.from = t; pace.n = 0; return }
        pace.n += 1
        if (t - pace.from >= 2000) { pace.ips = Math.round((pace.n * 1000) / (t - pace.from)); pace.from = t; pace.n = 0 }
      }
      requestAnimationFrame(count)
    }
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
    // v1.16 (§31.6) : `betTo` tient la même valeur que `bet` (la mise du chef) ; un nombre tapé remplace les pas en file.
    // NOTE 2026-12 (2.13.1, S36, S33) : `replay` (Rejouer avec les mêmes options) attend comme `go` ; `betOpen` tient la
    //   somme du pari comme `bet` tenait la mise.
    const wantKey = (p) => (p.k === 'opt' ? 'opt:' + p.v[0] : p.k === 'go' || p.k === 'back' || p.k === 'jump' || p.k === 'replay' ? 'nav'
      : p.k === 'betTo' || p.k === 'betOpen' ? 'bet'
        // NOTE 2026-12 (2.13.3, E2, §68) : deux places réglées ou libérées de suite partent toutes les deux ; sous la seule
        //   clé `bot` ou `drop`, le second geste effaçait le premier encore en file.
        : p.k === 'bot' && p.v !== true ? 'bot:' + p.v[0] : p.k === 'drop' ? 'drop:' + p.v.join(':') : p.k)

    // S21 (§45.5) : dernière « Revanche » touchée relais coupé ({ v, at }), envoyée au joined (onJoined).
    let heldRematch = null
    function sendPick(k, v) {
      if (!state.joined) return false
      // NOTE 2026-12 (2.13.1, S21, PROTOCOL §45.5) : « Revanche » touchée pendant une reprise du relais était refusée sans
      //   un mot. Elle est gardée (la dernière valeur) et part au joined, si l'écran est encore au podium sous
      //   PICK_HOLD_MS ; les autres choix restent refusés, ils dépendent de l'écran du moment.
      if (!state.linkUp) {
        // NOTE 2026-12 (2.13.2, chasse rf-manette-miroir D4) : un geste jeté lien coupé (Rejouer, Modifier les options,
        //   Suivant…) vibre comme une sélection vide, au lieu de ne rien faire en silence ; le bandeau « Connexion
        //   perdue » dit déjà pourquoi. Pas gardé comme la revanche : lancer une manche ou rouvrir les options au retour
        //   du lien, sur un écran qui a peut-être changé, surprendrait. `aid` est redit seul par renderAids : pas de vibreur.
        if (k !== 'rematch') {
          if (k !== 'aid') shake(MIX_BUZZ_MS)
          return false
        }
        heldRematch = { v, at: Date.now() }
        return true
      }
      // Deux variations de même sens encore en file se fondent tant qu'elles tiennent dans ±100 : l'hôte borne la mise à
      // chaque variation, et deux pas de même sens bornés l'un après l'autre donnent la même mise que leur somme.
      const last = picks[picks.length - 1]
      if (k === 'bet' && last && last.k === 'bet' && Math.sign(last.v) === Math.sign(v) && Math.abs(last.v + v) <= 100) {
        last.v += v
        return true
      }
      if (picks.length >= PICK_QUEUE_MAX) return false
      // v1.10 : deux échanges de suite comptent tous les deux (comme les pas de mise) ; ils ne se remplacent pas.
      // NOTE 2026-12 (2.13.3, E2) : un clic, une IA : deux ajouts de suite ne se fondent pas non plus.
      if (k !== 'bet' && k !== 'swap' && k !== 'move' && !(k === 'bot' && (v === true || v[0] === 'e'))) {
        // NOTE 2026-12 (2.13.1, S58) : une case à crans part seule (« case:cran », « case:0 ») : deux cases différentes du
        //   même set restent toutes deux dans la file, une seule ne dirait pas l'autre.
        const caseOf = (x) => (x.k === 'opt' && typeof x.v[1] === 'string' && state.pre
          && state.pre.optDefs.some((d) => d.key === x.v[0] && d.steps) ? x.v[1].split(':')[0] : null)
        const i = picks.findIndex((p) => wantKey(p) === wantKey({ k, v }) && caseOf(p) === caseOf({ k, v }))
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
      hostValue = statShown(key, hostValue)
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
      // NOTE 2026-12 (S90, S100) : à l'étape Stats, l'écran applique un pick opt de stat aux seuls persos allumés (il
      //   tient la sélection) ; sélection vide : rien ne part.
      const targets = k === 'opt' && Array.isArray(v) ? statTargetsFor(v[0]) : null
      if (targets && !targets.length) return shake(MIX_BUZZ_MS)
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
      view.skipLong.textContent = skipping ? 'Jouer la prochaine partie' : 'Passer la prochaine partie'
      view.skipShort.textContent = skipping ? 'Je joue' : 'Passer une partie'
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
        view.benchLeft.textContent = 'Partie en cours'
        return
      }
      const gone = Date.now() - left.at
      const s = Math.max(0, left.secs - Math.floor(gone / 1000))
      view.benchLeft.textContent = 'Prochaine partie dans ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' au plus'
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
      view.go.textContent = label || 'Jouer'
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
    // back : la page revient au premier plan, où le système a déjà lâché le verrou ; on le redemande sans délai (2.14.1).
    function keepAwake(back) {
      if ((wakeLock && !wakeLock.released) || !navigator.wakeLock || document.hidden) return
      if (back !== true && Date.now() - wakeAskedAt < SCREEN_LOCK_RETRY_MS) return
      wakeAskedAt = Date.now()
      try {
        navigator.wakeLock.request('screen').then((lock) => {
          wakeLock = lock
          lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null })
        }, () => { /* refusé (économie d'énergie) : la manette reste utilisable */ })
      } catch (err) { /* idem */ }
    }

    // NOTE 2026-12-25 (2.14.4, D-483, demande du propriétaire) : le plein écran ne vient plus que du bouton de l'aide. Demandé
    //   d'office à « Jouer », il faisait afficher par Android « Pour quitter le plein écran, faites glisser… » : ce message est au
    //   navigateur, aucune page ne peut le cacher ni l'écourter.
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
    // Habillage Arcadian à l'ouverture, retro.css téléchargé d'avance sans s'appliquer (paintRetro).
    paintRetro(root, false, document)
    function applyTheme() {
      const theme = gameTheme()
      const off = !state.joined && joinSlug ? officialOf(joinSlug) : null
      const title = !theme ? '' : state.joined ? state.game.title : off ? off.title : ''
      // NOTE 2026-12-19 (2.13.1) : Rétro pour un petit jeu pixel choisi, et lui seul (paintRetro) ; tout le reste est à
      //   Arcadian (base.css) ou au jeu (theme). Un jeu plat sans theme (Studio) reste à Arcadian, jamais en Rétro.
      const game = state.joined ? state.game : null
      const retro = Boolean(!theme && game && game.info && !game.info.flat && root.dataset.grid !== '1')
      const key = theme ? JSON.stringify([theme, title]) : retro ? 'retro' : ''
      if (key === state.themeKey) return
      state.themeKey = key
      state.theme = theme
      paintRetro(root, retro, document)
      paintTheme(root, theme, window)
      paintSeat()
      const chars = Array.from(title)
      view.logoText.textContent = !theme ? '' : chars.length > LOGO_MAX ? chars.slice(0, LOGO_MAX - 1).join('').trim() + '…' : title
      view.brand.hidden = Boolean(theme)
      document.title = theme ? 'Manette | ' + title : pageTitle
      // Barre du navigateur (Android) au fond du jeu plutôt qu'au noir bleuté d'Arcadian.
      if (barMeta) barMeta.setAttribute('content', theme ? theme.colors.bg : barColor)
      mirror.theme(theme)
    }

    // Commande de direction d'une disposition : 'keys' si le joueur a choisi les boutons, sinon le joystick (S29) ; ''
    //   sans direction, ou face à un pad.js d'avant gardé en cache qui ne connaît aucun style (sa propre zone).
    function dirPick(controls) {
      const shape = controls ? globalThis.ArcadianPad.LAYOUTS[controls] : null
      if (!shape || !shape.dir || !padStyles().includes('stick')) return ''
      return state.dirPicks[shape.dir] || 'stick'
    }

    // Direction que donne un toucher de la bascule : la suivante de DIR_STYLES, en boucle ; 'keys' rend à un jeu à croix
    // ou à gauche/droite ses flèches d'origine.
    function nextDirStyle() {
      const list = padStyles().filter((s) => Object.hasOwn(DIR_LOOKS, s))
      return list[(list.indexOf(dirPick(state.controls)) + 1) % list.length] || 'stick'
    }

    // NOTE 2026-12 (2.13, demande du propriétaire du 19/12, A.md n° 15) : rythme de la manche pour la pile B/A de pad.js.
    // Le mode choisi décide (variants[id].mode, Plateau de Boom Royal), sinon le rythme du jeu ; 'mixed' garde B en haut
    // (ses phases en temps réel en ont besoin comme action). Le mode est retenu de data.pre, absente en manche ; qui
    // rejoint en pleine manche sans l'avoir vu prend le rythme du jeu, ou 'turns' dès qu'un tour lui arrive.
    function deckRhythm() {
      const info = state.game && state.game.info
      if (!info) return ''
      const v = state.playVariant && info.variants ? info.variants[state.playVariant] : null
      const mode = (v && v.mode) || info.mode || (state.tour ? 'turns' : '')
      return mode === 'turns' ? 'turns' : ''
    }

    function syncRhythm() {
      const r = deckRhythm()
      if (state.deck) state.deck.setRhythm(r)
      if (state.trial && typeof state.trial.setRhythm === 'function') state.trial.setRhythm(r)
    }

    // Commandes de la manche et de l'essai (§15.5) : disposition du jeu, légendes de sa fiche, direction du joueur.
    function mountDecks(labels) {
      if (state.deck) state.deck.destroy()
      if (state.trial) state.trial.destroy()
      state.deckStyle = dirPick(state.controls)
      state.deck = createDeck(view.deck, state.controls, sender, labels, state.deckStyle, quality.sens / 100, deckRhythm())
      root.dataset.wide = state.deck.wide ? '1' : '0'
      // Essai (§15.5) : la même disposition et les mêmes légendes, dont rien ne part (aucun lien avec l'émetteur).
      // NOTE 2026-12-25 : et la même sensibilité, sinon l'essai ne dit pas ce que fera la partie.
      const opts = { labels, rhythm: deckRhythm(), sens: quality.sens / 100 }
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
      state.dirPicks[shape.dir] = dirKept(style)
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
        view.styleGo.replaceChildren(icon(next, DIR_LOOKS[next].icon))
      }
      const label = canStyle ? DIR_LOOKS[next].say : ''
      view.styleGo.setAttribute('aria-label', label)
      // 2.13.1 : le dessin de ce qu'on obtient en touchant (croix de boutons ou joystick), le mot à côté.
      // Avant la pose des visuels (début du montage), le mot seul, comme avant.
      if (view.tryStyleText) {
        view.tryStyleText.textContent = label
        if (canStyle) setOptPic(view.tryStyle.querySelector('.pad-opt__lead'), DIR_LOOKS[next].pic)
      } else view.tryStyle.textContent = label
      view.inviteGo.hidden = !canInvite()
      // Le bandeau étroit cède de la place au bouton (controller.css).
      if (canInvite()) root.dataset.invite = 'on'
      else delete root.dataset.invite
      view.tools.style.display = view.inviteGo.hidden && view.styleGo.hidden && view.foldGo.hidden ? 'none' : 'flex'
    }

    /* Pliant déplié (§18.7, recherche-pliants.md) : la manette tient sur une moitié, loin du pli. Deux segments annoncés
       (livre entrouvert, window.viewport.segments, Chrome 138) donnent l'axe du pli ; à plat, un pliant n'en annonce
       qu'un, comme une tablette, d'où la forme de l'écran entier (FOLD_SHAPES), sur Android et au doigt seulement.
       Rend null, ou { side, lock, sure } : side, la moitié ('bottom' sous un pli horizontal, 'right' à côté d'un pli
       vertical) ; lock, l'orientation où le pli est horizontal ; sure, la moitié vaut d'office. NOTE 2026-12-25 (D-483) : aussi
       hors du plein écran, où l'on joue désormais : la barre du navigateur est en haut, la moitié du bas reste sous le pli. */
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
      // Dans l'onglet, rien ne couche un carré tenu debout : une moitié d'office y serait une colonne étroite ; « Une moitié »
      //   reste au bandeau.
      return { side: across ? 'bottom' : 'right', lock: kind === 'square' ? 'landscape' : 'portrait', sure: across || Boolean(document.fullscreenElement) }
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
    // Groupe (§12.4) : un siège en attente, ou sans jeu choisi, n'émet rien ; une saisie ouverte (§13.2) non plus.
    const seated = () => Boolean(state.game && state.deck && !state.bench)

    function armInput() {
      if (!state.joined || state.away || !inPlay() || document.hidden || waitingTurn() || !seated() || askPanel.isOpen()) return
      // D-407 : sous la feuille « Inviter », rien ne part, même si un tour ou un retour de lien arrive.
      if (inviteOpen()) return
      // Q1-17 : partie en pause ou reprise en décompte, rien ne part avant le « 0 » de l'hôte.
      if (pauseShown()) return
      state.deck.setEnabled(true)
      if (!state.linkUp) return
      // §80.5 : le relais a pu oublier l'entrée (neutre posé à la coupure) ; la première d'une reprise y repart toujours.
      relayLast.s = null
      sender.resume()
    }

    // Groupe durable (§12.6) : l'hôte est parti (changement de jeu, page rechargée), le relais garde la place. Rien à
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
    // « Tu joueras à la prochaine partie » s'y lisait chez ceux qui allaient justement la regarder. Pendant une manche,
    // le banc est celui de la manche en cours : ce texte-là y reste juste (écran pad-bench).
    function renderWait() {
      const game = state.game
      // v1.16 (S7, §40.4) : dans un groupe, on sait qui choisit ; sans `grp`, la phrase d'avant.
      const lead = !game && inGroup() ? leadMember() : null
      // NOTE 2026-12 (2.13.3, E6) : trois à cinq mots ; la couronne dit déjà qui est l'hôte.
      view.waitInfo.textContent = !game ? (!inGroup() ? 'Choisis le jeu sur l’écran'
        : group.now.kind === 'practice' || group.now.opts.one ? 'Le jeu arrive'
        : isLead() ? 'Choisis le jeu' : (lead ? lead.name : 'L’hôte') + ' choisit le jeu')
        : !state.bench ? 'Regarde l’écran'
          : inPlay() ? BENCH_ROUND : BENCH_NEXT
      view.waitGame.textContent = game ? game.title : ''
      view.benchGame.textContent = view.waitGame.textContent
      root.dataset.seat = !game ? 'choosing' : state.bench ? 'bench' : 'in'
      // Au banc pendant une manche : rappel des légendes et essai local, seulement avec la fiche du jeu.
      const info = game && game.info
      view.benchKeys.textContent = info ? legendLine(game.controls, info.pad, state.deckStyle) : ''
      view.benchKeys.hidden = !view.benchKeys.textContent
      view.benchTry.hidden = !info
      renderGroup()
    }

    /* Fiche, essai et prêt (§15.5). « Je suis prêt » n'existe que si le relais garde le prêt (joined.ready) et hors
       banc ; le relais ne l'accepte qu'au salon et sur le podium. */
    // NOTE 2026-12 (2.13.1, S41) : plus personne ne dit « prêt » : l'hôte lance dès l'effectif minimum. « Je suis prêt »,
    //   « Prêt ! » et la fiche abrégée qui les portait ne se montrent plus (DEPRECATED 2026-12 : sendReady, setReady,
    //   readyState et noteRules restent, muets, jusqu'à l'accord du propriétaire ; aucun bouton ne les appelle plus).
    const canReady = () => false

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
      // NOTE 2026-12 (2.13.1, S38, S33) : une page d'options du plan et le pari ont leur propre disposition ; les règles
      //   « reglages » et « mises » d'avant (tuiles de 150 px, deux colonnes) les feraient déborder à 360 × 640.
      const st = state.pre.step
      const paged = state.pre.plan && PAGE_STEPS.includes(st) && st !== 'terrain'
      root.dataset.lean = state.phase === 'over' ? 'podium' : paged ? 'pages' : st === 'mises' && state.pre.pari ? 'pari' : st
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
      const scenesKey = JSON.stringify([info.coop, info.format, singleRound(info), info.stages, info.mode, info.turn])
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
      // NOTE 2026-12-23 (revue du correctif D1) : leanBrief d'abord, il pose view.saveStepOff que renderSave lit ; dans
      //   l'autre ordre, le panneau de progression restait caché à la première image de l'accueil et des mises.
      leanBrief(info, step, ready)
      renderSave()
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
        view.cardFacts.textContent = factsOf(info, true, state.stageWord)
      }
      const variant = state.pre && state.pre.variant
      const art = !lean || where === 'accueil' ? artUrl('cover')
        : where === 'pret' ? (variant && artUrl('mode:' + variant)) || artUrl('cover') : ''
      setArt(view.cardArt, art)
      // Ce que renderBrief ne remontre pas lui-même, caché par une étape précédente.
      view.cardVariant.hidden = view.cardTagline.hidden = view.cardFacts.hidden = false
      view.saveStepOff = false
      if (!lean) return
      const at = (...wheres) => wheres.includes(where)
      view.cardVariant.hidden = true
      // NOTE 2026-12 (2.13, SPEC §28.5) : l'accueil montre la couverture seule ; aux Prêts, le but en une ligne sous
      //   l'image du mode, sans faits ni puces (ils sont dans « ? » et dans la pause).
      view.cardTagline.hidden = true
      view.cardScenes.hidden = true
      view.cardAim.hidden = !at('pret')
      view.cardFacts.hidden = true
      view.cardChips.hidden = true
      view.cardTips.hidden = true
      view.saveStepOff = !at('accueil', 'mises')
      if (view.saveStepOff) view.save.hidden = true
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

    // Marque d'un jeu dans une salle : un autre groupe, même des jours après, redonne la fiche entière.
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
    /* Un compte, deux écrans (2.14.0, D-409, SPEC §63, PROTOCOL §90) : ce qu'on ouvre ici pour le LIRE se montre sur
       l'ordinateur du même compte, et ce téléphone garde sa forme courte. Sans ordinateur, ou s'il se tait, tout reste ici.
       Page gardée en cache sans panels.js : la manette d'avant. */
    const PAN = globalThis.ArcadianPanels || null
    // 2.14.2 (D-467, PROTOCOL §97) : « On se connaît ? », et la réponse de l'hôte. Fichier absent (page d'avant en cache) :
    //   rien ne se propose, le reste marche.
    const refound = globalThis.ArcadianRetrouver ? globalThis.ArcadianRetrouver.mount(root, {
      call: (method, path, body) => player.call(method, path, body, (player.current() || {}).token),
      // Le relais ne connaît le compte qu'après `fac` : la preuve du Skin est donc la dernière chose attendue.
      who: () => {
        const me = player.current()
        const g = group.now
        if (!state.joined || !state.linkUp || state.pc || state.team != null || !g || g.kind !== 'group' || !me || me.kind !== 'device') return null
        if (!face.pass || face.token !== me.token) return null
        // `*` : le relais sait son compte, dit juste après son arrivée ; avant, le serveur ne sait pas qui il a connu.
        const faces = g.faces || {}
        return { id: player.idOf(me.token), room: state.code, mates: g.members.filter((m) => m.on && m.pid !== state.pid).map((m) => m.pid + (faces[m.pid] === undefined ? '' : '*')) }
      },
      live: () => inPlay(),
      free: () => !sheetUi && root.dataset.help !== 'on' && !state.signing,
      lead: () => isLead(),
      send: (msg) => { if (!state.link || !state.linkUp) return false; state.link.send(msg); return true },
      toast: (text) => toast(text),
      face: (id, color) => {
        const L = skinLib()
        const s = L ? L.LIST.findIndex((x) => x.id === id) : -1
        return s < 0 ? '' : skinUrl(s, color === null || !L.COLORS[color] ? L.LIST[s].ref : color)
      },
      closeSheet: () => closeSheet(),
      adopt: (name, sure) => takeFound(name, sure),
    }) : null
    const foundSync = () => { if (refound) refound.sync() }
    // Le compte retrouvé devient celui de ce téléphone : pseudo, or, grade, Skin, réglages et base d'or, sans recharger.
    async function takeFound(name, sure) {
      await pushChain
      if (player.owes()) await player.flushOutbox()
      const got = await player.reopenDevice()
      if (!got.ok) return ''
      const said = cleanName(name)
      // NOTE 2026-12-25 (D-467) : la place d'avant, rendue plus vite que cette réponse, a déjà mis ce pseudo au bandeau
      //   (wearSeat) sans le garder : au groupe suivant, le téléphone revenait sous le nom tapé en arrivant.
      if (said && (sure || got.moved)) {
        if (said !== state.name) relayWrite('name', { t: 'name', name: said }, said)
        castRenamed(said)
      }
      if (!got.moved) return 'same'
      // La dernière manche a été jouée par ce compte, sous son numéro d'avant : ses écritures en retard le suivent.
      const kept = store.get('plays')
      if (kept && kept.id === got.was) store.set('plays', Object.assign({}, kept, { id: got.now }))
      Object.assign(state, { deviceWhy: '', saveMsg: '' })
      pulledFor = ''
      pullSave()
      renderSave()
      castAfter()
      syncCfg(true)
      return 'moved'
    }
    const pan = PAN ? PAN.pad({ send: (m) => { if ((state.joined || quality.watching === 'on') && state.linkUp && state.link) state.link.send(m) }, onpc: () => renderTools() })
      : { pc: 0, on: () => false, open: () => false, close() {}, stop() {}, again() {}, set() {}, hear() {} }
    // « Affiché sur ton ordinateur » sous un titre ou un bouton déjà là ; retiré du document plutôt que caché, sa feuille
    // le pose en flex et l'attribut hidden n'y ferait rien.
    function noteAfter(node, on) {
      const next = node.nextElementSibling
      const has = Boolean(next && next.classList.contains('panel-away__said'))
      if (on && !has) node.after(PAN.note(document))
      else if (!on && has) next.remove()
    }
    const isChef = () => Boolean(state.pre && state.pid !== null && state.pre.chef === state.pid)
    const myProfile = () => (state.pre && state.pid !== null ? state.pre.profiles[String(state.pid)] || null : null)
    const put = (parent, tag, className, text) => parent.appendChild(el(tag, className, text))

    // NOTE 2026-12-19 (2.13.1) : visuel d'une option d'Arcadian (manifeste lu par loadOptions). L'image est décorative
    //   (alt vide) : le nom et la valeur en mots restent à côté, pour les lecteurs d'écran et les tests par le texte.
    let arcArt = null
    function optPic(parent, key, cls) {
      const img = put(parent, 'img', 'pad-opt__pic' + (cls ? ' ' + cls : ''))
      Object.assign(img, { alt: '', decoding: 'async', width: 64, height: 64 })
      img.dataset.opt = key
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; imageAgain(img, img.getAttribute('src'), () => { img.hidden = true }) })
      img.addEventListener('load', () => { img.style.visibility = ''; img.hidden = false })
      fillOptPic(img)
      return img
    }
    function fillOptPic(img) {
      const src = arcArt ? arcArt[img.dataset.opt] : ''
      if (src && img.getAttribute('src') !== src) img.src = src
      // Manifeste en route : la place reste gardée (rien ne saute à son arrivée) ; clé absente : l'image s'efface.
      img.style.visibility = src ? '' : 'hidden'
      img.hidden = Boolean(arcArt && !src)
    }
    const readOptions = () => loadOptions().then((map) => {
      arcArt = map
      // Aucun dessin après les reprises : le téléphone est hors ligne. Il les redemande dès que le réseau revient.
      if (!optionsLoad) window.addEventListener('online', readOptions, { once: true })
      for (const img of document.querySelectorAll('img[data-opt]')) fillOptPic(img)
      // Replis de l'avant-partie (repliUrl) : l'étape en cours se redessine avec eux.
      if (state.pre && preUi.update) preUi.update(state.pre)
    })
    readOptions()
    // Nouveau mot d'un bouton qui porte un dessin en tête : le dessin reste.
    function keepLead(button, text) {
      const img = button.querySelector('.pad-opt__lead')
      button.textContent = text
      if (img) button.insertBefore(img, button.firstChild)
    }
    // Visuel posé en tête d'un bouton existant (Quitter, Céder, Rejoindre…), avant son texte.
    function optLead(button, key) {
      const img = optPic(button, key, 'pad-opt__lead')
      button.insertBefore(img, button.firstChild)
      button.classList.add('has-opt')
      return button
    }
    optLead(view.grpLeave, 'groupe.quitter')
    // Réglages de la manette (« ? ») : chaque taille de texte montre « Aa » à sa taille, la sensibilité sa course de
    // joystick, l'autorisation des écrans distants son écran allumé ou barré ; joystick ou boutons et pliant de même.
    for (const b of view.textSizes) optLead(b, 'manette.texte.' + b.dataset.size)
    optLead(view.helpFull, 'ecran.plein-ecran.oui')
    view.sensPic = optPic(view.helpSens, 'manette.sensibilite.moyenne', 'pad-help__pic')
    view.helpSens.insertBefore(view.sensPic, view.sensLess)
    view.remotePic = optPic(view.remoteAllow, 'manette.distants.oui', 'pad-opt__lead')
    view.remoteAllow.insertBefore(view.remotePic, view.remoteAllow.firstChild)
    // Podium et fiche de progression : chaque geste avec son dessin (rejouer, groupe, changer de jeu ou de mode,
    // revanche ; progression gardée ou invité, se déconnecter, effacer).
    for (const [b, key] of [[view.overReplay, 'fin.rejouer'], [view.overLobby, 'fin.groupe'], [view.overGrid, 'fin.changer-jeu'],
      [view.overRemode, 'fin.options'], [view.overRematch, 'fin.revanche'], [view.saveOut, 'manette.deconnexion'],
      [view.saveErase, 'manette.effacer'], [view.saveEraseYes, 'commun.effacer'], [view.saveGuest, 'manette.progression.invite'],
      [view.saveBack, 'manette.progression.google']]) optLead(b, key)
    view.tryStyle.textContent = ''
    optLead(view.tryStyle, 'manette.style.joystick')
    view.aidsPic = optPic(view.aidsBoost, 'avant.aide.cran', 'pad-help__pic')
    view.aidsBoost.insertBefore(view.aidsPic, view.aidsBoost.firstChild)
    optLead(view.aidsAutoGo, 'avant.equilibrage.non')
    view.tryStyleText = put(view.tryStyle, 'span', 'pad-try__style-text')
    renderTools()
    // Pique une clé du manifeste sur une image déjà posée (état qui change : oui ou non, joystick ou boutons…).
    function setOptPic(img, key) {
      if (!img || img.dataset.opt === key) return
      img.dataset.opt = key
      fillOptPic(img)
    }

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
    //   btn--primary : aux Paris de l'hôte, « Je mise » et « Suivant » faisaient deux aplats identiques.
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
    // NOTE 2026-12-19 (2.13.1, demande 2 du propriétaire ; SPEC §28.4 Z18) : repli générique du SDK pour une option de jeu
    //   sans art : un dessin parlant du manifeste des options (avant.repli.*) plutôt que la seule initiale. Oui ou non :
    //   le dessin allumé ou éteint et barré ; un nombre : chrono, cœurs, manches ou vitesse si la clé ou le nom le disent,
    //   sinon des crans ; un choix, un texte, une couleur, des cases : leur dessin. L'initiale reste dessous si rien ne vient.
    const REPLI_WORDS = [
      [/dur|time|temps|chrono|minute|seconde|clock/i, 'duree'], [/vie|live|heart|coeur|cœur|pv\b|hp\b/i, 'vies'],
      [/manche|round|partie|match|win/i, 'manches'], [/vit|speed|pace|rapid/i, 'vitesse'],
    ]
    function repliUrl(def, v) {
      // NOTE 2026-12 (2.13.3, E16, SPEC §46.10) : une statistique sans image se compte quand même, par le picto de son sens,
      //   comme sur l'écran (optionIcon).
      const kernel = globalThis.ArcadianKernel
      if (def && def.stat && kernel && typeof kernel.statTileSvg === 'function') {
        const tint = state.theme && state.theme.picto && state.theme.picto[(kernel.STAT_PICTO || {})[def.stat] || def.sp]
        const svg = kernel.statTileSvg(def.sp || def.stat, v, tint || undefined)
        if (svg) return 'data:image/svg+xml,' + encodeURIComponent(svg)
      }
      if (!arcArt || !def) return ''
      let kind = { toggle: v === true ? 'oui' : 'non', choice: 'choix', text: 'texte', color: 'couleur', set: 'cases' }[def.type]
      if (def.type === 'range') {
        const said = def.key + ' ' + (def.label || '')
        const hit = REPLI_WORDS.find(([re]) => re.test(said))
        kind = hit ? hit[1] : 'nombre'
      }
      return kind ? arcArt['avant.repli.' + kind] || '' : ''
    }
    // Image d'un préréglage (n° 35) : celle du mode choisi d'abord, puis celle commune à tous les modes.
    const presetArt = (id) => {
      const mode = state.pre && state.pre.variant
      const kernel = globalThis.ArcadianKernel
      const off = state.game ? officialOf(state.game.slug) : null
      // Règle unique du noyau (ArcadianKernel.presetArt) ; la copie ne sert qu'à un noyau d'avant la 2.13.
      if (kernel && typeof kernel.presetArt === 'function') {
        const key = off && off.art ? kernel.presetArt(Object.keys(off.art), mode || '', String(id)) : null
        return key ? artUrl(key) : ''
      }
      return (mode && artUrl('preset:' + mode + '.' + id)) || artUrl('preset:' + id)
    }

    // Étapes de cette partie : sans modes, sans options ou sans mise, l'hôte saute l'étape, le compte aussi.
    // NOTE 2026-12 (2.13, D-09, A.md n° 41) : l'étape Mises compte aussi sans mise possible quand l'hôte envoie la table
    //   d'XP par place (`stakes` seul : personne n'a d'or, ou jeu à `grades` sans `bets`) ; buildBetStep la montre alors
    //   en seule colonne XP, sans boutons (« Enjeux : le grade »).
    // NOTE 2026-12 (2.13) : un hôte 2.12 n'a pas d'étape Préréglage et redit la liste des préréglages aux Réglages
    // (PROTOCOL §32.2) ; sa liste à cette étape-là suffit à ne pas compter une étape qu'il n'a pas.
    // NOTE 2026-12 (2.13.1, AV-30) : la manette comptait 8 étapes quand l'écran en jouait 7. La liste exacte de l'écran
    //   (data.pre.steps, ses étapes jouées) fait foi quand il la donne ; sinon on la déduit : Terrain avec data.pre.terrain,
    //   Règles s'il reste une option hors du Terrain (à l'étape Terrain, optDefs ne porte que les siennes, PROTOCOL §43),
    //   Préréglage seulement si un écran 2.13.0 la joue encore (DEPRECATED 2026-12).
    // NOTE 2026-12 (2.13.1, S41) : l'étape « Prêts » n'est plus jamais jouée (DEPRECATED 2026-12) : elle ne paraît dans la
    //   barre que si un écran d'avant la dit en cours. S38 : avec un plan (data.pre.plan), les étapes de pages sont
    //   celles du plan, dans l'ordre du catalogue, le même à l'écran, au téléphone et chez le visionneur.
    function preSteps(pre) {
      return preSteps0(pre).filter((s) => s !== 'pret' || s === pre.step)
    }
    const stepName = (pre, s) => { const e = pre && pre.plan ? pre.plan.find((x) => x.step === s) : null; return e ? e.label : PRE_STEP_NAMES[s] }
    // NOTE 2026-12 : le fil des étapes est fait de pastilles étroites ; un nom de plan trop long y serait rogné, on y
    //   garde alors son premier mot (« Bombes et mort » : « Bombes »), sinon le nom court du SDK, le nom entier restant
    //   en titre de l'étape.
    const stepShort = (pre, s) => {
      const e = pre && pre.plan ? pre.plan.find((x) => x.step === s) : null
      if (!e) return PRE_STEP_SHORT[s]
      if (e.label.length <= 12) return e.label
      const first = e.label.split(/\s+/)[0]
      return first.length >= 4 && first.length <= 12 ? first : PRE_STEP_SHORT[s]
    }
    const betShown = (pre) => pre.pari !== null || pre.bet !== null || Boolean(pre.stakes !== null && pre.grades && pre.grades.only)
    function preSteps0(pre) {
      if (pre.steps && pre.steps.includes(pre.step)) return pre.steps
      if (pre.plan) {
        const planned = pre.plan.map((e) => e.step)
        return PRE_STEPS.filter((s) => s === pre.step || s === 'accueil' || (s === 'mode' && pre.variants.length > 0)
          || (s === 'camps' && pre.camps !== null) || planned.includes(s) || (s === 'persos' && pre.cast !== null) || (s === 'mises' && betShown(pre)))
      }
      const t = pre.terrain
      const inTerrain = (d) => Boolean(t && (d.key === t.layout || t.parts.includes(d.key)))
      const before = PRE_STEPS.indexOf(pre.step) < PRE_STEPS.indexOf('reglages')
      return PRE_STEPS.filter((s) => s === pre.step || s === 'accueil' || s === 'pret' || (s === 'mode' && pre.variants.length > 0)
        || (s === 'camps' && pre.camps !== null) || (s === 'persos' && pre.cast !== null) || (s === 'terrain' && t !== null)
        || (s === 'prereglage' && pre.preset !== null && pre.preset.list && pre.step === 'prereglage')
        || (s === 'reglages' && (pre.optDefs.some((d) => !inTerrain(d)) || (t !== null && before) || (pre.preset !== null && !pre.preset.list)))
        // NOTE 2026-12 (2.13.1, AV-30) : l'écran envoie la table des enjeux même quand il saute les Mises (personne n'a
        //   d'or) ; seuls une mise (bet) ou la table d'XP seule (grades.only) disent qu'il les joue.
        || (s === 'mises' && betShown(pre)))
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
        renderOdds()
        renderSocial()
      } catch (err) {
        for (const node of [view.pre, view.preGo, view.preBack, view.overChef]) node.classList.add('hidden')
        setTimeout(() => { throw err })
      }
    }

    // NOTE 2026-12 (2.13.3, E12, SPEC §52, PROTOCOL §67) : le petit « i » des Objets et sa fenêtre, les mêmes qu'à l'écran
    //   (odds.js), pour tous les téléphones : regarder les chances ne règle rien. Noms et images : la légende du mode.
    let oddsWin = null
    function renderOdds() {
      const O = globalThis.ArcadianOdds
      if (!O) return
      const pre = state.pre
      const odds = pre && !view.pre.classList.contains('hidden') && PAGE_STEPS.includes(root.dataset.preView) ? pre.odds : null
      const on = O.place(view.preBody, odds ? odds.key : '', openOdds)
      if (!oddsWin) return
      if (on) oddsWin.update(odds.list)
      else oddsWin.close()
    }
    function openOdds() {
      const pre = state.pre
      if (oddsWin || !pre || !pre.odds) return
      const off = state.game ? officialOf(state.game.slug) : null
      const items = (off && off.items && (off.items[pre.variant] || off.items.base)) || []
      dropAway()
      // Une fenêtre remplacée rappelle aussi en se fermant : seule compte celle qui est encore ouverte.
      const gone = (w) => {
        if (oddsWin !== w) return
        oddsWin = null
        pan.close('chances')
      }
      const drop = () => {
        const was = oddsWin
        oddsWin = null
        if (was) was.close(true)
      }
      const show = (brief) => {
        drop()
        const list = (state.pre && state.pre.odds && state.pre.odds.list) || []
        const w = brief ? PAN.away(root, { title: PAN.WORDS.titles.chances, onclose: () => gone(w) })
          : globalThis.ArcadianOdds.open(root, { list, items, gold: pre.odds.or ? off && off.gold : null, coin: () => coinIcon(document.createElement('span')), artUrl, onclose: () => gone(w) })
        oddsWin = w
      }
      show(pan.open('chances', '', { show, shut: drop }))
    }

    /* §90 : une carte courte ne couvre pas l'étape, on peut toucher autre chose par-dessus. Elle s'en va d'abord : remplacée
       par le module, sa forme entière reviendrait sur ce qu'on vient d'ouvrir. */
    function dropAway() {
      if (oddsWin && pan.on('chances')) oddsWin.close()
      if (sheetUi && sheetUi.away) closeSheet()
    }

    function renderPre() {
      const pre = state.pre
      const chef = isChef()
      nextDrop()
      // Au podium (phase over), les deux boutons du chef deviennent « Rejouer » et « Retour au salon ». v1.11 : l'étape
      // bilan (le ralenti) vient avant lui, dans la même phase, avec le seul « Passer » du chef.
      const podium = state.phase === 'over'
      const bilan = Boolean(pre && podium && pre.step === BILAN)
      // NOTE 2026-12 (2.13, A.md n° 216) : l'écran choisit le prochain jeu ; podium, « Ton bilan » et leurs boutons
      //   (qui n'enverraient plus rien) cèdent la place à une seule phrase, sans bouton, pour le chef comme pour tous.
      const grid = Boolean(pre && pre.grid && (podium || state.phase === 'lobby'))
      const gridWas = root.dataset.grid === '1'
      root.dataset.grid = grid ? '1' : ''
      // NOTE 2026-12 (2.13.1, AV-22, S1) : la grille des jeux ouverte, c'est le retour au groupe : la manette quitte
      //   l'habillage du jeu d'avant (Rétro d'un petit jeu pixel, ou thème) pour celui d'Arcadian (gameTheme).
      if (grid !== gridWas) refreshLook()
      const busy = navBusy()
      // NOTE 2026-12-22 (tri-e2e-phone, SPEC §50.1, PROTOCOL §53.1 et §30.4) : les choix de l'hôte viennent APRÈS le
      //   BILAN, tous les trois ensemble. Pendant data.pre.recap, « Rejouer » et « Retour au groupe » se montraient seuls
      //   (« Modifier les options » attendait le podium) alors que l'écran les ignore (onPick : au BILAN, seul go compte) :
      //   deux boutons sans effet pendant 8 s, puis un troisième qui surgissait.
      view.overChef.classList.toggle('hidden', !(pre && chef && podium && !bilan && !grid && !pre.recap))
      // v1.16 (S7, §40.4) : « Changer de jeu » de l'hôte, sauf groupe bridé à un seul jeu ou grille déjà ouverte.
      // NOTE 2026-12 (2.13.1, S36, Y23) : « Changer de jeu » quitte le podium (DEPRECATED 2026-12) : le menu du groupe,
      //   où ramène « Retour au groupe », l'offre déjà ; une commande par action (S37).
      view.overGrid.classList.add('hidden')
      view.overReplay.disabled = view.overLobby.disabled = view.overRemode.disabled = busy
      // 2.13.3 (E2) : « Rejouer » ne complète plus par des IA ; sous l'effectif, il attend et dit pourquoi.
      const short = pre && chef && podium && !bilan && !grid && !pre.recap ? pre.lack || '' : ''
      if (short) view.overReplay.disabled = true
      renderLack(view.overLack, pre, short, true)
      const on = Boolean(pre && state.game)
      view.pre.classList.toggle('hidden', !on)
      if (!on) {
        view.preGo.classList.add('hidden')
        view.preBack.classList.add('hidden')
        view.playersGo.hidden = !inGroup()
        view.overGrid.classList.add('hidden')
        view.preCrumbs.hidden = true
        delete root.dataset.crumbs
        // Avant-partie quittée (manche) : le carrousel de l'étape efface son survol ; l'étape se refera au retour.
        if (castDrop('step')) preUi.key = ''
        // v1.15, perso : la feuille « Mon perso » reste ouverte au banc, en pleine manche (castAfter la tient).
        // NOTE 2026-12 (2.13.2, chasse manette C2 et N1) : la vue « Joueurs » d'un groupe (et son « Quitter le groupe »)
        //   ouverte à cette phase reste ouverte : un redessin sans `pre` (index des jeux arrivé, manche en cours) la
        //   refermait sous le doigt. Un changement de phase (départ de la manche) la ferme comme avant.
        const keepPlayers = sheetUi && sheetUi.kind === 'players' && inGroup() && sheetUi.phase === state.phase
        // 2.14.0 (§90) : de même un panneau du jeu, ouvert depuis l'aide en pleine manche : chaque tour redit la phase.
        const keepRead = sheetUi && sheetUi.pan === 'jeu' && sheetUi.phase === state.phase
        // 2.13.3 (E19) : la feuille de la croix vit à toute phase ; ses actions suivent (changer de jeu, quitter la manche).
        // NOTE 2026-12-24 (2.13.3, E46, parcours) : la connexion aussi, sinon chaque redite de l'écran (un arrivant,
        //   l'index des jeux) la fermait avant le toucher du bouton Google. Le départ de sa manche la ferme : il joue.
        // 2.14.0 (D-407) : la feuille « Inviter » de même : l'ouvrir en partie ne dépend d'aucune étape.
        if (exitOpen() || inviteOpen() || (accountOpen() && (sheetUi.phase === state.phase || !seated()))) sheetUi.update()
        else if (!sheetUi || (sheetUi.kind !== 'cast' && !keepPlayers && !keepRead)) closeSheet()
        // NOTE 2026-12 (2.13.2, V2-5e) : gardée, elle suit quand même la nouvelle data.pre (§23.5). Groupe sans jeu : la
        //   première phase de l'écran dit `chef` null (il n'a pas encore son `grp`), la suivante l'hôte ; la vue dessinée
        //   entre les deux restait sans « Fermer le groupe », « Inviter » ni « QR code » jusqu'au `grp` suivant.
        else if (keepPlayers) sheetUi.update(pre)
        delete root.dataset.preView
        delete root.dataset.paged
        return
      }
      const steps = preSteps(pre)
      // Audit 2.11.3, 19 : après l'étape Mode, la ligne d'étape rappelle le mode choisi, comme l'écran (ui.stepMode).
      const chosen = (pre.step === 'camps' || PAGE_STEPS.includes(pre.step) || pre.step === 'persos' || pre.step === 'mises') && pre.variants.length > 1
        ? pre.variants.find((v) => v.id === pre.variant) : null
      view.preStep.textContent = 'Étape ' + (steps.indexOf(pre.step) + 1) + ' sur ' + steps.length + ' · ' + stepName(pre, pre.step)
        + (chosen ? ' · ' + chosen.label : '')
      view.preStep.classList.toggle('hidden', podium)
      renderCrumbs(pre, chef, podium, steps, chosen)
      view.playersGo.hidden = false
      view.preCrown.classList.toggle('hidden', !chef)
      view.preLead.textContent = preLeadText(pre, chef, podium)
      // 2.13.3 (E6) : une tête sans mot ne garde pas sa ligne ; à 320 × 568, chaque ligne compte.
      showIf(view.preLead.parentNode, Boolean(view.preLead.textContent))
      renderHello(pre, chef, podium, steps)
      // Le mode compte dans la forme des Réglages (seules les tuiles du mode, v1.9) ; l'index lu, les images arrivent.
      const where = grid ? 'grille' : bilan ? BILAN : podium ? 'podium' : pre.step
      // NOTE 2026-12 (carrousel) : fitPre de l'hôte retire ou remet les `vh` des réglages selon la taille de data.pre,
      //   que les paires choisies font varier ; l'étape Persos, qui ne les montre pas, ne s'en refait plus (le carrousel
      //   repartait de zéro, couleur de présentation et confirmation perdues).
      const key = JSON.stringify([where, chef, state.bench, pre.variants, where === 'persos' ? '' : pre.optDefs, pre.bet !== null, Boolean(myProfile()),
        PAGE_STEPS.includes(where) ? [pre.variant, pre.plan] : '', Boolean(index), where === 'terrain' ? terrainShape(pre.terrain) : '',
        // v1.10 : la rangée des préréglages et les pastilles des camps changent la forme ; le choix allumé, non.
        (where === 'reglages' || where === 'prereglage') && pre.preset && pre.preset.list ? pre.preset.list.map((q) => q.id + (q.off ? '-' : '') + q.art) : '',
        where === 'camps' ? [pre.camps.sizes, pre.camps.order, pre.camps.names] : '',
        // v1.15, perso : les persos du jeu font le carrousel ; les paires prises, non (il se met à jour).
        where === 'persos' && pre.cast ? pre.cast.shapes : '',
        where === 'mises' && pre.bet ? pre.bet.camps : '', where === 'mises' ? pre.pari !== null : ''])
      if (preUi.key !== key) {
        castDrop('step')
        view.preBody.replaceChildren()
        delete view.preBody.dataset.crowd
        delete view.preBody.dataset.paged
        delete view.preBody.dataset.leaf
        // v1.14 : la vue « Joueurs » reste ouverte à toute étape ; une feuille de valeurs ou une explication se ferme.
        if (!sheetUi || (!['players', 'cast', 'exit', 'account', 'invite'].includes(sheetUi.kind))) closeSheet()
        // v1.14 (§23.3) : un hôte qui dit `teams` a l'étape « Équipes » ; un hôte 2.11 garde ses tailles (buildCamps).
        const camps = pre.camps && pre.camps.teams !== undefined ? buildTeams : buildCamps
        // NOTE 2026-12 (2.13.1, S10, S14) : plus de grille de préréglages ; un écran 2.13.0 qui dirait encore l'étape lit
        //   une phrase d'attente (buildPrereglage, DEPRECATED 2026-12, n'est plus appelée).
        // NOTE 2026-12 (2.13.1, S38) : une étape de pages (plan de l'écran) se pose en lignes de tuiles, tout visible
        //   sans défiler (buildPages) ; sans plan (jeu sans pages, écran d'avant), les Règles d'avant. S33 : le pari
        //   ouvert à tous (buildPari) quand l'écran dit la forme neuve, sinon l'étape Mises d'avant.
        const paged = pre.plan ? buildPages : buildReglages
        const build = { accueil: buildAccueil, mode: buildMode, camps, rythme: paged, terrain: buildTerrain, prereglage: buildPresetGone, reglages: paged, mort: paged, depart: paged, mises: pre.pari ? buildPari : buildBetStep, persos: buildPersos, pret: buildPret, bilan: buildBilan }
        preUi = { key, where: preUi.where, update: (grid ? buildGrid : podium && !bilan ? buildPodium : build[pre.step])(view.preBody, chef, pre) }
      }
      // NOTE 2026-12 (2.13, capture C2, E1 : « preView vide ») : posé à chaque passage, pas seulement quand l'étape se
      //   refait ; sorti de l'avant-partie (manche, banc) puis revenu à la même forme, la marque restait effacée.
      root.dataset.preView = where
      // NOTE 2026-12-24 (2.14.0, D-410) : étape de pages (plan de l'écran), lue par controller.css. data-lean garde le nom
      //   de l'étape dès que le jeu a une fiche (leanBrief) : les règles « pages » ne prenaient jamais, et celles des
      //   Réglages d'avant enfermaient, couché, toutes les cartes dans une colonne de 120 px.
      root.dataset.paged = pre.plan && PAGE_STEPS.includes(where) && where !== 'terrain' ? '1' : ''
      // Une autre étape (ou le podium) : on la voit depuis son haut, jamais au défilement de la précédente.
      if (preUi.where !== where) {
        preUi.where = where
        if (sheetUi && sheetUi.kind === 'tip') closeSheet()
        // Le relais ne lit pas l'étape : l'ordinateur ferme de son côté, ici ce qui n'était que là-bas se ferme aussi.
        stopPan()
        resetScroll()
        // §22.6 : l'hôte efface le cadre à chaque étape ; la même tuile visée sur la nouvelle peut repartir.
        aimReset()
      }
      preUi.update(pre)
      if (sheetUi && !sheetUi.kind && (!chef || !PAGE_STEPS.includes(where))) closeSheet()
      if (sheetUi) sheetUi.update(pre)
      view.preGo.classList.toggle('hidden', !chef || grid)
      view.preBack.classList.toggle('hidden', !chef || grid || bilan || (!podium && pre.step === 'accueil'))
      // NOTE 2026-12 (audit 2.11.3, 8 à 10) : « Suivant » nomme l'étape qui vient, « Retour » celle d'avant (‹ Mode) :
      //   l'un et l'autre déplacent toute la salle, pas seulement ce téléphone ; « Passer le ralenti » n'est plus un
      //   troisième « passer » à côté de « Je ne mise pas » et de « Laisser ma place ».
      const at = steps.indexOf(pre.step)
      const next = at >= 0 && at + 1 < steps.length ? steps[at + 1] : ''
      // NOTE 2026-12 (relecture K2, PROTOCOL §32.3) : après « Jouer ainsi », l'hôte ramène l'étape qui suit les Réglages
      //   au Préréglage ; le bouton le dit (preset.play, absent d'un hôte qui ne le connaît pas).
      const prev0 = at > 0 ? steps[at - 1] : ''
      const prev = prev0 === 'reglages' && pre.preset && pre.preset.play === true && steps.includes('prereglage') ? 'prereglage' : prev0
      // v1.14 (§23.4, n° 5 et 14) : le chef lance quand tous sont prêts, ou « quand même » en sachant combien ne le sont pas.
      // NOTE 2026-12 (2.13.1, S41) : aucun lancement n'attend « prêt » : à la dernière étape jouée, « Suivant » devient
      //   « Lancer la partie », actif dès l'effectif minimum (l'écran lance sur le go de sa dernière étape). « Lancer
      //   quand même (n pas prêts) » : DEPRECATED 2026-12.
      const launch = !podium && !bilan && pre.step !== 'prereglage' && (pre.step === 'pret' || !next)
      view.preGo.textContent = bilan ? 'Passer le ralenti' : podium ? backTo()
        : launch ? 'Lancer la partie'
          : pre.step === 'prereglage' ? presetGoText(pre)
            : 'Suivant\u00a0: ' + stepShort(pre, next)
      // NOTE 2026-12 (2.13.1, AV-20) : « groupe », jamais « salon », dans tout texte visible.
      view.preBack.textContent = podium ? backTo() : prev ? '‹ ' + stepShort(pre, prev) : 'Retour'
      // Le nom lu commence par le texte visible (WCAG 2.5.3), pour qui commande à la voix.
      view.preBack.setAttribute('aria-label', podium ? backTo() + ', pour tout le monde'
        : view.preBack.textContent.replace(/^‹ /, '') + ' : ramène tout le monde à l’étape ' + (stepName(pre, prev) || 'précédente'))
      root.dataset.go = launch ? 'start' : ''
      view.preGo.disabled = view.preBack.disabled = busy
      // v1.14 (§23.3, n° 23) : équipes impossibles (camps.why) : « Suivant » et « Lancer la partie » grisés, la raison est
      //   écrite sous les équipes et, aux Prêts, sous le bouton (preWhy).
      const why = !podium && pre.camps && pre.camps.teams !== undefined && pre.step !== 'accueil' && pre.step !== 'mode' ? pre.camps.why : null
      if (why && chef) view.preGo.disabled = true
      // NOTE 2026-12 (2.13.3, E2, §68) : il manque quelqu'un (lack de l'écran) : « Lancer la partie » grisé, la phrase, et les
      //   case « + IA » là où l'on est ; aux Équipes, la phrase est déjà sous les colonnes (why).
      // 2.14.0 (D-411) : et à la dernière étape où une IA s'ajoute ; à l'Accueil, la case « + IA » est déjà là.
      const lack = chef && !bilan && !podium && (launch || pre.step === 'camps' || (pre.step === 'mode' && !iaAtTeams(pre)) || (pre.step === pre.addAt && pre.step !== 'accueil')) ? pre.lack || '' : ''
      if (lack && launch) view.preGo.disabled = true
      renderLack(view.preLack, pre, lack, pre.step !== 'camps' || !why)
      view.preWhy.textContent = why && chef && pre.step !== 'camps' && !lack ? why : ''
      showIf(view.preWhy, Boolean(view.preWhy.textContent))
      renderFail(pre, chef)
      tagAim(pre, where)
    }

    /* NOTE 2026-12 (2.13.1, S39, s39-parite §1.2 et §1.3) : la boîte d'erreur de l'écran (jeu qui ne charge pas, plantage)
       a ses gestes au téléphone de l'hôte : « Réessayer » (le même jeu), « Changer de jeu » (la grille), ou, après
       un plantage, « Retour au groupe ». Les autres lisent la phrase. */
    function renderFail(pre, chef) {
      if (!view.preFail) {
        view.preFail = el('div', 'pad-pre__fail')
        view.preFail.setAttribute('role', 'alert')
        view.preBody.before(view.preFail)
      }
      const box = view.preFail
      const kind = pre.fail || ''
      box.hidden = !kind
      if (box.dataset.kind === kind + (chef ? '1' : '0')) return
      box.dataset.kind = kind + (chef ? '1' : '0')
      box.replaceChildren()
      if (!kind) return
      put(box, 'p', 'pad-pre__fail-text', kind === 'load' ? 'Le jeu ne se charge pas.' : 'L’écran a eu un souci.')
      if (!chef) return
      const row = put(box, 'div', 'pad-pre__fail-row')
      const btn = (text, fn, primary) => { const b = put(row, 'button', 'btn' + (primary ? ' btn--primary' : ''), text); b.type = 'button'; b.addEventListener('click', fn) }
      if (kind === 'load') {
        btn('Réessayer', () => { if (state.game) sendPick('game', state.game.slug) }, true)
        btn('Changer de jeu', () => sendPick('grid', true))
      } else btn(backTo(), () => sendPick('back', true), true)
    }

    /* 2.11.3 (audit 15, 16, 21) : la tête du panneau dit à qui c'est d'agir. Le chef est nommé (data.pre.chefName) ; aux
       Mises et aux Prêts, le joueur lit que c'est à lui ; « Seul cet écran pilote » (solo) n'attend aucun chef. */
    function preLeadText(pre, chef, podium) {
      // NOTE 2026-12 (2.13, SPEC §28.5) : une ligne courte ; la couronne dit déjà que ce téléphone règle la partie.
      // NOTE 2026-12 (2.13, A.md n° 245) : l'hôte lui-même n'est jamais nommé à la troisième personne.
      // NOTE 2026-12 (2.13.3, E6, Y34) : chez l'hôte, plus de tête (« À toi » DEPRECATED 2026-12) : la couronne du bandeau,
      //   le fil des étapes et « Suivant » le disent. Chez les autres, deux mots : qui choisit, ou « À toi ».
      if (pre.grid) return chef ? '' : 'L’hôte choisit le jeu'
      if (chef) return ''
      if (pre.solo) return 'L’écran choisit'
      if (pre.chef === null) return 'En attente d’un hôte'
      if (!podium && !state.bench) {
        const prof = myProfile()
        if (pre.step === 'mises' && pre.bet && pre.bet.amount > 0 && prof && prof.gold >= pre.bet.amount) return 'À toi'
        // NOTE 2026-12 (2.13.1, S33) : le pari est à tous ; l'hôte n'y choisit rien pour les autres.
        if (pre.step === 'mises' && pre.pari && prof) {
          const p = pre.pari
          const pid = String(state.pid)
          // « À toi » seulement à qui peut répondre : sans l'or du pari, il n'y a rien à faire.
          const need = p.open ? p.amount : Math.max(1, p.min || 0)
          if (prof.gold >= need && (!p.open || (p.by !== pid && !p.follow.includes(pid) && !p.fold.includes(pid)))) return 'À toi'
          return 'L’hôte lance la partie'
        }
        if (pre.step === 'pret' && canReady()) return state.ready ? 'L’hôte lance la partie' : 'À toi'
        // v1.15, perso : à l'étape Persos, chacun choisit pour lui-même ; le chef n'y choisit rien pour les autres.
        // NOTE 2026-12 (2.13.3, E10) : « on sait qu'on est en train de choisir notre perso » : plus aucune phrase ici.
        if (pre.step === 'persos' && pre.cast) return ''
      }
      return pre.chefName ? pre.chefName + ' choisit' : 'L’hôte choisit'
    }

    // Arrivé après l'accueil (audit 19) : « Bienvenue » et l'étape en cours, jusqu'à l'étape suivante.
    function renderHello(pre, chef, podium, steps) {
      const key = briefKey()
      if (state.preFirstFor !== key) {
        state.preFirstFor = key
        state.preFirst = pre.step
        state.helloAt = 0
      }
      // NOTE 2026-12 (2.13, SPEC §28.5) : trois secondes de bienvenue, sans numéro d'étape (la barre le montre).
      if (state.preFirst === pre.step && !state.helloAt) {
        state.helloAt = Date.now()
        setTimeout(drawPre, HELLO_MS + 30)
      }
      const late = !chef && !podium && !pre.solo && pre.step !== 'accueil' && state.preFirst === pre.step
        && Date.now() - state.helloAt < HELLO_MS
      view.preHello.textContent = late ? 'Bienvenue' + (state.name ? ', ' + state.name : '') + ' !' : ''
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
      // 2.13.3 (E6) : « Ralenti », qui, et « Passer » chez l'hôte : plus de phrase d'accompagnement.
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
      // NOTE 2026-12 (2.13.1, S16) : une tuile de case vise sa case (opt:<clé>=<case>), comme aimTargets de l'écran.
      if (PAGE_STEPS.includes(where)) {
        for (const t of view.preBody.querySelectorAll(':is(.pad-pre__tile, .pad-nums__cell)[data-key]')) {
          t.dataset.aim = t.dataset.key === 'preset' ? 'preset' : 'opt:' + t.dataset.key + (t.dataset.type === 'case' ? '=' + t.dataset.case : '')
        }
      }
    }

    // NOTE 2026-12 (audit 2.11.3, 12) : la phrase de l'écran (shell.js, renderOver) : un jeu qui mise repasse par la mise.
    // NOTE 2026-12 (FIN-DE-SOIREE.md, controller 1) : le chef apprend que l'écran peut aussi changer de jeu ou finir.
    // Grille des jeux ouverte à l'écran (A.md n° 216, n° 245) : rien à toucher ici, la place reste gardée ; l'hôte lit
    // qu'il choisit sur l'écran.
    // NOTE 2026-12-25 (2.14.2) : dans un groupe aux jeux au choix, l'hôte retrouve ici la liste où il a pris le premier
    //   jeu ; il devait se lever pour le deuxième. « Choisis le jeu sur l'écran » ne reste que hors de ce cas.
    function buildGrid(body, chef) {
      const pick = chef && isLead() && group.now.kind === 'group' && !group.now.opts.one
      const lead = chef ? null : leadMember()
      put(body, 'p', 'pad-pre__text', pick ? 'Choisis le jeu' : chef ? 'Choisis le jeu sur l’écran' : lead ? lead.name + ' choisit le jeu' : 'Ta place est gardée')
      const note = pick ? put(body, 'p', 'pad-grp__grid-note') : null
      const list = pick ? put(body, 'ul', 'pad-grp__games') : null
      // NOTE 2026-12 (2.13.1, S39) : l'hôte referme la grille sans changer de jeu (pick grid false), comme « Retour au
      //   jeu » de l'écran ; seulement quand un jeu est déjà choisi.
      if (chef && state.game) {
        const back = put(body, 'button', 'btn pad-pre__gridback', 'Retour au jeu')
        back.type = 'button'
        back.addEventListener('click', () => sendPick('grid', false))
      }
      if (!pick) return () => {}
      let drawn = ''
      return () => {
        if (!group.gamesState) loadGames()
        const now = group.gamesState + '|' + group.picking
        if (now === drawn) return
        drawn = now
        fillGames(note, list)
      }
    }

    // NOTE 2026-12 (2.13.1, S36, S54) : une phrase courte ; changer de jeu ou de mode se fait au menu du groupe.
    // NOTE 2026-12 (2.13.3, E6) : plus aucune phrase : les trois boutons de l'hôte se lisent seuls, et la ligne de l'écran
    //   de fin (overThen) dit déjà aux autres que l'hôte choisit.
    function buildPodium() {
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
      // NOTE 2026-12 (2.13, SPEC §28.5) : plus de phrases d'explication. Le chef lit le compte des arrivés, en pastilles ;
      //   ce qu'il choisira se lit dans la barre des étapes, et list ne sert plus qu'au nom lu du compte.
      // NOTE 2026-12 (2.13.3, E2, E7) : à la place du compte et de ses points, l'hôte a la liste des places elle-même :
      //   la case « + IA » à la suite des joueurs en ajoute une, sans ouvrir la vue « Joueurs ».
      const seats = chef ? put(body, 'div', 'pad-seats pad-seats--home') : null
      if (seats && list) seats.title = 'Tu choisis ' + list
      return (p) => {
        if (!seats) return
        if (redraw(seats, (box) => buildSeats(box, p, { act: true, facts: false }))) followAdd(seats)
        showIf(seats, Boolean(p.seats) || p.bots.length > 0 || p.free > 0)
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
      // NOTE 2026-12 (2.13, SPEC §28.5) : ni phrase en tête ni « Mode : … » sous les cartes : la carte allumée le dit.
      const grid = put(body, 'div', 'pad-pre__modes')
      grid.dataset.count = String(pre.variants.length)
      // NOTE 2026-12 (2.13.1, S64, S39) : comme l'écran (host-variant-slot), un cadre par mode porte deux boutons voisins,
      //   la carte puis le sélecteur d'épreuve ; ▲ ▼ étaient des span dans le bouton de la carte (un bouton dans un
      //   bouton n'existe pas), ni boutons pour un lecteur d'écran ni pareils à l'écran. Ancienne forme : DEPRECATED 2026-12.
      const slots = []
      const cards = pre.variants.map((v) => {
        const slot = put(grid, 'div', 'pad-pre__mode-slot')
        slot.dataset.mode = v.id
        slots.push(slot)
        const card = put(slot, 'button', 'pad-pre__mode')
        card.type = 'button'
        card.dataset.mode = v.id
        const img = put(card, 'img', 'pad-pre__mode-art hidden')
        img.alt = ''
        // 2.13.1 : mode sans image ni couverture : le dessin générique d'un mode (manifeste des options), jamais rien.
        setArt(img, artUrl('mode:' + v.id) || (arcArt && arcArt['avant.mode']) || '')
        put(card, 'span', 'pad-pre__mode-name', v.label)
        // NOTE 2026-12 (2.13.3, E6, Y34) : une carte = son image et son nom, en grand. La phrase du mode, son rythme et son
        //   effectif (« Cinq épreuves, 20 niveaux », « 2 à 8 joueurs ») passent derrière le « i » ; écrits sous le nom, ils
        //   faisaient quatre textes de 14 px par carte (D-226 et S68 sur la carte : DEPRECATED 2026-12).
        const facts = modeFacts(v.id)
        // v1.14 (§23.6, backlog n° 32 et 40) : « i » et appui long expliquent le mode ; chez les autres, toute la carte,
        //   lue et non plus morte (aria-disabled au lieu de disabled, qui avalait le toucher).
        const explain = () => openTip(v.label, [v.tagline, facts, card.trialUpdate && card.trialUpdate.said()].filter(Boolean), artUrl('mode:' + v.id), 'mode:' + v.id)
        tipMark(card, explain)
        if (chef) {
          card.addEventListener('click', () => {
            if (state.pre && wanted('variant', state.pre.variant) !== v.id) choose('variant', v.id, v.id)
          })
        } else {
          card.setAttribute('aria-disabled', 'true')
          card.addEventListener('click', explain)
        }
        // Sélecteur ▲ ▼ de l'épreuve sous l'image de la carte, pour le seul mode qui en a (D-458).
        card.trialUpdate = trialPicker(slot, v, chef)
        return card
      })
      // S63, S64 : quatre cartes en 2 × 2 au téléphone ; la page ne défile pas.
      grid.dataset.obj = ''
      const line = put(body, 'p', 'pad-pre__value')
      // 2.13.3 (E17, SPEC §54) : « Par défaut » de tout le jeu, comme à l'écran ; caché tant que l'hôte n'y a rien réglé.
      const reset = chef ? put(body, 'button', 'pad-link-btn pad-pre__reset', 'Par défaut') : null
      if (reset) {
        reset.type = 'button'
        reset.addEventListener('click', () => { const s = state.pre; if (s && isChef() && s.step === 'mode' && !navBusy()) sendPick('reset', 'mode') })
      }
      return (p) => {
        if (reset) reset.hidden = !p.odd
        const current = chef ? wanted('variant', p.variant) : p.variant
        p.variants.forEach((v, i) => { setOn(cards[i], v.id === current); slots[i].classList.toggle('is-on', v.id === current); cards[i].trialUpdate(p) })
        const v = p.variants.find((x) => x.id === current)
        line.textContent = v ? '' : 'Pas encore choisi'
        showIf(line, !v)
      }
    }

    /* NOTE 2026-12 (2.13.1, S67, S61 ; D-458) : épreuve d'un mode (le Donjon), dans sa carte. ▲ et ▼ font défiler la liste
       en boucle, toucher l'épreuve passe à la suivante ; chez l'hôte, tout geste choisit aussi ce mode. Un mode sans
       épreuve n'a rien sous son image. ▲, l'épreuve et ▼ sont de vrais boutons, posés sous la carte dans son cadre (S39 :
       mêmes pièces que l'écran). Les autres téléphones voient la même chose et lisent l'explication. */
    function trialOf(p, vid) {
      const e = p.trials[vid]
      if (!e) return null
      const item = (id) => e.list.find((o) => o.id === id)
      const tile = (id) => item(id).tile || id.charAt(0).toUpperCase() + id.slice(1)
      const art = (id) => (item(id).art && artUrl(item(id).art)) || artUrl('opt:' + e.key + '=' + id)
      return { key: e.key, list: e.list, cur: e.cur, tile, short: (id) => item(id).short, art }
    }
    function trialPicker(slot, v, chef) {
      const box = put(slot, 'div', 'pad-obj')
      box.setAttribute('role', 'group')
      box.setAttribute('aria-label', 'Épreuve : ' + v.label)
      const up = put(box, 'button', 'pad-obj__arrow', '▲')
      const face = put(box, 'button', 'pad-obj__cur')
      const pic = artBox(face, 'pad-obj__art', '')
      const words = put(face, 'span', 'pad-obj__text')
      // 2.13.3 (E6) : le nom de l'épreuve seul, en grand ; sa phrase (o.short) derrière le « i » de la carte (said).
      const name = put(words, 'span', 'pad-obj__name')
      const down = put(box, 'button', 'pad-obj__arrow', '▼')
      const dots = put(box, 'span', 'pad-obj__dots')
      dots.setAttribute('aria-hidden', 'true')
      face.type = 'button'
      face.dataset.obj = v.id
      for (const a of [up, down]) { a.type = 'button'; a.setAttribute('aria-label', (a === up ? 'Épreuve précédente : ' : 'Épreuve suivante : ') + v.label) }
      let o = null
      let at = ''
      // Même cible que le « i » de la carte, qui dit déjà l'épreuve tenue à l'ordinateur du compte (§90.6).
      const tell = () => openTip(o ? o.tile(at) : v.label, [o ? o.short(at) : ''], o ? o.art(at) : '', 'mode:' + v.id)
      const go = (d) => (e) => {
        e.stopPropagation()
        const p = state.pre
        if (!p) return
        if (!chef || !isChef()) return tell()
        if (wanted('variant', p.variant) !== v.id) choose('variant', v.id, v.id)
        if (!o || o.list.length < 2) return
        const i = Math.max(0, o.list.findIndex((x) => x.id === at))
        const next = o.list[(i + d + o.list.length) % o.list.length].id
        choose('opt', [o.key, next], next)
      }
      up.addEventListener('click', go(-1))
      down.addEventListener('click', go(1))
      face.addEventListener('click', go(1))
      const said = () => (o ? o.tile(at) + (o.short(at) ? ' : ' + o.short(at) : '') : '')
      return Object.assign((p) => {
        o = trialOf(p, v.id)
        box.hidden = !o
        if (!o) return
        const mine = (chef ? wanted('variant', p.variant) : p.variant) === v.id
        at = mine && chef ? wanted('opt:' + o.key, o.cur) : o.cur
        if (!o.list.some((x) => x.id === at)) at = o.cur
        const many = o.list.length > 1
        box.dataset.fixed = many ? '' : 'on'
        up.hidden = down.hidden = !many
        name.textContent = o.tile(at)
        pic.set(o.art(at), o.tile(at))
        face.setAttribute('aria-label', 'Épreuve : ' + o.tile(at) + (many ? ', toucher pour la suivante' : ''))
        const n = many ? o.list.length : 0
        if (dots.childElementCount !== n) dots.replaceChildren(...Array.from({ length: n }, () => el('i', 'pad-obj__dot')))
        if (many) o.list.forEach((x, i) => dots.children[i].classList.toggle('is-on', x.id === at))
      }, { said })
    }

    /* NOTE 2026-12 (2.13, SPEC §28.2, §28.4 et §28.5, PROTOCOL §32.8) : avant-partie épurée du téléphone. Les fonctions
       qui suivent sont neuves et regroupées ici : préréglages en cartes, dessin de repli d'une image, onglets des
       réglages, vignettes des Prêts. */

    // Dessin de repli (§28.4) : le nombre d'une valeur chiffrée (« 3 vies » → 3), sinon l'initiale du mot.
    function glyphOf(word) {
      const w = String(word || '').trim()
      const n = /^\d+/.exec(w)
      return n ? n[0] : Array.from(w)[0] ? Array.from(w)[0].toLocaleUpperCase('fr') : '?'
    }

    // Image et dessin côte à côte : la feuille cache le dessin dès que l'image est chargée (.hidden levé par setArt).
    function artBox(parent, cls, word) {
      const img = put(parent, 'img', cls + ' hidden')
      img.alt = ''
      const glyph = put(parent, 'span', 'pad-pre__glyph', glyphOf(word))
      glyph.setAttribute('aria-hidden', 'true')
      return { img, glyph, set: (url, w) => { glyph.textContent = glyphOf(w); setArt(img, url) } }
    }

    // Préréglage tenu pour ce téléphone : `base` dit par l'hôte, '' pour « Sur mesure » ; chez le chef, celui qu'il vient
    // de toucher tant que l'hôte ne l'a pas redit.
    function presetBase(ps) {
      const host = ps && ps.base !== null ? ps.base : ''
      return isChef() ? wanted('opt:preset', host) : host
    }

    // « Jouer ainsi » part avec le préréglage ; « Sur mesure » mène toujours aux Réglages (§32.3).
    // DEPRECATED 2026-12 (2.13.1, S14) : ne sert plus que face à un écran 2.13.0 qui joue encore l'étape Préréglage.
    function presetGoText(pre) {
      return pre.preset && pre.preset.list && presetBase(pre.preset) ? 'Jouer ainsi' : 'Suivant\u00a0: ' + PRE_STEP_SHORT.reglages
    }

    /* Étape « Quelle partie ? » : une rangée de cartes qu'on fait glisser, « Sur mesure » en dernier. Le chef touche une
       carte pour la poser ; « Jouer ainsi » est le bouton « Suivant » de la fiche, « Ajuster » le bouton second. Les autres
       voient la carte posée et lisent l'aide d'une carte en la touchant. */
    // DEPRECATED 2026-12 (2.13.1, S10, S14, Z45) : plus de préréglages dans aucun mode ; jamais appelée (buildPresetGone
    //   la remplace), gardée jusqu'à l'accord du propriétaire, comme renderPresetGrid de l'écran.
    function buildPrereglage(body, chef, pre) {
      const row = put(body, 'div', 'pad-pre__cards')
      row.setAttribute('role', 'radiogroup')
      row.setAttribute('aria-label', 'Quelle partie ?')
      const entries = pre.preset.list.map((q) => ({ id: q.id, label: q.label })).concat([{ id: '', label: 'Sur mesure' }])
      let placed = false
      const cards = entries.map((e) => {
        const card = put(row, 'button', 'pad-pre__card')
        card.type = 'button'
        card.setAttribute('role', 'radio')
        card.dataset.preset = e.id
        card.dataset.aim = e.id ? 'preset:' + e.id : 'mesure'
        const art = artBox(card, 'pad-pre__card-art', e.label)
        if (!e.id) art.glyph.dataset.kind = 'mesure'
        put(card, 'span', 'pad-pre__card-name', e.label)
        const chips = put(card, 'span', 'pad-pre__chips')
        const why = put(card, 'span', 'pad-pre__card-why')
        card.addEventListener('click', () => {
          const ps = state.pre && state.pre.preset
          if (!ps || !ps.list) return
          const q = ps.list.find((x) => x.id === e.id) || null
          const tip = () => openTip(e.label, [q ? (q.off && q.why ? q.why : q.hint) : 'Les derniers réglages faits à la main.'], q ? (q.art ? artUrl(q.art) : presetArt(q.id)) : '')
          if (!chef || !isChef() || (q && q.off)) return tip()
          if (presetBase(ps) !== e.id) choose('opt', ['preset', e.id], e.id)
        })
        return { e, card, art, chips, why }
      })
      // « Ajuster » : les Réglages, préréglage posé (pick jump, §32.3).
      const adjust = chef ? put(body, 'button', 'btn pad-pre__adjust', 'Ajuster') : null
      if (adjust) {
        adjust.type = 'button'
        adjust.addEventListener('click', () => {
          const p = state.pre
          if (!p || p.step !== 'prereglage' || !isChef() || navBusy()) return
          choose('jump', ['prereglage', 'reglages'], 'prereglage')
        })
      }
      return (p) => {
        const ps = p.preset
        if (!ps || !ps.list) return
        const cur = presetBase(ps)
        for (const c of cards) {
          const q = ps.list.find((x) => x.id === c.e.id) || null
          const on = c.e.id === cur
          setOn(c.card, on)
          c.card.setAttribute('aria-checked', String(on))
          c.art.set(q ? (q.art ? artUrl(q.art) : presetArt(q.id)) : '', c.e.label)
          c.chips.replaceChildren(...(q ? q.chips : []).map((t) => el('span', 'pad-pre__chip', t)))
          showIf(c.chips, c.chips.childElementCount > 0)
          c.why.textContent = q && q.off ? q.why || 'Pas à ce nombre' : ''
          showIf(c.why, Boolean(c.why.textContent))
          if (!chef || (q && q.off)) c.card.setAttribute('aria-disabled', 'true')
          else c.card.removeAttribute('aria-disabled')
          // La carte posée se montre au premier tracé, même au bout de la rangée.
          if (on && !placed) {
            placed = true
            row.scrollLeft = Math.max(0, c.card.offsetLeft - row.offsetLeft - 12)
          }
        }
        if (adjust) adjust.disabled = navBusy()
      }
    }

    // Réglages (§28.3) : la ligne de base, image du préréglage posé et « Glace, modifié » ; le chef revient aux cartes
    // par « ‹ Préréglage » en bas, comme toute la salle.
    function baseLine(body, tiles) {
      const line = put(body, 'p', 'pad-pre__base')
      const art = artBox(line, 'pad-pre__base-art', '')
      const text = put(line, 'span', 'pad-pre__base-text')
      tiles.push(() => {
        const ps = state.pre && state.pre.preset
        if (!ps || ps.list) return showIf(line, false)
        text.textContent = ps.base ? 'Base : ' + ps.label : ps.label
        art.set(ps.base ? presetArt(ps.base) : '', ps.label)
        if (!ps.base) art.glyph.dataset.kind = 'mesure'
        else delete art.glyph.dataset.kind
        showIf(line, true)
      })
    }

    /* Onglets des réglages (§28.3, §28.5) : un groupe à la fois, plus de liste qui déborde. L'onglet tenu survit aux
       redessins de l'étape (une valeur retirée par fitPre refait les tuiles) tant que le mode ne change pas. */
    let regTab = { mode: '', at: 0 }
    function groupTabs(body, shown) {
      const bar = shown.length > 1 ? put(body, 'div', 'pad-pre__tabs') : null
      const mode = (state.pre && state.pre.variant) || ''
      if (regTab.mode !== mode || regTab.at >= shown.length) regTab = { mode, at: 0 }
      const buttons = bar ? shown.map((g, i) => {
        const b = put(bar, 'button', 'pad-pre__tab', g.name || 'Réglages')
        b.type = 'button'
        b.setAttribute('role', 'tab')
        b.dataset.group = String(i)
        b.addEventListener('click', () => { regTab.at = i; apply() })
        return b
      }) : []
      if (bar) bar.setAttribute('role', 'tablist')
      function apply() {
        buttons.forEach((b, i) => { setOn(b, i === regTab.at); b.setAttribute('aria-selected', String(i === regTab.at)) })
        if (!bar) return delete body.dataset.tabs
        body.dataset.tabs = ''
        // NOTE 2026-12 (2.13.1, S23) : les onglets portent aussi data-group ; seuls les intertitres et les grilles (enfants
        //   directs du corps) se cachent, sinon un seul onglet restait visible et les autres groupes devenaient
        //   inaccessibles.
        for (const node of body.querySelectorAll(':scope > [data-group]')) showIf(node, node.dataset.group === String(regTab.at))
      }
      return { apply }
    }

    // Prêts (§28.5) : les réglages changés en vignettes, image et valeur, cinq au plus.
    function changedThumbs(box, p) {
      const changed = shownDefs(p).flatMap((g) => g.defs)
        .filter((d) => d.def !== undefined && own(p.options, d.key) && p.options[d.key] !== d.def).slice(0, 5)
      const key = JSON.stringify(changed.map((d) => [d.key, p.options[d.key]]))
      if (box.dataset.key === key) return
      box.dataset.key = key
      box.replaceChildren(...changed.map((d) => {
        const v = p.options[d.key]
        const item = el('span', 'pad-pre__thumb')
        item.title = d.label
        const art = artBox(item, 'pad-pre__thumb-art', optText(d, v))
        art.set(optArt(d, v), optText(d, v))
        item.appendChild(el('span', 'pad-pre__thumb-value', optText(d, v)))
        return item
      }))
      showIf(box, changed.length > 0)
    }

    /* Camps (v1.10, §20.7) : le chef choisit « Chacun pour soi » ou une taille, puis « Mélanger » ou échange deux joueurs
       par deux appuis sur deux pastilles de camps différents. Les autres voient les mêmes camps sans pouvoir y toucher.
       Une taille grisée (camps.off) n'a pas d'effectif juste pour les joueurs présents ; la ligne du bas dit à ce téléphone
       son camp, à sa couleur. DEPRECATED 2026-12 : écran 2.11 seul (sans camps.teams), l'étape d'aujourd'hui est buildTeams ;
       le « + n IA » qu'un tel écran ajoutait d'office a été retiré avec les IA d'appoint (2.13.3, E2). */
    function buildCamps(body, chef, pre) {
      const camps = pre.camps
      // NOTE 2026-12 (audit 2.11.3, 17) : chez les autres, la tête du panneau dit déjà qui forme les camps.
      if (chef) put(body, 'p', 'pad-pre__text', 'Chacun pour soi, ou en deux équipes ?')
      const sizeRow = put(body, 'div', 'pad-pre__sizes')
      const sizes = [0].concat(camps.sizes)
      sizeRow.dataset.count = String(sizes.length)
      const sizeBtns = sizes.map((t) => {
        const b = preButton(sizeRow, t ? t + ' contre ' + t : 'Chacun pour soi', () => pickSides(t))
        // 2.13.1 : silhouettes séparées, ou deux camps à leurs fanions.
        optLead(b, t ? 'avant.equipes.camps' : 'avant.equipes.solo')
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
        return { col, list: put(col, 'div', 'pad-pre__camp-list') }
      })
      // Une pastille par place de la manche qui vient, dans l'ordre de l'hôte ; update la range dans son camp.
      let picked = null
      const seats = camps.order.map((pid, rank) => {
        const k = String(pid)
        const name = camps.names[k] || (pid === state.pid ? 'Toi' : /^b/.test(k) ? botName(k) : 'Joueur ' + (rank + 1))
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
        if (mix) showIf(tools, t > 0)
        // NOTE 2026-12 (2.13.1, S39) : tant que l'écran offre l'annulation du mélange (data.pre.undo), le même bouton
        //   devient « Annuler » : une commande à la fois (S37).
        if (mix) keepLead(mix, p.undo ? 'Annuler le mélange' : 'Mélanger')
        if (offLine) {
          offLine.textContent = c.off.some((x) => x > 0) ? 'En gris : équipes injustes' : ''
          showIf(offLine, Boolean(offLine.textContent))
        }
        const mine = state.pid !== null ? c.side[String(state.pid)] : undefined
        line.textContent = !(t > 0) ? 'Chacun pour soi : pas d’équipes.'
          : mine === 0 || mine === 1 ? 'Tu joues dans l’Équipe ' + (mine + 1) + '.' : 'Tu regardes cette partie.'
        line.style.setProperty('--side', mine === 0 || mine === 1 ? campColor(mine) : '')
        if (help) {
          help.textContent = t > 0 ? (picked === null ? 'Touche deux joueurs à échanger'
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
      if (!c || !isChef()) return
      if (state.pre.undo) { sendPick('mix', false); return }
      if (wanted('sides', c.t) > 0 && sendPick('mix', true)) shake(MIX_BUZZ_MS)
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
    // NOTE 2026-12 (2.13.1, S58) : une case à crans se dit avec son cran (« Passages : Tout autour »).
    function setText(def, mask) {
      const lv = levelsOf(def, mask)
      const on = def.choices.filter((c, i) => lv[i] > 0)
      return on.length ? on.map((c) => caseText(def, c) + (stepCount(def, c.v) > 1 ? ' : ' + cranText(def, c.v, lv[def.choices.indexOf(c)]) : '')).join(' + ') : def.labels[''] || 'Aucune'
    }
    // Nom du cran k (1 à n) d'une case : labels du jeu (« passages:autour »), sinon l'id du cran avec sa majuscule.
    function cranText(def, c, k) {
      const id = def.steps && def.steps[c] ? def.steps[c][k - 1] : ''
      if (!id) return ''
      const l = def.labels[c + ':' + id]
      return l || (id.charAt(0).toUpperCase() + id.slice(1)).replace(/-/g, ' ')
    }
    /* S58, S66 : toucher une case à crans passe au cran suivant, puis l'éteint, puis revient au premier. Ce qui part
       vers l'écran : « case:cran » (ou « case » pour une case sans crans) pour la poser à ce cran, « case:0 » pour
       l'éteindre (pickSetValue de shell.js ; 24 signes au plus, ce que le relais laisse passer, une liste n'y passe
       pas). Un set simple garde son
       masque (flipCase). Éteindre sous le minimum du set revient au premier cran plutôt que de bloquer la tuile. */
    function stepCase(def, i, node, say) {
      const lv = levelsOf(def, wanted('opt:' + def.key, state.pre ? state.pre.options[def.key] : undefined))
      const c = def.choices[i].v
      const n = stepCount(def, c)
      let k = (lv[i] + 1) % (n + 1)
      const count = (x) => lv.filter((y, j) => (j === i ? x : y) > 0).length
      if (k === 0 && count(0) < def.min) k = 1
      if (count(k) > def.max || (k === lv[i])) {
        node.classList.remove('is-refused')
        void node.offsetWidth
        node.classList.add('is-refused')
        setTimeout(() => node.classList.remove('is-refused'), SET_REFUSE_MS)
        shake(MIX_BUZZ_MS)
        if (say) say(setBounds(def))
        return
      }
      const next = lv.slice()
      next[i] = k
      const wire = k === 0 ? c + ':0' : def.steps && def.steps[c] ? c + ':' + def.steps[c][k - 1] : c
      choose('opt', [def.key, wire], next.join(','))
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

    /* NOTE 2026-12 (2.13.1, S16, S2, SPEC Z47) : chaque case d'un `set`, et chaque oui/non, est une GRANDE tuile au vrai
       dessin du jeu (`opt:<clé>=<case>`, repli du SDK sinon) qu'on allume ou éteint : allumée, pleine couleur, cadre
       lumineux et pastille ; éteinte, assombrie, sans case à cocher. Le nom sous l'image, puis l'effet en une phrase
       (hints du jeu). Remplace la case à cocher de la 2.12.1 (checkTile et la feuille de cases, retirées : la demande
       S16 du 2026-12-19 la juge illisible). aria-checked reste pour un lecteur d'écran.
       NOTE 2026-12 (2.13.1, S57, S39) : role switch, comme les tuiles de l'écran (host-option--case) : un lecteur d'écran
       disait « case à cocher » au téléphone seul ; role checkbox : DEPRECATED 2026-12. */
    function caseTile(grid) {
      const tile = put(grid, 'button', 'pad-pre__tile pad-pre__case')
      tile.type = 'button'
      tile.setAttribute('role', 'switch')
      const art = artBox(tile, 'pad-pre__case-art', '')
      const pip = put(tile, 'span', 'pad-pre__case-pip')
      pip.setAttribute('aria-hidden', 'true')
      const name = put(tile, 'span', 'pad-pre__case-name')
      const said = put(tile, 'span', 'pad-pre__case-hint')
      const mark = (on) => {
        tile.setAttribute('aria-checked', on ? 'true' : 'false')
        tile.dataset.on = on ? 'on' : 'off'
      }
      return { tile, art, name, said, mark }
    }

    // Les cases d'un `set`, une grande tuile par case, dans la grille du Terrain ou des Règles ; quelle que soit leur
    // nombre (S16 : plus de feuille de cases à cocher derrière une tuile qui résume).
    function buildCases(grid, def, chef, sayLock, tiles) {
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      def.choices.forEach((c, i) => {
        const cell = caseTile(grid)
        Object.assign(cell.tile.dataset, { key: def.key, type: 'case', case: c.v })
        cell.name.textContent = caseText(def, c)
        const effect = hintFor(def, c.v)
        // NOTE 2026-12 (2.13.3, E6, E3, Y34) : la tuile garde le nom de sa case (« Glace »), allumée ou non ; son cran se
        //   lit dans le dessin et les points, son effet derrière le « i ». Le cran à la place du nom, avec le nom en petit
        //   dessous, est DEPRECATED 2026-12 : « Très peu » ne disait plus de quoi.
        showIf(cell.said, false)
        cell.art.set(artUrl(key + '=' + c.v) || repliUrl(def, undefined), caseText(def, c))
        if (!chef) cell.tile.setAttribute('aria-disabled', 'true')
        const explain = () => tipOption(def, value())
        tipMark(cell.tile, explain)
        // S58 : une case à crans montre son cran par son dessin et des points ●○ (aucune coche).
        const n = stepCount(def, c.v)
        const pips = n > 1 ? put(cell.tile, 'span', 'pad-pre__case-steps') : null
        if (pips) for (let k = 0; k < n; k++) put(pips, 'i', 'pad-pre__case-step').setAttribute('aria-hidden', 'true')
        if (n > 1) cell.tile.dataset.steps = String(n)
        cell.tile.addEventListener('click', () => {
          sayLock(effect ? caseText(def, c) + ' : ' + effect : def.hint || def.label)
          if (!chef || !state.pre || !isChef()) return explain()
          if (def.steps) stepCase(def, i, cell.tile, sayLock)
          else flipCase(def, i, cell.tile, sayLock)
        })
        tiles.push(() => {
          const v = value()
          const k = v === undefined ? 0 : levelsOf(def, v)[i]
          const on = k > 0
          cell.mark(on)
          // NOTE 2026-12 (2.13.2, reste 8 de la vague 3, PROTOCOL §62.2) : une case que whenValues cache n'a pas de tuile,
          //   comme à l'écran (le bit de chaque case garde son rang) ; allumée, elle reste vue jusqu'à ce que l'hôte l'éteigne.
          showIf(cell.tile, !(isHid(def, c.v) && !on))
          const cran = on && n > 1 ? cranText(def, c.v, k) : ''
          if (n > 1) {
            const id = on ? def.steps[c.v][k - 1] : ''
            cell.art.set(artUrl(key + '=' + c.v + (id ? ':' + id : '')) || artUrl(key + '=' + c.v) || repliUrl(def, undefined), cran || caseText(def, c))
            Array.from(pips.children).forEach((x, j) => x.classList.toggle('is-on', j < k))
          }
          cell.tile.dataset.v = cran ? c.v + ':' + def.steps[c.v][k - 1] : on ? c.v : ''
          cell.tile.setAttribute('aria-label', def.label + ' : ' + caseText(def, c) + (cran ? ', ' + cran : on ? ', allumé' : ', éteint'))
          const d = def.def
          const dk = d === undefined ? -1 : levelsOf(def, d)[i]
          if (dk >= 0 && v !== undefined && dk !== k) cell.tile.dataset.changed = ''
          else delete cell.tile.dataset.changed
        })
      })
    }

    // Un oui/non (S2) : une tuile au dessin de la valeur tenue (`opt:<clé>=true` ou `=false`), allumée pour oui,
    // éteinte pour non ; le nom de l'option, puis la valeur en mots du jeu (labels) ou ce qu'elle change.
    function buildToggle(grid, def, chef, sayLock, tiles) {
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const cell = caseTile(grid)
      Object.assign(cell.tile.dataset, { key: def.key, type: 'toggle' })
      cell.name.textContent = def.label
      if (!chef) cell.tile.setAttribute('aria-disabled', 'true')
      const explain = () => tipOption(def, value())
      tipMark(cell.tile, explain)
      cell.tile.addEventListener('click', () => {
        sayLock(def.hint || def.label)
        if (!chef || !state.pre || !isChef()) return explain()
        const v = value()
        choose('opt', [def.key, v !== true], v !== true)
      })
      tiles.push(() => {
        const v = value()
        const on = v === true
        cell.mark(on)
        cell.art.set(optArt(def, v) || repliUrl(def, v), def.label)
        cell.said.textContent = optText(def, v)
        showIf(cell.said, Boolean(cell.said.textContent))
        cell.tile.setAttribute('aria-label', def.label + ' : ' + optText(def, v))
        if (def.def !== undefined && v !== undefined && v !== def.def) cell.tile.dataset.changed = ''
        else delete cell.tile.dataset.changed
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
        if (def.why && own(def.why, String(v))) return def.why[String(v)]
        if (!list) return 'Indisponible'
        return 'À ' + (list.length > 1 ? list.slice(0, -1).join(', ') + ' ou ' + list[list.length - 1] : list[0]) + ' seulement'
      }
      return list ? list.join(' · ') + (list.length === 1 && list[0] === 1 ? ' joueur' : ' joueurs') : ''
    }
    // NOTE 2026-12 (2.13.2, R2, PROTOCOL §62.2) : une valeur que whenValues cache d'après data.pre.options (« Retour :
    //   Élimination » quand le revenant ne tire pas) se saute comme une valeur grisée et ne se montre pas ; l'hôte la met
    //   aussi dans off (manette d'avant) et ignore son pick. Une condition dont la valeur visée est inconnue ne cache rien.
    const isHid = (def, v) => Boolean(def.whenValues && own(def.whenValues, String(v)) && !whenOk({ when: def.whenValues[String(v)] }, state.pre))
    const isOff = (def, v) => Boolean(def.off && def.off.has(String(v))) || isHid(def, v)

    // Réglages montrés : ceux du mode choisi (modes, v1.9), jamais le partage de la cagnotte d'un jeu qui mise, qui se
    // choisit aux Mises (décision 5) ; un groupe après l'autre, dans l'ordre où le jeu les déclare.
    function shownDefs(pre) {
      const defs = pre.optDefs.filter((d) => (!d.modes || !pre.variant || d.modes.includes(pre.variant))
        && !(pre.bet && d.key === POT_OPTION))
      const groups = []
      for (const d of defs) if (!groups.includes(d.group)) groups.push(d.group)
      return groups.map((name) => ({ name, defs: defs.filter((d) => d.group === name) }))
    }

    /* NOTE 2026-12 (2.13.1, S9, S14, SPEC §37, PROTOCOL §43, conception-critique §3.5) : étape Terrain du téléphone, en
       deux pages qu'on fait glisser (ou qu'on choisit par leurs onglets) : « Disposition », un carrousel des
       dispositions, grisées avec leur raison ; « Éléments », une grande tuile par
       élément, une par case d'un `set` (S16). Le chef touche pour choisir ; les autres voient la même chose et lisent,
       au toucher, l'image et sa phrase. Pas d'aperçu en direct (reporté en 2.13.2) : l'image vient du jeu (`art`). */
    /* NOTE 2026-12 (2.13.1, S48, S53, s31-interfaces §8.10 et §8.14) : l'étape Terrain tient sur UN écran, sans onglets :
       en haut le grand aperçu vivant peint par le noyau (buildSize : axes x et y, toucher ou glisser, flèches), dessous
       la cour en curseur (buildCour : vignettes de la vraie carte, la choisie au centre, ‹ › aux deux bouts, glisser),
       puis les autres options en petites tuiles sur quatre colonnes (une case d'un set, un oui/non, un choix). L'aperçu
       prend la hauteur que laissent la cour et les tuiles (fit de buildSize mesure le corps), rien ne défile à
       360 × 640. Les onglets « Disposition », « Taille », « Éléments » (buildTerrainTabs) : DEPRECATED 2026-12. */
    function buildTerrain(body, chef, pre) {
      const tiles = []
      const t = pre.terrain
      const defs = shownDefs(pre).flatMap((g) => g.defs)
      const lay = t ? defs.find((d) => d.key === t.layout && Array.isArray(d.choices) && d.choices.length) || null : null
      const size = sizeOf(t)
      const sizeUi = Boolean(size && typeof (globalThis.ArcadianKernel || {}).paintPlan === 'function')
      const parts = defs.filter((d) => d !== lay && !(sizeUi && (d.key === size.w || d.key === size.h)))
      if (!lay && !sizeUi && !parts.length) {
        put(body, 'p', 'pad-pre__value', 'Rien à choisir')
        return () => {}
      }
      body.dataset.terrain = 'one'
      const hint = el('p', 'pad-pre__hint')
      const locked = chef ? '' : ' Seul l’hôte le change.'
      const sayLock = (x) => { hint.textContent = locked ? (/[.!?…]$/.test(x) ? x : x + '.') + locked : x }
      let shown = null
      if (sizeUi) shown = buildSize(put(body, 'section', 'pad-pre__page pad-ter__size'), chef, tiles)
      // 2.13.2 (s98-telephone, S98) : sans taille, la vraie salle de départ en tête, comme l'aperçu d'une taille.
      else if (t && t.room && typeof (globalThis.ArcadianKernel || {}).paintPlan === 'function') shown = buildRoom(put(body, 'section', 'pad-ter__room'), tiles)
      if (lay) buildCour(put(body, 'section', 'pad-ter__cour'), lay, chef, tiles, sizeUi)
      /* NOTE 2026-12-24 (2.14.0, D-410, Y34) : « rien ne défile » ne tenait plus : à 16 px, avec plus d'éléments, il manquait
         300 px à 360 × 640 et 180 à 390 × 844, les caisses et les objets sous le bord sans que rien ne le dise. Les
         petites cartes se rangent en feuillets par groupe du jeu (Éléments, Caisses), sous l'aperçu quand il y a la
         place ; sur un écran plus court (TER_SHORT), l'aperçu et les cours prennent leur propre feuillet, « Carte ». */
      const cells = (d) => (d.type === 'set' ? d.choices.length : (pieceValues(d) || []).length > PIECE_LOOP_MAX ? 2 : 1)
      const leaves = []
      for (const d of parts) {
        const g = d.group || ''
        const same = leaves.find((x) => x.groups.includes(g))
        const last = leaves[leaves.length - 1]
        const into = same || (last && last.n + parts.filter((x) => (x.group || '') === g).reduce((n, x) => n + cells(x), 0) <= TER_LEAF_CELLS ? last : null)
        const leaf = into || { name: g || 'Options', groups: [], defs: [], n: 0 }
        if (!into) leaves.push(leaf)
        if (!leaf.groups.includes(g)) leaf.groups.push(g)
        leaf.defs.push(d)
        leaf.n += cells(d)
      }
      const total = leaves.reduce((n, x) => n + x.n, 0)
      const map = Boolean(lay || sizeUi || (t && t.room))
      const paged = leaves.length > 1 || (map && total > TER_LEAF_CELLS / 2)
      const bar = paged ? put(body, 'div', 'pad-pages__bar pad-ter__bar') : null
      const box = paged ? put(body, 'div', 'pad-ter__leaves') : body
      const tabs = []
      const showLeaf = () => {
        if (!bar) return
        const short = map && terShort()
        const at = short ? terLeaf.at : Math.max(1, terLeaf.at)
        body.dataset.leaf = short ? (at ? 'parts' : 'carte') : 'tout'
        tabs.forEach((x, i) => {
          setOn(x.b, i === at)
          x.b.setAttribute('aria-selected', String(i === at))
          if (!x.grid) x.b.hidden = !short
          else {
            x.grid.classList.toggle('is-away', i !== at)
            x.grid.inert = i !== at
          }
        })
        bar.hidden = tabs.filter((x) => !x.b.hidden).length < 2
      }
      const addTab = (name, grid) => {
        const i = tabs.length
        const b = put(bar.firstElementChild, 'button', 'pad-pages__tab', name)
        b.type = 'button'
        b.setAttribute('role', 'tab')
        b.dataset.page = grid ? name : 'carte'
        b.addEventListener('click', () => {
          terLeaf.at = i
          showLeaf()
          if (typeof shown === 'function') requestAnimationFrame(() => { if (body.isConnected) shown() })
        })
        tabs.push({ b, grid })
      }
      if (bar) {
        const list = put(bar, 'div', 'pad-pages__tabs')
        list.setAttribute('role', 'tablist')
        list.setAttribute('aria-label', 'Terrain')
        body.dataset.paged = ''
        if (terLeaf.where !== pre.variant || terLeaf.at > leaves.length) terLeaf = { where: pre.variant, at: 0 }
        addTab('Carte', null)
      } else {
        delete body.dataset.paged
        delete body.dataset.leaf
      }
      for (const leaf of leaves) {
        const grid = put(box, 'div', 'pad-pre__tiles pad-pre__parts pad-ter__parts')
        if (bar) addTab(leaf.name, grid)
        const parts = leaf.defs
        // NOTE 2026-12 (2.13.1, S57, S59, S61) : un choix du Terrain (objets des caisses, malus, décor) se règle sur
        //   place, en tuile qui boucle ou en curseur (buildPiece), plus par une feuille de valeurs ; cases et oui/non
        //   restent des tuiles.
        for (const def of parts) {
          const from = grid.childElementCount
          if (def.type === 'choice' || def.type === 'range') buildPiece(grid, def, chef, sayLock, tiles, true)
          else buildOptTile(grid, def, chef, sayLock, tiles)
          const words = def.type === 'choice' || def.type === 'range'
            ? Math.max(0, ...(pieceValues(def) || []).map((v) => Math.max(0, ...String(optText(def, v)).split(/\s+/).map((w) => w.length))))
            : 0
          for (const ch of Array.from(grid.children).slice(from)) {
            ch.dataset.group = def.group || ''
            if (words) ch.dataset.word = String(words)
          }
        }
        grid.dataset.count = String(grid.childElementCount)
        packTerrain(grid)
        tiles.push(() => packTerrain(grid))
      }
      // À chaque redite de l'écran : un téléphone tourné change de forme sans refaire l'étape.
      tiles.push(showLeaf)
      showLeaf()
      body.append(hint)
      showIf(hint, false)
      // L'aperçu se mesure une fois la cour et les tuiles posées (il prend la place qu'elles laissent).
      if (typeof shown === 'function') requestAnimationFrame(() => { if (body.isConnected) shown() })
      return () => tiles.forEach((update) => update())
    }

    /* NOTE 2026-12 (2.13.2, S94, R1, D-242 ; A-SUIVRE 23 h 10, point 2) : « mets Types de caisses et Décor sur la même
       ligne, et les deux autres en dessous », au téléphone aussi. Sur quatre colonnes, les trois cases des Types laissaient
       une colonne, trop étroite pour la carte du Décor (deux colonnes) : elle passait à la ligne avec les Objets. Chaque
       groupe d'options du jeu commence donc une ligne, et une carte à flèches qui n'a plus qu'une colonne se range en
       étroit (data-narrow : image, valeur dessous sur toute la largeur, controller.css) au lieu de
       passer à la ligne, si le plus long mot de ses valeurs tient dans une colonne à 360 px (TER_NARROW_WORD signes). */
    const TER_COLS_DEF = 4
    // Une page de petites cartes : deux rangées de quatre, ou une de plus quand un groupe n'a qu'une case en trop.
    const TER_LEAF_CELLS = 9
    // Même mesure que « Carte à part » de controller.css.
    const TER_SHORT = '(max-height: 900px)'
    let terLeaf = { at: 0, where: '' }
    const terShort = () => typeof matchMedia === 'function' && matchMedia(TER_SHORT).matches
    // NOTE 2026-12 (2.13.3, E6) : huit signes ; à 16 px, neuf lettres larges dépassaient la colonne à 360 px.
    const TER_NARROW_WORD = 8
    function packTerrain(grid) {
      // Colonnes lues sur la grille (trois sous 360 px de large, controller.css) ; hors page, les quatre du contrat.
      const tracks = grid.isConnected ? String(getComputedStyle(grid).gridTemplateColumns || '') : ''
      const rep = /^repeat\((\d+)/.exec(tracks)
      const listed = tracks.split(/\s+/).filter(Boolean).length
      const TER_COLS = rep ? Number(rep[1]) : listed > 1 ? listed : TER_COLS_DEF
      let col = 0
      let last = null
      for (const ch of Array.from(grid.children)) {
        delete ch.dataset.narrow
        ch.style.gridColumn = ''
        if (ch.hidden || ch.classList.contains('hidden')) continue
        const kind = ch.classList.contains('pad-piece') ? ch.dataset.kind : ''
        let w = kind === 'set' || kind === 'sheet' || kind === 'nums' ? TER_COLS : kind === 'car' ? 2 : 1
        const group = ch.dataset.group || ''
        const fresh = col > 0 && last !== null && group !== last
        if (fresh) col = 0
        else if (w === 2 && col === TER_COLS - 1 && Number(ch.dataset.word || 0) <= TER_NARROW_WORD) {
          ch.dataset.narrow = ''
          w = 1
        } else if (col + w > TER_COLS) col = 0
        if (fresh) ch.style.gridColumn = '1 / span ' + w
        col = (col + w) % TER_COLS
        last = group
      }
    }

    // La cour en curseur (S53) : cinq vignettes au plus, la tenue au centre, plus grande et cerclée de l'accent ; ‹ › aux
    // deux bouts ; toucher une vignette ou glisser la bande. Le chef choisit (une cour grisée par l'effectif, J6, se
    // saute) ; les autres feuillettent pour eux seuls et lisent la tenue. Le nom et les effectifs justes dessous
    // (au seul lecteur d'écran sous un aperçu vivant, VAGUE-2 §20).
    const COUR_SIDE = 2
    // NOTE 2026-12 (2.13.3, E3 : « là on les voit très mal », Z62) : jusqu'à COUR_ALL terrains, tous montrés d'un coup, à la
    //   même taille et dans l'ordre déclaré, comme à l'écran (courStrip, shell.js) ; sans ‹ ›, qui prenaient 80 px aux
    //   dessins (35 px pour une voisine éloignée à 360 de large, 64 pour chacun désormais). Toucher celui qu'on tient ne
    //   change rien. Au-delà (jeu à beaucoup de dispositions), le curseur d'avant.
    const COUR_ALL = 6
    // quiet : un aperçu vivant est au-dessus (buildSize). NOTE 2026-12 (2.13.2, VAGUE-2 §20, demande du propriétaire du
    //   2026-12-21) : « enlève l'écriture Classique · 2 · 4 · 8 joueurs, on voit déjà le terrain et on connaît sa
    //   taille » ; la ligne du nom ne se dit plus qu'au lecteur d'écran (data-quiet, controller.css), comme à l'écran.
    //   Sans aperçu vivant, rien ne montre la taille : la ligne reste lisible.
    function buildCour(sec, def, chef, tiles, quiet) {
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      const vals = def.choices.map((c) => c.v)
      const all = vals.length <= COUR_ALL
      let look = null
      // NOTE 2026-12 (2.13.1, S39, S53) : la section porte la clé de l'option, comme le curseur des cours de l'écran ;
      //   sans elle, la cour (ou le monde d'Aventure) passait pour absente du téléphone de l'hôte.
      sec.dataset.key = def.key
      const band = put(sec, 'div', 'pad-cour')
      const prev = put(band, 'button', 'pad-cour__arrow', '‹')
      const strip = put(band, 'div', 'pad-cour__strip')
      strip.setAttribute('role', 'listbox')
      strip.setAttribute('aria-label', def.label)
      if (chef) strip.tabIndex = 0
      if (all) { band.dataset.all = ''; band.style.setProperty('--n', String(vals.length)) }
      const next = put(band, 'button', 'pad-cour__arrow', '›')
      prev.hidden = next.hidden = all
      prev.type = next.type = 'button'
      prev.dataset.act = 'prev'
      next.dataset.act = 'next'
      prev.setAttribute('aria-label', def.label + ' : précédent')
      next.setAttribute('aria-label', def.label + ' : suivant')
      const name = put(sec, 'p', 'pad-cour__name')
      name.setAttribute('aria-live', 'polite')
      if (quiet) name.dataset.quiet = ''
      const at = () => { const i = vals.indexOf(look !== null ? look : value()); return i < 0 ? 0 : i }
      // NOTE 2026-12 (2.13.1, S73, §8.33) : les flèches bouclent toujours, de la dernière cour à la première et
      //   inversement ; une cour grisée par l'effectif se saute dans le sens du geste.
      const wrap = (i) => ((i % vals.length) + vals.length) % vals.length
      function go(i, dir) {
        const d = live()
        dir = dir || (i > at() ? 1 : -1)
        let j = wrap(i)
        if (chef && isChef()) {
          for (let n = 0; n < vals.length && isOff(d, vals[j]); n++) j = wrap(j + dir)
          if (isOff(d, vals[j])) return shake(MIX_BUZZ_MS)
          look = null
          if (value() !== vals[j]) choose('opt', [def.key, vals[j]], vals[j])
        } else { look = vals[j]; paint() }
      }
      prev.addEventListener('click', () => go(at() - 1, -1))
      next.addEventListener('click', () => go(at() + 1, 1))
      strip.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const d = e.key === 'ArrowLeft' ? -1 : 1; go(at() + d, d) }
      })
      let from = null
      strip.addEventListener('pointerdown', (e) => { from = e.clientX })
      strip.addEventListener('pointerup', (e) => {
        const dx = from === null ? 0 : e.clientX - from
        from = null
        if (Math.abs(dx) >= 32) go(at() + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1)
      })
      function paint() {
        const i = at()
        const d = live()
        const held = value()
        const cells = []
        // S73 : la bande boucle aussi ; une voisine n'est vide que s'il y a trop peu de cours pour la remplir.
        const loop = vals.length > 2 * COUR_SIDE
        for (let k = all ? 0 : i - COUR_SIDE; k <= (all ? vals.length - 1 : i + COUR_SIDE); k++) {
          const b = el('button', 'pad-cour__item')
          b.type = 'button'
          if (!all && !loop && (k < 0 || k >= vals.length)) { b.dataset.empty = ''; b.disabled = true; b.tabIndex = -1; cells.push(b); continue }
          const v = vals[wrap(k)]
          b.dataset.dist = String(Math.abs(k - i))
          b.setAttribute('role', 'option')
          b.setAttribute('aria-selected', String(v === held))
          b.setAttribute('aria-label', optText(def, v) + (isOff(d, v) ? ', ' + fairText(d, v) : ''))
          if (isOff(d, v)) b.dataset.off = ''
          if (v === held) b.dataset.held = ''
          const img = put(b, 'img', 'pad-cour__art hidden')
          img.alt = ''
          setArt(img, artUrl(key + '=' + String(v)) || artUrl('terrain:' + def.key))
          // NOTE 2026-12 (2.13.1, S61, S39) : toucher la vignette du centre passe à la suivante, comme la valeur d'un
          //   curseur ; il ne faisait rien (la tenue), et une voisine reste un saut direct vers elle.
          if (all) b.dataset.value = String(v)
          else if (k === i) b.dataset.act = 'cycle'
          b.addEventListener('click', () => (k !== i ? go(k) : all ? null : go(i + 1, 1)))
          cells.push(b)
        }
        strip.replaceChildren(...cells)
        const v = vals[i]
        const fair = fairText(d, v)
        name.textContent = optText(def, v) + (fair ? ' · ' + fair : '') + (v !== held ? ' (aperçu)' : '')
        prev.disabled = next.disabled = vals.length < 2
      }
      tiles.push(paint)
    }

    // DEPRECATED 2026-12 (2.13.1, S48, S53) : étape Terrain en trois onglets, remplacée par buildTerrain d'un seul écran ;
    //   gardée jusqu'à l'accord du propriétaire.
    let terTab = { mode: '', at: 0 }
    const TER_SWIPE_PX = 48
    function buildTerrainTabs(body, chef, pre) {
      const tiles = []
      const t = pre.terrain
      const defs = shownDefs(pre).flatMap((g) => g.defs)
      const lay = t ? defs.find((d) => d.key === t.layout && Array.isArray(d.choices) && d.choices.length) || null : null
      // À l'étape Terrain l'écran n'envoie que les options du Terrain (PROTOCOL §43) ; un écran qui enverrait tout ne
      // montre ici que les éléments déclarés.
      // NOTE 2026-12 (2.13.1, S27 bis, PROTOCOL §50.8) : une taille à deux axes (t.size) a sa page « Taille », peinte
      //   par le noyau ; ses deux options (w, h) ne sont alors jamais des tuiles. Un noyau d'avant gardé en cache, sans
      //   paintPlan, les rend en tuiles à flèches dans « Éléments », un cran par appui (compatibilité du §50.9).
      const size = sizeOf(t)
      const sizeUi = Boolean(size && typeof (globalThis.ArcadianKernel || {}).paintPlan === 'function')
      const parts = defs.filter((d) => d !== lay && (!t || t.parts.includes(d.key) || (size && !sizeUi && (d.key === size.w || d.key === size.h))))
      const hint = el('p', 'pad-pre__hint')
      const locked = chef ? '' : ' Seul l’hôte le change.'
      // La ligne d'aide dit l'effet de la tuile touchée (la tuile n'a que son dessin et son nom, S16, Y15).
      const sayLock = (x) => {
        hint.textContent = locked ? (/[.!?…]$/.test(x) ? x : x + '.') + locked : x
        showIf(hint, Boolean(hint.textContent))
      }
      const pages = []
      if (lay) pages.push({ name: 'Disposition', fill: (page) => buildLayout(page, lay, chef, tiles) })
      if (sizeUi) pages.push({ name: 'Taille', fill: (page) => buildSize(page, chef, tiles) })
      if (parts.length) {
        pages.push({ name: 'Éléments', fill: (page) => {
          const grid = put(page, 'div', 'pad-pre__tiles pad-pre__parts')
          for (const def of parts) buildOptTile(grid, def, chef, sayLock, tiles)
        } })
      }
      if (!pages.length) {
        put(body, 'p', 'pad-pre__value', 'Rien à choisir')
        return () => {}
      }
      body.dataset.terrain = ''
      const mode = pre.variant || ''
      if (terTab.mode !== mode || terTab.at >= pages.length) terTab = { mode, at: 0 }
      const bar = pages.length > 1 ? put(body, 'div', 'pad-pre__tabs pad-pre__pages-tabs') : null
      if (bar) bar.setAttribute('role', 'tablist')
      const nodes = pages.map((p, i) => {
        const page = put(body, 'section', 'pad-pre__page')
        page.setAttribute('aria-label', p.name)
        if (bar) page.setAttribute('role', 'tabpanel')
        // Une page peut rendre de quoi se remesurer une fois montrée (la Taille, mesurée cachée, n'a aucune largeur).
        p.shown = p.fill(page)
        return page
      })
      const buttons = bar ? pages.map((p, i) => {
        const b = put(bar, 'button', 'pad-pre__tab', p.name)
        b.type = 'button'
        b.setAttribute('role', 'tab')
        b.addEventListener('click', () => { terTab.at = i; apply() })
        return b
      }) : []
      function apply() {
        buttons.forEach((b, i) => { setOn(b, i === terTab.at); b.setAttribute('aria-selected', String(i === terTab.at)) })
        nodes.forEach((n, i) => showIf(n, i === terTab.at))
        const on = pages[terTab.at]
        if (on && typeof on.shown === 'function') on.shown()
      }
      // Glisser d'une page à l'autre : un geste horizontal franc (plus large que haut), jamais sur le carrousel des
      // dispositions, où le même geste change de disposition, ni sur l'aperçu de la taille et ses axes (C13), où glisser
      // le long de l'axe x règle la largeur.
      let from = null
      body.addEventListener('pointerdown', (e) => { from = e.target.closest('.pad-pre__lay-stage, .pad-size__stage') ? null : { x: e.clientX, y: e.clientY } })
      body.addEventListener('pointerup', (e) => {
        const f = from
        from = null
        if (!f || pages.length < 2) return
        const dx = e.clientX - f.x
        if (Math.abs(dx) < TER_SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - f.y) * 2) return
        const next = Math.max(0, Math.min(pages.length - 1, terTab.at + (dx < 0 ? 1 : -1)))
        if (next !== terTab.at) { terTab.at = next; apply() }
      })
      body.append(hint)
      showIf(hint, false)
      apply()
      return () => tiles.forEach((update) => update())
    }

    // Page « Disposition » (NOTE 2026-12, 2.13.1, S23, Y15 : relevé de la vitrine à 390 × 844 et 717 × 512) : un
    // carrousel, comme celui des persos, plutôt que la rangée de 18 vignettes qui défilait de 1 800 px en largeur et
    // poussait la page de 164 px au pliant. Le plan vrai de la disposition montrée (`opt:<layout>=<valeur>`, sinon le
    // dessin du terrain `terrain:<layout>`) en grand entre ‹ et › (dans le flux, jamais posés sur l'image, S15), son nom,
    // sa phrase, ses effectifs justes et « n sur N ». Le chef passe d'une disposition permise à la suivante et la choisit
    // du même geste ; les autres feuillettent toutes les dispositions pour eux seuls, la tenue rappelée dessous ; une
    // disposition que l'effectif ne permet pas (J6) se montre grisée avec sa raison. On glisse aussi sur l'image.
    function buildLayout(page, def, chef, tiles) {
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      const vals = def.choices.map((c) => c.v)
      let look = -1
      let held
      const stage = put(page, 'div', 'pad-pre__lay-stage')
      stage.setAttribute('role', 'group')
      stage.setAttribute('aria-roledescription', 'carrousel')
      stage.setAttribute('aria-label', def.label)
      const prev = put(stage, 'button', 'pad-pre__lay-arrow', '‹')
      const big = put(stage, 'figure', 'pad-pre__lay-big')
      const next = put(stage, 'button', 'pad-pre__lay-arrow', '›')
      prev.type = next.type = 'button'
      prev.setAttribute('aria-label', 'Disposition précédente')
      next.setAttribute('aria-label', 'Disposition suivante')
      const art = artBox(big, 'pad-pre__lay-art', def.label)
      const cap = put(page, 'div', 'pad-pre__lay-cap')
      cap.setAttribute('aria-live', 'polite')
      const top = put(cap, 'p', 'pad-pre__lay-top')
      const name = put(top, 'span', 'pad-pre__lay-name')
      const count = put(top, 'span', 'pad-pre__lay-count')
      const said = put(cap, 'span', 'pad-pre__lay-hint')
      const why = put(cap, 'span', 'pad-pre__lay-why')
      const kept = put(cap, 'span', 'pad-pre__lay-kept')
      function paint() {
        const d = live()
        const v = vals[look]
        const off = isOff(d, v)
        stage.dataset.aim = 'lay:' + v
        big.dataset.off = off ? 'on' : ''
        art.set(artUrl(key + '=' + String(v)) || artUrl('terrain:' + def.key) || artUrl('cover'), optText(def, v))
        name.textContent = optText(def, v)
        count.textContent = (look + 1) + ' sur ' + vals.length
        said.textContent = hintFor(def, v) || ''
        showIf(said, Boolean(said.textContent))
        why.textContent = off ? fairText(d, v) : ''
        showIf(why, Boolean(why.textContent))
        const h = value()
        kept.textContent = h !== v && h !== undefined ? (chef ? 'Choisie : ' : 'Choisie par l’hôte : ') + optText(def, h) : ''
        showIf(kept, Boolean(kept.textContent))
        stage.setAttribute('aria-label', def.label + ' : ' + optText(def, v) + ', ' + count.textContent)
      }
      // Pas de -1 ou +1, en boucle. Le chef saute les dispositions grisées et choisit celle où il s'arrête.
      function step(dir) {
        const d = live()
        for (let n = 1; n <= vals.length; n++) {
          const i = (look + dir * n + vals.length * n) % vals.length
          if (chef && isChef() && isOff(d, vals[i])) continue
          look = i
          break
        }
        paint()
        if (chef && state.pre && isChef() && !isOff(d, vals[look]) && value() !== vals[look]) choose('opt', [def.key, vals[look]], vals[look])
      }
      prev.addEventListener('click', () => step(-1))
      next.addEventListener('click', () => step(1))
      let from = null
      big.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY } })
      big.addEventListener('pointerup', (e) => {
        const f = from
        from = null
        if (!f) return
        const dx = e.clientX - f.x
        if (Math.abs(dx) >= TER_SWIPE_PX && Math.abs(dx) >= Math.abs(e.clientY - f.y) * 2) step(dx < 0 ? 1 : -1)
        else openTip(optText(def, vals[look]), [hintFor(def, vals[look]), fairText(live(), vals[look])], artUrl(key + '=' + vals[look]), panArg(def.key, vals[look]))
      })
      tiles.push(() => {
        const h = value()
        // La disposition tenue revient à l'écran quand l'hôte en change (ou au premier tracé).
        if (h !== held) {
          held = h
          const i = vals.indexOf(h)
          if (i >= 0) look = i
        }
        if (look < 0) look = 0
        paint()
      })
    }

    /* Page « Taille » (NOTE 2026-12, 2.13.1, S27 bis, conception §3.3, PROTOCOL §50.8) : « très visuel, juste
       appuyer ». L'aperçu du vrai terrain, peint par le noyau (ArcadianKernel.paintPlan, le même qu'à l'écran et chez
       le visionneur) aux couleurs du thème du jeu, dans un cadre fixe qui contient la plus grande taille du mode ; axe y
       à droite, axe x dessous. Gestes de l'hôte : toucher une case (le coin bas droit du terrain y va), toucher ou
       glisser le long d'un axe ; flèches sur un axe qui a le focus. Ni bouton, ni case à cocher, rien posé sur
       l'aperçu (S15, S16) ; aucun défilement : le cadre se mesure sur la place libre de la page (Y15, RC-12).
       Le doigt est servi sans attendre le relais : pendant le geste, la trame de la nouvelle taille et les départs
       rapides du noyau (rimStarts, quick) ; le plan vrai revient avec data.pre au repos. pick size part au plus toutes
       les 125 ms (la dernière valeur gagne), toujours la valeur finale au relâcher, jamais deux fois la même (§50.3),
       hors de la file des choix (débit propre sizeBox du relais, comme look). Les autres voient sans changer. */
    /* NOTE 2026-12-22 (2.13.2, s98-telephone, S98, SPEC §40.11, PROTOCOL §50.12) : « l'hôte fait tout depuis son
       téléphone et voit ce qu'il choisit ». Sans taille réglable (Aventure), le Terrain montre en tête la vraie salle de
       départ du monde et de la salle choisis, peinte par le noyau (paintPlan, comme l'écran et la vue distante) d'après
       data.pre.terrain.room. Sans geste : le choix se fait dessous (cour, salle). La toile est posée en absolu dans la
       section, qui prend la hauteur que laissent la cour et les tuiles : rien ne défile à 360 × 640 ni à 320 × 568.
       Salle en route (un choix changé) : la dernière peinte reste, estompée (data-room="attente"). */
    function buildRoom(page, tiles) {
      const K = globalThis.ArcadianKernel
      const cv = put(page, 'canvas', 'pad-ter__room-plan')
      cv.setAttribute('role', 'img')
      cv.setAttribute('aria-label', 'Salle de départ')
      let last = null
      function paint() {
        if (!page.isConnected) return
        const t = state.pre && state.pre.terrain
        const r = t && t.room
        if (r && r.plan) last = r
        page.dataset.room = r && r.plan ? 'vrai' : 'attente'
        const W = page.clientWidth
        const H = page.clientHeight
        if (!last || !W || !H) return
        const px = Math.max(2, Math.floor(Math.min(W / last.cols, H / last.rows) * 4) / 4)
        const w = Math.round(last.cols * px)
        const h = Math.round(last.rows * px)
        const dpr = Math.min(3, window.devicePixelRatio || 1)
        cv.style.width = w + 'px'
        cv.style.height = h + 'px'
        cv.width = Math.max(1, Math.round(w * dpr))
        cv.height = Math.max(1, Math.round(h * dpr))
        const ctx = cv.getContext ? cv.getContext('2d') : null
        if (!ctx) return
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        K.paintPlan(ctx, { cols: last.cols, rows: last.rows, plan: last.plan, legend: last.legend, tint: last.tint || undefined, starts: last.starts,
          theme: state.theme || undefined, font: getComputedStyle(page).fontFamily || 'sans-serif' }, px)
      }
      tiles.push(paint)
      if (typeof ResizeObserver === 'function') new ResizeObserver(() => requestAnimationFrame(paint)).observe(page)
      return paint
    }

    const SIZE_SEND_MS = 125
    // Bandes des axes : graduations et chiffres sur 30 px, la bulle de la valeur à côté, jamais sur le dessin (cible
    // de 44 px au moins dans les deux sens).
    const SIZE_TICK_PX = 30
    const SIZE_AXIS_X_PX = 52
    const SIZE_AXIS_Y_PX = 64
    const SIZE_GAP_PX = 4
    const SIZE_BUZZ_MS = 8
    const SIZE_SAY_MS = 1000
    function buildSize(page, chef, tiles) {
      const K = globalThis.ArcadianKernel
      const box = put(page, 'div', 'pad-size')
      const stage = put(box, 'div', 'pad-size__stage')
      const plan = put(stage, 'canvas', 'pad-size__plan')
      plan.setAttribute('aria-hidden', 'true')
      const axis = (cls, label) => {
        const a = put(stage, 'div', 'pad-size__axis ' + cls)
        a.setAttribute('role', 'slider')
        a.setAttribute('aria-label', label)
        a.setAttribute('aria-orientation', cls.endsWith('--y') ? 'vertical' : 'horizontal')
        if (chef) a.tabIndex = 0
        else a.setAttribute('aria-disabled', 'true')
        const cv = put(a, 'canvas', 'pad-size__ticks')
        cv.setAttribute('aria-hidden', 'true')
        const bubble = put(a, 'span', 'pad-size__bubble')
        bubble.setAttribute('aria-hidden', 'true')
        return { a, cv, bubble }
      }
      const yAx = axis('pad-size__axis--y', 'Hauteur du terrain')
      const xAx = axis('pad-size__axis--x', 'Largeur du terrain')
      const words = put(box, 'p', 'pad-size__words')
      words.setAttribute('aria-live', 'polite')
      const big = put(words, 'span', 'pad-size__big')
      const sub = put(words, 'span', 'pad-size__sub')
      const note = put(box, 'p', 'pad-size__note')
      labelTip(words, 'Taille du terrain', () => openTip('Taille', [
        'Fais glisser le terrain, ou touche une case.',
        'Sans y toucher, elle suit le nombre de joueurs.'].concat(partTips())))
      // Les petites cartes du Terrain n'ont pas de « i » (pieceLabel) : leurs phrases se lisent ici, une par élément.
      function partTips() {
        const pre = state.pre
        const keys = pre && pre.terrain ? pre.terrain.parts : []
        return (pre ? shownDefs(pre).flatMap((g) => g.defs) : []).filter((d) => keys.includes(d.key) && d.hint)
          .map((d) => d.label + ' : ' + d.hint)
      }
      let px = 0
      let fitFor = ''
      let shown = null
      let holdAt = 0
      let drag = null
      let sent = null
      let sentAt = 0
      let sendTimer = 0
      let sayUntil = 0
      let refit = false
      const sz = () => sizeOf(state.pre && state.pre.terrain)
      const cellsOf = (s, c) => s.base + s.step * c
      // Crans permis sur un axe : ceux dont le nombre de cases tient entre le minimum (relevé par la disposition) et le
      // maximum du mode ; un nombre de cases visé se ramène au cran permis le plus proche (l'impair, quand step vaut 2).
      const cranRange = (s, i) => [Math.max(0, Math.ceil((s.min[i] - s.base) / s.step)), Math.max(0, Math.floor((s.max[i] - s.base) / s.step))]
      const cranOf = (s, i, cells) => {
        const [lo, hi] = cranRange(s, i)
        return Math.max(lo, Math.min(hi, Math.round((cells - s.base) / s.step)))
      }
      const hostCrans = (s) => [cranOf(s, 0, s.cols), cranOf(s, 1, s.rows)]
      const same = (a, b) => Boolean(a && b && a[0] === b[0] && a[1] === b[1])
      // Valeur montrée : celle du doigt pendant le geste, puis tant que l'écran ne l'a ni redite ni laissée passer 1,5 s.
      function current(s) {
        if (shown && !drag && (same(shown, hostCrans(s)) || Date.now() - holdAt > PICK_WANT_MS)) shown = null
        return shown || hostCrans(s)
      }
      const canSet = () => Boolean(chef && isChef() && state.joined && (state.phase === 'lobby' || state.phase === 'over'))
      function say(text) {
        sayUntil = Date.now() + SIZE_SAY_MS
        note.textContent = text
        showIf(note, true)
        setTimeout(() => { if (box.isConnected) paint() }, SIZE_SAY_MS + 30)
      }
      // Cadre : la plus grande taille du mode à case constante, sur la largeur de la page et la hauteur qu'elle laisse
      // libre dans le corps de l'étape (qui ne défile pas à 360 × 640) ; remesuré à chaque changement de place.
      function fit(s) {
        const W = stage.clientWidth
        const scroller = box.closest('.pad-pre__body')
        if (!W || !scroller) return false
        const key = [W, scroller.clientHeight, s.max[0], s.max[1], window.innerWidth, window.innerHeight].join()
        if (key === fitFor && px) return true
        setCss(1, s)
        // NOTE 2026-12-22 (2.13.2, capture 30, R9) : la section de l'aperçu grandit (flex 1 0 auto, controller.css) ;
        //   mesurée grandie, elle comptait la place libre pour pleine. Le temps de la mesure, elle reste à son contenu.
        page.style.flexGrow = '0'
        const top = scroller.getBoundingClientRect().top - scroller.scrollTop + scroller.clientTop
        let used = 0
        for (const child of scroller.children) {
          if (child.offsetParent === null) continue
          used = Math.max(used, child.getBoundingClientRect().bottom - top)
        }
        page.style.flexGrow = ''
        used += parseFloat(getComputedStyle(scroller).paddingBottom) || 0
        const free = scroller.clientHeight - used + s.max[1]
        const byW = (W - SIZE_AXIS_Y_PX - SIZE_GAP_PX) / s.max[0]
        const byH = free / s.max[1]
        // NOTE 2026-12-23 (2.13.3, vu à l'écran, 390 × 844) : 3 px la case au plus petit donnait un plan de 60 px, chiffres
        //   l'un sur l'autre, pendant que l'étape défilait déjà. Sous 7 px le plan ne sert plus : l'étape défile un peu plus.
        // 2.13.3 (E3, vu à l'écran le 2026-12-24) : debout, 10 px : à 7, le terrain tenait dans un quart de la largeur.
        px = Math.max(Math.min(window.innerHeight > window.innerWidth ? 10 : 7, byW), Math.min(40, Math.floor(Math.min(byW, byH) * 4) / 4))
        fitFor = key
        setCss(px, s)
        return true
      }
      function setCss(p, s) {
        const w = Math.round(s.max[0] * p)
        const h = Math.round(s.max[1] * p)
        stage.style.setProperty('--size-w', w + 'px')
        stage.style.setProperty('--size-h', h + 'px')
        for (const [cv, cw, ch] of [[plan, w, h], [xAx.cv, w, SIZE_TICK_PX], [yAx.cv, SIZE_TICK_PX, h]]) {
          const dpr = Math.min(3, window.devicePixelRatio || 1)
          cv.style.width = cw + 'px'
          cv.style.height = ch + 'px'
          cv.width = Math.max(1, Math.round(cw * dpr))
          cv.height = Math.max(1, Math.round(ch * dpr))
        }
      }
      const ctxOf = (cv) => {
        const ctx = cv.getContext ? cv.getContext('2d') : null
        if (ctx) ctx.setTransform(cv.width / Math.max(1, parseFloat(cv.style.width) || 1), 0, 0, cv.height / Math.max(1, parseFloat(cv.style.height) || 1), 0, 0)
        return ctx
      }
      // Graduations d'un axe : un trait par case, un trait long et un chiffre aux tailles permises (un sur deux quand
      // ils se serrent), la marque « taille d'origine » (point plein) et l'encoche « carré » (petit carré creux).
      function ticks(ax, s, i, now, ink, muted) {
        const ctx = ctxOf(ax.cv)
        if (!ctx) return
        const n = s.max[i]
        const y = i === 1
        // NOTE 2026-12 (2.13.2, VAGUE-2 §21) : l'axe y est à gauche du cadre ; ses traits partent du bord droit de la
        //   bande (celui qui touche l'aperçu), d'où la distance comptée depuis ce bord. L'axe x garde son dessin.
        const ox = (d) => SIZE_TICK_PX - d
        ctx.clearRect(0, 0, y ? SIZE_TICK_PX : n * px, y ? n * px : SIZE_TICK_PX)
        const [lo, hi] = cranRange(s, i)
        // NOTE 2026-12 (2.13.3, E6, Y34) : chiffres de 16 px, écrits moins souvent plutôt que plus petits ; aucun là où
        //   tombent le point de la taille d'origine et l'encoche « carré ». DEPRECATED 2026-12 : de 9 à 12 px.
        const every = Math.max(1, Math.ceil((y ? 20 : 28) / (s.step * px)))
        const taken = [s.auto[i], cellsOf(s, current(s)[1 - i])]
        ctx.font = '700 16px ' + (getComputedStyle(box).fontFamily || 'sans-serif')
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        for (let k = 0; k < n; k++) {
          const at = (k + 0.5) * px
          const cran = (k + 1 - s.base) / s.step
          const ok = Number.isInteger(cran) && cran >= lo && cran <= hi
          ctx.fillStyle = ok ? ink : muted
          ctx.globalAlpha = ok ? 0.9 : 0.35
          const len = ok ? 9 : 4
          if (y) ctx.fillRect(ox(len), at - 0.75, len, 1.5)
          else ctx.fillRect(at - 0.75, 0, 1.5, len)
          if (ok && (cran - lo) % every === 0 && k + 1 !== now && !taken.includes(k + 1)) {
            ctx.globalAlpha = 0.85
            if (y) ctx.fillText(String(k + 1), ox(20), at)
            else ctx.fillText(String(k + 1), at, 21)
          }
        }
        ctx.globalAlpha = 1
        ctx.fillStyle = ink
        const mark = (k, draw) => { if (k >= 1 && k <= n) draw((k - 0.5) * px) }
        mark(s.auto[i], (at) => {
          ctx.beginPath()
          if (y) ctx.arc(ox(12), at, 3, 0, Math.PI * 2)
          else ctx.arc(at, 12, 3, 0, Math.PI * 2)
          ctx.fill()
        })
        ctx.strokeStyle = ink
        ctx.lineWidth = 1.5
        mark(cellsOf(s, current(s)[1 - i]), (at) => { if (y) ctx.strokeRect(ox(16), at - 4, 8, 8); else ctx.strokeRect(at - 4, 8, 8, 8) })
      }
      const QUALITY = [[0.7, 'Petit terrain'], [1.3, 'Terrain moyen'], [2, 'Grand terrain'], [Infinity, 'Très grand terrain']]
      function paint() {
        const s = sz()
        if (!s || !K || typeof K.paintPlan !== 'function') return
        if (!drag && !fit(s)) return
        const [cl, ch] = current(s)
        const cols = cellsOf(s, cl)
        const rows = cellsOf(s, ch)
        const real = cols === s.cols && rows === s.rows
        const n = s.starts.length || 2
        const starts = real && s.starts.length ? s.starts
          : typeof K.rimStarts === 'function' ? K.rimStarts(cols, rows, n, { pillars: s.pillars, quick: true }) : []
        const ctx = ctxOf(plan)
        const font = getComputedStyle(box).fontFamily || 'sans-serif'
        if (ctx) {
          ctx.clearRect(0, 0, s.max[0] * px, s.max[1] * px)
          K.paintPlan(ctx, { cols, rows, plan: real ? s.plan || undefined : undefined, legend: real ? s.legend || undefined : undefined,
            tint: real ? s.tint || undefined : undefined, starts, max: s.max, min: s.min, pillars: s.pillars || null, theme: state.theme || undefined, font }, px)
        }
        const cs = getComputedStyle(box)
        const ink = cs.color || '#ffffff'
        const muted = getComputedStyle(sub).color || ink
        ticks(xAx, s, 0, cols, ink, muted)
        ticks(yAx, s, 1, rows, ink, muted)
        xAx.bubble.textContent = String(cols)
        yAx.bubble.textContent = String(rows)
        xAx.bubble.style.left = (cols - 0.5) * px + 'px'
        yAx.bubble.style.top = (rows - 0.5) * px + 'px'
        for (const [ax, i, v, unit] of [[xAx, 0, cols, ' colonnes'], [yAx, 1, rows, ' rangées']]) {
          ax.a.setAttribute('aria-valuemin', String(cellsOf(s, cranRange(s, i)[0])))
          ax.a.setAttribute('aria-valuemax', String(cellsOf(s, cranRange(s, i)[1])))
          ax.a.setAttribute('aria-valuenow', String(v))
          ax.a.setAttribute('aria-valuetext', v + unit)
        }
        // Mots, calculés sur place (ils ne voyagent pas, §50.6) : « 15 × 13 cases », puis largeur, hauteur et la taille
        // rapportée à celle d'origine de l'effectif ; dessous, une seule ligne : qui choisit, l'égalité à 8, ou la
        // taille qui suit encore l'effectif.
        const ratio = (cols * rows) / Math.max(1, s.auto[0] * s.auto[1])
        // NOTE 2026-12 (2.13.3, E6, Y34) : à l'œil, « 15 × 13 » seul ; la phrase entière (sub) reste lue à voix haute, et
        //   ce que la taille change à 8 joueurs passe derrière le « i ».
        big.textContent = cols + ' × ' + rows
        sub.textContent = cols + ' de large, ' + rows + ' de haut · ' + QUALITY.find((q) => ratio < q[0])[1]
        // TR-07 (D-465) : la même phrase qu'à l'écran quand un élément coché n'a pas de place à cette taille.
        if (Date.now() >= sayUntil) {
          note.textContent = s.miss
          showIf(note, Boolean(s.miss))
        }
        if (!drag) {
          const scroller = box.closest('.pad-pre__body')
          // Une ligne de mots de plus (texte agrandi, phrase plus longue) : le cadre se remesure une fois, sans boucle.
          if (scroller && scroller.scrollHeight > scroller.clientHeight + 1 && fitFor && !refit) {
            refit = true
            fitFor = ''
            paint()
            refit = false
          }
        }
      }
      // Envoi regroupé : au plus un pick size par 125 ms ; la dernière valeur gagne ; jamais celle qui vient de partir,
      // ni, au premier envoi d'un geste, celle que l'écran tient déjà.
      function push() {
        clearTimeout(sendTimer)
        sendTimer = 0
        const s = sz()
        if (!shown || !s || !canSet()) return
        if (same(shown, sent) || (!sent && same(shown, hostCrans(s)))) return
        const wait = SIZE_SEND_MS - (Date.now() - sentAt)
        if (wait > 0) { sendTimer = setTimeout(push, wait); return }
        sent = shown.slice()
        sentAt = Date.now()
        relayWrite('pick', { t: 'pick', k: 'size', v: sent.slice() }, 'size', sent.slice())
      }
      function setTo(next) {
        const s = sz()
        if (!s) return
        const was = current(s)
        if (same(next, was)) return
        shown = next
        holdAt = Date.now()
        buzz(SIZE_BUZZ_MS)
        paint()
        push()
        setTimeout(() => { if (box.isConnected && !drag) paint() }, PICK_WANT_MS + 60)
      }
      // Case visée par un point de l'écran : colonne et rangée du cadre, bornées au cadre.
      function aim(e, how) {
        const s = sz()
        if (!s || !px) return
        const r = plan.getBoundingClientRect()
        const c = Math.max(0, Math.min(s.max[0] - 1, Math.floor((e.clientX - r.left) / px)))
        const k = Math.max(0, Math.min(s.max[1] - 1, Math.floor((e.clientY - r.top) / px)))
        const was = current(s)
        setTo([how === 'y' ? was[0] : cranOf(s, 0, c + 1), how === 'x' ? was[1] : cranOf(s, 1, k + 1)])
      }
      stage.addEventListener('pointerdown', (e) => {
        if (!canSet()) {
          if (!chef || !isChef()) say(((state.pre && state.pre.chefName) || 'L’hôte') + ' choisit la taille')
          return
        }
        e.preventDefault()
        const how = e.target.closest('.pad-size__axis--x') ? 'x' : e.target.closest('.pad-size__axis--y') ? 'y' : e.target === plan ? 'xy' : ''
        if (!how) return
        drag = { id: e.pointerId, how }
        sent = null
        try { stage.setPointerCapture(e.pointerId) } catch (err) { /* pointeur déjà relâché */ }
        aim(e, how)
      })
      stage.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) aim(e, drag.how) })
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return
        drag = null
        holdAt = Date.now()
        push()
        paint()
      }
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(type, end)
      // Flèches sur un axe qui a le focus : un cran ; ↓ fait descendre le bord bas, comme à l'écran (§50.7).
      for (const [ax, i] of [[xAx, 0], [yAx, 1]]) {
        ax.a.addEventListener('keydown', (e) => {
          const s = sz()
          const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: i ? -1 : 1, ArrowDown: i ? 1 : -1 }[e.key]
          if (!s || !d || !canSet()) return
          e.preventDefault()
          const [lo, hi] = cranRange(s, i)
          const now = current(s).slice()
          now[i] = Math.max(lo, Math.min(hi, now[i] + d))
          sent = null
          setTo(now)
        })
      }
      if (typeof ResizeObserver === 'function') {
        // Le corps de l'étape, pas la page : le cadre change la hauteur de la page, ce qui bouclerait (erreur
        // « ResizeObserver loop » relevée par la vitrine) ; repeint à l'image suivante.
        const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (!box.isConnected) return ro.disconnect(); paint() }))
        const scroller = box.closest('.pad-pre__body')
        if (scroller) ro.observe(scroller)
      }
      tiles.push(() => paint())
      return () => { fitFor = ''; paint() }
    }

    // DEPRECATED 2026-12 (2.13.1, S10, S14) : un écran 2.13.0 gardé en cache peut encore dire l'étape `prereglage` ; la
    //   manette n'y montre plus de grille (buildPrereglage n'est plus appelée) et attend que l'écran passe aux Règles.
    function buildPresetGone(body, chef) {
      put(body, 'p', 'pad-pre__text', chef ? 'Touche « Suivant »' : 'L’hôte règle la partie')
      return () => {}
    }

    /* Une tuile de réglage (décisions 2 et 5) : valeur en mots, image de la valeur, libellé dessous. Le chef touche : un
       choix, un nombre ou un texte ouvre la feuille de valeurs. Les autres voient la même tuile sans pouvoir la changer ;
       la toucher en montre l'aide. data-changed : valeur différente du défaut que dit l'hôte.
       NOTE 2026-12 (2.13.1, S16, S2) : un `set` donne une grande tuile par case (buildCases), un oui/non une tuile
       allumée ou éteinte (buildToggle) ; plus de case à cocher ni de feuille de cases dans l'avant-partie. */
    function buildOptTile(grid, def, chef, sayLock, tiles) {
      if (def.type === 'set') return buildCases(grid, def, chef, sayLock, tiles)
      if (def.type === 'toggle') return buildToggle(grid, def, chef, sayLock, tiles)
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const tile = put(grid, 'button', 'pad-pre__tile')
      tile.type = 'button'
      Object.assign(tile.dataset, { key: def.key, type: def.type })
      const img = put(tile, 'img', 'pad-pre__tile-art hidden')
      img.alt = ''
      // NOTE 2026-12 (2.13, Z18) : dessin de repli sous l'image, caché dès qu'elle est chargée (§28.4).
      const glyph = put(tile, 'span', 'pad-pre__glyph')
      glyph.setAttribute('aria-hidden', 'true')
      const val = put(tile, 'span', 'pad-pre__tile-value')
      put(tile, 'span', 'pad-pre__tile-label', def.label)
      const fixed = def.type === 'color' && !def.choices.length
      if (!chef || fixed) tile.setAttribute('aria-disabled', 'true')
      // v1.14 (§23.6) : « ? » et appui long : le réglage, sa valeur et ce qu'elle change (hints, vh).
      const explain = () => tipOption(def, value())
      tipMark(tile, explain)
      tile.addEventListener('click', () => {
        sayLock(def.hint || def.label)
        if (!chef || fixed || !state.pre || !isChef()) return explain()
        openSheet(def)
      })
      tiles.push(() => {
        const v = value()
        val.textContent = optText(def, v)
        setArt(img, optArt(def, v) || repliUrl(def, v))
        glyph.textContent = glyphOf(val.textContent)
        tile.setAttribute('aria-label', def.label + ' : ' + optText(def, v))
        if (def.def !== undefined && v !== undefined && v !== def.def) tile.dataset.changed = ''
        else delete tile.dataset.changed
      })
    }

    /* Règles (décisions 2 et 5 ; NOTE 2026-12, 2.13.1, S9 : « Comment ça se joue ? ») : toutes les options du mode hors
       Terrain, en tuiles illustrées rangées par groupe (onglets). Plus de ligne de base, de tuile « Préréglage » ni de
       feuille des préréglages : ils ne viennent plus que d'un écran 2.13.0 (DEPRECATED 2026-12, S10, S14). */
    function buildReglages(body, chef, pre) {
      // NOTE 2026-12 (2.13, SPEC §28.5) : plus de phrase en tête : les tuiles se touchent, la couronne dit qui règle.
      const tiles = []
      if (pre.preset && !pre.preset.list) baseLine(body, tiles)
      const hint = el('p', 'pad-pre__hint')
      // Audit 2.11.3, 18 : chez les autres, l'aide dit aussi qu'ils ne peuvent pas changer le réglage.
      const locked = chef ? '' : ' Seul l’hôte le change.'
      const sayLock = (t) => { hint.textContent = locked ? (/[.!?…]$/.test(t) ? t : t + '.') + locked : t }
      // Aux Règles, rien de ce qui se règle au Terrain (un écran qui enverrait encore tout, PROTOCOL §43).
      const t = pre.terrain
      const shown = shownDefs(pre).map((g) => ({ name: g.name, defs: g.defs.filter((d) => !t || (d.key !== t.layout && !t.parts.includes(d.key) && !(t.size && (d.key === t.size.w || d.key === t.size.h)))) }))
        .filter((g) => g.defs.length)
      const tabs = groupTabs(body, shown)
      for (const group of shown) {
        if (group.name) put(body, 'p', 'pad-pre__group', group.name).dataset.group = String(shown.indexOf(group))
        const grid = put(body, 'div', 'pad-pre__tiles')
        grid.dataset.group = String(shown.indexOf(group))
        for (const def of group.defs) buildOptTile(grid, def, chef, sayLock, tiles)
      }
      if (!tiles.length) put(body, 'p', 'pad-pre__value', 'Rien à régler')
      body.append(hint)
      // NOTE 2026-12 (2.13) : l'aide d'une tuile s'ouvre en grand (tipOption) ; la ligne du bas ne se montre plus.
      showIf(hint, false)
      tabs.apply()
      return () => tiles.forEach((update) => update())
    }

    /* NOTE 2026-12 (2.13.1, S38, S38 bis, S42, S51 ; SPEC §44, PROTOCOL §54, s31-interfaces §8.5) : une étape de pages
       (Rythme, Bombes, Mort, Bonus de départ, ou deux voisines réunies par le plan de l'écran). Tout se voit
       sans défiler ni ouvrir de feuille : un titre par page, puis UNE ligne de tuiles illustrées par option, chaque
       valeur une tuile (oui/non en deux tuiles, une plage en crans, une liste de cases en cases), la valeur tenue
       allumée. Les lignes se partagent la hauteur du corps (controller.css, .pad-pages) : à 360 × 640, sept lignes
       tiennent. Le chef touche une tuile pour la choisir ; les autres lisent son explication. Une plage trop longue
       (plus de 12 crans), une couleur ou un texte gardent leur tuile à feuille (buildOptTile). */
    const ROW_VALUES_MAX = 12
    function rowValues(def) {
      if (def.type === 'toggle') return [true, false]
      if (def.type === 'choice') return def.choices.map((c) => c.v)
      if (def.type === 'range' && rangeVals(def).length <= ROW_VALUES_MAX) return rangeVals(def)
      return null
    }
    // Titres des pages d'une étape : le libellé du plan est « A et b » pour deux pages (pagePlan du noyau) ; on le
    // recoupe, sinon les noms du catalogue (PAGES.LABELS, recopiés dans PRE_STEP_NAMES).
    // NOTE 2026-12 (S92 ; E6) : Règles en deux panneaux titrés d'un mot (PAGES.PANELS du noyau : « Partie », « Mort »).
    const PANELS = Object.assign({ reglages: 'Partie', mort: 'Mort' }, ((globalThis.ArcadianKernel || {}).PAGES || {}).PANELS || {})
    function pageTitles(entry) {
      if (entry.pages.length > 1 && entry.pages.every((p) => PANELS[p])) return entry.pages.map((p) => PANELS[p])
      if (entry.pages.length < 2) return [entry.label]
      const cut = entry.label.indexOf(' et ')
      if (cut > 0) {
        const b = entry.label.slice(cut + 4)
        return [entry.label.slice(0, cut), b.charAt(0).toUpperCase() + b.slice(1)]
      }
      return entry.pages.map((p) => PRE_STEP_NAMES[p])
    }
    // DEPRECATED 2026-12 (2.13.1, S57, S59, S61, S65 bis) : une ligne de tuiles par option, une tuile par valeur ;
    //   remplacée par buildPages en cartes (buildPiece), gardée jusqu'à l'accord du propriétaire, jamais appelée.
    function buildPagesRows(body, chef, pre) {
      const tiles = []
      const entry = (pre.plan || []).find((e) => e.step === pre.step) || { step: pre.step, pages: [pre.step], label: stepName(pre, pre.step) }
      const t = pre.terrain
      const defs = shownDefs(pre).flatMap((g) => g.defs)
        .filter((d) => !(t && t.size && (d.key === t.size.w || d.key === t.size.h)))
      const hint = el('p', 'pad-pre__hint')
      const locked = chef ? '' : ' Seul l’hôte le change.'
      const sayLock = (x) => { hint.textContent = locked ? (/[.!?…]$/.test(x) ? x : x + '.') + locked : x }
      const titles = pageTitles(entry)
      const box = put(body, 'div', 'pad-pages')
      box.dataset.pages = String(entry.pages.length)
      let rows = 0
      // NOTE 2026-12 (2.13.1, S39) : « Tout par défaut » de l'hôte (pick reset, étape vue), un seul, dans le titre de la
      //   première page ; caché quand toutes les options de l'étape sont à leur défaut.
      let reset = null
      entry.pages.forEach((pg, i) => {
        // Une option sans page (écran d'avant) va dans la première page de l'étape plutôt que de disparaître.
        const mine = defs.filter((d) => d.page === pg || (i === 0 && !entry.pages.includes(d.page)))
        if (!mine.length) return
        const sec = put(box, 'section', 'pad-optpage')
        sec.dataset.page = pg
        const head = put(sec, 'div', 'pad-page__head')
        put(head, 'p', 'pad-page__title', titles[i] || PRE_STEP_NAMES[pg])
        if (chef && !reset) {
          reset = put(head, 'button', 'pad-link-btn pad-page__reset', 'Tout par défaut')
          reset.type = 'button'
          reset.addEventListener('click', () => { const p = state.pre; if (p && isChef() && !navBusy()) sendPick('reset', p.step) })
        }
        for (const def of mine) { buildOptRow(sec, def, chef, sayLock, tiles); rows++ }
      })
      box.style.setProperty('--rows', String(Math.max(1, rows)))
      if (!rows) put(body, 'p', 'pad-pre__value', 'Rien à régler')
      body.append(hint)
      showIf(hint, false)
      return (p) => {
        tiles.forEach((update) => update())
        if (reset) {
          const changed = defs.some((d) => d.def !== undefined && p.options[d.key] !== undefined && JSON.stringify(p.options[d.key]) !== JSON.stringify(d.def))
          reset.hidden = p.def || !changed
        }
      }
    }

    function buildOptRow(parent, def, chef, sayLock, tiles) {
      const row = put(parent, 'div', 'pad-row')
      row.dataset.key = def.key
      const head = put(row, 'p', 'pad-row__label', def.label)
      const strip = put(row, 'div', 'pad-row__tiles')
      if (def.type === 'set') {
        strip.dataset.kind = 'set'
        strip.dataset.count = String(def.choices.length)
        buildCases(strip, def, chef, sayLock, tiles)
        return
      }
      const vals = rowValues(def)
      if (!vals) {
        strip.dataset.kind = 'sheet'
        buildOptTile(strip, def, chef, sayLock, tiles)
        return
      }
      strip.dataset.count = String(vals.length)
      strip.setAttribute('role', 'radiogroup')
      strip.setAttribute('aria-label', def.label)
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      if (!chef) row.dataset.locked = ''
      const bs = vals.map((v) => {
        const b = put(strip, 'button', 'pad-pre__tile pad-row__tile')
        b.type = 'button'
        b.setAttribute('role', 'radio')
        Object.assign(b.dataset, { key: def.key, type: def.type, v: String(v) })
        const img = put(b, 'img', 'pad-row__art hidden')
        img.alt = ''
        setArt(img, artUrl(key + '=' + String(v)) || repliUrl(def, v))
        put(b, 'span', 'pad-row__name', optText(def, v))
        const explain = () => tipOption(def, v)
        tipMark(b, explain)
        b.addEventListener('click', () => {
          sayLock(hintFor(def, v) || def.hint || def.label)
          if (!chef || !state.pre || !isChef()) return explain()
          if (isOff(live(), v)) { shake(MIX_BUZZ_MS); return explain() }
          if (value() !== v) choose('opt', [def.key, v], v)
        })
        return b
      })
      // NOTE 2026-12 : six tuiles et plus aux noms longs (« Chasseur de têtes ») ne tiennent pas sur une ligne de 360 px
      //   sans rogner ; la ligne passe alors sur deux rangées, plutôt qu'un nom coupé.
      const longest = Math.max(...vals.map((v) => Math.max(...String(optText(def, v)).split(/\s+/).map((w) => w.length))))
      if ((vals.length >= 6 && longest > 7) || (vals.length === 5 && longest > 10)) row.dataset.wrap = String(Math.ceil(vals.length / 2))
      tiles.push(() => {
        const v = value()
        const d = live()
        vals.forEach((x, i) => {
          const on = x === v
          setOn(bs[i], on)
          bs[i].setAttribute('aria-checked', on ? 'true' : 'false')
          bs[i].setAttribute('aria-label', def.label + ' : ' + optText(def, x) + (isOff(d, x) ? ', indisponible' : ''))
          if (isOff(d, x)) bs[i].dataset.off = ''
          else delete bs[i].dataset.off
        })
        if (def.def !== undefined && v !== undefined && v !== def.def) row.dataset.changed = ''
        else delete row.dataset.changed
        head.title = optText(def, v)
      })
    }

    /* NOTE 2026-12 (2.13.1, S57, S59, S61, S65 bis, S73, S74 ; s73-affichage-options §1) : étape de pages du téléphone,
       mêmes pièces que l'écran de l'hôte (parité S39). Chaque option est une carte, deux par rangée : 2 ou 3 valeurs, une
       tuile qui boucle ; 4 valeurs ou plus, un curseur ‹ valeur › aux flèches qui bouclent (toucher la valeur = la
       suivante) ; un set, ses tuiles allumées ou éteintes (crans compris) sur toute la rangée. La page Départ se partage
       en « Rythme de la partie » et « Au départ, pour chacun » (statistiques, champ stat). Une option dont la condition
       when n'est pas remplie se cache. Les rangées se partagent la hauteur : rien ne défile à 360 × 640. */
    /* NOTE 2026-12 (S90, S97, S100, S101, S104, S110) : étape Stats. Colonne des persos contre le bord gauche (robots
       compris), chacun avec ses six stats lues en direct, 3 par ligne ; les réglages à droite s'appliquent aux persos
       allumés (tous par défaut : un réglage vaut pour tout le monde). « Tous » ou « Aucun », et « Défaut » qui remet
       chacun aux stats de départ du jeu sans toucher la sélection. Groupe public : tout le monde reste allumé, sans
       « Tous » ni retrait (S104). Plus d'étiquette « Stats à part » (S110) : les chiffres de chaque carte suffisent.
       L'écran tient la sélection (data.pre.stats.sel) : picks opt aux clés réservées statSel (numéro de place, 0 = Tous
       ou Aucun) et statDef (Défaut) ; le relais ne passe que pick opt. statSel local : repli d'un écran qui ne la dit pas. */
    let statSel = null
    const STAT_CARD = ['bonus', 'lives', 'bombs', 'range', 'speed', 'push', 'fuse']
    function statPlaces(p) {
      const out = []
      for (const pid of Object.keys(p.seats || {})) if (!out.some((x) => x.n === p.seats[pid])) out.push({ n: p.seats[pid], name: nameOfPid(p, pid) })
      for (const b of p.bots || []) if (!out.some((x) => x.n === b.n)) out.push({ n: b.n, name: b.name || 'IA' })
      // NOTE 2026-12 (2.13.2, chasse ch-avant-partie D3) : siège local et joueur au clavier ont leur carte, comme dans
      //   statSeats de l'écran (data.pre.stats.sel) ; sans eux, « Tous / Aucun » se jugeait sur une place de moins.
      //   Libellés de la vue « Joueurs ».
      if (p.local && !out.some((x) => x.n === p.local)) out.push({ n: p.local, name: 'Sur cet écran' })
      if (p.keys && !out.some((x) => x.n === p.keys.n)) out.push({ n: p.keys.n, name: p.keys.name || 'Joueur au clavier' })
      return out.sort((a, b) => a.n - b.n).slice(0, SEATS_MAX)
    }
    // NOTE 2026-12-22 (2.13.2, défaut groupe-code-public) : public se lit sur l'accès du groupe, comme statPublic de
    //   l'écran et le relais (byPlace vidé). `opts.listed` vaut vrai pour tout groupe hors privé, « Avec code » compris
    //   (il dit « dans la liste ») : lu seul, il bloquait les stats par joueur d'un groupe à code sur le téléphone de
    //   l'hôte. Repli sur listed pour un relais 2.13.0 sans `access`, où « dans la liste » voulait dire public.
    const statPub = (p) => Boolean((p.stats && p.stats.pub) || (group.now && group.now.kind === 'group' &&
      (group.now.access ? group.now.access === 'public' : group.now.opts.listed)))
    function statSelOf(p) {
      const all = statPlaces(p).map((x) => x.n)
      if (statPub(p)) return all
      if (p.stats && p.stats.sel) return all.filter((n) => p.stats.sel.includes(n))
      return statSel ? all.filter((n) => statSel.has(n)) : all
    }
    // Places visées par un réglage de stat : null quand il vaut pour tout le monde (pick opt ordinaire).
    function statTargetsFor(key) {
      const p = state.pre
      if (!p || p.step !== 'depart' || statPub(p)) return null
      const def = p.optDefs.find((d) => d.key === key)
      if (!def || !def.stat) return null
      const sel = statSelOf(p)
      return sel.length === statPlaces(p).length ? null : sel
    }
    const statOf = (p, def, n) => {
      const row = p.stats && p.stats.byPlace[String(n)]
      if (row && row[def.key] !== undefined) return row[def.key]
      // Écran d'avant sans `common` : la valeur du réglage.
      return p.stats && p.stats.common[def.key] !== undefined ? p.stats.common[def.key] : p.options[def.key]
    }
    // La valeur montrée d'une stat est celle du premier perso allumé, quand on règle une partie des persos.
    function statShown(key, hostValue) {
      if (typeof key !== 'string' || !key.startsWith('opt:')) return hostValue
      const t = statTargetsFor(key.slice(4))
      if (!t || !t.length) return hostValue
      return statOf(state.pre, state.pre.optDefs.find((d) => d.key === key.slice(4)), t[0])
    }
    // NOTE 2026-12-23 (capture D1 de la passe R2) : un jeu peut n'illustrer une stat que par valeur (opt:bombes=1…, sans
    //   opt:bombes) ; la carte du perso cachait alors l'icône et le chiffre restait seul, sans dire de quelle stat il
    //   s'agit. Repli : l'image de la valeur 1, sinon la première valeur illustrée de la clé, dans l'ordre de l'index.
    function statIcon(key) {
      const own1 = artUrl('opt:' + key) || artUrl('opt:' + key + '=1')
      if (own1) return own1
      const off = state.game ? officialOf(state.game.slug) : null
      const k = off && off.art ? Object.keys(off.art).find((a) => a.startsWith('opt:' + key + '=')) : ''
      return k ? off.art[k] : ''
    }
    function statNum(def, v) {
      if (v === 'inf') return '∞'
      const K = globalThis.ArcadianKernel
      const span = K && K.statSpan ? K.statSpan(def.labels && def.labels[String(v)]) : ''
      if (span) return span
      // NOTE 2026-12-23 : un choix dont la valeur est un nombre (« 4 » coups) se lit tel quel, comme statWord de l'écran ;
      //   son rang dans la liste disait 5 au téléphone quand l'écran disait 4.
      if (Number.isFinite(v) || /^\d+$/.test(String(v))) return String(v)
      const i = def.type === 'choice' ? def.choices.findIndex((c) => c.v === v) : -1
      return i >= 0 ? String(i + 1) : optText(def, v)
    }
    function buildStatCol(parent, chef, tiles, sub, box) {
      const col = put(parent, 'div', 'pad-stats__col')
      const btns = put(col, 'div', 'pad-stats__btns')
      const all = put(btns, 'button', 'pad-link-btn pad-stats__all', 'Tous')
      all.type = 'button'
      const def0 = put(btns, 'button', 'pad-link-btn pad-stats__def', 'Défaut')
      def0.type = 'button'
      const sendSel = (n) => { if (state.pre && isChef() && !navBusy()) sendPick('opt', ['statSel', n]); drawPre() }
      all.addEventListener('click', () => {
        const p = state.pre
        if (!p || !isChef() || statPub(p)) return
        statSel = statSelOf(p).length === statPlaces(p).length ? new Set() : null
        sendSel(0)
      })
      def0.addEventListener('click', () => { if (state.pre && isChef() && !navBusy()) sendPick('opt', ['statDef', true]) })
      const list = put(col, 'div', 'pad-stats__list')
      const cards = new Map()
      const card = (x) => {
        const b = put(list, 'button', 'pad-scard')
        b.type = 'button'
        const head = put(b, 'span', 'pad-scard__head')
        const name = put(head, 'span', 'pad-scard__name', x.name)
        const grid = put(b, 'span', 'pad-scard__stats')
        b.addEventListener('click', () => {
          const p = state.pre
          if (!p || !isChef() || statPub(p)) return
          statSel = new Set(statSelOf(p))
          if (statSel.has(x.n)) statSel.delete(x.n)
          else statSel.add(x.n)
          sendSel(x.n)
        })
        return { b, name, grid }
      }
      tiles.push(() => {
        const p = state.pre
        if (!p) return
        const places = statPlaces(p)
        const sel = statSelOf(p)
        const pub = statPub(p)
        all.hidden = !chef || pub
        all.textContent = sel.length === places.length ? 'Aucun' : 'Tous'
        def0.hidden = !chef
        // 2.13.3 (E6) : les cartes allumées disent pour qui l'on règle ; il ne reste que les deux cas qu'un dessin ne dit pas.
        //   NOTE 2026-12-24 (D-410) : et les noms de ceux qu'on règle à part, leurs cartes étant sur l'autre feuillet.
        const some = chef && sel.length && sel.length < places.length
        sub.textContent = pub ? 'Les mêmes pour tous' : chef && !sel.length ? 'Touche un joueur'
          : some ? 'Pour ' + places.filter((x) => sel.includes(x.n)).map((x) => x.name).join(', ') : ''
        showIf(sub, Boolean(sub.textContent))
        box.dataset.none = sel.length ? '' : '1'
        // « Les mêmes pour tous » n'explique que les cartes des joueurs : sur un réglage, il lui prendrait sa hauteur.
        sub.dataset.pub = pub ? '1' : ''
        const defs = STAT_CARD.map((st) => p.optDefs.find((d) => d.stat === (st === 'speed' && !p.optDefs.some((d) => d.stat === 'speed') ? 'moves' : st))).filter(Boolean)
          // 2.13.3 (Z68) : puis les statistiques propres au jeu, huit cases au plus sur une carte.
          .concat(p.optDefs.filter((d) => d.sp)).slice(0, 8)
        for (const x of places) {
          const c = cards.get(x.n) || card(x)
          cards.set(x.n, c)
          c.name.textContent = x.name
          setOn(c.b, sel.includes(x.n))
          c.b.setAttribute('aria-pressed', sel.includes(x.n) ? 'true' : 'false')
          c.grid.replaceChildren(...defs.map((d) => {
            const cell = el('span', 'pad-scard__stat')
            if (d.stat === 'speed' || d.stat === 'moves') cell.append(el('i', 'pad-scard__sq'))
            else {
              // NOTE 2026-12 (2.13.3, E16, SPEC §46.10) : l'image du réglage dessinée par le jeu (opt:<clé>) d'abord, comme
              //   la carte de l'écran (shell.js, statIcon) et la tuile ; à défaut le picto commun du sens, puis statIcon.
              const sense = ((globalThis.ArcadianKernel && globalThis.ArcadianKernel.STAT_PICTO) || {})[d.stat] || d.sp
              if (artUrl('opt:' + d.key) || !(sense && pictoIcon(cell, sense, 'pad-scard__icon', false, state.theme && state.theme.picto))) {
                const img = el('img', 'pad-scard__icon'); img.alt = ''; setArt(img, statIcon(d.key)); cell.append(img)
              }
            }
            cell.append(el('b', 'pad-scard__val', statNum(d, statOf(p, d, x.n))))
            cell.title = d.label
            return cell
          }))
        }
        for (const [n, c] of cards) if (!places.some((x) => x.n === n)) { c.b.remove(); cards.delete(n) }
      })
    }

    /* NOTE 2026-12-24 (2.14.0, D-410, Y34) : « sur telephone l'etape 5 des regles du jeu s'affichent mal ». Partie et Mort
       empilées (sept cartes) ne laissaient qu'un dessin de 34 px sous son intitulé et sortaient de l'écran à 320 px. Sur
       le téléphone, chaque page est un feuillet à onglet : quatre grandes cartes au lieu de sept petites, l'autre feuillet
       nommé en haut. Plus de PAGE_SLOTS cartes sur une page (un jeu chargé en règles) : elle se partage en feuillets
       (« Partie 1 », « Partie 2 ») plutôt que de rapetisser. L'écran, lui, montre toujours les deux panneaux. */
    const PAGE_SLOTS = 6
    /* Stats : persos et réglages côte à côte (S97, gardé à l'écran) ne montraient au téléphone que trois réglages sur
       sept, deux listes qui défilaient l'une contre l'autre. Ici un onglet « Joueurs », puis les réglages quatre par
       quatre : l'image y garde au moins les 64 px de E16, un cinquième l'aurait rétrécie. */
    const STAT_SLOTS = 4
    let pageTab = { at: 0, where: '' }
    const slotsOf = (list) => list.reduce((n, d) => n + (d.type === 'set' ? 2 : 1), 0)
    function sheetsOf(list, slots) {
      const out = [[]]
      for (const d of list) {
        if (out[out.length - 1].length && slotsOf(out[out.length - 1].concat(d)) > slots) out.push([])
        out[out.length - 1].push(d)
      }
      return out
    }
    function buildPages(body, chef, pre) {
      const tiles = []
      const entry = (pre.plan || []).find((e) => e.step === pre.step) || { step: pre.step, pages: [pre.step], label: stepName(pre, pre.step) }
      const t = pre.terrain
      const defs = shownDefs(pre).flatMap((g) => g.defs)
        .filter((d) => !(t && t.size && (d.key === t.size.w || d.key === t.size.h)))
      const hint = el('p', 'pad-pre__hint')
      const locked = chef ? '' : ' Seul l’hôte le change.'
      const sayLock = (x) => { hint.textContent = locked ? (/[.!?…]$/.test(x) ? x : x + '.') + locked : x }
      const titles = pageTitles(entry)
      const box = put(body, 'div', 'pad-pages pad-pages--cards')
      box.dataset.pages = String(entry.pages.length)
      let reset = null
      let count = 0
      // S63, S66 : une étape d'une seule option la montre en grandes cartes, une par valeur (valueCards de l'écran).
      const single = defs.length === 1 && cardsFit(defs[0])
      const leaves = entry.pages.flatMap((pg, i) => {
        const mine = defs.filter((d) => d.page === pg || (i === 0 && !entry.pages.includes(d.page)))
        const name = titles[i] || PRE_STEP_NAMES[pg]
        const stats = pg === 'depart' && mine.some((d) => d.stat)
        const cut = mine.length ? sheetsOf(mine, stats ? STAT_SLOTS : PAGE_SLOTS) : []
        const out = cut.map((list, k) => ({ pg, mine: list, stats, name: cut.length > 1 ? name + ' ' + (k + 1) : name }))
        return stats ? [{ pg, mine: [], stats, who: true, name: 'Joueurs' }].concat(out) : out
      })
      const bar = leaves.length > 1 ? put(box, 'div', 'pad-pages__bar') : null
      const list0 = bar ? put(bar, 'div', 'pad-pages__tabs') : null
      if (list0) {
        list0.setAttribute('role', 'tablist')
        list0.setAttribute('aria-label', entry.label)
      }
      // Le feuillet ouvert survit aux redessins de la même étape (une valeur retirée par l'effectif refait les cartes).
      const where = pre.step + ' ' + pre.variant
      if (pageTab.where !== where || pageTab.at >= leaves.length) pageTab = { where, at: 0 }
      const tabs = []
      const showLeaf = () => tabs.forEach((x, i) => {
        const on = i === pageTab.at
        setOn(x.b, on)
        x.b.setAttribute('aria-selected', String(on))
        x.sec.hidden = !on
        if (on) box.dataset.open = x.sec.dataset.who ? 'who' : ''
      })
      // Pour qui l'on règle : dit sous les onglets, puisque les joueurs allumés sont sur un autre feuillet.
      const sub = leaves.some((x) => x.stats) ? put(box, 'p', 'pad-page__sub pad-stats__sub') : null
      leaves.forEach(({ pg, mine, name, stats, who }, i) => {
        const sec = put(box, 'section', 'pad-optpage')
        sec.dataset.page = pg
        const head = bar || put(sec, 'div', 'pad-page__head')
        if (bar) {
          const b = put(list0, 'button', 'pad-pages__tab', name)
          b.type = 'button'
          b.setAttribute('role', 'tab')
          b.dataset.page = pg
          b.addEventListener('click', () => { pageTab.at = i; showLeaf() })
          sec.setAttribute('role', 'tabpanel')
          sec.setAttribute('aria-label', name)
          tabs.push({ b, sec, mine })
        } else put(head, 'p', 'pad-page__title', name)
        // Le feuillet des joueurs porte déjà « Défaut » (statDef) : pas de second bouton du même effet.
        if (chef && !reset && !stats) {
          reset = put(head, 'button', 'pad-link-btn pad-page__reset', bar ? 'Par défaut' : 'Tout par défaut')
          reset.type = 'button'
          reset.addEventListener('click', () => { const p = state.pre; if (p && isChef() && !navBusy()) sendPick('reset', p.step) })
        }
        if (who) {
          sec.dataset.who = '1'
          return buildStatCol(sec, chef, tiles, sub, box)
        }
        const grid = put(sec, 'div', 'pad-cards')
        for (const def of mine) {
          if (single) buildValueCards(grid, def, chef, sayLock, tiles)
          else buildPiece(grid, def, chef, sayLock, tiles, false)
          count++
        }
        // Une rangée par paire de cartes ; un set prend la rangée entière.
        grid.style.flexGrow = String(Math.max(1, Math.ceil(slotsOf(mine) / 2)))
      })
      // Le nombre de feuillets, dont un seul se voit : plus de forme serrée pour deux pages (DEPRECATED 2026-12, Y34).
      box.dataset.pages = String(Math.max(1, leaves.length))
      showLeaf()
      if (!count) put(body, 'p', 'pad-pre__value', 'Rien à régler')
      body.append(hint)
      showIf(hint, false)
      return (p) => {
        tiles.forEach((update) => update())
        const moved = (d) => d.def !== undefined && p.options[d.key] !== undefined && JSON.stringify(p.options[d.key]) !== JSON.stringify(d.def)
        // Le point de l'onglet : une règle changée sur le feuillet qu'on ne voit pas ne doit pas passer inaperçue.
        for (const x of tabs) {
          if (x.mine.some(moved)) x.b.dataset.changed = ''
          else delete x.b.dataset.changed
        }
        if (reset) reset.hidden = p.def || !defs.some(moved)
      }
    }

    /* NOTE 2026-12 (2.13.1, S63, S66, S39 ; PROTOCOL §32) : page d'une seule option (Aventure : « Bombes et mort » ne
       porte que le souffle). Comme valueCardsFit et valueCards de l'écran : de 2 à 6 valeurs, toutes côte à côte en
       grandes cartes illustrées (image, nom, ligne courte), la choisie allumée, les autres atténuées, sans flèches ni
       coche ; au-delà de six, le curseur reste plus lisible (buildPiece). Le téléphone montrait une tuile qui boucle,
       autre pièce que l'écran. */
    const CARDS_MAX = 6
    function cardsFit(def) {
      const vals = def.type === 'set' || numbersOf(def) ? null : pieceValues(def)
      return Boolean(vals) && vals.length >= 2 && vals.length <= CARDS_MAX
    }
    function buildValueCards(grid, def, chef, sayLock, tiles) {
      const vals = pieceValues(def)
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      const box = put(grid, 'div', 'pad-piece pad-piece--cards')
      Object.assign(box.dataset, { key: def.key, kind: 'cards', count: String(vals.length) })
      box.setAttribute('role', 'radiogroup')
      box.setAttribute('aria-label', def.label)
      if (!chef) box.dataset.locked = ''
      const whys = []
      const cards = vals.map((v) => {
        const b = put(box, 'button', 'pad-pre__tile pad-vcard')
        b.type = 'button'
        b.setAttribute('role', 'radio')
        Object.assign(b.dataset, { key: def.key, type: def.type, v: String(v) })
        const art = artBox(b, 'pad-vcard__art', '')
        art.set(artUrl(key + '=' + String(v)) || repliUrl(def, v), optText(def, v))
        put(b, 'span', 'pad-vcard__name', optText(def, v))
        whys.push(put(b, 'span', 'pad-vcard__why'))
        // 2.13.3 (E6, Y34) : le dessin et le nom, en grand ; la phrase de la valeur derrière le « i ».
        const said = hintFor(def, v)
        if (!chef) b.setAttribute('aria-disabled', 'true')
        const explain = () => tipOption(def, v)
        tipMark(b, explain)
        b.addEventListener('click', () => {
          sayLock(said || def.hint || def.label)
          if (!chef || !state.pre || !isChef()) return explain()
          if (isOff(live(), v)) { shake(MIX_BUZZ_MS); return explain() }
          if (value() !== v) choose('opt', [def.key, v], v)
        })
        return b
      })
      box.dataset.count = String(cards.length)
      tiles.push(() => {
        const v = value()
        const d = live()
        box.hidden = !whenOk(def, state.pre)
        vals.forEach((x, i) => {
          setOn(cards[i], x === v)
          cards[i].setAttribute('aria-checked', x === v ? 'true' : 'false')
          cards[i].setAttribute('aria-label', def.label + ' : ' + optText(def, x) + (isOff(d, x) ? ', ' + (fairText(d, x) || 'indisponible') : ''))
          whys[i].textContent = d.why && own(d.why, String(x)) ? d.why[String(x)] : ''
          if (isOff(d, x)) cards[i].dataset.off = ''
          else delete cards[i].dataset.off
        })
        if (def.def !== undefined && v !== undefined && v !== def.def) box.dataset.changed = ''
        else delete box.dataset.changed
      })
    }

    // S74 : vrai si la condition when de l'option est remplie (valeurs tenues, ou touchées par l'hôte) ; une option dont
    // la valeur n'est pas connue ici ne cache rien.
    function whenOk(def, p) {
      if (!def.when || !p) return true
      return Object.keys(def.when).every((k) => {
        const v = wanted('opt:' + k, own(p.options, k) ? p.options[k] : undefined)
        if (v === undefined) return true
        // NOTE 2026-12 (2.14.2) : d'un set, une case allumée suffit, quel que soit son cran (whenMatch du noyau).
        const d = p.optDefs ? p.optDefs.find((x) => x.key === k) : null
        if (!d || d.type !== 'set') return def.when[k].includes(String(v))
        return levelsOf(d, v).some((n, i) => n > 0 && (def.when[k].includes(d.choices[i].v)
          || Boolean(d.steps && d.steps[d.choices[i].v] && def.when[k].includes(d.choices[i].v + ':' + d.steps[d.choices[i].v][n - 1]))))
      })
    }

    // Valeurs d'une pièce : oui/non, la liste d'un choix, chaque cran d'une plage ; null sinon (couleur, texte : tuile à
    // feuille). NOTE 2026-12 (2.13.1, S39, S61) : une plage est un curseur quelle que soit sa longueur, comme cardValues
    //   de l'écran ; au-delà de 12 crans (chrono de 4 à 16 s, niveau de 1 à 20), elle partait en feuille, autre pièce
    //   que l'écran et toucher qui ouvrait la feuille au lieu de passer au cran suivant. « Plage de 12 crans au plus,
    //   sinon feuille » : DEPRECATED 2026-12.
    function pieceValues(def) {
      if (def.type === 'toggle') return [true, false]
      if (def.type === 'choice') return def.choices.map((c) => c.v)
      if (def.type === 'range' && def.max >= def.min) return rangeVals(def)
      return null
    }
    // Points de position jusqu'à dix valeurs ; au-delà, une barre qui se remplit (host-card__bar de l'écran).
    const PIECE_DOTS_MAX = 10

    // Une carte d'option (mini : petite, dans la grille du Terrain). La tuile de valeur garde les classes et data-key des
    // tuiles d'avant (pad-pre__tile, pad-pre__tile-value), que lisent les suites et l'écran visé (tagAim).
    const PIECE_LOOP_MAX = 3
    const SWIPE_PX = 32
    // NOTE 2026-12 (2.13.3, E6, Y34) : le « i » posé dans la tuile était caché (le dessin et la valeur prennent la place) :
    //   aucune explication n'était atteignable sans l'appui long, que rien ne dit. L'intitulé porte le « i ».
    //   Une petite carte du Terrain n'a pas 44 px à lui donner : ses phrases sont dans le « i » de la taille (buildSize).
    function pieceLabel(card, def, mini) {
      const head = put(card, 'p', 'pad-piece__label')
      put(head, 'span', 'pad-piece__name', def.label)
      if (mini) return
      const now = () => wanted('opt:' + def.key, state.pre ? state.pre.options[def.key] : undefined)
      if (def.hint || def.type === 'set' || hintFor(def, now())) labelTip(head, def.label, () => tipOption(def, now()))
    }
    /* NOTE 2026-12 (2.13.3, E15, SPEC §29.6, Z63, PROTOCOL §66.4) : « sélectionner exactement à quelle salle […] au lieu de
       dire on veut arriver vers le début, vers le milieu ou la fin » : les numéros en grille, un toucher choisit, comme à
       l'écran (numberTile). La règle est celle du noyau (numberGrid), qui relit la définition reçue ; boss et feu de camp
       portent leur dessin (def.marks). Les autres joueurs voient la même grille ; toucher leur en dit le sens. */
    function numbersOf(def) {
      const K = globalThis.ArcadianKernel
      return K && typeof K.numberGrid === 'function'
        ? K.numberGrid({ type: def.type, min: def.min, max: def.max, step: def.step, page: def.page || undefined, stage: def.stage || undefined,
          labels: Object.keys(def.labels || {}).length ? def.labels : undefined }) : null
    }
    function buildNumbers(card, nums, def, chef, sayLock, tiles) {
      const K = globalThis.ArcadianKernel
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      card.dataset.kind = 'nums'
      pieceLabel(card, def)
      const late = def.stage ? put(card.firstElementChild, 'span', 'pad-nums__late', 'Pas de record') : null
      const grid = put(card, 'div', 'pad-nums')
      grid.setAttribute('role', 'radiogroup')
      grid.setAttribute('aria-label', def.label)
      grid.style.setProperty('--cols', String(nums.length > 10 ? Math.ceil(nums.length / 3) : Math.min(5, nums.length)))
      const cells = nums.map((n) => {
        const b = put(grid, 'button', 'pad-nums__cell')
        b.type = 'button'
        b.setAttribute('role', 'radio')
        Object.assign(b.dataset, { key: def.key, act: 'pick-' + n })
        put(b, 'span', 'pad-nums__n', String(n))
        const pic = put(b, 'span', 'pad-nums__mark')
        pic.setAttribute('aria-hidden', 'true')
        if (!chef) b.setAttribute('aria-disabled', 'true')
        b.addEventListener('click', () => {
          sayLock(def.hint || def.label)
          if (!chef || !state.pre || !isChef()) return tipOption(def, value())
          if (isOff(live(), n) || n === value()) return shake(MIX_BUZZ_MS)
          choose('opt', [def.key, n], n)
        })
        return { n, b, pic }
      })
      tiles.push(() => {
        const d = live()
        const v = value()
        card.hidden = !whenOk(def, state.pre)
        for (const { n, b, pic } of cells) {
          const m = (d.marks && d.marks[n]) || ''
          if (b.dataset.mark !== m) { b.dataset.mark = m; pic.innerHTML = m ? K.stageMarkSvg(m) : '' }
          b.setAttribute('aria-label', def.label + ' ' + n + (m ? ', ' + K.STAGE_MARKS.SAYS[m] : ''))
          b.setAttribute('aria-checked', String(n === v))
          b.classList.toggle('is-on', n === v)
          if (isOff(d, n)) b.dataset.off = ''
          else delete b.dataset.off
        }
        if (late) late.hidden = !(v > def.min)
        if (def.def !== undefined && v !== undefined && v !== def.def) card.dataset.changed = ''
        else delete card.dataset.changed
      })
    }
    function buildPiece(parent, def, chef, sayLock, tiles, mini) {
      const vals = pieceValues(def)
      const card = put(parent, 'div', 'pad-piece' + (mini ? ' pad-piece--mini' : ''))
      card.dataset.key = def.key
      const nums = numbersOf(def)
      if (nums) return buildNumbers(card, nums, def, chef, sayLock, tiles)
      if (def.type === 'set' || !vals) {
        card.dataset.kind = def.type === 'set' ? 'set' : 'sheet'
        pieceLabel(card, def, mini)
        const strip = put(card, 'div', 'pad-piece__set')
        strip.dataset.count = String(def.type === 'set' ? def.choices.length : 1)
        if (def.type === 'set') buildCases(strip, def, chef, sayLock, tiles)
        else buildOptTile(strip, def, chef, sayLock, tiles)
        tiles.push(() => { card.hidden = !whenOk(def, state.pre) })
        return
      }
      const loop = vals.length <= PIECE_LOOP_MAX
      card.dataset.kind = loop ? 'loop' : 'car'
      const key = 'opt:' + def.key
      const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
      const live = () => (state.pre && state.pre.optDefs.find((d) => d.key === def.key)) || def
      pieceLabel(card, def, mini)
      const row = put(card, 'div', 'pad-piece__row')
      const arrow = (txt, d) => {
        const b = put(row, 'button', 'pad-piece__arrow', txt)
        b.type = 'button'
        b.setAttribute('aria-label', def.label + (d < 0 ? ' : précédent' : ' : suivant'))
        b.addEventListener('click', () => turn(d))
        return b
      }
      if (!loop) arrow('‹', -1)
      const cur = put(row, 'button', 'pad-pre__tile pad-piece__cur')
      cur.type = 'button'
      Object.assign(cur.dataset, { key: def.key, type: def.type })
      const art = artBox(cur, 'pad-piece__art', '')
      const val = put(cur, 'span', 'pad-pre__tile-value')
      const why = put(cur, 'span', 'pad-vcard__why')
      if (!loop) arrow('›', 1)
      if (!chef) { card.dataset.locked = ''; cur.setAttribute('aria-disabled', 'true') }
      const bar = vals.length > PIECE_DOTS_MAX
      const dots = put(card, 'span', bar ? 'pad-piece__bar' : 'pad-piece__dots')
      dots.setAttribute('aria-hidden', 'true')
      const fill = bar ? put(dots, 'i', 'pad-piece__fill') : null
      if (!bar) vals.forEach(() => put(dots, 'i', 'pad-piece__dot'))
      const explain = () => tipOption(def, value())
      tipMark(cur, explain)
      const at = () => { const i = vals.indexOf(value()); return i < 0 ? 0 : i }
      // S61, S73 : on boucle toujours ; une valeur grisée par l'effectif (J6) se saute dans le sens du geste.
      function turn(d) {
        sayLock(def.hint || def.label)
        if (!chef || !state.pre || !isChef()) return explain()
        const dd = live()
        let j = at()
        for (let n = 0; n < vals.length; n++) {
          j = (j + d + vals.length) % vals.length
          if (!isOff(dd, vals[j])) break
        }
        if (isOff(dd, vals[j]) || vals[j] === value()) return shake(MIX_BUZZ_MS)
        choose('opt', [def.key, vals[j]], vals[j])
      }
      // La carte entière est la cible : un glissé à la souris finit par un clic, qui annulerait le retour en arrière.
      let slid = false
      cur.addEventListener('click', () => { if (slid) slid = false; else turn(1) })
      cur.addEventListener('keydown', (e) => {
        slid = false
        if (loop || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
        e.preventDefault()
        turn(e.key === 'ArrowLeft' ? -1 : 1)
      })
      let from = null
      row.addEventListener('pointerdown', (e) => { from = e.clientX; slid = false })
      row.addEventListener('pointerup', (e) => {
        const dx = from === null ? 0 : e.clientX - from
        from = null
        if (!loop && Math.abs(dx) >= SWIPE_PX) { slid = true; turn(dx < 0 ? 1 : -1) }
      })
      tiles.push(() => {
        const p = state.pre
        card.hidden = !whenOk(def, p)
        const v = value()
        const i = vals.indexOf(v)
        const text = optText(def, v)
        val.textContent = text
        art.set(optArt(def, v) || repliUrl(def, v), text)
        cur.dataset.v = v === undefined ? '' : String(v)
        cur.setAttribute('aria-label', def.label + ' : ' + text + (chef ? ', toucher pour la suivante' : ''))
        if (fill) fill.style.setProperty('--at', String(vals.length > 1 ? Math.max(0, i) / (vals.length - 1) : 1))
        else Array.from(dots.children).forEach((x, k) => x.classList.toggle('is-on', k === i))
        const d = live()
        why.textContent = d.why && own(d.why, String(v)) ? d.why[String(v)] : ''
        if (isOff(d, v)) cur.dataset.off = ''
        else delete cur.dataset.off
        if (def.def !== undefined && v !== undefined && v !== def.def) card.dataset.changed = ''
        else delete card.dataset.changed
      })
    }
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
      // 2.13.2 (SPEC §49.1) : span compte des crans (step), et chaque pas de la feuille vaut step.
      const st = def.type === 'range' ? rangeStepOf(def) : 1
      const span = def.type === 'range' ? (def.max - def.min) / st : 0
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
          const b = put(row, 'button', 'btn pad-sheet__step', (d < 0 ? '−' : '+') + Math.abs(d * st))
          b.type = 'button'
          b.addEventListener('click', () => {
            const v = value()
            let next = Math.max(def.min, Math.min(def.max, (Number.isInteger(v) ? v : def.min) + d * st))
            // v1.10 (J6) : une valeur grisée se saute, comme les flèches de l'écran ; l'hôte en ignorerait le pick.
            const one = Math.sign(d) * st
            while (isOff(live(), next) && next + one >= def.min && next + one <= def.max) next += one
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
      } else {
        const values = def.type === 'toggle' ? [true, false]
          : def.type === 'range' ? rangeVals(def) : def.choices.map((c) => c.v)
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
            // 2.13.2 (R2) : une valeur cachée par whenValues ne se montre pas (une grisée par l'effectif, si).
            bs[i].hidden = isHid(d, x) && x !== v
            if (isOff(d, x)) bs[i].dataset.off = ''
            else delete bs[i].dataset.off
            fairs[i].textContent = fairText(d, x)
            showIf(fairs[i], Boolean(fairs[i].textContent))
          })
        })
      }
      sheetUi = { key: def.key, update: () => updates.forEach((u) => u()) }
      sheetUi.update()
      tipsOf(Boolean(def.hint || body.querySelector('.pad-sheet__choice-hint')))
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      body.scrollTop = 0
    }
    // « i » de la feuille : les phrases d'explication sont repliées à l'ouverture, un toucher les montre ou les cache.
    function tipsOf(has) {
      view.sheet.dataset.tips = has ? 'off' : ''
      showIf(view.sheetTip, has)
      view.sheetTip.setAttribute('aria-expanded', 'false')
    }

    /* v1.10 (J7, §20.5) : feuille des préréglages du chef, une case illustrée (preset:<id>) par préréglage, son aide
       dessous ; un préréglage grisé (hors effectif, robots d'appoint comptés) ne part pas. Toucher pose ses valeurs
       chez l'hôte (pick opt ['preset', id]) et referme. */
    // DEPRECATED 2026-12 (2.13.1, S10, S14) : plus de tuile « Préréglage » aux Règles, donc plus d'appel ; gardée avec
    //   buildPrereglage jusqu'à l'accord du propriétaire.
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
        setArt(img, presetArt(q.id))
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

    function exitOpen() { return Boolean(sheetUi && sheetUi.kind === 'exit') }
    // Feuilles qui suivent le groupe et le lien : « Joueurs » et celle de la croix.
    function groupSheet() { return Boolean(sheetUi && (sheetUi.kind === 'players' || sheetUi.kind === 'exit' || sheetUi.kind === 'invite')) }
    function inviteOpen() { return Boolean(sheetUi && sheetUi.kind === 'invite') }
    // NOTE 2026-12-25 (2.14.2) : une étape ou une phase qui change ferme ce qu'on lisait à l'ordinateur, sauf le QR code :
    //   il ne dépend d'aucune étape, et quelqu'un le scanne peut-être. La feuille ouverte le redemande.
    function stopPan() {
      if (!inviteOpen()) return pan.stop()
      if (typeof pan.again === 'function') pan.again()
      sayQr()
    }
    // L'hôte redit sa feuille ouverte à l'écran du groupe : changement de phase, ou lien revenu.
    function sayQr() { if (inviteOpen() && sheetUi.lead && state.joined) sendPick('qr', true) }
    const accountOpen = () => Boolean(sheetUi && sheetUi.kind === 'account')
    function closeSheet() {
      if (!sheetUi && view.sheet.hidden) return
      if (sheetUi && sheetUi.kind === 'cast') castDrop('sheet')
      // Une question laissée sans réponse ne revient pas toute seule à la prochaine ouverture.
      if (exitOpen()) group.confirm = null
      const invited = inviteOpen()
      const was = sheetUi
      sheetUi = null
      if (was && was.away) was.away.close(true)
      if (was && was.pan) pan.close(was.pan)
      // D-443 : refermé ici, le QR code quitte l'écran du groupe. Fermé là-bas, l'écran ignore ce rappel.
      if (was && was.kind === 'invite' && was.lead && state.linkUp) sendPick('qr', false)
      showIf(view.sheet, false)
      delete root.dataset.sheet
      tipsOf(false)
      view.sheetBody.replaceChildren()
      foundSync()
      // Les commandes relâchées par la feuille « Inviter » se rallument ; armInput juge si le joueur peut jouer.
      if (invited) armInput()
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
      // NOTE 2026-12 (2.13.1, S33) : « Je suis » ou « Je me couche » au pari ouvert par un autre (même clé follow).
      if (pre && pre.pari && !state.bench) {
        const pid = String(state.pid)
        const cur = pre.pari.follow.includes(pid) ? true : pre.pari.fold.includes(pid) ? false : undefined
        // 2.13.3 (E30, PROTOCOL §52.1) : « Je suis » dit la somme acceptée, pour ne pas valoir pour une hausse en route.
        if (wanted('follow', cur) !== on) choose('follow', on && pre.pari.turns !== null ? pre.pari.amount : on, on)
        return
      }
      if (!pre || !pre.bet || state.bench) return
      if (wanted('follow', pre.follow[String(state.pid)]) !== on) choose('follow', on, on)
    }

    /* v1.16 (SPEC §27.4, PROTOCOL §31.6) : l'étape Mises en un écran qu'on comprend d'un coup d'œil. En haut la mise et
       la cagnotte ; chez le chef −1, un nombre tapé, +1 et le plafond nommé ; puis son or et son grade, ce
       que rapporte chaque place (or net et XP), « Je mise N or » ou « Je garde mon or », et la liste des autres, dont
       les mises s'animent. NOTE 2026-12 (2.13) : sans réponse, on ne mise pas (V9) : aucun des deux boutons n'est plein. */
    function buildBetStep(body, chef) {
      const box = put(body, 'div', 'pad-bet')
      const hero = put(box, 'div', 'pad-bet__hero')
      const heap = put(hero, 'span', 'pad-bet__heap')
      heap.setAttribute('aria-hidden', 'true')
      // v1.16 (§35.7 point 2, n° 38) : la pièce d'or est le picto commun « gold », celui que dessine g.picto en jeu.
      if (pictoIcon(heap, 'gold', 'pad-bet__coin', false, state.theme && state.theme.picto)) heap.classList.add('has-picto')
      const amountLine = put(hero, 'p', 'pad-bet__amount')
      const potLine = put(hero, 'p', 'pad-bet__pot')
      // NOTE 2026-12 (2.13.1, AV-6) : les deux réponses juste sous la mise, en vue sans défiler ; avant, elles venaient
      //   après le réglage du chef, la puce d'or et les rangs, et passaient sous le panneau de progression à 390 × 844.
      const answer = put(box, 'div', 'pad-bet__answer')
      const fly = put(box, 'div', 'pad-bet__fly')
      fly.setAttribute('aria-hidden', 'true')
      const tune = chef ? put(box, 'div', 'pad-bet__tune') : null
      const minus = tune ? aimed(betButton(tune, 'pad-bet__minus', '−1', () => bump(-1)), 'bet:-1') : null
      const field = tune ? put(tune, 'input', 'pad-bet__field') : null
      const plus = tune ? aimed(betButton(tune, 'pad-bet__plus', '+1', () => bump(1)), 'bet:1') : null
      // V10 : le plafond nommé se lit sur tous les téléphones ; chez le plus pauvre des miseurs, « Tu fixes le plafond ».
      const cap = put(box, 'p', 'pad-bet__cap')
      const me = put(box, 'div', 'pad-bet__me')
      const chip = put(me, 'p', 'pad-bet__chip')
      const bar = put(me, 'span', 'pad-bet__bar')
      const fill = put(bar, 'span', 'pad-bet__fill')
      // v1.16 (S7, PROTOCOL §41.3) : une ligne, la même pour tous les jeux.
      put(me, 'p', 'pad-bet__common', word('goldShared', 'Ton or sert dans tous les jeux.'))
      const ranksTitle = put(box, 'p', 'pad-bet__title', 'Si tu finis…')
      const ranks = put(box, 'div', 'pad-bet__ranks')
      const yes = betButton(answer, 'pad-bet__yes', 'Je mise', () => setFollow(true))
      const no = betButton(answer, 'pad-bet__no', 'Je garde mon or', () => setFollow(false))
      optLead(yes, 'avant.mise.oui')
      optLead(no, 'avant.mise.non')
      const glory = put(box, 'p', 'pad-bet__glory')
      const listTitle = put(box, 'p', 'pad-bet__title', 'Les joueurs')
      const list = put(box, 'ul', 'pad-bet__list')
      let editing = false
      let last = null
      if (field) {
        field.type = 'text'
        field.inputMode = 'numeric'
        field.setAttribute('inputmode', 'numeric')
        field.setAttribute('pattern', '[0-9]*')
        field.setAttribute('enterkeyhint', 'done')
        field.setAttribute('autocomplete', 'off')
        field.maxLength = 6
        field.setAttribute('aria-label', 'Mise commune, en or')
        // Chiffres seuls pendant la frappe ; la borne ne s'applique qu'à la validation (V10), jamais sous le doigt.
        field.addEventListener('input', () => { const d = field.value.replace(/\D+/g, ''); if (d !== field.value) field.value = d })
        field.addEventListener('focus', () => { editing = true })
        field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); field.blur() } })
        field.addEventListener('blur', () => { editing = false; commitBet(field.value); drawPre() })
      }
      return (p) => {
        const bet = p.bet
        const stakes = p.stakes || null
        const pid = String(state.pid)
        const prof = myProfile()
        box.dataset.mode = bet ? 'bet' : stakes ? 'stakes' : 'none'
        const amount = bet ? wanted('bet', bet.amount) : 0
        const mine = bet ? wanted('follow', p.follow[pid]) : undefined
        const floor = bet ? Math.max(1, bet.min || 0) : 1
        // NOTE 2026-12 (K1, revue X6 n° 1) : plus pauvre que la mise, on peut quand même dire « Je mise » : l'hôte ramène
        // alors la mise à son or (V10, le plafond est l'or du plus pauvre des miseurs) ; sinon il restait exclu sans recours.
        const able = Boolean(bet && prof) && !state.bench && prof.gold >= floor && amount > 0
        const allIn = able && prof.gold < amount
        const inPot = able && mine === true
        for (const n of [heap, potLine, answer]) showIf(n, Boolean(bet))
        if (tune) showIf(tune, Boolean(bet))
        showIf(cap, Boolean(bet))
        amountLine.textContent = bet ? goldText(amount) + ' or' : 'Enjeux : le grade'
        amountLine.dataset.words = bet ? '' : '1'
        if (bet) {
          const count = bet.count
          potLine.textContent = count >= 2 ? 'Cagnotte ' + goldText(amount * count) + ' or · ' + count + ' miseurs'
            : count === 1 ? 'Cagnotte ' + goldText(amount) + ' or · 1 miseur, il en faut 2' : 'Cagnotte vide · personne ne mise encore'
          if (field && !editing) field.value = String(amount)
          if (minus) minus.disabled = amount <= (bet.min || 0)
          if (plus) plus.disabled = amount >= bet.max
          cap.textContent = capText(p, bet)
          keepLead(yes, allIn ? 'Je mise ' + goldText(prof.gold) + ' or (tout mon or)' : 'Je mise ' + goldText(amount) + ' or')
          setOn(yes, mine === true)
          setOn(no, mine === false)
          showIf(answer, able)
        }
        renderMe(p, prof, chip, bar, fill)
        const lines = rankLines(p, bet, stakes, pid, able, inPot)
        // 2.13.3 (E21) : à deux issues, les lignes disent « Gagne » et « Perds » ; il ne reste à dire que la condition.
        const duel = lines.length === 2
        const asIf = Boolean(bet && able && !inPot)
        showIf(ranksTitle, lines.length > 0 && (!duel || asIf))
        ranksTitle.textContent = duel ? 'Si tu mises…' : asIf ? 'Si tu mises et finis…' : 'Si tu finis…'
        ranks.replaceChildren(...lines)
        // NOTE 2026-12 (K1, revue X6 n° 3) : au-delà de 4 places, deux colonnes ; au-delà de 6 joueurs, la liste repliée sur sa ligne,
        // pour que l'étape tienne sur un écran de téléphone (v1.9) à 8 joueurs.
        ranks.dataset.many = lines.length > 4 ? 'true' : 'false'
        glory.textContent = bet ? gloryReason(bet, prof, amount, able) : ''
        showIf(glory, Boolean(glory.textContent))
        const rows = betRows(p, bet)
        const many = rows.length > 6
        showIf(listTitle, rows.length > 0)
        listTitle.textContent = many ? 'Les joueurs · ' + rows.length + (bet ? ' · ' + rows.filter((r) => r.st === 'bet').length + ' misent' : '') : 'Les joueurs'
        fillBetList(list, many ? rows.filter((r) => r.me) : rows)
        last = animateBets(p, last, list, heap, fly)
      }
    }

    /* NOTE 2026-12 (2.13.1, S33, SPEC §42, PROTOCOL §52, s31-interfaces §2) : paris comme au poker. N'importe quel joueur
       connecté avec de l'or ouvre le pari de la manche : il choisit une somme par des crans illustrés (piles de pièces,
       au plus son or) puis « Parier » ; tant que personne n'a suivi, il change la somme ou annule. Les autres répondent
       « Je suis » (même somme, s'ils ont l'or) ou « Je me couche » ; sans réponse, couché (V9). La ligne de chacun se
       NOTE 2026-12-23 (2.13.3, E30, E34) : chacun peut aussi monter, autant de fois qu'il veut ; ceux qui suivaient
       répondent de nouveau. La somme se tape, ou se règle par −10, −1, +1, +10 (crans fixes DEPRECATED 2026-12).
       voit sur tous les téléphones. Remplace la mise commune du chef (buildBetStep, DEPRECATED 2026-12). */
    const PARI_STEPS = [-10, -1, 1, 10]
    function buildPari(body) {
      const box = put(body, 'div', 'pad-pari')
      const hero = put(box, 'div', 'pad-pari__hero')
      const heap = coinIcon(hero, 'pad-pari__heap')
      const words = put(hero, 'div', 'pad-pari__words')
      const title = put(words, 'p', 'pad-pari__title')
      title.setAttribute('aria-live', 'polite')
      const potLine = put(words, 'p', 'pad-pari__pot')
      const open = put(box, 'div', 'pad-pari__open')
      const tuner = put(open, 'div', 'pad-pari__tuner')
      const stepBtn = (d) => {
        const b = put(tuner, 'button', 'pad-pari__step')
        b.type = 'button'
        b.dataset.d = String(d)
        put(b, 'span', 'pad-pari__step-n', signedText(d))
        b.setAttribute('aria-label', (d > 0 ? 'Ajouter ' : 'Retirer ') + Math.abs(d) + ' or')
        b.addEventListener('click', () => { setPicked(picked + d); if (d > 0) bumpCoin(heap); drawPre() })
        return { b, d }
      }
      const steps = PARI_STEPS.slice(0, 2).map(stepBtn)
      const field = put(tuner, 'input', 'pad-pari__field')
      field.type = 'text'
      field.inputMode = 'numeric'
      field.maxLength = 6
      field.autocomplete = 'off'
      field.setAttribute('aria-label', 'Somme à miser, en or')
      steps.push(...PARI_STEPS.slice(2).map(stepBtn))
      // Le bouton suit la frappe ; la somme n'est ramenée à ses bornes qu'à la fin, pour ne pas récrire sous le doigt.
      field.addEventListener('focus', () => field.select())
      field.addEventListener('input', () => {
        const v = parseInt(field.value.replace(/\D/g, ''), 10)
        picked = Number.isInteger(v) ? v : 0
        touched = true
        drawPre()
      })
      field.addEventListener('change', () => { setPicked(picked); drawPre() })
      field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); field.blur() } })
      const send = betButton(open, 'btn--primary pad-pari__send', 'Miser', () => sendOpen())
      const cancel = betButton(open, 'pad-pari__cancel', 'Annuler mon pari', () => { if (sendPick('betOpen', 0)) { touched = false; drawPre() } })
      // Répondre au pari d'un autre : deux choix seulement.
      const answer = put(box, 'div', 'pad-pari__answer')
      const yes = betButton(answer, 'pad-pari__yes', 'Je suis', () => setFollow(true))
      const no = betButton(answer, 'pad-pari__no', 'Je me couche', () => setFollow(false))
      const why = put(box, 'p', 'pad-pari__why')
      const me = put(box, 'div', 'pad-pari__me')
      const purse = goldLine(me, 'pad-pari__purse')
      const grade = gradeBar(me, 'pad-pari__grade')
      const stake = gradeStake(box)
      const list = put(box, 'ul', 'pad-pari__list')
      let picked = 0
      let touched = false
      let lo = 0
      let hi = 0
      let base = ''
      const setPicked = (v) => { picked = Math.max(lo, Math.min(hi, v)); touched = true }
      const mine = () => String(state.pid)
      function sendOpen() {
        const p = state.pre && state.pre.pari
        if (!p) return
        setPicked(picked)
        if (p.open && (p.turns === null ? p.by !== mine() : picked <= wanted('bet', p.amount))) return drawPre()
        touched = false
        field.blur()
        choose('betOpen', picked, picked)
      }
      return (pre) => {
        const p = pre.pari
        if (!p) return
        const prof = myProfile()
        const pid = mine()
        const author = p.by !== null && p.by === pid
        const floor = Math.max(1, p.min || 0)
        const able = Boolean(prof) && !state.bench && prof.gold >= floor
        const amount = author ? wanted('bet', p.amount) : p.amount
        const cap = prof ? Math.min(p.open ? p.top : p.max, prof.gold) : 0
        // Le pari a bougé : la somme préparée et la réponse en route valaient pour l'ancien.
        const now = [p.by, amount, p.turns].join()
        if (now !== base) {
          base = now
          touched = false
          delete want.follow
        }
        const followed = p.follow.filter((x) => x !== p.by)
        const answered = wanted('follow', p.follow.includes(pid) ? true : p.fold.includes(pid) ? false : undefined)
        const verb = p.turns ? ['montes à', 'monte à'] : ['paries', 'parie']
        const who = author ? 'Tu ' + verb[0] : (p.name || 'Un joueur') + ' ' + verb[1]
        title.textContent = !p.open ? 'Personne n’a encore parié' : p.by === null ? 'Même pari ? ' + goldText(amount) + ' or' : who + ' ' + goldText(amount) + ' or'
        // by null et open : le pari d'avant, que « Rejouer » repropose à tous ; seul compte qui l'a repris.
        const players = p.open ? (p.by === null ? 0 : 1) + followed.length : 0
        // NOTE 2026-12 (2.13.3, E6) : sans pari ouvert, les crans et « Parier » disent quoi faire ; plus de phrase.
        // 2.14.0 (D-427) : en équipes, un miseur lit ce qu'il prend si la sienne gagne, calculé par l'écran (stakes, V11).
        const row = p.camps && pre.stakes ? pre.stakes.rows[pid] : null
        const win = row && row.g ? row.g[0] : 0
        // NOTE 2026-12-25 (D-473) : qui a misé lit ce qu'il gagne et ce qu'il perd, pas la taille du tas ; seul à miser, il
        //   apprend qu'il lui faut un adversaire (sa mise lui serait rendue).
        const inPot = author || answered === true
        const pot = p.pot || amount * players
        potLine.textContent = !p.open ? '' : win > 0 ? 'Ton équipe gagne : ' + signedText(win) + ' or pour toi'
          : players === 1 ? 'Il faut un 2e parieur' : inPot && !p.camps ? '1er des parieurs : ' + signedText(pot - amount) + ' or, sinon ' + signedText(-amount) + ' or'
            : 'Cagnotte ' + goldText(pot) + ' or'
        potLine.setAttribute('aria-label', p.open ? potLine.textContent + ', ' + players + (players > 1 ? ' joueurs' : ' joueur') : '')
        showIf(potLine, players > 0)
        heap.dataset.open = p.open ? 'true' : 'false'
        // Régler une somme : sans pari, pour qui peut ouvrir ; pari ouvert, pour qui peut monter.
        const raise = p.open && p.turns !== null
        lo = p.open ? amount : floor
        hi = Math.max(lo, cap)
        const tune = able && (raise ? cap > amount : !p.open)
        if (!touched) picked = lo
        const ready = tune && picked >= lo && picked <= hi && (!p.open || picked > amount)
        const canBack = author && !followed.length
        showIf(open, tune || canBack)
        showIf(tuner, tune)
        if (document.activeElement !== field) field.value = String(picked)
        for (const st of steps) st.b.disabled = st.d < 0 ? picked <= lo : picked >= hi
        keepLead(send, (p.open ? 'Monter à ' : 'Miser ') + goldText(Math.min(picked, hi)) + ' or')
        send.disabled = !ready
        // Pari ouvert : une seule rangée de boutons, « Monter » n'y remplace la réponse qu'une fois la somme montée.
        const rising = p.open && touched && picked !== lo
        showIf(send, tune && (!p.open || rising))
        keepLead(cancel, p.back ? 'Revenir à ' + goldText(p.back) + ' or' : 'Annuler mon pari')
        showIf(cancel, canBack && !rising)
        // Réponse : pari ouvert par un autre.
        const respond = p.open && !author && !state.bench && Boolean(prof)
        showIf(answer, respond && !(tune && rising))
        if (respond) {
          const rich = prof.gold >= amount
          keepLead(yes, 'Je suis (' + goldText(amount) + ' or)')
          yes.disabled = !rich
          setOn(yes, answered === true)
          setOn(no, answered === false)
        }
        why.textContent = state.bench ? 'Tu regardes cette partie'
          : !prof ? (saving() ? 'Connecte-toi pour parier' : 'Tu joues hors pari')
            : (respond && prof.gold < amount) || (!able && !p.open) ? 'Pas assez d’or'
              : raise && able && !tune && prof.gold > amount ? 'Mise maximale' : ''
        finish(pre, p, prof)
      }
      function finish(pre, p, prof) {
        showIf(why, Boolean(why.textContent))
        showIf(me, Boolean(prof))
        if (prof) {
          purse.set(prof.gold, 'Ton or : ' + goldText(prof.gold))
          grade.set(typeof prof.grade === 'number' ? prof.grade : 0, prof.xp, prof.next, pre.grades ? pre.grades.max : 0)
        }
        stake(pre)
        list.replaceChildren(...pariRows(pre, p).map((r) => {
          const li = el('li', 'pad-pari__row')
          li.dataset.state = r.st
          li.classList.toggle('is-me', r.me)
          put(li, 'span', 'pad-pari__who', r.name + (r.me ? ' · toi' : ''))
          if (r.gold >= 0) goldLine(li, 'pad-pari__row-gold').set(r.gold)
          put(li, 'span', 'pad-pari__state', r.st === 'broke' && r.gold > 0 ? 'pas assez d’or' : PARI_STATE[r.st] || '')
          return li
        }))
      }
    }
    /*
     * NOTE 2026-12 (2.13.3, E21, SPEC §27.7, V30) : l'enjeu de grade sur le téléphone, avant la partie : ce que je gagne
     * en finissant premier (ou avec mon équipe), ce que je perds en finissant dernier, en grand et signés. Chiffres de
     * data.pre.stakes, ceux que le noyau paiera. L'étape Paris n'en disait rien depuis les paris au poker.
     */
    function gradeStake(parent) {
      const box = put(parent, 'div', 'pad-xp')
      const cell = (tone) => {
        const c = put(box, 'span', 'pad-xp__cell')
        c.dataset.tone = tone
        return { word: put(c, 'span', 'pad-xp__word'), n: put(c, 'strong', 'pad-xp__n') }
      }
      const up = cell('up')
      const down = cell('down')
      return (p) => {
        const row = p.stakes && p.stakes.rows[String(state.pid)]
        const x = row && row.x && row.x.length >= 2 && row.x.some(Boolean) ? row.x : null
        showIf(box, Boolean(x) && !state.bench)
        if (!x) return
        const camps = realCamps(p)
        up.word.textContent = camps || x.length === 2 ? 'Gagne' : '1er'
        down.word.textContent = camps || x.length === 2 ? 'Perds' : 'Dernier'
        up.n.textContent = signedText(x[0]) + ' XP'
        down.n.textContent = signedText(x[x.length - 1]) + ' XP'
      }
    }
    // NOTE 2026-12-25 (2.14.2) : l'écran envoie `camps` dès que le jeu sait jouer en équipes ; seul teams (ou t, écran
    //   d'avant) dit qu'on y joue vraiment. Sans cela, « Équipe gagne » se lisait en chacun pour soi.
    const realCamps = (p) => Boolean(p.camps && (p.camps.teams === undefined ? p.camps.t > 0 : p.camps.teams))
    const PARI_STATE = { by: 'parie', follow: 'suit', fold: 'se couche', wait: 'réfléchit', guest: 'invité', broke: 'sans or' }
    function pariRows(pre, p) {
      const pids = pre.seats ? Object.keys(pre.seats) : [...new Set(Object.keys(pre.profiles).concat(Object.keys(pre.names)))]
      const rows = pids.map((pid) => {
        const prof = pre.profiles[pid] || null
        const st = !prof ? 'guest' : p.by === pid ? 'by' : p.follow.includes(pid) ? 'follow' : p.fold.includes(pid) ? 'fold'
          : p.open ? (prof.gold >= p.amount ? 'wait' : 'broke') : prof.gold < Math.max(1, p.min || 0) ? 'broke' : ''
        // NOTE 2026-12-21 (2.13.2, VAGUE-2 §15) : un invité montre aussi sa pièce, à 0 or.
        return { pid, name: nameOfPid(pre, pid), gold: prof ? prof.gold : 0, st, me: pid === String(state.pid), seat: pre.seats ? pre.seats[pid] : 99 }
      })
      rows.sort((a, b) => a.seat - b.seat)
      // NOTE 2026-12-25 (2.14.2, D-452, SPEC §27.4) : aucune ligne pour une IA, qui ne parie pas et ne gagne rien des paris.
      return rows.slice(0, SEATS_MAX)
    }

    // Gros bouton de l'étape Mises : sans l'espace de preButton, la grille de controller.css place les boutons.
    function betButton(parent, className, label, onTap) {
      const b = put(parent, 'button', 'btn pad-bet__btn ' + className, label)
      b.type = 'button'
      b.addEventListener('click', onTap)
      return b
    }

    // Nombre tapé par le chef : un seul `betTo`, borné comme l'hôte le bornera ; vide ou inchangé, rien ne part.
    function commitBet(text) {
      const bet = state.pre && state.pre.bet
      if (!bet || !isChef()) return
      const n = Number.parseInt(String(text).replace(/\D+/g, ''), 10)
      if (!Number.isSafeInteger(n)) return
      const to = Math.max(bet.min || 0, Math.min(bet.max, n))
      if (to !== wanted('bet', bet.amount)) choose('betTo', to, to)
    }

    // V10 : le plafond se nomme. Chez le plus pauvre des miseurs, il se dit à lui.
    function capText(p, bet) {
      const max = goldText(bet.max) + ' or'
      if (bet.low === null || bet.low === undefined) return 'Au plus ' + max
      if (bet.low === state.pid) return 'Tu fixes le plafond : ' + max
      return 'Au plus ' + max + ' : ' + nameOfPid(p, bet.low) + ' n’en a que ' + goldText(bet.max)
    }

    // Puce « 120 or · Grade 3 » et barre d'XP vers le grade suivant. V14 : un grade écrit en mots (hôte d'avant) ne
    // s'affiche pas (DEPRECATED 2026-12).
    function renderMe(p, prof, chip, bar, fill) {
      showIf(chip.parentNode, Boolean(prof))
      if (!prof) return
      const grade = typeof prof.grade === 'number' && prof.grade >= 1 ? prof.grade : 0
      const top = Boolean(p.grades && grade >= p.grades.max)
      chip.textContent = goldText(prof.gold) + ' or' + (grade ? ' · Grade ' + goldText(grade) + (top ? ' · MAX' : '') : '')
      const part = top ? 1 : prof.next > 0 ? Math.max(0, Math.min(1, prof.xp / prof.next)) : -1
      showIf(bar, part >= 0)
      bar.dataset.max = top ? 'true' : 'false'
      bar.setAttribute('aria-label', top ? 'Grade maximal' : 'XP ' + goldText(Math.max(0, prof.xp)) + ' sur ' + goldText(prof.next))
      fill.style.width = Math.round(part * 100) + '%'
    }

    // Une ligne par place : or net et XP de stakes.rows[pid] (les chiffres de l'écran, V11) ; sans or annoncé pour qui
    // peut miser, l'or « si tu mises », calculé avec un miseur de plus.
    function rankLines(p, bet, stakes, pid, able, inPot) {
      const row = stakes && stakes.rows[pid] ? stakes.rows[pid] : null
      // Sans mise (étape « Enjeux »), aucun or ne se montre, même si la table en porte.
      let gold = bet && row && row.g ? row.g : null
      // 2.13.3 (E21) : une ligne de zéros (un seul compte, des IA) n'apprend rien.
      const xp = row && row.x && row.x.some(Boolean) ? row.x : null
      const camps = bet ? Boolean(bet.camps) : realCamps(p)
      if (!gold && bet && able) {
        const amount = wanted('bet', bet.amount)
        const asIf = bet.count + (inPot ? 0 : 1)
        // NOTE 2026-12-25 (D-460) : la cagnotte va entière au miseur le mieux placé ; en équipes, à parts égales aux gagnants.
        if (camps) gold = [Math.floor(amount * asIf / (campBettors(p, amount) + 1)) - amount, -amount]
        else if (asIf >= 2) gold = Array.from({ length: asIf }, (x, k) => (k ? -amount : amount * (asIf - 1)))
      }
      const n = Math.max(gold ? gold.length : 0, xp ? xp.length : 0)
      const out = []
      for (let k = 0; k < n; k++) {
        const line = el('div', 'pad-bet__rank')
        put(line, 'span', 'pad-bet__place', camps ? (k === 0 ? 'Équipe gagne' : 'Équipe perd') : n === 2 ? (k === 0 ? 'Gagne' : 'Perds') : k === 0 ? '1er' : k + 1 + 'e')
        const g = gold && Number.isInteger(gold[k]) ? gold[k] : null
        const x = xp && Number.isInteger(xp[k]) ? xp[k] : null
        if (g !== null) put(line, 'span', 'pad-bet__gold', signedText(g) + ' or').dataset.tone = toneOf(g)
        if (x !== null) put(line, 'span', 'pad-bet__xp', signedText(x) + ' XP').dataset.tone = toneOf(x)
        line.dataset.tone = toneOf(g !== null ? g : x)
        out.push(line)
      }
      return out
    }
    const toneOf = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'zero')

    // Raison exacte de ne pas miser (SPEC §27.4) ; vide quand on peut répondre.
    function gloryReason(bet, prof, amount, able) {
      if (able) return ''
      if (state.bench) return 'Tu regardes la prochaine partie'
      if (!prof) {
        return !player.current() && saving() ? 'Connecte-toi pour miser' : 'Tu joues hors cagnotte'
      }
      if (amount === 0) return 'Mise à 0 : rien en jeu pour l’or.'
      if (prof.gold < Math.max(1, bet.min || 0)) return '0 or : tu joues hors cagnotte'
      return 'Pas assez d’or'
    }

    // Joueurs de la manche, triés comme à l'écran (SPEC §27.1) : or décroissant, puis grade, puis numéro de place ;
    // invités ensuite, aucune IA (2.14.2, D-452). État tiré de follow (absent : pas encore répondu, V9), de l'or et de bet.low.
    function betRows(p, bet) {
      const pids = p.seats ? Object.keys(p.seats) : [...new Set(Object.keys(p.profiles).concat(Object.keys(p.names)))]
      const floor = bet ? Math.max(1, bet.min || 0) : 1
      const amount = bet ? wanted('bet', bet.amount) : 0
      // NOTE 2026-12-21 (2.13.2, VAGUE-2 §15) : chacun a sa ligne complète, pièce d'or, grade et barre : un invité 0 or et
      //   son grade de connexion (p.gx, PROTOCOL §61.9), grade 1 sans lui. Les comptes d'abord (acc), puis les
      //   invités, comme à l'écran.
      const ladder = Boolean(p.grades)
      const rows = pids.map((pid) => {
        const prof = p.profiles[pid] || null
        const gx = !prof && p.gx ? p.gx[pid] || null : null
        const grade = prof && typeof prof.grade === 'number' ? prof.grade : !prof && ladder ? (gx ? gx[0] : 1) : 0
        const f = pid === String(state.pid) ? wanted('follow', p.follow[pid]) : p.follow[pid]
        const st = !prof ? 'guest' : !bet ? '' : prof.gold < floor ? 'broke' : f === true ? 'bet' : f === false ? 'keep' : 'wait'
        return { pid, name: nameOfPid(p, pid), gold: prof ? prof.gold : ladder ? 0 : -1, grade, acc: prof ? 1 : 0,
          xp: prof ? prof.xp : gx ? gx[1] : 0, next: prof ? prof.next : 0, seat: p.seats ? p.seats[pid] : 99, st,
          low: Boolean(bet) && String(bet.low) === pid && st === 'bet', me: pid === String(state.pid), amount }
      })
      rows.sort((a, b) => b.acc - a.acc || b.gold - a.gold || b.grade - a.grade || a.seat - b.seat)
      return rows.slice(0, SEATS_MAX)
    }

    const BET_STATE_TEXT = { keep: 'Garde son or', wait: 'Pas encore répondu', guest: 'Invité', broke: '0 or' }

    // Lignes gardées d'une mise à jour à l'autre (clé : data-pid) : un éclairage ou un retrait en cours n'est pas coupé
    // par la phase suivante, redite jusqu'à quatre fois par seconde.
    function fillBetList(list, rows) {
      const old = new Map([...list.children].map((n) => [n.dataset.pid, n]))
      const nodes = rows.map((r) => {
        const li = old.get(r.pid) || el('li', 'pad-bet__row')
        li.dataset.pid = r.pid
        li.dataset.state = r.st
        li.classList.toggle('is-me', r.me)
        const parts = [el('span', 'pad-bet__who', r.name + (r.me ? ' · toi' : ''))]
        // NOTE 2026-12-21 (2.13.2, VAGUE-2 §15) : la pièce dessinée et la barre d'XP, comme la carte de l'écran ;
        //   « 120 or » et « Grade 3 » en texte seul : DEPRECATED 2026-12.
        const stand = el('span', 'pad-bet__stand')
        if (r.gold >= 0) goldLine(stand, 'pad-bet__purse').set(r.gold)
        if (r.grade >= 1) gradeBar(stand, 'pad-bet__grade').set(r.grade, r.xp, r.next, state.pre && state.pre.grades ? state.pre.grades.max : 0)
        if (stand.childNodes.length) parts.push(stand)
        const text = r.st === 'bet' ? 'Mise ' + goldText(r.amount) : BET_STATE_TEXT[r.st] || ''
        if (text) parts.push(el('span', 'pad-bet__state', text))
        if (r.low) parts.push(el('span', 'pad-bet__low', 'plafond'))
        li.replaceChildren(...parts)
        return li
      })
      list.replaceChildren(...nodes)
    }

    /* Mises des autres, animées (PROTOCOL §31.6) : une place qui passe à « mise » entre deux phases fait monter trois
       jetons de sa ligne vers le tas, qui pulse ; un retrait éteint la ligne, sans vol. Rien au premier affichage (on ne
       rejoue pas les mises déjà faites). Mouvement réduit : la ligne s'éclaire 200 ms, aucun jeton. */
    function animateBets(p, last, list, heap, fly) {
      const cur = {}
      for (const k of Object.keys(p.follow)) if (p.follow[k] === true && p.bet) cur[k] = true
      if (last === null) return cur
      const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      for (const n of list.children) {
        const pid = n.dataset.pid
        if (cur[pid] && !last[pid]) {
          if (calm) flash(n, 'is-lit', BET_LIT_MS)
          else { flash(n, 'is-in', BET_TOKEN_LIFE_MS); launchTokens(n, heap, fly); flash(heap, 'is-pulse', BET_TOKEN_LIFE_MS) }
        } else if (!cur[pid] && last[pid]) flash(n, 'is-out', BET_TOKEN_LIFE_MS)
      }
      return cur
    }

    function flash(node, cls, ms) {
      node.classList.remove(cls)
      void node.offsetWidth
      node.classList.add(cls)
      setTimeout(() => node.classList.remove(cls), ms)
    }

    // Jetons en position absolue dans le calque ; le chemin (--dx, --dy) se lit sur la mise en page quand elle existe,
    // sinon ils montent tout droit (controller.css). transform et opacity seulement.
    function launchTokens(row, heap, fly) {
      const box = fly.getBoundingClientRect()
      const from = row.getBoundingClientRect()
      const to = heap.getBoundingClientRect()
      for (let i = 0; i < BET_TOKENS; i++) {
        const t = put(fly, 'span', 'pad-bet__token')
        t.style.left = Math.round(from.left - box.left + from.width * 0.75) + 'px'
        t.style.top = Math.round(from.top - box.top + from.height / 2) + 'px'
        t.style.setProperty('--dx', Math.round(to.left + to.width / 2 - from.left - from.width * 0.75) + 'px')
        t.style.setProperty('--dy', Math.round(to.top + to.height / 2 - from.top - from.height / 2) + 'px')
        t.style.animationDelay = i * 60 + 'ms'
        t.style.animationDuration = BET_FLY_MS + 'ms'
        setTimeout(() => t.remove(), BET_TOKEN_LIFE_MS + i * 60)
      }
    }

    // Dernière étape : l'écran montre la fiche, les prêts et « Lancer la partie » ; le « Je suis prêt » de la fiche
    // (§15.5) sert ici, quand le relais le garde. NOTE 2026-12 (audit 2.11.3, 22) : le chef lit combien sont prêts
    // (data.pre.ready, lui compté prêt comme le fait l'écran), au-dessus de son bouton, sans lever les yeux.
    function buildPret(body, chef) {
      // NOTE 2026-12 (2.13, SPEC §28.5) : plus de phrase « Tout est réglé » ; seul le banc garde la sienne, qui dit ce qui
      //   arrive à ce joueur.
      const text = put(body, 'p', 'pad-pre__hint pad-pre__bench')
      // v1.14 (§23.4, backlog n° 14) : « 3 prêts sur 4 · on attend LÉA » sur chaque téléphone, plus seulement chez le chef,
      //   et qui a quitté la page ; la phrase des règles changées vit dans la tête du panneau (renderRules).
      const readyLine = put(body, 'p', 'pad-pre__value pad-pre__count')
      readyLine.setAttribute('aria-live', 'polite')
      const awayLine = put(body, 'p', 'pad-pre__hint pad-pre__away')
      const modeLine = put(body, 'p', 'pad-pre__value')
      // v1.9 : les réglages que le chef a changés (défaut dit par l'hôte), trois au plus, sous le mode.
      const changedLine = put(body, 'p', 'pad-pre__changed')
      const thumbs = put(body, 'div', 'pad-pre__thumbs')
      const betLine = put(body, 'p', 'pad-pre__value')
      // NOTE 2026-12 (S95, S106) : joueur par joueur, ce que chaque place lui fait gagner ou perdre en grade (XP)
      //   et en or (part de cagnotte), chiffres de data.pre.stakes (même calcul que a.gradeSettle).
      const issues = put(body, 'div', 'pad-issues')
      return (p) => {
        fillIssues(issues, p)
        // Audit 2.11.3, 20 : au banc, on regarde et on joue ensuite ; rien ne « va commencer » pour soi. NOTE 2026-12
        //   (2.12.1) : le banc dure une manche, pas la partie (« cette partie… la suivante » faisait croire à une partie
        //   entière à regarder) : même phrase que BENCH_NEXT.
        text.textContent = !chef && state.bench ? BENCH_NEXT : ''
        showIf(text, Boolean(text.textContent))
        const r = readyState(p)
        readyLine.textContent = r.text
        showIf(readyLine, Boolean(r.text))
        awayLine.textContent = r.away
        showIf(awayLine, Boolean(r.away))
        // L'image du mode est en tête de la fiche (leanBrief) et les réglages changés passent en vignettes : ni le nom du
        //   mode ni une ligne de réglages ne s'écrivent plus.
        modeLine.textContent = ''
        showIf(changedLine, false)
        changedThumbs(thumbs, p)
        const prof = myProfile()
        const bet = p.bet && p.bet.amount > 0 ? p.bet : null
        const stake = Boolean(bet && prof && !state.bench && prof.gold >= bet.amount && p.follow[String(state.pid)] !== false)
        // Audit 2.11.3, 27 : seul miseur, la mise revient à son auteur ; ne pas dire « Tu mises » comme si elle partait.
        betLine.textContent = !bet ? '' : !stake ? 'Tu joues hors cagnotte.'
          : bet.count < 2 ? 'Seul à miser : ta mise te sera rendue.' : 'Tu mises ' + goldText(bet.amount) + ' or.'
        for (const line of [modeLine, betLine]) line.classList.toggle('hidden', !line.textContent)
      }
    }

    const placeWord = (i) => (i === 0 ? '1er' : i + 1 + 'e')
    const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + goldText(Math.abs(n))
    function fillIssues(box, p) {
      const st = p.stakes
      if (!st || !Object.keys(st.rows).length) { box.replaceChildren(); return }
      const pids = Object.keys(st.rows).sort((a, b) => (p.seats && p.seats[a] ? p.seats[a] : 99) - (p.seats && p.seats[b] ? p.seats[b] : 99))
      box.replaceChildren(el('p', 'pad-issues__title', st.n === 2 ? 'Enjeux' : 'Si tu finis…'), ...pids.slice(0, SEATS_MAX).map((pid) => {
        const r = st.rows[pid]
        const row = el('div', 'pad-issues__row')
        row.classList.toggle('is-me', pid === String(state.pid))
        row.append(el('span', 'pad-issues__who', nameOfPid(p, pid)))
        const cells = el('span', 'pad-issues__cells')
        for (let i = 0; i < st.n; i++) {
          const x = r.x ? r.x[i] : null
          const g = r.g ? r.g[i] : null
          if (x === null && g === null) continue
          const bits = [st.n === 2 ? (i === 0 ? 'Gagne' : 'Perd') : placeWord(i)]
          if (x !== null && x !== undefined) bits.push(signed(x) + ' XP')
          if (g) bits.push(signed(g) + ' or')
          cells.append(el('span', 'pad-issues__cell', bits.join(' ')))
        }
        row.append(cells)
        return row
      }))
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
      view.preRules.textContent = who ? who + ' a changé les règles' : 'Les règles ont changé'
      showIf(view.preRules, true)
      clearTimeout(state.rulesTimer)
      state.rulesTimer = setTimeout(() => showIf(view.preRules, false), RULES_MS)
      shake(BRIEF_BUZZ_MS)
    }

    /* v1.14 (§23.6) : explication dans la feuille (pad-sheet), ouverte par la pastille « i » ou un appui long de 500 ms.
       Rien ne part vers l'hôte ; elle se ferme au changement d'étape (renderPre). */
    // 2.14.0 (§90) : `a` nomme ce qu'on lit (opt:, mode:, step:) pour l'ordinateur du même compte ; sans lui, on lit ici.
    function openTip(title, lines, art, a, more) {
      openRead('info', a || '', title, art, (body) => {
        for (const line of lines) if (line) put(body, 'p', 'pad-sheet__tip', line)
        if (more) more(body)
      })
    }
    function openRead(k, a, title, art, fill) {
      dropAway()
      closeSheet()
      const ui = { kind: 'tip', pan: k, phase: state.phase, away: null, update: () => {} }
      const show = (brief) => {
        if (sheetUi !== ui) return
        if (ui.away) ui.away.close(true)
        ui.away = brief ? PAN.away(root, { title, onclose: closeSheet }) : null
        view.sheetBody.replaceChildren()
        showIf(view.sheet, !brief)
        if (brief) { delete root.dataset.sheet; return }
        view.sheetTitle.textContent = title
        showIf(view.sheetHint, false)
        setArt(view.sheetArt, art || '')
        view.sheet.dataset.type = 'tip'
        fill(view.sheetBody)
        root.dataset.sheet = 'on'
        try { view.sheetClose.focus({ preventScroll: true }) } catch (err) { /* navigateur ancien */ }
      }
      sheetUi = ui
      show(Boolean(a) && pan.open(k, a, { show, shut: closeSheet }))
    }
    // Panneau de lecture déclaré par le jeu (howto.panels), ouvert depuis l'aide, qui se referme : une lecture à la fois.
    function openGamePanel(p) {
      closeHelp()
      openRead('jeu', p.id, p.title, '', (body) => {
        const list = put(body, 'ul', 'panel__items')
        for (const r of p.rows) {
          const li = put(list, 'li', 'panel__item')
          const url = r.art ? artUrl(r.art) : ''
          if (url) {
            const img = put(li, 'img', 'panel__item-art')
            img.alt = ''
            helpPic(img, url)
          }
          const words = put(li, 'span', 'panel__item-text')
          put(words, 'strong', '', r.name)
          put(words, 'span', '', r.says)
        }
      })
    }

    // Texte d'une valeur : hints de l'index (jeu officiel, toutes les valeurs), sinon vh de l'hôte (la valeur tenue).
    function hintFor(def, v, pre = state.pre) {
      const off = state.game ? officialOf(state.game.slug) : null
      const table = off && off.hints ? off.hints[def.key] : null
      // D-476 : la valeur tenue garde l'aide de l'hôte, qui connaît celle du mode (byMode.<mode>.hints) ; l'index ne l'a pas.
      if (pre && v === pre.options[def.key] && def.vh) return def.vh
      if (table && own(table, String(v))) return table[String(v)]
      return pre && v === pre.options[def.key] ? def.vh || '' : ''
    }

    function tipOption(def, v) {
      // NOTE 2026-12 (2.12.1) : un `set` montre chacune de ses cases, avec son libellé et ce qu'elle fait, en lecture
      //   seule : « Valeur choisie : Tous » ne disait pas lesquelles.
      // NOTE 2026-12 (2.13.1, S16) : les cases se montrent en tuiles allumées ou éteintes, comme dans l'étape, jamais en
      //   cases à cocher.
      if (def.type === 'set') {
        openTip(def.label, [def.hint, 'Allumé : ' + optText(def, v)], artUrl('opt:' + def.key), panArg(def.key), (body) => tipCases(body, def, v))
        return
      }
      const said = 'Valeur choisie : ' + optText(def, v)
      openTip(def.label, [def.hint, said, v === undefined ? '' : hintFor(def, v)],
        v === undefined ? '' : artUrl('opt:' + def.key + '=' + String(v)) || artUrl('opt:' + def.key), panArg(def.key, v))
    }
    const panArg = (key, v) => (PAN ? PAN.argOf(key, v) : '')
    function tipCases(body, def, v) {
      const list = put(body, 'div', 'pad-pre__tiles pad-sheet__cases')
      def.choices.forEach((c, i) => {
        const cell = caseTile(list)
        cell.name.textContent = caseText(def, c)
        cell.said.textContent = hintFor(def, c.v)
        showIf(cell.said, Boolean(cell.said.textContent))
        cell.art.set(artUrl('opt:' + def.key + '=' + c.v) || repliUrl(def, undefined), caseText(def, c))
        cell.tile.setAttribute('aria-disabled', 'true')
        cell.tile.tabIndex = -1
        // S58 : une case à crans dit son cran tenu.
        const k = levelsOf(def, v)[i]
        if (k && stepCount(def, c.v) > 1) cell.name.textContent = caseText(def, c) + ' : ' + cranText(def, c.v, k)
        cell.mark(k > 0)
        // 2026-12-22 (reste 8, §62.2) : une case que whenValues cache ne se liste pas non plus, comme dans buildCases.
        showIf(cell.tile, !(isHid(def, c.v) && !(k > 0)))
      })
    }

    // NOTE 2026-12 (perso) : l'explication de l'étape Persos a la clé `persos` du §28.11, pas `step:persos`.
    // NOTE 2026-12 (2.13.1, S38, S33) : explications des étapes neuves, propres à la manette (SDK_TIPS reste la copie de
    //   shell.js que compare test-lot3) ; elles passent devant celles de la copie.
    const PAGE_TIPS = {
      rythme: 'Rythme : vitesse du jeu ou chrono du tour, durée de manche.',
      // NOTE 2026-12 (2.13.2, chasse rf-manette-miroir D5) : plus de `mort` ni de `depart` ici : « Mort » et « les mêmes
      //   pour tous » contredisaient l'étape titrée « Règles » et les stats par joueur (VAGUE-2 §31) ; SDK_TIPS les dit.
      mises: 'Paris : un joueur parie, les autres suivent ou se couchent.',
    }
    const tipStep = (st, done) => openTip(stepName(state.pre, st), [PAGE_TIPS[st] || SDK_TIPS['step:' + st] || SDK_TIPS[st], done ? SDK_TIPS['step:done'] : ''], '', 'step:' + st)

    /* Pastille « i » d'une tuile ou d'une carte (un span : un bouton ne se pose pas dans un bouton) ; l'appui long fait
       de même. Le geste qui ouvre l'explication ne fait rien d'autre : pas de choix, pas de feuille de valeurs.
       NOTE 2026-12 (2.13.3, E6, SPEC §53) : « i », le signe de l'écran et du site ; « ? » DEPRECATED 2026-12 se confondait
       avec l'aide de la manette. C'est le seul chemin d'une phrase d'explication : jamais écrite sous un titre ni une carte. */
    // NOTE 2026-12 (2.13.3, E6, Y34) : « i » posé à côté d'un intitulé, un vrai bouton (cible de 44 px, clavier compris) ;
    //   tipMark reste pour une tuile qui est déjà un bouton. Rien à expliquer, rien de montré.
    function labelTip(parent, name, open) {
      const b = put(parent, 'button', 'pad-pre__i', 'i')
      b.type = 'button'
      b.setAttribute('aria-label', name + ' : explication')
      b.addEventListener('click', (e) => { e.stopPropagation(); open() })
      return b
    }
    function tipMark(node, open) {
      const mark = put(node, 'span', 'pad-pre__tipmark', 'i')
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
    // NOTE 2026-12-24 (2.14.0, D-428) : téléphone couché, la rangée monte dans le bandeau, à gauche du QR code : la hauteur
    //   manque sous lui, la largeur y est. Un seul nœud, déplacé : deux rangées diraient l'étape deux fois au lecteur d'écran.
    const CRUMBS_UP = '(orientation: landscape) and (max-height: 600px)'
    function placeCrumbs() {
      const row = view.preCrumbs, up = typeof matchMedia === 'function' && matchMedia(CRUMBS_UP).matches
      if (up === (row.parentElement !== view.pre)) return
      if (up) view.tools.before(row)
      else view.preStep.after(row)
    }
    const crumbsMedia = typeof matchMedia === 'function' ? matchMedia(CRUMBS_UP) : null
    if (crumbsMedia && crumbsMedia.addEventListener) crumbsMedia.addEventListener('change', placeCrumbs)
    function renderCrumbs(pre, chef, podium, steps, chosen) {
      placeCrumbs()
      const row = view.preCrumbs
      // NOTE 2026-12-25 : à la grille des jeux, aucune étape n'attend : ses pastilles ne menaient nulle part.
      const on = !podium && root.dataset.grid !== '1' && steps.length > 1 && steps.includes(pre.step)
      row.hidden = !on
      if (on) root.dataset.crumbs = 'on'
      else delete root.dataset.crumbs
      if (!on) return
      const at = steps.indexOf(pre.step)
      const far = Math.max(at, pre.far ? steps.indexOf(pre.far) : at)
      const jump = chef && pre.rev !== null && state.phase === 'lobby'
      row.setAttribute('aria-label', 'Étape ' + (at + 1) + ' sur ' + steps.length + ' · ' + stepName(pre, pre.step) + (chosen ? ' · ' + chosen.label : ''))
      const key = JSON.stringify([steps, pre.step, far, jump, chosen ? chosen.label : '', pre.plan])
      if (row.dataset.key !== key) {
        row.dataset.key = key
        row.replaceChildren(...steps.map((st, i) => {
          const go = jump && i !== at && i <= far
          const b = el('button', 'pad-pre__crumb')
          b.type = 'button'
          b.dataset.state = i === at ? 'now' : i < at ? 'done' : i <= far ? 'far' : 'next'
          if (go) b.dataset.go = ''
          // NOTE 2026-12 (2.14.0, D-420) : dessin du bandeau de l'écran (renderSteps de shell.js) : ✓ verte, bande pleine,
          //   numéro. Le mode choisi ne se lit plus sous le nom (la rangée se veut discrète) ; il reste dit au lecteur.
          const face = i === at ? put(b, 'span', 'pad-pre__crumb-now') : b
          put(face, 'span', 'pad-pre__crumb-n', i < at ? '✓' : String(i + 1)).setAttribute('aria-hidden', 'true')
          if (i === at) {
            put(face, 'span', 'pad-pre__crumb-name', stepShort(pre, st))
            b.setAttribute('aria-current', 'step')
          }
          const label = go ? (i < at ? 'Revenir à l’étape ' : 'Aller à l’étape ') + stepName(pre, st) : stepName(pre, st) + ' : à quoi sert cette étape'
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

    /* v1.16 (S7, §40.3, CONTRAT §1.3) : tête de la vue « Joueurs » dans un groupe. Membres dans l'ordre d'arrivée, couronne
       et « Hôte », « absent » ; pour l'hôte, « Céder le rôle d'hôte » sur chaque autre membre connecté, confirmé dans la
       feuille. Les places de la partie sont au-dessus (buildSeats, 2.13.3). */
    // 2.13.1 : chaque réponse porte son dessin (yesKey, noKey du manifeste des options), le geste se lit sans lire.
    function confirmBox(parent, ask, yesText, onYes, yesKey, noKey, onNo) {
      const box = put(parent, 'div', 'pad-grp__confirm')
      put(box, 'p', 'pad-grp__ask', ask)
      const row = put(box, 'div', 'pad-grp__confirm-row')
      const yes = put(row, 'button', 'btn btn--primary pad-grp__yes', yesText)
      const no = put(row, 'button', 'btn pad-grp__no', 'Annuler')
      optLead(yes, yesKey || 'commun.valider')
      optLead(no, noKey || 'commun.annuler')
      yes.type = no.type = 'button'
      yes.addEventListener('click', onYes)
      no.addEventListener('click', onNo || (() => { group.confirm = null; if (sheetUi) sheetUi.update() }))
      return box
    }

    // seated : places de la liste du dessus, qui portent déjà la croix de chacun (D-415, une commande par action).
    // brief : la liste des membres se lit sur l'ordinateur (§90) ; le nom du groupe et son compte restent.
    function buildGroupHead(body, seated, brief) {
      const g = group.now
      const mine = isLead()
      const lead = leadMember()
      put(body, 'p', 'pad-pre__group', g.name || (lead ? word('groupOf', 'Groupe de ') + lead.name : 'Le groupe'))
      groupCount(put(body, 'p', 'pad-grp__count'), g)
      if (brief) return
      const list = put(body, 'ul', 'pad-grp__members')
      const c = group.confirm
      for (const m of g.members) {
        const li = memberRow(list, m, g)
        // NOTE 2026-12 (2.13.1, S39, s39-parite §1.1) : l'hôte renvoie un joueur depuis son téléphone, par la croix de sa
        //   ligne (une commande, sur l'objet, S37), confirmée ; jamais lui-même. L'écran juge (rpid de l'hôte) et le
        //   relais aussi (lead seul).
        // 2.13.3 (E46) : la place de l'ordinateur ne se retire pas, son écran porte le groupe ; le relais refuserait.
        if (canDrop(m.pid) && !(seated && own(seated, m.pid))) {
          if (c && c.kind === 'drop' && c.pid === m.pid) {
            confirmBox(li, 'Retirer ' + m.name + ' ?', 'Retirer', () => {
              if (!sendPick('drop', ['p', m.pid])) return
              group.confirm = null
              if (sheetUi) sheetUi.update()
            }, 'groupe.quitter')
            continue
          }
          const x = put(li, 'button', 'pad-grp__drop', '×')
          x.type = 'button'
          // NOTE 2026-12 (2.13.2, rf-textes-visibles T1) : « Retirer », le mot de l'écran et du retiré ; « Renvoyer »
          //   nommait la même action d'une seconde façon.
          x.setAttribute('aria-label', 'Retirer ' + m.name + ' du groupe')
          x.title = 'Retirer ' + m.name + ' du groupe'
          x.addEventListener('click', () => { group.confirm = { kind: 'drop', pid: m.pid }; if (sheetUi) sheetUi.update() })
        }
        if (!mine || m.pid === state.pid || !m.on) continue
        if (c && c.kind === 'lead' && c.pid === m.pid) {
          confirmBox(li, 'Céder le rôle d’hôte à ' + m.name + ' ?', 'Céder', () => {
            if (!giveLead(m.pid)) return
            group.confirm = null
            if (sheetUi) sheetUi.update()
          }, 'groupe.ceder')
          continue
        }
        const give = put(li, 'button', 'pad-link-btn pad-grp__give', word('giveLead', 'Céder le rôle d’hôte'))
        optLead(give, 'groupe.ceder')
        give.type = 'button'
        give.addEventListener('click', () => { group.confirm = { kind: 'lead', pid: m.pid }; if (sheetUi) sheetUi.update() })
      }
      if (mine && !g.members.some((m) => m.pid !== state.pid)) put(body, 'p', 'pad-sheet__tip', 'Tu es seul dans le groupe')
    }

    /* NOTE 2026-12 (2.13.3, E2, E7, SPEC §30.6, PROTOCOL §68) : places de la manche qui vient, une seule liste pour la vue
       « Joueurs », l'Accueil de l'hôte et ce qui manque pour lancer. Une IA n'arrive et ne part que par un geste de l'hôte :
       toucher « + IA » l'ajoute (pick bot true), « − » la retire (pick drop), toucher un cran
       pose son niveau (pick bot [place, niveau]). L'écran juge ; rien ne s'affiche avant sa réponse. Au pied « + Robot » et
       « Compléter par des robots », et les IA d'appoint : DEPRECATED 2026-12. */
    const SEAT_HOLD_MS = 1500
    const seatHold = { sig: '', at: 0, id: '', next: [], timer: 0 }
    const TAP_ECHO_MS = 450
    const TAP_SLIP = 24
    const seatSig = (p) => JSON.stringify([p.bots.map((b) => [b.n, b.name]), p.seats, p.local, p.keys, p.botsOut])
    // L'écran resserre les places quand une IA part : un second geste parti avant sa réponse viserait la place d'une autre.
    const seatsHeld = () => Boolean(state.pre) && seatHold.sig === seatSig(state.pre) && Date.now() - seatHold.at < SEAT_HOLD_MS
    let addAt = 0
    const addIa = () => { addAt = Date.now(); sendPick('bot', true) }
    // Où est maintenant qui l'on a touché : ['s', place] de la manche, ['b', rang] au banc ; null s'il est déjà parti.
    function spotOf(p, id) {
      if (id === 'l') return p.local ? ['s', p.local] : null
      if (id === 'k') return p.keys ? ['s', p.keys.n] : null
      const bot = p.bots.find((b) => 'ia:' + (b.name || b.n) === id)
      if (bot) return ['s', bot.n]
      const out = p.botsOut.findIndex((name) => 'ia:' + name === id)
      return out < 0 ? null : ['b', out + 1]
    }
    // NOTE 2026-12 (2.13.3, E37) : un « − » touché avant la réponse au précédent était jeté sans un mot. Il attend, par le
    //   nom de l'IA et non par sa place (l'écran les resserre), et part à la réponse (nextDrop, appelé par renderPre).
    function dropSeat(id) {
      if (!state.pre) return
      if (seatsHeld()) {
        if (id !== seatHold.id && !seatHold.next.includes(id)) seatHold.next.push(id)
        clearTimeout(seatHold.timer)
        seatHold.timer = setTimeout(nextDrop, SEAT_HOLD_MS)
        return
      }
      const spot = spotOf(state.pre, id)
      const sig = seatSig(state.pre)
      if (spot && sendPick('drop', spot)) Object.assign(seatHold, { sig, at: Date.now(), id })
    }
    function nextDrop() {
      if (!seatHold.next.length || seatsHeld()) return
      // Manche partie entre-temps : ce qui attendait ne vaut plus.
      if (!state.pre || !isChef() || state.phase === 'playing' || state.phase === 'countdown') { seatHold.next = []; return }
      dropSeat(seatHold.next.shift())
    }

    /*
     * NOTE 2026-12 (2.13.3, E37, PROTOCOL §68.3) : copie égale de holdTaps de shell.js. La feuille « Joueurs » se refait
     *   dès qu'une chose y change (arrivée, coupure, temps qui reste à un joueur coupé) : le geste appuyé part quand même,
     *   sur l'IA touchée et jamais sur celle qui a pris sa place sous le doigt.
     */
    function holdTaps(box) {
      let press = null
      let last = null
      let again = false
      const of = (t) => (t && t.closest && box.contains(t) ? t.closest('[data-tap]') : null)
      // Même endroit, tout de suite après, autre geste : la fin d'un double clic, tombée sur ce qui vient de se glisser là.
      const echo = (p) => Boolean(last && last.tap !== p.tap && performance.now() - last.at < TAP_ECHO_MS && Math.hypot(p.x - last.x, p.y - last.y) < TAP_SLIP)
      const mark = (p) => { last = { tap: p.tap, x: p.x, y: p.y, at: performance.now() } }
      const redo = (p) => {
        const now = [...box.querySelectorAll('[data-tap]')].find((b) => b.dataset.tap === p.tap)
        p.ran = true
        if (!now || now.disabled || echo(p)) return
        mark(p)
        again = true
        try { now.click() } finally { again = false }
      }
      box.addEventListener('pointerdown', (e) => {
        const node = of(e.target)
        press = node && !e.button ? { node, tap: node.dataset.tap, id: e.pointerId, x: e.clientX, y: e.clientY, up: 0, ran: false } : null
      }, true)
      box.ownerDocument.addEventListener('pointercancel', () => { press = null }, true)
      box.ownerDocument.addEventListener('pointerup', (e) => {
        const p = press
        if (!p || p.up || e.pointerId !== p.id) return
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLIP) { press = null; return }
        p.up = performance.now()
        if (!p.node.isConnected) redo(p)
      }, true)
      box.addEventListener('click', (e) => {
        if (again) return
        const p = press
        press = null
        // Sans appui (clavier, lecteur d'écran), le clic passe tel quel.
        if (!p || !p.up || performance.now() - p.up > TAP_ECHO_MS) return
        const hit = of(e.target)
        if (!p.ran && hit && hit.dataset.tap === p.tap && !echo(p)) return mark(p)
        if (!hit && p.node.isConnected) return
        e.stopPropagation()
        e.preventDefault()
        if (!p.ran) redo(p)
      }, true)
    }

    // Refait un bloc seulement si ce qu'il montre change (l'écran redit la phase à chaque survol de perso) : un bouton
    // remplacé pendant l'appui perdrait le toucher, et celui qu'on vient de toucher garderait mal le focus.
    const drawnHtml = new WeakMap()
    function redraw(host, build) {
      const next = el('div')
      build(next)
      const html = next.innerHTML
      if (drawnHtml.get(host) === html) return false
      drawnHtml.set(host, html)
      const now = document.activeElement
      const act = now && host.contains(now) ? now.dataset.act || '' : ''
      host.replaceChildren(...next.childNodes)
      const again = act ? [...host.querySelectorAll('[data-act]')].find((b) => b.dataset.act === act) : null
      if (again) again.focus({ preventScroll: true })
      return true
    }

    // Places prises, dans l'ordre des numéros de l'écran : téléphones, IA, siège de l'écran, joueur au clavier.
    function seatRows(p) {
      return Object.keys(p.seats || {}).map((pid) => ({ pid: Number(pid), n: p.seats[pid] }))
        .concat(p.bots.map((b) => ({ bot: b, n: b.n })), p.local ? [{ local: true, n: p.local }] : [],
          p.keys ? [{ keys: p.keys, n: p.keys.n }] : [])
        .sort((a, b) => a.n - b.n)
    }

    // opts.act : cet hôte peut agir ; opts.facts : perso, grade, or, victoires (vue « Joueurs »), sinon le nom seul.
    function buildSeats(box, p, opts) {
      const rows = seatRows(p)
      const head = put(box, 'div', 'pad-seats__head')
      const count = put(head, 'span', 'pad-seats__count', rows.length + (p.free || !p.canBot ? ' / ' + (rows.length + p.free) : ''))
      count.setAttribute('role', 'img')
      count.setAttribute('aria-label', rows.length + (rows.length > 1 ? ' joueurs' : ' joueur') + (p.free ? ', ' + p.free + (p.free > 1 ? ' places libres' : ' place libre') : ''))
      const list = put(box, 'ul', 'pad-players')
      for (const r of rows) seatRow(list, p, r, opts)
      if (opts.act) buildFree(box, p)
      buildBench(box, p, opts)
    }

    // NOTE 2026-12 (2.13.3, E2) : au banc, les IA qu'un mode à moins de places a mises de côté (botsOut), avec leur « − » :
    //   sans elles, elles semblaient retirées, puis revenues, sans un geste de l'hôte. À l'Accueil, les téléphones qui
    //   attendent aussi : c'est en retirant une IA que l'hôte leur fait une place (la vue « Joueurs » les nomme déjà).
    function buildBench(box, p, opts) {
      const wait = opts.facts || !p.seats ? [] : Object.keys(p.names).filter((pid) => !own(p.seats, pid))
      if (!p.botsOut.length && !wait.length) return
      put(box, 'p', 'pad-seats__label', 'Au banc')
      const list = put(box, 'ul', 'pad-players')
      const row = (name, fact, pid) => {
        const li = put(list, 'li', 'pad-players__row')
        if (pid !== undefined) faceOn(put(li, 'span', 'pad-players__num'), faceUrl(faceOfPid(pid)))
        const who = put(li, 'p', 'pad-players__who')
        put(who, 'span', 'pad-players__name', name)
        if (fact) put(who, 'span', 'pad-players__facts', fact)
        return li
      }
      for (const pid of wait) {
        const li = row(p.names[pid], '', Number(pid))
        if (opts.act && canDrop(Number(pid))) dropPerson(li, { pid: Number(pid) }, p.names[pid], opts)
      }
      p.botsOut.forEach((name, i) => {
        const li = row(name, 'IA')
        li.dataset.kind = 'out'
        if (opts.act && !iaAtTeams(p)) minusOn(li, name, 'ia:' + name)
      })
    }

    /* NOTE 2026-12-24 (2.14.0, D-404, PROTOCOL §87.9) : « on est censé pouvoir voir le Skin par défaut du compte quand la
       personne rejoint, au lieu de ne rien voir ». À gauche du pseudo : la paire prise au jeu, sinon le Skin du compte,
       dit par le relais (grp.faces), celui que l'écran montre pour une IA ; rien de connu, le Skin de départ sans couleur. */
    function faceOn(box, url) {
      const src = url || faceUrl(facePair(0))
      if (!src) return
      const img = put(box, 'img', 'pad-face' + (url ? '' : ' is-neutral'))
      Object.assign(img, { alt: '', width: 28, height: 28, decoding: 'async' })
      img.addEventListener('error', () => { img.hidden = true })
      img.src = src
    }
    const faceOfPid = (pid) => {
      const v = group.now && own(group.now.faces, pid) ? group.now.faces[pid] : null
      return v === null && pid === state.pid ? face.v : v
    }
    function seatFace(box, r) {
      const key = r.bot ? '' : r.local ? 'l' : r.keys ? 'k' : String(r.pid)
      const worn = state.cast && key && own(state.cast.pick, key) ? state.cast.pick[key] : null
      faceOn(box, (worn !== null ? castArtUrl(worn) : '') || faceUrl(r.bot ? r.bot.face : key === 'l' || key === 'k' ? null : faceOfPid(r.pid)))
    }

    // 2.14.4 (D-490, demande du propriétaire : « sur téléphone on ne devrait pas pouvoir rajouter ou enlever des IA autrement
    //   que sur cette interface ») : tant que le jeu a une étape Équipes, une IA n'arrive et ne part que là (buildTeams) ;
    //   l'Accueil, la vue « Joueurs » et ce qui manque pour lancer n'offrent plus ni « + IA » ni « − ». Un jeu sans cette
    //   étape les garde : on n'y ajouterait plus personne.
    const iaAtTeams = (p) => preSteps(p).includes('camps')

    function minusOn(li, name, id) {
      const x = put(li, 'button', 'pad-seats__minus', '−')
      Object.assign(x, { type: 'button', title: 'Retirer ' + name })
      x.setAttribute('aria-label', 'Retirer ' + name)
      x.dataset.tap = 'drop:' + id
      x.addEventListener('click', () => dropSeat(id))
    }

    // Qui l'hôte peut retirer du groupe : ni lui-même, ni la place de l'ordinateur, dont l'écran porte le groupe.
    //   Sans groupe (salle d'un écran d'avant), c'est le premier téléphone qui tient ce rôle ; l'écran juge.
    const canDrop = (pid) => pid !== state.pid && (inGroup() ? isLead() && pid !== group.now.pc : isChef())

    /* NOTE 2026-12-24 (2.14.0, D-415) : « enlever un joueur (pouvoir de l'hôte), ça on peut choisir qui ». La croix d'une
       personne est sur sa ligne, comme le « − » d'une IA : il fallait ouvrir la vue « Joueurs » et descendre jusqu'aux
       membres du groupe. Confirmée dans la ligne ; une IA, elle, part tout de suite. */
    let seatAsk = ''
    function dropPerson(li, r, name, opts) {
      const key = (opts.facts ? 'vue:' : 'accueil:') + r.pid
      const again = (v) => { seatAsk = v; if (sheetUi) sheetUi.update(); renderPre() }
      if (seatAsk === key) {
        const box = confirmBox(li, 'Retirer ' + name + ' ?', 'Retirer', () => { if (sendPick('drop', ['p', r.pid])) again('') }, 'groupe.quitter', '', () => again(''))
        // Un double clic sur la croix ne répond pas « Retirer » à sa place (holdTaps).
        box.querySelector('.pad-grp__yes').dataset.tap = 'yes:' + r.pid
        return
      }
      const x = put(li, 'button', 'pad-seats__minus', '×')
      Object.assign(x, { type: 'button', title: 'Retirer ' + name + ' du groupe' })
      x.setAttribute('aria-label', 'Retirer ' + name + ' du groupe')
      x.dataset.tap = 'ask:' + r.pid
      x.addEventListener('click', () => again(key))
    }

    function seatRow(list, p, r, opts) {
      const li = put(list, 'li', 'pad-players__row')
      if (r.bot) li.dataset.kind = 'bot'
      seatFace(put(li, 'span', 'pad-players__num'), r)
      const who = put(li, 'p', 'pad-players__who')
      // NOTE 2026-12 (clavier, §29.3) : le joueur au clavier de l'hôte, à son pseudo, joue en invité, sans or.
      const name = r.bot ? r.bot.name || 'IA' : r.local ? 'Sur cet écran' : r.keys ? r.keys.name || 'Joueur au clavier' : nameOfPid(p, r.pid)
      put(who, 'span', 'pad-players__name', name + (r.pid === state.pid ? ' (toi)' : ''))
      // NOTE 2026-12 (perso, §28.11) : le perso de chacun se lit aussi ici, en mots ; une IA n'a pas ici
      //   sa clé de l'hôte : sa paire se voit à l'écran.
      // NOTE 2026-12 (fusion 2.12.1) : le siège clavier de l'hôte se range sous la clé 'k' (campId), pas sous un pid.
      const castKeyOf = r.bot ? '' : r.local ? 'l' : r.keys ? 'k' : String(r.pid)
      if (opts.facts && state.cast && castKeyOf) {
        const v = own(state.cast.pick, castKeyOf) ? state.cast.pick[castKeyOf] : null
        put(who, 'span', 'pad-players__facts', v === null ? 'Pas encore de Skin' : 'Skin : ' + castName(v, ' · '))
      }
      const prof = r.bot || r.local || r.keys ? null : p.profiles[String(r.pid)]
      // Chez l'hôte, les crans disent le niveau : « IA » suffit à côté.
      const facts = r.bot ? (opts.act ? 'IA' : 'IA · niveau ' + r.bot.level) : !opts.facts ? ''
        : prof ? [typeof prof.grade === 'number' ? 'Grade ' + prof.grade : prof.grade, goldText(prof.gold) + ' or'].filter(Boolean).join(' · ')
          : r.local ? '' : r.keys ? 'Au clavier' + (p.save ? ' · Pas de progression gardée' : '') : p.cut ? '—' : p.save ? 'Invité · Pas de progression gardée' : ''
      if (facts) put(who, 'span', 'pad-players__facts', facts)
      if (p.away.includes(r.pid)) put(who, 'span', 'pad-players__away', 'A quitté la page')
      if (opts.act && r.pid !== undefined && canDrop(r.pid)) dropPerson(li, r, name, opts)
      if (!opts.act || !(r.bot || r.local || r.keys)) return
      if (r.bot) {
        const lv = put(li, 'div', 'pad-players__levels')
        lv.setAttribute('role', 'radiogroup')
        lv.setAttribute('aria-label', 'Niveau de ' + name)
        for (let k = BOT_LEVELS[0]; k <= BOT_LEVELS[1]; k++) {
          const b = put(lv, 'button', 'pad-players__level', String(k))
          b.type = 'button'
          b.dataset.act = 'niveau:' + r.n + ':' + k
          b.dataset.tap = 'level:' + name + ':' + k
          b.setAttribute('role', 'radio')
          b.setAttribute('aria-checked', String(k === r.bot.level))
          b.setAttribute('aria-label', 'Niveau ' + k)
          if (k <= r.bot.level) b.dataset.fill = 'on'
          setOn(b, k === r.bot.level)
          b.addEventListener('click', () => { if (k !== r.bot.level && !seatsHeld()) sendPick('bot', [r.n, k]) })
        }
      }
      if (!r.bot || !iaAtTeams(p)) minusOn(li, name, r.bot ? 'ia:' + (r.bot.name || r.n) : r.local ? 'l' : 'k')
    }

    /* NOTE 2026-12-24 (2.14.0, D-415, PROTOCOL §68.3) : « ça sera à rien de mettre + une IA en position 8 si il n'y en a pas
       déjà en position 2, on doit les rajouter progressivement ». Une seule case, la prochaine place, à la suite des joueurs ;
       l'écran la compte (data.pre.free). Rien quand le groupe est plein ou qu'aucune IA n'est possible : le compte « 3 / 8 »
       dit le reste. Une tuile par place libre, « Libre » chez les autres, et le « + » en tête : DEPRECATED 2026-12. */
    function buildFree(box, p) {
      // Un écran d'avant la 2.13.3 ne dit pas `free`.
      if (!p.canBot || iaAtTeams(p)) return
      const slot = put(box, 'button', 'pad-seats__go')
      slot.type = 'button'
      slot.dataset.act = 'libre'
      slot.dataset.tap = 'add'
      put(slot, 'span', 'pad-seats__word', '+ IA')
      slot.setAttribute('aria-label', '+ IA : ajouter une IA')
      slot.addEventListener('click', addIa)
    }

    // La case descend d'une ligne à chaque IA : elle reste sous les yeux de qui vient de la toucher.
    function followAdd(box) {
      if (Date.now() - addAt > 3000) return
      const go = box.querySelector('.pad-seats__go')
      if (go && go.scrollIntoView) go.scrollIntoView({ block: 'nearest' })
    }

    // Ce qui manque pour lancer (data.pre.lack, dans les mots de l'écran), et la case « + IA » juste dessous.
    function renderLack(box, p, text, say) {
      redraw(box, (next) => {
        if (!text) return
        if (say) put(next, 'p', 'pad-lack__text', text).setAttribute('role', 'status')
        // En équipes, les places vides sont dans les colonnes, à toucher là même (buildTeams).
        // 2.14.0 (D-415) : à l'Accueil, elle suit déjà la liste des joueurs : jamais deux cases « + IA » à la fois.
        // 2.14.4 (D-487) : en chacun pour soi aussi, la case suit les joueurs (buildTeams).
        if (p.canBot && p.step !== 'accueil' && !(p.step === 'camps' && p.camps && p.camps.teams !== undefined)) buildFree(next, p)
        // 2.14.0 (D-411) : passé les Équipes, plus de place à toucher : le bouton qui y ramène toute la salle.
        if (!p.canBot && p.addAt && p.addAt !== p.step && state.phase === 'lobby') {
          const b = put(next, 'button', 'btn pad-lack__back', 'Revenir ' + ({ camps: 'aux Équipes', mode: 'au Mode' }[p.addAt] || 'à l’Accueil'))
          b.type = 'button'
          b.dataset.act = 'lack-back'
          b.addEventListener('click', () => { const now = state.pre; if (now && now.addAt) sendPick('jump', [now.step, now.addAt]) })
        }
      })
      showIf(box, Boolean(text) && box.childNodes.length > 0)
    }

    /* NOTE 2026-12 (2.13.1, S39, s39-parite §1.1 et §4) : outils de l'hôte au pied de la vue « Joueurs », une commande par
       action (S37) : la règle du banc, « Inviter », « QR code à l'écran » et « Son de l'écran » (bascules dont l'état vient
       de data.pre), puis « Fermer le groupe », confirmé. Les places (IA, niveau, retrait) : buildSeats. Chaque geste part
       en pick ; l'écran juge (hôte seul, entre deux manches). */
    function buildHostTools(body, p) {
      const foot = put(body, 'div', 'pad-host')
      if (p.rot) {
        put(foot, 'p', 'pad-host__label', 'Au banc, qui sort ?')
        const rot = put(foot, 'div', 'pad-host__tiles')
        rot.setAttribute('role', 'radiogroup')
        for (const id of ROT_KINDS) {
          const b = put(rot, 'button', 'pad-host__tile', ROT_WORDS[id])
          b.type = 'button'
          b.setAttribute('role', 'radio')
          b.setAttribute('aria-checked', String(p.rot === id))
          setOn(b, p.rot === id)
          b.addEventListener('click', () => { if (p.rot !== id) sendPick('rot', id) })
        }
      }
      const row = put(foot, 'div', 'pad-host__row')
      const invite = put(row, 'button', 'btn pad-host__btn', 'Inviter')
      invite.type = 'button'
      invite.addEventListener('click', openInvite)
      const qr = put(row, 'button', 'btn pad-host__btn', p.qr ? 'Cacher le QR code' : 'QR code à l’écran')
      qr.type = 'button'
      setOn(qr, p.qr)
      qr.addEventListener('click', () => sendPick('qr', !(state.pre && state.pre.qr)))
      const mute = put(row, 'button', 'btn pad-host__btn', p.mute ? 'Rétablir le son' : 'Couper le son')
      mute.type = 'button'
      setOn(mute, p.mute)
      mute.addEventListener('click', () => sendPick('mute', !(state.pre && state.pre.mute)))
    }

    /* NOTE 2026-12 (2.14.0, D-407, PROTOCOL §91) : feuille « Inviter » de l'hôte : le QR code de l'écran en grand, le code,
       « Copier le lien » et « Partager » (§58). Même adresse que l'écran au caractère près (joinUrl de shell.js), quel que
       soit l'accès : qui tient ce téléphone tient déjà le code. Avant, « Inviter » partageait la page « Groupes » pour un
       groupe à code ou privé, alors que l'écran donnait le lien direct. En partie, rien ne s'arrête : les commandes
       tenues se relâchent et reviennent à la fermeture. */
    // `joined` d'abord : renderTools la lit dès le montage, avant que le groupe existe.
    /* NOTE 2026-12 (2.14.1, D-443, demande du propriétaire : « ça doit l'afficher sur l'écran, que ce soit l'hôte ou n'importe
       quel autre joueur avec l'écran d'ordi associé à son compte ») : ouvrir la feuille montre aussi le QR code sur
       l'ordinateur, la fermer l'y ferme. L'hôte : à l'écran du groupe (`pick qr`, avec ou sans compte) et sur son propre
       ordinateur ; un autre joueur : sur le sien (`pan`), et il n'a le bouton que s'il en a un. Le code d'un groupe privé
       ne sort toujours que par l'hôte (§91.1) ; le relais le refuse aussi. */
    function mayInvite() {
      return Boolean(state.joined && state.code) && inGroup() && group.now.kind === 'group' && (isLead() || ['public', 'code'].includes(group.now.access))
    }
    function canInvite() { return mayInvite() && (isLead() || pan.pc > 0) }
    function inviteUrl() {
      const site = String((globalThis.ARCADIAN || {}).SITE_URL || location.origin).replace(/\/+$/, '')
      const slug = state.game && root.dataset.grid !== '1' && officialOf(state.game.slug) ? state.game.slug : ''
      return site + '/c.html?r=' + encodeURIComponent(state.code) + (slug ? '&g=' + slug : '')
    }

    function openInvite() {
      if (!canInvite()) return
      closeSheet()
      view.sheetTitle.textContent = 'Inviter'
      setArt(view.sheetArt, '')
      showIf(view.sheetHint, false)
      view.sheet.dataset.type = 'invite'
      const box = el('div', 'pad-invite')
      const qr = put(box, 'div', 'pad-invite__qr')
      qr.setAttribute('role', 'img')
      qr.setAttribute('aria-label', 'QR code pour rejoindre le ' + word('group', 'groupe'))
      const side = put(box, 'div', 'pad-invite__side')
      const code = put(side, 'p', 'pad-invite__code', state.code)
      code.setAttribute('aria-label', 'Code du ' + word('group', 'groupe') + ' : ' + state.code.split('').join(' '))
      const note = put(side, 'p', 'pad-invite__note')
      const share = put(side, 'div', 'pad-invite__link')
      let shown = ''
      const lead = isLead()
      const update = () => {
        // Couronne cédée ou reçue (l'écran à commander n'est plus le même), groupe quitté : la feuille se ferme.
        //   L'ordinateur éteint ne la ferme pas, le QR code se scanne aussi sur ce téléphone.
        if (!mayInvite() || lead !== isLead()) return closeSheet()
        const g = group.now
        note.textContent = g.members.length >= g.opts.max ? 'Le groupe est complet' : inPlay() ? 'On joue à la prochaine partie' : ''
        showIf(note, Boolean(note.textContent))
        const url = inviteUrl()
        if (url === shown) return
        shown = url
        // Le générateur rend un texte SVG : lu par DOMParser, jamais d'innerHTML ici. S'il manque, le code et le lien suffisent.
        let svg = null
        try { svg = new DOMParser().parseFromString(globalThis.ArcadianQR.toSVG(url, { margin: 4 }), 'image/svg+xml').documentElement } catch (err) { svg = null }
        qr.replaceChildren(...(svg ? [document.importNode(svg, true)] : []))
        showIf(qr, Boolean(svg))
        qr.dataset.url = url
        const link = globalThis.ArcadianJoinLink
        if (link) link.mount(share, url, { label: 'Lien pour rejoindre le ' + word('group', 'groupe'), title: 'Arcadian', buttonClass: 'btn' })
      }
      drawnHtml.delete(view.sheetBody)
      view.sheetBody.replaceChildren(box)
      if (inPlay()) haltInput()
      sheetUi = { kind: 'invite', update, pan: 'qr', lead }
      update()
      if (lead) sendPick('qr', true)
      const said = (on) => noteAfter(note, on)
      said(pan.open('qr', '', { show: said, shut: closeSheet }))
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      view.sheetBody.scrollTop = 0
      try { view.sheetX.focus({ preventScroll: true }) } catch (err) { /* navigateur ancien */ }
    }

    /* NOTE 2026-12 (2.13.3, E19, SPEC §55, PROTOCOL §73) : la feuille de la croix. Le propriétaire : « on ne sait pas comment
       quitter le jeu ou les pleins écrans ». Toutes les sorties au même endroit, le même qu'à l'écran hôte, et elles
       seules : quitter le plein écran, changer de jeu ou quitter la manche (hôte), quitter le groupe, le fermer (hôte). « Quitter le
       groupe » et « Fermer le groupe » au pied de la vue « Joueurs » : DEPRECATED 2026-12, on ne les y cherchait pas.
       Ce qui arrête la partie ou fait sortir pose sa question ; le reste agit aussitôt.
       NOTE 2026-12-24 (2.14.0, D-400, demande du propriétaire : « on doit aussi pouvoir annuler », « "retour au site" on
       comprend pas ») : « Annuler » en dernier, et chaque action nomme l'endroit où elle mène. « Quitter le jeu » et
       « Retour au site » : DEPRECATED 2026-12. */
    function exitActions() {
      const full = document.fullscreenElement ? [['unfull', 'Quitter le plein écran', 'ecran.plein-ecran.non']] : []
      // Visionneur au téléphone (§12.4) : même mot que sur un ordinateur ; il revient à la page Rejoindre.
      if (!inGroup() && quality.watching === 'on') full.push(['unwatch', 'Arrêter de regarder', 'commun.retour'])
      if (!inGroup()) return full.concat([['site', 'Retour à Arcadian', 'commun.retour']])
      const g = group.now
      const solo = g.kind !== 'group'
      const live = inPlay()
      const list = full
      if (isLead() && state.game && root.dataset.grid !== '1') {
        // Un seul jeu ou entraînement : pas de grille où revenir, il ne reste qu'une manche à arrêter.
        if (!solo && !g.opts.one) list.push(['game', 'Changer de jeu', 'fin.changer-jeu'])
        else if (live) list.push(['game', 'Quitter la partie', 'fin.changer-jeu'])
      }
      // 2.14.1 (D-440) : le téléphone d'un hôte assis à son ordinateur part seul ; le bouton le dit avant la question.
      list.push(['leave', state.pc ? 'Retirer ce téléphone' : solo ? 'Quitter l’entraînement' : word('leave', 'Quitter le groupe'), 'groupe.quitter'])
      // Le relais n'admet `close` qu'entre deux manches (MANCHE_PICKS) : en manche, on quitte d'abord le jeu.
      if (isLead() && !solo && !live) list.push(['close', 'Fermer le groupe', 'groupe.quitter'])
      return list
    }

    function openExit(ask) {
      closeSheet()
      group.confirm = ask ? { kind: ask } : null
      view.sheetTitle.textContent = 'Quitter'
      setArt(view.sheetArt, '')
      showIf(view.sheetHint, false)
      view.sheet.dataset.type = 'exit'
      drawnHtml.delete(view.sheetBody)
      sheetUi = { kind: 'exit', update: () => redraw(view.sheetBody, buildExit) }
      sheetUi.update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      view.sheetBody.scrollTop = 0
    }

    function buildExit(body) {
      const acts = exitActions()
      const ask = group.confirm ? group.confirm.kind : ''
      // La question ne tient que si son action existe encore (hôte passé à un autre, manche finie, lien coupé).
      if (ask && state.linkUp && acts.some((a) => a[0] === ask)) {
        // 2.13.3 (E46) : le téléphone de l'hôte part seul, sa couronne et sa place restent à l'ordinateur.
        const next = ask === 'leave' && isLead() && !state.pc ? nextLead() : null
        // NOTE 2026-12-25 (D-465, TR-04, TR-14) : ce que devient la mise se lit avant de confirmer, pas après. Partir la
        //   laisse à la cagnotte ; arrêter la partie rend toutes les mises (data.stakes de la phase playing).
        const bets = inPlay() && state.phaseData && state.phaseData.stakes && typeof state.phaseData.stakes === 'object' ? state.phaseData.stakes : null
        const mine = bets && state.pid !== null && Number.isInteger(bets[String(state.pid)]) ? bets[String(state.pid)] : 0
        const words = {
          game: ['La partie en cours s’arrête pour tout le monde' + (bets ? ', mises rendues.' : '.'), 'Oui, ' + acts.find((a) => a[0] === ask)[1].replace(/^./, (c) => c.toLowerCase()), 'fin.changer-jeu'],
          leave: state.pc ? ['Retirer ce téléphone ? Tu continues sur l’ordinateur.', 'Retirer', 'groupe.quitter'] : [(group.now.kind === 'group' ? 'Quitter le groupe ?' : 'Quitter l’entraînement ?') + (mine ? ' Ta mise de ' + mine + ' or reste dans la cagnotte.' : '') + (next ? ' ' + next.name + ' deviendra l’hôte.' : ''), 'Quitter', 'groupe.quitter'],
          close: ['Fermer le groupe pour tout le monde ?' + (bets ? ' Mises rendues.' : ''), 'Fermer', 'groupe.quitter'],
        }[ask]
        confirmBox(body, words[0], words[1], () => exitGo(ask), words[2])
        return
      }
      const list = put(body, 'div', 'pad-exit__acts')
      let off = false
      acts.forEach(([kind, text, art], i) => {
        const cls = { leave: ' pad-grp__out', close: ' pad-host__close' }[kind] || ''
        const b = optLead(put(list, 'button', 'btn pad-exit__act' + (i ? '' : ' btn--primary') + cls, text), art)
        b.type = 'button'
        b.dataset.act = 'exit-' + kind
        // NOTE 2026-12 (2.13.2, chasse manette C3) : lien coupé, le `leave` resterait en file et leave() le perdrait :
        //   la place restait 2 min « Connexion perdue » chez les autres. Grisé jusqu'au retour du lien (onOpen).
        b.disabled = !['unfull', 'site', 'unwatch'].includes(kind) && !state.linkUp
        off = off || b.disabled
        const asks = kind === 'leave' || kind === 'close' || (kind === 'game' && inPlay())
        b.addEventListener('click', () => {
          if (!asks) return exitGo(kind)
          group.confirm = { kind }
          sheetUi.update()
        })
      })
      if (off) put(body, 'p', 'pad-sheet__tip pad-grp__out-wait', 'Reconnexion…')
      const stay = optLead(put(body, 'button', 'btn pad-exit__act pad-exit__stay', 'Annuler'), 'commun.annuler')
      stay.type = 'button'
      stay.addEventListener('click', closeSheet)
    }

    function exitGo(kind) {
      closeSheet()
      // NOTE 2026-12 (2.13.3, rappel E47 du propriétaire) : « une croix pour quitter complètement le jeu et arrêter le
      //   plein écran ». Sortir du groupe laissait le téléphone en plein écran sur la page de fin. Lien coupé, rien ne sort.
      if (kind === 'unwatch' || (state.linkUp && (kind === 'leave' || kind === 'close'))) leaveFull()
      if (kind === 'unfull') leaveFull()
      else if (kind === 'leave') leaveGroup()
      else if (kind === 'close') sendPick('close', true)
      else if (kind === 'game') {
        // Relu au toucher : la manche a pu finir pendant la question.
        if (inPlay()) sendWish('round', 'quit')
        else sendPick('grid', true)
      } else if (kind === 'unwatch') {
        leave()
        openCode()
        show('join')
      } else if (kind === 'site') {
        leave()
        // Lu par les suites : jsdom ne navigue pas (même repère qu'à l'écran hôte, leaveTo).
        root.dataset.leave = '/'
        location.assign('/')
      }
    }

    function leaveFull() {
      if (!document.fullscreenElement || !document.exitFullscreen) return
      const asked = document.exitFullscreen()
      if (asked && typeof asked.catch === 'function') asked.catch(() => { /* déjà sorti par un geste du système */ })
    }

    function renderFull() {
      // NOTE 2026-12-24 (2.14.0, D-400) : l'aide n'offre que d'y entrer ; en sortir n'est que dans la feuille de la croix.
      view.helpFull.hidden = !document.fullscreenEnabled || Boolean(document.fullscreenElement)
      if (exitOpen()) sheetUi.update()
    }

    /* v1.14 (§23.5, backlog n° 12 et 28) : vue « Joueurs », une colonne : place et pseudo (« (toi) »), grade, or,
       victoires et défaites ; robot et son niveau ; invité ; au banc. Suit chaque nouvelle data.pre tant qu'elle est
       ouverte, à toute étape ; rien ne part vers l'hôte. */
    function openPlayers() {
      dropAway()
      closeSheet()
      view.sheetTitle.textContent = 'Joueurs'
      setArt(view.sheetArt, '')
      view.sheet.dataset.type = 'players'
      const update = () => {
        const p = state.pre
        // v1.16 (S7, §40.3) : dans un groupe, la vue vit aussi sans jeu ; le groupe d'abord, la partie ensuite.
        if (!p && !inGroup()) return closeSheet()
        if (redraw(view.sheetBody, (body) => draw(body, p))) followAdd(view.sheetBody)
      }
      const draw = (body, p) => {
        if (ui.brief) body.append(PAN.note(document))
        // §90 : l'hôte garde toute sa feuille, il y agit ; un autre joueur n'y ferait que relire ce que l'ordinateur montre.
        const read = ui.brief && !isChef() && !isLead()
        // NOTE 2026-12 (2.13.3, E7) : les places d'abord, là où l'hôte agit ; le groupe (membres, sortie) dessous.
        if (!p) {
          if (inGroup()) buildGroupHead(body, null, read)
          showIf(view.sheetHint, false)
          // S39 : sans jeu choisi, l'hôte invite, montre le QR code et ferme le groupe depuis la même vue.
          // NOTE 2026-12 (2.13.2, chasse manette C2) : la vue s'ouvre aussi en manche (sans `pre`) : les outils de l'hôte
          //   n'y viennent pas, comme dans la vue d'une partie (isChef hors manche, plus bas) ; « Quitter » reste.
          const inRound = state.phase === 'playing' || state.phase === 'countdown'
          if (isLead() && group.now.kind === 'group' && !inRound) buildHostTools(body, { rot: null, qr: false, mute: false })
          return
        }
        // Un hôte 2.11 ne dit ni save ni rev : rien à affirmer sur la progression du jeu.
        // NOTE 2026-12 (AV-31) : sans jeu choisi, rien à dire d'une progression ; la phrase le dit au lieu d'affirmer.
        view.sheetHint.textContent = !state.game ? 'Pas encore de jeu.' : p.rev !== null && !p.save ? 'Ce jeu ne garde pas de progression.' : ''
        showIf(view.sheetHint, Boolean(view.sheetHint.textContent))
        // 2.13.3 (E37) : au ralenti et au BILAN, l'écran ignore ces gestes : la vue se lit, sans bouton mort.
        const act = isChef() && state.phase !== 'playing' && state.phase !== 'countdown' && !p.recap && p.step !== BILAN
        if (read) {
          if (inGroup()) buildGroupHead(body, null, true)
          return
        }
        if (p.seats || p.bots.length || p.free || p.botsOut.length) buildSeats(put(body, 'div', 'pad-seats'), p, { act, facts: true })
        const guests = p.save && !p.cut && Object.keys(p.seats || {}).some((pid) => !p.profiles[pid])
        const bench = Object.keys(p.names).filter((pid) => !p.seats || !own(p.seats, pid)).map((pid) => p.names[pid])
        // AV-31 : hors manche (pas de places), personne n'est « au banc » : tout le monde est dans le groupe.
        if (bench.length) put(body, 'p', 'pad-sheet__tip', (p.seats ? 'Au banc : ' : 'Dans le groupe : ') + andList(bench))
        if (guests) put(body, 'p', 'pad-sheet__tip', SDK_TIPS.guest)
        if (inGroup()) buildGroupHead(body, act ? p.seats : null)
        if (act) buildHostTools(body, p)
      }
      // Une autre feuille a pu écrire dans le même corps : la première passe se dessine toujours.
      drawnHtml.delete(view.sheetBody)
      // `phase` : renderPre la garde ouverte à cette phase seulement (2.13.2, chasse manette C2).
      const ui = { kind: 'players', update, phase: state.phase, pan: 'joueurs', brief: false }
      sheetUi = ui
      ui.brief = pan.open('joueurs', '', { show: (brief) => { if (sheetUi === ui) { ui.brief = brief; update() } }, shut: closeSheet })
      update()
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      view.sheetBody.scrollTop = 0
    }

    /* v1.14 (§23.3, backlog n° 16, 17, 23) : étape « Équipes ». Le chef choisit « Chacun pour soi » ou « Équipes » ; en
       équipes, deux colonnes : chacun touche celle qu'il veut rejoindre (team), toujours (D-416 ; le verrou de l'hôte est
       DEPRECATED 2026-12) ; le chef passe un joueur dans l'autre équipe en touchant sa pastille (move). Une colonne pleine est grisée avec sa raison ;
       `no` et `why` de l'hôte s'écrivent tels quels. Chez les autres, les deux choix du chef sont des pastilles lues. */
    // NOTE 2026-12-24 (2.14.1, D-438) : « on ne voit pas les personnages ». Chacun pour soi, le téléphone cachait les deux
    //   colonnes et ne mettait rien à la place, alors que l'écran montre tout le monde ; en équipes il n'avait que des
    //   pseudos. Les mêmes pastilles, avec leur Skin, vont de la grille (all) aux colonnes.
    // Dessin des deux choix : des Skins de la bibliothèque (U13), une couleur chacun, ou deux paires à leur couleur.
    const TEAM_PICS = [[['bobine', 0], ['cepe', 4], ['piaf', 3]], [['bobine', 0], ['cepe', 0], null, ['piaf', 4], ['boulon', 4]]]
    function teamPic(button, teams) {
      const L = skinLib()
      if (!L) { optLead(button, teams ? 'avant.equipes.camps' : 'avant.equipes.solo'); return }
      const box = el('span', 'pad-pre__team-pic')
      box.setAttribute('aria-hidden', 'true')
      for (const one of TEAM_PICS[teams ? 1 : 0]) {
        if (one) campFace(box).set(skinUrl(L.LIST.findIndex((x) => x.id === one[0]), one[1]))
        else put(box, 'span', 'pad-pre__team-gap')
      }
      button.prepend(box)
    }
    function campFace(box) {
      const img = put(box, 'img', 'pad-pre__face')
      Object.assign(img, { alt: '', width: 100, height: 100, decoding: 'async' })
      img.addEventListener('error', () => imageAgain(img, img.getAttribute('src'), () => { img.hidden = true }))
      img.addEventListener('load', () => { img.hidden = false })
      return { img, set(url) { if (url && img.getAttribute('src') !== url) img.src = url } }
    }
    // Même ordre que l'écran (portrait) : le perso pris dans ce jeu, le Skin dit par l'écran, celui du compte dit par le
    // relais ; rien de connu, le Skin de départ sans couleur.
    function campFaceUrl(c, pid) {
      const k = String(pid)
      const worn = state.cast && own(state.cast.pick, k) ? castArtUrl(state.cast.pick[k]) : ''
      return worn || faceUrl(own(c.faces, k) ? c.faces[k] : typeof pid === 'number' ? faceOfPid(pid) : null)
    }

    function buildTeams(body, chef, pre) {
      const pick = put(body, 'div', 'pad-pre__sizes pad-pre__teams-pick')
      pick.dataset.count = '2'
      const solo = preButton(pick, 'Chacun pour soi', () => pickTeams(false))
      const both = preButton(pick, 'Équipes', () => pickTeams(true))
      teamPic(solo, false)
      teamPic(both, true)
      solo.dataset.aim = 'camps:0'
      both.dataset.aim = 'camps:1'
      // Chez les autres, les deux choix du chef se lisent ; les toucher explique l'étape au lieu de ne rien faire (n° 32).
      if (!chef) for (const b of [solo, both]) { b.setAttribute('aria-disabled', 'true'); b.addEventListener('click', () => tipStep('camps')) }
      const noLine = put(body, 'p', 'pad-pre__hint pad-pre__off')
      const all = put(body, 'div', 'pad-pre__all')
      all.dataset.n = String(pre.camps.order.length)
      const box = put(body, 'div', 'pad-pre__camps pad-pre__teams')
      // NOTE 2026-12 (2.13.3, E2) : plus de « + 2 robots » sous une équipe : l'écran n'en ajoute plus. Comme à l'écran,
      //   la prochaine place d'une équipe se touche chez l'hôte et l'IA vient dans cette équipe (pick bot ['e', équipe]).
      const cols = [0, 1].map((s) => {
        const col = put(box, 'div', 'pad-pre__camp')
        col.dataset.side = String(s)
        col.style.setProperty('--side', campColor(s))
        const head = put(col, 'button', 'pad-pre__camp-head pad-pre__team-go')
        head.type = 'button'
        put(head, 'span', 'pad-pre__team-mark', TEAM_MARKS[s])
        put(head, 'span', 'pad-pre__camp-name', 'Équipe ' + (s + 1))
        const list = put(col, 'div', 'pad-pre__camp-list')
        // Rangée à part des joueurs : ceux-ci se rangent à chaque phase redite, une place vide ne bouge pas sous le doigt.
        const open = chef ? put(col, 'div', 'pad-pre__camp-list pad-pre__camp-open') : null
        const full = put(col, 'p', 'pad-pre__team-full')
        // Toute la colonne se touche (la tête est le bouton qu'un clavier atteint) ; la pastille du chef fait autre chose.
        col.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('[data-move], [data-ia], [data-drop]'))) joinTeam(s) })
        return { col, head, list, open, full }
      })
      function drawOpen(open, s, n) {
        while (open.children.length > n) open.lastChild.remove()
        while (open.children.length < n) {
          const b = put(open, 'button', 'pad-seats__go')
          b.type = 'button'
          b.dataset.ia = ''
          b.dataset.tap = 'add:' + s
          put(b, 'span', 'pad-seats__word', '+ IA')
          b.setAttribute('aria-label', '+ IA dans l’Équipe ' + (s + 1))
          b.addEventListener('click', () => sendPick('bot', ['e', s]))
        }
        showIf(open, n > 0)
      }
      const seats = pre.camps.order.map((pid) => {
        const k = String(pid)
        const me = pid === state.pid
        const name = pre.camps.names[k] || (me ? state.name || 'Toi' : /^b/.test(k) ? botName(k) : 'Joueur')
        const b = el(chef ? 'button' : 'span', 'pad-pre__seat')
        const pic = campFace(b)
        // NOTE 2026-12-25 : l'écran dit « IA » et « Au clavier » ; ici, un prénom d'IA passait pour un ami entré dans le groupe.
        const kind = /^b/.test(k) ? ' (IA)' : /^k/.test(k) ? ' (clavier)' : ''
        put(b, 'span', 'pad-pre__seat-name', name + (me ? ' (toi)' : kind))
        if (me) b.dataset.me = ''
        b.dataset.aim = 'seat:' + k
        if (chef) {
          b.type = 'button'
          b.dataset.move = ''
          b.addEventListener('click', () => movePid(pid))
        }
        return { pid, b, cell: dropOn(b, pid, k, name), pic, name: name + kind }
      })
      /* 2.14.4 (D-487, demande du propriétaire du 2026-12-25 : « on devrait pouvoir ajouter ou enlever des IA ou des joueurs
         si je suis hôte, sans avoir à cliquer sur équipe ») : « − » d'une IA et « × » d'un joueur dans le coin de leur
         pastille, « + IA » à la suite, dans les deux modes. Mêmes gestes que la vue « Joueurs » (dropSeat, drop ['p', pid]) ;
         une personne se confirme, sous les pastilles. */
      function dropOn(b, pid, k, name) {
        const person = typeof pid === 'number'
        if (!chef || (person && !canDrop(pid))) return b
        const cell = el('span', 'pad-pre__cell')
        const x = el('button', 'pad-seats__minus pad-pre__drop', /^b/.test(k) ? '−' : '×')
        x.type = 'button'
        x.dataset.drop = ''
        x.dataset.tap = (person ? 'ask:' : 'drop:') + k
        x.title = 'Retirer ' + name
        x.setAttribute('aria-label', 'Retirer ' + name + (person ? ' du groupe' : ''))
        x.addEventListener('click', () => (person ? askDrop(pid, name) : dropSeat(k === 'l' ? 'l' : /^k/.test(k) ? 'k' : 'ia:' + name)))
        cell.append(b, x)
        return cell
      }
      function askDrop(pid, name) {
        ask.replaceChildren()
        showIf(ask, pid !== null)
        if (pid === null) return
        const row = confirmBox(ask, 'Retirer ' + name + ' ?', 'Retirer', () => { if (sendPick('drop', ['p', pid])) askDrop(null) }, 'groupe.quitter', '', () => askDrop(null))
        row.querySelector('.pad-grp__yes').dataset.tap = 'yes:' + pid
        if (row.scrollIntoView) row.scrollIntoView({ block: 'nearest' })
      }
      // Une seule case, à la suite des joueurs ; créée une fois, pour rester sous le doigt d'une IA à l'autre.
      const go = chef ? el('button', 'pad-seats__go') : null
      if (go) {
        go.type = 'button'
        go.dataset.act = 'libre'
        go.dataset.tap = 'add'
        put(go, 'span', 'pad-seats__word', '+ IA')
        go.setAttribute('aria-label', '+ IA : ajouter une IA')
        go.addEventListener('click', addIa)
      }
      const ask = put(body, 'div', 'pad-pre__drop-ask')
      showIf(ask, false)
      const mine = put(body, 'p', 'pad-pre__camp-me')
      const why = put(body, 'p', 'pad-pre__hint pad-pre__why')
      why.setAttribute('role', 'status')

      return (p) => {
        const c = p.camps
        if (!c || c.teams === undefined) return
        const on = chef ? wanted('teams', c.teams) : c.teams
        setOn(solo, !on)
        setOn(both, on)
        if (chef) both.setAttribute('aria-disabled', c.no && !on ? 'true' : 'false')
        noLine.textContent = c.no || ''
        showIf(noLine, Boolean(c.no))
        // « Équipes » touché, réponse de l'écran en route : personne n'a encore de côté, chacun reste visible où il est.
        const split = on && Object.keys(c.side).length > 0
        showIf(box, split)
        showIf(all, !split)
        const myKey = state.pid === null ? '' : String(state.pid)
        const mySide = myKey && own(c.side, myKey) ? wanted('team', c.side[myKey]) : undefined
        const count = [0, 0]
        for (const seat of seats) {
          const k = String(seat.pid)
          const s = seat.pid === state.pid ? mySide : c.side[k]
          const url = campFaceUrl(c, seat.pid)
          seat.pic.set(url || faceUrl(facePair(0)))
          seat.pic.img.classList.toggle('is-neutral', !url)
          // Ici et non à la construction : une IA qui change de niveau change de Skin et de couleur sans refaire l'étape.
          if (c.colors[k]) seat.b.style.setProperty('--seat', seatColor(c.colors[k]))
          else seat.b.style.removeProperty('--seat')
          if (chef) {
            // Chacun pour soi, il n'y a pas d'autre équipe où passer : la pastille se lit, elle ne se touche pas.
            seat.b.disabled = !split
            if (split) seat.b.setAttribute('aria-label', seat.name + ' : passer dans l’autre équipe')
            else seat.b.removeAttribute('aria-label')
          }
          if (!split) { if (seat.cell.parentNode !== all) all.append(seat.cell); continue }
          if (s === 0 || s === 1) { cols[s].list.append(seat.cell); count[s]++ } else seat.cell.remove()
        }
        const room = Boolean(go && !split && p.canBot)
        if (room) all.append(go)
        else if (go) go.remove()
        all.dataset.n = String(Math.min(8, seats.length + (room ? 1 : 0)))
        cols.forEach((col, s) => {
          const isFull = c.max > 0 && count[s] >= c.max
          const free = mySide !== undefined && mySide !== s && !isFull
          col.col.dataset.full = isFull ? 'on' : ''
          col.head.setAttribute('aria-disabled', free ? 'false' : 'true')
          col.head.setAttribute('aria-label', 'Équipe ' + (s + 1) + ' ' + TEAM_MARKS[s] + (free ? ' : la rejoindre' : ''))
          // 2.14.0 (D-415) : la prochaine place de l'équipe, une seule case tant qu'il y a de la place.
          if (col.open) drawOpen(col.open, s, on && p.canBot && p.free > 0 && count[s] < c.max ? 1 : 0)
          col.full.textContent = isFull && mySide !== s ? 'Complet' : ''
          showIf(col.full, Boolean(col.full.textContent))
        })
        // NOTE 2026-12 (2.13.3, E6) : son équipe se lit dans la colonne (« toi ») ; ne reste écrit que ce que rien d'autre
        //   ne montre : on regarde.
        mine.textContent = !on ? '' : mySide === undefined ? 'Tu regardes' : 'Équipe ' + (mySide + 1) + ' ' + TEAM_MARKS[mySide]
        showIf(mine, Boolean(mine.textContent))
        mine.style.setProperty('--side', mySide === 0 || mySide === 1 ? campColor(mySide) : '')
        // 2.14.0 (D-419) : des équipes inégales se disent (« 1 contre 3 ») sans rien retenir, sur un ton neutre.
        why.textContent = c.why || c.gap || ''
        why.classList.toggle('pad-pre__why', Boolean(c.why))
        showIf(why, Boolean(why.textContent))
      }
    }

    function pickTeams(on) {
      const c = state.pre && state.pre.camps
      if (!c || !isChef() || (on && c.no) || wanted('teams', c.teams) === on) return
      choose('teams', on, on)
    }

    // Rejoindre une équipe (team) : chacun pour lui-même ; l'hôte rejuge le plafond et la place.
    function joinTeam(s) {
      const c = state.pre && state.pre.camps
      const k = state.pid === null ? '' : String(state.pid)
      if (!c || !c.teams || !k || !own(c.side, k)) return
      const now = wanted('team', c.side[k])
      const count = Object.values(c.side).filter((v) => v === s).length
      if (now === s || (c.max > 0 && count >= c.max)) return
      choose('team', s, s)
    }

    // Chef : la place de rang `rank` dans l'ordre de l'hôte passe dans l'autre équipe (move).
    function movePid(pid) {
      const c = state.pre && state.pre.camps
      const rank = c ? c.order.indexOf(pid) : -1
      if (!c || !isChef() || !c.teams || rank < 0) return
      if (sendPick('move', rank)) shake(MIX_BUZZ_MS)
    }

    /* v1.15, perso (PROTOCOL §28.9, §28.12) : le perso de ce téléphone. state.cast vient de data.pre.cast (salon, podium)
       ou de data.cast (manche) ; null hors d'un jeu à `cast`, où rien ne change. Sa paire donne la couleur : le néon de
       rang c, que seatColor, roundColor et paintSeat traduisent comme avant (theme.players, « Couleurs contrastées ») ;
       sans paire, la teinte neutre du thème (SPEC B6 amendé). */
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
    const castName = (v, sep) => state.cast.shapes[castS(state.cast, v)] + sep + state.cast.names[castC(state.cast, v)]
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

    // Qui tient une paire : pseudo de data.pre.names (ou les derniers connus, en manche), « Sur cet écran », prénom du
    // robot (botName) ; un pseudo coupé par fitPre devient « Joueur n » d'après seats (§28.5).
    function castWho(k) {
      if (k === 'l') return 'Sur cet écran'
      if (/^b/.test(k)) return botName(k)
      const names = (state.pre && state.pre.names) || quality.names || {}
      if (names[k]) return names[k]
      const seats = state.pre && state.pre.seats
      return seats && own(seats, k) ? 'Joueur ' + seats[k] : 'un joueur'
    }

    // Image de la paire (§28.4) : formée du slug relu de l'index et de deux entiers bornés par readCast, jamais d'un texte
    // reçu ; '' sans castArt (jeu de créateur, index d'avant) : le carrousel montre alors le jeton nommé à la couleur.
    // Jeu à Skins (§87) : l'image vient de la bibliothèque commune, plus du jeu.
    function castArtUrl(v) {
      if (state.cast && state.cast.skins) return skinUrl(castS(state.cast, v), castC(state.cast, v))
      const off = state.game ? officialOf(state.game.slug) : null
      return off && off.castArt ? '/assets/games/' + off.slug + '/art/avatar-' + (v % CAST_STRIDE) + '-' + Math.floor(v / CAST_STRIDE) + '.png' : ''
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
      // Jeu à Skins : dix vraies couleurs, qu'aucun néon ne nomme ; seatColor et roundColor les rendent telles quelles.
      state.color = c ? (mine === null ? '' : c.skins ? c.colors[castC(c, mine)] : Object.keys(COLOR_NAMES)[castC(c, mine)]) : state.joinColor || state.color
      bandFace()
    }

    /* D-404 (§87.9) : le Skin du compte de ce téléphone, lu dès qu'il est reconnu, jeu à Skins ou non. `pass` : preuve
       signée par le serveur, que le relais échange contre le Skin lu en base ; il ne croit jamais un Skin dit d'ici. */
    const face = { token: '', v: null, pass: '', timer: 0 }
    function faceSync() {
      const me = player.current()
      const token = me ? me.token : ''
      if (face.token === token) return
      clearTimeout(face.timer)
      Object.assign(face, { token, v: null, pass: '' })
      if (!token && state.joined) relayWrite('face', { t: 'fac', k: null }, null)
      facePaint()
      if (token) faceRead()
    }
    // Rend vrai quand la demande vaut d'être refaite (serveur muet, en panne ou trop sollicité), pour waitKey.
    async function faceRead() {
      const token = face.token
      const { status, data } = await player.call('GET', '/players/me/skins', undefined, token)
      if (face.token !== token) return true
      if (status === 200) { faceTake(data); return false }
      // Serveur endormi : redemandé, sans rien dire ; un refus franc (jeton périmé) n'a pas de suite.
      if (!status || status >= 500 || status === 429) {
        clearTimeout(face.timer)
        face.timer = setTimeout(() => { if (face.token === token && !face.pass) faceRead() }, 10000)
        return true
      }
      // D-422 : le Skin du compte d'avant ne reste pas sur la place de celui-ci.
      if (state.joined) relayWrite('face', { t: 'fac', k: null }, null)
      return false
    }
    function faceTake(d) {
      const L = skinLib()
      if (!d || !L) return
      const s = Math.max(0, L.LIST.findIndex((x) => x.id === d.skin))
      face.v = facePair((preInt(d.color, 0, L.COLORS.length - 1) ? d.color : L.LIST[s].ref) * L.STRIDE + s)
      const fresh = typeof d.face === 'string' && d.face !== face.pass
      if (fresh) face.pass = d.face
      if (fresh && state.joined) relayWrite('face', { t: 'fac', k: face.pass }, face.pass)
      facePaint()
      foundSync()
    }
    function facePaint() {
      const url = faceUrl(face.v)
      view.joinFace.hidden = !url
      if (url && view.joinFace.getAttribute('src') !== url) view.joinFace.src = url
      bandFace()
    }
    // Bandeau : la paire prise au jeu, sinon le Skin du compte (le relais, relu en base, passe avant la lecture d'ici).
    function bandFace() {
      const mine = castMine()
      const url = (mine !== null ? castArtUrl(mine) : '') || faceUrl(state.pid === null ? face.v : faceOfPid(state.pid))
      view.whoFace.classList.toggle('is-neutral', !url)
      showFace(url || faceUrl(facePair(0)))
    }

    /*
     * NOTE 2026-12 (2.13.3, demande E44, SPEC §24 U8, PROTOCOL §28.21) : « pour un compte donné on devrait pouvoir modifier
     * celle par défaut dans tous les jeux ». Le Skin du compte (Google ou téléphone) se prend d'office, par un « pick
     * cast » ordinaire : l'hôte arbitre comme pour un choix à la main. Une fois par jeu dans un groupe, jamais par-dessus un choix.
     * NOTE 2026-12 (2.14.0, E52, PROTOCOL §87) : lu avec les Skins possédés (GET /players/me/skins), jeux à Skins
     * seulement ; look = { s: rang, c: couleur }. « players.mascot » (c × 8 + s) DEPRECATED 2026-12.
     */
    // Plus que l'attente d'une réservation (1,5 s, cast-carousel.js) : sans réponse, le choix a été avalé par un débit.
    const MASCOT_AGAIN_MS = 1700
    const MASCOT_TRIES = 8
    // look : Skin du compte ; ready : le serveur l'a dit ; asked : jeton, groupe et jeu de la dernière lecture ; gave : paire
    // demandée d'office ; done : groupes et jeux où c'est réglé (choix fait, Skin reçu, plus rien de libre). own : rangs
    // possédés, le gratuit toujours : tout ce que montre le carrousel (E53, l'achat est sur la page du compte). tints :
    // couleur que le compte a donnée à chaque Skin, par rang (D-463).
    const mascot = { look: null, ready: false, token: '', asked: '', gave: null, at: 0, key: '', tries: 0, done: new Set(), timer: 0, reading: false,
      own: [0], tints: {}, readAt: 0, who: '', swap: false, held: '' }
    const NO_ACCOUNT_SKINS = () => ({ look: null, ready: false, token: '', asked: '', own: [0], tints: {} })
    /* NOTE 2026-12-25 (D-463, SPEC §62, PROTOCOL §87) : « celle choisie doit uniquement changer le skin sélectionné ».
       Chaque Skin se montre et se prend dans sa couleur : celle que le joueur lui a donnée, sinon sa couleur de référence. */
    const skinTint = (s) => (Number.isInteger(mascot.tints[s]) ? mascot.tints[s] : skinLib().LIST[s].ref)
    const isPair = (v) => preInt(v, 0, state.cast.pairs - 1)

    // Réponse du serveur ({ owned, skin, color, colors }) : un Skin retiré depuis de la bibliothèque est passé sous silence.
    function skinsTake(d) {
      const L = skinLib()
      if (!d || !L) return false
      const rank = (id) => L.LIST.findIndex((x) => x.id === id)
      const isColor = (c) => preInt(c, 0, L.COLORS.length - 1)
      if (Array.isArray(d.owned)) mascot.own = [...new Set([0].concat(d.owned.map(rank).filter((s) => s >= 0)))]
      mascot.tints = {}
      for (const [id, c] of Object.entries(d.colors || {})) if (rank(id) >= 0 && isColor(c)) mascot.tints[rank(id)] = c
      if (typeof d.skin === 'string') {
        const s = Math.max(0, rank(d.skin))
        if (isColor(d.color)) mascot.tints[s] = d.color
        // Le Skin gratuit sans couleur : personne n'a rien choisi, rien ne se prend d'office.
        mascot.look = s === 0 && !isColor(d.color) ? null : { s, c: skinTint(s) }
      }
      mascot.ready = true
      return true
    }
    const mascotGame = () => state.code + '|' + (state.game ? state.game.slug : '')

    // Relue à chaque jeu et à chaque compte : elle a pu changer entre-temps sur la page du compte.
    async function mascotRead() {
      const me = player.current()
      if (!me) { Object.assign(mascot, NO_ACCOUNT_SKINS(), { reading: false }); return }
      const asked = me.token + '|' + mascotGame()
      if (!state.cast || !state.cast.skins || mascot.asked === asked) return
      if (mascot.token !== me.token) {
        // NOTE 2026-12-25 (D-422) : Skins et réglages sont ceux du compte. Compte changé avant la partie : la place prend le
        //   Skin du nouveau, même par-dessus celui de l'ancien, qu'elle gardait tout le groupe.
        const id = player.idOf(me.token)
        if (mascot.who && mascot.who !== id) {
          mascot.done.delete(mascotGame())
          Object.assign(mascot, { swap: true, key: '' })
        }
        Object.assign(mascot, NO_ACCOUNT_SKINS(), { token: me.token, who: id })
        keepSend()
      }
      mascot.asked = asked
      mascot.reading = true
      const { status, data } = await player.call('GET', '/players/me/skins', undefined, me.token)
      if (mascot.asked !== asked) return
      mascot.reading = false
      mascot.readAt = Date.now()
      // Serveur muet : relue plus tard, le joueur choisit sans elle.
      if (status !== 200) setTimeout(() => { if (mascot.asked === asked) mascot.asked = '' }, 10000)
      if (status === 200) {
        skinsTake(data)
        if (face.token === me.token) faceTake(data)
        // D-444 : son choix n'a pas encore atteint le serveur ; ce que la base vient de rendre est celui d'avant.
        if (keep.want && keep.who === player.tagOf(me.token)) {
          mascot.look = keep.want
          mascot.tints[keep.want.s] = keep.want.c
        }
      }
      castAfter()
    }

    // Un Skin s'achète et s'équipe sur la page du compte, ailleurs au besoin : relu quand le carrousel s'ouvre.
    const SKINS_STALE_MS = 3000
    function skinsFresh() {
      if (!state.cast || !state.cast.skins || mascot.reading || Date.now() - mascot.readAt < SKINS_STALE_MS) return
      mascot.asked = ''
      mascotRead()
    }

    /* SKIN_LOCKED du relais : le Skin n'est pas à lui, ou il ne le sait pas encore. NOTE 2026-12 (revue I2) : à l'arrivée,
       `pick cast` peut partir avant le `sav` qui prouve le compte ; un Skin que le serveur dit à lui se retente donc
       (mascotGive, 8 essais au plus), sinon qui a payé jouerait en Skin gratuit. */
    function skinRefused(msg) {
      const again = Boolean(msg && (msg.retry === true || (state.cast && Number.isInteger(msg.v) && mascot.own.includes(castS(state.cast, msg.v)))))
      if (castUi.cc) castUi.cc.pickRefused(again ? 'Réessaie' : 'Pas à toi')
      if (!again) { mascot.done.add(mascotGame()); skinsFresh() }
    }

    /* Le relais dit ce que la base sait possédé ({ t: 'skn', own }), aussitôt après un achat sur la page du compte : le Skin
       paraît au carrousel sans recharger, et la sauvegarde se relit (sinon l'écran proposerait au pari l'or d'avant).
       Place sans Skin à ce moment (compte changé au salon, revue M1) : celui du compte se redonne. */
    function onSkins(msg) {
      if (!state.cast || !state.cast.skins || !Array.isArray(msg.own)) return
      const fresh = msg.own.filter((s) => preInt(s, 1, state.cast.shapes.length - 1) && !mascot.own.includes(s))
      if (fresh.length) {
        mascot.own = mascot.own.concat(fresh)
        if (mascot.ready && !inPlay()) pullSave()
        mascot.readAt = 0
        skinsFresh()
      }
      if (castMine() === null && mascot.look) mascot.done.delete(mascotGame())
      castAfter()
    }

    // Paire à prendre : la sienne si elle est libre ; sinon le même Skin dans la première couleur libre (D-463). Au
    // salon, une IA cède la sienne (§28.8) : elle ne bloque pas, mais une couleur vraiment libre passe devant.
    function mascotPair(look) {
      const c = state.cast
      const s = look.s
      const holder = (v) => { const by = castHolder(c, v); return by === castKey() ? null : by }
      const free = (v) => { const by = holder(v); return by === null || (/^b/.test(by) && state.phase === 'lobby') }
      const pair = (k) => k * c.stride + s
      if (free(pair(look.c))) return pair(look.c)
      const left = c.colors.map((_, k) => k).filter((k) => free(pair(k)))
        .sort((a, b) => (holder(pair(a)) !== null) - (holder(pair(b)) !== null) || a - b)
      return left.length ? pair(left[0]) : null
    }

    // Vrai tant qu'elle est en route (castAfter) : la feuille d'une arrivée tardive attend.
    function mascotGive() {
      clearTimeout(mascot.timer)
      const c = state.cast
      const key = mascotGame()
      // Lecture en route : le Skin a pu changer sur la page du compte, l'ancien ne part pas.
      if (!c || !c.skins || mascot.reading || mascot.look === null || mascot.done.has(key) || !canCast()) return false
      if (mascot.key !== key) Object.assign(mascot, { key, tries: 0, gave: null })
      const mine = castMine()
      const auto = c.auto.includes(castKey())
      if (mine !== null && !auto && !mascot.swap) { mascot.done.add(key); return false }
      // Donnée par le SDK au lancement (le serveur dormait) : remplacée au salon seulement, jamais au podium qu'on regarde.
      if ((mine !== null && state.phase !== 'lobby') || (castUi.cc && castUi.cc.busy())) return false
      const v = mascotPair(mascot.look)
      if (!isPair(v) || v === mine) { mascot.done.add(key); mascot.swap = false; return false }
      if (!state.linkUp) return true
      if (v !== mascot.gave || Date.now() - mascot.at >= MASCOT_AGAIN_MS) {
        if (mascot.tries >= MASCOT_TRIES) { mascot.done.add(key); return false }
        // Demandée d'office : un choix de la main resté sans réponse ne doit pas passer pour confirmé par celle-ci (D-444).
        if (sendPick('cast', v)) { keep.hand = null; Object.assign(mascot, { gave: v, at: Date.now(), tries: mascot.tries + 1 }) }
      }
      mascot.timer = setTimeout(castAfter, MASCOT_AGAIN_MS + 50)
      return true
    }

    /*
     * NOTE 2026-12 (2.14.1, D-444, PROTOCOL §87.3) : « quand on choisi un skin dans le jeu avant de jouer, il faut que celui
     * ci soit defini comme skin sur le compte ». Un choix validé à la main, que l'écran confirme, devient le Skin et la
     * couleur du compte, quel qu'il soit (téléphone, Google, nom et mot de passe). Le bouton « Garder partout », sans
     * lequel rien ne s'écrivait, est DEPRECATED 2026-12.
     * hand : choix de la main qui attend l'écran, seul signal admis : une paire donnée d'office (la sienne était prise, ou
     * rien choisi) n'en est pas un et n'écrase jamais le compte. want : ce que le serveur n'a pas encore reçu.
     */
    const KEEP_AGAIN_MS = 3000
    const KEEP_SLOW_MS = 60000
    const KEEP_TRIES = 20
    const keep = { hand: null, want: null, who: '', tries: 0, timer: 0, busy: false }
    const skinDue = store.get('skinDue')
    if (skinDue && preInt(skinDue.s, 0, 63) && preInt(skinDue.c, 0, 9) && typeof skinDue.who === 'string' && skinDue.who) {
      Object.assign(keep, { want: { s: skinDue.s, c: skinDue.c }, who: skinDue.who })
    }

    // same : la paire déjà portée, validée de nouveau ; donnée d'office jusque-là, elle devient un choix.
    function handPick(v, same) {
      const me = player.current()
      mascot.swap = false
      // who vide : le compte de ce téléphone n'est pas encore né (serveur lent) ; le choix l'attend (keepSend).
      keep.hand = state.cast && state.cast.skins ? { v, same, game: mascotGame(), who: me ? player.tagOf(me.token) : '' } : null
      if (same) keepHand()
    }
    function keepHand() {
      const c = state.cast
      const h = keep.hand
      if (!h || !c) return
      if (!c.skins || h.game !== mascotGame()) { keep.hand = null; return }
      const by = castHolder(c, h.v)
      // Un autre l'a eue avant lui : rien n'est choisi.
      if (by !== null && by !== castKey() && !/^b/.test(by)) keep.hand = null
      if (by !== castKey() || (c.auto.includes(by) && !h.same)) return
      clearTimeout(keep.timer)
      Object.assign(keep, { hand: null, want: { s: castS(c, h.v), c: castC(c, h.v) }, who: h.who, tries: 0 })
      // D-463 : la couleur validée devient celle de ce Skin, et de lui seul.
      mascot.tints[keep.want.s] = keep.want.c
      keepSend()
    }
    // Serveur muet, débit ou panne : la partie continue et l'envoi se refait, de plus en plus espacé ; un choix plus récent
    // remplace celui qui attend. Le compte quitté entre-temps n'est pas celui du nouveau venu : rien ne part.
    async function keepSend() {
      const me = player.current()
      const L = skinLib()
      const want = keep.want
      if (!want || keep.busy || !L || !me) return
      if (!keep.who && me.kind === 'device') keep.who = player.tagOf(me.token)
      if (player.tagOf(me.token) !== keep.who) { keep.want = null; store.set('skinDue', null); return }
      // Gardé jusqu'à la réponse : une page rechargée avant elle perdait un choix montré « Choisi ».
      store.set('skinDue', { s: want.s, c: want.c, who: keep.who })
      keep.busy = true
      const { status } = await player.call('PUT', '/players/me/skin', { skin: (L.LIST[want.s] || {}).id, color: want.c }, me.token)
      keep.busy = false
      if (keep.want !== want) { keepSend(); return }
      // 400, 403 (le serveur ne le dit pas à lui), 404 : la réponse ne changera pas.
      if (status !== 200 && ![400, 403, 404].includes(status) && ++keep.tries < KEEP_TRIES) {
        keep.timer = setTimeout(keepSend, Math.min(KEEP_SLOW_MS, KEEP_AGAIN_MS * 2 ** (keep.tries - 1)))
        return
      }
      keep.want = null
      store.set('skinDue', null)
      if (status !== 200) return
      if (mascot.token === me.token) {
        Object.assign(mascot, { look: want, gave: null })
        // Une lecture partie avant l'écriture rendrait l'ancien Skin : elle est refaite.
        if (mascot.reading) { Object.assign(mascot, { asked: '', reading: false }); mascotRead() }
      }
      if (face.token === me.token) { face.v = facePair(want.c * L.STRIDE + want.s); facePaint() }
    }

    // Après l'avant-partie : feuille tenue à jour, fermée quand on ne peut plus choisir ou que l'étape montre le
    // carrousel ; ouverte seule, une fois, pour une arrivée tardive sans perso ; pastille du bandeau.
    function castAfter() {
      const game = state.game ? state.game.slug : ''
      mascotRead()
      const mine = castMine()
      const chosen = mine !== null && state.cast.skins && !state.cast.auto.includes(castKey())
      // NOTE 2026-12-25 (2.14.2, D-463) : même compte à l'ordinateur : la couleur qu'il y donne à un Skin est celle de ce Skin
      //   ici aussi. Celle demandée d'office (la sienne était prise) n'est pas un choix.
      if (chosen && state.pc && mine !== mascot.gave) mascot.tints[castS(state.cast, mine)] = castC(state.cast, mine)
      // Écran rechargé : il a oublié tous les choix, et chaque téléphone croyait avoir déjà donné le sien (mascot.done). Celui
      //   du compte se redonne. SKIN_LOCKED n'en est pas : la place n'avait alors rien obtenu.
      if (chosen) mascot.held = mascotGame()
      else if (mine === null && mascot.held === mascotGame() && canCast()) {
        mascot.held = ''
        if (mascot.done.delete(mascotGame())) Object.assign(mascot, { key: '', asked: '' })
        mascotRead()
      }
      const coming = mascotGive() || mascot.reading
      keepHand()
      if (castUi.cc) castUi.cc.update({})
      if (sheetUi && sheetUi.kind === 'cast') {
        if (!canCast() || castAtStep()) closeSheet()
        else sheetUi.update()
      } else if (castUi.lateFor && castUi.lateFor === game && castMine() === null && canCast() && !castAtStep() && !coming) {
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
      view.castGo.setAttribute('aria-label', v === null ? 'Mon Skin : pas encore choisi' : 'Mon Skin : ' + castName(v, ', '))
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

    // Confirmé par data.pre.names : nom gardé pour le prochain groupe et rejoué à la reconnexion (keepName, absent
    // d'un relay-client.js d'avant : sendJoin lit alors state.name).
    function castRenamed(name) {
      castUi.renameAt = 0
      state.name = name
      store.set('name', name)
      if (state.link && typeof state.link.keepName === 'function') state.link.keepName(name)
      renderTwin()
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
        put(parent, 'p', 'pad-pre__hint', 'Recharge la page pour choisir ton Skin.')
        return () => {}
      }
      const shapes = c.shapes.join('\n')
      if (c.skins) skinsFresh()
      const cc = Carousel.mount(parent, {
        shapes: c.shapes.map((name) => ({ name })),
        stride: c.stride, pairs: c.pairs, skins: c.skins,
        owned: (s) => mascot.own.includes(s),
        prefer: () => (mascot.look ? mascot.look.s : -1),
        // D-463 : couleur propre à ce Skin, montrée au carrousel et proposée d'abord ; sans objet pour un cast d'avant.
        tint: c.skins ? skinTint : undefined,
        colors: c.colors.map((hex, i) => ({ name: c.names[i], hex })),
        name: castMyName(), place: castPlace(), mine: castMine(), can: canCast(), canRename: canRename(),
        taken: (s, k) => {
          const by = state.cast ? castHolder(state.cast, k * state.cast.stride + s) : null
          // NOTE 2026-12 (2.13.2, demande du propriétaire du 2026-12-21) : au salon, un robot (clé b<n>) tient sa paire
          //   dès son arrivée mais la cède à qui la valide (castTake de shell.js) : elle reste libre ici, ni barrée ni
          //   refusée. Au podium et au banc, l'hôte la lui garde : elle s'y montre prise, comme avant.
          if (by !== null && /^b/.test(by) && state.phase === 'lobby') return null
          return by !== null && by !== castKey() ? castWho(by) : null
        },
        img: (s, k) => castArtUrl(k * c.stride + s),
        onLook: castLook,
        onPick: (s, k, v) => {
          const sent = canCast() && (!c.skins || mascot.own.includes(s)) && sendPick('cast', v)
          if (sent) handPick(v, false)
          return sent
        },
        onSame: (v) => handPick(v, true),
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
        // Un autre jeu dans la feuille ouverte (groupe) : autres persos, le carrousel repart de zéro.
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
      view.sheetTitle.textContent = 'Mon Skin'
      // NOTE 2026-12 (2.13.1, MA-monperso) : avant l'étape Persos, la feuille s'ouvrait vide ; elle dit maintenant quand
      // le choix vient, puis monte le carrousel d'elle-même dès qu'il est permis.
      const later = !canCast() && state.phase === 'lobby'
      view.sheetHint.textContent = later
        ? 'Tu le choisis à l’étape Skins'
        : ''
      showIf(view.sheetHint, later)
      setArt(view.sheetArt, '')
      view.sheet.dataset.type = 'cast'
      if (later) {
        sheetUi = { kind: 'cast', update: () => (state.cast && canCast() ? openCast() : undefined) }
      } else {
        const picker = castPicker(view.sheetBody, 'sheet')
        sheetUi = { kind: 'cast', update: () => (state.cast && canCast() ? picker() : closeSheet()) }
      }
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
      const who = put(body, 'div', 'pad-who')
      return (p) => {
        picker()
        fillWho(who, p)
        const c = p.cast
        const seated = Object.keys(p.seats || {})
        const done = c ? seated.filter((pid) => own(c.pick, pid)).length : 0
        // NOTE 2026-12 (2.13, SPEC §28.5) : la règle du perso donné au lancement est dans « ? ». NOTE 2026-12 (2.13.1,
        //   AV-47) : « 0 / 4 » seul ne disait pas ce qu'il comptait ; la phrase entière se lit (« 2 sur 4 ont choisi »).
        const said = done + ' sur ' + seated.length + (done > 1 ? ' ont choisi' : ' a choisi')
        // NOTE 2026-12 (2.13.3, E10) : « 2 / 4 » avec la coche ; la phrase reste pour les lecteurs d'écran.
        wait.textContent = seated.length > 1 ? '✓ ' + done + ' / ' + seated.length : ''
        wait.setAttribute('aria-label', seated.length > 1 ? said : '')
        showIf(wait, seated.length > 1)
      }
    }

    /* NOTE 2026-12 (S95) : à l'étape Persos, chaque joueur a son grade dans ce jeu, une IA son niveau. Données de
       data.pre.profiles (progress, déjà au relais), comme l'écran.
       NOTE 2026-12 (2.13.3, E6, E10) : le nom et « Grade 3 » (ou « IA 3 »), rien d'autre : on est là pour choisir son
       perso. Barre vers le grade suivant, or, victoires et défaites (S95) : DEPRECATED 2026-12 ici, ils sont dans la vue
       des joueurs et au compte. */
    function fillWho(box, p) {
      const rows = Object.keys(p.seats || {}).map((pid) => ({ pid, n: p.seats[pid], name: nameOfPid(p, pid), prof: p.profiles[pid] || null }))
      rows.sort((a, b) => a.n - b.n)
      for (const b of p.bots || []) rows.push({ pid: 'b' + b.n, n: b.n, name: b.name || 'IA', bot: b.level })
      box.replaceChildren(...rows.slice(0, SEATS_MAX).map((r) => {
        const li = el('div', 'pad-who__row')
        li.classList.toggle('is-me', r.pid === String(state.pid))
        li.append(el('span', 'pad-who__name', r.name))
        if (r.bot) { li.append(el('span', 'pad-who__info', 'IA ' + r.bot)); return li }
        if (!r.prof) return li
        const pr = r.prof
        const grade = el('span', 'pad-who__grade', 'Grade ' + (typeof pr.grade === 'number' ? goldText(pr.grade) : pr.grade || '1'))
        li.append(grade)
        return li
      }))
    }


    /* v1.14 (§23.3, backlog n° 16) : pendant la manche, la ligne de l'équipe sous le bandeau : forme et couleur de son
       équipe, et ses coéquipiers d'après data.sides de la phase playing et les derniers pseudos connus (pre.names). */
    function renderTeamLine(phase, data) {
      const side = state.side === 0 || state.side === 1 ? state.side : null
      if (phase === 'playing') {
        const sides = data && data.sides && typeof data.sides === 'object' && !Array.isArray(data.sides) ? data.sides : {}
        state.mates = side === null ? [] : Object.keys(sides).slice(0, CAMP_SEATS_MAX)
          .filter((k) => sides[k] === side && k !== String(state.pid))
          .map((k) => (quality.names || {})[k] || (/^b/.test(k) ? botName(k) : '')).filter(Boolean)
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
    // NOTE 2026-12 (2.13, D-13, capture E4) : un robot se nomme par son prénom (b[3] de data.pre.bots, BOT_NAMES du
    //   noyau), « IA » sans lui ; jamais « Robot ». Prénoms retenus de data.pre, absente en manche (ligne d'équipe).
    function botName(k) {
      const names = state.botNames || {}
      return names[String(k).slice(1)] || 'IA'
    }

    function setPre(pre) {
      const was = state.pre
      state.pre = pre
      // NOTE 2026-12-25 : règles choisies, gardées pour l'aide « ? » en partie (renderHelpRules). Après les pages, l'écran
      //   décrit tous les réglages montrés ; aux autres étapes, seulement les siens, dont les valeurs suivent.
      if (pre && ['persos', 'mises', 'pret'].includes(pre.step) && pre.optDefs.length) state.rules = pre
      else if (pre && state.rules && state.rules.variant === pre.variant) state.rules = Object.assign({}, state.rules, { options: Object.assign({}, state.rules.options, pre.options) })
      else if (pre && pre.optDefs.length) state.rules = pre
      if (pre && Array.isArray(pre.bots) && pre.bots.length) {
        state.botNames = {}
        for (const b of pre.bots) if (b.name) state.botNames[String(b.n)] = b.name
      }
      if (pre && pre.variant && pre.variant !== state.playVariant) {
        state.playVariant = pre.variant
        syncRhythm()
      }
      // 2.13.3 (E17) : partie sans groupe, l'hôte n'est connu que par l'avant-partie.
      if (pre && !group.now) syncCfg()
      const chef = isChef()
      // v1.16 (S7-1) : l'hôte du groupe porte la couronne même sans avant-partie (choix du jeu).
      view.whoCrown.classList.toggle('hidden', !(chef || isLead()))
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
      renderSign()
      // NOTE 2026-12-23 (capture D1 de la passe R2) : une lecture de sauvegarde finie après coup rappelait renderSave et
      //   rouvrait « Ta progression dans ce jeu » à l'étape Stats, où elle écrasait les persos et les réglages ; l'étape
      //   épurée qui la cache (leanBrief, view.saveStepOff) l'emporte.
      view.save.hidden = !saving() || Boolean(view.saveStepOff)
      if (view.save.hidden) return
      // Q1-23 : sans base de données (durable faux), ne rien promettre au-delà du prochain redémarrage du serveur.
      askDurable()
      const me = player.current()
      const line = root.dataset.lean === 'accueil'
      view.save.dataset.line = line ? 'on' : ''
      view.saveGo.hidden = !line
      view.saveTitle.hidden = line
      if (line) return renderAccountRow(me)
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.6) : trois états. Google (inchangé) ; compte du téléphone (« Ce téléphone garde
      //   ton or et tes grades. », la connexion, jamais en manche : la cagnotte se règle avant que le bouton
      //   reparaisse, §61.10) ; invité, seulement quand ce téléphone n'a pas pu avoir de compte (deviceWhy).
      const phone = Boolean(me && me.kind === 'device')
      const guested = !me && Boolean(state.deviceWhy)
      state.savePhone = phone
      view.saveKeep.hidden = quality.durable !== false || guested
      const google = Boolean(player.googleId())
      view.saveOn.hidden = !me
      if (!me) state.eraseAsk = false
      view.saveOff.hidden = Boolean(me && !phone) || (phone && inPlay())
      view.saveGuested.hidden = !guested
      view.saveName.textContent = phone ? 'Gardé sur ce téléphone' : me ? me.name || 'Joueur connecté' : ''
      // En local, config.js ne donne aucun identifiant Google : le seul jeton possible vient de /players/dev.
      view.saveHow.textContent = me && me.kind === 'compte' ? 'Connecté' : google ? 'Connecté avec Google' : 'Connecté pour le développement'
      view.saveHow.hidden = phone
      view.saveLead.textContent = 'Garde ta progression partout'
      // NOTE 2026-12 (2.13.3, E23, PROTOCOL §78.1) : la page du compte en une ligne, son or et son grade à ce jeu, à la
      //   place de « Connecté avec Google », qui n'apprend rien.
      const purse = me ? myProfile() : null
      if (purse && Number.isInteger(purse.gold)) {
        view.saveHow.textContent = goldText(purse.gold) + ' or' + (Number.isInteger(purse.grade) ? ' · Grade ' + purse.grade : '')
        view.saveHow.hidden = false
      }
      view.saveGuest.hidden = true
      view.saveBack.hidden = true
      view.saveGoogle.hidden = !google
      view.saveDev.hidden = google || state.devLogin === 'off'
      view.saveDev.disabled = state.signing
      view.saveErase.hidden = Boolean(state.eraseAsk)
      view.saveConfirm.hidden = !state.eraseAsk
      view.saveEraseYes.disabled = Boolean(state.erasing)
      view.saveMsg.textContent = state.saveMsg
      view.saveMsg.hidden = !state.saveMsg
      foldSave()
      if ((!me || phone) && google && !googleAsked) {
        googleAsked = true
        player.loadGoogle(byGoogle).then((ok) => {
          if (ok && player.renderGoogle(view.saveGoogle)) return
          // NOTE 2026-12 (2.13.2) : « Tu peux jouer en invité. » en fin de phrase DEPRECATED 2026-12 : sans Google, le
          //   téléphone garde lui-même l'or et les grades.
          state.saveMsg = 'Google ne répond pas'
          renderSave()
        })
      }
    }

    // « 120 or · Grade 3 » du compte courant dans ce jeu ; '' tant que l'écran ne l'a pas dit.
    function purseText() {
      const purse = player.current() ? myProfile() : null
      if (!purse || !Number.isInteger(purse.gold)) return ''
      return goldText(purse.gold) + ' or' + (Number.isInteger(purse.grade) ? ' · Grade ' + purse.grade : '')
    }

    // L'Accueil du groupe : la ligne seule ; ce qu'elle remplace est dans la feuille « Compte » (openAccount).
    function renderAccountRow(me) {
      for (const n of [view.saveOn, view.saveOff, view.saveGuested, view.saveKeep, view.saveMsg]) n.hidden = true
      view.saveMsg.textContent = state.saveMsg
      const phone = Boolean(me && me.kind === 'device')
      state.savePhone = phone
      const signed = Boolean(me && !phone)
      const purse = purseText()
      const who = signed ? [me.name || 'Joueur connecté', purse].filter(Boolean).join(' · ')
        : phone ? purse || 'Gardé sur ce téléphone' : state.deviceWhy ? 'Invité : rien n’est gardé' : 'Ta progression'
      // Un message (échec, compte effacé) prend la place du solde : une ligne de plus reprendrait celle d'un joueur.
      const said = state.saveMsg || who
      if (view.saveGoWho.textContent !== said) view.saveGoWho.textContent = said
      view.saveGoDo.textContent = signed ? 'Compte' : 'Se connecter'
    }

    // Avant-partie (data-lean posé) : gestion du compte repliée tant que le joueur ne l'a pas ouverte.
    function foldSave() {
      const fold = Boolean(root.dataset.lean) && !state.saveOpen
      view.saveMore.hidden = !fold
      // Un compte du téléphone ne se déconnecte pas : il n'a que l'effacement (§61.8).
      view.saveOut.hidden = fold || Boolean(state.savePhone)
      if (fold) view.saveErase.hidden = view.saveConfirm.hidden = true
    }

    // quiet : le formulaire dit lui-même l'échec, sous le champ en cause. Rend la réponse, null si une connexion est en cours.
    async function signIn(attempt, quiet) {
      if (state.signing) return null
      state.signing = true
      // 2.13.3 (E46) : au banc, aucune mise n'est engagée : la connexion n'attend plus la fin de la manche des autres.
      const busy = () => inPlay() && seated()
      const late = player.phoneUsed() && busy()
      state.saveMsg = late ? 'Connexion à la fin de la manche.' : 'Connexion…'
      renderSave()
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.10) : la dernière sauvegarde part encore sous le jeton du téléphone avec sa
      //   goldBase (fin de pushChain), et jamais de changement de compte en pleine manche (une mise engagée se règle
      //   d'abord) ; ensuite pullSave relit sous le jeton du compte et redit sav avec le nouvel owner.
      if (player.phoneUsed()) while (busy()) await new Promise((resolve) => setTimeout(resolve, 500))
      await pushChain
      if (player.owes()) await player.flushOutbox()
      const res = await attempt()
      state.signing = false
      // NOTE 2026-12-25 : partie à la fin de la manche, sa feuille est souvent fermée : l'échec se dit alors sur la ligne du compte.
      state.saveMsg = res.ok || (quiet && !late) ? '' : 'Connexion ratée. Réessaie.'
      // Route absente : serveur en production, ou d'avant la v1.7 ; le bouton de développement disparaît.
      if (res.status === 404 && !quiet) {
        state.devLogin = 'off'
        state.saveMsg = 'Connexion indisponible sur ce serveur.'
      }
      if (res.ok) {
        // D-422 : les réglages, comme l'or et les Skins, sont ceux du compte ; ceux du téléphone l'attendent.
        syncCfg()
        // Dit une fois par téléphone : à qui a joué sans compte, son or d'ici paraîtrait perdu.
        if (player.phoneUsed() && store.get('apartTold') !== true) {
          store.set('apartTold', true)
          state.saveMsg = 'Ce que tu as gagné sans te connecter reste sur ce téléphone.'
        }
        state.deviceWhy = ''
        signedAs = signedId()
        pullSave()
        // Connecté en pleine manche : le relais n'a pas pris cette sauvegarde, elle repart à la fin.
        if (busy()) retake()
        // v1.14 (§23.7.3) : un compte neuf sur ce téléphone, ses autres écrans peuvent le retrouver.
        sayWho(true)
      }
      renderSave()
      renderRemote()
      return res
    }

    /* NOTE 2026-12-24 (2.14.0, D-422, PROTOCOL §61.10) : deux comptes sur un téléphone, le connecté et le sien. La place joue
       la manche avec celui dont la sauvegarde est partie (`plays`, gardé avec la place : la page a pu se recharger) ; mise,
       fin de manche et file vont à lui, même quand un autre compte est devenu le bon entre-temps. null : à personne d'ici. */
    let playsToken = ''
    function playsAs() {
      if (state.pc) {
        const g = player.google()
        return g ? player.idOf(g.token) : null
      }
      const kept = store.get('plays')
      if (kept && kept.code === state.code && kept.pid === state.pid) return kept.id
      const me = player.current()
      return me ? player.idOf(me.token) : null
    }
    // Compte changé en manche : l'hôte et le relais le prennent une fois la manche finie, jamais au milieu d'un pari.
    let retakeTimer = 0
    function retake() {
      clearTimeout(retakeTimer)
      retakeTimer = setTimeout(() => (inPlay() && seated() ? retake() : takeOver()), 500)
    }
    // Le compte du moment prend la place : le connecté, sinon celui du téléphone, le même qu'avant la connexion.
    function takeOver() {
      if (inPlay() && seated()) return retake()
      if (!player.google()) forgetWho()
      knowPhone()
      pulledFor = ''
      pullSave()
    }
    // Connexion ou déconnexion faite dans un autre onglet (page du compte), manette restée ouverte derrière.
    const signedId = () => { const g = player.google(); return g ? player.idOf(g.token) : '' }
    let signedAs = signedId()
    function otherTab() {
      const id = signedId()
      if (state.signing || document.hidden || id === signedAs) return
      signedAs = id
      remote.proof = null
      syncCfg()
      if (id) sayWho(true)
      else {
        forgetWho()
        if (saving()) sendSave(null)
      }
      takeOver()
      renderSave()
      renderRemote()
    }

    // DEPRECATED 2026-12 (2.13.2, PROTOCOL §61.6) : « Jouer en invité » au téléphone ; bouton toujours caché (renderSave),
    //   gardé jusqu'à l'accord du propriétaire pour le retirer.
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
    // w (2.13.3, §77.3) : laissez-passer du compte, lu par le relais seul.
    function sendSave(d, o, w) {
      const link = state.link
      if (!link) return
      const kept = d === null ? link.dropSave : link.save
      if (typeof kept === 'function') kept(d, o, w)
      else if (state.linkUp) link.send(o ? { t: 'sav', d, o } : { t: 'sav', d })
    }

    // Jeton refusé (expiré, clé du serveur changée) : oublié, la fiche repropose la connexion. NOTE 2026-11 :
    //   UNKNOWN_PLAYER, le jeton est bon mais la base du serveur a été remise à zéro (PGlite effacé à la mise en veille) :
    //   le joueur n'a rien fait expirer, il lui suffit de se reconnecter.
    function dropPlayer(data, token) {
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.4) : un compte du téléphone se renouvelle sans rien demander (c'est le
      //   téléphone qui est la preuve) ; après une remise à zéro du serveur, le même identifiant recrée un compte à 0.
      const me = player.current()
      // NOTE 2026-12 (2.13.2, §61.6, chasse ch-compte-or D2) : un 401 tardif d'une requête partie sous un jeton qui
      //   n'est plus le courant (celui du téléphone, juste avant la connexion) oubliait le compte Google
      //   neuf. Seul le refus du jeton courant compte.
      if (token && me && me.token !== token) return
      // La preuve de présence était celle de ce compte.
      remote.proof = null
      if (me && me.kind === 'device') return renewPhone(me.token)
      // 2.13.3 (E17) : déconnecté par le serveur, pas par lui : ses réglages l'attendent, pour lui seul.
      if (me && cfg) cfg.hold(player.tagOf(me.token))
      player.forget()
      syncCfg()
      state.saveMsg = data && data.error === 'UNKNOWN_PLAYER' ? 'Reconnecte-toi pour garder ta progression.'
        : 'Connexion expirée : reconnecte-toi.'
      if (saving()) sendSave(null)
      renderSave()
      // NOTE 2026-12 (2.13.3, E4, PROTOCOL §72.1) : le compte du téléphone prend la suite, comme pour qui n'a jamais eu
      //   Google ; avant, invité jusqu'au jeu suivant, et sa partie ne comptait pas.
      signedAs = ''
      takeOver()
    }

    // Jeton du téléphone refusé (401) : un seul renouvellement par minute (un serveur qui refuserait aussi le neuf ne
    // fait pas de boucle) ; réussi, la sauvegarde se relit sous le jeton neuf et repart au relais ; manqué, invité.
    let renewedAt = -Infinity
    async function renewPhone(stale) {
      const again = Date.now() - renewedAt < 60000
      renewedAt = Date.now()
      const res = again ? { ok: false, why: 'fail' } : await player.renewDevice(stale)
      const me = player.current()
      if (res.ok && me && me.token !== stale) {
        pulledFor = ''
        if (saving()) pullSave()
        return renderSave()
      }
      return phoneGuest(res.why || 'fail')
    }

    // §47.6 : pas de compte pour cette partie ; seul un échec se dit (DEVICE_ACCOUNTS=off et stockage refusé, non).
    // NOTE 2026-12 (2.13.3, E4) : serveur lent ou muet à l'arrivée, le téléphone redemande seul son compte, hors manche ; avant,
    //   il restait invité jusqu'au jeu suivant et la partie ne comptait pas.
    const NO_ACCOUNT = 'Compte injoignable : tu joues en invité.'
    let phoneTimer = 0
    let phoneTries = 0
    function phoneAgain() {
      clearTimeout(phoneTimer)
      phoneTimer = setTimeout(() => {
        // deviceWhy : un jeton refusé deux fois en une minute reste en place, et le téléphone restait invité toute la soirée.
        if (!saving() || (player.current() && !state.deviceWhy)) return
        if (inPlay()) return phoneAgain()
        pullSave()
      }, Math.min(120000, 10000 * 2 ** phoneTries++))
    }

    /* NOTE 2026-12-24 (2.14.1, D-436, PROTOCOL §61.6) : « quand un joueur se reconnectait avec le même téléphone, il gardait
       son or et son grade [...] ce n'est pas le cas ». Le relais jette une sauvegarde reçue en pleine manche, et personne ne
       la redisait : qui rescannait pendant une partie restait à 0 or et grade 1 toute la soirée. Et une lecture manquée
       (serveur qui se réveille, débit) n'était redemandée qu'au jeu suivant. savLate : 'bench' (pas de la manche) relit
       dès sa fin ; 'seat' laisse d'abord passer la sauvegarde que l'écran envoie en fin de manche. */
    const LATE_WAIT_MS = 4000
    let savLate = ''
    let readTimer = 0
    let readTries = 0
    function readAgain() {
      clearTimeout(readTimer)
      readTimer = setTimeout(() => {
        if (!saving()) return
        if (inPlay()) return readAgain()
        pullSave()
      }, inPlay() ? 10000 : Math.min(120000, 5000 * 2 ** readTries++))
    }
    function tellLate() {
      const late = savLate
      savLate = ''
      if (!late || !saving()) return
      if (late === 'bench') return pullSave()
      savLate = late
      clearTimeout(readTimer)
      readTimer = setTimeout(() => {
        if (!savLate || inPlay()) return
        savLate = ''
        if (saving()) pullSave()
      }, LATE_WAIT_MS)
    }
    function phoneGuest(why) {
      state.deviceWhy = why
      if (why === 'fail') { state.saveMsg = NO_ACCOUNT; phoneAgain() }
      if (saving()) sendSave(null)
      renderSave()
    }

    /* v1.14 (§23.7.3, ED §2.2) : écran distant. Sans ARCADIAN.SCREENS, ou face à un relais qui ne le connaît pas
       (joined.feat sans 'scr'), rien ne s'affiche et `who` ne part pas. La preuve de présence (10 min) se garde jusqu'à
       1 min avant sa fin ; une preuve refusée (relais redémarré, clé changée) se redemande une seule fois. */
    const REMOTE_KEY = 'arcadian.screens'
    const PROOF_MAX = 120
    const PROOF_MARGIN_MS = 60000
    const remote = { feat: false, off: false, n: 0, proof: null, retried: false, said: false, shown: false, google: false }
    const screensOn = () => Boolean((globalThis.ARCADIAN || {}).SCREENS) && remote.feat && Boolean(state.joined)
    function remoteAllowed() {
      try { return localStorage.getItem(REMOTE_KEY) !== 'off' } catch (err) { return true }
    }
    function setRemoteAllowed(on) {
      try { localStorage.setItem(REMOTE_KEY, on ? 'on' : 'off') } catch (err) { /* navigation privée : le temps de la page */ }
    }
    // Adresse de la porte, tirée de la configuration : jamais le code de la salle.
    const remoteUrl = () => String((globalThis.ARCADIAN || {}).SITE_URL || '').replace(/\/+$/, '') + '/ecran'

    // NOTE 2026-12 (2.13.3, E46, PROTOCOL §84) : la preuve sert d'abord à dire quel compte tient ce téléphone (un compte =
    //   un joueur), les écrans distants ensuite : elle ne dépend plus d'ARCADIAN.SCREENS ni de joined.feat. Une seule
    //   demande à la fois par compte ; une réponse arrivée après un changement de compte se jette.
    let proofAsk = null
    let proofMissedAt = -Infinity
    const proofGood = () => Boolean(remote.proof && remote.proof.exp - Date.now() >= PROOF_MARGIN_MS)
    function getProof(fresh) {
      const me = player.google()
      if (!me) return Promise.resolve(null)
      if (!fresh && proofGood()) return Promise.resolve(remote.proof)
      if (proofAsk && proofAsk.token === me.token) return proofAsk.wait
      const ask = { token: me.token, wait: null }
      proofAsk = ask
      ask.wait = askProof(me).finally(() => { if (proofAsk === ask) proofAsk = null })
      return ask.wait
    }
    async function askProof(me) {
      const { status, data } = await player.presence(me.token)
      const now = player.google()
      if (!now || now.token !== me.token) return null
      if (status === 401) {
        dropPlayer(data, me.token)
        return null
      }
      if (status !== 200 || !data || typeof data.k !== 'string' || !data.k || data.k.length > PROOF_MAX || !Number.isFinite(data.exp)) {
        proofMissedAt = Date.now()
        return null
      }
      remote.proof = { k: data.k, exp: data.exp }
      return remote.proof
    }

    async function sayWho(fresh) {
      if (!state.joined) return
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.5, §61.11) : l'écran distant suit un compte Google, jamais celui du téléphone.
      if (!player.google()) return forgetWho()
      const proof = await getProof(fresh)
      if (!proof || !state.joined || !player.google()) return
      remote.said = true
      // 2.13.3 (E46) : écrans distants refusés, le compte se dit quand même ; `who null` séparerait ce téléphone de sa place.
      const scr = remoteAllowed()
      relayWrite('who', scr ? { t: 'who', k: proof.k } : { t: 'who', k: proof.k, scr: false }, proof.k, scr)
    }

    // Compte oublié par le relais (who null), à la seule déconnexion : écrans de la place fermés et, si le compte tenait
    // une place avec un autre appareil, ce téléphone redevient un joueur à part (E46) ; seulement si on le lui avait dit.
    function forgetWho() {
      remote.proof = null
      if (!remote.said || !state.joined) return
      remote.said = false
      relayWrite('who', { t: 'who', k: null }, null)
    }

    function onWho(msg) {
      if (msg.ok === true) {
        remote.retried = false
        heardWho(msg.wait === true)
      } else if (msg.ok === false && !remote.retried) {
        remote.retried = true
        sayWho(true)
      }
    }

    /* NOTE 2026-12-24 (2.14.0, D-401, PROTOCOL §88) : « juste une façon de reconnaître qui se connecte, autrement juste
       savoir quel téléphone c'est ». Google, nom de compte et mot de passe, ou ce téléphone, reconnu sans rien demander.
       Un même compte que l'ordinateur prend sa place tout seul (E46, §84) : le relais seul en juge, par la preuve de `join`
       ou de `who`, et la manette lit la place qu'on lui rend (`joined`, onJoined). La question « C'est moi l'hôte » et
       « L'ordinateur a un autre compte » sont DEPRECATED 2026-12. */
    const claim = { later: false }
    let joinSign = null
    let sheetSign = null
    let sheetMine = null
    let sheetFound = null
    const byGoogle = (credential) => { connect(() => player.signInGoogle(credential)) }
    const byDev = () => { connect(() => player.signInDev(cleanName(view.name.value) || state.name || 'Joueur')) }

    // Le formulaire commun (sign-in.js), le même que sur l'ordinateur ; ici, il passe par signIn (fin de manche attendue,
    // écritures dues, réglages). Fichier absent (cache d'une page d'avant) : on joue sans, avec ce téléphone.
    function signForm(box, more) {
      if (!globalThis.ArcadianSignIn) return null
      const google = Boolean(player.googleId())
      return globalThis.ArcadianSignIn.mount(box, Object.assign({
        submit: ({ mode, login, password }) => connect(() => player.signInCompte(mode, login, password), true),
        google: google ? (at) => player.loadGoogle(byGoogle).then((ok) => ok && player.renderGoogle(at)) : undefined,
        dev: google ? undefined : byDev,
        out: signOut,
      }, more))
    }

    function renderSign() {
      const me = player.google()
      const next = { account: me ? { name: me.name } : null, busy: state.signing, dev: state.devLogin !== 'off',
        msg: claim.later ? 'Tu rejoins ta place à la fin de la manche.' : state.saveMsg }
      // Seul passage de tout changement de compte : son Skin suit (sans effet si le compte n'a pas changé).
      faceSync()
      if (joinSign) joinSign.update(next)
      if (sheetSign && accountOpen()) sheetSign.update(next)
      if (sheetMine && accountOpen()) sheetMine()
      if (sheetFound && accountOpen()) sheetFound()
      view.accountGo.textContent = me ? 'Connecté : ' + (me.name || 'Joueur') : 'Se connecter'
    }

    // Depuis le menu « ? » et la carte « Ta progression » ; open : les deux champs déjà dépliés.
    function openAccount(open) {
      closeSheet()
      view.sheetTitle.textContent = 'Compte'
      setArt(view.sheetArt, '')
      showIf(view.sheetHint, false)
      view.sheet.dataset.type = 'account'
      const body = view.sheetBody
      drawnHtml.delete(body)
      body.replaceChildren()
      sheetUi = { kind: 'account', phase: state.phase, update: renderSign }
      showIf(view.sheet, true)
      root.dataset.sheet = 'on'
      state.eraseAsk = false
      sheetSign = signForm(body, { primary: true })
      sheetFound = refound ? refound.entry(body) : null
      sheetMine = mineBox(body)
      renderSign()
      if (open && sheetSign && !player.google()) sheetSign.open()
      body.scrollTop = 0
    }

    // Bas de la feuille « Compte » : ce que garde le compte courant, et son effacement (RGPD), que l'Accueil du groupe n'a
    // plus la place de montrer. Jamais en manche : la cagnotte s'y règle encore sur ce compte.
    function mineBox(body) {
      const box = put(body, 'div', 'pad-save__mine')
      const purse = put(box, 'p', 'pad-save__how')
      const keep = put(box, 'p', 'pad-save__how', DURABLE_OFF + '.')
      const erase = put(box, 'button', 'pad-link-btn pad-save__erase', 'Effacer mes sauvegardes')
      const confirm = put(box, 'div', 'pad-save__confirm')
      put(confirm, 'p', 'pad-save__how', 'Tout effacer, dans tous les jeux ? C’est définitif.')
      const yes = put(confirm, 'button', 'btn pad-save__yes', 'Tout effacer')
      const no = put(confirm, 'button', 'pad-link-btn', 'Annuler')
      for (const b of [erase, yes, no]) b.type = 'button'
      const ask = (on) => { state.eraseAsk = on; if (on) state.saveMsg = ''; renderSave() }
      erase.addEventListener('click', () => ask(true))
      no.addEventListener('click', () => ask(false))
      yes.addEventListener('click', () => eraseSaves())
      return () => {
        const me = player.current()
        const free = Boolean(me) && !inPlay()
        purse.textContent = purseText()
        purse.hidden = !purse.textContent
        keep.hidden = !me || quality.durable !== false
        erase.hidden = !free || Boolean(state.eraseAsk)
        confirm.hidden = !free || !state.eraseAsk
        yes.disabled = Boolean(state.erasing)
      }
    }

    // Toute connexion passe ici. Rend la réponse au formulaire, qui dit l'échec sous le bon champ.
    async function connect(attempt, quiet) {
      claim.later = false
      const res = await signIn(attempt, quiet)
      const me = player.google()
      if (!res || !res.ok || !me) return res
      // Dans le groupe, signIn a déjà dit le compte (who) : la place rendue ou heardWho font la suite.
      if (state.joined || root.dataset.screen !== 'join') return res
      // « Jouer » reste au joueur (le plein écran exige son geste) ; une entrée déjà demandée repart avec le compte.
      if (!cleanName(view.name.value)) {
        view.name.value = cleanName(me.name)
        uncall()
      }
      if (state.wanted) {
        clearTimeout(retryTimer)
        sendJoin()
      }
      return res
    }

    // Compte admis par le relais. `later` (`wait` de sa réponse) : ses deux places jouent la même manche, elles se réunissent à la fin.
    function heardWho(later) {
      claim.later = later
      if (later) toast('Tu rejoins ta place à la fin de la manche.')
      renderSign()
    }

    /* 2.14.0 (D-401, §88) : « les téléphones même pas connectés doivent aussi avoir des parties qui se sauvegardent ». Ce
       téléphone a son compte dès le scan, sans attendre un jeu qui garde la progression ; en arrière-plan, « Jouer » ne
       l'attend jamais. Un échec se tait : redemandé à la place rendue, puis au premier jeu (pullSave), qui, lui, le dit. */
    function knowPhone() {
      if (player.google()) return
      const wake = () => player.ensureDevice().then((got) => {
        if (got.ok) faceSync()
        if (got.ok && saving()) renderSave()
      })
      if (state.joined || state.code.length === CODE_LENGTH || player.hasDevice()) return wake()
      // NOTE 2026-12-25 : ouverte sans code, la page n'en tire pas un neuf, mais reprend celui qu'un autre endroit du
      //   navigateur garde encore (§61.6) : sans lui, elle taisait « Ton groupe ».
      if (globalThis.ArcadianDeviceId) globalThis.ArcadianDeviceId.find().then((id) => { if (id && !player.google()) wake() })
    }

    // Les cases du code reviennent quand celui du QR ne sert plus (groupe fermé, code faux).
    function openCode() {
      if (!view.join.dataset.scan) return
      delete view.join.dataset.scan
      view.joinTitle.textContent = word('Group', 'Groupe')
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
      // §61.6 : la carte de l'écran distant reste au seul compte Google.
      const me = player.google()
      const google = Boolean(player.googleId())
      const where = remoteUrl().replace(/^https?:\/\//, '')
      view.remoteText.textContent = !me ? 'Connecte-toi ici, puis ouvre ' + where + ' avec le même compte.'
        : 'Sur l’autre écran, ouvre ' + where + ' avec le compte ' + (me.name || 'Google') + '.'
      showIf(view.remoteGoogle, !me && google)
      if (!me && google && !remote.google) {
        remote.google = true
        player.loadGoogle(byGoogle).then((ok) => { if (ok) player.renderGoogle(view.remoteGoogle) })
      }
      const allowed = remoteAllowed()
      view.remoteAllow.setAttribute('aria-checked', allowed ? 'true' : 'false')
      if (view.remotePic) setOptPic(view.remotePic, 'manette.distants.' + (allowed ? 'oui' : 'non'))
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
      let { status, data } = await player.erase(me.token)
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.8) : compte du téléphone, jeton refusé : renouvelé (même identifiant, même
      //   compte), puis l'effacement repart une fois ; ensuite identifiant et jeton sont oubliés (forgetDevice), et un
      //   neuf ne se tire qu'au prochain jeu qui garde la progression : 0 or, grade 1, 0 XP.
      const phone = me.kind === 'device'
      if (phone && status === 401 && !(data && data.error === 'UNKNOWN_PLAYER')) {
        const again = await player.renewDevice(me.token)
        const now = player.current()
        if (again.ok && now && now.token !== me.token) ({ status, data } = await player.erase(now.token))
      }
      const drop = phone ? player.forgetDevice : player.forget
      state.erasing = false
      state.eraseAsk = false
      // UNKNOWN_PLAYER : la base du serveur ne le connaît déjà plus, il n'y a rien à effacer.
      const gone = (status >= 200 && status < 300) || (status === 401 && data && data.error === 'UNKNOWN_PLAYER')
      if (gone) {
        // 2.13.3 : rien de ce compte ne reste sur ce téléphone, ni jeton ni écriture en attente.
        player.dropOutbox(me.token)
        store.set('plays', null)
        if (cfg) cfg.forget()
        drop()
        if (saving()) sendSave(null)
        // NOTE 2026-12 (2.13.2, chasse ch-compte-or D3 ; D-422) : compte connecté effacé, celui du téléphone, qui dormait,
        //   redevient le compte courant avec son or : la phrase le dit, sinon il paraît sorti de nulle part.
        state.saveMsg = 'Tout est effacé.' + (!phone && player.current() ? ' Celle de ce téléphone reste.' : '')
      } else if (status === 401) {
        drop()
        if (saving()) sendSave(null)
        state.saveMsg = 'Connexion expirée : reconnecte-toi pour effacer.'
      } else {
        state.saveMsg = status === 404 ? 'Effacement impossible ici.'
          : 'Rien n’est effacé. Réessaie.'
      }
      renderSave()
      // NOTE 2026-12-25 (§61.8) : resté dans le groupe, il repart à 0 or et grade 1 ; le compte neuf n'attend plus un autre
      //   jeu, sinon la suite se jouait en invité sans que rien ne le dise.
      if (gone && phone) {
        pulledFor = ''
        phoneAgain()
      }
      // D-422 : le compte connecté parti, celui du téléphone prend la suite tout de suite.
      if (!phone && !player.google()) {
        signedAs = ''
        takeOver()
      }
    }

    /*
     * NOTE 2026-12 (2.13.3, demande E17, SPEC §54, PROTOCOL §70) : réglages de l'hôte, gardés par ce téléphone et avec son
     * compte (Google ou téléphone), jeu par jeu. L'écran seul en connaît le sens ; ici, qui les garde et quand les dire
     * (sdk/net/host-prefs.js). L'étiquette du compte (tagOf) traverse une remise à zéro du serveur, qui redonne pourtant un
     * identifiant neuf ; jamais le prénom : deux comptes de même prénom se mêlaient leurs réglages.
     */
    const cfg = globalThis.ArcadianPrefs ? globalThis.ArcadianPrefs.phone({
      slug: () => (state.joined && state.team === null && state.game ? state.game.slug : ''),
      // 2.13.3 (E46, §84) : la place de l'ordinateur garde ses réglages dans la page de l'écran ; une copie plus vieille,
      //   envoyée d'ici, effacerait ce qu'on vient d'y régler.
      lead: () => !state.pc && (group.now ? isLead() : isChef()),
      tag: () => { const me = player.current(); return me && me.kind !== 'device' ? player.tagOf(me.token) : 'tel' },
      token: async (create) => {
        let me = player.current()
        if (!me && (create || player.hasDevice())) {
          const got = await player.ensureDevice()
          me = player.current()
          if (!me && got.why === 'fail') return undefined
        }
        return me ? me.token : null
      },
      // Jeton du téléphone refusé : renouvelé. Celui de Google : la reconnexion est au joueur (dropPlayer), sa copie reste.
      refused: async (token) => {
        let me = player.current()
        if (me && me.token === token && me.kind === 'device') {
          await player.renewDevice(token)
          me = player.current()
        }
        return me && me.token !== token ? me.token : null
      },
      call: (method, path, body, token) => player.call(method, path, body, token),
      send: (m) => Boolean(state.link && typeof state.link.cfg === 'function' && state.link.cfg(m)),
      later: (fn, ms) => setTimeout(fn, ms),
      cancel: (id) => clearTimeout(id),
    }) : null
    if (cfg && player.lapsed()) cfg.hold(player.tagOf(player.lapsed()))
    // NOTE 2026-12-25 : jeton fini depuis la dernière visite, le compte du téléphone prend la suite ; muet, l'or semblait perdu.
    if (player.lapsed()) state.saveMsg = 'Connexion expirée : reconnecte-toi.'
    const syncCfg = (force) => { if (cfg) cfg.sync(force) }

    async function pullSave() {
      const seq = ++pullSeq
      clearTimeout(readTimer)
      if (!saving()) return
      // NOTE 2026-12 (2.13.2, PROTOCOL §61.6) : création paresseuse du compte du téléphone, au premier jeu qui garde la
      //   progression ; aussi le renouvellement quand il reste moins de 30 jours au jeton.
      let me = player.current()
      if (!me || me.kind === 'device') {
        const gameId = state.game.id
        pulledFor = gameId
        const got = await player.ensureDevice()
        if (seq !== pullSeq || !saving() || state.game.id !== gameId) return
        me = player.current()
        if (!got.ok && !me) {
          // Silence ou serveur en erreur : le prochain joined retente (même règle que la lecture plus bas).
          if (got.why === 'fail' && (!got.status || got.status >= 500)) pulledFor = ''
          return phoneGuest(got.why || 'fail')
        }
        state.deviceWhy = ''
        phoneTries = 0
        if (state.saveMsg === NO_ACCOUNT) state.saveMsg = ''
        renderSave()
      }
      if (!me) return
      const slug = state.game.slug
      pulledFor = state.game.id
      // D-422 : un autre compte que celui qui joue cette manche attend sa fin.
      const id = player.idOf(me.token)
      if (state.joined && inPlay() && seated() && playsAs() !== id) return retake()
      // 2.13.3 (§77.4) : ce que ce téléphone doit encore part avant de relire le compte : la lecture rend le vrai solde.
      if (player.owes()) await player.flushOutbox()
      if (seq !== pullSeq || !saving() || state.game.slug !== slug) return
      const { status, data } = await player.getSave(slug, me.token)
      if (seq !== pullSeq || !saving() || state.game.slug !== slug) return
      // NOTE 2026-11 : seuls le silence (serveur endormi, réseau) et une erreur du serveur se retentent. Un refus (404
      //   d'un jeu non publié, 409, 429) vaut pour ce jeu : redemandé à chaque game, il refaisait la rafale de requêtes
      //   qu'un chef provoque en alternant deux modes.
      if (status === 0 || status >= 500) pulledFor = ''
      if (status === 0 || status >= 500 || status === 429) readAgain()
      if (status === 401) return dropPlayer(data, me.token)
      if (status !== 200) return
      readTries = 0
      if (inPlay()) savLate = seated() ? 'seat' : 'bench'
      // Écrit tel quel : le relais l'accepte au salon, sur le podium et au décompte ; coupé, le prochain joined redemande.
      // owner : 16 chiffres hexadécimaux, sinon rien (serveur d'avant la v1.8, qui ne le rend pas).
      const owner = data && typeof data.owner === 'string' && /^[0-9a-f]{16}$/.test(data.owner) ? data.owner : undefined
      store.set('plays', { code: state.code, pid: state.pid, id })
      playsToken = me.token
      sendSave(saveToSend(data && data.data), owner, data && typeof data.pass === 'string' ? data.pass : undefined)
    }

    // later (2.13.3, §77.4) : rien n'est perdu, l'écriture attend sur ce téléphone et repart seule.
    const SAVE_TEXT = { saving: 'Enregistrement…', ok: 'Enregistré', later: 'Gardé ici, envoyé plus tard',
      fail: 'Ta progression n’a pas pu être enregistrée.' }
    function renderSaveLine() {
      // Q1-23 : « Progression enregistrée » serait une promesse fausse sur un serveur sans base.
      const fragile = state.saveState === 'ok' && quality.durable === false
      // Or au-delà de la borne de l'heure (§77.5) : dit, sinon le solde paraît faux à côté du gain annoncé.
      const due = state.saveState === 'ok' && !fragile && state.saveDue > 0 ? '. ' + goldText(state.saveDue) + ' or en route' : ''
      view.overSave.textContent = fragile ? DURABLE_OFF + '.' : (SAVE_TEXT[state.saveState] || '') + due
      view.overSave.dataset.state = fragile ? 'keep' : state.saveState
      view.overSave.classList.toggle('hidden', !state.saveState)
      view.overRetry.classList.toggle('hidden', !['fail', 'later'].includes(state.saveState) || !quality.lastSave)
    }

    /* NOTE 2026-12 (2.13.3, demande E21, PROTOCOL §77.4) : écriture à clé venue de l'écran. Gardée d'abord (holdMove), elle
       attend l'accusé du relais (kept), qui l'écrit lui-même (w) ; refus, silence ou relais sans banque : ce téléphone
       l'écrit avec la même clé, et la redit tant que le serveur ne l'a pas prise. */
    const KEPT_WAIT_MS = 9000
    const OWED_RETRY_MS = 20000
    const keptWaits = new Map()
    let lastMove = ''
    let owedTimer = 0
    function pushMove(m) {
      const id = playsAs()
      if (!saving() || id === null || !m.d || typeof m.d !== 'object' || Array.isArray(m.d)) return
      player.holdMove(state.game.slug, m, id)
      quality.lastSave = { slug: state.game.slug, n: m.n }
      lastMove = m.n
      Object.assign(state, { saveState: 'saving', saveDue: 0 })
      renderSaveLine()
      clearTimeout(keptWaits.get(m.n))
      if (m.w) keptWaits.set(m.n, setTimeout(() => writeOwed(m.n), KEPT_WAIT_MS))
      else writeOwed(m.n)
    }
    function onKept(m) {
      if (typeof m.n !== 'string') return
      clearTimeout(keptWaits.get(m.n))
      keptWaits.delete(m.n)
      if (m.ok !== true) return writeOwed(m.n)
      player.settleMove(m.n, m.gold)
      if (m.n !== lastMove) return
      Object.assign(state, { saveState: 'ok', saveDue: Number.isInteger(m.due) ? m.due : 0 })
      renderSaveLine()
    }
    async function writeOwed(n) {
      keptWaits.delete(n)
      let res = await player.flushOutbox()
      // Arrivée pendant le passage d'une autre : un second passage la prend.
      if (n && res.status < 300 && player.holdsMove(n)) res = await player.flushOutbox()
      if (n && n === lastMove && state.saveState !== 'ok') {
        const held = player.holdsMove(n)
        Object.assign(state, { saveState: held ? 'later' : 'ok', saveDue: !held && res.data && Number.isInteger(res.data.due) ? res.data.due : 0 })
        renderSaveLine()
      }
      if (res.status === 401) dropPlayer(res.data, res.token)
      armOwed()
    }
    function armOwed() {
      clearTimeout(owedTimer)
      owedTimer = player.owes() ? setTimeout(() => writeOwed(lastMove), OWED_RETRY_MS) : 0
    }

    // NOTE 2026-11 (lot final) : le second essai d'un PUT, parti 2 s après l'échec du premier, pouvait passer après celui
    // d'une sauvegarde plus récente (fin de manche suivie du débit de la revanche, renvoi d'une sauvegarde due) et la
    // recouvrir au serveur par l'ancienne. Les PUT partent donc l'un après l'autre, et chaque essai vérifie juste avant
    // de partir qu'aucune sauvegarde plus récente du même jeu n'est arrivée ; sinon il est abandonné, elle seule compte
    // (chaque sauvegarde est entière). Un autre jeu garde ses essais : sa sauvegarde n'est pas celle-ci.
    async function pushSave(d) {
      const id = playsAs()
      const token = id === null ? '' : player.tokenOf(id)
      if (!saving() || !token || !d || typeof d !== 'object' || Array.isArray(d)) return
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
          const { status, data } = await player.putSave(slug, d, token)
          if (status >= 200 && status < 300) return done('ok')
          if (status === 401) { dropPlayer(data, token); break }
        }
        done('fail')
      } finally {
        release()
      }
    }

    // NOTE 2026-12 (2.13, PROTOCOL §23.7.11 n° 8 et §36.7) : résumé du groupe envoyé par l'hôte après chaque manche
    //   comptée ; un joueur connecté à Google l'enregistre sur son compte (page du compte, « Groupes » et « Parties »). Rien ne se
    //   dit en cas d'échec : la manche suivante redira le même groupe (même room, même startedAt), la dernière gagne.
    // NOTE 2026-12 (2.13.3, E23, PROTOCOL §78.2) : la partie qui vient de finir part avec le groupe (`last`), pour « Mes
    //   parties » du compte : exactement ce que « Ton bilan » vient de montrer ici. Rien sans score reçu : un téléphone
    //   du banc n'a pas joué, et la partie d'avant ne lui serait pas comptée deux fois.
    function lastRound() {
      const r = state.result
      const row = myEndRow()
      if (!r || !row || state.phase !== 'over') return undefined
      const { ranking, win } = state.end
      const b = r.bilan && !r.bilan.guest ? r.bilan : null
      const out = { players: ranking.length }
      // NOTE 2026-12-25 (D-457, D-459) : place et issue de data.end. won nul : ni gagné ni perdu (coopération, égalité en
      //   tête) ; en équipes, la place d'un seul ne dit rien, l'issue de l'équipe suffit.
      if (win.coop) out.won = null
      else if (row.side !== null) out.won = win.tie ? null : row.place === 1
      else {
        out.place = row.place
        if (row.place === 1 && win.tie) out.won = null
      }
      // Égalité entre équipes : la place 1 la distingue d'une coopération, où won est nul aussi (§78.2).
      if (row.side !== null && !win.coop && win.tie) out.place = 1
      if (r.vd !== undefined) out.vd = r.vd
      if (b && b.gold !== null) out.gold = b.gold
      if (b && b.xp !== null) out.xp = b.xp
      if (b && b.grade && b.grade.every((g) => g <= 10)) out.grade = b.grade
      // Son Skin : la page du compte le montre à côté de la partie (§78.3). Codage des Skins seulement (§87).
      const look = castMine()
      if (state.cast && state.cast.skins && look !== null) out.look = look
      return out
    }

    async function pushSession(m) {
      // NOTE 2026-12-25 (D-422) : au compte qui a joué, comme l'or ; le compte du moment en recevait la partie et le groupe.
      //   Déconnecté en pleine manche, son jeton n'est plus rangé ici : celui de la manche sert encore à cette écriture.
      const id = playsAs()
      const token = id === null ? '' : player.tokenOf(id) || (player.idOf(playsToken) === id ? playsToken : '')
      if (!token || !m || typeof m !== 'object' || m.room !== state.code) return
      const body = { room: m.room, startedAt: m.startedAt, rounds: m.rounds, games: m.games, place: m.place, points: m.points, board: m.board, me: m.me, last: lastRound() }
      for (let tries = 0; tries < 2; tries++) {
        if (tries) await new Promise((resolve) => setTimeout(resolve, SAVE_RETRY_MS))
        const { status, data } = await player.putSession(body, token)
        if (status >= 200 && status < 300) return
        if (status === 401) return dropPlayer(data, token)
        if (status >= 400 && status < 500) return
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
      if (!placeHeld() || document.visibilityState !== 'visible') return
      // NOTE 2026-12 (2.14.0, D-403, §89.3) : le refus de retry ne retenait rien, hello repartait toutes les 31 s. Il compte
      //   désormais : sur la même box fermée, les essais s'espacent.
      const d = state.direct
      if (d && !d.isOpen && !inPlay() && typeof d.retry === 'function' && d.retry('timer') !== true) return
      helloDirect()
    }

    // NOTE 2026-12 (§14.2 pas 7, §14.2 bis D2) : signal du réseau ou du relais ; why vaut 1 réseau changé, 2 retour au
    // premier plan ou pageshow, 3 relais revenu. Canal ouvert, l'écran est prié de réparer la connexion (hint), en
    // toutes phases : avant, ce canal n'était jamais renégocié, et un téléphone passé de la 4G au Wi-Fi de l'écran
    // restait « par Internet » jusqu'au rechargement. Canal fermé : relance aussitôt hors manche ; pendant une manche,
    // un canal déjà ouvert une fois est repris (reviveDirect, 2.13.3, §79.4), et le signal reste noté (netMoved) pour la
    // première phase hors manche si la reprise échoue. Relais coupé : rien,
    // son retour (directCut) redit le signal 3.
    function netSignal(why) {
      const d = state.direct
      if (!d || !placeHeld()) return
      // Hors manche, ce signal remplace celui qu'une manche avait noté.
      if (!inPlay()) state.netMoved = false
      // Un direct-link.js de la 2.8.0 n'a pas hint : canal ouvert, rien, comme avant. hint faux : le canal vient de tomber.
      if (d.isOpen && (typeof d.hint !== 'function' || d.hint(why) || d.isOpen)) return
      if (inPlay()) { state.netMoved = true; reviveDirect() } else retryDirect('signal', why)
    }

    // 2.13.3 (E25, PROTOCOL §79.4) : canal perdu en pleine manche, rouvert sans attendre le podium. Le module refuse si
    // cette page n'en a jamais ouvert ; le relais et l'écran refusent aussi, sans rien casser : la manche va par le relais.
    function reviveDirect() {
      const d = state.direct
      if (d && !d.isOpen && inPlay() && placeHeld() && !document.hidden && typeof d.revive === 'function') d.revive()
    }

    // Chute d'un canal ouvert (onState) : hors manche, hello redit à +1 s, +3 s et +10 s (DIRECT_REOPEN_MS) ; pendant
    // une manche, reprise (DIRECT_REVIVE_MS), et le signal reste noté pour la première phase hors manche (netMoved).
    // Une tentative en cours saute son tour : le module redit lui-même hello après un échec.
    function channelLost() {
      stopReopen()
      if (inPlay()) {
        state.netMoved = true
        reopenTimers = DIRECT_REVIVE_MS.map((ms) => setTimeout(reviveDirect, ms))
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
      if ((root.dataset.direct || '') !== mode) {
        if (mode) root.dataset.direct = view.dot.dataset.direct = mode
        else { delete root.dataset.direct; delete view.dot.dataset.direct }
      }
      // NOTE 2026-12 (2.13.3, E25, PROTOCOL §79.5) : chaque écho de la sonde (toutes les 2 s) refaisait ces lignes en
      //   pleine manche, où elles sont cachées : six écritures du DOM et deux tris pour rien, sur le fil des doigts.
      if (inPlay()) {
        for (const line of [view.waitNet, view.briefNet]) if (!line.hidden) line.hidden = true
        return
      }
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
          : cellular ? 'En 4G : rejoins le Wi-Fi de l’écran' : 'Rejoins le Wi-Fi de l’écran'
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
        // 2.13.3 (E25, §82.2) : d'abord les trois nombres qui comptent. L'accusé dit l'arrivée du geste à l'écran ; l'attente
        //   du pas et l'image (une et demie à 60 par seconde, 25 ms) s'y ajoutent, le retard propre de l'écran jamais.
        text = ['Latence ' + (lag ? Math.round(lag.p50 + 25) + ' ms' : '–'), pace.ips ? pace.ips + ' images/s' : '', text].filter(Boolean).join(' · ')
        if (lag) text += ' · geste-pas ' + ms(lag.p50) + ' (95 % : ' + ms(lag.p95) + ', ' + lag.n + ' mesures)'
        // perf/manette.md §6 n° 6 : images lentes de la dernière manche, relevées sur ce téléphone (slowFrames).
        if (slow.n) text += ' · ' + slow.n + (slow.n > 1 ? ' images lentes' : ' image lente') + ' (pire ' + ms(slow.max) + ')'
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

    // État de Local Network Access, même lecture que l'écran (§14.6), utile sur Chrome Android. Lu seulement : là où WebRTC
    // y est soumis, l'invite vient d'elle-même au premier essai de lien, juste après « Rejoindre ». Inconnu : null.
    // NOTE 2026-12 (2.14.0, D-403, §89.2) : lue sans &net=1 aussi, une fois, et suivie : l'autorisation donnée relance le
    //   lien aussitôt, au lieu d'attendre la minuterie. « local-network » d'abord : c'est elle que WebRTC demande, et depuis
    //   Chrome 145 l'ancien nom est un réglage à part, qui pouvait rester « prompt » après un accord.
    async function readLna() {
      let found = null
      for (const name of ['local-network', 'local-network-access']) {
        try {
          const st = await navigator.permissions.query({ name })
          found = st.state
          st.onchange = () => {
            const before = lnaState
            lnaState = st.state
            if (st.state === 'granted' && before !== 'granted') netSignal(1)
            renderDirect()
          }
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
      // v1.16 (S7) : dans un groupe, la vue « Joueurs » vit aussi sur l'attente du choix du jeu et en manche.
      // 2.13.3 (E19) : la feuille de la croix aussi, et sur la page Rejoindre tant qu'on n'en change pas.
      if (screen !== 'brief' && !(sheetUi && sheetUi.kind === 'players' && inGroup() && screen !== 'join' && screen !== 'fail')
        && !((exitOpen() || inviteOpen() || accountOpen()) && (state.joined || !moved))) closeSheet()
      root.dataset.screen = screen
      if (moved) resetScroll()
      renderSocial()
      pollGroups()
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
      // NOTE 2026-12 (2.13.1, AV-32, S15) : au tour par tour pur, les légendes restent toute la manche : on revient aux
      //   commandes à chaque tour, et quatre lettres seules (A à D) ne disent plus rien à son tour. En temps réel et en
      //   mixte, elles s'effacent comme avant, pour rendre la place au pouce.
      if (info && info.mode === 'turns') return
      const turns = Boolean(info && info.mode === 'mixed')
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
      // D-458 : le but du mode, envoyé par l'écran avec le décompte ; sans lui, celui de la fiche du jeu.
      const info = state.game && state.game.info
      view.countAim.textContent = phase === 'countdown' ? preText(data && data.aim, AIM_TEXT_MAX) || (info ? info.aim : '') : ''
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
    // opts.forget : la salle n'existe plus, son code est effacé (le prénom reste proposé) pour viser un autre groupe
    // (§12.6, règles 1 et 6). opts.calm : fin normale, pas une panne.
    function showFail(title, text, opts) {
      const again = Boolean(opts && opts.again)
      state.failAgain = again
      view.failTitle.textContent = title
      view.failText.textContent = text
      view.failGo.disabled = false
      // v1.16 (S7) : la fin d'un groupe mène à la liste des groupes ouverts (écran Rejoindre sans code).
      view.failGo.textContent = again ? 'Rejoindre à nouveau' : opts && opts.list ? word('groups', 'Voir les groupes')
        : 'Rejoindre un groupe'
      showIf(view.failText, Boolean(text))
      // Un groupe fermé normalement n'est pas une panne : le titre n'est pas rouge (controller.css).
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
    // NOTE 2026-12 (2.13, capture E4 t390) : un message du jeu reçu à la fin (« TU ES UN REVENANT ») se posait au milieu
    //   de la fiche « Tu termines », sur la place et l'or. En phase over, la fiche et « Ton bilan » disent la fin : le
    //   message n'est plus montré, et celui encore affiché s'efface au passage en over (applyPhase).
    function onTell(raw, artKey) {
      if (typeof raw !== 'string' || !raw) return
      if (state.phase === 'over') return
      const text = raw.slice(0, TELL_MAX)
      const seen = state.tellsSeen || (state.tellsSeen = new Set())
      const first = !seen.has(text)
      seen.add(text)
      const off = state.game ? officialOf(state.game.slug) : null
      const named = typeof artKey === 'string' && artKey.length <= 48 && ART_KEY.test(artKey)
      const key = !off ? '' : named ? (own(off.art, artKey) ? artKey : '') : tellItem(text, Object.keys(off.art))
      showTell(text, first ? TELL_FIRST_MS : 0, { first, art: key ? off.art[key] : '', malus: isMalusArt(off, key) })
      if (first) shake(TELL_FIRST_BUZZ_MS)
    }

    /* NOTE 2026-12 (2.12.1, audit de clarté 32) : l'objet se cherchait comme un bout de texte : « UN PETARD DE MOINS »
       et « PORTEE REDUITE » montraient l'icône du bonus (item:petard, item:portee), « GOBE-PETARD » celle du pétard.
       Le nom se cherche désormais en mots entiers (le tiret colle les mots), le plus long d'abord ; un message qui dit
       une perte (MOINS, REDUIT, -1) prend l'objet moins-<id> s'il existe, et sinon aucune icône plutôt qu'un bonus. */
    const TELL_LOSS = /(^|\s)(MOINS|REDUITE?S?|-\s?\d*)(\s|$)/
    // NOTE 2026-12 (2.13, G1) : un message garde ses accents (« PÉTARD ») ; ils sont retirés ici seulement, pour que
    // le nom de l'objet et TELL_LOSS se lisent comme avant.
    function tellItem(raw, keys) {
      const text = String(raw).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Œ/g, 'OE').replace(/Æ/g, 'AE')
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

    // F31 : l'image d'un message est-elle celle d'un malus de la légende (howto.items, kind 'malus') ? Une légende
    // absente ou un objet inconnu : non, le cadre reste celui du joueur.
    function isMalusArt(off, key) {
      if (!off || !key || !off.items) return false
      const v = state.game && state.game.info && state.game.info.variant
      const legend = off.items[v && v.id] || off.items.base
      return Array.isArray(legend) && legend.some((e) => e && e.art === key && e.kind === 'malus')
    }

    function showTell(text, ms, opts) {
      if (text == null || text === '') return
      view.tellText.textContent = String(text).slice(0, TELL_MAX)
      // NOTE 2026-12 (2.13.1, S6, F31) : le message d'un malus ramassé se cadre de rouge, jamais à la couleur du joueur.
      if (opts && opts.malus) view.tell.dataset.kind = 'malus'
      else delete view.tell.dataset.kind
      setArt(view.tellArt, opts && opts.art ? opts.art : '')
      view.tell.classList.toggle('is-first', Boolean(opts && opts.first))
      view.tell.classList.add('is-on')
      clearTimeout(tellTimer)
      tellTimer = setTimeout(() => view.tell.classList.remove('is-on'), ms || TELL_MS)
    }

    function hideTell() {
      clearTimeout(tellTimer)
      view.tell.classList.remove('is-on')
    }

    // En foule, l'hôte n'écrit à aucune manette en particulier : la ligne de l'équipe se lit, par sa couleur, dans le
    // classement diffusé avec la phase « over » (v1.9 : couleur du thème quand le jeu a les siennes).
    function teamRow() {
      const ranking = state.phaseData && Array.isArray(state.phaseData.ranking) ? state.phaseData.ranking : []
      const mine = [state.color, seatColor(state.color)]
      return ranking.find((row) => row && mine.includes(String(row.color).toLowerCase())) || null
    }

    // data.stage vient de l'hôte (§11.2) : bornée, et annoncée seulement quand le niveau change, car l'hôte la redonne
    // à chaque annonce de phase (pause, reprise, tour, manette revenue).
    function readStage(data) {
      const stage = data && data.stage
      if (!stage || typeof stage !== 'object') return null
      const n = Number(stage.n)
      const total = Number(stage.total)
      const ok = Number.isInteger(total) && total >= 2 && total <= STAGES_MAX && Number.isInteger(n) && n >= 1 && n <= total
      if (!ok) return null
      // NOTE 2026-12 (2.13, a.stageInfo, A.md n° 36) : nom, nouveauté et image du niveau, revérifiés ici comme à l'hôte
      // (bornes STAGE_INFO du noyau, filtre G1 qui garde les accents) ; sans noyau, le niveau seul, comme avant.
      const out = { n, total }
      const kernel = globalThis.ArcadianKernel
      const clean = kernel && (typeof kernel.cleanWords === 'function' ? kernel.cleanWords
        : typeof kernel.cleanText === 'function' ? kernel.cleanText : null)
      const lim = (kernel && kernel.STAGE_INFO) || { TITLE: 24, NEWS: 32 }
      // word (2.13.3, E15, §66.5) : le mot du niveau dans ce mode (« Salle »), « Niveau » sans lui.
      for (const [k, max] of [['title', lim.TITLE], ['news', lim.NEWS], ['word', 16]]) {
        if (!clean || typeof stage[k] !== 'string') continue
        const text = String(clean(stage[k].slice(0, max * 4))).trim().slice(0, max).trim()
        if (text) out[k] = text
      }
      if (typeof stage.art === 'string' && stage.art.length <= 64 && ART_KEY.test(stage.art)) out.art = stage.art
      return out
    }

    function showStage(stage) {
      if (!stage || stage.n === state.stage) return
      state.stage = stage.n
      state.stageWord = stage.word || ''
      view.stageN.textContent = (stage.word || 'Niveau').toUpperCase() + ' ' + stage.n + ' / ' + stage.total
      view.stageTitle.textContent = stage.title || ''
      showIf(view.stageTitle, !!stage.title)
      view.stageNews.textContent = stage.news ? 'Nouveau : ' + stage.news : ''
      showIf(view.stageNews, !!stage.news)
      const off = stage.art && state.game ? officialOf(state.game.slug) : null
      setArt(view.stageArt, off && own(off.art, stage.art) ? off.art[stage.art] : '')
      view.stage.dataset.rich = stage.title || stage.news ? '1' : ''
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

    /* NOTE 2026-12-25 (D-461, PROTOCOL §94) : fin de partie, data.end : places, vainqueurs, cagnotte, étape atteinte, bâtis
       par l'écran depuis le résultat du noyau. La manette ne classe rien et n'écrit aucune phrase de victoire, d'égalité ni
       de cagnotte : elle vérifie ces champs (n'importe quelle page peut ouvrir une salle) et les rend à endWords. */
    const FACE_MAX = 999
    function readEnd(data) {
      const raw = data && data.end && typeof data.end === 'object' ? data.end : null
      if (!raw || !Array.isArray(raw.ranking) || !raw.win || typeof raw.win !== 'object') return null
      const id = (v) => (Number.isInteger(v) || (typeof v === 'string' && v && v.length <= 24) ? v : null)
      const side = (v) => (v === 0 || v === 1 ? v : null)
      const gold = (v) => (preInt(v, -PRE_NUM_MAX, PRE_NUM_MAX) ? v : 0)
      const ranking = raw.ranking.slice(0, SEATS_MAX)
        .filter((x) => x && typeof x === 'object' && id(x.id) !== null && preInt(x.place, 1, SEATS_MAX))
        .map((x) => ({ id: x.id, name: preText(x.name, NAME_MAX) || 'Joueur', place: x.place, tie: x.tie === true, side: side(x.side), bot: x.bot === true, face: preInt(x.face, 0, FACE_MAX) ? x.face : null }))
      if (!ranking.length) return null
      const { win, pot, stage } = raw
      const end = { ranking, win: { seats: (Array.isArray(win.seats) ? win.seats.slice(0, SEATS_MAX) : []).filter((v) => id(v) !== null), side: side(win.side), tie: win.tie === true, coop: win.coop === true }, pot: null, stage: null }
      if (pot && typeof pot === 'object' && Array.isArray(pot.rows)) {
        end.pot = { total: Math.max(0, gold(pot.total)), cancelled: pot.cancelled === true,
          rows: pot.rows.slice(0, SEATS_MAX).filter((x) => x && id(x.id) !== null).map((x) => ({ id: x.id, part: Math.max(0, gold(x.part)), net: gold(x.net) })) }
      }
      if (stage && typeof stage === 'object' && preInt(stage.of, 1, STAGES_MAX) && preInt(stage.at, 0, stage.of)) {
        end.stage = { word: preText(stage.word, 16) || 'Niveau', at: stage.at, of: stage.of, done: stage.done === true, record: stage.record === true,
          // Mêmes champs que l'écran : trial (épreuve), from (départ choisi), known (record à battre) font la phrase du dessous.
          trial: stage.trial === true, from: preInt(stage.from, 1, stage.of) ? stage.from : 1, known: preInt(stage.known, 1, stage.of + 1) ? stage.known : 0 }
      }
      return end
    }

    // Ma ligne du classement : l'id d'une place tenue au téléphone est son pid du relais ; en foule, celle de l'équipe.
    function myEndRow() {
      const end = state.end
      if (!end) return null
      if (state.team == null) return end.ranking.find((x) => String(x.id) === String(state.pid)) || null
      const team = teamRow()
      const name = team ? preText(team.name, NAME_MAX) : ''
      return (name && end.ranking.find((x) => x.name === name)) || null
    }

    // Phrases de fin du noyau ; null sans data.end ou avec un noyau d'avant gardé en cache (« Fin de la partie »).
    function endSaid() {
      const kernel = globalThis.ArcadianKernel
      if (!state.end || !kernel || typeof kernel.endWords !== 'function') return null
      const mine = myEndRow()
      const said = kernel.endWords(state.end, mine ? mine.id : null)
      return said && typeof said === 'object' && said.me && said.title ? said : null
    }

    /* v1.9, podium d'un jeu habillé (décision 2) : avec une progression lue dans data.pre (or et grade du compte pour ce
       jeu), l'avatar de la place (art avatar:<n>), l'or et ce que la partie a rapporté ou coûté depuis le salon, le
       grade et l'XP. */
    function renderOverMe() {
      const prof = state.theme ? myProfile() : null
      showIf(view.overMe, Boolean(prof))
      if (!prof) return
      const i = Object.keys(COLOR_NAMES).indexOf(state.color)
      // v1.15, perso (§28.12) : l'image de son perso, dans sa couleur, pas l'avatar du rang de couleur.
      const mine = castMine()
      setArt(view.overAvatar, mine !== null ? castArtUrl(mine) : (!state.cast && i >= 0 ? artUrl('avatar:' + i) : '') || faceUrl(faceOfPid(state.pid)))
      const delta = Number.isInteger(state.goldBefore) ? prof.gold - state.goldBefore : 0
      view.overGold.replaceChildren(view.overCoin, 'Ton or : ' + goldText(prof.gold))
      if (delta) {
        view.overDelta.textContent = signedText(delta)
        view.overDelta.dataset.sign = delta > 0 ? 'up' : 'down'
        view.overGold.append(' ', view.overDelta)
      }
      // NOTE 2026-12 (2.13.1, S32) : la barre dit ce qui manque ; un grade en mots (hôte d'avant) garde sa ligne.
      const numeric = typeof prof.grade === 'number' && prof.grade >= 1
      view.overGrade.textContent = numeric ? '' : prof.grade || ''
      showIf(view.overGrade, !numeric && Boolean(prof.grade))
      view.overGradeBar.set(numeric ? prof.grade : 0, prof.xp, prof.next, state.pre && state.pre.grades ? state.pre.grades.max : 0)
    }

    /* NOTE 2026-12 (2.13.1, S31, V19, s31-interfaces §5) : sort de ce joueur à la fin, comme la carte du BILAN de l'écran :
       fete (1er), content (place dans la première moitié, ou tous ex aequo), decu (autres), triste (dernière place). En
       coopération, fete au bout ou au record, sinon content : on n'y perd pas (D-459). '' sans place (aperçu, hôte d'avant). */
    function myFate() {
      const row = myEndRow()
      if (!row) return ''
      const { ranking, win, stage } = state.end
      if (win.coop) return state.record || (stage && stage.done) ? 'fete' : 'content'
      const last = Math.max(...ranking.map((x) => x.place))
      if (row.place === 1) return last === 1 && ranking.length > 1 ? 'content' : 'fete'
      if (row.place === last) return 'triste'
      return row.place <= ranking.length / 2 ? 'content' : 'decu'
    }

    // Le perso en grand : image joie- ou triste- du jeu (clés joie:, triste:, rendues par make-shots), sinon son avatar,
    // sinon un pion à la couleur du joueur (repli du SDK, B6). Une image absente retombe sur la suivante sans trou.
    function renderHero() {
      const fate = state.phase === 'over' && state.played ? myFate() : ''
      showIf(view.overHero, Boolean(fate))
      view.overHero.dataset.fate = fate
      if (!fate) return
      const mood = fate === 'fete' || fate === 'content' ? 'joie' : 'triste'
      const mine = state.cast ? castMine() : null
      const off = state.game ? officialOf(state.game.slug) : null
      const i = Object.keys(COLOR_NAMES).indexOf(state.color)
      const list = []
      if (mine !== null && state.cast.skins) list.push(skinUrl(castS(state.cast, mine), castC(state.cast, mine), mood), castArtUrl(mine))
      else if (mine !== null && off && off.castArt) list.push('/assets/games/' + off.slug + '/art/' + mood + '-' + castS(state.cast, mine) + '-' + castC(state.cast, mine) + '.png', castArtUrl(mine))
      if (i >= 0) list.push(artUrl(mood + ':' + i), artUrl('avatar:' + i))
      // D-404 : jeu sans Skins ni dessins à lui : celui du compte, avant le pion de couleur.
      const base = faceOfPid(state.pid)
      list.push(faceUrl(base, mood), faceUrl(base))
      const urls = list.filter(Boolean)
      const img = view.overHeroArt
      const key = urls.join('|')
      if (img.dataset.key !== key) {
        img.dataset.key = key
        let at = 0
        const next = () => {
          if (at >= urls.length) { showIf(img, false); view.overHero.dataset.pawn = 'on'; return }
          img.src = urls[at++]
        }
        img.onload = () => { showIf(img, true); delete view.overHero.dataset.pawn }
        img.onerror = next
        showIf(img, false)
        view.overHero.dataset.pawn = urls.length ? '' : 'on'
        next()
      }
      // Le pion prend la couleur de la place (--me, posée par paintSeat).
      view.overHero.setAttribute('aria-label', { fete: 'Ton Skin fait la fête', content: 'Ton Skin est content', decu: 'Ton Skin est déçu', triste: 'Ton Skin est triste' }[fate])
      view.overHero.setAttribute('role', 'img')
    }

    /* NOTE 2026-12-25 (D-461) : la phrase du noyau pour moi en grand (« Tu gagnes », « Égalité avec Tom », « Salle 7 sur 18 »),
       ma place dessous, la cagnotte ; au-dessus de tout, qui a gagné quand ce n'est pas moi (D-473). La phrase qui n'est que la place
       ne s'écrit pas deux fois. Équipes : la phrase suffit, la place d'un seul n'y dit rien ; coopération : aucune place. */
    function renderOver() {
      const row = myEndRow()
      const said = endSaid()
      const coop = Boolean(state.end && state.end.win.coop)
      const mine = said ? said.me.title || said.title : 'Fin de la partie'
      const place = said && !coop && row && row.side === null && preInt(said.me.place, 1, SEATS_MAX) ? said.me.place : 0
      const suffix = place === 1 ? 'er' : 'e'
      const title = place && mine === place + suffix ? '' : mine
      view.overOutcome.textContent = title
      view.overOutcome.classList.toggle('hidden', !title)
      view.overRecord.classList.toggle('hidden', !state.record)
      const label = said && said.title !== mine && !(row && row.place === 1) ? said.title : ''
      view.overLabel.textContent = label
      // Les Skins des gagnants que je ne suis pas ; jamais en coopération, où tout le monde finit ensemble.
      const firsts = !said || coop ? [] : state.end.ranking.filter((x) => x.place === 1)
      const faces = label ? firsts.filter((x) => x !== row && x.face !== null) : []
      view.overWinFaces.replaceChildren(...faces.map((x) => {
        const img = el('img', 'pad-over__face')
        Object.assign(img, { alt: '', decoding: 'async', onerror: () => img.remove(), src: faceUrl(x.face, 'joie') })
        return img
      }))
      view.overWin.classList.toggle('hidden', !label)
      // Une phrase à fêter : je gagne, seul ou avec mon équipe. À égalité, on n'a pas gagné (D-430).
      const won = Boolean(row && row.place === 1 && !coop && !state.end.win.tie && state.end.ranking.length > 1)
      view.over.dataset.end = won ? 'gagne' : label ? 'autre' : ''
      view.overRank.textContent = ''
      if (place) view.overRank.append(String(place), el('small', '', suffix))
      view.overRank.classList.toggle('hidden', !place)
      view.overPot.textContent = said ? said.pot || '' : ''
      showIf(view.overPot, Boolean(view.overPot.textContent))
      // Le score d'un petit jeu qui se gagne aux points ; l'écran dit « pas de points » pour les autres (SPEC §65).
      const team = state.team != null ? teamRow() : null
      const result = state.result || (team && coop ? { score: Number(team.score) } : null)
      const scored = Boolean(result && Number.isFinite(result.score) && result.points !== false)
      // §16.4 : le titre se montre aussi en coopération et sans rang, car tout le monde en reçoit un.
      const award = result && typeof result.award === 'string' ? result.award : ''
      view.overAward.textContent = ''
      // NOTE 2026-12 (audit manette 19) : casse ordinaire, la feuille met les capitales hors d'un jeu habillé.
      if (award) view.overAward.append(award)
      view.overAward.classList.toggle('hidden', !award)
      // NOTE 2026-12 (audit manette 18) : pluriel dès deux points, négatifs compris (« −3 points »), vrai signe moins.
      view.overScore.textContent = scored ? (coop ? (team ? 'Part de ton équipe : ' : 'Ta part : ') : '') + String(result.score).replace('-', '−') + (Math.abs(result.score) >= 2 ? ' points' : ' point') : ''
      view.overScore.classList.toggle('hidden', !scored)
      renderOverMe()
      renderHero()
      renderSaveLine()
      view.overNext.classList.toggle('hidden', !state.bench)
      // Ligne « Ensuite » (§15.5) pour qui reste assis, quand l'hôte envoie la fiche (groupe neuf).
      const then = state.game && state.game.info && !state.bench
      // NOTE 2026-12 (2.13.3, E6) : l'hôte a ses trois boutons sous les yeux, il ne lit plus leur liste ; les autres savent
      //   seulement qui choisit.
      view.overThen.textContent = !then ? 'Regarde l’écran'
        : isChef() ? BRIEF_TEXT.nextMe : state.pre && state.pre.chef !== null ? BRIEF_TEXT.nextChef : BRIEF_TEXT.next
      showIf(view.overThen, Boolean(view.overThen.textContent))
      renderRecap()
    }

    /* ---------- « Ton bilan » (v1.16, SPEC §26, PROTOCOL §30.3, §30.4 ; lot S2-bilan) ---------- */

    // el de la page n'a qu'un texte ; ici, des enfants (texte ou nœud, null ignoré).
    function recapEl(tag, cls, ...kids) {
      const node = el(tag, cls)
      for (const k of kids) if (k !== null && k !== undefined) node.append(k)
      return node
    }

    // Ligne abrégée venue de l'hôte, qu'on ne connaît pas : entiers bornés, textes repassés par le filtre des titres.
    // NOTE 2026-12-25 (D-461) : ni cagnotte, ni mise, ni « Ton équipe a gagné » ici, endWords les a déjà dites (renderOver).
    const RECAP_WHY = { butin: 'pièces', partie: 'gain de la partie' }
    function readRecap(b) {
      if (!b || typeof b !== 'object') return null
      const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)
      const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>&"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
      const titles = (Array.isArray(b.t) ? b.t : []).slice(0, 4)
        .map((t) => (Array.isArray(t) ? [cleanAward(t[0]), text(t[1], 48)] : null)).filter((t) => t && t[0])
      const out = { titles, notes: (Array.isArray(b.n) ? b.n : []).slice(0, 2).map((t) => cleanAward(t, RECAP_NOTE_CHARS)).filter(Boolean), guest: b.guest === true }
      out.gold = int(b.g, -999999, 999999)
      // 2.14.2 : la part du pari dans cet or, que ni le titre ni la phrase de cagnotte ne chiffrent pour ce joueur.
      out.bet = int(b.p, -999999, 999999) || 0
      out.from = typeof b.f === 'string' ? b.f : ''
      out.xp = int(b.x, -99999, 99999)
      // 2.14.0 (D-417, PROTOCOL §93.4) : la raison du chiffre d'XP en équipes, écrite par le noyau.
      out.why = text(b.w, 40)
      // NOTE 2026-12 (S108) : pièces d'or ramassées derrière les caisses (b.c, ou b.coins), créditées au compte.
      out.coins = int(b.c, 0, 9999) || int(b.coins, 0, 9999) || 0
      out.grade = Array.isArray(b.gr) && b.gr.length === 2 && b.gr.every((g) => int(g, 1, 9999) !== null) ? b.gr.slice() : null
      // 2.13.3 (PROTOCOL §77.9) : [XP avant, seuil avant, XP après, seuil après] ; absent d'un écran d'avant.
      out.bar = Array.isArray(b.b) && b.b.length === 4 && b.b.every((n) => int(n, -PRE_NUM_MAX, PRE_NUM_MAX) !== null) ? b.b.slice() : null
      return out
    }

    /*
     * NOTE 2026-12 (2.13.3, E21, V30) : la barre part de l'XP d'avant et suit le grade, comme au BILAN de l'écran : pleine
     * puis repartie de zéro à une montée, vide puis repartie du haut à une descente. Le bilan se redessine à chaque phase :
     * l'animation reprend où elle en était, elle ne rejoue pas. La largeur posée reste la finale.
     */
    const BAR_MS = 1200
    function moveBar(fill, b) {
      if (!fill || typeof fill.animate !== 'function') return
      if (globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (!b.barAt) b.barAt = Date.now()
      const done = Date.now() - b.barAt
      if (done >= BAR_MS) return
      const from = Math.floor(100 * Math.max(0, Math.min(1, b.bar[0] / Math.max(1, b.bar[1])))) + '%'
      const to = fill.style.width
      const way = Math.sign(b.grade[1] - b.grade[0])
      const wrap = way > 0 ? ['100%', '0%'] : ['0%', '100%']
      const move = fill.animate(way === 0 ? [{ width: from }, { width: to }]
        : [{ width: from, offset: 0 }, { width: wrap[0], offset: 0.5 }, { width: wrap[1], offset: 0.5 }, { width: to, offset: 1 }],
      { duration: BAR_MS, easing: 'linear' })
      if (move) move.currentTime = done
    }

    // Mon vote : celui que l'hôte a confirmé, ou celui que je viens d'envoyer tant que sa réponse n'est pas venue.
    function recapVoted() {
      const list = state.pre && Array.isArray(state.pre.rematch) ? state.pre.rematch : []
      // S21 (§45.5) : pendant la reprise, le bouton garde l'état choisi au lieu de se défaire au bout de PICK_WANT_MS.
      if (heldRematch) return Boolean(heldRematch.v)
      if (state.rematchAt && Date.now() - state.rematchAt < PICK_WANT_MS) return Boolean(state.rematchMine)
      return list.includes(String(state.pid))
    }

    function renderRecap() {
      const b = state.result && state.result.bilan
      const over = state.phase === 'over'
      showIf(view.overRecap, Boolean(b))
      view.overRecap.textContent = ''
      if (b) {
        // Le titre et l'or passent dans la carte : l'ancien bloc ne redit pas la même chose.
        showIf(view.overMe, false)
        if (b.titles.length) view.overAward.classList.add('hidden')
        for (const [t, d] of b.titles) view.overRecap.append(recapEl('p', 'pad-recap__title', recapEl('strong', '', t), d ? recapEl('span', '', d) : null))
        // NOTE 2026-12 (2.13.2, PROTOCOL §61.7) : « Connecte-toi avec Google pour garder ton or et ton grade. » DEPRECATED
        //   2026-12 : un téléphone n'est plus invité que s'il n'a pas pu avoir de compte (stockage refusé, serveur).
        if (b.guest) view.overRecap.append(recapEl('p', 'pad-recap__guest', 'Invité : rien n’est gardé'))
        if (b.gold !== null) {
          const why = b.bet ? (b.bet === b.gold ? 'au pari' : 'dont pari ' + signedText(b.bet)) : own(RECAP_WHY, b.from) ? RECAP_WHY[b.from] : ''
          // NOTE 2026-12 (2.13.1, S32) : la pièce dessinée devant le gain d'or.
          const line = recapEl('p', 'pad-recap__gold' + (b.gold > 0 ? ' is-up' : b.gold < 0 ? ' is-down' : ''))
          coinIcon(line, b.gold ? 'is-bump' : '')
          line.append(recapEl('strong', '', (b.gold ? '' : '+') + signedText(b.gold) + ' or'))
          if (why) line.append(recapEl('small', '', why))
          view.overRecap.append(line)
        }
        if (b.coins > 0) {
          const line = recapEl('p', 'pad-recap__gold pad-recap__coins is-up')
          coinIcon(line, '')
          line.append(recapEl('strong', '', 'Pièces : +' + goldText(b.coins)))
          view.overRecap.append(line)
        }
        if (b.xp !== null) view.overRecap.append(recapEl('p', 'pad-recap__xp' + (b.xp > 0 ? ' is-up' : b.xp < 0 ? ' is-down' : ''), (b.xp ? '' : '+') + signedText(b.xp) + ' XP'))
        if (b.why) view.overRecap.append(recapEl('p', 'pad-recap__guest', b.why))
        if (b.grade) {
          const [g0, g1] = b.grade
          view.overRecap.append(recapEl('p', 'pad-recap__grade' + (g1 > g0 ? ' is-up' : g1 < g0 ? ' is-down' : ''),
            g1 === g0 ? 'Grade ' + g1 : 'Grade ' + g0 + ' → ' + g1))
          // NOTE 2026-12 (2.13.1, S32) : la barre vers le grade suivant, d'après le profil que redit l'écran.
          const prof = myProfile()
          const max = state.pre && state.pre.grades ? state.pre.grades.max : 0
          // NOTE 2026-12 (2.13.3, E21) : l'XP d'arrivée vient du bilan lui-même : le profil redit par l'écran pouvait dater
          //   d'avant la partie, et la barre tombait à zéro quand le grade venait de changer.
          if (b.bar) {
            const line = gradeBar(view.overRecap, 'pad-recap__gradebar')
            line.set(g1, b.bar[2], b.bar[3], max)
            moveBar(line.box.querySelector('.ar-grade__fill'), b)
          } else if (prof && typeof prof.grade === 'number') gradeBar(view.overRecap, 'pad-recap__gradebar').set(g1, prof.grade === g1 ? prof.xp : 0, prof.grade === g1 ? prof.next : 0, max)
          if (g1 > g0 && !state.gradeBuzzed) { state.gradeBuzzed = true; shake(120) }
        }
        if (b.notes.length) view.overRecap.append(recapEl('ul', 'pad-recap__notes', ...b.notes.map((n) => recapEl('li', '', n))))
        // NOTE 2026-12-25 (2.14.2, SPEC §63) : à la demande. Ouvert tout seul, il cachait le gagnant et le classement sur
        //   l'ordinateur du joueur, et le téléphone n'avait rien pour le fermer. La carte reste ici jusqu'au « affiché » (late).
        const there = pan.on('bilan')
        if (there) view.overRecap.replaceChildren(PAN.note(document))
        if (over && pan.pc) {
          const go = recapEl('button', 'btn btn--ghost pad-recap__pc', there ? PAN.WORDS.close : 'Voir sur mon ordinateur')
          go.type = 'button'
          go.addEventListener('click', () => {
            if (pan.on('bilan')) pan.close('bilan')
            else pan.open('bilan', '', { late: true, show: renderRecap, shut: renderRecap })
            renderRecap()
          })
          view.overRecap.append(go)
        }
      }
      // Revanche : pendant le ralenti et le BILAN, pas encore ; au podium, pour tout joueur de la manche.
      const podium = over && state.pre && !state.pre.recap && !(state.pre.replay) && state.played
      showIf(view.overRematch, Boolean(podium && !isChef()))
      const on = recapVoted()
      view.overRematch.setAttribute('aria-pressed', String(on))
      keepLead(view.overRematch, on ? 'Revanche demandée' : 'Revanche !')
      // NOTE 2026-12 (2.13.1, S36, Y23) : « Changer de mode » quitte le podium (DEPRECATED 2026-12), l'étape Mode du menu
      //   du groupe le fait.
      // NOTE 2026-12 (2.13.2, VAGUE-2 §22, PROTOCOL §59.3) : « Modifier les options » y revient, à l'hôte seul, au
      //   podium ouvert (jamais pendant le BILAN ni le ralenti) ; overChef le cache déjà hors du podium de l'hôte.
      // NOTE 2026-12-22 (chasse4 rf-petits-jeux D2, PROTOCOL §59.3) : caché quand l'écran dit remode faux (jeu sans rien à
      //   régler) ; un écran d'avant n'envoie rien, le bouton reste.
      showIf(view.overRemode, Boolean(over && state.pre && !state.pre.recap && !state.pre.replay && state.pre.remode !== false && isChef()))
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
      // Jeu sans rythme connu (deckRhythm) : le premier tour reçu met B en bas à droite ; sa fin ne le remet pas en haut.
      if (tour) syncRhythm()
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
      // NOTE 2026-12 (perso, §28.12) : dans un jeu à cast, sans perso, aucune couleur : la teinte neutre du thème ;
      //   avec un perso, le nom de sa couleur tel que l'écran le montre.
      const neutral = Boolean(state.cast) && !state.color
      if (!state.color && !neutral) return
      const playing = inPlay() && seated()
      root.style.setProperty('--me', neutral ? (state.theme ? state.theme.colors.muted : 'var(--muted)')
        : playing ? roundColor(state.phaseData) : seatColor(state.color))
      const named = state.cast ? (neutral ? '' : state.cast.names[castC(state.cast, castMine())])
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

    /* NOTE 2026-12-25 (D-474, SPEC B6) : « quel est le chiffre au-dessus des joueurs ? je comprends pas » : plus aucun
       numéro de place, ni au bandeau, ni à l'attente, ni dans une liste. Deux pseudos identiques : l'écran nomme le second
       « LUDO 2 » (tellTwins de shell.js) et le dit par data.pre.names, gardés en manche (quality.names). Le relais, lui,
       ne connaît que LUDO : le nom de l'écran ne remplace le sien que s'il en est bien le numéroté, sinon un pseudo changé
       à l'instant reviendrait en arrière. state.name reste le pseudo écrit par le joueur, seul renvoyé au relais. */
    function twinName(name, pid) {
      const said = quality.names && own(quality.names, String(pid)) ? String(quality.names[pid]) : ''
      const C = globalThis.CastCarousel
      return said && C && C.isTwin && C.isTwin(said, name) ? said : name
    }
    function renderTwin() {
      const inTeam = state.team != null
      const name = inTeam ? state.name : twinName(state.name, state.pid)
      view.whoName.textContent = name
      view.waitName.textContent = inTeam ? name + ' · Équipe ' + (Number(state.team) + 1) : name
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
      if (view.sensPic) setOptPic(view.sensPic, 'manette.sensibilite.' + (quality.sens < SENS.DEF ? 'courte' : quality.sens > SENS.DEF ? 'longue' : 'moyenne'))
      for (const b of view.textSizes) {
        const on = Number(b.dataset.size) === quality.text
        b.classList.toggle('is-on', on)
        b.setAttribute('aria-pressed', String(on))
      }
    }

    // §90.6 : qui regarde n'a pas de jeu à lui (state.game) ; son aide lit celui de la salle.
    const helpGame = () => (quality.watching === 'on' ? quality.game : state.game)
    // Q1-18 (REFERENTIEL 62) : but, légende et astuces se rouvrent à tout moment ; sans jeu choisi, les réglages seuls.
    function openHelp() {
      dropAway()
      const game = helpGame()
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
      const stick = Boolean(shape && shape.dir) && (state.deckStyle ? state.deckStyle !== 'keys' : shape.dir === 'stick')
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
      renderHelpPanels()
      renderSettings()
      renderRemote()
      root.dataset.help = 'on'
      if (aideAt === 'pause') openHow(false)
      aideAt = 'help'
      // Sans jeu choisi, l'aide n'a que les réglages de ce téléphone : rien à montrer ailleurs.
      helpBrief(Boolean(game) && pan.open('aide', '', { show: helpBrief, shut: closeHelp }))
      try { view.helpClose.focus({ preventScroll: true }) } catch (err) { /* navigateur ancien */ }
    }

    // Légende des objets : icône et nom tel que le jeu l'écrit (MECHE RAPIDE pour item:meche-rapide), comme la pause de
    // l'écran (renderPauseHow de shell.js) ; les vingt objets de Boom Royal tiennent en deux colonnes.
    function renderHelpItems() {
      const game = helpGame()
      const off = game ? officialOf(game.slug) : null
      const v = game && game.info && game.info.variant
      const legend = off && off.items ? off.items[v && v.id] || off.items.base : null
      if (legend && legend.length) return renderHelpLegend(off, legend)
      // DEPRECATED 2026-12 (v1.16, PROTOCOL §35.5) : nom tiré de l'identifiant, sans effet, pour un jeu sans légende.
      const keys = off ? Object.keys(off.art).filter((k) => k.startsWith('item:')).slice(0, HELP_ITEMS_MAX) : []
      view.helpItems.textContent = ''
      for (const k of keys) {
        const li = put(view.helpItems, 'li', 'pad-help__item')
        const img = put(li, 'img', 'pad-help__item-art')
        img.alt = ''
        helpPic(img, off.art[k])
        put(li, 'span', 'pad-help__item-name', k.slice(5).replace(/-/g, ' ').toUpperCase())
      }
      view.helpItemsTitle.hidden = view.helpItems.hidden = !keys.length
    }

    /* v1.16 (SPEC §31, PROTOCOL §35.5) : légende déclarée (howto.items), groupée par sorte comme la pause de l'écran,
       chaque ligne image, nom et effet. NOTE 2026-12 (2.13) : « MOINS PORTEE » ou « DECRET » ne disaient pas ce qu'ils
       font (étude 11, C7). */
    // NOTE 2026-12 (2.13.1, S6, SPEC F31) : le groupe des malus se nomme « Malus, à éviter » et se cerne de rouge
    //   (data-kind, controller.css), comme dans la pause de l'écran : un malus ne se confond jamais avec un bonus.
    // NOTE 2026-12-25 (D-466) : « Spéciaux », le mot du propriétaire ; « Sorts » DEPRECATED 2026-12.
    const HELP_KINDS = [['bonus', 'Bonus'], ['malus', 'Malus, à éviter'], ['sort', 'Spéciaux'], ['tresor', 'Trésors'], ['sol', 'Sols']]
    // Image d'une ligne de l'aide : sa place reste tenue sans cadre pendant les reprises, puis le nom suffit (§71.4).
    function helpPic(img, url) {
      img.onload = () => { img.style.visibility = '' }
      img.onerror = () => { img.style.visibility = 'hidden'; imageAgain(img, url, () => { img.hidden = true }) }
      img.src = url
    }
    function renderHelpLegend(off, legend) {
      view.helpItems.textContent = ''
      const list = legend.slice(0, HELP_ITEMS_MAX)
      for (const [kind, title] of HELP_KINDS) {
        const rows = list.filter((e) => e.kind === kind)
        if (!rows.length) continue
        put(view.helpItems, 'li', 'pad-help__item-group', title).dataset.kind = kind
        for (const e of rows) {
          const li = put(view.helpItems, 'li', 'pad-help__item pad-help__item--legend')
          li.dataset.kind = kind
          if (own(off.art, e.art)) {
            const img = put(li, 'img', 'pad-help__item-art')
            img.alt = ''
            helpPic(img, off.art[e.art])
          }
          const text = put(li, 'span', 'pad-help__item-text')
          put(text, 'span', 'pad-help__item-name', e.name)
          put(text, 'span', 'pad-help__item-says', e.says)
        }
      }
      view.helpItemsTitle.hidden = view.helpItems.hidden = !list.length
    }

    // Une ligne par réglage du mode joué : « Poussée pour tous : Oui. Marche contre un pétard : il file. » Valeur en mots
    // (optText, cases cochées jointes par « + »), puis ce qu'elle change (hintFor), sinon l'aide du réglage.
    // NOTE 2026-12-25 : en partie et au podium, les règles gardées de l'avant-partie (state.rules, setPre) : data.pre n'y
    //   est plus, et la liste disparaissait au moment où l'on veut la relire.
    function renderHelpRules() {
      const pre = state.phase === 'lobby' ? state.pre : state.rules
      const lines = []
      if (pre && Array.isArray(pre.optDefs)) {
        const size = pre.terrain && pre.terrain.size
        for (const group of shownDefs(pre)) {
          for (const def of group.defs) {
            const v = pre.options[def.key]
            if (v === undefined) continue
            // Les deux axes du terrain perdent leurs mots en route (fitPre) : la taille en une ligne, jamais un rang de cran.
            if (size && def.key === size.h) continue
            if (size && def.key === size.w) { lines.push('Taille : ' + size.cols + ' × ' + size.rows + ' cases'); continue }
            // Un `set` dit ce que fait chaque case cochée ; son aide (« Coche ce que… ») s'adresse au chef, pas ici.
            const lit = def.type === 'set' ? levelsOf(def, v) : null
            const said = lit
              ? def.choices.filter((c, i) => lit[i] && hintFor(def, c.v, pre))
                .map((c) => caseText(def, c) + ' : ' + hintFor(def, c.v, pre)).join(' ; ')
              : hintFor(def, v, pre) || def.hint || ''
            lines.push(def.label + ' : ' + optText(def, v) + (said ? '. ' + said : ''))
          }
        }
      }
      if (lines.length && pre.more > 0) lines.push('Et ' + pre.more + (pre.more > 1 ? ' autres réglages' : ' autre réglage'))
      fillList(view.helpRules, lines)
      view.helpRulesTitle.hidden = !lines.length
    }

    function closeHelp() {
      delete root.dataset.help
      if (aideAt !== 'help') return
      aideAt = ''
      pan.close('aide')
      helpBrief(false)
    }
    // Qui tient le panneau `aide` de l'ordinateur : « ? » ('help') ou « Comment jouer » de la pause ('pause').
    let aideAt = ''
    let howBrief = false
    function helpBrief(brief) {
      if (brief) view.help.dataset.pan = 'on'
      else delete view.help.dataset.pan
      noteAfter(view.helpTitle, brief)
    }
    function openHow(open) {
      view.pause.dataset.how = open ? 'on' : ''
      view.pauseHow.setAttribute('aria-expanded', String(open))
      const draw = (brief) => {
        howBrief = brief
        if (pauseShown()) renderPause()
      }
      if (open) {
        aideAt = 'pause'
        howBrief = pan.open('aide', '', { show: draw, shut: () => openHow(false) })
      } else if (aideAt === 'pause') {
        aideAt = ''
        pan.close('aide')
      }
      draw(open && howBrief)
    }
    function renderHelpPanels() {
      const game = helpGame()
      const off = game ? officialOf(game.slug) : null
      const v = game && game.info && game.info.variant
      const list = off && PAN ? PAN.panelsOf(off, v && v.id) : []
      view.helpPanels.replaceChildren()
      for (const p of list) {
        const b = put(view.helpPanels, 'button', 'btn pad-help__panel', p.title)
        b.type = 'button'
        b.addEventListener('click', () => openGamePanel(p))
      }
      view.helpPanels.hidden = !list.length
    }

    /* NOTE 2026-12 (clavier, PROTOCOL §29.7) : ce que le joueur peut faire, et avec quoi. Sans jeu choisi, rien (les
       réglages seuls). Une fiche sans libellé (jeu d'avant sans howto) garde ses lignes : les défauts du SDK. Avec un
       écran distant ouvert pour cette place, la section du clavier suit, et le titre du téléphone se précise. */
    function renderHelpKeys() {
      const game = helpGame()
      const box = view.helpKeys
      box.replaceChildren()
      const info = game && game.info
      const pad = info && info.pad && typeof info.pad === 'object' ? info.pad : null
      const rows = game ? padRows(game.controls, pad, state.deckStyle) : []
      const keys = game && keyboardOpen() ? keyRows(game.controls, pad) : []
      if (rows.length) {
        box.append(el('p', 'pad-help__sub', keys.length ? 'Au téléphone' : 'Commandes'), padList(rows))
      }
      if (keys.length) box.append(keyboardPart(keys))
      box.hidden = !box.childElementCount
    }

    function keyboardPart(keys) {
      const part = document.createDocumentFragment()
      part.append(el('p', 'pad-help__sub', 'Au clavier'), keyList(keys),
        el('p', 'pad-kb__note', 'Les deux marchent ensemble'))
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
      if (state.trial && typeof state.trial.setSens === 'function') state.trial.setSens(quality.sens / 100)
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
        if (last && last.n) { state.saveState = 'saving'; renderSaveLine(); writeOwed(last.n) }
        else if (last && state.game && state.game.slug === last.slug) pushSave(last.d)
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

    // NOTE 2026-12-25 (2.14.2) : en manche, l'hôte est celui que dit le relais (grp.lead). La phase rejouée au retour d'une
    //   coupure porte encore l'hôte d'avant : l'intérimaire revenu gardait un bouton Pause sans effet. chef nul dit par
    //   l'écran (« Seul cet écran pilote ») reste nul.
    function leadPlays(said) {
      const lead = group.now ? group.now.lead : null
      return said === null || !Number.isInteger(lead) ? said : lead
    }

    // Appelé par applyPhase après setPre : chef retenu, pause oubliée hors manche, absence relue, fiche d'aides.
    function partiePhase() {
      const said = playChef()
      if (state.pre) keepChef(state.pre.chef)
      else if (said !== undefined) keepChef(leadPlays(said))
      if (!inPlay() && quality.pause) setPause(null)
      settleWish()
      renderHostTools()
      watchAway()
      renderAids()
    }

    // Q1-17 : { k: 'pause', on, by, wait, count, hold } de l'hôte, rebornée ici (n'importe quelle page peut ouvrir une salle).
    function onPause(m) {
      if (typeof m.on !== 'boolean' || !state.joined) return
      const count = Number.isInteger(m.count) && m.count >= 0 && m.count <= 3 ? m.count : 0
      setPause(inPlay() ? { on: m.on, by: chefPid(m.by), wait: chefPid(m.wait), count, hold: m.hold === true } : null)
    }

    // S18 (PROTOCOL §48.4) : { k: 'inv', n, u } de l'hôte, reborné ici comme au relais. n = 0 met fin ; hors manche, ou
    // pour un siège qui ne joue pas, rien ne s'allume.
    let invTimer = 0
    function onInv(m) {
      if (m.u !== 's' && m.u !== 'tour') return
      const n = Number.isInteger(m.n) && m.n >= 0 && m.n <= INV_MAX[m.u] ? m.n : null
      if (n === null) return
      setInv(n > 0 && state.joined && state.phase === 'playing' && seated() ? { n, u: m.u } : null)
    }

    function setInv(v) {
      clearTimeout(invTimer)
      invTimer = 0
      if (!v) {
        delete root.dataset.inv
        view.invText.textContent = ''
        return
      }
      root.dataset.inv = 'on'
      view.invText.textContent = 'Commandes inversées : ' + v.n + (v.u === 's' ? ' s' : v.n > 1 ? ' tours' : ' tour')
      if (v.u === 's') invTimer = setTimeout(() => setInv(null), v.n * 1000 + INV_GRACE_MS)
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
        // §90 : la partie reprend, « Comment jouer » quitte aussi l'ordinateur ; lu au téléphone seul, il reste déplié.
        if (howBrief) openHow(false)
        else if (aideAt === 'pause') { aideAt = ''; pan.close('aide') }
        if (was) armInput()
      }
      settleWish()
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
      // 2.14.1 (D-440) : le même titre qu'à l'écran, « Pause, LEA » ; « Par l'hôte » ne reste que sans pseudo connu.
      const author = p.by !== null && p.wait === null && group.now ? group.now.members.find((x) => x.pid === p.by) : null
      view.pauseTitle.textContent = counting ? 'Reprise dans ' + p.count : author ? 'Pause, ' + author.name : 'Pause'
      // NOTE 2026-12 (2.13.1, AV-21) : la cause se nomme. by null sans attente : c'est l'écran du groupe (touche P ou
      //   Échap, onglet caché, réglages ; holdRound et setPaused de shell.js) ; « Pause automatique » (DEPRECATED 2026-12)
      //   ne disait pas qui, et se lisait aussi quand l'écran l'avait posée. L'attente en coopération nomme le joueur.
      const waited = p.wait !== null && group.now ? group.now.members.find((x) => x.pid === p.wait) : null
      view.pauseWho.textContent = counting ? ''
        : p.wait !== null ? 'On attend ' + (waited ? waited.name : 'un joueur')
          : p.by === null ? 'Par l’écran du groupe' : p.by === state.pid || author ? '' : 'Par l’hôte'
      showIf(view.pauseWho, Boolean(view.pauseWho.textContent))
      const how = howTo()
      view.pauseAim.textContent = how.aim
      view.pauseKeys.textContent = how.keys
      fillList(view.pauseTips, how.tips)
      const open = view.pause.dataset.how === 'on' && !howBrief
      noteAfter(view.pauseHow, howBrief)
      view.pauseAim.hidden = !how.aim || !open
      view.pauseKeys.hidden = !how.keys || !open
      view.pauseTips.hidden = !how.tips.length || !open
      view.pauseHow.hidden = !(how.aim || how.keys || how.tips.length)
      // NOTE 2026-12 (tests-parcours, n°2) : l'hôte accepte la reprise du chef pour toute pause (pickPause), celle de
      //   l'écran et l'attente de la coop comprises, et l'écran l'annonce : le bouton ne se cache plus quand by est null.
      // NOTE 2026-12-25 (2.14.2) : hold, tous les joueurs de la manche sont coupés : l'écran refuse la reprise (TR-03).
      view.pauseResume.hidden = counting || !mine || p.hold
      view.pauseNote.textContent = p.wait !== null ? 'Reprise à son retour' : 'L’hôte relance la partie'
      view.pauseNote.hidden = counting || !view.pauseResume.hidden
      // S39 : outils de l'hôte (une question à la fois : la question cache les trois boutons et Reprendre).
      const ask = mine && !counting ? quality.roundAsk || '' : ''
      if (!mine || counting) quality.roundAsk = null
      view.pauseHost.hidden = !mine || counting || Boolean(ask)
      view.pauseAsk.hidden = !ask
      if (ask) {
        view.pauseResume.hidden = true
        view.pauseAskText.textContent = ROUND_ASK[ask] + (state.phaseData && state.phaseData.stakes ? ' Mises rendues.' : '')
      }
    }
    const ROUND_ASK = {
      restart: 'Recommencer la manche ? Rien ne compte.',
      quit: 'Arrêter la partie pour tous ?',
    }
    function askRound(kind) {
      quality.roundAsk = kind
      renderPause()
    }

    // NOTE 2026-12-25 (2.14.2) : l'hôte changé pendant une pause ne redessinait pas la feuille : le nouvel hôte n'avait ni
    //   Reprendre ni Retour au groupe, l'ancien les gardait sans effet, et la partie restait figée.
    function renderHostTools() {
      if (pauseShown()) renderPause()
      renderPauseGo()
    }

    // Pendant « Reprise dans 3 », l'hôte peut encore remettre la pause, comme à l'ordinateur.
    function renderPauseGo() {
      const held = Boolean(quality.pause && quality.pause.on && !(quality.pause.count > 0))
      view.countSkip.hidden = !(state.joined && state.phase === 'countdown' && state.pid !== null && chefNow() === state.pid)
      view.pauseGo.hidden = !(state.joined && inPlay() && state.pid !== null && chefNow() === state.pid && !held)
    }

    /*
     * NOTE 2026-12-24 (2.14.1, D-440, demande du propriétaire : « la partie avec l'écran ne suit pas ») : ce que l'hôte
     * demande à la partie (pause, reprise, quitter, recommencer) est un souhait tenu jusqu'à ce que l'écran le montre.
     * Un geste trop proche du précédent, ou fait pendant une coupure du lien, se perdait sans un mot. Le dernier geste
     * gagne. « Recommencer » ne part qu'une fois : redit après une réponse lente, il relancerait la manche deux fois.
     */
    let wish = null
    let wishTimer = 0
    const wishDone = (w) => (w.k === 'pause'
      ? (w.v ? Boolean(quality.pause && quality.pause.on && !(quality.pause.count > 0)) : !pauseShown() || quality.pause.count > 0)
      : w.v !== 'quit' && w.tries > 0)
    function sendWish(k, v) {
      if (!state.joined || !inPlay()) return
      wish = { k, v, at: Date.now(), tries: 0 }
      pushWish()
    }
    function pushWish() {
      clearTimeout(wishTimer)
      wishTimer = 0
      const w = wish
      if (!w) return
      const now = Date.now()
      if (!state.joined || !inPlay() || wishDone(w) || w.tries >= WISH_TRIES || now - w.at > WISH_KEEP_MS) { wish = null; return }
      const wait = w.k === 'pause' ? quality.pauseAt + PAUSE_GAP_MS - now : 0
      if (!state.linkUp) wishTimer = setTimeout(pushWish, 250)
      else if (wait > 0) wishTimer = setTimeout(pushWish, wait)
      else {
        w.tries++
        if (w.k === 'pause') quality.pauseAt = now
        relayWrite('pick', { t: 'pick', k: w.k, v: w.v }, w.k, w.v)
        wishTimer = setTimeout(pushWish, WISH_ASK_MS)
      }
    }
    // L'écran a répondu (pause reçue, phase changée) : rien ne sera redit par-dessus ce qu'un autre ferait ensuite.
    function settleWish() {
      if (!wish || (state.joined && inPlay() && !wishDone(wish))) return
      clearTimeout(wishTimer)
      wishTimer = 0
      wish = null
    }
    const sendPause = (on) => sendWish('pause', on)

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

    // NOTE 2026-12 (2.13.1, S21, PROTOCOL §45.4 ; contre-vérification 6.2 n° 4) : canal seul permis en manche, place
    //   assise, canal ouvert, hôte entendu (accusé ou écho de sonde) depuis moins de ECHO_DEAD_MS (le seuil où
    //   direct-link.js juge lui-même l'écho perdu ; 3 s figeaient un joueur immobile entre deux sondes de 2,25 s), et au
    //   plus CANAL_ALONE_MS après la coupure : au-delà, le relais a dit pl et l'hôte a fermé le canal (drop).
    function canalAlone() {
      const d = state.direct
      if (!state.joined || !d || !d.isOpen || !inPlay() || !seated() || !state.linkDownAt) return false
      if (Date.now() - state.linkDownAt > CANAL_ALONE_MS) return false
      const st = d.stats()
      const heard = Math.max(quality.ackAt || 0, (st && st.lastEchoAt) || 0)
      return performance.now() - heard < ECHO_DEAD_MS
    }

    /* NOTE 2026-12 (2.13.1, réseau F, PROTOCOL §46.4) : canal confirmé (ouvert, accusé reçu depuis moins de
       ACK_FRESH_MS), la copie au relais d'une entrée numérotée ne part que si elle change l'état (boutons, neutre, départ,
       virage) ou, pour une simple position, à basse cadence. L'hôte garde la première copie de chaque numéro ; boutons,
       neutre, départs et virages passent toujours par les deux chemins. Canal non confirmé : tout part par le relais.
       NOTE 2026-12 (2.13.3, E25, §80.5) : un virage valait 25 points ou un changement de signe sur un axe (DEPRECATED
       2026-12) ; pouce tenu vers le haut, le tremblement de l'autre axe autour de 0 changeait de signe sans cesse et
       presque tout partait encore. On compare désormais les directions : plus de 30 degrés, ou un autre des neuf secteurs du
       noyau (inputSector, seuil 50 sur chaque axe) : un pouce qui part passe d'abord par [12, 0], déjà « départ », et sa vraie
       direction, même angle, n'allait au relais que 450 ms plus tard. */
    const relayLast = { s: null, at: 0 }
    const relaySide = (v) => (v > 50 ? 1 : v < -50 ? -1 : 0)
    function relayCopy(s) {
      const d = state.direct
      const confirmed = Boolean(d && d.isOpen && quality.ackAt && performance.now() - quality.ackAt < ACK_FRESH_MS)
      const last = relayLast.s
      const now = performance.now()
      const sharp = !last || s[2] !== last[2] || (s[0] === 0 && s[1] === 0) || (last[0] === 0 && last[1] === 0) ||
        relaySide(s[0]) !== relaySide(last[0]) || relaySide(s[1]) !== relaySide(last[1]) ||
        s[0] * last[0] + s[1] * last[1] < TURN_COS * Math.hypot(s[0], s[1]) * Math.hypot(last[0], last[1])
      const gap = now - quality.ackAt < ACK_SURE_MS ? RELAY_SURE_MS : RELAY_MOVE_MS
      if (confirmed && !sharp && now - relayLast.at < gap) return false
      relayLast.s = s.slice(0, 3)
      relayLast.at = now
      return true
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
      // S21 et réseau F : l'hôte a été entendu par le canal (canalAlone, relayCopy).
      quality.ackAt = performance.now()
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
          // 2.13.1 : le dessin générique d'une assistance (manifeste), le jeu n'en dessinant pas.
          optPic(btn, 'avant.aide.assistance', 'pad-opt__lead')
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
      view.aidsAuto.textContent = aids.auto ? 'Équilibrage auto' : ''
      view.aidsAuto.hidden = !aids.auto
      view.aidsAutoGo.hidden = !isChef()
      view.aidsAutoGo.classList.toggle('is-on', aids.auto)
      view.aidsAutoGo.setAttribute('aria-pressed', String(aids.auto))
      setOptPic(view.aidsAutoGo.querySelector('.pad-opt__lead'), 'avant.equilibrage.' + (aids.auto ? 'oui' : 'non'))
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

    // SIT 65 (D-465) : pourquoi il regarde et quand il entrera ; sans rang (relais d'avant), la promesse seule.
    // NOTE 2026-12-25 : l'écran du groupe parti, il le lit aussi, au lieu d'attendre devant une image figée.
    function sayRank(n) {
      quality.rank = n
      view.benchInfo.textContent = quality.hostGone ? 'L’écran revient…' : !quality.next ? 'Tu regardes la partie'
        : 'Groupe complet : ' + (Number.isInteger(n) && n > 1 ? 'tu es ' + n + 'e à entrer' : n === 1 ? 'la prochaine place est pour toi' : 'regarde, ta place arrive')
    }
    function onWatching(msg) {
      // 2.14.0 (D-414, PROTOCOL §92) : `next`, groupe complet : personne n'a demandé à regarder, le relais nous garde la
      //   prochaine place libre et enverra `joined` de lui-même ; rien à toucher ici.
      quality.next = msg.next === true && state.wanted
      if (quality.next) state.joined = false
      if (!(quality.watching || quality.next) || state.joined) return
      quality.watching = 'on'
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      closeAsk()
      // Le code de la salle (dit à qui est entré par sa carte) remplace la carte, qu'un relais redémarré ne connaît plus ;
      //   « Prendre une place » et une reconnexion s'en servent.
      if (cleanCode(msg.code).length === CODE_LENGTH) view.code.value = state.code = cleanCode(msg.code)
      if (state.code) state.via = ''
      state.lostSince = 0
      state.lostTries = 0
      setBusy('')
      setNotice('')
      quality.hostGone = msg.hc === false
      watchGame(msg.game)
      watchPhase(msg.phase, null)
      // Écran du banc (§12.4) : le miroir au-dessus, la consigne et « Prendre une place » dessous.
      sayRank(msg.rank)
      view.benchKeys.hidden = true
      view.benchTry.hidden = true
      root.dataset.watch = quality.next ? 'next' : 'on'
      root.dataset.seat = 'bench'
      // Son coupé : le grand écran joue déjà celui de la partie.
      state.mirrorOk = true
      state.noScreen = false
      // Revenu d'une coupure, image encore ouverte : le relais a oublié qu'il la recevait.
      const wasOpen = mirror.isOpen()
      setMirror(true)
      if (wasOpen) mirror.rejoin()
      show('play')
      pan.set(msg.pan)
    }
    function watchGame(raw) {
      const g = raw && typeof raw === 'object' && Object.hasOwn(((globalThis.ArcadianPad || {}).LAYOUTS) || {}, raw.controls) ? raw : null
      quality.game = g ? { slug: typeof g.slug === 'string' ? g.slug.slice(0, 64) : '', title: preText(g.title, TITLE_MAX), controls: g.controls, info: readInfo(g.info, g.controls) } : null
      quality.gameTitle = raw && typeof raw === 'object' ? preText(raw.title, TITLE_MAX) : ''
      if (quality.phase !== 'over') view.benchGame.textContent = quality.gameTitle
      if (quality.game && quality.game.slug) wantIndex()
    }
    // Jeu ou phase changés : le relais ferme le panneau de l'ordinateur, l'aide se ferme ici aussi si elle n'était que là-bas.
    function watchMoved(msg) {
      if (msg.t === 'hc') {
        quality.hostGone = msg.on === false
        return sayRank(quality.rank)
      }
      if (msg.t === 'phase' && msg.phase === quality.phase) return
      pan.stop()
      if (msg.t === 'phase') watchPhase(msg.phase, msg.data)
      else watchGame(msg.game)
    }
    // NOTE 2026-12-25 : qui regarde lit comme les joueurs le décompte, puis qui a gagné et les places (mots du noyau, sans
    //   joueur) ; l'image s'arrêtait sans un mot. Une partie suivante rend le nom du jeu.
    function watchPhase(phase, data) {
      quality.phase = phase
      root.dataset.phase = typeof phase === 'string' ? phase : 'lobby'
      runCount(phase, data, true)
      const kernel = globalThis.ArcadianKernel
      const end = phase === 'over' && kernel && typeof kernel.endWords === 'function' ? readEnd(data) : null
      const said = end ? kernel.endWords(end, null) : null
      view.benchGame.textContent = said ? said.title : quality.gameTitle
      view.benchLeft.textContent = !said ? '' : end.win.coop ? said.sub
        : end.ranking.map((x) => kernel.placeWord(x.place) + ' ' + x.name).join(' · ')
    }

    // keep : assis au banc en pleine partie, il garde l'image qu'il regardait (applyMirrorOffer la redemande pour sa place).
    function stopWatch(keep) {
      if (!quality.watching) return
      const was = quality.watching === 'on'
      if (was) { pan.stop(); pan.set(0); view.benchLeft.textContent = '' }
      quality.watching = ''
      quality.next = false
      delete root.dataset.watch
      view.benchInfo.textContent = BENCH_ROUND
      if (was && keep !== true) {
        mirror.close()
        state.mirrorOk = false
        renderScreens()
      }
    }

    // Une connexion neuve demande un siège ; salle encore pleine, l'attente et « Regarder » reviennent.
    // NOTE 2026-12-25 (D-462) : la carte touchée suit : entré sans code dans son propre groupe, il retombait sur « Choisis
    //   un groupe ou tape son code » (relais qui ne dit pas le code dans `watching`).
    function takeSeat() {
      const via = state.via
      leave()
      state.via = via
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
      view.countSkip.addEventListener('click', () => {
        if (state.phase === 'countdown') relayWrite('pick', { t: 'pick', k: 'round', v: 'now' }, 'round', 'now')
        view.countSkip.hidden = true
      })
      view.pauseResume.addEventListener('click', () => sendPause(false))
      view.pauseRestart.addEventListener('click', () => askRound('restart'))
      view.pauseQuit.addEventListener('click', () => askRound('quit'))
      view.pauseNo.addEventListener('click', () => askRound(null))
      view.pauseYes.addEventListener('click', () => {
        const kind = quality.roundAsk
        quality.roundAsk = null
        if (kind) sendWish('round', kind)
        renderPause()
      })
      view.aidsLess.addEventListener('click', () => stepBoost(-1))
      view.aidsMore.addEventListener('click', () => stepBoost(1))
      view.aidsAutoGo.addEventListener('click', () => {
        const aids = state.pre && state.pre.aids
        if (aids && isChef()) sendPick('aidauto', !aids.auto)
      })
      view.watchGo.addEventListener('click', startWatch)
      view.watchSeat.addEventListener('click', takeSeat)
    }

    // NOTE 2026-12-25 (2.14.2) : relais redémarré au podium : la salle renaît en salon avant que l'écran ne redise la fin,
    //   et qui avait joué lisait la fiche du jeu au lieu de son bilan. Le classement, pas le numéro de place, dit que
    //   c'est la même fin.
    let podiumWas = null
    function endKey(data) {
      const end = readEnd(data)
      return end ? JSON.stringify(end.ranking) : ''
    }

    function applyPhase(phase, data, joining) {
      const before = state.phase
      state.phase = phase
      if ((phase === 'over' || phase === 'lobby') && savLate) tellLate()
      // S18 : l'inversion ne survit pas à la manche (fin, retour au groupe) ; une pause la garde, l'hôte la redit.
      if (phase !== 'playing') setInv(null)
      if (phase === 'countdown' && before !== 'countdown') { slow.n = 0; slow.max = 0 }
      // Gardées pour redessiner la même phase quand le jeu ou le banc change (onGame).
      state.phaseData = data
      root.dataset.phase = phase
      foundSync()
      if (phase !== before) stopPan()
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
      renderTwin()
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
      // L'image gardée du temps où il regardait (onJoined) cède la place aux commandes dès qu'il joue.
      if (playing && quality.keptView) {
        quality.keptView = false
        setMirror(false)
      }
      if (playing || !inPlay()) state.benchTry = false
      if (!playing) {
        stopLegends()
        delete root.dataset.legend
      }
      if (!inPlay()) runCount(phase, data, true)
      // Au banc, image de la partie ouverte : le même décompte que les joueurs.
      else if (!playing) runCount(phase, data, phase !== before || joining)
      // NOTE 2026-11 : l'écran de fin revient à qui a joué la manche, pas à qui est assis pour la suivante. Le banc
      // change dès over : celui qui passait au banc perdait son rang, celui qui sortait du banc lisait « Manche terminée ».
      // Un score reçu prouve aussi la manche jouée (page rechargée sur le podium).
      // NOTE 2026-12-25 (2.14.2) : `saw`, la manche regardée du banc : on lit qui a gagné, sans résultat à soi.
      if (inPlay()) { state.played = playing; state.saw = !playing; podiumWas = null }
      else if (phase === 'lobby') state.played = state.saw = false
      else if (!state.played && podiumWas && podiumWas.code === state.code && state.game && podiumWas.game === state.game.id && podiumWas.end === endKey(data)) {
        state.played = true
        state.result = podiumWas.result
      }
      if (phase === 'over' && state.played && state.game) markPlayed()
      if (phase === 'over' && before !== 'over') hideTell()
      paintSeat()
      if (phase !== 'over') Object.assign(state, { result: null, end: null, record: false })
      else {
        state.end = readEnd(data)
        state.record = Boolean(data && data.record === true) || Boolean(state.end && state.end.stage && state.end.stage.record)
      }
      setTour(playing && phase === 'playing' ? readTour(data) : null, Boolean(data && data.paused))
      if (!playing || phase !== 'playing') askPanel.close(null)
      // Hors manche, l'écran privé n'a plus de sens : la manche suivante enverra le sien.
      if (!playing) {
        phoneScreen.clear()
        renderScreens()
      }
      // Lien direct (§14.1) : aucune première connexion pendant une manche (§79.4) ; un canal déjà ouvert le reste, et peut y être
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
      } else if (phase === 'over' && state.game && (state.played || state.saw) && !(state.pre && state.pre.step === BILAN)) {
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
          showFail('Manette à mettre à jour', 'Recharge la page.')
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
      // 2.13.3 (E17) : jeu choisi, même sans progression à garder : les réglages de l'hôte pour lui.
      if (changed) syncCfg()
      const bench = state.game !== null && wait === true
      phoneScreen.setFlat(Boolean(state.game && state.game.info && state.game.info.flat))
      if (changed) Object.assign(state, { saveState: '', goldBefore: undefined, tellsSeen: new Set(), playVariant: '', rules: null })
      if (changed) syncRhythm()
      if (changed) pan.stop()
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
        // Sauf l'image du spectateur qu'une place libérée vient d'asseoir au banc : le même jeu continue.
        if (!state.noScreen && mirror.isOpen() && !(quality.keptView && !state.game)) setMirror(false)
      }
      state.bench = bench
      // v1.16 (S7, §40.4) : le jeu demandé par l'hôte est arrivé (ou un autre, choisi sur l'écran).
      if (state.game) endPick()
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
      if (on) readLna()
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
            // 2.13.3 (§79.4) : rouvert en pleine manche, il n'y a plus rien à réparer au podium.
            if (open) { stopReopen(); state.netMoved = false } else if (directWasOpen) channelLost()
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

    /* v1.16 (S7, PROTOCOL §40) : le groupe d'abord, le jeu ensuite. `grp` (joined.grp, puis à chaque changement) dit
       l'hôte, les membres dans l'ordre d'arrivée, les options figées et le nombre de visionneurs. La couronne suit
       `grp.lead` ; l'hôte choisit le jeu depuis son téléphone (pick game), cède son rôle (lead) ; chacun peut quitter le
       groupe (leave), seul moyen d'en sortir avec la fermeture par l'écran. Sans `grp` : rien de ceci n'existe. */
    const group = {
      now: null,
      // Hôte déjà annoncé (undefined avant le premier grp de la page) : un toast par changement, pas par redite.
      leadSaid: undefined,
      // Grille de l'hôte : cartes de GET /api/games ('', 'loading', 'ready', 'error'), jeu demandé en attente de `game`.
      games: null, gamesState: '', picking: '', pickTimer: 0,
      // Confirmation ouverte dans la feuille « Joueurs » : { kind: 'lead', pid, name } ou { kind: 'leave' } ; dernier lead.
      confirm: null, leadAt: 0,
      // Liste des groupes ouverts (écran Rejoindre) : cartes, état ('', 'loading', 'ready', 'error', 'off'), minuteur.
      list: [], listState: '', listTimer: 0, listSeq: 0, listKey: '',
      // NOTE 2026-12 (2.13.1, S12) : fenêtre du code ouverte (ArcadianGroupCard.askCode), id de ?groupe=<id> à ouvrir.
      ask: null, wantId: (() => { const id = new URLSearchParams(location.search).get('groupe'); return id && /^[A-Za-z0-9_-]{8,32}$/.test(id) ? id : '' })(),
      toastTimer: 0,
      // NOTE 2026-12 (2.13.2, vague 2 point 7) : minuteur du temps restant des membres coupés (0 : aucun à décompter).
      awayTimer: 0,
    }

    // Nom d'un groupe (§44) : 2 à 24 signes, lettres (accentuées), chiffres, espace, apostrophe, tiret ; '' sinon.
    const GROUP_ACCESS = ['public', 'code', 'private']
    const GROUP_NAME = /^[\p{L}\p{N} '’-]{2,24}$/u
    function groupName(v) {
      const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
      return GROUP_NAME.test(t) ? t : ''
    }
    function readGrp(raw) {
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.members)) return null
      const members = []
      for (const m of raw.members.slice(0, 8)) {
        if (!Array.isArray(m) || !Number.isInteger(m[0]) || m[0] < 0 || m[0] > 63 || members.some((x) => x.pid === m[0])) continue
        // NOTE 2026-12 (2.13.2, vague 2 point 7) : 5e case d'un membre coupé, ms avant qu'il sorte du groupe, comptée
        //   par le relais à l'envoi ; ramenée à l'horloge du téléphone (`until`). Absente d'un relais 2.13.1 : 0, sans temps.
        const off = m[2] === false
        const left = off && Number.isInteger(m[4]) && m[4] >= 0 && m[4] <= GROUP_GRACE_CAP_MS ? m[4] : null
        members.push({ pid: m[0], name: preText(m[1], NAME_MAX) || 'Joueur ' + (m[0] + 1), on: !off,
          order: Number.isInteger(m[3]) ? m[3] : 1000 + members.length, until: left === null ? 0 : Date.now() + left })
      }
      members.sort((a, b) => a.order - b.order)
      const o = raw.opts && typeof raw.opts === 'object' ? raw.opts : {}
      const list = readGameList(o)
      return {
        kind: raw.kind === 'practice' ? 'practice' : 'group',
        lead: Number.isInteger(raw.lead) && members.some((m) => m.pid === raw.lead) ? raw.lead : null,
        // 2.13.3 (E46, §84) : place tenue par l'ordinateur de l'hôte ; null d'un relais ou d'un écran d'avant.
        pc: Number.isInteger(raw.pc) && members.some((m) => m.pid === raw.pc) ? raw.pc : null,
        members,
        // D-404 (§87.9) : Skin du compte de chaque membre, { pid: paire } ; absent d'un relais d'avant : aucun connu.
        faces: Object.fromEntries(members.map((m) => [m.pid, facePair(raw.faces && typeof raw.faces === 'object' ? raw.faces[m.pid] : null)]).filter((f) => f[1] !== null)),
        // NOTE 2026-12-19 (2.13.1, demande 3 du propriétaire, PROTOCOL §40.2) : list = jeux cochés à la création (null :
        //   tout le catalogue), one = le jeu d'un groupe bridé (liste d'un seul jeu). Pas « games » : group.games est
        //   déjà le catalogue lu par loadGames.
        opts: { max: Number.isInteger(o.max) && o.max >= 1 && o.max <= 8 ? o.max : 8,
          // 2.14.4 (D-488) : IA, paris et visionneurs ne sont plus lus, un groupe n'a plus de réglage. `listed` ne sert
          //   qu'à statPub, face à un relais sans `access`.
          list, one: list && list.length === 1 ? list[0] : null, listed: o.listed !== false },
        viewers: Number.isInteger(raw.viewers) && raw.viewers > 0 ? Math.min(raw.viewers, 99) : 0,
        // NOTE 2026-12 (2.13.1, S12, PROTOCOL §44) : nom du groupe (donné par l'hôte ou tiré par le relais) et accès
        //   (public, avec code, privé), lus dans grp ou dans ses options figées ; absents d'un relais 2.13.0.
        name: groupName(raw.name !== undefined ? raw.name : o.name),
        access: GROUP_ACCESS.includes(o.access) ? o.access : GROUP_ACCESS.includes(raw.access) ? raw.access : '',
        // NOTE 2026-12 (2.13.2) : départs dits une fois par le relais ([pid, pseudo, 'left' | 'lost' | 'kicked']).
        out: readOut(raw.out),
      }
    }

    const OUT_WHY = ['left', 'lost', 'kicked']
    function readOut(raw) {
      const out = []
      for (const o of Array.isArray(raw) ? raw.slice(0, 8) : []) {
        if (!Array.isArray(o) || !Number.isInteger(o[0]) || o[0] < 0 || o[0] > 63 || !OUT_WHY.includes(o[2])) continue
        out.push({ pid: o[0], name: preText(o[1], NAME_MAX) || 'Joueur ' + (o[0] + 1), why: o[2] })
      }
      return out
    }

    // « LÉA a quitté le groupe : connexion perdue. » : une phrase par départ, qu'on soit sur la vue du groupe ou en jeu.
    function outText(o) {
      return o.why === 'lost' ? o.name + ' a quitté le groupe : connexion perdue.'
        : o.why === 'kicked' ? o.name + ' a été retiré du groupe.' : o.name + ' a quitté le groupe.'
    }

    // Temps restant d'un membre coupé, « 1:42 » ; '' quand il n'y en a pas (relais d'avant) ou qu'il est écoulé.
    function awayLeft(m) {
      const ms = m.until ? m.until - Date.now() : 0
      if (ms <= 0) return ''
      const sec = Math.ceil(ms / 1000)
      return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
    }
    function awayText(m) {
      const left = awayLeft(m)
      return left ? 'Connexion perdue · ' + left : 'Connexion perdue'
    }

    // Chaque seconde, les lignes des membres coupés redisent leur temps (vue du groupe et feuille « Joueurs ») ; le
    //   minuteur s'arrête seul quand plus personne n'est à décompter.
    function tickAway() {
      clearTimeout(group.awayTimer)
      group.awayTimer = 0
      const g = group.now
      if (!g || !g.members.some((m) => !m.on && m.until > Date.now())) return
      for (const node of root.querySelectorAll('.pad-grp__away[data-pid]')) {
        const m = g.members.find((x) => String(x.pid) === node.dataset.pid)
        if (m && !m.on) node.textContent = awayText(m)
      }
      group.awayTimer = setTimeout(tickAway, GROUP_AWAY_TICK_MS)
    }

    // Liste des jeux du groupe (§40.2) : opts.games, 1 à GROUP_GRID_MAX slugs sans doublon ; un écran ou un relais
    // 2.13.0 n'envoie que opts.game (DEPRECATED 2026-12), lu comme [slug]. Liste vide ou absente : tout le catalogue.
    function readGameList(o) {
      const raw = Array.isArray(o.games) ? o.games : typeof o.game === 'string' ? [o.game] : []
      const list = []
      for (const slug of raw.slice(0, GROUP_GRID_MAX)) if (typeof slug === 'string' && SLUG.test(slug) && !list.includes(slug)) list.push(slug)
      return list.length ? list : null
    }
    // Un jeu est-il permis dans ce groupe ? (pickGame, grille) ; le relais refuse de même (GAME_LOCKED).
    const allowedGame = (g, slug) => !g || !g.opts.list || g.opts.list.includes(slug)

    const inGroup = () => Boolean(group.now && state.joined)
    const isLead = () => Boolean(group.now && state.pid !== null && group.now.lead === state.pid)
    // 2.14.0 (D-400) : seul à l'entraînement, aucun groupe où revenir ; le même mot qu'à l'écran (backWhere de shell.js).
    const backTo = () => (group.now && group.now.kind === 'practice' ? 'Retour à l’entraînement' : 'Retour au groupe')
    const leadMember = () => (group.now && group.now.lead !== null ? group.now.members.find((m) => m.pid === group.now.lead) : null)
    // Membre connecté arrivé le plus tôt après soi : celui à qui le rôle passera si l'hôte quitte (§40.3 règle 2).
    const nextLead = () => (group.now ? group.now.members.find((m) => m.on && m.pid !== state.pid) || null : null)

    function toast(text) {
      view.grpToast.textContent = text
      view.grpToast.classList.add('is-on')
      clearTimeout(group.toastTimer)
      group.toastTimer = setTimeout(() => view.grpToast.classList.remove('is-on'), GROUP_TOAST_MS)
    }

    function applyGrp(raw) {
      const g = readGrp(raw)
      if (!g || !state.joined) return
      const had = Boolean(group.now)
      const facesWere = had ? JSON.stringify(group.now.faces) : ''
      group.now = g
      root.dataset.grp = g.kind
      foundSync()
      // NOTE 2026-12 (2.13.2, vague 2 point 7) : chacun voit pourquoi une place s'est vidée ; pas soi-même (son `bye` le
      //   dit). Le départ de l'hôte et la couronne passée tiennent dans un seul toast, départ d'abord.
      const told = g.out.filter((o) => o.pid !== state.pid).map(outText)
      showIf(view.practice, g.kind === 'practice')
      for (const b of [view.overLobby, view.pauseQuit]) keepLead(b, backTo())
      if (g.lead !== group.leadSaid) {
        const first = group.leadSaid === undefined
        group.leadSaid = g.lead
        const lead = leadMember()
        // Entraînement seul : un seul membre, aucun hôte à annoncer.
        const said = g.kind === 'practice' ? '' : g.lead !== null && g.lead === state.pid
          ? (first ? word('youLead', 'Tu es l’hôte du groupe.') : 'Tu es maintenant l’hôte du groupe.')
          : !first && lead ? lead.name + ' est maintenant l’hôte du groupe.' : ''
        if (said) told.push(said)
        // 2.13.3 (E17) : hôte depuis cet instant, ses réglages partent à l'écran ; hôte d'avant, plus rien à dire.
        syncCfg()
        // Rôle perdu : ni confirmation de passation ni jeu demandé ne valent plus (le relais les refuserait).
        if (g.lead !== state.pid) {
          if (group.confirm && group.confirm.kind === 'lead') group.confirm = null
          endPick()
        }
      }
      if (told.length) {
        toast(told.join(' '))
        // Un départ se lit plus longtemps qu'un changement d'hôte seul.
        if (told.length > 1 || g.out.length) {
          clearTimeout(group.toastTimer)
          group.toastTimer = setTimeout(() => view.grpToast.classList.remove('is-on'), GROUP_OUT_TOAST_MS)
        }
      }
      // Couronne du bandeau : l'hôte du groupe est le chef de partie (S7-1) ; l'écran pose data.pre.chef = lead.
      view.whoCrown.classList.toggle('hidden', !(isChef() || isLead()))
      if (!had) renderPlayersGo()
      const chef = playChef()
      if (chef !== undefined && quality.chef !== leadPlays(chef)) {
        keepChef(leadPlays(chef))
        renderHostTools()
      }
      bandFace()
      // D-404 : la liste des places de l'hôte suit aussi un Skin arrivé ou changé, sans attendre la redite de l'écran.
      if (JSON.stringify(g.faces) !== facesWere && state.pre && preUi.update) preUi.update(state.pre)
      // Le bouton « QR code » suit la couronne (D-407).
      renderTools()
      renderWait()
      if (groupSheet()) sheetUi.update()
      tickAway()
    }

    function forgetGroup() {
      clearTimeout(group.awayTimer)
      group.awayTimer = 0
      group.now = null
      group.leadSaid = undefined
      group.confirm = null
      endPick()
      delete root.dataset.grp
      renderTools()
      showIf(view.practice, false)
      view.grp.hidden = true
      view.grp.classList.add('hidden')
    }

    // « Joueurs » au bandeau : dans un groupe, à toute phase (on y quitte le groupe) ; sinon la règle d'avant (renderPre).
    function renderPlayersGo() {
      if (inGroup()) view.playersGo.hidden = false
    }


    // 2.14.4 (D-488) : un groupe n'a plus de réglage, ses tuiles (places, jeux, IA, paris, accès) ne disaient plus rien.
    //   Restent le compte et qui regarde. Seul à l'entraînement, il n'y a personne à compter.
    function groupCount(node, g) {
      node.textContent = g.members.length + ' / ' + g.opts.max + ' joueurs'
        + (g.viewers ? ' · ' + g.viewers + (g.viewers > 1 ? ' regardent' : ' regarde') : '')
      showIf(node, g.kind !== 'practice')
    }

    function memberRow(list, m, g) {
      const li = put(list, 'li', 'pad-grp__member')
      li.dataset.on = m.on ? 'on' : 'off'
      if (m.pid === g.lead) {
        const c = crown('pad-grp__crown')
        c.classList.remove('hidden')
        li.append(c)
      }
      faceOn(put(li, 'span', 'pad-grp__num'), faceUrl(faceOfPid(m.pid)))
      put(li, 'span', 'pad-grp__name', twinName(m.name, m.pid) + (m.pid === state.pid ? ' (toi)' : ''))
      if (m.pid === g.lead) put(li, 'span', 'pad-grp__role', 'Hôte')
      // NOTE 2026-12 (2.13.2, vague 2 point 7) : « Connexion perdue » et le temps qui lui reste avant de sortir du
      //   groupe, redit chaque seconde (tickAway) ; « absent » seul est DEPRECATED 2026-12.
      if (!m.on) {
        const away = put(li, 'span', 'pad-grp__away', awayText(m))
        away.dataset.pid = String(m.pid)
      }
      return li
    }

    // Vue du groupe sans jeu (écran d'attente) : titre, compte, membres, grille de l'hôte ou attente, « Quitter ».
    function renderGroup() {
      const g = group.now
      const show = Boolean(g && state.joined && !state.game && !quality.watching)
      showIf(view.grp, show)
      if (!show) return
      const lead = leadMember()
      // NOTE 2026-12 (2.13.1, S12) : le nom du groupe en en-tête quand l'hôte l'a nommé (ou le relais tiré) ; sinon comme avant.
      view.grpTitle.textContent = g.kind === 'practice' ? 'Entraînement seul' : g.name ? g.name : lead ? word('groupOf', 'Groupe de ') + lead.name : 'Ton groupe'
      groupCount(view.grpCount, g)
      view.grpMembers.replaceChildren()
      for (const m of g.members) memberRow(view.grpMembers, m, g)
      const mine = isLead()
      const grid = mine && !g.opts.one && g.kind === 'group' && !state.away
      if (grid && !group.gamesState) loadGames()
      const off = group.picking ? officialOf(group.picking) : null
      const card = group.picking && group.games ? group.games.find((c) => c.slug === group.picking) : null
      view.grpLoad.textContent = group.picking ? (card ? card.title : off ? off.title : 'Le jeu') + ' arrive…' : ''
      showIf(view.grpLoad, Boolean(view.grpLoad.textContent))
      showIf(view.grpGrid, grid && !group.picking)
      if (grid && !group.picking) renderGames()
      view.grpLeave.hidden = false
    }

    async function loadGames() {
      group.gamesState = 'loading'
      if (!state.game) renderGames()
      const { status, data } = await player.listGames()
      const list = status === 200 && data && Array.isArray(data.games) ? data.games : null
      // §12.1 : pas de jeu foule (players.teams) dans un groupe ; mêmes cartes que la grille de l'écran (loadGrid).
      group.games = list ? list.filter((c) => c && typeof c.slug === 'string' && SLUG.test(c.slug) && typeof c.title === 'string'
        && c.players && typeof c.players === 'object' && !Number.isInteger(c.players.teams)).slice(0, GROUP_GRID_MAX) : null
      group.gamesState = list ? 'ready' : 'error'
      if (list) wantIndex()
      gamesMoved()
    }
    // La même liste vit dans la vue du groupe (aucun jeu) et dans la grille d'un jeu quitté (buildGrid).
    function gamesMoved() {
      renderGroup()
      if (state.pre && state.pre.grid && preUi.update) preUi.update(state.pre)
    }

    const renderGames = () => fillGames(view.grpGridNote, view.grpGames)
    function fillGames(note, games) {
      const st = group.gamesState
      const card = group.picking && group.games ? group.games.find((c) => c.slug === group.picking) : null
      note.replaceChildren()
      note.textContent = group.picking ? (card ? card.title : 'Le jeu') + ' arrive…' : st === 'loading' ? 'Chargement…' : st === 'error' ? 'Pas de réponse.'
        : group.games && !group.games.some((x) => allowedGame(group.now, x.slug)) ? 'Aucun jeu pour ce groupe.' : ''
      showIf(note, Boolean(note.textContent))
      if (st === 'error') {
        const again = put(note, 'button', 'pad-link-btn pad-grp__retry', 'Réessayer')
        again.type = 'button'
        again.addEventListener('click', () => { group.gamesState = ''; gamesMoved() })
      }
      games.replaceChildren()
      if (st !== 'ready' || group.picking) return
      // 2.14.4 (D-488) : tout le catalogue ; une liste bridée ne vient plus que d'un écran d'avant, et le relais la tient.
      for (const c of group.games.filter((x) => allowedGame(group.now, x.slug))) {
        const li = put(games, 'li', 'pad-grp__game')
        const b = put(li, 'button', 'pad-grp__pick')
        b.type = 'button'
        b.dataset.slug = c.slug
        // Image : couverture de l'index des jeux officiels (même origine que la page), sinon l'initiale du titre.
        const off = officialOf(c.slug)
        const cover = off && own(off.art, 'cover') ? off.art.cover : ''
        const art = put(b, 'span', 'pad-grp__art')
        if (cover) {
          const img = put(art, 'img', 'pad-grp__img')
          Object.assign(img, { alt: '', decoding: 'async', loading: 'lazy', src: cover })
        } else optPic(art, 'groupe.jeux.un', 'pad-grp__img')   // AV-10 : un dessin, plus l'initiale du titre
        put(b, 'span', 'pad-grp__game-title', preText(c.title, TITLE_MAX))
        const pl = c.players
        const n = Number.isInteger(pl.min) && Number.isInteger(pl.max)
          ? (pl.min === pl.max ? pl.min + (pl.min > 1 ? ' joueurs' : ' joueur') : pl.min + ' à ' + pl.max + ' joueurs') : ''
        if (n) put(b, 'span', 'pad-grp__game-facts', n)
        b.addEventListener('click', () => pickGame(c.slug))
      }
    }

    // §40.4 : l'hôte choisit le jeu (pick game) ; l'écran revérifie et le charge, puis tout le monde reçoit `game`.
    function pickGame(slug) {
      const g = group.now
      if (!g || !isLead() || g.opts.one || !allowedGame(g, slug) || group.picking || (state.game && !(state.pre && state.pre.grid))) return
      if (!sendPick('game', slug)) return
      group.picking = slug
      clearTimeout(group.pickTimer)
      group.pickTimer = setTimeout(() => {
        if (!group.picking) return
        endPick()
        gamesMoved()
        if (state.game) return toast('Ce jeu ne s’est pas lancé. Réessaie.')
        view.grpLoad.textContent = 'Ce jeu ne s’est pas lancé. Réessaie.'
        showIf(view.grpLoad, true)
      }, GROUP_PICK_MS)
      gamesMoved()
    }

    function endPick() {
      clearTimeout(group.pickTimer)
      group.pickTimer = 0
      group.picking = ''
    }

    // §40.3 : céder le rôle d'hôte (hôte seul, à un autre membre connecté) ; un par seconde au relais.
    function giveLead(pid) {
      const g = group.now
      if (!g || !isLead() || !state.joined || !state.linkUp) return false
      if (!g.members.some((m) => m.pid === pid && m.on && m.pid !== state.pid)) return false
      if (Date.now() - group.leadAt < LEAD_GAP_MS) return false
      group.leadAt = Date.now()
      relayWrite('lead', { t: 'lead', pid }, pid)
      return true
    }

    // « Quitter le groupe » confirmé : le relais répond bye 'left' (jeton mort) ; on n'attend pas sa réponse pour oublier
    // la place, un relais qui ne répondrait pas laisserait sinon le joueur coincé sur sa manette.
    function leaveGroup() {
      if (!inGroup()) return
      // NOTE 2026-12 (2.13.2, chasse manette C3) : lien coupé, rien ne part (la feuille de la croix grise le bouton) ; elle
      //   reste ouverte sur la confirmation, qui revient au retour du lien.
      if (!state.linkUp) return openExit('leave')
      // Message brut : un relay-client.js gardé en cache n'a pas de méthode à lui.
      if (state.link) state.link.send({ t: 'leave' })
      store.set('seat', null)
      const bye = state.pc ? GROUP_BYES.left_pc : GROUP_BYES.left
      setTimeout(() => {
        if (root.dataset.screen === 'fail') return
        leave()
        showFail(bye.title, bye.text, bye)
      }, 600)
    }

    /* v1.16 (S7, §40.6, CONTRAT §1.4) : « Rejoindre un groupe » sans code : la liste des groupes ouverts, relue toutes les
       10 s tant que l'écran Rejoindre est visible et qu'aucune connexion n'est en cours. Un serveur d'avant (404) n'a pas
       la route : la liste se tait et le formulaire reste seul. Rien de la liste n'entre autrement que par textContent. */
    const groupsWanted = () => root.dataset.screen === 'join' && !state.wanted && !state.joined && !document.hidden
      && !new URLSearchParams(location.search).get('r')

    function pollGroups() {
      const on = groupsWanted() && group.listState !== 'off'
      showIf(view.groups, on)
      if (!on) {
        clearTimeout(group.listTimer)
        group.listTimer = 0
        return
      }
      if (!group.listTimer) fetchGroups()
    }

    async function fetchGroups() {
      clearTimeout(group.listTimer)
      group.listTimer = setTimeout(() => { group.listTimer = 0; pollGroups() }, GROUPS_POLL_MS)
      const seq = ++group.listSeq
      if (!group.listState) {
        group.listState = 'loading'
        renderGroups()
      }
      // NOTE 2026-12-25 (2.14.2) : arrivé par un lien vers son groupe, le téléphone dont seul l'identifiant reste passait pour
      //   un inconnu : « Ce groupe n'est plus ouvert ». La liste qui répond à ce lien attend son compte, un moment.
      if (group.wantId && !player.google()) {
        const find = async () => { if (player.hasDevice() || (globalThis.ArcadianDeviceId && await globalThis.ArcadianDeviceId.find())) await player.ensureDevice() }
        await Promise.race([find().catch(() => {}), new Promise((resolve) => setTimeout(resolve, PROOF_WAIT_MS))])
      }
      if (seq !== group.listSeq) return
      const { status, data } = await player.listGroups()
      if (seq !== group.listSeq) return
      if (status === 404) group.listState = 'off'
      else if (status === 200 && data && Array.isArray(data.groups)) {
        group.list = data.groups.slice(0, GROUPS_SHOWN_MAX).map(readGroupCard).filter(Boolean)
        group.listState = 'ready'
      // Une lecture manquée garde la liste déjà lue : elle se vidait sous le doigt, « Ton groupe » compris.
      } else if (group.listState !== 'ready') group.listState = 'error'
      renderGroups()
      pollGroups()
    }

    // NOTE 2026-12 (2.13.1, S12, PROTOCOL §44) : une ligne de la liste a son `id` (identifiant public de la salle, sans
    //   lien avec le code), son nom et son accès. Un groupe « Avec code » n'a ni code, ni hôte, ni membres : on y entre
    //   par la fenêtre du code. Une ligne sans code ni id valable reste jetée, comme en 2.13.0.
    // NOTE 2026-12-25 (D-462, §95) : `mine`, un groupe où ce compte a tenu une place : « Rejoindre » suffit, privé compris.
    const GROUP_ID = /^[A-Za-z0-9_-]{8,32}$/
    function readGroupCard(raw) {
      if (!raw || typeof raw !== 'object') return null
      const code = cleanCode(raw.code)
      const id = typeof raw.id === 'string' && GROUP_ID.test(raw.id) ? raw.id : ''
      const access = GROUP_ACCESS.includes(raw.access) ? raw.access : code.length === CODE_LENGTH ? 'public' : ''
      // NOTE 2026-12-25 (2.14.2, §95) : après un redémarrage, le relais ne sait plus qui était du groupe ; la place que
      //   garde ce téléphone le sait encore, avec son code et son jeton (joinCode).
      const kept = store.get('seat')
      const mine = id !== '' && (raw.mine === true || Boolean(kept && kept.id === id))
      if (code.length !== CODE_LENGTH && !(id && (access === 'code' || mine))) return null
      // 2.14.4 (D-488) : le reste de la ligne (nom, compte, jeu, étape) se lit dans group-card.js, qui dessine la carte.
      return { id, access, mine, raw, code: code.length === CODE_LENGTH ? code : '' }
    }

    function renderGroups() {
      const st = group.listState
      view.groupsNote.textContent = st === 'loading' ? 'Recherche…'
        : st === 'error' ? 'Pas de réponse. Tape le code.'
          : st === 'ready' && !group.list.length ? 'Aucun groupe ouvert.' : ''
      showIf(view.groupsNote, Boolean(view.groupsNote.textContent))
      // NOTE 2026-12 (A.md n° 217) : la liste se relit toutes les 10 s ; la refaire à l'identique jetait le bouton sous
      //   le doigt (clic perdu) et le focus d'un lecteur d'écran. On ne la refait que si ce qu'elle montre a changé.
      const key = st + JSON.stringify(st === 'ready' ? group.list.map((c) => c.raw) : [])
      if (key === group.listKey) return
      group.listKey = key
      view.groupsList.replaceChildren()
      // NOTE 2026-12 (2.13.1, S12, CONTRAT §3.14) : la carte vient d'ArcadianGroupCard (sdk/controller/group-card.js),
      //   même dessin que la page « Groupes ».
      const cards = globalThis.ArcadianGroupCard
      for (const c of st === 'ready' && cards ? group.list : []) {
        const li = put(view.groupsList, 'li', 'pad-groups__item')
        // Dessins du manifeste des options (fillOptPic les pose s'il arrive après) et noms courts des étapes.
        li.append(cards.render(c.raw, { words: (globalThis.ArcadianKernel && globalThis.ArcadianKernel.WORDS) || {},
          pic: (k) => (arcArt && arcArt[k]) || '', stepWord: (s) => GROUP_STEP_WORDS[s] || '',
          onJoin: () => joinCard(c, false), onWatch: () => joinCard(c, true) }))
      }
      // ?groupe=<id> (QR ou bouton « Rejoindre » d'une page du site) : on y entre une fois, ou sa fenêtre du code s'ouvre.
      if (st === 'ready' && group.wantId) {
        const c = group.list.find((x) => x.id === group.wantId)
        group.wantId = ''
        if (c) joinCard(c, false)
        else setNotice(CARD_HIDDEN)
      }
    }

    // « Rejoindre » ou « Regarder » d'une carte. Groupe public : son code publié, sans `via`. Le sien (`mine`, D-462, §95) :
    // la carte seule, le relais reconnaît le compte. Groupe « Avec code » : la fenêtre du code (ArcadianGroupCard.askCode) ;
    // un code faux se dit dans la fenêtre, qui reste ouverte (BAD_CODE, onRefused). `ask` : le relais n'a pas reconnu ce
    // compte (preuve périmée, retiré par l'hôte) ; il reste le code.
    const CARD_GONE = 'Ce groupe n’est plus ouvert.'
    // NOTE 2026-12-25 : lien ou QR code d'un groupe privé, ouvert par un autre compte : la liste ne le montre pas, et l'on
    //   lisait « Ce groupe n'est plus ouvert » d'un groupe ouvert. Une phrase vraie dans les deux cas, sans rien révéler.
    const CARD_HIDDEN = 'Groupe fermé ou absent de la liste : tape son code.'
    function joinCard(c, watch, ask) {
      if (state.wanted || state.joined) return
      if (c.code) return watch ? watchCode(c.code, '') : joinCode(c.code, '')
      if (c.mine && ask !== true) return watch ? watchCode('', c.id) : joinCode('', c.id)
      const cards = globalThis.ArcadianGroupCard
      if (!c.id || !cards || typeof cards.askCode !== 'function') return
      closeAsk()
      // NOTE 2026-12-25 (D-462) : seul le relais dit qu'un code est faux. Un second toucher pendant la connexion se lisait
      //   « Ce n'est pas le bon code » alors que le premier, juste, allait aboutir : la fenêtre attend, « Connexion… ».
      const win = cards.askCode(c.raw, {
        onSubmit: (code) => {
          const typed = cleanCode(code)
          if (state.wanted || state.joined) return
          // Sans pseudo, « Écris ton pseudo » s'écrivait derrière la fenêtre : elle se ferme, « Jouer » reprend avec ce code.
          if (!watch && !knownName()) closeAsk()
          else if (typeof win.busy === 'function') win.busy(true)
          if (watch) watchCode(typed, c.id)
          else joinCode(typed, c.id)
        },
        onCancel: () => {
          if (group.ask === win) group.ask = null
          cancelPending()
        },
      })
      group.ask = win
      group.askCard = c
    }
    function closeAsk() {
      if (group.ask) group.ask.close()
      group.ask = null
    }
    // Pseudo écrit, sinon celui du compte ; '' : il manque.
    function knownName() {
      if (!cleanName(view.name.value)) view.name.value = cleanName((player.google() || {}).name || '')
      return cleanName(view.name.value)
    }
    // Code refusé depuis une carte : le groupe a peut-être fermé depuis la dernière lecture de la liste. `c` : la carte ;
    //   `then` : ce qu'on fait de sa version à jour. Disparue, on le dit au lieu d'accuser un code juste.
    async function cardAgain(c, then) {
      await fetchGroups()
      if (state.wanted || state.joined) return
      const now = group.listState === 'ready' ? group.list.find((x) => x.id === c.id) : c
      if (now) return then(now)
      closeAsk()
      setNotice(c.access === 'private' ? CARD_HIDDEN : CARD_GONE)
    }

    // « Rejoindre » d'une carte : le code se pose dans le champ ; le prénom manquant se demande comme d'habitude.
    // Sans code (le sien), `via` attend avec lui : « Jouer » reprend où le toucher s'est arrêté.
    function joinCode(code, via) {
      if (state.wanted || state.joined) return
      knownName()
      const kept = store.get('seat')
      if (!code && via && kept && kept.id === via) code = cleanCode(kept.code)
      view.code.value = code
      state.code = code
      state.via = via || ''
      renderCode()
      requestJoin(true)
    }

    // « Regarder » d'une carte : spectateur sans place (join watch, §21.4, §40.5 point 2), sans prénom exigé.
    function watchCode(code, via) {
      if (state.wanted || state.joined) return
      view.code.value = code
      state.code = code
      state.via = via || ''
      renderCode()
      state.name = cleanName(view.name.value) || 'Visionneur'
      state.wanted = true
      quality.watching = 'ask'
      setNotice('')
      setBusy('Connexion…')
      pollGroups()
      if (state.linkUp) sendJoin()
      else openLink()
    }

    function wireGroup() {
      view.grpLeave.addEventListener('click', () => {
        // 2.13.3 (E19) : même question que par la croix ; le bouton écrit reste sur la page d'attente, qui a la place.
        if (inGroup()) openExit('leave')
      })
      view.overGrid.addEventListener('click', () => {
        const g = group.now
        if (state.pre && isLead() && g && g.kind === 'group' && !g.opts.one) sendPick('grid', true)
      })
      document.addEventListener('visibilitychange', pollGroups)
    }

    function onJoined(msg) {
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      // §92 : une place s'est libérée ; ce téléphone redevient une manette, et l'image se ferme, sauf en pleine partie : il
      //   ne jouera qu'à la suivante (applyPhase la ferme alors).
      const called = quality.next
      quality.keptView = called && msg.wait === true && (quality.phase === 'countdown' || quality.phase === 'playing')
      if (called) stopWatch(quality.keptView)
      // NOTE 2026-12 (2.13.1, S12) : le bon code tapé dans la fenêtre d'une carte : la fenêtre se ferme.
      closeAsk()
      state.pendingGame = undefined
      // NOTE 2026-12 (2.13.3, E46, PROTOCOL §84) : `joined` peut revenir sur un lien resté ouvert, pour une autre place du
      //   même groupe (compte réuni à sa place, ou séparé à la déconnexion). Rien de la place d'avant ne suit : choix en
      //   file, perso en cours, écran privé, et le lien direct, que l'écran range par place.
      const pidWas = state.joined ? state.pid : null
      const moved = pidWas !== null && Number.isInteger(msg.pid) && msg.pid !== pidWas
      const pcWas = state.pc
      state.pc = msg.pc === true
      state.failAgain = false
      if (moved) {
        pan.stop()
        closeSheet()
        dropPicks()
        for (const k of Object.keys(want)) delete want[k]
        castDrop()
        castUi.seenFor = castUi.lateFor = ''
        phoneScreen.clear()
        setInv(null)
        setDirect(false)
        claim.later = false
      }
      // Une autre salle, ou un relais redémarré, n'a peut-être pas la sauvegarde de ce siège : setGame la relit.
      pulledFor = ''
      // Vue d'avant la coupure (§45.3), relue plus bas : phase, ses données et le jeu, avant que setGame ne les change.
      const back = { phase: state.phase, data: state.phaseData, game: state.game ? state.game.id : '' }
      const endWas = !moved && state.phase === 'over' && state.played ? endKey(state.phaseData) : ''
      if (endWas) podiumWas = { code: state.code, game: back.game, end: endWas, result: state.result }
      // Une connexion neuve ne sait pas ce téléphone caché : watchAway le redira s'il l'est encore.
      if (document.hidden) quality.awaySent = false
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
      state.linkDownAt = 0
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
      // NOTE 2026-12-25 (D-462, §95) : entré sans code, le relais le dit à ce membre, pour inviter et revenir par son jeton.
      //   La carte touchée ne sert plus une fois assis : redite à la reconnexion, elle faisait refuser un code juste.
      if (cleanCode(msg.code).length === CODE_LENGTH) state.code = cleanCode(msg.code)
      state.via = ''
      const was = store.get('seat')
      const keptChef = was && was.code === state.code ? chefPid(was.chef) : null
      if (quality.chef === null && keptChef !== null) quality.chef = keptChef
      // v1.16 (S7) : `grp` marque une place de groupe : revenue sur un groupe disparu, elle ne retente qu'une minute.
      const seatKept = quality.chef === null ? { code: state.code, token: msg.token } : { code: state.code, token: msg.token, chef: quality.chef }
      if (msg.grp) seatKept.grp = true
      if (typeof msg.id === 'string' && GROUP_ID.test(msg.id)) seatKept.id = msg.id
      store.set('seat', seatKept)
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
      view.waitLabel.textContent = inTeam ? 'Ton équipe' : 'Tu es'
      paintSeat()
      renderTwin()

      // Groupe durable (§12.6) : joined.hc vaut false tant que l'écran de l'hôte est absent (une manette qui se reconnecte
      // pendant ce temps garde la surcouche) ; absent d'un relais plus ancien ou hors groupe, il ne change rien.
      setAway(msg.hc === false)
      applyMirrorOffer(msg)
      setDirect(msg.direct === true)
      // Le relais peut donner la phase seule ou le dernier message de phase entier.
      const phase = msg.phase && typeof msg.phase === 'object' ? msg.phase : { phase: msg.phase }
      // NOTE 2026-12 (2.13.2, chasse rf-manette-miroir D1 et D3, PROTOCOL §45.3) : le relais ne rend que le nom de la
      //   phase. Une reprise dans la même salle, à la même phase et au même jeu gardait sans cela un panneau d'avant-partie
      //   vide jusqu'à la redite de l'hôte, et en manche perdait pour de bon ligne d'équipe, coéquipiers et perso (rien ne
      //   les redit avant la phase suivante). Les données d'avant la coupure restent donc, sans le tour : un tour périmé
      //   réarmerait ou figerait les commandes, et l'hôte redit le tour frais (resendTurn). La redite de l'hôte les
      //   remplace ensuite ; une page rechargée (rien de gardé) ou une phase changée suit le chemin d'avant.
      const keep = typeof msg.phase === 'string' && msg.phase === back.phase && back.data && typeof back.data === 'object' &&
        was && was.code === state.code && (state.game ? state.game.id : '') === back.game
      // NOTE 2026-12-22 (revue fix-rf-manette-miroir) : sans `seconds` non plus : au décompte, runCount repartirait de 3
      //   alors que l'écran en est plus loin ; « Prêt ? » comme avant, jusqu'à la manche.
      applyPhase(typeof phase.phase === 'string' ? phase.phase : 'lobby', keep ? Object.assign({}, back.data, { turn: undefined, seconds: undefined }) : phase.data, true)
      // §22.4 : le relais 2.15.0 recalcule le plafond à la jonction ; celui de la phase gardée par le relais est trop
      // vieux pour être décompté, et un relais plus ancien ne dit rien : « Manche en cours ».
      setLeft(own(msg, 'left') ? msg.left : null)
      // §90 : ordinateurs du même compte prêts à afficher ; absent d'un relais d'avant, tout reste au téléphone.
      pan.set(msg.pan)
      // v1.14 (§23.7.3) : un relais qui connaît l'écran distant le dit (feat) ; la manette lui redit alors son compte à
      //   chaque place rendue (un relais redémarré l'a oublié), et lit les écrans déjà ouverts sur sa place.
      remote.feat = Array.isArray(msg.feat) && msg.feat.includes('scr')
      remote.n = preInt(msg.scr, 0, 64) ? msg.scr : 0
      // NOTE 2026-12-24 (2.13.3, E46, §84) : déconnecté ailleurs (page du compte, téléphone prêté), le jeton de la place
      //   rendait encore celle de l'hôte, donc son or à parier : sans compte, on le dit, et ce téléphone est un joueur de plus.
      // D-422 : de même pour une place à soi, dont le relais tient encore le compte d'avant (`who` vrai).
      remote.said = (state.pc || msg.who === true) && !player.google()
      remote.retried = false
      sayWho(false)
      renderRemote()
      // v1.16 (S7, §40.3) : un relais qui tient le groupe le dit dès la place rendue ; sans lui, écrans d'avant.
      if (msg.grp) applyGrp(msg.grp)
      else if (group.now) forgetGroup()
      if (moved || state.pc) wearSeat(moved, pcWas, msg.name)
      else if (called) toast('Une place s’est libérée : c’est à toi')
      // Redit à chaque place rendue : un relais redémarré a tout oublié (D-404).
      if (face.pass) relayWrite('face', { t: 'fac', k: face.pass }, face.pass)
      // Serveur endormi à l'ouverture de la page : il répond, puisque le relais, c'est lui.
      knowPhone()
      // 2.13.3 (E17, §70.2) : place rendue, l'écran a pu perdre les réglages de son hôte, ou garder un geste non accusé.
      syncCfg(true)
      // Une saisie ouverte avant la coupure se referme ; l'hôte rouvre aussitôt (pj) celle qui l'est encore (§13.2).
      askPanel.suspend()
      // S21 (§45.5) : « Revanche » touchée pendant la reprise part maintenant, si l'écran est encore au podium.
      const held = heldRematch
      heldRematch = null
      if (held && Date.now() - held.at < PICK_HOLD_MS && state.phase === 'over') sendPick('rematch', held.v)
      sayQr()
    }

    // Place d'un compte retrouvée ou quittée (E46) : le pseudo est celui de la place, pas celui tapé ici, qui resterait
    // affiché au bandeau à côté d'une carte au nom de l'hôte.
    function wearSeat(moved, pcWas, said) {
      const mine = group.now ? group.now.members.find((m) => m.pid === state.pid) : null
      const name = cleanName(said) || (mine ? mine.name : '')
      if (name && name !== state.name) {
        state.name = name
        renderTwin()
      }
      if (state.pc && !pcWas) toast('C’est bien toi : ce téléphone est ta manette.')
      else if (moved) toast(pcWas ? 'Déconnecté : tu es un joueur de plus.' : 'Même compte : tu reprends ta place.')
    }

    function onRefused(code, of, msg) {
      // 2.14.0 (E52, §87) : choix d'un Skin refusé, jamais une place perdue : on reste dans la salle.
      if (of === 'cast' || code === 'SKIN_LOCKED') return skinRefused(msg)
      // v1.16 (S7, §40.3, §40.2) : refus d'un geste du groupe, jamais d'une place : on reste dans la salle.
      if (of === 'lead') {
        if (state.joined) toast('Il ne peut pas être l’hôte')
        return
      }
      if (state.joined && (of === 'group' || code === 'FROZEN' || code === 'GAME_LOCKED')) return
      // NOTE 2026-12 (avenant carrousel §7.3) : refus d'un renommage (`of: 'name'` ; un relais 2.12.0 ne le pose pas, d'où
      //   le renommage envoyé depuis moins de 3 s) : le joueur reste dans la salle, le message va sous le champ, sans
      //   focus (CH2). Avant, tout BAD_NAME renvoyait à « Rejoindre ».
      if (of === 'name' || (code === 'BAD_NAME' && state.joined && Date.now() - castUi.renameAt < CAST_RENAME_MS)) {
        if (castUi.cc) castUi.cc.renameRefused()
        return
      }
      // v1.16 (S7, §40.5) : un refus de groupe le dit (`watch` présent, vrai ou non, seulement dans un groupe).
      // NOTE 2026-12 (2.13.1, S12, §44) : code faux tapé dans la fenêtre d'une carte : la fenêtre reste ouverte et le
      //   dit sous le champ, rien ne repart seul (chaque essai coûte un jeton au frein de l'adresse).
      if (code === 'BAD_CODE' && group.ask) {
        const ask = group.ask
        leave()
        show('join')
        ask.showError('BAD_CODE')
        cardAgain(group.askCard, () => {})
        return
      }
      // Tout autre refus se lit sur la page : la fenêtre le cachait.
      closeAsk()
      // D-462 (§95) : le relais n'a pas reconnu ce compte : la fenêtre du code s'ouvre, au lieu d'accuser un code jamais tapé.
      if (code === 'BAD_CODE' && state.via && !state.code) {
        const c = group.list.find((x) => x.id === state.via)
        const watch = quality.watching !== ''
        if (watch) stopWatch()
        leave()
        show('join')
        if (c) cardAgain(c, (now) => joinCard(now, watch, true))
        else setNotice(CARD_HIDDEN)
        return
      }
      // NOTE 2026-12-25 : relais redémarré : qui regardait revient souvent avant l'écran du groupe. Il patiente comme un
      //   membre assis, au lieu de lire que le groupe n'existe plus ; en file, il garde sa demande de place.
      if (code === 'NO_ROOM' && quality.watching === 'on') {
        if (!state.lostSince) state.lostSince = Date.now()
        if (Date.now() - state.lostSince < GROUP_LOST_MS) {
          state.lostTries += 1
          quality.hostGone = true
          sayRank(quality.rank)
          clearTimeout(retryTimer)
          retryTimer = setTimeout(() => sendJoin(), Math.min(LOST_RETRY_MAX_MS, RETRY_MS * 2 ** Math.min(state.lostTries - 1, 3)))
          return
        }
      }
      const inGrp = Boolean(msg && typeof msg.watch === 'boolean') || code === 'WATCH_OFF'
      const mine = code === 'FULL' && Boolean(msg && msg.mine === true)
      const text = (mine && GROUP_ERRORS.MINE) || (inGrp && GROUP_ERRORS[code]) || ERRORS[code] || 'Le groupe a refusé la connexion.'
      // Q1-20 : 16 spectateurs déjà là (FULL d'un join watch) : on revient à l'attente d'une place, sans « Regarder ».
      const watchFull = code === 'FULL' && quality.watching !== ''
      if (quality.watching) stopWatch()
      // v1.16 (S7, §40.5) : groupe sans visionneurs : rien à attendre, le formulaire et la liste reviennent.
      if (code === 'WATCH_OFF') {
        leave()
        openCode()
        show('join')
        setNotice(text)
        return
      }
      if (code === 'FULL' || code === 'LOCKED') {
        // Une place ou la fin de manche peut arriver d'une seconde à l'autre : on retente sans redemander le geste.
        state.joined = false
        show('join')
        setNotice(watchFull ? 'Trop de monde regarde. Tu entres dès qu’une place se libère.' : text)
        // Q1-20 : au-delà de game.max, regarder plutôt qu'attendre sans rien voir. v1.16 (S7, §40.5) : un groupe dit
        //   lui-même si l'on peut regarder (`watch`), pour FULL comme pour LOCKED.
        view.watchGo.hidden = watchFull || mine || (inGrp ? msg.watch !== true : code !== 'FULL')
        setBusy('En attente…')
        clearTimeout(retryTimer)
        retryTimer = setTimeout(() => sendJoin(), RETRY_MS)
        return
      }
      // NOTE 2026-11 (§12.6) : relais redémarré pendant que l'hôte navigue : la manette, garée 10 s, recevait NO_ROOM et
      //   effaçait son jeton, et l'hôte revenu sous le même code retrouvait son groupe sans aucun joueur. Avec un jeton de
      //   cette salle, la manette le garde et retente pendant la grâce de l'hôte (LOST_ROOM_MS), de plus en plus
      //   lentement : chaque essai entame le crédit de l'adresse, partagée par tout le Wi-Fi (PROTOCOL §4).
      const seat = store.get('seat')
      if (code === 'NO_ROOM' && seat && seat.code === state.code && seat.token) {
        if (!state.lostSince) state.lostSince = Date.now()
        // v1.16 (S7, §40.7) : une place de groupe ne retente qu'une minute (relais redémarré : l'écran fait renaître la
        //   salle bien avant) ; au-delà, le groupe a brûlé : « Ce groupe est fermé. », puis la liste.
        if (seat.grp && Date.now() - state.lostSince >= GROUP_LOST_MS) {
          state.lostSince = 0
          state.lostTries = 0
          store.set('seat', null)
          leave()
          const bye = GROUP_BYES.burned
          showFail(bye.title, 'Il n’existe plus : son code ne sert plus.', bye)
          return
        }
        if (Date.now() - state.lostSince < LOST_ROOM_MS) {
          state.joined = false
          state.lostTries += 1
          show('join')
          setNotice('L’écran revient. Ta place est gardée.')
          setBusy('En attente…')
          clearTimeout(retryTimer)
          retryTimer = setTimeout(() => sendJoin(), Math.min(LOST_RETRY_MAX_MS, RETRY_MS * 2 ** Math.min(state.lostTries - 1, 3)))
          return
        }
      }
      state.lostSince = 0
      state.lostTries = 0
      if (code === 'NO_ROOM') store.set('seat', null)
      leave()
      show('join')
      setNotice(text)
      if (code !== 'BAD_NAME') openCode()
      // NOTE 2026-12-25 : un vieux lien ne sert plus : hors de l'adresse, il laisse voir la liste, « Ton groupe » en tête.
      if (code === 'NO_ROOM') {
        try { history.replaceState(null, '', location.pathname) } catch (err) { /* page sans historique */ }
        pollGroups()
      }
      // F2 : réponse du relais, hors de tout geste ; un geste récent (le toucher de « Jouer ») permet le focus.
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
      else if (msg.t === 'err') onRefused(msg.code, msg.of, msg)
      // v1.16 (S7, §40.3) : état du groupe, à chaque arrivée, départ, coupure, renommage ou passation.
      else if (msg.t === 'grp') applyGrp(msg)
      else if (msg.t === 'watching') onWatching(msg)
      else if (msg.t === 'rank') { if (quality.next) sayRank(msg.n) }
      else if (quality.watching === 'on' && (msg.t === 'phase' || msg.t === 'game' || msg.t === 'hc')) watchMoved(msg)
      else if (msg.t === 'phase') { if (state.joined) applyPhase(msg.phase, msg.data) }
      else if (msg.t === 'game') onGame(msg)
      else if (msg.t === 'rdy') onReadyAck(msg)
      else if (msg.t === 'skn') onSkins(msg)
      // v1.14 (§23.7.3) : réponse à `who`, et écrans distants ouverts sur la place (ou refusés par l'hôte).
      else if (msg.t === 'who') onWho(msg)
      else if (msg.t === 'find' || msg.t === 'found') { if (refound && state.joined) refound.on(msg) }
      else if (msg.t === 'scr') onScr(msg)
      else if (msg.t === 'pan') { if (state.joined || quality.watching === 'on') pan.hear(msg) }
      // Groupe durable (§12.6) : l'écran de l'hôte part (on: false) ou revient (on: true) ; la place reste gardée.
      else if (msg.t === 'hc') { if (state.joined && typeof msg.on === 'boolean') setAway(!msg.on) }
      // Lien direct (§14.2) : la négociation appartient au module, qui ignore ce qui ne le concerne pas.
      else if (msg.t === 'rtc') { if (state.direct) state.direct.onRelay(msg) }
      // Miroir : le texte d passe tel quel à v.html, qui seule sait le lire (§9.3).
      else if (msg.t === 'mir') mirror.feed(msg.d)
      else if (msg.t === 'm' && msg.m) {
        if (msg.m.k === 'tell') onTell(msg.m.text, msg.m.art)
        else if (msg.m.k === 'cause') onCause(msg.m)
        else if (msg.m.k === 'pause') onPause(msg.m)
        // 2.13.1 (S18, PROTOCOL §48.4) : commandes inversées de cette place, reste en secondes ou en tours.
        else if (msg.m.k === 'inv') onInv(msg.m)
        else if (msg.m.k === 'ask') onAsk(msg.m)
        // 2.14.0 (D-411, PROTOCOL §68.1) : geste de l'hôte refusé par l'écran (une IA après les Équipes), dit en une phrase.
        else if (msg.m.k === 'non') { if (typeof msg.m.text === 'string' && msg.m.text) toast(msg.m.text.slice(0, 80)) }
        // 2.14.1 (D-443, PROTOCOL §91.1) : QR code refermé à l'écran du groupe, la feuille se ferme avec lui.
        else if (msg.m.k === 'qr') { if (inviteOpen()) closeSheet() }
        // Un siège en attente n'a pas d'écran privé (§12.4) : une image qui lui arriverait reste cachée.
        else if (msg.m.k === 'screen') {
          if (state.bench) phoneScreen.clear()
          else phoneScreen.show(msg.m.pic)
          renderScreens()
        }
        // §17.5 : nouvelle sauvegarde de la fin de manche, vers le serveur (joueur connecté seulement).
        else if (msg.m.k === 'save') { savLate = ''; if (msg.m.n) pushMove(msg.m); else pushSave(msg.m.d) }
        // 2.13.3 (E17, §70) : réglages changés par l'hôte, à l'écran ou ici ; ce téléphone les garde.
        else if (msg.m.k === 'cfg') { if (cfg) cfg.onHost(msg.m) }
        else if (msg.m.k === 'kept') onKept(msg.m)
        else if (msg.m.k === 'session') pushSession(msg.m)
        else if (msg.m.k === 'rumble') shake(Math.max(0, Math.min(RUMBLE_MAX_MS, Number(msg.m.ms) || 0)))
        else if (msg.m.k === 'score') {
          // Seul qui a joué la manche reçoit son score : l'écran de fin s'affiche alors, même déjà passé au banc.
          // NOTE 2026-12-25 (D-457) : place et issue se lisent dans data.end seul ; rank, tie et won de cette ligne restent
          //   écrits par l'écran pour les manettes d'avant.
          state.result = { score: msg.m.score, award: cleanAward(msg.m.award) }
          if (Number.isInteger(msg.m.vd) && Math.abs(msg.m.vd) <= 1) state.result.vd = msg.m.vd
          // v1.16 (§30.3) : points faux, l'écran tait les points ; bilan, la ligne de ce joueur.
          state.result.points = msg.m.points !== false
          state.result.bilan = readRecap(msg.m.bilan)
          state.rematchMine = false
          state.rematchAt = 0
          state.gradeBuzzed = false
          state.played = true
          if (state.phase === 'over') applyPhase('over', state.phaseData)
        }
      } else if (msg.t === 'bye') {
        // v1.16 (S7, §40.3, §40.7) : dans un groupe, ses mots (« Ce groupe est fermé. ») et la liste des groupes ensuite.
        // NOTE 2026-12 (2.13.2) : `lost` arrive souvent à une page rechargée, avant tout `grp` : ses mots quand même.
        const byes = group.now || own(GROUP_BYES, msg.reason) && (msg.reason === 'left' || msg.reason === 'burned' || msg.reason === 'lost') ? GROUP_BYES : BYES
        // NOTE 2026-12 (2.13.2, chasse manette C5) : retiré alors qu'il était le dernier membre, le groupe brûle aussitôt
        //   (§40.7 règle 2) : « Rejoindre à nouveau » menait à « Groupe introuvable » ; mots et liste d'un groupe fermé.
        const bye = msg.reason === 'kicked' && msg.closed === true ? GROUP_BYES.kicked_closed
          : msg.reason === 'left' && state.pc ? GROUP_BYES.left_pc
          : own(byes, msg.reason) ? byes[msg.reason] : BYE_OTHER
        // Le code et le prénom servent à « Rejoindre à nouveau » : seul `forget` (salle disparue) efface le code.
        store.set('seat', null)
        leave()
        showFail(bye.title, bye.text, bye)
      }
    }

    // Numéro du dernier essai : un lien refait pendant l'attente de la preuve n'envoie pas deux `join`.
    let joinTry = 0
    // NOTE 2026-12-25 (D-462, §95) : retour sans code : `k` ou `f` est la seule clé. Attendue 1,5 s, elle manquait sur un
    //   réseau lent, et la fenêtre du code s'ouvrait sur son propre groupe. Redemandée tant que le serveur tarde ; `f` seul
    //   suffit après PROOF_WAIT_MS. Faux : aucune réponse en KEY_WAIT_MS. Un compte refusé pour de bon passe : le relais juge.
    async function waitKey(alive) {
      const since = Date.now()
      while (alive() && player.current()) {
        const google = player.google()
        if (google ? proofGood() || (face.pass && Date.now() - since >= PROOF_WAIT_MS) : face.pass) return true
        if (Date.now() - since > KEY_WAIT_MS) return false
        const pause = new Promise((resolve) => setTimeout(resolve, PROOF_WAIT_MS))
        const again = await Promise.race([(google ? getProof().then(() => !proofGood()) : faceRead()), pause.then(() => true)])
        if (!again) return true
        await pause
      }
      return true
    }
    function noAnswer() {
      closeAsk()
      leave()
      setNotice('Le serveur ne répond pas. Réessaie.')
    }
    function sendJoin(proofSeen) {
      if (!state.wanted || !state.linkUp) return
      const seat = store.get('seat')
      // NOTE 2026-12 (2.13.3, E46, §84) : le compte part avec la demande, pour arriver droit dans sa place, avant « Complet »
      //   et « Manche en cours ». Une place gardée (jeton) n'attend pas la preuve : une coupure en manche doit se refermer
      //   aussitôt ; sauf « Reprendre ici », dont le jeton est mort quand un autre appareil du compte a pris la place.
      const kept = Boolean(seat && seat.code === state.code && seat.token)
      const attempt = ++joinTry
      // D-462 (§95) : sans code, le compte est la seule clé : on l'attend toujours, celui d'un téléphone reconnu compris.
      const bare = !state.code && state.via !== ''
      if (proofSeen !== true && bare) {
        waitKey(() => attempt === joinTry && state.wanted).then((ok) => {
          if (attempt !== joinTry || !state.wanted) return
          if (ok) sendJoin(true)
          else { noAnswer(); show('join') }
        })
        return
      }
      if (proofSeen !== true && player.google() && !proofGood() && Date.now() - proofMissedAt > PROOF_AGAIN_MS && !quality.watching && (!kept || state.failAgain)) {
        Promise.race([getProof(), new Promise((resolve) => setTimeout(resolve, PROOF_WAIT_MS))])
          .then(() => { if (attempt === joinTry) sendJoin(true) })
        return
      }
      const msg = { t: 'join', code: state.code, name: state.name }
      // NOTE 2026-12 (2.13.1, S12, PROTOCOL §44) : carte de la liste touchée ; sans code, elle dit seule la salle (§95).
      if (state.via) msg.via = state.via
      if (player.google() && proofGood()) msg.k = remote.proof.k
      if (face.pass) msg.f = face.pass
      // Q1-20 : spectateur (aussi au retour d'une coupure) : sans jeton, le relais ne donne aucun siège.
      if (quality.watching && !quality.next) {
        msg.watch = true
        state.link.send(msg)
        return
      }
      // §92 : complet, on regarde en attendant sa place, au lieu d'un refus.
      msg.look = true
      // Le jeton rend sa place (numéro, couleur, score) au joueur qui revient après une coupure ou un rechargement.
      if (kept) msg.token = seat.token
      state.link.send(msg)
    }

    function openLink() {
      if (state.link) return
      if (!globalThis.ArcadianRelay) {
        setBusy('')
        setNotice('Page mal chargée. Recharge-la.')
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
        noAnswer()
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
          // NOTE 2026-12 (2.13.2, chasse manette C3) : lien revenu, « Quitter le groupe » se rallume (le `join` part avant).
          if (groupSheet() && state.joined) sheetUi.update()
        },
        onMessage(msg) {
          if (id === linkId) onMessage(msg)
        },
        onClose(e) {
          if (id !== linkId) return
          // NOTE 2026-12 (2.13.2, chasse manette C1) : fermeture finale (4001) sans `bye` : le client a renoncé
          //   (retire), aucune reprise ne viendra. Le seul cas du relais est `replaced` (même place reprise par un autre
          //   onglet ou une autre appli) ; la manette disait « Connexion perdue. Reconnexion… » pour toujours. Un `bye`
          //   du relais ne convenait pas : son gestionnaire efface le jeton du stockage partagé avec le nouvel onglet.
          //   Le jeton reste : « Reprendre ici » rend la place à cet onglet. Les fermetures voulues (leave, après un
          //   `bye`) n'arrivent pas ici, leave() change linkId avant de fermer.
          if (e && e.final && (state.joined || state.wanted)) {
            const moved = e.reason === 'replaced'
            leave()
            showFail(moved ? 'Manette ouverte ailleurs' : 'Connexion fermée',
              // 2.13.3 (E46) : un compte = un joueur ; l'autre appareil est souvent un second téléphone du même compte.
              moved ? 'Tu joues déjà sur un autre appareil.'
                : '', { again: true, calm: moved })
            if (moved) view.failGo.textContent = 'Reprendre ici'
            return
          }
          state.linkUp = false
          foundSync()
          // §90 : le relais ferme de son côté ; ce qu'on lisait à l'ordinateur revient ici, et y retourne au joined.
          pan.set(0)
          // NOTE 2026-12 (2.13.2, chasse manette C3) : « Quitter le groupe » se grise lien coupé (buildExit).
          if (groupSheet() && state.joined) sheetUi.update()
          // 2026-12 (§14.2 pas 7) : plus de place tenue jusqu'au joined suivant. Une tentative du lien direct s'arrête
          // sans échec compté (pause), un canal ouvert le reste ; pause(inPlay()) au joined suivant (applyPhase).
          state.seated = false
          if (state.direct) {
            state.direct.pause(true)
            if (!state.direct.isOpen) state.directTrying = false
            renderDirect()
          }
          state.linkDownAt = Date.now()
          // NOTE 2026-12 (2.13.1, S21, §45.4) : canal vivant en manche, l'émetteur continue ; canalAlone tranche à chaque
          //   envoi et le fait taire de lui-même au bout de CANAL_ALONE_MS.
          if (!canalAlone()) sender.pause()
          if (state.joined) root.dataset.link = 'down'
          // Le retour (joined) se fait peut-être sur un autre réseau : signal 3 du lien direct (§14.2 pas 7, applyPhase).
          // NOTE 2026-12 (2.13.1, S21) : pas si le canal vit encore ; sa réparation relançait ICE en pleine manche, juste
          //   après la coupure.
          if (state.joined && !canalAlone()) state.directCut = true
        },
      })
    }

    // Quitte la salle pour de bon : plus de reconnexion automatique, plus d'entrées.
    function leave() {
      pan.stop()
      pan.set(0)
      if (refound) refound.drop()
      clearTimeout(retryTimer)
      clearTimeout(slowTimer)
      // NOTE 2026-12 (2.13.1, S12) : la carte visée (`via`) ne suit pas dans une autre tentative.
      state.via = ''
      state.wanted = false
      state.joined = false
      state.pc = false
      claim.later = false
      state.pendingGame = undefined
      state.away = false
      root.dataset.away = 'off'
      // v1.10 : ni pause, ni relevé, ni absence, ni spectateur ne suivent hors de la salle.
      stopPartie()
      setInv(null)
      // NOTE 2026-12-25 (2.14.2) : le bilan non plus ; revenu au podium d'après, on lisait l'ancien comme le sien.
      Object.assign(state, { result: null, end: null, record: false, played: false, saw: false })
      // NOTE 2026-12 (2.13.1, AV-27) : après « Quitter le groupe », un message du jeu (« TU AS TROP CAMPÉ ») ou l'annonce
      //   d'un niveau restaient posés sur l'écran de sortie : surcouches de la racine, ils ne suivent pas hors de la salle.
      hideTell()
      hideStage()
      haltInput()
      dropReady()
      state.readyOk = false
      if (state.trial) state.trial.setEnabled(false)
      setLandscape(false)
      stopLegends()
      clearInterval(countTimer)
      countTimer = 0
      setTour(null)
      // Avant-partie (§18) : couronne, étape et choix en attente ne suivent pas dans une autre salle.
      // v1.16 (S7) : le groupe non plus (hôte, membres, confirmation ouverte, jeu demandé).
      forgetGroup()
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
      // D-462 (§95) : la carte d'un de ses groupes attend sans code (joinCode) ; un code commencé à la main l'a oubliée.
      if (state.code.length < CODE_LENGTH && (state.code || !state.via)) {
        // NOTE 2026-12 (2.13.2, VAGUE-2 §30) : avec la liste, le code n'est qu'un recours (groupe avec code ou privé).
        setNotice(groupsWanted() ? 'Choisis un groupe ou tape son code' : 'Tape les 4 lettres du code')
        callField(view.code, gesture === true)
        return
      }
      if (!state.name) {
        setNotice('Écris ton pseudo')
        callField(view.name, gesture === true)
        return
      }
      store.set('name', state.name)
      setNotice('')
      setBusy('Connexion…')
      state.wanted = true
      keepAwake()
      if (state.linkUp) sendJoin()
      else openLink()
    }

    view.code.addEventListener('input', () => {
      cancelPending()
      state.via = ''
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
      openCode()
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
    // NOTE 2026-12 (2.13, SPEC §28.5) : « Comment jouer » de la pause ouvre ou ferme le but, les touches et les astuces.
    view.pauseHow.addEventListener('click', () => openHow(view.pause.dataset.how !== 'on'))
    // v1.14 (§23.5) : « Joueurs » ouvre la vue, la retouche la ferme.
    view.playersGo.addEventListener('click', () => (sheetUi && sheetUi.kind === 'players' ? closeSheet() : openPlayers()))
    // 2.13.3 (E19) : la croix, et le plein écran repris depuis « ? » (un geste : le navigateur l'exige).
    view.inviteGo.addEventListener('click', () => (inviteOpen() ? closeSheet() : openInvite()))
    view.exitGo.addEventListener('click', () => (exitOpen() ? closeSheet() : openExit()))
    view.helpFull.addEventListener('click', goImmersive)
    document.addEventListener('fullscreenchange', renderFull)
    renderFull()
    // v1.15, perso (§28.12) : « Mon perso » ouvre la grille, la retouche la ferme.
    view.castGo.addEventListener('click', () => (sheetUi && sheetUi.kind === 'cast' ? closeSheet() : openCast()))
    // v1.14 (§23.7.3) : écran distant, dans le panneau « ? ».
    view.remoteGo.addEventListener('click', () => { remote.shown = !remote.shown; renderRemote() })
    view.remoteHide.addEventListener('click', () => { remote.shown = false; renderRemote() })
    view.remoteAllow.addEventListener('click', () => {
      const on = !remoteAllowed()
      setRemoteAllowed(on)
      sayWho(false)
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
    // NOTE 2026-12 (2.13.1, S36, PROTOCOL §53) : Rejouer = pick replay (le go du podium ramène désormais au groupe) ;
    //   le retour au groupe garde `back`, compris par l'écran d'avant comme par le neuf.
    view.overReplay.addEventListener('click', () => { if (state.pre && isChef()) choose('replay', true, state.pre.step) })
    view.overLobby.addEventListener('click', () => { if (state.pre && isChef()) choose('back', state.pre.step, state.pre.step) })
    // v1.16 (§30.4) : le vote se voit tout de suite ; data.pre.rematch le confirme ou le défait.
    view.overRematch.addEventListener('click', () => {
      const on = !recapVoted()
      if (sendPick('rematch', on)) { state.rematchMine = on; state.rematchAt = Date.now(); renderRecap() }
    })
    view.overRemode.addEventListener('click', () => { if (state.pre && isChef()) sendPick('remode', true) })
    // v1.12 et v1.13 (§22.3, §22.4) : émotes et « Passer mon tour ».
    view.emotes.forEach(({ b }, i) => b.addEventListener('click', () => sendEmote(i)))
    view.skip.addEventListener('click', toggleSkip)
    // §22.6 : le doigt du chef posé sur une tuile, ou le focus d'un clavier ; relâché, la tuile au focus reste visée.
    holdTaps(root)
    root.addEventListener('pointerdown', (e) => aim(aimIndex(e.target)), true)
    for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, () => aim(aimIndex(document.activeElement)), true)
    root.addEventListener('focusin', (e) => aim(aimIndex(e.target)))
    root.addEventListener('focusout', (e) => aim(aimIndex(e.relatedTarget)))
    // v1.9 : la feuille de valeurs se ferme par son bouton, par le fond, ou par la touche Échap d'un clavier.
    for (const node of [view.sheetClose, view.sheetShade, view.sheetX]) node.addEventListener('click', closeSheet)
    // NOTE 2026-12 (carrousel des persos) : une touche déjà prise par le carrousel (Échap y revient d'un cran) est laissée.
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetUi && !e.defaultPrevented) closeSheet() })
    // Sauvegarde du joueur (§17.5) : le bouton de Google appelle lui-même signIn (renderSave) ; rien ne part au jeu.
    view.saveDev.addEventListener('click', byDev)
    view.saveCompte.addEventListener('click', () => openAccount(true))
    view.saveGo.addEventListener('click', () => openAccount(false))
    view.accountGo.addEventListener('click', () => { closeHelp(); openAccount(false) })
    view.saveGuest.addEventListener('click', () => setGuest(true))
    view.saveBack.addEventListener('click', () => setGuest(false))
    view.saveMore.addEventListener('click', () => {
      state.saveOpen = true
      renderSave()
    })
    // Aussi « Changer de compte » de la connexion (§88).
    function signOut() {
      if (state.signing) return
      // Ce qui est dû au compte part sous son jeton, pris avant l'oubli ; manqué, il attend sa prochaine connexion ici.
      if (player.owes()) player.flushOutbox()
      // v1.14 (§23.7.3) : « Se déconnecter » fait aussi oublier le compte au relais (who null).
      forgetWho()
      player.forget()
      signedAs = ''
      if (cfg) cfg.leave()
      state.saveMsg = ''
      syncCfg()
      // §17.5 : le relais oublie la sauvegarde du siège. D-422 : le compte du téléphone, le même qu'avant, prend la suite
      //   aussitôt, ou à la fin de la manche ; « invité jusqu'au jeu suivant » DEPRECATED 2026-12.
      if (saving()) sendSave(null)
      renderSave()
      renderRemote()
      takeOver()
    }
    view.saveOut.addEventListener('click', signOut)
    wireQuality()
    wirePartie()
    wireGroup()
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
    // 2.14.4 (D-483) : on entre au plein écran par l'aide « ? », parfois en pleine manche : le verrou couché, refusé dans
    //   l'onglet, se redemande alors ; en sortant, le navigateur l'a déjà levé.
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement) landscapeLocked = false
      else if (root.dataset.screen === 'play' && inPlay() && state.deck && !askPanel.isOpen()) setLandscape(state.deck.wide)
    })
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
    // NOTE 2026-12-22 (2.13.2, captures 55 et 56, clé fin-telephone) : le podium debout tient sur un écran
    //   (controller.css) ; s'il déborde quand même (quatre titres), il défile au lieu de cacher ses boutons.
    // NOTE 2026-12 (2.13.3, E12) : la fenêtre des chances aussi (odds.js) ; absente d'ici, ses malus et « Rien » restaient
    //   sous le bas d'un petit écran, hors d'atteinte.
    const scrollable = () => '.pad-ask, .pad-card, .pad-sheet__body, .pad-help__box, .pad-pause__box, .pad-over, .odds__body'
      + (root.dataset.text ? ', .pad-wait, .pad-bench, .pad-fail' : '')
      // v1.16 (S7) : l'attente d'un groupe porte la liste des membres et la grille des jeux de l'hôte : elle défile.
      + (root.dataset.grp ? ', .pad-wait' : '')
    document.addEventListener('touchmove', (e) => {
      if (root.dataset.screen !== 'join' && !(e.target instanceof Element && e.target.closest(scrollable()))) e.preventDefault()
    }, { passive: false })
    // Un onglet caché ne reçoit plus les relâchements : sans ça, un bouton resterait enfoncé côté jeu.
    document.addEventListener('visibilitychange', () => {
      // Q1-16 : caché plus de 3 s en manche, l'hôte l'apprend (away) ; revenu, il l'apprend aussi.
      watchAway()
      if (document.hidden) {
        // 2.13.3 (E17) : téléphone rangé juste après un réglage : il part au serveur sans attendre.
        if (cfg) cfg.flush()
        haltInput()
        if (state.trial) state.trial.setEnabled(false)
      } else {
        if (state.wanted) keepAwake(true)
        armInput()
        if (root.dataset.screen === 'brief') applyBriefStep()
        // Le réseau a pu changer pendant l'absence (Wi-Fi rejoint par Réglages, sur iPhone) : signal 2, réparation du
        // canal ouvert ou relance du canal fermé (netSignal) ; l'état LNA du relevé &net=1 est relu.
        netSignal(2)
        if (netWatch) readLna()
        otherTab()
      }
    })
    // §14.2 pas 7 : réseau retrouvé ou changé (de la 4G au Wi-Fi de l'écran) : signal 1, canal ouvert ou non, en toutes
    // phases (netSignal). Relais coupé, c'est le joined du retour qui s'en charge (directCut, applyPhase).
    window.addEventListener('online', () => { netSignal(1); if (player.owes()) writeOwed(lastMove) })
    // 2.13.3 (§77.4) : une partie finie hors réseau, page fermée aussitôt, s'écrit à la première ouverture de la manette.
    if (player.owes()) writeOwed('')
    if (navigator.connection && typeof navigator.connection.addEventListener === 'function') {
      navigator.connection.addEventListener('change', () => netSignal(1))
    }
    // Page reprise du cache de l'historique (retour arrière, onglet rouvert) : visibilitychange n'y est pas garanti.
    window.addEventListener('pageshow', () => { if (document.visibilityState === 'visible') { if (state.wanted) keepAwake(true); netSignal(2); otherTab() } })
    window.addEventListener('storage', (e) => { if (e.key === PLAYER_KEY || e.key === null) otherTab() })
    // Un toucher vaut geste : le verrou de veille, perdu (écran éteint, autre application) ou refusé hors geste, y revient.
    document.addEventListener('pointerup', () => { if (state.wanted) keepAwake() }, { passive: true })

    // Son Skin au bandeau, une fois chargé : introuvable, le bandeau garde le seul pseudo. NOTE 2026-12 (2.14.0, E52, §87) :
    //   la photo du compte est partie, du bandeau comme du join (`avatar`) ; plus d'attente de GET /me avant de rejoindre.
    function showFace(url) {
      if (view.whoFace.getAttribute('src') === (url || null)) return
      view.whoFace.hidden = true
      if (url) view.whoFace.src = url
      else view.whoFace.removeAttribute('src')
    }
    view.whoFace.addEventListener('load', () => { view.whoFace.hidden = false })
    view.whoFace.addEventListener('error', () => { view.whoFace.hidden = true })

    root.dataset.screen = 'join'
    root.dataset.link = 'up'
    // v1.9 : adresse du QR d'un jeu officiel (g=<slug>) : la page Rejoindre prend ses couleurs dès l'index lu.
    reserveJoin()
    showIf(view.inApp, IN_APP_UA.test(navigator.userAgent || ''))
    if (joinSlug) wantIndex()
    renderScreens()
    if (state.code.length === CODE_LENGTH) {
      view.join.dataset.scan = 'on'
      view.joinTitle.textContent = word('Group', 'Groupe') + ' ' + state.code
    }
    joinSign = signForm(view.sign, { toggled: (open) => { view.join.dataset.sign = open ? 'on' : 'off' } })
    renderSign()
    knowPhone()
    view.code.value = state.code
    // NOTE 2026-12 (2.14.0, D-401) : déjà connecté (par le site, par exemple) mais jamais entré d'ici : son nom est proposé,
    //   comme après une connexion faite sur cette page ; avant, « Jouer » lui demandait un pseudo.
    view.name.value = state.name || cleanName((player.google() || {}).name || '')
    renderCode()
    const seat = store.get('seat')
    if (state.name && state.code.length === CODE_LENGTH && seat && seat.code === state.code) requestJoin(false)
    // NOTE 2026-12 (2.13.2, VAGUE-2 §30) : sans code dans l'adresse, on ne désigne jamais les cases du code : la liste
    //   des groupes ouverts est le chemin d'un groupe public, sans rien taper ; seul le prénom manquant est désigné.
    else if (state.code.length < CODE_LENGTH && !groupsWanted()) callField(view.code, false)
    else if (!view.name.value) callField(view.name, false)
    // v1.16 (S7, §40.6) : sans code dans l'adresse, la liste des groupes ouverts sous le prénom.
    pollGroups()
  }

  globalThis.ArcadianController = { mount }
})()
