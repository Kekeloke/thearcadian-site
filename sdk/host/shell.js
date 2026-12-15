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
     players[i].stake et pot dans begin ; « Rejouer » repasse par les mises, v1.9). §18.5 : habillage d'un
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
     v1.9 (finition de Boom Royal, 2026-12) : toile .host-stage de 1920 × 1080 mise à l'échelle (fitCanvas, syncCanvas)
     pour l'avant-partie, la grille et le podium, en trois bandes (étapes, une décision, joueurs et navigation) ; la
     manche vit dans .host-play. Cartes de mode et tuiles de réglage illustrées par art (index.json), réglages du seul
     mode choisi (options[k].modes), valeurs en mots (labels), aide (hint) au pied ; Mises sautée si personne ne peut
     miser, cagnotte chiffrée par bets.shares ; « Rejouer » vers les Mises ou le départ ; couleurs des places tirées de
     theme.players ; QR avec g=<slug> ; musique menu et points de reprise (sound.loops).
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
     mount(el, params)   params = { g | e | draft | regard, preview, direct, net, nouvelle, fin, retour } : objet, URLSearchParams ou
                         chaîne de requête, location.search s'il est absent ; sans g, e ni draft, soirée sans jeu choisi
                         (§12.3). Retourne { destroy() }.
   Lien direct (PROTOCOL §14.6) : lien allumé pour la salle, chaque carte de téléphone dit « Direct · Wi-Fi · 2 ms »
     (ou box, Internet, selon le chemin), « Lien direct… » ou « Par Internet », relu chaque seconde dans
     ArcadianDirect.host().seat(pid) ; conseil « même Wi-Fi » sous le QR, et dessous l'état de l'accès au réseau local
     quand il est refusé ou à demander (lnaState, 2026-12) ; alerte du salon 12 s après un hello resté sans canal, au
     texte de la cause la plus fréquente. Lien éteint, ni état sur les cartes, ni conseil, ni alerte (décision du
     2026-11-29). La réparation du lien (§14.2 bis) suit ARCADIAN.DIRECT_REPAIR et vit dans direct-link.js. ?net=1
     ajoute le navigateur de l'écran, l'état LNA et un relevé par siège (chemin, aller-retour, avance sur le relais,
     génération, réparations, tentatives, cause, candidats par type, version de la manette).
     §14.7 : le miroir passe aussi par le canal 'mir' (createFeed) ; ?net=1 en montre les compteurs (NET_MIRROR) et,
     par siège, le canal 'mir' ouvert. Testé par scripts/test-e2e-phone.js (« direct »).
   Soirée gardée (demande du propriétaire, 2026-11-14) : une soirée qui change de jeu garde son code et le secret de
     l'hôte dans localStorage (KEEP_KEY), avec le résumé que lit le bandeau du site ; chaque ouverture de play.html la
     reprend (resume), ?g= y change le jeu, ?nouvelle=1 la termine puis en ouvre une autre, ?fin=1 la termine (end).
     Grand QR tant qu'aucun téléphone n'est là, puis pastille au coin ; « Retirer de la soirée » (kick) et « Terminer la
     soirée », confirmés dans la page. Testé par scripts/test-e2e.js (« soiree »).
     NOTE 2026-12 (fin de soirée sans page redondante, demande du propriétaire du 2026-12-14, audit FIN-DE-SOIREE.md) :
     « Terminer la soirée » est aussi au podium ; une seule question, puis une seule page « Soirée terminée » (champion,
     podium cumulé, parties jouées) qui garde l'habillage du jeu, sans liste de jeux ; ?fin= venu du bandeau du site
     revient à la page ?retour= (même site seulement) avec l'avis arcadian.fin.ok. La grille n'a plus de titre « Jeux ».
   v1.11 (PROTOCOL §22.2) : ralenti du coup décisif. Une partie en temps réel ou mixte, en manche ou en match, entre en
     over à l'étape bilan ; l'écran poste { t: 'replay', on } au cadre, qui répond { t: 'replay', state } (none, start,
     end, diverged). Après start, bandeau « RALENTI » sur la toile transparente et data.pre.replay ; « Passer », un pick
     go 'bilan' du chef, Échap ou 8,5 s mènent au podium (finishBilan). v1.12 (§22.3) : émotes, pick emote de tout
     téléphone hors manche, bulle de 2 s près de sa pastille (art emote:<v>, sinon sdk/host/emotes.svg), son emote du
     jeu à la hauteur de la place. Recettes Claude in Chrome dans docs/RECETTES.md (aucune suite à navigateur).
   v1.14 (PROTOCOL §23.7, écran distant) : côté hôte, host.screens, room.feat, scr (refus par la case « Écrans distants
     permis » des réglages de l'écran, arcadian.host.screens), icône « Écran distant » sur la carte, pastille « Vu à
     distance : n », scène bornée (sceneOf, 6 000 octets, regroupée à 250 ms, entière à chaque scr on) ; ARCADIAN.SCREENS
     éteint, rien de tout cela. Côté vue, ?regard=1 (startRegard) : voile, badge, cartouche sans QR ni code de salle,
     connexion en rôle écran (screen, need, ping seuls), toile inerte rendue par les fonctions de l'hôte depuis data.pre
     et la scène, manche par /v.html sur .host-play ; aucune écriture des magasins de l'hôte (sinks). Testé par
     scripts/test-e2e.js (« regard », « regard-ancien ») et scripts/test-e2e-mirror.js (« écran distant »).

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
  // v1.9 : un bruitage d'interface (page, choix, clic) au plus par 90 ms et par nom (uiSfx).
  const UI_SFX_MS = 90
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
  // 2026-12 (§14.2 bis) : réparations du lien ; absents d'un module d'avant, ils ne sont alors pas montrés.
  const NET_STATS = [['opened', 'canaux ouverts'], ['attempts', 'tentatives'], ['failed', 'échecs'], ['direct', 'par le canal'],
    ['relay', 'par le relais'], ['late', 'en retard'], ['duplicates', 'doublons'], ['repairs', 'réparations'],
    ['repaired', 'réparées avec gain'], ['rollbacks', 'retours arrière'], ['hints', 'demandes des téléphones']]
  // §14.6 (2026-12) : libellé d'un canal ouvert selon seat(pid).kind ; jamais d'adresse, le module n'en rend aucune.
  const NET_KIND_TEXT = new Map([['local', 'Direct · Wi-Fi'], ['box', 'Direct · box'], ['internet', 'Direct · Internet']])
  // Alerte du salon selon la cause (seat(pid).why), dans l'ordre du tableau des causes (§14.2 bis), qui départage une
  // égalité. L'écran ne voit jamais app ni size ; timeout garde le texte de la 2.8.0 (netAlert).
  const NET_CAUSES = new Map([
    ['nortc', 'Ce téléphone ne permet pas le lien direct'],
    ['answer', 'Téléphone sans réponse : recharger la manette'],
    ['nocand', 'Aucun chemin proposé par ce téléphone (VPN ou autorisation “Réseau local” ?)'],
    ['samenat', 'Même box, réseau local bloqué : Wi-Fi invité, ou pare-feu de ce PC (réseau en Public) ?'],
    // NOTE 2026-12 (constat D5) : othernet ne dit pas quel bout sort ailleurs ; un VPN de ce PC le donne aussi, alors
    //   que le téléphone est sur le bon Wi-Fi.
    ['othernet', 'Pas le même réseau que cet écran : 4G, réseau invité, ou VPN (téléphone ou ce PC) ?'],
  ])
  // Plusieurs téléphones bloqués (constat D4) : les textes ci-dessus visent « ce téléphone », d'où une forme comptée
  // après « N téléphones passent par Internet. » ; samenat et othernet, sans sujet, servent tels quels.
  const NET_CAUSES_MANY = new Map([
    ['nortc', (n) => (n === 1 ? 'L’un d’eux ne permet' : n + ' d’entre eux ne permettent') + ' pas le lien direct'],
    ['answer', (n) => (n === 1 ? 'L’un d’eux est sans réponse : recharger sa manette' : n + ' d’entre eux sont sans réponse : recharger leur manette')],
    ['nocand', (n) => 'Aucun chemin proposé par ' + (n === 1 ? 'l’un d’eux' : n + ' d’entre eux') + ' (VPN ou autorisation “Réseau local” ?)'],
  ])
  // Local Network Access (§14.4, §14.6 ; Chrome 142, Edge 143) : noms de la permission, le second essayé seulement
  // si le navigateur ne connaît pas le premier ; texte du salon selon son état ; libellé du relevé ?net=1.
  const LNA_NAMES = ['local-network-access', 'local-network']
  const LNA_TEXT = new Map([
    ['denied', 'L’accès au réseau local est refusé à ce site : cadenas de la barre d’adresse, Autorisations, Réseau local.'],
    ['prompt', 'Si le navigateur demande l’accès au réseau local, réponds Autoriser.'],
  ])
  const LNA_LABEL = new Map([['denied', 'refusé'], ['prompt', 'à demander'], ['granted', 'autorisé']])
  // Même relevé, miroir par le canal (§14.7) : stats() du flux du miroir (feed : sièges servis par le canal, bandes
  // remises, refus) puis du lien direct (link : bandes parties par 'mir', canaux 'mir' fermés pour un message interdit).
  // NOTE 2026-11 : chaque compteur n'est montré que s'il existe ; un flux ou un lien d'avant le canal 'mir' n'en a pas.
  const NET_MIRROR = [['feed', 'live', 'sièges servis'], ['feed', 'directSent', 'bandes remises'], ['feed', 'directRefused', 'refus'],
    ['link', 'mirSent', 'bandes parties'], ['link', 'mirRefused', 'canaux fermés']]
  const STORE_PREFIX = 'arcadian.host.'
  const LOADING_TEXT = 'Chargement du jeu…'
  /*
   * v1.10 (PROTOCOL §21.5, Q1-2, Q1-8, Q1-9, Q1-19) : réglages de l'écran sous une seule clé, nommée par le contrat et
   * donc hors de STORE_PREFIX ; « Seul cet écran pilote » (solo) y vit aussi, lu par la partie de l'hôte (Q1-16).
   * NOTE 2026-12 : le volume par bus part en 0 à 100 % (ce que montre le curseur) et va au noyau en 0 à 1.
   */
  const SCREEN_KEY = 'arcadian.ecran'
  const TEXT_SIZES = [100, 150, 200]
  const BUS_LABELS = [['music', 'Musique'], ['sfx', 'Bruitages'], ['voice', 'Annonces'], ['ui', 'Interface']]
  const SOUND_PRESETS = [['tv', 'Télé'], ['cinema', 'Home cinéma']]
  // Contrôle de la pastille « Touche pour activer le son » : le noyau ne signale pas le réveil de son contexte.
  const SOUND_CHECK_MS = 1000
  // v1.10 (PROTOCOL §21.4, §21.5, SPEC B7) : chef coupé remplacé en 5 s (Q1-16) ; une pause du chef par seconde, reprise
  // par un décompte de 3 (Q1-17) ; manette cachée remplacée par un robot au bout de 20 s, comme la grâce du relais.
  const CHEF_HANDOVER_MS = 5000
  const PAUSE_PICK_MS = 1000
  const RESUME_FROM = 3
  const AWAY_SUB_MS = 20000
  // Q1-21 : seuils d'aller-retour de la pastille du lien (bon sous 60 ms, moyen sous 150) ; Q1-22 : accusés du canal
  // direct, 4 par seconde au plus et par place ; image comptée lente au-delà de 34 ms (deux images à 60 Hz manquées).
  const RTT_GOOD_MS = 60
  const RTT_MID_MS = 150
  const ACK_MS = 250
  const FRAME_SLOW_MS = 34
  // Q1-15 : bornes de la fiche d'aides si le noyau chargé n'exporte pas AIDS (interfaces.md, validateur).
  const AIDS_DEFAULTS = { STEPS_MIN: 4, STEPS_MAX: 6, ASSIST_MAX: 2, LABEL: 24, STEP: [2, 16], COST: [2, 40] }

  /*
   * v1.14 (PROTOCOL §23.7) : écran distant. Numéros d'écran du relais (sid), 4096 à 4159, hors d'atteinte des sièges ;
   * scène de 6 000 octets au plus, regroupée à 250 ms (comme PRE_RETELL_MS) ; entrée de la vue (sessionStorage, posée par
   * la porte /ecran ou le bandeau du site). sinks.shut : mode regard, aucune écriture des magasins de l'hôte (les gardes
   * vivent ici, aux puits, jamais au milieu des fonctions de rendu, §23.7.7, 3).
   */
  const SCREEN_PID_BASE = 4096
  const SCREEN_PID_LAST = 4159
  const SCENE_MAX_BYTES = 6000
  const SCENE_WAIT_MS = 250
  const ECRAN_ENTRY_KEY = 'arcadian.ecran'
  const ECRAN_DOOR = '/ecran'
  const sinks = { shut: false }
  const isSid = (v) => Number.isInteger(v) && v >= SCREEN_PID_BASE && v <= SCREEN_PID_LAST

  function readScreen() {
    let raw
    try { raw = JSON.parse(window.localStorage.getItem(SCREEN_KEY)) } catch { raw = null }
    const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    const pct = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d)
    const vol = o.vol && typeof o.vol === 'object' ? o.vol : {}
    return {
      contrast: o.contrast === true,
      motion: pct(o.motion, 100),
      text: TEXT_SIZES.includes(o.text) ? o.text : 100,
      vol: Object.fromEntries(BUS_LABELS.map(([k]) => [k, pct(vol[k], 100)])),
      mono: o.mono === true,
      preset: SOUND_PRESETS.some(([k]) => k === o.preset) ? o.preset : 'tv',
      solo: o.solo === true,
    }
  }

  // Les clés qu'un autre écran plus récent aurait ajoutées sont gardées ; navigation privée : réglages de la page seule.
  function writeScreen(screen) {
    if (sinks.shut) return
    try {
      let raw = null
      try { raw = JSON.parse(window.localStorage.getItem(SCREEN_KEY)) } catch { raw = null }
      const keep = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      window.localStorage.setItem(SCREEN_KEY, JSON.stringify(Object.assign(keep, screen)))
    } catch { /* réglage non mémorisé */ }
  }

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
      // v1.15 (§29.3) : pseudo du joueur au clavier de cet écran, repris avec la soirée.
      const keys = typeof s.keys === 'string' && /^[^\u0000-\u001f\u007f]{1,12}$/u.test(s.keys) ? s.keys : ''
      return { code: s.code, secret: s.secret, bans, keys }
    },
    // Code de la soirée gardée, quelle que soit sa date : un autre onglet a pu en ouvrir une autre (keepSoiree).
    code() {
      try {
        const s = JSON.parse(window.localStorage.getItem(KEEP_KEY))
        return s && typeof s === 'object' && KEEP_CODE.test(String(s.code)) ? s.code : ''
      } catch { return '' }
    },
    write(data) { if (sinks.shut) return; try { window.localStorage.setItem(KEEP_KEY, JSON.stringify(data)) } catch { /* soirée tenue par cette page seule */ } },
    // Un autre onglet a pu ouvrir une autre soirée entre-temps : avec un code, on n'efface que celle-là.
    clear(code) {
      if (sinks.shut) return
      try {
        const s = code ? JSON.parse(window.localStorage.getItem(KEEP_KEY)) : null
        if (!code || !s || s.code === code) window.localStorage.removeItem(KEEP_KEY)
      } catch { /* rien à oublier */ }
    },
  }

  // Siège local (PROTOCOL §9.4) : nom vu par les autres joueurs, et ce qu'est un « téléphone » pour l'écran hôte
  // (pointeur tactile, plus petit côté de l'écran de 600 px au plus : ni une TV, ni un ordinateur, ni une tablette).
  // NOTE 2026-12 (audit 2.11.3, 33) : avec son accent ; le relais met les pseudos en capitales et garde les accents.
  const LOCAL_NAME = 'HÔTE'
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
    set(key, value) { if (sinks.shut) return; try { window.localStorage.setItem(STORE_PREFIX + key, JSON.stringify(value)) } catch { /* réglage non mémorisé */ } },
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
    // PROTOCOL §12.6 (2026-12) : ?retour=, page du site où revenir après une fin venue du bandeau (sameSiteBack).
    const extra = { preview, style: pick('style'), direct, net, fresh: pick('nouvelle').slice(0, 64), end: pick('fin').slice(0, 64),
      back: sameSiteBack(p.get('retour')) }
    // §23.7.7 : ?regard=1, vue d'un écran distant ; jamais de salle, de jeu choisi ni de fin de soirée.
    if (pick('regard') === '1') return Object.assign({ kind: 'regard' }, extra, { preview: false, end: '', fresh: '', back: '' })
    if (pick('e')) return Object.assign({ kind: 'event', code: pick('e') }, extra)
    if (pick('draft')) return Object.assign({ kind: 'draft', id: pick('draft') }, extra)
    if (pick('g')) return Object.assign({ kind: 'game', slug: pick('g') }, extra)
    // §12.3 : sans jeu dans l'adresse, la soirée s'ouvre d'abord et l'hôte choisit le jeu dans la grille.
    return Object.assign({ kind: 'party' }, extra)
  }

  // Chemin du même site seulement : il commence par « / » (jamais « // »), 200 caractères au plus, et l'adresse qu'il
  // donne garde l'origine de la page (« /\evil.example » change d'origine et tombe ici). Sinon '' : jamais une
  // redirection ouverte vers un autre site.
  function sameSiteBack(value) {
    const v = typeof value === 'string' ? value : ''
    if (!v || v.length > 200 || v[0] !== '/' || v[1] === '/' || v[1] === '\\') return ''
    try {
      const url = new URL(v, window.location.origin)
      return url.origin === window.location.origin ? url.pathname + url.search + url.hash : ''
    } catch { return '' }
  }

  const siteBase = () => String((window.ARCADIAN && window.ARCADIAN.SITE_URL) || window.location.origin).replace(/\/+$/, '')
  // v1.9 (interface 7) : l'adresse du QR d'un jeu officiel porte g=<slug> ; la manette habille sa page « Rejoindre »
  // aux couleurs du jeu dès l'ouverture, avant même la salle.
  const joinUrl = (code, slug) => siteBase() + '/c.html?r=' + encodeURIComponent(code)
    + (typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ? '&g=' + slug : '')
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
  // v1.10 (§20.7) : camps, après le mode, jouée seulement si le mode déclare sides.
  // NOTE 2026-12 (perso) : persos (PROTOCOL §28.11), après les réglages et avant les mises, jouée pour un jeu à cast.
  const PRE_STEPS = ['accueil', 'mode', 'camps', 'reglages', 'persos', 'mises', 'pret']
  // v1.14 (§23.1, §23.3) : l'étape garde son nom camps, l'interface dit « Équipes » ; copie de controller.js à tenir égale.
  const STEP_LABELS = { accueil: 'Accueil', mode: 'Mode', camps: 'Équipes', reglages: 'Réglages', persos: 'Persos', mises: 'Mises', pret: 'Prêts ?' }
  // v1.14 (§23.1) : forme de chaque équipe, avec sa couleur (B6) : jamais la couleur seule. Copie de controller.js.
  const TEAM_MARKS = ['●', '◆']
  /*
   * v1.14 (§23.6) : explications du SDK pour ses propres éléments, dans l'infobulle de l'écran et la feuille « ? » de la
   * manette. NOTE 2026-12 : copie à l'identique de SDK_TIPS de controller.js et de la table du §23.6 (mêmes clés, mêmes
   * textes, apostrophes droites comme le contrat ; §23.1) ; {n}, {ms} et {via} sont remplacés sur place.
   */
  const SDK_TIPS = {
    'step:accueil': 'Accueil : chacun rejoint la partie avec son téléphone.',
    'step:mode': 'Mode : la façon de jouer, choisie par le chef de partie.',
    'step:camps': 'Équipes : chacun pour soi, ou deux équipes ; chacun choisit la sienne, sauf si le chef les verrouille.',
    'step:reglages': "Réglages : les règles de cette partie. Un point marque ce qui diffère du réglage d'origine.",
    'step:mises': 'Mises : le chef propose une mise commune ; chacun suit ou passe.',
    'step:pret': 'Prêts ? : le récapitulatif ; le chef lance la partie.',
    'step:done': 'Étape faite : touche pour y revenir.',
    chef: 'Chef de partie : le premier arrivé encore présent ; il règle la partie depuis son téléphone.',
    preset: "Préréglage : pose plusieurs réglages d'un coup ; « Perso » dès qu'un réglage s'en écarte.",
    lock: 'Équipes verrouillées : seul le chef compose les équipes.',
    bet: "Mise commune : plafonnée à l'or du joueur le plus pauvre qui suit.",
    'pot:rangs': 'Par rangs : la cagnotte se partage entre les premiers, selon la table du jeu.',
    'pot:gagnant': 'Au gagnant : le premier prend toute la cagnotte.',
    'pot:camps': "L'équipe gagnante se partage la cagnotte, à parts égales entre ses miseurs.",
    gold: "Or : gagné dans ce jeu, il ne sert qu'à ce jeu ; gardé avec ton compte Google.",
    grade: "Grade : monte avec l'expérience gagnée dans ce jeu, partie après partie.",
    wl: 'Victoires et défaites dans ce jeu, avec ce compte Google.',
    guest: "Invité : sans compte Google, rien n'est gardé d'une soirée à l'autre.",
    bot: 'Robot de niveau {n} : de 1, doux, à 5, redoutable.',
    fill: "Robot d'appoint : il complète une équipe ou un effectif juste.",
    'lat:good': 'Bon lien : {ms} ms aller-retour{via}.',
    'lat:fair': 'Lien moyen : {ms} ms aller-retour{via}.',
    'lat:poor': 'Lien lent : {ms} ms aller-retour{via} ; rapproche-toi du Wi-Fi.',
    away: 'A quitté la page : téléphone en veille ou sur une autre application.',
    screen: 'Écran distant : ce joueur suit la partie sur un autre écran.',
    // NOTE 2026-12 (perso) : clé persos du §28.11, en dernier comme dans controller.js (fusion avec lot-2.12.1).
    persos: 'Chacun fait défiler les persos sur son téléphone, valide, puis choisit sa couleur. Jamais deux fois le même perso de la même couleur.',
  }
  // v1.14 (§23.4) : révision des règles, entier sûr de 0 à 2^31 − 1, qui repart à 0 au-delà.
  const REV_MAX = 0x7fffffff
  // v1.14 (§23.3, §23.4, §23.6) : durées des phrases de la toile et de l'infobulle.
  const RULES_NOTE_MS = 4000
  const TEAMS_NOTE_MS = 4000
  const MIX_UNDO_MS = 6000
  const TIP_DELAY_MS = 400
  const TIP_GAP_PX = 24
  // v1.14 (§23.5) : pseudos de data.pre.names, 16 au plus, 12 caractères chacun.
  const NAMES_MAX = 16
  const NAME_CHARS = 12
  // Le message entier d'une phase qui porte data.pre tient sous 6 000 octets (le relais ferme l'hôte au-delà de 8 192) :
  // sinon optDefs perd ses dernières entrées, puis profiles et options (fitPre). Seize réglages au plus, valeurs texte
  // de 24 caractères au plus (pick opt).
  const PRE_BYTES = 6000
  // v1.14 (PROTOCOL 25) : seize options du jeu, plus la rapidité que le SDK ajoute à un jeu qui déclare pace.
  const PRE_OPTS_MAX = 17
  // v1.14 (PROTOCOL 25.2) : clé de l'option de rapidité, copie de PACE.KEY du noyau (record de survie, paceSlowed).
  const PACE_KEY = 'rapidite'
  // NOTE 2026-12 (perso, PROTOCOL §28.1) : bornes de cast, copie de ArcadianKernel.CAST pour un noyau qui ne la publie pas
  // encore ; noms des couleurs sûres (SAFE_PLAYER_NAMES du noyau), dits sous « Couleurs contrastées » à la place de
  // cast.colors, qui nommeraient sinon du jaune « Vert ».
  const CAST_DEFAULTS = { COLORS: 8, SHAPES: [2, 8], ID: '^[a-z][a-z0-9-]{0,15}$', LABEL: 16, COLOR_LABEL: 12, PAIRS: 64 }
  const SAFE_NAMES = ['Jaune', 'Bleu', 'Vermillon', 'Ciel', 'Mauve', 'Vert', 'Blanc', 'Orange']
  // §28.5 : 17 entrées au plus dans data.pre.cast.pick (8 places, 8 au banc, le siège local).
  const CAST_PICK_MAX = 17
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
  // Réglage d'un jeu qui mise remplacé par le partage choisi aux Mises (décision 5) : même clé que POT_OPTION de la manette.
  const POT_OPTION = 'cagnotte'
  // v1.9 : table des parts (bets.shares) jusqu'à huit miseurs ; valeurs d'un réglage en mots (labels) ; illustrations
  // d'un jeu lues dans index.json (art), bornées pour qu'un index abîmé ne remplisse pas la page.
  const SHARES_MAX = 8
  const OPT_LABELS_MAX = 32
  const OPT_LABEL_CHARS = 24
  const ART_MAX = 160
  // Toile de l'avant-partie et de la fin de manche (décision 1, interface 8) : 1920 × 1080, mise à l'échelle entière.
  const CANVAS = { W: 1920, H: 1080 }
  /*
   * v1.11 (PROTOCOL §22.2) : ralenti du coup décisif, étape bilan de la phase over, avant le podium. Le bac à sable a
   * BILAN_WAIT_MS pour répondre start ou none (un cadre d'avant la v1.11 ne répond jamais) ; après start, le ralenti dure
   * 8 s au plus, et l'écran passe seul au podium au bout de BILAN_MAX_MS sans fin reçue.
   */
  const BILAN_WAIT_MS = 3000
  const BILAN_MAX_MS = 8500
  const BILAN_LABEL_MAX = 16
  /*
   * v1.12 (§22.3) : émotes, hors manche seulement. Une par EMOTE_GAP_MS et par téléphone, bulle de EMOTE_SHOW_MS ; image
   * de l'art du jeu (emote:<v>), sinon le pictogramme du SDK. SFX_SEAT de repli : la table du noyau (§22.7) quand il
   * l'exporte, pour qu'un noyau d'avant la v1.13 garde la même hauteur par place.
   */
  const EMOTE_GAP_MS = 3000
  const EMOTE_SHOW_MS = 2000
  const EMOTE_NAMES = ['Rire', 'Bravo', 'Surprise', 'Défi']
  const EMOTE_ICON = '/sdk/host/emotes.svg#e'
  const SFX_SEAT_DEFAULT = [0, 2, 4, 7, 9, -3, -5, 12]
  /*
   * v1.13 (PROTOCOL §22.4 à §22.8, lot LQ-4). ROT_RULES : réglage du banc, gardé par l'écran (store 'rot', donc
   * arcadian.host.rot), le premier par défaut. CEREMONY_MS : cérémonie de fin de soirée, DEPRECATED 2026-12 (une seule
   * page de fin, sans minuterie : askEndSoiree), gardée jusqu'à l'accord du propriétaire. AIM_SHOW_MS : le cadre de la tuile
   * visée par le chef s'efface sans nouvel aim. LEFT_MAX : plafond des secondes dites au banc (celui du relais).
   */
  const ROT_RULES = { arrivee: 'Ordre d’arrivée', perdant: 'Le perdant sort', gagnant: 'Le gagnant sort' }
  const CEREMONY_MS = 10000
  const AIM_SHOW_MS = 3000
  const LEFT_MAX = 86400
  const CRASH_PATH = '/events/crash'
  const SITE_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/

  /*
   * §22.4 : ordre de priorité des téléphones pour la partie suivante ; les game.max premiers jouent. D'abord le plus petit
   * nombre de parties jouées ; à égalité, ceux qui viennent d'attendre (dans leur ordre), puis selon la règle : arrivee,
   * l'ordre d'avant ; perdant, du mieux classé au moins bien classé (le dernier sort) ; gagnant, l'inverse. Les pid hors
   * du classement (arrivés entre deux parties) suivent dans l'ordre d'avant. Tri stable : à comptes égaux partout, c'est
   * la règle du §12.3 d'avant la v1.13. Fonction pure, relue par scripts/test-rotation.js.
   */
  function rotateOrder(order, played, waited, ranking, rule) {
    const count = (pid) => (Number.isInteger(played[pid]) ? played[pid] : 0)
    const head = waited.filter((pid) => order.includes(pid))
    const rest = order.filter((pid) => !head.includes(pid))
    const ranks = rule === 'perdant' ? ranking : rule === 'gagnant' ? ranking.slice().reverse() : []
    const ranked = ranks.filter((pid, i) => rest.includes(pid) && ranks.indexOf(pid) === i)
    const base = head.concat(ranked, rest.filter((pid) => !ranked.includes(pid)))
    return base.map((pid, i) => [pid, i]).sort((a, b) => count(a[0]) - count(b[0]) || a[1] - b[1]).map((x) => x[0])
  }

  /* §22.6 : tuiles que le chef peut viser à l'étape de data.pre, dans l'ordre de l'écran ; l'indice reçu est la place dans
     cette liste. NOTE 2026-12 : copie de aimTargets de controller.js, à tenir égale (même longueur, même ordre) ; ici,
     une liste absente (fitPre a pu retirer variants) vaut une liste vide plutôt qu'une erreur. */
  function aimTargets(pre, podium) {
    if (podium && pre.step !== 'bilan') return ['rejouer', 'salon']
    switch (pre.step) {
      case 'accueil': return ['suivant']
      case 'mode': return (pre.variants || []).map((v) => 'mode:' + v.id)
      // v1.14 (§23.1) : « Chacun pour soi », « Équipes », puis, en équipes, le verrou et les places de camps.order.
      case 'camps': return ['camps:0', 'camps:1'].concat(pre.camps && pre.camps.teams ? ['lock'].concat((pre.camps.order || []).map((id) => 'seat:' + id)) : [])
      case 'reglages': return (pre.preset ? ['preset'] : []).concat((pre.optDefs || []).map((d) => 'opt:' + d.key))
      case 'mises': return BET_STEPS.map((d) => 'bet:' + d).concat(['pot:rangs', 'pot:gagnant'])
      // NOTE 2026-12 (perso, §28.11) : le chef ne choisit le perso de personne.
      case 'persos': return []
      case 'pret': return ['demarrer']
      case 'bilan': return ['passer']
      default: return []
    }
  }

  // §22.8 : sortes de plantage déjà comptées depuis le chargement de la page (une fois chacune au plus).
  const crashSent = {}
  // §22.8 : famille du navigateur, tirée sur place ; la chaîne entière ne quitte jamais l'écran. Copie de controller.js.
  function navFamily(ua) {
    if (/SamsungBrowser/i.test(ua)) return 'samsung'
    if (/Edg(e|A|iOS)?\//i.test(ua)) return 'edge'
    if (/Firefox|FxiOS/i.test(ua)) return 'firefox'
    if (/Chrome|CriOS|Chromium/i.test(ua)) return 'chrome'
    if (/Safari/i.test(ua)) return 'safari'
    return 'autre'
  }
  // Rangs écrits en toutes lettres au podium et dans la cagnotte (« le 2e reçoit… »).
  const rankText = (n) => (n === 1 ? '1er' : n + 'e')
  /*
   * NOTE 2026-12 (2.12.1, PROTOCOL §27.4, CLARTE n° 7) : place d'arrivée donnée par le jeu (a.setPlace), portée par
   * chaque entrée du classement du noyau ; elle fait le rang écrit (ex aequo 1, 1, 3) au lieu du rang dans la liste. Un
   * jeu qui n'en donne pas (0 ou absente), ou une valeur hors de 1 à 8 : le rang dans la liste, comme avant.
   */
  /*
   * NOTE 2026-12 (2.12.1, PROTOCOL §27.2, CLARTE n° 6 et 73) : barème howto.points, déjà borné par cleanHowto du noyau ;
   * repassé ici parce qu'un meta peut venir d'un noyau d'avant. Une ligne « Caisse cassée : +1 », le signe moins d'une
   * perte, mêmes mots que l'aide de la manette.
   */
  const howtoPoints = (h) => (h && Array.isArray(h.points) ? h.points : [])
    .filter((row) => Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' && row[0] && Number.isInteger(row[1])).slice(0, 8)
  const pointLine = ([text, v]) => text + ' : ' + (v > 0 ? '+' : '') + v
  const cleanPlace = (n) => (Number.isInteger(n) && n >= 1 && n <= 8 ? n : 0)
  const rankAt = (x, i) => x.place || i + 1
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
    const out = { min, max, step: step.length ? step : [1, 10, 100], default: def }
    const shares = cleanShares(raw.shares)
    if (shares) out.shares = shares
    return out
  }

  // v1.9 (interface 4) : parts de la cagnotte « par rangs », une rangée par nombre de miseurs ([[100], [80, 20], …]),
  // en pour cent entiers dont la somme fait 100. Une rangée fausse retire toute la table : l'écran dit alors seulement
  // que le premier prend le plus, sans chiffres qu'il ne pourrait garantir.
  function cleanShares(raw) {
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > SHARES_MAX) return null
    const rows = []
    for (const row of raw) {
      if (!Array.isArray(row) || row.length < 1 || row.length > SHARES_MAX) return null
      if (!row.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) return null
      if (row.reduce((a, n) => a + n, 0) !== 100) return null
      rows.push(row.slice())
    }
    return rows
  }

  // Gain de chaque rang pour count miseurs à amount chacun, au calcul des jeux qui suivent la table (premier arrondi au
  // supérieur, les autres à l'inférieur, puis multiplié par le nombre de miseurs) ; null sans table.
  function potGains(shares, amount, count) {
    if (!shares || count < 1) return null
    const row = shares[Math.min(count, shares.length) - 1]
    return row.slice(0, count).map((pct, i) => (i === 0 ? Math.ceil(amount * pct / 100) : Math.floor(amount * pct / 100)) * count)
  }

  /*
   * v1.9 (interface 3) : champs facultatifs d'un réglage, revérifiés ici car ils viennent du code du jeu. group range
   * les tuiles, hint explique en une phrase, modes dit où le réglage compte, labels donne la valeur en mots.
   */
  // 2.11.3 (SPEC M15) : turns vrai dans un mode `turns` ou `mixed` : inTurns remplace hint et les labels qu'il nomme
  // (une durée s'y dit en tours du joueur, jamais en secondes).
  function optInfo(o, turns) {
    const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, n) : '')
    const modes = Array.isArray(o.modes) ? o.modes.filter((id) => typeof id === 'string' && VARIANT_ID.test(id)).slice(0, VARIANTS_MAX) : null
    const labels = {}
    const alt = turns && o.inTurns && typeof o.inTurns === 'object' ? o.inTurns : null
    for (const src of [o.labels, alt && alt.labels]) {
      if (!src || typeof src !== 'object' || Array.isArray(src)) continue
      for (const [k, v] of Object.entries(src).slice(0, OPT_LABELS_MAX)) { const t = text(v, OPT_LABEL_CHARS); if (t) labels[k] = t }
    }
    // v1.14 (§23.6, J8) : une phrase par valeur, 60 caractères au plus, revérifiée ici comme labels.
    const hints = {}
    if (o.hints && typeof o.hints === 'object' && !Array.isArray(o.hints)) {
      for (const [k, v] of Object.entries(o.hints).slice(0, OPT_LABELS_MAX)) { const t = text(v, 60); if (t) hints[k] = t }
    }
    return { group: text(o.group, 16), hint: text(alt && alt.hint ? alt.hint : o.hint, 60), modes: modes && modes.length ? modes : null, labels, hints }
  }

  /*
   * v1.9 (interface 2) : illustrations d'un jeu officiel, rendues en PNG par make-shots et listées dans index.json
   * (art : { <clé> : <chemin relatif> }). Seules les clés de la forme commune passent, et un chemin n'est gardé que s'il
   * reste sous /assets/games/ : ni « .. », ni autre site. Relatif, il part du dossier du jeu (art/…) ou du dossier des
   * jeux (<slug>/art/…).
   */
  const ART_KEY = /^(cover|mode:[a-z][a-z0-9]{1,11}|opt:[a-z][a-zA-Z0-9]{0,15}(=[^\s=:/\\]{1,32})?|item:[a-z0-9-]{1,24}|avatar:[0-7]|tip:[0-9]{1,2}|preset:[a-z][a-z0-9]{1,11}|emote:[0-3])$/
  const ART_PATH = /^[a-z0-9][a-z0-9_./-]{0,120}\.png$/i
  function cleanArt(raw, slug) {
    const out = {}
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
    for (const [key, path] of Object.entries(raw).slice(0, ART_MAX)) {
      if (!ART_KEY.test(key) || typeof path !== 'string') continue
      const rel = path.replace(/^\/assets\/games\//, '').replace(/^\.\//, '')
      if (!ART_PATH.test(rel) || rel.includes('..') || rel.includes('//')) continue
      out[key] = '/assets/games/' + (rel.startsWith(slug + '/') ? rel : slug + '/' + rel)
    }
    return out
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
    // NOTE 2026-12 (perso, §28.1) : persos de la base, que seul le meta du noyau décrit ; jamais en foule.
    meta.cast = players.teams === undefined ? cleanCast(said('cast'), meta.theme) : null
    // Les faits de chaque mode (rythme, effectif, durée, disposition, fiche) ne sont que dans le meta de l'iframe ; une
    // fiche de serveur qui les liste sans ces faits ne sert qu'à défaut.
    // v1.10 (§20.4, §20.5, §20.7) : option à fair, préréglages et camps, que seul le meta du noyau décrit ; null sans eux.
    meta.optFair = optionFair(meta.options)
    meta.presets = cleanPresets(said('presets'))
    meta.sides = meta.goal === 'versus' && players.teams === undefined && (format === 'round' || format === 'match') ? cleanSides(said('sides')) : null
    meta.variants = cleanVariants(framed && Array.isArray(framed.variants) ? framed.variants : card.variants, meta)
    // v1.10 (§23.3, Q1-15) : fiche d'aides de la base, que seul le meta du noyau décrit ; jamais en foule (équipes).
    meta.aids = players.teams === undefined ? cleanAids(said('aids')) : null
    // v1.10 (B17, Q1-6) : durée médiane d'une partie par mode, affichée sur la tuile du mode ; null sans déclaration.
    meta.durations = cleanDurations(said('durations'))
    return meta
  }

  // { base, <id de mode> : secondes } revérifié comme le noyau (entiers de 30 à 3 600) ; une clé fausse est oubliée.
  function cleanDurations(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const out = {}
    for (const [key, v] of Object.entries(raw)) {
      if (/^[a-z][a-z0-9-]{0,15}$/.test(key) && Number.isInteger(v) && v >= 30 && v <= 3600) out[key] = v
    }
    return Object.keys(out).length ? out : null
  }

  // « environ 4 min » : une durée déclarée se dit à la minute près, jamais à la seconde (c'est une médiane).
  function durationText(sec) {
    if (!Number.isInteger(sec)) return ''
    return sec < 90 ? 'environ 1 min' : 'environ ' + Math.round(sec / 60) + ' min'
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
    // v1.13 (§22.13) : rounds.option du noyau, nom de l'option qui règle les manches à gagner ; matchRounds en lit la valeur.
    const option = !Array.isArray(raw) && typeof raw.option === 'string' && OPT_KEY.test(raw.option) ? raw.option : null
    return option ? { wins, max, option } : { wins, max }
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

  /* ---------- v1.10 (PROTOCOL §20) : option set, fair par valeur, préréglages, camps ---------- */

  // NOTE 2026-12 (§20.2) : hors du jeu, la valeur d'un set est un masque entier (bit i pour choices[i]) ; l'écran le
  // tient tel quel dans S.options, comme le fil (pick opt, data.pre, begin). La définition vient du meta de l'iframe,
  // donc d'un code tiers : un set mal formé n'est pas réglable et garde son défaut.
  const SET_LIM = { CHOICES: [2, 8], ID: /^[a-z][a-z0-9]{0,15}$/ }
  function setInfo(o) {
    const c = o && Array.isArray(o.choices) ? o.choices : null
    if (!c || c.length < SET_LIM.CHOICES[0] || c.length > SET_LIM.CHOICES[1] || new Set(c).size !== c.length) return null
    if (c.some((x) => typeof x !== 'string' || !SET_LIM.ID.test(x))) return null
    const min = Number.isInteger(o.min) ? clampInt(o.min, 0, c.length) : 0
    const max = Number.isInteger(o.max) ? clampInt(o.max, min, c.length) : c.length
    return { choices: c, min, max }
  }
  const bitCount = (m) => { let n = 0; for (let x = m; x; x >>= 1) n += x & 1; return n }
  // Liste de cases (défaut, préréglage) ou masque → masque ; -1 si la valeur ne va pas dans les bornes du set.
  function setMaskOf(o, v) {
    const info = setInfo(o)
    if (!info) return -1
    let m = -1
    if (Number.isInteger(v)) m = v >= 0 && v < 1 << info.choices.length ? v : -1
    else if (Array.isArray(v) && new Set(v).size === v.length && v.every((x) => info.choices.includes(x))) m = v.reduce((s, x) => s | (1 << info.choices.indexOf(x)), 0)
    return m >= 0 && bitCount(m) >= info.min && bitCount(m) <= info.max ? m : -1
  }
  const setCases = (o, m) => { const info = setInfo(o); return info ? info.choices.filter((_, i) => m & (1 << i)) : [] }
  // Valeur par défaut telle que l'écran la tient : masque pour un set (0 si le défaut déclaré sort des bornes).
  const optDefault = (o) => (o && o.type === 'set' ? Math.max(0, setMaskOf(o, o.default)) : o ? o.default : undefined)

  // NOTE 2026-12 (§20.4, J6) : table résolue par le noyau, cartes comprises (meta().options.<clé>.fair), revérifiée ici
  // comme players.fair : 32 valeurs au plus, chacune une liste de 1 à 8 entiers croissants de 1 à 8, jamais le défaut.
  function cleanFairTable(raw, o) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !o || (o.type !== 'choice' && o.type !== 'range')) return null
    const out = {}
    for (const [v, list] of Object.entries(raw).slice(0, OPT_LABELS_MAX)) {
      const ok = o.type === 'choice' ? Array.isArray(o.choices) && o.choices.includes(v)
        : /^-?\d{1,9}$/.test(v) && Number(v) >= o.min && Number(v) <= o.max
      if (!ok || v === String(o.default)) continue
      const clean = cleanFair(list, { min: 1, max: PARTY_SEATS })
      if (clean) out[v] = clean
    }
    return out
  }
  // La seule option qui porte fair (J6) : { key, table }, ou null.
  function optionFair(options) {
    for (const [key, o] of Object.entries(options || {})) {
      const table = o && o.fair !== undefined ? cleanFairTable(o.fair, o) : null
      if (table) return { key, table }
    }
    return null
  }
  // « 2 · 4 · 8 joueurs », sous une valeur d'une option à fair.
  const fairLine = (list) => list.join(' · ') + ' joueur' + (list.length > 1 || list[0] > 1 ? 's' : '')

  // NOTE 2026-12 (§20.5, J7) : préréglages d'un mode, revérifiés ; leurs valeurs le sont au moment de les poser
  // (validOption), contre les options montrées par le mode.
  const PRESET_LIM = { COUNT: [2, 4], ID: /^[a-z][a-z0-9]{1,11}$/, LABEL: [2, 16], HINT: 60, STORE: 'arcadian.presets' }
  // Clé réservée de pick opt pour choisir un préréglage (J7 l'interdit comme identifiant d'option).
  const PRESET_KEY = 'preset'
  function cleanPresets(raw) {
    if (!Array.isArray(raw) || raw.length < PRESET_LIM.COUNT[0]) return null
    const out = []
    for (const p of raw.slice(0, PRESET_LIM.COUNT[1])) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !PRESET_LIM.ID.test(p.id) || out.some((q) => q.id === p.id)) continue
      const label = variantLabel(p.label).slice(0, PRESET_LIM.LABEL[1])
      if (!label) continue
      const hint = typeof p.hint === 'string' ? p.hint.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, PRESET_LIM.HINT) : ''
      const pl = Array.isArray(p.players) && p.players.length === 2 && p.players.every((n) => Number.isInteger(n) && n >= 1 && n <= PARTY_SEATS) && p.players[0] <= p.players[1] ? p.players.slice() : null
      const values = p.values && typeof p.values === 'object' && !Array.isArray(p.values) ? p.values : {}
      out.push({ id: p.id, label, hint, players: pl, values })
    }
    return out.length >= PRESET_LIM.COUNT[0] ? out : null
  }

  // NOTE 2026-12 (§20.7, P10) : tailles de camps, sous-ensemble croissant de 2, 3 et 4.
  const SIDE_SIZES = [2, 3, 4]
  function cleanSides(raw) {
    const s = raw && typeof raw === 'object' && Array.isArray(raw.sizes) ? raw.sizes : null
    if (!s || s.length < 1 || s.length > 3) return null
    for (let i = 0; i < s.length; i++) if (!SIDE_SIZES.includes(s[i]) || (i > 0 && s[i] <= s[i - 1])) return null
    return { sizes: s.slice() }
  }
  /*
   * v1.10 (SPEC §23.3, Q1-15) : fiche d'aides revérifiée comme le lint (meta du noyau, code d'un tiers) :
   * { boost: { label, steps, def } | null, assist: [{ id, label, cost }] }, l'un des deux au moins ; null sinon.
   */
  function cleanAids(raw) {
    if (!raw || typeof raw !== 'object') return null
    const L = Object.assign({}, AIDS_DEFAULTS, kernelTables().AIDS || {})
    const text = (v, lo, hi) => typeof v === 'string' && v.trim().length >= lo && v.length <= hi
    let boost = null
    if (raw.boost) {
      const b = raw.boost
      const steps = Array.isArray(b.steps) ? b.steps : []
      const ok = text(b.label, 2, L.LABEL) && steps.length >= L.STEPS_MIN && steps.length <= L.STEPS_MAX
        && steps.every((s) => text(s, L.STEP[0], L.STEP[1])) && Number.isInteger(b.def) && b.def >= 0 && b.def < steps.length
      if (!ok) return null
      boost = { label: b.label, steps: steps.slice(), def: b.def }
    }
    const list = raw.assist === undefined ? [] : raw.assist
    if (!Array.isArray(list) || list.length > L.ASSIST_MAX) return null
    const assist = []
    for (const a of list) {
      if (!a || !OPT_KEY.test(String(a.id)) || assist.some((x) => x.id === a.id)) return null
      if (!text(a.label, 2, L.LABEL) || !text(a.cost, L.COST[0], L.COST[1])) return null
      assist.push({ id: a.id, label: a.label, cost: a.cost })
    }
    return boost || assist.length ? { boost, assist } : null
  }
  // Tirage des camps à graine fixe (même générateur que le noyau, mulberry32) : rejouable, et sans Math.random.
  function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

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
    // v1.10 : un mode qui ne dit rien de presets ou de sides garde ceux de la base ; les camps n'existent qu'en versus,
    // en manche ou en match, hors foule (P10).
    const presets = v.presets === undefined ? base.presets || null : cleanPresets(v.presets)
    const campsOk = goal === 'versus' && players.teams === undefined && (format === 'round' || format === 'match')
    const sides = !campsOk ? null : v.sides === undefined ? base.sides || null : cleanSides(v.sides)
    return { id: v.id, label, mode, turnSeconds, turnOption, format, goal, stages, rounds, players, duration, controls, howto, bets, presets, sides }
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

  // Ligne de faits d'un bouton de mode (« Tour par tour · 2–6 joueurs »), puis ce qui le distingue encore.
  // NOTE 2026-12 (2.12, débordements n° 1 et 2) : formes courtes sur la carte, qui fait 414 px à quatre modes ;
  // « Tour par tour · 2 à 8 joueurs » passait sur deux lignes et « Survie : bats le record · Tous ensemble contre le
  // jeu » sur trois. La forme longue va dans l'infobulle du mode (tipContent) et sur la fiche (playersText).
  const playersShort = (pl) => (pl.teams !== undefined ? pl.teams + ' équipes' : pl.min === pl.max ? plural(pl.min, 'joueur', 'joueurs')
    : pl.min + '–' + pl.max + ' joueurs')
  function variantFacts(v) {
    const more = [formatCaption(v.format, v.stages, v.rounds)]
    if (v.goal === 'coop') more.push('Tous contre le jeu')
    return { main: (MODE_LABELS[v.mode] || MODE_LABELS.realtime) + ' · ' + playersShort(v.players), more: more.filter(Boolean).join(' · '),
      long: (MODE_LABELS[v.mode] || MODE_LABELS.realtime) + ' · ' + playersText(v.players) + (v.goal === 'coop' ? ' · Tous ensemble contre le jeu' : '') }
  }

  // Seuls ces champs changent d'un mode à l'autre ; titre, accroche, options et robots restent ceux du jeu.
  const VARIANT_FIELDS = ['mode', 'turnSeconds', 'turnOption', 'format', 'goal', 'stages', 'rounds', 'players', 'duration', 'controls', 'howto', 'bets', 'presets', 'sides']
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
  const RELAY_PER_SEC = { tell: 5, rumble: 5, screen: 12, ask: 5, cause: 5 }
  // Taille maximale d'une image privée si le noyau chargé ne la publie pas (ArcadianKernel.PHONE.MAX_CHARS, §9.2).
  const PHONE_MAX_CHARS = 6000
  const cleanTell = (text) => String(text == null ? '' : text).slice(0, 200).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9 .,!?:+=/'%-]/g, ' ').replace(/ +/g, ' ').trim().slice(0, TELL_CHARS).trim()
  // NOTE 2026-12 (2.12.1, PROTOCOL §27.3) : image nommée par a.tell(p, texte, { art }), au motif d'une clé d'art comme
  //   le relais la revérifie ; autre chose est oublié et le message part seul, comme avant la v1.15.
  const TELL_ART = /^[a-z]+(:[a-z0-9=_-]+)?$/
  const cleanTellArt = (art) => (typeof art === 'string' && art.length <= 48 && TELL_ART.test(art) ? art : '')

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
  // v1.12 (§22.3) : emote, son court sous la bulle d'une émote.
  const HOST_SFX = ['coin', 'blip', 'power', 'emote']
  /*
   * NOTE 2026-11 : salon et podium se jouent sur le son de l'écran, qui s'éveille au premier geste sur la page et survit
   * au cadre ; la manche (play, tense) dans le bac à sable. Ces deux fichiers ne partent donc jamais au cadre : sa fin de
   * manche passe seule au podium (sandbox.js), qui y reste muet au lieu de jouer une seconde fois par-dessus l'écran.
   */
  // v1.9 (interface 5) : menu, musique des choix (mode, réglages, mises), jouée par l'écran comme lobby et podium.
  const HOST_PHASES = ['lobby', 'menu', 'podium']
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
    const out = { font: { title: font(f.title), text: font(f.text) }, colors,
      radius: num(raw.radius, lim.RADIUS, lim.DEFAULT_RADIUS), border: num(raw.border, lim.BORDER, lim.DEFAULT_BORDER) }
    const players = cleanThemePlayers(raw.players, colors.bg, ratio)
    if (players) out.players = players
    // v1.10 (§20.7, Q5) : couleurs des deux camps, distinctes et lisibles sur le fond ; ignorées seules si fausses.
    const sides = Array.isArray(raw.sides) && raw.sides.length === 2 ? raw.sides.map((c) => (typeof c === 'string' && HEX6.test(c) ? c.toLowerCase() : null)) : null
    if (sides && !sides.includes(null) && sides[0] !== sides[1] && !(ratio && sides.some((c) => ratio(c, colors.bg) < 3))) out.sides = sides
    return out
  }

  // v1.9 (interface 1, Q5) : couleurs des huit places, en #rrggbb dans meta().theme.players ; huit distinctes, chacune à
  // 3 de contraste au moins sur le fond. Une liste fausse est ignorée seule : le thème reste, les places reprennent le
  // néon d'Arcadian (PLAYER_COLORS), comme avant la v1.9.
  function cleanThemePlayers(raw, bg, ratio) {
    if (!Array.isArray(raw) || raw.length !== 8) return null
    const out = raw.map((c) => (typeof c === 'string' && HEX6.test(c) ? c.toLowerCase() : null))
    if (out.includes(null) || new Set(out).size !== 8) return null
    if (ratio && out.some((c) => ratio(c, bg) < 3)) return null
    return out
  }

  /*
   * NOTE 2026-12 (perso, PROTOCOL §28.1, U1) : cast revérifié comme le noyau, puisque le meta vient de l'iframe : base
   * d'un jeu plat à theme.players, 8 noms de couleurs, 2 à 8 persos { id, label }. Faux ou absent : null, et le
   * salon garde ses couleurs par place (assignColors), comme un jeu d'avant la v1.15.
   */
  function cleanCast(raw, theme) {
    if (!theme || !theme.players || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const lim = Object.assign({}, CAST_DEFAULTS, kernelTables().CAST || {})
    const word = (v, n) => typeof v === 'string' && v.trim() === v && v.length >= 1 && v.length <= n && !/[\u0000-\u001f\u007f-\u009f]/.test(v)
    const distinct = (list) => new Set(list.map((t) => t.toLowerCase())).size === list.length
    const id = new RegExp(typeof lim.ID === 'string' ? lim.ID : CAST_DEFAULTS.ID)
    const colors = raw.colors
    if (!Array.isArray(colors) || colors.length !== lim.COLORS || !colors.every((c) => word(c, lim.COLOR_LABEL)) || !distinct(colors)) return null
    const shapes = raw.shapes
    if (!Array.isArray(shapes) || shapes.length < lim.SHAPES[0] || shapes.length > lim.SHAPES[1]) return null
    if (!shapes.every((x) => x && typeof x === 'object' && typeof x.id === 'string' && id.test(x.id) && word(x.label, lim.LABEL))) return null
    if (!distinct(shapes.map((x) => x.id)) || !distinct(shapes.map((x) => x.label))) return null
    return { colors: colors.slice(), shapes: shapes.map((x) => ({ id: x.id, label: x.label })) }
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
    if (!any(files) && !any(music) && !any(recipes)) return null
    const out = { files, music, recipes }
    // v1.9 (interface 5) : points de reprise des musiques, { phase : [début, fin] } en secondes, pour une phase jouée.
    const loops = {}
    const given2 = raw.loops && typeof raw.loops === 'object' && !Array.isArray(raw.loops) ? raw.loops : {}
    for (const [ph, span] of Object.entries(given2).slice(0, lim.NAMES)) {
      if (!music[ph] || !Array.isArray(span) || span.length !== 2) continue
      const [a, b] = span
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b > a && b <= SECS_MAX) loops[ph] = [a, b]
    }
    if (any(loops)) out.loops = loops
    return out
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
      // v1.10 (§21.5) : réglages de l'écran (readScreen) ; soundTimer : contrôle de la pastille du son.
      screen: readScreen(), soundTimer: 0,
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
      // v1.9 : art, illustrations du jeu officiel (clé → adresse, cleanArt) ; shots, nombre de ses aperçus (shot-N.png),
      // repli des cartes de mode sans illustration ; qrFor, adresse du QR déjà dessiné (le redessiner coûte).
      art: {}, shots: 0, qrFor: '',
      // optHint : clé du réglage visé (souris, clavier, ou changé par le chef), dont le pied dit l'aide (hint).
      optHint: '',
      // v1.10 (§20.4, §20.5, §20.7, §20.8) : presetId, dernier préréglage posé (la tuile dit « Perso » dès qu'on s'en
      // écarte) ; camps, { t, seed, side: Map(clé d'entrée → 0 | 1) } de la manche qui vient (t = 0 : chacun pour soi) ;
      // fairNote, { text, until } : valeur ramenée au défaut, dite 4 s au pied ; lostDue, compte → { slug, stake } :
      // mise rendue à un partant remplacé, créditée sur sa sauvegarde du moment quand ce compte revient.
      presetId: null, camps: { t: 0, seed: 0, side: new Map(), teams: false, locked: false }, fairNote: null, lostDue: new Map(),
      // v1.11 (§22.2) : bilan, ralenti en cours ou demandé, { from, args, info, timer } (from : l'étape d'avant, rendue
      // au podium ; args : ce que showPodium attend ; info : { who, by, label } dès la réponse start). v1.12 (§22.3) :
      // emoteAt, pid du relais → heure de sa dernière émote acceptée ; bubbles, pid → { node, timer } de sa bulle.
      bilan: null, emoteAt: new Map(), bubbles: new Map(),
      // v1.13 (§22.4) : rot, règle du banc ; played, pid du relais → parties jouées dans la soirée (gardé au départ du
      // siège : un retour par jeton reprend le sien, borné par le plus petit compte des présents) ; skip, pid qui passent
      // la partie qui vient. §22.5 : games, parties finies de la soirée ; ceremony, { timer } de la cérémonie en cours ;
      // hushed, son suspendu faute de téléphone. §22.6 : aim, { node, timer } de la tuile visée par le chef.
      rot: Object.hasOwn(ROT_RULES, store.get('rot')) ? store.get('rot') : 'arrivee',
      played: new Map(), skip: new Set(), games: 0, ceremony: null, hushed: false, aim: null,
      // v1.10 (Q1-16) : chefLost, pid du relais des chefs coupés qui ont passé la main (ils ne la reprennent pas) ;
      // chefTimer, délai CHEF_HANDOVER_MS en cours. Q1-17 : pause, { by, manual, wait } de la pause en cours (by : pid
      // du chef ou null pour l'écran ; wait : pid attendus en coop) ; pauseAt, dernière pause d'un téléphone ;
      // resumeLeft et resumeTimer, décompte de la reprise.
      chefLost: new Set(), chefTimer: 0, pause: null, pauseAt: 0, resumeLeft: 0, resumeTimer: 0,
      // Q1-15 : aidPick, pid → [cran, masque] dit par chaque téléphone ; aidAuto, « Équilibrage auto » ; aidLevel, pid →
      // cran tenu par l'équilibrage. Q1-23 : durable, ce que dit GET /api/health (null : inconnu). Q1-22 : frames,
      // relevé des images de la manche pour ?net=1 ; autoShown, seconde du départ automatique dite aux téléphones.
      aidPick: new Map(), aidAuto: false, aidLevel: new Map(), durable: null, frames: null, autoShown: 0,
      // v1.14 (§23.2) : stepFar, étape la plus avancée atteinte depuis le dernier choix de mode. §23.4 : rulesRev,
      // révision des règles ; rulesAt, fin de la phrase « Les règles ont changé ». §23.3 : teamsNote, { text, until } d'un
      // retour forcé à chacun pour soi ; mixUndo, { side, timer } de « Mélanger » à annuler. §23.5 : playersOpen, panneau
      // « Joueurs » ouvert. §23.6 : tip, { key, node, timer } de l'infobulle.
      stepFar: 'accueil', rulesRev: 0, rulesAt: 0, teamsNote: null, mixUndo: null, playersOpen: false, tip: null,
      // NOTE 2026-12 (perso, PROTOCOL §28.5) : cast, clé d'entrée → paire c × 8 + s du jeu en place (castSlug) ; castAuto,
      // clés dont la paire vient du SDK ; castKeep, slug → { cast, auto } des autres jeux de la soirée ; castOpen, étape
      // Persos atteinte pour ce jeu ; castArt, images des persos dans l'index ; castAt et castHold, redite regroupée en
      // manche (PRE_RETELL_MS). NOTE 2026-12 (2.12.1, avenant carrousel §2.4) : castLook, clé d'entrée → perso regardé
      // (pick look, 0 à 127), sans réserve, pour les cartes de l'étape Persos.
      cast: new Map(), castAuto: new Set(), castLook: new Map(), castKeep: new Map(), castSlug: null, castOpen: false, castArt: false, castAt: 0, castHold: 0,
    }
    if (source.kind === 'party') source.preview = false
    const ui = {}
    let audio = null
    // v1.8 : un son par jeu de la soirée, rangé par slug. NOTE 2026-11 : WebAudio du noyau garde ses fichiers décodés
    // sous leur seul nom de fichier ; deux jeux qui livrent chacun un « coin.mp3 » ne doivent pas partager le même.
    const gameAudios = new Map()
    // Dernier départ de chaque bruitage d'interface (uiSfx).
    const uiSfxAt = new Map()
    // v1.14 (§23.7.5) : écrans distants vus par l'hôte. feat : le relais les connaît (room.feat ; null avant la première
    //   room, où host déclare screens à tout hasard, ignoré d'un relais 2.11, puis plus jamais sans feat) ; sids, sid → pid de la
    //   place liée (scr) ; sent, dernière scène envoyée à tous ; timer, envoi regroupé (SCENE_WAIT_MS).
    const far = { feat: null, sids: new Map(), sent: '', timer: 0, podium: null }
    // §23.7.7 : état de la vue en mode regard (startRegard) ; null sur un écran hôte.
    const R = source.kind === 'regard' ? { pass: '', h: '', rk: '', sid: 0, name: '', scene: null, scenes: true, game: null,
      gameKey: '', hc: true, seat: true, mirror: null, mirrorReady: false, tries: 0, since: 0, done: false, lastNeed: 0 } : null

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
      ui.pauseTool = el('button', { class: 'host-tool host-tool--pause', type: 'button', onclick: () => togglePause() })
      ui.muteTool = el('button', { class: 'host-tool', type: 'button', onclick: toggleMute })
      ui.fullTool = el('button', { class: 'host-tool', type: 'button', onclick: toggleFullscreen })
      // v1.10 (§21.5) : réglages de l'écran (couleurs, secousses, texte, son), sur la toile (buildSetup).
      // NOTE 2026-12 : « Écran » et non « Réglages », nom déjà pris par l'étape des réglages de la partie.
      ui.setupTool = el('button', { class: 'host-tool host-tool--setup', type: 'button', text: 'Écran', 'aria-haspopup': 'dialog',
        title: 'Réglages de l’écran', onclick: () => openSetup() })
      ui.restartTool = el('button', { class: 'host-tool hidden', type: 'button', text: 'Recommencer', onclick: () => restartPreview() })
      // v1.10 (Q1-15) : « Équilibrage auto » d'un jeu qui déclare aids : réglable ici ou par le chef entre deux manches,
      // et dit au bandeau pendant la manche quand il est allumé (renderAidTool).
      ui.aidTool = el('button', { class: 'host-tool host-tool--aid hidden', type: 'button', 'aria-pressed': 'false',
        title: 'Après chaque manche, le gagnant perd un cran d’aide et les autres en gagnent un', onclick: () => setAidAuto(!S.aidAuto) })
      // v1.8 (décision du propriétaire, 2026-11-29) : après l'accueil, le QR se cache ; ce bouton le rouvre pour un
      // retardataire, un second appui le referme (renderJoinMode).
      // v1.9 (maquettes de l'audit ux) : pastille « Rejoindre » du bandeau, petit QR et code de la salle, à toutes les
      // étapes après l'accueil ; un appui ouvre le grand QR par-dessus l'étape (toggleQr).
      ui.qrMini = el('span', { class: 'host-tool__qr', 'aria-hidden': 'true' })
      ui.qrCode = el('span', 'host-tool__code', '····')
      ui.qrTool = el('button', { class: 'host-tool host-tool--qr hidden', type: 'button', 'aria-pressed': 'false',
        title: 'Montrer le QR code pour rejoindre', 'aria-label': 'Montrer le QR code pour rejoindre', onclick: () => toggleQr() },
      ui.qrMini, el('span', 'host-tool__join', el('span', 'host-tool__label', 'Rejoindre'), ui.qrCode))
      // v1.14 (§23.5) : « Joueurs », à côté de « Rejoindre », à toute étape du salon (togglePlayers).
      ui.playersTool = el('button', { class: 'host-tool host-tool--players hidden', type: 'button', text: 'Joueurs', 'aria-expanded': 'false',
        'aria-pressed': 'false', 'aria-controls': 'host-roster-view', title: 'Voir les joueurs : grade, or, victoires', onclick: () => togglePlayers() })
      ui.eventTag = el('span', 'host-top__event hidden')
      // v1.8 (§18.5) : dans un jeu thémé, le titre du jeu à la place du logo d'Arcadian, que la feuille cache (applyLook).
      ui.topTitle = el('span', 'host-top__title hidden')
      // v1.9 : étapes de l'avant-partie dans le bandeau (renderSteps), faites, en cours et à venir.
      ui.steps = el('ol', { class: 'host-steps hidden', 'aria-label': 'Étapes avant la partie' })
      ui.top = el('header', 'host-top',
        el('a', { class: 'host-top__logo', href: '/', text: 'Arcadian', target: source && source.preview ? '_blank' : null }),
        ui.topTitle, ui.eventTag, ui.steps, el('div', 'host-tools', ui.qrTool, ui.playersTool, ui.restartTool, ui.aidTool, ui.pauseTool, ui.muteTool, ui.setupTool, ui.fullTool))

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
      /*
       * v1.9 (décision 1, interface 8) : toile de 1920 × 1080 pour l'avant-partie, la grille de la soirée et le podium,
       * mise à l'échelle entière par transform (fitCanvas) et centrée ; hors 16:9, le cadre qui la porte montre des
       * bandes à la couleur du jeu. Rien n'y défile : la feuille place les trois bandes (bandeau, une décision, pied).
       * Le bandeau du haut (ui.top) y entre avec elle (syncCanvas) et revient au-dessus du jeu pendant la manche.
       */
      ui.canvasHead = el('div', 'host-stage__head')
      /*
       * v1.11 (§22.2) : calque du ralenti, posé sur la toile laissée transparente au-dessus du jeu (data-bilan) : bandeau
       * « RALENTI » en haut, l'auteur à sa couleur et ce qui s'est passé, « Passer » en bas. Jamais « killcam ».
       */
      ui.bilanWho = el('span', 'host-bilan__who')
      ui.bilanLabel = el('span', 'host-bilan__label')
      // NOTE 2026-12 (audit 2.11.3, 9) : le même mot que sur le téléphone du chef.
      ui.bilanSkip = button('Passer le ralenti', 'btn--primary btn--lg host-bilan__skip', () => finishBilan(true))
      ui.bilan = el('div', { class: 'host-bilan hidden', role: 'status', 'aria-live': 'polite' },
        el('div', 'host-bilan__band', el('span', 'host-bilan__tag', el('span', { class: 'host-bilan__dot', 'aria-hidden': 'true' }), 'RALENTI'),
          ui.bilanWho, ui.bilanLabel),
        el('div', 'host-bilan__foot', ui.bilanSkip))
      // v1.12 (§22.3) : bulles des émotes, au-dessus de tout ce que porte la toile, sans jamais prendre un clic.
      ui.emotes = el('div', { class: 'host-emotes', 'aria-hidden': 'true' })
      // v1.13 (§22.5) : cérémonie de fin de soirée, sur toute la toile, aux couleurs du jeu choisi s'il est thémé.
      ui.ceremony = el('div', { class: 'host-ceremony hidden', role: 'dialog', 'aria-label': 'Fin de la soirée' })
      buildSetup()
      /*
       * v1.10 (Q1-5) : chargement, erreur, pause et plantage passent sur la toile, à ses tailles de texte (--fs-note à 26 px
       * de toile, 26 px en 1080p) : posés en pleine page, ils tombaient à 14 px sur une télé de salon.
       */
      // v1.14 (§23.6) : une seule infobulle, dans la toile, mise à l'échelle avec elle (watchTips).
      ui.tip = el('div', { class: 'host-tip hidden', role: 'tooltip', id: 'host-tip' })
      ui.canvas = el('div', { class: 'host-stage', 'data-w': CANVAS.W, 'data-h': CANVAS.H }, ui.canvasHead, ui.loading, ui.error,
        ui.lobby, ui.podium, ui.bilan, ui.pause, ui.crash, ui.setup, ui.ceremony, ui.emotes, ui.tip)
      watchTips()
      ui.canvasWrap = el('div', 'host-stage-wrap hidden', ui.canvas)
      // Géométrie posée ici et non par la feuille seule : sans elle, une feuille en retard laisserait la page défiler.
      for (const [k, v] of [['position', 'fixed'], ['inset', '0'], ['overflow', 'hidden']]) ui.canvasWrap.style.setProperty(k, v)
      for (const [k, v] of [['position', 'absolute'], ['left', '0'], ['top', '0'], ['width', CANVAS.W + 'px'], ['height', CANVAS.H + 'px'],
        ['transform-origin', '0 0']]) ui.canvas.style.setProperty(k, v)
      ui.toasts = el('div', { class: 'host-toasts', 'aria-live': 'polite' })
      // v1.10 (Q1-9) : tant que le navigateur retient le son de l'écran (aucun geste encore), une pastille le dit ; un
      // toucher sur elle est le geste qui réveille les contextes (wake du noyau, sur la fenêtre).
      ui.soundPill = el('button', { class: 'host-sound-pill hidden', type: 'button', text: 'Touche pour activer le son',
        onclick: () => { resumeAudio(); later(checkSound, 200) } })
      root.append(ui.top, ui.banner, ui.canvasWrap, ui.stage, ui.toasts, ui.soundPill)
      updateTools()
    }

    // Échelle de la toile : min(largeur / 1920, hauteur / 1080), centrée. NOTE 2026-12 : sur le téléphone qui héberge
    // (S.solo), 1920 px ramenés à 390 donneraient des textes de 5 px : la toile y reste dans le flux (data-fit="flow") et
    // la feuille la dispose en colonne.
    function fitCanvas() {
      if (!ui.canvasWrap || ui.canvasWrap.classList.contains('hidden')) return
      if (S.solo) {
        ui.canvasWrap.dataset.fit = 'flow'
        // NOTE 2026-12 (audit 2.11.3, 28) : en colonne, la navigation quitte le pied pour rester collée en bas (sticky,
        //   shell.css) : au bout de treize réglages, « Suivant » était à plus de 1 000 px sous le pouce.
        if (ui.startRow && ui.lobby && ui.startRow.parentNode !== ui.lobby) ui.lobby.append(ui.startRow)
        for (const k of ['position', 'width', 'height', 'transform']) ui.canvas.style.removeProperty(k)
        ui.canvasWrap.style.setProperty('overflow', 'auto')
        return
      }
      const w = ui.canvasWrap.clientWidth || window.innerWidth
      const h = ui.canvasWrap.clientHeight || window.innerHeight
      const k = Math.min(w / CANVAS.W, h / CANVAS.H)
      if (!(k > 0)) return
      // Backlog n° 38 : translation arrondie au pixel de l'appareil, pour une toile nette à toutes les tailles.
      const dpr = window.devicePixelRatio || 1
      const x = Math.round((w - CANVAS.W * k) / 2 * dpr) / dpr
      const y = Math.round((h - CANVAS.H * k) / 2 * dpr) / dpr
      ui.canvasWrap.dataset.fit = 'scale'
      if (ui.startRow && ui.footRow && ui.startRow.parentNode !== ui.footRow) ui.footRow.append(ui.startRow)
      ui.canvas.style.setProperty('transform', 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) scale(' + k.toFixed(5) + ')')
      ui.canvas.style.setProperty('--stage-k', k.toFixed(5))
    }

    // La toile se montre au salon, sur la grille de la soirée et au podium (vue game, résultats ouverts) ; le bandeau du
    // haut la suit, sinon il reste à sa place de barre d'outils au-dessus du jeu.
    function syncCanvas() {
      if (!ui.canvasWrap) return
      const podium = !ui.podium.classList.contains('hidden')
      // v1.11 (§22.2) : pendant l'étape bilan, la toile reste montrée, transparente, par-dessus le jeu figé ou rejoué
      // (bandeau du ralenti, bulles des émotes) ; la barre d'outils garde alors sa place de manche, hors de la toile.
      const bilan = Boolean(S.bilan) && !podium
      // v1.10 (Q1-5) : chargement, erreur, pause, plantage et réglages de l'écran sont aussi sur la toile.
      const over = [ui.pause, ui.crash, ui.setup].some((node) => node && !node.classList.contains('hidden'))
      const on = S.view === 'lobby' || S.view === 'party' || S.view === 'loading' || S.view === 'error' || S.view === 'ended' || podium || over || bilan
      ui.canvasWrap.classList.toggle('hidden', !on)
      if (podium) root.dataset.podium = 'on'
      else delete root.dataset.podium
      if (bilan) root.dataset.bilan = 'on'
      else delete root.dataset.bilan
      const home = on && !bilan ? ui.canvasHead : root
      if (ui.top.parentNode !== home) home.prepend(ui.top)
      fitCanvas()
    }

    function buildLobby() {
      // NOTE 2026-12 (demande du propriétaire) : le QR s'ouvre en plein écran d'un clic, d'un toucher ou au clavier, pour
      //   un retardataire au fond de la pièce ; d'où un bouton et non plus une image.
      ui.qr = el('div', { class: 'host-qr', role: 'button', tabindex: '0', 'aria-expanded': 'false',
        'aria-label': 'QR code pour rejoindre la partie : agrandir', title: 'Agrandir le QR code' })
      ui.qr.addEventListener('keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) toggleQr()
      })
      ui.code = el('div', { class: 'host-join__code', text: '····' })
      ui.address = el('strong', 'host-join__address')
      ui.joinNote = el('p', 'host-join__note hidden')
      // §14.6 : le lien direct ne s'ouvre qu'entre appareils d'un même réseau qui se voient (pas un Wi-Fi invité qui
      // isole les appareils) ; montré seulement quand cet écran l'a allumé (startNet), sinon ce serait une fausse promesse.
      // NOTE 2026-12 (demande du propriétaire) : ce conseil et la ligne LNA (startNet) vivent sous les joueurs (ui.roster) :
      //   dans la carte du QR, ils prenaient près de 390 px de sa hauteur et le QR tombait à 240 px.
      ui.joinNet = el('p', { class: 'host-join__net hidden', text: 'Pour une manette plus rapide : connecte tous les téléphones au Wi-Fi de cet écran (pas le réseau invité).' })
      // v1.9 (maquette tv-1) : « Scanne pour jouer », le QR (420 px au moins), puis l'adresse et le code en grand.
      ui.join = el('aside', 'host-join card',
        el('h2', { class: 'host-join__title', text: 'Scanne pour jouer' }),
        el('p', { class: 'host-join__how', text: 'Ton téléphone devient ta manette' }),
        ui.qr,
        el('p', { class: 'host-join__or' }, 'ou va sur ', ui.address, ' et tape'), ui.code, ui.joinNote)
      // v1.8 : rouverte par le bouton « QR code » du haut (renderJoinMode), un clic sur elle la referme. NOTE 2026-12 :
      //   à l'accueil aussi, un clic sur le QR l'agrandit ; agrandi, un clic n'importe où le referme.
      ui.join.addEventListener('click', (e) => {
        if (ui.join.classList.contains('is-open') || ui.qr.contains(e.target)) toggleQr()
      })
      ui.join.addEventListener('keydown', (e) => {
        if (!ui.join.classList.contains('is-open') || e.target !== ui.join) return
        if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); toggleQr() }
      })

      // v1.9 : titre de l'étape et ce qu'elle demande (qui choisit, où), une seule ligne sous le bandeau ; à droite,
      // ce qui l'accompagne (mode en cours et « Tout par défaut » aux réglages).
      // v1.14 (n° 50) : le titre prend le focus après un saut d'étape, d'où tabindex -1.
      ui.stepTitle = el('h1', { class: 'host-step__title', tabindex: '-1' })
      ui.stepSub = el('p', { class: 'host-step__sub', 'aria-live': 'polite' })
      ui.stepAside = el('div', 'host-step__aside')
      // Audit 2.11.3, 29 : « Étape 2 sur 6 », montré seulement en colonne (téléphone qui héberge), où la barre est cachée.
      ui.stepNum = el('p', 'host-step__num')
      ui.stepHead = el('div', 'host-step', el('div', 'host-step__text', ui.stepNum, ui.stepTitle, ui.stepSub), ui.stepAside)

      ui.eyebrow = el('span', { class: 'eyebrow', text: 'Salon' })
      ui.title = el('h1', 'host-game__title')
      ui.tagline = el('p', 'host-game__tagline')
      ui.facts = el('div', 'host-game__facts')
      // v1.9 : couverture du jeu (art cover, sinon son premier aperçu) sous l'accroche, à l'accueil.
      ui.cover = el('div', { class: 'host-cover', 'aria-hidden': 'true' })
      // §17.2 : le mode est la première chose qu'on règle d'un jeu riche. v1.9 (maquette tv-2) : une carte illustrée par
      // mode (art mode:<id>, sinon un aperçu), son nom, son rythme et son effectif, son but et ce qu'il promet.
      ui.variants = el('div', { class: 'host-variants__list', role: 'radiogroup', 'aria-label': 'Mode de jeu' })
      ui.variantBox = el('section', 'host-variants hidden', ui.variants)
      ui.count = el('span', 'host-roster__count')
      ui.players = el('ul', { class: 'host-players', 'aria-live': 'polite' })
      // Place de la liste à l'accueil (en grand, dans le corps) ; aux autres étapes, elle descend au pied (renderPre).
      ui.rosterSlot = el('div', 'host-roster__slot')
      // §14.6 : alerte du salon, NET_GRACE_MS après un hello resté sans canal (Wi-Fi invité, isolant, ou 4G).
      ui.rosterNet = el('p', { class: 'host-roster__net hidden', role: 'status', 'aria-live': 'polite' })
      ui.addLocal = button('Jouer sur ce téléphone', 'btn--sm hidden', () => addLocalSeat())
      ui.addBot = button('+ Robot', 'btn--sm', () => addBot())
      // §17.9 : départs égaux du mode choisi sous la liste, et le choix de compléter par des robots (renderFair).
      ui.fairText = el('span', { class: 'host-fair__text', 'aria-live': 'polite' })
      ui.fairToggle = button('Sans robot', 'btn--sm host-fair__toggle', () => toggleFill())
      ui.fair = el('div', 'host-fair hidden', ui.fairText, ui.fairToggle)
      // Soirée gardée : la terminer pour tout le monde, confirmé dans la page (jamais une boîte du navigateur).
      // NOTE 2026-12 : une seule question pour tout l'écran ; placeEnd la pose au pied du salon ou au podium.
      ui.endYes = button('Oui, terminer', 'btn--sm btn--primary', () => askEndSoiree())
      ui.endParty = button('Terminer la soirée', 'btn--sm host-end hidden', () => { S.endAsk = true; renderJoinMode(); ui.endYes.focus() })
      ui.endAsk = el('div', { class: 'host-confirm hidden', role: 'group', 'aria-label': 'Terminer la soirée' },
        // NOTE 2026-12 (2.12, débordements n° 14) : phrase courte, la longue faisait 1 050 px sur une ligne du pied.
        el('span', 'host-confirm__text', 'Terminer la soirée ? Le code ne servira plus.'),
        ui.endYes, button('Annuler', 'btn--sm', () => { S.endAsk = false; renderJoinMode(); ui.endParty.focus() }))
      // v1.9 (maquette tv-3) : réglages du mode choisi en tuiles, rangées par groupe (renderOptions) ; plus de panneau
      // replié : l'étape Réglages n'a que lui à montrer.
      ui.optionsTitle = el('h2', { class: 'host-box__title sr-only', text: 'Réglages' })
      ui.options = el('div', 'host-options')
      ui.optionsBox = el('section', 'host-options-box hidden', ui.optionsTitle, ui.options)
      // La boîte n'a de taille qu'une fois l'étape Réglages montrée : la mesure de fitOptions se refait à ce moment.
      if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitOptions()).observe(ui.optionsBox)
      ui.optionsReset = button('Tout par défaut', 'btn--lg host-options__reset hidden', () => resetOptions())
      // Récapitulatif de l'étape Prêts ? : le mode (son image), les réglages changés et la mise (renderRecap).
      ui.recap = el('section', { class: 'host-recap card hidden', 'aria-label': 'La partie' })
      ui.start = button('Lancer la partie', 'btn--primary btn--lg host-start', () => { autoFullscreen(); startRound() })
      ui.startHint = el('p', { class: 'host-start__hint', 'aria-live': 'polite' })
      // §12.3 : le salon d'un jeu propose aussi d'en changer, sans fermer la salle ni rescanner.
      ui.change = button('Changer de jeu', 'btn--lg host-change hidden', () => openGrid())
      // §15.4 : « Comment jouer », mêmes mots que sur les téléphones, pour expliquer à voix haute en montrant l'écran.
      ui.howtoAim = el('p', 'host-howto__aim')
      // NOTE 2026-12 (audit 2.11.3, 31) : un aperçu, jamais des touches : sur un téléphone qui héberge, on les touchait et
      //   rien ne répondait. inert les sort du toucher et du clavier ; la feuille les estompe et les légende en flux.
      ui.howtoPad = el('div', { class: 'host-howto__pad', 'aria-hidden': 'true', inert: '' })
      ui.howtoKeys = el('ul', 'host-howto__keys')
      ui.howtoTips = el('ul', 'host-howto__tips')
      // v1.15 (§27.2) : barème du jeu (howto.points), après les astuces ; caché sans barème.
      ui.howtoPoints = el('ul', { class: 'host-howto__points', 'aria-label': 'Points' })
      ui.howtoPointsBox = el('div', 'host-howto__points-box hidden', el('h3', 'host-howto__points-title', 'Points'), ui.howtoPoints)
      ui.howto = el('section', { class: 'host-howto card hidden', 'aria-label': 'Comment jouer' },
        el('h2', { class: 'host-box__title', text: 'Comment jouer' }), ui.howtoAim, ui.howtoPad,
        el('div', 'host-howto__notes', ui.howtoKeys, ui.howtoTips, ui.howtoPointsBox))
      // Départ automatique : bandeau, barre de 3 s, « Attendre » ; l'option se retient sur cet écran.
      ui.autoCount = el('span', 'host-auto__count')
      ui.auto = el('div', { class: 'host-auto hidden', role: 'status', 'aria-live': 'assertive' },
        el('span', { class: 'host-auto__title', text: 'Tout le monde est prêt !' }), ui.autoCount,
        button('Attendre', 'btn--sm host-auto__wait', (e) => { e.stopPropagation(); holdAuto() }),
        el('span', { class: 'host-auto__bar', 'aria-hidden': 'true' }, el('i')))
      ui.autoBox = el('input', { type: 'checkbox', class: 'host-auto-opt__box', checked: S.autoOn, onchange: (e) => setAutoOn(e.target.checked) })
      ui.autoOpt = el('label', 'host-auto-opt hidden', ui.autoBox, el('span', null, 'Lancer seul quand tout le monde est prêt'))
      // PROTOCOL §18 (v1.8) : avant-partie en étapes. L'écran garde les commandes du chef (« Retour », « Suivant », qui
      // dit l'étape suivante à l'accueil, la mise commune et la cagnotte) ; renderPre montre ce que l'étape demande.
      ui.back = button('Retour', 'btn--lg host-back hidden', () => moveStep(-1))
      ui.next = button('Suivant', 'btn--primary btn--lg host-next hidden', () => moveStep(1))
      // v1.14 (§23.2, n° 15) : « Partie rapide : Le Puits », le mode et les réglages d'avant, jusqu'aux mises ou aux prêts.
      ui.quick = button('Partie rapide', 'btn--lg host-quick hidden', () => { const q = quickInfo(); if (q) jumpStep(q.to) })
      // v1.9 (maquette tv-4, décision 5) : la mise commune à gauche (montant, plafond, crans, cagnotte en clair), le
      // partage de la cagnotte à droite, en deux cartes ; la réponse de chacun est sur sa pastille du pied.
      ui.betAmount = el('output', { class: 'host-bet__amount', 'aria-live': 'polite', 'data-tip': 'bet' })
      ui.betCap = el('p', 'host-bet__cap')
      ui.betSteps = el('div', { class: 'host-bet__steps', role: 'group', 'aria-label': 'Changer la mise' },
        BET_STEPS.map((d) => button((d > 0 ? '+' : '−') + Math.abs(d), 'btn--lg host-bet__step', () => changeBet(d))))
      ui.betPot = el('p', { class: 'host-bet__pot-total', 'aria-live': 'polite' })
      ui.betWho = el('p', 'host-bet__who')
      ui.betGains = el('p', 'host-bet__gains')
      ui.potBtns = el('div', { class: 'host-bet__pots', role: 'radiogroup', 'aria-label': 'Partage de la cagnotte' },
        POTS.map((pot) => el('button', { class: 'host-bet__pot', type: 'button', role: 'radio', 'data-pot': pot, 'data-tip': 'pot:' + pot, onclick: () => setPot(pot) },
          el('span', { class: 'host-bet__pot-art', 'aria-hidden': 'true' }),
          el('span', 'host-bet__pot-label', POT_LABELS[pot]),
          el('span', 'host-bet__pot-text', pot === 'rangs' ? 'Le 1er prend le plus, les suivants un peu' : 'Le 1er prend toute la cagnotte'))))
      ui.betBox = el('section', { class: 'host-bet hidden', 'aria-label': 'Mises' },
        el('div', 'host-bet__main card', ui.betAmount, ui.betCap, ui.betSteps, ui.betPot, ui.betWho, ui.betGains), ui.potBtns)
      // v1.10 (§20.7) : étape Camps, une seule décision au milieu de la toile : la taille (« Chacun pour soi »,
      // « 2 contre 2 »…), puis les deux camps en colonnes ; « Mélanger » retire au sort, deux clics échangent (renderCamps).
      // v1.14 (§23.3) : « Chacun pour soi » ou « Équipes » ; en équipes, les deux colonnes, le verrou, « Mélanger » et
      // son « Annuler » de 6 s, et la raison d'un choix grisé (no, why) écrite dessous (n° 23).
      ui.campSizes = el('div', { class: 'host-camps__sizes', role: 'radiogroup', 'aria-label': 'Équipes' })
      ui.campCols = el('div', 'host-camps__cols')
      ui.campMix = button('Mélanger', 'btn--lg host-camps__mix', () => mixCamps(true))
      ui.campUndo = button('Annuler', 'btn--lg host-camps__undo hidden', () => undoMix())
      ui.campLock = el('button', { class: 'host-camps__lock', type: 'button', role: 'switch', 'aria-checked': 'false', 'data-tip': 'lock',
        onclick: () => setLock(!S.camps.locked) })
      ui.campNote = el('p', { class: 'host-camps__note hidden', role: 'status', 'aria-live': 'polite' })
      ui.campsBox = el('section', { class: 'host-camps hidden', 'aria-label': 'Équipes' }, ui.campSizes, ui.campCols,
        el('div', 'host-camps__tools', ui.campLock, ui.campMix, ui.campUndo), ui.campNote)
      // NOTE 2026-12 (2.12.1, avenant carrousel §3) : étape Persos, une carte par joueur (CastCards, cast-cards.js), posée
      // dans cette case par buildCards ; la grille de tous les persos et sa liste de droite sont parties.
      ui.castBox = el('section', { class: 'host-cast hidden', 'aria-label': 'Persos' })

      // Vue « soirée » (§12.3) : la salle est ouverte avant tout jeu ; l'hôte choisit dans la grille du catalogue.
      // NOTE 2026-12 (FIN-DE-SOIREE.md, 5) : un seul titre pour la grille ; « Retour au salon » se range à côté.
      ui.pickBack = button('Retour au salon', 'btn--sm hidden', () => closeGrid())
      ui.partyHead = el('div', 'host-party-head',
        el('span', { class: 'eyebrow', text: 'Soirée' }),
        el('div', 'host-roster__head', el('h1', { class: 'host-game__title', text: 'Choisis un jeu' }), ui.pickBack),
        el('p', { class: 'host-game__tagline', text: 'Tout le monde se connecte une seule fois ; on change de jeu sans rescanner.' }))
      ui.grid = el('ul', { class: 'host-grid', 'aria-label': 'Jeux du catalogue' })
      ui.gridNote = el('p', { class: 'host-grid__note', 'aria-live': 'polite' })
      // §16.5 : classement de la soirée en tête de la grille, caché tant qu'aucune manche n'a compté (renderSoiree).
      ui.partyBoard = el('div', 'host-pick__soiree hidden')
      ui.pick = el('section', 'host-pick card',
        ui.partyBoard, ui.gridNote, ui.grid)

      /*
       * v1.9 (décision 1, maquettes tv-1 à tv-5) : deux bandes de la toile ici, la troisième (bandeau des étapes) étant
       * ui.top. Corps : l'en-tête de l'étape et une seule décision, chaque bloc montré à son étape seule (renderPre,
       * data-step sur la racine) ; à l'accueil, le grand QR à gauche, la couverture et les joueurs à droite. Pied : l'aide
       * du moment, les pastilles des joueurs (sauf à l'accueil), les outils du salon et la navigation. NOTE 2026-11 :
       * joueurs et « Démarrer » restent toujours à l'écran, quel que soit le nombre d'arrivées.
       */
      ui.rosterHead = el('div', 'host-roster__head', el('h2', { class: 'host-box__title', text: 'Joueurs' }), ui.count)
      ui.roster = el('section', 'host-roster', ui.rosterHead, ui.rosterSlot, ui.rosterNet, ui.joinNet)
      ui.rosterSlot.append(ui.players)
      ui.game = el('div', 'host-game', ui.cover, ui.eyebrow, ui.title, ui.tagline, ui.facts)
      ui.welcome = el('div', 'host-welcome', ui.game, ui.roster)
      if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitGame()).observe(ui.game)
      ui.body = el('div', 'host-stage__body',
        ui.stepHead, ui.join, ui.welcome, ui.variantBox, ui.campsBox, ui.castBox, ui.optionsBox, ui.betBox, ui.recap, ui.howto, ui.auto, ui.partyHead, ui.pick)
      ui.footPlayers = el('div', 'host-foot__players')
      // v1.13 (§22.4) : réglage du banc, sur l'écran seulement, montré quand des téléphones attendent (renderRot).
      ui.rotValue = el('strong', 'host-rot__value')
      ui.rot = button('', 'btn--sm host-rot hidden', () => cycleRot())
      ui.rot.title = 'Qui laisse sa place quand on est trop nombreux'
      ui.rot.append(el('span', 'host-rot__label', 'Au banc : '), ui.rotValue)
      ui.footTools = el('div', 'host-foot__tools host-roster__actions', ui.addLocal, ui.addBot, ui.rot, ui.endParty, ui.endAsk, ui.autoOpt)
      ui.foot = el('footer', 'host-stage__foot',
        ui.startHint,
        ui.footRow = el('div', 'host-foot__row', ui.footPlayers, ui.footTools,
          ui.startRow = el('div', 'host-start-row', ui.back, ui.change, ui.quick, ui.next, ui.start)))
      // Mode en cours et « Tout par défaut » à droite du titre des réglages (renderPre).
      // v1.14 (point 7 de la consigne) : un clic sur le mode en cours ramène à l'étape Mode, comme dans un jeu vidéo.
      ui.stepMode = el('span', { class: 'host-step__mode hidden', role: 'button', tabindex: '0', title: 'Changer de mode',
        onclick: () => jumpStep('mode'), onkeydown: (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); jumpStep('mode') } } })
      ui.stepAside.append(ui.stepMode, ui.optionsReset)
      // v1.14 (§23.5) : panneau « Joueurs », par-dessus le corps de l'étape (renderPlayersView).
      ui.playersList = el('ul', 'host-roster-view__list')
      ui.playersNote = el('p', 'host-roster-view__note hidden')
      ui.playersView = el('section', { class: 'host-roster-view hidden', id: 'host-roster-view', role: 'dialog', 'aria-label': 'Joueurs', tabindex: '-1' },
        el('h2', { class: 'host-box__title', text: 'Joueurs' }), ui.playersList, ui.playersNote)
      ui.lobby = el('section', 'host-view host-lobby', ui.body, ui.foot, ui.playersView)
      // Un clic hors du panneau et de son bouton le ferme.
      root.addEventListener('click', (e) => {
        if (S.playersOpen && !ui.playersView.contains(e.target) && !ui.playersTool.contains(e.target)) togglePlayers(false)
      })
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
          // v1.10 (Q1-17) : qui a mis la pause, ou qui l'on attend en coop (renderPauseBox).
          ui.pauseWho = el('p', { class: 'host-pause__who', role: 'status' }),
          el('div', 'host-pause__actions',
            ui.resume = button('Reprendre', 'btn--primary btn--lg', () => resumeRound()),
            button('Retour au salon', 'btn--lg', () => backToLobby()),
            // v1.10 (§21.5) : réglages de l'écran pendant la pause, où les boutons du bandeau sont couverts.
            button('Écran', 'btn--lg', () => openSetup(), { title: 'Réglages de l’écran' })),
          // v1.10 (Q1-17) : « Comment jouer » pendant la pause : but, manette légendée, astuces.
          ui.pauseHow = el('section', { class: 'host-pause__how hidden', 'aria-label': 'Comment jouer' }),
          // NOTE 2026-12 (Q1-17, G9) : plus aucun nom de touche à l'écran ; la phrase dit qui reprend et d'où.
          ui.pauseKeys = el('p', 'host-pause__keys')))
      ui.podium = el('div', { class: 'host-podium hidden', role: 'dialog', 'aria-label': 'Résultats' })
      ui.crash = el('div', { class: 'host-overlay host-crash hidden', role: 'alertdialog' })
      ui.tells = el('div', { class: 'host-tells', 'aria-live': 'polite' })
      ui.miniCode = el('span', 'host-mini__code')
      ui.miniQr = el('div', 'host-mini__qr hidden')
      ui.mini = el('button', { class: 'host-mini hidden', type: 'button', title: 'Rejoindre avec un téléphone', onclick: () => ui.miniQr.classList.toggle('hidden') },
        // NOTE 2026-12 : « Rejoindre » et non « Manette » : la pastille sert à entrer dans la partie.
        el('span', { class: 'host-mini__label', text: 'Rejoindre' }), ui.miniCode, ui.miniQr)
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
      // NOTE 2026-12 (v1.9, interface 8) : la vue de la manche s'appelle host-play ; .host-stage est désormais la toile
      // 16:9 de l'avant-partie et du podium (buildShell), qui porte les résultats (ui.podium) par-dessus le jeu figé.
      // v1.14 (§23.3, demande du propriétaire : « une fois qu'une partie en équipe est lancée on ne voit plus qui est avec
      // qui ») : bandeau des équipes de la manche, forme et couleur de l'équipe, pseudos à leur couleur (renderTeamBar).
      ui.teamBar = el('div', { class: 'host-teambar hidden', role: 'group', 'aria-label': 'Équipes de la partie' })
      ui.stage = el('section', 'host-view host-play', ui.screen, ui.localScreen, ui.localPad, S.solo ? null : ui.countdown, ui.ask, ui.tells, ui.mini, ui.teamBar)
    }

    function setView(view) {
      S.view = view
      clearAim()
      root.dataset.view = view
      // Le départ automatique n'a de sens que dans le salon (§15.4) ; il se réarme au retour si tout le monde est prêt.
      if (view !== 'lobby') stopAuto()
      // NOTE 2026-12 (2.12.1, intégration) : la fenêtre « Joueur au clavier » couvre toute la toile ; restée ouverte quand
      //   le chef lance la manche depuis son téléphone, elle cachait le jeu et la pause (test-monkey, graine 277319427).
      if (view !== 'lobby' && view !== 'ended') closeKeysAsk(true)
      // v1.8 (§18.5, §18.6) : habillage et musique du jeu suivent la vue (salon et manche à ses couleurs ; grille,
      // chargement et erreur à celles d'Arcadian).
      applyLook()
      refreshMusic()
      updateTools()
      // v1.9 : la toile se montre ou se cache avec la vue, et reprend le bandeau du haut.
      syncCanvas()
      sceneSoon()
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
      // NOTE 2026-12 (FIN-DE-SOIREE.md, 6) : dans une soirée gardée, la grille reste la seule liste des jeux.
      if (!actions && !(source && source.preview) && !S.keep) list.push(el('a', { class: 'btn', href: '/games.html', text: 'Voir les jeux' }))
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
      // v1.9 : illustrations (art) et nombre d'aperçus de l'index, pour les cartes et les tuiles de l'avant-partie.
      const shots = entry && Number.isInteger(entry.shots) ? clampInt(entry.shots, 0, 8) : 0
      return { event: null, slug, card: card || { slug, official: true }, official: true,
        sources: { kernel: kit.kernel, game, sandbox: kit.sandbox }, assets: {}, art: cleanArt(entry && entry.art, slug), shots,
        // NOTE 2026-12 (perso, §28.4) : les 64 images avatar-<s>-<c>.png des persos existent pour ce jeu.
        castArt: Boolean(entry && entry.castArt === true) }
    }

    // Le record d'un autre jeu ne vaut rien pour celui-ci : il repart de 0 avant sa propre lecture.
    function adopt(got) {
      S.event = got.event
      S.card = got.card
      S.official = got.official === true
      S.sources = got.sources
      S.assets = got.assets
      S.art = got.art && typeof got.art === 'object' ? got.art : {}
      S.shots = Number.isInteger(got.shots) ? got.shots : 0
      S.castArt = got.castArt === true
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
      else if (m.t === 'tell') onTell(m.pid, m.text, m.art)
      else if (m.t === 'rumble') onRumble(m.pid, m.ms)
      else if (m.t === 'turn') onTurn(m.pid, m.seconds, m)
      else if (m.t === 'screen') onScreen(m.pid, m.pic)
      else if (m.t === 'stage') onStage(m.n, m.total)
      else if (m.t === 'ask') onAsk(m.pid, m.q)
      else if (m.t === 'end') onEnd(m.result)
      else if (m.t === 'subbed') onSubbed(m.pid, m.refund)
      else if (m.t === 'replay') onReplay(m)
      else if (m.t === 'cause') onCause(m.pid, m.text, m.by)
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
      // NOTE 2026-12 (perso, §28.9) : les persos du jeu quitté sont rangés, ceux de ce jeu repris s'il a déjà été joué.
      castSwitch(S.card.slug)
      // v1.9 : les couleurs des places suivent le jeu (theme.players, ou le néon d'Arcadian pour un jeu qui n'en a pas).
      assignColors()
      // §11.3, §17.2 : record du mode choisi, s'il est en survie.
      loadRecord()
      // v1.8 (§18.6) : fichiers du jeu, lus sans retenir le salon ; ils changent de son à leur arrivée.
      loadSound()
      const switched = Boolean(S.switching)
      S.switching = null
      // §12.1 : un jeu foule garde une salle liée à son jeu, ouverte sans party, avec le verrou de manche d'avant.
      if (isCrowd()) S.party = false
      initOptions()
      // v1.10 (Q1-15) : fiche d'aides et équilibrage repartent du défaut avec le jeu.
      resetAids()
      // v1.10 (Q1-23) : la progression d'un jeu à sauvegarde se dit durable ou non au podium.
      if (S.meta.save) loadDurable()
      // §18 (v1.8) : la mise repart du défaut du mode. Premier jeu de la salle, l'accueil ; jeu changé dans une soirée où
      // des téléphones sont déjà là, la première étape après lui (tout le monde a déjà scanné). NOTE 2026-11 : le salon
      // s'ouvrant avant le cadre prêt, des téléphones arrivent pendant l'accueil du premier jeu : il continue.
      resetBets()
      S.step = switched && S.roster.some((p) => p.kind === 'phone' && !p.left) ? stepFrom('accueil', 1) || 'pret' : 'accueil'
      // v1.14 (§23.2 à §23.4) : nouveau jeu, nouvelles règles ; ni étape avancée, ni équipes, ni verrou d'avant.
      S.stepFar = S.step
      S.camps.teams = false
      S.camps.locked = false
      bumpRev()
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
    // NOTE 2026-12 : la page unique de fin de soirée (vue « ended ») garde l'habillage du jeu où l'on a terminé.
    const themed = () => Boolean(gameTheme() && (S.view === 'lobby' || S.view === 'game' || S.view === 'ended'))

    // Thème du jeu : celui du meta du noyau. NOTE 2026-11 (relecture finale, n°2) : le salon s'ouvre avant le cadre prêt
    // (§18.11) ; jusqu'au meta, c'est celui de la fiche d'attente (index.json), revérifié de même. Sans lui, Boom Royal
    // montrait logo, police pixel, néon et « — Arcadian » dans l'onglet, puis basculait d'un coup sur ses couleurs.
    function gameTheme() {
      if (S.meta) return S.meta.theme || null
      if (S.view === 'ended' && S.ended) return S.ended.theme || null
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
      // v1.11 (§22.2) : la musique du podium attend la fin du ralenti.
      const over = Boolean(S.round && S.round.phase === 'over' && !S.bilan)
      // v1.9 (décision 10) : la musique des choix (menu) au mode, aux réglages et aux mises, si le jeu en déclare une ;
      // sinon celle du salon continue.
      const snd = S.meta && S.meta.sound
      const menu = Boolean(snd && snd.music.menu && ['mode', 'reglages', 'persos', 'mises'].includes(S.step) && !source.preview)
      // v1.13 (§22.5) : muette faute de téléphone ; la musique du podium pendant la cérémonie de fin de soirée.
      if (S.hushed) return S.gameAudio.phase(null)
      if (S.ceremony && snd && snd.music.podium) return S.gameAudio.phase('podium')
      // 2026-12 : la page de fin joue la musique du podium du jeu où l'on a terminé (relevée par noteEnded).
      if (S.view === 'ended') return S.gameAudio.phase(S.ended && S.ended.music ? 'podium' : null)
      S.gameAudio.phase(S.view === 'lobby' ? (menu ? 'menu' : 'lobby') : S.view === 'game' && over ? 'podium' : null)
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
        // v1.10 (Q1-9) : bus de l'interface, réglé à part sur l'écran (step 0 : note de base).
        if ((typeof file === 'string' && ga.hasFile(file)) || Object.hasOwn(snd.recipes, name)) return ga.play(name, 0, 'ui')
      }
      if (themed()) return
      if (audio) audio.play(name, 0, 'ui')
    }

    /*
     * v1.9 (PROTOCOL §19.9, point 4) : bruitages d'interface de l'avant-partie, page (étape suivante ou précédente),
     * choix (mode ou réglage changé) et clic (mise, partage de la cagnotte), joués seulement si le jeu les déclare
     * (fichier décodé ou recette) : jamais de repli sur un son d'Arcadian, et un jeu qui ne les nomme pas reste muet ici
     * comme avant. Un même nom une fois par UI_SFX_MS au plus : un curseur ou une saisie envoient un geste par cran.
     */
    function uiSfx(name) {
      const snd = S.meta && S.view === 'lobby' && !source.preview ? S.meta.sound : null
      const ga = S.gameAudio
      if (!snd || !ga) return
      const file = snd.files[name]
      if (!((typeof file === 'string' && ga.hasFile(file)) || Object.hasOwn(snd.recipes, name))) return
      const now = performance.now()
      if (now - (uiSfxAt.get(name) || -Infinity) < UI_SFX_MS) return
      uiSfxAt.set(name, now)
      ga.play(name, 0, 'ui')
    }

    // Son propre au jeu choisi, réveillé par les gestes sur la page : un par slug de jeu officiel (ses fichiers décodés),
    // un seul pour les autres (RECIPES_AUDIO). Celui du jeu quitté est rendu muet.
    function setGameAudio(key) {
      let next = key ? gameAudios.get(key) || null : null
      if (key && !next) {
        try { next = globalThis.ArcadianKernel.WebAudio() } catch { next = null }
        if (next && typeof next.decode === 'function' && typeof next.phase === 'function' && typeof next.hasFile === 'function') {
          // v1.13 (§22.5) : un jeu choisi sans téléphone dans la salle reste muet jusqu'à la prochaine arrivée.
          next.setMuted(S.muted || S.hushed)
          mixAudio(next)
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
        ga.sound(Object.assign({ files: kept(snd.files, HOST_SFX), music: kept(snd.music, HOST_PHASES), recipes: snd.recipes }, snd.loops ? { loops: snd.loops } : null))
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
      // v1.9 (interface 5) : points de reprise des musiques jouées par l'écran (salon, menu, podium).
      if (snd.loops) own.loops = snd.loops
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
      uiSfx('choix')
      // v1.14 (§23.2, §23.3, §23.4) : un autre mode est une autre règle ; l'étape la plus avancée repart de l'étape en
      // cours, les équipes de chacun pour soi, sans verrou.
      bumpRev()
      S.stepFar = S.step
      S.camps.teams = false
      S.camps.locked = false
      const key = variantKey()
      if (key && !sinks.shut) { try { window.sessionStorage.setItem(key, id) } catch { /* choix gardé le temps de la page */ } }
      S.meta = withVariant(S.baseMeta, v)
      S.fill = true
      // NOTE 2026-12 (§20.5) : le préréglage gardé pour ce mode est repris au choix du mode, pas seulement au chargement.
      restorePreset()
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
      // v1.9 (décision 5) : les tuiles ne montrent que les réglages du nouveau mode.
      renderOptions()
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
      // v1.9 (décision 3, maquette tv-2) : une carte par mode, illustrée par le jeu (art mode:<id>), sinon par un de ses
      // aperçus ; son but en une phrase, et ce qui le distingue en bas (mises, niveaux, manches). Un mode à moins de
      // places que de téléphones présents le dit : les derniers arrivés attendront au banc.
      const phones = S.roster.filter((p) => p.kind === 'phone' && !p.left).length + (hasLocal() ? 1 : 0) + (hasKeys() ? 1 : 0)
      list.forEach((v, i) => {
        const on = v.id === S.variant
        const facts = variantFacts(v)
        const durs = S.baseMeta.durations
        const dur = durs ? durationText(durs[v.id] !== undefined ? durs[v.id] : durs.base) : ''
        if (dur) facts.main += ' · ' + dur
        const badge = v.bets ? 'Mises en or' : facts.more
        const bench = phones - v.players.max
        ui.variants.append(el('button', {
          class: 'host-variant' + (on ? ' is-on' : ''), type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false',
          // NOTE 2026-12 (fusion 2.12) : plus de title natif, qui doublait l'infobulle du §23.6 ; sa forme longue
          // (durée comprise, puis le format seul) passe dans tipContent, clé mode:.
          'data-variant': v.id, 'data-tip': 'mode:' + v.id, disabled: locked && !on, onclick: () => setVariant(v.id),
        },
        el('span', { class: 'host-variant__art', 'aria-hidden': 'true' }, picture(artOf('mode:' + v.id) || shotOf(i + 1), 'host-variant__img', 640, 360)),
        el('span', 'host-variant__label', v.label),
        el('span', 'host-variant__facts', facts.main),
        v.howto && v.howto.aim ? el('span', 'host-variant__aim', v.howto.aim) : null,
        bench > 0 ? el('span', 'host-variant__warn', v.players.max + ' au plus : ' + plural(bench, 'joueur attendra', 'joueurs attendront') + ' au banc') : null,
        badge ? el('span', { class: 'host-variant__more', 'data-badge': v.bets ? 'bets' : v.format, text: badge }) : null))
      })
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
      const rounds = m.format === 'match' ? matchRounds(m) : null
      if (rounds) info.rounds = [rounds.wins, rounds.max]
      if (m.variant && m.variantLabel) info.variant = { id: m.variant, label: m.variantLabel }
      if (m.save === true) info.save = true
      // v1.15 (§27.2) : le barème, seulement s'il existe (fiche d'un jeu d'avant inchangée), pour l'aide « ? » de la manette.
      if (howtoPoints(h).length) info.points = howtoPoints(h)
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

    /*
     * v1.13 (§22.13) : manches à gagner, la valeur choisie de l'option rounds.option, sinon rounds.wins du jeu. NOTE
     * 2026-12 : le salon, la fiche des téléphones et le podium annonçaient « 5 manches gagnantes » pour Boom Royal
     * réglé à 3 ; ils lisent maintenant la même valeur que le noyau.
     */
    function matchRounds(m) {
      const r = m && m.rounds
      if (!r) return null
      const v = r.option && S.options ? S.options[r.option] : undefined
      return Number.isInteger(v) ? { wins: clampInt(v, MATCH.wins[0], Math.min(MATCH.wins[1], r.max)), max: r.max } : r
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
    const gameMax = () => (S.meta ? clampInt(S.meta.players.max - (hasLocal() ? 1 : 0) - (hasKeys() ? 1 : 0), 0, PARTY_SEATS) : 0)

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
          // NOTE 2026-12 (clavier, essai dans Edge) : posé tout de suite, le siège n'avait pas encore de couleur et la
          //   première carte des joueurs levait une erreur qui empêchait la salle de s'ouvrir. Il revient quand le jeu est
          //   prêt, par addKeysSeat (renderKeysUi), aux conditions d'un ajout à la main.
          if (kept.keys && !hasKeys()) KB.kept = kept.keys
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
      // v1.14 (§23.7.5) : cet écran sait bâtir la scène et refuser les écrans ; un relais 2.11 ignore le champ.
      if (S.party && screensWanted() && far.feat !== false) msg.screens = true
      // v1.15 (§29.4) : cet écran sait fusionner le clavier d'un écran distant ; dit avec screens, jamais après un room sans 'key'.
      if (msg.screens && far.keys !== false) msg.keys = true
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
      if (S.round) for (const p of S.round.players) if (p.entry && p.entry.kind === 'phone') mixNeutral(p.id)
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
      // v1.10 (§21.4) : manette cachée en manche (Q1-16), aller-retour mesuré par la manette (Q1-21).
      else if (msg.t === 'away') onPhoneAway(msg.pid, msg.on === true)
      else if (msg.t === 'rtt') onPhoneRtt(msg.pid, msg.ms, msg.via)
      else if (msg.t === 'err') onRelayRefusal(msg)
      else if (msg.t === 'scr') onFarScr(msg)
      else if (msg.t === 'kin') onKeyIn(msg)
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
      // v1.10 (§20.8) : mise rendue à un partant remplacé avant la mi-partie ; son compte revenu, sur ce jeu, la reprend.
      // Jamais à une place déjà dans la manche en cours (sa sauvegarde y est débitée et réglée par le jeu).
      const lost = o && entry && !inRound(entry) ? S.lostDue.get(o) : null
      if (lost && lost.slug === saveSlug()) {
        S.lostDue.delete(o)
        const cur = S.saves.get(rpid)
        const back = cleanSave(Object.assign({}, cur, { gold: profileOf(cur).gold + lost.stake }))
        if (back) giveSave(entry, back)
      }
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
      // v1.14 (§23.7.5) : room porte feat quand le relais connaît les écrans ; il redit ensuite view et scr de chacun.
      farRoom(msg)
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
      // §23.7.7, 3 : puits du mode regard, seuls screen, need et ping sortent. SPEC §13 : rien d'adressé à une place
      //   (écran privé, tell, ask, save…) ne vise jamais un écran distant, celui du joueur compris.
      if (R && !['screen', 'need', 'ping', 'key'].includes(msg && msg.t)) return false
      if (msg && msg.t === 'to' && isSid(msg.pid)) return false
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
        // v1.10 (Q1-1, Q1-2) : table des couleurs de places hors manche aussi, quand elle n'est pas celle du salon.
        const table = safeColors()
        if (table) rest.colors = table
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
      updateKeys()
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
      // v1.10 (§20.7) : en camps, { pid du relais: camp } des téléphones de la manche, pour leur fanion.
      const sides = S.round && S.round.sides ? S.round.sides : null
      const left = benchLeft()
      // NOTE 2026-12 (tests-parcours, n°1) : data.pre n'existe pas en manche ; sans data.chef, un chef élu pendant la
      // manche (passation de 5 s) restait inconnu des manettes, et personne ne pouvait plus reprendre une pause.
      const chef = Number.isInteger(S.chef) ? S.chef : null
      // NOTE 2026-12 (perso, §28.10) : persos de chacun en manche, pour la couleur d'un téléphone rechargé et le banc.
      const cast = castOn() ? castPre() : null
      if (!S.paused && !turn && !stage && !colors && !sides && left === null && chef === null && !cast) return null
      const data = {}
      if (cast) data.cast = cast
      if (left !== null) data.left = left
      if (chef !== null) data.chef = chef
      if (S.paused) data.paused = true
      if (turn) data.turn = turn
      if (stage) data.stage = stage
      if (colors) data.colors = colors
      if (sides) data.sides = sides
      return data
    }

    // v1.13 (§22.4) : secondes qui restent au plafond de la partie, pour le banc ; le relais les décompte seul et les redit
    // dans joined. null sans plafond (aventure, survie) et en match : le chrono d'une manche n'y dit pas quand le match
    // finit, et le banc promettrait « dans 1:24 au plus » à tort.
    function benchLeft() {
      const r = S.round
      if (!r || !S.party || !S.meta || isCrowd() || S.meta.format !== 'round' || !Number.isFinite(r.timeLeft)) return null
      return clampInt(Math.round(r.timeLeft), 0, LEFT_MAX)
    }

    // NOTE 2026-11 : le noyau traduit les couleurs du salon dans le style de la manche (PROTOCOL §11.1). Les phases
    // countdown et playing portent donc la table du style (data.colors, huit couleurs dans l'ordre de PLAYER_COLORS) :
    // la manette prend pendant la manche la couleur du personnage à l'écran (B6). Rien n'est ajouté en style néon.
    function roundColors() {
      // v1.8 : un jeu plat garde les couleurs de base de ses joueurs quel que soit le style retenu (styleOf du noyau) ; un
      // style choisi pour un jeu pixel plus tôt dans la soirée ne doit pas en annoncer d'autres aux téléphones.
      // v1.10 (Q1-2, §21.2) : « Couleurs contrastées » recolore un jeu plat à l'image (noyau) ; les téléphones reçoivent la
      // même table. Un jeu pixel garde à l'image ses couleurs, donc les téléphones et le salon aussi (safeColors).
      if (S.meta && S.meta.render === 'flat') return safeColors()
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
    // v1.13 (§22.4) : le moins joué d'abord, à toute heure et pas seulement après une partie (tri stable de rotateOrder,
    // sans attente ni classement) : un arrivant compté au plus petit des présents passe devant qui a joué plus que lui,
    // jamais devant un égal, ce qui tient l'écart d'une partie. Qui passe son tour recule derrière les autres ; il ne cède
    // sa place qu'à qui attend, donc seulement s'il y a plus de téléphones que de places, et pas plus de vœux que d'attentes.
    function desiredBench() {
      if (!S.party || !S.meta) return []
      const present = S.order.map(byRpid).filter((entry) => entry && !entry.left).map((entry) => entry.rpid)
      const phones = rotateOrder(present, Object.fromEntries(S.played), [], [], 'arrivee')
      const line = phones.filter((pid) => !S.skip.has(pid)).concat(phones.filter((pid) => S.skip.has(pid)))
      return line.slice(gameMax()).sort((a, b) => a - b)
    }

    // Plus de téléphones présents que de places : le réglage du banc et « Passer mon tour » ont un sens (§22.4).
    const crowded = () => Boolean(S.party && S.meta && !isCrowd() && S.order.filter((pid) => byRpid(pid)).length > gameMax())

    // Compte d'un siège qui arrive : le plus petit des présents, pour ne passer devant personne ; un pid déjà compté (retour
    // par jeton, ou siège rendu à un autre) garde le sien s'il est plus grand, ce qui tient l'écart d'une partie au plus.
    function notePlayed(rpid) {
      const others = S.order.filter((pid) => pid !== rpid && byRpid(pid)).map((pid) => S.played.get(pid) || 0)
      const low = others.length ? Math.min(...others) : 0
      S.played.set(rpid, Math.max(S.played.get(rpid) || 0, low))
    }

    // « Passer mon tour » (§22.4) : v vrai, je passe la prochaine partie ; faux, je reviens. Vrai n'est reçu que d'un siège
    // qui jouerait et seulement si quelqu'un attend ; tout autre cas est ignoré sans réponse.
    function pickSkip(entry, v) {
      if (typeof v !== 'boolean' || !S.party || !S.meta || !between()) return
      if (S.phase !== 'lobby' && S.phase !== 'over') return
      const pid = entry.rpid
      if (v === S.skip.has(pid)) return
      if (v && (!crowded() || S.bench.includes(pid))) return
      if (v) S.skip.add(pid)
      else S.skip.delete(pid)
      pushGame()
      assignColors()
      renderPlayers()
    }

    // Réglage du banc, sur l'écran seulement : un appui passe à la règle suivante, retenue pour les soirées suivantes.
    function cycleRot() {
      const keys = Object.keys(ROT_RULES)
      S.rot = keys[(keys.indexOf(S.rot) + 1) % keys.length]
      store.set('rot', S.rot)
      renderPlayers()
    }

    function renderRot() {
      if (!ui.rot) return
      ui.rot.classList.toggle('hidden', !crowded() || !between() || S.view !== 'lobby')
      ui.rotValue.textContent = ROT_RULES[S.rot]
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
    // v1.13 (§22.4, Q4-1) : chaque téléphone de la partie compte une partie de plus (un match entier compte pour une), puis
    // rotateOrder range tout le monde : le moins joué d'abord, la règle du salon à égalité. Le classement de la partie
    // (r.rank, pid du relais du premier au dernier) n'existe qu'après onEnd ; une partie arrêtée en route suit l'arrivée.
    function rotateBench(r) {
      if (!S.party || !r || r.rotated) return
      r.rotated = true
      for (const p of r.players) {
        const e = p.entry
        if (e && e.kind === 'phone' && !e.left && byRpid(e.rpid) === e) S.played.set(e.rpid, (S.played.get(e.rpid) || 0) + 1)
      }
      const waited = S.order.filter((pid) => S.bench.includes(pid))
      S.order = rotateOrder(S.order, Object.fromEntries(S.played), waited, Array.isArray(r.rank) ? r.rank : [], S.rot)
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
      S.skip.delete(rpid)
      // §18 : ni son rang d'arrivée (le chef se réélit au rendu suivant, electChef) ni sa réponse à la mise.
      S.arrivals = S.arrivals.filter((pid) => pid !== rpid)
      S.follow.delete(rpid)
      // v1.10 (Q1-15, Q1-16) : un nouveau venu sur ce pid ne reprend ni la fiche d'aides du partant ni son statut de
      // chef déchu (il pourra être chef à son tour).
      S.aidPick.delete(rpid)
      S.aidLevel.delete(rpid)
      S.chefLost.delete(rpid)
      if (S.direct) S.direct.drop(rpid)
      // NOTE 2026-12 (perso, §28.9) : un nouveau venu sur ce pid arrive sans perso, ici comme dans les jeux gardés.
      for (const box of [S.cast, S.castAuto].concat([...S.castKeep.values()].flatMap((k) => [k.cast, k.auto]))) box.delete('r' + rpid)
    }

    /* ---------- Joueurs ---------- */

    // v1.9 (interface 1) : un jeu plat qui déclare theme.players donne ses huit couleurs de places, dans l'ordre de
    // PLAYER_COLORS : place n, couleur n, comme le relais (joined) et la manette qui les traduisent au même rang.
    const COLORS = () => { const th = gameTheme(); return th && th.players ? th.players : globalThis.ArcadianKernel.PLAYER_COLORS }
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
      // NOTE 2026-12 (perso, §28.5) : un jeu à cast colore chacun d'après son perso ; tout autre jeu, comme avant.
      if (castOn()) return castColors()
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

    /* ---------- Persos (v1.15, PROTOCOL §28, demande du propriétaire du 2026-12-15) ---------- */

    // NOTE 2026-12 (perso) : une paire vaut c × 8 + s (c, rang de la couleur dans theme.players ; s, rang du perso),
    // codage de swap. Le salon raisonne déjà en rang de couleur (styled, shown, placeOf) : une paire n'y change rien.
    const castOn = () => Boolean(S.meta && S.meta.cast && !isCrowd())
    const castOk = (v) => Number.isInteger(v) && v >= 0 && v < CAST_DEFAULTS.PAIRS && (v & 7) < S.meta.cast.shapes.length
    const castPair = (entry) => { const v = entry && castOn() ? S.cast.get(entry.key) : undefined; return Number.isInteger(v) ? v : -1 }
    // Nom lu d'un perso, « Bobine · Vert » ; couleurs nommées comme montrées (couleurs sûres sous « Couleurs contrastées »).
    function castNames() {
      const K = globalThis.ArcadianKernel
      if (!safeColors()) return S.meta.cast.colors
      return K && Array.isArray(K.SAFE_PLAYER_NAMES) && K.SAFE_PLAYER_NAMES.length === 8 ? K.SAFE_PLAYER_NAMES : SAFE_NAMES
    }
    const castLabel = (v, sep) => S.meta.cast.shapes[v & 7].label + (sep || ' · ') + castNames()[v >> 3]

    // Une paire n'est tenue que par une entrée du salon (les partants de la manche y restent jusqu'à sa fin, §28.5).
    function castPrune() {
      const keys = new Set(S.roster.map((p) => p.key))
      for (const box of [S.cast, S.castAuto, S.castLook]) for (const k of [...box.keys()]) if (!keys.has(k)) box.delete(k)
    }

    // Couleur montrée de chaque entrée : celle de sa paire, sinon la teinte neutre du thème, rang d'aucune place.
    function castColors() {
      castPrune()
      const colors = COLORS()
      const th = gameTheme()
      const muted = th && th.colors ? th.colors.muted : '#8a8a99'
      for (const p of S.roster) { const v = S.cast.get(p.key); p.color = Number.isInteger(v) ? colors[v >> 3] : muted }
    }

    // L'ancienne entrée d'un partant change de clé (pid rendu à un nouveau venu) : sa paire la suit jusqu'à la fin de la manche.
    function castRekey(from, to) {
      if (S.cast.has(from)) { S.cast.set(to, S.cast.get(from)); S.cast.delete(from) }
      if (S.castAuto.delete(from)) S.castAuto.add(to)
      if (S.castLook.has(from)) { S.castLook.set(to, S.castLook.get(from)); S.castLook.delete(from) }
    }

    // Changement de jeu : les persos du jeu quitté rangés par slug, ceux du jeu choisi repris, sans les entrées parties.
    function castSwitch(slug) {
      S.castOpen = false
      S.castLook.clear()
      if (S.castSlug === slug) return
      if (S.castSlug) S.castKeep.set(S.castSlug, { cast: S.cast, auto: S.castAuto })
      const kept = S.castKeep.get(slug)
      S.cast = kept ? kept.cast : new Map()
      S.castAuto = kept ? kept.auto : new Set()
      S.castKeep.delete(slug)
      S.castSlug = slug
      castPrune()
    }

    // §28.5 : étape Persos atteinte (ou passée, ou manche jouée) depuis le choix de ce jeu ; ne retombe qu'au jeu suivant.
    function castOpenNow() {
      if (!S.castOpen && castOn() && (S.round || PRE_STEPS.indexOf(S.stepFar) >= PRE_STEPS.indexOf('persos'))) S.castOpen = true
      return S.castOpen
    }

    // Identifiant d'une entrée dans data.pre.cast (forme de campId) ; null pour un partant dont le pid sert déjà à un autre.
    const castId = (p) => (p.kind === 'phone' && p.left && byRpid(p.rpid) ? null : campId(p))

    // §28.5 : data.pre.cast (et data.cast en manche, §28.10).
    function castPre() {
      const safe = safeColors()
      const out = { open: castOpenNow(), colors: (safe || COLORS()).slice(), names: castNames().slice(),
        shapes: S.meta.cast.shapes.map((x) => x.label), pick: {} }
      const auto = []
      for (const p of S.roster) {
        const v = S.cast.get(p.key)
        const id = Number.isInteger(v) ? castId(p) : null
        if (id === null || Object.keys(out.pick).length >= CAST_PICK_MAX) continue
        out.pick[id] = v
        if (S.castAuto.has(p.key)) auto.push(id)
      }
      if (auto.length) out.auto = auto
      return out
    }

    // Entrée qui tient la paire v, s'il y en a une (toute entrée du salon, partants de la manche compris).
    const castOwner = (v) => S.roster.find((p) => S.cast.get(p.key) === v) || null

    /*
     * §28.7 : pick cast d'un téléphone, pour lui-même. L'hôte seul arbitre, le premier arrivé l'emporte ; tout ce qui ne
     * vaut rien est ignoré sans réponse. Fenêtres : au salon une fois l'étape atteinte, au podium, et en manche pour qui
     * n'y joue pas (banc, arrivée en cours de manche) : un perso ne change jamais en pleine manche.
     */
    function castPick(entry, v) {
      if (!castOn() || entry.left || !castOk(v)) return
      if (S.phase === 'lobby') { if (!castOpenNow() || S.round) return }
      else if (S.phase === 'countdown' || S.phase === 'playing') { if (!S.round || inRound(entry)) return }
      else if (S.phase !== 'over') return
      castTake(entry, v)
    }

    // Prise d'une paire (téléphone, ou siège local par un clic sur la grille de l'écran). Paire prise par un autre :
    // refusée, mais la phase est redite, pour que le téléphone voie qui l'a eue avant lui.
    function castTake(entry, v) {
      if (S.cast.get(entry.key) === v) return
      if (castOwner(v)) return castRetell()
      S.cast.set(entry.key, v)
      S.castAuto.delete(entry.key)
      S.castLook.delete(entry.key)
      castColors()
      // Choisir un perso ne change aucune règle : ni rulesRev ni « Je suis prêt » ne bougent (§23.4).
      renderPlayers()
      castRetell()
    }

    // Phase redite après un pick cast, une fois par PRE_RETELL_MS au plus, même si rien n'a changé (paire refusée).
    function castRetell() {
      if (S.phase === 'lobby' || S.phase === 'over') { S.preSent = ''; return retellPre() }
      if (S.phase !== 'countdown' && S.phase !== 'playing') return
      if (S.castHold) return
      const wait = S.castAt + PRE_RETELL_MS - performance.now()
      if (wait > 0) { S.castHold = later(() => { S.castHold = 0; castRetell() }, Math.ceil(wait)); return }
      S.castAt = performance.now()
      if (S.phase === 'countdown' && S.phaseData) S.phaseData = Object.assign({}, S.phaseData, { cast: castPre() })
      announcePhase()
    }

    /*
     * §28.8 : au lancement, chaque entrée de la manche qui vient sans paire (téléphone qui n'a pas choisi, siège local,
     * robot) reçoit la couleur la moins employée (à égalité le plus petit rang : une couleur libre d'abord), puis, parmi
     * les persos libres de cette couleur, la moins employée (à égalité la première). Sans hasard : le même salon
     * donne les mêmes persos, à l'écran comme dans les suites.
     */
    function castFill() {
      if (!castOn()) return
      castPrune()
      const n = S.meta.cast.shapes.length
      for (const entry of S.roster.filter((p) => !benched(p) && !p.left)) {
        if (S.cast.has(entry.key)) continue
        const used = [...S.cast.values()]
        const count = (f) => used.filter(f).length
        const order = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => count((v) => v >> 3 === a) - count((v) => v >> 3 === b) || a - b)
        for (const c of order) {
          const free = Array.from({ length: n }, (_, s) => s).filter((s) => !used.includes(c * 8 + s))
          if (!free.length) continue
          free.sort((a, b) => count((v) => (v & 7) === a) - count((v) => (v & 7) === b) || a - b)
          S.cast.set(entry.key, c * 8 + free[0])
          S.castAuto.add(entry.key)
          break
        }
      }
    }

    // Humains de la manche qui vient (téléphones et siège local, hors banc) : ceux qui ont un perso, ceux qu'on attend.
    function castCount() {
      const all = S.roster.filter((p) => p.kind !== 'bot' && !p.left && !benched(p))
      const missing = all.filter((p) => !S.cast.has(p.key))
      return { all: all.length, done: all.length - missing.length, missing }
    }

    /*
     * v1.10 (Q1-2, PROTOCOL §21.2) : « Couleurs contrastées » remplace la couleur de rang j de COLORS() par la j-ième de
     * SAFE_PLAYER_COLORS, comme playerColor du noyau. p.color reste celle du salon (relais, illustrations, mises) : seul
     * ce qui se montre change. Sans la palette dans le noyau chargé, rien ne change.
     */
    function safeColors() {
      const k = globalThis.ArcadianKernel
      const safe = k && Array.isArray(k.SAFE_PLAYER_COLORS) ? k.SAFE_PLAYER_COLORS : null
      if (!safe || safe.length !== 8) return null
      // NOTE 2026-12 (relecture-3, n°2) : un jeu pixel garde à l'image ses couleurs néon, contrastées ou non. Le salon, le
      // podium et les téléphones le suivent : sinon un joueur bleu au salon devenait rose en manche, contre B6. Le rendu se
      // lit dans la fiche d'attente tant que le meta manque, pour que les pastilles ne changent pas à son arrivée.
      const flat = S.meta ? S.meta.render === 'flat' : Boolean(validCard(S.card) && S.card.render === 'flat')
      if (!flat) return null
      if (S.screen.contrast) return safe.slice()
      // NOTE 2026-12 (Q1-1) : un jeu plat sans theme.players se joue aux couleurs sûres du noyau (playerColor) ; le salon,
      // le podium et les téléphones les montrent donc aussi, sinon la place verte du salon serait jaune à l'écran.
      const th = gameTheme()
      return th && th.players ? null : safe.slice()
    }

    function shown(color) {
      const safe = safeColors()
      const i = safe ? COLORS().indexOf(String(color).toLowerCase()) : -1
      return i >= 0 ? safe[i] : color
    }

    /*
     * v1.10 (Q1-3, SPEC B6) : numéro de place, pid + 1, le même qu'au bandeau du jeu et sur la manette. En manche, la
     * place de la manche ; hors manche, le rang dans la liste qui jouera (roundPlayers). Ni la grille de la soirée (pas
     * encore de jeu), ni les équipes d'un jeu foule, ni le banc n'en ont.
     */
    function seatNumber(entry) {
      if (!S.meta || S.view === 'party' || isCrowd() || !entry || entry.left || benched(entry)) return 0
      if (S.round) return roundId(entry) + 1
      return S.roster.filter((p) => !benched(p) && !p.left).indexOf(entry) + 1
    }

    function seatBadge(n) {
      return el('span', { class: 'host-seatnum', text: String(n), title: 'Place ' + n, 'aria-label': 'Place ' + n })
    }

    // Au podium, la place de la manche (p.id) ; une équipe d'un jeu foule (p.size) n'a pas de numéro de place.
    const podiumSeat = (p) => (p && p.size === undefined && Number.isInteger(p.id) ? seatBadge(p.id + 1) : null)

    // NOTE 2026-11 : plus de kick « salle pleine » (§12.3) : au-delà des places du jeu, un téléphone attend au banc et
    // joue la manche suivante ; huit sièges au plus, c'est le relais qui refuse le neuvième (FULL).
    function onPhoneJoin(msg) {
      if (!Number.isInteger(msg.pid)) return
      // v1.13 (§22.5) : le son reprend à la première arrivée après le départ du dernier téléphone.
      if (S.hushed) hush(false)
      const name = String(msg.name || 'JOUEUR').slice(0, 12)
      const avatar = typeof msg.avatar === 'string' && AVATAR_ID.test(msg.avatar) ? msg.avatar : null
      // §14.3 : pj précède toute entrée d'une place rendue ; une page rechargée repart de n = 1, le filtre aussi.
      // NOTE 2026-11 : un pj de reprise de l'hôte ou de changement de nom garde le même c ; remettre le filtre à zéro
      // laisserait passer une vieille copie du relais, comptée comme un second appui (preuve-c-reset de verif-latence).
      // Sans c (relais d'avant), chaque pj compte comme une connexion neuve.
      const conn = Number.isInteger(msg.c) ? msg.c : null
      // NOTE 2026-12 (constat C1) : le module n'arme D4 (WebSocket du téléphone reconnecté, §14.2 bis) que s'il reçoit
      //   le c du pj ; appelé sans lui, D4 ne partait jamais du vrai écran. Même c redit après une reprise de l'hôte
      //   (S.conns vidé) : le module le reconnaît et ne remet rien à zéro.
      if (S.direct && (conn === null || S.conns.get(msg.pid) !== conn)) S.direct.reset(msg.pid, conn === null ? undefined : conn)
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
        resendPause(known)
        return resendTurn()
      }
      // Le pid d'un partant de la manche revient à un autre (ou au même après plus de 20 s) : l'ancienne entrée change de
      // clé pour que le salon les distingue, et l'arrivant passe en fin d'ordre, comme tout nouveau venu.
      const gone = S.roster.filter((p) => p.kind === 'phone' && p.rpid === msg.pid && p.left)
      for (const p of gone) if (p.key === 'r' + msg.pid) castRekey(p.key, p.key = 'g' + (S.goneSeq = (S.goneSeq || 0) + 1))
      if (gone.length) S.order = S.order.filter((pid) => pid !== msg.pid)
      const entry = { key: 'r' + msg.pid, kind: 'phone', rpid: msg.pid, name, avatar, on: true, fresh: true,
        team: Number.isInteger(msg.team) ? msg.team : null }
      S.roster.push(entry)
      if (!S.order.includes(msg.pid)) S.order.push(msg.pid)
      notePlayed(msg.pid)
      // §18 : un nouveau venu, même sur le pid d'un partant, prend le dernier rang d'arrivée (ordre du chef de partie).
      S.arrivals = S.arrivals.filter((pid) => pid !== msg.pid)
      S.arrivals.push(msg.pid)
      // v1.10 (Q1-16, interfaces.md serveur) : pj.order, rang d'arrivée tenu par le relais et gardé pendant la grâce ;
      // un écran rechargé retrouve ainsi le même chef, quel que soit l'ordre des pj redits. Tri stable : les places sans
      // rang (relais d'avant) gardent leur ordre d'arrivée ici.
      if (Number.isInteger(msg.order)) {
        entry.order = msg.order
        const rank = (pid) => { const e = byRpid(pid); return e && Number.isInteger(e.order) ? e.order : Infinity }
        S.arrivals.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1))
      }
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
      // v1.10 (Q1-21) : un aller-retour mesuré avant la coupure ne dit plus rien du lien qui revient.
      if (!on) entry.rtt = null
      // v1.10 (Q1-16, interfaces.md manette-partie) : une place revenue n'est plus cachée ; son away faux a pu se perdre
      // pendant la coupure.
      if (on && entry.away) { entry.away = false; cancel(entry.awayTimer); entry.awayTimer = 0 }
      // v1.10 (Q1-16, Q1-17) : passation du chef et attente d'un joueur coupé en coop, avant le cas « hors manche ».
      onSeatPresence(entry)
      const id = roundId(entry)
      if (id < 0 || isCrowd()) return
      // NOTE 2026-11 : au retour, le relais ne redit aucune entrée ; un appui tenu au moment de la coupure ne doit pas
      // reprendre avec conn (preuve-b-fantome de verif-latence). Même règle que onLinkClose.
      if (!on) mixInput(id, 'phone', [0, 0, 0])
      // v1.10 (Q1-16) : une manette revenue mais encore cachée (away) reste « coupée » pour le jeu.
      post('conn', { pid: id, on: on && !entry.away })
    }

    function onPhonePresence(rpid, on) {
      const entry = byRpid(rpid)
      if (!entry) return
      setPresence(entry, on)
      renderPlayers()
    }

    /*
     * v1.10 (§21.4, §21.5, Q1-16) : manette cachée plus de 3 s en manche (away on), puis revenue. La place est traitée
     * comme coupée (entrée neutre, a.connected faux) sans toucher à entry.on, qui dit la connexion au relais ; au bout
     * de AWAY_SUB_MS, le remplaçant de §20.8 prend la place et la coop cesse d'attendre.
     */
    function onPhoneAway(rpid, on) {
      const entry = byRpid(rpid)
      if (!entry || entry.kind !== 'phone' || Boolean(entry.away) === on) return
      entry.away = on
      cancel(entry.awayTimer)
      entry.awayTimer = 0
      const id = roundId(entry)
      if (id >= 0 && !isCrowd()) {
        if (on) mixInput(id, 'phone', [0, 0, 0])
        post('conn', { pid: id, on: entry.on && !on })
        // NOTE 2026-12 : pendant une pause, chacun pose son téléphone ; le délai repart au lieu de donner sa place à un
        // robot pendant que la manche est arrêtée.
        const due = () => {
          entry.awayTimer = 0
          if (!entry.away || !S.round || S.round.phase !== 'playing') return
          // Une pause qui n'attend que lui (coop) ne retient pas le remplaçant : sinon la coop attendrait sans fin.
          if (S.paused && S.pause && S.pause.manual) { entry.awayTimer = later(due, AWAY_SUB_MS); return }
          askSub(entry, S.owners.get(entry.rpid) || null)
          unwaitSeat(entry)
        }
        if (on && S.round.phase === 'playing') entry.awayTimer = later(due, AWAY_SUB_MS)
      }
      onSeatPresence(entry)
      renderPlayers()
    }

    /*
     * v1.10 (§21.4, Q1-21) : aller-retour lissé que la manette mesure toutes les 5 s hors manche, par le canal direct ou
     * par le relais. Écrit sur place dans la carte (comme tickNet) : renderPlayers referait la liste.
     */
    function onPhoneRtt(rpid, ms, via) {
      const entry = byRpid(rpid)
      if (!entry || entry.kind !== 'phone' || !Number.isInteger(ms)) return
      entry.rtt = { ms: Math.max(0, Math.min(9999, ms)), via: via === 'direct' ? 'direct' : 'relay' }
      const tag = ui.players && ui.players.querySelector('[data-key="' + entry.key + '"] .host-player__rtt')
      if (tag) tag.replaceWith(rttTag(entry))
      if (S.view === 'lobby' && S.step === 'pret') renderStart()
    }

    // Qualité du lien : good sous RTT_GOOD_MS, mid sous RTT_MID_MS, bad au-delà ; unknown sans mesure (manette d'avant
    // la v1.10, ou pas encore de mesure). La cause n'est dite que pour un lien qui n'est pas bon.
    function rttState(entry) {
      const t = entry.on ? entry.rtt : null
      // NOTE 2026-12 : la forme du signe dit la qualité autant que sa couleur (Q5, couleurs contrastées ou non).
      // NOTE 2026-12 (2.12.1, capture du propriétaire) : le signe est une barre de réseau (3, 2 ou 1 trait plein, dessinée
      //   par la feuille, rttBars) et plus ●, ◆ ou ▲, qui sont aussi les formes des équipes (TEAM_MARKS) ; short ne garde
      //   que la durée.
      if (!t) return { q: 'unknown', short: '', text: 'Qualité du lien pas encore mesurée' }
      const q = t.ms < RTT_GOOD_MS ? 'good' : t.ms < RTT_MID_MS ? 'mid' : 'bad'
      const word = { good: 'bon', mid: 'moyen', bad: 'mauvais' }[q]
      const seat = t.via === 'relay' && S.direct ? seatOf(entry.rpid) : null
      const cause = t.via === 'direct' ? 'lien direct'
        : seat && seat.why && seat.why !== 'nortc' ? 'lien direct coupé, par le relais Internet' : 'par le relais Internet'
      return { q, short: t.ms + ' ms',
        text: 'Lien ' + word + ' : ' + t.ms + ' ms aller-retour, ' + cause }
    }

    // Qualité du lien en mots, à côté de son signe quand la place le permet (vue « Joueurs »).
    const rttWords = (q) => ({ good: 'Bon lien', mid: 'Lien moyen', bad: 'Lien lent' }[q] || '')
    const rttBars = () => el('span', { class: 'host-rtt-bars', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))

    function rttTag(entry) {
      const st = rttState(entry)
      // NOTE 2026-12 (2.12.1, audit des chevauchements) : le signe seul dans la carte, la durée et la cause au titre.
      return el('span', { class: 'host-player__rtt', 'data-q': st.q, 'aria-live': 'off', title: st.text, 'aria-label': st.text }, rttBars())
    }

    // Étape « pret » : avertissement pour chaque téléphone de la manche qui vient au lien mauvais.
    function slowLinks() {
      const slow = roundPhones().filter((p) => rttState(p).q === 'bad')
      if (!slow.length) return ''
      // NOTE 2026-12 (2.12, débordements n° 13) : la durée seulement pour un ou deux téléphones, et une consigne courte ;
      //   la phrase d'avant dépassait les trois lignes du pied avec trois pseudos longs.
      const who = slow.map((p) => p.name + (slow.length > 2 ? '' : ' (' + p.rtt.ms + ' ms)')).join(', ')
      // L'écran tutoie, comme partout ailleurs (« Scanne… »).
      return 'Lien lent : ' + who + '. Rapproche ' + (slow.length > 1 ? 'ces téléphones' : 'ce téléphone') + ' de la box, ou passe-'
        + (slow.length > 1 ? 'les' : 'le') + ' sur le Wi-Fi de cet écran.'
    }

    // Pendant une manche, un partant reste dans a.players (SPEC §4) : il n'est retiré qu'au retour au salon.
    // §12.2 : le relais ne promeut personne au départ d'un joueur ; hors manche, c'est l'hôte qui redit game.
    function onPhoneLeave(rpid) {
      const entry = byRpid(rpid)
      if (S.direct) S.direct.drop(rpid)
      // §15.3, règle 3 : le départ du siège remet son prêt à faux ; un nouveau venu sur ce pid repart sans état.
      S.ready.delete(rpid)
      S.told.delete(rpid)
      // v1.10 (§20.8) : le compte du partant, relevé avant l'oubli, pour lui rendre sa mise s'il revient.
      const owner = S.owners.get(rpid) || null
      // §17.5 : même en pleine manche, la sauvegarde du partant ne doit pas passer à qui reprendra ce pid, son compte non
      // plus (§18).
      S.saves.delete(rpid)
      S.owners.delete(rpid)
      // §16.5 : le départ du siège efface sa ligne du classement de la soirée ; un nouveau venu sur ce pid part de 0.
      forgetSoiree('r' + rpid)
      if (!entry) return
      setPresence(entry, false)
      if (inRound(entry)) { entry.left = true; entry.leftOwner = owner; askSub(entry, owner) }
      else { S.roster.splice(S.roster.indexOf(entry), 1); forgetPhone(rpid) }
      // v1.10 (Q1-17) : parti pour de bon (remplaçant ou personnage inerte), la coop n'a plus à l'attendre.
      unwaitSeat(entry)
      if (between()) pushGame()
      renderPlayers()
      checkEmpty()
    }

    /*
     * v1.10 (PROTOCOL §20.8, idée 53b) : remplaçant à chaud. Un téléphone parti pour de bon (pl, après la grâce du
     * relais) en pleine manche laisse sa place à un robot du niveau d'appoint, si le jeu a une fonction bot, hors foule ;
     * jamais pendant le décompte ni après la fin. Le noyau décide seul si la mise est rendue (avant la mi-partie) et le
     * dit dans subbed.
     */
    function askSub(entry, owner) {
      const r = S.round
      const id = roundId(entry)
      // Gardé avant tout refus : un départ pendant le décompte est redemandé au top départ (go), avec ce compte.
      if (owner !== undefined) entry.subOwner = owner
      if (!r || r.phase !== 'playing' || id < 0 || entry.kind !== 'phone' || !S.meta.hasBot || isCrowd()) return
      if (!r.subAsked) r.subAsked = new Set()
      if (r.subAsked.has(id)) return
      r.subAsked.add(id)
      post('sub', { pid: id, level: BOT_LEVEL.initial })
    }

    // Cadre → hôte { t: 'subbed', pid, refund, frame } : la place est un robot jusqu'à la fin de la partie. Le partant
    // n'écrit plus rien (writers) ; remboursé, sa sauvegarde d'avant la manche l'attend (lostDue) ; sinon sa mise débitée
    // reste dans la cagnotte, pour qu'un départ ne sauve jamais une mise perdue.
    function onSubbed(pid, refund) {
      const r = S.round
      const p = r && Number.isInteger(pid) && r.subAsked && r.subAsked.has(pid) ? r.players[pid] : null
      const entry = p && p.entry
      if (!entry || entry.subbed) return
      entry.subbed = true
      p.sub = true
      if (r.writers) r.writers.delete(entry)
      const i = (r.debits || []).findIndex((d) => d.entry === entry)
      const debit = i >= 0 ? r.debits.splice(i, 1)[0] : null
      // NOTE 2026-12 : seule la mise est gardée, jamais la sauvegarde d'avant la manche. Rendue telle quelle au retour,
      // celle-ci effaçait ce que le joueur avait perdu ou gagné ailleurs entre-temps (X4, relecture du lot v1.10).
      if (refund === true && debit && entry.subOwner) {
        const due = S.lostDue.get(entry.subOwner)
        const kept = due && due.slug === saveSlug() ? due.stake : 0
        S.lostDue.set(entry.subOwner, { slug: saveSlug(), stake: kept + debit.stake })
      }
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
      // v1.10 (Q1-16) : de même pour une manette cachée dont le retour (away on: false) s'est perdu.
      if (entry.away) onPhoneAway(rpid, false)
      const id = roundId(entry)
      if (id >= 0 && !isCrowd()) mixInput(id, 'phone', s)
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
      // NOTE 2026-12 (relecture) : le pied garde « + Robot » pendant le chargement d'un jeu, sans S.meta.
      if (!S.meta || !S.meta.hasBot || isCrowd()) return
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
      if ((entry.kind === 'local' || entry.kind === 'keys') && S.meta) S.sentGame = relayGame()
      pushGame()
      assignColors()
      renderPlayers()
      // NOTE 2026-12 : le pl du relais qui suit le kick ne retrouve plus ce siège (onPhoneLeave sort avant son propre
      // checkEmpty) ; sans cet appel, la salle vidée par « × » gardait son étape et sa musique (§22.5).
      if (entry.kind === 'phone') checkEmpty()
    }

    /* ---------- Robots qui complètent (PROTOCOL §17.9, décision du propriétaire du 2026-11-28) ---------- */

    const fillCount = () => S.roster.filter((p) => p.fill).length

    // Effectif du salon sans les robots d'appoint (t), effectif juste visé (f) et robots qui manquent (k). Null quand le
    // mode choisi ne déclare rien, que le jeu n'a pas de robot, en foule, ou hors de la vue du jeu.
    function fairPlan() {
      if (!S.meta || S.view === 'party' || isCrowd() || !S.meta.hasBot) return null
      const t = seats() - fillCount()
      // v1.10 (§20.7) : en camps, l'effectif visé est 2t, complété par camp quel que soit le choix « Sans robot » (le
      // noyau n'admet les camps qu'à 2t joueurs).
      const camp = campSize()
      if (camp) return { fair: [2 * camp], t, f: 2 * camp, k: t >= 1 ? Math.max(0, 2 * camp - t) : 0, camps: true }
      // v1.10 (§20.4) : la liste de la valeur choisie de l'option à fair, sinon players.fair du mode.
      const fair = fairNow()
      if (!fair) return null
      const f = fair.find((n) => n >= t)
      const k = t >= 1 && f !== undefined && f <= S.meta.players.max ? f - t : 0
      return { fair, t, f, k }
    }

    // Le plan d'appoint s'applique : choix de l'écran, ou toujours en camps.
    const filling = () => S.fill || Boolean(campSize())

    // Places de la prochaine manche : les robots d'appoint en place partent au départ, ceux du plan arrivent.
    function nextSeats() {
      const plan = filling() ? fairPlan() : null
      return seats() - fillCount() + (plan ? plan.k : 0)
    }

    // Au départ : les robots d'appoint du départ précédent s'en vont, puis l'effectif est recompté. Ceux qui servent
    // encore reprennent leur place (nom, niveau réglé), les autres arrivent au niveau 3, comme « + Robot ».
    function fillBots() {
      const gone = S.roster.filter((p) => p.fill)
      S.roster = S.roster.filter((p) => !p.fill)
      const plan = filling() ? fairPlan() : null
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
      const plan = filling() ? fairPlan() : null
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
      const adding = filling() && plan.k > 0
      const robots = plan.k + (plan.k > 1 ? ' robots complètent' : ' robot complète')
      // v1.10 (§20.7) : en camps, la ligne dit la taille des camps ; l'appoint se fait toujours, sans bouton.
      ui.fairText.textContent = plan.camps
        ? plan.f / 2 + ' contre ' + plan.f / 2 + (adding ? ' : ' + robots + ' les équipes' : '')
        : adding
          ? 'Départs égaux à ' + plural(plan.f, 'joueur', 'joueurs') + ' : ' + robots + ' la partie'
          : 'Départs égaux à ' + fairList(plan.fair)
      ui.fairToggle.classList.toggle('hidden', plan.k === 0 || Boolean(plan.camps))
      ui.fairToggle.textContent = S.fill ? 'Retirer les robots' : 'Compléter par des robots'
      ui.fairToggle.disabled = !between()
    }

    /* ---------- v1.10 : égalité selon la valeur d'une option (PROTOCOL §20.4, J6) ---------- */

    // L'option à fair, seulement si elle compte dans le mode choisi (shownOptions) et que le mode déclare players.fair.
    function fairOpt() {
      const f = S.meta && S.meta.optFair
      if (!f || !Array.isArray(S.meta.players.fair) || !shownOptions().some(([k]) => k === f.key)) return null
      return f
    }

    // Effectifs justes d'une valeur de l'option à fair : sa liste (bornée à l'effectif du mode), sinon players.fair.
    function fairOf(key, v) {
      const f = fairOpt()
      if (!f || f.key !== key) return null
      const own = Object.hasOwn(f.table, String(v)) ? f.table[String(v)].filter((n) => n >= S.meta.players.min && n <= S.meta.players.max) : []
      return own.length ? own : S.meta.players.fair
    }

    // La liste qui règle l'appoint : celle de la valeur choisie, sinon players.fair du mode (null sans).
    function fairNow() {
      if (!S.meta || !Array.isArray(S.meta.players.fair)) return null
      const f = fairOpt()
      return f ? fairOf(f.key, S.options[f.key]) : S.meta.players.fair
    }

    // Joueurs qui comptent (§17.9) : téléphones hors banc, siège local, robots ajoutés à la main ; jamais l'appoint.
    const presentSeats = () => seats() - fillCount()

    // Valeurs grisées de l'option à fair : aucun effectif juste n'atteint les joueurs présents (« À 2 seulement »).
    // NOTE 2026-12 : en camps, l'effectif est 2t, robots d'appoint compris ; une valeur qui ne le déclare pas est grisée.
    // Sans cela, elle passait, puis cleanCamps ramenait à chacun pour soi sans rien dire (relecture du lot v1.10).
    function offValues(key) {
      const f = fairOpt()
      const out = new Set()
      if (!f || f.key !== key) return out
      const t = presentSeats()
      const c = campSize()
      for (const v of Object.keys(f.table)) {
        const ok = fairOf(key, v)
        if (c ? !ok.includes(2 * c) : !ok.some((n) => n >= t)) out.add(v)
      }
      return out
    }

    // « Galeries : à 2 seulement », pour l'aide du pied quand on vise l'option à fair.
    function offText(key, o) {
      const words = [...offValues(key)].map((v) => optionWords(o, o.type === 'range' ? Number(v) : v) + ' : à ' + fairOf(key, v).join(' ou ') + ' seulement')
      return words.length ? words.join(' ; ') + '.' : ''
    }

    // Un arrivant rend la valeur choisie impossible : retour au défaut, dit 4 s au pied (« Cour : retour à Classique,
    // 5 joueurs »). Appelé à chaque rendu de la liste, hors manche ; le défaut n'a jamais d'entrée, d'où pas de boucle.
    function checkFairValue() {
      const f = fairOpt()
      if (!f || !between() || S.frozen || !offValues(f.key).has(String(S.options[f.key]))) return
      const o = S.meta.options[f.key]
      setOption(f.key, optDefault(o), true)
      S.fairNote = { text: o.label + ' : retour à ' + optionWords(o, optDefault(o)) + ', ' + plural(presentSeats(), 'joueur', 'joueurs'), until: performance.now() + 4000 }
      later(renderStart, 4050)
      renderOptions()
    }

    /* ---------- v1.10 : préréglages (PROTOCOL §20.5, J7) ---------- */

    // Valeur que pose un préréglage pour une option montrée : la sienne si elle est permise, sinon le défaut.
    function presetValue(p, key, o) {
      if (!Object.hasOwn(p.values, key)) return optDefault(o)
      const v = o.type === 'set' ? setMaskOf(o, p.values[key]) : p.values[key]
      return validOption(o, v) ? v : optDefault(o)
    }
    const presetMatch = (p) => shownOptions().every(([key, o]) => S.options[key] === presetValue(p, key, o))

    // Préréglage en vigueur : le dernier posé s'il tient encore, sinon un autre qui tombe juste ; null : « Perso ».
    function presetNow() {
      const list = S.meta && S.meta.presets
      if (!list) return null
      const last = list.find((p) => p.id === S.presetId)
      if (last && presetMatch(last)) return last.id
      const any = list.find(presetMatch)
      return any ? any.id : null
    }

    // Grisés : ceux dont players exclut l'effectif de la manche qui vient, robots d'appoint comptés, et ceux qui posent
    // une valeur grisée de l'option à fair. NOTE 2026-12 : sans ce second cas, un préréglage posait « Galeries » à 5
    // joueurs et la manche partait inégale (checkFairValue ne passait qu'au rendu de la liste). Écran vide (personne
    // encore) : players ne grise rien, sinon « Duel sec » [2, 2] tombait au chargement et le premier l'écrasait.
    function presetOff() {
      const n = presentSeats() ? nextSeats() : 0
      const f = fairOpt()
      const off = f ? offValues(f.key) : null
      const o = f ? S.meta.options[f.key] : null
      return new Set((S.meta.presets || []).filter((p) => (n && p.players && (n < p.players[0] || n > p.players[1])) ||
        (off && off.has(String(presetValue(p, f.key, o))))).map((p) => p.id))
    }

    const presetSlot = () => [optionsKey().slice(5), S.meta.variant || '-']
    function readPresets() {
      try { const v = JSON.parse(window.localStorage.getItem(PRESET_LIM.STORE) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} }
    }
    function keepPreset(id) {
      const all = readPresets()
      const [slug, mode] = presetSlot()
      all[slug] = Object.assign(all[slug] && typeof all[slug] === 'object' ? all[slug] : {}, { [mode]: id })
      if (!sinks.shut) { try { window.localStorage.setItem(PRESET_LIM.STORE, JSON.stringify(all)) } catch { /* gardé le temps de la page */ } }
    }

    // Pose les valeurs d'un préréglage ; les options qu'il ne nomme pas reviennent au défaut.
    function putPreset(p) {
      for (const [key, o] of shownOptions()) {
        const v = presetValue(p, key, o)
        if (S.options[key] !== v) setOption(key, v)
      }
      S.presetId = p.id
    }

    // Au chargement et au choix du mode : le dernier gardé s'il existe encore et n'est pas grisé, sinon le premier.
    // NOTE 2026-12 : null gardé veut dire « Perso » (keepPerso) : les réglages gardés (opts.<slug>, v1.8) restent tels
    // quels. Avant, le premier préréglage les écrasait à chaque chargement (relecture du lot v1.10).
    function restorePreset() {
      const list = S.meta && S.meta.presets
      if (!list || S.frozen) { S.presetId = null; return }
      const [slug, mode] = presetSlot()
      const kept = (readPresets()[slug] || {})[mode]
      if (kept === null) { S.presetId = null; return }
      const p = list.find((q) => q.id === kept && !presetOff().has(q.id)) || list[0]
      putPreset(p)
    }

    // Après un réglage changé à la main : « Perso » se garde comme un préréglage, pour que le prochain chargement ne
    // remplace pas ces réglages par le premier préréglage.
    function keepPerso() {
      if (!S.meta || !S.meta.presets || S.frozen || presetNow() !== null) return
      S.presetId = null
      keepPreset(null)
    }

    /* ---------- v1.10 : camps (PROTOCOL §20.7, P10) ---------- */

    // v1.14 (§23.3) : taille des équipes de la manche qui vient, déduite de leur composition (teamPlan) ; 0 chacun pour
    // soi, ou tant que why n'est pas nul (la manche ne part pas).
    const campsOn = () => Boolean(S.meta && S.meta.sides && !isCrowd() && S.camps.teams)
    const campSize = () => { if (!campsOn()) return 0; const t = teamPlan(); return t.why ? 0 : t.t }
    // Clé d'une place dans data.pre.camps : pid du relais, 'l' pour le siège local, 'b<n>' pour un robot ajouté à la main.
    const campId = (entry) => (entry.kind === 'phone' ? entry.rpid : entry.kind === 'local' ? 'l' : entry.key)
    // Places de la manche qui vient, robots d'appoint exclus, dans l'ordre du salon ; 8 au plus (swap vaut a × 8 + b).
    const campOrder = () => S.roster.filter((p) => !benched(p) && !p.left && !p.fill).slice(0, 8)
    const sideOf = (entry) => (campSize() && entry ? S.camps.side.get(entry.key) : undefined)
    // Couleurs des camps (SPEC §16, Q5) : theme.sides, sinon les deux premières couleurs des places ; jamais le néon
    // d'Arcadian pour un jeu thémé, COLORS lisant déjà theme.players.
    const sideColors = () => { const th = gameTheme(); return th && th.sides ? th.sides : COLORS().slice(0, 2) }

    // v1.14 (§23.3) : tailles que l'effectif du mode ou les effectifs justes (fairNow) interdisent ; plus celles que
    // l'effectif présent dépasse : une équipe se complète par des robots d'appoint, la taille se déduit.
    function campsOff() {
      const sizes = S.meta && S.meta.sides ? S.meta.sides.sizes : []
      const fair = fairNow()
      return new Set(sizes.filter((t) => 2 * t > S.meta.players.max || (fair && !fair.includes(2 * t))))
    }

    /*
     * v1.14 (§23.3) : max, plafond d'une équipe ; no, pourquoi « Équipes » est grisé ; en équipes, a et b (places de
     * chaque équipe), t (taille déduite) et why, pourquoi la partie ne peut pas partir. Textes de 80 caractères au plus,
     * montrés tels quels par le téléphone (n° 23).
     */
    function teamPlan() {
      const sides = S.meta && S.meta.sides
      const out = { max: 0, no: null, why: null, a: 0, b: 0, t: 0 }
      if (!sides) return out
      const off = campsOff()
      const open = sides.sizes.filter((s) => !off.has(s)).sort((x, y) => x - y)
      out.max = open.length ? open[open.length - 1] : 0
      const n = presentSeats()
      if (!out.max) out.no = 'Ce mode ne permet pas d’équipes avec ces réglages.'
      else if (n > 2 * out.max) out.no = n + ' joueurs : les équipes en prennent ' + 2 * out.max + ' au plus.'
      if (!S.camps.teams) return out
      for (const p of campOrder()) { const sd = S.camps.side.get(p.key); if (sd === 0) out.a++; else if (sd === 1) out.b++ }
      const big = Math.max(out.a, out.b)
      const t = open.find((s) => s >= big)
      if (t === undefined) out.why = 'L’Équipe ' + (out.a >= out.b ? 1 : 2) + ' a ' + big + ' joueurs : ' + out.max + ' au plus.'
      else if (!S.meta.hasBot && (out.a !== out.b || out.a !== t)) {
        out.why = out.a !== out.b ? out.a + ' contre ' + out.b + ' : ce jeu n’a pas de robots, équilibrez les équipes.'
          : out.a + ' contre ' + out.b + ' : ce jeu n’a pas de robots, il faut ' + t + ' joueurs par équipe.'
      } else out.t = t
      return out
    }

    // Nombre de places de l'équipe s dans la manche qui vient (robots d'appoint exclus).
    const teamCount = (s) => campOrder().filter((p) => S.camps.side.get(p.key) === s).length

    // Tirage à graine fixe : places mélangées (mulberry32, comme le noyau), puis réparties en alternance, camp 0 d'abord.
    function drawCamps() {
      S.camps.seed = Math.floor(Math.random() * 0x7fffffff)
      S.campPick = null
      const list = campOrder()
      const rand = mulberry32(S.camps.seed)
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
      S.camps.side = new Map(list.map((p, i) => [p.key, i % 2]))
    }

    /*
     * Après tout changement de la liste, hors manche : les partants sont oubliés, un arrivant va dans l'équipe la moins
     * nombreuse (équipe 0 à égalité), verrou compris, les robots d'appoint en dernier. v1.14 (§23.3) : si les équipes ne
     * tiennent plus (no, arrivée de trop), retour à chacun pour soi, dit 4 s. NOTE 2026-12 : le contrat envoie plutôt
     * l'arrivant au banc quand les deux équipes sont pleines ; le banc suit players.max du mode (desiredBench), pas les
     * équipes : écart signalé, l'écran le dit et le chef recompose.
     */
    function cleanCamps() {
      if (!S.meta || !S.meta.sides) { S.camps.teams = false; S.camps.locked = false; return }
      if (!between()) return
      if (S.camps.teams && teamPlan().no) {
        S.camps.teams = false
        S.camps.locked = false
        S.teamsNote = { text: 'Trop de joueurs pour des équipes : chacun pour soi.', until: performance.now() + TEAMS_NOTE_MS }
        later(() => { if (!S.destroyed) renderPre() }, TEAMS_NOTE_MS + 50)
      }
      if (!S.camps.teams) return
      const live = campOrder().concat(S.roster.filter((p) => p.fill && !benched(p)))
      const keys = new Set(live.map((p) => p.key))
      for (const k of [...S.camps.side.keys()]) if (!keys.has(k)) S.camps.side.delete(k)
      for (const p of S.roster) if (p.fill) S.camps.side.delete(p.key)
      for (const p of live) {
        if (S.camps.side.has(p.key)) continue
        const n = [0, 1].map((s) => [...S.camps.side.values()].filter((x) => x === s).length)
        S.camps.side.set(p.key, n[1] < n[0] ? 1 : 0)
      }
    }

    // v1.14 (§23.3) : « Chacun pour soi » (false) ou « Équipes » (true), du chef ou de l'écran ; en équipes, répartition
    // en alternance après un mélange, sans verrou. « Équipes » grisé (no) : rien.
    function setTeams(on) {
      if (!S.meta || !S.meta.sides || !between() || S.camps.teams === on) return
      if (on && teamPlan().no) return
      S.camps.teams = on
      S.camps.locked = false
      S.campPick = null
      if (on) drawCamps()
      bumpRev()
      uiSfx('choix')
      renderPlayers()
    }

    // DEPRECATED 2026-12 (§23.3) : pick sides d'une manette 2.11 ; 0 vaut chacun pour soi, 1 à 4 équipes (taille déduite).
    function setCampSize(t) { setTeams(t > 0) }

    // v1.14 (§23.3) : chacun se place lui-même (pick team) ; refusé si verrouillé (sauf le chef), hors de la manche qui
    // vient, déjà dans cette équipe, ou équipe pleine (max).
    function setTeam(entry, s) {
      if (!campsOn() || !between() || (s !== 0 && s !== 1)) return
      if (!campOrder().includes(entry) || S.camps.side.get(entry.key) === s) return
      if (S.camps.locked && entry.rpid !== S.chef) return
      if (teamCount(s) >= teamPlan().max) return
      S.camps.side.set(entry.key, s)
      bumpRev()
      uiSfx('clic')
      renderPlayers()
    }

    // v1.14 (§23.3) : le chef verrouille ou rend le choix libre ; pas une règle (aucun prêt annulé).
    function setLock(on) {
      if (!campsOn() || !between() || S.camps.locked === on) return
      S.camps.locked = on
      uiSfx('clic')
      renderPlayers()
    }

    // v1.14 (§23.3) : le chef (pick move) ou l'écran passe la place de rang r de campOrder dans l'autre équipe, verrou
    // ou non ; refusé si l'autre équipe compte déjà max places.
    function moveSeat(r) {
      const p = campOrder()[r]
      if (!campsOn() || !between() || !p) return
      const to = S.camps.side.get(p.key) === 1 ? 0 : 1
      if (teamCount(to) >= teamPlan().max) return
      S.camps.side.set(p.key, to)
      bumpRev()
      uiSfx('clic')
      renderPlayers()
    }

    // « Mélanger » : nouveau tirage ; backlog n° 26 : « Annuler » 6 s à l'écran plutôt qu'une confirmation.
    function mixCamps(undoable) {
      if (!campsOn() || !between()) return
      const was = new Map(S.camps.side)
      drawCamps()
      bumpRev()
      uiSfx('clic')
      if (undoable) {
        if (S.mixUndo) cancel(S.mixUndo.timer)
        S.mixUndo = { side: was, timer: later(() => { S.mixUndo = null; if (ui.campsBox) delete ui.campsBox.dataset.sig; renderPre() }, MIX_UNDO_MS) }
      }
      renderPlayers()
    }

    function undoMix() {
      const u = S.mixUndo
      if (!u || !campsOn() || !between()) return
      cancel(u.timer)
      S.mixUndo = null
      S.camps.side = u.side
      cleanCamps()
      bumpRev()
      uiSfx('clic')
      renderPlayers()
    }

    // DEPRECATED 2026-12 (§23.3) : pick swap a × 8 + b d'une manette 2.11 ; échange les équipes des places de rang a et
    // b de campOrder (l'écran garde l'échange par deux clics). Même équipe ou rang absent : rien.
    function swapCamps(a, b) {
      const list = campOrder()
      const p = list[a]
      const q = list[b]
      if (!campsOn() || !between() || !p || !q) return
      const sp = S.camps.side.get(p.key)
      const sq = S.camps.side.get(q.key)
      if (sp === undefined || sq === undefined || sp === sq) return
      S.camps.side.set(p.key, sq)
      S.camps.side.set(q.key, sp)
      bumpRev()
      uiSfx('clic')
      renderPlayers()
    }

    // data.pre.camps (§20.7, v1.14 §23.3) : names et colors pour les pastilles ; teams, locked, max, no, why.
    function campsPre() {
      if (!S.meta || !S.meta.sides) return null
      const order = campOrder()
      const plan = teamPlan()
      const teams = campsOn()
      const out = { sizes: S.meta.sides.sizes.slice(), t: teams && !plan.why ? plan.t : 0, off: [...campsOff()], order: order.map(campId), side: {}, names: {}, colors: {},
        teams, locked: teams && S.camps.locked, max: plan.max, no: plan.no, why: teams ? plan.why : null }
      for (const p of order) {
        const k = String(campId(p))
        if (teams && S.camps.side.has(p.key)) out.side[k] = S.camps.side.get(p.key)
        out.names[k] = String(p.name || '').slice(0, 12)
        if (typeof p.color === 'string') out.colors[k] = p.color
      }
      return out
    }

    /* ---------- Salon ---------- */

    // Photo du profil (PROTOCOL §10.6) quand le relais en donne une, sinon le personnage du SDK à la couleur du joueur.
    // Une photo introuvable (404, API endormie) n'est plus redemandée : le personnage la remplace pour de bon.
    // v1.8 (§18.5) : dans un jeu thémé, le jeton du joueur (token) remplace le personnage et le robot pixel d'Arcadian ;
    // la photo du profil, qui est celle du joueur, reste. name : pseudo à défaut de l'entrée (équipes au podium).
    function portrait(entry, color, name) {
      const bot = Boolean(entry && entry.kind === 'bot')
      // Avant le meta, le thème de la fiche d'attente (gameTheme) : ni personnage ni robot pixel dans un salon thémé.
      // v1.9 (interface 2) : l'avatar dessiné par le jeu pour cette couleur de place (art avatar:<rang>), s'il en a un.
      // v1.10 (Q1-2) : le jeton prend la couleur montrée ; l'illustration du jeu garde le rang de la couleur du salon.
      const own = () => token(shown(color), name || (entry && entry.name), bot, gameTheme())
      const drawn = () => {
        // NOTE 2026-12 (perso, §28.11) : dans un jeu à cast, l'image du perso de l'entrée, dans sa couleur, jamais
        // celle de sa place ; sans perso, le jeton neutre.
        const src = castOn() ? castSrc(castPair(entry)) : artOf('avatar:' + COLORS().indexOf(String(color).toLowerCase()))
        if (!src) return null
        const img = el('img', { class: 'host-avatar host-avatar--art', src, alt: '', width: 100, height: 100, decoding: 'async',
          referrerpolicy: 'no-referrer', onerror: () => img.replaceWith(own()) })
        return img
      }
      const mark = () => (themed() ? (!bot && drawn()) || own() : sprite(bot ? ROBOT : AVATAR, shown(color)))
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
      // v1.10 (Q1-16) : une manette cachée en manche (away) se dit comme telle, sa place est tenue pour coupée.
      const kind = entry.kind === 'phone' ? (!entry.on ? 'Reconnexion…' : entry.away ? 'Manette en veille' : 'Téléphone') : entry.kind === 'local' ? 'Sur cet écran' : entry.kind === 'keys' ? 'Au clavier' : 'Robot'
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
      const seat = seatNumber(entry)
      const li = el('li', { class: 'host-player host-player--' + entry.kind + (entry.on ? '' : ' is-off') + (entry.away ? ' is-away' : '') + (entry.fresh ? ' is-new' : '') + (wait ? ' is-wait' : '') + (confirm ? ' is-asking' : ''), 'data-key': entry.key, 'data-tip': 'player:' + entry.key },
        portrait(entry, entry.color),
        seat ? seatBadge(seat) : null,
        el('span', 'host-player__name', entry.name),
        // §18 (v1.8) : couronne du chef de partie, aussi sur son téléphone (data.pre.chef).
        entry.kind === 'phone' && entry.rpid === S.chef ? el('span', { class: 'host-player__chef', text: '♛', title: 'Chef de partie', 'aria-label': 'Chef de partie', 'data-tip': 'chef' }) : null,
        // v1.14 (§23.7.5) : un écran distant suit la partie depuis cette place, vu de toute la salle.
        farOf(entry) ? el('span', { class: 'host-player__far', text: '⧉', title: 'Écran distant', 'aria-label': 'Écran distant', role: 'img' }) : null,
        el('span', 'host-player__kind', kind),
        // v1.9 (maquette tv-4) : à l'étape des mises, la réponse de chacun sur sa pastille (plus de liste à part).
        root.dataset.step === 'mises' && !wait && S.meta && S.meta.bets ? el('span', { class: 'host-player__bet', 'data-bet': betWord(entry), text: betWord(entry) }) : null,
        entry.kind === 'phone' ? linkTag(entry) : null,
        // v1.10 (Q1-21) : pastille de qualité du lien ; Q1-15 : cran et aides choisis, s'ils diffèrent du défaut.
        entry.kind === 'phone' ? rttTag(entry) : null,
        aidText(entry) ? el('span', { class: 'host-player__aid', text: aidText(entry) }) : null,
        levelPill(entry),
        // NOTE 2026-11 : hors manche, le banc est celui de la manche qui vient ; pendant une manche, celui qui regarde joue la suivante.
        // v1.13 (§22.4) : qui a demandé à passer la prochaine manche le dit, pour qu'on ne le croie pas oublié par le banc.
        // NOTE 2026-12 (2.12.1, audit dans Edge) : dans une pastille du pied (125 px à 8 places), la phrase finissait en
        // « Atten… » ; la pastille dit « Au banc » ou « En pause », la phrase entière reste sur la carte et dans la bulle.
        wait ? el('span', { class: 'host-player__next', title: waitWords(entry) },
          el('span', 'host-player__next-long', waitWords(entry)),
          el('span', { class: 'host-player__next-short', 'aria-hidden': 'true', text: S.skip.has(entry.rpid) ? 'En pause' : 'Au banc' })) : null,
        readyTag(entry, wait),
        confirm,
        el('button', { class: 'host-player__remove', type: 'button', text: '×', title: label, 'aria-label': label, onclick: () => (asks ? ask() : removeEntry(entry)) }))
      li.style.setProperty('--player', shown(entry.color))
      // v1.10 (§20.7, B6) : la place garde couleur et pseudo ; son camp se lit au liseré et au fanion.
      const side = wait ? undefined : entrySide(entry)
      if (side === 0 || side === 1) {
        li.classList.add('has-side')
        li.dataset.side = String(side)
        li.style.setProperty('--side', sideColors()[side])
        li.querySelector('.host-player__name').after(flagIcon('host-player__flag'),
          el('span', { class: 'host-player__team', text: TEAM_MARKS[side], title: 'Équipe ' + (side + 1), 'aria-label': 'Équipe ' + (side + 1) }))
      }
      // v1.10 (§20.8) : un partant remplacé par un robot en pleine manche en porte la marque jusqu'à la fin de la partie.
      if (entry.subbed && S.round) li.classList.add('is-subbed')
      if (entry.kind === 'keys') keysCard(li, entry)
      return li
    }

    // v1.14 (§23.3) : qui est avec qui pendant la manche, d'après begin (cfg.sides, cfg.players[i].side) ; caché hors
    // d'une manche en équipes. Redessiné seulement s'il change (renderPlayers l'appelle aussi pour un remplaçant).
    function renderTeamBar() {
      if (!ui.teamBar) return
      const r = S.round
      const on = Boolean(r && r.cfg && r.cfg.sides)
      const groups = on ? [0, 1].map((s) => r.players.map((p, i) => ({ p, side: r.cfg.players[i] && r.cfg.players[i].side })).filter((x) => x.side === s)) : []
      const sig = on ? JSON.stringify(groups.map((g) => g.map((x) => [x.p.name, x.p.color]))) : ''
      ui.teamBar.classList.toggle('hidden', !on)
      if (ui.teamBar.dataset.sig === sig) return
      ui.teamBar.dataset.sig = sig
      ui.teamBar.textContent = ''
      if (!on) return
      const colors = sideColors()
      groups.forEach((g, s) => {
        const box = el('div', { class: 'host-teambar__team', 'data-side': String(s) },
          el('span', { class: 'host-teambar__mark', 'aria-hidden': 'true', text: TEAM_MARKS[s] }),
          el('span', 'host-teambar__name', 'Équipe ' + (s + 1)),
          g.map(({ p }) => { const n = el('span', 'host-teambar__player', p.name); n.style.setProperty('--player', p.color || ''); return n }))
        box.style.setProperty('--side', colors[s])
        ui.teamBar.append(box)
      })
    }

    // Camp d'une place : celui de la manche en cours (begin), sinon celui de la manche qui vient.
    function entrySide(entry) {
      const r = S.round
      if (r && r.cfg && r.cfg.sides) {
        const i = r.players.findIndex((p) => p.entry === entry)
        return i >= 0 && r.cfg.players[i] ? r.cfg.players[i].side : undefined
      }
      return sideOf(entry)
    }

    // §15.4 : « Prêt » (coche verte) ou « Découvre la manette » (atténué) pour un téléphone de la manche qui vient,
    // dans le salon d'un jeu choisi. Un téléphone qui n'a jamais parlé de prêt (page d'avant la v1.6) n'a pas d'état.
    function readyTag(entry, wait) {
      if (entry.kind !== 'phone' || wait || entry.left || !S.party || !S.meta || S.view === 'party' || !between()) return null
      if (readyPhone(entry)) return el('span', { class: 'host-player__ready is-ready', text: 'Prêt' })
      // NOTE 2026-12 (2.12.1, détecteur dans Edge) : dans une pastille du pied (115 px), « Découvre la manette » finissait
      //   en « Découvre l… » ; la pastille dit « Pas prêt », la phrase reste sur la carte de l'accueil et dans la bulle.
      return S.told.has(entry.rpid) ? el('span', { class: 'host-player__ready', title: 'Découvre la manette' },
        el('span', 'host-player__ready-long', 'Découvre la manette'),
        el('span', { class: 'host-player__ready-short', 'aria-hidden': 'true', text: 'Pas prêt' })) : null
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
      // v1.10 (§20.4, §20.7) : un arrivant ou un partant peut rendre impossibles la valeur choisie de l'option à fair ou la
      // taille des camps ; les camps se recomptent avant que l'étape ne se dessine (renderPre).
      if (S.meta && !isCrowd()) { cleanCamps(); checkFairValue() }
      // §18 (v1.8) : chaque changement de la liste peut changer le chef, le plafond de la mise et ce que l'étape montre ;
      // la phase repart vers les téléphones si data.pre a changé (retellPre).
      electChef()
      renderAidTool()
      renderTeamBar()
      renderPlayersView()
      renderPre()
      retellPre()
      // Soirée gardée : chaque changement de la liste va au bandeau du site ; le QR se cache après l'accueil.
      keepSoiree()
      renderJoinMode()
      renderRot()
      renderKeysUi()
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
        // v1.9 : places libres en grand à l'accueil seulement ; en pastilles au pied, elles prendraient la place des joueurs.
        const big = ui.players.parentNode === ui.rosterSlot
        for (let i = playing.length; big && i < max; i++) ui.players.append(el('li', 'host-player host-player--empty', el('span', 'host-player__wait', 'Libre')))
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
    // NOTE 2026-12 (audit 2.11.3, 1 et 2, plainte du propriétaire) : aux Prêts, le chef de partie compte comme prêt ; son
    //   téléphone n'a plus « Je suis prêt », qui ressemblait à « Lancer la partie » et le prenait de vitesse. Le départ
    //   seul attend au moins un autre téléphone : seul, le chef lance lui-même.
    function readyPhone(p) { return S.ready.has(p.rpid) || (p.rpid === S.chef && S.step === 'pret' && !S.screen.solo) }
    const allReady = () => {
      const phones = roundPhones()
      return phones.some((p) => p.rpid !== S.chef) && phones.every((p) => p.on && readyPhone(p))
    }
    const readySig = () => gameId(S.sentGame) + '|' + [...S.ready].sort((a, b) => a - b).join(',')

    // NOTE 2026-11 : relais perdu, la manche partait sur l'écran sans qu'aucun téléphone reçoive countdown : il faut le
    // lien (onLinkClose redessine le salon, ce qui arrête le départ en cours).
    // §18 (v1.8) : seulement à la dernière étape de l'avant-partie ; avant, des prêts ne sautent ni le mode ni les mises.
    // NOTE 2026-12 : jamais sous la cérémonie de fin de soirée : un prêt ou un départ pendant ses 10 s remettait autoHeld
    // à zéro et lançait une manche que closeCeremony fermait aussitôt.
    const autoWanted = () => S.autoOn && S.autoHeld === null && S.party && S.linkUp && !source.preview && S.view === 'lobby'
      && !S.ceremony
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
      // Fin du décompte : rien à redire aux manettes, arrivées elles aussi à 0 (S.autoTimer mis à 0 avant stopAuto).
      if (S.autoLeft <= 0) { S.autoTimer = 0; stopAuto(); return autoWanted() ? startRound() : renderStart() }
      ui.autoCount.textContent = 'Départ dans ' + S.autoLeft + ' s'
      S.autoShown = S.autoLeft
      S.autoLeft--
      S.autoTimer = later(autoTick, 1000)
      // v1.10 (Q1-18, interfaces.md manette-ecran) : data.pre.auto redit chaque seconde ; la manette décompte entre deux.
      retellPre()
    }

    function stopAuto() {
      const was = S.autoTimer
      cancel(S.autoTimer)
      S.autoTimer = 0
      S.autoShown = 0
      if (ui.auto) ui.auto.classList.add('hidden')
      // Départ annulé : les manettes cessent leur décompte (hors salon, retellPre ne dit rien).
      if (was) retellPre()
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
      // v1.14 (§23.3) : des équipes que rien n'équilibre grisent « Lancer la partie », raison dite au pied.
      const teamsWhy = between() && campsOn() ? teamPlan().why : null
      ui.start.disabled = S.frameState !== 'ready' || Boolean(S.round) || missing > 0 || Boolean(teamsWhy)
      // §15.4 : « Démarrer » n'attend personne ; la ligne dit seulement où en sont les téléphones de la manche.
      const phones = roundPhones()
      const told = readyKnown() && phones.length > 0
      const done = phones.filter(readyPhone).length
      // §18 (v1.8) : avant la dernière étape, la ligne dit qui décide. v1.9 : l'aide du moment de chaque étape (pied).
      const steering = !source.preview && S.step !== 'pret'
      // v1.10 (Q1-21) : à l'étape « pret », un lien mauvais passe avant le compte des prêts.
      const slow = steering || source.preview ? '' : slowLinks()
      // v1.14 (§23.4) : 4 s après un changement de règle qui a vidé des prêts, la toile le dit avant toute autre aide.
      const rules = performance.now() < S.rulesAt
      ui.startHint.textContent = S.frameState !== 'ready' ? 'Préparation du jeu…'
        : rules ? 'Les règles ont changé : chacun redit « Je suis prêt ».'
        : teamsWhy && (S.step === 'camps' || S.step === 'pret') ? teamsWhy
        : steering ? stepHint(S.step)
          : missing > 0 ? 'Encore ' + plural(missing, 'joueur', 'joueurs') + ' pour commencer' + (S.meta.hasBot && !isCrowd() ? ', ou ajoute un robot.' : '.')
            : slow ? slow
            : told ? plural(done, 'prêt', 'prêts') + ' sur ' + phones.length + '. Entrée pour démarrer sans attendre.'
              : 'Tout le monde est là ? Entrée pour démarrer.'
      ui.startHint.classList.toggle('is-warn', Boolean(slow) && S.frameState === 'ready' && missing === 0)
      ui.autoOpt.classList.toggle('hidden', !S.party || isCrowd() || Boolean(source.preview) || !readyKnown() || S.step !== 'pret')
      ui.autoBox.checked = S.autoOn
      autoCheck()
    }

    // v1.9 (maquettes de l'audit ux) : ligne d'aide du pied, une phrase utile à l'étape ; aux réglages, l'aide (hint) de
    // la tuile visée ou que le chef vient de changer.
    function stepHint(step) {
      const chef = S.chef === null ? null : byRpid(S.chef)
      if (step === 'accueil' && S.screen.solo) return 'Seul cet écran règle la partie : quand tout le monde est là, « Suivant ».'
      if (step === 'accueil') {
        return chef ? chef.name + ' est chef de partie : quand tout le monde est là, « Suivant ».'
          : 'Le premier arrivé est chef de partie : il règle tout depuis son téléphone.'
      }
      if (step === 'mode') {
        const phones = S.roster.filter((p) => p.kind === 'phone' && !p.left).length + (hasLocal() ? 1 : 0) + (hasKeys() ? 1 : 0)
        const small = (S.baseMeta ? S.baseMeta.variants : []).filter((v) => v.players.max < phones)
        if (small.length) return small.map((v) => v.label).join(' et ') + ' : ' + small[0].players.max + ' joueurs au plus, les autres attendent au banc.'
        return 'Le mode se change jusqu’au départ, depuis l’écran ou le téléphone du chef.'
      }
      // v1.14 (§23.3) : qui compose les équipes, et comment.
      if (step === 'camps') {
        if (!campsOn()) return 'Chacun pour soi, ou deux équipes : chacun choisira la sienne sur son téléphone.'
        if (S.camps.locked) return (chef ? chef.name : 'Cet écran') + ' compose les équipes ; un clic sur un joueur le change d’équipe.'
        return 'Chacun choisit son équipe sur son téléphone ; un clic sur un joueur le change d’équipe.'
      }
      if (step === 'reglages') {
        // v1.10 (§20.4) : une valeur ramenée au défaut par un arrivant se dit 4 s, avant toute autre aide.
        if (S.fairNote && performance.now() < S.fairNote.until) return S.fairNote.text
        // v1.10 (§20.5) : le préréglage visé dit son aide, ou que la partie est réglée à la main.
        if (S.optHint === 'preset' && S.meta.presets) {
          const p = S.meta.presets.find((q) => q.id === presetNow())
          return p ? p.label + (p.hint ? ' : ' + p.hint : '') : 'Perso : réglages choisis à la main ; un préréglage les reprend tous.'
        }
        const o = S.optHint && S.meta.options ? S.meta.options[S.optHint] : null
        const hint = o ? optInfo(o, turnWords()).hint : ''
        // v1.10 (§20.4) : l'option à fair nomme ses valeurs grisées (« Galeries : à 2 seulement. »).
        const off = o ? offText(S.optHint, o) : ''
        if (o && (hint || off)) return o.label + ' : ' + [hint, off].filter(Boolean).join(' ')
        return 'Chaque tuile se change d’un appui ; « Tout par défaut » reprend les réglages du jeu.'
      }
      // NOTE 2026-12 (perso, §28.11) : qui a choisi, qui on attend, et ce qui arrive à qui ne choisit pas.
      if (step === 'persos') {
        const c = castCount()
        if (c.done >= c.all) return 'Chacun a son perso ; on en change jusqu’au départ.'
        const who = c.missing.map((p) => (p.kind === 'local' ? 'cet écran' : p.name))
        const names = who.length > 3 ? who.slice(0, 2).join(', ') + ' et ' + (who.length - 2) + ' autres' : who.length > 1 ? who.slice(0, -1).join(', ') + ' et ' + who[who.length - 1] : who[0]
        return c.done + ' sur ' + c.all + ' ont choisi · on attend ' + names + '. Sans choix, le jeu en donne un au lancement.'
      }
      // NOTE 2026-12 (relecture) : le conseil Google ne sert qu'à un téléphone de la manche qui n'a pas de profil.
      if (step === 'mises') {
        return roundPhones().some((p) => !S.saves.has(p.rpid))
          ? 'Pour miser, connecte-toi avec Google sur ton téléphone : ton or te suit d’une soirée à l’autre.'
          : 'Chacun suit ou passe sur son téléphone ; le chef règle la mise et le partage.'
      }
      return ''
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
      // NOTE 2026-12 (2.12.1, demande du propriétaire, M17) : le chrono est celui de son tour, pas d'un tour de table.
      const timed = m.mode !== 'realtime' && secs ? ', ' + secs + ' s pour jouer son tour' : ''
      ui.facts.append(el('span', { class: 'tag' + (m.mode === 'realtime' ? '' : ' tag--green'), 'data-mode': m.mode, text: MODE_LABELS[m.mode] + timed }))
      const format = formatCaption(m.format, m.stages, matchRounds(m))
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
      // v1.9 (§18.5) : dans un jeu thémé, l'onglet ne porte que le nom du jeu, jamais « — Arcadian ».
      document.title = gameTheme() ? m.title : m.title + ' — Arcadian'
      renderCover()
      // Le QR porte le slug du jeu (g=) : il change avec le jeu de la soirée.
      renderJoin()
      renderVariants()
      renderHowto()
      // §18 (v1.8) : fiche, modes et réglages ne se montrent qu'à leur étape.
      renderPre()
      fitGame()
    }

    const HOWTO_ZONES = { dpad: 'Croix', stick: 'Joystick', lr: 'Gauche / droite' }

    /* ---------- Illustrations du jeu (v1.9, interface 2) ---------- */

    // Adresse d'une illustration du jeu en place (index.json, cleanArt), ou null : seul un jeu officiel en a.
    const artOf = (key) => (Object.hasOwn(S.art, key) ? S.art[key] : null)
    // Aperçu n du jeu officiel (shot-n.png de make-shots), repli d'une carte de mode ou d'une couverture sans illustration.
    const shotOf = (n) => (S.official && S.card && S.shots > 0 && OFFICIAL_SLUG.test(String(S.card.slug))
      ? '/assets/games/' + S.card.slug + '/shot-' + (((n - 1) % S.shots) + 1) + '.png' : null)

    // Image décorative : rien à lire pour un lecteur d'écran ; une image introuvable s'efface sans laisser de cadre cassé.
    function picture(src, cls, w, h) {
      if (!src) return null
      const img = el('img', { class: cls, src, alt: '', width: w, height: h, decoding: 'async', referrerpolicy: 'no-referrer',
        onerror: () => img.remove() })
      return img
    }

    // NOTE 2026-12 (perso, §28.4) : image de la paire v, avatar-<s>-<c>.png de make-shots, formée du slug de l'index et de
    // deux entiers bornés, jamais d'un texte reçu ; null pour un jeu de créateur ou sans ces images (jeton du SDK).
    const castSrc = (v) => (v >= 0 && castOk(v) && S.castArt && S.official && S.card && OFFICIAL_SLUG.test(String(S.card.slug))
      ? '/assets/games/' + S.card.slug + '/art/avatar-' + (v & 7) + '-' + (v >> 3) + '.png' : null)

    // Icône d'un réglage pour sa valeur : opt:<clé>=<valeur> s'il existe, sinon opt:<clé> (repère 100 × 100).
    const optArt = (key, v) => artOf('opt:' + key + '=' + String(v)) || artOf('opt:' + key)

    function renderCover() {
      ui.cover.textContent = ''
      const img = picture(artOf('cover') || shotOf(1), 'host-cover__img', 640, 360)
      if (img) ui.cover.append(img)
      ui.cover.classList.toggle('hidden', !img)
    }

    // §15.4 : la vraie disposition, dessinée inerte (preview) avec ses légendes ; le texte du jeu n'entre que par
    // textContent (el), jamais en HTML. Sans howto (noyau d'avant la v1.6), le bloc reste caché.
    function renderHowto() {
      const m = S.meta
      const h = m && m.howto
      if (S.howtoPad) { try { S.howtoPad.destroy() } catch { /* déjà démonté */ } }
      S.howtoPad = null
      for (const node of [ui.howtoAim, ui.howtoPad, ui.howtoKeys, ui.howtoTips, ui.howtoPoints]) node.textContent = ''
      ui.howto.classList.toggle('hidden', !h)
      ui.howtoPointsBox.classList.toggle('hidden', !howtoPoints(h).length)
      if (!h) return
      for (const row of howtoPoints(h)) ui.howtoPoints.append(el('li', null, pointLine(row)))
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
      // v1.9 (interface 2) : une astuce du jeu peut avoir son image (art tip:<n>, au rang de l'astuce dans howto.tips).
      notes.forEach((tip, i) => ui.howtoTips.append(el('li', i < h.tips.length && artOf('tip:' + i) ? 'has-art' : null,
        i < h.tips.length ? picture(artOf('tip:' + i), 'host-howto__tip-img', 320, 180) : null, el('span', null, tip))))
      // NOTE 2026-12 (clavier) : renderHowto suit chaque chargement ou changement de jeu ; sans cet appel, « + Joueur au
      //   clavier » restait caché jusqu'au premier renderPlayers qui suit (vu dans Edge, le salon ouvert sans robot).
      renderKeysUi()
    }

    // v1.9 (interface 7) : slug du jeu officiel en place, que porte l'adresse du QR ; aucun sur la grille de la soirée.
    const joinSlug = () => (S.view !== 'party' && S.official && S.card && OFFICIAL_SLUG.test(String(S.card.slug)) ? S.card.slug : '')

    function renderJoin() {
      if (!S.room) return
      const url = joinUrl(S.room.code, joinSlug())
      // Le QR ne se redessine que si son adresse change (nouveau jeu, nouvelle salle) : renderGame repasse ici souvent.
      if (url !== S.qrFor) {
        let svg = ''
        try { svg = globalThis.ArcadianQR.toSVG(url, { margin: 4 }) } catch { svg = '' }
        S.qrFor = svg ? url : ''
        ui.qr.classList.toggle('is-off', !svg)
        ui.qr.innerHTML = svg
        ui.miniQr.innerHTML = svg
        ui.qrMini.innerHTML = svg
      }
      ui.code.textContent = S.room.code
      ui.miniCode.textContent = S.room.code
      ui.qrCode.textContent = S.room.code
      ui.address.textContent = shortAddress()
      const local = unreachableFromPhones()
      ui.joinNote.textContent = local ? 'Cet écran est ouvert sur « localhost » : les téléphones ne le joignent pas. Ouvre la page avec l’adresse IP de l’ordinateur sur le réseau local.' : ''
      ui.joinNote.classList.remove('host-join__note--wait')
      ui.joinNote.classList.toggle('hidden', !local)
      renderJoinMode()
    }

    // Décision du propriétaire (2026-11-14) : le grand QR à l'ouverture et tant qu'aucun téléphone n'est là, ensuite une
    // pastille discrète (petit QR et code) dans un coin, partout, le même code toute la soirée. Le téléphone qui héberge
    // garde la grande carte (aucun coin libre) ; sur lui, la pastille « Rejoindre » de la manche reste celle de l'aperçu.
    // NOTE 2026-11 (v1.8, décision du propriétaire du 2026-11-29) : dans le salon d'un jeu, le grand QR reste toute
    // l'étape d'accueil, arrivées comprises, puis se cache ; le bouton « QR code » du haut le rouvre en pastille agrandie
    // (qrOpen), un clic sur elle ou sur le bouton la referme. Sur la grille, la règle d'avant (grand QR sans téléphone).
    function renderJoinMode() {
      // §23.7.7, 7 : jamais de QR ni de code de salle sur un écran distant ; le cartouche les remplace.
      if (R) return regardJoin()
      const phones = S.roster.some((p) => p.kind === 'phone' && !p.left)
      // NOTE 2026-11 : le salon du premier jeu s'ouvre avant le cadre prêt (S.meta nul) et c'est déjà l'accueil : le
      // grand QR y reste aux arrivées ; un jeu changé en soirée (S.switching) garde la règle de la grille.
      const welcome = S.view === 'party' ? !phones : !S.meta ? !S.switching || !phones : S.step === 'accueil'
      const badge = Boolean(S.room) && !welcome && !source.preview
      root.dataset.join = badge ? 'badge' : 'big'
      // NOTE 2026-12 (demande du propriétaire) : le grand QR de l'accueil s'agrandit aussi (clic sur lui) ; seule une
      //   salle ouverte, au salon ou sur la grille, le permet (sans salle, il n'y a rien à scanner).
      if (!S.room || source.preview || (S.view !== 'lobby' && S.view !== 'party')) S.qrOpen = false
      const open = S.qrOpen
      const was = ui.join.classList.contains('is-open')
      ui.join.classList.toggle('is-open', open)
      ui.join.classList.toggle('hidden', badge && !open)
      ui.qrTool.classList.toggle('hidden', !badge || (S.view !== 'lobby' && S.view !== 'party'))
      ui.qrTool.setAttribute('aria-pressed', String(badge && open))
      // La pastille garde son petit QR et son code : seul son nom pour les lecteurs d'écran change.
      const qrLabel = badge && open ? 'Cacher le QR code' : 'Montrer le QR code pour rejoindre'
      ui.qrTool.setAttribute('aria-label', qrLabel)
      ui.qrTool.title = qrLabel
      ui.qr.setAttribute('aria-expanded', String(open))
      if (open) ui.join.title = 'Un clic ou Échap referme le QR code'
      else ui.join.removeAttribute('title')
      // Agrandi, le bloc devient un dialogue qui prend le focus (Entrée, Espace ou Échap le ferment) ; refermé, le focus
      // revient à ce qui l'a ouvert, s'il est encore à l'écran.
      if (open && !was) {
        for (const [k, v] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'QR code pour rejoindre, en grand'], ['tabindex', '-1']]) ui.join.setAttribute(k, v)
        ui.join.focus({ preventScroll: true })
      } else if (!open && was) {
        for (const k of ['role', 'aria-modal', 'aria-label', 'tabindex']) ui.join.removeAttribute(k)
        const back = badge ? ui.qrTool : ui.qr
        if (document.activeElement === ui.join || document.activeElement === document.body) back.focus({ preventScroll: true })
      }
      ui.mini.classList.toggle('hidden', !S.room || (S.solo && !source.preview))
      placeEnd()
    }

    // « Terminer la soirée » et sa question, une seule paire pour tout l'écran (FIN-DE-SOIREE.md, 1) : dans les actions
    // du podium quand il est montré, sinon au pied du salon. Au salon, à l'accueil et sur la grille seulement : collée
    // aux cartes de mode, elle se prenait pour un choix de la partie (CAPTURES n° 5).
    function placeEnd() {
      const podium = Boolean(ui.podiumActions && ui.podium.contains(ui.podiumActions) && !ui.podium.classList.contains('hidden'))
      const box = podium ? ui.podiumActions : ui.footTools
      for (const node of [ui.endParty, ui.endAsk]) {
        if (node.parentNode === box) continue
        if (podium) box.append(node)
        else box.insertBefore(node, ui.autoOpt)
      }
      const where = podium || S.view === 'party' || (S.view === 'lobby' && S.step === 'accueil')
      ui.endParty.classList.toggle('hidden', !S.keep || S.endAsk || !where)
      ui.endAsk.classList.toggle('hidden', !S.keep || !S.endAsk || !where)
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
      // v1.9 : sur la grille, le QR n'annonce aucun jeu (pas de g=) ; il le reprend au salon du jeu choisi.
      renderJoin()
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
      sceneSoon()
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
      for (const box of [ui.variantBox, ui.campsBox, ui.castBox, ui.optionsBox, ui.howto, ui.betBox, ui.recap]) box.classList.add('hidden')
      // v1.9 : couverture et QR du jeu dès la fiche d'attente (index.json), sans attendre le cadre.
      renderCover()
      renderJoin()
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
    // 2.11.3 (SPEC M15) : le mode choisi joue-t-il au tour par tour ? Ses réglages se disent alors en tours (optInfo).
    const turnWords = () => Boolean(S.meta && TURN_MODES.includes(S.meta.mode))
    const optionsKey = () => 'opts.' + (source.kind === 'draft' ? 'draft-' + source.id : (S.card && S.card.slug) || source.slug)

    function validOption(o, v) {
      if (o.type === 'range') return Number.isInteger(v) && v >= o.min && v <= o.max
      if (o.type === 'text') return typeof v === 'string' && v.length <= o.max
      if (o.type === 'color') return typeof v === 'string' && globalThis.ArcadianKernel.PALETTE[v] !== undefined
      if (o.type === 'toggle') return typeof v === 'boolean'
      if (o.type === 'choice') return Array.isArray(o.choices) && o.choices.includes(v)
      // v1.10 (§20.2) : un masque entier dans les bornes du set ; une liste ne passe pas ici (fil et stockage : masques).
      if (o.type === 'set') return Number.isInteger(v) && setMaskOf(o, v) === v
      return false
    }

    // En mode événement, l'organisateur a figé ses réglages : l'écran les montre sans permettre d'y toucher.
    function initOptions() {
      const defs = S.meta.options || {}
      S.frozen = Boolean(S.event)
      const given = S.frozen ? S.event.options || {} : store.get(optionsKey()) || {}
      S.options = {}
      for (const [key, o] of Object.entries(defs)) S.options[key] = validOption(o, given[key]) ? given[key] : optDefault(o)
      // v1.10 (§20.5) : le dernier préréglage gardé pour ce jeu et ce mode, sinon le premier.
      restorePreset()
      renderOptions()
    }

    /*
     * v1.14 (§23.4, backlog n° 13) : une règle change (réglage, préréglage, mode, équipes, mise, cagnotte, nouveau jeu) ;
     * les prêts donnés sur les règles d'avant ne valent plus. Le relais vide les siens en lisant data.pre.rev. Jamais
     * pour une arrivée, un départ, un robot d'appoint, un saut d'étape, une émote ni un aim.
     */
    function bumpRev() {
      S.rulesRev = S.rulesRev >= REV_MAX ? 0 : S.rulesRev + 1
      if (!S.ready.size) return
      S.ready.clear()
      S.autoHeld = null
      S.rulesAt = performance.now() + RULES_NOTE_MS
      later(() => { if (!S.destroyed) renderStart() }, RULES_NOTE_MS + 50)
    }

    // quiet : valeur ramenée par une arrivée (checkFairValue), qui ne compte pas comme un changement de règle (§23.4).
    function setOption(key, value, quiet) {
      if (!quiet && S.options[key] !== value) bumpRev()
      S.options[key] = value
      store.set(optionsKey(), S.options)
      // §18 (v1.8) : les téléphones, celui du chef compris, voient la valeur choisie à l'écran ou par lui.
      retellSoon()
      // v1.10 (§20.4) : la valeur de l'option à fair change l'effectif juste ; le plan d'appoint se refait aussitôt.
      if (S.meta && S.meta.optFair && key === S.meta.optFair.key && S.view === 'lobby') later(renderPlayers, 0)
      // §17.6 : l'option qui règle le chrono change la fiche du salon et celle des téléphones. Le curseur envoie un
      // événement par cran : la fiche ne repart qu'une fois le geste posé.
      // v1.13 (§22.13) : de même pour l'option qui règle les manches à gagner.
      if (S.meta && (key === S.meta.turnOption || (S.meta.rounds && key === S.meta.rounds.option))) {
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

    // v1.9 (décision 5) : réglages qui comptent dans le mode choisi (modes de chaque option) ; une option sans modes
    // compte partout, comme avant.
    // NOTE 2026-12 (relecture, décision 5) : le partage de la cagnotte d'un jeu qui mise se choisit aux Mises, jamais en
    // tuile, comme sur la manette (POT_OPTION de controller.js) ; l'option garde sa valeur, que le jeu lit après a.pot.
    function shownOptions() {
      const defs = Object.entries((S.meta && S.meta.options) || {})
      return defs.filter(([key, o]) => {
        if (S.meta.bets && key === POT_OPTION) return false
        const m = optInfo(o).modes
        return !m || !S.meta.variant || m.includes(S.meta.variant)
      })
    }

    // v1.9 (maquette tv-3) : tuiles rangées par groupe (group), dans l'ordre où le jeu les déclare ; une icône dessinée
    // par le jeu (art opt:), le nom, la valeur en mots et ses commandes, assez grandes pour un doigt ou une télécommande.
    function renderOptions() {
      const defs = shownOptions()
      // v1.8 : réglage « Style » masqué pour un jeu plat, que le noyau n'habille d'aucun style (styleOf) : il a sa palette
      // et, s'il le déclare, son propre habillage (theme).
      const styles = S.meta.render === 'flat' ? [] : Object.entries(kernelStyles())
      ui.optionsBox.classList.toggle('hidden', defs.length === 0 && styles.length === 0)
      ui.optionsTitle.textContent = S.frozen ? 'Réglages de l’organisateur' : 'Réglages'
      ui.options.textContent = ''
      const groups = new Map()
      const groupOf = (name) => { if (!groups.has(name)) groups.set(name, []); return groups.get(name) }
      // v1.10 (§20.5) : la tuile « Préréglage » en tête, avant tout groupe.
      if (S.meta.presets && !S.frozen) groupOf('').push(presetTile())
      for (const [key, o] of defs) groupOf(optInfo(o).group).push(S.frozen ? frozenOption(key, o, S.options[key]) : optionTile(key, o))
      if (styles.length && !S.frozen) groupOf(groups.size ? 'Habillage' : '').push(styleControl(styles))
      for (const [name, tiles] of groups) {
        ui.options.append(el('section', { class: 'host-options__group', 'data-group': name || null },
          name ? el('h2', 'host-options__group-title', name) : null, el('div', 'host-options__tiles', tiles)))
      }
      const changed = defs.some(([key, o]) => S.options[key] !== optDefault(o))
      ui.optionsReset.disabled = !changed
      fitOptions()
    }

    // NOTE 2026-12 (2.12.1, mesure dans Edge) : les tuiles du Plateau (1 754 px pour quatre colonnes de 492) ouvraient
    //   une cinquième colonne hors de la toile, les tuiles entières ne se coupant jamais. Si les colonnes débordent, les
    //   tuiles se resserrent (data-dense 1), puis passent à cinq colonnes (2). En colonne (flow), rien ne déborde.
    /*
     * NOTE 2026-12 (2.12.1, mesure dans Edge, Canon Party à 8 places) : la carte du jeu de l'accueil cède sa hauteur aux
     * deux rangées de joueurs ; collée en bas, elle débordait par le haut, sous son bord coupé, et le nom du jeu
     * disparaissait. Deux crans, dans cet ordre : l'accroche en plus petit, puis sans accroche (le nom et les repères
     * restent). Le débordement par le haut ne compte pas dans scrollHeight : on compare le haut du premier enfant.
     */
    function fitGame() {
      const g = ui.game
      if (!g) return
      delete g.dataset.dense
      if (!g.clientHeight || (ui.canvasWrap && ui.canvasWrap.dataset.fit === 'flow')) return
      const over = () => {
        const top = g.getBoundingClientRect().top
        return [...g.children].some((c) => c !== ui.cover && c.getClientRects().length > 0 && c.getBoundingClientRect().top < top - 1)
      }
      for (const level of ['1', '2']) {
        if (!over()) return
        g.dataset.dense = level
      }
    }

    function fitOptions() {
      const box = ui.options
      if (!box) return
      delete box.dataset.dense
      if (!box.clientWidth || (ui.canvasWrap && ui.canvasWrap.dataset.fit === 'flow')) return
      for (const level of ['1', '2']) {
        if (box.scrollWidth <= box.clientWidth + 1) return
        box.dataset.dense = level
      }
    }

    // Valeur d'un réglage en mots : celle que le jeu donne (labels), sinon Oui ou Non, la couleur nommée, le choix avec
    // sa majuscule, le nombre tel quel.
    function optionWords(o, v) {
      const labels = optInfo(o, turnWords()).labels
      // NOTE 2026-12 (2.12.1, demande du propriétaire) : les cases cochées par leur libellé, jointes par « + », « Aucune »
      //   sinon ; plus de « Tous » ni de « 3 sur 6 », qui ne disaient pas lesquelles (« Départ : Tous » ne se comprenait pas).
      if (o.type === 'set') {
        const cases = setCases(o, Number.isInteger(v) ? v : 0)
        return cases.length ? cases.map((c) => caseWord(o, c)).join(' + ') : 'Aucune'
      }
      if (Object.hasOwn(labels, String(v))) return labels[String(v)]
      if (o.type === 'toggle') return v ? 'Oui' : 'Non'
      if (o.type === 'color') return PALETTE_LABELS[v] || String(v)
      if (o.type === 'text') return v ? String(v) : '—'
      const t = String(v)
      return o.type === 'choice' ? t.charAt(0).toUpperCase() + t.slice(1) : t
    }

    // Icône d'une tuile, ou une case vide que la feuille habille (une tuile sans image garde sa place).
    const optionIcon = (key, v) => el('span', { class: 'host-option__icon', 'aria-hidden': 'true' }, picture(optArt(key, v), 'host-option__img', 100, 100))

    // Une tuile renseigne l'aide du pied quand on la vise (souris, clavier) ; « Tout par défaut » et la valeur changée
    // se voient au bord (is-changed).
    function tileShell(key, o, ...kids) {
      const tile = el('div', { class: 'host-option host-option--' + o.type + (S.options[key] !== optDefault(o) ? ' is-changed' : ''), 'data-key': key, 'data-tip': 'opt:' + key },
        optionIcon(key, S.options[key]), el('span', { class: 'host-option__label', id: 'host-opt-' + key + '-label', text: o.label }),
        el('span', { class: 'host-option__value', 'aria-live': 'polite', text: optionWords(o, S.options[key]) }), kids)
      const aim = () => { if (S.optHint !== key) { S.optHint = key; renderStart() } }
      tile.addEventListener('pointerenter', aim)
      tile.addEventListener('focusin', aim)
      return tile
    }

    // v1.10 (§20.5) : tuile « Préréglage » en tête des réglages, illustrée par art preset:<id> ; « Perso » dès qu'une
    // option montrée s'écarte du préréglage posé. Les flèches sautent les préréglages grisés (hors effectif).
    function presetTile() {
      const list = S.meta.presets
      const cur = presetNow()
      const p = list.find((q) => q.id === cur) || null
      const off = presetOff()
      const open = list.filter((q) => q.id === cur || !off.has(q.id))
      const turn = (d) => {
        const i = open.findIndex((q) => q.id === presetNow())
        const next = i < 0 ? open[d > 0 ? 0 : open.length - 1] : open[(i + d + open.length) % open.length]
        if (next) applyPreset(next.id, d > 0 ? 'next' : 'prev')
      }
      const few = open.length < 2 && Boolean(p)
      const tile = el('div', { class: 'host-option host-option--preset' + (p ? '' : ' is-changed'), 'data-key': 'preset', 'data-tip': 'preset' },
        el('span', { class: 'host-option__icon', 'aria-hidden': 'true' }, picture(p ? artOf('preset:' + p.id) : null, 'host-option__img', 100, 100)),
        el('span', { class: 'host-option__label', id: 'host-opt-preset-label', text: 'Préréglage' }),
        el('span', { class: 'host-option__value', 'aria-live': 'polite', text: p ? p.label : 'Perso' }),
        el('div', 'host-option__steps',
          tileBtn('preset', 'prev', '‹', 'Préréglage précédent', () => turn(-1), few),
          tileBtn('preset', 'next', '›', 'Préréglage suivant', () => turn(1), few)),
        off.size ? el('span', { class: 'host-option__fair', text: [...off].map((id) => list.find((q) => q.id === id).label).join(', ') + ' : grisé à ' + plural(nextSeats(), 'joueur', 'joueurs') }) : null)
      const aim = () => { if (S.optHint !== 'preset') { S.optHint = 'preset'; renderStart() } }
      tile.addEventListener('pointerenter', aim)
      tile.addEventListener('focusin', aim)
      return tile
    }

    // Choix d'un préréglage (écran, ou chef par pick opt ['preset', id]) : un id du mode, non grisé ; gardé par jeu et
    // par mode pour la prochaine fois.
    function applyPreset(id, act) {
      const list = S.meta && S.meta.presets
      const p = list && !S.frozen ? list.find((q) => q.id === id) : null
      if (!p || presetOff().has(id) || presetNow() === id) return false
      putPreset(p)
      keepPreset(id)
      uiSfx('choix')
      renderOptions()
      renderPre()
      const again = act ? ui.options.querySelector('[data-key="preset"] [data-act="' + act + '"]') : null
      if (again && !again.disabled) again.focus()
      return true
    }

    // Petit bouton de tuile : act sert à rendre le focus au même bouton après le rendu (applyOption).
    const tileBtn = (key, act, text, label, onclick, disabled) => el('button', { class: 'host-option__btn', type: 'button', 'data-act': act,
      text, 'aria-label': label, disabled, onclick })
    // Libellé d'une case d'un set : celui du jeu (labels), sinon l'identifiant avec sa majuscule.
    const caseWord = (o, c) => optInfo(o, turnWords()).labels[c] || c.charAt(0).toUpperCase() + c.slice(1)

    function optionTile(key, o) {
      const v = S.options[key]
      const name = o.label
      // NOTE 2026-12 (2.12.1, demande du propriétaire, « juste une case à cocher ») : une bascule est une case à cocher,
      //   coche visible à droite du nom de l'option et de sa valeur en mots (labels.true/false, sinon Oui/Non) ; toute la
      //   tuile la coche ou la décoche.
      if (o.type === 'toggle') {
        const tile = tileShell(key, o, el('button', { class: 'host-check', type: 'button', role: 'checkbox', 'data-act': 'flip',
          'aria-checked': v ? 'true' : 'false', 'aria-labelledby': 'host-opt-' + key + '-label', onclick: (e) => { e.stopPropagation(); applyOption(key, !S.options[key], 'flip') } },
        el('span', { class: 'host-check__box', 'aria-hidden': 'true' })))
        tile.addEventListener('click', () => applyOption(key, !S.options[key], 'flip'))
        return tile
      }
      // v1.10 (§20.2) : une liste de cases à cocher, une par choix ; une case qui sortirait des bornes (min, max) est grisée.
      // NOTE 2026-12 (2.12.1, demande du propriétaire) : chaque case garde son libellé écrit (labels[case], sinon l'id),
      //   l'image du jeu (opt:<clé>=<case>) seulement en plus ; deux boutons à image seule ne se comprenaient pas.
      if (o.type === 'set') {
        const info = setInfo(o)
        const cases = (info ? info.choices : []).map((c, i) => el('button', { class: 'host-option__case' + (v & (1 << i) ? ' is-on' : ''), type: 'button',
          role: 'checkbox', 'data-act': 'case-' + c, 'data-tip': 'opt:' + key + '=' + c, 'aria-checked': v & (1 << i) ? 'true' : 'false', disabled: setMaskOf(o, v ^ (1 << i)) < 0,
          onclick: () => applyOption(key, S.options[key] ^ (1 << i), 'case-' + c) },
        el('span', { class: 'host-check__box', 'aria-hidden': 'true' }),
        picture(artOf('opt:' + key + '=' + c), 'host-option__case-img', 100, 100), el('span', 'host-option__case-text', caseWord(o, c))))
        return tileShell(key, o, el('div', { class: 'host-option__cases', role: 'group', 'aria-labelledby': 'host-opt-' + key + '-label' }, cases))
      }
      // v1.10 (§20.4) : l'option à fair saute les valeurs grisées et dit sous la valeur ses effectifs justes.
      const off = offValues(key)
      const fair = fairOf(key, v)
      const fairKid = fair ? el('span', { class: 'host-option__fair', text: fairLine(fair) }) : null
      if (o.type === 'range') {
        const reach = (d) => { for (let x = S.options[key] + d; x >= o.min && x <= o.max; x += d) if (!off.has(String(x))) return x; return null }
        const tile = tileShell(key, o, el('div', 'host-option__steps',
          tileBtn(key, 'less', '−', name + ' : moins', () => applyOption(key, reach(-1), 'less'), reach(-1) === null),
          tileBtn(key, 'more', '+', name + ' : plus', () => applyOption(key, reach(1), 'more'), reach(1) === null)), fairKid)
        if (fair) tile.classList.add('host-option--fair')
        return tile
      }
      if (o.type === 'text') {
        return tileShell(key, o, el('input', { class: 'input host-option__text', type: 'text', maxlength: o.max, value: v, spellcheck: 'false',
          autocomplete: 'off', 'aria-labelledby': 'host-opt-' + key + '-label', oninput: (e) => setOption(key, e.target.value.slice(0, o.max)) }))
      }
      // Choix et couleur : la valeur précédente ou suivante, en boucle ; la tuile montre toujours la valeur en mots.
      const list = (o.type === 'color' ? Object.keys(globalThis.ArcadianKernel.PALETTE) : o.choices).filter((x) => x === v || !off.has(String(x)))
      const turn = (d) => { const i = list.indexOf(S.options[key]); applyOption(key, list[(i + d + list.length) % list.length], d > 0 ? 'next' : 'prev') }
      const tile = tileShell(key, o, el('div', 'host-option__steps',
        tileBtn(key, 'prev', '‹', name + ' : valeur précédente', () => turn(-1), list.length < 2),
        tileBtn(key, 'next', '›', name + ' : valeur suivante', () => turn(1), list.length < 2)), fairKid)
      if (fair) tile.classList.add('host-option--fair')
      if (o.type === 'color') tile.style.setProperty('--swatch', globalThis.ArcadianKernel.PALETTE[v])
      return tile
    }

    // Réglage changé à l'écran : revérifié, retenu, redit aux téléphones (setOption), puis les tuiles redessinées, le
    // focus rendu au bouton qui l'a changé.
    function applyOption(key, value, act) {
      const o = S.meta && S.meta.options ? S.meta.options[key] : null
      if (!o || S.frozen || !validOption(o, value) || S.options[key] === value) return
      setOption(key, value)
      keepPerso()
      uiSfx('choix')
      renderOptions()
      renderPre()
      const again = ui.options.querySelector('[data-key="' + key + '"] [data-act="' + act + '"]')
      if (again && !again.disabled) again.focus()
    }

    // « Tout par défaut » : les réglages du mode choisi reprennent la valeur que le jeu déclare.
    function resetOptions() {
      if (!S.meta || S.frozen) return
      let changed = false
      for (const [key, o] of shownOptions()) if (S.options[key] !== optDefault(o)) { setOption(key, optDefault(o)); changed = true }
      if (changed) { keepPerso(); uiSfx('choix') }
      renderOptions()
      renderPre()
    }

    // PROTOCOL §11.2 : l'organisateur habille la partie sans toucher au jeu ; la première valeur garde le style du jeu.
    function styleControl(styles) {
      const label = (sid) => (kernelStyles()[sid] && kernelStyles()[sid].label) || sid
      const own = S.meta.style || 'neon'
      const list = [''].concat(styles.map(([sid]) => sid))
      const words = (sid) => (sid ? label(sid) : 'Celui du jeu (' + label(own) + ')')
      const value = el('span', { class: 'host-option__value', 'aria-live': 'polite', text: words(S.style || '') })
      const turn = (d) => { const i = list.indexOf(S.style || ''); S.style = kernelStyle(list[(i + d + list.length) % list.length]) || null; value.textContent = words(S.style || '') }
      return el('div', { class: 'host-option host-option--choice host-option--style', 'data-key': 'style' },
        el('span', { class: 'host-option__icon', 'aria-hidden': 'true' }),
        el('span', { class: 'host-option__label', text: 'Style' }), value,
        el('div', 'host-option__steps', tileBtn('style', 'prev', '‹', 'Style : précédent', () => turn(-1)), tileBtn('style', 'next', '›', 'Style : suivant', () => turn(1))))
    }

    function frozenOption(key, o, v) {
      const value = el('span', 'host-option__fixed', optionWords(o, v))
      if (o.type === 'color') value.style.setProperty('--swatch', globalThis.ArcadianKernel.PALETTE[v])
      return el('div', { class: 'host-option host-option--frozen', 'data-key': key }, optionIcon(key, v), el('span', 'host-option__label', o.label), value)
    }

    /* ---------- Avant-partie (PROTOCOL §18, v1.8, décisions du propriétaire du 2026-11-29) ---------- */

    // Étapes jouées pour ce jeu et ce mode : le mode s'il y en a deux au moins (en soirée, comme le choix du salon),
    // les réglages s'il y en a et que l'organisateur d'un événement ne les a pas figés, les mises si le mode déclare bets.
    function stepWanted(step) {
      if (step === 'mode') return Boolean(S.party && S.baseMeta && S.baseMeta.variants.length >= 2)
      if (step === 'reglages') return Boolean(S.meta && !S.frozen && Object.keys(S.meta.options || {}).length > 0)
      // v1.10 (§20.7) : les camps, seulement pour un mode qui déclare sides (jamais en foule : serverMeta les retire).
      if (step === 'camps') return Boolean(S.meta && S.meta.sides && !isCrowd())
      // NOTE 2026-11 (relecture-16, n°7) : jamais en foule (W4), où personne ne mise ; serverMeta y retire déjà bets.
      // v1.9 (décision 5) : sautée aussi quand personne ne peut miser (aucun téléphone connecté avec de l'or) : elle
      // ne montrait que « 0 or » et des boutons grisés.
      if (step === 'mises') return Boolean(S.meta && S.meta.bets && !isCrowd() && canBet())
      // NOTE 2026-12 (perso, §28.11) : chacun choisit son perso, pour un jeu qui déclare cast, hors foule.
      if (step === 'persos') return castOn()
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
      const was = S.step
      S.step = stepWanted(step) ? step : stepFrom(step, 1) || 'pret'
      if (S.step !== was) uiSfx('page')
      // v1.14 (§23.2) : l'étape la plus avancée atteinte monte avec l'étape en cours ; backlog n° 45 : le sens du
      // passage (avance ou recul) pour la transition de la feuille.
      // NOTE 2026-12 (relecture) : rang dans PRE_STEPS et non dans la liste jouée, où une étape devenue inutile (mises sans
      // or après un départ) vaut -1 et faisait redescendre stepFar.
      if (PRE_STEPS.indexOf(S.step) > PRE_STEPS.indexOf(S.stepFar)) S.stepFar = S.step
      if (S.step !== was) root.dataset.stepDir = PRE_STEPS.indexOf(S.step) > PRE_STEPS.indexOf(was) ? 'next' : 'back'
      clearAim()
      hideTip()
      if (S.playersOpen) togglePlayers(false)
      // Le QR rouvert se referme à chaque étape : il couvrirait ce que l'étape montre.
      S.qrOpen = false
      S.optHint = ''
      renderPlayers()
      // v1.9 : la musique des choix (menu) commence au mode et s'arrête aux prêts.
      refreshMusic()
    }

    // « Suivant » du chef ou de l'écran ; à l'étape pret, c'est le départ. « Retour »
    // s'arrête à l'accueil. Hors du salon d'un jeu prêt, rien : le podium a ses propres boutons.
    function moveStep(dir) {
      if (S.view !== 'lobby' || S.round || !S.meta) return
      if (dir > 0 && S.step === 'pret') return startRound()
      // v1.14 (§23.3) : équipes qui ne peuvent pas partir (why) : « Suivant » grisé, la raison est écrite au pied.
      if (dir > 0 && S.step === 'camps' && campsOn() && teamPlan().why) return
      const step = stepFrom(S.step, dir)
      if (step) setStep(step)
    }

    /*
     * v1.14 (§23.2, backlog n° 7, 15, 42, demande du propriétaire) : aller à une étape passée, ou en avant jusqu'à la plus
     * avancée déjà atteinte, depuis la barre des étapes de l'écran, un raccourci ou pick jump du chef. Mode, réglages,
     * équipes et mise restent tels quels ; un saut n'annule aucun prêt. Rend vrai si l'étape a changé.
     */
    function jumpStep(to) {
      if (S.view !== 'lobby' || S.round || !S.meta || S.ceremony || S.bilan || source.preview || to === S.step) return false
      const list = PRE_STEPS.filter(stepWanted)
      const at = list.indexOf(to)
      const q = S.step === 'accueil' ? quickInfo() : null
      const quick = Boolean(q) && (q.to === 'camps' || q.to === 'persos' ? to === q.to : to === 'mises' || to === 'pret')
      if (!quick && (at < 0 || at > list.indexOf(farStep()))) return false
      if (quick) {
        // Partie rapide (n° 15) : le mode gardé, puis l'étape visée ; S.stepFar à pret, comme si on était passé par tout.
        if (q.variant !== S.variant) setVariant(q.variant)
        if (S.variant !== q.variant) return false
        S.stepFar = 'pret'
      }
      setStep(to)
      renderPre()
      retellPre()
      // Backlog n° 50 : le focus va au titre de l'étape, que lit un lecteur d'écran.
      if (ui.stepTitle && !ui.stepHead.classList.contains('hidden')) ui.stepTitle.focus({ preventScroll: true })
      return true
    }

    /*
     * v1.14 (§23.2) : étape la plus avancée atteinte, ramenée à la dernière étape jouée qui ne la dépasse pas. NOTE 2026-12
     * (relecture) : stepFar peut nommer une étape qui ne se joue plus (mises après le départ du seul joueur qui avait de
     * l'or) ; son rang -1 dans la liste refusait alors tout saut, même en arrière.
     */
    function farStep() {
      const at = PRE_STEPS.indexOf(S.stepFar)
      let far = S.step
      for (const s of PRE_STEPS) if (stepWanted(s) && PRE_STEPS.indexOf(s) <= at && PRE_STEPS.indexOf(s) > PRE_STEPS.indexOf(far)) far = s
      return far
    }

    /*
     * v1.14 (§23.2, n° 15) : Partie rapide, offerte à l'accueil quand cet écran garde un mode et des réglages pour ce jeu,
     * que le jeu est prêt et que l'effectif présent tient dans le mode gardé. to : mises ou pret, camps si le mode gardé
     * déclare sides (la composition des équipes ne se garde jamais).
     */
    function quickInfo() {
      if (!S.party || !S.meta || S.frozen || S.frameState !== 'ready' || isCrowd() || !S.baseMeta) return null
      const key = variantKey()
      let saved = null
      if (key) { try { saved = window.sessionStorage.getItem(key) } catch { saved = null } }
      // Le mode retenu dans l'onglet, sinon celui en place (le premier, jamais changé, n'est pas écrit).
      const v = S.baseMeta.variants.length ? variantById(saved) || variantById(S.variant) : null
      if (S.baseMeta.variants.length && !v) return null
      if (!store.get(optionsKey())) return null
      const meta = v ? withVariant(S.baseMeta, v) : S.meta
      const n = presentSeats()
      if (n < 1 || n > meta.players.max) return null
      // NOTE 2026-12 (perso, §28.9) : quelqu'un sans perso, la Partie rapide s'arrête à l'étape Persos.
      const toCast = meta.cast && meta.players.teams === undefined && castCount().missing.length > 0
      const to = meta.sides ? 'camps' : toCast ? 'persos' : meta.bets && canBet() ? 'mises' : 'pret'
      const label = String((v && v.label) || meta.variantLabel || meta.title || '').slice(0, VARIANT_LABEL_MAX)
      return { variant: v ? v.id : S.variant, label, to }
    }

    // Décision du propriétaire : le chef de partie est le premier téléphone arrivé encore là. Le relais ne dit le départ
    // d'un siège (pl) qu'après sa grâce : 20 s en manche (SEAT_GRACE_MS), 5 min hors manche (SEAT_GRACE_IDLE_MS,
    // Q1-16). La main, elle, passe dès CHEF_HANDOVER_MS de coupure (watchChef). Appelé à chaque rendu de la liste.
    /*
     * v1.10 (Q1-16, B7) : le chef reste tant qu'il est là ; coupé, il garde la main CHEF_HANDOVER_MS (watchChef), puis
     * entre dans chefLost et le premier arrivé encore connecté la prend. Il ne la reprend pas à son retour, sauf si
     * personne d'autre n'est là. « Seul cet écran pilote » : aucun chef, les téléphones voient sans régler.
     */
    function electChef() {
      const here = (pid) => { const e = byRpid(pid); return Boolean(e) && !e.left && (e.on || pid === S.chef) }
      const keep = S.chef !== null && here(S.chef) && !S.chefLost.has(S.chef)
      let next = keep ? S.chef : S.arrivals.find((pid) => here(pid) && byRpid(pid).on && !S.chefLost.has(pid))
      if (next === undefined) next = S.arrivals.find((pid) => here(pid) && byRpid(pid).on)
      const chef = next === undefined || S.screen.solo ? null : next
      if (chef === S.chef) return
      const was = S.chef
      S.chef = chef
      const entry = chef === null ? null : byRpid(chef)
      if (was !== null && entry && S.meta) toast(entry.name + ' devient le chef de partie.')
      // En manche, les manettes l'apprennent par la phase redite (data.chef), et l'écran de pause dit qui peut reprendre.
      if (S.phase === 'playing') {
        announcePhase()
        if (S.paused && !S.resumeTimer) renderPauseBox()
      }
    }

    // v1.10 (Q1-16) : chef coupé, CHEF_HANDOVER_MS avant de passer la main ; revenu à temps, il la garde. Le relais
    // envoie pc on:false dès la coupure (la grâce du siège ne retarde que pl). Lien de l'écran tombé : on ne sait rien
    // des téléphones, la passation attend.
    function watchChef(entry) {
      if (entry.kind !== 'phone' || entry.rpid !== S.chef) return
      cancel(S.chefTimer)
      S.chefTimer = 0
      if (entry.on) return
      S.chefTimer = later(() => {
        S.chefTimer = 0
        const e = byRpid(S.chef)
        if (!e || e.on || !S.linkUp) return
        S.chefLost.add(S.chef)
        renderPlayers()
      }, CHEF_HANDOVER_MS)
    }

    // Présence d'une place changée (setPresence, onPhoneAway) : passation du chef, attente d'un joueur en coop.
    function onSeatPresence(entry) {
      watchChef(entry)
      const r = S.round
      if (!r || entry.kind !== 'phone' || !S.meta || S.meta.goal !== 'coop' || isCrowd() || !inRound(entry) || entry.subbed || entry.left) return
      if (!entry.on || entry.away) waitSeat(entry)
      else unwaitSeat(entry)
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

    // Au moins une place de la manche qui vient peut miser : connectée avec Google, première de son compte, avec assez
    // d'or pour la mise la plus basse du jeu (1 au moins), qu'elle ait déjà dit « Je passe » ou non (elle peut changer).
    const canBet = () => roundPhones().some((p) => {
      if (!S.saves.has(p.rpid) || sameAccount(p.rpid)) return false
      return profileOf(S.saves.get(p.rpid)).gold >= Math.max(1, S.meta.bets.min)
    })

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
        // v1.9 (interface 3) : groupe, aide et valeurs en mots, pour les tuiles du téléphone du chef (optInfo, bornés).
        const info = optInfo(o, turnWords())
        if (info.group) d.group = info.group
        if (info.hint) d.hint = info.hint
        if (Object.keys(info.labels).length) d.labels = info.labels
        // v1.14 (§23.6) : le texte de la valeur choisie seulement (la table entière dépasserait PRE_BYTES) ; jamais d'un set.
        const vh = o.type !== 'set' && S.options[key] !== undefined ? info.hints[String(S.options[key])] : ''
        if (vh) d.vh = vh
        // v1.9 (PROTOCOL §19.9, point 2) : la manette n'allume une tuile changée (data-changed) qu'avec le défaut ; elle
        // revérifie la valeur contre la définition (preValue) et ignore un défaut qui n'y va pas.
        if (o.default !== undefined) d.default = o.type === 'set' ? optDefault(o) : o.default
        if (o.type === 'range') Object.assign(d, { min: o.min, max: o.max })
        else if (o.type === 'text') d.max = clampInt(o.max, 1, PRE_TEXT_MAX)
        else if (o.type === 'choice') d.choices = Array.isArray(o.choices) ? o.choices.slice(0, 32) : []
        else if (o.type === 'color') d.choices = Object.keys(globalThis.ArcadianKernel.PALETTE || {})
        // v1.10 (§20.2) : cases, min et max résolus ; un set mal formé ne se règle pas du téléphone.
        else if (o.type === 'set') { const info = setInfo(o); if (!info) continue; Object.assign(d, { choices: info.choices.slice(), min: info.min, max: info.max }) }
        else if (o.type !== 'toggle') continue
        // v1.10 (§20.4) : l'option à fair porte sa table et ses valeurs grisées, telles qu'elles vont dans pick opt.
        const fair = fairOpt()
        if (fair && fair.key === key) {
          d.fair = Object.fromEntries(Object.entries(fair.table).slice(0, 32))
          const off = [...offValues(key)].slice(0, 32)
          if (off.length) d.off = o.type === 'range' ? off.map(Number) : off
        }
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
      // v1.11 (§22.2) : le ralenti dit aux téléphones qui l'a fait et qui l'a subi, posé seulement après la réponse start
      // du bac à sable ; fitPre ne le retire jamais (60 octets au plus).
      if (S.bilan && S.bilan.info) pre.replay = S.bilan.info.pre
      // v1.13 (§22.4) : rot seulement quand plus de téléphones sont là que de places (la manette n'offre « Passer mon
      // tour » qu'avec lui) ; skip, vœux en cours, absent s'il est vide.
      if (crowded()) pre.rot = S.rot
      const skips = [...S.skip].filter((pid) => byRpid(pid))
      if (skips.length) pre.skip = Object.fromEntries(skips.map((pid) => [pid, true]))
      if (m) {
        // v1.9 (décision 5) : le téléphone du chef ne montre, comme l'écran, que les réglages du mode choisi.
        const defs = Object.fromEntries(shownOptions())
        for (const key of phoneOptKeys(defs)) if (S.options[key] !== undefined) pre.options[key] = S.options[key]
        pre.optDefs = preOptDefs(defs)
        // NOTE 2026-11 (relecture-16, n°5) : count, nombre de places qui misent (bettors), d'où le téléphone tire la
        // cagnotte et les gains par rang ; les compter dans profiles y mettait le banc.
        // v1.10 (§20.7) : en camps, la cagnotte va au camp gagnant, sans choix ; bet.camps le dit. NOTE 2026-12 : pot
        // garde une valeur que connaît une manette 2.9.x, qui sinon jetait la mise, perdait « Je passe » et se faisait
        // débiter quand même (bettors compte « sans réponse » comme suiveur) ; la nouvelle manette lit camps.
        if (m.bets) pre.bet = Object.assign({ amount: betAmount(), max: betCap(), pot: S.bet.pot, count: bettors().length }, campSize() ? { camps: true } : null)
        // v1.9 (interface 4) : la table des parts du jeu ; la manette n'a plus à la recopier.
        if (m.bets && m.bets.shares) pre.bet.shares = m.bets.shares
        // v1.10 (§20.5, §20.7) : préréglages et camps, seulement si le mode choisi les déclare (sinon data.pre d'avant).
        if (m.presets && !S.frozen) {
          const off = presetOff()
          pre.preset = { cur: presetNow(), list: m.presets.map((p) => Object.assign({ id: p.id, label: p.label }, p.hint ? { hint: p.hint } : null, off.has(p.id) ? { off: true } : null)) }
        }
        if (m.sides && !isCrowd()) pre.camps = campsPre()
        // v1.10 (Q1-3, B6) : numéro de place de chaque téléphone (pid du relais → 1 à 8), celui du salon et du podium ;
        // la manette le garde pendant la manche. Banc, partis et foule n'en ont pas (interfaces.md, manette-ecran).
        const seatsOf = S.roster.filter((p) => p.kind === 'phone').map((p) => [p.rpid, seatNumber(p)]).filter(([, n]) => n > 0)
        if (seatsOf.length) pre.seats = Object.fromEntries(seatsOf)
        // v1.10 (Q1-15) : fiche d'aides et choix de chacun ; Q1-18 : seconde du départ automatique, que la manette
        // décompte seule entre deux redites (autoTick).
        const aids = aidsPre()
        if (aids) pre.aids = aids
        if (S.autoTimer && S.autoShown > 0) pre.auto = Math.min(9, S.autoShown)
      }
      // v1.10 (Q1-16) : « Seul cet écran pilote » ; chef vaut alors null (electChef).
      if (S.screen.solo) pre.solo = true
      // 2.11.3 (audit 15 et 22) : pseudo du chef, que chaque manette nomme ; aux Prêts, les téléphones prêts de la manche
      // qui vient (le chef compté, comme allReady), dont le chef lit le compte sur son téléphone.
      const chefEntry = S.chef === null ? null : byRpid(S.chef)
      if (chefEntry && chefEntry.name) pre.chefName = chefEntry.name
      // v1.14 (§23.4) : révision des règles, toujours ; le relais la lit pour vider les prêts. far, l'étape la plus
      // avancée quand elle diffère (§23.2) ; quick, la Partie rapide offerte à l'accueil.
      pre.rev = S.rulesRev
      if (m && farStep() !== S.step) pre.far = farStep()
      const quick = m && S.step === 'accueil' ? quickInfo() : null
      if (quick) pre.quick = { variant: quick.variant, label: quick.label }
      // v1.14 (§23.4, n° 5, 14) : qui est prêt parmi les téléphones de la manche qui vient, le chef toujours compté ; qui a
      // quitté sa page. Absents s'ils sont vides ; en foule, le seul nombre (readyN), sans noms.
      if (isCrowd()) pre.readyN = S.roster.filter((p) => p.kind === 'phone' && !p.left && S.ready.has(p.rpid)).length
      else {
        const phones = roundPhones()
        const ready = phones.filter((p) => S.ready.has(p.rpid) || (p.rpid === S.chef && !S.screen.solo)).map((p) => p.rpid)
        const away = phones.filter((p) => p.away).map((p) => p.rpid)
        if (ready.length) pre.ready = ready
        if (away.length) pre.away = away
        // v1.14 (§23.5) : pseudos du salon (manche qui vient, puis banc), robots de la manche avec leur niveau (l'appoint
        // marqué d'un 1), progression gardée par le jeu, place du siège local.
        const here = S.roster.filter((p) => p.kind === 'phone' && !p.left)
        const seen = here.filter((p) => !benched(p)).concat(here.filter((p) => benched(p))).slice(0, NAMES_MAX)
        if (seen.length) pre.names = Object.fromEntries(seen.map((p) => [p.rpid, String(p.name || '').slice(0, NAME_CHARS)]))
        const bots = S.roster.filter((p) => p.kind === 'bot' && !benched(p) && seatNumber(p) > 0)
          .map((p) => [seatNumber(p), clampInt(p.level || BOT_LEVEL.initial, BOT_LEVEL.min, BOT_LEVEL.max)].concat(p.fill ? [1] : []))
        if (bots.length) pre.bots = bots
        const local = S.roster.find((p) => p.kind === 'local' && !benched(p))
        if (local && seatNumber(local) > 0) pre.local = seatNumber(local)
        // v1.15 (§29.3) : place et pseudo du joueur au clavier, « Au clavier » dans la vue « Joueurs » des téléphones ; le
        //   pseudo part avec la place, `names` n'ayant que des pids du relais.
        const keys = S.roster.find((p) => p.kind === 'keys')
        if (keys && seatNumber(keys) > 0) pre.keys = [seatNumber(keys), String(keys.name || '').slice(0, NAME_CHARS)]
      }
      if (m && m.save) pre.save = true
      // NOTE 2026-12 (perso, §28.5) : persos de chacun, à toutes les étapes ; fitPre ne le retire jamais.
      if (castOn()) pre.cast = castPre()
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
    // phase en revenant (onRoom), d'où une boucle. v1.14 (§23.5) : ordre du contrat, chaque étape seulement tant que la
    // taille dépasse ; jamais step, chef, bet, rev, far, ready, away, camps, quick, replay ni seats.
    function fitPre(pre, phase, rest) {
      const size = () => new TextEncoder().encode(JSON.stringify({ t: 'phase', phase, data: Object.assign({}, rest, { pre }) })).length
      if (size() <= PRE_BYTES) return
      // 1 à 3 : textes des valeurs (§23.6), valeurs grisées, tables d'effectifs, que la manette sait se passer.
      for (const f of ['vh', 'off', 'fair']) for (const d of pre.optDefs) if (d[f] !== undefined && size() > PRE_BYTES) delete d[f]
      // 4 : les derniers réglages décrits.
      while (pre.optDefs.length && size() > PRE_BYTES) pre.optDefs.pop()
      // 5 : les choix d'aides (Q1-15) ; chaque téléphone garde le sien.
      if (pre.aids && size() > PRE_BYTES) pre.aids.pick = {}
      // 6 et 7 : robots, puis pseudos du banc, puis tous les pseudos (cut : la vue « Joueurs » écrit « — »).
      if (pre.bots && size() > PRE_BYTES) delete pre.bots
      if (pre.names && size() > PRE_BYTES) {
        const seated = new Set(Object.keys(pre.seats || {}))
        for (const pid of Object.keys(pre.names)) if (!seated.has(pid)) delete pre.names[pid]
        pre.cut = 1
        if (size() > PRE_BYTES) delete pre.names
      }
      // 8 : les derniers profils.
      const pids = Object.keys(pre.profiles)
      if (pids.length && size() > PRE_BYTES) pre.cut = 1
      while (pids.length && size() > PRE_BYTES) delete pre.profiles[pids.pop()]
      // 9 à 11 : valeurs des réglages, modes et réponses, aides.
      const keys = Object.keys(pre.options)
      while (keys.length && size() > PRE_BYTES) delete pre.options[keys.pop()]
      if (size() > PRE_BYTES) Object.assign(pre, { variants: null, follow: {} })
      if (size() > PRE_BYTES) delete pre.aids
    }

    // L'hôte redit la phase à chaque changement de l'avant-partie ; jamais en manche. Une valeur identique à la
    // dernière dite ne repart pas (onPhoneJoin vide preSent pour qu'elle reparte à chaque arrivée ; en foule, à une
    // entrée neuve ou au chef seulement, et une fois par PRE_RETELL_CROWD_MS au plus). NOTE 2026-11
    // (relecture-16, n°3) : chaque envoi part à toute la salle ; une rafale (arrivées d'une foule, gestes répétés d'un
    // invité) n'en fait partir qu'un par PRE_RETELL_MS, l'envoi retardé prenant l'état du moment.
    function retellPre() {
      // v1.14 (§23.7.6) : la scène des écrans distants suit chaque changement du salon (envoi regroupé, sans doublon).
      sceneSoon()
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
      // v1.12 (§22.3) : une émote vient de tout téléphone assis, banc et invités compris, pas seulement du chef.
      if (k === 'emote') return pickEmote(entry, v)
      // v1.13 (§22.5) : pendant la cérémonie, plus rien ne se règle ni ne part ; les émotes restent.
      if (S.ceremony) return
      // NOTE 2026-12 (perso, §28.7) : chacun prend son perso pour lui-même ; l'hôte arbitre.
      if (k === 'cast') return castPick(entry, v)
      // NOTE 2026-12 (2.12.1, avenant carrousel §2.4) : le perso que regarde ce téléphone, montré sur sa carte.
      if (k === 'look') return castLookPick(entry, v)
      // v1.13 (§22.4) : chacun dit pour lui-même s'il passe la partie qui vient.
      if (k === 'skip') return pickSkip(entry, v)
      // v1.10 (§21.4, Q1-15) : chacun règle ses aides pour lui-même.
      if (k === 'aid') return pickAid(entry, v)
      // v1.14 (§23.3) : chacun se place lui-même dans une équipe, à la seule étape Équipes.
      if (k === 'team') return S.step === 'camps' && S.view === 'lobby' && !S.round && (v === 0 || v === 1) ? setTeam(entry, v) : undefined
      if (rpid !== S.chef) return
      // v1.13 (§22.6) : tuile visée par le chef, sans effet sur l'état ; ralenti et podium compris.
      if (k === 'aim') return pickAim(entry, v)
      // v1.11 (§22.2) : au ralenti, seul go 'bilan' compte (garde du §18.3) : un go d'une autre étape, arrivé en retard
      // d'un écran d'avant, ne saute ni le ralenti ni le podium.
      if (S.bilan) {
        if (k === 'go' && v === 'bilan' && S.step === 'bilan') finishBilan(true)
        return
      }
      // v1.10 (Q1-17) : seule clé du chef admise en manche ; Q1-15 : « Équilibrage auto », entre deux manches.
      if (k === 'pause') return pickPause(rpid, v)
      if (k === 'aidauto') return between() && typeof v === 'boolean' ? setAidAuto(v) : undefined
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
      // v1.14 (§23.2) : [étape vue, étape visée] ; vue périmée (double appui, lien lent) : rien, comme go.
      else if (k === 'jump') { if (Array.isArray(v) && v.length === 2 && v[0] === S.step && typeof v[1] === 'string') jumpStep(v[1]) }
      else if (k === 'variant' && S.step === 'mode' && typeof v === 'string' && VARIANT_ID.test(v)) pickVariant(v)
      else if (k === 'opt' && Array.isArray(v) && v.length === 2) pickOption(v[0], v[1])
      else if (k === 'bet' && S.step === 'mises' && Number.isInteger(v)) changeBet(v)
      // v1.10 (§20.7) : camps, à la seule étape camps ; le relais a déjà borné les valeurs, l'hôte les revérifie.
      else if (S.step !== 'camps') return
      else if (k === 'teams' && typeof v === 'boolean') setTeams(v)
      else if (k === 'lock' && typeof v === 'boolean') setLock(v)
      else if (k === 'move' && Number.isInteger(v) && v >= 0 && v <= 7) moveSeat(v)
      // DEPRECATED 2026-12 (§23.3) : clés de la v1.10, gardées pour une manette 2.11.
      else if (k === 'sides' && Number.isInteger(v) && v >= 0 && v <= 4) setCampSize(v)
      else if (k === 'mix' && v === true) mixCamps()
      else if (k === 'swap' && Number.isInteger(v) && v >= 0 && v <= 63) swapCamps(Math.floor(v / 8), v % 8)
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

    /*
     * v1.10 (SPEC §23.3, Q1-15) : fiche d'aides. Chaque téléphone dit [cran, masque] pour lui-même entre deux manches
     * (le relais borne à 0..5 et 0..3, l'écran revérifie contre la fiche du jeu). Robots, siège local et places sans
     * choix jouent au cran par défaut, sans aide. Sous « Équilibrage auto », le cran vient de aidLevel une fois qu'une
     * manche l'a fixé ; le masque reste celui du joueur.
     */
    function pickAid(entry, v) {
      const a = S.meta && S.meta.aids
      if (!a || !between() || entry.kind !== 'phone' || !Array.isArray(v) || v.length !== 2) return
      const [b, m] = v
      const steps = a.boost ? a.boost.steps.length : 1
      if (!Number.isInteger(b) || b < 0 || b >= steps || !Number.isInteger(m) || m < 0 || m >= 1 << a.assist.length) return
      const was = S.aidPick.get(entry.rpid)
      if (was && was[0] === b && was[1] === m) return
      S.aidPick.set(entry.rpid, [b, m])
      renderPlayers()
    }

    function aidOf(entry) {
      const a = S.meta && S.meta.aids
      const def = a && a.boost ? a.boost.def : 0
      if (!a || !entry || entry.kind !== 'phone') return [def, 0]
      const pick = S.aidPick.get(entry.rpid) || [def, 0]
      const b = S.aidAuto && S.aidLevel.has(entry.rpid) ? S.aidLevel.get(entry.rpid) : pick[0]
      return [b, pick[1]]
    }

    function setAidAuto(on) {
      if (!S.meta || !S.meta.aids || S.aidAuto === on) return
      S.aidAuto = on
      // Coupé, chacun retrouve le cran qu'il a choisi ; rallumé, l'équilibrage repart de ces crans.
      S.aidLevel.clear()
      toast(on ? 'Équilibrage auto : le gagnant perd un cran, les autres en gagnent un.' : 'Équilibrage auto coupé : chacun garde son choix.')
      updateTools()
      renderPlayers()
    }

    // Après chaque manche : gagnant -1 cran, chaque perdant +1, dans les bornes. Coop : pas de gagnant, rien ne bouge.
    // En camps, tout le camp gagnant descend ; égalité en tête : personne ne descend.
    function balanceAids(r, ranking) {
      const a = S.meta && S.meta.aids
      if (!S.aidAuto || !a || !a.boost || S.meta.goal === 'coop' || !ranking.length) return
      const side = (x) => (r.cfg && r.cfg.players[x.p.id] ? r.cfg.players[x.p.id].side : undefined)
      const sw = r.sideResult ? r.sideResult.winner : null
      const solo = ranking.length < 2 || ranking[1].score !== ranking[0].score || ranking[1].out !== ranking[0].out
      const won = (x, i) => (sw === 0 || sw === 1 ? side(x) === sw : i === 0 && solo)
      ranking.forEach((x, i) => {
        const e = x.p.entry
        if (!e || e.kind !== 'phone' || e.left) return
        const b = aidOf(e)[0] + (won(x, i) ? -1 : 1)
        S.aidLevel.set(e.rpid, Math.max(0, Math.min(a.boost.steps.length - 1, b)))
      })
    }

    /*
     * v1.10 (PROTOCOL §21.4, Q1-23) : durable de GET /api/health, lu une fois par page, sans les relances de réveil
     * d'api.get (l'écran n'attend jamais le serveur). Injoignable ou serveur d'avant : null, rien n'est dit.
     */
    function loadDurable() {
      if (S.durable !== null || S.durableAsked || !api || typeof api.url !== 'function') return
      S.durableAsked = true
      fetch(api.url('/api/health'), { cache: 'no-cache' })
        .then((res) => (res.ok ? res.json() : null))
        .then((body) => { if (body && typeof body.durable === 'boolean') S.durable = body.durable })
        .catch(() => { S.durableAsked = false })
    }

    // Changement de jeu : l'équilibrage revient au défaut ; les téléphones redisent leur choix gardé pour le jeu neuf.
    function resetAids() {
      S.aidAuto = false
      S.aidLevel.clear()
      S.aidPick.clear()
    }

    // data.pre.aids (§21.5) : présent seulement pour un jeu qui déclare aids, hors foule.
    function aidsPre() {
      const a = S.meta && S.meta.aids
      if (!a || isCrowd()) return null
      const b = a.boost
      const pick = {}
      for (const p of S.roster) if (p.kind === 'phone' && !p.left) pick[p.rpid] = aidOf(p)
      return { def: { label: b ? b.label : '', steps: b ? b.steps : [], def: b ? b.def : 0, assist: a.assist }, pick, auto: S.aidAuto }
    }

    // Repère de la carte : cran choisi s'il n'est pas celui par défaut, et le nom des aides prises.
    function aidText(entry) {
      const a = S.meta && S.meta.aids
      if (!a || entry.kind !== 'phone') return ''
      const [b, m] = aidOf(entry)
      const parts = a.boost && b !== a.boost.def ? [a.boost.label + ' : ' + a.boost.steps[b]] : []
      a.assist.forEach((x, k) => { if (m & (1 << k)) parts.push(x.label) })
      return parts.join(' · ')
    }

    // Réglage du chef : à l'étape des réglages, une option du jeu revérifiée comme celles de l'écran ; à l'étape des
    // mises, la clé pot règle la cagnotte.
    function pickOption(key, value) {
      if (typeof key !== 'string' || !OPT_KEY.test(key)) return
      // v1.10 (§20.7) : en camps, la cagnotte va au camp gagnant ; le partage ne se choisit pas.
      if (key === 'pot' && S.step === 'mises') return campSize() ? undefined : setPot(value)
      // v1.10 (§20.5) : clé réservée preset, un id du mode non grisé, à l'étape des réglages.
      if (key === PRESET_KEY) {
        if (S.step === 'reglages' && typeof value === 'string' && value.length <= PRE_TEXT_MAX && applyPreset(value, '')) S.optHint = 'preset'
        return
      }
      const defs = S.meta.options || {}
      if (S.step !== 'reglages' || S.frozen || !Object.hasOwn(defs, key)) return
      // v1.9 (décision 5) : un réglage qui ne compte pas dans ce mode ne se règle pas non plus du téléphone.
      if (!shownOptions().some(([k]) => k === key)) return
      const o = defs[key]
      // Un texte du téléphone perd ses caractères de contrôle ; il garde au plus 24 caractères (pick opt).
      const v = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, PRE_TEXT_MAX) : value
      // v1.10 (§20.2, §20.4) : un masque hors bornes d'un set (validOption) ou une valeur grisée est ignoré.
      if (!validOption(o, v) || S.options[key] === v || offValues(key).has(String(v))) return
      setOption(key, v)
      keepPerso()
      uiSfx('choix')
      // v1.9 (constat C11 de l'audit ux) : la salle voit ce que le chef a touché : la tuile s'allume, le pied dit l'aide.
      S.optHint = key
      renderOptions()
      renderPre()
      const tile = ui.options.querySelector('[data-key="' + key + '"]')
      if (tile) { tile.classList.remove('is-flash'); void tile.offsetWidth; tile.classList.add('is-flash') }
    }

    // −100 à +100 par geste, du chef ou de l'écran, à partir de la mise en vigueur ; betAmount la garde sous le plafond.
    function changeBet(d) {
      const b = S.meta && S.meta.bets
      if (!b || !Number.isInteger(d) || d === 0 || Math.abs(d) > BET_STEP_MAX) return
      const was = betAmount()
      S.bet.amount = clampInt(was + d, b.min, b.max)
      if (betAmount() !== was) { uiSfx('clic'); bumpRev() }
      renderPre()
      retellPre()
    }

    function setPot(pot) {
      if (!POTS.includes(pot) || pot === S.bet.pot) return
      S.bet.pot = pot
      bumpRev()
      uiSfx('clic')
      renderPre()
      retellPre()
    }

    function toggleQr() {
      // Rien à agrandir tant que la salle n'a pas de code (« Ouverture de la salle… ») ; refermer reste toujours possible.
      if (!S.qrOpen && !S.room) return
      S.qrOpen = !S.qrOpen
      renderJoinMode()
    }

    // Ce que l'écran montre à chaque étape (décision 1, une seule décision par étape, maquettes tv-1 à tv-5) : l'accueil,
    // le grand QR, la couverture et les arrivées ; le mode, ses cartes ; les réglages, leurs tuiles ; les mises, la mise
    // commune et la cagnotte ; pret, le récapitulatif et « Comment jouer ». Le bandeau dit l'étape, le pied les joueurs.
    // L'aperçu du Studio enchaîne les manches sans avant-partie : il garde l'écran d'avant.
    function renderPre() {
      if (!ui.stepHead) return
      // NOTE 2026-11 (l'écran n'attend jamais le serveur) : avant le cadre prêt, le salon se montre comme à l'accueil,
      //   « Suivant » grisé (disabled) : les étapes suivantes ont besoin du meta du noyau (modes, réglages, mises).
      //   data-step vaut déjà accueil, pour le grand QR de la feuille.
      const waiting = !S.meta && S.view === 'lobby' && !source.preview
      const pre = (Boolean(S.meta) || waiting) && S.view === 'lobby' && !source.preview
      // v1.9 (décision 5) : une étape qui ne se joue plus (le dernier qui pouvait miser est parti) cède la place à la
      // suivante ; un « Suivant » du chef qui portait l'ancienne étape est alors ignoré (onPick), comme voulu.
      if (S.meta && pre && !stepWanted(S.step)) S.step = stepFrom(S.step, 1) || 'pret'
      const step = waiting ? 'accueil' : S.step
      const party = S.view === 'party'
      root.dataset.step = pre ? step : ''
      // v1.14 (§23.5) : « Joueurs » à toute étape du salon d'un jeu chargé ; ailleurs, le panneau se ferme.
      ui.playersTool.classList.toggle('hidden', !(pre && S.meta))
      if (S.playersOpen && !(pre && S.meta)) togglePlayers(false)
      placeRoster(pre && step === 'accueil')
      renderSteps(pre, step)
      ui.back.classList.toggle('hidden', !pre || step === 'accueil')
      ui.next.classList.toggle('hidden', !pre || step === 'pret')
      ui.next.disabled = waiting
      // NOTE 2026-12 : « C’est parti » laissait croire que la partie démarrait ; à l'accueil, le bouton nomme l'étape
      //   qui suit (« Suivant : Mode »), une fois les étapes du jeu connues (S.meta).
      // v1.14 (n° 21) : à chaque étape, « Suivant : Réglages » et « ‹ Mode » nomment l'étape où ils mènent.
      const after = S.meta ? stepFrom(step, 1) : null
      const before = S.meta && step !== 'accueil' ? stepFrom(step, -1) : null
      ui.next.textContent = after ? 'Suivant : ' + STEP_LABELS[after] : 'Suivant'
      ui.back.textContent = before ? '‹ ' + STEP_LABELS[before] : 'Retour'
      // v1.14 (§23.3) : équipes qui ne peuvent pas partir, « Suivant » grisé (la raison est sous les colonnes).
      if (step === 'camps' && S.meta && campsOn() && teamPlan().why) ui.next.disabled = true
      // v1.14 (§23.2, n° 15) : Partie rapide, à l'accueil seulement.
      const quick = pre && step === 'accueil' && S.meta ? quickInfo() : null
      ui.quick.classList.toggle('hidden', !quick)
      if (quick) {
        ui.quick.textContent = 'Partie rapide : ' + quick.label
        ui.quick.title = 'Même mode et mêmes réglages que la dernière fois, jusqu’à l’étape ' + STEP_LABELS[quick.to]
      }
      ui.start.classList.toggle('hidden', party || (pre && step !== 'pret'))
      const at = (s) => pre && step === s
      ui.stepHead.classList.toggle('hidden', !pre || step === 'accueil')
      ui.welcome.classList.toggle('hidden', party || (pre && step !== 'accueil'))
      ui.partyHead.classList.toggle('hidden', !party)
      ui.pick.classList.toggle('hidden', !party)
      ui.betBox.classList.toggle('hidden', !at('mises') || !S.meta || !S.meta.bets)
      ui.recap.classList.toggle('hidden', !at('pret'))
      ui.optionsReset.classList.toggle('hidden', !at('reglages') || S.frozen)
      if (waiting) electChef()
      if (!S.meta) {
        for (const box of [ui.variantBox, ui.campsBox, ui.castBox, ui.optionsBox, ui.howto]) box.classList.add('hidden')
        return
      }
      // Visibilité seule : reconstruire les cartes du mode à chaque rendu leur ferait perdre le focus (renderVariants).
      const modes = Boolean(S.baseMeta && S.baseMeta.variants.length >= 2 && S.party)
      ui.variantBox.classList.toggle('hidden', !modes || !at('mode'))
      ui.campsBox.classList.toggle('hidden', !at('camps') || !S.meta.sides)
      if (at('camps') && S.meta.sides) renderCamps()
      ui.castBox.classList.toggle('hidden', !at('persos') || !castOn())
      if (at('persos') && castOn()) renderCast()
      const opts = shownOptions().length > 0 || (S.meta.render !== 'flat' && Object.keys(kernelStyles()).length > 0)
      ui.optionsBox.classList.toggle('hidden', !opts || !at('reglages'))
      ui.howto.classList.toggle('hidden', !at('pret') || !S.meta.howto)
      ui.stepMode.textContent = S.meta.variantLabel || ''
      ui.stepMode.classList.toggle('hidden', !at('reglages') || !S.meta.variantLabel)
      if (!pre) return
      ui.stepTitle.textContent = STEP_TITLES[step] || STEP_LABELS[step]
      ui.stepSub.textContent = stepSub(step)
      if (step === 'mises' && S.meta.bets) renderBet()
      if (step === 'pret') renderRecap()
    }

    const STEP_TITLES = { mode: 'Choisis le mode', camps: 'Chacun pour soi ou équipes ?', reglages: 'Règle la partie', persos: 'Choisissez vos persos', mises: 'Mise commune', pret: 'Prêts ?' }

    // Fanion d'un camp (SPEC §14, B6) : peint par la feuille à la couleur --side de son parent.
    const flagIcon = (cls) => el('span', { class: 'host-flag' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' })

    // v1.14 (§23.3) : deux grandes tuiles, « Chacun pour soi » et « Équipes » (grisée avec sa raison, no) ; en équipes,
    // deux colonnes « Équipe 1 ● » et « Équipe 2 ◆ » à leur couleur, chaque place à la sienne ; un clic sur une place la
    // passe dans l'autre équipe (move), ou, l'autre étant pleine, la marque pour un échange au clic suivant. Redessiné
    // seulement s'il change, pour garder le focus du clavier.
    function renderCamps() {
      const c = campsPre()
      const colors = sideColors()
      const note = S.teamsNote && performance.now() < S.teamsNote.until ? S.teamsNote.text : ''
      const sig = JSON.stringify([c, S.campPick, colors, Boolean(S.mixUndo), note])
      if (sig === ui.campsBox.dataset.sig) return
      ui.campsBox.dataset.sig = sig
      ui.campSizes.textContent = ''
      for (const on of [false, true]) {
        const off = on && !c.teams && Boolean(c.no)
        ui.campSizes.append(el('button', { class: 'host-camps__size' + (c.teams === on ? ' is-on' : ''), type: 'button', role: 'radio',
          'aria-checked': c.teams === on ? 'true' : 'false', disabled: off, 'data-teams': on ? '1' : '0', 'data-tip': 'step:camps', onclick: () => setTeams(on) },
        el('span', 'host-camps__size-label', on ? 'Équipes' : 'Chacun pour soi'), off ? el('span', 'host-camps__size-off', c.no) : null))
      }
      ui.campCols.textContent = ''
      ui.campCols.classList.toggle('hidden', !c.teams)
      for (const b of [ui.campMix, ui.campLock]) b.classList.toggle('hidden', !c.teams)
      ui.campUndo.classList.toggle('hidden', !c.teams || !S.mixUndo)
      ui.campLock.setAttribute('aria-checked', c.locked ? 'true' : 'false')
      ui.campLock.textContent = c.locked ? 'Équipes verrouillées' : 'Chacun choisit son équipe'
      const why = c.teams ? c.why : null
      ui.campNote.textContent = note || why || ''
      ui.campNote.classList.toggle('hidden', !ui.campNote.textContent)
      ui.campNote.classList.toggle('is-warn', Boolean(why) && !note)
      if (!c.teams) return
      const order = campOrder()
      for (const s of [0, 1]) {
        const members = order.map((p, rank) => ({ p, rank })).filter((x) => S.camps.side.get(x.p.key) === s)
        const robots = S.meta.hasBot && c.t ? Math.max(0, c.t - members.length) : 0
        const full = members.length >= c.max
        const col = el('div', { class: 'host-camps__col' + (full ? ' is-full' : ''), 'data-side': String(s) },
          el('h3', 'host-camps__head', el('span', { class: 'host-camps__mark', 'aria-hidden': 'true', text: TEAM_MARKS[s] }),
            el('span', null, 'Équipe ' + (s + 1)), el('span', 'host-camps__count', members.length + ' / ' + c.max)),
          el('ul', 'host-camps__list', members.map(({ p, rank }) => {
            const li = el('li', null, el('button', { class: 'host-camps__seat' + (S.campPick === rank ? ' is-picked' : ''), type: 'button',
              'aria-pressed': S.campPick === rank ? 'true' : 'false', 'data-seat': String(campId(p)), 'data-tip': 'player:' + p.key,
              'aria-label': p.name + ' : passer dans l’Équipe ' + (2 - s), onclick: () => pickSeat(rank) },
            el('span', { class: 'host-camps__dot', 'aria-hidden': 'true' }), el('span', 'host-camps__name', p.name)))
            li.style.setProperty('--player', p.color || '')
            return li
          })),
          robots ? el('p', { class: 'host-camps__fill', 'data-tip': 'fill' }, '+ ' + plural(robots, 'robot d’appoint', 'robots d’appoint')) : null,
          full ? el('p', 'host-camps__full', 'L’Équipe ' + (s + 1) + ' est complète (' + c.max + ' au plus).') : null)
        col.style.setProperty('--side', colors[s])
        ui.campCols.append(col)
      }
    }

    // v1.14 (§23.3) : un clic passe la place dans l'autre équipe (move) ; l'autre pleine, il la marque, et un clic sur
    // une place de l'autre équipe les échange (l'échange par deux clics de la v1.10, gardé à l'écran).
    function pickSeat(rank) {
      const list = campOrder()
      const p = list[rank]
      if (!p) return
      const a = Number.isInteger(S.campPick) ? S.campPick : null
      if (a !== null && a !== rank && list[a] && S.camps.side.get(list[a].key) !== S.camps.side.get(p.key)) {
        S.campPick = null
        swapCamps(a, rank)
        return renderCamps()
      }
      const to = S.camps.side.get(p.key) === 1 ? 0 : 1
      if (a === null && teamCount(to) < teamPlan().max) return moveSeat(rank)
      S.campPick = a === rank ? null : rank
      renderCamps()
    }

    /*
     * NOTE 2026-12 (2.12.1, avenant carrousel §3) : une carte par joueur, ce que son téléphone montre en ce moment (perso
     * regardé, couleur, « Choisi »), comme la sélection d'un jeu de course ; le siège local et le siège clavier choisissent
     * dans leur propre carte. Le composant (cast-cards.js) regroupe les rendus par image : l'appeler souvent ne coûte rien.
     * Sans lui (page d'avant 2.12.1 qui ne le charge pas), l'étape reste vide plutôt que de lever.
     */
    function buildCards() {
      if (!globalThis.CastCards || !ui.castBox) return
      // Écran distant (§23.7.7) : les mêmes cartes, lues de la scène, sans siège de cet écran ni geste.
      // castSrc lit S.meta, que la vue n'a pas : le jeton du SDK tient lieu d'image.
      if (R) { ui.cards = globalThis.CastCards.mount(ui.castBox, { src: () => null, active: () => false,
        token: (hex, label, bot) => token(hex, label, bot, gameTheme() || { colors: { ink: '#ffffff', bg: '#000000' } }) }); return }
      const entryOf = (key) => S.roster.find((p) => p.key === key && !p.left && (p.kind === 'local' || p.kind === 'keys')) || null
      ui.cards = globalThis.CastCards.mount(ui.castBox, {
        src: castSrc,
        token: (hex, label, bot) => token(hex, label, bot, gameTheme() || { colors: { ink: '#ffffff', bg: '#000000' } }),
        active: () => S.view === 'lobby' && S.step === 'persos' && castOn() && !S.round && !source.preview,
        onLook: (key, v) => { if (!entryOf(key)) return; if (v < 0) S.castLook.delete(key); else S.castLook.set(key, v); sceneSoon() },
        // castPick, et non castTake : un siège de cet écran obéit aux mêmes fenêtres qu'un téléphone (§28.7).
        onTake: (key, v) => { const entry = entryOf(key); if (entry) castPick(entry, v) },
        onRename: (key, name) => renameHere(entryOf(key), name),
      })
    }

    // Pseudo d'un siège de cet écran changé dans sa carte (avenant §7.5) ; D2 : un doublon est permis, la place distingue.
    function renameHere(entry, name) {
      if (!entry || !between()) return 'Tu pourras changer de pseudo à la fin de la manche.'
      const clean = keysName(name)
      if (!clean) return 'Écris un pseudo.'
      entry.name = clean
      renderPlayers()
      sceneSoon()
      return true
    }

    // Entrées du salon telles que les cartes les lisent (CARDS.md §1) ; here : choisit sur cet écran ; keys : reçoit les
    // touches du document. Le siège local d'un ordinateur (pointeur fin) les reçoit tant qu'aucun siège clavier n'est là.
    function castPlayers() {
      const keys = hasKeys()
      return S.roster.filter((p) => !p.left).map((p) => ({ key: p.key, name: p.kind === 'local' ? (p.name || 'Sur cet écran') : String(p.name || ''),
        seat: seatNumber(p), kind: p.kind, level: p.level, bench: benched(p), on: p.kind !== 'phone' || p.on !== false,
        here: p.kind === 'local' || p.kind === 'keys', keys: p.kind === 'keys' || (p.kind === 'local' && !keys && fineScreen()) }))
    }

    function renderCast() {
      if (!ui.cards) return
      ui.cards.update(castPlayers(), S.castLook, { colors: castPre().colors, names: castNames(), shapes: S.meta.cast.shapes.map((x) => x.label),
        pick: S.cast, auto: [...S.castAuto] }, gameTheme())
    }

    // §2.4 de l'avenant : pick look, le perso que regarde un téléphone, sans réserve ; ignoré hors de l'étape (ou du
    // podium), d'une entrée partie ou hors bornes (0 à 63 au carrousel des persos, 64 de plus à celui des couleurs).
    function castLookPick(entry, v) {
      if (!castOn() || entry.left || !Number.isInteger(v) || v < -1 || v > 127) return
      if (!(S.phase === 'over' || (S.phase === 'lobby' && castOpenNow() && !S.round))) return
      if (v >= 0 && (v & 7) >= S.meta.cast.shapes.length) return
      const was = S.castLook.has(entry.key) ? S.castLook.get(entry.key) : -1
      if (was === v) return
      if (v < 0) S.castLook.delete(entry.key)
      else S.castLook.set(entry.key, v)
      if (S.view === 'lobby' && S.step === 'persos') renderCast()
      sceneSoon()
    }

    // Scène de l'écran distant (§23.7.6) : paires et survols par clé de scène, à la seule étape Persos.
    function sceneCast() {
      if (!castOn() || S.view !== 'lobby' || S.step !== 'persos' || S.round) return null
      const pick = {}
      const look = {}
      for (const p of S.roster.slice(0, 16)) {
        if (p.left) continue
        if (S.cast.has(p.key)) pick[sceneKey(p)] = S.cast.get(p.key)
        if (S.castLook.has(p.key)) look[sceneKey(p)] = S.castLook.get(p.key)
      }
      return { pick, look }
    }

    function waitWords(entry) {
      return between() ? (S.skip.has(entry.rpid) ? 'Passe la prochaine manche' : 'Attend cette manche, joue la suivante') : 'Joue la prochaine manche'
    }

    // Ce que l'étape demande, et à qui : le chef sur son téléphone, ou l'écran tant qu'aucun téléphone n'est là.
    function stepSub(step) {
      const chef = S.chef === null ? null : byRpid(S.chef)
      // NOTE 2026-12 (audit 2.11.3, 32) : qui tient l'écran (téléphone qui héberge, siège local) n'a pas « Je suis prêt » :
      // c'est lui qui lance. Le chef compte comme prêt (readyPhone) : la phrase le nomme comme celui qui lance.
      if (step === 'pret') {
        return S.solo || hasLocal() ? 'Chacun appuie sur « Je suis prêt » sur sa manette ; toi, lance la partie quand tout le monde est prêt.'
          : chef && !S.screen.solo ? 'Chacun appuie sur « Je suis prêt » sur son téléphone ; ' + chef.name + ' lance la partie.'
            : 'Chacun appuie sur « Je suis prêt » sur son téléphone.'
      }
      // NOTE 2026-12 (perso, §28.7) : personne ne choisit pour un autre, pas même le chef ; l'écran, pour son siège.
      // NOTE 2026-12 (2.12.1, N4) : le siège clavier choisit aussi dans sa carte, la légende des cartes dit ses touches.
      if (step === 'persos') return 'Chacun fait défiler les persos sur son téléphone, valide, puis choisit sa couleur' + (hasLocal() || hasKeys() ? ' ; qui joue sur cet écran choisit dans sa carte.' : '. Jamais deux fois le même perso de la même couleur.')
      // v1.10 (Q1-16) : « Seul cet écran pilote ».
      if (S.screen.solo) return step === 'mises' ? 'Règle la mise ici ; chacun dit sur son téléphone s’il mise.' : 'Seul cet écran règle la partie ; les téléphones suivent.'
      if (step === 'mises') return chef ? chef.name + ' règle la mise, chacun dit sur son téléphone s’il mise.' : 'Règle la mise ici ; chacun dit sur son téléphone s’il mise.'
      if (!chef) return 'Choisis ici ; le premier téléphone arrivé pourra aussi choisir.'
      return chef.name + (step === 'mode' ? ' choisit sur son téléphone, ou ici.' : ' règle sur son téléphone, ou ici.')
    }

    // Liste des joueurs : en grand dans le corps à l'accueil, avec les départs égaux ; en pastilles au pied ailleurs.
    // Déplacée seulement quand l'étape change de côté, pour ne pas faire perdre le focus à chaque rendu.
    function placeRoster(big) {
      const home = big ? ui.rosterSlot : ui.footPlayers
      if (ui.players.parentNode !== home) home.append(ui.players)
      const fairHome = big ? ui.rosterHead : ui.footTools
      if (ui.fair.parentNode !== fairHome) fairHome.prepend(ui.fair)
      ui.players.classList.toggle('host-players--chips', !big)
    }

    /*
     * Bandeau des étapes jouées pour ce jeu et ce mode : faite (coche), en cours, à venir. Redessiné seulement s'il change.
     * v1.14 (§23.2, demande du propriétaire, n° 7, 41, 42) : chaque étape faite, et chaque étape à venir jusqu'à la plus
     * avancée déjà atteinte, est un bouton qui y mène ; sous une étape faite, sa valeur courte (« Le Puits », « Perso »).
     */
    function renderSteps(pre, step) {
      const list = pre && S.meta ? PRE_STEPS.filter(stepWanted) : pre ? ['accueil'] : []
      ui.steps.classList.toggle('hidden', list.length < 2)
      const at = list.indexOf(step)
      const far = Math.max(at, list.indexOf(farStep()))
      ui.stepNum.textContent = list.length > 1 && at >= 0 ? 'Étape ' + (at + 1) + ' sur ' + list.length : ''
      const free = pre && Boolean(S.meta) && S.view === 'lobby' && !S.round && !S.bilan
      const values = list.map((s, i) => (i < at ? stepValue(s) : ''))
      const sig = JSON.stringify([list, step, far, free, values])
      if (ui.steps.dataset.sig === sig) return
      ui.steps.dataset.sig = sig
      ui.steps.textContent = ''
      list.forEach((s, i) => {
        const go = free && i !== at && i <= far
        const kids = [el('span', { class: 'host-steps__num', 'aria-hidden': 'true', text: i < at ? '✓' : String(i + 1) }),
          el('span', 'host-steps__label', STEP_LABELS[s]), values[i] ? el('span', 'host-steps__value', values[i]) : null]
        const inner = go
          ? el('button', { class: 'host-steps__go', type: 'button', 'aria-label': 'Revenir à l’étape ' + STEP_LABELS[s],
            title: 'Revenir à l’étape ' + STEP_LABELS[s], onclick: () => jumpStep(s) }, kids)
          : el('span', { class: 'host-steps__still', 'aria-disabled': i > far ? 'true' : null }, kids)
        ui.steps.append(el('li', { class: 'host-steps__item' + (i < at ? ' is-done' : i === at ? ' is-on' : '') + (go ? ' is-go' : ''),
          // NOTE 2026-12 (perso) : l'explication de l'étape Persos porte la clé persos du §28.11, sans préfixe step:.
          'data-step': s, 'data-tip': i < at ? 'step:done' : s === 'persos' ? 'persos' : 'step:' + s, 'aria-current': i === at ? 'step' : null }, inner))
      })
    }

    // v1.14 (n° 41) : ce qui a été choisi à une étape, en deux ou trois mots, sous son nom dans la barre.
    function stepValue(s) {
      const m = S.meta
      if (!m) return ''
      if (s === 'accueil') return plural(seats(), 'joueur', 'joueurs')
      if (s === 'mode') return String(m.variantLabel || '').slice(0, VARIANT_LABEL_MAX)
      if (s === 'camps') return campsOn() ? 'Équipes' : 'Chacun pour soi'
      if (s === 'reglages') {
        if (m.presets && !S.frozen) { const p = m.presets.find((q) => q.id === presetNow()); return p ? p.label : 'Perso' }
        return shownOptions().some(([key, o]) => S.options[key] !== optDefault(o)) ? 'Modifiés' : 'D’origine'
      }
      if (s === 'mises') return bettors().length ? betAmount() + ' or' : 'Sans mise'
      if (s === 'persos') { const c = castCount(); return c.done >= c.all ? 'Tous choisis' : c.done + ' sur ' + c.all + ' choisis' }
      return ''
    }

    // Étape des mises : la mise commune, son plafond, ce que fait la cagnotte et qui la gagne (bets.shares) ; la réponse
    // de chaque place est sur sa pastille du pied (betWord).
    function renderBet() {
      const cap = betCap()
      const amount = betAmount()
      const count = bettors().length
      ui.betAmount.textContent = amount + ' or'
      ui.betCap.textContent = count ? 'Plafond : ' + cap + ' or, l’or du plus pauvre de ceux qui misent'
        : 'Personne ne mise pour l’instant : chacun dit sur son téléphone s’il suit.'
      for (const b of ui.betSteps.children) b.disabled = !count
      ui.betPot.textContent = 'Cagnotte : ' + amount * count + ' or'
      ui.betWho.textContent = count ? plural(count, 'joueur mise', 'joueurs misent') + ' ' + amount + ' or' + (count > 1 ? ' chacun' : '') : ''
      ui.betGains.textContent = gainsText(amount, count)
      // v1.10 (§20.7) : en camps, pas de partage à choisir : le camp gagnant se partage la cagnotte (X3).
      const camps = Boolean(campSize())
      ui.potBtns.classList.toggle('hidden', camps)
      if (camps && count) ui.betGains.textContent = SDK_TIPS['pot:camps']
      for (const b of ui.potBtns.children) {
        const on = b.dataset.pot === S.bet.pot
        b.setAttribute('aria-checked', on ? 'true' : 'false')
        b.classList.toggle('is-on', on)
      }
    }

    // « Le 1er reçoit 30 or, le 2e 15 or, le 3e 5 or. » d'après la table du jeu ; sans table, la règle en mots seulement.
    function gainsText(amount, count) {
      if (count < 1 || amount < 1) return ''
      if (S.bet.pot === 'gagnant' || count === 1) return 'Le 1er reçoit ' + amount * count + ' or.'
      const gains = potGains(S.meta.bets.shares, amount, count)
      if (!gains) return 'Le 1er prend le plus, les suivants un peu.'
      const paid = gains.filter((g) => g > 0).length
      let text = 'Le 1er reçoit ' + gains[0] + ' or'
      for (let i = 1; i < paid; i++) text += ', le ' + rankText(i + 1) + ' ' + gains[i] + ' or'
      if (paid < count) text += paid === count - 1 ? ', le ' + rankText(count) + ' ne reçoit rien' : ', les suivants rien'
      return text + '.'
    }

    // Réponse d'une place à la mise, en un ou deux mots pour sa pastille (étape des mises seulement).
    function betWord(entry) {
      if (entry.kind !== 'phone') return 'Pas de mise'
      if (!S.saves.has(entry.rpid)) return 'Invité'
      if (sameAccount(entry.rpid)) return 'Même compte'
      const said = S.follow.get(entry.rpid)
      if (said === false) return 'Passe'
      if (profileOf(S.saves.get(entry.rpid)).gold < betAmount()) return 'Pas assez d’or'
      return said === true ? 'Suit' : 'Suivra'
    }

    // Étape Prêts ? (maquette tv-5) : le mode et son image, les réglages changés, la mise ; « Comment jouer » à côté.
    function renderRecap() {
      const m = S.meta
      ui.recap.textContent = ''
      const art = picture(artOf('mode:' + (m.variant || '')) || artOf('cover') || shotOf(1), 'host-recap__img', 640, 360)
      const lines = []
      for (const [key, o] of shownOptions()) {
        const v = S.options[key]
        if (v === optDefault(o)) continue
        // NOTE 2026-12 (2.12.1, J12) : une case cochée dit son mot (labels.true/false) comme sa tuile, plus « : non » seul.
        const named = o.type === 'toggle' && Object.hasOwn(optInfo(o, turnWords()).labels, String(v))
        const text = o.type === 'toggle' && !named ? (v ? o.label : o.label + ' : non') : o.label + ' : ' + optionWords(o, v)
        lines.push(el('li', 'host-recap__line', optionIcon(key, v), el('span', null, text)))
      }
      if (!lines.length) lines.push(el('li', 'host-recap__line host-recap__line--plain', el('span', null, 'Réglages du jeu, sans changement')))
      // v1.10 (§20.7) : en camps, la taille et les deux fanions, en tête du résumé.
      const t = campSize()
      if (t) {
        const colors = sideColors()
        const flags = el('span', 'host-recap__flags', [0, 1].map((s) => { const f = flagIcon(); f.style.setProperty('--side', colors[s]); return f }))
        lines.unshift(el('li', 'host-recap__line host-recap__line--camps', flags, el('span', null, 'En équipes : ' + t + ' contre ' + t)))
      }
      if (m.bets && bettors().length) {
        lines.push(el('li', 'host-recap__line host-recap__line--bet', el('span', { class: 'host-recap__coin', 'aria-hidden': 'true' }),
          el('span', null, 'Mise de ' + betAmount() + ' or, ' + (t ? 'à l’équipe gagnante' : S.bet.pot === 'gagnant' ? 'au gagnant' : 'par rangs'))))
      }
      // Backlog n° 48 : une étape des mises sautée dit pourquoi.
      if (m.bets && !isCrowd() && !stepWanted('mises')) {
        lines.push(el('li', 'host-recap__line host-recap__line--plain', el('span', null, 'Pas de mises cette fois : personne n’a encore d’or dans ce jeu.')))
      }
      // v1.14 (n° 10) : au-delà de cinq lignes, « et 3 autres » ; chaque ligne ramène à l'étape qui la règle (§23.2).
      const kept = lines.slice(0, 5)
      if (lines.length > 5) kept.push(el('li', 'host-recap__line host-recap__line--more', el('span', null, 'et ' + plural(lines.length - 5, 'autre réglage', 'autres réglages'))))
      for (const li of kept) {
        const to = li.classList.contains('host-recap__line--camps') ? 'camps' : li.classList.contains('host-recap__line--bet') ? 'mises' : 'reglages'
        if (!stepWanted(to)) continue
        li.classList.add('is-go')
        li.append(el('button', { class: 'host-recap__go', type: 'button', text: 'Changer', 'aria-label': 'Changer : revenir à l’étape ' + STEP_LABELS[to],
          onclick: () => jumpStep(to) }))
      }
      ui.recap.append(art ? el('div', { class: 'host-recap__art', 'aria-hidden': 'true' }, art) : null,
        el('h2', 'host-recap__title', m.variantLabel || m.title),
        el('ul', 'host-recap__lines', kept))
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
      // v1.10 (§20.7) : camp de la place, seulement en camps (begin d'avant pour chacun pour soi).
      const side = sideOf(entry)
      if (side === 0 || side === 1) out.side = side
      // NOTE 2026-12 (perso, §28.2) : rang du perso (shape), seulement pour un jeu à cast (begin d'avant sinon).
      const pair = castPair(entry)
      if (pair >= 0) out.shape = pair & 7
      return out
    }

    function startRound() {
      // NOTE 2026-12 : la soirée se ferme (cérémonie) ; aucun chemin ne doit y glisser une manche.
      if (S.ceremony) return
      if (S.round || S.frameState !== 'ready' || !S.meta) return renderStart()
      // v1.14 (§23.3) : des équipes que rien ne peut équilibrer ne partent pas (« Lancer la partie » grisé, why dit).
      if (campsOn() && between() && teamPlan().why) return S.view === 'game' ? showLobby() : renderStart()
      // §17.9 : robots d'appoint retirés puis recomptés avant le contrôle de l'effectif ; v1.10 : en camps, chacun va au
      // camp le moins nombreux (cleanCamps), d'où t places par camp. NOTE 2026-12 : la valeur de l'option à fair est
      // revérifiée d'abord (un préréglage ou un arrivant a pu la rendre injuste), puisqu'elle règle le plan d'appoint.
      checkFairValue()
      fillBots()
      cleanCamps()
      // NOTE 2026-11 : un départ refusé ne laisse jamais l'écran sans vue. Appelé depuis le podium (« Rejouer »,
      // aperçu), la vue du jeu restait sans manche, sans podium ni bouton : retour au salon.
      if (seats() < S.meta.players.min) return S.view === 'game' ? showLobby() : renderPlayers()
      // NOTE 2026-12 (perso, §28.8) : qui n'a pas de perso (et chaque robot) en reçoit un, couleur libre d'abord.
      castFill()
      S.castLook.clear()
      // Le banc a pu tourner depuis le dernier calcul : chaque joueur de la manche a sa couleur à lui (B5).
      assignColors()
      const players = roundPlayers()
      const seed = Math.floor(Math.random() * 0x7fffffff)
      S.round = { players, seed, phase: 'begin', timeLeft: S.meta.duration, scores: [], out: [], pushed: [], pushedAt: 0, pausedMs: 0 }
      // v1.13 (§22.4) : le vœu « Passer mon tour » tombe au départ ; qui a vraiment cédé sa place compte la partie comme
      // jouée, pour ne repasser devant personne ensuite.
      for (const pid of S.skip) if (S.bench.includes(pid)) S.played.set(pid, (S.played.get(pid) || 0) + 1)
      S.skip.clear()
      // v1.9 (podium propre au jeu) : or et grade de chaque place connectée avant la mise, pour dire au podium ce que la
      // manche a rapporté ou coûté (podiumGold) ; relevé avant debitStakes, qui retire déjà la mise.
      S.round.before = new Map(players.filter((p) => p.entry && p.entry.kind === 'phone' && S.saves.has(p.entry.rpid))
        .map((p) => [p.entry, profileOf(S.saves.get(p.entry.rpid))]))
      S.paused = false
      // L'aperçu enchaîne les manches sans salon : fermer la salle pendant le jeu empêcherait tout téléphone d'y entrer.
      setLocked(!source.preview)
      const colors = roundColors()
      // NOTE 2026-12 (perso, §28.10) : data.cast dès le décompte, pour un téléphone rechargé et pour le banc.
      setPhase('countdown', Object.assign({ seconds: source.preview ? 0 : COUNTDOWN_FROM }, colors ? { colors } : null, castOn() ? { cast: castPre() } : null))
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
      // v1.10 (§20.7) : begin porte sides: t et players[i].side (kernelPlayer) ; la cagnotte va au camp gagnant. Les
      // téléphones de la manche apprennent leur camp par la phase playing (S.round.sides).
      if (campSize() && S.round.cfg.players.every((p) => p.side === 0 || p.side === 1)) {
        S.round.cfg.sides = campSize()
        if (S.meta.bets) S.round.cfg.pot = 'camps'
        S.round.sides = {}
        players.forEach((p, i) => { if (p.entry && p.entry.kind === 'phone') S.round.sides[p.entry.rpid] = S.round.cfg.players[i].side })
      } else S.round.cfg.players.forEach((p) => { delete p.side })
      renderTeamBar()
      // v1.10 (§21.2, Q1-15) : [cran, masque] de chaque place, dans cfg (état et miroir) pour un jeu qui déclare aids.
      if (S.meta.aids) S.round.cfg.aids = players.map((p) => aidOf(p.entry))
      debitStakes(S.round)
      addLookToCfg(S.round.cfg)
      // v1.8 (§18.6) : fichiers du jeu en ArrayBuffer dans le seul begin, jamais dans cfg, que la synchronisation du
      // miroir envoie par le relais ; un jeu sans fichiers reçoit le begin d'avant.
      const sounds = frameSounds()
      // NOTE 2026-12 (v1.11, PROTOCOL §22.1) : replay hors de cfg, que le miroir reçoit par le relais et complète
      // lui-même ; demandé seulement quand l'étape bilan peut venir, l'anneau coûte une copie tous les 60 pas.
      const ring = replayRing() ? { replay: true } : null
      // v1.10 (§21.2) : réglages de l'écran dans le seul begin, hors de S.round.cfg que le miroir rejoue à l'identique.
      post('begin', Object.assign({}, S.round.cfg, { muted: S.muted }, ring, screenCfg(), sounds ? { sounds } : null))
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
      // NOTE 2026-12 (§20.8) : un téléphone parti pendant begin ou le décompte n'avait pas de remplaçant (askSub refuse
      // hors playing) et sa place restait inerte tout le match ; il est demandé maintenant.
      for (const p of r.players) if (p.entry && p.entry.left) askSub(p.entry, p.entry.subOwner || null)
      mountLocalPad(r)
      // v1.10 (Q1-17) : pause demandée pendant le chargement, joueurs de la coop coupés avant le départ.
      checkWaits(r)
      // NOTE 2026-12 (tests-parcours, n°5) : une pause demandée pendant le décompte vient d'être posée ; « Partez ! » et
      // son son la recouvraient. La reprise a son propre décompte.
      if (!source.preview && !S.paused) {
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

    function onTell(pid, text, rawArt) {
      const p = roundPlayer(pid)
      if (!p || !p.entry || p.entry.kind === 'bot') return
      const t = cleanTell(text)
      if (!t || !allowed(p, 'tell')) return
      const art = cleanTellArt(rawArt)
      // Sans image, le message reste à l'octet celui d'avant la v1.15 (manettes et relais d'avant).
      if (p.entry.kind === 'phone') toPhone(p.entry, art ? { k: 'tell', text: t, art } : { k: 'tell', text: t }, true)
      else showTell(p.entry, t, art)
    }

    /*
     * v1.10 (Q1-12, PROTOCOL §21.4) : a.cause du jeu, gardée par le téléphone de l'éliminé jusqu'à la manche suivante.
     * L'auteur part sous son pseudo (le téléphone ne connaît pas les pids des autres) et sa couleur de place ; la bande
     * de la télé est dessinée par le noyau. Le siège local voit déjà la bande : rien de plus pour lui.
     */
    function onCause(pid, text, by) {
      const p = roundPlayer(pid)
      if (!p || !p.entry || p.entry.kind !== 'phone' || !allowed(p, 'cause')) return
      const KC = globalThis.ArcadianKernel && globalThis.ArcadianKernel.CAUSE
      const max = KC && Number.isInteger(KC.MAX) ? KC.MAX : 24
      const t = cleanTell(text).slice(0, max).trim()
      if (!t) return
      const m = { k: 'cause', text: t }
      const a = by === pid ? p : roundPlayer(by)
      if (a && a.entry) {
        m.by = String(a.entry.name || '').slice(0, 12)
        if (/^#[0-9a-f]{6}$/i.test(a.entry.color || '')) m.color = a.entry.color.toLowerCase()
      }
      toPhone(p.entry, m, true)
    }

    // Le siège local n'a pas de manette à part : son message s'affiche dans un coin de cet écran, qui est son téléphone.
    function showTell(entry, text, art) {
      const name = el('strong', null, entry.name)
      name.style.color = styled(entry.color)
      // v1.15 (§27.3) : le siège local voit l'image nommée par le jeu, comme le téléphone ; une clé inconnue ne montre rien.
      const node = el('div', 'host-tell', art && artOf(art) ? picture(artOf(art), 'host-tell__art', 100, 100) : null, name, ' ' + text)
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
      if (p.entry.kind === 'local' || p.entry.kind === 'keys') return showLocalAsk(p, ask)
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
      if (p.entry && (p.entry.kind === 'local' || p.entry.kind === 'keys')) return hideLocalAsk()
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
      updateKeys()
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

    /* ---------- Clavier : seconde manette d'un ordinateur qui affiche le jeu (PROTOCOL §29) ---------- */

    /*
     * NOTE 2026-12 (clavier, demande du propriétaire du 2026-12-15) : le téléphone reste la manette ; un ordinateur qui
     *   affiche déjà le jeu sert de seconde manette. Deux cas : le siège clavier de cet écran hôte (un joueur sans
     *   téléphone, un seul : rollover des claviers, mains qui se gênent) et, en mode regard, le clavier de l'écran
     *   distant, qui pilote la place de son passe. Touches, zones et légendes viennent du noyau seul (KEYBOARD, keyZone,
     *   keyInput, keyLegend) : un noyau d'avant la v1.15 ne les a pas, et le clavier se tait alors entièrement.
     * KB : down, code tenu → zone (le relâché se lit par le code de l'appui, même si Maj a changé la lettre) ; held,
     *   zones tenues dans l'ordre des appuis ; sent, dernière entrée partie ; lost, focus perdu ; on, garde de la manche
     *   au dernier passage ; paused, pause au dernier passage ; hintUntil, fin du rappel ; rep, répétition de l'écran
     *   distant ; n, numéro de son dernier key ; mix, round, seq : fusion des sources par place (§29.5) ; ask, place dont
     *   on change le pseudo (null : une nouvelle) ; kept, pseudo d'une soirée reprise en attente du jeu ; ro, roH : mesure de
     *   la carte « Comment jouer » (fitHowtoKb).
     */
    const KB = { down: new Map(), held: [], sent: null, lost: false, on: false, paused: false, hintUntil: 0, hintTimer: 0, rep: 0, n: 0,
      mix: new Map(), round: null, seq: 0, ask: null, kept: '', ro: null, roH: 0 }
    const KEYS_NAME = 'CLAVIER'
    const KB_HINT_RESUME_MS = 3000
    const kbK = () => {
      const k = globalThis.ArcadianKernel
      return k && k.KEYBOARD && typeof globalThis.ArcadianKernel.keyZone === 'function' && typeof globalThis.ArcadianKernel.keyInput === 'function'
        && typeof globalThis.ArcadianKernel.keyLegend === 'function' ? k : null
    }
    const hasKeys = () => S.roster.some((p) => p.kind === 'keys')
    const keysEntry = () => S.roster.find((p) => p.kind === 'keys') || null
    const keysPlayer = (r) => (r ? r.players.find((p) => p.entry && p.entry.kind === 'keys') || null : null)
    // Un écran d'ordinateur : un pointeur fin quelque part (souris, pavé tactile), jamais le téléphone qui héberge.
    const fineScreen = () => !S.solo && Boolean(window.matchMedia && window.matchMedia('(any-pointer: fine)').matches)
    const sameInput = (a, b) => Boolean(a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2])

    // « + Joueur au clavier » : null, rien à offrir ici (bouton caché) ; '' : offert ; sinon la raison du grisé.
    function keysOffer() {
      if (R || !kbK() || !fineScreen() || isCrowd() || S.view === 'party' || !S.meta || hasKeys()) return null
      if (S.meta.phoneScreen) return 'Ce jeu montre des secrets sur le téléphone : on y joue avec un téléphone.'
      // NOTE 2026-12 (2.12.1, D4, SPEC R10) : une réponse à a.ask se taperait sur l'écran commun, à la vue de tous.
      if (typingHint()) return 'Ce jeu fait écrire chacun à l’abri des regards : on y joue avec un téléphone.'
      if (!between()) return 'Tu pourras t’ajouter à la fin de la manche.'
      if (seats() >= S.meta.players.max && !S.roster.some((p) => p.kind === 'bot')) return 'La salle est pleine.'
      return ''
    }

    // Même forme que le pseudo d'une manette (readName du relais) : espaces resserrés, majuscules, 12 caractères au plus.
    const keysName = (raw) => Array.from(String(raw || '').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ').trim().toUpperCase()).slice(0, NAME_CHARS).join('').trim()

    function openKeysAsk(entry) {
      if (R || !ui.keysAsk || !between() || (!entry && keysOffer() !== '')) return
      KB.ask = entry || null
      ui.keysAskTitle.textContent = entry ? 'Changer le pseudo' : 'Joueur au clavier'
      ui.keysAskOk.textContent = entry ? 'Changer' : 'Ajouter'
      ui.keysInput.value = entry ? entry.name : KEYS_NAME
      ui.keysNote.textContent = ''
      ui.keysAskRows.textContent = ''
      ui.keysAskRows.append(...keyRows(kbControls(), S.meta && S.meta.howto && S.meta.howto.pad), pauseKeyRow('Pause et aide'))
      ui.keysAsk.classList.remove('hidden')
      ui.keysInput.focus({ preventScroll: true })
      ui.keysInput.select()
    }

    // quiet : fermée par un changement de vue, le focus ne revient pas sur « + Joueur au clavier », caché avec le salon.
    function closeKeysAsk(quiet) {
      if (!ui.keysAsk || ui.keysAsk.classList.contains('hidden')) return
      const back = KB.ask || quiet ? null : ui.addKeys
      KB.ask = null
      ui.keysAsk.classList.add('hidden')
      if (document.activeElement === ui.keysInput) ui.keysInput.blur()
      if (back && !back.disabled && !back.classList.contains('hidden')) back.focus({ preventScroll: true })
    }

    function submitKeysAsk() {
      const name = keysName(ui.keysInput.value)
      if (!name) { ui.keysNote.textContent = 'Écris un pseudo.'; return ui.keysInput.focus() }
      const self = KB.ask
      // NOTE 2026-12 (2.12.1, D2) : un pseudo en double est permis, comme au téléphone ; le numéro de place distingue.
      if (S.roster.some((p) => p !== self && !p.left && String(p.name || '').toUpperCase() === name)) {
        toast('Un autre joueur s’appelle déjà ' + name + ' : le numéro de place vous distingue.')
      }
      if (self) {
        if (!between() || !S.roster.includes(self)) return closeKeysAsk()
        self.name = name
        closeKeysAsk()
        renderPlayers()
        return sceneSoon()
      }
      closeKeysAsk()
      addKeysSeat(name)
    }

    // §29.3 : une place comme un téléphone qui arrive (fin de liste) ; dans une soirée, une place de téléphone en moins.
    function addKeysSeat(name) {
      if (hasKeys() || keysOffer() !== '') return false
      S.roster.push({ key: 'k', kind: 'keys', name, on: true, fresh: true })
      if (S.meta) {
        S.sentGame = relayGame()
        trimBots(name)
        pushGame()
      }
      assignColors()
      renderPlayers()
      keepSoiree()
      toast(name + ' joue au clavier de cet écran.')
      return true
    }

    // Disposition lue : celle du jeu chargé sur l'hôte ; sur l'écran distant, celle du game de la salle (relais).
    function kbControls() {
      const k = kbK()
      const ctl = R ? R.ctl : S.meta && S.meta.controls
      return k && typeof ctl === 'string' && (!k.KEYBOARD_ZONES || Object.hasOwn(k.KEYBOARD_ZONES, ctl)) ? ctl : null
    }

    // §29.2 : touches de la table empêchées seulement pendant une manche où ce clavier joue (décompte compris).
    function kbGuard() {
      if (!kbControls()) return false
      if (R) return Boolean(R.keys && !R.done && (S.phase === 'countdown' || S.phase === 'playing'))
      const r = S.round
      return Boolean(keysPlayer(r) && (r.phase === 'countdown' || r.phase === 'playing'))
    }

    // Entrée lue : sur l'hôte, aux conditions du pavé du siège local (updateLocalPad) ; sur l'écran distant, comme une
    // manette (le relais ne la passe que pour une place en jeu, hors banc et hors foule).
    function kbLive() {
      if (!kbGuard() || KB.lost) return false
      if (R) return true
      const r = S.round
      const p = keysPlayer(r)
      if (!p || r.phase !== 'playing' || S.paused || S.localAsk) return false
      return !TURN_MODES.includes(S.meta.mode) || Boolean(r.turn && (r.turn.id === p.id || r.turn.id === 'all'))
    }

    // Une touche tenue est un état, jamais une suite d'appuis : la répétition automatique ne fait rien (équité : aucune
    // cadence de plus qu'au téléphone). Les modificateurs, la saisie et les touches hors table ne sont jamais touchés.
    function onPlayKey(e) {
      const k = kbK()
      if (!k || S.destroyed) return
      if (e.type === 'keyup') {
        const zone = KB.down.get(e.code)
        if (zone === undefined) return
        KB.down.delete(e.code)
        if (![...KB.down.values()].includes(zone)) KB.held = KB.held.filter((z) => z !== zone)
        return kbSend()
      }
      if (e.ctrlKey || e.altKey || e.metaKey || (typeof e.getModifierState === 'function' && e.getModifierState('AltGraph'))) return
      if (e.isComposing || ['Process', 'Dead', 'Unidentified'].includes(e.key) || typing(e.target)) return
      const ctl = kbControls()
      if (!ctl || !kbGuard()) return
      const zone = k.keyZone(ctl, e.code, typeof e.key === 'string' ? e.key.toLowerCase() : '')
      if (!zone || zone === 'pause') return
      e.preventDefault()
      if (KB.lost) { KB.lost = false; renderKeysHint(); renderRegardKeys() }
      if (e.repeat || KB.down.has(e.code) || !kbLive()) return
      KB.down.set(e.code, zone)
      KB.held = KB.held.filter((z) => z !== zone).concat(zone)
      kbSend()
    }

    function kbSend() {
      const k = kbK()
      const ctl = kbControls()
      const s = k && ctl ? k.keyInput(ctl, KB.held) : [0, 0, 0]
      if (sameInput(s, KB.sent)) return
      KB.sent = s
      if (R) return regardKey(s)
      const p = keysPlayer(S.round)
      if (p) mixInput(p.id, 'keys', s)
    }

    // Tout relâché d'un coup, une seule entrée neutre (comme setEnabled(false) du pavé tactile).
    function kbRelease() {
      KB.down.clear()
      KB.held = []
      if (KB.sent && (KB.sent[0] || KB.sent[1] || KB.sent[2])) kbSend()
    }

    // blur, fenêtre cachée, page quittée : rien ne reste enfoncé ; focus revenu : le rappel cesse de dire « en pause ».
    function kbLost(lost) {
      if (lost) kbRelease()
      KB.lost = Boolean(lost) && kbGuard()
      renderKeysHint()
      renderRegardKeys()
    }

    /*
     * Appelé à chaque changement de phase, de pause, de tour ou de saisie (setPhase, updateLocalPad, regardRender). Au
     *   départ d'une manche jouée au clavier, le focus revient au document (un bouton gardé le volerait à Espace et
     *   Entrée) et le rappel s'affiche HINT_MS ; à chaque retour de pause, 3 s.
     */
    function updateKeys() {
      if (!kbLive()) kbRelease()
      const on = kbGuard()
      const now = Date.now()
      const hint = kbK() ? kbK().KEYBOARD.HINT_MS || 8000 : 0
      if (on && !KB.on) {
        KB.hintUntil = now + hint
        const a = document.activeElement
        if (a && a !== document.body && !typing(a) && !(ui.pause && ui.pause.contains(a))) a.blur()
      }
      if (on && KB.paused && !S.paused) KB.hintUntil = Math.max(KB.hintUntil, now + KB_HINT_RESUME_MS)
      if (!on) KB.lost = false
      KB.on = on
      KB.paused = Boolean(S.paused)
      root.dataset.kb = on ? 'on' : 'off'
      if (R && R.mirror) R.mirror.setAttribute('tabindex', '-1')
      // La barre des touches suit la phase (salon, manche, pause) : updateTools ne passe pas au départ de la manche.
      renderKeybar()
      renderKeysHint()
      renderRegardKeys()
    }

    /*
     * §29.5 : une entrée par source et par place de la manche (phone : relais et lien direct après le filtre des numéros ;
     *   keys : siège clavier ; s<sid> : chaque écran distant de la place). Boutons en OU : un bouton tenu des deux côtés
     *   reste un seul appui, un relâché d'un côté ne relâche pas l'autre. Direction prise en bloc (x et y ensemble) à la
     *   source non neutre qui a changé la sienne en dernier. Une place à une seule source poste l'entrée telle quelle,
     *   comme avant : une partie sans clavier ne change pas d'un octet.
     */
    function mixInput(id, src, s) {
      if (KB.round !== S.round) { KB.mix.clear(); KB.round = S.round }
      let m = KB.mix.get(id)
      if (!m) KB.mix.set(id, (m = { srcs: new Map(), out: null }))
      const prev = m.srcs.get(src)
      const moved = !prev || prev.s[0] !== s[0] || prev.s[1] !== s[1]
      m.srcs.set(src, { s, t: moved ? ++KB.seq : prev.t })
      let out = s
      if (m.srcs.size > 1) {
        // La règle de fusion est celle du noyau (keyMerge), la même pour tout hôte ; sans elle, pas de clavier non plus.
        const k = kbK()
        out = k && typeof k.keyMerge === 'function' ? k.keyMerge([...m.srcs.values()]) : s
        if (sameInput(out, m.out)) return
      }
      m.out = out
      post('input', { pid: id, s: out })
    }

    // Relais perdu : téléphone et écrans distants de la place se taisent ; un siège clavier, lui, est sur cet écran.
    function mixNeutral(id) {
      const m = KB.round === S.round ? KB.mix.get(id) : null
      if (!m) return post('input', { pid: id, s: [0, 0, 0] })
      for (const src of [...m.srcs.keys()]) if (src !== 'keys') mixInput(id, src, [0, 0, 0])
    }

    // §29.4 : kin du relais. Le pid vient du passe de l'écran, et l'hôte ne l'accepte que pour un sid qu'un scr lui a
    // annoncé lié à cette place ; entrée revérifiée comme celle d'une manette.
    function onKeyIn(msg) {
      if (!far.feat || !far.keys || !isSid(msg.sid) || far.sids.get(msg.sid) !== msg.pid) return
      const s = msg.s
      if (!Array.isArray(s) || s.length !== 3 || !s.every(Number.isInteger) || Math.abs(s[0]) > AXIS_MAX || Math.abs(s[1]) > AXIS_MAX
        || s[2] < 0 || s[2] > 15) return
      const entry = byRpid(msg.pid)
      const id = entry ? roundId(entry) : -1
      if (id >= 0 && !isCrowd()) mixInput(id, 's' + msg.sid, s)
    }

    // Écran fermé (scr on: false) : sa source repasse au neutre, l'entrée du téléphone de la place reste ce qu'elle est.
    function farKeyDrop(sid) {
      const pid = far.sids.get(sid)
      const entry = Number.isInteger(pid) ? byRpid(pid) : null
      const id = entry ? roundId(entry) : -1
      const m = id >= 0 && KB.round === S.round ? KB.mix.get(id) : null
      if (!m || !m.srcs.has('s' + sid)) return
      mixInput(id, 's' + sid, [0, 0, 0])
      m.srcs.delete('s' + sid)
    }

    // Écran distant : key à chaque changement, puis toutes les REPEAT_MS tant que l'entrée n'est pas neutre (le balai du
    // relais remet la place au neutre après 1,5 s de silence : un écran gelé ne pilote pas le joueur).
    function regardKey(s) {
      cancel(KB.rep)
      KB.rep = 0
      if (!R || !R.keys || R.done) return
      KB.n = KB.n >= 2147483647 ? 1 : KB.n + 1
      send({ t: 'key', s, n: KB.n })
      const k = kbK()
      if ((s[0] || s[1] || s[2]) && k) KB.rep = later(() => { if (KB.sent === s) regardKey(s) }, k.KEYBOARD.REPEAT_MS || 250)
    }

    /*
     * §29.7 : une touche est une pastille <kbd class="arc-key"> (texte de KEYBOARD.CAPS ou la lettre en capitale, nom lu
     *   par KEYBOARD.NAMES), « ou » s'écrit en mots, le libellé du jeu (howto.pad, par keyLegend) suit en clair. Pour un
     *   bouton, chaque touche est une autre façon de l'appuyer ; pour la direction, chaque groupe (flèches, Z Q S D).
     */
    function keyCap(code, label) {
      const k = kbK()
      const T = k ? k.KEYBOARD : { CAPS: {}, NAMES: {} }
      const text = label || (T.CAPS && T.CAPS[code]) || String(code).toUpperCase()
      const name = (T.NAMES && T.NAMES[code]) || (String(code).length === 1 ? 'touche ' + String(code).toUpperCase() : text)
      return el('kbd', { class: 'arc-key', 'aria-label': name, text })
    }

    function keyRow(zone, keys, alt, text) {
      const button = !['dir', 'up', 'down', 'left', 'right', 'move', 'dpad', 'stick', 'lr'].includes(zone)
      const groups = button ? keys.concat(alt || []).map((c) => [c]) : [keys].concat(alt && alt.length ? [alt] : [])
      const caps = []
      groups.forEach((g, i) => {
        if (i) caps.push(el('span', 'host-keyrow__or', 'ou'))
        caps.push(el('span', 'host-keyrow__group', g.map((c) => keyCap(c))))
      })
      return el('li', { class: 'host-keyrow', 'data-zone': zone }, el('span', 'host-keyrow__keys', caps), el('span', 'host-keyrow__text', text))
    }

    // Lignes de keyLegend pour une disposition et ses légendes ; [] sans noyau v1.15 ou disposition inconnue.
    function keyRows(ctl, pad) {
      const k = kbK()
      let rows = []
      try { rows = k && ctl ? k.keyLegend(ctl, pad || {}) : [] } catch { rows = [] }
      return (Array.isArray(rows) ? rows : []).filter((r) => r && Array.isArray(r.keys))
        .map((r) => keyRow(String(r.zone), r.keys, Array.isArray(r.alt) ? r.alt : null, String(r.text || '')))
    }

    // NOTE 2026-12 (2.12.1, D3) : « Échap ou P », touches tirées de KEYBOARD.pause du noyau (une seule table, §29.1).
    const pauseKeyRow = (text) => {
      const k = kbK()
      const row = k && k.KEYBOARD && k.KEYBOARD.pause
      return keyRow('pause', row ? row.codes.slice() : ['Escape'], row ? row.keys.slice() : null, text)
    }

    // Éléments du clavier, posés une fois après buildShell, sans toucher l'ordre des blocs existants (fusion à trois voies).
    function buildKeys() {
      // Le rappel de la manche sert aussi à l'écran distant (§29.7) ; le reste n'existe que sur l'hôte. Un téléphone qui
      // héberge (S.solo) n'a jamais de clavier : rien n'y est posé, pas même caché (test-e2e, « aucun texte »).
      if (S.solo) return
      ui.keysHint = el('div', { class: 'host-keys-hint hidden', role: 'status', 'aria-live': 'polite' })
      ui.stage.append(ui.keysHint)
      if (R) return
      ui.addKeys = button('+ Joueur au clavier', 'btn--sm host-addkeys hidden', () => openKeysAsk())
      ui.addBot.after(ui.addKeys)
      ui.keysAskTitle = el('h2', { class: 'host-keys-ask__title', id: 'host-keys-ask-title' })
      ui.keysInput = el('input', { class: 'input host-keys-ask__input', type: 'text', maxlength: String(NAME_CHARS * 2), autocomplete: 'off',
        autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Ton pseudo', enterkeyhint: 'done' })
      ui.keysNote = el('p', { class: 'host-keys-ask__note', role: 'status', 'aria-live': 'polite' })
      ui.keysAskOk = el('button', { class: 'btn btn--primary', type: 'submit', text: 'Ajouter' })
      ui.keysAsk = el('form', { class: 'host-keys-ask hidden', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'host-keys-ask-title',
        autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); submitKeysAsk() },
        onkeydown: (e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); closeKeysAsk() } } },
      el('div', 'host-keys-ask__box card', ui.keysAskTitle,
        el('label', 'host-keys-ask__label', el('span', null, 'Ton pseudo'), ui.keysInput),
        ui.keysNote,
        el('p', 'host-keys-ask__hint', 'Aucun téléphone n’est nécessaire. Les touches de ce jeu :'),
        ui.keysAskRows = el('ul', 'host-keyrows host-keys-ask__rows'),
        el('div', 'host-keys-ask__actions', button('Annuler', 'btn--lg', () => closeKeysAsk()), ui.keysAskOk)))
      ui.canvas.append(ui.keysAsk)
      ui.howtoKb = el('div', 'host-howto__kb hidden')
      ui.howtoKeys.before(ui.howtoKb)
      ui.pauseKb = el('section', { class: 'host-pause__kb hidden', 'aria-label': 'Au clavier' })
      ui.pauseHow.after(ui.pauseKb)
      ui.keybar = el('p', { class: 'host-keybar hidden', 'aria-label': 'Touches de cet écran' })
      ui.foot.append(ui.keybar)
    }

    // Après chaque renderPlayers : bouton « + Joueur au clavier », colonne du clavier de « Comment jouer », barre des
    // touches. Un jeu à écran privé ou en foule chargé avec un siège clavier (soirée reprise) le rend, en le disant.
    function renderKeysUi() {
      if (R || !ui.addKeys) return
      const seat = keysEntry()
      if (seat && S.meta && between() && (S.meta.phoneScreen || typingHint() || isCrowd())) {
        S.roster.splice(S.roster.indexOf(seat), 1)
        S.sentGame = relayGame()
        later(() => { pushGame(); assignColors(); renderPlayers(); keepSoiree() }, 0)
        toast(seat.name + ' quitte la partie : ' + (S.meta.phoneScreen ? 'ce jeu montre des secrets sur le téléphone.'
          : typingHint() ? 'ce jeu fait écrire chacun sur son téléphone.' : 'ce jeu se joue en équipes de téléphones.'), 'warn')
      }
      const offer = keysOffer()
      // Soirée reprise : le joueur au clavier gardé reprend sa place dès qu'elle peut s'offrir (pseudo libre).
      if (KB.kept && offer === '') {
        const name = KB.kept
        KB.kept = ''
        if (!S.roster.some((p) => !p.left && String(p.name || '').toUpperCase() === name) && addKeysSeat(name)) return
      }
      ui.addKeys.classList.toggle('hidden', offer === null)
      ui.addKeys.disabled = Boolean(offer)
      if (offer) ui.addKeys.title = offer
      else ui.addKeys.title = 'Un joueur de plus, sans téléphone, au clavier de cet ordinateur'
      renderHowtoKeys()
      renderKeybar()
    }

    function renderHowtoKeys() {
      if (!ui.howtoKb) return
      const h = S.meta && S.meta.howto
      const show = Boolean(h && kbControls() && (hasKeys() || keysOffer() === ''))
      ui.howtoKb.textContent = ''
      ui.howtoKb.classList.toggle('hidden', !show)
      if (!show) return
      ui.howtoKb.append(el('h3', 'host-howto__kb-title', 'Au clavier de cet écran'),
        el('ul', 'host-keyrows', keyRows(kbControls(), h.pad), pauseKeyRow('Pause et aide')))
      // Node.append écrirait « null » : la ligne d'invite ne s'ajoute que sans joueur au clavier.
      if (!hasKeys()) ui.howtoKb.append(el('p', 'host-howto__kb-add', 'Pour jouer sans téléphone : « + Joueur au clavier », en bas de l’écran.'))
      fitHowtoKb()
    }

    /*
     * NOTE 2026-12 (clavier, essai dans Edge) : à l'étape « Prêts ? », la carte a une hauteur fixe ; la colonne du clavier
     *   (290 px) poussait les astuces de 270 px hors de la carte. Deux crans, mesurés : « dense » serre les touches et
     *   retire la ligne d'Échap (la barre des touches la dit), « tight » laisse les astuces aux téléphones et à la pause.
     *   Une carte cachée se mesure quand elle paraît (ResizeObserver) ; sans mesure possible (jsdom), aucun cran.
     */
    function fitHowtoKb() {
      const card = ui.howto
      if (!card || !ui.howtoKb) return
      if (!KB.ro && typeof ResizeObserver === 'function') {
        KB.ro = new ResizeObserver(() => { if (card.clientHeight !== KB.roH) { KB.roH = card.clientHeight; fitHowtoKb() } })
        KB.ro.observe(card)
      }
      delete card.dataset.kb
      if (ui.howtoKb.classList.contains('hidden') || !card.clientHeight) return
      const notes = ui.howtoKb.parentNode
      const over = () => card.scrollHeight > card.clientHeight + 1 || Boolean(notes && notes.scrollHeight > notes.clientHeight + 1)
      for (const level of ['dense', 'tight']) {
        if (!over()) return
        card.dataset.kb = level
      }
    }

    // Le pseudo du joueur au clavier se change d'un clic, entre deux manches.
    function keysCard(li, entry) {
      const name = li.querySelector('.host-player__name')
      if (R || !name || !between()) return
      name.setAttribute('role', 'button')
      name.setAttribute('tabindex', '0')
      name.title = 'Changer le pseudo'
      name.addEventListener('click', (e) => { e.stopPropagation(); openKeysAsk(entry) })
      name.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); openKeysAsk(entry) } })
    }

    // Rappel de la manche : « {PSEUDO} au clavier » à sa couleur et ses touches, au départ (HINT_MS) et 3 s après une
    // pause ; « Clavier en pause : clique sur l'écran » tant que le focus est ailleurs. Rien pendant la pause, qui a le sien.
    function renderKeysHint() {
      const node = ui.keysHint
      if (!node) return
      cancel(KB.hintTimer)
      KB.hintTimer = 0
      const left = KB.hintUntil - Date.now()
      const show = kbGuard() && !S.paused && (KB.lost || left > 0)
      node.classList.toggle('hidden', !show)
      node.textContent = ''
      if (!show) return
      const p = R ? null : keysPlayer(S.round)
      const me = R ? (S.roster.find((e) => e.kind === 'phone' && e.rpid !== undefined && e.name === R.name) || null) : p && p.entry
      node.style.setProperty('--player', shown((me && me.color) || '#ffffff'))
      const who = R ? 'Tu peux aussi jouer au clavier' : (p ? p.entry.name : '') + ' au clavier'
      node.append(el('strong', 'host-keys-hint__who', who),
        KB.lost ? el('p', 'host-keys-hint__lost', 'Clavier en pause : clique sur l’écran') : el('ul', 'host-keyrows', keyRows(kbControls(), kbPad())))
      // NOTE 2026-12 (clavier, essai dans Edge) : dans la bande à gauche du jeu quand elle est assez large (écran plus
      //   large que 16:9) ; sinon, et toujours sur un écran 16:9 plein, par-dessus le coin bas du jeu, le temps du rappel.
      const frame = ui.screen.getBoundingClientRect()
      const side = frame.left - ui.stage.getBoundingClientRect().left
      node.dataset.place = side >= 200 ? 'side' : 'over'
      node.style.maxWidth = side >= 200 ? Math.round(side - 24) + 'px' : ''
      if (!KB.lost && left > 0) KB.hintTimer = later(renderKeysHint, left + 50)
    }

    const kbPad = () => (R ? R.pad : S.meta && S.meta.howto && S.meta.howto.pad) || {}

    // Pause de l'hôte : les touches du joueur au clavier, et Échap pour reprendre.
    function renderPauseKeys() {
      if (!ui.pauseKb) return
      const p = keysPlayer(S.round)
      ui.pauseKb.textContent = ''
      ui.pauseKb.classList.toggle('hidden', !p || !kbControls())
      if (!p || !kbControls()) return
      ui.pauseKb.append(el('h3', 'host-pause__how-title', p.entry.name + ' au clavier'),
        el('ul', 'host-keyrows', keyRows(kbControls(), kbPad()), pauseKeyRow('Reprendre')))
    }

    /*
     * §29.7 : barre des raccourcis de l'écran, relevée sur ce que lisent vraiment onKeyDown et lobbyKey (une touche ajoutée
     *   là s'ajoute ici dans la même passe). [code ou texte de la pastille, nom lu, action]. Écran d'ordinateur seulement ;
     *   la feuille l'efface avec les boutons quand l'écran est au repos (data-idle).
     */
    // NOTE 2026-12 (2.12.1) : à l'étape Persos, un siège qui a le clavier y choisit (D1) : Entrée valide sa carte au lieu
    //   de « Suivant », et Q n'ouvre plus le QR code (D7) ; la légende des cartes dit ses touches. D3 : « Échap ou P ».
    //   D1 : Échap recule l'avant-partie comme Retour arrière (lobbyKey), la barre le dit (RC-13, pas 4).
    const KEYBAR = {
      lobby: (n, cards) => (cards ? [] : [['Entrée', 'touche Entrée', 'Suivant']]).concat([[['Échap', '⌫'], ['touche Échap', 'touche Retour arrière'], 'Étape d’avant'],
        ['1–' + n, 'touches 1 à ' + n, 'Aller à une étape'], ['J', 'touche J', 'Joueurs']], S.step === 'persos' ? [] : [['Q', 'touche Q', 'QR code']],
        [['F', 'touche F', 'Plein écran'], ['M', 'touche M', 'Son'], ['H', 'touche H', 'Toutes les touches']]),
      party: () => [['M', 'touche M', 'Son']],
      playing: () => [[['Échap', 'P'], ['touche Échap', 'touche P'], 'Pause et aide'], ['M', 'touche M', 'Son']],
      paused: () => [[['Échap', 'P'], ['touche Échap', 'touche P'], 'Reprendre'], ['M', 'touche M', 'Son']],
    }

    function renderKeybar() {
      const bar = ui.keybar
      if (!bar || R) return
      const r = S.round
      const kind = !fineScreen() || source.preview ? null
        : r && r.phase === 'playing' && !S.bilan ? (S.paused ? 'paused' : 'playing')
          : r ? null : S.view === 'lobby' && S.meta ? 'lobby' : S.view === 'party' ? 'party' : null
      const cards = S.step === 'persos' && castOn() && (hasKeys() || hasLocal())
      const list = kind ? KEYBAR[kind](PRE_STEPS.filter(stepWanted).length, cards) : []
      const sig = JSON.stringify(list)
      // En manche, la barre monte dans le bandeau du haut (au-dessus du jeu, effacé au repos) ; sinon, au pied du salon.
      const home = kind === 'playing' || kind === 'paused' ? ui.top : ui.foot
      if (bar.parentNode !== home) home.append(bar)
      bar.classList.toggle('hidden', !list.length)
      if (bar.dataset.sig === sig) return
      bar.dataset.sig = sig
      bar.textContent = ''
      for (const [cap, name, text] of list) {
        const caps = [].concat(cap).map((c, i) => el('kbd', { class: 'arc-key', 'aria-label': [].concat(name)[i], text: c }))
        bar.append(el('span', 'host-keybar__item', caps, el('span', 'host-keybar__text', text)))
      }
    }

    // Écran distant : disposition et légendes du game de la salle (relais), lues à chaque screening et game.
    function regardKeysGame(game) {
      if (!R) return
      const ok = game && typeof game === 'object'
      R.ctl = ok && typeof game.controls === 'string' ? game.controls : null
      const pad = ok && game.info && typeof game.info === 'object' && game.info.pad && typeof game.info.pad === 'object' ? game.info.pad : null
      R.pad = pad ? Object.fromEntries(Object.entries(pad).filter(([k, v]) => /^[a-z]{1,8}$/.test(k) && typeof v === 'string').map(([k, v]) => [k, plainText(v, 24)])) : null
      renderRegardKeys()
    }

    // §29.7 : au salon, sous « Écran distant de {PSEUDO} », les touches de ce jeu ; dans le badge, l'état du clavier.
    // Rien du tout tant que le relais n'a pas dit keys (relais ou hôte d'avant, écrans éteints, place en foule).
    function renderRegardKeys() {
      if (!R || !ui.regardCard || !ui.regardBadge) return
      if (!ui.regardKb) {
        ui.regardKb = el('div', 'host-regard__kb hidden')
        ui.regardCard.append(ui.regardKb)
        ui.regardKbPill = el('span', { class: 'host-regard__kb-pill hidden', role: 'status', 'aria-live': 'polite' })
        ui.regardName.after(ui.regardKbPill)
      }
      const ctl = kbControls()
      const on = Boolean(R.keys && ctl)
      ui.regardKb.textContent = ''
      ui.regardKb.classList.toggle('hidden', !on)
      ui.regardKbPill.classList.toggle('hidden', !on)
      if (!on) return
      ui.regardKb.append(el('p', 'host-regard__kb-title', 'Tu peux aussi jouer au clavier de cet ordinateur :'),
        el('ul', 'host-keyrows', keyRows(ctl, kbPad())))
      ui.regardKbPill.textContent = KB.lost && kbGuard() ? 'Clavier en pause : clique sur l’écran' : 'Clavier actif'
      ui.regardKbPill.classList.toggle('is-lost', KB.lost && kbGuard())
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
    // §14.2 bis : la réparation (relance ICE sur la connexion ouverte) suit ARCADIAN.DIRECT_REPAIR, lu une fois ici ;
    // seul false l'éteint, pour qu'une config.js d'avant, sans la clé, garde la réparation (valeur des deux branches).
    function createDirect() {
      const cfg = window.ARCADIAN || {}
      try {
        return globalThis.ArcadianDirect.host({
          send: (pid, d) => send({ t: 'rtc', pid, d }),
          // v1.10 (Q1-22) : n, numéro de l'entrée venue par le canal, pour l'accusé (ackInput) ; un module d'avant ne le
          // donne pas, et rien ne part.
          onInput: (pid, s, n) => { onPhoneInput(pid, s); ackInput(pid, n) },
          iceServers: iceList(cfg),
          repair: cfg.DIRECT_REPAIR !== false,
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
    // 2026-12 (§14.6) : canal ouvert, le libellé dit le chemin lu par le module (seat.kind : Wi-Fi, box ou Internet),
    // « Direct » seul tant qu'il est inconnu ou face à un module d'avant ; l'aller-retour n'est écrit que s'il est fini,
    // le module le mettant à null quand l'écho de sa sonde est trop vieux. Une réparation garde le canal ouvert : la
    // carte ne repasse jamais par « Lien direct… ». seat est rendu pour que tickNet ne le relise pas.
    function linkState(entry, now) {
      if (!entry.on || !S.direct) return { key: 'off', text: '', seat: null }
      const seat = seatOf(entry.rpid)
      if (seat && seat.open) {
        const rtt = Number.isFinite(seat.rtt) ? ' · ' + Math.max(1, Math.round(seat.rtt)) + ' ms' : ''
        return { key: 'direct', text: (NET_KIND_TEXT.get(seat.kind) || 'Direct') + rtt, seat }
      }
      // NOTE 2026-12 (constat D-nortc-4) : sans WebRTC, aucune tentative n'existe ; « Lien direct… » mentait pendant 12 s
      //   et l'alerte « Ce téléphone… », comptée dès le hello, ne désignait aucune carte.
      if (seat && seat.why === 'nortc') return { key: 'relay', text: 'Par Internet', seat }
      if (!S.netSeen.has(entry.rpid)) S.netSeen.set(entry.rpid, now)
      const since = S.netHello.has(entry.rpid) ? S.netHello.get(entry.rpid) : S.netSeen.get(entry.rpid)
      return now - since < NET_GRACE_MS ? { key: 'trying', text: 'Lien direct…', seat } : { key: 'relay', text: 'Par Internet', seat }
    }

    // 2026-12 (§14.6) : texte de l'alerte du salon, celui de la cause la plus fréquente parmi les téléphones bloqués ;
    // égalité : ordre de NET_CAUSES, celui du tableau des causes (§14.2 bis). timeout, cause inconnue ou module d'avant
    // (sans why) plus fréquents que toute cause connue : le texte de la 2.8.0. counts : why → nombre, '' pour l'inconnu.
    function netAlert(stuck, counts) {
      if (!stuck) return ''
      let best = '', bestWhy = '', most = 0
      for (const [why, text] of NET_CAUSES) if ((counts.get(why) || 0) > most) { best = text; bestWhy = why; most = counts.get(why) }
      if (!best || (counts.get('') || 0) > most) {
        return (stuck === 1 ? 'Un téléphone passe par Internet : connecte-le' : stuck + ' téléphones passent par Internet : connecte-les')
          + ' au Wi-Fi de cet écran (pas le réseau invité).'
      }
      const dot = (t) => (/[.?]$/.test(t) ? t : t + '.')
      if (stuck === 1) return dot(best)
      const many = NET_CAUSES_MANY.get(bestWhy)
      return stuck + ' téléphones passent par Internet. ' + dot(many ? many(most) : best)
    }

    // aria-live off : la liste des joueurs annonce les arrivées, pas l'aller-retour qui change chaque seconde. Vide, la
    // pastille reste dans la carte, cachée : tickNet la remplit sur place si le téléphone se reconnecte.
    function linkTag(entry) {
      const state = linkState(entry, Date.now())
      return el('span', { class: 'host-player__link', 'data-net': state.key, 'aria-live': 'off', hidden: !state.text, text: state.text })
    }

    // NOTE 2026-11 : l'état s'écrit sur place dans chaque carte (textContent) ; jamais par renderPlayers, qui referait
    // la liste, rejouerait l'animation is-new et fermerait une confirmation de retrait ouverte.
    // 2026-12 : la ligne LNA est relue au retour au premier plan (l'autorisation a pu changer entre-temps) ; par ce
    // tour d'horloge plutôt qu'un écouteur de plus, qui survivrait à destroy hors de la liste listeners.
    function tickNet() {
      if (S.destroyed) return
      const now = Date.now()
      const hidden = document.visibilityState === 'hidden'
      if (!hidden && S.netHidden) lnaState()
      S.netHidden = hidden
      const phones = S.roster.filter((p) => p.kind === 'phone')
      const here = new Set(phones.map((p) => p.rpid))
      for (const map of [S.netHello, S.netSeen]) for (const rpid of [...map.keys()]) if (!here.has(rpid)) map.delete(rpid)
      let stuck = 0
      const counts = new Map()
      for (const entry of phones) {
        const state = linkState(entry, now)
        if (state.key === 'direct') S.netHello.delete(entry.rpid)
        else if (entry.on && S.netHello.has(entry.rpid)) {
          // §14.6 : bloqué NET_GRACE_MS après son hello resté sans canal, ou dès son hello sans WebRTC (nortc).
          const why = state.seat && NET_CAUSES.has(state.seat.why) ? state.seat.why : ''
          if (why === 'nortc' || now - S.netHello.get(entry.rpid) >= NET_GRACE_MS) {
            stuck++
            counts.set(why, (counts.get(why) || 0) + 1)
          }
        }
        const tag = ui.players.querySelector('[data-key="' + entry.key + '"] .host-player__link')
        if (tag && tag.textContent !== state.text) { tag.textContent = state.text; tag.dataset.net = state.key; tag.hidden = !state.text }
      }
      const alert = netAlert(stuck, counts)
      if (ui.rosterNet.textContent !== alert) ui.rosterNet.textContent = alert
      ui.rosterNet.classList.toggle('hidden', !alert)
      if (ui.net) renderNetPanel(phones)
    }

    // ?net=1 (§14.6) : relevé de l'essai réel (docs/ESSAI-REEL.md). En tête, navigateur de cet écran et état LNA
    // (2026-12) ; puis aller-retour au relais, compteurs du lien direct (réparations et rejets de candidats compris),
    // ceux du miroir par le canal (§14.7, utiles à l'essai d'une partie sans grand écran) ; enfin une ligne par
    // téléphone (netSeatText). Aucune adresse : le module n'en rend aucune, seulement des types et des compteurs.
    function renderNetPanel(phones) {
      const read = (o) => { try { return o && typeof o.stats === 'function' ? o.stats() : null } catch { return null } }
      const st = read(S.direct)
      // Lien direct éteint : aucun canal, les compteurs du flux resteraient à zéro sans rien apprendre.
      const src = { link: st, feed: S.direct ? read(S.feed) : null }
      const ms = (v) => (Number.isFinite(v) ? Math.round(v) + ' ms' : '–')
      const rejected = st && st.candRejected && typeof st.candRejected === 'object'
        ? ' · candidats rejetés ' + Object.values(st.candRejected).reduce((sum, n) => sum + (Number(n) || 0), 0) : ''
      const counts = st ? NET_STATS.filter(([k]) => Number.isFinite(st[k])).map(([k, label]) => label + ' ' + st[k]).join(' · ') + rejected : ''
      const mirror = NET_MIRROR.filter(([s, k]) => src[s] && Number.isFinite(src[s][k]))
        .map(([s, k, label]) => label + ' ' + src[s][k]).join(' · ')
      // v1.10 (Q1-21) : l'aller-retour que la manette mesure elle-même, et par quel chemin.
      const rtt = (p) => (p.rtt ? 'manette ' + p.rtt.ms + ' ms par ' + (p.rtt.via === 'direct' ? 'le canal' : 'le relais') + ' · ' : '')
      const rows = phones.map((p) => el('li', null, p.name + ' · ' + rtt(p) + netSeatText(seatOf(p.rpid), ms)))
      ui.net.textContent = ''
      ui.net.append(el('p', null, 'Écran : ' + (S.netBrowser || 'navigateur inconnu') + ' · réseau local ' + (LNA_LABEL.get(S.lna) || 'non lu')))
      ui.net.append(el('p', null, 'Relais : ' + ms(S.relayRtt) + (S.direct ? '' : ' · lien direct éteint')))
      if (counts) ui.net.append(el('p', null, counts))
      if (mirror) ui.net.append(el('p', null, 'Miroir par le canal : ' + mirror))
      ui.net.append(el('p', null, frameText(ms)))
      ui.net.append(el('ul', null, rows))
    }

    // Ligne d'un téléphone au relevé ?net=1. Chemin en un seul mot : kind, puis les types local↔distant de la paire
    // retenue (host des deux côtés : même réseau ; srflx : adresse publique vue par STUN ; prflx : adresse apprise du
    // pair, privée sur un même réseau, publique sinon) ; un module d'avant n'a que path, montré tel quel. Puis génération
    // ICE, réparations réussies sur tentées, tentatives et échecs, cause, candidats par type, rejets, version de la
    // manette et âge de son dernier hello : chaque champ n'est écrit que si le module le donne.
    /*
     * v1.10 (PROTOCOL §21.5, Q1-22) : accusé { t: 'ack', n, step } d'une entrée venue par le canal direct, ACK_MS au
     * plus souvent par place, d'où la manette tire le délai geste-pas. step : pas de la manche estimé à l'horloge de
     * l'écran (60 par seconde, pauses retirées), le cadre ne le disant pas. Seulement si le module sait l'envoyer
     * (ack, interfaces.md) : jamais par le relais.
     */
    function ackInput(rpid, n) {
      const r = S.round
      if (!Number.isInteger(n) || !r || r.phase !== 'playing' || !S.direct || typeof S.direct.ack !== 'function') return
      const entry = byRpid(rpid)
      const now = performance.now()
      if (!entry || now - (entry.ackAt || 0) < ACK_MS) return
      entry.ackAt = now
      const held = r.pausedMs + (S.paused ? now - r.pausedAt : 0)
      const step = Math.max(0, Math.floor((now - r.startedAt - held) * 60 / 1000))
      try { S.direct.ack(rpid, { t: 'ack', n, step }) } catch { /* module d'avant : rien ne part */ }
    }

    // ?net=1 : part des images de l'écran au-delà de FRAME_SLOW_MS pendant la manche en cours (hors pause, onglet
    // visible) ; relevé remis à zéro à chaque manche. S'arrête avec la page (destroy).
    function frameLoop(t) {
      if (S.destroyed) return
      const r = S.round
      if (r && r.phase === 'playing' && !S.paused && document.visibilityState === 'visible') {
        if (!S.frames || S.frames.round !== r) S.frames = { round: r, last: 0, n: 0, slow: 0 }
        const f = S.frames
        if (f.last) { f.n++; if (t - f.last > FRAME_SLOW_MS) f.slow++ }
        f.last = t
      } else if (S.frames) S.frames.last = 0
      requestAnimationFrame(frameLoop)
    }

    // Latences du son de l'écran : latency() du noyau s'il l'a (interfaces.md), sinon le contexte qu'il expose.
    function audioLatency() {
      for (const a of allAudios()) {
        const l = callAudio(a, 'latency')
        if (l && typeof l === 'object') return { base: l.base, output: l.output }
        const ctx = a.ctx || a.context
        if (ctx && Number.isFinite(ctx.baseLatency)) return { base: ctx.baseLatency, output: ctx.outputLatency }
      }
      return null
    }

    function frameText(ms) {
      const f = S.frames
      const share = f && f.n ? Math.round((f.slow / f.n) * 1000) / 10 + ' % au-delà de ' + FRAME_SLOW_MS + ' ms sur ' + f.n : 'pas encore de manche'
      const l = audioLatency()
      const sec = (v) => ms(Number.isFinite(v) ? v * 1000 : NaN)
      return 'Images : ' + share + ' · son baseLatency ' + sec(l && l.base) + ' · outputLatency ' + sec(l && l.output)
    }

    function netSeatText(seat, ms) {
      if (!seat) return 'par le relais'
      const parts = []
      if (seat.open) {
        const route = !('kind' in seat) ? seat.path || '?'
          : (seat.kind || '?') + (seat.local || seat.remote ? '/' + (seat.local || '?') + '↔' + (seat.remote || '?') : '')
        parts.push('chemin ' + route, 'aller-retour ' + ms(seat.rtt), 'avance ' + ms(seat.lead))
        if (seat.mir === true) parts.push('miroir par le canal')
      } else parts.push('par le relais')
      if (Number.isFinite(seat.gen)) parts.push('génération ' + seat.gen)
      if (Number.isFinite(seat.repairs)) {
        parts.push('réparations ' + (Number(seat.repaired) || 0) + '/' + seat.repairs + (seat.repairing ? ' en cours' : '') + (seat.stuck ? ' bloqué' : ''))
      }
      if (Number(seat.relayBlocks) > 0) parts.push('offres jetées en manche ' + seat.relayBlocks)
      if (Number.isFinite(seat.attempts)) parts.push('tentatives ' + seat.attempts + ' · échecs ' + (Number(seat.failed) || 0))
      if (seat.why) parts.push('cause ' + seat.why)
      if (seat.cands && typeof seat.cands === 'object') {
        const side = (name, label) => label + ' ' + ['host', 'mdns', 'srflx', 'prflx'].map((k) => k + ' ' + (Number((seat.cands[name] || {})[k]) || 0)).join(' ')
        parts.push('candidats ' + side('local', 'écran') + ', ' + side('remote', 'téléphone'))
      }
      if (Number.isFinite(seat.candRejected)) parts.push('rejets ' + seat.candRejected)
      if (Number.isInteger(seat.v)) parts.push('manette v' + seat.v)
      if (Number.isFinite(seat.helloAt)) parts.push('hello il y a ' + Math.max(0, Math.round((performance.now() - seat.helloAt) / 1000)) + ' s')
      return parts.join(' · ')
    }

    // Après buildShell : conseil Wi-Fi selon le lien direct de cet écran, relevé ?net=1, relecture chaque seconde.
    // 2026-12 : la ligne LNA (§14.6) est posée ici, juste sous ce conseil, et non dans buildShell : la construction du
    // salon reste à elle seule. Lien allumé, l'état LNA est lu tout de suite, donc au salon avant le plein écran (que
    // seul un geste ouvre).
    function startNet() {
      ui.joinNet.classList.toggle('hidden', !S.direct)
      S.netHidden = document.visibilityState === 'hidden'
      if (S.direct) {
        ui.lna = el('p', { class: 'host-join__net host-join__lna hidden', role: 'status' })
        if (ui.joinNet.parentNode) ui.joinNet.after(ui.lna)
        lnaState()
      }
      if (source && source.net) {
        S.netBrowser = screenBrowser()
        // v1.10 (Q1-22) : temps d'image de l'écran pendant la manche.
        requestAnimationFrame(frameLoop)
        ui.net = el('div', { class: 'host-net', 'aria-hidden': 'true' })
        root.append(ui.net)
      }
      S.netTimer = setInterval(tickNet, NET_TICK_MS)
    }

    // §14.6 (2026-12) : état de la permission Local Network Access, lu sans jamais la demander (query ne fait paraître
    // aucune invite). Un nom inconnu du navigateur fait lever ou rejeter query : on essaie le nom suivant, puis null
    // (rien d'affiché). Lien éteint : rien à lire, aucun chemin local n'est tenté.
    function lnaState() {
      if (!S.direct || S.destroyed) return
      const perms = typeof navigator !== 'undefined' ? navigator.permissions : null
      if (!perms || typeof perms.query !== 'function') { showLna(null); return }
      const ask = (i) => {
        if (i >= LNA_NAMES.length) return Promise.resolve(null)
        let asked
        try { asked = perms.query({ name: LNA_NAMES[i] }) } catch { return ask(i + 1) }
        return Promise.resolve(asked).then((st) => (st && typeof st.state === 'string' ? st.state : null), () => ask(i + 1))
      }
      ask(0).then(showLna, () => showLna(null))
    }

    // denied ou prompt : la consigne sous le conseil « même Wi-Fi » ; granted ou null : rien.
    function showLna(state) {
      if (S.destroyed) return
      S.lna = state
      const text = LNA_TEXT.get(state) || ''
      if (!ui.lna) return
      if (ui.lna.textContent !== text) ui.lna.textContent = text
      ui.lna.classList.toggle('hidden', !text)
    }

    // ?net=1 (2026-12) : nom et version majeure du navigateur de cet écran (Edge et Chrome n'ouvrent pas les mêmes
    // chemins, pare-feu du PC compris). userAgentData d'abord, marque fictive écartée et Chromium en dernier recours ;
    // sinon le User-Agent réduit à ces deux mots, jamais recopié en entier.
    function screenBrowser() {
      try {
        const data = navigator.userAgentData
        const named = (data && Array.isArray(data.brands) ? data.brands : [])
          .filter((b) => b && typeof b.brand === 'string' && !/not.?a.?brand/i.test(b.brand))
        const pick = named.find((b) => b.brand !== 'Chromium') || named[0]
        if (pick) return pick.brand + ' ' + pick.version
      } catch { /* User-Agent ci-dessous */ }
      const ua = String((typeof navigator !== 'undefined' && navigator.userAgent) || '')
      const known = [[/Edg\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/Firefox\/(\d+)/, 'Firefox'], [/Chrome\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari\//, 'Safari']]
      for (const [re, name] of known) {
        const m = re.exec(ua)
        if (m) return name + ' ' + m[1]
      }
      return 'navigateur inconnu'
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
      // NOTE 2026-12 (2.12.1) : « tour de table » (chacun joue une fois) partout où l'on parle de l'ordre de tous.
      ui.turnArrow.title = dir === 1 ? 'Sens du tour de table : dans l’ordre des places' : dir === -1 ? 'Sens du tour de table : à l’envers' : ''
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
    /*
     * v1.10 (Q1-17, B7) : qui a mis la pause et qui l'on attend. holdRound(by) : pause de l'écran (by null) ou du chef
     * (son pid du relais) ; holdRound(null, entry) : en coop, attente d'un joueur coupé ou caché (« En attente de LEA »).
     * La reprise passe toujours par un décompte de RESUME_FROM sur l'écran et les manettes (resumeRound).
     */
    function holdRound(by, wait) {
      const r = S.round
      if (!r || r.phase !== 'playing') return
      const p = S.pause || (S.pause = { by: null, manual: false, wait: new Set() })
      if (wait) p.wait.add(wait.rpid)
      else Object.assign(p, { by: Number.isInteger(by) ? by : null, manual: true })
      stopResume()
      if (!S.paused) setPaused(true)
      else { renderPauseBox(); tellPause() }
    }

    function waitSeat(entry) {
      const r = S.round
      // Pendant le décompte de départ, go() relèvera l'absence (checkWaits) ; après la fin, rien à attendre.
      if (r && r.phase === 'playing') holdRound(null, entry)
    }

    function unwaitSeat(entry) {
      const p = S.pause
      if (!p || !p.wait.delete(entry.rpid)) return
      if (!p.wait.size && !p.manual && S.paused) resumeRound()
      else { renderPauseBox(); tellPause() }
    }

    // Au premier pas de la manche : pause demandée pendant le chargement, joueurs de la coop déjà coupés.
    function checkWaits(r) {
      if (Number.isInteger(r.pauseWanted)) holdRound(r.pauseWanted)
      r.pauseWanted = null
      for (const p of r.players) if (p.entry) onSeatPresence(p.entry)
      // NOTE 2026-12 (tests-parcours, n°4) : un siège coupé avant la manche est libéré par le relais au décompte, quand
      // askSub refuse encore ; sans ce rattrapage, son personnage restait inerte toute la manche.
      for (const p of r.players) if (p.entry && p.entry.left && !p.entry.subbed) askSub(p.entry, p.entry.leftOwner || null)
    }

    // Bouton « Pause » du bandeau, Échap ou P : en pause (décompte compris), la reprise ; sinon la pause de l'écran.
    function togglePause() {
      if (S.paused && !S.resumeTimer) resumeRound()
      else holdRound(null)
    }

    // Téléphone du chef : { k: 'pause', v }, une par PAUSE_PICK_MS (le relais en filtre déjà l'excédent). Avant le
    // premier pas, la demande attend go() ; « reprendre » vaut pour toute pause, attente de la coop comprise.
    function pickPause(rpid, v) {
      const r = S.round
      if (!r || r.phase === 'over' || typeof v !== 'boolean') return
      const now = performance.now()
      if (now - S.pauseAt < PAUSE_PICK_MS) return
      S.pauseAt = now
      if (r.phase !== 'playing') r.pauseWanted = v ? rpid : null
      else if (v) holdRound(rpid)
      else if (S.paused && !S.resumeTimer) resumeRound()
    }

    function resumeRound() {
      if (!S.paused || S.resumeTimer) return
      if (S.pause) { S.pause.manual = false; S.pause.wait.clear() }
      ui.pause.classList.add('hidden')
      syncCanvas()
      S.resumeLeft = RESUME_FROM
      const tick = () => {
        if (!S.paused || !S.round) return stopResume()
        if (S.resumeLeft <= 0) { S.resumeLeft = 0; S.resumeTimer = 0; showCount('', ''); return setPaused(false) }
        showCount(String(S.resumeLeft), '')
        tellPause(S.resumeLeft)
        S.resumeLeft--
        S.resumeTimer = later(tick, 1000)
      }
      tick()
      updateTools()
    }

    function stopResume() {
      cancel(S.resumeTimer)
      if (S.resumeTimer) showCount('', '')
      S.resumeTimer = 0
      S.resumeLeft = 0
    }

    // Fin de manche ou retour au salon : plus de pause ni de décompte ; la phase suivante suffit aux manettes.
    function clearPause() {
      stopResume()
      S.pause = null
      clearPauseWho()
    }

    // NOTE 2026-12 (test-monkey, graine 2028452576) : « En attente de LEA » survivait, caché, à la pause d'une manche
    // précédente ; lu à la manche suivante, il faisait croire à une attente et « Reprendre » remettait la pause.
    function clearPauseWho() {
      if (ui.pauseWho) ui.pauseWho.textContent = ''
    }

    function setPaused(on) {
      const r = S.round
      if (!r || r.phase !== 'playing' || S.paused === on) return
      S.paused = on
      if (on) r.pausedAt = performance.now()
      else r.pausedMs += performance.now() - r.pausedAt
      // Pause posée sans holdRound (onglet caché, réglages) : c'est l'écran qui l'a mise.
      if (on && !S.pause) S.pause = { by: null, manual: true, wait: new Set() }
      post('pause', { on })
      setPhase('playing')
      if (on) renderPauseBox()
      tellPause(on ? undefined : 0)
      if (!on) { S.pause = null; stopResume(); clearPauseWho() }
      ui.pause.classList.toggle('hidden', !on)
      // v1.10 (Q1-5) : la pause est sur la toile, qui se montre et se cache avec elle.
      syncCanvas()
      if (on) ui.resume.focus()
      else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur()
      updateLocalPad()
      updateTools()
    }

    // Pseudo d'une place par son pid du relais, pour « Pause demandée par LEA » et « En attente de LEA ».
    const nameOf = (rpid) => { const e = Number.isInteger(rpid) ? byRpid(rpid) : null; return e ? e.name : '' }

    function renderPauseBox() {
      const p = S.pause || { by: null, manual: true, wait: new Set() }
      const waiting = [...p.wait].map(nameOf).filter(Boolean)
      const by = p.manual ? nameOf(p.by) : ''
      ui.pauseWho.textContent = waiting.length ? 'En attente de ' + waiting.join(', ') + '…'
        : by ? 'Pause demandée par ' + by + '.' : ''
      if (waiting.length && by) ui.pauseWho.textContent += ' Pause demandée par ' + by + '.'
      const chef = S.chef === null ? null : byRpid(S.chef)
      ui.pauseKeys.textContent = chef && chef.on
        ? 'Le chef reprend depuis son téléphone, ou « Reprendre » ici.'
        : 'Reprends avec « Reprendre » sur cet écran.'
      renderPauseHow()
      renderPauseKeys()
      ui.pause.classList.remove('hidden')
      syncCanvas()
    }

    // But, manette légendée (en mots : la manette dessinée vit sur la toile du salon), trois astuces au plus, objets.
    const PAUSE_ITEMS_MAX = 24
    function renderPauseHow() {
      const h = S.meta && S.meta.howto
      ui.pauseHow.textContent = ''
      ui.pauseHow.classList.toggle('hidden', !h)
      if (!h) return
      const keys = Object.entries(h.pad || {}).filter(([, label]) => label)
        .map(([key, label]) => el('li', null, (HOWTO_ZONES[key] || key.toUpperCase()) + ' : ' + label))
      // NOTE 2026-12 (2.12.1, CLARTE n° 22, « les caisses différentes on sait pas ce qu'elles font ») : la légende des
      //   objets, tirée des illustrations item:<id> du jeu (art, SPEC §16) : chaque icône et son nom tel que le jeu
      //   l'écrit à l'écran et au téléphone (MECHE RAPIDE pour item:meche-rapide). Rien de neuf à déclarer pour le jeu.
      const items = Object.keys(S.art || {}).filter((k) => k.startsWith('item:')).slice(0, PAUSE_ITEMS_MAX)
      ui.pauseHow.append(el('h3', 'host-pause__how-title', 'Comment jouer'),
        el('p', 'host-pause__aim', el('strong', null, 'Le but : '), h.aim),
        keys.length ? el('ul', 'host-pause__pad', keys) : null,
        h.tips.length ? el('ul', 'host-pause__tips', h.tips.slice(0, 3).map((t) => el('li', null, t))) : null,
        howtoPoints(h).length ? el('h3', 'host-pause__how-title', 'Points') : null,
        howtoPoints(h).length ? el('ul', { class: 'host-pause__pad host-pause__points', 'aria-label': 'Points' }, howtoPoints(h).map((row) => el('li', null, pointLine(row)))) : null,
        items.length ? el('h3', 'host-pause__how-title', 'Objets') : null,
        items.length ? el('ul', { class: 'host-pause__items', 'aria-label': 'Objets du jeu' }, items.map((k) =>
          el('li', null, picture(artOf(k), 'host-pause__item-img', 100, 100), el('span', null, k.slice(5).replace(/-/g, ' ').toUpperCase())))) : null)
    }

    /*
     * PROTOCOL §21.4 : { k: 'pause', on, by, wait?, count? } à chaque téléphone de la salle (banc compris : il regarde
     * le miroir). by : pid du chef qui l'a mise, sinon null ; wait : premier pid attendu ; count : 3 à 1 pendant la
     * reprise, 0 à la reprise effective.
     */
    function tellPause(count) {
      const p = S.pause
      const m = { k: 'pause', on: S.paused && count !== 0, by: p && p.manual && Number.isInteger(p.by) ? p.by : null }
      const wait = p && p.wait.size ? p.wait.values().next().value : undefined
      if (m.on && wait !== undefined) m.wait = wait
      if (Number.isInteger(count)) m.count = count
      for (const e of S.roster) if (e.kind === 'phone') toPhone(e, m)
    }

    // Un téléphone revenu pendant une pause la retrouve (le relais ne lui redit que la phase).
    function resendPause(entry) {
      if (!S.paused || !S.pause || entry.kind !== 'phone') return
      const m = { k: 'pause', on: true, by: S.pause.manual && Number.isInteger(S.pause.by) ? S.pause.by : null }
      const wait = S.pause.wait.size ? S.pause.wait.values().next().value : undefined
      if (wait !== undefined) m.wait = wait
      if (S.resumeTimer) m.count = Math.min(RESUME_FROM, S.resumeLeft + 1)
      toPhone(entry, m)
    }

    function stopRoundTimers() {
      const r = S.round
      // v1.7 : le signe du tour (sens, pause) ne survit pas à la manche ; startRound repart sans lui.
      if (ui.turnSign) ui.turnSign.classList.add('hidden')
      if (r) for (const key of ['begunTimer', 'countTimer', 'goTimer', 'restartTimer', 'turnTimer', 'dirTimer']) cancel(r[key])
    }

    function hideOverlays() {
      for (const node of [ui.pause, ui.podium, ui.crash]) node.classList.add('hidden')
      syncCanvas()
    }

    // Toute fin de manche passe par ici (retour au salon, rejouer, plantage) : écrans privés effacés, commandes du siège
    // local retirées, spectateurs du miroir prévenus.
    function endRound() {
      stopRoundTimers()
      // v1.11 (§22.2) : une fin de manche pendant le ralenti (plantage, jeu changé, cadre refait) l'arrête net.
      dropBilan(true)
      clearAim()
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
      clearPause()
      // v1.10 (Q1-16) : une manette cachée en manche n'a plus rien à remplacer ; son retour au salon le redira.
      for (const p of S.roster) { cancel(p.awayTimer); p.awayTimer = 0; p.away = false }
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
      // v1.13 (§22.8) : compté seulement pour un jeu publié ; un brouillon du Studio qui plante n'est pas une panne du site.
      if (!source.preview && source.kind !== 'draft') reportCrash('jeu')
      endRound()
      setLocked(false)
      setPhase('lobby')
      createFrame()
      ui.crash.textContent = ''
      const close = () => { ui.crash.classList.add('hidden'); syncCanvas(); if (source.preview) restartPreview(); else showLobby() }
      ui.crash.append(el('div', 'host-crash__box card',
        el('h2', { class: 'title-lg neon-pink', text: 'Le jeu a planté' }),
        el('p', 'host-crash__text', 'La manche est interrompue : le jeu a rencontré une erreur' + (frame ? ' au pas ' + frame : '') + '. Les joueurs restent dans le salon.'),
        el('pre', 'host-crash__detail', detail),
        el('div', 'host-crash__actions', ui.crashOk = button(source.preview ? 'Recommencer' : 'Retour au salon', 'btn--primary btn--lg', close))))
      setView('game')
      ui.crash.classList.remove('hidden')
      syncCanvas()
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
        keys: hasKeys() ? keysEntry().name : KB.kept || undefined,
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
      // v1.13 (§22.4, §22.5) : une soirée neuve repart de zéro partie jouée.
      S.played.clear()
      S.skip.clear()
      S.games = 0
      if (mode !== 'new') {
        // §12.6 (2026-12) : fin venue du bandeau du site avec ?retour= : retour à cette page, avec l'avis passager.
        if (source.back && S.fromSite) return goBack(true)
        return showEnded('Les téléphones ont été prévenus. Merci d’avoir joué !')
      }
      S.ended = null
      source.fresh = false
      ui.qr.innerHTML = ''
      ui.code.textContent = '····'
      renderPlayers()
      openRelay()
    }

    // Page unique de fin (NOTE 2026-12, FIN-DE-SOIREE.md, 2) : vue « ended », sur toute la toile (cadre et feuille de
    //   l'ancienne cérémonie), à l'habillage du jeu relevé par noteEnded ; champion, podium cumulé et parties jouées s'il
    //   y en a eu ; « Retour à l'accueil » et « Nouvelle soirée ». Plus de « Voir les jeux » : aucune page de fin ne
    //   montre de liste de jeux (la plainte du propriétaire du 2026-12-14).
    function showEnded(text) {
      cancel(S.readyTimer)
      // NOTE 2026-12 (perso, §28.9) : « Terminer la soirée » oublie les persos gardés.
      Object.assign(S, { cast: new Map(), castAuto: new Set(), castLook: new Map(), castKeep: new Map(), castSlug: null, castOpen: false })
      stopRoundTimers()
      teardownFrame()
      S.meta = null
      syncAddress(true)
      const end = S.ended || {}
      ui.ceremony.textContent = ''
      ui.endedHome = el('a', { class: 'btn btn--primary btn--lg', href: '/', text: 'Retour à l’accueil' })
      ui.ceremony.append(el('div', 'host-ceremony__box',
        el('h1', { class: 'eyebrow host-ceremony__eyebrow host-ended__title', text: 'Soirée terminée' }),
        ...(end.box || []),
        el('p', { class: 'host-ceremony__text', role: 'status', text }),
        el('div', 'host-ceremony__actions', ui.endedHome,
          el('a', { class: 'btn btn--lg', href: window.location.pathname, text: 'Nouvelle soirée' }))))
      ui.ceremony.setAttribute('aria-label', 'Soirée terminée')
      ui.ceremony.classList.remove('hidden')
      ui.mini.classList.add('hidden')
      setView('ended')
      ui.endedHome.focus({ preventScroll: true })
    }

    // Retour à la page du site d'où venait la fin (?retour=, déjà vérifié par sameSiteBack). ok : la soirée est bien
    // terminée, le bandeau du site le dit une fois (arcadian.fin.ok) ; sans soirée à terminer, rien n'est annoncé.
    function goBack(ok) {
      if (ok) { try { window.sessionStorage.setItem('arcadian.fin.ok', '1') } catch { /* le bandeau n'aura pas d'avis */ } }
      leaveTo(source.back)
    }

    // ?fin=<ticket> (bouton « Terminer » du bandeau du site) : la soirée gardée est reprise le temps de la terminer. Son
    // secret reste gardé tant que le relais n'a pas accusé la fin (afterEnd) : une page rechargée peut encore la finir.
    function endFromSite() {
      const kept = keepable() ? keeper.read() : null
      if (!kept) return source.back ? goBack(false) : showEnded('Aucune soirée n’est en cours sur cet ordinateur.')
      S.fromSite = true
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
      if (!s || sinks.shut) return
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
        // v1.15 (§27.4) : des ex aequo (places 1, 1, 3) gagnent autant de points de soirée.
        const place = finale.coop ? (finale.outcome === 'win' ? 1 : n) : Math.min(n, rankAt(x, i))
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
      clearPause()
      ui.pause.classList.add('hidden')
      syncCanvas()
      updateLocalPad()
      showCount('', '')
      // §17.3 : manches gagnées de chacun (result.rounds), lues pour un jeu que la fiche déclare en match.
      const wins = S.meta.format === 'match' && result && result.rounds && typeof result.rounds === 'object' ? result.rounds : null
      const winsOf = (id) => (wins && Number.isInteger(wins[id]) ? clampInt(wins[id], 0, MATCH.max) : null)
      const ranking = (result && Array.isArray(result.ranking) ? result.ranking : [])
        .filter((x) => x && Number.isInteger(x.id) && r.players[x.id])
        .map((x) => ({ p: r.players[x.id], score: Math.max(0, Math.round(Number(x.score) || 0)), out: Boolean(x.out), award: cleanAward(x.award), wins: winsOf(x.id),
          place: cleanPlace(x.place) }))
      const finale = roundFinale(result || {}, ranking)
      // v1.10 (§20.7) : en camps, result.sides = { t, winner, scores, wins }, revérifié (code tiers) pour le podium.
      const sr = r.cfg && r.cfg.sides && result && result.sides && typeof result.sides === 'object' ? result.sides : null
      const pair = (a) => (Array.isArray(a) && a.length === 2 ? a.map((n) => Math.max(0, Math.round(Number(n) || 0))) : null)
      r.sideResult = sr ? { winner: sr.winner === 0 || sr.winner === 1 ? sr.winner : null, scores: pair(sr.scores), wins: pair(sr.wins) } : null
      sendSaves(r, result)
      // v1.10 (Q1-15) : l'équilibrage auto règle les crans de la manche suivante.
      balanceAids(r, ranking)
      // §13.2 : plus de saisie après la manche ; §12.3 : le banc tourne avant la phase over, que suit le nouveau game.
      closeAsks(r)
      // v1.13 (§22.4, §22.5) : classement en pid du relais pour le banc (le perdant ou le gagnant sort) ; partie comptée
      // pour la cérémonie de fin de soirée.
      r.rank = ranking.map((x) => relayPid(x.p)).filter((pid) => pid !== null)
      if (!source.preview) S.games += 1
      rotateBench(r)
      setLocked(false)
      // §16.4 : le titre de fin (a.award) part avec la ligne du classement et avec le score de chacun, s'il en a un.
      const withAward = (x, line) => (x.award ? Object.assign(line, { award: x.award }) : line)
      // v1.11 (§22.2) : une partie qui peut avoir un ralenti entre en over à l'étape bilan, avant même la réponse du
      // bac à sable ; sans ralenti, l'étape d'avant revient avec le podium.
      if (bilanWanted()) { S.bilan = { from: S.step, args: null, info: null, timer: 0 }; S.step = 'bilan' }
      setPhase('over', Object.assign({ ranking: ranking.slice(0, 8).map((x) => withAward(x, { name: x.p.name, color: x.p.color, score: x.score })) }, finale.phone))
      ranking.forEach((x, i) => { if (x.p.entry) toPhone(x.p.entry, withAward(x, { k: 'score', score: x.score, rank: rankAt(x, i) })) })
      recordPlay(r)
      // v1.14 (PROTOCOL 25.3) : comme le noyau (res.record), une survie jouée sous « Normale » n'envoie pas de record.
      if (S.meta.format === 'survival' && !paceSlowed()) saveRecord(r, finale.best)
      // §16.5 : la manche compte pour le classement de la soirée avant que le podium ne le montre.
      const scored = scoreSoiree(ranking, finale)
      if (S.bilan) {
        S.bilan.args = [ranking, result && result.reason, finale, scored]
        askReplay()
      } else showPodium(ranking, result && result.reason, finale, scored)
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
        r.debits.push({ entry, before, stake: line.stake })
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

    // v1.14 (PROTOCOL 25.2) : vrai si la rapidité publiée par meta est réglée sous son défaut (« Normale »). NOTE 2026-12 :
    //   PACE_KEY copie PACE.KEY du noyau, que l'hôte ne charge pas ; le défaut se lit dans l'option publiée.
    function paceSlowed() {
      const o = S.meta && S.meta.options ? S.meta.options[PACE_KEY] : null
      // Un mode hors de o.modes joue sans rapidité (noyau, paceOn) : la valeur gardée pour les autres n'y compte pas.
      if (!o || (Array.isArray(o.modes) && !o.modes.includes(S.variant))) return false
      return Boolean(S.options) && Number.isInteger(S.options[PACE_KEY]) && S.options[PACE_KEY] < o.default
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
      // v1.15 (§27.4) : un jeu qui donne des places dit lui-même l'égalité (deux premières places) ; le score n'y trie plus.
      const tie = Boolean(first && rows[1] && (first.place ? rows[1].place === first.place : rows[1].score === first.score && rows[1].out === first.out))
      const title = !first ? 'Manche terminée' : tie ? 'Égalité !' : isCrowd() ? 'Victoire des ' + first.p.name + ' !' : first.p.name + ' gagne !'
      const heading = el('h2', 'host-podium__title', title)
      if (first && !tie) heading.style.setProperty('--player', first.p.color)
      return heading
    }

    /*
     * v1.9 (décision 1, maquette tv-6) : le podium se pose sur la toile, aux couleurs et polices du jeu thémé, sans rien
     * d'Arcadian. Propre au jeu : le mode joué sous le titre, les titres de fin (a.award), les manches d'un match, l'or
     * que la manche a rapporté à chaque compte et les grades gagnés ; jamais de « points » pour un jeu thémé qui n'en
     * compte pas (scores tous nuls, ou match qui se lit en manches). Les jeux pixel gardent leurs points.
     */
    function showsPoints(rows) {
      if (!gameTheme()) return true
      if (S.meta.format === 'match') return false
      // NOTE 2026-12 (relecture) : un jeu qui mise classe par places, et son score n'en est que la clé de tri (Boom Royal
      // au Plateau : une puissance de 10 par place, d'où « 7000 points ») ; l'or du podium dit déjà ce que la manche vaut.
      // Une coopération ne mise jamais (meta.bets nul) et garde ses points.
      if (S.meta.bets) return false
      return rows.some((row) => row.score > 0)
    }

    // Or de la manche par place connectée : sauvegarde de fin (sendSaves) moins celle d'avant la mise ; grade gagné.
    function podiumGold(r) {
      const lines = []
      if (!r || !r.before) return lines
      for (const [entry, was] of r.before) {
        if (!S.saves.has(entry.rpid)) continue
        const now = profileOf(S.saves.get(entry.rpid))
        const gold = now.gold - was.gold
        if (gold !== 0 || now.grade > was.grade) lines.push({ entry, gold, grade: now.grade > was.grade ? now.grade : 0 })
      }
      return lines.sort((a, b) => b.gold - a.gold).slice(0, 4)
    }

    // scored : la manche a compté pour le classement de la soirée (§16.5), dont le bloc suit alors les résultats.
    // v1.10 (§20.7, B6) : liseré et fanion du camp d'une place de la manche (begin), qui garde sa couleur ; un robot
    // remplaçant (§20.8) en porte la marque.
    function markSide(node, p) {
      const r = S.round
      const line = r && r.cfg && r.cfg.players ? r.cfg.players[p.id] : null
      if (p.sub) node.classList.add('is-subbed')
      if (!r || !r.cfg || !r.cfg.sides || !line || (line.side !== 0 && line.side !== 1)) return
      node.classList.add('has-side')
      node.dataset.side = String(line.side)
      node.style.setProperty('--side', sideColors()[line.side])
      // NOTE 2026-12 : dans le nom, à sa suite ; ajouté à la colonne, il passait sous la marche et la faisait déborder.
      const name = node.querySelector('.host-podium__name, .host-podium__row-name')
      ;(name || node).append(flagIcon('host-podium__flag'))
    }

    function showPodium(ranking, reason, finale, scored) {
      ui.podium.textContent = ''
      const rows = ranking.map((x, i) => Object.assign({ rank: rankAt(x, i) }, x))
      notePodiumScene(rows, reason)
      const first = rows[0]
      const heading = podiumTitle(rows, finale)
      const points = showsPoints(rows)
      // §16.4 : le titre de fin sous le pseudo, déjà repassé par cleanAward ; sans titre, rien de plus qu'avant.
      const award = (row) => (row.award ? el('span', 'host-podium__award', row.award) : null)
      const score = (row) => (points ? el('span', 'host-podium__score', plural(row.score, 'point', 'points')) : null)

      const steps = [rows[1], rows[0], rows[2]].filter(Boolean).map((row) => {
        // Marche à la hauteur du rang (deux premiers ex aequo : deux marches de premier), jamais plus basse que la troisième.
        const col = el('div', 'host-podium__col host-podium__col--' + Math.min(3, row.rank) + (row.out ? ' is-out' : ''),
          portrait(row.p.entry, row.p.color, row.p.name),
          podiumSeat(row.p),
          el('span', 'host-podium__name', row.p.name),
          award(row),
          // §17.3 : en match, les manches gagnées font le classement ; elles passent avant les points.
          row.wins !== null && row.wins !== undefined ? el('span', 'host-podium__wins', plural(row.wins, 'manche gagnée', 'manches gagnées')) : null,
          score(row),
          el('div', 'host-podium__block', el('span', 'host-podium__rank', String(row.rank))))
        col.style.setProperty('--player', shown(row.p.color))
        // v1.12 (§22.3) : la bulle d'une émote se pose près de cette pastille.
        if (row.p.entry) col.dataset.key = row.p.entry.key
        markSide(col, row.p)
        return col
      })
      // v1.10 (§20.7) : podium par camp, le camp gagnant d'abord, avec ses manches ou son score ; égalité : aucun en tête.
      const sr = S.round && S.round.sideResult
      const camps = sr ? el('div', { class: 'host-podium__camps', role: 'group', 'aria-label': 'Équipes' }, [0, 1].map((s) => {
        const box = el('div', { class: 'host-podium__camp' + (sr.winner === s ? ' is-win' : ''), 'data-side': String(s) },
          flagIcon(), el('span', 'host-podium__camp-name', 'Équipe ' + (s + 1) + ' ' + TEAM_MARKS[s]),
          el('span', 'host-podium__camp-result', sr.winner === s ? 'Gagne' : sr.winner === null ? 'Égalité' : 'Perd'),
          sr.wins && S.meta.format === 'match' ? el('span', 'host-podium__camp-score', plural(sr.wins[s], 'manche', 'manches'))
            : sr.scores && points ? el('span', 'host-podium__camp-score', plural(sr.scores[s], 'point', 'points')) : null)
        box.style.setProperty('--side', sideColors()[s])
        return box
      })) : null
      const rest = el('ol', { class: 'host-podium__rest', start: 4, 'aria-label': 'Classement' }, rows.slice(3).map((row, i) => {
        const li = el('li', { class: 'host-podium__row' + (row.out ? ' is-out' : '') },
          el('span', 'host-podium__row-rank', rankText(row.rank)),
          // Le numéro entre dans la case du pseudo : la ligne garde ses trois colonnes (rang, pseudo, score).
          el('span', 'host-podium__row-name', podiumSeat(row.p), row.p.name, award(row)),
          points ? el('span', 'host-podium__row-score', String(row.score)) : null)
        li.style.setProperty('--player', shown(row.p.color))
        if (row.p.entry) li.dataset.key = row.p.entry.key
        markSide(li, row.p)
        li.style.animationDelay = (1.2 + i * 0.08).toFixed(2) + 's'
        return li
      }))
      const gold = podiumGold(S.round)
      const goldBox = gold.length ? el('section', { class: 'host-podium__gold', 'aria-label': 'Or de la partie' },
        el('h3', 'host-podium__side-title', 'Or de la partie'),
        el('ul', 'host-podium__gold-list', gold.map((g) => {
          const li = el('li', 'host-podium__gold-row' + (g.gold > 0 ? ' is-up' : g.gold < 0 ? ' is-down' : ''),
            el('span', 'host-podium__gold-name', g.entry.name),
            g.gold ? el('span', 'host-podium__gold-value', (g.gold > 0 ? '+' : '−') + Math.abs(g.gold) + ' or') : null,
            g.grade ? el('span', 'host-podium__grade', 'Grade ' + g.grade) : null)
          li.style.setProperty('--player', shown(g.entry.color))
          return li
        }))) : null
      // Sous le titre : le mode joué et sa forme (« Arcade · match en 3 manches gagnantes »).
      const sub = [S.meta.variantLabel, formatCaption(S.meta.format, S.meta.stages, matchRounds(S.meta))].filter(Boolean).join(' · ')
      const again = stepWanted('mises') ? 'Rejouer garde le mode et repasse par la mise.' : 'Rejouer garde le mode et les réglages.'
      // v1.10 (Q1-23) : sans base durable, la progression n'est pas promise au-delà du prochain redémarrage.
      const kept = S.meta.save && S.durable === false ? 'Progression gardée jusqu’au prochain redémarrage du serveur.'
        : S.meta.save && S.durable === true ? 'Progression gardée pour chaque joueur connecté avec Google.' : ''
      const actions = source.preview
        ? el('p', 'host-podium__hint', 'Nouvelle manche dans un instant…')
        : el('div', 'host-podium__foot',
          el('p', 'host-podium__hint', again),
          kept ? el('p', { class: 'host-podium__durable', 'data-durable': String(S.durable), text: kept }) : null,
          // NOTE 2026-12 (FIN-DE-SOIREE.md, 1) : « Terminer la soirée » s'y ajoute en dernier (placeEnd).
          ui.podiumActions = el('div', 'host-podium__actions',
            ui.podiumBack = button('Retour au salon', 'btn--lg', () => backToLobby()),
            // §12.3 : retour à la grille sans game null ; les téléphones gardent leur écran de fin jusqu'au jeu suivant.
            canSwitch() ? button('Changer de jeu', 'btn--lg', () => openGrid()) : null,
            ui.replay = button('Rejouer', 'btn--primary btn--lg', () => { autoFullscreen(); replay() })))
      ui.podium.append(
        el('div', 'host-podium__box',
          el('span', { class: 'eyebrow host-podium__eyebrow', text: reason === 'time' ? 'Temps écoulé' : S.meta.format === 'match' ? 'Fin du match' : 'Fin de la partie' }),
          heading, sub ? el('p', 'host-podium__sub', sub) : null, camps, finaleLines(finale),
          el('div', 'host-podium__main',
            rows.length > 3 ? el('div', 'host-podium__side host-podium__side--rank', el('h3', 'host-podium__side-title', 'Classement'), rest) : null,
            el('div', 'host-podium__stage', steps),
            goldBox || scored ? el('div', 'host-podium__side host-podium__side--gold', goldBox, scored ? soireeBoard() : null) : null),
          actions),
        // Une défaite commune ne se fête pas.
        first && finale.outcome !== 'lose' ? confetti(rows.slice(0, 3).map((row) => shown(row.p.color))) : null)
      ui.podium.classList.remove('hidden')
      if (source.preview) ui.podiumActions = null
      placeEnd()
      sceneSoon()
      syncCanvas()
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
      // §18 (v1.8) : « Rejouer » garde le mode. NOTE 2026-12 (v1.9, décision 5) : il ne repasse plus par les réglages
      // (trois écrans avant la revanche, audit des écrans) : seulement par les mises, si quelqu'un peut miser, car les
      // réponses ne valent que pour une manche ; sinon la manche repart tout de suite, avec les mêmes réglages.
      if (stepWanted('mises')) { S.step = 'mises'; return showLobby() }
      startRound()
    }

    /* ---------- Ralenti du coup décisif (v1.11, PROTOCOL §22.2) ---------- */

    // L'écran n'en juge que la forme du jeu ; le bac à sable tranche le reste (coup marqué, durée, fin sur un départ,
    // copie trop grosse) et répond none. Jamais en aperçu : le catalogue reboucle seul sur sa manche de robots.
    function replayRing() {
      const m = S.meta
      return Boolean(m && !source.preview
        && (m.mode === 'realtime' || m.mode === 'mixed') && (m.format === 'round' || m.format === 'match'))
    }

    function bilanWanted() {
      return Boolean(replayRing() && !S.bilan && S.frameState === 'ready')
    }

    function askReplay() {
      post('replay', { on: true })
      S.bilan.timer = later(() => finishBilan(true), BILAN_WAIT_MS)
      syncCanvas()
    }

    // Texte venu d'un code tiers : sans caractère de contrôle, 16 signes au plus (E16).
    const bilanLabel = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, BILAN_LABEL_MAX) : '')
    const relayPid = (p) => (p && p.entry && p.entry.kind === 'phone' && Number.isInteger(p.entry.rpid) ? p.entry.rpid : null)

    // Bac à sable → écran : { t: 'replay', state, who, by, label, n }, who et by en id de noyau. start pose le bandeau et
    // data.pre.replay (en pid du relais, null pour le jeu, un robot ou le siège local) ; none, end et diverged mènent au
    // podium. Un message hors de l'étape bilan, ou un second start, est ignoré.
    function onReplay(m) {
      const b = S.bilan
      if (!b || !b.args || !S.round || S.round.phase !== 'over') return
      if (m.state === 'start' && !b.info) {
        const who = roundPlayer(m.who)
        const by = m.by === null || m.by === undefined ? null : roundPlayer(m.by)
        if (!who) return finishBilan(true)
        const label = bilanLabel(m.label)
        b.info = { who, by, label, pre: { by: relayPid(by), who: relayPid(who), label } }
        cancel(b.timer)
        b.timer = later(() => finishBilan(true), BILAN_MAX_MS)
        renderBilan()
        retellPre()
      } else if (m.state === 'none' || m.state === 'end' || m.state === 'diverged') finishBilan(false)
    }

    // Bandeau « RALENTI » : le pseudo de l'auteur à sa couleur de manche (theme.players d'un jeu thémé), puis le label ;
    // un coup du jeu (by null) n'a pas d'auteur à nommer.
    function renderBilan() {
      const info = S.bilan && S.bilan.info
      if (!info) return
      const author = info.by
      ui.bilanWho.textContent = author ? author.name : ''
      ui.bilanWho.classList.toggle('hidden', !author)
      if (author) ui.bilan.style.setProperty('--player', author.color)
      else ui.bilan.style.removeProperty('--player')
      ui.bilanLabel.textContent = info.label
      ui.bilanLabel.classList.toggle('hidden', !info.label)
      ui.bilan.classList.remove('hidden')
      syncCanvas()
      ui.bilanSkip.focus({ preventScroll: true })
    }

    // Fin du ralenti, quelle qu'en soit la cause : l'étape d'avant revient, le podium se pose, sa musique part, et over
    // est redite sans replay. stop : le cadre rejoue peut-être encore (Passer, délai) et doit rendre la dernière image.
    function finishBilan(stop) {
      const b = S.bilan
      if (!b) return
      dropBilan(stop)
      const r = S.round
      if (!r || r.phase !== 'over' || !b.args) return
      showPodium(...b.args)
      refreshMusic()
      retellPre()
    }

    function dropBilan(stop) {
      const b = S.bilan
      if (!b) return
      S.bilan = null
      cancel(b.timer)
      if (S.step === 'bilan') S.step = b.from
      clearAim()
      if (stop) post('replay', { on: false })
      ui.bilan.classList.add('hidden')
      syncCanvas()
    }

    /* ---------- Émotes (v1.12, PROTOCOL §22.3) ---------- */

    // Hors manche seulement : accueil, étapes, banc, ralenti et podium (phases lobby et over, que le relais garde déjà) ;
    // jamais au décompte ni entre deux manches d'un match, qui restent en playing. Le surplus est ignoré sans réponse,
    // et rien ne part vers les téléphones : l'émote n'entre jamais dans la partie.
    function pickEmote(entry, v) {
      if (!Number.isInteger(v) || v < 0 || v >= EMOTE_NAMES.length || entry.kind !== 'phone' || source.preview) return
      if ((S.phase !== 'lobby' && S.phase !== 'over') || (S.round && S.round.phase !== 'over')) return
      const now = performance.now()
      if (S.emoteAt.has(entry.rpid) && now - S.emoteAt.get(entry.rpid) < EMOTE_GAP_MS) return
      S.emoteAt.set(entry.rpid, now)
      showEmote(entry, v)
      emoteSfx(entry)
    }

    // Place d'un téléphone : le rang de sa couleur, celui de son avatar dessiné (portrait) et de son son (§22.7).
    function placeOf(entry) {
      const i = COLORS().map((c) => String(c).toLowerCase()).indexOf(String(entry.color).toLowerCase())
      return i >= 0 ? i % 8 : Math.abs(Number(entry.rpid) || 0) % 8
    }

    // Une bulle par joueur : la nouvelle remplace la sienne. Image : l'art emote:<v> du jeu, sinon le pictogramme du SDK ;
    // introuvables tous deux, la bulle garde le pseudo.
    function showEmote(entry, v) {
      const old = S.bubbles.get(entry.rpid)
      if (old) { cancel(old.timer); old.node.remove() }
      const own = artOf('emote:' + v)
      const img = el('img', { class: 'host-emote__img', src: own || EMOTE_ICON + v, alt: '', width: 100, height: 100, decoding: 'async',
        referrerpolicy: 'no-referrer', 'data-sdk': own ? null : '1', onerror: () => {
          if (img.dataset.sdk) img.remove()
          else { img.dataset.sdk = '1'; img.src = EMOTE_ICON + v }
        } })
      const node = el('div', { class: 'host-emote', 'data-emote': String(v) }, img, el('span', 'host-emote__name', entry.name))
      node.style.setProperty('--player', entry.color)
      ui.emotes.append(node)
      placeEmote(node, entry)
      const timer = later(() => {
        node.remove()
        const now = S.bubbles.get(entry.rpid)
        if (now && now.node === node) S.bubbles.delete(entry.rpid)
      }, EMOTE_SHOW_MS)
      S.bubbles.set(entry.rpid, { node, timer })
    }

    // Près de la pastille du joueur sur la toile (salon, pied des étapes, podium), au-dessus, ou dessous si elle touche le
    // bandeau du haut. Sans pastille visible (ralenti, banc absent du podium) : une rangée au pied de la toile, une case
    // par place, pour que deux bulles ne se couvrent jamais. Mesures en px de toile (l'échelle de fitCanvas retirée).
    function placeEmote(node, entry) {
      const anchor = [...ui.canvas.querySelectorAll('[data-key="' + entry.key + '"]')].find((n) => n.getClientRects().length > 0)
      const box = ui.canvas.getBoundingClientRect()
      const w = ui.canvas.offsetWidth || CANVAS.W
      const h = ui.canvas.offsetHeight || CANVAS.H
      const k = box.width > 0 ? box.width / w : 0
      let x = w * 0.05 + (placeOf(entry) + 0.5) * (w * 0.9 / 8)
      let y = h * 0.84
      let below = false
      if (anchor && k > 0) {
        const a = anchor.getBoundingClientRect()
        x = (a.left + a.width / 2 - box.left) / k
        y = (a.top - box.top) / k
        if (y < h * 0.28) { y = (a.bottom - box.top) / k; below = true }
      }
      node.style.left = Math.max(w * 0.06, Math.min(w * 0.94, x)).toFixed(0) + 'px'
      node.style.top = Math.max(0, Math.min(h, y)).toFixed(0) + 'px'
      node.classList.toggle('is-below', below)
    }

    // Son court du jeu sous la bulle (sound emote, fichier décodé ou recette), à la hauteur de la place (§22.7) ; sans
    // lui, le silence dans un jeu thémé (§18.5), le blip du SDK ailleurs. Même garde que hostSfx avant le meta.
    function emoteSfx(entry) {
      const seat = kernelTables().SFX_SEAT
      const semis = Number((Array.isArray(seat) && seat.length === 8 ? seat : SFX_SEAT_DEFAULT)[placeOf(entry)]) || 0
      if (!S.meta && S.view === 'lobby' && S.card && S.card.render === 'flat') return
      const snd = S.meta && (S.view === 'lobby' || S.view === 'game') ? S.meta.sound : null
      const ga = S.gameAudio
      if (snd && ga) {
        const file = snd.files.emote
        if ((typeof file === 'string' && ga.hasFile(file)) || Object.hasOwn(snd.recipes, 'emote')) return ga.play('emote', semis)
      }
      if (themed()) return
      if (audio) audio.play('blip', semis)
    }

    /* ---------- Sélection du chef visible (v1.13, PROTOCOL §22.6) ---------- */

    // Chef → écran { k: 'aim', v } : l'indice de la tuile qu'il vise dans la liste de son étape (aimTargets, lue dans le
    // dernier data.pre dit, celui que voit son téléphone), −1 quand il n'en vise plus. Cadre à sa couleur et grossissement
    // de 8 % (feuille, .is-aimed), jusqu'au prochain aim, à un changement d'étape ou AIM_SHOW_MS sans aim. Aucun choix.
    function pickAim(entry, v) {
      if (!Number.isInteger(v) || v < -1 || v > 63 || source.preview) return
      if (S.phase !== 'lobby' && S.phase !== 'over') return
      const pre = S.phaseData && S.phaseData.pre
      clearAim()
      if (v < 0 || !pre) return
      const keys = aimTargets(pre, S.phase === 'over')
      const node = v < keys.length ? aimNode(keys[v], v) : null
      if (!node || !node.isConnected || !node.getClientRects().length) return
      node.classList.add('is-aimed')
      node.style.setProperty('--aim', entry.color || '')
      S.aim = { node, timer: later(clearAim, AIM_SHOW_MS) }
    }

    // Tuile de l'écran pour une clé de aimTargets ; i, sa place dans la liste (camps et mises sont rangés dans le même
    // ordre que leurs boutons). null si l'écran ne la montre pas.
    function aimNode(key, i) {
      const arg = key.slice(key.indexOf(':') + 1)
      const esc = (t) => (globalThis.CSS && typeof CSS.escape === 'function' ? CSS.escape(t) : t)
      switch (key.split(':')[0]) {
        case 'suivant': return ui.next
        case 'demarrer': return ui.start
        case 'passer': return ui.bilanSkip
        case 'rejouer': return ui.replay || null
        case 'salon': return ui.podiumBack || null
        case 'mode': return ui.variants.querySelector('[data-variant="' + esc(arg) + '"]')
        case 'camps': return ui.campSizes.querySelector('[data-teams="' + esc(arg) + '"]')
        // v1.14 (§23.1) : verrou des équipes et places de camps.order.
        case 'lock': return ui.campLock
        case 'seat': return ui.campCols.querySelector('[data-seat="' + esc(arg) + '"]')
        case 'preset': return ui.options.querySelector('[data-key="preset"]')
        case 'opt': return ui.options.querySelector('[data-key="' + esc(arg) + '"]')
        case 'bet': return ui.betSteps.children[i] || null
        case 'pot': return ui.potBtns.querySelector('[data-pot="' + esc(arg) + '"]')
        default: return null
      }
    }

    /* ---------- v1.14 : vue « Joueurs » (PROTOCOL §23.5, backlog n° 12 et 28, demande du propriétaire) ---------- */

    // Ouvre ou ferme le panneau ; fermé aussi par Échap, un clic dehors et un changement d'étape (setStep).
    function togglePlayers(on) {
      const open = on === undefined ? !S.playersOpen : Boolean(on)
      if (open && (S.view !== 'lobby' || !S.meta)) return
      S.playersOpen = open
      ui.playersTool.setAttribute('aria-expanded', open ? 'true' : 'false')
      ui.playersTool.setAttribute('aria-pressed', open ? 'true' : 'false')
      ui.playersView.classList.toggle('hidden', !open)
      if (open) { renderPlayersView(); ui.playersView.focus({ preventScroll: true }) }
    }

    // Une carte par place de la manche qui vient, puis le banc : pseudo à sa couleur, numéro, grade, or, victoires et
    // défaites, invité, robot et son niveau. La latence n'y est qu'en forme (n° 3), chiffrée dans l'infobulle.
    function renderPlayersView() {
      if (!S.playersOpen || !ui.playersList) return
      ui.playersList.textContent = ''
      const list = S.roster.filter((p) => !p.left && !benched(p)).concat(S.roster.filter((p) => benched(p)))
      for (const e of list) {
        const seat = seatNumber(e)
        const st = e.kind === 'phone' ? rttState(e) : null
        // NOTE 2026-12 (2.12.1, capture du propriétaire) : la couronne (absolue, reprise des cartes de l'accueil) couvrait
        //   le pseudo, la bouille et la pastille « R » d'un robot couvraient « Grade 1 · 0 or » et « Robot · niveau 3 », et
        //   le signe seul du lien (◆) traînait sans mot. La carte pose chaque chose dans sa case (bouille à gauche, pseudo
        //   puis couronne sur une ligne, faits dessous), et le lien se dit en mots à côté de son signe.
        const card = el('li', { class: 'host-roster-view__card' + (benched(e) ? ' is-wait' : ''), 'data-key': e.key, 'data-tip': 'player:' + e.key },
          // NOTE 2026-12 (2.12.1, mesure dans Edge) : couronne et numéro à côté du pseudo ne lui laissaient que 188 px sur
          //   289, et « MAXIMILIENNE » se cassait en « MAXIMILIENN / E ». Le numéro passe sous la bouille, la couronne
          //   devant « Chef de partie » : le pseudo a toute la ligne.
          el('span', 'host-roster-view__face', el('span', { 'aria-hidden': 'true' }, portrait(e, e.color)), seat ? seatBadge(seat) : null),
          el('span', 'host-roster-view__head', el('span', 'host-roster-view__name', e.name)),
          el('span', 'host-roster-view__facts', playerFacts(e, false).map((t) => el('span', 'host-roster-view__fact',
            t === 'Chef de partie' && e.rpid === S.chef ? el('span', { class: 'host-roster-view__chef', 'aria-hidden': 'true', text: '♛' }) : null, t)),
            st && st.q !== 'unknown' ? el('span', { class: 'host-roster-view__rtt', 'data-q': st.q, title: st.text, 'aria-label': st.text },
              rttBars(), el('span', null, rttWords(st.q) + ' · ' + st.short)) : null))
        card.style.setProperty('--player', shown(e.color))
        ui.playersList.append(card)
      }
      if (!list.length) ui.playersList.append(el('li', 'host-roster-view__empty', 'Personne pour l’instant : scannez le QR code.'))
      ui.playersNote.textContent = S.meta && S.meta.save ? '' : 'Ce jeu ne garde pas de progression.'
      ui.playersNote.classList.toggle('hidden', !ui.playersNote.textContent)
    }

    /* ---------- v1.14 : infobulles de l'écran (PROTOCOL §23.6, demande du propriétaire) ---------- */

    // Texte de SDK_TIPS avec {n}, {ms} et {via} remplacés.
    const sdkTip = (key, args) => String(SDK_TIPS[key] || '').replace(/\{(\w+)\}/g, (all, k) => (args && args[k] !== undefined ? String(args[k]) : ''))
    // Pas de survol sur un écran tactile (pointeur grossier) : la manette a sa pastille « ? ».
    const coarse = () => Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)

    // Contenu d'une infobulle : { title, lines, img } ; null si la clé ne dit rien ici.
    function tipContent(key, node) {
      const m = S.meta
      if (key === 'step:done' && node && node.dataset.step) return { title: STEP_LABELS[node.dataset.step], lines: [sdkTip('step:' + node.dataset.step), sdkTip('step:done')] }
      if (Object.hasOwn(SDK_TIPS, key) && !SDK_TIPS[key].includes('{')) return { title: '', lines: [sdkTip(key)] }
      const [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
      if (kind === 'opt' && m && m.options) {
        const [k, raw] = rest.split('=')
        const o = m.options[k]
        if (!o) return null
        // M15 : au tour par tour, l'infobulle dit les mots d'inTurns, comme la tuile.
        const info = optInfo(o, turnWords())
        const cur = S.options[k]
        const v = raw === undefined ? cur : o.type === 'range' ? Number(raw) : o.type === 'toggle' ? raw === 'true' : raw
        // NOTE 2026-12 (2.12.1, CLARTE) : une case d'un set dit son effet (hints[case]) et si elle est cochée ; avant, la
        //   phrase de la case n'était jamais montrée et « Valeur : Armé » ne disait pas ce qu'elle fait.
        const one = o.type === 'set' && raw !== undefined
        const on = one && (setCases(o, Number.isInteger(cur) ? cur : 0).includes(raw))
        const vh = o.type === 'set' ? (one ? info.hints[raw] || '' : '') : info.hints[String(v)] || ''
        const lines = [info.hint, one ? caseWord(o, raw) + (on ? ' : coché' : ' : pas coché') : (raw === undefined ? 'Valeur choisie : ' : 'Valeur : ') + optionWords(o, v), vh]
        return { title: o.label, lines: lines.filter(Boolean), img: artOf('opt:' + k + '=' + String(o.type === 'set' && raw === undefined ? '' : v)) }
      }
      if (kind === 'mode' && S.baseMeta) {
        const v = variantById(rest)
        if (!v) return null
        // Forme longue de la pastille avec la durée, puis le format seul : le but commun est déjà dans facts.long.
        const durs = S.baseMeta.durations
        const dur = durs ? durationText(durs[v.id] !== undefined ? durs[v.id] : durs.base) : ''
        const long = variantFacts(v).long + (dur ? ' · ' + dur : '')
        return { title: v.label, lines: [v.howto && v.howto.aim, long, v.bets ? 'Mises en or' : formatCaption(v.format, v.stages, v.rounds)].filter(Boolean) }
      }
      if (kind === 'player') {
        const e = S.roster.find((p) => p.key === rest)
        return e ? { title: e.name, lines: playerFacts(e, true) } : null
      }
      return null
    }

    // v1.14 (§23.5, §23.6) : ce qu'on sait d'une place, en mots ; ms : latence chiffrée (infobulle seulement, n° 3).
    function playerFacts(e, ms) {
      const out = []
      if (e.kind === 'bot') {
        out.push('Robot · niveau ' + clampInt(e.level || BOT_LEVEL.initial, BOT_LEVEL.min, BOT_LEVEL.max))
        if (e.fill) out.push(sdkTip('fill'))
        return out
      }
      if (e.kind === 'local') return ['Sur cet écran']
      if (e.kind === 'keys') return ['Au clavier']
      if (e.rpid === S.chef) out.push('Chef de partie')
      if (benched(e)) out.push('Au banc : joue la prochaine manche')
      if (S.meta && S.meta.save) {
        if (S.saves.has(e.rpid)) {
          const pr = profileOf(S.saves.get(e.rpid))
          // NOTE 2026-12 (2.12.1, clarté) : « 4 V · 2 D » ne se lisait pas ; les mots entiers.
          out.push('Grade ' + pr.grade + ' · ' + pr.gold.toLocaleString('fr-FR') + ' or', plural(pr.wins, 'victoire', 'victoires') + ' · ' + plural(pr.losses, 'défaite', 'défaites'))
        } else out.push('Invité · Pas de progression gardée')
      }
      if (e.away) out.push(sdkTip('away'))
      const t = e.on ? e.rtt : null
      if (ms && t) {
        const q = t.ms < RTT_GOOD_MS ? 'good' : t.ms < RTT_MID_MS ? 'fair' : 'poor'
        out.push(sdkTip('lat:' + q, { ms: t.ms, via: t.via === 'direct' ? ', lien direct' : '' }))
      }
      return out
    }

    // Ouvre l'infobulle de node ; at : { x, y } du pointeur dans la page, sinon sous l'élément (clavier).
    function showTip(node, at) {
      const key = node.dataset.tip
      const c = key ? tipContent(key, node) : null
      if (!c || (!c.lines.length && !c.title)) return hideTip()
      const tip = ui.tip
      tip.textContent = ''
      const img = picture(c.img || null, 'host-tip__img', 160, 160)
      tip.append(img ? el('span', { class: 'host-tip__art', 'aria-hidden': 'true' }, img) : '',
        c.title ? el('strong', 'host-tip__title', c.title) : '', ...c.lines.map((t) => el('span', 'host-tip__line', t)))
      tip.classList.remove('hidden')
      S.tip = { key, node, timer: 0 }
      node.setAttribute('aria-describedby', 'host-tip')
      const box = ui.canvas.getBoundingClientRect()
      const k = S.solo || !(box.width > 0) ? 1 : box.width / CANVAS.W
      const w = tip.offsetWidth || 0
      const h = tip.offsetHeight || 0
      let x, y
      if (at) { x = (at.x - box.left) / k + TIP_GAP_PX; y = (at.y - box.top) / k + TIP_GAP_PX }
      else { const r = node.getBoundingClientRect(); x = (r.left - box.left) / k; y = (r.bottom - box.top) / k + 8 }
      // Replié pour ne jamais sortir de la toile.
      if (x + w > CANVAS.W) x = at ? (at.x - box.left) / k - TIP_GAP_PX - w : CANVAS.W - w
      if (y + h > CANVAS.H) y = at ? (at.y - box.top) / k - TIP_GAP_PX - h : CANVAS.H - h
      tip.style.setProperty('left', Math.max(0, Math.round(x)) + 'px')
      tip.style.setProperty('top', Math.max(0, Math.round(y)) + 'px')
    }

    function hideTip() {
      const t = S.tip
      if (t) { cancel(t.timer); if (t.node) t.node.removeAttribute('aria-describedby') }
      S.tip = null
      if (ui.tip) ui.tip.classList.add('hidden')
    }

    // Survol de TIP_DELAY_MS sur un élément data-tip ; sortie : fermée. Focus au clavier : ouverte sous l'élément.
    function watchTips() {
      const target = (e) => (e.target && e.target.closest ? e.target.closest('[data-tip]') : null)
      ui.canvas.addEventListener('mouseover', (e) => {
        const node = target(e)
        if (!node || coarse() || (S.tip && S.tip.node === node)) return
        hideTip()
        const at = { x: e.clientX, y: e.clientY }
        S.tip = { key: node.dataset.tip, node: null, timer: later(() => { if (node.isConnected) showTip(node, at) }, TIP_DELAY_MS) }
      })
      ui.canvas.addEventListener('mouseout', (e) => {
        const node = target(e)
        if (!node || (e.relatedTarget && node.contains(e.relatedTarget))) return
        hideTip()
      })
      // NOTE 2026-12 (relecture) : au clavier seulement (:focus-visible) ; un clic de souris donne aussi le focus à un
      // bouton, et l'infobulle s'ouvrait alors sans délai sous chaque valeur cliquée. Sélecteur inconnu (jsdom) : ouverte.
      const keyboard = (t) => { try { return t.matches(':focus-visible') } catch { return true } }
      ui.canvas.addEventListener('focusin', (e) => { const node = target(e); if (node && keyboard(e.target)) showTip(node, null) })
      ui.canvas.addEventListener('focusout', () => hideTip())
    }

    function clearAim() {
      const a = S.aim
      if (!a) return
      S.aim = null
      cancel(a.timer)
      a.node.classList.remove('is-aimed')
      a.node.style.removeProperty('--aim')
    }

    /* ---------- Fin de soirée (v1.13, PROTOCOL §22.5) ---------- */

    // « Oui, terminer » : la fin part tout de suite (endSoiree). NOTE 2026-12 (FIN-DE-SOIREE.md, 2) : plus de cérémonie
    //   de 10 s suivie d'une seconde page ; ce qu'elle montrait (champion, podium cumulé, parties jouées) est relevé ICI,
    //   avant afterEnd qui vide la liste et le classement, puis posé par showEnded sur la page unique de fin. L'habillage
    //   du jeu et sa musique du podium sont relevés de même : showEnded efface S.meta.
    function askEndSoiree() {
      if (S.ending || S.ceremony) return
      S.endAsk = false
      stopAuto()
      clearAim()
      if (!source.preview) noteEnded()
      endSoiree('close')
    }

    function noteEnded() {
      const snd = S.meta && S.meta.sound
      S.ended = { box: S.games ? ceremonyBox(true) : null, theme: gameTheme(), title: S.meta ? String(S.meta.title) : '',
        music: Boolean(S.gameAudio && snd && snd.music && snd.music.podium) }
    }

    // DEPRECATED 2026-12 : fin de la cérémonie de 10 s, que plus rien n'ouvre (askEndSoiree) ; à retirer avec
    //   CEREMONY_MS et le garde S.ceremony après l'accord du propriétaire.
    function closeCeremony() {
      const c = S.ceremony
      if (!c) return
      S.ceremony = null
      cancel(c.timer)
      ui.ceremony.classList.add('hidden')
      ceremonyMusic(false)
      endSoiree('close')
    }

    // Le champion (premier du classement de la soirée, pseudo à sa couleur, avatar), le podium cumulé (trois premiers),
    // le nombre de parties. Un jeu foule ne classe personne : il ne reste alors que le nombre de parties.
    // final (2026-12) : le contenu de la page unique de fin, sans l'en-tête ni « Fermer maintenant » (showEnded les pose).
    function ceremonyBox(final) {
      const s = S.soiree
      const rows = s && s.rows.length ? s.rows.slice().sort((p, q) => q.points - p.points) : []
      const who = (row) => {
        const seat = S.roster.find((p) => p.key === row.key && !p.left) || null
        return { seat, name: (seat && seat.name) || row.name, color: (seat && seat.color) || row.color || '' }
      }
      const champ = rows.length ? who(rows[0]) : null
      const head = champ ? el('div', 'host-ceremony__champ', portrait(champ.seat, champ.color, champ.name),
        el('span', 'host-ceremony__crown', 'Champion de la soirée'), el('strong', 'host-ceremony__name', champ.name)) : null
      if (head && champ.color) head.style.setProperty('--player', champ.color)
      const podium = rows.length > 1 ? el('ol', 'host-ceremony__podium', rows.slice(0, 3).map((row, i) => {
        const p = who(row)
        const li = el('li', 'host-ceremony__step', el('span', 'host-ceremony__rank', rankText(i + 1)),
          el('span', 'host-ceremony__who', p.name), el('span', 'host-ceremony__points', plural(row.points, 'pt', 'pts')))
        if (p.color) li.style.setProperty('--player', p.color)
        return li
      })) : null
      const count = el('p', 'host-ceremony__count', plural(S.games, 'partie jouée', 'parties jouées') + ' ce soir')
      if (final) return [head, podium, count].filter(Boolean)
      ui.ceremonyClose = button('Fermer maintenant', 'btn--primary btn--lg', () => closeCeremony())
      return el('div', 'host-ceremony__box',
        el('span', { class: 'eyebrow host-ceremony__eyebrow', text: 'Fin de la soirée' }), head, podium,
        el('p', 'host-ceremony__count', plural(S.games, 'partie jouée', 'parties jouées') + ' ce soir'),
        el('div', 'host-ceremony__actions', ui.ceremonyClose))
    }

    // Musique de la cérémonie : celle du podium du jeu choisi s'il en livre une ; sinon le thème d'Arcadian, jamais dans
    // un jeu thémé (séparation du §18.5 : le silence plutôt qu'un son d'Arcadian).
    function ceremonyMusic(on) {
      const own = Boolean(S.gameAudio && S.meta && S.meta.sound && S.meta.sound.music && S.meta.sound.music.podium)
      if (own) return refreshMusic()
      if (!audio || (on && themed())) return
      audio.music(on ? 'fete' : 'aucune')
    }

    // Dernier téléphone parti (pl, après la grâce du relais) : une partie en cours s'arrête comme « Retour au salon »
    // (sauvegardes d'avant, mises rendues par endRound), l'écran revient seul à l'accueil, QR en grand et même code, et
    // se tait jusqu'à la prochaine arrivée. Le classement de la soirée reste. Jamais sur le téléphone qui héberge (son
    // siège local joue peut-être), en aperçu, pendant la fermeture ou la cérémonie.
    function checkEmpty() {
      if (!S.party || S.solo || source.preview || S.ending || S.ceremony || S.hushed || S.view === 'ended') return
      if (S.roster.some((p) => p.kind === 'phone' && !p.left)) return
      if (S.round) {
        if (S.round.phase !== 'over') post('stop')
        endRound()
      }
      if ((S.view === 'lobby' || S.view === 'game') && S.meta) {
        S.step = 'accueil'
        showLobby()
      }
      hush(true)
    }

    // Son suspendu : musique arrêtée, sons coupés. NOTE 2026-12 : WebAudio du noyau ne donne pas son AudioContext ;
    // suspend(on) n'est appelé que s'il l'expose (attente notée dans interfaces.md), sinon le silence passe par setMuted.
    function hush(on) {
      S.hushed = on
      for (const a of [audio].concat([...gameAudios.values()])) {
        if (!a) continue
        a.setMuted(on || S.muted)
        if (typeof a.suspend === 'function') { try { a.suspend(on) } catch { /* le silence suffit */ } }
      }
      refreshMusic()
    }

    /* ---------- Plantages suivis (v1.13, PROTOCOL §22.8) ---------- */

    // Un envoi par sorte et par chargement de page (crashSent, au niveau du module), sans identifiant ni texte d'erreur :
    // côté, famille du navigateur, version du site, sorte. Un échec d'envoi est oublié ; sans version x.y.z, rien ne part.
    function reportCrash(kind) {
      if (crashSent[kind]) return
      crashSent[kind] = true
      try {
        const conf = window.ARCADIAN || {}
        const v = String(conf.VERSION || (globalThis.ArcadianConfig || {}).VERSION || '')
        if (!SITE_VERSION.test(v) || typeof fetch !== 'function' || !api || typeof api.url !== 'function') return
        const body = JSON.stringify({ side: 'ecran', nav: navFamily(String(navigator.userAgent || '')), v, kind })
        // Corps en texte brut (type par défaut d'une chaîne) : pas de pré-vérification CORS, que keepalive supporte mal.
        fetch(api.url(CRASH_PATH), { method: 'POST', keepalive: true, credentials: 'omit', body })
          .catch(() => {})
      } catch { /* compter ne doit jamais gêner l'écran */ }
    }

    /* ---------- Réglages de l'écran (v1.10, PROTOCOL §21.5 : Q1-2, Q1-8, Q1-9, Q1-19) ---------- */

    // Panneau sur la toile, aux tailles de la toile ; il ne grandit pas au-delà de 150 % (shell.css) pour rester entier
    // à 200 %, puisque c'est de lui qu'on revient à 100 %.
    function buildSetup() {
      const N = ui.setupNodes = {}
      const toggle = (key, label, hint) => (N[key] = el('button', { class: 'host-setup__toggle', type: 'button', role: 'switch',
        'aria-checked': 'false', onclick: () => setScreen({ [key]: !S.screen[key] }) },
      el('span', 'host-setup__label', label), el('span', 'host-setup__hint', hint), el('span', { class: 'host-setup__switch', 'aria-hidden': 'true' })))
      const range = (key, label, write) => {
        const value = el('output', 'host-setup__value')
        const input = el('input', { class: 'host-setup__range', type: 'range', min: 0, max: 100, step: 10, 'aria-label': label,
          oninput: () => write(Number(input.value)) })
        N[key] = { input, value }
        return el('label', 'host-setup__row', el('span', 'host-setup__label', label), input, value)
      }
      const choice = (key, label, list) => {
        N[key] = list.map(([v, text]) => el('button', { class: 'host-setup__chip', type: 'button', 'aria-pressed': 'false',
          'data-v': String(v), onclick: () => setScreen({ [key]: v }) }, text))
        return el('div', { class: 'host-setup__row', role: 'group', 'aria-label': label }, el('span', 'host-setup__label', label),
          el('div', 'host-setup__chips', N[key]))
      }
      ui.setupMotionNote = el('p', 'host-setup__note hidden', 'Ton système demande moins de mouvement : secousses et flashs restent à 0 %.')
      ui.setupClose = button('Fermer', 'btn--primary btn--lg', () => closeSetup())
      ui.setup = el('div', { class: 'host-overlay host-setup hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Réglages de l’écran' },
        el('div', 'host-setup__box',
          el('h2', 'host-setup__title', 'Réglages de l’écran'),
          el('div', 'host-setup__cols',
            el('section', { class: 'host-setup__col', 'aria-label': 'Image' }, el('h3', 'host-setup__head', 'Image'),
              toggle('contrast', 'Couleurs contrastées', 'Des couleurs de joueurs que tous les yeux distinguent'),
              range('motion', 'Secousses et flashs', (v) => setScreen({ motion: v })), ui.setupMotionNote,
              choice('text', 'Taille du texte', TEXT_SIZES.map((v) => [v, v + ' %']))),
            el('section', { class: 'host-setup__col', 'aria-label': 'Son' }, el('h3', 'host-setup__head', 'Son'),
              BUS_LABELS.map(([k, label]) => range('vol-' + k, label, (v) => setScreen({ vol: Object.assign({}, S.screen.vol, { [k]: v }) }))),
              toggle('mono', 'Son mono', 'Pour un seul haut-parleur ou une barre de son'),
              choice('preset', 'Préréglage', SOUND_PRESETS))),
          // v1.10 (Q1-16) : « Seul cet écran pilote » ; une case de l'écran, jamais une clé d'un téléphone (§21.4).
          el('div', 'host-setup__actions',
            toggle('solo', 'Seul cet écran pilote', 'Les téléphones voient les choix sans les changer'), farSwitch(), ui.setupClose)))
    }

    function renderSetup() {
      const N = ui.setupNodes
      if (!N) return
      for (const key of ['contrast', 'mono', 'solo']) N[key].setAttribute('aria-checked', String(Boolean(S.screen[key])))
      // La case n'a de sens que face à un relais qui connaît les écrans (room.feat).
      if (ui.farToggle) {
        ui.farToggle.setAttribute('aria-checked', String(farAllowed()))
        ui.farToggle.classList.toggle('hidden', !far.feat)
      }
      const reduced = reducedMotion()
      const motion = reduced ? 0 : S.screen.motion
      N.motion.input.value = String(motion)
      N.motion.input.disabled = reduced
      N.motion.value.textContent = motion + ' %'
      ui.setupMotionNote.classList.toggle('hidden', !reduced)
      for (const [k] of BUS_LABELS) { const n = N['vol-' + k]; n.input.value = String(S.screen.vol[k]); n.value.textContent = S.screen.vol[k] + ' %' }
      for (const key of ['text', 'preset']) for (const b of N[key]) b.setAttribute('aria-pressed', String(b.dataset.v === String(S.screen[key])))
    }

    // En pleine manche, le panneau couvre le jeu : la manche se met d'abord en pause, et « Reprendre » reste à l'écran.
    function openSetup() {
      // v1.10 (Q1-17) : un décompte de reprise en cours s'arrête aussi (holdRound).
      if (S.round && S.round.phase === 'playing' && (!S.paused || S.resumeTimer)) holdRound(null)
      ui.setup.classList.remove('hidden')
      renderSetup()
      syncCanvas()
      updateTools()
      ui.setupClose.focus()
    }

    function closeSetup() {
      if (ui.setup.classList.contains('hidden')) return
      ui.setup.classList.add('hidden')
      syncCanvas()
      updateTools()
      if (S.paused && !ui.pause.classList.contains('hidden')) ui.resume.focus()
    }

    function setScreen(patch) {
      S.screen = Object.assign({}, S.screen, patch)
      writeScreen(S.screen)
      applyScreen()
      // Le salon se recolore ; les téléphones reçoivent la table à la phase suivante (reprise de la pause comprise).
      if ('contrast' in patch && (S.view === 'lobby' || S.view === 'party')) renderPlayers()
      // v1.10 (Q1-16) : le chef disparaît ou revient (electChef), data.pre.solo repart aux téléphones.
      else if ('solo' in patch) renderPlayers()
    }

    function reducedQuery() {
      if (S.reduceMq === undefined) {
        try { S.reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null } catch { S.reduceMq = null }
      }
      return S.reduceMq
    }
    const reducedMotion = () => Boolean(reducedQuery() && reducedQuery().matches)

    // Ce que reçoivent le noyau (begin et { t: 'cfg' }) : motion 0 à 1, textScale 1 à 2, volumes en 0 à 1.
    function screenCfg() {
      const sc = S.screen
      const vol = Object.fromEntries(BUS_LABELS.map(([k]) => [k, sc.vol[k] / 100]))
      return { motion: reducedMotion() ? 0 : sc.motion / 100, contrast: sc.contrast, textScale: sc.text / 100, mix: { vol, mono: sc.mono, preset: sc.preset } }
    }

    function applyScreen() {
      const c = screenCfg()
      if (ui.canvas) ui.canvas.style.setProperty('--ts', String(c.textScale))
      // Feuille : sans animation décorative à 0 % (salon, podium, confettis) ; data-contrast pour les pastilles.
      root.dataset.motion = c.motion > 0 ? 'on' : 'off'
      root.dataset.contrast = S.screen.contrast ? 'on' : 'off'
      for (const a of allAudios()) mixAudio(a)
      post('cfg', c)
      renderSetup()
      fitCanvas()
    }

    /*
     * Son de l'écran (Q1-9) : bus, mono et préréglage passent par setMix du noyau ; suspend, resume et state servent à
     * l'onglet caché et à la pastille. Chaque appel n'a lieu que si le noyau chargé le connaît : un noyau d'avant garde
     * le son d'avant (interfaces.md, hote-ecran).
     */
    const allAudios = () => [audio, ...gameAudios.values()].filter(Boolean)
    const callAudio = (a, name, arg) => { if (a && typeof a[name] === 'function') { try { return a[name](arg) } catch { return null } } return null }
    const mixAudio = (a) => callAudio(a, 'setMix', screenCfg().mix)
    const suspendAudio = () => { for (const a of allAudios()) callAudio(a, 'suspend') }
    const resumeAudio = () => { for (const a of allAudios()) callAudio(a, 'resume') }

    // Pastille montrée tant qu'un contexte reste suspendu (ou qu'aucun geste n'a encore eu lieu sur une page qui a du
    // son à jouer), son non coupé, onglet visible ; jamais dans l'aperçu du Studio, où l'on clique de toute façon.
    function checkSound() {
      if (!ui.soundPill || S.destroyed) return
      // Un contexte qui dit son état fait foi (un navigateur peut laisser jouer sans geste un site qu'il connaît) ; sans
      // contexte né ou sans state() au noyau, seule l'absence de geste sur une page qui a du son à jouer compte.
      const states = allAudios().map((a) => callAudio(a, 'state')).filter((x) => typeof x === 'string')
      const act = navigator.userActivation
      const blocked = states.length ? states.includes('suspended') : Boolean(act && !act.hasBeenActive && S.gameAudio)
      ui.soundPill.classList.toggle('hidden', !(blocked && !S.muted && document.visibilityState === 'visible' && !source.preview))
    }

    /* ---------- Raccourcis de l'écran et outils ---------- */

    // NOTE 2026-11 : plus aucun joueur au clavier (PROTOCOL §9.5). Restent les raccourcis de celui qui tient l'écran :
    // Échap ou P met en pause, M coupe le son, Entrée démarre depuis le salon.
    const typing = (t) => Boolean(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))

    function onKeyDown(e) {
      // §23.7.7, 3 : la vue regard ne pilote rien ; Échap garde son rôle du navigateur (sortie du plein écran).
      if (R) return
      // Une touche, même Ctrl ou Alt, fait revenir les boutons effacés : celui qui tient l'écran les cherche peut-être.
      wakeChrome()
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // v1.10 (§21.5) : réglages ouverts, Échap les ferme sans reprendre la manche ; les autres raccourcis attendent.
      if (ui.setup && !ui.setup.classList.contains('hidden')) {
        if (e.code === 'Escape') { e.preventDefault(); closeSetup() }
        return
      }
      // NOTE 2026-12 (demande du propriétaire) : Échap referme le QR agrandi, avant tout autre raccourci du salon.
      if (S.qrOpen && ui.join.classList.contains('is-open')) {
        if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) toggleQr() }
        return
      }
      // v1.14 (§23.5, §23.6) : Échap ferme d'abord le panneau « Joueurs », puis l'infobulle ouverte.
      if (e.code === 'Escape' && S.playersOpen) { e.preventDefault(); togglePlayers(false); ui.playersTool.focus(); return }
      if (e.code === 'Escape' && S.tip && S.tip.node) { e.preventDefault(); hideTip(); return }
      // NOTE 2026-12 (2.12.1, D1) : à l'étape Persos, le siège qui a le clavier choisit dans sa carte (← →, A, Espace ou
      //   Entrée, Échap ou Retour arrière) ; ce que les cartes ne prennent pas reste aux raccourcis du salon plus bas.
      if (ui.cards && ui.cards.handleKey(e)) return
      const r = S.round
      // NOTE 2026-11 : P tapé dans le champ de saisie du siège local (§13.2) est une lettre, pas une pause.
      // NOTE 2026-12 (2.12.1, D3) : P se lit par la lettre imprimée (KEYBOARD.pause du noyau), comme les touches du jeu.
      if (r && r.phase === 'playing' && (e.code === 'Escape' || (String(e.key).toLowerCase() === 'p' && !typing(e.target)))) {
        e.preventDefault()
        if (!e.repeat) togglePause()
        return
      }
      // §15.4 : Échap annule le départ automatique (Entrée, plus bas, démarre sans attendre).
      if (e.code === 'Escape' && S.autoTimer) { e.preventDefault(); return holdAuto() }
      // v1.11 (§22.2) : Échap ou Entrée passent le ralenti, comme son bouton (qui a le focus et le reçoit sinon).
      if (S.bilan && S.bilan.info && (e.code === 'Escape' || ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target !== ui.bilanSkip))) {
        e.preventDefault()
        if (!e.repeat) finishBilan(true)
        return
      }
      if (typing(e.target)) return
      if (e.code === 'KeyM' && !e.repeat) return toggleMute()
      // v1.13 (§22.5) : pendant la cérémonie, Échap ferme tout de suite ; Entrée ne relance rien dessous.
      if (S.ceremony) {
        if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); closeCeremony() }
        return
      }
      if (lobbyKey(e)) return
      // Entrée démarre depuis le salon tant qu'aucun bouton n'a le focus (sinon c'est ce bouton qu'Entrée active).
      // §18 (v1.8) : avant la dernière étape de l'avant-partie, Entrée vaut « Suivant ».
      // v1.14 (n° 50) : après un saut, le focus est sur le titre de l'étape ; Entrée y vaut toujours « Suivant ».
      const onBody = e.target === document.body || e.target === root || e.target === ui.stepTitle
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

    /*
     * v1.14 (demande du propriétaire : « quand on clique sur les numéros des modes ça devrait nous faire revenir en
     * arrière… cherche-en des dizaines ») : raccourcis d'un jeu vidéo au salon d'un jeu chargé, jamais pendant une
     * saisie. Chiffres : aller à l'étape de ce numéro (jumpStep) ; Retour arrière, Échap (après le départ automatique, le
     * QR, « Joueurs » et l'infobulle), touche Précédent d'une télécommande ou Page précédente : étape d'avant (n° 47) ; Page suivante ou Suivant : étape d'après, jamais le départ ; Début :
     * l'accueil ; Fin : l'étape la plus avancée ; J : « Joueurs » ; Q : le QR code ; F : plein écran ; H : la liste.
     * Rend vrai si la touche a servi.
     */
    function lobbyKey(e) {
      if (S.view !== 'lobby' || !S.meta || source.preview || S.round || S.bilan) return false
      const list = PRE_STEPS.filter(stepWanted)
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
      const act = digit ? (list[digit[1] - 1] ? () => jumpStep(list[digit[1] - 1]) : null)
        : e.code === 'Backspace' || e.code === 'BrowserBack' || e.code === 'PageUp' || (e.code === 'Escape' && S.step !== 'accueil') ? () => moveStep(-1)
          : (e.code === 'PageDown' || e.code === 'BrowserForward') && S.step !== 'pret' ? () => moveStep(1)
            : e.code === 'Home' ? () => jumpStep('accueil')
              : e.code === 'End' ? () => jumpStep(farStep())
                : e.code === 'KeyJ' ? () => togglePlayers()
                  // NOTE 2026-12 (2.12.1, D7) : à l'étape Persos, Q est la gauche du clavier ; le bouton du QR reste.
                  : e.code === 'KeyQ' && S.step !== 'accueil' && S.step !== 'persos' ? () => toggleQr()
                    : e.code === 'KeyF' ? () => toggleFullscreen()
                      : e.code === 'KeyH' ? () => toast('Raccourcis : 1 à ' + list.length + ' pour aller à une étape, Échap ou Retour arrière pour reculer, '
                        + 'Fin pour l’étape la plus avancée, J les joueurs, Q le QR code, F le plein écran, M le son.')
                        : null
      if (!act) return false
      e.preventDefault()
      if (!e.repeat) act()
      return true
    }

    // v1.10 (Q1-9) : onglet caché, contextes audio suspendus, même au salon et au podium (une musique qui joue dans un
    // onglet oublié) ; revenu, ils reprennent et la pastille du son dit s'il faut encore un toucher.
    function onVisibility() {
      // v1.10 (Q1-17) : holdRound arrête aussi un décompte de reprise, qui finirait la pause dans un onglet caché.
      if (document.visibilityState === 'hidden') { holdRound(null); suspendAudio() }
      else { keepAwake(); resumeAudio() }
      checkSound()
    }

    function renderAidTool() {
      if (!ui.aidTool) return
      const aids = Boolean(S.meta && S.meta.aids && !isCrowd())
      ui.aidTool.classList.toggle('hidden', !aids || (!S.aidAuto && !between()))
      ui.aidTool.disabled = !between()
      // NOTE 2026-12 (2.12, débordements n° 7 et 24) : libellé fixe et court, l'état passe par aria-pressed (vert quand il
      //   est mis) et le title, comme « Plein écran » ; « Équilibrage auto : non » (374 px) poussait les étapes du bandeau
      //   sur le titre du jeu, et la barre d'une manche hors d'un téléphone de 360 px.
      // La coche dit l'état sans la couleur seule (backlog n° 36).
      ui.aidTool.textContent = (S.aidAuto ? '✓ ' : '') + 'Équilibrage'
      ui.aidTool.title = 'Équilibrage auto : ' + (S.aidAuto ? 'oui' : 'non') + '. Après chaque manche, le gagnant perd un cran d’aide et les autres en gagnent un'
      ui.aidTool.setAttribute('aria-pressed', String(S.aidAuto))
    }

    function updateTools() {
      if (!ui.pauseTool) return
      renderAidTool()
      // NOTE 2026-12 (clavier) : updateTools suit chaque changement de vue ; le salon d'un jeu s'ouvre après son
      //   chargement, et « + Joueur au clavier » (refusé sur la grille) doit alors paraître sans attendre un arrivant.
      renderKeysUi()
      ui.pauseTool.classList.toggle('hidden', !(S.round && S.round.phase === 'playing'))
      ui.pauseTool.textContent = S.paused ? 'Reprendre' : 'Pause'
      ui.muteTool.textContent = S.muted ? 'Son coupé' : 'Son'
      ui.muteTool.setAttribute('aria-pressed', String(S.muted))
      // NOTE 2026-12 : libellé fixe, l'état passe par aria-pressed ; « Quitter le plein écran » faisait déborder le bandeau
      //   de l'accueil (environ 1 808 px pour 1 728).
      ui.fullTool.textContent = 'Plein écran'
      ui.fullTool.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)))
      ui.fullTool.title = document.fullscreenElement ? 'Quitter le plein écran' : 'Passer en plein écran'
      ui.fullTool.classList.toggle('hidden', !document.fullscreenEnabled)
      ui.setupTool.setAttribute('aria-expanded', String(!ui.setup.classList.contains('hidden')))
      // Salon, pause et podium gardent boutons et curseur ; en jeu (reprise comprise), le délai d'effacement repart.
      if (S.round && S.round.phase === 'playing' && !S.paused) { if (root.dataset.idle !== 'yes') wakeChrome() }
      else { cancel(S.idleTimer); root.dataset.idle = 'no' }
    }

    function toggleMute() {
      S.muted = !S.muted
      store.set('muted', S.muted)
      if (audio) audio.setMuted(S.muted || S.hushed)
      for (const a of gameAudios.values()) a.setMuted(S.muted || S.hushed)
      post('mute', { on: S.muted })
      updateTools()
      checkSound()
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

    /* ---------- Écran distant, côté hôte (PROTOCOL §23.7.5 et §23.7.6, v1.14) ---------- */

    // Interrupteur du site (ARCADIAN.SCREENS, web/js/config.js) : éteint, l'écran ne déclare rien, ne bâtit aucune scène et
    // n'offre pas la case. Une soirée seulement ; jamais l'aperçu ni la vue regard elle-même.
    function screensWanted() {
      return Boolean(window.ARCADIAN && window.ARCADIAN.SCREENS === true) && !R && !source.preview && S.party
    }
    // « Écrans distants permis » : réglage de cet écran (localStorage arcadian.host.screens), permis par défaut.
    const farAllowed = () => store.get('screens') !== false

    function farSwitch() {
      if (!screensWanted()) return null
      ui.farToggle = el('button', { class: 'host-setup__toggle', type: 'button', role: 'switch', 'aria-checked': String(farAllowed()),
        onclick: () => setFarAllowed(!farAllowed()) },
      el('span', 'host-setup__label', 'Écrans distants permis'),
      el('span', 'host-setup__hint', 'Un joueur peut suivre la partie sur un autre écran de son compte'),
      el('span', { class: 'host-setup__switch', 'aria-hidden': 'true' }))
      return ui.farToggle
    }

    // Refus : le relais ferme chaque écran (closed_by_host) et le dit aux manettes ; la permission rouvre les passes.
    function setFarAllowed(on) {
      store.set('screens', on)
      if (far.feat) send({ t: 'scr', on })
      if (!on) far.sids.clear()
      renderFar()
      renderSetup()
    }

    // À chaque room : feat dit si le relais connaît les écrans (sinon l'écran se tait, relais 2.11) ; la liste repart des
    // scr que le relais redit après room, et le refus ou la permission de cet écran lui est redit.
    function farRoom(msg) {
      far.feat = screensWanted() && Array.isArray(msg.feat) && msg.feat.includes('scr')
      far.keys = far.feat && msg.feat.includes('key')
      far.sids.clear()
      far.sent = ''
      if (far.feat) send({ t: 'scr', on: farAllowed() })
      renderFar()
    }

    // { t: 'scr', sid, pid, on } : un écran ouvert sur la place pid reçoit aussitôt la scène entière, à lui seul.
    function onFarScr(msg) {
      if (!far.feat || !isSid(msg.sid)) return
      if (msg.on === true && Number.isInteger(msg.pid) && msg.pid >= 0 && msg.pid < SCREEN_PID_BASE) {
        far.sids.set(msg.sid, msg.pid)
        sendScene(msg.sid)
      } else { farKeyDrop(msg.sid); far.sids.delete(msg.sid) }
      renderFar()
    }

    // Une place suivie par un écran distant : sur l'hôte, d'après scr ; sur la vue, d'après le drapeau 16 de la scène.
    const farOf = (entry) => Boolean(entry && entry.kind === 'phone' && (R ? entry.far : [...far.sids.values()].includes(entry.rpid)))

    // Pastille « Vu à distance : n » dans le bandeau (sur la toile hors manche) ; icônes des cartes au salon et à la grille.
    function renderFar() {
      if (!ui.top || R) return
      if (!ui.farPill) {
        ui.farPill = el('span', { class: 'host-top__event host-far-pill hidden', role: 'status' })
        ui.top.insertBefore(ui.farPill, ui.top.querySelector('.host-tools'))
      }
      const n = far.sids.size
      ui.farPill.textContent = n ? 'Vu à distance : ' + n : ''
      ui.farPill.classList.toggle('hidden', !n)
      if (S.view === 'lobby' || S.view === 'party') renderPlayers()
    }

    function sceneSoon() {
      if (!far.feat || !far.sids.size || far.timer) return
      far.timer = later(() => { far.timer = 0; sendScene() }, SCENE_WAIT_MS)
    }

    // sid : la scène entière à ce seul écran (scr on) ; sinon à tous, seulement si elle a changé.
    function sendScene(sid) {
      if (!far.feat || !far.sids.size) return
      const d = sceneText()
      if (!d) return
      if (sid !== undefined) return send({ t: 'scene', d, sid })
      if (d === far.sent) return
      far.sent = d
      send({ t: 'scene', d })
    }

    const utf8Bytes = (text) => (typeof TextEncoder === 'function' ? new TextEncoder().encode(text).length : unescape(encodeURIComponent(text)).length)
    // Clé d'une place dans la scène (§23.7.6) : 'p' + pid du relais, 'b' + numéro de robot, 'l' siège local.
    const sceneKey = (entry) => (entry.kind === 'phone' ? 'p' + entry.rpid : entry.kind === 'bot' ? 'b' + String(entry.key).slice(1) : entry.kind === 'keys' ? 'k' : 'l')
    const sceneView = () => {
      if (S.view === 'party') return 'grille'
      if (S.view === 'loading') return 'chargement'
      if (S.view === 'lobby') return 'salon'
      if (S.view === 'game') return ui.podium && !ui.podium.classList.contains('hidden') ? 'podium' : 'manche'
      return 'erreur'
    }

    // État complet du moment (§23.7.6), jamais une différence. Rien ici de ce qui ne doit pas sortir de l'écran : ni code
    // de salle, ni adresse, ni QR, ni secret, ni compte, ni sauvegarde, ni écran privé, ni réglage propre à cet écran.
    function sceneOf() {
      const text = (v, n) => (typeof v === 'string' && v ? v.slice(0, n) : null)
      const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#ffffff')
      const card = validCard(S.card) && /^[a-z0-9-]{2,40}$/.test(String(S.card.slug)) ? S.card : null
      const roster = S.roster.slice(0, 16).map((e) => {
        const pid = e.kind === 'phone' ? e.rpid : null
        const follow = pid !== null ? S.follow.get(pid) : undefined
        const flags = (pid !== null && S.ready.has(pid) ? 1 : 0) | (pid !== null && pid === S.chef ? 2 : 0) | (benched(e) ? 4 : 0)
          | (e.kind === 'phone' && !e.on ? 8 : 0) | (farOf(e) ? 16 : 0) | (e.left ? 32 : 0) | (follow === true ? 64 : 0)
          | (follow === false ? 128 : 0) | (e.fill ? 256 : 0)
        const level = e.kind === 'bot' && Number.isInteger(e.level) ? Math.max(0, Math.min(5, e.level)) : 0
        const avatar = typeof e.avatar === 'string' && /^[0-9a-f-]{36}$/i.test(e.avatar) ? e.avatar : null
        return [sceneKey(e), seatNumber(e), String(e.name || '').slice(0, 12), color(shown(e.color)), e.kind === 'bot' ? 1 : e.kind === 'local' ? 2 : e.kind === 'keys' ? 3 : 0, flags, level, avatar]
      })
      const soireeKeyOf = (k) => (k === 'local' ? 'l' : String(k).replace(/^r/, 'p'))
      const s = S.soiree
      const soiree = s && s.rows.length ? { rows: s.rows.slice().sort((a, b) => b.points - a.points).slice(0, 8)
        .map((r) => [soireeKeyOf(r.key), String(r.name || '').slice(0, 12), color(r.color), Math.max(0, Math.round(r.points) || 0)]), rounds: s.rounds || 0 } : null
      const scene = { v: 1, view: sceneView(),
        game: card ? { slug: card.slug, title: String(card.title).slice(0, 48), src: S.official ? 'site' : 'api', variant: text(S.variant, 40) } : null,
        roster, aim: -1, optHint: text(S.optHint, 60), presetId: text(S.presetId, 60), cast: sceneCast(),
        fairNote: S.fairNote ? text(S.fairNote.text, 60) : null, panel: null, soiree,
        podium: sceneView() === 'podium' && far.podium ? far.podium : null,
        fx: { emotes: [], pause: null, count: null, auto: S.autoTimer ? Math.max(0, Math.min(9, S.autoLeft || 0)) : null, banner: S.paused ? 'Pause' : null } }
      return scene
    }

    // Sérialisée à 6 000 octets au plus : ce qui déborde part d'abord du bas (avatars, classement de la soirée, places).
    function sceneText() {
      const scene = sceneOf()
      let d = JSON.stringify(scene)
      const cuts = [() => { for (const r of scene.roster) r[7] = null }, () => { scene.soiree = null },
        () => { if (scene.podium) scene.podium.rows = scene.podium.rows.slice(0, 8) }, () => { scene.roster = scene.roster.slice(0, 8) }]
      for (const cut of cuts) {
        if (utf8Bytes(d) <= SCENE_MAX_BYTES) break
        cut()
        d = JSON.stringify(scene)
      }
      return utf8Bytes(d) <= SCENE_MAX_BYTES ? d : ''
    }

    // Podium tel que l'écran le montre (showPodium), relevé pour la scène : [clé, rang, score, titre, manches, sorti, camp].
    function notePodiumScene(rows, reason) {
      far.podium = { rows: rows.slice(0, 16).map((row) => {
        const e = row.p && row.p.entry
        const side = e ? entrySide(e) : undefined
        return [e ? sceneKey(e) : 'b0', row.rank, Number.isFinite(row.score) ? Math.round(row.score) : 0,
          typeof row.award === 'string' ? row.award.slice(0, AWARD_MAX) : null, Number.isInteger(row.wins) ? row.wins : 0,
          row.out ? 1 : 0, side === 0 || side === 1 ? side : -1]
      }), reason: typeof reason === 'string' ? reason.slice(0, 16) : null, pot: null, ceremony: false }
    }

    /* ---------- Écran distant, côté vue : mode regard (PROTOCOL §23.7.7, v1.14) ---------- */

    // Textes des fins de vie (ED §2.4), par raison du bye du relais.
    const REGARD_BYE = {
      seat_left: 'Ta place dans la partie est libérée. Cet écran se ferme.', kicked: 'L’hôte t’a retiré de la partie.',
      ended: 'La soirée est terminée.', host_left: 'L’écran de l’hôte s’est fermé.', replaced: 'Cet affichage a été repris par un autre écran.',
      closed: 'Écran fermé depuis ta manette.', closed_by_host: 'L’hôte a fermé les écrans distants.',
      signed_out: 'Ta manette s’est déconnectée de Google.', erased: 'Tes données de joueur ont été effacées.',
    }
    const REGARD_REFUSED = {
      SCREEN_OFF: 'L’hôte n’autorise pas les écrans distants pour cette soirée.', FULL: 'Trop d’écrans suivent déjà cette soirée.',
      BUSY: 'Le serveur est trop chargé pour un écran de plus. Réessaie dans un moment.',
    }
    // Reprise après NO_SCREEN : nouveaux essais à 3, 6, 12 puis toutes les 15 s, pendant 2 min, puis retour à la porte.
    const REGARD_RETRY_MS = [3000, 6000, 12000, 15000]
    const REGARD_RETRY_FOR_MS = 120000
    const plainText = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n) : '')
    // data-leave : la page visée, lisible par les suites (jsdom ne navigue pas).
    function leaveTo(path) {
      S.leaving = true
      root.dataset.leave = path
      window.location.replace(path)
    }

    // Entrée de la vue : { pass, h } posé par la porte ou le bandeau du site, lu puis effacé ; rien : retour à la porte.
    // Aucune salle, aucun siège local, aucun bac à sable de manche ; la toile et les outils de l'hôte sont inertes.
    function startRegard() {
      sinks.shut = true
      let entry = null
      try {
        entry = JSON.parse(window.sessionStorage.getItem(ECRAN_ENTRY_KEY))
        window.sessionStorage.removeItem(ECRAN_ENTRY_KEY)
      } catch { entry = null }
      const pass = entry && typeof entry.pass === 'string' && /^[A-Za-z0-9_-]{43}$/.test(entry.pass) ? entry.pass : ''
      if (!pass) return leaveTo(ECRAN_DOOR)
      R.pass = pass
      R.h = typeof entry.h === 'string' && /^[0-9a-f]{16}$/.test(entry.h) ? entry.h : ''
      root.classList.add('host--regard')
      root.dataset.regard = 'on'
      ui.canvas.setAttribute('inert', '')
      const tools = ui.top.querySelector('.host-tools')
      if (tools) { tools.setAttribute('inert', ''); tools.classList.add('hidden') }
      ui.stage.setAttribute('inert', '')
      buildRegardChrome()
      ui.loadingText.textContent = 'Synchro…'
      setView('loading')
    }

    // Voile (le clic débloque le son et demande le plein écran), badge du coin et cartouche à la place du QR.
    function buildRegardChrome() {
      ui.regardVeil = el('button', { class: 'host-regard__veil', type: 'button', onclick: () => openRegard() },
        el('strong', 'host-regard__veil-title', 'Écran de la partie'),
        el('span', 'host-regard__veil-text', 'Touche ou clique pour lancer l’image et le son.'))
      ui.regardName = el('span', 'host-regard__name', 'Écran distant')
      ui.regardSound = button('Son', 'btn--sm', () => regardMute(!S.muted))
      ui.regardBadge = el('div', { class: 'host-regard__badge', role: 'group', 'aria-label': 'Écran distant' }, ui.regardName,
        ui.regardSound, button('Plein écran', 'btn--sm', () => toggleFullscreen()), button('Fermer', 'btn--sm', () => closeRegard()))
      ui.regardNote = el('p', { class: 'host-regard__note hidden', role: 'status', 'aria-live': 'polite' })
      ui.regardCard = el('div', { class: 'host-regard__card card' }, el('p', 'host-regard__card-text'), ui.regardNote)
      root.append(ui.regardBadge, ui.regardVeil)
      regardNames()
      ui.regardVeil.focus({ preventScroll: true })
    }

    function regardNames() {
      const who = R.name || 'ce joueur'
      ui.regardName.textContent = 'Écran distant · ' + (R.name || '…')
      ui.regardCard.firstChild.textContent = 'Écran distant de ' + who + ' · Pour rejoindre, demande le lien à l’hôte.'
    }

    // Le cartouche prend la place du grand QR à l'accueil et sur la grille ; la pastille « Rejoindre » ne se montre pas.
    function regardJoin() {
      ui.join.classList.add('hidden')
      ui.qrTool.classList.add('hidden')
      ui.mini.classList.add('hidden')
      if (ui.regardCard && ui.regardCard.parentNode !== ui.join.parentNode) ui.join.after(ui.regardCard)
      if (ui.endParty) { ui.endParty.classList.add('hidden'); ui.endAsk.classList.add('hidden') }
    }

    function regardNote(text) {
      ui.regardNote.textContent = text || ''
      ui.regardNote.classList.toggle('hidden', !text)
      if (text) showBanner(text)
      else hideBanner()
    }

    function regardMute(on) {
      S.muted = on
      if (audio) audio.setMuted(on)
      for (const a of gameAudios.values()) { try { a.setMuted(on) } catch { /* son du jeu absent */ } }
      ui.regardSound.setAttribute('aria-pressed', String(!on))
      ui.regardSound.textContent = on ? 'Son coupé' : 'Son'
      regardPost({ t: 'mute', on })
    }

    function closeRegard() {
      if (S.link) { try { S.link.close() } catch { /* déjà fermé */ } }
      leaveTo(ECRAN_DOOR)
    }

    // Le clic du voile est le geste qui débloque le son et le plein écran ; puis la connexion en rôle écran : le premier
    // message est screen, avec rk s'il existe (reprise), sinon le passe (usage unique).
    function openRegard() {
      if (S.link || R.done) return
      ui.regardVeil.remove()
      askFullscreen(true)
      resumeAudio()
      regardMute(S.muted)
      const lib = globalThis.ArcadianRelay
      const base = window.ARCADIAN && window.ARCADIAN.RELAY_URL
      if (!lib || typeof lib.connect !== 'function' || !base) return regardEnd('L’écran de la partie n’a pas pu être chargé. Recharge la page.')
      const entry = () => (R.rk ? { rk: R.rk } : R.pass ? { pass: R.pass } : null)
      // NOTE 2026-12 : link.screen(getEntry) de relay-client.js (lot C1) s'il existe ; sinon screen part ici à chaque
      //   ouverture, avant le premier ping du client (il ne rejoue rien d'autre pour ce rôle).
      let native = false
      const link = lib.connect(String(base).replace(/\/+$/, '') + '/relay', {
        onOpen: () => {
          if (S.link !== link) return
          S.linkUp = true
          const e = entry()
          if (!native && e) send(Object.assign({ t: 'screen' }, e))
        },
        onMessage: (msg) => { if (S.link === link) onRegardMessage(msg) },
        onClose: (info) => {
          if (S.link !== link) return
          S.linkUp = false
          if (R.done || S.leaving) return
          if (info && info.final) return regardEnd(REGARD_BYE.host_left)
          regardNote('La partie reprend…')
        },
      })
      native = typeof link.screen === 'function'
      if (native) link.screen(entry)
      S.link = link
    }

    function onRegardMessage(msg) {
      if (!msg || typeof msg !== 'object' || S.destroyed || R.done) return
      if (msg.t === 'screening') {
        R.pass = ''
        R.tries = 0
        R.since = 0
        R.sid = isSid(msg.sid) ? msg.sid : 0
        if (typeof msg.rk === 'string' && /^[A-Za-z0-9_-]{43}$/.test(msg.rk)) R.rk = msg.rk
        R.name = plainText(msg.name, 12)
        R.scenes = msg.scene === true
        R.hc = msg.hc !== false
        // v1.15 (§29.4) : le relais dit si le clavier de cet écran pilote la place ; faux d'un relais ou d'un hôte d'avant.
        R.keys = msg.keys === true
        regardKeysGame(msg.game)
        regardNames()
        regardNote(!R.scenes ? 'L’écran de l’hôte n’est pas à jour : les joueurs s’afficheront quand il rechargera sa page.' : R.hc ? '' : 'L’écran de l’hôte revient…')
        regardGame(msg.game)
        S.phase = typeof msg.phase === 'string' ? msg.phase : S.phase
        return regardRender()
      }
      if (msg.t === 'phase') {
        S.phase = typeof msg.phase === 'string' ? msg.phase : S.phase
        const pre = msg.data && typeof msg.data === 'object' && msg.data.pre && typeof msg.data.pre === 'object' ? msg.data.pre : null
        R.pre = pre
        if (pre && typeof pre.step === 'string' && Object.hasOwn(STEP_LABELS, pre.step)) S.step = pre.step
        if (pre && Number.isInteger(pre.chef)) S.chef = pre.chef
        return regardRender()
      }
      if (msg.t === 'game') { regardKeysGame(msg.game); regardGame(msg.game); return regardRender() }
      if (msg.t === 'keys') { R.keys = msg.on === true; return regardRender() }
      if (msg.t === 'scene') {
        const scene = readScene(msg.d)
        if (scene) { R.scene = scene; regardRender() }
        return
      }
      if (msg.t === 'mir') return regardPost({ t: 'mir', d: msg.d })
      if (msg.t === 'hc') { R.hc = msg.on !== false; return regardNote(R.hc ? '' : 'L’écran de l’hôte revient…') }
      if (msg.t === 'seat') return regardNote(msg.on === false ? 'Ta manette s’est déconnectée : ta place est gardée quelques instants.' : '')
      if (msg.t === 'bye') return regardEnd(REGARD_BYE[msg.reason] || 'Cet écran s’est fermé.')
      if (msg.t === 'err') {
        if (msg.code === 'NO_SCREEN') return regardRecover()
        if (Object.hasOwn(REGARD_REFUSED, msg.code)) return regardEnd(REGARD_REFUSED[msg.code])
      }
    }

    // Fin de vie de l'écran : le texte du bye et « Retour » vers la porte ; plus aucune reconnexion.
    function regardEnd(text) {
      R.done = true
      if (S.link) { try { S.link.close() } catch { /* déjà fermé */ } }
      regardFrame(false)
      if (ui.regardVeil) ui.regardVeil.remove()
      fail('Écran fermé', text, [el('a', { class: 'btn btn--primary', href: ECRAN_DOOR, text: 'Retour' })])
    }

    // NO_SCREEN (passe servi, rk oublié par un relais redémarré) : la place se retrouve par POST /api/screen/seats avec le
    //   jeton de joueur de ce navigateur, à la ligne dont h est la nôtre (ou la seule), puis screen avec son passe neuf.
    async function regardRecover() {
      R.rk = ''
      if (!R.since) R.since = Date.now()
      if (Date.now() - R.since > REGARD_RETRY_FOR_MS) return leaveTo(ECRAN_DOOR)
      let token = ''
      try { const p = JSON.parse(window.localStorage.getItem('arcadian.player')); token = p && typeof p.token === 'string' ? p.token : '' } catch { token = '' }
      // Jeton de joueur (arcadian.player), jamais la session du site : fetch direct, api.js ne porte que la seconde.
      const base = String((window.ARCADIAN && window.ARCADIAN.API_URL) || '').replace(/\/+$/, '')
      const res = token && base ? await fetch(base + '/api/screen/seats', { method: 'POST', body: '{}',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null) : null
      const rows = res && Array.isArray(res.seats) ? res.seats.filter((s) => s && typeof s.pass === 'string' && !s.off) : []
      const row = rows.find((s) => R.h && s.h === R.h) || (rows.length === 1 ? rows[0] : null)
      if (row) {
        R.pass = row.pass
        if (typeof row.h === 'string') R.h = row.h
        return send({ t: 'screen', pass: R.pass })
      }
      const wait = REGARD_RETRY_MS[Math.min(R.tries++, REGARD_RETRY_MS.length - 1)]
      later(() => { if (!R.done && !S.leaving) regardRecover() }, wait)
    }

    // Scène relue champ par champ (§23.7.6) : tout champ inconnu ou hors bornes est jeté ; les textes n'entrent que par
    // textContent. null : scène illisible, la précédente reste.
    function readScene(d) {
      if (typeof d !== 'string' || d.length > SCENE_MAX_BYTES) return null
      let o
      try { o = JSON.parse(d) } catch { return null }
      if (!o || typeof o !== 'object' || o.v !== 1) return null
      const KEY = /^(p\d{1,4}|b\d{1,4}|l|k)$/
      const COLOR = /^#[0-9a-f]{6}$/
      const int = (v, a, b) => (Number.isInteger(v) && v >= a && v <= b ? v : null)
      const txt = (v, n) => (typeof v === 'string' && v ? plainText(v, n) : null)
      const rowsOf = (v, n) => (Array.isArray(v) ? v.slice(0, n).filter((r) => Array.isArray(r) && KEY.test(r[0])) : [])
      const g = o.game && typeof o.game === 'object' && /^[a-z0-9-]{2,40}$/.test(String(o.game.slug))
        ? { slug: o.game.slug, title: plainText(o.game.title, 48), src: o.game.src === 'api' ? 'api' : 'site', variant: txt(o.game.variant, 40) } : null
      const roster = rowsOf(o.roster, 16).filter((r) => COLOR.test(r[3])).map((r) => ({ key: r[0], n: int(r[1], 0, 8) || 0,
        name: plainText(r[2], 12), color: r[3], kind: int(r[4], 0, 3) || 0, flags: int(r[5], 0, 511) || 0, level: int(r[6], 0, 5) || 0,
        avatar: typeof r[7] === 'string' && /^[0-9a-f-]{36}$/i.test(r[7]) ? r[7] : null }))
      const sv = o.soiree && typeof o.soiree === 'object' ? { rounds: int(o.soiree.rounds, 0, 9999) || 0,
        rows: rowsOf(o.soiree.rows, 8).filter((r) => COLOR.test(r[2])).map((r) => ({ key: r[0], name: plainText(r[1], 12), color: r[2], pts: int(r[3], 0, 1e6) || 0 })) } : null
      const pd = o.podium && typeof o.podium === 'object' ? { reason: txt(o.podium.reason, 16),
        rows: rowsOf(o.podium.rows, 16).map((r) => ({ key: r[0], rank: int(r[1], 1, 64) || 1, score: Number.isFinite(r[2]) ? Math.round(r[2]) : 0,
          award: txt(r[3], AWARD_MAX), wins: int(r[4], 0, 99) || 0, out: r[5] === 1, side: int(r[6], -1, 1) })) } : null
      const fx = o.fx && typeof o.fx === 'object' ? o.fx : {}
      // NOTE 2026-12 (2.12.1) : paires (0 à 63) et survols (0 à 127) de l'étape Persos, par clé de scène.
      const pairs = (m, max) => {
        const out = new Map()
        if (m && typeof m === 'object') for (const k of Object.keys(m).slice(0, 16)) if (KEY.test(k) && int(m[k], 0, max) !== null) out.set(k, m[k])
        return out
      }
      const cast = o.cast && typeof o.cast === 'object' ? { pick: pairs(o.cast.pick, 63), look: pairs(o.cast.look, 127) } : null
      return { cast, view: ['grille', 'chargement', 'salon', 'manche', 'podium', 'erreur'].includes(o.view) ? o.view : null, game: g, roster,
        soiree: sv, podium: pd, optHint: txt(o.optHint, 60), fairNote: txt(o.fairNote, 60), fx: { banner: txt(fx.banner, 80), auto: int(fx.auto, 0, 9) } }
    }

    // Jeu de la salle (game du relais) : chargé par la vue elle-même, jamais depuis la scène. Fiche, habillage (theme) et
    //   illustrations (art) d'un jeu officiel viennent de l'index du site, comme la fiche d'attente de l'hôte.
    function regardGame(game) {
      const slug = game && typeof game === 'object' && typeof game.slug === 'string' && OFFICIAL_SLUG.test(game.slug) ? game.slug : ''
      if (slug === R.gameKey) return
      R.gameKey = slug
      regardFrame(false)
      S.card = slug ? { slug, title: plainText(game.title, 48) || slug } : null
      S.official = false
      S.art = {}
      S.shots = 0
      if (!slug) return
      officialIndex().then((idx) => {
        if (R.gameKey !== slug || S.destroyed) return
        const entry = Object.hasOwn(idx, slug) ? idx[slug] : null
        if (entry && validCard(entry.card)) {
          S.card = Object.assign({}, entry.card, { slug, official: true })
          S.official = true
          S.art = cleanArt(entry.art, slug)
          S.shots = Number.isInteger(entry.shots) ? clampInt(entry.shots, 0, 8) : 0
        } else if (api) {
          return api.get('/games/' + encodeURIComponent(slug)).then((res) => {
            const c = res && (res.game || res)
            if (R.gameKey === slug && validCard(c)) S.card = c
          }, () => {})
        }
      }).then(() => { if (R.gameKey === slug) regardRender() })
    }

    // Places de la scène dans la forme des entrées de l'hôte, pour que playerCard les dessine telles quelles.
    function regardRoster(sc) {
      const pidOf = (key) => (key[0] === 'p' ? Number(key.slice(1)) : undefined)
      S.roster = sc.roster.map((r) => ({ key: r.key[0] === 'p' ? 'r' + r.key.slice(1) : r.key[0] === 'b' ? r.key : r.key === 'k' ? 'k' : 'local',
        kind: ['phone', 'bot', 'local', 'keys'][r.kind], rpid: pidOf(r.key), name: r.name, color: r.color, on: !(r.flags & 8),
        left: Boolean(r.flags & 32), level: r.level || undefined, avatar: r.avatar || undefined, far: Boolean(r.flags & 16),
        fill: Boolean(r.flags & 256), n: r.n }))
      const pids = (bit) => sc.roster.filter((r) => r.flags & bit && r.key[0] === 'p').map((r) => pidOf(r.key))
      S.ready = new Set(pids(1))
      S.bench = pids(4)
      const chef = pids(2)
      if (chef.length) S.chef = chef[0]
      S.follow = new Map([...pids(64).map((p) => [p, true]), ...pids(128).map((p) => [p, false])])
    }

    function regardPlayers() {
      ui.players.textContent = ''
      const list = S.roster.filter((e) => !e.left && (S.view !== 'party' || e.kind !== 'bot'))
      for (const e of list) {
        const card = playerCard(e)
        const name = card.querySelector('.host-player__name')
        if (e.n && name && !card.querySelector('.host-seatnum')) name.before(seatBadge(e.n))
        ui.players.append(card)
      }
      if (!list.length) ui.players.append(el('li', 'host-player host-player--empty', el('span', 'host-player__wait', 'En attente des téléphones…')))
      ui.count.textContent = String(list.length)
    }

    // Ce que montre la vue : la manche d'après la phase (décompte et jeu), le podium à over, sinon le salon ou la grille
    //   que dit la scène. Sans scène (hôte 2.11), la toile vient de data.pre seule et la manche reste complète.
    function regardRender() {
      if (R.done || S.destroyed) return
      updateKeys()
      const sc = R.scenes ? R.scene : null
      if (sc) regardRoster(sc)
      const manche = S.phase === 'countdown' || S.phase === 'playing' || (S.phase === 'over' && Boolean(sc) && sc.view === 'manche')
      if (manche) {
        ui.podium.classList.add('hidden')
        regardFrame(true)
        if (S.view !== 'game') setView('game')
        return
      }
      if (S.phase === 'over') {
        regardPodium(sc)
        if (S.view !== 'game') setView('game')
        else syncCanvas()
        return
      }
      ui.podium.classList.add('hidden')
      const grid = sc ? sc.view === 'grille' : !R.gameKey
      if (grid) {
        if (S.view !== 'party') setView('party')
        if (S.gridState === 'none' || S.gridState === 'error') loadGrid()
        else renderGrid()
      } else {
        if (S.view !== 'lobby') setView('lobby')
        renderPending()
        // L'étape en cours de l'hôte, en attendant la fiche du noyau (la vue n'ouvre aucun bac à sable).
        ui.eyebrow.textContent = STEP_LABELS[S.step] || 'Salon'
        regardCast(sc)
      }
      regardPlayers()
      regardJoin()
    }

    // Étape Persos vue de loin : les cartes de l'hôte (perso regardé, paire prise), d'après la scène et data.pre.cast.
    function regardCast(sc) {
      const c = R.pre && R.pre.cast && typeof R.pre.cast === 'object' ? R.pre.cast : null
      const on = Boolean(ui.cards && sc && sc.cast && c && S.step === 'persos' && Array.isArray(c.shapes) && Array.isArray(c.colors) && Array.isArray(c.names))
      ui.castBox.classList.toggle('hidden', !on)
      if (!on) return
      const KINDS = ['phone', 'bot', 'local', 'keys']
      const players = sc.roster.filter((r) => !(r.flags & 32)).map((r) => ({ key: r.key, name: r.name, seat: r.n, kind: KINDS[r.kind] || 'phone',
        level: r.level, bench: Boolean(r.flags & 4), on: !(r.flags & 8), here: false, keys: false }))
      ui.cards.update(players, sc.cast.look, { colors: c.colors, names: c.names, shapes: c.shapes, pick: sc.cast.pick, auto: [] }, gameTheme())
    }

    // Podium de la scène : rang, pseudo à sa couleur, titre de fin et score, mêmes classes que celui de l'hôte.
    function regardPodium(sc) {
      ui.podium.textContent = ''
      const rows = sc && sc.podium ? sc.podium.rows : []
      const who = (key) => (sc && sc.roster.find((r) => r.key === key)) || { name: '', color: '#ffffff' }
      const list = el('ol', { class: 'host-podium__rest', 'aria-label': 'Classement' }, rows.map((row) => {
        const p = who(row.key)
        const li = el('li', 'host-podium__row' + (row.out ? ' is-out' : ''), el('span', 'host-podium__row-rank', rankText(row.rank)),
          el('span', 'host-podium__row-name', p.name, row.award ? el('span', 'host-podium__award', row.award) : null),
          el('span', 'host-podium__row-score', String(row.score)))
        li.style.setProperty('--player', shown(p.color))
        return li
      }))
      ui.podium.append(el('div', 'host-podium__box', el('span', { class: 'eyebrow host-podium__eyebrow', text: 'Fin de la partie' }),
        rows.length ? list : el('p', 'host-podium__hint', 'Résultats sur l’écran de l’hôte…')))
      ui.podium.classList.remove('hidden')
    }

    // §23.7.7, 5 : /v.html (le miroir des téléphones) sur .host-play, gardé d'une manche à l'autre ; la vue lui parle
    //   comme la manette (mir, mute, wake ; retour ready, need, state), plus music (lot K1).
    function regardFrame(on) {
      if (!on) {
        if (R.mirror) R.mirror.remove()
        R.mirror = null
        R.mirrorReady = false
        return
      }
      if (R.mirror) return
      R.mirror = el('iframe', { class: 'host-regard__mirror', title: 'La partie, comme sur l’écran de l’hôte', src: '/v.html' })
      ui.screen.append(R.mirror)
    }

    function regardPost(msg) {
      if (!R || !R.mirror || !R.mirrorReady || typeof msg.t !== 'string') return
      if (msg.t === 'mir' && typeof msg.d !== 'string') return
      try { R.mirror.contentWindow.postMessage(Object.assign({ arcv: 1 }, msg), window.location.origin) } catch { /* cadre fermé */ }
    }

    // Seule la page v.html ouverte ici a la parole : même origine, fenêtre de l'iframe courante. need : un par seconde.
    function onRegardFrame(e) {
      if (!R || !R.mirror || e.source !== R.mirror.contentWindow || e.origin !== window.location.origin) return
      const msg = e.data
      if (!msg || typeof msg !== 'object' || msg.arcv !== 1) return
      if (msg.t === 'ready') {
        R.mirrorReady = true
        regardPost({ t: 'mute', on: S.muted })
        regardPost({ t: 'music', on: true })
        send({ t: 'need' })
      } else if (msg.t === 'need' && Date.now() - R.lastNeed >= 1000) {
        R.lastNeed = Date.now()
        send({ t: 'need' })
      } else if (msg.t === 'state' && typeof msg.state === 'string') ui.screen.dataset.state = msg.state.slice(0, 16)
    }


    const listeners = [
      [window, 'message', onWindowMessage], [window, 'keydown', onKeyDown],
      // v1.14 (§23.7.7) : le cadre /v.html de la vue regard parle par sa propre porte (onRegardFrame).
      [window, 'message', onRegardFrame],
      // v1.9 : la toile suit la taille de la fenêtre (plein écran, rotation, fenêtre redimensionnée).
      [window, 'resize', () => fitCanvas()],
      // Après les boutons et onKeyDown : un clic sur « Démarrer » ou « Plein écran » a déjà fait sa demande.
      [window, 'keydown', onFirstGesture], [document, 'click', onFirstGesture],
      // §15.4 : un clic sur l'écran annule le départ automatique ; celui de « Démarrer » a déjà lancé la manche.
      // NOTE 2026-11 : un clic qui l'a lui-même armé (« × » d'un joueur qui ne s'était pas dit prêt) ne l'annule pas.
      [document, 'click', (e) => { if (!(e.timeStamp < S.autoSince)) holdAuto() }],
      [document, 'visibilitychange', onVisibility],
      // v1.13 (§22.8) : erreurs fatales de la page de l'écran ; le jeu, isolé dans son cadre, passe par crash().
      [window, 'error', () => reportCrash('page')], [window, 'unhandledrejection', () => reportCrash('promesse')],
      // v1.10 (Q1-8) : le système qui demande moins de mouvement ramène les secousses à 0, même en pleine manche.
      [reducedQuery(), 'change', () => applyScreen()],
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
      // v1.15 (§29.2) : clavier de la manche, après onKeyDown (pause, son) ; tout relâché quand la page perd le focus.
      [window, 'keydown', onPlayKey], [window, 'keyup', onPlayKey], [window, 'blur', () => kbLost(true)], [window, 'focus', () => kbLost(false)],
      [document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') kbLost(true) }], [window, 'pagehide', () => kbLost(true)],
    ]

    function destroy() {
      if (S.destroyed) return
      S.destroyed = true
      for (const id of S.timers) clearTimeout(id)
      S.timers.clear()
      clearInterval(S.netTimer)
      clearInterval(S.soundTimer)
      for (const [target, type, fn] of listeners) if (target) target.removeEventListener(type, fn)
      // Les cartes ont leurs propres minuteries (attente d'une paire, refus) et, au besoin, l'écoute du visualViewport.
      if (ui.cards) { ui.cards.destroy(); ui.cards = null }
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
    S.direct = !R && directWanted() ? createDirect() : null
    S.directOn = Boolean(S.direct)
    buildShell()
    buildKeys()
    buildCards()
    startNet()
    root.classList.toggle('host--solo', S.solo)
    for (const [target, type, fn] of listeners) if (target) target.addEventListener(type, fn)
    try { audio = globalThis.ArcadianKernel ? globalThis.ArcadianKernel.WebAudio() : null } catch { audio = null }
    if (audio) audio.setMuted(S.muted)
    applyScreen()
    S.soundTimer = setInterval(checkSound, SOUND_CHECK_MS)
    root.classList.toggle('host--preview', Boolean(source && source.preview))
    if (R) startRegard()
    else load()
    keepAwake()
    return { destroy }
  }

  globalThis.ArcadianHost = { mount }
})()
