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
   premier RTCPeerConnection et attente d'envoi.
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
   Invariants : on ne se fie pas à l'hôte (textes, couleurs et images bornés) ; sans data.turn, sans image privée et sans
   joined.mirror, le téléphone reste une simple manette ; sans data.stage, data.outcome ni data.record, l'écran est celui
   de la manche chacun pour soi ; sans session, rien ne change ; le bandeau montre toujours le
   pseudo du joueur à sa couleur (SPEC B6). Vrais téléphones (docs/ESSAI-REEL.md) : sans vibreur (iPhone), une secousse
   allume un cadre (classe is-shake) ; sans stockage, la place se garde en mémoire de page ; plein écran, verrou de veille
   et paysage forcé sont des bonus, leur absence ou leur refus ne bloque jamais la manette.
   Testé par : scripts/test-e2e.js, scripts/test-e2e-phone.js (tour, tous ensemble, profil, écran privé, aventure
   coopérative), scripts/test-e2e-mirror.js (miroir),
   et captures puppeteer en portrait 360 × 640 et en paysage 844 × 390. */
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
  const TELL_MS = 2600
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
    next: 'Ensuite, l’hôte choisit : revanche, autre jeu ou salon.',
  }
  // Légendes des schémas de la fiche (web/js/filter-art.js) : deux ou trois mots, lus sous une scène de 76 px.
  const SCENE_CAPTIONS = {
    goal: { versus: 'Chacun pour soi', coop: 'Tous ensemble' },
    format: { round: 'Manche courte', adventure: 'Aventure', survival: 'Survie', match: 'Match' },
    mode: { realtime: 'Temps réel', turns: 'Tour par tour', mixed: 'Mixte' },
  }
  const DIR_NAMES = { dpad: 'Croix', stick: 'Joystick', lr: 'Flèches' }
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
    FULL: 'La salle est pleine. Tu entres dès qu’une place se libère.',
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
      radius: num(raw.radius, lim.RADIUS, lim.DEFAULT_RADIUS), border: num(raw.border, lim.BORDER, lim.DEFAULT_BORDER) }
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
  const PRE_STEPS = ['accueil', 'mode', 'reglages', 'mises', 'pret']
  // Mêmes noms d'étape que le bandeau de l'écran (STEP_LABELS de shell.js).
  const PRE_STEP_NAMES = { accueil: 'Accueil', mode: 'Mode de jeu', reglages: 'Réglages', mises: 'Mises', pret: 'Prêts ?' }
  // Clé d'option, la même partout (règle J1 du noyau, relais, hôte) : `botLevel` en est une.
  const PRE_KEY = /^[a-z][a-zA-Z0-9]{0,15}$/
  const PRE_PID = /^\d{1,3}$/
  // Formes de `pick` (§18) : seize options au plus, texte de 24 caractères au plus. L'hôte borne un libellé d'option à
  // 40 caractères et une liste de choix à 32 (preOptDefs de shell.js).
  const PRE_OPTS_MAX = 16
  const PRE_TEXT_MAX = 24
  const PRE_LABEL_MAX = 40
  const PRE_CHOICES_MAX = 32
  const PRE_VARIANTS_MAX = 8
  const PRE_NUM_MAX = 1e9
  // NOTE 2026-11 (contre-relecture 9, n° 2) : bet.count fixe la longueur de la boucle de preGains ; borné à 1e9, un hôte
  //   hostile gelait puis faisait planter l'onglet. Pas plus de miseurs que de places : players.max vaut 8 au plus hors
  //   foule (règle A4 du noyau), et une foule ne mise jamais (W4). Recopié du noyau, qui ne l'exporte pas.
  const PRE_BETTORS_MAX = 8
  const PRE_OPT_TYPES = ['range', 'toggle', 'choice', 'color', 'text']
  // Décision 3 du contrat : la mise commune bouge par −100, −10, −1, +1, +10, +100 (`pick` bet, de −100 à 100).
  const PRE_BET_STEPS = [-100, -10, -1, 1, 10, 100]
  const POT_NAMES = { rangs: 'par rangs', gagnant: 'au gagnant' }
  // NOTE 2026-11 : `pre` ne porte pas la répartition de la cagnotte. La manette reprend la table de Boom Royal
  //   (MET_POT_SHARES : part en % de chaque rang selon le nombre de miseurs), seul jeu à mises au 2026-11-29. Copie à
  //   tenir égale, ou à remplacer par une table envoyée par l'hôte.
  const POT_SHARES = [[100], [100, 0], [80, 20, 0], [67, 23, 10, 0]]
  // Le relais refuse sans réponse plus de 4 `pick` par seconde et par siège (fenêtre fixe) : 4 au plus par 1,15 s ici,
  // la marge couvrant la gigue du réseau ; au-delà de 12 en attente, le geste est ignoré.
  const PICK_BURST = 4
  const PICK_WINDOW_MS = 1150
  const PICK_QUEUE_MAX = 12
  // Un choix touché s'affiche aussitôt ; l'hôte a 1,5 s pour le confirmer en redisant la phase, sinon sa valeur revient.
  const PICK_WANT_MS = 1500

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
    } else if (def.type === 'text') {
      def.max = preInt(raw.max, 1, PRE_TEXT_MAX) ? raw.max : PRE_TEXT_MAX
    } else if (def.type !== 'toggle') {
      const list = Array.isArray(raw.choices) ? raw.choices.slice(0, PRE_CHOICES_MAX) : []
      def.choices = list.filter((c) => typeof c === 'string' && c.length >= 1 && c.length <= PRE_TEXT_MAX)
        .map((c) => ({ v: c, label: preText(c, PRE_TEXT_MAX) })).filter((c) => c.label)
      if (def.type === 'choice' && !def.choices.length) return null
    }
    return def
  }

  // Valeur d'une option, gardée seulement si elle va avec sa définition.
  function preValue(def, v) {
    if (def.type === 'range') return preInt(v, def.min, def.max) ? v : undefined
    if (def.type === 'toggle') return typeof v === 'boolean' ? v : undefined
    if (def.type === 'text') return typeof v === 'string' && v.length <= def.max ? v : undefined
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

  function readPre(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !PRE_STEPS.includes(raw.step)) return null
    try {
      const pre = {
        step: raw.step, chef: preInt(raw.chef, 0, 999) ? raw.chef : null, variant: null, variants: [],
        optDefs: [], options: {}, bet: null, follow: {}, profiles: {},
      }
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
      if (b && typeof b === 'object' && preInt(b.max, 0, PRE_NUM_MAX) && preInt(b.amount, 0, PRE_NUM_MAX) && own(POT_NAMES, b.pot)
        && preInt(b.count, 0, PRE_BETTORS_MAX)) {
        pre.bet = { amount: b.amount, max: b.max, pot: b.pot, count: b.count }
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

  // Miseurs autres que ce téléphone : ceux que compte l'hôte (bet.count), moins ce téléphone s'il y est compté.
  // NOTE 2026-11 : profiles comprend le banc, qui ne mise pas ; les compter d'après lui faussait la cagnotte et les gains.
  const preOthers = (bet, counted) => Math.max(0, bet.count - (counted ? 1 : 0))

  // Gain net de chaque rang pour `count` miseurs à `amount` chacun : sa part de la cagnotte, moins sa mise.
  function preGains(amount, count, pot) {
    const out = []
    const table = POT_SHARES[Math.min(count, POT_SHARES.length) - 1]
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

  const goldText = (n) => Number(n).toLocaleString('fr-FR')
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

  // Ligne de faits de la fiche, chacun omis s'il manque : « 2 à 8 joueurs · 1 min 30 · Tour par tour, 8 s par tour ».
  function factsOf(info) {
    const facts = []
    const [min, max] = info.players || []
    if (min) facts.push(min === max ? max + (max > 1 ? ' joueurs' : ' joueur') : min + ' à ' + max + ' joueurs')
    if (info.secs) facts.push(durationText(info.secs))
    // Aucune scène ne dit le nombre de manches d'un match : la ligne le dit toujours (§17.3).
    if (info.rounds) {
      const [wins, most] = info.rounds
      facts.push('Premier à ' + wins + (wins > 1 ? ' manches' : ' manche') + (most > wins ? ', ' + most + ' au plus' : ''))
    }
    // Rythme, format et but se lisent dans les scènes (scenesOf) ; sans filter-art.js, la ligne les redit.
    if (!globalThis.ArcadianFilterArt) {
      if (info.mode === 'turns') facts.push(info.turn ? 'Tour par tour, ' + info.turn + ' s par tour' : 'Tour par tour')
      else if (info.mode === 'mixed') facts.push('Tours et moments tous ensemble')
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
    const mode = info.mode !== 'realtime' && info.turn ? SCENE_CAPTIONS.mode[info.mode] + ', ' + info.turn + ' s' : SCENE_CAPTIONS.mode[info.mode]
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
  function createDeck(host, controls, sender, labels, dirStyle) {
    const pads = globalThis.ArcadianPad
    const layout = pads.LAYOUTS[controls]
    const analog = typeof pads.analog === 'function' ? pads.analog(controls, dirStyle) : layout.dir === 'stick'
    const opts = {}
    if (labels) opts.labels = labels
    if (dirStyle) opts.dirStyle = dirStyle
    const pad = pads.mount(host, controls, (input) => {
      let mask = 0
      for (const name in KEY_BITS) if (input[name]) mask |= KEY_BITS[name]
      sender.set(input.x, input.y, mask, analog)
    }, opts)
    // Croix ou joystick d'un côté, boutons de l'autre : il faut les deux pouces, donc le téléphone couché.
    return { wide: Boolean(layout.dir && layout.keys), setEnabled: pad.setEnabled, destroy: pad.destroy }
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
        relaySend({ t: 'view', on: true })
      } else if (msg.t === 'need' && Date.now() - lastNeedAt >= NEED_GAP_MS) {
        lastNeedAt = Date.now()
        relaySend({ t: 'need' })
      } else if (msg.t === 'state' && MIRROR_STATES.includes(msg.state)) {
        box.dataset.state = msg.state
      }
    })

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
    // Qui est qui (SPEC B6) : le pseudo à la couleur du joueur, précédé de sa photo s'il est connecté (§10.6).
    const who = add(top, 'span', 'pad-top__who')
    // Chef de partie (§18) : une couronne devant la photo et le pseudo, posée par setPre.
    view.whoCrown = who.appendChild(crown('pad-top__crown'))
    view.whoFace = add(who, 'img', 'pad-top__face')
    Object.assign(view.whoFace, { alt: '', hidden: true, decoding: 'async' })
    view.whoName = add(who, 'span', 'pad-top__name')
    // Pastille du lien : rouge clignotante si le relais est coupé, cerclée quand le lien direct est ouvert (§14).
    view.dot = add(who, 'span', 'pad-top__dot')

    const join = add(root, 'section', 'pad-screen pad-join')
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

    const wait = add(root, 'section', 'pad-screen pad-wait')
    view.waitLabel = add(wait, 'p', 'pad-wait__label')
    view.waitColor = add(wait, 'p', 'pad-wait__color')
    view.waitName = add(wait, 'p', 'pad-wait__name')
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
    // Avant-partie (§18) : sous le titre, pour défiler avec la fiche sur un petit écran. Étape, couronne et phrase de
    // qui choisit, puis le corps de l'étape (renderPre). « Suivant » et « Retour » du chef sont des enfants directs de
    // la fiche, pour en prendre la largeur et la hauteur de bouton (.pad-card .btn) sans règle nouvelle.
    view.pre = add(card, 'div', 'pad-pre hidden')
    view.pre.setAttribute('role', 'group')
    view.pre.setAttribute('aria-label', 'Avant la partie')
    view.preStep = add(view.pre, 'p', 'pad-pre__step')
    const preHead = add(view.pre, 'p', 'pad-pre__head')
    view.preCrown = preHead.appendChild(crown('pad-pre__crown'))
    view.preLead = add(preHead, 'span', 'pad-pre__lead')
    view.preBody = add(view.pre, 'div', 'pad-pre__body')
    view.preGo = add(card, 'button', 'btn btn--primary pad-pre__go hidden', 'Suivant')
    view.preBack = add(card, 'button', 'pad-link-btn pad-pre__back hidden', 'Retour')
    for (const b of [view.preGo, view.preBack]) b.type = 'button'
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
    // Sauvegarde du joueur (§17.5) : seulement pour un jeu qui déclare save, et sur la fiche entière (renderSave).
    view.save = add(card, 'div', 'pad-save')
    view.save.hidden = true
    add(view.save, 'p', 'pad-save__title', 'Ta progression dans ce jeu')
    // Connecté : le prénom donné par Google, puis de quoi se déconnecter.
    view.saveOn = add(view.save, 'div', 'pad-save__on')
    view.saveName = add(view.saveOn, 'p', 'pad-save__name')
    view.saveHow = add(view.saveOn, 'p', 'pad-save__how')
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
    view.cardNot = add(card, 'button', 'pad-link-btn pad-not', 'Pas encore')
    for (const b of [view.cardReady, view.cardTry, view.cardNot]) b.type = 'button'
    // NOTE 2026-11 : dès qu'un jeu est choisi, la manette montre cette fiche et plus l'attente : sans cette seconde
    //   ligne, l'état du lien, le conseil Wi-Fi et le relevé &net=1 de l'essai réel ne se lisaient nulle part.
    view.briefNet = add(card, 'p', 'pad-wait__net')
    view.briefNet.hidden = true
    const trial = add(brief, 'div', 'pad-try')
    const bar = add(trial, 'div', 'pad-try__bar')
    view.tryText = add(bar, 'p', 'pad-try__text')
    view.tryReady = add(bar, 'button', 'btn btn--primary pad-ready', 'Je suis prêt')
    view.tryNot = add(bar, 'button', 'pad-link-btn pad-not', 'Pas encore')
    view.tryBack = add(bar, 'button', 'pad-link-btn pad-try__back', 'Fiche')
    // v1.8 (§18.7) : la même bascule que dans le bandeau, là où l'on essaie la manette (renderTools).
    view.tryStyle = add(bar, 'button', 'pad-link-btn pad-try__style')
    view.tryStyle.hidden = true
    for (const b of [view.tryReady, view.tryNot, view.tryBack, view.tryStyle]) b.type = 'button'
    // Jeu à écran privé : la place qu'il prendra pendant la manche, vide pendant l'essai.
    add(trial, 'div', 'pad-try__secret', 'Ici, ton écran secret')
    view.tryDeck = add(trial, 'div', 'pad-deck pad-try__deck')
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
    // Sauvegarde du joueur (§17.5) : « Progression enregistrée » après le PUT ; cachée sans { k: 'save' }.
    view.overSave = add(over, 'p', 'pad-over__save hidden')
    view.overSave.setAttribute('role', 'status')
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

    const fail = add(root, 'section', 'pad-screen pad-fail')
    view.failTitle = add(fail, 'h1', 'pad-fail__title')
    view.failText = add(fail, 'p', 'pad-fail__text')
    view.failGo = add(fail, 'button', 'btn btn--primary', 'Rejoindre une partie')
    view.failGo.type = 'button'

    view.tell = add(root, 'div', 'pad-tell')
    view.tell.setAttribute('role', 'status')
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
    return view
  }

  function mount(root) {
    // NOTE 2026-11 (PROTOCOL §9.3) : le choix du miroir n'est plus retenu. On efface, une fois par ouverture de la page,
    // celui que l'ancienne manette gardait ; à retirer quand plus aucun téléphone ne l'aura (mise en ligne + 1 mois).
    store.set('mirror', null)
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
      // Soirée (§12) : jeu choisi par l'hôte ({ title, controls } ou null : il choisit encore), siège en attente (banc),
      // et changement de jeu reçu pendant une manche, appliqué au changement de phase suivant (undefined : aucun).
      game: null, bench: false, pendingGame: undefined,
      // Lien direct (§14) : module ArcadianDirect de la manette, créé quand joined.direct le propose ; durée du premier
      // RTCPeerConnection (warmMs, null avant), tentative en cours, coupure du relais à rattraper par retry().
      direct: null, warmMs: null, directTrying: false, directCut: false,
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
    let directTimer = 0
    // Relance périodique du lien direct (DIRECT_RETRY_MS) : une par module, posée et arrêtée avec lui (setDirect).
    let directRetryTimer = 0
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
    const wantKey = (p) => (p.k === 'opt' ? 'opt:' + p.v[0] : p.k === 'go' || p.k === 'back' ? 'nav' : p.k)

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
      if (k !== 'bet') {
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
      for (let i = picks.length - 1; i >= 0; i--) if (picks[i].k !== 'follow') picks.splice(i, 1)
      for (const k of Object.keys(want)) if (k !== 'follow') delete want[k]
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

    function setNotice(text) {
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
      const theme = state.joined && state.game && state.game.info ? state.game.info.theme : null
      const title = theme ? state.game.title : ''
      const key = theme ? JSON.stringify([theme, title]) : ''
      if (key === state.themeKey) return
      state.themeKey = key
      paintTheme(root, theme, window)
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
      state.deck = createDeck(view.deck, state.controls, sender, labels, state.deckStyle)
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
      view.waitInfo.textContent = !game ? 'L’hôte choisit le jeu'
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
      for (const node of [view.cardScenes, view.cardAim, view.save, view.cardAgain, view.cardReady, view.cardTry, view.cardNot]) node.hidden = true
      view.cardBench.hidden = !state.bench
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
      view.tryReady.hidden = !ready
      for (const button of [view.cardReady, view.tryReady]) {
        button.textContent = state.ready ? 'Prêt !' : 'Je suis prêt'
        button.setAttribute('aria-pressed', state.ready ? 'true' : 'false')
      }
      view.cardNot.hidden = view.cardReady.hidden || !state.ready
      view.tryNot.hidden = !ready || !state.ready
      view.tryText.textContent = ready && state.ready ? 'Prêt ! Regarde l’écran' : 'Essaie : rien ne part vers le jeu'
      view.tryBack.textContent = state.benchTry ? 'Retour' : 'Fiche'
      renderSave()
    }

    // L'essai prend la vraie disposition, couchée comme pendant la manche (deck.wide) ; ailleurs, elle ne répond plus.
    function applyBriefStep() {
      const trying = root.dataset.screen === 'brief' && state.brief === 'try'
      if (state.trial) state.trial.setEnabled(trying)
      setLandscape(Boolean(trying && state.deck && state.deck.wide))
    }

    function goBrief(step) {
      state.brief = step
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
    function sendReady(on, again) {
      relayWrite('ready', { t: 'rdy', on }, on)
      clearTimeout(readyTimer)
      readyTimer = setTimeout(() => {
        readyTimer = 0
        if (!state.readyWait) return
        // Sans accusé en 3 s, le bouton revient et le message repart une fois.
        state.ready = false
        if (!again) sendReady(on, true)
        else state.readyWait = false
        renderBrief()
      }, READY_ACK_MS)
    }

    function setReady(on) {
      if (!canReady()) return
      state.ready = on
      state.readyWait = true
      sendReady(on, false)
      if (on) state.brief = 'try'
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
    const isChef = () => Boolean(state.pre && state.pid !== null && state.pre.chef === state.pid)
    const myProfile = () => (state.pre && state.pid !== null ? state.pre.profiles[String(state.pid)] || null : null)
    const put = (parent, tag, className, text) => parent.appendChild(el(tag, className, text))
    const plural = (n, word) => goldText(n) + ' ' + word + (n > 1 ? 's' : '')

    // Bouton de choix : base.css suffit à le dessiner ; l'espace qui suit laisse les boutons d'une rangée respirer.
    function preButton(parent, label, onTap) {
      const b = put(parent, 'button', 'btn btn--sm pad-pre__choice', label)
      b.type = 'button'
      b.addEventListener('click', onTap)
      parent.append(' ')
      return b
    }

    function setOn(button, on) {
      button.classList.toggle('btn--primary', on)
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
    }

    // Étapes de cette partie : sans modes, sans options ou sans mise, l'hôte saute l'étape, le compte aussi.
    function preSteps(pre) {
      return PRE_STEPS.filter((s) => s === pre.step || s === 'accueil' || s === 'pret' || (s === 'mode' && pre.variants.length > 0)
        || (s === 'reglages' && pre.optDefs.length > 0) || (s === 'mises' && pre.bet !== null))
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
      } catch (err) {
        for (const node of [view.pre, view.preGo, view.preBack, view.overChef]) node.classList.add('hidden')
        setTimeout(() => { throw err })
      }
    }

    function renderPre() {
      const pre = state.pre
      const chef = isChef()
      // Au podium (phase over), les deux boutons du chef deviennent « Rejouer » et « Retour au salon ».
      const podium = state.phase === 'over'
      const busy = navBusy()
      view.overChef.classList.toggle('hidden', !(pre && chef && podium))
      view.overReplay.disabled = view.overLobby.disabled = busy
      const on = Boolean(pre && state.game)
      view.pre.classList.toggle('hidden', !on)
      if (!on) {
        view.preGo.classList.add('hidden')
        view.preBack.classList.add('hidden')
        return
      }
      const steps = preSteps(pre)
      view.preStep.textContent = 'Étape ' + (steps.indexOf(pre.step) + 1) + ' sur ' + steps.length + ' · ' + PRE_STEP_NAMES[pre.step]
      view.preStep.classList.toggle('hidden', podium)
      view.preCrown.classList.toggle('hidden', !chef)
      view.preLead.textContent = chef ? 'Tu es le chef de partie'
        : pre.chef === null ? 'En attente d’un chef de partie' : 'Le chef de partie choisit'
      const key = JSON.stringify([podium || pre.step, chef, state.bench, pre.variants, pre.optDefs, pre.bet !== null, Boolean(myProfile())])
      if (preUi.key !== key) {
        view.preBody.replaceChildren()
        const build = { accueil: buildAccueil, mode: buildMode, reglages: buildReglages, mises: buildMises, pret: buildPret }
        preUi = { key, update: (podium ? buildPodium : build[pre.step])(view.preBody, chef, pre) }
      }
      preUi.update(pre)
      view.preGo.classList.toggle('hidden', !chef)
      view.preBack.classList.toggle('hidden', !chef || (!podium && pre.step === 'accueil'))
      view.preGo.textContent = podium ? 'Rejouer' : pre.step === 'pret' ? 'Lancer la partie' : 'Suivant'
      view.preBack.textContent = podium ? 'Retour au salon' : 'Retour'
      view.preGo.disabled = view.preBack.disabled = busy
    }

    function buildPodium(body, chef) {
      put(body, 'p', 'pad-pre__text', chef ? 'Rejoue avec les mêmes réglages, ou ramène tout le monde au salon.'
        : 'Le chef de partie choisit la suite : revanche ou salon.')
      return () => {}
    }

    function buildAccueil(body, chef) {
      put(body, 'p', 'pad-pre__text', chef ? 'Quand tout le monde est là, appuie sur « Suivant ».'
        : 'On attend les autres joueurs : le chef de partie lance la suite.')
      return () => {}
    }

    function buildMode(body, chef, pre) {
      if (!chef) {
        put(body, 'p', 'pad-pre__text', 'Le chef de partie choisit le mode.')
        const line = put(body, 'p', 'pad-pre__value')
        return (p) => {
          const v = p.variants.find((x) => x.id === p.variant)
          line.textContent = v ? 'Mode : ' + v.label : 'Mode pas encore choisi'
        }
      }
      put(body, 'p', 'pad-pre__text', 'Choisis le mode de la partie.')
      const row = put(body, 'div', 'pad-pre__choices')
      const buttons = pre.variants.map((v) => preButton(row, v.label, () => {
        if (state.pre && wanted('variant', state.pre.variant) !== v.id) choose('variant', v.id, v.id)
      }))
      return (p) => {
        const current = wanted('variant', p.variant)
        p.variants.forEach((v, i) => setOn(buttons[i], v.id === current))
      }
    }

    function optText(def, v) {
      if (v === undefined) return 'non réglé'
      if (def.type === 'toggle') return v ? 'Oui' : 'Non'
      if (def.type === 'range') return goldText(v)
      const c = def.choices ? def.choices.find((x) => x.v === v) : null
      return c ? c.label : preText(String(v), PRE_TEXT_MAX) || 'non réglé'
    }

    // Une option par bloc : les autres lisent « libellé : valeur », le chef a ses boutons (ou un champ pour un texte).
    function buildReglages(body, chef, pre) {
      put(body, 'p', 'pad-pre__text', chef ? 'Règle la partie.' : 'Le chef de partie règle la partie.')
      const rows = pre.optDefs.map((def) => {
        const key = 'opt:' + def.key
        const value = () => wanted(key, state.pre ? state.pre.options[def.key] : undefined)
        const set = (v) => { if (state.pre && v !== value()) choose('opt', [def.key, v], v) }
        if (!chef || (def.type === 'color' && !def.choices.length)) {
          const line = put(body, 'p', 'pad-pre__value')
          return () => { line.textContent = def.label + ' : ' + optText(def, value()) }
        }
        const box = put(body, 'div', 'pad-pre__opt')
        box.dataset.key = def.key
        const head = put(box, 'p', 'pad-pre__label')
        if (def.type === 'range') {
          // Pas de 10 en plus pour une grande plage : 1 à 99 ne se règle pas un par un.
          const steps = def.max - def.min >= 20 ? [-10, -1, 1, 10] : [-1, 1]
          const bs = steps.map((d) => preButton(box, (d < 0 ? '−' : '+') + Math.abs(d), () => {
            const v = value()
            set(Math.max(def.min, Math.min(def.max, (Number.isInteger(v) ? v : def.min) + d)))
          }))
          return () => {
            const v = value()
            head.textContent = def.label + ' : ' + optText(def, v)
            steps.forEach((d, i) => { bs[i].disabled = Number.isInteger(v) && (d < 0 ? v <= def.min : v >= def.max) })
          }
        }
        if (def.type === 'text') {
          const input = put(box, 'input', 'input pad-pre__input')
          Object.assign(input, { type: 'text', maxLength: def.max, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' })
          // La page entière refuse la sélection (controller.css) ; sur iPhone, un champ ainsi bloqué ne prend plus le texte.
          input.style.webkitUserSelect = input.style.userSelect = 'text'
          input.addEventListener('change', () => set(input.value.slice(0, def.max)))
          return () => {
            const v = value()
            head.textContent = def.label
            if (document.activeElement !== input) input.value = typeof v === 'string' ? v : ''
          }
        }
        const choices = def.type === 'toggle' ? [{ v: true, label: 'Oui' }, { v: false, label: 'Non' }] : def.choices
        const bs = choices.map((c) => preButton(box, c.label, () => set(c.v)))
        return () => {
          const v = value()
          head.textContent = def.label
          choices.forEach((c, i) => setOn(bs[i], c.v === v))
        }
      })
      return (p) => rows.forEach((update) => update(p))
    }

    // Mises (décision 3) : chacun voit son or, son grade, son XP, ses victoires et défaites, la mise commune et ce qu'elle
    // rapporte à chaque rang, puis suit ou passe ; le chef règle la mise, que l'hôte plafonne à l'or du plus pauvre.
    function buildMises(body, chef) {
      const me = put(body, 'div', 'pad-pre__me')
      const goldLine = put(me, 'p', 'pad-pre__gold')
      const gradeLine = put(me, 'p', 'pad-pre__grade')
      const recordLine = put(me, 'p', 'pad-pre__record')
      const betLine = put(body, 'p', 'pad-pre__bet')
      const rows = chef ? [put(body, 'div', 'pad-pre__steps'), put(body, 'div', 'pad-pre__steps')] : []
      const steps = rows.length ? PRE_BET_STEPS.map((d) => preButton(rows[d < 0 ? 0 : 1], signedText(d), () => bump(d))) : []
      const capLine = chef ? put(body, 'p', 'pad-pre__cap') : null
      // Cagnotte : le chef la règle à cette étape par opt ['pot', …] (pickOption de shell.js).
      const potRow = chef ? put(body, 'div', 'pad-pre__pot') : null
      const potIds = Object.keys(POT_NAMES)
      const pots = potRow ? potIds.map((pot) => preButton(potRow, 'Cagnotte ' + POT_NAMES[pot], () => setPot(pot))) : []
      const gainsLine = put(body, 'p', 'pad-pre__gains')
      const row = put(body, 'div', 'pad-pre__follow')
      const yes = preButton(row, 'Je suis', () => setFollow(true))
      const no = preButton(row, 'Je passe', () => setFollow(false))
      const status = put(body, 'p', 'pad-pre__status')
      status.setAttribute('role', 'status')
      return (p) => {
        if (potRow) potRow.classList.toggle('hidden', !p.bet)
        const pot = p.bet ? wanted('opt:pot', p.bet.pot) : ''
        pots.forEach((b, i) => setOn(b, potIds[i] === pot))
        const prof = myProfile()
        const bet = p.bet
        const pid = String(state.pid)
        me.classList.toggle('hidden', !prof)
        if (prof) {
          goldLine.textContent = 'Ton or : ' + goldText(prof.gold)
          const grade = typeof prof.grade === 'number' ? 'Grade ' + goldText(prof.grade) : prof.grade
          gradeLine.textContent = [grade, 'XP ' + goldText(prof.xp) + (prof.next ? ' / ' + goldText(prof.next) : '')].filter(Boolean).join(' · ')
          recordLine.textContent = plural(prof.wins, 'victoire') + ' · ' + plural(prof.losses, 'défaite')
        }
        for (const node of rows.concat([capLine, gainsLine, row, status])) if (node) node.classList.toggle('hidden', !bet)
        if (!bet) {
          betLine.textContent = 'Pas de mise dans ce mode.'
          return
        }
        const amount = wanted('bet', bet.amount)
        betLine.textContent = 'Mise commune : ' + goldText(amount) + ' or · cagnotte ' + POT_NAMES[pot]
        steps.forEach((b, i) => { b.disabled = PRE_BET_STEPS[i] < 0 ? amount <= 0 : amount >= bet.max })
        if (capLine) capLine.textContent = 'Plafond : ' + goldText(bet.max) + ' or, l’or du plus pauvre des participants'
        // Réponse de ce téléphone : celle qu'il vient de toucher, sinon celle que tient l'hôte (absente : pas de réponse).
        const mine = wanted('follow', p.follow[pid])
        const able = Boolean(prof) && !state.bench && prof.gold >= amount
        // L'hôte compte ce téléphone s'il suit ou n'a pas répondu, avec assez d'or pour la mise qu'il tient, hors banc.
        const others = preOthers(bet, Boolean(prof) && !state.bench && prof.gold >= bet.amount && p.follow[pid] !== false)
        const inPot = able && mine !== false
        const count = others + (able ? 1 : 0)
        gainsLine.textContent = amount === 0 ? 'Mise à 0 : rien en jeu.'
          : !able ? 'Cagnotte : ' + goldText(amount * others) + ' or'
            : count < 2 ? 'Seul à miser, ta mise te reviendrait.'
              : (inPot ? 'Tes gains possibles' : 'Si tu suis') + ', à ' + count + ' miseurs : ' + gainsText(preGains(amount, count, pot))
        row.classList.toggle('hidden', !prof || state.bench || amount === 0)
        yes.disabled = !able
        setOn(yes, mine === true)
        setOn(no, mine === false)
        status.textContent = state.bench ? 'Tu regardes cette manche : pas de mise pour toi.'
          : !prof ? (player.current() ? 'Sans or sur cette place, tu joues hors cagnotte.'
            : saving() ? 'Connecte-toi avec Google, plus bas, pour miser ton or.' : 'Sans compte Google, tu joues hors cagnotte.')
            : amount === 0 ? ''
              : !able ? 'Pas assez d’or pour suivre : tu joues hors cagnotte.'
                : mine === true ? 'Tu suis : tu mises ' + goldText(amount) + ' or.'
                  : mine === false ? 'Tu passes : tu joues hors cagnotte.' : 'Sans réponse, tu suis au départ.'
        status.classList.toggle('hidden', !status.textContent)
      }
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

    // Dernière étape : l'écran montre la fiche, les prêts et « Démarrer » ; le « Je suis prêt » de la fiche (§15.5) sert
    // ici, quand le relais le garde.
    function buildPret(body, chef) {
      const text = put(body, 'p', 'pad-pre__text')
      const modeLine = put(body, 'p', 'pad-pre__value')
      const betLine = put(body, 'p', 'pad-pre__value')
      return (p) => {
        text.textContent = chef ? 'Tout est réglé : lance la partie quand tout le monde est prêt.'
          : canReady() ? 'Tout est réglé : essaie la manette, puis dis que tu es prêt.'
            : 'Tout est réglé : regarde l’écran, la partie va commencer.'
        const v = p.variants.find((x) => x.id === p.variant)
        modeLine.textContent = v ? 'Mode : ' + v.label : ''
        const prof = myProfile()
        const bet = p.bet && p.bet.amount > 0 ? p.bet : null
        const stake = Boolean(bet && prof && !state.bench && prof.gold >= bet.amount && p.follow[String(state.pid)] !== false)
        betLine.textContent = !bet ? '' : stake ? 'Tu mises ' + goldText(bet.amount) + ' or.' : 'Tu joues hors cagnotte.'
        for (const line of [modeLine, betLine]) line.classList.toggle('hidden', !line.textContent)
      }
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
        if (was && state.pid !== null && was.chef === state.pid && !chef) dropChefPicks()
        const moved = Boolean(was) && was.step !== pre.step
        const promoted = chef && Boolean(was) && was.chef !== pre.chef
        if ((moved || promoted || !was) && (chef || pre.step === 'mises') && state.brief === 'try' && !state.benchTry) state.brief = 'card'
        if ((moved || promoted) && (chef || pre.step === 'mises')) shake(BRIEF_BUZZ_MS)
      }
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
      if (!me && !state.guest && google && !googleAsked) {
        googleAsked = true
        player.loadGoogle((credential) => signIn(() => player.signInGoogle(credential))).then((ok) => {
          if (ok && player.renderGoogle(view.saveGoogle)) return
          state.saveMsg = 'La connexion avec Google ne répond pas pour le moment. Tu peux jouer en invité.'
          renderSave()
        })
      }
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
      }
      renderSave()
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

    // Effacement (RGPD, v1.7) : DELETE /players/me efface le joueur et ses sauvegardes de tous les jeux ; ensuite le
    // jeton local est oublié et le relais lâche la sauvegarde du siège (link.dropSave), comme « Se déconnecter ».
    async function eraseSaves() {
      const me = player.current()
      if (!me || state.erasing) return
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
      view.overSave.textContent = SAVE_TEXT[state.saveState] || ''
      view.overSave.dataset.state = state.saveState
      view.overSave.classList.toggle('hidden', !state.saveState)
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
    // Le hello passe par le relais : relais coupé, il se perdrait et la tentative compterait comme un échec.
    function helloDirect() {
      const d = state.direct
      if (!d || d.isOpen || inPlay() || !state.linkUp) return renderDirect()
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

    // §14.2 pas 7 : après un changement de réseau, l'abandon est levé (une fois par 30 s, au salon ou au podium).
    function retryDirect() {
      const d = state.direct
      if (d && !d.isOpen && !inPlay() && state.joined && state.linkUp && typeof d.retry === 'function') d.retry()
      helloDirect()
    }

    // Relance sans signal du réseau : au retour au premier plan (sur iPhone, rejoindre un Wi-Fi fait quitter le
    // navigateur, par Réglages ou par l'appareil photo qui lit le QR code du Wi-Fi) et à chaque tour de
    // directRetryTimer (Wi-Fi rejoint sans quitter la page : Centre de contrôle, connexion automatique). Page cachée,
    // rien : le retour au premier plan s'en charge. Sans place (refus, attente d'un joined), le relais jetterait le
    // hello, et la tentative compterait comme un échec. retryDirect garde ses conditions : jamais pendant une manche.
    function autoRetryDirect() {
      if (state.joined && document.visibilityState === 'visible') retryDirect()
    }

    // Pastille cerclée (on), pointillée (trying) ou sans cercle (off) ; lignes de l'attente et de la fiche, lues hors
    // manche seulement.
    // NOTE 2026-11 : « même Wi-Fi » n'est sûr que sans serveur STUN ; avec lui, un canal ouvert peut traverser Internet.
    function renderDirect() {
      const d = state.direct
      const mode = !d ? '' : d.isOpen ? 'on' : state.directTrying ? 'trying' : 'off'
      if (mode) root.dataset.direct = view.dot.dataset.direct = mode
      else { delete root.dataset.direct; delete view.dot.dataset.direct }
      const st = d ? d.stats() : {}
      let text = ''
      if (mode === 'on') {
        text = ['Lien direct', iceList().length ? '' : 'même Wi-Fi', Number.isFinite(st.rtt) ? Math.max(1, Math.round(st.rtt)) + ' ms' : '']
          .filter(Boolean).join(' · ')
      } else if (mode === 'trying') {
        text = 'Lien direct…'
      } else if (mode === 'off') {
        // Sans grand écran, les joueurs peuvent être loin : aucun Wi-Fi à rejoindre. La 4G ne se lit que sur Android.
        const cellular = navigator.connection && navigator.connection.type === 'cellular'
        text = state.noScreen ? 'Par Internet'
          : cellular ? 'Par Internet (4G/5G) : rejoins le Wi-Fi de l’écran'
            : 'Par Internet : rejoins le Wi-Fi de l’écran (pas le réseau invité)'
      }
      if (netWatch && d) {
        const ms = (v) => (Math.round(v * 10) / 10).toLocaleString('fr-FR') + ' ms'
        if (state.warmMs !== null) text += ' · gel ' + ms(state.warmMs)
        if (Number.isFinite(st.sendWait50) && Number.isFinite(st.sendWait95)) {
          text += ' · envoi ' + ms(st.sendWait50) + ' (95 % : ' + ms(st.sendWait95) + ')'
        }
        // §14.7 : bandes du miroir reçues par le canal 'mir', pour l'essai d'une partie sans grand écran ; relu à chaque
        // affichage de la ligne, donc hors manche. Un lien d'avant ce canal n'a pas de mirGot : rien n'est ajouté.
        if (Number.isFinite(st.mirGot)) text += ' · ' + st.mirGot + (st.mirGot > 1 ? ' bandes' : ' bande') + ' du miroir'
      }
      // La ligne de l'attente reste la première du document : c'est elle que lisent les suites.
      for (const line of [view.waitNet, view.briefNet]) {
        line.textContent = text
        line.dataset.mode = mode
        line.hidden = !text || inPlay()
      }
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
      root.dataset.screen = screen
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

    function showTell(text, ms) {
      if (text == null || text === '') return
      view.tell.textContent = String(text).slice(0, TELL_MAX)
      view.tell.classList.add('is-on')
      clearTimeout(tellTimer)
      tellTimer = setTimeout(() => view.tell.classList.remove('is-on'), ms || TELL_MS)
    }

    // En foule, l'hôte n'écrit à aucune manette en particulier : le rang de l'équipe se lit, par sa couleur,
    // dans le classement diffusé avec la phase « over ».
    function teamResult(data) {
      const ranking = data && Array.isArray(data.ranking) ? data.ranking : []
      const i = ranking.findIndex((row) => row && String(row.color).toLowerCase() === state.color)
      return i < 0 ? null : { rank: i + 1, score: Number(ranking[i].score) }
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
      if (award) view.overAward.append(el('small', '', 'TON TITRE :'), ' ', award)
      view.overAward.classList.toggle('hidden', !award)
      view.overScore.textContent = scored ? result.score + (result.score > 1 ? ' points' : ' point') : ''
      view.overScore.classList.toggle('hidden', !scored)
      renderSaveLine()
      view.overNext.classList.toggle('hidden', !state.bench)
      // Ligne « Ensuite » (§15.5) pour qui reste assis, quand l'hôte envoie la fiche (soirée neuve).
      const then = state.game && state.game.info && !state.bench
      view.overThen.textContent = then ? BRIEF_TEXT.next : 'Regarde l’écran pour la suite.'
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
      if (state.tourDir) view.tourDir.setAttribute('aria-label', state.tourDir === 1 ? 'Sens du tour : normal, dans l’ordre des places' : 'Sens du tour : inverse')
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
      // Le téléphone vibre quand la main arrive, pas à chaque rappel de l'hôte pendant ce même tour ou cette même phase.
      if (kind !== before) shake(kind === 'all' ? TOGETHER_BUZZ_MS : TURN_BUZZ_MS)
    }

    // PROTOCOL §11.2 : pendant la manche, la manette porte la couleur que le style du jeu donne au joueur à l'écran
    // (data.colors : les huit couleurs du style, dans l'ordre de celles du salon) ; hors manche, celle du salon.
    function roundColor(data) {
      const colors = data && data.colors
      const i = Object.keys(COLOR_NAMES).indexOf(state.color)
      const hex = Array.isArray(colors) && i >= 0 ? String(colors[i]) : ''
      return HEX_COLOR.test(hex) ? hex : state.color
    }

    // joining : phase lue dans « joined » (arrivée ou retour), où le lien direct se propose aussi.
    function applyPhase(phase, data, joining) {
      const before = state.phase
      state.phase = phase
      // Gardées pour redessiner la même phase quand le jeu ou le banc change (onGame).
      state.phaseData = data
      root.dataset.phase = phase
      // Avant-partie (§18) : portée par lobby et over seulement ; ailleurs, oubliée avec ses choix en attente.
      setPre(phase === 'lobby' || phase === 'over' ? readPre(data && data.pre) : null)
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
        // Nouvelle manche : la ligne « Progression enregistrée » de la précédente disparaît.
        state.saveState = ''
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
      if (state.color) root.style.setProperty('--me', playing ? roundColor(data) : state.color)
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
      // Lien direct (§14.1) : aucune négociation pendant une manche ; un canal déjà ouvert le reste.
      if (state.direct) {
        state.direct.pause(inPlay())
        // Une tentative en cours s'arrête avec la manche : la pastille ne la montre plus.
        if (inPlay() && !state.direct.isOpen) state.directTrying = false
        // Premier joined qui suit une coupure du relais, ou première phase hors manche après elle : le retour se fait
        // peut-être sur un autre réseau, l'abandon est levé (§14.2 pas 7) ; retryDirect dit aussi hello.
        if (state.directCut && !inPlay()) {
          state.directCut = false
          retryDirect()
        } else if (joining || phase !== before) helloDirect()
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
      } else if (phase === 'over' && state.game && state.played) {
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
      if (changed) state.saveState = ''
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
      if (on && !state.direct && lib && lib.supported()) {
        state.direct = lib.pad({
          send: (d) => relayWrite('rtc', { t: 'rtc', d }, d),
          iceServers: iceList(),
          // Appelé à l'ouverture, à la fermeture et à chaque écho de sonde : la tentative en cours est terminée. Lu au
          // microtâche suivant, quand le module a fini de noter son propre état.
          onState: () => {
            state.directTrying = false
            clearTimeout(directTimer)
            Promise.resolve().then(renderDirect)
          },
          // §14.7 : copie directe d'une bande ; le relais porte toujours l'autre et v.html garde la première arrivée.
          // Miroir fermé, elle est jetée ici : seul view, passé par le relais, rallume la voie côté hôte.
          onMirror: (d) => { if (mirror.isOpen()) mirror.feed(d, 'dc') },
        })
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
      state.joined = true
      state.lostSince = 0
      state.lostTries = 0
      state.team = msg.team == null ? null : msg.team
      state.pid = Number.isInteger(msg.pid) ? msg.pid : null
      store.set('seat', { code: state.code, token: msg.token })
      // Recharger la page doit retrouver la même salle, même si le code a été tapé à la main.
      history.replaceState(null, '', '?r=' + state.code + (netWatch ? '&net=1' : ''))
      setBusy('')
      setNotice('')

      const color = String(msg.color)
      state.color = color.toLowerCase()
      const inTeam = state.team != null
      root.style.setProperty('--me', color)
      root.dataset.link = 'up'
      view.whoName.textContent = state.name
      view.waitLabel.textContent = inTeam ? 'Ton équipe' : 'Tu es'
      view.waitColor.textContent = COLOR_NAMES[color.toLowerCase()] || (inTeam ? 'N° ' + (Number(state.team) + 1) : 'PRÊT')
      view.waitName.textContent = inTeam ? state.name + ' · Équipe ' + (Number(state.team) + 1) : state.name

      // Soirée durable (§12.6) : joined.hc vaut false tant que l'écran de l'hôte est absent (une manette qui se reconnecte
      // pendant ce temps garde la surcouche) ; absent d'un relais plus ancien ou hors soirée, il ne change rien.
      setAway(msg.hc === false)
      applyMirrorOffer(msg)
      setDirect(msg.direct === true)
      // Le relais peut donner la phase seule ou le dernier message de phase entier.
      const phase = msg.phase && typeof msg.phase === 'object' ? msg.phase : { phase: msg.phase }
      applyPhase(typeof phase.phase === 'string' ? phase.phase : 'lobby', phase.data, true)
      // Une saisie ouverte avant la coupure se referme ; l'hôte rouvre aussitôt (pj) celle qui l'est encore (§13.2).
      askPanel.suspend()
    }

    function onRefused(code) {
      const text = ERRORS[code] || 'La salle a refusé la connexion.'
      if (code === 'FULL' || code === 'LOCKED') {
        // Une place ou la fin de manche peut arriver d'une seconde à l'autre : on retente sans redemander le geste.
        state.joined = false
        show('join')
        setNotice(text)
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
      ;(code === 'BAD_NAME' ? view.name : view.code).focus()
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
      else if (msg.t === 'err') onRefused(msg.code)
      else if (msg.t === 'phase') { if (state.joined) applyPhase(msg.phase, msg.data) }
      else if (msg.t === 'game') onGame(msg)
      else if (msg.t === 'rdy') onReadyAck(msg)
      // Soirée durable (§12.6) : l'écran de l'hôte part (on: false) ou revient (on: true) ; la place reste gardée.
      else if (msg.t === 'hc') { if (state.joined && typeof msg.on === 'boolean') setAway(!msg.on) }
      // Lien direct (§14.2) : la négociation appartient au module, qui ignore ce qui ne le concerne pas.
      else if (msg.t === 'rtc') { if (state.direct) state.direct.onRelay(msg) }
      // Miroir : le texte d passe tel quel à v.html, qui seule sait le lire (§9.3).
      else if (msg.t === 'mir') mirror.feed(msg.d)
      else if (msg.t === 'm' && msg.m) {
        if (msg.m.k === 'tell') showTell(msg.m.text)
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
          setNotice('Le serveur se réveille, encore quelques secondes…')
          slowTimer = setTimeout(waitForRelay, left)
          return
        }
        leave()
        setNotice('Le serveur ne répond pas. Vérifie ta connexion, puis réessaie.')
      }
      slowTimer = setTimeout(waitForRelay, SLOW_LINK_MS)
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
          sender.pause()
          if (state.joined) root.dataset.link = 'down'
          // Le retour (joined) se fait peut-être sur un autre réseau : le lien direct y retentera sa chance (§14.2 pas 7).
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

    function requestJoin() {
      state.code = cleanCode(view.code.value)
      state.name = cleanName(view.name.value)
      if (state.code.length < CODE_LENGTH) {
        setNotice('Entre les 4 lettres du code affiché sur l’écran.')
        view.code.focus()
        return
      }
      if (!state.name) {
        setNotice('Entre ton prénom pour que les autres te reconnaissent.')
        view.name.focus()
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
    view.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') requestJoin() })
    view.go.addEventListener('click', requestJoin)
    view.mirrorGo.addEventListener('click', () => setMirror(!mirror.isOpen()))
    view.failGo.addEventListener('click', () => {
      setNotice('')
      // Retiré par l'hôte (§12.6, règle 5) : la salle existe toujours, ce joueur y revient comme un nouveau venu (jeton oublié).
      if (state.failAgain && state.code.length === CODE_LENGTH && state.name) {
        view.failGo.disabled = true
        view.failGo.textContent = 'Connexion…'
        view.code.value = state.code
        view.name.value = state.name
        requestJoin()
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
    view.preBack.addEventListener('click', () => { if (state.pre && isChef()) choose('back', state.pre.step, state.pre.step) })
    view.overReplay.addEventListener('click', () => { if (state.pre && isChef()) choose('go', state.pre.step, state.pre.step) })
    view.overLobby.addEventListener('click', () => { if (state.pre && isChef()) choose('back', state.pre.step, state.pre.step) })
    // Sauvegarde du joueur (§17.5) : le bouton de Google appelle lui-même signIn (renderSave) ; rien ne part au jeu.
    view.saveDev.addEventListener('click', () => signIn(() => player.signInDev(state.name || 'Joueur')))
    view.saveGuest.addEventListener('click', () => setGuest(true))
    view.saveBack.addEventListener('click', () => setGuest(false))
    view.saveOut.addEventListener('click', () => {
      player.forget()
      state.saveMsg = ''
      // §17.5 : le relais oublie la sauvegarde du siège, l'hôte compte ce joueur comme invité dès la manche suivante.
      if (saving()) sendSave(null)
      renderSave()
    })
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
    document.addEventListener('contextmenu', (e) => e.preventDefault())
    document.addEventListener('gesturestart', (e) => e.preventDefault())
    document.addEventListener('dblclick', (e) => e.preventDefault())
    // Le panneau de saisie (§13.2) défile, lui : clavier ouvert sur un téléphone couché, « Envoyer » peut passer dessous.
    // La fiche du jeu aussi (§15.5) : sur un petit écran couché, ses astuces passent sous le bas de l'écran.
    document.addEventListener('touchmove', (e) => {
      if (root.dataset.screen !== 'join' && !(e.target instanceof Element && e.target.closest('.pad-ask, .pad-card'))) e.preventDefault()
    }, { passive: false })
    // Un onglet caché ne reçoit plus les relâchements : sans ça, un bouton resterait enfoncé côté jeu.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        haltInput()
        if (state.trial) state.trial.setEnabled(false)
      } else {
        if (state.wanted) keepAwake()
        armInput()
        if (root.dataset.screen === 'brief') applyBriefStep()
        // Le réseau a pu changer pendant l'absence : Wi-Fi rejoint par Réglages, sur iPhone (autoRetryDirect).
        autoRetryDirect()
      }
    })
    // §14.2 pas 7 : réseau retrouvé ou changé (de la 4G au Wi-Fi de l'écran) : le lien direct retente, au salon ou au
    // podium. Relais coupé, c'est la première phase reçue au retour qui s'en charge (directCut, applyPhase).
    window.addEventListener('online', retryDirect)
    if (navigator.connection && typeof navigator.connection.addEventListener === 'function') {
      navigator.connection.addEventListener('change', retryDirect)
    }
    // Page reprise du cache de l'historique (retour arrière, onglet rouvert) : visibilitychange n'y est pas garanti.
    window.addEventListener('pageshow', autoRetryDirect)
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
    renderScreens()
    view.code.value = state.code
    view.name.value = state.name
    renderCode()
    const seat = store.get('seat')
    if (state.name && state.code.length === CODE_LENGTH && seat && seat.code === state.code) requestJoin()
    else if (state.code.length < CODE_LENGTH) view.code.focus()
    else if (!state.name) view.name.focus()
  }

  globalThis.ArcadianController = { mount }
})()
