/* Arcadian — écran hôte (TV, ordinateur, ou téléphone sans grand écran) : salon et QR code, bac à sable du jeu,
   manche, podium.
   Rôle : seul maître de la partie ; les téléphones jouent par le relais, les robots dans le bac à sable, et le siège
     local (téléphone qui héberge) par des commandes tactiles dessinées par-dessus le jeu.
   Contrats : SPEC.md (ce que voit le jeu), PROTOCOL.md §3 (bac à sable), §4 (relais), §8.2 et §9.1 (tour par tour :
     message « turn » de l'iframe relayé aux manettes dans la phase « playing », pid nul pendant un coup joué),
     §9.2 (écran privé : image « screen » envoyée au seul téléphone de son joueur), §9.3 (miroir, émis par
     ArcadianMirrorFeed), §9.4 (siège local, salle solo, verrou de veille), §9.5 (aucun joueur au clavier), §10.2
     (mode mixed : turn au pid 'all' relayé en data.turn = { all, seconds }), §10.3 (boutons et curseur effacés
     après 3 s de repos pendant la manche), §10.6 (photo de profil de pj.avatar dans le salon et sur le podium) et
     §11.2 (réglage « Style » du salon et ?style=, images lues par GET /games/:slug/assets, record de survie lu avant
     la manche et envoyé après, begin avec style, best et assets, niveau relayé dans phase.data.stage, podium
     « VICTOIRE » ou « DÉFAITE » en coopération et « NOUVEAU RECORD » en survie, outcome et record dans la phase over).
     v1.5 : §12.3 (soirée : salle ouverte hors de tout jeu, grille du catalogue, changement de jeu sans rescanner,
     banc des téléphones en attente, message game après chaque phase lobby ou over et à chaque room), §13.2 (saisie :
     demande ask de l'iframe relayée au téléphone, réponse txt rendue au jeu en text, panneau du siège local) et §14
     (lien direct ArcadianDirect, entrées dédoublonnées par leur numéro n ; getBuffered du miroir, §14.6).
     v1.6 : §15.4 (fiche « Comment jouer » tirée du howto de l'iframe repassé par cleanHowto, game.info vers le
     relais, prêts suivis par rdy et pj.ready, pastilles « Prêt », ligne « n prêts sur m », départ automatique 3 s
     après le dernier prêt, annulable par clic, Échap ou « Attendre », option retenue en localStorage) ; §16.4 (titre
     de fin a.award revérifié par cleanText, sous le pseudo au podium, dans phase over et dans le score de chacun) ;
     §16.5 (classement de la soirée, tenu ici seul : points par place, bloc « Soirée » au podium et en tête de la
     grille, recopié dans sessionStorage sous arcadian.soiree.<code de salle>) ; libellé de la manette ab.
     v1.7 : §17.1 (surface du siège local par ArcadianKernel.surfaceFor, redessinée sur son rappel onfit ; info.render
     'flat' pour la manette), §17.2 (choix « Mode de jeu » du salon, gardé
     en sessionStorage sous arcadian.variant.<slug>, qui change effectif, disposition, fiche et durée, redit game avec
     info.variant ; variant dans begin et dans le cfg du miroir ; « 3 modes » sur la carte et la fiche), §17.3 (format
     match : « Match en 3 manches gagnantes », info.rounds, manches gagnées au podium), §17.4 (robots à niveaux de 1 à
     5, pastille qui le fait tourner, players { bot, level }), §17.5 (S.saves suit sav et pj.save, players[i].save au
     départ, result.saves renvoyé à chaque manette par { t: 'to', m: { k: 'save', d } }, sav à null : joueur redevenu
     invité), §17.6 (secs, stages ; turn.option : la valeur choisie au salon est la durée d'un tour dans info.turn et la
     fiche, redite aux téléphones quand l'organisateur la change). Record de survie du mode choisi : GET
     /games/:slug/record?variant=<id> à l'iframe prête et à chaque changement de mode, cfg.best, POST { score, players,
     variant } ; un jeu sans modes garde les requêtes d'avant. Surface du siège local remplacée : destroy() d'abord.
     Suite v1.7 : turn.order et a.holdTurn, l'iframe poste { t: 'turn', pid, seconds, dir?, held? } ; data.turn porte
     dir une fois par manche (première phase après le tirage) et held pendant un gel ; signe de l'écran sous le bandeau
     (flèche du sens, barres de pause, renderTurnSign). Cadre du jeu : un second load (le jeu s'est redirigé) le détruit
     et arrête la manche (onFrameLoad). Saisie du siège local : phrase fixe « Ne tape jamais de mot de passe ici. ».
     v1.8 : §18 (avant-partie en étapes accueil, mode, reglages, mises, pret, celles qui servent au jeu seulement ;
     grand QR à l'accueil, caché ensuite et rouvert par le bouton « QR code » du haut ; chef de partie, premier téléphone
     arrivé encore là, couronné ; data.pre dans les phases lobby et over, redit à chaque pj ; pick du chef (go, back,
     variant, opt, bet) et de chacun (follow) ; mise commune plafonnée à l'or du plus pauvre de ceux qui misent ;
     players[i].stake et pot dans begin ; « Rejouer » repasse par les réglages et les mises). §18.5 : habillage d'un
     jeu plat qui déclare theme (meta de l'iframe revérifié par cleanTheme : data-themed et variables --t-* sur la
     racine au salon et en manche, polices de ArcadianKernel.FONTS posées par FontFace, titre du jeu à la place du logo,
     jeton à la place des personnages pixel ; grille, chargement et erreurs restent à Arcadian) ; réglage « Style »
     masqué pour un jeu plat. §18.6 : son d'un jeu officiel (cleanSound) : fichiers lus sous /assets/audio/<slug>/,
     passés au cadre en ArrayBuffer par { t: 'sounds' } d'avance et dans begin (bruitages, play, tense) ; salon et
     podium joués par un WebAudio de l'écran propre au jeu ; coin, blip et power pris au jeu (silence dans un jeu thémé
     qui n'en livre pas en fichier).
     L'écran n'attend jamais le serveur (demande du propriétaire, 2026-11-30) : un jeu officiel se lit sur le site
     (/sdk/games/<slug>.js, demandé pour un slug de /assets/games/index.json seulement, fiche d'attente et son thème tirés
     de l'index, fiche définitive au meta du noyau) ; l'API ne sert qu'à un événement, un brouillon ou un jeu de
     créateur. Le salon s'ouvre aussitôt à l'accueil (QR à gauche), seule sa case attend la salle du relais, et seul le
     départ attend le cadre prêt. §18.4 : une sauvegarde par compte et par manche, mise débitée au départ, rendue si la
     manche s'arrête avant sa fin ; sauvegarde de fin ou mise rendue qu'un téléphone coupé n'a pas reçue gardée due sur
     sa place (giveSave), renvoyée à son retour et préférée à ce que redit sa manette ; cfg.audio pour le miroir.
   Invariants : seule la fiche du serveur décrit le jeu (pour un jeu officiel, le meta du noyau, que le validateur tire
     du même code pour le serveur) ; ce que poste l'iframe est borné avant d'aller au relais ;
     l'image privée d'un joueur ne part jamais vers un autre téléphone ; à la fin de toute manche, les écrans privés
     sont effacés.
   Plein écran : demandé seul sur un ordinateur ou une TV, au premier geste puis à chaque « Démarrer » et « Rejouer »,
     jamais sur le téléphone qui héberge, dans l'aperçu ni dans une iframe ; Échap verrouillée pour la pause (Chromium).
   Testé par : scripts/test-e2e.js (robots, téléphones émulés, siège local sur un écran de 390 × 844 ; scénarios
     « mixte » et « qui » : phase tous ensemble, photo de profil, pseudos à 8 joueurs, outils effacés ; « plein-ecran » :
     demandes de plein écran, compte à rebours dans le cadre du jeu sur le téléphone qui héberge).

   globalThis.ArcadianHost
     mount(el, params)   params = { g | e | draft, preview, direct, net, nouvelle, fin } : objet, URLSearchParams ou
                         chaîne de requête, location.search s'il est absent ; sans g, e ni draft, soirée sans jeu choisi
                         (§12.3). Retourne { destroy() }.
   Lien direct (PROTOCOL §14.6) : lien allumé pour la salle, chaque carte de téléphone dit « Direct · 2 ms », « Lien
     direct… » ou « Par Internet », relu chaque seconde dans ArcadianDirect.host().seat(pid) ; conseil « même Wi-Fi »
     sous le QR, alerte du salon 12 s après un hello resté sans canal. Lien éteint, ni état sur les cartes, ni conseil,
     ni alerte (décision du 2026-11-29). ?net=1 ajoute un relevé par siège (chemin, aller-retour, avance sur le relais).
     §14.7 : le miroir passe aussi par le canal 'mir' (createFeed) ; ?net=1 en montre les compteurs (NET_MIRROR) et,
     par siège, le canal 'mir' ouvert. Testé par scripts/test-e2e-phone.js (« direct »).
   Soirée gardée (demande du propriétaire, 2026-11-14) : une soirée qui change de jeu garde son code et le secret de
     l'hôte dans localStorage (KEEP_KEY), avec le résumé que lit le bandeau du site ; chaque ouverture de play.html la
     reprend (resume), ?g= y change le jeu, ?nouvelle=1 la termine puis en ouvre une autre, ?fin=1 la termine (end).
     Grand QR tant qu'aucun téléphone n'est là, puis pastille au coin ; « Retirer de la soirée » (kick) et « Terminer la
     soirée », confirmés dans la page. Testé par scripts/test-e2e.js (« soiree »).

   Dépend de window.ARCADIAN (/js/config.js), window.ArcadianAPI (/js/api.js), globalThis.ArcadianRelay
   (/sdk/net/relay-client.js), globalThis.ArcadianQR (/sdk/host/qr.js), globalThis.ArcadianFrame
   (/sdk/kernel/frame.js : document du bac à sable) et des tables de globalThis.ArcadianKernel (/sdk/kernel/kernel.js,
   chargé aussi par la page : couleurs, palette, sons, paintPhone, ASK). Facultatifs : globalThis.ArcadianMirrorFeed
   (/sdk/host/mirror-feed.js), globalThis.ArcadianPad (/sdk/controller/pad.js) et globalThis.ArcadianDirect
   (/sdk/net/direct-link.js) ; sans eux, ni miroir, ni siège local, ni lien direct. */
(() => {
  'use strict'

  // NOTE 2026-11 : 12 s ne suffisaient pas à Boom Royal (jeu de plusieurs centaines de milliers de caractères) sur un
  //   ordinateur chargé : l'écran disait « Le jeu ne répond pas » alors qu'il démarrait (2026-11-29, 3,5 s sur une
  //   machine calme). 45 s laissent démarrer un gros jeu ; un cadre vraiment bloqué finit toujours en erreur.
  const READY_TIMEOUT_MS = 45000
  const BEGUN_TIMEOUT_MS = 6000
  const COUNTDOWN_FROM = 3
  // PROTOCOL §15.4 : la manche part seule 3 s après le dernier « Je suis prêt » (décision du propriétaire, 2026-11-14).
  const AUTO_START_S = 3
  const GO_MS = 700
  const PREVIEW_RESTART_MS = 2500
  const SCORE_PUSH_MS = 2000
  // NOTE 2026-11 : le relais accepte 240 messages/s de l'hôte depuis l'écran privé et le miroir (PROTOCOL §9.2). Les
  // messages qui peuvent se perdre (tell, rumble, score) s'arrêtent à 200 : la marge reste aux images et aux bandes.
  const SEND_BUDGET_PER_SEC = 200
  const TOAST_MS = 3200
  // PROTOCOL §10.3 : pendant la manche, les boutons et le curseur s'effacent après 3 s sans pointeur ni touche.
  const CHROME_IDLE_MS = 3000
  // §14.6 : l'état du lien de chaque téléphone est relu une fois par seconde. NET_GRACE_MS : « Lien direct… » tant que
  // le téléphone vient d'arriver ou d'envoyer son hello ; NOTE 2026-11 : 12 s, car la manette prépare WebRTC avant le
  // hello (jusqu'à 6 s sur un téléphone lent) et la négociation a 10 s ; aucune alerte avant ce délai.
  const NET_TICK_MS = 1000
  const NET_GRACE_MS = 12000
  // §14.1 : deux adresses STUN au plus ; jamais de TURN (aucun relais de média, §14.4).
  const ICE_MAX = 2
  // Relevé ?net=1 : compteurs de ArcadianDirect.host().stats() montrés, dans cet ordre, avec leur libellé.
  const NET_STATS = [['opened', 'canaux ouverts'], ['attempts', 'tentatives'], ['failed', 'échecs'], ['direct', 'par le canal'],
    ['relay', 'par le relais'], ['late', 'en retard'], ['duplicates', 'doublons']]
  // Même relevé, miroir par le canal (§14.7) : stats() du flux du miroir (feed : sièges servis par le canal, bandes
  // remises, refus) puis du lien direct (link : bandes parties par 'mir', canaux 'mir' fermés pour un message interdit).
  // NOTE 2026-11 : chaque compteur n'est montré que s'il existe ; un flux ou un lien d'avant le canal 'mir' n'en a pas.
  const NET_MIRROR = [['feed', 'live', 'sièges servis'], ['feed', 'directSent', 'bandes remises'], ['feed', 'directRefused', 'refus'],
    ['link', 'mirSent', 'bandes parties'], ['link', 'mirRefused', 'canaux fermés']]
  const STORE_PREFIX = 'arcadian.host.'
  const LOADING_TEXT = 'Chargement du jeu…'

  const CONTROL_LABELS = {
    'dpad': 'Croix directionnelle', 'dpad+a': 'Croix + 1 bouton', 'dpad+ab': 'Croix + 2 boutons',
    'stick': 'Joystick', 'stick+a': 'Joystick + 1 bouton', 'stick+ab': 'Joystick + 2 boutons',
    'lr': 'Gauche / droite', 'lr+a': 'Gauche / droite + 1 bouton', 'tap': 'Un gros bouton', 'abcd': '4 boutons de couleur',
    'ab': 'Deux gros boutons',
  }

  // PROTOCOL §16.4 : un titre de fin (a.award) tient en 16 caractères, comme AWARD.CHARS du noyau.
  const AWARD_MAX = 16
  // PROTOCOL §16.5 : classement de la soirée, recopié par salle dans sessionStorage ; 8 lignes à l'écran, et une
  // borne sur ce qu'on relit (une page qui a écrit n'importe quoi sous cette clé ne fait pas grossir l'écran).
  const SOIREE_PREFIX = 'arcadian.soiree.'
  const SOIREE_SHOWN = 8
  const SOIREE_KEEP = 64

  // NOTE 2026-11 : soirée gardée par cet ordinateur (demande du propriétaire, 2026-11-14) : le même code toute la soirée,
  // d'un jeu à l'autre, catalogue et rechargements compris. Avant, le code ne vivait qu'en mémoire : tout rechargement
  // ou passage par le catalogue ouvrait une autre salle et faisait rescanner. localStorage, car l'hôte passe par
  // d'autres pages ; jamais l'adresse IP, la même pour tout un Wi-Fi. Chaque téléphone garde son jeton de place, sa clé
  // à lui. La même entrée sert de résumé au bandeau du site (web/js/chrome.js) : code, joueurs, jeu, date.
  const KEEP_KEY = 'arcadian.soiree'
  // NOTE 2026-11 : la grâce de l'hôte d'une soirée au relais (PARTY_GRACE_MS, 15 min), comptée depuis `date`, le dernier
  //   contact de l'écran avec le relais. Passé ce délai, les téléphones ont reçu bye host_left et oublié le code : la
  //   salle renaîtrait vide sous le même code, avec « les manettes reviennent seules » (avant : 6 h, relecture 2026-11).
  const KEEP_TTL_MS = 15 * 60000
  const KEEP_BEAT_MS = 60000
  const KEEP_CODE = /^[A-Z]{4}$/
  // §12.6, règle 5 : retraits de la soirée (nonces que le relais met dans pl.ban), redits à une salle qui renaît.
  const KEEP_BANS = 64
  const BAN_RE = /^[A-Za-z0-9_-]{8}$/
  // Ticket du bandeau du site (web/js/chrome.js), dans le sessionStorage de l'onglet : ?fin= et ?nouvelle= ne terminent
  // la soirée sans question que s'ils le portent ; venus d'ailleurs, l'écran demande (relecture de sécurité, 2026-11).
  const TICKET_KEY = 'arcadian.fin'
  // Fin de soirée : sans fermeture du relais dans ce délai (relais d'avant), l'écran retire lui-même chaque téléphone.
  const END_WAIT_MS = 3000
  // Un ticket ne sert qu'une fois : lu puis effacé, qu'il corresponde ou non.
  function takeTicket(value) {
    let saved = ''
    try {
      saved = String(window.sessionStorage.getItem(TICKET_KEY) || '')
      window.sessionStorage.removeItem(TICKET_KEY)
    } catch { saved = '' }
    return saved.length >= 16 && saved === String(value || '')
  }
  const keeper = {
    read() {
      let s = null
      try { s = JSON.parse(window.localStorage.getItem(KEEP_KEY)) } catch { s = null }
      if (!s || typeof s !== 'object' || !KEEP_CODE.test(String(s.code)) || typeof s.secret !== 'string' || !s.secret || s.secret.length > 256) return null
      if (!Number.isFinite(s.date) || Date.now() - s.date > KEEP_TTL_MS) { keeper.clear(); return null }
      const bans = Array.isArray(s.bans) ? s.bans.filter((b) => typeof b === 'string' && BAN_RE.test(b)).slice(-KEEP_BANS) : []
      return { code: s.code, secret: s.secret, bans }
    },
    // Code de la soirée gardée, quelle que soit sa date : un autre onglet a pu en ouvrir une autre (keepSoiree).
    code() {
      try {
        const s = JSON.parse(window.localStorage.getItem(KEEP_KEY))
        return s && typeof s === 'object' && KEEP_CODE.test(String(s.code)) ? s.code : ''
      } catch { return '' }
    },
    write(data) { try { window.localStorage.setItem(KEEP_KEY, JSON.stringify(data)) } catch { /* soirée tenue par cette page seule */ } },
    // Un autre onglet a pu ouvrir une autre soirée entre-temps : avec un code, on n'efface que celle-là.
    clear(code) {
      try {
        const s = code ? JSON.parse(window.localStorage.getItem(KEEP_KEY)) : null
        if (!code || !s || s.code === code) window.localStorage.removeItem(KEEP_KEY)
      } catch { /* rien à oublier */ }
    },
  }

  // Siège local (PROTOCOL §9.4) : nom vu par les autres joueurs, et ce qu'est un « téléphone » pour l'écran hôte
  // (pointeur tactile, plus petit côté de l'écran de 600 px au plus : ni une TV, ni un ordinateur, ni une tablette).
  const LOCAL_NAME = 'HOTE'
  const NARROW_SCREEN_MAX_PX = 600
  // Bits des boutons dans une entrée de manette [x, y, masque] (PROTOCOL §4).
  const BUTTON_BITS = { a: 1, b: 2, c: 4, d: 8 }
  const AXIS_MAX = 100

  // Personnage pixel du salon, dessiné à la couleur du joueur.
  const AVATAR = ['..####..', '.######.', '##.##.##', '########', '########', '.#.##.#.', '#......#', '.#....#.']
  const ROBOT = ['...##...', '.######.', '#.#..#.#', '########', '.######.', '..#..#..', '.##..##.', '........']
  // Photo de profil (PROTOCOL §10.6) : le relais vérifie l'identifiant du compte avant de le répéter dans pj ;
  // l'hôte le borne encore, puisqu'il le place dans une adresse.
  const AVATAR_ID = /^[A-Za-z0-9_-]{1,64}$/

  const TEAM_NAMES = ['VERTS', 'ROSES', 'CYANS', 'JAUNES']

  // NOTE 2026-11 : libellés des trois rythmes (SPEC §2) tels que le site les montre ; web/js/taxonomy.js n'est pas
  // chargé par play.html, d'où cette copie, à tenir alignée.
  const MODE_LABELS = { realtime: 'Temps réel', turns: 'Tour par tour', mixed: 'Tours et phases tous ensemble' }
  // Modes où le noyau annonce des tours (SPEC §12) : mixed se comporte comme turns, avec des phases tous ensemble.
  const TURN_MODES = ['turns', 'mixed']
  // Pastille du format hors manche courte, et consignes du téléphone de « Comment jouer », écrites pour être lues de
  // loin sur un téléviseur. NOTE 2026-11 : les scènes de web/js/filter-art.js du salon redisaient ces pastilles en
  // vignettes illisibles de loin ; retirées, le salon tient dans un écran de télé.
  const FORMAT_CAPTIONS = { adventure: 'Aventure à niveaux', survival: 'Survie : bats le record' }
  const PHONE_CAPTIONS = {
    secret: 'Ton téléphone te montrera des secrets : garde-le pour toi',
    text: 'Tu écriras quelques mots sur ton téléphone',
  }

  // PROTOCOL §12.1 : une soirée a huit sièges, quel que soit le jeu ; un jeu en prend game.max à la fois.
  const PARTY_SEATS = 8
  // Grille de la soirée : cartes servies par GET /games, jeux foule exclus (§12.1, ils s'ouvrent par ?g=).
  const GRID_MAX = 48
  const SHOT_URL = /^(https?:\/\/[^\s"'<>]+|\/[^\s"'<>]*)$/
  // PROTOCOL §13.1 : bornes d'une demande de saisie si le noyau chargé ne publie pas ArcadianKernel.ASK.
  const ASK_DEFAULTS = { MIN: 4, MAX: 40, TEXT: 20 }
  const ASK_ID_MAX = 9999
  // Siège local : sans fermeture du jeu, le champ se rouvre (réponse refusée par le noyau, texte vide une fois nettoyé).
  const ASK_RETRY_MS = 2000

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag)
    if (typeof attrs === 'string') node.className = attrs
    else if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue
        if (key === 'class') node.className = value
        else if (key === 'text') node.textContent = value
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
        else node.setAttribute(key, value === true ? '' : String(value))
      }
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) node.append(kid)
    return node
  }

  function sprite(rows, color, label) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 ' + rows[0].length + ' ' + rows.length)
    svg.setAttribute('shape-rendering', 'crispEdges')
    svg.setAttribute('class', 'host-avatar')
    if (label) svg.setAttribute('aria-label', label)
    else svg.setAttribute('aria-hidden', 'true')
    let d = ''
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') d += 'M' + x + ' ' + y + 'h1v1h-1z' })
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    path.setAttribute('fill', color)
    svg.append(path)
    return svg
  }

  // Le stockage peut être refusé (navigation privée) : les réglages vivent alors le temps de la page.
  const store = {
    get(key) { try { return JSON.parse(window.localStorage.getItem(STORE_PREFIX + key)) } catch { return null } },
    set(key, value) { try { window.localStorage.setItem(STORE_PREFIX + key, JSON.stringify(value)) } catch { /* réglage non mémorisé */ } },
  }

  function readParams(params) {
    let p
    if (params instanceof URLSearchParams) p = params
    else if (typeof params === 'string') p = new URLSearchParams(params)
    else if (params && typeof params === 'object') {
      p = new URLSearchParams()
      for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined) p.set(k, String(v))
    } else p = new URLSearchParams(window.location.search)
    const preview = ['1', 'true', 'yes'].includes(String(p.get('preview') || '').toLowerCase())
    const pick = (k) => String(p.get(k) || '').trim()
    // PROTOCOL §11.2 : ?style= règle d'avance le style du salon ; il n'est retenu que s'il est dans les styles du noyau.
    // §14.1 : ?direct=1 allume le lien direct pour cet écran, ?direct=0 l'éteint ; sinon ARCADIAN.DIRECT décide.
    const direct = pick('direct') === '1' ? true : pick('direct') === '0' ? false : null
    // §14.6 : ?net=1 affiche le relevé du lien direct par siège (essai réel, docs/ESSAI-REEL.md).
    const net = pick('net') === '1'
    // Soirée gardée : ?nouvelle= termine la soirée en cours et en ouvre une autre, ?fin= la termine seulement (lien
    // « Terminer » du bandeau du site). La valeur est le ticket du bandeau (takeTicket) ; sans lui, l'écran demande.
    const extra = { preview, style: pick('style'), direct, net, fresh: pick('nouvelle').slice(0, 64), end: pick('fin').slice(0, 64) }
    if (pick('e')) return Object.assign({ kind: 'event', code: pick('e') }, extra)
    if (pick('draft')) return Object.assign({ kind: 'draft', id: pick('draft') }, extra)
    if (pick('g')) return Object.assign({ kind: 'game', slug: pick('g') }, extra)
    // §12.3 : sans jeu dans l'adresse, la soirée s'ouvre d'abord et l'hôte choisit le jeu dans la grille.
    return Object.assign({ kind: 'party' }, extra)
  }

  const siteBase = () => String((window.ARCADIAN && window.ARCADIAN.SITE_URL) || window.location.origin).replace(/\/+$/, '')
  const joinUrl = (code) => siteBase() + '/c.html?r=' + encodeURIComponent(code)
  const shortAddress = () => siteBase().replace(/^https?:\/\//, '').replace(/^www\./, '') + '/c.html'
  // Un téléphone ne joint pas « localhost » : en développement, il faut ouvrir l'hôte par l'IP du réseau local.
  const unreachableFromPhones = () => /^(localhost|127\.|\[::1\])/.test(siteBase().replace(/^https?:\/\//, ''))

  const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one)
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)))

  // NOTE 2026-11 : le salon et le relais n'utilisent que la fiche du serveur, tirée du rapport du validateur. Celle que
  // poste l'iframe vient d'un code tiers, qui peut écrire avant l'amorce : seul hasBot, absent de la fiche, y est lu.
  const validCard = (c) => Boolean(c && typeof c.title === 'string' && typeof c.tagline === 'string' && typeof c.controls === 'string'
    && c.players && Number.isInteger(c.players.min) && Number.isInteger(c.players.max) && Number.isInteger(c.duration))

  // SPEC §12 : durée d'un tour, en secondes entières. Annonces de tour aux téléphones : 4 par seconde au plus.
  const TURN_SECONDS = { min: 3, max: 30 }
  // §17.6 : délai après le dernier cran du curseur qui règle le chrono, avant de redire la fiche aux téléphones.
  const TURN_RETELL_MS = 400
  const TURN_ANNOUNCE_GAP_MS = 250
  // v1.7 (turn.order 'random') : la flèche du sens du tour reste grossie 3 s au début de chaque manche.
  const TURN_DIR_FRESH_MS = 3000
  // SPEC §14 : une aventure compte 20 niveaux au plus depuis la v1.7 (PROTOCOL §17.6, 12 avant).
  const STAGES_MAX = 20
  // PROTOCOL §17.6 : une aventure, une survie ou un match durent jusqu'à une heure ; le relais garde secs jusqu'à 3 600.
  const SECS_MAX = 3600
  // PROTOCOL §17.2 : 2 à 4 modes, clé courte ; le choix de l'écran se garde par jeu dans l'onglet.
  const VARIANT_ID = /^[a-z][a-z0-9]{1,11}$/
  const VARIANTS_MAX = 4
  const VARIANT_LABEL_MAX = 16
  const VARIANT_PREFIX = 'arcadian.variant.'
  // PROTOCOL §17.3 : un match se gagne en 1 à 9 manches, 15 manches jouées au plus.
  const MATCH = { wins: [1, 9], max: 15 }
  // PROTOCOL §17.4 : niveau d'un robot, qu'un appui sur sa pastille fait tourner.
  const BOT_LEVEL = { min: 1, max: 5, initial: 3 }
  // PROTOCOL §17.5 : sauvegarde d'un joueur, ArcadianKernel.SAVE.CHARS si le noyau la publie ; 2 600 octets au relais.
  const SAVE_CHARS = 2000
  const SAVE_BYTES = 2600
  // PROTOCOL §18 (v1.8) : étapes de l'avant-partie, dans cet ordre ; accueil et pret se jouent toujours, les autres
  // seulement si le jeu en a besoin (stepWanted).
  const PRE_STEPS = ['accueil', 'mode', 'reglages', 'mises', 'pret']
  const STEP_LABELS = { accueil: 'Accueil', mode: 'Mode de jeu', reglages: 'Réglages', mises: 'Mises', pret: 'Prêts ?' }
  // Le message entier d'une phase qui porte data.pre tient sous 6 000 octets (le relais ferme l'hôte au-delà de 8 192) :
  // sinon optDefs perd ses dernières entrées, puis profiles et options (fitPre). Seize réglages au plus, valeurs texte
  // de 24 caractères au plus (pick opt).
  const PRE_BYTES = 6000
  const PRE_OPTS_MAX = 16
  const PRE_TEXT_MAX = 24
  const PRE_LABEL_MAX = 40
  // NOTE 2026-11 (relecture-16, n°6) : forme des clés d'option commune au relais, à la manette, au noyau et au lint
  // (règle J1) ; l'ancienne, sans majuscule et de 12 caractères au plus, cachait botLevel au chef de partie.
  const OPT_KEY = /^[a-z][a-zA-Z0-9]{0,15}$/
  // NOTE 2026-11 (relecture-16, n°3) : la phase redite à toute la salle part au plus une fois par 250 ms.
  const PRE_RETELL_MS = 250
  // NOTE 2026-11 (contre-relecture 9, n°1) : en foule, chaque envoi part à des milliers de téléphones (6 Ko au plus
  // chacun) : une fois par 2 s au plus, et seule une entrée neuve ou le chef y redemande la phase entière.
  const PRE_RETELL_CROWD_MS = 2000
  // NOTE 2026-11 (contre-relecture 9, n°4) : un changement de mode venu d'un téléphone fait relire sa sauvegarde à
  // chaque manette (GET /api/saves) ; un par seconde au plus, l'écran gardant les siens libres.
  const VARIANT_PICK_MS = 1000
  // L'écran n'attend jamais le serveur (demande du propriétaire, 2026-11-30) : fiche et code d'un jeu officiel sont
  // servis par le site lui-même, comme le noyau. Slug de la même forme que ceux du serveur (pas de « .. » ni de « / »).
  const OFFICIAL_INDEX = '/assets/games/index.json'
  const OFFICIAL_CODE = '/sdk/games/'
  const OFFICIAL_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
  // Délai sans salle après lequel la case du QR dit que le serveur se réveille (un relais éveillé répond bien avant).
  const JOIN_WAIT_MS = 2500
  // Compte opaque d'une place connectée (o de sav et de pj, PROTOCOL §18) : 16 chiffres hexadécimaux du serveur.
  const OWNER_ID = /^[0-9a-f]{16}$/
  // PROTOCOL §15.2 : au-delà de 2 048 octets une fois écrite, le relais retire toute la fiche (info de game).
  const INFO_BYTES = 2048
  // Mises : un geste du chef change la mise de −100 à +100 ; bornes du champ bets (SPEC v1.8) ; cagnotte par rangs ou
  // au gagnant, réglée par le chef (pick opt ['pot', …] à l'étape des mises).
  const BET_STEP_MAX = 100
  const BET_LIMIT = 100000
  const BET_STEPS = [-100, -10, -1, 1, 10, 100]
  const POTS = ['rangs', 'gagnant']
  const POT_LABELS = { rangs: 'Par rangs', gagnant: 'Au gagnant' }
  const PROFILE_MAX = 1000000000
  // NOTE 2026-11 : seuil du grade suivant quand la sauvegarde ne dit pas next : la règle de Boom Royal (MT-114,
  // 15 × G(G+1)/2), seul jeu à progression au 2026-11-29. Un jeu qui en suit une autre écrit next dans sa sauvegarde.
  const GRADE_STEP_XP = 15

  // SPEC (v1.8) : bets { min, max, step, default } d'un mode ou de la base. Mal formé ou absent, le jeu se joue sans
  // mise ; chaque borne est ramenée dans [0, 100 000], le défaut dans [min, max].
  function cleanBets(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const min = Number.isInteger(raw.min) ? clampInt(raw.min, 0, BET_LIMIT) : 0
    const max = Number.isInteger(raw.max) ? clampInt(raw.max, min, BET_LIMIT) : BET_LIMIT
    const def = Number.isInteger(raw.default) ? clampInt(raw.default, min, max) : min
    const step = Array.isArray(raw.step) ? raw.step.filter((n) => Number.isInteger(n) && n >= 1 && n <= BET_STEP_MAX).slice(0, 3) : []
    return { min, max, step: step.length ? step : [1, 10, 100], default: def }
  }

  function serverMeta(card, framed) {
    const players = { min: card.players.min, max: card.players.max }
    if (Number.isInteger(card.players.teams)) players.teams = card.players.teams
    // §17.9 : la fiche du serveur ne porte pas fair ; le meta de l'iframe, qui décrit le même mode par défaut, le dit.
    const fair = cleanFair(card.players.fair !== undefined ? card.players.fair : framed && framed.players ? framed.players.fair : undefined, players)
    if (fair) players.fair = fair
    // Une fiche sans mode vient d'un serveur antérieur au tour par tour (PROTOCOL §8.3) : le jeu est en temps réel.
    const mode = TURN_MODES.includes(card.mode) ? card.mode : 'realtime'
    const turnSeconds = mode !== 'realtime' && Number.isInteger(card.turnSeconds) ? clampInt(card.turnSeconds, TURN_SECONDS.min, TURN_SECONDS.max) : null
    const format = kernelList('FORMATS').includes(card.format) ? card.format : 'round'
    const said = (key) => (card[key] !== undefined ? card[key] : framed ? framed[key] : undefined)
    const meta = {
      title: card.title, tagline: card.tagline, controls: card.controls, players, duration: card.duration,
      options: card.options && typeof card.options === 'object' ? card.options : {},
      hasBot: Boolean(framed && framed.hasBot === true),
      mode, turnSeconds,
      // PROTOCOL §11.3 : une fiche d'un serveur antérieur n'en dit rien, et le jeu est alors une manche chacun pour soi.
      format,
      goal: kernelList('GOALS').includes(card.goal) ? card.goal : 'versus',
      style: kernelStyle(card.style),
      // NOTE 2026-11 (PROTOCOL §15.4) : la fiche du serveur n'a pas de howto ; il vient de l'iframe, qui peut mentir,
      // et repasse donc par cleanHowto avec la disposition et l'accroche du serveur. Null sans noyau v1.6.
      howto: kernelHowto(framed && framed.howto, card.controls, card.tagline),
      phoneScreen: card.phoneScreen === true,
      stages: Number.isInteger(card.stages) ? card.stages : null,
      /*
       * NOTE 2026-11 (PROTOCOL §17) : rendu, manches d'un match, sauvegarde et modes. Une fiche du serveur qui ne les
       * porte pas encore laisse l'iframe les dire ; ils ne règlent que l'affichage (surface du siège local, fiche,
       * choix du mode) ou un PUT de sauvegarde que le serveur refuse pour un jeu qui ne déclare pas save.
       */
      // NOTE 2026-11 (§17.1, reprises 13 et 41) : le meta du noyau dit render ; l'iframe, dont le noyau choisit sa
      //   surface d'après la définition, l'emporte sur une fiche de serveur qui l'ignore encore (render: null). Plus
      //   d'indice tiré du source du jeu.
      render: (framed && framed.render === 'flat') || card.render === 'flat' ? 'flat' : null,
      rounds: format === 'match' ? cleanRounds(said('rounds')) : null,
      save: said('save') === true,
    }
    // §17.6 : l'option range qui règle le chrono ; sa valeur choisie au salon est la vraie durée d'un tour (turnLength).
    meta.turnOption = cleanTurnOption(said('turnOption'), meta.options, mode)
    // v1.8 : mise d'une partie à classement ; en coopération, ni rang ni gagnant pour une cagnotte. NOTE 2026-11
    // (relecture-16, n°7, règle W4) : ni en foule, où les joueurs du noyau sont des équipes, sans mise possible.
    meta.bets = meta.goal === 'coop' || players.teams !== undefined ? null : cleanBets(said('bets'))
    // v1.8 (§18.5, §18.6) : habillage et son, champs de la base que seul le meta de l'iframe décrit (un mode n'y touche
    // pas) ; null s'ils manquent ou ne passent pas la revérification.
    meta.theme = cleanTheme(said('theme'), meta.render)
    meta.sound = cleanSound(said('sound'))
    // Les faits de chaque mode (rythme, effectif, durée, disposition, fiche) ne sont que dans le meta de l'iframe ; une
    // fiche de serveur qui les liste sans ces faits ne sert qu'à défaut.
    meta.variants = cleanVariants(framed && Array.isArray(framed.variants) ? framed.variants : card.variants, meta)
    return meta
  }

  function kernelHowto(raw, controls, tagline) {
    const clean = kernelTables().cleanHowto
    if (typeof clean !== 'function') return null
    try { return clean(raw, controls, tagline) } catch { return null }
  }

  // Tables du noyau chargé par la page (PROTOCOL §11.1), seule source des formats, buts et styles.
  // Le montage a lieu même si le noyau manque (load() le signale alors) : d'où le repli sur un objet vide.
  const kernelTables = () => globalThis.ArcadianKernel || {}
  const kernelList = (name) => (Array.isArray(kernelTables()[name]) ? kernelTables()[name] : [])
  // PROTOCOL §16.4 : l'hôte ne se fie pas à l'iframe ; un titre de fin repasse par cleanText du noyau, rogné, coupé à
  // 16 caractères. Sans noyau qui sache le filtrer, ou vide, pas de titre.
  function cleanAward(raw) {
    const clean = kernelTables().cleanText
    if (typeof raw !== 'string' || typeof clean !== 'function') return null
    const text = String(clean(raw.slice(0, AWARD_MAX * 4))).trim().slice(0, AWARD_MAX).trim()
    return text || null
  }
  const kernelStyles = () => {
    const styles = kernelTables().STYLES
    return styles && typeof styles === 'object' ? styles : {}
  }
  const kernelStyle = (id) => (typeof id === 'string' && Object.hasOwn(kernelStyles(), id) ? id : null)

  // PROTOCOL §17.3 : « Match en 3 manches gagnantes » ; sans le compte (fiche qui ne le dit pas), le format seul.
  function formatCaption(format, stages, rounds) {
    if (format === 'match') {
      const wins = rounds && Number.isInteger(rounds.wins) ? rounds.wins : 0
      return wins ? 'Match en ' + wins + (wins > 1 ? ' manches gagnantes' : ' manche gagnante') : 'Match en plusieurs manches'
    }
    if (format === 'adventure' && stages) return 'Aventure en ' + stages + ' niveaux'
    return FORMAT_CAPTIONS[format] || ''
  }

  // { wins, max } du noyau, ou [wins, max] d'une fiche relayée ; hors des bornes du §17.3, rien.
  function cleanRounds(raw) {
    const pair = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw.wins, raw.max] : null
    if (!pair || !Number.isInteger(pair[0]) || !Number.isInteger(pair[1])) return null
    const [wins, max] = pair
    if (wins < MATCH.wins[0] || wins > MATCH.wins[1] || max < wins || max > MATCH.max) return null
    return { wins, max }
  }

  // PROTOCOL §17.6 : turn.option nomme une option range de 3 à 30 s des options du jeu ; sinon null, chrono fixe.
  function cleanTurnOption(key, options, mode) {
    if (mode === 'realtime' || typeof key !== 'string' || !options || !Object.hasOwn(options, key)) return null
    const o = options[key]
    const ok = o && o.type === 'range' && Number.isInteger(o.min) && Number.isInteger(o.max) && o.min >= TURN_SECONDS.min && o.max <= TURN_SECONDS.max
    return ok ? key : null
  }

  function cleanPlayers(raw) {
    if (!raw || typeof raw !== 'object' || !Number.isInteger(raw.min) || !Number.isInteger(raw.max)) return null
    if (raw.min < 1 || raw.max > PARTY_SEATS || raw.min > raw.max) return null
    const out = { min: raw.min, max: raw.max }
    const fair = cleanFair(raw.fair, out)
    if (fair) out.fair = fair
    return out
  }

  // NOTE 2026-11 (PROTOCOL §17.9) : effectifs à départs égaux, revérifiés comme le noyau les contrôle (A4), puisque la
  // liste vient de l'iframe, donc d'un code tiers. Null quand elle manque ou sort de [min, max] ; jamais en foule.
  function cleanFair(raw, pl) {
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > PARTY_SEATS || pl.teams !== undefined) return null
    for (let i = 0; i < raw.length; i++) {
      if (!Number.isInteger(raw[i]) || raw[i] < pl.min || raw[i] > pl.max || (i > 0 && raw[i] <= raw[i - 1])) return null
    }
    return raw.slice()
  }

  // « 2, 4 ou 8 joueurs » : la liste de fair, lisible de loin.
  const fairList = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' ou ' : '') + plural(list[list.length - 1], 'joueur', 'joueurs')

  // Libellé d'un mode : filtre des fiches du noyau (howtoText, caractères de HOWTO.CHARS), 2 à 16 caractères.
  function variantLabel(raw) {
    if (typeof raw !== 'string') return ''
    const text = kernelTables().howtoText
    const label = typeof text === 'function' ? String(text(raw, VARIANT_LABEL_MAX)) : raw.replace(/\s+/g, ' ').trim().slice(0, VARIANT_LABEL_MAX)
    return label.length >= 2 ? label : ''
  }

  /*
   * NOTE 2026-11 (PROTOCOL §17.2) : la fiche du serveur ne décrit que le mode par défaut ; les autres viennent de
   * meta.variants, posté par l'iframe, donc d'un code tiers. Chaque champ est revérifié ici, et un champ faux reprend
   * la valeur de la base : un mode mal décrit se joue quand même, le noyau le résout de son côté.
   */
  function cleanVariant(v, base) {
    if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !VARIANT_ID.test(v.id)) return null
    const label = variantLabel(v.label)
    if (!label) return null
    const mode = Object.hasOwn(MODE_LABELS, v.mode) ? v.mode : base.mode
    const turnSeconds = mode === 'realtime' ? null
      : Number.isInteger(v.turnSeconds) ? clampInt(v.turnSeconds, TURN_SECONDS.min, TURN_SECONDS.max) : base.turnSeconds
    // Les options sont celles du jeu, communes aux modes ; un mode qui n'en dit rien (iframe d'avant) garde celle de la base.
    const turnOption = cleanTurnOption(v.turnOption === undefined ? base.turnOption : v.turnOption, base.options, mode)
    const format = kernelList('FORMATS').includes(v.format) ? v.format : base.format
    const goal = kernelList('GOALS').includes(v.goal) ? v.goal : base.goal
    const stages = format !== 'adventure' ? null : Number.isInteger(v.stages) ? clampInt(v.stages, 2, STAGES_MAX) : base.stages
    const rounds = format === 'match' ? cleanRounds(v.rounds) || base.rounds : null
    // Un jeu foule garde ses équipes : un mode n'en change pas l'effectif.
    const players = base.players.teams !== undefined ? base.players : cleanPlayers(v.players) || base.players
    const duration = Number.isInteger(v.duration) ? clampInt(v.duration, 30, SECS_MAX) : base.duration
    const controls = Object.hasOwn(CONTROL_LABELS, v.controls) ? v.controls : base.controls
    const howto = v.howto && typeof v.howto === 'object' ? kernelHowto(v.howto, controls, base.tagline)
      : controls === base.controls ? base.howto : kernelHowto(null, controls, base.tagline)
    // v1.8 : un mode qui ne dit rien de bets garde la mise de la base ; null ou false la retire (coopération et foule :
    // jamais, W4).
    const bets = goal === 'coop' || players.teams !== undefined ? null : v.bets === undefined ? base.bets || null : cleanBets(v.bets)
    return { id: v.id, label, mode, turnSeconds, turnOption, format, goal, stages, rounds, players, duration, controls, howto, bets }
  }

  // Deux modes au moins, quatre au plus, sans doublon : sinon le jeu se présente comme un jeu d'un seul mode.
  function cleanVariants(raw, base) {
    const out = []
    for (const v of Array.isArray(raw) ? raw.slice(0, VARIANTS_MAX) : []) {
      const clean = cleanVariant(v, base)
      if (clean && !out.some((x) => x.id === clean.id)) out.push(clean)
    }
    return out.length >= 2 ? out : []
  }

  const playersText = (pl) => (pl.teams !== undefined ? pl.teams + ' équipes, jusqu’à ' + pl.max + ' joueurs'
    : pl.min === pl.max ? plural(pl.min, 'joueur', 'joueurs') : pl.min + ' à ' + pl.max + ' joueurs')

  // Ligne de faits d'un bouton de mode (« Tour par tour · 2 à 6 joueurs »), puis ce qui le distingue encore.
  function variantFacts(v) {
    const more = [formatCaption(v.format, v.stages, v.rounds)]
    if (v.goal === 'coop') more.push('Tous ensemble contre le jeu')
    return { main: (MODE_LABELS[v.mode] || MODE_LABELS.realtime) + ' · ' + playersText(v.players), more: more.filter(Boolean).join(' · ') }
  }

  // Seuls ces champs changent d'un mode à l'autre ; titre, accroche, options et robots restent ceux du jeu.
  const VARIANT_FIELDS = ['mode', 'turnSeconds', 'turnOption', 'format', 'goal', 'stages', 'rounds', 'players', 'duration', 'controls', 'howto', 'bets']
  function withVariant(base, v) {
    const out = Object.assign({}, base, { variant: v ? v.id : null, variantLabel: v ? v.label : null })
    if (v) for (const key of VARIANT_FIELDS) out[key] = v[key]
    return out
  }

  // Ce que l'iframe demande d'envoyer aux téléphones est borné ici, quoi que fasse le noyau (SPEC §8, G1) : un jeu
  // peut poster directement vers l'hôte sans passer par a.tell ni a.rumble.
  const TELL_CHARS = 20
  const RUMBLE_MAX_MS = 400
  // Par joueur et par seconde : le noyau espace déjà ses tell de 250 ms ; au-delà, c'est une rafale, pas un jeu.
  // Le noyau envoie au plus 10 images privées par seconde et par joueur (PHONE.EVERY = 6 pas) : 12 laisse de la marge.
  // Demandes de saisie : 10 par joueur et par manche dans le noyau (ASK.PER_ROUND), ouverture et fermeture comprises 5/s.
  const RELAY_PER_SEC = { tell: 5, rumble: 5, screen: 12, ask: 5 }
  // Taille maximale d'une image privée si le noyau chargé ne la publie pas (ArcadianKernel.PHONE.MAX_CHARS, §9.2).
  const PHONE_MAX_CHARS = 6000
  const cleanTell = (text) => String(text == null ? '' : text).slice(0, 200).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9 .,!?:+=/'%-]/g, ' ').replace(/ +/g, ' ').trim().slice(0, TELL_CHARS).trim()

  // PROTOCOL §11.3 : bornes des images d'un jeu. Ce que rend l'API est revérifié avant d'entrer dans le bac à sable.
  const ASSETS_MAX = 8
  const ASSET_NAME = /^[a-z0-9-]{2,16}$/
  const ASSET_MODES = ['pixel', 'original']
  const ASSET_SIDE_MAX = 256
  // 200 Ko de PNG font 273 068 caractères en base64.
  const ASSET_B64_MAX = 273068
  const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

  function cleanAssets(raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    for (const [name, a] of Object.entries(raw)) {
      if (Object.keys(out).length >= ASSETS_MAX) break
      if (!ASSET_NAME.test(name) || !a || !ASSET_MODES.includes(a.mode)) continue
      if (typeof a.png !== 'string' || a.png.length > ASSET_B64_MAX || !BASE64.test(a.png)) continue
      out[name] = { mode: a.mode, w: clampInt(a.w, 1, ASSET_SIDE_MAX), h: clampInt(a.h, 1, ASSET_SIDE_MAX), png: a.png }
    }
    return out
  }

  /*
   * PROTOCOL §17.5 : sauvegarde d'un joueur, objet simple dont le JSON tient en SAVE.CHARS caractères (2 000) et sous
   * la borne du relais en octets. Elle vient d'une manette (sav) ou du jeu (result.saves) : revérifiée dans les deux
   * sens, rendue comme copie neuve pour que personne ne garde de référence sur l'objet d'un autre.
   */
  function cleanSave(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.getPrototypeOf(data) !== Object.prototype) return null
    let text
    try { text = JSON.stringify(data) } catch { return null }
    const K = kernelTables()
    const chars = K.SAVE && Number.isInteger(K.SAVE.CHARS) ? K.SAVE.CHARS : SAVE_CHARS
    if (typeof text !== 'string' || text.length > chars || new TextEncoder().encode(text).length > SAVE_BYTES) return null
    return JSON.parse(text)
  }

  /*
   * v1.8 (PROTOCOL §18.5, §18.6) : habillage (theme) et son (sound) propres à un jeu. La fiche du serveur n'en dit rien :
   * ils viennent du meta de l'iframe, donc d'un code tiers, et sont revérifiés ici avec les tables du noyau chargé par
   * la page (FONTS, THEME, SOUND, contrastOf) ; les replis ne servent qu'à un noyau qui ne les publierait pas.
   */
  const THEME_COLORS = ['bg', 'panel', 'ink', 'muted', 'accent', 'accent2', 'good', 'bad']
  const THEME_DEFAULTS = { RADIUS: [0, 28], BORDER: [0, 6], DEFAULT_RADIUS: 12, DEFAULT_BORDER: 2, INK: 4.5, ACCENT: 3 }
  const HEX6 = /^#[0-9a-f]{6}$/i
  // Fichiers d'un jeu officiel : web/assets/audio/<slug>/, slug de même forme qu'au serveur (SLUG_RE de server/api/games.js).
  const AUDIO_ROOT = '/assets/audio/'
  const AUDIO_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
  const SOUND_DEFAULTS = { NAME: '^[a-z][a-z0-9]{0,15}$', FILE: '^[a-z0-9][a-z0-9-]{0,47}\\.mp3$', NAMES: 32,
    PHASES: ['lobby', 'play', 'tense', 'podium'], SFX_BYTES: 400000, MUSIC_BYTES: 3000000, GAME_BYTES: 12000000,
    LAYERS: 8, WAVES: ['sine', 'square', 'sawtooth', 'triangle'], FREQ: [20, 12000], SPAN: 2, MIN_DUR: 0.01 }
  // Son de l'écran d'un jeu sans fichier servi par le site (brouillon, jeu d'un créateur) : un seul pour tous, puisqu'il
  // ne garde aucun fichier décodé, seulement les recettes du jeu en cours.
  const RECIPES_AUDIO = '~recettes'
  // Sons que l'écran joue lui-même : arrivée d'un téléphone, compte à rebours, départ.
  const HOST_SFX = ['coin', 'blip', 'power']
  /*
   * NOTE 2026-11 : salon et podium se jouent sur le son de l'écran, qui s'éveille au premier geste sur la page et survit
   * au cadre ; la manche (play, tense) dans le bac à sable. Ces deux fichiers ne partent donc jamais au cadre : sa fin de
   * manche passe seule au podium (sandbox.js), qui y reste muet au lieu de jouer une seconde fois par-dessus l'écran.
   */
  const HOST_PHASES = ['lobby', 'podium']
  const FRAME_PHASES = ['play', 'tense']
  // Police d'un thème : famille de ArcadianKernel.FONTS, fichier woff2 servi par le site (font-src 'self').
  const FONT_FAMILY = /^[A-Za-z0-9 -]{1,40}$/
  const FONT_FILE = /^\/assets\/fonts\/[a-z0-9-]{1,48}\.woff2$/

  // Q5 revérifié : jeu plat seulement, huit couleurs #rrggbb, contrastes de ink et accent sur bg. Une police inconnue
  // vaut null (repli de la feuille) ; un thème faux ou absent laisse l'habillage d'Arcadian.
  function cleanTheme(raw, render) {
    if (render !== 'flat' || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const K = kernelTables()
    const lim = Object.assign({}, THEME_DEFAULTS, K.THEME || {})
    const colors = {}
    for (const key of THEME_COLORS) {
      const c = raw.colors && typeof raw.colors === 'object' ? raw.colors[key] : undefined
      if (typeof c !== 'string' || !HEX6.test(c)) return null
      colors[key] = c.toLowerCase()
    }
    const ratio = typeof K.contrastOf === 'function' ? K.contrastOf : null
    if (ratio && (ratio(colors.ink, colors.bg) < lim.INK || ratio(colors.accent, colors.bg) < lim.ACCENT)) return null
    const fonts = K.FONTS && typeof K.FONTS === 'object' ? K.FONTS : {}
    const f = raw.font && typeof raw.font === 'object' ? raw.font : {}
    const font = (id) => (typeof id === 'string' && Object.hasOwn(fonts, id) ? id : null)
    const num = (v, range, def) => (Number.isInteger(v) ? clampInt(v, range[0], range[1]) : def)
    return { font: { title: font(f.title), text: font(f.text) }, colors,
      radius: num(raw.radius, lim.RADIUS, lim.DEFAULT_RADIUS), border: num(raw.border, lim.BORDER, lim.DEFAULT_BORDER) }
  }

  // Bornes de H7 lues dans le noyau, dont les expressions arrivent en texte (ArcadianKernel.SOUND.NAME et FILE).
  function soundLimits() {
    const lim = Object.assign({}, SOUND_DEFAULTS, kernelTables().SOUND || {})
    const re = (src, def) => { try { return new RegExp(typeof src === 'string' ? src : def) } catch { return new RegExp(def) } }
    return Object.assign(lim, { name: re(lim.NAME, SOUND_DEFAULTS.NAME), file: re(lim.FILE, SOUND_DEFAULTS.FILE) })
  }

  // Ce que l'écran lit de sound : fichier par nom de son, fichier par phase de musique, couches de chaque recette (meta
  // du noyau v1.8). Un nom de fichier entre dans une adresse : il doit avoir la forme stricte de H7. NOTE 2026-11
  // (relecture-14, n°3) : un meta qui ne donne que les noms des recettes (liste) n'en laisse aucune à jouer ici.
  function cleanSound(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const lim = soundLimits()
    const files = {}
    const music = {}
    const recipes = {}
    const given = raw.files && typeof raw.files === 'object' ? raw.files : {}
    for (const [name, file] of Object.entries(given).slice(0, lim.NAMES)) {
      if (lim.name.test(name) && typeof file === 'string' && lim.file.test(file)) files[name] = file
    }
    const phases = raw.music && typeof raw.music === 'object' ? raw.music : {}
    for (const ph of lim.PHASES) if (typeof phases[ph] === 'string' && lim.file.test(phases[ph])) music[ph] = phases[ph]
    const rec = raw.recipes && typeof raw.recipes === 'object' && !Array.isArray(raw.recipes) ? raw.recipes : {}
    for (const [name, list] of Object.entries(rec).slice(0, lim.NAMES)) {
      if (!lim.name.test(name) || !Array.isArray(list) || list.length < 1 || list.length > lim.LAYERS) continue
      if (list.every((l) => layerOk(l, lim))) recipes[name] = list.map((l) => l.slice())
    }
    const any = (o) => Object.keys(o).length > 0
    return any(files) || any(music) || any(recipes) ? { files, music, recipes } : null
  }

  // Couche jouable par le son du noyau (soundLayerOk, H7) : ['tone', onde, f0, f1, début, durée, volume] ou ['noise', f0,
  // f1, début, durée, volume]. Revérifiée ici : une recette que ce son refuserait laisserait passer le son commun
  // d'Arcadian dans un jeu thémé, alors qu'une recette écartée ici laisse ce nom muet (hostSfx).
  function layerOk(l, lim) {
    if (!Array.isArray(l)) return false
    const tone = l[0] === 'tone'
    if ((!tone && l[0] !== 'noise') || l.length !== (tone ? 7 : 6) || (tone && !lim.WAVES.includes(l[1]))) return false
    const [f0, f1, at, dur, vol] = l.slice(tone ? 2 : 1)
    if (![f0, f1, at, dur, vol].every((x) => typeof x === 'number' && Number.isFinite(x))) return false
    const freq = (f) => f >= lim.FREQ[0] && f <= lim.FREQ[1]
    return freq(f0) && freq(f1) && at >= 0 && dur >= lim.MIN_DUR && at + dur <= lim.SPAN && vol >= 0 && vol <= 1
  }

  // Polices déjà posées par cette page dans document.fonts : une soirée repasse par le même jeu, une seule fois chacune.
  const fontsAdded = new Set()

  /*
   * Pile CSS d'une police du thème ('"Fredoka", sans-serif'), dont les fichiers sont posés par FontFace : le latin
   * chargé tout de suite, le latin étendu par le navigateur s'il en affiche un caractère (plages de ArcadianKernel.FONTS).
   * Police inconnue : '' (la feuille garde son repli). Sans FontFace, la pile vaut quand même : repli sans-serif.
   */
  function fontStack(id) {
    const fonts = kernelTables().FONTS
    const f = typeof id === 'string' && fonts && Object.hasOwn(fonts, id) ? fonts[id] : null
    if (!f || typeof f.family !== 'string' || !FONT_FAMILY.test(f.family)) return ''
    if (!fontsAdded.has(id) && typeof FontFace === 'function' && document.fonts && typeof document.fonts.add === 'function') {
      fontsAdded.add(id)
      const files = Array.isArray(f.files) ? f.files : []
      files.forEach((file, i) => {
        if (!file || typeof file.src !== 'string' || !FONT_FILE.test(file.src)) return
        try {
          const desc = { weight: typeof f.weight === 'string' ? f.weight : 'normal', display: 'swap' }
          if (typeof file.range === 'string') desc.unicodeRange = file.range
          const face = new FontFace(f.family, 'url("' + file.src + '") format("woff2")', desc)
          document.fonts.add(face)
          if (i === 0) face.load().catch(() => { /* fichier absent : la pile retombe sur son repli */ })
        } catch { /* descripteur refusé par ce navigateur : repli de la pile */ }
      })
    }
    const fallback = ['serif', 'sans-serif', 'monospace'].includes(f.fallback) ? f.fallback : 'sans-serif'
    return '"' + f.family + '", ' + fallback
  }

  const SVG_NS = 'http://www.w3.org/2000/svg'
  // Initiale d'un pseudo (première lettre ou premier chiffre), « ? » s'il n'en a aucune.
  const initialOf = (name) => { const m = String(name || '').match(/[\p{L}\p{N}]/u); return m ? m[0].toUpperCase() : '?' }

  /*
   * v1.8 (§18.5) : dans un jeu thémé, plus de personnage « invader » ni de robot pixel. Jeton à la couleur du joueur
   * (qui est qui, SPEC B6), cerclé de l'encre du jeu ; l'initiale du pseudo, dans la police des titres, prend celle des
   * deux couleurs du thème (fond ou encre) qui tranche le plus sur la couleur du joueur. Carré arrondi pour un robot.
   */
  function token(color, name, bot, theme) {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', '0 0 40 40')
    svg.setAttribute('class', 'host-avatar host-avatar--token')
    svg.setAttribute('aria-hidden', 'true')
    const disc = document.createElementNS(SVG_NS, bot ? 'rect' : 'circle')
    const shape = bot ? { x: 3, y: 3, width: 34, height: 34, rx: 9 } : { cx: 20, cy: 20, r: 17 }
    for (const [k, v] of Object.entries(shape)) disc.setAttribute(k, String(v))
    disc.setAttribute('fill', color)
    disc.setAttribute('stroke', theme.colors.ink)
    disc.setAttribute('stroke-width', '3')
    const ratio = kernelTables().contrastOf
    const onBg = typeof ratio === 'function' ? ratio(color, theme.colors.bg) : 0
    const onInk = typeof ratio === 'function' ? ratio(color, theme.colors.ink) : 1
    const letter = document.createElementNS(SVG_NS, 'text')
    const at = { x: 20, y: 21, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 19, 'font-weight': 700 }
    for (const [k, v] of Object.entries(at)) letter.setAttribute(k, String(v))
    letter.setAttribute('fill', onBg >= onInk ? theme.colors.bg : theme.colors.ink)
    // Propriété posée par le CSSOM (style.setProperty), que la CSP de la page laisse passer.
    letter.style.setProperty('font-family', 'var(--font-pixel)')
    letter.textContent = initialOf(name)
    svg.append(disc, letter)
    return svg
  }

  function mount(root, params) {
    if (!root || typeof root.append !== 'function') throw new TypeError('ArcadianHost.mount attend un élément du DOM')
    const source = readParams(params)
    const api = window.ArcadianAPI
    const S = {
      view: 'loading', meta: null, card: null, event: null, sources: null,
      frame: null, frameState: 'none', readyTimer: 0,
      link: null, linkUp: false, everUp: false, room: null,
      roster: [], botSeq: 0, teams: null,
      options: {}, frozen: false,
      phase: null, phaseData: null, locked: false, pendingStart: false,
      round: null, paused: false, muted: store.get('muted') === true,
      sent: [], destroyed: false, timers: new Set(), idleTimer: 0, wake: null,
      // feed : émission du miroir (§9.3) si son module est chargé ; solo : cet écran est un téléphone qui héberge
      // (salle ouverte avec solo: true, §9.4) ; pad et localSurface : commandes et écran privé du siège local.
      feed: null, solo: false, pad: null, localSurface: null, localPic: '', optionTimer: 0,
      // fullAsking : une demande de plein écran attend la réponse du navigateur ; fullFirst : le premier geste sur
      // l'écran a déjà servi à la demander (une seule fois par page).
      fullAsking: false, fullFirst: false,
      // PROTOCOL §11.2 : style choisi dans le salon (null : celui du jeu), images du jeu prêtes pour begin, record
      // connu du mode choisi en survie (§17.2) ; recordFor : '<slug>/<mode>' de la dernière lecture lancée.
      style: source ? kernelStyle(source.style) : null, assets: {}, best: 0, recordFor: '',
      // §17.9 : compléter par des robots d'appoint jusqu'à un effectif à départs égaux ; vrai à chaque jeu et à chaque mode.
      fill: true,
      // PROTOCOL §12 : party, la salle est une soirée (tout jeu sauf foule) ; fixed, un seul jeu (événement, brouillon,
      // aperçu). sentGame : le jeu que le relais tient, renvoyé à chaque room ; bench : pid du relais qui attendent ;
      // order : priorité des téléphones (arrivée, puis ceux qui viennent d'attendre en tête) ; gameSent : dernier game
      // accusé par le relais (jeu, banc corrigé des pj.wait reçus depuis), pour ne pas le redire à l'identique.
      party: true, fixed: false, sentGame: null, bench: [], order: [], gameSent: null,
      // Grille du catalogue (§12.3) : cartes, état de la lecture, jeu en cours de chargement.
      grid: null, gridState: 'none', switching: null,
      // §14 : lien direct (ArcadianDirect.host), allumé pour la salle ; warmed : warm() déjà appelé ; conns : dernier
      // pj.c vu par pid (connexion de la manette au relais), pour ne remettre le filtre à zéro qu'à une connexion neuve.
      direct: null, directOn: false, warmed: false, conns: new Map(),
      // §14.6 : netHello, pid du relais → heure du premier hello resté sans canal ; netSeen, pid → heure où la carte du
      // téléphone a été lue pour la première fois ; netTimer, relecture chaque seconde ; relayRtt, aller-retour de cet
      // écran au relais (onLatency), lu seulement avec ?net=1.
      netHello: new Map(), netSeen: new Map(), netTimer: 0, relayRtt: null,
      // §13.2 : demande ouverte du siège local (panneau de saisie) et minuterie de réouverture du champ.
      localAsk: null, askTimer: 0,
      // PROTOCOL §15.4 : ready, pid du relais prêts ; told, pid qui ont déjà parlé de prêt dans la soirée (une page
      // ancienne n'en dit jamais rien et n'a pas d'état affiché) ; autoTimer et autoLeft, départ automatique en cours ;
      // autoHeld, ensemble des prêts pour lequel il a été annulé (il se réarme quand cet ensemble change) ; ackedId,
      // identité du dernier jeu accusé par le relais, gardée à travers les coupures (onGameAck), contrairement à gameSent.
      ready: new Set(), told: new Set(), autoTimer: 0, autoLeft: 0, autoSince: 0, autoHeld: null, ackedId: '',
      autoOn: store.get('autostart') !== false,
      // PROTOCOL §16.5 : classement de la soirée { code, rounds, rows }, ouvert à chaque nouvelle salle (openSoiree).
      // NOTE 2026-11 : nommé soiree et non party comme au §16.5, car S.party dit déjà si la salle est une soirée.
      soiree: null,
      // PROTOCOL §17.2 : baseMeta, fiche du mode par défaut ; S.meta en est la copie résolue pour le mode choisi
      // (variant, null pour un jeu d'un seul mode), que lisent effectif, disposition, fiche et durée.
      // §17.5 : saves, pid du relais → sauvegarde du joueur connecté (sav, pj.save), absente pour un invité.
      baseMeta: null, variant: null, saves: new Map(),
      // Soirée gardée (KEEP_KEY) : keep, cet écran la tient et la publie ; ending, fin demandée au relais ('close' :
      // terminer, 'new' : terminer puis en ouvrir une autre) ; leaving, la page s'en va (le lien fermé n'efface rien) ;
      // removing, clé du joueur dont le retrait attend confirmation ; endAsk, « Terminer la soirée » attend la sienne.
      keep: false, keepTimer: 0, ending: null, endTimer: 0, leaving: false, removing: null, endAsk: false,
      // keptCode, code de la soirée que cet écran a lue ou écrite (keepSoiree n'écrase que celle-là) ; endCode, celle
      // dont la fin attend l'accusé du relais ; downAt, heure de la coupure du lien (0 : relais joint) ; bans, retraits
      // de la soirée (§12.6, règle 5) ; askEnd, ?fin= ou ?nouvelle= sans ticket : la question attend la soirée reprise.
      keptCode: '', endCode: '', downAt: 0, bans: [], askEnd: false,
      // PROTOCOL §18 (v1.8) : avant-partie. step, étape en cours ; chef, pid du relais du chef de partie (null : aucun
      // téléphone) ; arrivals, pid du relais dans l'ordre d'arrivée, jamais réordonné par le banc (contrairement à
      // order) : le chef en est le premier encore là ; bet, mise commune (amount, pot) ; follow, pid → « Je suis »
      // (true) ou « Je passe » (false), sans entrée tant qu'il n'a rien dit ; qrOpen, QR rouvert par le bouton du haut ;
      // preSent, dernier data.pre annoncé, pour ne pas redire la phase à l'identique ; preAt, heure de cette annonce
      // (performance.now) et preHold, minuterie de la suivante (PRE_RETELL_MS) ; owners, pid du relais → compte opaque
      // de la place connectée (o de sav et de pj), pour « un compte, une mise ».
      step: 'accueil', chef: null, arrivals: [], bet: { amount: 0, pot: 'rangs' }, follow: new Map(), qrOpen: false, preSent: '',
      preAt: 0, preHold: 0, owners: new Map(),
      // official : fiche et code du jeu en place lus sur le site (jeu officiel), sans l'API ; la fiche définitive est
      // alors le meta du noyau, à ready. variantPickAt : heure du dernier mode accepté d'un téléphone (VARIANT_PICK_MS).
      official: false, variantPickAt: 0,
      // v1.8 (§18.5, §18.6) : lookKey, habillage posé sur la racine ('' : celui d'Arcadian) ; sound, fichiers du jeu lus
      // par l'écran, { slug, files: Map(fichier → ArrayBuffer) } ; gameAudio, son du jeu à l'écran (salon, podium, sons
      // de l'hôte).
      lookKey: '', sound: null, gameAudio: null,
    }
    if (source.kind === 'party') source.preview = false
    const ui = {}
    let audio = null
    // v1.8 : un son par jeu de la soirée, rangé par slug. NOTE 2026-11 : WebAudio du noyau garde ses fichiers décodés
    // sous leur seul nom de fichier ; deux jeux qui livrent chacun un « coin.mp3 » ne doivent pas partager le même.
    const gameAudios = new Map()

    // Toute minuterie passe par ici : destroy() doit pouvoir les annuler toutes.
    function later(fn, ms) {
      const id = setTimeout(() => { S.timers.delete(id); if (!S.destroyed) fn() }, ms)
      S.timers.add(id)
      return id
    }
    function cancel(id) { if (id) { clearTimeout(id); S.timers.delete(id) } }

    function button(text, cls, onclick, attrs) {
      return el('button', Object.assign({ class: 'btn ' + (cls || ''), type: 'button', text, onclick }, attrs || {}))
    }

    function buildShell() {
      root.classList.add('host')
      root.textContent = ''
      ui.banner = el('div', { class: 'host-banner hidden', role: 'status' })
      ui.pauseTool = el('button', { class: 'host-tool host-tool--pause', type: 'button', onclick: () => setPaused(!S.paused) })
      ui.muteTool = el('button', { class: 'host-tool', type: 'button', onclick: toggleMute })
      ui.fullTool = el('button', { class: 'host-tool', type: 'button', onclick: toggleFullscreen })
      ui.restartTool = el('button', { class: 'host-tool hidden', type: 'button', text: 'Recommencer', onclick: () => restartPreview() })
      // v1.8 (décision du propriétaire, 2026-11-29) : après l'accueil, le QR se cache ; ce bouton le rouvre pour un
      // retardataire, un second appui le referme (renderJoinMode).
      ui.qrTool = el('button', { class: 'host-tool host-tool--qr hidden', type: 'button', text: 'QR code', 'aria-pressed': 'false',
        title: 'Montrer le QR code pour rejoindre', onclick: () => toggleQr() })
      ui.eventTag = el('span', 'host-top__event hidden')
      // v1.8 (§18.5) : dans un jeu thémé, le titre du jeu à la place du logo d'Arcadian, que la feuille cache (applyLook).
      ui.topTitle = el('span', 'host-top__title hidden')
      ui.top = el('header', 'host-top',
        el('a', { class: 'host-top__logo', href: '/', text: 'Arcadian', target: source && source.preview ? '_blank' : null }),
        ui.topTitle, ui.eventTag, el('div', 'host-tools', ui.qrTool, ui.restartTool, ui.pauseTool, ui.muteTool, ui.fullTool))

      ui.loadingText = el('p', { class: 'host-loading__text', text: LOADING_TEXT })
      ui.loading = el('section', 'host-view host-loading',
        el('div', { class: 'host-loader', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')), ui.loadingText)

      ui.errorTitle = el('h1', 'host-error__title title-lg')
      ui.errorText = el('p', 'host-error__text')
      ui.errorActions = el('div', 'host-error__actions')
      ui.error = el('section', { class: 'host-view host-error', role: 'alert' },
        el('div', 'card host-error__card', ui.errorTitle, ui.errorText, ui.errorActions))

      buildLobby()
      buildStage()
      ui.toasts = el('div', { class: 'host-toasts', 'aria-live': 'polite' })
      root.append(ui.top, ui.banner, ui.loading, ui.error, ui.lobby, ui.stage, ui.toasts)
      updateTools()
    }

    function buildLobby() {
      ui.qr = el('div', { class: 'host-qr', role: 'img', 'aria-label': 'QR code pour rejoindre la partie' })
      ui.code = el('div', { class: 'host-join__code', text: '····' })
      ui.address = el('p', 'host-join__address')
      ui.joinNote = el('p', 'host-join__note hidden')
      // §14.6 : le lien direct ne s'ouvre qu'entre appareils d'un même réseau qui se voient (pas un Wi-Fi invité qui
      // isole les appareils) ; montré seulement quand cet écran l'a allumé (startNet), sinon ce serait une fausse promesse.
      ui.joinNet = el('p', { class: 'host-join__net hidden', text: 'Pour une manette plus rapide : connectez tous les téléphones au Wi-Fi de cet écran (pas le réseau invité).' })
      ui.join = el('aside', 'host-join card',
        el('span', { class: 'eyebrow', text: 'Rejoins la partie' }),
        el('p', { class: 'host-join__how', text: 'Scanne avec ton téléphone, il devient ta manette' }),
        ui.joinNet,
        ui.qr,
        el('p', { class: 'host-join__or', text: 'ou ouvre' }), ui.address,
        el('p', { class: 'host-join__or', text: 'et tape le code' }), ui.code, ui.joinNote)
      // v1.8 : rouverte par le bouton « QR code » du haut (renderJoinMode), un clic sur elle la referme.
      ui.join.addEventListener('click', () => { if (root.dataset.join === 'badge') toggleQr() })

      ui.eyebrow = el('span', { class: 'eyebrow', text: 'Salon' })
      ui.title = el('h1', 'host-game__title')
      ui.tagline = el('p', 'host-game__tagline')
      ui.facts = el('div', 'host-game__facts')
      // §17.2 : le mode est la première chose qu'on règle d'un jeu riche : sous le titre, avant les joueurs. Un bouton
      // par mode, son nom en grand et ce qui le distingue dessous, lisibles de loin sur une télé.
      ui.variants = el('div', { class: 'host-variants__list', role: 'radiogroup', 'aria-label': 'Mode de jeu' })
      ui.variantBox = el('section', 'host-variants hidden',
        el('h2', { class: 'host-variants__title', text: 'Mode de jeu' }), ui.variants)
      ui.count = el('span', 'host-roster__count')
      ui.players = el('ul', { class: 'host-players', 'aria-live': 'polite' })
      // §14.6 : alerte du salon, NET_GRACE_MS après un hello resté sans canal (Wi-Fi invité, isolant, ou 4G).
      ui.rosterNet = el('p', { class: 'host-roster__net hidden', role: 'status', 'aria-live': 'polite' })
      ui.addLocal = button('Jouer sur ce téléphone', 'btn--sm btn--primary hidden', () => addLocalSeat())
      ui.addBot = button('+ Robot', 'btn--sm', () => addBot())
      // §17.9 : départs égaux du mode choisi sous la liste, et le choix de compléter par des robots (renderFair).
      ui.fairText = el('span', { class: 'host-fair__text', 'aria-live': 'polite' })
      ui.fairToggle = button('Sans robot', 'btn--sm host-fair__toggle', () => toggleFill())
      ui.fair = el('div', 'host-fair hidden', ui.fairText, ui.fairToggle)
      // Soirée gardée : la terminer pour tout le monde, confirmé dans la page (jamais une boîte du navigateur).
      ui.endYes = button('Oui, terminer', 'btn--sm btn--primary', () => endSoiree('close'))
      ui.endParty = button('Terminer la soirée', 'btn--sm host-end hidden', () => { S.endAsk = true; renderJoinMode(); ui.endYes.focus() })
      ui.endAsk = el('div', { class: 'host-confirm hidden', role: 'group', 'aria-label': 'Terminer la soirée' },
        el('span', 'host-confirm__text', 'Terminer la soirée ? Chaque téléphone est prévenu, et ce code ne servira plus.'),
        ui.endYes, button('Annuler', 'btn--sm', () => { S.endAsk = false; renderJoinMode(); ui.endParty.focus() }))
      ui.optionsTitle = el('h2', { class: 'host-box__title', text: 'Réglages' })
      ui.options = el('div', 'host-options')
      // Replié : on règle rarement, et le salon doit tenir dans un écran de télé avec les joueurs et « Démarrer ».
      ui.optionsBox = el('details', 'host-options-box card hidden', el('summary', 'host-options-box__summary', ui.optionsTitle), ui.options)
      ui.start = button('Démarrer', 'btn--primary btn--lg host-start', () => { autoFullscreen(); startRound() })
      ui.startHint = el('p', { class: 'host-start__hint', 'aria-live': 'polite' })
      // §12.3 : le salon d'un jeu propose aussi d'en changer, sans fermer la salle ni rescanner.
      ui.change = button('Changer de jeu', 'btn--lg host-change hidden', () => openGrid())
      // §15.4 : « Comment jouer », mêmes mots que sur les téléphones, pour expliquer à voix haute en montrant l'écran.
      ui.howtoAim = el('p', 'host-howto__aim')
      ui.howtoPad = el('div', { class: 'host-howto__pad', 'aria-hidden': 'true' })
      ui.howtoKeys = el('ul', 'host-howto__keys')
      ui.howtoTips = el('ul', 'host-howto__tips')
      ui.howto = el('section', { class: 'host-howto card hidden', 'aria-label': 'Comment jouer' },
        el('h2', { class: 'host-box__title', text: 'Comment jouer' }), ui.howtoAim, ui.howtoPad,
        el('div', 'host-howto__notes', ui.howtoKeys, ui.howtoTips))
      // Départ automatique : bandeau, barre de 3 s, « Attendre » ; l'option se retient sur cet écran.
      ui.autoCount = el('span', 'host-auto__count')
      ui.auto = el('div', { class: 'host-auto hidden', role: 'status', 'aria-live': 'assertive' },
        el('span', { class: 'host-auto__title', text: 'Tout le monde est prêt !' }), ui.autoCount,
        button('Attendre', 'btn--sm host-auto__wait', (e) => { e.stopPropagation(); holdAuto() }),
        el('span', { class: 'host-auto__bar', 'aria-hidden': 'true' }, el('i')))
      ui.autoBox = el('input', { type: 'checkbox', class: 'host-auto-opt__box', checked: S.autoOn, onchange: (e) => setAutoOn(e.target.checked) })
      ui.autoOpt = el('label', 'host-auto-opt hidden', ui.autoBox, el('span', null, 'Démarrer seul quand tout le monde est prêt'))
      // PROTOCOL §18 (v1.8) : avant-partie en étapes. L'écran garde les commandes du chef (« Retour », « Suivant », qui
      // vaut « C’est parti » à l'accueil, la mise commune et la cagnotte) ; renderPre montre ce que l'étape demande.
      ui.stepText = el('span', { class: 'host-pre__step', 'aria-live': 'polite' })
      ui.chefText = el('span', 'host-pre__chef')
      ui.preBar = el('div', 'host-pre hidden', ui.stepText, ui.chefText)
      ui.back = button('Retour', 'btn--lg host-back hidden', () => moveStep(-1))
      ui.next = button('C’est parti', 'btn--primary btn--lg host-next hidden', () => moveStep(1))
      ui.betAmount = el('output', { class: 'host-bet__amount', 'aria-live': 'polite' })
      ui.betCap = el('p', 'host-bet__cap')
      ui.betSteps = el('div', { class: 'host-bet__steps', role: 'group', 'aria-label': 'Changer la mise' },
        BET_STEPS.map((d) => button((d > 0 ? '+' : '−') + Math.abs(d), 'btn--sm host-bet__step', () => changeBet(d))))
      ui.potBtns = el('div', { class: 'host-bet__pots', role: 'radiogroup', 'aria-label': 'Cagnotte' },
        POTS.map((pot) => el('button', { class: 'btn btn--sm host-bet__pot', type: 'button', role: 'radio', 'data-pot': pot,
          text: POT_LABELS[pot], onclick: () => setPot(pot) })))
      ui.betList = el('ul', { class: 'host-bet__list', 'aria-live': 'polite' })
      ui.betBox = el('section', { class: 'host-bet card hidden', 'aria-label': 'Mises' },
        el('h2', { class: 'host-box__title', text: 'Mises' }), ui.betAmount, ui.betSteps, ui.betCap, ui.potBtns, ui.betList)

      // Vue « soirée » (§12.3) : la salle est ouverte avant tout jeu ; l'hôte choisit dans la grille du catalogue.
      ui.partyHead = el('div', 'host-party-head',
        el('span', { class: 'eyebrow', text: 'Soirée' }),
        el('h1', { class: 'host-game__title', text: 'Choisis un jeu' }),
        el('p', { class: 'host-game__tagline', text: 'Tout le monde se connecte une seule fois ; on change de jeu sans rescanner.' }))
      ui.grid = el('ul', { class: 'host-grid', 'aria-label': 'Jeux du catalogue' })
      ui.gridNote = el('p', { class: 'host-grid__note', 'aria-live': 'polite' })
      ui.pickBack = button('Retour au salon', 'btn--sm hidden', () => closeGrid())
      // §16.5 : classement de la soirée en tête de la grille, caché tant qu'aucune manche n'a compté (renderSoiree).
      ui.partyBoard = el('div', 'host-pick__soiree hidden')
      ui.pick = el('section', 'host-pick card',
        el('div', 'host-roster__head', el('h2', { class: 'host-box__title', text: 'Jeux' }), ui.pickBack),
        ui.partyBoard, ui.gridNote, ui.grid)

      // NOTE 2026-11 : joueurs et « Démarrer » avant « Comment jouer » : sous lui, à partir du 5e, ceux qui rejoignaient
      // restaient sous le bord d'un écran de télé, que personne ne fait défiler.
      ui.lobby = el('section', 'host-view host-lobby',
        ui.join,
        el('div', 'host-main',
          ui.preBar,
          el('div', 'host-game', ui.eyebrow, ui.title, ui.tagline, ui.facts, ui.variantBox),
          ui.partyHead,
          el('section', 'host-roster card',
            el('div', 'host-roster__head', el('h2', { class: 'host-box__title', text: 'Joueurs' }), ui.count),
            ui.players, ui.fair, ui.rosterNet,
            el('div', 'host-roster__actions', ui.addLocal, ui.addBot, ui.endParty), ui.endAsk),
          ui.betBox,
          ui.auto,
          el('div', 'host-start-row', ui.back, ui.next, ui.start, ui.change, ui.startHint, ui.autoOpt),
          ui.howto,
          ui.optionsBox,
          ui.pick))
    }

    function buildStage() {
      // v1.7 : sens du tour d'une manche en ordre tiré et chrono figé par le jeu (renderTurnSign), sous le bandeau du jeu.
      ui.turnArrow = el('span', 'host-turnsign__arrow')
      ui.turnHold = el('span', { class: 'host-turnsign__hold hidden', title: 'Chrono en pause' })
      ui.turnSign = el('div', { class: 'host-turnsign hidden', 'aria-hidden': 'true' }, ui.turnArrow, ui.turnHold)
      window.addEventListener('resize', () => { if (!ui.turnSign.classList.contains('hidden')) placeTurnSign() })
      ui.countdown = el('div', { class: 'host-countdown', 'aria-live': 'assertive' })
      // NOTE 2026-11 : sur le téléphone qui héberge, le jeu n'occupe que le haut de la scène, au-dessus des commandes :
      // le compte à rebours vit dans son cadre (shell.css), pour se centrer sur le jeu et non sur les commandes.
      ui.screen = el('div', 'host-screen', S.solo ? ui.countdown : null, ui.turnSign)
      ui.pause = el('div', { class: 'host-overlay host-pause hidden', role: 'dialog', 'aria-label': 'Pause' },
        el('div', 'host-pause__box',
          el('h2', { class: 'title-xl neon-cyan', text: 'Pause' }),
          el('div', 'host-pause__actions',
            ui.resume = button('Reprendre', 'btn--primary btn--lg', () => setPaused(false)),
            button('Retour au salon', 'btn--lg', () => backToLobby())),
          el('p', { class: 'host-pause__keys', text: 'Échap ou P pour reprendre' })))
      ui.podium = el('div', { class: 'host-overlay host-podium hidden', role: 'dialog', 'aria-label': 'Résultats' })
      ui.crash = el('div', { class: 'host-overlay host-crash hidden', role: 'alertdialog' })
      ui.tells = el('div', { class: 'host-tells', 'aria-live': 'polite' })
      ui.miniCode = el('span', 'host-mini__code')
      ui.miniQr = el('div', 'host-mini__qr hidden')
      ui.mini = el('button', { class: 'host-mini hidden', type: 'button', title: 'Rejoindre avec un téléphone', onclick: () => ui.miniQr.classList.toggle('hidden') },
        el('span', { class: 'host-mini__label', text: 'Manette' }), ui.miniCode, ui.miniQr)
      // Siège local (§9.4) : commandes tactiles par-dessus le jeu, et son écran privé dans un coin.
      ui.localPad = el('div', 'host-local-pad hidden')
      ui.localCanvas = el('canvas', { class: 'host-local-screen__canvas', 'aria-label': 'Ton écran privé' })
      ui.localScreen = el('div', 'host-local-screen hidden', ui.localCanvas)
      // §13.2 : demande de saisie du siège local, même panneau que sur une manette, par-dessus les commandes.
      ui.askText = el('p', 'host-ask__text')
      ui.askInput = el('input', { class: 'input host-ask__input', type: 'text', autocomplete: 'off', autocapitalize: 'characters',
        enterkeyhint: 'send', spellcheck: 'false', 'aria-label': 'Ta réponse', oninput: () => renderLocalAskCount() })
      ui.askCount = el('span', { class: 'host-ask__count', 'aria-live': 'polite' })
      ui.askSend = el('button', { class: 'btn btn--primary host-ask__send', type: 'submit', text: 'Envoyer' })
      ui.ask = el('form', { class: 'host-ask hidden', role: 'dialog', 'aria-label': 'Ta réponse', autocomplete: 'off',
        onsubmit: (e) => { e.preventDefault(); sendLocalAnswer() } },
      ui.askText, el('div', 'host-ask__row', ui.askInput, ui.askSend), ui.askCount,
      // NOTE 2026-11 (audit de sécurité, B10) : même phrase fixe que sur la manette, hors du texte du jeu.
      el('p', { class: 'host-ask__warn', text: 'Ne tape jamais de mot de passe ici.' }))
      ui.stage = el('section', 'host-view host-stage', ui.screen, ui.localScreen, ui.localPad, S.solo ? null : ui.countdown, ui.pause, ui.podium, ui.crash, ui.ask, ui.tells, ui.mini)
    }

    function setView(view) {
      S.view = view
      root.dataset.view = view
      // Le départ automatique n'a de sens que dans le salon (§15.4) ; il se réarme au retour si tout le monde est prêt.
      if (view !== 'lobby') stopAuto()
      // v1.8 (§18.5, §18.6) : habillage et musique du jeu suivent la vue (salon et manche à ses couleurs ; grille,
      // chargement et erreur à celles d'Arcadian).
      applyLook()
      refreshMusic()
      updateTools()
    }

    function toast(text, tone) {
      const node = el('div', { class: 'host-toast' + (tone ? ' host-toast--' + tone : ''), text })
      ui.toasts.append(node)
      while (ui.toasts.children.length > 4) ui.toasts.firstChild.remove()
      later(() => node.remove(), TOAST_MS)
    }

    function fail(title, text, actions) {
      cancel(S.readyTimer)
      stopRoundTimers()
      teardownFrame()
      ui.error.classList.remove('host-error--done')
      ui.errorTitle.textContent = title
      ui.errorText.textContent = text
      ui.errorActions.textContent = ''
      // NOTE 2026-11 : dans une soirée ouverte, recharger la page fermerait la salle et ferait rescanner tout le monde
      // (§12) : on garde la salle, on reprend ce jeu ou on en choisit un autre. Le bac à sable est perdu : plus de jeu.
      const keepRoom = !actions && canSwitch() && Boolean(S.room)
      S.switching = null
      if (keepRoom) {
        const again = S.card && S.card.slug
        S.meta = null
        actions = [button('Choisir un autre jeu', 'btn--primary', () => openGrid())]
        if (again) actions.push(button('Réessayer', '', () => chooseGame(again)))
      }
      const list = actions || [button('Réessayer', 'btn--primary', () => window.location.reload())]
      if (!actions && !(source && source.preview)) list.push(el('a', { class: 'btn', href: '/games.html', text: 'Voir les jeux' }))
      ui.errorActions.append(...list)
      setView('error')
    }

    // Changer de jeu n'a de sens que dans une soirée qui n'est pas figée sur un seul jeu (§12.3).
    const canSwitch = () => S.party && !S.fixed

    async function fetchText(path) {
      let res
      try { res = await fetch(new URL(path, window.location.href), { cache: 'no-cache' }) } catch { throw Object.assign(new Error('offline'), { status: 0 }) }
      if (!res.ok) throw Object.assign(new Error('missing'), { status: res.status, file: path })
      return res.text()
    }

    function explainLoadError(err) {
      const status = err && err.status
      if (err && err.file) return ['Chargement incomplet', 'Un fichier de la plateforme est introuvable (' + err.file + '). Recharge la page dans un instant.']
      if (status === 0) return ['Serveur injoignable', 'Impossible de joindre Arcadian. Vérifie la connexion de cet écran puis réessaie.']
      // Seul un 404 de notre API (corps { error, message }) dit que le jeu n'existe pas : celui d'un hébergeur qui démarre
      // ne dit rien du jeu, et l'annoncer « introuvable » ferait fuir le visiteur d'une partie qui existe.
      const missing = status === 404 && Boolean(err.fromApi)
      if (source.kind === 'event' && missing) return ['Événement introuvable', 'Ce code d’événement ne correspond à aucune partie. Vérifie le lien reçu.']
      if (source.kind === 'draft' && (status === 401 || status === 403)) return ['Brouillon privé', 'Connecte-toi avec le compte de son créateur pour lancer ce brouillon.']
      if (missing) return ['Jeu introuvable', source.kind === 'draft' ? 'Ce brouillon n’existe pas ou plus.' : 'Ce jeu n’existe pas ou n’est plus publié.']
      return ['Chargement impossible', (err && err.message) || 'Le jeu n’a pas pu être chargé.']
    }

    // PROTOCOL §11.3 : images du jeu, facultatives. Un serveur antérieur ou une erreur laissent les cadres de remplacement.
    // base : adresse du jeu dans l'API, '/games/<slug>' ou, pour un brouillon, '/games/id/<id>' (route du propriétaire).
    function loadAssets(base) {
      return api.get(base + '/assets')
        .then((res) => cleanAssets(res && res.assets))
        .catch(() => ({}))
    }

    // Le mode joué, tel que le serveur le range avec son record (§17.2) ; null pour un jeu sans modes.
    const recordVariant = () => (typeof S.variant === 'string' && VARIANT_ID.test(S.variant) ? S.variant : null)

    /*
     * Record du mode choisi s'il est en survie, lu sans retenir le salon : il arrive bien avant que l'on démarre la manche.
     * NOTE 2026-11 (§17.2, reprise 15) : un record se garde par jeu et par mode (GET …/record?variant=<id>) ; lire celui
     *   du seul mode par défaut laissait sans record un mode en survie d'un jeu qui commence autrement. Appelée quand le
     *   mode est connu (iframe prête) et à chaque changement de mode ; S.recordFor évite de relire le même.
     */
    function loadRecord() {
      if (!S.meta || S.meta.format !== 'survival' || !api) return
      const slug = (S.card && S.card.slug) || (S.event && S.event.slug)
      const variant = recordVariant()
      const key = slug ? slug + '/' + (variant || '') : ''
      if (!key || key === S.recordFor) return
      S.recordFor = key
      // Dans une soirée, la réponse peut arriver après un changement de jeu ou de mode : elle ne vaut que pour les siens.
      const card = S.card
      const query = variant ? '?variant=' + encodeURIComponent(variant) : ''
      api.get('/games/' + encodeURIComponent(slug) + '/record' + query)
        .then((res) => {
          if (S.card === card && S.recordFor === key) S.best = Math.max(S.best, clampInt(res && res.best, 0, Number.MAX_SAFE_INTEGER))
        })
        .catch(() => { /* record inconnu : la manche part de 0 */ })
    }

    // Sources de la plateforme, lues une fois par page : chaque jeu de la soirée refait son bac à sable avec elles.
    let platform = null
    function loadPlatform() {
      if (!platform) {
        platform = Promise.all([fetchText('/sdk/kernel/kernel.js'), fetchText('/sdk/kernel/sandbox.js')])
          .then(([kernel, sandbox]) => ({ kernel, sandbox }), (err) => { platform = null; throw err })
      }
      return platform
    }

    // Fiche, code et images d'un jeu (src : { kind, slug | code | id }), sans rien changer à l'écran ni à la salle :
    // pendant un changement de jeu (§12.3), l'ancien reste en place tant que le nouveau n'est pas prêt.
    async function fetchGame(src) {
      // NOTE 2026-11 (l'écran n'attend jamais le serveur) : un jeu officiel se lit sur le site, sans l'API, qui dort
      //   jusqu'à 50 s sur l'offre gratuite ; l'API reste pour un événement, un brouillon ou un jeu de créateur.
      if (src.kind === 'game') {
        const got = await fetchOfficial(src.slug)
        if (got) return got
      }
      let event = null
      if (src.kind === 'event') {
        event = ((await api.get('/events/' + encodeURIComponent(src.code))) || {}).event || null
        if (!event || !event.slug) throw Object.assign(new Error('Événement introuvable'), { status: 404, fromApi: true })
      }
      const slug = event ? event.slug : src.slug
      // Les images partent en même temps que la fiche. NOTE 2026-11 : un brouillon n'a pas d'adresse publique ; son
      // créateur lit ses images par la route du propriétaire, sinon l'aperçu du Studio montrerait des cadres vides.
      const base = slug ? '/games/' + encodeURIComponent(slug) : '/games/id/' + encodeURIComponent(src.id)
      const assetsLoad = loadAssets(base)
      const [cardRes, game, kit] = await Promise.all([api.get(base), api.get(base + '/code'), loadPlatform()])
      if (typeof game !== 'string' || !game.trim()) throw Object.assign(new Error('Le code du jeu est vide.'), { status: 422 })
      const card = cardRes && cardRes.game
      if (!validCard(card)) throw Object.assign(new Error('La fiche du jeu est incomplète.'), { status: 422 })
      return { event, slug, card, sources: { kernel: kit.kernel, game, sandbox: kit.sandbox }, assets: await assetsLoad }
    }

    // Index des jeux officiels ({ <slug>: { card } }, écrit par scripts/make-shots.js), lu une fois par page ; illisible,
    // aucun jeu ne se lit sur le site cette fois : l'API les sert tous, et une prochaine lecture le redemande.
    let officialList = null
    function officialIndex() {
      if (!officialList) {
        officialList = fetchText(OFFICIAL_INDEX)
          .then((text) => { const idx = JSON.parse(text); return idx && typeof idx === 'object' ? idx : {} })
          .catch(() => { officialList = null; return {} })
      }
      return officialList
    }

    /*
     * Jeu officiel : code sous /sdk/games/<slug>.js, fiche d'attente tirée de l'index, sans images importées (seul un
     * créateur en dépose). null pour un slug absent de l'index (jeu de créateur, ou officiel ajouté sans npm run build)
     * ou un fichier vide : l'API le sert. NOTE 2026-11 : la fiche définitive est le meta du noyau (onReady), écrit
     * d'après le même code que celle du serveur, que le validateur tire elle aussi de meta(). NOTE 2026-11 (lot final) :
     * le code n'est demandé au site que pour un slug de l'index ; un jeu de créateur y laissait un 404 en console.
     */
    async function fetchOfficial(slug) {
      if (typeof slug !== 'string' || !OFFICIAL_SLUG.test(slug)) return null
      // Noyau et amorce partent avec l'index, l'API en aurait besoin aussi ; un échec se redit plus bas, ou par l'API.
      const [idx] = await Promise.all([officialIndex(), loadPlatform().catch(() => null)])
      if (!Object.hasOwn(idx, slug)) return null
      const [game, kit] = await Promise.all([fetchText(OFFICIAL_CODE + slug + '.js').catch(() => null), loadPlatform()])
      if (typeof game !== 'string' || !game.trim()) return null
      const entry = idx[slug]
      const listed = entry && entry.card && typeof entry.card === 'object' ? entry.card : null
      const card = validCard(listed) ? Object.assign({}, listed, { slug, official: true }) : null
      // Entrée de l'index sans fiche lisible : le salon dit « Chargement du jeu… » jusqu'au meta du noyau.
      return { event: null, slug, card: card || { slug, official: true }, official: true,
        sources: { kernel: kit.kernel, game, sandbox: kit.sandbox }, assets: {} }
    }

    // Le record d'un autre jeu ne vaut rien pour celui-ci : il repart de 0 avant sa propre lecture.
    function adopt(got) {
      S.event = got.event
      S.card = got.card
      S.official = got.official === true
      S.sources = got.sources
      S.assets = got.assets
      S.best = 0
      // §17.5 : une sauvegarde est propre à un jeu ; chaque téléphone connecté redit la sienne (sav) au game suivant,
      // avec son compte opaque (§18). NOTE 2026-11 (vérification du 2026-11-30) : les sauvegardes dues (giveSave) ne
      // s'effacent plus ici ; la mise rendue à un téléphone coupé pendant un changement de jeu se perdait. Rangées sous
      // le slug de leur jeu, elles attendent que les téléphones le montrent (phonesShow) : la manette écrirait sinon
      // l'ancienne au nom du nouveau (PUT /api/saves/<slug> du jeu qu'elle affiche).
      S.saves.clear()
      S.owners.clear()
      // §17.1 : la surface du siège local dépend du rendu du jeu (plat ou pixel) : elle renaît avec lui, et l'ancienne
      // rend son écouteur resize, sinon elle redimensionnerait encore le canvas que la nouvelle reprend.
      dropLocalSurface()
      // §17.2 : le record se lit pour le mode choisi, que l'iframe fait connaître (onReady, puis loadRecord).
      S.recordFor = ''
    }

    async function load() {
      if (!api || !globalThis.ArcadianKernel || !globalThis.ArcadianQR || !globalThis.ArcadianFrame) {
        return fail('Chargement incomplet', 'Un fichier de la plateforme n’a pas pu être chargé. Vérifie la connexion puis recharge la page.')
      }
      // NOTE 2026-11 (relecture de sécurité) : n'importe quelle page, même d'une autre origine, pouvait ouvrir ?fin=1 et
      //   terminer la soirée gardée sans rien demander. Sans le ticket du bandeau du site, la soirée est reprise et
      //   l'écran pose sa propre question (onRoom).
      if (source.end) {
        if (takeTicket(source.end)) return endFromSite()
        S.askEnd = true
      }
      if (source.kind === 'party') return openParty()
      // NOTE 2026-11 (l'écran n'attend jamais le serveur, demande du propriétaire du 2026-11-30) : plus de vue plein
      //   écran « Le serveur se réveille… » puis « Préparation du jeu… », jusqu'à 50 s noires. Le salon s'ouvre tout de
      //   suite à l'accueil, QR à gauche : sa case attend seule la salle du relais, et seul le départ attend le cadre prêt.
      //   L'aperçu du Studio, qui n'a pas de salon, garde son écran de chargement.
      if (source.preview) setView('loading')
      else {
        setPhase('lobby')
        showPending()
      }
      let got
      try {
        got = await fetchGame(source)
      } catch (err) {
        const [title, text] = explainLoadError(err)
        const actions = source.kind === 'draft' && (err.status === 401 || err.status === 403)
          ? [el('a', { class: 'btn btn--primary', href: '/login.html?next=' + encodeURIComponent(window.location.pathname + window.location.search), text: 'Se connecter' })]
          : null
        return fail(title, text, actions)
      }
      if (S.destroyed) return
      adopt(got)
      ui.loadingText.textContent = 'Préparation du jeu…'
      if (!source.preview) {
        renderPending()
        // La salle s'ouvre dès que l'on sait qu'elle sera une soirée. Un jeu foule (§12.1) attend son cadre : sa salle
        // naît liée au jeu, avec la fiche que seul le meta du noyau donne (onReady l'ouvre alors), comme un jeu absent
        // de l'index, dont on ignore encore s'il se joue en foule.
        if (!S.link && validCard(S.card) && S.card.players.teams === undefined) openRelay()
      }
      createFrame()
    }

    function createFrame() {
      teardownFrame()
      // NOTE 2026-11 : personne ne touche l'iframe, son contexte audio n'y reçoit donc jamais de geste. allow="autoplay"
      // lui délègue l'autorisation de la page, acquise au clic sur « Démarrer » : sans elle, le jeu restait muet.
      const frame = el('iframe', { class: 'host-frame', sandbox: 'allow-scripts', allow: 'autoplay', title: 'Écran du jeu', tabindex: '-1', 'aria-hidden': 'true' })
      frame.srcdoc = globalThis.ArcadianFrame.srcdoc(S.sources.kernel, S.sources.game, S.sources.sandbox)
      S.frame = frame
      S.frameState = 'loading'
      S.frameLoads = 0
      frame.addEventListener('load', () => onFrameLoad(frame))
      ui.screen.append(frame)
      cancel(S.readyTimer)
      S.readyTimer = later(() => {
        if (S.frameState === 'loading') fail('Le jeu ne répond pas', 'Le jeu a mis trop de temps à démarrer. Recharge la page pour réessayer.')
      }, READY_TIMEOUT_MS)
    }

    function teardownFrame() {
      if (S.frame) S.frame.remove()
      S.frame = null
      S.frameState = 'none'
    }

    // NOTE 2026-11 (audit de sécurité, B6) : un cadre sandbox="allow-scripts" peut encore se rediriger lui-même
    // (location), et sa fenêtre reste celle que onWindowMessage reconnaît : la page d'arrivée, d'une autre origine,
    // parlerait au nom du jeu et pourrait imiter une page de connexion. Le srcdoc ne se charge qu'une fois : un second
    // load veut dire que le jeu a quitté son document. Cadre détruit, manche arrêtée, jeu non relancé (il recommencerait).
    function onFrameLoad(frame) {
      if (frame !== S.frame) return
      S.frameLoads++
      if (S.frameLoads < 2) return
      if (S.round) {
        endRound()
        setLocked(false)
        setPhase('lobby')
      }
      fail('Jeu arrêté par sécurité', 'Ce jeu a voulu ouvrir une autre page à la place de la partie. La manche est arrêtée et le jeu fermé.')
    }

    // L'iframe a une origine opaque : seule la fenêtre source authentifie l'expéditeur, et la cible ne peut être que '*'.
    function post(t, data) {
      if (S.frame && S.frame.contentWindow) S.frame.contentWindow.postMessage(Object.assign({ arc: 1, t }, data || {}), '*')
    }

    function onWindowMessage(e) {
      if (!S.frame || e.source !== S.frame.contentWindow) return
      const m = e.data
      if (!m || typeof m !== 'object' || m.arc !== 1 || typeof m.t !== 'string') return
      // Bandes et instantanés (§9.3) vont à l'émission du miroir, qui dit si elle a traité le message.
      if (S.feed && S.feed.onSandbox(m) === true) return
      if (m.t === 'ready') onReady(m.meta)
      else if (m.t === 'error') onGameError(m)
      else if (m.t === 'begun') onBegun()
      else if (m.t === 'hud') onHud(m)
      else if (m.t === 'tell') onTell(m.pid, m.text)
      else if (m.t === 'rumble') onRumble(m.pid, m.ms)
      else if (m.t === 'turn') onTurn(m.pid, m.seconds, m)
      else if (m.t === 'screen') onScreen(m.pid, m.pic)
      else if (m.t === 'stage') onStage(m.n, m.total)
      else if (m.t === 'ask') onAsk(m.pid, m.q)
      else if (m.t === 'end') onEnd(m.result)
    }

    // PROTOCOL §11.2 : niveau d'une aventure, relayé aux manettes dans la phase. Le message vient d'un code tiers : il
    // ne compte que pour un jeu que la fiche déclare en aventure, et borné à SPEC §14 (12 niveaux au plus).
    function onStage(n, total) {
      const r = S.round
      if (!r || r.phase === 'over' || S.meta.format !== 'adventure') return
      if (!Number.isInteger(n) || !Number.isInteger(total) || n < 1 || n > total || total > STAGES_MAX) return
      r.stage = { n, total }
      if (S.phase === 'playing') announcePhase()
    }

    function onReady(framed) {
      if (S.frameState !== 'loading') return
      cancel(S.readyTimer)
      S.frameState = 'ready'
      // iframe reconstruite après une erreur : on garde la fiche, et l'aperçu relance s'il attendait ce moment.
      if (S.meta) {
        // v1.8 (§18.6) : le cadre neuf n'a aucun des fichiers du jeu, déjà lus par l'écran : ils repartent d'avance.
        postSounds()
        renderStart()
        if (S.pendingStart) { S.pendingStart = false; startRound() }
        return
      }
      // NOTE 2026-11 (l'écran n'attend jamais le serveur) : un jeu officiel lu sur le site prend pour fiche le meta du
      //   noyau, que le validateur tire du même code pour le serveur ; la fiche de l'index n'a servi qu'à titrer le
      //   salon en attendant. Un meta incomplet (noyau d'avant) garde celle de l'index, ou fait échouer le chargement.
      if (S.official && validCard(framed)) S.card = Object.assign({}, framed, { slug: S.card.slug, official: true })
      if (!validCard(S.card)) return fail('Chargement impossible', 'La fiche du jeu est incomplète.')
      S.baseMeta = serverMeta(S.card, framed)
      // §17.2 : le mode retenu dans l'onglet pour ce jeu, sinon le premier écrit (mode par défaut).
      S.variant = storedVariant(S.baseMeta.variants)
      S.meta = withVariant(S.baseMeta, variantById(S.variant))
      S.fill = true
      // §11.3, §17.2 : record du mode choisi, s'il est en survie.
      loadRecord()
      // v1.8 (§18.6) : fichiers du jeu, lus sans retenir le salon ; ils changent de son à leur arrivée.
      loadSound()
      const switched = Boolean(S.switching)
      S.switching = null
      // §12.1 : un jeu foule garde une salle liée à son jeu, ouverte sans party, avec le verrou de manche d'avant.
      if (isCrowd()) S.party = false
      initOptions()
      // §18 (v1.8) : la mise repart du défaut du mode. Premier jeu de la salle, l'accueil ; jeu changé dans une soirée où
      // des téléphones sont déjà là, la première étape après lui (tout le monde a déjà scanné). NOTE 2026-11 : le salon
      // s'ouvrant avant le cadre prêt, des téléphones arrivent pendant l'accueil du premier jeu : il continue.
      resetBets()
      S.step = switched && S.roster.some((p) => p.kind === 'phone' && !p.left) ? stepFrom('accueil', 1) || 'pret' : 'accueil'
      renderGame()
      // §12.3 : le relais reçoit le jeu prêt avec son banc, puis la phase lobby (game refusé en pleine manche).
      const game = relayGame()
      // §15.3, règle 3 : un jeu d'une autre identité remet tous les prêts à faux, ici comme au relais et sur les manettes.
      if (gameId(game) !== gameId(S.sentGame)) S.ready.clear()
      S.sentGame = game
      if (!S.link) openRelay()
      else pushGame(true)
      // Soirée gardée : le bandeau du site et l'adresse suivent le jeu choisi.
      if (S.keep) { keepSoiree(); syncAddress() }
      if (source.preview) startPreview()
      else showLobby()
    }

    function onGameError(m) {
      const detail = String((m && m.message) || 'erreur inconnue')
      if (S.frameState === 'loading' || (m && m.phase === 'load')) {
        return fail('Le jeu ne se lance pas', 'Le code du jeu a été refusé au chargement : ' + detail)
      }
      crash(detail, m && Number.isFinite(m.frame) ? m.frame : null)
    }

    /* ---------- Habillage et son du jeu (PROTOCOL §18.5, §18.6, v1.8) ---------- */

    // Salon, étapes, manche et podium d'un jeu plat qui déclare theme ; la grille du catalogue, le chargement et les
    // erreurs gardent l'habillage d'Arcadian, comme le site (décision du propriétaire du 2026-11-29).
    const themed = () => Boolean(gameTheme() && (S.view === 'lobby' || S.view === 'game'))

    // Thème du jeu : celui du meta du noyau. NOTE 2026-11 (relecture finale, n°2) : le salon s'ouvre avant le cadre prêt
    // (§18.11) ; jusqu'au meta, c'est celui de la fiche d'attente (index.json), revérifié de même. Sans lui, Boom Royal
    // montrait logo, police pixel, néon et « — Arcadian » dans l'onglet, puis basculait d'un coup sur ses couleurs.
    function gameTheme() {
      if (S.meta) return S.meta.theme || null
      return validCard(S.card) ? cleanTheme(S.card.theme, S.card.render) : null
    }

    // data-themed et variables --t-* sur la racine (shell.css, section « Habillage du jeu »), titre du jeu dans la barre
    // du haut hors manche ; un jeu pixel n'y laisse aucune trace, la racine revient telle qu'avant la v1.8. Le titre
    // vient du meta, ou de la fiche d'attente tant qu'il manque.
    function applyLook() {
      if (!ui.topTitle) return
      const th = themed() ? gameTheme() : null
      const title = S.meta ? S.meta.title : validCard(S.card) ? S.card.title : ''
      ui.topTitle.textContent = th ? title : ''
      ui.topTitle.classList.toggle('hidden', !th || S.view === 'game')
      if (title) document.title = th ? title : title + ' — Arcadian'
      const key = th ? JSON.stringify(th) : ''
      if (key === S.lookKey) return
      S.lookKey = key
      const css = root.style
      const props = THEME_COLORS.concat(['font-title', 'font-text', 'radius', 'border']).map((k) => '--t-' + k)
      if (!th) {
        root.removeAttribute('data-themed')
        for (const p of props) css.removeProperty(p)
        return
      }
      for (const k of THEME_COLORS) css.setProperty('--t-' + k, th.colors[k])
      // Police inconnue de ce noyau : la variable s'efface et la feuille prend son repli (jamais la police pixel).
      for (const [k, id] of [['font-title', th.font.title], ['font-text', th.font.text]]) {
        const stack = fontStack(id)
        if (stack) css.setProperty('--t-' + k, stack)
        else css.removeProperty('--t-' + k)
      }
      css.setProperty('--t-radius', th.radius + 'px')
      css.setProperty('--t-border', th.border + 'px')
      root.setAttribute('data-themed', '')
    }

    // Musique de l'écran : celle du salon pendant l'avant-partie, celle du podium à la fin d'une manche, sinon le silence
    // (pendant la manche, le bac à sable joue play et tense). Un fichier pas encore décodé part à son arrivée.
    function refreshMusic() {
      if (!S.gameAudio) return
      const over = Boolean(S.round && S.round.phase === 'over')
      S.gameAudio.phase(S.view === 'lobby' ? 'lobby' : S.view === 'game' && over ? 'podium' : null)
    }

    // Sons de l'écran (arrivée, compte à rebours, départ) : ceux du jeu s'il les déclare, fichier décodé ou recette (un
    // nom commun redéclaré change de timbre, H7). Dans un jeu thémé qui n'en a pas, le silence plutôt qu'un son
    // d'Arcadian (§18.5). NOTE 2026-11 (relecture-14, n°3) : l'écran n'avait que les noms des recettes, et Boom Royal,
    // sans fichier, restait muet à l'arrivée, au compte à rebours et au départ ; le meta en donne désormais les couches.
    function hostSfx(name) {
      // Salon ouvert avant le cadre prêt : un jeu plat peut être thémé (§18.5), qu'on ne saura qu'au meta du noyau ;
      // le silence plutôt qu'un son d'Arcadian.
      if (!S.meta && S.view === 'lobby' && S.card && S.card.render === 'flat') return
      const snd = S.meta && (S.view === 'lobby' || S.view === 'game') ? S.meta.sound : null
      const ga = S.gameAudio
      if (snd && ga) {
        const file = snd.files[name]
        if ((typeof file === 'string' && ga.hasFile(file)) || Object.hasOwn(snd.recipes, name)) return ga.play(name)
      }
      if (themed()) return
      if (audio) audio.play(name)
    }

    // Son propre au jeu choisi, réveillé par les gestes sur la page : un par slug de jeu officiel (ses fichiers décodés),
    // un seul pour les autres (RECIPES_AUDIO). Celui du jeu quitté est rendu muet.
    function setGameAudio(key) {
      let next = key ? gameAudios.get(key) || null : null
      if (key && !next) {
        try { next = globalThis.ArcadianKernel.WebAudio() } catch { next = null }
        if (next && typeof next.decode === 'function' && typeof next.phase === 'function' && typeof next.hasFile === 'function') {
          next.setMuted(S.muted)
          gameAudios.set(key, next)
        } else next = null
      }
      if (S.gameAudio && S.gameAudio !== next) { S.gameAudio.phase(null); S.gameAudio.sound(null) }
      S.gameAudio = next
    }

    /*
     * Son du jeu à l'écran, pour tout jeu qui déclare sound (relecture-14, n°3) : ses recettes tout de suite, puis ses
     * fichiers, lus par la page de l'écran (le cadre n'a pas de réseau) pour un jeu officiel seulement, servis sous
     * web/assets/audio/<slug>/. Plafonds de H7 tenus ici ; un fichier trop lourd, absent ou en retard est sauté, le jeu
     * garde alors son son commun ou le silence. Le salon n'attend jamais le son.
     */
    async function loadSound() {
      const snd = S.meta && S.meta.sound
      const card = S.card
      const slug = snd && card && card.official === true && typeof card.slug === 'string' && AUDIO_SLUG.test(card.slug) ? card.slug : null
      // NOTE 2026-11 (contre-relecture 10) : le slug se connaît avant les fichiers ; une manche lancée pendant leur
      // lecture porte déjà cfg.audio (addLookToCfg), et le miroir lit lui-même ses bruitages.
      S.sound = slug ? { slug, files: new Map() } : null
      setGameAudio(slug || (snd ? RECIPES_AUDIO : null))
      // Les fichiers déjà décodés (le jeu revient dans la soirée) jouent tout de suite, les autres à leur arrivée.
      const ga = S.gameAudio
      const kept = (from, names) => Object.fromEntries(names.filter((n) => ga.hasFile(from[n])).map((n) => [n, from[n]]))
      if (ga) {
        ga.sound({ files: kept(snd.files, HOST_SFX), music: kept(snd.music, HOST_PHASES), recipes: snd.recipes })
        refreshMusic()
      }
      if (!slug) return
      const lim = soundLimits()
      // Un fichier qui sert de musique prend le plafond d'une musique, même s'il sert aussi de bruitage.
      const caps = new Map()
      for (const file of Object.values(snd.files)) caps.set(file, lim.SFX_BYTES)
      for (const file of Object.values(snd.music)) caps.set(file, lim.MUSIC_BYTES)
      const got = await Promise.all([...caps].map(([file, cap]) => fetchSound(slug, file, cap)))
      if (S.destroyed || S.card !== card) return
      // Plafond du jeu dans l'ordre de déclaration (bruitages, puis musiques), comme le bac à sable le recompte.
      const files = new Map()
      let total = 0
      ;[...caps.keys()].forEach((file, i) => {
        const buf = got[i]
        if (!buf || total + buf.byteLength > lim.GAME_BYTES) return
        total += buf.byteLength
        files.set(file, buf)
      })
      S.sound = { slug, files }
      // L'écran ne décode que ce qu'il joue lui-même : salon, podium et ses trois sons. decodeAudioData détache le
      // tampon qu'on lui donne : il reçoit une copie, l'original reste pour le cadre.
      const pick = (from, names) => Object.fromEntries(names.filter((n) => from[n] && files.has(from[n])).map((n) => [n, from[n]]))
      const own = { files: pick(snd.files, HOST_SFX), music: pick(snd.music, HOST_PHASES), recipes: snd.recipes }
      if (ga) {
        ga.sound(own)
        for (const file of new Set(Object.values(own.files).concat(Object.values(own.music)))) {
          if (!ga.hasFile(file)) ga.decode(file, files.get(file).slice(0))
        }
        refreshMusic()
      }
      postSounds()
    }

    async function fetchSound(slug, file, cap) {
      try {
        const res = await fetch(new URL(AUDIO_ROOT + slug + '/' + file, window.location.href))
        if (!res.ok || Number(res.headers.get('content-length')) > cap) return null
        const buf = await res.arrayBuffer()
        return buf.byteLength > 0 && buf.byteLength <= cap ? buf : null
      } catch { return null }
    }

    // Fichiers que joue le bac à sable : bruitages de a.sfx et musiques de la manche (jamais salon ni podium, HOST_PHASES).
    function frameSounds() {
      const snd = S.meta && S.meta.sound
      if (!snd || !S.sound) return null
      const out = {}
      for (const file of Object.values(snd.files).concat(FRAME_PHASES.map((ph) => snd.music[ph]))) {
        if (file && S.sound.files.has(file)) out[file] = S.sound.files.get(file)
      }
      return Object.keys(out).length ? out : null
    }

    // PROTOCOL §18.6 : { t: 'sounds' } d'avance, que le cadre décode pendant le salon (begin n'a plus à l'attendre). Les
    // tampons sont copiés par postMessage : ceux de l'écran restent pour le begin suivant et pour un cadre refait.
    function postSounds() {
      const sounds = S.frameState === 'ready' ? frameSounds() : null
      if (sounds) post('sounds', { sounds })
    }

    /* ---------- Modes d'un même jeu (PROTOCOL §17.2) ---------- */

    // Un brouillon n'a pas d'adresse publique : son mode ne se retient pas d'une ouverture à l'autre.
    const variantKey = () => (S.card && S.card.slug && source.kind !== 'draft' ? VARIANT_PREFIX + S.card.slug : '')
    const variantById = (id) => (S.baseMeta ? S.baseMeta.variants.find((v) => v.id === id) || null : null)

    // sessionStorage : le choix vaut pour l'onglet (une soirée), pas pour la prochaine fois ; lu et écrit sous try.
    function storedVariant(list) {
      if (!list.length) return null
      const key = variantKey()
      let saved = null
      if (key) { try { saved = window.sessionStorage.getItem(key) } catch { saved = null } }
      return list.some((v) => v.id === saved) ? saved : list[0].id
    }

    // Hors manche seulement (salon ou podium : le relais refuse game en pleine manche). Effectif, disposition, fiche et
    // durée suivent le mode ; les téléphones reçoivent game avec les commandes du mode et info.variant.
    function setVariant(id) {
      const v = variantById(id)
      if (!v || id === S.variant || !between() || S.switching || S.frameState !== 'ready') return
      S.variant = id
      const key = variantKey()
      if (key) { try { window.sessionStorage.setItem(key, id) } catch { /* choix gardé le temps de la page */ } }
      S.meta = withVariant(S.baseMeta, v)
      S.fill = true
      // §18 (v1.8) : la mise d'un autre mode repart de son défaut (ou disparaît), les réponses de zéro.
      resetBets()
      // §17.2 : le record d'un autre mode ne vaut rien pour celui-ci ; il repart de 0 avant sa propre lecture.
      S.best = 0
      S.recordFor = ''
      loadRecord()
      // Un mode à moins de places renvoie d'abord les robots, puis les derniers téléphones arrivés au banc (pushGame).
      trimBots()
      const game = relayGame()
      // §15.3, règle 3 : une autre disposition change l'identité du jeu ; les prêts repartent de zéro, comme au relais.
      if (gameId(game) !== gameId(S.sentGame)) S.ready.clear()
      S.sentGame = game
      pushGame(true)
      renderGame()
      renderPlayers()
      hostSfx('coin')
    }

    function renderVariants() {
      const list = S.baseMeta ? S.baseMeta.variants : []
      // Un jeu foule garde la salle liée à son jeu (§12.1) : ses commandes ne changent pas sans rejoindre.
      const show = list.length >= 2 && S.party
      // §18 (v1.8) : au salon, les boutons du mode ne se montrent qu'à l'étape du mode (renderPre) ; l'aperçu les garde.
      ui.variantBox.classList.toggle('hidden', !show || (!source.preview && S.step !== 'mode'))
      ui.variants.textContent = ''
      if (!show) return
      const locked = !between() || S.frameState !== 'ready'
      for (const v of list) {
        const on = v.id === S.variant
        const facts = variantFacts(v)
        ui.variants.append(el('button', {
          class: 'host-variant' + (on ? ' is-on' : ''), type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false',
          'data-variant': v.id, disabled: locked && !on, onclick: () => setVariant(v.id),
        },
        el('span', 'host-variant__label', v.label),
        el('span', 'host-variant__facts', facts.main),
        facts.more ? el('span', 'host-variant__more', facts.more) : null))
      }
    }

    /* ---------- Relais (PROTOCOL §4) ---------- */

    // §12.1 : dans une soirée, max compte les TÉLÉPHONES qui jouent à la fois, le siège local en moins ; bornes du §4.
    function relayGame() {
      const m = S.meta
      if (!m) return null
      // Un brouillon n'a pas d'adresse publique : le relais n'en reçoit pas le slug.
      const slug = source.kind === 'draft' ? '' : String(S.card.slug || '').slice(0, 64)
      const max = S.party ? Math.max(1, gameMax()) : m.players.max
      const game = { slug, title: String(m.title).slice(0, 48), controls: m.controls, max }
      if (!S.party && m.players.teams !== undefined) game.teams = m.players.teams
      const info = gameInfo(m)
      if (info) game.info = info
      return game
    }

    // PROTOCOL §15.2 : la fiche que chaque téléphone affiche entre deux jeux. Sans noyau v1.6 (pas de howto), rien :
    // les téléphones gardent leurs écrans d'avant. Le relais la renettoie champ par champ.
    function gameInfo(m) {
      const h = m.howto
      const text = kernelTables().howtoText
      if (!h || typeof text !== 'function') return null
      const info = { tagline: text(m.tagline, 80), aim: h.aim, pad: h.pad, tips: h.tips, auto: h.auto === true,
        secs: clampInt(m.duration, 30, SECS_MAX), mode: m.mode, turn: turnLength(m) || 0,
        format: m.format, stages: m.format === 'adventure' && m.stages ? clampInt(m.stages, 2, STAGES_MAX) : 0,
        coop: m.goal === 'coop', secret: m.phoneScreen === true,
        typing: typingHint() }
      if (m.players.teams === undefined) info.players = [clampInt(m.players.min, 1, 8), clampInt(m.players.max, 1, 8)]
      // §17.2, §17.3, §17.5 : mode choisi, manches d'un match, sauvegarde ; absents d'un jeu qui n'en a pas, la fiche
      // d'un jeu d'avant reste octet pour octet celle de la v1.6.
      if (m.format === 'match' && m.rounds) info.rounds = [m.rounds.wins, m.rounds.max]
      if (m.variant && m.variantLabel) info.variant = { id: m.variant, label: m.variantLabel }
      if (m.save === true) info.save = true
      // §17.1 : la manette peint l'écran privé d'un jeu plat sur la surface plate (surfaceFor) ; un jeu pixel n'en dit rien.
      if (m.render === 'flat') info.render = 'flat'
      // v1.8 (§18.5) : habillage du jeu plat (cleanTheme), que la manette et le miroir prennent à la place de celui
      // d'Arcadian ; le relais le revérifie. NOTE 2026-11 (relecture-14, n°1) : il n'y partait pas, et la manette
      // gardait logo, police pixel et néon. Sans ses deux polices connues du noyau, le relais l'écarterait : il ne part
      // pas. Retiré aussi s'il faisait passer la fiche au-delà d'INFO_BYTES : le relais la retirerait tout entière.
      const th = m.theme
      if (th && th.font.title && th.font.text) {
        info.theme = { font: { title: th.font.title, text: th.font.text }, colors: Object.assign({}, th.colors), radius: th.radius, border: th.border }
        if (new TextEncoder().encode(JSON.stringify(info)).length > INFO_BYTES) delete info.theme
      }
      return info
    }

    // §17.6 : durée réelle d'un tour, la valeur choisie de l'option qui règle le chrono, sinon turn.seconds du jeu.
    function turnLength(m) {
      const v = m.turnOption && S.options ? S.options[m.turnOption] : undefined
      return Number.isInteger(v) ? clampInt(v, TURN_SECONDS.min, TURN_SECONDS.max) : m.turnSeconds
    }

    // §15.2 : un indice, pas une preuve ; un faux positif dit seulement « quelques mots » sur la fiche.
    const typingHint = () => Boolean(S.sources && typeof S.sources.game === 'string' && S.sources.game.includes('.ask('))

    const hasLocal = () => S.roster.some((p) => p.kind === 'local')
    // Places des téléphones : 0 si le siège local remplit déjà un jeu à un joueur (tous les téléphones attendent).
    const gameMax = () => (S.meta ? clampInt(S.meta.players.max - (hasLocal() ? 1 : 0), 0, PARTY_SEATS) : 0)

    // Seule une soirée qui change de jeu se garde. Un événement, un brouillon, un aperçu ou un jeu foule ouvrent leur
    // propre salle et laissent la soirée gardée intacte : elle attend au relais, et la page suivante la reprend.
    const keepable = () => canSwitch() && !source.preview

    function openRelay() {
      const lib = globalThis.ArcadianRelay
      const base = window.ARCADIAN && window.ARCADIAN.RELAY_URL
      if (!lib || typeof lib.connect !== 'function' || !base) {
        return setJoinUnavailable('Les téléphones ne peuvent pas rejoindre : le module réseau n’a pas pu être chargé. Recharge la page pour réessayer.')
      }
      // Soirée gardée : le relais la rend sous le même code s'il la connaît encore, et les téléphones reviennent seuls ;
      // sinon il ouvre une autre salle (onRoom). Avec ?nouvelle=1, elle est d'abord terminée (onRoom, puis afterEnd).
      if (keepable() && !S.room) {
        const kept = keeper.read()
        if (kept) {
          S.room = { code: kept.code, secret: kept.secret }
          S.keptCode = kept.code
          S.bans = kept.bans
        }
        // Sans le ticket du bandeau du site, ?nouvelle= ne termine rien d'office : l'écran demande (voir load).
        if (kept && source.fresh) {
          if (takeTicket(source.fresh)) { S.ending = 'new'; S.endCode = kept.code }
          else S.askEnd = true
        }
      }
      // Un lien remplacé (soirée terminée, puis une autre ouverte) ne parle plus à l'écran : seul compte celui de S.link.
      const link = lib.connect(String(base).replace(/\/+$/, '') + '/relay', {
        onOpen: () => { if (S.link === link) onLinkOpen() },
        onMessage: (msg) => { if (S.link === link) onLinkMessage(msg) },
        onClose: (info) => { if (S.link === link) onLinkClose(info) },
        // §14.6 : aller-retour de cet écran au relais, montré par le relevé ?net=1 à côté de celui de chaque canal.
        onLatency: source && source.net ? (ms) => { if (S.link === link) S.relayRtt = ms } : null,
      })
      S.link = link
      // NOTE 2026-11 : un hébergeur endormi peut garder le WebSocket pendant sans le fermer ; passé ce délai sans salle,
      // la case du QR dit qu'elle attend le serveur, le reste du salon continue (setJoinUnavailable garde son texte).
      later(() => { if (S.link === link && !S.everUp && !ui.qr.classList.contains('is-off')) setJoinWaiting() }, JOIN_WAIT_MS)
    }

    function onLinkOpen() {
      if (S.destroyed) return
      S.linkUp = true
      // §12.2 : une soirée redit party à chaque ouverture, avec le jeu que le relais doit tenir (null : aucun) ; une
      // salle foule reste liée à son jeu, comme avant la v1.5.
      const msg = S.party ? { t: 'host', party: true, game: S.sentGame } : { t: 'host', game: relayGame() }
      // §9.3 : mirror dit aux manettes qu'elles peuvent voir le jeu ; solo, qu'il n'y a pas de grand écran (miroir d'office).
      if (S.feed) msg.mirror = true
      if (S.solo) msg.solo = true
      // §14.1 : l'interrupteur de cet écran vaut pour toute la salle ; jamais hors soirée.
      if (S.party && S.directOn) msg.direct = true
      // Après un redémarrage du relais, la salle renaît sous le même code : les téléphones s'y reconnectent seuls.
      if (S.room) msg.resume = { code: S.room.code, secret: S.room.secret }
      // §12.6, règle 5 : une soirée qui renaît (relais redémarré) reprend ses retraits ; le relais les ignore sinon.
      if (S.room && S.party && S.bans.length) msg.resume.bans = S.bans.slice(-KEEP_BANS)
      send(msg)
    }

    function onLinkClose(info) {
      if (S.destroyed) return
      S.linkUp = false
      // Dernier contact avec le relais : keepSoiree le publie, onRoom en déduit si les téléphones ont oublié le code.
      S.downAt = Date.now()
      // Ce que tient le relais ne se sait plus qu'à l'accusé suivant : room redira game.
      S.gameSent = null
      // Sans relais, aucun téléphone ne recevrait le décompte : le départ automatique en cours s'arrête (autoWanted).
      renderStart()
      // Plus aucune entrée n'arrivera des téléphones : une touche restée enfoncée ne doit pas piloter le joueur.
      if (S.round) for (const p of S.round.players) if (p.entry && p.entry.kind === 'phone') post('input', { pid: p.id, s: [0, 0, 0] })
      // Fermeture définitive : le client ne retentera pas. Fin demandée par cet écran : afterEnd poursuit.
      if (info && info.final) {
        if (S.leaving) return
        // Fermeture par le relais (bye ended, ou salle fermée de toute façon) : seule preuve que la fin est faite.
        if (S.ending && info.reason !== 'replaced') return afterEnd()
        // Un autre onglet ou un autre écran a repris la soirée : elle reste gardée, c'est lui qui la tient.
        // NOTE 2026-11 (relecture de robustesse) : l'onglet remplacé gardait son battement et réécrivait la soirée 58 s
        //   plus tard, même terminée ou remplacée par une autre entre-temps : ?g= rouvrait alors une autre salle.
        if (info.reason === 'replaced') {
          cancel(S.endTimer)
          S.ending = null
          releaseSoiree()
          return showBanner('Cette soirée est maintenant sur un autre onglet ou un autre écran. Recharge cette page pour la reprendre ici.')
        }
        // Salle fermée par le relais (soirée terminée ailleurs, inactivité) : plus rien à reprendre.
        if (S.keep) { S.keep = false; keeper.clear(S.room && S.room.code) }
        return showBanner('La soirée est terminée. Recharge la page pour en ouvrir une nouvelle.')
      }
      if (S.leaving) return
      if (!S.everUp) return setJoinWaiting()
      showBanner('Connexion au relais perdue. Reconnexion en cours… La partie continue sur cet écran.')
    }

    // NOTE 2026-11 : avant la première salle, un relais muet est presque toujours un serveur qui se réveille, et le client
    // retente seul. Le salon le dit calmement dans la carte « Rejoins la partie » ; le bandeau rose reste aux vraies coupures.
    function setJoinWaiting() {
      ui.joinNote.textContent = 'Le serveur se réveille : la salle s’ouvre dans quelques secondes.'
      ui.joinNote.classList.add('host-join__note--wait')
      ui.joinNote.classList.remove('hidden')
    }

    function onLinkMessage(msg) {
      if (!msg || typeof msg !== 'object' || S.destroyed) return
      // view, need et le reste du miroir (§9.3) appartiennent à l'émission : elle dit si elle a traité le message.
      if (S.feed && S.feed.onRelay(msg) === true) return
      // §14.2 : la négociation du lien direct appartient à son module ; il dit s'il a traité le message.
      // §14.6 : l'heure du premier hello sans canal fait l'état « Lien direct… », puis l'alerte du salon. Un hello reçu
      // en manche n'est pas compté : le module l'ignore (pause), la manette le redira au salon ou au podium.
      if (msg.t === 'rtc') {
        if (S.direct && between() && msg.d && msg.d.k === 'hello' && !S.netHello.has(msg.pid)) S.netHello.set(msg.pid, Date.now())
        if (S.direct) S.direct.onRelay(msg)
        return
      }
      if (msg.t === 'room') onRoom(msg)
      else if (msg.t === 'pj') onPhoneJoin(msg)
      else if (msg.t === 'pc') onPhonePresence(msg.pid, msg.on !== false)
      else if (msg.t === 'pl') { noteBan(msg.ban); onPhoneLeave(msg.pid) }
      else if (msg.t === 'in') onRelayInput(msg.pid, msg.s, msg.n)
      else if (msg.t === 'agg') onCrowdInput(msg.teams)
      else if (msg.t === 'game') onGameAck(msg)
      else if (msg.t === 'txt') onPhoneText(msg.pid, msg.id, msg.s)
      else if (msg.t === 'rdy') onPhoneReady(msg.pid, msg.on === true)
      else if (msg.t === 'sav') onPhoneSave(msg.pid, msg.d, msg.o)
      else if (msg.t === 'pick') onPick(msg.pid, msg.k, msg.v)
      else if (msg.t === 'err') onRelayRefusal(msg)
    }

    // §17.5 : sauvegarde d'un joueur connecté avec Google, dite par sa manette (sav) ou redite par le relais (pj.save).
    // Mal formée ou trop lourde, le joueur reste connecté avec une sauvegarde vide, comme sa manette le ferait. Pendant
    // le chargement d'un autre jeu (S.meta nul), elle vaut pour l'ancien : la manette redit la sienne au game suivant.
    // quiet : redite par pj, dont la branche « place connue » renvoie elle-même la sauvegarde due (onPhoneJoin).
    function onPhoneSave(rpid, data, owner, quiet) {
      if (!Number.isInteger(rpid) || rpid < 0 || rpid >= PARTY_SEATS) return
      const entry = byRpid(rpid)
      // NOTE 2026-11 (§17.5) : null, le joueur s'est déconnecté ; il redevient invité tout de suite, même pendant un
      // chargement : sa prochaine manche part sans sauvegarde et la fin de celle en cours ne lui renvoie rien.
      if (data === null) {
        if (entry) entry.owed = null
        S.saves.delete(rpid)
        S.owners.delete(rpid)
        return savesChanged()
      }
      if (!S.meta || !S.meta.save) return
      // §18 : compte opaque de la place (o), dit avec sa sauvegarde dans sav ou redit dans pj. Absent ou mal formé
      // (manette ou relais d'avant), la place mise sans être rapprochée d'aucune autre (sameAccount).
      const o = typeof owner === 'string' && OWNER_ID.test(owner) ? owner : null
      // NOTE 2026-11 (relecture finale, n°1) : la manette d'une place qui a une sauvegarde due pour ce jeu (giveSave) ne
      // peut redire, pour le même compte, que celle d'avant (reprise de relay-client, lecture du serveur) : la prendre
      // effaçait gains, XP, V/D et mise rendue. L'hôte garde la sienne et la renvoie, ce qui remet aussi à jour la copie
      // du relais. Les dues d'autres jeux attendent le leur ; un autre compte efface celle de ce jeu.
      const due = dueFor(entry)
      const kept = Boolean(due && due.o === o)
      if (!kept) dropDue(entry)
      S.saves.set(rpid, kept ? due.d : cleanSave(data) || {})
      // Due ou non, le compte se note : revenu à ce jeu après un autre (adopt vide S.owners), la place doit encore être
      // rapprochée de l'autre place du même compte (sameAccount).
      if (o) S.owners.set(rpid, o)
      else S.owners.delete(rpid)
      if (kept && !quiet) resendOwed(entry)
      savesChanged()
    }

    // §18 : l'or et le grade de chacun (profiles), le plafond de la mise et qui peut la suivre en dépendent.
    function savesChanged() {
      renderPre()
      retellPre()
    }

    function onRoom(msg) {
      if (typeof msg.code !== 'string' || !msg.code) return
      const restored = S.everUp
      // Première salle de la page : kept, une soirée gardée a été demandée ; sous un autre code, le relais ne la
      // connaissait plus et en a ouvert une autre.
      const kept = !restored && Boolean(S.room)
      const changed = !S.room || S.room.code !== msg.code
      // Coupé plus longtemps que la grâce du relais (KEEP_TTL_MS) : la salle a fermé et les téléphones ont oublié le code
      // (bye host_left). Même si elle renaît sous ce code, aucun ne reviendra seul : il faut scanner à nouveau.
      const expired = restored && S.downAt > 0 && Date.now() - S.downAt >= KEEP_TTL_MS
      S.downAt = 0
      S.room = { code: msg.code, secret: msg.secret }
      S.everUp = true
      // Une autre salle n'a pas les retraits de l'ancienne (§12.6, règle 5).
      if (changed) S.bans = []
      if (S.ending) return sendEnd()
      hideBanner()
      if (restored && expired) toast('La soirée a expiré pendant la coupure : les téléphones doivent scanner à nouveau le QR code.', 'warn')
      else if (restored) toast(changed ? 'Connexion rétablie. Nouveau code de salle : ' + msg.code : 'Connexion au relais rétablie.', 'ok')
      else if (kept) toast(changed ? 'La soirée précédente est terminée : nouveau code ' + msg.code + '.' : 'Soirée ' + msg.code + ' reprise : les manettes reviennent seules.', changed ? 'warn' : 'ok')
      // Sous un autre code, ou après l'expiration, les anciens téléphones ne peuvent pas revenir seuls : ils quittent le salon.
      if ((changed || expired) && restored) dropPhones()
      if (changed || !restored) renderJoin()
      // §16.5 : une nouvelle salle ouvre une nouvelle soirée ; la même salle retrouvée garde son classement.
      if (changed || !restored) openSoiree(msg.code)
      if (keepable()) holdSoiree()
      // ?fin= ou ?nouvelle= sans ticket (load, openRelay) : l'écran pose sa question, sur la soirée reprise seulement.
      if (S.askEnd) {
        S.askEnd = false
        if (kept && !changed && S.keep) { S.endAsk = true; renderJoinMode() }
      }
      // §12.3 : à chaque room (ouverture, reprise, relais redémarré), le jeu et son banc d'abord, puis la phase : une
      // salle qui renaît reprend la manche en cours avec les mêmes joueurs. Hors manche, game suit la phase : un relais
      // resté en manche pendant la coupure ignorerait sans réponse un game envoyé avant elle (preuve-b de verif-soiree).
      const open = S.phase === 'lobby' || S.phase === 'over'
      if (S.party && !open) pushGame(true)
      // Les manettes revenues doivent retrouver la phase et le verrou en cours.
      announcePhase()
      if (S.party && open) pushGame(true)
      if (S.locked) send({ t: 'lock', on: true })
      // §14.2 : le premier RTCPeerConnection fige la page quelques secondes ; ce coût se paie pendant que le QR s'affiche.
      warmDirect()
    }

    function onRelayRefusal(msg) {
      if (!S.room) setJoinUnavailable('Le relais a refusé d’ouvrir la salle (' + String(msg.code || 'erreur') + '). Recharge la page pour réessayer.')
      // §12.2 : un game refusé ne change rien au relais ; les téléphones gardent le jeu d'avant.
      else if (msg.code === 'BAD_GAME') toast('Le relais a refusé ce jeu : les téléphones gardent le précédent.', 'warn')
    }

    // Tout message vers le relais compte dans un budget glissant d'une seconde ; seuls les messages « droppable » y renoncent.
    function send(msg, droppable) {
      if (!S.link || !S.linkUp) return false
      const now = performance.now()
      while (S.sent.length && now - S.sent[0] > 1000) S.sent.shift()
      if (droppable && S.sent.length >= SEND_BUDGET_PER_SEC) return false
      S.sent.push(now)
      try { S.link.send(msg) } catch { return false }
      return true
    }

    function toPhone(entry, m, droppable) {
      return Boolean(entry && entry.kind === 'phone' && entry.on) && send({ t: 'to', pid: entry.rpid, m }, droppable)
    }

    function setPhase(phase, data) {
      S.phase = phase
      // PROTOCOL §18 : les phases lobby et over portent l'avant-partie (data.pre), que le relais redit telle quelle.
      if (phase === 'lobby' || phase === 'over') {
        const rest = Object.assign({}, data)
        const pre = preData(phase, rest)
        S.preSent = JSON.stringify(pre)
        S.preAt = performance.now()
        data = Object.assign(rest, { pre })
      }
      S.phaseData = data || null
      // §15.3, règle 3 : le décompte consomme le prêt, sans message ; le relais et les manettes font de même.
      if (phase === 'countdown') { S.ready.clear(); stopAuto() }
      announcePhase()
      // §14.1 : aucune négociation du lien direct pendant une manche ; un canal déjà ouvert le reste.
      if (S.direct) S.direct.pause(phase === 'countdown' || phase === 'playing')
      // §12.3 : game part après la phase, à chaque passage en lobby ou over (le relais le refuse en pleine manche).
      if (S.party && (phase === 'lobby' || phase === 'over')) pushGame()
      if (phase === 'lobby' || phase === 'over') warmDirect()
    }

    // Pendant la manche, les données (pause, tour en cours) sont recalculées à chaque annonce : une manette
    // qui revient ou une reprise après pause reçoit le chrono du tour tel qu'il est maintenant.
    function announcePhase() {
      if (!S.phase) return
      const msg = { t: 'phase', phase: S.phase }
      const data = S.phase === 'playing' ? playingData() : S.phaseData
      if (data) msg.data = data
      send(msg)
      // v1.7 : le sens du tour n'est dit qu'une fois par manche, dans la première phase qui le porte (turnData).
      if (S.round && data && data.turn && data.turn.dir) S.round.dirFresh = false
    }

    function playingData() {
      const turn = turnData()
      const stage = S.round && S.round.stage
      const colors = roundColors()
      if (!S.paused && !turn && !stage && !colors) return null
      const data = {}
      if (S.paused) data.paused = true
      if (turn) data.turn = turn
      if (stage) data.stage = stage
      if (colors) data.colors = colors
      return data
    }

    // NOTE 2026-11 : le noyau traduit les couleurs du salon dans le style de la manche (PROTOCOL §11.1). Les phases
    // countdown et playing portent donc la table du style (data.colors, huit couleurs dans l'ordre de PLAYER_COLORS) :
    // la manette prend pendant la manche la couleur du personnage à l'écran (B6). Rien n'est ajouté en style néon.
    function roundColors() {
      // v1.8 : un jeu plat garde les couleurs de base de ses joueurs quel que soit le style retenu (styleOf du noyau) ; un
      // style choisi pour un jeu pixel plus tôt dans la soirée ne doit pas en annoncer d'autres aux téléphones.
      if (S.meta && S.meta.render === 'flat') return null
      const id = S.style || (S.meta && S.meta.style)
      const look = id && id !== 'neon' ? kernelStyles()[id] : null
      return look && Array.isArray(look.players) && look.players.length === 8 ? look.players : null
    }

    // Couleur du salon → couleur que le jeu dessine pendant la manche ; inchangée en style néon ou hors table.
    function styled(color) {
      const colors = roundColors()
      const i = COLORS().indexOf(String(color).toLowerCase())
      return colors && i >= 0 ? colors[i] : color
    }

    // §12.3 : une soirée ne se verrouille plus ; un retardataire entre, attend et joue la manche suivante. Le verrou ne
    // sert plus qu'aux salles foule.
    function setLocked(on) {
      if (S.party || S.locked === on) return
      S.locked = on
      send({ t: 'lock', on })
    }

    function showBanner(text) {
      ui.banner.textContent = text
      ui.banner.classList.remove('hidden')
      root.dataset.link = 'down'
    }

    function hideBanner() {
      ui.banner.classList.add('hidden')
      root.dataset.link = 'up'
    }

    function setJoinUnavailable(text) {
      ui.qr.textContent = ''
      ui.qr.classList.add('is-off')
      ui.code.textContent = '—'
      ui.joinNote.textContent = text
      ui.joinNote.classList.remove('host-join__note--wait', 'hidden')
    }

    /* ---------- Soirée : banc des téléphones en attente (PROTOCOL §12.3) ---------- */

    const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x))
    const sameGame = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null)
    // Un partant n'est jamais au banc : le banc qui porte son ancien pid est celui du nouveau venu.
    const benched = (entry) => Boolean(S.party && entry && entry.kind === 'phone' && !entry.left && S.bench.includes(entry.rpid))
    const between = () => !S.round || S.round.phase === 'over'

    // Hors manche : les game.max premiers téléphones dans l'ordre de priorité jouent, les suivants attendent.
    function desiredBench() {
      if (!S.party || !S.meta) return []
      const phones = S.order.map(byRpid).filter((entry) => entry && !entry.left)
      return phones.slice(gameMax()).map((entry) => entry.rpid).sort((a, b) => a - b)
    }

    // Un vrai joueur passe avant un robot : le dernier robot ajouté s'efface tant que la manche serait trop pleine.
    function trimBots(name) {
      if (!S.meta || isCrowd()) return
      while (seats() > S.meta.players.max) {
        // §17.9 : un robot d'appoint part avant un robot ajouté à la main.
        const bots = S.roster.filter((p) => p.kind === 'bot')
        const bot = bots.filter((p) => p.fill).pop() || bots.pop()
        if (!bot) return
        S.roster.splice(S.roster.indexOf(bot), 1)
        if (name) toast(bot.name + ' laisse sa place à ' + name + '.')
      }
    }

    // game part à chaque passage en lobby ou over, à chaque room (force) et à chaque arrivée ou départ hors manche dès
    // que le banc change ; jamais deux fois à l'identique quand le relais l'a déjà accepté. Pendant le chargement d'un
    // autre jeu, l'ancien reste au relais avec son banc.
    function pushGame(force) {
      if (!S.party) return
      if (!S.sentGame) S.bench = []
      else if (between() && S.meta) S.bench = desiredBench()
      if (between()) trimBots()
      const open = S.phase === null || S.phase === 'lobby' || S.phase === 'over'
      if (!force && !open) return
      const msg = { t: 'game', game: S.sentGame, bench: S.bench.slice() }
      const last = S.gameSent
      if (!force && last && sameGame(last.game, msg.game) && sameSet(last.bench, msg.bench)) return
      // NOTE 2026-11 : S.gameSent ne naît que de l'accusé (onGameAck). Un relais encore en manche ignore game sans
      // répondre : posé à l'envoi, il faisait taire les game suivants et le relais gardait l'ancien banc (preuve-b).
      send(msg)
    }

    // L'accusé dit l'état appliqué, banc corrigé compris, et l'hôte s'y conforme. Un pid que le relais a mis de lui-même
    // au banc passe en fin d'ordre : sinon le banc voulu en différerait toujours et l'hôte le redirait sans fin.
    function onGameAck(msg) {
      if (!S.party || !Array.isArray(msg.bench)) return
      const bench = msg.bench.filter((pid) => Number.isInteger(pid) && pid >= 0 && pid < PARTY_SEATS)
      const extra = bench.filter((pid) => !S.bench.includes(pid) && S.order.includes(pid))
      if (extra.length) S.order = S.order.filter((pid) => !extra.includes(pid)).concat(extra)
      S.bench = bench
      const prev = S.gameSent
      S.gameSent = { game: msg.game === undefined ? null : msg.game, bench: bench.slice() }
      // §18.4 : le relais tient de nouveau un jeu (retour à ce jeu, relais retrouvé) ; les sauvegardes dues pour lui
      // repartent aux téléphones présents, qui l'affichent désormais (phonesShow).
      const heldSlug = (g) => (g && g.game ? g.game.slug : null)
      if (!prev || heldSlug(prev) !== heldSlug(S.gameSent)) for (const p of S.roster) if (p.kind === 'phone' && !p.left && p.owed) resendOwed(p)
      // NOTE 2026-11 : le relais remet les prêts à faux, sans message, quand il reçoit un jeu d'une autre identité ; un
      // rdy ou un pj.ready de l'ancien jeu, parti avant, arrivait ici après le vidage fait à l'envoi (onReady) et restait.
      // Le canal est ordonné : ce qui suit cet accusé vaut pour le nouveau jeu.
      const acked = gameId(S.gameSent.game)
      if (acked !== S.ackedId) S.ready.clear()
      S.ackedId = acked
      assignColors()
      renderPlayers()
    }

    // pj.wait : ce que le relais vient de dire à ce téléphone. Sans wait (relais d'avant la v1.5), un arrivant en pleine
    // manche attend quand même : la manche garde ses joueurs.
    function noteWait(rpid, wait, fresh) {
      if (!S.party) return
      const wants = typeof wait === 'boolean' ? wait : Boolean(fresh && !between() && S.meta)
      if (wants && !S.bench.includes(rpid)) S.bench.push(rpid)
      else if (!wants && typeof wait === 'boolean') S.bench = S.bench.filter((pid) => pid !== rpid)
      // §12.3 : le dernier accusé, corrigé des pj.wait reçus depuis, est le banc que tient le relais.
      const last = S.gameSent
      if (!last || typeof wait !== 'boolean') return
      if (wait && !last.bench.includes(rpid)) last.bench.push(rpid)
      else if (!wait) last.bench = last.bench.filter((pid) => pid !== rpid)
    }

    // §12.3 : à la fin de chaque manche, ceux qui viennent d'attendre passent en tête, sans changer leur ordre entre eux :
    // à six sur un jeu à quatre, chacun joue deux manches sur trois.
    function rotateBench(r) {
      if (!S.party || !r || r.rotated) return
      r.rotated = true
      const waited = S.order.filter((pid) => S.bench.includes(pid))
      if (waited.length) S.order = waited.concat(S.order.filter((pid) => !waited.includes(pid)))
    }

    /* ---------- Soirée : « Je suis prêt » (PROTOCOL §15.3, §15.4) ---------- */

    // Identité d'un jeu pour le prêt (§15.2) : slug, titre et disposition ; une fiche qui change seule n'y entre pas.
    const gameId = (g) => (g ? [g.slug, g.title, g.controls].join('\n') : '')

    // Le relais ne redit un prêt qu'au changement ; l'hôte le garde pour un téléphone présent hors banc.
    // NOTE 2026-11 : hors salon et podium, un rdy ne peut venir que d'avant le décompte (le relais n'en accepte plus
    // ensuite) : setPhase vient de vider l'ensemble, ce prêt-là est déjà consommé. Il prouve seulement une page neuve.
    function onPhoneReady(rpid, on) {
      if (!Number.isInteger(rpid) || !S.party || !byRpid(rpid)) return
      S.told.add(rpid)
      if (!between()) return
      if (on && !S.bench.includes(rpid)) S.ready.add(rpid)
      else S.ready.delete(rpid)
      renderPlayers()
    }

    // Règle 3 du §15.3, appliquée ici sans attendre de message : un téléphone parti ou passé au banc n'est plus prêt.
    // Le passage en countdown et le changement de jeu vident tout l'ensemble (setPhase, onReady).
    function pruneReady() {
      for (const pid of S.ready) if (!byRpid(pid) || S.bench.includes(pid)) S.ready.delete(pid)
    }

    // Téléphones de la manche qui vient : hors banc, présents ou en reconnexion ; robots et siège local à part.
    const roundPhones = () => S.roster.filter((p) => p.kind === 'phone' && !p.left && !benched(p))

    function forgetPhone(rpid) {
      S.ready.delete(rpid)
      S.told.delete(rpid)
      // §17.5 : un nouveau venu sur ce pid n'hérite pas de la progression du partant, ni de son compte (§18).
      S.saves.delete(rpid)
      S.owners.delete(rpid)
      S.order = S.order.filter((pid) => pid !== rpid)
      S.bench = S.bench.filter((pid) => pid !== rpid)
      // §18 : ni son rang d'arrivée (le chef se réélit au rendu suivant, electChef) ni sa réponse à la mise.
      S.arrivals = S.arrivals.filter((pid) => pid !== rpid)
      S.follow.delete(rpid)
      if (S.direct) S.direct.drop(rpid)
    }

    /* ---------- Joueurs ---------- */

    const COLORS = () => globalThis.ArcadianKernel.PLAYER_COLORS
    const isCrowd = () => Boolean(S.meta && S.meta.players.teams !== undefined)
    // NOTE 2026-11 : un partant (pl) reste dans la manche, mais son pid ne le désigne plus : le relais peut le rendre à un
    // nouveau venu, qui ne doit hériter ni de sa place, ni de son image privée, ni de sa saisie (preuve-a de verif-soiree).
    const byRpid = (rpid) => S.roster.find((p) => p.kind === 'phone' && p.rpid === rpid && !p.left)
    const inRound = (entry) => Boolean(S.round && S.round.players.some((p) => p.entry === entry))
    const roundId = (entry) => { const p = S.round && S.round.players.find((q) => q.entry === entry); return p ? p.id : -1 }
    // Sièges qui joueraient la manche : le siège local, les robots et les téléphones hors banc (§12.3), partis exclus.
    const seats = () => (isCrowd() ? S.roster.filter((p) => p.kind === 'phone').length : S.roster.filter((p) => !p.left && !benched(p)).length)

    // Le relais colore chaque téléphone d'après son pid ; siège local et robots prennent les couleurs restantes, sans doublon (B5).
    // NOTE 2026-11 : une soirée admet huit téléphones en plus du siège local ; seuls ceux qui joueront prennent une couleur,
    // et le siège local reprend celle d'un téléphone au banc. Rappelé à chaque accusé de banc et au départ d'une manche.
    function assignColors() {
      const colors = COLORS()
      const used = new Set()
      for (const p of S.roster) {
        if (p.kind !== 'phone') continue
        p.color = colors[p.rpid % colors.length]
        if (!p.left && !benched(p)) used.add(p.color)
      }
      for (const p of S.roster) {
        if (p.kind === 'phone') continue
        if (!p.color || used.has(p.color)) p.color = colors.find((c) => !used.has(c)) || colors[0]
        used.add(p.color)
      }
    }

    // NOTE 2026-11 : plus de kick « salle pleine » (§12.3) : au-delà des places du jeu, un téléphone attend au banc et
    // joue la manche suivante ; huit sièges au plus, c'est le relais qui refuse le neuvième (FULL).
    function onPhoneJoin(msg) {
      if (!Number.isInteger(msg.pid)) return
      const name = String(msg.name || 'JOUEUR').slice(0, 12)
      const avatar = typeof msg.avatar === 'string' && AVATAR_ID.test(msg.avatar) ? msg.avatar : null
      // §14.3 : pj précède toute entrée d'une place rendue ; une page rechargée repart de n = 1, le filtre aussi.
      // NOTE 2026-11 : un pj de reprise de l'hôte ou de changement de nom garde le même c ; remettre le filtre à zéro
      // laisserait passer une vieille copie du relais, comptée comme un second appui (preuve-c-reset de verif-latence).
      // Sans c (relais d'avant), chaque pj compte comme une connexion neuve.
      const conn = Number.isInteger(msg.c) ? msg.c : null
      if (S.direct && (conn === null || S.conns.get(msg.pid) !== conn)) S.direct.reset(msg.pid)
      if (conn === null) S.conns.delete(msg.pid)
      else S.conns.set(msg.pid, conn)
      // §15.3 : pj.ready redit un siège prêt (reprise de l'hôte, page rechargée) ; absent, le relais le tient pour faux.
      // Pendant une manche, il ne peut dater que d'avant le décompte (même règle que onPhoneReady).
      if (msg.ready === true && S.party) S.told.add(msg.pid)
      if (msg.ready === true && S.party && between()) S.ready.add(msg.pid)
      else S.ready.delete(msg.pid)
      // §17.5 : pj.save redit la sauvegarde gardée sur le siège (reconnexion de l'hôte), §18 : pj.o son compte opaque ;
      // absents, rien ne change ici.
      if (msg.save !== undefined) onPhoneSave(msg.pid, msg.save, msg.o, true)
      // §18 : le relais ne rend à la manette qui arrive ou revient que le nom de la phase ; renderPlayers redit donc la
      // phase avec data.pre même inchangé (retellPre compare à preSent). NOTE 2026-11 (contre-relecture 9, n°1) : en
      // foule, chaque redite part à toute la salle ; seuls une entrée neuve et le chef la redemandent : une reprise ou
      // un renommage en boucle n'y font plus rien partir.
      const known = byRpid(msg.pid)
      if (!isCrowd() || !known || msg.pid === S.chef) S.preSent = ''
      if (known) {
        known.name = name
        if (known.avatar !== avatar) Object.assign(known, { avatar, avatarFailed: false })
        setPresence(known, true)
        // NOTE 2026-11 (relecture finale, n°1) : téléphone revenu (ou hôte reconnecté) : la sauvegarde de fin ou la mise
        // rendue qu'il n'a pas pu recevoir repart dès maintenant (giveSave).
        resendOwed(known)
        noteWait(msg.pid, msg.wait, false)
        if (between()) pushGame()
        renderPlayers()
        resendScreen(known)
        resendAsk(known)
        return resendTurn()
      }
      // Le pid d'un partant de la manche revient à un autre (ou au même après plus de 20 s) : l'ancienne entrée change de
      // clé pour que le salon les distingue, et l'arrivant passe en fin d'ordre, comme tout nouveau venu.
      const gone = S.roster.filter((p) => p.kind === 'phone' && p.rpid === msg.pid && p.left)
      for (const p of gone) if (p.key === 'r' + msg.pid) p.key = 'g' + (S.goneSeq = (S.goneSeq || 0) + 1)
      if (gone.length) S.order = S.order.filter((pid) => pid !== msg.pid)
      const entry = { key: 'r' + msg.pid, kind: 'phone', rpid: msg.pid, name, avatar, on: true, fresh: true,
        team: Number.isInteger(msg.team) ? msg.team : null }
      S.roster.push(entry)
      if (!S.order.includes(msg.pid)) S.order.push(msg.pid)
      // §18 : un nouveau venu, même sur le pid d'un partant, prend le dernier rang d'arrivée (ordre du chef de partie).
      S.arrivals = S.arrivals.filter((pid) => pid !== msg.pid)
      S.arrivals.push(msg.pid)
      noteWait(msg.pid, msg.wait, true)
      if (between()) {
        if (S.party && S.meta) S.bench = desiredBench()
        trimBots(name)
        pushGame()
      }
      assignColors()
      if (S.view === 'lobby' || S.view === 'party') hostSfx('coin')
      if (S.round && !between() && !isCrowd()) toast(name + ' jouera la prochaine manche.')
      renderPlayers()
      // En mode foule, un nouveau venu rejoint son équipe en pleine manche et voit tout de suite son écran privé.
      resendScreen(entry)
      resendTurn()
    }

    // Le relais ne rend à une manette qui arrive ou revient que le nom de la phase (PROTOCOL §4) : sans cette
    // annonce, elle ignorerait à qui est le tour jusqu'au tour suivant.
    function resendTurn() {
      if (turnData()) announcePhase()
    }

    function setPresence(entry, on) {
      if (entry.on === on) return
      entry.on = on
      const id = roundId(entry)
      if (id < 0 || isCrowd()) return
      // NOTE 2026-11 : au retour, le relais ne redit aucune entrée ; un appui tenu au moment de la coupure ne doit pas
      // reprendre avec conn (preuve-b-fantome de verif-latence). Même règle que onLinkClose.
      if (!on) post('input', { pid: id, s: [0, 0, 0] })
      post('conn', { pid: id, on })
    }

    function onPhonePresence(rpid, on) {
      const entry = byRpid(rpid)
      if (!entry) return
      setPresence(entry, on)
      renderPlayers()
    }

    // Pendant une manche, un partant reste dans a.players (SPEC §4) : il n'est retiré qu'au retour au salon.
    // §12.2 : le relais ne promeut personne au départ d'un joueur ; hors manche, c'est l'hôte qui redit game.
    function onPhoneLeave(rpid) {
      const entry = byRpid(rpid)
      if (S.direct) S.direct.drop(rpid)
      // §15.3, règle 3 : le départ du siège remet son prêt à faux ; un nouveau venu sur ce pid repart sans état.
      S.ready.delete(rpid)
      S.told.delete(rpid)
      // §17.5 : même en pleine manche, la sauvegarde du partant ne doit pas passer à qui reprendra ce pid, son compte non
      // plus (§18).
      S.saves.delete(rpid)
      S.owners.delete(rpid)
      // §16.5 : le départ du siège efface sa ligne du classement de la soirée ; un nouveau venu sur ce pid part de 0.
      forgetSoiree('r' + rpid)
      if (!entry) return
      setPresence(entry, false)
      if (inRound(entry)) entry.left = true
      else { S.roster.splice(S.roster.indexOf(entry), 1); forgetPhone(rpid) }
      if (between()) pushGame()
      renderPlayers()
    }

    // §14.3 : chaque in du relais passe d'abord par le filtre du lien direct (doublon d'une copie déjà venue par le
    // canal, ou retard : jeté) ; sans lien direct, tout s'applique comme avant.
    function onRelayInput(rpid, s, n) {
      if (S.direct && S.direct.input(rpid, s, n) === false) return
      onPhoneInput(rpid, s)
    }

    function onPhoneInput(rpid, s) {
      const entry = byRpid(rpid)
      if (!entry || !Array.isArray(s)) return
      // Une entrée prouve la présence, même si l'annonce de retour s'est perdue pendant une coupure.
      if (!entry.on) { setPresence(entry, true); renderPlayers() }
      const id = roundId(entry)
      if (id >= 0 && !isCrowd()) post('input', { pid: id, s })
      else if (S.view === 'lobby' && (s[0] || s[1] || s[2])) pulse(entry)
    }

    function onCrowdInput(teams) {
      if (!Array.isArray(teams) || !isCrowd()) return
      teams.forEach((t, i) => {
        if (!t || !S.round || i >= S.round.players.length) return
        post('input', { pid: i, s: { x: Number(t.x) || 0, y: Number(t.y) || 0, a: Number(t.a) || 0, b: Number(t.b) || 0, c: Number(t.c) || 0, d: Number(t.d) || 0 } })
      })
    }

    function dropPhones() {
      for (const entry of S.roster.filter((p) => p.kind === 'phone')) {
        setPresence(entry, false)
        if (inRound(entry)) entry.left = true
        else { S.roster.splice(S.roster.indexOf(entry), 1); forgetPhone(entry.rpid) }
      }
      renderPlayers()
    }

    // Siège local (PROTOCOL §9.4) : le propriétaire du téléphone qui héberge joue dessus. Il passe en tête de liste,
    // pour garder la même place d'une manche à l'autre quoi que fassent les téléphones. NOTE 2026-11 : dans une soirée,
    // il prend une place de téléphone (game.max baisse de 1, §12.1) ; le dernier arrivé attend au banc s'il le faut.
    function addLocalSeat(silent) {
      if (!S.solo || isCrowd() || hasLocal()) return
      if (S.round && !between()) return silent || toast('Tu joueras à la prochaine manche.', 'warn')
      S.roster.unshift({ key: 'local', kind: 'local', name: LOCAL_NAME, on: true, fresh: true })
      if (S.meta) {
        S.sentGame = relayGame()
        trimBots(LOCAL_NAME)
        pushGame()
      }
      assignColors()
      renderPlayers()
    }

    function addBot(silent) {
      if (!S.meta.hasBot || isCrowd()) return
      if (seats() >= S.meta.players.max) return silent || toast('La salle est pleine.', 'warn')
      S.botSeq++
      S.roster.push({ key: 'b' + S.botSeq, kind: 'bot', name: 'ROBOT ' + S.botSeq, on: true, fresh: true, level: BOT_LEVEL.initial })
      assignColors()
      renderPlayers()
    }

    function removeEntry(entry) {
      if (S.round) return
      if (entry.kind === 'phone') {
        send({ t: 'kick', pid: entry.rpid })
        forgetPhone(entry.rpid)
      }
      // NOTE 2026-11 : « × » sur un robot d'appoint vaut « Sans robot » : retiré seul, il revenait au départ suivant,
      // au niveau 3. Tous les robots d'appoint partent et le bouton de la ligne propose de compléter à nouveau.
      if (entry.fill) {
        S.fill = false
        fillBots()
      } else S.roster.splice(S.roster.indexOf(entry), 1)
      if (!S.roster.some((p) => p.kind === 'bot')) S.botSeq = 0
      // Le siège local rendu libère une place de téléphone : le relais apprend le nouveau game.max.
      if (entry.kind === 'local' && S.meta) S.sentGame = relayGame()
      pushGame()
      assignColors()
      renderPlayers()
    }

    /* ---------- Robots qui complètent (PROTOCOL §17.9, décision du propriétaire du 2026-11-28) ---------- */

    const fillCount = () => S.roster.filter((p) => p.fill).length

    // Effectif du salon sans les robots d'appoint (t), effectif juste visé (f) et robots qui manquent (k). Null quand le
    // mode choisi ne déclare rien, que le jeu n'a pas de robot, en foule, ou hors de la vue du jeu.
    function fairPlan() {
      if (!S.meta || S.view === 'party' || isCrowd() || !S.meta.hasBot || !Array.isArray(S.meta.players.fair)) return null
      const fair = S.meta.players.fair
      const t = seats() - fillCount()
      const f = fair.find((n) => n >= t)
      const k = t >= 1 && f !== undefined && f <= S.meta.players.max ? f - t : 0
      return { fair, t, f, k }
    }

    // Places de la prochaine manche : les robots d'appoint en place partent au départ, ceux du plan arrivent.
    function nextSeats() {
      const plan = S.fill ? fairPlan() : null
      return seats() - fillCount() + (plan ? plan.k : 0)
    }

    // Au départ : les robots d'appoint du départ précédent s'en vont, puis l'effectif est recompté. Ceux qui servent
    // encore reprennent leur place (nom, niveau réglé), les autres arrivent au niveau 3, comme « + Robot ».
    function fillBots() {
      const gone = S.roster.filter((p) => p.fill)
      S.roster = S.roster.filter((p) => !p.fill)
      const plan = S.fill ? fairPlan() : null
      for (let i = 0; plan && i < plan.k; i++) {
        if (gone[i]) { S.roster.push(gone[i]); continue }
        S.botSeq++
        S.roster.push({ key: 'b' + S.botSeq, kind: 'bot', name: 'ROBOT ' + S.botSeq, on: true, fresh: true, level: BOT_LEVEL.initial, fill: true })
      }
      if (!S.roster.some((p) => p.kind === 'bot')) S.botSeq = 0
    }

    // NOTE 2026-11 : hors manche, la liste ne garde que les robots d'appoint dont le plan veut encore. Sans cela, le
    // salon montrait « 3 / 8 » quand un téléphone arrivait, après « + Robot » ou dans un mode sans fair, et le départ
    // les retirait sans prévenir. Ceux qui servent gardent place et niveau (les premiers, comme dans fillBots). Rend
    // vrai s'il en a retiré ; t ne comptant jamais les robots d'appoint, l'appel depuis renderPlayers ne boucle pas.
    function dropExtraFill() {
      if (!between()) return false
      const fills = S.roster.filter((p) => p.fill)
      const plan = S.fill ? fairPlan() : null
      const gone = new Set(fills.slice(plan ? plan.k : 0))
      if (!gone.size) return false
      S.roster = S.roster.filter((p) => !gone.has(p))
      if (!S.roster.some((p) => p.kind === 'bot')) S.botSeq = 0
      return true
    }

    function toggleFill() {
      if (!between()) return
      S.fill = !S.fill
      // Sans robot : ceux du départ précédent s'en vont tout de suite, pour que la liste dise ce qui va se jouer.
      if (!S.fill) fillBots()
      assignColors()
      renderPlayers()
      ui.fairToggle.focus()
    }

    function renderFair() {
      const plan = fairPlan()
      ui.fair.classList.toggle('hidden', !plan)
      if (!plan) return
      const filling = S.fill && plan.k > 0
      ui.fairText.textContent = filling
        ? 'Départs égaux à ' + plural(plan.f, 'joueur', 'joueurs') + ' : ' + plan.k + (plan.k > 1 ? ' robots complètent' : ' robot complète') + ' la partie'
        : 'Départs égaux à ' + fairList(plan.fair)
      ui.fairToggle.classList.toggle('hidden', plan.k === 0)
      ui.fairToggle.textContent = S.fill ? 'Sans robot' : 'Compléter par des robots'
      ui.fairToggle.disabled = !between()
    }

    /* ---------- Salon ---------- */

    // Photo du profil (PROTOCOL §10.6) quand le relais en donne une, sinon le personnage du SDK à la couleur du joueur.
    // Une photo introuvable (404, API endormie) n'est plus redemandée : le personnage la remplace pour de bon.
    // v1.8 (§18.5) : dans un jeu thémé, le jeton du joueur (token) remplace le personnage et le robot pixel d'Arcadian ;
    // la photo du profil, qui est celle du joueur, reste. name : pseudo à défaut de l'entrée (équipes au podium).
    function portrait(entry, color, name) {
      const bot = Boolean(entry && entry.kind === 'bot')
      // Avant le meta, le thème de la fiche d'attente (gameTheme) : ni personnage ni robot pixel dans un salon thémé.
      const mark = () => (themed() ? token(color, name || (entry && entry.name), bot, gameTheme()) : sprite(bot ? ROBOT : AVATAR, color))
      if (!entry || !entry.avatar || entry.avatarFailed || !api || typeof api.url !== 'function') return mark()
      const img = el('img', {
        class: 'host-avatar host-avatar--photo', src: api.url('/avatars/' + encodeURIComponent(entry.avatar)),
        alt: '', width: 128, height: 128, decoding: 'async', referrerpolicy: 'no-referrer',
        onerror: () => { entry.avatarFailed = true; img.replaceWith(mark()) },
      })
      return img
    }

    // §17.4 : un appui fait tourner le niveau du robot de 1 à 5, puis revient à 1 ; il vaut pour la prochaine manche.
    function cycleLevel(entry) {
      if (entry.kind !== 'bot' || !between()) return
      const level = clampInt(entry.level || BOT_LEVEL.initial, BOT_LEVEL.min, BOT_LEVEL.max)
      entry.level = level >= BOT_LEVEL.max ? BOT_LEVEL.min : level + 1
      renderPlayers()
      const again = ui.players.querySelector('[data-key="' + entry.key + '"] .host-player__level')
      if (again) again.focus()
    }

    // Pastille du niveau : le chiffre en clair et cinq crans, lisibles de loin ; « ROBOT 2 · niveau 4 » à l'écoute.
    function levelPill(entry) {
      if (entry.kind !== 'bot') return null
      const level = clampInt(entry.level || BOT_LEVEL.initial, BOT_LEVEL.min, BOT_LEVEL.max)
      const pips = el('span', { class: 'host-player__pips', 'aria-hidden': 'true' },
        Array.from({ length: BOT_LEVEL.max }, (_, i) => el('i', i < level ? 'is-on' : null)))
      return el('button', {
        class: 'host-player__level', type: 'button', 'data-level': level, title: 'Changer le niveau du robot',
        'aria-label': entry.name + ' · niveau ' + level + ' sur ' + BOT_LEVEL.max + ', appuie pour changer',
        disabled: !between(), onclick: () => cycleLevel(entry),
      }, el('span', 'host-player__level-text', 'Niveau ' + level), pips)
    }

    // §12.3 : un joueur en attente se montre comme les autres (pseudo, couleur, photo), avec la mention de son tour.
    function playerCard(entry) {
      const kind = entry.kind === 'phone' ? (entry.on ? 'Téléphone' : 'Reconnexion…') : entry.kind === 'local' ? 'Sur cet écran' : 'Robot'
      const wait = benched(entry)
      // Un téléphone de la soirée en sort pour de bon (sa place ferme, son jeton ne vaut plus) : confirmé dans sa carte.
      const asks = entry.kind === 'phone' && S.party
      const label = asks ? 'Retirer ' + entry.name + ' de la soirée' : 'Retirer ' + entry.name
      const confirm = asks && S.removing === entry.key
        ? el('div', { class: 'host-player__confirm', role: 'group', 'aria-label': label },
          el('span', 'host-player__confirm-text', 'Retirer de la soirée ?'),
          button('Retirer', 'btn--sm btn--primary host-player__yes', () => { S.removing = null; removeEntry(entry) }),
          button('Annuler', 'btn--sm', () => { S.removing = null; renderPlayers() }))
        : null
      const ask = () => {
        S.removing = entry.key
        renderPlayers()
        const yes = ui.players.querySelector('.host-player__yes')
        if (yes) yes.focus()
      }
      const li = el('li', { class: 'host-player host-player--' + entry.kind + (entry.on ? '' : ' is-off') + (entry.fresh ? ' is-new' : '') + (wait ? ' is-wait' : '') + (confirm ? ' is-asking' : ''), 'data-key': entry.key },
        portrait(entry, entry.color),
        el('span', 'host-player__name', entry.name),
        // §18 (v1.8) : couronne du chef de partie, aussi sur son téléphone (data.pre.chef).
        entry.kind === 'phone' && entry.rpid === S.chef ? el('span', { class: 'host-player__chef', text: '♛', title: 'Chef de partie', 'aria-label': 'Chef de partie' }) : null,
        el('span', 'host-player__kind', kind),
        entry.kind === 'phone' ? linkTag(entry) : null,
        levelPill(entry),
        // NOTE 2026-11 : hors manche, le banc est celui de la manche qui vient ; pendant une manche, celui qui regarde joue la suivante.
        wait ? el('span', 'host-player__next', between() ? 'Attend cette manche, joue la suivante' : 'Joue la prochaine manche') : null,
        readyTag(entry, wait),
        confirm,
        el('button', { class: 'host-player__remove', type: 'button', text: '×', title: label, 'aria-label': label, onclick: () => (asks ? ask() : removeEntry(entry)) }))
      li.style.setProperty('--player', entry.color)
      return li
    }

    // §15.4 : « Prêt » (coche verte) ou « Découvre la manette » (atténué) pour un téléphone de la manche qui vient,
    // dans le salon d'un jeu choisi. Un téléphone qui n'a jamais parlé de prêt (page d'avant la v1.6) n'a pas d'état.
    function readyTag(entry, wait) {
      if (entry.kind !== 'phone' || wait || entry.left || !S.party || !S.meta || S.view === 'party' || !between()) return null
      if (S.ready.has(entry.rpid)) return el('span', { class: 'host-player__ready is-ready', text: 'Prêt' })
      return S.told.has(entry.rpid) ? el('span', { class: 'host-player__ready', text: 'Découvre la manette' }) : null
    }

    function renderTeams() {
      const colors = COLORS()
      const phones = S.roster.filter((p) => p.kind === 'phone')
      for (let i = 0; i < S.meta.players.teams; i++) {
        const members = phones.filter((p) => p.team === i)
        const li = el('li', 'host-team',
          themed() ? token(colors[i], TEAM_NAMES[i], false, gameTheme()) : sprite(AVATAR, colors[i]),
          el('span', 'host-player__name', TEAM_NAMES[i]),
          el('span', 'host-team__count', plural(members.length, 'joueur', 'joueurs')),
          el('span', 'host-team__recent', members.slice(-3).map((p) => p.name).join(', ')))
        li.style.setProperty('--player', colors[i])
        ui.players.append(li)
      }
      ui.count.textContent = plural(phones.length, 'joueur', 'joueurs')
    }

    // Les joueurs de la manche d'abord, dans l'ordre du salon (leur rang y est leur id de manche), puis ceux qui
    // attendent. Sans jeu choisi (§12.3), la soirée montre seulement qui est connecté.
    function renderPlayers() {
      pruneReady()
      // §18 (v1.8) : chaque changement de la liste peut changer le chef, le plafond de la mise et ce que l'étape montre ;
      // la phase repart vers les téléphones si data.pre a changé (retellPre).
      electChef()
      renderPre()
      retellPre()
      // Soirée gardée : chaque changement de la liste va au bandeau du site ; le QR se cache après l'accueil.
      keepSoiree()
      renderJoinMode()
      ui.players.textContent = ''
      const local = hasLocal()
      ui.addLocal.classList.toggle('hidden', !S.solo || isCrowd() || local)
      // La grille montre qui est connecté, sans les places ni les robots du jeu que l'on s'apprête peut-être à quitter.
      if (!S.meta || S.view === 'party') {
        for (const entry of S.roster.filter((p) => p.kind !== 'bot')) ui.players.append(playerCard(entry))
        if (!S.roster.length) ui.players.append(el('li', 'host-player host-player--empty', el('span', 'host-player__wait', 'En attente des téléphones…')))
        ui.count.textContent = S.roster.length + ' / ' + PARTY_SEATS
        for (const entry of S.roster) entry.fresh = false
        ui.addLocal.disabled = false
        ui.addBot.classList.add('hidden')
        ui.fair.classList.add('hidden')
        return
      }
      if (isCrowd()) renderTeams()
      else {
        // §17.9 : la liste dit ce qui va se jouer ; les couleurs se recomptent si un robot d'appoint est parti.
        if (dropExtraFill()) assignColors()
        const max = S.meta.players.max
        const playing = S.roster.filter((p) => !benched(p))
        for (const entry of playing) ui.players.append(playerCard(entry))
        for (let i = playing.length; i < max; i++) ui.players.append(el('li', 'host-player host-player--empty', el('span', 'host-player__wait', 'En attente…')))
        for (const entry of S.roster.filter((p) => benched(p))) ui.players.append(playerCard(entry))
        ui.count.textContent = playing.length + ' / ' + max
      }
      for (const entry of S.roster) entry.fresh = false
      const full = seats() >= S.meta.players.max
      // « Jouer sur ce téléphone » : un téléphone qui héberge, et tant que son propriétaire n'a pas déjà sa place ; dans
      // une soirée, il passe devant un téléphone, qui attend alors la manche suivante.
      ui.addLocal.disabled = !S.party && full && !S.roster.some((p) => p.kind === 'bot')
      ui.addBot.classList.toggle('hidden', !S.meta.hasBot || isCrowd())
      ui.addBot.disabled = full
      renderFair()
      renderStart()
    }

    function pulse(entry) {
      const now = performance.now()
      if (entry.pulseAt && now - entry.pulseAt < 200) return
      entry.pulseAt = now
      const node = ui.players.querySelector('[data-key="' + entry.key + '"]')
      if (!node) return
      node.classList.remove('is-pulse')
      void node.offsetWidth
      node.classList.add('is-pulse')
    }

    /* ---------- Départ automatique (PROTOCOL §15.4, décision du propriétaire du 2026-11-14) ---------- */

    // Au moins un téléphone dans la manche, et tous prêts. Les robots ne sont jamais attendus ; le siège local compte
    // comme prêt (le salon lui montre déjà la fiche) ; un téléphone d'avant la v1.6 ne dit jamais rdy et retient le départ.
    // NOTE 2026-11 : un téléphone prêt mais en « Reconnexion… » ne compte plus : la manche partait sans lui.
    const allReady = () => { const phones = roundPhones(); return phones.length > 0 && phones.every((p) => p.on && S.ready.has(p.rpid)) }
    const readySig = () => gameId(S.sentGame) + '|' + [...S.ready].sort((a, b) => a - b).join(',')

    // NOTE 2026-11 : relais perdu, la manche partait sur l'écran sans qu'aucun téléphone reçoive countdown : il faut le
    // lien (onLinkClose redessine le salon, ce qui arrête le départ en cours).
    // §18 (v1.8) : seulement à la dernière étape de l'avant-partie ; avant, des prêts ne sautent ni le mode ni les mises.
    const autoWanted = () => S.autoOn && S.autoHeld === null && S.party && S.linkUp && !source.preview && S.view === 'lobby'
      && S.step === 'pret' && !S.round && S.frameState === 'ready' && Boolean(S.meta) && nextSeats() >= S.meta.players.min && allReady()

    // Appelée à chaque rendu du salon. Annulé, le départ attend que l'ensemble des prêts change (S.autoHeld).
    function autoCheck() {
      if (S.autoHeld !== null && S.autoHeld !== readySig()) S.autoHeld = null
      if (!autoWanted()) return stopAuto()
      if (S.autoTimer) return
      S.autoLeft = AUTO_START_S
      S.autoSince = performance.now()
      ui.auto.classList.remove('hidden', 'is-on')
      void ui.auto.offsetWidth
      ui.auto.classList.add('is-on')
      autoTick()
    }

    function autoTick() {
      // Dernière vérification au moment de partir : une coupure peut ne pas avoir encore redessiné le salon.
      if (S.autoLeft <= 0) { stopAuto(); return autoWanted() ? startRound() : renderStart() }
      ui.autoCount.textContent = 'Départ dans ' + S.autoLeft + ' s'
      S.autoLeft--
      S.autoTimer = later(autoTick, 1000)
    }

    function stopAuto() {
      cancel(S.autoTimer)
      S.autoTimer = 0
      if (ui.auto) ui.auto.classList.add('hidden')
    }

    // Clic, Échap ou « Attendre » : la manche ne part pas seule pour ces prêts-là ; « Démarrer » reste libre.
    function holdAuto() {
      if (!S.autoTimer) return
      S.autoHeld = readySig()
      stopAuto()
      renderStart()
    }

    function setAutoOn(on) {
      S.autoOn = Boolean(on)
      store.set('autostart', S.autoOn)
      S.autoHeld = null
      renderStart()
    }

    function renderStart() {
      ui.change.classList.toggle('hidden', !canSwitch())
      if (!S.meta) {
        // Salon ouvert avant le cadre prêt : seul le départ l'attend, la ligne le dit (plus de vue de chargement).
        ui.start.disabled = true
        ui.startHint.textContent = S.view === 'lobby' && S.sources ? 'Préparation du jeu…' : S.view === 'lobby' ? LOADING_TEXT : ''
        ui.autoOpt.classList.add('hidden')
        return stopAuto()
      }
      // §17.2 : le mode ne change qu'entre deux manches, jeu chargé ; les boutons restent en place (focus gardé).
      const locked = !between() || S.frameState !== 'ready'
      for (const b of ui.variants.children) b.disabled = locked && b.getAttribute('aria-checked') !== 'true'
      const min = S.meta.players.min
      // §17.9 : les robots d'appoint à venir comptent ; ceux du départ précédent, qui partiront, non.
      const missing = Math.max(0, min - nextSeats())
      ui.start.disabled = S.frameState !== 'ready' || Boolean(S.round) || missing > 0
      // §15.4 : « Démarrer » n'attend personne ; la ligne dit seulement où en sont les téléphones de la manche.
      const phones = roundPhones()
      const told = readyKnown() && phones.length > 0
      const done = phones.filter((p) => S.ready.has(p.rpid)).length
      // §18 (v1.8) : avant la dernière étape, la ligne dit qui décide.
      const steering = !source.preview && S.step !== 'pret'
      ui.startHint.textContent = S.frameState !== 'ready' ? 'Préparation du jeu…'
        : steering && S.step === 'accueil' ? 'Scannez le QR code ; quand tout le monde est là, « C’est parti ».'
          : steering ? (S.chef !== null ? 'Le chef de partie choisit sur son téléphone, ou ici.' : 'Choisis ici : le premier téléphone arrivé pourra aussi choisir.')
            : missing > 0 ? 'Encore ' + plural(missing, 'joueur', 'joueurs') + ' pour commencer' + (S.meta.hasBot && !isCrowd() ? ', ou ajoute un robot.' : '.')
              : told ? plural(done, 'prêt', 'prêts') + ' sur ' + phones.length + '. Entrée pour démarrer sans attendre.'
                : 'Tout le monde est là ? Entrée pour démarrer.'
      ui.autoOpt.classList.toggle('hidden', !S.party || isCrowd() || Boolean(source.preview) || !readyKnown() || S.step !== 'pret')
      ui.autoBox.checked = S.autoOn
      autoCheck()
    }

    // Le prêt n'existe que si la chaîne est neuve (§15.6) : le relais a gardé la fiche, ou un téléphone en a parlé.
    const readyKnown = () => Boolean(S.party && ((S.gameSent && S.gameSent.game && S.gameSent.game.info) || S.told.size > 0))

    // §17.6 : un match se borne dans son entier, une manche courte seule ; le reste garde le libellé d'avant.
    function durationLabel(sec, format) {
      const m = Math.floor(sec / 60), s = Math.round(sec % 60)
      const time = m ? m + ' min' + (s ? ' ' + s + ' s' : '') : s + ' s'
      return format === 'match' ? 'Match de ' + time + ' au plus' : 'Manche de ' + time
    }

    function renderGame() {
      const m = S.meta
      ui.title.textContent = m.title
      ui.tagline.textContent = m.tagline
      ui.facts.textContent = ''
      ui.facts.append(el('span', 'tag tag--cyan', playersText(m.players)), el('span', 'tag', CONTROL_LABELS[m.controls] || m.controls), el('span', 'tag', durationLabel(m.duration, m.format)))
      // Le rythme se lit avant la manche : un jeu au tour par tour ne se joue pas comme une arène.
      const secs = turnLength(m)
      const timed = m.mode !== 'realtime' && secs ? ', ' + secs + ' s par tour' : ''
      ui.facts.append(el('span', { class: 'tag' + (m.mode === 'realtime' ? '' : ' tag--green'), 'data-mode': m.mode, text: MODE_LABELS[m.mode] + timed }))
      const format = formatCaption(m.format, m.stages, m.rounds)
      if (format) ui.facts.append(el('span', { class: 'tag', 'data-format': m.format, text: format }))
      // §17.2 : « 3 modes », comme sur la carte du catalogue ; le choix lui-même est juste dessous.
      const modes = S.baseMeta ? S.baseMeta.variants.length : 0
      if (modes >= 2) ui.facts.append(el('span', 'tag', modes + ' modes'))
      if (source.kind === 'draft') ui.facts.append(el('span', 'tag tag--pink', 'Brouillon'))
      if (S.event) {
        ui.eyebrow.textContent = 'Événement'
        ui.eventTag.textContent = S.event.title || 'Événement'
        ui.eventTag.classList.remove('hidden')
      }
      document.title = m.title + ' — Arcadian'
      renderVariants()
      renderHowto()
      // §18 (v1.8) : fiche, modes et réglages ne se montrent qu'à leur étape.
      renderPre()
    }

    const HOWTO_ZONES = { dpad: 'Croix', stick: 'Joystick', lr: 'Gauche / droite' }

    // §15.4 : la vraie disposition, dessinée inerte (preview) avec ses légendes ; le texte du jeu n'entre que par
    // textContent (el), jamais en HTML. Sans howto (noyau d'avant la v1.6), le bloc reste caché.
    function renderHowto() {
      const m = S.meta
      const h = m && m.howto
      if (S.howtoPad) { try { S.howtoPad.destroy() } catch { /* déjà démonté */ } }
      S.howtoPad = null
      for (const node of [ui.howtoAim, ui.howtoPad, ui.howtoKeys, ui.howtoTips]) node.textContent = ''
      ui.howto.classList.toggle('hidden', !h)
      if (!h) return
      ui.howtoAim.append(el('strong', null, 'Le but : '), h.aim)
      const pad = globalThis.ArcadianPad
      if (pad && typeof pad.mount === 'function' && pad.LAYOUTS && pad.LAYOUTS[m.controls]) {
        try { S.howtoPad = pad.mount(ui.howtoPad, m.controls, () => {}, { labels: h.pad, preview: true }) } catch { S.howtoPad = null }
      }
      ui.howtoPad.classList.toggle('hidden', !S.howtoPad)
      // pad.js d'avant la v1.6, ou absent : les légendes s'écrivent alors en clair sous la disposition.
      if (!ui.howtoPad.querySelector('.pad-legend')) {
        for (const [key, label] of Object.entries(h.pad)) if (label) ui.howtoKeys.append(el('li', null, (HOWTO_ZONES[key] || key.toUpperCase()) + ' : ' + label))
      }
      const notes = h.tips.slice()
      // Écrire est le geste le plus inattendu : il passe avant l'écran secret.
      if (typingHint()) notes.push(PHONE_CAPTIONS.text)
      if (m.phoneScreen) notes.push(PHONE_CAPTIONS.secret)
      if (h.auto) notes.push('Le jeu te dira à quoi servent les boutons')
      for (const tip of notes) ui.howtoTips.append(el('li', null, tip))
    }

    function renderJoin() {
      if (!S.room) return
      let svg = ''
      try { svg = globalThis.ArcadianQR.toSVG(joinUrl(S.room.code), { margin: 4 }) } catch { svg = '' }
      ui.qr.classList.toggle('is-off', !svg)
      ui.qr.innerHTML = svg
      ui.miniQr.innerHTML = svg
      ui.code.textContent = S.room.code
      ui.miniCode.textContent = S.room.code
      ui.address.textContent = shortAddress()
      const local = unreachableFromPhones()
      ui.joinNote.textContent = local ? 'Cet écran est ouvert sur « localhost » : les téléphones ne le joignent pas. Ouvre la page avec l’adresse IP de l’ordinateur sur le réseau local.' : ''
      ui.joinNote.classList.remove('host-join__note--wait')
      ui.joinNote.classList.toggle('hidden', !local)
      renderJoinMode()
    }

    // Décision du propriétaire (2026-11-14) : le grand QR à l'ouverture et tant qu'aucun téléphone n'est là, ensuite une
    // pastille discrète (petit QR et code) dans un coin, partout, le même code toute la soirée. Le téléphone qui héberge
    // garde la grande carte (aucun coin libre) ; sur lui, la pastille « Manette » de la manche reste celle de l'aperçu.
    // NOTE 2026-11 (v1.8, décision du propriétaire du 2026-11-29) : dans le salon d'un jeu, le grand QR reste toute
    // l'étape d'accueil, arrivées comprises, puis se cache ; le bouton « QR code » du haut le rouvre en pastille agrandie
    // (qrOpen), un clic sur elle ou sur le bouton la referme. Sur la grille, la règle d'avant (grand QR sans téléphone).
    function renderJoinMode() {
      const phones = S.roster.some((p) => p.kind === 'phone' && !p.left)
      // NOTE 2026-11 : le salon du premier jeu s'ouvre avant le cadre prêt (S.meta nul) et c'est déjà l'accueil : le
      // grand QR y reste aux arrivées ; un jeu changé en soirée (S.switching) garde la règle de la grille.
      const welcome = S.view === 'party' ? !phones : !S.meta ? !S.switching || !phones : S.step === 'accueil'
      const badge = Boolean(S.room) && !welcome && !source.preview
      root.dataset.join = badge ? 'badge' : 'big'
      if (!badge) S.qrOpen = false
      ui.join.classList.toggle('is-open', badge && S.qrOpen)
      ui.join.classList.toggle('hidden', badge && !S.qrOpen)
      ui.qrTool.classList.toggle('hidden', !badge || (S.view !== 'lobby' && S.view !== 'party'))
      ui.qrTool.setAttribute('aria-pressed', String(badge && S.qrOpen))
      ui.qrTool.textContent = badge && S.qrOpen ? 'Cacher le QR code' : 'QR code'
      if (badge) ui.join.title = 'Un clic referme le QR code'
      else ui.join.removeAttribute('title')
      ui.mini.classList.toggle('hidden', !S.room || (S.solo && !source.preview))
      ui.endParty.classList.toggle('hidden', !S.keep || S.endAsk)
      ui.endAsk.classList.toggle('hidden', !S.keep || !S.endAsk)
    }

    function showLobby() {
      setView('lobby')
      setPhase('lobby')
      setLocked(false)
      renderPlayers()
    }

    /* ---------- Soirée : grille du catalogue et changement de jeu (PROTOCOL §12.3) ---------- */

    // Sans jeu dans l'adresse, la salle s'ouvre d'abord (QR et code tout de suite) ; la grille se remplit ensuite.
    function openParty() {
      setPhase('lobby')
      showGrid()
      openRelay()
      loadPlatform().catch(() => { /* relu au choix d'un jeu */ })
    }

    // Depuis le salon ou le podium : rien ne change pour les téléphones tant que le nouveau jeu n'est pas prêt, et
    // depuis le podium, ils gardent leur écran de fin (pas de game null, pas de phase lobby).
    function openGrid() {
      if (!canSwitch() || S.switching) return
      if (S.round) {
        if (S.round.phase !== 'over') post('stop')
        endRound()
      }
      showGrid()
    }

    function showGrid() {
      setView('party')
      renderPlayers()
      // Pseudos et couleurs ont pu changer depuis la dernière manche (§16.5 : ils suivent le siège).
      renderSoiree()
      ui.pickBack.classList.toggle('hidden', !(S.meta && S.frameState === 'ready'))
      if (S.gridState === 'none' || S.gridState === 'error') loadGrid()
      else renderGrid()
    }

    // Retour au salon du jeu en place, sans rien changer à la salle.
    function closeGrid() {
      if (S.meta && S.frameState === 'ready') showLobby()
    }

    function loadGrid() {
      S.gridState = 'loading'
      renderGrid()
      api.get('/games')
        .then((res) => {
          const list = res && Array.isArray(res.games) ? res.games : []
          // §12.1 : pas de jeu foule dans une soirée ; ils s'ouvrent par play.html?g=, dans une salle liée à leur jeu.
          S.grid = list.filter((c) => validCard(c) && typeof c.slug === 'string' && c.slug && !Number.isInteger(c.players.teams)).slice(0, GRID_MAX)
          S.gridState = 'ready'
        }, () => { S.gridState = 'error' })
        .then(() => { if (!S.destroyed) renderGrid() })
    }

    function renderGrid() {
      ui.grid.textContent = ''
      const state = S.gridState
      ui.gridNote.textContent = state === 'loading' ? 'Chargement des jeux…' : state === 'error' ? 'Le catalogue ne répond pas.'
        : S.grid && !S.grid.length ? 'Aucun jeu disponible pour une soirée.' : ''
      if (state === 'error') ui.gridNote.append(' ', button('Réessayer', 'btn--sm', () => loadGrid()))
      ui.gridNote.classList.toggle('hidden', !ui.gridNote.textContent)
      if (state === 'ready') for (const card of S.grid) ui.grid.append(gameTile(card))
    }

    // Un jeu dont le minimum dépasse l'effectif reste choisissable : c'est son salon qui dit combien il manque (§12.3).
    // Le texte de la fiche n'entre que par textContent ; l'image n'est prise que si son adresse a une forme sûre.
    function gameTile(card) {
      const pl = card.players
      const first = card.media && Array.isArray(card.media.shots) ? card.media.shots[0] : null
      const shot = typeof first === 'string' && SHOT_URL.test(first) ? first : null
      const blank = () => el('span', { class: 'host-tile__shot host-tile__shot--none', 'aria-hidden': 'true', text: card.title.slice(0, 1) })
      const img = shot ? el('img', { class: 'host-tile__shot', src: shot, alt: '', width: 320, height: 180, loading: 'lazy', decoding: 'async',
        referrerpolicy: 'no-referrer', onerror: () => img.replaceWith(blank()) }) : blank()
      const current = Boolean(S.meta && S.card && S.card.slug === card.slug)
      const players = pl.min === pl.max ? plural(pl.min, 'joueur', 'joueurs') : pl.min + ' à ' + pl.max + ' joueurs'
      // §17.2, §17.3 : « 3 modes » et « Match en 3 manches gagnantes », si la fiche du serveur les donne (liste des
      // modes ou leur nombre, manches { wins, max } ou [wins, max]).
      const facts = [players, MODE_LABELS[card.mode] || MODE_LABELS.realtime]
      if (card.format === 'match') facts.push(formatCaption('match', null, cleanRounds(card.rounds)))
      const modes = Array.isArray(card.variants) ? card.variants.length : Number.isInteger(card.variants) ? card.variants : 0
      if (modes >= 2) facts.push(Math.min(modes, VARIANTS_MAX) + ' modes')
      const tile = el('button', { class: 'host-tile' + (current ? ' is-current' : '') + (S.switching === card.slug ? ' is-loading' : ''),
        type: 'button', 'data-slug': card.slug, disabled: Boolean(S.switching), onclick: () => chooseGame(card.slug) },
      img,
      el('span', 'host-tile__title', card.title),
      el('span', 'host-tile__tagline', card.tagline),
      el('span', 'host-tile__facts', facts.join(' · ')))
      return el('li', 'host-grid__item', tile)
    }

    // §12.3 : fiche, code et images d'abord ; un échec laisse tout en place (message, grille), les téléphones ne voient
    // rien changer. Ensuite seulement le bac à sable du nouveau jeu remplace l'ancien ; à ready, onReady envoie game
    // puis la phase lobby.
    async function chooseGame(slug) {
      if (S.switching || !canSwitch()) return
      if (S.round) {
        if (S.round.phase !== 'over') post('stop')
        endRound()
      }
      S.switching = slug
      if (S.view === 'party') renderGrid()
      let got
      try {
        got = await fetchGame({ kind: 'game', slug })
      } catch (err) {
        if (S.destroyed || S.switching !== slug) return
        S.switching = null
        showGrid()
        return toast(switchError(err), 'warn')
      }
      if (S.destroyed || S.switching !== slug) return
      // Les robots appartiennent au jeu que l'on quitte ; téléphones et siège local restent dans la soirée.
      S.roster = S.roster.filter((p) => p.kind !== 'bot')
      S.botSeq = 0
      adopt(got)
      S.meta = null
      // NOTE 2026-11 (l'écran n'attend jamais le serveur) : le salon du nouveau jeu tout de suite, plus la vue « Préparation
      //   du jeu… » ; ni game ni phase lobby avant le cadre prêt : les téléphones gardent l'ancien jeu ou leur écran de fin.
      showPending()
      createFrame()
    }

    // Salon d'un jeu dont le cadre n'est pas encore prêt (load, chooseGame) : QR et arrivées comme à l'accueil.
    function showPending() {
      setView('lobby')
      renderPending()
      renderPlayers()
    }

    // Fiche d'attente : celle de l'index des jeux officiels, ou de l'API ; modes, réglages, mises et « Comment jouer »
    // attendent le meta du noyau (onReady, puis renderGame). Sans fiche encore, « Chargement du jeu… » à la place du titre.
    function renderPending() {
      if (S.meta) return
      const card = validCard(S.card) ? S.card : null
      ui.eyebrow.textContent = S.event ? 'Événement' : 'Salon'
      ui.title.textContent = card ? card.title : LOADING_TEXT
      ui.tagline.textContent = card ? card.tagline : ''
      ui.facts.textContent = ''
      if (card) ui.facts.append(el('span', 'tag tag--cyan', playersText(card.players)), el('span', 'tag', CONTROL_LABELS[card.controls] || card.controls))
      for (const box of [ui.variantBox, ui.optionsBox, ui.howto, ui.betBox]) box.classList.add('hidden')
      // Titre de l'onglet et habillage de la fiche (applyLook) : load arrive ici après adopt, sans repasser par setView.
      applyLook()
      renderPre()
      renderStart()
    }

    function switchError(err) {
      const status = err && err.status
      if (err && err.file) return 'Un fichier de la plateforme est introuvable : recharge la page dans un instant.'
      if (status === 0) return 'Serveur injoignable : ce jeu n’a pas pu être chargé.'
      if (status === 404 && err.fromApi) return 'Ce jeu n’existe pas ou n’est plus publié.'
      return 'Ce jeu n’a pas pu être chargé. Choisis-en un autre ou réessaie.'
    }

    /* ---------- Réglages (SPEC §9) ---------- */

    const PALETTE_LABELS = {
      bg: 'Fond', panel: 'Panneau', white: 'Blanc', gray: 'Gris', black: 'Noir', pink: 'Rose', cyan: 'Cyan',
      green: 'Vert', yellow: 'Jaune', orange: 'Orange', purple: 'Violet', red: 'Rouge', blue: 'Bleu',
    }
    const optionsKey = () => 'opts.' + (source.kind === 'draft' ? 'draft-' + source.id : (S.card && S.card.slug) || source.slug)

    function validOption(o, v) {
      if (o.type === 'range') return Number.isInteger(v) && v >= o.min && v <= o.max
      if (o.type === 'text') return typeof v === 'string' && v.length <= o.max
      if (o.type === 'color') return typeof v === 'string' && globalThis.ArcadianKernel.PALETTE[v] !== undefined
      if (o.type === 'toggle') return typeof v === 'boolean'
      if (o.type === 'choice') return Array.isArray(o.choices) && o.choices.includes(v)
      return false
    }

    // En mode événement, l'organisateur a figé ses réglages : l'écran les montre sans permettre d'y toucher.
    function initOptions() {
      const defs = S.meta.options || {}
      S.frozen = Boolean(S.event)
      const given = S.frozen ? S.event.options || {} : store.get(optionsKey()) || {}
      S.options = {}
      for (const [key, o] of Object.entries(defs)) S.options[key] = validOption(o, given[key]) ? given[key] : o.default
      renderOptions()
    }

    function setOption(key, value) {
      S.options[key] = value
      store.set(optionsKey(), S.options)
      // §18 (v1.8) : les téléphones, celui du chef compris, voient la valeur choisie à l'écran ou par lui.
      retellSoon()
      // §17.6 : l'option qui règle le chrono change la fiche du salon et celle des téléphones. Le curseur envoie un
      // événement par cran : la fiche ne repart qu'une fois le geste posé.
      if (S.meta && key === S.meta.turnOption) {
        cancel(S.optionTimer)
        S.optionTimer = later(retellTurn, TURN_RETELL_MS)
      }
    }

    // Hors manche seulement, comme un changement de mode : le relais refuse game en pleine manche.
    function retellTurn() {
      S.optionTimer = 0
      if (!S.meta || S.switching) return
      renderGame()
      if (!S.party || !between() || S.frameState !== 'ready') return
      S.sentGame = relayGame()
      pushGame(true)
    }

    function renderOptions() {
      const defs = Object.entries(S.meta.options || {})
      // v1.8 : réglage « Style » masqué pour un jeu plat, que le noyau n'habille d'aucun style (styleOf) : il a sa palette
      // et, s'il le déclare, son propre habillage (theme).
      const styles = S.meta.render === 'flat' ? [] : Object.entries(kernelStyles())
      ui.optionsBox.classList.toggle('hidden', defs.length === 0 && styles.length === 0)
      ui.optionsTitle.textContent = S.frozen ? 'Réglages de l’organisateur' : 'Réglages'
      ui.options.textContent = ''
      for (const [key, o] of defs) ui.options.append(S.frozen ? frozenOption(o, S.options[key]) : optionControl(key, o))
      if (styles.length) ui.options.append(styleControl(styles))
    }

    // PROTOCOL §11.2 : l'organisateur habille la partie sans toucher au jeu ; le premier choix garde le style du jeu.
    function styleControl(styles) {
      const id = 'host-opt-style'
      const label = (sid) => (kernelStyles()[sid] && kernelStyles()[sid].label) || sid
      const own = S.meta.style || 'neon'
      const select = el('select', { id, class: 'select', onchange: (e) => { S.style = kernelStyle(e.target.value) } },
        el('option', { value: '', selected: !S.style, text: 'Celui du jeu (' + label(own) + ')' }),
        styles.map(([sid]) => el('option', { value: sid, selected: sid === S.style, text: label(sid) })))
      return el('div', 'host-option host-option--choice host-option--style',
        el('label', { class: 'host-option__label', for: id, text: 'Style' }), select)
    }

    function optionLabel(o, v) {
      if (o.type === 'toggle') return v ? 'Oui' : 'Non'
      if (o.type === 'color') return PALETTE_LABELS[v] || v
      return String(v)
    }

    function frozenOption(o, v) {
      const value = el('span', 'host-option__fixed', optionLabel(o, v))
      if (o.type === 'color') value.style.setProperty('--swatch', globalThis.ArcadianKernel.PALETTE[v])
      return el('div', 'host-option host-option--frozen', el('span', 'host-option__label', o.label), value)
    }

    function radio(name, value, checked, onPick, content, cls) {
      const input = el('input', { class: 'sr-only', type: 'radio', name, value, checked, onchange: onPick })
      return el('label', cls, input, content)
    }

    function optionControl(key, o) {
      const id = 'host-opt-' + key
      const v = S.options[key]
      let control
      if (o.type === 'range') {
        const out = el('output', { class: 'host-option__value', for: id, text: String(v) })
        control = el('div', 'host-option__range',
          el('input', { id, class: 'host-range', type: 'range', min: o.min, max: o.max, step: 1, value: v,
            oninput: (e) => { const n = clampInt(e.target.value, o.min, o.max); out.textContent = String(n); setOption(key, n) } }),
          out)
      } else if (o.type === 'text') {
        control = el('input', { id, class: 'input', type: 'text', maxlength: o.max, value: v, spellcheck: 'false', autocomplete: 'off',
          oninput: (e) => setOption(key, e.target.value.slice(0, o.max)) })
      } else if (o.type === 'toggle') {
        control = el('input', { id, class: 'host-switch', type: 'checkbox', role: 'switch', checked: v, onchange: (e) => setOption(key, e.target.checked) })
      } else if (o.type === 'color') {
        control = el('div', { class: 'host-swatches', role: 'radiogroup', 'aria-labelledby': id + '-label' },
          Object.entries(globalThis.ArcadianKernel.PALETTE).map(([name, hex]) => {
            const dot = el('span', { class: 'host-swatch__dot', title: PALETTE_LABELS[name] || name })
            const label = radio(id, name, v === name, () => setOption(key, name), dot, 'host-swatch')
            label.style.setProperty('--swatch', hex)
            return label
          }))
      } else if (o.choices.length <= 4) {
        control = el('div', { class: 'host-choices', role: 'radiogroup', 'aria-labelledby': id + '-label' },
          o.choices.map((c) => radio(id, c, v === c, () => setOption(key, c), el('span', null, c), 'host-choice')))
      } else {
        control = el('select', { id, class: 'select', 'aria-labelledby': id + '-label', onchange: (e) => setOption(key, e.target.value) },
          o.choices.map((c) => el('option', { value: c, selected: c === v, text: c })))
      }
      const label = o.type === 'color' || o.type === 'choice'
        ? el('span', { class: 'host-option__label', id: id + '-label', text: o.label })
        : el('label', { class: 'host-option__label', for: id, text: o.label })
      return el('div', 'host-option host-option--' + o.type, label, control)
    }

    /* ---------- Avant-partie (PROTOCOL §18, v1.8, décisions du propriétaire du 2026-11-29) ---------- */

    // Étapes jouées pour ce jeu et ce mode : le mode s'il y en a deux au moins (en soirée, comme le choix du salon),
    // les réglages s'il y en a et que l'organisateur d'un événement ne les a pas figés, les mises si le mode déclare bets.
    function stepWanted(step) {
      if (step === 'mode') return Boolean(S.party && S.baseMeta && S.baseMeta.variants.length >= 2)
      if (step === 'reglages') return Boolean(S.meta && !S.frozen && Object.keys(S.meta.options || {}).length > 0)
      // NOTE 2026-11 (relecture-16, n°7) : jamais en foule (W4), où personne ne mise ; serverMeta y retire déjà bets.
      if (step === 'mises') return Boolean(S.meta && S.meta.bets && !isCrowd())
      return step === 'accueil' || step === 'pret'
    }

    // Étape jouée la plus proche dans un sens (1 : suivante, −1 : précédente) ; null au bout de la liste.
    function stepFrom(step, dir) {
      for (let i = PRE_STEPS.indexOf(step) + dir; i >= 0 && i < PRE_STEPS.length; i += dir) {
        if (stepWanted(PRE_STEPS[i])) return PRE_STEPS[i]
      }
      return null
    }

    function setStep(step) {
      if (!PRE_STEPS.includes(step)) return
      // Une étape qui ne se joue pas (autre mode, sans mises) cède la place à la suivante jouée.
      S.step = stepWanted(step) ? step : stepFrom(step, 1) || 'pret'
      // Le QR rouvert se referme à chaque étape : il couvrirait ce que l'étape montre.
      S.qrOpen = false
      renderPlayers()
    }

    // « Suivant » (« C’est parti » à l'accueil) du chef ou de l'écran ; à l'étape pret, c'est le départ. « Retour »
    // s'arrête à l'accueil. Hors du salon d'un jeu prêt, rien : le podium a ses propres boutons.
    function moveStep(dir) {
      if (S.view !== 'lobby' || S.round || !S.meta) return
      if (dir > 0 && S.step === 'pret') return startRound()
      const step = stepFrom(S.step, dir)
      if (step) setStep(step)
    }

    // Décision du propriétaire : le chef de partie est le premier téléphone arrivé encore là. Le relais ne dit le départ
    // d'un siège (pl) qu'après sa grâce de 20 s (SEAT_GRACE_MS) : une coupure plus courte (tunnel, page rechargée) ne
    // lui retire rien ; ensuite, le suivant dans l'ordre d'arrivée prend la main. Appelé à chaque rendu de la liste.
    function electChef() {
      const next = S.arrivals.find((pid) => Boolean(byRpid(pid)))
      const chef = next === undefined ? null : next
      if (chef === S.chef) return
      const was = S.chef
      S.chef = chef
      const entry = chef === null ? null : byRpid(chef)
      if (was !== null && entry && S.meta) toast(entry.name + ' devient le chef de partie.')
    }

    // Nouveau jeu ou nouveau mode : la mise repart du défaut du mode et les réponses de zéro ; la cagnotte reste au
    // choix du chef.
    function resetBets() {
      S.bet.amount = S.meta && S.meta.bets ? S.meta.bets.default : 0
      S.follow.clear()
    }

    // Profil d'un joueur connecté, tiré de sa sauvegarde (§17.5) champ par champ : elle peut venir d'une version plus
    // ancienne du jeu, ou d'un jeu qui range autrement son or (tout vaut alors 0, et le grade 1).
    function profileOf(save) {
      const s = save && typeof save === 'object' ? save : {}
      const int = (v, def, lo, hi) => (Number.isInteger(v) ? clampInt(v, lo, hi) : def)
      const grade = int(s.grade, 1, 1, 9999)
      const next = Number.isInteger(s.next) && s.next > 0 ? clampInt(s.next, 1, PROFILE_MAX) : GRADE_STEP_XP * grade * (grade + 1) / 2
      return { gold: int(s.gold, 0, 0, PROFILE_MAX), grade, xp: int(s.xp, 0, -PROFILE_MAX, PROFILE_MAX), next,
        wins: int(s.wins, 0, 0, PROFILE_MAX), losses: int(s.losses, 0, 0, PROFILE_MAX) }
    }

    // Un compte, une mise (décision du propriétaire) : la place arrivée après une autre du même compte Google ne peut pas
    // suivre. Le compte est l'identifiant opaque que le serveur donne avec la sauvegarde (o, S.owners). NOTE 2026-11
    // (relecture-16, n°1) : comparer les sauvegardes ne tenait pas, chaque fin de manche réécrivant celle de chaque place
    // (sendSaves) ; dès la deuxième manche, les deux places misaient. Une place du même compte au banc ne joue pas la
    // manche, donc ne mise pas : elle ne retire pas sa mise à l'autre.
    function sameAccount(rpid) {
      const mine = S.owners.get(rpid)
      if (!mine || !S.saves.has(rpid)) return false
      for (const pid of S.arrivals) {
        if (pid === rpid) return false
        const p = byRpid(pid)
        if (p && !benched(p) && S.saves.has(pid) && S.owners.get(pid) === mine) return true
      }
      return false
    }

    // Places qui misent : téléphones de la manche qui vient (hors banc), connectés avec Google, qui n'ont pas dit « Je
    // passe » et ne sont pas la seconde place d'un compte déjà assis.
    const bettors = () => roundPhones().filter((p) => S.saves.has(p.rpid) && S.follow.get(p.rpid) !== false && !sameAccount(p.rpid))

    // Plafond : l'or du plus pauvre de ceux qui misent, dans les bornes du jeu ; 0 si personne ne mise.
    function betCap() {
      const b = S.meta && S.meta.bets
      if (!b) return 0
      const golds = bettors().map((p) => profileOf(S.saves.get(p.rpid)).gold)
      return golds.length ? Math.min(b.max, ...golds) : 0
    }

    // Mise en vigueur : celle du chef (S.bet.amount, gardée telle quelle) ramenée entre le minimum du jeu (le plafond
    // s'il est plus bas) et le plafond, qui bouge avec les arrivées, les départs, les sauvegardes et les « Je passe ».
    // NOTE 2026-11 : la valeur du chef n'est jamais écrasée : sans ce soin, une salle encore vide (plafond 0) ramenait
    // la mise à 0 pour de bon avant l'arrivée des joueurs.
    function betAmount() {
      const b = S.meta && S.meta.bets
      if (!b) return 0
      const cap = betCap()
      return clampInt(S.bet.amount, Math.min(b.min, cap), cap)
    }

    // SPEC v1.8 (a.stake) : mise suivie au départ, sur « Je suis » ou sans réponse si son or le permet ; 0 s'il passe,
    // sans compte, ou pour la seconde place d'un même compte.
    // NOTE 2026-11 (contre-relecture 9, n°3) : la mise est débitée dès le départ par une sauvegarde envoyée au téléphone
    // (debitStakes) ; un téléphone coupé à cet instant ne la recevrait pas et ne perdrait rien : il ne mise pas.
    function stakeOf(entry) {
      if (!S.meta.bets || !entry || entry.kind !== 'phone' || !entry.on || !S.saves.has(entry.rpid) || sameAccount(entry.rpid)) return 0
      if (S.follow.get(entry.rpid) === false) return 0
      const amount = betAmount()
      return profileOf(S.saves.get(entry.rpid)).gold >= amount ? amount : 0
    }

    // Réglages que le téléphone du chef peut changer : seize au plus, clés de la forme commune (OPT_KEY, règle J1), la
    // seule que le relais laisse passer dans pick opt.
    const phoneOptKeys = (defs) => Object.keys(defs).filter((key) => OPT_KEY.test(key)).slice(0, PRE_OPTS_MAX)

    // optDefs de data.pre : la définition de chaque réglage, bornée, pour que le téléphone du chef la montre.
    function preOptDefs(defs) {
      const out = []
      for (const key of phoneOptKeys(defs)) {
        const o = defs[key]
        if (!o || typeof o !== 'object') continue
        const d = { key, label: String(o.label || key).slice(0, PRE_LABEL_MAX), type: o.type }
        if (o.type === 'range') Object.assign(d, { min: o.min, max: o.max })
        else if (o.type === 'text') d.max = clampInt(o.max, 1, PRE_TEXT_MAX)
        else if (o.type === 'choice') d.choices = Array.isArray(o.choices) ? o.choices.slice(0, 32) : []
        else if (o.type === 'color') d.choices = Object.keys(globalThis.ArcadianKernel.PALETTE || {})
        else if (o.type !== 'toggle') continue
        out.push(d)
      }
      return out
    }

    // PROTOCOL §18 : ce que chaque téléphone sait de l'avant-partie, redit tel quel par le relais dans les phases lobby
    // et over. Les pid sont ceux du relais : chaque manette connaît le sien. rest : les autres données de la phase, que
    // fitPre compte dans la taille du message.
    function preData(phase, rest) {
      const m = S.meta
      const pre = {
        step: S.step, chef: S.chef, variant: m && m.variant ? m.variant : null,
        variants: stepWanted('mode') ? S.baseMeta.variants.map((v) => ({ id: v.id, label: v.label })) : null,
        options: {}, optDefs: [], bet: null, follow: {}, profiles: {},
      }
      if (m) {
        const defs = m.options || {}
        for (const key of phoneOptKeys(defs)) if (S.options[key] !== undefined) pre.options[key] = S.options[key]
        pre.optDefs = preOptDefs(defs)
        // NOTE 2026-11 (relecture-16, n°5) : count, nombre de places qui misent (bettors), d'où le téléphone tire la
        // cagnotte et les gains par rang ; les compter dans profiles y mettait le banc.
        if (m.bets) pre.bet = { amount: betAmount(), max: betCap(), pot: S.bet.pot, count: bettors().length }
      }
      // NOTE 2026-11 (relecture-16, n°2) : réponses et profils des seules places de la manche qui vient, jamais en foule
      // (personne n'y mise) : avec tout le salon, un jeu foule à sauvegarde dépassait les 8 192 octets du relais.
      for (const p of isCrowd() ? [] : roundPhones()) {
        if (S.follow.has(p.rpid)) pre.follow[p.rpid] = S.follow.get(p.rpid)
        if (!S.saves.has(p.rpid)) continue
        pre.profiles[p.rpid] = profileOf(S.saves.get(p.rpid))
        // La seconde place d'un même compte ne peut pas suivre : son téléphone le montre.
        if (m && m.bets && sameAccount(p.rpid)) pre.follow[p.rpid] = false
      }
      fitPre(pre, phase, rest)
      return pre
    }

    // Le message entier de la phase tient sous PRE_BYTES : au-delà de 8 192 octets, le relais ferme l'hôte, qui redit sa
    // phase en revenant (onRoom), d'où une boucle. Partent d'abord les derniers réglages décrits (optDefs, contrat §18),
    // puis des profils, puis des valeurs de réglages, enfin les modes et les réponses.
    function fitPre(pre, phase, rest) {
      const size = () => new TextEncoder().encode(JSON.stringify({ t: 'phase', phase, data: Object.assign({}, rest, { pre }) })).length
      if (size() <= PRE_BYTES) return
      while (pre.optDefs.length && size() > PRE_BYTES) pre.optDefs.pop()
      const pids = Object.keys(pre.profiles)
      while (pids.length && size() > PRE_BYTES) delete pre.profiles[pids.pop()]
      const keys = Object.keys(pre.options)
      while (keys.length && size() > PRE_BYTES) delete pre.options[keys.pop()]
      if (size() > PRE_BYTES) Object.assign(pre, { variants: null, follow: {} })
    }

    // L'hôte redit la phase à chaque changement de l'avant-partie ; jamais en manche. Une valeur identique à la
    // dernière dite ne repart pas (onPhoneJoin vide preSent pour qu'elle reparte à chaque arrivée ; en foule, à une
    // entrée neuve ou au chef seulement, et une fois par PRE_RETELL_CROWD_MS au plus). NOTE 2026-11
    // (relecture-16, n°3) : chaque envoi part à toute la salle ; une rafale (arrivées d'une foule, gestes répétés d'un
    // invité) n'en fait partir qu'un par PRE_RETELL_MS, l'envoi retardé prenant l'état du moment.
    function retellPre() {
      if (S.phase !== 'lobby' && S.phase !== 'over') return
      if (S.preHold) return
      const wait = S.preAt + (isCrowd() ? PRE_RETELL_CROWD_MS : PRE_RETELL_MS) - performance.now()
      if (wait > 0) {
        S.preHold = later(() => { S.preHold = 0; retellPre() }, Math.ceil(wait))
        return
      }
      const rest = Object.assign({}, S.phaseData)
      delete rest.pre
      const pre = preData(S.phase, rest)
      const sig = JSON.stringify(pre)
      if (sig === S.preSent) return
      S.preSent = sig
      S.preAt = performance.now()
      S.phaseData = Object.assign(rest, { pre })
      announcePhase()
    }

    // Un curseur de réglage envoie un événement par cran : la phase ne repart qu'une fois le geste posé.
    function retellSoon() {
      cancel(S.preTimer)
      S.preTimer = later(() => { S.preTimer = 0; retellPre() }, TURN_RETELL_MS)
    }

    // Téléphone → hôte (PROTOCOL §18) : { t: 'pick', pid, k, v }. Le relais n'en juge ni l'auteur ni l'or : seul le chef
    // règle la partie (go, back, variant, opt, bet), chacun dit pour lui-même s'il suit la mise (follow). Toute autre
    // forme est ignorée sans réponse, comme au relais.
    function onPick(rpid, k, v) {
      const entry = byRpid(rpid)
      if (!entry || typeof k !== 'string') return
      if (k === 'follow') return pickFollow(entry, v)
      if (rpid !== S.chef) return
      // NOTE 2026-11 (relecture-16, n°4) : go porte l'étape que voyait le téléphone (contrat §18) ; un « Suivant » pressé
      // en même temps à l'écran, ou redit sur un lien lent, arrive avec l'étape d'avant et ne fait rien. Sans ce soin,
      // depuis les mises, la manche partait aussitôt, ceux qui n'avaient pas répondu misant d'office. back : true, ou
      // l'étape vue.
      const go = k === 'go' && v === S.step
      const back = k === 'back' && (v === true || v === S.step)
      // Au podium, « Suivant » du chef vaut « Rejouer » et « Retour » le retour au salon, comme les boutons de l'écran.
      if (S.phase === 'over' && S.round && !source.preview && !ui.podium.classList.contains('hidden')) {
        if (go) replay()
        else if (back) backToLobby()
        return
      }
      if (S.view !== 'lobby' || S.round || !S.meta) return
      if (go) moveStep(1)
      else if (back) moveStep(-1)
      else if (k === 'variant' && S.step === 'mode' && typeof v === 'string' && VARIANT_ID.test(v)) pickVariant(v)
      else if (k === 'opt' && Array.isArray(v) && v.length === 2) pickOption(v[0], v[1])
      else if (k === 'bet' && S.step === 'mises' && Number.isInteger(v)) changeBet(v)
    }

    // NOTE 2026-11 (contre-relecture 9, n°4) : un mode d'un téléphone par VARIANT_PICK_MS au plus. Chaque changement
    // redit game, et chaque manette connectée relit alors sa sauvegarde (GET /api/saves) : un chef qui alternait deux
    // modes à 4 pick par seconde en faisait faire jusqu'à 32 par seconde. L'excédent est ignoré, l'écran reste libre.
    function pickVariant(id) {
      const now = performance.now()
      if (id === S.variant || now - S.variantPickAt < VARIANT_PICK_MS) return
      const was = S.variant
      setVariant(id)
      if (S.variant !== was) S.variantPickAt = now
    }

    // « Je suis » ou « Je passe », hors manche. Un invité ne mise pas, la seconde place d'un même compte non plus. NOTE
    // 2026-11 (relecture-16, n°3) : ce refus ne redit plus la phase à toute la salle (un invité pouvait en faire partir
    // quatre par seconde) ; la manette remet seule son affichage d'après le dernier data.pre.
    function pickFollow(entry, v) {
      if (typeof v !== 'boolean' || S.view !== 'lobby' || S.round || !S.meta || !S.meta.bets) return
      if (!S.saves.has(entry.rpid) || sameAccount(entry.rpid)) return
      if (S.follow.get(entry.rpid) === v) return
      S.follow.set(entry.rpid, v)
      renderPre()
      retellPre()
    }

    // Réglage du chef : à l'étape des réglages, une option du jeu revérifiée comme celles de l'écran ; à l'étape des
    // mises, la clé pot règle la cagnotte.
    function pickOption(key, value) {
      if (typeof key !== 'string' || !OPT_KEY.test(key)) return
      if (key === 'pot' && S.step === 'mises') return setPot(value)
      const defs = S.meta.options || {}
      if (S.step !== 'reglages' || S.frozen || !Object.hasOwn(defs, key)) return
      const o = defs[key]
      // Un texte du téléphone perd ses caractères de contrôle ; il garde au plus 24 caractères (pick opt).
      const v = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, PRE_TEXT_MAX) : value
      if (!validOption(o, v) || S.options[key] === v) return
      setOption(key, v)
      renderOptions()
      renderPre()
    }

    // −100 à +100 par geste, du chef ou de l'écran, à partir de la mise en vigueur ; betAmount la garde sous le plafond.
    function changeBet(d) {
      const b = S.meta && S.meta.bets
      if (!b || !Number.isInteger(d) || d === 0 || Math.abs(d) > BET_STEP_MAX) return
      S.bet.amount = clampInt(betAmount() + d, b.min, b.max)
      renderPre()
      retellPre()
    }

    function setPot(pot) {
      if (!POTS.includes(pot) || pot === S.bet.pot) return
      S.bet.pot = pot
      renderPre()
      retellPre()
    }

    function toggleQr() {
      S.qrOpen = !S.qrOpen
      renderJoinMode()
    }

    // Ce que l'écran montre à chaque étape : l'accueil, le QR et les arrivées ; le mode, ses boutons ; les réglages,
    // leur panneau ouvert ; les mises, la mise commune et les réponses ; pret, la fiche, les prêts et « Démarrer ».
    // L'aperçu du Studio enchaîne les manches sans avant-partie : il garde l'écran d'avant.
    function renderPre() {
      if (!ui.preBar) return
      // NOTE 2026-11 (l'écran n'attend jamais le serveur) : avant le cadre prêt, le salon se montre comme à l'accueil,
      //   « C’est parti » grisé (disabled) : les étapes suivantes ont besoin du meta du noyau (modes, réglages, mises).
      //   data-step vaut déjà accueil, pour le grand QR de la feuille.
      const waiting = !S.meta && S.view === 'lobby' && !source.preview
      const pre = (Boolean(S.meta) || waiting) && S.view === 'lobby' && !source.preview
      const step = waiting ? 'accueil' : S.step
      root.dataset.step = pre ? step : ''
      ui.preBar.classList.toggle('hidden', !pre)
      ui.back.classList.toggle('hidden', !pre || step === 'accueil')
      ui.next.classList.toggle('hidden', !pre || step === 'pret')
      ui.next.disabled = waiting
      ui.next.textContent = step === 'accueil' ? 'C’est parti' : 'Suivant'
      ui.start.classList.toggle('hidden', pre && step !== 'pret')
      ui.betBox.classList.toggle('hidden', !pre || step !== 'mises' || !S.meta || !S.meta.bets)
      if (waiting) {
        electChef()
        const chef = S.chef === null ? null : byRpid(S.chef)
        ui.stepText.textContent = STEP_LABELS.accueil
        ui.chefText.textContent = chef ? 'Chef de partie : ' + chef.name : 'Le premier téléphone arrivé sera le chef de partie'
      }
      if (!S.meta) return
      // Visibilité seule : reconstruire les boutons du mode à chaque rendu leur ferait perdre le focus (renderVariants).
      const modes = Boolean(S.baseMeta && S.baseMeta.variants.length >= 2 && S.party)
      ui.variantBox.classList.toggle('hidden', !modes || (pre && step !== 'mode'))
      const opts = Object.keys(S.meta.options || {}).length > 0 || Object.keys(kernelStyles()).length > 0
      ui.optionsBox.classList.toggle('hidden', !opts || (pre && step !== 'reglages' && step !== 'pret'))
      if (pre && step === 'reglages') ui.optionsBox.open = true
      if (pre && step !== 'pret') ui.howto.classList.add('hidden')
      else ui.howto.classList.toggle('hidden', !S.meta.howto)
      if (!pre) return
      const steps = PRE_STEPS.filter(stepWanted)
      ui.stepText.textContent = 'Étape ' + (steps.indexOf(step) + 1) + ' sur ' + steps.length + ' · ' + STEP_LABELS[step]
      const chef = S.chef === null ? null : byRpid(S.chef)
      ui.chefText.textContent = chef ? 'Chef de partie : ' + chef.name + ', sur son téléphone ou ici'
        : 'Le premier téléphone arrivé sera le chef de partie'
      if (step === 'mises' && S.meta.bets) renderBet()
    }

    // Étape des mises : la mise commune, son plafond, la cagnotte, puis la réponse de chaque place de la manche.
    function renderBet() {
      const cap = betCap()
      const amount = betAmount()
      const any = bettors().length > 0
      ui.betAmount.textContent = amount + ' or'
      ui.betCap.textContent = any ? 'Plafond : ' + cap + ' or, l’or du plus pauvre de ceux qui misent.'
        : 'Personne ne mise : il faut être connecté avec Google et avoir de l’or.'
      for (const b of ui.betSteps.children) b.disabled = !any
      for (const b of ui.potBtns.children) {
        const on = b.dataset.pot === S.bet.pot
        b.setAttribute('aria-checked', on ? 'true' : 'false')
        b.classList.toggle('is-on', on)
      }
      ui.betList.textContent = ''
      for (const p of roundPhones()) {
        const save = S.saves.get(p.rpid)
        const gold = save ? profileOf(save).gold : 0
        const said = S.follow.get(p.rpid)
        const text = !save ? 'Invité : ne mise pas' : sameAccount(p.rpid) ? 'Même compte qu’une autre place : ne mise pas'
          : said === false ? 'Passe' : said === true ? 'Suit' : gold >= amount ? 'Suivra s’il ne dit rien' : 'Pas assez d’or'
        const li = el('li', 'host-bet__row' + (said === false || !save ? ' is-out' : ''),
          el('span', 'host-bet__name', p.name), el('span', 'host-bet__gold', save ? gold + ' or' : ''), el('span', 'host-bet__said', text))
        li.style.setProperty('--player', p.color)
        ui.betList.append(li)
      }
    }

    /* ---------- Manche ---------- */

    function roundPlayers() {
      if (isCrowd()) {
        const colors = COLORS()
        const phones = S.roster.filter((p) => p.kind === 'phone')
        return Array.from({ length: S.meta.players.teams }, (_, i) => ({
          id: i, name: TEAM_NAMES[i], color: colors[i], size: phones.filter((p) => p.team === i).length, entry: null,
        }))
      }
      // §12.3 : une manche ne prend que les sièges hors banc ; ceux qui attendent la regardent.
      return S.roster.filter((entry) => !benched(entry) && !entry.left).map((entry, i) => ({ id: i, name: entry.name, color: entry.color, entry }))
    }

    // §17.4, §17.5 : le noyau reçoit { id, name, color, bot, level } et, si le jeu déclare save, la sauvegarde du joueur
    // connecté (null pour un invité, un robot ou le siège local). Les équipes d'un jeu foule restent celles d'avant.
    function kernelPlayer(p) {
      if (p.size !== undefined) return { id: p.id, name: p.name, color: p.color, size: p.size }
      const entry = p.entry
      const bot = Boolean(entry && entry.kind === 'bot')
      const level = bot ? clampInt(entry.level || BOT_LEVEL.initial, BOT_LEVEL.min, BOT_LEVEL.max) : 0
      const out = { id: p.id, name: p.name, color: p.color, bot, level }
      if (S.meta.save) out.save = entry && entry.kind === 'phone' && S.saves.has(entry.rpid) ? S.saves.get(entry.rpid) : null
      // SPEC v1.8 : mise suivie de chaque place (a.stake), 0 pour un robot, un invité ou qui passe ; un jeu sans bets
      // reçoit le begin d'avant.
      if (S.meta.bets) out.stake = stakeOf(entry)
      return out
    }

    function startRound() {
      if (S.round || S.frameState !== 'ready' || !S.meta) return renderStart()
      // §17.9 : robots d'appoint retirés puis recomptés avant le contrôle de l'effectif.
      fillBots()
      // NOTE 2026-11 : un départ refusé ne laisse jamais l'écran sans vue. Appelé depuis le podium (« Rejouer »,
      // aperçu), la vue du jeu restait sans manche, sans podium ni bouton : retour au salon.
      if (seats() < S.meta.players.min) return S.view === 'game' ? showLobby() : renderPlayers()
      // Le banc a pu tourner depuis le dernier calcul : chaque joueur de la manche a sa couleur à lui (B5).
      assignColors()
      const players = roundPlayers()
      const seed = Math.floor(Math.random() * 0x7fffffff)
      S.round = { players, seed, phase: 'begin', timeLeft: S.meta.duration, scores: [], out: [], pushed: [], pushedAt: 0, pausedMs: 0 }
      S.paused = false
      // L'aperçu enchaîne les manches sans salon : fermer la salle pendant le jeu empêcherait tout téléphone d'y entrer.
      setLocked(!source.preview)
      const colors = roundColors()
      setPhase('countdown', Object.assign({ seconds: source.preview ? 0 : COUNTDOWN_FROM }, colors ? { colors } : null))
      hideOverlays()
      ui.countdown.textContent = ''
      setView('game')
      // La liste montre les robots d'appoint de cette manche, au salon de fin comme au suivant.
      renderPlayers()
      // §18 : stakeOf recompte le plafond sur les places de cette manche (le banc a pu tourner), dans kernelPlayer.
      // La configuration de la manche est gardée telle quelle : le miroir la rejoue à l'identique sur les téléphones.
      S.round.cfg = {
        players: players.map(kernelPlayer),
        options: Object.assign({}, S.options),
        seed,
        bots: players.filter((p) => p.entry && p.entry.kind === 'bot').map((p) => p.id),
      }
      // §17.2 : le mode part dans begin et, par cfg, jusqu'au miroir ; un jeu d'un seul mode reçoit le begin d'avant.
      if (S.meta.variant) S.round.cfg.variant = S.meta.variant
      // SPEC v1.8 (a.pot) : la cagnotte réglée par le chef ; les réponses aux mises ne valent que pour cette manche
      // (« Rejouer » repasse par les mises).
      if (S.meta.bets) { S.round.cfg.pot = S.bet.pot; S.follow.clear() }
      debitStakes(S.round)
      addLookToCfg(S.round.cfg)
      // v1.8 (§18.6) : fichiers du jeu en ArrayBuffer dans le seul begin, jamais dans cfg, que la synchronisation du
      // miroir envoie par le relais ; un jeu sans fichiers reçoit le begin d'avant.
      const sounds = frameSounds()
      post('begin', Object.assign({}, S.round.cfg, { muted: S.muted }, sounds ? { sounds } : null))
      // Sans grand écran, c'est ce téléphone qui affiche la partie : il ne doit pas se mettre en veille (§9.4).
      keepAwake()
      for (const p of players) if (p.entry && !p.entry.on) post('conn', { pid: p.id, on: false })
      S.round.begunTimer = later(() => { if (S.round && S.round.phase === 'begin') crash('Le jeu n’a pas préparé la manche à temps.') }, BEGUN_TIMEOUT_MS)
    }

    /*
     * PROTOCOL §11.2 : style, record et images n'entrent dans begin que s'ils servent ; un jeu qui ne déclare rien reçoit
     * le même begin qu'avant. Ils restent dans cfg, que la synchronisation du miroir porte telle quelle (§9.3).
     */
    function addLookToCfg(cfg) {
      if (S.style) cfg.style = S.style
      // PROTOCOL §18.6 : dossier des sons d'un jeu officiel qui déclare sound, que le miroir lit sans grand écran.
      // NOTE 2026-11 (contre-relecture 10) : aucun fichier ne l'écrivait, et Boom Royal y jouait les sons d'Arcadian.
      if (S.sound && S.sound.slug) cfg.audio = S.sound.slug
      if (S.meta.format === 'survival') cfg.best = S.best
      if (Object.keys(S.assets).length) cfg.assets = S.assets
    }

    function onBegun() {
      const r = S.round
      if (!r || r.phase !== 'begin') return
      cancel(r.begunTimer)
      r.phase = 'countdown'
      // La manche existe dans le bac à sable : les spectateurs du miroir peuvent recevoir son instantané.
      if (S.feed) S.feed.roundStarted()
      if (source.preview) go()
      else countdown(COUNTDOWN_FROM)
    }

    function countdown(n) {
      const r = S.round
      if (!r || r.phase !== 'countdown') return
      if (n === 0) return go()
      showCount(String(n), '')
      hostSfx('blip')
      r.countTimer = later(() => countdown(n - 1), 1000)
    }

    function showCount(text, cls) {
      ui.countdown.textContent = ''
      if (text) ui.countdown.append(el('span', { class: 'host-countdown__n ' + cls, text }))
    }

    function go() {
      const r = S.round
      r.phase = 'playing'
      r.startedAt = performance.now()
      // Un tour annoncé avant le départ ne s'écoule qu'avec la boucle du jeu, lancée maintenant.
      if (r.turn) Object.assign(r.turn, { startedAt: r.startedAt, pausedMs: 0 })
      post('start')
      setPhase('playing')
      mountLocalPad(r)
      if (!source.preview) {
        showCount('Partez !', 'is-go')
        hostSfx('power')
        r.goTimer = later(() => showCount('', ''), GO_MS)
      }
      wakeChrome()
    }

    function onHud(m) {
      const r = S.round
      if (!r) return
      if (Number.isFinite(m.timeLeft)) r.timeLeft = m.timeLeft
      if (Array.isArray(m.scores)) r.scores = m.scores
      if (Array.isArray(m.out)) r.out = m.out
      if (!isCrowd()) pushScores()
    }

    // Rang provisoire pour les téléphones ; le classement qui fait foi est celui du noyau, envoyé à la fin.
    function pushScores() {
      const r = S.round
      const now = performance.now()
      if (now - r.pushedAt < SCORE_PUSH_MS) return
      r.pushedAt = now
      const order = r.players.map((p) => p.id).sort((a, b) => (Number(r.scores[b]) || 0) - (Number(r.scores[a]) || 0))
      for (const p of r.players) {
        if (!p.entry || p.entry.kind !== 'phone') continue
        const score = Math.round(Number(r.scores[p.id]) || 0)
        const rank = order.indexOf(p.id) + 1
        const last = r.pushed[p.id]
        if (last && last.score === score && last.rank === rank) continue
        if (toPhone(p.entry, { k: 'score', score, rank }, true)) r.pushed[p.id] = { score, rank }
      }
    }

    // Fenêtre glissante d'une seconde par joueur : le surplus est jeté, jamais différé (un message en retard ment).
    function allowed(p, kind) {
      const now = performance.now()
      const log = p[kind + 'At'] || (p[kind + 'At'] = [])
      while (log.length && now - log[0] >= 1000) log.shift()
      if (log.length >= RELAY_PER_SEC[kind]) return false
      log.push(now)
      return true
    }

    const roundPlayer = (pid) => (Number.isInteger(pid) && S.round ? S.round.players[pid] || null : null)

    function onTell(pid, text) {
      const p = roundPlayer(pid)
      if (!p || !p.entry || p.entry.kind === 'bot') return
      const t = cleanTell(text)
      if (!t || !allowed(p, 'tell')) return
      if (p.entry.kind === 'phone') toPhone(p.entry, { k: 'tell', text: t }, true)
      else showTell(p.entry, t)
    }

    // Le siège local n'a pas de manette à part : son message s'affiche dans un coin de cet écran, qui est son téléphone.
    function showTell(entry, text) {
      const name = el('strong', null, entry.name)
      name.style.color = styled(entry.color)
      const node = el('div', 'host-tell', name, ' ' + text)
      ui.tells.append(node)
      while (ui.tells.children.length > 3) ui.tells.firstChild.remove()
      later(() => node.remove(), TOAST_MS)
    }

    function onRumble(pid, ms) {
      const p = roundPlayer(pid)
      const d = Math.min(RUMBLE_MAX_MS, Math.round(Number(ms) || 0))
      if (!p || !p.entry || d <= 0 || !allowed(p, 'rumble')) return
      if (p.entry.kind === 'phone') toPhone(p.entry, { k: 'rumble', ms: d }, true)
      // Le siège local tient le téléphone qui héberge : c'est lui qui vibre. Avant tout toucher (aperçu ouvert d'office),
      // le navigateur refuse la vibration et l'écrit en erreur dans la console : on ne la demande donc pas.
      else if (p.entry.kind === 'local' && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(d)
    }

    /* ---------- Écran privé du téléphone (SPEC §13, PROTOCOL §9.2) ---------- */

    const phoneMaxChars = () => (globalThis.ArcadianKernel.PHONE && globalThis.ArcadianKernel.PHONE.MAX_CHARS) || PHONE_MAX_CHARS
    const screenOwner = (entry) => (!S.round || !entry ? null
      : isCrowd() ? S.round.players[entry.team] || null : S.round.players.find((q) => q.entry === entry) || null)

    // Les téléphones qui voient l'image du joueur p de la manche : le sien, ou tous ceux de son équipe en mode foule.
    function screenPhones(p) {
      if (isCrowd()) return S.roster.filter((entry) => entry.kind === 'phone' && entry.team === p.id)
      return p.entry && p.entry.kind === 'phone' ? [p.entry] : []
    }

    // NOTE 2026-11 : une image n'est envoyée que lorsqu'elle change, donc ne doit pas se perdre ; seule la diffusion à
    // toute une équipe (mode foule, des dizaines de téléphones) passe par le budget, pour ne jamais faire couper l'hôte.
    function sendScreen(entry, pic) {
      return toPhone(entry, { k: 'screen', pic }, isCrowd())
    }

    // L'image vient d'un code tiers : bornée en taille, gardée pour le retour d'une manette, jamais montrée à un autre.
    function onScreen(pid, pic) {
      const p = roundPlayer(pid)
      if (!p || typeof pic !== 'string' || pic.length > phoneMaxChars()) return
      if (p.entry && p.entry.kind === 'bot') return
      if (pic === (p.screen || '') || !allowed(p, 'screen')) return
      p.screen = pic
      if (p.entry && p.entry.kind === 'local') return showLocalScreen(pic)
      for (const entry of screenPhones(p)) sendScreen(entry, pic)
    }

    function resendScreen(entry) {
      const p = entry && entry.kind === 'phone' ? screenOwner(entry) : null
      if (p && p.screen) sendScreen(entry, p.screen)
    }

    // Fin de manche, quelle qu'elle soit : chaque panneau privé encore affiché disparaît.
    function clearScreens(r) {
      for (const p of r.players) {
        if (!p.screen) continue
        p.screen = ''
        for (const entry of screenPhones(p)) sendScreen(entry, '')
      }
      showLocalScreen('')
    }

    /* ---------- Saisie sur le téléphone (SPEC §17, PROTOCOL §13.2) ---------- */

    const askLimits = () => Object.assign({}, ASK_DEFAULTS, (globalThis.ArcadianKernel && globalThis.ArcadianKernel.ASK) || {})
    const askMessage = (ask) => ({ k: 'ask', id: ask.id, text: ask.text, max: ask.max })

    // La demande vient d'un code tiers : consigne G1 et bornes revérifiées ici avant le relais, puis retenue par joueur
    // pour la renvoyer à une manette qui revient et pour ne laisser passer que la réponse à cette demande.
    function readAsk(q) {
      const L = askLimits()
      if (!q || typeof q !== 'object' || !Number.isInteger(q.id) || q.id < 1 || q.id > ASK_ID_MAX) return null
      if (!Number.isInteger(q.max) || q.max < L.MIN || q.max > L.MAX) return null
      return { id: q.id, text: cleanTell(q.text).slice(0, L.TEXT).trim(), max: q.max }
    }

    // Ouvertures bornées en débit ; une fermeture passe toujours, sinon un panneau resterait ouvert sur le téléphone.
    function onAsk(pid, q) {
      const r = S.round
      const p = roundPlayer(pid)
      if (!r || !p || !p.entry || p.entry.kind === 'bot' || isCrowd()) return
      if (q === null) return closeAsk(p)
      const ask = r.phase === 'over' ? null : readAsk(q)
      if (!ask) return
      // NOTE 2026-11 : le noyau n'annonce une demande qu'une fois ; l'hôte la retient donc toujours et ne borne que
      // l'envoi. Au-delà du débit, la dernière demande part une seconde plus tard.
      p.ask = ask
      if (p.entry.kind === 'local') return showLocalAsk(p, ask)
      // NOTE 2026-11 : une ouverture partie efface la fermeture retenue par closeAsk. L'id repart de 1 à chaque manche :
      // un vieil id redit au retour de la manette refermerait la nouvelle demande et viderait son brouillon.
      if (allowed(p, 'ask')) { if (toPhone(p.entry, askMessage(ask))) p.entry.askDone = null; return }
      if (!p.askLater) p.askLater = setTimeout(() => { p.askLater = null; if (p.ask && S.round === r && toPhone(p.entry, askMessage(p.ask))) p.entry.askDone = null }, 1000)
    }

    // Une manette coupée au moment de la fermeture ne la reçoit pas : l'entrée la retient pour son retour (resendAsk),
    // sinon le panneau resterait ouvert et les commandes cachées jusqu'à la fin de la manche (preuve de verif-saisie).
    function closeAsk(p) {
      if (!p.ask) return
      const id = p.ask.id
      p.ask = null
      if (p.entry && p.entry.kind === 'local') return hideLocalAsk()
      // NOTE 2026-11 : retenue même quand l'envoi a paru réussir. Un lien de l'hôte mort en silence (Wi-Fi de l'écran)
      // accepte l'écriture jusqu'à 15 s avant d'être déclaré coupé : la fermeture se perdait, et la manette, restée
      // connectée, gardait le panneau ouvert. La reprise redit les pj, et resendAsk la redit alors.
      if (p.entry) { toPhone(p.entry, { k: 'ask', id }); p.entry.askDone = id }
    }

    // Fin de manche, quelle qu'elle soit : chaque demande encore ouverte se ferme (§13.2).
    function closeAsks(r) {
      for (const p of r.players) closeAsk(p)
      hideLocalAsk()
    }

    // Comme l'écran privé : une manette qui revient en pleine manche retrouve la demande qui l'attend.
    // La fermeture manquée passe d'abord, à toute phase : une nouvelle demande au même id rouvre alors un panneau neuf.
    function resendAsk(entry) {
      if (!entry || entry.kind !== 'phone') return
      if (entry.askDone && toPhone(entry, { k: 'ask', id: entry.askDone })) entry.askDone = null
      const r = S.round
      const p = r && r.phase === 'playing' ? r.players.find((q) => q.entry === entry) : null
      if (p && p.ask) toPhone(entry, askMessage(p.ask))
    }

    // §13.2 : une réponse ne va au jeu que d'un siège qui joue la manche et pour sa demande ouverte ; le relais l'a déjà
    // filtrée (G1, longueur, débit) et le noyau la nettoie encore.
    function onPhoneText(rpid, id, s) {
      const r = S.round
      const entry = byRpid(rpid)
      if (!r || r.phase !== 'playing' || !entry || typeof s !== 'string' || !Number.isInteger(id)) return
      const p = r.players.find((q) => q.entry === entry)
      if (p && p.ask && p.ask.id === id) post('text', { pid: p.id, id, s: s.slice(0, 120) })
    }

    // Siège local : le même panneau que sur une manette, par-dessus le jeu ; commandes relâchées tant qu'il est ouvert.
    function showLocalAsk(p, ask) {
      cancel(S.askTimer)
      S.localAsk = { pid: p.id, id: ask.id, max: ask.max, sent: false }
      ui.askText.textContent = ask.text || 'À toi d’écrire'
      ui.askInput.maxLength = ask.max
      ui.askInput.value = ''
      ui.askInput.disabled = false
      ui.askSend.disabled = false
      ui.askSend.textContent = 'Envoyer'
      ui.ask.style.setProperty('--me', styled(p.color))
      ui.ask.classList.remove('hidden')
      renderLocalAskCount()
      updateLocalPad()
      if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(30)
    }

    function hideLocalAsk() {
      cancel(S.askTimer)
      if (!S.localAsk && ui.ask.classList.contains('hidden')) return
      S.localAsk = null
      ui.ask.classList.add('hidden')
      if (document.activeElement === ui.askInput) ui.askInput.blur()
      updateLocalPad()
    }

    function renderLocalAskCount() {
      const a = S.localAsk
      ui.askCount.textContent = a ? ui.askInput.value.length + ' / ' + a.max : ''
    }

    // Le texte va droit au jeu, sans relais ; c'est la fermeture de la demande par le noyau qui retire le panneau. Sans
    // elle (réponse vide une fois nettoyée), le champ se rouvre.
    function sendLocalAnswer() {
      const a = S.localAsk
      const text = a ? ui.askInput.value.replace(/\s+/g, ' ').trim().slice(0, a.max) : ''
      if (!a || a.sent || !text || !S.round || S.round.phase !== 'playing') return
      a.sent = true
      ui.askInput.disabled = true
      ui.askSend.disabled = true
      ui.askSend.textContent = 'Envoyé'
      post('text', { pid: a.pid, id: a.id, s: text })
      S.askTimer = later(() => {
        if (S.localAsk !== a) return
        a.sent = false
        ui.askInput.disabled = false
        ui.askSend.disabled = false
        ui.askSend.textContent = 'Envoyer'
      }, ASK_RETRY_MS)
    }

    /* ---------- Siège local : jouer sur le téléphone qui héberge (PROTOCOL §9.4) ---------- */

    // Un téléphone, pas une TV ni un ordinateur : pointeur tactile et petit écran.
    function narrowTouchScreen() {
      const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
      return coarse && Math.min(window.screen.width, window.screen.height) <= NARROW_SCREEN_MAX_PX
    }

    const localPlayer = (r) => (r ? r.players.find((p) => p.entry && p.entry.kind === 'local') || null : null)

    // Les commandes vont droit au noyau, sans passer par le relais, sous la forme d'une entrée de manette [x, y, masque].
    function sendLocalInput(id, s) {
      if (!S.round) return
      let mask = 0
      for (const [name, bit] of Object.entries(BUTTON_BITS)) if (s[name]) mask |= bit
      post('input', { pid: id, s: [clampInt(s.x, -AXIS_MAX, AXIS_MAX), clampInt(s.y, -AXIS_MAX, AXIS_MAX), mask] })
    }

    function mountLocalPad(r) {
      const p = localPlayer(r)
      if (!p || S.pad || !globalThis.ArcadianPad) return
      ui.localPad.style.setProperty('--me', styled(p.color))
      ui.localPad.classList.remove('hidden')
      S.pad = globalThis.ArcadianPad.mount(ui.localPad, S.meta.controls, (s) => sendLocalInput(p.id, s))
      updateLocalPad()
    }

    // Commandes grisées hors du jeu, en pause, et au tour par tour hors du tour du siège local (coup joué compris).
    // Désactivé, le composant relâche tout d'un seul appel neutre : aucune touche ne reste enfoncée pour le jeu.
    function updateLocalPad() {
      if (!S.pad) return
      const r = S.round
      const p = localPlayer(r)
      // §13.2 : tant que le panneau de saisie est ouvert, les commandes sont relâchées et désactivées.
      const live = Boolean(p && r.phase === 'playing' && !S.paused && !S.localAsk)
      const myTurn = !TURN_MODES.includes(S.meta.mode) || Boolean(live && r.turn && (r.turn.id === p.id || r.turn.id === 'all'))
      S.pad.setEnabled(live && myTurn)
    }

    function unmountLocalPad() {
      if (S.pad) S.pad.destroy()
      S.pad = null
      ui.localPad.classList.add('hidden')
    }

    /*
     * NOTE 2026-11 (§17.1, reprise 42) : une surface plate écoute resize sur la page. Remplacée sans destroy(), elle
     *   garderait son écouteur et redimensionnerait encore le canvas que la suivante reprend. Noyau sans destroy() : on
     *   retire l'écouteur qu'elle expose (fit), le seul qu'elle pose ; une surface qui n'a ni l'un ni l'autre est lâchée.
     */
    function dropLocalSurface() {
      const s = S.localSurface
      S.localSurface = null
      if (!s) return
      try {
        if (typeof s.destroy === 'function') s.destroy()
        else if (typeof s.fit === 'function') window.removeEventListener('resize', s.fit)
      } catch { /* surface déjà démontée */ }
    }

    // L'écran privé du siège local, dans un coin de cet écran : c'est son téléphone, personne d'autre ne le regarde.
    function showLocalScreen(pic) {
      const K = globalThis.ArcadianKernel
      const visible = Boolean(pic) && typeof K.paintPhone === 'function' && Boolean(K.PHONE)
      ui.localScreen.classList.toggle('hidden', !visible)
      if (!visible) { S.localPic = ''; return }
      // La surface se cale sur sa boîte au moment où elle naît : elle naît donc une fois la boîte affichée.
      // §17.1 : le noyau choisit la surface d'après le rendu du jeu ; il ne lit de la définition que render, que la page
      // connaît par la fiche (le jeu lui-même ne tourne que dans l'iframe). Noyau d'avant la v1.7 : surface pixel.
      if (!S.localSurface) {
        const surface = typeof K.surfaceFor === 'function'
          ? K.surfaceFor({ render: S.meta && S.meta.render === 'flat' ? 'flat' : undefined }, ui.localCanvas, K.PHONE.W, K.PHONE.H)
          : K.CanvasSurface(ui.localCanvas, K.PHONE.W, K.PHONE.H)
        // NOTE 2026-11 (§17.1) : une surface plate refait la mémoire de son canvas à chaque redimensionnement, ce qui
        //   l'efface ; elle rappelle onfit, et la dernière image se redessine. Une surface d'un jeu d'avant ne l'appelle pas.
        surface.onfit = () => {
          if (S.localSurface !== surface || !S.localPic) return
          try { K.paintPhone(surface, S.localPic) } catch { /* image refusée : la suivante la remplace */ }
        }
        S.localSurface = surface
      }
      S.localPic = pic
      K.paintPhone(S.localSurface, pic)
    }

    /* ---------- Miroir : l'écran commun sur les téléphones (PROTOCOL §9.3) ---------- */

    // Sans le module d'émission, la salle ne déclare pas mirror et les manettes ne proposent pas de voir le jeu.
    // §14.6 : getBuffered dit ce qui attend sur le WebSocket ; l'émission suspend sa pompe au-delà de 64 Ko, pour que
    // phases, écrans privés et demandes de saisie ne restent pas derrière une synchronisation.
    // §14.7 : direct fait aussi partir chaque bande par le canal 'mir' des sièges qui l'ont ouvert. S.direct est lu à
    // chaque appel : il naît après le feed, reste null lien éteint, et un direct-link.js sans mir laisse tout au relais.
    function createFeed() {
      const lib = globalThis.ArcadianMirrorFeed
      if (!lib || typeof lib.create !== 'function') return null
      const direct = {
        ready: (pid) => Boolean(S.direct && typeof S.direct.mirReady === 'function' && S.direct.mirReady(pid)),
        send: (pid, d) => Boolean(S.direct && typeof S.direct.mir === 'function' && S.direct.mir(pid, d)),
      }
      return lib.create({ post, send: (msg) => send(msg), getSync: mirrorSync, getBuffered: () => (S.link && Number(S.link.buffered)) || 0, direct })
    }

    /* ---------- Lien direct manette-écran (PROTOCOL §14) ---------- */

    // §14.1 : ?direct= l'emporte sur ARCADIAN.DIRECT ; il faut aussi le module et un navigateur qui a RTCPeerConnection.
    function directWanted() {
      const lib = globalThis.ArcadianDirect
      const cfg = window.ARCADIAN || {}
      const on = typeof source.direct === 'boolean' ? source.direct : cfg.DIRECT === true
      if (!on || !lib || typeof lib.host !== 'function' || typeof lib.supported !== 'function') return false
      try { return lib.supported() === true } catch { return false }
    }

    // Le canal ne porte que des entrées, déjà filtrées par numéro ; elles suivent le même chemin que celles du relais.
    // ICE_SERVERS vide : même réseau local seulement ; une adresse STUN ouvre aussi le lien à distance, l'adresse
    // publique de chacun allant à l'autre (§14.4). Jamais de TURN.
    function createDirect() {
      try {
        return globalThis.ArcadianDirect.host({
          send: (pid, d) => send({ t: 'rtc', pid, d }),
          onInput: (pid, s) => onPhoneInput(pid, s),
          iceServers: iceList(window.ARCADIAN || {}),
        }) || null
      } catch { return null }
    }

    // §14.1 : des adresses STUN seulement, ICE_MAX au plus, chacune en { urls } sans identifiants ; une adresse TURN ou
    // tout autre schéma est écarté même si la configuration en portait une par erreur. NOTE 2026-11 : le motif s'écrit
    // stun[:] pour qu'aucune adresse STUN n'apparaisse hors de config.js (contrôle par grep, comme controller.js).
    function iceList(cfg) {
      const out = []
      const list = cfg && Array.isArray(cfg.ICE_SERVERS) ? cfg.ICE_SERVERS : []
      for (const server of list) {
        const urls = typeof server === 'string' ? [server] : server && typeof server === 'object' ? [].concat(server.urls) : []
        for (const url of urls) {
          const u = typeof url === 'string' ? url.trim() : ''
          if (out.length < ICE_MAX && /^stun[:]\S+$/i.test(u)) out.push({ urls: u })
        }
      }
      return out
    }

    // Une API d'avant la v1.7 (sans seat) ou une exception : le téléphone est montré « Par Internet ».
    function seatOf(rpid) {
      if (!S.direct || typeof S.direct.seat !== 'function') return null
      try { return S.direct.seat(rpid) || null } catch { return null }
    }

    // « Lien direct… » pendant NET_GRACE_MS depuis l'arrivée du téléphone ou son hello, « Par Internet » ensuite tant
    // qu'aucun canal n'est ouvert ; rien pour un téléphone déconnecté (sa carte dit déjà « Reconnexion… »).
    // NOTE 2026-11 (décision A du propriétaire, 2026-11-29) : rien non plus quand le lien direct est éteint pour la
    // salle (DIRECT à false sans ?direct=1, ou ?direct=0) : « Par Internet » en orange sur chaque carte y passait pour
    // une panne, alors que c'est le fonctionnement normal. L'état n'apparaît que lien allumé.
    function linkState(entry, now) {
      if (!entry.on || !S.direct) return { key: 'off', text: '' }
      const seat = seatOf(entry.rpid)
      if (seat && seat.open) {
        const rtt = Number.isFinite(seat.rtt) ? ' · ' + Math.max(1, Math.round(seat.rtt)) + ' ms' : ''
        return { key: 'direct', text: 'Direct' + rtt }
      }
      if (!S.netSeen.has(entry.rpid)) S.netSeen.set(entry.rpid, now)
      const since = S.netHello.has(entry.rpid) ? S.netHello.get(entry.rpid) : S.netSeen.get(entry.rpid)
      return now - since < NET_GRACE_MS ? { key: 'trying', text: 'Lien direct…' } : { key: 'relay', text: 'Par Internet' }
    }

    // aria-live off : la liste des joueurs annonce les arrivées, pas l'aller-retour qui change chaque seconde. Vide, la
    // pastille reste dans la carte, cachée : tickNet la remplit sur place si le téléphone se reconnecte.
    function linkTag(entry) {
      const state = linkState(entry, Date.now())
      return el('span', { class: 'host-player__link', 'data-net': state.key, 'aria-live': 'off', hidden: !state.text, text: state.text })
    }

    // NOTE 2026-11 : l'état s'écrit sur place dans chaque carte (textContent) ; jamais par renderPlayers, qui referait
    // la liste, rejouerait l'animation is-new et fermerait une confirmation de retrait ouverte.
    function tickNet() {
      if (S.destroyed) return
      const now = Date.now()
      const phones = S.roster.filter((p) => p.kind === 'phone')
      const here = new Set(phones.map((p) => p.rpid))
      for (const map of [S.netHello, S.netSeen]) for (const rpid of [...map.keys()]) if (!here.has(rpid)) map.delete(rpid)
      let stuck = 0
      for (const entry of phones) {
        const state = linkState(entry, now)
        if (state.key === 'direct') S.netHello.delete(entry.rpid)
        else if (entry.on && S.netHello.has(entry.rpid) && now - S.netHello.get(entry.rpid) >= NET_GRACE_MS) stuck++
        const tag = ui.players.querySelector('[data-key="' + entry.key + '"] .host-player__link')
        if (tag && tag.textContent !== state.text) { tag.textContent = state.text; tag.dataset.net = state.key; tag.hidden = !state.text }
      }
      const alert = !stuck ? '' : (stuck === 1 ? 'Un téléphone passe par Internet : connectez-le' : stuck + ' téléphones passent par Internet : connectez-les')
        + ' au Wi-Fi de cet écran (pas le réseau invité).'
      if (ui.rosterNet.textContent !== alert) ui.rosterNet.textContent = alert
      ui.rosterNet.classList.toggle('hidden', !alert)
      if (ui.net) renderNetPanel(phones)
    }

    // ?net=1 (§14.6) : relevé de l'essai réel (docs/ESSAI-REEL.md) : aller-retour de cet écran au relais, compteurs du
    // lien direct, ceux du miroir par le canal (§14.7, utiles à l'essai d'une partie sans grand écran), puis par
    // téléphone le chemin du canal (host : même réseau ; srflx ou prflx : par STUN), son aller-retour, son avance
    // médiane sur la copie du relais et, s'il est ouvert, son canal 'mir'.
    function renderNetPanel(phones) {
      const read = (o) => { try { return o && typeof o.stats === 'function' ? o.stats() : null } catch { return null } }
      const st = read(S.direct)
      // Lien direct éteint : aucun canal, les compteurs du flux resteraient à zéro sans rien apprendre.
      const src = { link: st, feed: S.direct ? read(S.feed) : null }
      const ms = (v) => (Number.isFinite(v) ? Math.round(v) + ' ms' : '–')
      const counts = st ? NET_STATS.filter(([k]) => Number.isFinite(st[k])).map(([k, label]) => label + ' ' + st[k]).join(' · ') : ''
      const mirror = NET_MIRROR.filter(([s, k]) => src[s] && Number.isFinite(src[s][k]))
        .map(([s, k, label]) => label + ' ' + src[s][k]).join(' · ')
      const rows = phones.map((p) => {
        const seat = seatOf(p.rpid)
        const how = seat && seat.open ? 'chemin ' + (seat.path || '?') + ' · aller-retour ' + ms(seat.rtt) + ' · avance ' + ms(seat.lead)
          + (seat.mir === true ? ' · miroir par le canal' : '') : 'par le relais'
        return el('li', null, p.name + ' · ' + how)
      })
      ui.net.textContent = ''
      ui.net.append(el('p', null, 'Relais : ' + ms(S.relayRtt) + (S.direct ? '' : ' · lien direct éteint')))
      if (counts) ui.net.append(el('p', null, counts))
      if (mirror) ui.net.append(el('p', null, 'Miroir par le canal : ' + mirror))
      ui.net.append(el('ul', null, rows))
    }

    // Après buildShell : conseil Wi-Fi selon le lien direct de cet écran, relevé ?net=1, relecture chaque seconde.
    function startNet() {
      ui.joinNet.classList.toggle('hidden', !S.direct)
      if (source && source.net) {
        ui.net = el('div', { class: 'host-net', 'aria-hidden': 'true' })
        root.append(ui.net)
      }
      S.netTimer = setInterval(tickNet, NET_TICK_MS)
    }

    // NOTE 2026-11 : un relais qui se réveille peut répondre room en pleine manche (siège local) ; la page figerait alors
    // en jeu. §14.2 : jamais en manche, setPhase le retente au salon ou au podium.
    function warmDirect() {
      if (!S.direct || S.warmed || !between()) return
      S.warmed = true
      try { globalThis.ArcadianDirect.warm() } catch { /* la première négociation paiera ce coût */ }
    }

    // Ce qu'il faut à un téléphone pour rejouer la manche en cours : le source du jeu (pas le code de la salle) et le
    // begin du bac à sable. PROTOCOL 9.3 : le miroir fabrique son propre bac à sable avec ce source.
    function mirrorSync() {
      const r = S.round
      return r && r.cfg && S.sources ? { code: S.sources.game, cfg: r.cfg } : null
    }

    /* ---------- Tour par tour (SPEC §12, PROTOCOL §8.2 et §9.1) ---------- */

    // Le noyau annonce chaque début de tour, y compris quand le même joueur rejoue, et pid nul quand un coup entre en
    // résolution (§9.1). Le message vient d'un code tiers : il ne compte que pour un jeu que la fiche du serveur déclare
    // au tour par tour, et pour un joueur de la manche. pid 'all' ouvre une phase tous ensemble (§10.2), que seul un
    // jeu déclaré mixed peut ouvrir.
    // v1.7 (turn.order, a.holdTurn) : info.dir (1 ou -1) au premier tour d'une manche en ordre tiré, info.held pendant
    // un chrono figé ; l'annonce qui suit un gel, sans held, relance le même tour au temps restant.
    function onTurn(pid, seconds, info) {
      const r = S.round
      if (!r || !TURN_MODES.includes(S.meta.mode) || isCrowd() || r.phase === 'over') return
      const held = Boolean(info && info.held === true)
      const dir = info && (info.dir === 1 || info.dir === -1) ? info.dir : 0
      const before = r.turn
      if (pid === null) r.turn = { id: null }
      else if (pid === 'all') {
        if (S.meta.mode !== 'mixed') return
        r.turn = timedTurn('all', seconds, held, before)
      } else {
        const p = roundPlayer(pid)
        if (!p) return
        r.turn = timedTurn(p.id, seconds, held, before)
      }
      // Le noyau redit dir à chaque annonce du premier tour (gel, dégel, tour raccourci) ; seul le premier dit de la manche
      // est neuf. Entre deux manches d'un match, l'annonce sans personne (pid nul) sépare les deux tirages.
      if (dir && r.turn.id !== null) r.turn.dirSaid = true
      if (dir && !(before && before.dirSaid)) {
        r.turnDir = dir
        r.dirFresh = true
        r.dirShownAt = performance.now()
      }
      renderTurnSign()
      updateLocalPad()
      if (r.phase === 'playing') announceTurn(r)
    }

    // Une phase tous ensemble a les mêmes bornes qu'un tour, 3 à 30 s (SPEC §12, M13) : une seule horloge pour les deux.
    // NOTE 2026-11 (a.holdTurn) : un gel, et le dégel qui le suit pour le même tour, disent le temps restant, qui peut
    // tomber sous 3 s ou porter des dixièmes ; il n'est borné qu'à 0 et au plafond, sinon le chrono remonterait à 3 s.
    function timedTurn(id, seconds, held, before) {
      const resume = Boolean(before && before.held && before.id === id)
      const length = (held || resume) && Number.isFinite(seconds)
        ? Math.max(0, Math.min(TURN_SECONDS.max, Math.round(seconds * 10) / 10))
        : clampInt(Number.isFinite(seconds) ? seconds : turnLength(S.meta), TURN_SECONDS.min, TURN_SECONDS.max)
      const turn = { id, seconds: length, startedAt: performance.now(), pausedMs: S.round.pausedMs }
      if (held) turn.held = true
      return turn
    }

    // NOTE 2026-11 : l'image du jeu ne remplit pas toujours sa boîte : le noyau la cadre par un facteur entier en pixels
    // physiques pour un jeu pixel (CanvasSurface), fractionnaire pour un jeu plat (FlatCanvasSurface, §17.1). Posé en
    // fractions de la boîte, le signe sortait de l'image et couvrait le pseudo du dernier joueur : il suit le même calcul.
    function placeTurnSign() {
      const bw = ui.screen.clientWidth
      const bh = ui.screen.clientHeight
      if (!bw || !bh) return
      let k = Math.min(bw / 320, bh / 180)
      const dpr = window.devicePixelRatio || 1
      if (!(S.meta && S.meta.render === 'flat') && Math.floor(k * dpr) >= 1) k = Math.floor(k * dpr) / dpr
      const style = ui.turnSign.style
      style.setProperty('--ts-k', k.toFixed(3) + 'px')
      style.setProperty('--ts-top', ((bh - 180 * k) / 2 + 14 * k).toFixed(1) + 'px')
      style.setProperty('--ts-right', ((bw - 320 * k) / 2).toFixed(1) + 'px')
    }

    // Signe de l'écran (v1.7), sous le bandeau du jeu, du côté des joueurs : flèche du sens du tour pour toute la manche
    // en ordre tiré, grossie 3 s quand il vient d'être tiré ; barres de pause tant que le jeu fige le chrono.
    function renderTurnSign() {
      const r = S.round
      const live = Boolean(r && r.phase !== 'over' && r.turn)
      const dir = live ? r.turnDir || 0 : 0
      const held = Boolean(live && r.turn.held)
      ui.turnSign.classList.toggle('hidden', !dir && !held)
      ui.turnArrow.textContent = dir === 1 ? '→' : dir === -1 ? '←' : ''
      ui.turnArrow.title = dir === 1 ? 'Sens du tour : normal, dans l’ordre des places' : dir === -1 ? 'Sens du tour : inverse' : ''
      ui.turnHold.classList.toggle('hidden', !held)
      if (dir || held) placeTurnSign()
      const fresh = Boolean(dir && r.dirShownAt && performance.now() - r.dirShownAt < TURN_DIR_FRESH_MS)
      ui.turnSign.classList.toggle('is-fresh', fresh)
      if (fresh) {
        cancel(r.dirTimer)
        r.dirTimer = later(() => { if (S.round === r) renderTurnSign() }, TURN_DIR_FRESH_MS - (performance.now() - r.dirShownAt) + 20)
      }
    }

    // NOTE 2026-11 : un jeu qui rejoue à chaque pas (a.keepTurn) annoncerait 60 tours par seconde, et le relais coupe
    // une connexion au-delà de 60 messages/s. Les annonces sont espacées ; la dernière part toujours, avec le tour à jour.
    function announceTurn(r) {
      if (r.turnTimer) return
      const wait = Math.max(0, (r.turnSentAt || 0) + TURN_ANNOUNCE_GAP_MS - performance.now())
      r.turnTimer = later(() => {
        r.turnTimer = 0
        r.turnSentAt = performance.now()
        if (S.round === r && r.phase === 'playing') announcePhase()
      }, wait)
    }

    // data.turn de la phase « playing » : pid est celui du relais, que la manette a reçu dans « joined » (null pour
    // un robot ou le siège local) ; seconds est le temps qui reste dans ce tour, la durée entière à son début.
    // Coup en résolution : { pid: null } seul, sans nom, et la manette affiche « COUP JOUÉ » (§9.1). Phase tous
    // ensemble : { all: true, seconds }, et la manette affiche « TOUS ENSEMBLE ! », commandes actives (§10.2).
    function turnData() {
      const r = S.round
      if (!r || !r.turn || r.phase !== 'playing') return null
      const turn = turnCore(r)
      // v1.7 : dir part une fois par manche, dans la première phase envoyée après son tirage (announcePhase l'éteint) ;
      // held tant que le jeu fige le chrono. Absents sinon : un jeu d'avant envoie les mêmes données qu'avant.
      if (r.dirFresh && r.turnDir && r.turn.id !== null) turn.dir = r.turnDir
      if (r.turn.held) turn.held = true
      return turn
    }

    function turnCore(r) {
      if (r.turn.id === null) return { pid: null }
      if (r.turn.id === 'all') return { all: true, seconds: turnSecondsLeft(r) }
      const p = r.players[r.turn.id]
      const pid = p.entry && p.entry.kind === 'phone' ? p.entry.rpid : null
      return { pid, name: p.name, color: styled(p.color), seconds: turnSecondsLeft(r) }
    }

    // Horloge de l'hôte, pauses déduites : le noyau fige le chrono du tour pendant la pause, l'hôte fait de même.
    // Chrono figé par le jeu (a.holdTurn) : le temps dit au gel ne bouge plus jusqu'au dégel.
    function turnSecondsLeft(r) {
      if (r.turn.held) return r.turn.seconds
      const now = S.paused ? r.pausedAt : performance.now()
      const spentMs = now - r.turn.startedAt - (r.pausedMs - r.turn.pausedMs)
      return Math.max(0, Math.round(r.turn.seconds * 10 - spentMs / 100) / 10)
    }

    // Les horloges de pause sont mises à jour avant l'annonce : le tour en cours y est calculé.
    function setPaused(on) {
      const r = S.round
      if (!r || r.phase !== 'playing' || S.paused === on) return
      S.paused = on
      if (on) r.pausedAt = performance.now()
      else r.pausedMs += performance.now() - r.pausedAt
      post('pause', { on })
      setPhase('playing')
      ui.pause.classList.toggle('hidden', !on)
      if (on) ui.resume.focus()
      else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur()
      updateLocalPad()
      updateTools()
    }

    function stopRoundTimers() {
      const r = S.round
      // v1.7 : le signe du tour (sens, pause) ne survit pas à la manche ; startRound repart sans lui.
      if (ui.turnSign) ui.turnSign.classList.add('hidden')
      if (r) for (const key of ['begunTimer', 'countTimer', 'goTimer', 'restartTimer', 'turnTimer', 'dirTimer']) cancel(r[key])
    }

    function hideOverlays() {
      for (const node of [ui.pause, ui.podium, ui.crash]) node.classList.add('hidden')
    }

    // Toute fin de manche passe par ici (retour au salon, rejouer, plantage) : écrans privés effacés, commandes du siège
    // local retirées, spectateurs du miroir prévenus.
    function endRound() {
      stopRoundTimers()
      const r = S.round
      // §13.2 : les demandes de saisie encore ouvertes se ferment ; §12.3 : une manche arrêtée en route fait aussi
      // tourner le banc (une seule fois : onEnd l'a peut-être déjà fait).
      if (r) {
        clearScreens(r)
        closeAsks(r)
        if (r.phase !== 'begin') rotateBench(r)
        // §18.4 : une manche abandonnée avant sa fin ne coûte rien ; les mises débitées au départ sont rendues.
        if (r.phase !== 'over') refundStakes(r)
      }
      S.round = null
      S.paused = false
      unmountLocalPad()
      if (S.feed) S.feed.roundStopped()
      hideOverlays()
      showCount('', '')
      // Les téléphones partis pendant la manche quittent le salon maintenant.
      // Le pid d'un partant que porte déjà un nouveau venu reste à celui-ci (ordre, banc, lien direct).
      for (const p of S.roster) if (p.left && !byRpid(p.rpid)) forgetPhone(p.rpid)
      S.roster = S.roster.filter((p) => !p.left)
      assignColors()
      // v1.8 : la musique du podium s'arrête avec la manche, même si aucune vue ne suit (départ refusé).
      refreshMusic()
      updateTools()
    }

    function backToLobby() {
      if (S.round && S.round.phase !== 'over') post('stop')
      endRound()
      if (source.preview) return restartPreview()
      // §18 (v1.8) : tout le monde a déjà scanné ; l'avant-partie reprend à l'étape qui suit l'accueil (le mode, s'il y en a).
      S.step = stepFrom('accueil', 1) || 'pret'
      showLobby()
    }

    // Une erreur peut laisser le jeu dans un état incohérent : la manche suivante repart d'une iframe neuve.
    function crash(detail, frame) {
      endRound()
      setLocked(false)
      setPhase('lobby')
      createFrame()
      ui.crash.textContent = ''
      const close = () => { ui.crash.classList.add('hidden'); if (source.preview) restartPreview(); else showLobby() }
      ui.crash.append(el('div', 'host-crash__box card',
        el('h2', { class: 'title-lg neon-pink', text: 'Le jeu a planté' }),
        el('p', 'host-crash__text', 'La manche est interrompue : le jeu a rencontré une erreur' + (frame ? ' au pas ' + frame : '') + '. Les joueurs restent dans le salon.'),
        el('pre', 'host-crash__detail', detail),
        el('div', 'host-crash__actions', ui.crashOk = button(source.preview ? 'Recommencer' : 'Retour au salon', 'btn--primary btn--lg', close))))
      setView('game')
      ui.crash.classList.remove('hidden')
      ui.crashOk.focus()
    }

    // Aperçu du Studio (PROTOCOL §9.5) : des robots, le code pour rejoindre avec un téléphone (coin « Manette ») et, sur
    // un téléphone, un siège local. La manche démarre sans attendre personne dès que l'effectif minimum est là.
    function startPreview() {
      if (S.solo) addLocalSeat(true)
      const pl = S.meta.players
      if (S.meta.hasBot && !isCrowd()) {
        const want = Math.min(pl.max, Math.max(pl.min, 2))
        for (let i = 0; i < pl.max && seats() < want; i++) addBot(true)
      }
      ui.restartTool.classList.remove('hidden')
      if (seats() < pl.min) showLobby()
      else startRound()
    }

    function restartPreview() {
      if (S.round) {
        if (S.round.phase !== 'over') post('stop')
        endRound()
      }
      // §17.9 : les robots d'appoint en place partent au départ ; seuls comptent ceux du plan (nextSeats).
      if (nextSeats() < S.meta.players.min) return showLobby()
      if (S.frameState === 'ready') startRound()
      else S.pendingStart = true
    }

    /* ---------- Soirée gardée : un seul code toute la soirée (demande du propriétaire, 2026-11-14) ---------- */

    // Cet écran tient la soirée : il la publie à chaque salle, arrivée ou départ, et toutes les minutes, pour que le
    // bandeau du site la sache vivante (elle expire après KEEP_TTL_MS sans nouvelle).
    function holdSoiree() {
      S.keep = true
      keepSoiree()
      if (!S.keep) return
      syncAddress()
      renderJoinMode()
      if (!S.keepTimer) {
        const beat = () => { S.keepTimer = later(beat, KEEP_BEAT_MS); keepSoiree() }
        S.keepTimer = later(beat, KEEP_BEAT_MS)
      }
    }

    // Cet écran ne tient plus la soirée (un autre onglet l'a reprise, ou en garde une autre) : il n'écrit plus rien.
    function releaseSoiree() {
      S.keep = false
      cancel(S.keepTimer)
      S.keepTimer = 0
      S.endAsk = false
      renderJoinMode()
    }

    // `date` : dernier contact avec le relais (KEEP_TTL_MS en part). Un autre onglet qui garde une autre soirée ne se
    // fait pas écraser ; seule celle que cet écran a lue ou écrite (keptCode) peut être remplacée par la sienne.
    function keepSoiree() {
      if (!S.keep || !S.room || S.ending) return
      const held = keeper.code()
      if (held && held !== S.room.code && held !== S.keptCode) return releaseSoiree()
      const phones = S.roster.filter((p) => p.kind === 'phone' && !p.left).slice(0, PARTY_SEATS)
      // Format lu par le bandeau du site (web/js/chrome.js) : date en millisecondes, joueurs en liste.
      keeper.write({
        code: S.room.code, secret: S.room.secret, date: S.linkUp ? Date.now() : S.downAt || Date.now(), count: phones.length,
        joueurs: phones.map((p) => ({ name: p.name, color: typeof p.color === 'string' ? p.color : '' })),
        game: S.meta ? String(S.meta.title).slice(0, 48) : '',
        bans: S.bans.slice(-KEEP_BANS),
      })
      S.keptCode = S.room.code
    }

    // §12.6, règle 5 : pl.ban, nonce d'un joueur retiré, gardé avec la soirée et redit dans resume.bans (onLinkOpen).
    function noteBan(ban) {
      if (!S.party || typeof ban !== 'string' || !BAN_RE.test(ban) || S.bans.includes(ban)) return
      S.bans = S.bans.concat(ban).slice(-KEEP_BANS)
      keepSoiree()
    }

    // L'adresse suit le jeu en place (diagnostic du 2026-11-14) : un rechargement reprend la soirée sur ce jeu, jamais
    // sur un ?g= périmé ; ?nouvelle=1 et ?fin=1 ne servent qu'une fois.
    function syncAddress(bare) {
      if (!window.history || typeof window.history.replaceState !== 'function') return
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('nouvelle')
        url.searchParams.delete('fin')
        const slug = !bare && S.meta && S.card && typeof S.card.slug === 'string' ? S.card.slug : ''
        if (slug) url.searchParams.set('g', slug)
        else url.searchParams.delete('g')
        if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url.href)
      } catch { /* adresse laissée telle quelle */ }
    }

    // Fin de la soirée : le relais dit bye « ended » à chacun, hôte compris, ferme la salle puis ce lien (onLinkClose,
    // afterEnd). Un relais d'avant ne connaît pas end et répond sans fermer : l'écran retire alors lui-même chaque
    // téléphone et conclut. Lien tombé entre-temps : rien n'est conclu, la fin repart à la reconnexion (onRoom).
    function sendEnd() {
      send({ t: 'end' })
      cancel(S.endTimer)
      S.endTimer = later(() => {
        if (!S.ending) return
        if (!S.linkUp) return endPending()
        for (const p of S.roster) if (p.kind === 'phone' && !p.left) send({ t: 'kick', pid: p.rpid })
        afterEnd()
      }, END_WAIT_MS)
    }

    // mode : 'close' (terminer) ou 'new' (terminer, puis ouvrir une autre soirée).
    // NOTE 2026-11 (relecture de robustesse) : relais injoignable, l'écran annonçait « Les téléphones ont été prévenus »
    //   et effaçait le secret, alors que la salle restait ouverte 15 min. Le secret ne s'efface plus qu'à l'accusé du
    //   relais (afterEnd) ; d'ici là l'écran le dit, et la fin repart dès que le client se reconnecte (onRoom).
    function endSoiree(mode) {
      if (S.ending) return
      S.ending = mode
      S.endCode = S.room ? S.room.code : ''
      S.endAsk = false
      renderJoinMode()
      if (S.linkUp && S.room) sendEnd()
      else S.endTimer = later(endPending, END_WAIT_MS)
    }

    function endPending() {
      if (!S.ending) return
      const text = 'Le relais ne répond pas : la soirée n’est pas encore terminée. Nouvel essai dès son retour…'
      if (S.view === 'loading') ui.loadingText.textContent = text
      else showBanner(text)
    }

    // La salle est fermée : plus de téléphones ni de lien. Le lien remplacé se tait (openRelay) ; 'new' en rouvre un.
    function afterEnd() {
      const mode = S.ending
      if (!mode) return
      cancel(S.endTimer)
      cancel(S.keepTimer)
      S.keepTimer = 0
      S.keep = false
      // keeper.clear sans code effacerait n'importe quelle soirée : seulement celle qui finit, sous son ancien code ou
      // sous celui que le relais vient de donner.
      for (const code of [S.endCode, S.room && S.room.code]) if (code) keeper.clear(code)
      S.endCode = ''
      const old = S.link
      Object.assign(S, { link: null, linkUp: false, room: null, everUp: false, gameSent: null, ackedId: '', ending: null })
      if (old) { try { old.close() } catch { /* déjà fermé */ } }
      for (const p of S.roster) if (p.kind === 'phone' && S.direct) S.direct.drop(p.rpid)
      S.roster = S.roster.filter((p) => p.kind !== 'phone')
      S.order = []
      S.bench = []
      S.ready.clear()
      S.told.clear()
      S.conns.clear()
      if (mode !== 'new') return showEnded('Les téléphones ont été prévenus. Merci d’avoir joué !')
      source.fresh = false
      ui.qr.innerHTML = ''
      ui.code.textContent = '····'
      renderPlayers()
      openRelay()
    }

    // Vue de fin, dans le cadre de la vue d'erreur, en vert : ce n'est pas une panne.
    function showEnded(text) {
      cancel(S.readyTimer)
      stopRoundTimers()
      teardownFrame()
      S.meta = null
      syncAddress(true)
      ui.error.classList.add('host-error--done')
      ui.errorTitle.textContent = 'Soirée terminée'
      ui.errorText.textContent = text
      ui.errorActions.textContent = ''
      ui.errorActions.append(el('a', { class: 'btn btn--primary', href: window.location.pathname, text: 'Nouvelle soirée' }),
        el('a', { class: 'btn', href: '/games.html', text: 'Voir les jeux' }))
      ui.mini.classList.add('hidden')
      setView('error')
    }

    // ?fin=<ticket> (bouton « Terminer » du bandeau du site) : la soirée gardée est reprise le temps de la terminer. Son
    // secret reste gardé tant que le relais n'a pas accusé la fin (afterEnd) : une page rechargée peut encore la finir.
    function endFromSite() {
      const kept = keepable() ? keeper.read() : null
      if (!kept) return showEnded('Aucune soirée n’est en cours sur cet ordinateur.')
      S.room = { code: kept.code, secret: kept.secret }
      S.endCode = kept.code
      S.ending = 'close'
      ui.loadingText.textContent = 'Fin de la soirée…'
      setView('loading')
      openRelay()
      S.endTimer = later(endPending, END_WAIT_MS * 3)
    }

    /* ---------- Soirée : classement de la soirée (PROTOCOL §16.5) ---------- */

    // Clé d'un siège : celle du salon (r + pid du relais, ou local), tant qu'il ne part pas ; un robot n'en a pas.
    const soireeKey = (entry) => (entry && entry.kind !== 'bot' && !entry.left && typeof entry.key === 'string' ? entry.key : '')
    const soireeStore = (code) => SOIREE_PREFIX + String(code).slice(0, 16)

    // Une nouvelle salle ouvre une nouvelle soirée et oublie l'ancienne, sessionStorage compris ; une salle retrouvée
    // après un rechargement relit la sienne. Ce qu'on relit est revérifié et borné, car toute page de l'origine y écrit.
    function openSoiree(code) {
      if (S.soiree && S.soiree.code !== code) {
        try { window.sessionStorage.removeItem(soireeStore(S.soiree.code)) } catch { /* rien à oublier */ }
      }
      let saved = null
      try { saved = JSON.parse(window.sessionStorage.getItem(soireeStore(code))) } catch { saved = null }
      const rows = (saved && Array.isArray(saved.rows) ? saved.rows : [])
        .filter((row) => row && typeof row.key === 'string' && row.key && row.key.length <= 24 && Number.isInteger(row.points) && row.points >= 0)
        .slice(0, SOIREE_KEEP)
        .map((row) => ({ key: row.key, name: String(row.name || '').slice(0, 24), color: typeof row.color === 'string' && /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : '', points: row.points, last: 0 }))
      const rounds = rows.length && saved && Number.isInteger(saved.rounds) && saved.rounds > 0 ? saved.rounds : 0
      S.soiree = { code, rounds, rows }
      renderSoiree()
    }

    function saveSoiree() {
      const s = S.soiree
      if (!s) return
      const data = { rounds: s.rounds, rows: s.rows.map((row) => ({ key: row.key, name: row.name, color: row.color, points: row.points })) }
      try { window.sessionStorage.setItem(soireeStore(s.code), JSON.stringify(data)) } catch { /* gardé en mémoire seulement */ }
    }

    function forgetSoiree(key) {
      const s = S.soiree
      const at = s ? s.rows.findIndex((row) => row.key === key) : -1
      if (at < 0) return
      s.rows.splice(at, 1)
      saveSoiree()
      renderSoiree()
    }

    // n participants classés, robots compris : la place k (dans l'ordre du résultat, égalités déjà départagées) vaut
    // n - k + 1 points. En coopération, une seule place pour tous : la première sur une victoire, la dernière sinon.
    // NOTE 2026-11 : une coopération sans issue déclarée compte comme une défaite (1 point chacun) : l'écart entre les
    // joueurs de la manche ne change pas, seul celui avec les absents. Rend true si la manche a compté.
    function scoreSoiree(ranking, finale) {
      if (!S.soiree || !S.party || isCrowd() || source.preview || source.kind === 'draft') return false
      const seen = new Set()
      const placed = ranking.filter((x) => !seen.has(x.p.id) && seen.add(x.p.id))
      const n = placed.length
      if (!n) return false
      const gained = new Map()
      placed.forEach((x, i) => {
        const key = soireeKey(x.p.entry)
        if (!key) return
        const place = finale.coop ? (finale.outcome === 'win' ? 1 : n) : i + 1
        let row = S.soiree.rows.find((y) => y.key === key)
        if (!row && S.soiree.rows.length >= SOIREE_KEEP) return
        if (!row) S.soiree.rows.push(row = { key, name: '', color: '', points: 0, last: 0 })
        Object.assign(row, { name: x.p.name, color: x.p.color, points: row.points + n - place + 1 })
        gained.set(key, n - place + 1)
      })
      for (const row of S.soiree.rows) row.last = gained.get(row.key) || 0
      S.soiree.rounds += 1
      saveSoiree()
      renderSoiree()
      return true
    }

    // Bloc « Soirée » : rang, pseudo à sa couleur (SPEC B6), points, +k de la dernière manche ; 8 lignes au plus.
    // Pseudo et couleur suivent le siège encore là ; tout par textContent.
    function soireeBoard() {
      const s = S.soiree
      if (!s || !s.rounds || !s.rows.length) return null
      const rows = s.rows.slice().sort((p, q) => q.points - p.points)
      const list = el('ol', 'host-soiree__list', rows.slice(0, SOIREE_SHOWN).map((row) => {
        const seat = S.roster.find((p) => p.key === row.key && !p.left)
        const li = el('li', 'host-soiree__row',
          el('span', 'host-soiree__rank', String(1 + rows.filter((y) => y.points > row.points).length)),
          el('span', 'host-soiree__name', (seat && seat.name) || row.name),
          el('span', 'host-soiree__points', plural(row.points, 'pt', 'pts')),
          row.last ? el('span', 'host-soiree__plus', '+' + row.last) : null)
        const color = (seat && seat.color) || row.color
        if (color) li.style.setProperty('--player', color)
        return li
      }))
      return el('section', { class: 'host-soiree', 'aria-label': 'Classement de la soirée' },
        el('div', 'host-soiree__head', el('h3', 'host-soiree__title', 'Soirée'), el('span', 'host-soiree__rounds', plural(s.rounds, 'manche', 'manches'))),
        list)
    }

    // En tête de la grille du catalogue, le même classement, dès la première manche classée.
    function renderSoiree() {
      if (!ui.partyBoard) return
      const board = soireeBoard()
      ui.partyBoard.textContent = ''
      if (board) ui.partyBoard.append(board)
      ui.partyBoard.classList.toggle('hidden', !board)
    }

    /* ---------- Fin de manche ---------- */

    function onEnd(result) {
      const r = S.round
      if (!r || r.phase === 'over' || r.phase === 'begin') return
      stopRoundTimers()
      r.phase = 'over'
      S.paused = false
      ui.pause.classList.add('hidden')
      updateLocalPad()
      showCount('', '')
      // §17.3 : manches gagnées de chacun (result.rounds), lues pour un jeu que la fiche déclare en match.
      const wins = S.meta.format === 'match' && result && result.rounds && typeof result.rounds === 'object' ? result.rounds : null
      const winsOf = (id) => (wins && Number.isInteger(wins[id]) ? clampInt(wins[id], 0, MATCH.max) : null)
      const ranking = (result && Array.isArray(result.ranking) ? result.ranking : [])
        .filter((x) => x && Number.isInteger(x.id) && r.players[x.id])
        .map((x) => ({ p: r.players[x.id], score: Math.max(0, Math.round(Number(x.score) || 0)), out: Boolean(x.out), award: cleanAward(x.award), wins: winsOf(x.id) }))
      const finale = roundFinale(result || {}, ranking)
      sendSaves(r, result)
      // §13.2 : plus de saisie après la manche ; §12.3 : le banc tourne avant la phase over, que suit le nouveau game.
      closeAsks(r)
      rotateBench(r)
      setLocked(false)
      // §16.4 : le titre de fin (a.award) part avec la ligne du classement et avec le score de chacun, s'il en a un.
      const withAward = (x, line) => (x.award ? Object.assign(line, { award: x.award }) : line)
      setPhase('over', Object.assign({ ranking: ranking.slice(0, 8).map((x) => withAward(x, { name: x.p.name, color: x.p.color, score: x.score })) }, finale.phone))
      ranking.forEach((x, i) => { if (x.p.entry) toPhone(x.p.entry, withAward(x, { k: 'score', score: x.score, rank: i + 1 })) })
      recordPlay(r)
      if (S.meta.format === 'survival') saveRecord(r, finale.best)
      // §16.5 : la manche compte pour le classement de la soirée avant que le podium ne le montre.
      const scored = scoreSoiree(ranking, finale)
      showPodium(ranking, result && result.reason, finale, scored)
      // v1.8 (§18.6) : la musique du podium du jeu, jouée par l'écran (le cadre n'en a pas le fichier).
      refreshMusic()
      updateTools()
      if (source.preview) r.restartTimer = later(() => restartPreview(), PREVIEW_RESTART_MS)
    }

    /*
     * PROTOCOL §17.5 : chaque nouvelle sauvegarde part vers la manette de son joueur, qui l'écrit au serveur, et sert
     * à la revanche. Seul un joueur connecté (S.saves le connaît) en reçoit une : un invité n'a rien à garder.
     * Une manette coupée à cet instant la reçoit à son retour (giveSave).
     */
    function sendSaves(r, result) {
      const saves = result && result.saves
      if (!S.meta.save) return
      const writers = r.writers || new Set()
      const settled = new Set()
      for (const [id, data] of Object.entries(saves && typeof saves === 'object' ? saves : {})) {
        const p = r.players[Number(id)]
        const entry = p && p.entry
        // NOTE 2026-11 (contre-relecture 9, n°3) : une seule sauvegarde par compte, celle de la place qui écrit
        // (debitStakes) ; la copie d'une autre place du même compte, sans la mise, effaçait la perte au serveur.
        if (!entry || entry.kind !== 'phone' || entry.left || !S.saves.has(entry.rpid) || !writers.has(entry)) continue
        const clean = cleanSave(data)
        if (!clean) continue
        settled.add(entry)
        giveSave(entry, clean)
        // Les autres places du même compte ne l'écrivent pas, mais leur profil (or, grade) la suit ; une sauvegarde
        // qu'elles devaient encore, plus ancienne, ne doit plus repartir vers le serveur de ce compte.
        const owner = S.owners.get(entry.rpid)
        for (const q of owner ? S.roster : []) {
          if (q === entry || q.kind !== 'phone' || q.left || S.owners.get(q.rpid) !== owner || !S.saves.has(q.rpid)) continue
          S.saves.set(q.rpid, clean)
          dropDue(q)
        }
      }
      // Un miseur dont le jeu n'a pas réglé la manche (pas de sauvegarde de fin) récupère celle d'avant elle.
      r.debits = (r.debits || []).filter((d) => !settled.has(d.entry))
      refundStakes(r)
    }

    /*
     * PROTOCOL §18.4 (contre-relecture 9, n°3) : au départ, chaque compte n'a qu'une place qui écrit sa sauvegarde, la
     * première arrivée (celle qui peut miser, sameAccount) ; la mise de chaque miseur est débitée tout de suite par une
     * sauvegarde « or moins la mise » envoyée à son téléphone, qui l'écrit au serveur. Le jeu reçoit, lui, la sauvegarde
     * d'avant et la mise (begin) : il règle la manche à partir d'elles. NOTE 2026-11 : seule la sauvegarde de fin
     * débitait ; un téléphone coupé à la fin ne la recevait pas, rendait l'ancienne à son retour, et la perte s'effaçait
     * pendant que le gagnant gardait la cagnotte. Une mise qui ne peut partir (relais coupé) n'est pas jouée.
     */
    function debitStakes(r) {
      r.writers = new Set()
      r.debits = []
      if (!S.meta.save) return
      r.players.forEach((p, i) => {
        const entry = p.entry
        if (!entry || entry.kind !== 'phone' || !S.saves.has(entry.rpid) || sameAccount(entry.rpid)) return
        r.writers.add(entry)
        const line = r.cfg.players[i]
        if (!line || !Number.isInteger(line.stake) || line.stake <= 0) return
        const before = S.saves.get(entry.rpid)
        const debited = cleanSave(Object.assign({}, before, { gold: profileOf(before).gold - line.stake }))
        if (!debited || !toPhone(entry, { k: 'save', d: debited })) { line.stake = 0; return }
        S.saves.set(entry.rpid, debited)
        // Tirée de la sauvegarde due s'il y en avait une pour ce jeu (S.saves la tient) : partie, elle la remplace.
        dropDue(entry)
        r.debits.push({ entry, before })
      })
    }

    // Manche arrêtée avant sa fin (retour au salon, changement de jeu, plantage, cadre redirigé, page quittée) : chaque
    // miseur encore là récupère sa sauvegarde d'avant la manche, à son retour s'il est coupé (giveSave), même après un
    // changement de jeu : dès que les téléphones montrent de nouveau ce jeu-là (phonesShow). Un téléphone parti ne la
    // reçoit pas : sa mise reste débitée (limite connue, 2026-11).
    function refundStakes(r) {
      const debits = r && r.debits ? r.debits : []
      if (r) r.debits = []
      for (const { entry, before } of debits) {
        if (entry.left || byRpid(entry.rpid) !== entry || !S.saves.has(entry.rpid)) continue
        giveSave(entry, before)
      }
    }

    /*
     * NOTE 2026-11 (relecture finale, n°1 ; PROTOCOL §18.4) : sauvegarde de l'hôte pour une place (fin de manche, mise
     * rendue). Téléphone coupé ou relais perdu, toPhone échouait sans trace : à son retour, la manette redisait la
     * sauvegarde débitée, l'hôte la reprenait, et le joueur perdait gains, XP et V/D, voire la mise que le jeu annule.
     * Elle devient alors due (entry.owed, Map du slug de son jeu vers { d, o }, o le compte de la place) : renvoyée au
     * retour (onPhoneJoin) et préférée à ce que redit la manette (onPhoneSave). Elle reste due après ce renvoi : derrière
     * lui, la reprise de relay-client et la lecture du serveur au joined redisent encore l'ancienne. Seule une sauvegarde
     * plus récente de l'hôte pour le même jeu, partie vers ce téléphone, l'éteint ; une déconnexion (sav null) ou un
     * autre compte l'oublient, un départ aussi (l'entrée quitte le salon). NOTE 2026-11 (vérification du 2026-11-30) :
     * un changement de jeu (adopt) l'oubliait aussi ; elle attend désormais que les téléphones montrent son jeu.
     */
    function giveSave(entry, d) {
      S.saves.set(entry.rpid, d)
      if (toPhone(entry, { k: 'save', d })) return dropDue(entry)
      if (!entry.owed) entry.owed = new Map()
      entry.owed.set(saveSlug(), { d, o: S.owners.get(entry.rpid) || null })
    }

    // Jeu dont S.saves tient les sauvegardes : celui que l'hôte a donné au relais (onReady, changement de mode). Entre
    // l'arrêt d'une manche et le cadre prêt du jeu suivant, c'est encore l'ancien : la mise rendue lui revient.
    const saveSlug = () => (S.sentGame ? S.sentGame.slug : '')
    const dueFor = (entry) => (entry && entry.owed ? entry.owed.get(saveSlug()) || null : null)
    function dropDue(entry) {
      if (entry && entry.owed) entry.owed.delete(saveSlug())
    }

    /*
     * La manette écrit toute sauvegarde reçue sous le slug du jeu qu'elle affiche, celui que tient le relais. Une
     * sauvegarde due ne part donc que si le relais tient son jeu (accusé, onGameAck) et si l'hôte ne lui en a pas donné
     * d'autre depuis (S.sentGame : un game parti avant elle arriverait avant elle). Jusqu'au cadre prêt du jeu suivant,
     * le relais garde l'ancien : un téléphone revenu à temps reçoit encore sa mise rendue ; plus tard, au retour de ce
     * jeu dans la soirée (onGameAck). Une salle hors soirée garde un seul jeu.
     */
    function phonesShow(slug) {
      if (!S.party) return true
      const held = S.gameSent && S.gameSent.game
      return Boolean(held && S.sentGame && held.slug === slug && S.sentGame.slug === slug)
    }

    function resendOwed(entry) {
      for (const [slug, due] of entry.owed || []) if (phonesShow(slug)) toPhone(entry, { k: 'save', d: due.d })
    }

    /*
     * SPEC §14 : en coopération, le score de l'équipe est la somme des scores ; en survie, c'est lui (chacun pour soi :
     * le meilleur score) qui se mesure au record. outcome et record viennent du noyau et ne valent que pour le format
     * et le but que déclare la fiche du serveur. phone : ce que la phase « over » en dit aux manettes (PROTOCOL §11.2).
     */
    function roundFinale(result, ranking) {
      const coop = S.meta.goal === 'coop'
      const teamScore = ranking.reduce((sum, x) => sum + x.score, 0)
      const best = coop ? teamScore : ranking.reduce((top, x) => Math.max(top, x.score), 0)
      const outcome = coop && (result.outcome === 'win' || result.outcome === 'lose') ? result.outcome : null
      const record = S.meta.format === 'survival' && result.record === true && best > 0
      const phone = {}
      if (outcome) Object.assign(phone, { outcome, teamScore })
      if (record) phone.record = true
      return { coop, teamScore, best, outcome, record, phone }
    }

    // PROTOCOL §11.3 : record indicatif, envoyé quand la manche le bat ; ni l'aperçu ni un brouillon ne l'alimentent.
    function saveRecord(r, score) {
      if (score <= S.best) return
      S.best = score
      if (source.preview || source.kind === 'draft' || !api) return
      const slug = (S.card && S.card.slug) || (S.event && S.event.slug)
      if (!slug) return
      // §17.2 : le record se range avec le mode joué ; un jeu sans modes envoie le corps d'avant, sans variant.
      const body = { score, players: r.players.length }
      const variant = recordVariant()
      if (variant) body.variant = variant
      api.post('/games/' + encodeURIComponent(slug) + '/record', body)
        .catch(() => { /* record perdu, sans effet sur la partie */ })
    }

    // Statistique de la fiche du jeu : ni l'aperçu ni un brouillon ne comptent comme une partie jouée.
    function recordPlay(r) {
      if (source.preview || source.kind === 'draft' || !api) return
      const slug = (S.card && S.card.slug) || (S.event && S.event.slug)
      if (!slug) return
      const played = Number.isFinite(r.timeLeft) ? S.meta.duration - r.timeLeft : (performance.now() - r.startedAt - r.pausedMs) / 1000
      const humans = isCrowd() ? S.roster.filter((p) => p.kind === 'phone').length : r.players.filter((p) => p.entry && p.entry.kind !== 'bot').length
      const body = { slug, players: Math.max(1, humans), seconds: clampInt(played, 1, S.meta.duration) }
      if (S.event) body.eventCode = S.event.code
      api.post('/plays', body).catch(() => { /* statistique perdue, sans effet sur la partie */ })
    }

    function confetti(colors) {
      const box = el('div', { class: 'host-confetti', 'aria-hidden': 'true' })
      for (let i = 0; i < 56; i++) {
        const bit = el('i')
        bit.style.left = (Math.random() * 100).toFixed(1) + '%'
        bit.style.background = colors[i % colors.length]
        bit.style.animationDelay = (Math.random() * 1.4).toFixed(2) + 's'
        bit.style.animationDuration = (2.6 + Math.random() * 1.8).toFixed(2) + 's'
        box.append(bit)
      }
      return box
    }

    // PROTOCOL §11.2 : en coopération, le groupe gagne ou perd ensemble ; en survie, le record du jeu.
    function finaleLines(finale) {
      const lines = []
      if (finale.outcome) lines.push(el('p', 'host-podium__team', 'Score de l’équipe : ' + plural(finale.teamScore, 'point', 'points')))
      if (finale.record) lines.push(el('p', 'host-podium__record', 'NOUVEAU RECORD'))
      else if (S.meta.format === 'survival' && S.best > 0) lines.push(el('p', 'host-podium__best', 'Record : ' + plural(S.best, 'point', 'points')))
      return lines
    }

    function podiumTitle(rows, finale) {
      const first = rows[0]
      if (finale.outcome) return el('h2', 'host-podium__title host-podium__title--' + finale.outcome, finale.outcome === 'win' ? 'VICTOIRE' : 'DÉFAITE')
      const tie = Boolean(first && rows[1] && rows[1].score === first.score && rows[1].out === first.out)
      const title = !first ? 'Manche terminée' : tie ? 'Égalité !' : isCrowd() ? 'Victoire des ' + first.p.name + ' !' : first.p.name + ' gagne !'
      const heading = el('h2', 'host-podium__title', title)
      if (first && !tie) heading.style.setProperty('--player', first.p.color)
      return heading
    }

    // scored : la manche a compté pour le classement de la soirée (§16.5), dont le bloc suit alors les résultats.
    function showPodium(ranking, reason, finale, scored) {
      ui.podium.textContent = ''
      const rows = ranking.map((x, i) => Object.assign({ rank: i + 1 }, x))
      const first = rows[0]
      const heading = podiumTitle(rows, finale)
      // §16.4 : le titre de fin sous le pseudo, déjà repassé par cleanAward ; sans titre, rien de plus qu'avant.
      const award = (row) => (row.award ? el('span', 'host-podium__award', row.award) : null)

      const steps = [rows[1], rows[0], rows[2]].filter(Boolean).map((row) => {
        const col = el('div', 'host-podium__col host-podium__col--' + row.rank + (row.out ? ' is-out' : ''),
          portrait(row.p.entry, row.p.color, row.p.name),
          el('span', 'host-podium__name', row.p.name),
          award(row),
          // §17.3 : en match, les manches gagnées font le classement ; elles passent avant les points.
          row.wins !== null && row.wins !== undefined ? el('span', 'host-podium__wins', plural(row.wins, 'manche gagnée', 'manches gagnées')) : null,
          el('span', 'host-podium__score', plural(row.score, 'point', 'points')),
          el('div', 'host-podium__block', el('span', 'host-podium__rank', String(row.rank))))
        col.style.setProperty('--player', row.p.color)
        return col
      })
      const rest = el('ol', { class: 'host-podium__rest', start: 4 }, rows.slice(3).map((row, i) => {
        const li = el('li', { class: 'host-podium__row' + (row.out ? ' is-out' : '') },
          el('span', 'host-podium__row-rank', String(row.rank)),
          el('span', 'host-podium__row-name', row.p.name, award(row)),
          el('span', 'host-podium__row-score', String(row.score)))
        li.style.setProperty('--player', row.p.color)
        li.style.animationDelay = (1.2 + i * 0.08).toFixed(2) + 's'
        return li
      }))

      const actions = source.preview
        ? el('p', 'host-podium__hint', 'Nouvelle manche dans un instant…')
        : el('div', 'host-podium__actions',
          ui.replay = button('Rejouer', 'btn--primary btn--lg', () => { autoFullscreen(); replay() }),
          // §12.3 : retour à la grille sans game null ; les téléphones gardent leur écran de fin jusqu'au jeu suivant.
          canSwitch() ? button('Changer de jeu', 'btn--lg', () => openGrid()) : null,
          button('Retour au salon', 'btn--lg', () => backToLobby()))
      ui.podium.append(
        el('div', 'host-podium__box',
          el('span', { class: 'eyebrow', text: reason === 'time' ? 'Temps écoulé' : S.meta.format === 'match' ? 'Fin du match' : 'Fin de la manche' }),
          heading, finaleLines(finale), el('div', 'host-podium__stage', steps), rows.length > 3 ? rest : null,
          scored ? soireeBoard() : null, actions),
        // Une défaite commune ne se fête pas.
        first && finale.outcome !== 'lose' ? confetti(rows.slice(0, 3).map((row) => row.p.color)) : null)
      ui.podium.classList.remove('hidden')
      if (!source.preview && ui.replay) ui.replay.focus()
    }

    // Rejouer garde les mêmes joueurs ; s'il en manque désormais, on revient au salon pour en attendre d'autres.
    function replay() {
      endRound()
      // NOTE 2026-11 : nextSeats et non seats : des robots d'appoint seuls, qui partiraient au départ, faisaient passer
      // le contrôle, puis startRound refusait et l'écran restait figé.
      if (nextSeats() < S.meta.players.min) {
        toast('Il manque des joueurs pour relancer la manche.', 'warn')
        return showLobby()
      }
      // §18 (v1.8, décision du propriétaire) : « Rejouer » garde le mode et repasse par les réglages et les mises, s'il
      // y en a ; un jeu sans l'un ni l'autre relance tout de suite, comme avant.
      const step = stepWanted('reglages') ? 'reglages' : stepWanted('mises') ? 'mises' : null
      if (step) { S.step = step; return showLobby() }
      startRound()
    }

    /* ---------- Raccourcis de l'écran et outils ---------- */

    // NOTE 2026-11 : plus aucun joueur au clavier (PROTOCOL §9.5). Restent les raccourcis de celui qui tient l'écran :
    // Échap ou P met en pause, M coupe le son, Entrée démarre depuis le salon.
    const typing = (t) => Boolean(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))

    function onKeyDown(e) {
      // Une touche, même Ctrl ou Alt, fait revenir les boutons effacés : celui qui tient l'écran les cherche peut-être.
      wakeChrome()
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const r = S.round
      // NOTE 2026-11 : P tapé dans le champ de saisie du siège local (§13.2) est une lettre, pas une pause.
      if (r && r.phase === 'playing' && (e.code === 'Escape' || (e.code === 'KeyP' && !typing(e.target)))) {
        e.preventDefault()
        if (!e.repeat) setPaused(!S.paused)
        return
      }
      // §15.4 : Échap annule le départ automatique (Entrée, plus bas, démarre sans attendre).
      if (e.code === 'Escape' && S.autoTimer) { e.preventDefault(); return holdAuto() }
      if (typing(e.target)) return
      if (e.code === 'KeyM' && !e.repeat) return toggleMute()
      // Entrée démarre depuis le salon tant qu'aucun bouton n'a le focus (sinon c'est ce bouton qu'Entrée active).
      // §18 (v1.8) : avant la dernière étape de l'avant-partie, Entrée vaut « Suivant » (« C’est parti » à l'accueil).
      const onBody = e.target === document.body || e.target === root
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && S.view === 'lobby' && onBody && !source.preview && S.meta && S.step !== 'pret') {
        e.preventDefault()
        return moveStep(1)
      }
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && S.view === 'lobby' && !ui.start.disabled && onBody) {
        e.preventDefault()
        autoFullscreen()
        startRound()
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') setPaused(true)
      else keepAwake()
    }

    function updateTools() {
      if (!ui.pauseTool) return
      ui.pauseTool.classList.toggle('hidden', !(S.round && S.round.phase === 'playing'))
      ui.pauseTool.textContent = S.paused ? 'Reprendre' : 'Pause'
      ui.muteTool.textContent = S.muted ? 'Son coupé' : 'Son'
      ui.muteTool.setAttribute('aria-pressed', String(S.muted))
      ui.fullTool.textContent = document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran'
      ui.fullTool.classList.toggle('hidden', !document.fullscreenEnabled)
      // Salon, pause et podium gardent boutons et curseur ; en jeu (reprise comprise), le délai d'effacement repart.
      if (S.round && S.round.phase === 'playing' && !S.paused) { if (root.dataset.idle !== 'yes') wakeChrome() }
      else { cancel(S.idleTimer); root.dataset.idle = 'no' }
    }

    function toggleMute() {
      S.muted = !S.muted
      store.set('muted', S.muted)
      if (audio) audio.setMuted(S.muted)
      for (const a of gameAudios.values()) a.setMuted(S.muted)
      post('mute', { on: S.muted })
      updateTools()
      toast(S.muted ? 'Son coupé' : 'Son rétabli')
    }

    // NOTE 2026-11 : un navigateur n'ouvre le plein écran qu'à la suite d'un geste. L'écran d'ordinateur ou de TV le
    // demande donc seul au premier clic ou à la première touche, puis à chaque « Démarrer » et « Rejouer » ; jamais sur
    // le téléphone qui héberge (S.solo), dans l'aperçu du Studio ni dans une iframe. Quitté pendant une manche, il n'est
    // redemandé qu'au « Démarrer » ou au « Rejouer » suivant. Seul le bouton annonce un refus du navigateur.
    function askFullscreen(manual) {
      const page = document.documentElement
      if (document.fullscreenElement || S.fullAsking || !document.fullscreenEnabled || typeof page.requestFullscreen !== 'function') return
      S.fullAsking = true
      let asked
      try { asked = page.requestFullscreen() } catch (err) { asked = Promise.reject(err) }
      Promise.resolve(asked).then(() => { S.fullAsking = false }, () => {
        S.fullAsking = false
        if (manual) toast('Le navigateur a refusé le plein écran.', 'warn')
      })
    }

    function autoFullscreen() {
      let framed = true
      try { framed = window.self !== window.top } catch { framed = true }
      if (!S.solo && !(source && source.preview) && !framed) askFullscreen(false)
    }

    // Premier geste sur l'écran hôte, dès le salon. Un événement fabriqué par un script, Échap et une touche de
    // modification seule ne valent pas geste pour le navigateur : ils laissent cette unique demande au geste suivant.
    function onFirstGesture(e) {
      if (S.fullFirst || !e.isTrusted) return
      if (e.type === 'keydown' && ['Escape', 'Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return
      S.fullFirst = true
      autoFullscreen()
    }

    function toggleFullscreen() {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      else askFullscreen(true)
    }

    // Chromium garde Échap pour sortir du plein écran ; verrouillée, elle met en pause comme hors plein écran, et un
    // appui long en sort toujours. Ailleurs l'API manque ou refuse : rien ne doit remonter.
    function lockEscape(on) {
      const keys = navigator.keyboard
      if (!keys || typeof keys.lock !== 'function' || typeof keys.unlock !== 'function') return
      try {
        if (on) Promise.resolve(keys.lock(['Escape'])).catch(() => {})
        else keys.unlock()
      } catch { /* Échap garde son rôle ordinaire */ }
    }

    function onFullscreenChange() {
      updateTools()
      lockEscape(Boolean(document.fullscreenElement))
    }

    // Pendant la manche, la barre d'outils s'efface quand la souris ne bouge plus : rien ne masque le jeu.
    function wakeChrome() {
      root.dataset.idle = 'no'
      cancel(S.idleTimer)
      S.idleTimer = later(() => { if (S.round && S.round.phase === 'playing' && !S.paused) root.dataset.idle = 'yes' }, CHROME_IDLE_MS)
    }

    // Une TV qui se met en veille au milieu du salon coupe la soirée : on demande à l'écran de rester allumé.
    async function keepAwake() {
      if (S.wake || !navigator.wakeLock || document.visibilityState !== 'visible') return
      try {
        S.wake = await navigator.wakeLock.request('screen')
        S.wake.addEventListener('release', () => { S.wake = null })
      } catch { S.wake = null }
    }

    // NOTE 2026-11 : l'API endormie met près d'une minute à répondre et /js/api.js relance les lectures pendant ce temps.
    // L'écran d'attente le dit, plutôt que de laisser croire à une panne ; la fiche et le code arrivés, il n'y touche plus.
    // NOTE 2026-11 (l'écran n'attend jamais le serveur) : hors aperçu, seule la case du QR attend le serveur ; elle le
    // dit tant que la salle n'est pas ouverte (renderJoin efface la note à l'arrivée du code).
    function onServerWaking() {
      if (S.view === 'loading' && !S.sources) ui.loadingText.textContent = 'Le serveur se réveille, encore quelques secondes…'
      if (!S.everUp && S.view !== 'loading') setJoinWaiting()
    }
    function onServerAwake() {
      if (S.view === 'loading' && !S.sources) ui.loadingText.textContent = LOADING_TEXT
    }

    const listeners = [
      [window, 'message', onWindowMessage], [window, 'keydown', onKeyDown],
      // Après les boutons et onKeyDown : un clic sur « Démarrer » ou « Plein écran » a déjà fait sa demande.
      [window, 'keydown', onFirstGesture], [document, 'click', onFirstGesture],
      // §15.4 : un clic sur l'écran annule le départ automatique ; celui de « Démarrer » a déjà lancé la manche.
      // NOTE 2026-11 : un clic qui l'a lui-même armé (« × » d'un joueur qui ne s'était pas dit prêt) ne l'annule pas.
      [document, 'click', (e) => { if (!(e.timeStamp < S.autoSince)) holdAuto() }],
      [document, 'visibilitychange', onVisibility],
      [document, 'fullscreenchange', onFullscreenChange], [document, 'pointermove', wakeChrome], [document, 'pointerdown', wakeChrome],
      [window, 'arcadian:waking', onServerWaking], [window, 'arcadian:waking-tick', onServerWaking],
      [window, 'arcadian:awake', onServerAwake], [window, 'arcadian:unreachable', onServerAwake],
      // NOTE 2026-11 : une page gardée dans le cache de l'historique gardait son lien, donc la salle, et la rendait au
      // retour arrière (diagnostic du 2026-11-14). Elle le ferme en partant, la soirée restant gardée pour la page
      // suivante, et se recharge à son retour pour la reprendre comme toute ouverture de play.html.
      // Le départ de la page est le dernier contact avec le relais : la grâce de 15 min du bandeau en part (keepSoiree).
      // §18.4 : une page quittée en pleine manche rend d'abord les mises débitées au départ (au mieux : le lien se ferme).
      [window, 'pagehide', () => {
        if (S.round && S.round.phase !== 'over') refundStakes(S.round)
        if (S.linkUp) keepSoiree()
        S.leaving = true
        if (S.link) { try { S.link.close() } catch { /* déjà fermé */ } }
      }],
      [window, 'pageshow', (e) => { if (e.persisted && S.leaving) window.location.reload() }],
    ]

    function destroy() {
      if (S.destroyed) return
      S.destroyed = true
      for (const id of S.timers) clearTimeout(id)
      S.timers.clear()
      clearInterval(S.netTimer)
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn)
      if (S.link) S.link.close()
      if (S.direct) { try { S.direct.close() } catch { /* canaux déjà fermés */ } }
      teardownFrame()
      // v1.8 : la musique du salon ou du podium ne survit pas à l'écran démonté (le contexte audio, lui, ne se ferme pas).
      for (const a of gameAudios.values()) { try { a.phase(null) } catch { /* déjà muet */ } }
      // §17.1 : l'écouteur resize de la surface du siège local survivrait sinon à l'écran démonté.
      dropLocalSurface()
      if (S.wake) S.wake.release().catch(() => {})
      lockEscape(false)
      // v1.8 : la racine rendue sans l'habillage du jeu (attribut et variables), prête pour un autre montage.
      root.removeAttribute('data-themed')
      for (const k of THEME_COLORS.concat(['font-title', 'font-text', 'radius', 'border'])) root.style.removeProperty('--t-' + k)
      root.textContent = ''
    }

    // Avant la salle : le message host dit au relais si cet écran sait émettre le miroir et s'il est un téléphone.
    S.feed = createFeed()
    S.solo = Boolean(S.feed && globalThis.ArcadianPad && narrowTouchScreen())
    // §12.3 : un événement (jeu figé par l'organisateur), un brouillon ou un aperçu restent des soirées à un seul jeu.
    S.fixed = source.kind === 'event' || source.kind === 'draft' || source.preview === true
    // §14.1 : déclaré au relais dans host ; sans module ou sans RTCPeerConnection, la salle joue par le relais seul.
    S.direct = directWanted() ? createDirect() : null
    S.directOn = Boolean(S.direct)
    buildShell()
    startNet()
    root.classList.toggle('host--solo', S.solo)
    for (const [target, type, fn] of listeners) target.addEventListener(type, fn)
    try { audio = globalThis.ArcadianKernel ? globalThis.ArcadianKernel.WebAudio() : null } catch { audio = null }
    if (audio) audio.setMuted(S.muted)
    root.classList.toggle('host--preview', Boolean(source && source.preview))
    load()
    keepAwake()
    return { destroy }
  }

  globalThis.ArcadianHost = { mount }
})()
