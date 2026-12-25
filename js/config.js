/* Arcadian — configuration navigateur (PROTOCOL.md §7).
   Seul endroit où vivent les adresses de production : toute page lit window.ARCADIAN, jamais une URL en dur. */
(() => {
  const PRODUCTION = {
    API_URL: 'https://bomberman-online-7p0q.onrender.com',
    RELAY_URL: 'wss://bomberman-online-7p0q.onrender.com',
    SITE_URL: 'https://thearcadians.io',
    // Identifiant public (il figure dans toute page qui affiche le bouton) ; Google n'accepte que les origines
    // déclarées pour lui. server/config.js le lit ici pour vérifier l'audience des jetons Google.
    GOOGLE_CLIENT_ID: '756297189508-3ibav62g5suvmn1tihg6phs38q895q4l.apps.googleusercontent.com',
    // Lien direct manette-écran (PROTOCOL §14.1) : second chemin des entrées, le relais reste le tronc et le repli.
    // NOTE 2026-11 : allumé pour toutes les salles, sans paramètre, sur décision du propriétaire du 2026-11-29 : le lien
    //   est détecté et utilisé tout seul quand les deux appareils se joignent. play.html?direct=0 l'éteint pour un seul
    //   écran (?direct=1 reste accepté, sans effet de plus). Retour en arrière : DIRECT: false ici, puis un envoi du site
    //   seul, car le serveur ne lit pas cette valeur. Jamais mesurés sur un vrai téléphone : gel du premier
    //   RTCPeerConnection (warmMs) et format des candidats de Safari ; le contrôle après allumage est dans
    //   docs/ESSAI-REEL.md.
    DIRECT: true,
    // Réparation du lien direct (PROTOCOL §14.2 bis) : l'écran relance ICE sur la connexion ouverte d'un téléphone qui
    // change de réseau, sans couper le canal ni en créer un autre. Lue par sdk/host/shell.js au chargement de l'écran.
    // NOTE 2026-12 : sans elle, un téléphone passé de la 4G au Wi-Fi de l'écran restait « par Internet » jusqu'au
    //   rechargement de sa page. Retour en arrière : DIRECT_REPAIR: false ici, puis un envoi du site seul ; l'écran ne
    //   répare plus, le diagnostic et les relances de la manette restent.
    DIRECT_REPAIR: true,
    // NOTE 2026-11 : STUN décidé par le propriétaire le 2026-11-28, pour que le lien marche aussi entre deux foyers.
    //   Prix à connaître (PROTOCOL §14.4) : chaque navigateur demande son adresse IP publique à ce serveur, qui la voit,
    //   puis le relais la porte à l'autre bout ; l'écran reçoit celle de chaque téléphone, chaque téléphone celle de
    //   l'écran. C'est écrit dans web/legal.html (« Lien direct et adresse IP ») : changer de serveur ou l'éteindre,
    //   c'est réécrire ces paragraphes. Cloudflare seul, déjà nommé dans la page légale. Jamais d'URL turn: : ce serait
    //   un second relais, un tiers de plus qui verrait l'adresse de chacun, alors que le relais WebSocket assure déjà
    //   le repli.
    ICE_SERVERS: [{ urls: 'stun:stun.cloudflare.com:3478' }],
    // Écran distant (PROTOCOL §23.7.8) : la porte /ecran.html, le bandeau « Voir l'écran du groupe » du site
    // (js/screen-hint.js) et la feuille de la manette. NOTE 2026-12 : éteint en production jusqu'à la recette RC-11
    // réussie en ligne ; on l'allume ici (SCREENS: true), puis un envoi du site seul. Le serveur a son propre
    // interrupteur (variable SCREENS, 404 SCREENS_OFF) : les deux doivent être allumés pour que l'écran distant marche.
    // NOTE 2026-12 (2.13) : allumé (décision D-05, demande du propriétaire du 2026-12-17 : voir et rejoindre sa partie
    //   en cours depuis l'ordinateur, PROTOCOL §23.7.11). Retour en arrière : false ici, puis un envoi du site seul.
    SCREENS: true,
    // Canvas de l'écran à basse latence (PROTOCOL §48.6, 2.13.3, E25) : éteint tant que la recette RC-72 n'a pas montré,
    // sur de vrais écrans, une image jamais déchirée, plein écran compris. play.html?desync=1 l'essaie pour un écran.
    DESYNC: false,
    // Décor gardé en calques (PROTOCOL §48.7, 2.13.3, E25). Retour en arrière : false ici, puis un envoi du site seul ;
    // play.html?calques=0 les éteint pour un seul écran, pour comparer les images par seconde (RC-72).
    CALQUES: true,
    // Hôte connecté (2.13.3, E46, SPEC §60, PROTOCOL §84) : créer un groupe demande un ordinateur et un compte Google, et
    // l'ordinateur y tient la place 1. NOTE 2026-12-23 : false ici, puis un envoi du site seul, rend l'écran d'avant (premier
    // téléphone hôte, joueur au clavier en invité) ; le relais accepte les deux.
    HOST_ACCOUNT: true,
  }

  // Version du site, la même que celle de package.json et de GET /api/health (scripts/test-lot3.js les compare) : les
  // plantages de l'écran et de la manette sont comptés par version (PROTOCOL §22.8), et check-prod lit ceux de la
  // version en ligne. NOTE 2026-12 : sans elle, aucun plantage ne part ; à monter avec package.json à chaque version.
  const VERSION = '2.14.4'
  PRODUCTION.VERSION = VERSION

  const { hostname, port, origin } = window.location

  // NOTE 2026-12-25 (D-481, PROTOCOL §98) : hôtes du staging, où une version s'essaie avant sa sortie. Le même fichier sert
  //   aux deux : sur l'un de ces hôtes, la configuration de la production avec sa propre origine pour l'API, le relais et le
  //   site ; partout ailleurs, rien ne change. Le serveur du staging lit cette liste et refuse tout autre hôte. Le dernier,
  //   mené par le navigateur à la machine elle-même, sert à essayer le staging avant l'envoi.
  const STAGING_HOSTS = ['thearcadians-staging.onrender.com', 'staging.thearcadians.io', 'staging.localhost']
  const isStaging = STAGING_HOSTS.includes(hostname)

  // Un téléphone qui scanne le QR code en développement arrive par l'IP du réseau local, pas par localhost.
  const isPrivateIp = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(hostname)
  const isLocal = hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '[::1]' || isPrivateIp || port === '8787'

  // En local, server/index.js sert le site, l'API et le relais sur la même origine. Pas de bouton Google :
  // localhost et les adresses du réseau ne font pas partie des origines autorisées pour l'identifiant de production.
  // Lien direct allumé comme en production (décision du propriétaire du 2026-11-29), pour que les suites jouent le
  // chemin de la production, réparation comprise ; ?direct=0 l'éteint pour un écran. Sans serveur STUN : rien ne sort
  // du réseau local. Écran distant allumé en local, pour que les suites et la recette RC-11 jouent son chemin avant
  // qu'il ne s'allume en production.
  window.ARCADIAN = isStaging
    ? Object.assign({}, PRODUCTION, { API_URL: origin, RELAY_URL: origin.replace(/^http/, 'ws'), SITE_URL: origin, STAGING: true })
    : isLocal
    ? {
        API_URL: origin,
        RELAY_URL: origin.replace(/^http/, 'ws'),
        SITE_URL: origin,
        GOOGLE_CLIENT_ID: '',
        DIRECT: true,
        DIRECT_REPAIR: true,
        ICE_SERVERS: [],
        SCREENS: true,
        HOST_ACCOUNT: true,
        VERSION,
      }
    : PRODUCTION

  // Le ruban « ESSAI » : demandé sur un hôte de staging seulement, aucune page de la production ne le charge.
  if (isStaging) {
    const ruban = document.createElement('script')
    ruban.src = '/js/ruban-essai.js?v=' + VERSION
    document.head.append(ruban)
  }
})()
